'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

const {
  PoolController,
  JsonBindingStore,
  JsonPoolStore,
  normalizeConfig,
  sanitizePools,
  isLlmError,
  describeFailure,
  routeLabel,
  toSelection,
} = require('../src/host/controller.cjs');
const { createRpcHandler } = require('../src/host/rpc.cjs');

class MemoryStore {
  constructor(initial) {
    this.bindings = new Map(initial || []);
    this.saves = 0;
  }
  load() { return new Map(this.bindings); }
  save(bindings) {
    this.saves += 1;
    this.bindings = new Map([...bindings.entries()].map(([id, value]) => [id, { ...value }]));
  }
}

class MemoryPoolStore {
  constructor(initial) {
    this.pools = initial ? JSON.parse(JSON.stringify(initial)) : null;
    this.saves = 0;
    this.clears = 0;
  }
  load() {
    return this.pools ? JSON.parse(JSON.stringify(this.pools)) : null;
  }
  save(pools) {
    this.saves += 1;
    this.pools = JSON.parse(JSON.stringify(pools));
  }
  clear() {
    this.clears += 1;
    this.pools = null;
  }
}

const quietLogger = { info() {}, warn() {} };
const signal = new AbortController().signal;

function llmFailure(code = 'TRANSPORT', message = 'connection reset') {
  return { code, message };
}

function llmError(code, message) {
  const error = new Error(message || code);
  error.name = 'LlmError';
  error.failure = llmFailure(code, message);
  return error;
}

function makeConfig(overrides) {
  return {
    failuresBeforeSwitch: 2,
    pools: [
      {
        id: 'p',
        name: '测试池',
        description: '测试描述',
        entries: [
          { provider: 'a', model: 'm1' },
          { provider: 'b', model: 'm2' },
        ],
      },
      ...(overrides || []),
    ],
  };
}

function setup(options = {}) {
  const liveAgents = new Map();
  const controller = new PoolController({
    ctx: {
      get(name) {
        if (name === 'agents') {
          return { get: id => liveAgents.get(id), list: () => [...liveAgents.values()] };
        }
        if (name === 'llm') return options.llm;
        return undefined;
      },
    },
    config: options.config || makeConfig(),
    store: options.store || new MemoryStore(),
    poolStore: options.poolStore,
    logger: quietLogger,
  });
  const hooked = makeAgent(controller, options.sessionId || 's1', options.current || { provider: 'a', model: 'm1' });
  liveAgents.set(hooked.agent.session.id, hooked.agent);
  const facade = hooked.state;
  facade.agent = hooked.agent;
  facade.state = hooked.state;
  facade.model = hooked.agent.model;
  facade.session = hooked.agent.session;
  return { controller, agent: facade, liveAgents };
}

function makeAgent(controller, sessionId, initialSelection) {
  const state = {
    selection: { ...initialSelection },
    status: 'running',
    selects: [],
    followups: [],
  };
  const agent = {
    session: { id: sessionId },
    get status() { return state.status; },
    set status(value) { state.status = value; },
    model: {
      current() { return { ...state.selection }; },
      select(selection) {
        state.selects.push({ ...selection });
        const changed = state.selection.provider !== selection.provider
          || state.selection.model !== selection.model
          || state.selection.reasoningEffort !== selection.reasoningEffort;
        state.selection = { ...selection };
        if (changed) controller.onSessionEvent(agent.session, { type: 'model/selection', data: { ...selection } });
      },
    },
    followup(message) {
      state.followups.push(message);
      state.status = 'running';
    },
  };
  return { agent, state };
}

function requestFailure(agent, turn, step, overrides = {}) {
  return {
    agent,
    turn,
    step,
    provider: agent.model.current().provider,
    failure: llmFailure(),
    retryPolicy: undefined,
    signal,
    ...overrides,
  };
}

test('normalizeConfig bounds threshold, dedupes entries and starts with no preset pools', () => {
  assert.equal(normalizeConfig(undefined).failuresBeforeSwitch, 2);
  assert.equal(normalizeConfig({ failuresBeforeSwitch: 0 }).failuresBeforeSwitch, 2);
  assert.equal(normalizeConfig({ failuresBeforeSwitch: 21 }).failuresBeforeSwitch, 2);
  assert.equal(normalizeConfig({ failuresBeforeSwitch: 1 }).failuresBeforeSwitch, 1);
  assert.equal(normalizeConfig({ failuresBeforeSwitch: 20 }).failuresBeforeSwitch, 20);
  assert.equal(normalizeConfig({ failuresBeforeSwitch: 2.5 }).failuresBeforeSwitch, 2);
  assert.equal(normalizeConfig({ failuresBeforeSwitch: '3' }).failuresBeforeSwitch, 2);

  assert.deepEqual(normalizeConfig(undefined).pools, []);
  assert.deepEqual(normalizeConfig({ pools: [] }).pools, []);
  assert.deepEqual(normalizeConfig({ pools: 'nope' }).pools, []);

  const cleaned = sanitizePools([
    null,
    { id: '', entries: [{ provider: 'a', model: 'm' }] },
    { id: 'p', name: '  ', entries: [] },
    {
      id: 'p',
      name: '池',
      description: ' 描述 ',
      entries: [
        { provider: 'a', model: 'm1' },
        { provider: 'a', model: 'm1', reasoningEffort: 'max' },
        { provider: ' ', model: 'x' },
        { provider: 'b', model: 'm2', reasoningEffort: 'high' },
      ],
    },
    { id: 'p', name: '重复', entries: [{ provider: 'c', model: 'm3' }] },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].name, '池');
  assert.deepEqual(cleaned[0].entries, [
    { provider: 'a', model: 'm1' },
    { provider: 'b', model: 'm2', reasoningEffort: 'high' },
  ]);
});

test('selection helpers preserve optional reasoning effort', () => {
  assert.deepEqual(toSelection({ provider: 'a', model: 'm' }), { provider: 'a', model: 'm' });
  assert.deepEqual(
    toSelection({ provider: 'a', model: 'm', reasoningEffort: 'high' }),
    { provider: 'a', model: 'm', reasoningEffort: 'high' },
  );
  assert.equal(routeLabel({ provider: 'a', model: 'm' }), 'a/m');
  assert.equal(describeFailure({ code: 'HTTP_500', message: 'line1\nline2' }), 'HTTP_500: line1 line2');
  assert.equal(describeFailure({ code: 'QUOTA', message: '' }), 'QUOTA');
  assert.equal(isLlmError({ failure: { code: 'X', message: 'x' } }), true);
  assert.equal(isLlmError(new Error('plain')), false);
});

test('first failure delegates to built-in retry and does not switch models', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';
  const before = agent.model.current();

  let delegated = 0;
  const action = await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => {
    delegated += 1;
    return { kind: 'retry' };
  });
  assert.equal(delegated, 1);
  assert.deepEqual(action, { kind: 'retry' });
  assert.deepEqual(agent.model.current(), before);
  const binding = controller.getState('s1').binding;
  assert.equal(binding.failures, 1);
  assert.equal(binding.index, 0);
  assert.equal(agent.followups.length, 0);
});

test('first failure retries immediately when no inner handler supplies an action', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');

  const action = await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  assert.deepEqual(action, { kind: 'retry' });
  assert.equal(agent.model.current().model, 'm1');
  assert.equal(controller.getState('s1').binding.failures, 1);
});

test('first failure still retries when the built-in handler throws', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');

  const action = await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => {
    throw new Error('inner exploded');
  });
  assert.deepEqual(action, { kind: 'retry' });
  assert.equal(agent.model.current().model, 'm1');
});

test('failure at threshold switches model, ends the failed turn, and resumes once idle', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';

  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => ({ kind: 'retry' }));
  let innerCalled = 0;
  const action = await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => {
    innerCalled += 1;
    return { kind: 'retry' };
  });
  assert.equal(innerCalled, 0, 'must not delegate at the threshold');
  assert.equal(action, undefined);
  assert.deepEqual(agent.model.current(), { provider: 'b', model: 'm2' });
  assert.deepEqual(agent.state.selects.at(-1), { provider: 'b', model: 'm2' });
  assert.equal(controller.getState('s1').binding.index, 1);
  assert.equal(controller.getState('s1').binding.failures, 0);
  assert.equal(agent.followups.length, 0, 'must wait for the failed turn to become idle');

  // 同一步随后发出的 agent/error 不得重复计数。
  controller.onAgentError({ agent: agent.agent, turn: 1, step: 1, error: llmError('TRANSPORT') });
  assert.equal(controller.getState('s1').binding.failures, 0);
  assert.equal(agent.followups.length, 0);

  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 1);
  const message = agent.followups[0];
  assert.equal(message.role, 'user');
  assert.deepEqual(message.content[0].type, 'text');
  assert.match(message.content[0].text, /b\/m2/);
  assert.match(message.content[0].text, /测试池/);
  assert.equal(message.source.kind, 'model-pool');
  assert.equal(message.source.form, 'notice');
  assert.ok(message.source.summary.length <= 120);
  assert.ok(message.id.length > 10);
  assert.equal(agent.agent.status, 'running');

  assert.equal(agent.followups.length, 1);
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 1, 'a delivered continuation is never queued twice');
});

test('a successful assistant message resets the consecutive failure count', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  assert.equal(controller.getState('s1').binding.failures, 1);

  controller.onSessionEvent(agent.agent.session, { type: 'assistant/message', data: {} });
  assert.equal(controller.getState('s1').binding.failures, 0);

  const action = await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  assert.deepEqual(action, { kind: 'retry' });
  assert.equal(agent.model.current().model, 'm1', 'a new failure streak must not inherit the old count');
});

test('exhausted pool stops automatic resume and surfaces the error', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';

  // 第 1 轮在 m1：首次失败重试，第二次失败切到 m2 并续跑。
  assert.deepEqual(
    await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => ({ kind: 'retry' })),
    { kind: 'retry' },
  );
  assert.equal(
    await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => ({ kind: 'retry' })),
    undefined,
  );
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 1);
  assert.deepEqual(agent.model.current(), { provider: 'b', model: 'm2' });

  // 第 2 轮在 m2：首次失败重试，第二次失败耗尽最后一个模型。
  agent.state.status = 'running';
  assert.deepEqual(
    await controller.onRequestError(requestFailure(agent.agent, 2, 1), async () => ({ kind: 'retry' })),
    { kind: 'retry' },
  );
  assert.equal(
    await controller.onRequestError(requestFailure(agent.agent, 2, 1), async () => ({ kind: 'retry' })),
    undefined,
  );
  assert.equal(controller.getState('s1').binding.index, 1);
  assert.equal(controller.getState('s1').binding.exhausted, true);
  assert.equal(controller.getState('s1').binding.failures, 0);
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 1, 'no automatic resume after the last pool entry fails');

  let delegated = 0;
  const afterExhausted = await controller.onRequestError(
    requestFailure(agent.agent, 3, 1),
    async () => { delegated += 1; return { kind: 'retry' }; },
  );
  assert.equal(afterExhausted, undefined);
  assert.equal(delegated, 0);
  assert.equal(controller.getState('s1').binding.exhausted, true);
});

test('a new human user message clears exhausted and failure counters', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => ({ kind: 'retry' }));
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => ({ kind: 'retry' }));
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  agent.state.status = 'running';
  await controller.onRequestError(requestFailure(agent.agent, 2, 1), async () => ({ kind: 'retry' }));
  await controller.onRequestError(requestFailure(agent.agent, 2, 1), async () => ({ kind: 'retry' }));
  assert.equal(controller.getState('s1').binding.exhausted, true);

  controller.onSessionEvent(agent.agent.session, {
    type: 'user/message',
    data: { role: 'user', content: [{ type: 'text', text: '新任务' }], source: { kind: 'user' } },
  });
  const state = controller.getState('s1').binding;
  assert.equal(state.exhausted, false);
  assert.equal(state.failures, 0);
  assert.equal(state.index, 1, 'the current model stays unchanged');
});

test('automatic continuation messages do not clear exhausted state or reset counters', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  const failures = controller.getState('s1').binding.failures;
  controller.onSessionEvent(agent.agent.session, {
    type: 'user/message',
    data: { source: { kind: 'model-pool', form: 'notice', summary: 'resume' } },
  });
  assert.equal(controller.getState('s1').binding.failures, failures);
});

test('built-in agent/error before a model request counts and resumes without switching on first failure', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';
  controller.onAgentError({ agent: agent.agent, turn: 1, step: 1, error: llmError('INVALID_MODEL', 'model unavailable') });
  assert.equal(controller.getState('s1').binding.failures, 1);
  assert.equal(agent.model.current().model, 'm1');
  assert.equal(controller.pending.has('s1'), true);

  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 1);
  assert.match(agent.followups[0].content[0].text, /1\/2/);
  assert.match(agent.followups[0].content[0].text, /INVALID_MODEL/);
  assert.match(agent.followups[0].source.summary, /a\/m1/);

  agent.state.status = 'running';
  controller.onAgentError({ agent: agent.agent, turn: 2, step: 1, error: llmError('INVALID_MODEL', 'still unavailable') });
  assert.equal(agent.model.current().model, 'm2');
  assert.equal(controller.getState('s1').binding.index, 1);
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 2);
  assert.match(agent.followups[1].content[0].text, /b\/m2/);
});

test('request-error handled turn is ignored when the matching agent/error follows', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';
  await controller.onRequestError(requestFailure(agent.agent, 7, 2), async () => undefined);
  await controller.onRequestError(requestFailure(agent.agent, 7, 2), async () => undefined);
  assert.equal(controller.getState('s1').binding.index, 1);
  assert.equal(controller.getState('s1').binding.failures, 0);
  controller.onAgentError({ agent: agent.agent, turn: 7, step: 2, error: llmError('TRANSPORT') });
  assert.equal(controller.getState('s1').binding.failures, 0);
  assert.equal(agent.model.current().model, 'm2');
});

test('aborted requests and non-LLM errors are not counted as model failures', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');

  let delegated = 0;
  const abortController = new AbortController();
  abortController.abort();
  const aborted = await controller.onRequestError(
    requestFailure(agent.agent, 1, 1, { signal: abortController.signal }),
    async () => { delegated += 1; return { kind: 'retry' }; },
  );
  assert.equal(aborted, undefined);
  assert.equal(delegated, 0);
  assert.equal(controller.getState('s1').binding.failures, 0);

  await controller.onRequestError(
    requestFailure(agent.agent, 1, 1, { failure: llmFailure('ABORTED', 'cancelled') }),
    async () => { delegated += 1; return { kind: 'retry' }; },
  );
  assert.equal(delegated, 0);
  assert.equal(controller.getState('s1').binding.failures, 0);

  controller.onAgentError({ agent: agent.agent, turn: 1, step: 1, error: new Error('tool failed') });
  controller.onAgentError({ agent: agent.agent, turn: 1, step: 1, error: { failure: { code: 'ABORTED' } } });
  assert.equal(controller.getState('s1').binding.failures, 0);
  assert.equal(controller.pending.size, 0);
  assert.equal(agent.followups.length, 0);
});

test('the turn abort signal immediately discards a pending automatic continuation', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';
  const abortController = new AbortController();

  await controller.onRequestError(
    requestFailure(agent.agent, 1, 1, { signal: abortController.signal }),
    async () => ({ kind: 'retry' }),
  );
  await controller.onRequestError(
    requestFailure(agent.agent, 1, 1, { signal: abortController.signal }),
    async () => ({ kind: 'retry' }),
  );
  assert.equal(controller.pending.has('s1'), true);

  abortController.abort();
  assert.equal(controller.pending.has('s1'), false);
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });

  assert.equal(agent.followups.length, 0);
});

test('an aborted turn discards a pending automatic continuation', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';

  // 预处理失败只经过 agent/error，没有 request-error 的 signal。
  controller.onAgentError({ agent: agent.agent, turn: 1, step: 0, error: llmError('TRANSPORT') });
  assert.equal(controller.pending.has('s1'), true);

  controller.onSessionEvent(agent.agent.session, {
    type: 'turn/end',
    data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } },
  });
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });

  assert.equal(controller.pending.has('s1'), false);
  assert.equal(agent.followups.length, 0);
});

test('manual selection inside the pool moves the pointer; outside the pool removes the binding', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  assert.equal(controller.getState('s1').binding.index, 0);

  controller.onSessionEvent(agent.agent.session, {
    type: 'model/selection',
    data: { provider: 'b', model: 'm2' },
  });
  assert.equal(controller.getState('s1').binding.index, 1);

  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  assert.equal(controller.getState('s1').binding.failures, 1);

  controller.onSessionEvent(agent.agent.session, {
    type: 'model/selection',
    data: { provider: 'other', model: 'x' },
  });
  assert.equal(controller.getState('s1').binding, null);
  let delegated = 0;
  const action = await controller.onRequestError(requestFailure(agent.agent, 2, 1), async () => {
    delegated += 1;
    return { kind: 'retry' };
  });
  assert.equal(delegated, 1);
  assert.deepEqual(action, { kind: 'retry' });
});

test('selecting a pool switches to its first entry and selecting again resets position', async () => {
  const { controller, agent } = setup({ current: { provider: 'x', model: 'old' } });
  const state = await controller.selectPool('s1', 'p');
  assert.deepEqual(agent.model.current(), { provider: 'a', model: 'm1' });
  assert.equal(state.binding.poolId, 'p');
  assert.equal(state.binding.index, 0);
  assert.equal(state.pools.length, 1);
  assert.equal(state.pools[0].entries[0].label, 'a/m1');

  controller.onSessionEvent(agent.agent.session, { type: 'model/selection', data: { provider: 'b', model: 'm2' } });
  assert.equal(controller.getState('s1').binding.index, 1);
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);

  const reset = await controller.selectPool('s1', 'p');
  assert.equal(reset.binding.index, 0);
  assert.equal(reset.binding.failures, 0);
  assert.equal(reset.binding.exhausted, false);
  assert.deepEqual(agent.model.current(), { provider: 'a', model: 'm1' });
});

test('clearPool removes the binding and pending continuation without changing the model', async () => {
  const { controller, agent } = setup();
  await controller.selectPool('s1', 'p');
  agent.state.status = 'running';
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  await controller.onRequestError(requestFailure(agent.agent, 1, 1), async () => undefined);
  assert.equal(controller.getState('s1').binding.index, 1);

  const cleared = controller.clearPool('s1');
  assert.equal(cleared.binding, null);
  assert.equal(controller.pending.size, 0);
  assert.deepEqual(agent.model.current(), { provider: 'b', model: 'm2' });
  agent.state.status = 'idle';
  controller.onAgentStatus({ agent: agent.agent, status: 'idle' });
  assert.equal(agent.followups.length, 0);
});

test('unknown pool and missing session produce typed RPC errors', async () => {
  const { controller } = setup();
  await assert.rejects(() => controller.selectPool('s1', 'missing'), error => error.code === 'unknown_pool');
  assert.deepEqual(controller.getState('s1').binding, null);
  await assert.rejects(() => controller.selectPool('missing-session', 'p'), error => error.code === 'session_unavailable');
  assert.equal(controller.getState('missing-session').binding, null);
});

test('binding store round-trips and reconciles against the live model on restart', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-model-pools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, 'state.json');
  const store = new JsonBindingStore(filePath, quietLogger);
  const first = new PoolController({ ctx: undefined, config: makeConfig(), store, logger: quietLogger });
  const liveAgents = new Map();
  const agentState = makeAgent(first, 'persisted', { provider: 'a', model: 'm1' });
  liveAgents.set('persisted', agentState.agent);
  const ctx = { get: name => (name === 'agents' ? { get: id => liveAgents.get(id), list: () => [...liveAgents.values()] } : undefined) };
  first.ctx = ctx;
  await first.selectPool('persisted', 'p');
  agentState.agent.model.select({ provider: 'b', model: 'm2' });
  await first.onRequestError(requestFailure(agentState.agent, 1, 1), async () => undefined);
  await first.onRequestError(requestFailure(agentState.agent, 1, 1), async () => undefined);
  first.onSessionEvent(agentState.agent.session, { type: 'user/message', data: { source: { kind: 'user' } } });
  assert.equal(first.getState('persisted').binding.index, 1);
  assert.ok(fs.existsSync(filePath));

  const reloadedStore = new JsonBindingStore(filePath, quietLogger);
  const second = new PoolController({ ctx, config: makeConfig(), store: reloadedStore, logger: quietLogger });
  assert.equal(second.getState('persisted').binding.index, 1);
  second.onAgentCreated({ agent: agentState.agent });
  assert.equal(second.getState('persisted').binding.index, 1);
  assert.equal(second.getState('persisted').binding.poolId, 'p');

  // 会话当前模型不再属于已存池时，移除绑定。
  second.onSessionEvent(agentState.agent.session, { type: 'model/selection', data: { provider: 'elsewhere', model: 'x' } });
  assert.equal(second.getState('persisted').binding, null);
});

test('corrupt binding state is ignored without crashing the controller', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-model-pools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, 'state.json');
  fs.writeFileSync(filePath, '{broken json');
  const controller = new PoolController({
    ctx: undefined,
    config: makeConfig(),
    store: new JsonBindingStore(filePath, quietLogger),
    logger: quietLogger,
  });
  assert.deepEqual(controller.getState('s1').binding, null);
});

function makeResponse() {
  return {
    status: 0,
    headers: {},
    body: '',
    headersSent: false,
    writeHead(status, headers) {
      this.status = status;
      this.headers = { ...headers };
      this.headersSent = true;
    },
    end(chunk) {
      this.body = String(chunk || '');
    },
  };
}

function makeRequest(options = {}) {
  const body = options.body === undefined ? '' : options.body;
  const stream = Readable.from(body === '' ? [] : [Buffer.from(body)]);
  return Object.assign(stream, {
    method: options.method || 'POST',
    headers: {
      host: '127.0.0.1:60029',
      origin: 'http://127.0.0.1:60029',
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
  });
}

async function callRpc(controller, body, options = {}) {
  const res = makeResponse();
  const handler = createRpcHandler(controller);
  await handler(makeRequest({ body: body === undefined ? '' : JSON.stringify(body), ...options }), res);
  return { status: res.status, headers: res.headers, json: res.body ? JSON.parse(res.body) : null };
}

test('RPC handler serves state, selectPool and clearPool and enforces the same-origin fence', async () => {
  const { controller, agent } = setup();
  const state = await callRpc(controller, { method: 'state', sessionId: 's1' });
  assert.equal(state.status, 200);
  assert.equal(state.headers['cache-control'], 'no-store');
  assert.equal(state.json.ok, true);
  assert.equal(state.json.result.binding, null);

  const selected = await callRpc(controller, { method: 'selectPool', sessionId: 's1', poolId: 'p' });
  assert.equal(selected.status, 200);
  assert.equal(selected.json.result.binding.poolId, 'p');
  assert.equal(selected.json.result.binding.current.label, 'a/m1');
  assert.equal(agent.model.current().model, 'm1');

  const cleared = await callRpc(controller, { method: 'clearPool', sessionId: 's1' });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.json.result.binding, null);

  const missingPool = await callRpc(controller, { method: 'selectPool', sessionId: 's1', poolId: 'nope' });
  assert.equal(missingPool.status, 400);
  assert.equal(missingPool.json.ok, false);
  assert.equal(missingPool.json.error.code, 'unknown_pool');

  const unknownMethod = await callRpc(controller, { method: 'dropEverything', sessionId: 's1' });
  assert.equal(unknownMethod.status, 404);

  const invalid = await callRpc(controller, { method: 'state', sessionId: '' });
  assert.equal(invalid.status, 400);

  const crossSite = await callRpc(controller, { method: 'state', sessionId: 's1' }, {
    headers: { origin: 'http://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(crossSite.status, 403);
  const badOrigin = await callRpc(controller, { method: 'state', sessionId: 's1' }, {
    headers: { origin: 'http://evil.example', 'sec-fetch-site': 'same-origin' },
  });
  assert.equal(badOrigin.status, 403);

  const wrongMethod = await callRpc(controller, { method: 'state', sessionId: 's1' }, { method: 'GET' });
  assert.equal(wrongMethod.status, 405);
  const wrongType = await callRpc(controller, { method: 'state', sessionId: 's1' }, {
    headers: { 'content-type': 'text/plain' },
  });
  assert.equal(wrongType.status, 415);
  const badJson = await callRpc(controller, undefined, { body: '{oops' });
  assert.equal(badJson.status, 400);
});

test('getCatalog groups models by provider and isolates per-provider failures', async () => {
  const llm = {
    listProviders() {
      return [
        { id: 'a', name: 'Provider A' },
        { id: 'bad', name: 'Broken' },
        { id: 'empty', name: 'Empty Provider' },
        { id: 'b', name: 'Provider B' },
      ];
    },
    async listModels(provider) {
      if (provider === 'bad') throw new Error('catalog offline');
      if (provider === 'empty') return [];
      if (provider === 'a') {
        return [
          { provider: 'a', id: 'm1', name: 'Model One', description: 'First' },
          { provider: 'a', id: 'm1', name: 'Duplicate' },
          { provider: 'a', id: 'm2', name: 'Model Two', badge: { text: '推荐', tone: 'blue' } },
        ];
      }
      return [{ provider: 'b', id: 'm3', name: '' }];
    },
  };
  const { controller } = setup({ llm });
  const catalog = await controller.getCatalog();
  assert.deepEqual(catalog.groups, [
    {
      provider: 'a',
      name: 'Provider A',
      models: [
        { provider: 'a', model: 'm1', name: 'Model One', description: 'First' },
        { provider: 'a', model: 'm2', name: 'Model Two', badge: '推荐' },
      ],
    },
    { provider: 'b', name: 'Provider B', models: [{ provider: 'b', model: 'm3', name: 'm3' }] },
  ]);
  assert.deepEqual(catalog.failures, [{ provider: 'bad', name: 'Broken', message: 'catalog offline' }]);

  const missing = setup().controller;
  await assert.rejects(() => missing.getCatalog(), error => error.code === 'catalog_unavailable');
});

test('getCatalog exposes sanitized reasoning efforts for each model', async () => {
  const llm = {
    listProviders: () => [{ id: 'a', name: 'Provider A' }],
    async listModels() {
      return [
        { provider: 'a', id: 'm1', name: 'Model One' },
        {
          provider: 'a',
          id: 'm2',
          name: 'Model Two',
          reasoning: { efforts: [{ id: 'direct', name: 'Direct' }] },
        },
        { provider: 'a', id: 'm3', name: 'Model Three' },
      ];
    },
    async resolveModelInfo(provider, model) {
      if (model === 'm1') {
        return {
          provider,
          id: model,
          name: 'Model One',
          reasoning: {
            efforts: [
              { id: 'low', name: 'Low', description: 'Fast replies' },
              { id: 'max', name: 'Max' },
              { id: 'low', name: 'Duplicate' },
              { id: '', name: 'Invalid' },
            ],
            defaultEffort: 'max',
          },
        };
      }
      if (model === 'm3') return { provider, id: model, name: 'Model Three' };
      return { provider, id: model, name: 'Model Two' };
    },
  };
  const { controller } = setup({ llm });
  const catalog = await controller.getCatalog();
  assert.deepEqual(catalog.groups[0].models, [
    {
      provider: 'a',
      model: 'm1',
      name: 'Model One',
      reasoning: {
        efforts: [
          { id: 'low', name: 'Low', description: 'Fast replies' },
          { id: 'max', name: 'Max' },
        ],
        defaultEffort: 'max',
      },
    },
    {
      provider: 'a',
      model: 'm2',
      name: 'Model Two',
      reasoning: { efforts: [{ id: 'direct', name: 'Direct' }] },
    },
    { provider: 'a', model: 'm3', name: 'Model Three' },
  ]);
});

test('savePool creates, updates and validates custom pools', () => {
  const poolStore = new MemoryPoolStore();
  const { controller } = setup({ poolStore });
  assert.equal(controller.getState('s1').customized, false);

  const saved = controller.savePool({
    name: '  自选池  ',
    entries: [
      { provider: 'b', model: 'm2', reasoningEffort: 'high' },
      { provider: 'a', model: 'm1' },
    ],
  });
  assert.match(saved.id, /^pool-[0-9a-f]{8}$/);
  assert.equal(saved.name, '自选池');
  assert.equal(saved.description, '自定义模型池');
  assert.deepEqual(saved.entries, [
    { provider: 'b', model: 'm2', reasoningEffort: 'high' },
    { provider: 'a', model: 'm1' },
  ]);
  assert.equal(poolStore.saves, 1);
  assert.equal(controller.getState('s1').customized, true);
  assert.equal(controller.getState('s1').pools.length, 2);
  assert.equal(controller.getState('s1').pools[1].id, saved.id);

  const updated = controller.savePool({
    id: saved.id,
    name: '改名池',
    description: '  新描述  ',
    entries: [{ provider: 'a', model: 'm1' }],
  });
  assert.equal(updated.name, '改名池');
  assert.equal(updated.description, '新描述');
  assert.deepEqual(updated.entries, [{ provider: 'a', model: 'm1' }]);

  const keptDescription = controller.savePool({
    id: saved.id,
    name: '只改名',
    entries: [{ provider: 'a', model: 'm1' }],
  });
  assert.equal(keptDescription.description, '新描述');
  assert.equal(poolStore.saves, 3);

  assert.throws(() => controller.savePool({ id: 'missing', name: 'x', entries: [{ provider: 'a', model: 'm1' }] }), error => error.code === 'unknown_pool');
  assert.throws(() => controller.savePool({ name: '  ', entries: [{ provider: 'a', model: 'm1' }] }), error => error.code === 'validation_error');
  assert.throws(() => controller.savePool({ name: '空池', entries: [] }), error => error.code === 'validation_error');
  assert.throws(() => controller.savePool({ name: '坏条目', entries: [{ provider: 'a' }] }), error => error.code === 'validation_error');
  assert.throws(() => controller.savePool({
    name: '重复',
    entries: [{ provider: 'a', model: 'm1' }, { provider: 'a', model: 'm1' }],
  }), error => error.code === 'validation_error');
  assert.throws(() => controller.savePool({
    name: '超限',
    entries: Array.from({ length: 33 }, (_, index) => ({ provider: 'a', model: `m${index}` })),
  }), error => error.code === 'validation_error');
  assert.equal(poolStore.saves, 3);
  assert.equal(controller.getState('s1').pools.length, 2);
});

test('first run has no pools and can create, select and reset its first pool', async () => {
  const poolStore = new MemoryPoolStore();
  const { controller } = setup({ config: {}, poolStore });
  assert.deepEqual(controller.getState('s1').pools, []);
  const saved = controller.savePool({ name: '首个池', entries: [{ provider: 'a', model: 'm1' }] });
  const selected = await controller.selectPool('s1', saved.id);
  assert.equal(selected.binding.current.label, 'a/m1');
  assert.deepEqual(controller.resetPools().pools, []);
  assert.equal(controller.getState('s1').binding, null);
  assert.equal(poolStore.pools, null);
});

test('custom pools persist, reconcile live bindings on edit, and can be deleted or reset', async () => {
  const poolStore = new MemoryPoolStore();
  const { controller, agent } = setup({ poolStore });
  const saved = controller.savePool({
    name: '自选池',
    entries: [{ provider: 'a', model: 'm1' }, { provider: 'b', model: 'm2' }],
  });

  await controller.selectPool('s1', saved.id);
  assert.equal(controller.getState('s1').binding.index, 0);
  // 调整顺序后，当前模型 m1 在新顺序中的位置会同步到绑定。
  controller.savePool({
    id: saved.id,
    name: '自选池',
    entries: [{ provider: 'b', model: 'm2' }, { provider: 'a', model: 'm1' }],
  });
  assert.equal(controller.getState('s1').binding.index, 1);
  assert.ok(controller.pending.size === 0);
  // 从池中移除当前模型会解除本会话的自动切换绑定，但不会改动模型本身。
  controller.savePool({
    id: saved.id,
    name: '只有备用',
    entries: [{ provider: 'b', model: 'm2' }],
  });
  assert.equal(controller.getState('s1').binding, null);
  assert.deepEqual(agent.model.current(), { provider: 'a', model: 'm1' });

  // 用新控制器模拟重启，读取同一持久化存储中的自定义池。
  const reloaded = setup({ poolStore, config: makeConfig() });
  assert.equal(reloaded.controller.getState('s1').customized, true);
  assert.deepEqual(reloaded.controller.getState('s1').pools.map(pool => pool.name), ['测试池', '只有备用']);
  const selected = await reloaded.controller.selectPool('s1', saved.id);
  assert.equal(selected.binding.current.label, 'b/m2');

  const deleted = controller.deletePool(saved.id);
  assert.deepEqual(deleted.pools.map(pool => pool.id), ['p']);
  assert.throws(() => controller.deletePool('p'), error => error.code === 'last_pool');
  assert.throws(() => controller.deletePool('missing'), error => error.code === 'unknown_pool');

  controller.savePool({ name: '临时池', entries: [{ provider: 'a', model: 'm1' }] });
  const reset = controller.resetPools();
  assert.equal(reset.customized, false);
  assert.deepEqual(reset.pools.map(pool => pool.id), ['p']);
  assert.equal(poolStore.clears, 1);
  assert.equal(poolStore.pools, null);
});

test('JsonPoolStore round-trips pools and falls back on corrupt files', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-model-pools-pools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, 'model-pools', 'pools.json');
  const store = new JsonPoolStore(filePath, quietLogger);
  assert.equal(store.load(), null);
  const pools = [{ id: 'mine', name: '我的池', description: '自定义', entries: [{ provider: 'a', model: 'm1' }] }];
  store.save(pools);
  assert.deepEqual(store.load(), pools);
  const controller = new PoolController({
    ctx: undefined,
    config: makeConfig(),
    store: new MemoryStore(),
    poolStore: store,
    logger: quietLogger,
  });
  assert.equal(controller.getState('s1').customized, true);
  assert.equal(controller.getState('s1').pools[0].id, 'mine');
  controller.resetPools();
  assert.equal(fs.existsSync(filePath), false);

  fs.writeFileSync(filePath, '{broken');
  assert.equal(store.load(), null);
  const fallback = new PoolController({
    ctx: undefined,
    config: makeConfig(),
    store: new MemoryStore(),
    poolStore: store,
    logger: quietLogger,
  });
  assert.equal(fallback.getState('s1').customized, false);
  assert.deepEqual(fallback.getState('s1').pools.map(pool => pool.id), ['p']);
});

test('pool store write failures surface as storage_error and do not change active pools', () => {
  const poolStore = new MemoryPoolStore();
  const { controller } = setup({ poolStore });
  poolStore.save = () => { throw new Error('disk full'); };
  assert.throws(() => controller.savePool({
    name: '不会写入',
    entries: [{ provider: 'a', model: 'm1' }],
  }), error => error.code === 'storage_error' && error.message.includes('disk full'));
  assert.deepEqual(controller.getState('s1').pools.map(pool => pool.id), ['p']);
  assert.equal(controller.getState('s1').customized, false);
});

test('RPC handler exposes catalog and custom pool CRUD with typed errors', async () => {
  const poolStore = new MemoryPoolStore();
  const llm = {
    listProviders: () => [{ id: 'a', name: 'Provider A' }],
    listModels: async () => [{ provider: 'a', id: 'm1', name: 'Model One' }],
  };
  const { controller } = setup({ poolStore, llm });
  const catalog = await callRpc(controller, { method: 'catalog' });
  assert.equal(catalog.status, 200);
  assert.equal(catalog.json.result.groups[0].models[0].model, 'm1');

  const invalid = await callRpc(controller, {
    method: 'savePool',
    sessionId: 's1',
    pool: { name: '', entries: [] },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.error.code, 'validation_error');

  const saved = await callRpc(controller, {
    method: 'savePool',
    sessionId: 's1',
    pool: { name: '自选池', entries: [{ provider: 'a', model: 'm1' }] },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.result.customized, true);
  assert.equal(saved.json.result.pools.length, 2);
  const customId = saved.json.result.pools[1].id;

  const selected = await callRpc(controller, { method: 'selectPool', sessionId: 's1', poolId: customId });
  assert.equal(selected.status, 200);
  assert.equal(selected.json.result.binding.poolId, customId);

  const deleted = await callRpc(controller, { method: 'deletePool', sessionId: 's1', poolId: customId });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.json.result.binding, null);
  assert.equal(deleted.json.result.pools.length, 1);

  const last = await callRpc(controller, { method: 'deletePool', sessionId: 's1', poolId: 'p' });
  assert.equal(last.status, 400);
  assert.equal(last.json.error.code, 'last_pool');

  const missing = await callRpc(controller, { method: 'deletePool', sessionId: 's1', poolId: 'missing' });
  assert.equal(missing.status, 400);
  assert.equal(missing.json.error.code, 'unknown_pool');

  const reset = await callRpc(controller, { method: 'resetPools', sessionId: 's1' });
  assert.equal(reset.status, 200);
  assert.equal(reset.json.result.customized, false);

  const tooLarge = await callRpc(controller, { method: 'catalog', padding: 'x'.repeat(33 * 1024) });
  assert.equal(tooLarge.status, 413);
  assert.equal(tooLarge.json.error.code, 'payload_too_large');
});

test('输入框状态依次显示图标、池名、提供商和序号，异常短提示独立于省略区', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'client', 'index.js'), 'utf8');
  assert.match(source, /h\(PoolIcon\),\s*h\('span', \{ className: 'dmp-chip-text' \}, binding\.poolName\),\s*h\('span', \{ className: 'dmp-chip-sep', 'aria-hidden': 'true' \}, '·'\),\s*h\('span', \{ className: 'dmp-chip-provider' \}, binding\.current\.provider\),\s*h\('span', \{ className: 'dmp-chip-sep', 'aria-hidden': 'true' \}, '·'\),\s*h\('span', \{ className: 'dmp-chip-index' \}, \(binding\.index \+ 1\) \+ '\/' \+ binding\.poolSize\),\s*exhausted \|\| warn \? h\('span', \{ className: 'dmp-chip-state' \}/);
  assert.match(source, /\.dmp-chip-text\{[^}]*text-overflow:ellipsis/);
  assert.match(source, /\.dmp-chip-provider\{[^}]*text-overflow:ellipsis/);
  assert.match(source, /\.dmp-chip-index\{flex:none/);
  assert.match(source, /'chip.label': '[^']*\{pool\}[^']*\{provider\}[^']*\{index\}\/\{size\}/);
  assert.match(source, /'chip.activeTitle': '[^']*\{pool\}[^']*\{index\}\/\{size\}[^']*\{route\}/);
});

test('模型菜单入口行不带图标，图标只出现在激活后的输入框状态里', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'client', 'index.js'), 'utf8');
  const menuRow = /function PoolMenuRow\(props\) \{[\s\S]*?\n    \}\n/.exec(source);
  assert.ok(menuRow, 'PoolMenuRow should exist');
  assert.doesNotMatch(menuRow[0], /PoolIcon/, 'menu row should not render an icon');
  assert.match(menuRow[0], /h\('span', \{ className: 'dmp-summary-label' \}, t\('row\.label'\)\)/);
  const chip = /function PoolStatusChip\(props\) \{[\s\S]*?\n    \}\n/.exec(source);
  assert.ok(chip, 'PoolStatusChip should exist');
  assert.match(chip[0], /h\(PoolIcon\)/);
});

test('detail pane leaves scrolling to the host menu container', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'client', 'index.js'), 'utf8');
  const paneRule = /'\.dmp-pane\{([^}]*)\}'/.exec(source);
  assert.ok(paneRule, 'dmp-pane style should exist');
  assert.doesNotMatch(paneRule[1], /(?:^|;)(?:max-height|overflow(?:-[xy])?|overscroll-behavior)\s*:/);
});

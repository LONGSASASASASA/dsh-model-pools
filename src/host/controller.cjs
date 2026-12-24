'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const {
  DEFAULT_FAILURES_BEFORE_SWITCH,
} = require('../protocol.cjs');

const MAX_FAILURES_BEFORE_SWITCH = 20;
const MAX_SUMMARY_CHARS = 120;
const MAX_POOLS = 24;
const MAX_POOL_ENTRIES = 32;
const MAX_POOL_NAME_CHARS = 80;
const MAX_POOL_DESCRIPTION_CHARS = 300;
const MAX_PROVIDER_CHARS = 100;
const MAX_MODEL_CHARS = 160;

function poolError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function clonePools(pools) {
  return (pools || []).map(pool => ({
    id: pool.id,
    name: pool.name,
    description: pool.description,
    entries: pool.entries.map(entry => ({
      provider: entry.provider,
      model: entry.model,
      ...(entry.reasoningEffort ? { reasoningEffort: entry.reasoningEffort } : {}),
    })),
  }));
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function sanitizeReasoningInfo(rawReasoning) {
  if (!rawReasoning || typeof rawReasoning !== 'object' || Array.isArray(rawReasoning)) return undefined;
  const efforts = [];
  const seen = new Set();
  for (const rawEffort of Array.isArray(rawReasoning.efforts) ? rawReasoning.efforts : []) {
    if (!rawEffort || typeof rawEffort !== 'object' || Array.isArray(rawEffort)) continue;
    const id = cleanText(rawEffort.id, 64);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const effort = { id, name: cleanText(rawEffort.name, 80) || id };
    const description = cleanText(rawEffort.description, 160);
    if (description) effort.description = description;
    efforts.push(effort);
  }
  if (efforts.length === 0) return undefined;
  const defaultEffort = cleanText(rawReasoning.defaultEffort, 64);
  return {
    efforts,
    ...(defaultEffort ? { defaultEffort } : {}),
  };
}

function sanitizePools(rawPools) {
  const pools = [];
  const usedPoolIds = new Set();
  if (!Array.isArray(rawPools)) return pools;
  for (const rawPool of rawPools) {
    if (!rawPool || typeof rawPool !== 'object') continue;
    const id = cleanText(rawPool.id, 64);
    if (!id || usedPoolIds.has(id)) continue;
    const entries = [];
    const usedRoutes = new Set();
    for (const rawEntry of Array.isArray(rawPool.entries) ? rawPool.entries : []) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const provider = cleanText(rawEntry.provider, 100);
      const model = cleanText(rawEntry.model, 160);
      if (!provider || !model) continue;
      const routeKey = `${provider}\u0000${model}`;
      if (usedRoutes.has(routeKey)) continue;
      usedRoutes.add(routeKey);
      const entry = { provider, model };
      const reasoningEffort = cleanText(rawEntry.reasoningEffort, 64);
      if (reasoningEffort) entry.reasoningEffort = reasoningEffort;
      entries.push(entry);
    }
    if (entries.length === 0) continue;
    usedPoolIds.add(id);
    pools.push({
      id,
      name: cleanText(rawPool.name, 80) || id,
      description: cleanText(rawPool.description, 300),
      entries,
    });
  }
  return pools;
}

function normalizeConfig(rawConfig) {
  const rawThreshold = rawConfig && rawConfig.failuresBeforeSwitch;
  const failuresBeforeSwitch = Number.isInteger(rawThreshold)
    && rawThreshold >= 1
    && rawThreshold <= MAX_FAILURES_BEFORE_SWITCH
    ? rawThreshold
    : DEFAULT_FAILURES_BEFORE_SWITCH;
  return { failuresBeforeSwitch, pools: sanitizePools(rawConfig && rawConfig.pools) };
}

function routeLabel(entry) {
  return `${entry.provider}/${entry.model}`;
}

function toSelection(entry) {
  const selection = { provider: entry.provider, model: entry.model };
  if (entry.reasoningEffort) selection.reasoningEffort = entry.reasoningEffort;
  return selection;
}

function errorCodeOf(failure) {
  return failure && typeof failure.code === 'string' && failure.code.length > 0
    ? failure.code
    : 'UNKNOWN';
}

function isLlmError(error) {
  return Boolean(error && typeof error === 'object' && error.failure && typeof error.failure.code === 'string');
}

function describeFailure(failure) {
  const code = errorCodeOf(failure);
  const rawMessage = failure && typeof failure.message === 'string'
    ? failure.message.replace(/\s+/g, ' ').trim()
    : '';
  const message = rawMessage.length > 180 ? `${rawMessage.slice(0, 179)}…` : rawMessage;
  return message ? `${code}: ${message}` : code;
}

function boundSummary(summary) {
  return summary.length <= MAX_SUMMARY_CHARS
    ? summary
    : `${summary.slice(0, MAX_SUMMARY_CHARS - 1)}…`;
}

class JsonBindingStore {
  constructor(filePath, logger) {
    this.filePath = filePath;
    this.logger = logger;
  }

  load() {
    let raw;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        this.logger.warn(`读取绑定状态失败：${error && error.message ? error.message : String(error)}`);
      }
      return new Map();
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !parsed.bindings || typeof parsed.bindings !== 'object') {
        return new Map();
      }
      return new Map(Object.entries(parsed.bindings));
    } catch (error) {
      this.logger.warn(`绑定状态不是有效 JSON，已忽略：${error && error.message ? error.message : String(error)}`);
      return new Map();
    }
  }

  save(bindings) {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const sorted = [...bindings.entries()].sort(([left], [right]) => left.localeCompare(right));
      const payload = JSON.stringify({
        version: 1,
        updatedAt: new Date().toISOString(),
        bindings: Object.fromEntries(sorted),
      }, null, 2);
      const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(temporaryPath, payload, { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(temporaryPath, this.filePath);
    } catch (error) {
      this.logger.warn(`保存绑定状态失败：${error && error.message ? error.message : String(error)}`);
    }
  }
}

class JsonPoolStore {
  constructor(filePath, logger) {
    this.filePath = filePath;
    this.logger = logger;
  }

  load() {
    let raw;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        this.logger.warn(`读取自定义模型池失败：${error && error.message ? error.message : String(error)}`);
      }
      return null;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.pools)) {
        this.logger.warn('自定义模型池文件格式无效，已回退到插件默认池。');
        return null;
      }
      return parsed.pools;
    } catch (error) {
      this.logger.warn(`自定义模型池不是有效 JSON，已回退到插件默认池：${error && error.message ? error.message : String(error)}`);
      return null;
    }
  }

  save(pools) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const payload = JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      pools,
    }, null, 2);
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, payload, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporaryPath, this.filePath);
  }

  clear() {
    try {
      fs.unlinkSync(this.filePath);
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
  }
}

function defaultStatePath() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'model-pools', 'state.json');
}

function defaultPoolStorePath() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'model-pools', 'pools.json');
}

class PoolController {
  /**
   * @param {object} options
   * @param {any} options.ctx cordis 上下文；按需读取 agents / sessionController
   * @param {object} [options.config] cordis.patch.yml 传入的原始插件配置
   * @param {JsonBindingStore|{load:()=>Map<string, any>, save:(bindings:Map<string, any>)=>void}} [options.store]
   * @param {{info:(message:string)=>void, warn:(message:string)=>void}} [options.logger]
   */
  constructor(options) {
    const opts = options || {};
    this.ctx = opts.ctx;
    this.config = normalizeConfig(opts.config);
    this.defaultPools = clonePools(this.config.pools);
    this.poolStore = opts.poolStore || null;
    this.usingCustomPools = false;
    const fallbackLogger = {
      info(message) { try { console.info(`dsh-model-pools: ${message}`); } catch { /* 日志不得抛错 */ } },
      warn(message) { try { console.warn(`dsh-model-pools: ${message}`); } catch { /* 日志不得抛错 */ } },
    };
    this.logger = opts.logger || fallbackLogger;
    this.loadCustomPools();
    this.poolsById = new Map(this.config.pools.map(pool => [pool.id, pool]));
    this.store = opts.store || new JsonBindingStore(defaultStatePath(), this.logger);
    this.bindings = new Map();
    this.pending = new Map();
    this.handled = new Map();
    this.disposed = false;
    this.internalSelecting = false;
    this.loadBindings();
  }

  loadCustomPools() {
    if (!this.poolStore || typeof this.poolStore.load !== 'function') return;
    let rawPools;
    try {
      rawPools = this.poolStore.load();
    } catch (error) {
      this.logger.warn(`读取自定义模型池失败：${error && error.message ? error.message : String(error)}`);
      return;
    }
    if (!rawPools) return;
    const cleaned = sanitizePools(rawPools);
    if (cleaned.length === 0) {
      this.logger.warn('自定义模型池文件没有可用模型池，已回退到插件默认池。');
      return;
    }
    this.config = { ...this.config, pools: cleaned };
    this.usingCustomPools = true;
  }

  persistPools(pools) {
    if (!this.poolStore || typeof this.poolStore.save !== 'function') return;
    try {
      this.poolStore.save(clonePools(pools));
    } catch (error) {
      throw poolError('storage_error', `保存模型池失败：${error && error.message ? error.message : String(error)}`);
    }
  }

  applyPools(nextPools) {
    this.config = { ...this.config, pools: nextPools };
    this.poolsById = new Map(nextPools.map(pool => [pool.id, pool]));
    this.reconcileBindingsAfterPoolChange();
  }

  reconcileBindingsAfterPoolChange() {
    let changed = false;
    for (const sessionId of [...this.bindings.keys()]) {
      const binding = this.bindings.get(sessionId);
      const pool = this.poolsById.get(binding.poolId);
      if (!pool || binding.index < 0 || binding.index >= pool.entries.length) {
        this.bindings.delete(sessionId);
        this.clearPending(sessionId);
        this.handled.delete(sessionId);
        changed = true;
        continue;
      }
      const live = this.liveAgent(sessionId);
      if (live) this.reconcileAgent(live);
    }
    if (changed) this.saveBindings();
  }

  async getCatalog() {
    let llm;
    try {
      llm = this.ctx && typeof this.ctx.get === 'function' ? this.ctx.get('llm') : undefined;
      if (!llm && this.ctx) llm = this.ctx.llm;
    } catch {
      llm = undefined;
    }
    if (!llm || typeof llm.listProviders !== 'function' || typeof llm.listModels !== 'function') {
      throw poolError('catalog_unavailable', '当前环境未提供模型目录，无法选择模型');
    }
    let providers;
    try {
      providers = llm.listProviders();
    } catch (error) {
      throw poolError('catalog_unavailable', `读取模型目录失败：${error && error.message ? error.message : String(error)}`);
    }
    if (!Array.isArray(providers)) {
      throw poolError('catalog_unavailable', '模型目录返回了无法识别的数据');
    }
    const results = await Promise.all(providers.map(async (provider) => {
      if (!provider || typeof provider.id !== 'string' || provider.id.length === 0) return null;
      const providerName = cleanText(provider.name, 100) || provider.id;
      try {
        const models = await llm.listModels(provider.id);
        const seen = new Set();
        const items = [];
        for (const model of Array.isArray(models) ? models : []) {
          if (!model || typeof model.id !== 'string' || model.id.length === 0) continue;
          if (seen.has(model.id)) continue;
          seen.add(model.id);
          let reasoningSource = model.reasoning;
          if (typeof llm.resolveModelInfo === 'function') {
            const resolved = await llm.resolveModelInfo(provider.id, model.id);
            if (resolved && resolved.reasoning !== undefined) reasoningSource = resolved.reasoning;
          }
          const reasoning = sanitizeReasoningInfo(reasoningSource);
          const item = {
            provider: provider.id,
            model: model.id,
            name: cleanText(model.name, 160) || model.id,
          };
          if (reasoning) item.reasoning = reasoning;
          const description = cleanText(model.description, 200);
          if (description) item.description = description;
          const badgeText = typeof model.badge === 'string'
            ? model.badge
            : model.badge && typeof model.badge.text === 'string'
              ? model.badge.text
              : '';
          const badge = cleanText(badgeText, 40);
          if (badge) item.badge = badge;
          items.push(item);
        }
        // 没有模型的 provider 不占位置；用户只需要看到真正可选的模型分组。
        return items.length > 0
          ? { group: { provider: provider.id, name: providerName, models: items }, failure: null }
          : { group: null, failure: null };
      } catch (error) {
        return {
          group: null,
          failure: {
            provider: provider.id,
            name: providerName,
            message: cleanText(error && error.message ? error.message : String(error), 200) || '读取失败',
          },
        };
      }
    }));
    return {
      groups: results.filter(Boolean).map(result => result.group).filter(Boolean),
      failures: results.filter(Boolean).map(result => result.failure).filter(Boolean),
    };
  }

  normalizePoolInput(rawPool) {
    if (!rawPool || typeof rawPool !== 'object' || Array.isArray(rawPool)) {
      throw poolError('validation_error', '模型池数据无效');
    }
    const name = cleanText(rawPool.name, MAX_POOL_NAME_CHARS);
    if (!name) throw poolError('validation_error', '请输入模型池名称');
    if (!Array.isArray(rawPool.entries) || rawPool.entries.length === 0) {
      throw poolError('validation_error', '模型池至少需要一个模型');
    }
    if (rawPool.entries.length > MAX_POOL_ENTRIES) {
      throw poolError('validation_error', `每个模型池最多包含 ${MAX_POOL_ENTRIES} 个模型`);
    }
    const entries = [];
    const usedRoutes = new Set();
    for (const rawEntry of rawPool.entries) {
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
        throw poolError('validation_error', '模型条目格式无效');
      }
      const provider = cleanText(rawEntry.provider, MAX_PROVIDER_CHARS);
      const model = cleanText(rawEntry.model, MAX_MODEL_CHARS);
      if (!provider || !model) throw poolError('validation_error', '模型条目缺少 provider 或 model');
      const routeKey = `${provider}\u0000${model}`;
      if (usedRoutes.has(routeKey)) {
        throw poolError('validation_error', '同一个模型池中不能重复选择同一个模型');
      }
      usedRoutes.add(routeKey);
      const entry = { provider, model };
      const reasoningEffort = cleanText(rawEntry.reasoningEffort, 64);
      if (reasoningEffort) entry.reasoningEffort = reasoningEffort;
      entries.push(entry);
    }
    return { name, entries };
  }

  savePool(rawPool) {
    const normalized = this.normalizePoolInput(rawPool);
    const rawId = rawPool.id;
    if (rawId !== undefined && rawId !== null && typeof rawId !== 'string') {
      throw poolError('validation_error', '模型池 id 无效');
    }
    const existingId = typeof rawId === 'string' ? cleanText(rawId, 80) : '';
    let nextPools;
    let savedId;
    if (existingId) {
      const existing = this.poolsById.get(existingId);
      if (!existing) throw poolError('unknown_pool', '模型池不存在');
      const description = rawPool.description === undefined
        ? existing.description
        : cleanText(rawPool.description, MAX_POOL_DESCRIPTION_CHARS);
      savedId = existing.id;
      nextPools = this.config.pools.map(pool => pool.id === existingId
        ? { id: existing.id, name: normalized.name, description, entries: normalized.entries }
        : pool);
    } else {
      if (this.config.pools.length >= MAX_POOLS) {
        throw poolError('too_many_pools', `最多保留 ${MAX_POOLS} 个模型池`);
      }
      do {
        savedId = `pool-${randomUUID().slice(0, 8)}`;
      } while (this.poolsById.has(savedId));
      const description = cleanText(rawPool.description, MAX_POOL_DESCRIPTION_CHARS) || '自定义模型池';
      nextPools = [...this.config.pools, {
        id: savedId,
        name: normalized.name,
        description,
        entries: normalized.entries,
      }];
    }
    this.persistPools(nextPools);
    this.applyPools(nextPools);
    this.usingCustomPools = true;
    const saved = this.poolsById.get(savedId);
    this.logger.info(`已保存模型池“${saved.name}”（${saved.entries.length} 个模型）`);
    return clonePools([saved])[0];
  }

  deletePool(poolId) {
    const id = typeof poolId === 'string' ? cleanText(poolId, 80) : '';
    if (!id || !this.poolsById.has(id)) throw poolError('unknown_pool', '模型池不存在');
    if (this.config.pools.length <= 1) throw poolError('last_pool', '至少保留一个模型池');
    const nextPools = this.config.pools.filter(pool => pool.id !== id);
    this.persistPools(nextPools);
    this.applyPools(nextPools);
    this.usingCustomPools = true;
    this.logger.info(`已删除模型池“${id}”`);
    return this.getState();
  }

  resetPools() {
    if (this.poolStore) {
      try {
        if (typeof this.poolStore.clear === 'function') {
          this.poolStore.clear();
        } else if (typeof this.poolStore.save === 'function') {
          this.poolStore.save(clonePools(this.defaultPools));
        }
      } catch (error) {
        throw poolError('storage_error', `恢复默认模型池失败：${error && error.message ? error.message : String(error)}`);
      }
    }
    this.applyPools(clonePools(this.defaultPools));
    this.usingCustomPools = false;
    this.logger.info('已恢复插件默认模型池');
    return this.getState();
  }

  loadBindings() {
    let loaded;
    try {
      loaded = this.store.load();
    } catch (error) {
      this.logger.warn(`加载绑定状态失败：${error && error.message ? error.message : String(error)}`);
      return;
    }
    if (!(loaded instanceof Map)) return;
    for (const [sessionId, raw] of loaded) {
      if (typeof sessionId !== 'string' || sessionId.length === 0) continue;
      if (!raw || typeof raw !== 'object') continue;
      const pool = this.poolsById.get(raw.poolId);
      if (!pool) continue;
      if (!Number.isInteger(raw.index) || raw.index < 0 || raw.index >= pool.entries.length) continue;
      const failures = Number.isFinite(raw.failures) && raw.failures >= 0 ? Math.floor(raw.failures) : 0;
      this.bindings.set(sessionId, {
        poolId: raw.poolId,
        index: raw.index,
        failures,
        exhausted: raw.exhausted === true,
      });
    }
  }

  saveBindings() {
    try {
      this.store.save(this.bindings);
    } catch (error) {
      this.logger.warn(`持久化绑定状态失败：${error && error.message ? error.message : String(error)}`);
    }
  }

  liveAgent(sessionId) {
    try {
      const registry = this.ctx && typeof this.ctx.get === 'function' ? this.ctx.get('agents') : undefined;
      return registry && typeof registry.get === 'function' ? registry.get(sessionId) : undefined;
    } catch {
      return undefined;
    }
  }

  async resolveAgent(sessionId) {
    const live = this.liveAgent(sessionId);
    if (live) return live;
    let controller;
    try {
      controller = this.ctx && typeof this.ctx.get === 'function' ? this.ctx.get('sessionController') : undefined;
    } catch {
      controller = undefined;
    }
    if (controller && typeof controller.resolveAgent === 'function') {
      const found = await controller.resolveAgent(sessionId);
      if (found && found.agent) return found.agent;
      const error = new Error(found && found.error && found.error.message ? found.error.message : '无法打开该会话');
      error.code = 'session_unavailable';
      throw error;
    }
    const error = new Error('找不到该会话的活动 Agent');
    error.code = 'session_unavailable';
    throw error;
  }

  poolForBinding(binding) {
    return binding ? this.poolsById.get(binding.poolId) : undefined;
  }

  currentEntry(binding, pool) {
    return pool && binding && pool.entries[binding.index];
  }

  reconcileAgent(agent) {
    const sessionId = agent && agent.session && agent.session.id;
    if (!sessionId) return;
    const binding = this.bindings.get(sessionId);
    if (!binding) return;
    const pool = this.poolForBinding(binding);
    if (!pool) {
      this.bindings.delete(sessionId);
      this.clearPending(sessionId);
      this.saveBindings();
      return;
    }
    let current;
    try {
      current = agent.model && typeof agent.model.current === 'function' ? agent.model.current() : undefined;
    } catch {
      current = undefined;
    }
    if (!current) {
      this.bindings.delete(sessionId);
      this.clearPending(sessionId);
      this.saveBindings();
      return;
    }
    const index = pool.entries.findIndex(entry => entry.provider === current.provider && entry.model === current.model);
    if (index < 0) {
      this.bindings.delete(sessionId);
      this.clearPending(sessionId);
      this.saveBindings();
      return;
    }
    if (binding.index !== index) {
      binding.index = index;
      this.saveBindings();
    }
  }

  onAgentCreated(payload) {
    if (!payload || !payload.agent) return;
    try {
      this.reconcileAgent(payload.agent);
    } catch (error) {
      this.logger.warn(`同步会话绑定失败：${error && error.message ? error.message : String(error)}`);
    }
  }

  onAgentStatus(payload) {
    if (!payload || !payload.agent) return;
    if (payload.status !== 'idle') return;
    const sessionId = payload.agent.session && payload.agent.session.id;
    if (sessionId) this.tryFlushPending(sessionId);
  }

  onSessionEvent(session, event) {
    if (!session || !event || typeof event.type !== 'string') return;
    const sessionId = session.id;
    if (!sessionId) return;
    const binding = this.bindings.get(sessionId);

    if (event.type === 'turn/end') {
      if (event.data && event.data.reason && event.data.reason.kind === 'aborted') {
        this.clearPending(sessionId);
      }
      return;
    }

    if (event.type === 'model/selection') {
      if (this.internalSelecting) return;
      if (!binding) return;
      const selection = event.data;
      const pool = this.poolForBinding(binding);
      const index = pool && selection
        ? pool.entries.findIndex(entry => entry.provider === selection.provider && entry.model === selection.model)
        : -1;
      if (index >= 0) {
        if (binding.index !== index || binding.failures !== 0 || binding.exhausted) {
          binding.index = index;
          binding.failures = 0;
          binding.exhausted = false;
          this.saveBindings();
        }
      } else {
        this.bindings.delete(sessionId);
        this.clearPending(sessionId);
        this.handled.delete(sessionId);
        this.saveBindings();
      }
      return;
    }

    if (event.type === 'assistant/message') {
      if (!binding) return;
      if (binding.failures !== 0 || binding.exhausted) {
        binding.failures = 0;
        binding.exhausted = false;
        this.saveBindings();
      }
      return;
    }

    if (event.type === 'user/message') {
      const source = event.data && event.data.source;
      if (!source || source.kind !== 'user') return;
      this.clearPending(sessionId);
      if (!binding) return;
      if (binding.failures !== 0 || binding.exhausted) {
        binding.failures = 0;
        binding.exhausted = false;
        this.saveBindings();
      }
    }
  }

  rememberHandled(sessionId, turn, step) {
    this.handled.set(sessionId, { turn, step });
  }

  wasHandled(sessionId, turn, step) {
    const handled = this.handled.get(sessionId);
    if (!handled) return false;
    if (handled.turn !== turn || handled.step !== step) return false;
    this.handled.delete(sessionId);
    return true;
  }

  applySelection(agent, entry) {
    if (!agent || !agent.model || typeof agent.model.select !== 'function') {
      throw new Error('Agent 不支持模型选择');
    }
    this.internalSelecting = true;
    try {
      agent.model.select(toSelection(entry));
    } finally {
      this.internalSelecting = false;
    }
  }

  /** 达到连续失败阈值后前进到池内下一个模型；若已是最后一个则标记耗尽并停止自动续跑。 */
  advanceAfterFailure(agent, failure) {
    const sessionId = agent.session.id;
    const binding = this.bindings.get(sessionId);
    if (!binding) return { switched: false, exhausted: false };
    const pool = this.poolForBinding(binding);
    if (!pool) {
      this.bindings.delete(sessionId);
      this.saveBindings();
      return { switched: false, exhausted: true, pool: undefined };
    }
    const from = pool.entries[binding.index];
    const nextIndex = binding.index + 1;
    if (nextIndex >= pool.entries.length) {
      binding.failures = 0;
      binding.exhausted = true;
      this.clearPending(sessionId);
      this.saveBindings();
      this.logger.warn(`模型池“${pool.name}”已用尽，停止自动续跑（会话 ${sessionId}）`);
      return { switched: false, exhausted: true, pool, from };
    }
    const to = pool.entries[nextIndex];
    try {
      this.applySelection(agent, to);
    } catch (error) {
      binding.failures = 0;
      binding.exhausted = true;
      this.clearPending(sessionId);
      this.saveBindings();
      this.logger.warn(`切换到 ${routeLabel(to)} 失败：${error && error.message ? error.message : String(error)}`);
      return { switched: false, exhausted: true, pool, from, error };
    }
    binding.index = nextIndex;
    binding.failures = 0;
    binding.exhausted = false;
    this.saveBindings();
    this.logger.info(`模型池“${pool.name}”从 ${routeLabel(from)} 切换到 ${routeLabel(to)}（${describeFailure(failure)}）`);
    return { switched: true, exhausted: false, pool, from, to };
  }

  continuationMessage(pool, kind, details) {
    const threshold = this.config.failuresBeforeSwitch;
    const failure = details && details.failure;
    if (kind === 'switch') {
      const from = details.from;
      const to = details.to;
      const reason = describeFailure(failure);
      const summary = boundSummary(`模型池“${pool.name}”：${routeLabel(from)} 连续失败 ${threshold} 次，已切换到 ${routeLabel(to)}，自动续跑`);
      const text = [
        '[模型池自动续跑]',
        `模型池“${pool.name}”中的 ${routeLabel(from)} 连续失败 ${threshold} 次（最近错误：${reason}）。`,
        `已切换到 ${routeLabel(to)}，上一轮因此中断。请根据已有对话、工具结果和当前文件状态，从中断处继续完成用户任务，不要重复已经完成的工作，也不要向用户复述这条自动通知。`,
      ].join('\n');
      return {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'model-pool', form: 'notice', summary },
      };
    }
    const failures = details && details.failures ? details.failures : 1;
    const entry = details && details.entry;
    const route = entry ? routeLabel(entry) : pool.name;
    const reason = describeFailure(failure);
    const summary = boundSummary(`模型池“${pool.name}”：${route} 第 ${failures}/${threshold} 次请求失败，自动续跑`);
    const text = [
      '[模型池自动续跑]',
      `模型调用在进入模型池前失败（最近错误：${reason}；当前计数 ${failures}/${threshold}）。`,
      `仍使用 ${route} 重试，请根据已有上下文从中断处继续完成用户任务，不要重复已经完成的工作，也不要向用户复述这条自动通知。`,
    ].join('\n');
    return {
      id: randomUUID(),
      role: 'user',
      content: [{ type: 'text', text }],
      source: { kind: 'model-pool', form: 'notice', summary },
    };
  }

  clearPending(sessionId) {
    const pending = this.pending.get(sessionId);
    if (!pending) return;
    if (pending.signal && pending.onAbort) pending.signal.removeEventListener('abort', pending.onAbort);
    this.pending.delete(sessionId);
  }

  scheduleContinuation(agent, message, signal) {
    if (this.disposed) return;
    const sessionId = agent && agent.session && agent.session.id;
    if (!sessionId || !this.bindings.has(sessionId)) return;
    this.clearPending(sessionId);
    const pending = { agent, message, signal, onAbort: null };
    pending.onAbort = () => {
      if (this.pending.get(sessionId) === pending) this.clearPending(sessionId);
    };
    this.pending.set(sessionId, pending);
    if (signal) {
      signal.addEventListener('abort', pending.onAbort, { once: true });
      if (signal.aborted) pending.onAbort();
    }
    queueMicrotask(() => this.tryFlushPending(sessionId));
  }

  tryFlushPending(sessionId) {
    if (this.disposed) return;
    const pending = this.pending.get(sessionId);
    if (!pending) return;
    if (pending.signal && pending.signal.aborted) {
      this.clearPending(sessionId);
      return;
    }
    const live = this.liveAgent(sessionId) || pending.agent;
    if (!live || live !== pending.agent) {
      this.clearPending(sessionId);
      return;
    }
    if (live.status !== 'idle') return;
    this.clearPending(sessionId);
    try {
      live.followup(pending.message);
    } catch (error) {
      this.logger.warn(`自动续跑入队失败：${error && error.message ? error.message : String(error)}`);
    }
  }

  async onRequestError(payload, next) {
    if (this.disposed || !payload) return typeof next === 'function' ? next() : undefined;
    try {
      const failure = payload.failure || {};
      if (payload.signal && payload.signal.aborted) return undefined;
      if (failure.code === 'ABORTED') return undefined;
      const agent = payload.agent;
      const sessionId = agent && agent.session && agent.session.id;
      const binding = sessionId ? this.bindings.get(sessionId) : undefined;
      if (!binding) return typeof next === 'function' ? await next() : undefined;
      if (binding.exhausted) return undefined;

      binding.failures += 1;
      const threshold = this.config.failuresBeforeSwitch;
      if (binding.failures < threshold) {
        this.saveBindings();
        let action;
        if (typeof next === 'function') {
          try {
            action = await next();
          } catch (error) {
            this.logger.warn(`内置重试处理失败：${error && error.message ? error.message : String(error)}`);
            action = undefined;
          }
        }
        return action && action.kind === 'retry' ? action : { kind: 'retry' };
      }

      this.rememberHandled(sessionId, payload.turn, payload.step);
      const outcome = this.advanceAfterFailure(agent, failure);
      if (outcome.switched) {
        this.scheduleContinuation(
          agent,
          this.continuationMessage(outcome.pool, 'switch', { from: outcome.from, to: outcome.to, failure }),
          payload.signal,
        );
      }
      return undefined;
    } catch (error) {
      this.logger.warn(`处理请求失败事件出错：${error && error.message ? error.message : String(error)}`);
      return undefined;
    }
  }

  onAgentError(payload) {
    if (this.disposed || !payload) return;
    try {
      const agent = payload.agent;
      const sessionId = agent && agent.session && agent.session.id;
      if (!sessionId) return;
      const binding = this.bindings.get(sessionId);
      if (!binding) return;
      if (!isLlmError(payload.error)) return;
      const failure = payload.error.failure;
      if (failure.code === 'ABORTED') return;
      if (this.wasHandled(sessionId, payload.turn, payload.step)) return;
      if (binding.exhausted) return;

      binding.failures += 1;
      const threshold = this.config.failuresBeforeSwitch;
      if (binding.failures < threshold) {
        this.saveBindings();
        const pool = this.poolForBinding(binding);
        if (!pool) return;
        const entry = this.currentEntry(binding, pool);
        this.scheduleContinuation(
          agent,
          this.continuationMessage(pool, 'retry', { failures: binding.failures, entry, failure }),
        );
        return;
      }

      const outcome = this.advanceAfterFailure(agent, failure);
      if (outcome.switched) {
        this.scheduleContinuation(
          agent,
          this.continuationMessage(outcome.pool, 'switch', { from: outcome.from, to: outcome.to, failure }),
        );
      }
    } catch (error) {
      this.logger.warn(`处理 Agent 错误事件出错：${error && error.message ? error.message : String(error)}`);
    }
  }

  getState(sessionId) {
    const pools = this.config.pools.map(pool => ({
      id: pool.id,
      name: pool.name,
      description: pool.description,
      entries: pool.entries.map(entry => ({
        provider: entry.provider,
        model: entry.model,
        ...(entry.reasoningEffort ? { reasoningEffort: entry.reasoningEffort } : {}),
        label: routeLabel(entry),
      })),
    }));
    let binding = null;
    if (sessionId) {
      const current = this.bindings.get(sessionId);
      const pool = this.poolForBinding(current);
      const entry = this.currentEntry(current, pool);
      if (current && pool && entry) {
        binding = {
          poolId: current.poolId,
          poolName: pool.name,
          index: current.index,
          poolSize: pool.entries.length,
          failures: current.failures,
          exhausted: current.exhausted === true,
          current: {
            provider: entry.provider,
            model: entry.model,
            ...(entry.reasoningEffort ? { reasoningEffort: entry.reasoningEffort } : {}),
            label: routeLabel(entry),
          },
        };
      }
    }
    return {
      failuresBeforeSwitch: this.config.failuresBeforeSwitch,
      customized: this.usingCustomPools,
      pools,
      binding,
    };
  }

  async selectPool(sessionId, poolId) {
    const pool = this.poolsById.get(poolId);
    if (!pool) {
      const error = new Error('模型池不存在');
      error.code = 'unknown_pool';
      throw error;
    }
    const agent = await this.resolveAgent(sessionId);
    const previous = this.bindings.get(sessionId);
    const previousCopy = previous ? { ...previous } : undefined;
    this.clearPending(sessionId);
    this.handled.delete(sessionId);
    this.bindings.set(sessionId, {
      poolId: pool.id,
      index: 0,
      failures: 0,
      exhausted: false,
    });
    try {
      this.applySelection(agent, pool.entries[0]);
    } catch (error) {
      if (previousCopy) this.bindings.set(sessionId, previousCopy);
      else this.bindings.delete(sessionId);
      this.saveBindings();
      throw error;
    }
    this.saveBindings();
    this.logger.info(`会话 ${sessionId} 启用模型池“${pool.name}”，优先使用 ${routeLabel(pool.entries[0])}`);
    return this.getState(sessionId);
  }

  clearPool(sessionId) {
    const removed = this.bindings.delete(sessionId);
    this.clearPending(sessionId);
    this.handled.delete(sessionId);
    if (removed) this.saveBindings();
    return this.getState(sessionId);
  }

  dispose() {
    this.disposed = true;
    for (const sessionId of this.pending.keys()) this.clearPending(sessionId);
    this.handled.clear();
    this.bindings.clear();
  }
}

module.exports = {
  PoolController,
  JsonBindingStore,
  JsonPoolStore,
  defaultStatePath,
  defaultPoolStorePath,
  normalizeConfig,
  sanitizePools,
  isLlmError,
  describeFailure,
  routeLabel,
  toSelection,
};

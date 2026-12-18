'use strict';

const { PLUGIN_ID, VERSION } = require('../protocol.cjs');
const {
  PoolController,
  JsonPoolStore,
  defaultPoolStorePath,
} = require('./controller.cjs');
const { registerRpc } = require('./rpc.cjs');

function makeLogger(ctx) {
  const write = (level, message) => {
    try {
      const logger = ctx && ctx.logger;
      if (logger && typeof logger[level] === 'function') {
        logger[level](`[dsh-model-pools] ${message}`);
      }
    } catch {
      /* 日志不得影响模型切换 */
    }
  };
  return {
    info(message) { write('info', message); },
    warn(message) { write('warn', message); },
  };
}

/** @type {{ name: string, version: string, inject: string[], apply: (ctx: any, config?: any) => void }} */
const plugin = {
  name: PLUGIN_ID,
  version: VERSION,
  inject: [],
  apply(ctx, config) {
    const logger = makeLogger(ctx);
    const controller = new PoolController({
      ctx,
      config,
      logger,
      poolStore: new JsonPoolStore(defaultPoolStorePath(), logger),
    });

    ctx.on('agent/created', payload => controller.onAgentCreated(payload));
    ctx.on('agent/status', payload => controller.onAgentStatus(payload));
    ctx.on('session/event', (session, event) => controller.onSessionEvent(session, event));
    ctx.on('agent/error', payload => controller.onAgentError(payload));
    ctx.on('agent/request-error', (payload, next) => controller.onRequestError(payload, next), { prepend: true });

    const mountRpc = (scope) => {
      try {
        const dispose = registerRpc(scope, controller);
        if (typeof dispose === 'function' && typeof scope.effect === 'function') {
          scope.effect(() => dispose, 'dsh-model-pools: rpc route');
        }
      } catch (error) {
        logger.warn(`注册 RPC 路由失败：${error && error.message ? error.message : String(error)}`);
      }
    };

    if (typeof ctx.inject === 'function') {
      ctx.inject(['webServer'], mountRpc);
    } else if (ctx.webServer && typeof ctx.webServer.register === 'function') {
      mountRpc(ctx);
    }

    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => controller.dispose(), 'dsh-model-pools: controller');
    }

    try {
      const registry = typeof ctx.get === 'function' ? ctx.get('agents') : ctx.agents;
      if (registry && typeof registry.list === 'function') {
        for (const agent of registry.list()) controller.onAgentCreated({ agent });
      }
    } catch (error) {
      logger.warn(`初始化现有会话绑定失败：${error && error.message ? error.message : String(error)}`);
    }
  },
};

module.exports = plugin;
module.exports.default = plugin;
module.exports.plugin = plugin;

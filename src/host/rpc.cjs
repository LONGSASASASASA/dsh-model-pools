'use strict';

const {
  RPC_PATH,
  METHODS,
} = require('../protocol.cjs');

const MAX_BODY_BYTES = 32 * 1024;

const ERROR_STATUS = new Map([
  ['validation_error', 400],
  ['unknown_pool', 400],
  ['last_pool', 400],
  ['too_many_pools', 400],
  ['session_unavailable', 404],
  ['catalog_unavailable', 503],
  ['storage_error', 500],
]);

class RpcError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  if (res.headersSent && typeof res.end === 'function') {
    res.end(body);
    return;
  }
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function isTrustedRequest(req) {
  const headers = (req && req.headers) || {};
  const site = String(headers['sec-fetch-site'] || '').toLowerCase();
  if (site === 'cross-site') return false;
  const origin = headers.origin;
  if (origin) {
    try {
      const parsed = new URL(String(origin));
      const host = String(headers.host || '').toLowerCase();
      if (host && parsed.host.toLowerCase() !== host) return false;
      if (!host && parsed.hostname && !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(parsed.hostname)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function readBody(req, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buffer.length;
    if (size > maxBytes) throw new RpcError('payload_too_large', '请求体过大', 413);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function requireId(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 240) {
    throw new RpcError('invalid_request', `${field} 无效`, 400);
  }
  return value;
}

function createRpcHandler(controller) {
  return async function handler(req, res) {
    if (!req || req.method !== 'POST') {
      if (res && typeof res.setHeader === 'function') {
        try { res.setHeader('allow', 'POST'); } catch { /* 响应可能已经结束 */ }
      }
      sendJson(res, 405, { ok: false, error: { code: 'method_not_allowed', message: '只接受 POST 请求' } });
      return;
    }
    if (!isTrustedRequest(req)) {
      sendJson(res, 403, { ok: false, error: { code: 'forbidden', message: '拒绝跨站请求' } });
      return;
    }
    const contentType = String((req.headers && req.headers['content-type']) || '');
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      sendJson(res, 415, { ok: false, error: { code: 'unsupported_media_type', message: '只接受 application/json' } });
      return;
    }
    let body;
    try {
      const text = await readBody(req, MAX_BODY_BYTES);
      body = JSON.parse(text);
    } catch (error) {
      const status = error instanceof RpcError ? error.status : 400;
      sendJson(res, status, {
        ok: false,
        error: {
          code: error instanceof RpcError ? error.code : 'invalid_json',
          message: error instanceof RpcError ? error.message : '请求体不是有效 JSON',
        },
      });
      return;
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '请求体必须是 JSON 对象' } });
      return;
    }

    try {
      switch (body.method) {
        case METHODS.STATE: {
          const sessionId = requireId(body.sessionId, 'sessionId');
          sendJson(res, 200, { ok: true, result: controller.getState(sessionId) });
          return;
        }
        case METHODS.CATALOG: {
          const result = await controller.getCatalog();
          sendJson(res, 200, { ok: true, result });
          return;
        }
        case METHODS.SELECT_POOL: {
          const sessionId = requireId(body.sessionId, 'sessionId');
          const poolId = requireId(body.poolId, 'poolId');
          const result = await controller.selectPool(sessionId, poolId);
          sendJson(res, 200, { ok: true, result });
          return;
        }
        case METHODS.CLEAR_POOL: {
          const sessionId = requireId(body.sessionId, 'sessionId');
          const result = controller.clearPool(sessionId);
          sendJson(res, 200, { ok: true, result });
          return;
        }
        case METHODS.SAVE_POOL: {
          const sessionId = requireId(body.sessionId, 'sessionId');
          controller.savePool(body.pool);
          sendJson(res, 200, { ok: true, result: controller.getState(sessionId) });
          return;
        }
        case METHODS.DELETE_POOL: {
          const sessionId = requireId(body.sessionId, 'sessionId');
          const poolId = requireId(body.poolId, 'poolId');
          controller.deletePool(poolId);
          sendJson(res, 200, { ok: true, result: controller.getState(sessionId) });
          return;
        }
        case METHODS.RESET_POOLS: {
          const sessionId = requireId(body.sessionId, 'sessionId');
          controller.resetPools();
          sendJson(res, 200, { ok: true, result: controller.getState(sessionId) });
          return;
        }
        default:
          sendJson(res, 404, { ok: false, error: { code: 'unknown_method', message: '未知方法' } });
      }
    } catch (error) {
      const status = error instanceof RpcError
        ? error.status
        : (error && ERROR_STATUS.get(error.code)) || 500;
      const code = error && typeof error.code === 'string' && error.code
        ? error.code
        : 'internal_error';
      const message = error && typeof error.message === 'string' && error.message
        ? error.message
        : '模型池服务内部错误';
      sendJson(res, status, { ok: false, error: { code, message } });
    }
  };
}

function registerRpc(scope, controller) {
  if (!scope || !scope.webServer || typeof scope.webServer.register !== 'function') {
    return undefined;
  }
  return scope.webServer.register({
    kind: 'exact',
    path: RPC_PATH,
    handler: createRpcHandler(controller),
  });
}

module.exports = {
  createRpcHandler,
  registerRpc,
  isTrustedRequest,
};

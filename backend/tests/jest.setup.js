const http = require('http');
const https = require('https');

process.env.NODE_ENV = 'test';
process.env.MOCK_AI_MODE = 'true';

const BLOCKED_AI_HOST_SUFFIX = 'anthropic.com';

function isMockAiModeActive() {
  return String(process.env.MOCK_AI_MODE || '').trim().toLowerCase() === 'true';
}

function isBlockedAnthropicHost(host) {
  if (!host) return false;
  const normalized = String(host).trim().toLowerCase().split(':')[0];
  return (
    normalized === 'api.anthropic.com' ||
    normalized === BLOCKED_AI_HOST_SUFFIX ||
    normalized.endsWith(`.${BLOCKED_AI_HOST_SUFFIX}`)
  );
}

function extractHostFromFetchInput(input) {
  try {
    if (typeof input === 'string') {
      return new URL(input).hostname;
    }
    if (input instanceof URL) {
      return input.hostname;
    }
    if (input && typeof input.url === 'string') {
      return new URL(input.url).hostname;
    }
  } catch {
    return null;
  }
  return null;
}

function extractHostFromNodeRequestArgs(args) {
  const first = args[0];
  const second = args[1];

  if (typeof first === 'string') {
    try {
      return new URL(first).hostname;
    } catch {
      return null;
    }
  }
  if (first instanceof URL) {
    return first.hostname;
  }
  if (first && typeof first === 'object') {
    return first.hostname || first.host || null;
  }
  if (second && typeof second === 'object') {
    return second.hostname || second.host || null;
  }
  return null;
}

function buildBlockError(hostname) {
  return new Error(
    `[MOCK_AI_MODE] Llamada de red real bloqueada hacia ${hostname}. Usa el adaptador mock en pruebas.`
  );
}

// 1. Guardia sobre globalThis.fetch (usado por @anthropic-ai/sdk y Node 24)
if (typeof globalThis.fetch === 'function' && !globalThis.fetch.__semAnthropicGuard) {
  const originalFetch = globalThis.fetch.bind(globalThis);
  const guardedFetch = async function semGuardedFetch(input, init) {
    const hostname = extractHostFromFetchInput(input);
    if (isMockAiModeActive() && isBlockedAnthropicHost(hostname)) {
      throw buildBlockError(hostname);
    }
    return originalFetch(input, init);
  };
  guardedFetch.__semAnthropicGuard = true;
  globalThis.fetch = guardedFetch;
}

// 2. Guardia sobre http/https nativos de Node.js
function wrapNodeHttpMethod(mod, methodName) {
  const original = mod[methodName];
  if (typeof original !== 'function' || original.__semAnthropicGuard) {
    return;
  }
  const wrapped = function semGuardedNodeHttp(...args) {
    const hostname = extractHostFromNodeRequestArgs(args);
    if (isMockAiModeActive() && isBlockedAnthropicHost(hostname)) {
      throw buildBlockError(hostname);
    }
    return original.apply(this, args);
  };
  wrapped.__semAnthropicGuard = true;
  mod[methodName] = wrapped;
}

wrapNodeHttpMethod(https, 'request');
wrapNodeHttpMethod(https, 'get');
wrapNodeHttpMethod(http, 'request');
wrapNodeHttpMethod(http, 'get');

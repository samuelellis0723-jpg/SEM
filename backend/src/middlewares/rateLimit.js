const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

/**
 * Limitador de tasa en memoria por ventana fija.
 * Soporta reinicio determinista (.reset()) para pruebas automatizadas.
 */
function createRateLimiter({
  windowMs = 60 * 1000,
  maxAttempts = 60,
  keyGenerator = (req) => req.ip || 'unknown',
  mensaje = 'Has excedido el límite de solicitudes permitido. Intenta de nuevo más tarde.',
  codigo = ERROR_CODES.LIMITE_EXCEDIDO,
} = {}) {
  const buckets = new Map();
  const isDev = process.env.NODE_ENV === 'development';
  const effectiveMaxAttempts = isDev ? Math.max(maxAttempts * 10, 120) : maxAttempts;

  function middleware(req, res, next) {
    const now = Date.now();
    const key = String(keyGenerator(req) || 'unknown');
    let entry = buckets.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > effectiveMaxAttempts) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return next(
        new ErrorAplicacion({
          statusCode: 429,
          codigo,
          mensaje,
        })
      );
    }

    return next();
  }

  middleware.reset = () => {
    buckets.clear();
  };

  return middleware;
}

/**
 * Control de intentos fallidos progresivo (ej. PIN de 4 dígitos en Modo Recepción).
 * Tras `maxFailures` intentos fallidos consecutivos bloquea la clave durante `lockoutMs`.
 */
function createFailedAttemptLimiter({
  maxFailures = 5,
  lockoutMs = 15 * 60 * 1000,
  nowFn = () => Date.now(),
} = {}) {
  const state = new Map();

  function getStatus(key) {
    const now = nowFn();
    const record = state.get(key);
    if (!record) {
      return { blocked: false, failures: 0, retryAfterSec: 0 };
    }

    if (record.lockedUntil && now < record.lockedUntil) {
      return {
        blocked: true,
        failures: record.failures,
        retryAfterSec: Math.max(1, Math.ceil((record.lockedUntil - now) / 1000)),
      };
    }

    if (record.lockedUntil && now >= record.lockedUntil) {
      state.delete(key);
      return { blocked: false, failures: 0, retryAfterSec: 0 };
    }

    return { blocked: false, failures: record.failures, retryAfterSec: 0 };
  }

  function assertNotBlocked(key) {
    const status = getStatus(key);
    if (status.blocked) {
      throw new ErrorAplicacion({
        statusCode: 429,
        codigo: ERROR_CODES.LIMITE_EXCEDIDO,
        mensaje:
          'Demasiados intentos fallidos. El acceso quedó bloqueado temporalmente por seguridad.',
        detalles: [{ campo: 'pin', mensaje: `Reintenta en ${status.retryAfterSec} segundos.` }],
      });
    }
  }

  function recordFailure(key) {
    const now = nowFn();
    const record = state.get(key) || { failures: 0, lockedUntil: null, lockLevel: 0 };

    if (record.lockedUntil && now >= record.lockedUntil) {
      record.failures = 0;
      record.lockedUntil = null;
    }

    record.failures += 1;

    if (record.failures >= maxFailures) {
      record.lockLevel += 1;
      const progressiveMultiplier = Math.min(4, record.lockLevel);
      record.lockedUntil = now + lockoutMs * progressiveMultiplier;
    }

    state.set(key, record);
    return {
      failures: record.failures,
      locked: Boolean(record.lockedUntil && now < record.lockedUntil),
      lockedUntil: record.lockedUntil,
    };
  }

  function resetKey(key) {
    state.delete(key);
  }

  function resetAll() {
    state.clear();
  }

  return {
    getStatus,
    assertNotBlocked,
    recordFailure,
    resetKey,
    resetAll,
  };
}

module.exports = {
  createRateLimiter,
  createFailedAttemptLimiter,
};

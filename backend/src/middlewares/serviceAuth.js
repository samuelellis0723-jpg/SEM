const crypto = require('crypto');

const { env } = require('../config/env');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

function timingSafeEqualString(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Middleware FAIL-CLOSED para integraciones n8n.
 * Si N8N_SERVICE_API_KEY no está configurado en el entorno, RECHAZA siempre (503).
 * Nunca permite el paso con secreto vacío.
 */
function createRequireN8nServiceKey(config = env) {
  return (req, _res, next) => {
    const configuredSecret = String(config?.N8N_SERVICE_API_KEY || '').trim();
    if (!configuredSecret) {
      return next(
        new ErrorAplicacion({
          statusCode: 503,
          codigo: ERROR_CODES.ERROR_INTERNO,
          mensaje: 'Integración n8n deshabilitada: falta N8N_SERVICE_API_KEY en el servidor.',
        })
      );
    }

    const providedKey = String(req.get('x-service-key') || '').trim();
    if (!providedKey || !timingSafeEqualString(configuredSecret, providedKey)) {
      return next(
        new ErrorAplicacion({
          statusCode: 401,
          codigo: ERROR_CODES.NO_AUTENTICADO,
          mensaje: 'Credencial de servicio n8n inválida o ausente.',
        })
      );
    }

    req.serviceAuth = Object.freeze({
      service: 'n8n',
      authenticated: true,
    });
    return next();
  };
}

/**
 * Firma saliente HMAC-SHA256 para webhooks enviados desde SEM hacia n8n.
 */
function signWebhookPayload(payload, secret) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', String(secret)).update(raw, 'utf8').digest('hex');
}

module.exports = {
  timingSafeEqualString,
  createRequireN8nServiceKey,
  signWebhookPayload,
};

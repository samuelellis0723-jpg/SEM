const crypto = require('crypto');
const { ErrorAplicacion, ERROR_CODES } = require('./errors');

const PWA_INVITE_PREFIX = 'sem_pwa_v1.';
const ATTENDANCE_QR_PREFIX = 'sem_entry_v1.';

const PWA_INVITE_BYTES = 32; // 256 bits de entropía CSPRNG
const PWA_INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 horas
const ATTENDANCE_STEP_SECONDS = 60; // Rotación cada 60 segundos
const DEFAULT_WINDOW_STEPS = 1; // Tolerancia ±1 paso

const BASE64URL_32_BYTES_REGEX = /^[A-Za-z0-9_-]{43}$/;
const BASE64URL_SEGMENT_REGEX = /^[A-Za-z0-9_-]+$/;
const MIN_SECRET_LENGTH = 16;

const QR_ERROR_CODES = Object.freeze({
  QR_TYPE_MISMATCH: 'QR_TYPE_MISMATCH',
  QR_EXPIRED: 'QR_EXPIRED',
  QR_INVALID_SIGNATURE: 'QR_INVALID_SIGNATURE',
  QR_INVALID_FORMAT: 'QR_INVALID_FORMAT',
});

function configError(mensaje) {
  return new ErrorAplicacion({
    statusCode: 500,
    codigo: ERROR_CODES.ERROR_INTERNO,
    mensaje,
  });
}

function assertNonEmptyString(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: `El campo "${fieldName}" es obligatorio y debe ser una cadena no vacía.`,
    });
  }
}

function assertValidSecret(secret) {
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) {
    throw configError(
      `El secreto HMAC de QR debe tener al menos ${MIN_SECRET_LENGTH} caracteres.`
    );
  }
}

/**
 * Calcula el hash SHA-256 en hexadecimal (64 chars) para almacenar en BD sin guardar el token en claro.
 */
function hashPwaInviteToken(token) {
  assertNonEmptyString(token, 'token');
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Genera un token de QR de Acceso a la PWA (onboarding / invitación):
 * - 256 bits aleatorios (crypto.randomBytes(32))
 * - Prefijo explícito sem_pwa_v1.
 * - Hash SHA-256 para persistencia segura
 * - Expiración de 48 horas
 */
function generatePwaInviteToken({ nowMs = Date.now(), ttlMs = PWA_INVITE_TTL_MS } = {}) {
  const randomPayload = crypto.randomBytes(PWA_INVITE_BYTES).toString('base64url');
  const token = `${PWA_INVITE_PREFIX}${randomPayload}`;
  const tokenHash = hashPwaInviteToken(token);
  const expiresAtMs = nowMs + ttlMs;

  return {
    token,
    tokenHash,
    tokenType: 'pwa_invite',
    prefix: PWA_INVITE_PREFIX,
    issuedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
    ttlSeconds: Math.floor(ttlMs / 1000),
  };
}

/**
 * Valida estrictamente el formato de un token de QR de Acceso a la PWA (sem_pwa_v1.*).
 * Rechaza explícitamente con QR_TYPE_MISMATCH si se presenta un token de Entrada/Asistencia (sem_entry_v1.*).
 */
function verifyPwaInviteTokenFormat(token, options = {}) {
  if (typeof token !== 'string' || token.length === 0) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Token de invitación PWA vacío o inválido.',
    };
  }

  if (token.startsWith(ATTENDANCE_QR_PREFIX)) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_TYPE_MISMATCH,
      expectedType: 'pwa_invite',
      receivedType: 'attendance_entry',
      reason: 'Un QR de Entrada/Asistencia no puede usarse para activar acceso a la PWA.',
    };
  }

  if (!token.startsWith(PWA_INVITE_PREFIX)) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Prefijo de token de invitación PWA inválido.',
    };
  }

  const rawPart = token.slice(PWA_INVITE_PREFIX.length);
  if (!BASE64URL_32_BYTES_REGEX.test(rawPart)) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Longitud o codificación del token de invitación PWA inválida.',
    };
  }

  if (options.expiresAt != null) {
    const expiresAtMs =
      typeof options.expiresAt === 'number'
        ? options.expiresAt
        : new Date(options.expiresAt).getTime();
    const nowMs = options.nowMs != null ? options.nowMs : Date.now();
    if (nowMs > expiresAtMs) {
      return {
        valid: false,
        code: QR_ERROR_CODES.QR_EXPIRED,
        reason: 'El QR de Acceso a la PWA ha expirado (TTL 48 h).',
      };
    }
  }

  return {
    valid: true,
    tokenType: 'pwa_invite',
    tokenHash: hashPwaInviteToken(token),
  };
}

/**
 * Deriva una subclave HMAC-SHA256 específica por tenant para aislamiento criptográfico multi-tenant.
 */
function deriveTenantAttendanceKey(masterSecret, tenantId) {
  return crypto
    .createHmac('sha256', masterSecret)
    .update(`sem:attendance:tenant:${tenantId}`, 'utf8')
    .digest();
}

function computeAttendanceSignature(masterSecret, tenantId, payloadB64) {
  const tenantKey = deriveTenantAttendanceKey(masterSecret, tenantId);
  return crypto
    .createHmac('sha256', tenantKey)
    .update(`${ATTENDANCE_QR_PREFIX}${payloadB64}`, 'utf8')
    .digest();
}

/**
 * Genera un QR rotativo de Entrada / Asistencia (sem_entry_v1.<payload>.<hmac>) con ventana de 60 s.
 */
function generateAttendanceQrToken({
  tenantId,
  userId,
  branchId = null,
  secret,
  nowMs = Date.now(),
  stepSeconds = ATTENDANCE_STEP_SECONDS,
} = {}) {
  assertNonEmptyString(tenantId, 'tenantId');
  assertNonEmptyString(userId, 'userId');
  assertValidSecret(secret);

  const stepMs = stepSeconds * 1000;
  const step = Math.floor(nowMs / stepMs);
  const payload = { t: tenantId, u: userId, s: step };
  if (branchId) {
    payload.b = branchId;
  }

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = computeAttendanceSignature(secret, tenantId, payloadB64).toString('base64url');
  const token = `${ATTENDANCE_QR_PREFIX}${payloadB64}.${sigB64}`;
  const expiresAtMs = (step + 1) * stepMs;

  return {
    qrToken: token,
    token,
    tokenType: 'attendance_entry',
    prefix: ATTENDANCE_QR_PREFIX,
    tenantId,
    userId,
    branchId: branchId || null,
    step,
    stepSeconds,
    issuedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(expiresAtMs).toISOString(),
    ttlSeconds: stepSeconds,
  };
}

/**
 * Verifica un QR rotativo de Entrada / Asistencia (sem_entry_v1.*):
 * 1. Rechaza sem_pwa_v1.* explícitamente con QR_TYPE_MISMATCH.
 * 2. Verifica firma HMAC-SHA256 con crypto.timingSafeEqual (autentica antes de validar ventana).
 * 3. Valida ventana rotativa de 60 s con tolerancia configurable ±windowSteps (por defecto 1).
 */
function verifyAttendanceQrToken(
  token,
  {
    secret,
    expectedTenantId,
    nowMs = Date.now(),
    stepSeconds = ATTENDANCE_STEP_SECONDS,
    windowSteps = DEFAULT_WINDOW_STEPS,
  } = {}
) {
  assertValidSecret(secret);

  if (typeof token !== 'string' || token.length === 0) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Token QR de entrada vacío o inválido.',
    };
  }

  if (token.startsWith(PWA_INVITE_PREFIX)) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_TYPE_MISMATCH,
      expectedType: 'attendance_entry',
      receivedType: 'pwa_invite',
      reason: 'Un QR de Acceso a la PWA no puede usarse para registrar asistencia.',
    };
  }

  if (!token.startsWith(ATTENDANCE_QR_PREFIX)) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Prefijo de QR de entrada inválido.',
    };
  }

  const body = token.slice(ATTENDANCE_QR_PREFIX.length);
  const parts = body.split('.');
  if (
    parts.length !== 2 ||
    !BASE64URL_SEGMENT_REGEX.test(parts[0]) ||
    !BASE64URL_SEGMENT_REGEX.test(parts[1])
  ) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Estructura del token QR de entrada inválida.',
    };
  }

  const [payloadB64, sigB64] = parts;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Payload del QR de entrada corrupto.',
    };
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.t !== 'string' ||
    payload.t.length === 0 ||
    typeof payload.u !== 'string' ||
    payload.u.length === 0 ||
    !Number.isInteger(payload.s) ||
    payload.s < 0
  ) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_FORMAT,
      reason: 'Campos requeridos ausentes en el payload del QR de entrada.',
    };
  }

  // Firma canónica base64url de 32 bytes (43 chars) y comparación constante con timingSafeEqual.
  if (!BASE64URL_32_BYTES_REGEX.test(sigB64)) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_SIGNATURE,
      reason: 'Firma HMAC con longitud o codificación inválida.',
    };
  }

  const tenantKeyTarget = expectedTenantId || payload.t;
  const expectedSig = computeAttendanceSignature(secret, tenantKeyTarget, payloadB64);
  const providedSig = Buffer.from(sigB64, 'base64url');

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig) ||
    (expectedTenantId && payload.t !== expectedTenantId)
  ) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_INVALID_SIGNATURE,
      reason: 'Firma HMAC inválida o token alterado.',
    };
  }

  const currentStep = Math.floor(nowMs / (stepSeconds * 1000));
  const stepDelta = currentStep - payload.s;

  if (Math.abs(stepDelta) > windowSteps) {
    return {
      valid: false,
      code: QR_ERROR_CODES.QR_EXPIRED,
      reason: 'El QR rotativo de entrada ha expirado fuera de la ventana permitida.',
      step: payload.s,
      currentStep,
      stepDelta,
    };
  }

  return {
    valid: true,
    tokenType: 'attendance_entry',
    tenantId: payload.t,
    userId: payload.u,
    branchId: typeof payload.b === 'string' && payload.b.length > 0 ? payload.b : null,
    step: payload.s,
    currentStep,
    stepDelta,
    dedupKey: `${payload.t}:${payload.u}:${payload.s}`,
  };
}

module.exports = {
  PWA_INVITE_PREFIX,
  ATTENDANCE_QR_PREFIX,
  PWA_INVITE_TTL_MS,
  ATTENDANCE_STEP_SECONDS,
  DEFAULT_WINDOW_STEPS,
  QR_ERROR_CODES,
  generatePwaInviteToken,
  hashPwaInviteToken,
  verifyPwaInviteTokenFormat,
  generateAttendanceQrToken,
  verifyAttendanceQrToken,
};

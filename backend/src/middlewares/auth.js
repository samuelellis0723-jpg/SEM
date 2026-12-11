const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const { env } = require('../config/env');
const { getPool } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

const JWT_ALGORITHM = 'HS256';
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 min
const KIOSK_TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 h
const KIOSK_SCOPE = 'kiosk:reception';
const KIOSK_ROLE = 'reception_kiosk';

const revokedKioskJtis = new Map();
const revokedUserJtis = new Map();
let customSessionVerifier = null;

function getAccessSecret(config = env) {
  if (config.JWT_ACCESS_SECRET && config.JWT_ACCESS_SECRET.length >= 16) {
    return config.JWT_ACCESS_SECRET;
  }
  if (config.IS_PRODUCTION) {
    throw new ErrorAplicacion({
      statusCode: 500,
      codigo: ERROR_CODES.ERROR_INTERNO,
      mensaje: 'JWT_ACCESS_SECRET no configurado en producción.',
    });
  }
  return 'sem-dev-access-secret-only-local-32bytes-min';
}

function signAccessToken(payload, { expiresIn = ACCESS_TOKEN_TTL_SECONDS, config = env } = {}) {
  const jti = payload.jti || `jti_${crypto.randomUUID()}`;
  const token = jwt.sign(
    {
      ...payload,
      jti,
    },
    getAccessSecret(config),
    {
      algorithm: JWT_ALGORITHM,
      expiresIn,
    }
  );
  return { token, jti, expiresIn };
}

function signKioskToken({ tenantId, branchId, branchName }, { config = env } = {}) {
  const jti = `kiosk_${crypto.randomUUID()}`;
  const token = jwt.sign(
    {
      sub: `kiosk:${branchId}`,
      tenantId,
      branchId,
      branchName: branchName || null,
      role: KIOSK_ROLE,
      scope: KIOSK_SCOPE,
      isSuperAdmin: false,
      jti,
    },
    getAccessSecret(config),
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: KIOSK_TOKEN_TTL_SECONDS,
    }
  );
  return { token, jti, expiresIn: KIOSK_TOKEN_TTL_SECONDS };
}

function revokeKioskJti(jti, ttlMs = KIOSK_TOKEN_TTL_SECONDS * 1000) {
  if (!jti) return;
  revokedKioskJtis.set(jti, Date.now() + ttlMs);
}

function isKioskJtiRevoked(jti) {
  if (!jti) return false;
  const expiresAt = revokedKioskJtis.get(jti);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    revokedKioskJtis.delete(jti);
    return false;
  }
  return true;
}

function revokeAccessJti(jti, ttlMs = ACCESS_TOKEN_TTL_SECONDS * 1000) {
  if (!jti) return;
  revokedUserJtis.set(jti, Date.now() + ttlMs);
}

function isAccessJtiRevoked(jti) {
  if (!jti) return false;
  const expiresAt = revokedUserJtis.get(jti);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    revokedUserJtis.delete(jti);
    return false;
  }
  return true;
}

function clearRevokedKioskJtis() {
  revokedKioskJtis.clear();
  revokedUserJtis.clear();
}

function setSessionVerifier(verifierFn) {
  customSessionVerifier = typeof verifierFn === 'function' ? verifierFn : null;
}

async function verifySessionAgainstDb(decoded) {
  if (customSessionVerifier) {
    return customSessionVerifier(decoded);
  }
  if (env.IS_TEST || !env.DATABASE_URL) {
    return null;
  }
  const pool = getPool();

  // Kiosk o token sin `sub`: solo aplica la lista de revocación.
  if (decoded.scope === KIOSK_SCOPE || !decoded.sub) {
    if (decoded.jti) {
      const { rows: revRows } = await pool.query(
        `SELECT 1 FROM public.revoked_tokens WHERE jti = $1 AND expires_at > now() LIMIT 1`,
        [decoded.jti]
      );
      if (revRows.length > 0) {
        const err = new Error('REVOKED_TOKEN');
        err.code = 'REVOKED_TOKEN';
        throw err;
      }
    }
    return null;
  }

  // Un solo viaje a la base: revocación + usuario + membresía/tenant del workspace activo.
  // (Antes eran 3 consultas secuenciales por cada petición autenticada.)
  const tenantId = decoded.activeTenantId || decoded.tenantId || null;
  const { rows: sessionRows } = await pool.query(
    `SELECT u.is_active,
            u.deleted_at,
            u.is_platform_super_admin,
            COALESCE(u.token_version, 1) AS token_version,
            EXISTS (
              SELECT 1 FROM public.revoked_tokens r
               WHERE r.jti = $2 AND r.expires_at > now()
            ) AS is_revoked,
            m.role AS membership_role,
            m.status AS membership_status,
            t.status AS tenant_status
       FROM public.users u
       LEFT JOIN public.tenant_memberships m
              ON m.user_id = u.id AND m.tenant_id = $3::uuid
       LEFT JOIN public.tenants t
              ON t.id = m.tenant_id
      WHERE u.id = $1
      LIMIT 1`,
    [decoded.sub, decoded.jti || null, tenantId]
  );
  const dbUser = sessionRows[0];
  if (dbUser && dbUser.is_revoked) {
    const err = new Error('REVOKED_TOKEN');
    err.code = 'REVOKED_TOKEN';
    throw err;
  }
  if (!dbUser || !dbUser.is_active || dbUser.deleted_at) {
    const err = new Error('USER_INACTIVE');
    err.code = 'USER_INACTIVE';
    throw err;
  }
  if (
    decoded.tokenVersion !== undefined &&
    Number(dbUser.token_version) !== Number(decoded.tokenVersion)
  ) {
    const err = new Error('REVOKED_TOKEN');
    err.code = 'REVOKED_TOKEN';
    throw err;
  }

  if (tenantId && !dbUser.is_platform_super_admin) {
    if (
      !dbUser.membership_role ||
      dbUser.membership_status !== 'active' ||
      dbUser.tenant_status !== 'active'
    ) {
      const err = new Error('MEMBERSHIP_INACTIVE');
      err.code = 'MEMBERSHIP_INACTIVE';
      throw err;
    }
    return {
      role: dbUser.membership_role,
      isSuperAdmin: false,
    };
  }

  return {
    role: dbUser.is_platform_super_admin ? 'platform_super_admin' : decoded.role,
    isSuperAdmin: Boolean(dbUser.is_platform_super_admin) && decoded.role === 'platform_super_admin',
  };
}

function extractBearerOrCookieToken(req) {
  const authHeader = req.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) {
      return token;
    }
  }
  if (req.cookies && typeof req.cookies.sem_access === 'string' && req.cookies.sem_access.length > 0) {
    return req.cookies.sem_access;
  }
  return null;
}

function buildAuthFromToken(req, token) {
  const decoded = jwt.verify(token, getAccessSecret(), {
    algorithms: [JWT_ALGORITHM],
  });

  if (decoded.scope === KIOSK_SCOPE && isKioskJtiRevoked(decoded.jti)) {
    const err = new Error('REVOKED_KIOSK');
    err.code = 'REVOKED_KIOSK';
    throw err;
  }

  if (decoded.scope !== KIOSK_SCOPE && isAccessJtiRevoked(decoded.jti)) {
    const err = new Error('REVOKED_TOKEN');
    err.code = 'REVOKED_TOKEN';
    throw err;
  }

  const tenantId = decoded.activeTenantId || decoded.tenantId || null;
  const branchId = decoded.activeBranchId || decoded.branchId || null;
  const headerTenantId = req.get('x-tenant-id');

  // Zero Trust: si el cliente envía X-Tenant-Id, debe coincidir con el tenant autenticado del JWT.
  if (
    headerTenantId &&
    tenantId &&
    headerTenantId.trim() !== '' &&
    headerTenantId.trim() !== tenantId &&
    !decoded.isSuperAdmin
  ) {
    const err = new Error('TENANT_MISMATCH');
    err.code = 'TENANT_MISMATCH';
    throw err;
  }

  return Object.freeze({
    userId: decoded.sub,
    email: decoded.email || null,
    tenantId,
    branchId,
    role: decoded.role || null,
    workspaceType: decoded.workspaceType || null,
    scope: decoded.scope || 'user',
    isSuperAdmin: decoded.isSuperAdmin === true && decoded.scope !== KIOSK_SCOPE,
    jti: decoded.jti || null,
  });
}

async function authenticate(req, _res, next) {
  const token = extractBearerOrCookieToken(req);
  if (!token) {
    return next(
      new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Se requiere autenticación para acceder a este recurso.',
      })
    );
  }

  try {
    const baseAuth = buildAuthFromToken(req, token);
    const decoded = jwt.decode(token) || {};
    const liveCheck = await verifySessionAgainstDb(decoded);
    req.auth = liveCheck
      ? Object.freeze({
          ...baseAuth,
          role: liveCheck.role ?? baseAuth.role,
          isSuperAdmin:
            liveCheck.isSuperAdmin !== undefined ? liveCheck.isSuperAdmin : baseAuth.isSuperAdmin,
        })
      : baseAuth;
    return next();
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      return next(
        new ErrorAplicacion({
          statusCode: 401,
          codigo: ERROR_CODES.TOKEN_EXPIRADO,
          mensaje: 'La sesión ha expirado. Renueva el token de acceso.',
        })
      );
    }
    if (err && (err.code === 'REVOKED_KIOSK' || err.code === 'REVOKED_TOKEN' || err.code === 'USER_INACTIVE')) {
      return next(
        new ErrorAplicacion({
          statusCode: 401,
          codigo: ERROR_CODES.NO_AUTENTICADO,
          mensaje:
            err.code === 'REVOKED_KIOSK'
              ? 'La sesión del Modo Recepción fue bloqueada.'
              : 'La sesión fue revocada o el usuario se encuentra inactivo.',
        })
      );
    }
    if (err && err.code === 'MEMBERSHIP_INACTIVE') {
      return next(
        new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'Tu membresía o espacio de trabajo ya no se encuentra activo.',
        })
      );
    }
    if (err && err.code === 'TENANT_MISMATCH') {
      return next(
        new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'El encabezado X-Tenant-Id no coincide con el espacio de trabajo activo.',
        })
      );
    }
    return next(
      new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Token de acceso inválido.',
      })
    );
  }
}

function optionalAuthenticate(req, _res, next) {
  const token = extractBearerOrCookieToken(req);
  if (!token) {
    req.auth = null;
    return next();
  }

  try {
    req.auth = buildAuthFromToken(req, token);
  } catch {
    req.auth = null;
  }
  return next();
}

function requireSuperAdmin(req, _res, next) {
  if (!req.auth) {
    return next(
      new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Se requiere autenticación.',
      })
    );
  }

  if (
    req.auth.scope === KIOSK_SCOPE ||
    !req.auth.isSuperAdmin ||
    req.auth.role !== 'platform_super_admin'
  ) {
    return next(
      new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Acceso restringido exclusivamente a Super-Admin de plataforma SEM.',
      })
    );
  }

  return next();
}

function requireRoles(...allowedRoles) {
  const allowedSet = new Set(allowedRoles);

  return (req, _res, next) => {
    if (!req.auth) {
      return next(
        new ErrorAplicacion({
          statusCode: 401,
          codigo: ERROR_CODES.NO_AUTENTICADO,
          mensaje: 'Se requiere autenticación.',
        })
      );
    }

    // Bloqueo duro: un token kiosk:reception jamás pasa una ruta restringida por roles administrativos/entrenador.
    if (req.auth.scope === KIOSK_SCOPE || req.auth.role === KIOSK_ROLE) {
      return next(
        new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'El Modo Recepción (kiosk:reception) no tiene permiso para este recurso.',
        })
      );
    }

    if (!allowedSet.has(req.auth.role)) {
      return next(
        new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'No tienes permisos suficientes para realizar esta acción.',
        })
      );
    }

    return next();
  };
}

function requireKioskOrRoles(...allowedRoles) {
  const allowedSet = new Set(allowedRoles);

  return (req, _res, next) => {
    if (!req.auth) {
      return next(
        new ErrorAplicacion({
          statusCode: 401,
          codigo: ERROR_CODES.NO_AUTENTICADO,
          mensaje: 'Se requiere autenticación.',
        })
      );
    }

    if (req.auth.scope === KIOSK_SCOPE && req.auth.role === KIOSK_ROLE) {
      return next();
    }

    if (!allowedSet.has(req.auth.role)) {
      return next(
        new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'No tienes permisos suficientes para operar en recepción.',
        })
      );
    }

    return next();
  };
}

function requireKioskScope(req, _res, next) {
  if (!req.auth) {
    return next(
      new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Se requiere autenticación.',
      })
    );
  }

  if (req.auth.scope !== KIOSK_SCOPE || req.auth.role !== KIOSK_ROLE) {
    return next(
      new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Esta acción requiere una sesión activa de Modo Recepción (kiosk:reception).',
      })
    );
  }

  return next();
}

const MUTATING_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isLocalDevelopmentOrigin(origin) {
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

function buildAllowedOriginsSet(config = env) {
  const list = Array.isArray(config?.FRONTEND_ORIGINS)
    ? config.FRONTEND_ORIGINS
    : String(config?.FRONTEND_ORIGIN || '')
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0 && item !== '*');
  return new Set(list);
}

/**
 * Defensa ligera anti-CSRF basada en Origin para peticiones mutables
 * autenticadas exclusivamente por cookie (sin cabecera Authorization: Bearer).
 */
function createOriginProtectionMiddleware(config = env) {
  const allowedOrigins = buildAllowedOriginsSet(config);
  const isProd = Boolean(config?.IS_PRODUCTION || config?.NODE_ENV === 'production');

  return (req, _res, next) => {
    if (!MUTATING_HTTP_METHODS.has(String(req.method || '').toUpperCase())) {
      return next();
    }

    const authHeader = req.get('authorization') || '';
    const hasBearer =
      authHeader.startsWith('Bearer ') && authHeader.slice(7).trim().length > 0;
    const hasAuthCookie = Boolean(
      (req.cookies &&
        typeof req.cookies.sem_access === 'string' &&
        req.cookies.sem_access.length > 0) ||
        (req.cookies &&
          typeof req.cookies.sem_refresh === 'string' &&
          req.cookies.sem_refresh.length > 0)
    );

    if (hasBearer || !hasAuthCookie) {
      return next();
    }

    const origin = req.get('origin');
    if (!origin) {
      return next();
    }

    const trimmedOrigin = origin.trim();
    const isAllowed =
      allowedOrigins.has(trimmedOrigin) ||
      (!isProd && isLocalDevelopmentOrigin(trimmedOrigin));

    if (!isAllowed) {
      return next(
        new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.ORIGEN_NO_PERMITIDO,
          mensaje: 'Origen no permitido para operaciones mutables autenticadas por cookie.',
        })
      );
    }

    return next();
  };
}

/**
 * Construye el contexto RLS para `withTenantTransaction`.
 * Mapea `reception_kiosk` al rol SQL `receptionist` definido en pool.js.
 */
function getTenantDbContext(auth) {
  if (!auth) {
    return { userId: '', tenantId: '', role: '', branchId: '', isSuperAdmin: false };
  }
  const dbRole = auth.role === KIOSK_ROLE ? 'receptionist' : auth.role || '';
  const dbUserId = auth.scope === KIOSK_SCOPE ? '' : auth.userId || '';
  return {
    userId: dbUserId,
    tenantId: auth.tenantId || '',
    role: dbRole,
    branchId: auth.branchId || '',
    isSuperAdmin: auth.isSuperAdmin === true,
  };
}

module.exports = {
  JWT_ALGORITHM,
  ACCESS_TOKEN_TTL_SECONDS,
  KIOSK_TOKEN_TTL_SECONDS,
  KIOSK_SCOPE,
  KIOSK_ROLE,
  getAccessSecret,
  signAccessToken,
  signKioskToken,
  revokeKioskJti,
  isKioskJtiRevoked,
  revokeAccessJti,
  isAccessJtiRevoked,
  clearRevokedKioskJtis,
  setSessionVerifier,
  verifySessionAgainstDb,
  authenticate,
  optionalAuthenticate,
  requireSuperAdmin,
  requireRoles,
  requireKioskOrRoles,
  requireKioskScope,
  buildAllowedOriginsSet,
  createOriginProtectionMiddleware,
  getTenantDbContext,
};

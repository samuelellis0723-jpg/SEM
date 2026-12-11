const fs = require('fs');
const { Pool, Client } = require('pg');
const { env } = require('../config/env');

const TENANT_CONTEXT_SQL = `
  SELECT
    set_config('app.user_id', $1, true),
    set_config('app.tenant_id', $2, true),
    set_config('app.role', $3, true),
    set_config('app.branch_id', $4, true),
    set_config('app.is_super_admin', $5, true)
`;

const VALID_ROLES = new Set([
  '',
  'company_admin',
  'branch_manager',
  'receptionist',
  'trainer',
  'client',
  'platform_super_admin',
]);

let sharedPool = null;

function resolveSslCa(config = env) {
  const raw = String(
    config?.DATABASE_SSL_CA ||
      process.env.DATABASE_SSL_CA ||
      config?.PGSSLROOTCERT ||
      process.env.PGSSLROOTCERT ||
      ''
  ).trim();

  if (!raw) {
    return null;
  }
  if (raw.includes('-----BEGIN')) {
    return raw.replace(/\\n/g, '\n');
  }
  if (fs.existsSync(raw)) {
    return fs.readFileSync(raw, 'utf8');
  }
  return raw;
}

/**
 * Determina la configuración SSL para conexiones PostgreSQL.
 * En Supabase Cloud (*.supabase.co / *.supabase.com) o cuando la URL exige
 * sslmode=require, activa SSL obligatorio. En localhost sin sslmode se omite.
 * Si se configura DATABASE_SSL_CA o PGSSLROOTCERT, verifica el certificado (rejectUnauthorized: true).
 */
function buildSslConfig(connectionString, config = env) {
  if (!connectionString || typeof connectionString !== 'string') {
    return false;
  }

  const normalized = connectionString.toLowerCase();
  const isExplicitDisable = normalized.includes('sslmode=disable');
  if (isExplicitDisable) {
    return false;
  }

  const isLocalhost =
    normalized.includes('localhost') ||
    normalized.includes('127.0.0.1') ||
    normalized.includes('[::1]');

  const requiresSsl =
    normalized.includes('supabase.co') ||
    normalized.includes('supabase.com') ||
    normalized.includes('sslmode=require') ||
    normalized.includes('sslmode=verify-full') ||
    normalized.includes('sslmode=verify-ca') ||
    !isLocalhost;

  if (!requiresSsl) {
    return false;
  }

  const ca = resolveSslCa(config);
  if (ca) {
    return {
      rejectUnauthorized: true,
      ca,
    };
  }

  if (
    config?.IS_PRODUCTION &&
    (normalized.includes('sslmode=verify-full') || normalized.includes('sslmode=verify-ca'))
  ) {
    return { rejectUnauthorized: true };
  }

  return { rejectUnauthorized: false };
}

/**
 * Devuelve el pool compartido para tráfico runtime a través del
 * Supavisor Transaction Pooler (puerto 6543, max: 10).
 */
function getPool(overrideConnectionString) {
  if (overrideConnectionString) {
    return new Pool({
      connectionString: overrideConnectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: true,
      ssl: buildSslConfig(overrideConnectionString),
    });
  }

  if (!sharedPool) {
    const connectionString = env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'Falta DATABASE_URL en .env para conectar al Transaction Pooler de Supabase.'
      );
    }
    sharedPool = new Pool({
      connectionString,
      max: 10,
      // Conexiones tibias: con 30 s cada ráfaga tras una pausa pagaba TCP+TLS+auth nuevos
      // (~1–2 s contra Supabase). El pooler remoto gestiona sus propios límites.
      idleTimeoutMillis: 5 * 60 * 1000,
      keepAlive: true,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: true,
      ssl: buildSslConfig(connectionString),
    });
  }

  return sharedPool;
}

/**
 * Crea un cliente directo (puerto 5432 / Session Pooler) exclusivo para
 * migraciones, semillas y pruebas de integración.
 */
function getDirectClient(overrideConnectionString) {
  const connectionString = overrideConnectionString || env.DATABASE_DIRECT_URL;
  if (!connectionString) {
    throw new Error(
      'Falta DATABASE_DIRECT_URL en .env para conexión directa (migraciones/seeds).'
    );
  }

  return new Client({
    connectionString,
    ssl: buildSslConfig(connectionString),
  });
}

function normalizeTenantContext(ctx = {}) {
  if (!ctx || typeof ctx !== 'object') {
    throw new TypeError('El contexto de tenant (ctx) debe ser un objeto válido.');
  }

  const role = ctx.role ? String(ctx.role).trim() : '';
  if (!VALID_ROLES.has(role)) {
    throw new Error(`Rol de contexto RLS inválido: "${role}".`);
  }

  return {
    userId: ctx.userId ? String(ctx.userId).trim() : '',
    tenantId: ctx.tenantId ? String(ctx.tenantId).trim() : '',
    role,
    branchId: ctx.branchId ? String(ctx.branchId).trim() : '',
    isSuperAdmin: ctx.isSuperAdmin === true ? 'true' : 'false',
  };
}

/**
 * Ejecuta un bloque transaccional aislado con contexto RLS local a la
 * transacción (`is_local = true` vía `set_config`), compatible con Supavisor
 * Transaction Pooler sin riesgo de fuga entre peticiones.
 *
 * @template T
 * @param {object} ctx
 * @param {string} [ctx.userId]
 * @param {string} [ctx.tenantId]
 * @param {string} [ctx.role]
 * @param {string} [ctx.branchId]
 * @param {boolean} [ctx.isSuperAdmin]
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @param {import('pg').Pool} [poolOverride]
 * @returns {Promise<T>}
 */
async function withTenantTransaction(ctx, fn, poolOverride = null) {
  if (typeof fn !== 'function') {
    throw new TypeError('withTenantTransaction requiere una función callback (fn).');
  }

  const normalized = normalizeTenantContext(ctx);
  const pool = poolOverride || getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE sem_app_role');
    await client.query(TENANT_CONTEXT_SQL, [
      normalized.userId,
      normalized.tenantId,
      normalized.role,
      normalized.branchId,
      normalized.isSuperAdmin,
    ]);

    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Si la conexión cayó durante el error original, preservamos el error original.
    }
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  if (sharedPool) {
    const poolToClose = sharedPool;
    sharedPool = null;
    await poolToClose.end();
  }
}

module.exports = {
  TENANT_CONTEXT_SQL,
  buildSslConfig,
  getPool,
  getDirectClient,
  withTenantTransaction,
  closePool,
};

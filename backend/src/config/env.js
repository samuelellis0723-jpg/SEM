const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ quiet: true });

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }
  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }
  return defaultValue;
}

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  PUBLIC_API_URL: z.string().trim().default('http://localhost:4000'),
  MOCK_AI_MODE: z.string().optional(),
  MOCK_EMAIL_MODE: z.string().optional(),
  DATABASE_URL: z.string().trim().optional().default(''),
  DATABASE_DIRECT_URL: z.string().trim().optional().default(''),
  DATABASE_SSL_CA: z.string().trim().optional().default(''),
  PGSSLROOTCERT: z.string().trim().optional().default(''),
  AI_DAILY_TENANT_LIMIT: z.coerce.number().int().min(1).max(100000).default(50),
  SUPABASE_URL: z.string().trim().optional().default(''),
  SUPABASE_ANON_KEY: z.string().trim().optional().default(''),
  SUPABASE_PUBLISHABLE_KEY: z.string().trim().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional().default(''),
  SUPABASE_SECRET_KEY: z.string().trim().optional().default(''),
  JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
  JWT_REFRESH_SECRET: z.string().trim().optional().default(''),
  QR_HMAC_MASTER_SECRET: z.string().trim().optional().default(''),
  BIOMETRIC_ADAPTER_SECRET: z.string().trim().optional().default(''),
  ANTHROPIC_API_KEY: z.string().trim().optional().default(''),
  ANTHROPIC_MODEL_SONNET: z.string().trim().default('claude-sonnet-4-5'),
  ANTHROPIC_MODEL_HAIKU: z.string().trim().default('claude-haiku-4-5'),
  RESEND_API_KEY: z.string().trim().optional().default(''),
  RESEND_FROM_EMAIL: z.string().trim().default('no-reply@sem.fit'),
  VAPID_PUBLIC_KEY: z.string().trim().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().trim().optional().default(''),
  VAPID_SUBJECT: z.string().trim().default('mailto:soporte@sem.fit'),
  PRESENCE_TTL_MINUTES: z.coerce.number().int().min(30).max(480).default(180),
  N8N_SERVICE_API_KEY: z.string().trim().optional().default(''),
  N8N_WEBHOOK_SECRET: z.string().trim().optional().default(''),
  N8N_CONCIERGE_WEBHOOK_URL: z.string().trim().optional().default(''),
});

const PRODUCTION_REQUIRED_KEYS = [
  'DATABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'QR_HMAC_MASTER_SECRET',
];

function loadEnv(sourceEnv = process.env) {
  const parsed = rawEnvSchema.safeParse(sourceEnv);
  if (!parsed.success) {
    const issues = parsed.error.issues || parsed.error.errors || [];
    const summary = issues
      .map((issue) => `${(issue.path || []).join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuración de entorno inválida: ${summary}`);
  }

  const data = {
    ...parsed.data,
    SUPABASE_ANON_KEY: parsed.data.SUPABASE_ANON_KEY || parsed.data.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY:
      parsed.data.SUPABASE_SERVICE_ROLE_KEY || parsed.data.SUPABASE_SECRET_KEY,
  };
  const isProd = data.NODE_ENV === 'production';
  const defaultMockMode = !isProd;

  const mockAiMode = parseBoolean(data.MOCK_AI_MODE, defaultMockMode);
  const mockEmailMode = parseBoolean(data.MOCK_EMAIL_MODE, defaultMockMode);

  if (isProd) {
    const missing = PRODUCTION_REQUIRED_KEYS.filter((key) => !data[key]);
    if (missing.length > 0) {
      throw new Error(
        `Faltan variables de entorno obligatorias en producción: ${missing.join(', ')}`
      );
    }
    if (!mockAiMode && !data.ANTHROPIC_API_KEY) {
      throw new Error(
        'Falta ANTHROPIC_API_KEY en producción cuando MOCK_AI_MODE está desactivado.'
      );
    }
  }

  const frontendOrigins = data.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');

  return Object.freeze({
    ...data,
    MOCK_AI_MODE: mockAiMode,
    MOCK_EMAIL_MODE: mockEmailMode,
    FRONTEND_ORIGINS: Object.freeze(frontendOrigins),
    IS_PRODUCTION: isProd,
    IS_TEST: data.NODE_ENV === 'test',
  });
}

const env = loadEnv(process.env);

module.exports = {
  env,
  loadEnv,
  parseBoolean,
};

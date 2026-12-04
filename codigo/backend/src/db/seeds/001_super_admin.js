const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 12;

function resolveSuperAdminCredentials(sourceEnv = process.env) {
  const isProd = sourceEnv.NODE_ENV === 'production';
  const email = (sourceEnv.SEED_SUPER_ADMIN_EMAIL || (isProd ? '' : 'samuel@sem.fit')).trim();
  const password =
    sourceEnv.SEED_SUPER_ADMIN_PASSWORD || (isProd ? '' : 'SemDevSuperAdmin!2026');
  const fullName = (sourceEnv.SEED_SUPER_ADMIN_NAME || 'Samuel (Founder SEM)').trim();

  if (!email || !password) {
    throw new Error(
      'Faltan SEED_SUPER_ADMIN_EMAIL y/o SEED_SUPER_ADMIN_PASSWORD en el entorno de producción.'
    );
  }

  return { email, password, fullName };
}

async function run(client, options = {}) {
  const sourceEnv = options.env || process.env;
  const { email, password, fullName } = resolveSuperAdminCredentials(sourceEnv);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const result = await client.query(
    `
      INSERT INTO public.users (
        email,
        password_hash,
        full_name,
        preferred_locale,
        is_platform_super_admin,
        is_verified_trainer,
        is_active
      )
      VALUES ($1, $2, $3, 'es', true, false, true)
      ON CONFLICT (email_normalized) WHERE deleted_at IS NULL
      DO UPDATE SET
        full_name = EXCLUDED.full_name,
        is_platform_super_admin = true,
        is_active = true
      RETURNING id, email_normalized, is_platform_super_admin
    `,
    [email, passwordHash, fullName]
  );

  return {
    seed: '001_super_admin',
    userId: result.rows[0].id,
    email: result.rows[0].email_normalized,
  };
}

module.exports = {
  name: '001_super_admin',
  allowInProduction: true,
  resolveSuperAdminCredentials,
  run,
};

const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 12;

const WABI_SABI_BRAND_TOKENS = Object.freeze({
  themeName: 'SEM Wabi-Sabi Oficial',
  palette: {
    canvas: '#F5F3ED',
    surface: '#FAF9F5',
    ink: '#252520',
    accentPrimary: '#A52D23',
    accentSage: '#45624A',
    accentAmber: '#C87D28',
    borderSubtle: '#E4DFD3',
  },
  oklch: {
    canvas: 'oklch(0.962 0.008 92)',
    surface: 'oklch(0.981 0.006 92)',
    ink: 'oklch(0.264 0.008 102)',
    accentPrimary: 'oklch(0.468 0.145 27)',
    accentSage: 'oklch(0.472 0.056 149)',
  },
  semanticLocked: true,
});

// Matriz 4x5 oficial para tintado Terracota en <feColorMatrix> sobre activos SVG anatómicos
const WABI_SABI_SVG_COLOR_MATRIX =
  '0.647 0 0 0 0  0.176 0 0 0 0  0.137 0 0 0 0  0 0 0 1 0';

async function run(client, options = {}) {
  const sourceEnv = options.env || process.env;
  const isProd = sourceEnv.NODE_ENV === 'production';

  const kioskPin = sourceEnv.SEED_FLAGSHIP_KIOSK_PIN || (isProd ? '' : '2468');
  if (isProd && !kioskPin) {
    throw new Error('Falta SEED_FLAGSHIP_KIOSK_PIN en el entorno de producción.');
  }

  const kioskPinHash = await bcrypt.hash(String(kioskPin), BCRYPT_ROUNDS);
  const qrHmacSecret = crypto.randomBytes(32).toString('hex');

  const tenantResult = await client.query(
    `
      INSERT INTO public.tenants (
        slug,
        name,
        tenant_type,
        status,
        currency,
        grace_days,
        branch_quota,
        brand_tokens_json,
        svg_color_matrix,
        wcag_contrast_ratio,
        brand_theme_mode,
        brand_locked,
        qr_hmac_secret_enc
      )
      VALUES (
        $1, $2, 'flagship', 'active', 'CRC', 3, 5,
        $3::jsonb, $4, 6.10, 'light', true, $5
      )
      ON CONFLICT (slug) WHERE deleted_at IS NULL
      DO UPDATE SET
        name = EXCLUDED.name,
        brand_tokens_json = EXCLUDED.brand_tokens_json,
        svg_color_matrix = EXCLUDED.svg_color_matrix,
        wcag_contrast_ratio = EXCLUDED.wcag_contrast_ratio,
        brand_theme_mode = EXCLUDED.brand_theme_mode,
        brand_locked = true
      RETURNING id, slug, name
    `,
    [
      'sem-flagship',
      'Gimnasio Oficial SEM #1',
      JSON.stringify(WABI_SABI_BRAND_TOKENS),
      WABI_SABI_SVG_COLOR_MATRIX,
      qrHmacSecret,
    ]
  );

  const tenantId = tenantResult.rows[0].id;

  const branchResult = await client.query(
    `
      INSERT INTO public.branches (
        tenant_id,
        name,
        code,
        address,
        timezone,
        kiosk_pin_hash,
        biometric_adapter_type,
        is_primary,
        is_active
      )
      VALUES (
        $1, 'Sede Central SEM', 'SEM-CENTRAL',
        'San José, Costa Rica', 'America/Costa_Rica',
        $2, 'none', true, true
      )
      ON CONFLICT (tenant_id, code) WHERE deleted_at IS NULL
      DO UPDATE SET
        name = EXCLUDED.name,
        is_primary = true,
        is_active = true
      RETURNING id, code
    `,
    [tenantId, kioskPinHash]
  );

  return {
    seed: '002_flagship_sem',
    tenantId,
    slug: tenantResult.rows[0].slug,
    branchId: branchResult.rows[0].id,
  };
}

module.exports = {
  name: '002_flagship_sem',
  allowInProduction: true,
  WABI_SABI_BRAND_TOKENS,
  WABI_SABI_SVG_COLOR_MATRIX,
  run,
};

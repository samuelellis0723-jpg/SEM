const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { WABI_SABI_BRAND_TOKENS, WABI_SABI_SVG_COLOR_MATRIX } = require('./002_flagship_sem');

const BCRYPT_ROUNDS = 10;

/**
 * Fixtures de desarrollo para pruebas locales/integración en sem-dev.
 * PROHIBIDO ejecutar en producción: aborta explícitamente si NODE_ENV === 'production'.
 */
async function run(client, options = {}) {
  const sourceEnv = options.env || process.env;
  if (sourceEnv.NODE_ENV === 'production') {
    throw new Error(
      '004_dev_fixtures.js está prohibido en NODE_ENV=production. Operación abortada.'
    );
  }

  const devPassword = sourceEnv.SEED_DEV_PASSWORD || 'SemDevFixture!2026';
  const passwordHash = await bcrypt.hash(devPassword, BCRYPT_ROUNDS);
  const kioskPinHash = await bcrypt.hash('1357', BCRYPT_ROUNDS);

  // 1. Obtener tenant flagship para membresía mixta del entrenador demo
  const flagshipRes = await client.query(
    `SELECT id FROM public.tenants WHERE slug = 'sem-flagship' AND deleted_at IS NULL LIMIT 1`
  );
  const flagshipTenantId = flagshipRes.rows[0] ? flagshipRes.rows[0].id : null;

  // 2. Crear gimnasio B2B demo con 2 sedes
  const gymRes = await client.query(
    `
      INSERT INTO public.tenants (
        slug, name, tenant_type, status, currency, grace_days, branch_quota,
        brand_tokens_json, svg_color_matrix, wcag_contrast_ratio,
        brand_theme_mode, brand_locked, qr_hmac_secret_enc
      )
      VALUES (
        'demo-b2b', 'Gimnasio Demo SEM B2B', 'gym_b2b', 'active', 'CRC', 3, 2,
        $1::jsonb, $2, 6.10, 'light', true, $3
      )
      ON CONFLICT (slug) WHERE deleted_at IS NULL
      DO UPDATE SET name = EXCLUDED.name
      RETURNING id
    `,
    [
      JSON.stringify(WABI_SABI_BRAND_TOKENS),
      WABI_SABI_SVG_COLOR_MATRIX,
      crypto.randomBytes(32).toString('hex'),
    ]
  );
  const demoTenantId = gymRes.rows[0].id;

  const branchNorthRes = await client.query(
    `
      INSERT INTO public.branches (
        tenant_id, name, code, address, timezone, kiosk_pin_hash, is_primary, is_active
      )
      VALUES ($1, 'Sede Demo Norte', 'DEMO-NORTE', 'Heredia, Costa Rica', 'America/Costa_Rica', $2, true, true)
      ON CONFLICT (tenant_id, code) WHERE deleted_at IS NULL
      DO UPDATE SET name = EXCLUDED.name
      RETURNING id
    `,
    [demoTenantId, kioskPinHash]
  );
  const branchNorthId = branchNorthRes.rows[0].id;

  const branchSouthRes = await client.query(
    `
      INSERT INTO public.branches (
        tenant_id, name, code, address, timezone, kiosk_pin_hash, is_primary, is_active
      )
      VALUES ($1, 'Sede Demo Sur', 'DEMO-SUR', 'Cartago, Costa Rica', 'America/Costa_Rica', $2, false, true)
      ON CONFLICT (tenant_id, code) WHERE deleted_at IS NULL
      DO UPDATE SET name = EXCLUDED.name
      RETURNING id
    `,
    [demoTenantId, kioskPinHash]
  );
  const branchSouthId = branchSouthRes.rows[0].id;

  // 3. Crear usuarios demo: entrenador mixto, admin de empresa y 3 clientes (day_zero, active, overdue)
  const upsertUser = async ({ email, fullName, nationalId, phone = null, isVerifiedTrainer = false }) => {
    const res = await client.query(
      `
        INSERT INTO public.users (
          email, password_hash, full_name, national_id, phone,
          preferred_locale, is_platform_super_admin, is_verified_trainer, is_active
        )
        VALUES ($1, $2, $3, $4, $5, 'es', false, $6, true)
        ON CONFLICT (email_normalized) WHERE deleted_at IS NULL
        DO UPDATE SET
          full_name = EXCLUDED.full_name,
          phone = COALESCE(EXCLUDED.phone, public.users.phone),
          is_verified_trainer = EXCLUDED.is_verified_trainer
        RETURNING id
      `,
      [email, passwordHash, fullName, nationalId, phone, isVerifiedTrainer]
    );
    return res.rows[0].id;
  };

  const adminUserId = await upsertUser({
    email: 'admin.demo@sem.fit',
    fullName: 'Administradora Demo B2B',
    nationalId: '1-1000-0001',
    phone: '+506 8811-0001',
  });
  const trainerUserId = await upsertUser({
    email: 'entrenador.demo@sem.fit',
    fullName: 'Entrenador Mixto Demo',
    nationalId: '1-1000-0002',
    phone: '+506 8811-0002',
    isVerifiedTrainer: true,
  });
  const clientDayZeroUserId = await upsertUser({
    email: 'cliente.dia0@sem.fit',
    fullName: 'Cliente Día Cero Demo',
    nationalId: '1-1000-0010',
    phone: '+506 8811-0010',
  });
  const clientActiveUserId = await upsertUser({
    email: 'cliente.activo@sem.fit',
    fullName: 'Cliente Activo Demo',
    nationalId: '1-1000-0011',
    phone: '+506 8811-0011',
  });
  const clientOverdueUserId = await upsertUser({
    email: 'cliente.gracia@sem.fit',
    fullName: 'Cliente En Gracia Demo',
    nationalId: '1-1000-0012',
    phone: '+506 8811-0012',
  });

  // 4. Espacio personal independiente del entrenador mixto
  const indTenantRes = await client.query(
    `
      INSERT INTO public.tenants (
        owner_user_id, slug, name, tenant_type, status, currency, grace_days, branch_quota,
        brand_tokens_json, svg_color_matrix, wcag_contrast_ratio,
        brand_theme_mode, brand_locked, qr_hmac_secret_enc
      )
      VALUES (
        $1, 'espacio-entrenador-demo', 'Espacio Personal Entrenador Demo', 'independent',
        'active', 'CRC', 3, 1, $2::jsonb, $3, 6.10, 'light', true, $4
      )
      ON CONFLICT (slug) WHERE deleted_at IS NULL
      DO UPDATE SET owner_user_id = EXCLUDED.owner_user_id
      RETURNING id
    `,
    [
      trainerUserId,
      JSON.stringify(WABI_SABI_BRAND_TOKENS),
      WABI_SABI_SVG_COLOR_MATRIX,
      crypto.randomBytes(32).toString('hex'),
    ]
  );
  const independentTenantId = indTenantRes.rows[0].id;

  // 5. Membresías multi-entorno
  const upsertMembership = async ({
    tenantId,
    userId,
    role,
    defaultBranchId = null,
    activeBranchId = null,
    shiftStatus = 'off_duty',
  }) => {
    await client.query(
      `
        INSERT INTO public.tenant_memberships (
          tenant_id, user_id, default_branch_id, active_branch_id, role, shift_status, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'active')
        ON CONFLICT (tenant_id, user_id)
        DO UPDATE SET
          role = EXCLUDED.role,
          default_branch_id = EXCLUDED.default_branch_id,
          active_branch_id = EXCLUDED.active_branch_id,
          status = 'active'
      `,
      [tenantId, userId, defaultBranchId, activeBranchId, role, shiftStatus]
    );
  };

  await upsertMembership({
    tenantId: demoTenantId,
    userId: adminUserId,
    role: 'company_admin',
    defaultBranchId: branchNorthId,
    activeBranchId: branchNorthId,
  });
  await upsertMembership({
    tenantId: demoTenantId,
    userId: trainerUserId,
    role: 'trainer',
    defaultBranchId: branchNorthId,
    activeBranchId: branchNorthId,
    shiftStatus: 'on_duty',
  });
  await upsertMembership({
    tenantId: independentTenantId,
    userId: trainerUserId,
    role: 'trainer',
  });
  if (flagshipTenantId) {
    await upsertMembership({
      tenantId: flagshipTenantId,
      userId: trainerUserId,
      role: 'trainer',
    });
  }

  for (const clientUid of [clientDayZeroUserId, clientActiveUserId, clientOverdueUserId]) {
    await upsertMembership({
      tenantId: demoTenantId,
      userId: clientUid,
      role: 'client',
      defaultBranchId: branchNorthId,
      activeBranchId: branchNorthId,
    });
  }

  // 6. Perfiles de clientes en demo-b2b
  const upsertClientProfile = async ({ userId, nationalId, onboardingState, goal, days }) => {
    const res = await client.query(
      `
        INSERT INTO public.client_profiles (
          tenant_id, user_id, home_branch_id, assigned_trainer_id,
          national_id, primary_goal, training_days_per_week, onboarding_state, modality
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'in_person')
        ON CONFLICT (tenant_id, user_id)
        DO UPDATE SET
          assigned_trainer_id = EXCLUDED.assigned_trainer_id,
          onboarding_state = EXCLUDED.onboarding_state
        RETURNING id
      `,
      [
        demoTenantId,
        userId,
        branchNorthId,
        trainerUserId,
        nationalId,
        goal,
        days,
        onboardingState,
      ]
    );
    return res.rows[0].id;
  };

  const dayZeroProfileId = await upsertClientProfile({
    userId: clientDayZeroUserId,
    nationalId: '1-1000-0010',
    onboardingState: 'day_zero',
    goal: 'Adaptación biomecánica inicial',
    days: 3,
  });
  const activeProfileId = await upsertClientProfile({
    userId: clientActiveUserId,
    nationalId: '1-1000-0011',
    onboardingState: 'active',
    goal: 'Hipertrofia y fuerza general',
    days: 4,
  });
  const overdueProfileId = await upsertClientProfile({
    userId: clientOverdueUserId,
    nationalId: '1-1000-0012',
    onboardingState: 'active',
    goal: 'Recomposición corporal',
    days: 3,
  });

  // 7. Pagos manuales de muestra (idempotentes por reference_code, con fechas realistas relativas a hoy)
  const daysFromToday = (deltaDays) => {
    const dt = new Date();
    dt.setUTCHours(0, 0, 0, 0);
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return dt.toISOString().slice(0, 10);
  };

  const ensurePayment = async ({
    clientProfileId,
    referenceCode,
    periodStart,
    periodEnd,
    status,
    graceDaysOverride = null,
  }) => {
    const existing = await client.query(
      `
        SELECT id FROM public.memberships_payments
        WHERE tenant_id = $1 AND client_profile_id = $2 AND reference_code = $3
        LIMIT 1
      `,
      [demoTenantId, clientProfileId, referenceCode]
    );
    if (existing.rows.length > 0) {
      await client.query(
        `
          UPDATE public.memberships_payments
             SET period_start = $2::date,
                 period_end = $3::date,
                 grace_days_override = $4,
                 status = $5,
                 paid_at = COALESCE(paid_at, CASE WHEN $5 = 'paid' THEN now() ELSE NULL END)
           WHERE id = $1
        `,
        [existing.rows[0].id, periodStart, periodEnd, graceDaysOverride, status]
      );
      return existing.rows[0].id;
    }

    const inserted = await client.query(
      `
        INSERT INTO public.memberships_payments (
          tenant_id, branch_id, client_profile_id, recorded_by_user_id,
          record_type, amount, currency, payment_method, reference_code,
          period_start, period_end, grace_days_override, status, paid_at
        )
        VALUES (
          $1, $2, $3, $4, 'membership', 35000.00, 'CRC', 'sinpe', $5,
          $6::date, $7::date, $8, $9, CASE WHEN $9 = 'paid' THEN now() ELSE NULL END
        )
        RETURNING id
      `,
      [
        demoTenantId,
        branchNorthId,
        clientProfileId,
        adminUserId,
        referenceCode,
        periodStart,
        periodEnd,
        graceDaysOverride,
        status,
      ]
    );
    return inserted.rows[0].id;
  };

  await ensurePayment({
    clientProfileId: activeProfileId,
    referenceCode: 'SEED-DEMO-ACTIVE-001',
    periodStart: daysFromToday(-5),
    periodEnd: daysFromToday(25),
    status: 'paid',
  });
  await ensurePayment({
    clientProfileId: overdueProfileId,
    referenceCode: 'SEED-DEMO-GRACE-001',
    periodStart: daysFromToday(-32),
    periodEnd: daysFromToday(-2),
    status: 'paid',
    graceDaysOverride: 3,
  });
  await ensurePayment({
    clientProfileId: dayZeroProfileId,
    referenceCode: 'SEED-DEMO-DAY0-001',
    periodStart: daysFromToday(-40),
    periodEnd: daysFromToday(-10),
    status: 'overdue',
  });

  // 8. Mesociclo aprobado de muestra para cliente activo (idempotente, limpiando duplicados QA previos)
  await client.query(
    `
      UPDATE public.gym_events
         SET deleted_at = now()
       WHERE tenant_id = $1
         AND deleted_at IS NULL
         AND title LIKE '[VERIFY]%'
    `,
    [demoTenantId]
  );

  await client.query(
    `
      UPDATE public.mesocycles
         SET deleted_at = now()
       WHERE tenant_id = $1
         AND client_profile_id = $2
         AND deleted_at IS NULL
         AND title <> $3
    `,
    [demoTenantId, activeProfileId, 'Mesociclo Base SEM — Adaptación 4 Semanas']
  );

  const existingMeso = await client.query(
    `
      SELECT id FROM public.mesocycles
      WHERE tenant_id = $1 AND client_profile_id = $2 AND title = $3 AND deleted_at IS NULL
      LIMIT 1
    `,
    [demoTenantId, activeProfileId, 'Mesociclo Base SEM — Adaptación 4 Semanas']
  );

  let mesocycleId = existingMeso.rows[0] ? existingMeso.rows[0].id : null;

  if (!mesocycleId) {
    const mesoRes = await client.query(
      `
        INSERT INTO public.mesocycles (
          tenant_id, client_profile_id, trainer_user_id, approved_by_user_id,
          title, phase, approval_status, duration_weeks, start_date, end_date,
          origin_type, approved_at
        )
        VALUES (
          $1, $2, $3, $3,
          'Mesociclo Base SEM — Adaptación 4 Semanas',
          'adaptation', 'approved_by_trainer', 4,
          CURRENT_DATE, CURRENT_DATE + 28,
          'ai_generated', now()
        )
        RETURNING id
      `,
      [demoTenantId, activeProfileId, trainerUserId]
    );
    mesocycleId = mesoRes.rows[0].id;
  }

  const weekRes = await client.query(
    `
      INSERT INTO public.microcycles_weeks (
        tenant_id, mesocycle_id, week_number, focus_label, is_ramp_week
      )
      VALUES ($1, $2, 1, 'Semana 1 — Control técnico y palancas', false)
      ON CONFLICT (mesocycle_id, week_number) DO UPDATE SET focus_label = EXCLUDED.focus_label
      RETURNING id
    `,
    [demoTenantId, mesocycleId]
  );
  const weekId = weekRes.rows[0].id;

  const dayRes = await client.query(
    `
      INSERT INTO public.routine_days (
        tenant_id, microcycle_week_id, day_index, title, target_muscle_groups, estimated_duration_min
      )
      VALUES ($1, $2, 1, 'Día 1 — Full Body Biomecánico', '["quadriceps","chest","back","core"]'::jsonb, 55)
      ON CONFLICT (microcycle_week_id, day_index) DO UPDATE SET title = EXCLUDED.title
      RETURNING id
    `,
    [demoTenantId, weekId]
  );
  const dayId = dayRes.rows[0].id;

  const existingExCountRes = await client.query(
    `SELECT COUNT(*)::int AS total FROM public.routine_exercises WHERE routine_day_id = $1`,
    [dayId]
  );

  if ((existingExCountRes.rows[0]?.total ?? 0) === 0) {
    const sampleExercises = [
      { slug: 'goblet-squat-heel-elevated', targetWeightKg: 20 },
      { slug: 'machine-chest-press', targetWeightKg: 40 },
      { slug: 'chest-supported-row-machine', targetWeightKg: 35 },
      { slug: 'dead-bug', targetWeightKg: null },
    ];
    const exRes = await client.query(
      `
        SELECT id, slug FROM public.exercises_catalog
        WHERE scope = 'global' AND slug = ANY($1::text[])
      `,
      [sampleExercises.map((s) => s.slug)]
    );
    const exBySlug = new Map(exRes.rows.map((r) => [r.slug, r.id]));

    for (let idx = 0; idx < sampleExercises.length; idx += 1) {
      const item = sampleExercises[idx];
      const exerciseId = exBySlug.get(item.slug);
      if (!exerciseId) continue;

      await client.query(
        `
          INSERT INTO public.routine_exercises (
            tenant_id, routine_day_id, exercise_id, order_index,
            sets_count, target_reps, target_weight_kg, rest_seconds, rir,
            approval_state, is_locked_by_trainer,
            why_capsule_es, why_capsule_en
          )
          VALUES (
            $1, $2, $3, $4, 3, '10-12', $5, 90, 2,
            'approved_by_trainer', false,
            'Seleccionado por palancas y control articular seguro.',
            'Selected for safe lever mechanics and joint control.'
          )
        `,
        [demoTenantId, dayId, exerciseId, idx + 1, item.targetWeightKg]
      );
    }
  }

  return {
    seed: '004_dev_fixtures',
    demoTenantId,
    independentTenantId,
    branches: [branchNorthId, branchSouthId],
    trainerUserId,
    clients: {
      dayZeroProfileId,
      activeProfileId,
      overdueProfileId,
    },
    mesocycleId,
  };
}

module.exports = {
  name: '004_dev_fixtures',
  allowInProduction: false,
  run,
};

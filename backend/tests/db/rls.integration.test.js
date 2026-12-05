const crypto = require('crypto');
const { getDirectClient, withTenantTransaction, closePool } = require('../../src/db/pool');
const { migrateUp } = require('../../src/db/migrate');
const { runSeeds } = require('../../src/db/seed');
const { env } = require('../../src/config/env');

const HAS_LIVE_DB = Boolean(env.DATABASE_DIRECT_URL && env.DATABASE_URL);
const describeIfDb = HAS_LIVE_DB ? describe : describe.skip;

if (!HAS_LIVE_DB) {
  test('[INFO] Pruebas de integración RLS omitidas hasta configurar DATABASE_DIRECT_URL y DATABASE_URL de sem-dev en .env', () => {
    expect(HAS_LIVE_DB).toBe(false);
  });
}

describeIfDb('Integración PostgreSQL / RLS / Aislamiento SEM (sem-dev)', () => {
  let adminClient;

  beforeAll(async () => {
    await migrateUp({ connectionString: env.DATABASE_DIRECT_URL });
    await runSeeds({ connectionString: env.DATABASE_DIRECT_URL });
    adminClient = getDirectClient(env.DATABASE_DIRECT_URL);
    await adminClient.connect();
  }, 120000);

  afterAll(async () => {
    if (adminClient) {
      await adminClient.end();
    }
    await closePool();
  });

  test('Auditoría RLS: 0 tablas en public con relrowsecurity = false', async () => {
    const res = await adminClient.query(`
      SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relrowsecurity = false
    `);
    expect(res.rows).toEqual([]);
  });

  test('Auditoría de índices FK: 0 columnas de clave foránea sin índice en public', async () => {
    const res = await adminClient.query(`
      SELECT c.conrelid::regclass::text AS tabla, a.attname AS columna
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE n.nspname = 'public'
        AND c.contype = 'f'
        AND NOT EXISTS (
          SELECT 1
          FROM pg_index i
          WHERE i.indrelid = c.conrelid
            AND a.attnum = ANY(i.indkey)
        )
    `);
    expect(res.rows).toEqual([]);
  });

  test('Anonimato irrompible: company_inbox y post_session_feedback rechazan identidad en reportes anónimos', async () => {
    const tenantRes = await adminClient.query(
      `SELECT id FROM public.tenants WHERE slug = 'demo-b2b' LIMIT 1`
    );
    const userRes = await adminClient.query(
      `SELECT id FROM public.users WHERE email_normalized = 'cliente.activo@sem.fit' LIMIT 1`
    );
    const tenantId = tenantRes.rows[0].id;
    const userId = userRes.rows[0].id;

    await expect(
      adminClient.query(
        `
          INSERT INTO public.company_inbox (
            tenant_id, sender_user_id, category, is_anonymous, message
          )
          VALUES ($1, $2, 'anonymous_conduct_report', true, 'Prueba anonimato')
        `,
        [tenantId, userId]
      )
    ).rejects.toMatchObject({ code: '23514' });

    const cpRes = await adminClient.query(
      `SELECT id FROM public.client_profiles WHERE tenant_id = $1 AND user_id = $2 LIMIT 1`,
      [tenantId, userId]
    );
    const clientProfileId = cpRes.rows[0].id;

    await expect(
      adminClient.query(
        `
          INSERT INTO public.post_session_feedback (
            tenant_id, client_profile_id, feedback_type
          )
          VALUES ($1, $2, 'anonymous_trainer_rating')
        `,
        [tenantId, clientProfileId]
      )
    ).rejects.toMatchObject({ code: '23514' });
  });

  test('Gobernanza IA + Aislamiento por rol: cliente day_zero recibe 0 filas ai_proposal', async () => {
    const infoRes = await adminClient.query(`
      SELECT
        cp.id AS client_profile_id,
        cp.tenant_id,
        cp.user_id,
        cp.assigned_trainer_id
      FROM public.client_profiles cp
      JOIN public.users u ON u.id = cp.user_id
      WHERE u.email_normalized = 'cliente.dia0@sem.fit'
      LIMIT 1
    `);
    const { client_profile_id: clientProfileId, tenant_id: tenantId, user_id: clientUserId, assigned_trainer_id: trainerUserId } =
      infoRes.rows[0];

    const insertedMeso = await adminClient.query(
      `
        INSERT INTO public.mesocycles (
          tenant_id, client_profile_id, trainer_user_id, title, phase,
          approval_status, duration_weeks, origin_type
        )
        VALUES ($1, $2, $3, 'Propuesta IA Pendiente Test', 'adaptation', 'ai_proposal', 4, 'ai_generated')
        RETURNING id
      `,
      [tenantId, clientProfileId, trainerUserId]
    );
    const proposalId = insertedMeso.rows[0].id;

    try {
      const visibleToClient = await withTenantTransaction(
        { userId: clientUserId, tenantId, role: 'client', isSuperAdmin: false },
        async (client) => {
          await client.query('SET LOCAL ROLE sem_app_role');
          const res = await client.query(
            'SELECT id FROM public.mesocycles WHERE id = $1',
            [proposalId]
          );
          return res.rows;
        }
      );
      expect(visibleToClient).toEqual([]);
    } finally {
      await adminClient.query('DELETE FROM public.mesocycles WHERE id = $1', [proposalId]);
    }
  });

  test('Bloqueo cruzado ciego: appointments impide solapamiento inter-tenant (23P01) y RPC solo expone rangos', async () => {
    const trainerRes = await adminClient.query(
      `SELECT id FROM public.users WHERE email_normalized = 'entrenador.demo@sem.fit' LIMIT 1`
    );
    const demoTenantRes = await adminClient.query(
      `SELECT id FROM public.tenants WHERE slug = 'demo-b2b' LIMIT 1`
    );
    const indTenantRes = await adminClient.query(
      `SELECT id FROM public.tenants WHERE slug = 'espacio-entrenador-demo' LIMIT 1`
    );
    const demoClientRes = await adminClient.query(
      `
        SELECT id FROM public.client_profiles
        WHERE tenant_id = $1
        LIMIT 1
      `,
      [demoTenantRes.rows[0].id]
    );

    const trainerId = trainerRes.rows[0].id;
    const demoTenantId = demoTenantRes.rows[0].id;
    const indTenantId = indTenantRes.rows[0].id;
    const demoClientId = demoClientRes.rows[0].id;

    // Crear cliente temporal en el espacio independiente para probar cruce de tenants
    const tempUserId = crypto.randomUUID();
    await adminClient.query(
      `
        INSERT INTO public.users (id, email, password_hash, full_name)
        VALUES ($1, $2, 'hash_temp', 'Cliente Independiente Test')
      `,
      [tempUserId, `ind-${tempUserId.slice(0, 8)}@sem.fit`]
    );
    const indClientRes = await adminClient.query(
      `
        INSERT INTO public.client_profiles (
          tenant_id, user_id, assigned_trainer_id, national_id, onboarding_state
        )
        VALUES ($1, $2, $3, $4, 'active')
        RETURNING id
      `,
      [indTenantId, tempUserId, trainerId, `9-${tempUserId.slice(0, 8)}`]
    );
    const indClientId = indClientRes.rows[0].id;

    const startsAt = '2027-01-15T15:00:00Z';
    const endsAt = '2027-01-15T16:00:00Z';
    let firstApptId = null;

    try {
      const appt1 = await adminClient.query(
        `
          INSERT INTO public.appointments (
            tenant_id, trainer_user_id, client_profile_id,
            appointment_type, starts_at, ends_at, status
          )
          VALUES ($1, $2, $3, 'initial_evaluation', $4, $5, 'scheduled')
          RETURNING id
        `,
        [demoTenantId, trainerId, demoClientId, startsAt, endsAt]
      );
      firstApptId = appt1.rows[0].id;

      // Segundo turno traslapado en OTRO tenant debe fallar con 23P01 (exclusion_violation)
      await expect(
        adminClient.query(
          `
            INSERT INTO public.appointments (
              tenant_id, trainer_user_id, client_profile_id,
              appointment_type, starts_at, ends_at, status
            )
            VALUES ($1, $2, $3, 'virtual_checkin', '2027-01-15T15:30:00Z', '2027-01-15T16:30:00Z', 'scheduled')
          `,
          [indTenantId, trainerId, indClientId]
        )
      ).rejects.toMatchObject({ code: '23P01' });

      // RPC ciega devuelve solo starts_at y ends_at (sin tenant_id ni client_profile_id)
      const busySlots = await withTenantTransaction(
        { userId: trainerId, tenantId: indTenantId, role: 'trainer', isSuperAdmin: false },
        async (client) => {
          await client.query('SET LOCAL ROLE sem_app_role');
          const res = await client.query(
            'SELECT * FROM public.get_trainer_busy_slots($1, $2, $3)',
            [trainerId, '2027-01-15T00:00:00Z', '2027-01-16T00:00:00Z']
          );
          return res.rows;
        }
      );

      expect(busySlots.length).toBeGreaterThanOrEqual(1);
      expect(Object.keys(busySlots[0]).sort()).toEqual(['ends_at', 'starts_at']);
    } finally {
      if (firstApptId) {
        await adminClient.query('DELETE FROM public.appointments WHERE id = $1', [firstApptId]);
      }
      await adminClient.query('DELETE FROM public.client_profiles WHERE id = $1', [indClientId]);
      await adminClient.query('DELETE FROM public.users WHERE id = $1', [tempUserId]);
    }
  });
});

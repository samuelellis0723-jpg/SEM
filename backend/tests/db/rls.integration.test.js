const crypto = require('crypto');
const request = require('supertest');
const { createApp } = require('../../src/app');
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
          const roleRes = await client.query('SELECT current_user AS active_role');
          expect(roleRes.rows[0].active_role).toBe('sem_app_role');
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

  test('Integración E2E (sem-dev): Portal Entrenador, Portal Cliente, workouts/today con ejercicios reales y Kiosco unlock', async () => {
    const app = createApp();
    const devPassword = process.env.SEED_DEV_PASSWORD || 'SemDevFixture!2026';

    const trainerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'entrenador.demo@sem.fit', password: devPassword });
    expect(trainerLogin.status).toBe(200);
    const trainerToken = trainerLogin.body.dato.accessToken;

    for (const path of [
      '/api/v1/trainer/queue',
      '/api/v1/trainer/floor/live',
      '/api/v1/trainer/clients',
      '/api/v1/trainer/inbox',
      '/api/v1/trainer/appointments',
    ]) {
      const res = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${trainerToken}`);
      expect(res.status).toBe(200);
    }

    const clientsRes = await request(app)
      .get('/api/v1/trainer/clients')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(clientsRes.body.dato.items.length).toBeGreaterThanOrEqual(2);

    const activeLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'cliente.activo@sem.fit', password: devPassword });
    expect(activeLogin.status).toBe(200);
    const activeToken = activeLogin.body.dato.accessToken;

    const homeActive = await request(app)
      .get('/api/v1/client/home')
      .set('Authorization', `Bearer ${activeToken}`);
    expect(homeActive.status).toBe(200);
    expect(homeActive.body.dato.state).toBe('ACTIVE_PLAN');
    expect(homeActive.body.dato.todayPreview.exerciseCount).toBeGreaterThanOrEqual(3);

    const todayActive = await request(app)
      .get('/api/v1/client/workouts/today')
      .set('Authorization', `Bearer ${activeToken}`);
    expect(todayActive.status).toBe(200);
    expect(todayActive.body.dato.state).toBe('ACTIVE_PLAN');
    expect(todayActive.body.dato.activeSession).toBeTruthy();
    expect(todayActive.body.dato.activeSession.id).toBeTruthy();
    expect(todayActive.body.dato.exercises.length).toBeGreaterThanOrEqual(3);
    expect(todayActive.body.dato.exercises[0].name).toEqual(expect.any(String));

    const activeSessionId = todayActive.body.dato.activeSession.id;
    const firstRoutineExId = todayActive.body.dato.exercises[0].id;
    try {
      const setsRes = await request(app)
        .post(`/api/v1/client/workouts/sessions/${activeSessionId}/sets`)
        .set('Authorization', `Bearer ${activeToken}`)
        .send({
          logs: [
            {
              dayItemId: firstRoutineExId,
              setNumber: 1,
              completedReps: 10,
              confirmedWeightKg: 20,
              usedAlternative: false,
            },
          ],
        });
      expect(setsRes.status).toBe(200);
      expect(setsRes.body.dato).toMatchObject({
        synced: true,
        sessionId: activeSessionId,
        savedCount: 1,
      });

      const finishRes = await request(app)
        .post(`/api/v1/client/workouts/sessions/${activeSessionId}/finish`)
        .set('Authorization', `Bearer ${activeToken}`)
        .send({ physicalFeel: 'good', floorSupportRating: 'clear' });
      expect(finishRes.status).toBe(200);
      expect(finishRes.body.dato).toMatchObject({
        finished: true,
        sessionId: activeSessionId,
        status: 'completed',
      });
    } finally {
      await adminClient.query('DELETE FROM public.post_session_feedback WHERE workout_session_id = $1', [
        activeSessionId,
      ]);
      await adminClient.query('DELETE FROM public.workout_set_logs WHERE workout_session_id = $1', [
        activeSessionId,
      ]);
      await adminClient.query('DELETE FROM public.workout_sessions WHERE id = $1', [activeSessionId]);
    }

    const eventsActive = await request(app)
      .get('/api/v1/client/events')
      .set('Authorization', `Bearer ${activeToken}`);
    expect(eventsActive.status).toBe(200);
    expect(Array.isArray(eventsActive.body.dato.items)).toBe(true);

    const dayZeroLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'cliente.dia0@sem.fit', password: devPassword });
    expect(dayZeroLogin.status).toBe(200);
    const dayZeroToken = dayZeroLogin.body.dato.accessToken;

    const todayDayZero = await request(app)
      .get('/api/v1/client/workouts/today')
      .set('Authorization', `Bearer ${dayZeroToken}`);
    expect(todayDayZero.status).toBe(200);
    expect(todayDayZero.body.dato.state).toBe('DAY_ZERO');
    expect(todayDayZero.body.dato.routine).toBeNull();
    expect(todayDayZero.body.dato.exercises).toEqual([]);

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.demo@sem.fit', password: devPassword });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.dato.accessToken;
    const primaryBranchId = adminLogin.body.dato.activeWorkspace.branchId;

    const unlockAuto = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pin: '1357' });
    expect(unlockAuto.status).toBe(200);
    expect(unlockAuto.body.dato.kiosk.scope).toBe('kiosk:reception');
    expect(unlockAuto.body.dato.kiosk.role).toBe('reception_kiosk');
    expect(unlockAuto.headers['set-cookie'].some((c) => c.startsWith('sem_access='))).toBe(true);

    const unlockExplicit = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ branchId: primaryBranchId, pin: '1357' });
    expect(unlockExplicit.status).toBe(200);
    expect(unlockExplicit.body.dato.kiosk.branchId).toBe(primaryBranchId);
  }, 60000);

  test('Integración E2E (sem-dev): Empresa (/members, /staff), Catálogo (/exercises), Ficha Entrenador, Mesociclos y Cola FIFO bajo RLS', async () => {
    const app = createApp();
    const devPassword = process.env.SEED_DEV_PASSWORD || 'SemDevFixture!2026';

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin.demo@sem.fit', password: devPassword });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.dato.accessToken;

    const trainerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'entrenador.demo@sem.fit', password: devPassword });
    expect(trainerLogin.status).toBe(200);
    const trainerToken = trainerLogin.body.dato.accessToken;
    const trainerUserId = trainerLogin.body.dato.user.id;

    // 1. GET /company/members (con los 3 clientes demo con teléfonos y 3 estados de pago)
    const membersRes = await request(app)
      .get('/api/v1/company/members')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(membersRes.status).toBe(200);
    expect(membersRes.body.dato.summary.total).toBeGreaterThanOrEqual(3);
    expect(membersRes.body.dato.summary.upToDate).toBeGreaterThanOrEqual(1);
    expect(membersRes.body.dato.summary.inGrace).toBeGreaterThanOrEqual(1);
    expect(membersRes.body.dato.summary.overdue).toBeGreaterThanOrEqual(1);
    const activeMember = membersRes.body.datos.find((m) => m.email === 'cliente.activo@sem.fit');
    expect(activeMember).toBeTruthy();
    expect(activeMember.phone).toBe('+506 8811-0011');
    expect(activeMember.membershipEndsAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(activeMember.validUntil).toBe(activeMember.membershipEndsAt);
    const graceMember = membersRes.body.datos.find((m) => m.email === 'cliente.gracia@sem.fit');
    const dayZeroMember = membersRes.body.datos.find((m) => m.email === 'cliente.dia0@sem.fit');
    expect(graceMember.membershipEndsAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dayZeroMember.membershipEndsAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // 2. GET /company/staff
    const staffRes = await request(app)
      .get('/api/v1/company/staff')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.dato.items.some((s) => s.id === trainerUserId && s.activeClientsCount >= 3)).toBe(true);

    // 3. GET /api/v1/exercises?q=sentadilla&muscle=quadriceps
    const exRes = await request(app)
      .get('/api/v1/exercises?q=sentadilla&muscle=quadriceps')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(exRes.status).toBe(200);
    expect(exRes.body.dato.items.length).toBeGreaterThanOrEqual(1);
    const sampleExerciseId = exRes.body.dato.items[0].id;

    // 4. GET /api/v1/trainer/clients/:clientId/profile (trainer vs company_admin)
    const profileTrainer = await request(app)
      .get(`/api/v1/trainer/clients/${activeMember.id}/profile`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(profileTrainer.status).toBe(200);
    expect(profileTrainer.body.dato.id).toBe(activeMember.id);
    expect(profileTrainer.body.dato.mesocycles.length).toBeGreaterThanOrEqual(1);

    const profileAdmin = await request(app)
      .get(`/api/v1/trainer/clients/${activeMember.id}/profile`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(profileAdmin.status).toBe(200);
    expect(profileAdmin.body.dato.anthropometry).toEqual([]);
    expect(profileAdmin.body.dato.inbody).toEqual([]);
    expect(profileAdmin.body.dato.privateNotesCount).toBe(0);

    // 5. Ciclo de vida Mesociclo bajo RLS + cleanup
    let createdMesoId = null;
    let createdMemberUserId = null;
    let createdCallId = null;

    try {
      const createMesoRes = await request(app)
        .post('/api/v1/trainer/mesocycles')
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          clientProfileId: activeMember.id,
          title: 'Mesociclo E2E RLS Test',
          phase: 'adaptation',
          durationWeeks: 1,
          daysPerWeek: 1,
          goal: 'Prueba RLS',
          approvalStatus: 'draft',
        });
      expect(createMesoRes.status).toBe(201);
      createdMesoId = createMesoRes.body.dato.id;
      const weekId = createMesoRes.body.dato.weeks[0].id;

      const getMesoRes = await request(app)
        .get(`/api/v1/trainer/mesocycles/${createdMesoId}`)
        .set('Authorization', `Bearer ${trainerToken}`);
      expect(getMesoRes.status).toBe(200);
      expect(getMesoRes.body.dato.weeks).toHaveLength(1);

      const addDayRes = await request(app)
        .post(`/api/v1/trainer/mesocycles/${createdMesoId}/weeks/${weekId}/days`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({ dayNumber: 2, title: 'Día 2 — Test RLS', focusLabel: 'quadriceps' });
      expect(addDayRes.status).toBe(201);
      const day2Id = addDayRes.body.dato.id;

      const patchDayRes = await request(app)
        .patch(`/api/v1/trainer/mesocycles/${createdMesoId}/days/${day2Id}`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          title: 'Día 2 — Actualizado RLS',
          exercises: [
            {
              exerciseId: sampleExerciseId,
              sortOrder: 1,
              sets: 3,
              reps: '10-12',
              targetWeightKg: 25,
              restSeconds: 90,
              trainerLocked: true,
              whyNote: 'Prueba E2E',
            },
          ],
        });
      expect(patchDayRes.status).toBe(200);
      expect(patchDayRes.body.dato.exercises).toHaveLength(1);

      const discardRes = await request(app)
        .post(`/api/v1/trainer/mesocycles/${createdMesoId}/discard`)
        .set('Authorization', `Bearer ${trainerToken}`);
      expect(discardRes.status).toBe(200);
      expect(discardRes.body.dato.approvalStatus).toBe('discarded');

      // 6. POST /api/v1/company/members + activación token en DB
      const suffix = crypto.randomUUID().slice(0, 8);
      const createMemberRes = await request(app)
        .post('/api/v1/company/members')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          fullName: `Miembro Test ${suffix}`,
          nationalId: `9-${suffix}`,
          phone: '+506 8899-0099',
          email: `e2e-${suffix}@sem.fit`,
          assignedTrainerId: trainerUserId,
          membershipEndsAt: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
          paymentStatus: 'up_to_date',
        });
      expect(createMemberRes.status).toBe(201);
      createdMemberUserId = createMemberRes.body.dato.member.userId;
      expect(createMemberRes.body.dato.activationLink).toContain('/activate/sem_pwa_v1.');

      // 7. Cola FIFO acciones REST sobre floor_call_queue
      const tenantId = adminLogin.body.dato.activeWorkspace.tenantId;
      const branchId = adminLogin.body.dato.activeWorkspace.branchId;
      const insertedCall = await adminClient.query(
        `INSERT INTO public.floor_call_queue
           (tenant_id, branch_id, client_profile_id, machine_or_zone_label, status)
         VALUES ($1, $2, $3, 'Zona Test E2E', 'waiting')
         RETURNING id`,
        [tenantId, branchId, activeMember.id]
      );
      createdCallId = insertedCall.rows[0].id;

      const claimRes = await request(app)
        .post(`/api/v1/trainer/queue/${createdCallId}/claim`)
        .set('Authorization', `Bearer ${trainerToken}`);
      expect(claimRes.status).toBe(200);
      expect(claimRes.body.dato.status).toBe('claimed');

      const releaseRes = await request(app)
        .post(`/api/v1/trainer/queue/${createdCallId}/release`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({});
      expect(releaseRes.status).toBe(200);
      expect(releaseRes.body.dato.status).toBe('queued');

      await request(app)
        .post(`/api/v1/trainer/queue/${createdCallId}/claim`)
        .set('Authorization', `Bearer ${trainerToken}`);

      const stampRes = await request(app)
        .post(`/api/v1/trainer/queue/${createdCallId}/stamp`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({ microStamp: 'mastered' });
      expect(stampRes.status).toBe(200);
      expect(stampRes.body.dato.microStamp).toBe('technique_mastered');

      const completeRes = await request(app)
        .post(`/api/v1/trainer/queue/${createdCallId}/complete`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({ microStamp: 'posture_corrected' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.dato.status).toBe('done');
    } finally {
      if (createdCallId) {
        await adminClient.query('DELETE FROM public.floor_call_queue WHERE id = $1', [createdCallId]);
      }
      if (createdMesoId) {
        await adminClient.query('DELETE FROM public.mesocycles WHERE id = $1', [createdMesoId]);
      }
      if (createdMemberUserId) {
        await adminClient.query(
          `DELETE FROM public.memberships_payments
            WHERE client_profile_id IN (SELECT id FROM public.client_profiles WHERE user_id = $1)`,
          [createdMemberUserId]
        );
        await adminClient.query('DELETE FROM public.client_profiles WHERE user_id = $1', [createdMemberUserId]);
        await adminClient.query('DELETE FROM public.pwa_invite_tokens WHERE target_user_id = $1', [createdMemberUserId]);
        await adminClient.query('DELETE FROM public.tenant_memberships WHERE user_id = $1', [createdMemberUserId]);
        await adminClient.query('DELETE FROM public.users WHERE id = $1', [createdMemberUserId]);
      }
    }
  }, 45000);

  test('PATCH /trainer/mesocycles/:id/days/:dayId actualiza en sitio con workout_set_logs existentes sin borrar historial y bloquea borrado (409)', async () => {
    const app = createApp();
    const devPassword = process.env.SEED_DEV_PASSWORD || 'SemDevFixture!2026';

    const trainerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'entrenador.demo@sem.fit', password: devPassword });
    expect(trainerLogin.status).toBe(200);
    const trainerToken = trainerLogin.body.dato.accessToken;
    const tenantId = trainerLogin.body.dato.activeWorkspace.tenantId;

    const clientsRes = await request(app)
      .get('/api/v1/trainer/clients')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(clientsRes.status).toBe(200);
    const activeClient = clientsRes.body.dato.items.find((c) => c.fullName === 'Cliente Activo Demo');
    expect(activeClient).toBeTruthy();

    const exRes = await request(app)
      .get('/api/v1/exercises')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(exRes.status).toBe(200);
    expect(exRes.body.dato.items.length).toBeGreaterThanOrEqual(2);
    const exerciseA = exRes.body.dato.items[0].id;
    const exerciseB = exRes.body.dato.items[1].id;

    let createdMesoId = null;
    let createdSessionId = null;

    try {
      const createMesoRes = await request(app)
        .post('/api/v1/trainer/mesocycles')
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          clientProfileId: activeClient.id,
          title: 'Mesociclo In-Place Update Test',
          phase: 'adaptation',
          durationWeeks: 1,
          daysPerWeek: 1,
          goal: 'Preservar workout_set_logs al editar día',
          approvalStatus: 'draft',
        });
      expect(createMesoRes.status).toBe(201);
      createdMesoId = createMesoRes.body.dato.id;
      const dayId = createMesoRes.body.dato.weeks[0].days[0].id;

      // 1. Carga inicial de 1 ejercicio en el día
      const initialPatch = await request(app)
        .patch(`/api/v1/trainer/mesocycles/${createdMesoId}/days/${dayId}`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          title: 'Día 1 — Inicial',
          exercises: [
            {
              exerciseId: exerciseA,
              sortOrder: 1,
              sets: 3,
              reps: '10-12',
              targetWeightKg: 20,
              restSeconds: 90,
              trainerLocked: false,
            },
          ],
        });
      expect(initialPatch.status).toBe(200);
      expect(initialPatch.body.dato.exercises).toHaveLength(1);
      const originalRoutineExerciseId = initialPatch.body.dato.exercises[0].id;

      // 2. Registrar una serie real en workout_set_logs referenciando originalRoutineExerciseId
      const sessionInsert = await adminClient.query(
        `INSERT INTO public.workout_sessions (tenant_id, client_profile_id, routine_day_id, status)
         VALUES ($1, $2, $3, 'completed')
         RETURNING id`,
        [tenantId, activeClient.id, dayId]
      );
      createdSessionId = sessionInsert.rows[0].id;

      const logInsert = await adminClient.query(
        `INSERT INTO public.workout_set_logs
           (tenant_id, workout_session_id, routine_exercise_id, executed_exercise_id, set_number, actual_weight_kg, actual_reps)
         VALUES ($1, $2, $3, $4, 1, 20, 12)
         RETURNING id`,
        [tenantId, createdSessionId, originalRoutineExerciseId, exerciseA]
      );
      const originalSetLogId = logInsert.rows[0].id;

      // 3. Actualizar series/reps/peso/candado en-place y agregar un segundo ejercicio -> 200 OK
      const inPlacePatch = await request(app)
        .patch(`/api/v1/trainer/mesocycles/${createdMesoId}/days/${dayId}`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          title: 'Día 1 — Ajustado con historial',
          exercises: [
            {
              id: originalRoutineExerciseId,
              exerciseId: exerciseA,
              sortOrder: 1,
              sets: 5,
              reps: '6-8',
              targetWeightKg: 32.5,
              restSeconds: 120,
              trainerLocked: true,
              whyNote: 'Progresión preservando historial',
            },
            {
              exerciseId: exerciseB,
              sortOrder: 2,
              sets: 3,
              reps: '12-15',
              targetWeightKg: 15,
              restSeconds: 60,
              trainerLocked: false,
            },
          ],
        });
      expect(inPlacePatch.status).toBe(200);
      expect(inPlacePatch.body.dato.title).toBe('Día 1 — Ajustado con historial');
      expect(inPlacePatch.body.dato.exercises).toHaveLength(2);
      expect(inPlacePatch.body.dato.exercises[0]).toMatchObject({
        id: originalRoutineExerciseId,
        exerciseId: exerciseA,
        sets: 5,
        reps: '6-8',
        targetWeightKg: 32.5,
        restSeconds: 120,
        trainerLocked: true,
        whyNote: 'Progresión preservando historial',
      });

      // Verificar que el historial en workout_set_logs sigue intacto
      const logsAfterUpdate = await adminClient.query(
        `SELECT id, routine_exercise_id, actual_weight_kg, actual_reps
           FROM public.workout_set_logs
          WHERE workout_session_id = $1`,
        [createdSessionId]
      );
      expect(logsAfterUpdate.rows).toHaveLength(1);
      expect(logsAfterUpdate.rows[0].id).toBe(originalSetLogId);
      expect(logsAfterUpdate.rows[0].routine_exercise_id).toBe(originalRoutineExerciseId);

      // 4. Reordenar sin id explícito (emparejando por exercise_id) -> 200 OK y sigue preservando el id
      const reorderPatch = await request(app)
        .patch(`/api/v1/trainer/mesocycles/${createdMesoId}/days/${dayId}`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          exercises: [
            {
              exerciseId: exerciseB,
              sortOrder: 1,
              sets: 3,
              reps: '12-15',
            },
            {
              exerciseId: exerciseA,
              sortOrder: 2,
              sets: 4,
              reps: '8-10',
              trainerLocked: true,
            },
          ],
        });
      expect(reorderPatch.status).toBe(200);
      expect(reorderPatch.body.dato.exercises).toHaveLength(2);
      expect(reorderPatch.body.dato.exercises[1].id).toBe(originalRoutineExerciseId);
      expect(reorderPatch.body.dato.exercises[1].orderIndex).toBe(2);

      // 5. Intentar eliminar el ejercicio que ya tiene workout_set_logs -> 409 CONFLICTO_ESTADO sin corromper datos
      const removeLoggedRes = await request(app)
        .patch(`/api/v1/trainer/mesocycles/${createdMesoId}/days/${dayId}`)
        .set('Authorization', `Bearer ${trainerToken}`)
        .send({
          exercises: [
            {
              exerciseId: exerciseB,
              sortOrder: 1,
              sets: 3,
              reps: '12-15',
            },
          ],
        });
      expect(removeLoggedRes.status).toBe(409);
      expect(removeLoggedRes.body.error.codigo).toBe('CONFLICTO_ESTADO');

      const logsAfterConflict = await adminClient.query(
        `SELECT COUNT(*)::int AS total FROM public.workout_set_logs WHERE routine_exercise_id = $1`,
        [originalRoutineExerciseId]
      );
      expect(logsAfterConflict.rows[0].total).toBe(1);
    } finally {
      if (createdSessionId) {
        await adminClient.query('DELETE FROM public.workout_set_logs WHERE workout_session_id = $1', [
          createdSessionId,
        ]);
        await adminClient.query('DELETE FROM public.workout_sessions WHERE id = $1', [createdSessionId]);
      }
      if (createdMesoId) {
        await adminClient.query('DELETE FROM public.mesocycles WHERE id = $1', [createdMesoId]);
      }
    }
  }, 60000);
});

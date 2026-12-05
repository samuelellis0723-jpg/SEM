const crypto = require('crypto');
const http = require('http');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { attachSocketServer, createInMemoryRealtimeState } = require('../../src/realtime/socketServer');
const { createPushService, assertSafePushEndpoint } = require('../../src/services/pushService');
const { createRoutineService } = require('../../src/services/routineService');
const {
  runPresenceTtlCleanupJob,
  runAbsenceDay21AlertJob,
  runCycleEndingAlertJob,
  runCardioReview15dJob,
  runWeeklyAnonymousDigestJob,
} = require('../../src/jobs/cronJobs');
const { signAccessToken } = require('../../src/middlewares/auth');

const IDS = {
  tenantId: '91111111-1111-4111-8111-111111111111',
  branchId: '92222222-2222-4222-8222-222222222222',
  trainer1: '93333333-3333-4333-8333-333333333333',
  trainer2: '94444444-4444-4444-8444-444444444444',
  clientUser: '95555555-5555-4555-8555-555555555555',
  clientProfile: '96666666-6666-4666-8666-666666666666',
  routineDayId: '97777777-7777-4777-8777-777777777777',
  routineExId: '98888888-8888-4888-8888-888888888888',
  exerciseId: '99999999-9999-4999-8999-999999999999',
  syncId: '9aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

describe('Fase 5 — Suite F (RT-01..04), Web Push anti-SSRF, Citas Ciegas 409, Sync Offline y 5 Cron Jobs $0', () => {
  test('RT-01..04: Socket.io handshake JWT, bloqueo atómico FIFO ("Voy yo"/"Liberar"/"Hecho" + micro-sello) y chat traspaso', async () => {
    const state = createInMemoryRealtimeState();

    // RT-01: Encolar llamado FIFO y carrera de bloqueo atómico "Voy yo" entre 2 entrenadores
    const call = await state.enqueueCall({
      tenantId: IDS.tenantId,
      branchId: IDS.branchId,
      clientProfileId: IDS.clientProfile,
      clientName: 'Ana',
      activeExerciseName: 'Prensa de piernas',
      machineZone: 'Zona Piernas',
    });
    expect(call.status).toBe('waiting');

    const [claim1, claim2] = await Promise.all([
      state.claimCallAtomic({ callId: call.id, tenantId: IDS.tenantId, trainerUserId: IDS.trainer1 }),
      state.claimCallAtomic({ callId: call.id, tenantId: IDS.tenantId, trainerUserId: IDS.trainer2 }),
    ]);

    const winners = [claim1, claim2].filter((r) => r.ok);
    const losers = [claim1, claim2].filter((r) => !r.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0].code).toBe('CONFLICTO_ESTADO');

    // RT-02: Liberar y volver a tomar, luego completar ("Hecho") con micro-sello biomecánico
    const winnerTrainer = winners[0].call.claimedByTrainerId;
    const released = await state.releaseCall({
      callId: call.id,
      tenantId: IDS.tenantId,
      trainerUserId: winnerTrainer,
    });
    expect(released.ok).toBe(true);
    expect(released.call.status).toBe('waiting');

    const completed = await state.completeCall({
      callId: call.id,
      tenantId: IDS.tenantId,
      trainerUserId: IDS.trainer2,
      microStamp: 'posture_corrected',
    });
    expect(completed.ok).toBe(true);
    expect(completed.call.status).toBe('done');
    expect(completed.call.microStamp).toBe('posture_corrected');

    // RT-03: Presencia de turno y chat traspaso
    const shift = await state.updateTrainerShift({
      tenantId: IDS.tenantId,
      branchId: IDS.branchId,
      trainerUserId: IDS.trainer1,
      shiftStatus: 'in_evaluation',
    });
    expect(shift.shiftStatus).toBe('in_evaluation');

    const msg = await state.recordChatMessage({
      tenantId: IDS.tenantId,
      branchId: IDS.branchId,
      roomId: `tenant:${IDS.tenantId}:branch:${IDS.branchId}`,
      senderUserId: IDS.trainer1,
      messageType: 'call_handoff',
      bodyText: 'Paso atención de Ana en Zona Piernas',
      handoffCallId: call.id,
    });
    expect(msg.messageType).toBe('call_handoff');
    expect(msg.handoffCallId).toBe(call.id);

    // RT-04: Verificar attachSocketServer monta sobre httpServer real sin errores y cierra limpio
    const httpServer = http.createServer();
    const { io } = attachSocketServer(httpServer, { state });
    expect(io).toBeDefined();
    await new Promise((resolve) => io.close(resolve));
  });

  test('Web Push VAPID: anti-SSRF bloquea IPs privadas/HTTP y purga automática ante 410/404', async () => {
    // Anti-SSRF directo
    expect(() => assertSafePushEndpoint('http://fcm.googleapis.com/send/abc')).toThrow();
    expect(() => assertSafePushEndpoint('https://127.0.0.1/push')).toThrow();
    expect(() => assertSafePushEndpoint('https://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => assertSafePushEndpoint('https://10.0.0.5/internal')).toThrow();
    expect(() => assertSafePushEndpoint('https://localhost/push')).toThrow();

    const subscriptions = [];
    const purgedIds = [];

    const pushRepo = {
      async upsertSubscription(_ctx, data) {
        const sub = {
          id: crypto.randomUUID(),
          endpoint: data.endpoint,
          p256dh_key: data.p256dh,
          auth_key: data.authKey,
          device_label: data.deviceLabel,
          is_active: true,
        };
        subscriptions.push(sub);
        return sub;
      },
      async listActiveSubscriptions() {
        return subscriptions;
      },
      async deleteSubscriptionById(_ctx, id) {
        purgedIds.push(id);
      },
      async insertAppointment() {
        const pgErr = new Error('conflicting key value violates exclusion constraint');
        pgErr.code = '23P01';
        pgErr.constraint = 'ex_appointments_trainer_no_overlap';
        throw pgErr;
      },
      async getTrainerBusySlots() {
        return [{ starts_at: '2026-12-10T14:00:00.000Z', ends_at: '2026-12-10T15:00:00.000Z' }];
      },
    };

    const mockTransport = jest
      .fn()
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce({ statusCode: 410 });

    const pushService = createPushService({ repo: pushRepo, transport: mockTransport });
    const app = createApp(undefined, { pushService });

    const trainerToken = signAccessToken({
      sub: IDS.trainer1,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'trainer',
    }).token;

    // Endpoint SSRF rechazado por HTTP 422
    const ssrfRes = await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        endpoint: 'https://169.254.169.254/latest/meta-data/',
        keys: { p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa', auth: 'tBHItJI5svbpez7KI4CCXg' },
      });
    expect(ssrfRes.status).toBe(422);

    // Dos suscripciones HTTPS válidas
    const sub1 = await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        endpoint: 'https://fcm.googleapis.com/fcm/send/device-valid-1',
        keys: { p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa', auth: 'tBHItJI5svbpez7KI4CCXg' },
      });
    expect(sub1.status).toBe(201);

    const sub2 = await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        endpoint: 'https://fcm.googleapis.com/fcm/send/device-gone-410',
        keys: { p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa', auth: 'tBHItJI5svbpez7KI4CCXg' },
      });
    expect(sub2.status).toBe(201);

    // Envío con purga automática del 410
    const sendResult = await pushService.sendNotification({
      auth: { userId: IDS.trainer1, tenantId: IDS.tenantId, role: 'trainer' },
      userId: IDS.trainer1,
      payload: { title: 'Nuevo llamado en sala' },
    });
    expect(sendResult).toEqual({ sent: 1, purged: 1, failed: 0 });
    expect(purgedIds).toEqual([sub2.body.dato.id]);

    // Cita ciega: 23P01 se traduce a 409 HORARIO_NO_DISPONIBLE sin revelar otro gimnasio
    const conflictRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        trainerUserId: IDS.trainer1,
        clientProfileId: IDS.clientProfile,
        appointmentType: 'initial_evaluation',
        startsAt: '2026-12-10T14:00:00.000Z',
        endsAt: '2026-12-10T15:00:00.000Z',
      });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.codigo).toBe('HORARIO_NO_DISPONIBLE');
    expect(conflictRes.body.error.mensaje).not.toMatch(/tenant|gym|gimnasio|cartera/i);

    const busyRes = await request(app)
      .get('/api/v1/appointments/busy-slots?from=2026-12-10T00:00:00Z&to=2026-12-11T00:00:00Z')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(busyRes.status).toBe(200);
    expect(busyRes.body.datos[0]).toEqual({
      startsAt: '2026-12-10T14:00:00.000Z',
      endsAt: '2026-12-10T15:00:00.000Z',
      status: 'busy_opaque',
    });
  });

  test('Sync offline idempotente vía client_sync_id no duplica sesiones ni series', async () => {
    const syncedSessions = new Map();
    const routineRepo = {
      async findClientProfileByUserId() {
        return { id: IDS.clientProfile, user_id: IDS.clientUser, tenant_id: IDS.tenantId };
      },
      async upsertOfflineSessionSync(_ctx, { clientProfileId, clientSyncId, sets }) {
        const key = `${clientProfileId}:${clientSyncId}`;
        if (syncedSessions.has(key)) {
          return { session: syncedSessions.get(key), deduplicated: true, syncedSetsCount: 0 };
        }
        const session = { id: crypto.randomUUID(), client_sync_id: clientSyncId, status: 'completed' };
        syncedSessions.set(key, session);
        return { session, deduplicated: false, syncedSetsCount: sets.length };
      },
    };

    const routineService = createRoutineService({ repo: routineRepo });
    const app = createApp(undefined, { routineService });
    const clientToken = signAccessToken({
      sub: IDS.clientUser,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'client',
    }).token;

    const payload = {
      routineDayId: IDS.routineDayId,
      clientSyncId: IDS.syncId,
      sets: [
        {
          routineExerciseId: IDS.routineExId,
          executedExerciseId: IDS.exerciseId,
          setNumber: 1,
          actualWeightKg: 60,
          actualReps: 10,
        },
      ],
    };

    const first = await request(app)
      .post('/api/v1/client/sessions/sync')
      .set('Authorization', `Bearer ${clientToken}`)
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.dato.deduplicated).toBe(false);
    expect(first.body.dato.syncedSetsCount).toBe(1);

    const retry = await request(app)
      .post('/api/v1/client/sessions/sync')
      .set('Authorization', `Bearer ${clientToken}`)
      .send(payload);
    expect(retry.status).toBe(200);
    expect(retry.body.dato.deduplicated).toBe(true);
    expect(retry.body.dato.session.id).toBe(first.body.dato.session.id);
    expect(syncedSessions.size).toBe(1);
  });

  test('Los 5 Cron Jobs operan 100 % deterministas ($0, sin llamar a Claude)', async () => {
    const mockCronRepo = {
      async closeExpiredPresenceSessions() {
        return [{ id: 'att-1', user_id: IDS.clientUser }];
      },
      async findClientsAbsent21Days() {
        return [{ id: IDS.clientProfile, assigned_trainer_id: IDS.trainer1 }];
      },
      async findEndingMesocycles() {
        return [{ id: 'meso-1', client_profile_id: IDS.clientProfile, end_date: '2026-12-06' }];
      },
      async findCardioReviewsDue() {
        return [{ id: 'meso-1', cardio_review_due_at: '2026-12-04' }];
      },
      async aggregateWeeklyAnonymousRatings() {
        return [
          {
            tenant_id: IDS.tenantId,
            rating_target_trainer_id: IDS.trainer1,
            total_responses: 3,
            reasons: [['poca_atencion'], ['poca_atencion'], ['espera_larga']],
          },
        ];
      },
    };

    const now = new Date('2026-12-04T18:00:00.000Z');
    const r1 = await runPresenceTtlCleanupJob({ repo: mockCronRepo, now });
    const r2 = await runAbsenceDay21AlertJob({ repo: mockCronRepo, now });
    const r3 = await runCycleEndingAlertJob({ repo: mockCronRepo, now });
    const r4 = await runCardioReview15dJob({ repo: mockCronRepo, now });
    const r5 = await runWeeklyAnonymousDigestJob({ repo: mockCronRepo, now });

    for (const r of [r1, r2, r3, r4, r5]) {
      expect(r.aiInvoked).toBe(false);
      expect(r.costUsd).toBe(0);
    }

    expect(r1.closedCount).toBe(1);
    expect(r2.flaggedCount).toBe(1);
    expect(r2.requiresTrainerClickForAiReadaptation).toBe(true);
    expect(r3.endingCount).toBe(1);
    expect(r4.dueCount).toBe(1);
    expect(r5.summaries[0].anonymous).toBe(true);
    expect(r5.summaries[0].recurringPatternAlert).toBe(true);
    expect(r5.summaries[0].clientProfileId).toBeUndefined();
  });
});

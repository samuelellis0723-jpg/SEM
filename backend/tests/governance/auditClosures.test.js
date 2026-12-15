const request = require('supertest');

const { createApp } = require('../../src/app');
const { signAccessToken } = require('../../src/middlewares/auth');
const { anonymizeCopilotRoster, createRoutineService } = require('../../src/services/routineService');
const { createPushService } = require('../../src/services/pushService');
const { createProspectingAgent } = require('../../src/services/agents/prospectingAgent');
const models = require('../../src/models');
const { createPgAuthRepository } = require('../../src/services/authService');
const { createPgBiomechanicsRepository } = require('../../src/services/biomechanicsService');
const { createPgChatRepository } = require('../../src/services/chatService');
const { createPgCompanyRepository } = require('../../src/services/companyService');
const { createPgPushAndAppointmentsRepository } = require('../../src/services/pushService');
const { createPgReceptionRepository } = require('../../src/services/receptionService');
const { createPgRoutineRepository } = require('../../src/services/routineService');
const { createPgSuperAdminRepository } = require('../../src/services/superAdminService');
const { createPgTrainerRepository } = require('../../src/services/trainerService');
const { createPgCronRepository } = require('../../src/jobs/cronJobs');

const IDS = {
  tenantId: '11111111-1111-4111-8111-111111111111',
  branchId: '22222222-2222-4222-8222-222222222222',
  trainerId: '33333333-3333-4333-8333-333333333333',
  superAdminId: '44444444-4444-4444-8444-444444444444',
  client1: '55555555-5555-4555-8555-555555555555',
  client2: '66666666-6666-4666-8666-666666666666',
};

describe('Cierre de auditoría SEM — Seguridad, Push, Agente #10 y Arquitectura models/', () => {
  test('Copiloto IA anonimiza u.full_name / nombre en clientRoster (cliente_N + clientProfileId) sin enviar PII a Claude', async () => {
    const rawRoster = [
      {
        clientProfileId: IDS.client1,
        nombre: 'María Fernanda Pérez',
        full_name: 'María Fernanda Pérez',
        email: 'maria@privado.cr',
        primaryGoal: 'Hipertrofia segura',
        medicalFlags: { rodilla: 'tendinopatia' },
        blockedPatterns: ['knee_dominant'],
      },
      {
        clientProfileId: IDS.client2,
        nombre: 'Carlos Jiménez Mora',
        primaryGoal: 'Fuerza base',
      },
    ];

    const anonymized = anonymizeCopilotRoster(rawRoster, IDS.client1);
    expect(anonymized).toHaveLength(2);
    expect(anonymized[0]).toMatchObject({
      clientAlias: 'cliente_1',
      clientProfileId: IDS.client1,
      isActiveClient: true,
      primaryGoal: 'Hipertrofia segura',
    });
    expect(anonymized[1]).toMatchObject({
      clientAlias: 'cliente_2',
      clientProfileId: IDS.client2,
      isActiveClient: false,
    });
    expect(JSON.stringify(anonymized)).not.toContain('María Fernanda');
    expect(JSON.stringify(anonymized)).not.toContain('Carlos Jiménez');
    expect(JSON.stringify(anonymized)).not.toContain('maria@privado.cr');

    const capturedPayloads = [];
    const mockAiProvider = {
      copilotChatOnDemand: jest.fn(async (input) => {
        capturedPayloads.push(input);
        return {
          status: 'ai_proposal',
          approval_status: 'ai_proposal',
          mode: 'quick_feedback',
          reply: 'Ajuste preparado para el cliente activo.',
          proposedExercises: [],
          actions: [],
          telemetry: { provider: 'mock', model: 'claude-haiku-4-5', inputTokens: 120, outputTokens: 80, latencyMs: 5 },
        };
      }),
    };

    const routineRepo = {
      getTenantAiDailyLimit: jest.fn(async () => 50),
      countTodayAiRequests: jest.fn(async () => 0),
      getCopilotClientContext: jest.fn(async () => ({
        profile: { primary_goal: 'Hipertrofia segura', medical_flags_json: {}, blocked_patterns_json: [], onboarding_state: 'active' },
        anthropometry: [],
        inbody: [],
        physicalTests: [],
        trainerNotes: [],
      })),
      listCopilotRoster: jest.fn(async () => rawRoster),
      logAiUsage: jest.fn(async () => ({})),
    };

    const routineService = createRoutineService({ repo: routineRepo, aiProvider: mockAiProvider });
    const res = await routineService.copilotChat({
      auth: { userId: IDS.trainerId, tenantId: IDS.tenantId, role: 'trainer' },
      payload: {
        message: 'Revisa el volumen del cliente activo',
        clientProfileId: IDS.client1,
        previousExercises: [],
      },
    });

    expect(res.reply).toContain('Ajuste preparado');
    expect(capturedPayloads).toHaveLength(1);
    const sent = capturedPayloads[0];
    expect(sent.activeClientProfileId).toBe(IDS.client1);
    expect(sent.clientRoster[0].clientAlias).toBe('cliente_1');
    expect(sent.clientRoster[0].isActiveClient).toBe(true);
    expect(JSON.stringify(sent)).not.toContain('María Fernanda');
    expect(JSON.stringify(sent)).not.toContain('Carlos Jiménez');
  });

  test('POST /api/v1/super-admin/research/upload valida body con Zod y filtra extensiones/MIME en multer', async () => {
    const uploadMock = jest.fn(async (payload) => ({
      id: '77777777-7777-4777-8777-777777777777',
      title: payload.title || 'Estudio',
      pathologyTags: payload.pathologyTags,
      muscleGroups: payload.muscleGroups,
      fileName: payload.file?.originalname || null,
    }));

    const app = createApp(undefined, {
      extendedOpsService: { uploadSuperAdminResearchSource: uploadMock },
    });

    const superToken = signAccessToken({
      sub: IDS.superAdminId,
      role: 'platform_super_admin',
      isSuperAdmin: true,
    }).token;

    // 1. URL inválida -> 422 por Zod
    const badUrl = await request(app)
      .post('/api/v1/super-admin/research/upload')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ url: 'ftp://malicioso.local/file.pdf', title: 'Test' });
    expect(badUrl.status).toBe(422);
    expect(uploadMock).not.toHaveBeenCalled();

    // 2. Sin archivo, URL ni rawText -> 422
    const emptyBody = await request(app)
      .post('/api/v1/super-admin/research/upload')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ title: 'Solo título' });
    expect(emptyBody.status).toBe(422);

    // 3. Archivo con extensión prohibida (.exe) -> 422 por multer fileFilter
    const badFile = await request(app)
      .post('/api/v1/super-admin/research/upload')
      .set('Authorization', `Bearer ${superToken}`)
      .attach('file', Buffer.from('MZ...'), { filename: 'payload.exe', contentType: 'application/x-msdownload' });
    expect(badFile.status).toBe(422);
    expect(uploadMock).not.toHaveBeenCalled();

    // 4. Texto + tags separados por coma válidos -> 201
    const okText = await request(app)
      .post('/api/v1/super-admin/research/upload')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        title: 'Protocolo tendinopatía rotuliana',
        rawText: 'Carga isométrica progresiva de 5x45s al 70% MVIC reduce el dolor.',
        pathologyTags: 'rodilla, tendinopatia',
        muscleGroups: ['cuadriceps', 'gluteo'],
      });
    expect(okText.status).toBe(201);
    expect(uploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Protocolo tendinopatía rotuliana',
        pathologyTags: ['rodilla', 'tendinopatia'],
        muscleGroups: ['cuadriceps', 'gluteo'],
      })
    );

    // 5. Archivo Markdown válido -> 201
    const okMd = await request(app)
      .post('/api/v1/super-admin/research/upload')
      .set('Authorization', `Bearer ${superToken}`)
      .field('title', 'Guía Escápula')
      .field('pathologyTags', 'hombro,pinzamiento')
      .attach('file', Buffer.from('# Guía Escápula\nEvidencia clínica'), {
        filename: 'guia-escapula.md',
        contentType: 'text/markdown',
      });
    expect(okMd.status).toBe(201);
    expect(okMd.body.dato.fileName).toBe('guia-escapula.md');
  });

  test('Push endpoints alineados: GET /notifications/vapid-public-key, POST /notifications/push-subscriptions y alias POST /push/subscribe', async () => {
    const saved = [];
    const pushService = createPushService({
      config: {
        VAPID_PUBLIC_KEY: 'BEl62iUYgUivxIkv69yViEuiBIa-VAPID-PUBLIC-TEST',
        VAPID_PRIVATE_KEY: 'vapid-private-test-key',
      },
      repo: {
        async upsertSubscription(_ctx, data) {
          const row = { id: `sub-${saved.length + 1}`, ...data, is_active: true };
          saved.push(row);
          return row;
        },
      },
    });
    const app = createApp(undefined, { pushService });
    const trainerToken = signAccessToken({
      sub: IDS.trainerId,
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'trainer',
    }).token;

    const vapidRes = await request(app)
      .get('/api/v1/notifications/vapid-public-key')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(vapidRes.status).toBe(200);
    expect(vapidRes.body.dato).toEqual({
      publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-VAPID-PUBLIC-TEST',
      configured: true,
    });

    const subPayload = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/sem-device-1',
      keys: { p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa', auth: 'tBHItJI5svbpez7KI4CCXg' },
      deviceLabel: 'SEM PWA',
    };

    const newRouteRes = await request(app)
      .post('/api/v1/notifications/push-subscriptions')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send(subPayload);
    expect(newRouteRes.status).toBe(201);

    const legacyAliasRes = await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send(subPayload);
    expect(legacyAliasRes.status).toBe(201);
    expect(saved).toHaveLength(2);
  });

  test('Agente #10 (prospectingAgent) registra consumo en telemetría ai_usage_logs sin romper tests', async () => {
    const logged = [];
    const agent = createProspectingAgent({
      config: { IS_TEST: true, MOCK_AI_MODE: true, ANTHROPIC_MODEL_HAIKU: 'claude-haiku-4-5' },
      usageLogger: async (entry) => {
        logged.push(entry);
      },
    });

    const result = await agent.discoverProspects({
      auth: { userId: IDS.superAdminId, tenantId: IDS.tenantId, role: 'platform_super_admin', isSuperAdmin: true },
      city: 'Heredia',
      count: 2,
    });

    expect(result.agent).toBe('prospecting_agent');
    expect(result.items).toHaveLength(2);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({
      feature: 'prospecting_agent',
      provider: 'mock',
      model: 'claude-haiku-4-5',
      status: 'success',
    });
  });

  test('Capa backend/src/models/ centraliza todos los createPg*Repository y conserva re-exports exactos en services/', () => {
    expect(models.createPgAuthRepository).toBe(createPgAuthRepository);
    expect(models.createPgBiomechanicsRepository).toBe(createPgBiomechanicsRepository);
    expect(models.createPgChatRepository).toBe(createPgChatRepository);
    expect(models.createPgCompanyRepository).toBe(createPgCompanyRepository);
    expect(models.createPgPushAndAppointmentsRepository).toBe(createPgPushAndAppointmentsRepository);
    expect(models.createPgReceptionRepository).toBe(createPgReceptionRepository);
    expect(models.createPgRoutineRepository).toBe(createPgRoutineRepository);
    expect(models.createPgSuperAdminRepository).toBe(createPgSuperAdminRepository);
    expect(models.createPgTrainerRepository).toBe(createPgTrainerRepository);
    expect(models.createPgCronRepository).toBe(createPgCronRepository);
  });
});

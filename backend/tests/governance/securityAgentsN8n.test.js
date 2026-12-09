const fs = require('fs');
const path = require('path');
const request = require('supertest');
const bcrypt = require('bcryptjs');

const { createApp } = require('../../src/app');
const {
  signAccessToken,
  clearRevokedKioskJtis,
  setSessionVerifier,
} = require('../../src/middlewares/auth');
const { createAuthService } = require('../../src/services/authService');
const { createEmailService } = require('../../src/services/emailService');
const { createExchangeRateService } = require('../../src/services/exchangeRateService');
const { AGENT_CATALOG } = require('../../src/services/agents');

describe('Seguridad avanzada, Ley N.° 8968, Agentes IA 7-9, BCCR y n8n fail-closed', () => {
  afterEach(() => {
    clearRevokedKioskJtis();
    setSessionVerifier(null);
  });

  test('logout invalida inmediatamente el access token JWT (anti-replay)', async () => {
    const emailService = createEmailService({ config: { MOCK_EMAIL_MODE: true } });
    const fakeRepo = {
      findUserById: jest.fn(async (id) => ({
        id,
        email: 'cli@sem.fit',
        full_name: 'Cliente Test',
        is_active: true,
        is_platform_super_admin: false,
      })),
      listUserWorkspaces: jest.fn(async () => []),
      findRefreshTokenByHash: jest.fn(async () => null),
      revokeRefreshFamily: jest.fn(async () => {}),
      revokeAllUserRefreshTokens: jest.fn(async () => {}),
      insertRevokedToken: jest.fn(async () => {}),
      bumpUserTokenVersion: jest.fn(async () => {}),
    };
    const authService = createAuthService({ repo: fakeRepo, emailService });
    const app = createApp(undefined, { authService });

    const { token } = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'cli@sem.fit',
      role: 'client',
      activeTenantId: '22222222-2222-4222-8222-222222222222',
      scope: 'user',
    });

    const beforeLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(logoutRes.status).toBe(204);
    expect(fakeRepo.insertRevokedToken).toHaveBeenCalledTimes(1);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  test('authenticate re-verifica estado/rol en vivo vía sessionVerifier y bloquea usuario suspendido', async () => {
    const app = createApp();
    const { token } = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'suspended@sem.fit',
      role: 'company_admin',
      activeTenantId: '22222222-2222-4222-8222-222222222222',
      scope: 'user',
    });

    setSessionVerifier(async () => {
      const err = new Error('USER_INACTIVE');
      err.code = 'USER_INACTIVE';
      throw err;
    });

    const res = await request(app)
      .get('/api/v1/company/members')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  test('recuperación de contraseña responde neutro y consume token válido', async () => {
    const emailService = createEmailService({ config: { MOCK_EMAIL_MODE: true } });
    const resetStore = new Map();
    const fakeRepo = {
      findUserByEmail: jest.fn(async (email) =>
        email === 'ana@sem.fit'
          ? { id: '11111111-1111-4111-8111-111111111111', email: 'ana@sem.fit', full_name: 'Ana', is_active: true }
          : null
      ),
      insertPasswordResetToken: jest.fn(async ({ userId, tokenHash }) => {
        resetStore.set(tokenHash, userId);
        return { id: 'pr-1', user_id: userId };
      }),
      consumePasswordResetToken: jest.fn(async ({ tokenHash }) => {
        if (!resetStore.has(tokenHash)) return null;
        const userId = resetStore.get(tokenHash);
        resetStore.delete(tokenHash);
        return { userId };
      }),
    };
    const authService = createAuthService({ repo: fakeRepo, emailService });
    const app = createApp(undefined, { authService });

    const unknownRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'noexiste@sem.fit' });
    expect(unknownRes.status).toBe(200);
    expect(emailService.getMockOutbox()).toHaveLength(0);

    const knownRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ana@sem.fit' });
    expect(knownRes.status).toBe(200);
    expect(emailService.getMockOutbox()).toHaveLength(1);
    const mail = emailService.getMockOutbox()[0];
    const tokenMatch = mail.text.match(/\/restablecer-contrasena\/([^\s]+)/);
    expect(tokenMatch).toBeTruthy();

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: tokenMatch[1], newPassword: 'NuevaPassword#2026' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.dato.reset).toBe(true);
  });

  test('Ley N.° 8968: baja de cuenta exige contraseña correcta, anonimiza, envía correo y revoca JWT', async () => {
    const emailService = createEmailService({ config: { MOCK_EMAIL_MODE: true } });
    const passwordHash = await bcrypt.hash('MiClave#2026', 6);
    const fakeRepo = {
      findUserById: jest.fn(async (id) => ({
        id,
        email: 'socio@sem.fit',
        full_name: 'Socio Ley 8968',
        password_hash: passwordHash,
        is_active: true,
        preferred_locale: 'es',
      })),
      anonymizeAndDeleteAccount: jest.fn(async ({ legalRetentionNote }) => ({
        id: 'del-req-1',
        status: 'completed',
        legal_retention_note: legalRetentionNote,
      })),
      insertRevokedToken: jest.fn(async () => {}),
    };
    const authService = createAuthService({ repo: fakeRepo, emailService });
    const app = createApp(undefined, { authService });

    const { token } = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'socio@sem.fit',
      role: 'client',
      activeTenantId: '22222222-2222-4222-8222-222222222222',
      scope: 'user',
    });

    const badPass = await request(app)
      .post('/api/v1/auth/account/delete')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'incorrecta' });
    expect(badPass.status).toBe(401);

    const okDel = await request(app)
      .post('/api/v1/auth/account/delete')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'MiClave#2026', reason: 'Cierre voluntario' });
    expect(okDel.status).toBe(200);
    expect(okDel.body.dato.deleted).toBe(true);
    expect(okDel.body.dato.legalRetentionNote).toMatch(/8968/);
    expect(emailService.getMockOutbox()).toHaveLength(1);
  });

  test('catálogo expone 9 agentes IA y Agentes 7, 8 (RAG con citas) y 9 validan roles correctamente', async () => {
    expect(AGENT_CATALOG.length).toBeGreaterThanOrEqual(9);
    const app = createApp(undefined, {
      routineService: { assertAiDailyQuota: jest.fn(async () => {}) },
    });

    const trainerToken = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      role: 'trainer',
      activeTenantId: '22222222-2222-4222-8222-222222222222',
    }).token;

    const adminToken = signAccessToken({
      sub: '33333333-3333-4333-8333-333333333333',
      role: 'company_admin',
      activeTenantId: '22222222-2222-4222-8222-222222222222',
    }).token;

    const superToken = signAccessToken({
      sub: '44444444-4444-4444-8444-444444444444',
      role: 'platform_super_admin',
      isSuperAdmin: true,
    }).token;

    // Agente 8: RAG Biomecánico responde con fuentes citadas y advisoryOnly=true
    const ragRes = await request(app)
      .post('/api/v1/ai/rag/biomechanics')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ question: '¿Cómo afectan las palancas y el fémur largo a la sentadilla?' });
    expect(ragRes.status).toBe(200);
    expect(ragRes.body.dato.advisoryOnly).toBe(true);
    expect(ragRes.body.dato.sources.length).toBeGreaterThan(0);

    // Agente 9: Retención bloquea a trainer (403) y permite a company_admin (200)
    const forbiddenRet = await request(app)
      .post('/api/v1/ai/analytics/retention-brief')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ totalClients: 50, active7d: 35, absent21dPlus: 5 });
    expect(forbiddenRet.status).toBe(403);

    const okRet = await request(app)
      .post('/api/v1/ai/analytics/retention-brief')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalClients: 50, active7d: 35, absent21dPlus: 5, graceMembers: 3, openMachineReports: 1 });
    expect(okRet.status).toBe(200);
    expect(okRet.body.dato.recommendations).toHaveLength(3);

    // Agente 7: Investigador Científico genera Markdown + JSON (solo Super-Admin)
    const okResearch = await request(app)
      .post('/api/v1/ai/research/ingest')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ topic: 'shoulder stability resistance training', persist: false });
    expect(okResearch.status).toBe(200);
    expect(okResearch.body.dato.format).toBe('markdown_and_json');
    expect(okResearch.body.dato.documents[0].summaryMarkdown).toContain('---');
  });

  test('API externa BCCR responde tipo de cambio live mockeado y fallback seguro ante fallo', async () => {
    const liveService = createExchangeRateService({
      config: { IS_TEST: true },
      fetchFn: async () => ({
        compra: { valor: 508.2, fecha: '2026-12-09' },
        venta: { valor: 516.4, fecha: '2026-12-09' },
      }),
    });
    const appLive = createApp(undefined, { exchangeRateService: liveService });
    const resLive = await request(appLive).get('/api/v1/public/exchange-rate');
    expect(resLive.status).toBe(200);
    expect(resLive.body.dato.live).toBe(true);
    expect(resLive.body.dato.sell).toBe(516.4);

    const failingService = createExchangeRateService({
      config: { IS_TEST: true },
      fetchFn: async () => {
        throw new Error('network_down');
      },
    });
    const fallback = await failingService.getUsdToCrcRate();
    expect(fallback.live).toBe(false);
    expect(fallback.quote).toBe('CRC');
  });

  test('rutas n8n fallan cerradas (503 sin secreto, 401 llave mala, 200 llave válida) y existen 3 JSON válidos', async () => {
    // 1. Fail-closed sin N8N_SERVICE_API_KEY
    const appNoSecret = createApp({ IS_TEST: true, N8N_SERVICE_API_KEY: '', FRONTEND_ORIGINS: ['http://localhost:5173'] });
    const noSecretRes = await request(appNoSecret).get('/api/v1/integrations/n8n/daily-ops');
    expect(noSecretRes.status).toBe(503);

    // 2. Con secreto configurado: rechaza llave incorrecta (401) y acepta correcta (200)
    const appWithSecret = createApp({
      IS_TEST: true,
      N8N_SERVICE_API_KEY: 'super-secret-n8n-key-32-chars-minimum',
      FRONTEND_ORIGINS: ['http://localhost:5173'],
    });
    const badKeyRes = await request(appWithSecret)
      .get('/api/v1/integrations/n8n/daily-ops')
      .set('X-Service-Key', 'wrong-key');
    expect(badKeyRes.status).toBe(401);

    const goodKeyRes = await request(appWithSecret)
      .get('/api/v1/integrations/n8n/daily-ops')
      .set('X-Service-Key', 'super-secret-n8n-key-32-chars-minimum');
    expect(goodKeyRes.status).toBe(200);

    // 3. Verificar los 3 workflows exportados en n8n/*.json
    const n8nDir = path.resolve(__dirname, '../../../n8n');
    const jsonFiles = fs.readdirSync(n8nDir).filter((f) => f.endsWith('.json'));
    expect(jsonFiles).toHaveLength(3);
    for (const file of jsonFiles) {
      const parsed = JSON.parse(fs.readFileSync(path.join(n8nDir, file), 'utf8'));
      expect(Array.isArray(parsed.nodes)).toBe(true);
      expect(parsed.nodes.length).toBeGreaterThanOrEqual(3);
    }
  });
});

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { createAuthService } = require('../../src/services/authService');
const { createEmailService } = require('../../src/services/emailService');
const qrTokens = require('../../src/utils/qrTokens');
const { ERROR_CODES } = require('../../src/utils/errors');

const IDS = {
  userTrainer: '11111111-1111-4111-8111-111111111111',
  userClient: '22222222-2222-4222-8222-222222222222',
  tenantGym: '33333333-3333-4333-8333-333333333333',
  tenantIndep: '44444444-4444-4444-8444-444444444444',
  tenantOther: '55555555-5555-4555-8555-555555555555',
  branchMain: '66666666-6666-4666-8666-666666666666',
};

function buildInMemoryAuthRepo(passwordHash) {
  const users = new Map([
    [
      IDS.userTrainer,
      {
        id: IDS.userTrainer,
        email: 'coach.mixto@sem.fit',
        password_hash: passwordHash,
        full_name: 'Carlos Coach',
        national_id: '1-1234-5678',
        preferred_locale: 'es',
        is_platform_super_admin: false,
        is_verified_trainer: true,
        is_active: true,
      },
    ],
    [
      IDS.userClient,
      {
        id: IDS.userClient,
        email: 'cliente@sem.fit',
        password_hash: passwordHash,
        full_name: 'Ana Cliente',
        national_id: '1-9999-0001',
        preferred_locale: 'es',
        is_platform_super_admin: false,
        is_verified_trainer: false,
        is_active: false,
      },
    ],
  ]);

  const workspacesByUser = new Map([
    [
      IDS.userTrainer,
      [
        {
          tenant_id: IDS.tenantGym,
          slug: 'sem-flagship',
          tenant_name: 'SEM Flagship',
          tenant_type: 'flagship',
          tenant_status: 'active',
          role: 'trainer',
          default_branch_id: IDS.branchMain,
          active_branch_id: IDS.branchMain,
          currency: 'CRC',
          brand_tokens_json: { bgPaper: '#F5F3ED', accentBrand: '#252520' },
          svg_color_matrix: '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0',
          brand_theme_mode: 'light',
        },
        {
          tenant_id: IDS.tenantIndep,
          slug: 'carlos-coach',
          tenant_name: 'Carlos Coach Studio',
          tenant_type: 'independent',
          tenant_status: 'active',
          role: 'trainer',
          default_branch_id: null,
          active_branch_id: null,
          currency: 'USD',
          brand_tokens_json: { bgPaper: '#161614', accentBrand: '#C8A96E' },
          svg_color_matrix: '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0',
          brand_theme_mode: 'dark',
        },
      ],
    ],
    [IDS.userClient, []],
  ]);

  const refreshTokens = new Map();
  const invites = new Map();

  return {
    users,
    refreshTokens,
    invites,
    async findUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email.toLowerCase() === email.toLowerCase()) return u;
      }
      return null;
    },
    async findUserById(id) {
      return users.get(id) || null;
    },
    async listUserWorkspaces(userId) {
      return workspacesByUser.get(userId) || [];
    },
    async updateLastLogin() {},
    async insertRefreshToken(data) {
      const row = {
        id: crypto.randomUUID(),
        user_id: data.userId,
        active_tenant_id: data.activeTenantId,
        token_hash: data.tokenHash,
        family_id: data.familyId,
        expires_at: data.expiresAt,
        revoked_at: null,
        replaced_by_token_id: null,
      };
      refreshTokens.set(row.token_hash, row);
      return row;
    },
    async findRefreshTokenByHash(hash) {
      return refreshTokens.get(hash) || null;
    },
    async claimRefreshTokenForRotation(tokenId) {
      for (const row of refreshTokens.values()) {
        if (row.id === tokenId) {
          if (row.revoked_at || row.replaced_by_token_id) return false;
          row.revoked_at = new Date().toISOString();
          return true;
        }
      }
      return false;
    },
    async rotateRefreshToken({ oldTokenId, newTokenId }) {
      for (const row of refreshTokens.values()) {
        if (row.id === oldTokenId) {
          row.revoked_at = new Date().toISOString();
          row.replaced_by_token_id = newTokenId;
        }
      }
    },
    async revokeRefreshFamily(familyId) {
      for (const row of refreshTokens.values()) {
        if (row.family_id === familyId && !row.revoked_at) {
          row.revoked_at = new Date().toISOString();
        }
      }
    },
    async revokeAllUserRefreshTokens(userId) {
      for (const row of refreshTokens.values()) {
        if (row.user_id === userId && !row.revoked_at) {
          row.revoked_at = new Date().toISOString();
        }
      }
    },
    async createInviteToken(_ctx, data) {
      const invite = {
        id: crypto.randomUUID(),
        tenant_id: data.tenantId,
        branch_id: data.branchId,
        target_user_id: data.targetUserId,
        target_email: data.targetEmail,
        target_role: data.targetRole,
        token_hash: data.tokenHash,
        expires_at: data.expiresAt,
        consumed_at: null,
        tenant_name: 'SEM Flagship',
        tenant_slug: 'sem-flagship',
      };
      invites.set(data.tokenHash, invite);
      return { invite, tenant: { id: data.tenantId, name: 'SEM Flagship', slug: 'sem-flagship' } };
    },
    async findInviteByHash(hash) {
      return invites.get(hash) || null;
    },
    async consumeInviteAndActivateUser({ inviteId, userId, tenantId, targetRole, branchId, passwordHash, fullName }) {
      let targetInvite = null;
      for (const inv of invites.values()) {
        if (inv.id === inviteId) targetInvite = inv;
      }
      if (!targetInvite || targetInvite.consumed_at) return null;
      targetInvite.consumed_at = new Date().toISOString();

      const user = users.get(userId);
      user.password_hash = passwordHash;
      if (fullName) user.full_name = fullName;
      user.is_active = true;

      const list = workspacesByUser.get(userId) || [];
      if (!list.some((w) => w.tenant_id === tenantId)) {
        list.push({
          tenant_id: tenantId,
          slug: 'sem-flagship',
          tenant_name: 'SEM Flagship',
          tenant_type: 'flagship',
          tenant_status: 'active',
          role: targetRole,
          default_branch_id: branchId,
          active_branch_id: branchId,
          currency: 'CRC',
        });
      }
      workspacesByUser.set(userId, list);
      return user;
    },
    async findBranchForKiosk() {
      return null;
    },
  };
}

describe('Fase 3 — Auth JWT, Refresh rotativo, Entrenador Mixto y QR Acceso PWA', () => {
  let app;
  let emailService;
  let repo;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('SemPass123!', 4);
    repo = buildInMemoryAuthRepo(passwordHash);
    emailService = createEmailService({
      config: { MOCK_EMAIL_MODE: true, RESEND_FROM_EMAIL: 'no-reply@sem.fit' },
    });
    const authService = createAuthService({
      repo,
      emailService,
      bcryptRounds: 4,
    });
    app = createApp(undefined, { authService });
  });

  test('POST /api/v1/auth/login emite Access JWT + cookie HttpOnly/SameSite=Lax + workspaces de Entrenador Mixto', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });

    expect(res.status).toBe(200);
    expect(res.body.dato.accessToken).toEqual(expect.any(String));
    expect(res.body.dato.expiresIn).toBe(900);
    expect(res.body.dato.requiresWorkspaceSelection).toBe(true);
    expect(res.body.dato.workspaces).toHaveLength(2);
    expect(res.body.dato.activeWorkspace.tenantId).toBe(IDS.tenantGym);

    const setCookie = res.headers['set-cookie'] || [];
    const refreshCookie = setCookie.find((c) => c.startsWith('sem_refresh='));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('SameSite=Lax');
  });

  test('POST /api/v1/auth/refresh rota por family_id y revoca la familia completa ante reutilización', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });

    const initialCookies = loginRes.headers['set-cookie'];

    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookies)
      .send({});

    expect(refresh1.status).toBe(200);
    expect(refresh1.body.dato.accessToken).toEqual(expect.any(String));
    expect(refresh1.body.dato.familyId).toEqual(expect.any(String));
    const rotatedCookies = refresh1.headers['set-cookie'];

    // Simula que la rotación ocurrió hace más que la ventana de gracia (robo/reuso real).
    for (const row of repo.refreshTokens.values()) {
      if (row.replaced_by_token_id) {
        row.revoked_at = new Date(Date.now() - 60 * 1000).toISOString();
      }
    }

    // Reutilizar el refresh token anterior dispara revocación de toda la familia.
    const reuseAttempt = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookies)
      .send({});
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.error.codigo).toBe(ERROR_CODES.NO_AUTENTICADO);

    // El token rotado de la misma familia ahora también queda revocado.
    const afterFamilyRevoke = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', rotatedCookies)
      .send({});
    expect(afterFamilyRevoke.status).toBe(401);
  });

  test('POST /api/v1/auth/refresh concurrente: una sola gana y la familia NO se revoca', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });
    const initialCookies = loginRes.headers['set-cookie'];

    const [a, b] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').set('Cookie', initialCookies).send({}),
      request(app).post('/api/v1/auth/refresh').set('Cookie', initialCookies).send({}),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 401]);

    // El token rotado por la solicitud ganadora sigue siendo válido (familia intacta).
    const winner = a.status === 200 ? a : b;
    const next = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', winner.headers['set-cookie'])
      .send({});
    expect(next.status).toBe(200);
  });

  test('las respuestas de /api/v1 no son cacheables (Cache-Control no-store, private)', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.dato.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.headers['cache-control']).toBe('no-store, private');

    const sinToken = await request(app).get('/api/v1/exercises');
    expect(sinToken.status).toBe(401);
    expect(sinToken.headers['cache-control']).toBe('no-store, private');
  });

  test('POST /api/v1/auth/switch-workspace soporta Entrenador Mixto y bloquea 403 en tenant ajeno', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });

    const token = loginRes.body.dato.accessToken;

    const switchOk = await request(app)
      .post('/api/v1/auth/switch-workspace')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: IDS.tenantIndep });

    expect(switchOk.status).toBe(200);
    expect(switchOk.body.dato.activeWorkspace.tenantId).toBe(IDS.tenantIndep);
    expect(switchOk.body.dato.activeWorkspace.tenantType).toBe('independent');
    expect(switchOk.body.dato.accessToken).toEqual(expect.any(String));

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${switchOk.body.dato.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.dato.activeWorkspace.tenantId).toBe(IDS.tenantIndep);

    const switchForbidden = await request(app)
      .post('/api/v1/auth/switch-workspace')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: IDS.tenantOther });
    expect(switchForbidden.status).toBe(403);
    expect(switchForbidden.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);
  });

  test('POST /api/v1/auth/invites y /activate/:token (un solo uso, MOCK_EMAIL_MODE y rechazo QR_TYPE_MISMATCH)', async () => {
    emailService.clearMockOutbox();

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });
    const trainerToken = loginRes.body.dato.accessToken;

    const inviteRes = await request(app)
      .post('/api/v1/auth/invites')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        targetUserId: IDS.userClient,
        targetEmail: 'cliente@sem.fit',
        fullName: 'Ana Cliente',
        targetRole: 'client',
        branchId: IDS.branchMain,
      });

    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.dato.token).toMatch(/^sem_pwa_v1\./);
    expect(inviteRes.body.dato.activationUrl).toContain('/activar/sem_pwa_v1.');
    expect(inviteRes.body.dato.whatsappShareText).toContain(inviteRes.body.dato.activationUrl);
    expect(inviteRes.body.dato.emailDispatch.mocked).toBe(true);
    expect(emailService.getMockOutbox()).toHaveLength(1);

    // Enviar un QR de Entrada (sem_entry_v1.*) a /activate debe devolver 422 QR_TYPE_MISMATCH.
    const attendanceQr = qrTokens.generateAttendanceQrToken({
      tenantId: IDS.tenantGym,
      userId: IDS.userClient,
      secret: 'sem-dev-qr-hmac-master-secret-32chars',
    });
    const mismatchRes = await request(app)
      .post(`/api/v1/auth/activate/${attendanceQr.token}`)
      .send({ password: 'MiPasswordSeguro1!' });

    expect(mismatchRes.status).toBe(422);
    expect(mismatchRes.body.error.codigo).toBe('QR_TYPE_MISMATCH');

    // Activación válida con el QR de Acceso PWA.
    const activateRes = await request(app)
      .post(`/api/v1/auth/activate/${inviteRes.body.dato.token}`)
      .send({ password: 'MiPasswordSeguro1!', fullName: 'Ana Cliente Activada' });

    expect(activateRes.status).toBe(200);
    expect(activateRes.body.dato.activated).toBe(true);
    expect(activateRes.body.dato.accessToken).toEqual(expect.any(String));

    // Reutilización del mismo token de un solo uso -> 409 CONFLICTO_ESTADO.
    const reuseRes = await request(app)
      .post(`/api/v1/auth/activate/${inviteRes.body.dato.token}`)
      .send({ password: 'OtraPassword123!' });
    expect(reuseRes.status).toBe(409);
    expect(reuseRes.body.error.codigo).toBe(ERROR_CODES.CONFLICTO_ESTADO);
  });

  test('M-01: Defensa anti-CSRF rechaza Origin ajeno en mutaciones autenticadas solo por cookie (403 ORIGEN_NO_PERMITIDO)', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'SemPass123!' });
    const cookies = loginRes.headers['set-cookie'];

    // Origen ajeno con cookie de sesión -> 403 ORIGEN_NO_PERMITIDO
    const csrfAttempt = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies)
      .set('Origin', 'https://evil-attacker.example')
      .send({});
    expect(csrfAttempt.status).toBe(403);
    expect(csrfAttempt.body.error.codigo).toBe(ERROR_CODES.ORIGEN_NO_PERMITIDO);

    // Origen permitido (FRONTEND_ORIGIN / localhost en dev) -> 200
    const allowedOriginRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies)
      .set('Origin', 'http://localhost:5173')
      .send({});
    expect(allowedOriginRes.status).toBe(200);
  });

  test('M-04: Rate-limit protege /login (15/15m), /refresh (30/15m) y /activate/:token (10/15m)', async () => {
    const passwordHash = await bcrypt.hash('SemPass123!', 4);
    const localRepo = buildInMemoryAuthRepo(passwordHash);
    const localAuthService = createAuthService({
      repo: localRepo,
      emailService,
      bcryptRounds: 4,
    });
    const limitedApp = createApp(undefined, { authService: localAuthService });

    // /auth/login -> 15 permitidos, 16.º devuelve 429
    for (let i = 0; i < 15; i += 1) {
      const res = await request(limitedApp)
        .post('/api/v1/auth/login')
        .send({ email: 'coach.mixto@sem.fit', password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }
    const loginBlocked = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'coach.mixto@sem.fit', password: 'WrongPassword!' });
    expect(loginBlocked.status).toBe(429);

    // /auth/refresh -> 30 permitidos, 31.º devuelve 429
    for (let i = 0; i < 30; i += 1) {
      const res = await request(limitedApp).post('/api/v1/auth/refresh').send({});
      expect(res.status).toBe(401);
    }
    const refreshBlocked = await request(limitedApp).post('/api/v1/auth/refresh').send({});
    expect(refreshBlocked.status).toBe(429);

    // /auth/activate/:token -> 10 permitidos, 11.º devuelve 429
    for (let i = 0; i < 10; i += 1) {
      const res = await request(limitedApp)
        .post('/api/v1/auth/activate/invalid-token-123')
        .send({ password: 'MiPasswordSeguro1!' });
      expect(res.status).toBe(422);
    }
    const activateBlocked = await request(limitedApp)
      .post('/api/v1/auth/activate/invalid-token-123')
      .send({ password: 'MiPasswordSeguro1!' });
    expect(activateBlocked.status).toBe(429);
  });
});

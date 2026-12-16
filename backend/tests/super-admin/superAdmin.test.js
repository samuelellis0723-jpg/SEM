const crypto = require('crypto');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { createSuperAdminService } = require('../../src/services/superAdminService');
const { createEmailService } = require('../../src/services/emailService');
const { signAccessToken } = require('../../src/middlewares/auth');
const brandMath = require('../../src/utils/brandMath');
const { ERROR_CODES } = require('../../src/utils/errors');

const IDS = {
  superAdminUser: 'a1111111-1111-4111-8111-111111111111',
  gymAdminUser: 'a2222222-2222-4222-8222-222222222222',
  existingTrainer: 'a3333333-3333-4333-8333-333333333333',
  tenantId: 'b1111111-1111-4111-8111-111111111111',
  conciergeId: 'c1111111-1111-4111-8111-111111111111',
  animReqId: 'd1111111-1111-4111-8111-111111111111',
};

describe('Fase 3 — Public Theme/Manifest PWA y Consola Super-Admin ("Nosotros")', () => {
  let app;
  let superAdminToken;
  let gymAdminToken;
  let tenantStore;
  let conciergeStore;
  let animStore;

  beforeEach(() => {
    tenantStore = new Map([
      [
        IDS.tenantId,
        {
          id: IDS.tenantId,
          owner_user_id: IDS.existingTrainer,
          slug: 'atelier-fit',
          name: 'Atelier Fit',
          tenant_type: 'independent',
          status: 'brand_configuring',
          currency: 'CRC',
          grace_days: 3,
          client_quota: 50,
          branch_quota: 1,
          logo_storage_path: 'https://cdn.sem.fit/logos/atelier.png',
          brand_tokens_json: {
            bgPaper: '#F5F3ED',
            accentBrand: '#2C4A3E',
            ...brandMath.SEMANTIC_COLORS,
          },
          svg_color_matrix: '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0',
          wcag_contrast_ratio: 8.2,
          brand_theme_mode: 'light',
          brand_locked: true,
          ai_total_requests: 12,
          ai_input_tokens: 4500,
          ai_output_tokens: 1800,
          ai_estimated_cost_usd: 0.042,
        },
      ],
    ]);

    conciergeStore = new Map([
      [
        IDS.conciergeId,
        {
          id: IDS.conciergeId,
          request_type: 'independent_trainer',
          contact_name: 'Sofía Coach',
          contact_email: 'sofia.coach@sem.fit',
          contact_phone: '+506 8888-1111',
          organization_name: 'Sofía Studio',
          estimated_branches: 1,
          estimated_clients: 35,
          status: 'pending',
          notes: null,
        },
      ],
    ]);

    animStore = new Map([
      [
        IDS.animReqId,
        {
          id: IDS.animReqId,
          tenant_id: IDS.tenantId,
          private_exercise_id: crypto.randomUUID(),
          requested_by_user_id: IDS.existingTrainer,
          requested_by_role: 'trainer',
          status: 'pending',
          name_es: 'Press Landmine Unilateral',
          name_en: 'Single Arm Landmine Press',
          primary_muscle_group: 'shoulders',
          movement_pattern: 'push_vertical',
          equipment_type: 'barbell',
        },
      ],
    ]);

    const repo = {
      async insertConciergeRequest(data) {
        const row = { id: crypto.randomUUID(), status: 'pending', ...data };
        conciergeStore.set(row.id, row);
        return row;
      },
      async findTenantBySlug(slug) {
        for (const t of tenantStore.values()) {
          if (t.slug === slug) return t;
        }
        return null;
      },
      async listConciergeRequests() {
        return Array.from(conciergeStore.values());
      },
      async findConciergeById(_ctx, id) {
        return conciergeStore.get(id) || null;
      },
      async findUserByEmail(_ctx, email) {
        if (email === 'sofia.coach@sem.fit') {
          return { id: IDS.existingTrainer, email, full_name: 'Sofía Coach', is_verified_trainer: true };
        }
        return null;
      },
      async updateConciergeStatus(_ctx, { id, status, notes }) {
        const item = conciergeStore.get(id);
        if (!item) return null;
        item.status = status;
        if (notes !== undefined) item.notes = notes;
        return item;
      },
      async findTenantById(_ctx, id) {
        return tenantStore.get(id) || null;
      },
      async updateTenantBrand(_ctx, data) {
        const t = tenantStore.get(data.tenantId);
        if (!t) return null;
        t.brand_tokens_json = data.brandTokensJson;
        t.svg_color_matrix = data.svgColorMatrix;
        t.wcag_contrast_ratio = data.wcagContrastRatio;
        t.brand_theme_mode = data.brandThemeMode;
        t.brand_locked = true;
        return t;
      },
      async approveTenantAndCreateInvite(_ctx, { tenantId }) {
        const t = tenantStore.get(tenantId);
        if (!t) return null;
        t.status = 'active';
        return {
          tenant: t,
          ownerUser: { id: IDS.existingTrainer, email: 'sofia.coach@sem.fit', full_name: 'Sofía Coach' },
          mergedIntoExistingAccount: true,
        };
      },
      async updateTenantStatus(_ctx, { tenantId, status }) {
        const t = tenantStore.get(tenantId);
        if (!t) return null;
        t.status = status;
        return t;
      },
      async listTenantsWithAiUsage() {
        return Array.from(tenantStore.values());
      },
      async listAnimationRequests() {
        return Array.from(animStore.values());
      },
      async publishAnimationRequest(_ctx, { id, adminUserId, payload }) {
        const item = animStore.get(id);
        if (!item) return null;
        item.status = 'published';
        item.reviewed_by_admin_id = adminUserId;
        const globalExercise = {
          id: crypto.randomUUID(),
          scope: 'global',
          name_es: payload.nameEs || item.name_es,
          name_en: payload.nameEn || item.name_en,
        };
        return { request: item, globalExercise };
      },
      async rejectAnimationRequest(_ctx, { id, adminUserId, reason }) {
        const item = animStore.get(id);
        if (!item) return null;
        item.status = 'rejected';
        item.reviewed_by_admin_id = adminUserId;
        item.technical_notes = reason;
        return item;
      },
    };

    const emailService = createEmailService({
      config: { MOCK_EMAIL_MODE: true, RESEND_FROM_EMAIL: 'no-reply@sem.fit' },
    });
    const superAdminService = createSuperAdminService({ repo, emailService });
    app = createApp(undefined, { superAdminService });

    superAdminToken = signAccessToken({
      sub: IDS.superAdminUser,
      email: 'samuel@sem.fit',
      role: 'platform_super_admin',
      scope: 'user',
      isSuperAdmin: true,
    }).token;

    gymAdminToken = signAccessToken({
      sub: IDS.gymAdminUser,
      email: 'admin@sem-flagship.fit',
      activeTenantId: IDS.tenantId,
      role: 'company_admin',
      scope: 'user',
      isSuperAdmin: false,
    }).token;
  });

  test('Public concierge, theme y manifiesto dinámico /g/:slug/manifest.webmanifest', async () => {
    const conciergeRes = await request(app)
      .post('/api/v1/public/concierge-requests')
      .send({
        requestType: 'gym_b2b',
        contactName: 'Laura Dueña',
        contactEmail: 'laura@gympro.cr',
        organizationName: 'Gym Pro CR',
        estimatedBranches: 2,
        estimatedClients: 240,
      });

    expect(conciergeRes.status).toBe(201);
    expect(conciergeRes.body.dato.status).toBe('pending');

    const themeRes = await request(app).get('/api/v1/public/tenants/atelier-fit/theme');
    expect(themeRes.status).toBe(200);
    expect(themeRes.body.dato.slug).toBe('atelier-fit');
    expect(themeRes.body.dato.poweredBy).toBe('SEM');
    expect(themeRes.body.dato.brand_theme_mode).toBe('light');

    const manifestRes = await request(app).get('/g/atelier-fit/manifest.webmanifest');
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers['content-type']).toContain('application/manifest+json');
    const manifest = JSON.parse(manifestRes.text);
    expect(manifest.start_url).toBe('/g/atelier-fit/login');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#F5F3ED');
    expect(manifest.theme_color).toBe('#2C4A3E');

    // QA LOW: cuando logo_storage_path es null, manifest incluye iconos PNG oficiales de SEM actualizados
    tenantStore.get(IDS.tenantId).logo_storage_path = null;
    const fallbackManifestRes = await request(app).get('/g/atelier-fit/manifest.webmanifest');
    expect(fallbackManifestRes.status).toBe(200);
    const fallbackManifest = JSON.parse(fallbackManifestRes.text);
    expect(fallbackManifest.icons).toEqual([
      { src: '/icons/sem-icon-192.png?v=20261216-3', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/sem-icon-maskable-192.png?v=20261216-3', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/sem-icon-512.png?v=20261216-3', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/sem-icon-maskable-512.png?v=20261216-3', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
  });

  test('Aislamiento estricto: company_admin recibe 403 en /api/v1/super-admin/*', async () => {
    const res = await request(app)
      .get('/api/v1/super-admin/tenants')
      .set('Authorization', `Bearer ${gymAdminToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);
  });

  test('Estudio de Marca bloquea 422 si WCAG < 4.5 con autoAdjust=false y preserva colores semánticos al guardar', async () => {
    // Amarillo claro sobre papel claro (#F5F3ED) tiene contraste < 4.5:1
    const failWcag = await request(app)
      .put(`/api/v1/super-admin/tenants/${IDS.tenantId}/brand`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        primaryHex: '#F7E948',
        themeMode: 'light',
        autoAdjust: false,
      });

    expect(failWcag.status).toBe(422);
    expect(failWcag.body.error.codigo).toBe(ERROR_CODES.CONTRASTE_WCAG_INSUFICIENTE);

    // Con autoAdjust=true, brandMath corrige luminancia OKLCH y preserva colores semánticos intocables
    const okBrand = await request(app)
      .put(`/api/v1/super-admin/tenants/${IDS.tenantId}/brand`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        primaryHex: '#F7E948',
        themeMode: 'light',
        autoAdjust: true,
      });

    expect(okBrand.status).toBe(200);
    expect(okBrand.body.dato.brandLocked).toBe(true);
    expect(okBrand.body.dato.wcagReport.passesAA).toBe(true);
    expect(okBrand.body.dato.semanticTokensLocked).toEqual(brandMath.SEMANTIC_COLORS);
  });

  test('Concierge detecta Entrenador Mixto, aprueba tenant con enlace 48 h, suspende conservando datos y gestiona animaciones', async () => {
    const conciergeUpdate = await request(app)
      .patch(`/api/v1/super-admin/concierge/${IDS.conciergeId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'contacting', notes: 'Verificando certificaciones' });

    expect(conciergeUpdate.status).toBe(200);
    expect(conciergeUpdate.body.dato.existingAccountDetected).toBe(true);
    expect(conciergeUpdate.body.dato.mixedTrainerMergeCandidate).toBe(true);

    const approveRes = await request(app)
      .post(`/api/v1/super-admin/tenants/${IDS.tenantId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.dato.tenant.status).toBe('active');
    expect(approveRes.body.dato.mergedIntoExistingAccount).toBe(true);
    expect(approveRes.body.dato.activationUrl).toContain('/activate/sem_pwa_v1.');

    const listTenants = await request(app)
      .get('/api/v1/super-admin/tenants')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(listTenants.status).toBe(200);
    expect(listTenants.body.datos[0].paymentsAiCostUsd).toBe(0);
    expect(listTenants.body.datos[0].aiUsage.totalRequests).toBe(12);

    const suspendRes = await request(app)
      .patch(`/api/v1/super-admin/tenants/${IDS.tenantId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'suspended', reason: 'Mora de suscripción SaaS' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.dato.status).toBe('suspended');
    expect(suspendRes.body.dato.dataPreserved).toBe(true);

    const publishAnim = await request(app)
      .post(`/api/v1/super-admin/animation-requests/${IDS.animReqId}/publish`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ gifStoragePath: 'gifs/landmine-press.gif' });
    expect(publishAnim.status).toBe(201);
    expect(publishAnim.body.dato.globalExercise.scope).toBe('global');
  });
});

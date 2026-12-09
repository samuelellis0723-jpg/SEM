const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { createAuthService } = require('../../src/services/authService');
const { createReceptionService, getQrMasterSecret } = require('../../src/services/receptionService');
const { clearRevokedKioskJtis, signAccessToken } = require('../../src/middlewares/auth');
const qrTokens = require('../../src/utils/qrTokens');
const { ERROR_CODES } = require('../../src/utils/errors');

const IDS = {
  tenantId: '10000000-1000-4000-8000-100000000001',
  branchId: '20000000-2000-4000-8000-200000000002',
  clientUserId: '30000000-3000-4000-8000-300000000003',
  clientProfileId: '40000000-4000-4000-8000-400000000004',
};

describe('Fase 3 — Modo Recepción (PIN Lockout, Scope 403, Check-in QR/Cédula/Biometría, Pagos Manuales)', () => {
  let app;
  let authService;
  let receptionService;
  let latestPaymentState;
  let attendanceInsertCount;

  beforeAll(async () => {
    const pinHash = await bcrypt.hash('4821', 4);

    const authRepo = {
      async findBranchForKiosk(branchId) {
        if (branchId !== IDS.branchId) return null;
        return {
          id: IDS.branchId,
          tenant_id: IDS.tenantId,
          name: 'Sede Central SEM',
          kiosk_pin_hash: pinHash,
          is_active: true,
          tenant_status: 'active',
          tenant_slug: 'sem-flagship',
        };
      },
      async findPrimaryBranchForKiosk(tenantId) {
        if (tenantId !== IDS.tenantId) return null;
        return {
          id: IDS.branchId,
          tenant_id: IDS.tenantId,
          name: 'Sede Central SEM',
          kiosk_pin_hash: pinHash,
          is_active: true,
          tenant_status: 'active',
          tenant_slug: 'sem-flagship',
        };
      },
      async findBranchForKioskByRef(branchRef) {
        if (branchRef !== 'sem-flagship' && branchRef !== 'DEMO-CENTRAL') return null;
        return {
          id: IDS.branchId,
          tenant_id: IDS.tenantId,
          name: 'Sede Central SEM',
          kiosk_pin_hash: pinHash,
          is_active: true,
          tenant_status: 'active',
          tenant_slug: 'sem-flagship',
        };
      },
    };

    const clientFixture = {
      client_profile_id: IDS.clientProfileId,
      user_id: IDS.clientUserId,
      national_id: '1-1455-0890',
      home_branch_id: IDS.branchId,
      assigned_trainer_id: null,
      onboarding_state: 'active',
      full_name: 'María Pérez',
      avatar_storage_path: null,
    };

    const receptionRepo = {
      async findTenantSettings() {
        return { id: IDS.tenantId, grace_days: 3, currency: 'CRC', status: 'active' };
      },
      async findClientByUserId(_ctx, userId) {
        return userId === IDS.clientUserId ? clientFixture : null;
      },
      async findClientByProfileId(_ctx, profileId) {
        return profileId === IDS.clientProfileId ? clientFixture : null;
      },
      async findClientByNationalId(_ctx, nationalId) {
        return nationalId === clientFixture.national_id ? clientFixture : null;
      },
      async findClientByBiometricRef(_ctx, ref) {
        return ref === 'BIO-FP-0099' ? clientFixture : null;
      },
      async findLatestPayment() {
        return latestPaymentState;
      },
      async insertAttendanceLog(_ctx, data) {
        attendanceInsertCount += 1;
        return { id: crypto.randomUUID(), ...data };
      },
      async insertManualPayment(_ctx, data) {
        return { id: crypto.randomUUID(), ...data };
      },
    };

    authService = createAuthService({ repo: authRepo, bcryptRounds: 4 });
    receptionService = createReceptionService({ repo: receptionRepo });
    app = createApp(undefined, { authService, receptionService });
  });

  beforeEach(() => {
    clearRevokedKioskJtis();
    authService.kioskPinLimiter.resetAll();
    receptionService.clearDedupCache();
    attendanceInsertCount = 0;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    latestPaymentState = {
      id: crypto.randomUUID(),
      record_type: 'membership',
      status: 'paid',
      period_start: '2026-11-01',
      period_end: tomorrow,
      grace_days_override: null,
    };
  });

  test('PIN lockout progresivo bloquea con 429 tras 5 intentos fallidos en /auth/kiosk/unlock', async () => {
    for (let i = 0; i < 5; i += 1) {
      const failRes = await request(app)
        .post('/api/v1/auth/kiosk/unlock')
        .send({ branchId: IDS.branchId, pin: '0000' });
      expect(failRes.status).toBe(401);
      expect(failRes.body.error.codigo).toBe(ERROR_CODES.PIN_INVALIDO);
    }

    // 6.º intento (incluso con PIN correcto) bloqueado 429
    const lockedRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: IDS.branchId, pin: '4821' });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.error.codigo).toBe(ERROR_CODES.LIMITE_EXCEDIDO);
  });

  test('Token kiosk:reception recibe 403 duro en denuncias anónimas, finanzas globales y Super-Admin', async () => {
    const unlockRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: IDS.branchId, pin: '4821' });

    expect(unlockRes.status).toBe(200);
    expect(unlockRes.body.dato.scope).toBe('kiosk:reception');
    expect(unlockRes.body.dato.role).toBe('reception_kiosk');

    const kioskToken = unlockRes.body.dato.kioskToken;

    const anonInboxRes = await request(app)
      .get('/api/v1/company/inbox/anonymous')
      .set('Authorization', `Bearer ${kioskToken}`);
    expect(anonInboxRes.status).toBe(403);
    expect(anonInboxRes.body.error.codigo).toBe(ERROR_CODES.SIN_PERMISO);

    const globalPaymentsRes = await request(app)
      .get('/api/v1/company/payments')
      .set('Authorization', `Bearer ${kioskToken}`);
    expect(globalPaymentsRes.status).toBe(403);

    const superAdminRes = await request(app)
      .get('/api/v1/super-admin/tenants')
      .set('Authorization', `Bearer ${kioskToken}`);
    expect(superAdminRes.status).toBe(403);

    const invitesRes = await request(app)
      .post('/api/v1/auth/invites')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({
        targetUserId: IDS.clientUserId,
        targetRole: 'client',
      });
    expect(invitesRes.status).toBe(403);

    // Lock revoca el token kiosco inmediatamente
    const lockRes = await request(app)
      .post('/api/v1/auth/kiosk/lock')
      .set('Authorization', `Bearer ${kioskToken}`);
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.dato.locked).toBe(true);

    const afterLock = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'national_id', nationalId: '1-1455-0890' });
    expect(afterLock.status).toBe(401);
  });

  test('Kiosco desbloquea con slug del gimnasio o código de sede y explica claramente una sede inexistente', async () => {
    const slugRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: 'sem-flagship', pin: '4821' });
    expect(slugRes.status).toBe(200);
    expect(slugRes.body.dato.branchId).toBe(IDS.branchId);
    expect(slugRes.body.dato.scope).toBe('kiosk:reception');

    const codeRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: 'DEMO-CENTRAL', pin: '4821' });
    expect(codeRes.status).toBe(200);
    expect(codeRes.body.dato.branchId).toBe(IDS.branchId);

    const missingRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: 'sede-fantasma', pin: '4821' });
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.mensaje).toMatch(/No se encontró ninguna sede/i);
  });

  test('Check-in rechaza QR_TYPE_MISMATCH si recibe QR PWA (sem_pwa_v1.*) y calcula semáforos + TTL 180 min', async () => {
    const unlockRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: IDS.branchId, pin: '4821' });
    const kioskToken = unlockRes.body.dato.kioskToken;

    // 1. QR PWA en torno de entrada -> 422 QR_TYPE_MISMATCH
    const pwaInvite = qrTokens.generatePwaInviteToken();
    const mismatchRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'qr_hmac', qrToken: pwaInvite.token });

    expect(mismatchRes.status).toBe(422);
    expect(mismatchRes.body.error.codigo).toBe('QR_TYPE_MISMATCH');

    // 2. QR Entrada válido -> semáforo green + TTL 180 min
    const attendanceQr = qrTokens.generateAttendanceQrToken({
      tenantId: IDS.tenantId,
      userId: IDS.clientUserId,
      branchId: IDS.branchId,
      secret: getQrMasterSecret(),
    });
    const qrOk = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'qr_hmac', qrToken: attendanceQr.token });

    expect(qrOk.status).toBe(200);
    expect(qrOk.body.dato.paymentSemaphore).toBe('green');
    expect(qrOk.body.dato.accessAllowed).toBe(true);
    expect(qrOk.body.dato.ttlMinutes).toBe(180);

    // 3. Cédula con 2 días vencidos (dentro de gracia 3 días) -> amber_grace
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    latestPaymentState = {
      id: crypto.randomUUID(),
      record_type: 'membership',
      status: 'paid',
      period_start: '2026-10-01',
      period_end: twoDaysAgo,
      grace_days_override: 3,
    };

    const graceRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'national_id', nationalId: '1-1455-0890' });
    expect(graceRes.status).toBe(200);
    expect(graceRes.body.dato.paymentSemaphore).toBe('amber_grace');
    expect(graceRes.body.dato.graceDaysRemaining).toBe(1);
    expect(graceRes.body.dato.accessAllowed).toBe(true);

    // 4. Biometría con 10 días vencidos -> terracotta_overdue
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    latestPaymentState = {
      id: crypto.randomUUID(),
      record_type: 'membership',
      status: 'paid',
      period_start: '2026-09-01',
      period_end: tenDaysAgo,
      grace_days_override: 3,
    };

    const overdueRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'fingerprint_adapter', biometricExternalId: 'BIO-FP-0099' });
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.dato.paymentSemaphore).toBe('terracotta_overdue');
    expect(overdueRes.body.dato.accessAllowed).toBe(false);
    expect(overdueRes.body.dato.entryGranted).toBe(false);
    expect(overdueRes.body.dato.attendanceId).toBeNull();
    expect(overdueRes.body.dato.reason).toBe('MEMBRESIA_VENCIDA');
  });

  test('Membresía vencida no registra asistencia y el mismo QR funciona al registrar el pago', async () => {
    const unlockRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: IDS.branchId, pin: '4821' });
    const kioskToken = unlockRes.body.dato.kioskToken;

    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    latestPaymentState = {
      id: crypto.randomUUID(),
      record_type: 'membership',
      status: 'paid',
      period_start: '2026-09-01',
      period_end: tenDaysAgo,
      grace_days_override: 3,
    };

    const attendanceQr = qrTokens.generateAttendanceQrToken({
      tenantId: IDS.tenantId,
      userId: IDS.clientUserId,
      branchId: IDS.branchId,
      secret: getQrMasterSecret(),
    });

    const expiredRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'qr_hmac', qrToken: attendanceQr.token });
    expect(expiredRes.status).toBe(200);
    expect(expiredRes.body.dato.entryGranted).toBe(false);
    expect(expiredRes.body.dato.attendanceId).toBeNull();
    expect(attendanceInsertCount).toBe(0);

    // Recepción cobra al instante y el cliente reintenta con el mismo QR:
    // el token no se quemó durante el rechazo, así que el ingreso se concede.
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    latestPaymentState = {
      id: crypto.randomUUID(),
      record_type: 'membership',
      status: 'paid',
      period_start: '2026-12-01',
      period_end: tomorrow,
      grace_days_override: null,
    };

    const retryRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'qr_hmac', qrToken: attendanceQr.token });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.dato.entryGranted).toBe(true);
    expect(retryRes.body.dato.attendanceId).toBeTruthy();
    expect(attendanceInsertCount).toBe(1);

    // Un segundo intento con el mismo token ya sí se rechaza por duplicado.
    const duplicateRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({ method: 'qr_hmac', qrToken: attendanceQr.token });
    expect(duplicateRes.status).toBe(409);
    expect(attendanceInsertCount).toBe(1);
  });

  test('Day pass y pago manual en recepción operan 100 % manual sin IA', async () => {
    const unlockRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: IDS.branchId, pin: '4821' });
    const kioskToken = unlockRes.body.dato.kioskToken;

    const dayPassRes = await request(app)
      .post('/api/v1/reception/day-pass')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({
        clientProfileId: IDS.clientProfileId,
        amount: 3500,
        currency: 'CRC',
        paymentMethod: 'sinpe',
      });
    expect(dayPassRes.status).toBe(201);
    expect(dayPassRes.body.dato.accessGranted).toBe(true);
    expect(dayPassRes.body.dato.aiUsed).toBe(false);
    expect(dayPassRes.body.dato.paymentsAiCostUsd).toBe(0);

    const manualPayRes = await request(app)
      .post('/api/v1/reception/manual-payment')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({
        clientProfileId: IDS.clientProfileId,
        amount: 25000,
        currency: 'CRC',
        paymentMethod: 'sinpe',
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        graceDaysOverride: 2,
        referenceCode: 'SINPE-998811',
      });
    expect(manualPayRes.status).toBe(201);
    expect(manualPayRes.body.dato.paymentSemaphore).toBe('green');
    expect(manualPayRes.body.dato.aiUsed).toBe(false);
    expect(manualPayRes.body.dato.paymentsAiCostUsd).toBe(0);
  });

  test('Kiosk unlock emite cookie sem_access, resuelve sede primaria con sesión Empresa y devuelve 400 VALIDACION_ERROR sin sesión ni branchId', async () => {
    const noSessionNoBranch = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ pin: '4821' });
    expect(noSessionNoBranch.status).toBe(400);
    expect(noSessionNoBranch.body.error.codigo).toBe('VALIDACION_ERROR');

    const companyAdminToken = signAccessToken({
      sub: '50000000-5000-4000-8000-500000000005',
      activeTenantId: IDS.tenantId,
      role: 'company_admin',
    }).token;

    const unlockRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({ pin: '4821' });

    expect(unlockRes.status).toBe(200);
    expect(unlockRes.body.dato.kiosk).toEqual({
      branchId: IDS.branchId,
      tenantId: IDS.tenantId,
      branchName: 'Sede Central SEM',
      role: 'reception_kiosk',
      scope: 'kiosk:reception',
    });

    const setCookie = unlockRes.headers['set-cookie'] || [];
    const accessCookie = setCookie.find((c) => c.startsWith('sem_access='));
    expect(accessCookie).toBeDefined();
    expect(accessCookie).toContain('HttpOnly');
    expect(accessCookie).toContain('SameSite=Lax');

    const checkInViaCookie = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Cookie', setCookie)
      .send({ method: 'national_id', nationalId: '1-1455-0890' });
    expect(checkInViaCookie.status).toBe(200);
    expect(checkInViaCookie.body.dato.paymentSemaphore).toBe('green');
  });

  test('Check-in con method trainer_scanner registra ingreso para sesión de entrenador y rechaza token kiosco', async () => {
    const trainerToken = signAccessToken({
      sub: '60000000-6000-4000-8000-600000000006',
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branchId,
      role: 'trainer',
    }).token;

    const trainerScanRes = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        method: 'trainer_scanner',
        clientProfileId: IDS.clientProfileId,
        branchId: IDS.branchId,
      });

    expect(trainerScanRes.status).toBe(200);
    expect(trainerScanRes.body.dato.entryGranted).toBe(true);
    expect(trainerScanRes.body.dato.checkInMethod).toBe('trainer_scanner');
    expect(trainerScanRes.body.dato.memberSummary.clientProfileId).toBe(IDS.clientProfileId);
    expect(attendanceInsertCount).toBe(1);

    // Kiosco no puede usar trainer_scanner (403)
    const unlockRes = await request(app)
      .post('/api/v1/auth/kiosk/unlock')
      .send({ branchId: IDS.branchId, pin: '4821' });
    const kioskToken = unlockRes.body.dato.kioskToken;

    const kioskForbidden = await request(app)
      .post('/api/v1/reception/check-in')
      .set('Authorization', `Bearer ${kioskToken}`)
      .send({
        method: 'trainer_scanner',
        clientProfileId: IDS.clientProfileId,
      });
    expect(kioskForbidden.status).toBe(403);
  });
});

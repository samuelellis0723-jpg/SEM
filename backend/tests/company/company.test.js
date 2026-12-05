const crypto = require('crypto');
const request = require('supertest');

const { createApp } = require('../../src/app');
const { createCompanyService } = require('../../src/services/companyService');
const { signAccessToken, signKioskToken } = require('../../src/middlewares/auth');
const { ERROR_CODES } = require('../../src/utils/errors');

const IDS = {
  tenantId: 'e1111111-1111-4111-8111-111111111111',
  branch1: 'e2222222-2222-4222-8222-222222222222',
  adminUser: 'e3333333-3333-4333-8333-333333333333',
  trainer1: 'e4444444-4444-4444-8444-444444444444',
  trainer2: 'e5555555-5555-4555-8555-555555555555',
  clientUser: 'e6666666-6666-4666-8666-666666666666',
  clientProfile: 'e7777777-7777-4777-8777-777777777777',
};

describe('Fase 3 — Empresa (Multi-sede, CSV Formula Injection, Pagos Manuales, Máquinas +1, Buzón Anónimo)', () => {
  let app;
  let adminToken;
  let trainerToken;
  let clientToken;
  let kioskToken;
  let persistedInbox;
  let persistedUpserts;

  beforeEach(() => {
    persistedInbox = [];
    persistedUpserts = [];
    const branches = [
      { id: IDS.branch1, tenant_id: IDS.tenantId, name: 'Sede Escazú', code: 'ESCAZU', is_primary: true },
    ];
    const payments = [];
    const machineReports = new Map();
    const machineVotes = new Set();
    const events = [];

    const repo = {
      async listBranches() {
        return branches;
      },
      async createBranch(_ctx, data) {
        const b = { id: crypto.randomUUID(), tenant_id: IDS.tenantId, ...data, is_active: true };
        branches.push(b);
        return b;
      },
      async findExistingNationalIds(_ctx, ids) {
        return new Set(ids.filter((id) => id === '1-1111-1111'));
      },
      async upsertMembersBatch(_ctx, { rows }) {
        persistedUpserts.push(...rows);
        const updatedCount = rows.filter((r) => r.nationalId === '1-1111-1111').length;
        const createdCount = rows.length - updatedCount;
        return { createdCount, updatedCount, preservedHistoryCount: updatedCount };
      },
      async listPayments() {
        return payments;
      },
      async createPayment(_ctx, data) {
        const p = { id: crypto.randomUUID(), ...data };
        payments.push(p);
        return p;
      },
      async voidPayment(_ctx, { paymentId, reason }) {
        const found = payments.find((p) => p.id === paymentId);
        if (!found) return null;
        found.status = 'voided';
        found.notes = reason || 'Anulado';
        return found;
      },
      async listMachineReports() {
        return Array.from(machineReports.values());
      },
      async createOrVoteMachineReport(ctx, { branchId, machineKey, machineName, description }) {
        const key = `${branchId}:${machineKey}`;
        const existing = machineReports.get(key);
        if (existing && (existing.status === 'reported' || existing.status === 'in_repair')) {
          const voteKey = `${existing.id}:${ctx.userId}`;
          let voteAdded = false;
          if (!machineVotes.has(voteKey)) {
            machineVotes.add(voteKey);
            existing.confirmations_count += 1;
            voteAdded = true;
          }
          return { action: 'confirmed_plus_one', voteAdded, report: existing };
        }
        const created = {
          id: crypto.randomUUID(),
          tenant_id: ctx.tenantId,
          branch_id: branchId,
          machine_key: machineKey,
          machine_name: machineName,
          status: 'reported',
          confirmations_count: 1,
          description,
        };
        machineReports.set(key, created);
        machineVotes.add(`${created.id}:${ctx.userId}`);
        return { action: 'created', voteAdded: true, report: created };
      },
      async findMachineReportById(_ctx, reportId) {
        for (const r of machineReports.values()) {
          if (r.id === reportId) return r;
        }
        return null;
      },
      async updateMachineReportStatus(_ctx, { reportId, status }) {
        for (const r of machineReports.values()) {
          if (r.id === reportId) {
            r.status = status;
            r.resolved_at = status === 'operational' ? new Date().toISOString() : null;
            return r;
          }
        }
        return null;
      },
      async insertInboxMessage(_ctx, payload) {
        const row = {
          id: crypto.randomUUID(),
          tenant_id: IDS.tenantId,
          branch_id: payload.branchId,
          sender_user_id: payload.senderUserId,
          category: payload.category,
          is_anonymous: payload.isAnonymous,
          subject: payload.subject,
          message: payload.message,
          status: 'unread',
          created_at: payload.createdAt,
        };
        persistedInbox.push(row);
        return row;
      },
      async listAnonymousInbox() {
        return persistedInbox.filter((i) => i.is_anonymous);
      },
      async listEvents() {
        return events;
      },
      async createEvent(_ctx, data) {
        const ev = { id: crypto.randomUUID(), tenant_id: IDS.tenantId, ...data, is_published: true };
        events.push(ev);
        return ev;
      },
      async reassignPortfolio() {
        return [IDS.clientProfile];
      },
    };

    const companyService = createCompanyService({ repo });
    app = createApp(undefined, { companyService });

    adminToken = signAccessToken({
      sub: IDS.adminUser,
      email: 'owner@gym.fit',
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branch1,
      role: 'company_admin',
      scope: 'user',
    }).token;

    trainerToken = signAccessToken({
      sub: IDS.trainer1,
      email: 'trainer@gym.fit',
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branch1,
      role: 'trainer',
      scope: 'user',
    }).token;

    clientToken = signAccessToken({
      sub: IDS.clientUser,
      email: 'client@gym.fit',
      activeTenantId: IDS.tenantId,
      activeBranchId: IDS.branch1,
      role: 'client',
      scope: 'user',
    }).token;

    kioskToken = signKioskToken({
      tenantId: IDS.tenantId,
      branchId: IDS.branch1,
      branchName: 'Sede Escazú',
    }).token;
  });

  test('Importación CSV neutraliza Formula Injection (=, +, -, @) y hace upsert por cédula', async () => {
    const maliciousCsv = [
      'fullName,nationalId,email,primaryGoal',
      '=CMD|\' /C calc\'!A0,1-1111-1111,ana@gym.fit,+SUM(A1:A2)',
      '-2+3,1-2222-2222,@IMPORTXML("http://evil.test"),Hipertrofia',
    ].join('\n');

    const previewRes = await request(app)
      .post('/api/v1/company/members/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ branchId: IDS.branch1, csv: maliciousCsv });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.dato.toCreateCount).toBe(1);
    expect(previewRes.body.dato.toUpdateCount).toBe(1);
    expect(previewRes.body.dato.formulasNeutralizedCount).toBe(4);
    expect(previewRes.body.dato.rows[0].fullName.startsWith("'=")).toBe(true);
    expect(previewRes.body.dato.rows[0].primaryGoal.startsWith("'+")).toBe(true);
    expect(previewRes.body.dato.rows[1].fullName.startsWith("'-")).toBe(true);
    expect(previewRes.body.dato.rows[1].email.startsWith("'@")).toBe(true);

    const commitRes = await request(app)
      .post('/api/v1/company/members/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ previewId: previewRes.body.dato.previewId });

    expect(commitRes.status).toBe(200);
    expect(commitRes.body.dato.createdCount).toBe(1);
    expect(commitRes.body.dato.updatedCount).toBe(1);
    expect(persistedUpserts[0].fullName.startsWith("'=")).toBe(true);
  });

  test('Denuncias anónimas aplican stripping irreversible de identidad y bloquean 403 a recepción y entrenadores', async () => {
    const submitRes = await request(app)
      .post('/api/v1/company/inbox')
      .set('Authorization', `Bearer ${clientToken}`)
      .set('User-Agent', 'Mozilla/5.0 SecretBrowser')
      .set('X-Forwarded-For', '203.0.113.42')
      .send({
        branchId: IDS.branch1,
        category: 'anonymous_conduct_report',
        is_anonymous: true,
        subject: 'Trato inadecuado en sala',
        message: 'Reporte confidencial de conducta en horario nocturno.',
      });

    expect(submitRes.status).toBe(201);
    expect(submitRes.body.dato.isAnonymous).toBe(true);
    expect(submitRes.body.dato.routedTo).toBe('company_admin_only');

    // Verificación directa de persistencia: cero sender_user_id, cero IP, cero user-agent.
    expect(persistedInbox).toHaveLength(1);
    expect(persistedInbox[0].sender_user_id).toBeNull();
    expect(persistedInbox[0].branch_id).toBeNull();
    expect(JSON.stringify(persistedInbox[0])).not.toContain(IDS.clientUser);
    expect(JSON.stringify(persistedInbox[0])).not.toContain('203.0.113.42');
    expect(JSON.stringify(persistedInbox[0])).not.toContain('SecretBrowser');

    // Entrenador y Kiosco reciben 403 duro en /inbox/anonymous
    const trainerRead = await request(app)
      .get('/api/v1/company/inbox/anonymous')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerRead.status).toBe(403);

    const kioskRead = await request(app)
      .get('/api/v1/company/inbox/anonymous')
      .set('Authorization', `Bearer ${kioskToken}`);
    expect(kioskRead.status).toBe(403);

    // Solo company_admin puede leer
    const adminRead = await request(app)
      .get('/api/v1/company/inbox/anonymous')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRead.status).toBe(200);
    expect(adminRead.body.datos).toHaveLength(1);
    expect(adminRead.body.datos[0].senderUserId).toBeUndefined();
    expect(adminRead.body.datos[0].sender_user_id).toBeUndefined();
  });

  test('Reportes de máquinas agrupan anti-spam con voto +1 y transicionan reported -> in_repair -> operational', async () => {
    const first = await request(app)
      .post('/api/v1/company/machines/reports')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({
        branchId: IDS.branch1,
        machineKey: 'leg-press-01',
        machineName: 'Prensa de Piernas 01',
        description: 'Cable flojo',
      });
    expect(first.status).toBe(201);
    expect(first.body.dato.action).toBe('created');
    expect(first.body.dato.report.confirmations_count).toBe(1);

    const second = await request(app)
      .post('/api/v1/company/machines/reports')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        branchId: IDS.branch1,
        machineKey: 'leg-press-01',
        machineName: 'Prensa de Piernas 01',
      });
    expect(second.status).toBe(200);
    expect(second.body.dato.action).toBe('confirmed_plus_one');
    expect(second.body.dato.report.confirmations_count).toBe(2);

    const reportId = first.body.dato.report.id;
    const toRepair = await request(app)
      .patch(`/api/v1/company/machines/reports/${reportId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'in_repair' });
    expect(toRepair.status).toBe(200);
    expect(toRepair.body.dato.status).toBe('in_repair');

    const toOp = await request(app)
      .patch(`/api/v1/company/machines/reports/${reportId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'operational' });
    expect(toOp.status).toBe(200);
    expect(toOp.body.dato.status).toBe('operational');
    expect(toOp.body.dato.resolved_at).toBeTruthy();
  });

  test('Multi-sede, pagos manuales SIN IA, eventos y reasignación de cartera', async () => {
    const newBranch = await request(app)
      .post('/api/v1/company/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Sede Heredia', code: 'HEREDIA' });
    expect(newBranch.status).toBe(201);

    const listBranches = await request(app)
      .get('/api/v1/company/branches')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listBranches.status).toBe(200);
    expect(listBranches.body.meta.isMultiBranch).toBe(true);

    const payCreate = await request(app)
      .post('/api/v1/company/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientProfileId: IDS.clientProfile,
        amount: 45,
        currency: 'USD',
        paymentMethod: 'transfer',
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        graceDaysOverride: 3,
      });
    expect(payCreate.status).toBe(201);
    expect(payCreate.body.dato.paymentsAiCostUsd).toBe(0);

    const payVoid = await request(app)
      .patch(`/api/v1/company/payments/${payCreate.body.dato.payment.id}/void`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Comprobante duplicado' });
    expect(payVoid.status).toBe(200);
    expect(payVoid.body.dato.status).toBe('voided');

    const evCreate = await request(app)
      .post('/api/v1/company/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Taller de Técnica de Sentadilla',
        description: 'Sesión práctica guiada en Sede Escazú.',
        eventType: 'event',
        startsAt: '2026-12-10T15:00:00.000Z',
      });
    expect(evCreate.status).toBe(201);

    const reassign = await request(app)
      .post('/api/v1/company/staff/reassign-portfolio')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromTrainerId: IDS.trainer1,
        toTrainerId: IDS.trainer2,
        mode: 'temporary',
        endsAt: '2026-12-20T00:00:00.000Z',
      });
    expect(reassign.status).toBe(200);
    expect(reassign.body.dato.reassignedCount).toBe(1);
    expect(reassign.body.dato.privateNotesTransferred).toBe(false);

    // Validación: reasignación temporal sin endsAt -> 422
    const invalidReassign = await request(app)
      .post('/api/v1/company/staff/reassign-portfolio')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromTrainerId: IDS.trainer1,
        toTrainerId: IDS.trainer2,
        mode: 'temporary',
      });
    expect(invalidReassign.status).toBe(422);
    expect(invalidReassign.body.error.codigo).toBe(ERROR_CODES.VALIDACION_FALLIDA);
  });
});

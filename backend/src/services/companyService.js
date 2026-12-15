const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const { env } = require('../config/env');
const { getPool, withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const qrTokens = require('../utils/qrTokens');
const { getTenantDbContext } = require('../middlewares/auth');
const {
  publishEventUpdate,
  publishMachineReportUpdate,
} = require('../realtime/broadcaster');
const { computePaymentSemaphore } = require('./receptionService');

const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;

const MACHINE_REPORT_TRANSITIONS = Object.freeze({
  reported: new Set(['in_repair', 'operational']),
  in_repair: new Set(['operational', 'reported']),
  operational: new Set(['reported']),
});

/**
 * Neutraliza Formula Injection (CSV/Excel Injection) prefijando una comilla simple
 * si el valor inicia con =, +, -, @, \t o \r.
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) {
    return { value: '', neutralized: false };
  }
  const str = String(value);
  const trimmedLeading = str.replace(/^ +/, '');
  if (FORMULA_INJECTION_REGEX.test(str) || FORMULA_INJECTION_REGEX.test(trimmedLeading)) {
    return {
      value: `'${str}`,
      neutralized: true,
    };
  }
  return {
    value: str.trim(),
    neutralized: false,
  };
}

/**
 * Parser CSV simple y determinista sin ejecución de fórmulas ni macros.
 */
function parseCsvText(csvText) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    return [];
  }

  function splitCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const values = splitCsvLine(lines[i]);
    const rowObj = {};
    headers.forEach((header, idx) => {
      rowObj[header] = values[idx] !== undefined ? values[idx] : '';
    });
    rows.push(rowObj);
  }

  return rows;
}

function sanitizeImportRow(rawRow) {
  const fullNameRaw = rawRow.fullName ?? rawRow.full_name ?? rawRow.nombre ?? '';
  const nationalIdRaw = rawRow.nationalId ?? rawRow.national_id ?? rawRow.cedula ?? '';
  const emailRaw = rawRow.email ?? rawRow.correo ?? '';
  const phoneRaw = rawRow.phone ?? rawRow.telefono ?? '';
  const goalRaw = rawRow.primaryGoal ?? rawRow.primary_goal ?? rawRow.objetivo ?? '';

  const fullName = sanitizeCsvCell(fullNameRaw);
  const nationalId = sanitizeCsvCell(nationalIdRaw);
  const email = sanitizeCsvCell(emailRaw);
  const phone = sanitizeCsvCell(phoneRaw);
  const primaryGoal = sanitizeCsvCell(goalRaw);

  const neutralizedCount = [fullName, nationalId, email, phone, primaryGoal].filter(
    (c) => c.neutralized
  ).length;

  return {
    row: {
      fullName: fullName.value,
      nationalId: nationalId.value,
      email: email.value || null,
      phone: phone.value || null,
      primaryGoal: primaryGoal.value || null,
    },
    neutralizedCount,
  };
}

function truncateTimestampToHour(date = new Date()) {
  const d = new Date(date.getTime());
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}

function toDateOnlyString(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const match = value.match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : new Date(value).toISOString().slice(0, 10);
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return null;
}

function shiftDateOnly(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function mapSemaphoreToAdminPaymentStatus(paymentSemaphore) {
  if (paymentSemaphore === 'green' || paymentSemaphore === 'day_pass') {
    return 'up_to_date';
  }
  if (paymentSemaphore === 'amber_grace') {
    return 'in_grace';
  }
  return 'overdue';
}

function formatCompanyMember(row, tenantGraceDays = 3) {
  const latestPayment = row.latest_payment_status
    ? {
        status: row.latest_payment_status,
        record_type: row.latest_payment_record_type || 'membership',
        period_end: row.latest_payment_period_end,
        grace_days_override: row.latest_payment_grace_days_override,
      }
    : null;

  const semaphore = computePaymentSemaphore({
    latestPayment,
    tenantGraceDays,
  });

  const paymentStatus = row.paymentStatus || mapSemaphoreToAdminPaymentStatus(semaphore.paymentSemaphore);
  const membershipEndsAt = toDateOnlyString(row.latest_payment_period_end || row.membershipEndsAt);

  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    nationalId: row.national_id,
    phone: row.phone || null,
    email: row.email,
    birthDate: toDateOnlyString(row.birth_date),
    age: row.age !== undefined && row.age !== null ? Number(row.age) : null,
    biologicalSex: row.biological_sex || null,
    emergencyPhone: row.emergency_phone || null,
    paymentStatus,
    membershipEndsAt,
    validUntil: membershipEndsAt,
    membershipExpiresAt: membershipEndsAt,
    periodEnd: membershipEndsAt,
    onboardingState: row.onboarding_state || 'day_zero',
    assignedTrainerId: row.assigned_trainer_id || null,
    assignedTrainerName: row.assigned_trainer_name || null,
    branchId: row.branch_id || null,
    branchName: row.branch_name || null,
    createdAt: row.created_at,
  };
}

const { createPgCompanyRepository } = require('../models/companyModel');

function createCompanyService({
  repo = createPgCompanyRepository(),
  authService = null,
  config = env,
} = {}) {
  const importPreviews = new Map();

  async function listMembers({ auth }) {
    const ctx = getTenantDbContext(auth);
    const [tenantMeta, rows] = await Promise.all([
      typeof repo.findTenantMeta === 'function' ? repo.findTenantMeta(ctx) : Promise.resolve(null),
      repo.listMembers(ctx),
    ]);
    const tenantGraceDays = Number(tenantMeta?.grace_days ?? 3);
    const items = rows.map((row) => formatCompanyMember(row, tenantGraceDays));
    const summary = {
      total: items.length,
      upToDate: items.filter((m) => m.paymentStatus === 'up_to_date').length,
      inGrace: items.filter((m) => m.paymentStatus === 'in_grace').length,
      overdue: items.filter((m) => m.paymentStatus === 'overdue').length,
      unassigned: items.filter((m) => !m.assignedTrainerId).length,
    };
    return { items, summary };
  }

  async function createMember({
    auth,
    fullName,
    nationalId,
    cedula,
    phone,
    email,
    branchId,
    assignedTrainerId,
    membershipEndsAt,
    validUntil,
    membershipExpiresAt,
    periodEnd,
    paymentStatus = 'up_to_date',
    temporaryPassword,
    age,
    birthDate,
    biologicalSex,
    emergencyPhone,
  }) {
    const ctx = getTenantDbContext(auth);
    const resolvedNationalId = String(nationalId || cedula || '').trim();
    const resolvedMembershipEndsAt =
      membershipEndsAt || validUntil || membershipExpiresAt || periodEnd || null;
    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser =
      typeof repo.findUserByEmailForLinking === 'function'
        ? await repo.findUserByEmailForLinking(normalizedEmail)
        : null;

    const plainPassword =
      temporaryPassword && String(temporaryPassword).trim()
        ? String(temporaryPassword).trim()
        : `Sem-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex')}!`;

    const tempPasswordHash = existingUser
      ? null
      : await bcrypt.hash(plainPassword, 10);

      const computedAgeFromBirthDate = (() => {
        if (!birthDate) return null;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate).trim());
        if (!m) return null;
        const hoy = new Date();
        let anos = hoy.getUTCFullYear() - Number(m[1]);
        const mesDiff = hoy.getUTCMonth() + 1 - Number(m[2]);
        if (mesDiff < 0 || (mesDiff === 0 && hoy.getUTCDate() < Number(m[3]))) anos -= 1;
        return anos >= 1 && anos <= 120 ? anos : null;
      })();

      const { tenant, memberRow } = await repo.createMemberWithProfile(ctx, {
      existingUser,
      tempPasswordHash,
      fullName: String(fullName).trim(),
      nationalId: resolvedNationalId,
      phone: phone ? String(phone).trim() : null,
      email: normalizedEmail,
      branchId: branchId || null,
      assignedTrainerId: assignedTrainerId || null,
      membershipEndsAt: resolvedMembershipEndsAt,
      paymentStatus,
      birthDate: birthDate || null,
      age:
        computedAgeFromBirthDate !== null
          ? computedAgeFromBirthDate
          : age !== undefined && age !== null && age !== ''
            ? Number(age)
            : null,
      biologicalSex: biologicalSex || null,
      emergencyPhone: emergencyPhone ? String(emergencyPhone).trim() : null,
    });

    let activationLink = null;
    if (authService && typeof authService.createInvite === 'function') {
      const invite = await authService.createInvite({
        auth,
        targetUserId: memberRow.user_id,
        targetEmail: memberRow.email,
        fullName: memberRow.full_name,
        targetRole: 'client',
        branchId: memberRow.branch_id,
      });
      activationLink = invite.activationUrl;
    } else {
      const inviteToken = qrTokens.generatePwaInviteToken();
      if (typeof repo.createMemberInviteToken === 'function') {
        await repo.createMemberInviteToken(ctx, {
          tenantId: auth.tenantId,
          branchId: memberRow.branch_id,
          targetUserId: memberRow.user_id,
          targetEmail: memberRow.email,
          tokenHash: inviteToken.tokenHash,
          expiresAt: inviteToken.expiresAt,
        });
      }
      const baseFrontend =
        (config?.FRONTEND_ORIGINS && config.FRONTEND_ORIGINS[0]) || 'http://localhost:5173';
      activationLink = `${baseFrontend.replace(/\/$/, '')}/activate/${inviteToken.token}`;
    }

    const formattedMember = formatCompanyMember(memberRow, Number(tenant?.grace_days ?? 3));
    if (!resolvedMembershipEndsAt && paymentStatus) {
      formattedMember.paymentStatus = paymentStatus;
    }

    return {
      member: formattedMember,
      activationLink,
      temporaryPassword: existingUser ? null : plainPassword,
      existingUserReused: Boolean(existingUser),
    };
  }

  async function listStaff({ auth }) {
    const rows = await repo.listStaff(getTenantDbContext(auth));
    return rows.map((row) => ({
      id: row.id || row.user_id,
      fullName: row.full_name || row.fullName,
      email: row.email,
      role: row.role,
      shiftStatus: row.shift_status || row.shiftStatus || null,
      branchId: row.branch_id || row.branchId || null,
      activeClientsCount: Number(row.active_clients_count ?? row.activeClientsCount ?? 0),
    }));
  }

  async function listBranches({ auth }) {
    const branches = await repo.listBranches(getTenantDbContext(auth));
    return {
      branches,
      isMultiBranch: branches.length > 1,
    };
  }

  async function createBranch({ auth, name, code, address, timezone, isPrimary }) {
    const normalizedCode =
      code ||
      name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .slice(0, 20);
    return repo.createBranch(getTenantDbContext(auth), {
      name,
      code: normalizedCode,
      address,
      timezone,
      isPrimary,
    });
  }

  async function previewMembersImport({ auth, branchId, rows, csv }) {
    const rawRows = Array.isArray(rows) ? rows : parseCsvText(csv);
    if (rawRows.length === 0) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No se encontraron filas válidas para importar.',
      });
    }

    const sanitizedRows = [];
    const invalidRows = [];
    let formulasNeutralizedCount = 0;

    rawRows.forEach((rawRow, idx) => {
      const { row, neutralizedCount } = sanitizeImportRow(rawRow);
      formulasNeutralizedCount += neutralizedCount;

      if (!row.fullName || !row.nationalId) {
        invalidRows.push({
          rowIndex: idx + 1,
          reason: 'fullName y nationalId (cédula) son obligatorios.',
          raw: row,
        });
      } else {
        sanitizedRows.push(row);
      }
    });

    const nationalIds = sanitizedRows.map((r) => r.nationalId);
    const existingSet = await repo.findExistingNationalIds(getTenantDbContext(auth), nationalIds);

    const classifiedRows = sanitizedRows.map((row) => ({
      ...row,
      action: existingSet.has(row.nationalId) ? 'update' : 'create',
    }));

    const toCreateCount = classifiedRows.filter((r) => r.action === 'create').length;
    const toUpdateCount = classifiedRows.filter((r) => r.action === 'update').length;
    const previewId = `imp_${crypto.randomUUID()}`;

    importPreviews.set(previewId, {
      tenantId: auth.tenantId,
      branchId: branchId || auth.branchId || null,
      rows: classifiedRows,
      formulasNeutralizedCount,
      createdAt: Date.now(),
    });

    return {
      previewId,
      toCreateCount,
      toUpdateCount,
      invalidRows,
      formulasNeutralizedCount,
      rows: classifiedRows,
      aiUsed: false,
    };
  }

  async function commitMembersImport({ auth, previewId, rows, csv, branchId }) {
    let targetRows;
    let targetBranchId = branchId || auth.branchId || null;
    let formulasNeutralizedCount = 0;

    if (previewId) {
      const cached = importPreviews.get(previewId);
      if (!cached || cached.tenantId !== auth.tenantId) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Vista previa de importación no encontrada o expirada.',
        });
      }
      targetRows = cached.rows;
      targetBranchId = cached.branchId || targetBranchId;
      formulasNeutralizedCount = cached.formulasNeutralizedCount;
      importPreviews.delete(previewId);
    } else {
      const rawRows = Array.isArray(rows) ? rows : parseCsvText(csv);
      targetRows = [];
      for (const rawRow of rawRows) {
        const { row, neutralizedCount } = sanitizeImportRow(rawRow);
        formulasNeutralizedCount += neutralizedCount;
        if (row.fullName && row.nationalId) {
          targetRows.push(row);
        }
      }
    }

    if (!targetRows || targetRows.length === 0) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No hay filas válidas para confirmar la importación.',
      });
    }

    const result = await repo.upsertMembersBatch(getTenantDbContext(auth), {
      branchId: targetBranchId,
      rows: targetRows,
    });

    return {
      ...result,
      formulasNeutralizedCount,
      aiUsed: false,
    };
  }

  async function listPayments({ auth, branchId, status, clientProfileId }) {
    const payments = await repo.listPayments(getTenantDbContext(auth), {
      branchId,
      status,
      clientProfileId,
    });
    return {
      payments,
      aiUsed: false,
      paymentsAiCostUsd: 0,
    };
  }

  async function createPayment({
    auth,
    clientProfileId,
    branchId,
    amount,
    currency,
    paymentMethod,
    periodStart,
    periodEnd,
    graceDaysOverride,
    referenceCode,
    notes,
    recordType = 'membership',
  }) {
    if (periodEnd < periodStart) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'periodEnd debe ser mayor o igual a periodStart.',
      });
    }

    const payment = await repo.createPayment(getTenantDbContext(auth), {
      clientProfileId,
      branchId: branchId || auth.branchId || null,
      amount,
      currency,
      paymentMethod,
      periodStart,
      periodEnd,
      graceDaysOverride,
      referenceCode,
      notes,
      recordType,
      status: recordType === 'day_pass' ? 'day_pass_authorized' : 'paid',
    });

    return {
      payment,
      aiUsed: false,
      paymentsAiCostUsd: 0,
    };
  }

  async function voidPayment({ auth, paymentId, reason }) {
    const updated = await repo.voidPayment(getTenantDbContext(auth), {
      paymentId,
      reason,
    });
    if (!updated) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Registro de pago no encontrado.',
      });
    }
    return updated;
  }

  async function listMachineReports({ auth, branchId, status }) {
    return repo.listMachineReports(getTenantDbContext(auth), { branchId, status });
  }

  async function createOrVoteMachineReport({
    auth,
    branchId,
    machineKey,
    machineName,
    description,
    relatedExerciseIds,
  }) {
    const resolvedBranchId = branchId || auth.branchId;
    if (!resolvedBranchId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'branchId es obligatorio para reportar una máquina.',
      });
    }

    return repo.createOrVoteMachineReport(getTenantDbContext(auth), {
      branchId: resolvedBranchId,
      machineKey: machineKey.trim().toLowerCase(),
      machineName: machineName.trim(),
      description,
      relatedExerciseIds,
    }).then((result) => {
      publishMachineReportUpdate({
        tenantId: auth.tenantId,
        branchId: result?.report?.branch_id || resolvedBranchId,
        action: result?.action || 'updated',
        report: result?.report || null,
      });
      return result;
    });
  }

  async function updateMachineReportStatus({ auth, reportId, status }) {
    const ctx = getTenantDbContext(auth);
    const existing = await repo.findMachineReportById(ctx, reportId);
    if (!existing) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Reporte de máquina no encontrado.',
      });
    }

    const allowed = MACHINE_REPORT_TRANSITIONS[existing.status];
    if (existing.status !== status && (!allowed || !allowed.has(status))) {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: `No se puede cambiar el estado de "${existing.status}" a "${status}".`,
      });
    }

    return repo.updateMachineReportStatus(ctx, { reportId, status }).then((updated) => {
      publishMachineReportUpdate({
        tenantId: auth.tenantId,
        branchId: updated?.branch_id || existing.branch_id || null,
        action: 'status_updated',
        report: updated || null,
      });
      return updated;
    });
  }

  /**
   * Buzón Empresa y Denuncias Anónimas.
   * Si isAnonymous === true (o category === 'anonymous_conduct_report'),
   * elimina irreversiblemente sender_user_id, IP y user-agent antes de persistir.
   */
  async function submitInboxMessage({ auth, branchId, category, isAnonymous, subject, message }) {
    const forceAnonymous = Boolean(isAnonymous) || category === 'anonymous_conduct_report';

    const sanitizedPayload = {
      branchId: forceAnonymous ? null : branchId || auth.branchId || null,
      senderUserId: forceAnonymous ? null : auth.userId,
      category,
      isAnonymous: forceAnonymous,
      subject: subject || null,
      message,
      createdAt: forceAnonymous ? truncateTimestampToHour(new Date()) : new Date().toISOString(),
    };

    const created = await repo.insertInboxMessage(getTenantDbContext(auth), sanitizedPayload);

    return {
      id: created.id,
      category: created.category,
      isAnonymous: Boolean(created.is_anonymous),
      status: created.status,
      routedTo: forceAnonymous ? 'company_admin_only' : 'company_inbox',
      createdAt: created.created_at,
    };
  }

  async function listAnonymousInbox({ auth, branchId, status }) {
    const rows = await repo.listAnonymousInbox(getTenantDbContext(auth), { branchId, status });
    // Lista blanca estricta: jamás devuelve sender_user_id, IP ni user-agent.
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id || row.tenantId,
      branchId: row.branch_id ?? null,
      category: row.category,
      isAnonymous: true,
      subject: row.subject || null,
      message: row.message,
      status: row.status,
      createdAt: row.created_at || row.createdAt,
    }));
  }

  async function listEvents({ auth, branchId, activeOnly }) {
    return repo.listEvents(getTenantDbContext(auth), { branchId, activeOnly });
  }

  async function createEvent({
    auth,
    branchId,
    title,
    description,
    eventType,
    startsAt,
    endsAt,
    bannerStoragePath,
  }) {
    if (endsAt && new Date(endsAt).getTime() < new Date(startsAt).getTime()) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'endsAt debe ser mayor o igual a startsAt.',
      });
    }

    const event = await repo.createEvent(getTenantDbContext(auth), {
      branchId: branchId || null,
      title,
      description,
      eventType,
      startsAt,
      endsAt,
      bannerStoragePath,
    });

    publishEventUpdate({
      tenantId: auth.tenantId,
      branchId: event?.branch_id || branchId || null,
      action: 'created',
      event,
    });

    return event;
  }

  async function reassignStaffPortfolio({
    auth,
    fromTrainerId,
    toTrainerId,
    mode,
    clientProfileIds,
    endsAt,
  }) {
    if (fromTrainerId === toTrainerId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'El entrenador origen y destino deben ser distintos.',
      });
    }
    if (mode === 'temporary' && !endsAt) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'Las reasignaciones temporales requieren fecha endsAt.',
      });
    }

    const reassignedIds = await repo.reassignPortfolio(getTenantDbContext(auth), {
      fromTrainerId,
      toTrainerId,
      clientProfileIds,
    });

    return {
      reassignedCount: reassignedIds.length,
      reassignedClientProfileIds: reassignedIds,
      fromTrainerId,
      toTrainerId,
      mode,
      endsAt: mode === 'temporary' ? endsAt : null,
      privateNotesTransferred: false,
      portabilityConsentReset: true,
    };
  }

  return {
    listMembers,
    createMember,
    listStaff,
    listBranches,
    createBranch,
    previewMembersImport,
    commitMembersImport,
    listPayments,
    createPayment,
    voidPayment,
    listMachineReports,
    createOrVoteMachineReport,
    updateMachineReportStatus,
    submitInboxMessage,
    listAnonymousInbox,
    listEvents,
    createEvent,
    reassignStaffPortfolio,
  };
}

const defaultCompanyService = createCompanyService();

module.exports = {
  sanitizeCsvCell,
  parseCsvText,
  createPgCompanyRepository,
  createCompanyService,
  defaultCompanyService,
};

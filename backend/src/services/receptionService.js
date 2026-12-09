const { env } = require('../config/env');
const { withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const qrTokens = require('../utils/qrTokens');
const { getTenantDbContext } = require('../middlewares/auth');
const { publishFloorUpdate } = require('../realtime/broadcaster');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcDateOnly(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function getQrMasterSecret(config = env) {
  if (config.QR_HMAC_MASTER_SECRET && config.QR_HMAC_MASTER_SECRET.length >= 16) {
    return config.QR_HMAC_MASTER_SECRET;
  }
  if (config.IS_PRODUCTION) {
    throw new ErrorAplicacion({
      statusCode: 500,
      codigo: ERROR_CODES.ERROR_INTERNO,
      mensaje: 'QR_HMAC_MASTER_SECRET no configurado en producción.',
    });
  }
  return 'sem-dev-qr-hmac-master-secret-32chars';
}

/**
 * Calcula determinísticamente el semáforo de pagos (100 % manual, SIN IA):
 * - day_pass: pase diario autorizado hoy
 * - green: cuota pagada vigente (today <= period_end)
 * - amber_grace: vencido dentro de los días de gracia configurados (1–3 días)
 * - terracotta_overdue: vencido fuera de gracia o sin pagos
 */
function computePaymentSemaphore({ latestPayment, tenantGraceDays = 3, now = new Date() }) {
  const todayUtc = toUtcDateOnly(now);

  if (!latestPayment || latestPayment.status === 'voided') {
    return {
      paymentSemaphore: 'terracotta_overdue',
      graceDaysRemaining: 0,
      accessAllowed: false,
    };
  }

  const periodEndUtc = toUtcDateOnly(latestPayment.period_end || latestPayment.periodEnd);

  if (
    (latestPayment.record_type === 'day_pass' || latestPayment.status === 'day_pass_authorized') &&
    todayUtc.getTime() <= periodEndUtc.getTime()
  ) {
    return {
      paymentSemaphore: 'day_pass',
      graceDaysRemaining: 0,
      accessAllowed: true,
    };
  }

  if (latestPayment.status === 'paid' && todayUtc.getTime() <= periodEndUtc.getTime()) {
    return {
      paymentSemaphore: 'green',
      graceDaysRemaining: null,
      accessAllowed: true,
    };
  }

  const graceDays =
    latestPayment.grace_days_override !== null && latestPayment.grace_days_override !== undefined
      ? Number(latestPayment.grace_days_override)
      : Number(tenantGraceDays ?? 3);

  const overdueDays = Math.floor((todayUtc.getTime() - periodEndUtc.getTime()) / MS_PER_DAY);

  if (latestPayment.status === 'paid' && overdueDays > 0 && overdueDays <= graceDays) {
    return {
      paymentSemaphore: 'amber_grace',
      graceDaysRemaining: Math.max(0, graceDays - overdueDays),
      accessAllowed: true,
    };
  }

  return {
    paymentSemaphore: 'terracotta_overdue',
    graceDaysRemaining: 0,
    accessAllowed: false,
  };
}

function createPgReceptionRepository() {
  return {
    async findTenantSettings(ctx) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, grace_days, currency, status FROM public.tenants WHERE id = $1 LIMIT 1`,
          [ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async findClientByUserId(ctx, userId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.user_id = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, userId]
        );
        return rows[0] || null;
      });
    },

    async findClientByProfileId(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.id = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async findClientByNationalId(ctx, nationalId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.national_id = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, nationalId]
        );
        return rows[0] || null;
      });
    },

    async findClientByBiometricRef(ctx, biometricRef) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.biometric_template_ref = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, biometricRef]
        );
        return rows[0] || null;
      });
    },

    async findLatestPayment(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, record_type, amount, currency, period_start, period_end,
                  grace_days_override, status, paid_at
             FROM public.memberships_payments
            WHERE tenant_id = $1 AND client_profile_id = $2 AND status <> 'voided'
            ORDER BY period_end DESC, created_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async insertAttendanceLog(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.attendance_logs
             (tenant_id, branch_id, user_id, client_profile_id, scanned_by_user_id,
              user_role, check_in_method, payment_semaphore, checked_in_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id, tenant_id, branch_id, user_id, client_profile_id, check_in_method,
                     payment_semaphore, checked_in_at, expires_at`,
          [
            ctx.tenantId,
            data.branchId,
            data.userId,
            data.clientProfileId || null,
            ctx.userId || null,
            data.userRole || 'client',
            data.checkInMethod,
            data.paymentSemaphore,
            data.checkedInAt,
            data.expiresAt,
          ]
        );

        if (data.clientProfileId) {
          await client.query(
            `UPDATE public.client_profiles
                SET last_attendance_at = $2
              WHERE id = $1`,
            [data.clientProfileId, data.checkedInAt]
          );
        }

        return rows[0];
      });
    },

    async insertManualPayment(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.memberships_payments
             (tenant_id, branch_id, client_profile_id, recorded_by_user_id, record_type,
              amount, currency, payment_method, reference_code, period_start, period_end,
              grace_days_override, status, notes, paid_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
           RETURNING id, tenant_id, branch_id, client_profile_id, record_type, amount, currency,
                     payment_method, reference_code, period_start, period_end, grace_days_override,
                     status, notes, paid_at`,
          [
            ctx.tenantId,
            data.branchId || ctx.branchId || null,
            data.clientProfileId,
            data.recordedByUserId,
            data.recordType,
            data.amount,
            data.currency,
            data.paymentMethod,
            data.referenceCode || null,
            data.periodStart,
            data.periodEnd,
            data.graceDaysOverride ?? null,
            data.status,
            data.notes || null,
          ]
        );
        return rows[0];
      });
    },
  };
}

function createReceptionService({
  repo = createPgReceptionRepository(),
  config = env,
  nowFn = () => Date.now(),
} = {}) {
  const usedQrSteps = new Map();

  async function checkIn({
    auth,
    method,
    qrToken,
    nationalId,
    biometricExternalId,
    clientProfileId,
    branchId,
  }) {
    const ctx = getTenantDbContext(auth);
    const nowMs = nowFn();
    let member = null;
    let qrDedupKey = null;

    if (method === 'qr_hmac') {
      const verification = qrTokens.verifyAttendanceQrToken(qrToken, {
        secret: getQrMasterSecret(config),
        expectedTenantId: auth.tenantId,
        nowMs,
      });

      if (!verification.valid) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo:
            verification.code === qrTokens.QR_ERROR_CODES.QR_TYPE_MISMATCH
              ? qrTokens.QR_ERROR_CODES.QR_TYPE_MISMATCH
              : ERROR_CODES.QR_EXPIRADO_O_INVALIDO,
          mensaje: verification.reason,
        });
      }

      if (usedQrSteps.has(verification.dedupKey)) {
        throw new ErrorAplicacion({
          statusCode: 409,
          codigo: ERROR_CODES.DUPLICADO,
          mensaje: 'Este código QR de entrada ya fue registrado en la ventana actual.',
        });
      }

      member = await repo.findClientByUserId(ctx, verification.userId);
      if (!member) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Cliente no encontrado en este gimnasio.',
        });
      }
      qrDedupKey = verification.dedupKey;
    } else if (method === 'national_id') {
      member = await repo.findClientByNationalId(ctx, nationalId);
      if (!member) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'No existe ningún miembro con esa cédula en este gimnasio.',
        });
      }
    } else if (method === 'fingerprint_adapter') {
      member = await repo.findClientByBiometricRef(ctx, biometricExternalId);
      if (!member) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Referencia biométrica no asociada a ningún miembro activo.',
        });
      }
    } else if (method === 'trainer_scanner') {
      if (auth.isKiosk || !['trainer', 'company_admin', 'branch_manager', 'receptionist'].includes(auth.role)) {
        throw new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'El método trainer_scanner requiere sesión de personal autorizado.',
        });
      }
      if (clientProfileId && typeof repo.findClientByProfileId === 'function') {
        member = await repo.findClientByProfileId(ctx, clientProfileId);
      } else if (nationalId) {
        member = await repo.findClientByNationalId(ctx, nationalId);
      }
      if (!member) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Cliente no encontrado en este gimnasio.',
        });
      }
    } else {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: `Método de check-in no soportado: "${method}".`,
      });
    }

    const resolvedBranchId = branchId || auth.branchId || member?.home_branch_id || null;
    if (!resolvedBranchId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'branchId es obligatorio para registrar asistencia.',
      });
    }

    const tenantSettings = await repo.findTenantSettings(ctx);
    const latestPayment = await repo.findLatestPayment(ctx, member.client_profile_id);
    const semaphore = computePaymentSemaphore({
      latestPayment,
      tenantGraceDays: tenantSettings?.grace_days ?? 3,
      now: new Date(nowMs),
    });

    const ttlMinutes = Number(config.PRESENCE_TTL_MINUTES || 180);
    const checkedInAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ttlMinutes * 60 * 1000).toISOString();
    const memberSummary = {
      clientProfileId: member.client_profile_id,
      userId: member.user_id,
      fullName: member.full_name,
      nationalId: member.national_id,
      avatarStoragePath: member.avatar_storage_path || null,
      assignedTrainerId: member.assigned_trainer_id || null,
    };

    // Membresía vencida (terracota): no se registra asistencia ni se publica
    // presencia en sala. Recepción debe cobrar o autorizar un pase diario.
    if (!semaphore.accessAllowed) {
      return {
        attendanceId: null,
        entryGranted: false,
        branchId: resolvedBranchId,
        checkInMethod: method,
        memberSummary,
        paymentSemaphore: semaphore.paymentSemaphore,
        graceDaysRemaining: semaphore.graceDaysRemaining,
        accessAllowed: false,
        checkedInAt: null,
        expiresAt: null,
        ttlMinutes,
        reason: 'MEMBRESIA_VENCIDA',
        message: 'La membresía está vencida. Registra el pago o autoriza un pase por hoy.',
      };
    }

    const attendance = await repo.insertAttendanceLog(ctx, {
      branchId: resolvedBranchId,
      userId: member.user_id,
      clientProfileId: member.client_profile_id,
      userRole: 'client',
      checkInMethod: method,
      paymentSemaphore: semaphore.paymentSemaphore,
      checkedInAt,
      expiresAt,
    });

    // El token QR se marca como usado solo cuando la asistencia queda registrada.
    // Así, si la membresía estaba vencida y recepción cobra al instante, el mismo
    // token puede reintentarse para conceder el acceso.
    if (qrDedupKey) {
      usedQrSteps.set(qrDedupKey, nowMs);
    }

    publishFloorUpdate({
      tenantId: ctx.tenantId,
      branchId: resolvedBranchId,
      action: 'checked_in',
      presence: {
        id: attendance.id,
        attendanceId: attendance.id,
        clientProfileId: member.client_profile_id,
        userId: member.user_id,
        clientName: member.full_name,
        paymentSemaphore: semaphore.paymentSemaphore,
        checkInMethod: method,
        checkedInAt,
        expiresAt,
      },
    });

    return {
      attendanceId: attendance.id,
      entryGranted: true,
      branchId: resolvedBranchId,
      checkInMethod: method,
      memberSummary,
      paymentSemaphore: semaphore.paymentSemaphore,
      graceDaysRemaining: semaphore.graceDaysRemaining,
      accessAllowed: true,
      checkedInAt,
      expiresAt,
      ttlMinutes,
    };
  }

  async function generateEntryQr({ auth }) {
    const ctx = getTenantDbContext(auth);
    const member = await repo.findClientByUserId(ctx, auth.userId);
    if (!member) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado en este gimnasio.',
      });
    }

    const branchId = ctx.branchId || member.home_branch_id || null;
    if (!branchId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No hay una sede activa para generar el QR de entrada.',
      });
    }

    const generated = qrTokens.generateAttendanceQrToken({
      tenantId: ctx.tenantId,
      userId: member.user_id,
      branchId,
      secret: getQrMasterSecret(config),
      nowMs: nowFn(),
    });

    return {
      ...generated,
      clientName: member.full_name,
      branchId,
    };
  }

  async function createDayPass({ auth, clientProfileId, branchId, amount = 0, currency = 'CRC', paymentMethod = 'cash', notes }) {
    const ctx = getTenantDbContext(auth);
    const todayStr = new Date(nowFn()).toISOString().slice(0, 10);

    const record = await repo.insertManualPayment(ctx, {
      clientProfileId,
      branchId: branchId || auth.branchId || null,
      recordedByUserId: auth.scope === 'kiosk:reception' ? null : auth.userId,
      recordType: 'day_pass',
      amount,
      currency,
      paymentMethod,
      periodStart: todayStr,
      periodEnd: todayStr,
      status: 'day_pass_authorized',
      notes: notes || 'Pase diario autorizado en recepción',
    });

    return {
      dayPass: record,
      validForDate: todayStr,
      accessGranted: true,
      aiUsed: false,
      paymentsAiCostUsd: 0,
    };
  }

  async function createManualPayment({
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
  }) {
    if (periodEnd < periodStart) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'periodEnd debe ser mayor o igual a periodStart.',
      });
    }

    const record = await repo.insertManualPayment(getTenantDbContext(auth), {
      clientProfileId,
      branchId: branchId || auth.branchId || null,
      recordedByUserId: auth.scope === 'kiosk:reception' ? null : auth.userId,
      recordType: 'membership',
      amount,
      currency,
      paymentMethod,
      referenceCode,
      periodStart,
      periodEnd,
      graceDaysOverride,
      status: 'paid',
      notes,
    });

    return {
      payment: record,
      paymentSemaphore: 'green',
      aiUsed: false,
      paymentsAiCostUsd: 0,
    };
  }

  return {
    checkIn,
    generateEntryQr,
    createDayPass,
    createManualPayment,
    clearDedupCache: () => usedQrSteps.clear(),
  };
}

const defaultReceptionService = createReceptionService();

module.exports = {
  computePaymentSemaphore,
  getQrMasterSecret,
  createPgReceptionRepository,
  createReceptionService,
  defaultReceptionService,
};

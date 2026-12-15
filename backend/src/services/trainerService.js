const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { env } = require('../config/env');
const { withTenantTransaction } = require('../db/pool');
const { getTenantDbContext } = require('../middlewares/auth');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const qrTokens = require('../utils/qrTokens');
const { publishQueueUpdate } = require('../realtime/broadcaster');

const MICRO_STAMP_MAP = Object.freeze({
  mastered: 'technique_mastered',
  technique_mastered: 'technique_mastered',
  posture_corrected: 'posture_corrected',
  pain_persists: 'persisting_discomfort',
  persisting_discomfort: 'persisting_discomfort',
});

function normalizeMicroStamp(raw, { required = false } = {}) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    if (required) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'microStamp es obligatorio.',
      });
    }
    return null;
  }
  const key = String(raw).trim();
  const mapped = MICRO_STAMP_MAP[key];
  if (!mapped) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: `Micro-sello inválido: "${key}".`,
    });
  }
  return mapped;
}

function formatQueueCall(row) {
  return {
    callId: row.id,
    id: row.id,
    status: row.status === 'waiting' ? 'queued' : row.status,
    rawStatus: row.status,
    branchId: row.branch_id || null,
    clientProfileId: row.client_profile_id || null,
    clientUserId: row.client_user_id || null,
    clientName: row.client_name || 'Cliente',
    exerciseName: row.exercise_name_es || row.exercise_name_en || row.exerciseName || null,
    machineLabel: row.machine_or_zone_label || row.machineLabel || null,
    precautionSnapshot: row.precaution_snapshot || null,
    claimedByTrainerId: row.claimed_by_trainer_id || null,
    resolvedByTrainerId: row.resolved_by_trainer_id || null,
    microStamp: row.micro_stamp || null,
    claimedAt: row.claimed_at || null,
    resolvedAt: row.resolved_at || null,
    createdAt: row.created_at,
  };
}

const { createPgTrainerRepository } = require('../models/trainerModel');

function derivePrecautionSnapshot(medicalFlags) {
  if (!medicalFlags || typeof medicalFlags !== 'object') return null;
  const flagged = Object.entries(medicalFlags)
    .filter(([, value]) => value === true || (typeof value === 'string' && value.trim() !== ''))
    .map(([key]) => key.replace(/_/g, ' '));
  return flagged.length > 0 ? flagged.slice(0, 2).join(' · ') : null;
}

function createTrainerService({ repo = createPgTrainerRepository() } = {}) {
  async function getQueue({ auth }) {
    const rows = await repo.listFloorQueue(getTenantDbContext(auth), { role: auth.role });
    return rows.map(formatQueueCall);
  }

  async function createClientTrainerCall({ auth, sessionId = null }) {
    const ctx = getTenantDbContext(auth);
    const context = await repo.findClientCallContext(ctx, {
      userId: auth.userId,
      sessionId,
    });
    if (!context?.profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado en este gimnasio.',
      });
    }

    const { profile, session } = context;
    const existing = await repo.findActiveClientCall(ctx, {
      clientProfileId: profile.client_profile_id,
    });
    if (existing) {
      return formatQueueCall(existing);
    }

    const branchId = ctx.branchId || profile.home_branch_id;
    if (!branchId) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'No hay una sede activa para publicar el llamado.',
      });
    }

    const created = await repo.createClientQueueCall(ctx, {
      branchId,
      clientProfileId: profile.client_profile_id,
      workoutSessionId: session?.id || null,
      activeExerciseId: session?.exercise_id || null,
      machineOrZoneLabel: session?.exercise_name_es || session?.exercise_name_en || null,
      precautionSnapshot: derivePrecautionSnapshot(profile.medical_flags_json),
    });

    const call = {
      ...formatQueueCall(created.row),
      position: created.position,
    };
    publishQueueUpdate({
      tenantId: ctx.tenantId,
      branchId,
      action: 'enqueued',
      call,
      clientUserId: profile.user_id,
    });
    return call;
  }

  async function getActiveClientTrainerCall({ auth }) {
    const ctx = getTenantDbContext(auth);
    const context = await repo.findClientCallContext(ctx, {
      userId: auth.userId,
      sessionId: null,
    });
    if (!context?.profile) return null;
    const row = await repo.findActiveClientCall(ctx, {
      clientProfileId: context.profile.client_profile_id,
    });
    return row ? formatQueueCall(row) : null;
  }

  async function cancelClientTrainerCall({ auth, callId }) {
    const ctx = getTenantDbContext(auth);
    const context = await repo.findClientCallContext(ctx, {
      userId: auth.userId,
      sessionId: null,
    });
    if (!context?.profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado en este gimnasio.',
      });
    }

    const cancelled = await repo.cancelClientQueueCall(ctx, {
      callId,
      clientProfileId: context.profile.client_profile_id,
    });
    if (!cancelled) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'El llamado ya no está activo o no te pertenece.',
      });
    }

    const call = {
      callId: cancelled.id,
      id: cancelled.id,
      branchId: cancelled.branch_id,
      clientProfileId: cancelled.client_profile_id,
      clientUserId: context.profile.user_id,
      status: 'cancelled',
      rawStatus: 'cancelled',
    };
    publishQueueUpdate({
      tenantId: ctx.tenantId,
      branchId: cancelled.branch_id,
      action: 'cancelled',
      call,
      clientUserId: context.profile.user_id,
    });
    return call;
  }

  async function getLiveFloor({ auth }) {
    const rows = await repo.listLiveFloorPresence(getTenantDbContext(auth), { role: auth.role });
    const latestByClient = new Map();
    for (const row of rows) {
      const key = row.client_profile_id || row.user_id || row.id;
      if (!latestByClient.has(key)) latestByClient.set(key, row);
    }
    const items = [...latestByClient.values()].map((row) => ({
      id: row.id,
      clientProfileId: row.client_profile_id || null,
      userId: row.user_id || null,
      clientName: row.client_name || 'Cliente',
      paymentSemaphore: row.payment_semaphore || null,
      checkedInAt: row.checked_in_at,
      expiresAt: row.expires_at || null,
    }));
    return {
      activeInFloor: items,
      items,
      activeCount: items.length,
    };
  }

  async function createClient({ auth, payload }) {
    const ctx = getTenantDbContext(auth);
    const fullName = String(payload.fullName || '').trim();
    const rawContact = String(payload.contact || '').trim();
    const emailCandidate =
      String(payload.email || '').trim() ||
      (rawContact.includes('@') ? rawContact : '') ||
      String(payload.username || '').trim();
    const slugBase = fullName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'cliente';
    const email = (
      emailCandidate.includes('@')
        ? emailCandidate
        : `${slugBase}.${crypto.randomBytes(2).toString('hex')}@sem.fit`
    ).toLowerCase();
    const phone =
      String(payload.phone || '').trim() ||
      (!rawContact.includes('@') && rawContact ? rawContact : null);
    const nationalId =
      String(payload.nationalId || payload.cedula || '').trim() ||
      `SEM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const temporaryPassword =
      String(payload.temporaryPassword || '').trim() ||
      `SEM-${Math.floor(1000 + Math.random() * 9000)}-S`;

    const tempPasswordHash = await bcrypt.hash(temporaryPassword, 10);
    const invite = qrTokens.generatePwaInviteToken();

    const computedAge = (() => {
      if (!payload.birthDate) return null;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(payload.birthDate).trim());
      if (!m) return null;
      const hoy = new Date();
      let anos = hoy.getUTCFullYear() - Number(m[1]);
      const mesDiff = hoy.getUTCMonth() + 1 - Number(m[2]);
      if (mesDiff < 0 || (mesDiff === 0 && hoy.getUTCDate() < Number(m[3]))) anos -= 1;
      return anos >= 1 && anos <= 120 ? anos : null;
    })();

    const { user, profile } = await repo.createTrainerClient(ctx, {
      fullName,
      email,
      phone,
      nationalId,
      primaryGoal: String(payload.primaryGoal || payload.goalText || 'Acondicionamiento general').trim(),
      birthDate: payload.birthDate || null,
      age:
        computedAge !== null
          ? computedAge
          : payload.age !== undefined && payload.age !== null && payload.age !== ''
            ? Number(payload.age)
            : null,
      biologicalSex: payload.biologicalSex || null,
      emergencyPhone: payload.emergencyPhone ? String(payload.emergencyPhone).trim() : null,
      tempPasswordHash,
      inviteTokenHash: invite.tokenHash,
      inviteExpiresAt: invite.expiresAt,
    });

    const origin = (env.FRONTEND_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');
    const activationUrl = `${origin}/activar/${encodeURIComponent(invite.token)}`;

    return {
      id: profile.id,
      clientProfileId: profile.id,
      userId: user.id,
      fullName: user.full_name,
      email: user.email,
      username: user.email,
      nationalId: profile.national_id,
      phone: user.phone || phone || null,
      birthDate: profile.birth_date ? String(profile.birth_date).slice(0, 10) : null,
      age: profile.age ?? null,
      biologicalSex: profile.biological_sex || null,
      emergencyPhone: profile.emergency_phone || null,
      primaryGoal: profile.primary_goal,
      onboardingState: profile.onboarding_state,
      appState: profile.onboarding_state,
      temporaryPassword,
      password: temporaryPassword,
      activationToken: invite.token,
      activationUrl,
      expiresAt: invite.expiresAt,
    };
  }

  async function listClients({ auth }) {
    const rows = await repo.listTrainerClients(getTenantDbContext(auth), { role: auth.role });
    return rows.map((row) => {
      const fullName = row.full_name || row.fullName || 'Cliente';
      const appState = row.has_approved_mesocycle ? 'active' : 'day_zero';
      return {
        id: row.id,
        userId: row.user_id,
        fullName,
        name: fullName,
        email: row.email || null,
        phone: row.phone || null,
        nationalId: row.national_id || null,
        birthDate: row.birth_date ? String(row.birth_date).slice(0, 10) : null,
        age: row.age !== undefined && row.age !== null ? Number(row.age) : null,
        biologicalSex: row.biological_sex || null,
        emergencyPhone: row.emergency_phone || null,
        paymentStatus: row.latest_payment_status || 'pending',
        appState,
        assignedTrainerId: row.assigned_trainer_id || null,
        lastAttendanceAt: row.last_attendance_at || null,
        primaryGoal: row.primary_goal || null,
      };
    });
  }

  async function getInbox({ auth }) {
    const { mesoRows = [], absenceRows = [] } = await repo.listInboxItems(
      getTenantDbContext(auth),
      { role: auth.role }
    );

    const items = [];

    for (const m of mesoRows) {
      if (m.approval_status === 'ai_proposal') {
        items.push({
          id: m.id,
          type: 'ai_proposal',
          title: m.title || 'Propuesta IA pendiente',
          clientProfileId: m.client_profile_id,
          clientName: m.client_name || 'Cliente',
          status: m.approval_status,
          createdAt: m.created_at,
        });
      } else {
        items.push({
          id: `renewal-${m.id}`,
          mesocycleId: m.id,
          type: 'cycle_renewal',
          title: `Renovación próxima: ${m.title}`,
          clientProfileId: m.client_profile_id,
          clientName: m.client_name || 'Cliente',
          status: 'pending',
          endDate: m.end_date || null,
          createdAt: m.cycle_alert_shown_at || m.updated_at || m.created_at,
        });
      }
    }

    for (const a of absenceRows) {
      items.push({
        id: `absence-${a.client_profile_id}`,
        type: 'absence_alert',
        title: 'Ausencia prolongada (+21 días)',
        clientProfileId: a.client_profile_id,
        clientName: a.client_name || 'Cliente',
        status: 'pending',
        createdAt: a.absence_alert_sent_at || a.last_attendance_at,
      });
    }

    items.sort((x, y) => new Date(y.createdAt || 0).getTime() - new Date(x.createdAt || 0).getTime());
    return items;
  }

  async function listAppointments({ auth, from = null, to = null }) {
    const rows = await repo.listTrainerAppointments(getTenantDbContext(auth), {
      role: auth.role,
      from,
      to,
    });
    return rows.map((row) => ({
      id: row.id,
      clientProfileId: row.client_profile_id,
      clientName: row.client_name || 'Cliente',
      appointmentType: row.appointment_type,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      notes: row.notes || null,
    }));
  }

  async function createAppointment({ auth, payload }) {
    const row = await repo.createTrainerAppointment(getTenantDbContext(auth), payload);
    return { id: row.id, clientProfileId: row.client_profile_id, appointmentType: row.appointment_type,
      startsAt: row.starts_at, endsAt: row.ends_at, status: row.status, notes: row.notes || null };
  }

  async function getClientProfile({ auth, clientId }) {
    const ctx = getTenantDbContext(auth);
    const data = await repo.findClientFullProfile(ctx, { clientId, role: auth.role });
    if (!data || !data.profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Cliente no encontrado.',
      });
    }

    const { profile, mesocycles = [], anthropometry = [], physicalTests = [], inbody = [] } = data;
    if (auth.role === 'trainer' && profile.assigned_trainer_id !== auth.userId) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el entrenador titular asignado puede acceder a este expediente.',
      });
    }

    const isCompanyAdmin = auth.role === 'company_admin';
    const hasApprovedMesocycle = mesocycles.some((m) => m.approval_status === 'approved_by_trainer');
    const appState =
      hasApprovedMesocycle || profile.onboarding_state === 'active' ? 'active' : 'day_zero';

    return {
      id: profile.id,
      userId: profile.user_id,
      fullName: profile.full_name,
      email: profile.email || null,
      phone: profile.phone || null,
      nationalId: profile.national_id || null,
      paymentStatus: profile.latest_payment_status || 'pending',
      onboardingState: profile.onboarding_state,
      appState,
      assignedTrainerId: profile.assigned_trainer_id || null,
      primaryGoal: profile.primary_goal || null,
      medicalFlags: profile.medical_flags_json || {},
      anthropometry: isCompanyAdmin
        ? []
        : anthropometry.map((a) => ({
            id: a.id,
            captureMode: a.capture_mode,
            heightCm: a.height_cm !== null && a.height_cm !== undefined ? Number(a.height_cm) : null,
            leverLowerVsUpper: a.lever_lower_vs_upper || null,
            leverArmsVsTorso: a.lever_arms_vs_torso || null,
            leverNeckProfile: a.lever_neck_profile || null,
            asymmetryNotes: a.asymmetry_notes || null,
            measurementsCm: a.measurements_cm || {},
            derivedLeverTags: a.derived_lever_tags || [],
            recordedAt: a.recorded_at,
          })),
      physicalTests: isCompanyAdmin
        ? []
        : physicalTests.map((t) => ({
            id: t.id,
            testCategory: t.test_category,
            status: t.status,
            results: t.results_json || {},
            computedMetrics: t.computed_metrics_json || {},
            jointFlags: t.joint_flags_json || [],
            evaluatedAt: t.evaluated_at || null,
            createdAt: t.created_at,
          })),
      inbody: isCompanyAdmin
        ? []
        : inbody.map((ib) => ({
            id: ib.id,
            sourceMode: ib.source_mode,
            weightLb: ib.weight_lb !== null && ib.weight_lb !== undefined ? Number(ib.weight_lb) : null,
            bodyFatPct: ib.body_fat_pct !== null && ib.body_fat_pct !== undefined ? Number(ib.body_fat_pct) : null,
            skeletalMuscleLb:
              ib.skeletal_muscle_lb !== null && ib.skeletal_muscle_lb !== undefined
                ? Number(ib.skeletal_muscle_lb)
                : null,
            totalMuscleLb:
              ib.total_muscle_lb !== null && ib.total_muscle_lb !== undefined
                ? Number(ib.total_muscle_lb)
                : null,
            boneMassLb: ib.bone_mass_lb !== null && ib.bone_mass_lb !== undefined ? Number(ib.bone_mass_lb) : null,
            bodyWaterPct: ib.body_water_pct !== null && ib.body_water_pct !== undefined ? Number(ib.body_water_pct) : null,
            proteinPct: ib.protein_pct !== null && ib.protein_pct !== undefined ? Number(ib.protein_pct) : null,
            visceralFatLevel: ib.visceral_fat_level ?? null,
            bmrKcal: ib.bmr_kcal ?? null,
            extendedMetrics: ib.extended_metrics_json || {},
            clinicalConditionsNote: ib.clinical_conditions_note || null,
            measuredAt: ib.measured_at,
          })),
      mesocycles: mesocycles.map((m) => ({
        id: m.id,
        title: m.title,
        phase: m.phase,
        approvalStatus: m.approval_status,
        durationWeeks: m.duration_weeks,
        originType: m.origin_type,
        startDate: m.start_date || null,
        endDate: m.end_date || null,
        approvedAt: m.approved_at || null,
        createdAt: m.created_at,
      })),
      privateNotesCount: isCompanyAdmin ? 0 : Number(data.privateNotesCount || 0),
    };
  }

  function handleQueueResult(res) {
    if (!res || res.reason === 'not_found') {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Llamado en cola no encontrado.',
      });
    }
    if (res.reason === 'forbidden') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el entrenador que tomó el llamado puede realizar esta acción.',
      });
    }
    if (res.reason === 'conflict') {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: res.message || 'Este llamado ya fue tomado por otro entrenador o cerrado.',
      });
    }
    return formatQueueCall(res.row);
  }

  async function claimQueueCall({ auth, callId }) {
    const ctx = getTenantDbContext(auth);
    const res = await repo.claimQueueCall(ctx, { callId });
    const call = handleQueueResult(res);
    publishQueueUpdate({
      tenantId: ctx.tenantId,
      branchId: call.branchId || ctx.branchId,
      action: 'claimed',
      call,
      clientUserId: call.clientUserId,
    });
    return call;
  }

  async function releaseQueueCall({ auth, callId, targetTrainerId }) {
    const ctx = getTenantDbContext(auth);
    const res = await repo.releaseQueueCall(ctx, {
      callId,
      role: auth.role,
      targetTrainerId: targetTrainerId || null,
    });
    const call = handleQueueResult(res);
    publishQueueUpdate({
      tenantId: ctx.tenantId,
      branchId: call.branchId || ctx.branchId,
      action: 'released',
      call,
      clientUserId: call.clientUserId,
    });
    return call;
  }

  async function completeQueueCall({ auth, callId, microStamp }) {
    const normalized = normalizeMicroStamp(microStamp, { required: false });
    const ctx = getTenantDbContext(auth);
    const res = await repo.completeQueueCall(ctx, {
      callId,
      microStamp: normalized,
    });
    const call = handleQueueResult(res);
    publishQueueUpdate({
      tenantId: ctx.tenantId,
      branchId: call.branchId || ctx.branchId,
      action: 'completed',
      call,
      clientUserId: call.clientUserId,
    });
    return call;
  }

  async function stampQueueCall({ auth, callId, microStamp }) {
    const normalized = normalizeMicroStamp(microStamp, { required: true });
    const ctx = getTenantDbContext(auth);
    const res = await repo.stampQueueCall(ctx, {
      callId,
      microStamp: normalized,
    });
    const call = handleQueueResult(res);
    publishQueueUpdate({
      tenantId: ctx.tenantId,
      branchId: call.branchId || ctx.branchId,
      action: 'stamped',
      call,
      clientUserId: call.clientUserId,
    });
    return call;
  }

  return {
    getQueue,
    createClientTrainerCall,
    getActiveClientTrainerCall,
    cancelClientTrainerCall,
    getLiveFloor,
    listClients,
    createClient,
    getClientProfile,
    claimQueueCall,
    releaseQueueCall,
    completeQueueCall,
    stampQueueCall,
    getInbox,
    listAppointments,
    createAppointment,
  };
}

const defaultTrainerService = createTrainerService();

module.exports = {
  MICRO_STAMP_MAP,
  normalizeMicroStamp,
  createPgTrainerRepository,
  createTrainerService,
  defaultTrainerService,
};

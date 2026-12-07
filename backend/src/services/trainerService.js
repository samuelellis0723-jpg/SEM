const { withTenantTransaction } = require('../db/pool');
const { getTenantDbContext } = require('../middlewares/auth');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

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
    clientProfileId: row.client_profile_id || null,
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

function createPgTrainerRepository() {
  return {
    async listFloorQueue(ctx, { role }) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = [
          'q.tenant_id = $1',
          "q.status IN ('waiting', 'claimed')",
        ];
        const params = [ctx.tenantId];

        if (role !== 'company_admin' && ctx.branchId) {
          params.push(ctx.branchId);
          conditions.push(`q.branch_id = $${params.length}`);
        }

        const { rows } = await client.query(
          `SELECT q.id,
                  q.branch_id,
                  q.client_profile_id,
                  q.workout_session_id,
                  q.active_exercise_id,
                  q.claimed_by_trainer_id,
                  q.machine_or_zone_label,
                  q.precaution_snapshot,
                  q.status,
                  q.claimed_at,
                  q.created_at,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp
               ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u
               ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex
               ON ex.id = q.active_exercise_id
            WHERE ${conditions.join(' AND ')}
            ORDER BY q.created_at ASC`,
          params
        );
        return rows;
      });
    },

    async listLiveFloorPresence(ctx, { role }) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = [
          'al.tenant_id = $1',
          "al.user_role = 'client'",
          'al.checked_out_at IS NULL',
          'al.expires_at > now()',
        ];
        const params = [ctx.tenantId];

        if (role !== 'company_admin' && ctx.branchId) {
          params.push(ctx.branchId);
          conditions.push(`al.branch_id = $${params.length}`);
        }

        const { rows } = await client.query(
          `SELECT al.id,
                  al.branch_id,
                  al.user_id,
                  al.client_profile_id,
                  al.payment_semaphore,
                  al.check_in_method,
                  al.checked_in_at,
                  al.expires_at,
                  u.full_name AS client_name
             FROM public.attendance_logs al
             LEFT JOIN public.users u
               ON u.id = al.user_id
            WHERE ${conditions.join(' AND ')}
            ORDER BY al.checked_in_at DESC`,
          params
        );
        return rows;
      });
    },

    async listTrainerClients(ctx, { role }) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['cp.tenant_id = $1', 'cp.deleted_at IS NULL'];
        const params = [ctx.tenantId];

        if (role === 'trainer') {
          params.push(ctx.userId);
          conditions.push(`cp.assigned_trainer_id = $${params.length}`);
        }

        const { rows } = await client.query(
          `SELECT cp.id,
                  cp.user_id,
                  u.full_name,
                  u.email,
                  cp.onboarding_state,
                  cp.assigned_trainer_id,
                  cp.last_attendance_at,
                  cp.primary_goal,
                  EXISTS (
                    SELECT 1
                      FROM public.mesocycles m
                     WHERE m.tenant_id = cp.tenant_id
                       AND m.client_profile_id = cp.id
                       AND m.approval_status = 'approved_by_trainer'
                       AND m.deleted_at IS NULL
                  ) AS has_approved_mesocycle,
                  (
                    SELECT mp.status
                      FROM public.memberships_payments mp
                     WHERE mp.tenant_id = cp.tenant_id
                       AND mp.client_profile_id = cp.id
                       AND mp.status <> 'voided'
                     ORDER BY mp.period_end DESC, mp.created_at DESC
                     LIMIT 1
                  ) AS latest_payment_status
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE ${conditions.join(' AND ')}
            ORDER BY u.full_name ASC`,
          params
        );
        return rows;
      });
    },

    async listInboxItems(ctx, { role }) {
      return withTenantTransaction(ctx, async (client) => {
        const mesoConditions = [
          'm.tenant_id = $1',
          'm.deleted_at IS NULL',
          "(m.approval_status = 'ai_proposal' OR (m.approval_status = 'approved_by_trainer' AND m.end_date IS NOT NULL AND m.end_date <= CURRENT_DATE + 3))",
        ];
        const mesoParams = [ctx.tenantId];

        if (role === 'trainer') {
          mesoParams.push(ctx.userId);
          mesoConditions.push(`m.trainer_user_id = $${mesoParams.length}`);
        }

        const { rows: mesoRows } = await client.query(
          `SELECT m.id,
                  m.client_profile_id,
                  m.title,
                  m.phase,
                  m.approval_status,
                  m.end_date,
                  m.cycle_alert_shown_at,
                  m.created_at,
                  m.updated_at,
                  u.full_name AS client_name
             FROM public.mesocycles m
             LEFT JOIN public.client_profiles cp
               ON cp.id = m.client_profile_id AND cp.tenant_id = m.tenant_id
             LEFT JOIN public.users u
               ON u.id = cp.user_id
            WHERE ${mesoConditions.join(' AND ')}
            ORDER BY m.created_at DESC`,
          mesoParams
        );

        const absenceConditions = [
          'cp.tenant_id = $1',
          'cp.deleted_at IS NULL',
          "cp.onboarding_state = 'active'",
          'cp.last_attendance_at IS NOT NULL',
          "cp.last_attendance_at <= now() - interval '21 days'",
        ];
        const absenceParams = [ctx.tenantId];

        if (role === 'trainer') {
          absenceParams.push(ctx.userId);
          absenceConditions.push(`cp.assigned_trainer_id = $${absenceParams.length}`);
        }

        const { rows: absenceRows } = await client.query(
          `SELECT cp.id AS client_profile_id,
                  cp.last_attendance_at,
                  cp.absence_alert_sent_at,
                  u.full_name AS client_name
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE ${absenceConditions.join(' AND ')}
            ORDER BY cp.last_attendance_at ASC`,
          absenceParams
        );

        return { mesoRows, absenceRows };
      });
    },

    async listTrainerAppointments(ctx, { role }) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['a.tenant_id = $1'];
        const params = [ctx.tenantId];

        if (role === 'trainer') {
          params.push(ctx.userId);
          conditions.push(`a.trainer_user_id = $${params.length}`);
        }

        const { rows } = await client.query(
          `SELECT a.id,
                  a.branch_id,
                  a.trainer_user_id,
                  a.client_profile_id,
                  a.appointment_type,
                  a.starts_at,
                  a.ends_at,
                  a.status,
                  a.notes,
                  a.created_at,
                  u.full_name AS client_name
             FROM public.appointments a
             LEFT JOIN public.client_profiles cp
               ON cp.id = a.client_profile_id AND cp.tenant_id = a.tenant_id
             LEFT JOIN public.users u
               ON u.id = cp.user_id
            WHERE ${conditions.join(' AND ')}
            ORDER BY a.starts_at ASC`,
          params
        );
        return rows;
      });
    },

    async findClientFullProfile(ctx, { clientId, role }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: profileRows } = await client.query(
          `SELECT cp.id,
                  cp.user_id,
                  cp.home_branch_id,
                  cp.assigned_trainer_id,
                  cp.national_id,
                  cp.primary_goal,
                  cp.onboarding_state,
                  cp.medical_flags_json,
                  cp.blocked_patterns_json,
                  cp.last_attendance_at,
                  u.full_name,
                  u.email,
                  u.phone,
                  (
                    SELECT mp.status
                      FROM public.memberships_payments mp
                     WHERE mp.tenant_id = cp.tenant_id
                       AND mp.client_profile_id = cp.id
                       AND mp.status <> 'voided'
                     ORDER BY mp.period_end DESC, mp.created_at DESC
                     LIMIT 1
                  ) AS latest_payment_status
             FROM public.client_profiles cp
             JOIN public.users u
               ON u.id = cp.user_id AND u.deleted_at IS NULL
            WHERE cp.tenant_id = $1
              AND cp.deleted_at IS NULL
              AND (cp.id = $2 OR cp.user_id = $2)
            LIMIT 1`,
          [ctx.tenantId, clientId]
        );

        const profile = profileRows[0] || null;
        if (!profile) {
          return null;
        }

        const { rows: mesocycles } = await client.query(
          `SELECT id, title, phase, approval_status, duration_weeks, origin_type,
                  start_date, end_date, approved_at, created_at
             FROM public.mesocycles
            WHERE tenant_id = $1
              AND client_profile_id = $2
              AND deleted_at IS NULL
            ORDER BY created_at DESC`,
          [ctx.tenantId, profile.id]
        );

        if (role === 'company_admin') {
          return {
            profile,
            mesocycles,
            anthropometry: [],
            physicalTests: [],
            inbody: [],
            privateNotesCount: 0,
          };
        }

        const anthroRes = await client.query(
          `SELECT id, capture_mode, height_cm, lever_lower_vs_upper, lever_arms_vs_torso,
                  lever_neck_profile, asymmetry_notes, measurements_cm, derived_lever_tags, recorded_at
             FROM public.anthropometry_records
            WHERE tenant_id = $1 AND client_profile_id = $2
            ORDER BY recorded_at DESC`,
          [ctx.tenantId, profile.id]
        );
        const testsRes = await client.query(
          `SELECT id, test_category, status, results_json, computed_metrics_json,
                  joint_flags_json, evaluated_at, created_at
             FROM public.physical_tests
            WHERE tenant_id = $1 AND client_profile_id = $2
            ORDER BY created_at DESC`,
          [ctx.tenantId, profile.id]
        );
        const inbodyRes = await client.query(
          `SELECT id, source_mode, weight_lb, body_fat_pct, skeletal_muscle_lb,
                  total_muscle_lb, bone_mass_lb, body_water_pct, protein_pct,
                  visceral_fat_level, bmr_kcal, extended_metrics_json,
                  clinical_conditions_note, measured_at, created_at
             FROM public.inbody_records
            WHERE tenant_id = $1 AND client_profile_id = $2 AND deleted_at IS NULL
            ORDER BY measured_at DESC`,
          [ctx.tenantId, profile.id]
        );
        const notesCountRes = await client.query(
          `SELECT COUNT(*)::int AS total
             FROM public.trainer_private_notes
            WHERE tenant_id = $1
              AND client_profile_id = $2
              AND trainer_user_id = $3
              AND deleted_at IS NULL`,
          [ctx.tenantId, profile.id, ctx.userId]
        );

        return {
          profile,
          mesocycles,
          anthropometry: anthroRes.rows,
          physicalTests: testsRes.rows,
          inbody: inbodyRes.rows,
          privateNotesCount: notesCountRes.rows[0]?.total ?? 0,
        };
      });
    },

    async claimQueueCall(ctx, { callId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: updated } = await client.query(
          `UPDATE public.floor_call_queue
              SET status = 'claimed',
                  claimed_by_trainer_id = $3,
                  claimed_at = now()
            WHERE id = $1 AND tenant_id = $2 AND status = 'waiting'
            RETURNING id`,
          [callId, ctx.tenantId, ctx.userId]
        );

        if (updated.length === 0) {
          const { rows: existing } = await client.query(
            `SELECT id, status, claimed_by_trainer_id
               FROM public.floor_call_queue
              WHERE id = $1 AND tenant_id = $2
              LIMIT 1`,
            [callId, ctx.tenantId]
          );
          if (existing.length === 0) {
            return { ok: false, reason: 'not_found' };
          }
          return { ok: false, reason: 'conflict', row: existing[0] };
        }

        const { rows } = await client.query(
          `SELECT q.id, q.branch_id, q.client_profile_id, q.workout_session_id,
                  q.active_exercise_id, q.claimed_by_trainer_id, q.resolved_by_trainer_id,
                  q.machine_or_zone_label, q.precaution_snapshot, q.status,
                  q.micro_stamp, q.claimed_at, q.resolved_at, q.created_at,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex ON ex.id = q.active_exercise_id
            WHERE q.id = $1 AND q.tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );
        return { ok: true, row: rows[0] };
      });
    },

    async releaseQueueCall(ctx, { callId, role, targetTrainerId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: existing } = await client.query(
          `SELECT id, status, claimed_by_trainer_id
             FROM public.floor_call_queue
            WHERE id = $1 AND tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );
        if (existing.length === 0) {
          return { ok: false, reason: 'not_found' };
        }
        const call = existing[0];
        if (call.status !== 'claimed') {
          return { ok: false, reason: 'conflict', message: 'Solo se puede liberar un llamado tomado.' };
        }
        if (role !== 'company_admin' && call.claimed_by_trainer_id !== ctx.userId) {
          return { ok: false, reason: 'forbidden' };
        }

        if (targetTrainerId) {
          await client.query(
            `UPDATE public.floor_call_queue
                SET claimed_by_trainer_id = $3
              WHERE id = $1 AND tenant_id = $2`,
            [callId, ctx.tenantId, targetTrainerId]
          );
        } else {
          await client.query(
            `UPDATE public.floor_call_queue
                SET status = 'waiting',
                    claimed_by_trainer_id = NULL,
                    claimed_at = NULL
              WHERE id = $1 AND tenant_id = $2`,
            [callId, ctx.tenantId]
          );
        }

        const { rows } = await client.query(
          `SELECT q.id, q.branch_id, q.client_profile_id, q.workout_session_id,
                  q.active_exercise_id, q.claimed_by_trainer_id, q.resolved_by_trainer_id,
                  q.machine_or_zone_label, q.precaution_snapshot, q.status,
                  q.micro_stamp, q.claimed_at, q.resolved_at, q.created_at,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex ON ex.id = q.active_exercise_id
            WHERE q.id = $1 AND q.tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );
        return { ok: true, row: rows[0] };
      });
    },

    async completeQueueCall(ctx, { callId, microStamp }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: existing } = await client.query(
          `SELECT id, status
             FROM public.floor_call_queue
            WHERE id = $1 AND tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );
        if (existing.length === 0) {
          return { ok: false, reason: 'not_found' };
        }
        if (existing[0].status === 'done' || existing[0].status === 'cancelled') {
          return { ok: false, reason: 'conflict', message: 'El llamado ya estaba cerrado.' };
        }

        await client.query(
          `UPDATE public.floor_call_queue
              SET status = 'done',
                  resolved_by_trainer_id = $3,
                  resolved_at = now(),
                  micro_stamp = COALESCE($4, micro_stamp)
            WHERE id = $1 AND tenant_id = $2`,
          [callId, ctx.tenantId, ctx.userId, microStamp || null]
        );

        const { rows } = await client.query(
          `SELECT q.id, q.branch_id, q.client_profile_id, q.workout_session_id,
                  q.active_exercise_id, q.claimed_by_trainer_id, q.resolved_by_trainer_id,
                  q.machine_or_zone_label, q.precaution_snapshot, q.status,
                  q.micro_stamp, q.claimed_at, q.resolved_at, q.created_at,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex ON ex.id = q.active_exercise_id
            WHERE q.id = $1 AND q.tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );
        return { ok: true, row: rows[0] };
      });
    },

    async stampQueueCall(ctx, { callId, microStamp }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: updated } = await client.query(
          `UPDATE public.floor_call_queue
              SET micro_stamp = $3
            WHERE id = $1 AND tenant_id = $2
            RETURNING id`,
          [callId, ctx.tenantId, microStamp]
        );
        if (updated.length === 0) {
          return { ok: false, reason: 'not_found' };
        }

        const { rows } = await client.query(
          `SELECT q.id, q.branch_id, q.client_profile_id, q.workout_session_id,
                  q.active_exercise_id, q.claimed_by_trainer_id, q.resolved_by_trainer_id,
                  q.machine_or_zone_label, q.precaution_snapshot, q.status,
                  q.micro_stamp, q.claimed_at, q.resolved_at, q.created_at,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex ON ex.id = q.active_exercise_id
            WHERE q.id = $1 AND q.tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );
        return { ok: true, row: rows[0] };
      });
    },
  };
}

function createTrainerService({ repo = createPgTrainerRepository() } = {}) {
  async function getQueue({ auth }) {
    const rows = await repo.listFloorQueue(getTenantDbContext(auth), { role: auth.role });
    return rows.map(formatQueueCall);
  }

  async function getLiveFloor({ auth }) {
    const rows = await repo.listLiveFloorPresence(getTenantDbContext(auth), { role: auth.role });
    const items = rows.map((row) => ({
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

  async function listAppointments({ auth }) {
    const rows = await repo.listTrainerAppointments(getTenantDbContext(auth), { role: auth.role });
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
    const res = await repo.claimQueueCall(getTenantDbContext(auth), { callId });
    return handleQueueResult(res);
  }

  async function releaseQueueCall({ auth, callId, targetTrainerId }) {
    const res = await repo.releaseQueueCall(getTenantDbContext(auth), {
      callId,
      role: auth.role,
      targetTrainerId: targetTrainerId || null,
    });
    return handleQueueResult(res);
  }

  async function completeQueueCall({ auth, callId, microStamp }) {
    const normalized = normalizeMicroStamp(microStamp, { required: false });
    const res = await repo.completeQueueCall(getTenantDbContext(auth), {
      callId,
      microStamp: normalized,
    });
    return handleQueueResult(res);
  }

  async function stampQueueCall({ auth, callId, microStamp }) {
    const normalized = normalizeMicroStamp(microStamp, { required: true });
    const res = await repo.stampQueueCall(getTenantDbContext(auth), {
      callId,
      microStamp: normalized,
    });
    return handleQueueResult(res);
  }

  return {
    getQueue,
    getLiveFloor,
    listClients,
    getClientProfile,
    claimQueueCall,
    releaseQueueCall,
    completeQueueCall,
    stampQueueCall,
    getInbox,
    listAppointments,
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

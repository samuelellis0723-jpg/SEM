const crypto = require('crypto');

const { withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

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
                  u.id AS client_user_id,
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

    async findClientCallContext(ctx, { userId, sessionId = null }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: profileRows } = await client.query(
          `SELECT cp.id AS client_profile_id,
                  cp.user_id,
                  cp.home_branch_id,
                  cp.assigned_trainer_id,
                  cp.medical_flags_json,
                  cp.onboarding_state,
                  u.full_name AS client_name
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1
              AND cp.user_id = $2
              AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, userId]
        );
        const profile = profileRows[0] || null;
        if (!profile) return null;

        const { rows: sessionRows } = await client.query(
          `SELECT ws.id,
                  ws.routine_day_id,
                  ws.active_routine_exercise_id,
                  re.exercise_id,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.workout_sessions ws
             LEFT JOIN public.routine_exercises re
               ON re.id = ws.active_routine_exercise_id
             LEFT JOIN public.exercises_catalog ex
               ON ex.id = re.exercise_id
            WHERE ws.tenant_id = $1
              AND ws.client_profile_id = $2
              AND ws.status = 'in_progress'
              AND ($3::uuid IS NULL OR ws.id = $3::uuid)
            ORDER BY ws.started_at DESC
            LIMIT 1`,
          [ctx.tenantId, profile.client_profile_id, sessionId || null]
        );

        return { profile, session: sessionRows[0] || null };
      });
    },

    async findActiveClientCall(ctx, { clientProfileId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT q.id, q.branch_id, q.client_profile_id, q.workout_session_id,
                  q.active_exercise_id, q.claimed_by_trainer_id, q.resolved_by_trainer_id,
                  q.machine_or_zone_label, q.precaution_snapshot, q.status,
                  q.micro_stamp, q.claimed_at, q.resolved_at, q.created_at,
                  u.id AS client_user_id,
                  u.id AS client_user_id,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp
               ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex ON ex.id = q.active_exercise_id
            WHERE q.tenant_id = $1
              AND q.client_profile_id = $2
              AND q.status IN ('waiting', 'claimed')
            ORDER BY q.created_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async createClientQueueCall(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.floor_call_queue
             (tenant_id, branch_id, client_profile_id, workout_session_id,
              active_exercise_id, machine_or_zone_label, precaution_snapshot, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'waiting')
           RETURNING id`,
          [
            ctx.tenantId,
            data.branchId,
            data.clientProfileId,
            data.workoutSessionId || null,
            data.activeExerciseId || null,
            data.machineOrZoneLabel || null,
            data.precautionSnapshot || null,
          ]
        );

        const callId = rows[0].id;
        const { rows: positionRows } = await client.query(
          `SELECT COUNT(*)::int AS ahead
             FROM public.floor_call_queue
            WHERE tenant_id = $1
              AND branch_id = $2
              AND status = 'waiting'
              AND created_at < (SELECT created_at FROM public.floor_call_queue WHERE id = $3)`,
          [ctx.tenantId, data.branchId, callId]
        );

        const { rows: callRows } = await client.query(
          `SELECT q.id, q.branch_id, q.client_profile_id, q.workout_session_id,
                  q.active_exercise_id, q.claimed_by_trainer_id, q.resolved_by_trainer_id,
                  q.machine_or_zone_label, q.precaution_snapshot, q.status,
                  q.micro_stamp, q.claimed_at, q.resolved_at, q.created_at,
                  u.id AS client_user_id,
                  u.id AS client_user_id,
                  u.full_name AS client_name,
                  ex.name_es AS exercise_name_es,
                  ex.name_en AS exercise_name_en
             FROM public.floor_call_queue q
             LEFT JOIN public.client_profiles cp
               ON cp.id = q.client_profile_id AND cp.tenant_id = q.tenant_id
             LEFT JOIN public.users u ON u.id = cp.user_id
             LEFT JOIN public.exercises_catalog ex ON ex.id = q.active_exercise_id
            WHERE q.id = $1 AND q.tenant_id = $2
            LIMIT 1`,
          [callId, ctx.tenantId]
        );

        return { row: callRows[0], position: (positionRows[0]?.ahead ?? 0) + 1 };
      });
    },

    async cancelClientQueueCall(ctx, { callId, clientProfileId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.floor_call_queue
              SET status = 'cancelled',
                  resolved_at = now()
            WHERE id = $1
              AND tenant_id = $2
              AND client_profile_id = $3
              AND status IN ('waiting', 'claimed')
            RETURNING id, branch_id, client_profile_id, status`,
          [callId, ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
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
        const unique = new Map();
        for (const row of rows) {
          const key = row.client_profile_id || row.user_id || row.id;
          if (!unique.has(key)) unique.set(key, row);
        }
        return [...unique.values()];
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
                  u.phone,
                  cp.birth_date,
                  cp.age,
                  cp.biological_sex,
                  cp.emergency_phone,
                  cp.onboarding_state,
                  cp.assigned_trainer_id,
                  cp.last_attendance_at,
                  cp.primary_goal,
                  cp.national_id,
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

    async listTrainerAppointments(ctx, { role, from = null, to = null }) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['a.tenant_id = $1'];
        const params = [ctx.tenantId];

        if (role === 'trainer') {
          params.push(ctx.userId);
          conditions.push(`a.trainer_user_id = $${params.length}`);
        }
        if (from) {
          params.push(from);
          conditions.push(`a.starts_at >= $${params.length}::timestamptz`);
        }
        if (to) {
          params.push(to);
          conditions.push(`a.starts_at < $${params.length}::timestamptz`);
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

    async createTrainerAppointment(ctx, payload) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.appointments
             (tenant_id, branch_id, trainer_user_id, client_profile_id, appointment_type, starts_at, ends_at, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, client_profile_id, appointment_type, starts_at, ends_at, status, notes`,
          [ctx.tenantId, ctx.branchId || null, ctx.userId, payload.clientProfileId,
           payload.appointmentType || 'virtual_checkin', payload.startsAt, payload.endsAt, payload.notes || null]
        );
        return rows[0];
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
                  u.id AS client_user_id,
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
                  u.id AS client_user_id,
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
                  u.id AS client_user_id,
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
                  u.id AS client_user_id,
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

    async createTrainerClient(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        let resolvedBranchId = ctx.branchId || null;
        if (!resolvedBranchId) {
          const { rows: bRows } = await client.query(
            `SELECT id
               FROM public.branches
              WHERE tenant_id = $1 AND deleted_at IS NULL AND is_active = true
              ORDER BY is_primary DESC, created_at ASC
              LIMIT 1`,
            [ctx.tenantId]
          );
          resolvedBranchId = bRows[0]?.id || null;
        }

        const { rows: existingUsers } = await client.query(
          `SELECT id, email, full_name, national_id, phone
             FROM public.users
            WHERE email_normalized = lower(trim($1)) AND deleted_at IS NULL
            LIMIT 1`,
          [data.email]
        );

        let userRecord = existingUsers[0] || null;
        if (userRecord) {
          const { rows: existingCp } = await client.query(
            `SELECT id
               FROM public.client_profiles
              WHERE tenant_id = $1 AND user_id = $2 AND deleted_at IS NULL
              LIMIT 1`,
            [ctx.tenantId, userRecord.id]
          );
          if (existingCp.length > 0) {
            throw new ErrorAplicacion({
              statusCode: 409,
              codigo: ERROR_CODES.DUPLICADO,
              mensaje: 'Ya existe un cliente registrado con ese correo en este espacio.',
            });
          }
        } else {
          const newUserId = crypto.randomUUID();
          try {
            await client.query(
              `INSERT INTO public.users (id, email, password_hash, full_name, national_id, phone, is_active)
               VALUES ($1, $2, $3, $4, $5, $6, true)`,
              [
                newUserId,
                data.email,
                data.tempPasswordHash,
                data.fullName,
                data.nationalId || null,
                data.phone || null,
              ]
            );
            userRecord = {
              id: newUserId,
              email: data.email,
              full_name: data.fullName,
              national_id: data.nationalId || null,
              phone: data.phone || null,
            };
          } catch (err) {
            if (err && err.code === '23505') {
              throw new ErrorAplicacion({
                statusCode: 409,
                codigo: ERROR_CODES.DUPLICADO,
                mensaje: 'Ya existe un usuario con ese correo o número de identificación.',
              });
            }
            throw err;
          }
        }

        await client.query(
          `INSERT INTO public.tenant_memberships
             (tenant_id, user_id, default_branch_id, active_branch_id, role, status)
           VALUES ($1, $2, $3, $3, 'client', 'active')
           ON CONFLICT (tenant_id, user_id)
           DO UPDATE SET
             default_branch_id = COALESCE(public.tenant_memberships.default_branch_id, EXCLUDED.default_branch_id),
             active_branch_id = COALESCE(public.tenant_memberships.active_branch_id, EXCLUDED.active_branch_id),
             status = 'active'`,
          [ctx.tenantId, userRecord.id, resolvedBranchId]
        );

        let profile;
        try {
          const { rows: cpRows } = await client.query(
            `INSERT INTO public.client_profiles
               (tenant_id, user_id, home_branch_id, assigned_trainer_id, national_id, primary_goal, birth_date, age, biological_sex, emergency_phone, onboarding_state)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'day_zero')
             RETURNING id, tenant_id, user_id, home_branch_id, assigned_trainer_id, national_id,
                       primary_goal, birth_date, age, biological_sex, emergency_phone, onboarding_state, created_at`,
            [
              ctx.tenantId,
              userRecord.id,
              resolvedBranchId,
              ctx.userId,
              data.nationalId || null,
              data.primaryGoal || 'Acondicionamiento general',
              data.birthDate || null,
              data.age ?? null,
              data.biologicalSex || null,
              data.emergencyPhone || null,
            ]
          );
          profile = cpRows[0];
        } catch (err) {
          if (err && err.code === '23505') {
            throw new ErrorAplicacion({
              statusCode: 409,
              codigo: ERROR_CODES.DUPLICADO,
              mensaje: 'Ya existe un cliente con esa cédula en este espacio.',
            });
          }
          throw err;
        }

        if (data.inviteTokenHash && data.inviteExpiresAt) {
          await client.query(
            `INSERT INTO public.pwa_invite_tokens
               (tenant_id, branch_id, target_user_id, created_by_user_id, target_email, target_role, token_hash, expires_at)
             VALUES ($1, $2, $3, $4, $5, 'client', $6, $7)`,
            [
              ctx.tenantId,
              resolvedBranchId,
              userRecord.id,
              ctx.userId,
              userRecord.email,
              data.inviteTokenHash,
              data.inviteExpiresAt,
            ]
          );
        }

        return { user: userRecord, profile };
      });
    },
  };
}

module.exports = {
  createPgTrainerRepository,
};

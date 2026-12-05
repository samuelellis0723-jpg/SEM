const { withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const {
  filterSafeExercises,
  validateLockedExercisesPreserved,
  applyDeterministicRampMode,
} = require('../ai/biomechanicalPrefilter');
const { createAiProvider } = require('../ai/aiProvider');
const brandMath = require('../utils/brandMath');
const { getTenantDbContext } = require('../middlewares/auth');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function createPgRoutineRepository() {
  return {
    async listExercises(ctx, { scope = 'all', muscleGroup, search } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['is_active = true'];
        const params = [];

        if (scope === 'global') {
          conditions.push(`scope = 'global'`);
        } else if (scope === 'private') {
          params.push(ctx.userId);
          conditions.push(`scope = 'trainer_private' AND owner_trainer_id = $${params.length}`);
        } else {
          params.push(ctx.userId);
          conditions.push(`(scope = 'global' OR (scope = 'trainer_private' AND owner_trainer_id = $${params.length}))`);
        }

        if (muscleGroup) {
          params.push(muscleGroup);
          conditions.push(`primary_muscle_group = $${params.length}`);
        }
        if (search) {
          params.push(`%${search}%`);
          conditions.push(`(name_es ILIKE $${params.length} OR name_en ILIKE $${params.length})`);
        }

        const { rows } = await client.query(
          `SELECT id, scope, slug, name_es, name_en, primary_muscle_group, secondary_muscles,
                  movement_pattern, equipment_type, difficulty_level, contraindications_json,
                  lever_tags_json, default_alternative_exercise_id, gif_storage_path, is_active
             FROM public.exercises_catalog
            WHERE ${conditions.join(' AND ')}
            ORDER BY scope ASC, name_es ASC
            LIMIT 200`,
          params
        );
        return rows;
      });
    },

    async insertPrivateExercise(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.exercises_catalog
             (owner_tenant_id, owner_trainer_id, scope, name_es, name_en, primary_muscle_group,
              secondary_muscles, movement_pattern, equipment_type, contraindications_json, is_active)
           VALUES ($1, $2, 'trainer_private', $3, $4, $5, $6::jsonb, $7, $8, $9::jsonb, true)
           RETURNING id, scope, name_es, name_en, primary_muscle_group, movement_pattern, equipment_type`,
          [
            ctx.tenantId,
            ctx.userId,
            data.nameEs,
            data.nameEn || data.nameEs,
            data.primaryMuscleGroup,
            JSON.stringify(data.secondaryMuscles || []),
            data.movementPattern,
            data.equipmentType,
            JSON.stringify(data.contraindications || []),
          ]
        );
        return rows[0];
      });
    },

    async insertAnimationRequest(ctx, { privateExerciseId, requestedByRole, technicalNotes }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.animation_requests
             (tenant_id, private_exercise_id, requested_by_user_id, requested_by_role, technical_notes, status)
           VALUES ($1, $2, $3, $4, $5, 'pending')
           RETURNING id, tenant_id, private_exercise_id, requested_by_role, technical_notes, status, created_at`,
          [ctx.tenantId, privateExerciseId, ctx.userId, requestedByRole, technicalNotes || null]
        );
        return rows[0];
      });
    },

    async findClientProfile(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, user_id, assigned_trainer_id, onboarding_state,
                  medical_flags_json, blocked_patterns_json, last_attendance_at
             FROM public.client_profiles
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [clientProfileId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async findClientProfileByUserId(ctx, userId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, user_id, assigned_trainer_id, onboarding_state,
                  medical_flags_json, blocked_patterns_json, last_attendance_at
             FROM public.client_profiles
            WHERE user_id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [userId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async findLatestAnthropometry(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT height_cm, lever_lower_vs_upper, lever_arms_vs_torso, lever_neck_profile, measurements_cm
             FROM public.anthropometry_records
            WHERE tenant_id = $1 AND client_profile_id = $2
            ORDER BY recorded_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || {};
      });
    },

    async createMesocycleHierarchy(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: mesoRows } = await client.query(
          `INSERT INTO public.mesocycles
             (tenant_id, client_profile_id, trainer_user_id, title, phase, approval_status,
              duration_weeks, origin_type, ai_diff_summary_json)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
           RETURNING id, tenant_id, client_profile_id, trainer_user_id, title, phase,
                     approval_status, duration_weeks, origin_type, created_at`,
          [
            ctx.tenantId,
            data.clientProfileId,
            ctx.userId,
            data.title,
            data.phase || 'adaptation',
            data.approvalStatus || 'ai_proposal',
            data.durationWeeks || 4,
            data.originType || 'manual',
            data.aiDiffSummary ? JSON.stringify(data.aiDiffSummary) : null,
          ]
        );
        const mesocycle = mesoRows[0];

        const weeksOut = [];
        for (const week of data.weeks || []) {
          const { rows: wRows } = await client.query(
            `INSERT INTO public.microcycles_weeks (tenant_id, mesocycle_id, week_number, focus_label, is_ramp_week)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, week_number, focus_label, is_ramp_week`,
            [ctx.tenantId, mesocycle.id, week.weekNumber || 1, week.focusLabel || null, Boolean(week.isRampWeek)]
          );
          const createdWeek = wRows[0];
          const daysOut = [];

          for (const day of week.days || []) {
            const { rows: dRows } = await client.query(
              `INSERT INTO public.routine_days (tenant_id, microcycle_week_id, day_index, title)
               VALUES ($1, $2, $3, $4)
               RETURNING id, day_index, title`,
              [ctx.tenantId, createdWeek.id, day.dayIndex || 1, day.title || `Día ${day.dayIndex || 1}`]
            );
            const createdDay = dRows[0];
            const exOut = [];

            for (let i = 0; i < (day.exercises || []).length; i += 1) {
              const ex = day.exercises[i];
              const { rows: eRows } = await client.query(
                `INSERT INTO public.routine_exercises
                   (tenant_id, routine_day_id, exercise_id, alternative_exercise_id, order_index,
                    sets_count, target_reps, target_weight_kg, rest_seconds, rir,
                    approval_state, is_locked_by_trainer, why_capsule_es, why_capsule_en)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                 RETURNING id, exercise_id, alternative_exercise_id, order_index, sets_count,
                           target_reps, target_weight_kg, rest_seconds, rir, approval_state,
                           is_locked_by_trainer, why_capsule_es, why_capsule_en`,
                [
                  ctx.tenantId,
                  createdDay.id,
                  ex.exercise_id || ex.exerciseId,
                  ex.alternative_exercise_id || ex.alternativeExerciseId || null,
                  ex.order_index ?? i + 1,
                  ex.sets_count ?? ex.sets ?? 3,
                  String(ex.target_reps ?? ex.targetReps ?? '10-12'),
                  ex.target_weight_kg ?? ex.targetWeightKg ?? null,
                  ex.rest_seconds ?? ex.restSeconds ?? 90,
                  ex.rir ?? 2,
                  data.approvalStatus === 'approved_by_trainer' ? 'approved_by_trainer' : 'ai_proposal',
                  Boolean(ex.is_locked_by_trainer ?? ex.isLocked),
                  ex.why_capsule_es || null,
                  ex.why_capsule_en || null,
                ]
              );
              exOut.push(eRows[0]);
            }
            daysOut.push({ ...createdDay, exercises: exOut });
          }
          weeksOut.push({ ...createdWeek, days: daysOut });
        }

        return { ...mesocycle, weeks: weeksOut };
      });
    },

    async findMesocycleById(ctx, mesocycleId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, trainer_user_id, title, phase,
                  approval_status, duration_weeks, start_date, end_date, approved_at
             FROM public.mesocycles
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [mesocycleId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async approveMesocycle(ctx, { mesocycleId, trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: mesoRows } = await client.query(
          `UPDATE public.mesocycles
              SET approval_status = 'approved_by_trainer',
                  approved_by_user_id = $3,
                  approved_at = now(),
                  start_date = COALESCE(start_date, CURRENT_DATE),
                  end_date = COALESCE(end_date, CURRENT_DATE + (duration_weeks * 7))
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            RETURNING id, tenant_id, client_profile_id, trainer_user_id, title, phase,
                      approval_status, approved_at, start_date, end_date`,
          [mesocycleId, ctx.tenantId, trainerUserId]
        );
        const mesocycle = mesoRows[0];
        if (!mesocycle) return null;

        await client.query(
          `UPDATE public.routine_exercises re
              SET approval_state = 'approved_by_trainer'
             FROM public.routine_days rd
             JOIN public.microcycles_weeks mw ON mw.id = rd.microcycle_week_id
            WHERE re.routine_day_id = rd.id AND mw.mesocycle_id = $1`,
          [mesocycleId]
        );

        await client.query(
          `UPDATE public.client_profiles
              SET onboarding_state = 'active'
            WHERE id = $1 AND onboarding_state IN ('day_zero', 'pending_approval')`,
          [mesocycle.client_profile_id]
        );

        return mesocycle;
      });
    },

    async findApprovedActiveMesocycleForClient(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, title, phase, approval_status, duration_weeks, start_date, end_date
             FROM public.mesocycles
            WHERE tenant_id = $1 AND client_profile_id = $2
              AND approval_status = 'approved_by_trainer' AND deleted_at IS NULL
            ORDER BY approved_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async listDayExercises(ctx, routineDayId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, exercise_id, alternative_exercise_id, order_index, sets_count,
                  target_reps, target_weight_kg, rest_seconds, rir, approval_state,
                  is_locked_by_trainer, why_capsule_es, why_capsule_en
             FROM public.routine_exercises
            WHERE tenant_id = $1 AND routine_day_id = $2
            ORDER BY order_index ASC`,
          [ctx.tenantId, routineDayId]
        );
        return rows;
      });
    },

    async upsertOfflineSessionSync(ctx, { clientProfileId, routineDayId, branchId, clientSyncId, sets, customOrder }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: existing } = await client.query(
          `SELECT id, status, started_at, completed_at, client_sync_id
             FROM public.workout_sessions
            WHERE client_profile_id = $1 AND client_sync_id = $2
            LIMIT 1`,
          [clientProfileId, clientSyncId]
        );

        if (existing.length > 0) {
          return { session: existing[0], deduplicated: true, syncedSetsCount: 0 };
        }

        const { rows: createdRows } = await client.query(
          `INSERT INTO public.workout_sessions
             (tenant_id, branch_id, client_profile_id, routine_day_id, status, custom_order_json, client_sync_id, completed_at)
           VALUES ($1, $2, $3, $4, 'completed', $5::jsonb, $6, now())
           RETURNING id, status, started_at, completed_at, client_sync_id`,
          [
            ctx.tenantId,
            branchId || null,
            clientProfileId,
            routineDayId,
            customOrder ? JSON.stringify(customOrder) : null,
            clientSyncId,
          ]
        );
        const session = createdRows[0];

        let syncedSetsCount = 0;
        for (const s of sets || []) {
          await client.query(
            `INSERT INTO public.workout_set_logs
               (tenant_id, workout_session_id, routine_exercise_id, executed_exercise_id,
                set_number, actual_weight_kg, actual_reps, actual_rpe)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              ctx.tenantId,
              session.id,
              s.routineExerciseId,
              s.executedExerciseId,
              s.setNumber,
              s.actualWeightKg ?? null,
              s.actualReps ?? null,
              s.actualRpe ?? null,
            ]
          );
          syncedSetsCount += 1;
        }

        return { session, deduplicated: false, syncedSetsCount };
      });
    },

    async logAiUsage(ctx, entry) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.ai_usage_logs
             (tenant_id, user_id, feature, provider, model, input_tokens, output_tokens,
              estimated_cost_usd, latency_ms, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id, feature, provider, model, status`,
          [
            ctx.tenantId,
            ctx.userId || null,
            entry.feature,
            entry.provider || 'mock',
            entry.model || 'mock',
            entry.inputTokens || 0,
            entry.outputTokens || 0,
            entry.estimatedCostUsd || 0,
            entry.latencyMs || 1,
            entry.status || 'success',
          ]
        );
        return rows[0];
      });
    },
  };
}

function createRoutineService({
  repo = createPgRoutineRepository(),
  aiProvider = createAiProvider({ strictPrivacy: true }),
} = {}) {
  async function listExercises({ auth, scope, muscleGroup, search }) {
    return repo.listExercises(getTenantDbContext(auth), { scope, muscleGroup, search });
  }

  async function createPrivateExercise({ auth, payload }) {
    const created = await repo.insertPrivateExercise(getTenantDbContext(auth), payload);
    return {
      exercise: created,
      visibility: 'private_only',
      label: '🔒 Solo para ti',
    };
  }

  async function createAnimationRequest({ auth, privateExerciseId, technicalNotes }) {
    const requestedByRole = auth.role === 'client' ? 'client' : 'trainer';
    return repo.insertAnimationRequest(getTenantDbContext(auth), {
      privateExerciseId,
      requestedByRole,
      technicalNotes,
    });
  }

  async function approveMesocycle({ auth, mesocycleId }) {
    const ctx = getTenantDbContext(auth);
    const mesocycle = await repo.findMesocycleById(ctx, mesocycleId);
    if (!mesocycle) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Mesociclo no encontrado.',
      });
    }
    if (mesocycle.trainer_user_id !== auth.userId) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el entrenador titular del mesociclo puede aprobarlo.',
      });
    }

    const approved = await repo.approveMesocycle(ctx, {
      mesocycleId,
      trainerUserId: auth.userId,
    });

    return {
      mesocycle: approved,
      approvalStatus: 'approved_by_trainer',
      clientUnlockedFromDayZero: true,
    };
  }

  async function getClientMesocycleById({ auth, mesocycleId }) {
    const ctx = getTenantDbContext(auth);
    const mesocycle = await repo.findMesocycleById(ctx, mesocycleId);
    if (!mesocycle) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Rutina no encontrada.',
      });
    }
    if (mesocycle.approval_status !== 'approved_by_trainer') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.MODO_DIA_CERO_BLOQUEADO,
        mensaje: 'Esta propuesta aún no ha sido aprobada por tu entrenador titular.',
      });
    }
    return mesocycle;
  }

  async function getClientTodayWorkout({ auth, daysAbsentOverride }) {
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }

    const approved = await repo.findApprovedActiveMesocycleForClient(ctx, profile.id);
    if (!approved || profile.onboarding_state === 'day_zero') {
      return {
        state: 'DAY_ZERO',
        routine: null,
        rampMode: { active: false, aiInvoked: false },
      };
    }

    const exercises = await repo.listDayExercises(ctx, approved.default_day_id || approved.id);
    let daysAbsent = 0;
    if (typeof daysAbsentOverride === 'number') {
      daysAbsent = daysAbsentOverride;
    } else if (profile.last_attendance_at) {
      daysAbsent = Math.max(
        0,
        Math.floor((Date.now() - new Date(profile.last_attendance_at).getTime()) / MS_PER_DAY)
      );
    }

    // Modo Rampa determinista (< 21 días, $0, sin IA)
    const rampResult = applyDeterministicRampMode({
      exercises,
      daysAbsent,
      rampConfig: { minDays: 7, weightReductionPct: 15, setsReduction: 1 },
    });

    return {
      state: 'ACTIVE_PLAN',
      mesocycle: approved,
      exercises: rampResult.exercises,
      rampMode: {
        active: rampResult.rampApplied,
        daysAbsent,
        aiInvoked: false,
        requiresTrainerClickForAiReadaptation: rampResult.requiresTrainerClickForAiReadaptation,
      },
    };
  }

  /**
   * Gobernanza cliente: el cliente jamás puede modificar ejercicios/cargas base prescritas.
   */
  function rejectClientBaseRoutineEdit() {
    throw new ErrorAplicacion({
      statusCode: 403,
      codigo: ERROR_CODES.EDICION_CLIENTE_BLOQUEADA,
      mensaje:
        'El cliente no puede editar ejercicios, series ni cargas prescritas. Solo puede reordenar o usar la variante equivalente aprobada.',
    });
  }

  async function syncOfflineSession({ auth, routineDayId, clientSyncId, sets, customOrder }) {
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }

    return repo.upsertOfflineSessionSync(ctx, {
      clientProfileId: profile.id,
      routineDayId,
      branchId: auth.branchId || null,
      clientSyncId,
      sets,
      customOrder,
    });
  }

  // --- Los 6 Endpoints Acotados de IA ---

  async function recordTelemetry(auth, feature, telemetry, status = 'success') {
    if (!repo.logAiUsage) return;
    const ctx = getTenantDbContext(auth);
    if (!ctx.tenantId) return;
    await repo.logAiUsage(ctx, {
      feature,
      provider: telemetry?.provider || 'mock',
      model: telemetry?.model || 'mock',
      inputTokens: telemetry?.inputTokens || 0,
      outputTokens: telemetry?.outputTokens || 0,
      estimatedCostUsd: 0,
      latencyMs: telemetry?.latencyMs || 1,
      status,
    });
  }

  // 1. POST /api/v1/ai/routines/generate (Sonnet + prefiltro + candado anti-null -> ai_proposal)
  async function generateAiRoutine({ auth, payload }) {
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfile(ctx, payload.clientProfileId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Cliente no encontrado.',
      });
    }
    if (profile.assigned_trainer_id !== auth.userId) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo el entrenador titular puede generar propuestas de rutina para este cliente.',
      });
    }

    const catalog =
      Array.isArray(payload.catalog) && payload.catalog.length > 0
        ? payload.catalog
        : await repo.listExercises(ctx, { scope: 'all' });

    const anthropometry =
      payload.anthropometry !== undefined
        ? payload.anthropometry
        : await repo.findLatestAnthropometry(ctx, profile.id);

    const prefiltered = filterSafeExercises({
      catalog,
      medicalFlags: payload.medicalFlags ?? profile.medical_flags_json,
      jointFlags: payload.jointFlags ?? profile.blocked_patterns_json,
      anthropometry,
    });

    const aiResult = await aiProvider.generateInitialRoutine({
      clientRef: `client_${profile.id.slice(0, 8)}`,
      durationWeeks: payload.durationWeeks || 4,
      daysPerWeek: payload.daysPerWeek || 3,
      goalText: payload.goalText || '',
      trainerDirective: payload.trainerDirective || '',
      anthropometry,
      allowedExercises: prefiltered.allowedExercises,
      // Propagar campos prohibidos solo si el llamante intentó forzarlos (el provider los rechazará con 403)
      ...(payload.trainerPrivateNotes !== undefined
        ? { trainerPrivateNotes: payload.trainerPrivateNotes }
        : {}),
      ...(payload.progressPhotos !== undefined ? { progressPhotos: payload.progressPhotos } : {}),
    });

    const persisted = await repo.createMesocycleHierarchy(ctx, {
      clientProfileId: profile.id,
      title: payload.title || 'Propuesta de IA — Mesociclo',
      phase: payload.phase || 'adaptation',
      approvalStatus: 'ai_proposal',
      durationWeeks: aiResult.mesocycle.durationWeeks,
      originType: 'ai_generated',
      weeks: [
        {
          weekNumber: 1,
          focusLabel: 'Propuesta inicial',
          days: aiResult.mesocycle.days,
        },
      ],
    });

    await recordTelemetry(auth, 'initial_routine', aiResult.telemetry);

    return {
      mesocycle: persisted,
      approvalStatus: 'ai_proposal',
      prefilterSummary: {
        allowedCount: prefiltered.allowedExercises.length,
        blockedCount: prefiltered.blockedExercises.length,
        activeFlags: prefiltered.activeFlags,
      },
      telemetry: aiResult.telemetry,
    };
  }

  // 2. POST /api/v1/ai/copilot/chat (Haiku/Sonnet bajo demanda respetando candados 🔒)
  async function copilotChat({ auth, payload }) {
    const aiResult = await aiProvider.copilotChatOnDemand({
      message: payload.message,
      mode: payload.mode || 'quick_feedback',
      previousExercises: payload.previousExercises || [],
      ...(payload.trainerPrivateNotes !== undefined
        ? { trainerPrivateNotes: payload.trainerPrivateNotes }
        : {}),
    });

    const lockCheck = validateLockedExercisesPreserved({
      previousExercises: payload.previousExercises || [],
      proposedExercises: aiResult.proposedExercises || [],
    });

    await recordTelemetry(auth, 'copilot_chat', aiResult.telemetry);

    return {
      ...aiResult,
      locksVerified: lockCheck.valid,
    };
  }

  // 3. POST /api/v1/ai/routines/readapt (Sonnet + Diff, exige triggeredByTrainerClick === true)
  async function readaptAiRoutine({ auth, payload }) {
    const aiResult = await aiProvider.generateAbsenceReadaptation({
      triggeredByTrainerClick: payload.triggeredByTrainerClick,
      daysAbsent: payload.daysAbsent,
      previousExercises: payload.previousExercises || [],
      trainerNotes: payload.trainerNotes || '',
    });

    await recordTelemetry(auth, 'absence_readaptation', aiResult.telemetry);
    return aiResult;
  }

  // 4. POST /api/v1/ai/routines/import-excel (Haiku)
  async function importExcelRoutine({ auth, payload }) {
    const ctx = getTenantDbContext(auth);
    const catalog =
      Array.isArray(payload.catalog) && payload.catalog.length > 0
        ? payload.catalog
        : await repo.listExercises(ctx, { scope: 'all' });

    const aiResult = await aiProvider.matchExcelRoutine({
      rows: payload.rows || [],
      catalog,
    });

    await recordTelemetry(auth, 'excel_import', aiResult.telemetry);
    return aiResult;
  }

  // 5. POST /api/v1/ai/inbody/extract (Haiku, requiresHumanConfirmation: true)
  async function extractInBodyAi({ auth, payload }) {
    const aiResult = await aiProvider.extractInBodyOptional({
      rawText: payload.rawText || '',
    });

    await recordTelemetry(auth, 'inbody_ocr', aiResult.telemetry);
    return aiResult;
  }

  // 6. POST /api/v1/ai/brand/extract-pdf (Sonnet, solo PLATFORM_SUPER_ADMIN)
  async function extractBrandPdfAi({ auth, payload }) {
    const aiResult = await aiProvider.extractBrandPdfOptional({
      pdfText: payload.pdfText || '',
      brandName: payload.brandName || 'Gimnasio SEM',
    });

    const computedBrand = brandMath.normalizeTenantBrand({
      primaryHex: aiResult.extractedBrand.accentHex,
      themeMode: aiResult.extractedBrand.backgroundMode,
      autoAdjust: true,
    });

    await recordTelemetry(auth, 'brand_pdf_study', aiResult.telemetry);

    return {
      ...aiResult,
      computedBrand,
    };
  }

  return {
    listExercises,
    createPrivateExercise,
    createAnimationRequest,
    approveMesocycle,
    getClientMesocycleById,
    getClientTodayWorkout,
    rejectClientBaseRoutineEdit,
    syncOfflineSession,
    generateAiRoutine,
    copilotChat,
    readaptAiRoutine,
    importExcelRoutine,
    extractInBodyAi,
    extractBrandPdfAi,
  };
}

const defaultRoutineService = createRoutineService();

module.exports = {
  createPgRoutineRepository,
  createRoutineService,
  defaultRoutineService,
};

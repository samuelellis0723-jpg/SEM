const { env } = require('../config/env');
const { withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const {
  filterSafeExercises,
  validateLockedExercisesPreserved,
  applyDeterministicRampMode,
} = require('../ai/biomechanicalPrefilter');
const { createAiProvider } = require('../ai/aiProvider');
const { defaultBiomechanicalRagAgent } = require('./agents/biomechanicalRagAgent');
const brandMath = require('../utils/brandMath');
const { getTenantDbContext } = require('../middlewares/auth');
const { applyCopilotActions } = require('./copilotActions');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

const SENSATION_LEVEL_MAP = Object.freeze({
  easy: 'easy',
  good: 'optimal',
  optimal: 'optimal',
  hard: 'hard',
  tired: 'hard',
  exhausted: 'exhausted',
});

const CARDIO_TOLERANCE_MAP = Object.freeze({
  comfortable: 'comfortable',
  clear: 'comfortable',
  winded: 'winded',
  not_applicable: 'not_applicable',
});

const WARMUP_PRESETS = Object.freeze({
  lower: [
    {
      id: 'warmup-lower-1',
      name: 'Movilidad de cadera 90/90',
      sets: 2,
      reps: '8 por lado',
      cue: 'Mantén el torso erguido y rota ambas caderas de forma controlada.',
      primaryMuscle: 'glutes',
      gifUrl: null,
    },
    {
      id: 'warmup-lower-2',
      name: 'Dorsiflexión de tobillo en pared',
      sets: 2,
      reps: '10 por lado',
      cue: 'Lleva la rodilla hacia adelante sin despegar el talón del suelo.',
      primaryMuscle: 'calves',
      gifUrl: null,
    },
    {
      id: 'warmup-lower-3',
      name: 'Puente de glúteo con pausa',
      sets: 2,
      reps: '12',
      cue: 'Empuja desde los talones y sostén 2 segundos arriba sin hiperextender lumbar.',
      primaryMuscle: 'glutes',
      gifUrl: null,
    },
  ],
  upper_push: [
    {
      id: 'warmup-push-1',
      name: 'Rotaciones torácicas en cuadrupedia',
      sets: 2,
      reps: '8 por lado',
      cue: 'Abre el pecho siguiendo la mano con la mirada manteniendo la cadera estable.',
      primaryMuscle: 'back',
      gifUrl: null,
    },
    {
      id: 'warmup-push-2',
      name: 'Dislocaciones de hombro con banda o pica',
      sets: 2,
      reps: '12',
      cue: 'Brazos extendidos y escápulas estables evitando elevar los trapecios.',
      primaryMuscle: 'shoulders',
      gifUrl: null,
    },
    {
      id: 'warmup-push-3',
      name: 'Flexiones escapulares en pared o suelo',
      sets: 2,
      reps: '12',
      cue: 'Junta y separa las escápulas lentamente manteniendo los codos bloqueados.',
      primaryMuscle: 'chest',
      gifUrl: null,
    },
  ],
  upper_pull: [
    {
      id: 'warmup-pull-1',
      name: 'Gato-camello torácico',
      sets: 2,
      reps: '10',
      cue: 'Alterna flexión y extensión dorsal acompañando cada fase con respiración pausada.',
      primaryMuscle: 'back',
      gifUrl: null,
    },
    {
      id: 'warmup-pull-2',
      name: 'Band pull-aparts suaves',
      sets: 2,
      reps: '15',
      cue: 'Tira hacia el pecho deprimiendo los hombros lejos de las orejas.',
      primaryMuscle: 'shoulders',
      gifUrl: null,
    },
    {
      id: 'warmup-pull-3',
      name: 'Retracción escapular en polea o colgado',
      sets: 2,
      reps: '10',
      cue: 'Inicia el movimiento bajando las escápulas sin flexionar los codos.',
      primaryMuscle: 'back',
      gifUrl: null,
    },
  ],
  full_body: [
    {
      id: 'warmup-full-1',
      name: 'Movilidad torácica con rotación',
      sets: 2,
      reps: '8 por lado',
      cue: 'Moviliza la columna dorsal con ritmo respiratorio controlado.',
      primaryMuscle: 'back',
      gifUrl: null,
    },
    {
      id: 'warmup-full-2',
      name: 'Bisagra de cadera con peso corporal',
      sets: 2,
      reps: '12',
      cue: 'Lleva la cadera hacia atrás manteniendo la columna neutra.',
      primaryMuscle: 'hamstrings',
      gifUrl: null,
    },
    {
      id: 'warmup-full-3',
      name: 'Dead Bug de activación lenta',
      sets: 2,
      reps: '8 por lado',
      cue: 'Presiona suavemente la zona lumbar contra el suelo al extender brazo y pierna.',
      primaryMuscle: 'core',
      gifUrl: null,
    },
  ],
});

function normalizeWarmupItem(item, index = 0, { includeExerciseId = false } = {}) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const name = String(item.name || item.name_es || item.nameEs || '').trim();
  if (!name) {
    return null;
  }
  const parsedSets = Number(item.sets);
  const sets =
    Number.isFinite(parsedSets) && parsedSets >= 1
      ? Math.min(10, Math.trunc(parsedSets))
      : 2;
  const rawReps = item.reps;
  const reps =
    rawReps !== undefined && rawReps !== null && String(rawReps).trim() !== ''
      ? String(rawReps).trim()
      : '10';
  const gifStoragePath = item.gif_storage_path || item.gifStoragePath || null;
  const gifUrl =
    typeof item.gifUrl === 'string' && item.gifUrl.trim()
      ? item.gifUrl.trim()
      : resolvePublicGifUrl(gifStoragePath) || null;
  const id =
    typeof item.id === 'string' && item.id.trim()
      ? item.id.trim()
      : item.exerciseId
        ? `warmup-${item.exerciseId}`
        : `warmup-${index + 1}`;
  const cue =
    typeof item.cue === 'string' && item.cue.trim()
      ? item.cue.trim()
      : typeof item.whyNote === 'string' && item.whyNote.trim()
        ? item.whyNote.trim()
        : null;
  const primaryMuscle =
    typeof item.primaryMuscle === 'string' && item.primaryMuscle.trim()
      ? item.primaryMuscle.trim()
      : typeof item.primary_muscle_group === 'string' && item.primary_muscle_group.trim()
        ? item.primary_muscle_group.trim()
        : null;

  const base = {
    id,
    name,
    sets,
    reps,
    cue,
    primaryMuscle,
    gifUrl,
  };

  if (includeExerciseId && item.exerciseId) {
    return { ...base, exerciseId: item.exerciseId };
  }
  return base;
}

function normalizeWarmupProtocol(items, options = {}) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((item, idx) => normalizeWarmupItem(item, idx, options))
    .filter(Boolean);
}

function inferDayMuscles({ targetMuscleGroups, focusLabel, title, exercises, exerciseMuscleById }) {
  const tokens = [];
  if (Array.isArray(targetMuscleGroups)) {
    tokens.push(...targetMuscleGroups);
  }
  if (focusLabel) {
    tokens.push(focusLabel);
  }
  if (Array.isArray(exercises)) {
    for (const ex of exercises) {
      const exId = ex?.exercise_id || ex?.exerciseId;
      const muscle =
        ex?.primary_muscle_group ||
        ex?.primaryMuscleGroup ||
        ex?.primaryMuscle ||
        (exerciseMuscleById && exId ? exerciseMuscleById.get(exId) : null);
      if (muscle) tokens.push(muscle);
    }
  }
  if (title) {
    tokens.push(title);
  }
  return tokens
    .map((t) => String(t || '').trim().toLowerCase())
    .filter(Boolean);
}

function suggestWarmupProtocolForDay({
  targetMuscleGroups = [],
  focusLabel = null,
  title = '',
  exercises = [],
  exerciseMuscleById = null,
} = {}) {
  const tokens = inferDayMuscles({
    targetMuscleGroups,
    focusLabel,
    title,
    exercises,
    exerciseMuscleById,
  });

  const joined = tokens.join(' ');
  const hasLower = /(quad|hamstring|glute|calf|calves|leg|pierna|cuadricep|femoral|isquio|gluteo|tren inferior)/i.test(joined);
  const hasPush = /(chest|pec|shoulder|delt|tricep|pecho|hombro|empuje|push)/i.test(joined);
  const hasPull = /(back|lat|trap|bicep|row|espalda|dorsal|traccion|tiron|pull)/i.test(joined);

  let presetKey = 'full_body';
  if (hasLower && !hasPush && !hasPull) {
    presetKey = 'lower';
  } else if (hasPush && !hasLower && !hasPull) {
    presetKey = 'upper_push';
  } else if (hasPull && !hasLower && !hasPush) {
    presetKey = 'upper_pull';
  } else if (hasPush && hasPull && !hasLower) {
    presetKey = 'upper_push';
  }

  return WARMUP_PRESETS[presetKey].map((item) => ({ ...item }));
}

function resolveDayWarmupForPersistence(day, exerciseMuscleById = null) {
  if (Array.isArray(day?.warmup_protocol_json)) {
    return normalizeWarmupProtocol(day.warmup_protocol_json, { includeExerciseId: true });
  }
  if (Array.isArray(day?.warmupProtocol)) {
    return normalizeWarmupProtocol(day.warmupProtocol, { includeExerciseId: true });
  }
  return suggestWarmupProtocolForDay({
    targetMuscleGroups: day?.targetMuscleGroups || day?.target_muscle_groups || [],
    focusLabel: day?.focusLabel || null,
    title: day?.title || '',
    exercises: day?.exercises || [],
    exerciseMuscleById,
  });
}

async function resolveSessionInTx(client, ctx, { clientProfileId, sessionId, branchId }) {
  if (isUuid(sessionId)) {
    const { rows: byId } = await client.query(
      `SELECT id, tenant_id, branch_id, client_profile_id, routine_day_id,
              active_routine_exercise_id, status, custom_order_json, started_at, completed_at
         FROM public.workout_sessions
        WHERE id = $1 AND tenant_id = $2 AND client_profile_id = $3
        LIMIT 1`,
      [sessionId, ctx.tenantId, clientProfileId]
    );
    if (byId.length > 0) {
      return byId[0];
    }
  }

  const { rows: activeRows } = await client.query(
    `SELECT id, tenant_id, branch_id, client_profile_id, routine_day_id,
            active_routine_exercise_id, status, custom_order_json, started_at, completed_at
       FROM public.workout_sessions
      WHERE tenant_id = $1 AND client_profile_id = $2 AND status = 'in_progress'
      ORDER BY started_at DESC
      LIMIT 1`,
    [ctx.tenantId, clientProfileId]
  );
  if (activeRows.length > 0) {
    return activeRows[0];
  }

  let routineDayId = null;
  if (isUuid(sessionId)) {
    const { rows: dayRows } = await client.query(
      `SELECT id
         FROM public.routine_days
        WHERE id = $1 AND tenant_id = $2
        LIMIT 1`,
      [sessionId, ctx.tenantId]
    );
    if (dayRows.length > 0) {
      routineDayId = dayRows[0].id;
    }
  }

  if (!routineDayId) {
    const { rows: approvedRows } = await client.query(
      `SELECT rd.id AS routine_day_id
         FROM public.mesocycles m
         JOIN public.microcycles_weeks mw ON mw.mesocycle_id = m.id AND mw.tenant_id = m.tenant_id
         JOIN public.routine_days rd ON rd.microcycle_week_id = mw.id AND rd.tenant_id = m.tenant_id
        WHERE m.tenant_id = $1
          AND m.client_profile_id = $2
          AND m.approval_status = 'approved_by_trainer'
          AND m.deleted_at IS NULL
        ORDER BY m.approved_at DESC NULLS LAST, m.created_at DESC, mw.week_number ASC, rd.day_index ASC
        LIMIT 1`,
      [ctx.tenantId, clientProfileId]
    );
    routineDayId = approvedRows[0]?.routine_day_id || null;
  }

  if (!routineDayId) {
    return null;
  }

  const { rows: created } = await client.query(
    `INSERT INTO public.workout_sessions
       (tenant_id, branch_id, client_profile_id, routine_day_id, status)
     VALUES ($1, $2, $3, $4, 'in_progress')
     RETURNING id, tenant_id, branch_id, client_profile_id, routine_day_id,
               active_routine_exercise_id, status, custom_order_json, started_at, completed_at`,
    [ctx.tenantId, branchId || null, clientProfileId, routineDayId]
  );
  return created[0];
}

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

    async findLatestJointFlags(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT joint_flags_json
             FROM public.physical_tests
            WHERE tenant_id = $1 AND client_profile_id = $2
            ORDER BY COALESCE(evaluated_at, created_at) DESC
            LIMIT 10`,
          [ctx.tenantId, clientProfileId]
        );
        const collected = [];
        for (const row of rows) {
          if (Array.isArray(row.joint_flags_json)) {
            collected.push(...row.joint_flags_json);
          }
        }
        return Array.from(new Set(collected));
      });
    },

    async countDailyAiUsage(ctx) {
      if (!ctx.tenantId) return 0;
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT COUNT(*)::int AS total
             FROM public.ai_usage_logs
            WHERE tenant_id = $1
              AND status = 'success'
              AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC')`,
          [ctx.tenantId]
        );
        return rows[0]?.total ?? 0;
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
            const targetMuscleGroups =
              Array.isArray(day.targetMuscleGroups) && day.targetMuscleGroups.length > 0
                ? day.targetMuscleGroups
                : Array.isArray(day.target_muscle_groups) && day.target_muscle_groups.length > 0
                  ? day.target_muscle_groups
                  : day.focusLabel
                    ? [day.focusLabel]
                    : [];
            const warmupProtocol = resolveDayWarmupForPersistence({
              ...day,
              targetMuscleGroups,
            });
            const { rows: dRows } = await client.query(
              `INSERT INTO public.routine_days
                 (tenant_id, microcycle_week_id, day_index, title, target_muscle_groups, warmup_protocol_json)
               VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
               RETURNING id, day_index, title, target_muscle_groups, warmup_protocol_json`,
              [
                ctx.tenantId,
                createdWeek.id,
                day.dayIndex || day.dayNumber || 1,
                day.title || `Día ${day.dayIndex || day.dayNumber || 1}`,
                JSON.stringify(targetMuscleGroups),
                JSON.stringify(warmupProtocol),
              ]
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

    async findMesocycleFullById(ctx, mesocycleId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: mesoRows } = await client.query(
          `SELECT id, tenant_id, client_profile_id, trainer_user_id, title, phase,
                  approval_status, duration_weeks, origin_type, start_date, end_date,
                  approved_at, created_at
             FROM public.mesocycles
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [mesocycleId, ctx.tenantId]
        );
        const mesocycle = mesoRows[0] || null;
        if (!mesocycle) return null;

        const { rows: weeksRows } = await client.query(
          `SELECT id, week_number, focus_label, is_ramp_week
             FROM public.microcycles_weeks
            WHERE tenant_id = $1 AND mesocycle_id = $2
            ORDER BY week_number ASC`,
          [ctx.tenantId, mesocycle.id]
        );

        const weekIds = weeksRows.map((w) => w.id);
        let daysRows = [];
        if (weekIds.length > 0) {
          const dRes = await client.query(
            `SELECT id, microcycle_week_id, day_index, title, target_muscle_groups,
                    warmup_protocol_json, estimated_duration_min
               FROM public.routine_days
              WHERE tenant_id = $1 AND microcycle_week_id = ANY($2::uuid[])
              ORDER BY day_index ASC`,
            [ctx.tenantId, weekIds]
          );
          daysRows = dRes.rows;
        }

        const dayIds = daysRows.map((d) => d.id);
        let exercisesRows = [];
        if (dayIds.length > 0) {
          const eRes = await client.query(
            `SELECT re.id, re.routine_day_id, re.exercise_id, re.alternative_exercise_id,
                    re.order_index, re.sets_count, re.target_reps, re.target_weight_kg,
                    re.rest_seconds, re.rir, re.approval_state, re.is_locked_by_trainer,
                    re.why_capsule_es, re.why_capsule_en,
                    ec.name_es, ec.name_en, ec.primary_muscle_group, ec.equipment_type, ec.gif_storage_path
               FROM public.routine_exercises re
               LEFT JOIN public.exercises_catalog ec ON ec.id = re.exercise_id
              WHERE re.tenant_id = $1 AND re.routine_day_id = ANY($2::uuid[])
              ORDER BY re.order_index ASC`,
            [ctx.tenantId, dayIds]
          );
          exercisesRows = eRes.rows;
        }

        const exercisesByDay = new Map();
        for (const ex of exercisesRows) {
          if (!exercisesByDay.has(ex.routine_day_id)) exercisesByDay.set(ex.routine_day_id, []);
          exercisesByDay.get(ex.routine_day_id).push(ex);
        }

        const daysByWeek = new Map();
        for (const d of daysRows) {
          if (!daysByWeek.has(d.microcycle_week_id)) daysByWeek.set(d.microcycle_week_id, []);
          daysByWeek.get(d.microcycle_week_id).push({
            ...d,
            exercises: exercisesByDay.get(d.id) || [],
          });
        }

        return {
          ...mesocycle,
          weeks: weeksRows.map((w) => ({
            ...w,
            days: daysByWeek.get(w.id) || [],
          })),
        };
      });
    },

    async insertWeekDay(ctx, { mesocycleId, weekId, trainerUserId, dayIndex, title, targetMuscleGroups, warmupProtocol }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: mesoRows } = await client.query(
          `SELECT id, trainer_user_id
             FROM public.mesocycles
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [mesocycleId, ctx.tenantId]
        );
        if (mesoRows.length === 0) return { ok: false, reason: 'meso_not_found' };
        if (mesoRows[0].trainer_user_id !== trainerUserId) return { ok: false, reason: 'forbidden' };

        const { rows: weekRows } = await client.query(
          `SELECT id
             FROM public.microcycles_weeks
            WHERE id = $1 AND mesocycle_id = $2 AND tenant_id = $3
            LIMIT 1`,
          [weekId, mesocycleId, ctx.tenantId]
        );
        if (weekRows.length === 0) return { ok: false, reason: 'week_not_found' };

        let resolvedDayIndex = dayIndex;
        if (!resolvedDayIndex) {
          const { rows: maxRows } = await client.query(
            `SELECT COALESCE(MAX(day_index), 0)::int AS max_day
               FROM public.routine_days
              WHERE microcycle_week_id = $1 AND tenant_id = $2`,
            [weekId, ctx.tenantId]
          );
          resolvedDayIndex = (maxRows[0]?.max_day ?? 0) + 1;
        }
        if (resolvedDayIndex < 1 || resolvedDayIndex > 7) {
          return { ok: false, reason: 'max_days' };
        }

        const resolvedWarmup = resolveDayWarmupForPersistence({
          title,
          targetMuscleGroups,
          warmupProtocol,
        });

        try {
          const { rows } = await client.query(
            `INSERT INTO public.routine_days
               (tenant_id, microcycle_week_id, day_index, title, target_muscle_groups, warmup_protocol_json)
             VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
             RETURNING id, microcycle_week_id, day_index, title, target_muscle_groups,
                       warmup_protocol_json, estimated_duration_min`,
            [
              ctx.tenantId,
              weekId,
              resolvedDayIndex,
              title,
              JSON.stringify(targetMuscleGroups || []),
              JSON.stringify(resolvedWarmup),
            ]
          );
          return { ok: true, day: { ...rows[0], exercises: [] } };
        } catch (err) {
          if (err && err.code === '23505') {
            return { ok: false, reason: 'duplicate_day' };
          }
          throw err;
        }
      });
    },

    async updateDayAndExercises(ctx, { mesocycleId, dayId, trainerUserId, title, targetMuscleGroups, warmupProtocol, exercises }) {
      try {
        return await withTenantTransaction(ctx, async (client) => {
          const { rows: mesoRows } = await client.query(
            `SELECT id, trainer_user_id, approval_status
               FROM public.mesocycles
              WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
              LIMIT 1`,
            [mesocycleId, ctx.tenantId]
          );
          if (mesoRows.length === 0) return { ok: false, reason: 'meso_not_found' };
          if (mesoRows[0].trainer_user_id !== trainerUserId) return { ok: false, reason: 'forbidden' };

          const { rows: dayRows } = await client.query(
            `SELECT rd.id, rd.microcycle_week_id, rd.day_index, rd.title,
                    rd.target_muscle_groups, rd.warmup_protocol_json
               FROM public.routine_days rd
               JOIN public.microcycles_weeks mw ON mw.id = rd.microcycle_week_id
              WHERE rd.id = $1 AND mw.mesocycle_id = $2 AND rd.tenant_id = $3
              LIMIT 1`,
            [dayId, mesocycleId, ctx.tenantId]
          );
          if (dayRows.length === 0) return { ok: false, reason: 'day_not_found' };

          const { rows: updatedDayRows } = await client.query(
            `UPDATE public.routine_days
                SET title = COALESCE($3, title),
                    target_muscle_groups = COALESCE($4::jsonb, target_muscle_groups),
                    warmup_protocol_json = COALESCE($5::jsonb, warmup_protocol_json)
              WHERE id = $1 AND tenant_id = $2
              RETURNING id, microcycle_week_id, day_index, title, target_muscle_groups,
                        warmup_protocol_json, estimated_duration_min`,
            [
              dayId,
              ctx.tenantId,
              title ?? null,
              targetMuscleGroups !== undefined ? JSON.stringify(targetMuscleGroups) : null,
              warmupProtocol !== undefined ? JSON.stringify(warmupProtocol) : null,
            ]
          );
          const updatedDay = updatedDayRows[0];

          if (Array.isArray(exercises)) {
            const { rows: existingRows } = await client.query(
              `SELECT id, exercise_id, order_index
                 FROM public.routine_exercises
                WHERE routine_day_id = $1 AND tenant_id = $2
                ORDER BY order_index ASC, created_at ASC`,
              [dayId, ctx.tenantId]
            );

            // Desplazar order_index temporalmente dentro de la transacción para evitar
            // colisiones al reordenar filas existentes si existe restricción UNIQUE.
            if (existingRows.length > 0) {
              await client.query(
                `UPDATE public.routine_exercises
                    SET order_index = order_index + 1000
                  WHERE routine_day_id = $1 AND tenant_id = $2`,
                [dayId, ctx.tenantId]
              );
            }

            const existingById = new Map(existingRows.map((row) => [row.id, row]));
            const consumedIds = new Set();
            const matchedRowForIndex = new Array(exercises.length).fill(null);

            for (let i = 0; i < exercises.length; i += 1) {
              const ex = exercises[i];
              const candidateId = ex.id || ex.routineExerciseId || ex.routine_exercise_id;
              if (candidateId && existingById.has(candidateId) && !consumedIds.has(candidateId)) {
                matchedRowForIndex[i] = existingById.get(candidateId);
                consumedIds.add(candidateId);
              }
            }

            for (let i = 0; i < exercises.length; i += 1) {
              if (matchedRowForIndex[i]) continue;
              const ex = exercises[i];
              const incomingExerciseId = ex.exerciseId || ex.exercise_id;
              const match = existingRows.find(
                (row) => !consumedIds.has(row.id) && row.exercise_id === incomingExerciseId
              );
              if (match) {
                matchedRowForIndex[i] = match;
                consumedIds.add(match.id);
              }
            }

            const approvalState =
              mesoRows[0].approval_status === 'approved_by_trainer' ||
              mesoRows[0].approval_status === 'continuity_mode'
                ? 'approved_by_trainer'
                : 'ai_proposal';

            const removedIds = existingRows
              .filter((row) => !consumedIds.has(row.id))
              .map((row) => row.id);

            for (const removedId of removedIds) {
              try {
                await client.query(
                  `DELETE FROM public.routine_exercises
                    WHERE id = $1 AND routine_day_id = $2 AND tenant_id = $3`,
                  [removedId, dayId, ctx.tenantId]
                );
              } catch (err) {
                if (err && err.code === '23503') {
                  const conflictErr = new Error('has_logged_sets');
                  conflictErr.reason = 'has_logged_sets';
                  throw conflictErr;
                }
                throw err;
              }
            }

            for (let i = 0; i < exercises.length; i += 1) {
              const ex = exercises[i];
              const matched = matchedRowForIndex[i];
              const exerciseId = ex.exerciseId || ex.exercise_id;
              const alternativeExerciseId = ex.alternativeExerciseId || ex.alternative_exercise_id || null;
              const orderIndex = ex.sortOrder ?? ex.orderIndex ?? ex.order_index ?? i + 1;
              const setsCount = ex.sets ?? ex.sets_count ?? 3;
              const targetReps = String(ex.reps ?? ex.targetReps ?? ex.target_reps ?? '10-12');
              const targetWeightKg = ex.targetWeightKg ?? ex.target_weight_kg ?? null;
              const restSeconds = ex.restSeconds ?? ex.rest_seconds ?? 90;
              const rir = ex.rir ?? 2;
              const isLocked = Boolean(ex.trainerLocked ?? ex.isLocked ?? ex.is_locked_by_trainer);
              const whyCapsuleEs = ex.whyNote ?? ex.why_capsule_es ?? null;

              if (matched) {
                await client.query(
                  `UPDATE public.routine_exercises
                      SET exercise_id = $3,
                          alternative_exercise_id = $4,
                          order_index = $5,
                          sets_count = $6,
                          target_reps = $7,
                          target_weight_kg = $8,
                          rest_seconds = $9,
                          rir = $10,
                          approval_state = $11,
                          is_locked_by_trainer = $12,
                          why_capsule_es = $13
                    WHERE id = $1 AND tenant_id = $2`,
                  [
                    matched.id,
                    ctx.tenantId,
                    exerciseId,
                    alternativeExerciseId,
                    orderIndex,
                    setsCount,
                    targetReps,
                    targetWeightKg,
                    restSeconds,
                    rir,
                    approvalState,
                    isLocked,
                    whyCapsuleEs,
                  ]
                );
              } else {
                await client.query(
                  `INSERT INTO public.routine_exercises
                     (tenant_id, routine_day_id, exercise_id, alternative_exercise_id, order_index,
                      sets_count, target_reps, target_weight_kg, rest_seconds, rir,
                      approval_state, is_locked_by_trainer, why_capsule_es)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
                  [
                    ctx.tenantId,
                    dayId,
                    exerciseId,
                    alternativeExerciseId,
                    orderIndex,
                    setsCount,
                    targetReps,
                    targetWeightKg,
                    restSeconds,
                    rir,
                    approvalState,
                    isLocked,
                    whyCapsuleEs,
                  ]
                );
              }
            }
          }

          const { rows: exRows } = await client.query(
            `SELECT re.id, re.routine_day_id, re.exercise_id, re.alternative_exercise_id,
                    re.order_index, re.sets_count, re.target_reps, re.target_weight_kg,
                    re.rest_seconds, re.rir, re.approval_state, re.is_locked_by_trainer,
                    re.why_capsule_es, re.why_capsule_en,
                    ec.name_es, ec.name_en, ec.primary_muscle_group, ec.equipment_type, ec.gif_storage_path
               FROM public.routine_exercises re
               LEFT JOIN public.exercises_catalog ec ON ec.id = re.exercise_id
              WHERE re.tenant_id = $1 AND re.routine_day_id = $2
              ORDER BY re.order_index ASC`,
            [ctx.tenantId, dayId]
          );

          return { ok: true, day: { ...updatedDay, exercises: exRows } };
        });
      } catch (err) {
        if (err && err.reason === 'has_logged_sets') {
          return { ok: false, reason: 'has_logged_sets' };
        }
        throw err;
      }
    },

    async discardMesocycle(ctx, { mesocycleId, trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: existing } = await client.query(
          `SELECT id, trainer_user_id, approval_status
             FROM public.mesocycles
            WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
            LIMIT 1`,
          [mesocycleId, ctx.tenantId]
        );
        if (existing.length === 0) return { ok: false, reason: 'not_found' };
        if (existing[0].trainer_user_id !== trainerUserId) return { ok: false, reason: 'forbidden' };
        if (existing[0].approval_status !== 'ai_proposal') return { ok: false, reason: 'conflict' };

        const { rows } = await client.query(
          `UPDATE public.mesocycles
              SET approval_status = 'discarded'
            WHERE id = $1 AND tenant_id = $2 AND approval_status = 'ai_proposal' AND deleted_at IS NULL
            RETURNING id, approval_status`,
          [mesocycleId, ctx.tenantId]
        );
        return { ok: true, row: rows[0] };
      });
    },

    async findApprovedActiveMesocycleForClient(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT m.id,
                  m.tenant_id,
                  m.client_profile_id,
                  m.title,
                  m.phase,
                  m.approval_status,
                  m.duration_weeks,
                  m.start_date,
                  m.end_date,
                  rd_first.id AS default_day_id,
                  rd_first.day_index AS default_day_index,
                  rd_first.title AS default_day_title,
                  rd_first.warmup_protocol_json AS default_day_warmup_protocol_json,
                  rd_first.exercise_count AS default_day_exercise_count
             FROM public.mesocycles m
             LEFT JOIN LATERAL (
               SELECT rd.id,
                      rd.day_index,
                      rd.title,
                      rd.warmup_protocol_json,
                      (
                        SELECT COUNT(*)::int
                          FROM public.routine_exercises re
                         WHERE re.tenant_id = m.tenant_id
                           AND re.routine_day_id = rd.id
                           AND re.approval_state = 'approved_by_trainer'
                      ) AS exercise_count
                 FROM public.microcycles_weeks mw
                 JOIN public.routine_days rd ON rd.microcycle_week_id = mw.id
                WHERE mw.mesocycle_id = m.id
                  AND mw.tenant_id = m.tenant_id
                ORDER BY mw.week_number ASC, rd.day_index ASC
                LIMIT 1
             ) rd_first ON true
            WHERE m.tenant_id = $1
              AND m.client_profile_id = $2
              AND m.approval_status = 'approved_by_trainer'
              AND m.deleted_at IS NULL
            ORDER BY m.approved_at DESC NULLS LAST, m.created_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async listMesocycleDays(ctx, mesocycleId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT rd.id,
                  rd.day_index,
                  rd.title,
                  rd.warmup_protocol_json,
                  mw.week_number,
                  (
                    SELECT COUNT(*)::int
                      FROM public.routine_exercises re
                     WHERE re.tenant_id = $1
                       AND re.routine_day_id = rd.id
                       AND re.approval_state = 'approved_by_trainer'
                  ) AS exercise_count
             FROM public.microcycles_weeks mw
             JOIN public.routine_days rd ON rd.microcycle_week_id = mw.id
            WHERE mw.mesocycle_id = $2
              AND mw.tenant_id = $1
            ORDER BY mw.week_number ASC, rd.day_index ASC`,
          [ctx.tenantId, mesocycleId]
        );
        return rows;
      });
    },

    async listDayExercises(ctx, routineDayId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT re.id,
                  re.exercise_id,
                  re.alternative_exercise_id,
                  re.order_index,
                  re.sets_count,
                  re.target_reps,
                  re.target_weight_kg,
                  re.rest_seconds,
                  re.rir,
                  re.approval_state,
                  re.is_locked_by_trainer,
                  re.why_capsule_es,
                  re.why_capsule_en,
                  ec.name_es,
                  ec.name_en,
                  ec.primary_muscle_group,
                  ec.gif_storage_path,
                  alt.id AS alt_exercise_id,
                  alt.name_es AS alt_name_es,
                  alt.name_en AS alt_name_en,
                  alt.gif_storage_path AS alt_gif_storage_path
             FROM public.routine_exercises re
             LEFT JOIN public.exercises_catalog ec
               ON ec.id = re.exercise_id
             LEFT JOIN public.exercises_catalog alt
               ON alt.id = COALESCE(re.alternative_exercise_id, ec.default_alternative_exercise_id)
            WHERE re.tenant_id = $1
              AND re.routine_day_id = $2
            ORDER BY re.order_index ASC`,
          [ctx.tenantId, routineDayId]
        );
        return rows.map((row) => ({
          ...row,
          target_weight_kg:
            row.target_weight_kg !== null && row.target_weight_kg !== undefined
              ? Number(row.target_weight_kg)
              : null,
        }));
      });
    },

    async findClientHomeContext(ctx, userId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: profileRows } = await client.query(
          `SELECT cp.id,
                  cp.tenant_id,
                  cp.user_id,
                  cp.assigned_trainer_id,
                  cp.primary_goal,
                  cp.training_days_per_week,
                  cp.onboarding_state,
                  cp.last_attendance_at,
                  u.full_name,
                  u.email,
                  (
                    SELECT mp.status
                      FROM public.memberships_payments mp
                     WHERE mp.tenant_id = cp.tenant_id
                       AND mp.client_profile_id = cp.id
                       AND mp.status <> 'voided'
                     ORDER BY mp.period_end DESC, mp.created_at DESC
                     LIMIT 1
                  ) AS payment_status
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.user_id = $1
              AND cp.tenant_id = $2
              AND cp.deleted_at IS NULL
            LIMIT 1`,
          [userId, ctx.tenantId]
        );
        const profile = profileRows[0] || null;
        if (!profile) return null;

        let assignedTrainer = null;
        if (profile.assigned_trainer_id) {
          const { rows: trainerRows } = await client.query(
            `SELECT u.id, u.full_name, tm.shift_status
               FROM public.users u
               LEFT JOIN public.tenant_memberships tm
                 ON tm.user_id = u.id
                AND tm.tenant_id = $2
                AND tm.status = 'active'
              WHERE u.id = $1
                AND u.deleted_at IS NULL
              LIMIT 1`,
            [profile.assigned_trainer_id, ctx.tenantId]
          );
          if (trainerRows[0]) {
            const t = trainerRows[0];
            assignedTrainer = {
              id: t.id,
              name: t.full_name,
              fullName: t.full_name,
              onFloor: t.shift_status === 'on_duty' || t.shift_status === 'in_evaluation',
            };
          }
        }

        const { rows: sessionStatsRows } = await client.query(
          `SELECT COUNT(*) FILTER (WHERE completed_at >= date_trunc('week', now()))::int AS weekly_sessions_done,
                  COUNT(*)::int AS total_completed_sessions,
                  COUNT(*) FILTER (
                    WHERE completed_at >= date_trunc('week', now()) - interval '3 weeks'
                      AND completed_at < date_trunc('week', now()) - interval '2 weeks'
                  )::int AS w1_sessions,
                  COUNT(*) FILTER (
                    WHERE completed_at >= date_trunc('week', now()) - interval '2 weeks'
                      AND completed_at < date_trunc('week', now()) - interval '1 week'
                  )::int AS w2_sessions,
                  COUNT(*) FILTER (
                    WHERE completed_at >= date_trunc('week', now()) - interval '1 week'
                      AND completed_at < date_trunc('week', now())
                  )::int AS w3_sessions,
                  COALESCE(
                    ARRAY_AGG(DISTINCT (completed_at AT TIME ZONE 'UTC')::date::text)
                    FILTER (WHERE completed_at IS NOT NULL),
                    ARRAY[]::text[]
                  ) AS session_dates
             FROM public.workout_sessions
            WHERE tenant_id = $1
              AND client_profile_id = $2
              AND status = 'completed'`,
          [ctx.tenantId, profile.id]
        );

        const { rows: attendanceRows } = await client.query(
          `SELECT COALESCE(
                    ARRAY_AGG(DISTINCT (checked_in_at AT TIME ZONE 'UTC')::date::text),
                    ARRAY[]::text[]
                  ) AS attendance_dates
             FROM public.attendance_logs
            WHERE tenant_id = $1
              AND client_profile_id = $2`,
          [ctx.tenantId, profile.id]
        );

        const stats = sessionStatsRows[0] || {};
        const activityDates = Array.from(
          new Set([...(stats.session_dates || []), ...(attendanceRows[0]?.attendance_dates || [])])
        );
        const currentWeekDone = Number(stats.weekly_sessions_done ?? 0);

        return {
          profile,
          assignedTrainer,
          weeklySessionsDone: currentWeekDone,
          completedWorkouts: Number(stats.total_completed_sessions ?? currentWeekDone),
          weeklyHistory: [
            Number(stats.w1_sessions ?? 0),
            Number(stats.w2_sessions ?? 0),
            Number(stats.w3_sessions ?? 0),
            currentWeekDone,
          ],
          activityDates,
        };
      });
    },

    async listPublishedEvents(ctx) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT ge.id,
                  ge.tenant_id,
                  ge.branch_id,
                  b.name AS branch_name,
                  ge.title,
                  ge.description,
                  ge.event_type,
                  ge.starts_at,
                  ge.ends_at,
                  ge.banner_storage_path,
                  ge.is_published,
                  ge.created_at
             FROM public.gym_events ge
             LEFT JOIN public.branches b
               ON b.id = ge.branch_id AND b.tenant_id = ge.tenant_id
            WHERE ge.tenant_id = $1
              AND ge.deleted_at IS NULL
              AND ge.is_published = true
              AND (ge.ends_at IS NULL OR ge.ends_at >= now())
              AND ($2::uuid IS NULL OR ge.branch_id IS NULL OR ge.branch_id = $2::uuid)
            ORDER BY ge.starts_at ASC`,
          [ctx.tenantId, ctx.branchId || null]
        );
        return rows;
      });
    },

    async findPublishedEventById(ctx, eventId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, tenant_id, branch_id, title, starts_at, ends_at
             FROM public.gym_events
            WHERE id = $1
              AND tenant_id = $2
              AND deleted_at IS NULL
              AND is_published = true
            LIMIT 1`,
          [eventId, ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async listClientEventRsvps(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT rating_reasons_json->>'eventId' AS event_id,
                  rating_reasons_json->>'status' AS status,
                  created_at
             FROM public.post_session_feedback
            WHERE tenant_id = $1
              AND client_profile_id = $2
              AND feedback_type = 'session_checkin'
              AND workout_session_id IS NULL
              AND rating_reasons_json->>'kind' = 'event_rsvp'
            ORDER BY created_at DESC`,
          [ctx.tenantId, clientProfileId]
        );
        const map = new Map();
        for (const r of rows) {
          if (r.event_id && !map.has(r.event_id)) {
            map.set(r.event_id, r.status === 'reserved');
          }
        }
        return map;
      });
    },

    async saveClientEventRsvp(ctx, { clientProfileId, eventId, reserved }) {
      return withTenantTransaction(ctx, async (client) => {
        const status = reserved ? 'reserved' : 'cancelled';
        const { rows } = await client.query(
          `INSERT INTO public.post_session_feedback
             (tenant_id, client_profile_id, feedback_type, rating_reasons_json)
           VALUES ($1, $2, 'session_checkin', $3::jsonb)
           RETURNING id, created_at`,
          [
            ctx.tenantId,
            clientProfileId,
            JSON.stringify({ kind: 'event_rsvp', eventId, status }),
          ]
        );
        return {
          id: rows[0]?.id,
          eventId,
          reserved: Boolean(reserved),
          status,
          reservedAt: rows[0]?.created_at || new Date().toISOString(),
        };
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

    async findOrCreateActiveWorkoutSession(ctx, { clientProfileId, routineDayId, branchId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: existing } = await client.query(
          `SELECT id, tenant_id, branch_id, client_profile_id, routine_day_id,
                  active_routine_exercise_id, status, custom_order_json, started_at, completed_at
             FROM public.workout_sessions
            WHERE tenant_id = $1
              AND client_profile_id = $2
              AND status = 'in_progress'
            ORDER BY ($3::uuid IS NOT NULL AND routine_day_id = $3::uuid) DESC, started_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId, isUuid(routineDayId) ? routineDayId : null]
        );
        if (existing.length > 0) {
          return existing[0];
        }

        if (!isUuid(routineDayId)) {
          return null;
        }

        const { rows: created } = await client.query(
          `INSERT INTO public.workout_sessions
             (tenant_id, branch_id, client_profile_id, routine_day_id, status)
           VALUES ($1, $2, $3, $4, 'in_progress')
           RETURNING id, tenant_id, branch_id, client_profile_id, routine_day_id,
                     active_routine_exercise_id, status, custom_order_json, started_at, completed_at`,
          [ctx.tenantId, branchId || null, clientProfileId, routineDayId]
        );
        return created[0];
      });
    },

    async saveWorkoutSessionSets(ctx, { clientProfileId, sessionId, branchId, logs }) {
      return withTenantTransaction(ctx, async (client) => {
        const session = await resolveSessionInTx(client, ctx, {
          clientProfileId,
          sessionId,
          branchId,
        });
        if (!session) {
          return { resolvedSessionId: null, persistedCount: 0 };
        }

        let persistedCount = 0;
        for (const log of logs || []) {
          const candidateId = log.routineExerciseId || log.dayItemId || log.exerciseId || null;
          if (!isUuid(candidateId)) {
            continue;
          }

          let { rows: reRows } = await client.query(
            `SELECT id, exercise_id, alternative_exercise_id
               FROM public.routine_exercises
              WHERE tenant_id = $1
                AND routine_day_id = $2
                AND (id = $3::uuid OR exercise_id = $3::uuid)
              ORDER BY (id = $3::uuid) DESC
              LIMIT 1`,
            [ctx.tenantId, session.routine_day_id, candidateId]
          );

          if (reRows.length === 0) {
            const fallbackRes = await client.query(
              `SELECT id, exercise_id, alternative_exercise_id
                 FROM public.routine_exercises
                WHERE tenant_id = $1 AND id = $2::uuid
                LIMIT 1`,
              [ctx.tenantId, candidateId]
            );
            reRows = fallbackRes.rows;
          }

          if (reRows.length === 0) {
            continue;
          }

          const reRow = reRows[0];
          const executedExerciseId = isUuid(log.executedExerciseId)
            ? log.executedExerciseId
            : log.usedAlternative && reRow.alternative_exercise_id
              ? reRow.alternative_exercise_id
              : reRow.exercise_id;

          const setNumber = Math.max(1, parseInt(log.setNumber ?? 1, 10) || 1);
          const rawWeight = log.actualWeightKg ?? log.confirmedWeightKg ?? log.weightKg ?? null;
          const actualWeightKg =
            rawWeight !== null &&
            rawWeight !== undefined &&
            rawWeight !== '' &&
            Number.isFinite(Number(rawWeight)) &&
            Number(rawWeight) >= 0
              ? Number(rawWeight)
              : null;

          const rawReps = log.actualReps ?? log.completedReps ?? log.reps ?? null;
          const parsedReps =
            rawReps !== null && rawReps !== undefined ? parseInt(String(rawReps), 10) : NaN;
          const actualReps = Number.isFinite(parsedReps) && parsedReps >= 0 ? parsedReps : null;

          const rawRpe = log.actualRpe ?? log.rpe ?? null;
          const actualRpe =
            rawRpe !== null &&
            rawRpe !== undefined &&
            rawRpe !== '' &&
            Number.isFinite(Number(rawRpe)) &&
            Number(rawRpe) >= 1 &&
            Number(rawRpe) <= 10
              ? Number(rawRpe)
              : null;

          const { rows: existingLog } = await client.query(
            `SELECT id
               FROM public.workout_set_logs
              WHERE tenant_id = $1
                AND workout_session_id = $2
                AND routine_exercise_id = $3
                AND set_number = $4
              LIMIT 1`,
            [ctx.tenantId, session.id, reRow.id, setNumber]
          );

          if (existingLog.length > 0) {
            await client.query(
              `UPDATE public.workout_set_logs
                  SET executed_exercise_id = $2,
                      actual_weight_kg = $3,
                      actual_reps = $4,
                      actual_rpe = $5,
                      completed_at = now()
                WHERE id = $1`,
              [existingLog[0].id, executedExerciseId, actualWeightKg, actualReps, actualRpe]
            );
          } else {
            await client.query(
              `INSERT INTO public.workout_set_logs
                 (tenant_id, workout_session_id, routine_exercise_id, executed_exercise_id,
                  set_number, actual_weight_kg, actual_reps, actual_rpe)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                ctx.tenantId,
                session.id,
                reRow.id,
                executedExerciseId,
                setNumber,
                actualWeightKg,
                actualReps,
                actualRpe,
              ]
            );
          }
          persistedCount += 1;
        }

        return { resolvedSessionId: session.id, persistedCount };
      });
    },

    async finishWorkoutSession(ctx, { clientProfileId, sessionId, branchId, payload = {} }) {
      return withTenantTransaction(ctx, async (client) => {
        const session = await resolveSessionInTx(client, ctx, {
          clientProfileId,
          sessionId,
          branchId,
        });
        if (!session) {
          return { resolvedSessionId: null, status: 'completed' };
        }

        const { rows: updatedRows } = await client.query(
          `UPDATE public.workout_sessions
              SET status = 'completed',
                  completed_at = COALESCE(completed_at, now())
            WHERE id = $1 AND tenant_id = $2
            RETURNING id, status, completed_at`,
          [session.id, ctx.tenantId]
        );

        const sensationLevel =
          SENSATION_LEVEL_MAP[String(payload.sensationLevel || payload.physicalFeel || '').toLowerCase()] ||
          null;
        const cardioTolerance =
          CARDIO_TOLERANCE_MAP[String(payload.cardioTolerance || payload.floorSupportRating || '').toLowerCase()] ||
          null;
        const painReported = Boolean(payload.painReported);
        const painNotes = payload.painNotes || payload.notes || null;

        if (sensationLevel || cardioTolerance || painReported || painNotes) {
          await client.query(
            `INSERT INTO public.post_session_feedback
               (tenant_id, client_profile_id, workout_session_id, feedback_type,
                sensation_level, cardio_tolerance, pain_reported, pain_location, pain_notes)
             VALUES ($1, $2, $3, 'session_checkin', $4, $5, $6, $7, $8)`,
            [
              ctx.tenantId,
              clientProfileId,
              session.id,
              sensationLevel,
              cardioTolerance,
              painReported,
              payload.painLocation || null,
              painNotes,
            ]
          );
        }

        return {
          resolvedSessionId: session.id,
          status: updatedRows[0]?.status || 'completed',
          completedAt: updatedRows[0]?.completed_at || null,
        };
      });
    },

    async updateWorkoutSessionOrder(ctx, { clientProfileId, sessionId, branchId, orderedItemIds }) {
      return withTenantTransaction(ctx, async (client) => {
        const session = await resolveSessionInTx(client, ctx, {
          clientProfileId,
          sessionId,
          branchId,
        });
        if (!session) {
          return { resolvedSessionId: null };
        }

        await client.query(
          `UPDATE public.workout_sessions
              SET custom_order_json = $3::jsonb
            WHERE id = $1 AND tenant_id = $2`,
          [session.id, ctx.tenantId, JSON.stringify(orderedItemIds || [])]
        );

        return { resolvedSessionId: session.id };
      });
    },

    async updateWorkoutSessionActiveExercise(
      ctx,
      { clientProfileId, sessionId, branchId, routineExerciseId }
    ) {
      return withTenantTransaction(ctx, async (client) => {
        const session = await resolveSessionInTx(client, ctx, {
          clientProfileId,
          sessionId,
          branchId,
        });
        if (!session) {
          return { resolvedSessionId: null };
        }

        if (isUuid(routineExerciseId)) {
          const { rows: reRows } = await client.query(
            `SELECT id
               FROM public.routine_exercises
              WHERE tenant_id = $1
                AND routine_day_id = $2
                AND (id = $3::uuid OR exercise_id = $3::uuid)
              ORDER BY (id = $3::uuid) DESC
              LIMIT 1`,
            [ctx.tenantId, session.routine_day_id, routineExerciseId]
          );

          if (reRows.length > 0) {
            await client.query(
              `UPDATE public.workout_sessions
                  SET active_routine_exercise_id = $3
                WHERE id = $1 AND tenant_id = $2`,
              [session.id, ctx.tenantId, reRows[0].id]
            );
          }
        }

        return { resolvedSessionId: session.id };
      });
    },

    async getCopilotClientContext(ctx, { clientProfileId, trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: profileRows } = await client.query(
          `SELECT primary_goal, medical_flags_json, blocked_patterns_json, onboarding_state
             FROM public.client_profiles
            WHERE id = $1 AND tenant_id = $2 AND assigned_trainer_id = $3 AND deleted_at IS NULL
            LIMIT 1`,
          [clientProfileId, ctx.tenantId, trainerUserId]
        );
        if (profileRows.length === 0) return null;

        const [anthro, inbody, tests, notes] = await Promise.all([
          client.query(
            `SELECT id, capture_mode, height_cm, lever_lower_vs_upper, lever_arms_vs_torso,
                    lever_neck_profile, asymmetry_notes, measurements_cm, recorded_at
               FROM public.anthropometry_records
              WHERE client_profile_id = $1 AND tenant_id = $2
              ORDER BY recorded_at DESC LIMIT 5`,
            [clientProfileId, ctx.tenantId]
          ),
          client.query(
            `SELECT id, weight_lb, body_fat_pct, skeletal_muscle_lb, total_muscle_lb, bone_mass_lb,
                    body_water_pct, protein_pct, visceral_fat_level, bmr_kcal, extended_metrics_json,
                    clinical_conditions_note, measured_at
               FROM public.inbody_records
              WHERE client_profile_id = $1 AND tenant_id = $2 AND deleted_at IS NULL
              ORDER BY measured_at DESC LIMIT 5`,
            [clientProfileId, ctx.tenantId]
          ),
          client.query(
            `SELECT id, test_category, status, results_json, computed_metrics_json, joint_flags_json,
                    COALESCE(evaluated_at, created_at) AS evaluated_at
               FROM public.physical_tests
              WHERE client_profile_id = $1 AND tenant_id = $2
              ORDER BY COALESCE(evaluated_at, created_at) DESC LIMIT 30`,
            [clientProfileId, ctx.tenantId]
          ),
          client.query(
            `SELECT id, note_text, created_at
               FROM public.trainer_private_notes
              WHERE client_profile_id = $1 AND trainer_user_id = $2
                AND tenant_id = $3 AND deleted_at IS NULL
              ORDER BY created_at DESC LIMIT 30`,
            [clientProfileId, trainerUserId, ctx.tenantId]
          ),
        ]);

        return {
          profile: profileRows[0],
          anthropometry: anthro.rows,
          inbody: inbody.rows,
          physicalTests: tests.rows,
          trainerNotes: notes.rows,
        };
      });
    },

    // Cartelera completa del entrenador: resumen compacto por cliente asignado.
    async listCopilotRoster(ctx, { trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS "clientProfileId", u.full_name AS nombre, cp.primary_goal AS "primaryGoal",
                  cp.medical_flags_json AS "medicalFlags", cp.blocked_patterns_json AS "blockedPatterns",
                  cp.last_attendance_at AS "lastAttendanceAt",
                  (SELECT row_to_json(i) FROM (
                     SELECT weight_lb, body_fat_pct, skeletal_muscle_lb, measured_at
                       FROM public.inbody_records
                      WHERE client_profile_id = cp.id AND tenant_id = cp.tenant_id AND deleted_at IS NULL
                      ORDER BY measured_at DESC LIMIT 1) i) AS "ultimoInbody",
                  (SELECT count(*)::int FROM public.physical_tests
                    WHERE client_profile_id = cp.id AND tenant_id = cp.tenant_id AND status = 'completed') AS "pruebasCompletadas",
                  (SELECT array_agg(left(n.note_text, 200)) FROM (
                     SELECT note_text FROM public.trainer_private_notes
                      WHERE client_profile_id = cp.id AND trainer_user_id = $2
                        AND tenant_id = cp.tenant_id AND deleted_at IS NULL
                      ORDER BY created_at DESC LIMIT 3) n) AS "notasRecientes"
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.assigned_trainer_id = $2 AND cp.deleted_at IS NULL
            ORDER BY u.full_name ASC
            LIMIT 60`,
          [ctx.tenantId, trainerUserId]
        );
        return rows;
      });
    },

    async logAiUsage(ctx, entry) {
      return withTenantTransaction(ctx, async (client) => {
        await client.query(
          `INSERT INTO public.ai_usage_logs
             (tenant_id, user_id, feature, provider, model, input_tokens, output_tokens,
              estimated_cost_usd, latency_ms, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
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
        return {
          feature: entry.feature,
          provider: entry.provider || 'mock',
          model: entry.model || 'mock',
          status: entry.status || 'success',
        };
      });
    },
  };
}

function hasNonEmptyValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (value && typeof value === 'object') {
    return Object.values(value).some((v) => v !== null && v !== undefined && v !== '');
  }
  return Boolean(value);
}

function mergeUniqueFlags(...sources) {
  const result = [];
  const seen = new Set();
  for (const src of sources) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      const normalized = String(item || '').trim();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        result.push(normalized);
      }
    }
  }
  return result;
}

function computeStreakDays(dateStrings = [], now = new Date()) {
  if (!Array.isArray(dateStrings) || dateStrings.length === 0) return 0;
  const dateSet = new Set(dateStrings);
  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayStr = cursor.toISOString().slice(0, 10);
  if (!dateSet.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!dateSet.has(cursor.toISOString().slice(0, 10))) {
      return 0;
    }
  }
  let streak = 0;
  while (dateSet.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

function resolvePublicGifUrl(storagePath, supabaseUrl = env.SUPABASE_URL) {
  if (!storagePath || typeof storagePath !== 'string') {
    return null;
  }
  const trimmed = storagePath.trim();
  if (!trimmed) {
    return null;
  }
  if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }
  if (!supabaseUrl) {
    return null;
  }
  const cleanPath = trimmed.replace(/^\/+/, '');
  if (!cleanPath) {
    return null;
  }
  return `${String(supabaseUrl).trim().replace(/\/+$/, '')}/storage/v1/object/public/sem-public-assets/${cleanPath}`;
}

function formatExerciseCatalogRow(ex) {
  const gifStoragePath = ex.gif_storage_path || ex.gifStoragePath || null;
  return {
    ...ex,
    nameEs: ex.name_es || ex.nameEs,
    nameEn: ex.name_en || ex.nameEn || null,
    primaryMuscleGroup: ex.primary_muscle_group || ex.primaryMuscleGroup || null,
    secondaryMuscles: ex.secondary_muscles || ex.secondaryMuscles || [],
    movementPattern: ex.movement_pattern || ex.movementPattern || null,
    equipmentType: ex.equipment_type || ex.equipmentType || null,
    difficultyLevel: ex.difficulty_level || ex.difficultyLevel || null,
    contraindications: ex.contraindications_json || ex.contraindications || [],
    gifStoragePath,
    gifUrl: resolvePublicGifUrl(gifStoragePath),
    defaultAlternativeExerciseId:
      ex.default_alternative_exercise_id || ex.defaultAlternativeExerciseId || null,
  };
}

function formatMesocycleExercise(ex) {
  const gifStoragePath = ex.gif_storage_path || ex.gifStoragePath || null;
  return {
    id: ex.id,
    exerciseId: ex.exercise_id || ex.exerciseId,
    alternativeExerciseId: ex.alternative_exercise_id || ex.alternativeExerciseId || null,
    sortOrder: ex.order_index ?? ex.sortOrder ?? 1,
    orderIndex: ex.order_index ?? ex.orderIndex ?? 1,
    sets: ex.sets_count ?? ex.sets ?? 3,
    reps: String(ex.target_reps ?? ex.reps ?? '10-12'),
    targetWeightKg:
      ex.target_weight_kg !== null && ex.target_weight_kg !== undefined
        ? Number(ex.target_weight_kg)
        : ex.targetWeightKg ?? null,
    restSeconds: ex.rest_seconds ?? ex.restSeconds ?? 90,
    rir: ex.rir ?? 2,
    approvalState: ex.approval_state || ex.approvalState || 'ai_proposal',
    trainerLocked: Boolean(ex.is_locked_by_trainer ?? ex.trainerLocked),
    whyNote: ex.why_capsule_es || ex.why_capsule_en || ex.whyNote || null,
    nameEs: ex.name_es || ex.nameEs || null,
    nameEn: ex.name_en || ex.nameEn || null,
    primaryMuscleGroup: ex.primary_muscle_group || ex.primaryMuscleGroup || null,
    equipmentType: ex.equipment_type || ex.equipmentType || null,
    gifStoragePath,
    gifUrl: resolvePublicGifUrl(gifStoragePath),
  };
}

function formatMesocycleDay(d) {
  const muscleGroups = Array.isArray(d.target_muscle_groups)
    ? d.target_muscle_groups
    : Array.isArray(d.targetMuscleGroups)
      ? d.targetMuscleGroups
      : [];
  const dayNumber = d.day_index ?? d.dayNumber ?? d.dayIndex ?? 1;
  const warmupProtocol = Array.isArray(d.warmup_protocol_json)
    ? d.warmup_protocol_json
    : Array.isArray(d.warmupProtocol)
      ? d.warmupProtocol
      : [];
  return {
    id: d.id,
    weekId: d.microcycle_week_id || d.weekId || null,
    dayNumber,
    dayIndex: dayNumber,
    title: d.title,
    focusLabel: d.focusLabel || (muscleGroups.length > 0 ? muscleGroups[0] : null),
    targetMuscleGroups: muscleGroups,
    warmupProtocol,
    estimatedDurationMin: d.estimated_duration_min ?? d.estimatedDurationMin ?? null,
    exercises: Array.isArray(d.exercises) ? d.exercises.map(formatMesocycleExercise) : [],
  };
}

function formatMesocycleFull(meso) {
  return {
    id: meso.id,
    clientProfileId: meso.client_profile_id || meso.clientProfileId,
    trainerUserId: meso.trainer_user_id || meso.trainerUserId,
    title: meso.title,
    phase: meso.phase,
    approvalStatus: meso.approval_status || meso.approvalStatus,
    durationWeeks: meso.duration_weeks ?? meso.durationWeeks,
    originType: meso.origin_type || meso.originType || 'manual',
    startDate: meso.start_date || meso.startDate || null,
    endDate: meso.end_date || meso.endDate || null,
    approvedAt: meso.approved_at || meso.approvedAt || null,
    createdAt: meso.created_at || meso.createdAt || null,
    weeks: (meso.weeks || []).map((w) => ({
      id: w.id,
      weekNumber: w.week_number ?? w.weekNumber,
      focusLabel: w.focus_label ?? w.focusLabel ?? null,
      isRampWeek: Boolean(w.is_ramp_week ?? w.isRampWeek),
      days: (w.days || []).map(formatMesocycleDay),
    })),
  };
}

function formatTodayExercise(ex) {
  const name = ex.name_es || ex.name_en || ex.name || 'Ejercicio';
  const targetWeightKg =
    ex.target_weight_kg !== undefined && ex.target_weight_kg !== null
      ? Number(ex.target_weight_kg)
      : ex.targetWeightKg ?? null;
  const sets = ex.sets_count ?? ex.sets ?? 3;
  const reps = ex.target_reps ?? ex.targetReps ?? '10-12';
  const restSeconds = ex.rest_seconds ?? ex.restSeconds ?? 90;
  const altGifStoragePath = ex.alt_gif_storage_path || null;
  const alternativeExercise = ex.alt_exercise_id
    ? {
        id: ex.alt_exercise_id,
        name: ex.alt_name_es || ex.alt_name_en || 'Variante',
        gifStoragePath: altGifStoragePath,
        gifUrl: resolvePublicGifUrl(altGifStoragePath),
      }
    : null;
  const gifStoragePath = ex.gif_storage_path || ex.gifStoragePath || null;

  return {
    ...ex,
    id: ex.id,
    routineExerciseId: ex.id,
    exerciseId: ex.exercise_id || ex.exerciseId,
    name,
    exerciseName: name,
    sets,
    reps,
    targetWeightKg,
    weight: targetWeightKg,
    restSeconds,
    primaryMuscle: ex.primary_muscle_group || ex.primaryMuscle || null,
    gifStoragePath,
    gifUrl: resolvePublicGifUrl(gifStoragePath),
    alternativeExercise,
    whyNote: ex.why_capsule_es || ex.why_capsule_en || ex.whyNote || null,
  };
}

function createRoutineService({
  repo = createPgRoutineRepository(),
  aiProvider = createAiProvider({ strictPrivacy: true }),
  config = env,
  applyActions = applyCopilotActions,
} = {}) {
  const fallbackDailyUsage = new Map();

  function getUtcDayKey(tenantId) {
    const day = new Date().toISOString().slice(0, 10);
    return `${tenantId}:${day}`;
  }

  async function resolveTenantDailyLimit(ctx, dailyLimitOverride) {
    if (typeof dailyLimitOverride === 'number' && dailyLimitOverride > 0) {
      return dailyLimitOverride;
    }
    if (typeof repo.findTenantAiDailyLimit === 'function') {
      const dbLimit = await repo.findTenantAiDailyLimit(ctx);
      if (typeof dbLimit === 'number' && dbLimit > 0) {
        return dbLimit;
      }
    }
    return Number(config?.AI_DAILY_TENANT_LIMIT ?? env.AI_DAILY_TENANT_LIMIT ?? 50);
  }

  async function assertAiDailyQuota(auth, { dailyLimitOverride, feature } = {}) {
    if (!auth?.tenantId) {
      return;
    }
    const ctx = getTenantDbContext(auth);
    const limit = await resolveTenantDailyLimit(ctx, dailyLimitOverride);
    const used =
      typeof repo.countDailyAiUsage === 'function'
        ? await repo.countDailyAiUsage(ctx)
        : fallbackDailyUsage.get(getUtcDayKey(auth.tenantId)) || 0;

    if (used >= limit) {
      if (feature && typeof repo.logAiUsage === 'function') {
        await repo.logAiUsage(ctx, {
          feature,
          provider: 'mock',
          model: 'quota_guard',
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
          latencyMs: 0,
          status: 'rate_limited',
        });
      }
      throw new ErrorAplicacion({
        statusCode: 429,
        codigo: ERROR_CODES.CUOTA_IA_EXCEDIDA,
        mensaje: `Cuota diaria de IA excedida (${used}/${limit} solicitudes hoy para este gimnasio).`,
      });
    }
  }
  async function listExercises({ auth, scope, muscleGroup, search }) {
    const rows = await repo.listExercises(getTenantDbContext(auth), { scope, muscleGroup, search });
    return rows.map(formatExerciseCatalogRow);
  }

  async function getTrainerMesocycleById({ auth, mesocycleId }) {
    const ctx = getTenantDbContext(auth);
    const mesocycle = await repo.findMesocycleFullById(ctx, mesocycleId);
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
        mensaje: 'Solo el entrenador titular del mesociclo puede consultarlo.',
      });
    }
    return formatMesocycleFull(mesocycle);
  }

  async function createTrainerMesocycle({ auth, payload }) {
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
        mensaje: 'Solo el entrenador titular puede crear mesociclos para este cliente.',
      });
    }

    const durationWeeks = Number(payload.durationWeeks || 4);
    const daysPerWeek = Number(payload.daysPerWeek || 3);
    const originType = payload.approvalStatus === 'ai_proposal' ? 'ai_generated' : 'manual';

    const weeks = [];
    for (let w = 1; w <= durationWeeks; w += 1) {
      const days = [];
      for (let d = 1; d <= daysPerWeek; d += 1) {
        const dayTitle = `Día ${d}`;
        const warmupProtocol = suggestWarmupProtocolForDay({
          title: dayTitle,
          targetMuscleGroups: payload.goal ? [payload.goal] : [],
        });
        days.push({
          dayIndex: d,
          title: dayTitle,
          warmupProtocol,
          warmup_protocol_json: warmupProtocol,
          exercises: [],
        });
      }
      weeks.push({
        weekNumber: w,
        focusLabel: w === 1 && payload.goal ? payload.goal : null,
        isRampWeek: false,
        days,
      });
    }

    const created = await repo.createMesocycleHierarchy(ctx, {
      clientProfileId: profile.id,
      title: payload.title,
      phase: payload.phase || 'adaptation',
      // En DB 'draft' se mapea a 'ai_proposal' (Day Zero protegido hasta aprobación humana)
      approvalStatus: 'ai_proposal',
      durationWeeks,
      originType,
      weeks,
    });

    return formatMesocycleFull(created);
  }

  async function addWeekDay({ auth, mesocycleId, weekId, payload }) {
    const ctx = getTenantDbContext(auth);
    const dayIndex = payload.dayNumber ?? payload.dayIndex ?? null;
    const targetMuscleGroups =
      Array.isArray(payload.targetMuscleGroups) && payload.targetMuscleGroups.length > 0
        ? payload.targetMuscleGroups
        : payload.focusLabel
          ? [payload.focusLabel]
          : [];

    const warmupProtocol =
      payload.warmupProtocol !== undefined
        ? normalizeWarmupProtocol(payload.warmupProtocol, { includeExerciseId: true })
        : suggestWarmupProtocolForDay({
            title: payload.title,
            targetMuscleGroups,
            focusLabel: payload.focusLabel || null,
          });

    const res = await repo.insertWeekDay(ctx, {
      mesocycleId,
      weekId,
      trainerUserId: auth.userId,
      dayIndex,
      title: payload.title,
      targetMuscleGroups,
      warmupProtocol,
    });

    if (!res.ok) {
      if (res.reason === 'meso_not_found' || res.reason === 'week_not_found') {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje:
            res.reason === 'meso_not_found'
              ? 'Mesociclo no encontrado.'
              : 'Semana del mesociclo no encontrada.',
        });
      }
      if (res.reason === 'forbidden') {
        throw new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'Solo el entrenador titular del mesociclo puede agregar días.',
        });
      }
      if (res.reason === 'duplicate_day') {
        throw new ErrorAplicacion({
          statusCode: 409,
          codigo: ERROR_CODES.DUPLICADO,
          mensaje: 'Ya existe un día con ese número en esta semana.',
        });
      }
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'El número de día debe estar entre 1 y 7.',
      });
    }

    return formatMesocycleDay(res.day);
  }

  async function updateMesocycleDay({ auth, mesocycleId, dayId, payload }) {
    const ctx = getTenantDbContext(auth);
    const targetMuscleGroups =
      payload.focusLabel !== undefined
        ? payload.focusLabel
          ? [payload.focusLabel]
          : []
        : undefined;
    const warmupProtocol =
      payload.warmupProtocol !== undefined
        ? normalizeWarmupProtocol(payload.warmupProtocol, { includeExerciseId: true })
        : undefined;

    const res = await repo.updateDayAndExercises(ctx, {
      mesocycleId,
      dayId,
      trainerUserId: auth.userId,
      title: payload.title,
      targetMuscleGroups,
      warmupProtocol,
      exercises: payload.exercises,
    });

    if (!res.ok) {
      if (res.reason === 'meso_not_found' || res.reason === 'day_not_found') {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje:
            res.reason === 'meso_not_found'
              ? 'Mesociclo no encontrado.'
              : 'Día de rutina no encontrado.',
        });
      }
      if (res.reason === 'forbidden') {
        throw new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'Solo el entrenador titular del mesociclo puede editar este día.',
        });
      }
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: 'No se pueden eliminar ejercicios que ya tienen series registradas.',
      });
    }

    return formatMesocycleDay(res.day);
  }

  async function discardMesocycle({ auth, mesocycleId }) {
    const res = await repo.discardMesocycle(getTenantDbContext(auth), {
      mesocycleId,
      trainerUserId: auth.userId,
    });
    if (!res.ok) {
      if (res.reason === 'not_found') {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Mesociclo no encontrado.',
        });
      }
      if (res.reason === 'forbidden') {
        throw new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.SIN_PERMISO,
          mensaje: 'Solo el entrenador titular puede descartar esta propuesta.',
        });
      }
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: 'Solo se pueden descartar propuestas pendientes (ai_proposal).',
      });
    }
    return {
      id: res.row.id,
      approvalStatus: res.row.approval_status,
    };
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
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile || mesocycle.client_profile_id !== profile.id) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'No tienes permiso para acceder a la rutina de otro cliente.',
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

  async function getClientHome({ auth }) {
    const ctx = getTenantDbContext(auth);
    let profile = null;
    let assignedTrainer = null;
    let weeklySessionsDone = 0;
    let completedWorkouts = 0;
    let weeklyHistory = [0, 0, 0, 0];
    let activityDates = [];

    if (typeof repo.findClientHomeContext === 'function') {
      const homeCtx = await repo.findClientHomeContext(ctx, auth.userId);
      if (homeCtx) {
        profile = homeCtx.profile;
        assignedTrainer = homeCtx.assignedTrainer || null;
        weeklySessionsDone = Number(homeCtx.weeklySessionsDone || 0);
        completedWorkouts = Number(homeCtx.completedWorkouts ?? weeklySessionsDone);
        weeklyHistory = Array.isArray(homeCtx.weeklyHistory)
          ? homeCtx.weeklyHistory
          : [0, 0, 0, weeklySessionsDone];
        activityDates = homeCtx.activityDates || [];
      }
    } else {
      profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    }

    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }

    const approved = await repo.findApprovedActiveMesocycleForClient(ctx, profile.id);
    const isDayZero = !approved || profile.onboarding_state === 'day_zero';
    const state = isDayZero ? 'DAY_ZERO' : 'ACTIVE_PLAN';
    const appState = isDayZero ? 'day_zero' : 'active';

    const weeklySessionsTarget = Number(profile.training_days_per_week || 4);
    const streakDays = computeStreakDays(activityDates);
    const adherencePct =
      weeklySessionsTarget > 0
        ? Math.min(100, Math.round((weeklySessionsDone / weeklySessionsTarget) * 100))
        : 0;

    let exerciseCount = Number(approved?.default_day_exercise_count ?? 0);
    if (!isDayZero && exerciseCount === 0 && typeof repo.listDayExercises === 'function') {
      const dayEx = await repo.listDayExercises(ctx, approved.default_day_id || approved.id);
      exerciseCount = Array.isArray(dayEx) ? dayEx.length : 0;
    }

    const todayPreview = isDayZero
      ? null
      : {
          mesocycleId: approved.id,
          routineDayId: approved.default_day_id || null,
          dayLabel: approved.default_day_index ? `Día ${approved.default_day_index}` : 'Día 1',
          title: approved.default_day_title || approved.title,
          phase: approved.phase || 'adaptation',
          exerciseCount,
        };

    return {
      state,
      appState,
      client: {
        id: profile.id,
        userId: profile.user_id,
        fullName: profile.full_name || auth.email || 'Cliente',
        email: profile.email || auth.email || null,
        paymentStatus: profile.payment_status || 'pending',
      },
      assignedTrainer,
      cycleGoal: profile.primary_goal || (approved ? approved.title : null),
      todayPreview,
      weeklySessionsDone,
      completedWorkouts,
      weeklyHistory,
      weeklySessionsTarget,
      streakDays,
      adherencePct,
    };
  }

  async function listClientEvents({ auth }) {
    const ctx = getTenantDbContext(auth);
    const rows =
      typeof repo.listPublishedEvents === 'function' ? await repo.listPublishedEvents(ctx) : [];
    let rsvpMap = new Map();
    if (typeof repo.listClientEventRsvps === 'function') {
      const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
      if (profile?.id) {
        rsvpMap = await repo.listClientEventRsvps(ctx, profile.id);
      }
    }
    return rows.map((row) => {
      const reserved = Boolean(rsvpMap.get(row.id) ?? row.reserved ?? false);
      return {
        id: row.id,
        tenantId: row.tenant_id,
        branchId: row.branch_id || null,
        branchName: row.branch_name || null,
        location: row.location || row.branch_name || null,
        title: row.title,
        description: row.description,
        eventType: row.event_type,
        startsAt: row.starts_at,
        endsAt: row.ends_at || null,
        bannerStoragePath: row.banner_storage_path || null,
        isPublished: Boolean(row.is_published),
        reserved,
        isReserved: reserved,
        createdAt: row.created_at,
      };
    });
  }

  async function rsvpClientEvent({ auth, eventId, reserved = true }) {
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }
    if (typeof repo.findPublishedEventById === 'function') {
      const ev = await repo.findPublishedEventById(ctx, eventId);
      if (!ev) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Evento no encontrado o no disponible.',
        });
      }
    }
    if (typeof repo.saveClientEventRsvp === 'function') {
      return repo.saveClientEventRsvp(ctx, {
        clientProfileId: profile.id,
        eventId,
        reserved: Boolean(reserved),
      });
    }
    return {
      eventId,
      reserved: Boolean(reserved),
      status: reserved ? 'reserved' : 'cancelled',
      reservedAt: new Date().toISOString(),
    };
  }

  async function getClientTodayWorkout({ auth, daysAbsentOverride, routineDayId }) {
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
        days: [],
        suggestedDayId: null,
        warmup: [],
        exercises: [],
        items: [],
        rampMode: { active: false, aiInvoked: false },
      };
    }

    let rawDays =
      typeof repo.listMesocycleDays === 'function'
        ? await repo.listMesocycleDays(ctx, approved.id)
        : [];
    if (!Array.isArray(rawDays) || rawDays.length === 0) {
      if (approved.default_day_id) {
        rawDays = [
          {
            id: approved.default_day_id,
            day_index: approved.default_day_index || 1,
            week_number: 1,
            title: approved.default_day_title || approved.title,
            warmup_protocol_json: approved.default_day_warmup_protocol_json,
            exercise_count: approved.default_day_exercise_count || 0,
          },
        ];
      } else {
        rawDays = [];
      }
    }

    const suggestedDayId = approved.default_day_id || rawDays[0]?.id || null;
    const selectedDay =
      (routineDayId && rawDays.find((d) => d.id === routineDayId)) ||
      rawDays.find((d) => d.id === suggestedDayId) ||
      rawDays[0] ||
      null;
    const activeDayId = selectedDay?.id || approved.default_day_id || null;

    const rawWarmup = Array.isArray(selectedDay?.warmup_protocol_json)
      ? selectedDay.warmup_protocol_json
      : Array.isArray(approved.default_day_warmup_protocol_json)
        ? approved.default_day_warmup_protocol_json
        : Array.isArray(approved.warmup_protocol_json)
          ? approved.warmup_protocol_json
          : Array.isArray(approved.warmupProtocol)
            ? approved.warmupProtocol
            : Array.isArray(approved.weeks?.[0]?.days?.[0]?.warmup_protocol_json)
              ? approved.weeks[0].days[0].warmup_protocol_json
              : Array.isArray(approved.weeks?.[0]?.days?.[0]?.warmupProtocol)
                ? approved.weeks[0].days[0].warmupProtocol
                : [];
    const warmup = normalizeWarmupProtocol(rawWarmup, { includeExerciseId: false });

    const exercises = await repo.listDayExercises(ctx, activeDayId || approved.id);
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

    const formattedExercises = rampResult.exercises.map(formatTodayExercise);

    let activeSession = null;
    if (typeof repo.findOrCreateActiveWorkoutSession === 'function' && activeDayId) {
      const s = await repo.findOrCreateActiveWorkoutSession(ctx, {
        clientProfileId: profile.id,
        routineDayId: activeDayId,
        branchId: auth.branchId || null,
      });
      if (s) {
        activeSession = {
          id: s.id,
          status: s.status || 'in_progress',
          routineDayId: s.routine_day_id || activeDayId || null,
        };
      }
    }
    if (!activeSession) {
      activeSession = {
        id: activeDayId || approved.id || 'ses-local',
        status: 'in_progress',
        routineDayId: activeDayId || null,
      };
    }

    const days = rawDays.map((d, idx) => {
      const dayNumber = Number(d.day_index || idx + 1);
      return {
        id: d.id,
        dayIndex: dayNumber,
        weekNumber: Number(d.week_number || 1),
        title: d.title || `Día ${dayNumber}`,
        label: `Día ${dayNumber}`,
        exerciseCount: Number(d.exercise_count ?? 0),
        isSuggestedToday: d.id === suggestedDayId,
      };
    });

    return {
      state: 'ACTIVE_PLAN',
      mesocycle: approved,
      routineDayId: activeDayId,
      suggestedDayId,
      days,
      dayTitle: selectedDay?.title || approved.default_day_title || approved.title,
      sessionId: activeSession.id,
      activeSession,
      warmup,
      exercises: formattedExercises,
      items: formattedExercises,
      rampMode: {
        active: rampResult.rampApplied,
        daysAbsent,
        aiInvoked: false,
        requiresTrainerClickForAiReadaptation: rampResult.requiresTrainerClickForAiReadaptation,
      },
    };
  }

  async function requireClientProfileForSession(auth) {
    const ctx = getTenantDbContext(auth);
    const profile = await repo.findClientProfileByUserId(ctx, auth.userId);
    if (!profile) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Perfil de cliente no encontrado.',
      });
    }
    return { ctx, profile };
  }

  async function startClientWorkoutSession({ auth, routineDayId }) {
    const { ctx, profile } = await requireClientProfileForSession(auth);
    const approved = await repo.findApprovedActiveMesocycleForClient(ctx, profile.id);
    if (!approved || profile.onboarding_state === 'day_zero') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.MODO_DIA_CERO_BLOQUEADO,
        mensaje: 'Tu entrenador aún debe aprobar tu rutina antes de iniciar sesión.',
      });
    }

    const targetDayId = routineDayId || approved.default_day_id || null;
    if (typeof repo.findOrCreateActiveWorkoutSession === 'function') {
      const session = await repo.findOrCreateActiveWorkoutSession(ctx, {
        clientProfileId: profile.id,
        routineDayId: targetDayId,
        branchId: auth.branchId || null,
      });
      if (session) {
        return {
          sessionId: session.id,
          id: session.id,
          status: session.status || 'in_progress',
          routineDayId: session.routine_day_id || targetDayId,
        };
      }
    }

    const fallbackId = targetDayId || approved.id || 'ses-local';
    return {
      sessionId: fallbackId,
      id: fallbackId,
      status: 'in_progress',
      routineDayId: targetDayId,
    };
  }

  async function recordClientSessionSets({ auth, sessionId, logs = [] }) {
    const { ctx, profile } = await requireClientProfileForSession(auth);
    const normalizedLogs = Array.isArray(logs) ? logs : [];

    let persistedSessionId = null;
    if (typeof repo.saveWorkoutSessionSets === 'function') {
      const res = await repo.saveWorkoutSessionSets(ctx, {
        clientProfileId: profile.id,
        sessionId,
        branchId: auth.branchId || null,
        logs: normalizedLogs,
      });
      persistedSessionId = res?.resolvedSessionId || null;
    }

    return {
      synced: true,
      sessionId,
      ...(persistedSessionId && persistedSessionId !== sessionId ? { persistedSessionId } : {}),
      savedCount: normalizedLogs.length,
    };
  }

  async function finishClientWorkoutSession({ auth, sessionId, payload = {} }) {
    const { ctx, profile } = await requireClientProfileForSession(auth);

    let persistedSessionId = null;
    if (typeof repo.finishWorkoutSession === 'function') {
      const res = await repo.finishWorkoutSession(ctx, {
        clientProfileId: profile.id,
        sessionId,
        branchId: auth.branchId || null,
        payload,
      });
      persistedSessionId = res?.resolvedSessionId || null;
    }

    return {
      finished: true,
      sessionId,
      ...(persistedSessionId && persistedSessionId !== sessionId ? { persistedSessionId } : {}),
      status: 'completed',
    };
  }

  async function updateClientSessionOrder({ auth, sessionId, orderedItemIds = [] }) {
    const { ctx, profile } = await requireClientProfileForSession(auth);

    if (typeof repo.updateWorkoutSessionOrder === 'function') {
      await repo.updateWorkoutSessionOrder(ctx, {
        clientProfileId: profile.id,
        sessionId,
        branchId: auth.branchId || null,
        orderedItemIds,
      });
    }

    return {
      updated: true,
      sessionId,
      orderedItemIds,
    };
  }

  async function updateClientSessionActiveExercise({ auth, sessionId, routineExerciseId }) {
    const { ctx, profile } = await requireClientProfileForSession(auth);

    if (typeof repo.updateWorkoutSessionActiveExercise === 'function') {
      await repo.updateWorkoutSessionActiveExercise(ctx, {
        clientProfileId: profile.id,
        sessionId,
        branchId: auth.branchId || null,
        routineExerciseId,
      });
    }

    return {
      updated: true,
      sessionId,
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
    if (status === 'success' && auth?.tenantId) {
      const dayKey = getUtcDayKey(auth.tenantId);
      fallbackDailyUsage.set(dayKey, (fallbackDailyUsage.get(dayKey) || 0) + 1);
    }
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
    await assertAiDailyQuota(auth, { feature: 'initial_routine' });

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

    const isProd = Boolean(config?.IS_PRODUCTION || config?.NODE_ENV === 'production');
    const dbCatalog = await repo.listExercises(ctx, { scope: 'all' });
    const dbAnthropometry = await repo.findLatestAnthropometry(ctx, profile.id);
    const dbTestJointFlags =
      typeof repo.findLatestJointFlags === 'function'
        ? await repo.findLatestJointFlags(ctx, profile.id)
        : [];
    const dbMedicalFlags = profile.medical_flags_json;
    const dbJointFlags = mergeUniqueFlags(profile.blocked_patterns_json, dbTestJointFlags);

    const catalog =
      isProd || hasNonEmptyValue(dbCatalog)
        ? dbCatalog
        : Array.isArray(payload.catalog) && payload.catalog.length > 0
          ? payload.catalog
          : dbCatalog;

    const anthropometry =
      isProd || hasNonEmptyValue(dbAnthropometry)
        ? dbAnthropometry
        : payload.anthropometry !== undefined
          ? payload.anthropometry
          : dbAnthropometry;

    const medicalFlags =
      isProd || hasNonEmptyValue(dbMedicalFlags)
        ? dbMedicalFlags
        : payload.medicalFlags ?? dbMedicalFlags;

    const jointFlags =
      isProd || hasNonEmptyValue(dbJointFlags)
        ? dbJointFlags
        : payload.jointFlags ?? dbJointFlags;

    const prefiltered = filterSafeExercises({
      catalog,
      medicalFlags,
      jointFlags,
      anthropometry,
    });

    let clientClinicalContext = null;
    if (typeof repo.getCopilotClientContext === 'function') {
      const loaded = await repo
        .getCopilotClientContext(ctx, { clientProfileId: profile.id, trainerUserId: auth.userId })
        .catch(() => null);
      if (loaded) {
        clientClinicalContext = {
          primaryGoal: loaded.profile?.primary_goal ?? profile.primary_goal ?? null,
          medicalFlags: loaded.profile?.medical_flags_json ?? medicalFlags ?? {},
          blockedPatterns: loaded.profile?.blocked_patterns_json ?? [],
          onboardingState: loaded.profile?.onboarding_state ?? null,
          anthropometry: loaded.anthropometry ?? anthropometry ?? null,
          inbody: loaded.inbody ?? null,
          physicalTests: loaded.physicalTests ?? [],
          trainerObservations: (loaded.trainerNotes || []).map((n) => n.note_text),
        };
      }
    }

    const ragQuery = [
      payload.goalText || profile.primary_goal || '',
      payload.trainerDirective || '',
      JSON.stringify(medicalFlags || {}),
      JSON.stringify(jointFlags || []),
      clientClinicalContext?.inbody?.clinical_conditions_note || '',
    ]
      .filter(Boolean)
      .join(' ');
    const scientificEvidence = await defaultBiomechanicalRagAgent
      .retrieveEvidenceForPrescription({ queryText: ragQuery, topK: 4 })
      .catch(() => []);

    const aiResult = await aiProvider.generateInitialRoutine({
      clientRef: `client_${profile.id.slice(0, 8)}`,
      ...(clientClinicalContext ? { clientClinicalContext } : {}),
      ...(scientificEvidence.length > 0 ? { scientificEvidence } : {}),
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

    const exerciseMuscleById = new Map(
      (Array.isArray(catalog) ? catalog : [])
        .filter((ex) => ex && (ex.id || ex.exercise_id))
        .map((ex) => [ex.id || ex.exercise_id, ex.primary_muscle_group || ex.primaryMuscleGroup || null])
    );

    const aiDaysWithWarmup = (aiResult.mesocycle.days || []).map((day) => {
      const inferredMuscles = Array.from(
        new Set(
          (day.exercises || [])
            .map((ex) => exerciseMuscleById.get(ex.exercise_id || ex.exerciseId))
            .filter(Boolean)
        )
      );
      const targetMuscleGroups =
        Array.isArray(day.targetMuscleGroups) && day.targetMuscleGroups.length > 0
          ? day.targetMuscleGroups
          : Array.isArray(day.target_muscle_groups) && day.target_muscle_groups.length > 0
            ? day.target_muscle_groups
            : inferredMuscles;

      const warmupProtocol = resolveDayWarmupForPersistence(
        { ...day, targetMuscleGroups },
        exerciseMuscleById
      );

      return {
        ...day,
        targetMuscleGroups,
        warmupProtocol,
        warmup_protocol_json: warmupProtocol,
      };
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
          days: aiDaysWithWarmup,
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
    await assertAiDailyQuota(auth, { feature: 'copilot_chat' });

    let clientClinicalContext;
    if (payload.clientProfileId) {
      if (typeof repo.getCopilotClientContext !== 'function') {
        throw new ErrorAplicacion({
          statusCode: 501,
          codigo: ERROR_CODES.VALIDACION_FALLIDA,
          mensaje: 'El contexto clínico del Copiloto IA no está disponible.',
        });
      }
      const loaded = await repo.getCopilotClientContext(getTenantDbContext(auth), {
        clientProfileId: payload.clientProfileId,
        trainerUserId: auth.userId,
      });
      if (!loaded) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'Cliente no encontrado o no asignado a este entrenador.',
        });
      }
      clientClinicalContext = {
        primaryGoal: loaded.profile?.primary_goal ?? null,
        medicalFlags: loaded.profile?.medical_flags_json ?? {},
        blockedPatterns: loaded.profile?.blocked_patterns_json ?? [],
        onboardingState: loaded.profile?.onboarding_state ?? null,
        anthropometry: loaded.anthropometry,
        inbody: loaded.inbody,
        physicalTests: loaded.physicalTests,
        trainerNotes: (loaded.trainerNotes || []).map((n) => ({
          id: n.id,
          noteText: n.note_text,
          createdAt: n.created_at,
        })),
      };
    }

    const clientRoster =
      typeof repo.listCopilotRoster === 'function'
        ? await repo.listCopilotRoster(getTenantDbContext(auth), { trainerUserId: auth.userId })
        : [];

    const ragQueryCopilot = [
      payload.message || '',
      clientClinicalContext?.primaryGoal || '',
      JSON.stringify(clientClinicalContext?.medicalFlags || {}),
      clientClinicalContext?.inbody?.clinical_conditions_note || '',
    ]
      .filter(Boolean)
      .join(' ');
    const scientificEvidence = await defaultBiomechanicalRagAgent
      .retrieveEvidenceForPrescription({ queryText: ragQueryCopilot, topK: 3 })
      .catch(() => []);

    const aiResult = await aiProvider.copilotChatOnDemand({
      message: payload.message,
      mode: payload.mode || 'quick_feedback',
      previousExercises: payload.previousExercises || [],
      activeClientProfileId: payload.clientProfileId || null,
      clientRoster,
      ...(clientClinicalContext ? { clientClinicalContext } : {}),
      ...(scientificEvidence.length > 0 ? { scientificEvidence } : {}),
      ...(payload.trainerPrivateNotes !== undefined
        ? { trainerPrivateNotes: payload.trainerPrivateNotes }
        : {}),
    });

    const lockCheck = validateLockedExercisesPreserved({
      previousExercises: payload.previousExercises || [],
      proposedExercises: aiResult.proposedExercises || [],
    });

    await recordTelemetry(auth, 'copilot_chat', aiResult.telemetry);

    const appliedActions = await applyActions({ auth, actions: aiResult.actions });
    const failed = appliedActions.filter((a) => !a.ok);
    const reply = failed.length
      ? `${aiResult.reply}\nNo pude aplicar: ${failed.map((a) => `${a.type} (${a.error})`).join('; ')}.`
      : aiResult.reply;

    return {
      ...aiResult,
      reply,
      appliedActions,
      locksVerified: lockCheck.valid,
    };
  }

  // 3. POST /api/v1/ai/routines/readapt (Sonnet + Diff, exige triggeredByTrainerClick === true)
  async function readaptAiRoutine({ auth, payload }) {
    await assertAiDailyQuota(auth, { feature: 'absence_readaptation' });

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
    await assertAiDailyQuota(auth, { feature: 'excel_import' });

    const ctx = getTenantDbContext(auth);
    const isProd = Boolean(config?.IS_PRODUCTION || config?.NODE_ENV === 'production');
    const dbCatalog = await repo.listExercises(ctx, { scope: 'all' });
    const catalog =
      isProd || hasNonEmptyValue(dbCatalog)
        ? dbCatalog
        : Array.isArray(payload.catalog) && payload.catalog.length > 0
          ? payload.catalog
          : dbCatalog;

    const aiResult = await aiProvider.matchExcelRoutine({
      rows: payload.rows || [],
      catalog,
    });

    await recordTelemetry(auth, 'excel_import', aiResult.telemetry);
    return aiResult;
  }

  // 5. POST /api/v1/ai/inbody/extract (Haiku, requiresHumanConfirmation: true)
  async function extractInBodyAi({ auth, payload }) {
    await assertAiDailyQuota(auth, { feature: 'inbody_ocr' });

    const aiResult = await aiProvider.extractInBodyOptional({
      rawText: payload.rawText || '',
      imageBase64: payload.imageBase64 || null,
      imageMediaType: payload.imageMediaType || null,
    });

    await recordTelemetry(auth, 'inbody_ocr', aiResult.telemetry);
    return aiResult;
  }

  // 6. POST /api/v1/ai/brand/extract-pdf (Sonnet, solo PLATFORM_SUPER_ADMIN)
  async function extractBrandPdfAi({ auth, payload }) {
    await assertAiDailyQuota(auth, { feature: 'brand_pdf_study' });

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
    getTrainerMesocycleById,
    createTrainerMesocycle,
    addWeekDay,
    updateMesocycleDay,
    discardMesocycle,
    createPrivateExercise,
    createAnimationRequest,
    approveMesocycle,
    getClientMesocycleById,
    getClientHome,
    listClientEvents,
    rsvpClientEvent,
    getClientTodayWorkout,
    startClientWorkoutSession,
    recordClientSessionSets,
    finishClientWorkoutSession,
    updateClientSessionOrder,
    updateClientSessionActiveExercise,
    rejectClientBaseRoutineEdit,
    syncOfflineSession,
    generateAiRoutine,
    copilotChat,
    readaptAiRoutine,
    importExcelRoutine,
    extractInBodyAi,
    extractBrandPdfAi,
    assertAiDailyQuota,
  };
}

const defaultRoutineService = createRoutineService();

module.exports = {
  resolvePublicGifUrl,
  createPgRoutineRepository,
  createRoutineService,
  defaultRoutineService,
};

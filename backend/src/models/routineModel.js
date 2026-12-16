const { env } = require('../config/env');
const { withTenantTransaction } = require('../db/pool');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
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
      return withTenantTransaction({ ...ctx, role: 'company_admin' }, async (client) => {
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

    async getTenantAiQuotaSummary(ctx) {
      if (!ctx.tenantId) return null;
      return withTenantTransaction({ ...ctx, role: 'company_admin' }, async (client) => {
        const { rows: tRows } = await client.query(
          `SELECT brand_tokens_json
             FROM public.tenants
            WHERE id = $1 AND deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId]
        );
        const tokens = tRows[0]?.brand_tokens_json || {};
        const aiDailyLimit =
          tokens.aiDailyLimit !== undefined && Number(tokens.aiDailyLimit) > 0
            ? Number(tokens.aiDailyLimit)
            : null;
        const monthlyTokenLimit = Math.max(
          1000,
          Number(tokens.aiMonthlyTokenLimit ?? 500000) || 500000
        );
        const branchLimits =
          tokens.aiBranchTokenLimits && typeof tokens.aiBranchTokenLimits === 'object'
            ? tokens.aiBranchTokenLimits
            : {};

        const { rows: uRows } = await client.query(
          `SELECT COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS monthly_tokens
             FROM public.ai_usage_logs
            WHERE tenant_id = $1
              AND created_at >= date_trunc('month', now() AT TIME ZONE 'UTC')`,
          [ctx.tenantId]
        );
        const usedMonthlyTokens = Number(uRows[0]?.monthly_tokens ?? 0);

        let branchTokenLimit = null;
        let usedBranchMonthlyTokens = 0;
        if (ctx.branchId && branchLimits[ctx.branchId] !== undefined) {
          branchTokenLimit = Math.max(1000, Number(branchLimits[ctx.branchId]) || monthlyTokenLimit);
          const { rows: bRows } = await client.query(
            `SELECT COALESCE(SUM(l.input_tokens + l.output_tokens), 0)::bigint AS branch_tokens
               FROM public.ai_usage_logs l
               LEFT JOIN public.tenant_memberships tm
                 ON tm.tenant_id = l.tenant_id AND tm.user_id = l.user_id
              WHERE l.tenant_id = $1
                AND l.created_at >= date_trunc('month', now() AT TIME ZONE 'UTC')
                AND COALESCE(tm.active_branch_id, tm.default_branch_id) = $2`,
            [ctx.tenantId, ctx.branchId]
          );
          usedBranchMonthlyTokens = Number(bRows[0]?.branch_tokens ?? 0);
        }

        return {
          aiDailyLimit,
          monthlyTokenLimit,
          usedMonthlyTokens,
          branchTokenLimit,
          usedBranchMonthlyTokens,
        };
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

    // Cartelera completa del entrenador: resumen compacto y anonimizado por cliente asignado (sin PII).
    async listCopilotRoster(ctx, { trainerUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS "clientProfileId",
                  ('cliente_' || ROW_NUMBER() OVER (ORDER BY cp.created_at ASC, cp.id ASC)) AS "clientAlias",
                  cp.primary_goal AS "primaryGoal",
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
            WHERE cp.tenant_id = $1 AND cp.assigned_trainer_id = $2 AND cp.deleted_at IS NULL
            ORDER BY cp.created_at ASC, cp.id ASC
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

module.exports = {
  isUuid,
  resolvePublicGifUrl,
  SENSATION_LEVEL_MAP,
  CARDIO_TOLERANCE_MAP,
  WARMUP_PRESETS,
  normalizeWarmupItem,
  normalizeWarmupProtocol,
  inferDayMuscles,
  suggestWarmupProtocolForDay,
  resolveDayWarmupForPersistence,
  createPgRoutineRepository,
};

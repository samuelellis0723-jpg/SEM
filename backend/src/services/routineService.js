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

function anonymizeCopilotRoster(rawRoster = [], activeClientProfileId = null) {
  if (!Array.isArray(rawRoster)) return [];
  const activeId = activeClientProfileId ? String(activeClientProfileId) : null;
  return rawRoster
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, idx) => {
      const clientProfileId = entry.clientProfileId || entry.client_profile_id || entry.id || null;
      const clientAlias =
        typeof entry.clientAlias === 'string' && /^cliente_\d+$/i.test(entry.clientAlias.trim())
          ? entry.clientAlias.trim()
          : `cliente_${idx + 1}`;
      return {
        clientAlias,
        clientProfileId,
        isActiveClient: Boolean(activeId && clientProfileId && String(clientProfileId) === activeId),
        primaryGoal: entry.primaryGoal ?? entry.primary_goal ?? null,
        medicalFlags: entry.medicalFlags ?? entry.medical_flags_json ?? {},
        blockedPatterns: entry.blockedPatterns ?? entry.blocked_patterns_json ?? [],
        lastAttendanceAt: entry.lastAttendanceAt ?? entry.last_attendance_at ?? null,
        ultimoInbody: entry.ultimoInbody ?? null,
        pruebasCompletadas: entry.pruebasCompletadas ?? 0,
        notasRecientes: entry.notasRecientes ?? null,
      };
    });
}

const {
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
} = require('../models/routineModel');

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

  async function resolveTenantDailyLimit(ctx, dailyLimitOverride, quotaSummary = null) {
    if (quotaSummary && typeof quotaSummary.aiDailyLimit === 'number' && quotaSummary.aiDailyLimit > 0) {
      return quotaSummary.aiDailyLimit;
    }
    if (typeof repo.findTenantAiDailyLimit === 'function') {
      const dbLimit = await repo.findTenantAiDailyLimit(ctx);
      if (typeof dbLimit === 'number' && dbLimit > 0) {
        return dbLimit;
      }
    }
    if (typeof dailyLimitOverride === 'number' && dailyLimitOverride > 0) {
      return dailyLimitOverride;
    }
    return Number(config?.AI_DAILY_TENANT_LIMIT ?? env.AI_DAILY_TENANT_LIMIT ?? 50);
  }

  async function assertAiDailyQuota(auth, { dailyLimitOverride, feature } = {}) {
    if (!auth?.tenantId) {
      return;
    }
    const ctx = getTenantDbContext(auth);
    const quotaSummary =
      typeof repo.getTenantAiQuotaSummary === 'function'
        ? await repo.getTenantAiQuotaSummary(ctx)
        : null;

    if (quotaSummary) {
      if (
        typeof quotaSummary.branchTokenLimit === 'number' &&
        quotaSummary.usedBranchMonthlyTokens >= quotaSummary.branchTokenLimit
      ) {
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
          mensaje: `Consumo máximo de tokens de IA alcanzado en esta sede (${quotaSummary.usedBranchMonthlyTokens.toLocaleString()}/${quotaSummary.branchTokenLimit.toLocaleString()} tokens).`,
        });
      }

      if (
        typeof quotaSummary.monthlyTokenLimit === 'number' &&
        quotaSummary.usedMonthlyTokens >= quotaSummary.monthlyTokenLimit
      ) {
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
          mensaje: `Consumo máximo de tokens de IA alcanzado (${quotaSummary.usedMonthlyTokens.toLocaleString()}/${quotaSummary.monthlyTokenLimit.toLocaleString()} tokens este mes).`,
        });
      }
    }

    const limit = await resolveTenantDailyLimit(ctx, dailyLimitOverride, quotaSummary);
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

    const rawRoster =
      typeof repo.listCopilotRoster === 'function'
        ? await repo.listCopilotRoster(getTenantDbContext(auth), { trainerUserId: auth.userId })
        : [];
    const clientRoster = anonymizeCopilotRoster(rawRoster, payload.clientProfileId || null);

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
  anonymizeCopilotRoster,
  resolvePublicGifUrl,
  createPgRoutineRepository,
  createRoutineService,
  defaultRoutineService,
};

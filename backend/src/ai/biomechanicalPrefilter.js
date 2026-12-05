const { ERROR_CODES, ErrorAplicacion } = require('../utils/errors');

const CORE_ANTHROPOMETRY_RULES = [
  {
    field: 'lever_lower_vs_upper',
    aliases: ['femur_ratio', 'femurRatio'],
    alwaysCheckWhenMissing: true,
    pattern:
      /\b(femur|femures|femoral|muslo largo|muslos largos|piernas? largas?|piernas? cortas?|proporcion femoral|long femur|short femur|femur ratio|lower vs upper|lower-to-upper|long legs?|short legs?|leg-to-torso)\b/,
  },
  {
    field: 'lever_arms_vs_torso',
    aliases: ['arm_length_cm', 'armsRatio'],
    alwaysCheckWhenMissing: true,
    pattern:
      /\b(brazos? largos?|brazos? cortos?|longitud de brazos?|envergadura|humero|antebrazos?|palanca de brazos?|arm length|long arms?|short arms?|arm span|wingspan|humerus|forearms?|arms vs torso|arm-to-torso)\b/,
  },
  {
    field: 'lever_neck_profile',
    aliases: ['neck_ratio', 'neckRatio'],
    alwaysCheckWhenMissing: true,
    pattern:
      /\b(cuello|cervical|perfil cervical|longitud de cuello|neck|neck profile|neck ratio|short neck|long neck)\b/,
  },
  {
    field: 'height_cm',
    aliases: ['heightCm'],
    alwaysCheckWhenMissing: false,
    pattern: /\b(estatura|altura corporal|height|stature)\b/,
  },
  {
    field: 'body_fat_pct',
    aliases: ['bodyFatPct'],
    alwaysCheckWhenMissing: false,
    pattern: /\b(grasa corporal|porcentaje de grasa|body fat)\b/,
  },
  {
    field: 'skeletal_muscle_lb',
    aliases: ['muscle_mass_kg', 'muscleMassLb'],
    alwaysCheckWhenMissing: false,
    pattern: /\b(masa muscular|musculo esqueletico|muscle mass|skeletal muscle)\b/,
  },
  {
    field: 'inbody_score',
    aliases: ['inbodyScore'],
    alwaysCheckWhenMissing: false,
    pattern: /\b(inbody|bioimpedancia|bioimpedance)\b/,
  },
  {
    field: 'medical_clearance',
    aliases: ['medicalClearance'],
    alwaysCheckWhenMissing: false,
    pattern: /\b(alta medica|medical clearance)\b/,
  },
];

const MEASUREMENT_CM_RULES = {
  femur_cm: {
    coveredByLever: 'lever_lower_vs_upper',
    pattern: /\b(femur|femures|femoral)\b/,
    numericPattern: /(\b(femur|femoral)\b[^.]{0,24}\d+(?:[.,]\d+)?\s*cm|\d+(?:[.,]\d+)?\s*cm[^.]{0,24}\b(femur|femoral)\b)/,
  },
  tibia_cm: {
    pattern: /\b(tibia|tibial|shin)\b/,
  },
  torso_cm: {
    pattern: /\b(longitud de torso|longitud del tronco|torso length|trunk length|torso corto|torso largo)\b/,
  },
  humerus_cm: {
    coveredByLever: 'lever_arms_vs_torso',
    pattern: /\b(humero|humerus)\b/,
    numericPattern: /(\b(humero|humerus)\b[^.]{0,24}\d+(?:[.,]\d+)?\s*cm|\d+(?:[.,]\d+)?\s*cm[^.]{0,24}\b(humero|humerus)\b)/,
  },
  forearm_cm: {
    coveredByLever: 'lever_arms_vs_torso',
    pattern: /\b(antebrazo|antebrazos|forearm|forearms)\b/,
    numericPattern: /(\b(antebrazo|forearm)\b[^.]{0,24}\d+(?:[.,]\d+)?\s*cm|\d+(?:[.,]\d+)?\s*cm[^.]{0,24}\b(antebrazo|forearm)\b)/,
  },
  arm_span_cm: {
    coveredByLever: 'lever_arms_vs_torso',
    pattern: /\b(envergadura|arm span|wingspan)\b/,
    numericPattern: /(\b(envergadura|arm span|wingspan)\b[^.]{0,24}\d+(?:[.,]\d+)?\s*cm|\d+(?:[.,]\d+)?\s*cm[^.]{0,24}\b(envergadura|arm span|wingspan)\b)/,
  },
  neck_cm: {
    coveredByLever: 'lever_neck_profile',
    pattern: /\b(cuello|neck)\b/,
    numericPattern: /(\b(cuello|neck)\b[^.]{0,24}\d+(?:[.,]\d+)?\s*cm|\d+(?:[.,]\d+)?\s*cm[^.]{0,24}\b(cuello|neck)\b)/,
  },
  shoulder_width_cm: {
    pattern: /\b(ancho de hombros|biacromial|shoulder width)\b/,
  },
  chest_cm: {
    pattern: /\b(perimetro de pecho|circunferencia toracica|chest circumference)\b/,
  },
  waist_cm: {
    pattern: /\b(cintura|waist)\b/,
  },
  hip_cm: {
    pattern: /\b(perimetro de cadera|circunferencia de cadera|hip circumference)\b/,
  },
  thigh_cm: {
    pattern: /\b(perimetro de muslo|circunferencia de muslo|thigh circumference)\b/,
  },
  calf_cm: {
    pattern: /\b(pantorrilla|pantorrillas|gemelo|calf|calves)\b/,
  },
  biceps_cm: {
    pattern: /\b(perimetro de biceps|biceps circumference)\b/,
  },
  wrist_cm: {
    pattern: /\b(perimetro de muneca|wrist circumference|muneca de \d)\b/,
  },
  ankle_cm: {
    pattern: /\b(perimetro de tobillo|ankle circumference|tobillo de \d)\b/,
  },
};

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isNullishOrEmpty(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function extractActiveFlags(flagsInput) {
  if (!flagsInput) {
    return [];
  }

  const active = new Set();

  if (Array.isArray(flagsInput)) {
    for (const item of flagsInput) {
      if (typeof item === 'string' && item.trim()) {
        active.add(normalizeText(item));
      } else if (item && typeof item === 'object' && item.active !== false) {
        const rawCode = item.code || item.flag;
        if (typeof rawCode === 'string' && rawCode.trim()) {
          active.add(normalizeText(rawCode));
        }
      }
    }
    return Array.from(active);
  }

  if (typeof flagsInput === 'object') {
    for (const [key, val] of Object.entries(flagsInput)) {
      const isEnabled =
        val === true ||
        (typeof val === 'string' && val.trim() !== '') ||
        (typeof val === 'number' && val !== 0);
      if (isEnabled) {
        active.add(normalizeText(key));
      }
    }
  }

  return Array.from(active);
}

function getCatalogExerciseId(exercise) {
  return exercise.id || exercise.exercise_id || exercise.exerciseId;
}

function getRowExerciseId(row) {
  return row.exercise_id || row.exerciseId || row.id;
}

function getMeasuredAnthropometryFields(anthropometry) {
  if (!anthropometry || typeof anthropometry !== 'object') {
    return [];
  }

  const measured = [];
  for (const [key, value] of Object.entries(anthropometry)) {
    if (key === 'measurements_cm' && value && typeof value === 'object') {
      for (const [mKey, mVal] of Object.entries(value)) {
        if (!isNullishOrEmpty(mVal)) {
          measured.push(`measurements_cm.${mKey}`);
        }
      }
    } else if (!isNullishOrEmpty(value)) {
      measured.push(key);
    }
  }
  return measured;
}

function filterSafeExercises({ catalog = [], medicalFlags, jointFlags, anthropometry } = {}) {
  const safeCatalog = Array.isArray(catalog) ? catalog : [];
  const activeFlagsSet = new Set([
    ...extractActiveFlags(medicalFlags),
    ...extractActiveFlags(jointFlags),
  ]);

  const rawAllowed = [];
  const blockedExercises = [];

  for (const exercise of safeCatalog) {
    const exerciseId = getCatalogExerciseId(exercise);

    if (exercise.is_active === false) {
      blockedExercises.push({
        exercise,
        exercise_id: exerciseId,
        matchedFlags: [],
        reason: 'Ejercicio inactivo en el catálogo oficial.',
      });
      continue;
    }

    const contraindications = Array.isArray(exercise.contraindications_json)
      ? exercise.contraindications_json
      : Array.isArray(exercise.contraindications)
        ? exercise.contraindications
        : [];

    const matchedFlags = contraindications
      .map((flag) => normalizeText(flag))
      .filter((flag) => flag && activeFlagsSet.has(flag));

    if (matchedFlags.length > 0) {
      blockedExercises.push({
        exercise,
        exercise_id: exerciseId,
        matchedFlags,
        reason: `Contraindicado por banderas médicas/articulares activas: ${matchedFlags.join(', ')}`,
      });
    } else {
      rawAllowed.push({ ...exercise });
    }
  }

  // BIO-03: garantizar que ninguna alternativa por defecto apunte a un ejercicio bloqueado
  const allowedIds = new Set(rawAllowed.map((ex) => getCatalogExerciseId(ex)));
  const allowedExercises = rawAllowed.map((ex) => {
    const altId = ex.default_alternative_exercise_id;
    if (!altId || allowedIds.has(altId)) {
      return ex;
    }

    const selfId = getCatalogExerciseId(ex);
    const samePatternFallback = rawAllowed.find(
      (candidate) =>
        getCatalogExerciseId(candidate) !== selfId &&
        ex.movement_pattern &&
        candidate.movement_pattern === ex.movement_pattern
    );

    return {
      ...ex,
      default_alternative_exercise_id: samePatternFallback
        ? getCatalogExerciseId(samePatternFallback)
        : null,
    };
  });

  return {
    allowedExercises,
    blockedExercises,
    activeFlags: Array.from(activeFlagsSet),
    measuredFields: getMeasuredAnthropometryFields(anthropometry),
  };
}

function resolveCoreFieldValue(anthropometry, rule) {
  if (!anthropometry || typeof anthropometry !== 'object') {
    return { present: false, value: null };
  }

  const candidateKeys = [rule.field, ...(rule.aliases || [])];
  let keyFound = false;

  for (const key of candidateKeys) {
    if (Object.prototype.hasOwnProperty.call(anthropometry, key)) {
      keyFound = true;
      if (!isNullishOrEmpty(anthropometry[key])) {
        return { present: true, value: anthropometry[key] };
      }
    }
  }

  return { present: keyFound, value: null };
}

function extractCapsuleEntries(whyCapsule) {
  if (typeof whyCapsule === 'string') {
    return [{ language: 'default', text: whyCapsule }];
  }

  if (whyCapsule && typeof whyCapsule === 'object') {
    const entries = [];
    const esText = whyCapsule.es ?? whyCapsule.why_capsule_es;
    const enText = whyCapsule.en ?? whyCapsule.why_capsule_en;
    if (typeof esText === 'string' && esText.trim()) {
      entries.push({ language: 'es', text: esText });
    }
    if (typeof enText === 'string' && enText.trim()) {
      entries.push({ language: 'en', text: enText });
    }
    return entries;
  }

  return [];
}

function validateNoNullHallucination({ whyCapsule, anthropometry } = {}) {
  const entries = extractCapsuleEntries(whyCapsule);
  if (entries.length === 0) {
    return { valid: true, violations: [] };
  }

  const violations = [];
  const measuredLeverMap = new Map();

  for (const rule of CORE_ANTHROPOMETRY_RULES) {
    const resolved = resolveCoreFieldValue(anthropometry, rule);
    const isMeasured = !isNullishOrEmpty(resolved.value);
    measuredLeverMap.set(rule.field, isMeasured);

    const shouldEnforceNull = !isMeasured && (rule.alwaysCheckWhenMissing || resolved.present);
    if (!shouldEnforceNull) {
      continue;
    }

    for (const entry of entries) {
      const normalized = normalizeText(entry.text);
      const match = normalized.match(rule.pattern);
      if (match) {
        violations.push({
          field: rule.field,
          language: entry.language,
          matchedTerm: match[0],
          reason: `La cápsula cita "${match[0]}" pero el campo antropométrico "${rule.field}" es null/no registrado.`,
        });
      }
    }
  }

  const measurements =
    anthropometry && typeof anthropometry === 'object' && anthropometry.measurements_cm
      ? anthropometry.measurements_cm
      : null;

  if (measurements && typeof measurements === 'object') {
    for (const [mKey, mVal] of Object.entries(measurements)) {
      if (!isNullishOrEmpty(mVal)) {
        continue;
      }

      const knownRule = MEASUREMENT_CM_RULES[mKey];
      const coveredByMeasuredLever =
        knownRule && knownRule.coveredByLever && measuredLeverMap.get(knownRule.coveredByLever);

      let regexToUse;
      if (knownRule) {
        regexToUse = coveredByMeasuredLever ? knownRule.numericPattern : knownRule.pattern;
      } else {
        const stem = normalizeText(mKey.replace(/_cm$/i, '').replace(/_/g, ' '));
        if (!stem) {
          continue;
        }
        regexToUse = new RegExp(`\\b${escapeRegExp(stem)}\\b`);
      }

      for (const entry of entries) {
        const normalized = normalizeText(entry.text);
        const match = normalized.match(regexToUse);
        if (match) {
          violations.push({
            field: `measurements_cm.${mKey}`,
            language: entry.language,
            matchedTerm: match[0],
            reason: `La cápsula cita "${match[0]}" pero "measurements_cm.${mKey}" es null/no medido.`,
          });
        }
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

function isRowLocked(row) {
  return Boolean(
    row &&
      (row.is_locked_by_trainer === true || row.isLocked === true || row.locked === true)
  );
}

function normalizeRowMetrics(row) {
  const rawWeight = row.target_weight_kg ?? row.targetWeightKg ?? row.weight_kg ?? row.weightKg;
  const normalizedWeight = isNullishOrEmpty(rawWeight) ? null : Number(rawWeight);

  const rawSets = row.sets_count ?? row.sets;
  const normalizedSets = isNullishOrEmpty(rawSets) ? null : Number(rawSets);

  const rawReps = row.target_reps ?? row.targetReps ?? row.reps;
  const normalizedReps = isNullishOrEmpty(rawReps) ? null : String(rawReps).trim();

  return {
    rowId: row.id ?? null,
    exercise_id: getRowExerciseId(row),
    sets_count: normalizedSets,
    target_reps: normalizedReps,
    target_weight_kg: normalizedWeight,
  };
}

function validateLockedExercisesPreserved({
  previousExercises = [],
  proposedExercises = [],
} = {}) {
  const prevList = Array.isArray(previousExercises) ? previousExercises : [];
  const propList = Array.isArray(proposedExercises) ? proposedExercises : [];
  const violations = [];
  const matchedIndices = new Set();

  for (const prevRow of prevList) {
    if (!isRowLocked(prevRow)) {
      continue;
    }

    const expected = normalizeRowMetrics(prevRow);
    let candidateIndex = -1;

    if (expected.rowId !== null) {
      candidateIndex = propList.findIndex(
        (row, idx) => !matchedIndices.has(idx) && row && row.id === expected.rowId
      );
    }

    if (candidateIndex === -1 && expected.rowId === null) {
      candidateIndex = propList.findIndex(
        (row, idx) =>
          !matchedIndices.has(idx) && row && getRowExerciseId(row) === expected.exercise_id
      );
    }

    if (candidateIndex === -1) {
      violations.push({
        type: 'LOCKED_EXERCISE_REMOVED',
        rowId: expected.rowId,
        exercise_id: expected.exercise_id,
        reason: `El ejercicio con candado 🔒 (${expected.exercise_id}) fue eliminado.`,
      });
      continue;
    }

    matchedIndices.add(candidateIndex);
    const actual = normalizeRowMetrics(propList[candidateIndex]);

    if (actual.exercise_id !== expected.exercise_id) {
      violations.push({
        type: 'LOCKED_EXERCISE_REPLACED',
        rowId: expected.rowId,
        field: 'exercise_id',
        expected: expected.exercise_id,
        actual: actual.exercise_id,
        reason: `El ejercicio con candado 🔒 fue sustituido (${expected.exercise_id} → ${actual.exercise_id}).`,
      });
      continue;
    }

    for (const field of ['sets_count', 'target_reps', 'target_weight_kg']) {
      if (actual[field] !== expected[field]) {
        violations.push({
          type: 'LOCKED_EXERCISE_MODIFIED',
          rowId: expected.rowId,
          exercise_id: expected.exercise_id,
          field,
          expected: expected[field],
          actual: actual[field],
          reason: `El ejercicio con candado 🔒 (${expected.exercise_id}) modificó ${field} (${expected[field]} → ${actual[field]}).`,
        });
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

function roundToStep(value, step) {
  return Math.max(0, Math.round(value / step) * step);
}

function applyDeterministicRampMode({ exercises = [], daysAbsent, rampConfig = {} } = {}) {
  if (typeof daysAbsent !== 'number' || !Number.isFinite(daysAbsent) || daysAbsent < 0) {
    throw new ErrorAplicacion({
      statusCode: 422,
      codigo: ERROR_CODES.VALIDACION_FALLIDA,
      mensaje: 'daysAbsent debe ser un número finito mayor o igual a 0.',
    });
  }

  const list = Array.isArray(exercises) ? exercises : [];

  if (daysAbsent >= 21) {
    return {
      rampApplied: false,
      requiresTrainerClickForAiReadaptation: true,
      daysAbsent,
      aiInvoked: false,
      alertLevel: 'level_2_trainer_inbox',
      reason:
        'Ausencia >= 21 días detectada en código ($0). Se genera alerta silenciosa Nivel 2; la IA solo corre tras clic explícito del entrenador.',
      exercises: list.map((ex) => ({ ...ex })),
    };
  }

  const minDays = rampConfig.minDays ?? 1;
  if (daysAbsent < minDays) {
    return {
      rampApplied: false,
      requiresTrainerClickForAiReadaptation: false,
      daysAbsent,
      aiInvoked: false,
      exercises: list.map((ex) => ({ ...ex })),
    };
  }

  const weightReductionPct = rampConfig.weightReductionPct ?? 15;
  const setsReduction = rampConfig.setsReduction ?? 1;
  const roundingStepKg = rampConfig.roundingStepKg ?? 0.5;
  const mode = rampConfig.mode || 'auto';

  const adjustedExercises = list.map((ex) => {
    const copy = { ...ex };
    const weightKey =
      Object.prototype.hasOwnProperty.call(copy, 'targetWeightKg') &&
      !Object.prototype.hasOwnProperty.call(copy, 'target_weight_kg')
        ? 'targetWeightKg'
        : 'target_weight_kg';
    const setsKey =
      Object.prototype.hasOwnProperty.call(copy, 'sets') &&
      !Object.prototype.hasOwnProperty.call(copy, 'sets_count')
        ? 'sets'
        : 'sets_count';

    const currentWeight = copy[weightKey];
    const hasPositiveWeight = typeof currentWeight === 'number' && currentWeight > 0;
    const currentSets = typeof copy[setsKey] === 'number' ? copy[setsKey] : 1;

    let newWeight = currentWeight;
    let newSets = currentSets;

    if (mode === 'sets') {
      newSets = Math.max(1, currentSets - setsReduction);
    } else if (mode === 'both') {
      if (hasPositiveWeight) {
        newWeight = roundToStep(currentWeight * (1 - weightReductionPct / 100), roundingStepKg);
      }
      newSets = Math.max(1, currentSets - setsReduction);
    } else if (hasPositiveWeight) {
      newWeight = roundToStep(currentWeight * (1 - weightReductionPct / 100), roundingStepKg);
    } else {
      newSets = Math.max(1, currentSets - setsReduction);
    }

    copy[weightKey] = newWeight;
    copy[setsKey] = newSets;
    copy.ramp_adjustment = {
      applied: true,
      mode,
      previousWeightKg: currentWeight ?? null,
      previousSetsCount: currentSets,
      weightReductionPct: hasPositiveWeight && mode !== 'sets' ? weightReductionPct : 0,
      setsDelta: newSets - currentSets,
    };

    return copy;
  });

  return {
    rampApplied: true,
    requiresTrainerClickForAiReadaptation: false,
    daysAbsent,
    aiInvoked: false,
    appliedConfig: {
      mode,
      weightReductionPct,
      setsReduction,
      roundingStepKg,
    },
    exercises: adjustedExercises,
  };
}

module.exports = {
  filterSafeExercises,
  validateNoNullHallucination,
  validateLockedExercisesPreserved,
  applyDeterministicRampMode,
};

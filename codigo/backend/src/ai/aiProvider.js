const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../config/env');
const { ERROR_CODES, ErrorAplicacion } = require('../utils/errors');
const {
  validateNoNullHallucination,
  validateLockedExercisesPreserved,
} = require('./biomechanicalPrefilter');

const AI_ERROR_CODES = Object.freeze({
  AI_PRIVACY_VIOLATION: 'AI_PRIVACY_VIOLATION',
  AI_HALLUCINATION_BLOCKED: 'AI_HALLUCINATION_BLOCKED',
  AI_UNSAFE_EXERCISE_BLOCKED: 'AI_UNSAFE_EXERCISE_BLOCKED',
  AI_TRIGGER_REQUIRES_TRAINER_CLICK: 'AI_TRIGGER_REQUIRES_TRAINER_CLICK',
});

const FORBIDDEN_PRIVACY_KEYS_NORMALIZED = new Set([
  'trainerprivatenotes',
  'privatenotes',
  'clientprivatenotes',
  'notasprivadas',
  'notasdelcliente',
  'progressphotos',
  'beforeafterphotos',
  'fotosprogreso',
  'fotosantesdespues',
  'membershipspayments',
  'paymentreceipt',
  'payments',
  'pagos',
  'sinpe',
  'sinpereceipt',
  'receiptstoragepath',
]);

const STRIPPED_PII_KEYS_NORMALIZED = new Set([
  'fullname',
  'nationalid',
  'cedula',
  'email',
  'phone',
  'phonewhatsapp',
  'address',
  'direccion',
]);

const MAX_HAIKU_TIMEOUT_MS = 15_000;
const MAX_SONNET_TIMEOUT_MS = 35_000;

function normalizeKeyName(key) {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeMatchText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^[=+\-@\t\r]+/, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCatalogExerciseId(ex) {
  return ex.id || ex.exercise_id || ex.exerciseId;
}

function getRowExerciseId(row) {
  return row.exercise_id || row.exerciseId || row.id;
}

function sanitizePromptContext(input, options = {}) {
  if (input === null || input === undefined || typeof input !== 'object') {
    return input;
  }

  const strict = Boolean(
    options.strict ||
      options.rejectOnForbidden ||
      (input && input.forceIncludeForbidden === true)
  );

  const forbiddenPaths = [];
  const seen = new WeakSet();

  function walk(node, path) {
    if (node === null || node === undefined || typeof node !== 'object') {
      return node;
    }

    if (seen.has(node)) {
      return undefined;
    }
    seen.add(node);

    if (Array.isArray(node)) {
      return node.map((item, idx) => walk(item, `${path}[${idx}]`));
    }

    const cleanObj = {};
    for (const [key, value] of Object.entries(node)) {
      const normalizedKey = normalizeKeyName(key);
      const currentPath = path ? `${path}.${key}` : key;

      if (normalizedKey === 'forceincludeforbidden') {
        continue;
      }

      if (FORBIDDEN_PRIVACY_KEYS_NORMALIZED.has(normalizedKey)) {
        forbiddenPaths.push(currentPath);
        continue;
      }

      if (STRIPPED_PII_KEYS_NORMALIZED.has(normalizedKey)) {
        continue;
      }

      cleanObj[key] = walk(value, currentPath);
    }

    return cleanObj;
  }

  const sanitized = walk(input, '');

  if (strict && forbiddenPaths.length > 0) {
    throw new ErrorAplicacion({
      statusCode: 403,
      codigo: AI_ERROR_CODES.AI_PRIVACY_VIOLATION,
      mensaje:
        'Se detectaron campos estrictamente prohibidos para envío a IA (notas privadas, fotos de progreso o pagos/SINPE).',
      detalles: forbiddenPaths.map((p) => ({
        campo: p,
        mensaje: 'Propiedad excluida por política inviolable de privacidad SEM.',
      })),
    });
  }

  return sanitized;
}

function wrapUntrustedData(label, text) {
  const safeLabel =
    String(label || 'user_input')
      .trim()
      .replace(/[^a-zA-Z0-9_.-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'user_input';

  const rawText = text === null || text === undefined ? '' : String(text);
  const neutralized = rawText.replace(/<\/?\s*untrusted_data\b[^>]*>/gi, (tag) =>
    tag.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  );

  return `<untrusted_data label="${safeLabel}">\n${neutralized}\n</untrusted_data>`;
}

function parseJsonFromModelText(rawText) {
  const trimmed = String(rawText || '').trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function enforceLockedRows(previousExercises = [], proposedExercises = []) {
  const prevList = Array.isArray(previousExercises) ? previousExercises : [];
  const propList = Array.isArray(proposedExercises) ? proposedExercises.map((r) => ({ ...r })) : [];

  const lockedPrev = prevList.filter(
    (row) => row && (row.is_locked_by_trainer === true || row.isLocked === true || row.locked === true)
  );

  let discardedLockedMutations = 0;
  const preservedLockedIds = [];

  for (const lockedRow of lockedPrev) {
    const lockedId = getRowExerciseId(lockedRow);
    preservedLockedIds.push(lockedId);

    const existingIndex =
      lockedRow.id !== undefined && lockedRow.id !== null
        ? propList.findIndex((row) => row && row.id === lockedRow.id)
        : propList.findIndex((row) => row && getRowExerciseId(row) === lockedId);

    if (existingIndex === -1) {
      propList.unshift({ ...lockedRow, is_locked_by_trainer: true });
      discardedLockedMutations += 1;
      continue;
    }

    const singleCheck = validateLockedExercisesPreserved({
      previousExercises: [lockedRow],
      proposedExercises: [propList[existingIndex]],
    });

    if (!singleCheck.valid) {
      propList[existingIndex] = { ...lockedRow, is_locked_by_trainer: true };
      discardedLockedMutations += 1;
    }
  }

  return {
    exercises: propList,
    preservedLockedIds,
    discardedLockedMutations,
  };
}

function buildSafeMockCapsules(exercise, anthropometry) {
  const patternLabelEs = exercise.movement_pattern || 'movimiento controlado';
  const patternLabelEn = exercise.movement_pattern || 'controlled movement';
  const hasMeasuredLowerLever =
    anthropometry &&
    typeof anthropometry === 'object' &&
    typeof anthropometry.lever_lower_vs_upper === 'string' &&
    anthropometry.lever_lower_vs_upper.trim() !== '';

  if (
    hasMeasuredLowerLever &&
    (exercise.movement_pattern === 'knee_dominant' || exercise.movement_pattern === 'hip_hinge')
  ) {
    return {
      es: `Seleccionado por su estabilidad en el patrón ${patternLabelEs} y compatible con la evaluación de tren inferior registrada.`,
      en: `Selected for stability in the ${patternLabelEn} pattern and matched to your recorded lower-body assessment.`,
    };
  }

  return {
    es: `Fortalece el patrón ${patternLabelEs} con progresión segura basada en tus banderas y pruebas físicas registradas.`,
    en: `Builds the ${patternLabelEn} pattern with safe progression grounded in your recorded flags and physical tests.`,
  };
}

function validateGeneratedMesocycle({ mesocycle, allowedExercises, anthropometry }) {
  const allowedIds = new Set(allowedExercises.map((ex) => getCatalogExerciseId(ex)));
  const days = Array.isArray(mesocycle && mesocycle.days) ? mesocycle.days : [];

  const sanitizedDays = days.map((day, dayIdx) => {
    const items = Array.isArray(day.exercises) ? day.exercises : [];
    const validatedItems = items.map((item) => {
      const exerciseId = getRowExerciseId(item);
      if (!allowedIds.has(exerciseId)) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo: AI_ERROR_CODES.AI_UNSAFE_EXERCISE_BLOCKED,
          mensaje: `Ejercicio no permitido por el prefiltro biomecánico: ${exerciseId}`,
        });
      }

      const altId = item.alternative_exercise_id ?? null;
      if (altId && !allowedIds.has(altId)) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo: AI_ERROR_CODES.AI_UNSAFE_EXERCISE_BLOCKED,
          mensaje: `Alternativa no permitida por el prefiltro biomecánico: ${altId}`,
        });
      }

      const hallCheck = validateNoNullHallucination({
        whyCapsule: {
          es: item.why_capsule_es || '',
          en: item.why_capsule_en || '',
        },
        anthropometry,
      });

      if (!hallCheck.valid) {
        throw new ErrorAplicacion({
          statusCode: 422,
          codigo: AI_ERROR_CODES.AI_HALLUCINATION_BLOCKED,
          mensaje: 'La cápsula biomecánica citó campos antropométricos en null.',
          detalles: hallCheck.violations.map((v) => ({
            campo: v.field,
            mensaje: v.reason,
          })),
        });
      }

      return {
        ...item,
        exercise_id: exerciseId,
        alternative_exercise_id: altId,
        approval_state: 'ai_proposal',
      };
    });

    return {
      ...day,
      dayIndex: day.dayIndex ?? dayIdx + 1,
      exercises: validatedItems,
    };
  });

  return {
    durationWeeks: mesocycle.durationWeeks || 4,
    days: sanitizedDays,
  };
}

function parseOptionalMetric(text, regex, fallback) {
  const match = String(text || '').match(regex);
  if (!match) {
    return fallback;
  }
  const num = Number(match[1].replace(',', '.'));
  return Number.isFinite(num) ? num : fallback;
}

function createAiProvider({
  mockMode,
  apiKey,
  clientFactory,
  models = {},
  timeouts = {},
  circuitBreaker = {},
  strictPrivacy = false,
} = {}) {
  const isMockMode = typeof mockMode === 'boolean' ? mockMode : env.MOCK_AI_MODE;
  const resolvedApiKey = apiKey !== undefined ? apiKey : env.ANTHROPIC_API_KEY;
  const sonnetModel = models.sonnet || env.ANTHROPIC_MODEL_SONNET || 'claude-sonnet-4-5';
  const haikuModel = models.haiku || env.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5';

  const haikuTimeoutMs = Math.min(timeouts.haikuMs ?? MAX_HAIKU_TIMEOUT_MS, MAX_HAIKU_TIMEOUT_MS);
  const sonnetTimeoutMs = Math.min(timeouts.sonnetMs ?? MAX_SONNET_TIMEOUT_MS, MAX_SONNET_TIMEOUT_MS);

  const cbFailureThreshold = circuitBreaker.failureThreshold ?? 5;
  const cbCooldownMs = circuitBreaker.cooldownMs ?? 30_000;

  let cbState = 'CLOSED';
  let consecutiveFailures = 0;
  let openedAt = null;
  let cachedClient = null;

  function getCircuitState() {
    return {
      state: cbState,
      consecutiveFailures,
      openedAt,
    };
  }

  function assertCircuitReady() {
    if (cbState === 'OPEN') {
      const elapsed = Date.now() - openedAt;
      if (elapsed < cbCooldownMs) {
        throw new ErrorAplicacion({
          statusCode: 503,
          codigo: ERROR_CODES.IA_NO_DISPONIBLE,
          mensaje:
            'El servicio de IA está temporalmente degradado (Circuit Breaker abierto). Continúa en modo manual ($0).',
          detalles: [{ campo: 'circuitBreaker', mensaje: 'OPEN' }],
        });
      }
      cbState = 'HALF_OPEN';
    }
  }

  function recordSuccess() {
    consecutiveFailures = 0;
    cbState = 'CLOSED';
    openedAt = null;
  }

  function recordFailure() {
    consecutiveFailures += 1;
    if (cbState === 'HALF_OPEN' || consecutiveFailures >= cbFailureThreshold) {
      cbState = 'OPEN';
      openedAt = Date.now();
    }
  }

  function getAnthropicClient() {
    if (cachedClient) {
      return cachedClient;
    }
    if (typeof clientFactory === 'function') {
      cachedClient = clientFactory({ apiKey: resolvedApiKey });
      return cachedClient;
    }
    if (!resolvedApiKey) {
      throw new ErrorAplicacion({
        statusCode: 503,
        codigo: ERROR_CODES.IA_NO_DISPONIBLE,
        mensaje: 'ANTHROPIC_API_KEY no configurada para modo live.',
      });
    }
    cachedClient = new Anthropic({ apiKey: resolvedApiKey });
    return cachedClient;
  }

  async function invokeAnthropic({ model, tier, system, userContent, maxTokens = 1600 }) {
    assertCircuitReady();

    const client = getAnthropicClient();
    const timeoutMs = tier === 'haiku' ? haikuTimeoutMs : sonnetTimeoutMs;
    const controller = new AbortController();
    const startedAt = Date.now();

    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const response = await client.messages.create(
        {
          model,
          max_tokens: maxTokens,
          system,
          messages: [{ role: 'user', content: userContent }],
        },
        { signal: controller.signal }
      );

      recordSuccess();

      const latencyMs = Date.now() - startedAt;
      const textBlock = Array.isArray(response.content)
        ? response.content.find((b) => b && b.type === 'text')
        : null;
      const parsed = parseJsonFromModelText(textBlock ? textBlock.text : '{}');

      return {
        parsed,
        telemetry: {
          provider: 'anthropic',
          model,
          inputTokens: response.usage?.input_tokens ?? 0,
          outputTokens: response.usage?.output_tokens ?? 0,
          latencyMs,
        },
      };
    } catch (err) {
      recordFailure();
      if (err instanceof ErrorAplicacion) {
        throw err;
      }
      const isTimeout = err && (err.name === 'AbortError' || controller.signal.aborted);
      throw new ErrorAplicacion({
        statusCode: isTimeout ? 504 : 502,
        codigo: ERROR_CODES.IA_NO_DISPONIBLE,
        mensaje: isTimeout
          ? `Tiempo de espera agotado (${timeoutMs} ms) invocando a Anthropic Claude.`
          : 'Error transitorio al comunicarse con Anthropic Claude.',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  function buildMockTelemetry(model, inputTokens, outputTokens, startedAt) {
    return {
      provider: 'mock',
      model,
      inputTokens,
      outputTokens,
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  }

  async function generateInitialRoutine(rawCtx = {}) {
    const startedAt = Date.now();
    const ctx = sanitizePromptContext(rawCtx, { strict: strictPrivacy });
    const allowedExercises = Array.isArray(ctx.allowedExercises) ? ctx.allowedExercises : [];

    if (allowedExercises.length === 0) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'Se requiere al menos un ejercicio prefiltrado en allowedExercises.',
      });
    }

    const anthropometry = ctx.anthropometry || {};
    const durationWeeks = ctx.durationWeeks || 4;
    const daysPerWeek = Math.min(Math.max(ctx.daysPerWeek || 3, 1), 6);

    if (isMockMode) {
      const allowedIds = new Set(allowedExercises.map((ex) => getCatalogExerciseId(ex)));
      const days = [];
      const exercisesPerDay = Math.min(3, allowedExercises.length);

      for (let d = 0; d < daysPerWeek; d += 1) {
        const dayExercises = [];
        for (let i = 0; i < exercisesPerDay; i += 1) {
          const ex = allowedExercises[(d + i) % allowedExercises.length];
          const exId = getCatalogExerciseId(ex);
          let altId =
            ex.default_alternative_exercise_id && allowedIds.has(ex.default_alternative_exercise_id)
              ? ex.default_alternative_exercise_id
              : null;
          if (!altId && allowedExercises.length > 1) {
            const fallback = allowedExercises.find((cand) => getCatalogExerciseId(cand) !== exId);
            altId = fallback ? getCatalogExerciseId(fallback) : null;
          }

          const capsules = buildSafeMockCapsules(ex, anthropometry);
          dayExercises.push({
            exercise_id: exId,
            alternative_exercise_id: altId,
            sets_count: 3,
            target_reps: '10-12',
            target_weight_kg: ex.equipment_type === 'bodyweight' ? null : 20,
            rest_seconds: 90,
            rir: 2,
            approval_state: 'ai_proposal',
            is_locked_by_trainer: false,
            why_capsule_es: capsules.es,
            why_capsule_en: capsules.en,
          });
        }
        days.push({
          dayIndex: d + 1,
          title: `Día ${d + 1}`,
          exercises: dayExercises,
        });
      }

      const mesocycle = validateGeneratedMesocycle({
        mesocycle: { durationWeeks, days },
        allowedExercises,
        anthropometry,
      });

      return {
        status: 'ai_proposal',
        approval_status: 'ai_proposal',
        mesocycle,
        telemetry: buildMockTelemetry(sonnetModel, 380, 420, startedAt),
      };
    }

    const userContent = [
      'Genera un mesociclo JSON usando exclusivamente exercise_id de allowedExercises.',
      'Nunca cites campos antropométricos que estén en null.',
      wrapUntrustedData('client_goal', ctx.goalText || ''),
      wrapUntrustedData('trainer_directive', ctx.trainerDirective || ''),
      JSON.stringify({
        clientRef: ctx.clientRef || null,
        durationWeeks,
        daysPerWeek,
        anthropometry,
        allowedExercises: allowedExercises.map((ex) => ({
          id: getCatalogExerciseId(ex),
          name_es: ex.name_es,
          name_en: ex.name_en,
          movement_pattern: ex.movement_pattern,
          default_alternative_exercise_id: ex.default_alternative_exercise_id || null,
        })),
      }),
    ].join('\n');

    const { parsed, telemetry } = await invokeAnthropic({
      model: sonnetModel,
      tier: 'sonnet',
      system:
        'Eres el motor biomecánico de SEM. Responde únicamente JSON válido. Toda propuesta nace en estado ai_proposal.',
      userContent,
    });

    const mesocycle = validateGeneratedMesocycle({
      mesocycle: parsed.mesocycle || { durationWeeks, days: [] },
      allowedExercises,
      anthropometry,
    });

    return {
      status: 'ai_proposal',
      approval_status: 'ai_proposal',
      mesocycle,
      telemetry,
    };
  }

  async function copilotChatOnDemand(rawCtx = {}) {
    const startedAt = Date.now();
    const ctx = sanitizePromptContext(rawCtx, { strict: strictPrivacy });
    const message = typeof ctx.message === 'string' ? ctx.message.trim() : '';

    if (!message) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'El Copiloto IA solo opera bajo demanda con un mensaje explícito del entrenador.',
      });
    }

    const mode = ctx.mode === 'restructure_block' ? 'restructure_block' : 'quick_feedback';
    const isSonnet = mode === 'restructure_block';
    const model = isSonnet ? sonnetModel : haikuModel;
    const tier = isSonnet ? 'sonnet' : 'haiku';
    const previousExercises = Array.isArray(ctx.previousExercises) ? ctx.previousExercises : [];

    if (isMockMode) {
      const proposedExercises = previousExercises.map((row) => {
        if (row.is_locked_by_trainer === true || row.isLocked === true || row.locked === true) {
          return { ...row, is_locked_by_trainer: true };
        }
        const currentSets = typeof row.sets_count === 'number' ? row.sets_count : 3;
        return {
          ...row,
          sets_count: isSonnet ? Math.max(2, currentSets) : Math.max(1, currentSets - 1),
          approval_state: 'ai_proposal',
        };
      });

      const lockedEnforcement = enforceLockedRows(previousExercises, proposedExercises);

      return {
        status: 'ai_proposal',
        approval_status: 'ai_proposal',
        mode,
        reply: isSonnet
          ? 'Propuesta de reestructuración de bloque generada respetando todos los ejercicios con candado 🔒.'
          : 'Ajuste puntual aplicado únicamente sobre ejercicios desbloqueados.',
        proposedExercises: lockedEnforcement.exercises,
        preservedLockedIds: lockedEnforcement.preservedLockedIds,
        discardedLockedMutations: lockedEnforcement.discardedLockedMutations,
        diffProposal: {
          mode,
          preservedLockedCount: lockedEnforcement.preservedLockedIds.length,
        },
        telemetry: buildMockTelemetry(model, isSonnet ? 310 : 180, isSonnet ? 260 : 140, startedAt),
      };
    }

    const userContent = [
      `Modo solicitado: ${mode}. Respeta estrictamente los ejercicios con is_locked_by_trainer=true.`,
      wrapUntrustedData('trainer_copilot_message', message),
      JSON.stringify({ previousExercises }),
    ].join('\n');

    const { parsed, telemetry } = await invokeAnthropic({
      model,
      tier,
      system:
        'Eres el Copiloto IA de SEM bajo demanda. Nunca alteres filas con candado is_locked_by_trainer=true. Responde JSON.',
      userContent,
    });

    const lockedEnforcement = enforceLockedRows(
      previousExercises,
      Array.isArray(parsed.proposedExercises) ? parsed.proposedExercises : previousExercises
    );

    return {
      status: 'ai_proposal',
      approval_status: 'ai_proposal',
      mode,
      reply: parsed.reply || 'Propuesta generada.',
      proposedExercises: lockedEnforcement.exercises,
      preservedLockedIds: lockedEnforcement.preservedLockedIds,
      discardedLockedMutations: lockedEnforcement.discardedLockedMutations,
      diffProposal: {
        mode,
        preservedLockedCount: lockedEnforcement.preservedLockedIds.length,
      },
      telemetry,
    };
  }

  async function generateAbsenceReadaptation(rawCtx = {}) {
    const startedAt = Date.now();
    const ctx = sanitizePromptContext(rawCtx, { strict: strictPrivacy });

    if (ctx.triggeredByTrainerClick !== true) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: AI_ERROR_CODES.AI_TRIGGER_REQUIRES_TRAINER_CLICK,
        mensaje:
          'La readaptación por ausencia >= 21 días jamás corre automáticamente; exige clic explícito del entrenador.',
      });
    }

    const previousExercises = Array.isArray(ctx.previousExercises) ? ctx.previousExercises : [];
    const daysAbsent = ctx.daysAbsent ?? 21;

    if (isMockMode) {
      const adjusted = previousExercises.map((row) => {
        if (row.is_locked_by_trainer === true || row.isLocked === true || row.locked === true) {
          return { ...row, is_locked_by_trainer: true };
        }
        const weight =
          typeof row.target_weight_kg === 'number'
            ? Math.round((row.target_weight_kg * 0.8) / 0.5) * 0.5
            : row.target_weight_kg;
        return {
          ...row,
          sets_count: Math.max(2, (row.sets_count || 3) - 1),
          target_weight_kg: weight,
          approval_state: 'ai_proposal',
        };
      });

      const lockedEnforcement = enforceLockedRows(previousExercises, adjusted);

      return {
        status: 'ai_proposal',
        approval_status: 'ai_proposal',
        daysAbsent,
        diffSummary: [
          `Readaptación progresiva tras ${daysAbsent} días de ausencia.`,
          'Reducción de carga (-20 %) y volumen (-1 serie) en ejercicios desbloqueados.',
          'Pendiente de revisión y aprobación humana antes de mostrarse al cliente.',
        ],
        proposedExercises: lockedEnforcement.exercises,
        telemetry: buildMockTelemetry(sonnetModel, 350, 310, startedAt),
      };
    }

    const userContent = [
      `Cliente ausente ${daysAbsent} días. Genera propuesta de readaptación JSON con diffSummary de 3 líneas exactas.`,
      wrapUntrustedData('trainer_readaptation_notes', ctx.trainerNotes || ''),
      JSON.stringify({ daysAbsent, previousExercises }),
    ].join('\n');

    const { parsed, telemetry } = await invokeAnthropic({
      model: sonnetModel,
      tier: 'sonnet',
      system:
        'Eres el motor de readaptación de SEM. Responde JSON con diffSummary (3 líneas) y proposedExercises en estado ai_proposal.',
      userContent,
    });

    const lockedEnforcement = enforceLockedRows(
      previousExercises,
      Array.isArray(parsed.proposedExercises) ? parsed.proposedExercises : previousExercises
    );

    const rawSummary = Array.isArray(parsed.diffSummary) ? parsed.diffSummary : [];
    const diffSummary = [
      rawSummary[0] || `Readaptación tras ${daysAbsent} días de ausencia.`,
      rawSummary[1] || 'Ajuste gradual de volumen e intensidad.',
      rawSummary[2] || 'Requiere aprobación del entrenador titular.',
    ];

    return {
      status: 'ai_proposal',
      approval_status: 'ai_proposal',
      daysAbsent,
      diffSummary,
      proposedExercises: lockedEnforcement.exercises,
      telemetry,
    };
  }

  async function matchExcelRoutine(rawCtx = {}) {
    const startedAt = Date.now();
    const ctx = sanitizePromptContext(rawCtx, { strict: strictPrivacy });
    const rows = Array.isArray(ctx.rows) ? ctx.rows : [];
    const catalog = Array.isArray(ctx.catalog) ? ctx.catalog : [];

    if (isMockMode) {
      const matchedExercises = [];
      const unmatchedNames = [];

      for (const row of rows) {
        const cleanQuery = normalizeMatchText(row.rawName || row.name || '');
        const found = catalog.find((ex) => {
          const es = normalizeMatchText(ex.name_es);
          const en = normalizeMatchText(ex.name_en);
          return (
            (es && (cleanQuery.includes(es) || es.includes(cleanQuery))) ||
            (en && (cleanQuery.includes(en) || en.includes(cleanQuery)))
          );
        });

        if (found && cleanQuery) {
          matchedExercises.push({
            rawName: row.rawName || row.name,
            exercise_id: getCatalogExerciseId(found),
            matchedNameEs: found.name_es,
            sets_count: row.sets ?? 3,
            target_reps: String(row.reps ?? '10'),
            target_weight_kg: row.weightKg ?? null,
          });
        } else {
          unmatchedNames.push(row.rawName || row.name || '');
        }
      }

      return {
        status: 'draft',
        matchedExercises,
        unmatchedNames,
        optionalSuggestions: [],
        telemetry: buildMockTelemetry(haikuModel, 210, 175, startedAt),
      };
    }

    const userContent = [
      'Empareja las filas del archivo Excel con los IDs exactos del catálogo oficial.',
      wrapUntrustedData('excel_rows', JSON.stringify(rows)),
      JSON.stringify({
        catalog: catalog.map((ex) => ({
          id: getCatalogExerciseId(ex),
          name_es: ex.name_es,
          name_en: ex.name_en,
        })),
      }),
    ].join('\n');

    const { parsed, telemetry } = await invokeAnthropic({
      model: haikuModel,
      tier: 'haiku',
      system:
        'Eres el emparejador de catálogo oficial SEM. Usa únicamente exercise_id existentes en catalog. Responde JSON.',
      userContent,
    });

    const catalogIds = new Set(catalog.map((ex) => getCatalogExerciseId(ex)));
    const matchedExercises = [];
    const unmatchedNames = Array.isArray(parsed.unmatchedNames) ? [...parsed.unmatchedNames] : [];

    for (const item of Array.isArray(parsed.matchedExercises) ? parsed.matchedExercises : []) {
      if (catalogIds.has(item.exercise_id)) {
        matchedExercises.push(item);
      } else if (item.rawName) {
        unmatchedNames.push(item.rawName);
      }
    }

    return {
      status: 'draft',
      matchedExercises,
      unmatchedNames,
      optionalSuggestions: Array.isArray(parsed.optionalSuggestions)
        ? parsed.optionalSuggestions
        : [],
      telemetry,
    };
  }

  async function extractInBodyOptional(rawCtx = {}) {
    const startedAt = Date.now();
    const ctx = sanitizePromptContext(rawCtx, { strict: strictPrivacy });

    if (isMockMode) {
      const rawText = ctx.rawText || '';
      const extractedFields = {
        weight_lb: parseOptionalMetric(rawText, /weight[:\s]+(\d+(?:[.,]\d+)?)/i, 165.0),
        body_fat_pct: parseOptionalMetric(rawText, /body\s*fat[:\s]+(\d+(?:[.,]\d+)?)/i, 18.5),
        skeletal_muscle_lb: parseOptionalMetric(
          rawText,
          /skeletal\s*muscle[:\s]+(\d+(?:[.,]\d+)?)/i,
          75.2
        ),
        body_water_pct: parseOptionalMetric(rawText, /water[:\s]+(\d+(?:[.,]\d+)?)/i, 58.0),
        bone_mass_lb: parseOptionalMetric(rawText, /bone[:\s]+(\d+(?:[.,]\d+)?)/i, 7.1),
        bmr_kcal: Math.round(parseOptionalMetric(rawText, /bmr[:\s]+(\d+(?:[.,]\d+)?)/i, 1720)),
        visceral_fat_level: Math.round(
          parseOptionalMetric(rawText, /visceral[:\s]+(\d+(?:[.,]\d+)?)/i, 6)
        ),
      };

      return {
        status: 'draft_unconfirmed',
        requiresHumanConfirmation: true,
        extractedFields,
        confidenceByField: {
          weight_lb: 0.96,
          body_fat_pct: 0.94,
          skeletal_muscle_lb: 0.95,
          bmr_kcal: 0.92,
        },
        telemetry: buildMockTelemetry(haikuModel, 240, 160, startedAt),
      };
    }

    const userContent = [
      'Extrae métricas numéricas de la hoja InBody como borrador sin confirmar.',
      wrapUntrustedData('inbody_sheet', ctx.rawText || ''),
    ].join('\n');

    const { parsed, telemetry } = await invokeAnthropic({
      model: haikuModel,
      tier: 'haiku',
      system:
        'Extraes datos de hojas InBody para SEM. Devuelve JSON estructurado. Nunca inventes campos ausentes (usa null).',
      userContent,
    });

    return {
      status: 'draft_unconfirmed',
      requiresHumanConfirmation: true,
      extractedFields: parsed.extractedFields || {},
      confidenceByField: parsed.confidenceByField || {},
      telemetry,
    };
  }

  async function extractBrandPdfOptional(rawCtx = {}) {
    const startedAt = Date.now();
    const ctx = sanitizePromptContext(rawCtx, { strict: strictPrivacy });

    if (isMockMode) {
      const hexMatch = String(ctx.pdfText || '').match(/#[0-9a-fA-F]{6}\b/);
      const accentHex = hexMatch ? hexMatch[0].toUpperCase() : '#A65A3A';
      const brandName = ctx.brandName || 'Gimnasio SEM';

      return {
        status: 'draft_brand_extraction',
        requiresHumanConfirmation: true,
        requiresOklchValidation: true,
        extractedBrand: {
          accentHex,
          backgroundMode: 'light',
          fontDisplay: 'Cormorant Garamond',
          fontBody: 'Plus Jakarta Sans',
          welcomeCopy: {
            es: `Bienvenido a ${brandName}. Entrena con precisión biomecánica.`,
            en: `Welcome to ${brandName}. Train with biomechanical precision.`,
          },
        },
        telemetry: buildMockTelemetry(sonnetModel, 410, 195, startedAt),
      };
    }

    const userContent = [
      'Extrae paleta sugerida y textos de bienvenida del PDF de Libro de Marca para validación posterior OKLCH.',
      wrapUntrustedData('brand_book_pdf', ctx.pdfText || ''),
    ].join('\n');

    const { parsed, telemetry } = await invokeAnthropic({
      model: sonnetModel,
      tier: 'sonnet',
      system:
        'Extraes identidad de marca desde PDFs para Super-Admin SEM. Responde JSON con accentHex, backgroundMode, fontDisplay, fontBody y welcomeCopy { es, en }.',
      userContent,
    });

    return {
      status: 'draft_brand_extraction',
      requiresHumanConfirmation: true,
      requiresOklchValidation: true,
      extractedBrand: {
        accentHex: parsed.accentHex || '#A65A3A',
        backgroundMode: parsed.backgroundMode === 'dark' ? 'dark' : 'light',
        fontDisplay: parsed.fontDisplay || 'Cormorant Garamond',
        fontBody: parsed.fontBody || 'Plus Jakarta Sans',
        welcomeCopy: parsed.welcomeCopy || { es: '', en: '' },
      },
      telemetry,
    };
  }

  return Object.freeze({
    isMockMode,
    getCircuitState,
    generateInitialRoutine,
    copilotChatOnDemand,
    generateAbsenceReadaptation,
    matchExcelRoutine,
    extractInBodyOptional,
    extractBrandPdfOptional,
  });
}

module.exports = {
  AI_ERROR_CODES,
  sanitizePromptContext,
  wrapUntrustedData,
  createAiProvider,
};

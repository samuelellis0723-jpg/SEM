const { z } = require('zod');
const { defaultBiomechanicsService, PHYSICAL_TEST_CATEGORIES } = require('./biomechanicsService');

const MAX_ACTIONS = 10;
const uuid = z.string().uuid();
const num = z.coerce.number();

// Sin .default(): en ediciones parciales un valor por defecto pisaría datos reales.
const inbody = z.object({
  weightLb: num.positive().nullable(),
  bodyFatPct: num.min(0).max(100).nullable(),
  skeletalMuscleLb: num.positive().nullable(),
  totalMuscleLb: num.positive().nullable(),
  boneMassLb: num.positive().nullable(),
  bodyWaterPct: num.min(0).max(100).nullable(),
  proteinPct: num.min(0).max(100).nullable(),
  visceralFatLevel: num.int().min(1).max(30).nullable(),
  bmrKcal: num.int().min(500).max(10000).nullable(),
  extendedMetrics: z.record(z.string(), z.any()),
  clinicalConditionsNote: z.string().trim().max(2000),
  measuredAt: z.string(),
}).partial().strict();

const anthropometry = z.object({
  heightCm: num.positive().nullable(),
  leverLowerVsUpper: z.enum(['long_femur', 'balanced', 'short_femur']).nullable(),
  leverArmsVsTorso: z.enum(['long_arms', 'balanced', 'short_arms']).nullable(),
  leverNeckProfile: z.enum(['short_neck', 'balanced', 'long_neck']).nullable(),
  asymmetryNotes: z.string().trim().max(1500),
  measurementsCm: z.record(z.string(), z.number().positive().nullable()),
}).partial().strict();

const physicalTest = z.object({
  status: z.enum(['pending', 'completed', 'skipped']),
  results: z.record(z.string(), z.any()),
  computedMetrics: z.record(z.string(), z.any()),
  jointFlags: z.array(z.string().trim()),
  evaluatedAt: z.string(),
}).partial().strict();

const note = z.object({ noteText: z.string().trim().min(1).max(5000) }).strict();

// type -> [schema de data, kind de updateClientRecord (si edita), método de creación]
const ACTIONS = {
  add_note: { schema: note, create: (bio, auth, clientProfileId, d) => bio.createPrivateNote({ auth, clientProfileId, noteText: d.noteText }) },
  update_note: { schema: note, kind: 'note' },
  create_inbody: { schema: inbody, create: (bio, auth, clientProfileId, d) => bio.createInBodyRecord({ auth, clientProfileId, payload: d }) },
  update_inbody: { schema: inbody, kind: 'inbody' },
  create_anthropometry: { schema: anthropometry, create: (bio, auth, clientProfileId, d) => bio.createAnthropometry({ auth, clientProfileId, payload: d }) },
  update_anthropometry: { schema: anthropometry, kind: 'anthropometry' },
  create_physical_test: {
    schema: physicalTest.extend({ testCategory: z.enum(PHYSICAL_TEST_CATEGORIES) }),
    create: (bio, auth, clientProfileId, d) => bio.createPhysicalTest({ auth, clientProfileId, payload: d }),
  },
  update_physical_test: { schema: physicalTest, kind: 'physical_test' },
};

const actionShape = z.object({
  type: z.enum(Object.keys(ACTIONS)),
  clientProfileId: uuid,
  recordId: uuid.optional(),
  data: z.record(z.string(), z.any()),
});

function errorMessage(err) {
  return err?.mensaje || err?.message || 'error desconocido';
}

// Ejecuta una a una las acciones propuestas por el Copiloto. Nunca lanza: devuelve el resultado de cada una.
// La autorización real (entrenador titular + RLS) la aplica biomechanicsService en cada llamada.
async function applyCopilotActions({ auth, actions, biomechanicsService = defaultBiomechanicsService }) {
  const results = [];
  for (const raw of (Array.isArray(actions) ? actions : []).slice(0, MAX_ACTIONS)) {
    const head = actionShape.safeParse(raw);
    if (!head.success) {
      results.push({ type: raw?.type ?? 'desconocida', ok: false, error: 'Acción inválida.' });
      continue;
    }
    const { type, clientProfileId, recordId, data } = head.data;
    const def = ACTIONS[type];
    const body = def.schema.safeParse(data);
    try {
      if (!body.success) throw new Error(`Datos inválidos: ${body.error.issues.map((i) => i.path.join('.')).join(', ')}`);
      if (def.kind) {
        if (!recordId) throw new Error('Falta el id del registro a editar.');
        await biomechanicsService.updateClientRecord({ auth, clientProfileId, kind: def.kind, recordId, changes: body.data });
      } else {
        await def.create(biomechanicsService, auth, clientProfileId, body.data);
      }
      results.push({ type, clientProfileId, recordId: recordId ?? null, ok: true });
    } catch (err) {
      results.push({ type, clientProfileId, ok: false, error: errorMessage(err) });
    }
  }
  return results;
}

module.exports = { applyCopilotActions };

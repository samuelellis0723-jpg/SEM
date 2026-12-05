const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createTrainerController } = require('../controllers/trainerController');
const { PHYSICAL_TEST_CATEGORIES } = require('../services/biomechanicsService');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const clientIdParam = z.object({ clientId: uuidLike });
const noteParams = z.object({ clientId: uuidLike, noteId: uuidLike });
const idParam = z.object({ id: uuidLike });

const createPrivateNoteSchema = z.object({
  noteText: z.string().trim().min(1).max(5000),
  inputMethod: z.enum(['text', 'voice_dictation', 'quick_chip']).optional().default('text'),
});

const createInBodySchema = z.object({
  sourceMode: z.enum(['manual', 'ai_extracted_confirmed']).optional().default('manual'),
  sourceFileStoragePath: z.string().trim().max(500).optional(),
  weightLb: z.coerce.number().positive().optional().nullable(),
  bodyFatPct: z.coerce.number().min(0).max(100).optional().nullable(),
  skeletalMuscleLb: z.coerce.number().positive().optional().nullable(),
  totalMuscleLb: z.coerce.number().positive().optional().nullable(),
  boneMassLb: z.coerce.number().positive().optional().nullable(),
  bodyWaterPct: z.coerce.number().min(0).max(100).optional().nullable(),
  proteinPct: z.coerce.number().min(0).max(100).optional().nullable(),
  visceralFatLevel: z.coerce.number().int().min(1).max(30).optional().nullable(),
  bmrKcal: z.coerce.number().int().min(500).max(10000).optional().nullable(),
  extendedMetrics: z.record(z.string(), z.any()).optional(),
  clinicalConditionsNote: z.string().trim().max(2000).optional(),
  measuredAt: z.string().optional(),
});

const uploadProgressPhotoSchema = z.object({
  fileBase64: z.string().min(16),
  declaredMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  photoPhase: z.enum(['baseline', 'cycle_close', 'checkpoint']),
  poseAngle: z.enum(['front', 'side_left', 'side_right', 'back']),
  mesocycleId: uuidLike.optional(),
  isFasted: z.boolean().optional(),
  takenAt: z.string().optional(),
});

const createAnthropometrySchema = z.object({
  captureMode: z.enum(['quick', 'full']).optional().default('quick'),
  heightCm: z.coerce.number().positive().optional().nullable(),
  leverLowerVsUpper: z.enum(['long_femur', 'balanced', 'short_femur']).optional().nullable(),
  leverArmsVsTorso: z.enum(['long_arms', 'balanced', 'short_arms']).optional().nullable(),
  leverNeckProfile: z.enum(['short_neck', 'balanced', 'long_neck']).optional().nullable(),
  asymmetryNotes: z.string().trim().max(1500).optional(),
  measurementsCm: z.record(z.string(), z.number().positive().nullable()).optional(),
});

const createPhysicalTestSchema = z.object({
  testCategory: z.enum(PHYSICAL_TEST_CATEGORIES),
  status: z.enum(['pending', 'completed', 'skipped']).optional().default('completed'),
  results: z.record(z.string(), z.any()).optional(),
  computedMetrics: z.record(z.string(), z.any()).optional(),
  jointFlags: z.array(z.string().trim()).optional(),
  evaluatedAt: z.string().optional(),
});

const createPrivateExerciseSchema = z.object({
  nameEs: z.string().trim().min(2).max(160),
  nameEn: z.string().trim().min(2).max(160).optional(),
  primaryMuscleGroup: z.string().trim().min(2).max(80),
  secondaryMuscles: z.array(z.string().trim()).optional(),
  movementPattern: z.enum([
    'push_horizontal',
    'push_vertical',
    'pull_horizontal',
    'pull_vertical',
    'knee_dominant',
    'hip_hinge',
    'core_stability',
    'cardio',
    'mobility_corrective',
    'isolation',
  ]),
  equipmentType: z.string().trim().min(2).max(80),
  contraindications: z.array(z.string().trim()).optional(),
});

const animationRequestSchema = z.object({
  privateExerciseId: uuidLike,
  technicalNotes: z.string().trim().max(1500).optional(),
});

function createTrainerRouter({ biomechanicsService, routineService } = {}) {
  const router = Router();
  const controller = createTrainerController(biomechanicsService, routineService);

  router.use(authenticate);

  // Notas privadas del entrenador (estrictamente solo trainer titular; 403 a todos los demás)
  router.get(
    '/clients/:clientId/private-notes',
    requireRoles('trainer'),
    validate({ params: clientIdParam }),
    controller.listPrivateNotes
  );
  router.post(
    '/clients/:clientId/private-notes',
    requireRoles('trainer'),
    validate({ params: clientIdParam, body: createPrivateNoteSchema }),
    controller.createPrivateNote
  );
  router.delete(
    '/clients/:clientId/private-notes/:noteId',
    requireRoles('trainer'),
    validate({ params: noteParams }),
    controller.deletePrivateNote
  );

  // InBody (24 campos)
  router.get(
    '/clients/:clientId/inbody',
    requireRoles('trainer', 'client'),
    validate({ params: clientIdParam }),
    controller.listInBody
  );
  router.post(
    '/clients/:clientId/inbody',
    requireRoles('trainer', 'client'),
    validate({ params: clientIdParam, body: createInBodySchema }),
    controller.createInBody
  );

  // Fotos de progreso (magic bytes + EXIF stripping + Signed URL TTL 60-300 s)
  router.post(
    '/clients/:clientId/progress-photos',
    requireRoles('trainer', 'client'),
    validate({ params: clientIdParam, body: uploadProgressPhotoSchema }),
    controller.uploadProgressPhoto
  );
  router.get(
    '/clients/:clientId/progress-photos',
    requireRoles('trainer', 'client'),
    validate({ params: clientIdParam }),
    controller.listProgressPhotos
  );

  // Antropometría (rápida 3 palancas + 24 medidas opcionales)
  router.get(
    '/clients/:clientId/anthropometry',
    requireRoles('trainer', 'client'),
    validate({ params: clientIdParam }),
    controller.listAnthropometry
  );
  router.post(
    '/clients/:clientId/anthropometry',
    requireRoles('trainer'),
    validate({ params: clientIdParam, body: createAnthropometrySchema }),
    controller.createAnthropometry
  );

  // Pruebas físicas (14 categorías + 5 patrones)
  router.get(
    '/clients/:clientId/physical-tests',
    requireRoles('trainer', 'client'),
    validate({ params: clientIdParam }),
    controller.listPhysicalTests
  );
  router.post(
    '/clients/:clientId/physical-tests',
    requireRoles('trainer'),
    validate({ params: clientIdParam, body: createPhysicalTestSchema }),
    controller.createPhysicalTest
  );

  // Catálogo global + privado ("🔒 Solo para ti") + Solicitar animación a SEM
  router.get('/exercises', requireRoles('trainer', 'client'), controller.listExercises);
  router.post(
    '/exercises/private',
    requireRoles('trainer'),
    validate({ body: createPrivateExerciseSchema }),
    controller.createPrivateExercise
  );
  router.post(
    '/animation-requests',
    requireRoles('trainer', 'client'),
    validate({ body: animationRequestSchema }),
    controller.requestAnimation
  );

  // Aprobación humana de mesociclo (ai_proposal -> approved_by_trainer; desbloquea Día 0)
  router.post(
    '/mesocycles/:id/approve',
    requireRoles('trainer'),
    validate({ params: idParam }),
    controller.approveMesocycle
  );

  return router;
}

module.exports = {
  createTrainerRouter,
};

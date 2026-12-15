const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createTrainerController } = require('../controllers/trainerController');
const { defaultExtendedOpsService } = require('../services/extendedOpsService');
const { PHYSICAL_TEST_CATEGORIES } = require('../services/biomechanicsService');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const clientIdParam = z.object({ clientId: uuidLike });
const callIdParam = z.object({ callId: uuidLike });
const noteParams = z.object({ clientId: uuidLike, noteId: uuidLike });
const idParam = z.object({ id: uuidLike });
// Ventana opcional para no traer todo el histórico de citas (ISO-8601).
const isoDateTime = z.string().datetime({ offset: true });
const appointmentsQuerySchema = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
});
const mesocycleIdParam = z.object({ mesocycleId: uuidLike });
const mesocycleWeekParams = z.object({ mesocycleId: uuidLike, weekId: uuidLike });
const optionalSex = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const norm = String(val).trim().toLowerCase();
    if (!norm) return null;
    if (norm === 'hombre' || norm === 'male' || norm === 'm') return 'male';
    if (norm === 'mujer' || norm === 'female' || norm === 'f') return 'female';
    return val;
  },
  z.enum(['male', 'female'], { message: 'El sexo solo puede ser Hombre o Mujer.' }).optional().nullable()
);

const optionalAge = z.preprocess(
  (val) => (val === '' || val === undefined || val === null ? null : val),
  z.coerce.number().int('La edad debe ser un número entero.').min(1, 'Edad inválida.').max(120, 'Edad inválida.').optional().nullable()
);

const optionalBirthDate = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)').optional().nullable()
);

const createTrainerClientSchema = z.object({
  fullName: z.string().trim().min(2, 'Nombre completo requerido').max(150),
  email: z.string().trim().email('Correo inválido').optional().or(z.literal('')),
  username: z.string().trim().max(150).optional(),
  contact: z.string().trim().max(150).optional(),
  phone: z.string().trim().max(40).optional(),
  cedula: z.string().trim().max(50).optional(),
  nationalId: z.string().trim().max(50).optional(),
  age: optionalAge,
  birthDate: optionalBirthDate,
  biologicalSex: optionalSex,
  emergencyPhone: z.string().trim().max(40).optional().nullable(),
  primaryGoal: z.string().trim().max(500).optional(),
  goalText: z.string().trim().max(500).optional(),
  temporaryPassword: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : typeof val === 'string' ? val.trim() : val),
    z.string().min(6, 'La contraseña temporal debe tener al menos 6 caracteres.').max(100).optional()
  ),
}).passthrough();

const appointmentSchema = z.object({
  clientProfileId: uuidLike,
  appointmentType: z.enum(['initial_evaluation', 'cycle_reevaluation', 'pr_test', 'virtual_checkin']).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  notes: z.string().max(2000).optional(),
});
const mesocycleDayParams = z.object({ mesocycleId: uuidLike, dayId: uuidLike });

const releaseQueueSchema = z
  .object({
    targetTrainerId: uuidLike.optional().nullable(),
  })
  .optional()
  .default({});

const completeQueueSchema = z
  .object({
    microStamp: z.string().trim().max(60).optional().nullable(),
    stamp: z.string().trim().max(60).optional().nullable(),
  })
  .optional()
  .default({});

const stampQueueSchema = z
  .object({
    microStamp: z.string().trim().min(1).max(60).optional(),
    stamp: z.string().trim().min(1).max(60).optional(),
  })
  .refine((data) => Boolean(data.microStamp || data.stamp), {
    message: 'microStamp es obligatorio.',
  });

const createMesocycleSchema = z.object({
  clientProfileId: uuidLike,
  title: z.string().trim().min(2).max(180),
  phase: z
    .enum(['adaptation', 'progression', 'strength_pr', 'ramp_return', 'maintenance'])
    .optional()
    .default('adaptation'),
  durationWeeks: z.coerce.number().int().min(1).max(12).optional().default(4),
  daysPerWeek: z.coerce.number().int().min(1).max(7).optional().default(3),
  goal: z.string().trim().max(500).optional(),
  approvalStatus: z.enum(['draft', 'ai_proposal']).optional().default('draft'),
});

const createWeekDaySchema = z.object({
  dayNumber: z.coerce.number().int().min(1).max(7).optional(),
  dayIndex: z.coerce.number().int().min(1).max(7).optional(),
  title: z.string().trim().min(1).max(180),
  focusLabel: z.string().trim().max(120).optional().nullable(),
  targetMuscleGroups: z.array(z.string().trim()).optional(),
});

const updateDayExerciseItemSchema = z.object({
  id: uuidLike.optional(),
  routineExerciseId: uuidLike.optional(),
  exerciseId: uuidLike,
  sortOrder: z.coerce.number().int().min(1).optional(),
  orderIndex: z.coerce.number().int().min(1).optional(),
  sets: z.coerce.number().int().min(1).max(20).optional().default(3),
  reps: z.union([z.string().trim().min(1).max(40), z.coerce.number().int().min(1)]).optional().default('10-12'),
  targetWeightKg: z.coerce.number().min(0).optional().nullable(),
  restSeconds: z.coerce.number().int().min(0).max(600).optional().nullable(),
  rir: z.coerce.number().int().min(0).max(5).optional().nullable(),
  trainerLocked: z.boolean().optional().default(false),
  whyNote: z.string().trim().max(1000).optional().nullable(),
  alternativeExerciseId: uuidLike.optional().nullable(),
});

const warmupProtocolItemSchema = z.object({
  id: z.string().trim().max(120).optional(),
  exerciseId: uuidLike.optional().nullable(),
  name: z.string().trim().min(1).max(180),
  sets: z.coerce.number().int().min(1).max(10).optional().default(2),
  reps: z.union([z.string().trim().min(1).max(40), z.coerce.number().int().min(1)]).optional().default('10'),
  cue: z.string().trim().max(500).optional().nullable(),
  primaryMuscle: z.string().trim().max(80).optional().nullable(),
  gifUrl: z.string().trim().max(500).optional().nullable(),
});

const updateMesocycleDaySchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  focusLabel: z.string().trim().max(120).optional().nullable(),
  exercises: z.array(updateDayExerciseItemSchema).optional(),
  warmupProtocol: z.array(warmupProtocolItemSchema).optional(),
});

const createPrivateNoteSchema = z.object({
  noteText: z.string().trim().min(1).max(5000),
  inputMethod: z.enum(['text', 'voice_dictation', 'quick_chip']).optional().default('text'),
});

const createInBodySchema = z.object({
  sourceMode: z.enum(['manual', 'ai_extracted_confirmed']).optional().default('manual'),
  sourceFileStoragePath: z.string().trim().max(500).optional(),
  fileBase64: z.string().min(8).optional(),
  declaredMimeType: z
    .enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    .optional(),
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

function createTrainerRouter({ biomechanicsService, routineService, trainerService, extendedOpsService = defaultExtendedOpsService } = {}) {
  const router = Router();
  const controller = createTrainerController(biomechanicsService, routineService, trainerService);

  router.use(authenticate);

  // Portal Entrenador (cola FIFO, piso en vivo, cartera de clientes, buzón IA/alertas y citas)
  router.get('/queue', requireRoles('trainer', 'company_admin'), controller.getQueue);
  router.post(
    '/queue/:callId/claim',
    requireRoles('trainer', 'company_admin'),
    validate({ params: callIdParam }),
    controller.claimQueueCall
  );
  router.post(
    '/queue/:callId/release',
    requireRoles('trainer', 'company_admin'),
    validate({ params: callIdParam, body: releaseQueueSchema }),
    controller.releaseQueueCall
  );
  router.post(
    '/queue/:callId/complete',
    requireRoles('trainer', 'company_admin'),
    validate({ params: callIdParam, body: completeQueueSchema }),
    controller.completeQueueCall
  );
  router.post(
    '/queue/:callId/stamp',
    requireRoles('trainer', 'company_admin'),
    validate({ params: callIdParam, body: stampQueueSchema }),
    controller.stampQueueCall
  );
  router.get('/floor/live', requireRoles('trainer', 'company_admin'), controller.getLiveFloor);
  router.get('/clients', requireRoles('trainer', 'company_admin'), controller.listClients);
  router.post(
    '/clients',
    requireRoles('trainer', 'company_admin'),
    validate({ body: createTrainerClientSchema }),
    controller.createClient
  );
  router.get(
    '/clients/:clientId/profile',
    requireRoles('trainer', 'company_admin'),
    validate({ params: clientIdParam }),
    controller.getClientProfile
  );
  router.patch(
    '/clients/:clientId',
    requireRoles('trainer', 'company_admin'),
    validate({
      params: clientIdParam,
      body: z.object({
        fullName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.').max(160).optional(),
        nationalId: z.string().trim().min(3, 'La cédula debe tener al menos 3 caracteres.').max(40).optional(),
        phone: z.string().trim().max(40).optional().nullable(),
        email: z.string().trim().email('Ingresa un correo electrónico válido.').max(200).optional(),
        age: optionalAge,
        birthDate: optionalBirthDate,
        biologicalSex: optionalSex,
        emergencyPhone: z.string().trim().max(40).optional().nullable(),
        primaryGoal: z.string().trim().max(500).optional().nullable(),
      }),
    }),
    async (req, res, next) => {
      try {
        const dato = await defaultExtendedOpsService.updateMemberDetails({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          requireIndependentForTrainer: true,
          ...req.body,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );
  router.delete(
    '/clients/:clientId',
    requireRoles('trainer', 'company_admin'),
    validate({ params: clientIdParam }),
    async (req, res, next) => {
      try {
        const dato = await defaultExtendedOpsService.deleteMember({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          requireIndependentForTrainer: true,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );
  router.get('/inbox', requireRoles('trainer', 'company_admin'), controller.getInbox);
  router.get(
    '/appointments',
    requireRoles('trainer', 'company_admin'),
    validate({ query: appointmentsQuerySchema }),
    controller.listAppointments
  );
  router.post('/appointments', requireRoles('trainer', 'company_admin'), validate({ body: appointmentSchema }), controller.createAppointment);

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

  // Mesociclos (consulta, creación manual/propuesta, días/ejercicios, aprobación y descarte)
  router.get(
    '/mesocycles/:mesocycleId',
    requireRoles('trainer'),
    validate({ params: mesocycleIdParam }),
    controller.getMesocycle
  );
  router.post(
    '/mesocycles',
    requireRoles('trainer'),
    validate({ body: createMesocycleSchema }),
    controller.createMesocycle
  );
  router.post(
    '/mesocycles/:mesocycleId/weeks/:weekId/days',
    requireRoles('trainer'),
    validate({ params: mesocycleWeekParams, body: createWeekDaySchema }),
    controller.addWeekDay
  );
  router.patch(
    '/mesocycles/:mesocycleId/days/:dayId',
    requireRoles('trainer'),
    validate({ params: mesocycleDayParams, body: updateMesocycleDaySchema }),
    controller.updateMesocycleDay
  );
  router.post(
    '/mesocycles/:mesocycleId/discard',
    requireRoles('trainer'),
    validate({ params: mesocycleIdParam }),
    controller.discardMesocycle
  );

  // Aprobación humana de mesociclo (ai_proposal -> approved_by_trainer; desbloquea Día 0)
  router.post(
    '/mesocycles/:id/approve',
    requireRoles('trainer'),
    validate({ params: idParam }),
    controller.approveMesocycle
  );

  // Pagos manuales de entrenador independiente (SIN IA)
  router.post(
    '/clients/:clientId/payments',
    requireRoles('trainer'),
    validate({
      params: clientIdParam,
      body: z.object({
        amount: z.coerce.number().min(0),
        currency: z.enum(['CRC', 'USD']).optional().default('CRC'),
        paymentMethod: z.enum(['sinpe', 'transfer', 'cash', 'card', 'other']).optional().default('sinpe'),
        periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        referenceCode: z.string().trim().max(100).optional(),
        notes: z.string().trim().max(1000).optional(),
      }),
    }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.createIndependentTrainerPayment({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          ...req.body,
        });
        res.status(201).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

module.exports = {
  createTrainerRouter,
};

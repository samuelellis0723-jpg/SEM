const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createClientController } = require('../controllers/clientController');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const idParam = z.object({ id: uuidLike });
const eventIdParam = z.object({ eventId: uuidLike });
const eventRsvpBodySchema = z
  .object({
    reserved: z.boolean().optional().default(true),
  })
  .optional()
  .default({ reserved: true });
const sessionIdParam = z.object({ sessionId: z.string().trim().min(1).max(120) });

const startSessionBodySchema = z.object({
  routineDayId: uuidLike.optional(),
});

const sessionSetLogSchema = z.object({
  routineExerciseId: z.string().min(1).optional(),
  dayItemId: z.string().min(1).optional(),
  exerciseId: z.string().min(1).optional(),
  executedExerciseId: z.string().min(1).optional(),
  setNumber: z.coerce.number().int().min(1).default(1),
  actualReps: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  completedReps: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  reps: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  actualWeightKg: z.coerce.number().min(0).optional().nullable(),
  confirmedWeightKg: z.coerce.number().min(0).optional().nullable(),
  weightKg: z.coerce.number().min(0).optional().nullable(),
  actualRpe: z.coerce.number().min(1).max(10).optional().nullable(),
  rpe: z.coerce.number().min(1).max(10).optional().nullable(),
  usedAlternative: z.boolean().optional(),
  loggedAt: z.string().optional(),
  clientSyncId: z.string().optional(),
});

const recordSessionSetsBodySchema = z.object({
  logs: z.array(sessionSetLogSchema).optional(),
  sets: z.array(sessionSetLogSchema).optional(),
});

const finishSessionBodySchema = z.object({
  physicalFeel: z.string().max(100).optional(),
  floorSupportRating: z.string().max(100).optional(),
  completedAt: z.string().optional(),
  rpe: z.coerce.number().min(1).max(10).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  satisfaction: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  sensationLevel: z.string().max(100).optional(),
  cardioTolerance: z.string().max(100).optional(),
  painReported: z.boolean().optional(),
  painLocation: z.string().max(200).optional().nullable(),
  painNotes: z.string().max(2000).optional().nullable(),
});

const updateSessionOrderBodySchema = z.object({
  orderedItemIds: z.array(z.string().min(1)).default([]),
});

const updateActiveExerciseBodySchema = z.object({
  routineExerciseId: z.string().min(1).optional(),
  activeRoutineExerciseId: z.string().min(1).optional(),
  itemId: z.string().min(1).optional(),
  exerciseId: z.string().min(1).optional(),
});

const syncSessionBodySchema = z.object({
  routineDayId: uuidLike,
  clientSyncId: uuidLike,
  customOrder: z.array(uuidLike).optional(),
  sets: z
    .array(
      z.object({
        routineExerciseId: uuidLike,
        executedExerciseId: uuidLike,
        setNumber: z.coerce.number().int().min(1),
        actualWeightKg: z.coerce.number().min(0).optional().nullable(),
        actualReps: z.coerce.number().int().min(0).optional().nullable(),
        actualRpe: z.coerce.number().min(1).max(10).optional().nullable(),
      })
    )
    .default([]),
});

const portabilityConsentSchema = z.object({
  consent: z.boolean(),
});
const absenceSchema = z.object({
  reasonType: z.enum(['travel', 'illness', 'schedule', 'other']).optional(),
  expectedDaysOff: z.coerce.number().int().min(1).max(90).optional(),
});

const trainerCallBodySchema = z.object({
  sessionId: uuidLike.optional().nullable(),
});

function createClientRouter({
  biomechanicsService,
  routineService,
  trainerService,
  receptionService,
} = {}) {
  const router = Router();
  const controller = createClientController(
    biomechanicsService,
    routineService,
    trainerService,
    receptionService
  );

  router.use(authenticate, requireRoles('client'));

  router.get('/home', controller.getHome);
  router.get('/events', controller.listEvents);
  router.post(
    '/events/:eventId/rsvp',
    validate({ params: eventIdParam, body: eventRsvpBodySchema }),
    controller.rsvpEvent
  );

  // Llamado en vivo al entrenador (cola FIFO de piso)
  router.post(
    '/trainer-calls',
    validate({ body: trainerCallBodySchema }),
    controller.createTrainerCall
  );
  router.get('/trainer-calls/active', controller.getActiveTrainerCall);
  router.delete('/trainer-calls/:id', validate({ params: idParam }), controller.cancelTrainerCall);

  // QR rotativo real de Entrada / Asistencia (HMAC, ventana de 60 s)
  router.get('/qr/entry', controller.getEntryQr);
  router.get('/workouts/today', controller.getTodayWorkout);
  router.post(
    '/workouts/sessions/start',
    validate({ body: startSessionBodySchema }),
    controller.startWorkoutSession
  );
  router.post(
    '/workouts/sessions/:sessionId/sets',
    validate({ params: sessionIdParam, body: recordSessionSetsBodySchema }),
    controller.recordSessionSets
  );
  router.post(
    '/workouts/sessions/:sessionId/finish',
    validate({ params: sessionIdParam, body: finishSessionBodySchema }),
    controller.finishWorkoutSession
  );
  router.patch(
    '/workouts/sessions/:sessionId/order',
    validate({ params: sessionIdParam, body: updateSessionOrderBodySchema }),
    controller.updateSessionOrder
  );
  router.patch(
    '/workouts/sessions/:sessionId/active-exercise',
    validate({ params: sessionIdParam, body: updateActiveExerciseBodySchema }),
    controller.updateSessionActiveExercise
  );
  router.get('/mesocycles/:id', validate({ params: idParam }), controller.getMesocycleById);

  // Bloqueo duro: el cliente jamás puede editar ejercicios/cargas base prescritas.
  router.patch('/mesocycles/:id/exercises', validate({ params: idParam }), controller.attemptEditBaseRoutine);

  // Sync offline idempotente vía client_sync_id
  router.post(
    '/sessions/sync',
    validate({ body: syncSessionBodySchema }),
    controller.syncOfflineSession
  );

  // Progreso del cliente (lista blanca sin notas privadas) + consentimiento portabilidad
  router.get('/progress', controller.getProgress);
  router.post('/absences', validate({ body: absenceSchema }), controller.reportAbsence);
  router.patch(
    '/portability-consent',
    validate({ body: portabilityConsentSchema }),
    controller.updatePortabilityConsent
  );

  return router;
}

module.exports = {
  createClientRouter,
};

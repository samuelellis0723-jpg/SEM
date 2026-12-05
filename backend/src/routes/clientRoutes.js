const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createClientController } = require('../controllers/clientController');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const idParam = z.object({ id: uuidLike });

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

function createClientRouter({ biomechanicsService, routineService } = {}) {
  const router = Router();
  const controller = createClientController(biomechanicsService, routineService);

  router.use(authenticate, requireRoles('client'));

  router.get('/workouts/today', controller.getTodayWorkout);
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

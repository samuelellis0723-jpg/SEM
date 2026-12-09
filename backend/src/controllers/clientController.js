const { defaultBiomechanicsService } = require('../services/biomechanicsService');
const { defaultRoutineService } = require('../services/routineService');
const { defaultTrainerService } = require('../services/trainerService');
const { defaultReceptionService } = require('../services/receptionService');

function createClientController(
  biomechanicsService = defaultBiomechanicsService,
  routineService = defaultRoutineService,
  trainerService = defaultTrainerService,
  receptionService = defaultReceptionService
) {
  return {
    async getHome(req, res, next) {
      try {
        const result = await routineService.getClientHome({ auth: req.auth });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listEvents(req, res, next) {
      try {
        const items = await routineService.listClientEvents({ auth: req.auth });
        res.status(200).json({ datos: items, dato: { items }, meta: { total: items.length } });
      } catch (err) {
        next(err);
      }
    },

    async rsvpEvent(req, res, next) {
      try {
        const result = await routineService.rsvpClientEvent({
          auth: req.auth,
          eventId: req.params.eventId,
          reserved: req.body?.reserved ?? true,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async getTodayWorkout(req, res, next) {
      try {
        const daysAbsentOverride =
          req.query.daysAbsent !== undefined ? Number(req.query.daysAbsent) : undefined;
        const routineDayId =
          typeof req.query.routineDayId === 'string' && req.query.routineDayId.trim()
            ? req.query.routineDayId.trim()
            : undefined;
        const result = await routineService.getClientTodayWorkout({
          auth: req.auth,
          daysAbsentOverride,
          routineDayId,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async startWorkoutSession(req, res, next) {
      try {
        const result = await routineService.startClientWorkoutSession({
          auth: req.auth,
          routineDayId: req.body?.routineDayId,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async recordSessionSets(req, res, next) {
      try {
        const logs = Array.isArray(req.body?.logs)
          ? req.body.logs
          : Array.isArray(req.body?.sets)
            ? req.body.sets
            : [];
        const result = await routineService.recordClientSessionSets({
          auth: req.auth,
          sessionId: req.params.sessionId,
          logs,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async finishWorkoutSession(req, res, next) {
      try {
        const result = await routineService.finishClientWorkoutSession({
          auth: req.auth,
          sessionId: req.params.sessionId,
          payload: req.body || {},
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async updateSessionOrder(req, res, next) {
      try {
        const result = await routineService.updateClientSessionOrder({
          auth: req.auth,
          sessionId: req.params.sessionId,
          orderedItemIds: req.body?.orderedItemIds || [],
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async updateSessionActiveExercise(req, res, next) {
      try {
        const routineExerciseId =
          req.body?.routineExerciseId ||
          req.body?.activeRoutineExerciseId ||
          req.body?.itemId ||
          req.body?.exerciseId ||
          null;
        const result = await routineService.updateClientSessionActiveExercise({
          auth: req.auth,
          sessionId: req.params.sessionId,
          routineExerciseId,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async createTrainerCall(req, res, next) {
      try {
        const result = await trainerService.createClientTrainerCall({
          auth: req.auth,
          sessionId: req.body?.sessionId || null,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async getActiveTrainerCall(req, res, next) {
      try {
        const result = await trainerService.getActiveClientTrainerCall({ auth: req.auth });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async cancelTrainerCall(req, res, next) {
      try {
        const result = await trainerService.cancelClientTrainerCall({
          auth: req.auth,
          callId: req.params.id,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async getEntryQr(req, res, next) {
      try {
        const result = await receptionService.generateEntryQr({ auth: req.auth });
        res.setHeader('Cache-Control', 'no-store, private');
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async getMesocycleById(req, res, next) {
      try {
        const result = await routineService.getClientMesocycleById({
          auth: req.auth,
          mesocycleId: req.params.id,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async attemptEditBaseRoutine(_req, _res, next) {
      try {
        routineService.rejectClientBaseRoutineEdit();
      } catch (err) {
        next(err);
      }
    },

    async syncOfflineSession(req, res, next) {
      try {
        const result = await routineService.syncOfflineSession({
          auth: req.auth,
          ...req.body,
        });
        res.status(result.deduplicated ? 200 : 201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async getProgress(req, res, next) {
      try {
        const result = await biomechanicsService.getClientProgressView({ auth: req.auth });
        res.setHeader('Cache-Control', 'no-store, private');
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async reportAbsence(req, res, next) {
      try {
        const result = await biomechanicsService.reportClientAbsence({ auth: req.auth, ...req.body });
        res.status(201).json({ dato: result });
      } catch (err) { next(err); }
    },

    async updatePortabilityConsent(req, res, next) {
      try {
        const result = await biomechanicsService.updatePortabilityConsent({
          auth: req.auth,
          consent: req.body.consent,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createClientController,
};

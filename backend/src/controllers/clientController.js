const { defaultBiomechanicsService } = require('../services/biomechanicsService');
const { defaultRoutineService } = require('../services/routineService');

function createClientController(
  biomechanicsService = defaultBiomechanicsService,
  routineService = defaultRoutineService
) {
  return {
    async getTodayWorkout(req, res, next) {
      try {
        const daysAbsentOverride =
          req.query.daysAbsent !== undefined ? Number(req.query.daysAbsent) : undefined;
        const result = await routineService.getClientTodayWorkout({
          auth: req.auth,
          daysAbsentOverride,
        });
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

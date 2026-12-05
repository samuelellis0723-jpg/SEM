const { defaultBiomechanicsService } = require('../services/biomechanicsService');
const { defaultRoutineService } = require('../services/routineService');

function createTrainerController(
  biomechanicsService = defaultBiomechanicsService,
  routineService = defaultRoutineService
) {
  return {
    // --- Notas privadas ---
    async listPrivateNotes(req, res, next) {
      try {
        const notes = await biomechanicsService.listPrivateNotes({
          auth: req.auth,
          clientProfileId: req.params.clientId,
        });
        res.status(200).json({ datos: notes, meta: { total: notes.length } });
      } catch (err) {
        next(err);
      }
    },

    async createPrivateNote(req, res, next) {
      try {
        const note = await biomechanicsService.createPrivateNote({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          noteText: req.body.noteText,
          inputMethod: req.body.inputMethod,
        });
        res.status(201).json({ dato: note });
      } catch (err) {
        next(err);
      }
    },

    async deletePrivateNote(req, res, next) {
      try {
        await biomechanicsService.deletePrivateNote({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          noteId: req.params.noteId,
        });
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    // --- InBody ---
    async listInBody(req, res, next) {
      try {
        const records = await biomechanicsService.listInBodyRecords({
          auth: req.auth,
          clientProfileId: req.params.clientId,
        });
        res.status(200).json({ datos: records, meta: { total: records.length } });
      } catch (err) {
        next(err);
      }
    },

    async createInBody(req, res, next) {
      try {
        const record = await biomechanicsService.createInBodyRecord({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          payload: req.body,
        });
        res.status(201).json({ dato: record });
      } catch (err) {
        next(err);
      }
    },

    // --- Progress Photos ---
    async uploadProgressPhoto(req, res, next) {
      try {
        const result = await biomechanicsService.uploadProgressPhoto({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          ...req.body,
        });
        res.setHeader('Cache-Control', 'no-store, private');
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listProgressPhotos(req, res, next) {
      try {
        const result = await biomechanicsService.listProgressPhotos({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          expiresInSec: req.query.expiresInSec ? Number(req.query.expiresInSec) : 180,
        });
        res.setHeader('Cache-Control', 'no-store, private');
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    // --- Anthropometry ---
    async listAnthropometry(req, res, next) {
      try {
        const records = await biomechanicsService.listAnthropometry({
          auth: req.auth,
          clientProfileId: req.params.clientId,
        });
        res.status(200).json({ datos: records, meta: { total: records.length } });
      } catch (err) {
        next(err);
      }
    },

    async createAnthropometry(req, res, next) {
      try {
        const record = await biomechanicsService.createAnthropometry({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          payload: req.body,
        });
        res.status(201).json({ dato: record });
      } catch (err) {
        next(err);
      }
    },

    // --- Physical Tests ---
    async listPhysicalTests(req, res, next) {
      try {
        const records = await biomechanicsService.listPhysicalTests({
          auth: req.auth,
          clientProfileId: req.params.clientId,
        });
        res.status(200).json({ datos: records, meta: { total: records.length } });
      } catch (err) {
        next(err);
      }
    },

    async createPhysicalTest(req, res, next) {
      try {
        const record = await biomechanicsService.createPhysicalTest({
          auth: req.auth,
          clientProfileId: req.params.clientId,
          payload: req.body,
        });
        res.status(201).json({ dato: record });
      } catch (err) {
        next(err);
      }
    },

    // --- Catálogo y Mesociclos ---
    async listExercises(req, res, next) {
      try {
        const exercises = await routineService.listExercises({
          auth: req.auth,
          scope: req.query.scope,
          muscleGroup: req.query.muscleGroup,
          search: req.query.search,
        });
        res.status(200).json({ datos: exercises, meta: { total: exercises.length } });
      } catch (err) {
        next(err);
      }
    },

    async createPrivateExercise(req, res, next) {
      try {
        const result = await routineService.createPrivateExercise({
          auth: req.auth,
          payload: req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async requestAnimation(req, res, next) {
      try {
        const result = await routineService.createAnimationRequest({
          auth: req.auth,
          privateExerciseId: req.body.privateExerciseId,
          technicalNotes: req.body.technicalNotes,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async approveMesocycle(req, res, next) {
      try {
        const result = await routineService.approveMesocycle({
          auth: req.auth,
          mesocycleId: req.params.id,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createTrainerController,
};

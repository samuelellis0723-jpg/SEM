const { defaultBiomechanicsService } = require('../services/biomechanicsService');
const { defaultRoutineService } = require('../services/routineService');
const { defaultTrainerService } = require('../services/trainerService');

function createTrainerController(
  biomechanicsService = defaultBiomechanicsService,
  routineService = defaultRoutineService,
  trainerService = defaultTrainerService
) {
  return {
    // --- Portal Entrenador: Cola FIFO, Piso en vivo, Clientes, Buzón y Citas ---
    async getQueue(req, res, next) {
      try {
        const items = await trainerService.getQueue({ auth: req.auth });
        res.status(200).json({ datos: items, dato: { items }, meta: { total: items.length } });
      } catch (err) {
        next(err);
      }
    },

    async getLiveFloor(req, res, next) {
      try {
        const result = await trainerService.getLiveFloor({ auth: req.auth });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listClients(req, res, next) {
      try {
        const items = await trainerService.listClients({ auth: req.auth });
        res.status(200).json({ datos: items, dato: { items }, meta: { total: items.length } });
      } catch (err) {
        next(err);
      }
    },

    async createClient(req, res, next) {
      try {
        const created = await trainerService.createClient({
          auth: req.auth,
          payload: req.body,
        });
        res.status(201).json({ dato: created });
      } catch (err) {
        next(err);
      }
    },

    async getClientProfile(req, res, next) {
      try {
        const profile = await trainerService.getClientProfile({
          auth: req.auth,
          clientId: req.params.clientId,
        });
        res.status(200).json({ dato: profile });
      } catch (err) {
        next(err);
      }
    },

    async claimQueueCall(req, res, next) {
      try {
        const call = await trainerService.claimQueueCall({
          auth: req.auth,
          callId: req.params.callId,
        });
        res.status(200).json({ dato: call });
      } catch (err) {
        next(err);
      }
    },

    async releaseQueueCall(req, res, next) {
      try {
        const call = await trainerService.releaseQueueCall({
          auth: req.auth,
          callId: req.params.callId,
          targetTrainerId: req.body?.targetTrainerId,
        });
        res.status(200).json({ dato: call });
      } catch (err) {
        next(err);
      }
    },

    async completeQueueCall(req, res, next) {
      try {
        const call = await trainerService.completeQueueCall({
          auth: req.auth,
          callId: req.params.callId,
          microStamp: req.body?.microStamp ?? req.body?.stamp,
        });
        res.status(200).json({ dato: call });
      } catch (err) {
        next(err);
      }
    },

    async stampQueueCall(req, res, next) {
      try {
        const call = await trainerService.stampQueueCall({
          auth: req.auth,
          callId: req.params.callId,
          microStamp: req.body?.microStamp ?? req.body?.stamp,
        });
        res.status(200).json({ dato: call });
      } catch (err) {
        next(err);
      }
    },

    async getInbox(req, res, next) {
      try {
        const items = await trainerService.getInbox({ auth: req.auth });
        res.status(200).json({ datos: items, dato: { items }, meta: { total: items.length } });
      } catch (err) {
        next(err);
      }
    },

    async listAppointments(req, res, next) {
      try {
        const items = await trainerService.listAppointments({
          auth: req.auth,
          from: req.query.from || null,
          to: req.query.to || null,
        });
        res.status(200).json({ datos: items, dato: { items }, meta: { total: items.length } });
      } catch (err) {
        next(err);
      }
    },

    async createAppointment(req, res, next) {
      try {
        const item = await trainerService.createAppointment({ auth: req.auth, payload: req.body });
        res.status(201).json({ dato: item });
      } catch (err) { next(err); }
    },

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
          expiresInSec: req.query.expiresInSec ? Number(req.query.expiresInSec) : 180,
        });
        res.setHeader('Cache-Control', 'no-store, private');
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
          muscleGroup: req.query.muscleGroup || req.query.muscle,
          search: req.query.search || req.query.q,
        });
        res.status(200).json({
          datos: exercises,
          dato: { items: exercises },
          meta: { total: exercises.length },
        });
      } catch (err) {
        next(err);
      }
    },

    async getMesocycle(req, res, next) {
      try {
        const mesocycle = await routineService.getTrainerMesocycleById({
          auth: req.auth,
          mesocycleId: req.params.mesocycleId,
        });
        res.status(200).json({ dato: mesocycle });
      } catch (err) {
        next(err);
      }
    },

    async createMesocycle(req, res, next) {
      try {
        const mesocycle = await routineService.createTrainerMesocycle({
          auth: req.auth,
          payload: req.body,
        });
        res.status(201).json({ dato: mesocycle });
      } catch (err) {
        next(err);
      }
    },

    async addWeekDay(req, res, next) {
      try {
        const day = await routineService.addWeekDay({
          auth: req.auth,
          mesocycleId: req.params.mesocycleId,
          weekId: req.params.weekId,
          payload: req.body,
        });
        res.status(201).json({ dato: day });
      } catch (err) {
        next(err);
      }
    },

    async updateMesocycleDay(req, res, next) {
      try {
        const day = await routineService.updateMesocycleDay({
          auth: req.auth,
          mesocycleId: req.params.mesocycleId,
          dayId: req.params.dayId,
          payload: req.body,
        });
        res.status(200).json({ dato: day });
      } catch (err) {
        next(err);
      }
    },

    async discardMesocycle(req, res, next) {
      try {
        const result = await routineService.discardMesocycle({
          auth: req.auth,
          mesocycleId: req.params.mesocycleId,
        });
        res.status(200).json({ dato: result });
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

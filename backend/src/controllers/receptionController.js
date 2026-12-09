const { defaultReceptionService } = require('../services/receptionService');

function createReceptionController(receptionService = defaultReceptionService) {
  return {
    async checkIn(req, res, next) {
      try {
        const result = await receptionService.checkIn({
          auth: req.auth,
          method: req.body.method,
          qrToken: req.body.qrToken,
          nationalId: req.body.nationalId,
          biometricExternalId: req.body.biometricExternalId,
          clientProfileId: req.body.clientProfileId,
          branchId: req.body.branchId,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async createDayPass(req, res, next) {
      try {
        const result = await receptionService.createDayPass({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async createManualPayment(req, res, next) {
      try {
        const result = await receptionService.createManualPayment({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createReceptionController,
};

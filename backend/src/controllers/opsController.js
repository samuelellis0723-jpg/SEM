const { defaultPushService } = require('../services/pushService');

function createOpsController(pushService = defaultPushService) {
  return {
    async getVapidPublicKey(_req, res, next) {
      try {
        const dato =
          typeof pushService.getVapidPublicKey === 'function'
            ? pushService.getVapidPublicKey()
            : { publicKey: null, configured: false };
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    },

    async subscribePush(req, res, next) {
      try {
        const sub = await pushService.subscribe({
          auth: req.auth,
          endpoint: req.body.endpoint,
          keys: req.body.keys,
          deviceLabel: req.body.deviceLabel,
        });
        res.status(201).json({ dato: sub });
      } catch (err) {
        next(err);
      }
    },

    async createAppointment(req, res, next) {
      try {
        const created = await pushService.createAppointment({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: created });
      } catch (err) {
        next(err);
      }
    },

    async getBusySlots(req, res, next) {
      try {
        const slots = await pushService.getOpaqueBusySlots({
          auth: req.auth,
          trainerUserId: req.query.trainerUserId || req.auth.userId,
          from: req.query.from,
          to: req.query.to,
        });
        res.status(200).json({ datos: slots, meta: { total: slots.length } });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createOpsController,
};

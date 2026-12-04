const { defaultSuperAdminService } = require('../services/superAdminService');

function createSuperAdminController(superAdminService = defaultSuperAdminService) {
  return {
    async listConcierge(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const rows = await superAdminService.listConciergeRequests({
          auth: req.auth,
          status: q.status,
          requestType: q.requestType,
          limit: q.limit,
        });
        res.status(200).json({ datos: rows, meta: { total: rows.length } });
      } catch (err) {
        next(err);
      }
    },

    async updateConciergeStatus(req, res, next) {
      try {
        const result = await superAdminService.updateConciergeStatus({
          auth: req.auth,
          id: req.params.id,
          status: req.body.status,
          notes: req.body.notes,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async previewTenantBrand(req, res, next) {
      try {
        const result = await superAdminService.previewTenantBrand({
          auth: req.auth,
          tenantId: req.params.id,
          primaryHex: req.body.primaryHex,
          themeMode: req.body.themeMode,
          autoAdjust: req.body.autoAdjust,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async updateTenantBrand(req, res, next) {
      try {
        const result = await superAdminService.updateTenantBrand({
          auth: req.auth,
          tenantId: req.params.id,
          primaryHex: req.body.primaryHex,
          themeMode: req.body.themeMode,
          autoAdjust: req.body.autoAdjust,
          logoStoragePath: req.body.logoStoragePath,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async approveTenant(req, res, next) {
      try {
        const result = await superAdminService.approveTenant({
          auth: req.auth,
          tenantId: req.params.id,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async updateTenantStatus(req, res, next) {
      try {
        const result = await superAdminService.updateTenantStatus({
          auth: req.auth,
          tenantId: req.params.id,
          status: req.body.status,
          reason: req.body.reason,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listTenants(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const rows = await superAdminService.listTenants({
          auth: req.auth,
          status: q.status,
          tenantType: q.tenantType,
        });
        res.status(200).json({ datos: rows, meta: { total: rows.length, paymentsAiCostUsd: 0 } });
      } catch (err) {
        next(err);
      }
    },

    async listAnimationRequests(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const rows = await superAdminService.listAnimationRequests({
          auth: req.auth,
          status: q.status,
        });
        res.status(200).json({ datos: rows, meta: { total: rows.length } });
      } catch (err) {
        next(err);
      }
    },

    async publishAnimationRequest(req, res, next) {
      try {
        const result = await superAdminService.publishAnimationRequest({
          auth: req.auth,
          id: req.params.id,
          payload: req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async rejectAnimationRequest(req, res, next) {
      try {
        const result = await superAdminService.rejectAnimationRequest({
          auth: req.auth,
          id: req.params.id,
          reason: req.body.reason,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createSuperAdminController,
};

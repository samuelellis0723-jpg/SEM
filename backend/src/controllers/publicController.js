const { defaultSuperAdminService } = require('../services/superAdminService');
const { dispatchConciergeWebhook } = require('../routes/integrationRoutes');

function createPublicController(superAdminService = defaultSuperAdminService) {
  return {
    async createConciergeRequest(req, res, next) {
      try {
        const created = await superAdminService.createConciergeRequest(req.body);
        dispatchConciergeWebhook(created).catch(() => {});
        res.status(201).json({ dato: created });
      } catch (err) {
        next(err);
      }
    },

    async getTenantTheme(req, res, next) {
      try {
        const theme = await superAdminService.getTenantPublicTheme(req.params.slug);
        res.status(200).json({ dato: theme });
      } catch (err) {
        next(err);
      }
    },

    async getTenantManifest(req, res, next) {
      try {
        const manifest = await superAdminService.getTenantManifest(req.params.slug);
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.status(200).send(JSON.stringify(manifest));
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createPublicController,
};

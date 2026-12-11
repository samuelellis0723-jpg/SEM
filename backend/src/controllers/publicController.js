const { env } = require('../config/env');
const { defaultSuperAdminService } = require('../services/superAdminService');
const { defaultEmailService } = require('../services/emailService');
const { dispatchConciergeWebhook } = require('../routes/integrationRoutes');

function createPublicController(
  superAdminService = defaultSuperAdminService,
  emailService = defaultEmailService
) {
  return {
    async createConciergeRequest(req, res, next) {
      try {
        const created = await superAdminService.createConciergeRequest(req.body);
        const notifyTo = env.SEED_SUPER_ADMIN_EMAIL || 'samuel@sem.fit';
        emailService
          .sendEmail({
            to: notifyTo,
            subject: `[SEM Concierge] Nueva solicitud: ${created.organization_name || created.contact_name || 'Prospecto'}`,
            text: `Nueva solicitud Concierge en SEM: ${created.contact_name} (${created.contact_email}) — Sedes estimadas: ${created.estimated_branches || 1}.`,
            metadata: { type: 'concierge_lead_alert', requestId: created.id },
          })
          .catch(() => {});
        dispatchConciergeWebhook(created).catch(() => {});
        res.status(201).json({ dato: created });
      } catch (err) {
        next(err);
      }
    },

    async getTenantTheme(req, res, next) {
      try {
        const theme = await superAdminService.getTenantPublicTheme(req.params.slug);
        // Tema público y casi estático: cacheable brevemente (los errores 403/404 no se cachean).
        res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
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

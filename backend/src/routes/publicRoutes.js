const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { createRateLimiter } = require('../middlewares/rateLimit');
const { createPublicController } = require('../controllers/publicController');
const { defaultExchangeRateService } = require('../services/exchangeRateService');

const conciergeRequestBodySchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== 'object') return raw;
  const applicantType = String(raw.applicantType || '').trim().toLowerCase();
  const mappedRequestType =
    raw.requestType ||
    (applicantType === 'independent' || applicantType === 'trainer'
      ? 'independent_trainer'
      : 'gym_b2b');
  return {
    ...raw,
    requestType: mappedRequestType,
    contactEmail: raw.contactEmail ?? raw.email,
    contactPhone: raw.contactPhone ?? raw.phoneWhatsapp ?? raw.phone,
    organizationName: raw.organizationName ?? raw.businessName,
    estimatedBranches: raw.estimatedBranches ?? raw.branchesCount,
  };
}, z.object({
  requestType: z.enum(['gym_b2b', 'independent_trainer']).default('gym_b2b'),
  contactName: z.string().trim().min(2, 'Nombre de contacto requerido').max(150),
  contactEmail: z.string().trim().email('Correo electrónico inválido'),
  contactPhone: z.string().trim().max(40).optional(),
  organizationName: z.string().trim().max(150).optional(),
  estimatedBranches: z.coerce.number().int().min(1).max(200).optional().default(1),
  estimatedClients: z.coerce.number().int().min(0).max(500000).optional(),
  notes: z.string().trim().max(2000).optional(),
}));

const slugParamsSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug inválido'),
});

function createPublicRouter({ superAdminService, exchangeRateService = defaultExchangeRateService, rateLimiters = {} } = {}) {
  const router = Router();
  const controller = createPublicController(superAdminService);

  const conciergeLimiter =
    rateLimiters.concierge ||
    createRateLimiter({
      windowMs: 15 * 60 * 1000,
      maxAttempts: 20,
      keyGenerator: (req) => `concierge:${req.ip || 'unknown'}`,
    });

  router.post(
    '/concierge-requests',
    conciergeLimiter,
    validate({ body: conciergeRequestBodySchema }),
    controller.createConciergeRequest
  );

  router.get(
    '/tenants/:slug/theme',
    validate({ params: slugParamsSchema }),
    controller.getTenantTheme
  );

  router.get('/exchange-rate', async (_req, res, next) => {
    try {
      const dato = await exchangeRateService.getUsdToCrcRate();
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = {
  createPublicRouter,
  slugParamsSchema,
};

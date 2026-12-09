const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireSuperAdmin } = require('../middlewares/auth');
const { createSuperAdminController } = require('../controllers/superAdminController');
const { defaultExtendedOpsService } = require('../services/extendedOpsService');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const tenantIdOrSlugLike = z
  .string()
  .trim()
  .min(2, 'Identificador de tenant inválido')
  .max(80)
  .regex(/^[a-z0-9-]+$/i, 'UUID o slug inválido');

const idParamSchema = z.object({ id: uuidLike });
const tenantParamSchema = z.object({ id: tenantIdOrSlugLike });

const conciergeStatusBodySchema = z.object({
  status: z.enum(['pending', 'contacting', 'brand_configuring', 'approved', 'rejected']),
  notes: z.string().trim().max(2000).optional(),
});

const brandPreviewBodySchema = z.object({
  primaryHex: z.string().trim().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Color HEX inválido'),
  themeMode: z.enum(['light', 'dark']).default('light'),
  autoAdjust: z.boolean().default(true),
});

const brandUpdateBodySchema = z.object({
  primaryHex: z.string().trim().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Color HEX inválido'),
  themeMode: z.enum(['light', 'dark']).default('light'),
  autoAdjust: z.boolean().default(false),
  logoStoragePath: z.string().trim().max(500).optional(),
});

const tenantStatusBodySchema = z.object({
  status: z.enum(['active', 'suspended', 'rejected']),
  reason: z.string().trim().max(1000).optional(),
});

const publishAnimationBodySchema = z.object({
  nameEs: z.string().trim().min(2).max(160).optional(),
  nameEn: z.string().trim().min(2).max(160).optional(),
  primaryMuscleGroup: z.string().trim().min(2).max(80).optional(),
  secondaryMuscles: z.array(z.string().trim()).optional(),
  movementPattern: z
    .enum([
      'push_horizontal',
      'push_vertical',
      'pull_horizontal',
      'pull_vertical',
      'knee_dominant',
      'hip_hinge',
      'core_stability',
      'cardio',
      'mobility_corrective',
      'isolation',
    ])
    .optional(),
  equipmentType: z.string().trim().min(2).max(80).optional(),
  gifStoragePath: z.string().trim().max(500).optional(),
  contraindications: z.array(z.string().trim()).optional(),
});

const rejectAnimationBodySchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

function createSuperAdminRouter({ superAdminService, extendedOpsService = defaultExtendedOpsService } = {}) {
  const router = Router();
  const controller = createSuperAdminController(superAdminService);

  // Toda la consola "Nosotros" exige estrictamente PLATFORM_SUPER_ADMIN.
  router.use(authenticate, requireSuperAdmin);

  router.get('/concierge', controller.listConcierge);
  router.patch(
    '/concierge/:id/status',
    validate({ params: idParamSchema, body: conciergeStatusBodySchema }),
    controller.updateConciergeStatus
  );

  router.post(
    '/tenants/:id/brand/preview',
    validate({ params: tenantParamSchema, body: brandPreviewBodySchema }),
    controller.previewTenantBrand
  );
  router.put(
    '/tenants/:id/brand',
    validate({ params: tenantParamSchema, body: brandUpdateBodySchema }),
    controller.updateTenantBrand
  );

  router.post(
    '/tenants/:id/approve',
    validate({ params: tenantParamSchema }),
    controller.approveTenant
  );
  router.patch(
    '/tenants/:id/status',
    validate({ params: tenantParamSchema, body: tenantStatusBodySchema }),
    controller.updateTenantStatus
  );
  router.get('/dashboard', async (_req, res, next) => {
    try {
      const dato = await extendedOpsService.getSuperAdminDashboard();
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tenants/:id', validate({ params: tenantParamSchema }), async (req, res, next) => {
    try {
      const dato = await extendedOpsService.getSuperAdminTenantById(req.params.id);
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/tenants/:id/ai-quota',
    validate({ params: tenantParamSchema, body: z.object({ dailyLimit: z.coerce.number().int().min(1).max(100000) }) }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateSuperAdminTenantAiQuota({
          idOrSlug: req.params.id,
          dailyLimit: req.body.dailyLimit,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/tenants', controller.listTenants);

  router.get('/animation-requests', controller.listAnimationRequests);
  router.post(
    '/animation-requests/:id/publish',
    validate({ params: idParamSchema, body: publishAnimationBodySchema }),
    controller.publishAnimationRequest
  );
  router.post(
    '/animation-requests/:id/reject',
    validate({ params: idParamSchema, body: rejectAnimationBodySchema }),
    controller.rejectAnimationRequest
  );

  return router;
}

module.exports = {
  createSuperAdminRouter,
};

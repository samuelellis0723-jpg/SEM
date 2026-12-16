const path = require('path');
const { Router } = require('express');
const multer = require('multer');
const { z } = require('zod');

const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

const ALLOWED_RESEARCH_EXTENSIONS = new Set([
  '.pdf',
  '.md',
  '.markdown',
  '.txt',
  '.pptx',
  '.csv',
  '.json',
]);

const ALLOWED_RESEARCH_MIME_TYPES = new Set([
  'application/pdf',
  'text/markdown',
  'text/x-markdown',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/json',
  'text/json',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/octet-stream',
]);

const researchUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(String(file?.originalname || '')).toLowerCase();
    const mime = String(file?.mimetype || '').toLowerCase();
    const extAllowed = ALLOWED_RESEARCH_EXTENSIONS.has(ext);
    const mimeAllowed = !mime || ALLOWED_RESEARCH_MIME_TYPES.has(mime);

    if (!extAllowed || !mimeAllowed) {
      return cb(
        new ErrorAplicacion({
          statusCode: 422,
          codigo: ERROR_CODES.VALIDACION_FALLIDA,
          mensaje:
            'Tipo de archivo no permitido. Usa únicamente PDF, Markdown (.md), texto (.txt), PPTX, CSV o JSON.',
        })
      );
    }
    return cb(null, true);
  },
});

function handleResearchFileUpload(req, res, next) {
  researchUpload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof ErrorAplicacion) return next(err);
    if (err.name === 'MulterError') {
      const isTooLarge = err.code === 'LIMIT_FILE_SIZE';
      return next(
        new ErrorAplicacion({
          statusCode: isTooLarge ? 413 : 422,
          codigo: ERROR_CODES.VALIDACION_FALLIDA,
          mensaje: isTooLarge
            ? 'El archivo excede el tamaño máximo permitido (15 MB).'
            : `Error al cargar archivo: ${err.message}`,
        })
      );
    }
    return next(err);
  });
}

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

const discoverProspectsBodySchema = z.object({
  prospectType: z.enum(['all', 'gym_b2b', 'independent_coach']).optional().default('all'),
  city: z.string().trim().min(2).max(80).optional().default('San José'),
  country: z.string().trim().min(2).max(80).optional().default('Costa Rica'),
  niche: z.string().trim().max(240).optional(),
  count: z.coerce.number().int().min(1).max(6).optional().default(3),
});

const updateProspectBodySchema = z.object({
  stage: z.enum(['discovered', 'contacted', 'demo', 'converted', 'discarded']).optional(),
  aiDraftMessage: z.string().trim().max(2000).optional(),
  contactEmail: z.string().trim().max(160).nullable().optional(),
  contactWhatsapp: z.string().trim().max(40).nullable().optional(),
});

const updateResearchBodySchema = z.object({
  reviewStatus: z.enum(['pending', 'published', 'discarded']).optional(),
  isActiveInPrescription: z.boolean().optional(),
  title: z.string().trim().min(3).max(260).optional(),
  summaryMarkdown: z.string().trim().min(10).max(15000).optional(),
  prescriptionNotes: z.string().trim().max(4000).optional(),
  pathologyTags: z.array(z.string().trim()).optional(),
  muscleGroups: z.array(z.string().trim()).optional(),
});

const researchTagsFieldSchema = z
  .union([
    z.array(z.string().trim().min(1).max(80)).max(30),
    z
      .string()
      .max(1000)
      .transform((raw) =>
        raw
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 30)
      ),
  ])
  .optional()
  .default([]);

const uploadResearchBodySchema = z.object({
  url: z
    .string()
    .trim()
    .max(2048)
    .refine(
      (value) => !value || /^https?:\/\/.+/i.test(value),
      'La URL debe iniciar con http:// o https://'
    )
    .optional(),
  rawText: z.string().trim().max(100_000).optional(),
  title: z.string().trim().max(260).optional(),
  pathologyTags: researchTagsFieldSchema,
  muscleGroups: researchTagsFieldSchema,
});

const memoryChatBodySchema = z.object({
  question: z.string().trim().min(2).max(2000),
  sourceIds: z.array(uuidLike).optional(),
});

const createTenantBodySchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(60).optional(),
  tenantType: z.enum(['gym_b2b', 'independent']).optional().default('gym_b2b'),
  currency: z.enum(['CRC', 'USD']).optional().default('CRC'),
  branchQuota: z.coerce.number().int().min(1).max(50).optional().default(1),
  graceDays: z.coerce.number().int().min(0).max(3).optional().default(3),
  branchName: z.string().trim().min(2).max(120).optional(),
  ownerFullName: z.string().trim().min(2).max(160).optional(),
  ownerEmail: z.string().trim().email('Correo electrónico inválido').optional(),
  ownerPhone: z.string().trim().max(40).optional(),
  ownerPassword: z.string().min(8, 'Mínimo 8 caracteres').max(128).optional().or(z.literal('')),
  sendWelcomeEmail: z.boolean().optional().default(true),
});

const globalExerciseBodySchema = z.object({
  nameEs: z.string().trim().min(2).max(160),
  nameEn: z.string().trim().min(2).max(160).optional(),
  primaryMuscleGroup: z.string().trim().min(2).max(80),
  movementPattern: z.enum([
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
  ]),
  equipmentType: z.string().trim().min(2).max(80).optional().default('bodyweight'),
  difficultyLevel: z.enum(['beginner', 'intermediate', 'advanced']).optional().default('intermediate'),
  gifStoragePath: z.string().trim().max(500).nullable().optional(),
  contraindications: z.array(z.string().trim()).optional(),
});

const updateGlobalExerciseBodySchema = globalExerciseBodySchema.partial();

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
  router.get('/dashboard', async (req, res, next) => {
    try {
      const range = ['30d', '90d', '1y'].includes(req.query.range) ? req.query.range : '30d';
      const dato = await extendedOpsService.getSuperAdminDashboard({ range });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  // Prospección IA (buscador de gimnasios y coaches)
  router.get('/prospects', async (req, res, next) => {
    try {
      const dato = await extendedOpsService.listSuperAdminProspects({
        type: req.query.type,
        city: req.query.city,
        stage: req.query.stage,
        search: req.query.search,
      });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/prospects/discover',
    validate({ body: discoverProspectsBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.discoverSuperAdminProspects({
          auth: req.auth,
          userId: req.auth?.userId,
          ...req.body,
        });
        res.status(201).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/prospects/:id',
    validate({ params: idParamSchema, body: updateProspectBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateSuperAdminProspect({
          id: req.params.id,
          ...req.body,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  // IA Investigadora (curaduría, carga de fuentes NotebookLM y chat con memoria agéntica)
  router.get('/research', async (req, res, next) => {
    try {
      const dato = await extendedOpsService.listSuperAdminResearch({
        status: req.query.status,
        topic: req.query.topic,
      });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/research/upload',
    handleResearchFileUpload,
    validate({ body: uploadResearchBodySchema }),
    async (req, res, next) => {
      try {
        if (!req.file && !req.body.url && !req.body.rawText) {
          throw new ErrorAplicacion({
            statusCode: 422,
            codigo: ERROR_CODES.VALIDACION_FALLIDA,
            mensaje: 'Debes adjuntar un archivo, una URL o texto clínico para indexar.',
          });
        }
        const dato = await extendedOpsService.uploadSuperAdminResearchSource({
          file: req.file || null,
          url: req.body.url || null,
          rawText: req.body.rawText || null,
          title: req.body.title || null,
          pathologyTags: req.body.pathologyTags,
          muscleGroups: req.body.muscleGroups,
        });
        res.status(201).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/research/chat',
    validate({ body: memoryChatBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.chatWithAgenticMemory({
          auth: req.auth,
          question: req.body.question,
          sourceIds: req.body.sourceIds,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/research/:id',
    validate({ params: idParamSchema, body: updateResearchBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateSuperAdminResearch({
          id: req.params.id,
          userId: req.auth?.userId,
          ...req.body,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  // Creación directa de Tenant desde Consola Super-Admin
  router.post(
    '/tenants',
    validate({ body: createTenantBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.createSuperAdminTenant(req.body);
        res.status(201).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/tenants/:id/resend-invite',
    validate({ params: tenantParamSchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.resendSuperAdminTenantInvite({ idOrSlug: req.params.id });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    '/tenants/:id',
    validate({ params: tenantParamSchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.archiveSuperAdminTenant({ idOrSlug: req.params.id });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  // Catálogo Global de Ejercicios y Animaciones
  router.get('/exercises', async (req, res, next) => {
    try {
      const dato = await extendedOpsService.listGlobalExercises({
        pattern: req.query.pattern,
        search: req.query.search,
      });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/exercises',
    validate({ body: globalExerciseBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.createGlobalExercise(req.body);
        res.status(201).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/exercises/:id',
    validate({ params: idParamSchema, body: updateGlobalExerciseBodySchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateGlobalExercise({
          id: req.params.id,
          ...req.body,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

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
    validate({
      params: tenantParamSchema,
      body: z
        .object({
          dailyLimit: z.coerce.number().int().min(1).max(100000).optional(),
          monthlyTokenLimit: z.coerce.number().int().min(1000).max(500_000_000).optional(),
          branchId: z.string().trim().min(1).max(80).optional(),
        })
        .refine(
          (val) => val.dailyLimit !== undefined || val.monthlyTokenLimit !== undefined,
          'Debes indicar dailyLimit o monthlyTokenLimit.'
        ),
    }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateSuperAdminTenantAiQuota({
          idOrSlug: req.params.id,
          dailyLimit: req.body.dailyLimit,
          monthlyTokenLimit: req.body.monthlyTokenLimit,
          branchId: req.body.branchId,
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

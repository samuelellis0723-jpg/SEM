const { Router } = require('express');
const { z } = require('zod');

const { env } = require('../config/env');
const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles, requireSuperAdmin } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/rateLimit');
const { createAiController } = require('../controllers/aiController');
const { defaultRoutineService } = require('../services/routineService');
const {
  defaultScientificResearchAgent,
  defaultBiomechanicalRagAgent,
  defaultRetentionAnalystAgent,
} = require('../services/agents');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const generateRoutineSchema = z.object({
  clientProfileId: uuidLike,
  title: z.string().trim().max(180).optional(),
  phase: z.enum(['adaptation', 'progression', 'strength_pr', 'ramp_return', 'maintenance']).optional(),
  durationWeeks: z.coerce.number().int().min(1).max(12).optional().default(4),
  daysPerWeek: z.coerce.number().int().min(1).max(6).optional().default(3),
  goalText: z.string().trim().max(1500).optional(),
  trainerDirective: z.string().trim().max(1500).optional(),
  medicalFlags: z.any().optional(),
  jointFlags: z.any().optional(),
  anthropometry: z.record(z.string(), z.any()).optional(),
  catalog: z.array(z.record(z.string(), z.any())).optional(),
  // Campos detectables para auditoría estricta de privacidad
  trainerPrivateNotes: z.any().optional(),
  progressPhotos: z.any().optional(),
});

const copilotChatSchema = z.object({
  message: z.string().trim().min(1, 'El mensaje al Copiloto IA es obligatorio').max(3000),
  mode: z.enum(['quick_feedback', 'restructure_block']).optional().default('quick_feedback'),
  stream: z.boolean().optional().default(false),
  previousExercises: z.array(z.record(z.string(), z.any())).optional().default([]),
  clientProfileId: uuidLike.optional(),
  mesocycleId: z.string().optional(),
  trainerPrivateNotes: z.any().optional(),
});

const readaptRoutineSchema = z.object({
  triggeredByTrainerClick: z.boolean(),
  daysAbsent: z.coerce.number().int().min(1).max(365).default(21),
  previousExercises: z.array(z.record(z.string(), z.any())).optional().default([]),
  trainerNotes: z.string().trim().max(1500).optional(),
});

const importExcelSchema = z.object({
  rows: z.array(z.record(z.string(), z.any())).min(1),
  catalog: z.array(z.record(z.string(), z.any())).optional(),
});

const extractInBodySchema = z.object({
  rawText: z.string().trim().min(5).max(20000).optional(),
  imageBase64: z
    .string()
    .min(16)
    .max(1_800_000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'La imagen InBody debe estar codificada en Base64.')
    .optional(),
  imageMediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
}).refine(
  (data) => Boolean(data.rawText || (data.imageBase64 && data.imageMediaType)),
  { message: 'Envía texto o una imagen InBody válida.' }
);

const extractBrandPdfSchema = z.object({
  pdfText: z.string().trim().min(5).max(50000),
  brandName: z.string().trim().max(160).optional(),
});

const researchIngestSchema = z.object({
  topic: z.string().trim().min(3).max(300).default('resistance training biomechanics'),
  pathologyTags: z.array(z.string().trim()).optional().default([]),
  muscleGroups: z.array(z.string().trim()).optional().default([]),
  documents: z.array(z.record(z.string(), z.any())).optional().default([]),
  persist: z.boolean().optional().default(true),
});

const ragBiomechanicsSchema = z.object({
  question: z.string().trim().min(3, 'Escribe una pregunta biomecánica o clínica').max(2000),
  clientContext: z.record(z.string(), z.any()).optional().default({}),
});

const retentionBriefSchema = z.object({
  totalClients: z.coerce.number().int().min(0).optional(),
  active7d: z.coerce.number().int().min(0).optional(),
  absent21dPlus: z.coerce.number().int().min(0).optional(),
  graceMembers: z.coerce.number().int().min(0).optional(),
  openMachineReports: z.coerce.number().int().min(0).optional(),
});

function createAiRouter({
  routineService = defaultRoutineService,
  scientificResearchAgent = defaultScientificResearchAgent,
  biomechanicalRagAgent = defaultBiomechanicalRagAgent,
  retentionAnalystAgent = defaultRetentionAnalystAgent,
  config = env,
  rateLimiters = {},
} = {}) {
  const router = Router();
  const controller = createAiController(routineService);

  const aiRateLimiter =
    rateLimiters.ai ||
    createRateLimiter({
      windowMs: 60 * 1000,
      maxAttempts: 10,
      keyGenerator: (req) =>
        `ai:${req.auth?.tenantId || 'platform'}:${req.auth?.userId || req.ip || 'unknown'}`,
      mensaje: 'Has excedido el límite de 10 solicitudes de IA por minuto.',
    });

  async function enforceTenantDailyQuota(req, _res, next) {
    try {
      if (typeof routineService?.assertAiDailyQuota === 'function') {
        await routineService.assertAiDailyQuota(req.auth, {
          dailyLimitOverride: config?.AI_DAILY_TENANT_LIMIT,
        });
      }
      next();
    } catch (err) {
      next(err);
    }
  }

  router.use(authenticate);
  router.use(aiRateLimiter);
  router.use(enforceTenantDailyQuota);

  // 1. Generar rutina inicial (Sonnet + prefiltro + candado anti-null -> ai_proposal)
  router.post(
    '/routines/generate',
    requireRoles('trainer'),
    validate({ body: generateRoutineSchema }),
    controller.generateRoutine
  );

  // 2. Copiloto bajo demanda (Haiku/Sonnet, respeta candados 🔒, JSON y SSE)
  router.post(
    '/copilot/chat',
    requireRoles('trainer'),
    validate({ body: copilotChatSchema }),
    controller.copilotChat
  );

  // 3. Readaptación por ausencia >= 21 días (Sonnet + Diff, exige triggeredByTrainerClick === true)
  router.post(
    '/routines/readapt',
    requireRoles('trainer'),
    validate({ body: readaptRoutineSchema }),
    controller.readaptRoutine
  );

  // 4. Importar rutina Excel (Haiku)
  router.post(
    '/routines/import-excel',
    requireRoles('trainer'),
    validate({ body: importExcelSchema }),
    controller.importExcelRoutine
  );

  // 5. Extracción InBody opcional (Haiku, requiresHumanConfirmation: true)
  router.post(
    '/inbody/extract',
    requireRoles('trainer', 'client'),
    validate({ body: extractInBodySchema }),
    controller.extractInBody
  );

  // 6. Extracción de PDF de Libro de Marca (Sonnet, estrictamente PLATFORM_SUPER_ADMIN)
  router.post(
    '/brand/extract-pdf',
    requireSuperAdmin,
    validate({ body: extractBrandPdfSchema }),
    controller.extractBrandPdf
  );

  // 7. Agente Investigador Científico Automatizado (PubMed, Europe PMC, OpenAlex, Semantic Scholar, BJSM)
  router.post(
    '/research/ingest',
    requireSuperAdmin,
    validate({ body: researchIngestSchema }),
    async (req, res, next) => {
      try {
        const dato = await scientificResearchAgent.ingestResearch({
          ...req.body,
          auth: req.auth,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  // 8. Agente RAG Biomecánico y Científico (citas verificables, solo informativo)
  router.post(
    '/rag/biomechanics',
    requireRoles('trainer', 'client', 'company_admin'),
    validate({ body: ragBiomechanicsSchema }),
    async (req, res, next) => {
      try {
        const dato = await biomechanicalRagAgent.answerQuestion({
          question: req.body.question,
          clientContext: req.body.clientContext,
          auth: req.auth,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  // 9. Agente Analista de Retención y Adherencia (agregados anónimos sin PII)
  router.post(
    '/analytics/retention-brief',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: retentionBriefSchema }),
    async (req, res, next) => {
      try {
        const dato = await retentionAnalystAgent.generateRetentionBrief({
          metrics: req.body,
          auth: req.auth,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

module.exports = {
  createAiRouter,
};

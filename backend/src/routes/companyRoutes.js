const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const {
  authenticate,
  requireRoles,
  requireKioskOrRoles,
} = require('../middlewares/auth');
const { createCompanyController } = require('../controllers/companyController');
const { defaultExtendedOpsService } = require('../services/extendedOpsService');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const idParamSchema = z.object({ id: uuidLike });
const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(30).optional(),
  address: z.string().trim().max(300).optional(),
  timezone: z.string().trim().max(80).optional(),
  isPrimary: z.boolean().optional(),
});

const optionalDateOnly = z
  .string()
  .regex(dateOnlyRegex, 'Fecha inválida (YYYY-MM-DD)')
  .optional()
  .nullable();

const optionalBirthDate = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  optionalDateOnly
);

const optionalSex = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const norm = String(val).trim().toLowerCase();
    if (!norm) return null;
    if (norm === 'hombre' || norm === 'male' || norm === 'm') return 'male';
    if (norm === 'mujer' || norm === 'female' || norm === 'f') return 'female';
    return val;
  },
  z.enum(['male', 'female'], { message: 'El sexo solo puede ser Hombre o Mujer.' }).optional().nullable()
);

const optionalAge = z.preprocess(
  (val) => (val === '' || val === undefined || val === null ? null : val),
  z.coerce.number().int('La edad debe ser un número entero.').min(1, 'Edad inválida.').max(120, 'Edad inválida.').optional().nullable()
);

const createMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160),
    nationalId: z.string().trim().min(3).max(40).optional(),
    cedula: z.string().trim().min(3).max(40).optional(),
    phone: z.string().trim().max(40).optional().nullable(),
    email: z.string().trim().email('Correo electrónico inválido').max(200),
    age: optionalAge,
    birthDate: optionalBirthDate,
    biologicalSex: optionalSex,
    emergencyPhone: z.string().trim().max(40).optional().nullable(),
    branchId: uuidLike.optional().nullable(),
    assignedTrainerId: uuidLike.optional().nullable(),
    membershipEndsAt: optionalDateOnly,
    validUntil: optionalDateOnly,
    membershipExpiresAt: optionalDateOnly,
    periodEnd: optionalDateOnly,
    paymentStatus: z.enum(['up_to_date', 'in_grace', 'overdue']).optional().default('up_to_date'),
    temporaryPassword: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? undefined : typeof val === 'string' ? val.trim() : val),
      z.string().min(8, 'La contraseña temporal debe tener al menos 8 caracteres.').max(100).optional()
    ),
  })
  .refine((data) => Boolean(data.nationalId || data.cedula), {
    message: 'nationalId es obligatorio.',
    path: ['nationalId'],
  });

const membersImportPreviewSchema = z
  .object({
    branchId: uuidLike.optional(),
    csv: z.string().min(1).optional(),
    rows: z.array(z.record(z.string(), z.any())).min(1).optional(),
  })
  .refine((data) => Boolean(data.csv || (data.rows && data.rows.length > 0)), {
    message: 'Debe proporcionar csv o rows para previsualizar la importación.',
  });

const membersImportCommitSchema = z
  .object({
    previewId: z.string().min(5).optional(),
    branchId: uuidLike.optional(),
    csv: z.string().min(1).optional(),
    rows: z.array(z.record(z.string(), z.any())).min(1).optional(),
  })
  .refine((data) => Boolean(data.previewId || data.csv || (data.rows && data.rows.length > 0)), {
    message: 'Debe proporcionar previewId, csv o rows para confirmar la importación.',
  });

const createPaymentSchema = z.object({
  clientProfileId: uuidLike,
  branchId: uuidLike.optional(),
  amount: z.coerce.number().min(0),
  currency: z.enum(['CRC', 'USD']),
  paymentMethod: z.enum(['sinpe', 'transfer', 'cash', 'card', 'other']),
  periodStart: z.string().regex(dateOnlyRegex, 'Fecha inválida (YYYY-MM-DD)'),
  periodEnd: z.string().regex(dateOnlyRegex, 'Fecha inválida (YYYY-MM-DD)'),
  graceDaysOverride: z.coerce.number().int().min(1).max(3).optional(),
  referenceCode: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(1000).optional(),
  recordType: z.enum(['membership', 'day_pass', 'adjustment']).optional(),
});

const voidPaymentSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});

const createMachineReportSchema = z.object({
  branchId: uuidLike.optional(),
  machineKey: z.string().trim().min(2).max(100),
  machineName: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  relatedExerciseIds: z.array(uuidLike).optional(),
});

const updateMachineReportStatusSchema = z.object({
  status: z.enum(['reported', 'in_repair', 'operational']),
});

const submitInboxSchema = z.object({
  branchId: uuidLike.optional(),
  category: z.enum(['service_comment', 'suggestion', 'anonymous_conduct_report']),
  isAnonymous: z.boolean().optional(),
  is_anonymous: z.boolean().optional(),
  subject: z.string().trim().max(200).optional(),
  message: z.string().trim().min(5, 'El mensaje debe tener al menos 5 caracteres').max(3000),
});

const createEventSchema = z.object({
  branchId: uuidLike.optional().nullable(),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().min(3).max(3000),
  eventType: z.enum(['event', 'promo', 'challenge', 'schedule_notice']),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10).optional().nullable(),
  bannerStoragePath: z.string().trim().max(500).optional(),
});

const reassignPortfolioSchema = z.object({
  fromTrainerId: uuidLike,
  toTrainerId: uuidLike,
  mode: z.enum(['permanent', 'temporary']),
  clientProfileIds: z.array(uuidLike).optional(),
  endsAt: z.string().min(10).optional(),
});

function createCompanyRouter({ companyService, extendedOpsService = defaultExtendedOpsService } = {}) {
  const router = Router();
  const controller = createCompanyController(companyService);

  router.use(authenticate);

  // Clientes administrativos y Staff
  router.get('/members', requireRoles('company_admin', 'branch_manager'), controller.listMembers);
  router.post(
    '/members',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: createMemberSchema }),
    controller.createMember
  );
  router.get('/staff', requireRoles('company_admin', 'branch_manager'), controller.listStaff);

  // Sedes (multi-sede)
  router.get('/branches', requireRoles('company_admin', 'branch_manager'), controller.listBranches);
  router.post(
    '/branches',
    requireRoles('company_admin'),
    validate({ body: createBranchSchema }),
    controller.createBranch
  );

  // Importación masiva de miembros (CSV/JSON + protección Formula Injection)
  router.post(
    '/members/import/preview',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: membersImportPreviewSchema }),
    controller.previewMembersImport
  );
  router.post(
    '/members/import/commit',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: membersImportCommitSchema }),
    controller.commitMembersImport
  );

  // Pagos 100 % manuales SIN IA (finanzas globales bloqueadas 403 para kiosk:reception)
  router.get('/payments', requireRoles('company_admin', 'branch_manager'), controller.listPayments);
  router.post(
    '/payments',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: createPaymentSchema }),
    controller.createPayment
  );
  router.patch(
    '/payments/:id/void',
    requireRoles('company_admin', 'branch_manager'),
    validate({ params: idParamSchema, body: voidPaymentSchema }),
    controller.voidPayment
  );

  // Reportes de máquinas (agrupación anti-spam + voto +1)
  router.get(
    '/machines/reports',
    requireKioskOrRoles('company_admin', 'branch_manager', 'trainer'),
    controller.listMachineReports
  );
  router.post(
    '/machines/reports',
    requireKioskOrRoles('company_admin', 'branch_manager', 'trainer', 'client'),
    validate({ body: createMachineReportSchema }),
    controller.createOrVoteMachineReport
  );
  router.patch(
    '/machines/reports/:id/status',
    requireRoles('company_admin', 'branch_manager'),
    validate({ params: idParamSchema, body: updateMachineReportStatusSchema }),
    controller.updateMachineReportStatus
  );

  // Buzón Empresa y Denuncias Anónimas
  router.post(
    '/inbox',
    requireRoles('client', 'trainer', 'branch_manager', 'company_admin', 'receptionist'),
    validate({ body: submitInboxSchema }),
    controller.submitInboxMessage
  );
  router.get(
    '/inbox/anonymous',
    requireRoles('company_admin'),
    controller.listAnonymousInbox
  );

  // Eventos y Reasignación de cartera
  router.get(
    '/events',
    requireKioskOrRoles('company_admin', 'branch_manager', 'trainer', 'client'),
    controller.listEvents
  );
  router.post(
    '/events',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: createEventSchema }),
    controller.createEvent
  );
  router.post(
    '/staff/reassign-portfolio',
    requireRoles('company_admin', 'branch_manager'),
    validate({ body: reassignPortfolioSchema }),
    controller.reassignStaffPortfolio
  );

  // Endpoints complementarios E2E (sedes, PIN, staff, gracia, analítica, máquinas, buzón y eventos)
  router.patch(
    '/branches/:id',
    requireRoles('company_admin'),
    validate({
      params: idParamSchema,
      body: z.object({
        name: z.string().trim().min(2).max(120).optional(),
        address: z.string().trim().max(300).optional(),
        timezone: z.string().trim().max(80).optional(),
        isActive: z.boolean().optional(),
      }),
    }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateBranch({ auth: req.auth, branchId: req.params.id, ...req.body });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.put(
    '/branches/:id/reception-pin',
    requireRoles('company_admin', 'branch_manager'),
    validate({ params: idParamSchema, body: z.object({ pin: z.string().regex(/^\d{4}$/, 'PIN debe tener 4 dígitos') }) }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.setReceptionPin({ auth: req.auth, branchId: req.params.id, pin: req.body.pin });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/staff',
    requireRoles('company_admin', 'branch_manager'),
    validate({
      body: z.object({
        fullName: z.string().trim().min(2, 'El nombre completo debe tener al menos 2 caracteres.').max(150),
        email: z.string().trim().email('Ingresa un correo electrónico válido.'),
        role: z.enum(['company_admin', 'branch_manager', 'receptionist', 'trainer']),
        branchId: z.preprocess(
          (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
          uuidLike.optional().nullable()
        ),
        temporaryPassword: z.preprocess(
          (val) => (typeof val === 'string' && val.trim() === '' ? undefined : typeof val === 'string' ? val.trim() : val),
          z.string().min(8, 'La contraseña temporal debe tener al menos 8 caracteres.').optional()
        ),
      }),
    }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.createStaffMember({ auth: req.auth, ...req.body });
        res.status(201).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/members/:id/trainer',
    requireRoles('company_admin', 'branch_manager'),
    validate({
      params: idParamSchema,
      body: z.object({
        trainerId: uuidLike.nullable(),
      }),
    }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.assignMemberTrainer({
          auth: req.auth,
          clientProfileId: req.params.id,
          trainerId: req.body.trainerId,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/members/:id',
    requireRoles('company_admin', 'branch_manager', 'receptionist'),
    validate({
      params: idParamSchema,
      body: z.object({
        fullName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.').max(160).optional(),
        nationalId: z.string().trim().min(3, 'La cédula debe tener al menos 3 caracteres.').max(40).optional(),
        phone: z.string().trim().max(40).optional().nullable(),
        email: z.string().trim().email('Ingresa un correo electrónico válido.').max(200).optional(),
        age: optionalAge,
        birthDate: optionalBirthDate,
        biologicalSex: optionalSex,
        emergencyPhone: z.string().trim().max(40).optional().nullable(),
        assignedTrainerId: z.preprocess(
          (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
          uuidLike.optional().nullable()
        ),
        primaryGoal: z.string().trim().max(500).optional().nullable(),
      }),
    }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateMemberDetails({
          auth: req.auth,
          clientProfileId: req.params.id,
          ...req.body,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    '/members/:id',
    requireRoles('company_admin', 'branch_manager', 'receptionist'),
    validate({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.deleteMember({
          auth: req.auth,
          clientProfileId: req.params.id,
        });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/settings/grace-days',
    requireRoles('company_admin'),
    validate({ body: z.object({ graceDays: z.coerce.number().int().min(1).max(3) }) }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateGraceDays({ auth: req.auth, graceDays: req.body.graceDays });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/analytics/saturation', requireRoles('company_admin', 'branch_manager'), async (req, res, next) => {
    try {
      const dato = await extendedOpsService.getSaturationAnalytics({ auth: req.auth, branchId: req.query.branchId });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.get('/analytics/retention', requireRoles('company_admin', 'branch_manager'), async (req, res, next) => {
    try {
      const dato = await extendedOpsService.getRetentionAnalytics({ auth: req.auth });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  router.get('/machines', requireKioskOrRoles('company_admin', 'branch_manager', 'trainer'), async (req, res, next) => {
    try {
      const datos = await extendedOpsService.listMachines({ auth: req.auth, branchId: req.query.branchId });
      res.status(200).json({ datos, meta: { total: datos.length } });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/feedback/:id/status',
    requireRoles('company_admin'),
    validate({ params: idParamSchema, body: z.object({ status: z.enum(['open', 'in_review', 'resolved', 'archived']) }) }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.updateFeedbackStatus({ auth: req.auth, feedbackId: req.params.id, status: req.body.status });
        res.status(200).json({ dato });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete('/events/:id', requireRoles('company_admin', 'branch_manager'), validate({ params: idParamSchema }), async (req, res, next) => {
    try {
      const dato = await extendedOpsService.deleteEvent({ auth: req.auth, eventId: req.params.id });
      res.status(200).json({ dato });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = {
  createCompanyRouter,
};

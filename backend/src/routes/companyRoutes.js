const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const {
  authenticate,
  requireRoles,
  requireKioskOrRoles,
} = require('../middlewares/auth');
const { createCompanyController } = require('../controllers/companyController');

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

const createMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160),
    nationalId: z.string().trim().min(3).max(40).optional(),
    cedula: z.string().trim().min(3).max(40).optional(),
    phone: z.string().trim().max(40).optional().nullable(),
    email: z.string().trim().email('Correo electrónico inválido').max(200),
    branchId: uuidLike.optional().nullable(),
    assignedTrainerId: uuidLike.optional().nullable(),
    membershipEndsAt: optionalDateOnly,
    validUntil: optionalDateOnly,
    membershipExpiresAt: optionalDateOnly,
    periodEnd: optionalDateOnly,
    paymentStatus: z.enum(['up_to_date', 'in_grace', 'overdue']).optional().default('up_to_date'),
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

function createCompanyRouter({ companyService } = {}) {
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

  return router;
}

module.exports = {
  createCompanyRouter,
};

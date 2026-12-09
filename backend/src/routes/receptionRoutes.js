const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireKioskOrRoles } = require('../middlewares/auth');
const { createReceptionController } = require('../controllers/receptionController');
const { defaultExtendedOpsService } = require('../services/extendedOpsService');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

const checkInBodySchema = z
  .object({
    method: z.enum(['qr_hmac', 'national_id', 'fingerprint_adapter', 'trainer_scanner']),
    qrToken: z.string().min(5).optional(),
    nationalId: z.string().trim().min(4).max(30).optional(),
    biometricExternalId: z.string().trim().min(2).max(120).optional(),
    clientProfileId: uuidLike.optional(),
    branchId: uuidLike.optional(),
  })
  .refine(
    (data) => {
      if (data.method === 'qr_hmac') return Boolean(data.qrToken);
      if (data.method === 'national_id') return Boolean(data.nationalId);
      if (data.method === 'fingerprint_adapter') return Boolean(data.biometricExternalId);
      if (data.method === 'trainer_scanner') return Boolean(data.clientProfileId || data.nationalId);
      return false;
    },
    {
      message: 'Falta el credencial correspondiente al método de check-in seleccionado.',
    }
  );

const dayPassBodySchema = z.object({
  clientProfileId: uuidLike,
  branchId: uuidLike.optional(),
  amount: z.coerce.number().min(0).optional().default(0),
  currency: z.enum(['CRC', 'USD']).optional().default('CRC'),
  paymentMethod: z.enum(['sinpe', 'transfer', 'cash', 'card', 'other']).optional().default('cash'),
  notes: z.string().trim().max(500).optional(),
});

const manualPaymentBodySchema = z.object({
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
});

function createReceptionRouter({ receptionService, extendedOpsService = defaultExtendedOpsService } = {}) {
  const router = Router();
  const controller = createReceptionController(receptionService);

  router.use(authenticate);

  router.post(
    '/check-in',
    requireKioskOrRoles('company_admin', 'branch_manager', 'receptionist', 'trainer'),
    validate({ body: checkInBodySchema }),
    controller.checkIn
  );

  router.post(
    '/day-pass',
    requireKioskOrRoles('company_admin', 'branch_manager', 'receptionist'),
    validate({ body: dayPassBodySchema }),
    controller.createDayPass
  );

  router.post(
    '/manual-payment',
    requireKioskOrRoles('company_admin', 'branch_manager', 'receptionist'),
    validate({ body: manualPaymentBodySchema }),
    controller.createManualPayment
  );

  router.post(
    '/access/check-out',
    requireKioskOrRoles('company_admin', 'branch_manager', 'receptionist', 'trainer'),
    validate({ body: z.object({ presenceSessionId: uuidLike }) }),
    async (req, res, next) => {
      try {
        const dato = await extendedOpsService.receptionCheckOut({
          auth: req.auth,
          presenceSessionId: req.body.presenceSessionId,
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
  createReceptionRouter,
};

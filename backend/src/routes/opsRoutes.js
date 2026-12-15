const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createOpsController } = require('../controllers/opsController');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const subscribePushSchema = z.object({
  endpoint: z.string().trim().min(10).max(2048),
  keys: z.object({
    p256dh: z.string().min(10),
    auth: z.string().min(6),
  }),
  deviceLabel: z.string().trim().max(120).optional(),
});

const createAppointmentSchema = z.object({
  trainerUserId: uuidLike,
  clientProfileId: uuidLike,
  branchId: uuidLike.optional(),
  appointmentType: z.enum(['initial_evaluation', 'cycle_reevaluation', 'pr_test', 'virtual_checkin']),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10),
  notes: z.string().trim().max(1000).optional(),
});

function createPushRouter({ pushService } = {}) {
  const router = Router();
  const controller = createOpsController(pushService);

  router.use(authenticate);

  router.post(
    '/subscribe',
    requireRoles('company_admin', 'branch_manager', 'trainer', 'client'),
    validate({ body: subscribePushSchema }),
    controller.subscribePush
  );

  return router;
}

function createNotificationsRouter({ pushService } = {}) {
  const router = Router();
  const controller = createOpsController(pushService);

  router.use(authenticate);

  router.get(
    '/vapid-public-key',
    requireRoles(
      'platform_super_admin',
      'company_admin',
      'branch_manager',
      'receptionist',
      'trainer',
      'client'
    ),
    controller.getVapidPublicKey
  );

  router.post(
    '/push-subscriptions',
    requireRoles('company_admin', 'branch_manager', 'trainer', 'client'),
    validate({ body: subscribePushSchema }),
    controller.subscribePush
  );

  return router;
}

function createAppointmentsRouter({ pushService } = {}) {
  const router = Router();
  const controller = createOpsController(pushService);

  router.use(authenticate);

  router.post(
    '/',
    requireRoles('trainer', 'company_admin', 'branch_manager', 'receptionist'),
    validate({ body: createAppointmentSchema }),
    controller.createAppointment
  );

  router.get(
    '/busy-slots',
    requireRoles('trainer', 'client', 'company_admin', 'branch_manager'),
    controller.getBusySlots
  );

  return router;
}

module.exports = {
  createPushRouter,
  createNotificationsRouter,
  createAppointmentsRouter,
};

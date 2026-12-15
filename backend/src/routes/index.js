const { Router } = require('express');

const { authenticate } = require('../middlewares/auth');
const { createTrainerController } = require('../controllers/trainerController');
const { createAuthRouter } = require('./authRoutes');
const { createPublicRouter } = require('./publicRoutes');
const { createSuperAdminRouter } = require('./superAdminRoutes');
const { createCompanyRouter } = require('./companyRoutes');
const { createReceptionRouter } = require('./receptionRoutes');
const { createTrainerRouter } = require('./trainerRoutes');
const { createClientRouter } = require('./clientRoutes');
const { createAiRouter } = require('./aiRoutes');
const {
  createPushRouter,
  createNotificationsRouter,
  createAppointmentsRouter,
} = require('./opsRoutes');
const { createChatRouter } = require('./chatRoutes');
const { createIntegrationRouter } = require('./integrationRoutes');

function createApiV1Router(deps = {}) {
  const router = Router();
  const catalogController = createTrainerController(
    deps.biomechanicsService,
    deps.routineService,
    deps.trainerService
  );

  router.use('/auth', createAuthRouter(deps));
  router.use('/public', createPublicRouter(deps));
  router.use('/super-admin', createSuperAdminRouter(deps));
  router.use('/company', createCompanyRouter(deps));
  router.use('/reception', createReceptionRouter(deps));
  router.use('/trainer', createTrainerRouter(deps));
  router.get('/exercises', authenticate, catalogController.listExercises);
  router.use('/client', createClientRouter(deps));
  router.use('/ai', createAiRouter(deps));
  router.use('/push', createPushRouter(deps));
  router.use('/notifications', createNotificationsRouter(deps));
  router.use('/appointments', createAppointmentsRouter(deps));
  router.use('/chat', createChatRouter(deps));
  router.use('/integrations', createIntegrationRouter(deps));

  return router;
}

const apiV1Router = createApiV1Router();

module.exports = {
  apiV1Router,
  createApiV1Router,
};

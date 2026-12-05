const { Router } = require('express');

const { createAuthRouter } = require('./authRoutes');
const { createPublicRouter } = require('./publicRoutes');
const { createSuperAdminRouter } = require('./superAdminRoutes');
const { createCompanyRouter } = require('./companyRoutes');
const { createReceptionRouter } = require('./receptionRoutes');
const { createTrainerRouter } = require('./trainerRoutes');
const { createClientRouter } = require('./clientRoutes');
const { createAiRouter } = require('./aiRoutes');
const { createPushRouter, createAppointmentsRouter } = require('./opsRoutes');

function createApiV1Router(deps = {}) {
  const router = Router();

  router.use('/auth', createAuthRouter(deps));
  router.use('/public', createPublicRouter(deps));
  router.use('/super-admin', createSuperAdminRouter(deps));
  router.use('/company', createCompanyRouter(deps));
  router.use('/reception', createReceptionRouter(deps));
  router.use('/trainer', createTrainerRouter(deps));
  router.use('/client', createClientRouter(deps));
  router.use('/ai', createAiRouter(deps));
  router.use('/push', createPushRouter(deps));
  router.use('/appointments', createAppointmentsRouter(deps));

  return router;
}

const apiV1Router = createApiV1Router();

module.exports = {
  apiV1Router,
  createApiV1Router,
};

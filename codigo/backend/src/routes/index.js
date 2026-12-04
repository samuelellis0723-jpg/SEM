const { Router } = require('express');

const { createAuthRouter } = require('./authRoutes');
const { createPublicRouter } = require('./publicRoutes');
const { createSuperAdminRouter } = require('./superAdminRoutes');
const { createCompanyRouter } = require('./companyRoutes');
const { createReceptionRouter } = require('./receptionRoutes');

function createApiV1Router(deps = {}) {
  const router = Router();

  router.use('/auth', createAuthRouter(deps));
  router.use('/public', createPublicRouter(deps));
  router.use('/super-admin', createSuperAdminRouter(deps));
  router.use('/company', createCompanyRouter(deps));
  router.use('/reception', createReceptionRouter(deps));

  return router;
}

const apiV1Router = createApiV1Router();

module.exports = {
  apiV1Router,
  createApiV1Router,
};

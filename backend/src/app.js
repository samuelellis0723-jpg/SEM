const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const { env } = require('./config/env');
const { createApiV1Router } = require('./routes');
const { createPublicController } = require('./controllers/publicController');
const { slugParamsSchema } = require('./routes/publicRoutes');
const { validate } = require('./middlewares/validate');
const { notFoundHandler, errorHandler } = require('./utils/errors');

function createApp(config = env, deps = {}) {
  const app = express();

  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const incomingId = req.get('x-request-id');
    req.requestId =
      incomingId && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 64)
        : `req_${crypto.randomUUID()}`;
    res.setHeader('X-Request-Id', req.requestId);
    next();
  });

  app.use(helmet());

  const allowedOrigins = new Set(config.FRONTEND_ORIGINS || []);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'sem-backend',
      mockAiMode: Boolean(config.MOCK_AI_MODE),
    });
  });

  const publicController = createPublicController(deps.superAdminService);
  app.get(
    '/g/:slug/manifest.webmanifest',
    validate({ params: slugParamsSchema }),
    publicController.getTenantManifest
  );

  app.use('/api/v1', createApiV1Router({ ...deps, config }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = {
  app,
  createApp,
};

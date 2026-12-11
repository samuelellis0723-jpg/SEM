const crypto = require('crypto');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const { env } = require('./config/env');
const { createApiV1Router } = require('./routes');
const { createPublicController } = require('./controllers/publicController');
const { slugParamsSchema } = require('./routes/publicRoutes');
const { validate } = require('./middlewares/validate');
const {
  buildAllowedOriginsSet,
  createOriginProtectionMiddleware,
} = require('./middlewares/auth');
const { notFoundHandler, errorHandler } = require('./utils/errors');

function extractOrigin(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    return new URL(rawUrl.trim()).origin;
  } catch {
    return null;
  }
}

function toWsOrigin(origin) {
  if (!origin) return null;
  if (origin.startsWith('https://')) return `wss://${origin.slice(8)}`;
  if (origin.startsWith('http://')) return `ws://${origin.slice(7)}`;
  return null;
}

function buildHelmetCspDirectives(config = env) {
  const supabaseOrigin = extractOrigin(config?.SUPABASE_URL);
  const publicApiOrigin = extractOrigin(config?.PUBLIC_API_URL);
  const wsOrigin = toWsOrigin(publicApiOrigin);

  const imgSrc = ["'self'", 'data:', 'blob:'];
  const mediaSrc = ["'self'", 'blob:'];
  const connectSrc = ["'self'"];

  if (supabaseOrigin) {
    imgSrc.push(supabaseOrigin);
    mediaSrc.push(supabaseOrigin);
    connectSrc.push(supabaseOrigin);
  }
  if (wsOrigin) {
    connectSrc.push(wsOrigin);
  }

  return {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc,
    mediaSrc,
    connectSrc,
    fontSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    frameAncestors: ["'none'"],
  };
}

function createApp(config = env, deps = {}) {
  const app = express();
  const isProduction = Boolean(config?.IS_PRODUCTION || config?.NODE_ENV === 'production');

  app.disable('x-powered-by');
  if (isProduction) {
    app.set('trust proxy', 1);
  }

  app.use((req, res, next) => {
    const incomingId = req.get('x-request-id');
    req.requestId =
      incomingId && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 64)
        : `req_${crypto.randomUUID()}`;
    res.setHeader('X-Request-Id', req.requestId);
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: buildHelmetCspDirectives(config),
      },
    })
  );

  const allowedOrigins = buildAllowedOriginsSet(config);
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
  app.use(createOriginProtectionMiddleware(config));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'sem-backend',
      mockAiMode: Boolean(config.MOCK_AI_MODE),
    });
  });

  app.use(
    '/icons',
    express.static(path.resolve(__dirname, '../../frontend/public/icons'), {
      maxAge: '1d',
      immutable: false,
    })
  );

  const publicController = createPublicController(deps.superAdminService);
  app.get(
    '/g/:slug/manifest.webmanifest',
    validate({ params: slugParamsSchema }),
    publicController.getTenantManifest
  );

  // Las respuestas de la API contienen datos personales/autenticados: nunca deben cachearse
  // ni revalidarse con ETag (evita 304 sobre datos privados). Los controladores que
  // necesiten otra política (p. ej. manifiesto público) la definen explícitamente.
  app.use('/api/v1', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    next();
  });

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

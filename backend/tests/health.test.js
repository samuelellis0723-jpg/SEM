const fs = require('fs');
const path = require('path');
const https = require('https');
const request = require('supertest');

const { app, createApp } = require('../src/app');
const { formatProcessErrorLog } = require('../src/server');
const { ERROR_CODES, errorHandler } = require('../src/utils/errors');

describe('Infraestructura base SEM Backend', () => {
  test('GET /health responde 200 con estado ok y mockAiMode activo en test', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toMatch(/^req_/);
    expect(res.body).toEqual({
      status: 'ok',
      service: 'sem-backend',
      mockAiMode: true,
    });
  });

  test('Ruta inexistente responde 404 con formato estándar ErrorAplicacion sin stack trace', async () => {
    const res = await request(app).get('/api/v1/recurso-que-no-existe');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: expect.stringContaining('/api/v1/recurso-que-no-existe'),
        requestId: expect.stringMatching(/^req_/),
      },
    });
    expect(res.body.error.stack).toBeUndefined();
    expect(res.body.stack).toBeUndefined();
  });

  test('JSON mal formado responde 400 con código SOLICITUD_INVALIDA', async () => {
    const res = await request(app)
      .post('/api/v1/cualquier-ruta')
      .set('Content-Type', 'application/json')
      .send('{"invalido": ');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        codigo: ERROR_CODES.SOLICITUD_INVALIDA,
        mensaje: expect.any(String),
        requestId: expect.stringMatching(/^req_/),
      },
    });
  });

  test('errorHandler nunca filtra stack traces ni detalles internos en producción', () => {
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const req = { requestId: 'req_test_prod_500' };
      const res = {
        statusCode: null,
        payload: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          this.payload = body;
          return this;
        },
      };

      errorHandler(new Error('SQL secret detail: SELECT * FROM users'), req, res, jest.fn());

      expect(res.statusCode).toBe(500);
      expect(res.payload).toEqual({
        error: {
          codigo: ERROR_CODES.ERROR_INTERNO,
          mensaje: 'Ocurrió un error interno en el servidor.',
          requestId: 'req_test_prod_500',
        },
      });
      expect(JSON.stringify(res.payload)).not.toContain('SQL secret detail');
      expect(res.payload.error.stack).toBeUndefined();
    } finally {
      consoleErrorSpy.mockRestore();
      process.env.NODE_ENV = previousEnv;
    }
  });

  test('Guardia de red bloquea llamadas reales a api.anthropic.com vía fetch y https', async () => {
    expect(process.env.MOCK_AI_MODE).toBe('true');

    await expect(
      fetch('https://api.anthropic.com/v1/messages', { method: 'POST' })
    ).rejects.toThrow(/MOCK_AI_MODE.*api\.anthropic\.com/);

    expect(() =>
      https.request('https://api.anthropic.com/v1/messages')
    ).toThrow(/MOCK_AI_MODE.*api\.anthropic\.com/);

    expect(() =>
      https.get({ hostname: 'api.anthropic.com', path: '/v1/messages' })
    ).toThrow(/MOCK_AI_MODE.*api\.anthropic\.com/);
  });

  test('M-01: Helmet configura CSP explícita con orígenes Supabase/WS y activa trust proxy en producción', async () => {
    const prodApp = createApp({
      NODE_ENV: 'production',
      IS_PRODUCTION: true,
      FRONTEND_ORIGIN: 'https://app.sem.fit',
      FRONTEND_ORIGINS: ['https://app.sem.fit'],
      SUPABASE_URL: 'https://demo-proj.supabase.co',
      PUBLIC_API_URL: 'https://api.sem.fit',
      MOCK_AI_MODE: false,
    });

    expect(prodApp.get('trust proxy')).toBe(1);

    const res = await request(prodApp).get('/health');
    expect(res.status).toBe(200);
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain('https://demo-proj.supabase.co');
    expect(csp).toContain('wss://api.sem.fit');
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test('L-01: .env.example existe sin secretos reales y formatProcessErrorLog genera JSON limpio', () => {
    const envExamplePath = path.resolve(__dirname, '../.env.example');
    expect(fs.existsSync(envExamplePath)).toBe(true);
    const envContent = fs.readFileSync(envExamplePath, 'utf8');
    expect(envContent).toContain('DATABASE_URL=');
    expect(envContent).toContain('DATABASE_SSL_CA=');
    expect(envContent).toContain('JWT_ACCESS_SECRET=');
    expect(envContent).toContain('AI_DAILY_TENANT_LIMIT=50');
    expect(envContent).not.toMatch(/sk-ant-api/);

    const formatted = JSON.parse(
      formatProcessErrorLog('unhandled_rejection', new Error('Fallo de prueba'))
    );
    expect(formatted).toEqual({
      event: 'unhandled_rejection',
      service: 'sem-backend',
      name: 'Error',
      message: 'Fallo de prueba',
    });
  });
});

const https = require('https');
const request = require('supertest');

const { app } = require('../src/app');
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
});

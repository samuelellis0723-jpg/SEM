import { solicitarApi } from '../../src/servicios/apiCliente.js';

function respuestaJson(cuerpo, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => cuerpo,
  };
}

// fetch simulado que respeta AbortSignal y se resuelve cuando se invoca `liberar()`.
function instalarFetchControlable() {
  const llamadas = [];
  global.fetch = jest.fn((url, opciones) => {
    return new Promise((resolver, rechazar) => {
      const llamada = { url, opciones, abortada: false };
      llamadas.push(llamada);
      llamada.resolver = (cuerpo, status) => resolver(respuestaJson(cuerpo, status));
      opciones.signal?.addEventListener('abort', () => {
        llamada.abortada = true;
        const e = new Error('aborted');
        e.name = 'AbortError';
        rechazar(e);
      });
    });
  });
  return llamadas;
}

describe('solicitarApi — deduplicación de GET en vuelo', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test('dos GET idénticos simultáneos comparten una sola petición de red', async () => {
    const llamadas = instalarFetchControlable();
    const a = solicitarApi('/api/v1/trainer/queue');
    const b = solicitarApi('/api/v1/trainer/queue');
    expect(llamadas).toHaveLength(1);
    llamadas[0].resolver({ dato: 1 });
    await expect(a).resolves.toEqual({ dato: 1 });
    await expect(b).resolves.toEqual({ dato: 1 });
  });

  test('rutas o queries distintas NO se comparten', async () => {
    const llamadas = instalarFetchControlable();
    solicitarApi('/api/v1/trainer/queue').catch(() => {});
    solicitarApi('/api/v1/trainer/floor/live').catch(() => {});
    solicitarApi('/api/v1/trainer/appointments', { query: { from: 'x' } }).catch(() => {});
    solicitarApi('/api/v1/trainer/appointments', { query: { from: 'y' } }).catch(() => {});
    expect(llamadas).toHaveLength(4);
  });

  test('abortar + volver a pedir (remontaje StrictMode) reutiliza la petición y NO la cancela', async () => {
    jest.useFakeTimers();
    const llamadas = instalarFetchControlable();
    const c1 = new AbortController();
    const p1 = solicitarApi('/api/v1/auth/me', { signal: c1.signal });
    c1.abort();
    await expect(p1).rejects.toMatchObject({ name: 'AbortError' });

    const p2 = solicitarApi('/api/v1/auth/me', { signal: new AbortController().signal });
    jest.advanceTimersByTime(200);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].abortada).toBe(false);
    llamadas[0].resolver({ dato: 'ok' });
    await expect(p2).resolves.toEqual({ dato: 'ok' });
  });

  test('si TODOS los consumidores cancelan, la petición real se aborta tras la gracia', async () => {
    jest.useFakeTimers();
    const llamadas = instalarFetchControlable();
    const c = new AbortController();
    const p = solicitarApi('/api/v1/exercises', { signal: c.signal });
    c.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    jest.advanceTimersByTime(100);
    expect(llamadas[0].abortada).toBe(true);
  });

  test('un consumidor que cancela no afecta a otro que sigue esperando', async () => {
    const llamadas = instalarFetchControlable();
    const c1 = new AbortController();
    const p1 = solicitarApi('/api/v1/trainer/inbox', { signal: c1.signal });
    const p2 = solicitarApi('/api/v1/trainer/inbox');
    c1.abort();
    await expect(p1).rejects.toMatchObject({ name: 'AbortError' });
    expect(llamadas[0].abortada).toBe(false);
    llamadas[0].resolver({ dato: 2 });
    await expect(p2).resolves.toEqual({ dato: 2 });
  });

  test('los POST nunca se deduplican', async () => {
    const llamadas = instalarFetchControlable();
    solicitarApi('/api/v1/trainer/appointments', { method: 'POST', body: { a: 1 } }).catch(() => {});
    solicitarApi('/api/v1/trainer/appointments', { method: 'POST', body: { a: 1 } }).catch(() => {});
    expect(llamadas).toHaveLength(2);
  });
});

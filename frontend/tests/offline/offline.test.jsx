import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IndicadorOffline } from '../../src/componentes/cliente/IndicadorOffline.jsx';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { OfflineProveedor, useOffline } from '../../src/contextos/OfflineContexto.jsx';
import {
  encolarMutacionOffline,
  guardarSesionActivaOffline,
  limpiarBaseOffline,
  listarMutacionesPendientes,
  obtenerSesionActivaOffline,
} from '../../src/servicios/offlineDb.js';
import { sincronizarColaOffline } from '../../src/servicios/sincronizadorOffline.js';
import {
  esUrlPrecargaSegura,
  filtrarUrlsPrecargaSeguras,
} from '../../src/servicios/swUrlValidador.js';

const BD_TEST = 'sem-offline-suite-f-test';

function PanelPruebaOffline() {
  const { pendientesCount, encolarAccionOffline, sincronizarAhora } = useOffline();
  return (
    <div>
      <p data-testid="conteo-pendientes">{pendientesCount}</p>
      <button
        type="button"
        onClick={() =>
          encolarAccionOffline({
            client_sync_id: 'sync-ui-001',
            endpoint: '/api/v1/client/workouts/sessions/s1/sets',
            method: 'POST',
            payload: { logs: [{ setNumber: 1, confirmedWeightKg: 60 }] },
          })
        }
      >
        Guardar serie offline
      </button>
      <button type="button" onClick={() => sincronizarAhora()}>
        Forzar sync
      </button>
    </div>
  );
}

describe('Suite F (OFF-01..03) — Persistencia IndexedDB Offline y Sincronización Idempotente', () => {
  const fetchOriginal = global.fetch;

  beforeEach(async () => {
    await limpiarBaseOffline(BD_TEST);
    global.fetch = jest.fn();
  });

  afterAll(async () => {
    await limpiarBaseOffline(BD_TEST);
    global.fetch = fetchOriginal;
  });

  test('OFF-01: persiste sesión activa y cola de mutaciones en IndexedDB deduplicando por client_sync_id', async () => {
    await guardarSesionActivaOffline(
      { id: 'ses-off-1', dayId: 'dia-2', seriesRegistradas: { 'it-1': 3 } },
      BD_TEST,
    );

    const sesionRecuperada = await obtenerSesionActivaOffline('ses-off-1', BD_TEST);
    expect(sesionRecuperada).toEqual(
      expect.objectContaining({
        id: 'ses-off-1',
        dayId: 'dia-2',
        seriesRegistradas: { 'it-1': 3 },
      }),
    );

    await encolarMutacionOffline(
      {
        client_sync_id: 'uuid-idempotente-1',
        endpoint: '/api/v1/client/workouts/sessions/ses-off-1/sets',
        method: 'POST',
        payload: { logs: [{ setNumber: 1 }] },
      },
      BD_TEST,
    );
    // Re-encolar mismo client_sync_id no debe duplicar la mutación
    await encolarMutacionOffline(
      {
        client_sync_id: 'uuid-idempotente-1',
        endpoint: '/api/v1/client/workouts/sessions/ses-off-1/sets',
        method: 'POST',
        payload: { logs: [{ setNumber: 1 }] },
      },
      BD_TEST,
    );

    const pendientes = await listarMutacionesPendientes(BD_TEST);
    expect(pendientes).toHaveLength(1);
    expect(pendientes[0].client_sync_id).toBe('uuid-idempotente-1');
  });

  test('OFF-02: sincronizarColaOffline drena en FIFO enviando Idempotency-Key y client_sync_id', async () => {
    await encolarMutacionOffline(
      {
        client_sync_id: 'sync-fifo-1',
        endpoint: '/api/v1/client/workouts/sessions/s1/sets',
        method: 'POST',
        payload: { logs: [{ setNumber: 1 }] },
      },
      BD_TEST,
    );
    await encolarMutacionOffline(
      {
        client_sync_id: 'sync-fifo-2',
        endpoint: '/api/v1/client/workouts/sessions/s1/finish',
        method: 'POST',
        payload: { physicalFeedback: { effort: 'fluid' } },
      },
      BD_TEST,
    );

    const ejecutor = jest.fn().mockResolvedValue({ dato: { synced: true } });
    const resultado = await sincronizarColaOffline({ nombreBd: BD_TEST, ejecutor });

    expect(resultado.procesadas).toBe(2);
    expect(resultado.fallidas).toBe(0);
    expect(resultado.restantes).toBe(0);
    expect(ejecutor).toHaveBeenNthCalledWith(
      1,
      '/api/v1/client/workouts/sessions/s1/sets',
      expect.objectContaining({
        idempotencyKey: 'sync-fifo-1',
        body: expect.objectContaining({ client_sync_id: 'sync-fifo-1' }),
      }),
    );
    expect(ejecutor).toHaveBeenNthCalledWith(
      2,
      '/api/v1/client/workouts/sessions/s1/finish',
      expect.objectContaining({
        idempotencyKey: 'sync-fifo-2',
        body: expect.objectContaining({ client_sync_id: 'sync-fifo-2' }),
      }),
    );
  });

  test('OFF-03: conserva la cola ante fallo de red y la drena vía OfflineProveedor al recuperar conexión', async () => {
    const user = userEvent.setup();
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve({ dato: { syncedCount: 1 } }),
    });

    // Primero verificar retención ante error de red
    await encolarMutacionOffline(
      {
        client_sync_id: 'sync-retry-1',
        endpoint: '/api/v1/client/workouts/sessions/s1/sets',
        method: 'POST',
        payload: { logs: [{ setNumber: 2 }] },
      },
      BD_TEST,
    );

    const ejecutorFalloRed = jest.fn().mockRejectedValue({ status: 0, codigo: 'ERROR_RED' });
    const resFallo = await sincronizarColaOffline({
      nombreBd: BD_TEST,
      ejecutor: ejecutorFalloRed,
    });
    expect(resFallo.fallidas).toBe(1);
    expect(resFallo.restantes).toBe(1);

    // Ahora drenar desde OfflineProveedor + IndicadorOffline
    render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor nombreBd={BD_TEST}>
          <IndicadorOffline />
          <PanelPruebaOffline />
        </OfflineProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByTestId('indicador-offline')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Forzar sync/i }));

    await waitFor(() => {
      expect(screen.getByTestId('conteo-pendientes')).toHaveTextContent('0');
    });
  });

  test('M-04: restringe la precarga SW a /animations/, /icons/ y bucket público sem-public-assets sin token', () => {
    const urlsValidas = [
      '/animations/sentadilla.json',
      '/icons/sem-icon-192.png',
      'https://proyecto.supabase.co/storage/v1/object/public/sem-public-assets/press-banca.json',
    ];
    const urlsRechazadas = [
      'https://atacante.ejemplo/payload.js',
      'https://proyecto.supabase.co/storage/v1/object/public/sem-public-assets/press.json?token=secreto',
      'https://proyecto.supabase.co/storage/v1/object/sign/sem-private-assets/privado.json?token=abc',
      'https://proyecto.supabase.co/storage/v1/object/public/otro-bucket/archivo.json',
      'http://proyecto.supabase.co/storage/v1/object/public/sem-public-assets/inseguro.json',
      '//atacante.ejemplo/animations/hack.json',
      '/animations/../api/v1/privado',
      '/icons/sem-icon.svg?token=firmado',
      '/api/v1/client/workouts',
      'javascript:alert(1)',
      '',
      null,
    ];

    for (const url of urlsValidas) {
      expect(esUrlPrecargaSegura(url)).toBe(true);
    }
    for (const url of urlsRechazadas) {
      expect(esUrlPrecargaSegura(url)).toBe(false);
    }

    expect(filtrarUrlsPrecargaSeguras([...urlsValidas, ...urlsRechazadas])).toEqual(urlsValidas);
  });
});

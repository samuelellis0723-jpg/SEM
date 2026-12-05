import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { OfflineProveedor } from '../../src/contextos/OfflineContexto.jsx';
import { TemaTenantProveedor } from '../../src/contextos/TemaTenantContexto.jsx';
import { ClienteEntrenoPagina } from '../../src/paginas/cliente/ClienteEntrenoPagina.jsx';
import { ClienteInicioPagina } from '../../src/paginas/cliente/ClienteInicioPagina.jsx';
import { ClienteLayout } from '../../src/paginas/cliente/ClienteLayout.jsx';

expect.extend(toHaveNoViolations);

function crearRespuestaJson(cuerpo, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (nombre) => (nombre.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: () => Promise.resolve(cuerpo),
  });
}

describe('SEM Frontend — PWA Cliente (Día 0, Entreno y Accesibilidad)', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = fetchOriginal;
  });

  test('Estado Día 0 blinda Inicio (nunca muestra ai_proposal) y bloquea Entreno', async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/home')) {
        return crearRespuestaJson({
          dato: {
            appState: 'day_zero',
            mesocycleStatus: 'ai_proposal',
            assignedTrainer: { name: 'Coach Sofía Herrera' },
          },
        });
      }
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson(
          { error: { codigo: 'MODO_DIA_CERO_BLOQUEADO', mensaje: 'Plan pendiente de aprobación.' } },
          403,
        );
      }
      return crearRespuestaJson({}, 404);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/inicio']}>
              <Routes>
                <Route path="/cliente" element={<ClienteLayout />}>
                  <Route path="inicio" element={<ClienteInicioPagina />} />
                  <Route path="entreno" element={<ClienteEntrenoPagina />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByTestId('cliente-estado-dia-cero')).toBeInTheDocument();
    expect(screen.getByText(/Coach Sofía Herrera/i)).toBeInTheDocument();
    expect(screen.queryByText(/Comenzar entrenamiento/i)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: /Entreno/i }));

    expect(await screen.findByTestId('entreno-bloqueado-dia-cero')).toBeInTheDocument();
    expect(screen.getByText(/Sesión bloqueada en Estado Día 0/i)).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  });

  test('Sesión activa permite reordenar, cambiar a alternativa equivalente, llamar al entrenador y pasa jest-axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            day: { id: 'dia-1', label: 'Día 1 · Tren Inferior' },
            activeSession: { id: 'ses-99' },
            warmup: ['Movilidad de cadera 5 min', 'Sentadilla con peso corporal 2x12'],
            items: [
              {
                id: 'item-a',
                sets: 4,
                targetReps: '10',
                targetWeightKg: 80,
                exercise: {
                  id: 'ex-1',
                  nameEs: 'Prensa inclinada 45°',
                  primaryMuscle: 'Cuádriceps',
                },
                alternativeExercise: {
                  id: 'ex-1-alt',
                  nameEs: 'Sentadilla goblet con mancuerna',
                  primaryMuscle: 'Cuádriceps',
                },
              },
              {
                id: 'item-b',
                sets: 3,
                targetReps: '12',
                targetWeightKg: 30,
                exercise: {
                  id: 'ex-2',
                  nameEs: 'Remo unilateral privado',
                  primaryMuscle: 'Dorsal',
                  esPrivado: true,
                  animationUrl: null,
                },
              },
            ],
          },
        });
      }
      if (String(url).includes('/api/v1/client/trainer-calls') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { callId: 'call-55', position: 2, status: 'queued' } }, 201);
      }
      return crearRespuestaJson({ dato: { ok: true } }, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/entreno']}>
              <ClienteLayout>
                <ClienteEntrenoPagina />
              </ClienteLayout>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /Día 1 · Tren Inferior/i })).toBeInTheDocument();
    expect(screen.getByText(/Movilidad de cadera 5 min/i)).toBeInTheDocument();
    expect(screen.getByTestId('tarjeta-respaldo-privado')).toBeInTheDocument();

    // Cambio a alternativa equivalente (sin edición libre del plan base)
    await user.click(screen.getByRole('button', { name: /Cambiar a alternativa equivalente/i }));
    expect(screen.getByRole('button', { name: /Sentadilla goblet con mancuerna/i })).toBeInTheDocument();

    // Reordenamiento de ejercicios
    const botonesBajar = screen.getAllByRole('button', { name: /Bajar/i });
    await user.click(botonesBajar[0]);
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/sessions/ses-99/order'),
        expect.objectContaining({ method: 'PATCH' }),
      );
    });

    // Llamar al entrenador
    await user.click(screen.getByRole('button', { name: /Llamar al entrenador/i }));
    expect(await screen.findByText(/En cola de piso · Posición #2/i)).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  });
});

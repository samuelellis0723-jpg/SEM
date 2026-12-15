import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VisorAnatomico } from '../../src/componentes/anatomia/VisorAnatomico.jsx';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { OfflineProveedor } from '../../src/contextos/OfflineContexto.jsx';
import { SesionProveedor } from '../../src/contextos/SesionContexto.jsx';
import { TemaTenantProveedor } from '../../src/contextos/TemaTenantContexto.jsx';
import { ClienteEntrenoPagina } from '../../src/paginas/cliente/ClienteEntrenoPagina.jsx';
import { ClienteEventosPagina } from '../../src/paginas/cliente/ClienteEventosPagina.jsx';
import { ClienteInicioPagina } from '../../src/paginas/cliente/ClienteInicioPagina.jsx';
import { ClienteLayout } from '../../src/paginas/cliente/ClienteLayout.jsx';
import { ClientePerfilPagina } from '../../src/paginas/cliente/ClientePerfilPagina.jsx';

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
    const navPwa = screen.getByRole('navigation', { name: /Navegación Cliente PWA/i });
    await user.click(within(navPwa).getByRole('link', { name: /Entreno/i }));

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

    // Inicia EXCLUSIVAMENTE en el Hub Previo (sin visor ni tabla debajo)
    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    expect(
      screen.getByText(/Importante no saltarse el calentamiento para evitar lesiones/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('visor-anatomico')).not.toBeInTheDocument();
    expect(screen.queryByText(/SESIÓN EN VIVO/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ocultar guía/i)).not.toBeInTheDocument();

    // Seleccionar tarjeta de Entrenamiento y pulsar Continuar · Entrenamiento
    await user.click(screen.getByRole('button', { name: /¿Empezar entrenamiento\?/i }));
    await user.click(screen.getByRole('button', { name: /Continuar · Entrenamiento/i }));

    expect(await screen.findByTestId('entreno-workout-view')).toBeInTheDocument();
    expect(screen.getByText(/Entrenamiento · Día 1 · Tren Inferior/i)).toBeInTheDocument();
    expect(screen.getByTestId('tarjeta-respaldo-privado')).toBeInTheDocument();

    // Cambio a alternativa equivalente (Reemplazar)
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

    // ← Volver regresa al Hub
    await user.click(screen.getByRole('button', { name: /← Volver/i }));
    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  });

  test('ClienteEntrenoPagina bloquea state DAY_ZERO, lee formato backend exercises y ClientePerfilPagina permite Cerrar sesión', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            state: 'DAY_ZERO',
          },
        });
      }
      if (String(url).includes('/api/v1/auth/logout') && opciones?.method === 'POST') {
        return crearRespuestaJson({ dato: { ok: true } }, 200);
      }
      return crearRespuestaJson({ dato: {} }, 200);
    });

    const { unmount } = render(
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

    expect(await screen.findByTestId('entreno-bloqueado-dia-cero')).toBeInTheDocument();
    expect(screen.queryByText(/Sesión activa de hoy/i)).not.toBeInTheDocument();
    unmount();

    // Ahora con plan activo usando `dato.exercises` y warmup por defecto (3 ejercicios)
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            state: 'ACTIVE_PLAN',
            routine: { id: 'rut-1', title: 'Empuje · Fuerza' },
            exercises: [
              {
                id: 're-1',
                exerciseName: 'Press militar con barra',
                sets: 4,
                reps: '8',
                weight: 45,
                primaryMuscle: 'Hombros',
              },
            ],
          },
        });
      }
      if (String(url).includes('/api/v1/auth/logout') && opciones?.method === 'POST') {
        return crearRespuestaJson({ dato: { ok: true } }, 200);
      }
      return crearRespuestaJson({ dato: {} }, 200);
    });

    render(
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

    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    expect(screen.getByText(/Empuje · Fuerza · 1 ejercicios/i)).toBeInTheDocument();

    // Verificar 3 ejercicios de calentamiento por defecto al entrar a Calentamiento
    await user.click(screen.getByRole('button', { name: /Continuar · Calentamiento/i }));
    expect(await screen.findByTestId('entreno-warmup-view')).toBeInTheDocument();
    expect(screen.getByText(/Calentamiento · Pre-entreno/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Movilidad de cadera 90\/90/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Activación escapular en pared$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Puente de glúteo unilateral$/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /← Volver/i }));
    await user.click(screen.getByRole('button', { name: /¿Empezar entrenamiento\?/i }));
    await user.click(screen.getByRole('button', { name: /Continuar · Entrenamiento/i }));

    expect(await screen.findByTestId('entreno-workout-view')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Press militar con barra/i })).toBeInTheDocument();
    expect(screen.getByText(/4 × 8 · 45 kg/i)).toBeInTheDocument();
  });

  test('ClientePerfilPagina incluye botón accesible Cerrar sesión que cierra sesión y navega a /login', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/auth/logout') && opciones?.method === 'POST') {
        return crearRespuestaJson({ dato: { ok: true } }, 200);
      }
      return crearRespuestaJson({ dato: {} }, 200);
    });

    const { container: perfilContainer } = render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'u-cli', fullName: 'Cliente Activo', role: 'CLIENT' },
            entornoActivo: { tenantId: 'ten-1', role: 'CLIENT' },
            entornos: [{ tenantId: 'ten-1', role: 'CLIENT' }],
          }}
        >
          <MemoryRouter initialEntries={['/cliente/perfil']}>
            <Routes>
              <Route path="/cliente/perfil" element={<ClientePerfilPagina />} />
              <Route path="/login" element={<div>Pantalla Login Cliente</div>} />
            </Routes>
          </MemoryRouter>
        </SesionProveedor>
      </I18nProveedor>,
    );

    const botonCerrar = screen.getByRole('button', { name: /Cerrar sesión/i });
    expect(botonCerrar).toBeInTheDocument();
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/client/progress'),
        expect.anything(),
      );
    });
    expect(await axe(perfilContainer)).toHaveNoViolations();

    await user.click(botonCerrar);
    expect(await screen.findByText(/Pantalla Login Cliente/i)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/logout'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  test('ClientePerfilPagina refleja Estado Día 0 real, membresía vencida e historial físico acumulado', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      const ruta = String(url);
      if (ruta.includes('/api/v1/client/progress')) {
        return crearRespuestaJson({
          dato: {
            clientProfileId: 'cli-dia-0',
            onboardingState: 'day_zero',
            primaryGoal: 'Adaptación inicial',
            physicalTests: [
              {
                id: 'pt-2',
                test_category: 'mobility',
                status: 'completed',
                results_json: { summary: 'Movilidad de tobillo normal' },
                created_at: '2026-12-08T10:00:00.000Z',
              },
              {
                id: 'pt-1',
                test_category: 'mobility',
                status: 'completed',
                results_json: { summary: 'Movilidad de tobillo limitada' },
                created_at: '2026-12-01T10:00:00.000Z',
              },
            ],
            inbodyHistory: [
              {
                id: 'ib-2',
                weight_lb: 160,
                body_fat_pct: 18,
                measured_at: '2026-12-08T10:00:00.000Z',
              },
              {
                id: 'ib-1',
                weight_lb: 164,
                body_fat_pct: 19.5,
                measured_at: '2026-12-01T10:00:00.000Z',
              },
            ],
            anthropometryHistory: [
              {
                id: 'ant-1',
                height_cm: 170,
                measurements_cm: { hombro: 42, cintura: 78 },
                recorded_at: '2026-12-08T10:00:00.000Z',
              },
            ],
          },
        });
      }
      if (ruta.includes('/api/v1/client/home')) {
        return crearRespuestaJson({
          dato: {
            appState: 'day_zero',
            client: { id: 'cli-dia-0', fullName: 'Cliente Día Cero', paymentStatus: 'overdue' },
          },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/cliente/perfil']}>
          <Routes>
            <Route path="/cliente/perfil" element={<ClientePerfilPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Estado Día 0 · SEM/i)).toBeInTheDocument();
    expect(screen.getByText(/Membresía vencida · QR bloqueado/i)).toBeInTheDocument();
    expect(screen.queryByText(/Ciclo activo · SEM/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mi progreso \/ InBody/i }));

    expect(await screen.findByText('Evaluaciones físicas')).toBeInTheDocument();
    expect(screen.getByText('Movilidad de tobillo normal')).toBeInTheDocument();
    expect(screen.getByText('Movilidad de tobillo limitada')).toBeInTheDocument();
    expect(screen.getByText('Historial InBody')).toBeInTheDocument();
    expect(screen.getByText('Antropometría')).toBeInTheDocument();
    expect(screen.getByText(/2 medidas/i)).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  }, 15000);

  test('VisorAnatomico renderiza SVG anatómico Wabi-Sabi ante clave relativa de storage y ante fireEvent.error en URL HTTP', async () => {
    const { container, rerender } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <VisorAnatomico
            gifUrl="exercises/global/goblet-squat-heel-elevated.gif"
            ejercicio={{
              id: 'ej-goblet',
              nameEs: 'Sentadilla goblet con talones elevados',
              primaryMuscle: 'quadriceps',
            }}
            isActive
          />
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('visor-anatomico-svg')).toBeInTheDocument();
    expect(screen.getByTestId('visor-anatomico-etiqueta-musculo')).toHaveTextContent('Cuádriceps');
    expect(await axe(container)).toHaveNoViolations();

    rerender(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <VisorAnatomico
            gifUrl="https://cdn.sem.fit/exercises/global/goblet-squat-heel-elevated.gif"
            ejercicio={{
              id: 'ej-goblet',
              nameEs: 'Sentadilla goblet con talones elevados',
              primaryMuscle: 'quadriceps',
            }}
            isActive
          />
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    const img = container.querySelector('img');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute(
      'src',
      'https://cdn.sem.fit/exercises/global/goblet-squat-heel-elevated.gif',
    );

    fireEvent.error(img);

    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('visor-anatomico-svg')).toBeInTheDocument();
    expect(screen.getByTestId('visor-anatomico-etiqueta-musculo')).toHaveTextContent('Cuádriceps');
  });

  test('ClienteInicioPagina traduce el enum de fase del ciclo en Progreso del ciclo', async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/home')) {
        return crearRespuestaJson({
          dato: {
            appState: 'active',
            client: { fullName: 'Ana López' },
            todayPreview: { title: 'Tren Superior', phase: 'hypertrophy' },
            weeklySessionsDone: 2,
            weeklySessionsTarget: 4,
            completedWorkouts: 6,
            adherencePct: 92,
            activeWeek: 2,
          },
        });
      }
      return crearRespuestaJson({}, 404);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/inicio']}>
              <ClienteLayout>
                <ClienteInicioPagina />
              </ClienteLayout>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Hipertrofia' })).toBeInTheDocument();
  });

  test('ClienteLayout abre modal sem-dialog QR Sala y ClienteInicioPagina conmuta gráficas Fuerza/Sesiones y envía Avisar falta', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/client/home')) {
        return crearRespuestaJson({
          dato: {
            appState: 'active',
            client: { fullName: 'Valeria Morales' },
            assignedTrainer: { name: 'Mateo Solís', onFloor: true },
            todayPreview: { dayLabel: 'Día 2', title: 'Tren inferior y glúteo', phase: 'strength' },
            weeklySessionsDone: 3,
            weeklySessionsTarget: 4,
            completedWorkouts: 15,
            adherencePct: 88,
            activeWeek: 2,
          },
        });
      }
      if (String(url).includes('/api/v1/client/absences') && opciones?.method === 'POST') {
        return crearRespuestaJson({ dato: { ok: true } }, 201);
      }
      if (String(url).includes('/api/v1/client/qr/entry')) {
        return crearRespuestaJson({
          dato: {
            qrToken: 'sem_entry_v1.eyJ0IjoiZGVtbyJ9.firma-hmac',
            expiresAt: new Date(Date.now() + 60 * 1000).toISOString(),
            ttlSeconds: 60,
          },
        });
      }
      return crearRespuestaJson({ dato: {} }, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/inicio']}>
              <ClienteLayout>
                <ClienteInicioPagina />
              </ClienteLayout>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Hola, Valeria Morales/i)).toBeInTheDocument();
    expect(screen.getByText(/Mateo Solís/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Gráfica de progreso de fuerza controlada/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Sesiones$/i }));
    expect(
      screen.getByRole('img', { name: /Gráfica de sesiones completadas por semana/i }),
    ).toBeInTheDocument();

    // Modal QR Sala desde header
    await user.click(screen.getByRole('button', { name: /Mostrar mi QR de Entrada/i }));
    const dialogoQr = screen.getByRole('dialog');
    expect(dialogoQr).toHaveClass('sem-dialog');
    expect(await screen.findByText(/sem_entry_v1\./i)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/client/qr/entry'),
      expect.objectContaining({ credentials: 'include' }),
    );
    await user.click(screen.getByRole('button', { name: /Cerrar ventana/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Modal Avisar falta desde Bento Entrenador
    await user.click(screen.getByRole('button', { name: /Avisar falta/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Avisar a Mateo Solís/i }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/client/absences'),
        expect.objectContaining({ method: 'POST' }),
      );
    });

    expect(await axe(container)).toHaveNoViolations();
  }, 15000);

  test('ClienteEntrenoPagina permite marcar calentamiento, abrir explicación, ajustar peso, activar TimerDescanso al marcar check y finalizar sesión', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            day: { id: 'dia-2', label: 'Día 2 · Tren Inferior' },
            activeSession: { id: 'ses-100' },
            warmup: [
              {
                id: 'w-1',
                name: 'Movilidad 90/90 de cadera',
                sets: 2,
                reps: '10',
                cue: 'Rota suavemente la cadera sin forzar la rodilla.',
                primaryMuscle: 'Glúteo',
                gifUrl: null,
              },
            ],
            items: [
              {
                id: 'item-sq',
                sets: 3,
                targetReps: '10',
                targetWeightKg: 20,
                restSeconds: 60,
                exercise: {
                  id: 'ex-sq',
                  nameEs: 'Sentadilla (Barra Alta)',
                  primaryMuscle: 'Cuádriceps',
                  whyBiomechanics: 'Favorece tronco erguido según tu torso.',
                },
              },
            ],
          },
        });
      }
      return crearRespuestaJson({ dato: { callId: 'call-9', position: 1, ok: true } }, 200);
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

    // Hub Previo inicial
    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    // Entrar a Calentamiento (preseleccionado por defecto)
    await user.click(screen.getByRole('button', { name: /Continuar · Calentamiento/i }));
    expect(await screen.findByTestId('entreno-warmup-view')).toBeInTheDocument();
    expect(screen.getByTestId('visor-anatomico')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Movilidad 90\/90 de cadera/i })).toBeInTheDocument();
    expect(screen.getByText(/Rota suavemente la cadera sin forzar la rodilla\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Llamar al entrenador/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cambiar a alternativa equivalente/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('warmup-sin-alternativa')).toHaveTextContent(/Movilidad base · Sin reemplazo/i);
    expect(screen.getByRole('button', { name: /¿Por qué\? \/ Notas/i })).toBeInTheDocument();
    expect(screen.getByText(/^Libre$/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    // Marcar ejercicio de calentamiento y completar calentamiento -> regresa al Hub con Entrenamiento preseleccionado
    await user.click(screen.getByRole('button', { name: /Marcar calentamiento #1/i }));
    await user.click(screen.getByRole('button', { name: /✓ Completar calentamiento/i }));

    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    expect(screen.getByText(/✓ Realizado · Toca si deseas volver a entrar/i)).toBeInTheDocument();
    const btnContinuarWorkout = screen.getByRole('button', { name: /Continuar · Entrenamiento/i });
    expect(btnContinuarWorkout).toBeInTheDocument();

    // Entrar a Entrenamiento (Rutina principal)
    await user.click(btnContinuarWorkout);
    expect(await screen.findByTestId('entreno-workout-view')).toBeInTheDocument();

    // Cápsula "¿Por qué? / Notas"
    await user.click(screen.getByRole('button', { name: /¿Por qué\? \/ Notas/i }));
    expect(screen.getByText(/Favorece tronco erguido según tu torso/i)).toBeInTheDocument();

    // Ajustar peso en modal táctil
    await user.click(screen.getByRole('button', { name: /Peso usado \(kg\) #1: 20 kg/i }));
    await user.click(screen.getByRole('button', { name: /Sumar 2\.5 kg/i }));
    await user.click(screen.getByRole('button', { name: /Guardar peso/i }));
    expect(screen.getByText(/3 × 10 · 22\.5 kg/i)).toBeInTheDocument();

    // Marcar check ✓ -> lanza dock flotante TimerDescanso
    await user.click(screen.getByRole('button', { name: /Registrar serie #1/i }));
    expect(await screen.findByTestId('timer-descanso')).toBeInTheDocument();

    // Llamar al entrenador -> muestra banner oscuro en vivo en ClienteLayout y permite "Listo"
    await user.click(screen.getByRole('button', { name: /Llamar al entrenador/i }));
    expect(await screen.findByTestId('banner-llamado-vivo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Listo$/i }));
    expect(screen.queryByTestId('banner-llamado-vivo')).not.toBeInTheDocument();

    // Finalizar entrenamiento -> modal check-in de cierre -> regresa al Hub con pill ✓ Entreno registrado hoy
    await user.click(screen.getByRole('button', { name: /Finalizar entrenamiento/i }));
    await user.click(screen.getByRole('button', { name: /Guardar y finalizar/i }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/sessions/ses-100/finish'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    expect(screen.getByText(/✓ Entreno registrado hoy/i)).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  }, 15000);

  test('ClienteEventosPagina filtra categorías y pasa jest-axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/events')) {
        return crearRespuestaJson({
          dato: [
            {
              id: 'ev-1',
              category: 'workshop',
              scope: 'Taller',
              titleEs: 'Movilidad de cadera',
              bodyEs: 'Sesión práctica de 45 min.',
              startsAt: '2026-12-10T15:00:00Z',
            },
            {
              id: 'ev-2',
              category: 'notice',
              scope: 'Aviso',
              titleEs: 'Nuevo horario sábados',
              bodyEs: 'Abrimos de 6:00 a.m. a 6:00 p.m.',
              startsAt: '2026-12-05T10:00:00Z',
            },
          ],
        });
      }
      return crearRespuestaJson({ dato: [] }, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/eventos']}>
              <ClienteLayout>
                <ClienteEventosPagina />
              </ClienteLayout>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Movilidad de cadera/i)).toBeInTheDocument();
    expect(screen.getByText(/Nuevo horario sábados/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Avisos$/i }));
    expect(screen.queryByText(/Movilidad de cadera/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Nuevo horario sábados/i)).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  }, 15000);

  test('VisorAnatomico muestra GIF real en móvil sin filter/mixBlendMode incluso con prefers-reduced-motion y WARMUP_POR_DEFECTO usa URLs de Supabase', async () => {
    const matchMediaOriginal = window.matchMedia;
    window.matchMedia = jest.fn().mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));

    try {
      const { container, unmount } = render(
        <I18nProveedor idiomaInicial="es">
          <TemaTenantProveedor>
            <VisorAnatomico
              ejercicio={{
                id: 'ej-warm',
                nameEs: 'Movilidad de cadera 90/90',
                primaryMuscle: 'Glúteos',
                animationUrl:
                  'https://uxwollojpyhqnqklcrgg.supabase.co/storage/v1/object/public/sem-public-assets/exercises/global/hip-90-90-switches.gif',
              }}
              isActive
            />
          </TemaTenantProveedor>
        </I18nProveedor>,
      );

      const img = container.querySelector('img');
      expect(img).toBeInTheDocument();
      expect(img).toHaveAttribute('loading', 'eager');
      expect(img.style.filter).toBe('');
      expect(img.style.mixBlendMode).toBe('');
      expect(container.querySelector('feColorMatrix')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Pausar animación/i })).toBeInTheDocument();
      unmount();
    } finally {
      window.matchMedia = matchMediaOriginal;
    }

    // Verifica que WARMUP_POR_DEFECTO carga los GIFs reales de Supabase en ClienteEntrenoPagina
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            state: 'ACTIVE_PLAN',
            routine: { id: 'rut-w', title: 'Fuerza Base' },
            exercises: [
              {
                id: 're-w1',
                exerciseName: 'Sentadilla libre',
                sets: 3,
                reps: '10',
                weight: 40,
                primaryMuscle: 'Cuádriceps',
              },
            ],
          },
        });
      }
      return crearRespuestaJson({ dato: {} }, 200);
    });

    render(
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

    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continuar · Calentamiento/i }));
    const visorWarmup = await screen.findByTestId('visor-anatomico');
    const imgWarmup = visorWarmup.querySelector('img');
    expect(imgWarmup).toHaveAttribute(
      'src',
      'https://uxwollojpyhqnqklcrgg.supabase.co/storage/v1/object/public/sem-public-assets/exercises/global/hip-90-90-switches.gif',
    );
    // Respaldo SVG Wabi-Sabi visible de inmediato antes de cargar y tras 404 sin recuadro blanco
    expect(screen.getByTestId('visor-anatomico-svg')).toBeInTheDocument();
    fireEvent.error(imgWarmup);
    expect(visorWarmup.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('visor-anatomico-svg')).toBeInTheDocument();
  });

  test('TimerDescanso se activa al marcar calentamiento (30s, controles, 00:00 verde) y agrega padding-bottom dinámico en Entreno', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            day: { id: 'dia-w', label: 'Día 1 · Tren Inferior' },
            activeSession: { id: 'ses-w' },
            warmup: [
              {
                id: 'w-90',
                name: 'Movilidad de cadera 90/90',
                sets: 2,
                reps: '10',
                restSeconds: 30,
                primaryMuscle: 'Glúteo',
              },
            ],
            items: [
              {
                id: 'ex-1',
                sets: 3,
                targetReps: '10',
                targetWeightKg: 20,
                restSeconds: 60,
                exercise: { id: 'e1', nameEs: 'Sentadilla', primaryMuscle: 'Cuádriceps' },
              },
            ],
          },
        });
      }
      return crearRespuestaJson({ dato: { ok: true } });
    });

    render(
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

    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continuar · Calentamiento/i }));
    expect(await screen.findByTestId('entreno-warmup-view')).toBeInTheDocument();

    const contenedorAntes = screen.getByTestId('entreno-contenedor');
    expect(contenedorAntes.className).toContain('pb-6');

    // Marcar ejercicio de calentamiento -> abre TimerDescanso con 30s y padding dinámico
    await user.click(screen.getByRole('button', { name: /Marcar calentamiento #1/i }));
    const timer = await screen.findByTestId('timer-descanso');
    expect(timer).toHaveTextContent('00:30');
    expect(timer).toHaveTextContent(/30 s/i);
    expect(screen.getByTestId('entreno-contenedor').className).toContain('pb-52');

    // Controles −15s, +15s, Pausar/Reanudar y Saltar/Listo
    await user.click(screen.getByRole('button', { name: /^Pausar$/i }));
    expect(screen.getByRole('button', { name: /^Reanudar$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^\+15s$/i }));
    expect(timer).toHaveTextContent('00:45');

    // Bajar a 00:00 -> estado verde ✓ Descanso completado + botón Listo
    await user.click(screen.getByRole('button', { name: /^−15s$/i }));
    await user.click(screen.getByRole('button', { name: /^−15s$/i }));
    await user.click(screen.getByRole('button', { name: /^−15s$/i }));
    expect(timer).toHaveTextContent('00:00');
    expect(timer).toHaveTextContent(/✓ Descanso completado/i);
    expect(timer.className).toContain('bg-olive');
    await user.click(screen.getByRole('button', { name: /^Listo$/i }));
    expect(screen.queryByTestId('timer-descanso')).not.toBeInTheDocument();
  });

  test('ClienteEventosPagina muestra horario/ubicación y botón funcional Reservar mi cupo -> Cupo reservado ✓', async () => {
    const user = userEvent.setup();
    const eventoUuid = '11111111-1111-4111-8111-111111111111';
    let rsvpGuardado = false;

    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes(`/api/v1/client/events/${eventoUuid}/rsvp`) && opciones.method === 'POST') {
        const body = JSON.parse(opciones.body);
        rsvpGuardado = Boolean(body.reserved);
        return crearRespuestaJson({
          dato: { eventId: eventoUuid, reserved: rsvpGuardado, status: rsvpGuardado ? 'reserved' : 'cancelled' },
        });
      }
      if (u.includes('/api/v1/client/events')) {
        return crearRespuestaJson({
          dato: [
            {
              id: eventoUuid,
              eventType: 'event',
              scope: 'Taller',
              title: 'Movilidad de cadera y tobillo',
              description: 'Sesión práctica de 45 min.',
              location: 'Sala B · Sede Norte',
              startsAt: '2026-12-10T15:00:00.000Z',
              endsAt: '2026-12-10T16:00:00.000Z',
              reserved: rsvpGuardado,
            },
            {
              id: '22222222-2222-4222-8222-222222222222',
              eventType: 'schedule_notice',
              scope: 'Aviso',
              title: 'Horario festivo',
              description: 'Abrimos de 7am a 2pm.',
              startsAt: '2026-12-24T13:00:00.000Z',
            },
          ],
        });
      }
      return crearRespuestaJson({ dato: [] });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/eventos']}>
              <ClienteLayout>
                <ClienteEventosPagina />
              </ClienteLayout>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText('Movilidad de cadera y tobillo')).toBeInTheDocument();
    expect(screen.getByText('Sala B · Sede Norte')).toBeInTheDocument();

    const btnReserva = screen.getByRole('button', { name: /Reservar mi cupo/i });
    await user.click(btnReserva);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/client/events/${eventoUuid}/rsvp`),
        expect.objectContaining({ method: 'POST' }),
      );
    });
    expect(await screen.findByRole('button', { name: /Cupo reservado ✓/i })).toHaveClass('bg-olive');
    expect(screen.getAllByText(/Cupo reservado ✓/i).length).toBeGreaterThanOrEqual(1);
  });

  test('ClienteInicioPagina elimina redundancia Día 1, no trunca entrenador, muestra vacío en Fuerza cuando sesiones === 0 y usa tabular-nums en Constancia', async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/home')) {
        return crearRespuestaJson({
          dato: {
            appState: 'active',
            client: { fullName: 'Camila Soto' },
            assignedTrainer: { name: 'Entrenador Mixto Principal', onFloor: true },
            todayPreview: { dayLabel: 'Día 1', title: 'Día 1', phase: 'hypertrophy' },
            weeklySessionsDone: 0,
            weeklySessionsTarget: 4,
            completedWorkouts: 0,
            adherencePct: 0,
            activeWeek: 1,
          },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/cliente/inicio']}>
              <ClienteLayout>
                <ClienteInicioPagina />
              </ClienteLayout>
            </MemoryRouter>
          </OfflineProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    const nombreEntrenador = await screen.findByText('Entrenador Mixto Principal');
    expect(nombreEntrenador).not.toHaveClass('truncate');
    expect(nombreEntrenador).toHaveClass('line-clamp-2');

    // No repite "HOY · DÍA 1" + "Día 1"
    expect(screen.queryByText(/HOY · Día 1/i)).not.toBeInTheDocument();
    expect(screen.getByText('Día 1 · Hipertrofia')).toBeInTheDocument();

    // Fuerza con sesiones === 0 muestra estado vacío en vez de gráfica mock ascendente
    expect(screen.getByTestId('fuerza-estado-vacio')).toBeInTheDocument();
    expect(
      screen.queryByRole('img', { name: /Gráfica de progreso de fuerza controlada/i }),
    ).not.toBeInTheDocument();

    // Constancia usa font-sans sem-tabular (nunca sem-serif en 0) y leyenda de días
    const pctCero = screen.getAllByText('0%')[0];
    expect(pctCero).toHaveClass('font-sans', 'sem-tabular');
    const rachaCero = screen.getAllByText('0')[0];
    expect(rachaCero).toHaveClass('font-sans', 'sem-tabular');
    expect(rachaCero).not.toHaveClass('sem-serif');
    expect(screen.getByText('Hecho')).toBeInTheDocument();
    expect(screen.getByText('Siguiente')).toBeInTheDocument();

    // Indicador de nav y :focus-visible sin focus rectangular por defecto
    const navPwa = screen.getByRole('navigation', { name: /Navegación Cliente PWA/i });
    const tabInicio = within(navPwa).getByRole('link', { name: /Inicio/i });
    expect(tabInicio.className).toContain('focus:outline-none');
    expect(tabInicio.className).toContain('focus-visible:ring-accent');

    expect(await axe(container)).toHaveNoViolations();
  }, 15000);

  test('ClienteEntrenoPagina muestra insignia Pendiente de asignación, CTAs en bloque vacío, "8 por lado" sin partir y diferencia celdas editables', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            state: 'ACTIVE_PLAN',
            day: { id: 'dia-1', label: 'Día 1' },
            warmup: [
              {
                id: 'w-tor',
                name: 'Movilidad torácica en cuadrupedia',
                sets: 2,
                reps: '8 por lado',
                restSeconds: 30,
              },
            ],
            exercises: [],
          },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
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

    expect(await screen.findByTestId('entreno-hub-view')).toBeInTheDocument();
    expect(screen.getByText('Pendiente de asignación')).toBeInTheDocument();

    // Calentamiento: nombre no truncado, "8 por lado" nowrap y sin botón muerto Reemplazar
    await user.click(screen.getByRole('button', { name: /Continuar · Calentamiento/i }));
    expect(await screen.findByTestId('entreno-warmup-view')).toBeInTheDocument();
    const btnNombre = screen.getByRole('button', { name: /^Movilidad torácica en cuadrupedia$/i });
    expect(btnNombre).toHaveClass('line-clamp-2');
    expect(btnNombre).not.toHaveClass('truncate');
    expect(screen.getByText('8 por lado')).toHaveClass('whitespace-nowrap', 'ex-cell-readonly');
    expect(screen.getByTestId('warmup-sin-alternativa')).toBeInTheDocument();

    // Volver y entrar al bloque Entrenamiento con 0 ejercicios -> pantalla con acciones claras
    await user.click(screen.getByRole('button', { name: /← Volver/i }));
    await user.click(screen.getByRole('button', { name: /¿Empezar entrenamiento\?/i }));
    await user.click(screen.getByRole('button', { name: /Continuar · Entrenamiento/i }));

    expect(await screen.findByTestId('entreno-vacio-card')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /← Volver al selector/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Llamar al entrenador/i })).toBeInTheDocument();
  });

  test('ClientePerfilPagina muestra badge ámbar en membresía pending, acordeones colapsados con chevron rotatorio, select appearance-none y botones simétricos en Buzón', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/client/home')) {
        return crearRespuestaJson({
          dato: {
            appState: 'active',
            client: { id: 'cli-p', fullName: 'Sofía Méndez', paymentStatus: 'pending' },
          },
        });
      }
      if (String(url).includes('/api/v1/client/progress')) {
        return crearRespuestaJson({
          dato: { clientProfileId: 'cli-p', onboardingState: 'active' },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/cliente/perfil']}>
          <Routes>
            <Route path="/cliente/perfil" element={<ClientePerfilPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    await screen.findByText('Membresía pendiente de pago');
    const badgeMembresia = screen.getByTestId('perfil-membresia-badge');
    expect(badgeMembresia).toHaveTextContent('Membresía pendiente de pago');
    expect(badgeMembresia).toHaveClass('bg-amber/15');

    // No debe existir tarjeta repetida de QR Sala ni tarjeta duplicada de SESIÓN
    expect(screen.queryByText('QR Sala')).not.toBeInTheDocument();
    expect(screen.queryByText('SESIÓN')).not.toBeInTheDocument();

    // Los 3 acordeones de Gestión inician colapsados con aria-expanded="false"
    const btnInbody = screen.getByRole('button', { name: /Mi progreso \/ InBody/i });
    const btnAusencia = screen.getByRole('button', { name: /Avisar falta/i });
    const btnBuzon = screen.getByRole('button', { name: /Buzón del gimnasio/i });
    expect(btnInbody).toHaveAttribute('aria-expanded', 'false');
    expect(btnAusencia).toHaveAttribute('aria-expanded', 'false');
    expect(btnBuzon).toHaveAttribute('aria-expanded', 'false');

    await user.click(btnAusencia);
    expect(btnAusencia).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Motivo')).toHaveClass('h-11', 'appearance-none');
    expect(screen.getByLabelText('Días')).toHaveClass('h-11');

    // Abrir Buzón del gimnasio y verificar botones simétricos de 1 línea
    await user.click(btnBuzon);
    expect(btnBuzon).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /^Avería de máquina$/i })).toHaveClass('h-11', 'min-h-[44px]', 'whitespace-nowrap');
    expect(screen.getByRole('button', { name: /^Convivencia anónima$/i })).toHaveClass('h-11', 'min-h-[44px]', 'whitespace-nowrap');
  });

  test('ClienteEntrenoPagina muestra selector multi-día con Toca hoy y cambia de día al seleccionarlo', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/client/workouts/today') && u.includes('routineDayId=day-2')) {
        return crearRespuestaJson({
          dato: {
            state: 'ACTIVE_PLAN',
            routineDayId: 'day-2',
            suggestedDayId: 'day-1',
            dayTitle: 'Día 2 · Tirón',
            days: [
              { id: 'day-1', dayIndex: 1, label: 'Día 1', title: 'Empuje', isSuggestedToday: true },
              { id: 'day-2', dayIndex: 2, label: 'Día 2', title: 'Tirón', isSuggestedToday: false },
            ],
            activeSession: { id: 'ses-day-2', status: 'in_progress', routineDayId: 'day-2' },
            exercises: [
              {
                id: 'ex-d2-1',
                sets: 3,
                targetReps: '10',
                targetWeightKg: 30,
                restSeconds: 60,
                exercise: { id: 'cat-2', nameEs: 'Remo con barra', primaryMuscle: 'Espalda' },
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson({
          dato: {
            state: 'ACTIVE_PLAN',
            routineDayId: 'day-1',
            suggestedDayId: 'day-1',
            dayTitle: 'Día 1 · Empuje',
            days: [
              { id: 'day-1', dayIndex: 1, label: 'Día 1', title: 'Empuje', isSuggestedToday: true },
              { id: 'day-2', dayIndex: 2, label: 'Día 2', title: 'Tirón', isSuggestedToday: false },
            ],
            activeSession: { id: 'ses-day-1', status: 'in_progress', routineDayId: 'day-1' },
            exercises: [
              {
                id: 'ex-d1-1',
                sets: 3,
                targetReps: '8',
                targetWeightKg: 40,
                restSeconds: 90,
                exercise: { id: 'cat-1', nameEs: 'Press banca', primaryMuscle: 'Pecho' },
              },
            ],
          },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/cliente/entreno']}>
          <Routes>
            <Route path="/cliente/entreno" element={<ClienteEntrenoPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    const tabDia1 = await screen.findByRole('tab', { name: /Día 1/i });
    const tabDia2 = screen.getByRole('tab', { name: /Día 2/i });
    expect(tabDia1).toHaveAttribute('aria-selected', 'true');
    expect(tabDia1).toHaveTextContent('Toca hoy');
    expect(tabDia2).toHaveAttribute('aria-selected', 'false');

    await user.click(tabDia2);
    await screen.findByText(/Tirón · 1 ejercicios/i);
    expect(screen.getByRole('tab', { name: /Día 2/i })).toHaveAttribute('aria-selected', 'true');
  });
});

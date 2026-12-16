import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { OfflineProveedor } from '../../src/contextos/OfflineContexto.jsx';
import { SesionProveedor } from '../../src/contextos/SesionContexto.jsx';
import {
  ModalQrPwaCliente,
  generarCredencialesPwaCliente,
} from '../../src/componentes/entrenador/ModalQrPwaCliente.jsx';
import { EntrenadorAgendaPagina } from '../../src/paginas/entrenador/EntrenadorAgendaPagina.jsx';
import { EntrenadorBandejaIaPagina } from '../../src/paginas/entrenador/EntrenadorBandejaIaPagina.jsx';
import { EntrenadorChatPagina } from '../../src/paginas/entrenador/EntrenadorChatPagina.jsx';
import { EntrenadorClientesPagina } from '../../src/paginas/entrenador/EntrenadorClientesPagina.jsx';
import { EntrenadorEstudioRutinaPagina } from '../../src/paginas/entrenador/EntrenadorEstudioRutinaPagina.jsx';
import { EntrenadorFichaPagina } from '../../src/paginas/entrenador/EntrenadorFichaPagina.jsx';
import { EntrenadorHoyPagina } from '../../src/paginas/entrenador/EntrenadorHoyPagina.jsx';
import { EntrenadorLayout } from '../../src/paginas/entrenador/EntrenadorLayout.jsx';
import { EntrenadorPagosPagina } from '../../src/paginas/entrenador/EntrenadorPagosPagina.jsx';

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

describe('SEM Frontend — Entrenador Adaptativo (Modo Estudio / Piso, Notas 🔒, Copiloto IA, Día 21 y Pagos Sin IA)', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = fetchOriginal;
  });

  test('Sidebar izquierdo Modo Estudio (sin header horizontal, turno + banner evaluación, workspace Individual vs Gym, ES/EN, tabs con badges) y Modo Piso móvil intacto', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { fullName: 'Laura Méndez' },
            biomechanics: { goalText: 'Recomposición y rodilla sana', jointFlags: ['Rodilla izquierda'] },
          },
        });
      }
      if (u.includes('/private-notes')) {
        return crearRespuestaJson({
          datos: [{ id: 'n-1', content: 'Prefiere entrenar en silencio antes de las 7 am.' }],
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/clientes/cli-42']}>
            <Routes>
              <Route path="/entrenador" element={<EntrenadorLayout modoInicial="estudio" />}>
                <Route path="clientes/:clienteId" element={<EntrenadorFichaPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /Laura Méndez/i })).toBeInTheDocument();
    expect(screen.getByTestId('entrenador-layout')).toHaveAttribute('data-modo-entrenador', 'estudio');
    // En Modo Estudio el layout usa la barra de navegación superior sticky (alineada con entrenador-web)
    expect(screen.getAllByRole('banner').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('navigation', { name: /Navegación principal/i })).toBeInTheDocument();
    expect(screen.getByTestId('notas-privadas-entrenador')).toBeInTheDocument();
    expect(screen.getByText(/nunca se envían a la IA/i)).toBeInTheDocument();
    expect(screen.getByText(/14 Tests físicos táctiles/i)).toBeInTheDocument();

    // Tabs en navegación principal del sidebar izquierdo (Hoy e Inbox inician en 0 hasta cargar API; Chat inicia en 1)
    const navEstudio = screen.getByRole('navigation', { name: /Navegación principal/i });
    expect(within(navEstudio).getByRole('link', { name: /^Hoy$/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Prescripción/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Clientes/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /^Bandeja IA$/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Agenda/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Chat\s*1/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Pagos/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Modo Estudio Desktop/i })).toHaveTextContent(/Ver interfaz web/i);
    expect(screen.getByRole('button', { name: /Modo Piso PWA/i })).toHaveTextContent(/Ver interfaz móvil/i);

    // Selector de turno Disponible -> En Evaluación muestra banner oscuro
    const selectorTurno = screen.getByLabelText(/Estado de turno/i);
    await user.selectOptions(selectorTurno, 'evaluating');
    expect(screen.getByText(/Modo Evaluación Presencial:/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Volver a disponible/i }));
    expect(screen.queryByText(/Modo Evaluación Presencial:/i)).not.toBeInTheDocument();

    // Cambio de workspace Individual -> Gym oculta + Agregar usuario y Pagos (sin avatares EQ/AM/MS)
    await user.click(screen.getByRole('button', { name: /Entrenador Individual/i }));
    const modalEntorno = screen.getByRole('dialog');
    await user.click(within(modalEntorno).getByRole('button', { name: /Gimnasio Empresa/i }));
    await user.click(within(modalEntorno).getByRole('button', { name: /Continuar/i }));
    expect(screen.queryByRole('button', { name: /Chat Equipo Sede/i })).not.toBeInTheDocument();
    expect(within(navEstudio).queryByRole('link', { name: /^Pagos$/i })).not.toBeInTheDocument();

    // Volver a Individual
    await user.click(screen.getByRole('button', { name: /SEM · Sede Central/i }));
    const modalEntorno2 = screen.getByRole('dialog');
    await user.click(within(modalEntorno2).getByRole('button', { name: /Entrenador Individual/i }));
    await user.click(within(modalEntorno2).getByRole('button', { name: /Continuar/i }));
    expect(within(navEstudio).getByRole('link', { name: /^Pagos$/i })).toBeInTheDocument();

    // Toggle ES/EN actualiza etiquetas del sidebar
    await user.click(screen.getByRole('button', { name: /EN \(/i }));
    expect(within(navEstudio).getByRole('link', { name: /Today/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Prescription/i })).toBeInTheDocument();
    expect(within(navEstudio).getByRole('link', { name: /Clients/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /ES \(/i }));

    // Conmutar a Modo Piso PWA (1 pulgar) -> barra superior de 1 fila compacta (sin subtítulo MODO PISO · 1 PULGAR), 5 tabs en bottom nav y Micro-Tarjeta Táctica
    await user.click(screen.getByRole('button', { name: /Modo Piso PWA/i }));
    expect(screen.getByTestId('entrenador-layout')).toHaveAttribute('data-modo-entrenador', 'piso');
    expect(screen.queryByText(/MODO PISO · 1 PULGAR/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cambiar entorno/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Estado de turno: ● Turno/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Escanear QR de cliente/i })).toBeInTheDocument();
    const navPiso = screen.getByRole('navigation', { name: /Navegación Modo Piso 1 pulgar/i });
    expect(within(navPiso).getByRole('link', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(navPiso).getByRole('link', { name: /Bandeja IA/i })).toBeInTheDocument();
    expect(within(navPiso).getByRole('link', { name: /Clientes/i })).toBeInTheDocument();
    expect(within(navPiso).getByRole('link', { name: /Agenda/i })).toBeInTheDocument();
    expect(within(navPiso).getByRole('link', { name: /^Chat$/i })).toBeInTheDocument();
    expect(screen.getByTestId('micro-tarjeta-tactica')).toBeInTheDocument();

    // Desde el selector de entorno en Modo Piso se puede volver a Modo Estudio Desktop
    await user.click(screen.getByRole('button', { name: /Cambiar entorno/i }));
    const modalPisoWs = screen.getByRole('dialog');
    await user.click(within(modalPisoWs).getByRole('button', { name: /Cambiar a Modo Estudio Desktop/i }));
    expect(screen.getByTestId('entrenador-layout')).toHaveAttribute('data-modo-entrenador', 'estudio');
    await user.click(screen.getByRole('button', { name: /Modo Piso PWA/i }));

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  }, 15000);

  test('Vista Hoy: cola FIFO, + Simular llamado (sin 422 HTTP), Voy yo / Hecho en UUID real, Micro-Seal y modal Corte Semanal', async () => {
    const user = userEvent.setup();
    const callUuid = '11111111-1111-4111-8111-111111111111';
    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/queue') && (!opciones?.method || opciones.method === 'GET')) {
        return crearRespuestaJson({
          dato: {
            items: [
              {
                callId: callUuid,
                status: 'queued',
                clientName: 'Andrés Solís',
                exerciseName: 'Sentadilla goblet',
                machineLabel: 'Zona libre',
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/trainer/floor/live')) {
        return crearRespuestaJson({ dato: { activeInFloor: [], items: [] } });
      }
      return crearRespuestaJson({ dato: { ok: true } }, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/hoy']}>
            <Routes>
              <Route path="/entrenador" element={<EntrenadorLayout modoInicial="estudio" />}>
                <Route path="hoy" element={<EntrenadorHoyPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/#1 · Andrés Solís/i)).toBeInTheDocument();

    // + Simular llamado agrega fila sim-... en cola FIFO
    await user.click(screen.getByRole('button', { name: /\+ Simular llamado/i }));
    expect(screen.getByText(/Daniela Mora/i)).toBeInTheDocument();
    expect(screen.getByText(/Prensa Horizontal · Consulta en vivo/i)).toBeInTheDocument();

    // Accionar Voy yo / Hecho / Micro-Seal sobre el llamado simulado NO dispara HTTP (evita 422)
    await user.click(screen.getAllByRole('button', { name: /Voy yo/i })[1]);
    expect(screen.getByText('● En camino')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /^Hecho$/i })[1]);
    expect(await screen.findByText(/Consulta cerrada ·/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /✓ Técnica dominada/i }));
    expect(
      global.fetch.mock.calls.some(([u]) => String(u).includes('/sim-')),
    ).toBe(false);

    // Voy yo -> ● En camino, luego Hecho -> Micro-Seal sobre UUID real sí llama al backend
    await user.click(screen.getAllByRole('button', { name: /Voy yo/i })[0]);
    await waitFor(() => {
      expect(
        global.fetch.mock.calls.some(([u, o]) => String(u).includes(`/${callUuid}/claim`) && o?.method === 'POST'),
      ).toBe(true);
    });
    expect(screen.getByText('● En camino')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /^Hecho$/i })[0]);
    expect(await screen.findByText(/Consulta cerrada ·/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /✓ Técnica dominada/i }));
    await waitFor(() => {
      expect(
        global.fetch.mock.calls.some(([u, o]) => String(u).includes(`/${callUuid}/stamp`) && o?.method === 'POST'),
      ).toBe(true);
    });

    // Modal Corte Semanal
    await user.click(screen.getByRole('button', { name: /Corte Semanal/i }));
    const dialogoCorte = screen.getByRole('dialog');
    expect(within(dialogoCorte).getByText(/Corte Semanal Anónimo/i)).toBeInTheDocument();
    expect(within(dialogoCorte).getByText('94 %')).toBeInTheDocument();
    await user.click(within(dialogoCorte).getByRole('button', { name: /Cerrar/i }));

    expect(await axe(container)).toHaveNoViolations();
  });

  test('Prescripción de Ejercicios inicia por defecto sin switcher superior, abre Estudio Táctil al tocar mesociclo, Copiloto IA respeta candado 🔒, PATCH, aprobar y ← Volver', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/ai/copilot/chat') && opciones?.method === 'POST') {
        return crearRespuestaJson({
          dato: { summary: 'Ajuste sugerido respetando ex-prensa-45 bloqueado.' },
        });
      }
      return crearRespuestaJson({ dato: { ok: true } }, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/entrenador/estudio-rutina/cli-1']}>
          <EntrenadorEstudioRutinaPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    // Copiloto IA NO se invoca al montar
    expect(global.fetch).not.toHaveBeenCalled();

    // Inicia SIEMPRE en #view-prescription ("Prescripción de Ejercicios"), sin barra conmutadora superior ni badges ruidosos
    expect(screen.queryByRole('group', { name: /Sub-vista de prescripción/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Prescripción de Ejercicios/i })).toBeInTheDocument();
    expect(screen.queryByText(/FITT-VP \+ Importación Excel con IA/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Nueva Prescripción/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar Excel con IA/i })).toBeInTheDocument();
    expect(screen.getByText(/^Resumen$/i)).toBeInTheDocument();
    expect(screen.queryByText(/Autorregulación RIR \/ RPE \/ Tempo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Plan Aprobado/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Propuesta de IA/i)).not.toBeInTheDocument();

    // Modos de periodización: Microciclos / Sesión directa / Mesociclos
    await user.click(screen.getByRole('button', { name: /Microciclos \(Semanal\)/i }));
    expect(screen.getByText(/Microciclo 1/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sesión directa/i }));
    expect(screen.getAllByRole('button', { name: /Abrir editor →/i }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /Mesociclos \(4–6 sem\)/i }));

    expect(await axe(container)).toHaveNoViolations();

    // Clic en la card completa de mesociclo abre Estudio Táctil de Rutina (#view-routine-studio)
    const cardMesociclo = screen.getByRole('button', {
      name: /Abrir MESOCICLO 1 — Hipertrofia Controlada/i,
    });
    expect(screen.queryByRole('button', { name: /^Semana 1$/i })).not.toBeInTheDocument();
    await user.click(cardMesociclo);

    // Header limpio en Estudio: ← Volver, título sin breadcrumb ni badge Propuesta de IA
    expect(screen.getByRole('button', { name: /← Volver/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /MESOCICLO 1 · Semana 1/i })).toBeInTheDocument();
    expect(screen.queryByText(/Propuesta de IA/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Perfil de /i)).not.toBeInTheDocument();

    // Tabla táctil usa .rx-table-grid y .cell-pill, sin ↑ ↓ ni subtítulo redundante ni emojis 🔒/🔓, y con singular "1 día"
    expect(container.querySelector('.rx-table-grid')).toBeInTheDocument();
    expect(container.querySelectorAll('.cell-pill').length).toBeGreaterThan(0);
    expect(screen.queryByText(/1 día · 2 ejercicios/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Subir Prensa inclinada 45°/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Bajar Prensa inclinada 45°/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Cuádriceps · 4 × 10/i)).not.toBeInTheDocument();
    const candadoPrensa = screen.getByRole('button', { name: /Bloqueado para IA: Prensa inclinada 45°/i });
    expect(candadoPrensa).toHaveAttribute('aria-pressed', 'true');
    expect(candadoPrensa.querySelector('svg')).toBeInTheDocument();
    expect(candadoPrensa.textContent).not.toContain('🔒');
    expect(screen.getByRole('tab', { name: /Día 1 · Tren Inferior/i })).toHaveAttribute('aria-selected', 'true');

    // Inspector Biomecánico conservado debajo de la tabla
    expect(screen.getByRole('heading', { name: /Inspector · Prensa inclinada 45°/i })).toBeInTheDocument();

    // Reacción en vivo del Copiloto IA al editar celda desbloqueada
    const inputRepesRdl = screen.getByLabelText(/Repes Peso muerto rumano con mancuernas/i);
    await user.click(inputRepesRdl);
    await user.clear(inputRepesRdl);
    await user.type(inputRepesRdl, '15');
    await user.tab();
    expect(
      await screen.findByText(/Noté que cambiaste las repes en "Peso muerto rumano con mancuernas"/i),
    ).toBeInTheDocument();

    // Comando del Copiloto IA actualiza filas libres respetando candado 🔒 de Prensa inclinada 45°
    const inputCopiloto = screen.getByPlaceholderText(/Pide un ajuste de volumen, carga o descanso/i);
    await user.type(inputCopiloto, 'Descansos a 60s');
    await user.click(screen.getByRole('button', { name: /Consultar Copiloto IA/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Descanso Peso muerto rumano con mancuernas/i)).toHaveValue('60s');
    });
    expect(screen.getByLabelText(/Descanso Prensa inclinada 45°/i)).toHaveValue('90s');

    // + Añadir día abre ModalAccesible (sin window.prompt) y crea tab con role="tab"
    await user.click(screen.getByRole('button', { name: /\+ Añadir día/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Etiqueta del día/i), 'Día 2 · Torso');
    await user.click(screen.getByRole('button', { name: /Guardar día/i }));
    expect(screen.getByRole('tab', { name: /Día 2 · Torso/i })).toBeInTheDocument();
    expect(screen.queryByText(/2 días · 0 ejercicios/i)).not.toBeInTheDocument();

    // Volver al Día 1 y consultar Copiloto IA bajo demanda -> envía lockedExerciseIds
    await user.click(screen.getByRole('tab', { name: /Día 1 · Tren Inferior/i }));
    await user.type(
      screen.getByPlaceholderText(/Pide un ajuste de volumen, carga o descanso/i),
      'Ajustar volumen de isquiosurales',
    );
    await user.click(screen.getByRole('button', { name: /Consultar Copiloto IA/i }));

    await waitFor(() => {
      const llamadaCopiloto = global.fetch.mock.calls.find(([u]) =>
        String(u).includes('/api/v1/ai/copilot/chat'),
      );
      expect(llamadaCopiloto).toBeTruthy();
      const cuerpo = JSON.parse(llamadaCopiloto[1].body);
      expect(cuerpo.lockedExerciseIds).toContain('ex-prensa-45');
    });

    // Sección real de Calentamiento: editar, quitar, añadir manual, plantilla y ✦ Calentamiento IA
    expect(screen.getByDisplayValue('Dorsiflexión de tobillo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Quitar calentamiento Puentes de glúteo isométricos/i }));
    expect(screen.queryByDisplayValue('Puentes de glúteo isométricos')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+ Añadir calentamiento/i }));
    const dialogoWarmup = screen.getByRole('dialog');
    expect(within(dialogoWarmup).getByRole('heading', { name: /Añadir calentamiento/i })).toBeInTheDocument();
    await user.click(within(dialogoWarmup).getAllByRole('button', { name: /^Agregar$/i })[0]);
    expect(screen.getByDisplayValue(/Movilidad de cadera 90\/90/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /✦ Calentamiento IA/i }));
    expect(screen.getByDisplayValue(/Puente de glúteo unilateral/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Plantilla de calentamiento/i), 'escapular');
    expect(screen.getByDisplayValue(/Activación escapular en pared/i)).toBeInTheDocument();

    // Guardar cambios (PATCH) incluye exercises y warmupProtocol
    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));
    await waitFor(() => {
      const llamadaPatch = global.fetch.mock.calls.find(
        ([u, o]) => String(u).includes('/days/') && o?.method === 'PATCH',
      );
      expect(llamadaPatch).toBeTruthy();
      const cuerpoPatch = JSON.parse(llamadaPatch[1].body);
      expect(Array.isArray(cuerpoPatch.warmupProtocol)).toBe(true);
      expect(cuerpoPatch.warmupProtocol.length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: /^Descartar$/i }));
    expect(await screen.findByText(/Propuesta descartada/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /✓ Aprobar y publicar/i }));
    expect(await screen.findByText(/Plan aprobado y publicado para el cliente/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /✓ Aprobar y publicar/i })).not.toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();

    // ← Volver regresa a Prescripción de Ejercicios (#view-prescription)
    await user.click(screen.getByRole('button', { name: /← Volver/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Prescripción de Ejercicios/i })).toBeInTheDocument();
  }, 15000);

  test('Estudio de Rutina hidrata warmup_protocol_json del backend y + Generar rellena warmupProtocol automáticamente', async () => {
    const user = userEvent.setup();
    const mesoId = '22222222-2222-4222-8222-222222222222';
    const cliId = '33333333-3333-4333-8333-333333333333';
    const dayId = '44444444-4444-4444-8444-444444444444';

    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients') && !u.includes('/profile')) {
        return crearRespuestaJson({
          datos: [{ id: cliId, fullName: 'Sofía Reyes' }],
        });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoId}`)) {
        return crearRespuestaJson({
          dato: {
            id: mesoId,
            title: 'Mesociclo Sofía',
            approvalStatus: 'draft',
            weeks: [
              {
                id: '55555555-5555-4555-8555-555555555555',
                weekNumber: 1,
                days: [
                  {
                    id: dayId,
                    dayIndex: 1,
                    title: 'Día 1 · Empuje',
                    warmup_protocol_json: [
                      {
                        id: 'w-db-1',
                        name: 'Rotación torácica en banco',
                        sets: 2,
                        reps: '8',
                        primaryMuscle: 'Dorsal',
                      },
                    ],
                    exercises: [],
                  },
                ],
              },
            ],
          },
        });
      }
      if (u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { fullName: 'Sofía Reyes' },
            biomechanics: { goalText: 'Fuerza base', jointFlags: [] },
            mesocycles: [],
          },
        });
      }
      return crearRespuestaJson({ dato: { ok: true } }, 200);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${cliId}?mesocycleId=${mesoId}&vista=studio`]}>
          <Routes>
            <Route
              path="/entrenador/estudio-rutina/:clienteId"
              element={<EntrenadorEstudioRutinaPagina />}
            />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByDisplayValue('Rotación torácica en banco')).toBeInTheDocument();

    // + Generar rellena la rutina principal y el calentamiento IA del día
    await user.click(screen.getByRole('button', { name: /\+ Generar/i }));
    expect(screen.getByDisplayValue(/Movilidad de cadera 90\/90/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/Activación escapular en pared/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/Puente de glúteo unilateral/i)).toBeInTheDocument();
  });

  test('Bandeja IA muestra alerta Día 21 ($0) con clic explícito para IA + Diff 3 líneas, y Pagos son 100 % manuales sin IA', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/trainer/inbox')) {
        return crearRespuestaJson({
          datos: [
            {
              id: 'al-21',
              clientId: 'cli-77',
              clientName: 'Marcos Valverde',
              summary: '24 días sin sesiones registradas.',
            },
          ],
        });
      }
      if (String(url).includes('/api/v1/ai/routines/readapt') && opciones.method === 'POST') {
        return crearRespuestaJson(
          {
            dato: {
              mesocycle: { id: 'meso-r-21' },
              diffLines: [
                'Reducción de 20 % en carga inicial.',
                '2 semanas de readaptación articular.',
                'Conserva ejercicios bloqueados 🔒.',
              ],
            },
          },
          201,
        );
      }
      return crearRespuestaJson({ dato: { ok: true } }, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorBandejaIaPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Marcos Valverde/i)).toBeInTheDocument();
    expect(screen.getByText(/Ausencia ≥ 3 sem/i)).toBeInTheDocument();
    expect(
      global.fetch.mock.calls.filter(([u]) => String(u).includes('/api/v1/trainer/inbox')).length,
    ).toBe(1);

    // Ninguna llamada a IA antes del clic explícito
    expect(
      global.fetch.mock.calls.some(([u]) => String(u).includes('/api/v1/ai/')),
    ).toBe(false);

    await user.click(screen.getByRole('button', { name: /Generar readaptación con IA/i }));
    expect(await screen.findByText(/Vista Diff de propuesta IA \(3 líneas\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Aprobar$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Editar$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Descartar$/i })).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();

    // Pagos independiente 100 % manuales SIN IA (estado local + localStorage, 0 HTTP 404)
    const callsAntesPagos = global.fetch.mock.calls.length;
    const { container: pagosContainer, unmount: unmountPagos } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorPagosPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );
    expect(screen.getByText(/100 % Manual · Sin IA \(\$0\)/i)).toBeInTheDocument();
    const selectClientePago = screen.getByLabelText(/^Cliente$/i);
    expect(selectClientePago.tagName).toBe('SELECT');
    expect(within(selectClientePago).getByRole('option', { name: 'Daniela Mora' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirmar en 1 clic/i }));
    expect(await screen.findByText(/Pago manual registrado correctamente/i)).toBeInTheDocument();
    await user.selectOptions(selectClientePago, 'cli-ind-2');
    await user.click(screen.getByRole('button', { name: /Registrar pago manual/i }));
    const llamadasDurantePagos = global.fetch.mock.calls
      .slice(callsAntesPagos)
      .filter(([u]) => !String(u).includes('/api/v1/public/exchange-rate'));
    expect(llamadasDurantePagos).toHaveLength(0);

    const axePagos = await axe(pagosContainer);
    expect(axePagos).toHaveNoViolations();
    unmountPagos();
  });

  test('EntrenadorHoy, Clientes, BandejaIA y Agenda consumen limpiamente contratos { dato: { items: [...] } } vacíos y poblados', async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/trainer/queue')) {
        return crearRespuestaJson({
          dato: {
            items: [
              {
                callId: 'call-1',
                status: 'queued',
                clientName: 'Andrés Solís',
                exerciseName: 'Sentadilla goblet',
                machineLabel: 'Zona libre',
              },
            ],
          },
        });
      }
      if (String(url).includes('/api/v1/trainer/floor/live')) {
        return crearRespuestaJson({
          dato: {
            activeInFloor: [
              { id: 'f-1', clientProfileId: 'cp-1', clientName: 'Valeria Mora', checkedInAt: '2026-12-05T14:00:00Z' },
            ],
            items: [],
            activeCount: 1,
          },
        });
      }
      if (String(url).includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: {
            items: [{ id: 'cli-10', fullName: 'Andrés Solís', state: 'DAY_ZERO' }],
          },
        });
      }
      if (String(url).includes('/api/v1/trainer/appointments')) {
        return crearRespuestaJson({ dato: { items: [] } });
      }
      return crearRespuestaJson({ dato: { items: [] } });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorHoyPagina />
          <EntrenadorClientesPagina />
          <EntrenadorAgendaPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/#1 · Andrés Solís/i)).toBeInTheDocument();
    expect(screen.getByText(/Sentadilla goblet · Zona libre/i)).toBeInTheDocument();
    expect(screen.getByText(/Valeria Mora/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Andrés Solís/i })).toBeInTheDocument();
    expect(screen.getByText(/Sin citas programadas esta semana/i)).toBeInTheDocument();
  });

  test('EntrenadorClientesPagina conserva prefijo /g/:slug, filtra, busca y abre + Agregar usuario (incluye modos ⚡ Alta rápida y 📋 Con tiempo)', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones = {}) => {
      if (String(url).includes('/api/v1/trainer/clients') && opciones.method === 'POST') {
        const body = JSON.parse(opciones.body);
        return crearRespuestaJson(
          {
            dato: {
              id: 'cli-nuevo-1',
              fullName: body.fullName,
              state: 'DAY_ZERO',
              primaryGoal: body.primaryGoal,
            },
          },
          201,
        );
      }
      if (String(url).includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: {
            items: [
              { id: 'cli-10', fullName: 'Andrés Solís', state: 'DAY_ZERO', goalText: 'Fuerza base' },
              { id: 'cli-11', fullName: 'Elena Vargas', state: 'active', paymentStatus: 'overdue' },
              { id: 'cli-12', fullName: 'Sofía Castro', state: 'active', inGym: true },
            ],
          },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    const { container, unmount } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/g/demo-gym/entrenador/clientes']}>
          <Routes>
            <Route path="/g/:slug/entrenador/clientes" element={<EntrenadorClientesPagina />} />
            <Route
              path="/g/:slug/entrenador/clientes/:clienteId"
              element={<div data-testid="ficha-destino">Ficha cliente destino</div>}
            />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: /Andrés Solís/i })).toBeInTheDocument();
    expect(screen.queryByText(/Abrir ficha →/i)).not.toBeInTheDocument();
    const tarjetaAndres = screen.getByRole('button', { name: /Abrir ficha de Andrés Solís/i });
    expect(tarjetaAndres).toBeInTheDocument();

    // Filtros: Propuesta IA, Activos hoy, Fin de ciclo, Todos
    await user.click(screen.getByRole('button', { name: /^Propuesta IA$/i }));
    expect(screen.getByText('Andrés Solís')).toBeInTheDocument();
    expect(screen.queryByText('Elena Vargas')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Activos hoy$/i }));
    expect(screen.getByText('Sofía Castro')).toBeInTheDocument();
    expect(screen.queryByText('Andrés Solís')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Fin de ciclo$/i }));
    expect(screen.getByText('Elena Vargas')).toBeInTheDocument();
    expect(screen.queryByText('Andrés Solís')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Todos$/i }));

    // Búsqueda
    const campoBusqueda = screen.getByLabelText(/Buscar cliente/i);
    await user.type(campoBusqueda, 'Elena');
    expect(screen.getByText('Elena Vargas')).toBeInTheDocument();
    expect(screen.queryByText('Andrés Solís')).not.toBeInTheDocument();
    await user.clear(campoBusqueda);

    // + Agregar usuario (standalone)
    await user.click(screen.getByRole('button', { name: /\+ Agregar usuario/i }));
    const dialogo = screen.getByRole('dialog');
    await user.type(within(dialogo).getByLabelText(/Nombre completo/i), 'Sofía Ramírez');
    await user.click(within(dialogo).getByRole('button', { name: /Crear cliente/i }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Sofía Ramírez' })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Listo/i }));
    expect(await axe(container)).toHaveNoViolations();
    // Clic en tarjeta completa de Andrés Solís navega a su ficha /g/:slug/entrenador/clientes/cli-10
    await user.click(screen.getByRole('button', { name: /Abrir ficha de Andrés Solís/i }));
    expect(await screen.findByTestId('ficha-destino')).toBeInTheDocument();
    unmount();

    // Dentro de EntrenadorLayout (+ Agregar usuario abre modal con modos ⚡ Alta rápida y 📋 Con tiempo)
    render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/clientes']}>
            <Routes>
              <Route path="/entrenador" element={<EntrenadorLayout modoInicial="estudio" />}>
                <Route path="clientes" element={<EntrenadorClientesPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    await user.click(screen.getAllByRole('button', { name: /\+ Agregar usuario/i })[0]);
    const dialogoAlta = screen.getByRole('dialog');
    expect(within(dialogoAlta).getByRole('button', { name: /⚡ Alta rápida/i })).toBeInTheDocument();
    await user.click(within(dialogoAlta).getByRole('button', { name: /📋 Con tiempo/i }));
    expect(within(dialogoAlta).getByText(/3A\. Mediciones Antropométricas y Longitudinales/i)).toBeInTheDocument();
    expect(within(dialogoAlta).getByText(/3B\. Datos de Bioimpedancia/i)).toBeInTheDocument();
  }, 15000);

  test('EntrenadorFichaPagina renderiza InBody, Mediciones, Tests por realizar + runner 1RM Epley, notas privadas 🔒, QR PWA y mesociclos con aprobación', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { fullName: 'Carlos Méndez', onboardingState: 'day_zero', primaryGoal: 'Salud lumbar' },
            biomechanics: { goalText: 'Salud lumbar', jointFlags: ['Lumbar L4-L5'] },
            inbodyRecords: [{ id: 'inb-1', weightLb: 175, bodyFatPct: 19.2, skeletalMuscleLb: 79.4 }],
            mesocycles: [
              { id: 'meso-ia-1', title: 'Mesociclo Propuesta IA', phase: 'adaptation', approvalStatus: 'ai_proposal' },
            ],
          },
        });
      }
      if (u.includes('/private-notes') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { id: 'n-new', content: 'Preferencia de agarre neutro.' } }, 201);
      }
      if (u.includes('/private-notes')) {
        return crearRespuestaJson({ datos: [] });
      }
      if (u.includes('/mesocycles/meso-ia-1/approve') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { id: 'meso-ia-1', approvalStatus: 'approved_by_trainer' } });
      }
      if (u.includes('/anthropometry') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { id: 'ant-1' } }, 201);
      }
      if (u.includes('/inbody') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { id: 'inb-2', weightLb: 174, bodyFatPct: 18.9 } }, 201);
      }
      if (u.includes('/physical-tests') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { id: 'pt-1' } }, 201);
      }
      return crearRespuestaJson({ dato: {} });
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/clientes/cli-99']}>
            <Routes>
              <Route path="/entrenador/clientes/:clienteId" element={<EntrenadorFichaPagina />} />
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /Carlos Méndez/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Prescribir \/ Abrir Estudio de Rutina/i })).toHaveAttribute(
      'href',
      '/entrenador/estudio-rutina/cli-99?mesocycleId=meso-ia-1',
    );
    expect(screen.getByRole('button', { name: /InBody/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mediciones/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Tests por realizar/i })).toBeInTheDocument();
    expect(screen.getByTestId('notas-privadas-entrenador')).toHaveTextContent(/nunca se envían a la IA/i);
    expect(screen.getByText(/Mesociclo Propuesta IA/i)).toBeInTheDocument();

    // QR de Acceso a la PWA
    await user.click(screen.getByRole('button', { name: /QR de Acceso a la PWA/i }));
    const modalQr = screen.getByRole('dialog');
    expect(within(modalQr).getByText(/Descarga e ingreso a la PWA/i)).toBeInTheDocument();
    await user.click(within(modalQr).getByRole('button', { name: /Listo/i }));

    // Modal InBody con captura manual controlada (sin warning uncontrolled->controlled)
    await user.click(screen.getByRole('button', { name: /InBody/i }));
    const modalInbody = screen.getByRole('dialog');
    const pesoInput = within(modalInbody).getByLabelText(/Peso total \(lb\)/i);
    await user.clear(pesoInput);
    await user.type(pesoInput, '154.5');
    await user.click(within(modalInbody).getByRole('button', { name: /✓ Guardar InBody/i }));
    expect(await screen.findByText(/Datos de InBody guardados en el perfil/i)).toBeInTheDocument();

    // Modal Mediciones
    await user.click(screen.getByRole('button', { name: /Mediciones/i }));
    const modalMed = screen.getByRole('dialog');
    await user.click(within(modalMed).getByRole('button', { name: /^Largo$/i }));
    await user.click(within(modalMed).getByRole('button', { name: /✓ Guardar mediciones/i }));
    expect(await screen.findByText(/mediciones antropométricas guardadas/i)).toBeInTheDocument();

    // Runner de Test de fuerza con cálculo en vivo 1RM Epley
    const tarjetaFuerza = screen.getByText('Test de fuerza').closest('article');
    await user.click(within(tarjetaFuerza).getByRole('button', { name: /Realizar test/i }));
    const modalTest = screen.getByRole('dialog');
    const cargaInput = within(modalTest).getByLabelText(/Carga levantada \(kg\)/i);
    const repsInput = within(modalTest).getByLabelText(/Repeticiones \(1RM o 5RM\)/i);
    await user.clear(cargaInput);
    await user.type(cargaInput, '100');
    await user.clear(repsInput);
    await user.type(repsInput, '5');
    expect(within(modalTest).getByTestId('resultado-fuerza-live')).toHaveTextContent(/116\.7 kg/i);
    await user.click(within(modalTest).getByRole('button', { name: /Guardar resultado/i }));
    expect(await screen.findByText(/Resultado del test guardado en el perfil del cliente/i)).toBeInTheDocument();

    // Nota privada 🔒
    await user.type(screen.getByLabelText(/Escribir nota privada del cliente/i), 'Preferencia de agarre neutro.');
    await user.click(screen.getByRole('button', { name: /\+ Guardar nota/i }));
    expect(await screen.findByText(/Preferencia de agarre neutro/i)).toBeInTheDocument();

    // Aprobar y publicar mesociclo
    await user.click(screen.getByRole('button', { name: /Aprobar y publicar plan/i }));
    expect(await screen.findByText(/Plan aprobado y publicado para el cliente/i)).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  }, 15000);

  test('Agenda (calendario mensual + 1 sola petición sin bucle) y Chat 100% localStorage sin 404 funcionan con 0 violaciones axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/appointments') && opciones.method === 'POST') {
        const body = JSON.parse(opciones.body);
        return crearRespuestaJson({ dato: { id: 'cita-new', ...body } }, 201);
      }
      if (u.includes('/api/v1/trainer/appointments')) {
        return crearRespuestaJson({ dato: { items: [] } });
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({ dato: { items: [{ id: 'cli-1', fullName: 'Daniela Mora' }] } });
      }
      return crearRespuestaJson({ dato: { ok: true } });
    });

    const { container: agendaContainer, unmount: unmountAgenda } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorAgendaPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /Agenda y Calendario/i })).toBeInTheDocument();
    expect(screen.queryByText(/Tus citas en otros entornos aparecen como/i)).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Mes siguiente/i })).toBeInTheDocument();
    expect(
      global.fetch.mock.calls.filter(([u]) => String(u).includes('/api/v1/trainer/appointments')).length,
    ).toBe(1);
    await user.click(screen.getByRole('button', { name: /Mes siguiente/i }));
    await user.click(screen.getByRole('button', { name: /Mes anterior/i }));
    await user.click(screen.getByRole('button', { name: /\+ Agendar cita/i }));
    const modalCita = screen.getByRole('dialog');
    await user.click(within(modalCita).getByRole('button', { name: /^Evaluación inicial$/i }));
    expect(within(modalCita).getByLabelText(/Duración/i)).toBeInTheDocument();
    await user.click(within(modalCita).getByRole('button', { name: /Confirmar cita/i }));
    expect(await screen.findByText(/Evaluación inicial/i)).toBeInTheDocument();
    expect(screen.getByText('Confirmada')).toBeInTheDocument();
    expect(await axe(agendaContainer)).toHaveNoViolations();
    unmountAgenda();

    const callsAntesChat = global.fetch.mock.calls.length;
    const { container: chatContainer, unmount: unmountChat } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorChatPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /Chats/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dictar por voz/i })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Alejandro Gómez/i).length).toBeGreaterThan(0);

    // Fijar conversación Valeria Méndez (pasa arriba del listado)
    const botonesFijar = screen.getAllByRole('button', { name: /^Fijar conversación$/i });
    await user.click(botonesFijar[0]);
    expect(screen.getAllByRole('button', { name: /^Desfijar conversación$/i }).length).toBe(2);

    const inputChat = screen.getByPlaceholderText(/Escribe un mensaje/i);
    await user.type(inputChat, 'Listo en rack 2');
    await user.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    expect(screen.getAllByText(/Listo en rack 2/i).length).toBeGreaterThan(0);

    // Con el input vacío muestra el botón de micrófono para grabar audio
    await user.click(screen.getByRole('button', { name: /Grabar nota de voz/i }));
    expect(screen.getByText(/● Grabando audio/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Enviar audio/i }));
    expect(screen.getByRole('button', { name: /Reproducir nota de voz/i })).toBeInTheDocument();
    expect(screen.getByText('0:01')).toBeInTheDocument();
    expect(global.fetch.mock.calls.length).toBe(callsAntesChat);
    expect(await axe(chatContainer)).toHaveNoViolations();
    unmountChat();

    // Persiste mensajes y estado fijado en localStorage al re-montar
    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorChatPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );
    expect(screen.getAllByText(/Listo en rack 2/i).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Desfijar conversación$/i }).length).toBe(2);
  }, 15000);

  test('EntrenadorEstudioRutinaPagina carga selector de cliente, consulta /api/v1/exercises y guarda cambios del día', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: {
            items: [{ id: 'cli-1', fullName: 'Andrés Solís' }],
          },
        });
      }
      if (u.includes('/api/v1/exercises')) {
        return crearRespuestaJson({
          datos: [
            {
              id: 'ex-remo-api',
              nameEs: 'Remo en polea baja',
              primaryMuscle: 'Dorsal',
              gifUrl: 'https://cdn.sem.test/remo-polea-baja.gif',
            },
          ],
        });
      }
      if (u.includes('/days/') && opciones.method === 'PATCH') {
        return crearRespuestaJson({ dato: { ok: true } });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/entrenador/estudio-rutina/cli-1?vista=estudio']}>
          <Routes>
            <Route path="/entrenador/estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByLabelText(/Cliente seleccionado/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+ Añadir ejercicio/i }));
    expect(await screen.findByText('Remo en polea baja')).toBeInTheDocument();
    const imgCatalogo = screen.getByRole('img', { name: 'Remo en polea baja' });
    expect(imgCatalogo).toHaveAttribute('src', 'https://cdn.sem.test/remo-polea-baja.gif');
    await user.click(screen.getAllByRole('button', { name: /^Agregar$/i })[0]);

    const imgInspector = screen.getByRole('img', { name: 'Remo en polea baja' });
    expect(imgInspector).toHaveAttribute('src', 'https://cdn.sem.test/remo-polea-baja.gif');
    fireEvent.error(imgInspector);
    expect(screen.getByRole('img', { name: 'Dorsal' }).tagName.toLowerCase()).toBe('svg');

    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));
    await waitFor(() => {
      expect(
        global.fetch.mock.calls.some(
          ([u, opts]) => String(u).includes('/days/') && opts?.method === 'PATCH',
        ),
      ).toBe(true);
    });
  });

  test('Modo Piso PWA en EntrenadorHoyPagina muestra cards Alertas/Calendario, Esta semana, AlertDetailModal con Micro-sello y Entrenando con navegación', async () => {
    const user = userEvent.setup();
    const callUuid = '11111111-1111-4111-8111-111111111111';
    const ahoraIso = new Date().toISOString();
    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/queue') && (!opciones.method || opciones.method === 'GET')) {
        return crearRespuestaJson({
          dato: {
            items: [
              {
                callId: callUuid,
                status: 'queued',
                clientId: 'cp-carlos',
                clientName: 'Carlos Rojas',
                exerciseName: 'Prensa 45°',
                machineLabel: 'Zona Piernas',
                waitLabel: '2 min',
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/trainer/floor/live')) {
        return crearRespuestaJson({
          dato: {
            activeInFloor: [
              {
                id: 'f-1',
                clientProfileId: 'cp-valeria',
                clientName: 'Valeria Mora',
                activeExercise: 'Hip Thrust en máquina',
                checkedInAt: ahoraIso,
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/trainer/appointments')) {
        return crearRespuestaJson({
          dato: {
            items: [
              {
                id: 'cit-hoy-1',
                scheduledAt: ahoraIso,
                clientName: 'Alejandro',
                title: 'InBody Alej.',
              },
            ],
          },
        });
      }
      return crearRespuestaJson({ dato: { ok: true } });
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/hoy']}>
            <Routes>
              <Route path="/entrenador" element={<EntrenadorLayout modoInicial="piso" />}>
                <Route path="hoy" element={<EntrenadorHoyPagina />} />
                <Route
                  path="clientes/:clienteId"
                  element={<div data-testid="ficha-cliente-piso">Ficha móvil cliente</div>}
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText('Valeria Mora')).toBeInTheDocument();
    expect(await screen.findByText(/Carlos Rojas/i)).toBeInTheDocument();
    expect(screen.getByTestId('entrenador-layout')).toHaveAttribute('data-modo-entrenador', 'piso');
    expect(screen.getByText(/^Alertas$/i)).toBeInTheDocument();
    expect(screen.getByText(/^Calendario$/i)).toBeInTheDocument();
    expect(screen.getByText(/Esta semana/i)).toBeInTheDocument();
    expect(screen.getByText(/Agenda de citas/i)).toBeInTheDocument();
    expect(screen.getByText(/Entrenando/i)).toBeInTheDocument();

    // Tocar alerta abre AlertDetailModal -> Voy yo -> Hecho -> Micro-sello Biomecánico
    await user.click(screen.getByRole('button', { name: /Carlos Rojas/i }));
    const alertModal = screen.getByRole('dialog');
    expect(within(alertModal).getByText('Prensa 45°')).toBeInTheDocument();
    expect(within(alertModal).getByText('Zona Piernas')).toBeInTheDocument();
    await user.click(within(alertModal).getByRole('button', { name: /Voy yo/i }));

    await user.click(screen.getByRole('button', { name: /Carlos Rojas/i }));
    const alertModal2 = screen.getByRole('dialog');
    await user.click(within(alertModal2).getByRole('button', { name: /Hecho/i }));

    expect(await screen.findByText(/Cerrado ·/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /✓ Dominada/i }));
    await waitFor(() => {
      expect(
        global.fetch.mock.calls.some(
          ([u, opts]) => String(u).includes(`/${callUuid}/stamp`) && opts?.method === 'POST',
        ),
      ).toBe(true);
    });

    expect(await axe(container)).toHaveNoViolations();

    // Tocar cliente en Entrenando navega a su ficha/rutina móvil
    await user.click(screen.getByRole('button', { name: /Valeria Mora/i }));
    expect(await screen.findByTestId('ficha-cliente-piso')).toBeInTheDocument();
  });

  test('EntrenadorEstudioRutinaPagina carga automáticamente mesociclo real desde /profile cuando abre sin ?mesocycleId= y bloquea PATCH en Día 0 sin mesociclos', async () => {
    const user = userEvent.setup();
    const clienteUuid = '11111111-1111-4111-8111-111111111111';
    const mesoUuid = '22222222-2222-4222-8222-222222222222';
    const semanaUuid = '33333333-3333-4333-8333-333333333333';
    const diaUuid = '44444444-4444-4444-8444-444444444444';

    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients/') && u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { id: clienteUuid, fullName: 'Laura Méndez' },
            mesocycles: [{ id: mesoUuid, title: 'Mesociclo Real BD', status: 'draft' }],
          },
        });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoUuid}`)) {
        return crearRespuestaJson({
          dato: {
            id: mesoUuid,
            title: 'Mesociclo Real BD',
            status: 'draft',
            weeks: [
              {
                id: semanaUuid,
                weekNumber: 1,
                days: [
                  {
                    id: diaUuid,
                    dayNumber: 1,
                    label: 'Día 1 · Empuje Real BD',
                    items: [
                      {
                        id: 'it-real-1',
                        exerciseId: 'ex-real-1',
                        nameEs: 'Press militar con mancuernas',
                        primaryMuscle: 'Hombro',
                        sets: 3,
                        targetReps: '10',
                        targetWeightKg: 18,
                      },
                    ],
                  },
                ],
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: { items: [{ id: clienteUuid, fullName: 'Laura Méndez' }] },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    const { unmount } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${clienteUuid}`]}>
          <Routes>
            <Route path="/entrenador/estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    const tarjetaMesoReal = await screen.findByRole('button', { name: /Abrir Mesociclo Real BD/i });
    await user.click(tarjetaMesoReal);

    expect(await screen.findByText('Press militar con mancuernas')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Día 1 · Empuje Real BD/i })).toBeInTheDocument();
    unmount();

    // Escenario Día 0 sin mesociclos: muestra banner y evita PATCH contra meso-activo-1 / dia-1
    global.fetch.mockReset();
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients/') && u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { id: clienteUuid, fullName: 'Cliente Día 0', onboardingState: 'day_zero' },
            mesocycles: [],
          },
        });
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: { items: [{ id: clienteUuid, fullName: 'Cliente Día 0' }] },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${clienteUuid}?vista=estudio`]}>
          <Routes>
            <Route path="/entrenador/estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByTestId('banner-sin-mesociclo')).toHaveTextContent(/\+ Nuevo Mesociclo/i);
    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));
    expect(
      global.fetch.mock.calls.some(([u, opts]) => String(u).includes('/days/') && opts?.method === 'PATCH'),
    ).toBe(false);
  });

  test('EntrenadorEstudioRutinaPagina renderiza weeks[0].days[0].exercises del backend (nameEs, reps, trainerLocked) y envía exercises + title en PATCH', async () => {
    const user = userEvent.setup();
    const clienteUuid = '11111111-1111-4111-8111-111111111111';
    const mesoUuid = '22222222-2222-4222-8222-222222222222';
    const semanaUuid = '33333333-3333-4333-8333-333333333333';
    const diaUuid = '44444444-4444-4444-8444-444444444444';
    const exCatalogoUuid = '55555555-5555-4555-8555-555555555555';
    const routineExUuid = '66666666-6666-4666-8666-666666666666';

    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients/') && u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { id: clienteUuid, fullName: 'Laura Méndez' },
            mesocycles: [{ id: mesoUuid, title: 'Mesociclo Contrato Real', status: 'draft' }],
          },
        });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoUuid}/days/${diaUuid}`) && opciones.method === 'PATCH') {
        return crearRespuestaJson({ dato: { ok: true } });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoUuid}`)) {
        return crearRespuestaJson({
          dato: {
            id: mesoUuid,
            title: 'Mesociclo Contrato Real',
            approvalStatus: 'draft',
            weeks: [
              {
                id: semanaUuid,
                weekNumber: 1,
                days: [
                  {
                    id: diaUuid,
                    dayIndex: 1,
                    title: 'Día 1 · Tracción Backend',
                    exercises: [
                      {
                        id: routineExUuid,
                        exerciseId: exCatalogoUuid,
                        nameEs: 'Jalón supino en polea',
                        primaryMuscleGroup: 'Dorsal',
                        sets: 4,
                        reps: '8-10',
                        targetWeightKg: null,
                        restSeconds: 120,
                        trainerLocked: true,
                        whyNote: 'Estabilidad escapular sin molestia lumbar',
                        gifUrl: 'https://cdn.sem.test/jalon-supino.gif',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: { items: [{ id: clienteUuid, fullName: 'Laura Méndez' }] },
        });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${clienteUuid}?vista=estudio`]}>
          <Routes>
            <Route path="/entrenador/estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByText('Jalón supino en polea')).toBeInTheDocument();
    const imgInspectorBackend = screen.getByRole('img', { name: 'Jalón supino en polea' });
    expect(imgInspectorBackend).toHaveAttribute('src', 'https://cdn.sem.test/jalon-supino.gif');
    fireEvent.error(imgInspectorBackend);
    expect(screen.getByRole('img', { name: 'Dorsal' }).tagName.toLowerCase()).toBe('svg');
    expect(screen.getByRole('heading', { level: 2, name: /Día 1 · Tracción Backend/i })).toBeInTheDocument();
    expect(screen.queryByText(/Dorsal · 4 × 8-10/i)).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('8-10')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Estabilidad escapular sin molestia lumbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bloqueado/i })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));

    await waitFor(() => {
      const patchCall = global.fetch.mock.calls.find(
        ([u, opts]) => String(u).includes(`/days/${diaUuid}`) && opts?.method === 'PATCH',
      );
      expect(patchCall).toBeTruthy();
      const body = JSON.parse(patchCall[1].body);
      expect(body.title).toBe('Día 1 · Tracción Backend');
      expect(body.exercises).toEqual([
        {
          exerciseId: exCatalogoUuid,
          sortOrder: 1,
          sets: 4,
          reps: '8-10',
          targetWeightKg: null,
          restSeconds: 120,
          trainerLocked: true,
          whyNote: 'Estabilidad escapular sin molestia lumbar',
        },
      ]);
    });
  });

  test('ModalQrPwaCliente genera QR SVG real escaneable y enlace clickable para activar o pre-rellenar login', () => {
    const credsToken = generarCredencialesPwaCliente({
      fullName: 'Sofía Méndez',
      email: 'sofia@sem.fit',
      activationToken: 'tok-qr-77',
    });
    expect(credsToken.inviteUrl).toBe(`${window.location.origin}/activar/tok-qr-77`);

    const credsLogin = generarCredencialesPwaCliente({
      fullName: 'Sofía Méndez',
      email: 'sofia@sem.fit',
    });
    expect(credsLogin.inviteUrl).toBe(
      `${window.location.origin}/login?correo=sofia%40sem.fit`,
    );

    const { rerender } = render(
      <I18nProveedor idiomaInicial="es">
        <ModalQrPwaCliente
          abierto
          onCerrar={() => {}}
          cliente={{ fullName: 'Sofía Méndez', email: 'sofia@sem.fit', activationToken: 'tok-qr-77' }}
        />
      </I18nProveedor>,
    );

    const qrSvg = screen.getByRole('img', { name: /Código QR para descargar PWA SEM/i });
    expect(qrSvg.tagName.toLowerCase()).toBe('svg');
    expect(qrSvg.querySelector('rect[fill="#FAF9F5"]')).toBeInTheDocument();
    expect(qrSvg.querySelector('path[fill="currentColor"]')).toHaveAttribute('d', expect.stringMatching(/^M\d+,\d+h1v1h-1z/));

    const enlaceToken = screen.getByRole('link', { name: credsToken.inviteUrl });
    expect(enlaceToken).toHaveAttribute('href', credsToken.inviteUrl);
    expect(enlaceToken).toHaveAttribute('target', '_blank');

    rerender(
      <I18nProveedor idiomaInicial="es">
        <ModalQrPwaCliente
          abierto
          onCerrar={() => {}}
          cliente={{ fullName: 'Sofía Méndez', email: 'sofia@sem.fit' }}
        />
      </I18nProveedor>,
    );

    const enlaceLogin = screen.getByRole('link', { name: credsLogin.inviteUrl });
    expect(enlaceLogin).toHaveAttribute('href', credsLogin.inviteUrl);
  });

  test('Estudio de Rutina inserta UUID real al crear ejercicio propio (+ Crear propio) y resuelve UUIDs de BD en + Generar antes de PATCH', async () => {
    const user = userEvent.setup();
    const clienteUuid = '11111111-1111-4111-8111-111111111111';
    const mesoUuid = '22222222-2222-4222-8222-222222222222';
    const semanaUuid = '33333333-3333-4333-8333-333333333333';
    const diaUuid = '44444444-4444-4444-8444-444444444444';
    const privadoUuid = '77777777-7777-4777-8777-777777777777';
    const catGobletUuid = '88888888-8888-4888-8888-888888888881';
    const catSquatUuid = '88888888-8888-4888-8888-888888888882';
    const catPressUuid = '88888888-8888-4888-8888-888888888883';
    const catRemoUuid = '88888888-8888-4888-8888-888888888884';
    const catFaceUuid = '88888888-8888-4888-8888-888888888885';

    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients/') && u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { id: clienteUuid, fullName: 'Laura Méndez' },
            mesocycles: [{ id: mesoUuid, title: 'Mesociclo Real', status: 'draft' }],
          },
        });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoUuid}/days/${diaUuid}`) && opciones.method === 'PATCH') {
        return crearRespuestaJson({ dato: { ok: true } });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoUuid}`)) {
        return crearRespuestaJson({
          dato: {
            id: mesoUuid,
            title: 'Mesociclo Real',
            approvalStatus: 'draft',
            weeks: [
              {
                id: semanaUuid,
                weekNumber: 1,
                days: [{ id: diaUuid, dayIndex: 1, title: 'Día 1 · Prueba UUID', exercises: [] }],
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/exercises')) {
        return crearRespuestaJson({
          datos: [
            { id: catSquatUuid, slug: 'barbell-back-squat', nameEs: 'Sentadilla trasera con barra', primaryMuscleGroup: 'quadriceps' },
            { id: catGobletUuid, slug: 'goblet-squat-heel-elevated', nameEs: 'Sentadilla Goblet con talones elevados', primaryMuscleGroup: 'quadriceps' },
            { id: catPressUuid, slug: 'dumbbell-incline-bench-press', nameEs: 'Press inclinado con mancuernas', primaryMuscleGroup: 'chest' },
            { id: catRemoUuid, slug: 'chest-supported-row-machine', nameEs: 'Remo con pecho apoyado en máquina', primaryMuscleGroup: 'back' },
            { id: catFaceUuid, slug: 'cable-face-pull', nameEs: 'Jalón a la cara en polea (Face Pull)', primaryMuscleGroup: 'shoulders' },
          ],
        });
      }
      if (u.includes('/api/v1/trainer/exercises/private') && opciones.method === 'POST') {
        return crearRespuestaJson(
          {
            dato: {
              exercise: {
                id: privadoUuid,
                scope: 'trainer_private',
                name_es: 'Remo Landmine Unilateral',
                primary_muscle_group: 'Dorsal',
              },
              visibility: 'private_only',
            },
          },
          201,
        );
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({ dato: { items: [{ id: clienteUuid, fullName: 'Laura Méndez' }] } });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${clienteUuid}?vista=estudio`]}>
          <Routes>
            <Route path="/entrenador/estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: /Día 1 · Prueba UUID/i })).toBeInTheDocument();

    // 1. + Generar resuelve UUIDs reales del catálogo en BD
    await user.click(screen.getByRole('button', { name: /\+ Generar/i }));
    expect(await screen.findByText(/Press inclinado con mancuernas/i)).toBeInTheDocument();

    // 2. + Crear propio inserta el UUID devuelto en dato.exercise.id
    await user.click(screen.getByRole('button', { name: /\+ Añadir ejercicio/i }));
    await user.click(screen.getByRole('button', { name: /\+ Crear propio/i }));
    await user.type(screen.getByLabelText(/Nombre del ejercicio/i), 'Remo Landmine Unilateral');
    await user.click(screen.getByRole('button', { name: /✓ Crear para mí y añadir/i }));

    expect(await screen.findByText('Remo Landmine Unilateral')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));

    await waitFor(() => {
      const patchCall = global.fetch.mock.calls.find(
        ([u, opts]) => String(u).includes(`/days/${diaUuid}`) && opts?.method === 'PATCH',
      );
      expect(patchCall).toBeTruthy();
      const body = JSON.parse(patchCall[1].body);
      expect(body.exercises.length).toBe(5);
      for (const ex of body.exercises) {
        expect(ex.exerciseId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      }
      expect(body.exercises.some((ex) => ex.exerciseId === privadoUuid)).toBe(true);
      expect(body.exercises.some((ex) => ex.exerciseId === catPressUuid)).toBe(true);
    });
  }, 15000);

  test('Estudio de Rutina bloquea PATCH preventivamente si algún ejercicio carece de UUID válido', async () => {
    const user = userEvent.setup();
    const clienteUuid = '11111111-1111-4111-8111-111111111111';
    const mesoUuid = '22222222-2222-4222-8222-222222222222';
    const semanaUuid = '33333333-3333-4333-8333-333333333333';
    const diaUuid = '44444444-4444-4444-8444-444444444444';

    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients/') && u.includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { id: clienteUuid, fullName: 'Laura Méndez' },
            mesocycles: [{ id: mesoUuid, title: 'Mesociclo Sin Catalogo', status: 'draft' }],
          },
        });
      }
      if (u.includes(`/api/v1/trainer/mesocycles/${mesoUuid}`)) {
        return crearRespuestaJson({
          dato: {
            id: mesoUuid,
            title: 'Mesociclo Sin Catalogo',
            approvalStatus: 'draft',
            weeks: [
              {
                id: semanaUuid,
                weekNumber: 1,
                days: [{ id: diaUuid, dayIndex: 1, title: 'Día 1 · Validación', exercises: [] }],
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/exercises')) {
        return crearRespuestaJson({ datos: [] });
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({ dato: { items: [{ id: clienteUuid, fullName: 'Laura Méndez' }] } });
      }
      return crearRespuestaJson({ dato: {} });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${clienteUuid}?vista=estudio`]}>
          <Routes>
            <Route path="/entrenador/estudio-rutina/:clienteId" element={<EntrenadorEstudioRutinaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: /Día 1 · Validación/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /\+ Generar/i }));
    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));

    expect(await screen.findByText(/no tiene un UUID válido del catálogo/i)).toBeInTheDocument();
    expect(
      global.fetch.mock.calls.some(([u, opts]) => String(u).includes('/days/') && opts?.method === 'PATCH'),
    ).toBe(false);
  });

  test('Modal Escanear QR de cliente registra check-in válido con Simular QR Verde y NO muestra toast de éxito si API responde 422', async () => {
    const user = userEvent.setup();
    const clienteUuid = '11111111-1111-4111-8111-111111111111';
    const branchUuid = '22222222-2222-4222-8222-222222222222';
    let enSala = [];

    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/queue')) {
        return crearRespuestaJson({ dato: { items: [] } });
      }
      if (u.includes('/api/v1/trainer/appointments')) {
        return crearRespuestaJson({ dato: { items: [] } });
      }
      if (u.includes('/api/v1/trainer/floor/live')) {
        return crearRespuestaJson({ dato: { activeInFloor: enSala } });
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: {
            items: [
              {
                id: clienteUuid,
                fullName: 'Cliente Activo Demo',
                nationalId: '1-1000-0011',
                paymentStatus: 'paid',
                appState: 'active',
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/reception/check-in') && opciones.method === 'POST') {
        const body = JSON.parse(opciones.body);
        if (body.method === 'qr_hmac' && body.qrToken === 'QR-INVALIDO-999') {
          return crearRespuestaJson(
            { error: { codigo: 'QR_EXPIRADO_O_INVALIDO', mensaje: 'Formato de QR de entrada inválido.' } },
            422,
          );
        }
        enSala = [
          {
            id: 'att-1',
            clientProfileId: clienteUuid,
            clientName: 'Cliente Activo Demo',
            checkedInAt: new Date().toISOString(),
          },
        ];
        return crearRespuestaJson({
          dato: {
            attendanceId: 'att-1',
            entryGranted: true,
            checkInMethod: body.method,
            memberSummary: { clientProfileId: clienteUuid, fullName: 'Cliente Activo Demo' },
            paymentSemaphore: 'green',
          },
        });
      }
      return crearRespuestaJson({ dato: { ok: true } });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/hoy']}>
            <Routes>
              <Route path="/entrenador" element={<EntrenadorLayout modoInicial="piso" />}>
                <Route path="hoy" element={<EntrenadorHoyPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    // 1. Error 422 en QR manual: NO muestra toast de éxito y sí el mensaje real de la API
    await user.click(screen.getByRole('button', { name: /Escanear QR de cliente/i }));
    await user.type(
      screen.getByRole('textbox', { name: /Código QR de entrada manual/i }),
      'QR-INVALIDO-999',
    );
    await user.click(screen.getByRole('button', { name: /Validar QR/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Formato de QR de entrada inválido.');
    expect(screen.queryByText(/Asistencia QR registrada/i)).not.toBeInTheDocument();

    // 2. Simular QR Verde: envía check-in válido y agrega cliente a lista Entrenando
    await user.click(screen.getByRole('button', { name: /Simular QR Verde/i }));

    await waitFor(() => {
      const checkInCall = global.fetch.mock.calls.find(
        ([u, opts]) =>
          String(u).includes('/api/v1/reception/check-in') &&
          opts?.method === 'POST' &&
          JSON.parse(opts.body).method === 'trainer_scanner',
      );
      expect(checkInCall).toBeTruthy();
      expect(JSON.parse(checkInCall[1].body)).toEqual({
        method: 'trainer_scanner',
        clientProfileId: clienteUuid,
      });
    });

    expect(await screen.findByText('Cliente Activo Demo')).toBeInTheDocument();
  });

  test('Estudio de Rutina muestra skeleton sin flashear mock mientras carga y limpia error, estado sucio y Copiloto IA al cambiar de cliente', async () => {
    const user = userEvent.setup();
    const cli1Uuid = '11111111-1111-4111-8111-111111111111';
    const cli2Uuid = '22222222-2222-4222-8222-222222222222';
    const meso1Uuid = '33333333-3333-4333-8333-333333333333';
    const meso2Uuid = '44444444-4444-4444-8444-444444444444';
    const day1Uuid = '55555555-5555-4555-8555-555555555555';
    const day2Uuid = '66666666-6666-4666-8666-666666666666';

    let resolverClientes;
    const promesaClientes = new Promise((resolve) => {
      resolverClientes = resolve;
    });

    global.fetch.mockImplementation((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients') && !u.includes('/profile')) {
        return promesaClientes;
      }
      if (u.includes(`/clients/${cli1Uuid}/profile`)) {
        return crearRespuestaJson({
          dato: {
            client: { id: cli1Uuid, fullName: 'Ana Herrera', primaryGoal: 'Fuerza' },
            mesocycles: [{ id: meso1Uuid, title: 'Meso Real Ana', phase: 'strength' }],
          },
        });
      }
      if (u.includes(`/clients/${cli2Uuid}/profile`)) {
        return crearRespuestaJson({
          dato: {
            client: { id: cli2Uuid, fullName: 'Bruno Rojas', primaryGoal: 'Movilidad' },
            mesocycles: [{ id: meso2Uuid, title: 'Meso Real Bruno', phase: 'adaptation' }],
          },
        });
      }
      if (u.includes('/days/') && opciones.method === 'PATCH') {
        return crearRespuestaJson({ error: { mensaje: 'Revisa los campos enviados.' } }, 422);
      }
      if (u.includes(`/mesocycles/${meso1Uuid}`)) {
        return crearRespuestaJson({
          dato: {
            id: meso1Uuid,
            title: 'Meso Real Ana',
            phase: 'strength',
            weeks: [
              {
                id: 'w-1',
                weekNumber: 1,
                days: [
                  {
                    id: day1Uuid,
                    label: 'Día 1',
                    exercises: [
                      {
                        id: 're-a',
                        exerciseId: '77777777-7777-4777-8777-777777777777',
                        nameEs: 'Sentadilla frontal real',
                        sets: 4,
                        reps: '6',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        });
      }
      if (u.includes(`/mesocycles/${meso2Uuid}`)) {
        return crearRespuestaJson({
          dato: {
            id: meso2Uuid,
            title: 'Meso Real Bruno',
            phase: 'adaptation',
            weeks: [
              {
                id: 'w-2',
                weekNumber: 1,
                days: [
                  {
                    id: day2Uuid,
                    label: 'Día 1',
                    exercises: [
                      {
                        id: 're-b',
                        exerciseId: '88888888-8888-4888-8888-888888888888',
                        nameEs: 'Remo en máquina real',
                        sets: 3,
                        reps: '12',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        });
      }
      if (u.includes('/api/v1/exercises')) {
        return crearRespuestaJson({
          datos: [
            { id: '99999999-9999-4999-8999-999999999901', nameEs: 'Press militar con mancuernas', primaryMuscle: 'Hombro' },
            { id: '99999999-9999-4999-8999-999999999902', nameEs: 'Press inclinado con mancuernas', primaryMuscle: 'Pectoral' },
            { id: '99999999-9999-4999-8999-999999999903', nameEs: 'Fondos en paralelas asistidos', primaryMuscle: 'Pectoral' },
            { id: '99999999-9999-4999-8999-999999999904', nameEs: 'Elevaciones laterales en polea', primaryMuscle: 'Hombro' },
            { id: '99999999-9999-4999-8999-999999999905', nameEs: 'Extensión de tríceps en polea', primaryMuscle: 'Tríceps' },
            { id: '99999999-9999-4999-8999-999999999906', nameEs: 'Press de pecho en máquina', primaryMuscle: 'Pectoral' },
          ],
        });
      }
      return crearRespuestaJson({ dato: { ok: true } });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={[`/entrenador/estudio-rutina/${cli1Uuid}?vista=estudio`]}>
          <Routes>
            <Route
              path="/entrenador/estudio-rutina/:clienteId"
              element={<EntrenadorEstudioRutinaPagina />}
            />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    // Mientras carga, renderiza skeleton limpio sin mostrar textos mock
    expect(screen.getByTestId('estudio-rutina-skeleton')).toBeInTheDocument();
    expect(screen.queryByText(/MESOCICLO 1 — Hipertrofia Controlada/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Prensa inclinada 45°/i)).not.toBeInTheDocument();

    resolverClientes({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: () =>
        Promise.resolve({
          dato: {
            items: [
              { id: cli1Uuid, fullName: 'Ana Herrera' },
              { id: cli2Uuid, fullName: 'Bruno Rojas' },
            ],
          },
        }),
    });

    expect(await screen.findByText('Sentadilla frontal real')).toBeInTheDocument();

    // Generar estado sucio, consulta al Copiloto IA y error 422 en PATCH
    await user.type(
      screen.getByPlaceholderText(/Pide un ajuste de volumen, carga o descanso/i),
      'Subir a 6 ejercicios y bajar a 8 repes',
    );
    await user.click(screen.getByRole('button', { name: /Consultar Copiloto IA/i }));
    expect(await screen.findByTestId('estudio-dia-sucio')).toBeInTheDocument();
    const logCopiloto = screen.getByRole('log', { name: /Historial del Copiloto IA/i });
    expect(within(logCopiloto).getByText(/Subir a 6 ejercicios y bajar a 8 repes/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar cambios del día/i }));
    expect(await screen.findByText('Revisa los campos enviados.')).toBeInTheDocument();

    // Cambiar de cliente limpia banner de error, estado sucio y chat del Copiloto IA inmediatamente
    await user.selectOptions(screen.getByLabelText(/Cliente seleccionado/i), cli2Uuid);
    expect(await screen.findByText('Remo en máquina real')).toBeInTheDocument();
    expect(screen.queryByText('Revisa los campos enviados.')).not.toBeInTheDocument();
    expect(screen.queryByTestId('estudio-dia-sucio')).not.toBeInTheDocument();
    const logCopilotoNuevo = screen.getByRole('log', { name: /Historial del Copiloto IA/i });
    expect(within(logCopilotoNuevo).queryByText(/Subir a 6 ejercicios y bajar a 8 repes/i)).not.toBeInTheDocument();
  });

  test('Entorno B2B oculta + Agregar usuario en /clientes, muestra nombres reales en modal y persiste Modo Estudio Desktop en sessionStorage', async () => {
    window.innerWidth = 1280;
    window.sessionStorage.clear();
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson({
          dato: { items: [{ id: '11111111-1111-4111-8111-111111111111', fullName: 'Cliente Demo B2B' }] },
        });
      }
      return crearRespuestaJson({ dato: { items: [] } });
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'tr-1', fullName: 'Entrenador Mixto Demo', role: 'TRAINER' },
            entornoActivo: {
              tenantId: 'ten-b2b',
              slug: 'demo-b2b',
              name: 'Gimnasio Demo SEM B2B',
              tenantType: 'gym_b2b',
              role: 'trainer',
            },
            entornos: [
              {
                tenantId: 'ten-b2b',
                slug: 'demo-b2b',
                name: 'Gimnasio Demo SEM B2B',
                tenantType: 'gym_b2b',
                role: 'trainer',
                branchName: 'Sede Demo Norte',
              },
              {
                tenantId: 'ten-ind',
                slug: 'espacio-entrenador-demo',
                name: 'Espacio Personal Entrenador Demo',
                tenantType: 'independent',
                role: 'trainer',
              },
            ],
          }}
        >
          <OfflineProveedor>
            <MemoryRouter initialEntries={['/entrenador/clientes']}>
              <Routes>
                <Route path="/entrenador" element={<EntrenadorLayout />}>
                  <Route path="clientes" element={<EntrenadorClientesPagina />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </OfflineProveedor>
        </SesionProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText('Cliente Demo B2B')).toBeInTheDocument();
    // En entorno B2B se oculta + Agregar usuario y se muestra Cartera de sede · Gimnasio Demo SEM B2B
    expect(screen.queryByRole('button', { name: /\+ Agregar usuario/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Cartera de sede · Gimnasio Demo SEM B2B/i)).toBeInTheDocument();
    expect(screen.getByText(/Altas gestionadas por Sede/i)).toBeInTheDocument();

    // Header tiene ancho ampliado para mostrar nombre del entorno sin truncar
    const btnEntorno = screen.getByRole('button', { name: /Gimnasio Demo SEM B2B/i });
    expect(btnEntorno.className).toContain('xl:max-w-[320px]');
    await user.click(btnEntorno);

    // Modal Cambiar entorno muestra los nombres reales distintos (no múltiples "Espacio SEM")
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Gimnasio Demo SEM B2B')).toBeInTheDocument();
    expect(within(dialog).getByText('Espacio Personal Entrenador Demo')).toBeInTheDocument();
    expect(within(dialog).queryByText('Espacio SEM')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Cancelar/i }));

    // Cambiar manualmente a Modo Piso PWA persiste en sessionStorage
    await user.click(screen.getByRole('button', { name: /Modo Piso PWA/i }));
    expect(window.sessionStorage.getItem('sem_modo_entrenador')).toBe('piso');
  });

  test('EntrenadorHoyPagina en Modo Estudio muestra mini calendario semanal estilo PWA y charts de Citas por día y Actividad en vivo', async () => {
    const hoyIso = new Date().toISOString();
    global.fetch.mockImplementation((url) => {
      const u = String(url);
      if (u.includes('/api/v1/trainer/appointments')) {
        return crearRespuestaJson({
          datos: [
            { id: 'cita-1', title: 'Evaluación Biomecánica', scheduledAt: hoyIso },
          ],
        });
      }
      if (u.includes('/api/v1/trainer/floor')) {
        return crearRespuestaJson({
          dato: { activeInFloor: [{ clientProfileId: 'cli-1', clientName: 'Marco Brenes' }] },
        });
      }
      return crearRespuestaJson({ datos: [] });
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <OfflineProveedor>
          <MemoryRouter initialEntries={['/entrenador/hoy']}>
            <Routes>
              <Route path="/entrenador" element={<EntrenadorLayout modoInicial="estudio" />}>
                <Route path="hoy" element={<EntrenadorHoyPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </OfflineProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Esta semana · Agenda/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Citas por día/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Actividad en vivo/i })).toBeInTheDocument();
    expect(screen.getByText(/Evaluación Biomecánica/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

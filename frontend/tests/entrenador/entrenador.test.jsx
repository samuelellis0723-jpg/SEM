import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { OfflineProveedor } from '../../src/contextos/OfflineContexto.jsx';
import { EntrenadorBandejaIaPagina } from '../../src/paginas/entrenador/EntrenadorBandejaIaPagina.jsx';
import { EntrenadorEstudioRutinaPagina } from '../../src/paginas/entrenador/EntrenadorEstudioRutinaPagina.jsx';
import { EntrenadorFichaPagina } from '../../src/paginas/entrenador/EntrenadorFichaPagina.jsx';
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

  test('conmuta entre Modo Estudio Desktop y Modo Piso PWA y muestra Notas privadas 🔒 en Ficha', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/profile')) {
        return crearRespuestaJson({
          dato: {
            client: { fullName: 'Laura Méndez' },
            biomechanics: { goalText: 'Recomposición y rodilla sana', jointFlags: ['Rodilla izquierda'] },
          },
        });
      }
      if (String(url).includes('/private-notes')) {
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
    expect(screen.getByTestId('notas-privadas-entrenador')).toBeInTheDocument();
    expect(screen.getByText(/nunca se envían a la IA/i)).toBeInTheDocument();
    expect(screen.getByText(/14 Tests físicos táctiles/i)).toBeInTheDocument();

    // Conmutar a Modo Piso PWA (1 pulgar) -> aparece Micro-Tarjeta Táctica y bottom nav
    await user.click(screen.getByRole('button', { name: /Modo Piso PWA/i }));
    expect(screen.getByTestId('entrenador-layout')).toHaveAttribute('data-modo-entrenador', 'piso');
    expect(screen.getByTestId('micro-tarjeta-tactica')).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  });

  test('Estudio de Rutina usa ModalAccesible para + Añadir día y Copiloto IA bajo demanda respeta candados 🔒', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/copilot/stream') && opciones.method === 'POST') {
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

    // + Añadir día abre ModalAccesible (sin window.prompt)
    await user.click(screen.getByRole('button', { name: /\+ Añadir día/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Etiqueta del día/i), 'Día 2 · Torso');
    await user.click(screen.getByRole('button', { name: /Guardar día/i }));
    expect(screen.getByRole('button', { name: /Día 2 · Torso/i })).toBeInTheDocument();

    // Consultar Copiloto IA bajo demanda envía lockedExerciseIds
    await user.type(
      screen.getByPlaceholderText(/Sugiere ajuste de volumen/i),
      'Ajustar volumen de isquiosurales',
    );
    await user.click(screen.getByRole('button', { name: /Consultar Copiloto IA/i }));

    await waitFor(() => {
      const llamadaCopiloto = global.fetch.mock.calls.find(([u]) =>
        String(u).includes('/copilot/stream'),
      );
      expect(llamadaCopiloto).toBeTruthy();
      const cuerpo = JSON.parse(llamadaCopiloto[1].body);
      expect(cuerpo.lockedExerciseIds).toContain('ex-prensa-45');
    });

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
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
      if (String(url).includes('/api/v1/ai/routines/generate') && opciones.method === 'POST') {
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
    expect(screen.getByText(/Alerta determinista Día 21 \(\$0\)/i)).toBeInTheDocument();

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

    // Pagos independiente 100 % manuales SIN IA
    const { container: pagosContainer } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EntrenadorPagosPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );
    expect(screen.getByText(/100 % Manual · Sin IA \(\$0\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Registrar pago manual/i }));
    expect(await screen.findByText(/Pago manual registrado correctamente/i)).toBeInTheDocument();

    const axePagos = await axe(pagosContainer);
    expect(axePagos).toHaveNoViolations();
  });
});

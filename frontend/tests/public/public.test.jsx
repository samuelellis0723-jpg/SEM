import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VisorAnatomico } from '../../src/componentes/anatomia/VisorAnatomico.jsx';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { SesionProveedor } from '../../src/contextos/SesionContexto.jsx';
import { TemaTenantProveedor } from '../../src/contextos/TemaTenantContexto.jsx';
import { ActivarCuentaPagina } from '../../src/paginas/publico/ActivarCuentaPagina.jsx';
import { LandingConciergePagina } from '../../src/paginas/publico/LandingConciergePagina.jsx';
import { LoginPagina } from '../../src/paginas/publico/LoginPagina.jsx';
import { SelectorEntornoPagina } from '../../src/paginas/publico/SelectorEntornoPagina.jsx';
import { TenantPortadaPagina } from '../../src/paginas/publico/TenantPortadaPagina.jsx';
import { RutaTenant } from '../../src/rutas/RutaTenant.jsx';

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

describe('SEM Frontend — Vistas Públicas, VisorAnatomico y TemaTenantContexto', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('style');
    document.head.querySelectorAll('link[rel="manifest"], meta[name="theme-color"]').forEach((n) => {
      n.remove();
    });
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = fetchOriginal;
  });

  test('renderiza Landing Concierge exclusiva SEM, cambia idioma ES/EN, envía formulario Concierge y cumple jest-axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/public/concierge-requests') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { requestId: 'req-101', status: 'pending' } }, 201);
      }
      return crearRespuestaJson({}, 404);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/']}>
          <LandingConciergePagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(
      screen.getByText(/SEM no tiene registro abierto para clientes sueltos/i),
    ).toBeInTheDocument();

    // Cambio de idioma ES -> EN -> ES
    await user.click(screen.getByRole('button', { name: /^EN\b/i }));
    expect(
      screen.getByRole('heading', { level: 1, name: /Biomechanical prescription with human/i }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');

    await user.click(screen.getByRole('button', { name: /^ES\b/i }));
    expect(
      screen.getByRole('heading', { level: 1, name: /Prescripción biomecánica con criterio/i }),
    ).toBeInTheDocument();

    // Envío de formulario Concierge
    await user.type(screen.getByLabelText(/Nombre del gimnasio/i), 'Estudio Fuerza Norte');
    await user.type(screen.getByLabelText(/Nombre de contacto/i), 'Ana Morales');
    await user.type(screen.getByLabelText(/Correo electrónico/i), 'ana@fuerzanorte.cr');
    await user.type(screen.getByLabelText(/WhatsApp de contacto/i), '+506 8888-1234');
    await user.click(screen.getByRole('button', { name: /Enviar solicitud Concierge/i }));

    expect(
      await screen.findByText(/Solicitud recibida en Bandeja Concierge/i),
    ).toBeInTheDocument();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/public/concierge-requests'),
      expect.objectContaining({ method: 'POST' }),
    );

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  }, 15000);

  test('<VisorAnatomico /> aplica feColorMatrix, respeta isActive y renderiza TarjetaRespaldoPrivado con solicitud a SEM', async () => {
    const user = userEvent.setup();
    const onSolicitar = jest.fn().mockResolvedValue({ requestId: 'anim-1' });

    const { rerender, container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <VisorAnatomico
            ejercicio={{
              id: 'ej-1',
              nameEs: 'Sentadilla búlgara',
              primaryMuscle: 'Cuádriceps',
              animationUrl: 'https://cdn.sem.fit/animations/bulgara.gif',
              posterUrl: 'https://cdn.sem.fit/animations/bulgara-poster.png',
            }}
            isActive
          />
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByTestId('visor-anatomico')).toHaveAttribute('data-active', 'true');
    expect(container.querySelector('feColorMatrix')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Sentadilla búlgara/i })).toHaveAttribute(
      'src',
      'https://cdn.sem.fit/animations/bulgara.gif',
    );

    // Al perder foco (isActive=false) congela en póster estático
    rerender(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <VisorAnatomico
            ejercicio={{
              id: 'ej-1',
              nameEs: 'Sentadilla búlgara',
              primaryMuscle: 'Cuádriceps',
              animationUrl: 'https://cdn.sem.fit/animations/bulgara.gif',
              posterUrl: 'https://cdn.sem.fit/animations/bulgara-poster.png',
            }}
            isActive={false}
          />
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByTestId('visor-anatomico')).toHaveAttribute('data-active', 'false');
    expect(screen.getByText(/En pausa para preservar batería/i)).toBeInTheDocument();

    // Ejercicio privado sin animación oficial -> TarjetaRespaldoPrivado
    rerender(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <VisorAnatomico
            ejercicio={{
              id: 'ej-priv-9',
              nameEs: 'Remo unilateral en landmine',
              primaryMuscle: 'Dorsal ancho',
              esPrivado: true,
              animationUrl: null,
              whyBiomechanics: 'Estabilidad escapular sin carga axial.',
            }}
            isActive
            onSolicitarAnimacion={onSolicitar}
          />
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByTestId('tarjeta-respaldo-privado')).toBeInTheDocument();
    const botonSolicitar = screen.getByRole('button', { name: /✦ Solicitar animación a SEM/i });
    await user.click(botonSolicitar);

    await waitFor(() => {
      expect(onSolicitar).toHaveBeenCalledWith(
        expect.objectContaining({
          privateExerciseId: 'ej-priv-9',
          proposedName: 'Remo unilateral en landmine',
        }),
      );
    });
    expect(screen.getByText(/Solicitud enviada a la cola global de SEM/i)).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  }, 15000);

  test('TemaTenantContexto + RutaTenant inyectan tokens y manifest dinámico sin alterar colores semánticos intocables', async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/public/tenants/kinetix-gym/theme')) {
        return crearRespuestaJson({
          dato: {
            tenantId: 'tenant-kinetix',
            slug: 'kinetix-gym',
            name: 'Kinetix Gym',
            logoUrl: '/icons/sem-icon.svg',
            poweredBySem: true,
            mode: 'light',
            cssTokens: {
              '--accent-terracotta': '#1D4ED8',
              '--bg-paper': '#F4F6FA',
              // Intento malicioso/accidental de sobrescribir colores semánticos: debe ignorarse
              '--status-olive': '#000000',
              '--status-amber': '#FFFFFF',
              '--status-clinical-red': '#123456',
            },
            welcomeCopy: {
              es: 'Bienvenido a Kinetix Gym sobre SEM.',
              en: 'Welcome to Kinetix Gym powered by SEM.',
            },
          },
        });
      }
      return crearRespuestaJson({}, 404);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <MemoryRouter initialEntries={['/g/kinetix-gym']}>
            <Routes>
              <Route path="/g/:slug" element={<RutaTenant />}>
                <Route index element={<TenantPortadaPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /Kinetix Gym/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Powered by SEM/i).length).toBeGreaterThan(0);

    // Tokens editables inyectados
    expect(document.documentElement.style.getPropertyValue('--accent-terracotta')).toBe('#1D4ED8');
    expect(document.documentElement.style.getPropertyValue('--bg-paper')).toBe('#F4F6FA');

    // Los 3 colores semánticos permanecen intocables (no sobrescritos en inline style)
    expect(document.documentElement.style.getPropertyValue('--status-olive')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--status-amber')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--status-clinical-red')).toBe('');

    // Manifiesto dinámico actualizado
    const manifestLink = document.querySelector('link[rel="manifest"]');
    expect(manifestLink).toHaveAttribute('href', '/g/kinetix-gym/manifest.webmanifest');

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  }, 15000);

  test('ActivarCuentaPagina detecta fusión de Entrenador Mixto y SelectorEntornoPagina lista entornos', async () => {
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/auth/invitations/tok-mixto-48h')) {
        return crearRespuestaJson({
          dato: {
            valid: true,
            tenantName: 'Mi lista de clientes personales',
            existingAccountMerge: true,
          },
        });
      }
      return crearRespuestaJson({}, 404);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/activar/tok-mixto-48h']}>
          <Routes>
            <Route path="/activar/:token" element={<ActivarCuentaPagina />} />
          </Routes>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Detectamos tu cuenta SEM existente/i)).toBeInTheDocument();

    render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <SesionProveedor
            sesionInicial={{
              usuario: { id: 'u-1', name: 'Carlos' },
              entornos: [
                { tenantId: 'gym-1', tenantName: 'Gimnasio Oficial SEM #1', role: 'TRAINER', slug: 'sem-flagship' },
                { tenantId: 'pers-1', workspaceType: 'independent_trainer', isPersonal: true, role: 'INDEPENDENT_TRAINER' },
              ],
            }}
          >
            <MemoryRouter initialEntries={['/selector-entorno']}>
              <SelectorEntornoPagina />
            </MemoryRouter>
          </SesionProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByRole('heading', { level: 2, name: /Gimnasio Oficial SEM #1/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Mi lista de clientes personales/i }),
    ).toBeInTheDocument();
  });

  test('LoginPagina pre-rellena el correo desde query param ?correo=', () => {
    render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor sesionInicial={null}>
          <MemoryRouter initialEntries={['/login?correo=samuel%40sem.fit']}>
            <LoginPagina />
          </MemoryRouter>
        </SesionProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByLabelText(/Correo o usuario/i)).toHaveValue('samuel@sem.fit');
  });

  test('Modo PWA instalada omite la landing en / y abre directamente el Login sin enlace de retorno a portada', async () => {
    const matchMediaOriginal = window.matchMedia;
    window.matchMedia = jest.fn().mockImplementation((query) => ({
      matches: query.includes('display-mode: standalone'),
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));

    try {
      render(
        <I18nProveedor idiomaInicial="es">
          <SesionProveedor omitirRestauracion>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route path="/" element={<LandingConciergePagina />} />
                <Route path="/login" element={<LoginPagina />} />
              </Routes>
            </MemoryRouter>
          </SesionProveedor>
        </I18nProveedor>,
      );

      expect(await screen.findByLabelText(/Correo o usuario/i)).toBeInTheDocument();
      expect(screen.queryByText(/Volver a la portada/i)).not.toBeInTheDocument();
    } finally {
      window.matchMedia = matchMediaOriginal;
    }
  });
});

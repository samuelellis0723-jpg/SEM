import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { TemaTenantProveedor } from '../../src/contextos/TemaTenantContexto.jsx';
import { SuperAdminAnimacionesPagina } from '../../src/paginas/superAdmin/SuperAdminAnimacionesPagina.jsx';
import { SuperAdminBandejaPagina } from '../../src/paginas/superAdmin/SuperAdminBandejaPagina.jsx';
import { SuperAdminEstudioMarcaPagina } from '../../src/paginas/superAdmin/SuperAdminEstudioMarcaPagina.jsx';
import { SuperAdminLayout } from '../../src/paginas/superAdmin/SuperAdminLayout.jsx';
import { SuperAdminTenantsPagina } from '../../src/paginas/superAdmin/SuperAdminTenantsPagina.jsx';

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

describe('SEM Frontend — Consola Super-Admin ("Nosotros")', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = fetchOriginal;
  });

  test('Estudio de Marca bloquea contraste < 4.5:1, permite auto-ajuste OKLCH, publica enlace 48 h y pasa jest-axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/tenants/estudio-norte/brand') && opciones.method === 'PUT') {
        return crearRespuestaJson({
          dato: {
            published: true,
            manifestUrl: '/g/estudio-norte/manifest.webmanifest',
            activationUrl: 'https://sem.fit/activar/tok-48h-xyz',
          },
        });
      }
      return crearRespuestaJson({}, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <MemoryRouter initialEntries={['/super-admin/estudio-marca/estudio-norte']}>
            <Routes>
              <Route path="/super-admin" element={<SuperAdminLayout />}>
                <Route path="estudio-marca/:tenantId" element={<SuperAdminEstudioMarcaPagina />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByText(/PLATFORM_SUPER_ADMIN · Aislado de Gimnasio Oficial SEM #1/i)).toBeInTheDocument();

    const inputHex = screen.getByLabelText(/Color primario de marca/i);
    const botonAprobar = screen.getByRole('button', { name: /Aprobar y Activar/i });

    // Con SEM #A52D23 pasa AA inicialmente
    expect(screen.getByText(/PASS AA/i)).toBeInTheDocument();
    expect(botonAprobar).toBeEnabled();

    // Ingresar amarillo claro (#F3E86B) sobre fondo claro -> contraste < 4.5:1 -> BLOQUEADO
    await user.clear(inputHex);
    await user.type(inputHex, '#F3E86B');

    expect(screen.getByText(/BLOQUEADO \(< 4\.5:1\)/i)).toBeInTheDocument();
    expect(botonAprobar).toBeDisabled();
    expect(
      screen.getByText(/No se puede aprobar mientras exista un par de contraste inferior a 4\.5:1/i),
    ).toBeInTheDocument();

    // Auto-ajustar luminancia OKLCH desbloquea la aprobación
    await user.click(screen.getByRole('button', { name: /Auto-ajustar luminancia OKLCH/i }));
    expect(screen.getByText(/PASS AA/i)).toBeInTheDocument();
    expect(botonAprobar).toBeEnabled();

    // Publicar genera enlace 48 h para WhatsApp
    await user.click(botonAprobar);
    expect(await screen.findByText(/https:\/\/sem\.fit\/activar\/tok-48h-xyz/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copiar para WhatsApp/i })).toBeInTheDocument();

    // Laboratorio <feColorMatrix> presente
    expect(container.querySelector('feColorMatrix')).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  }, 15000);

  test('Bandeja Concierge muestra ciclo de estados y detección de Entrenador Mixto sin violaciones jest-axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/super-admin/concierge') && !opciones?.method?.match(/PATCH|POST/)) {
        return crearRespuestaJson({
          datos: [
            {
              id: 'conc-1',
              businessName: 'Entrenamiento Funcional Diego',
              contactName: 'Diego Rojas',
              email: 'diego@sem.fit',
              phoneWhatsapp: '+506 7000-0001',
              status: 'pending',
              existingAccountDetected: true,
            },
          ],
          meta: { hayMas: false },
        });
      }
      if (String(url).includes('/concierge/conc-1/status') && opciones.method === 'PATCH') {
        return crearRespuestaJson({ dato: { request: { id: 'conc-1', status: 'contacting' } } });
      }
      return crearRespuestaJson({}, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/super-admin/bandeja']}>
          <SuperAdminLayout>
            <SuperAdminBandejaPagina />
          </SuperAdminLayout>
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(await screen.findByText(/Entrenamiento Funcional Diego/i)).toBeInTheDocument();
    expect(screen.getByText(/Cuenta existente detectada/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^En Contacto$/i }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/concierge/conc-1/status'),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'contacting' }),
        }),
      );
    });

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();
  });

  test('Listado Maestro de Tenants destaca Gimnasio Oficial SEM #1 y Pagos: $0 / Sin IA, y Cola de Animaciones aprueba solicitudes', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones = {}) => {
      if (String(url).includes('/ai-quota') && opciones.method === 'PATCH') {
        const body = JSON.parse(opciones.body || '{}');
        return crearRespuestaJson({
          dato: {
            tenantId: 'gym-multi',
            branchId: body.branchId || null,
            monthlyTokenLimit: body.monthlyTokenLimit,
          },
        });
      }
      if (String(url).includes('/api/v1/super-admin/tenants')) {
        return crearRespuestaJson({
          datos: [
            {
              id: 'sem-flagship',
              slug: 'sem-flagship',
              name: 'Gimnasio Oficial SEM #1',
              status: 'active',
              isFlagship: true,
              branchesCount: 1,
              trainersCount: 6,
              clientsCount: 240,
              aiUsage: { inputTokens: 12000, outputTokens: 8000, totalTokens: 20000, totalRequests: 42, estimatedCostUsd: 0.045 },
              aiQuota: { usedRequests: 42, monthlyRequestLimit: 500, usedTokens: 20000, monthlyTokenLimit: 500000 },
            },
            {
              id: 'gym-multi',
              slug: 'kinetix',
              name: 'Kinetix Multi-Sede',
              status: 'active',
              branchesCount: 2,
              branches: [
                { id: 'br-norte', name: 'Sede Norte', inputTokens: 30000, outputTokens: 15000, totalTokens: 45000, monthlyTokenLimit: 250000 },
                { id: 'br-sur', name: 'Sede Sur', inputTokens: 10000, outputTokens: 5000, totalTokens: 15000, monthlyTokenLimit: 250000 },
              ],
              aiUsage: { inputTokens: 40000, outputTokens: 20000, totalTokens: 60000, totalRequests: 95, estimatedCostUsd: 0.12 },
              aiQuota: { usedRequests: 95, monthlyRequestLimit: 200, usedTokens: 60000, monthlyTokenLimit: 500000, branchTokenLimits: {} },
            },
          ],
        });
      }
      if (String(url).includes('/api/v1/super-admin/animation-requests') && opciones.method === 'GET') {
        return crearRespuestaJson({
          datos: [
            {
              id: 'anim-req-7',
              proposedName: 'Press Pallof en polea',
              primaryMuscleGroup: 'Core anti-rotación',
              requesterName: 'Entrenadora Laura',
              similarRequestsCount: 4,
            },
          ],
        });
      }
      if (String(url).includes('/animation-requests/anim-req-7/publish') && opciones.method === 'POST') {
        return crearRespuestaJson({ dato: { requestStatus: 'approved' } }, 201);
      }
      return crearRespuestaJson({}, 200);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/super-admin/tenants']}>
          <SuperAdminTenantsPagina />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: /Gimnasio Oficial SEM #1/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Consumo de tokens de todas las sedes/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Kinetix Multi-Sede · Sede Norte/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Tenant Insignia Real — Aislado de Super-Admin/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Pagos: \$0 \/ Sin IA/i).length).toBeGreaterThan(0);

    // Configurar consumo máximo de tokens para la sede seleccionada (Sede Norte tiene mayor consumo y queda seleccionada por defecto)
    const inputLimite = screen.getByLabelText(/Consumo máximo de tokens/i);
    fireEvent.change(inputLimite, { target: { value: '300000' } });
    await user.click(screen.getByRole('button', { name: /Guardar límite/i }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/super-admin/tenants/gym-multi/ai-quota'),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ monthlyTokenLimit: 300000, branchId: 'br-norte' }),
        }),
      );
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <MemoryRouter initialEntries={['/super-admin/animaciones']}>
            <SuperAdminAnimacionesPagina />
          </MemoryRouter>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: /Press Pallof en polea/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Aprobar y Publicar en Catálogo Global/i }));
    expect(await screen.findByText(/aprobado en catálogo global/i)).toBeInTheDocument();
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { OfflineProveedor } from '../../src/contextos/OfflineContexto.jsx';
import {
  SesionProveedor,
  coincideRol,
  resolverRutaInicialSesion,
  useSesion,
} from '../../src/contextos/SesionContexto.jsx';
import { TemaTenantProveedor } from '../../src/contextos/TemaTenantContexto.jsx';
import { LoginPagina } from '../../src/paginas/publico/LoginPagina.jsx';
import { SelectorEntornoPagina } from '../../src/paginas/publico/SelectorEntornoPagina.jsx';
import { EnrutadorApp } from '../../src/rutas/EnrutadorApp.jsx';
import { RutaProtegida } from '../../src/rutas/RutaProtegida.jsx';
import { solicitarApi } from '../../src/servicios/apiCliente.js';
import { bloquearPinRecepcion } from '../../src/servicios/authServicio.js';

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

function SondaSesion() {
  const { estaAutenticado, rolActual, usuario, entornoActivo, aplicarDatoSesion } = useSesion();
  return (
    <div>
      <span data-testid="sonda-auth">{String(estaAutenticado)}</span>
      <span data-testid="sonda-rol">{rolActual || 'ninguno'}</span>
      <span data-testid="sonda-nombre">{usuario?.fullName || ''}</span>
      <span data-testid="sonda-scope">{entornoActivo?.scope || ''}</span>
      <button
        type="button"
        onClick={() =>
          aplicarDatoSesion({
            kiosk: { tenantId: 'ten-1', branchId: 'suc-1', scope: 'kiosk:reception' },
          })
        }
      >
        Simular Kiosco
      </button>
    </div>
  );
}

describe('SEM Frontend — Auth, Roles (PLATFORM_SUPER_ADMIN, COMPANY_ADMIN, RECEPTION_KIOSK) y RutaProtegida', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    global.fetch = jest.fn(() => crearRespuestaJson({ dato: {} }, 200));
  });

  afterAll(() => {
    global.fetch = fetchOriginal;
  });

  test('EQUIVALENCIAS_ROL y resolverRutaInicialSesion resuelven correctamente PLATFORM_SUPER_ADMIN, COMPANY_ADMIN y RECEPTION_KIOSK', () => {
    expect(coincideRol('COMPANY_ADMIN', ['ADMIN_GIMNASIO', 'ENCARGADO_SEDE'])).toBe(true);
    expect(coincideRol('COMPANY_ADMIN', ['GYM_OWNER'])).toBe(true);
    expect(coincideRol('GYM_OWNER', ['COMPANY_ADMIN'])).toBe(true);
    expect(coincideRol('RECEPTION', ['RECEPTION_KIOSK'])).toBe(true);
    expect(coincideRol('RECEPTION_KIOSK', ['RECEPTION'])).toBe(true);
    expect(coincideRol('PLATFORM_SUPER_ADMIN', ['PLATFORM_SUPER_ADMIN'])).toBe(true);

    expect(
      resolverRutaInicialSesion({
        user: { isPlatformSuperAdmin: true, role: 'CLIENT' },
        workspaces: [{ tenantId: 'a' }, { tenantId: 'b' }],
      }),
    ).toBe('/super-admin/bandeja');

    expect(
      resolverRutaInicialSesion({
        user: { role: 'COMPANY_ADMIN' },
        activeWorkspace: { tenantId: 't-1', role: 'COMPANY_ADMIN' },
        workspaces: [{ tenantId: 't-1', role: 'COMPANY_ADMIN' }],
      }),
    ).toBe('/empresa/resumen');

    expect(
      resolverRutaInicialSesion({
        kiosk: { tenantId: 't-1', branchId: 'b-1' },
      }),
    ).toBe('/recepcion/kiosco');
  });

  test('SesionContexto soporta isPlatformSuperAdmin sin workspace y sesión Kiosco sin user', async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <SesionProveedor
        sesionInicial={{
          usuario: { id: 'sa-1', fullName: 'Samuel Founder', isPlatformSuperAdmin: true },
          entornos: [],
        }}
      >
        <SondaSesion />
      </SesionProveedor>,
    );

    expect(screen.getByTestId('sonda-auth')).toHaveTextContent('true');
    expect(screen.getByTestId('sonda-rol')).toHaveTextContent('PLATFORM_SUPER_ADMIN');
    unmount();

    render(
      <SesionProveedor omitirRestauracion>
        <SondaSesion />
      </SesionProveedor>,
    );

    expect(screen.getByTestId('sonda-auth')).toHaveTextContent('false');
    await user.click(screen.getByRole('button', { name: /Simular Kiosco/i }));

    expect(screen.getByTestId('sonda-auth')).toHaveTextContent('true');
    expect(screen.getByTestId('sonda-rol')).toHaveTextContent('RECEPTION_KIOSK');
    expect(screen.getByTestId('sonda-nombre')).toHaveTextContent('Recepción Kiosco');
    expect(screen.getByTestId('sonda-scope')).toHaveTextContent('kiosk:reception');
  });

  test('RutaProtegida muestra Acceso restringido con botones Ir a mi portal, Cambiar cuenta y Cerrar sesión y cumple jest-axe', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/auth/logout')) {
        return crearRespuestaJson({ dato: { ok: true } }, 200);
      }
      return crearRespuestaJson({}, 200);
    });

    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'u-emp', fullName: 'Admin Gimnasio', role: 'COMPANY_ADMIN' },
            entornoActivo: { tenantId: 't-1', role: 'COMPANY_ADMIN' },
            entornos: [{ tenantId: 't-1', role: 'COMPANY_ADMIN' }],
          }}
        >
          <MemoryRouter initialEntries={['/super-admin/bandeja']}>
            <Routes>
              <Route
                path="/super-admin/bandeja"
                element={
                  <RutaProtegida rolesPermitidos={['PLATFORM_SUPER_ADMIN']}>
                    <div>Consola Secreta</div>
                  </RutaProtegida>
                }
              />
              <Route path="/empresa/resumen" element={<div>Portal Empresa Destino</div>} />
              <Route path="/login" element={<div>Pantalla Login Destino</div>} />
            </Routes>
          </MemoryRouter>
        </SesionProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /Acceso restringido/i })).toBeInTheDocument();
    expect(screen.queryByText(/Consola Secreta/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ir a mi portal/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cambiar cuenta/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cerrar sesión/i })).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();

    // Ir a mi portal navega a /empresa/resumen para COMPANY_ADMIN
    await user.click(screen.getByRole('button', { name: /Ir a mi portal/i }));
    expect(await screen.findByText(/Portal Empresa Destino/i)).toBeInTheDocument();
  });

  test('RutaProtegida Cerrar sesión limpia sesión y navega a /login', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/auth/logout')) {
        return crearRespuestaJson({ dato: { ok: true } }, 200);
      }
      return crearRespuestaJson({}, 200);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'u-cli', fullName: 'Cliente', role: 'CLIENT' },
            entornoActivo: { tenantId: 't-1', role: 'CLIENT' },
            entornos: [{ tenantId: 't-1', role: 'CLIENT' }],
          }}
        >
          <MemoryRouter initialEntries={['/empresa/resumen']}>
            <Routes>
              <Route
                path="/empresa/resumen"
                element={
                  <RutaProtegida rolesPermitidos={['COMPANY_ADMIN', 'ADMIN_GIMNASIO']}>
                    <div>Panel Empresa</div>
                  </RutaProtegida>
                }
              />
              <Route path="/login" element={<div>Login Limpio</div>} />
            </Routes>
          </MemoryRouter>
        </SesionProveedor>
      </I18nProveedor>,
    );

    await user.click(screen.getByRole('button', { name: /Cerrar sesión/i }));
    expect(await screen.findByText(/Login Limpio/i)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/logout'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  test('Desbloquear PIN 1357 en /recepcion/pin llama /api/v1/auth/kiosk/unlock, actualiza SesionContexto y entra a /recepcion/kiosco', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url, opciones) => {
      if (String(url).includes('/api/v1/auth/kiosk/unlock') && opciones?.method === 'POST') {
        const body = JSON.parse(opciones.body);
        if (body.pin === '1357') {
          return crearRespuestaJson({
            dato: {
              unlocked: true,
              kiosk: {
                tenantId: 'ten-flagship',
                branchId: 'suc-central',
                role: 'reception_kiosk',
                scope: 'kiosk:reception',
              },
            },
          });
        }
        return crearRespuestaJson({ error: { mensaje: 'PIN inválido' } }, 401);
      }
      return crearRespuestaJson({}, 200);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'u-adm', fullName: 'Admin', role: 'COMPANY_ADMIN' },
            entornoActivo: { tenantId: 'ten-flagship', branchId: 'suc-central', role: 'COMPANY_ADMIN' },
            entornos: [{ tenantId: 'ten-flagship', branchId: 'suc-central', role: 'COMPANY_ADMIN' }],
          }}
        >
          <TemaTenantProveedor>
            <OfflineProveedor>
              <MemoryRouter initialEntries={['/recepcion/pin']}>
                <EnrutadorApp />
              </MemoryRouter>
            </OfflineProveedor>
          </TemaTenantProveedor>
        </SesionProveedor>
      </I18nProveedor>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: /Acceso protegido por PIN de 4 dígitos/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: '5' }));
    await user.click(screen.getByRole('button', { name: '7' }));
    await user.click(screen.getByRole('button', { name: /Validar PIN/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Recepción · Control de Entrada/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Modo Kiosco Aislado/i)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/kiosk/unlock'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  test('RecepcionPinPagina muestra el mensaje real en 404/error de red sin decir PIN incorrecto y exige sede si falta branchId', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/auth/kiosk/unlock')) {
        return crearRespuestaJson({ error: { mensaje: 'Ruta no encontrada en servidor' } }, 404);
      }
      return crearRespuestaJson({}, 200);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor omitirRestauracion>
          <TemaTenantProveedor>
            <OfflineProveedor>
              <MemoryRouter initialEntries={['/recepcion/pin']}>
                <EnrutadorApp />
              </MemoryRouter>
            </OfflineProveedor>
          </TemaTenantProveedor>
        </SesionProveedor>
      </I18nProveedor>,
    );

    const inputSede = await screen.findByLabelText(/ID de sede/i);
    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: '5' }));
    await user.click(screen.getByRole('button', { name: '7' }));
    await user.click(screen.getByRole('button', { name: /Validar PIN/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Ingresa el ID de la sede/i);
    expect(global.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/kiosk/unlock'),
      expect.anything(),
    );

    await user.type(inputSede, '11111111-1111-4111-8111-111111111111');
    await user.click(screen.getByRole('button', { name: /Validar PIN/i }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/Ruta no encontrada en servidor/i);
    expect(alerta).not.toHaveTextContent(/PIN incorrecto/i);

    await bloquearPinRecepcion();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/kiosk/lock'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  test('SelectorEntornoPagina enruta COMPANY_ADMIN a /empresa/resumen, detecta tenantType independent y ofrece Cerrar sesión', async () => {
    const user = userEvent.setup();
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/auth/switch-workspace')) {
        return crearRespuestaJson({
          dato: {
            activeWorkspace: {
              tenantId: 'ten-gym',
              role: 'COMPANY_ADMIN',
              slug: 'sem-flagship',
            },
          },
        });
      }
      return crearRespuestaJson({}, 200);
    });

    render(
      <I18nProveedor idiomaInicial="es">
        <TemaTenantProveedor>
          <SesionProveedor
            sesionInicial={{
              usuario: { id: 'u-mix', fullName: 'Samuel' },
              entornos: [
                { tenantId: 'ten-gym', tenantName: 'Gimnasio Central', role: 'COMPANY_ADMIN', slug: 'sem-flagship' },
                { tenantId: 'ten-ind', tenantType: 'independent', role: 'INDEPENDENT_TRAINER' },
              ],
            }}
          >
            <MemoryRouter initialEntries={['/selector-entorno']}>
              <Routes>
                <Route path="/selector-entorno" element={<SelectorEntornoPagina />} />
                <Route path="/empresa/resumen" element={<div>Destino Empresa OK</div>} />
              </Routes>
            </MemoryRouter>
          </SesionProveedor>
        </TemaTenantProveedor>
      </I18nProveedor>,
    );

    expect(screen.getByRole('button', { name: /Cerrar sesión/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Mi lista de clientes personales/i }),
    ).toBeInTheDocument();

    const botonesEntrar = screen.getAllByRole('button', { name: /Ingresar a este espacio/i });
    await user.click(botonesEntrar[0]);

    await waitFor(() => {
      expect(screen.getByText(/Destino Empresa OK/i)).toBeInTheDocument();
    });
  });

  test('SesionProveedor evita llamadas 401/refresh innecesarias en rutas públicas sin sesión y no dispara refresh tras 401 sin indicio', async () => {
    const pathnameOriginal = window.location.pathname;
    try {
      for (const rutaPublica of ['/', '/g/sem-flagship', '/login']) {
        window.localStorage.clear();
        window.history.pushState({}, '', rutaPublica);
        global.fetch = jest.fn(() => crearRespuestaJson({ error: { codigo: 'NO_AUTH' } }, 401));

        const { unmount } = render(
          <SesionProveedor>
            <SondaSesion />
          </SesionProveedor>,
        );

        expect(screen.getByTestId('sonda-auth')).toHaveTextContent('false');
        expect(global.fetch).not.toHaveBeenCalled();
        unmount();
      }

      // En ruta protegida sin indicio previo, si /auth/me responde 401 NO debe disparar /auth/refresh
      window.localStorage.clear();
      window.history.pushState({}, '', '/cliente/inicio');
      global.fetch = jest.fn(() => crearRespuestaJson({ error: { codigo: 'NO_AUTH' } }, 401));

      const { unmount } = render(
        <SesionProveedor>
          <SondaSesion />
        </SesionProveedor>,
      );

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          expect.stringContaining('/api/v1/auth/me'),
          expect.objectContaining({ method: 'GET' }),
        );
      });
      expect(global.fetch).not.toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/auth/refresh'),
        expect.anything(),
      );
      unmount();

      // Con indicio de sesión previo, un 401 en /auth/me sí intenta /auth/refresh
      window.localStorage.setItem('sem_sesion_hint', '1');
      window.history.pushState({}, '', '/cliente/inicio');
      let intentosMe = 0;
      global.fetch = jest.fn((url) => {
        if (String(url).includes('/api/v1/auth/me')) {
          intentosMe += 1;
          if (intentosMe === 1) {
            return crearRespuestaJson({ error: { codigo: 'TOKEN_EXPIRED' } }, 401);
          }
          return crearRespuestaJson({
            dato: {
              user: { id: 'u-1', fullName: 'Cliente Renovado', role: 'CLIENT' },
              activeWorkspace: { tenantId: 'ten-1', role: 'CLIENT' },
              workspaces: [{ tenantId: 'ten-1', role: 'CLIENT' }],
            },
          });
        }
        if (String(url).includes('/api/v1/auth/refresh')) {
          return crearRespuestaJson({ dato: { accessToken: 'nuevo' } }, 200);
        }
        return crearRespuestaJson({}, 200);
      });

      render(
        <SesionProveedor>
          <SondaSesion />
        </SesionProveedor>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('sonda-auth')).toHaveTextContent('true');
      });
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/auth/refresh'),
        expect.objectContaining({ method: 'POST' }),
      );
    } finally {
      window.history.pushState({}, '', pathnameOriginal);
    }
  });

  test('Interceptor global 401/403 limpia sesión local, muestra aviso claro y redirige a /login (sin afectar 403 de Día 0)', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('sem_sesion_hint', '1');
    window.sessionStorage.clear();

    global.fetch = jest.fn((url) => {
      const u = String(url);
      if (u.includes('/api/v1/auth/refresh')) {
        return crearRespuestaJson({ error: { codigo: 'NO_AUTENTICADO' } }, 401);
      }
      if (u.includes('/api/v1/client/workouts/today')) {
        return crearRespuestaJson(
          { error: { codigo: 'MODO_DIA_CERO_BLOQUEADO', mensaje: 'Plan pendiente.' } },
          403,
        );
      }
      if (u.includes('/api/v1/client/home')) {
        return crearRespuestaJson(
          { error: { codigo: 'TOKEN_EXPIRADO', mensaje: 'La sesión ha expirado. Renueva el token de acceso.' } },
          401,
        );
      }
      if (u.includes('/api/v1/trainer/clients')) {
        return crearRespuestaJson(
          { error: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permisos suficientes para realizar esta acción.' } },
          403,
        );
      }
      return crearRespuestaJson({ dato: {} });
    });

    function VistaProtegidaPrueba() {
      return (
        <div>
          <button
            type="button"
            onClick={() => solicitarApi('/api/v1/client/workouts/today').catch(() => {})}
          >
            Probar Dia 0
          </button>
          <button
            type="button"
            onClick={() => solicitarApi('/api/v1/client/home').catch(() => {})}
          >
            Disparar 401
          </button>
          <button
            type="button"
            onClick={() => solicitarApi('/api/v1/trainer/clients').catch(() => {})}
          >
            Disparar 403 Rol
          </button>
        </div>
      );
    }

    const { unmount } = render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'cli-1', fullName: 'Cliente Demo', role: 'CLIENT' },
            entornoActivo: { tenantId: 'ten-1', role: 'CLIENT' },
            entornos: [{ tenantId: 'ten-1', role: 'CLIENT' }],
          }}
        >
          <MemoryRouter initialEntries={['/cliente/inicio']}>
            <Routes>
              <Route element={<RutaProtegida rolesPermitidos={['CLIENT']} />}>
                <Route path="/cliente/inicio" element={<VistaProtegidaPrueba />} />
              </Route>
              <Route path="/login" element={<LoginPagina />} />
            </Routes>
          </MemoryRouter>
        </SesionProveedor>
      </I18nProveedor>,
    );

    // 403 de negocio (Día 0) NO expulsa a /login
    await user.click(screen.getByRole('button', { name: /Probar Dia 0/i }));
    expect(screen.getByRole('button', { name: /Disparar 401/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('sem_sesion_hint')).toBe('1');

    // 401 post-refresh limpia sesión y redirige a /login con aviso claro
    await user.click(screen.getByRole('button', { name: /Disparar 401/i }));
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/La sesión ha expirado/i);
    expect(window.localStorage.getItem('sem_sesion_hint')).toBeNull();
    unmount();

    // 403 por rol distinto también limpia sesión y redirige a /login con aviso
    window.localStorage.setItem('sem_sesion_hint', '1');
    render(
      <I18nProveedor idiomaInicial="es">
        <SesionProveedor
          sesionInicial={{
            usuario: { id: 'cli-1', fullName: 'Cliente Demo', role: 'CLIENT' },
            entornoActivo: { tenantId: 'ten-1', role: 'CLIENT' },
            entornos: [{ tenantId: 'ten-1', role: 'CLIENT' }],
          }}
        >
          <MemoryRouter initialEntries={['/cliente/inicio']}>
            <Routes>
              <Route element={<RutaProtegida rolesPermitidos={['CLIENT']} />}>
                <Route path="/cliente/inicio" element={<VistaProtegidaPrueba />} />
              </Route>
              <Route path="/login" element={<LoginPagina />} />
            </Routes>
          </MemoryRouter>
        </SesionProveedor>
      </I18nProveedor>,
    );

    await user.click(screen.getByRole('button', { name: /Disparar 403 Rol/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/No tienes permisos suficientes/i);
    expect(window.localStorage.getItem('sem_sesion_hint')).toBeNull();
  });
});

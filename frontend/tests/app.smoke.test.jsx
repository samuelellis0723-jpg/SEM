import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { openDB } from 'idb';
import { App } from '../src/App.jsx';
import { I18nProveedor } from '../src/contextos/I18nContexto.jsx';
import { EnrutadorApp } from '../src/rutas/EnrutadorApp.jsx';
import { obtenerConfigEntorno } from '../src/config/entorno.js';

expect.extend(toHaveNoViolations);

describe('SEM Frontend — Smoke tests base', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/estado');
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 401,
        headers: { get: () => 'application/json' },
        json: () => Promise.resolve({ error: { codigo: 'NO_AUTH', mensaje: 'Sin sesión' } }),
      }),
    );
  });

  afterAll(() => {
    global.fetch = fetchOriginal;
  });

  test('App restaura sesión vía /api/v1/auth/me por defecto al recargar sin omitirRestauracion', async () => {
    window.history.pushState({}, '', '/cliente/inicio');
    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/api/v1/auth/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () =>
            Promise.resolve({
              dato: {
                user: { id: 'cli-1', fullName: 'Sofía Cliente', role: 'CLIENT' },
                activeWorkspace: { tenantId: 'ten-1', role: 'CLIENT' },
                workspaces: [{ tenantId: 'ten-1', role: 'CLIENT' }],
              },
            }),
        });
      }
      if (String(url).includes('/api/v1/client/home')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () =>
            Promise.resolve({
              dato: {
                state: 'DAY_ZERO',
                assignedTrainer: { id: 'tr-1', name: 'Coach Marcos', onFloor: true },
              },
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: () => Promise.resolve({ dato: {} }),
      });
    });

    render(<App />);

    expect(await screen.findByTestId('cliente-estado-dia-cero')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/me'),
      expect.objectContaining({ method: 'GET' }),
    );
  });

  test('renderiza la pantalla editorial Wabi-Sabi de SEM en español y estado operativo', () => {
    render(<App omitirRestauracion />);

    expect(screen.getByRole('heading', { level: 1, name: /Tu proceso, con propósito/i })).toBeInTheDocument();
    expect(screen.getByText('Operativo')).toBeInTheDocument();
    expect(screen.getByText('http://localhost:4000')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');
  });

  test('permite cambiar el idioma real entre ES y EN actualizando interfaz y <html lang>', async () => {
    const user = userEvent.setup();
    render(<App omitirRestauracion />);

    const botonEn = screen.getByRole('button', { name: /EN/i });
    const botonEs = screen.getByRole('button', { name: /ES/i });

    expect(botonEs).toHaveAttribute('aria-pressed', 'true');
    expect(botonEn).toHaveAttribute('aria-pressed', 'false');

    await user.click(botonEn);

    expect(screen.getByRole('heading', { level: 1, name: /Your process, with purpose/i })).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    expect(botonEn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.lang).toBe('en');

    await user.click(botonEs);

    expect(screen.getByRole('heading', { level: 1, name: /Tu proceso, con propósito/i })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');
  });

  test('cumple accesibilidad básica sin violaciones en jest-axe', async () => {
    const { container } = render(<App omitirRestauracion />);
    const resultados = await axe(container);
    expect(resultados).toHaveNoViolations();
  });

  test('muestra fallback 404 accesible en rutas desconocidas con enlace de retorno', async () => {
    const { container } = render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/ruta-inexistente']}>
          <EnrutadorApp />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /Esta vista no existe en SEM/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Volver al inicio/i })).toHaveAttribute('href', '/');

    const resultados = await axe(container);
    expect(resultados).toHaveNoViolations();
  });

  test('resuelve rutas de perfil cargadas con React.lazy() y Suspense', async () => {
    render(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter initialEntries={['/recepcion/pin']}>
          <EnrutadorApp />
        </MemoryRouter>
      </I18nProveedor>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: /Acceso protegido por PIN de 4 dígitos/i }),
    ).toBeInTheDocument();
  });

  test('encapsula variables de entorno de forma segura y valida protocolo URL', () => {
    const configValida = obtenerConfigEntorno({
      VITE_API_URL: 'https://api.sem.fit/',
      VITE_SOCKET_URL: 'https://ws.sem.fit/',
      MODE: 'production',
    });

    expect(configValida).toEqual({
      apiUrl: 'https://api.sem.fit',
      socketUrl: 'https://ws.sem.fit',
      modo: 'production',
    });

    const configInsegura = obtenerConfigEntorno({
      VITE_API_URL: 'javascript:alert(1)',
      VITE_SOCKET_URL: 'notaurl',
    });

    expect(configInsegura.apiUrl).toBe('http://localhost:4000');
    expect(configInsegura.socketUrl).toBe('http://localhost:4000');
  });

  test('soporta IndexedDB en entorno de pruebas mediante idb y fake-indexeddb', async () => {
    const db = await openDB('sem-smoke-db', 1, {
      upgrade(base) {
        if (!base.objectStoreNames.contains('sesion_activa')) {
          base.createObjectStore('sesion_activa');
        }
      },
    });

    await db.put('sesion_activa', { estado: 'preparado' }, 'check');
    const registro = await db.get('sesion_activa', 'check');
    db.close();

    expect(registro).toEqual({ estado: 'preparado' });
  });
});

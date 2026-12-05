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
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/estado');
  });

  test('renderiza la pantalla editorial Wabi-Sabi de SEM en español y estado operativo', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: /Tu proceso, con propósito/i })).toBeInTheDocument();
    expect(screen.getByText('Operativo')).toBeInTheDocument();
    expect(screen.getByText('http://localhost:4000')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');
  });

  test('permite cambiar el idioma real entre ES y EN actualizando interfaz y <html lang>', async () => {
    const user = userEvent.setup();
    render(<App />);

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
    const { container } = render(<App />);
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

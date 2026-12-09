import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { GuardiaPinRecepcion } from '../../src/rutas/GuardiaPinRecepcion.jsx';
import { RecepcionKioscoPagina } from '../../src/paginas/recepcion/RecepcionKioscoPagina.jsx';
import { QrEntradaRotativo } from '../../src/componentes/qr/QrEntradaRotativo.jsx';

expect.extend(toHaveNoViolations);

function renderRecepcion(ui, { idiomaInicial = 'es' } = {}) {
  return render(
    <I18nProveedor idiomaInicial={idiomaInicial}>
      <MemoryRouter>{ui}</MemoryRouter>
    </I18nProveedor>,
  );
}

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

function respuestaCheckIn({
  fullName,
  nationalId,
  semaphore,
  entryGranted = true,
  graceDaysRemaining = null,
  message = null,
}) {
  return crearRespuestaJson({
    dato: {
      attendanceId: entryGranted ? `att-${nationalId}` : null,
      entryGranted,
      branchId: 'branch-1',
      checkInMethod: 'national_id',
      memberSummary: {
        clientProfileId: `profile-${nationalId}`,
        userId: `user-${nationalId}`,
        fullName,
        nationalId,
        avatarStoragePath: null,
        assignedTrainerId: 'trainer-1',
      },
      paymentSemaphore: semaphore,
      graceDaysRemaining,
      accessAllowed: entryGranted,
      checkedInAt: entryGranted ? new Date().toISOString() : null,
      expiresAt: entryGranted ? new Date(Date.now() + 3 * 3600 * 1000).toISOString() : null,
      ttlMinutes: 180,
      ...(message ? { reason: 'MEMBRESIA_VENCIDA', message } : {}),
    },
  });
}

describe('Modo Recepción / Kiosco Aislado con PIN — SEM', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('GuardiaPinRecepcion aísla finanzas/denuncias, bloquea tras intentos fallidos y desbloquea con PIN válido', async () => {
    const user = userEvent.setup();
    const { container } = renderRecepcion(
      <GuardiaPinRecepcion pinEsperado="1234" maxIntentos={2}>
        <div>Panel Gerencial Finanzas y Denuncias Anónimas</div>
      </GuardiaPinRecepcion>,
    );

    // Mientras está bloqueado, no debe existir el contenido gerencial
    expect(screen.queryByText(/Finanzas y Denuncias Anónimas/i)).not.toBeInTheDocument();

    // Teclado táctil >= 48px
    const tecla1 = screen.getByRole('button', { name: '1' });
    expect(tecla1.className).toMatch(/min-h-\[52px\]/);

    // Intento fallido 1 (0000)
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: /Validar PIN/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/PIN incorrecto/i);

    // Intento fallido 2 (0000) -> bloqueo visual
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: /Validar PIN/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Teclado bloqueado temporalmente/i);
    expect(tecla1).toBeDisabled();

    expect(await axe(container)).toHaveNoViolations();
  });

  test('GuardiaPinRecepcion desbloquea al ingresar el PIN correcto de 4 dígitos', async () => {
    const user = userEvent.setup();
    renderRecepcion(
      <GuardiaPinRecepcion pinEsperado="2580">
        <div>Contenido Gerencial Autorizado</div>
      </GuardiaPinRecepcion>,
    );

    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '5' }));
    await user.click(screen.getByRole('button', { name: '8' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    await user.click(screen.getByRole('button', { name: /Validar PIN/i }));

    expect(screen.getByText('Contenido Gerencial Autorizado')).toBeInTheDocument();
  });

  test('RecepcionKioscoPagina valida check-in real por cédula, muestra semáforos y rechaza QR inválido sin identidades simuladas', async () => {
    const user = userEvent.setup();
    const fetchOriginal = global.fetch;
    global.fetch = jest.fn((url, opciones) => {
      const ruta = String(url);
      if (ruta.includes('/api/v1/reception/check-in') && opciones?.method === 'POST') {
        const body = JSON.parse(opciones.body);
        if (body.method === 'national_id' && body.nationalId === '1-1452-0891') {
          return respuestaCheckIn({
            fullName: 'Camila Rojas Méndez',
            nationalId: '1-1452-0891',
            semaphore: 'green',
          });
        }
        if (body.method === 'national_id' && body.nationalId === '1-1620-0442') {
          return respuestaCheckIn({
            fullName: 'Diego Vargas Mora',
            nationalId: '1-1620-0442',
            semaphore: 'amber_grace',
            graceDaysRemaining: 2,
          });
        }
        if (body.method === 'national_id' && body.nationalId === '2-0745-0118') {
          return respuestaCheckIn({
            fullName: 'Sofía Chacón Quesada',
            nationalId: '2-0745-0118',
            semaphore: 'terracotta_overdue',
            entryGranted: false,
            graceDaysRemaining: 0,
            message: 'La membresía está vencida. Registra el pago o autoriza un pase por hoy.',
          });
        }
        return crearRespuestaJson(
          { error: { codigo: 'QR_EXPIRADO_O_INVALIDO', mensaje: 'QR inválido o expirado.' } },
          422,
        );
      }
      if (ruta.includes('/api/v1/reception/day-pass') && opciones?.method === 'POST') {
        return crearRespuestaJson({ dato: { id: 'day-pass-1' } }, 201);
      }
      return crearRespuestaJson({ dato: {} }, 200);
    });

    try {
      const { container } = renderRecepcion(<RecepcionKioscoPagina />);

      // Aislamiento: sin denuncias anónimas y sin botones de simulación falsa
      expect(screen.queryByText(/Denuncias anónimas/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Modo Kiosco Aislado/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Simular QR Verde/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Simular QR Ámbar/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Simular QR Terracota/i })).not.toBeInTheDocument();
      expect(screen.getByText(/distinto del QR de Acceso a la PWA/i)).toBeInTheDocument();
      expect(screen.getByText(/Adaptador preparado — sin SDK físico en v1\.0/i)).toBeInTheDocument();

      // 1. Semáforo Verde real por cédula
      await user.type(
        screen.getByRole('textbox', { name: /Búsqueda rápida por cédula/i }),
        '1-1452-0891',
      );
      await user.click(screen.getByRole('button', { name: /Verificar cédula/i }));
      expect(await screen.findByRole('heading', { name: /Camila Rojas Méndez/i })).toBeInTheDocument();
      expect(screen.getByText(/Al día · Acceso concedido/i)).toBeInTheDocument();
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/reception/check-in'),
        expect.objectContaining({ method: 'POST' }),
      );

      // Pausar cuenta regresiva de 4 s
      await user.click(screen.getByRole('button', { name: /Pausar verificación/i }));
      expect(screen.getByText(/Verificación pausada/i)).toBeInTheDocument();

      // 2. Semáforo Ámbar
      await user.type(screen.getByRole('textbox', { name: /Búsqueda rápida por cédula/i }), '1-1620-0442');
      await user.click(screen.getByRole('button', { name: /Verificar cédula/i }));
      expect(await screen.findByRole('heading', { name: /Diego Vargas Mora/i })).toBeInTheDocument();
      expect(screen.getByText(/Días de gracia \(2 de 3\)/i)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Pausar verificación/i }));

      // 3. Semáforo Terracota: no registra ingreso y ofrece acciones manuales
      await user.type(screen.getByRole('textbox', { name: /Búsqueda rápida por cédula/i }), '2-0745-0118');
      await user.click(screen.getByRole('button', { name: /Verificar cédula/i }));
      expect(await screen.findByRole('heading', { name: /Sofía Chacón Quesada/i })).toBeInTheDocument();
      expect(screen.getByText(/Membresía vencida/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Registrar pago manual/i })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Autorizar pase por hoy/i }));
      expect(await screen.findByRole('status')).toHaveTextContent(/Pase por hoy autorizado/i);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/reception/day-pass'),
        expect.objectContaining({ method: 'POST' }),
      );

      // 4. Código que no es QR HMAC ni cédula: error claro sin llamada al backend
      const llamadasPrevias = global.fetch.mock.calls.length;
      await user.type(
        screen.getByRole('textbox', { name: /Código QR de entrada manual/i }),
        'CODIGO-QR-FALSO',
      );
      await user.click(screen.getByRole('button', { name: /Validar QR/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Código QR inválido/i);
      expect(global.fetch.mock.calls.length).toBe(llamadasPrevias);

      expect(await axe(container)).toHaveNoViolations();
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('QrEntradaRotativo solicita y muestra el token HMAC real del backend', async () => {
    const fetchOriginal = global.fetch;
    global.fetch = jest.fn(() =>
      crearRespuestaJson({
        dato: {
          qrToken: 'sem_entry_v1.eyJ0IjoiZGVtbyJ9.firma-hmac',
          expiresAt: new Date(Date.now() + 60 * 1000).toISOString(),
          ttlSeconds: 60,
          branchId: 'branch-1',
        },
      }),
    );

    try {
      const { container } = renderRecepcion(<QrEntradaRotativo />);

      expect(screen.getByText(/QR de Entrada \/ Asistencia/i)).toBeInTheDocument();
      expect(await screen.findByText(/sem_entry_v1\./i)).toBeInTheDocument();
      expect(screen.getByText(/Renueva en 60 s/i)).toBeInTheDocument();
      expect(screen.getByRole('img', { name: /QR de Entrada \/ Asistencia/i })).toBeInTheDocument();
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/client/qr/entry'),
        expect.objectContaining({ credentials: 'include' }),
      );
      expect(await axe(container)).toHaveNoViolations();
    } finally {
      global.fetch = fetchOriginal;
    }
  });
});

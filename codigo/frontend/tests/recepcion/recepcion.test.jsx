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

  test('RecepcionKioscoPagina muestra aislamiento, QR de Entrada, Slot Biométrico, semáforo 3 estados y acciones manuales', async () => {
    const user = userEvent.setup();
    const { container } = renderRecepcion(<RecepcionKioscoPagina />);

    // Aislamiento: sin denuncias anónimas
    expect(screen.queryByText(/Denuncias anónimas/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Modo Kiosco Aislado/i)).toBeInTheDocument();

    // Diferenciación QR Entrada vs QR PWA y adaptador biométrico v1.0
    expect(screen.getByText(/distinto del QR de Acceso a la PWA/i)).toBeInTheDocument();
    expect(screen.getByText(/Adaptador preparado — sin SDK físico en v1\.0/i)).toBeInTheDocument();

    // 1. Semáforo Verde
    await user.click(screen.getByRole('button', { name: /Simular QR Verde/i }));
    expect(screen.getByAltText(/Foto oficial de Camila Rojas Méndez/i)).toBeInTheDocument();
    expect(screen.getByText(/Al día · Acceso concedido/i)).toBeInTheDocument();
    expect(screen.getByText(/Pre-cargando animaciones de rutina de hoy/i)).toBeInTheDocument();

    // Pausar cuenta regresiva de 4 s
    await user.click(screen.getByRole('button', { name: /Pausar verificación/i }));
    expect(screen.getByText(/Verificación pausada/i)).toBeInTheDocument();

    // 2. Semáforo Ámbar
    await user.click(screen.getByRole('button', { name: /Simular QR Ámbar/i }));
    expect(screen.getByText(/Días de gracia \(2 de 3\)/i)).toBeInTheDocument();

    // 3. Semáforo Terracota con botones manuales
    await user.click(screen.getByRole('button', { name: /Simular QR Terracota/i }));
    expect(screen.getByText(/Membresía vencida/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar pago manual/i })).toBeInTheDocument();

    const btnPase = screen.getByRole('button', { name: /Autorizar pase por hoy/i });
    await user.click(btnPase);
    expect(screen.getByRole('status')).toHaveTextContent(/Pase por hoy autorizado/i);

    // Cambio real a EN
    await user.click(screen.getByRole('button', { name: /^EN\b/i }));
    expect(screen.getByText(/Isolated Kiosk Mode/i)).toBeInTheDocument();
    expect(screen.getByText(/Adapter ready — no physical SDK in v1\.0/i)).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  });

  test('QrEntradaRotativo renderiza QR rotativo diferenciado y soporta 0 violaciones axe', async () => {
    const { container } = renderRecepcion(<QrEntradaRotativo />);

    expect(screen.getByText(/QR de Entrada \/ Asistencia/i)).toBeInTheDocument();
    expect(screen.getByText(/Renueva en 60 s/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

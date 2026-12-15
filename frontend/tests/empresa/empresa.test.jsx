import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProveedor } from '../../src/contextos/I18nContexto.jsx';
import { SelectorSedeAdaptativo } from '../../src/componentes/empresa/SelectorSedeAdaptativo.jsx';
import { EmpresaLayout } from '../../src/paginas/empresa/EmpresaLayout.jsx';
import { EmpresaResumenPagina } from '../../src/paginas/empresa/EmpresaResumenPagina.jsx';
import { EmpresaMiembrosPagina } from '../../src/paginas/empresa/EmpresaMiembrosPagina.jsx';
import { EmpresaPagosPagina } from '../../src/paginas/empresa/EmpresaPagosPagina.jsx';
import { EmpresaBuzonPagina } from '../../src/paginas/empresa/EmpresaBuzonPagina.jsx';
import { EmpresaEventosPagina } from '../../src/paginas/empresa/EmpresaEventosPagina.jsx';
import { EmpresaPersonalPagina } from '../../src/paginas/empresa/EmpresaPersonalPagina.jsx';

expect.extend(toHaveNoViolations);

function respuestaJson(cuerpo, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (clave) =>
        String(clave).toLowerCase() === 'content-type' ? 'application/json' : null,
    },
    json: () => Promise.resolve(cuerpo),
  });
}

function instalarFetch(mock) {
  const fetchOriginal = global.fetch;
  global.fetch = jest.fn(mock);
  return () => {
    global.fetch = fetchOriginal;
  };
}

function metodo(opciones) {
  return String(opciones?.method || 'GET').toUpperCase();
}

function renderConContexto(ui, { idiomaInicial = 'es', rutaInicial = '/empresa/resumen' } = {}) {
  return render(
    <I18nProveedor idiomaInicial={idiomaInicial}>
      <MemoryRouter initialEntries={[rutaInicial]}>{ui}</MemoryRouter>
    </I18nProveedor>,
  );
}

describe('Panel Empresa Multi-Sede Adaptativo — SEM', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('oculta completamente SelectorSedeAdaptativo con 1 sede y lo muestra con >= 2 sedes', () => {
    const { rerender } = renderConContexto(
      <SelectorSedeAdaptativo sedes={[{ id: 'central', nombre: 'Sede Central' }]} />,
    );

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();

    rerender(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <SelectorSedeAdaptativo
            sedes={[
              { id: 'central', nombre: 'Sede Central' },
              { id: 'escazu', nombre: 'Sede Escazú' },
            ]}
          />
        </MemoryRouter>
      </I18nProveedor>,
    );

    const selector = screen.getByRole('combobox', { name: /Sucursal activa/i });
    expect(selector).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sede Escazú' })).toBeInTheDocument();
  });

  test('renderiza Resumen con Aforo en sala (ES/EN), 4 estados de UI y 0 violaciones jest-axe', async () => {
    const user = userEvent.setup();
    const { container } = renderConContexto(
      <Routes>
        <Route
          path="/empresa/*"
          element={
            <EmpresaLayout
              sedes={[
                { id: 'central', nombre: 'Sede Central' },
                { id: 'heredia', nombre: 'Sede Heredia' },
              ]}
            />
          }
        >
          <Route path="resumen" element={<EmpresaResumenPagina />} />
        </Route>
      </Routes>,
    );

    expect(screen.getAllByText(/Aforo en sala/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/no muestra calificaciones ni puntajes punitivos/i)).toBeInTheDocument();

    const resultadosAxe = await axe(container);
    expect(resultadosAxe).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: /^EN \(/i }));
    expect(screen.getAllByText(/Room occupancy/i).length).toBeGreaterThan(0);

    // Verificar estados loading, empty y error
    const { rerender } = renderConContexto(<EmpresaResumenPagina estadoVista="loading" />);
    expect(screen.getByText(/Cargando información operativa/i)).toBeInTheDocument();

    rerender(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EmpresaResumenPagina estadoVista="empty" />
        </MemoryRouter>
      </I18nProveedor>,
    );
    expect(screen.getByText(/Sin registros disponibles/i)).toBeInTheDocument();

    rerender(
      <I18nProveedor idiomaInicial="es">
        <MemoryRouter>
          <EmpresaResumenPagina estadoVista="error" />
        </MemoryRouter>
      </I18nProveedor>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/No se pudo cargar la vista/i);
  });

  test('permite previsualizar y aplicar importador CSV Upsert por cédula (Nuevo / Actualización / Observación)', async () => {
    const user = userEvent.setup();
    const restaurarFetch = instalarFetch((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/members/import/preview')) {
        return respuestaJson({ dato: { previewId: 'prev-1', toCreateCount: 1, toUpdateCount: 1 } });
      }
      if (u.includes('/members/import/commit')) {
        return respuestaJson({ dato: { createdCount: 1, updatedCount: 1 } });
      }
      if (u.includes('/api/v1/company/members')) {
        return respuestaJson({
          datos: [
            {
              id: 'm-camila',
              fullName: 'Camila Rojas Méndez',
              nationalId: '1-1452-0891',
              paymentStatus: 'up_to_date',
            },
          ],
        });
      }
      return respuestaJson({ dato: {} });
    });

    try {
      const { container } = renderConContexto(<EmpresaMiembrosPagina />);
      expect(await screen.findByText('Camila Rojas Méndez')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Cargar lote de ejemplo/i }));

      expect(screen.getByText('Andrés Valverde Solís')).toBeInTheDocument();
      expect(screen.getByText('Nuevo')).toBeInTheDocument();
      expect(screen.getAllByText('Actualización').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Observación').length).toBeGreaterThan(0);

      await user.click(screen.getByRole('button', { name: /Confirmar importación/i }));
      expect(await screen.findByRole('status')).toHaveTextContent(
        /Importación aplicada: 1 nuevos y 1 actualizados/i,
      );

      const resultadosAxe = await axe(container);
      expect(resultadosAxe).toHaveNoViolations();
    } finally {
      restaurarFetch();
    }
  });

  test('opera Pagos 100 % manuales SIN IA (CRC/USD, SINPE, días de gracia 1–3) y 0 violaciones axe', async () => {
    const user = userEvent.setup();
    let pagos = [
      {
        id: 'pay-1',
        client_profile_id: 'm-1',
        amount: 68,
        currency: 'USD',
        payment_method: 'sinpe',
        reference_code: 'SNP-INICIAL',
        status: 'paid',
        paid_at: '2026-12-01',
      },
    ];
    const miembros = [
      {
        id: 'm-1',
        fullName: 'Lucía Fernández',
        nationalId: '1-1111-1111',
        paymentStatus: 'up_to_date',
      },
    ];

    const restaurarFetch = instalarFetch((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/company/payments') && metodo(opciones) === 'POST') {
        const body = JSON.parse(opciones.body || '{}');
        pagos = [
          {
            id: 'pay-new',
            client_profile_id: body.clientProfileId,
            amount: body.amount,
            currency: body.currency,
            payment_method: body.paymentMethod,
            reference_code: body.referenceCode,
            status: 'paid',
            paid_at: '2026-12-08',
            grace_days_override: body.graceDaysOverride,
          },
          ...pagos,
        ];
        return respuestaJson({ dato: pagos[0] }, 201);
      }
      if (u.includes('/api/v1/company/payments')) {
        return respuestaJson({ datos: pagos });
      }
      if (u.includes('/api/v1/company/members')) {
        return respuestaJson({ datos: miembros });
      }
      return respuestaJson({ dato: {} });
    });

    try {
      const { container } = renderConContexto(<EmpresaPagosPagina />);
      expect(await screen.findByText('SNP-INICIAL')).toBeInTheDocument();

      // Cero botones de OCR o IA
      expect(
        screen.queryByRole('button', { name: /\b(OCR|IA|AI)\b|Escanear comprobante/i }),
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Control 100 % manual/i)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /USD \$/i }));
      expect(screen.getAllByText(/USD \$68/).length).toBeGreaterThan(0);

      await user.click(screen.getByRole('button', { name: /\+ Registrar pago manual/i }));
      const dialogo = screen.getByRole('dialog');

      await user.type(within(dialogo).getByLabelText(/Número de referencia manual/i), 'SNP-999001');
      await user.selectOptions(within(dialogo).getByLabelText(/Días de gracia permitidos/i), '2');
      await user.click(within(dialogo).getByRole('button', { name: /^Registrar pago$/i }));

      expect(await screen.findByRole('status')).toHaveTextContent(
        /Pago manual registrado correctamente/i,
      );
      expect(await screen.findByText('SNP-999001')).toBeInTheDocument();

      const resultadosAxe = await axe(container);
      expect(resultadosAxe).toHaveNoViolations();
    } finally {
      restaurarFetch();
    }
  });

  test('gestiona Buzón con 3 pestañas, +1 anti-spam y 3 estados en máquinas, y Solo Gerencia en denuncias', async () => {
    const user = userEvent.setup();
    const reportes = [
      {
        id: 'rep-1',
        machine_key: 'prensa',
        machine_name: 'Prensa de piernas',
        description: 'Sala principal',
        confirmations_count: 3,
        status: 'reported',
      },
      {
        id: 'rep-2',
        machine_key: 'caminadora',
        machine_name: 'Caminadora 2',
        description: 'Zona cardio',
        confirmations_count: 1,
        status: 'in_repair',
      },
    ];

    const restaurarFetch = instalarFetch((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/machines/reports/') && metodo(opciones) === 'PATCH') {
        const id = u.split('/machines/reports/')[1].split('/')[0];
        const body = JSON.parse(opciones.body || '{}');
        const reporte = reportes.find((item) => item.id === id);
        if (reporte) reporte.status = body.status || 'reported';
        return respuestaJson({ dato: reporte });
      }
      if (u.includes('/machines/reports') && metodo(opciones) === 'POST') {
        return respuestaJson({ dato: { id: 'rep-nuevo' } }, 201);
      }
      if (u.includes('/machines/reports')) {
        return respuestaJson({ datos: reportes });
      }
      if (u.includes('/inbox/anonymous')) {
        return respuestaJson({
          datos: [
            {
              id: 'den-1',
              message: 'Ruido excesivo en la zona de peso libre.',
              subject: 'Convivencia',
              status: 'unread',
            },
          ],
        });
      }
      return respuestaJson({ dato: {} });
    });

    try {
      const { container } = renderConContexto(<EmpresaBuzonPagina />);

      // +1 anti-spam en la primera máquina
      const botonesConfirmar = await screen.findAllByRole('button', {
        name: /\+1 Confirmar avería/i,
      });
      await user.click(botonesConfirmar[0]);
      expect(await screen.findByText(/4 confirmaciones/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Confirmada \(\+1\)/i })).toBeDisabled();

      // Transición a los 3 estados: Reportada -> Confirmada en Reparación -> Reparada
      const selectoresEstado = screen.getAllByLabelText(/Estado del equipo/i);
      await user.selectOptions(selectoresEstado[0], 'en_reparacion');
      expect(screen.getAllByText(/Aviso activo en sala/i).length).toBeGreaterThan(0);

      await user.selectOptions(selectoresEstado[0], 'reparada');
      expect(selectoresEstado[0]).toHaveValue('reparada');

      // Pestaña Comentarios directos
      await user.click(screen.getByRole('tab', { name: /Comentarios directos/i }));
      expect(screen.getByText(/no pasan por el entrenador/i)).toBeInTheDocument();

      // Pestaña Denuncias Anónimas (Solo Gerencia)
      await user.click(screen.getByRole('tab', { name: /Denuncias anónimas/i }));
      expect(screen.getByText(/Solo Gerencia/i)).toBeInTheDocument();
      expect(screen.getByText(/Anónimo verificado/i)).toBeInTheDocument();

      const resultadosAxe = await axe(container);
      expect(resultadosAxe).toHaveNoViolations();
    } finally {
      restaurarFetch();
    }
  });

  test('publica eventos y reasigna cartera de personal en 2 clics (Permanente/Temporal) sin violaciones axe', async () => {
    const user = userEvent.setup();
    let eventos = [];
    const personal = [
      {
        id: 'tr-1',
        fullName: 'Laura Jiménez',
        role: 'trainer',
        shiftStatus: 'Mañana',
        activeClientsCount: 5,
      },
      {
        id: 'tr-2',
        fullName: 'Carlos Navarro',
        role: 'trainer',
        shiftStatus: 'Tarde',
        activeClientsCount: 3,
      },
    ];

    const restaurarFetch = instalarFetch((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/company/events') && metodo(opciones) === 'POST') {
        const body = JSON.parse(opciones.body || '{}');
        const nuevo = {
          id: 'ev-1',
          title: body.title,
          description: body.description,
          event_type: body.eventType,
          starts_at: body.startsAt,
          branch_id: body.branchId,
        };
        eventos = [nuevo, ...eventos];
        return respuestaJson({ dato: nuevo }, 201);
      }
      if (u.includes('/api/v1/company/events')) {
        return respuestaJson({ datos: eventos });
      }
      if (u.includes('/api/v1/company/staff/reassign-portfolio')) {
        return respuestaJson({ dato: { reassignedCount: 0 } });
      }
      if (u.includes('/api/v1/company/staff')) {
        return respuestaJson({
          datos: personal.filter((persona) => persona.role === 'trainer'),
        });
      }
      if (u.includes('/api/v1/company/members')) {
        return respuestaJson({ datos: [] });
      }
      return respuestaJson({ dato: {} });
    });

    try {
      const { container: contEventos, unmount: unmountEventos } = renderConContexto(
        <EmpresaEventosPagina />,
      );

      await user.type(
        await screen.findByLabelText(/Título del evento o promoción/i),
        'Reto de Movilidad Enero',
      );
      await user.type(screen.getByLabelText(/Descripción breve/i), 'Circuito de movilidad guiado.');
      await user.click(screen.getByRole('button', { name: /Publicar aviso/i }));
      expect(await screen.findByText('Reto de Movilidad Enero')).toBeInTheDocument();

      expect(await axe(contEventos)).toHaveNoViolations();
      unmountEventos();

      const { container: contPersonal } = renderConContexto(<EmpresaPersonalPagina />);
      const botonesReasignar = await screen.findAllByRole('button', {
        name: /Reasignar cartera/i,
      });

      // Clic 1: abrir modal
      await user.click(botonesReasignar[0]);
      const dialogo = screen.getByRole('dialog');

      // Clic 2: seleccionar Temporal y confirmar
      await user.click(within(dialogo).getByLabelText(/Temporal/i));
      await user.click(within(dialogo).getByRole('button', { name: /Confirmar reasignación/i }));

      expect(await screen.findByRole('status')).toHaveTextContent(
        /sin pérdida de historial biomecánico/i,
      );
      expect(await axe(contPersonal)).toHaveNoViolations();
    } finally {
      restaurarFetch();
    }
  });

  test('Resumen calcula Donut SVG en vivo desde /company/members, filtra clientes y registra nuevo cliente con enlace PWA', async () => {
    const user = userEvent.setup();
    const fetchOriginal = global.fetch;
    let miembrosServidor = [
      {
        id: 'm-10',
        fullName: 'Lucía Fernández',
        cedula: '1-1111-1111',
        phone: '8811-2233',
        email: 'lucia@correo.cr',
        membershipStatus: 'al_dia',
        validUntil: '2027-01-10',
        assignedTrainerId: 'tr-1',
        onboardingState: 'active',
      },
      {
        id: 'm-11',
        fullName: 'Pedro Salas',
        cedula: '2-2222-2222',
        phone: '8822-3344',
        email: 'pedro@correo.cr',
        membershipStatus: 'en_gracia',
        validUntil: '2026-12-06',
        assignedTrainerId: 'tr-2',
        onboardingState: 'day_zero',
      },
      {
        id: 'm-12',
        fullName: 'Marta Quirós',
        cedula: '3-3333-3333',
        phone: '8833-4455',
        email: 'marta@correo.cr',
        membershipStatus: 'vencido',
        validUntil: '2026-11-15',
        assignedTrainerId: 'tr-2',
        onboardingState: 'day_zero',
      },
    ];

    global.fetch = jest.fn((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/company/staff')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () =>
            Promise.resolve({
              datos: [
                { id: 'tr-1', fullName: 'Laura Jiménez' },
                { id: 'tr-2', fullName: 'Carlos Navarro' },
              ],
            }),
        });
      }
      if (u.includes('/api/v1/company/members') && opciones.method === 'POST') {
        const body = JSON.parse(opciones.body);
        const nuevo = {
          id: 'm-99',
          fullName: body.fullName,
          cedula: body.cedula,
          phone: body.phone,
          email: body.email,
          membershipStatus: 'al_dia',
          validUntil: body.validUntil,
          assignedTrainerId: body.assignedTrainerId,
          onboardingState: 'day_zero',
        };
        miembrosServidor = [nuevo, ...miembrosServidor];
        return Promise.resolve({
          ok: true,
          status: 201,
          headers: { get: () => 'application/json' },
          json: () =>
            Promise.resolve({
              dato: { ...nuevo, activationUrl: 'https://sem.fit/activar/tok-99' },
            }),
        });
      }
      if (u.includes('/api/v1/company/members')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () => Promise.resolve({ datos: miembrosServidor }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: () => Promise.resolve({ dato: {} }),
      });
    });

    try {
      const { container } = renderConContexto(<EmpresaResumenPagina />);

      expect(await screen.findByText('Lucía Fernández')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Estado de membresías' })).toBeInTheDocument();
      expect(screen.getByText('33%')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Tendencia semanal de asistencias' })).toBeInTheDocument();
      expect(screen.getAllByText(/Pendiente de evaluación Día 0/i).length).toBeGreaterThan(0);

      // Filtro rápido
      await user.click(screen.getByRole('button', { name: /^Vencidos$/i }));
      expect(screen.getByText('Marta Quirós')).toBeInTheDocument();
      expect(screen.queryByText('Lucía Fernández')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^Todos$/i }));

      // Modal Registrar nuevo cliente
      await user.click(screen.getByRole('button', { name: /\+ Registrar nuevo cliente/i }));
      const dialogo = screen.getByRole('dialog');

      await user.type(within(dialogo).getByLabelText(/Nombre completo/i), 'Valeria Castro');
      await user.type(within(dialogo).getByLabelText(/Número de cédula/i), '1-1589-0234');
      await user.type(within(dialogo).getByLabelText(/Teléfono/i), '8800-1122');
      await user.type(within(dialogo).getByLabelText(/Correo electrónico/i), 'valeria@correo.cr');
      await user.type(within(dialogo).getByLabelText(/Contraseña temporal/i), 'Sem-2026-Clave!');
      await user.selectOptions(within(dialogo).getByLabelText(/Entrenador asignado/i), 'tr-2');
      await user.click(within(dialogo).getByRole('button', { name: /Registrar y generar enlace/i }));

      expect(await screen.findByText('https://sem.fit/activar/tok-99')).toBeInTheDocument();
      expect(within(dialogo).getByRole('button', { name: /Copiar kit WhatsApp/i })).toBeInTheDocument();
      await user.click(within(dialogo).getByRole('button', { name: /^Cerrar$/i }));

      // Lista y Donut actualizados (2 al día de 4 = 50%)
      expect(screen.getByText('Valeria Castro')).toBeInTheDocument();
      expect(screen.getByText('50%')).toBeInTheDocument();

      expect(await axe(container)).toHaveNoViolations();
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  test('no envía branchId: "central", muestra error real en role="alert" si falla el registro y formatea membershipEndsAt', async () => {
    const user = userEvent.setup();
    const fetchOriginal = global.fetch;
    const bodiesEnviados = [];
    let fallarSiguientePost = true;

    global.fetch = jest.fn((url, opciones = {}) => {
      const u = String(url);
      if (u.includes('/api/v1/company/branches')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () => Promise.resolve({ datos: [] }),
        });
      }
      if (u.includes('/api/v1/company/staff')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () => Promise.resolve({ datos: [{ id: 'tr-1', fullName: 'Laura Jiménez' }] }),
        });
      }
      if (u.includes('/api/v1/company/members') && opciones.method === 'POST') {
        bodiesEnviados.push(JSON.parse(opciones.body));
        if (fallarSiguientePost) {
          fallarSiguientePost = false;
          return Promise.resolve({
            ok: false,
            status: 422,
            headers: { get: () => 'application/json' },
            json: () =>
              Promise.resolve({
                error: { mensaje: 'La cédula ya está registrada en esta sede.' },
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 201,
          headers: { get: () => 'application/json' },
          json: () =>
            Promise.resolve({
              dato: {
                id: 'm-nuevo',
                fullName: 'Valeria Castro',
                activationUrl: 'https://sem.fit/activar/tok-ok',
              },
            }),
        });
      }
      if (u.includes('/api/v1/company/members')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: () =>
            Promise.resolve({
              datos: [
                {
                  id: 'm-end-1',
                  fullName: 'Andrea Mora',
                  cedula: '1-2345-6789',
                  phone: '8800-9900',
                  email: 'andrea@correo.cr',
                  membershipStatus: 'al_dia',
                  membershipEndsAt: '2026-05-05T00:00:00.000Z',
                  assignedTrainerId: 'tr-1',
                },
              ],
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

    try {
      renderConContexto(
        <Routes>
          <Route path="/empresa/*" element={<EmpresaLayout />}>
            <Route path="resumen" element={<EmpresaResumenPagina />} />
          </Route>
        </Routes>,
      );

      expect(await screen.findByText('Andrea Mora')).toBeInTheDocument();
      expect(screen.getByText('05 may 2026')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /\+ Registrar nuevo cliente/i }));
      const dialogo = screen.getByRole('dialog');

      await user.type(within(dialogo).getByLabelText(/Nombre completo/i), 'Valeria Castro');
      await user.type(within(dialogo).getByLabelText(/Número de cédula/i), '1-1589-0234');
      await user.type(within(dialogo).getByLabelText(/Teléfono/i), '8800-1122');
      await user.type(within(dialogo).getByLabelText(/Correo electrónico/i), 'valeria@correo.cr');
      await user.type(within(dialogo).getByLabelText(/Contraseña temporal/i), 'Sem-2026-Clave!');
      await user.click(within(dialogo).getByRole('button', { name: /Registrar y generar enlace/i }));

      expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
        'La cédula ya está registrada en esta sede.',
      );
      expect(within(dialogo).queryByText(/Cliente registrado y asignado/i)).not.toBeInTheDocument();
      expect(bodiesEnviados[0].branchId).toBeUndefined();
      expect(bodiesEnviados[0].branchId).not.toBe('central');
    } finally {
      global.fetch = fetchOriginal;
    }
  }, 15000);
});

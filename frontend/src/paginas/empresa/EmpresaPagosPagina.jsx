import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  anularPagoManual,
  listarMiembros,
  listarPagos,
  registrarPagoManual,
} from '../../servicios/operacionServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ESTADO_PAGO = {
  paid: 'al_dia',
  day_pass_authorized: 'al_dia',
  in_grace: 'gracia',
  overdue: 'vencido',
  voided: 'anulado',
};

function fechaIsoHoy() {
  return new Date().toISOString().slice(0, 10);
}

function sumarDias(fecha, dias) {
  const base = new Date(`${fecha}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

function mapearPago(raw, mapaMiembros) {
  const cliente = mapaMiembros.get(String(raw.client_profile_id || raw.clientProfileId || ''));
  return {
    id: raw.id,
    fecha: String(raw.paid_at || raw.created_at || raw.period_start || '').slice(0, 10) || '—',
    cliente: cliente?.nombre || 'Cliente SEM',
    cedula: cliente?.cedula || '—',
    clientProfileId: raw.client_profile_id || raw.clientProfileId,
    metodo: raw.payment_method || raw.paymentMethod || 'other',
    referencia: raw.reference_code || raw.referenceCode || '—',
    monto: Number(raw.amount ?? 0),
    moneda: raw.currency || 'CRC',
    estado: ESTADO_PAGO[raw.status] || raw.status || 'al_dia',
    diasGracia: Number(raw.grace_days_override ?? raw.graceDaysOverride ?? 3),
    periodoInicio: raw.period_start || raw.periodStart || null,
    periodoFin: raw.period_end || raw.periodEnd || null,
    anulado: raw.status === 'voided',
  };
}

/**
 * Control 100 % manual de pagos SIN IA (cero OCR, cero lectura automática).
 */
export function EmpresaPagosPagina({
  estadoVista = 'success',
  pagosIniciales,
  monedaProp,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const contexto = useOutletContext?.() || {};
  const sedeActivaId = contexto.sedeActivaId;
  const [monedaLocal, setMonedaLocal] = useState(monedaProp || contexto.moneda || 'CRC');
  const monedaActiva = monedaProp || contexto.moneda || monedaLocal;

  const busquedaId = useId();
  const [pagosRaw, setPagosRaw] = useState(pagosIniciales || []);
  const [miembrosRaw, setMiembrosRaw] = useState([]);
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [consulta, setConsulta] = useState('');
  const [mostrarModal, setMostrarModal] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [procesando, setProcesando] = useState(false);

  const [clienteId, setClienteId] = useState('');
  const [monto, setMonto] = useState('35000');
  const [metodo, setMetodo] = useState('sinpe');
  const [referencia, setReferencia] = useState('');
  const [diasGracia, setDiasGracia] = useState('3');
  const [periodoInicio, setPeriodoInicio] = useState(fechaIsoHoy());
  const [periodoFin, setPeriodoFin] = useState(sumarDias(fechaIsoHoy(), 30));

  const cargarDatos = useCallback(
    async (signal) => {
      const query = ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {};
      setEstadoCarga('loading');
      setErrorCarga(false);
      try {
        const [respPagos, respMiembros] = await Promise.all([
          listarPagos(query, { signal }),
          listarMiembros({}, { signal }).catch(() => null),
        ]);
        setPagosRaw(extraerListaRespuesta(respPagos, ['payments', 'items']));
        setMiembrosRaw(
          respMiembros ? extraerListaRespuesta(respMiembros, ['members', 'items']) : [],
        );
        setEstadoCarga('success');
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setErrorCarga(true);
        setEstadoCarga('error');
      }
    },
    [sedeActivaId],
  );

  useEffect(() => {
    if (!mostrarModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMostrarModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mostrarModal]);

  useEffect(() => {
    if (pagosIniciales) return undefined;
    const controlador = new AbortController();
    cargarDatos(controlador.signal);
    return () => controlador.abort();
  }, [cargarDatos, pagosIniciales]);

  const miembros = useMemo(
    () =>
      miembrosRaw.map((miembro) => ({
        id: miembro.id,
        nombre: miembro.fullName || miembro.nombre || 'Cliente SEM',
        cedula: miembro.nationalId || miembro.national_id || '—',
      })),
    [miembrosRaw],
  );

  const mapaMiembros = useMemo(
    () => new Map(miembros.map((m) => [String(m.id), m])),
    [miembros],
  );

  const pagos = useMemo(
    () => pagosRaw.map((pago) => mapearPago(pago, mapaMiembros)),
    [pagosRaw, mapaMiembros],
  );

  useEffect(() => {
    if (!clienteId && miembros[0]?.id) {
      setClienteId(String(miembros[0].id));
    }
  }, [clienteId, miembros]);

  if (estadoVista === 'loading' || estadoCarga === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (errorCarga) {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => {
            if (alReintentar) {
              alReintentar();
              return;
            }
            cargarDatos();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  function formatearMonto(pago) {
    const moneda = pago.moneda || monedaActiva;
    if (moneda === 'USD') {
      return `USD $${Number(pago.monto).toLocaleString('en-US')}`;
    }
    return `CRC ₡${Number(pago.monto).toLocaleString('es-CR')}`;
  }

  function etiquetaMetodo(valor) {
    if (valor === 'sinpe') return te('pagos.metodoSinpe');
    if (valor === 'transfer') return te('pagos.metodoTransferencia');
    if (valor === 'cash') return te('pagos.metodoEfectivo');
    if (valor === 'card') return te('pagos.metodoTarjeta');
    if (valor === 'other') return 'Otro';
    return valor || '—';
  }

  async function manejarRegistroPago(evento) {
    evento.preventDefault();
    if (!clienteId) {
      setErrorAccion(
        'Selecciona un miembro registrado para asociar el pago manual.',
      );
      return;
    }

    setProcesando(true);
    setErrorAccion('');
    setFeedback('');
    try {
      await registrarPagoManual({
        clientProfileId: clienteId,
        amount: Number(monto) || 0,
        currency: monedaActiva,
        paymentMethod: metodo,
        periodStart: periodoInicio,
        periodEnd: periodoFin,
        graceDaysOverride: Math.min(3, Math.max(1, Number(diasGracia) || 1)),
        referenceCode: referencia.trim() || undefined,
        recordType: 'membership',
      });
      await cargarDatos();
      setMostrarModal(false);
      setReferencia('');
      setFeedback(te('pagos.pagoRegistradoOk'));
    } catch (err) {
      setErrorAccion(err?.mensaje || 'No se pudo registrar el pago manual.');
    } finally {
      setProcesando(false);
    }
  }

  async function anularPago(id) {
    setErrorAccion('');
    try {
      await anularPagoManual(id, { reason: te('pagos.motivoAnulacion') });
      await cargarDatos();
      setFeedback('Pago anulado correctamente.');
    } catch (err) {
      setErrorAccion(err?.mensaje || 'No se pudo anular el pago.');
    }
  }

  const filtrados =
    estadoVista === 'empty'
      ? []
      : pagos.filter((pago) => {
          if (filtroEstado !== 'todos' && pago.estado !== filtroEstado) {
            return false;
          }
          const termino = consulta.trim().toLowerCase();
          if (!termino) return true;
          return (
            pago.cliente.toLowerCase().includes(termino) ||
            pago.cedula.toLowerCase().includes(termino) ||
            pago.referencia.toLowerCase().includes(termino)
          );
        });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">TESORERÍA · SIN IA</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('pagos.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{te('pagos.subtitulo')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!contexto.setMoneda ? (
            <div
              role="group"
              aria-label={te('comun.monedaEtiqueta')}
              className="inline-flex rounded-full border border-line bg-surface p-1"
            >
              {['CRC', 'USD'].map((cod) => (
                <button
                  key={cod}
                  type="button"
                  aria-pressed={monedaActiva === cod}
                  onClick={() => setMonedaLocal(cod)}
                  className={`min-h-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold ${
                    monedaActiva === cod ? 'bg-ink text-surface' : 'text-ink'
                  }`}
                >
                  {cod === 'CRC' ? 'CRC ₡' : 'USD $'}
                </button>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setErrorAccion('');
              setMostrarModal(true);
            }}
            className="min-h-[44px] cursor-pointer rounded-xl bg-ink px-5 py-2 text-sm font-semibold text-paper transition hover:bg-ink/90"
          >
            {te('pagos.registrarBtn')}
          </button>
        </div>
      </header>

      <p className="rounded-md border border-line bg-surface px-4 py-3 text-xs text-muted">
        {te('pagos.avisoSinIa')}
      </p>

      {feedback ? (
        <p
          role="status"
          className="rounded-md border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-olive"
        >
          {feedback}
        </p>
      ) : null}

      {errorAccion && !mostrarModal ? (
        <p
          role="alert"
          className="rounded-md border border-clinical-red/40 bg-surface px-4 py-3 text-sm text-clinical-red"
        >
          {errorAccion}
        </p>
      ) : null}

      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={te('pagos.colEstado')}>
            {[
              { id: 'todos', clave: 'pagos.filtroTodos' },
              { id: 'al_dia', clave: 'pagos.filtroAlDia' },
              { id: 'gracia', clave: 'pagos.filtroGracia' },
              { id: 'vencido', clave: 'pagos.filtroVencido' },
            ].map((filtro) => (
              <button
                key={filtro.id}
                type="button"
                aria-pressed={filtroEstado === filtro.id}
                onClick={() => setFiltroEstado(filtro.id)}
                className={`min-h-[44px] cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  filtroEstado === filtro.id
                    ? 'border-accent bg-accent text-surface'
                    : 'border-line bg-paper text-ink hover:border-ink'
                }`}
              >
                {te(filtro.clave)}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-72">
            <label htmlFor={busquedaId} className="sr-only">
              {te('comun.buscar')}
            </label>
            <input
              id={busquedaId}
              type="search"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              placeholder={te('pagos.buscarPlaceholder')}
              className="min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        {filtrados.length === 0 ? (
          <p role="status" className="mt-5 text-sm text-muted">
            {te('pagos.sinPagos')}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-md border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                  <th scope="col" className="px-4 py-3">{te('pagos.colFecha')}</th>
                  <th scope="col" className="px-4 py-3">{te('pagos.colCliente')}</th>
                  <th scope="col" className="px-4 py-3">{te('pagos.colMetodo')}</th>
                  <th scope="col" className="px-4 py-3">{te('pagos.colMonto')}</th>
                  <th scope="col" className="px-4 py-3">{te('pagos.colEstado')}</th>
                  <th scope="col" className="px-4 py-3">{te('pagos.colAcciones')}</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((pago) => (
                  <tr key={pago.id} className="border-b border-line/70 last:border-b-0">
                    <td className="sem-tabular px-4 py-3 text-muted">{pago.fecha}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-ink">{pago.cliente}</span>
                      <span className="block text-xs text-muted">{pago.referencia}</span>
                    </td>
                    <td className="px-4 py-3 text-ink">{etiquetaMetodo(pago.metodo)}</td>
                    <td className="sem-tabular px-4 py-3 font-medium text-ink">
                      {formatearMonto(pago)}
                    </td>
                    <td className="px-4 py-3">
                      {pago.anulado ? (
                        <span className="inline-flex rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs text-muted">
                          {te('pagos.anuladoBadge')}
                        </span>
                      ) : (
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            pago.estado === 'al_dia'
                              ? 'border-olive/40 bg-olive/10 text-olive'
                              : pago.estado === 'gracia'
                              ? 'border-amber/50 bg-amber/10 text-amber'
                              : 'border-accent/40 bg-accent/10 text-accent'
                          }`}
                        >
                          {pago.estado === 'al_dia'
                            ? te('pagos.filtroAlDia')
                            : pago.estado === 'gracia'
                            ? te('pagos.filtroGracia')
                            : te('pagos.filtroVencido')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {!pago.anulado ? (
                        <button
                          type="button"
                          onClick={() => anularPago(pago.id)}
                          className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-3 py-1 text-xs text-muted hover:border-ink hover:text-ink"
                        >
                          {te('pagos.anularBtn')}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {mostrarModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-pago-manual-titulo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(25,25,21,0.56)] p-4 backdrop-blur-[3px]"
        >
          <div className="w-full max-w-lg rounded-[20px] border border-line bg-surface p-6 shadow-[0_24px_60px_rgba(37,37,32,0.34)]">
            <h2 id="modal-pago-manual-titulo" className="text-xl text-ink">
              {te('pagos.modalTitulo')}
            </h2>
            <p className="mt-1 text-xs text-muted">{te('pagos.avisoSinIa')}</p>

            <form onSubmit={manejarRegistroPago} className="mt-4 space-y-3">
              <div>
                <label htmlFor="pago-cliente" className="block text-xs text-muted">
                  {te('pagos.campoCliente')}
                </label>
                <select
                  id="pago-cliente"
                  value={clienteId}
                  onChange={(e) => setClienteId(e.target.value)}
                  required
                  className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  {miembros.length === 0 ? <option value="">—</option> : null}
                  {miembros.map((miembro) => (
                    <option key={miembro.id} value={miembro.id}>
                      {miembro.nombre} · {miembro.cedula}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pago-monto" className="block text-xs text-muted">
                    {te('pagos.campoMonto')} ({monedaActiva === 'USD' ? 'USD $' : 'CRC ₡'})
                  </label>
                  <input
                    id="pago-monto"
                    type="number"
                    min="1"
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    required
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="pago-metodo" className="block text-xs text-muted">
                    {te('pagos.campoMetodo')}
                  </label>
                  <select
                    id="pago-metodo"
                    value={metodo}
                    onChange={(e) => setMetodo(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  >
                    <option value="sinpe">{te('pagos.metodoSinpe')}</option>
                    <option value="transfer">{te('pagos.metodoTransferencia')}</option>
                    <option value="cash">{te('pagos.metodoEfectivo')}</option>
                    <option value="card">{te('pagos.metodoTarjeta')}</option>
                    <option value="other">Otro</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pago-referencia" className="block text-xs text-muted">
                    {te('pagos.campoReferencia')}
                  </label>
                  <input
                    id="pago-referencia"
                    type="text"
                    value={referencia}
                    onChange={(e) => setReferencia(e.target.value)}
                    required
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="pago-gracia" className="block text-xs text-muted">
                    {te('pagos.campoGracia')}
                  </label>
                  <select
                    id="pago-gracia"
                    value={diasGracia}
                    onChange={(e) => setDiasGracia(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  >
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">3</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pago-periodo-inicio" className="block text-xs text-muted">
                    {te('pagos.campoPeriodoInicio')}
                  </label>
                  <input
                    id="pago-periodo-inicio"
                    type="date"
                    value={periodoInicio}
                    onChange={(e) => setPeriodoInicio(e.target.value)}
                    required
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="pago-vigencia" className="block text-xs text-muted">
                    {te('pagos.campoVigencia')}
                  </label>
                  <input
                    id="pago-vigencia"
                    type="date"
                    value={periodoFin}
                    onChange={(e) => setPeriodoFin(e.target.value)}
                    required
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

              {errorAccion ? (
                <p role="alert" className="text-xs font-medium text-clinical-red">
                  {errorAccion}
                </p>
              ) : null}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMostrarModal(false)}
                  className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-4 py-2 text-sm text-ink"
                >
                  {te('comun.cancelar')}
                </button>
                <button
                  type="submit"
                  disabled={procesando}
                  className="min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface disabled:opacity-60"
                >
                  {te('pagos.guardarPago')}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

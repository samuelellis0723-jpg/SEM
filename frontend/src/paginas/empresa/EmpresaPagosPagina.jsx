import { useId, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const PAGOS_DEFAULT = [
  {
    id: 'p-1',
    fecha: '2026-12-03',
    cliente: 'Camila Rojas Méndez',
    cedula: '1-1452-0891',
    metodo: 'SINPE',
    referencia: 'SNP-449012',
    montoCrc: 35000,
    montoUsd: 68,
    estado: 'al_dia',
    diasGracia: 3,
    anulado: false,
  },
  {
    id: 'p-2',
    fecha: '2026-12-01',
    cliente: 'Diego Vargas Mora',
    cedula: '1-1620-0442',
    metodo: 'Transferencia',
    referencia: 'TRF-881204',
    montoCrc: 35000,
    montoUsd: 68,
    estado: 'gracia',
    diasGracia: 2,
    anulado: false,
  },
  {
    id: 'p-3',
    fecha: '2026-11-18',
    cliente: 'Sofía Chacón Quesada',
    cedula: '2-0745-0118',
    metodo: 'Efectivo',
    referencia: 'EFE-102933',
    montoCrc: 32000,
    montoUsd: 62,
    estado: 'vencido',
    diasGracia: 1,
    anulado: false,
  },
];

/**
 * Control 100 % manual de pagos SIN IA (cero OCR, cero lectura automática).
 */
export function EmpresaPagosPagina({
  estadoVista = 'success',
  pagosIniciales = PAGOS_DEFAULT,
  monedaProp,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const contexto = useOutletContext?.() || {};
  const [monedaLocal, setMonedaLocal] = useState(monedaProp || contexto.moneda || 'CRC');
  const monedaActiva = monedaProp || contexto.moneda || monedaLocal;

  const busquedaId = useId();
  const [pagos, setPagos] = useState(pagosIniciales);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [consulta, setConsulta] = useState('');
  const [mostrarModal, setMostrarModal] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [cliente, setCliente] = useState('Sofía Chacón Quesada');
  const [monto, setMonto] = useState('35000');
  const [metodo, setMetodo] = useState('SINPE');
  const [referencia, setReferencia] = useState('');
  const [diasGracia, setDiasGracia] = useState('3');
  const [vigencia, setVigencia] = useState('2027-01-04');
  const [comprobante, setComprobante] = useState('');

  if (estadoVista === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (estadoVista === 'error') {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => alReintentar?.()}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  function formatearMonto(pago) {
    if (monedaActiva === 'USD') {
      return `USD $${Number(pago.montoUsd).toLocaleString('en-US')}`;
    }
    return `CRC ₡${Number(pago.montoCrc).toLocaleString('es-CR')}`;
  }

  function registrarPagoManual(evento) {
    evento.preventDefault();
    const valorNumerico = Number(monto) || 0;
    const nuevoPago = {
      id: `p-${Date.now()}`,
      fecha: vigencia,
      cliente: cliente.trim(),
      cedula: '—',
      metodo,
      referencia: referencia.trim() || 'MANUAL',
      montoCrc: monedaActiva === 'CRC' ? valorNumerico : Math.round(valorNumerico * 515),
      montoUsd: monedaActiva === 'USD' ? valorNumerico : Math.round(valorNumerico / 515),
      estado: 'al_dia',
      diasGracia: Math.min(3, Math.max(1, Number(diasGracia) || 1)),
      comprobante: comprobante.trim(),
      anulado: false,
    };

    setPagos((prev) => [nuevoPago, ...prev]);
    setMostrarModal(false);
    setReferencia('');
    setComprobante('');
    setFeedback(te('pagos.pagoRegistradoOk'));
  }

  function anularPago(id) {
    setPagos((prev) =>
      prev.map((pago) => (pago.id === id ? { ...pago, anulado: true } : pago)),
    );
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
            onClick={() => setMostrarModal(true)}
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
                    <td className="px-4 py-3 text-ink">{pago.metodo}</td>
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

            <form onSubmit={registrarPagoManual} className="mt-4 space-y-3">
              <div>
                <label htmlFor="pago-cliente" className="block text-xs text-muted">
                  {te('pagos.campoCliente')}
                </label>
                <input
                  id="pago-cliente"
                  type="text"
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                  required
                  className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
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
                    <option value="SINPE">{te('pagos.metodoSinpe')}</option>
                    <option value="Transferencia">{te('pagos.metodoTransferencia')}</option>
                    <option value="Efectivo">{te('pagos.metodoEfectivo')}</option>
                    <option value="Tarjeta">{te('pagos.metodoTarjeta')}</option>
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
                  <label htmlFor="pago-vigencia" className="block text-xs text-muted">
                    {te('pagos.campoVigencia')}
                  </label>
                  <input
                    id="pago-vigencia"
                    type="date"
                    value={vigencia}
                    onChange={(e) => setVigencia(e.target.value)}
                    required
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="pago-comprobante" className="block text-xs text-muted">
                    {te('pagos.campoComprobante')}
                  </label>
                  <input
                    id="pago-comprobante"
                    type="text"
                    value={comprobante}
                    onChange={(e) => setComprobante(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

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
                  className="min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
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

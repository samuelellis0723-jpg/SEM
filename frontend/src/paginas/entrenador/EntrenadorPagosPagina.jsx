import { useState } from 'react';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { SelectorMoneda } from '../../componentes/ui/SelectorMoneda.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { registrarPagoClienteIndependiente } from '../../servicios/rutinasServicio.js';

/**
 * Control de pagos de Entrenador Independiente — ESTRICTAMENTE 100 % MANUAL SIN IA.
 */
export function EntrenadorPagosPagina() {
  const { tf } = useEntrenamientoI18n();
  const [moneda, setMoneda] = useState('CRC');
  const [clienteId, setClienteId] = useState('cli-ind-1');
  const [monto, setMonto] = useState('35000');
  const [metodo, setMetodo] = useState('sinpe');
  const [referencia, setReferencia] = useState('');
  const [vigencia, setVigencia] = useState('2027-01-04');
  const [pagos, setPagos] = useState([]);
  const [mensajeOk, setMensajeOk] = useState(false);

  async function manejarRegistro(evento) {
    evento.preventDefault();
    if (!monto) return;
    const payload = {
      amount: String(Number(monto).toFixed(2)),
      currency: moneda,
      method: metodo,
      paidAt: new Date().toISOString(),
      validUntil: vigencia,
      referenceNumber: referencia.trim() || undefined,
    };
    await registrarPagoClienteIndependiente(clienteId, payload).catch(() => {});
    setPagos((prev) => [{ id: `pay-${Date.now()}`, clienteId, ...payload }, ...prev]);
    setReferencia('');
    setMensajeOk(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.pagos.titulo')}</h1>
          <div className="mt-2">
            <SelloHanko tono="oliva">{tf('entrenador.pagos.badgeSinIa')}</SelloHanko>
          </div>
        </div>
        <SelectorMoneda valor={moneda} onChange={setMoneda} />
      </div>

      <TarjetaWashi>
        <form onSubmit={manejarRegistro} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pago-ind-cliente" className="block text-xs font-semibold text-ink">
              Cliente
            </label>
            <input
              id="pago-ind-cliente"
              type="text"
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="pago-ind-monto" className="block text-xs font-semibold text-ink">
              {tf('entrenador.pagos.monto')} ({moneda})
            </label>
            <input
              id="pago-ind-monto"
              type="number"
              min="1"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="pago-ind-metodo" className="block text-xs font-semibold text-ink">
              {tf('entrenador.pagos.metodo')}
            </label>
            <select
              id="pago-ind-metodo"
              value={metodo}
              onChange={(e) => setMetodo(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
            >
              <option value="sinpe">SINPE Móvil (Manual)</option>
              <option value="transfer">Transferencia</option>
              <option value="cash">Efectivo</option>
            </select>
          </div>

          <div>
            <label htmlFor="pago-ind-ref" className="block text-xs font-semibold text-ink">
              {tf('entrenador.pagos.referencia')}
            </label>
            <input
              id="pago-ind-ref"
              type="text"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="pago-ind-vigencia" className="block text-xs font-semibold text-ink">
              {tf('entrenador.pagos.vigencia')}
            </label>
            <input
              id="pago-ind-vigencia"
              type="date"
              value={vigencia}
              onChange={(e) => setVigencia(e.target.value)}
              className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm"
            />
          </div>

          <div className="flex items-end">
            <Boton type="submit" className="w-full">
              {tf('entrenador.pagos.registrarPago')}
            </Boton>
          </div>
        </form>

        {mensajeOk ? (
          <p role="status" className="mt-4 text-xs text-olive">
            {tf('entrenador.pagos.pagoOk')}
          </p>
        ) : null}

        {pagos.length > 0 ? (
          <ul className="mt-5 space-y-2 border-t border-line pt-4">
            {pagos.map((p) => (
              <li
                key={p.id}
                className="sem-tabular flex flex-wrap justify-between rounded-xl border border-line bg-paper px-3 py-2 text-xs"
              >
                <span>
                  {p.clienteId} · {p.method.toUpperCase()} {p.referenceNumber ? `#${p.referenceNumber}` : ''}
                </span>
                <strong>
                  {p.currency} {p.amount}
                </strong>
              </li>
            ))}
          </ul>
        ) : null}
      </TarjetaWashi>
    </div>
  );
}

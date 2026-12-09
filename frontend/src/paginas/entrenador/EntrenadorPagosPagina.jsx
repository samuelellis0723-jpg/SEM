import { useEffect, useState } from 'react';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { SelectorMoneda } from '../../componentes/ui/SelectorMoneda.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

const MEMBRESIAS_INICIALES = [
  {
    id: 'pay-daniela',
    clientId: 'cli-ind-1',
    name: 'Daniela Mora',
    mode: 'Remota · Guanacaste',
    status: 'Pendiente',
    amountCrc: 35000,
    amountUsd: 68,
    due: 'Vence en 2 días',
  },
  {
    id: 'pay-alejandro',
    clientId: 'cli-ind-2',
    name: 'Alejandro Gómez',
    mode: 'Presencial privado',
    status: 'Al día',
    amountCrc: 40000,
    amountUsd: 78,
    due: '18 Dic',
  },
  {
    id: 'pay-valeria',
    clientId: 'cli-ind-3',
    name: 'Valeria Méndez',
    mode: 'Presencial privado',
    status: 'Al día',
    amountCrc: 40000,
    amountUsd: 78,
    due: '24 Dic',
  },
];

function formatearMonto(registro, moneda) {
  if (moneda === 'USD') {
    const val = registro.amountUsd ?? Math.round((registro.amountCrc || 35000) / 515);
    return `$${Number(val).toLocaleString('en-US')}`;
  }
  const val = registro.amountCrc ?? Math.round((registro.amountUsd || 68) * 515);
  return `₡${Number(val).toLocaleString('en-US')}`;
}

function leerPagosStorage(clave) {
  const base = {
    moneda: 'CRC',
    membresias: MEMBRESIAS_INICIALES.map((m) => ({ ...m })),
  };
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(clave) : null;
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      moneda: parsed.moneda === 'USD' ? 'USD' : 'CRC',
      membresias:
        Array.isArray(parsed.membresias) && parsed.membresias.length > 0
          ? parsed.membresias
          : base.membresias,
    };
  } catch {
    return base;
  }
}

function guardarPagosStorage(clave, estado) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(clave, JSON.stringify(estado));
    }
  } catch {
    // Ignorar error de almacenamiento
  }
}

/**
 * Control de pagos de Entrenador Independiente — ESTRICTAMENTE 100 % MANUAL SIN IA.
 */
export function EntrenadorPagosPagina() {
  const { tf } = useEntrenamientoI18n();
  const sesion = useSesionOpcional();
  const { workspaceTipo, mostrarToast } = useEntrenadorWebOpcional();

  const entornoId = sesion?.entornoActivo?.tenantId
    ? sesion.entornoActivo.branchId
      ? `${sesion.entornoActivo.tenantId}-${sesion.entornoActivo.branchId}`
      : sesion.entornoActivo.tenantId
    : workspaceTipo || 'default';
  const claveStorage = `sem:trainer:payments:${entornoId}`;

  const [moneda, setMoneda] = useState(() => leerPagosStorage(claveStorage).moneda);
  const [membresias, setMembresias] = useState(() => leerPagosStorage(claveStorage).membresias);
  const [clienteId, setClienteId] = useState('cli-ind-1');
  const [monto, setMonto] = useState('35000');
  const [metodo, setMetodo] = useState('sinpe');
  const [referencia, setReferencia] = useState('');
  const [vigencia, setVigencia] = useState('2027-01-04');
  const [mensajeOk, setMensajeOk] = useState(false);

  useEffect(() => {
    const guardado = leerPagosStorage(claveStorage);
    setMoneda(guardado.moneda);
    setMembresias(guardado.membresias);
  }, [claveStorage]);

  const pendienteBanner = membresias.find((m) => m.status === 'Pendiente') || null;

  function cambiarMoneda(nuevaMoneda) {
    setMoneda(nuevaMoneda);
    guardarPagosStorage(claveStorage, { moneda: nuevaMoneda, membresias });
    if (nuevaMoneda === 'USD' && monto === '35000') {
      setMonto('68');
    } else if (nuevaMoneda === 'CRC' && monto === '68') {
      setMonto('35000');
    }
  }

  function confirmarEnUnClic(item) {
    if (!item) return;
    setMembresias((prev) => {
      const next = prev.map((m) =>
        m.id === item.id ? { ...m, status: 'Al día', due: '28 Dic (+4 sem)' } : m,
      );
      guardarPagosStorage(claveStorage, { moneda, membresias: next });
      return next;
    });
    setMensajeOk(true);
    mostrarToast('✓ Pago SINPE confirmado manualmente.');
  }

  function manejarRegistroManual(evento) {
    evento.preventDefault();
    if (!monto) return;
    const montoNum = Number(monto);

    setMembresias((prev) => {
      const idx = prev.findIndex((m) => m.clientId === clienteId || m.name === clienteId);
      const next =
        idx >= 0
          ? prev.map((m, i) =>
              i === idx
                ? {
                    ...m,
                    status: 'Al día',
                    amountCrc: moneda === 'CRC' ? montoNum : m.amountCrc,
                    amountUsd: moneda === 'USD' ? montoNum : m.amountUsd,
                    due: `${vigencia} · ${metodo.toUpperCase()}`,
                  }
                : m,
            )
          : [
              {
                id: `pay-${Date.now()}`,
                clientId,
                name: clienteId,
                mode: `${metodo.toUpperCase()} manual${referencia ? ` #${referencia.trim()}` : ''}`,
                status: 'Al día',
                amountCrc: moneda === 'CRC' ? montoNum : Math.round(montoNum * 515),
                amountUsd: moneda === 'USD' ? montoNum : Math.round(montoNum / 515),
                due: vigencia,
              },
              ...prev,
            ];
      guardarPagosStorage(claveStorage, { moneda, membresias: next });
      return next;
    });
    setReferencia('');
    setMensajeOk(true);
    mostrarToast('✓ Pago manual registrado correctamente.');
  }

  return (
    <div className="view-fade space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="meta-label">Entrenador Individual · Control de membresías</p>
          <h1 className="h1-editorial text-ink mt-1">Pagos y Membresías</h1>
          <div className="mt-2">
            <SelloHanko tono="oliva">{tf('entrenador.pagos.badgeSinIa')}</SelloHanko>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SelectorMoneda valor={moneda} onChange={cambiarMoneda} mostrarTipoCambio />
          <button
            type="submit"
            form="form-pago-manual"
            className="sword-terracotta px-4 py-2.5 rounded text-xs font-semibold"
          >
            + Registrar pago manual / SINPE
          </button>
        </div>
      </div>

      <svg
        className="w-full h-2 text-ink"
        viewBox="0 0 1000 8"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 4 Q 180 1, 420 5 T 820 3 L 1000 4"
          stroke="currentColor"
          strokeWidth="1.3"
          fill="none"
          strokeOpacity="0.28"
        />
      </svg>

      {/* Banner de confirmación manual en 1 clic */}
      {pendienteBanner ? (
        <TarjetaWashi className="border-l-4 border-l-olive flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="stamp-olive">Confirmación manual rápida</span>
            <div className="text-sm text-ink mt-1">
              <strong>{pendienteBanner.name}</strong> · SINPE Móvil ·{' '}
              <strong className="font-mono">{formatearMonto(pendienteBanner, moneda)}</strong> ·{' '}
              <span>Nuevo vencimiento: +4 semanas</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => confirmarEnUnClic(pendienteBanner)}
            className="sword-olive px-4 py-2 rounded text-xs font-semibold shrink-0"
          >
            Confirmar en 1 clic
          </button>
        </TarjetaWashi>
      ) : null}

      {mensajeOk ? (
        <p role="status" className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-2.5 text-xs text-olive font-medium">
          {tf('entrenador.pagos.pagoOk')}
        </p>
      ) : null}

      {/* Grid de tarjetas de membresías */}
      <section aria-label="Estado de membresías" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {membresias.map((p) => {
          const alDia = p.status === 'Al día';
          return (
            <TarjetaWashi key={p.id} as="article" activa={!alDia} className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="font-editorial text-lg text-ink">{p.name}</span>
                <span className={alDia ? 'stamp-olive shrink-0' : 'stamp-terracotta shrink-0'}>
                  {alDia ? 'Al día' : 'Pendiente'}
                </span>
              </div>
              <div className="text-xs text-muted">{p.mode}</div>
              <div className="pt-2 border-t border-line flex items-center justify-between text-xs">
                <strong className="font-mono sem-tabular text-ink">
                  {formatearMonto(p, moneda)}
                </strong>
                <span className="text-muted">{p.due}</span>
              </div>
            </TarjetaWashi>
          );
        })}
      </section>

      {/* Formulario de registro manual detallado (100 % sin IA) */}
      <TarjetaWashi>
        <form
          id="form-pago-manual"
          onSubmit={manejarRegistroManual}
          className="grid gap-4 sm:grid-cols-5 items-end"
        >
          <div>
            <label htmlFor="pago-ind-cliente" className="block text-xs font-semibold text-ink">
              Cliente
            </label>
            <select
              id="pago-ind-cliente"
              value={String(clienteId ?? '')}
              onChange={(e) => setClienteId(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            >
              {membresias.map((m) => (
                <option key={m.clientId || m.id} value={m.clientId}>
                  {m.name}
                </option>
              ))}
            </select>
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
              className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm font-mono"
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
              placeholder="Comprobante #"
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
        </form>
      </TarjetaWashi>
    </div>
  );
}

import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const ESTADOS_MAQUINA = ['reportada', 'en_reparacion', 'reparada'];

export function TarjetaMaquinaBuzon({
  maquina,
  alConfirmarAveria,
  alCambiarEstado,
}) {
  const { te } = useEmpresaI18n();

  function etiquetaEstado(estado) {
    if (estado === 'en_reparacion') return te('buzon.estadoEnReparacion');
    if (estado === 'reparada') return te('buzon.estadoReparada');
    return te('buzon.estadoReportada');
  }

  function clasesBadgeEstado(estado) {
    if (estado === 'reparada') return 'border-olive/40 bg-olive/10 text-olive';
    if (estado === 'en_reparacion') return 'border-accent/40 bg-accent/10 text-accent';
    return 'border-amber/50 bg-amber/10 text-amber';
  }

  return (
    <article className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="sem-meta text-xs text-muted">{maquina.sedeNombre}</p>
          <h3 className="mt-1 text-lg text-ink">{maquina.nombre}</h3>
          <p className="mt-1 text-sm text-muted">{maquina.detalle}</p>
        </div>

        <span
          className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${clasesBadgeEstado(
            maquina.estado,
          )}`}
        >
          {etiquetaEstado(maquina.estado)}
        </span>
      </div>

      {maquina.estado === 'en_reparacion' ? (
        <p className="mt-3 rounded-md border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-accent">
          {te('buzon.avisoEnSala')}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={Boolean(maquina.yaConfirmada)}
            onClick={() => alConfirmarAveria?.(maquina.id)}
            className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            {maquina.yaConfirmada
              ? te('buzon.confirmacionRegistrada')
              : te('buzon.confirmarAveriaBtn')}
          </button>
          <span className="sem-tabular text-xs text-muted">
            {te('buzon.confirmacionesLabel', { count: maquina.confirmaciones })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={`estado-maquina-${maquina.id}`}
            className="text-xs text-muted"
          >
            {te('buzon.cambiarEstadoLabel')}
          </label>
          <select
            id={`estado-maquina-${maquina.id}`}
            value={maquina.estado}
            onChange={(evento) => alCambiarEstado?.(maquina.id, evento.target.value)}
            className="min-h-[44px] rounded-md border border-line bg-paper px-3 py-2 text-xs font-medium text-ink"
          >
            {ESTADOS_MAQUINA.map((estado) => (
              <option key={estado} value={estado}>
                {etiquetaEstado(estado)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </article>
  );
}

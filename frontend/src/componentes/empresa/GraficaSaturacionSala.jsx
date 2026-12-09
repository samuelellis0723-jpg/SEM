import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

/**
 * Gráfica editorial de saturación de sala por bloque horario.
 * Cruza Aforo en sala vs. Entrenadores en turno y Llamados en cola.
 * Guardrail ético: cero calificaciones o puntajes punitivos a entrenadores.
 */
export function GraficaSaturacionSala({ bloques = [], aforoMaximo = 60 }) {
  const { te } = useEmpresaI18n();

  if (!Array.isArray(bloques) || bloques.length === 0) {
    return (
      <section
        aria-label={te('resumen.graficaTitulo')}
        className="rounded-lg border border-line bg-surface p-6 text-center"
      >
        <p className="text-sm text-muted">{te('resumen.sinBloques')}</p>
        <p className="mt-3 rounded-md border border-line bg-paper px-4 py-3 text-xs text-muted">
          {te('resumen.guardrailEtico')}
        </p>
      </section>
    );
  }

  const maxAforo = Math.max(
    aforoMaximo,
    ...bloques.map((bloque) => Number(bloque.aforo || 0)),
    1,
  );

  return (
    <section
      aria-labelledby="grafica-saturacion-titulo"
      className="rounded-lg border border-line bg-surface p-6"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="grafica-saturacion-titulo" className="text-xl text-ink">
            {te('resumen.graficaTitulo')}
          </h2>
          <p className="mt-1 text-sm text-muted">{te('resumen.graficaSubtitulo')}</p>
        </div>

        <ul className="flex flex-wrap items-center gap-4 text-xs text-muted">
          <li className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-accent" aria-hidden="true" />
            <span>{te('resumen.leyendaAforo')}</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-olive" aria-hidden="true" />
            <span>{te('resumen.leyendaEntrenadores')}</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-amber" aria-hidden="true" />
            <span>{te('resumen.leyendaLlamados')}</span>
          </li>
        </ul>
      </div>

      <div className="space-y-3" role="list" aria-label={te('resumen.leyendaAforo')}>
        {bloques.map((bloque) => {
          const porcentajeAforo = Math.min(100, Math.round((bloque.aforo / maxAforo) * 100));
          const esAltaDemanda = bloque.llamadosEnCola >= 3 || porcentajeAforo >= 80;

          return (
            <div
              key={bloque.hora}
              role="listitem"
              className="grid grid-cols-1 items-center gap-2 border-b border-line/70 pb-3 last:border-b-0 sm:grid-cols-[72px_1fr_auto]"
            >
              <span className="sem-tabular text-xs font-semibold text-ink">
                {bloque.hora}
              </span>

              <div className="space-y-1">
                <div className="h-3 w-full overflow-hidden rounded-full bg-paper">
                  <div
                    className={`h-full rounded-full transition-all ${
                      esAltaDemanda ? 'bg-accent' : 'bg-olive'
                    }`}
                    style={{ width: `${porcentajeAforo}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted sem-tabular">
                  <span>
                    {te('resumen.leyendaAforo')}: <strong className="text-ink">{bloque.aforo}</strong>
                  </span>
                  <span>
                    {te('resumen.leyendaEntrenadores')}:{' '}
                    <strong className="text-olive">{bloque.entrenadoresEnTurno}</strong>
                  </span>
                  <span>
                    {te('resumen.leyendaLlamados')}:{' '}
                    <strong className="text-amber">{bloque.llamadosEnCola}</strong>
                  </span>
                </div>
              </div>

              <span className="sem-tabular text-xs font-medium text-muted">
                {porcentajeAforo}%
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-5 rounded-md border border-line bg-paper px-4 py-3 text-xs text-muted">
        {te('resumen.guardrailEtico')}
      </p>
    </section>
  );
}

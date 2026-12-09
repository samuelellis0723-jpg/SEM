import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';

const CIRCUNFERENCIA = 2 * Math.PI * 66;

/**
 * Gráfica Donut editorial Wabi-Sabi en SVG puro para Estado de Membresías.
 * Colores oficiales: Oliva (#45624A), Ámbar (#B47B2B), Terracota (#A52D23).
 */
export function GraficaMembresiasDonut({
  alDia = 0,
  enGracia = 0,
  vencidos = 0,
  idioma = 'es',
}) {
  const esEn = idioma === 'en';
  const total = Math.max(0, alDia + enGracia + vencidos);
  const pctAlDia = total > 0 ? Math.round((alDia / total) * 100) : 0;

  const segmentos = [
    {
      clave: 'al_dia',
      etiqueta: esEn ? 'Up to date' : 'Al día',
      valor: alDia,
      color: '#45624A',
      dotClase: 'bg-[#45624A]',
      textoClase: 'text-[#45624A]',
    },
    {
      clave: 'en_gracia',
      etiqueta: esEn ? 'Grace period' : 'En gracia',
      valor: enGracia,
      color: '#B47B2B',
      dotClase: 'bg-[#B47B2B]',
      textoClase: 'text-[#B47B2B]',
    },
    {
      clave: 'vencidos',
      etiqueta: esEn ? 'Overdue' : 'Vencidos',
      valor: vencidos,
      color: '#A52D23',
      dotClase: 'bg-[#A52D23]',
      textoClase: 'text-[#A52D23]',
    },
  ];

  let acumulado = 0;
  const arcos = segmentos.map((seg) => {
    const fraccion = total > 0 ? seg.valor / total : 0;
    const longitud = fraccion * CIRCUNFERENCIA;
    const offset = -acumulado;
    acumulado += longitud;
    return { ...seg, longitud, offset, porcentaje: total > 0 ? Math.round(fraccion * 100) : 0 };
  });

  const titulo = esEn ? 'Membership status' : 'Estado de membresías';
  const subtitulo = esEn
    ? 'Live administrative distribution from member directory.'
    : 'Distribución administrativa en vivo según vigencia.';

  return (
    <TarjetaWashi as="section" aria-labelledby="donut-membresias-titulo" className="flex flex-col justify-between gap-5">
      <div>
        <p className="sem-meta text-[11px] font-semibold text-accent">
          {esEn ? 'MEMBERSHIPS' : 'MEMBRESÍAS'}
        </p>
        <h2 id="donut-membresias-titulo" className="sem-serif mt-0.5 text-xl text-ink">
          {titulo}
        </h2>
        <p className="mt-1 text-xs text-muted">{subtitulo}</p>
      </div>

      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={`${titulo}: ${pctAlDia}% ${esEn ? 'up to date' : 'al día'} (${alDia}/${total})`}
          >
            <title>{titulo}</title>
            <circle
              cx="90"
              cy="90"
              r="66"
              fill="none"
              stroke="#DEDDD3"
              strokeWidth="20"
              strokeOpacity="0.45"
            />
            {total > 0
              ? arcos.map((arco) =>
                  arco.valor > 0 ? (
                    <circle
                      key={arco.clave}
                      cx="90"
                      cy="90"
                      r="66"
                      fill="none"
                      stroke={arco.color}
                      strokeWidth="20"
                      strokeDasharray={`${arco.longitud} ${CIRCUNFERENCIA}`}
                      strokeDashoffset={arco.offset}
                      strokeLinecap="butt"
                    />
                  ) : null,
                )
              : null}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="sem-tabular font-serif text-3xl font-semibold text-ink">
              {pctAlDia}%
            </span>
            <span className="text-[11px] font-medium text-muted">
              {esEn ? 'Up to date' : 'Al día'}
            </span>
            <span className="sem-tabular mt-0.5 text-[10px] text-muted">
              {total} {esEn ? 'members' : 'clientes'}
            </span>
          </div>
        </div>

        <ul className="w-full flex-1 space-y-2.5" aria-label={titulo}>
          {arcos.map((arco) => (
            <li
              key={arco.clave}
              className="flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-paper px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`h-3 w-3 shrink-0 rounded-full ${arco.dotClase}`}
                />
                <span className="text-xs font-medium text-ink">{arco.etiqueta}</span>
              </div>
              <div className="sem-tabular flex items-baseline gap-2 text-xs">
                <span className={`font-semibold ${arco.textoClase}`}>{arco.valor}</span>
                <span className="text-muted">({arco.porcentaje}%)</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </TarjetaWashi>
  );
}

import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';

const SERIE_DEFAULT = [
  { dia: 'Lun', diaEn: 'Mon', asistencias: 68 },
  { dia: 'Mar', diaEn: 'Tue', asistencias: 74 },
  { dia: 'Mié', diaEn: 'Wed', asistencias: 81 },
  { dia: 'Jue', diaEn: 'Thu', asistencias: 76 },
  { dia: 'Vie', diaEn: 'Fri', asistencias: 88 },
  { dia: 'Sáb', diaEn: 'Sat', asistencias: 62 },
  { dia: 'Dom', diaEn: 'Sun', asistencias: 41 },
];

/**
 * Mini-gráfica SVG editorial de Tendencia Semanal de Asistencias y Retención.
 */
export function GraficaTendenciaSemanal({
  serie = SERIE_DEFAULT,
  reactivadosMes = 18,
  idioma = 'es',
}) {
  const esEn = idioma === 'en';
  const puntos = Array.isArray(serie) && serie.length > 0 ? serie : SERIE_DEFAULT;
  const ancho = 360;
  const alto = 128;
  const padX = 22;
  const padY = 18;
  const utilW = ancho - padX * 2;
  const utilH = alto - padY * 2 - 14;

  const maxValor = Math.max(...puntos.map((p) => Number(p.asistencias || 0)), 10);
  const minValor = Math.min(...puntos.map((p) => Number(p.asistencias || 0)), 0);
  const rango = Math.max(maxValor - minValor, 1);

  const coords = puntos.map((p, idx) => {
    const x =
      puntos.length === 1
        ? ancho / 2
        : padX + (idx / (puntos.length - 1)) * utilW;
    const norm = (Number(p.asistencias || 0) - minValor) / rango;
    const y = padY + utilH - norm * utilH;
    return { ...p, x, y };
  });

  const lineaPath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const baseY = padY + utilH;
  const areaPath =
    coords.length > 0
      ? `${lineaPath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`
      : '';

  const totalSemana = puntos.reduce((acc, p) => acc + Number(p.asistencias || 0), 0);
  const titulo = esEn ? 'Weekly attendance & retention trend' : 'Tendencia semanal de asistencias';

  return (
    <TarjetaWashi as="section" aria-labelledby="tendencia-semanal-titulo" className="flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="sem-meta text-[11px] font-semibold text-olive">
            {esEn ? 'RETENTION & FLOW' : 'ASISTENCIA Y RETENCIÓN'}
          </p>
          <h2 id="tendencia-semanal-titulo" className="sem-serif mt-0.5 text-xl text-ink">
            {titulo}
          </h2>
        </div>
        <div className="text-right">
          <p className="sem-tabular font-serif text-2xl font-semibold text-ink">{totalSemana}</p>
          <p className="text-[11px] text-muted">
            {esEn ? 'check-ins this week' : 'ingresos en 7 días'}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-line/80 bg-paper p-3">
        <svg
          viewBox={`0 0 ${ancho} ${alto}`}
          className="h-32 w-full overflow-visible"
          role="img"
          aria-label={`${titulo}: ${totalSemana}`}
        >
          <title>{titulo}</title>
          <defs>
            <linearGradient id="sem-trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#45624A" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#45624A" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((f) => {
            const yGuia = padY + utilH * (1 - f);
            return (
              <line
                key={f}
                x1={padX}
                y1={yGuia}
                x2={ancho - padX}
                y2={yGuia}
                stroke="#DEDDD3"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          {areaPath ? <path d={areaPath} fill="url(#sem-trend-fill)" /> : null}
          {lineaPath ? (
            <path
              d={lineaPath}
              fill="none"
              stroke="#45624A"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {coords.map((c) => (
            <g key={c.dia}>
              <circle cx={c.x} cy={c.y} r="4" fill="#FAF9F5" stroke="#A52D23" strokeWidth="2" />
              <text
                x={c.x}
                y={alto - 4}
                textAnchor="middle"
                fill="#69685E"
                fontSize="10"
                fontWeight="600"
              >
                {esEn ? c.diaEn || c.dia : c.dia}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {esEn
            ? 'Reactivated after 14+ days away:'
            : 'Reactivados tras 14+ días sin ingreso:'}
        </span>
        <span className="sem-tabular font-semibold text-olive">
          +{reactivadosMes} {esEn ? 'this month' : 'este mes'}
        </span>
      </div>
    </TarjetaWashi>
  );
}

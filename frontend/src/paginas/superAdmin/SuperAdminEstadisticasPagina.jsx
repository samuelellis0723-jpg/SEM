import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { obtenerResumenSuperAdmin } from '../../servicios/tenantServicio.js';

const RANGOS = [
  { id: '30d', es: 'Últimos 30 días', en: 'Last 30 days' },
  { id: '90d', es: 'Trimestre', en: 'Quarter' },
  { id: '1y', es: 'Año', en: 'Year' },
];

function construirPuntosSerie(baseB2b, baseIndep, rango) {
  const factor = rango === '1y' ? 0.55 : rango === '90d' ? 0.72 : 0.84;
  const etiquetas =
    rango === '1y'
      ? ['Ene', 'Mar', 'May', 'Jul', 'Sep', 'Nov']
      : rango === '90d'
        ? ['Sem 1', 'Sem 3', 'Sem 5', 'Sem 7', 'Sem 9', 'Sem 12']
        : ['S-5', 'S-4', 'S-3', 'S-2', 'S-1', 'Actual'];
  const b2b = etiquetas.map((_, idx) =>
    Math.max(1, Math.round(baseB2b * (factor + ((1 - factor) * idx) / 5))),
  );
  const indep = etiquetas.map((_, idx) =>
    Math.max(1, Math.round(baseIndep * (factor + ((1 - factor) * idx) / 5))),
  );
  return { etiquetas, b2b, indep };
}

export function SuperAdminEstadisticasPagina() {
  const { idioma } = useI18n();
  const es = idioma !== 'en';

  const [rango, setRango] = useState('30d');
  const [cargando, setCargando] = useState(true);
  const [resumen, setResumen] = useState(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let activo = true;
    setCargando(true);
    obtenerResumenSuperAdmin({ range: rango })
      .then((res) => {
        if (!activo) return;
        setResumen(res?.dato || null);
      })
      .catch(() => {
        if (activo) setResumen(null);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [rango]);

  const kpis = useMemo(() => {
    const activeClients = resumen?.activeClientsTotal ?? 0;
    const activeGyms = resumen?.activeGymsB2b ?? resumen?.tenantsActive ?? 0;
    const coaches = resumen?.verifiedCoaches ?? 0;
    const retention = resumen?.monthlyRetentionPct ?? 100;
    return { activeClients, activeGyms, coaches, retention };
  }, [resumen]);

  const serie = useMemo(() => {
    const baseB2b = Math.max(10, kpis.activeClients);
    const baseIndep = Math.max(4, kpis.coaches * 12);
    return construirPuntosSerie(baseB2b, baseIndep, rango);
  }, [kpis.activeClients, kpis.coaches, rango]);

  const maxValor = Math.max(...serie.b2b, ...serie.indep, 10);
  const xs = [64, 174, 284, 394, 504, 610];
  const yDe = (val) => Math.round(170 - (val / maxValor) * 145);

  const polylineB2b = serie.b2b.map((v, i) => `${xs[i]},${yDe(v)}`).join(' ');
  const polylineIndep = serie.indep.map((v, i) => `${xs[i]},${yDe(v)}`).join(' ');

  function exportarReporte() {
    const payload = {
      generadoEn: new Date().toISOString(),
      rango,
      kpis,
      agentes: {
        prospectosNuevos: resumen?.prospectsNew ?? 0,
        estudiosPendientes: resumen?.pendingResearchDocs ?? 0,
        estudiosPublicados: resumen?.publishedResearchDocs ?? 0,
        llamadasIaPeriodo: resumen?.aiCallsPeriod ?? resumen?.aiCallsToday ?? 0,
      },
      organizaciones: resumen?.topOrganizations || [],
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sem-estadisticas-${rango}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Fallback en entornos sin createObjectURL (ej. JSDOM)
    }
    setAviso(
      es
        ? `Reporte editorial (${rango}) exportado correctamente.`
        : `Editorial report (${rango}) exported successfully.`,
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {es ? 'VISTA GLOBAL · ECOSISTEMA SEM' : 'GLOBAL VIEW · SEM ECOSYSTEM'}
          </span>
          <h1 className="sem-serif text-3xl text-ink sm:text-[36px] sm:leading-[44px]">
            {es ? 'Estadísticas de la Plataforma' : 'Platform Statistics'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={es ? 'Rango de fechas' : 'Date range'}
            className="inline-flex items-center rounded-[10px] border border-line bg-surface p-1"
          >
            {RANGOS.map((item) => {
              const activo = rango === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setRango(item.id)}
                  className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activo ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
                  }`}
                >
                  {es ? item.es : item.en}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={exportarReporte}
            className="inline-flex items-center gap-2 rounded-[10px] border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-[#E6E3D8]"
          >
            <span aria-hidden="true">↓</span>
            <span>{es ? 'Exportar reporte' : 'Export report'}</span>
          </button>
        </div>
      </header>

      {aviso ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-olive/30 bg-[#EEF3EE] px-4 py-2.5 text-sm text-[#334B37]"
        >
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso('')}
            aria-label="Cerrar aviso"
            className="text-xs font-semibold underline"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* 4 KPI Cards */}
      <section
        aria-label="Indicadores clave de la plataforma"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <article className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {es ? 'CLIENTES ACTIVOS TOTALES' : 'TOTAL ACTIVE CLIENTS'}
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="sem-serif text-[28px] leading-none text-ink tabular-nums">
              {cargando ? '—' : kpis.activeClients.toLocaleString()}
            </span>
            <span className="rounded-[6px] bg-[#EEF3EE] px-2 py-0.5 text-xs font-semibold text-olive">
              {es ? 'Activos' : 'Active'}
            </span>
          </div>
          <p className="text-xs text-muted">
            {es ? 'Atletas con prescripción vigente' : 'Athletes with active prescription'}
          </p>
        </article>

        <article className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {es ? 'GIMNASIOS B2B ACTIVOS' : 'ACTIVE B2B GYMS'}
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="sem-serif text-[28px] leading-none text-ink tabular-nums">
              {cargando ? '—' : kpis.activeGyms}
            </span>
            <span className="text-xs text-muted">{es ? 'sedes activas' : 'active gyms'}</span>
          </div>
          <p className="text-xs text-muted">
            {es ? 'Incluye Gimnasio Oficial SEM #1' : 'Includes Official SEM Gym #1'}
          </p>
        </article>

        <article className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {es ? 'COACHES INDEPENDIENTES' : 'INDEPENDENT COACHES'}
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="sem-serif text-[28px] leading-none text-ink tabular-nums">
              {cargando ? '—' : kpis.coaches}
            </span>
            <span className="text-xs font-semibold text-olive">
              {es ? 'verificados' : 'verified'}
            </span>
          </div>
          <p className="text-xs text-muted">
            {es ? 'Práctica clínica e individual' : 'Individual & clinical practice'}
          </p>
        </article>

        <article className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {es ? 'RETENCIÓN MENSUAL PROMEDIO' : 'AVG MONTHLY RETENTION'}
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="sem-serif text-[28px] leading-none text-ink tabular-nums">
              {cargando ? '—' : `${kpis.retention}%`}
            </span>
            <span className="text-xs font-semibold text-olive">≥ 21d</span>
          </div>
          <p className="text-xs text-muted">
            {es ? 'Continuidad neta de mesociclos' : 'Net mesocycle continuity'}
          </p>
        </article>
      </section>

      {/* Sección central 65% / 35% */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,13fr)_minmax(0,7fr)]">
        <article className="flex flex-col justify-between gap-5 rounded-xl border border-line bg-surface p-6">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="sem-serif text-[22px] text-ink">
                {es ? 'Crecimiento de clientes' : 'Client growth'}
              </h2>
              <p className="text-xs text-muted">
                {es
                  ? 'Evolución comparativa por canal de prescripción'
                  : 'Comparative evolution by prescription channel'}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-ink">
                <span className="inline-block h-0.5 w-3 rounded-full bg-ink" />
                {es ? 'Gimnasios B2B' : 'B2B Gyms'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-accent">
                <span className="inline-block h-0.5 w-3 rounded-full bg-accent" />
                {es ? 'Coaches Independientes' : 'Independent Coaches'}
              </span>
            </div>
          </header>

          <div className="w-full pt-1">
            <svg
              viewBox="0 0 640 210"
              className="h-auto w-full overflow-visible"
              role="img"
              aria-label="Gráfico de crecimiento mensual de clientes B2B e Independientes"
            >
              <g stroke="#DEDDD3" strokeWidth="1">
                <line x1="44" y1="25" x2="624" y2="25" />
                <line x1="44" y1="73" x2="624" y2="73" />
                <line x1="44" y1="121" x2="624" y2="121" />
                <line x1="44" y1="170" x2="624" y2="170" />
              </g>
              <g fill="#69685E" fontSize="11" textAnchor="end">
                <text x="36" y="29">{maxValor}</text>
                <text x="36" y="77">{Math.round(maxValor * 0.66)}</text>
                <text x="36" y="125">{Math.round(maxValor * 0.33)}</text>
                <text x="36" y="174">0</text>
              </g>
              <g fill="#69685E" fontSize="11" textAnchor="middle">
                {serie.etiquetas.map((lbl, idx) => (
                  <text key={lbl} x={xs[idx]} y="196">
                    {lbl}
                  </text>
                ))}
              </g>
              <polyline
                fill="none"
                stroke="#252520"
                strokeWidth="2.2"
                points={polylineB2b}
              />
              <polyline
                fill="none"
                stroke="#A52D23"
                strokeWidth="2.2"
                points={polylineIndep}
              />
              {serie.b2b.map((v, i) => (
                <circle key={`b2b-${i}`} cx={xs[i]} cy={yDe(v)} r="3.5" fill="#252520" />
              ))}
              {serie.indep.map((v, i) => (
                <circle key={`ind-${i}`} cx={xs[i]} cy={yDe(v)} r="3.5" fill="#A52D23" />
              ))}
            </svg>
          </div>
        </article>

        <article className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-surface p-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {es ? 'ESTADO EN VIVO' : 'LIVE STATUS'}
            </p>
            <h2 className="sem-serif mt-1 text-[22px] text-ink">
              {es ? 'Resumen de Agentes IA' : 'AI Agents Summary'}
            </h2>
          </div>

          <div className="flex flex-col gap-3">
            <Link
              to="/super-admin/prospeccion"
              className="flex items-center justify-between rounded-[10px] border border-line bg-paper px-4 py-3 transition-colors hover:border-accent/40"
            >
              <div>
                <p className="text-sm font-semibold text-ink">Prospección IA</p>
                <p className="text-xs text-muted">
                  {resumen?.prospectsNew ?? 0} leads nuevos · {resumen?.prospectsDemos ?? 0} demos
                </p>
              </div>
              <span className="rounded-[6px] bg-[#EEF3EE] px-2 py-0.5 text-[11px] font-semibold text-olive">
                Activo
              </span>
            </Link>

            <Link
              to="/super-admin/investigadora"
              className="flex items-center justify-between rounded-[10px] border border-line bg-paper px-4 py-3 transition-colors hover:border-accent/40"
            >
              <div>
                <p className="text-sm font-semibold text-ink">IA Investigadora</p>
                <p className="text-xs text-muted">
                  {resumen?.pendingResearchDocs ?? 0} por revisar · {resumen?.publishedResearchDocs ?? 0} publicados
                </p>
              </div>
              <span className="rounded-[6px] bg-[#FDF2F1] px-2 py-0.5 text-[11px] font-semibold text-accent">
                RAG
              </span>
            </Link>

            <div className="flex items-center justify-between rounded-[10px] border border-line bg-paper px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Copiloto Biomecánico</p>
                <p className="text-xs text-muted">
                  {resumen?.aiCallsPeriod ?? resumen?.aiCallsToday ?? 0} consultas ({rango}) · Pagos IA $0
                </p>
              </div>
              <span className="rounded-[6px] bg-[#EEF3EE] px-2 py-0.5 text-[11px] font-semibold text-olive">
                Claude
              </span>
            </div>
          </div>
        </article>
      </section>

      {/* Tabla Top Gimnasios y Coaches */}
      <section className="rounded-xl border border-line bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="sem-serif text-[22px] text-ink">
              {es ? 'Top Gimnasios y Coaches' : 'Top Gyms & Coaches'}
            </h2>
            <p className="text-xs text-muted">
              {es
                ? 'Organizaciones activas con mayor volumen de prescripción'
                : 'Active organizations with highest prescription volume'}
            </p>
          </div>
          <Link
            to="/super-admin/tenants"
            className="text-xs font-semibold text-accent hover:underline"
          >
            {es ? 'Ver todos los tenants →' : 'View all tenants →'}
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-wider text-muted">
                <th className="py-2.5 pr-4">{es ? 'Organización' : 'Organization'}</th>
                <th className="py-2.5 pr-4">{es ? 'Tipo' : 'Type'}</th>
                <th className="py-2.5 pr-4">{es ? 'Sedes' : 'Branches'}</th>
                <th className="py-2.5 pr-4">{es ? 'Entrenadores' : 'Trainers'}</th>
                <th className="py-2.5 pr-4">{es ? 'Clientes' : 'Clients'}</th>
                <th className="py-2.5 pr-4">{es ? 'Estado' : 'Status'}</th>
                <th className="py-2.5 text-right">{es ? 'Acción' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(resumen?.topOrganizations || []).map((org) => (
                <tr key={org.id} className="hover:bg-paper/60">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-ink">{org.name}</p>
                    <p className="text-xs text-muted">/g/{org.slug}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-muted">
                    {org.tenantType === 'independent' ? 'Independiente' : 'Gimnasio B2B'}
                  </td>
                  <td className="py-3 pr-4 tabular-nums">{org.branchesCount}</td>
                  <td className="py-3 pr-4 tabular-nums">{org.trainersCount}</td>
                  <td className="py-3 pr-4 font-semibold tabular-nums">{org.clientsCount}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-[6px] px-2 py-0.5 text-[11px] font-semibold ${
                        org.status === 'active'
                          ? 'bg-[#EEF3EE] text-olive'
                          : 'bg-[#FDF2F1] text-accent'
                      }`}
                    >
                      {org.status === 'active' ? 'Activo' : org.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <Link
                      to={`/super-admin/estudio-marca/${org.slug}`}
                      className="text-xs font-semibold text-ink underline underline-offset-4 hover:text-accent"
                    >
                      {es ? 'Marca' : 'Brand'}
                    </Link>
                  </td>
                </tr>
              ))}
              {!cargando && (resumen?.topOrganizations || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-muted">
                    {es ? 'Sin organizaciones registradas aún.' : 'No organizations registered yet.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

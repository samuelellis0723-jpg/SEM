import { useOutletContext } from 'react-router-dom';
import { GraficaSaturacionSala } from '../../componentes/empresa/GraficaSaturacionSala.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const BLOQUES_DEFAULT = [
  { hora: '06:00', aforo: 34, entrenadoresEnTurno: 3, llamadosEnCola: 1 },
  { hora: '09:00', aforo: 22, entrenadoresEnTurno: 2, llamadosEnCola: 0 },
  { hora: '17:00', aforo: 52, entrenadoresEnTurno: 3, llamadosEnCola: 4 },
  { hora: '19:00', aforo: 46, entrenadoresEnTurno: 3, llamadosEnCola: 2 },
];

export function EmpresaResumenPagina({
  estadoVista = 'success',
  bloques = BLOQUES_DEFAULT,
  metricas = {
    aforoActual: 42,
    entrenadoresTurno: 3,
    reactivadosMes: 18,
    maquinasReparacion: 2,
  },
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  useOutletContext?.();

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

  if (estadoVista === 'empty') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.vacioTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.vacioDescripcion')}</p>
      </section>
    );
  }

  const kpis = [
    {
      titulo: te('resumen.kpiAforo'),
      valor: metricas.aforoActual,
      meta: te('resumen.kpiAforoMeta'),
      tono: 'text-accent',
    },
    {
      titulo: te('resumen.kpiEntrenadores'),
      valor: metricas.entrenadoresTurno,
      meta: te('resumen.kpiEntrenadoresMeta'),
      tono: 'text-olive',
    },
    {
      titulo: te('resumen.kpiRetencion'),
      valor: `+${metricas.reactivadosMes}`,
      meta: te('resumen.kpiRetencionMeta'),
      tono: 'text-ink',
    },
    {
      titulo: te('resumen.kpiMaquinas'),
      valor: metricas.maquinasReparacion,
      meta: te('resumen.kpiMaquinasMeta'),
      tono: 'text-amber',
    },
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl text-ink">{te('resumen.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{te('resumen.subtitulo')}</p>
      </header>

      <section aria-label={te('resumen.titulo')} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <article key={kpi.titulo} className="rounded-lg border border-line bg-surface p-5">
            <p className="sem-meta text-xs text-muted">{kpi.titulo}</p>
            <p className={`sem-tabular mt-2 font-serif text-3xl ${kpi.tono}`}>{kpi.valor}</p>
            <p className="mt-1 text-xs text-muted">{kpi.meta}</p>
          </article>
        ))}
      </section>

      <GraficaSaturacionSala bloques={bloques} />

      <section
        aria-labelledby="retencion-pulso-titulo"
        className="rounded-lg border border-line bg-surface p-6"
      >
        <h2 id="retencion-pulso-titulo" className="text-xl text-ink">
          {te('resumen.retencionPanelTitulo')}
        </h2>
        <p className="mt-1 text-sm text-muted">{te('resumen.retencionPanelTexto')}</p>
        <p className="sem-tabular mt-3 text-sm font-semibold text-olive">
          +{metricas.reactivadosMes} · {te('resumen.kpiRetencionMeta')}
        </p>
      </section>
    </div>
  );
}

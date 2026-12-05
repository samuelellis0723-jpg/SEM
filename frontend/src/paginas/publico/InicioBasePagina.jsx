import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { entorno } from '../../config/entorno.js';
import { useI18n } from '../../contextos/I18nContexto.jsx';

export function InicioBasePagina() {
  const { idioma, t } = useI18n();

  const indicadores = [
    {
      id: 'sistema-visual',
      etiqueta: t('inicio.indicadores.sistemaVisual'),
      valor: t('inicio.indicadores.sistemaVisualValor'),
    },
    {
      id: 'idioma',
      etiqueta: t('inicio.indicadores.idioma'),
      valor: idioma.toUpperCase(),
    },
    {
      id: 'pwa',
      etiqueta: t('inicio.indicadores.pwa'),
      valor: t('inicio.indicadores.pwaValor'),
    },
    {
      id: 'api',
      etiqueta: t('inicio.indicadores.api'),
      valor: entorno.apiUrl,
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-surface"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      <header className="border-b border-line bg-surface/80">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-accent font-serif text-sm font-semibold tracking-widest text-accent"
            >
              SEM
            </span>
            <div>
              <p className="font-serif text-lg leading-tight tracking-wide text-ink">
                {t('marca.nombre')}
              </p>
              <p className="sem-meta text-[11px] text-muted">{t('marca.subtitulo')}</p>
            </div>
          </div>

          <SelectorIdioma />
        </div>
      </header>

      <main id="contenido-principal" className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-6 py-12">
        <p className="sem-meta mb-4 text-xs font-medium text-accent">
          {t('inicio.etiquetaSistema')}
        </p>

        <h1 className="font-serif text-4xl leading-tight text-ink sm:text-5xl">
          {t('marca.lema')}
        </h1>

        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
          {t('inicio.descripcion')}
        </p>

        <section
          aria-labelledby="titulo-estado-nucleo"
          className="mt-10 rounded-2xl border border-line bg-surface p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
            <h2 id="titulo-estado-nucleo" className="font-serif text-2xl text-ink">
              {t('inicio.estadoSaludableTitulo')}
            </h2>
            <span className="inline-flex items-center gap-2 rounded-full bg-olive px-4 py-1.5 text-xs font-semibold tracking-wider text-surface uppercase">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-surface" />
              {t('inicio.estadoSaludableBadge')}
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-muted">
            {t('inicio.estadoSaludableDetalle')}
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {indicadores.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-line bg-paper/70 px-4 py-3"
              >
                <dt className="sem-meta text-[11px] text-muted">{item.etiqueta}</dt>
                <dd className="sem-tabular mt-1 text-sm font-medium text-ink">
                  {item.valor}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t border-line bg-surface/60">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 py-4 text-xs text-muted">
          <span>{t('inicio.pie')}</span>
          <span className="sem-meta">Wabi-Sabi · Ma-ai</span>
        </div>
      </footer>
    </div>
  );
}

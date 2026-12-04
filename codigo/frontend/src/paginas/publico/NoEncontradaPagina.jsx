import { Link } from 'react-router-dom';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';

export function NoEncontradaPagina() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="border-b border-line bg-surface/80">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 py-4">
          <span className="font-serif text-lg tracking-wide text-ink">{t('marca.nombre')}</span>
          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center px-6 py-12">
        <p className="sem-meta text-xs font-medium text-accent">{t('error404.etiqueta')}</p>
        <h1 className="mt-3 font-serif text-4xl text-ink">{t('error404.titulo')}</h1>
        <p className="mt-4 text-base leading-relaxed text-muted">{t('error404.descripcion')}</p>
        <Link
          to="/"
          className="mt-8 inline-flex min-h-[44px] items-center rounded-full bg-accent px-6 py-2.5 text-sm font-medium text-surface transition-opacity hover:opacity-90"
        >
          {t('error404.volverInicio')}
        </Link>
      </main>
    </div>
  );
}

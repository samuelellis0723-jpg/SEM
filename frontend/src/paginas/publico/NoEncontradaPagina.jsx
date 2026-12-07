import { Link } from 'react-router-dom';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';

export function NoEncontradaPagina() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" aria-label={t('marca.nombre')} className="inline-flex items-center">
            <LogoSem className="h-7 w-auto object-contain" />
          </Link>
          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-12">
        <TarjetaWashi className="w-full space-y-5">
          <SelloHanko tono="acento">{t('error404.etiqueta')}</SelloHanko>
          <h1 className="sem-serif text-4xl text-ink">{t('error404.titulo')}</h1>
          <p className="text-base leading-relaxed text-muted">{t('error404.descripcion')}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-ink px-6 py-2.5 text-sm font-semibold text-paper transition hover:bg-ink/90"
            >
              {t('error404.volverInicio')}
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-paper px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-ink/40"
            >
              {t('landing.ctaLogin')}
            </Link>
          </div>
        </TarjetaWashi>
      </main>
    </div>
  );
}

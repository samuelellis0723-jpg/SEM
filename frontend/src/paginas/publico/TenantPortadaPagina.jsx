import { Link, Navigate, useParams } from 'react-router-dom';
import { BotonDescargarAppPwa } from '../../componentes/ui/BotonDescargarAppPwa.jsx';
import { InsigniaPoweredBySem } from '../../componentes/ui/InsigniaPoweredBySem.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';

export function TenantPortadaPagina() {
  const { slug } = useParams();
  const { idioma, t } = useI18n();
  const { tema } = useTemaTenant();

  const esPwaInstalada =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.matchMedia?.('(display-mode: minimal-ui)')?.matches ||
      window.navigator?.standalone === true);

  if (esPwaInstalada) {
    return <Navigate to="/login" replace />;
  }

  const nombreTenant = tema?.name || slug || 'SEM';
  const bienvenida =
    (tema?.welcomeCopy && (tema.welcomeCopy[idioma] || tema.welcomeCopy.es)) ||
    t('tenantPortada.bienvenidaDefecto');

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            {tema?.logoUrl ? (
              <img
                src={tema.logoUrl}
                alt={`Logo ${nombreTenant}`}
                className="h-10 w-10 rounded-xl border border-line bg-paper object-contain p-1"
              />
            ) : (
              <LogoSem variante="sintesis" className="h-8 w-8 object-contain" />
            )}
            <div>
              <p className="sem-serif text-lg text-ink">{nombreTenant}</p>
              <InsigniaPoweredBySem />
            </div>
          </div>

          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-14">
        <TarjetaWashi className="space-y-6">
          <SelloHanko tono="acento">{t('tenantPortada.etiqueta')}</SelloHanko>
          <h1 className="sem-serif text-4xl text-ink">{nombreTenant}</h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted">{bienvenida}</p>

          <div className="rounded-2xl border border-line bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="sem-serif text-xl text-ink">
                  {t('tenantPortada.pwaTitulo', { nombre: nombreTenant })}
                </h2>
                <p className="mt-1 text-sm text-muted">{t('tenantPortada.pwaDescripcion')}</p>
              </div>
              <BotonDescargarAppPwa
                etiqueta={idioma === 'en' ? 'Download app' : 'Descargar app'}
                etiquetaInstalada={idioma === 'en' ? 'App installed' : 'App instalada'}
                variante="oliva"
                tamano="sm"
                nombreApp={nombreTenant}
                autoAbrirConParametro
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/login"
              className="inline-flex min-h-[48px] items-center rounded-xl bg-ink px-6 text-sm font-semibold text-paper transition hover:bg-ink/90"
            >
              {t('tenantPortada.ctaIngresar')}
            </Link>
            <Link
              to="/recepcion/pin"
              className="inline-flex min-h-[48px] items-center rounded-xl border border-line bg-paper px-5 text-sm font-semibold text-ink transition hover:border-ink/40"
            >
              {idioma === 'en' ? 'Reception / Kiosk' : 'Recepción / Kiosco'}
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-[48px] items-center rounded-xl border border-line bg-paper px-5 text-sm font-semibold text-ink transition hover:border-ink/40"
            >
              {t('tenantPortada.ctaVolverSem')}
            </Link>
          </div>
        </TarjetaWashi>
      </main>

      <footer className="py-6 text-center">
        <InsigniaPoweredBySem />
      </footer>
    </div>
  );
}

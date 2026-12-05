import { NavLink, Outlet, useParams } from 'react-router-dom';
import { IndicadorOffline } from '../../componentes/cliente/IndicadorOffline.jsx';
import { InsigniaPoweredBySem } from '../../componentes/ui/InsigniaPoweredBySem.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

export function ClienteLayout({ children }) {
  const { slug } = useParams();
  const { t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const { tema } = useTemaTenant();

  const base = slug ? `/g/${slug}/cliente` : '/cliente';
  const tabs = [
    { ruta: `${base}/inicio`, clave: 'cliente.nav.inicio' },
    { ruta: `${base}/entreno`, clave: 'cliente.nav.entreno' },
    { ruta: `${base}/eventos`, clave: 'cliente.nav.eventos' },
    { ruta: `${base}/perfil`, clave: 'cliente.nav.perfil' },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-paper pb-20 text-ink">
      <a
        href="#cliente-contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-surface"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="sem-serif text-lg text-ink">{tema?.name || 'SEM'}</span>
            {!tema?.esOficialSem ? <InsigniaPoweredBySem /> : null}
          </div>
          <SelectorIdioma />
        </div>
        <IndicadorOffline />
      </header>

      <main id="cliente-contenido" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {children || <Outlet />}
      </main>

      <nav
        aria-label="Navegación Cliente PWA"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xs"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1 px-2 py-2">
          {tabs.map(({ ruta, clave }) => (
            <NavLink
              key={ruta}
              to={ruta}
              className={({ isActive }) =>
                `flex min-h-[48px] items-center justify-center rounded-xl px-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-accent text-surface'
                    : 'bg-transparent text-ink hover:bg-paper'
                }`
              }
            >
              {tf(clave)}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

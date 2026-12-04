import { NavLink, Outlet } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesion } from '../../contextos/SesionContexto.jsx';

const ENLACES_NAV = [
  { ruta: '/super-admin/bandeja', clave: 'superAdmin.nav.bandeja' },
  { ruta: '/super-admin/tenants', clave: 'superAdmin.nav.tenants' },
  { ruta: '/super-admin/estudio-marca/sem-flagship', clave: 'superAdmin.nav.marca' },
  { ruta: '/super-admin/animaciones', clave: 'superAdmin.nav.animaciones' },
];

export function SuperAdminLayout({ children }) {
  const { t } = useI18n();
  let sesion = null;
  try {
    sesion = useSesion();
  } catch {
    sesion = null;
  }

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <a
        href="#super-admin-contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-surface"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="space-y-1">
            <p className="sem-meta text-xs font-semibold text-ink">{t('superAdmin.sello')}</p>
            <SelloHanko tono="neutro">{t('superAdmin.badgeAislado')}</SelloHanko>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SelectorIdioma />
            {sesion?.estaAutenticado ? (
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={() => sesion.cerrarSesionCuenta()}
              >
                {t('superAdmin.cerrarSesion')}
              </Boton>
            ) : null}
          </div>
        </div>

        <nav
          aria-label="Navegación Super-Admin"
          className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-6 pb-3"
        >
          {ENLACES_NAV.map(({ ruta, clave }) => (
            <NavLink
              key={ruta}
              to={ruta}
              className={({ isActive }) =>
                `inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-4 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-accent bg-accent text-surface'
                    : 'border-line bg-paper text-ink hover:bg-surface'
                }`
              }
            >
              {t(clave)}
            </NavLink>
          ))}
        </nav>
      </header>

      <main id="super-admin-contenido" className="mx-auto max-w-7xl px-6 py-8">
        {children || <Outlet />}
      </main>
    </div>
  );
}

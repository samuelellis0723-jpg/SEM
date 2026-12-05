import { NavLink, Outlet, useParams } from 'react-router-dom';
import { IndicadorOffline } from '../../componentes/cliente/IndicadorOffline.jsx';
import { SelectorModoEstudioPiso } from '../../componentes/entrenador/SelectorModoEstudioPiso.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useModoEntrenador } from '../../hooks/useModoEntrenador.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

export function EntrenadorLayout({ children, modoInicial }) {
  const { slug } = useParams();
  const { t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const { modo, esModoPiso, cambiarModo } = useModoEntrenador(modoInicial);

  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  const enlacesEstudio = [
    { ruta: `${base}/hoy`, clave: 'entrenador.nav.hoy' },
    { ruta: `${base}/estudio-rutina/cli-1`, clave: 'entrenador.nav.estudio' },
    { ruta: `${base}/clientes`, clave: 'entrenador.nav.clientes' },
    { ruta: `${base}/bandeja-ia`, clave: 'entrenador.nav.bandejaIa' },
    { ruta: `${base}/agenda`, clave: 'entrenador.nav.agenda' },
    { ruta: `${base}/chat`, clave: 'entrenador.nav.chat' },
    { ruta: `${base}/pagos`, clave: 'entrenador.nav.pagos' },
  ];

  const tabsPiso = [
    { ruta: `${base}/hoy`, clave: 'entrenador.nav.hoy' },
    { ruta: `${base}/clientes`, clave: 'entrenador.nav.clientes' },
    { ruta: `${base}/bandeja-ia`, clave: 'entrenador.nav.bandejaIa' },
    { ruta: `${base}/agenda`, clave: 'entrenador.nav.agenda' },
    { ruta: `${base}/chat`, clave: 'entrenador.nav.chat' },
  ];

  return (
    <div
      data-testid="entrenador-layout"
      data-modo-entrenador={modo}
      className={`flex min-h-[100dvh] flex-col bg-paper text-ink ${esModoPiso ? 'pb-20' : ''}`}
    >
      <a
        href="#entrenador-contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-surface"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="sem-meta text-xs font-semibold text-ink">SEM · Entrenador</span>
            <SelectorModoEstudioPiso modo={modo} onCambiarModo={cambiarModo} />
          </div>
          <SelectorIdioma />
        </div>

        {!esModoPiso ? (
          <nav
            aria-label="Navegación Modo Estudio Entrenador"
            className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6"
          >
            {enlacesEstudio.map(({ ruta, clave }) => (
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
                {tf(clave)}
              </NavLink>
            ))}
          </nav>
        ) : null}

        <IndicadorOffline />
      </header>

      <main
        id="entrenador-contenido"
        className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 ${esModoPiso ? 'max-w-xl' : 'max-w-7xl'}`}
      >
        {children || <Outlet context={{ modo, esModoPiso, cambiarModo }} />}
      </main>

      {esModoPiso ? (
        <nav
          aria-label="Navegación Modo Piso 1 pulgar"
          className="fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xs"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="mx-auto grid max-w-xl grid-cols-5 gap-1 px-2 py-2">
            {tabsPiso.map(({ ruta, clave }) => (
              <NavLink
                key={ruta}
                to={ruta}
                className={({ isActive }) =>
                  `flex min-h-[48px] items-center justify-center rounded-xl px-1 text-center text-[11px] font-semibold transition-colors ${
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
      ) : null}
    </div>
  );
}

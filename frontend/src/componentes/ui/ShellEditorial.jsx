import { NavLink } from 'react-router-dom';
import { Boton } from './Boton.jsx';
import { LogoSem } from './LogoSem.jsx';

export function ShellEditorial({
  contenidoId = 'contenido-principal',
  saltarTexto = 'Saltar al contenido principal',
  eyebrow,
  tituloPortal,
  subtituloPortal,
  insigniaPortal,
  navLabel = 'Navegación principal',
  enlaces = [],
  controlesHeader = null,
  pieSidebar = null,
  bannerSuperior = null,
  usuarioResumen = null,
  etiquetaCerrarSesion = 'Cerrar sesión',
  onCerrarSesion = null,
  maxWidthClass = 'max-w-6xl',
  children,
}) {
  const enlacesMoviles = enlaces.slice(0, 5);

  return (
    <div className="flex min-h-[100dvh] bg-paper text-ink">
      <a
        href={`#${contenidoId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-paper"
      >
        {saltarTexto}
      </a>

      {/* Sidebar editorial izquierda en desktop */}
      <aside
        aria-label={`${navLabel} lateral`}
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-surface"
      >
        <div className="border-b border-line px-5 py-5">
          <LogoSem className="h-7 w-auto object-contain" />
          {eyebrow ? (
            <p className="sem-meta mt-3 text-[11px] font-semibold text-accent">{eyebrow}</p>
          ) : null}
          {tituloPortal ? (
            <p className="sem-serif mt-1 text-lg text-ink">{tituloPortal}</p>
          ) : null}
          {subtituloPortal ? (
            <p className="mt-0.5 text-xs text-muted">{subtituloPortal}</p>
          ) : null}
        </div>

        <nav aria-label={navLabel} className="flex-1 space-y-1 px-3 py-4">
          {enlaces.map((enlace) => (
            <NavLink
              key={enlace.to}
              to={enlace.to}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center gap-2.5 rounded-r-xl border-l-[3px] px-3.5 py-2.5 text-sm transition-colors ${
                  isActive
                    ? 'border-l-accent bg-paper font-semibold text-ink'
                    : 'border-l-transparent text-muted hover:bg-paper/60 hover:text-ink'
                }`
              }
            >
              <span>{enlace.label}</span>
            </NavLink>
          ))}
        </nav>

        {pieSidebar || usuarioResumen || onCerrarSesion ? (
          <div className="space-y-3 border-t border-line px-4 py-4">
            {pieSidebar}
            {usuarioResumen ? (
              <div className="rounded-xl border border-line bg-paper px-3 py-2.5">
                {usuarioResumen.nombre ? (
                  <p className="truncate text-xs font-semibold text-ink">{usuarioResumen.nombre}</p>
                ) : null}
                {usuarioResumen.detalle ? (
                  <p className="truncate text-[11px] text-muted">{usuarioResumen.detalle}</p>
                ) : null}
              </div>
            ) : null}
            {onCerrarSesion ? (
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={onCerrarSesion}
                className="w-full"
              >
                {etiquetaCerrarSesion}
              </Boton>
            ) : null}
          </div>
        ) : null}
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-line bg-surface/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 lg:hidden">
              <LogoSem variante="sintesis" className="h-7 w-7 object-contain" />
              <div className="min-w-0">
                {eyebrow ? (
                  <p className="sem-meta truncate text-[10px] font-semibold text-accent">
                    {eyebrow}
                  </p>
                ) : null}
                {tituloPortal ? (
                  <p className="sem-serif truncate text-base text-ink">{tituloPortal}</p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {insigniaPortal ? insigniaPortal : null}
            </div>

            {controlesHeader ? (
              <div className="flex flex-wrap items-center gap-2.5">{controlesHeader}</div>
            ) : null}
          </div>

          {bannerSuperior}
        </header>

        <main
          id={contenidoId}
          className={`mx-auto w-full flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10 ${maxWidthClass}`}
        >
          {children}
        </main>
      </div>

      {/* Barra inferior fija estilo Cliente en móvil */}
      {enlacesMoviles.length > 0 ? (
        <nav
          aria-label={`${navLabel} móvil`}
          className="fixed right-0 bottom-0 left-0 z-40 h-[74px] border-t border-line bg-surface/95 backdrop-blur-xs lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div
            className="mx-auto grid h-full max-w-2xl gap-1 px-2"
            style={{ gridTemplateColumns: `repeat(${enlacesMoviles.length}, minmax(0, 1fr))` }}
          >
            {enlacesMoviles.map((enlace) => (
              <NavLink
                key={`mob-${enlace.to}`}
                to={enlace.to}
                className={({ isActive }) =>
                  `relative flex min-h-[48px] flex-col items-center justify-center px-1 text-center text-[11px] transition-colors ${
                    isActive ? 'font-bold text-ink' : 'font-medium text-muted hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={`sem-nav-indicator absolute top-0 ${
                        isActive ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                      }`}
                    />
                    <span className={`truncate max-w-full ${isActive ? 'text-accent' : ''}`}>
                      {enlace.labelMovil || enlace.label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

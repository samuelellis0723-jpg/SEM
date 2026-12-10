import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useParams } from 'react-router-dom';
import {
  ClienteUiProveedor,
  useClienteUiOpcional,
} from '../../componentes/cliente/ClienteUiContexto.jsx';
import { IndicadorOffline } from '../../componentes/cliente/IndicadorOffline.jsx';
import { ModalClienteSem } from '../../componentes/cliente/ModalClienteSem.jsx';
import { QrEntradaRotativo } from '../../componentes/qr/QrEntradaRotativo.jsx';
import { InsigniaPoweredBySem } from '../../componentes/ui/InsigniaPoweredBySem.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';
import { precargarConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  listarEventosCliente,
  obtenerEntrenoHoyCliente,
  obtenerInicioCliente,
  obtenerProgresoCliente,
} from '../../servicios/rutinasServicio.js';

function IconoNav({ tipo }) {
  if (tipo === 'inicio') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
        <path d="M9.5 21v-6.5h5V21" />
      </svg>
    );
  }
  if (tipo === 'entreno') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
      </svg>
    );
  }
  if (tipo === 'eventos') {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
        <circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5" />
    </svg>
  );
}

function ClienteShellInterior({ children }) {
  const { slug } = useParams();
  const location = useLocation();
  const { idioma, cambiarIdioma, t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const { tema } = useTemaTenant();
  const clienteUi = useClienteUiOpcional();

  const base = slug ? `/g/${slug}/cliente` : '/cliente';
  const tabs = [
    { id: 'inicio', ruta: `${base}/inicio`, clave: 'cliente.nav.inicio' },
    { id: 'entreno', ruta: `${base}/entreno`, clave: 'cliente.nav.entreno' },
    { id: 'eventos', ruta: `${base}/eventos`, clave: 'cliente.nav.eventos' },
    { id: 'perfil', ruta: `${base}/perfil`, clave: 'cliente.nav.perfil' },
  ];

  const indiceActivo = Math.max(
    0,
    tabs.findIndex((tab) => location.pathname.includes(`/${tab.id}`)),
  );

  useEffect(() => {
    if (location.hash === '#qr-sala') {
      clienteUi?.abrirModalQr();
    }
  }, [location.hash, clienteUi]);

  useEffect(() => {
    if (import.meta.env?.MODE === 'test' || import.meta.env?.NODE_ENV === 'test') {
      return undefined;
    }

    const ejecutarPrefetch = () => {
      precargarConsultaApi('client-home', async () => {
        const resp = await obtenerInicioCliente();
        return resp?.dato || null;
      });
      precargarConsultaApi('client-workout-today', async () => {
        const resp = await obtenerEntrenoHoyCliente({});
        return resp?.dato || null;
      });
      precargarConsultaApi('client-events', async () => {
        const resp = await listarEventosCliente({});
        return extraerListaRespuesta(resp);
      });
      precargarConsultaApi('client-profile', async () => {
        const resp = await obtenerProgresoCliente();
        return resp?.dato && Object.keys(resp.dato).length > 0 ? resp.dato : null;
      });
    };

    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(ejecutarPrefetch, { timeout: 400 });
      return () => window.cancelIdleCallback?.(idleId);
    }

    const timer = setTimeout(ejecutarPrefetch, 120);
    return () => clearTimeout(timer);
  }, []);

  const etiquetaEnSala = idioma === 'en' ? 'On floor' : 'En sala';
  const etiquetaQrSala = idioma === 'en' ? 'Floor QR' : 'QR Sala';

  return (
    <div className="flex min-h-[100dvh] w-full justify-center bg-paper text-ink sm:py-4 md:py-6 lg:py-0">
      <div
        className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-paper sm:h-[min(860px,calc(100dvh-3rem))] sm:min-h-0 sm:max-w-[430px] sm:rounded-[36px] sm:border sm:border-line sm:shadow-[0_24px_60px_rgba(37,37,32,0.14)] lg:h-[100dvh] lg:max-w-none lg:rounded-none lg:border-0 lg:shadow-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(37, 37, 32, 0.03) 1px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
      >
        <a
          href="#cliente-contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-paper"
        >
          {t('accesibilidad.saltarContenido')}
        </a>

        {/* Header en una sola fila (fiel a interfaces/cliente/index.html) */}
        <header className="shrink-0 border-b border-line bg-paper/95 backdrop-blur-xs">
          <div className="flex flex-nowrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex min-w-0 items-center gap-2">
              {tema?.esOficialSem !== false ? (
                <LogoSem className="h-5 w-auto shrink-0 object-contain" />
              ) : (
                <>
                  <span className="sem-serif truncate text-base text-ink">
                    {tema?.name || 'SEM'}
                  </span>
                  <span className="hidden sm:inline-flex">
                    <InsigniaPoweredBySem />
                  </span>
                </>
              )}
            </div>

            <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-olive/15 px-2 py-1 text-[11px] font-semibold text-olive">
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-olive" />
                <span>{etiquetaEnSala}</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  const siguiente = idioma === 'es' ? 'en' : 'es';
                  cambiarIdioma(siguiente);
                  clienteUi?.mostrarToast(
                    siguiente === 'en' ? 'Language switched to English' : 'Idioma cambiado a Español',
                  );
                }}
                aria-label={t('accesibilidad.selectorIdioma')}
                className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-ink transition hover:border-ink/40"
              >
                <span className={idioma === 'es' ? 'font-extrabold text-accent' : 'font-medium text-muted'}>
                  ES
                </span>
                <span aria-hidden="true" className="text-muted">
                  /
                </span>
                <span className={idioma === 'en' ? 'font-extrabold text-accent' : 'font-medium text-muted'}>
                  EN
                </span>
              </button>

              <button
                type="button"
                onClick={() => clienteUi?.abrirModalQr()}
                aria-label={
                  idioma === 'en'
                    ? 'Show Entry and Floor Attendance QR'
                    : 'Mostrar mi QR de Entrada y Asistencia en sala'
                }
                className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold whitespace-nowrap text-ink transition hover:border-ink/40"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <path d="M14 14h3v3h-3zM20 14v3h-3M14 20h6" />
                </svg>
                <span>{etiquetaQrSala}</span>
              </button>
            </div>
          </div>

          <IndicadorOffline />

          {/* Banner oscuro en vivo cuando hay llamado activo al entrenador */}
          {clienteUi?.llamadoActivo ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="banner-llamado-vivo"
              className="flex items-center justify-between gap-2 border-t border-ink bg-ink px-4 py-2 text-xs text-paper"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    clienteUi.llamadoActivo.status === 'claimed' ? 'bg-olive' : 'bg-accent'
                  }`}
                />
                <div className="min-w-0 truncate">
                  <strong className="block truncate font-semibold">
                    {clienteUi.llamadoActivo.status === 'claimed'
                      ? idioma === 'en'
                        ? 'Your trainer is on the way'
                        : 'Tu entrenador va en camino'
                      : idioma === 'en'
                        ? `In support queue (#${clienteUi.llamadoActivo.position ?? 1})`
                        : `En cola de atención (#${clienteUi.llamadoActivo.position ?? 1})`}
                  </strong>
                  {clienteUi.llamadoActivo.contextLabel ? (
                    <span className="block truncate opacity-80">
                      {clienteUi.llamadoActivo.contextLabel}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  clienteUi.completarLlamado(
                    idioma === 'en' ? 'Floor assistance completed' : 'Asistencia completada',
                  )
                }
                className="min-h-[36px] shrink-0 cursor-pointer rounded bg-paper px-3 py-1 text-xs font-semibold text-ink transition hover:bg-surface"
              >
                {idioma === 'en' ? 'Done' : 'Listo'}
              </button>
            </div>
          ) : null}
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
            <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-muted">
              {idioma === 'en' ? 'Client space' : 'Espacio del cliente'}
            </p>
            <nav
              aria-label={idioma === 'en' ? 'Main navigation' : 'Navegación principal'}
              className="flex flex-col gap-1"
            >
              {tabs.map(({ id, ruta, clave }) => (
                <NavLink
                  key={ruta}
                  to={ruta}
                  aria-current={location.pathname.includes(`/${id}`) ? 'page' : undefined}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors ${
                      isActive ? 'bg-ink font-semibold text-paper' : 'text-ink hover:bg-paper'
                    }`
                  }
                >
                  <IconoNav tipo={id} />
                  <span>{tf(clave)}</span>
                </NavLink>
              ))}
            </nav>
          </aside>

          {/* Área de contenido desplazable */}
          <main
            id="cliente-contenido"
            className="min-w-0 flex-1 overflow-y-auto px-4 py-4 pb-24 lg:px-8 lg:py-8 lg:pb-8"
          >
            {children || <Outlet />}
          </main>
        </div>

        {/* Toast flotante sobre el bottom nav */}
        {clienteUi?.toastMensaje ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-[86px] left-1/2 z-40 w-max max-w-[calc(100vw-28px)] -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-center text-xs font-semibold text-paper shadow-lg"
          >
            {clienteUi.toastMensaje}
          </div>
        ) : null}

        {/* Barra de navegación inferior fija (h-[74px]) con indicador deslizante Terracota */}
        <nav
          aria-label="Navegación Cliente PWA"
          className="sticky bottom-0 z-20 grid h-[74px] shrink-0 grid-cols-4 border-t border-line bg-surface px-2 pt-2.5 pb-2.5 lg:hidden"
          style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] left-2 flex h-[3px] justify-center transition-transform duration-300"
            style={{
              width: 'calc((100% - 16px) / 4)',
              transform: `translateX(${indiceActivo * 100}%)`,
              transitionTimingFunction: 'var(--spring-ease)',
            }}
          >
            <span className="h-[3px] w-[28px] rounded-full bg-accent" />
          </div>

          {tabs.map(({ id, ruta, clave }) => (
            <NavLink
              key={ruta}
              to={ruta}
              onClick={(evento) => {
                if (evento.detail > 0) {
                  evento.currentTarget.blur();
                }
              }}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 rounded-[10px] px-0.5 py-1 transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                  isActive ? 'text-ink' : 'text-muted hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-7 items-center justify-center transition-transform duration-300 ${
                      isActive ? '-translate-y-0.5 scale-110 text-accent' : ''
                    }`}
                  >
                    <IconoNav tipo={id} />
                  </span>
                  <span
                    className={`text-[12px] leading-none ${
                      isActive ? 'font-bold text-ink' : 'font-medium'
                    }`}
                  >
                    {tf(clave)}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Modal sem-dialog para QR Sala rotativo 60 s */}
        <ModalClienteSem
          abierto={Boolean(clienteUi?.qrAbierto)}
          onCerrar={() => clienteUi?.cerrarModalQr()}
          eyebrow={idioma === 'en' ? 'Entry / Attendance QR' : 'QR de Entrada / Asistencia'}
          titulo={etiquetaQrSala}
        >
          <QrEntradaRotativo prefijo="SEM-IN" intervaloSegundos={60} />
        </ModalClienteSem>
      </div>
    </div>
  );
}

export function ClienteLayout({ children }) {
  return (
    <ClienteUiProveedor>
      <ClienteShellInterior>{children}</ClienteShellInterior>
    </ClienteUiProveedor>
  );
}

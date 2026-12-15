import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { precargarConsultaApi } from '../../hooks/useConsultaApi.js';
import { buscarEjerciciosCatalogo, listarClientesEntrenador } from '../../servicios/rutinasServicio.js';
import { IndicadorOffline } from '../../componentes/cliente/IndicadorOffline.jsx';
import {
  EntrenadorWebProveedor,
  useEntrenadorWebOpcional,
} from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useModoEntrenador } from '../../hooks/useModoEntrenador.js';
import '../../estilos/entrenador-web.css';

function SemWordmarkSvg({ className = 'w-[88px] sm:w-[96px] h-auto' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 180 34"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M46 6.5H19.5C11.5 6.5 7 9.6 7 13.5C7 17.4 11.5 19.5 19.5 19.5H36.5C44.5 19.5 49 21.8 49 25.5C49 29.4 44.5 31.5 36.5 31.5H9.5"
        stroke="#252520"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="70" y1="6.5" x2="106" y2="6.5" stroke="#A52D23" strokeWidth="5.4" strokeLinecap="round" />
      <line x1="70" y1="19" x2="106" y2="19" stroke="#A52D23" strokeWidth="5.4" strokeLinecap="round" />
      <line x1="70" y1="31.5" x2="106" y2="31.5" stroke="#A52D23" strokeWidth="5.4" strokeLinecap="round" />
      <path
        d="M126 31.5V7.5L150 25L174 7.5V31.5"
        stroke="#252520"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MenuAjustesEntrenador({ modo, onCambiarModo, esEn }) {
  function seleccionarModo(evento, nuevoModo) {
    onCambiarModo(nuevoModo);
    const details = evento.currentTarget.closest('details');
    if (details) details.open = false;
  }

  return (
    <details className="relative shrink-0">
      <summary
        aria-label={esEn ? 'Trainer settings' : 'Ajustes del entrenador'}
        title={esEn ? 'Settings' : 'Ajustes'}
        className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-[#DEDDD3] bg-[#FAF9F5] text-[#252520] transition-colors hover:border-[#252520] [&::-webkit-details-marker]:hidden"
      >
        <svg
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-[#DEDDD3] bg-[#FAF9F5] p-2 shadow-xl">
        <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[#6B6B62]">
          {esEn ? 'Display' : 'Vista'}
        </p>
        <button
          type="button"
          aria-label={
            esEn
              ? 'Modo Estudio Desktop · View web interface'
              : 'Modo Estudio Desktop · Ver interfaz web'
          }
          aria-pressed={modo === 'estudio'}
          onClick={(evento) => seleccionarModo(evento, 'estudio')}
          className={`flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg px-3 text-left text-sm ${
            modo === 'estudio'
              ? 'bg-[#252520] font-semibold text-[#FAF9F5]'
              : 'text-[#252520] hover:bg-[#F5F3ED]'
          }`}
        >
          <span>{esEn ? 'View web interface' : 'Ver interfaz web'}</span>
          {modo === 'estudio' ? <span aria-hidden="true">✓</span> : null}
        </button>
        <button
          type="button"
          aria-label={
            esEn
              ? 'Modo Piso PWA · View mobile interface'
              : 'Modo Piso PWA · Ver interfaz móvil'
          }
          aria-pressed={modo === 'piso'}
          onClick={(evento) => seleccionarModo(evento, 'piso')}
          className={`flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg px-3 text-left text-sm ${
            modo === 'piso'
              ? 'bg-[#252520] font-semibold text-[#FAF9F5]'
              : 'text-[#252520] hover:bg-[#F5F3ED]'
          }`}
        >
          <span>{esEn ? 'View mobile interface' : 'Ver interfaz móvil'}</span>
          {modo === 'piso' ? <span aria-hidden="true">✓</span> : null}
        </button>
      </div>
    </details>
  );
}

function EntrenadorLayoutContenido({ children, modo, esModoPiso, cambiarModo }) {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, idioma, cambiarIdioma } = useI18n();
  const sesion = useSesionOpcional();
  const {
    workspaceTipo,
    estadoTurno,
    setEstadoTurno,
    abrirModalAgregarUsuario,
    abrirModalCambiarEntorno,
    abrirModalQrAsistencia,
    conteos,
  } = useEntrenadorWebOpcional();

  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  const esPersonal = workspaceTipo === 'personal';
  const esEn = idioma === 'en';
  const rutaActual = location.pathname;
  const enPagosDirecto = rutaActual.includes('/pagos');

  const tabsEstudio = [
    {
      id: 'hoy',
      to: `${base}/hoy`,
      label: esEn ? 'Today' : 'Hoy',
      activo: rutaActual.endsWith('/hoy') || rutaActual === base,
      badge: conteos.queue,
      badgeClass: 'bg-[#A52D23] text-[#FAF9F5]',
    },
    {
      id: 'prescription',
      to: `${base}/estudio-rutina/activo`,
      label: esEn ? 'Prescription' : 'Prescripción',
      activo: rutaActual.includes('/estudio-rutina'),
    },
    {
      id: 'clients',
      to: `${base}/clientes`,
      label: esEn ? 'Clients' : 'Clientes',
      activo: rutaActual.includes('/clientes'),
    },
    {
      id: 'inbox',
      to: `${base}/bandeja-ia`,
      label: esEn ? 'AI Inbox' : 'Bandeja IA',
      activo: rutaActual.includes('/bandeja-ia'),
      badge: conteos.inbox,
      badgeClass: 'bg-[#252520] text-[#FAF9F5]',
    },
    {
      id: 'schedule',
      to: `${base}/agenda`,
      label: esEn ? 'Schedule' : 'Agenda',
      activo: rutaActual.includes('/agenda'),
    },
    {
      id: 'events',
      to: `${base}/eventos`,
      label: esEn ? 'Events' : 'Eventos',
      activo: rutaActual.includes('/eventos'),
    },
    {
      id: 'chat',
      to: `${base}/chat`,
      label: 'Chat',
      activo: rutaActual.includes('/chat'),
      badge: conteos.chat,
      badgeClass: 'bg-[#45624A] text-[#FAF9F5]',
    },
    ...(esPersonal || enPagosDirecto
      ? [
          {
            id: 'payments',
            to: `${base}/pagos`,
            label: esEn ? 'Payments' : 'Pagos',
            activo: rutaActual.includes('/pagos'),
          },
        ]
      : []),
  ];

  const tabsPiso = [
    {
      id: 'home',
      ruta: `${base}/hoy`,
      label: 'Home',
      activo: rutaActual.endsWith('/hoy') || rutaActual === base,
      badge: conteos.queue,
      badgeClass: 'bg-[#A52D23] text-[#FAF9F5]',
      icono: (
        <svg
          className="w-5 h-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
        </svg>
      ),
    },
    {
      id: 'inbox',
      ruta: `${base}/bandeja-ia`,
      label: esEn ? 'AI Inbox' : 'Bandeja IA',
      activo: rutaActual.includes('/bandeja-ia'),
      badge: conteos.inbox,
      badgeClass: 'bg-[#252520] text-[#FAF9F5]',
      icono: (
        <svg
          className="w-5 h-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M4 6h16v12H4z" />
          <path d="M4 13h4l2 2h4l2-2h4" />
        </svg>
      ),
    },
    {
      id: 'clients',
      ruta: `${base}/clientes`,
      label: esEn ? 'Clients' : 'Clientes',
      activo: rutaActual.includes('/clientes') || rutaActual.includes('/estudio-rutina'),
      icono: (
        <svg
          className="w-5 h-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
    {
      id: 'agenda',
      ruta: `${base}/agenda`,
      label: esEn ? 'Schedule' : 'Agenda',
      activo: rutaActual.includes('/agenda'),
      icono: (
        <svg
          className="w-5 h-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      ),
    },
    {
      id: 'chat',
      ruta: `${base}/chat`,
      label: 'Chat',
      activo: rutaActual.includes('/chat'),
      icono: (
        <svg
          className="w-5 h-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
  ];

  function ciclarTurno() {
    const orden = ['on_shift', 'evaluating', 'off_shift'];
    const idx = orden.indexOf(estadoTurno);
    setEstadoTurno(orden[(idx + 1) % orden.length]);
  }

  const pillTurno =
    estadoTurno === 'evaluating'
      ? {
          label: '◐ Eval.',
          cls: 'bg-[#252520] text-[#FAF9F5] border-[#252520]',
        }
      : estadoTurno === 'off_shift'
        ? {
            label: esEn ? '○ Off' : '○ Fuera',
            cls: 'bg-[#FAF9F5] text-[#6B6B62] border-[#DEDDD3]',
          }
        : {
            label: esEn ? '● On Shift' : '● Turno',
            cls: 'bg-[#FAF9F5] text-[#45624A] border-[#DEDDD3]',
          };

  const nombreCortoEntorno =
    sesion?.entornoActivo?.tenantName ||
    sesion?.entornoActivo?.name ||
    (esPersonal ? (esEn ? 'Personal' : 'Individual') : esEn ? 'Central HQ' : 'Sede Central');

  const nombreEntorno =
    sesion?.entornoActivo?.tenantName ||
    sesion?.entornoActivo?.name ||
    (esPersonal
      ? esEn
        ? 'Independent Coach'
        : 'Entrenador Individual'
      : esEn
        ? 'SEM · Central HQ'
        : 'SEM · Sede Central');

  async function manejarCerrarSesion() {
    if (sesion?.cerrarSesionCuenta) {
      await sesion.cerrarSesionCuenta().catch(() => {});
    }
    navigate('/login', { replace: true });
  }

  const contenido = children || <Outlet context={{ modo, esModoPiso, cambiarModo }} />;

  // Precarga en segundo plano de chunks y catálogos del sidebar para navegación instantánea
  useEffect(() => {
    if (import.meta.env?.MODE === 'test' || import.meta.env?.NODE_ENV === 'test') {
      return undefined;
    }
    // Precarga diferida: se ejecuta cuando el navegador está inactivo (o tras un respaldo
    // de 2.5 s) para no competir con los datos críticos de la vista actual por el pool de
    // conexiones del backend ni por el ancho de banda.
    const precargar = () => {
      import('./EntrenadorHoyPagina.jsx').catch(() => {});
      import('./EntrenadorEstudioRutinaPagina.jsx').catch(() => {});
      import('./EntrenadorClientesPagina.jsx').catch(() => {});
      import('./EntrenadorBandejaIaPagina.jsx').catch(() => {});
      import('./EntrenadorAgendaPagina.jsx').catch(() => {});
      import('./EntrenadorChatPagina.jsx').catch(() => {});
      precargarConsultaApi('trainer:exercises:all', () => buscarEjerciciosCatalogo({})).catch(() => {});
      precargarConsultaApi('trainer:clients', () => listarClientesEntrenador({})).catch(() => {});
    };
    let idleId = null;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(precargar, { timeout: 4000 });
      } else {
        precargar();
      }
    }, 2500);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
    };
  }, []);

  if (!esModoPiso) {
    return (
      <div
        data-testid="entrenador-layout"
        data-modo-entrenador={modo}
        className="sem-entrenador-estudio flex min-h-[100dvh] flex-col bg-[#F5F3ED] text-[#252520]"
      >
        <a
          href="#entrenador-contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-[#252520] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#FAF9F5]"
        >
          {t('accesibilidad.saltarContenido')}
        </a>

        {/* Barra de navegación superior sticky exacta de entrenador-web/index.html */}
        <header className="sticky top-0 z-30 bg-[#FAF9F5]/95 backdrop-blur-sm border-b border-[#DEDDD3]">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 pt-2.5 pb-0 xl:py-0 xl:h-16 flex flex-wrap xl:flex-nowrap items-center justify-between xl:justify-start gap-x-2.5 gap-y-2">
            {/* 1. Brand: Wordmark SEM */}
            <Link
              to={`${base}/estudio-rutina/activo`}
              aria-label="SEM Inicio"
              className="order-1 flex items-center shrink-0 py-1 focus:outline-none"
            >
              <SemWordmarkSvg className="w-[84px] sm:w-[94px] h-auto" />
            </Link>

            {/* 2. Selector de entorno (Sede Central / Entrenador Individual) */}
            <div className="order-3 sm:order-2 w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2.5 min-w-0 pt-2 sm:pt-0 border-t border-[#DEDDD3]/70 sm:border-t-0">
              <span className="h-5 w-px bg-[#DEDDD3] hidden sm:inline-block shrink-0" />
              <button
                type="button"
                onClick={abrirModalCambiarEntorno}
                title={nombreEntorno}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#DEDDD3] bg-[#F5F3ED] hover:border-[#252520] transition-colors text-xs font-medium text-[#252520] max-w-full sm:max-w-[280px] xl:max-w-[320px] 2xl:max-w-[360px] min-w-0 cursor-pointer"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    esPersonal ? 'bg-[#A52D23]' : 'bg-[#45624A]'
                  }`}
                />
                <span className="truncate">{nombreEntorno}</span>
                <svg
                  className="w-3.5 h-3.5 text-[#6B6B62] shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
            </div>

            {/* 3. Derecha: + Agregar usuario, Turno, Estudio/Piso, ES/EN y Cerrar sesión */}
            <div className="order-2 sm:order-3 ml-auto flex items-center gap-1.5 shrink-0 pb-2 sm:pb-0">
              {esPersonal ? (
                <button
                  type="button"
                  onClick={abrirModalAgregarUsuario}
                  className="sword-terracotta bg-[#A52D23] text-[#FAF9F5] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {esEn ? '+ Add User' : '+ Agregar usuario'}
                </button>
              ) : null}

              <div>
                <label className="sr-only" htmlFor="entrenador-turno-select">
                  Estado de turno
                </label>
                <select
                  id="entrenador-turno-select"
                  value={estadoTurno}
                  onChange={(e) => setEstadoTurno(e.target.value)}
                  aria-label="Estado de turno"
                  className="px-2 py-1.5 rounded-lg border border-[#DEDDD3] bg-[#F5F3ED] text-xs font-medium text-[#252520] cursor-pointer focus:outline-none focus:border-[#252520] max-w-[120px] shrink-0"
                >
                  <option value="on_shift">{esEn ? '● Available' : '● Disponible'}</option>
                  <option value="evaluating">{esEn ? '◐ Evaluating' : '◐ Evaluando'}</option>
                  <option value="off_shift">{esEn ? '○ Off Shift' : '○ Fuera de turno'}</option>
                </select>
              </div>

              <div
                role="group"
                aria-label={t('accesibilidad.selectorIdioma')}
                className="inline-flex items-center rounded-lg border border-[#DEDDD3] bg-[#FAF9F5] px-1.5 py-0.5 text-[11px] shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={!esEn}
                  onClick={() => cambiarIdioma('es')}
                  className={`inline-flex items-center justify-center min-h-[26px] min-w-[24px] px-1 rounded cursor-pointer transition-colors ${
                    !esEn
                      ? 'text-[#A52D23] font-bold'
                      : 'text-[#6B6B62] font-medium hover:text-[#252520]'
                  }`}
                >
                  ES
                  <span className="sr-only"> ({t('accesibilidad.idiomaEspanol')})</span>
                </button>
                <span className="text-[#6B6B62] select-none" aria-hidden="true">
                  /
                </span>
                <button
                  type="button"
                  aria-pressed={esEn}
                  onClick={() => cambiarIdioma('en')}
                  className={`inline-flex items-center justify-center min-h-[26px] min-w-[24px] px-1 rounded cursor-pointer transition-colors ${
                    esEn
                      ? 'text-[#A52D23] font-bold'
                      : 'text-[#6B6B62] font-medium hover:text-[#252520]'
                  }`}
                >
                  EN
                  <span className="sr-only"> ({t('accesibilidad.idiomaIngles')})</span>
                </button>
              </div>

              {sesion?.estaAutenticado ? (
                <button
                  type="button"
                  onClick={manejarCerrarSesion}
                  aria-label={t('comun.cerrarSesion')}
                  title={t('comun.cerrarSesion')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DEDDD3] bg-[#FAF9F5] px-2 py-1.5 text-xs font-medium text-[#6B6B62] transition-colors hover:border-[#252520] hover:text-[#252520] cursor-pointer shrink-0 min-h-[32px]"
                >
                  <svg
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  <span className="hidden 2xl:inline">{t('comun.cerrarSesion')}</span>
                </button>
              ) : null}

              <MenuAjustesEntrenador modo={modo} onCambiarModo={cambiarModo} esEn={esEn} />
            </div>
          </div>

          {/* Banner oscuro #252520 de Modo Evaluación Presencial */}
          {estadoTurno === 'evaluating' ? (
            <div className="bg-[#252520] text-[#FAF9F5] px-4 sm:px-6 py-2 text-xs">
              <div className="max-w-[1380px] mx-auto flex items-center justify-between gap-4">
                <span>
                  {esEn ? (
                    <>
                      <strong>In-person Evaluation Mode:</strong> Notifications paused while
                      evaluating (in Gym mode they reroute to your team without showing private
                      photos).
                    </>
                  ) : (
                    <>
                      <strong>Modo Evaluación Presencial:</strong> Notificaciones pausadas mientras
                      evalúas (en Gimnasio se redirigen a tu equipo sin mostrar fotos privadas).
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setEstadoTurno('on_shift')}
                  className="underline shrink-0 cursor-pointer"
                >
                  {esEn ? 'Back to available' : 'Volver a disponible'}
                </button>
              </div>
            </div>
          ) : null}

          <IndicadorOffline />
        </header>

        {/* Navegación compacta móvil/tablet (< lg) */}
        <nav
          aria-label="Navegación móvil entrenador"
          className="lg:hidden border-b border-[#DEDDD3] bg-[#F5F3ED] px-4 py-2 flex items-center gap-1 overflow-x-auto"
        >
          {tabsEstudio.map((tab) => {
            const badgeCls =
              tab.activo && tab.id === 'inbox'
                ? 'bg-[#FAF9F5] text-[#252520]'
                : tab.badgeClass;
            return (
              <NavLink
                key={tab.id}
                to={tab.to}
                aria-current={tab.activo ? 'page' : undefined}
                className={() =>
                  `px-3 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    tab.activo
                      ? 'bg-[#252520] text-[#FAF9F5] font-semibold'
                      : 'text-[#252520] hover:bg-[#FAF9F5]'
                  }`
                }
              >
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 ? (
                  <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-sm leading-none ${badgeCls}`}>
                    {tab.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>

        <div className="flex flex-1 min-h-0">
          {/* Sidebar lateral en escritorio (>= lg) */}
          <aside className="hidden lg:flex lg:w-56 lg:shrink-0 lg:flex-col border-r border-[#DEDDD3] bg-[#FAF9F5] px-3 py-5">
            <p className="px-3 mb-2 text-[10px] font-bold tracking-widest text-[#6B6B62] uppercase">
              {esEn ? 'Trainer Workspace' : 'Panel Entrenador'}
            </p>
            <nav aria-label="Navegación principal" className="flex flex-col gap-1">
              {tabsEstudio.map((tab) => {
                const badgeCls =
                  tab.activo && tab.id === 'inbox'
                    ? 'bg-[#FAF9F5] text-[#252520]'
                    : tab.badgeClass;

                return (
                  <NavLink
                    key={tab.id}
                    to={tab.to}
                    aria-current={tab.activo ? 'page' : undefined}
                    className={() =>
                      `w-full px-3 py-2.5 rounded-xl text-[13px] transition-colors flex items-center justify-between gap-2 ${
                        tab.activo
                          ? 'bg-[#252520] text-[#FAF9F5] font-semibold'
                          : 'text-[#252520] hover:bg-[#F5F3ED]'
                      }`
                    }
                  >
                    <span className="truncate">{tab.label}</span>
                    {typeof tab.badge === 'number' && tab.badge > 0 ? (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded-sm leading-none ${badgeCls}`}
                      >
                        {tab.badge}
                      </span>
                    ) : null}
                  </NavLink>
                );
              })}
            </nav>
          </aside>

          <main
            id="entrenador-contenido"
            className="flex-1 min-w-0 w-full max-w-[1380px] mx-auto px-6 py-6"
          >
            {contenido}
          </main>
        </div>
      </div>
    );
  }

  // Modo Piso PWA móvil (1 pulgar) — réplica 1:1 de interfaces/entrenador-movil-pwa/index.html
  return (
    <div
      data-testid="entrenador-layout"
      data-modo-entrenador={modo}
      className="sem-entrenador-piso flex min-h-[100dvh] flex-col bg-[#F5F3ED] text-[#252520]"
    >
      <a
        href="#entrenador-contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-[#252520] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#FAF9F5]"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      {/* Top Bar de UNA SOLA FILA COMPACTA */}
      <header className="sticky top-0 z-20 border-b border-[#DEDDD3] bg-[#FAF9F5]/96 backdrop-blur-xs pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-1.5 px-2.5 py-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Link
              to={`${base}/hoy`}
              aria-label="SEM Inicio"
              className="inline-flex items-center shrink-0 focus:outline-none"
            >
              <SemWordmarkSvg className="w-[60px] h-auto shrink-0" />
            </Link>
            <button
              type="button"
              onClick={abrirModalCambiarEntorno}
              aria-label={`${nombreCortoEntorno} · ${esEn ? 'Switch workspace' : 'Cambiar entorno'}`}
              title={nombreEntorno}
              className="bg-[#FAF9F5] border border-[#DEDDD3] hover:border-[#252520] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#252520] inline-flex items-center gap-1 min-w-0 max-w-[155px] min-h-[34px] h-[34px] cursor-pointer transition-colors"
            >
              <span className="truncate">{nombreCortoEntorno}</span>
              <span className="shrink-0 text-[#6B6B62]" aria-hidden="true">
                ▾
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => cambiarIdioma(esEn ? 'es' : 'en')}
              aria-label={esEn ? 'Cambiar idioma a español' : 'Switch language to English'}
              className="border border-[#DEDDD3] bg-[#FAF9F5] hover:border-[#252520] rounded-lg px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-0.5 min-h-[34px] h-[34px] cursor-pointer transition-colors"
            >
              <span className={esEn ? 'text-[#6B6B62] font-medium' : 'text-[#A52D23] font-bold'}>
                ES
              </span>
              <span className="text-[#6B6B62]" aria-hidden="true">
                /
              </span>
              <span className={esEn ? 'text-[#A52D23] font-bold' : 'text-[#6B6B62] font-medium'}>
                EN
              </span>
            </button>

            <button
              type="button"
              onClick={ciclarTurno}
              aria-label={
                esEn ? `Shift status: ${pillTurno.label}` : `Estado de turno: ${pillTurno.label}`
              }
              className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 leading-none min-h-[34px] h-[34px] cursor-pointer transition-colors ${pillTurno.cls}`}
            >
              {pillTurno.label}
            </button>

            <button
              type="button"
              onClick={abrirModalQrAsistencia}
              aria-label={esEn ? 'Scan client QR' : 'Escanear QR de cliente'}
              className="w-[34px] h-[34px] min-h-[34px] min-w-[34px] rounded-lg border border-[#DEDDD3] bg-[#FAF9F5] hover:border-[#252520] flex items-center justify-center text-[#252520] shrink-0 cursor-pointer transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                <rect x="7" y="7" width="4" height="4" />
                <rect x="13" y="13" width="4" height="4" />
              </svg>
            </button>

            <MenuAjustesEntrenador modo={modo} onCambiarModo={cambiarModo} esEn={esEn} />
          </div>
        </div>

        {estadoTurno === 'evaluating' ? (
          <div className="bg-[#252520] text-[#FAF9F5] px-4 py-2 text-[11px]">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
              <span>
                {esPersonal ? (
                  esEn ? (
                    <>
                      <strong>Evaluation mode active</strong> · Alerts temporarily paused.
                    </>
                  ) : (
                    <>
                      <strong>Modo evaluación activo</strong> · Avisos en pausa temporal.
                    </>
                  )
                ) : esEn ? (
                  <>
                    <strong>Evaluating:</strong> Calls rerouted to your team.
                  </>
                ) : (
                  <>
                    <strong>Evaluando:</strong> Llamados desviados a tu equipo.
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setEstadoTurno('on_shift')}
                className="underline font-semibold shrink-0 cursor-pointer"
              >
                {esEn ? 'Finish' : 'Finalizar'}
              </button>
            </div>
          </div>
        ) : null}

        <IndicadorOffline />
      </header>

      <main
        id="entrenador-contenido"
        className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-24"
      >
        {contenido}
      </main>

      {/* Bottom Navigation Bar (5 tabs exactas en grid-cols-5, estado activo limpio sin fondo rosado) */}
      <nav
        aria-label={esEn ? 'Mobile Floor Mode Navigation' : 'Navegación Modo Piso 1 pulgar'}
        className="bottom-bar fixed right-0 bottom-0 left-0 z-40 border-t border-[#DEDDD3] bg-[#FAF9F5]/98 backdrop-blur-sm pt-1.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">
          {tabsPiso.map(({ id, ruta, label, activo, badge, badgeClass, icono }) => (
            <NavLink
              key={id}
              to={ruta}
              aria-current={activo ? 'page' : undefined}
              className={() =>
                `flex flex-col items-center justify-center py-1.5 px-1 rounded-lg text-[10px] leading-tight transition-colors ${
                  activo
                    ? 'text-[#A52D23] font-semibold'
                    : 'text-[#6B6B62] font-medium hover:text-[#252520]'
                }`
              }
            >
              <span className="relative inline-flex items-center justify-center">
                {icono}
                {typeof badge === 'number' && badge > 0 ? (
                  <span
                    className={`absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 inline-flex items-center justify-center rounded-full text-[9px] font-bold leading-none ${badgeClass}`}
                  >
                    {badge}
                  </span>
                ) : null}
              </span>
              <span className="mt-0.5 truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function EntrenadorLayout({ children, modoInicial }) {
  const { modo, esModoPiso, cambiarModo } = useModoEntrenador(modoInicial);

  return (
    <EntrenadorWebProveedor modo={modo} onCambiarModo={cambiarModo}>
      <EntrenadorLayoutContenido modo={modo} esModoPiso={esModoPiso} cambiarModo={cambiarModo}>
        {children}
      </EntrenadorLayoutContenido>
    </EntrenadorWebProveedor>
  );
}

import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { obtenerResumenSuperAdmin } from '../../servicios/tenantServicio.js';

function IconoNav({ nombre, className = 'w-[17px] h-[17px] shrink-0' }) {
  const props = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.75',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': 'true',
  };
  switch (nombre) {
    case 'estadisticas':
      return (
        <svg {...props}>
          <path d="M3 3v18h18" />
          <path d="M7 15l4-4 3 3 5-6" />
        </svg>
      );
    case 'prospeccion':
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.35-4.35" />
          <path d="M11 8v6M8 11h6" />
        </svg>
      );
    case 'investigadora':
      return (
        <svg {...props}>
          <path d="M9 3h6" />
          <path d="M10 3v6l-4 9a2 2 0 0 0 1.8 3h8.4a2 2 0 0 0 1.8-3l-4-9V3" />
          <path d="M8.5 14h7" />
        </svg>
      );
    case 'bandeja':
      return (
        <svg {...props}>
          <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
      );
    case 'tenants':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16M15 4v16M3 10h18M3 15h18" />
        </svg>
      );
    case 'marca':
      return (
        <svg {...props}>
          <path d="M12 3l2.4 5.2L20 10l-5.6 1.8L12 17l-2.4-5.2L4 10l5.6-1.8L12 3z" />
        </svg>
      );
    case 'animaciones':
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="5" r="2" />
          <path d="M5 9h14M12 9v6m0 0-3 6m3-6 3 6" />
        </svg>
      );
  }
}

export function SuperAdminLayout({ children }) {
  const { t, idioma } = useI18n();
  const sesion = useSesionOpcional();
  const navigate = useNavigate();
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [contadores, setContadores] = useState({
    pendingResearchDocs: 0,
    pendingConcierge: 0,
  });

  useEffect(() => {
    let activo = true;
    obtenerResumenSuperAdmin()
      .then((res) => {
        if (!activo || !res?.dato) return;
        setContadores({
          pendingResearchDocs: Number(res.dato.pendingResearchDocs || 0),
          pendingConcierge: Number(res.dato.pendingConcierge || 0),
        });
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  const es = idioma !== 'en';
  const itemsNav = [
    {
      to: '/super-admin/estadisticas',
      icono: 'estadisticas',
      label: es ? 'Estadísticas' : 'Statistics',
    },
    {
      to: '/super-admin/prospeccion',
      icono: 'prospeccion',
      label: es ? 'Prospección IA' : 'AI Prospecting',
      badgeTexto: 'Leads',
      badgeTono: 'neutro',
    },
    {
      to: '/super-admin/investigadora',
      icono: 'investigadora',
      label: es ? 'IA Investigadora' : 'AI Research',
      badgeNumero: contadores.pendingResearchDocs || null,
      badgeTono: 'oliva',
    },
    {
      to: '/super-admin/bandeja',
      icono: 'bandeja',
      label: es ? 'Bandeja Concierge' : 'Concierge Inbox',
      badgeNumero: contadores.pendingConcierge || null,
      badgeTono: 'terracota',
    },
    {
      to: '/super-admin/tenants',
      icono: 'tenants',
      label: es ? 'Tenants y Sedes' : 'Tenants & Branches',
    },
    {
      to: '/super-admin/estudio-marca/sem-flagship',
      icono: 'marca',
      label: es ? 'Estudio de Marca IA' : 'AI Brand Studio',
    },
    {
      to: '/super-admin/animaciones',
      icono: 'animaciones',
      label: es ? 'Animaciones Globales' : 'Global Animations',
    },
  ];

  const nombreUsuario = sesion?.usuario?.fullName || 'Samuel · Founder SEM';
  const iniciales =
    nombreUsuario
      .replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'SM';

  const contenidoSidebar = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1 border-b border-line px-1 pb-4">
          <div className="flex items-center gap-2">
            <span className="sem-serif text-[26px] leading-none tracking-tight text-ink">
              S E M
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            SUPER ADMIN · FOUNDER
          </span>
          <span className="mt-1 text-[10px] text-muted">{t('superAdmin.badgeAislado')}</span>
        </div>

        <nav aria-label="Navegación Super-Admin" className="flex flex-col gap-1">
          {itemsNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMenuMovilAbierto(false)}
              className={({ isActive }) =>
                [
                  'flex items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-[13px] transition-colors',
                  isActive
                    ? 'border border-accent/25 bg-[#FDF2F1] font-semibold text-accent'
                    : 'border border-transparent text-ink hover:bg-paper',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <IconoNav
                      nombre={item.icono}
                      className={`h-[17px] w-[17px] shrink-0 ${isActive ? 'text-accent' : 'text-muted'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.badgeTexto ? (
                    <span className="inline-flex shrink-0 items-center rounded-[6px] border border-line bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                      {item.badgeTexto}
                    </span>
                  ) : null}

                  {item.badgeNumero ? (
                    <span
                      className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-[6px] px-1.5 text-[11px] font-semibold tabular-nums ${
                        item.badgeTono === 'oliva'
                          ? 'bg-olive text-paper'
                          : 'bg-accent text-paper'
                      }`}
                    >
                      {item.badgeNumero}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-[11px] font-semibold text-ink">
            {iniciales}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-ink">{nombreUsuario}</p>
            <p className="text-[11px] text-muted">{es ? 'Consola global' : 'Global console'}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setMenuMovilAbierto(false);
            navigate('/g/sem-flagship/entrenador/hoy');
          }}
          className="flex w-full items-center justify-between gap-1.5 rounded-[10px] border border-line bg-paper px-2.5 py-2 text-[11px] font-semibold text-ink transition-colors hover:bg-[#E6E3D8]"
        >
          <span className="truncate">Gimnasio Oficial SEM #1</span>
          <span aria-hidden="true">↗</span>
        </button>

        <div className="flex items-center justify-between gap-2 pt-1">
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
    </div>
  );

  return (
    <div className="min-h-screen bg-paper text-ink">
      <a
        href="#super-admin-contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
      >
        {t('accesibilidad.saltarContenido')}
      </a>

      {/* Barra móvil */}
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <span className="sem-serif text-xl text-ink">S E M</span>
          <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
          <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">
            SUPER ADMIN
          </span>
        </div>
        <button
          type="button"
          aria-expanded={menuMovilAbierto}
          onClick={() => setMenuMovilAbierto((v) => !v)}
          className="rounded-md border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink"
        >
          {menuMovilAbierto ? (es ? 'Cerrar' : 'Close') : (es ? 'Menú' : 'Menu')}
        </button>
      </header>

      {menuMovilAbierto ? (
        <div className="border-b border-line bg-surface p-4 lg:hidden">{contenidoSidebar}</div>
      ) : null}

      <div className="flex min-h-screen w-full">
        <aside
          aria-label="Barra lateral Super-Admin"
          className="hidden w-[240px] shrink-0 border-r border-line bg-surface px-4 py-6 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col"
        >
          {contenidoSidebar}
        </aside>

        <main
          id="super-admin-contenido"
          className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          <div className="mx-auto max-w-6xl">{children || <Outlet />}</div>
        </main>
      </div>
    </div>
  );
}

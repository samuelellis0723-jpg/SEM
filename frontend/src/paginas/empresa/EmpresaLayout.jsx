import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { SelectorSedeAdaptativo } from '../../componentes/empresa/SelectorSedeAdaptativo.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const SEDES_DEFAULT = [
  { id: 'central', nombre: 'Sede Central' },
];

const NAV_ITEMS = [
  { to: 'resumen', clave: 'nav.resumen' },
  { to: 'miembros', clave: 'nav.miembros' },
  { to: 'pagos', clave: 'nav.pagos' },
  { to: 'buzon', clave: 'nav.buzon' },
  { to: 'eventos', clave: 'nav.eventos' },
  { to: 'personal', clave: 'nav.personal' },
];

export function EmpresaLayout({
  nombreGimnasio = 'Gimnasio Oficial SEM',
  sedes = SEDES_DEFAULT,
  sedeActivaInicial = 'todas',
  monedaInicial = 'CRC',
  alAbrirRecepcion,
  children,
}) {
  const { te } = useEmpresaI18n();
  const [sedeActivaId, setSedeActivaId] = useState(
    sedes.length > 1 ? sedeActivaInicial : sedes[0]?.id || 'central',
  );
  const [moneda, setMoneda] = useState(monedaInicial);

  const contextoEmpresa = {
    sedes,
    sedeActivaId,
    setSedeActivaId,
    moneda,
    setMoneda,
    esMultiSede: sedes.length > 1,
  };

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <a
        href="#contenido-empresa"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-surface"
      >
        {te('comun.saltarContenido')}
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="sem-serif text-xl text-ink">{nombreGimnasio}</span>
            <span className="sem-meta text-[11px] text-muted">
              {te('comun.poweredBySem')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SelectorSedeAdaptativo
              sedes={sedes}
              sedeActivaId={sedeActivaId}
              alCambiarSede={setSedeActivaId}
            />

            <div
              role="group"
              aria-label={te('comun.monedaEtiqueta')}
              className="inline-flex items-center rounded-full border border-line bg-paper p-1"
            >
              {[
                { codigo: 'CRC', texto: 'CRC ₡' },
                { codigo: 'USD', texto: 'USD $' },
              ].map((opcion) => {
                const activa = moneda === opcion.codigo;
                return (
                  <button
                    key={opcion.codigo}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => setMoneda(opcion.codigo)}
                    className={`min-h-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
                      activa
                        ? 'bg-ink text-surface'
                        : 'bg-transparent text-ink hover:bg-surface'
                    }`}
                  >
                    {opcion.texto}
                  </button>
                );
              })}
            </div>

            {alAbrirRecepcion ? (
              <button
                type="button"
                onClick={alAbrirRecepcion}
                className="min-h-[44px] cursor-pointer rounded-md border border-accent bg-surface px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-surface"
              >
                {te('comun.modoRecepcionBtn')}
              </button>
            ) : null}

            <SelectorIdioma />
          </div>
        </div>

        <nav
          aria-label={te('comun.navEmpresaLabel')}
          className="mx-auto max-w-7xl overflow-x-auto px-6"
        >
          <ul className="flex items-center gap-1 border-t border-line/70">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-[44px] items-center whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                      isActive
                        ? 'border-accent text-accent'
                        : 'border-transparent text-muted hover:text-ink'
                    }`
                  }
                >
                  {te(item.clave)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="contenido-empresa" className="mx-auto max-w-7xl p-6">
        {children || <Outlet context={contextoEmpresa} />}
      </main>
    </div>
  );
}

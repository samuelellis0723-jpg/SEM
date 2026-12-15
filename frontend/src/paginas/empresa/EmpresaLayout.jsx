import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { SelectorSedeAdaptativo } from '../../componentes/empresa/SelectorSedeAdaptativo.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { InsigniaPoweredBySem } from '../../componentes/ui/InsigniaPoweredBySem.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { ShellEditorial } from '../../componentes/ui/ShellEditorial.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import { listarSedesEmpresa } from '../../servicios/operacionServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEDES_DEFAULT = [{ id: 'central', nombre: 'Sede Central' }];

const NAV_ITEMS = [
  { to: '/empresa/resumen', clave: 'nav.resumen' },
  { to: '/empresa/miembros', clave: 'nav.miembros' },
  { to: '/empresa/pagos', clave: 'nav.pagos' },
  { to: '/empresa/buzon', clave: 'nav.buzon' },
  { to: '/empresa/eventos', clave: 'nav.eventos' },
  { to: '/empresa/personal', clave: 'nav.personal' },
];

export function EmpresaLayout({
  nombreGimnasio = 'Gimnasio Oficial SEM',
  sedes: sedesProp,
  sedeActivaInicial = 'todas',
  monedaInicial = 'CRC',
  alAbrirRecepcion,
  children,
}) {
  const { t, idioma } = useI18n();
  const { te } = useEmpresaI18n();
  const navigate = useNavigate();
  const sesion = useSesionOpcional();
  const [sedes, setSedes] = useState(() =>
    Array.isArray(sedesProp) && sedesProp.length > 0 ? sedesProp : SEDES_DEFAULT,
  );
  const [sedeActivaId, setSedeActivaId] = useState(() => {
    const listaInicial =
      Array.isArray(sedesProp) && sedesProp.length > 0 ? sedesProp : SEDES_DEFAULT;
    if (listaInicial.length > 1) return sedeActivaInicial;
    const idInicial = listaInicial[0]?.id || '';
    return ES_UUID_RE.test(idInicial) ? idInicial : '';
  });
  const [moneda, setMoneda] = useState(monedaInicial);

  useEffect(() => {
    const controlador = new AbortController();
    listarSedesEmpresa({ signal: controlador.signal })
      .then((resp) => {
        const lista = extraerListaRespuesta(resp, ['branches', 'items']);
        const sedesUuid = lista
          .filter((b) => ES_UUID_RE.test(String(b?.id || '')))
          .map((b) => ({
            id: String(b.id),
            nombre: b.nombre || b.name || 'Sede',
          }));
        if (sedesUuid.length > 0) {
          setSedes(sedesUuid);
          setSedeActivaId((prev) => {
            if (sedesUuid.length > 1) {
              return ES_UUID_RE.test(prev || '') || prev === 'todas' ? prev : sedeActivaInicial;
            }
            return sedesUuid[0].id;
          });
        }
      })
      .catch(() => {});
    return () => controlador.abort();
  }, [sedeActivaInicial]);

  const contextoEmpresa = {
    sedes,
    sedeActivaId,
    setSedeActivaId,
    moneda,
    setMoneda,
    esMultiSede: sedes.length > 1,
  };

  const enlaces = NAV_ITEMS.map((item) => ({
    to: item.to,
    label: te(item.clave),
  }));

  async function manejarCerrarSesion() {
    if (sesion?.cerrarSesionCuenta) {
      await sesion.cerrarSesionCuenta().catch(() => {});
    }
    navigate('/login', { replace: true });
  }

  return (
    <ShellEditorial
      contenidoId="contenido-empresa"
      saltarTexto={te('comun.saltarContenido')}
      eyebrow={idioma === 'en' ? 'COMPANY PANEL' : 'PANEL EMPRESA'}
      tituloPortal={nombreGimnasio}
      insigniaPortal={<InsigniaPoweredBySem />}
      navLabel={te('comun.navEmpresaLabel')}
      enlaces={enlaces}
      maxWidthClass="max-w-7xl"
      usuarioResumen={
        sesion?.usuario
          ? {
              nombre: sesion.usuario.fullName || sesion.usuario.email || nombreGimnasio,
              detalle: sesion.rolActual || 'COMPANY_ADMIN',
            }
          : null
      }
      controlesHeader={
        <>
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
                      ? 'bg-ink text-paper'
                      : 'bg-transparent text-ink hover:bg-surface'
                  }`}
                >
                  {opcion.texto}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label={idioma === 'en' ? 'Operation mode' : 'Modo de operación'}
            className="inline-flex items-center rounded-full border border-line bg-paper p-1"
          >
            <button
              type="button"
              aria-pressed="true"
              className="min-h-[44px] cursor-default rounded-full bg-ink px-3 text-xs font-semibold text-paper"
            >
              {idioma === 'en' ? 'Company' : 'Empresa'}
            </button>
            <button
              type="button"
              aria-pressed="false"
              onClick={() =>
                alAbrirRecepcion ? alAbrirRecepcion() : navigate('/recepcion/kiosco')
              }
              className="min-h-[44px] cursor-pointer rounded-full bg-transparent px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface"
            >
              {idioma === 'en' ? 'Kiosk' : 'Kiosco'}
            </button>
          </div>

          <SelectorIdioma />

          {sesion?.estaAutenticado ? (
            <Boton variante="secundario" tamano="sm" onClick={manejarCerrarSesion}>
              {t('comun.cerrarSesion')}
            </Boton>
          ) : null}
        </>
      }
    >
      {children || <Outlet context={contextoEmpresa} />}
    </ShellEditorial>
  );
}

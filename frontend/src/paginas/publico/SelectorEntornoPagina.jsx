import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { normalizarRol, useSesion } from '../../contextos/SesionContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';

function esEntornoPersonal(entorno) {
  return (
    entorno?.tenantType === 'independent' ||
    entorno?.workspaceType === 'independent_trainer' ||
    Boolean(entorno?.isPersonal)
  );
}

function rutaParaEntorno(entorno) {
  const rol = normalizarRol(entorno?.role);
  const prefijo = entorno?.slug && !esEntornoPersonal(entorno) ? `/g/${entorno.slug}` : '';

  if (rol === 'PLATFORM_SUPER_ADMIN') return '/super-admin/bandeja';
  if (
    ['COMPANY_ADMIN', 'GYM_OWNER', 'ADMIN_GIMNASIO', 'BRANCH_MANAGER', 'ENCARGADO_SEDE'].includes(
      rol,
    )
  ) {
    return '/empresa/resumen';
  }
  if (rol === 'RECEPTION_KIOSK' || rol === 'RECEPTION') return '/recepcion/kiosco';
  if (['TRAINER', 'INDEPENDENT_TRAINER', 'ENTRENADOR', 'ENTRENADOR_INDEPENDIENTE'].includes(rol)) {
    return `${prefijo}/entrenador/hoy`;
  }
  return `${prefijo}/cliente/inicio`;
}

export function SelectorEntornoPagina() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { entornos, seleccionarEntorno, cerrarSesionCuenta } = useSesion();
  const { aplicarTema, restaurarTemaOficial } = useTemaTenant();
  const [seleccionandoId, setSeleccionandoId] = useState(null);
  const [error, setError] = useState(null);

  async function manejarSeleccion(entorno) {
    setSeleccionandoId(entorno.tenantId);
    setError(null);
    try {
      const resultado = await seleccionarEntorno({
        tenantId: entorno.tenantId,
        branchId: entorno.branchId,
      });

      if (esEntornoPersonal(entorno)) {
        restaurarTemaOficial();
      } else if (resultado?.theme) {
        aplicarTema(resultado.theme);
      }

      navigate(rutaParaEntorno(entorno), { replace: true });
    } catch (err) {
      setError(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setSeleccionandoId(null);
    }
  }

  async function manejarCerrarSesion() {
    await cerrarSesionCuenta().catch(() => {});
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Link to="/" aria-label={t('marca.nombre')} className="inline-flex items-center gap-3">
            <LogoSem className="h-7 w-auto object-contain" />
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <SelectorIdioma />
            <Boton variante="secundario" tamano="sm" onClick={manejarCerrarSesion}>
              {t('comun.cerrarSesion')}
            </Boton>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12">
        <p className="sem-meta text-xs font-semibold text-accent">{t('auth.selector.etiqueta')}</p>
        <h1 className="sem-serif mt-1 text-3xl text-ink">{t('auth.selector.titulo')}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {t('auth.selector.subtitulo')}
        </p>

        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-clinical-red/40 bg-clinical-red/10 px-4 py-3 text-sm text-clinical-red"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-6">
          <EstadoVista
            estado={entornos.length === 0 ? 'empty' : 'success'}
            tituloVacio={t('auth.selector.sinEntornos')}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {entornos.map((entorno) => {
                const personal = esEntornoPersonal(entorno);
                const titulo = personal
                  ? t('auth.selector.listaPersonal')
                  : entorno.tenantName || entorno.name || 'Gimnasio SEM';

                return (
                  <TarjetaWashi
                    key={`${entorno.tenantId}-${entorno.branchId || 'root'}`}
                    as="article"
                    variante="interactiva"
                    className="flex flex-col justify-between gap-5 p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <SelloHanko tono={personal ? 'oliva' : 'neutro'}>
                          {entorno.role}
                        </SelloHanko>
                        {personal ? (
                          <span className="text-xs text-muted">
                            {t('auth.selector.temaOficialNota')}
                          </span>
                        ) : null}
                      </div>
                      <h2 className="sem-serif mt-3 text-2xl text-ink">{titulo}</h2>
                      {entorno.branchName ? (
                        <p className="mt-1 text-xs text-muted">{entorno.branchName}</p>
                      ) : null}
                    </div>

                    <Boton
                      cargando={seleccionandoId === entorno.tenantId}
                      onClick={() => manejarSeleccion(entorno)}
                      className="w-full"
                    >
                      {seleccionandoId === entorno.tenantId
                        ? t('auth.selector.cambiando')
                        : t('auth.selector.entrar')}
                    </Boton>
                  </TarjetaWashi>
                );
              })}
            </div>
          </EstadoVista>
        </div>
      </main>
    </div>
  );
}

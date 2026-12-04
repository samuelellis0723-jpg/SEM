import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesion } from '../../contextos/SesionContexto.jsx';
import { useTemaTenant } from '../../contextos/TemaTenantContexto.jsx';

function rutaParaEntorno(entorno) {
  const rol = (entorno?.role || '').toUpperCase();
  const prefijo = entorno?.slug && !entorno?.isPersonal ? `/g/${entorno.slug}` : '';

  if (rol === 'PLATFORM_SUPER_ADMIN') return '/super-admin/bandeja';
  if (rol === 'GYM_OWNER' || rol === 'BRANCH_MANAGER') return `${prefijo}/empresa/resumen`;
  if (rol === 'RECEPTION_KIOSK') return `${prefijo}/recepcion/kiosco`;
  if (rol === 'TRAINER' || rol === 'INDEPENDENT_TRAINER') return `${prefijo}/entrenador/hoy`;
  return `${prefijo}/cliente/inicio`;
}

export function SelectorEntornoPagina() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { entornos, seleccionarEntorno } = useSesion();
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

      const esPersonal =
        entorno.workspaceType === 'independent_trainer' || Boolean(entorno.isPersonal);
      if (esPersonal) {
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

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <span className="sem-meta text-xs font-semibold text-ink">{t('marca.nombre')}</span>
          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12">
        <SelloHanko tono="acento">{t('auth.selector.etiqueta')}</SelloHanko>
        <h1 className="sem-serif mt-4 text-3xl text-ink">{t('auth.selector.titulo')}</h1>
        <p className="mt-2 text-sm text-muted">{t('auth.selector.subtitulo')}</p>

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
                const esPersonal =
                  entorno.workspaceType === 'independent_trainer' || Boolean(entorno.isPersonal);
                const titulo = esPersonal
                  ? t('auth.selector.listaPersonal')
                  : entorno.tenantName || entorno.name || 'Gimnasio SEM';

                return (
                  <TarjetaWashi key={`${entorno.tenantId}-${entorno.branchId || 'root'}`} as="article">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <SelloHanko tono={esPersonal ? 'oliva' : 'neutro'}>
                        {entorno.role}
                      </SelloHanko>
                      {esPersonal ? (
                        <span className="text-xs text-muted">
                          {t('auth.selector.temaOficialNota')}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="sem-serif mt-3 text-2xl text-ink">{titulo}</h2>
                    {entorno.branchName ? (
                      <p className="mt-1 text-xs text-muted">{entorno.branchName}</p>
                    ) : null}
                    <div className="mt-5">
                      <Boton
                        cargando={seleccionandoId === entorno.tenantId}
                        onClick={() => manejarSeleccion(entorno)}
                        className="w-full"
                      >
                        {seleccionandoId === entorno.tenantId
                          ? t('auth.selector.cambiando')
                          : t('auth.selector.entrar')}
                      </Boton>
                    </div>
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

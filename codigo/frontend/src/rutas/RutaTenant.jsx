import { useEffect } from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';
import { EstadoVista } from '../componentes/ui/EstadoVista.jsx';
import { TarjetaWashi } from '../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../contextos/I18nContexto.jsx';
import { useTemaTenant } from '../contextos/TemaTenantContexto.jsx';

export function RutaTenant({ children }) {
  const { slug } = useParams();
  const { t } = useI18n();
  const { estado, error, cargarTemaPorSlug, restaurarTemaOficial } = useTemaTenant();

  useEffect(() => {
    const controlador = new AbortController();
    cargarTemaPorSlug(slug, { signal: controlador.signal });

    return () => {
      controlador.abort();
      restaurarTemaOficial();
    };
  }, [slug, cargarTemaPorSlug, restaurarTemaOficial]);

  if (estado === 'loading') {
    return (
      <main className="mx-auto flex min-h-[100dvh] max-w-3xl items-center justify-center px-6 py-12">
        <div className="w-full">
          <EstadoVista estado="loading" mensajeCarga={t('comun.cargando')} />
        </div>
      </main>
    );
  }

  if (estado === 'error') {
    const estaSuspendido = error?.codigo === 'TENANT_SUSPENDIDO' || error?.status === 403;

    if (estaSuspendido) {
      return (
        <main className="mx-auto flex min-h-[100dvh] max-w-2xl items-center justify-center px-6 py-12">
          <TarjetaWashi role="alert" className="w-full text-center">
            <h1 className="sem-serif text-3xl text-ink">{t('tenantPortada.suspendidoTitulo')}</h1>
            <p className="mt-3 text-sm text-muted">{t('tenantPortada.suspendidoDescripcion')}</p>
            <div className="mt-6">
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-paper px-5 text-sm font-medium text-ink hover:bg-surface"
              >
                {t('tenantPortada.ctaVolverSem')}
              </Link>
            </div>
          </TarjetaWashi>
        </main>
      );
    }

    return (
      <main className="mx-auto flex min-h-[100dvh] max-w-3xl items-center justify-center px-6 py-12">
        <div className="w-full">
          <EstadoVista
            estado="error"
            mensajeError={error?.mensaje}
            onReintentar={() => cargarTemaPorSlug(slug)}
          />
        </div>
      </main>
    );
  }

  return children || <Outlet />;
}

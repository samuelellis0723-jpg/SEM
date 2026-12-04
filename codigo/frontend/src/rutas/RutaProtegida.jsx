import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { EstadoVista } from '../componentes/ui/EstadoVista.jsx';
import { TarjetaWashi } from '../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../contextos/I18nContexto.jsx';
import { useSesion } from '../contextos/SesionContexto.jsx';

export function RutaProtegida({
  rolesPermitidos = [],
  rutaLogin = '/login',
  children,
}) {
  const { t } = useI18n();
  const location = useLocation();
  const { estaCargando, estaAutenticado, tieneRol } = useSesion();

  if (estaCargando) {
    return (
      <main className="mx-auto flex min-h-[100dvh] max-w-3xl items-center justify-center px-6 py-12">
        <div className="w-full">
          <EstadoVista estado="loading" mensajeCarga={t('comun.verificandoSesion')} />
        </div>
      </main>
    );
  }

  if (!estaAutenticado) {
    return <Navigate to={rutaLogin} state={{ from: location }} replace />;
  }

  if (rolesPermitidos.length > 0 && !tieneRol(rolesPermitidos)) {
    return (
      <main className="mx-auto flex min-h-[100dvh] max-w-2xl items-center justify-center px-6 py-12">
        <TarjetaWashi role="alert" className="w-full text-center">
          <h1 className="sem-serif text-3xl text-ink">{t('comun.sinPermisoTitulo')}</h1>
          <p className="mt-3 text-sm text-muted">{t('comun.sinPermisoDescripcion')}</p>
        </TarjetaWashi>
      </main>
    );
  }

  return children || <Outlet />;
}

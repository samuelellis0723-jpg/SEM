import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Boton } from '../componentes/ui/Boton.jsx';
import { EstadoVista } from '../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../contextos/I18nContexto.jsx';
import { resolverRutaInicialSesion, useSesion } from '../contextos/SesionContexto.jsx';

export function RutaProtegida({
  rolesPermitidos = [],
  rutaLogin = '/login',
  children,
}) {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    estaCargando,
    estaAutenticado,
    tieneRol,
    usuario,
    entornoActivo,
    entornos,
    avisoSesion,
    cerrarSesionCuenta,
  } = useSesion();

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
    return (
      <Navigate
        to={rutaLogin}
        state={{ from: location, ...(avisoSesion ? { sesionAviso: avisoSesion } : {}) }}
        replace
      />
    );
  }

  if (rolesPermitidos.length > 0 && !tieneRol(rolesPermitidos)) {
    const rutaPortal = resolverRutaInicialSesion({
      usuario,
      entornoActivo,
      entornos,
    });

    async function manejarCerrarSesion() {
      await cerrarSesionCuenta().catch(() => {});
      navigate('/login', { replace: true });
    }

    return (
      <main className="mx-auto flex min-h-[100dvh] max-w-2xl items-center justify-center px-6 py-12">
        <TarjetaWashi role="alert" className="w-full space-y-5 text-center">
          <div className="flex justify-center">
            <SelloHanko tono="acento">{t('comun.sinPermisoTitulo')}</SelloHanko>
          </div>
          <h1 className="sem-serif text-3xl text-ink">{t('comun.sinPermisoTitulo')}</h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">
            {t('comun.sinPermisoDescripcion')}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Boton
              variante="primario"
              onClick={() => navigate(rutaPortal, { replace: true })}
            >
              {t('comun.irMiPortal')}
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => navigate('/login')}
            >
              {t('comun.cambiarCuenta')}
            </Boton>
            <Boton
              variante="secundario"
              onClick={manejarCerrarSesion}
            >
              {t('comun.cerrarSesion')}
            </Boton>
          </div>
        </TarjetaWashi>
      </main>
    );
  }

  return children || <Outlet />;
}

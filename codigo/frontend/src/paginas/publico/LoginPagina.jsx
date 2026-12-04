import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesion } from '../../contextos/SesionContexto.jsx';

function resolverRutaDestino(datoSesion) {
  if (datoSesion?.requiresWorkspaceSelection || (datoSesion?.workspaces?.length || 0) > 1) {
    return '/selector-entorno';
  }
  const rol = (datoSesion?.activeWorkspace?.role || datoSesion?.user?.role || '').toUpperCase();
  if (rol === 'PLATFORM_SUPER_ADMIN') return '/super-admin/bandeja';
  if (rol === 'GYM_OWNER' || rol === 'ADMIN_GIMNASIO' || rol === 'BRANCH_MANAGER') {
    return '/empresa/resumen';
  }
  if (rol === 'RECEPTION_KIOSK') return '/recepcion/kiosco';
  if (rol === 'TRAINER' || rol === 'INDEPENDENT_TRAINER' || rol === 'ENTRENADOR') {
    return '/entrenador/hoy';
  }
  return '/cliente/inicio';
}

export function LoginPagina() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { iniciarSesionCuenta } = useSesion();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  async function manejarSubmit(evento) {
    evento.preventDefault();
    if (!identifier.trim() || !password) {
      setError(t('auth.login.errorCampos'));
      return;
    }

    setEnviando(true);
    setError(null);
    try {
      const dato = await iniciarSesionCuenta({
        identifier: identifier.trim(),
        password,
      });
      navigate(resolverRutaDestino(dato), { replace: true });
    } catch (err) {
      setError(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" className="sem-meta text-xs font-semibold text-ink">
            {t('marca.nombre')}
          </Link>
          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col justify-center px-6 py-14">
        <TarjetaWashi>
          <SelloHanko tono="acento">{t('auth.login.etiqueta')}</SelloHanko>
          <h1 className="sem-serif mt-4 text-3xl text-ink">{t('auth.login.titulo')}</h1>
          <p className="mt-2 text-sm text-muted">{t('auth.login.subtitulo')}</p>

          <form onSubmit={manejarSubmit} noValidate className="mt-6 space-y-4">
            {error ? (
              <p
                id="login-error"
                role="alert"
                className="rounded-xl border border-clinical-red/40 bg-clinical-red/10 px-4 py-3 text-sm text-clinical-red"
              >
                {error}
              </p>
            ) : null}

            <div>
              <label htmlFor="login-identifier" className="block text-xs font-semibold text-ink">
                {t('auth.login.identificador')}
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                aria-invalid={Boolean(error && !identifier.trim())}
                aria-describedby={error ? 'login-error' : undefined}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-ink">
                {t('auth.login.contrasena')}
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(error && !password)}
                aria-describedby={error ? 'login-error' : undefined}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <Boton type="submit" tamano="lg" cargando={enviando} className="w-full">
              {enviando ? t('auth.login.ingresando') : t('auth.login.ingresar')}
            </Boton>
          </form>

          <div className="mt-6 border-t border-line pt-4 text-center">
            <Link to="/" className="text-xs font-medium text-muted underline hover:text-ink">
              {t('auth.login.volverLanding')}
            </Link>
          </div>
        </TarjetaWashi>
      </main>
    </div>
  );
}

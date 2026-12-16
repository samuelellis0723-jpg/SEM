import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { resolverRutaInicialSesion, useSesion } from '../../contextos/SesionContexto.jsx';
import { consumirAvisoSesionExpirada } from '../../servicios/apiCliente.js';
import { esEjecucionPwa } from '../../utilidades/modoPwa.js';

export function LoginPagina() {
  const { t, idioma } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sesion = useSesion();
  const { iniciarSesionCuenta, avisoSesion: avisoContexto, limpiarAvisoSesion } = sesion;
  const esPwa = esEjecucionPwa();

  const [identifier, setIdentifier] = useState(() => searchParams.get('correo') || '');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const [avisoSesion, setAvisoSesion] = useState(
    () => location.state?.sesionAviso || avisoContexto || consumirAvisoSesionExpirada() || null,
  );

  useEffect(() => {
    if (avisoContexto && !avisoSesion) {
      setAvisoSesion(avisoContexto);
    }
  }, [avisoContexto, avisoSesion]);

  if (esPwa && sesion?.estaAutenticado) {
    return <Navigate to={resolverRutaInicialSesion(sesion)} replace />;
  }

  async function manejarSubmit(evento) {
    evento.preventDefault();
    if (!identifier.trim() || !password) {
      setError(t('auth.login.errorCampos'));
      return;
    }

    setEnviando(true);
    setError(null);
    setAvisoSesion(null);
    limpiarAvisoSesion?.();
    try {
      const dato = await iniciarSesionCuenta({
        identifier: identifier.trim(),
        password,
      });
      navigate(resolverRutaInicialSesion(dato), { replace: true });
    } catch (err) {
      setError(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          {esPwa ? (
            <span aria-label={t('marca.nombre')} className="inline-flex items-center gap-3">
              <LogoSem className="h-7 w-auto object-contain" />
            </span>
          ) : (
            <Link to="/" aria-label={t('marca.nombre')} className="inline-flex items-center gap-3">
              <LogoSem className="h-7 w-auto object-contain" />
            </Link>
          )}
          <SelectorIdioma />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 py-10 lg:grid-cols-2 lg:py-14">
        {/* Columna editorial Claroscuro */}
        <section aria-label={t('marca.lema')} className="hidden space-y-6 lg:block">
          <div className="space-y-3">
            <p className="sem-meta text-xs font-semibold text-accent">{t('marca.lema')}</p>
            <blockquote className="sem-serif text-3xl leading-snug text-ink">
              {t('auth.login.citaMarca')}
            </blockquote>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              {t('auth.login.citaSubtitulo')}
            </p>
          </div>

          <TarjetaWashi className="overflow-hidden p-3">
            <img
              src="/brand/photo-coaching.jpg"
              alt="Entrenamiento biomecánico acompañado en sala SEM"
              className="aspect-[4/3] w-full rounded-xl object-cover"
            />
          </TarjetaWashi>
        </section>

        {/* Columna formulario */}
        <div className="mx-auto w-full max-w-md">
          <TarjetaWashi>
            <SelloHanko tono="acento">{t('auth.login.etiqueta')}</SelloHanko>
            <h1 className="sem-serif mt-4 text-3xl text-ink">{t('auth.login.titulo')}</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t('auth.login.subtitulo')}</p>

            <form onSubmit={manejarSubmit} noValidate className="mt-6 space-y-4">
              {avisoSesion && !error ? (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium text-ink"
                >
                  {avisoSesion}
                </p>
              ) : null}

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
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink"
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
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink"
                />
              </div>

              <Boton type="submit" tamano="lg" cargando={enviando} className="w-full">
                {enviando ? t('auth.login.ingresando') : t('auth.login.ingresar')}
              </Boton>
            </form>

            <div className="mt-4 text-center">
              <Link
                to="/recuperar-contrasena"
                className="text-xs font-medium text-muted underline hover:text-ink"
              >
                {idioma === 'en' ? 'Forgot your password?' : '¿Olvidaste tu contraseña?'}
              </Link>
            </div>

            <div className="mt-5 space-y-2 border-t border-line pt-4 text-center">
              <div className="flex justify-center gap-4 text-[11px] text-muted">
                <Link to="/privacidad" className="underline hover:text-ink">
                  {idioma === 'en' ? 'Privacy Policy' : 'Política de Privacidad'}
                </Link>
                <Link to="/terminos" className="underline hover:text-ink">
                  {idioma === 'en' ? 'Terms & Conditions' : 'Términos y Condiciones'}
                </Link>
              </div>
              {!esPwa ? (
                <Link to="/" className="inline-block text-xs font-medium text-muted underline hover:text-ink">
                  {t('auth.login.volverLanding')}
                </Link>
              ) : null}
            </div>
          </TarjetaWashi>
        </div>
      </main>
    </div>
  );
}

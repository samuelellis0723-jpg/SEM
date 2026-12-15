import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { BotonDescargarAppPwa } from '../../componentes/ui/BotonDescargarAppPwa.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { activarInvitacion, consultarInvitacion } from '../../servicios/authServicio.js';

export function ActivarCuentaPagina() {
  const { token } = useParams();
  const { t } = useI18n();

  const { estado, datos: invitacion, error, recargar } = useConsultaApi(
    async (signal) => {
      const respuesta = await consultarInvitacion(token, { signal });
      return respuesta?.dato || null;
    },
    { claveDependencia: token || '' },
  );

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState(null);
  const [activada, setActivada] = useState(false);

  async function manejarActivacion(evento) {
    evento.preventDefault();

    if (!invitacion?.existingAccountMerge) {
      if (password.length < 8 || password !== confirmPassword) {
        setErrorForm(t('auth.activar.errorContrasenas'));
        return;
      }
    }

    if (!acceptTerms) {
      setErrorForm(t('auth.activar.errorTerminos'));
      return;
    }

    setEnviando(true);
    setErrorForm(null);

    try {
      await activarInvitacion(token, {
        fullName: fullName.trim() || undefined,
        password: password || undefined,
        acceptTerms: true,
      });
      setActivada(true);
    } catch (err) {
      setErrorForm(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" aria-label={t('marca.nombre')} className="inline-flex items-center">
            <LogoSem className="h-7 w-auto object-contain" />
          </Link>
          <div className="flex items-center gap-2.5">
            <BotonDescargarAppPwa
              etiqueta="Descargar app"
              variante="secundario"
              tamano="sm"
              nombreApp={invitacion?.tenantName || 'SEM'}
            />
            <SelectorIdioma />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-6 py-12">
        <EstadoVista
          estado={estado}
          mensajeError={error?.mensaje}
          onReintentar={recargar}
        >
          <TarjetaWashi>
            <SelloHanko tono="acento">{t('auth.activar.etiqueta')}</SelloHanko>
            <h1 className="sem-serif mt-4 text-3xl text-ink">{t('auth.activar.titulo')}</h1>
            <p className="mt-2 text-sm text-muted">
              {t('auth.activar.subtitulo', { tenant: invitacion?.tenantName || 'SEM' })}
            </p>

            {invitacion?.existingAccountMerge ? (
              <div
                role="note"
                className="mt-4 rounded-xl border border-olive/40 bg-olive/10 p-4 text-xs leading-relaxed text-ink"
              >
                {t('auth.activar.avisoFusionMixta')}
              </div>
            ) : null}

            {activada ? (
              <div role="status" aria-live="polite" className="mt-6 space-y-4">
                <div className="rounded-xl border border-olive/40 bg-olive/10 p-4">
                  <h2 className="sem-serif text-xl text-ink">{t('auth.activar.exitoTitulo')}</h2>
                  <p className="mt-1 text-sm text-muted">{t('auth.activar.exitoDescripcion')}</p>
                </div>
                <div className="rounded-xl border border-line bg-paper p-4 text-center">
                  <p className="text-xs font-semibold text-ink">
                    Instala la app en tu teléfono para entrar en 1 toque
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    Funciona offline y guarda tu acceso directo en la pantalla de inicio.
                  </p>
                  <div className="mt-3 flex justify-center">
                    <BotonDescargarAppPwa
                      etiqueta="Descargar app ahora"
                      variante="oliva"
                      tamano="sm"
                      nombreApp={invitacion?.tenantName || 'SEM'}
                    />
                  </div>
                </div>
                <Link
                  to="/login"
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-accent px-5 text-sm font-medium text-surface"
                >
                  {t('auth.activar.irLogin')}
                </Link>
              </div>
            ) : (
              <form onSubmit={manejarActivacion} noValidate className="mt-6 space-y-4">
                {errorForm ? (
                  <p
                    id="activar-error"
                    role="alert"
                    className="rounded-xl border border-clinical-red/40 bg-clinical-red/10 px-4 py-3 text-sm text-clinical-red"
                  >
                    {errorForm}
                  </p>
                ) : null}

                {!invitacion?.existingAccountMerge ? (
                  <>
                    <div>
                      <label htmlFor="activar-nombre" className="block text-xs font-semibold text-ink">
                        {t('auth.activar.nombreCompleto')}
                      </label>
                      <input
                        id="activar-nombre"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                      />
                    </div>

                    <div>
                      <label htmlFor="activar-pass" className="block text-xs font-semibold text-ink">
                        {t('auth.activar.contrasena')}
                      </label>
                      <input
                        id="activar-pass"
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        aria-describedby={errorForm ? 'activar-error' : undefined}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                      />
                    </div>

                    <div>
                      <label htmlFor="activar-pass2" className="block text-xs font-semibold text-ink">
                        {t('auth.activar.confirmarContrasena')}
                      </label>
                      <input
                        id="activar-pass2"
                        type="password"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        aria-describedby={errorForm ? 'activar-error' : undefined}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                      />
                    </div>
                  </>
                ) : null}

                <label className="flex cursor-pointer items-start gap-3 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 h-5 w-5 accent-[var(--accent-terracotta)]"
                  />
                  <span>
                    {t('auth.activar.aceptarTerminos')}{' '}
                    <Link to="/terminos" target="_blank" className="font-semibold text-ink underline">
                      Términos
                    </Link>{' '}
                    ·{' '}
                    <Link to="/privacidad" target="_blank" className="font-semibold text-ink underline">
                      Privacidad (Ley 8968)
                    </Link>
                  </span>
                </label>

                <Boton type="submit" tamano="lg" cargando={enviando} className="w-full">
                  {enviando ? t('auth.activar.activando') : t('auth.activar.botonActivar')}
                </Boton>
              </form>
            )}
          </TarjetaWashi>
        </EstadoVista>
      </main>
    </div>
  );
}

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { BotonDescargarAppPwa } from '../../componentes/ui/BotonDescargarAppPwa.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import {
  restablecerContrasena,
  solicitarRecuperacionContrasena,
} from '../../servicios/authServicio.js';

export function RecuperarContrasenaPagina() {
  const { token } = useParams();
  const { idioma } = useI18n();
  const es = idioma !== 'en';
  const esModoReset = Boolean(token);

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [mensajeOk, setMensajeOk] = useState(null);
  const [errorForm, setErrorForm] = useState(null);

  async function manejarSolicitud(evento) {
    evento.preventDefault();
    setEnviando(true);
    setErrorForm(null);
    setMensajeOk(null);
    try {
      const resp = await solicitarRecuperacionContrasena(email.trim());
      setMensajeOk(
        resp?.dato?.mensaje ||
          (es
            ? 'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.'
            : 'If the email is registered, you will receive instructions to reset your password.'),
      );
    } catch (err) {
      setErrorForm(err?.mensaje || (es ? 'No se pudo procesar la solicitud.' : 'Request failed.'));
    } finally {
      setEnviando(false);
    }
  }

  async function manejarReset(evento) {
    evento.preventDefault();
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setErrorForm(
        es
          ? 'Las contraseñas deben coincidir y tener al menos 8 caracteres.'
          : 'Passwords must match and be at least 8 characters long.',
      );
      return;
    }
    setEnviando(true);
    setErrorForm(null);
    setMensajeOk(null);
    try {
      await restablecerContrasena({ token, newPassword });
      setMensajeOk(
        es
          ? 'Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.'
          : 'Your password has been updated. You can now sign in.',
      );
    } catch (err) {
      setErrorForm(
        err?.mensaje || (es ? 'El enlace es inválido o ha expirado.' : 'Invalid or expired link.'),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" aria-label="SEM" className="inline-flex items-center">
            <LogoSem className="h-7 w-auto object-contain" />
          </Link>
          <div className="flex items-center gap-2.5">
            <BotonDescargarAppPwa
              etiqueta={es ? 'Descargar app' : 'Download app'}
              variante="secundario"
              tamano="sm"
            />
            <SelectorIdioma />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md px-6 py-12">
        <TarjetaWashi className="space-y-5">
          <SelloHanko tono="acento">{es ? 'Seguridad de cuenta' : 'Account security'}</SelloHanko>
          <h1 className="sem-serif text-3xl text-ink">
            {esModoReset
              ? es
                ? 'Nueva contraseña'
                : 'Set new password'
              : es
                ? 'Recuperar contraseña'
                : 'Reset password'}
          </h1>

          {errorForm ? (
            <div role="alert" className="rounded-xl border border-clinical-red/30 bg-clinical-red/10 p-3 text-xs text-clinical-red">
              {errorForm}
            </div>
          ) : null}

          {mensajeOk ? (
            <div role="status" className="space-y-4 rounded-xl border border-olive/40 bg-olive/10 p-4 text-xs text-ink">
              <p>{mensajeOk}</p>
              <Link to="/login" className="inline-block font-semibold underline">
                {es ? 'Ir a iniciar sesión' : 'Go to login'}
              </Link>
            </div>
          ) : esModoReset ? (
            <form onSubmit={manejarReset} className="space-y-4">
              <div>
                <label htmlFor="reset-pass" className="block text-xs font-semibold text-ink">
                  {es ? 'Nueva contraseña (mínimo 8 caracteres)' : 'New password (min 8 chars)'}
                </label>
                <input
                  id="reset-pass"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="reset-pass2" className="block text-xs font-semibold text-ink">
                  {es ? 'Confirmar contraseña' : 'Confirm password'}
                </label>
                <input
                  id="reset-pass2"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
              <Boton type="submit" tamano="lg" cargando={enviando} className="w-full">
                {es ? 'Guardar nueva contraseña' : 'Save new password'}
              </Boton>
            </form>
          ) : (
            <form onSubmit={manejarSolicitud} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-semibold text-ink">
                  {es ? 'Correo electrónico registrado' : 'Registered email'}
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
              <Boton type="submit" tamano="lg" cargando={enviando} className="w-full">
                {es ? 'Enviar enlace de recuperación' : 'Send recovery link'}
              </Boton>
            </form>
          )}

          <div className="border-t border-line pt-4 text-center text-xs">
            <Link to="/login" className="text-muted underline hover:text-ink">
              {es ? 'Volver al inicio de sesión' : 'Back to login'}
            </Link>
          </div>
        </TarjetaWashi>
      </main>
    </div>
  );
}

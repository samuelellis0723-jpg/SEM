import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { desbloquearPinRecepcion } from '../../servicios/authServicio.js';

const DIGITOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

/**
 * Pantalla/Modal de bloqueo con PIN de 4 dígitos y teclado táctil >= 48px.
 */
export function RecepcionPinPagina({
  alValidarPin,
  alCancelar,
  maxIntentos = 3,
  esModal = false,
  mostrarCampoSede,
}) {
  const { te } = useEmpresaI18n();
  const navigate = useNavigate();
  const sesion = useSesionOpcional();
  const [pin, setPin] = useState('');
  const [branchIdManual, setBranchIdManual] = useState('');
  const [intentosFallidos, setIntentosFallidos] = useState(0);
  const [mensajeError, setMensajeError] = useState('');
  const [validando, setValidando] = useState(false);

  const estaBloqueado = intentosFallidos >= maxIntentos;
  const branchIdSesion = sesion?.entornoActivo?.branchId || '';
  const requiereCampoSede = Boolean(
    !esModal &&
      (typeof mostrarCampoSede === 'boolean'
        ? mostrarCampoSede
        : typeof alValidarPin !== 'function' && !branchIdSesion),
  );
  const branchIdEfectivo = branchIdSesion || branchIdManual.trim();

  function agregarDigito(digito) {
    if (estaBloqueado || validando || pin.length >= 4) return;
    setPin((prev) => `${prev}${digito}`);
    setMensajeError('');
  }

  function borrarUltimo() {
    if (estaBloqueado || validando) return;
    setPin((prev) => prev.slice(0, -1));
  }

  function limpiarPin() {
    if (estaBloqueado || validando) return;
    setPin('');
    setMensajeError('');
  }

  function registrarIntentoPinInvalido(mensajeServidor) {
    const nuevosIntentos = intentosFallidos + 1;
    setIntentosFallidos(nuevosIntentos);
    setPin('');

    const restantes = Math.max(0, maxIntentos - nuevosIntentos);
    if (mensajeServidor) {
      setMensajeError(mensajeServidor);
    } else if (restantes > 0) {
      setMensajeError(te('recepcion.pinIncorrecto', { restantes }));
    } else {
      setMensajeError('');
    }
  }

  function manejarErrorApi(err) {
    setPin('');
    const mensajeReal = err?.mensaje || err?.message;
    if (err?.status === 429) {
      setIntentosFallidos(maxIntentos);
      setMensajeError(mensajeReal || te('recepcion.pinBloqueadoDetalle'));
      return;
    }
    if (err?.status === 401) {
      registrarIntentoPinInvalido(mensajeReal);
      return;
    }
    // Para 400, 404, 500 o error de red, mostrar mensaje real del servidor y jamás "PIN incorrecto".
    setMensajeError(mensajeReal || te('comun.errorDescripcion'));
  }

  async function validarConApi(pinIngresado) {
    if (!branchIdEfectivo) {
      setMensajeError(te('recepcion.pinSedeRequerida'));
      return { ok: false, manejado: true };
    }

    const respuesta = await desbloquearPinRecepcion({
      branchId: branchIdEfectivo,
      pin: pinIngresado,
    });
    const dato = respuesta?.dato || null;
    const kiosk = dato?.kiosk || {
      branchId: dato?.branchId || branchIdEfectivo,
      tenantId: dato?.tenantId || sesion?.entornoActivo?.tenantId,
      role: 'RECEPTION_KIOSK',
      scope: 'kiosk:reception',
    };
    if (sesion?.aplicarDatoSesion) {
      sesion.aplicarDatoSesion({ kiosk });
    }
    navigate('/recepcion/kiosco', { replace: true });
    return { ok: true, manejado: true };
  }

  async function validar() {
    if (estaBloqueado || validando || pin.length !== 4) return;
    setValidando(true);
    try {
      if (typeof alValidarPin === 'function') {
        const ok = await alValidarPin(pin, branchIdEfectivo);
        if (ok) {
          setPin('');
          setIntentosFallidos(0);
          setMensajeError('');
          return;
        }
        registrarIntentoPinInvalido();
        return;
      }

      const resultado = await validarConApi(pin);
      if (resultado?.ok) {
        setPin('');
        setIntentosFallidos(0);
        setMensajeError('');
      }
    } catch (err) {
      manejarErrorApi(err);
    } finally {
      setValidando(false);
    }
  }

  const contenido = (
    <div className="w-full max-w-md rounded-[20px] border border-line bg-surface p-6 shadow-[0_6px_20px_rgba(37,37,32,0.08)] sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoSem variante="sintesis" className="h-6 w-6 object-contain" />
            <p className="sem-meta text-xs font-semibold text-accent">SEM · PIN</p>
          </div>
          {esModal ? (
            <h2 id="recepcion-pin-titulo" className="sem-serif mt-2 text-2xl text-ink">
              {te('recepcion.pinTitulo')}
            </h2>
          ) : (
            <h1 id="recepcion-pin-titulo" className="sem-serif mt-2 text-2xl text-ink">
              {te('recepcion.pinTitulo')}
            </h1>
          )}
          <p className="mt-1 text-sm text-muted">{te('recepcion.pinSubtitulo')}</p>
        </div>

        {!esModal ? <SelectorIdioma /> : null}
      </div>

      {requiereCampoSede ? (
        <div className="mt-4">
          <label htmlFor="recepcion-branch-id" className="block text-xs font-semibold text-ink">
            {te('recepcion.pinSedeLabel')}
          </label>
          <input
            id="recepcion-branch-id"
            type="text"
            value={branchIdManual}
            onChange={(e) => {
              setBranchIdManual(e.target.value);
              setMensajeError('');
            }}
            placeholder={te('recepcion.pinSedePlaceholder')}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
          />
        </div>
      ) : null}

      <div
        aria-live="polite"
        className="mt-6 flex flex-col items-center rounded-2xl border border-line bg-paper p-4"
      >
        <div className="flex items-center gap-3.5" aria-hidden="true">
          {[0, 1, 2, 3].map((indice) => (
            <span
              key={indice}
              className={`h-4 w-4 rounded-full border transition-all ${
                indice < pin.length
                  ? 'scale-110 border-accent bg-accent'
                  : 'border-line bg-surface'
              }`}
            />
          ))}
        </div>
        <p className="sem-tabular mt-2.5 text-xs text-muted">
          {te('recepcion.pinIndicador', { count: pin.length })}
        </p>
      </div>

      {estaBloqueado ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-clinical-red/40 bg-clinical-red/10 p-4 text-sm text-clinical-red"
        >
          <p className="font-semibold">{te('recepcion.pinBloqueadoTitulo')}</p>
          <p className="mt-1 text-xs">{te('recepcion.pinBloqueadoDetalle')}</p>
        </div>
      ) : null}

      {mensajeError ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2.5 text-xs font-medium text-accent"
        >
          {mensajeError}
        </p>
      ) : null}

      <div className="mt-5 grid grid-cols-3 gap-3">
        {DIGITOS.slice(0, 9).map((digito) => (
          <button
            key={digito}
            type="button"
            disabled={estaBloqueado || validando}
            onClick={() => agregarDigito(digito)}
            className="sem-tabular min-h-[52px] min-w-[52px] cursor-pointer rounded-xl border border-line bg-paper text-lg font-semibold text-ink transition active:scale-[0.97] hover:border-ink/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {digito}
          </button>
        ))}

        <button
          type="button"
          disabled={estaBloqueado || validando}
          onClick={limpiarPin}
          className="min-h-[52px] min-w-[52px] cursor-pointer rounded-xl border border-line bg-paper text-xs font-semibold text-muted transition active:scale-[0.97] hover:border-ink/50 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {te('recepcion.pinLimpiar')}
        </button>

        <button
          type="button"
          disabled={estaBloqueado || validando}
          onClick={() => agregarDigito('0')}
          className="sem-tabular min-h-[52px] min-w-[52px] cursor-pointer rounded-xl border border-line bg-paper text-lg font-semibold text-ink transition active:scale-[0.97] hover:border-ink/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          0
        </button>

        <button
          type="button"
          disabled={estaBloqueado || validando}
          onClick={borrarUltimo}
          className="min-h-[52px] min-w-[52px] cursor-pointer rounded-xl border border-line bg-paper text-xs font-semibold text-muted transition active:scale-[0.97] hover:border-ink/50 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {te('recepcion.pinBorrar')}
        </button>
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-3">
        {alCancelar ? (
          <button
            type="button"
            onClick={alCancelar}
            className="min-h-[48px] cursor-pointer rounded-xl border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink/40"
          >
            {te('comun.cancelar')}
          </button>
        ) : null}

        <button
          type="button"
          disabled={estaBloqueado || validando || pin.length !== 4}
          onClick={validar}
          className="min-h-[48px] flex-1 cursor-pointer rounded-xl bg-ink px-5 py-2 text-sm font-semibold text-paper transition active:scale-[0.985] hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {te('recepcion.pinConfirmar')}
        </button>
      </div>
    </div>
  );

  if (esModal) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recepcion-pin-titulo"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(25,25,21,0.56)] p-4 backdrop-blur-[3px]"
      >
        {contenido}
      </div>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper p-4">
      {contenido}
    </main>
  );
}

import { useState } from 'react';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const DIGITOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

/**
 * Pantalla/Modal de bloqueo con PIN de 4 dígitos y teclado táctil >= 48px.
 */
export function RecepcionPinPagina({
  alValidarPin,
  alCancelar,
  maxIntentos = 3,
  esModal = false,
}) {
  const { te } = useEmpresaI18n();
  const [pin, setPin] = useState('');
  const [intentosFallidos, setIntentosFallidos] = useState(0);
  const [mensajeError, setMensajeError] = useState('');

  const estaBloqueado = intentosFallidos >= maxIntentos;

  function agregarDigito(digito) {
    if (estaBloqueado || pin.length >= 4) return;
    setPin((prev) => `${prev}${digito}`);
    setMensajeError('');
  }

  function borrarUltimo() {
    if (estaBloqueado) return;
    setPin((prev) => prev.slice(0, -1));
  }

  function limpiarPin() {
    if (estaBloqueado) return;
    setPin('');
    setMensajeError('');
  }

  async function validar() {
    if (estaBloqueado || pin.length !== 4) return;
    const ok = await alValidarPin?.(pin);
    if (ok) {
      setPin('');
      setIntentosFallidos(0);
      setMensajeError('');
      return;
    }

    const nuevosIntentos = intentosFallidos + 1;
    setIntentosFallidos(nuevosIntentos);
    setPin('');

    const restantes = Math.max(0, maxIntentos - nuevosIntentos);
    if (restantes > 0) {
      setMensajeError(te('recepcion.pinIncorrecto', { restantes }));
    } else {
      setMensajeError('');
    }
  }

  const contenido = (
    <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="sem-meta text-xs text-muted">SEM · PIN</p>
          {esModal ? (
            <h2 id="recepcion-pin-titulo" className="mt-1 text-2xl text-ink">
              {te('recepcion.pinTitulo')}
            </h2>
          ) : (
            <h1 id="recepcion-pin-titulo" className="mt-1 text-2xl text-ink">
              {te('recepcion.pinTitulo')}
            </h1>
          )}
          <p className="mt-1 text-sm text-muted">{te('recepcion.pinSubtitulo')}</p>
        </div>

        {!esModal ? <SelectorIdioma /> : null}
      </div>

      <div
        aria-live="polite"
        className="mt-6 flex flex-col items-center rounded-md border border-line bg-paper p-4"
      >
        <div className="flex items-center gap-3" aria-hidden="true">
          {[0, 1, 2, 3].map((indice) => (
            <span
              key={indice}
              className={`h-4 w-4 rounded-full border transition-colors ${
                indice < pin.length
                  ? 'border-accent bg-accent'
                  : 'border-line bg-surface'
              }`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {te('recepcion.pinIndicador', { count: pin.length })}
        </p>
      </div>

      {estaBloqueado ? (
        <div
          role="alert"
          className="mt-4 rounded-md border border-clinical-red/40 bg-clinical-red/10 p-4 text-sm text-clinical-red"
        >
          <p className="font-semibold">{te('recepcion.pinBloqueadoTitulo')}</p>
          <p className="mt-1 text-xs">{te('recepcion.pinBloqueadoDetalle')}</p>
        </div>
      ) : null}

      {mensajeError ? (
        <p
          role="alert"
          className="mt-4 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-medium text-accent"
        >
          {mensajeError}
        </p>
      ) : null}

      <div className="mt-5 grid grid-cols-3 gap-3">
        {DIGITOS.slice(0, 9).map((digito) => (
          <button
            key={digito}
            type="button"
            disabled={estaBloqueado}
            onClick={() => agregarDigito(digito)}
            className="min-h-[52px] min-w-[52px] cursor-pointer rounded-md border border-line bg-paper text-lg font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {digito}
          </button>
        ))}

        <button
          type="button"
          disabled={estaBloqueado}
          onClick={limpiarPin}
          className="min-h-[52px] min-w-[52px] cursor-pointer rounded-md border border-line bg-paper text-xs font-semibold text-muted hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {te('recepcion.pinLimpiar')}
        </button>

        <button
          type="button"
          disabled={estaBloqueado}
          onClick={() => agregarDigito('0')}
          className="min-h-[52px] min-w-[52px] cursor-pointer rounded-md border border-line bg-paper text-lg font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          0
        </button>

        <button
          type="button"
          disabled={estaBloqueado}
          onClick={borrarUltimo}
          className="min-h-[52px] min-w-[52px] cursor-pointer rounded-md border border-line bg-paper text-xs font-semibold text-muted hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {te('recepcion.pinBorrar')}
        </button>
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-3">
        {alCancelar ? (
          <button
            type="button"
            onClick={alCancelar}
            className="min-h-[48px] cursor-pointer rounded-md border border-line bg-paper px-4 py-2 text-sm text-ink"
          >
            {te('comun.cancelar')}
          </button>
        ) : null}

        <button
          type="button"
          disabled={estaBloqueado || pin.length !== 4}
          onClick={validar}
          className="min-h-[48px] flex-1 cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-semibold text-surface disabled:cursor-not-allowed disabled:opacity-50"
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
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

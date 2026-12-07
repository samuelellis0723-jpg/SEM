import { useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { cancelarLlamadoCliente, llamarEntrenadorCliente } from '../../servicios/rutinasServicio.js';
import { Boton } from '../ui/Boton.jsx';
import { SelloHanko } from '../ui/SelloHanko.jsx';
import { useClienteUiOpcional } from './ClienteUiContexto.jsx';

export function BotonLlamarEntrenador({
  sessionId,
  contextLabel = '',
  compacto = false,
  onLlamadoCreado,
}) {
  const { tf } = useEntrenamientoI18n();
  const clienteUi = useClienteUiOpcional();
  const [enviando, setEnviando] = useState(false);
  const [llamadoLocal, setLlamadoLocal] = useState(null);
  const [error, setError] = useState(null);

  const llamadoActivo = clienteUi?.llamadoActivo ?? llamadoLocal;

  async function manejarLlamar() {
    setEnviando(true);
    setError(null);
    try {
      const resp = await llamarEntrenadorCliente({ sessionId });
      const dato = resp?.dato || { callId: 'call-1', position: 1, status: 'queued' };
      const enriquecido = { ...dato, contextLabel };
      setLlamadoLocal(enriquecido);
      clienteUi?.registrarLlamado(enriquecido);
      onLlamadoCreado?.(enriquecido);
    } catch (err) {
      setError(err?.mensaje || 'No se pudo enviar el llamado.');
    } finally {
      setEnviando(false);
    }
  }

  async function manejarCancelar() {
    if (!llamadoActivo?.callId) return;
    setEnviando(true);
    try {
      await cancelarLlamadoCliente(llamadoActivo.callId).catch(() => {});
      setLlamadoLocal(null);
      clienteUi?.registrarLlamado(null);
    } catch (err) {
      setError(err?.mensaje || 'No se pudo cancelar el llamado.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className={compacto ? 'inline-flex flex-col gap-1.5' : 'space-y-2'}>
      {llamadoActivo ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-olive/40 bg-olive/10 px-3 py-2"
        >
          <SelloHanko tono="oliva">
            {tf('cliente.entreno.llamadoActivo', { pos: llamadoActivo.position ?? 1 })}
          </SelloHanko>
          <Boton variante="secundario" tamano="sm" cargando={enviando} onClick={manejarCancelar}>
            {tf('cliente.entreno.cancelarLlamado')}
          </Boton>
        </div>
      ) : (
        <button
          type="button"
          disabled={enviando}
          onClick={manejarLlamar}
          className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-paper transition active:scale-[0.985] hover:bg-[#8E251D] disabled:opacity-60 ${
            compacto ? '' : 'w-full'
          }`}
        >
          {enviando ? '...' : tf('cliente.entreno.llamarEntrenador')}
        </button>
      )}
      {error ? (
        <p role="alert" className="text-xs text-clinical-red">
          {error}
        </p>
      ) : null}
    </div>
  );
}

import { useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { cancelarLlamadoCliente, llamarEntrenadorCliente } from '../../servicios/rutinasServicio.js';
import { Boton } from '../ui/Boton.jsx';
import { SelloHanko } from '../ui/SelloHanko.jsx';

export function BotonLlamarEntrenador({ sessionId, onLlamadoCreado }) {
  const { tf } = useEntrenamientoI18n();
  const [enviando, setEnviando] = useState(false);
  const [llamadoActivo, setLlamadoActivo] = useState(null);
  const [error, setError] = useState(null);

  async function manejarLlamar() {
    setEnviando(true);
    setError(null);
    try {
      const resp = await llamarEntrenadorCliente({ sessionId });
      const dato = resp?.dato || { callId: 'call-1', position: 1, status: 'queued' };
      setLlamadoActivo(dato);
      onLlamadoCreado?.(dato);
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
      await cancelarLlamadoCliente(llamadoActivo.callId);
      setLlamadoActivo(null);
    } catch (err) {
      setError(err?.mensaje || 'No se pudo cancelar el llamado.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-2">
      {llamadoActivo ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-olive/40 bg-olive/10 p-3"
        >
          <SelloHanko tono="oliva">
            {tf('cliente.entreno.llamadoActivo', { pos: llamadoActivo.position ?? 1 })}
          </SelloHanko>
          <Boton variante="secundario" tamano="sm" cargando={enviando} onClick={manejarCancelar}>
            {tf('cliente.entreno.cancelarLlamado')}
          </Boton>
        </div>
      ) : (
        <Boton
          variante="primario"
          tamano="lg"
          cargando={enviando}
          onClick={manejarLlamar}
          className="w-full"
        >
          {tf('cliente.entreno.llamarEntrenador')}
        </Boton>
      )}
      {error ? (
        <p role="alert" className="text-xs text-clinical-red">
          {error}
        </p>
      ) : null}
    </div>
  );
}

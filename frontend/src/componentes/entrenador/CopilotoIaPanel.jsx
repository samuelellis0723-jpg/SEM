import { useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { consultarCopilotoIa } from '../../servicios/rutinasServicio.js';
import { Boton } from '../ui/Boton.jsx';
import { SelloHanko } from '../ui/SelloHanko.jsx';
import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';

export function CopilotoIaPanel({ mesocycleId, lockedExerciseIds = [], onRespuesta }) {
  const { tf } = useEntrenamientoI18n();
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(false);
  const [respuesta, setRespuesta] = useState(null);
  const [error, setError] = useState(null);

  async function manejarConsulta(evento) {
    evento.preventDefault();
    if (!mensaje.trim()) return;

    setCargando(true);
    setError(null);
    try {
      const res = await consultarCopilotoIa(mesocycleId || 'meso-1', {
        message: mensaje.trim(),
        mode: 'quick_feedback',
        lockedExerciseIds,
      });
      const texto =
        res?.dato?.summary ||
        res?.dato?.reply ||
        `Sugerencia generada respetando ${lockedExerciseIds.length} ejercicios con candado 🔒.`;
      setRespuesta({
        texto,
        lockedExerciseIds: [...lockedExerciseIds],
      });
      onRespuesta?.(res?.dato);
    } catch (err) {
      setError(err?.mensaje || 'No se pudo consultar al Copiloto IA.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <TarjetaWashi data-testid="copiloto-ia-panel" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="sem-serif text-xl text-ink">{tf('entrenador.estudio.copilotoTitulo')}</h2>
        <SelloHanko tono="neutro">🔒 {lockedExerciseIds.length}</SelloHanko>
      </div>
      <p className="text-xs text-muted">{tf('entrenador.estudio.copilotoDesc')}</p>

      <form onSubmit={manejarConsulta} className="space-y-3">
        <label htmlFor="copiloto-input" className="sr-only">
          {tf('entrenador.estudio.copilotoTitulo')}
        </label>
        <textarea
          id="copiloto-input"
          rows={2}
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          placeholder={tf('entrenador.estudio.copilotoPlaceholder')}
          className="w-full rounded-xl border border-line bg-paper p-3 text-sm text-ink"
        />
        <Boton type="submit" tamano="sm" cargando={cargando}>
          {tf('entrenador.estudio.consultarCopiloto')}
        </Boton>
      </form>

      {error ? (
        <p role="alert" className="text-xs text-clinical-red">
          {error}
        </p>
      ) : null}

      {respuesta ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 p-3 text-xs text-ink"
        >
          <p>{respuesta.texto}</p>
        </div>
      ) : null}
    </TarjetaWashi>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { consultarCopilotoIa } from '../../servicios/rutinasServicio.js';
import { SelloHanko } from '../ui/SelloHanko.jsx';
import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';
import { IconoCandadoWabiSabi } from './SvgAnatomicoMini.jsx';

const MENSAJE_BIENVENIDA = Object.freeze({
  id: 'ai-welcome',
  role: 'ai',
  text: 'Estoy atento a cada edición. Cambia series, kg, repes o descansos en la tabla, o pídeme un ajuste aquí (respetaré tus filas con candado).',
});

const CHIPS_COMANDOS = [
  '✦ Subir a 6 ejercicios y bajar a 8 repes',
  '✦ Descansos a 60s',
];

export function CopilotoIaPanel({
  mesocycleId,
  clientProfileId,
  lockedExerciseIds = [],
  previousExercises = [],
  mensajesChat,
  onAgregarMensajeChat,
  onAplicarComandoIa,
  onRespuesta,
}) {
  const { tf } = useEntrenamientoI18n();
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [mensajesInternos, setMensajesInternos] = useState([MENSAJE_BIENVENIDA]);
  const listaRef = useRef(null);

  const esControlado = Array.isArray(mensajesChat);
  const historial = esControlado
    ? [MENSAJE_BIENVENIDA, ...mensajesChat]
    : mensajesInternos;

  useEffect(() => {
    if (listaRef.current) {
      listaRef.current.scrollTop = listaRef.current.scrollHeight;
    }
  }, [historial.length]);

  function registrarMensaje(nuevoMensaje) {
    if (esControlado) {
      onAgregarMensajeChat?.(nuevoMensaje);
    } else {
      setMensajesInternos((prev) => [...prev, nuevoMensaje]);
    }
  }

  function ejecutarChip(comando) {
    const limpio = comando.replace(/^✦\s*/, '').trim();
    setError(null);
    registrarMensaje({
      id: `tr-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      role: 'trainer',
      text: limpio,
    });
    const respuestaLocal = onAplicarComandoIa?.(limpio, null);
    if (respuestaLocal) {
      registrarMensaje({
        id: `ai-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        role: 'ai',
        text: respuestaLocal,
      });
    }
  }

  async function manejarConsulta(evento) {
    evento.preventDefault();
    const texto = mensaje.trim();
    if (!texto || cargando) return;

    setMensaje('');
    setCargando(true);
    setError(null);

    registrarMensaje({
      id: `tr-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      role: 'trainer',
      text: texto,
    });

    try {
      const res = await consultarCopilotoIa(mesocycleId || 'meso-1', {
        message: texto,
        mode: 'quick_feedback',
        lockedExerciseIds,
        previousExercises,
        ...(clientProfileId ? { clientProfileId } : {}),
      });

      const ajusteLocal = onAplicarComandoIa?.(texto, res?.dato);
      const textoRespuesta =
        res?.dato?.reply ||
        res?.dato?.summary ||
        ajusteLocal ||
        `Listo. Revisé tu consulta respetando ${lockedExerciseIds.length} ejercicios con candado.`;

      registrarMensaje({
        id: `ai-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        role: 'ai',
        text: textoRespuesta,
      });
      onRespuesta?.(res?.dato);
    } catch (err) {
      const ajusteLocal = onAplicarComandoIa?.(texto, null);
      if (ajusteLocal) {
        registrarMensaje({
          id: `ai-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          role: 'ai',
          text: ajusteLocal,
        });
      }
      setError(err?.mensaje || 'No se pudo consultar al Copiloto IA.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <TarjetaWashi
      as="aside"
      data-testid="copiloto-ia-panel"
      className="flex h-[640px] flex-col overflow-hidden !p-0 xl:sticky xl:top-6"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-paper/70 p-4">
        <div>
          <p className="meta-label text-[10px] font-semibold tracking-wider text-muted uppercase">
            Asistente en vivo
          </p>
          <h2 className="sem-serif text-lg text-ink">Copiloto IA de Rutina</h2>
          {clientProfileId ? (
            <p className="mt-0.5 text-[11px] text-muted" data-testid="copiloto-contexto-activo">
              Contexto activo: Mediciones · InBody · Padecimientos · Notas
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full bg-olive"
            title="Escuchando cambios en casillas"
            aria-hidden="true"
          />
          <SelloHanko
            tono="neutro"
            aria-label={`${lockedExerciseIds.length} ejercicios con candado`}
            className="bg-accent/12 text-accent border-accent/40"
          >
            <IconoCandadoWabiSabi bloqueado className="w-3.5 h-3.5" />
            <span>{lockedExerciseIds.length}</span>
          </SelloHanko>
        </div>
      </div>

      <div className="border-b border-line bg-paper/50 px-4 py-2 text-[11px] text-muted">
        Edita cualquier casilla libremente: detecto tus cambios al instante y respeto las filas con{' '}
        <span className="inline-flex items-center gap-1 font-semibold text-ink">
          <IconoCandadoWabiSabi bloqueado className="w-3.5 h-3.5 text-accent" />
          <span>candado</span>
        </span>
        .
      </div>

      <div
        ref={listaRef}
        role="log"
        aria-live="polite"
        aria-label="Historial del Copiloto IA"
        className="flex-1 space-y-3 overflow-y-auto p-4 text-xs"
      >
        {historial.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl p-3 leading-relaxed ${
              m.role === 'trainer'
                ? 'ml-6 bg-ink text-surface'
                : 'mr-3 border border-line bg-paper text-ink'
            }`}
          >
            <div className="mb-1 text-[10px] tracking-wider uppercase opacity-70">
              {m.role === 'trainer' ? 'Tú' : 'Copiloto IA SEM'}
            </div>
            <div>{m.text}</div>
          </div>
        ))}
      </div>

      {error ? (
        <p role="alert" className="border-t border-clinical-red/20 bg-clinical-red/5 px-4 py-2 text-xs text-clinical-red">
          {error}
        </p>
      ) : null}

      <div className="space-y-1.5 border-t border-line bg-paper/50 px-3.5 py-2.5">
        <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">
          Prueba pedirle a la IA:
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CHIPS_COMANDOS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => ejecutarChip(chip)}
              className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-left text-[11px] font-medium text-ink transition-colors hover:border-ink"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={manejarConsulta} className="flex gap-2 border-t border-line bg-surface p-3">
        <label htmlFor="copiloto-input" className="sr-only">
          {tf('entrenador.estudio.copilotoTitulo')}
        </label>
        <input
          id="copiloto-input"
          type="text"
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          placeholder={tf('entrenador.estudio.copilotoPlaceholder')}
          className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
        />
        <button
          type="submit"
          disabled={cargando}
          className="sword-ink min-h-[40px] shrink-0 cursor-pointer rounded-lg border border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-ink disabled:opacity-60"
        >
          {cargando ? '...' : tf('entrenador.estudio.consultarCopiloto')}
        </button>
      </form>
    </TarjetaWashi>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { consultarCopilotoIa } from '../../servicios/rutinasServicio.js';
import { SelloHanko } from '../ui/SelloHanko.jsx';
import { TarjetaWashi } from '../ui/TarjetaWashi.jsx';
import { IconoCandadoWabiSabi } from './SvgAnatomicoMini.jsx';

const MENSAJE_BIENVENIDA = Object.freeze({
  id: 'ai-welcome',
  role: 'ai',
  text: 'Edita cualquier casilla libremente: detecto tus cambios al instante y respeto todas las filas marcadas con candado.',
});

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
      className="flex h-[640px] flex-col overflow-hidden rounded-2xl !p-0 xl:sticky xl:top-6"
    >
      <div className="border-b border-line bg-surface px-5 pt-4 pb-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="h-2.5 w-2.5 rounded-full bg-olive"
            title="Escuchando cambios en casillas"
            aria-hidden="true"
          />
          {lockedExerciseIds.length > 0 ? (
            <SelloHanko
              tono="neutro"
              aria-label={`${lockedExerciseIds.length} ejercicios con candado`}
              className="bg-accent/12 text-accent border-accent/40"
            >
              <IconoCandadoWabiSabi bloqueado className="h-3.5 w-3.5" />
              <span>{lockedExerciseIds.length}</span>
            </SelloHanko>
          ) : null}
        </div>
        <h2 className="sem-serif text-2xl leading-tight text-ink">Asistente</h2>
        <div
          className="mt-2.5 flex flex-wrap gap-1.5"
          data-testid={clientProfileId ? 'copiloto-contexto-activo' : undefined}
        >
          {['Mediciones', 'InBody', 'Padecimientos', 'Notas'].map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-muted"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div
        ref={listaRef}
        role="log"
        aria-live="polite"
        aria-label="Historial del Copiloto IA"
        className="flex-1 space-y-4 overflow-y-auto bg-surface px-5 py-4 text-[13px]"
      >
        {historial.map((m, idx) =>
          m.role === 'trainer' ? (
            <div
              key={m.id}
              className="ml-8 rounded-2xl rounded-tr-sm border border-line bg-paper px-3.5 py-2.5 leading-relaxed text-ink"
            >
              {m.text}
            </div>
          ) : (
            <div key={m.id} className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/12 text-accent"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                  <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
                </svg>
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                {idx === 0 ? (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-ink">Copiloto SEM</span>
                    <span className="font-medium text-olive">· Listo</span>
                  </div>
                ) : null}
                <div className="leading-relaxed text-ink">
                  {m.id === 'ai-welcome' ? (
                    <>
                      Edita cualquier casilla libremente: detecto tus cambios al instante y respeto
                      todas las filas marcadas con{' '}
                      <span className="font-semibold text-accent">candado</span>.
                    </>
                  ) : (
                    m.text
                  )}
                </div>
                {idx > 0 ? (
                  <div className="flex items-center gap-2.5 pt-1 text-muted">
                    <button
                      type="button"
                      aria-label="Útil"
                      className="cursor-pointer transition-colors hover:text-ink"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth="1.8">
                        <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      aria-label="No útil"
                      className="cursor-pointer transition-colors hover:text-ink"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth="1.8">
                        <path d="M17 14V2M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      aria-label="Copiar respuesta"
                      onClick={() => navigator.clipboard?.writeText(m.text)}
                      className="cursor-pointer transition-colors hover:text-ink"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth="1.8">
                        <rect x="9" y="9" width="13" height="13" rx="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ),
        )}
      </div>

      {error ? (
        <p role="alert" className="border-t border-clinical-red/20 bg-clinical-red/5 px-4 py-2 text-xs text-clinical-red">
          {error}
        </p>
      ) : null}

      <div className="bg-surface p-3.5 pt-1">
        <form
          onSubmit={manejarConsulta}
          className="rounded-2xl border border-line bg-paper/70 px-3.5 pt-3 pb-2.5"
        >
          <label htmlFor="copiloto-input" className="sr-only">
            {tf('entrenador.estudio.copilotoTitulo')}
          </label>
          <input
            id="copiloto-input"
            type="text"
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            placeholder="Pide un ajuste de volumen, carga o descanso..."
            className="w-full bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none"
          />
          <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-line/80 pt-2">
            <button
              type="button"
              aria-label="Dictar por voz"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
              </svg>
            </button>
            <button
              type="submit"
              disabled={cargando}
              aria-label={tf('entrenador.estudio.consultarCopiloto')}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {cargando ? (
                <span className="text-[10px] font-bold">...</span>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2.2">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              )}
            </button>
          </div>
        </form>
      </div>
    </TarjetaWashi>
  );
}

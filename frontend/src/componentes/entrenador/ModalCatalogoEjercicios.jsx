import { useEffect, useId, useMemo, useState } from 'react';
import { extraerListaRespuesta, solicitarApi } from '../../servicios/apiCliente.js';
import {
  buscarEjerciciosCatalogo,
  crearEjercicioPrivadoEntrenador,
} from '../../servicios/rutinasServicio.js';
import { ModalAccesible } from '../ui/ModalAccesible.jsx';
import { IconoCandadoWabiSabi, MediaAnatomicaMini } from './SvgAnatomicoMini.jsx';

const CHIPS_MUSCULO = [
  'Todos',
  'Mis ejercicios',
  'Pierna',
  'Pectoral',
  'Hombro',
  'Dorsal',
  'Core',
  'Cuello',
];

const OPCIONES_MUSCULO_PRIVADO = ['Pierna', 'Pectoral', 'Hombro', 'Dorsal', 'Core', 'Cuello'];

const CATALOGO_CALENTAMIENTO_BASE = [
  {
    id: 'w-hip90',
    nameEs: 'Movilidad de cadera 90/90',
    primaryMuscle: 'Pierna',
    sets: 2,
    reps: '8',
    alt: 'Rotación de cadera acostada',
    whyNote: 'Rota suavemente sin forzar la rodilla para preparar la cadera.',
    cue: 'Rota suavemente sin forzar la rodilla para preparar la cadera.',
  },
  {
    id: 'w-dorsiflexion',
    nameEs: 'Dorsiflexión de tobillo en pared',
    primaryMuscle: 'Pierna',
    sets: 2,
    reps: '12',
    alt: 'Movilidad de tobillo en banco',
    whyNote: 'Mejora el rango de tobillo para sentadillas profundas estables.',
    cue: 'Lleva la rodilla hacia adelante manteniendo el talón apoyado.',
  },
  {
    id: 'w-glute-bridge',
    nameEs: 'Puente de glúteo unilateral',
    primaryMuscle: 'Pierna',
    sets: 2,
    reps: '10',
    alt: 'Puente de glúteo isométrico',
    whyNote: 'Activa glúteo mayor y medio protegiendo la zona lumbar.',
    cue: 'Empuja desde el talón y sostén 2 segundos arriba sin arquear la espalda.',
  },
  {
    id: 'w-scapular-wall',
    nameEs: 'Activación escapular en pared',
    primaryMuscle: 'Dorsal',
    sets: 2,
    reps: '12',
    alt: 'Retracción escapular con banda',
    whyNote: 'Activa serrato anterior y trapecio inferior antes de empujes o tracciones.',
    cue: 'Desliza los antebrazos por la pared manteniendo costillas abajo.',
  },
  {
    id: 'w-ytwl',
    nameEs: 'YTWL con banda elástica',
    primaryMuscle: 'Hombro',
    sets: 2,
    reps: '10',
    alt: 'Elevaciones escapulares prono',
    whyNote: 'Prepara manguito rotador y estabilizadores escapulares.',
    cue: 'Controla el movimiento sin encoger los trapecios.',
  },
  {
    id: 'w-ext-rot',
    nameEs: 'Rotación externa de hombro con banda',
    primaryMuscle: 'Hombro',
    sets: 2,
    reps: '12',
    alt: 'Rotación externa en polea ligera',
    whyNote: 'Lubrica el hombro antes de cargas de empuje.',
    cue: 'Mantén el codo pegado al costado durante toda la rotación.',
  },
  {
    id: 'w-thoracic-rot',
    nameEs: 'Rotación torácica en cuadrupedia',
    primaryMuscle: 'Dorsal',
    sets: 2,
    reps: '8',
    alt: 'Libro abierto lateral',
    whyNote: 'Libera movilidad torácica para tracciones y presses verticales.',
    cue: 'Acompaña con la mirada y exhala al abrir el pecho.',
  },
  {
    id: 'w-deadbug',
    nameEs: 'Deadbug controlado',
    primaryMuscle: 'Core',
    sets: 2,
    reps: '10',
    alt: 'Plancha Pallof ligera',
    whyNote: 'Activa faja abdominal manteniendo pelvis neutra.',
    cue: 'Mantén la zona lumbar en contacto suave con el suelo.',
  },
  {
    id: 'w-bw-squat',
    nameEs: 'Sentadilla libre de activación',
    primaryMuscle: 'Pierna',
    sets: 2,
    reps: '10',
    alt: 'Sentadilla asistida en poste',
    whyNote: 'Calibra el patrón completo antes de cargar la barra.',
    cue: 'Baja en 3 segundos controlando el apoyo de todo el pie.',
  },
].map((ex) => ({ ...ex, gifUrl: null }));

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAPA_GRUPOS_MUSCULARES = Object.freeze({
  pierna: ['pierna', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'hips', 'cuadriceps', 'cuádriceps', 'isquio', 'gluteo', 'glúteo', 'pantorrilla'],
  pectoral: ['pectoral', 'chest', 'pecho'],
  hombro: ['hombro', 'shoulders', 'deltoid'],
  dorsal: ['dorsal', 'back', 'thoracic_spine', 'espalda', 'biceps', 'triceps'],
  core: ['core', 'abs', 'abdominal'],
  cuello: ['cuello', 'neck', 'cervical'],
});

function coincideGrupoMuscular(musculoItem, chipActivo) {
  if (chipActivo === 'Todos' || chipActivo === 'Mis ejercicios') return true;
  const norm = String(musculoItem || '').toLowerCase();
  const chip = chipActivo.toLowerCase();
  const alias = MAPA_GRUPOS_MUSCULARES[chip];
  if (alias) {
    return alias.some((term) => norm.includes(term));
  }
  return norm.includes(chip);
}

async function solicitarAnimacionSem({ privateExerciseId, technicalNotes }) {
  if (!ES_UUID_RE.test(String(privateExerciseId || ''))) {
    return { ok: true, localFallback: true };
  }
  return solicitarApi('/api/v1/trainer/animation-requests', {
    method: 'POST',
    body: {
      privateExerciseId,
      technicalNotes: technicalNotes || undefined,
    },
  }).catch(() => ({ ok: true, localFallback: true }));
}

export function ModalCatalogoEjercicios({
  abierto,
  onCerrar,
  catalogoBase = [],
  ejerciciosPrivados = [],
  onAgregarEjercicio,
  onCrearEjercicioPrivado,
  modo = 'ejercicio',
}) {
  const esWarmup = modo === 'warmup';
  const inputBusquedaId = useId();
  const ceNombreId = useId();
  const ceMusculoId = useId();
  const ceAltId = useId();
  const ceWhyId = useId();
  const ceAnimId = useId();

  const [vista, setVista] = useState('catalogo');
  const [busqueda, setBusqueda] = useState('');
  const [chipActivo, setChipActivo] = useState('Todos');
  const [catalogoApi, setCatalogoApi] = useState([]);

  const [nombrePrivado, setNombrePrivado] = useState('');
  const [musculoPrivado, setMusculoPrivado] = useState('Pierna');
  const [altPrivado, setAltPrivado] = useState('');
  const [whyPrivado, setWhyPrivado] = useState('');
  const [solicitarAnim, setSolicitarAnim] = useState(true);
  const [guardandoPrivado, setGuardandoPrivado] = useState(false);
  const [errorPrivado, setErrorPrivado] = useState(null);

  const [cargandoCatalogo, setCargandoCatalogo] = useState(false);

  useEffect(() => {
    if (!abierto) return undefined;
    const controlador = new AbortController();
    let timerId = null;

    async function consultarCatalogo() {
      setCargandoCatalogo(true);
      const muscleGroup =
        chipActivo !== 'Todos' && chipActivo !== 'Mis ejercicios' ? chipActivo : undefined;
      const resp = await buscarEjerciciosCatalogo(
        {
          search: busqueda.trim() || undefined,
          muscleGroup,
        },
        { signal: controlador.signal },
      ).catch(() => null);
      if (controlador.signal.aborted) return;

      const lista = extraerListaRespuesta(resp, ['exercises', 'items']);
      if (lista.length > 0) {
        setCatalogoApi(
          lista.map((e) => ({
            id: e.id,
            exerciseId: e.id,
            nameEs: e.nameEs || e.name_es || e.name || 'Ejercicio',
            primaryMuscle:
              e.primaryMuscle || e.primaryMuscleGroup || e.primary_muscle_group || 'General',
            alt: e.alternativeName || e.alt || 'Variante equivalente',
            whyNote: e.whyNote || e.why || e.technicalCues || '',
            isPrivate: Boolean(
              e.isPrivate ||
                e.scope === 'trainer_private' ||
                e.ownerTrainerUserId ||
                e.owner_trainer_id,
            ),
            animRequested: Boolean(e.animationRequested),
            gifUrl: e.gifUrl || null,
          })),
        );
      } else {
        setCatalogoApi([]);
      }
      setCargandoCatalogo(false);
    }

    if (busqueda.trim()) {
      timerId = window.setTimeout(consultarCatalogo, 180);
    } else {
      consultarCatalogo();
    }
    return () => {
      if (timerId) window.clearTimeout(timerId);
      controlador.abort();
    };
  }, [abierto, busqueda, chipActivo]);

  const catalogoCombinado = useMemo(() => {
    const mapa = new Map();
    const agregar = (item) => {
      const clave = String(item.nameEs || item.name || '').toLowerCase().trim();
      if (!clave) return;
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          ...item,
          gifUrl: item.gifUrl || null,
        });
      }
    };
    if (esWarmup) {
      CATALOGO_CALENTAMIENTO_BASE.forEach(agregar);
    }
    ejerciciosPrivados.forEach(agregar);
    catalogoApi.forEach(agregar);
    catalogoBase.forEach(agregar);
    return Array.from(mapa.values());
  }, [esWarmup, ejerciciosPrivados, catalogoApi, catalogoBase]);

  const ejerciciosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = catalogoCombinado.filter((ex) => {
      if (chipActivo === 'Mis ejercicios' && !ex.isPrivate) return false;
      if (!coincideGrupoMuscular(ex.primaryMuscle, chipActivo)) return false;
      if (!q) return true;
      const normalizar = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const texto = normalizar(`${ex.nameEs || ''} ${ex.primaryMuscle || ''}`);
      const terminos = normalizar(q).split(/\s+/).filter((palabra) => palabra && palabra !== 'de');
      return terminos.every((palabra) => texto.includes(palabra));
    });
    return [...filtrados].sort((a, b) => {
      const aHasGif = Boolean(a.gifUrl);
      const bHasGif = Boolean(b.gifUrl);
      if (aHasGif !== bHasGif) return aHasGif ? -1 : 1;
      return 0;
    });
  }, [catalogoCombinado, chipActivo, busqueda]);

  function cerrarYReiniciar() {
    setVista('catalogo');
    setBusqueda('');
    setChipActivo('Todos');
    setNombrePrivado('');
    setMusculoPrivado('Pierna');
    setAltPrivado('');
    setWhyPrivado('');
    setSolicitarAnim(true);
    setErrorPrivado(null);
    onCerrar?.();
  }

  function abrirFormularioPrivado(nombrePrefill = '') {
    setNombrePrivado(nombrePrefill);
    setErrorPrivado(null);
    setVista('privado');
  }

  async function manejarCrearPrivado(evento) {
    evento.preventDefault();
    const nombreLimpio = nombrePrivado.trim();
    if (!nombreLimpio || guardandoPrivado) return;

    setGuardandoPrivado(true);
    setErrorPrivado(null);
    try {
      const altLimpia = altPrivado.trim() || 'Variante en polea equivalente';
      const whyLimpia = whyPrivado.trim() || 'Ejercicio privado creado por el entrenador.';

      const resp = await crearEjercicioPrivadoEntrenador({
        nameEs: nombreLimpio,
        primaryMuscle: musculoPrivado,
        primaryMuscleGroup: musculoPrivado,
        movementPattern: 'isolation',
        equipmentType: 'bodyweight',
      });

      const createdExercise = resp?.dato?.exercise || resp?.dato || resp?.exercise || resp;
      const nuevoId = createdExercise?.id || createdExercise?.exerciseId;
      if (!ES_UUID_RE.test(String(nuevoId || ''))) {
        throw new Error('El servidor no devolvió un UUID válido para el ejercicio creado.');
      }

      if (solicitarAnim) {
        await solicitarAnimacionSem({
          privateExerciseId: nuevoId,
          technicalNotes: whyLimpia,
        });
      }

      const nuevoEjercicio = {
        id: nuevoId,
        exerciseId: nuevoId,
        nameEs: createdExercise?.name_es || createdExercise?.nameEs || nombreLimpio,
        primaryMuscle:
          createdExercise?.primary_muscle_group ||
          createdExercise?.primaryMuscleGroup ||
          musculoPrivado,
        alt: altLimpia,
        whyNote: whyLimpia,
        isPrivate: true,
        animRequested: solicitarAnim,
        gifUrl: createdExercise?.gifUrl || resp?.dato?.gifUrl || null,
      };

      onCrearEjercicioPrivado?.(nuevoEjercicio);
      onAgregarEjercicio?.(nuevoEjercicio, true);
      cerrarYReiniciar();
    } catch (err) {
      setErrorPrivado(
        err?.mensaje ||
          err?.message ||
          'No se pudo crear el ejercicio privado. Verifica los datos e inténtalo de nuevo.',
      );
    } finally {
      setGuardandoPrivado(false);
    }
  }

  return (
    <ModalAccesible
      abierto={abierto}
      onCerrar={cerrarYReiniciar}
      titulo={esWarmup ? 'Añadir calentamiento' : 'Añadir ejercicio'}
      descripcion={
        esWarmup
          ? 'Movilidad articular, activación y catálogo SEM'
          : 'Catálogo SEM · Animación anatómica y alternativa automáticas'
      }
    >
      {vista === 'catalogo' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1">
              <label htmlFor={inputBusquedaId} className="sr-only">
                {esWarmup ? 'Buscar ejercicio de calentamiento' : 'Buscar ejercicio por nombre'}
              </label>
              <input
                id={inputBusquedaId}
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={
                  esWarmup
                    ? 'Buscar movilidad o activación (ej: Cadera 90/90, Escapular, Glúteo)...'
                    : 'Buscar ejercicio por nombre (ej: Hip thrust, Sentadilla, Press)...'
                }
                className="min-h-[44px] w-full rounded-xl border border-ink/35 bg-paper px-3.5 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => abrirFormularioPrivado(busqueda.trim())}
              className="sword-ink min-h-[44px] shrink-0 cursor-pointer rounded-xl border border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-ink"
            >
              + Crear propio
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por músculo">
            {CHIPS_MUSCULO.map((chip) => {
              const activo = chipActivo === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setChipActivo(chip)}
                  className={`inline-flex items-center gap-1 cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                    activo
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-paper text-ink hover:border-ink/40'
                  }`}
                >
                  {chip === 'Mis ejercicios' ? (
                    <IconoCandadoWabiSabi bloqueado className="w-3 h-3" />
                  ) : null}
                  <span>{chip}</span>
                </button>
              );
            })}
          </div>

          <div className="max-h-[42dvh] space-y-2 overflow-y-auto pr-1">
            {ejerciciosFiltrados.length === 0 && busqueda.trim() ? (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    No encontramos &ldquo;{busqueda.trim()}&rdquo; en el catálogo
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Créalo <strong>solo para ti</strong> (privado) y solicita a SEM integrar su
                    animación oficial si lo deseas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => abrirFormularioPrivado(busqueda.trim())}
                  className="sword-terracotta shrink-0 cursor-pointer rounded-lg border border-accent bg-accent px-3.5 py-2 text-xs font-semibold text-surface"
                >
                  + Crear para mí
                </button>
              </div>
            ) : ejerciciosFiltrados.length === 0 ? (
              <p className="rounded-xl border border-line bg-paper p-5 text-center text-xs text-muted">
                {chipActivo === 'Mis ejercicios' ? (
                  <>
                    Aún no has creado ejercicios privados. Usa <strong>+ Crear propio</strong> arriba.
                  </>
                ) : cargandoCatalogo ? (
                  'Cargando ejercicios del catálogo...'
                ) : (
                  'No se encontraron ejercicios disponibles para este filtro.'
                )}
              </p>
            ) : (
              ejerciciosFiltrados.map((ex) => (
                <div
                  key={ex.id || ex.nameEs}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3 transition-colors hover:border-ink/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MediaAnatomicaMini
                      gifUrl={ex.gifUrl}
                      alt={ex.nameEs}
                      musculo={ex.primaryMuscle}
                      lazy
                      imgClassName="w-14 h-14 rounded-lg object-cover border border-line bg-paper shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-ink">{ex.nameEs}</span>
                        {ex.isPrivate ? (
                          <span className="inline-flex items-center gap-1 rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-surface">
                            <IconoCandadoWabiSabi bloqueado className="w-2.5 h-2.5" />
                            <span>Propio</span>
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-[11px] text-muted">
                        {ex.primaryMuscle} · Alternativa: {ex.alt || 'Variante equivalente'}
                        {ex.isPrivate ? ' · Sin animación oficial' : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAgregarEjercicio?.(ex, Boolean(ex.isPrivate));
                      cerrarYReiniciar();
                    }}
                    className="sword-ink shrink-0 cursor-pointer rounded-lg border border-ink bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink"
                  >
                    Agregar
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={manejarCrearPrivado} className="space-y-4">
          <div className="rounded-xl border border-ink/25 bg-paper p-3.5 text-xs text-ink">
            <strong className="inline-flex items-center gap-1">
              <IconoCandadoWabiSabi bloqueado className="w-3.5 h-3.5 text-accent" />
              <span>Uso privado exclusivo:</span>
            </strong>{' '}
            Este ejercicio se crea{' '}
            <strong>solo para ti</strong> y tus clientes;{' '}
            <strong>no se sube al catálogo global</strong> de otros entrenadores.
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor={ceNombreId} className="meta-label block text-xs font-semibold text-ink">
                Nombre del ejercicio *
              </label>
              <input
                id={ceNombreId}
                type="text"
                required
                value={nombrePrivado}
                onChange={(e) => setNombrePrivado(e.target.value)}
                placeholder="Ej: Remo Landmine a 1 brazo"
                className="min-h-[42px] w-full rounded-lg border border-line bg-surface px-3.5 py-2 text-sm text-ink"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={ceMusculoId} className="meta-label block text-xs font-semibold text-ink">
                Grupo muscular *
              </label>
              <select
                id={ceMusculoId}
                value={musculoPrivado}
                onChange={(e) => setMusculoPrivado(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                {OPCIONES_MUSCULO_PRIVADO.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor={ceAltId} className="meta-label block text-xs font-semibold text-ink">
                Alternativa equivalente
              </label>
              <input
                id={ceAltId}
                type="text"
                value={altPrivado}
                onChange={(e) => setAltPrivado(e.target.value)}
                placeholder="Ej: Remo con mancuerna en banco"
                className="min-h-[42px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label htmlFor={ceWhyId} className="meta-label block text-xs font-semibold text-ink">
                Indicaciones / ¿Por qué este ejercicio?
              </label>
              <input
                id={ceWhyId}
                type="text"
                value={whyPrivado}
                onChange={(e) => setWhyPrivado(e.target.value)}
                placeholder="Ej: Permite tracción unilateral cómoda sin sobrecarga lumbar."
                className="min-h-[42px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <label
            htmlFor={ceAnimId}
            className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-accent/25 bg-accent/5 p-3.5 text-xs"
          >
            <input
              id={ceAnimId}
              type="checkbox"
              checked={solicitarAnim}
              onChange={(e) => setSolicitarAnim(e.target.checked)}
              className="mt-0.5 accent-accent"
            />
            <div>
              <div className="font-semibold text-accent">
                Solicitar a SEM integrar la animación del movimiento
              </div>
              <p className="mt-0.5 text-muted">
                Como este ejercicio aún no tiene animación oficial, tu cliente o tú pueden
                solicitarla para que el equipo de SEM cree la animación y lo integre para todos.
              </p>
            </div>
          </label>

          {errorPrivado ? (
            <p
              role="alert"
              className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-medium text-accent"
            >
              {errorPrivado}
            </p>
          ) : null}

          <div className="flex items-center justify-between border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setVista('catalogo')}
              className="cursor-pointer px-3.5 py-2 text-xs font-semibold text-muted hover:text-ink"
            >
              ← Volver al catálogo
            </button>
            <button
              type="submit"
              disabled={guardandoPrivado}
              className="sword-terracotta cursor-pointer rounded-lg border border-accent bg-accent px-4 py-2.5 text-xs font-semibold text-surface disabled:opacity-60"
            >
              ✓ Crear para mí y añadir
            </button>
          </div>
        </form>
      )}
    </ModalAccesible>
  );
}

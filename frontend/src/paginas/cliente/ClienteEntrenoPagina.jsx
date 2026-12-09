import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TarjetaRespaldoPrivado } from '../../componentes/anatomia/TarjetaRespaldoPrivado.jsx';
import { VisorAnatomico } from '../../componentes/anatomia/VisorAnatomico.jsx';
import { BotonLlamarEntrenador } from '../../componentes/cliente/BotonLlamarEntrenador.jsx';
import { useClienteUiOpcional } from '../../componentes/cliente/ClienteUiContexto.jsx';
import { ModalClienteSem } from '../../componentes/cliente/ModalClienteSem.jsx';
import { TimerDescanso } from '../../componentes/cliente/TimerDescanso.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useOffline } from '../../contextos/OfflineContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useWakeLock } from '../../hooks/useWakeLock.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  guardarSesionActivaOffline,
  obtenerSesionActivaOffline,
} from '../../servicios/offlineDb.js';
import {
  finalizarSesionCliente,
  obtenerEntrenoHoyCliente,
  registrarSeriesCliente,
  reordenarEjerciciosSesionCliente,
} from '../../servicios/rutinasServicio.js';

const SUPABASE_GLOBAL_GIF_BASE =
  'https://uxwollojpyhqnqklcrgg.supabase.co/storage/v1/object/public/sem-public-assets/exercises/global';

const WARMUP_POR_DEFECTO = Object.freeze([
  {
    id: 'w-hip90',
    nameEs: 'Movilidad de cadera 90/90',
    nameEn: 'Hip mobility 90/90',
    primaryMuscle: 'Glúteos',
    animationUrl: `${SUPABASE_GLOBAL_GIF_BASE}/hip-90-90-switches.gif`,
    sets: 2,
    targetReps: '10',
    targetWeightKg: 0,
    restSeconds: 30,
    cueEs: 'Rota suavemente sin forzar la rodilla; prepara la cadera antes de bajar en sentadilla.',
    cueEn: 'Rotate gently without forcing the knee; prepare your hips before squatting.',
    whyEs:
      'Aumenta el rango de rotación interna y externa de cadera para que tu sentadilla sea más cómoda y segura.',
    whyEn:
      'Increases internal and external hip rotation range for a safer, more comfortable squat.',
    alternativeExercise: {
      id: 'w-hip90-alt',
      nameEs: 'Rotación de cadera acostada',
      nameEn: 'Supine hip rotation',
      primaryMuscle: 'Glúteos',
      animationUrl: null,
    },
  },
  {
    id: 'w-scapular',
    nameEs: 'Activación escapular en pared',
    nameEn: 'Wall scapular activation',
    primaryMuscle: 'Espalda',
    animationUrl: `${SUPABASE_GLOBAL_GIF_BASE}/cat-camel-spinal-mobility.gif`,
    sets: 2,
    targetReps: '12',
    targetWeightKg: 0,
    restSeconds: 30,
    cueEs:
      'Desliza los antebrazos por la pared manteniendo costillas abajo y escápulas estables.',
    cueEn: 'Slide your forearms along the wall keeping ribs down and scapulae engaged.',
    whyEs:
      'Activa serrato anterior y trapecio inferior para estabilizar hombros y columna torácica.',
    whyEn: 'Activates serratus anterior and lower traps to stabilize shoulders and thoracic spine.',
    alternativeExercise: {
      id: 'w-scapular-alt',
      nameEs: 'Retracción escapular con banda',
      nameEn: 'Band scapular retraction',
      primaryMuscle: 'Espalda',
      animationUrl: null,
    },
  },
  {
    id: 'w-bridge',
    nameEs: 'Puente de glúteo unilateral',
    nameEn: 'Single-leg glute bridge',
    primaryMuscle: 'Glúteos',
    animationUrl: `${SUPABASE_GLOBAL_GIF_BASE}/hip-90-90-switches.gif`,
    sets: 2,
    targetReps: '10',
    targetWeightKg: 0,
    restSeconds: 30,
    cueEs: 'Empuja desde el talón y sostén 2 segundos arriba sin arquear la zona lumbar.',
    cueEn: 'Drive through the heel and hold 2 seconds at the top without arching your lower back.',
    whyEs:
      'Activa el glúteo mayor y medio antes del trabajo principal para evitar que la zona lumbar compense.',
    whyEn: 'Activates gluteus maximus and medius before main lifts to protect your lower back.',
    alternativeExercise: {
      id: 'w-bridge-alt',
      nameEs: 'Almejas laterales con banda',
      nameEn: 'Banded lateral clamshells',
      primaryMuscle: 'Glúteos',
      animationUrl: null,
    },
  },
]);

function inferirMusculoWarmup(texto) {
  const limpio = String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (limpio.includes('cadera') || limpio.includes('glute') || limpio.includes('hip')) {
    return 'Glúteos';
  }
  if (
    limpio.includes('escapul') ||
    limpio.includes('espalda') ||
    limpio.includes('pared') ||
    limpio.includes('wall')
  ) {
    return 'Espalda';
  }
  if (limpio.includes('hombro') || limpio.includes('shoulder')) return 'Hombros';
  if (limpio.includes('sentadilla') || limpio.includes('squat') || limpio.includes('rodilla')) {
    return 'Cuádriceps';
  }
  return 'General';
}

function normalizarEjercicioWarmup(item, indice) {
  if (typeof item === 'string') {
    return {
      id: `warmup-${indice}`,
      sets: 2,
      targetReps: '10',
      targetWeightKg: 0,
      restSeconds: 30,
      exercise: {
        id: `warmup-ex-${indice}`,
        nameEs: item,
        nameEn: item,
        primaryMuscle: inferirMusculoWarmup(item),
        animationUrl: null,
        technicalCues:
          'Ejecuta el movimiento de forma controlada y sin dolor articular antes de cargar peso.',
        whyBiomechanics:
          'Prepara articulaciones, lubricación sinovial y reclutamiento neuromuscular previo a la rutina.',
      },
      alternativeExercise: null,
    };
  }

  const base = normalizarEjercicioEntreno(item, indice);
  const altTexto = item?.alternativeName || item?.alt;
  const alternativeExercise =
    base.alternativeExercise ||
    (altTexto
      ? {
          id: `${base.id}-alt`,
          nameEs: altTexto,
          nameEn: altTexto,
          primaryMuscle: base.exercise.primaryMuscle,
          animationUrl: null,
        }
      : null);

  return {
    ...base,
    id: item?.id || `warmup-${indice}`,
    sets: Number(item?.sets ?? item?.targetSets ?? 2) || 2,
    targetReps: String(item?.targetReps ?? item?.reps ?? '10'),
    targetWeightKg: Number(item?.targetWeightKg ?? item?.weight ?? 0) || 0,
    restSeconds: Number(item?.restSeconds ?? 30) || 30,
    alternativeExercise,
    exercise: {
      ...base.exercise,
      primaryMuscle:
        base.exercise.primaryMuscle === 'General'
          ? inferirMusculoWarmup(base.exercise.nameEs)
          : base.exercise.primaryMuscle,
      technicalCues:
        item?.cueEs ||
        item?.cue ||
        base.exercise.technicalCues ||
        'Movimiento fluido y controlado para preparar la sesión.',
      technicalCuesEn: item?.cueEn || item?.cue || null,
      whyBiomechanics:
        item?.whyEs ||
        base.exercise.whyBiomechanics ||
        'Prepara el rango articular y la activación muscular antes de las series principales.',
      whyBiomechanicsEn: item?.whyEn || null,
    },
  };
}

function normalizarEjercicioEntreno(item, indice) {
  const id = item?.id || item?.routineExerciseId || item?.exerciseId || `ex-item-${indice}`;
  const nombreEs =
    item?.exercise?.nameEs ||
    item?.exerciseName ||
    item?.nameEs ||
    item?.name ||
    'Ejercicio';
  const nombreEn =
    item?.exercise?.nameEn || item?.nameEn || item?.exerciseName || item?.name || nombreEs;
  const primaryMuscle =
    item?.exercise?.primaryMuscle ||
    item?.exercise?.primaryMuscleGroup ||
    item?.primaryMuscle ||
    item?.primaryMuscleGroup ||
    'General';
  const animationUrl =
    item?.exercise?.gifUrl ||
    item?.exercise?.animationUrl ||
    item?.exercise?.gifStoragePath ||
    item?.gifUrl ||
    item?.animationUrl ||
    item?.gifStoragePath ||
    null;

  const exercise = item?.exercise
    ? {
        ...item.exercise,
        nameEs: nombreEs,
        nameEn: nombreEn,
        primaryMuscle,
        animationUrl,
      }
    : {
        id: item?.exerciseId || id,
        nameEs: nombreEs,
        nameEn: nombreEn,
        primaryMuscle,
        animationUrl,
        whyBiomechanics: item?.whyNote || item?.whyBiomechanics || null,
        technicalCues: item?.technicalCues || item?.cue || null,
        esPrivado: Boolean(item?.esPrivado || item?.isPrivate),
      };

  const alternativeExercise = item?.alternativeExercise
    ? {
        ...item.alternativeExercise,
        nameEs:
          item.alternativeExercise.nameEs ||
          item.alternativeExercise.name ||
          item.alternativeExercise.exerciseName ||
          'Alternativa',
        nameEn:
          item.alternativeExercise.nameEn ||
          item.alternativeExercise.name ||
          item.alternativeExercise.nameEs ||
          'Alternative',
        primaryMuscle:
          item.alternativeExercise.primaryMuscle ||
          item.alternativeExercise.primaryMuscleGroup ||
          primaryMuscle,
        animationUrl:
          item.alternativeExercise.gifUrl ||
          item.alternativeExercise.animationUrl ||
          item.alternativeExercise.gifStoragePath ||
          null,
      }
    : null;

  return {
    ...item,
    id,
    sets: Number(item?.sets ?? item?.targetSets ?? 1) || 1,
    targetReps: item?.targetReps ?? item?.reps ?? '10',
    targetWeightKg: item?.targetWeightKg ?? item?.weight ?? item?.weightKg ?? 0,
    restSeconds: Number(item?.restSeconds ?? 90) || 90,
    exercise,
    alternativeExercise,
  };
}

export function ClienteEntrenoPagina() {
  const { slug } = useParams();
  const { idioma } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const { enLinea, encolarAccionOffline } = useOffline();
  const clienteUi = useClienteUiOpcional();
  useWakeLock(true);

  const [selectedDayId, setSelectedDayId] = useState(null);

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerEntrenoHoyCliente(
        selectedDayId ? { routineDayId: selectedDayId } : {},
        { signal },
      );
      return resp?.dato || null;
    },
    {
      claveDependencia: selectedDayId
        ? `client-workout-day-${selectedDayId}`
        : 'client-workout-today',
    },
  );

  // Flujo 2 sub-pantallas exclusivo: 'hub' | 'warmup' | 'workout'
  const [vistaEntreno, setVistaEntreno] = useState('hub');
  const [opcionHub, setOpcionHub] = useState('warmup');
  const [calentamientoCompletado, setCalentamientoCompletado] = useState(false);
  const [entrenoFinalizado, setEntrenoFinalizado] = useState(false);

  // Estado de ejecución Calentamiento
  const [warmupActivoId, setWarmupActivoId] = useState(null);
  const [warmupHechos, setWarmupHechos] = useState({});

  // Estado de ejecución Rutina Principal
  const [itemsOrdenados, setItemsOrdenados] = useState(null);
  const [activoId, setActivoId] = useState(null);
  const [usandoAlternativa, setUsandoAlternativa] = useState({});
  const [seriesRegistradas, setSeriesRegistradas] = useState({});
  const [pesosConfirmados, setPesosConfirmados] = useState({});
  const [mensajeGuardado, setMensajeGuardado] = useState(null);

  // Cápsula "¿Por qué? / Notas"
  const [mostrarPorque, setMostrarPorque] = useState(false);

  // Dock flotante de descanso
  const [timerAbierto, setTimerAbierto] = useState(false);
  const [timerSegundos, setTimerSegundos] = useState(90);
  const [timerEjercicioNombre, setTimerEjercicioNombre] = useState('');
  const [timerTick, setTimerTick] = useState(0);

  // Modal de peso rápido en 1 toque
  const [itemEditandoPeso, setItemEditandoPeso] = useState(null);
  const [pesoTemporal, setPesoTemporal] = useState(0);

  // Modal check-in de cierre
  const [modalCierreAbierto, setModalCierreAbierto] = useState(false);
  const [sensacionFisica, setSensacionFisica] = useState('good');
  const [atencionSala, setAtencionSala] = useState('clear');
  const [finalizando, setFinalizando] = useState(false);

  const listaCruda = Array.isArray(datos?.exercises)
    ? datos.exercises
    : Array.isArray(datos?.items)
      ? datos.items
      : [];
  const items = itemsOrdenados ?? listaCruda.map(normalizarEjercicioEntreno);

  const warmupCrudo =
    Array.isArray(datos?.warmup) && datos.warmup.length > 0
      ? datos.warmup
      : Array.isArray(datos?.warmupProtocol) && datos.warmupProtocol.length > 0
        ? datos.warmupProtocol
        : Array.isArray(datos?.day?.warmupProtocol) && datos.day.warmupProtocol.length > 0
          ? datos.day.warmupProtocol
          : WARMUP_POR_DEFECTO;
  const tieneWarmupPersonalizado = warmupCrudo !== WARMUP_POR_DEFECTO;
  const warmupItems = warmupCrudo.map(normalizarEjercicioWarmup);

  useEffect(() => {
    setItemsOrdenados(null);
  }, [datos]);

  const rutaInicio = slug ? `/g/${slug}/cliente/inicio` : '/cliente/inicio';
  const sessionId = datos?.activeSession?.id || datos?.routine?.id || 'ses-local';

  // Hidrata series completadas y pesos confirmados al recargar (backend + IndexedDB + localStorage)
  useEffect(() => {
    if (!datos || !sessionId) return undefined;
    let cancelado = false;

    const claveLocal = `sem_entreno_parcial_${sessionId}`;
    const seriesDesdeApi = {};
    const pesosDesdeApi = {};
    const logsApi = Array.isArray(datos?.loggedSets)
      ? datos.loggedSets
      : Array.isArray(datos?.activeSession?.setLogs)
        ? datos.activeSession.setLogs
        : [];
    for (const log of logsApi) {
      const idEj = log.routineExerciseId || log.routine_exercise_id || log.exerciseId || log.exercise_id;
      if (!idEj) continue;
      const numSerie = Number(log.setNumber ?? log.set_number ?? 0);
      if (numSerie > (seriesDesdeApi[idEj] || 0)) seriesDesdeApi[idEj] = numSerie;
      const pesoLog = log.weightKg ?? log.weight_kg;
      if (pesoLog !== undefined && pesoLog !== null) pesosDesdeApi[idEj] = Number(pesoLog);
    }

    (async () => {
      let guardado = null;
      try {
        guardado = await obtenerSesionActivaOffline(sessionId);
      } catch {
        guardado = null;
      }
      if (!guardado && typeof window !== 'undefined' && window.localStorage) {
        try {
          const raw = window.localStorage.getItem(claveLocal);
          if (raw) guardado = JSON.parse(raw);
        } catch {
          guardado = null;
        }
      }
      if (cancelado) return;

      const seriesCombinadas = {
        ...(guardado?.seriesRegistradas || {}),
        ...seriesDesdeApi,
      };
      const pesosCombinados = {
        ...(guardado?.pesosConfirmados || {}),
        ...pesosDesdeApi,
      };
      if (Object.keys(seriesCombinadas).length > 0) {
        setSeriesRegistradas((prev) => ({ ...seriesCombinadas, ...prev }));
      }
      if (Object.keys(pesosCombinados).length > 0) {
        setPesosConfirmados((prev) => ({ ...pesosCombinados, ...prev }));
      }
      if (guardado?.usandoAlternativa && Object.keys(guardado.usandoAlternativa).length > 0) {
        setUsandoAlternativa((prev) => ({ ...guardado.usandoAlternativa, ...prev }));
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [datos, sessionId]);

  const bloqueadoDiaCero =
    error?.codigo === 'MODO_DIA_CERO_BLOQUEADO' ||
    error?.status === 403 ||
    datos?.state === 'DAY_ZERO' ||
    datos?.appState === 'day_zero' ||
    datos?.status === 'ai_proposal' ||
    datos?.mesocycleStatus === 'ai_proposal';

  if (bloqueadoDiaCero) {
    return (
      <div
        data-testid="entreno-bloqueado-dia-cero"
        role="alert"
        className="flex min-h-[60vh] flex-col justify-center py-4"
      >
        <article className="flex flex-col gap-3.5 rounded-2xl border border-line bg-surface p-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-accent">
              <span aria-hidden="true">🔒</span>
              <span>{tf('cliente.diaCero.sello')}</span>
            </span>
          </div>

          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink/10 text-ink">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>

          <h1 className="sem-serif text-xl font-semibold leading-snug text-ink">
            {tf('cliente.diaCero.entrenoBloqueadoTitulo')}
          </h1>

          <p className="text-xs leading-relaxed text-muted">
            {tf('cliente.diaCero.entrenoBloqueadoDesc')}
          </p>

          <Link
            to={rutaInicio}
            className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-ink px-4 py-3 text-xs font-bold uppercase tracking-wider text-paper transition hover:bg-ink/90"
          >
            {tf('cliente.diaCero.volverInicio')}
          </Link>
        </article>
      </div>
    );
  }

  function abrirSubPantalla(modo) {
    setMostrarPorque(false);
    setVistaEntreno(modo);
  }

  function manejarTapTarjetaHub(tarjeta) {
    if (opcionHub === tarjeta) {
      abrirSubPantalla(tarjeta);
    } else {
      setOpcionHub(tarjeta);
    }
  }

  function completarCalentamiento() {
    setTimerAbierto(false);
    setCalentamientoCompletado(true);
    setOpcionHub('workout');
    setMostrarPorque(false);
    setVistaEntreno('hub');
    clienteUi?.mostrarToast(
      idioma === 'en'
        ? 'Warm-up done · Now tap Workout'
        : 'Calentamiento listo · Ahora toca Entrenamiento',
    );
  }

  function alternarWarmupHecho(itemId) {
    setWarmupActivoId(itemId);
    const marcadoAhora = !warmupHechos[itemId];
    const siguiente = { ...warmupHechos, [itemId]: marcadoAhora };
    setWarmupHechos(siguiente);

    const item = warmupItems.find((w) => w.id === itemId);
    if (marcadoAhora && item) {
      const enAlt = Boolean(usandoAlternativa[item.id] && item.alternativeExercise);
      const ejMostrado = enAlt ? item.alternativeExercise : item.exercise;
      const nombreEj =
        (idioma === 'en' ? ejMostrado?.nameEn : ejMostrado?.nameEs) ||
        ejMostrado?.nameEs ||
        item.nameEs ||
        (idioma === 'en' ? 'Warm-up' : 'Calentamiento');

      setTimerSegundos(Number(item.restSeconds ?? 30) || 30);
      setTimerEjercicioNombre(nombreEj);
      setTimerAbierto(true);
      setTimerTick((n) => n + 1);
    } else if (!marcadoAhora) {
      setTimerAbierto(false);
    }

    const todosListos =
      warmupItems.length > 0 && warmupItems.every((w) => Boolean(siguiente[w.id]));
    if (todosListos) {
      clienteUi?.mostrarToast(
        idioma === 'en'
          ? 'Warm-up complete! Ready to start your workout'
          : '¡Calentamiento completo! Ya puedes empezar el entreno',
      );
    }
  }

  async function moverOrden(indice, direccion) {
    const destino = indice + direccion;
    if (destino < 0 || destino >= items.length) return;
    const copia = [...items];
    const [movido] = copia.splice(indice, 1);
    copia.splice(destino, 0, movido);
    setItemsOrdenados(copia);

    const orderedItemIds = copia.map((it) => it.id);
    if (enLinea) {
      await reordenarEjerciciosSesionCliente(sessionId, orderedItemIds).catch(() => {});
    }
  }

  function alternarVariante(itemId) {
    const siguiente = !usandoAlternativa[itemId];
    setUsandoAlternativa((prev) => ({ ...prev, [itemId]: siguiente }));
    clienteUi?.mostrarToast(
      siguiente
        ? idioma === 'en'
          ? 'Switched to equivalent alternative'
          : 'Cambiado a ejercicio alternativo equivalente'
        : idioma === 'en'
          ? 'Restored primary exercise'
          : 'Restaurado al ejercicio principal',
    );
  }

  async function registrarSerie(item) {
    const actuales = seriesRegistradas[item.id] || 0;
    const numeroSerie = actuales + 1;
    const peso = Number(pesosConfirmados[item.id] ?? item.targetWeightKg ?? 0);

    const enAlt = Boolean(usandoAlternativa[item.id] && item.alternativeExercise);
    const ejMostrado = enAlt ? item.alternativeExercise : item.exercise;
    const nombreEj =
      (idioma === 'en' ? ejMostrado?.nameEn : ejMostrado?.nameEs) ||
      ejMostrado?.nameEs ||
      'Ejercicio';

    const log = {
      dayItemId: item.id,
      setNumber: numeroSerie,
      completedReps: Number(item.targetReps) || 10,
      confirmedWeightKg: peso,
      usedAlternative: enAlt,
      loggedAt: new Date().toISOString(),
    };

    const nuevoMapa = { ...seriesRegistradas, [item.id]: numeroSerie };
    setSeriesRegistradas(nuevoMapa);
    setActivoId(item.id);

    setTimerSegundos(item.restSeconds || 90);
    setTimerEjercicioNombre(nombreEj);
    setTimerAbierto(true);
    setTimerTick((n) => n + 1);

    const estadoParcial = {
      id: sessionId,
      dayId: datos?.day?.id || datos?.routine?.id || 'dia-hoy',
      seriesRegistradas: nuevoMapa,
      pesosConfirmados,
      usandoAlternativa,
      ultimoLog: log,
    };
    await guardarSesionActivaOffline(estadoParcial);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(`sem_entreno_parcial_${sessionId}`, JSON.stringify(estadoParcial));
      } catch {
        // Sin espacio en localStorage
      }
    }

    if (!enLinea) {
      await encolarAccionOffline({
        endpoint: `/api/v1/client/workouts/sessions/${sessionId}/sets`,
        method: 'POST',
        payload: { logs: [log] },
      });
      setMensajeGuardado(tf('cliente.entreno.guardadoOffline'));
      return;
    }

    try {
      await registrarSeriesCliente(sessionId, [log]);
      setMensajeGuardado(tf('cliente.entreno.serieCompletada'));
    } catch {
      await encolarAccionOffline({
        endpoint: `/api/v1/client/workouts/sessions/${sessionId}/sets`,
        method: 'POST',
        payload: { logs: [log] },
      });
      setMensajeGuardado(tf('cliente.entreno.guardadoOffline'));
    }
  }

  async function manejarFinalizarEntrenamiento() {
    setFinalizando(true);
    const payload = {
      physicalFeel: sensacionFisica,
      floorSupportRating: atencionSala,
      completedAt: new Date().toISOString(),
    };
    try {
      if (enLinea) {
        await finalizarSesionCliente(sessionId, payload).catch(() => {});
      } else {
        await encolarAccionOffline({
          endpoint: `/api/v1/client/workouts/sessions/${sessionId}/finish`,
          method: 'POST',
          payload,
        });
      }
      setModalCierreAbierto(false);
      setTimerAbierto(false);
      setEntrenoFinalizado(true);
      setVistaEntreno('hub');
      setMensajeGuardado(tf('cliente.entreno.sesionFinalizada'));
      clienteUi?.mostrarToast(tf('cliente.entreno.sesionFinalizada'));
    } finally {
      setFinalizando(false);
    }
  }

  const esWarmup = vistaEntreno === 'warmup';
  const listaActiva = esWarmup ? warmupItems : items;
  const idActivoEfectivo = esWarmup
    ? (warmupActivoId ?? warmupItems[0]?.id ?? null)
    : (activoId ?? items[0]?.id ?? null);
  const itemActivo =
    listaActiva.find((it) => it.id === idActivoEfectivo) || listaActiva[0] || null;

  const enAlternativaActiva = Boolean(
    itemActivo && usandoAlternativa[itemActivo.id] && itemActivo.alternativeExercise,
  );
  const ejercicioActivoMostrado = itemActivo
    ? enAlternativaActiva
      ? itemActivo.alternativeExercise
      : itemActivo.exercise
    : null;
  const nombreActivo =
    (idioma === 'en' ? ejercicioActivoMostrado?.nameEn : ejercicioActivoMostrado?.nameEs) ||
    ejercicioActivoMostrado?.nameEs ||
    '';
  const pesoActivo = itemActivo
    ? Number(pesosConfirmados[itemActivo.id] ?? itemActivo.targetWeightKg ?? 0)
    : 0;
  const cueActivo =
    (idioma === 'en'
      ? ejercicioActivoMostrado?.technicalCuesEn
      : ejercicioActivoMostrado?.technicalCues) ||
    ejercicioActivoMostrado?.technicalCues ||
    itemActivo?.cue ||
    null;
  const explicacionBiomecanica =
    (idioma === 'en'
      ? ejercicioActivoMostrado?.whyBiomechanicsEn
      : ejercicioActivoMostrado?.whyBiomechanics) ||
    ejercicioActivoMostrado?.whyBiomechanics ||
    itemActivo?.whyNote ||
    cueActivo ||
    (idioma === 'en'
      ? 'Prescribed for your body levers and joint comfort. Control the eccentric phase.'
      : 'Prescrito según tus palancas corporales y comodidad articular. Controla la bajada.');

  const privadosNoFocados = !esWarmup
    ? items.filter((it) => {
        if (it.id === itemActivo?.id) return false;
        const ej =
          usandoAlternativa[it.id] && it.alternativeExercise
            ? it.alternativeExercise
            : it.exercise;
        const esPriv = Boolean(ej?.esPrivado || ej?.isPrivate || ej?.visibility === 'private_only');
        const tieneUrl = Boolean(ej?.gifUrl || ej?.animationUrl || ej?.gifStoragePath);
        return esPriv && !tieneUrl;
      })
    : [];

  const diasMesociclo = Array.isArray(datos?.days) ? datos.days : [];
  const diaActivoId = datos?.routineDayId || selectedDayId || diasMesociclo[0]?.id || null;
  const diaSugeridoId =
    datos?.suggestedDayId || diasMesociclo.find((d) => d.isSuggestedToday)?.id || null;
  const diaSeleccionadoMeta = diasMesociclo.find((d) => d.id === diaActivoId) || null;

  function manejarSeleccionDia(diaId) {
    if (!diaId || diaId === diaActivoId) return;
    setSelectedDayId(diaId);
    setTimerAbierto(false);
    setItemsOrdenados(null);
    setActivoId(null);
    setWarmupActivoId(null);
    setWarmupHechos({});
    setCalentamientoCompletado(false);
    setEntrenoFinalizado(false);
    setSeriesRegistradas({});
    setPesosConfirmados({});
    setUsandoAlternativa({});
    setMensajeGuardado(null);
    setMostrarPorque(false);
  }

  const etiquetaDia =
    datos?.day?.label ||
    (diaSeleccionadoMeta
      ? `${diaSeleccionadoMeta.label}${
          diaSeleccionadoMeta.title &&
          diaSeleccionadoMeta.title.toLowerCase() !== diaSeleccionadoMeta.label.toLowerCase()
            ? ` · ${diaSeleccionadoMeta.title}`
            : ''
        }`
      : null) ||
    datos?.dayTitle ||
    datos?.routine?.title ||
    datos?.routine?.name ||
    datos?.mesocycle?.title ||
    (idioma === 'en' ? 'Main routine' : 'Rutina principal');

  const etiquetaWarmupSub = tieneWarmupPersonalizado
    ? idioma === 'en'
      ? `${warmupItems.length} exercises · 5 min · Mobility & activation`
      : `${warmupItems.length} ejercicios · 5 min · Movilidad y activación`
    : idioma === 'en'
      ? '3 exercises · 5 min · Hip mobility & activation'
      : '3 ejercicios · 5 min · Movilidad de cadera y activación';

  const etiquetaWorkoutSub = `${etiquetaDia} · ${items.length} ${
    idioma === 'en' ? 'exercises' : 'ejercicios'
  }`;

  const tieneRepesLargas = listaActiva.some(
    (it) => String(it?.targetReps ?? '').trim().length > 5,
  );
  const anchoColPeso = esWarmup ? '46px' : '50px';
  const anchoColRepes = tieneRepesLargas ? '74px' : '50px';
  const gridColsTabla = `minmax(0, 1fr) 36px ${anchoColPeso} ${anchoColRepes} 34px`;

  const textoBotonContinuar =
    opcionHub === 'warmup'
      ? calentamientoCompletado
        ? idioma === 'en'
          ? 'Re-enter · Warm-up'
          : 'Volver a entrar · Calentamiento'
        : idioma === 'en'
          ? 'Continue · Warm-up'
          : 'Continuar · Calentamiento'
      : idioma === 'en'
        ? 'Continue · Workout'
        : 'Continuar · Entrenamiento';

  return (
    <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
      <div
        data-testid="entreno-contenedor"
        className={`flex min-h-full flex-col gap-3 transition-[padding] duration-200 ${
          timerAbierto ? 'pb-52 scroll-pb-52' : 'pb-6'
        }`}
      >
        {diasMesociclo.length > 0 ? (
          <nav
            aria-label={idioma === 'en' ? 'Mesocycle days' : 'Días del mesociclo'}
            className="-mx-1 px-1"
          >
            <div
              role="tablist"
              aria-label={idioma === 'en' ? 'Select workout day' : 'Seleccionar día de entreno'}
              className="flex items-center gap-1.5 overflow-x-auto pb-1"
            >
              {diasMesociclo.map((dia, idx) => {
                const esSeleccionado = dia.id === diaActivoId;
                const esHoy = Boolean(dia.isSuggestedToday || (diaSugeridoId && dia.id === diaSugeridoId));
                const etiqueta =
                  dia.label || `${idioma === 'en' ? 'Day' : 'Día'} ${dia.dayIndex || idx + 1}`;
                return (
                  <button
                    key={dia.id || `day-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={esSeleccionado}
                    onClick={() => manejarSeleccionDia(dia.id)}
                    className={`flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      esSeleccionado
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line bg-surface text-ink hover:border-ink/40'
                    }`}
                  >
                    <span>{etiqueta}</span>
                    {esHoy ? (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                          esSeleccionado
                            ? 'bg-accent text-paper'
                            : 'bg-accent/12 text-accent'
                        }`}
                      >
                        {idioma === 'en' ? 'Today' : 'Toca hoy'}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </nav>
        ) : null}
        {vistaEntreno === 'hub' ? (
          /* SUB-PANTALLA 1: HUB PREVIO (EXCLUSIVO — SIN VISOR NI TABLA DEBAJO) */
          <section
            id="entrenoHubView"
            data-testid="entreno-hub-view"
            aria-label={idioma === 'en' ? 'Pre-workout hub' : 'Selección previa de entreno'}
            className="flex flex-1 flex-col justify-between gap-4 pt-1 pb-2"
          >
            <h1 className="sr-only">{etiquetaDia}</h1>

            <div className="flex flex-col gap-5 pt-1">
              {/* Bocadillo oscuro superior (.hub-callout) */}
              <div className="relative rounded-2xl bg-ink px-4 py-3.5 text-center text-paper">
                <p className="sem-serif text-base font-semibold leading-snug">
                  {idioma === 'en'
                    ? 'Important: do not skip your warm-up to prevent injuries'
                    : 'Importante no saltarse el calentamiento para evitar lesiones'}
                </p>
                <span
                  aria-hidden="true"
                  className="absolute -bottom-2 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[9px] border-t-[9px] border-x-transparent border-t-ink"
                />
              </div>

              {mensajeGuardado ? (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-olive/40 bg-olive/10 px-3.5 py-2 text-xs font-medium text-ink"
                >
                  {mensajeGuardado}
                </p>
              ) : null}

              {/* Tarjeta 1: ¿Empezar el calentamiento? */}
              <button
                type="button"
                id="hubCardWarmup"
                aria-pressed={opcionHub === 'warmup'}
                onClick={() => manejarTapTarjetaHub('warmup')}
                className={`hub-choice-card flex w-full cursor-pointer items-center gap-4 rounded-[18px] border-[1.5px] p-[18px] text-left transition active:scale-[0.985] ${
                  calentamientoCompletado
                    ? 'bg-[#D9D6CA] opacity-75 hover:opacity-90'
                    : 'bg-surface'
                } ${
                  opcionHub === 'warmup'
                    ? 'border-accent shadow-[0_6px_20px_rgba(37,37,32,0.08)]'
                    : calentamientoCompletado
                      ? 'border-[#B9B6A8]'
                      : 'border-line'
                }`}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
                  <svg
                    width="26"
                    height="26"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 2.5c1.8 3.2 5.5 5.4 5.5 10a5.5 5.5 0 1 1-11 0c0-2.1.9-3.9 2.2-5.3.2 1.7 1.2 2.8 2.3 3.1-.3-2.5.1-5.1 1-7.8Z" />
                  </svg>
                </div>

                <div className="min-w-0 flex-1">
                  <span className="sem-serif block text-lg font-semibold text-ink">
                    {idioma === 'en' ? 'Start warm-up?' : '¿Empezar el calentamiento?'}
                  </span>
                  <p className="mt-1 text-xs text-muted">{etiquetaWarmupSub}</p>
                  {calentamientoCompletado ? (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-olive/18 px-2.5 py-0.5 text-xs font-semibold text-olive">
                      {idioma === 'en'
                        ? '✓ Completed · Tap to re-enter'
                        : '✓ Realizado · Toca si deseas volver a entrar'}
                    </span>
                  ) : null}
                </div>
              </button>

              {/* Tarjeta 2: ¿Empezar entrenamiento? */}
              <button
                type="button"
                id="hubCardWorkout"
                aria-pressed={opcionHub === 'workout'}
                onClick={() => manejarTapTarjetaHub('workout')}
                className={`hub-choice-card flex w-full cursor-pointer items-center gap-4 rounded-[18px] border-[1.5px] bg-surface p-[18px] text-left transition active:scale-[0.985] ${
                  opcionHub === 'workout'
                    ? 'border-accent shadow-[0_6px_20px_rgba(37,37,32,0.08)]'
                    : 'border-line'
                }`}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ink/10 text-ink">
                  <svg
                    width="26"
                    height="26"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
                  </svg>
                </div>

                <div className="min-w-0 flex-1">
                  <span className="sem-serif block text-lg font-semibold text-ink">
                    {idioma === 'en' ? 'Start workout?' : '¿Empezar entrenamiento?'}
                  </span>
                  <p className="mt-1 text-xs text-muted">{etiquetaWorkoutSub}</p>
                  {items.length === 0 ? (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber/40 bg-amber/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4D12]">
                      {idioma === 'en' ? 'Pending assignment' : 'Pendiente de asignación'}
                    </span>
                  ) : null}
                  {entrenoFinalizado ? (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-olive/18 px-2.5 py-0.5 text-xs font-semibold text-olive">
                      {idioma === 'en' ? '✓ Workout logged today' : '✓ Entreno registrado hoy'}
                    </span>
                  ) : null}
                </div>
              </button>
            </div>

            {/* Botón inferior Continuar */}
            <div className="pt-4">
              <button
                type="button"
                id="btnHubContinue"
                onClick={() => abrirSubPantalla(opcionHub)}
                className={`min-h-[44px] w-full cursor-pointer rounded-xl px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-paper transition ${
                  opcionHub === 'workout' && calentamientoCompletado
                    ? 'bg-accent hover:bg-[#8E251D]'
                    : 'bg-ink hover:bg-ink/90'
                }`}
              >
                {textoBotonContinuar}
              </button>
            </div>
          </section>
        ) : (
          /* SUB-PANTALLA 2: EJECUCIÓN (WARMUP o WORKOUT) */
          <section
            id="entrenoActiveView"
            data-testid={esWarmup ? 'entreno-warmup-view' : 'entreno-workout-view'}
            aria-label={
              esWarmup
                ? idioma === 'en'
                  ? 'Warm-up execution'
                  : 'Ejecución de calentamiento'
                : idioma === 'en'
                  ? 'Workout execution'
                  : 'Ejecución de entrenamiento'
            }
            className="flex flex-col gap-3"
          >
            {/* Barra superior compacta: ← Volver + badge */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                id="btnBackToHub"
                onClick={() => {
                  setTimerAbierto(false);
                  setVistaEntreno('hub');
                }}
                className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:border-ink/40"
              >
                {idioma === 'en' ? '← Back' : '← Volver'}
              </button>
              <span className="truncate rounded-full bg-accent/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-accent">
                {esWarmup
                  ? idioma === 'en'
                    ? 'Warm-up · Pre-workout'
                    : 'Calentamiento · Pre-entreno'
                  : `${idioma === 'en' ? 'Workout' : 'Entrenamiento'} · ${
                      datos?.day?.label || (idioma === 'en' ? 'Today' : 'Hoy')
                    }`}
              </span>
            </div>

            {mensajeGuardado ? (
              <p
                role="status"
                aria-live="polite"
                className="rounded-xl border border-olive/40 bg-olive/10 px-3.5 py-2 text-xs font-medium text-ink"
              >
                {mensajeGuardado}
              </p>
            ) : null}

            {!esWarmup && items.length === 0 ? (
              <div
                data-testid="entreno-vacio-card"
                className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-amber/40 bg-amber/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4D12]">
                    {idioma === 'en' ? 'Pending assignment' : 'Pendiente de asignación'}
                  </span>
                </div>
                <h1 className="sem-serif text-lg font-semibold text-ink">
                  {idioma === 'en'
                    ? 'Your routine is being prepared'
                    : 'Tu rutina principal está en preparación'}
                </h1>
                <p className="text-xs leading-relaxed text-muted">
                  {idioma === 'en'
                    ? 'No exercises are assigned to this block yet. You can return to the selector or call your floor trainer.'
                    : 'Aún no hay ejercicios programados para este bloque. Puedes volver al selector o llamar a tu entrenador en sala.'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setVistaEntreno('hub')}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-line bg-paper px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-ink/40"
                  >
                    {idioma === 'en' ? '← Back to selector' : '← Volver al selector'}
                  </button>
                  <BotonLlamarEntrenador
                    compacto
                    sessionId={sessionId}
                    contextLabel={etiquetaDia}
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Visor Anatómico (GIF real de Supabase si existe animationUrl/gifUrl, o SVG Wabi-Sabi) */}
                {ejercicioActivoMostrado ? (
                  <VisorAnatomico ejercicio={ejercicioActivoMostrado} isActive />
                ) : null}

                {/* Divisor fino editorial */}
                <div className="h-px w-full bg-line" />

                {/* Título y cue del ejercicio activo */}
                {itemActivo ? (
                  <div className="space-y-2">
                    <div className="min-w-0">
                      <h1 className="sem-serif text-xl font-semibold leading-tight text-ink">
                        {nombreActivo}
                      </h1>
                      <p className="sem-tabular mt-0.5 text-xs text-muted">
                        {esWarmup
                          ? `${itemActivo.sets} × ${itemActivo.targetReps}`
                          : `${itemActivo.sets} × ${itemActivo.targetReps} · ${pesoActivo} kg`}
                      </p>
                      {cueActivo ? (
                        <p className="mt-1 text-xs leading-relaxed text-muted">{cueActivo}</p>
                      ) : null}
                    </div>

                    {enAlternativaActiva ? (
                      <div className="flex items-center justify-between rounded-lg bg-olive/15 px-3 py-1.5 text-xs text-olive">
                        <span className="font-semibold">
                          {idioma === 'en'
                            ? '✓ Using equivalent alternative'
                            : '✓ Usando alternativo equivalente'}
                        </span>
                        <button
                          type="button"
                          onClick={() => alternarVariante(itemActivo.id)}
                          className="cursor-pointer font-semibold underline"
                        >
                          {idioma === 'en' ? 'Restore' : 'Restaurar'}
                        </button>
                      </div>
                    ) : null}

                    {/* 3 Botones Pill (Llamar al entrenador | Reemplazar | ¿Por qué? / Notas) */}
                    <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 pt-0.5">
                      <BotonLlamarEntrenador
                        compacto
                        sessionId={sessionId}
                        contextLabel={nombreActivo}
                      />

                      {!esWarmup || itemActivo.alternativeExercise ? (
                        <button
                          type="button"
                          disabled={!itemActivo.alternativeExercise}
                          onClick={() => alternarVariante(itemActivo.id)}
                          aria-label={
                            enAlternativaActiva
                              ? tf('cliente.entreno.volverPrincipal')
                              : tf('cliente.entreno.usarAlternativa')
                          }
                          className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-line bg-surface px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-ink transition hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <svg
                            className="shrink-0"
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M17 2l4 4-4 4" />
                            <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                            <path d="M7 22l-4-4 4-4" />
                            <path d="M21 13v1a4 4 0 0 1-4 4H3" />
                          </svg>
                          <span className="truncate">
                            {enAlternativaActiva
                              ? idioma === 'en'
                                ? 'Restore'
                                : 'Restaurar'
                              : idioma === 'en'
                                ? 'Replace'
                                : 'Reemplazar'}
                          </span>
                        </button>
                      ) : (
                        <span
                          data-testid="warmup-sin-alternativa"
                          className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-full border border-dashed border-line bg-paper/75 px-2.5 py-1.5 text-center text-[11px] font-medium text-muted"
                        >
                          {idioma === 'en'
                            ? 'Base mobility · No swap'
                            : 'Movilidad base · Sin reemplazo'}
                        </span>
                      )}

                      <button
                        type="button"
                        aria-expanded={mostrarPorque}
                        onClick={() => setMostrarPorque((v) => !v)}
                        className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 py-2 text-xs font-semibold whitespace-nowrap text-ink transition hover:border-ink/40"
                      >
                        <svg
                          className="shrink-0"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                        <span>{idioma === 'en' ? 'Why? / Notes' : '¿Por qué? / Notas'}</span>
                      </button>
                    </div>

                    {mostrarPorque ? (
                      <div className="rounded-xl border-l-4 border-accent bg-surface p-3 text-xs leading-relaxed text-ink">
                        <strong className="mb-1 block text-accent">
                          {idioma === 'en'
                            ? 'Biomechanical rationale'
                            : 'Por qué este ejercicio'}
                        </strong>
                        <p className="text-muted">{explicacionBiomecanica}</p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Tabla interactiva de ejercicios */}
                <div className="pt-1">
                  <div
                    className="grid items-center gap-1 px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted"
                    style={{ gridTemplateColumns: gridColsTabla }}
                  >
                    <span>{idioma === 'en' ? 'Exercise' : 'Ejercicio'}</span>
                    <span className="text-center">{idioma === 'en' ? 'Sets' : 'Serie'}</span>
                    <span className="text-center">
                      {esWarmup ? (idioma === 'en' ? 'Load' : 'Peso') : 'KG'}
                    </span>
                    <span className="text-center">{idioma === 'en' ? 'Reps' : 'Repes'}</span>
                    <span className="sr-only">{idioma === 'en' ? 'Done' : 'Hecho'}</span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {listaActiva.map((item, indice) => {
                      const esActivo = itemActivo?.id === item.id;
                      const enAlt = Boolean(
                        usandoAlternativa[item.id] && item.alternativeExercise,
                      );
                      const ejMostrado = enAlt ? item.alternativeExercise : item.exercise;
                      const nombreEj =
                        (idioma === 'en' ? ejMostrado?.nameEn : ejMostrado?.nameEs) ||
                        ejMostrado?.nameEs ||
                        item.nameEs ||
                        'Ejercicio';
                      const pesoMostrado = Number(
                        pesosConfirmados[item.id] ?? item.targetWeightKg ?? 0,
                      );
                      const seriesHechas = seriesRegistradas[item.id] || 0;
                      const warmupMarcado = Boolean(warmupHechos[item.id]);
                      const marcado = esWarmup ? warmupMarcado : seriesHechas > 0;
                      const textoRepes = String(item.targetReps ?? '—');
                      const esRepesLargo = textoRepes.trim().length > 5;

                      return (
                        <div
                          key={item.id}
                          className={`ex-table-row grid items-center gap-1 rounded-xl border py-2 pr-1.5 pl-2 transition ${
                            esActivo
                              ? 'is-selected border-line border-l-[3.5px] border-l-accent bg-surface shadow-[0_3px_10px_rgba(37,37,32,0.06)]'
                              : 'border-transparent border-l-[3.5px] border-l-transparent hover:bg-surface/60'
                          }`}
                          style={{ gridTemplateColumns: gridColsTabla }}
                        >
                          <div className="min-w-0 pr-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                esWarmup ? setWarmupActivoId(item.id) : setActivoId(item.id)
                              }
                              aria-pressed={esActivo}
                              className={`line-clamp-2 w-full cursor-pointer break-words text-left text-[13px] leading-snug ${
                                esActivo
                                  ? 'font-bold text-ink'
                                  : 'font-medium text-muted hover:text-ink'
                              }`}
                            >
                              {nombreEj}
                            </button>

                            {!esWarmup ? (
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="sem-tabular text-[10px] text-muted">
                                  {seriesHechas}/{item.sets}
                                </span>
                                <button
                                  type="button"
                                  disabled={indice === 0}
                                  onClick={() => moverOrden(indice, -1)}
                                  aria-label={`${tf('cliente.entreno.subirOrden')} #${indice + 1}`}
                                  className="cursor-pointer rounded border border-line bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink disabled:opacity-40"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={indice === listaActiva.length - 1}
                                  onClick={() => moverOrden(indice, 1)}
                                  aria-label={`${tf('cliente.entreno.bajarOrden')} #${indice + 1}`}
                                  className="cursor-pointer rounded border border-line bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink disabled:opacity-40"
                                >
                                  ↓
                                </button>
                              </div>
                            ) : null}
                          </div>

                          <div
                            className={`ex-cell-box ex-cell-readonly sem-tabular flex h-8 items-center justify-center rounded-md px-1 text-xs font-medium ${
                              esActivo ? 'bg-[#ECEAE0]/75 text-ink/85' : 'bg-paper/65 text-muted'
                            }`}
                          >
                            {item.sets}
                          </div>

                          {esWarmup ? (
                            <div
                              className={`ex-cell-box ex-cell-readonly flex h-8 items-center justify-center rounded-md px-1 text-[11px] font-medium whitespace-nowrap ${
                                esActivo ? 'bg-[#ECEAE0]/75 text-ink/85' : 'bg-paper/65 text-muted'
                              }`}
                            >
                              {idioma === 'en' ? 'Bodywt' : 'Libre'}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setItemEditandoPeso(item);
                                setPesoTemporal(pesoMostrado);
                              }}
                              aria-label={`${tf('cliente.entreno.pesoConfirmado')} #${indice + 1}: ${pesoMostrado} kg`}
                              className={`ex-cell-box ex-cell-editable sem-tabular flex h-8 cursor-pointer items-center justify-center rounded-lg border-[1.5px] px-1 text-xs font-bold underline decoration-accent/55 decoration-dotted underline-offset-2 shadow-[0_1px_2px_rgba(37,37,32,0.08)] transition hover:border-accent ${
                                esActivo
                                  ? 'border-accent/55 bg-paper text-ink'
                                  : 'border-ink/25 bg-surface text-ink'
                              }`}
                            >
                              {pesoMostrado > 0
                                ? pesoMostrado
                                : idioma === 'en'
                                  ? 'Free'
                                  : 'Libre'}
                            </button>
                          )}

                          <div
                            className={`ex-cell-box ex-cell-readonly sem-tabular flex h-8 items-center justify-center rounded-md px-1.5 font-medium whitespace-nowrap ${
                              esRepesLargo ? 'text-[11px]' : 'text-xs'
                            } ${
                              esActivo ? 'bg-[#ECEAE0]/75 text-ink/85' : 'bg-paper/65 text-muted'
                            }`}
                          >
                            {textoRepes}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              esWarmup ? alternarWarmupHecho(item.id) : registrarSerie(item)
                            }
                            aria-pressed={esWarmup ? warmupMarcado : undefined}
                            aria-label={
                              esWarmup
                                ? `${idioma === 'en' ? 'Mark warm-up done' : 'Marcar calentamiento'} #${indice + 1}: ${nombreEj}`
                                : `${tf('cliente.entreno.marcarSerie')} #${indice + 1}`
                            }
                            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-[1.5px] transition active:scale-90 ${
                              marcado
                                ? 'border-olive bg-olive text-paper'
                                : 'border-line bg-paper text-muted hover:border-olive/60'
                            }`}
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Respaldo para ejercicios privados sin animación oficial fuera del foco actual */}
                {privadosNoFocados.length > 0 ? (
                  <div className="space-y-3 pt-1">
                    {privadosNoFocados.map((privItem) => {
                      const ej =
                        usandoAlternativa[privItem.id] && privItem.alternativeExercise
                          ? privItem.alternativeExercise
                          : privItem.exercise;
                      return <TarjetaRespaldoPrivado key={`priv-${privItem.id}`} ejercicio={ej} />;
                    })}
                  </div>
                ) : null}

                {/* Botón inferior contextual */}
                <div className="pt-2">
                  {esWarmup ? (
                    <button
                      type="button"
                      onClick={completarCalentamiento}
                      className="min-h-[44px] w-full cursor-pointer rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-paper transition hover:bg-[#8E251D]"
                    >
                      {idioma === 'en' ? '✓ Complete warm-up' : '✓ Completar calentamiento'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModalCierreAbierto(true)}
                      className="min-h-[44px] w-full cursor-pointer rounded-xl border border-ink bg-surface px-4 py-3 text-sm font-semibold text-ink transition hover:bg-ink hover:text-paper"
                    >
                      {idioma === 'en' ? 'Finish workout' : 'Finalizar entrenamiento'}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* Dock flotante oscuro de Temporizador de Descanso (aparece al marcar ✓) */}
        <TimerDescanso
          dockFlotante
          abierto={timerAbierto}
          autoIniciar
          triggerTick={timerTick}
          segundosIniciales={timerSegundos}
          ejercicioNombre={timerEjercicioNombre}
          onCerrar={() => setTimerAbierto(false)}
        />

        {/* Modal sem-dialog para ajustar peso ejecutado en 1 toque */}
        <ModalClienteSem
          abierto={Boolean(itemEditandoPeso)}
          onCerrar={() => setItemEditandoPeso(null)}
          eyebrow={idioma === 'en' ? 'Log weight used' : 'Registrar peso usado'}
          titulo={(() => {
            const ejModal =
              itemEditandoPeso &&
              usandoAlternativa[itemEditandoPeso.id] &&
              itemEditandoPeso.alternativeExercise
                ? itemEditandoPeso.alternativeExercise
                : itemEditandoPeso?.exercise || itemEditandoPeso;
            return (
              (idioma === 'en'
                ? ejModal?.nameEn || ejModal?.nameEs
                : ejModal?.nameEs || ejModal?.nameEn) || tf('cliente.entreno.pesoConfirmado')
            );
          })()}
        >
          <div className="flex flex-col gap-4 text-center">
            <div className="flex items-center justify-center gap-4 py-1">
              <button
                type="button"
                onClick={() => setPesoTemporal((p) => Math.max(0, Number(p) - 2.5))}
                aria-label={idioma === 'en' ? 'Decrease 2.5 kg' : 'Restar 2.5 kg'}
                className="h-11 w-11 cursor-pointer rounded-xl border border-line bg-paper text-lg font-bold text-ink"
              >
                −
              </button>
              <span className="sem-serif sem-tabular text-3xl font-semibold text-ink">
                {pesoTemporal > 0
                  ? `${pesoTemporal} kg`
                  : idioma === 'en'
                    ? 'Bodyweight'
                    : 'Peso libre'}
              </span>
              <button
                type="button"
                onClick={() => setPesoTemporal((p) => Number(p) + 2.5)}
                aria-label={idioma === 'en' ? 'Increase 2.5 kg' : 'Sumar 2.5 kg'}
                className="h-11 w-11 cursor-pointer rounded-xl border border-line bg-paper text-lg font-bold text-ink"
              >
                +
              </button>
            </div>

            <div className="flex gap-2">
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={() => setItemEditandoPeso(null)}
                className="flex-1"
              >
                {idioma === 'en' ? 'Cancel' : 'Cancelar'}
              </Boton>
              <Boton
                variante="primario"
                tamano="sm"
                onClick={() => {
                  if (itemEditandoPeso) {
                    const nuevosPesos = {
                      ...pesosConfirmados,
                      [itemEditandoPeso.id]: pesoTemporal,
                    };
                    setPesosConfirmados(nuevosPesos);
                    const estadoParcial = {
                      id: sessionId,
                      dayId: datos?.day?.id || datos?.routine?.id || 'dia-hoy',
                      seriesRegistradas,
                      pesosConfirmados: nuevosPesos,
                      usandoAlternativa,
                    };
                    guardarSesionActivaOffline(estadoParcial).catch(() => {});
                    if (typeof window !== 'undefined' && window.localStorage) {
                      try {
                        window.localStorage.setItem(
                          `sem_entreno_parcial_${sessionId}`,
                          JSON.stringify(estadoParcial),
                        );
                      } catch {
                        // Sin espacio en localStorage
                      }
                    }
                  }
                  setItemEditandoPeso(null);
                }}
                className="flex-1"
              >
                {idioma === 'en' ? 'Save weight' : 'Guardar peso'}
              </Boton>
            </div>
          </div>
        </ModalClienteSem>

        {/* Modal sem-dialog Check-in de cierre */}
        <ModalClienteSem
          abierto={modalCierreAbierto}
          onCerrar={() => setModalCierreAbierto(false)}
          eyebrow={idioma === 'en' ? 'Session check-out' : 'Cierre de sesión'}
          eyebrowTono="oliva"
          titulo={idioma === 'en' ? 'Great work today!' : '¡Bien hecho hoy!'}
        >
          <div className="flex flex-col gap-3.5">
            <div>
              <p className="text-xs font-semibold text-ink">
                {idioma === 'en' ? 'A) Physical feel' : 'A) Sensación física'}{' '}
                <span className="font-normal text-muted">
                  {idioma === 'en' ? '(Visible to your trainer)' : '(Lo ve tu entrenador)'}
                </span>
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  { id: 'smooth', es: 'Fluida', en: 'Smooth' },
                  { id: 'good', es: 'Exigente bien', en: 'Challenging' },
                  { id: 'pain', es: 'Molestia', en: 'Discomfort' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={sensacionFisica === opt.id}
                    onClick={() => setSensacionFisica(opt.id)}
                    className={`min-h-[40px] cursor-pointer rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                      sensacionFisica === opt.id
                        ? 'border-olive bg-olive text-paper'
                        : 'border-line bg-paper text-ink'
                    }`}
                  >
                    {idioma === 'en' ? opt.en : opt.es}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-line pt-2.5">
              <p className="text-xs font-semibold text-ink">
                {idioma === 'en' ? 'B) Floor support' : 'B) Atención en sala'}{' '}
                <span className="font-normal text-muted">
                  {idioma === 'en' ? '(100% anonymous)' : '(100 % anónima)'}
                </span>
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {[
                  { id: 'clear', es: 'Atención clara', en: 'Clear support' },
                  { id: 'low', es: 'Poca disponibilidad', en: 'Low availability' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={atencionSala === opt.id}
                    onClick={() => setAtencionSala(opt.id)}
                    className={`min-h-[40px] cursor-pointer rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                      atencionSala === opt.id
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line bg-paper text-ink'
                    }`}
                  >
                    {idioma === 'en' ? opt.en : opt.es}
                  </button>
                ))}
              </div>
            </div>

            <Boton
              variante="primario"
              cargando={finalizando}
              onClick={manejarFinalizarEntrenamiento}
              className="w-full"
            >
              {idioma === 'en' ? 'Save & finish' : 'Guardar y finalizar'}
            </Boton>
          </div>
        </ModalClienteSem>
      </div>
    </EstadoVista>
  );
}

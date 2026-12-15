import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { precargarConsultaApi } from '../../hooks/useConsultaApi.js';
import { CopilotoIaPanel } from '../../componentes/entrenador/CopilotoIaPanel.jsx';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { ModalAnadirDia } from '../../componentes/entrenador/ModalAnadirDia.jsx';
import { ModalCatalogoEjercicios } from '../../componentes/entrenador/ModalCatalogoEjercicios.jsx';
import { ModalImportarExcel } from '../../componentes/entrenador/ModalImportarExcel.jsx';
import { ModalNuevoMesociclo } from '../../componentes/entrenador/ModalNuevoMesociclo.jsx';
import {
  IconoCandadoWabiSabi,
  MediaAnatomicaMini,
} from '../../componentes/entrenador/SvgAnatomicoMini.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta, solicitarApi } from '../../servicios/apiCliente.js';
import {
  actualizarDiaMesociclo,
  aprobarMesociclo,
  buscarEjerciciosCatalogo,
  descartarMesociclo,
  listarClientesEntrenador,
  obtenerFichaClienteEntrenador,
  obtenerMesocicloDetalle,
} from '../../servicios/rutinasServicio.js';

const MESOCICLO_VACIO = Object.freeze({
  id: '',
  title: 'Sin mesociclo asignado',
  phase: 'adaptation',
  status: 'draft',
  durationWeeks: 4,
  weeks: [],
});

const MESOCICLO_BASE = {
  id: 'meso-activo-1',
  title: 'MESOCICLO 1 — Hipertrofia Controlada (4 semanas)',
  desc: 'Adaptación anatómica, conciencia corporal y fuerza base.',
  status: 'ai_proposal',
  weeks: [
    {
      id: 'sem-1',
      weekNumber: 1,
      days: [
        {
          id: 'dia-1',
          dayNumber: 1,
          label: 'Día 1 · Tren Inferior',
          warmup: 'Dorsiflexión de tobillo (2×12) + Puentes de glúteo isométricos (2×30s).',
          warmupProtocol: [
            {
              id: 'w-base-1',
              name: 'Dorsiflexión de tobillo',
              sets: 2,
              reps: '12',
              cue: 'Lleva la rodilla hacia adelante manteniendo el talón apoyado.',
              primaryMuscle: 'Pierna',
              gifUrl: null,
            },
            {
              id: 'w-base-2',
              name: 'Puentes de glúteo isométricos',
              sets: 2,
              reps: '30s',
              cue: 'Empuja desde los talones sin arquear la zona lumbar.',
              primaryMuscle: 'Glúteo',
              gifUrl: null,
            },
          ],
          items: [
            {
              id: 'it-1',
              exerciseId: 'ex-prensa-45',
              nameEs: 'Prensa inclinada 45°',
              primaryMuscle: 'Cuádriceps',
              sets: 4,
              targetReps: '10',
              targetWeightKg: 80,
              restSeconds: 90,
              restDisplay: '90s',
              rir: '2',
              tempo: '3010',
              alt: 'Sentadilla Goblet con talón elevado',
              whyNote: 'Carga axial controlada sin compresión lumbar',
              isLocked: true,
              isPrivate: false,
              gifUrl: null,
            },
            {
              id: 'it-2',
              exerciseId: 'ex-rdl-manc',
              nameEs: 'Peso muerto rumano con mancuernas',
              primaryMuscle: 'Isquiosurales',
              sets: 3,
              targetReps: '12',
              targetWeightKg: 32,
              restSeconds: 75,
              restDisplay: '75s',
              rir: '2',
              tempo: '2011',
              alt: 'Curl femoral sentado',
              whyNote: 'Control excéntrico en bisagra de cadera',
              isLocked: false,
              isPrivate: false,
              gifUrl: null,
            },
          ],
        },
      ],
    },
  ],
};

const CATALOGO_BASE = [
  {
    id: 'ex-sentadilla-barra',
    nameEs: 'Sentadilla con barra',
    primaryMuscle: 'Pierna',
    alt: 'Sentadilla Goblet con talón elevado',
    whyNote: 'Patrón dominante de rodilla de alta transferencia.',
  },
  {
    id: 'ex-sentadilla-goblet',
    nameEs: 'Sentadilla Goblet con Talón Elevado',
    primaryMuscle: 'Pierna',
    alt: 'Prensa inclinada pies bajos',
    whyNote: 'Compensa fémur largo manteniendo torso vertical.',
  },
  {
    id: 'ex-hip-thrust',
    nameEs: 'Hip Thrust en máquina',
    primaryMuscle: 'Glúteo',
    alt: 'Puente de glúteo con mancuerna',
    whyNote: 'Máximo estímulo de glúteo con estabilidad pélvica.',
  },
  {
    id: 'ex-patada-gluteo',
    nameEs: 'Patada de glúteo',
    primaryMuscle: 'Pierna',
    alt: 'Extensión de cadera en polea',
    whyNote: 'Aislamiento de glúteo sin fatiga axial.',
  },
  {
    id: 'ex-press-inclinado',
    nameEs: 'Press inclinado con mancuernas',
    primaryMuscle: 'Pectoral',
    alt: 'Press Convergente en Máquina',
    whyNote: 'Agarre neutro a 30° reduce estrés anterior del hombro.',
  },
  {
    id: 'ex-press-convergente',
    nameEs: 'Press Convergente en Máquina',
    primaryMuscle: 'Pectoral',
    alt: 'Press Inclinado con Mancuernas',
    whyNote: 'Trayectoria guiada estable ideal para hipertrofia segura.',
  },
  {
    id: 'ex-aperturas-polea',
    nameEs: 'Aperturas en Polea Media',
    primaryMuscle: 'Pectoral',
    alt: 'Peck Deck controlado',
    whyNote: 'Tensión constante en pectoral sin estrés capsular.',
  },
  {
    id: 'ex-remo-pecho',
    nameEs: 'Remo con soporte de pecho',
    primaryMuscle: 'Dorsal',
    alt: 'Remo Sentado en Polea Neutro',
    whyNote: 'Refuerza espalda alta sin fatiga lumbar.',
  },
  {
    id: 'ex-jalon-neutro',
    nameEs: 'Jalón al pecho agarre neutro',
    primaryMuscle: 'Dorsal',
    alt: 'Dominadas asistidas',
    whyNote: 'Tracción vertical segura para hombros.',
  },
  {
    id: 'ex-elev-laterales',
    nameEs: 'Elevaciones laterales en polea',
    primaryMuscle: 'Hombro',
    alt: 'Elevación lateral mancuernas',
    whyNote: 'Perfil de resistencia suave en abducción escapular.',
  },
  {
    id: 'ex-face-pull',
    nameEs: 'Face Pull en Polea Alta',
    primaryMuscle: 'Hombro',
    alt: 'Rotación externa con banda',
    whyNote: 'Salud articular del hombro y estabilidad escapular.',
  },
  {
    id: 'ex-pallof',
    nameEs: 'Plancha Pallof en Polea',
    primaryMuscle: 'Core',
    alt: 'Deadbug controlado',
    whyNote: 'Estabilidad central antirrotacional.',
  },
  {
    id: 'ex-cuello-iso',
    nameEs: 'Isométrico Cervical 4 Direcciones',
    primaryMuscle: 'Cuello',
    alt: 'Retracción cervical supina',
    whyNote: 'Prevención cervical para deportes de contacto.',
  },
].map((ex) => ({ ...ex, gifUrl: ex.gifUrl || null }));

const PLANTILLAS_CALENTAMIENTO = {
  escapular: [
    {
      name: 'Activación escapular en pared',
      sets: 2,
      reps: '12',
      cue: 'Desliza los antebrazos por la pared manteniendo costillas abajo.',
      primaryMuscle: 'Dorsal',
    },
    {
      name: 'YTWL con banda elástica',
      sets: 2,
      reps: '10',
      cue: 'Controla la retracción escapular sin elevar los trapecios.',
      primaryMuscle: 'Hombro',
    },
    {
      name: 'Rotación externa de hombro con banda',
      sets: 2,
      reps: '12',
      cue: 'Mantén el codo pegado al costado durante toda la rotación.',
      primaryMuscle: 'Hombro',
    },
  ],
  rodilla: [
    {
      name: 'Isométrico de cuádriceps',
      sets: 2,
      reps: '25s',
      cue: 'Contrae el cuádriceps de forma progresiva sin molestia rotuliana.',
      primaryMuscle: 'Cuádriceps',
    },
    {
      name: 'Dorsiflexión de tobillo en pared',
      sets: 2,
      reps: '12',
      cue: 'Lleva la rodilla hacia adelante manteniendo el talón apoyado.',
      primaryMuscle: 'Pierna',
    },
    {
      name: 'Sentadilla libre de activación',
      sets: 2,
      reps: '10',
      cue: 'Baja en 3 segundos controlando el apoyo de todo el pie.',
      primaryMuscle: 'Pierna',
    },
  ],
  cadera: [
    {
      name: 'Movilidad de cadera 90/90',
      sets: 2,
      reps: '8',
      cue: 'Rota suavemente sin forzar la rodilla para preparar la cadera.',
      primaryMuscle: 'Glúteo',
    },
    {
      name: 'Puente de glúteo unilateral',
      sets: 2,
      reps: '10',
      cue: 'Empuja desde el talón y sostén 2 segundos arriba sin arquear la espalda.',
      primaryMuscle: 'Glúteo',
    },
    {
      name: 'Dorsiflexión de tobillo en pared',
      sets: 2,
      reps: '12',
      cue: 'Lleva la rodilla hacia adelante manteniendo el talón apoyado.',
      primaryMuscle: 'Pierna',
    },
  ],
};

function normalizarItemWarmup(item, idx = 0) {
  if (typeof item === 'string') {
    const limpio = item.trim();
    return {
      id: `w-${Date.now()}-${idx}`,
      name: limpio || 'Movilidad articular',
      sets: 2,
      reps: '10',
      cue: '',
      primaryMuscle: 'General',
      gifUrl: null,
    };
  }
  const nombre = item?.name || item?.nameEs || item?.exerciseName || 'Ejercicio de calentamiento';
  const rawExId = item?.exerciseId || item?.exercise_id;
  return {
    id: item?.id || `w-${Date.now()}-${idx}-${Math.random().toString(16).slice(2, 6)}`,
    exerciseId: ES_UUID_RE.test(String(rawExId || '')) ? rawExId : undefined,
    name: nombre,
    sets: Number(item?.sets ?? item?.targetSets ?? 2) || 2,
    reps: String(item?.reps ?? item?.targetReps ?? '10'),
    cue: item?.cue || item?.cueEs || item?.whyNote || '',
    primaryMuscle: item?.primaryMuscle || item?.primaryMuscleGroup || 'General',
    gifUrl: item?.gifUrl || null,
  };
}

function normalizarProtocoloWarmup(rawProtocolo) {
  if (!Array.isArray(rawProtocolo)) return [];
  return rawProtocolo.map((item, idx) => normalizarItemWarmup(item, idx));
}

const FASES_MESOCICLO_ES = {
  adaptation: 'adaptación',
  adaptacion: 'adaptación',
  hypertrophy: 'hipertrofia',
  hipertrofia: 'hipertrofia',
  strength: 'fuerza',
  fuerza: 'fuerza',
  deload: 'descarga',
  descarga: 'descarga',
  power: 'potencia',
  potencia: 'potencia',
};

function traducirFaseMesociclo(fase) {
  const clave = String(fase || 'adaptation').trim().toLowerCase();
  return FASES_MESOCICLO_ES[clave] || fase || 'adaptación';
}

function generarProtocoloCalentamientoIa(dia, cliente) {
  const textoMusculos = [
    dia?.label || '',
    ...(dia?.items || []).map((it) => `${it.primaryMuscle || ''} ${it.nameEs || ''}`),
  ]
    .join(' ')
    .toLowerCase();
  const flags = (cliente?.flags || []).join(' ').toLowerCase();

  const tienePierna =
    /pierna|cuádriceps|cuadriceps|isquio|glúteo|gluteo|sentadilla|prensa|inferior|pantorrilla/.test(
      textoMusculos,
    );
  const tieneEmpuje = /pectoral|pecho|hombro|press|empuje|tríceps|triceps|torso|superior/.test(
    textoMusculos,
  );
  const tieneTiron = /dorsal|espalda|remo|jalón|jalon|bíceps|biceps|tracción|tiron/.test(
    textoMusculos,
  );

  let base;
  if (tienePierna && (tieneEmpuje || tieneTiron)) {
    base = [
      {
        name: 'Movilidad de cadera 90/90',
        sets: 2,
        reps: '8',
        cue: 'Rota suavemente sin forzar la rodilla antes del trabajo de pierna.',
        primaryMuscle: 'Glúteo',
      },
      {
        name: 'Activación escapular en pared',
        sets: 2,
        reps: '12',
        cue: 'Estabiliza escápulas y costillas antes de los levantamientos de torso.',
        primaryMuscle: 'Dorsal',
      },
      {
        name: 'Puente de glúteo unilateral',
        sets: 2,
        reps: '10',
        cue: 'Activa glúteo y core protegiendo la zona lumbar.',
        primaryMuscle: 'Glúteo',
      },
    ];
  } else if (tienePierna) {
    base = flags.includes('rodilla')
      ? PLANTILLAS_CALENTAMIENTO.rodilla
      : PLANTILLAS_CALENTAMIENTO.cadera;
  } else if (tieneEmpuje) {
    base = PLANTILLAS_CALENTAMIENTO.escapular;
  } else if (tieneTiron) {
    base = [
      {
        name: 'Activación escapular en pared',
        sets: 2,
        reps: '12',
        cue: 'Prepara serrato y trapecio inferior para tracción limpia.',
        primaryMuscle: 'Dorsal',
      },
      {
        name: 'Rotación torácica en cuadrupedia',
        sets: 2,
        reps: '8',
        cue: 'Mejora extensión y rotación torácica sin compensación lumbar.',
        primaryMuscle: 'Dorsal',
      },
      {
        name: 'Face Pull ligero con banda',
        sets: 2,
        reps: '15',
        cue: 'Activa deltoides posterior y manguito rotador.',
        primaryMuscle: 'Hombro',
      },
    ];
  } else {
    base = [
      {
        name: 'Movilidad de cadera 90/90',
        sets: 2,
        reps: '10',
        cue: 'Lubrica cadera de forma fluida y controlada.',
        primaryMuscle: 'Glúteo',
      },
      {
        name: 'Activación escapular en pared',
        sets: 2,
        reps: '12',
        cue: 'Estabiliza hombros y cintura escapular.',
        primaryMuscle: 'Dorsal',
      },
      {
        name: 'Deadbug controlado',
        sets: 2,
        reps: '10',
        cue: 'Activa faja abdominal manteniendo pelvis neutra.',
        primaryMuscle: 'Core',
      },
    ];
  }

  return base.map((item, idx) =>
    normalizarItemWarmup(
      {
        ...item,
        id: `w-ai-${Date.now()}-${idx}`,
      },
      idx,
    ),
  );
}

const MICROCICLOS_BASE = [
  { num: 1, type: 'Base / Adaptación', rir: 'RIR 3', volume: '100% base', focus: 'Dominio técnico y tempo 3010.' },
  { num: 2, type: 'Carga progresiva', rir: 'RIR 2', volume: '+1 serie', focus: 'Sobrecarga progresiva (+2 kg).' },
  { num: 3, type: 'Choque / Pico', rir: 'RIR 1–2', volume: 'Volumen pico', focus: 'Máximo estímulo seguro.' },
  { num: 4, type: 'Descarga (Deload)', rir: 'RIR 3–4', volume: '-40% series', focus: 'Recuperación y nuevas mediciones.' },
];

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizarTextoCatalogo(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function clavesMusculoCatalogo(musculo) {
  const m = normalizarTextoCatalogo(musculo);
  if (m.includes('pierna') || m.includes('cuadriceps') || m.includes('leg')) {
    return ['quadriceps', 'glutes', 'hamstrings', 'pierna'];
  }
  if (m.includes('gluteo')) return ['glutes', 'hamstrings', 'quadriceps'];
  if (m.includes('isquio')) return ['hamstrings', 'glutes'];
  if (m.includes('pectoral') || m.includes('pecho') || m.includes('chest')) return ['chest', 'pectoral'];
  if (m.includes('dorsal') || m.includes('espalda') || m.includes('back')) return ['back', 'dorsal'];
  if (m.includes('hombro') || m.includes('shoulder')) return ['shoulders', 'hombro'];
  if (m.includes('core') || m.includes('abdom')) return ['core'];
  return [m];
}

function resolverEjercicioCatalogoReal(plantilla, catalogoReal = [], idsUsados = new Set()) {
  if (!plantilla) return plantilla;
  if (ES_UUID_RE.test(String(plantilla.exerciseId || ''))) {
    idsUsados.add(plantilla.exerciseId);
    return plantilla;
  }

  const validos = (Array.isArray(catalogoReal) ? catalogoReal : []).filter((item) =>
    ES_UUID_RE.test(String(item?.id || item?.exerciseId || '')),
  );
  if (validos.length === 0) {
    return plantilla;
  }

  const getUuid = (item) => item.id || item.exerciseId;
  const candidateSlugs = Array.isArray(plantilla.candidateSlugs)
    ? plantilla.candidateSlugs.map((s) => normalizarTextoCatalogo(s))
    : [];
  const nombreObjetivo = normalizarTextoCatalogo(plantilla.nameEs || plantilla.name);

  let match = null;

  // 1. Coincidencia exacta por slug oficial del catálogo
  if (candidateSlugs.length > 0) {
    for (const slug of candidateSlugs) {
      const found = validos.find((item) => normalizarTextoCatalogo(item.slug) === slug);
      if (found) {
        match = found;
        break;
      }
    }
  }

  // 2. Coincidencia exacta o parcial por nombre
  if (!match && nombreObjetivo) {
    match =
      validos.find((item) => {
        const nEs = normalizarTextoCatalogo(item.nameEs || item.name_es || item.name);
        const nEn = normalizarTextoCatalogo(item.nameEn || item.name_en);
        return nEs === nombreObjetivo || nEn === nombreObjetivo;
      }) ||
      validos.find((item) => {
        const nEs = normalizarTextoCatalogo(item.nameEs || item.name_es || item.name);
        return nEs && (nEs.includes(nombreObjetivo) || nombreObjetivo.includes(nEs));
      });
  }

  // 3. Coincidencia por palabras clave significativas
  if (!match && nombreObjetivo) {
    const tokens = nombreObjetivo
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !['para', 'con', 'sobre', 'agarre', 'maquina'].includes(t));
    if (tokens.length > 0) {
      let mejorPuntaje = 0;
      for (const item of validos) {
        const nEs = normalizarTextoCatalogo(item.nameEs || item.name_es || item.name);
        const puntaje = tokens.reduce((acc, tok) => (nEs.includes(tok) ? acc + 1 : acc), 0);
        if (puntaje > mejorPuntaje) {
          mejorPuntaje = puntaje;
          match = item;
        }
      }
      if (mejorPuntaje === 0) match = null;
    }
  }

  // 4. Coincidencia por grupo muscular (evitando duplicados en el mismo día si hay opción)
  if (!match) {
    const claves = clavesMusculoCatalogo(plantilla.primaryMuscle);
    const delMusculo = validos.filter((item) => {
      const pm = normalizarTextoCatalogo(
        item.primaryMuscleGroup || item.primary_muscle_group || item.primaryMuscle,
      );
      return claves.some((c) => pm.includes(c) || c.includes(pm));
    });
    match = delMusculo.find((item) => !idsUsados.has(getUuid(item))) || delMusculo[0] || null;
  }

  // 5. Respaldo determinista contra cualquier ejercicio real del catálogo
  if (!match) {
    match = validos.find((item) => !idsUsados.has(getUuid(item))) || validos[0];
  }

  const resolvedId = getUuid(match);
  idsUsados.add(resolvedId);
  return {
    ...plantilla,
    exerciseId: resolvedId,
    nameEs: match.nameEs || match.name_es || plantilla.nameEs,
    primaryMuscle:
      match.primaryMuscleGroup || match.primary_muscle_group || plantilla.primaryMuscle,
    gifUrl: match.gifUrl || plantilla.gifUrl || null,
    isPrivate: Boolean(
      match.isPrivate || match.scope === 'trainer_private' || match.owner_trainer_id,
    ),
  };
}

function obtenerIniciales(nombre) {
  return String(nombre || 'CL')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function normalizarBusquedaUsuario(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase();
}

function traducirPalanca(valor, tipo) {
  const v = String(valor || '').toLowerCase();
  if (v.includes('long') || v.includes('largo')) return tipo === 'brazos' ? 'Largos' : 'Largo';
  if (v.includes('short') || v.includes('corto')) return tipo === 'brazos' ? 'Cortos' : 'Corto';
  return 'Neutro';
}

function normalizarMesociclo(raw) {
  if (!raw || !Array.isArray(raw.weeks) || raw.weeks.length === 0) {
    return null;
  }
  return {
    id: raw.id,
    title: raw.title || 'Mesociclo SEM',
    desc:
      raw.desc ||
      `Fase de ${traducirFaseMesociclo(raw.phase)} · ${raw.durationWeeks || raw.weeks.length} semanas.`,
    status: raw.approvalStatus || raw.status || 'draft',
    weeks: raw.weeks.map((w, wi) => ({
      id: w.id || `sem-${wi + 1}`,
      weekNumber: w.weekNumber || wi + 1,
      days: (w.days || []).map((d, di) => {
        const rawItems = Array.isArray(d.exercises)
          ? d.exercises
          : Array.isArray(d.items)
            ? d.items
            : [];
        const rawWarmup =
          d.warmupProtocol ??
          d.warmup_protocol_json ??
          (Array.isArray(d.warmup) ? d.warmup : null);
        return {
          id: d.id || `dia-${wi + 1}-${di + 1}`,
          dayNumber: d.dayIndex || d.dayNumber || di + 1,
          label: d.title || d.label || `Día ${d.dayIndex || d.dayNumber || di + 1}`,
          warmup:
            typeof d.warmup === 'string' && d.warmup.trim()
              ? d.warmup
              : 'Movilidad articular específica (5 min) + series de aproximación.',
          warmupProtocol: normalizarProtocoloWarmup(rawWarmup),
          items: rawItems.map((it, ii) => {
            const nombre = it.nameEs || it.name || it.exerciseName || it.name_es || 'Ejercicio';
            const peso = it.targetWeightKg ?? it.weightKg ?? it.weight ?? '';
            const notaPorQue = it.whyNote || it.why || it.rationale || '';
            const musculo =
              it.primaryMuscleGroup || it.primaryMuscle || it.primary_muscle_group || 'General';
            const restSec = Number(it.restSeconds ?? it.rest_seconds ?? 90);
            return {
              id: it.id || it.routineExerciseId || `it-${ii + 1}`,
              exerciseId: it.exerciseId || it.exercise_id || it.id,
              name: nombre,
              nameEs: nombre,
              primaryMuscle: musculo,
              sets: Number(it.sets ?? 3),
              targetReps: String(it.reps ?? it.targetReps ?? '10-12'),
              weightKg: peso,
              targetWeightKg: peso,
              restSeconds: restSec,
              restDisplay: `${restSec}s`,
              rir: String(it.rir ?? '2'),
              tempo: String(it.tempo ?? '3010'),
              alt: it.alternativeName || it.alt || 'Variante equivalente en polea',
              isLocked: Boolean(it.trainerLocked ?? it.isLocked ?? false),
              why: notaPorQue,
              whyNote: notaPorQue,
              isPrivate: Boolean(it.isPrivate),
              animRequested: Boolean(it.animRequested || it.animationRequested),
              gifUrl: it.gifUrl || it.exercise?.gifUrl || null,
            };
          }),
        };
      }),
    })),
  };
}

export function EntrenadorEstudioRutinaPagina({ mesocicloInicial = MESOCICLO_BASE }) {
  const params = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const ctxWeb = useEntrenadorWebOpcional?.() || null;

  const slug = params.slug;
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  const paramClienteId = params.clienteId;
  const paramMesocycleId = params.mesocycleId || searchParams.get('mesocycleId');
  const paramVista = searchParams.get('vista');
  const abrirEstudioEnUrl =
    Boolean(paramMesocycleId) || paramVista === 'estudio' || paramVista === 'studio';
  const tieneContextoRuta = Boolean(paramClienteId || paramMesocycleId);

  const { tf } = useEntrenamientoI18n();
  const selectorClienteId = useId();
  const selectorMesoId = useId();
  const [copilotoMovilAbierto, setCopilotoMovilAbierto] = useState(false);
  const [calentamientoMovilAbierto, setCalentamientoMovilAbierto] = useState(false);
  const [inspectorMovilAbierto, setInspectorMovilAbierto] = useState(false);
  const plantillaCalentamientoId = useId();

  const [vistaInterna, setVistaInterna] = useState(() =>
    abrirEstudioEnUrl ? 'studio' : 'prescription',
  );
  const [modoPeriodizacion, setModoPeriodizacion] = useState('meso');

  const [clientesDisponibles, setClientesDisponibles] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [paginaClientes, setPaginaClientes] = useState(1);
  const [clienteActivoId, setClienteActivoId] = useState(
    paramClienteId && paramClienteId !== 'activo' ? paramClienteId : 'cli-1',
  );
  const [fichaCliente, setFichaCliente] = useState(null);
  const [cargandoInicial, setCargandoInicial] = useState(() => tieneContextoRuta);
  const [cargandoCliente, setCargandoCliente] = useState(false);

  const [mesociclosCliente, setMesociclosCliente] = useState(() =>
    tieneContextoRuta ? [] : [mesocicloInicial],
  );
  const [mesociclo, setMesociclo] = useState(() =>
    tieneContextoRuta ? MESOCICLO_VACIO : mesocicloInicial,
  );
  const [semanaActivaId, setSemanaActivaId] = useState(() =>
    tieneContextoRuta ? '' : mesocicloInicial.weeks[0]?.id || 'sem-1',
  );
  const [diaActivoId, setDiaActivoId] = useState(() =>
    tieneContextoRuta ? '' : mesocicloInicial.weeks[0]?.days[0]?.id || 'dia-1',
  );
  const [filaActivaIdx, setFilaActivaIdx] = useState(0);

  const [ejerciciosPrivados, setEjerciciosPrivados] = useState([]);
  const [mensajesIa, setMensajesIa] = useState([]);
  const [diaSucio, setDiaSucio] = useState(false);
  const valorPrevioCeldaRef = useRef({});
  const catalogoDbRef = useRef([]);
  const catalogoCargadoRef = useRef(false);
  const perfilAbortRef = useRef(null);

  // Modales
  const [modalExcelAbierto, setModalExcelAbierto] = useState(false);
  const [modalCatalogoAbierto, setModalCatalogoAbierto] = useState(false);
  const [modoCatalogo, setModoCatalogo] = useState('ejercicio');
  const [modalNuevoMesoAbierto, setModalNuevoMesoAbierto] = useState(false);
  const [modalAnadirDiaAbierto, setModalAnadirDiaAbierto] = useState(false);

  const [mensajeEstado, setMensajeEstado] = useState(null);
  const [clienteSinMesociclos, setClienteSinMesociclos] = useState(false);
  const [guardandoDia, setGuardandoDia] = useState(false);
  const [aprobando, setAprobando] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [solicitandoAnimIdx, setSolicitandoAnimIdx] = useState(null);

  useEffect(() => {
    setVistaInterna(abrirEstudioEnUrl ? 'studio' : 'prescription');
  }, [location.key, abrirEstudioEnUrl]);

  async function cargarPerfilCliente(idObjetivo, signal) {
    if (!idObjetivo || idObjetivo === 'cli-1' || idObjetivo === 'activo') return;
    const resp = await obtenerFichaClienteEntrenador(idObjetivo, { signal }).catch(() => null);
    if (signal?.aborted) return;

    const dato = resp?.dato;
    if (dato) {
      setFichaCliente({
        id: idObjetivo,
        name: dato.client?.fullName || dato.fullName || `Cliente ${idObjetivo}`,
        goal: dato.biomechanics?.goalText || dato.client?.primaryGoal || 'Hipertrofia',
        level: dato.client?.level || 'Intermedio',
        frequency: dato.client?.trainingDaysPerWeek
          ? `${dato.client.trainingDaysPerWeek} días / semana`
          : '3 días / semana',
        flags: dato.biomechanics?.jointFlags || [],
        levers: {
          femur: traducirPalanca(dato.anthropometry?.leverLowerVsUpper, 'femur'),
          brazos: traducirPalanca(dato.anthropometry?.leverArmsVsTorso, 'brazos'),
        },
        onboardingState: dato.client?.onboardingState || 'active',
      });
    }

    const lista = dato?.mesocycles;
    if (!Array.isArray(lista) || lista.length === 0) {
      if (Array.isArray(lista) || ES_UUID_RE.test(String(idObjetivo))) {
        setMesociclosCliente([]);
        setMesociclo(MESOCICLO_VACIO);
        setSemanaActivaId('');
        setDiaActivoId('');
        setClienteSinMesociclos(true);
      }
      return false;
    }

    setClienteSinMesociclos(false);
    setMesociclosCliente(lista);
    const conUuid = lista.find((m) => ES_UUID_RE.test(String(m?.id || '')));
    const objetivo = conUuid || lista[0];

    if (objetivo?.id && ES_UUID_RE.test(String(objetivo.id))) {
      const detalle = await obtenerMesocicloDetalle(objetivo.id, { signal }).catch(() => null);
      if (signal?.aborted) return true;
      const normDetalle = normalizarMesociclo(detalle?.dato || detalle);
      if (normDetalle) {
        setMesociclo(normDetalle);
        setSemanaActivaId(normDetalle.weeks[0]?.id || 'sem-1');
        setDiaActivoId(normDetalle.weeks[0]?.days[0]?.id || 'dia-1');
        setFilaActivaIdx(0);
        return true;
      }
    }

    const primero = normalizarMesociclo(objetivo);
    if (primero) {
      setMesociclo(primero);
      setSemanaActivaId(primero.weeks[0]?.id || 'sem-1');
      setDiaActivoId(primero.weeks[0]?.days[0]?.id || 'dia-1');
      setFilaActivaIdx(0);
      return true;
    } else if (objetivo?.id) {
      const detalle = await obtenerMesocicloDetalle(objetivo.id, { signal }).catch(() => null);
      if (signal?.aborted) return true;
      const norm = normalizarMesociclo(detalle?.dato || detalle);
      if (norm) {
        setMesociclo(norm);
        setSemanaActivaId(norm.weeks[0]?.id || 'sem-1');
        setDiaActivoId(norm.weeks[0]?.days[0]?.id || 'dia-1');
        setFilaActivaIdx(0);
        return true;
      }
    }
    return true;
  }

  async function obtenerCatalogoRealDb(signal) {
    if (catalogoCargadoRef.current && catalogoDbRef.current.length > 0) {
      return catalogoDbRef.current;
    }
    // Comparte la petición en vuelo/caché con la precarga del layout (misma clave) para no
    // duplicar GET /exercises. La petición compartida no se enlaza a la señal de este
    // efecto: así StrictMode/desmontajes no la cancelan para los demás consumidores.
    // En pruebas la caché está deshabilitada (devuelve null) y se consulta directamente.
    const resp =
      (await precargarConsultaApi('trainer:exercises:all', () => buscarEjerciciosCatalogo({}))) ||
      (await buscarEjerciciosCatalogo({}, signal ? { signal } : {}).catch(() => null));
    if (signal?.aborted) return catalogoDbRef.current;
    const lista = extraerListaRespuesta(resp, ['exercises', 'items']).filter((e) =>
      ES_UUID_RE.test(String(e?.id || '')),
    );
    if (lista.length > 0) {
      catalogoDbRef.current = lista;
    }
    catalogoCargadoRef.current = true;
    return catalogoDbRef.current;
  }

  // Cargar clientes y mesociclo real únicamente cuando está montado en ruta (sin romper tests sin ruta)
  useEffect(() => {
    if (!tieneContextoRuta) {
      setCargandoInicial(false);
      return undefined;
    }
    const controlador = new AbortController();
    let cancelado = false;
    setCargandoInicial(true);
    setMensajeEstado(null);
    setMensajesIa([]);
    setDiaSucio(false);
    valorPrevioCeldaRef.current = {};

    async function cargarInicial() {
      if (cancelado) return;
      try {
        obtenerCatalogoRealDb(controlador.signal).catch(() => {});
        const respClientes = await precargarConsultaApi('trainer:clients', () =>
          listarClientesEntrenador({}, { signal: controlador.signal }),
        )
          .then((cached) => cached || listarClientesEntrenador({}, { signal: controlador.signal }))
          .catch(() => null);
        if (cancelado || controlador.signal.aborted) return;
        const listaClientes = extraerListaRespuesta(respClientes);
        let clienteEfectivoId = paramClienteId || 'cli-1';
        if (listaClientes.length > 0) {
          setClientesDisponibles(listaClientes);
          if (!paramClienteId || paramClienteId === 'cli-1' || paramClienteId === 'activo') {
            clienteEfectivoId = listaClientes[0].id || 'cli-1';
            setClienteActivoId(clienteEfectivoId);
          }
        }

        if (paramMesocycleId) {
          const [mesoResp, fichaResp] = await Promise.all([
            obtenerMesocicloDetalle(paramMesocycleId, {
              signal: controlador.signal,
            }).catch(() => null),
            ES_UUID_RE.test(String(clienteEfectivoId || ''))
              ? obtenerFichaClienteEntrenador(clienteEfectivoId, {
                  signal: controlador.signal,
                }).catch(() => null)
              : Promise.resolve(null),
          ]);
          if (cancelado || controlador.signal.aborted) return;
          const normalizado = normalizarMesociclo(mesoResp?.dato || mesoResp);
          if (normalizado) {
            setClienteSinMesociclos(false);
            setMesociclosCliente([normalizado]);
            setMesociclo(normalizado);
            setSemanaActivaId(normalizado.weeks[0]?.id || 'sem-1');
            setDiaActivoId(normalizado.weeks[0]?.days[0]?.id || 'dia-1');
            setFilaActivaIdx(0);
          } else if (!ES_UUID_RE.test(String(paramMesocycleId))) {
            setMesociclosCliente([mesocicloInicial]);
            setMesociclo(mesocicloInicial);
            setSemanaActivaId(mesocicloInicial.weeks[0]?.id || 'sem-1');
            setDiaActivoId(mesocicloInicial.weeks[0]?.days[0]?.id || 'dia-1');
          }
          if (fichaResp?.dato) {
            const d = fichaResp.dato;
            setFichaCliente({
              id: clienteEfectivoId,
              name: d.client?.fullName || d.fullName || `Cliente ${clienteEfectivoId}`,
              goal: d.biomechanics?.goalText || d.client?.primaryGoal || 'Hipertrofia',
              level: d.client?.level || 'Intermedio',
              frequency: d.client?.trainingDaysPerWeek
                ? `${d.client.trainingDaysPerWeek} días / semana`
                : '3 días / semana',
              flags: d.biomechanics?.jointFlags || [],
              levers: {
                femur: traducirPalanca(d.anthropometry?.leverLowerVsUpper, 'femur'),
                brazos: traducirPalanca(d.anthropometry?.leverArmsVsTorso, 'brazos'),
              },
            });
          }
        } else if (ES_UUID_RE.test(String(clienteEfectivoId || ''))) {
          await cargarPerfilCliente(clienteEfectivoId, controlador.signal);
        } else {
          // Respaldo controlado únicamente para IDs locales no-UUID en pruebas sin backend real
          setMesociclosCliente([mesocicloInicial]);
          setMesociclo(mesocicloInicial);
          setSemanaActivaId(mesocicloInicial.weeks[0]?.id || 'sem-1');
          setDiaActivoId(mesocicloInicial.weeks[0]?.days[0]?.id || 'dia-1');
          setFilaActivaIdx(0);
        }
      } finally {
        if (!cancelado && !controlador.signal.aborted) {
          setCargandoInicial(false);
        }
      }
    }

    cargarInicial();

    return () => {
      cancelado = true;
      controlador.abort();
      if (perfilAbortRef.current) {
        perfilAbortRef.current.abort();
        perfilAbortRef.current = null;
      }
    };
  }, [tieneContextoRuta, paramClienteId, paramMesocycleId]);

  function seleccionarCliente(idSel) {
    if (!idSel) return;
    if (String(idSel) === String(clienteActivoId)) return;
    if (perfilAbortRef.current) {
      perfilAbortRef.current.abort();
      perfilAbortRef.current = null;
    }
    setMensajeEstado(null);
    setMensajesIa([]);
    setDiaSucio(false);
    valorPrevioCeldaRef.current = {};
    setFilaActivaIdx(0);
    setGuardandoDia(false);
    setAprobando(false);
    setDescartando(false);
    setSolicitandoAnimIdx(null);
    setClienteSinMesociclos(false);
    setClienteActivoId(idSel);

    if (ES_UUID_RE.test(String(idSel))) {
      const ctrl = new AbortController();
      perfilAbortRef.current = ctrl;
      setCargandoCliente(true);
      setMesociclosCliente([]);
      setMesociclo(MESOCICLO_VACIO);
      setSemanaActivaId('');
      setDiaActivoId('');
      cargarPerfilCliente(idSel, ctrl.signal).finally(() => {
        if (!ctrl.signal.aborted) {
          setCargandoCliente(false);
        }
      });
    } else {
      cargarPerfilCliente(idSel);
    }
  }

  const clienteActual = useMemo(() => {
    const enLista = clientesDisponibles.find((c) => String(c.id) === String(clienteActivoId));
    const nombreLista = enLista?.fullName || enLista?.name;
    const nombreBase =
      fichaCliente?.id === clienteActivoId
        ? fichaCliente.name
        : nombreLista || ctxWeb?.clienteActivo?.name || 'Cliente';
    return {
      id: clienteActivoId,
      name: nombreBase,
      initials: obtenerIniciales(nombreBase),
      goal:
        (fichaCliente?.id === clienteActivoId ? fichaCliente.goal : null) ||
        enLista?.primaryGoal ||
        enLista?.goalText ||
        'Hipertrofia y control técnico',
      level: (fichaCliente?.id === clienteActivoId ? fichaCliente.level : null) || 'Intermedio',
      frequency:
        (fichaCliente?.id === clienteActivoId ? fichaCliente.frequency : null) ||
        '3 días / semana',
      flags:
        (fichaCliente?.id === clienteActivoId ? fichaCliente.flags : null) ||
        ['Hombro derecho: controlar empuje >90°'],
      levers:
        (fichaCliente?.id === clienteActivoId ? fichaCliente.levers : null) || {
          femur: 'Neutro',
          brazos: 'Largos',
        },
    };
  }, [clientesDisponibles, clienteActivoId, fichaCliente, ctxWeb]);

  const semanaActiva =
    mesociclo.weeks.find((w) => w.id === semanaActivaId) || mesociclo.weeks[0];
  const diaActivo =
    semanaActiva?.days.find((d) => d.id === diaActivoId) || semanaActiva?.days[0];
  const itemsDia = diaActivo?.items || [];
  const indiceActivoSeguro =
    itemsDia.length === 0 ? -1 : Math.min(Math.max(0, filaActivaIdx), itemsDia.length - 1);
  const filaActiva = indiceActivoSeguro >= 0 ? itemsDia[indiceActivoSeguro] : null;

  const lockedExerciseIds = useMemo(() => {
    const ids = [];
    for (const w of mesociclo.weeks) {
      for (const d of w.days) {
        for (const it of d.items) {
          if (it.isLocked) {
            ids.push(it.exerciseId || it.id);
          }
        }
      }
    }
    return ids;
  }, [mesociclo]);

  function agregarMensajeChat(msg) {
    setMensajesIa((prev) => [...prev, msg]);
  }

  function notificarEstado(texto) {
    setMensajeEstado(texto);
    if (texto) {
      ctxWeb?.mostrarToast?.(texto);
    }
  }

  function notificarIa(text) {
    agregarMensajeChat({
      id: `ai-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      role: 'ai',
      text,
    });
  }

  function actualizarDiaActivo(transformador) {
    if (!semanaActiva || !diaActivo) return;
    setDiaSucio(true);
    setMesociclo((prev) => ({
      ...prev,
      weeks: prev.weeks.map((w) =>
        w.id === semanaActiva.id
          ? {
              ...w,
              days: w.days.map((d) => (d.id === diaActivo.id ? transformador(d) : d)),
            }
          : w,
      ),
    }));
  }

  function actualizarItem(itemId, parches) {
    actualizarDiaActivo((d) => ({
      ...d,
      items: d.items.map((it) => (it.id === itemId ? { ...it, ...parches } : it)),
    }));
  }

  function registrarFocusCelda(itemId, campo, valorActual) {
    valorPrevioCeldaRef.current[`${itemId}:${campo}`] = valorActual;
  }

  function manejarBlurCelda(item, campo, valorNuevo) {
    const clave = `${item.id}:${campo}`;
    const prev = valorPrevioCeldaRef.current[clave];
    if (prev === undefined || String(prev) === String(valorNuevo)) return;
    delete valorPrevioCeldaRef.current[clave];

    if (campo === 'targetReps') {
      const prevNum = parseFloat(prev);
      const newNum = parseFloat(valorNuevo);
      const subio = Number.isFinite(prevNum) && Number.isFinite(newNum) && newNum > prevNum;
      notificarIa(
        `Noté que cambiaste las repes en "${item.nameEs}" (${prev} → ${valorNuevo}). ${
          subio
            ? 'Para mantener el mismo RIR 2, podríamos reducir ~2 kg o ampliar el descanso 15s.'
            : 'Buen ajuste hacia fuerza; puedes cuidar la técnica con tempo controlado.'
        }`,
      );
    } else if (campo === 'restDisplay') {
      notificarIa(
        `Detecté cambio de descanso en "${item.nameEs}" (${prev} → ${valorNuevo}). Ajustaré el temporizador sutil del cliente.`,
      );
    } else if (campo === 'targetWeightKg') {
      notificarIa(
        `Carga actualizada en "${item.nameEs}" (${prev === '' ? '0' : prev} kg → ${valorNuevo === '' ? '0' : valorNuevo} kg). Se sincronizará como peso sugerido al aprobar.`,
      );
    } else if (campo === 'sets') {
      notificarIa(`Volumen ajustado a ${valorNuevo} series en "${item.nameEs}".`);
    }
  }

  function eliminarItem(itemId) {
    const eliminado = itemsDia.find((it) => it.id === itemId);
    actualizarDiaActivo((d) => ({
      ...d,
      items: d.items.filter((it) => it.id !== itemId),
    }));
    if (eliminado) {
      notificarIa(
        `Eliminaste "${eliminado.nameEs}". Si necesitas un sustituto para balancear el volumen, pídemelo aquí.`,
      );
    }
  }

  function alternarCandado(itemId) {
    const objetivo = itemsDia.find((it) => it.id === itemId);
    actualizarItem(itemId, { isLocked: !objetivo?.isLocked });
    if (objetivo) {
      notificarEstado(
        !objetivo.isLocked
          ? `"${objetivo.nameEs}" protegido con candado (la IA no lo modificará).`
          : `Candado retirado de "${objetivo.nameEs}".`,
      );
    }
  }

  function agregarWarmupAlDia(ejercicio) {
    if (!diaActivo || !semanaActiva) return;
    const nuevoWarmup = normalizarItemWarmup(
      {
        id: `w-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        exerciseId: ejercicio.exerciseId || ejercicio.id,
        name: ejercicio.nameEs || ejercicio.name || 'Ejercicio de calentamiento',
        sets: Number(ejercicio.sets ?? 2) || 2,
        reps: String(ejercicio.reps ?? ejercicio.targetReps ?? '10'),
        cue: ejercicio.cue || ejercicio.whyNote || ejercicio.why || '',
        primaryMuscle: ejercicio.primaryMuscle || ejercicio.primaryMuscleGroup || 'General',
        gifUrl: ejercicio.gifUrl || null,
      },
      (diaActivo.warmupProtocol || []).length,
    );

    actualizarDiaActivo((d) => ({
      ...d,
      warmupProtocol: [...(d.warmupProtocol || []), nuevoWarmup],
    }));
    notificarIa(
      `Añadí "${nuevoWarmup.name}" (${nuevoWarmup.sets}×${nuevoWarmup.reps}) al calentamiento de "${diaActivo.label}".`,
    );
    notificarEstado(`"${nuevoWarmup.name}" añadido al calentamiento.`);
  }

  function actualizarItemWarmup(warmupId, parches) {
    actualizarDiaActivo((d) => ({
      ...d,
      warmupProtocol: (d.warmupProtocol || []).map((w) =>
        w.id === warmupId ? { ...w, ...parches } : w,
      ),
    }));
  }

  function eliminarItemWarmup(warmupId) {
    actualizarDiaActivo((d) => ({
      ...d,
      warmupProtocol: (d.warmupProtocol || []).filter((w) => w.id !== warmupId),
    }));
  }

  function generarCalentamientoIa() {
    if (!diaActivo) return;
    const protocolo = generarProtocoloCalentamientoIa(diaActivo, clienteActual);
    actualizarDiaActivo((d) => ({
      ...d,
      warmupProtocol: protocolo,
    }));
    notificarIa(
      `Generé 3 ejercicios de calentamiento para "${diaActivo.label}" adaptados a sus grupos musculares.`,
    );
    notificarEstado(`✦ Calentamiento IA generado para ${diaActivo.label}.`);
  }

  function agregarItemAlDia(ejercicio, esPrivado = false) {
    if (!diaActivo || !semanaActiva) return;
    const nombreEj = ejercicio.nameEs || ejercicio.name || 'Ejercicio';
    const nuevoItem = {
      id: `it-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      exerciseId: ejercicio.exerciseId || ejercicio.id,
      name: nombreEj,
      nameEs: nombreEj,
      primaryMuscle: ejercicio.primaryMuscle || ejercicio.primaryMuscleGroup || 'General',
      sets: 3,
      targetReps: '10',
      weightKg: 15,
      targetWeightKg: 15,
      restSeconds: 75,
      restDisplay: '75s',
      rir: '2',
      tempo: '3010',
      alt: ejercicio.alt || 'Variante equivalente en polea',
      why: ejercicio.whyNote || ejercicio.why || 'Añadido desde el catálogo SEM.',
      whyNote: ejercicio.whyNote || ejercicio.why || 'Añadido desde el catálogo SEM.',
      isLocked: false,
      isPrivate: esPrivado || Boolean(ejercicio.isPrivate),
      animRequested: Boolean(ejercicio.animRequested),
      gifUrl: ejercicio.gifUrl || null,
    };

    const nuevoIndice = itemsDia.length;
    actualizarDiaActivo((d) => ({ ...d, items: [...d.items, nuevoItem] }));
    setFilaActivaIdx(nuevoIndice);
    notificarIa(
      `Añadí "${nombreEj}" a la tabla y completé su alternativa ("${nuevoItem.alt}") y explicación biomecánica.`,
    );
    notificarEstado(`"${nombreEj}" añadido a ${diaActivo.label}.`);
  }

  function manejarImportarExcelConfirmado({ withAIImprovements, exercises, fileName }) {
    if (!diaActivo) return;
    const idsUsados = new Set();
    const nuevos = exercises.map((ex, idx) => {
      const resuelto = resolverEjercicioCatalogoReal(
        {
          exerciseId: ex.exerciseId || `imp-ex-${idx + 1}`,
          nameEs: ex.nameEs,
          primaryMuscle: ex.primaryMuscle || 'General',
          gifUrl: ex.gifUrl || null,
        },
        catalogoDbRef.current,
        idsUsados,
      );
      return {
        id: `imp-${Date.now()}-${idx}`,
        exerciseId: resuelto.exerciseId,
        name: resuelto.nameEs,
        nameEs: resuelto.nameEs,
        primaryMuscle: resuelto.primaryMuscle || ex.primaryMuscle || 'General',
        sets: Number(ex.sets) || 3,
        targetReps: String(ex.targetReps || '10'),
        weightKg: ex.targetWeightKg ?? 15,
        targetWeightKg: ex.targetWeightKg ?? 15,
        restSeconds: Number(ex.restSeconds) || 75,
        restDisplay: `${Number(ex.restSeconds) || 75}s`,
        rir: ex.rir || '2',
        tempo: ex.tempo || '3010',
        alt: ex.alt || 'Variante equivalente',
        why: ex.whyNote || '',
        whyNote: ex.whyNote || '',
        isLocked: false,
        isPrivate: Boolean(resuelto.isPrivate),
        gifUrl: resuelto.gifUrl || ex.gifUrl || null,
      };
    });

    actualizarDiaActivo((d) => {
      const bloqueados = d.items.filter((it) => it.isLocked);
      return {
        ...d,
        items: [...bloqueados, ...nuevos],
      };
    });
    setMesociclo((prev) => ({ ...prev, status: 'ai_proposal' }));
    setFilaActivaIdx(0);
    setVistaInterna('studio');

    notificarIa(
      withAIImprovements
        ? `Acomodé "${fileName}" en las casillas y apliqué mejoras biomecánicas para ${clienteActual.name}.`
        : `Importé "${fileName}" tal cual en las casillas de ${clienteActual.name}.`,
    );
    notificarEstado(
      withAIImprovements
        ? `✓ Excel (${fileName}) importado con mejoras biomecánicas IA.`
        : `✓ Excel (${fileName}) acomodado en casillas tal cual.`,
    );
  }

  async function generarRutinaBiomecanica() {
    if (!diaActivo) return;
    if (tieneContextoRuta && !catalogoCargadoRef.current) {
      await obtenerCatalogoRealDb();
    }
    const femurLargo = clienteActual.levers?.femur === 'Largo';
    const poolBase = [
      {
        exerciseId: femurLargo ? 'ex-sentadilla-goblet' : 'ex-sentadilla-barra',
        candidateSlugs: femurLargo ? ['goblet-squat-heel-elevated'] : ['barbell-back-squat'],
        nameEs: femurLargo ? 'Sentadilla Goblet con Talón Elevado' : 'Sentadilla con barra',
        primaryMuscle: 'Pierna',
        sets: 3,
        targetWeightKg: 16,
        targetReps: '10',
        restSeconds: 90,
        alt: 'Prensa Inclinada 45°',
        whyNote: 'Adaptado a tus palancas y objetivo del mesociclo.',
      },
      {
        exerciseId: 'ex-press-inclinado',
        candidateSlugs: ['dumbbell-incline-bench-press', 'machine-chest-press'],
        nameEs: 'Press Inclinado 30° con Mancuernas',
        primaryMuscle: 'Pectoral',
        sets: 4,
        targetWeightKg: 16,
        targetReps: '10',
        restSeconds: 90,
        alt: 'Press Convergente en Máquina',
        whyNote: 'Agarre neutro protege el manguito rotador.',
      },
      {
        exerciseId: 'ex-remo-pecho',
        candidateSlugs: ['chest-supported-row-machine', 'seated-cable-row'],
        nameEs: 'Remo Sentado en Polea Neutro',
        primaryMuscle: 'Dorsal',
        sets: 4,
        targetWeightKg: 35,
        targetReps: '10',
        restSeconds: 90,
        alt: 'Remo pecho apoyado',
        whyNote: 'Refuerza espalda alta sin fatiga lumbar.',
      },
      {
        exerciseId: 'ex-face-pull',
        candidateSlugs: ['cable-face-pull'],
        nameEs: 'Face Pull en Polea Alta',
        primaryMuscle: 'Hombro',
        sets: 3,
        targetWeightKg: 10,
        targetReps: '15',
        restSeconds: 60,
        alt: 'Pájaros en banco',
        whyNote: 'Estabilidad escapular preventiva.',
      },
    ];

    const idsUsados = new Set(
      (diaActivo.items || [])
        .filter((it) => it.isLocked && ES_UUID_RE.test(String(it.exerciseId || '')))
        .map((it) => it.exerciseId),
    );
    const pool = poolBase.map((ex) => {
      const { candidateSlugs: _slugs, ...limpio } = resolverEjercicioCatalogoReal(
        ex,
        catalogoDbRef.current,
        idsUsados,
      );
      return limpio;
    });

    actualizarDiaActivo((d) => {
      const bloqueados = d.items.filter((it) => it.isLocked);
      const generados = pool.map((ex, i) => ({
        id: `ai-${Date.now()}-${i}`,
        ...ex,
        name: ex.nameEs,
        weightKg: ex.targetWeightKg,
        restDisplay: `${ex.restSeconds}s`,
        rir: '2',
        tempo: '3010',
        why: ex.whyNote,
        isLocked: false,
        isPrivate: false,
        gifUrl: ex.gifUrl || null,
      }));
      const nuevosItems = [...bloqueados, ...generados];
      return {
        ...d,
        items: nuevosItems,
        warmupProtocol: generarProtocoloCalentamientoIa(
          { ...d, items: nuevosItems },
          clienteActual,
        ),
      };
    });
    setMesociclo((prev) => ({ ...prev, status: 'ai_proposal' }));
    setFilaActivaIdx(0);
    notificarIa(
      `Generé la rutina y el calentamiento para "${diaActivo.label}" de ${clienteActual.name} respetando sus banderas biomecánicas y tus candados.`,
    );
    notificarEstado(`✦ Rutina y calentamiento generados con IA para ${diaActivo.label}.`);
  }

  function aplicarComandoCopiloto(comando, datoIa = null) {
    if (!diaActivo) return null;

    // 1. Si el backend de Claude devolvió proposedExercises reales, sincronizarlos con el día activo respetando candados
    const propuestos = Array.isArray(datoIa?.proposedExercises) ? datoIa.proposedExercises : [];
    const huboCambioDesdeIa =
      propuestos.length > 0 &&
      (propuestos.length !== (diaActivo.items || []).length ||
        propuestos.some((p, idx) => {
          const prev = (diaActivo.items || [])[idx];
          if (!prev) return true;
          return (
            Number(p.sets_count ?? p.sets ?? prev.sets) !== Number(prev.sets) ||
            String(p.target_reps ?? p.reps ?? prev.targetReps) !== String(prev.targetReps) ||
            Number(p.rest_seconds ?? p.restSeconds ?? prev.restSeconds) !== Number(prev.restSeconds) ||
            String(p.name_es || p.nameEs || '') !== String(prev.nameEs || '')
          );
        }));

    if (huboCambioDesdeIa) {
      const idsUsados = new Set(
        (diaActivo.items || [])
          .filter((it) => it.isLocked && ES_UUID_RE.test(String(it.exerciseId || '')))
          .map((it) => it.exerciseId),
      );
      actualizarDiaActivo((d) => {
        const bloqueadosPrev = (d.items || []).filter((it) => it.isLocked);
        const mapaPrevPorId = new Map((d.items || []).map((it) => [String(it.id), it]));
        const resueltos = propuestos.map((p, idx) => {
          const prevMatch = p.id ? mapaPrevPorId.get(String(p.id)) : null;
          if (prevMatch?.isLocked) return prevMatch;

          const candidato = {
            exerciseId: p.exercise_id || p.exerciseId || `ai-ex-${idx}`,
            nameEs: p.name_es || p.nameEs || p.name || `Ejercicio ${idx + 1}`,
            primaryMuscle: p.primary_muscle_group || p.primaryMuscle || 'General',
            sets: Math.max(1, Math.min(8, Number(p.sets_count ?? p.sets) || 3)),
            targetWeightKg: Math.max(0, Number(p.target_weight_kg ?? p.targetWeightKg) || 15),
            targetReps: String(p.target_reps ?? p.targetReps ?? '10'),
            restSeconds: Math.max(15, Math.min(300, Number(p.rest_seconds ?? p.restSeconds) || 75)),
            whyNote: p.why_capsule_es || p.why || 'Propuesto por Copiloto IA según expediente clínico.',
          };
          const limpio = resolverEjercicioCatalogoReal(
            candidato,
            catalogoDbRef.current,
            idsUsados,
          );
          return {
            id: prevMatch?.id || `ai-${Date.now()}-${idx}`,
            ...limpio,
            name: limpio.nameEs,
            weightKg: limpio.targetWeightKg,
            restDisplay: `${limpio.restSeconds}s`,
            rir: prevMatch?.rir || '2',
            tempo: prevMatch?.tempo || '3010',
            why: limpio.whyNote,
            isLocked: false,
            isPrivate: false,
            gifUrl: limpio.gifUrl || null,
          };
        });

        // Asegurar que ningún ejercicio bloqueado desaparezca
        const idsFinales = new Set(resueltos.map((it) => String(it.id)));
        const faltantesBloqueados = bloqueadosPrev.filter((b) => !idsFinales.has(String(b.id)));
        return { ...d, items: [...faltantesBloqueados, ...resueltos] };
      });
      setMesociclo((prev) => ({ ...prev, status: 'ai_proposal' }));
      return datoIa?.reply || `Propuesta aplicada (${propuestos.length} ejercicios).`;
    }

    const lower = String(comando || '').toLowerCase();

    if (
      /\b6\b/.test(lower) ||
      lower.includes('empuje') ||
      lower.includes('push') ||
      lower.includes('más ejercicios')
    ) {
      const idsUsadosCopiloto = new Set(
        (diaActivo.items || [])
          .filter((it) => ES_UUID_RE.test(String(it.exerciseId || '')))
          .map((it) => it.exerciseId),
      );
      const extras = [
        {
          exerciseId: 'ex-press-convergente',
          candidateSlugs: ['machine-chest-press'],
          nameEs: 'Press Convergente en Máquina',
          primaryMuscle: 'Pectoral',
          sets: 3,
          targetWeightKg: 35,
          targetReps: '8',
          restSeconds: 90,
          alt: 'Press Inclinado Mancuernas',
          whyNote: 'Añadido por indicación del entrenador para completar bloque de empuje.',
        },
        {
          exerciseId: 'ex-aperturas-polea',
          candidateSlugs: ['dumbbell-floor-press', 'push-up'],
          nameEs: 'Aperturas en Polea Media',
          primaryMuscle: 'Pectoral',
          sets: 3,
          targetWeightKg: 10,
          targetReps: '8',
          restSeconds: 75,
          alt: 'Peck Deck controlado',
          whyNote: 'Tensión constante sin estrés articular.',
        },
        {
          exerciseId: 'ex-elev-laterales',
          candidateSlugs: ['seated-dumbbell-shoulder-press', 'landmine-half-kneeling-press'],
          nameEs: 'Press Militar Neutro con Mancuernas',
          primaryMuscle: 'Hombro',
          sets: 3,
          targetWeightKg: 12,
          targetReps: '8',
          restSeconds: 90,
          alt: 'Landmine Press unilateral',
          whyNote: 'Empuje vertical seguro con agarre neutro.',
        },
      ].map((ex) => {
        const { candidateSlugs: _slugs, ...limpio } = resolverEjercicioCatalogoReal(
          ex,
          catalogoDbRef.current,
          idsUsadosCopiloto,
        );
        return limpio;
      });

      let agregados = 0;
      let bloqueadosRespetados = 0;

      actualizarDiaActivo((d) => {
        const nuevos = [...d.items];
        for (const ex of extras) {
          if (nuevos.length < 6) {
            nuevos.push({
              id: `ai-${Date.now()}-${agregados}`,
              ...ex,
              name: ex.nameEs,
              weightKg: ex.targetWeightKg,
              restDisplay: `${ex.restSeconds}s`,
              rir: '2',
              tempo: '3010',
              why: ex.whyNote,
              isLocked: false,
              isPrivate: false,
              gifUrl: ex.gifUrl || null,
            });
            agregados += 1;
          }
        }
        const ajustados = nuevos.map((it) => {
          if (it.isLocked) {
            bloqueadosRespetados += 1;
            return it;
          }
          if (lower.includes('8') || lower.includes('baja')) {
            return { ...it, targetReps: '8' };
          }
          return it;
        });
        return { ...d, items: ajustados };
      });

      setMesociclo((prev) => ({ ...prev, status: 'ai_proposal' }));
      return `Listo: agregué ${agregados} ejercicios de empuje y ajusté las repeticiones a 8 en filas libres.${
        bloqueadosRespetados ? ` Respeté ${bloqueadosRespetados} fila(s) con candado.` : ''
      }`;
    }

    if (lower.includes('60s') || lower.includes('descanso') || lower.includes('rest')) {
      let bloqueadosRespetados = 0;
      actualizarDiaActivo((d) => ({
        ...d,
        items: d.items.map((it) => {
          if (it.isLocked) {
            bloqueadosRespetados += 1;
            return it;
          }
          return { ...it, restSeconds: 60, restDisplay: '60s' };
        }),
      }));
      setMesociclo((prev) => ({ ...prev, status: 'ai_proposal' }));
      return `Descansos ajustados a 60s en todas las filas sin candado para hacer la sesión más ágil.${
        bloqueadosRespetados ? ` (${bloqueadosRespetados} protegida(s)).` : ''
      }`;
    }

    return null;
  }

  async function solicitarAnimacionFilaActiva() {
    if (!filaActiva || !filaActiva.isPrivate || filaActiva.animRequested) return;
    setSolicitandoAnimIdx(indiceActivoSeguro);
    try {
      if (ES_UUID_RE.test(String(filaActiva.exerciseId || ''))) {
        await solicitarApi('/api/v1/trainer/animation-requests', {
          method: 'POST',
          body: {
            privateExerciseId: filaActiva.exerciseId,
            technicalNotes: filaActiva.whyNote || filaActiva.nameEs,
          },
        }).catch(() => {});
      }
      actualizarItem(filaActiva.id, { animRequested: true });
      notificarEstado(
        `✦ Solicitud enviada a SEM para animar e integrar "${filaActiva.nameEs}" al catálogo global.`,
      );
    } finally {
      setSolicitandoAnimIdx(null);
    }
  }

  async function manejarGuardarCambiosDia() {
    const tieneMockSinUuid =
      !ES_UUID_RE.test(String(mesociclo?.id || '')) ||
      !ES_UUID_RE.test(String(diaActivo?.id || ''));
    if (
      clienteSinMesociclos ||
      (ES_UUID_RE.test(String(clienteActivoId || '')) && tieneMockSinUuid)
    ) {
      notificarEstado(
        'Este cliente está en Día 0 sin mesociclo real. Pulsa «+ Nuevo Mesociclo» antes de guardar cambios.',
      );
      return;
    }
    if (!diaActivo) return;

    const esMesocicloReal =
      ES_UUID_RE.test(String(mesociclo?.id || '')) &&
      ES_UUID_RE.test(String(diaActivo?.id || ''));
    let itemsParaGuardar = diaActivo.items || [];

    if (
      esMesocicloReal &&
      itemsParaGuardar.some((it) => !ES_UUID_RE.test(String(it.exerciseId || '')))
    ) {
      const catalogo =
        catalogoDbRef.current.length > 0
          ? catalogoDbRef.current
          : await obtenerCatalogoRealDb();
      if (catalogo.length > 0) {
        const idsUsados = new Set(
          itemsParaGuardar
            .filter((it) => ES_UUID_RE.test(String(it.exerciseId || '')))
            .map((it) => it.exerciseId),
        );
        let huboResolucion = false;
        itemsParaGuardar = itemsParaGuardar.map((it) => {
          if (ES_UUID_RE.test(String(it.exerciseId || ''))) return it;
          const resuelto = resolverEjercicioCatalogoReal(it, catalogo, idsUsados);
          if (ES_UUID_RE.test(String(resuelto.exerciseId || ''))) {
            huboResolucion = true;
            return { ...it, exerciseId: resuelto.exerciseId };
          }
          return it;
        });
        if (huboResolucion) {
          actualizarDiaActivo((d) => ({ ...d, items: itemsParaGuardar }));
        }
      }

      const ejerciciosInvalidos = itemsParaGuardar.filter(
        (it) => !ES_UUID_RE.test(String(it.exerciseId || '')),
      );
      if (ejerciciosInvalidos.length > 0) {
        const nombres = ejerciciosInvalidos
          .map((it) => `«${it.nameEs || it.name || it.exerciseId || 'Ejercicio'}»`)
          .join(', ');
        notificarEstado(
          `No se puede guardar "${diaActivo.label}": ${nombres} no tiene un UUID válido del catálogo. Selecciónalo desde «+ Añadir ejercicio» o vuelve a generarlo.`,
        );
        return;
      }
    }

    setGuardandoDia(true);
    try {
      await actualizarDiaMesociclo(mesociclo.id, diaActivo.id, {
        title: diaActivo.label,
        label: diaActivo.label,
        warmupProtocol: (diaActivo.warmupProtocol || []).map((w) => ({
          id: w.id,
          exerciseId: ES_UUID_RE.test(String(w.exerciseId || '')) ? w.exerciseId : undefined,
          name: w.name,
          sets: Number(w.sets) || 2,
          reps: String(w.reps || '10'),
          cue: w.cue || undefined,
          primaryMuscle: w.primaryMuscle || 'General',
          gifUrl: w.gifUrl || null,
        })),
        exercises: itemsParaGuardar.map((it, idx) => {
          const pesoRaw = it.targetWeightKg ?? it.weightKg;
          const notaPorQue = it.whyNote ?? it.why;
          return {
            exerciseId: it.exerciseId || it.id,
            sortOrder: idx + 1,
            sets: Number(it.sets) || 3,
            reps: String(it.targetReps || '10-12'),
            targetWeightKg: pesoRaw === '' || pesoRaw == null ? null : Number(pesoRaw),
            restSeconds: Number(it.restSeconds) || 90,
            trainerLocked: Boolean(it.isLocked),
            whyNote: notaPorQue || undefined,
          };
        }),
      });
      setDiaSucio(false);
      notificarEstado(`Cambios de "${diaActivo.label}" guardados.`);
    } catch (error) {
      notificarEstado(error?.mensaje || error?.message || 'No se pudieron guardar los cambios del día.');
    } finally {
      setGuardandoDia(false);
    }
  }

  async function manejarAprobar() {
    if (
      clienteSinMesociclos ||
      (ES_UUID_RE.test(String(clienteActivoId || '')) && !ES_UUID_RE.test(String(mesociclo?.id || '')))
    ) {
      notificarEstado(
        'Este cliente está en Día 0 sin mesociclo real. Pulsa «+ Nuevo Mesociclo» antes de aprobar.',
      );
      return;
    }
    setAprobando(true);
    try {
      await aprobarMesociclo(mesociclo.id, { clientId: clienteActivoId }).catch(() => {});
      setMesociclo((prev) => ({ ...prev, status: 'approved_by_trainer' }));
      notificarEstado(tf('entrenador.estudio.planAprobadoOk'));
    } finally {
      setAprobando(false);
    }
  }

  async function manejarDescartar() {
    if (clienteSinMesociclos) return;
    setDescartando(true);
    try {
      if (ES_UUID_RE.test(String(mesociclo?.id || ''))) {
        await descartarMesociclo(mesociclo.id, { clientId: clienteActivoId }).catch(() => {});
      }
      setMesociclo((prev) => ({ ...prev, status: 'draft' }));
      notificarEstado('Propuesta descartada.');
    } finally {
      setDescartando(false);
    }
  }

  function abrirSemanaEnEstudio(mesoObjetivo, numeroSemana = 1, indiceDia = 0) {
    const norm = normalizarMesociclo(mesoObjetivo) || mesoObjetivo;
    if (!norm || !Array.isArray(norm.weeks) || norm.weeks.length === 0) {
      setModalNuevoMesoAbierto(true);
      return;
    }
    const sem =
      norm.weeks.find((w) => Number(w.weekNumber) === Number(numeroSemana)) || norm.weeks[0];
    const dia = sem?.days?.[indiceDia] || sem?.days?.[0];
    setMesociclo(norm);
    setSemanaActivaId(sem.id);
    if (dia) setDiaActivoId(dia.id);
    setFilaActivaIdx(0);
    setVistaInterna('studio');
  }

  async function abrirMesocicloEnEstudio(mesoObjetivo) {
    if (
      ES_UUID_RE.test(String(mesoObjetivo?.id || '')) &&
      (!mesoObjetivo.weeks || mesoObjetivo.weeks.length === 0)
    ) {
      const det = await obtenerMesocicloDetalle(mesoObjetivo.id).catch(() => null);
      abrirSemanaEnEstudio(det?.dato || det || mesoObjetivo, 1, 0);
    } else {
      abrirSemanaEnEstudio(mesoObjetivo, 1, 0);
    }
  }

  const esAprobado =
    mesociclo.status === 'approved' || mesociclo.status === 'approved_by_trainer';

  const tarjetasFittVp = [
    { k: 'F', n: 'Frecuencia', v: clienteActual.frequency },
    { k: 'I', n: 'Intensidad', v: 'RIR 2 (RPE 8)' },
    { k: 'T', n: 'Tiempo', v: '50 min' },
    { k: 'T', n: 'Tipo', v: 'Peso libre y Poleas' },
    { k: 'V', n: 'Volumen', v: `${Math.max(8, itemsDia.length * 4)} series/grupo` },
    { k: 'P', n: 'Progresión', v: '+2 kg o +1 rep' },
  ];

  const listaSelectorClientes = useMemo(() => {
    if (clientesDisponibles.length > 0) {
      return clientesDisponibles.map((cli) => ({
        id: cli.id,
        name: cli.fullName || cli.name || `Cliente ${cli.id}`,
        goal: cli.primaryGoal || cli.goalText || 'Hipertrofia',
        initials: obtenerIniciales(cli.fullName || cli.name || 'CL'),
      }));
    }
    return [
      {
        id: clienteActivoId,
        name: clienteActual.name,
        goal: clienteActual.goal,
        initials: clienteActual.initials,
      },
    ];
  }, [clientesDisponibles, clienteActivoId, clienteActual]);

  const clientesFiltrados = useMemo(() => {
    const consulta = normalizarBusquedaUsuario(busquedaCliente.trim());
    if (!consulta) return listaSelectorClientes;
    return listaSelectorClientes.filter((cliente) =>
      normalizarBusquedaUsuario(`${cliente.name} ${cliente.goal}`).includes(consulta),
    );
  }, [busquedaCliente, listaSelectorClientes]);

  const totalPaginasClientes = Math.ceil(clientesFiltrados.length / 8);
  const paginaClientesSegura = Math.min(paginaClientes, Math.max(totalPaginasClientes, 1));
  const clientesPagina = useMemo(() => {
    const inicio = (paginaClientesSegura - 1) * 8;
    return clientesFiltrados.slice(inicio, inicio + 8);
  }, [clientesFiltrados, paginaClientesSegura]);

  if (cargandoInicial) {
    return (
      <div
        data-testid="estudio-rutina-skeleton"
        aria-busy="true"
        aria-label="Cargando estudio de rutina"
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
          <div className="space-y-2">
            <div className="h-3.5 w-24 animate-pulse rounded bg-line/70" />
            <div className="h-8 w-64 animate-pulse rounded-lg bg-line/60" />
          </div>
          <div className="flex gap-2">
            <div className="h-10 w-28 animate-pulse rounded-lg bg-line/60" />
            <div className="h-10 w-36 animate-pulse rounded-lg bg-line/70" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-3">
            <div className="h-14 animate-pulse rounded-xl border border-line bg-surface" />
            <div className="h-14 animate-pulse rounded-xl border border-line bg-surface" />
            <div className="h-14 animate-pulse rounded-xl border border-line bg-surface" />
          </div>
          <div className="space-y-4 lg:col-span-9">
            <div className="h-28 animate-pulse rounded-2xl border border-line bg-surface" />
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {clienteSinMesociclos ? (
        <TarjetaWashi
          role="status"
          aria-live="polite"
          data-testid="banner-sin-mesociclo"
          className="flex flex-wrap items-center justify-between gap-3 border-amber/40 bg-amber/10"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold text-ink">
              Cliente en Estado Día 0 · Sin mesociclos prescritos todavía
            </p>
            <p className="text-xs text-muted">
              Pulsa <strong>+ Nuevo Mesociclo</strong> para crear su primer plan real antes de
              guardar o aprobar cambios.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalNuevoMesoAbierto(true)}
            className="sword-terracotta cursor-pointer rounded-lg border border-accent bg-accent px-4 py-2 text-xs font-semibold text-surface"
          >
            + Nuevo Mesociclo
          </button>
        </TarjetaWashi>
      ) : null}

      {mensajeEstado ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-xs text-ink"
        >
          {mensajeEstado}
        </p>
      ) : null}

      {/* ================================================================
          SUB-VISTA 1: PRESCRIPCIÓN DE EJERCICIOS (#view-prescription)
          ================================================================ */}
      {vistaInterna === 'prescription' ? (
        <section id="view-prescription" className="space-y-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h1 className="sem-serif text-3xl text-ink">Prescripción de Ejercicios</h1>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setModalExcelAbierto(true)}
                className="sword-ink inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink"
              >
                Importar Excel con IA
              </button>
              <button
                type="button"
                onClick={() => setModalNuevoMesoAbierto(true)}
                className="sword-terracotta min-h-[42px] cursor-pointer rounded-lg border border-accent bg-accent px-4 py-2 text-xs font-semibold text-surface"
              >
                + Nueva Prescripción
              </button>
            </div>
          </div>

          <hr className="border-0 border-t border-line" aria-hidden="true" />

          <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
            {/* Izquierda: Selector de usuario */}
            <aside className="min-w-0 space-y-3 lg:col-span-3">
              <div className="flex items-center justify-between">
                <span className="meta-label text-[11px] font-semibold text-muted uppercase">
                  Seleccionar usuario
                </span>
                {!ctxWeb?.enProveedor || ctxWeb?.workspaceTipo === 'personal' ? (
                  ctxWeb?.enProveedor ? (
                    <button
                      type="button"
                      onClick={() => ctxWeb.abrirModalAgregarUsuario?.()}
                      className="cursor-pointer text-xs font-semibold text-accent hover:underline"
                    >
                      + Nuevo
                    </button>
                  ) : (
                    <Link
                      to={`${base}/clientes`}
                      className="text-xs font-semibold text-accent hover:underline"
                    >
                      + Nuevo
                    </Link>
                  )
                ) : null}
              </div>
              <label className="relative block">
                <span className="sr-only">Buscar usuario</span>
                <svg
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle cx="10.8" cy="10.8" r="6.8" />
                  <path d="m16 16 4.2 4.2" />
                </svg>
                <input
                  type="search"
                  value={busquedaCliente}
                  onChange={(evento) => {
                    setBusquedaCliente(evento.target.value);
                    setPaginaClientes(1);
                  }}
                  placeholder="Buscar usuario..."
                  aria-label="Buscar usuario"
                  className="min-h-11 w-full rounded-xl border border-line bg-surface py-2 pr-3 pl-9 text-sm text-ink outline-none transition placeholder:text-muted focus:border-ink focus:ring-2 focus:ring-ink/10"
                />
              </label>
              <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:pb-0">
                {clientesPagina.map((cl) => {
                  const seleccionado = String(cl.id) === String(clienteActivoId);
                  return (
                    <button
                      key={cl.id}
                      type="button"
                      onClick={() => seleccionarCliente(cl.id)}
                      className={`flex shrink-0 cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors lg:w-full ${
                        seleccionado
                          ? 'border-ink bg-ink text-surface'
                          : 'border-line bg-surface text-ink hover:border-ink'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          seleccionado ? 'bg-surface text-ink' : 'bg-paper text-ink'
                        }`}
                      >
                        {cl.initials}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold">{cl.name}</span>
                        <span
                          className={`block truncate text-[11px] ${
                            seleccionado ? 'text-surface/75' : 'text-muted'
                          }`}
                        >
                          {cl.goal}
                        </span>
                      </span>
                    </button>
                  );
                })}
                {clientesFiltrados.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
                    No se encontraron usuarios.
                  </p>
                ) : null}
              </div>
              <nav
                aria-label="Paginación de usuarios"
                className="flex items-center justify-between gap-2 pt-1"
              >
                  <button
                    type="button"
                    onClick={() => setPaginaClientes((pagina) => Math.max(1, pagina - 1))}
                    disabled={paginaClientesSegura === 1}
                    className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <span className="text-xs text-muted" aria-live="polite">
                    Página {paginaClientesSegura} de {totalPaginasClientes}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPaginaClientes((pagina) => Math.min(totalPaginasClientes, pagina + 1))
                    }
                    disabled={paginaClientesSegura === totalPaginasClientes}
                    className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Siguiente
                  </button>
              </nav>
            </aside>

            {/* Derecha: Cliente + Resumen FITT-VP + Stage de periodización */}
            <div
              className="min-w-0 space-y-6 lg:col-span-9"
              aria-busy={cargandoCliente}
            >
              {cargandoCliente ? (
                <TarjetaWashi
                  role="status"
                  aria-live="polite"
                  className="space-y-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink font-serif text-lg text-surface">
                      {clienteActual.initials}
                    </div>
                    <div>
                      <h2 className="sem-serif text-2xl text-ink">{clienteActual.name}</h2>
                      <p className="mt-1 text-xs text-muted">Cargando perfil y prescripción...</p>
                    </div>
                  </div>
                  <div className="h-20 animate-pulse rounded-xl bg-paper" />
                  <div className="h-36 animate-pulse rounded-xl bg-paper" />
                </TarjetaWashi>
              ) : (
                <>
              <TarjetaWashi className="space-y-4">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink font-serif text-lg text-surface">
                      {clienteActual.initials}
                    </div>
                    <div>
                      <h2 className="sem-serif text-2xl text-ink">{clienteActual.name}</h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {clienteActual.goal} · {clienteActual.level} · {clienteActual.frequency}
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`${base}/clientes/${encodeURIComponent(clienteActivoId)}`}
                    className="shrink-0 text-xs font-semibold text-ink underline hover:text-accent"
                  >
                    Ver perfil →
                  </Link>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-line pt-3 sm:flex-row sm:items-center">
                  <span className="meta-label text-[11px] font-semibold text-muted uppercase">
                    Cómo llevas la planificación:
                  </span>
                  <div
                    role="group"
                    aria-label="Modo de periodización"
                    className="inline-flex flex-wrap rounded-lg border border-line bg-paper p-0.5"
                  >
                    {[
                      { id: 'meso', label: 'Mesociclos (4–6 sem)' },
                      { id: 'micro', label: 'Microciclos (Semanal)' },
                      { id: 'session', label: 'Sesión directa' },
                    ].map((modo) => (
                      <button
                        key={modo.id}
                        type="button"
                        onClick={() => setModoPeriodizacion(modo.id)}
                        className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          modoPeriodizacion === modo.id
                            ? 'bg-ink text-surface'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {modo.label}
                      </button>
                    ))}
                  </div>
                </div>
              </TarjetaWashi>

              <TarjetaWashi variante="compacta" className="space-y-3">
                <span className="meta-label block text-[11px] font-semibold text-ink uppercase">
                  Resumen
                </span>
                <div className="fitt-grid grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {tarjetasFittVp.map((f, idx) => (
                    <div
                      key={`${f.k}-${idx}`}
                      className="rounded-xl border border-line bg-paper p-2.5"
                    >
                      <div className="text-[10px] font-bold text-accent uppercase">
                        {f.k} · {f.n}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-ink">{f.v}</div>
                    </div>
                  ))}
                </div>
              </TarjetaWashi>

              {modoPeriodizacion === 'meso' ? (
                <div className="meso-grid grid grid-cols-1 gap-5 md:grid-cols-2">
                  {(mesociclosCliente.length > 0
                    ? mesociclosCliente
                    : clienteSinMesociclos
                      ? []
                      : mesociclo?.id
                        ? [mesociclo]
                        : []
                  ).map((m, idx) => {
                    const mNorm = normalizarMesociclo(m) || m;
                    const semanasM =
                      Array.isArray(mNorm.weeks) && mNorm.weeks.length > 0
                        ? mNorm.weeks.map((w) => w.weekNumber || 1)
                        : [1, 2, 3, 4];
                    return (
                      <TarjetaWashi
                        key={m.id || idx}
                        as="div"
                        role="button"
                        tabIndex={0}
                        aria-label={`Abrir ${m.title}`}
                        onClick={() => abrirMesocicloEnEstudio(m)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            abrirMesocicloEnEstudio(m);
                          }
                        }}
                        className="flex min-h-[140px] cursor-pointer flex-col justify-center gap-2 transition-colors hover:border-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <h3 className="sem-serif text-base text-ink uppercase">{m.title}</h3>
                        <p className="text-xs leading-relaxed text-muted">
                          {m.desc ||
                            `Fase de ${traducirFaseMesociclo(m.phase)} · ${m.durationWeeks || semanasM.length} semanas.`}
                        </p>
                      </TarjetaWashi>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setModalNuevoMesoAbierto(true)}
                    className="group flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface/70 p-5 text-center transition-colors hover:border-accent hover:bg-surface"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/10 text-lg font-bold text-accent transition-colors group-hover:bg-accent group-hover:text-surface">
                      +
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-ink">Añadir mesociclo</div>
                      <div className="mt-0.5 text-xs text-muted">
                        Crear nueva fase de 4 a 6 semanas
                      </div>
                    </div>
                  </button>
                </div>
              ) : null}

              {modoPeriodizacion === 'micro' ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {MICROCICLOS_BASE.map((mc) => (
                    <TarjetaWashi key={mc.num} as="article" className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="meta-label text-[11px] font-semibold text-muted uppercase">
                          Microciclo {mc.num}
                        </span>
                        <span
                          className={
                            mc.type.includes('Descarga')
                              ? 'stamp-olive inline-flex items-center rounded border border-olive/60 bg-olive/10 px-2 py-0.5 text-[10px] font-bold text-olive uppercase'
                              : 'stamp-terracotta inline-flex items-center rounded border border-accent/60 bg-accent/5 px-2 py-0.5 text-[10px] font-bold text-accent uppercase'
                          }
                        >
                          {mc.type}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {mc.rir} · {mc.volume} — {mc.focus}
                      </p>
                      <button
                        type="button"
                        onClick={() => abrirSemanaEnEstudio(mesociclo, mc.num, 0)}
                        className="sword-ink w-full cursor-pointer rounded-lg border border-ink bg-surface py-2 text-xs font-semibold text-ink"
                      >
                        Editar semana {mc.num} →
                      </button>
                    </TarjetaWashi>
                  ))}
                </div>
              ) : null}

              {modoPeriodizacion === 'session' ? (
                <div className="space-y-3">
                  {(semanaActiva?.days || []).map((d, dIdx) => (
                    <TarjetaWashi
                      key={d.id}
                      variante="compacta"
                      className="flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="sem-serif text-lg text-ink">{d.label}</div>
                        <div className="text-xs text-muted">
                          {d.items?.length === 1
                            ? '1 ejercicio configurado'
                            : `${d.items?.length || 0} ejercicios configurados`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => abrirSemanaEnEstudio(mesociclo, semanaActiva?.weekNumber || 1, dIdx)}
                        className="sword-ink shrink-0 cursor-pointer rounded-lg border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink"
                      >
                        Abrir editor →
                      </button>
                    </TarjetaWashi>
                  ))}
                </div>
              ) : null}
                </>
              )}
            </div>
          </div>
        </section>
      ) : (
        /* ================================================================
           SUB-VISTA 2: ESTUDIO TÁCTIL DE RUTINA (#view-routine-studio)
           ================================================================ */
        <section id="view-routine-studio" className="space-y-6">
          {/* Header del Estudio Táctil */}
          <div className="flex flex-col justify-between gap-4 border-b border-line pb-4 lg:flex-row lg:items-end">
            <div className="min-w-0 space-y-2">
              <button
                type="button"
                onClick={() => setVistaInterna('prescription')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
              >
                ← Volver
              </button>
              <h1 className="sem-serif text-2xl text-ink sm:text-3xl">
                {mesociclo.title.split('—')[0].trim()} · Semana {semanaActiva?.weekNumber || 1}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setModalExcelAbierto(true)}
                className="sword-ink min-h-[40px] cursor-pointer rounded-lg border border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-ink"
              >
                Importar Excel
              </button>
              <button
                type="button"
                disabled={descartando || clienteSinMesociclos}
                onClick={manejarDescartar}
                className="min-h-[40px] cursor-pointer rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted hover:border-ink hover:text-ink disabled:opacity-50"
              >
                Descartar
              </button>
              <button
                type="button"
                disabled={guardandoDia}
                onClick={manejarGuardarCambiosDia}
                className="sword-ink min-h-[40px] cursor-pointer rounded-lg border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-60"
              >
                {guardandoDia ? 'Guardando...' : 'Guardar cambios del día'}
              </button>
              {diaSucio ? (
                <span
                  data-testid="estudio-dia-sucio"
                  className="rounded-full border border-amber/40 bg-amber/15 px-2.5 py-1 text-[11px] font-semibold text-[#7C4D12]"
                >
                  Sin guardar
                </span>
              ) : null}
              {!esAprobado ? (
                <button
                  type="button"
                  disabled={aprobando}
                  onClick={manejarAprobar}
                  className="sword-olive min-h-[40px] cursor-pointer rounded-lg border border-olive bg-olive px-5 py-2 text-xs font-semibold text-surface disabled:opacity-60"
                >
                  {aprobando ? 'Aprobando...' : '✓ Aprobar y publicar'}
                </button>
              ) : null}
            </div>
          </div>

          {/* Barra selectora rápida de cliente, mesociclo y semana */}
          <TarjetaWashi
            variante="compacta"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
          >
            <div className="min-w-0">
              <label htmlFor={selectorClienteId} className="block text-xs font-semibold leading-5 text-ink">
                Cliente seleccionado
              </label>
              <select
                id={selectorClienteId}
                value={clienteActivoId}
                onChange={(e) => seleccionarCliente(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              >
                {listaSelectorClientes.map((cli) => (
                  <option key={cli.id} value={cli.id}>
                    {cli.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor={selectorMesoId} className="block text-xs font-semibold leading-5 text-ink">
                Mesociclo activo
              </label>
              <select
                id={selectorMesoId}
                value={mesociclosCliente.length === 0 ? '' : mesociclo.id}
                onChange={async (e) => {
                  const idM = e.target.value;
                  if (!idM) return;
                  setMensajeEstado(null);
                  setMensajesIa([]);
                  setDiaSucio(false);
                  valorPrevioCeldaRef.current = {};
                  setFilaActivaIdx(0);
                  const encontrado = mesociclosCliente.find((m) => String(m.id) === String(idM));
                  const norm = normalizarMesociclo(encontrado);
                  if (norm) {
                    setMesociclo(norm);
                    setSemanaActivaId(norm.weeks[0]?.id || 'sem-1');
                    setDiaActivoId(norm.weeks[0]?.days[0]?.id || 'dia-1');
                    setFilaActivaIdx(0);
                  } else {
                    const det = await obtenerMesocicloDetalle(idM).catch(() => null);
                    const detNorm = normalizarMesociclo(det?.dato || det);
                    if (detNorm) {
                      setMesociclo(detNorm);
                      setSemanaActivaId(detNorm.weeks[0]?.id || 'sem-1');
                      setDiaActivoId(detNorm.weeks[0]?.days[0]?.id || 'dia-1');
                      setFilaActivaIdx(0);
                    }
                  }
                }}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              >
                {mesociclosCliente.length === 0 ? (
                  <option value="">Sin mesociclos aún (Día 0)</option>
                ) : (
                  mesociclosCliente.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1">
              {mesociclo.weeks.length > 1 ? (
                <div className="flex flex-wrap gap-1.5" aria-label="Semanas">
                  {mesociclo.weeks.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        setSemanaActivaId(w.id);
                        if (w.days[0]) setDiaActivoId(w.days[0].id);
                        setFilaActivaIdx(0);
                      }}
                      className={`h-11 min-w-[40px] cursor-pointer rounded-xl border px-3 text-xs font-semibold ${
                        w.id === semanaActiva?.id
                          ? 'border-olive bg-olive text-surface'
                          : 'border-line bg-paper text-ink'
                      }`}
                    >
                      S{w.weekNumber}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => setModalNuevoMesoAbierto(true)}
                className="sword-ink h-11 cursor-pointer rounded-xl border border-ink bg-surface px-4 text-xs font-semibold whitespace-nowrap text-ink"
              >
                + Nuevo Mesociclo
              </button>
            </div>
          </TarjetaWashi>

          {/* Estudio 2 columnas: Tabla táctil (8 cols) + Copiloto IA Reactivo (4 cols) */}
          <div className="grid grid-cols-1 items-start gap-7 xl:grid-cols-12">
            <div className="min-w-0 space-y-5 xl:col-span-8">
              {/* Pestañas de días + botón "+ Añadir día" fuera de role="tablist" */}
              <div className="space-y-3">
                <div className="flex min-w-0 items-center gap-2 border-b border-line">
                  <div
                    role="tablist"
                    aria-label="Días de la semana"
                    className="sem-tablist flex flex-1 min-w-0 gap-1 overflow-x-auto"
                  >
                    {(semanaActiva?.days || []).map((d) => {
                      const seleccionado = d.id === diaActivo?.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          role="tab"
                          aria-selected={seleccionado}
                          onClick={() => {
                            setDiaActivoId(d.id);
                            setFilaActivaIdx(0);
                          }}
                          className={`relative shrink-0 cursor-pointer px-4 py-2.5 text-sm whitespace-nowrap transition-colors ${
                            seleccionado
                              ? 'border-b-2 border-accent font-semibold text-ink'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalAnadirDiaAbierto(true)}
                    className="mb-1 shrink-0 cursor-pointer rounded-lg border border-transparent px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-accent transition-colors hover:border-accent/25 hover:bg-accent/5"
                  >
                    {tf('entrenador.estudio.anadirDia')}
                  </button>
                </div>

                {/* Barra de acciones del día */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModoCatalogo('ejercicio');
                      setModalCatalogoAbierto(true);
                    }}
                    className="sword-terracotta inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent bg-accent px-4 py-2 text-xs font-semibold text-surface"
                  >
                    {tf('entrenador.estudio.anadirEjercicio')}
                  </button>
                  <button
                    type="button"
                    onClick={generarRutinaBiomecanica}
                    title="Generar rutina con IA según el objetivo y perfil del cliente"
                    className="sword-ink inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink"
                  >
                    <span>+</span> Generar
                  </button>
                </div>
              </div>

              {/* Sección editable de Calentamiento */}
              <TarjetaWashi className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                  <button
                    type="button"
                    aria-expanded={calentamientoMovilAbierto}
                    onClick={() => setCalentamientoMovilAbierto((v) => !v)}
                    className="flex items-center gap-2 text-left md:pointer-events-none"
                  >
                    <h2 className="sem-serif text-lg text-ink">Calentamiento</h2>
                    <svg
                      aria-hidden="true"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`text-muted transition-transform duration-200 md:hidden ${
                        calentamientoMovilAbierto ? 'rotate-180 text-ink' : ''
                      }`}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  <div
                    className={`${
                      calentamientoMovilAbierto ? 'flex' : 'hidden'
                    } flex-wrap items-center gap-2 md:flex`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setModoCatalogo('warmup');
                        setModalCatalogoAbierto(true);
                      }}
                      className="sword-terracotta cursor-pointer rounded-lg border border-accent bg-accent px-3 py-1.5 text-xs font-semibold text-surface"
                    >
                      + Añadir calentamiento
                    </button>
                    <button
                      type="button"
                      onClick={generarCalentamientoIa}
                      className="sword-ink cursor-pointer rounded-lg border border-ink bg-surface px-3 py-1.5 text-xs font-semibold text-ink"
                    >
                      ✦ Calentamiento IA
                    </button>
                    <label htmlFor={plantillaCalentamientoId} className="sr-only">
                      Plantilla de calentamiento
                    </label>
                    <select
                      id={plantillaCalentamientoId}
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val || !PLANTILLAS_CALENTAMIENTO[val]) return;
                        const protocolo = PLANTILLAS_CALENTAMIENTO[val].map((item, idx) =>
                          normalizarItemWarmup(
                            { ...item, id: `w-tpl-${val}-${Date.now()}-${idx}` },
                            idx,
                          ),
                        );
                        actualizarDiaActivo((d) => ({
                          ...d,
                          warmupProtocol: protocolo,
                        }));
                        notificarEstado('Plantilla de calentamiento cargada.');
                      }}
                      className="h-8 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-ink"
                    >
                      <option value="">Plantilla...</option>
                      <option value="escapular">Escapular Pro</option>
                      <option value="rodilla">Rodilla Segura</option>
                      <option value="cadera">Cadera 90/90</option>
                    </select>
                  </div>
                </div>

                <div className={calentamientoMovilAbierto ? 'block' : 'hidden md:block'}>
                  {(diaActivo?.warmupProtocol || []).length === 0 ? (
                    <p className="rounded-lg border border-dashed border-line bg-paper/60 px-3 py-2 text-xs text-muted">
                      Sin ejercicios de calentamiento. Añade uno manualmente, pulsa{' '}
                      <strong>✦ Calentamiento IA</strong> o elige una plantilla.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      <div
                        className="hidden sm:grid items-center gap-2 px-2 text-[10px] font-bold tracking-wider text-muted uppercase"
                        style={{ gridTemplateColumns: 'minmax(140px, 1fr) 64px 74px 32px' }}
                      >
                        <div>Ejercicio</div>
                        <div className="text-center">Serie</div>
                        <div className="text-center">Repes</div>
                        <div className="sr-only">Quitar</div>
                      </div>
                      {(diaActivo?.warmupProtocol || []).map((w) => (
                        <div
                          key={w.id}
                          className="flex flex-col gap-1.5 rounded-lg border border-line/70 bg-paper/80 px-2.5 py-2 sm:grid sm:grid-cols-[minmax(140px,1fr)_64px_74px_32px] sm:items-center sm:gap-2 sm:px-2 sm:py-1.5"
                        >
                          <div className="flex min-w-0 items-center justify-between gap-2 sm:contents">
                            <input
                              type="text"
                              aria-label={`Calentamiento ${w.name}`}
                              value={w.name}
                              onChange={(e) =>
                                actualizarItemWarmup(w.id, { name: e.target.value })
                              }
                              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-ink focus:border-line focus:bg-surface focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => eliminarItemWarmup(w.id)}
                              aria-label={`Quitar calentamiento ${w.name}`}
                              title="Quitar ejercicio de calentamiento"
                              className="mr-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent text-sm font-bold text-muted transition-colors hover:border-accent/30 hover:bg-accent/10 hover:text-accent sm:order-4 sm:mr-0"
                            >
                              ×
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:contents">
                            <div>
                              <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted sm:hidden">
                                Serie
                              </span>
                              <input
                                type="number"
                                min={1}
                                aria-label={`Series calentamiento ${w.name}`}
                                value={w.sets}
                                onChange={(e) =>
                                  actualizarItemWarmup(w.id, {
                                    sets: Number(e.target.value) || 1,
                                  })
                                }
                                className="sem-tabular min-h-[32px] w-full rounded border border-line bg-surface px-1.5 text-center text-xs font-semibold text-ink focus:border-accent focus:outline-none sm:order-2"
                              />
                            </div>
                            <div>
                              <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted sm:hidden">
                                Repes
                              </span>
                              <input
                                type="text"
                                aria-label={`Repes calentamiento ${w.name}`}
                                value={w.reps}
                                onChange={(e) =>
                                  actualizarItemWarmup(w.id, { reps: e.target.value })
                                }
                                className="sem-tabular min-h-[32px] w-full rounded border border-line bg-surface px-1.5 text-center text-xs font-semibold text-ink focus:border-accent focus:outline-none sm:order-3"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TarjetaWashi>

              {/* Tabla táctil de ejercicios */}
              <TarjetaWashi className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="sem-serif text-2xl text-ink">{diaActivo?.label}</h2>
                  <span className="text-[11px] text-muted">
                    Toca una fila para ver su anatomía e indicaciones
                  </span>
                </div>

                <div className="sm:-mx-1 sm:overflow-x-auto sm:px-1 pb-1">
                  <div className="space-y-2 sm:min-w-[650px]">
                    <div
                      className="rx-table-grid hidden sm:grid items-center gap-2.5 px-3 text-[11px] font-bold tracking-wider text-muted uppercase"
                      style={{
                        gridTemplateColumns:
                          'minmax(190px, 1.6fr) 68px 72px 76px 76px 84px',
                      }}
                    >
                      <div>Ejercicio</div>
                      <div className="text-center">Serie</div>
                      <div className="text-center">Kg</div>
                      <div className="text-center">Repes</div>
                      <div className="text-center">Desc.</div>
                      <div className="flex items-center justify-center" title="Candado IA">
                        <IconoCandadoWabiSabi bloqueado className="w-3.5 h-3.5 text-muted" />
                      </div>
                    </div>

                    {itemsDia.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setModoCatalogo('ejercicio');
                          setModalCatalogoAbierto(true);
                        }}
                        className="rx-row active rx-table-grid flex flex-col gap-2 w-full cursor-pointer rounded-xl border border-line border-l-4 border-l-accent bg-surface px-4 py-4 text-left sm:grid sm:grid-cols-[minmax(190px,1.6fr)_68px_72px_76px_76px_84px] sm:items-center sm:gap-2.5"
                      >
                        <div className="min-w-0 pr-1">
                          <div className="text-sm font-bold text-accent">
                            Día sin ejercicios todavía
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted">
                            Toca aquí para añadir tu primer ejercicio o pulsa ✦ Generar arriba.
                          </div>
                        </div>
                        <div className="hidden sm:block cell-pill rounded-lg border border-line bg-paper py-1.5 text-center text-xs text-muted">
                          —
                        </div>
                        <div className="hidden sm:block cell-pill rounded-lg border border-line bg-paper py-1.5 text-center text-xs text-muted">
                          —
                        </div>
                        <div className="hidden sm:block cell-pill rounded-lg border border-line bg-paper py-1.5 text-center text-xs text-muted">
                          —
                        </div>
                        <div className="hidden sm:block cell-pill rounded-lg border border-line bg-paper py-1.5 text-center text-xs text-muted">
                          —
                        </div>
                        <div className="hidden sm:block text-center text-xs text-muted">—</div>
                      </button>
                    ) : (
                      itemsDia.map((item, idx) => {
                        const esActiva = idx === indiceActivoSeguro;
                        return (
                          <div
                            key={item.id}
                            onClick={() => setFilaActivaIdx(idx)}
                            className={`rx-row rx-table-grid flex flex-col gap-2 rounded-xl border px-3 py-2.5 transition-colors sm:grid sm:grid-cols-[minmax(190px,1.6fr)_68px_72px_76px_76px_84px] sm:items-center sm:gap-2.5 ${
                              esActiva
                                ? 'active border-line border-l-4 border-l-accent bg-paper shadow-[0_6px_18px_rgba(37,37,32,0.06)]'
                                : 'border-line/60 bg-paper/50 hover:bg-paper sm:border-transparent'
                            }`}
                          >
                            {/* Sub-fila superior en móvil: nombre completo + candado + ✕ */}
                            <div className="flex items-start justify-between gap-2 sm:contents">
                              <div className="min-w-0 flex-1 pr-1 sm:order-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setFilaActivaIdx(idx);
                                    }}
                                    className={`cursor-pointer text-left text-sm leading-snug ${
                                      esActiva ? 'font-bold text-ink' : 'font-medium text-ink/85'
                                    }`}
                                  >
                                    {item.nameEs}
                                  </button>
                                  {item.isPrivate ? (
                                    <SelloHanko tono="neutro">
                                      <IconoCandadoWabiSabi bloqueado className="w-3 h-3" />
                                      <span>Solo para ti</span>
                                    </SelloHanko>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center justify-center gap-1 sm:order-6 sm:gap-1.5">
                                <button
                                  type="button"
                                  aria-pressed={item.isLocked}
                                  aria-label={
                                    item.isLocked
                                      ? `Bloqueado para IA: ${item.nameEs}`
                                      : `Editable por IA: ${item.nameEs}`
                                  }
                                  title={
                                    item.isLocked
                                      ? 'Quitar candado de protección IA'
                                      : 'Activar candado de protección IA'
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    alternarCandado(item.id);
                                  }}
                                  className={`inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition-colors ${
                                    item.isLocked
                                      ? 'bg-accent/12 text-accent border border-accent/40'
                                      : 'text-muted border border-line bg-surface hover:border-ink hover:text-ink'
                                  }`}
                                >
                                  <IconoCandadoWabiSabi bloqueado={item.isLocked} className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Eliminar ${item.nameEs}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    eliminarItem(item.id);
                                  }}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-xs text-muted transition-colors hover:border-accent/25 hover:bg-accent/10 hover:text-accent"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>

                            {/* Sub-fila inferior en móvil: grid 4 columnas Serie, Kg, Repes, Desc. */}
                            <div className="grid grid-cols-4 gap-1.5 sm:contents">
                              <div className="sm:order-2">
                                <span className="mb-0.5 block text-center text-[10px] font-bold uppercase tracking-wider text-muted sm:hidden">
                                  Serie
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  value={item.sets}
                                  aria-label={`Serie ${item.nameEs}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFilaActivaIdx(idx);
                                  }}
                                  onFocus={() => registrarFocusCelda(item.id, 'sets', item.sets)}
                                  onChange={(e) =>
                                    actualizarItem(item.id, { sets: Number(e.target.value) || 1 })
                                  }
                                  onBlur={(e) => manejarBlurCelda(item, 'sets', e.target.value)}
                                  className="cell-pill sem-tabular w-full rounded-lg border border-line bg-surface px-1 py-1.5 text-center text-sm font-bold text-ink focus:border-accent focus:outline-none"
                                />
                              </div>

                              <div className="sm:order-3">
                                <span className="mb-0.5 block text-center text-[10px] font-bold uppercase tracking-wider text-muted sm:hidden">
                                  Kg
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  max={400}
                                  step="0.5"
                                  value={item.targetWeightKg ?? ''}
                                  aria-label={`Kg ${item.nameEs}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFilaActivaIdx(idx);
                                  }}
                                  onFocus={() =>
                                    registrarFocusCelda(
                                      item.id,
                                      'targetWeightKg',
                                      item.targetWeightKg ?? '',
                                    )
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? '' : Number(e.target.value);
                                    actualizarItem(item.id, { targetWeightKg: val, weightKg: val });
                                  }}
                                  onBlur={(e) =>
                                    manejarBlurCelda(item, 'targetWeightKg', e.target.value)
                                  }
                                  className="cell-pill sem-tabular w-full rounded-lg border border-line bg-surface px-1 py-1.5 text-center text-sm font-bold text-ink focus:border-accent focus:outline-none"
                                />
                              </div>

                              <div className="sm:order-4">
                                <span className="mb-0.5 block text-center text-[10px] font-bold uppercase tracking-wider text-muted sm:hidden">
                                  Repes
                                </span>
                                <input
                                  type="text"
                                  value={item.targetReps}
                                  aria-label={`Repes ${item.nameEs}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFilaActivaIdx(idx);
                                  }}
                                  onFocus={() =>
                                    registrarFocusCelda(item.id, 'targetReps', item.targetReps)
                                  }
                                  onChange={(e) =>
                                    actualizarItem(item.id, { targetReps: e.target.value })
                                  }
                                  onBlur={(e) =>
                                    manejarBlurCelda(item, 'targetReps', e.target.value)
                                  }
                                  className="cell-pill sem-tabular w-full rounded-lg border border-line bg-surface px-1 py-1.5 text-center text-sm font-bold text-ink focus:border-accent focus:outline-none"
                                />
                              </div>

                              <div className="sm:order-5">
                                <span className="mb-0.5 block text-center text-[10px] font-bold uppercase tracking-wider text-muted sm:hidden">
                                  Desc.
                                </span>
                                <input
                                  type="text"
                                  value={
                                    item.restDisplay !== undefined
                                      ? item.restDisplay
                                      : `${item.restSeconds ?? 90}s`
                                  }
                                  aria-label={`Descanso ${item.nameEs}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFilaActivaIdx(idx);
                                  }}
                                  onFocus={() =>
                                    registrarFocusCelda(
                                      item.id,
                                      'restDisplay',
                                      item.restDisplay ?? `${item.restSeconds ?? 90}s`,
                                    )
                                  }
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const parsed = parseInt(raw, 10);
                                    actualizarItem(item.id, {
                                      restDisplay: raw,
                                      restSeconds: Number.isFinite(parsed)
                                        ? parsed
                                        : item.restSeconds,
                                    });
                                  }}
                                  onBlur={(e) =>
                                    manejarBlurCelda(item, 'restDisplay', e.target.value)
                                  }
                                  className="cell-pill sem-tabular w-full rounded-lg border border-line bg-surface px-1 py-1.5 text-center text-xs font-bold text-ink focus:border-accent focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Botón footer dashed */}
                <button
                  type="button"
                  onClick={() => setModalCatalogoAbierto(true)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-paper/60 px-3 py-3 text-xs font-semibold text-ink transition-colors hover:border-accent hover:bg-surface hover:text-accent"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-sm leading-none text-surface"
                  >
                    +
                  </span>
                  <span>Buscar ejercicio por nombre o grupo muscular</span>
                </button>
              </TarjetaWashi>

              {/* Inspector Biomecánico de la fila activa (colapsable por defecto en móvil < 768px) */}
              <TarjetaWashi>
                <button
                  type="button"
                  aria-expanded={inspectorMovilAbierto}
                  onClick={() => setInspectorMovilAbierto((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-left md:hidden"
                >
                  <span className="text-xs font-semibold text-ink">
                    {filaActiva ? `Inspector · ${filaActiva.nameEs}` : 'Inspector biomecánico'}
                  </span>
                  <svg
                    aria-hidden="true"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`shrink-0 text-muted transition-transform duration-200 ${
                      inspectorMovilAbierto ? 'rotate-180 text-ink' : ''
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                <div className={inspectorMovilAbierto ? 'mt-3 block md:mt-0' : 'hidden md:block'}>
                  {!filaActiva ? (
                    <p className="text-xs text-muted">
                      Selecciona o añade un ejercicio arriba para ver su grupo muscular, alternativa
                      en máquina ocupada y explicación para tu cliente.
                    </p>
                  ) : (
                    <div className="flex flex-col items-start gap-4 sm:flex-row">
                      <MediaAnatomicaMini
                        gifUrl={filaActiva.gifUrl}
                        alt={filaActiva.nameEs}
                        musculo={filaActiva.primaryMuscle}
                        resetKey={filaActiva.id}
                        imgClassName="w-28 h-28 rounded-xl object-cover border border-line bg-paper shrink-0"
                      />
                      <div className="min-w-0 w-full flex-1 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="meta-label text-[10px] font-semibold tracking-wider text-muted uppercase">
                                Ejercicio seleccionado · {filaActiva.primaryMuscle || 'General'}
                              </span>
                              {filaActiva.isPrivate ? (
                                <span className="stamp-terracotta inline-flex items-center gap-1 rounded border border-accent/60 bg-accent/5 px-2 py-0.5 text-[10px] font-bold text-accent uppercase">
                                  <IconoCandadoWabiSabi bloqueado className="w-3 h-3" />
                                  <span>Propio · Sin animación oficial</span>
                                </span>
                              ) : null}
                            </div>
                            <h3 className="sem-serif mt-0.5 text-lg text-ink">
                              Inspector · {filaActiva.nameEs}
                            </h3>
                          </div>

                          <span className="sem-tabular text-[11px] text-muted">
                            RIR <strong className="text-ink">{filaActiva.rir || '2'}</strong> · Tempo{' '}
                            <strong className="font-mono text-ink">{filaActiva.tempo || '3010'}</strong>{' '}
                            · Descanso{' '}
                            <strong className="text-ink">{filaActiva.restSeconds ?? 90}s</strong>
                          </span>
                        </div>

                        <div className="border-l-2 border-l-accent pl-3">
                          <label
                            htmlFor={`inspector-why-${filaActiva.id}`}
                            className="block font-semibold text-ink"
                          >
                            ¿Por qué este ejercicio?
                          </label>
                          <textarea
                            id={`inspector-why-${filaActiva.id}`}
                            rows={2}
                            value={filaActiva.whyNote || ''}
                            onChange={(e) => {
                              e.target.style.height = 'auto';
                              e.target.style.height = `${e.target.scrollHeight}px`;
                              actualizarItem(filaActiva.id, {
                                whyNote: e.target.value,
                                why: e.target.value,
                              });
                            }}
                            placeholder="Explica al cliente el beneficio biomecánico de este ejercicio…"
                            className="mt-1 min-h-[56px] w-full resize-none rounded-lg border border-line bg-paper px-3 py-2 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="text-muted">
                            Alternativa si la máquina está ocupada:{' '}
                            <strong className="text-ink">
                              {filaActiva.alt || 'Variante equivalente en polea'}
                            </strong>
                          </span>

                          {filaActiva.isPrivate ? (
                            filaActiva.animRequested ? (
                              <span className="stamp-olive inline-flex items-center rounded border border-olive/60 bg-olive/10 px-2.5 py-1 text-[10px] font-bold text-olive uppercase">
                                ✓ Solicitud enviada a SEM
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={solicitandoAnimIdx === indiceActivoSeguro}
                                onClick={solicitarAnimacionFilaActiva}
                                className="sword-terracotta cursor-pointer rounded-lg border border-accent bg-accent px-3 py-1 text-[11px] font-semibold text-surface disabled:opacity-60"
                              >
                                {solicitandoAnimIdx === indiceActivoSeguro
                                  ? 'Enviando...'
                                  : '✦ Solicitar animación a SEM'}
                              </button>
                            )
                          ) : null}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </TarjetaWashi>
            </div>

            {/* Derecha: Copiloto IA Reactivo Sticky (colapsable por defecto en móvil < 768px) */}
            <div className="min-w-0 xl:col-span-4">
              <div className="mb-2 md:hidden">
                <button
                  type="button"
                  aria-expanded={copilotoMovilAbierto}
                  onClick={() => setCopilotoMovilAbierto((v) => !v)}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-4 py-2.5 text-left text-xs font-semibold text-ink"
                >
                  <span>✦ Copiloto IA</span>
                  <svg
                    aria-hidden="true"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`shrink-0 text-muted transition-transform duration-200 ${
                      copilotoMovilAbierto ? 'rotate-180 text-ink' : ''
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
              </div>
              <div className={copilotoMovilAbierto ? 'block' : 'hidden md:block'}>
                <CopilotoIaPanel
                  key={`${clienteActivoId}:${mesociclo?.id || 'none'}`}
                  mesocycleId={mesociclo.id}
                  clientProfileId={ES_UUID_RE.test(String(clienteActivoId || '')) ? clienteActivoId : undefined}
                  lockedExerciseIds={lockedExerciseIds}
                  previousExercises={itemsDia.map((it) => ({
                    id: it.id,
                    exercise_id: it.exerciseId,
                    name_es: it.nameEs || it.name,
                    sets_count: it.sets,
                    target_reps: it.targetReps,
                    target_weight_kg: it.targetWeightKg,
                    rest_seconds: it.restSeconds,
                    is_locked_by_trainer: Boolean(it.isLocked),
                  }))}
                  mensajesChat={mensajesIa}
                  onAgregarMensajeChat={agregarMensajeChat}
                  onAplicarComandoIa={aplicarComandoCopiloto}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================
          4 MODALES DEL ESTUDIO DE PRESCRIPCIÓN
          ================================================================ */}
      <ModalImportarExcel
        abierto={modalExcelAbierto}
        onCerrar={() => setModalExcelAbierto(false)}
        clienteNombre={clienteActual.name}
        onImportar={manejarImportarExcelConfirmado}
      />

      <ModalCatalogoEjercicios
        abierto={modalCatalogoAbierto}
        onCerrar={() => setModalCatalogoAbierto(false)}
        modo={modoCatalogo}
        catalogoBase={CATALOGO_BASE}
        ejerciciosPrivados={ejerciciosPrivados}
        onAgregarEjercicio={(ex, esPrivado) => {
          if (modoCatalogo === 'warmup') {
            agregarWarmupAlDia(ex);
          } else {
            agregarItemAlDia(ex, esPrivado);
          }
        }}
        onCrearEjercicioPrivado={(nuevoPrivado) => {
          setEjerciciosPrivados((prev) => [nuevoPrivado, ...prev]);
        }}
      />

      <ModalNuevoMesociclo
        abierto={modalNuevoMesoAbierto}
        onCerrar={() => setModalNuevoMesoAbierto(false)}
        cliente={clienteActual}
        cantidadMesociclos={mesociclosCliente.length}
        onMesocicloCreado={(creado) => {
          setClienteSinMesociclos(false);
          setMesociclosCliente((prev) => [creado, ...prev]);
          abrirSemanaEnEstudio(creado, 1, 0);
          notificarEstado(
            `✓ ${creado.title} creado. Añade ejercicios o pulsa ✦ Generar.`,
          );
        }}
      />

      <ModalAnadirDia
        abierto={modalAnadirDiaAbierto}
        onCerrar={() => setModalAnadirDiaAbierto(false)}
        numeroSiguienteDia={(semanaActiva?.days?.length || 0) + 1}
        mesocycleId={mesociclo.id}
        weekId={semanaActiva?.id}
        clienteSinMesociclos={
          clienteSinMesociclos ||
          (ES_UUID_RE.test(String(clienteActivoId || '')) &&
            !ES_UUID_RE.test(String(mesociclo?.id || '')))
        }
        onBloqueadoDiaCero={() => {
          notificarEstado(
            'Crea primero un mesociclo real con «+ Nuevo Mesociclo» antes de añadir días.',
          );
        }}
        onDiaCreado={(nuevoDia) => {
          if (!semanaActiva) return;
          const diaConProtocolo = {
            ...nuevoDia,
            warmupProtocol: Array.isArray(nuevoDia.warmupProtocol)
              ? normalizarProtocoloWarmup(nuevoDia.warmupProtocol)
              : [],
          };
          setMesociclo((prev) => ({
            ...prev,
            weeks: prev.weeks.map((w) =>
              w.id === semanaActiva.id ? { ...w, days: [...w.days, diaConProtocolo] } : w,
            ),
          }));
          setDiaActivoId(diaConProtocolo.id);
          setFilaActivaIdx(0);
          notificarEstado(`✓ Día "${diaConProtocolo.label}" agregado a la semana.`);
        }}
      />
    </div>
  );
}

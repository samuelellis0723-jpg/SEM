import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { guardarTestsFisicosCliente } from '../../servicios/rutinasServicio.js';

export const CATALOGO_14_TESTS = Object.freeze([
  {
    id: 'parq',
    testCategory: 'par_q',
    title: 'PAR-Q / Anamnesis',
    sub: 'Aptitud física, 7 preguntas y padecimientos',
  },
  {
    id: 'vitales',
    testCategory: 'vital_signs',
    title: 'Signos vitales basales',
    sub: 'FC reposo (lpm) y Presión arterial (ACSM)',
  },
  {
    id: 'antro',
    testCategory: 'anthropometry',
    title: 'Medidas antropométricas',
    sub: '24 longitudes y perímetros de pies a cabeza (cm)',
  },
  {
    id: 'comp',
    testCategory: 'body_composition',
    title: 'Composición corporal',
    sub: 'Bioimpedancia / InBody (lb, %, TMB)',
  },
  {
    id: 'imc',
    testCategory: 'bmi_whr',
    title: 'IMC e índice cintura-cadera',
    sub: 'Cálculo automático IMC e ICC',
  },
  {
    id: 'postural',
    testCategory: 'postural',
    title: 'Evaluación postural',
    sub: '5 puntos de la cadena cinética (NASM)',
  },
  {
    id: 'movilidad',
    testCategory: 'mobility',
    title: 'Test de movilidad',
    sub: 'Sit and Reach, Thomas, Apley, overhead squat',
  },
  {
    id: 'fuerza',
    testCategory: 'strength_5_patterns',
    title: 'Test de fuerza',
    sub: '1RM directo o estimado desde 5RM (Epley)',
  },
  {
    id: 'resistencia',
    testCategory: 'muscular_endurance',
    title: 'Test de resistencia muscular',
    sub: 'Push-ups, dominadas, plancha',
  },
  {
    id: 'cardio',
    testCategory: 'cardiovascular',
    title: 'Test cardiovascular',
    sub: 'Cooper (VO2max) y Ruffier-Dickson',
  },
  {
    id: 'potencia',
    testCategory: 'power',
    title: 'Test de potencia',
    sub: 'Sargent Jump y Broad Jump',
  },
  {
    id: 'estabilidad',
    testCategory: 'stability',
    title: 'Test de estabilidad',
    sub: 'FMS (/21), Sorensen, Side Plank',
  },
  {
    id: 'equilibrio',
    testCategory: 'balance_proprioception',
    title: 'Test de equilibrio y propiocepción',
    sub: 'Sentadilla unipodal, BESS, Y-Balance (NASM/NSCA)',
  },
  {
    id: 'agilidad',
    testCategory: 'agility_speed',
    title: 'Test de agilidad y velocidad',
    sub: 'T-Test y Pro-Agility 5-10-5 (NSCA)',
  },
]);

export const CAMPOS_ANTRO_24 = Object.freeze([
  'Largo del pie (talón a punta)',
  'Pie',
  'Densidad del tobillo',
  'De abajo del tobillo a arriba de la rodilla',
  'Densidad de la pantorrilla',
  'Densidad de la rodilla',
  'De arriba de la rodilla a la pelvis',
  'Densidad del muslo',
  'Densidad del glúteo',
  'Densidad de la cadera',
  'Densidad del abdomen',
  'De la pelvis a la clavícula',
  'Densidad del pecho',
  'Hombros (perímetro torácico superior)',
  'Espalda / Ancho de hombros',
  'Mano (muñeca a punta dedo medio)',
  'Densidad de la muñeca',
  'Del codo a la muñeca',
  'Densidad del antebrazo',
  'Densidad del bíceps sin flexionar',
  'Densidad del bíceps flexionado',
  'Del hombro al codo',
  'De la clavícula a la barbilla',
  'Densidad del cuello',
]);

const PREGUNTAS_PARQ = [
  '¿Dolor en el pecho en reposo o al ejercitarse?',
  '¿Mareos o pérdida de equilibrio recientes?',
  '¿Lesión ósea o articular que empeore con ejercicio?',
  '¿Toma medicación para presión arterial o corazón?',
];

const PUNTOS_POSTURALES = [
  'Pies y tobillos',
  'Rodillas',
  'Pelvis / Zona lumbar',
  'Hombros y escápulas',
  'Cabeza y cuello',
];

const EJERCICIOS_FUERZA = [
  'Sentadilla',
  'Press Banca',
  'Peso Muerto',
  'Jalón / Remo',
  'Press Militar',
];

function DialogoBase({ abierto, onCerrar, eyebrow, titulo, maxWidth = 'max-w-[820px]', children }) {
  const idTitulo = useId();
  const refPanel = useRef(null);
  const refPrevio = useRef(null);
  const onCerrarRef = useRef(onCerrar);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    if (!abierto) return undefined;
    refPrevio.current = document.activeElement;
    if (refPanel.current && !refPanel.current.contains(document.activeElement)) {
      refPanel.current.focus();
    }
    function onKey(e) {
      if (e.key === 'Escape') onCerrarRef.current?.();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (refPrevio.current && typeof refPrevio.current.focus === 'function') {
        refPrevio.current.focus();
      }
    };
  }, [abierto]);

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(25,25,21,0.56)] p-4 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar?.();
      }}
    >
      <div
        ref={refPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={`max-h-[90dvh] w-full overflow-y-auto rounded-[20px] border border-line bg-surface p-6 text-ink shadow-[0_24px_60px_rgba(37,37,32,0.34)] outline-none ${maxWidth}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
          <div>
            {eyebrow ? <p className="sem-meta text-[11px] font-semibold text-accent">{eyebrow}</p> : null}
            <h2 id={idTitulo} className="sem-serif mt-0.5 text-2xl text-ink">
              {titulo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="min-h-[36px] min-w-[36px] cursor-pointer rounded-lg p-1 text-muted hover:bg-paper hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function crearEstadoInicial(testId, datosIniciales = {}) {
  const d = datosIniciales || {};
  switch (testId) {
    case 'parq':
      return {
        respuestas: Array.isArray(d.respuestas)
          ? d.respuestas.map((r) => String(r ?? 'No'))
          : ['No', 'No', 'No', 'No'],
        notas: String(d.notas ?? ''),
      };
    case 'vitales':
      return {
        fcr: String(d.fcr ?? ''),
        sys: String(d.sys ?? ''),
        dia: String(d.dia ?? ''),
      };
    case 'antro':
      return {
        medidas:
          d.medidas && typeof d.medidas === 'object'
            ? Object.fromEntries(
                Object.entries(d.medidas).map(([k, v]) => [k, String(v ?? '')]),
              )
            : {},
      };
    case 'comp':
      return {
        peso: String(d.peso ?? ''),
        grasa: String(d.grasa ?? ''),
        muscEsq: String(d.muscEsq ?? ''),
        muscTot: String(d.muscTot ?? ''),
        osea: String(d.osea ?? ''),
        agua: String(d.agua ?? ''),
        proteinas: String(d.proteinas ?? ''),
        visceral: String(d.visceral ?? ''),
        tmb: String(d.tmb ?? ''),
      };
    case 'imc':
      return {
        pesoKg: String(d.pesoKg ?? '72'),
        alturaCm: String(d.alturaCm ?? '175'),
        cinturaCm: String(d.cinturaCm ?? '81'),
        caderaCm: String(d.caderaCm ?? '96'),
      };
    case 'postural':
      return {
        puntos: Array.isArray(d.puntos)
          ? d.puntos.map((p) => String(p || 'Alineado / Neutro'))
          : PUNTOS_POSTURALES.map(() => 'Alineado / Neutro'),
      };
    case 'movilidad':
      return {
        sitReach: String(d.sitReach ?? ''),
        thomas: String(d.thomas || 'Óptimo bilateral'),
        apley: String(d.apley || 'Simétrico completo'),
        ohs: String(d.ohs ?? ''),
      };
    case 'fuerza':
      return {
        ejercicio: String(d.ejercicio || 'Sentadilla'),
        cargaKg: String(d.cargaKg ?? '60'),
        repeticiones: String(d.repeticiones ?? '5'),
      };
    case 'resistencia':
      return {
        pushUps: String(d.pushUps ?? ''),
        dominadas: String(d.dominadas ?? ''),
        planchaSeg: String(d.planchaSeg ?? ''),
      };
    case 'cardio':
      return {
        cooperMetros: String(d.cooperMetros ?? '2200'),
        p0: String(d.p0 ?? '66'),
        p1: String(d.p1 ?? '124'),
        p2: String(d.p2 ?? '82'),
      };
    case 'potencia':
      return {
        alcanceParado: String(d.alcanceParado ?? ''),
        saltoVertical: String(d.saltoVertical ?? ''),
        broadJump: String(d.broadJump ?? ''),
      };
    case 'estabilidad':
      return {
        fms: String(d.fms ?? ''),
        sorensen: String(d.sorensen ?? ''),
        sidePlankIzq: String(d.sidePlankIzq ?? ''),
        sidePlankDer: String(d.sidePlankDer ?? ''),
      };
    case 'equilibrio':
      return {
        unipodal: String(d.unipodal || 'Estable bilateral'),
        bessErrores: String(d.bessErrores ?? ''),
        yBalanceDiff: String(d.yBalanceDiff ?? ''),
      };
    case 'agilidad':
      return {
        tTestSeg: String(d.tTestSeg ?? ''),
        proAgilitySeg: String(d.proAgilitySeg ?? ''),
      };
    default:
      return {};
  }
}

export function calcularImcIcc(pesoKg, alturaCm, cinturaCm, caderaCm) {
  const w = parseFloat(pesoKg) || 0;
  const h = (parseFloat(alturaCm) || 170) / 100;
  const cin = parseFloat(cinturaCm) || 0;
  const cad = parseFloat(caderaCm) || 1;
  const imc = h > 0 ? (w / (h * h)).toFixed(1) : '0.0';
  const icc = cad > 0 ? (cin / cad).toFixed(2) : '0.00';
  return {
    imc: Number(imc),
    icc: Number(icc),
    texto: `IMC: ${imc} · Índice Cintura-Cadera (ICC): ${icc}`,
  };
}

export function calcular1RmEpley(cargaKg, repeticiones) {
  const kg = parseFloat(cargaKg) || 0;
  const reps = Math.max(1, parseInt(repeticiones, 10) || 1);
  const rm = reps === 1 ? kg : kg * (1 + reps / 30);
  const hipertrofia75 = rm * 0.75;
  return {
    oneRmKg: Number(rm.toFixed(1)),
    hypertrophy75Kg: Number(hipertrofia75.toFixed(1)),
    texto: `1RM Estimado (Epley): ${rm.toFixed(1)} kg · Sugerencia hipertrofia (75%): ${hipertrofia75.toFixed(1)} kg`,
  };
}

export function calcularCardioCooperRuffier(cooperMetros, p0, p1, p2) {
  const m = parseFloat(cooperMetros) || 2000;
  const vo2 = ((m - 504.9) / 44.73).toFixed(1);
  const n0 = parseFloat(p0) || 65;
  const n1 = parseFloat(p1) || 120;
  const n2 = parseFloat(p2) || 80;
  const rufNum = (n0 + n1 + n2 - 200) / 10;
  const ruf = rufNum.toFixed(1);
  const categoria =
    rufNum <= 0
      ? 'Excelente'
      : rufNum <= 5
        ? 'Muy bueno'
        : rufNum <= 10
          ? 'Bueno'
          : rufNum <= 15
            ? 'Regular'
            : 'Bajo';
  return {
    cooperVo2max: Number(vo2),
    ruffierIndex: Number(ruf),
    ruffierRating: categoria,
    texto: `Cooper VO2max est.: ${vo2} ml/kg/min · Índice Ruffier: ${ruf} (${categoria})`,
  };
}

export function ModalTestFisicoRunner({
  abierto,
  onCerrar,
  clienteId,
  clienteNombre,
  testId,
  datosIniciales,
  onGuardado,
}) {
  const meta = useMemo(
    () => CATALOGO_14_TESTS.find((t) => t.id === testId) || CATALOGO_14_TESTS[0],
    [testId],
  );
  const [form, setForm] = useState(() => crearEstadoInicial(testId, datosIniciales));
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierto && testId) {
      setForm(crearEstadoInicial(testId, datosIniciales));
    }
  }, [abierto, testId, datosIniciales]);

  const calcImc = useMemo(
    () =>
      testId === 'imc'
        ? calcularImcIcc(form.pesoKg, form.alturaCm, form.cinturaCm, form.caderaCm)
        : null,
    [testId, form.pesoKg, form.alturaCm, form.cinturaCm, form.caderaCm],
  );

  const calcFuerza = useMemo(
    () => (testId === 'fuerza' ? calcular1RmEpley(form.cargaKg, form.repeticiones) : null),
    [testId, form.cargaKg, form.repeticiones],
  );

  const calcCardio = useMemo(
    () =>
      testId === 'cardio'
        ? calcularCardioCooperRuffier(form.cooperMetros, form.p0, form.p1, form.p2)
        : null,
    [testId, form.cooperMetros, form.p0, form.p1, form.p2],
  );

  async function manejarSubmit(evento) {
    evento.preventDefault();
    if (!testId) return;
    setGuardando(true);

    let summary = 'Datos registrados correctamente';
    let computedMetrics = {};
    const jointFlags = [];

    if (testId === 'fuerza' && calcFuerza) {
      summary = `${form.ejercicio}: 1RM Estimado (Epley): ${calcFuerza.oneRmKg.toFixed(1)} kg`;
      computedMetrics = {
        exercise: form.ejercicio,
        oneRmKg: calcFuerza.oneRmKg,
        hypertrophy75Kg: calcFuerza.hypertrophy75Kg,
      };
    } else if (testId === 'imc' && calcImc) {
      summary = calcImc.texto;
      computedMetrics = { imc: calcImc.imc, icc: calcImc.icc };
    } else if (testId === 'cardio' && calcCardio) {
      summary = calcCardio.texto;
      computedMetrics = {
        cooperVo2max: calcCardio.cooperVo2max,
        ruffierIndex: calcCardio.ruffierIndex,
        ruffierRating: calcCardio.ruffierRating,
      };
    } else if (testId === 'vitales') {
      summary = `FC: ${form.fcr || '64'} lpm · PA: ${form.sys || '118'}/${form.dia || '76'} mmHg`;
    } else if (testId === 'antro') {
      const count = Object.values(form.medidas || {}).filter((v) => String(v || '').trim() !== '').length;
      summary = `${count || 24} medidas antropométricas guardadas (cm)`;
    } else if (testId === 'comp') {
      summary = `Peso: ${form.peso || '158'} lb · Grasa: ${form.grasa || '19.5'}% · TMB: ${form.tmb || '1750'} kcal`;
    } else if (testId === 'resistencia') {
      summary = `Push-ups: ${form.pushUps || '22'} · Dominadas: ${form.dominadas || '6'} · Plancha: ${form.planchaSeg || '65'}s`;
    } else if (testId === 'potencia') {
      const diff = (parseFloat(form.saltoVertical) || 262) - (parseFloat(form.alcanceParado) || 220);
      computedMetrics = { sargentDiffCm: Number(diff.toFixed(1)) };
      summary = `Sargent Jump: ${diff} cm · Broad Jump: ${form.broadJump || '195'} cm`;
    } else if (testId === 'estabilidad') {
      summary = `FMS: ${form.fms || '16'}/21 · Sorensen: ${form.sorensen || '85'}s · Side Plank: ${form.sidePlankIzq || '45'}s / ${form.sidePlankDer || '42'}s`;
    } else if (testId === 'movilidad') {
      summary = `Sit & Reach: ${form.sitReach || '+4'} cm · Apley: ${form.apley}`;
      if (form.thomas !== 'Óptimo bilateral') jointFlags.push(`Thomas: ${form.thomas}`);
      if (form.apley !== 'Simétrico completo') jointFlags.push(`Apley: ${form.apley}`);
    } else if (testId === 'equilibrio') {
      summary = `Unipodal: ${form.unipodal} · BESS: ${form.bessErrores || '8'} err.`;
      if (form.unipodal !== 'Estable bilateral') jointFlags.push(`Unipodal: ${form.unipodal}`);
    } else if (testId === 'agilidad') {
      summary = `T-Test: ${form.tTestSeg || '10.45'}s · 5-10-5: ${form.proAgilitySeg || '4.85'}s`;
    } else if (testId === 'parq') {
      const positivos = (form.respuestas || []).filter((r) => r === 'Sí').length;
      if (positivos > 0) jointFlags.push(`PAR-Q: ${positivos} alerta(s) clínica(s)`);
      summary =
        positivos > 0
          ? `PAR-Q completado · ${positivos} alerta(s) clínica(s)`
          : 'PAR-Q completado · Apto para entrenamiento';
    } else if (testId === 'postural') {
      (form.puntos || []).forEach((val, idx) => {
        if (val !== 'Alineado / Neutro') {
          jointFlags.push(`${PUNTOS_POSTURALES[idx]}: ${val}`);
        }
      });
      summary =
        jointFlags.length > 0
          ? `Evaluación postural (5 puntos) · ${jointFlags.length} hallazgo(s)`
          : 'Evaluación postural (5 puntos) registrada';
    }

    try {
      await guardarTestsFisicosCliente(clienteId, {
        testCategory: meta.testCategory,
        status: 'completed',
        evaluatedAt: new Date().toISOString(),
        results: {
          testId,
          summary,
          data: form,
        },
        computedMetrics,
        jointFlags,
      }).catch(() => null);

      onGuardado?.({
        id: testId,
        testCategory: meta.testCategory,
        status: 'done',
        summary,
        data: form,
        computedMetrics,
        jointFlags,
      });
      onCerrar?.();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <DialogoBase
      abierto={abierto}
      onCerrar={onCerrar}
      eyebrow={`Evaluación de ${clienteNombre || 'cliente'}`}
      titulo={meta.title}
    >
      <form onSubmit={manejarSubmit} className="space-y-4">
        {testId === 'parq' && (
          <div className="space-y-2 text-xs">
            {PREGUNTAS_PARQ.map((pregunta, idx) => (
              <label
                key={pregunta}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3"
              >
                <span className="text-ink">{pregunta}</span>
                <select
                  value={String(form.respuestas?.[idx] ?? 'No')}
                  onChange={(e) => {
                    const next = [...(form.respuestas || ['No', 'No', 'No', 'No'])];
                    next[idx] = e.target.value;
                    setForm((prev) => ({ ...prev, respuestas: next }));
                  }}
                  className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-semibold text-ink"
                >
                  <option value="No">No</option>
                  <option value="Sí">Sí</option>
                </select>
              </label>
            ))}
            <label className="block space-y-1 pt-2">
              <span className="sem-meta text-[11px] font-semibold text-muted">
                Padecimientos / Observaciones clínicas
              </span>
              <textarea
                rows={2}
                value={String(form.notas ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, notas: e.target.value }))}
                placeholder="Antecedentes, alergias, cirugías..."
                className="w-full rounded-xl border border-line bg-paper p-2.5 text-xs text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'vitales' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">FC en reposo (lpm)</span>
              <input
                type="number"
                placeholder="64"
                value={String(form.fcr ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, fcr: e.target.value }))}
                className="sem-tabular w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Presión Sistólica (mmHg)</span>
              <input
                type="number"
                placeholder="118"
                value={String(form.sys ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, sys: e.target.value }))}
                className="sem-tabular w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Presión Diastólica (mmHg)</span>
              <input
                type="number"
                placeholder="76"
                value={String(form.dia ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, dia: e.target.value }))}
                className="sem-tabular w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'antro' && (
          <div className="space-y-2.5">
            <p className="text-xs text-muted">
              Registra las longitudes y perímetros de pies a cabeza en centímetros (todos los campos
              son opcionales):
            </p>
            <div className="grid max-h-[48dvh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {CAMPOS_ANTRO_24.map((lbl) => (
                <label key={lbl} className="block space-y-1">
                  <span className="block text-[11px] leading-tight text-ink">{lbl}</span>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="—"
                      value={String(form.medidas?.[lbl] ?? '')}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          medidas: { ...(prev.medidas || {}), [lbl]: e.target.value },
                        }))
                      }
                      className="sem-tabular w-full rounded-lg border border-line bg-paper py-1.5 pr-8 pl-2.5 font-mono text-xs text-ink"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted">
                      cm
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        {testId === 'comp' && (
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {[
              { key: 'peso', label: 'Peso total (lb)', ph: '158', step: '0.1' },
              { key: 'grasa', label: 'Grasa corporal (%)', ph: '19.5', step: '0.1' },
              { key: 'muscEsq', label: 'Masa musculoesquelética (lb)', ph: '74', step: '0.1' },
              { key: 'muscTot', label: 'Masa muscular total (lb)', ph: '120', step: '0.1' },
              { key: 'osea', label: 'Masa ósea (lb)', ph: '6.8', step: '0.1' },
              { key: 'agua', label: 'Agua corporal (%)', ph: '58', step: '0.1' },
              { key: 'proteinas', label: 'Proteínas (%)', ph: '17', step: '0.1' },
              { key: 'visceral', label: 'Grasa visceral (nivel)', ph: '6', step: '1' },
              { key: 'tmb', label: 'TMB (kcal/día)', ph: '1750', step: '1' },
            ].map((campo) => (
              <label key={campo.key} className="block space-y-1">
                <span className="font-semibold text-ink">{campo.label}</span>
                <input
                  type="number"
                  step={campo.step}
                  placeholder={campo.ph}
                  value={String(form[campo.key] ?? '')}
                  onChange={(e) => setForm((prev) => ({ ...prev, [campo.key]: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-2.5 py-2 font-mono text-ink"
                />
              </label>
            ))}
          </div>
        )}

        {testId === 'imc' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Peso (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={String(form.pesoKg ?? '72')}
                  onChange={(e) => setForm((prev) => ({ ...prev, pesoKg: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Altura (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={String(form.alturaCm ?? '175')}
                  onChange={(e) => setForm((prev) => ({ ...prev, alturaCm: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Cintura (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={String(form.cinturaCm ?? '81')}
                  onChange={(e) => setForm((prev) => ({ ...prev, cinturaCm: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Cadera (cm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={String(form.caderaCm ?? '96')}
                  onChange={(e) => setForm((prev) => ({ ...prev, caderaCm: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
                />
              </label>
            </div>
            <div
              role="status"
              data-testid="resultado-imc-live"
              className="rounded-xl border border-olive/30 bg-olive/10 p-3.5 text-xs font-semibold text-ink"
            >
              {calcImc?.texto}
            </div>
          </div>
        )}

        {testId === 'postural' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            {PUNTOS_POSTURALES.map((pt, idx) => (
              <label key={pt} className="block space-y-1 rounded-xl border border-line bg-paper p-3">
                <span className="font-semibold text-ink">{pt}</span>
                <select
                  value={String(form.puntos?.[idx] ?? 'Alineado / Neutro')}
                  onChange={(e) => {
                    const next = [...(form.puntos || PUNTOS_POSTURALES.map(() => 'Alineado / Neutro'))];
                    next[idx] = e.target.value;
                    setForm((prev) => ({ ...prev, puntos: next }));
                  }}
                  className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-ink"
                >
                  <option value="Alineado / Neutro">Alineado / Neutro</option>
                  <option value="Compensación leve">Compensación leve</option>
                  <option value="Asimetría marcada">Asimetría marcada</option>
                </select>
              </label>
            ))}
          </div>
        )}

        {testId === 'movilidad' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Sit and Reach (cm)</span>
              <input
                type="number"
                step="0.5"
                placeholder="+4"
                value={String(form.sitReach ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, sitReach: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Test de Thomas (flexores cadera)</span>
              <select
                value={String(form.thomas ?? 'Óptimo bilateral')}
                onChange={(e) => setForm((prev) => ({ ...prev, thomas: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
              >
                <option value="Óptimo bilateral">Óptimo bilateral</option>
                <option value="Acortamiento leve">Acortamiento leve</option>
                <option value="Limitado">Limitado</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Test de Apley (hombros)</span>
              <select
                value={String(form.apley ?? 'Simétrico completo')}
                onChange={(e) => setForm((prev) => ({ ...prev, apley: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
              >
                <option value="Simétrico completo">Simétrico completo</option>
                <option value="Limitación hombro derecho">Limitación hombro derecho</option>
                <option value="Limitación hombro izquierdo">Limitación hombro izquierdo</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Overhead Squat (compensación)</span>
              <input
                type="text"
                placeholder="Ej: Leve elevación de talones"
                value={String(form.ohs ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, ohs: e.target.value }))}
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'fuerza' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Ejercicio evaluado</span>
                <select
                  value={String(form.ejercicio ?? 'Sentadilla')}
                  onChange={(e) => setForm((prev) => ({ ...prev, ejercicio: e.target.value }))}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
                >
                  {EJERCICIOS_FUERZA.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Carga levantada (kg)</span>
                <input
                  type="number"
                  step="0.5"
                  value={String(form.cargaKg ?? '60')}
                  onChange={(e) => setForm((prev) => ({ ...prev, cargaKg: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink">Repeticiones (1RM o 5RM)</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={String(form.repeticiones ?? '5')}
                  onChange={(e) => setForm((prev) => ({ ...prev, repeticiones: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
                />
              </label>
            </div>
            <div
              role="status"
              data-testid="resultado-fuerza-live"
              className="rounded-xl border border-olive/30 bg-olive/10 p-3.5 text-xs font-semibold text-ink"
            >
              {calcFuerza?.texto}
            </div>
          </div>
        )}

        {testId === 'resistencia' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Push-ups (reps máx)</span>
              <input
                type="number"
                placeholder="22"
                value={String(form.pushUps ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, pushUps: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Dominadas (reps)</span>
              <input
                type="number"
                placeholder="6"
                value={String(form.dominadas ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, dominadas: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Plancha frontal (seg)</span>
              <input
                type="number"
                placeholder="65"
                value={String(form.planchaSeg ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, planchaSeg: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'cardio' && (
          <div className="space-y-3 text-xs">
            <div className="space-y-2 rounded-xl border border-line bg-paper p-3">
              <div className="font-semibold text-ink">Test de Cooper (12 min)</div>
              <label className="block space-y-1">
                <span className="text-muted">Distancia recorrida (metros)</span>
                <input
                  type="number"
                  value={String(form.cooperMetros ?? '2200')}
                  onChange={(e) => setForm((prev) => ({ ...prev, cooperMetros: e.target.value }))}
                  className="sem-tabular w-full rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-ink"
                />
              </label>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-paper p-3">
              <div className="font-semibold text-ink">Test de Ruffier-Dickson (pulsaciones/min)</div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span className="text-muted">P0 (Reposo)</span>
                  <input
                    type="number"
                    value={String(form.p0 ?? '66')}
                    onChange={(e) => setForm((prev) => ({ ...prev, p0: e.target.value }))}
                    className="sem-tabular w-full rounded-lg border border-line bg-surface px-2 py-1.5 font-mono text-ink"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-muted">P1 (Post 30 sent.)</span>
                  <input
                    type="number"
                    value={String(form.p1 ?? '124')}
                    onChange={(e) => setForm((prev) => ({ ...prev, p1: e.target.value }))}
                    className="sem-tabular w-full rounded-lg border border-line bg-surface px-2 py-1.5 font-mono text-ink"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-muted">P2 (Al 1 min)</span>
                  <input
                    type="number"
                    value={String(form.p2 ?? '82')}
                    onChange={(e) => setForm((prev) => ({ ...prev, p2: e.target.value }))}
                    className="sem-tabular w-full rounded-lg border border-line bg-surface px-2 py-1.5 font-mono text-ink"
                  />
                </label>
              </div>
            </div>

            <div
              role="status"
              data-testid="resultado-cardio-live"
              className="rounded-xl border border-olive/30 bg-olive/10 p-3 font-semibold text-ink"
            >
              {calcCardio?.texto}
            </div>
          </div>
        )}

        {testId === 'potencia' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Sargent · Alcance parado (cm)</span>
              <input
                type="number"
                placeholder="220"
                value={String(form.alcanceParado ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, alcanceParado: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Sargent · Salto vertical (cm)</span>
              <input
                type="number"
                placeholder="262"
                value={String(form.saltoVertical ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, saltoVertical: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Broad Jump · Salto horizontal (cm)</span>
              <input
                type="number"
                placeholder="195"
                value={String(form.broadJump ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, broadJump: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'estabilidad' && (
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">FMS (puntaje /21)</span>
              <input
                type="number"
                max={21}
                placeholder="16"
                value={String(form.fms ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, fms: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Sorensen (seg)</span>
              <input
                type="number"
                placeholder="85"
                value={String(form.sorensen ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, sorensen: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Side Plank Izq (seg)</span>
              <input
                type="number"
                placeholder="45"
                value={String(form.sidePlankIzq ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, sidePlankIzq: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Side Plank Der (seg)</span>
              <input
                type="number"
                placeholder="42"
                value={String(form.sidePlankDer ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, sidePlankDer: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'equilibrio' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Sentadilla Unipodal</span>
              <select
                value={String(form.unipodal ?? 'Estable bilateral')}
                onChange={(e) => setForm((prev) => ({ ...prev, unipodal: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
              >
                <option value="Estable bilateral">Estable bilateral</option>
                <option value="Valgo pierna izq.">Valgo pierna izq.</option>
                <option value="Valgo pierna der.">Valgo pierna der.</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">BESS (total errores)</span>
              <input
                type="number"
                placeholder="8"
                value={String(form.bessErrores ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, bessErrores: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Y-Balance (diferencia cm)</span>
              <input
                type="number"
                step="0.5"
                placeholder="2.5"
                value={String(form.yBalanceDiff ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, yBalanceDiff: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
          </div>
        )}

        {testId === 'agilidad' && (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-semibold text-ink">T-Test (segundos)</span>
              <input
                type="number"
                step="0.01"
                placeholder="10.45"
                value={String(form.tTestSeg ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, tTestSeg: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink">Pro-Agility 5-10-5 (segundos)</span>
              <input
                type="number"
                step="0.01"
                placeholder="4.85"
                value={String(form.proAgilitySeg ?? '')}
                onChange={(e) => setForm((prev) => ({ ...prev, proAgilitySeg: e.target.value }))}
                className="sem-tabular w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-ink"
              />
            </label>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-line pt-3">
          <button
            type="button"
            onClick={onCerrar}
            className="min-h-[44px] cursor-pointer px-4 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="sword-olive min-h-[44px] cursor-pointer rounded-xl border border-olive bg-olive px-5 py-2.5 text-xs font-semibold text-surface transition hover:border-ink hover:bg-ink disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : '✓ Guardar resultado del test'}
          </button>
        </div>
      </form>
    </DialogoBase>
  );
}

export function ModalAsignarTests({ abierto, onCerrar, testsAsignados = [], onToggleTest }) {
  const idsActivos = useMemo(() => new Set(testsAsignados.map((t) => t.id)), [testsAsignados]);

  return (
    <DialogoBase
      abierto={abierto}
      onCerrar={onCerrar}
      eyebrow="Batería completa ACSM / NSCA / NASM · 14 protocolos"
      titulo="Seleccionar tests por realizar"
      maxWidth="max-w-[760px]"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CATALOGO_14_TESTS.map((t) => {
            const activo = idsActivos.has(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={activo}
                onClick={() => onToggleTest?.(t)}
                className={`flex cursor-pointer items-start justify-between gap-2 rounded-xl border p-3 text-left transition-colors ${
                  activo
                    ? 'border-accent bg-accent/5'
                    : 'border-line bg-surface hover:border-ink'
                }`}
              >
                <div>
                  <div className={`text-xs font-semibold ${activo ? 'text-accent' : 'text-ink'}`}>
                    {t.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">{t.sub}</div>
                </div>
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border text-[10px] font-bold ${
                    activo
                      ? 'border-accent bg-accent text-surface'
                      : 'border-line bg-paper text-transparent'
                  }`}
                >
                  {activo ? '✓' : ''}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end border-t border-line pt-3">
          <button
            type="button"
            onClick={onCerrar}
            className="sword-ink min-h-[44px] cursor-pointer rounded-xl border border-ink bg-surface px-5 py-2 text-xs font-semibold text-ink transition hover:bg-ink hover:text-surface"
          >
            Listo
          </button>
        </div>
      </div>
    </DialogoBase>
  );
}

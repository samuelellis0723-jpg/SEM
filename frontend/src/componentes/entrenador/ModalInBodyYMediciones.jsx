import { useEffect, useId, useRef, useState } from 'react';
import {
  guardarAntropometriaCliente,
  registrarInBodyCliente,
} from '../../servicios/rutinasServicio.js';
import { CAMPOS_ANTRO_24 } from './ModalTestFisicoRunner.jsx';

const MAPA_FEMUR_A_API = Object.freeze({
  Corto: 'short_femur',
  Neutro: 'balanced',
  Largo: 'long_femur',
  short_femur: 'short_femur',
  balanced: 'balanced',
  long_femur: 'long_femur',
});

const MAPA_FEMUR_DESDE_API = Object.freeze({
  short_femur: 'Corto',
  balanced: 'Neutro',
  long_femur: 'Largo',
});

const MAPA_BRAZOS_A_API = Object.freeze({
  Cortos: 'short_arms',
  Neutro: 'balanced',
  Largos: 'long_arms',
  short_arms: 'short_arms',
  balanced: 'balanced',
  long_arms: 'long_arms',
});

const MAPA_BRAZOS_DESDE_API = Object.freeze({
  short_arms: 'Cortos',
  balanced: 'Neutro',
  long_arms: 'Largos',
});

const MAPA_CUELLO_A_API = Object.freeze({
  Estándar: 'balanced',
  Corto: 'short_neck',
  balanced: 'balanced',
  short_neck: 'short_neck',
  long_neck: 'balanced',
});

const MAPA_CUELLO_DESDE_API = Object.freeze({
  balanced: 'Estándar',
  short_neck: 'Corto',
  long_neck: 'Estándar',
});

function DialogoModalBase({ abierto, onCerrar, eyebrow, titulo, children }) {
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
        className="max-h-[90dvh] w-full max-w-[780px] overflow-y-auto rounded-[20px] border border-line bg-surface p-6 text-ink shadow-[0_24px_60px_rgba(37,37,32,0.34)] outline-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
          <div>
            {eyebrow ? (
              <p className="sem-meta text-[11px] font-semibold text-accent">{eyebrow}</p>
            ) : null}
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

function numeroComoCadena(val) {
  if (val === undefined || val === null || val === '') return '';
  const limpio = String(val).replace(/[^0-9.]/g, '');
  return limpio;
}

function numeroPositivoONulo(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function ModalInBodyCliente({
  abierto,
  onCerrar,
  clienteId,
  clienteNombre,
  inbodyInicial,
  padecimientosInicial = '',
  onGuardado,
}) {
  const [peso, setPeso] = useState('');
  const [grasa, setGrasa] = useState('');
  const [muscEsq, setMuscEsq] = useState('');
  const [muscTot, setMuscTot] = useState('');
  const [osea, setOsea] = useState('');
  const [agua, setAgua] = useState('');
  const [proteinas, setProteinas] = useState('');
  const [visceral, setVisceral] = useState('');
  const [tmb, setTmb] = useState('');
  const [padecimientos, setPadecimientos] = useState('');
  const [ocrSimulado, setOcrSimulado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const rec = inbodyInicial || {};
    setPeso(numeroComoCadena(rec.weightLb ?? rec.weight_lb ?? rec.peso));
    setGrasa(numeroComoCadena(rec.bodyFatPct ?? rec.body_fat_pct ?? rec.grasa));
    setMuscEsq(numeroComoCadena(rec.skeletalMuscleLb ?? rec.muscleMassLb ?? rec.skeletal_muscle_lb ?? rec.muscEsq));
    setMuscTot(numeroComoCadena(rec.totalMuscleLb ?? rec.total_muscle_lb ?? rec.muscTot));
    setOsea(numeroComoCadena(rec.boneMassLb ?? rec.bone_mass_lb ?? rec.osea));
    setAgua(numeroComoCadena(rec.bodyWaterPct ?? rec.body_water_pct ?? rec.agua));
    setProteinas(numeroComoCadena(rec.proteinPct ?? rec.protein_pct ?? rec.proteinas));
    setVisceral(numeroComoCadena(rec.visceralFatLevel ?? rec.visceral_fat_level ?? rec.visceral));
    setTmb(numeroComoCadena(rec.bmrKcal ?? rec.bmr_kcal ?? rec.tmb));
    setPadecimientos(
      String(
        rec.clinicalConditionsNote ?? rec.clinical_conditions_note ?? padecimientosInicial ?? '',
      ),
    );
    setOcrSimulado(false);
  }, [abierto, inbodyInicial, padecimientosInicial]);

  function simularOcrInBody() {
    setPeso('162.4');
    setGrasa('18.6');
    setMuscEsq('76.8');
    setMuscTot('124.2');
    setOsea('6.9');
    setAgua('58.9');
    setProteinas('17.4');
    setVisceral('5');
    setTmb('1810');
    setOcrSimulado(true);
  }

  async function manejarGuardar(evento) {
    evento.preventDefault();
    setGuardando(true);
    const visceralInt = Number.parseInt(visceral, 10);
    const bmrInt = Number.parseInt(tmb, 10);

    const payload = {
      sourceMode: ocrSimulado ? 'ai_extracted_confirmed' : 'manual',
      weightLb: numeroPositivoONulo(peso),
      bodyFatPct: peso !== '' || grasa !== '' ? (grasa !== '' ? Number(grasa) : undefined) : undefined,
      skeletalMuscleLb: numeroPositivoONulo(muscEsq),
      totalMuscleLb: numeroPositivoONulo(muscTot),
      boneMassLb: numeroPositivoONulo(osea),
      bodyWaterPct: agua !== '' ? Number(agua) : undefined,
      proteinPct: proteinas !== '' ? Number(proteinas) : undefined,
      visceralFatLevel: Number.isInteger(visceralInt) && visceralInt >= 1 ? visceralInt : undefined,
      bmrKcal: Number.isInteger(bmrInt) && bmrInt >= 500 ? bmrInt : undefined,
      clinicalConditionsNote: padecimientos.trim() || undefined,
      measuredAt: new Date().toISOString(),
    };

    try {
      const resp = await registrarInBodyCliente(clienteId, payload).catch(() => null);
      const registroGuardado = resp?.dato || {
        id: `inb-${Date.now()}`,
        ...payload,
      };
      onGuardado?.(registroGuardado, padecimientos.trim());
      onCerrar?.();
    } finally {
      setGuardando(false);
    }
  }

  const campos = [
    { id: 'wib-peso', label: 'Peso total (lb)', val: peso, set: setPeso, step: '0.1' },
    { id: 'wib-grasa', label: 'Grasa corporal (%)', val: grasa, set: setGrasa, step: '0.1' },
    { id: 'wib-musc-esq', label: 'Masa musculoesq. (lb)', val: muscEsq, set: setMuscEsq, step: '0.1' },
    { id: 'wib-musc-tot', label: 'Masa muscular total (lb)', val: muscTot, set: setMuscTot, step: '0.1' },
    { id: 'wib-osea', label: 'Masa ósea (lb)', val: osea, set: setOsea, step: '0.1' },
    { id: 'wib-agua', label: 'Agua corporal (%)', val: agua, set: setAgua, step: '0.1' },
    { id: 'wib-prot', label: 'Proteínas (%)', val: proteinas, set: setProteinas, step: '0.1' },
    { id: 'wib-visc', label: 'Grasa visceral (nivel)', val: visceral, set: setVisceral, step: '1' },
    { id: 'wib-tmb', label: 'TMB (kcal/día)', val: tmb, set: setTmb, step: '1' },
  ];

  return (
    <DialogoModalBase
      abierto={abierto}
      onCerrar={onCerrar}
      eyebrow="Composición corporal · Privado para cliente y entrenador"
      titulo={`InBody · ${clienteNombre || 'Cliente'}`}
    >
      <form onSubmit={manejarGuardar} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted">
            Edita cualquier medición manualmente o pre-rellena con IA:
          </span>
          <button
            type="button"
            onClick={simularOcrInBody}
            className="min-h-[38px] cursor-pointer rounded-xl border border-ink bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-ink hover:text-surface"
          >
            ✦ Simular OCR InBody
          </button>
        </div>

        {ocrSimulado ? (
          <p
            role="status"
            className="rounded-xl border border-olive/40 bg-olive/10 px-3 py-2 text-xs font-medium text-olive"
          >
            Datos de hoja InBody pre-rellenados por IA. Revisa y pulsa Guardar.
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
          {campos.map((c) => (
            <label
              key={c.id}
              className="block space-y-1 rounded-xl border border-line bg-paper p-3"
            >
              <span className="sem-meta block text-[10px] font-semibold text-muted">{c.label}</span>
              <input
                id={c.id}
                type="number"
                step={c.step}
                value={String(c.val ?? '')}
                onChange={(e) => c.set(e.target.value)}
                placeholder="—"
                className="sem-tabular w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 font-mono text-sm text-ink"
              />
            </label>
          ))}
        </div>

        <label className="block space-y-1 text-xs">
          <span className="sem-meta block text-[11px] font-semibold text-accent">Padecimientos</span>
          <textarea
            rows={2}
            value={String(padecimientos ?? '')}
            onChange={(e) => setPadecimientos(e.target.value)}
            placeholder="Antecedentes médicos, lesiones o indicaciones clínicas..."
            className="w-full rounded-xl border border-line bg-paper p-3 text-sm text-ink"
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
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
            className="sword-olive min-h-[44px] cursor-pointer rounded-xl border border-olive bg-olive px-5 py-2 text-xs font-semibold text-surface transition hover:border-ink hover:bg-ink disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : '✓ Guardar InBody'}
          </button>
        </div>
      </form>
    </DialogoModalBase>
  );
}

export function ModalMedicionesCliente({
  abierto,
  onCerrar,
  clienteId,
  clienteNombre,
  antropometriaInicial,
  notaPrivadaInicial = '',
  onGuardado,
}) {
  const [femur, setFemur] = useState('Neutro');
  const [brazos, setBrazos] = useState('Neutro');
  const [cuello, setCuello] = useState('Estándar');
  const [medidas, setMedidas] = useState({});
  const [notaPrivada, setNotaPrivada] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const ant = antropometriaInicial || {};
    setFemur(MAPA_FEMUR_DESDE_API[ant.leverLowerVsUpper] || 'Neutro');
    setBrazos(MAPA_BRAZOS_DESDE_API[ant.leverArmsVsTorso] || 'Neutro');
    setCuello(MAPA_CUELLO_DESDE_API[ant.leverNeckProfile] || 'Estándar');
    const rawMedidas = ant.measurementsCm || {};
    const nextMedidas = {};
    CAMPOS_ANTRO_24.forEach((lbl) => {
      if (rawMedidas[lbl] !== undefined && rawMedidas[lbl] !== null) {
        nextMedidas[lbl] = String(rawMedidas[lbl]);
      }
    });
    setMedidas(nextMedidas);
    setNotaPrivada(String(ant.asymmetryNotes ?? notaPrivadaInicial ?? ''));
  }, [abierto, antropometriaInicial, notaPrivadaInicial]);

  async function manejarGuardar(evento) {
    evento.preventDefault();
    setGuardando(true);

    const measurementsCm = {};
    const anthroDetails = [];
    CAMPOS_ANTRO_24.forEach((lbl) => {
      const n = numeroPositivoONulo(medidas[lbl]);
      if (n !== undefined) {
        measurementsCm[lbl] = n;
        anthroDetails.push({ label: lbl, value: `${n} cm` });
      }
    });

    const payload = {
      captureMode: Object.keys(measurementsCm).length > 0 ? 'full' : 'quick',
      leverLowerVsUpper: MAPA_FEMUR_A_API[femur] || 'balanced',
      leverArmsVsTorso: MAPA_BRAZOS_A_API[brazos] || 'balanced',
      leverNeckProfile: MAPA_CUELLO_A_API[cuello] || 'balanced',
      asymmetryNotes: notaPrivada.trim() || undefined,
      measurementsCm: Object.keys(measurementsCm).length > 0 ? measurementsCm : undefined,
    };

    try {
      const resp = await guardarAntropometriaCliente(clienteId, payload).catch(() => null);
      onGuardado?.({
        levers: { femur, brazos, cuello },
        anthroDetails,
        measurementsCm,
        privateNote: notaPrivada.trim(),
        savedRecord: resp?.dato || payload,
      });
      onCerrar?.();
    } finally {
      setGuardando(false);
    }
  }

  function renderSelectorPalanca(titulo, valor, setValor, opciones) {
    return (
      <div className="space-y-1.5 rounded-xl border border-line bg-paper p-2.5">
        <span className="block text-xs font-semibold text-ink">{titulo}</span>
        <div className="flex gap-1" role="group" aria-label={titulo}>
          {opciones.map((opt) => {
            const activo = valor === opt;
            return (
              <button
                key={opt}
                type="button"
                aria-pressed={activo}
                onClick={() => setValor(opt)}
                className={`min-h-[36px] flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                  activo
                    ? 'border-ink bg-ink text-surface'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <DialogoModalBase
      abierto={abierto}
      onCerrar={onCerrar}
      eyebrow="Biomecánica de palancas · 24 medidas de pies a cabeza"
      titulo={`Mediciones · ${clienteNombre || 'Cliente'}`}
    >
      <form onSubmit={manejarGuardar} className="space-y-4">
        <div className="space-y-2">
          <div className="sem-meta text-[11px] font-semibold text-muted">
            Selectores rápidos de palancas
          </div>
          <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            {renderSelectorPalanca('Fémur', femur, setFemur, ['Corto', 'Neutro', 'Largo'])}
            {renderSelectorPalanca('Brazos', brazos, setBrazos, ['Cortos', 'Neutro', 'Largos'])}
            {renderSelectorPalanca('Cuello', cuello, setCuello, ['Estándar', 'Corto'])}
          </div>
        </div>

        <div className="space-y-2">
          <div className="sem-meta text-[11px] font-semibold text-muted">
            Mediciones Antropométricas y Longitudinales (De pies a cabeza · en cm)
          </div>
          <div className="grid max-h-[38dvh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {CAMPOS_ANTRO_24.map((lbl, idx) => (
              <label key={lbl} className="block space-y-1">
                <span className="block text-[11px] leading-tight text-ink">{lbl}</span>
                <div className="relative">
                  <input
                    id={`wm-anthro-${idx}`}
                    type="number"
                    step="0.1"
                    value={String(medidas[lbl] ?? '')}
                    onChange={(e) =>
                      setMedidas((prev) => ({ ...prev, [lbl]: e.target.value }))
                    }
                    placeholder="—"
                    className="sem-tabular w-full rounded-lg border border-line bg-paper py-1.5 pr-8 pl-2.5 font-mono text-xs text-ink"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10px] text-muted">
                    cm
                  </span>
                </div>
              </label>
            ))}
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="sem-meta block text-[11px] font-semibold text-muted">
            Notas privadas del entrenador (no leídas por IA)
          </span>
          <textarea
            rows={2}
            value={String(notaPrivada ?? '')}
            onChange={(e) => setNotaPrivada(e.target.value)}
            placeholder="Asimetrías, ajustes mecánicos de asiento o preferencias..."
            className="w-full rounded-xl border border-line bg-paper p-2.5 text-xs text-ink"
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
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
            className="sword-olive min-h-[44px] cursor-pointer rounded-xl border border-olive bg-olive px-5 py-2 text-xs font-semibold text-surface transition hover:border-ink hover:bg-ink disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : '✓ Guardar mediciones'}
          </button>
        </div>
      </form>
    </DialogoModalBase>
  );
}

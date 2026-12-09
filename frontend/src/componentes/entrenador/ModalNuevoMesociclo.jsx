import { useEffect, useId, useState } from 'react';
import { crearMesocicloEntrenador } from '../../servicios/rutinasServicio.js';
import { ModalAccesible } from '../ui/ModalAccesible.jsx';

const ENFOQUES_POR_DEFECTO = [
  'Tren Inferior',
  'Empuje Superior',
  'Tracción y Core',
  'Hombro y Brazos',
  'Full Body',
  'Movilidad y Cardio',
];

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function construirNombresDias(cantidad) {
  return Array.from(
    { length: cantidad },
    (_, idx) => `Día ${idx + 1} · ${ENFOQUES_POR_DEFECTO[idx] || `Sesión ${idx + 1}`}`,
  );
}

export function ModalNuevoMesociclo({
  abierto,
  onCerrar,
  cliente,
  cantidadMesociclos = 0,
  onMesocicloCreado,
}) {
  const goalInputId = useId();
  const weeksSelectId = useId();
  const daysSelectId = useId();
  const phaseSelectId = useId();

  const [objetivo, setObjetivo] = useState(cliente?.goal || '');
  const [fase, setFase] = useState('adaptation');
  const [semanas, setSemanas] = useState(4);
  const [diasPorSemana, setDiasPorSemana] = useState(3);
  const [nombresDias, setNombresDias] = useState(() => construirNombresDias(3));
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setObjetivo(cliente?.goal || '');
    setFase('adaptation');
    setSemanas(4);
    setDiasPorSemana(3);
    setNombresDias(construirNombresDias(3));
  }, [abierto, cliente?.goal]);

  function cambiarCantidadDias(nuevaCantidad) {
    const num = Math.min(6, Math.max(2, Number(nuevaCantidad) || 3));
    setDiasPorSemana(num);
    setNombresDias((prev) =>
      Array.from({ length: num }, (_, idx) => {
        if (prev[idx]) return prev[idx];
        return `Día ${idx + 1} · ${ENFOQUES_POR_DEFECTO[idx] || `Sesión ${idx + 1}`}`;
      }),
    );
  }

  async function manejarEnvio(evento) {
    evento.preventDefault();
    if (creando) return;
    const goalText = objetivo.trim() || cliente?.goal || 'Hipertrofia y control técnico';
    const nextNum = cantidadMesociclos + 1;
    const title = `MESOCICLO ${nextNum} — ${goalText}`;

    setCreando(true);
    try {
      let respuestaDato = null;
      if (ES_UUID_RE.test(String(cliente?.id || ''))) {
        const resp = await crearMesocicloEntrenador({
          clientProfileId: cliente.id,
          clientId: cliente.id,
          title,
          phase: fase,
          durationWeeks: semanas,
          daysPerWeek: diasPorSemana,
          goal: goalText,
        }).catch(() => null);
        respuestaDato = resp?.dato || null;
      }

      const mesocicloCreado = {
        id: respuestaDato?.id || `meso-${Date.now()}`,
        title: respuestaDato?.title || title,
        desc: `${semanas} semanas · ${diasPorSemana} días/semana · Objetivo: ${goalText}.`,
        status: respuestaDato?.approvalStatus || respuestaDato?.status || 'draft',
        weeks: Array.isArray(respuestaDato?.weeks) && respuestaDato.weeks.length > 0
          ? respuestaDato.weeks.map((w, wi) => ({
              id: w.id || `sem-${Date.now()}-${wi + 1}`,
              weekNumber: w.weekNumber || wi + 1,
              days: (w.days || []).map((d, di) => ({
                id: d.id || `dia-${Date.now()}-${wi + 1}-${di + 1}`,
                dayNumber: d.dayIndex || d.dayNumber || di + 1,
                label: nombresDias[di]?.trim() || d.title || d.label || `Día ${di + 1}`,
                warmup: 'Movilidad articular específica según perfil (5 min).',
                items: Array.isArray(d.exercises) ? d.exercises : Array.isArray(d.items) ? d.items : [],
              })),
            }))
          : Array.from({ length: semanas }, (_, wi) => ({
              id: `sem-${Date.now()}-${wi + 1}`,
              weekNumber: wi + 1,
              days: nombresDias.map((nombreDia, di) => ({
                id: `dia-${Date.now()}-${wi + 1}-${di + 1}`,
                dayNumber: di + 1,
                label: nombreDia.trim() || `Día ${di + 1}`,
                warmup: 'Movilidad articular específica según perfil (5 min).',
                items: [],
              })),
            })),
      };

      onMesocicloCreado?.(mesocicloCreado);
      onCerrar?.();
    } finally {
      setCreando(false);
    }
  }

  return (
    <ModalAccesible
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Nuevo Mesociclo"
      descripcion="Configuración personalizada de fase"
    >
      <form onSubmit={manejarEnvio} className="space-y-4">
        <div className="rounded-xl border border-line bg-paper p-3 text-xs text-ink">
          <strong>{cliente?.name || 'Cliente'}</strong> · Fémur{' '}
          {cliente?.levers?.femur || 'Neutro'}, Brazos {cliente?.levers?.brazos || 'Neutro'} ·{' '}
          {cliente?.flags?.[0] || 'Sin banderas articulares'}
        </div>

        <div className="space-y-1 text-xs">
          <label htmlFor={goalInputId} className="meta-label block font-semibold text-accent">
            Objetivo del mesociclo *
          </label>
          <input
            id={goalInputId}
            type="text"
            required
            value={objetivo}
            onChange={(e) => setObjetivo(e.target.value)}
            placeholder="Ej: Hipertrofia segura de tren superior y estabilidad escapular..."
            className="min-h-[44px] w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor={weeksSelectId} className="meta-label block font-semibold text-ink">
              Semanas del mesociclo
            </label>
            <select
              id={weeksSelectId}
              value={semanas}
              onChange={(e) => setSemanas(Number(e.target.value))}
              className="min-h-[42px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value={2}>2 semanas</option>
              <option value={3}>3 semanas</option>
              <option value={4}>4 semanas</option>
              <option value={5}>5 semanas</option>
              <option value={6}>6 semanas</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={daysSelectId} className="meta-label block font-semibold text-ink">
              Días por semana
            </label>
            <select
              id={daysSelectId}
              value={diasPorSemana}
              onChange={(e) => cambiarCantidadDias(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value={2}>2 días / semana</option>
              <option value={3}>3 días / semana</option>
              <option value={4}>4 días / semana</option>
              <option value={5}>5 días / semana</option>
              <option value={6}>6 días / semana</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={phaseSelectId} className="meta-label block font-semibold text-ink">
              Fase
            </label>
            <select
              id={phaseSelectId}
              value={fase}
              onChange={(e) => setFase(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="adaptation">Adaptación</option>
              <option value="progression">Progresión</option>
              <option value="strength_pr">Fuerza / PR</option>
              <option value="ramp_return">Modo Rampa</option>
              <option value="maintenance">Mantenimiento</option>
            </select>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <span className="meta-label block font-semibold text-ink">
            Enfoque de cada día (editable)
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {nombresDias.map((nombre, idx) => (
              <div key={idx}>
                <label htmlFor={`nrx-day-${idx}`} className="sr-only">
                  Enfoque día {idx + 1}
                </label>
                <input
                  id={`nrx-day-${idx}`}
                  type="text"
                  value={nombre}
                  onChange={(e) => {
                    const valor = e.target.value;
                    setNombresDias((prev) => prev.map((v, i) => (i === idx ? valor : v)));
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={onCerrar}
            className="cursor-pointer px-4 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={creando}
            className="sword-terracotta cursor-pointer rounded-lg border border-accent bg-accent px-5 py-2.5 text-xs font-semibold text-surface disabled:opacity-60"
          >
            {creando ? 'Creando...' : 'Crear mesociclo →'}
          </button>
        </div>
      </form>
    </ModalAccesible>
  );
}

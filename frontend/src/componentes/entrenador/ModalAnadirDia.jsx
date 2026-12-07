import { useEffect, useId, useState } from 'react';
import { crearDiaEnSemana } from '../../servicios/rutinasServicio.js';
import { ModalAccesible } from '../ui/ModalAccesible.jsx';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ModalAnadirDia({
  abierto,
  onCerrar,
  numeroSiguienteDia = 2,
  mesocycleId,
  weekId,
  clienteSinMesociclos = false,
  onBloqueadoDiaCero,
  onDiaCreado,
}) {
  const inputNombreId = useId();
  const inputWarmupId = useId();
  const errorId = useId();

  const [etiqueta, setEtiqueta] = useState('');
  const [warmup, setWarmup] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setEtiqueta('');
    setWarmup('');
    setError('');
  }, [abierto]);

  async function manejarSubmit(evento) {
    evento.preventDefault();
    const title = etiqueta.trim();
    if (!title) {
      setError('Escribe un nombre o enfoque para el nuevo día.');
      return;
    }

    if (clienteSinMesociclos) {
      onBloqueadoDiaCero?.();
      onCerrar?.();
      return;
    }

    setError('');
    setGuardando(true);
    try {
      let nuevoId = `dia-${Date.now()}`;
      if (
        ES_UUID_RE.test(String(mesocycleId || '')) &&
        ES_UUID_RE.test(String(weekId || ''))
      ) {
        const resp = await crearDiaEnSemana(mesocycleId, weekId, {
          dayNumber: numeroSiguienteDia,
          dayIndex: numeroSiguienteDia,
          title,
          label: title,
          focusLabel: title,
          focusMuscleGroups: [],
          warmup: [],
        }).catch(() => null);
        if (resp?.dato?.id) {
          nuevoId = resp.dato.id;
        }
      }

      onDiaCreado?.({
        id: nuevoId,
        dayNumber: numeroSiguienteDia,
        label: title,
        warmup:
          warmup.trim() || 'Movilidad articular específica (5 min) + series de aproximación.',
        items: [],
      });
      onCerrar?.();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <ModalAccesible
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Añadir día de entrenamiento"
      descripcion="Estudio de Rutina · Nuevo día"
    >
      <form onSubmit={manejarSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5 text-xs">
          <label htmlFor={inputNombreId} className="meta-label block font-semibold text-ink">
            Etiqueta del día (enfoque) *
          </label>
          <input
            id={inputNombreId}
            type="text"
            value={etiqueta}
            onChange={(e) => {
              setEtiqueta(e.target.value);
              if (error) setError('');
            }}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={error ? errorId : undefined}
            placeholder={`Ej: Día ${numeroSiguienteDia} · Tren Superior, Pierna, Full Body...`}
            className="min-h-[44px] w-full rounded-xl border border-line bg-paper px-3.5 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          {error ? (
            <p id={errorId} role="alert" className="text-xs font-medium text-accent">
              {error}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5 text-xs">
          <label htmlFor={inputWarmupId} className="meta-label block font-semibold text-ink">
            Calentamiento sugerido (opcional)
          </label>
          <input
            id={inputWarmupId}
            type="text"
            value={warmup}
            onChange={(e) => setWarmup(e.target.value)}
            placeholder="Movilidad articular específica (5 min) + series de aproximación."
            className="min-h-[42px] w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-xs text-ink focus:border-ink focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
          <button
            type="button"
            onClick={onCerrar}
            className="cursor-pointer px-4 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="sword-terracotta cursor-pointer rounded-lg border border-accent bg-accent px-5 py-2 text-xs font-semibold text-surface disabled:opacity-60"
          >
            {guardando ? 'Guardando...' : 'Guardar día'}
          </button>
        </div>
      </form>
    </ModalAccesible>
  );
}

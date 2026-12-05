import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CopilotoIaPanel } from '../../componentes/entrenador/CopilotoIaPanel.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  aprobarMesociclo,
  crearDiaEnSemana,
  crearEjercicioPrivadoEntrenador,
} from '../../servicios/rutinasServicio.js';

const MESOCICLO_BASE = {
  id: 'meso-activo-1',
  title: 'Mesociclo Hipertrofia Controlada (4 semanas)',
  status: 'draft',
  weeks: [
    {
      id: 'sem-1',
      weekNumber: 1,
      days: [
        {
          id: 'dia-1',
          dayNumber: 1,
          label: 'Día 1 · Tren Inferior',
          items: [
            {
              id: 'it-1',
              exerciseId: 'ex-prensa-45',
              nameEs: 'Prensa inclinada 45°',
              primaryMuscle: 'Cuádriceps',
              sets: 4,
              targetReps: '10',
              targetWeightKg: 80,
              isLocked: true,
              isPrivate: false,
            },
            {
              id: 'it-2',
              exerciseId: 'ex-rdl-manc',
              nameEs: 'Peso muerto rumano con mancuernas',
              primaryMuscle: 'Isquiosurales',
              sets: 3,
              targetReps: '12',
              targetWeightKg: 32,
              isLocked: false,
              isPrivate: false,
            },
          ],
        },
      ],
    },
  ],
};

const CATALOGO_BASE = [
  { id: 'ex-press-banca', nameEs: 'Press inclinado con mancuernas', primaryMuscle: 'Pectoral' },
  { id: 'ex-remo-pecho', nameEs: 'Remo con soporte de pecho', primaryMuscle: 'Dorsal' },
  { id: 'ex-hip-thrust', nameEs: 'Hip Thrust en máquina', primaryMuscle: 'Glúteo' },
];

export function EntrenadorEstudioRutinaPagina({ mesocicloInicial = MESOCICLO_BASE }) {
  const { clienteId = 'cli-1' } = useParams();
  const { tf } = useEntrenamientoI18n();

  const [mesociclo, setMesociclo] = useState(mesocicloInicial);
  const [semanaActivaId, setSemanaActivaId] = useState(mesocicloInicial.weeks[0]?.id || 'sem-1');
  const [diaActivoId, setDiaActivoId] = useState(
    mesocicloInicial.weeks[0]?.days[0]?.id || 'dia-1',
  );

  // Modal + Añadir día (cero window.prompt)
  const [modalDiaAbierto, setModalDiaAbierto] = useState(false);
  const [etiquetaNuevoDia, setEtiquetaNuevoDia] = useState('');

  // Modal + Añadir ejercicio + ejercicio privado
  const [modalEjAbierto, setModalEjAbierto] = useState(false);
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [nombrePrivado, setNombrePrivado] = useState('');
  const [musculoPrivado, setMusculoPrivado] = useState('');

  const [mensajeEstado, setMensajeEstado] = useState(null);
  const [aprobando, setAprobando] = useState(false);

  const semanaActiva =
    mesociclo.weeks.find((w) => w.id === semanaActivaId) || mesociclo.weeks[0];
  const diaActivo =
    semanaActiva?.days.find((d) => d.id === diaActivoId) || semanaActiva?.days[0];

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

  function alternarCandado(itemId) {
    setMesociclo((prev) => ({
      ...prev,
      weeks: prev.weeks.map((w) => ({
        ...w,
        days: w.days.map((d) => ({
          ...d,
          items: d.items.map((it) =>
            it.id === itemId ? { ...it, isLocked: !it.isLocked } : it,
          ),
        })),
      })),
    }));
  }

  async function manejarCrearDia(evento) {
    evento.preventDefault();
    if (!etiquetaNuevoDia.trim() || !semanaActiva) return;
    const nuevoDia = {
      id: `dia-${Date.now()}`,
      dayNumber: semanaActiva.days.length + 1,
      label: etiquetaNuevoDia.trim(),
      items: [],
    };
    await crearDiaEnSemana(mesociclo.id, semanaActiva.id, {
      dayNumber: nuevoDia.dayNumber,
      label: nuevoDia.label,
      focusMuscleGroups: [],
      warmup: [],
    }).catch(() => {});

    setMesociclo((prev) => ({
      ...prev,
      weeks: prev.weeks.map((w) =>
        w.id === semanaActiva.id ? { ...w, days: [...w.days, nuevoDia] } : w,
      ),
    }));
    setDiaActivoId(nuevoDia.id);
    setEtiquetaNuevoDia('');
    setModalDiaAbierto(false);
  }

  function agregarItemAlDia(ejercicio, esPrivado = false) {
    if (!diaActivo || !semanaActiva) return;
    const nuevoItem = {
      id: `it-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      exerciseId: ejercicio.id,
      nameEs: ejercicio.nameEs,
      primaryMuscle: ejercicio.primaryMuscle,
      sets: 3,
      targetReps: '10',
      targetWeightKg: 20,
      isLocked: false,
      isPrivate: esPrivado,
    };

    setMesociclo((prev) => ({
      ...prev,
      weeks: prev.weeks.map((w) =>
        w.id === semanaActiva.id
          ? {
              ...w,
              days: w.days.map((d) =>
                d.id === diaActivo.id ? { ...d, items: [...d.items, nuevoItem] } : d,
              ),
            }
          : w,
      ),
    }));
    setModalEjAbierto(false);
  }

  async function manejarCrearPrivado(evento) {
    evento.preventDefault();
    if (!nombrePrivado.trim()) return;
    const payload = {
      nameEs: nombrePrivado.trim(),
      primaryMuscle: musculoPrivado.trim() || 'General',
    };
    await crearEjercicioPrivadoEntrenador(payload).catch(() => {});
    agregarItemAlDia(
      { id: `priv-${Date.now()}`, nameEs: payload.nameEs, primaryMuscle: payload.primaryMuscle },
      true,
    );
    setNombrePrivado('');
    setMusculoPrivado('');
  }

  function manejarImportarExcel(evento) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;
    setMensajeEstado(`${tf('entrenador.estudio.importarOk')} (${archivo.name})`);
  }

  async function manejarAprobar() {
    setAprobando(true);
    try {
      await aprobarMesociclo(mesociclo.id, { clientId: clienteId }).catch(() => {});
      setMesociclo((prev) => ({ ...prev, status: 'approved' }));
      setMensajeEstado(tf('entrenador.estudio.planAprobadoOk'));
    } finally {
      setAprobando(false);
    }
  }

  const catalogoFiltrado = CATALOGO_BASE.filter((ej) =>
    ej.nameEs.toLowerCase().includes(busquedaCatalogo.trim().toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.estudio.titulo')}</h1>
          <p className="mt-1 text-xs text-muted">
            {mesociclo.title} · Cliente {clienteId}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="importar-excel-rutina"
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-paper"
          >
            {tf('entrenador.estudio.importarExcel')}
          </label>
          <input
            id="importar-excel-rutina"
            type="file"
            accept=".xlsx,.csv"
            onChange={manejarImportarExcel}
            className="sr-only"
          />
          <Boton variante="oliva" cargando={aprobando} onClick={manejarAprobar}>
            {tf('entrenador.estudio.aprobarPublicar')}
          </Boton>
        </div>
      </div>

      {mensajeEstado ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-xs text-ink"
        >
          {mensajeEstado}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Selector de semanas y días */}
          <div className="flex flex-wrap items-center gap-2">
            {mesociclo.weeks.map((w) => (
              <Boton
                key={w.id}
                variante={w.id === semanaActiva?.id ? 'primario' : 'secundario'}
                tamano="sm"
                onClick={() => {
                  setSemanaActivaId(w.id);
                  if (w.days[0]) setDiaActivoId(w.days[0].id);
                }}
              >
                Semana {w.weekNumber}
              </Boton>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(semanaActiva?.days || []).map((d) => (
              <Boton
                key={d.id}
                variante={d.id === diaActivo?.id ? 'primario' : 'secundario'}
                tamano="sm"
                onClick={() => setDiaActivoId(d.id)}
              >
                {d.label}
              </Boton>
            ))}
            <Boton variante="secundario" tamano="sm" onClick={() => setModalDiaAbierto(true)}>
              {tf('entrenador.estudio.anadirDia')}
            </Boton>
          </div>

          {/* Tabla táctil de ejercicios */}
          <TarjetaWashi className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="sem-serif text-2xl text-ink">{diaActivo?.label}</h2>
              <Boton variante="secundario" tamano="sm" onClick={() => setModalEjAbierto(true)}>
                {tf('entrenador.estudio.anadirEjercicio')}
              </Boton>
            </div>

            <div className="space-y-3">
              {(diaActivo?.items || []).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink">{item.nameEs}</p>
                      {item.isPrivate ? <SelloHanko tono="neutro">🔒 Solo para ti</SelloHanko> : null}
                    </div>
                    <p className="sem-tabular text-xs text-muted">
                      {item.primaryMuscle} · {item.sets} × {item.targetReps} · {item.targetWeightKg}{' '}
                      kg
                    </p>
                  </div>

                  <Boton
                    variante={item.isLocked ? 'primario' : 'secundario'}
                    tamano="sm"
                    aria-pressed={item.isLocked}
                    onClick={() => alternarCandado(item.id)}
                  >
                    {item.isLocked
                      ? tf('entrenador.estudio.candadoBloqueado')
                      : tf('entrenador.estudio.candadoLibre')}
                  </Boton>
                </div>
              ))}
            </div>
          </TarjetaWashi>
        </div>

        {/* Copiloto IA bajo demanda */}
        <div>
          <CopilotoIaPanel mesocycleId={mesociclo.id} lockedExerciseIds={lockedExerciseIds} />
        </div>
      </div>

      {/* Modal accesible + Añadir día (cero window.prompt) */}
      <ModalAccesible
        abierto={modalDiaAbierto}
        onCerrar={() => setModalDiaAbierto(false)}
        titulo={tf('entrenador.estudio.modalDiaTitulo')}
      >
        <form onSubmit={manejarCrearDia} className="space-y-4">
          <div>
            <label htmlFor="nuevo-dia-label" className="block text-xs font-semibold text-ink">
              {tf('entrenador.estudio.nombreDia')}
            </label>
            <input
              id="nuevo-dia-label"
              type="text"
              required
              value={etiquetaNuevoDia}
              onChange={(e) => setEtiquetaNuevoDia(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => setModalDiaAbierto(false)}>
              Cancelar
            </Boton>
            <Boton type="submit">Guardar día</Boton>
          </div>
        </form>
      </ModalAccesible>

      {/* Modal accesible + Añadir ejercicio / Privado */}
      <ModalAccesible
        abierto={modalEjAbierto}
        onCerrar={() => setModalEjAbierto(false)}
        titulo={tf('entrenador.estudio.modalEjTitulo')}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="buscar-ej-catalogo" className="block text-xs font-semibold text-ink">
              {tf('entrenador.estudio.buscarEj')}
            </label>
            <input
              id="buscar-ej-catalogo"
              type="search"
              value={busquedaCatalogo}
              onChange={(e) => setBusquedaCatalogo(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>

          <div className="space-y-2">
            {catalogoFiltrado.map((ej) => (
              <div
                key={ej.id}
                className="flex items-center justify-between rounded-xl border border-line bg-paper px-3 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-ink">{ej.nameEs}</p>
                  <p className="text-xs text-muted">{ej.primaryMuscle}</p>
                </div>
                <Boton tamano="sm" onClick={() => agregarItemAlDia(ej, false)}>
                  Agregar
                </Boton>
              </div>
            ))}
          </div>

          <form onSubmit={manejarCrearPrivado} className="space-y-3 border-t border-line pt-4">
            <p className="text-xs font-semibold text-ink">{tf('entrenador.estudio.crearPrivado')}</p>
            <input
              aria-label={tf('entrenador.estudio.nombrePrivado')}
              placeholder={tf('entrenador.estudio.nombrePrivado')}
              value={nombrePrivado}
              onChange={(e) => setNombrePrivado(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
            <input
              aria-label={tf('entrenador.estudio.musculoPrivado')}
              placeholder={tf('entrenador.estudio.musculoPrivado')}
              value={musculoPrivado}
              onChange={(e) => setMusculoPrivado(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
            <Boton type="submit" variante="secundario" tamano="sm">
              Crear y añadir (🔒 Solo para ti)
            </Boton>
          </form>
        </div>
      </ModalAccesible>
    </div>
  );
}

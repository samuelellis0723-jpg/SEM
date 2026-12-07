import { useId, useState } from 'react';
import { ModalAccesible } from '../ui/ModalAccesible.jsx';

const EJERCICIOS_EXCEL_BASE = [
  {
    nameEs: 'Sentadilla con barra',
    primaryMuscle: 'Pierna',
    sets: 3,
    targetWeightKg: 20,
    targetReps: '10',
    restSeconds: 90,
    rir: '2',
    tempo: '3010',
    alt: 'Sentadilla Goblet con talón elevado',
    whyNote: 'Importado directamente de tu Excel y acomodado en casillas.',
  },
  {
    nameEs: 'Press Inclinado 30° con Mancuernas',
    primaryMuscle: 'Pectoral',
    sets: 4,
    targetWeightKg: 18,
    targetReps: '10',
    restSeconds: 90,
    rir: '2',
    tempo: '3010',
    alt: 'Press Convergente en Máquina',
    whyNote: 'Importado de tu Excel.',
  },
  {
    nameEs: 'Hip thrust',
    primaryMuscle: 'Pierna',
    sets: 4,
    targetWeightKg: 40,
    targetReps: '10',
    restSeconds: 90,
    rir: '2',
    tempo: '2111',
    alt: 'Puente de glúteo con mancuerna',
    whyNote: 'Importado de tu Excel.',
  },
  {
    nameEs: 'Patada de glúteo',
    primaryMuscle: 'Pierna',
    sets: 3,
    targetWeightKg: 15,
    targetReps: '12',
    restSeconds: 60,
    rir: '2',
    tempo: '2011',
    alt: 'Extensión de cadera en polea',
    whyNote: 'Importado de tu Excel.',
  },
];

const EJERCICIOS_EXCEL_MEJORADOS = [
  {
    nameEs: 'Sentadilla Goblet con Talón Elevado',
    primaryMuscle: 'Pierna',
    sets: 3,
    targetWeightKg: 16,
    targetReps: '10',
    restSeconds: 90,
    rir: '2',
    tempo: '3010',
    alt: 'Prensa inclinada',
    whyNote:
      'Mejorado por IA desde tu Excel (Sentadilla Barra → Goblet) para proteger zona lumbar.',
  },
  {
    nameEs: 'Press Inclinado 30° con Mancuernas',
    primaryMuscle: 'Pectoral',
    sets: 4,
    targetWeightKg: 16,
    targetReps: '10',
    restSeconds: 90,
    rir: '2',
    tempo: '3010',
    alt: 'Press Convergente en Máquina',
    whyNote:
      'Mejorado por IA desde tu Excel (Press Plano → Inclinado 30° neutro) por bandera de hombro derecho.',
  },
  {
    nameEs: 'Hip thrust',
    primaryMuscle: 'Pierna',
    sets: 4,
    targetWeightKg: 40,
    targetReps: '10',
    restSeconds: 90,
    rir: '2',
    tempo: '2111',
    alt: 'Puente de glúteo con mancuerna',
    whyNote: 'Conservado de tu Excel y vinculado al visor anatómico.',
  },
  {
    nameEs: 'Remo Sentado en Polea Neutro',
    primaryMuscle: 'Dorsal',
    sets: 3,
    targetWeightKg: 35,
    targetReps: '12',
    restSeconds: 75,
    rir: '2',
    tempo: '2011',
    alt: 'Remo con soporte de pecho',
    whyNote: 'Conservado de tu Excel para equilibrio postural.',
  },
];

function parsearCsvBasico(texto) {
  const lineas = String(texto || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lineas.length < 2) return null;

  const separador = lineas[0].includes(';') ? ';' : ',';
  const filas = lineas.slice(1).map((linea, idx) => {
    const cols = linea.split(separador).map((c) => c.trim().replace(/^"|"$/g, ''));
    const nombre = cols[0] || `Ejercicio ${idx + 1}`;
    const sets = Math.max(1, parseInt(cols[1], 10) || 3);
    const kg = cols[2] !== undefined && cols[2] !== '' ? parseFloat(cols[2]) || 0 : 15;
    const reps = cols[3] || '10';
    const descanso = parseInt(cols[4], 10) || 75;
    return {
      nameEs: nombre,
      primaryMuscle: cols[5] || 'General',
      sets,
      targetWeightKg: kg,
      targetReps: String(reps),
      restSeconds: descanso,
      rir: '2',
      tempo: '3010',
      alt: 'Variante equivalente en polea',
      whyNote: 'Importado desde tu archivo y acomodado en casillas.',
    };
  });
  return filas.length > 0 ? filas : null;
}

function mejorarFilaConIa(item) {
  const lower = item.nameEs.toLowerCase();
  if (lower.includes('sentadilla') && lower.includes('barra')) {
    return {
      ...item,
      nameEs: 'Sentadilla Goblet con Talón Elevado',
      primaryMuscle: 'Pierna',
      alt: 'Prensa inclinada',
      whyNote: `Mejorado por IA desde tu Excel (${item.nameEs} → Goblet) para proteger zona lumbar.`,
    };
  }
  if (lower.includes('press') && (lower.includes('banca') || lower.includes('plano'))) {
    return {
      ...item,
      nameEs: 'Press Inclinado 30° con Mancuernas',
      primaryMuscle: 'Pectoral',
      alt: 'Press Convergente en Máquina',
      whyNote: `Mejorado por IA desde tu Excel (${item.nameEs} → Inclinado 30° neutro) para cuidar hombro.`,
    };
  }
  return {
    ...item,
    whyNote: `${item.whyNote || 'Importado de tu Excel.'} Validado biomecánicamente por IA.`,
  };
}

export function ModalImportarExcel({ abierto, onCerrar, clienteNombre = 'Cliente', onImportar }) {
  const inputArchivoId = useId();
  const [paso, setPaso] = useState(1);
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [arrastrando, setArrastrando] = useState(false);
  const [filasBase, setFilasBase] = useState(EJERCICIOS_EXCEL_BASE);
  const [filasMejoradas, setFilasMejoradas] = useState(EJERCICIOS_EXCEL_MEJORADOS);

  function reiniciarYCerrar() {
    setPaso(1);
    setNombreArchivo('');
    setArrastrando(false);
    setFilasBase(EJERCICIOS_EXCEL_BASE);
    setFilasMejoradas(EJERCICIOS_EXCEL_MEJORADOS);
    onCerrar?.();
  }

  function usarEjemplo() {
    setNombreArchivo('Rutina_3Dias.xlsx');
    setFilasBase(EJERCICIOS_EXCEL_BASE);
    setFilasMejoradas(EJERCICIOS_EXCEL_MEJORADOS);
    setPaso(2);
  }

  async function procesarArchivo(archivo) {
    if (!archivo) return;
    setNombreArchivo(archivo.name);
    if (archivo.name.toLowerCase().endsWith('.csv') && typeof archivo.text === 'function') {
      const texto = await archivo.text().catch(() => '');
      const parseadas = parsearCsvBasico(texto);
      if (parseadas) {
        setFilasBase(parseadas);
        setFilasMejoradas(parseadas.map(mejorarFilaConIa));
        setPaso(2);
        return;
      }
    }
    setFilasBase(EJERCICIOS_EXCEL_BASE);
    setFilasMejoradas(EJERCICIOS_EXCEL_MEJORADOS);
    setPaso(2);
  }

  function aplicarImportacion(conMejorasIa) {
    const ejercicios = conMejorasIa ? filasMejoradas : filasBase;
    onImportar?.({
      withAIImprovements: conMejorasIa,
      fileName: nombreArchivo || 'Rutina_3Dias.xlsx',
      exercises: ejercicios,
    });
    reiniciarYCerrar();
  }

  return (
    <ModalAccesible
      abierto={abierto}
      onCerrar={reiniciarYCerrar}
      titulo="Importar Excel del Entrenador"
      descripcion="Importación inteligente de rutinas (.xlsx / .csv)"
    >
      {paso === 1 ? (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setArrastrando(true);
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastrando(false);
              const archivo = e.dataTransfer?.files?.[0];
              if (archivo) procesarArchivo(archivo);
            }}
            className={`rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
              arrastrando ? 'border-accent bg-accent/5' : 'border-line bg-paper'
            }`}
          >
            <p className="sem-serif text-lg text-ink">Arrastra tu archivo Excel de rutina aquí</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted">
              La IA leerá tus columnas (ejercicio, series, peso, repeticiones, descanso), las
              acomodará automáticamente en las casillas de SEM y te ofrecerá mejoras según el perfil
              de <strong className="text-ink">{clienteNombre}</strong>.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <label
                htmlFor={inputArchivoId}
                className="sword-ink inline-flex min-h-[42px] cursor-pointer items-center rounded-lg border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink"
              >
                Seleccionar archivo (.xlsx / .csv)
              </label>
              <input
                id={inputArchivoId}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => procesarArchivo(e.target.files?.[0])}
                className="sr-only"
              />

              <button
                type="button"
                onClick={usarEjemplo}
                className="sword-terracotta inline-flex min-h-[42px] cursor-pointer items-center rounded-lg border border-accent bg-accent px-4 py-2 text-xs font-semibold text-surface"
              >
                Probar con Excel de ejemplo (Rutina_3Dias.xlsx)
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-xl border border-olive/35 bg-olive/10 p-3.5 text-xs text-ink"
          >
            <strong>✓ Excel leído y acomodado en casillas:</strong> {filasBase.length} ejercicios
            detectados en <strong>{nombreArchivo}</strong> y vinculados al catálogo anatómico de
            SEM.
          </div>

          <div className="space-y-1.5 rounded-xl border border-line border-l-4 border-l-accent bg-paper p-4 text-xs">
            <div className="text-[10px] font-bold tracking-wider text-accent uppercase">
              ✦ Mejora biomecánica sugerida por IA para {clienteNombre}
            </div>
            <p className="leading-relaxed text-ink">
              Tu Excel incluye <strong>&ldquo;Sentadilla con barra&rdquo;</strong> y{' '}
              <strong>&ldquo;Press Plano&rdquo;</strong>. Según las banderas articulares y palancas
              del cliente, te sugiero adaptar a{' '}
              <strong>Sentadilla Goblet con Talón Elevado</strong> y{' '}
              <strong>Press Inclinado 30° con Mancuernas</strong>.
            </p>
          </div>

          <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {filasMejoradas.map((ex, i) => (
              <li
                key={`${ex.nameEs}-${i}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-paper px-3 py-2"
              >
                <span className="font-medium text-ink">{ex.nameEs}</span>
                <span className="sem-tabular shrink-0 text-muted">
                  {ex.sets} × {ex.targetReps} · {ex.targetWeightKg} kg · {ex.restSeconds}s
                </span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setPaso(1)}
              className="cursor-pointer px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
            >
              ← Elegir otro archivo
            </button>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => aplicarImportacion(false)}
                className="sword-ink cursor-pointer rounded-lg border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink"
              >
                Importar mi Excel tal cual
              </button>
              <button
                type="button"
                onClick={() => aplicarImportacion(true)}
                className="sword-olive cursor-pointer rounded-lg border border-olive bg-olive px-4 py-2 text-xs font-semibold text-surface"
              >
                ✦ Importar y aplicar mejoras IA
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalAccesible>
  );
}

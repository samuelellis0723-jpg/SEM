import { useId, useState } from 'react';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const LOTE_EJEMPLO_DEFAULT = [
  {
    cedula: '1-1452-0891',
    nombre: 'Camila Rojas Méndez',
    plan: 'Mensual Integral · 2027-01-15',
    estadoUpsert: 'actualizacion',
  },
  {
    cedula: '1-1890-0324',
    nombre: 'Andrés Valverde Solís',
    plan: 'Trimestral · 2027-03-01',
    estadoUpsert: 'nuevo',
  },
  {
    cedula: '2-0745-0118',
    nombre: 'Sofía Chacón Quesada',
    plan: 'Mensual · Fecha inválida',
    estadoUpsert: 'observacion',
  },
];

function parsearLineasCsv(texto, cedulasExistentes = new Set()) {
  const lineas = texto
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter(Boolean);

  if (lineas.length <= 1) {
    return [];
  }

  const cedulasEnArchivo = new Set();

  return lineas.slice(1).map((linea) => {
    const [cedulaRaw = '', nombreRaw = '', planRaw = '', vigenciaRaw = ''] = linea
      .split(',')
      .map((campo) => campo.trim());

    const cedula = cedulaRaw;
    const nombre = nombreRaw || 'Sin nombre';
    const fechaValida = !vigenciaRaw || /^\d{4}-\d{2}-\d{2}$/.test(vigenciaRaw);
    const duplicadaEnArchivo = cedula && cedulasEnArchivo.has(cedula);
    if (cedula) {
      cedulasEnArchivo.add(cedula);
    }

    let estadoUpsert = 'nuevo';
    if (!cedula || !fechaValida || duplicadaEnArchivo) {
      estadoUpsert = 'observacion';
    } else if (cedulasExistentes.has(cedula)) {
      estadoUpsert = 'actualizacion';
    }

    return {
      cedula: cedula || '—',
      nombre,
      plan: vigenciaRaw ? `${planRaw || 'Plan'} · ${vigenciaRaw}` : planRaw || 'Plan Mensual',
      estadoUpsert,
    };
  });
}

export function ImportadorCsvPreview({
  cedulasExistentes = [],
  alConfirmarImportacion,
}) {
  const { te } = useEmpresaI18n();
  const inputId = useId();
  const [filasPreview, setFilasPreview] = useState([]);
  const [mensajeFeedback, setMensajeFeedback] = useState('');
  const [mensajeError, setMensajeError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const conjuntoExistentes = new Set(cedulasExistentes);

  function cargarLoteEjemplo() {
    setFilasPreview(LOTE_EJEMPLO_DEFAULT);
    setMensajeFeedback('');
    setMensajeError('');
  }

  async function manejarArchivo(evento) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;

    const contenido = await archivo.text();
    const filas = parsearLineasCsv(contenido, conjuntoExistentes);
    setFilasPreview(filas.length > 0 ? filas : LOTE_EJEMPLO_DEFAULT);
    setMensajeFeedback('');
    setMensajeError('');
  }

  async function confirmar() {
    const nuevos = filasPreview.filter((fila) => fila.estadoUpsert === 'nuevo');
    const actualizados = filasPreview.filter((fila) => fila.estadoUpsert === 'actualizacion');
    const seleccion = [...nuevos, ...actualizados];

    setGuardando(true);
    setMensajeError('');
    try {
      const resultado = await alConfirmarImportacion?.(seleccion);
      setMensajeFeedback(
        te('miembros.importacionAplicada', {
          nuevos: Number(resultado?.createdCount ?? nuevos.length),
          actualizados: Number(resultado?.updatedCount ?? actualizados.length),
        }),
      );
      setFilasPreview([]);
    } catch (err) {
      setMensajeError(
        err?.mensaje || 'No se pudo aplicar la importación. Revisa las filas e intenta de nuevo.',
      );
    } finally {
      setGuardando(false);
    }
  }

  const conteoNuevos = filasPreview.filter((f) => f.estadoUpsert === 'nuevo').length;
  const conteoActualizaciones = filasPreview.filter((f) => f.estadoUpsert === 'actualizacion').length;
  const conteoObservaciones = filasPreview.filter((f) => f.estadoUpsert === 'observacion').length;

  function obtenerBadge(estadoUpsert) {
    if (estadoUpsert === 'nuevo') {
      return {
        etiqueta: te('miembros.estadoNuevo'),
        detalle: te('miembros.detalleNuevo'),
        clases: 'border-olive/40 bg-olive/10 text-olive',
      };
    }
    if (estadoUpsert === 'actualizacion') {
      return {
        etiqueta: te('miembros.estadoActualizacion'),
        detalle: te('miembros.detalleActualizacion'),
        clases: 'border-line bg-paper text-ink',
      };
    }
    return {
      etiqueta: te('miembros.estadoObservacion'),
      detalle: te('miembros.detalleObservacion'),
      clases: 'border-amber/50 bg-amber/10 text-amber',
    };
  }

  return (
    <section
      aria-labelledby="importador-csv-titulo"
      className="rounded-lg border border-line bg-surface p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="importador-csv-titulo" className="text-xl text-ink">
            {te('miembros.importadorTitulo')}
          </h2>
          <p className="mt-1 text-sm text-muted">{te('miembros.importadorAyuda')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={inputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-md border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-ink"
          >
            {te('miembros.subirArchivoLabel')}
            <input
              id={inputId}
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={manejarArchivo}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={cargarLoteEjemplo}
            className="min-h-[44px] cursor-pointer rounded-md bg-accent px-4 py-2 text-sm font-medium text-surface transition-opacity hover:opacity-90"
          >
            {te('miembros.cargarEjemploBtn')}
          </button>
        </div>
      </div>

      {mensajeFeedback ? (
        <p
          role="status"
          className="mt-4 rounded-md border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-olive"
        >
          {mensajeFeedback}
        </p>
      ) : null}

      {mensajeError ? (
        <p
          role="alert"
          className="mt-4 rounded-md border border-clinical-red/40 bg-surface px-4 py-3 text-sm text-clinical-red"
        >
          {mensajeError}
        </p>
      ) : null}

      {filasPreview.length > 0 ? (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-line bg-paper p-3">
              <p className="sem-meta text-xs text-muted">{te('miembros.resumenNuevos')}</p>
              <p className="sem-tabular mt-1 text-2xl font-serif text-olive">{conteoNuevos}</p>
            </div>
            <div className="rounded-md border border-line bg-paper p-3">
              <p className="sem-meta text-xs text-muted">{te('miembros.resumenActualizaciones')}</p>
              <p className="sem-tabular mt-1 text-2xl font-serif text-ink">{conteoActualizaciones}</p>
            </div>
            <div className="rounded-md border border-line bg-paper p-3">
              <p className="sem-meta text-xs text-muted">{te('miembros.resumenObservaciones')}</p>
              <p className="sem-tabular mt-1 text-2xl font-serif text-amber">{conteoObservaciones}</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                  <th scope="col" className="px-4 py-3">{te('miembros.colCedula')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colNombre')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colPlan')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colEstadoUpsert')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colDetalle')}</th>
                </tr>
              </thead>
              <tbody>
                {filasPreview.map((fila, indice) => {
                  const badge = obtenerBadge(fila.estadoUpsert);
                  return (
                    <tr key={`${fila.cedula}-${indice}`} className="border-b border-line/70 last:border-b-0">
                      <td className="sem-tabular px-4 py-3 font-medium text-ink">{fila.cedula}</td>
                      <td className="px-4 py-3 text-ink">{fila.nombre}</td>
                      <td className="px-4 py-3 text-muted">{fila.plan}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.clases}`}
                        >
                          {badge.etiqueta}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">{badge.detalle}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => setFilasPreview([])}
              className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-4 py-2 text-sm text-ink"
            >
              {te('miembros.limpiarPreview')}
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={guardando}
              className="min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface disabled:opacity-60"
            >
              {te('miembros.confirmarImportacion')}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

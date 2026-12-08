import { useCallback, useEffect, useId, useState } from 'react';
import { ImportadorCsvPreview } from '../../componentes/empresa/ImportadorCsvPreview.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  confirmarImportacionMiembros,
  listarMiembros,
  previsualizarImportacionMiembros,
} from '../../servicios/operacionServicio.js';

const ESTADO_PLAN = {
  up_to_date: 'Al día',
  in_grace: 'En gracia',
  overdue: 'Vencido',
  paid: 'Al día',
};

function mapearMiembro(raw) {
  const vencimiento = raw.membershipEndsAt || raw.validUntil || raw.membershipExpiresAt || null;
  const estadoPlan = ESTADO_PLAN[raw.paymentStatus] || raw.paymentStatus || 'Al día';
  return {
    id: raw.id,
    cedula: raw.nationalId || raw.national_id || raw.cedula || '—',
    nombre: raw.fullName || raw.nombre || 'Cliente SEM',
    estado: raw.paymentStatus || 'up_to_date',
    plan: vencimiento ? `${estadoPlan} · Vence ${String(vencimiento).slice(0, 10)}` : estadoPlan,
    email: raw.email || '—',
    telefono: raw.phone || '—',
  };
}

export function EmpresaMiembrosPagina({
  estadoVista = 'success',
  miembrosIniciales,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const busquedaId = useId();
  const [miembros, setMiembros] = useState(miembrosIniciales || []);
  const [consulta, setConsulta] = useState('');
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');

  const cargarMiembros = useCallback(async (signal) => {
    setEstadoCarga('loading');
    setErrorCarga(false);
    try {
      const respuesta = await listarMiembros({}, { signal });
      setMiembros(
        extraerListaRespuesta(respuesta, ['members', 'items']).map(mapearMiembro),
      );
      setEstadoCarga('success');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setErrorCarga(true);
      setEstadoCarga('error');
    }
  }, []);

  useEffect(() => {
    if (miembrosIniciales) return undefined;
    const controlador = new AbortController();
    cargarMiembros(controlador.signal);
    return () => controlador.abort();
  }, [cargarMiembros, miembrosIniciales]);

  if (estadoVista === 'loading' || estadoCarga === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (errorCarga) {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => {
            if (alReintentar) {
              alReintentar();
              return;
            }
            cargarMiembros();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  async function manejarImportacion(registrosValidos) {
    const filas = registrosValidos
      .map((registro) => ({
        fullName: String(registro.nombre || '').trim(),
        nationalId: String(registro.cedula || '').trim(),
      }))
      .filter((fila) => fila.fullName && fila.nationalId && fila.nationalId !== '—');

    if (filas.length === 0) {
      return { createdCount: 0, updatedCount: 0 };
    }

    const preview = await previsualizarImportacionMiembros({ rows: filas });
    const previewId = preview?.dato?.previewId;
    const commit = await confirmarImportacionMiembros(
      previewId ? { previewId } : { rows: filas },
    );

    await cargarMiembros();

    return {
      createdCount: commit?.dato?.createdCount ?? preview?.dato?.toCreateCount ?? 0,
      updatedCount: commit?.dato?.updatedCount ?? preview?.dato?.toUpdateCount ?? 0,
    };
  }

  const filtrados =
    estadoVista === 'empty'
      ? []
      : miembros.filter((m) => {
          const termino = consulta.trim().toLowerCase();
          if (!termino) return true;
          return (
            m.nombre.toLowerCase().includes(termino) ||
            m.cedula.toLowerCase().includes(termino) ||
            m.email.toLowerCase().includes(termino)
          );
        });

  return (
    <div className="space-y-6">
      <header>
        <p className="sem-meta text-xs font-semibold text-accent">DIRECTORIO · UPSERT</p>
        <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('miembros.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{te('miembros.subtitulo')}</p>
      </header>

      <ImportadorCsvPreview
        cedulasExistentes={miembros.map((m) => m.cedula)}
        alConfirmarImportacion={manejarImportacion}
      />

      <section
        aria-labelledby="directorio-miembros-titulo"
        className="rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="directorio-miembros-titulo" className="text-xl text-ink">
            {te('miembros.directorioTitulo')}
          </h2>

          <div className="w-full sm:w-72">
            <label htmlFor={busquedaId} className="sr-only">
              {te('comun.buscar')}
            </label>
            <input
              id={busquedaId}
              type="search"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              placeholder={te('miembros.buscarPlaceholder')}
              className="min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        {filtrados.length === 0 ? (
          <p role="status" className="mt-5 text-sm text-muted">
            {te('miembros.sinMiembros')}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-md border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                  <th scope="col" className="px-4 py-3">{te('miembros.colCedula')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colNombre')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colPlan')}</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((miembro) => (
                  <tr key={miembro.id} className="border-b border-line/70 last:border-b-0">
                    <td className="sem-tabular px-4 py-3 font-medium text-ink">{miembro.cedula}</td>
                    <td className="px-4 py-3 text-ink">{miembro.nombre}</td>
                    <td className="px-4 py-3 text-muted">{miembro.plan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

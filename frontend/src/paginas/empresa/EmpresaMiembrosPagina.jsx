import { useId, useState } from 'react';
import { ImportadorCsvPreview } from '../../componentes/empresa/ImportadorCsvPreview.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const MIEMBROS_DEFAULT = [
  {
    id: 'm-1',
    cedula: '1-1452-0891',
    nombre: 'Camila Rojas Méndez',
    plan: 'Mensual Integral · 2026-12-30',
    estado: 'al_dia',
  },
  {
    id: 'm-2',
    cedula: '1-1620-0442',
    nombre: 'Diego Vargas Mora',
    plan: 'Trimestral · 2026-12-06',
    estado: 'gracia',
  },
];

export function EmpresaMiembrosPagina({
  estadoVista = 'success',
  miembrosIniciales = MIEMBROS_DEFAULT,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const busquedaId = useId();
  const [miembros, setMiembros] = useState(miembrosIniciales);
  const [consulta, setConsulta] = useState('');

  if (estadoVista === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (estadoVista === 'error') {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => alReintentar?.()}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  function manejarImportacion(registrosValidos) {
    setMiembros((actuales) => {
      const porCedula = new Map(actuales.map((m) => [m.cedula, m]));
      registrosValidos.forEach((registro, idx) => {
        const previo = porCedula.get(registro.cedula);
        if (previo) {
          porCedula.set(registro.cedula, {
            ...previo,
            nombre: registro.nombre,
            plan: registro.plan,
            estado: 'al_dia',
          });
        } else {
          porCedula.set(registro.cedula, {
            id: `imp-${Date.now()}-${idx}`,
            cedula: registro.cedula,
            nombre: registro.nombre,
            plan: registro.plan,
            estado: 'al_dia',
          });
        }
      });
      return Array.from(porCedula.values());
    });
  }

  const filtrados =
    estadoVista === 'empty'
      ? []
      : miembros.filter((m) => {
          const termino = consulta.trim().toLowerCase();
          if (!termino) return true;
          return (
            m.nombre.toLowerCase().includes(termino) ||
            m.cedula.toLowerCase().includes(termino)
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

import { useEffect, useState } from 'react';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

/**
 * Paso 2 del flujo en 2 clics para reasignar cartera de un entrenador
 * (Permanente o Temporal, reparto equitativo o entrenador específico).
 */
export function ModalReasignarCartera({
  entrenadorOrigen,
  entrenadoresDisponibles = [],
  alCerrar,
  alConfirmar,
}) {
  const { te } = useEmpresaI18n();
  const [modalidad, setModalidad] = useState('permanente');
  const [fechaRegreso, setFechaRegreso] = useState('2027-01-20');
  const [destinoTipo, setDestinoTipo] = useState('equitativo');
  const [entrenadorDestinoId, setEntrenadorDestinoId] = useState(
    entrenadoresDisponibles[0]?.id || '',
  );

  useEffect(() => {
    function manejarTecla(evento) {
      if (evento.key === 'Escape') {
        alCerrar?.();
      }
    }
    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [alCerrar]);

  if (!entrenadorOrigen) {
    return null;
  }

  function manejarEnvio(evento) {
    evento.preventDefault();
    alConfirmar?.({
      entrenadorOrigenId: entrenadorOrigen.id,
      modalidad,
      fechaRegreso: modalidad === 'temporal' ? fechaRegreso : null,
      destinoTipo,
      entrenadorDestinoId: destinoTipo === 'especifico' ? entrenadorDestinoId : null,
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-reasignar-titulo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-line bg-surface p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-reasignar-titulo" className="text-xl text-ink">
              {te('personal.modalTitulo', { nombre: entrenadorOrigen.nombre })}
            </h2>
            <p className="mt-1 text-sm text-muted">{te('personal.modalSubtitulo')}</p>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="min-h-[44px] min-w-[44px] cursor-pointer rounded-md border border-line bg-paper text-sm text-ink"
            aria-label={te('comun.cerrar')}
          >
            ×
          </button>
        </div>

        <form onSubmit={manejarEnvio} className="mt-5 space-y-4">
          <fieldset className="space-y-2">
            <legend className="sem-meta text-xs font-semibold text-muted">
              {te('personal.modalidadLabel')}
            </legend>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
              <input
                type="radio"
                name="modalidad"
                value="permanente"
                checked={modalidad === 'permanente'}
                onChange={() => setModalidad('permanente')}
              />
              <span>{te('personal.modalidadPermanente')}</span>
            </label>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
              <input
                type="radio"
                name="modalidad"
                value="temporal"
                checked={modalidad === 'temporal'}
                onChange={() => setModalidad('temporal')}
              />
              <span>{te('personal.modalidadTemporal')}</span>
            </label>
          </fieldset>

          {modalidad === 'temporal' ? (
            <div>
              <label
                htmlFor="fecha-regreso-cartera"
                className="block text-xs font-medium text-muted"
              >
                {te('personal.fechaRegresoLabel')}
              </label>
              <input
                id="fecha-regreso-cartera"
                type="date"
                value={fechaRegreso}
                onChange={(e) => setFechaRegreso(e.target.value)}
                required
                className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="sem-meta text-xs font-semibold text-muted">
              {te('personal.destinoLabel')}
            </legend>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
              <input
                type="radio"
                name="destinoTipo"
                value="equitativo"
                checked={destinoTipo === 'equitativo'}
                onChange={() => setDestinoTipo('equitativo')}
              />
              <span>{te('personal.destinoEquitativo')}</span>
            </label>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
              <input
                type="radio"
                name="destinoTipo"
                value="especifico"
                checked={destinoTipo === 'especifico'}
                onChange={() => setDestinoTipo('especifico')}
              />
              <span>{te('personal.destinoEspecifico')}</span>
            </label>
          </fieldset>

          {destinoTipo === 'especifico' && entrenadoresDisponibles.length > 0 ? (
            <div>
              <label
                htmlFor="entrenador-destino-select"
                className="block text-xs font-medium text-muted"
              >
                {te('personal.seleccionarEntrenador')}
              </label>
              <select
                id="entrenador-destino-select"
                value={entrenadorDestinoId}
                onChange={(e) => setEntrenadorDestinoId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                {entrenadoresDisponibles.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.nombre} ({ent.clientesActivos})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={alCerrar}
              className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-4 py-2 text-sm text-ink"
            >
              {te('comun.cancelar')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
            >
              {te('personal.confirmarReasignacion')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

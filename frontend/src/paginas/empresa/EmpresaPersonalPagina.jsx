import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ModalReasignarCartera } from '../../componentes/empresa/ModalReasignarCartera.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  listarMiembros,
  listarPersonal,
  reasignarCartera,
} from '../../servicios/operacionServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapearEntrenador(raw, sedes) {
  const branchId = raw.branchId || raw.branch_id || null;
  const turnoCrudo = raw.shiftStatus || raw.shift_status || '—';
  const turno = ({ on_duty: 'En turno', off_duty: 'Fuera de turno', in_evaluation: 'En evaluación' })[turnoCrudo] || turnoCrudo;
  return {
    id: raw.id,
    nombre: raw.fullName || raw.nombre || 'Entrenador SEM',
    rol: raw.role || 'trainer',
    branchId,
    sede:
      branchId && sedes.length > 0
        ? sedes.find((s) => String(s.id) === String(branchId))?.nombre || '—'
        : sedes.length > 0
          ? sedes[0].nombre
          : '—',
    turno,
    clientesActivos: Number(raw.activeClientsCount ?? raw.active_clients_count ?? 0),
  };
}

function repartirIds(ids, destinos) {
  if (destinos.length === 0) return [];
  const chunks = destinos.map(() => []);
  ids.forEach((id, idx) => {
    chunks[idx % destinos.length].push(id);
  });
  return chunks;
}

export function EmpresaPersonalPagina({
  estadoVista = 'success',
  entrenadoresIniciales,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const contexto = useOutletContext?.() || {};
  const sedesContexto = contexto.sedes;
  const sedes = useMemo(
    () => (Array.isArray(sedesContexto) ? sedesContexto : []),
    [sedesContexto],
  );
  const sedeActivaId = contexto.sedeActivaId;

  const [entrenadores, setEntrenadores] = useState(entrenadoresIniciales || []);
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');
  const [entrenadorSeleccionado, setEntrenadorSeleccionado] = useState(null);
  const [mensajeFeedback, setMensajeFeedback] = useState('');
  const [mensajeError, setMensajeError] = useState('');
  const [procesando, setProcesando] = useState(false);

  const cargarPersonal = useCallback(
    async (signal) => {
      const query = ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {};
      setEstadoCarga('loading');
      setErrorCarga(false);
      try {
        const respuesta = await listarPersonal(query, { signal });
        const items = extraerListaRespuesta(respuesta, ['staff', 'items'])
          .map((item) => mapearEntrenador(item, sedes))
          .filter((item) => item.rol === 'trainer' && item.id);
        setEntrenadores(items);
        setEstadoCarga('success');
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setErrorCarga(true);
        setEstadoCarga('error');
      }
    },
    [sedeActivaId, sedes],
  );

  useEffect(() => {
    if (entrenadoresIniciales) return undefined;
    const controlador = new AbortController();
    cargarPersonal(controlador.signal);
    return () => controlador.abort();
  }, [cargarPersonal, entrenadoresIniciales]);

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
            cargarPersonal();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  async function confirmarReasignacion({
    entrenadorOrigenId,
    modalidad,
    fechaRegreso,
    destinoTipo,
    entrenadorDestinoId,
  }) {
    const origen = entrenadores.find((e) => e.id === entrenadorOrigenId);
    if (!origen) return;

    const destinos = entrenadores.filter((e) => e.id !== entrenadorOrigenId);
    if (destinos.length === 0) {
      setMensajeError(
        te('personal.sinDestino') ||
          'No hay otro entrenador válido para recibir la cartera.',
      );
      return;
    }

    setProcesando(true);
    setMensajeError('');
    setMensajeFeedback('');

    const mode = modalidad === 'temporal' ? 'temporary' : 'permanent';
    const endsAt = modalidad === 'temporal' ? fechaRegreso : undefined;

    try {
      if (destinoTipo === 'especifico' && entrenadorDestinoId) {
        await reasignarCartera({
          fromTrainerId: entrenadorOrigenId,
          toTrainerId: entrenadorDestinoId,
          mode,
          endsAt,
        });
      } else {
        const respuestaMiembros = await listarMiembros();
        const ids = extraerListaRespuesta(respuestaMiembros, ['members', 'items'])
          .filter(
            (miembro) =>
              String(miembro.assignedTrainerId || miembro.assigned_trainer_id || '') ===
              String(entrenadorOrigenId),
          )
          .map((miembro) => miembro.id);
        const chunks = repartirIds(ids, destinos);

        if (ids.length === 0) {
          await reasignarCartera({
            fromTrainerId: entrenadorOrigenId,
            toTrainerId: destinos[0].id,
            mode,
            endsAt,
          });
        } else {
          await Promise.all(
            destinos.map((destino, idx) =>
              chunks[idx].length > 0
                ? reasignarCartera({
                    fromTrainerId: entrenadorOrigenId,
                    toTrainerId: destino.id,
                    mode,
                    endsAt,
                    clientProfileIds: chunks[idx],
                  })
                : Promise.resolve(),
            ),
          );
        }
      }

      await cargarPersonal();
      setEntrenadorSeleccionado(null);
      setMensajeFeedback(
        te('personal.reasignacionOk', {
          origen: origen.nombre,
          modalidad:
            modalidad === 'temporal'
              ? te('personal.modalidadTemporal')
              : te('personal.modalidadPermanente'),
        }),
      );
    } catch (err) {
      setMensajeError(
        err?.mensaje || 'No se pudo reasignar la cartera. Intenta nuevamente.',
      );
    } finally {
      setProcesando(false);
    }
  }

  const listaVisible = estadoVista === 'empty' ? [] : entrenadores;

  return (
    <div className="space-y-6">
      <header>
        <p className="sem-meta text-xs font-semibold text-accent">EQUIPO Y CARTERAS</p>
        <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('personal.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{te('personal.subtitulo')}</p>
      </header>

      {mensajeFeedback ? (
        <p
          role="status"
          className="rounded-md border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-olive"
        >
          {mensajeFeedback}
        </p>
      ) : null}

      {mensajeError ? (
        <p
          role="alert"
          className="rounded-md border border-clinical-red/40 bg-surface px-4 py-3 text-sm text-clinical-red"
        >
          {mensajeError}
        </p>
      ) : null}

      {listaVisible.length === 0 ? (
        <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
          {te('personal.sinPersonal')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {listaVisible.map((entrenador) => (
            <article
              key={entrenador.id}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5"
            >
              <div>
                <p className="sem-meta text-xs text-muted">{entrenador.sede}</p>
                <h2 className="mt-1 text-xl text-ink">{entrenador.nombre}</h2>
                <p className="mt-1 text-xs text-muted">
                  {te('personal.turnoLabel')}: <span className="sem-tabular">{entrenador.turno}</span>
                </p>
                <p className="sem-tabular mt-3 text-2xl font-serif text-ink">
                  {entrenador.clientesActivos}{' '}
                  <span className="font-sans text-xs text-muted">
                    {te('personal.carteraLabel')}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setEntrenadorSeleccionado(entrenador)}
                className="mt-5 min-h-[44px] w-full cursor-pointer rounded-md border border-accent bg-paper px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-surface"
              >
                {te('personal.reasignarBtn')}
              </button>
            </article>
          ))}
        </div>
      )}

      <ModalReasignarCartera
        entrenadorOrigen={entrenadorSeleccionado}
        entrenadoresDisponibles={entrenadores.filter(
          (e) => e.id !== entrenadorSeleccionado?.id,
        )}
        alCerrar={() => {
          if (!procesando) setEntrenadorSeleccionado(null);
        }}
        alConfirmar={confirmarReasignacion}
      />
    </div>
  );
}

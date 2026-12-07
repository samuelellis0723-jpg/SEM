import { useState } from 'react';
import { ModalReasignarCartera } from '../../componentes/empresa/ModalReasignarCartera.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';

const ENTRENADORES_DEFAULT = [
  {
    id: 'ent-1',
    nombre: 'Mateo Solano',
    sede: 'Sede Central',
    turno: '06:00 – 14:00',
    clientesActivos: 24,
  },
  {
    id: 'ent-2',
    nombre: 'Laura Jiménez',
    sede: 'Sede Central',
    turno: '13:00 – 21:00',
    clientesActivos: 20,
  },
  {
    id: 'ent-3',
    nombre: 'Carlos Quesada',
    sede: 'Sede Central',
    turno: '08:00 – 16:00',
    clientesActivos: 18,
  },
];

export function EmpresaPersonalPagina({
  estadoVista = 'success',
  entrenadoresIniciales = ENTRENADORES_DEFAULT,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const [entrenadores, setEntrenadores] = useState(entrenadoresIniciales);
  const [entrenadorSeleccionado, setEntrenadorSeleccionado] = useState(null);
  const [mensajeFeedback, setMensajeFeedback] = useState('');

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

  function confirmarReasignacion({
    entrenadorOrigenId,
    modalidad,
    destinoTipo,
    entrenadorDestinoId,
  }) {
    const origen = entrenadores.find((e) => e.id === entrenadorOrigenId);
    if (!origen) return;

    const restantes = entrenadores.filter((e) => e.id !== entrenadorOrigenId);
    const clientesARepartir = origen.clientesActivos;

    const actualizados = entrenadores.map((ent) => {
      if (ent.id === entrenadorOrigenId) {
        return { ...ent, clientesActivos: 0 };
      }

      if (destinoTipo === 'especifico') {
        if (ent.id === entrenadorDestinoId) {
          return { ...ent, clientesActivos: ent.clientesActivos + clientesARepartir };
        }
        return ent;
      }

      const cuotaBase = Math.floor(clientesARepartir / Math.max(1, restantes.length));
      const sobrante = clientesARepartir % Math.max(1, restantes.length);
      const indiceEnRestantes = restantes.findIndex((r) => r.id === ent.id);
      const extra = indiceEnRestantes < sobrante ? 1 : 0;

      return { ...ent, clientesActivos: ent.clientesActivos + cuotaBase + extra };
    });

    setEntrenadores(actualizados);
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
        alCerrar={() => setEntrenadorSeleccionado(null)}
        alConfirmar={confirmarReasignacion}
      />
    </div>
  );
}

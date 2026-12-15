import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  crearEventoEmpresa,
  eliminarEventoEmpresa,
  listarEventosEmpresa,
} from '../../servicios/operacionServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CATEGORIA_A_BACKEND = {
  Evento: 'event',
  Reto: 'challenge',
  Horario: 'schedule_notice',
  Promo: 'promo',
};

const CATEGORIA_DESDE_BACKEND = {
  event: 'Evento',
  challenge: 'Reto',
  schedule_notice: 'Horario',
  promo: 'Promo',
};

function formatearFechaEvento(valor) {
  const texto = String(valor || '');
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(texto);
  if (!match) return texto || '—';
  const [, anio, mes, dia, hora = '09', minuto = '00'] = match;
  return `${anio}-${mes}-${dia} · ${hora}:${minuto}`;
}

function mapearEvento(raw, sedes) {
  const branchId = raw.branch_id || raw.branchId || null;
  const evento = {
    id: raw.id,
    titulo: raw.title || raw.titulo || 'Evento SEM',
    categoria:
      CATEGORIA_DESDE_BACKEND[raw.event_type || raw.eventType] ||
      raw.event_type ||
      raw.eventType ||
      'Evento',
    fecha: formatearFechaEvento(raw.starts_at || raw.startsAt),
    descripcion: raw.description || raw.descripcion || '',
    alcance:
      branchId && sedes.length > 0
        ? sedes.find((s) => String(s.id) === String(branchId))?.nombre || '—'
        : 'Todas las sedes',
    eventType: raw.event_type || raw.eventType || 'event',
    startsAt: raw.starts_at || raw.startsAt,
    endsAt: raw.ends_at || raw.endsAt || null,
    branchId,
  };
  return evento;
}

export function EmpresaEventosPagina({
  estadoVista = 'success',
  eventosIniciales,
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

  const [eventos, setEventos] = useState(eventosIniciales || []);
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');
  const [publicando, setPublicando] = useState(false);
  const [errorPublicacion, setErrorPublicacion] = useState('');

  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('Evento');
  const [fecha, setFecha] = useState('2026-12-20');
  const [hora, setHora] = useState('09:00');
  const [alcance, setAlcance] = useState('todas');
  const [descripcion, setDescripcion] = useState('');
  const [eliminandoId, setEliminandoId] = useState(null);

  const cargarEventos = useCallback(
    async (signal) => {
      const query = ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {};
      setEstadoCarga('loading');
      setErrorCarga(false);
      try {
        const respuesta = await listarEventosEmpresa(query, { signal });
        setEventos(
          extraerListaRespuesta(respuesta, ['events', 'items']).map((item) =>
            mapearEvento(item, sedes),
          ),
        );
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
    if (eventosIniciales) return undefined;
    const controlador = new AbortController();
    cargarEventos(controlador.signal);
    return () => controlador.abort();
  }, [cargarEventos, eventosIniciales]);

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
            cargarEventos();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  async function publicarEvento(evento) {
    evento.preventDefault();
    if (!titulo.trim() || !descripcion.trim()) return;

    setPublicando(true);
    setErrorPublicacion('');
    try {
      const branchId = ES_UUID_RE.test(String(alcance)) ? alcance : null;
      const fechaLocal = new Date(`${fecha}T${hora || '09:00'}:00`);
      const startsAtIso = Number.isNaN(fechaLocal.getTime())
        ? `${fecha}T09:00:00.000Z`
        : fechaLocal.toISOString();
      const resp = await crearEventoEmpresa({
        title: titulo.trim(),
        description: descripcion.trim(),
        eventType: CATEGORIA_A_BACKEND[categoria] || 'event',
        startsAt: startsAtIso,
        endsAt: null,
        branchId,
      });
      const creado = resp?.dato || resp;
      if (creado?.id) {
        setEventos((prev) => [mapearEvento(creado, sedes), ...prev]);
      } else {
        await cargarEventos();
      }
      setTitulo('');
      setDescripcion('');
    } catch (err) {
      setErrorPublicacion(
        err?.mensaje || 'No se pudo publicar el evento. Intenta nuevamente.',
      );
    } finally {
      setPublicando(false);
    }
  }

  const listaVisible = estadoVista === 'empty' ? [] : eventos;
  const nombreAlcance =
    alcance === 'todas'
      ? te('comun.todasLasSedes')
      : sedes.find((s) => s.id === alcance)?.nombre || alcance;

  return (
    <div className="space-y-6">
      <header>
        <p className="sem-meta text-xs font-semibold text-accent">COMUNIDAD SEM</p>
        <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('eventos.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{te('eventos.subtitulo')}</p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="form-eventos-titulo"
          className="rounded-2xl border border-line bg-surface p-6 lg:col-span-7"
        >
          <h2 id="form-eventos-titulo" className="text-xl text-ink">
            {te('eventos.formularioTitulo')}
          </h2>

          <form onSubmit={publicarEvento} className="mt-4 space-y-4">
            <div>
              <label htmlFor="ev-titulo" className="block text-xs text-muted">
                {te('eventos.campoTitulo')}
              </label>
              <input
                id="ev-titulo"
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
                className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ev-categoria" className="block text-xs text-muted">
                  {te('eventos.campoCategoria')}
                </label>
                <select
                  id="ev-categoria"
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  <option value="Evento">{te('eventos.catEvento')}</option>
                  <option value="Reto">{te('eventos.catReto')}</option>
                  <option value="Horario">{te('eventos.catHorario')}</option>
                  <option value="Promo">{te('eventos.catPromo')}</option>
                </select>
              </div>

              <div>
                <label htmlFor="ev-fecha" className="block text-xs text-muted">
                  {te('eventos.campoFecha')}
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    id="ev-fecha"
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    required
                    className="min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                  <input
                    id="ev-hora"
                    type="time"
                    aria-label="Hora del evento"
                    value={hora}
                    onChange={(e) => setHora(e.target.value)}
                    className="min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>
            </div>

            {sedes.length > 1 ? (
              <div>
                <label htmlFor="ev-alcance" className="block text-xs text-muted">
                  {te('eventos.campoAlcance')}
                </label>
                <select
                  id="ev-alcance"
                  value={alcance}
                  onChange={(e) => setAlcance(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  <option value="todas">{te('comun.todasLasSedes')}</option>
                  {sedes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label htmlFor="ev-descripcion" className="block text-xs text-muted">
                {te('eventos.campoDescripcion')}
              </label>
              <textarea
                id="ev-descripcion"
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>

            {errorPublicacion ? (
              <p role="alert" className="text-xs font-medium text-clinical-red">
                {errorPublicacion}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={publicando}
              className="min-h-[44px] cursor-pointer rounded-xl bg-ink px-5 py-2 text-sm font-semibold text-paper transition hover:bg-ink/90 disabled:opacity-60"
            >
              {te('eventos.publicarBtn')}
            </button>
          </form>
        </section>

        <section
          aria-labelledby="preview-evento-titulo"
          className="rounded-lg border border-line bg-surface p-6 lg:col-span-5"
        >
          <h2 id="preview-evento-titulo" className="text-xl text-ink">
            {te('eventos.previewTitulo')}
          </h2>

          <article className="mt-4 rounded-lg border border-line bg-paper p-5">
            <span className="sem-meta inline-flex rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
              {categoria}
            </span>
            <h3 className="mt-2 text-lg text-ink">
              {titulo.trim() || te('eventos.campoTitulo')}
            </h3>
            <p className="sem-tabular mt-1 text-xs text-muted">
              {fecha} · {nombreAlcance}
            </p>
            <p className="mt-2 text-sm text-muted">
              {descripcion.trim() || te('eventos.campoDescripcion')}
            </p>
          </article>
        </section>
      </div>

      <section aria-labelledby="activos-eventos-titulo" className="space-y-3">
        <h2 id="activos-eventos-titulo" className="text-xl text-ink">
          {te('eventos.activosTitulo')}
        </h2>

        {listaVisible.length === 0 ? (
          <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
            {te('eventos.sinEventos')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {listaVisible.map((ev) => (
              <article key={ev.id} className="rounded-lg border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="sem-meta text-xs font-semibold text-accent">{ev.categoria}</span>
                  <span className="sem-tabular text-xs text-muted">{ev.fecha}</span>
                </div>
                <h3 className="mt-1 text-lg text-ink">{ev.titulo}</h3>
                <p className="mt-1 text-xs text-muted">{ev.alcance}</p>
                <p className="mt-2 text-sm text-muted">{ev.descripcion}</p>
                {ES_UUID_RE.test(String(ev.id || '')) ? (
                  <div className="mt-3 flex justify-end border-t border-line pt-2.5">
                    <button
                      type="button"
                      disabled={eliminandoId === ev.id}
                      onClick={async () => {
                        setEliminandoId(ev.id);
                        try {
                          await eliminarEventoEmpresa(ev.id);
                          setEventos((prev) => prev.filter((item) => item.id !== ev.id));
                        } finally {
                          setEliminandoId(null);
                        }
                      }}
                      className="cursor-pointer text-xs font-semibold text-accent hover:underline disabled:opacity-50"
                    >
                      {eliminandoId === ev.id ? 'Eliminando...' : 'Eliminar'}
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

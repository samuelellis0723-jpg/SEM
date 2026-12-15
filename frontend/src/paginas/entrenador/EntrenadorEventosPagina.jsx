import { useMemo, useState } from 'react';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import { listarEventosEmpresa } from '../../servicios/operacionServicio.js';

function normalizarCategoria(ev) {
  const crudo = String(ev?.category || ev?.eventType || ev?.event_type || ev?.type || 'evento')
    .trim()
    .toLowerCase();
  if (crudo.includes('reto') || crudo.includes('challenge')) return 'reto';
  if (crudo.includes('aviso') || crudo.includes('notice') || crudo.includes('alert') || crudo.includes('schedule')) {
    return 'aviso';
  }
  return 'evento';
}

function formatearRangoFecha(ev, idioma) {
  const inicioRaw = ev?.startsAt || ev?.starts_at || ev?.eventDate || ev?.date || ev?.createdAt || ev?.created_at;
  if (!inicioRaw) return null;
  const inicio = new Date(inicioRaw);
  if (Number.isNaN(inicio.getTime())) return String(inicioRaw);

  const locale = idioma === 'en' ? 'en-US' : 'es-CR';
  const fechaStr = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(inicio);
  const horaInicio = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(inicio);

  const finRaw = ev?.endsAt || ev?.ends_at;
  if (finRaw) {
    const fin = new Date(finRaw);
    if (!Number.isNaN(fin.getTime())) {
      const horaFin = new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(fin);
      return `${fechaStr} · ${horaInicio} – ${horaFin}`;
    }
  }
  return `${fechaStr} · ${horaInicio}`;
}

export function EntrenadorEventosPagina() {
  const { idioma } = useI18n();
  const esEn = idioma === 'en';
  const sesion = useSesionOpcional();
  const webCtx = useEntrenadorWebOpcional();

  const [filtro, setFiltro] = useState('todos');
  const [busqueda, setBusqueda] = useState('');

  const esEspacioIndependiente = Boolean(
    webCtx?.workspace === 'personal' ||
      sesion?.entornoActivo?.tenantType === 'independent' ||
      sesion?.entornoActivo?.tenant_type === 'independent',
  );

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      if (esEspacioIndependiente) return [];
      const resp = await listarEventosEmpresa({}, { signal });
      return extraerListaRespuesta(resp, ['events', 'items']);
    },
    {
      datosIniciales: [],
      claveDependencia: `trainer-events-${esEspacioIndependiente ? 'indep' : 'gym'}`,
      habilitado: !esEspacioIndependiente,
    },
  );

  const eventos = useMemo(() => {
    const lista = Array.isArray(datos) ? datos : [];
    const ahora = Date.now();
    return lista
      .map((ev) => {
        const inicioRaw = ev?.startsAt || ev?.starts_at || ev?.eventDate || ev?.date;
        const ts = inicioRaw ? new Date(inicioRaw).getTime() : NaN;
        const esProximo = Number.isNaN(ts) ? true : ts >= ahora - 24 * 60 * 60 * 1000;
        return {
          id: ev.id || `${ev.title}-${inicioRaw}`,
          titulo: ev.title || ev.titulo || (esEn ? 'Gym Event' : 'Evento del gimnasio'),
          descripcion: ev.description || ev.descripcion || '',
          ubicacion: ev.location || ev.branchName || ev.branch_name || '',
          categoria: normalizarCategoria(ev),
          fechaLabel: formatearRangoFecha(ev, idioma),
          esProximo,
          cupoMaximo: ev.maxCapacity ?? ev.max_capacity ?? ev.capacity ?? null,
          inscritos: ev.rsvpCount ?? ev.rsvp_count ?? ev.attendeesCount ?? null,
        };
      })
      .filter((ev) => {
        if (filtro === 'proximos' && !ev.esProximo) return false;
        if (filtro === 'reto' && ev.categoria !== 'reto') return false;
        if (filtro === 'aviso' && ev.categoria !== 'aviso') return false;
        const q = busqueda.trim().toLowerCase();
        if (!q) return true;
        return (
          ev.titulo.toLowerCase().includes(q) ||
          ev.descripcion.toLowerCase().includes(q) ||
          ev.ubicacion.toLowerCase().includes(q)
        );
      });
  }, [datos, filtro, busqueda, idioma, esEn]);

  const nombreSede =
    sesion?.entornoActivo?.tenantName ||
    sesion?.entornoActivo?.nombre ||
    (esEn ? 'your gym' : 'tu gimnasio');

  return (
    <div className="space-y-6" data-testid="entrenador-eventos-pagina">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
            {esEn ? 'GYM CALENDAR & NOTICES' : 'AGENDA DEL GIMNASIO · COMUNICADOS'}
          </p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">
            {esEn ? 'Gym Events' : 'Eventos del Gimnasio'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {esEn
              ? `Upcoming events, challenges, and operational notices scheduled by ${nombreSede}.`
              : `Eventos próximos, retos y avisos operativos programados por ${nombreSede}.`}
          </p>
        </div>

        {!esEspacioIndependiente ? (
          <button
            type="button"
            onClick={() => recargar()}
            className="min-h-[40px] cursor-pointer rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-paper"
          >
            {esEn ? 'Refresh' : 'Actualizar'}
          </button>
        ) : null}
      </header>

      {esEspacioIndependiente ? (
        <TarjetaWashi className="py-10 text-center">
          <SelloHanko tono="neutro">
            {esEn ? 'Independent workspace' : 'Espacio independiente'}
          </SelloHanko>
          <h2 className="sem-serif mt-3 text-2xl text-ink">
            {esEn
              ? 'No B2B gym linked to this workspace'
              : 'Sin gimnasio B2B asociado en este espacio'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            {esEn
              ? 'Gym events are published by B2B gym administrators. When you work in a B2B gym environment, all scheduled activities and notices will appear here automatically.'
              : 'Los eventos del gimnasio son publicados por la administración de sedes B2B. Si trabajas también en un gimnasio afiliado, cambia de entorno en el selector superior para ver su calendario.'}
          </p>
        </TarjetaWashi>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label={esEn ? 'Filter events' : 'Filtrar eventos'}
              className="flex flex-wrap gap-2"
            >
              {[
                { id: 'todos', label: esEn ? 'All' : 'Todos' },
                { id: 'proximos', label: esEn ? 'Upcoming' : 'Próximos' },
                { id: 'reto', label: esEn ? 'Challenges' : 'Retos' },
                { id: 'aviso', label: esEn ? 'Notices' : 'Avisos' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={filtro === opt.id}
                  onClick={() => setFiltro(opt.id)}
                  className={`min-h-[38px] cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    filtro === opt.id
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-ink hover:bg-paper'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={esEn ? 'Search events...' : 'Buscar evento o aviso...'}
              aria-label={esEn ? 'Search events' : 'Buscar eventos'}
              className="min-h-[40px] w-full max-w-xs rounded-xl border border-line bg-surface px-3.5 text-sm text-ink"
            />
          </div>

          <EstadoVista
            estado={estado}
            tituloVacio={
              esEn
                ? 'No scheduled gym events yet'
                : 'Aún no hay eventos programados por el gimnasio'
            }
            mensajeError={error?.mensaje}
            onReintentar={recargar}
          >
            {eventos.length === 0 ? (
              <TarjetaWashi className="py-10 text-center">
                <p className="sem-serif text-xl text-ink">
                  {esEn
                    ? 'No events match your filter'
                    : 'No hay eventos programados en esta categoría'}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {esEn
                    ? 'When the gym administration publishes an event, challenge, or notice, it will appear here.'
                    : 'Cuando la administración del gimnasio publique un evento, reto o aviso, aparecerá automáticamente aquí.'}
                </p>
              </TarjetaWashi>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {eventos.map((ev) => (
                  <TarjetaWashi key={ev.id} as="article" className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <SelloHanko
                          tono={
                            ev.categoria === 'reto'
                              ? 'acento'
                              : ev.categoria === 'aviso'
                                ? 'neutro'
                                : 'oliva'
                          }
                        >
                          {ev.categoria === 'reto'
                            ? esEn
                              ? 'Challenge'
                              : 'Reto'
                            : ev.categoria === 'aviso'
                              ? esEn
                                ? 'Notice'
                                : 'Aviso'
                              : esEn
                                ? 'Event'
                                : 'Evento'}
                        </SelloHanko>
                        {ev.fechaLabel ? (
                          <span className="text-xs font-medium text-muted">{ev.fechaLabel}</span>
                        ) : null}
                      </div>

                      <h2 className="sem-serif text-xl text-ink">{ev.titulo}</h2>
                      {ev.descripcion ? (
                        <p className="text-sm leading-relaxed text-muted">{ev.descripcion}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                      <span>{ev.ubicacion || nombreSede}</span>
                      {ev.cupoMaximo != null ? (
                        <span className="font-semibold text-ink tabular-nums">
                          {ev.inscritos != null
                            ? `${ev.inscritos} / ${ev.cupoMaximo} ${esEn ? 'spots' : 'cupos'}`
                            : `${esEn ? 'Capacity' : 'Cupo'}: ${ev.cupoMaximo}`}
                        </span>
                      ) : null}
                    </div>
                  </TarjetaWashi>
                ))}
              </div>
            )}
          </EstadoVista>
        </>
      )}
    </div>
  );
}

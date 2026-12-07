import { useState } from 'react';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import { listarEventosCliente } from '../../servicios/rutinasServicio.js';

function normalizarCategoriaEvento(ev) {
  const crudo = String(ev?.category || ev?.type || ev?.scope || 'evento')
    .trim()
    .toLowerCase();
  if (crudo.includes('reto') || crudo.includes('challenge')) return 'reto';
  if (crudo.includes('aviso') || crudo.includes('notice') || crudo.includes('alert')) {
    return 'aviso';
  }
  return 'evento';
}

function formatearFechaEvento(ev, idioma) {
  const fechaRaw = ev?.startsAt || ev?.eventDate || ev?.date || ev?.createdAt;
  if (!fechaRaw) return null;
  const parsed = new Date(fechaRaw);
  if (Number.isNaN(parsed.getTime())) {
    return String(fechaRaw);
  }
  return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function ClienteEventosPagina() {
  const { idioma, tf } = useEntrenamientoI18n();
  const [filtro, setFiltro] = useState('todos');

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await listarEventosCliente({}, { signal });
      return extraerListaRespuesta(resp);
    },
    { datosIniciales: [], claveDependencia: 'client-events' },
  );

  const eventos = Array.isArray(datos) ? datos : [];
  const filtrados =
    filtro === 'todos'
      ? eventos
      : eventos.filter((ev) => normalizarCategoriaEvento(ev) === filtro);

  const filtros = [
    { id: 'todos', es: 'Todos', en: 'All' },
    { id: 'evento', es: 'Eventos', en: 'Events' },
    { id: 'reto', es: 'Retos', en: 'Challenges' },
    { id: 'aviso', es: 'Avisos', en: 'Notices' },
  ];

  const etiquetasCategoria = {
    evento: { es: 'Evento', en: 'Event', tono: 'acento' },
    reto: { es: 'Reto', en: 'Challenge', tono: 'oliva' },
    aviso: { es: 'Aviso', en: 'Notice', tono: 'neutro' },
  };

  return (
    <div className="flex flex-col gap-3.5">
      <header className="pt-0.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
          {idioma === 'en' ? 'Your gym' : 'Tu gimnasio'}
        </p>
        <h1 className="sem-serif mt-0.5 text-2xl font-semibold text-ink">
          {tf('cliente.eventos.titulo')}
        </h1>
        <p className="mt-0.5 text-xs text-muted">
          {idioma === 'en'
            ? 'Workshops, floor activities, and notices from your center.'
            : 'Talleres, actividades en sala y avisos de tu centro.'}
        </p>
      </header>

      <div
        role="group"
        aria-label={idioma === 'en' ? 'Filter events' : 'Filtrar eventos'}
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {filtros.map((f) => {
          const activo = filtro === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={activo}
              onClick={() => setFiltro(f.id)}
              className={`min-h-[44px] shrink-0 cursor-pointer rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                activo
                  ? 'bg-ink text-paper'
                  : 'border border-line bg-surface text-ink hover:border-ink/40'
              }`}
            >
              {idioma === 'en' ? f.en : f.es}
            </button>
          );
        })}
      </div>

      <EstadoVista
        estado={estado}
        tituloVacio={tf('cliente.eventos.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        {filtrados.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-5 text-center text-xs text-muted">
            {tf('cliente.eventos.vacio')}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filtrados.map((ev, idx) => {
              const cat = normalizarCategoriaEvento(ev);
              const metaCat = etiquetasCategoria[cat];
              const fechaTexto = formatearFechaEvento(ev, idioma);
              const titulo =
                idioma === 'en'
                  ? ev.titleEn || ev.titleEs || ev.title
                  : ev.titleEs || ev.title;
              const descripcion =
                idioma === 'en'
                  ? ev.bodyEn || ev.bodyEs || ev.description || ev.body
                  : ev.bodyEs || ev.description || ev.body;

              return (
                <article
                  key={ev.id || `ev-${idx}`}
                  className="rounded-2xl border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <SelloHanko tono={metaCat.tono}>
                      {ev.scope || (idioma === 'en' ? metaCat.en : metaCat.es)}
                    </SelloHanko>
                    {fechaTexto ? (
                      <span className="text-xs font-medium text-muted">{fechaTexto}</span>
                    ) : null}
                  </div>

                  <h2 className="sem-serif mt-2 text-lg font-semibold leading-snug text-ink">
                    {titulo}
                  </h2>

                  {ev.location ? (
                    <p className="mt-0.5 text-[11px] font-semibold text-accent">{ev.location}</p>
                  ) : null}

                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{descripcion}</p>
                </article>
              );
            })}
          </div>
        )}
      </EstadoVista>
    </div>
  );
}

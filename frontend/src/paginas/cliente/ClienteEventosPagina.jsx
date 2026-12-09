import { useEffect, useState } from 'react';
import { useClienteUiOpcional } from '../../componentes/cliente/ClienteUiContexto.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  listarEventosCliente,
  reservarCupoEventoCliente,
} from '../../servicios/rutinasServicio.js';

const CLAVE_RESERVAS_LOCAL = 'sem_cliente_eventos_rsvp';

function leerReservasLocales() {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(CLAVE_RESERVAS_LOCAL);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function guardarReservasLocales(mapa) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CLAVE_RESERVAS_LOCAL, JSON.stringify(mapa));
  } catch {
    // Ignorar límites de almacenamiento
  }
}

function normalizarCategoriaEvento(ev) {
  const crudo = String(ev?.category || ev?.eventType || ev?.type || ev?.scope || 'evento')
    .trim()
    .toLowerCase();
  if (crudo.includes('reto') || crudo.includes('challenge')) return 'reto';
  if (
    crudo.includes('aviso') ||
    crudo.includes('notice') ||
    crudo.includes('alert') ||
    crudo.includes('schedule')
  ) {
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
  const locale = idioma === 'en' ? 'en-US' : 'es-MX';
  const fechaStr = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
  const horaInicio = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);

  if (ev?.endsAt) {
    const finParsed = new Date(ev.endsAt);
    if (!Number.isNaN(finParsed.getTime())) {
      const horaFin = new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(finParsed);
      return `${fechaStr} · ${horaInicio}–${horaFin}`;
    }
  }
  return `${fechaStr} · ${horaInicio}`;
}

export function ClienteEventosPagina() {
  const { idioma, tf } = useEntrenamientoI18n();
  const clienteUi = useClienteUiOpcional();
  const [filtro, setFiltro] = useState('todos');
  const [reservas, setReservas] = useState(() => leerReservasLocales());
  const [enviandoId, setEnviandoId] = useState(null);
  const [avisoReserva, setAvisoReserva] = useState(null);
  const [errorReserva, setErrorReserva] = useState(null);

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await listarEventosCliente({}, { signal });
      return extraerListaRespuesta(resp);
    },
    { datosIniciales: [], claveDependencia: 'client-events' },
  );

  const eventos = Array.isArray(datos) ? datos : [];

  useEffect(() => {
    if (eventos.length === 0) return;
    setReservas((prev) => {
      const next = { ...prev };
      let cambio = false;
      for (const ev of eventos) {
        if (!ev?.id) continue;
        if (typeof ev.reserved === 'boolean' || typeof ev.isReserved === 'boolean') {
          const val = Boolean(ev.reserved ?? ev.isReserved);
          if (next[ev.id] !== val) {
            next[ev.id] = val;
            cambio = true;
          }
        }
      }
      if (cambio) {
        guardarReservasLocales(next);
        return next;
      }
      return prev;
    });
  }, [eventos]);

  async function manejarReserva(ev, keyId) {
    if (!ev?.id || enviandoId) return;
    const estadoActual = Boolean(reservas[keyId] ?? ev.reserved ?? ev.isReserved);
    const siguienteEstado = !estadoActual;

    setEnviandoId(keyId);
    setErrorReserva(null);
    try {
      await reservarCupoEventoCliente(ev.id, siguienteEstado);
      setReservas((prev) => {
        const next = { ...prev, [keyId]: siguienteEstado };
        guardarReservasLocales(next);
        return next;
      });
      const msg = siguienteEstado
        ? idioma === 'en'
          ? 'Spot reserved ✓ We look forward to seeing you.'
          : 'Cupo reservado ✓ Te esperamos en tu centro.'
        : idioma === 'en'
          ? 'Reservation cancelled.'
          : 'Reserva cancelada.';
      setAvisoReserva(msg);
      clienteUi?.mostrarToast?.(msg);
    } catch (err) {
      const msgErr =
        err?.mensaje ||
        err?.message ||
        (idioma === 'en'
          ? 'Could not update your reservation. Please try again.'
          : 'No pudimos actualizar tu reserva. Intenta nuevamente.');
      setErrorReserva(msgErr);
      clienteUi?.mostrarToast?.(msgErr);
    } finally {
      setEnviandoId(null);
    }
  }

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

      {avisoReserva ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 px-3.5 py-2 text-xs font-semibold text-olive"
        >
          {avisoReserva}
        </p>
      ) : null}

      {errorReserva ? (
        <p
          role="alert"
          className="rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2 text-xs font-semibold text-accent"
        >
          {errorReserva}
        </p>
      ) : null}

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
              const ubicacion =
                ev.location ||
                ev.room ||
                ev.sala ||
                ev.venue ||
                ev.branchName ||
                ev.branch?.name ||
                null;
              const titulo =
                idioma === 'en'
                  ? ev.titleEn || ev.titleEs || ev.title
                  : ev.titleEs || ev.title;
              const descripcion =
                idioma === 'en'
                  ? ev.bodyEn || ev.bodyEs || ev.description || ev.body
                  : ev.bodyEs || ev.description || ev.body;
              const evKey = ev.id || `ev-${idx}`;
              const reservado = Boolean(reservas[evKey] ?? ev.reserved ?? ev.isReserved);
              const permiteReserva = cat !== 'aviso';

              return (
                <article
                  key={evKey}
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

                  {ubicacion ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                      <span>{ubicacion}</span>
                    </p>
                  ) : null}

                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{descripcion}</p>

                  {permiteReserva ? (
                    <button
                      type="button"
                      disabled={enviandoId === evKey}
                      aria-pressed={reservado}
                      onClick={() => manejarReserva(ev, evKey)}
                      className={`mt-3 min-h-[44px] w-full cursor-pointer rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:opacity-60 ${
                        reservado
                          ? 'border-olive bg-olive text-paper'
                          : 'border-ink bg-paper text-ink hover:bg-surface'
                      }`}
                    >
                      {reservado
                        ? idioma === 'en'
                          ? 'Spot reserved ✓'
                          : 'Cupo reservado ✓'
                        : idioma === 'en'
                          ? 'Reserve my spot'
                          : 'Reservar mi cupo'}
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </EstadoVista>
    </div>
  );
}

import { useEffect, useId, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  crearCitaEntrenador,
  listarCitasEntrenador,
  listarClientesEntrenador,
} from '../../servicios/rutinasServicio.js';

const MESES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MESES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const TIPOS_SESION = [
  'Evaluación inicial',
  'Seguimiento FITT-VP',
  'Ajuste de rutina',
  'InBody',
];

const DURACIONES_MIN = [30, 45, 60, 90];

const NUNCA_VACIO = () => false;
const LISTA_VACIA = [];

function claveFecha(year, month0, day) {
  return `${year}-${month0}-${day}`;
}

function formatearHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function obtenerIniciales(nombre) {
  return String(nombre || 'CL')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function EntrenadorAgendaPagina() {
  const { idioma } = useI18n();
  const esEn = idioma === 'en';
  const { tf } = useEntrenamientoI18n();
  const { esModoPiso = false } = useOutletContext?.() || {};
  const { mostrarToast } = useEntrenadorWebOpcional();

  const hoy = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(hoy.getFullYear());
  const [calMonth, setCalMonth] = useState(hoy.getMonth());
  const [selectedDay, setSelectedDay] = useState(hoy.getDate());

  const [citasLocales, setCitasLocales] = useState([]);
  const [modalCitaAbierto, setModalCitaAbierto] = useState(false);
  const [clientesLista, setClientesLista] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [clienteCitaId, setClienteCitaId] = useState('');
  const [tipoSesion, setTipoSesion] = useState('');
  const [horaCita, setHoraCita] = useState('16:30');
  const [duracionMin, setDuracionMin] = useState(60);
  const [descCita, setDescCita] = useState('');
  const [notasCita, setNotasCita] = useState('');
  const [guardandoCita, setGuardandoCita] = useState(false);

  const busqId = useId();
  const horaId = useId();
  const duracionId = useId();
  const descId = useId();
  const notasId = useId();

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await listarCitasEntrenador({}, { signal });
      return extraerListaRespuesta(resp);
    },
    { datosIniciales: LISTA_VACIA, esVacio: NUNCA_VACIO, claveDependencia: 'trainer-agenda' },
  );

  const citasBackend = Array.isArray(datos) ? datos : [];
  const todasCitas = useMemo(
    () => [...citasBackend, ...citasLocales],
    [citasBackend, citasLocales],
  );

  useEffect(() => {
    if (!modalCitaAbierto || clientesLista.length > 0) return;
    listarClientesEntrenador({})
      .then((resp) => {
        const lista = extraerListaRespuesta(resp);
        if (lista.length > 0) {
          setClientesLista(lista);
          setClienteCitaId(lista[0].id || lista[0].clientProfileId || '');
        }
      })
      .catch(() => {});
  }, [modalCitaAbierto, clientesLista.length]);

  const eventosPorDia = useMemo(() => {
    const mapa = {};
    todasCitas.forEach((cita, idx) => {
      const rawFecha = cita.startsAt || cita.start || cita.date || cita.scheduledAt;
      const d = rawFecha ? new Date(rawFecha) : hoy;
      const fechaValida = Number.isNaN(d.getTime()) ? hoy : d;
      const key = claveFecha(fechaValida.getFullYear(), fechaValida.getMonth(), fechaValida.getDate());
      const esOpaco = cita.status === 'busy_opaque' || cita.type === 'blind';
      const esCiclo = cita.type === 'cycle' || cita.status === 'cycle_end';
      const esLibre = cita.type === 'free' || cita.status === 'free';
      const tipo = esOpaco ? 'blind' : esCiclo ? 'cycle' : esLibre ? 'free' : 'cita';
      const titulo = esOpaco
        ? tf('entrenador.agenda.bloqueoOpaco')
        : cita.description || cita.title || cita.clientName || 'Evaluación';
      const hora = cita.time || (rawFecha ? formatearHora(rawFecha) : '09:00');
      if (!mapa[key]) mapa[key] = [];
      mapa[key].push({
        id: cita.id || `cita-${idx}`,
        time: hora,
        title: titulo,
        type: tipo,
        clientName: esOpaco ? '' : cita.clientName || '',
        sessionType: cita.sessionType || '',
        durationMin: cita.durationMin || null,
        notes: cita.notes || '',
      });
    });
    return mapa;
  }, [todasCitas, hoy, tf]);

  const alertasFinCiclo = useMemo(() => {
    return todasCitas.filter((c) => c.type === 'cycle' || c.status === 'cycle_end');
  }, [todasCitas]);

  const nombreMes = (idioma === 'en' ? MESES_EN : MESES_ES)[calMonth];
  const encabezadoFechaSel =
    idioma === 'en'
      ? `${nombreMes} ${selectedDay} · ${calYear}`
      : `${selectedDay} de ${nombreMes} · ${calYear}`;

  const primerDiaSemana = new Date(calYear, calMonth, 1).getDay();
  const offsetInicio = primerDiaSemana === 0 ? 6 : primerDiaSemana - 1;
  const diasEnMes = new Date(calYear, calMonth + 1, 0).getDate();

  const claveSel = claveFecha(calYear, calMonth, selectedDay);
  const eventosDiaSeleccionado = eventosPorDia[claveSel] || [];

  function cambiarMes(delta) {
    let nuevoMes = calMonth + delta;
    let nuevoAnio = calYear;
    if (nuevoMes < 0) {
      nuevoMes = 11;
      nuevoAnio -= 1;
    } else if (nuevoMes > 11) {
      nuevoMes = 0;
      nuevoAnio += 1;
    }
    setCalMonth(nuevoMes);
    setCalYear(nuevoAnio);
    setSelectedDay(1);
  }

  function abrirModalAgendar(alerta = null) {
    setDescCita('');
    setTipoSesion('');
    setNotasCita('');
    setDuracionMin(60);
    setBusquedaCliente('');
    if (alerta) {
      const idObjetivo = alerta.clientId || alerta.clientProfileId;
      const nombreObjetivo = String(alerta.clientName || '').trim().toLowerCase();
      const coincidencia = clientesLista.find(
        (c) =>
          (idObjetivo && (c.id === idObjetivo || c.clientProfileId === idObjetivo)) ||
          (nombreObjetivo && String(c.fullName || c.name || '').trim().toLowerCase() === nombreObjetivo),
      );
      if (coincidencia) {
        setClienteCitaId(coincidencia.id || coincidencia.clientProfileId || '');
      }
    }
    setModalCitaAbierto(true);
  }

  function seleccionarChipSesion(chip) {
    setTipoSesion(chip);
    if (!descCita.trim() || TIPOS_SESION.includes(descCita.trim())) {
      setDescCita(chip);
    }
  }

  async function manejarGuardarCita(evento) {
    evento.preventDefault();
    const motivo = descCita.trim() || tipoSesion.trim();
    if (!motivo) return;
    setGuardandoCita(true);

    const clienteSel = clientesLista.find(
      (c) => (c.id || c.clientProfileId) === clienteCitaId,
    );
    const nombreCliente = clienteSel?.fullName || clienteSel?.name || 'Cliente SEM';
    const [hh, mm] = (horaCita || '16:30').split(':');
    const inicio = new Date(calYear, calMonth, selectedDay, Number(hh), Number(mm), 0);
    const fin = new Date(inicio.getTime() + Number(duracionMin || 60) * 60 * 1000);

    const payload = {
      clientProfileId: clienteCitaId || undefined,
      appointmentType: tipoSesion === 'Evaluación inicial' ? 'initial_evaluation' : tipoSesion === 'Reevaluación de ciclo' ? 'cycle_reevaluation' : tipoSesion === 'Prueba de fuerza' ? 'pr_test' : 'virtual_checkin',
      notes: notasCita.trim() || undefined,
      startsAt: inicio.toISOString(),
      endsAt: fin.toISOString(),
    };

    try {
      const resp = await crearCitaEntrenador(payload);
      const creada = resp?.dato;
      if (!creada?.id) throw new Error('No se recibió confirmación de la cita.');
      setCitasLocales((prev) => [
        ...prev,
        {
          ...creada,
          clientName: nombreCliente,
          description: motivo,
          sessionType: tipoSesion || motivo,
          durationMin: Number(duracionMin) || 60,
          notes: notasCita.trim(),
          title: motivo,
          time: horaCita,
        },
      ]);
      setModalCitaAbierto(false);
      mostrarToast(`✓ Cita confirmada el ${encabezadoFechaSel}.`);
    } catch (error) {
      mostrarToast(error?.mensaje || error?.message || 'No se pudo guardar la cita.');
    } finally {
      setGuardandoCita(false);
    }
  }

  const clientesOrdenadosYFiltrados = useMemo(() => {
    const q = busquedaCliente.trim().toLowerCase();
    return [...clientesLista]
      .sort((a, b) =>
        String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || ''), 'es'),
      )
      .filter((c) => {
        const n = String(c.fullName || c.name || '').toLowerCase();
        return !q || n.includes(q);
      });
  }, [clientesLista, busquedaCliente]);

  const diasSemana = esEn ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

  function renderContenidoCalendario({ movil = false } = {}) {
    return (
      <>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => cambiarMes(-1)}
            aria-label={esEn ? 'Previous month' : 'Mes anterior'}
            className={
              movil
                ? 'w-8 h-8 rounded-lg border border-[#DEDDD3] bg-[#F5F3ED] hover:border-[#252520] flex items-center justify-center text-sm font-bold text-[#252520] cursor-pointer'
                : 'w-9 h-9 rounded border border-line bg-paper hover:border-ink flex items-center justify-center text-sm font-bold cursor-pointer'
            }
          >
            ‹
          </button>
          <div
            className={
              movil ? 'font-serif text-lg text-[#252520]' : 'font-editorial text-xl text-ink'
            }
          >
            {nombreMes} {calYear}
          </div>
          <button
            type="button"
            onClick={() => cambiarMes(1)}
            aria-label={esEn ? 'Next month' : 'Mes siguiente'}
            className={
              movil
                ? 'w-8 h-8 rounded-lg border border-[#DEDDD3] bg-[#F5F3ED] hover:border-[#252520] flex items-center justify-center text-sm font-bold text-[#252520] cursor-pointer'
                : 'w-9 h-9 rounded border border-line bg-paper hover:border-ink flex items-center justify-center text-sm font-bold cursor-pointer'
            }
          >
            ›
          </button>
        </div>

        <div
          className={`grid grid-cols-7 text-center font-bold uppercase tracking-wider ${
            movil ? 'text-[10px] text-[#6B6B62]' : 'text-[11px] text-muted'
          }`}
        >
          {diasSemana.map((d, idx) => (
            <div key={`${d}-${idx}`}>{d}</div>
          ))}
        </div>

        <div className={`grid grid-cols-7 text-center text-xs ${movil ? 'gap-1' : 'gap-1.5'}`}>
          {Array.from({ length: offsetInicio }).map((_, idx) => (
            <div key={`empty-${idx}`} />
          ))}
          {Array.from({ length: diasEnMes }).map((_, idx) => {
            const dia = idx + 1;
            const evs = eventosPorDia[claveFecha(calYear, calMonth, dia)] || [];
            const esSel = dia === selectedDay;
            return (
              <button
                key={dia}
                type="button"
                onClick={() => setSelectedDay(dia)}
                aria-pressed={esSel}
                aria-label={
                  esEn ? `${dia} ${nombreMes} ${calYear}` : `${dia} de ${nombreMes} ${calYear}`
                }
                className={
                  movil
                    ? `flex flex-col items-center justify-center rounded-xl py-1.5 min-h-[38px] transition-colors cursor-pointer ${
                        esSel
                          ? 'bg-[#252520] text-[#FAF9F5] font-bold'
                          : 'text-[#252520] hover:bg-[#F5F3ED]'
                      }`
                    : `flex flex-col items-center justify-center rounded-lg py-2 transition-colors cursor-pointer ${
                        esSel ? 'bg-ink text-surface font-bold' : 'text-ink hover:bg-paper'
                      }`
                }
              >
                <span>{dia}</span>
                <span className={`flex gap-0.5 h-1.5 ${movil ? 'mt-0.5' : 'mt-1'}`}>
                  {evs.slice(0, 3).map((ev, eIdx) => {
                    const color =
                      ev.type === 'cita'
                        ? movil
                          ? 'bg-[#45624A]'
                          : 'bg-olive'
                        : ev.type === 'cycle'
                          ? movil
                            ? 'bg-[#A52D23]'
                            : 'bg-accent'
                          : 'bg-[#A8A69B]';
                    return (
                      <span
                        key={eIdx}
                        className={`w-1.5 h-1.5 rounded-full ${
                          esSel ? (movil ? 'bg-[#FAF9F5]' : 'bg-surface') : color
                        }`}
                      />
                    );
                  })}
                </span>
              </button>
            );
          })}
        </div>

        <div
          className={
            movil
              ? 'flex items-center justify-center gap-4 pt-2 border-t border-[#DEDDD3] text-[11px] text-[#6B6B62] flex-wrap'
              : 'flex items-center justify-center gap-6 pt-2 border-t border-line text-[11px] text-muted flex-wrap'
          }
        >
          <span className="flex items-center gap-1.5">
            <span
              className={`rounded-full ${movil ? 'w-2 h-2 bg-[#45624A]' : 'w-2.5 h-2.5 bg-olive'}`}
              aria-hidden="true"
            />{' '}
            {esEn ? 'Session' : 'Cita'}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={`rounded-full ${movil ? 'w-2 h-2 bg-[#A52D23]' : 'w-2.5 h-2.5 bg-accent'}`}
              aria-hidden="true"
            />{' '}
            {esEn ? 'End of cycle' : 'Fin de ciclo'}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={`rounded-full bg-[#A8A69B] ${movil ? 'w-2 h-2' : 'w-2.5 h-2.5'}`}
              aria-hidden="true"
            />{' '}
            {esEn ? 'Blind block' : 'Bloqueo ciego'}
          </span>
        </div>
      </>
    );
  }

  return (
    <div className={esModoPiso ? 'view-fade space-y-5' : 'view-fade space-y-8'}>
      {esModoPiso ? (
        <>
          {/* Cabecera compacta 1 fila (Modo Piso móvil) */}
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-serif text-[26px] leading-tight text-[#252520]">
              {esEn ? 'Schedule' : 'Agenda'}
            </h1>
            <button
              type="button"
              onClick={() => abrirModalAgendar()}
              className="min-h-[38px] shrink-0 cursor-pointer rounded-xl bg-[#A52D23] px-4 py-2 text-xs font-semibold text-[#FAF9F5] transition-transform active:scale-[0.97]"
            >
              {esEn ? '+ Book session' : '+ Agendar cita'}
            </button>
          </div>

          <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
            <div className="space-y-5">
              {/* 1. Calendario mensual interactivo */}
              <section
                aria-label={esEn ? 'Monthly calendar' : 'Calendario mensual'}
                className="rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] p-4 space-y-3"
              >
                {renderContenidoCalendario({ movil: true })}
              </section>

              {/* 2. Eventos del día seleccionado */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B6B62]">
                  {encabezadoFechaSel}
                </p>
                <div className="rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] divide-y divide-[#DEDDD3] overflow-hidden text-xs">
                  {eventosDiaSeleccionado.length > 0 ? (
                    eventosDiaSeleccionado.map((ev) => {
                      const horaTexto =
                        ev.time === '__ALL_DAY__'
                          ? esEn
                            ? 'All day'
                            : 'Todo el día'
                          : ev.time;
                      const tituloEvento = ev.clientName
                        ? `${ev.title}${ev.title !== ev.clientName ? ` (${ev.clientName})` : ''}`
                        : ev.title;

                      if (ev.type === 'blind') {
                        return (
                          <div
                            key={ev.id}
                            className="p-3.5 flex items-center justify-between gap-2 bg-[#F5F3ED]/70 text-[#6B6B62]"
                          >
                            <div className="min-w-0 truncate">
                              <strong className="font-mono text-[#252520]">{horaTexto}</strong> ·{' '}
                              <em>{ev.title}</em>
                            </div>
                            <span className="text-[10px] font-semibold shrink-0">
                              {esEn ? '🔒 Blind block' : '🔒 Bloqueo ciego'}
                            </span>
                          </div>
                        );
                      }

                      if (ev.type === 'cycle') {
                        return (
                          <div key={ev.id} className="p-3.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 truncate text-[#252520]">
                              <strong className="font-mono text-[#A52D23]">{horaTexto}</strong> ·{' '}
                              <span>{tituloEvento}</span>
                            </div>
                            <span className="inline-flex items-center rounded border-[1.5px] border-[#A52D23] bg-[#A52D23]/6 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#A52D23] shrink-0">
                              {esEn ? 'Cycle' : 'Ciclo'}
                            </span>
                          </div>
                        );
                      }

                      if (ev.type === 'free') {
                        return (
                          <div key={ev.id} className="p-3.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 truncate text-[#252520]">
                              <strong className="font-mono">{horaTexto}</strong> ·{' '}
                              <span>{ev.title}</span>
                            </div>
                            <span className="text-[11px] font-medium text-[#6B6B62] shrink-0">
                              {esEn ? 'Open' : 'Libre'}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div key={ev.id} className="p-3.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 truncate text-[#252520]">
                            <strong className="font-mono">{horaTexto}</strong> ·{' '}
                            <span>{tituloEvento}</span>
                          </div>
                          <span className="inline-flex items-center rounded border-[1.5px] border-[#45624A] bg-[#45624A]/8 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#45624A] shrink-0">
                            {esEn ? 'Session' : 'CITA'}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <p className="p-4 text-center text-xs text-[#6B6B62]">
                      {todasCitas.length === 0
                        ? tf('entrenador.agenda.vacio')
                        : esEn
                          ? 'No sessions scheduled this day.'
                          : 'Sin citas programadas este día.'}
                    </p>
                  )}
                </div>
              </div>

              {/* 3. Alertas de Fin de Ciclo (4–6 semanas) */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#A52D23]">
                  {esEn ? 'End of cycle (4–6 weeks)' : 'Fin de ciclo (4–6 semanas)'}
                </p>
                <div className="space-y-2">
                  {alertasFinCiclo.length === 0 ? (
                    <div className="rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] border-l-4 border-l-[#A52D23] p-3.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <strong className="text-[#252520] block">
                          {esEn ? 'Cycle tracking' : 'Seguimiento de ciclos'}
                        </strong>
                        <p className="text-[#6B6B62] mt-0.5">
                          {esEn
                            ? 'Renewal and mesocycle-end alerts will appear here.'
                            : 'Las alertas de renovación y fin de mesociclo aparecerán aquí.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => abrirModalAgendar()}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#252520] text-[#252520] font-semibold shrink-0 cursor-pointer hover:bg-[#F5F3ED] transition-colors"
                      >
                        {esEn ? 'Book' : 'Agendar'}
                      </button>
                    </div>
                  ) : (
                    alertasFinCiclo.map((al, i) => {
                      const nombreAlerta = al.clientName || al.title || (esEn ? 'Client' : 'Cliente');
                      return (
                        <div
                          key={al.id || `al-piso-${i}`}
                          className="rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] border-l-4 border-l-[#A52D23] p-3.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <strong className="text-[#252520] block truncate">{nombreAlerta}</strong>
                            <p className="text-[#6B6B62] truncate mt-0.5">
                              {al.description ||
                                al.detail ||
                                (esEn
                                  ? 'Ends soon · Continuity Mode ready'
                                  : 'Fin de ciclo próximo · Modo Continuidad listo')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => abrirModalAgendar(al)}
                            aria-label={
                              esEn ? `Book session for ${nombreAlerta}` : `Agendar cita para ${nombreAlerta}`
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#252520] text-[#252520] font-semibold shrink-0 cursor-pointer hover:bg-[#F5F3ED] transition-colors"
                          >
                            {esEn ? 'Book' : 'Agendar'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 4. Nivel 3 · Corte Semanal Anónimo (Acordeón <details> colapsado) */}
              <details className="group rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] p-4 text-xs">
                <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-[#252520] select-none min-h-[28px] [&::-webkit-details-marker]:hidden">
                  <svg
                    className="h-3.5 w-3.5 shrink-0 text-[#6B6B62] transition-transform group-open:rotate-90 motion-reduce:transition-none"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden="true"
                  >
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>
                    {esEn
                      ? 'Level 3 · Weekly Anonymous Digest (View summary)'
                      : 'Nivel 3 · Corte Semanal Anónimo (Ver resumen)'}
                  </span>
                </summary>
                <div className="pt-3 mt-2.5 border-t border-[#DEDDD3] space-y-1.5 text-[#6B6B62]">
                  <div className="flex justify-between gap-2 text-[#252520]">
                    <span>
                      {esEn ? 'Positively rated coaching' : 'Atención valorada positivamente'}
                    </span>
                    <strong className="text-[#45624A] shrink-0">94 %</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>{esEn ? '• Peak-hour wait time' : '• Espera en hora pico'}</span>
                    <span className="shrink-0">{esEn ? '2 mentions' : '2 menciones'}</span>
                  </div>
                  <p className="text-[11px] pt-1">
                    {esEn
                      ? '100% anonymous · Delivered weekly off-peak.'
                      : '100 % anónimo · Entrega semanal fuera de hora pico.'}
                  </p>
                </div>
              </details>
            </div>
          </EstadoVista>
        </>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="meta-label">Ciclos de 4–6 semanas · Bloqueo Cruzado Ciego activo</p>
              <h1 className="h1-editorial text-ink mt-1">Agenda y Calendario</h1>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => abrirModalAgendar()}
                className="sword-terracotta px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                + Agendar cita
              </button>
            </div>
          </div>

          <svg
            className="w-full h-2 text-ink"
            viewBox="0 0 1000 8"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 4 Q 180 1, 420 5 T 820 3 L 1000 4"
              stroke="currentColor"
              strokeWidth="1.3"
              fill="none"
              strokeOpacity="0.28"
            />
          </svg>

          <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Izquierda: Alertas de fin de ciclo */}
              <aside className="lg:col-span-4 space-y-4">
                <h2 className="h2-editorial text-ink">Alertas de fin de ciclo</h2>
                {alertasFinCiclo.length === 0 ? (
                  <TarjetaWashi className="border-l-4 border-l-accent space-y-1.5">
                    <strong className="text-sm text-ink block">Seguimiento de ciclos</strong>
                    <p className="text-xs text-muted">
                      Las alertas de renovación y fin de mesociclo aparecerán aquí automáticamente.
                    </p>
                  </TarjetaWashi>
                ) : (
                  <div className="space-y-3">
                    {alertasFinCiclo.map((al, i) => (
                      <TarjetaWashi
                        key={al.id || `al-${i}`}
                        className="border-l-4 border-l-accent space-y-1.5"
                      >
                        <strong className="text-sm text-ink block">
                          {al.clientName || al.title}
                        </strong>
                        <p className="text-xs text-muted">
                          {al.description || al.detail || 'Fin de ciclo próximo'}
                        </p>
                      </TarjetaWashi>
                    ))}
                  </div>
                )}
              </aside>

              {/* Derecha: Calendario mensual interactivo + Tarjetas de citas del día */}
              <div className="lg:col-span-8 space-y-4">
                <TarjetaWashi className="space-y-4">
                  {renderContenidoCalendario({ movil: false })}
                </TarjetaWashi>

                {/* Citas del día seleccionado */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="meta-label text-ink">{encabezadoFechaSel}</span>
                    <button
                      type="button"
                      onClick={() => abrirModalAgendar()}
                      className="text-xs font-semibold text-accent hover:underline cursor-pointer"
                    >
                      + Agregar en este día
                    </button>
                  </div>

                  {eventosDiaSeleccionado.length > 0 ? (
                    <div className="space-y-2.5">
                      {eventosDiaSeleccionado.map((ev) => {
                        const tonoEstado =
                          ev.type === 'cita' ? 'oliva' : ev.type === 'cycle' ? 'acento' : 'neutro';
                        const etiquetaEstado =
                          ev.type === 'cita'
                            ? 'Confirmada'
                            : ev.type === 'cycle'
                              ? 'Fin de ciclo'
                              : ev.type === 'free'
                                ? 'Libre'
                                : 'No disponible';
                        return (
                          <TarjetaWashi
                            key={ev.id}
                            as="article"
                            variante="compacta"
                            className="flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="sem-tabular shrink-0 rounded-xl border border-line bg-paper px-3 py-1.5 font-mono text-xs font-semibold text-ink">
                                {ev.time}
                                {ev.durationMin ? ` · ${ev.durationMin}m` : ''}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-ink truncate">
                                  {ev.clientName || ev.title}
                                </div>
                                <div className="text-xs text-muted truncate">
                                  {ev.clientName ? ev.title : ev.sessionType || 'Bloque de agenda'}
                                  {ev.notes ? ` · ${ev.notes}` : ''}
                                </div>
                              </div>
                            </div>

                            <SelloHanko tono={tonoEstado}>{etiquetaEstado}</SelloHanko>
                          </TarjetaWashi>
                        );
                      })}
                    </div>
                  ) : (
                    <TarjetaWashi variante="compacta">
                      <p className="py-2 text-center text-xs text-muted">
                        {todasCitas.length === 0
                          ? tf('entrenador.agenda.vacio')
                          : 'Sin citas ni bloqueos este día.'}
                      </p>
                    </TarjetaWashi>
                  )}
                </div>
              </div>
            </div>
          </EstadoVista>
        </>
      )}

      {/* Modal Agendar cita */}
      <ModalAccesible
        abierto={modalCitaAbierto}
        onCerrar={() => setModalCitaAbierto(false)}
        titulo="Agendar cita"
      >
        <form
          onSubmit={manejarGuardarCita}
          className={`space-y-4 text-xs ${esModoPiso ? 'max-h-[75dvh] overflow-y-auto pr-0.5' : ''}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold text-ink">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              <span>{encabezadoFechaSel}</span>
            </span>
          </div>

          <div className="space-y-2 rounded-2xl border border-line bg-paper/60 p-3.5">
            <label htmlFor={busqId} className="meta-label block text-[11px] font-semibold text-ink">
              Cliente
            </label>
            <input
              id={busqId}
              type="search"
              value={busquedaCliente}
              onChange={(e) => setBusquedaCliente(e.target.value)}
              placeholder="Buscar cliente por nombre..."
              className="min-h-[40px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
            />
            {clientesOrdenadosYFiltrados.length > 0 ? (
              <div className="max-h-36 space-y-1.5 overflow-y-auto pt-1">
                {clientesOrdenadosYFiltrados.map((cli) => {
                  const idCli = cli.id || cli.clientProfileId;
                  const nombre = cli.fullName || cli.name || 'Cliente';
                  const sel = idCli === clienteCitaId;
                  return (
                    <button
                      key={idCli}
                      type="button"
                      aria-pressed={sel}
                      onClick={() => setClienteCitaId(idCli)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        sel
                          ? 'border-ink bg-ink text-surface'
                          : 'border-line bg-surface text-ink hover:border-ink/40'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                            sel ? 'bg-surface text-ink' : 'bg-paper text-ink'
                          }`}
                        >
                          {obtenerIniciales(nombre)}
                        </span>
                        <span className="truncate font-semibold">{nombre}</span>
                      </span>
                      <span aria-hidden="true">{sel ? '✓' : ''}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <span className="meta-label block text-[11px] font-semibold text-ink">
              Tipo de sesión
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo de sesión">
              {TIPOS_SESION.map((chip) => {
                const activo = tipoSesion === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => seleccionarChipSesion(chip)}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      activo
                        ? 'border-ink bg-ink text-surface'
                        : 'border-line bg-paper text-ink hover:border-ink/50'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={horaId} className="meta-label block text-[11px] font-semibold text-ink">
                Hora
              </label>
              <input
                id={horaId}
                type="time"
                required
                value={horaCita}
                onChange={(e) => setHoraCita(e.target.value)}
                className="sem-tabular mt-1 min-h-[42px] w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor={duracionId}
                className="meta-label block text-[11px] font-semibold text-ink"
              >
                Duración
              </label>
              <select
                id={duracionId}
                value={duracionMin}
                onChange={(e) => setDuracionMin(Number(e.target.value))}
                className="sem-tabular mt-1 min-h-[42px] w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none cursor-pointer"
              >
                {DURACIONES_MIN.map((min) => (
                  <option key={min} value={min}>
                    {min} min
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={descId} className="meta-label block text-[11px] font-semibold text-ink">
              Descripción de la cita
            </label>
            <input
              id={descId}
              type="text"
              required
              value={descCita}
              onChange={(e) => setDescCita(e.target.value)}
              placeholder="Ej: InBody, retest 5RM o ajuste de rutina"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={notasId} className="meta-label block text-[11px] font-semibold text-ink">
              Notas opcionales
            </label>
            <textarea
              id={notasId}
              rows={2}
              value={notasCita}
              onChange={(e) => setNotasCita(e.target.value)}
              placeholder="Objetivo de la sesión, recordatorios o equipo requerido..."
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setModalCitaAbierto(false)}
              className="min-h-[40px] rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted hover:border-ink hover:text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoCita}
              className="sword-terracotta min-h-[40px] rounded-xl px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Confirmar cita
            </button>
          </div>
        </form>
      </ModalAccesible>
    </div>
  );
}

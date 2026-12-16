import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { GrabadorDictadoVoz } from '../../componentes/entrenador/GrabadorDictadoVoz.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useSocket } from '../../contextos/SocketContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  completarLlamadoFifo,
  crearNotaPrivadaCliente,
  liberarLlamadoFifo,
  listarCitasEntrenador,
  listarColaFifoEntrenador,
  obtenerPisoEnVivoEntrenador,
  registrarSelloLlamadoFifo,
  tomarLlamadoFifo,
} from '../../servicios/rutinasServicio.js';

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CHIPS_OBSERVACION_PISO = [
  'Buen control excéntrico',
  'Ajustar profundidad',
  'Reducir carga 5%',
  'Molestia articular',
];

function obtenerIniciales(nombre) {
  return (
    String(nombre || 'CL')
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CL'
  );
}

const MESES_CORTOS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_CORTOS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DIAS_CORTOS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_CORTOS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LETRAS_SEMANA_ES = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const LETRAS_SEMANA_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function claveFechaLocal(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const RETARDO_AGRUPAR_RECARGA_MS = 150;

function inicioSemanaIso(hoy = new Date()) {
  const lunes = new Date(hoy);
  lunes.setHours(0, 0, 0, 0);
  lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7) - 14);
  return lunes.toISOString();
}

function construirSemanaPorOffset(hoy, offsetSemanas = 0) {
  const offsetLunes = (hoy.getDay() + 6) % 7;
  const lunes = new Date(hoy);
  lunes.setHours(0, 0, 0, 0);
  lunes.setDate(hoy.getDate() - offsetLunes + offsetSemanas * 7);
  const claveHoy = claveFechaLocal(hoy);

  return Array.from({ length: 7 }, (_, i) => {
    const fecha = new Date(lunes);
    fecha.setDate(lunes.getDate() + i);
    const clave = claveFechaLocal(fecha);
    return {
      idx: i,
      letraEs: LETRAS_SEMANA_ES[i],
      letraEn: LETRAS_SEMANA_EN[i],
      numero: fecha.getDate(),
      mesIdx: fecha.getMonth(),
      anio: fecha.getFullYear(),
      clave,
      esHoy: clave === claveHoy,
    };
  });
}

function extraerClaveFechaCita(cita) {
  const raw = cita?.scheduledAt || cita?.scheduled_at || cita?.startAt || cita?.date || cita?.fecha;
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) return String(raw);
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return claveFechaLocal(d);
}

function formatearHoraCita(cita) {
  if (cita?.time) return String(cita.time).slice(0, 5);
  const raw = cita?.scheduledAt || cita?.scheduled_at || cita?.startAt;
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 5);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatearHoraQr(cli, esEn) {
  if (cli?.qr) {
    return cli.qr === '__NOW__' ? (esEn ? 'Now' : 'Ahora') : String(cli.qr);
  }
  const raw = cli?.checkedInAt || cli?.checked_in_at;
  if (raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
  }
  return esEn ? 'Now' : 'Ahora';
}

function obtenerSaludoEditorial(fecha, usuario, esEn) {
  const h = fecha.getHours();
  const prefijo =
    h < 12
      ? esEn
        ? 'Good morning'
        : 'Buenos días'
      : h < 19
        ? esEn
          ? 'Good afternoon'
          : 'Buenas tardes'
        : esEn
          ? 'Good evening'
          : 'Buenas noches';
  const nombre =
    String(usuario?.fullName || usuario?.name || '')
      .trim()
      .split(/\s+/)[0] || 'Coach';
  return `${prefijo}, ${nombre}`;
}

function formatearFechaEditorial(fecha, esEn) {
  try {
    const texto = fecha.toLocaleDateString(esEn ? 'en-US' : 'es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  } catch {
    return claveFechaLocal(fecha);
  }
}

export function EntrenadorHoyPagina() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  const { esModoPiso = false } = useOutletContext?.() || {};
  const { idioma } = useI18n();
  const esEn = idioma === 'en';
  const sesion = useSesionOpcional();
  const { tf } = useEntrenamientoI18n();
  const {
    enProveedor,
    workspaceTipo,
    abrirModalCorteSemanal,
    mostrarToast,
    mostrarMicroSello,
    actualizarConteos,
  } = useEntrenadorWebOpcional();

  const [selloPendienteLocal, setSelloPendienteLocal] = useState(null);
  const [clienteActivoPisoId, setClienteActivoPisoId] = useState(null);
  const [chipsSeleccionados, setChipsSeleccionados] = useState({});
  const [aviso, setAviso] = useState(null);
  const [llamadoDetalle, setLlamadoDetalle] = useState(null);

  const { estado, datos, error, recargar } = useConsultaApi(async (signal) => {
    const [colaResp, pisoResp, citasResp] = await Promise.all([
      listarColaFifoEntrenador({}, { signal }),
      obtenerPisoEnVivoEntrenador({}, { signal }).catch(() => ({
        dato: { activeInFloor: [], items: [] },
      })),
      // Hoy solo pinta la semana actual (lunes–domingo) y las citas de hoy: no se descarga
      // todo el histórico de citas.
      listarCitasEntrenador({ from: inicioSemanaIso() }, { signal }).catch(() => ({
        dato: { items: [] },
      })),
    ]);
    return {
      cola: extraerListaRespuesta(colaResp),
      presentes: extraerListaRespuesta(pisoResp, ['activeInFloor', 'items']),
      citas: extraerListaRespuesta(citasResp),
    };
  });

  // Una sola acción del backend publica varios eventos seguidos (queue:updated + floor:updated
  // + evento de ventana). Se agrupan en UNA recarga para no abortar y relanzar la petición
  // en vuelo por cada evento.
  const temporizadorRecargaRef = useRef(null);
  const recargarAgrupado = useCallback(() => {
    if (temporizadorRecargaRef.current !== null) return;
    temporizadorRecargaRef.current = window.setTimeout(() => {
      temporizadorRecargaRef.current = null;
      recargar();
    }, RETARDO_AGRUPAR_RECARGA_MS);
  }, [recargar]);

  useEffect(
    () => () => {
      if (temporizadorRecargaRef.current !== null) {
        window.clearTimeout(temporizadorRecargaRef.current);
        temporizadorRecargaRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('sem:piso-actualizado', recargarAgrupado);
    return () => window.removeEventListener('sem:piso-actualizado', recargarAgrupado);
  }, [recargarAgrupado]);

  const { suscribirEvento } = useSocket();

  // Los controladores REST publican queue:updated / floor:updated. Al recibirlos
  // se refresca la cola FIFO y la presencia en sala sin recargar la página.
  useEffect(() => {
    const cancelarCola = suscribirEvento('queue:updated', recargarAgrupado);
    const cancelarPiso = suscribirEvento('floor:updated', recargarAgrupado);
    return () => {
      cancelarCola();
      cancelarPiso();
    };
  }, [recargarAgrupado, suscribirEvento]);

  const [cola, setCola] = useState([]);
  const presentes = Array.isArray(datos?.presentes) ? datos.presentes : [];
  const citas = useMemo(() => (Array.isArray(datos?.citas) ? datos.citas : []), [datos?.citas]);

  const hoy = useMemo(() => new Date(), []);
  const claveHoy = useMemo(() => claveFechaLocal(hoy), [hoy]);
  const [offsetSemana, setOffsetSemana] = useState(0);
  const [diaSeleccionadoClave, setDiaSeleccionadoClave] = useState(() => claveFechaLocal(new Date()));
  const semanaActual = useMemo(() => construirSemanaPorOffset(hoy, 0), [hoy]);
  const semanaMiniCalendario = useMemo(
    () => construirSemanaPorOffset(hoy, offsetSemana),
    [hoy, offsetSemana],
  );
  const fechasConCitas = useMemo(() => {
    const set = new Set();
    for (const c of citas) {
      const k = extraerClaveFechaCita(c);
      if (k) set.add(k);
    }
    return set;
  }, [citas]);
  const citasHoy = useMemo(
    () => citas.filter((c) => extraerClaveFechaCita(c) === claveHoy),
    [citas, claveHoy],
  );
  const citasPorDiaSemana = useMemo(() => {
    const conteo = new Map();
    for (const c of citas) {
      const k = extraerClaveFechaCita(c);
      if (k) conteo.set(k, (conteo.get(k) || 0) + 1);
    }
    return semanaMiniCalendario.map((d) => ({
      ...d,
      cantidad: conteo.get(d.clave) || 0,
    }));
  }, [citas, semanaMiniCalendario]);
  const totalCitasSemanaVista = useMemo(
    () => citasPorDiaSemana.reduce((acc, d) => acc + d.cantidad, 0),
    [citasPorDiaSemana],
  );
  const maxCitasSemana = useMemo(
    () => Math.max(1, ...citasPorDiaSemana.map((d) => d.cantidad)),
    [citasPorDiaSemana],
  );
  const citasDiaSeleccionado = useMemo(
    () => citas.filter((c) => extraerClaveFechaCita(c) === diaSeleccionadoClave),
    [citas, diaSeleccionadoClave],
  );

  useEffect(() => {
    if (!Array.isArray(datos?.cola)) return;
    setCola((prev) => {
      const simuladosLocales = prev.filter((item) => {
        const idItem = String(item?.callId || item?.id || '');
        return idItem && !ES_UUID.test(idItem);
      });
      const idsServidor = new Set(
        datos.cola.map((item) => String(item?.callId || item?.id || '')),
      );
      const simuladosConservados = simuladosLocales.filter(
        (item) => !idsServidor.has(String(item?.callId || item?.id || '')),
      );
      return [...datos.cola, ...simuladosConservados];
    });
  }, [datos?.cola]);

  useEffect(() => {
    actualizarConteos({ queue: cola.length });
  }, [cola.length, actualizarConteos]);

  useEffect(() => {
    if (!selloPendienteLocal) return undefined;
    const tId = window.setTimeout(() => setSelloPendienteLocal(null), 6000);
    return () => window.clearTimeout(tId);
  }, [selloPendienteLocal]);

  function obtenerIdLlamado(llamado) {
    return llamado?.callId || llamado?.id;
  }

  async function manejarVoyYo(callId) {
    if (ES_UUID.test(String(callId || ''))) {
      await tomarLlamadoFifo(callId).catch(() => {});
    }
    setCola((prev) =>
      prev.map((c) => (obtenerIdLlamado(c) === callId ? { ...c, status: 'claimed' } : c)),
    );
    mostrarToast('Llamado tomado.');
  }

  async function manejarLiberar(callId) {
    if (ES_UUID.test(String(callId || ''))) {
      await liberarLlamadoFifo(callId).catch(() => {});
    }
    setCola((prev) =>
      prev.map((c) => (obtenerIdLlamado(c) === callId ? { ...c, status: 'queued' } : c)),
    );
    mostrarToast('Llamado devuelto a la cola.');
  }

  async function manejarHecho(llamado) {
    const callId = obtenerIdLlamado(llamado);
    const nombreCliente = llamado?.clientName || 'Cliente en sala';
    if (ES_UUID.test(String(callId || ''))) {
      await completarLlamadoFifo(callId).catch(() => {});
    }
    setCola((prev) => prev.filter((c) => obtenerIdLlamado(c) !== callId));
    if (enProveedor) {
      mostrarMicroSello({
        clientName: nombreCliente,
        callId,
        onSeal: (_stamp, etiqueta) => setAviso(`Sello registrado: ${etiqueta}`),
      });
    } else {
      setSelloPendienteLocal({ callId, clientName: nombreCliente });
    }
  }

  async function enviarMicroSelloLocal(stamp, etiqueta) {
    if (!selloPendienteLocal) return;
    if (ES_UUID.test(String(selloPendienteLocal.callId || ''))) {
      await registrarSelloLlamadoFifo(selloPendienteLocal.callId, stamp).catch(() => {});
    }
    setAviso(`Sello registrado: ${etiqueta}`);
    setSelloPendienteLocal(null);
  }

  function simularLlamado() {
    const idSim = `sim-${Date.now()}`;
    setCola((prev) => [
      ...prev,
      {
        callId: idSim,
        position: prev.length + 1,
        status: 'queued',
        clientName: 'Daniela Mora',
        exerciseName: 'Prensa Horizontal',
        machineLabel: 'Consulta en vivo',
        precautionSnapshot: 'Fémur largo',
        waitLabel: 'Ahora',
      },
    ]);
    mostrarToast('Llamado simulado agregado a la cola FIFO.');
  }

  async function registrarObservacionRapida(clientId, texto, metodo = 'quick_chip') {
    if (!clientId || !texto) return;
    setChipsSeleccionados((prev) => ({ ...prev, [clientId]: texto }));
    await crearNotaPrivadaCliente(clientId, texto, { inputMethod: metodo }).catch(() => {});
    setAviso(`Observación registrada sin teclado: "${texto}"`);
    mostrarToast(`✓ Nota guardada: "${texto}"`);
  }

  function navegarAClientePiso(cli) {
    const idCliente = cli?.clientProfileId || cli?.clientId || cli?.id;
    if (idCliente) {
      navigate(`${base}/clientes/${encodeURIComponent(idCliente)}`);
    } else {
      navigate(`${base}/clientes`);
    }
  }

  if (esModoPiso) {
    const fechaEditorial = formatearFechaEditorial(hoy, esEn);
    const saludoEditorial = obtenerSaludoEditorial(hoy, sesion?.usuario, esEn);
    const mesCorto = (esEn ? MESES_CORTOS_EN : MESES_CORTOS_ES)[hoy.getMonth()];
    const diaCorto = (esEn ? DIAS_CORTOS_EN : DIAS_CORTOS_ES)[hoy.getDay()];

    const detalleCallId = llamadoDetalle ? obtenerIdLlamado(llamadoDetalle) : null;
    const detalleTomado = llamadoDetalle?.status === 'claimed';
    const detallePos = llamadoDetalle?.__pos ?? 1;
    const detalleClientId = llamadoDetalle?.clientProfileId || llamadoDetalle?.clientId;
    const detalleEjercicio =
      llamadoDetalle?.exerciseName ||
      llamadoDetalle?.activeExerciseName ||
      (esEn ? 'Active exercise' : 'Ejercicio activo');
    const detalleZona =
      llamadoDetalle?.machineLabel ||
      llamadoDetalle?.machineZone ||
      (esEn ? 'Main floor' : 'Sala principal');

    return (
      <div className="view-fade space-y-4">
        {/* Saludo editorial */}
        <div className="pt-1 space-y-0.5">
          <p className="text-xs font-medium text-muted">{fechaEditorial}</p>
          <h1 className="font-editorial text-2xl text-ink">{saludoEditorial}</h1>
        </div>

        {selloPendienteLocal ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-[#252520] text-[#FAF9F5] p-3 rounded-xl shadow-lg space-y-2 text-xs"
          >
            <div className="text-[11px] flex items-center justify-between gap-2">
              <span>
                {esEn ? 'Closed · ' : 'Cerrado · '}
                <strong>{selloPendienteLocal.clientName}</strong> —{' '}
                {esEn ? 'Optional stamp:' : 'Sello opcional:'}
              </span>
              <button
                type="button"
                onClick={() => setSelloPendienteLocal(null)}
                aria-label="Cerrar micro-sello"
                className="text-[#FAF9F5]/75 hover:text-[#FAF9F5] cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => enviarMicroSelloLocal('mastered', '✓ Dominada')}
                className="py-2 px-1.5 rounded-lg bg-[#45624A] min-h-[38px] cursor-pointer"
              >
                {esEn ? '✓ Mastered' : '✓ Dominada'}
              </button>
              <button
                type="button"
                onClick={() => enviarMicroSelloLocal('posture_corrected', '⚖️ Corregida')}
                className="py-2 px-1.5 rounded-lg bg-[#FAF9F5]/15 min-h-[38px] cursor-pointer"
              >
                {esEn ? '⚖️ Corrected' : '⚖️ Corregida'}
              </button>
              <button
                type="button"
                onClick={() => enviarMicroSelloLocal('pain_persists', '⚠️ Molestia')}
                className="py-2 px-1.5 rounded-lg bg-[#A52D23] min-h-[38px] cursor-pointer"
              >
                {esEn ? '⚠️ Discomfort' : '⚠️ Molestia'}
              </button>
            </div>
          </div>
        ) : null}

        {aviso ? (
          <p
            role="status"
            className="rounded-xl border border-olive/40 bg-olive/10 px-3.5 py-2 text-xs text-olive"
          >
            {aviso}
          </p>
        ) : null}

        <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
          {/* Grid 2 columnas de cards cuadradas */}
          <div className="grid grid-cols-2 gap-3">
            {/* Card 1: Alertas */}
            <div className="bg-surface border border-line rounded-2xl aspect-square p-3.5 flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <svg
                    className="w-4 h-4 text-[#A52D23] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  <span className="meta-label text-[#A52D23] truncate">
                    {esEn ? 'Alerts' : 'Alertas'}
                  </span>
                </div>
                <span className="text-xs font-bold text-ink shrink-0">{cola.length}</span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-line/70 my-1.5">
                {cola.length === 0 ? (
                  <div className="py-3 text-center space-y-1.5">
                    <div className="text-[11px] text-muted">
                      {esEn ? 'No alerts' : 'Sin alertas'}
                    </div>
                    <button
                      type="button"
                      onClick={simularLlamado}
                      className="inline-flex items-center rounded-md border border-line bg-paper px-2 py-1 text-[10px] font-semibold text-ink hover:border-ink cursor-pointer"
                    >
                      {esEn ? '+ Simulate call' : '+ Simular llamado'}
                    </button>
                  </div>
                ) : (
                  cola.map((llamado, idx) => {
                    const callId = obtenerIdLlamado(llamado);
                    const tomado = llamado.status === 'claimed';
                    const posicion = llamado.position ?? idx + 1;
                    const nombre = llamado.clientName || (esEn ? 'Floor client' : 'Cliente');
                    const tiempo = llamado.waitLabel || (esEn ? 'Now' : 'Ahora');

                    return (
                      <button
                        key={callId || `alerta-${idx}`}
                        type="button"
                        onClick={() => setLlamadoDetalle({ ...llamado, __pos: posicion })}
                        className="w-full py-1.5 px-1 text-left flex items-center justify-between gap-1.5 hover:bg-paper transition-colors min-h-[34px] cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1 py-0.5 rounded-sm text-[9px] font-bold text-[#FAF9F5] shrink-0 ${
                              tomado ? 'bg-[#45624A]' : 'bg-[#A52D23]'
                            }`}
                          >
                            #{posicion}
                          </span>
                          <span className="text-xs font-semibold text-ink truncate">{nombre}</span>
                        </div>
                        <span
                          className={`text-[10px] shrink-0 whitespace-nowrap ${
                            tomado ? 'font-semibold text-[#45624A]' : 'text-muted'
                          }`}
                        >
                          {tomado ? (esEn ? '● On the way' : '● En camino') : tiempo}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="text-[11px] font-medium text-muted">
                {esEn ? 'Tap a name ›' : 'Toca un nombre ›'}
              </div>
            </div>

            {/* Card 2: Calendario */}
            <button
              type="button"
              onClick={() => navigate(`${base}/agenda`)}
              className="w-full h-full bg-surface border border-line hover:border-ink rounded-2xl aspect-square p-3.5 flex flex-col justify-between text-left overflow-hidden transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between w-full gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <svg
                    className="w-4 h-4 text-[#A52D23] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="17" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                  <span className="meta-label text-ink truncate">
                    {esEn ? 'Calendar' : 'Calendario'}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-[#45624A] shrink-0">
                  {mesCorto}
                </span>
              </div>

              <div className="space-y-1 w-full">
                <div className="font-editorial text-2xl text-ink leading-none">
                  {hoy.getDate()}{' '}
                  <span className="text-xs font-sans text-muted font-normal">{diaCorto}</span>
                </div>
                {citasHoy.length > 0 ? (
                  citasHoy.slice(0, 2).map((c, idx) => (
                    <div
                      key={c.id || `cita-hoy-${idx}`}
                      className={`text-[11px] truncate ${idx === 0 ? 'text-ink pt-1' : 'text-muted'}`}
                    >
                      {formatearHoraCita(c)} ·{' '}
                      {c.title || c.clientName || c.sessionType || (esEn ? 'Session' : 'Cita')}
                    </div>
                  ))
                ) : (
                  <div className="text-[11px] text-muted truncate pt-1">
                    {esEn ? 'No appointments today' : 'Sin citas hoy'}
                  </div>
                )}
              </div>

              <div className="text-[11px] font-semibold text-[#A52D23]">
                {esEn ? 'View schedule ›' : 'Ver agenda ›'}
              </div>
            </button>
          </div>

          {/* Card Semanal: Esta semana / Agenda de citas */}
          <div className="space-y-2 pt-4">
            <span className="meta-label block">{esEn ? 'This week' : 'Esta semana'}</span>
            <button
              type="button"
              onClick={() => navigate(`${base}/agenda`)}
              className="w-full bg-surface border border-line rounded-2xl p-4 text-left space-y-3 hover:border-ink transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-bold text-sm text-ink">
                  {esEn ? 'Appointments' : 'Agenda de citas'}
                </span>
                <span className="font-semibold text-[#A52D23]">
                  {citasHoy.length}{' '}
                  {esEn ? 'today' : citasHoy.length === 1 ? 'cita hoy' : 'citas hoy'}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {semanaActual.map((d) => {
                  const tieneCita = fechasConCitas.has(d.clave);
                  return (
                    <div key={d.clave} className="space-y-1">
                      <div
                        className={`text-[10px] font-semibold ${
                          d.esHoy ? 'font-bold text-[#A52D23]' : 'text-muted'
                        }`}
                      >
                        {esEn ? d.letraEn : d.letraEs}
                      </div>
                      <div
                        className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center text-xs ${
                          d.esHoy
                            ? 'border-2 border-[#A52D23] bg-[#A52D23] font-bold text-[#FAF9F5]'
                            : tieneCita
                              ? 'border border-[#45624A]/50 bg-[#45624A]/10 font-semibold text-[#45624A]'
                              : 'border border-line bg-paper font-semibold text-ink'
                        }`}
                      >
                        {d.numero}
                      </div>
                    </div>
                  );
                })}
              </div>
            </button>
          </div>

          {/* Mini Charts en Modo Piso PWA */}
          <div className="grid grid-cols-2 gap-3 pt-4">
            <div className="bg-surface border border-line rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="meta-label text-accent">
                  {esEn ? 'Weekly load' : 'Carga semanal'}
                </span>
                <span className="text-[11px] font-semibold text-ink">
                  {totalCitasSemanaVista}
                </span>
              </div>
              <div className="flex h-16 items-end justify-between gap-1">
                {citasPorDiaSemana.map((d) => {
                  const pct =
                    d.cantidad > 0
                      ? Math.max(22, Math.round((d.cantidad / maxCitasSemana) * 100))
                      : 10;
                  return (
                    <div key={`pwa-bar-${d.clave}`} className="flex flex-1 flex-col items-center gap-1">
                      <div className="flex h-12 w-full items-end justify-center rounded-xs bg-paper px-0.5 py-0.5">
                        <div
                          className={`w-full rounded-xs ${
                            d.esHoy ? 'bg-[#A52D23]' : d.cantidad > 0 ? 'bg-[#45624A]' : 'bg-line'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-semibold text-muted">
                        {esEn ? d.letraEn : d.letraEs}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-surface border border-line rounded-2xl p-3.5 flex flex-col justify-between">
              <span className="meta-label text-accent">
                {esEn ? 'Live pulse' : 'Pulso hoy'}
              </span>
              <div className="space-y-1.5 text-[11px] pt-1">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span className="h-2 w-2 rounded-full bg-[#45624A]" />
                    {esEn ? 'Floor QR' : 'En sala'}
                  </span>
                  <span className="font-bold text-ink">{presentes.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span className="h-2 w-2 rounded-full bg-[#A52D23]" />
                    {esEn ? 'Alerts' : 'Cola FIFO'}
                  </span>
                  <span className="font-bold text-ink">{cola.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span className="h-2 w-2 rounded-full bg-[#252520]" />
                    {esEn ? 'Sessions' : 'Citas hoy'}
                  </span>
                  <span className="font-bold text-ink">{citasHoy.length}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sección Entrenando */}
          <div className="space-y-2 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="meta-label">{esEn ? 'Training now' : 'Entrenando'}</span>
              <span className="text-[11px] text-muted">
                {esEn ? 'Tap for profile & routine' : 'Toca para ver perfil y rutina'}
              </span>
            </div>

            {presentes.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-line p-4 text-center text-xs text-muted">
                {esEn
                  ? 'No clients on the floor right now.'
                  : 'No hay clientes presentes en sala en este momento.'}
              </div>
            ) : (
              <div className="space-y-2">
                {presentes.map((cli, idx) => {
                  const idTarjeta = cli.clientProfileId || cli.id || `piso-${idx}`;
                  const nombre = cli.clientName || cli.name || (esEn ? 'Client on floor' : 'Cliente en sala');
                  const ejercicioActual =
                    cli.activeExercise ||
                    cli.exerciseName ||
                    (cli.checkedInAt
                      ? esEn
                        ? 'On floor · Active routine'
                        : 'En sala · Rutina activa'
                      : esEn
                        ? 'Warming up'
                        : 'En calentamiento');
                  const detalleSeries = cli.sets ? ` · ${cli.sets}` : '';
                  const horaQr = formatearHoraQr(cli, esEn);

                  return (
                    <button
                      key={idTarjeta}
                      type="button"
                      onClick={() => navegarAClientePiso(cli)}
                      className="w-full bg-surface border border-line hover:border-ink rounded-2xl p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-ink text-surface flex items-center justify-center font-editorial text-xs shrink-0">
                          {obtenerIniciales(nombre)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-ink truncate">{nombre}</div>
                          <div className="text-[11px] text-muted truncate">
                            {ejercicioActual}
                            {detalleSeries}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-[#45624A] shrink-0">
                        QR {horaQr}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </EstadoVista>

        {/* Modal compacto de detalle de alerta (AlertDetailModal) */}
        <ModalAccesible
          abierto={Boolean(llamadoDetalle)}
          onCerrar={() => setLlamadoDetalle(null)}
          titulo={llamadoDetalle?.clientName || (esEn ? 'Floor client' : 'Cliente en sala')}
          descripcion={`${
            llamadoDetalle?.waitLabel || (esEn ? 'Just now' : 'Ahora')
          } · #${detallePos} ${
            detalleTomado
              ? esEn
                ? 'On the way'
                : 'En camino'
              : esEn
                ? 'Floor alert'
                : 'Alerta en sala'
          }`}
        >
          {llamadoDetalle ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className={detalleTomado ? 'stamp-olive' : 'stamp-terracotta'}>
                  #{detallePos} ·{' '}
                  {detalleTomado
                    ? esEn
                      ? 'Trainer on the way'
                      : 'En camino'
                    : esEn
                      ? 'Floor alert'
                      : 'Alerta en sala'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-paper border border-line space-y-1">
                <span className="meta-label">
                  {esEn ? 'Machine / Exact location' : 'Máquina / Ubicación exacta'}
                </span>
                <div className="font-semibold text-base text-ink">{detalleEjercicio}</div>
                <div className="text-xs text-muted">{detalleZona}</div>
                {llamadoDetalle.precautionSnapshot ? (
                  <div className="text-[11px] font-semibold text-accent pt-1">
                    ⚠ {String(llamadoDetalle.precautionSnapshot)}
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  {!detalleTomado ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await manejarVoyYo(detalleCallId);
                          setLlamadoDetalle(null);
                        }}
                        className="py-2.5 rounded-xl bg-[#A52D23] text-[#FAF9F5] text-xs font-bold cursor-pointer"
                      >
                        {tf('entrenador.hoy.voyYo')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const target = llamadoDetalle;
                          setLlamadoDetalle(null);
                          await manejarHecho(target);
                        }}
                        className="py-2.5 rounded-xl border border-ink bg-surface text-ink text-xs font-bold cursor-pointer"
                      >
                        {tf('entrenador.hoy.hecho')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const target = llamadoDetalle;
                          setLlamadoDetalle(null);
                          await manejarHecho(target);
                        }}
                        className="py-2.5 rounded-xl bg-[#45624A] text-[#FAF9F5] text-xs font-bold cursor-pointer"
                      >
                        {tf('entrenador.hoy.hecho')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await manejarLiberar(detalleCallId);
                          setLlamadoDetalle(null);
                        }}
                        className="py-2.5 rounded-xl border border-line bg-paper text-muted text-xs font-semibold cursor-pointer"
                      >
                        {tf('entrenador.hoy.liberar')}
                      </button>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLlamadoDetalle(null);
                    navigate(
                      detalleClientId
                        ? `${base}/clientes/${encodeURIComponent(detalleClientId)}`
                        : `${base}/clientes`,
                    );
                  }}
                  className="w-full py-2.5 rounded-xl border border-line bg-paper text-xs font-semibold text-ink hover:border-ink cursor-pointer"
                >
                  {esEn ? 'View profile & routine →' : 'Ver perfil y rutina →'}
                </button>
              </div>
            </div>
          ) : null}
        </ModalAccesible>
      </div>
    );
  }

  const eyebrow =
    workspaceTipo === 'personal'
      ? 'Entrenador Individual · Sesiones activas hoy'
      : 'Gimnasio Empresa · Presencia en sala vía QR';

  return (
    <div className="view-fade space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="meta-label">{eyebrow}</p>
          <h1 className="h1-editorial text-ink mt-1">Actividad de Hoy</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {!esModoPiso ? (
            <>
              <button
                type="button"
                onClick={simularLlamado}
                className="sword-ink px-4 py-2 rounded text-xs font-semibold"
              >
                + Simular llamado
              </button>
              <button
                type="button"
                onClick={abrirModalCorteSemanal}
                className="px-3 py-2 rounded border border-line bg-surface hover:border-ink text-xs text-muted cursor-pointer"
              >
                Corte Semanal
              </button>
            </>
          ) : (
            <SelloHanko tono={cola.length > 0 ? 'ambar' : 'oliva'}>
              {cola.length} en cola · {presentes.length} en sala
            </SelloHanko>
          )}
        </div>
      </div>

      <hr className="border-0 border-t border-line" aria-hidden="true" />

      {selloPendienteLocal ? (
        <TarjetaWashi
          role="status"
          aria-live="polite"
          variante="oscura"
          className="space-y-3 border-olive/60"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold">
              Consulta cerrada · {selloPendienteLocal.clientName} — Sello opcional:
            </p>
            <button
              type="button"
              onClick={() => setSelloPendienteLocal(null)}
              aria-label="Cerrar micro-sello"
              className="min-h-[32px] min-w-[32px] cursor-pointer text-xs text-paper/80"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Boton
              variante="oliva"
              tamano="md"
              onClick={() => enviarMicroSelloLocal('mastered', '✓ Técnica dominada')}
            >
              {tf('entrenador.hoy.selloDominado')}
            </Boton>
            <Boton
              variante="secundario"
              tamano="md"
              onClick={() => enviarMicroSelloLocal('posture_corrected', '⚖️ Postura corregida')}
            >
              {tf('entrenador.hoy.selloCorregido')}
            </Boton>
            <Boton
              variante="peligro"
              tamano="md"
              onClick={() => enviarMicroSelloLocal('pain_persists', '⚠️ Sigue con molestia')}
            >
              {tf('entrenador.hoy.selloDolor')}
            </Boton>
          </div>
        </TarjetaWashi>
      ) : null}

      {aviso ? (
        <p
          role="status"
          className="rounded-xl border border-olive/40 bg-olive/10 px-3.5 py-2 text-xs text-olive"
        >
          {aviso}
        </p>
      ) : null}

      <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
        {/* Mini calendario semanal + Charts de actividad */}
        <section
          aria-label={esEn ? 'Weekly mini calendar and activity charts' : 'Mini calendario semanal y gráficos de actividad'}
          className="mb-8 grid gap-5 lg:grid-cols-12"
        >
          {/* Mini calendario estilo PWA */}
          <TarjetaWashi className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-paper leading-none">
                    <span className="text-[9px] font-bold uppercase text-[#A52D23]">
                      {(esEn ? DIAS_CORTOS_EN : DIAS_CORTOS_ES)[hoy.getDay()]}
                    </span>
                    <span className="sem-serif text-base font-bold text-ink">{hoy.getDate()}</span>
                  </div>
                  <div>
                    <span className="meta-label block text-ink">
                      {esEn ? 'This week · Schedule' : 'Esta semana · Agenda'}
                    </span>
                    <span className="text-xs font-semibold text-[#45624A]">
                      {
                        (esEn ? MESES_CORTOS_EN : MESES_CORTOS_ES)[
                          semanaMiniCalendario[0]?.mesIdx ?? hoy.getMonth()
                        ]
                      }{' '}
                      {semanaMiniCalendario[0]?.anio ?? hoy.getFullYear()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={esEn ? 'Previous week' : 'Semana anterior'}
                    onClick={() => {
                      const nuevoOffset = offsetSemana - 1;
                      setOffsetSemana(nuevoOffset);
                      const sem = construirSemanaPorOffset(hoy, nuevoOffset);
                      if (sem[0]) setDiaSeleccionadoClave(sem[0].clave);
                    }}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper text-xs font-bold text-ink hover:border-ink"
                  >
                    ‹
                  </button>
                  {offsetSemana !== 0 || diaSeleccionadoClave !== claveHoy ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOffsetSemana(0);
                        setDiaSeleccionadoClave(claveHoy);
                      }}
                      className="cursor-pointer rounded-lg border border-line bg-paper px-2 py-1 text-[10px] font-semibold text-[#A52D23] hover:border-ink"
                    >
                      {esEn ? 'Today' : 'Hoy'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label={esEn ? 'Next week' : 'Semana siguiente'}
                    onClick={() => {
                      const nuevoOffset = offsetSemana + 1;
                      setOffsetSemana(nuevoOffset);
                      const sem = construirSemanaPorOffset(hoy, nuevoOffset);
                      if (sem[0]) setDiaSeleccionadoClave(sem[0].clave);
                    }}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper text-xs font-bold text-ink hover:border-ink"
                  >
                    ›
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center">
                {citasPorDiaSemana.map((d) => {
                  const seleccionado = d.clave === diaSeleccionadoClave;
                  const tieneCita = d.cantidad > 0;
                  return (
                    <button
                      key={d.clave}
                      type="button"
                      aria-pressed={seleccionado}
                      aria-label={`${esEn ? d.letraEn : d.letraEs} ${d.numero}`}
                      onClick={() => setDiaSeleccionadoClave(d.clave)}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span
                        className={`text-[10px] font-semibold ${
                          d.esHoy
                            ? 'font-bold text-[#A52D23]'
                            : seleccionado
                              ? 'font-bold text-ink'
                              : 'text-muted'
                        }`}
                      >
                        {esEn ? d.letraEn : d.letraEs}
                      </span>
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full text-xs transition-all ${
                          d.esHoy && seleccionado
                            ? 'border-2 border-[#A52D23] bg-[#A52D23] font-bold text-[#FAF9F5]'
                            : d.esHoy
                              ? 'border-2 border-[#A52D23] bg-paper font-bold text-[#A52D23]'
                              : seleccionado
                                ? 'border-2 border-ink bg-ink font-bold text-surface'
                                : tieneCita
                                  ? 'border border-[#45624A]/60 bg-[#45624A]/10 font-semibold text-[#45624A] group-hover:border-[#45624A]'
                                  : 'border border-line bg-paper font-semibold text-ink group-hover:border-ink/40'
                        }`}
                      >
                        {d.numero}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          tieneCita ? 'bg-[#45624A]' : 'bg-transparent'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-line bg-paper p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink">
                    {diaSeleccionadoClave === claveHoy
                      ? esEn
                        ? "Today's appointments"
                        : 'Citas de hoy'
                      : `${esEn ? 'Day' : 'Día'} ${diaSeleccionadoClave.slice(8)}/${diaSeleccionadoClave.slice(5, 7)}`}
                  </span>
                  <span className="font-semibold text-[#A52D23]">
                    {citasDiaSeleccionado.length}{' '}
                    {esEn
                      ? citasDiaSeleccionado.length === 1
                        ? 'session'
                        : 'sessions'
                      : citasDiaSeleccionado.length === 1
                        ? 'cita'
                        : 'citas'}
                  </span>
                </div>
                {citasDiaSeleccionado.length > 0 ? (
                  <ul className="space-y-1.5">
                    {citasDiaSeleccionado.slice(0, 3).map((c, idx) => (
                      <li
                        key={c.id || `mini-cal-${idx}`}
                        className="flex items-center justify-between gap-2 text-xs text-ink"
                      >
                        <span className="truncate font-medium">
                          {c.title || c.clientName || c.sessionType || (esEn ? 'Session' : 'Cita')}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted">
                          {formatearHoraCita(c)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">
                    {esEn ? 'No appointments scheduled for this day.' : 'Sin citas programadas para este día.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-muted">
                {totalCitasSemanaVista} {esEn ? 'total this week' : 'citas esta semana'}
              </span>
              <Link
                to={`${base}/agenda`}
                className="font-semibold text-[#A52D23] hover:underline"
              >
                {esEn ? 'Open full schedule ›' : 'Ver agenda completa ›'}
              </Link>
            </div>
          </TarjetaWashi>

          {/* Chart 1: Carga de citas por día (L–D) */}
          <TarjetaWashi className="lg:col-span-4 flex flex-col justify-between gap-4">
            <div>
              <p className="meta-label text-accent">
                {esEn ? 'WEEKLY LOAD' : 'CARGA SEMANAL'}
              </p>
              <h2 className="h2-editorial text-ink mt-0.5 text-xl">
                {esEn ? 'Sessions by day' : 'Citas por día'}
              </h2>
            </div>

            <div className="flex h-36 items-end justify-between gap-2 pt-2">
              {citasPorDiaSemana.map((d) => {
                const alturaPct = d.cantidad > 0 ? Math.max(18, Math.round((d.cantidad / maxCitasSemana) * 100)) : 8;
                return (
                  <button
                    key={`bar-${d.clave}`}
                    type="button"
                    onClick={() => setDiaSeleccionadoClave(d.clave)}
                    className="flex flex-1 flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <span className="sem-tabular text-[11px] font-semibold text-ink">
                      {d.cantidad}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center rounded-md bg-paper px-1 py-1">
                      <div
                        className={`w-full max-w-[22px] rounded-sm transition-all ${
                          d.esHoy
                            ? 'bg-[#A52D23]'
                            : d.cantidad > 0
                              ? 'bg-[#45624A]'
                              : 'bg-line'
                        }`}
                        style={{ height: `${alturaPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-semibold ${
                        d.esHoy ? 'text-[#A52D23]' : 'text-muted'
                      }`}
                    >
                      {esEn ? d.letraEn : d.letraEs}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-muted">
              {esEn
                ? 'Click any bar to inspect that day in the mini calendar.'
                : 'Toca una barra para ver el detalle de ese día en el mini calendario.'}
            </p>
          </TarjetaWashi>

          {/* Chart 2: Pulso operativo de hoy (Donut SVG) */}
          {(() => {
            const enCamino = cola.filter((c) => c.status === 'claimed').length;
            const enEspera = Math.max(0, cola.length - enCamino);
            const enSala = presentes.length;
            const sesionesHoy = citasHoy.length;
            const totalActividad = Math.max(1, enSala + cola.length + sesionesHoy);
            const r = 38;
            const circ = 2 * Math.PI * r;
            const lenSala = (enSala / totalActividad) * circ;
            const lenCola = (cola.length / totalActividad) * circ;
            const lenCitas = (sesionesHoy / totalActividad) * circ;

            return (
              <TarjetaWashi className="lg:col-span-3 flex flex-col justify-between gap-4">
                <div>
                  <p className="meta-label text-accent">
                    {esEn ? 'LIVE PULSE' : 'PULSO DE HOY'}
                  </p>
                  <h2 className="h2-editorial text-ink mt-0.5 text-xl">
                    {esEn ? 'Floor & queue' : 'Actividad en vivo'}
                  </h2>
                </div>

                <div className="flex items-center justify-center py-1">
                  <div className="relative flex h-28 w-28 items-center justify-center">
                    <svg viewBox="0 0 100 100" className="h-28 w-28 -rotate-90" aria-hidden="true">
                      <circle cx="50" cy="50" r={r} fill="none" stroke="#DEDDD3" strokeWidth="10" />
                      {enSala > 0 ? (
                        <circle
                          cx="50"
                          cy="50"
                          r={r}
                          fill="none"
                          stroke="#45624A"
                          strokeWidth="10"
                          strokeDasharray={`${lenSala} ${circ}`}
                          strokeDashoffset={0}
                        />
                      ) : null}
                      {cola.length > 0 ? (
                        <circle
                          cx="50"
                          cy="50"
                          r={r}
                          fill="none"
                          stroke="#A52D23"
                          strokeWidth="10"
                          strokeDasharray={`${lenCola} ${circ}`}
                          strokeDashoffset={-lenSala}
                        />
                      ) : null}
                      {sesionesHoy > 0 ? (
                        <circle
                          cx="50"
                          cy="50"
                          r={r}
                          fill="none"
                          stroke="#252520"
                          strokeWidth="10"
                          strokeDasharray={`${lenCitas} ${circ}`}
                          strokeDashoffset={-(lenSala + lenCola)}
                        />
                      ) : null}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="sem-serif text-xl font-bold text-ink">
                        {enSala + cola.length + sesionesHoy}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-muted">
                        {esEn ? 'active' : 'activos'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#45624A]" />
                      {esEn ? 'On floor (QR)' : 'En sala (QR)'}
                    </span>
                    <span className="sem-tabular font-semibold text-ink">{enSala}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#A52D23]" />
                      {esEn ? 'FIFO Queue' : 'Cola FIFO'} ({enEspera}/{enCamino})
                    </span>
                    <span className="sem-tabular font-semibold text-ink">{cola.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#252520]" />
                      {esEn ? 'Today sessions' : 'Citas hoy'}
                    </span>
                    <span className="sem-tabular font-semibold text-ink">{sesionesHoy}</span>
                  </div>
                </div>
              </TarjetaWashi>
            );
          })()}
        </section>

        {/* Cola en Vivo FIFO */}
        <section className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <span className="stamp-terracotta">Cola en Vivo</span>
              <h2 className="h2-editorial text-ink">Llamados activos</h2>
            </div>
            <span className="text-xs text-muted">Orden FIFO visible · Cierre flexible</span>
          </div>

          {cola.length === 0 ? (
            <TarjetaWashi>
              <p className="text-sm text-muted">Sin llamados pendientes.</p>
            </TarjetaWashi>
          ) : (
            <div className={`grid gap-5 ${esModoPiso ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
              {cola.map((llamado, idx) => {
                const callId = obtenerIdLlamado(llamado);
                const tomado = llamado.status === 'claimed';
                const posicion = llamado.position ?? idx + 1;
                const nombre = llamado.clientName || 'Cliente en sala';
                const ejercicio =
                  llamado.exerciseName || llamado.activeExerciseName || 'Ejercicio activo';
                const zona = llamado.machineLabel || llamado.machineZone || 'Sala principal';

                return (
                  <TarjetaWashi
                    key={callId || `call-${idx}`}
                    as="article"
                    className={`space-y-3.5 border-l-4 ${
                      tomado ? 'border-l-olive' : 'border-l-accent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-sm ${
                            tomado ? 'bg-olive' : 'bg-accent'
                          } text-surface flex items-center justify-center text-xs font-bold shrink-0`}
                        >
                          #{posicion}
                        </span>
                        <div className="min-w-0">
                          {llamado.clientProfileId || llamado.clientId ? (
                            <Link
                              to={`${base}/clientes/${encodeURIComponent(
                                llamado.clientProfileId || llamado.clientId,
                              )}`}
                              className="font-editorial text-lg text-ink hover:underline block truncate"
                            >
                              #{posicion} · {nombre}
                            </Link>
                          ) : (
                            <p className="font-editorial text-lg text-ink truncate">
                              #{posicion} · {nombre}
                            </p>
                          )}
                          <p className="text-xs text-muted">
                            {llamado.waitLabel || 'En espera'} · {zona}
                          </p>
                        </div>
                      </div>
                      <SelloHanko tono={tomado ? 'oliva' : 'ambar'}>
                        {tomado
                          ? esEn
                            ? '● On the way'
                            : '● En camino'
                          : esEn
                            ? 'Queued'
                            : 'En cola'}
                      </SelloHanko>
                    </div>

                    <div className="p-2.5 rounded-lg bg-paper border border-line/70 text-xs font-semibold text-ink">
                      {ejercicio} · {zona}
                    </div>

                    {llamado.precautionSnapshot ? (
                      <p className="text-[11px] font-semibold text-accent">
                        ⚠ Precaución: {String(llamado.precautionSnapshot)}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                      {!tomado ? (
                        <button
                          type="button"
                          onClick={() => manejarVoyYo(callId)}
                          className={`sword-terracotta flex-1 rounded font-semibold ${
                            esModoPiso ? 'min-h-[48px] text-sm px-4' : 'py-2 text-xs px-3'
                          }`}
                        >
                          {tf('entrenador.hoy.voyYo')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => manejarLiberar(callId)}
                          className={`sword-ink rounded font-semibold ${
                            esModoPiso ? 'min-h-[48px] text-sm px-4' : 'py-2 text-xs px-4'
                          }`}
                        >
                          {tf('entrenador.hoy.liberar')}
                        </button>
                      )}
                      {!tomado ? (
                        <button
                          type="button"
                          onClick={() => manejarLiberar(callId)}
                          className={`sword-ink rounded font-semibold ${
                            esModoPiso ? 'min-h-[48px] text-sm px-4' : 'py-2 text-xs px-4'
                          }`}
                        >
                          {tf('entrenador.hoy.liberar')}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => manejarHecho(llamado)}
                        className={`sword-olive rounded font-semibold ${
                          tomado ? 'flex-1' : ''
                        } ${esModoPiso ? 'min-h-[48px] text-sm px-4' : 'py-2 text-xs px-4'}`}
                      >
                        {tf('entrenador.hoy.hecho')}
                      </button>
                    </div>
                  </TarjetaWashi>
                );
              })}
            </div>
          )}
        </section>

        {/* Sesiones activas hoy */}
        <section className="mt-8 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="h2-editorial text-ink">Sesiones activas hoy</h2>
            <span className="text-xs text-muted">
              Toca un cliente para desplegar su Micro-Tarjeta Táctica
            </span>
          </div>

          {presentes.length === 0 ? (
            <TarjetaWashi>
              <p className="text-sm text-muted">
                No hay clientes presentes en sala en este momento.
              </p>
            </TarjetaWashi>
          ) : (
            <div className={`grid gap-4 ${esModoPiso ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
              {presentes.map((cli, idx) => {
                const idTarjeta = cli.clientProfileId || cli.id || `piso-${idx}`;
                const expandido = clienteActivoPisoId === idTarjeta;
                const nombre = cli.clientName || cli.name || 'Cliente en sala';
                const ejercicioActual =
                  cli.activeExercise ||
                  cli.exerciseName ||
                  (cli.checkedInAt ? 'En sala · Rutina activa' : 'En calentamiento');
                const banderaPrecaucion =
                  cli.precautionFlag ||
                  cli.precautionSnapshot ||
                  (Array.isArray(cli.jointFlags) && cli.jointFlags[0]) ||
                  'Sin alerta articular activa';

                return (
                  <TarjetaWashi
                    key={cli.id || cli.clientProfileId || `piso-${idx}`}
                    as="article"
                    activa={expandido}
                    className="space-y-3"
                  >
                    <button
                      type="button"
                      aria-expanded={expandido}
                      onClick={() =>
                        setClienteActivoPisoId((prev) => (prev === idTarjeta ? null : idTarjeta))
                      }
                      className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-ink text-surface flex items-center justify-center font-editorial text-sm shrink-0">
                          {obtenerIniciales(nombre)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-editorial text-lg text-ink truncate">{nombre}</p>
                          <p className="text-xs text-muted truncate">{ejercicioActual}</p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-accent shrink-0">
                        {expandido ? 'Ocultar ▲' : 'Táctica ▼'}
                      </span>
                    </button>

                    {expandido ? (
                      <div
                        data-testid="micro-tarjeta-tactica-piso"
                        className="space-y-3 border-t border-line pt-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <SelloHanko tono="clinico">{banderaPrecaucion}</SelloHanko>
                          {cli.clientProfileId ? (
                            <Link
                              to={`${base}/clientes/${encodeURIComponent(cli.clientProfileId)}`}
                              className="inline-flex min-h-[40px] items-center text-xs font-semibold text-accent underline"
                            >
                              Ver ficha completa →
                            </Link>
                          ) : null}
                        </div>

                        <div className="space-y-1.5">
                          <p className="meta-label">Observación rápida (1 toque · sin teclado)</p>
                          <div className="flex flex-wrap gap-1.5">
                            {CHIPS_OBSERVACION_PISO.map((chip) => {
                              const activo = chipsSeleccionados[idTarjeta] === chip;
                              return (
                                <button
                                  key={chip}
                                  type="button"
                                  aria-pressed={activo}
                                  onClick={() =>
                                    registrarObservacionRapida(idTarjeta, chip, 'quick_chip')
                                  }
                                  className={`min-h-[44px] cursor-pointer rounded-full border px-3 text-xs font-medium ${
                                    activo
                                      ? 'border-accent bg-accent text-surface'
                                      : 'border-line bg-paper text-ink'
                                  }`}
                                >
                                  {chip}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-1">
                          <GrabadorDictadoVoz
                            mostrarFallback
                            onTranscripcion={(texto) =>
                              registrarObservacionRapida(idTarjeta, texto, 'voice_dictation')
                            }
                          />
                        </div>
                      </div>
                    ) : null}
                  </TarjetaWashi>
                );
              })}
            </div>
          )}
        </section>
      </EstadoVista>
    </div>
  );
}

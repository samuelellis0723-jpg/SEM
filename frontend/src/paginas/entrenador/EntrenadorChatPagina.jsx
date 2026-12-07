import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';

const HILOS_INICIALES = {
  equipo: {
    id: 'equipo',
    scope: 'gym',
    title: 'Equipo · Sede Central',
    initials: 'EQ',
    status: '● 2 en sala',
    online: true,
    pinned: true,
    unread: 0,
    readCheck: true,
    time: '12:03 p. m.',
    msgs: [
      { id: 'eq-1', text: 'Rack 2 libre.', self: false },
      { id: 'eq-2', text: 'Voy con Alejandro a sentadilla.', self: true },
    ],
  },
  ana: {
    id: 'ana',
    scope: 'gym',
    title: 'Ana Morales',
    initials: 'AM',
    status: '● En turno',
    online: true,
    pinned: true,
    unread: 0,
    readCheck: true,
    time: '2:56 p. m.',
    msgs: [{ id: 'ana-1', text: 'Avísame si entras a evaluación.', self: false }],
  },
  marco: {
    id: 'marco',
    scope: 'gym',
    title: 'Marco Solís',
    initials: 'MS',
    status: '● En turno',
    online: true,
    pinned: false,
    unread: 0,
    readCheck: false,
    time: '2:57 p. m.',
    msgs: [{ id: 'mar-1', text: 'Todo en orden por el área de peso libre.', self: false }],
  },
  luis: {
    id: 'luis',
    scope: 'gym',
    title: 'Luis Fernández',
    initials: 'LF',
    status: '○ Fuera de turno',
    online: false,
    pinned: false,
    unread: 1,
    readCheck: false,
    time: '2:47 p. m.',
    msgs: [{ id: 'lui-1', text: '¿Quedó listo el ajuste de Sofía?', self: false }],
  },
  c1: {
    id: 'c1',
    scope: 'personal',
    title: 'Alejandro Gómez',
    initials: 'AG',
    status: '● Activo hoy',
    online: true,
    pinned: true,
    unread: 1,
    readCheck: false,
    time: '3:10 p. m.',
    msgs: [{ id: 'c1-1', text: 'Coach, ya subí la foto de mi InBody de hoy.', self: false }],
  },
  c2: {
    id: 'c2',
    scope: 'personal',
    title: 'Valeria Méndez',
    initials: 'VM',
    status: '● En sesión',
    online: true,
    pinned: false,
    unread: 0,
    readCheck: true,
    time: '1:45 p. m.',
    msgs: [{ id: 'c2-1', text: 'Listo, nos vemos mañana para el ajuste.', self: true }],
  },
  soporte: {
    id: 'soporte',
    scope: 'personal',
    title: 'Soporte SEM · Animaciones',
    initials: 'SM',
    status: '● Equipo SEM',
    online: true,
    pinned: false,
    unread: 0,
    readCheck: true,
    time: 'Ayer',
    msgs: [{ id: 'sop-1', text: 'Recibimos tu solicitud de ejercicio nuevo.', self: false }],
  },
};

const BARRAS_ONDA = [6, 12, 18, 10, 20, 14, 8, 17, 22, 13, 9, 19, 15, 7, 16, 11, 8];

function formatearDuracion(segundos) {
  const total = Math.max(0, Math.floor(Number(segundos) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function IconoPinWabiSabi({ fijado = false, className = 'w-3.5 h-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={fijado ? 'currentColor' : 'none'}
      fillOpacity={fijado ? '0.18' : '0'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

function OndaAudioSvg({ reproduciendo = false }) {
  return (
    <svg
      viewBox="0 0 102 24"
      className="h-5 w-28 shrink-0"
      aria-hidden="true"
    >
      {BARRAS_ONDA.map((altura, idx) => {
        const y = Math.round((24 - altura) / 2);
        const destacada = reproduciendo && idx % 2 === 0;
        return (
          <rect
            key={idx}
            x={idx * 6}
            y={y}
            width="3"
            height={altura}
            rx="1.5"
            fill="currentColor"
            fillOpacity={destacada ? '1' : '0.58'}
          />
        );
      })}
    </svg>
  );
}

function clonarHilosIniciales() {
  return Object.fromEntries(
    Object.entries(HILOS_INICIALES).map(([k, v]) => [k, { ...v, msgs: [...v.msgs] }]),
  );
}

function leerHilosStorage(clave) {
  const base = clonarHilosIniciales();
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(clave) : null;
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
    const resultado = { ...base };
    Object.entries(parsed).forEach(([id, val]) => {
      if (val && typeof val === 'object' && Array.isArray(val.msgs)) {
        resultado[id] = val;
      }
    });
    return resultado;
  } catch {
    return base;
  }
}

function guardarHilosStorage(clave, hilos) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(clave, JSON.stringify(hilos));
    }
  } catch {
    // Ignorar error de almacenamiento (modo privado o cuota excedida)
  }
}

export function EntrenadorChatPagina() {
  const { idioma } = useI18n();
  const esEn = idioma === 'en';
  const { tf } = useEntrenamientoI18n();
  const [searchParams] = useSearchParams();
  const { esModoPiso = false } = useOutletContext?.() || {};
  const sesion = useSesionOpcional();
  const { workspaceTipo, actualizarConteos, mostrarToast } = useEntrenadorWebOpcional();
  const inputMovilId = useId();

  const entornoId = sesion?.entornoActivo?.tenantId
    ? sesion.entornoActivo.branchId
      ? `${sesion.entornoActivo.tenantId}-${sesion.entornoActivo.branchId}`
      : sesion.entornoActivo.tenantId
    : workspaceTipo || 'default';
  const claveStorage = `sem:trainer:chat:${entornoId}`;

  const [hilos, setHilos] = useState(() => leerHilosStorage(claveStorage));
  const [hiloActivoId, setHiloActivoId] = useState(() => {
    const param = searchParams.get('thread');
    if (param && HILOS_INICIALES[param]) return param;
    return workspaceTipo === 'personal' ? 'c1' : 'equipo';
  });
  const [hiloMovilAbierto, setHiloMovilAbierto] = useState(() => {
    const param = searchParams.get('thread');
    return Boolean(param && HILOS_INICIALES[param]);
  });
  const [texto, setTexto] = useState('');

  // Estado de grabación y reproducción de notas de voz
  const [grabandoAudio, setGrabandoAudio] = useState(false);
  const [segundosGrabacion, setSegundosGrabacion] = useState(0);
  const [reproduciendoId, setReproduciendoId] = useState(null);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const grabacionCanceladaRef = useRef(false);
  const audioPlayerRef = useRef(null);
  const playTimerRef = useRef(null);

  const esGym = workspaceTipo !== 'personal';

  const actualizarHilosPersistentes = useCallback(
    (updater) => {
      setHilos((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        guardarHilosStorage(claveStorage, next);
        return next;
      });
    },
    [claveStorage],
  );

  useEffect(() => {
    setHilos(leerHilosStorage(claveStorage));
  }, [claveStorage]);

  useEffect(() => {
    const param = searchParams.get('thread');
    if (param && hilos[param]) {
      setHiloActivoId(param);
      setHiloMovilAbierto(true);
      actualizarHilosPersistentes((prev) => ({
        ...prev,
        [param]: { ...prev[param], unread: 0 },
      }));
    }
  }, [searchParams, actualizarHilosPersistentes]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!grabandoAudio) return undefined;
    const intervalId = window.setInterval(() => {
      setSegundosGrabacion((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [grabandoAudio]);

  const detenerStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      grabacionCanceladaRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      detenerStream();
      if (playTimerRef.current) window.clearTimeout(playTimerRef.current);
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
    };
  }, [detenerStream]);

  const listaVisibleIds = useMemo(() => {
    const scope = esGym ? 'gym' : 'personal';
    return Object.keys(hilos)
      .filter((k) => hilos[k].scope === scope)
      .sort((a, b) => (hilos[b]?.pinned ? 1 : 0) - (hilos[a]?.pinned ? 1 : 0));
  }, [hilos, esGym]);

  useEffect(() => {
    if (listaVisibleIds.length > 0 && !listaVisibleIds.includes(hiloActivoId)) {
      setHiloActivoId(listaVisibleIds[0]);
    }
  }, [listaVisibleIds, hiloActivoId]);

  useEffect(() => {
    const totalUnread = listaVisibleIds.reduce((acc, id) => acc + (hilos[id]?.unread || 0), 0);
    actualizarConteos({ chat: totalUnread });
  }, [listaVisibleIds, hilos, actualizarConteos]);

  const hiloActual = hilos[hiloActivoId] || hilos[listaVisibleIds[0]] || HILOS_INICIALES.c1;

  function abrirHilo(id) {
    setHiloActivoId(id);
    setHiloMovilAbierto(true);
    actualizarHilosPersistentes((prev) => ({
      ...prev,
      [id]: { ...prev[id], unread: 0 },
    }));
  }

  function volverAListaMovil() {
    if (grabandoAudio) {
      cancelarGrabacionAudio();
    }
    setHiloMovilAbierto(false);
  }

  function alternarFijado(id) {
    actualizarHilosPersistentes((prev) => {
      const objetivo = prev[id];
      if (!objetivo) return prev;
      return {
        ...prev,
        [id]: { ...objetivo, pinned: !objetivo.pinned },
      };
    });
  }

  function enviarTexto(evento) {
    evento.preventDefault();
    const cuerpo = texto.trim();
    if (!cuerpo) return;
    const idHilo = hiloActual.id;
    actualizarHilosPersistentes((prev) => ({
      ...prev,
      [idHilo]: {
        ...prev[idHilo],
        time: 'Ahora',
        readCheck: true,
        msgs: [...prev[idHilo].msgs, { id: `m-${Date.now()}`, text: cuerpo, self: true }],
      },
    }));
    setTexto('');
  }

  function registrarNotaVoz(idHilo, durationSec, audioUrl) {
    const etiqueta = formatearDuracion(durationSec);
    actualizarHilosPersistentes((prev) => ({
      ...prev,
      [idHilo]: {
        ...prev[idHilo],
        time: 'Ahora',
        readCheck: true,
        msgs: [
          ...prev[idHilo].msgs,
          {
            id: `v-${Date.now()}`,
            type: 'audio',
            durationSec,
            ...(audioUrl ? { audioUrl } : {}),
            text: `Nota de voz (${etiqueta})`,
            self: true,
          },
        ],
      },
    }));
    mostrarToast(`Nota de voz enviada (${etiqueta}).`);
  }

  async function iniciarGrabacionAudio() {
    if (grabandoAudio) return;
    grabacionCanceladaRef.current = false;
    chunksRef.current = [];
    setSegundosGrabacion(0);
    setGrabandoAudio(true);

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (grabacionCanceladaRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (evento) => {
          if (evento.data && evento.data.size > 0) {
            chunksRef.current.push(evento.data);
          }
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch {
        // Fallback limpio sin hardware de micrófono (temporizador en curso)
      }
    }
  }

  function cancelarGrabacionAudio() {
    grabacionCanceladaRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    detenerStream();
    setGrabandoAudio(false);
    setSegundosGrabacion(0);
  }

  function enviarGrabacionAudio() {
    const duracion = Math.max(1, segundosGrabacion);
    const idHilo = hiloActual.id;
    const recorder = mediaRecorderRef.current;
    setGrabandoAudio(false);
    setSegundosGrabacion(0);

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        let url = null;
        if (
          chunksRef.current.length > 0 &&
          typeof Blob !== 'undefined' &&
          typeof URL !== 'undefined' &&
          typeof URL.createObjectURL === 'function'
        ) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          url = URL.createObjectURL(blob);
        }
        chunksRef.current = [];
        detenerStream();
        registrarNotaVoz(idHilo, duracion, url);
      };
      mediaRecorderRef.current = null;
      recorder.stop();
      return;
    }

    mediaRecorderRef.current = null;
    chunksRef.current = [];
    detenerStream();
    registrarNotaVoz(idHilo, duracion, null);
  }

  function alternarReproduccionAudio(msg) {
    if (playTimerRef.current) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }

    if (reproduciendoId === msg.id) {
      setReproduciendoId(null);
      return;
    }

    setReproduciendoId(msg.id);
    const duracionMs = Math.max(1, msg.durationSec || 4) * 1000;

    if (msg.audioUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(msg.audioUrl);
        audioPlayerRef.current = audio;
        audio.onended = () => setReproduciendoId(null);
        audio.onerror = () => setReproduciendoId(null);
        const promesa = audio.play();
        if (promesa && typeof promesa.catch === 'function') {
          promesa.catch(() => {
            playTimerRef.current = window.setTimeout(() => setReproduciendoId(null), duracionMs);
          });
        }
        return;
      } catch {
        // Fallback a temporizador visual
      }
    }

    playTimerRef.current = window.setTimeout(() => setReproduciendoId(null), duracionMs);
  }

  const hayTexto = texto.trim().length > 0;

  function renderListaConversaciones({ movil = false } = {}) {
    return (
      <div className={movil ? 'divide-y divide-[#DEDDD3]' : 'divide-y divide-line flex-1'}>
        {listaVisibleIds.map((id) => {
          const item = hilos[id];
          const activo = !movil && id === hiloActual.id;
          const ultimo = item.msgs[item.msgs.length - 1]?.text || '';
          return (
            <div
              key={id}
              className={`group flex items-stretch transition-colors ${
                movil
                  ? 'hover:bg-[#F5F3ED]'
                  : activo
                    ? 'bg-paper'
                    : 'hover:bg-paper/60'
              }`}
            >
              <button
                type="button"
                onClick={() => abrirHilo(id)}
                className={
                  movil
                    ? 'flex-1 min-w-0 pl-3.5 pr-2 py-3 flex items-center justify-between gap-3 text-left cursor-pointer'
                    : 'flex-1 min-w-0 pl-4 pr-2 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer'
                }
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="relative shrink-0">
                    <span
                      className={`${
                        movil ? 'w-11 h-11' : 'w-10 h-10'
                      } rounded-full flex items-center justify-center font-bold text-xs ${
                        id === 'equipo'
                          ? movil
                            ? 'bg-[#252520] text-[#FAF9F5]'
                            : 'bg-ink text-surface'
                          : movil
                            ? 'bg-[#E6E2D6] text-[#252520]'
                            : 'bg-[#E6E2D6] text-ink'
                      }`}
                    >
                      {item.initials}
                    </span>
                    <span
                      className={`absolute bottom-0 right-0 rounded-full border-2 ${
                        movil
                          ? `w-3 h-3 border-[#FAF9F5] ${item.online ? 'bg-[#45624A]' : 'bg-[#A8A69B]'}`
                          : `w-2.5 h-2.5 border-surface ${item.online ? 'bg-olive' : 'bg-[#A8A69B]'}`
                      }`}
                    />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={
                        movil
                          ? 'font-bold text-sm text-[#252520] truncate'
                          : 'font-bold text-xs text-ink truncate'
                      }
                    >
                      {item.title}
                    </div>
                    <div
                      className={
                        movil
                          ? 'text-xs text-[#6B6B62] truncate flex items-center gap-1 mt-0.5'
                          : 'text-[11px] text-muted truncate flex items-center gap-1 mt-0.5'
                      }
                    >
                      {item.readCheck ? (
                        <span
                          className={movil ? 'text-[#45624A] font-bold' : 'text-olive font-bold'}
                          aria-hidden="true"
                        >
                          ✓✓
                        </span>
                      ) : null}
                      <span className="truncate">{ultimo}</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={
                      movil
                        ? `text-[11px] ${item.unread ? 'text-[#45624A] font-bold' : 'text-[#6B6B62]'}`
                        : `text-[10px] ${item.unread ? 'text-olive font-bold' : 'text-muted'}`
                    }
                  >
                    {item.time}
                  </span>
                  {item.unread ? (
                    <span
                      className={
                        movil
                          ? 'w-5 h-5 rounded-full bg-[#45624A] text-[#FAF9F5] text-[10px] font-bold flex items-center justify-center'
                          : 'w-4 h-4 rounded-full bg-olive text-surface text-[10px] font-bold flex items-center justify-center'
                      }
                    >
                      {item.unread}
                    </span>
                  ) : null}
                </div>
              </button>

              <button
                type="button"
                onClick={() => alternarFijado(id)}
                aria-label={item.pinned ? 'Desfijar conversación' : 'Fijar conversación'}
                aria-pressed={Boolean(item.pinned)}
                title={item.pinned ? `Desfijar ${item.title}` : `Fijar ${item.title}`}
                className={`shrink-0 px-2.5 flex items-center justify-center cursor-pointer transition-opacity ${
                  item.pinned
                    ? movil
                      ? 'text-[#A52D23] opacity-100'
                      : 'text-accent opacity-100'
                    : movil
                      ? 'text-[#6B6B62] opacity-65 group-hover:opacity-100 focus:opacity-100 hover:text-[#252520]'
                      : 'text-muted opacity-55 group-hover:opacity-100 focus:opacity-100 hover:text-ink'
                }`}
              >
                <IconoPinWabiSabi fijado={Boolean(item.pinned)} className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    );
  }

  function renderMensajesHilo({ movil = false } = {}) {
    return (
      <div
        className={
          movil
            ? 'space-y-2.5 min-h-[36dvh] max-h-[52dvh] overflow-y-auto text-xs py-1'
            : 'flex-1 overflow-y-auto p-5 space-y-2.5 bg-paper/60 text-xs'
        }
      >
        {hiloActual.msgs.map((m) => {
          const esVoz = m.type === 'audio' || m.text?.startsWith('🎙');
          const duracion = m.durationSec || 5;
          const reproduciendo = reproduciendoId === m.id;
          return (
            <div
              key={m.id}
              className={`${movil ? 'p-3 rounded-2xl max-w-[82%]' : 'p-3 rounded-xl max-w-[75%]'} ${
                m.self
                  ? movil
                    ? 'bg-[#252520] text-[#FAF9F5] ml-auto'
                    : 'bg-ink text-surface ml-auto'
                  : movil
                    ? 'bg-[#FAF9F5] border border-[#DEDDD3] text-[#252520] mr-auto'
                    : 'bg-surface border border-line text-ink mr-auto'
              }`}
            >
              {esVoz ? (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => alternarReproduccionAudio(m)}
                    aria-label={reproduciendo ? 'Pausar nota de voz' : 'Reproducir nota de voz'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      m.self
                        ? 'bg-surface/15 text-surface hover:bg-surface/25'
                        : 'bg-ink text-surface hover:bg-[#3A3A32]'
                    }`}
                  >
                    {reproduciendo ? (
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <rect x="6" y="5" width="4" height="14" rx="1" />
                        <rect x="14" y="5" width="4" height="14" rx="1" />
                      </svg>
                    ) : (
                      <svg className="w-3.5 h-3.5 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    )}
                  </button>
                  <OndaAudioSvg reproduciendo={reproduciendo} />
                  <span className="sem-tabular text-[11px] opacity-80 shrink-0">
                    {formatearDuracion(duracion)}
                  </span>
                </div>
              ) : (
                m.text
              )}
            </div>
          );
        })}
      </div>
    );
  }

  function renderCompositor({ movil = false } = {}) {
    const idCampo = movil ? inputMovilId : 'wchat-input';

    if (grabandoAudio) {
      return (
        <div
          role="status"
          aria-live="polite"
          className={
            movil
              ? 'p-3 rounded-full border border-[#DEDDD3] bg-[#FAF9F5] flex items-center justify-between gap-3'
              : 'p-3.5 border-t border-line bg-surface flex items-center justify-between gap-3'
          }
        >
          <div className="flex items-center gap-2.5 min-w-0 pl-1">
            <span className="w-2.5 h-2.5 rounded-full bg-accent animate-pulse shrink-0" aria-hidden="true" />
            <span className="sem-tabular text-xs font-semibold text-ink">
              ● Grabando audio {formatearDuracion(segundosGrabacion)}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cancelarGrabacionAudio}
              aria-label="Cancelar grabación de audio"
              className="w-9 h-9 rounded-full border border-line bg-paper hover:border-ink text-muted hover:text-ink flex items-center justify-center cursor-pointer transition-colors"
            >
              ✕
            </button>
            <button
              type="button"
              onClick={enviarGrabacionAudio}
              aria-label="Enviar audio"
              className="w-9 h-9 rounded-full bg-accent hover:bg-[#8E251C] text-surface flex items-center justify-center cursor-pointer transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </div>
        </div>
      );
    }

    return (
      <form
        onSubmit={enviarTexto}
        className={
          movil
            ? 'flex items-center gap-2 pt-1'
            : 'p-3.5 border-t border-line bg-surface flex items-center gap-2'
        }
      >
        <div
          className={
            movil
              ? 'flex-1 flex items-center rounded-full border border-[#DEDDD3] bg-[#FAF9F5] pl-4 pr-1.5 py-1 focus-within:border-[#252520]'
              : 'flex-1 flex items-center rounded-full border border-line bg-paper pl-4 pr-1.5 py-1 focus-within:border-ink'
          }
        >
          <label htmlFor={idCampo} className="sr-only">
            {tf('entrenador.chat.placeholder')}
          </label>
          <input
            id={idCampo}
            type="text"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={movil ? (esEn ? 'Message...' : 'Mensaje...') : 'Escribe un mensaje...'}
            className={`flex-1 bg-transparent text-sm focus:outline-none ${
              movil ? 'text-[#252520] min-h-[36px] py-1' : 'text-ink py-1.5'
            }`}
          />
          {!hayTexto ? (
            <button
              type="button"
              onClick={iniciarGrabacionAudio}
              aria-label="Grabar nota de voz"
              className="w-9 h-9 rounded-full bg-[#252520] hover:bg-[#3A3A32] text-[#FAF9F5] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <rect x="9" y="2" width="6" height="11" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
              </svg>
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Enviar mensaje"
              className="w-9 h-9 rounded-full bg-[#A52D23] hover:bg-[#8E251C] text-[#FAF9F5] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          )}
        </div>
      </form>
    );
  }

  if (esModoPiso) {
    if (!hiloMovilAbierto) {
      return (
        <div className="view-fade space-y-3">
          <div>
            <p className="meta-label">
              {esGym
                ? esEn
                  ? 'Internal floor communication'
                  : 'Comunicación interna en sala'
                : esEn
                  ? 'Direct communication with your clients'
                  : 'Comunicación directa con tus clientes'}
            </p>
            <h1 className="font-serif text-[26px] leading-tight text-[#252520] mt-0.5">Chats</h1>
          </div>

          <div className="rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] divide-y divide-[#DEDDD3] overflow-hidden">
            {renderListaConversaciones({ movil: true })}
          </div>
        </div>
      );
    }

    return (
      <div className="view-fade space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#DEDDD3]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={volverAListaMovil}
              aria-label={esEn ? 'Back to chats' : 'Volver a chats'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#252520] hover:bg-[#FAF9F5] min-h-[36px] shrink-0 cursor-pointer"
            >
              <span aria-hidden="true">←</span>
              <span>{esEn ? 'Back' : 'Volver'}</span>
            </button>
            <span className="w-9 h-9 rounded-full bg-[#252520] text-[#FAF9F5] flex items-center justify-center text-xs font-bold shrink-0">
              {hiloActual.initials}
            </span>
            <div className="min-w-0">
              <h1
                style={{ fontFamily: 'var(--sem-font-sans)', fontWeight: 600 }}
                className="text-sm text-[#252520] truncate"
              >
                {hiloActual.title}
              </h1>
              <div className="text-[11px] text-[#45624A]">{hiloActual.status}</div>
            </div>
          </div>
        </div>

        {renderMensajesHilo({ movil: true })}

        {renderCompositor({ movil: true })}
      </div>
    );
  }

  return (
    <div className="view-fade space-y-6">
      <div>
        <p className="meta-label">
          {esGym
            ? 'Comunicación interna en sala (Gimnasio)'
            : 'Comunicación directa con tus clientes y soporte SEM'}
        </p>
        <h1 className="h1-editorial text-ink mt-1">Chats</h1>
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

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        {/* Izquierda: Lista de conversaciones */}
        <TarjetaWashi className="md:col-span-4 !p-0 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-line bg-paper text-xs font-semibold text-muted uppercase tracking-wider">
            Conversaciones
          </div>
          {renderListaConversaciones({ movil: false })}
        </TarjetaWashi>

        {/* Derecha: Conversación activa */}
        <TarjetaWashi className="md:col-span-8 !p-0 flex flex-col min-h-[460px] max-h-[600px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between bg-surface">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-full bg-ink text-surface flex items-center justify-center text-xs font-bold shrink-0">
                {hiloActual.initials}
              </span>
              <div className="min-w-0">
                <div className="font-semibold text-sm text-ink truncate">{hiloActual.title}</div>
                <div className="text-[11px] text-olive">{hiloActual.status}</div>
              </div>
            </div>
          </div>

          {renderMensajesHilo({ movil: false })}

          {renderCompositor({ movil: false })}
        </TarjetaWashi>
      </div>
    </div>
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  escanearQrEntrada,
  registrarEntradaCedula,
  registrarEntradaEscanerEntrenador,
} from '../../servicios/operacionServicio.js';
import {
  crearClienteEntrenador,
  listarClientesEntrenador,
  registrarSelloLlamadoFifo,
} from '../../servicios/rutinasServicio.js';
import { EscanerQrCamara } from '../qr/EscanerQrCamara.jsx';
import { ModalAccesible } from '../ui/ModalAccesible.jsx';
import { ModalQrPwaCliente } from './ModalQrPwaCliente.jsx';

export const CATALOGO_TESTS_FISICOS = Object.freeze([
  { id: 'parq', title: 'PAR-Q / Anamnesis', sub: 'Aptitud física, 7 preguntas y padecimientos' },
  { id: 'vitales', title: 'Signos vitales basales', sub: 'FC reposo (lpm) y Presión arterial (ACSM)' },
  {
    id: 'antro',
    title: 'Medidas antropométricas',
    sub: '24 longitudes y perímetros de pies a cabeza (cm)',
  },
  { id: 'comp', title: 'Composición corporal', sub: 'Bioimpedancia / InBody (lb, %, TMB)' },
  { id: 'imc', title: 'IMC e índice cintura-cadera', sub: 'Cálculo automático IMC e ICC' },
  { id: 'postural', title: 'Evaluación postural', sub: '5 puntos de la cadena cinética (NASM)' },
  {
    id: 'movilidad',
    title: 'Test de movilidad',
    sub: 'Sit and Reach, Thomas, Apley, overhead squat',
  },
  { id: 'fuerza', title: 'Test de fuerza', sub: '1RM directo o estimado desde 5RM (Epley)' },
  {
    id: 'resistencia',
    title: 'Test de resistencia muscular',
    sub: 'Push-ups, dominadas, plancha',
  },
  { id: 'cardio', title: 'Test cardiovascular', sub: 'Cooper (VO2max) y Ruffier-Dickson' },
  { id: 'potencia', title: 'Test de potencia', sub: 'Sargent Jump y Broad Jump' },
  { id: 'estabilidad', title: 'Test de estabilidad', sub: 'FMS (/21), Sorensen, Side Plank' },
  {
    id: 'equilibrio',
    title: 'Test de equilibrio y propiocepción',
    sub: 'Sentadilla unipodal, BESS, Y-Balance (NASM/NSCA)',
  },
  {
    id: 'agilidad',
    title: 'Test de agilidad y velocidad',
    sub: 'T-Test y Pro-Agility 5-10-5 (NSCA)',
  },
]);

export const ETIQUETAS_ANTRO_24 = Object.freeze([
  'Largo del pie (talón a punta)',
  'Pie',
  'Densidad del tobillo',
  'De abajo del tobillo a arriba de la rodilla',
  'Densidad de la pantorrilla',
  'Densidad de la rodilla',
  'De arriba de la rodilla a la pelvis',
  'Densidad del muslo',
  'Densidad del glúteo',
  'Densidad de la cadera',
  'Densidad del abdomen',
  'De la pelvis a la clavícula',
  'Densidad del pecho',
  'Hombros (perímetro torácico superior)',
  'Espalda / Ancho de hombros',
  'Mano (muñeca a punta dedo medio)',
  'Densidad de la muñeca',
  'Del codo a la muñeca',
  'Densidad del antebrazo',
  'Densidad del bíceps sin flexionar',
  'Densidad del bíceps flexionado',
  'Del hombro al codo',
  'De la clavícula a la barbilla',
  'Densidad del cuello',
]);

const CAMPOS_BIOIMPEDANCIA = Object.freeze([
  { id: 'peso', label: 'Peso total (lb)', step: '0.1' },
  { id: 'grasa', label: 'Grasa corporal (%)', step: '0.1' },
  { id: 'muscEsq', label: 'Masa musculoesquelética (lb)', step: '0.1' },
  { id: 'muscTot', label: 'Masa muscular total (lb)', step: '0.1' },
  { id: 'osea', label: 'Masa ósea (lb)', step: '0.1' },
  { id: 'agua', label: 'Agua corporal (%)', step: '0.1' },
  { id: 'proteinas', label: 'Proteínas (%)', step: '0.1' },
  { id: 'visceral', label: 'Grasa visceral (nivel)', step: '1' },
  { id: 'tmb', label: 'Tasa metabólica basal · TMB (kcal/día)', step: '1' },
]);

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EntrenadorWebContexto = createContext(null);

const NOOP = () => {};

const CONTEXTO_FALLBACK = Object.freeze({
  enProveedor: false,
  workspaceTipo: 'personal',
  setWorkspaceTipo: NOOP,
  estadoTurno: 'on_shift',
  setEstadoTurno: NOOP,
  abrirModalAgregarUsuario: NOOP,
  abrirModalCambiarEntorno: NOOP,
  abrirModalCorteSemanal: NOOP,
  abrirModalQrPwa: NOOP,
  abrirModalQrAsistencia: NOOP,
  mostrarToast: NOOP,
  mostrarMicroSello: NOOP,
  conteos: { queue: 0, inbox: 0, chat: 0 },
  actualizarConteos: NOOP,
});

function generarSlugUsuario(nombre) {
  const limpio = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `${limpio || 'nuevo.usuario'}@sem.fit`;
}

function generarContrasena(nombre) {
  const iniciales =
    String(nombre || 'SEM')
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'SM';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SEM-${num}-${iniciales}`;
}

export function EntrenadorWebProveedor({
  children,
  onClienteCreado,
  modo = 'estudio',
  onCambiarModo,
}) {
  const sesion = useSesionOpcional();
  const { idioma } = useI18n();
  const esModoPiso = modo === 'piso';
  const esEn = idioma === 'en';

  const tipoInicial = useMemo(() => {
    const rol = String(sesion?.rolActual || '').toUpperCase();
    if (rol === 'TRAINER' || rol === 'ENTRENADOR') {
      return sesion?.entornoActivo?.tenantType === 'independent' ? 'personal' : 'gym';
    }
    return 'personal';
  }, [sesion?.rolActual, sesion?.entornoActivo?.tenantType]);

  const [workspaceTipo, setWorkspaceTipo] = useState(tipoInicial);
  const [estadoTurno, setEstadoTurno] = useState('on_shift');

  useEffect(() => {
    if (!sesion?.entornoActivo?.tenantId) return;
    setWorkspaceTipo(tipoInicial);
  }, [sesion?.entornoActivo?.tenantId, tipoInicial]);
  const [modalAbierto, setModalAbierto] = useState(null); // 'workspace' | 'add-client' | 'digest' | 'qr-pwa' | null
  const [conteos, setConteos] = useState({ queue: 0, inbox: 0, chat: 1 });

  // Toast
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimerRef = useRef(null);

  // Micro-sello bar
  const [microSelloData, setMicroSelloData] = useState(null);
  const microSelloTimerRef = useRef(null);

  // Workspace selector state
  const [pendingWorkspaceTipo, setPendingWorkspaceTipo] = useState(workspaceTipo);
  const [pendingEntornoId, setPendingEntornoId] = useState(null);

  // Add client form state
  const [modoAlta, setModoAlta] = useState('fast'); // 'fast' | 'full'
  const [ncNombre, setNcNombre] = useState('');
  const [ncCedula, setNcCedula] = useState('');
  const [ncSexo, setNcSexo] = useState('Femenino');
  const [ncEdad, setNcEdad] = useState('');
  const [ncAltura, setNcAltura] = useState('');
  const [ncPeso, setNcPeso] = useState('');
  const [ncContacto, setNcContacto] = useState('');
  const [ncNivel, setNcNivel] = useState('Principiante');
  const [ncFrecuencia, setNcFrecuencia] = useState('3 días / semana');
  const [ncObjetivo, setNcObjetivo] = useState('');
  const [testsSeleccionados, setTestsSeleccionados] = useState(
    () => new Set(['parq', 'antro', 'movilidad']),
  );
  const [antroValores, setAntroValores] = useState({});
  const [bioValores, setBioValores] = useState({});
  const [ncPadecimientos, setNcPadecimientos] = useState('');
  const [ncUsuario, setNcUsuario] = useState('nuevo.usuario@sem.fit');
  const [usuarioEditadoManual, setUsuarioEditadoManual] = useState(false);
  const [ncPassword, setNcPassword] = useState(() => generarContrasena('SEM'));
  const [ncModalidad, setNcModalidad] = useState('Presencial privado');
  const [ncMonto, setNcMonto] = useState('₡35,000');
  const [ncEstadoPago, setNcEstadoPago] = useState('Al día');
  const [enviandoAlta, setEnviandoAlta] = useState(false);
  const [errorAlta, setErrorAlta] = useState('');

  // QR PWA modal data
  const [qrPwaCliente, setQrPwaCliente] = useState(null);
  const [errorQrModal, setErrorQrModal] = useState(null);
  const [procesandoQr, setProcesandoQr] = useState(false);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (microSelloTimerRef.current) window.clearTimeout(microSelloTimerRef.current);
    };
  }, []);

  const mostrarToast = useCallback((mensaje) => {
    if (!mensaje) return;
    setToastMsg(mensaje);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const mostrarMicroSello = useCallback(
    ({ clientName, callId = null, onSeal = null } = {}) => {
      if (microSelloTimerRef.current) window.clearTimeout(microSelloTimerRef.current);
      setMicroSelloData({
        clientName: clientName || 'Cliente en sala',
        callId,
        onSeal,
      });
      microSelloTimerRef.current = window.setTimeout(() => {
        setMicroSelloData(null);
      }, 6000);
    },
    [],
  );

  const actualizarConteos = useCallback((parcial) => {
    if (!parcial || typeof parcial !== 'object') return;
    setConteos((prev) => {
      const next = { ...prev, ...parcial };
      if (next.queue === prev.queue && next.inbox === prev.inbox && next.chat === prev.chat) {
        return prev;
      }
      return next;
    });
  }, []);

  const abrirModalCambiarEntorno = useCallback(() => {
    setPendingWorkspaceTipo(workspaceTipo);
    setPendingEntornoId(
      sesion?.entornoActivo
        ? `${sesion.entornoActivo.tenantId || ''}::${sesion.entornoActivo.branchId || ''}`
        : null,
    );
    setModalAbierto('workspace');
  }, [workspaceTipo, sesion?.entornoActivo]);

  const abrirModalAgregarUsuario = useCallback(() => {
    setModoAlta('fast');
    setNcNombre('');
    setNcCedula('');
    setNcSexo('Femenino');
    setNcEdad('');
    setNcAltura('');
    setNcPeso('');
    setNcContacto('');
    setNcNivel('Principiante');
    setNcFrecuencia('3 días / semana');
    setNcObjetivo('');
    setTestsSeleccionados(new Set(['parq', 'antro', 'movilidad']));
    setAntroValores({});
    setBioValores({});
    setNcPadecimientos('');
    setUsuarioEditadoManual(false);
    setNcUsuario('nuevo.usuario@sem.fit');
    setNcPassword(generarContrasena('SEM'));
    setNcModalidad('Presencial privado');
    setNcMonto('₡35,000');
    setNcEstadoPago('Al día');
    setModalAbierto('add-client');
  }, []);

  const abrirModalCorteSemanal = useCallback(() => {
    setModalAbierto('digest');
  }, []);

  const abrirModalQrAsistencia = useCallback(() => {
    setErrorQrModal(null);
    setModalAbierto('qr-attendance');
  }, []);

  const abrirModalQrPwa = useCallback((cliente) => {
    const nombre = cliente?.name || cliente?.fullName || 'Cliente SEM';
    const iniciales =
      nombre
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'SM';
    const username = cliente?.username || generarSlugUsuario(nombre);
    const password = cliente?.password || `SEM-4821-${iniciales}`;
    setQrPwaCliente({
      id: cliente?.id,
      name: nombre,
      username,
      password,
      activationToken: cliente?.activationToken,
      inviteToken: cliente?.inviteToken,
    });
    setModalAbierto('qr-pwa');
  }, []);

  async function aplicarCambioEntorno() {
    if (pendingEntornoId && sesion?.entornos?.length > 1 && sesion?.seleccionarEntorno) {
      const [tenantId, branchId] = pendingEntornoId.split('::');
      const elegido = sesion.entornos.find(
        (e) => `${e.tenantId || ''}::${e.branchId || ''}` === pendingEntornoId,
      );
      await sesion
        .seleccionarEntorno({ tenantId, branchId: branchId || undefined })
        .catch(() => {});
      const rol = String(elegido?.role || '').toUpperCase();
      const esPersonal =
        rol === 'INDEPENDENT_TRAINER' ||
        rol === 'ENTRENADOR_INDEPENDIENTE' ||
        elegido?.tenantType === 'independent';
      const nuevoTipo = esPersonal ? 'personal' : 'gym';
      setWorkspaceTipo(nuevoTipo);
      setModalAbierto(null);
      mostrarToast(
        nuevoTipo === 'personal'
          ? 'Entorno: Entrenador Individual (+ Usuario y Pagos visibles).'
          : 'Entorno: Gimnasio Empresa (accesos individuales ocultos).',
      );
      return;
    }

    setWorkspaceTipo(pendingWorkspaceTipo);
    setModalAbierto(null);
    mostrarToast(
      pendingWorkspaceTipo === 'personal'
        ? 'Entorno: Entrenador Individual (+ Usuario y Pagos visibles).'
        : 'Entorno: Gimnasio Empresa (accesos individuales ocultos).',
    );
  }

  function alternarTest(id) {
    setTestsSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function simularOcrInBody() {
    setBioValores({
      peso: '158.4',
      grasa: '19.8',
      muscEsq: '74.2',
      muscTot: '120.5',
      osea: '6.8',
      agua: '58.4',
      proteinas: '16.9',
      visceral: '6',
      tmb: '1740',
    });
    mostrarToast('Datos de bioimpedancia pre-rellenados por IA.');
  }

  async function manejarCrearUsuario(evento) {
    evento.preventDefault();
    if (!ncNombre.trim()) return;
    setEnviandoAlta(true);
    const nombreLimpio = ncNombre.trim();
    const chosenTests = CATALOGO_TESTS_FISICOS.filter((t) => testsSeleccionados.has(t.id)).map(
      (t) => t.id,
    );
    const anthroDetails = ETIQUETAS_ANTRO_24.map((lbl, idx) =>
      antroValores[idx] ? { label: lbl, value: `${antroValores[idx]} cm` } : null,
    ).filter(Boolean);

    const payload = {
      fullName: nombreLimpio,
      cedula: ncCedula.trim() || undefined,
      sex: ncSexo,
      age: ncEdad ? Number(ncEdad) : undefined,
      heightCm: ncAltura ? Number(ncAltura) : undefined,
      weightLb: ncPeso ? Number(ncPeso) : undefined,
      contact: ncContacto.trim() || undefined,
      level: ncNivel,
      frequency: ncFrecuencia,
      primaryGoal: ncObjetivo.trim() || 'Acondicionamiento general',
      assignedTests: chosenTests,
      anthropometry: anthroDetails,
      bioimpedance: bioValores,
      healthNotes: ncPadecimientos.trim() || undefined,
      username: ncUsuario.trim(),
      temporaryPassword: ncPassword,
      modality: ncModalidad,
      monthlyAmount: ncMonto,
      paymentStatus: ncEstadoPago,
    };

    setErrorAlta('');
    try {
      const resp = await crearClienteEntrenador(payload);
      const creado = resp?.dato;
      if (!creado?.id) {
        throw new Error('No se recibió confirmación del servidor al crear el usuario.');
      }
      onClienteCreado?.({ ...payload, ...creado });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sem:cliente-creado', { detail: creado }));
      }
      setModalAbierto(null);
      abrirModalQrPwa({
        id: creado.id,
        name: creado.fullName || nombreLimpio,
        username: creado.username || creado.email || payload.username,
        password: creado.temporaryPassword || creado.password || payload.temporaryPassword,
        activationToken: creado.activationToken,
      });
      mostrarToast(
        `✓ Usuario "${creado.fullName || nombreLimpio}" creado (${chosenTests.length} tests seleccionados).`,
      );
    } catch (err) {
      setErrorAlta(
        err?.mensaje || err?.message || 'No se pudo crear el usuario en el servidor. Intenta de nuevo.',
      );
    } finally {
      setEnviandoAlta(false);
    }
  }

  async function manejarGuardarMicroSello(stamp, etiqueta) {
    const callId = microSelloData?.callId;
    const onSeal = microSelloData?.onSeal;
    if (microSelloTimerRef.current) window.clearTimeout(microSelloTimerRef.current);
    setMicroSelloData(null);
    if (ES_UUID.test(String(callId || ''))) {
      await registrarSelloLlamadoFifo(callId, stamp).catch(() => {});
    }
    onSeal?.(stamp, etiqueta);
    mostrarToast(`Micro-sello: "${etiqueta}"`);
  }

  const valor = useMemo(
    () => ({
      enProveedor: true,
      workspaceTipo,
      setWorkspaceTipo,
      estadoTurno,
      setEstadoTurno,
      abrirModalAgregarUsuario,
      abrirModalCambiarEntorno,
      abrirModalCorteSemanal,
      abrirModalQrPwa,
      abrirModalQrAsistencia,
      mostrarToast,
      mostrarMicroSello,
      conteos,
      actualizarConteos,
    }),
    [
      workspaceTipo,
      estadoTurno,
      abrirModalAgregarUsuario,
      abrirModalCambiarEntorno,
      abrirModalCorteSemanal,
      abrirModalQrPwa,
      abrirModalQrAsistencia,
      mostrarToast,
      mostrarMicroSello,
      conteos,
      actualizarConteos,
    ],
  );

  const entornosReales = Array.isArray(sesion?.entornos) ? sesion.entornos : [];

  return (
    <EntrenadorWebContexto.Provider value={valor}>
      {children}

      {/* Barra flotante inferior de Micro-Sello */}
      {microSelloData ? (
        <div
          id="micro-seal-bar"
          role="status"
          aria-live="polite"
          className={
            esModoPiso
              ? 'fixed bottom-[76px] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.25rem)] max-w-[410px]'
              : 'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[94vw]'
          }
        >
          {esModoPiso ? (
            <div className="bg-[#252520] text-[#FAF9F5] p-3 rounded-xl shadow-xl space-y-2 text-xs">
              <div className="text-[11px] flex items-center justify-between gap-2">
                <span>
                  {esEn ? 'Closed · ' : 'Cerrado · '}
                  <strong>{microSelloData.clientName}</strong> —{' '}
                  {esEn ? 'Optional stamp:' : 'Sello opcional:'}
                </span>
                <button
                  type="button"
                  onClick={() => setMicroSelloData(null)}
                  aria-label={esEn ? 'Close micro-stamp' : 'Cerrar micro-sello'}
                  className="text-[#FAF9F5]/70 hover:text-[#FAF9F5] cursor-pointer px-1"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    manejarGuardarMicroSello('mastered', esEn ? '✓ Mastered' : '✓ Dominada')
                  }
                  className="py-2 px-1.5 rounded-lg bg-[#45624A] min-h-[38px] cursor-pointer"
                >
                  {esEn ? '✓ Mastered' : '✓ Dominada'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    manejarGuardarMicroSello(
                      'posture_corrected',
                      esEn ? '⚖️ Corrected' : '⚖️ Corregida',
                    )
                  }
                  className="py-2 px-1.5 rounded-lg bg-[#FAF9F5]/15 min-h-[38px] cursor-pointer"
                >
                  {esEn ? '⚖️ Corrected' : '⚖️ Corregida'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    manejarGuardarMicroSello(
                      'pain_persists',
                      esEn ? '⚠️ Discomfort' : '⚠️ Molestia',
                    )
                  }
                  className="py-2 px-1.5 rounded-lg bg-[#A52D23] min-h-[38px] cursor-pointer"
                >
                  {esEn ? '⚠️ Discomfort' : '⚠️ Molestia'}
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#252520] text-[#FAF9F5] px-5 py-3 rounded shadow-lg flex flex-wrap items-center gap-3 text-xs">
              <span>
                Consulta cerrada · <strong>{microSelloData.clientName}</strong> — Sello opcional:
              </span>
              <button
                type="button"
                onClick={() => manejarGuardarMicroSello('mastered', '✓ Técnica dominada')}
                className="px-2.5 py-1 rounded bg-[#45624A] font-semibold cursor-pointer"
              >
                ✓ Técnica dominada
              </button>
              <button
                type="button"
                onClick={() => manejarGuardarMicroSello('posture_corrected', '⚖️ Postura corregida')}
                className="px-2.5 py-1 rounded bg-[#FAF9F5]/15 font-semibold cursor-pointer"
              >
                ⚖️ Postura corregida
              </button>
              <button
                type="button"
                onClick={() => manejarGuardarMicroSello('pain_persists', '⚠️ Sigue con molestia')}
                className="px-2.5 py-1 rounded bg-[#A52D23] font-semibold cursor-pointer"
              >
                ⚠️ Sigue con molestia
              </button>
              <button
                type="button"
                onClick={() => setMicroSelloData(null)}
                aria-label="Cerrar micro-sello"
                className="ml-1 text-[#FAF9F5]/75 hover:text-[#FAF9F5] cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      ) : null}

      {/* Toast oscuro con borde izquierdo Oliva (en parte superior z-[70] para no cubrir botones de modales) */}
      {toastMsg ? (
        <div
          id="toast"
          role="status"
          aria-live="polite"
          className={
            esModoPiso
              ? 'pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-1.5rem)] max-w-[406px] bg-[#252520] text-[#FAF9F5] px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg border-l-4 border-l-[#45624A]'
              : 'pointer-events-none fixed top-4 right-4 z-[70] max-w-[380px] bg-[#252520] text-[#FAF9F5] px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg border-l-4 border-l-[#45624A]'
          }
        >
          <span>{toastMsg}</span>
        </div>
      ) : null}

      {/* Modal 1: Cambiar entorno de trabajo */}
      <ModalAccesible
        abierto={modalAbierto === 'workspace'}
        onCerrar={() => setModalAbierto(null)}
        titulo="Cambiar entorno de trabajo"
        descripcion="Arquitectura unificada · Aislamiento total"
        pie={
          <>
            <button
              type="button"
              onClick={() => setModalAbierto(null)}
              className="px-4 py-2 text-xs text-muted hover:text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={aplicarCambioEntorno}
              className="sword-ink px-5 py-2 rounded text-xs font-semibold"
            >
              Continuar →
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {entornosReales.length > 0 ? (
            <div className="space-y-2">
              <p className="meta-label">Tus entornos vinculados</p>
              {entornosReales.map((ent) => {
                const key = `${ent.tenantId || ''}::${ent.branchId || ''}`;
                const seleccionado = pendingEntornoId === key;
                const esInd =
                  String(ent.role || '').toUpperCase().includes('INDEPENDENT') ||
                  ent.tenantType === 'independent';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setPendingEntornoId(key);
                      setPendingWorkspaceTipo(esInd ? 'personal' : 'gym');
                    }}
                    className={`w-full text-left p-3.5 rounded flex items-center justify-between gap-3 cursor-pointer ${
                      seleccionado
                        ? 'border-2 border-ink bg-paper'
                        : 'border border-line bg-surface hover:border-ink/50'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-sm text-ink">
                        {ent.tenantName || ent.name || ent.slug || 'Espacio SEM'}
                      </div>
                      <div className="text-xs text-muted">
                        {ent.branchName ? `${ent.branchName} · ` : ''}
                        {esInd ? 'Entrenador Individual' : 'Gimnasio Empresa'}
                        {ent.slug ? ` · ${ent.slug}` : ''}
                      </div>
                    </div>
                    <span className={esInd ? 'stamp-terracotta shrink-0' : 'stamp-olive shrink-0'}>
                      {esInd ? 'Individual' : 'Empresa'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setPendingEntornoId(null);
                  setPendingWorkspaceTipo('personal');
                }}
                className={`w-full text-left p-4 rounded flex items-center justify-between gap-3 cursor-pointer ${
                  pendingWorkspaceTipo === 'personal' && !pendingEntornoId
                    ? 'border-2 border-ink bg-paper'
                    : 'border border-line bg-surface hover:border-ink/50'
                }`}
              >
                <div>
                  <div className="font-semibold text-sm text-ink">
                    Entrenador Individual (Base completa)
                  </div>
                  <div className="text-xs text-muted">
                    Incluye + Agregar usuario, Pagos SINPE e Importación Excel
                  </div>
                </div>
                <span className="stamp-terracotta shrink-0">Individual</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPendingEntornoId(null);
                  setPendingWorkspaceTipo('gym');
                }}
                className={`w-full text-left p-4 rounded flex items-center justify-between gap-3 cursor-pointer ${
                  pendingWorkspaceTipo === 'gym' && !pendingEntornoId
                    ? 'border-2 border-ink bg-paper'
                    : 'border border-line bg-surface hover:border-ink/50'
                }`}
              >
                <div>
                  <div className="font-semibold text-sm text-ink">
                    SEM · Sede Central (Gimnasio Empresa)
                  </div>
                  <div className="text-xs text-muted">
                    Oculta + Agregar usuario y Pagos; activa equipo en sala y QR
                  </div>
                </div>
                <span className="stamp-olive shrink-0">Empresa</span>
              </button>
            </div>
          )}

          {esModoPiso && typeof onCambiarModo === 'function' ? (
            <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
              <div className="text-xs text-muted">
                {esEn ? 'View mode' : 'Modo de vista'}
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalAbierto(null);
                  onCambiarModo('estudio');
                }}
                className="px-3.5 py-2 rounded-xl border border-line bg-paper text-xs font-semibold text-ink hover:border-ink cursor-pointer"
              >
                {esEn ? 'Switch to Desktop Studio Mode' : 'Cambiar a Modo Estudio Desktop'}
              </button>
            </div>
          ) : null}
        </div>
      </ModalAccesible>

      {/* Modal 2: Agregar Nuevo Usuario */}
      <ModalAccesible
        abierto={modalAbierto === 'add-client'}
        onCerrar={() => setModalAbierto(null)}
        titulo="Agregar Nuevo Usuario"
        descripcion="Entrenador Individual · Alta de usuario"
      >
        <form onSubmit={manejarCrearUsuario} className="space-y-4 max-h-[70dvh] overflow-y-auto pr-1">
          <div
            className="inline-flex flex-wrap items-center rounded-lg border border-line bg-paper p-1"
            role="group"
            aria-label="Modo de registro"
          >
            <button
              type="button"
              onClick={() => setModoAlta('fast')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                modoAlta === 'fast' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              ⚡ Alta rápida
            </button>
            <button
              type="button"
              onClick={() => setModoAlta('full')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                modoAlta === 'full' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              📋 Con tiempo (Mediciones completas)
            </button>
          </div>

          {/* 1. Datos generales */}
          <div className="space-y-3">
            <div className="meta-label text-accent">1. Datos generales y objetivo principal</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span>Nombre *</span>
                <input
                  required
                  type="text"
                  value={ncNombre}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNcNombre(v);
                    if (!usuarioEditadoManual) setNcUsuario(generarSlugUsuario(v));
                  }}
                  placeholder="Ej: Mariana Rojas"
                  className="w-full px-3 py-2 rounded border border-line bg-paper text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span>Cédula / ID</span>
                <input
                  type="text"
                  value={ncCedula}
                  onChange={(e) => setNcCedula(e.target.value)}
                  placeholder="1-1234-5678"
                  className="w-full px-3 py-2 rounded border border-line bg-paper font-mono text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span>Sexo</span>
                <select
                  value={ncSexo}
                  onChange={(e) => setNcSexo(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-line bg-surface text-sm"
                >
                  <option>Femenino</option>
                  <option>Masculino</option>
                  <option>Otro / Prefiero no indicar</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span>Edad</span>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={ncEdad}
                    onChange={(e) => setNcEdad(e.target.value)}
                    placeholder="28"
                    className="w-full px-2 py-2 rounded border border-line bg-paper text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span>Altura (cm)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={ncAltura}
                    onChange={(e) => setNcAltura(e.target.value)}
                    placeholder="172"
                    className="w-full px-2 py-2 rounded border border-line bg-paper text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span>Peso (lb)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={ncPeso}
                    onChange={(e) => setNcPeso(e.target.value)}
                    placeholder="154"
                    className="w-full px-2 py-2 rounded border border-line bg-paper text-sm"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span>Teléfono / Correo *</span>
                <input
                  required
                  type="text"
                  value={ncContacto}
                  onChange={(e) => setNcContacto(e.target.value)}
                  placeholder="8888-0000 / correo@ejemplo.com"
                  className="w-full px-3 py-2 rounded border border-line bg-paper text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span>Nivel</span>
                  <select
                    value={ncNivel}
                    onChange={(e) => setNcNivel(e.target.value)}
                    className="w-full px-2 py-2 rounded border border-line bg-surface text-xs"
                  >
                    <option>Principiante</option>
                    <option>Intermedio</option>
                    <option>Avanzado</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span>Frecuencia</span>
                  <select
                    value={ncFrecuencia}
                    onChange={(e) => setNcFrecuencia(e.target.value)}
                    className="w-full px-2 py-2 rounded border border-line bg-surface text-xs"
                  >
                    <option>2 días / semana</option>
                    <option>3 días / semana</option>
                    <option>4 días / semana</option>
                    <option>5 días / semana</option>
                  </select>
                </label>
              </div>
              <label className="sm:col-span-2 block space-y-1">
                <span>Objetivo principal *</span>
                <input
                  required
                  type="text"
                  value={ncObjetivo}
                  onChange={(e) => setNcObjetivo(e.target.value)}
                  placeholder="Ej: Ganar masa muscular sin sobrecargar hombro derecho..."
                  className="w-full px-3 py-2 rounded border border-ink/35 bg-surface text-sm"
                />
              </label>
            </div>
          </div>

          {/* 2. 14 tests físicos */}
          <div className="space-y-2.5 pt-3 border-t border-line">
            <div className="flex items-center justify-between gap-2">
              <div className="meta-label text-accent">
                2. Tests físicos a realizar ({CATALOGO_TESTS_FISICOS.length})
              </div>
              <span className="text-[11px] text-muted">
                {testsSeleccionados.size} seleccionados
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CATALOGO_TESTS_FISICOS.map((test) => {
                const activo = testsSeleccionados.has(test.id);
                return (
                  <button
                    key={test.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => alternarTest(test.id)}
                    className={`text-left p-2.5 rounded-lg border transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                      activo
                        ? 'border-accent bg-accent/5'
                        : 'border-line bg-surface hover:border-ink'
                    }`}
                  >
                    <div>
                      <div
                        className={`text-xs font-semibold ${activo ? 'text-accent' : 'text-ink'}`}
                      >
                        {test.title}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5 leading-snug">{test.sub}</div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-sm border shrink-0 flex items-center justify-center text-[10px] font-bold mt-0.5 ${
                        activo ? 'bg-accent border-accent text-surface' : 'border-line bg-paper'
                      }`}
                    >
                      {activo ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Mediciones completas (Con tiempo) */}
          {modoAlta === 'full' ? (
            <div className="space-y-4 pt-3 border-t border-line">
              <details open className="rounded-lg border border-line bg-paper/60 p-3.5 space-y-2.5">
                <summary className="cursor-pointer font-semibold text-xs uppercase tracking-wider text-ink select-none">
                  3A. Mediciones Antropométricas y Longitudinales (24 campos · cm)
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  {ETIQUETAS_ANTRO_24.map((lbl, idx) => (
                    <label key={lbl} className="block space-y-1">
                      <span className="text-[11px] text-ink leading-tight block">{lbl}</span>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.1"
                          value={String(antroValores[idx] ?? '')}
                          onChange={(e) =>
                            setAntroValores((prev) => ({ ...prev, [idx]: e.target.value }))
                          }
                          placeholder="—"
                          className="w-full pl-2.5 pr-8 py-1.5 rounded border border-line bg-surface font-mono text-xs"
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted">
                          cm
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </details>

              <details open className="rounded-lg border border-line bg-paper/60 p-3.5 space-y-2.5">
                <summary className="cursor-pointer font-semibold text-xs uppercase tracking-wider text-ink select-none flex items-center justify-between gap-2">
                  <span>3B. Datos de Bioimpedancia y Composición Corporal</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      simularOcrInBody();
                    }}
                    className="px-2.5 py-1 rounded border border-ink bg-surface text-[10px] font-semibold hover:bg-ink hover:text-surface cursor-pointer"
                  >
                    ✦ Simular OCR InBody
                  </button>
                </summary>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
                  {CAMPOS_BIOIMPEDANCIA.map((campo) => (
                    <label key={campo.id} className="block space-y-1">
                      <span className="text-[11px] leading-tight block">{campo.label}</span>
                      <input
                        type="number"
                        step={campo.step}
                        value={String(bioValores[campo.id] ?? '')}
                        onChange={(e) =>
                          setBioValores((prev) => ({ ...prev, [campo.id]: e.target.value }))
                        }
                        placeholder="—"
                        className="w-full px-2.5 py-1.5 rounded border border-line bg-surface font-mono text-xs"
                      />
                    </label>
                  ))}
                </div>
              </details>

              <label className="block space-y-1 text-xs">
                <span className="meta-label text-accent">
                  3C. Padecimientos, lesiones o condiciones médicas
                </span>
                <textarea
                  rows={2}
                  value={String(ncPadecimientos ?? '')}
                  onChange={(e) => setNcPadecimientos(e.target.value)}
                  placeholder="Ej: Molestia lumbar previa, rinitis, hipertensión controlada..."
                  className="w-full p-2.5 rounded border border-line bg-paper text-sm text-ink"
                />
              </label>
            </div>
          ) : null}

          {/* 4. Credenciales y membresía */}
          <div className="space-y-3 pt-3 border-t border-line">
            <div className="meta-label text-accent">
              Credenciales automáticas (Acceso PWA Cliente)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-3 rounded-lg border border-line bg-paper/70">
              <label className="block space-y-1">
                <span>Perfil / Usuario generado</span>
                <input
                  type="text"
                  value={ncUsuario}
                  onChange={(e) => {
                    setUsuarioEditadoManual(true);
                    setNcUsuario(e.target.value);
                  }}
                  className="w-full px-3 py-1.5 rounded border border-line bg-surface font-mono text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span>Contraseña generada automáticamente</span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={ncPassword}
                    className="flex-1 px-3 py-1.5 rounded border border-line bg-surface font-mono text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setNcPassword(generarContrasena(ncNombre || 'SEM'))}
                    title="Regenerar contraseña"
                    aria-label="Regenerar contraseña"
                    className="px-3 py-1.5 rounded border border-line bg-surface hover:border-ink text-xs font-semibold cursor-pointer"
                  >
                    ↻
                  </button>
                </div>
              </label>
            </div>

            <div className="meta-label text-accent">Membresía y pago inicial</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="block space-y-1">
                <span>Modalidad</span>
                <select
                  value={ncModalidad}
                  onChange={(e) => setNcModalidad(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-line bg-surface"
                >
                  <option>Presencial privado</option>
                  <option>Remoto / Virtual</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span>Monto mensual</span>
                <input
                  type="text"
                  value={ncMonto}
                  onChange={(e) => setNcMonto(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-line bg-paper font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span>Estado de pago</span>
                <select
                  value={ncEstadoPago}
                  onChange={(e) => setNcEstadoPago(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-line bg-surface"
                >
                  <option>Al día</option>
                  <option>Pendiente</option>
                </select>
              </label>
            </div>
          </div>

          {errorAlta ? (
            <p
              role="alert"
              className="rounded-xl border border-clinical-red/40 bg-clinical-red/10 px-3.5 py-2.5 text-xs font-medium text-clinical-red"
            >
              {errorAlta}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setModalAbierto(null)}
              className="px-4 py-2 text-xs text-muted hover:text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviandoAlta}
              className="sword-olive px-5 py-2.5 rounded text-xs font-semibold disabled:opacity-50"
            >
              ✓ Crear usuario y mostrar QR PWA
            </button>
          </div>
        </form>
      </ModalAccesible>

      {/* Modal 3: Corte Semanal Anónimo */}
      <ModalAccesible
        abierto={modalAbierto === 'digest'}
        onCerrar={() => setModalAbierto(null)}
        titulo="Corte Semanal Anónimo"
        descripcion="Nivel 3 · Entrega semanal anónima"
      >
        <div className="p-4 rounded bg-paper border border-line space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span>Atención valorada positivamente</span>
            <strong className="text-olive">94 %</strong>
          </div>
        </div>
      </ModalAccesible>

      {/* Modal 4: QR de Acceso a la PWA */}
      <ModalQrPwaCliente
        abierto={modalAbierto === 'qr-pwa'}
        onCerrar={() => setModalAbierto(null)}
        cliente={qrPwaCliente}
      />

      {/* Modal 5: Escáner QR de Entrada / Asistencia en sala */}
      <ModalAccesible
        abierto={modalAbierto === 'qr-attendance'}
        onCerrar={() => {
          setErrorQrModal(null);
          setModalAbierto(null);
        }}
        titulo={esEn ? 'Floor Entry / Attendance QR' : 'QR de Entrada / Asistencia'}
        descripcion={
          esEn
            ? 'Checks client into the live floor ("Training now") when reception has no scanner.'
            : 'Control de sala · Marca ingreso a sala ("Entrenando"). Distinto al QR de acceso a la PWA.'
        }
      >
        {errorQrModal ? (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-accent/40 bg-accent/10 px-3.5 py-2.5 text-xs font-medium text-accent"
          >
            {errorQrModal}
          </div>
        ) : null}
        <EscanerQrCamara
          alEscanearCodigo={async (codigo) => {
            const valor = String(codigo || '').trim();
            if (!valor || procesandoQr) return;

            setErrorQrModal(null);
            setProcesandoQr(true);
            const branchIdValido = ES_UUID.test(String(sesion?.entornoActivo?.branchId || ''))
              ? sesion.entornoActivo.branchId
              : undefined;

            const FALLBACK_SIMULACION_CEDULA = {
              'SEM-IN-VERDE-001': '1-1000-0011',
              'SEM-IN-AMBAR-002': '1-1000-0012',
              'SEM-IN-TERRACOTA-003': '1-1000-0010',
              'SEM-IN-ENTRENADOR-004': '1-1000-0011',
            };

            try {
              let respuesta = null;
              if (Object.prototype.hasOwnProperty.call(FALLBACK_SIMULACION_CEDULA, valor)) {
                const clientesResp = await listarClientesEntrenador().catch(() => null);
                const clientes = extraerListaRespuesta(clientesResp);
                let elegido = null;

                if (valor === 'SEM-IN-VERDE-001') {
                  const esVigente = (c) => {
                    const pago = String(c?.paymentStatus || '').toLowerCase();
                    const sem = String(c?.paymentSemaphore || '').toLowerCase();
                    return (
                      pago === 'up_to_date' ||
                      pago === 'paid' ||
                      pago === 'current' ||
                      sem === 'green'
                    );
                  };
                  elegido =
                    clientes.find((c) => c.nationalId === '1-1000-0011' && esVigente(c)) ||
                    clientes.find(esVigente) ||
                    clientes.find((c) => c.nationalId === '1-1000-0011') ||
                    null;
                } else if (valor === 'SEM-IN-AMBAR-002') {
                  elegido =
                    clientes.find(
                      (c) =>
                        c.nationalId === '1-1000-0012' ||
                        c.paymentStatus === 'amber_grace' ||
                        c.paymentStatus === 'in_grace' ||
                        c.paymentSemaphore === 'amber_grace',
                    ) || clientes[0];
                } else if (valor === 'SEM-IN-TERRACOTA-003') {
                  elegido =
                    clientes.find(
                      (c) =>
                        c.paymentStatus === 'overdue' ||
                        c.paymentSemaphore === 'terracotta_overdue' ||
                        c.nationalId === '1-1000-0010',
                    ) || clientes[0];
                } else {
                  elegido = clientes[0];
                }

                if (elegido && ES_UUID.test(String(elegido.id || ''))) {
                  respuesta = await registrarEntradaEscanerEntrenador({
                    clientProfileId: elegido.id,
                    branchId: branchIdValido,
                  });
                } else {
                  respuesta = await registrarEntradaCedula({
                    cedula: elegido?.nationalId || FALLBACK_SIMULACION_CEDULA[valor],
                    branchId: branchIdValido,
                  });
                }
              } else if (/^[0-9]{1,2}-?[0-9]{3,5}-?[0-9]{3,5}$/.test(valor)) {
                respuesta = await registrarEntradaCedula({
                  cedula: valor,
                  branchId: branchIdValido,
                });
              } else {
                respuesta = await escanearQrEntrada({
                  qrToken: valor,
                  branchId: branchIdValido,
                });
              }

              const dato = respuesta?.dato || respuesta || {};
              if (dato.entryGranted === false) {
                const msgRechazo =
                  dato.message ||
                  (esEn
                    ? 'Membership overdue. Entry not granted.'
                    : 'La membresía está vencida. Registra el pago o autoriza un pase por hoy.');
                setErrorQrModal(msgRechazo);
                mostrarToast(msgRechazo);
                return;
              }

              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('sem:piso-actualizado', {
                    detail: { codigo: valor, attendance: dato },
                  }),
                );
              }
              setModalAbierto(null);
              const nombreCliente = dato?.memberSummary?.fullName;
              mostrarToast(
                esEn
                  ? `Attendance QR registered (${nombreCliente || valor}).`
                  : `✓ Asistencia QR registrada (${nombreCliente || valor}).`,
              );
            } catch (err) {
              const mensajeReal =
                err?.mensaje ||
                err?.message ||
                (esEn
                  ? 'Could not register QR attendance.'
                  : 'No se pudo registrar la asistencia QR.');
              setErrorQrModal(mensajeReal);
              mostrarToast(mensajeReal);
            } finally {
              setProcesandoQr(false);
            }
          }}
        />
      </ModalAccesible>
    </EntrenadorWebContexto.Provider>
  );
}

export function useEntrenadorWebOpcional() {
  return useContext(EntrenadorWebContexto) || CONTEXTO_FALLBACK;
}

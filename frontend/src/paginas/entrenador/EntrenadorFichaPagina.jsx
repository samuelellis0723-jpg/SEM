import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { GrabadorDictadoVoz } from '../../componentes/entrenador/GrabadorDictadoVoz.jsx';
import { ModalImportarExcel } from '../../componentes/entrenador/ModalImportarExcel.jsx';
import {
  ModalInBodyCliente,
  ModalMedicionesCliente,
} from '../../componentes/entrenador/ModalInBodyYMediciones.jsx';
import { ModalQrPwaCliente } from '../../componentes/entrenador/ModalQrPwaCliente.jsx';
import { IconoCandadoWabiSabi } from '../../componentes/entrenador/SvgAnatomicoMini.jsx';
import {
  CATALOGO_14_TESTS,
  ModalAsignarTests,
  ModalTestFisicoRunner,
} from '../../componentes/entrenador/ModalTestFisicoRunner.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { solicitarApi } from '../../servicios/apiCliente.js';
import {
  aprobarMesociclo,
  crearMesocicloEntrenador,
  crearNotaPrivadaCliente,
  listarNotasPrivadasCliente,
  obtenerFichaClienteEntrenador,
} from '../../servicios/rutinasServicio.js';

const TESTS_INICIALES_DEFAULT = [
  { id: 'antro', status: 'pending', summary: '', data: {} },
  { id: 'fuerza', status: 'pending', summary: '', data: {} },
  { id: 'cardio', status: 'pending', summary: '', data: {} },
  {
    id: 'movilidad',
    status: 'done',
    summary: 'Sit & Reach: +4 cm · Overhead Squat: leve valgo',
    data: {},
  },
];

const ETIQUETA_FASE = Object.freeze({
  adaptation: 'Adaptación anatómica',
  progression: 'Progresión / Hipertrofia',
  strength_pr: 'Fuerza / PR',
  ramp_return: 'Modo Rampa',
  maintenance: 'Mantenimiento',
});

function obtenerIniciales(nombre) {
  const partes = String(nombre || 'CL')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (
    partes
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'CL'
  );
}

function mapearTestsBackend(physicalTests = []) {
  if (!Array.isArray(physicalTests) || physicalTests.length === 0) {
    return null;
  }
  const porId = new Map();
  for (const reg of physicalTests) {
    const cat = reg.testCategory || reg.test_category;
    const meta = CATALOGO_14_TESTS.find((t) => t.testCategory === cat || t.id === cat);
    if (!meta) continue;
    const results = reg.results || reg.results_json || {};
    const status = reg.status === 'pending' ? 'pending' : 'done';
    if (!porId.has(meta.id)) {
      porId.set(meta.id, {
        id: meta.id,
        status,
        summary: results.summary || (status === 'done' ? 'Evaluación registrada' : ''),
        data: results.data || {},
      });
    }
  }
  return porId.size > 0 ? Array.from(porId.values()) : null;
}

export function EntrenadorFichaPagina({ modoForzado }) {
  const { clienteId = 'cli-1', slug } = useParams();
  const navigate = useNavigate();
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';
  const contextoOutlet = useOutletContext() || {};
  const entrenadorWeb = useEntrenadorWebOpcional();
  const esModoPiso = modoForzado ? modoForzado === 'piso' : Boolean(contextoOutlet.esModoPiso);
  const { tf } = useEntrenamientoI18n();

  const nuevaNotaId = useId();
  const tituloMesoId = useId();
  const faseMesoId = useId();
  const semanasMesoId = useId();
  const objetivoMesoId = useId();

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const [fichaResp, notasResp] = await Promise.all([
        obtenerFichaClienteEntrenador(clienteId, { signal }),
        listarNotasPrivadasCliente(clienteId, { signal }).catch(() => ({ datos: [] })),
      ]);
      return {
        ficha: fichaResp?.dato || null,
        notas: Array.isArray(notasResp?.datos) ? notasResp.datos : [],
      };
    },
    { claveDependencia: clienteId },
  );

  // Notas privadas + voz + borrado
  const [notasLocales, setNotasLocales] = useState([]);
  const [notasEliminadasIds, setNotasEliminadasIds] = useState(() => new Set());
  const [textoNota, setTextoNota] = useState('');
  const [usoDictado, setUsoDictado] = useState(false);

  // Tests por realizar + modales
  const [testsAsignados, setTestsAsignados] = useState(TESTS_INICIALES_DEFAULT);
  const [testsInicializadosPara, setTestsInicializadosPara] = useState(null);
  const [testActivoId, setTestActivoId] = useState(null);
  const [modalAsignarTestsAbierto, setModalAsignarTestsAbierto] = useState(false);

  // Modales InBody, Mediciones, QR PWA, Importar Excel
  const [modalInBodyAbierto, setModalInBodyAbierto] = useState(false);
  const [modalMedicionesAbierto, setModalMedicionesAbierto] = useState(false);
  const [modalQrAbierto, setModalQrAbierto] = useState(false);
  const [modalImportarExcelAbierto, setModalImportarExcelAbierto] = useState(false);

  const [inbodyLocales, setInbodyLocales] = useState([]);
  const [padecimientosLocal, setPadecimientosLocal] = useState(null);
  const [antropometriaLocal, setAntropometriaLocal] = useState(null);
  const [notaMedicionesLocal, setNotaMedicionesLocal] = useState(null);

  // Mesociclos
  const [mesociclosLocales, setMesociclosLocales] = useState([]);
  const [estadosAprobados, setEstadosAprobados] = useState({});
  const [modalMesoAbierto, setModalMesoAbierto] = useState(false);
  const [nuevoMesoTitulo, setNuevoMesoTitulo] = useState('');
  const [nuevoMesoFase, setNuevoMesoFase] = useState('adaptation');
  const [nuevoMesoSemanas, setNuevoMesoSemanas] = useState('4');
  const [nuevoMesoObjetivo, setNuevoMesoObjetivo] = useState('');
  const [creandoMeso, setCreandoMeso] = useState(false);
  const [avisoEstado, setAvisoEstado] = useState('');

  const ficha = datos?.ficha;

  useEffect(() => {
    setNotasLocales([]);
    setNotasEliminadasIds(new Set());
    setInbodyLocales([]);
    setPadecimientosLocal(null);
    setAntropometriaLocal(null);
    setNotaMedicionesLocal(null);
    setMesociclosLocales([]);
    setEstadosAprobados({});
    setTestsInicializadosPara(null);
    setTestsAsignados(TESTS_INICIALES_DEFAULT);
    setAvisoEstado('');
  }, [clienteId]);

  useEffect(() => {
    if (!ficha || testsInicializadosPara === clienteId) return;
    const mapeados = mapearTestsBackend(ficha.physicalTests);
    if (mapeados) {
      setTestsAsignados(mapeados);
    }
    setTestsInicializadosPara(clienteId);
  }, [ficha, clienteId, testsInicializadosPara]);

  function notificar(mensaje) {
    setAvisoEstado(mensaje);
    entrenadorWeb?.mostrarToast?.(mensaje);
  }

  const notas = useMemo(() => {
    const combinadas = [
      ...notasLocales,
      ...(ficha?.privateNotes || []),
      ...(datos?.notas || []),
    ];
    const vistas = new Set();
    return combinadas.filter((n) => {
      const id = n.id || `${n.content || n.noteText || n.note_text}-${n.createdAt || n.created_at}`;
      if (notasEliminadasIds.has(id) || vistas.has(id)) return false;
      vistas.add(id);
      return true;
    });
  }, [notasLocales, ficha?.privateNotes, datos?.notas, notasEliminadasIds]);

  const registrosInbody = useMemo(
    () => [...inbodyLocales, ...(ficha?.inbodyRecords || ficha?.inbody || [])],
    [inbodyLocales, ficha?.inbodyRecords, ficha?.inbody],
  );

  const ultimoInbody = registrosInbody[0] || null;
  const ultimaAntropometria = antropometriaLocal || ficha?.anthropometry?.[0] || null;

  const mesociclos = useMemo(() => {
    const baseLista = [...mesociclosLocales, ...(ficha?.mesocycles || [])];
    return baseLista.map((m) =>
      estadosAprobados[m.id]
        ? { ...m, approvalStatus: estadosAprobados[m.id], status: estadosAprobados[m.id] }
        : m,
    );
  }, [mesociclosLocales, ficha?.mesocycles, estadosAprobados]);

  const primerMeso = mesociclos[0] || null;

  const nombreCliente =
    ficha?.client?.fullName || ficha?.fullName || tf('entrenador.ficha.titulo');
  const correoCliente = ficha?.client?.email || ficha?.email || '';
  const estadoOnboarding = String(
    ficha?.client?.onboardingState || ficha?.client?.appState || ficha?.appState || 'active',
  ).toLowerCase();
  const esDiaCero = estadoOnboarding === 'day_zero' || estadoOnboarding === 'dia_0';
  const tienePropuestaIa = mesociclos.some(
    (m) => (m.approvalStatus || m.status) === 'ai_proposal',
  );
  const tieneAprobado = mesociclos.some(
    (m) =>
      (m.approvalStatus || m.status) === 'approved_by_trainer' ||
      (m.approvalStatus || m.status) === 'approved',
  );

  const selloCabecera = tienePropuestaIa
    ? { texto: 'Propuesta de IA', oliva: false }
    : esDiaCero && !tieneAprobado
      ? { texto: 'Día 0', oliva: false }
      : { texto: 'Plan Aprobado', oliva: true };

  const metaPrincipal =
    ficha?.biomechanics?.goalText || ficha?.client?.primaryGoal || ficha?.primaryGoal || 'Fuerza y salud articular';
  const nivelCliente = ficha?.client?.level || ficha?.biomechanics?.level || 'Intermedio';
  const frecuenciaCliente = ficha?.client?.frequency || ficha?.biomechanics?.frequency || '4 días / sem';
  const experienciaCliente = ficha?.client?.experience || ficha?.biomechanics?.experience || '1–3 años';

  const banderasArticulares = useMemo(() => {
    const baseFlags = Array.isArray(ficha?.biomechanics?.jointFlags)
      ? ficha.biomechanics.jointFlags
      : Array.isArray(ficha?.medicalFlags?.jointFlags)
        ? ficha.medicalFlags.jointFlags
        : ['Hombro derecho sensible'];
    const flagsTests = testsAsignados.flatMap((t) => (Array.isArray(t.jointFlags) ? t.jointFlags : []));
    return Array.from(new Set([...baseFlags, ...flagsTests])).filter(Boolean);
  }, [ficha?.biomechanics?.jointFlags, ficha?.medicalFlags?.jointFlags, testsAsignados]);

  async function guardarNotaPrivada(evento) {
    evento.preventDefault();
    if (!textoNota.trim()) return;
    const contenido = textoNota.trim();
    const resp = await crearNotaPrivadaCliente(clienteId, contenido, {
      inputMethod: usoDictado ? 'voice_dictation' : 'text',
    }).catch(() => null);
    const creada = resp?.dato || {
      id: `nota-local-${Date.now()}`,
      content: contenido,
      createdAt: new Date().toISOString(),
    };
    setNotasLocales((prev) => [creada, ...prev]);
    setTextoNota('');
    setUsoDictado(false);
    notificar('✓ Nota guardada en el perfil del cliente.');
  }

  async function eliminarNotaPrivada(nota) {
    const id = nota.id;
    if (id && !String(id).startsWith('nota-local-')) {
      await solicitarApi(
        `/api/v1/trainer/clients/${encodeURIComponent(clienteId)}/private-notes/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ).catch(() => {});
    }
    const clave =
      id || `${nota.content || nota.noteText || nota.note_text}-${nota.createdAt || nota.created_at}`;
    setNotasEliminadasIds((prev) => {
      const next = new Set(prev);
      next.add(clave);
      return next;
    });
    setNotasLocales((prev) => prev.filter((item) => item.id !== id));
  }

  function alternarTestAsignado(metaTest) {
    setTestsAsignados((prev) => {
      const existe = prev.some((t) => t.id === metaTest.id);
      if (existe) {
        return prev.filter((t) => t.id !== metaTest.id);
      }
      return [...prev, { id: metaTest.id, status: 'pending', summary: '', data: {} }];
    });
  }

  function manejarTestGuardado(resultado) {
    setTestsAsignados((prev) => {
      const idx = prev.findIndex((t) => t.id === resultado.id);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...resultado };
        return next;
      }
      return [...prev, resultado];
    });
    notificar('✓ Resultado del test guardado en el perfil del cliente.');
  }

  async function manejarCrearMesociclo(evento) {
    evento.preventDefault();
    if (!nuevoMesoTitulo.trim()) return;
    setCreandoMeso(true);
    const payload = {
      clientProfileId: clienteId,
      clientId: clienteId,
      title: nuevoMesoTitulo.trim(),
      phase: nuevoMesoFase,
      durationWeeks: Number(nuevoMesoSemanas) || 4,
      goalText: nuevoMesoObjetivo.trim() || metaPrincipal,
    };

    try {
      const resp = await crearMesocicloEntrenador(payload).catch(() => null);
      const creado = resp?.dato || {
        id: `meso-${Date.now()}`,
        title: payload.title,
        phase: payload.phase,
        durationWeeks: payload.durationWeeks,
        approvalStatus: 'draft',
        status: 'draft',
      };
      setMesociclosLocales((prev) => [creado, ...prev]);
      setNuevoMesoTitulo('');
      setNuevoMesoObjetivo('');
      setModalMesoAbierto(false);
      notificar(`Mesociclo "${creado.title}" creado.`);
    } finally {
      setCreandoMeso(false);
    }
  }

  async function manejarAprobarMesociclo(mesoId) {
    await aprobarMesociclo(mesoId, { clientId: clienteId }).catch(() => {});
    setEstadosAprobados((prev) => ({ ...prev, [mesoId]: 'approved_by_trainer' }));
    notificar('Plan aprobado y publicado para el cliente.');
  }

  const testActivoObjeto = useMemo(
    () => testsAsignados.find((t) => t.id === testActivoId) || null,
    [testsAsignados, testActivoId],
  );

  const resumenInbody = ultimoInbody
    ? `${ultimoInbody.weightLb ?? ultimoInbody.weight_lb ?? '—'} lb · ${ultimoInbody.bodyFatPct ?? ultimoInbody.body_fat_pct ?? '—'}% grasa`
    : 'Composición, OCR IA y fotos';

  const resumenMediciones = useMemo(() => {
    if (!ultimaAntropometria) return 'Palancas, 5 tests y notas privadas';
    const count = Object.keys(ultimaAntropometria.measurementsCm || {}).length;
    return count > 0
      ? `${count} medidas (cm) y palancas registradas`
      : 'Palancas registradas · Editar mediciones';
  }, [ultimaAntropometria]);

  return (
    <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
      <div className="mx-auto w-full min-w-0 max-w-[820px] space-y-8">
        {/* Barra superior */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={`${base}/clientes`}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
          >
            ← Volver
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalQrAbierto(true)}
              title="Mostrar QR de Acceso a la PWA (distinto al QR de asistencia en sala)"
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink"
            >
              <span aria-hidden="true">📱</span>
              <span>QR de Acceso a la PWA</span>
            </button>

            <Link
              to={
                primerMeso?.id
                  ? `${base}/estudio-rutina/${encodeURIComponent(clienteId)}?mesocycleId=${encodeURIComponent(primerMeso.id)}`
                  : `${base}/estudio-rutina/${encodeURIComponent(clienteId)}`
              }
              className="inline-flex min-h-[40px] items-center rounded-xl bg-accent px-4 text-xs font-semibold text-surface transition hover:opacity-95"
            >
              Prescribir / Abrir Estudio de Rutina
            </Link>

            <span
              className={
                selloCabecera.oliva
                  ? 'stamp-olive inline-flex items-center gap-1.5 rounded-[2px] border-[1.5px] border-olive bg-olive/10 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.07em] uppercase text-olive'
                  : 'stamp-terracotta inline-flex items-center gap-1.5 rounded-[2px] border-[1.5px] border-accent bg-accent/5 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.07em] uppercase text-accent'
              }
            >
              {selloCabecera.texto}
            </span>
          </div>
        </div>

        {avisoEstado ? (
          <p
            role="status"
            className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-2.5 text-xs font-medium text-ink"
          >
            {avisoEstado}
          </p>
        ) : null}

        {/* Cabecera centrada */}
        <header className="space-y-3 text-center">
          <p className="sem-meta text-xs font-semibold text-muted">Perfil de cliente</p>
          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border-2 border-line bg-ink font-serif text-3xl text-surface">
            {obtenerIniciales(nombreCliente)}
          </div>
          <h1 className="sem-serif text-3xl text-ink">{nombreCliente}</h1>
          {banderasArticulares.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {banderasArticulares.map((flag) => (
                <span
                  key={flag}
                  className="rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-medium text-accent"
                >
                  ▲ {flag}
                </span>
              ))}
            </div>
          ) : null}
        </header>

        {/* Micro-Tarjeta Táctica en Modo Piso PWA */}
        {esModoPiso ? (
          <TarjetaWashi data-testid="micro-tarjeta-tactica" className="space-y-3 border-accent/40">
            <SelloHanko tono="acento">{tf('entrenador.ficha.microTarjetaTitulo')}</SelloHanko>
            <p className="text-sm text-ink">
              Meta: <strong>{metaPrincipal}</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              {banderasArticulares.map((flag) => (
                <SelloHanko key={flag} tono="clinico">
                  {flag}
                </SelloHanko>
              ))}
            </div>
          </TarjetaWashi>
        ) : null}

        {/* stat-grid 2x2 */}
        <div className="stat-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[
            { label: 'Objetivo principal', valor: metaPrincipal },
            { label: 'Nivel', valor: nivelCliente },
            { label: 'Frecuencia', valor: frecuenciaCliente },
            { label: 'Experiencia', valor: experienciaCliente },
          ].map((stat) => (
            <TarjetaWashi key={stat.label} as="div" className="space-y-1 p-5">
              <div className="sem-meta text-[11px] font-semibold text-olive">{stat.label}</div>
              <div className="sem-serif text-xl text-ink">{stat.valor}</div>
            </TarjetaWashi>
          ))}
        </div>

        {/* 2 Tarjetas interactivas: InBody & Mediciones */}
        <div className="stat-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TarjetaWashi
            as="button"
            type="button"
            onClick={() => setModalInBodyAbierto(true)}
            className="group flex w-full cursor-pointer items-center justify-between p-5 text-left transition-colors hover:border-ink"
          >
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-ink transition-colors group-hover:border-accent">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <rect x="4" y="3" width="16" height="18" rx="2" />
                  <path d="M8 7h8M8 12h2M14 12h2M9 17h6" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="sem-serif text-xl text-ink">InBody</div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                  <span className="truncate">{resumenInbody}</span>
                  {!ultimoInbody ? (
                    <IconoCandadoWabiSabi bloqueado className="h-3.5 w-3.5 shrink-0 text-muted" />
                  ) : null}
                </div>
              </div>
            </div>
            <span aria-hidden="true" className="text-lg text-muted group-hover:text-accent">
              →
            </span>
          </TarjetaWashi>

          <TarjetaWashi
            as="button"
            type="button"
            onClick={() => setModalMedicionesAbierto(true)}
            className="group flex w-full cursor-pointer items-center justify-between p-5 text-left transition-colors hover:border-ink"
          >
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-ink transition-colors group-hover:border-accent">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M3 12h18M7 12V8M12 12V6M17 12V8M4 17h16" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="sem-serif text-xl text-ink">Mediciones</div>
                <div className="mt-0.5 text-xs text-muted truncate">{resumenMediciones}</div>
              </div>
            </div>
            <span aria-hidden="true" className="text-lg text-muted group-hover:text-accent">
              →
            </span>
          </TarjetaWashi>
        </div>

        {/* Separador brush stroke */}
        <svg
          className="h-2 w-full text-ink"
          viewBox="0 0 800 8"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 4 Q 200 1, 450 5 T 800 4"
            stroke="currentColor"
            strokeWidth="1.2"
            fill="none"
            strokeOpacity="0.25"
          />
        </svg>

        {/* Apartado: Tests por realizar */}
        <section aria-labelledby="ficha-tests-titulo" className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="sem-meta text-[11px] font-semibold text-muted">
                Evaluación física · 14 Tests físicos táctiles · Doble clic en un test para rellenar
                sus datos
              </p>
              <h2 id="ficha-tests-titulo" className="sem-serif mt-0.5 text-2xl text-ink">
                Tests por realizar
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModalAsignarTestsAbierto(true)}
              className="sword-ink min-h-[40px] cursor-pointer rounded-xl border border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-ink hover:text-surface"
            >
              + Asignar / editar tests
            </button>
          </div>

          {testsAsignados.length === 0 ? (
            <TarjetaWashi className="p-5 text-center text-xs text-muted">
              No hay tests asignados aún. Toca <strong>+ Asignar / editar tests</strong> para añadir
              pruebas físicas.
            </TarjetaWashi>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {testsAsignados.map((at) => {
                const meta = CATALOGO_14_TESTS.find((x) => x.id === at.id) || {
                  title: at.id,
                  sub: '',
                };
                const completado = at.status === 'done';
                return (
                  <TarjetaWashi
                    key={at.id}
                    as="article"
                    onDoubleClick={() => setTestActivoId(at.id)}
                    title="Doble clic para abrir y rellenar este test"
                    className={`flex cursor-pointer flex-col justify-between gap-3 p-4 select-none transition-colors hover:border-ink ${
                      completado
                        ? 'border-l-4 border-l-olive'
                        : 'border-l-4 border-l-accent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-ink">{meta.title}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{meta.sub}</div>
                      </div>
                      <span
                        className={
                          completado
                            ? 'stamp-olive shrink-0 rounded-[2px] border-[1.5px] border-olive bg-olive/10 px-2 py-0.5 text-[10px] font-bold tracking-[0.07em] uppercase text-olive'
                            : 'stamp-terracotta shrink-0 rounded-[2px] border-[1.5px] border-accent bg-accent/5 px-2 py-0.5 text-[10px] font-bold tracking-[0.07em] uppercase text-accent'
                        }
                      >
                        {completado ? 'Completado ✓' : 'Pendiente'}
                      </span>
                    </div>

                    {at.summary ? (
                      <div className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink">
                        {at.summary}
                      </div>
                    ) : null}

                    <div className="flex items-center justify-between pt-1 text-[11px] text-muted">
                      <span>Doble clic para rellenar</span>
                      <button
                        type="button"
                        onClick={() => setTestActivoId(at.id)}
                        className="cursor-pointer font-semibold text-ink underline hover:text-accent"
                      >
                        {completado ? 'Ver / Editar' : 'Realizar test →'}
                      </button>
                    </div>
                  </TarjetaWashi>
                );
              })}
            </div>
          )}
        </section>

        {/* Notas del cliente (Privado) */}
        <TarjetaWashi data-testid="notas-privadas-entrenador" className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="sem-meta inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                <IconoCandadoWabiSabi bloqueado className="h-3.5 w-3.5" />
                <span>
                  Privado · Solo lectura del entrenador (nunca se envían a la IA ni son visibles
                  para el cliente)
                </span>
              </p>
              <h2 className="sem-serif mt-0.5 text-2xl text-ink">Notas del cliente</h2>
            </div>
            <span className="text-xs text-muted">
              {notas.length} {notas.length === 1 ? 'nota' : 'notas'}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            {notas.length > 0 ? (
              notas.map((n, idx) => {
                const texto = n.content || n.noteText || n.note_text || '';
                const fechaRaw = n.createdAt || n.created_at;
                const fecha = fechaRaw ? String(fechaRaw).slice(0, 10) : 'Hoy';
                return (
                  <div
                    key={n.id || `nota-${idx}`}
                    className="flex items-start justify-between gap-3 rounded-xl border border-line bg-paper p-3"
                  >
                    <div>
                      <div className="leading-snug text-ink">{texto}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{fecha}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => eliminarNotaPrivada(n)}
                      aria-label="Eliminar nota"
                      className="cursor-pointer px-1 text-muted hover:text-accent"
                    >
                      ✕
                    </button>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-muted">Sin notas registradas aún.</p>
            )}
          </div>

          <form onSubmit={guardarNotaPrivada} className="space-y-2.5 pt-1">
            <div className="flex flex-wrap gap-2">
              <label htmlFor={nuevaNotaId} className="sr-only">
                Escribir nota privada del cliente
              </label>
              <input
                id={nuevaNotaId}
                type="text"
                value={String(textoNota ?? '')}
                onChange={(e) => setTextoNota(e.target.value)}
                placeholder="Escribe una nota sobre el cliente (molestia, preferencia, ajuste)..."
                className="min-h-[42px] w-full min-w-0 sm:w-auto sm:flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
              />
              <button
                type="submit"
                className="sword-ink min-h-[42px] shrink-0 cursor-pointer rounded-xl border border-ink bg-surface px-4 py-2 text-xs font-semibold text-ink transition hover:bg-ink hover:text-surface"
              >
                + Guardar nota
              </button>
            </div>
            <GrabadorDictadoVoz
              mostrarFallback
              onTranscripcion={(texto) => {
                setUsoDictado(true);
                setTextoNota((prev) => (prev ? `${prev} ${texto}` : texto));
              }}
            />
          </form>
        </TarjetaWashi>

        {/* Separador brush stroke */}
        <svg
          className="h-2 w-full text-ink"
          viewBox="0 0 800 8"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 4 Q 200 1, 450 5 T 800 4"
            stroke="currentColor"
            strokeWidth="1.2"
            fill="none"
            strokeOpacity="0.25"
          />
        </svg>

        {/* Mesociclos y Prescripciones */}
        <section aria-labelledby="ficha-mesociclos-titulo" className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="sem-meta text-[11px] font-semibold text-muted">
                Periodización por fases · 4–6 semanas
              </p>
              <h2 id="ficha-mesociclos-titulo" className="sem-serif mt-0.5 text-2xl text-ink">
                Mesociclos y Prescripciones
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setModalImportarExcelAbierto(true)}
                className="sword-ink min-h-[40px] cursor-pointer rounded-xl border border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-ink hover:text-surface"
              >
                Importar Excel
              </button>
              <button
                type="button"
                onClick={() => setModalMesoAbierto(true)}
                className="sword-terracotta min-h-[40px] cursor-pointer rounded-xl border border-accent bg-accent px-4 py-2 text-xs font-semibold text-surface transition hover:border-ink hover:bg-ink"
              >
                + Nueva Prescripción
              </button>
            </div>
          </div>

          <div className="meso-grid grid grid-cols-1 gap-5 sm:grid-cols-2">
            {mesociclos.map((meso, idx) => {
              const estadoMeso = meso.approvalStatus || meso.status || 'draft';
              const esPropuestaIa = estadoMeso === 'ai_proposal';
              const aprobado =
                estadoMeso === 'approved_by_trainer' || estadoMeso === 'approved';
              const semanasTotal = Math.min(12, Math.max(1, Number(meso.durationWeeks) || 4));
              const semanas = Array.from({ length: semanasTotal }, (_, i) => i + 1);
              const activo = idx === 0 || aprobado;

              return (
                <TarjetaWashi
                  key={meso.id}
                  as="article"
                  className={`flex flex-col justify-between gap-4 p-5 ${
                    activo ? 'border-ink' : 'opacity-90'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold tracking-wide text-ink uppercase">
                        {meso.title}
                      </h3>
                      <span
                        className={
                          aprobado
                            ? 'stamp-olive shrink-0 rounded-[2px] border-[1.5px] border-olive bg-olive/10 px-2 py-0.5 text-[10px] font-bold tracking-[0.07em] uppercase text-olive'
                            : 'stamp-terracotta shrink-0 rounded-[2px] border-[1.5px] border-accent bg-accent/5 px-2 py-0.5 text-[10px] font-bold tracking-[0.07em] uppercase text-accent'
                        }
                      >
                        {aprobado ? 'Aprobado' : esPropuestaIa ? 'Propuesta IA' : 'Borrador'}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      {ETIQUETA_FASE[meso.phase] || meso.phase || 'Progresión'} · {semanasTotal}{' '}
                      semanas
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {semanas.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          navigate(
                            `${base}/estudio-rutina/${encodeURIComponent(clienteId)}?mesocycleId=${encodeURIComponent(meso.id)}&week=${w}`,
                          )
                        }
                        className={`min-h-[34px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          activo
                            ? 'bg-olive text-surface hover:bg-ink'
                            : 'border border-line bg-paper text-ink hover:border-ink'
                        }`}
                      >
                        Semana {w}
                      </button>
                    ))}
                  </div>

                  {esPropuestaIa ? (
                    <div className="border-t border-line pt-3">
                      <Boton
                        variante="oliva"
                        tamano="sm"
                        onClick={() => manejarAprobarMesociclo(meso.id)}
                      >
                        Aprobar y publicar plan
                      </Boton>
                    </div>
                  ) : null}
                </TarjetaWashi>
              );
            })}

            <button
              type="button"
              onClick={() => setModalMesoAbierto(true)}
              className="group flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface/70 p-5 text-center transition-colors hover:border-accent hover:bg-surface"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/10 text-lg font-bold text-accent transition-colors group-hover:bg-accent group-hover:text-surface">
                +
              </span>
              <div>
                <div className="text-sm font-semibold text-ink">Añadir mesociclo</div>
                <div className="mt-0.5 text-xs text-muted">Crear nueva fase (4–6 semanas)</div>
              </div>
            </button>
          </div>
        </section>

        {/* Modales */}
        <ModalQrPwaCliente
          abierto={modalQrAbierto}
          onCerrar={() => setModalQrAbierto(false)}
          cliente={{
            id: clienteId,
            fullName: nombreCliente,
            email: correoCliente,
          }}
        />

        <ModalInBodyCliente
          abierto={modalInBodyAbierto}
          onCerrar={() => setModalInBodyAbierto(false)}
          clienteId={clienteId}
          clienteNombre={nombreCliente}
          inbodyInicial={ultimoInbody}
          padecimientosInicial={
            padecimientosLocal ??
            ultimoInbody?.clinicalConditionsNote ??
            ultimoInbody?.clinical_conditions_note ??
            ''
          }
          onGuardado={(registro, padecimientos) => {
            setInbodyLocales((prev) => [registro, ...prev]);
            setPadecimientosLocal(padecimientos);
            notificar('✓ Datos de InBody guardados en el perfil.');
          }}
        />

        <ModalMedicionesCliente
          abierto={modalMedicionesAbierto}
          onCerrar={() => setModalMedicionesAbierto(false)}
          clienteId={clienteId}
          clienteNombre={nombreCliente}
          antropometriaInicial={ultimaAntropometria}
          notaPrivadaInicial={notaMedicionesLocal ?? ''}
          onGuardado={({ levers, measurementsCm, privateNote, savedRecord }) => {
            setAntropometriaLocal({
              ...savedRecord,
              measurementsCm,
              leverLowerVsUpper:
                levers.femur === 'Corto'
                  ? 'short_femur'
                  : levers.femur === 'Largo'
                    ? 'long_femur'
                    : 'balanced',
              leverArmsVsTorso:
                levers.brazos === 'Cortos'
                  ? 'short_arms'
                  : levers.brazos === 'Largos'
                    ? 'long_arms'
                    : 'balanced',
              leverNeckProfile: levers.cuello === 'Corto' ? 'short_neck' : 'balanced',
            });
            setNotaMedicionesLocal(privateNote);
            notificar(
              `✓ ${Object.keys(measurementsCm).length} mediciones antropométricas guardadas.`,
            );
          }}
        />

        <ModalTestFisicoRunner
          abierto={Boolean(testActivoId)}
          onCerrar={() => setTestActivoId(null)}
          clienteId={clienteId}
          clienteNombre={nombreCliente}
          testId={testActivoId}
          datosIniciales={testActivoObjeto?.data}
          onGuardado={manejarTestGuardado}
        />

        <ModalAsignarTests
          abierto={modalAsignarTestsAbierto}
          onCerrar={() => setModalAsignarTestsAbierto(false)}
          testsAsignados={testsAsignados}
          onToggleTest={alternarTestAsignado}
        />

        <ModalImportarExcel
          abierto={modalImportarExcelAbierto}
          onCerrar={() => setModalImportarExcelAbierto(false)}
          clienteNombre={nombreCliente}
          onImportar={() => {
            setModalImportarExcelAbierto(false);
            navigate(
              primerMeso?.id
                ? `${base}/estudio-rutina/${encodeURIComponent(clienteId)}?mesocycleId=${encodeURIComponent(primerMeso.id)}`
                : `${base}/estudio-rutina/${encodeURIComponent(clienteId)}`,
            );
          }}
        />

        <ModalAccesible
          abierto={modalMesoAbierto}
          onCerrar={() => setModalMesoAbierto(false)}
          titulo="Nueva Prescripción · Mesociclo"
          descripcion="Configura el bloque de entrenamiento para prescribirlo en el Estudio de Rutina."
        >
          <form onSubmit={manejarCrearMesociclo} className="space-y-3.5">
            <div>
              <label htmlFor={tituloMesoId} className="block text-xs font-semibold text-ink">
                Título del mesociclo
              </label>
              <input
                id={tituloMesoId}
                type="text"
                required
                value={String(nuevoMesoTitulo ?? '')}
                onChange={(e) => setNuevoMesoTitulo(e.target.value)}
                placeholder="Ej. Mesociclo 1 · Adaptación anatómica"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={faseMesoId} className="block text-xs font-semibold text-ink">
                  Fase
                </label>
                <select
                  id={faseMesoId}
                  value={String(nuevoMesoFase ?? 'adaptation')}
                  onChange={(e) => setNuevoMesoFase(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                >
                  <option value="adaptation">Adaptación</option>
                  <option value="progression">Progresión</option>
                  <option value="strength_pr">Fuerza / PR</option>
                  <option value="ramp_return">Modo Rampa</option>
                  <option value="maintenance">Mantenimiento</option>
                </select>
              </div>
              <div>
                <label htmlFor={semanasMesoId} className="block text-xs font-semibold text-ink">
                  Duración (semanas)
                </label>
                <input
                  id={semanasMesoId}
                  type="number"
                  min={1}
                  max={12}
                  value={String(nuevoMesoSemanas ?? '')}
                  onChange={(e) => setNuevoMesoSemanas(e.target.value)}
                  className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
            </div>

            <div>
              <label htmlFor={objetivoMesoId} className="block text-xs font-semibold text-ink">
                Objetivo específico
              </label>
              <input
                id={objetivoMesoId}
                type="text"
                value={String(nuevoMesoObjetivo ?? '')}
                onChange={(e) => setNuevoMesoObjetivo(e.target.value)}
                placeholder="Estabilidad escapular e hipertrofia"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Boton variante="secundario" onClick={() => setModalMesoAbierto(false)}>
                Cancelar
              </Boton>
              <Boton type="submit" variante="acento" cargando={creandoMeso}>
                Crear mesociclo
              </Boton>
            </div>
          </form>
        </ModalAccesible>
      </div>
    </EstadoVista>
  );
}

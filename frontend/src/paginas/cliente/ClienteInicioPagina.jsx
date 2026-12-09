import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useClienteUiOpcional } from '../../componentes/cliente/ClienteUiContexto.jsx';
import { ModalClienteSem } from '../../componentes/cliente/ModalClienteSem.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  obtenerInicioCliente,
  reportarAusenciaCliente,
} from '../../servicios/rutinasServicio.js';

const FASES_CICLO_I18N = Object.freeze({
  adaptation: { es: 'Adaptación', en: 'Adaptation' },
  hypertrophy: { es: 'Hipertrofia', en: 'Hypertrophy' },
  strength: { es: 'Fuerza', en: 'Strength' },
  deload: { es: 'Descarga', en: 'Deload' },
});

function traducirFaseCiclo(valor, idioma = 'es') {
  if (typeof valor !== 'string' || !valor.trim()) {
    return valor;
  }
  const clave = valor.trim().toLowerCase();
  const entrada = FASES_CICLO_I18N[clave];
  if (!entrada) {
    return valor;
  }
  return idioma === 'en' ? entrada.en : entrada.es;
}

const DIAS_HABITO = {
  es: ['L', 'M', 'X', 'J', 'V', 'S'],
  en: ['M', 'T', 'W', 'T', 'F', 'S'],
};

const DIAS_HABITO_NOMBRES = {
  es: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

export function ClienteInicioPagina() {
  const { slug } = useParams();
  const { idioma, t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const sesion = useSesionOpcional();
  const clienteUi = useClienteUiOpcional();

  const [slotCita, setSlotCita] = useState(null);
  const [vistaGrafica, setVistaGrafica] = useState('fuerza');
  const [modalAusencia, setModalAusencia] = useState(false);
  const [motivoAusencia, setMotivoAusencia] = useState('travel');
  const [diasAusencia, setDiasAusencia] = useState('3');
  const [enviandoAusencia, setEnviandoAusencia] = useState(false);

  const { estado, datos, error, recargar } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerInicioCliente({ signal });
      return resp?.dato || null;
    },
    { claveDependencia: 'client-home' },
  );

  const base = slug ? `/g/${slug}/cliente` : '/cliente';
  const rutaEntreno = `${base}/entreno`;

  // Estado Día 0 blindado: jamás muestra borradores ni propuestas de IA (`ai_proposal`).
  const esDiaCero =
    datos?.state === 'DAY_ZERO' ||
    datos?.appState === 'day_zero' ||
    datos?.appState === 'onboarding' ||
    datos?.mesocycleStatus === 'ai_proposal' ||
    datos?.mesocycleStatus === 'draft';

  const entrenadorNombre = datos?.assignedTrainer?.name || 'Coach SEM';
  const entrenadorEnSala = datos?.assignedTrainer?.onFloor !== false;
  const inicialesEntrenador =
    entrenadorNombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'SE';

  const nombreCliente = datos?.client?.fullName || sesion?.usuario?.fullName || '';
  const saludoNombre = nombreCliente
    ? `${idioma === 'en' ? 'Hi' : 'Hola'}, ${nombreCliente}`
    : tf('cliente.inicio.saludo');

  const rachaDias = Math.max(0, Number(datos?.weeklySessionsDone ?? datos?.streakDays ?? 0));
  const adherenciaPct = Number(datos?.adherencePct ?? 0);
  const sesionesCompletadas = Number(
    datos?.completedWorkouts ?? datos?.weeklySessionsDone ?? 0,
  );
  const semanaActiva = Number(datos?.activeWeek ?? 1);

  const etiquetaHoyDia =
    datos?.todayPreview?.dayLabel ||
    `${idioma === 'en' ? 'Day' : 'Día'} ${datos?.todayPreview?.dayNumber || 1}`;
  const faseCruda = datos?.phase || datos?.todayPreview?.phase || 'adaptation';
  const faseTraducida = traducirFaseCiclo(faseCruda, idioma);
  const tituloDiaCrudo = String(datos?.todayPreview?.title || '').trim();
  const enfoqueDia = String(datos?.todayPreview?.focusLabel || '').trim();
  const dayLabelLimpio = String(etiquetaHoyDia || '').trim();
  const tituloIgualADayLabel =
    !tituloDiaCrudo ||
    tituloDiaCrudo.toLowerCase() === dayLabelLimpio.toLowerCase();
  const subtituloEnfoque = !tituloIgualADayLabel
    ? tituloDiaCrudo
    : enfoqueDia ||
      (datos?.cycleGoal ? String(datos.cycleGoal).trim() : '') ||
      faseTraducida ||
      tf('cliente.inicio.saludo');
  const tarjetaHoyTitulo = subtituloEnfoque
    .toLowerCase()
    .startsWith(dayLabelLimpio.toLowerCase())
    ? subtituloEnfoque
    : `${dayLabelLimpio} · ${subtituloEnfoque}`;

  const tituloCiclo = traducirFaseCiclo(
    datos?.mesocycleTitle ||
      datos?.phase ||
      datos?.todayPreview?.phase ||
      (idioma === 'en' ? 'Cycle progress' : 'Progreso del ciclo'),
    idioma,
  );

  // Puntos dinámicos para gráfica SVG de Fuerza (4 semanas); si hay 0 o 1 sesión y sin serie real, no inventar curva
  const tieneSerieFuerzaReal =
    Array.isArray(datos?.strengthTrend) && datos.strengthTrend.length >= 2;
  const mostrarEstadoVacioFuerza = !tieneSerieFuerzaReal && sesionesCompletadas <= 1;
  const puntosFuerza = tieneSerieFuerzaReal
    ? datos.strengthTrend.slice(0, 4)
    : [
        { x: 36, y: 78 },
        { x: 118, y: 66 },
        { x: 202, y: 44 },
        { x: 288, y: 26 },
      ];

  const pathFuerza = puntosFuerza.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  const areaFuerza = `${pathFuerza} L${puntosFuerza[puntosFuerza.length - 1].x} 88 L${puntosFuerza[0].x} 88 Z`;

  // Datos dinámicos o derivados para gráfica SVG de Sesiones sincronizados con sesiones reales
  const metaSemanal = Math.max(1, Number(datos?.weeklySessionsTarget ?? 4));
  const historialCrudo =
    Array.isArray(datos?.weeklyHistory) && datos.weeklyHistory.length >= 4
      ? datos.weeklyHistory.slice(-4).map((v) => Math.max(0, Number(v) || 0))
      : [0, 0, 0, 0];
  const sumaPrevias = historialCrudo[0] + historialCrudo[1] + historialCrudo[2];
  const sesionesSemanaActual = Math.max(
    historialCrudo[3],
    Number(datos?.weeklySessionsDone ?? 0),
    sumaPrevias === 0 ? sesionesCompletadas : 0,
  );
  const barrasSesiones = [
    historialCrudo[0],
    historialCrudo[1],
    historialCrudo[2],
    sesionesSemanaActual,
  ];

  const diasSemana = DIAS_HABITO[idioma === 'en' ? 'en' : 'es'];
  const nombresDiasSemana = DIAS_HABITO_NOMBRES[idioma === 'en' ? 'en' : 'es'];

  async function manejarEnviarAusencia(evento) {
    evento.preventDefault();
    setEnviandoAusencia(true);
    try {
      await reportarAusenciaCliente({
        reasonType: motivoAusencia,
        expectedDaysOff: Number(diasAusencia) || 3,
      });
      setModalAusencia(false);
      clienteUi?.mostrarToast(
        idioma === 'en'
          ? `Notice sent to ${entrenadorNombre}`
          : `Aviso enviado a ${entrenadorNombre}`,
      );
    } catch (error) {
      clienteUi?.mostrarToast(error?.mensaje || (idioma === 'en' ? 'Could not send the absence notice.' : 'No se pudo enviar el aviso.'));
    } finally {
      setEnviandoAusencia(false);
    }
  }

  return (
    <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
      {esDiaCero ? (
        <div data-testid="cliente-estado-dia-cero" className="flex flex-col gap-4">
          <div className="pt-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">
              {idioma === 'en' ? 'Welcome to SEM' : 'Bienvenida a SEM'}
            </p>
            <h1 className="sem-serif mt-1 text-2xl font-semibold text-ink">
              {nombreCliente ? saludoNombre : tf('cliente.diaCero.titulo')}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {tf('cliente.diaCero.descripcion')}
            </p>
          </div>

          <article className="rounded-2xl border border-line bg-surface p-5">
            <span className="inline-block rounded bg-accent/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-accent">
              {tf('cliente.diaCero.sello')}
            </span>

            <h2 className="sem-serif mt-3 text-xl font-semibold text-ink">
              {datos?.assignedTrainer
                ? idioma === 'en'
                  ? `Book your session with ${entrenadorNombre}`
                  : `Reserva tu cita con ${entrenadorNombre}`
                : tf('cliente.diaCero.titulo')}
            </h2>

            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {idioma === 'en'
                ? '30 minutes for your physical tests and InBody measurements. Unhurried and adapted to your pace.'
                : '30 minutos para tus tests físicos y mediciones InBody. Sin prisa y adaptado a tu ritmo.'}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {[
                {
                  id: 'am',
                  label: idioma === 'en' ? 'Tomorrow · 8:00 a.m.' : 'Mañana · 8:00 a.m.',
                },
                {
                  id: 'pm',
                  label: idioma === 'en' ? 'Tomorrow · 5:30 p.m.' : 'Mañana · 5:30 p.m.',
                },
              ].map((slot) => {
                const seleccionado = slotCita === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    aria-pressed={seleccionado}
                    onClick={() => setSlotCita(slot.id)}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      seleccionado
                        ? 'border-olive bg-olive text-paper'
                        : 'border-line bg-paper text-ink hover:border-ink/40'
                    }`}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>

            {slotCita ? (
              <p role="status" className="mt-3 text-xs font-semibold text-olive">
                ✓ {tf('cliente.diaCero.citaSolicitada')}
              </p>
            ) : null}
          </article>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {/* 1. Saludo editorial */}
          <header className="pt-0.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">
              {t('marca.lema')}
            </p>
            <h1 className="sem-serif mt-0.5 text-2xl font-semibold text-ink">{saludoNombre}</h1>
            {datos?.cycleGoal ? (
              <p className="mt-1 text-xs text-muted">
                <strong className="text-ink">{tf('cliente.inicio.metaCiclo')}: </strong>
                {datos.cycleGoal}
              </p>
            ) : null}
          </header>

          {/* 2. Card compacta Hoy */}
          <article className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  {idioma === 'en' ? 'TODAY' : 'HOY'}
                </span>
                {datos?.rampModeActive ? (
                  <SelloHanko tono="ambar">{tf('cliente.inicio.modoRampa')}</SelloHanko>
                ) : null}
              </div>
              <p className="sem-serif mt-0.5 line-clamp-2 text-base font-semibold leading-snug text-ink">
                {tarjetaHoyTitulo}
              </p>
            </div>

            <Link
              to={rutaEntreno}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-ink px-3.5 py-2.5 text-xs font-semibold text-paper transition hover:bg-ink/90"
            >
              <span>{idioma === 'en' ? 'Go to workout' : 'Ir a entreno'}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </article>

          {/* 3. Bento Grid 2 columnas: Entrenador + Constancia */}
          <section
            aria-label={idioma === 'en' ? 'Coach and consistency' : 'Entrenador y constancia'}
            className="grid grid-cols-2 gap-3"
          >
            {/* Card Entrenador */}
            <article className="flex min-h-[168px] flex-col justify-between gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
              <div className="flex items-center justify-between gap-1">
                <div
                  aria-hidden="true"
                  className="sem-serif flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-paper"
                >
                  {inicialesEntrenador}
                </div>
                <span className="flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-olive">
                  <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-olive" />
                  <span>
                    {entrenadorEnSala
                      ? idioma === 'en'
                        ? 'On floor'
                        : 'En sala'
                      : idioma === 'en'
                        ? 'Assigned'
                        : 'Asignado'}
                  </span>
                </span>
              </div>

              <div className="min-w-0">
                <span className="block text-xs text-muted">
                  {idioma === 'en' ? 'Your trainer' : 'Tu entrenador'}
                </span>
                <strong className="mt-0.5 line-clamp-2 break-words text-[13px] font-semibold leading-snug text-ink">
                  {entrenadorNombre}
                </strong>
              </div>

              <button
                type="button"
                onClick={() => setModalAusencia(true)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-lg border border-line bg-paper px-2 py-2 text-xs font-semibold text-ink transition hover:border-ink/40"
              >
                {idioma === 'en' ? 'Report absence' : 'Avisar falta'}
              </button>
            </article>

            {/* Card Constancia */}
            <article className="flex min-h-[168px] flex-col justify-between gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-bold uppercase tracking-wider text-muted">
                  {idioma === 'en' ? 'CONSISTENCY' : 'CONSTANCIA'}
                </span>
                <span className="font-sans sem-tabular shrink-0 whitespace-nowrap text-xs font-bold text-olive">
                  {adherenciaPct}%
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-1.5">
                <span className="font-sans sem-tabular text-3xl font-bold leading-none tracking-tight text-ink">
                  {rachaDias}
                </span>
                <span className="text-xs font-medium text-muted">
                  {idioma === 'en' ? 'sessions / wk' : 'sesiones sem.'}
                </span>
              </div>

              <div className="space-y-1.5 pt-0.5">
                <ul
                  className="flex items-center justify-between gap-1"
                  aria-label={
                    idioma === 'en'
                      ? 'Weekly habit progress Monday to Saturday'
                      : 'Progreso semanal de lunes a sábado'
                  }
                >
                  {diasSemana.map((letra, idx) => {
                    const completado = idx < rachaDias;
                    const esHoy = idx === rachaDias && idx < diasSemana.length;
                    const nombreDia = nombresDiasSemana[idx] || letra;
                    const estadoDia = completado
                      ? idioma === 'en'
                        ? 'Completed'
                        : 'Completado'
                      : esHoy
                        ? idioma === 'en'
                          ? 'Next / Today'
                          : 'Siguiente / Hoy'
                        : idioma === 'en'
                          ? 'Pending'
                          : 'Pendiente';
                    return (
                      <li
                        key={`dia-${letra}-${idx}`}
                        title={`${nombreDia}: ${estadoDia}`}
                        className={`flex h-6 w-6 items-center justify-center rounded-md font-sans text-xs font-bold ${
                          completado
                            ? 'bg-olive text-paper'
                            : esHoy
                              ? 'border border-accent bg-accent/15 text-accent'
                              : 'border border-line bg-paper text-muted'
                        }`}
                      >
                        <span aria-hidden="true">{letra}</span>
                        <span className="sr-only">
                          {nombreDia}: {estadoDia}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex items-center justify-between gap-1 text-[10px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <span aria-hidden="true" className="h-2 w-2 rounded-xs bg-olive" />
                    <span>{idioma === 'en' ? 'Done' : 'Hecho'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-xs border border-accent bg-accent/20"
                    />
                    <span>{idioma === 'en' ? 'Next' : 'Siguiente'}</span>
                  </span>
                </div>
              </div>
            </article>
          </section>

          {/* 4. Card Progreso del ciclo con Gráficas SVG reales */}
          <article className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  {idioma === 'en' ? 'Your progress · Cycle' : 'Tu avance · Progreso del ciclo'}
                </span>
                <h2 className="sem-serif truncate text-base font-semibold text-ink">
                  {tituloCiclo}
                </h2>
              </div>

              <div className="flex shrink-0 rounded-lg border border-line bg-paper p-0.5">
                <button
                  type="button"
                  aria-pressed={vistaGrafica === 'fuerza'}
                  onClick={() => setVistaGrafica('fuerza')}
                  className={`min-h-[44px] cursor-pointer whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition ${
                    vistaGrafica === 'fuerza' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
                  }`}
                >
                  {idioma === 'en' ? 'Strength' : 'Fuerza'}
                </button>
                <button
                  type="button"
                  aria-pressed={vistaGrafica === 'sesiones'}
                  onClick={() => setVistaGrafica('sesiones')}
                  className={`min-h-[44px] cursor-pointer whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition ${
                    vistaGrafica === 'sesiones' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
                  }`}
                >
                  {idioma === 'en' ? 'Sessions' : 'Sesiones'}
                </button>
              </div>
            </div>

            {vistaGrafica === 'fuerza' ? (
              mostrarEstadoVacioFuerza ? (
                <div
                  data-testid="fuerza-estado-vacio"
                  className="mt-3 flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-paper/70 px-4 py-5 text-center"
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-muted"
                    aria-hidden="true"
                  >
                    <path d="M3 3v18h18" />
                    <path d="M7 15h4M13 15h5" strokeDasharray="2 2" />
                  </svg>
                  <p className="text-xs font-semibold text-ink">
                    {sesionesCompletadas === 1
                      ? idioma === 'en'
                        ? '1 session logged'
                        : '1 sesión registrada'
                      : idioma === 'en'
                        ? 'No load records yet'
                        : 'Aún sin registros de carga'}
                  </p>
                  <p className="max-w-[240px] text-[11px] leading-relaxed text-muted">
                    {sesionesCompletadas === 1
                      ? idioma === 'en'
                        ? 'Complete one more session to plot your real strength progression.'
                        : 'Completa una sesión más para graficar tu evolución real de fuerza.'
                      : idioma === 'en'
                        ? 'Complete your first workout session to see your real load progression here.'
                        : 'Completa tu primera sesión de entreno para ver aquí tu evolución real de fuerza.'}
                  </p>
                  <Link
                    to={rutaEntreno}
                    className="mt-0.5 inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink/40"
                  >
                    <span>
                      {idioma === 'en' ? 'Start first session' : 'Completar primera sesión'}
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              ) : (
                <div className="mt-3">
                  <p className="mb-1 text-xs text-muted">
                    {idioma === 'en'
                      ? 'Controlled avg. load progression'
                      : 'Carga promedio controlada'}
                  </p>
                  <svg
                    viewBox="0 0 320 112"
                    className="h-28 w-full"
                    role="img"
                    aria-label={
                      idioma === 'en'
                        ? 'Controlled strength progress chart'
                        : 'Gráfica de progreso de fuerza controlada'
                    }
                  >
                  <line
                    x1="24"
                    y1="20"
                    x2="308"
                    y2="20"
                    stroke="#DEDDD3"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <line
                    x1="24"
                    y1="54"
                    x2="308"
                    y2="54"
                    stroke="#DEDDD3"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <line x1="24" y1="88" x2="308" y2="88" stroke="#DEDDD3" strokeWidth="1" />
                  <path d={areaFuerza} fill="rgba(69,98,74,0.14)" />
                  <path
                    d={pathFuerza}
                    fill="none"
                    stroke="#45624A"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {puntosFuerza.map((pt, idx) => {
                    const esUltimo = idx === puntosFuerza.length - 1;
                    return (
                      <circle
                        key={`pt-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={esUltimo ? 5 : 4}
                        fill={esUltimo ? '#A52D23' : '#FAF9F5'}
                        stroke={esUltimo ? '#FAF9F5' : '#45624A'}
                        strokeWidth={esUltimo ? 2 : 2.2}
                      />
                    );
                  })}
                  <text x="36" y="104" textAnchor="middle" fontSize="11" fill="#69685E">
                    {idioma === 'en' ? 'Wk 1' : 'Sem 1'}
                  </text>
                  <text x="118" y="104" textAnchor="middle" fontSize="11" fill="#69685E">
                    {idioma === 'en' ? 'Wk 2' : 'Sem 2'}
                  </text>
                  <text x="202" y="104" textAnchor="middle" fontSize="11" fill="#69685E">
                    {idioma === 'en' ? 'Wk 3' : 'Sem 3'}
                  </text>
                  <text
                    x="288"
                    y="104"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#252520"
                  >
                    {idioma === 'en' ? 'Today' : 'Hoy'}
                  </text>
                </svg>
              </div>
              )
            ) : (
              <div className="mt-3">
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <span className="text-xs text-muted">
                    {idioma === 'en'
                      ? 'Completed sessions per week'
                      : 'Sesiones completadas por semana'}
                  </span>
                  <span className="whitespace-nowrap text-xs font-bold text-olive">
                    {sesionesCompletadas} {idioma === 'en' ? 'total' : 'acumuladas'}
                  </span>
                </div>
                <svg
                  viewBox="0 0 320 112"
                  className="h-28 w-full"
                  role="img"
                  aria-label={
                    idioma === 'en'
                      ? 'Weekly completed sessions chart'
                      : 'Gráfica de sesiones completadas por semana'
                  }
                >
                  <line x1="20" y1="88" x2="308" y2="88" stroke="#DEDDD3" strokeWidth="1" />
                  {barrasSesiones.map((val, idx) => {
                    const valor = Number(val) || 0;
                    const maxVal = Math.max(metaSemanal, ...barrasSesiones, 1);
                    const alto = valor === 0 ? 4 : Math.max(12, Math.round((valor / maxVal) * 64));
                    const x = 40 + idx * 68;
                    const y = 88 - alto;
                    const esActual = idx === 3;
                    const opacidades = [0.72, 0.88, 1, 1];
                    return (
                      <g key={`bar-${idx}`}>
                        <rect
                          x={x}
                          y={y}
                          width="38"
                          height={alto}
                          rx={valor === 0 ? '2' : '6'}
                          fill={esActual ? '#A52D23' : '#45624A'}
                          opacity={valor === 0 ? 0.25 : opacidades[idx]}
                        />
                        <text
                          x={x + 19}
                          y={y - 6}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill={esActual ? '#A52D23' : '#252520'}
                        >
                          {valor}
                        </text>
                        <text
                          x={x + 19}
                          y="104"
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={esActual ? '700' : '400'}
                          fill={esActual ? '#252520' : '#69685E'}
                        >
                          {esActual
                            ? idioma === 'en'
                              ? 'Current'
                              : 'Actual'
                            : `${idioma === 'en' ? 'W' : 'S'}${idx + 1}`}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {/* 3 mini-stats divididos por border-t border-line */}
            <dl className="font-sans sem-tabular mt-2 grid grid-cols-3 gap-2 border-t border-line pt-2.5 text-center">
              <div>
                <dd className="text-sm font-bold text-ink">{sesionesCompletadas}</dd>
                <dt className="text-xs text-muted">
                  {idioma === 'en' ? 'Sessions' : 'Sesiones'}
                </dt>
              </div>
              <div>
                <dd className="truncate text-sm font-bold text-olive">{faseTraducida}</dd>
                <dt className="text-xs text-muted">
                  {idioma === 'en' ? 'Phase' : 'Fase'} · S{semanaActiva}
                </dt>
              </div>
              <div>
                <dd className="text-sm font-bold text-accent">{adherenciaPct}%</dd>
                <dt className="text-xs text-muted">
                  {idioma === 'en' ? 'Adherence' : 'Adherencia'}
                </dt>
              </div>
            </dl>
          </article>

          {/* Modal sem-dialog de Avisar falta */}
          <ModalClienteSem
            abierto={modalAusencia}
            onCerrar={() => setModalAusencia(false)}
            eyebrow={idioma === 'en' ? 'Guilt-free adjustment' : 'Reajuste sin culpa'}
            titulo={idioma === 'en' ? 'Report absence' : 'Avisar inasistencia'}
          >
            <form onSubmit={manejarEnviarAusencia} className="flex flex-col gap-3">
              <p className="text-xs leading-relaxed text-muted">
                {idioma === 'en'
                  ? `We will notify ${entrenadorNombre} to adjust your week without overloading you.`
                  : `Avisaremos a ${entrenadorNombre} para reestructurar tu semana al volver sin sobrecargarte.`}
              </p>

              <label className="text-xs font-semibold text-ink">
                {idioma === 'en' ? 'Reason' : 'Motivo'}
                <select
                  value={motivoAusencia}
                  onChange={(e) => setMotivoAusencia(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink"
                >
                  <option value="travel">{idioma === 'en' ? 'Travel' : 'Viaje'}</option>
                  <option value="illness">{idioma === 'en' ? 'Health / rest' : 'Salud'}</option>
                  <option value="schedule_change">
                    {idioma === 'en' ? 'Schedule change' : 'Cambio de horario'}
                  </option>
                </select>
              </label>

              <label className="text-xs font-semibold text-ink">
                {idioma === 'en'
                  ? 'Estimated days away'
                  : '¿Cuántos días estimas ausentarte?'}
                <select
                  value={diasAusencia}
                  onChange={(e) => setDiasAusencia(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink"
                >
                  <option value="3">{idioma === 'en' ? '2 to 3 days' : '2 a 3 días'}</option>
                  <option value="7">
                    {idioma === 'en' ? 'This full week' : 'Esta semana completa'}
                  </option>
                  <option value="14">
                    {idioma === 'en' ? 'Over a week' : 'Más de una semana'}
                  </option>
                </select>
              </label>

              <div className="flex gap-2 pt-1">
                <Boton
                  type="button"
                  variante="secundario"
                  tamano="sm"
                  onClick={() => setModalAusencia(false)}
                  className="flex-1"
                >
                  {idioma === 'en' ? 'Cancel' : 'Cancelar'}
                </Boton>
                <Boton
                  type="submit"
                  variante="primario"
                  tamano="sm"
                  cargando={enviandoAusencia}
                  className="flex-1"
                >
                  {idioma === 'en' ? `Notify ${entrenadorNombre}` : `Avisar a ${entrenadorNombre}`}
                </Boton>
              </div>
            </form>
          </ModalClienteSem>
        </div>
      )}
    </EstadoVista>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BuzonEmpresaForm } from '../../componentes/cliente/BuzonEmpresaForm.jsx';
import { useClienteUiOpcional } from '../../componentes/cliente/ClienteUiContexto.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { eliminarCuentaPropia } from '../../servicios/authServicio.js';
import {
  actualizarConsentimientoPortabilidad,
  obtenerInicioCliente,
  obtenerProgresoCliente,
  reportarAusenciaCliente,
} from '../../servicios/rutinasServicio.js';

const ESTADOS_MEMBRESIA = {
  up_to_date: {
    es: 'Membresía al día · QR activo',
    en: 'Membership active · QR ready',
    badgeClass: 'border-olive/35 bg-olive/12 text-olive',
    dotClass: 'bg-olive',
  },
  day_pass_authorized: {
    es: 'Pase por hoy autorizado · QR activo',
    en: 'Day pass authorized · QR ready',
    badgeClass: 'border-olive/35 bg-olive/12 text-olive',
    dotClass: 'bg-olive',
  },
  in_grace: {
    es: 'Membresía en gracia · Renueva pronto',
    en: 'Membership in grace · Renew soon',
    badgeClass: 'border-amber/40 bg-amber/15 text-[#7C4D12]',
    dotClass: 'bg-amber',
  },
  overdue: {
    es: 'Membresía vencida · QR bloqueado',
    en: 'Membership overdue · QR blocked',
    badgeClass: 'border-clinical-red/35 bg-clinical-red/10 text-clinical-red',
    dotClass: 'bg-clinical-red',
  },
  pending: {
    es: 'Membresía pendiente de pago',
    en: 'Membership payment pending',
    badgeClass: 'border-amber/40 bg-amber/15 text-[#7C4D12]',
    dotClass: 'bg-amber',
  },
};

function formatearFechaHora(valor, idioma = 'es') {
  if (!valor) return '—';
  const texto = String(valor);
  const parsed = new Date(texto);
  if (Number.isNaN(parsed.getTime())) {
    return texto.length >= 10 ? texto.slice(0, 10) : texto;
  }
  const locale = idioma === 'en' ? 'en-US' : 'es-MX';
  const fecha = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
  const tieneHora = /T\d{2}:\d{2}|\s\d{2}:\d{2}/.test(texto);
  if (!tieneHora) return fecha;
  const hora = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${fecha} · ${hora}`;
}

function resumenTestFisico(registro) {
  const results = registro?.results_json || registro?.results || {};
  return (
    results.summary ||
    registro?.summary ||
    results?.data?.summary ||
    'Evaluación física registrada'
  );
}

function nombreCategoriaTest(categoria) {
  const etiquetas = {
    par_q: 'PAR-Q',
    vital_signs: 'Signos vitales',
    anthropometry: 'Antropometría',
    body_composition: 'Composición corporal',
    bmi_whr: 'IMC / ICC',
    postural: 'Postural',
    mobility: 'Movilidad',
    strength_5_patterns: 'Fuerza · 5 patrones',
    muscular_endurance: 'Resistencia muscular',
    cardiovascular: 'Cardiovascular',
    power: 'Potencia',
    stability: 'Estabilidad',
    balance_proprioception: 'Equilibrio y propiocepción',
    agility_speed: 'Agilidad y velocidad',
  };
  return etiquetas[categoria] || 'Evaluación física';
}

function AcordeonPerfil({ titulo, subtitulo, abierto, onToggle, children }) {
  return (
    <article className="rounded-2xl border border-line bg-surface px-4 py-3.5">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={onToggle}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0">
          <span className="block text-sm font-semibold text-ink">{titulo}</span>
          {subtitulo ? (
            <span className="mt-0.5 block truncate text-xs text-muted">{subtitulo}</span>
          ) : null}
        </div>
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 text-muted transition-transform duration-200 ${
            abierto ? 'rotate-180 text-ink' : ''
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {abierto ? (
        <div className="mt-3 border-t border-line pt-3">{children}</div>
      ) : null}
    </article>
  );
}

export function ClientePerfilPagina() {
  const { idioma, t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const navigate = useNavigate();
  const sesion = useSesionOpcional();
  const clienteUi = useClienteUiOpcional();

  const { estado: estadoProgreso, datos: progreso } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerProgresoCliente({ signal });
      const dato = resp?.dato || resp?.data || resp;
      return dato && Object.keys(dato).length > 0 ? dato : null;
    },
    {},
  );
  const { estado: estadoInicio, datos: inicio } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerInicioCliente({ signal });
      const dato = resp?.dato || resp?.data || resp;
      return dato && Object.keys(dato).length > 0 ? dato : null;
    },
    {},
  );

  const [inbodyAbierto, setInbodyAbierto] = useState(false);
  const [ausenciaAbierta, setAusenciaAbierta] = useState(false);
  const [buzonAbierto, setBuzonAbierto] = useState(false);

  const [motivoAusencia, setMotivoAusencia] = useState('travel');
  const [diasAusencia, setDiasAusencia] = useState('7');
  const [ausenciaOk, setAusenciaOk] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  const nombreUsuario =
    sesion?.usuario?.fullName ||
    progreso?.client?.fullName ||
    inicio?.client?.fullName ||
    sesion?.usuario?.email ||
    (idioma === 'en' ? 'SEM Member' : 'Miembro SEM');

  const iniciales =
    nombreUsuario
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'SM';

  const inbodyRaw = Array.isArray(progreso?.inbodyHistory)
    ? progreso.inbodyHistory
    : [];
  const testsFisicos = Array.isArray(progreso?.physicalTests)
    ? progreso.physicalTests
    : [];
  const antropometriaRaw = Array.isArray(progreso?.anthropometryHistory)
    ? progreso.anthropometryHistory
    : [];

  const latestInBody =
    progreso?.latestInBody || progreso?.inBody || inbodyRaw[0] || null;

  // Evitar filas visualmente idénticas en historial InBody y Antropometría
  const inbodyHistorialUnico = [];
  const clavesInbodyVistas = new Set();
  for (const registro of inbodyRaw.slice(1)) {
    const fechaTxt = formatearFechaHora(registro.measured_at || registro.created_at, idioma);
    const resumen = `${registro.weight_lb ?? registro.weightKg ?? ''}-${registro.body_fat_pct ?? registro.bodyFatPct ?? ''}-${fechaTxt}`;
    if (!clavesInbodyVistas.has(resumen)) {
      clavesInbodyVistas.add(resumen);
      inbodyHistorialUnico.push(registro);
    }
  }

  const antropometriaUnica = [];
  const clavesAntroVistas = new Set();
  for (const registro of antropometriaRaw) {
    const fechaTxt = formatearFechaHora(registro.recorded_at || registro.created_at, idioma);
    const medidas = registro.measurements_cm || registro.measurementsCm || {};
    const cantidadMedidas = Object.values(medidas).filter(
      (valor) => valor != null && valor !== '',
    ).length;
    const clave = `${registro.height_cm ?? ''}-${cantidadMedidas}-${fechaTxt}`;
    if (!clavesAntroVistas.has(clave)) {
      clavesAntroVistas.add(clave);
      antropometriaUnica.push({ ...registro, _cantidadMedidas: cantidadMedidas, _fechaTxt: fechaTxt });
    }
  }

  const estadoOnboarding = String(
    progreso?.onboardingState || inicio?.appState || '',
  ).toLowerCase();
  const esDiaCero =
    estadoOnboarding === 'day_zero' || estadoOnboarding === 'dia_0';
  const cycleLabel =
    progreso?.cycleLabel ||
    inicio?.cycleGoal ||
    (esDiaCero
      ? idioma === 'en'
        ? 'Day 0 state · SEM'
        : 'Estado Día 0 · SEM'
      : progreso?.primaryGoal ||
        (idioma === 'en' ? 'Active cycle · SEM' : 'Ciclo activo · SEM'));

  const estadoPago = String(
    inicio?.client?.paymentStatus ||
      progreso?.client?.paymentStatus ||
      inicio?.paymentStatus ||
      progreso?.paymentStatus ||
      '',
  ).toLowerCase();
  const cargandoMembresia =
    (estadoProgreso === 'cargando' || estadoInicio === 'cargando') && !estadoPago && !esDiaCero;
  const membresiaInfo =
    ESTADOS_MEMBRESIA[estadoPago] ||
    (['paid', 'active', 'current'].includes(estadoPago)
      ? ESTADOS_MEMBRESIA.up_to_date
      : esDiaCero
        ? ESTADOS_MEMBRESIA.overdue
        : {
            es: 'Estado de membresía sin confirmar',
            en: 'Membership status not confirmed',
            badgeClass: 'border-amber/35 bg-amber/12 text-[#7C4D12]',
            dotClass: 'bg-amber',
          });

  const metricasInBody = latestInBody
    ? [
        {
          id: 'peso',
          label: idioma === 'en' ? 'Weight' : 'Peso',
          valor:
            latestInBody.weightKg != null
              ? `${latestInBody.weightKg} kg`
              : latestInBody.weight_lb != null
                ? `${latestInBody.weight_lb} lb`
                : '—',
        },
        {
          id: 'musculo',
          label: idioma === 'en' ? 'Muscle' : 'Músculo',
          valor:
            latestInBody.skeletalMuscleKg != null
              ? `${latestInBody.skeletalMuscleKg} kg`
              : latestInBody.skeletal_muscle_lb != null
                ? `${latestInBody.skeletal_muscle_lb} lb`
                : '—',
        },
        {
          id: 'grasa',
          label: idioma === 'en' ? 'Body fat' : '% Grasa',
          valor:
            (latestInBody.bodyFatPct ?? latestInBody.body_fat_pct) != null
              ? `${latestInBody.bodyFatPct ?? latestInBody.body_fat_pct}%`
              : '—',
        },
      ]
    : [];

  const grasaVisceral =
    latestInBody?.visceralFatLevel ?? latestInBody?.visceral_fat_level ?? null;

  async function enviarAusencia(evento) {
    evento.preventDefault();
    try {
      await reportarAusenciaCliente({
        reasonType: motivoAusencia,
        expectedDaysOff: Number(diasAusencia) || 7,
      });
      setAusenciaOk(true);
      clienteUi?.mostrarToast(tf('cliente.perfil.ausenciaOk'));
    } catch (error) {
      clienteUi?.mostrarToast(
        error?.mensaje ||
          (idioma === 'en'
            ? 'Could not send the absence notice.'
            : 'No se pudo enviar el aviso.'),
      );
    }
  }

  async function manejarCerrarSesion() {
    setCerrandoSesion(true);
    try {
      if (sesion?.cerrarSesionCuenta) {
        await sesion.cerrarSesionCuenta().catch(() => {});
      }
      navigate('/login', { replace: true });
    } finally {
      setCerrandoSesion(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Cabecera de identidad aireada */}
      <article className="flex items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-5">
        <div
          aria-hidden="true"
          className="sem-serif flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink text-xl font-bold text-paper"
        >
          {iniciales}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="sem-serif truncate text-xl font-semibold text-ink">{nombreUsuario}</h1>
          <p className="mt-0.5 truncate text-xs text-muted">{cycleLabel}</p>
          {cargandoMembresia ? (
            <div
              data-testid="perfil-membresia-skeleton"
              aria-hidden="true"
              className="mt-2 h-5 w-40 animate-pulse rounded-full bg-line/70"
            />
          ) : (
            <span
              data-testid="perfil-membresia-badge"
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${membresiaInfo.badgeClass}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${membresiaInfo.dotClass}`}
              />
              <span>{idioma === 'en' ? membresiaInfo.en : membresiaInfo.es}</span>
            </span>
          )}
        </div>
      </article>

      {/* 2. Bloque Gestión en acordeones uniformes (colapsados por defecto) */}
      <section aria-labelledby="perfil-gestion-titulo" className="flex flex-col gap-2.5">
        <h2
          id="perfil-gestion-titulo"
          className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted"
        >
          {idioma === 'en' ? 'Management' : 'Gestión'}
        </h2>

        {/* Mi progreso / InBody */}
        <AcordeonPerfil
          titulo={idioma === 'en' ? 'My progress / InBody' : 'Mi progreso / InBody'}
          subtitulo={tf('cliente.perfil.fotosTitulo')}
          abierto={inbodyAbierto}
          onToggle={() => setInbodyAbierto((v) => !v)}
        >
          <div className="space-y-3">
            {latestInBody ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {metricasInBody.map((m) => (
                    <div key={m.id} className="rounded-xl border border-line bg-paper p-2.5 text-center">
                      <span className="block truncate text-[11px] text-muted">{m.label}</span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {m.valor}
                      </strong>
                    </div>
                  ))}
                </div>
                {grasaVisceral != null ? (
                  <p className="flex items-center justify-between rounded-xl border border-line bg-paper px-3 py-2 text-xs">
                    <span className="text-muted">
                      {idioma === 'en' ? 'Visceral fat' : 'Grasa visceral'}
                    </span>
                    <strong className="sem-tabular font-semibold text-olive">
                      {idioma === 'en' ? 'Level' : 'Nivel'} {grasaVisceral}
                    </strong>
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted">
                {idioma === 'en'
                  ? 'Your InBody measurements and cycle evaluations will appear here once logged by your trainer.'
                  : 'Tus mediciones InBody y evaluaciones de ciclo aparecerán aquí cuando tu entrenador las registre.'}
              </p>
            )}

            {testsFisicos.length > 0 ? (
              <section aria-labelledby="perfil-tests-titulo" className="space-y-2">
                <h3
                  id="perfil-tests-titulo"
                  className="text-[11px] font-bold uppercase tracking-wider text-muted"
                >
                  {idioma === 'en' ? 'Physical evaluations' : 'Evaluaciones físicas'}
                </h3>
                <ul className="space-y-2">
                  {testsFisicos.map((registro) => (
                    <li
                      key={registro.id || `${registro.test_category}-${registro.created_at}`}
                      className="rounded-xl border border-line bg-paper p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-accent">
                          {nombreCategoriaTest(registro.testCategory || registro.test_category)}
                        </span>
                        <span className="sem-tabular text-[11px] text-muted">
                          {formatearFechaHora(
                            registro.evaluatedAt ||
                              registro.evaluated_at ||
                              registro.createdAt ||
                              registro.created_at,
                            idioma,
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink">{resumenTestFisico(registro)}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {inbodyHistorialUnico.length > 0 ? (
              <section aria-labelledby="perfil-inbody-historial-titulo" className="space-y-2">
                <h3
                  id="perfil-inbody-historial-titulo"
                  className="text-[11px] font-bold uppercase tracking-wider text-muted"
                >
                  {idioma === 'en' ? 'InBody history' : 'Historial InBody'}
                </h3>
                <ul className="space-y-2">
                  {inbodyHistorialUnico.map((registro) => (
                    <li
                      key={registro.id || registro.measured_at || registro.created_at}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper p-2.5"
                    >
                      <span className="sem-tabular text-xs text-ink">
                        {registro.weight_lb != null
                          ? `${registro.weight_lb} lb`
                          : registro.weightKg != null
                            ? `${registro.weightKg} kg`
                            : idioma === 'en'
                              ? 'Measurement'
                              : 'Medición'}
                        {(registro.body_fat_pct ?? registro.bodyFatPct) != null
                          ? ` · ${registro.body_fat_pct ?? registro.bodyFatPct}% ${
                              idioma === 'en' ? 'fat' : 'grasa'
                            }`
                          : ''}
                      </span>
                      <span className="sem-tabular text-[11px] text-muted">
                        {formatearFechaHora(registro.measured_at || registro.created_at, idioma)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {antropometriaUnica.length > 0 ? (
              <section aria-labelledby="perfil-antropometria-titulo" className="space-y-2">
                <h3
                  id="perfil-antropometria-titulo"
                  className="text-[11px] font-bold uppercase tracking-wider text-muted"
                >
                  {idioma === 'en' ? 'Anthropometry' : 'Antropometría'}
                </h3>
                <ul className="space-y-2">
                  {antropometriaUnica.map((registro) => (
                    <li
                      key={registro.id || registro.recorded_at || registro._fechaTxt}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper p-2.5"
                    >
                      <span className="sem-tabular text-xs text-ink">
                        {registro.height_cm != null
                          ? `${idioma === 'en' ? 'Height' : 'Talla'}: ${registro.height_cm} cm`
                          : idioma === 'en'
                            ? 'Anthropometric record'
                            : 'Registro antropométrico'}
                        {registro._cantidadMedidas > 0
                          ? ` · ${registro._cantidadMedidas} ${
                              idioma === 'en' ? 'measurements' : 'medidas'
                            }`
                          : ''}
                      </span>
                      <span className="sem-tabular text-[11px] text-muted">
                        {registro._fechaTxt}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <p className="text-[11px] leading-relaxed text-muted">
              {tf('cliente.perfil.fotosNota')}
            </p>
          </div>
        </AcordeonPerfil>

        {/* Avisar falta */}
        <AcordeonPerfil
          titulo={idioma === 'en' ? 'Report absence' : 'Avisar falta'}
          subtitulo={tf('cliente.perfil.ausenciaTitulo')}
          abierto={ausenciaAbierta}
          onToggle={() => setAusenciaAbierta((v) => !v)}
        >
          <form
            onSubmit={enviarAusencia}
            className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-2.5"
          >
            <div className="min-w-0">
              <label
                htmlFor="ausencia-motivo"
                className="mb-1 block text-xs font-semibold leading-4 text-ink"
              >
                {idioma === 'en' ? 'Reason' : 'Motivo'}
              </label>
              <div className="relative">
                <select
                  id="ausencia-motivo"
                  value={motivoAusencia}
                  onChange={(e) => setMotivoAusencia(e.target.value)}
                  style={{ WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none' }}
                  className="box-border h-11 w-full appearance-none bg-none rounded-xl border border-line bg-paper pr-8 pl-3 py-0 text-xs leading-normal text-ink"
                >
                  <option value="travel">{idioma === 'en' ? 'Travel' : 'Viaje'}</option>
                  <option value="illness">{idioma === 'en' ? 'Health' : 'Salud'}</option>
                  <option value="schedule_change">
                    {idioma === 'en' ? 'Schedule change' : 'Cambio de horario'}
                  </option>
                </select>
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </div>
            </div>
            <div>
              <label
                htmlFor="ausencia-dias"
                className="mb-1 block text-xs font-semibold leading-4 text-ink"
              >
                {idioma === 'en' ? 'Days' : 'Días'}
              </label>
              <input
                id="ausencia-dias"
                type="number"
                min="1"
                max="60"
                value={diasAusencia}
                onChange={(e) => setDiasAusencia(e.target.value)}
                className="sem-tabular box-border h-11 w-full rounded-xl border border-line bg-paper px-3 py-0 text-xs leading-normal text-ink"
              />
            </div>
            <Boton type="submit" tamano="sm" className="col-span-2 w-full">
              {tf('cliente.perfil.ausenciaEnviar')}
            </Boton>
            {ausenciaOk ? (
              <p role="status" className="col-span-2 w-full text-xs font-semibold text-olive">
                {tf('cliente.perfil.ausenciaOk')}
              </p>
            ) : null}
          </form>
        </AcordeonPerfil>

        {/* Buzón del gimnasio / comentarios al entrenador */}
        <AcordeonPerfil
          titulo={
            sesion?.entornoActivo?.tenantType === 'independent' ||
            sesion?.entornoActivo?.tenant_type === 'independent'
              ? idioma === 'en'
                ? 'Feedback for your coach'
                : 'Comentarios para tu entrenador'
              : idioma === 'en'
                ? 'Gym mailbox'
                : 'Buzón del gimnasio'
          }
          subtitulo={tf('cliente.perfil.buzonNota')}
          abierto={buzonAbierto}
          onToggle={() => setBuzonAbierto((v) => !v)}
        >
          <BuzonEmpresaForm />
        </AcordeonPerfil>

        {/* Privacidad y baja de cuenta (Ley N.° 8968) */}
        <SeccionPrivacidadCuenta
          idioma={idioma}
          portabilidadInicial={Boolean(progreso?.portabilityConsent)}
          onCuentaEliminada={async () => {
            if (sesion?.cerrarSesion) {
              await sesion.cerrarSesion();
            }
            navigate('/login', { replace: true });
          }}
        />
      </section>

      {/* 3. Botón discreto de Cerrar sesión al pie */}
      <div className="flex justify-center pt-1 pb-2">
        <Boton
          variante="secundario"
          tamano="sm"
          cargando={cerrandoSesion}
          onClick={manejarCerrarSesion}
          className="w-full"
        >
          {t('comun.cerrarSesion')}
        </Boton>
      </div>
    </div>
  );
}

function SeccionPrivacidadCuenta({ idioma, portabilidadInicial, onCuentaEliminada }) {
  const es = idioma !== 'en';
  const [abierto, setAbierto] = useState(false);
  const [portabilidad, setPortabilidad] = useState(portabilidadInicial);
  const [guardandoPortabilidad, setGuardandoPortabilidad] = useState(false);
  const [mostrarBaja, setMostrarBaja] = useState(false);
  const [passwordBaja, setPasswordBaja] = useState('');
  const [motivoBaja, setMotivoBaja] = useState('');
  const [enviandoBaja, setEnviandoBaja] = useState(false);
  const [errorBaja, setErrorBaja] = useState(null);
  const [okBaja, setOkBaja] = useState(null);

  async function alternarPortabilidad(nuevoValor) {
    setGuardandoPortabilidad(true);
    try {
      await actualizarConsentimientoPortabilidad(nuevoValor);
      setPortabilidad(nuevoValor);
    } finally {
      setGuardandoPortabilidad(false);
    }
  }

  async function manejarBajaCuenta(evento) {
    evento.preventDefault();
    setEnviandoBaja(true);
    setErrorBaja(null);
    try {
      const resp = await eliminarCuentaPropia({ password: passwordBaja, reason: motivoBaja });
      setOkBaja(
        resp?.dato?.legalRetentionNote ||
          (es
            ? 'Tu cuenta fue dada de baja y anonimizada. Te enviamos confirmación por correo.'
            : 'Your account has been closed and anonymized. Confirmation sent via email.'),
      );
      setTimeout(() => {
        onCuentaEliminada();
      }, 1500);
    } catch (err) {
      setErrorBaja(err?.mensaje || (es ? 'No se pudo completar la baja.' : 'Deletion failed.'));
    } finally {
      setEnviandoBaja(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <div>
          <p className="text-sm font-semibold text-ink">
            {es ? 'Privacidad y baja de cuenta (Ley 8968)' : 'Privacy & account deletion'}
          </p>
          <p className="text-[11px] text-muted">
            {es ? 'Política, términos, portabilidad y eliminación' : 'Policy, terms, portability & deletion'}
          </p>
        </div>
        <span className="text-xs text-muted">{abierto ? '▲' : '▼'}</span>
      </button>

      {abierto ? (
        <div className="space-y-4 border-t border-line px-4 py-3.5 text-xs">
          <div className="flex flex-wrap gap-4">
            <Link to="/privacidad" className="font-semibold text-ink underline">
              {es ? 'Política de Privacidad' : 'Privacy Policy'}
            </Link>
            <Link to="/terminos" className="font-semibold text-ink underline">
              {es ? 'Términos y Condiciones' : 'Terms & Conditions'}
            </Link>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3">
            <span className="text-ink">
              {es
                ? 'Permitir portabilidad de historial biomecánico a un nuevo entrenador'
                : 'Allow biomechanical history portability to a new trainer'}
            </span>
            <input
              type="checkbox"
              disabled={guardandoPortabilidad}
              checked={portabilidad}
              onChange={(e) => alternarPortabilidad(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent-terracotta)]"
            />
          </label>

          {!mostrarBaja ? (
            <button
              type="button"
              onClick={() => setMostrarBaja(true)}
              className="text-xs font-semibold text-clinical-red underline"
            >
              {es ? 'Solicitar baja y anonimización de mi cuenta' : 'Request account deletion'}
            </button>
          ) : (
            <form onSubmit={manejarBajaCuenta} className="space-y-3 rounded-xl border border-clinical-red/30 bg-clinical-red/5 p-3">
              <p className="text-[11px] text-ink">
                {es
                  ? 'Al confirmar tu contraseña, tus datos personales se anonimizarán conforme a la Ley N.° 8968. Solo se conservan registros contables de pagos por obligación tributaria.'
                  : 'Upon password confirmation, personal data will be anonymized under Law 8968. Only statutory payment accounting records are retained.'}
              </p>
              {errorBaja ? <p role="alert" className="text-clinical-red">{errorBaja}</p> : null}
              {okBaja ? <p role="status" className="text-olive">{okBaja}</p> : null}
              <input
                type="password"
                required
                placeholder={es ? 'Confirma tu contraseña actual' : 'Confirm current password'}
                value={passwordBaja}
                onChange={(e) => setPasswordBaja(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink"
              />
              <input
                type="text"
                placeholder={es ? 'Motivo (opcional)' : 'Reason (optional)'}
                value={motivoBaja}
                onChange={(e) => setMotivoBaja(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink"
              />
              <div className="flex gap-2">
                <Boton type="submit" tamano="sm" cargando={enviandoBaja}>
                  {es ? 'Confirmar baja definitiva' : 'Confirm deletion'}
                </Boton>
                <Boton
                  type="button"
                  variante="secundario"
                  tamano="sm"
                  onClick={() => setMostrarBaja(false)}
                >
                  {es ? 'Cancelar' : 'Cancel'}
                </Boton>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}

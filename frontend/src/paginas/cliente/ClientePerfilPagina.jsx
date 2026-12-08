import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BuzonEmpresaForm } from '../../componentes/cliente/BuzonEmpresaForm.jsx';
import { useClienteUiOpcional } from '../../componentes/cliente/ClienteUiContexto.jsx';
import { ModalClienteSem } from '../../componentes/cliente/ModalClienteSem.jsx';
import { QrEntradaRotativo } from '../../componentes/qr/QrEntradaRotativo.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  obtenerInicioCliente,
  obtenerProgresoCliente,
  reportarAusenciaCliente,
} from '../../servicios/rutinasServicio.js';

const ESTADOS_MEMBRESIA = {
  up_to_date: {
    es: 'Membresía al día · QR activo',
    en: 'Membership active · QR ready',
    tono: 'text-olive',
  },
  day_pass_authorized: {
    es: 'Pase por hoy autorizado · QR activo',
    en: 'Day pass authorized · QR ready',
    tono: 'text-olive',
  },
  in_grace: {
    es: 'Membresía en gracia · Renueva pronto',
    en: 'Membership in grace · Renew soon',
    tono: 'text-amber',
  },
  overdue: {
    es: 'Membresía vencida · QR bloqueado',
    en: 'Membership overdue · QR blocked',
    tono: 'text-clinical-red',
  },
  pending: {
    es: 'Membresía pendiente de pago',
    en: 'Membership payment pending',
    tono: 'text-muted',
  },
};

function fechaCorta(valor) {
  const texto = String(valor || '');
  return texto.length >= 10 ? texto.slice(0, 10) : texto || '—';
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

export function ClientePerfilPagina() {
  const { idioma, t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const navigate = useNavigate();
  const sesion = useSesionOpcional();
  const clienteUi = useClienteUiOpcional();

  const { datos: progreso } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerProgresoCliente({ signal });
      const dato = resp?.dato || resp?.data || resp;
      return dato && Object.keys(dato).length > 0 ? dato : null;
    },
    {},
  );
  const { datos: inicio } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerInicioCliente({ signal });
      const dato = resp?.dato || resp?.data || resp;
      return dato && Object.keys(dato).length > 0 ? dato : null;
    },
    {},
  );
  const [inbodyAbierto, setInbodyAbierto] = useState(false);
  const [ausenciaAbierta, setAusenciaAbierta] = useState(false);
  const [buzonAbierto, setBuzonAbierto] = useState(true);
  const [qrLocalAbierto, setQrLocalAbierto] = useState(false);

  const [motivoAusencia, setMotivoAusencia] = useState('travel');
  const [diasAusencia, setDiasAusencia] = useState('7');
  const [ausenciaOk, setAusenciaOk] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  const nombreUsuario =
    sesion?.usuario?.fullName ||
    progreso?.client?.fullName ||
    sesion?.usuario?.email ||
    (idioma === 'en' ? 'SEM Member' : 'Miembro SEM');

  const iniciales =
    nombreUsuario
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'SM';

  const inbodyHistory = Array.isArray(progreso?.inbodyHistory)
    ? progreso.inbodyHistory
    : [];
  const testsFisicos = Array.isArray(progreso?.physicalTests)
    ? progreso.physicalTests
    : [];
  const antropometriaHistory = Array.isArray(progreso?.anthropometryHistory)
    ? progreso.anthropometryHistory
    : [];

  const latestInBody =
    progreso?.latestInBody || progreso?.inBody || inbodyHistory[0] || null;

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
      : idioma === 'en'
        ? 'Active cycle · SEM'
        : 'Ciclo activo · SEM');

  const estadoPago = String(
    inicio?.client?.paymentStatus || progreso?.client?.paymentStatus || inicio?.paymentStatus || progreso?.paymentStatus || '',
  ).toLowerCase();
  const membresiaInfo = ESTADOS_MEMBRESIA[estadoPago] || (['paid', 'active', 'current'].includes(estadoPago) ? ESTADOS_MEMBRESIA.up_to_date : esDiaCero ? ESTADOS_MEMBRESIA.overdue : {
    es: 'Estado de membresía sin confirmar',
    en: 'Membership status not confirmed',
    tono: 'text-muted',
  });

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
      clienteUi?.mostrarToast(error?.mensaje || (idioma === 'en' ? 'Could not send the absence notice.' : 'No se pudo enviar el aviso.'));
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

  function abrirQrSala() {
    if (clienteUi?.abrirModalQr) {
      clienteUi.abrirModalQr();
    } else {
      setQrLocalAbierto(true);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* 1. Tarjeta de miembro */}
      <article className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4">
        <div
          aria-hidden="true"
          className="sem-serif flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink text-xl font-bold text-paper"
        >
          {iniciales}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="sem-serif truncate text-xl font-semibold text-ink">{nombreUsuario}</h1>
          <p className="text-xs text-muted">{cycleLabel}</p>
          <p className={`mt-0.5 text-xs font-semibold ${membresiaInfo.tono}`}>
            {idioma === 'en' ? membresiaInfo.en : membresiaInfo.es}
          </p>
        </div>
      </article>

      {/* 2. Accesos rápidos en cards limpias */}
      <div className="flex flex-col gap-2.5">
        {/* Acceso rápido: QR Sala */}
        <button
          type="button"
          onClick={abrirQrSala}
          className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface p-3.5 text-left transition hover:border-ink/40"
        >
          <div>
            <span className="block text-sm font-semibold text-ink">
              {idioma === 'en' ? 'Floor Entry QR' : 'QR Sala'}
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              {idioma === 'en'
                ? 'Dynamic 60 s pass for gym entrance'
                : 'Código dinámico 60 s para acceso al gimnasio'}
            </span>
          </div>
          <span className="rounded-full bg-olive/15 px-2.5 py-0.5 text-xs font-semibold text-olive">
            60 s
          </span>
        </button>

        {/* Acceso rápido: Mi progreso / InBody */}
        <article className="rounded-2xl border border-line bg-surface p-3.5">
          <button
            type="button"
            aria-expanded={inbodyAbierto}
            onClick={() => setInbodyAbierto((v) => !v)}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-between text-left"
          >
            <div>
              <span className="block text-sm font-semibold text-ink">
                {idioma === 'en' ? 'My progress / InBody' : 'Mi progreso / InBody'}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {tf('cliente.perfil.fotosTitulo')}
              </span>
            </div>
            <span aria-hidden="true" className="text-xs font-semibold text-accent">
              {inbodyAbierto ? '−' : '+'}
            </span>
          </button>

          {inbodyAbierto ? (
            <div className="mt-3 space-y-3 border-t border-line pt-3">
              {latestInBody ? (
                <div className="grid grid-cols-2 gap-2">
                  {latestInBody.weightKg != null || latestInBody.weight_lb != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Weight' : 'Peso'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {latestInBody.weightKg ?? latestInBody.weight_lb}{' '}
                        {latestInBody.weightKg != null ? 'kg' : 'lb'}
                      </strong>
                    </div>
                  ) : null}
                  {latestInBody.skeletalMuscleKg != null || latestInBody.skeletal_muscle_lb != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Skeletal muscle' : 'Masa muscular'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {latestInBody.skeletalMuscleKg ?? latestInBody.skeletal_muscle_lb}{' '}
                        {latestInBody.skeletalMuscleKg != null ? 'kg' : 'lb'}
                      </strong>
                    </div>
                  ) : null}
                  {latestInBody.bodyFatPct != null || latestInBody.body_fat_pct != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Body fat %' : '% Grasa corporal'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {latestInBody.bodyFatPct ?? latestInBody.body_fat_pct} %
                      </strong>
                    </div>
                  ) : null}
                  {latestInBody.visceralFatLevel != null ||
                  latestInBody.visceral_fat_level != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Visceral fat' : 'Grasa visceral'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-olive">
                        {idioma === 'en' ? 'Level' : 'Nivel'}{' '}
                        {latestInBody.visceralFatLevel ?? latestInBody.visceral_fat_level}
                      </strong>
                    </div>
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
                  <h2
                    id="perfil-tests-titulo"
                    className="text-[11px] font-bold uppercase tracking-wider text-muted"
                  >
                    {idioma === 'en' ? 'Physical evaluations' : 'Evaluaciones físicas'}
                  </h2>
                  <ul className="space-y-2">
                    {testsFisicos.map((registro) => (
                      <li
                        key={registro.id || `${registro.test_category}-${registro.created_at}`}
                        className="rounded-xl border border-line bg-paper p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-accent">
                            {nombreCategoriaTest(
                              registro.testCategory || registro.test_category,
                            )}
                          </span>
                          <span className="sem-tabular text-[11px] text-muted">
                            {fechaCorta(
                              registro.evaluatedAt ||
                                registro.evaluated_at ||
                                registro.createdAt ||
                                registro.created_at,
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-ink">{resumenTestFisico(registro)}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {inbodyHistory.length > 1 ? (
                <section aria-labelledby="perfil-inbody-historial-titulo" className="space-y-2">
                  <h2
                    id="perfil-inbody-historial-titulo"
                    className="text-[11px] font-bold uppercase tracking-wider text-muted"
                  >
                    {idioma === 'en' ? 'InBody history' : 'Historial InBody'}
                  </h2>
                  <ul className="space-y-2">
                    {inbodyHistory.slice(1).map((registro) => (
                      <li
                        key={registro.id || registro.measured_at || registro.created_at}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper p-2.5"
                      >
                        <span className="text-xs text-ink">
                          {registro.weight_lb != null
                            ? `${registro.weight_lb} lb`
                            : idioma === 'en'
                              ? 'Measurement'
                              : 'Medición'}
                          {registro.body_fat_pct != null
                            ? ` · ${registro.body_fat_pct}% ${idioma === 'en' ? 'fat' : 'grasa'}`
                            : ''}
                        </span>
                        <span className="sem-tabular text-[11px] text-muted">
                          {fechaCorta(registro.measured_at || registro.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {antropometriaHistory.length > 0 ? (
                <section
                  aria-labelledby="perfil-antropometria-titulo"
                  className="space-y-2"
                >
                  <h2
                    id="perfil-antropometria-titulo"
                    className="text-[11px] font-bold uppercase tracking-wider text-muted"
                  >
                    {idioma === 'en' ? 'Anthropometry' : 'Antropometría'}
                  </h2>
                  <ul className="space-y-2">
                    {antropometriaHistory.map((registro) => {
                      const medidas =
                        registro.measurements_cm || registro.measurementsCm || {};
                      const cantidadMedidas = Object.values(medidas).filter(
                        (valor) => valor != null && valor !== '',
                      ).length;
                      return (
                        <li
                          key={registro.id || registro.recorded_at}
                          className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper p-2.5"
                        >
                          <span className="text-xs text-ink">
                            {registro.height_cm != null
                              ? `${idioma === 'en' ? 'Height' : 'Talla'}: ${registro.height_cm} cm`
                              : idioma === 'en'
                                ? 'Anthropometric record'
                                : 'Registro antropométrico'}
                            {cantidadMedidas > 0
                              ? ` · ${cantidadMedidas} ${idioma === 'en' ? 'measurements' : 'medidas'}`
                              : ''}
                          </span>
                          <span className="sem-tabular text-[11px] text-muted">
                            {fechaCorta(registro.recorded_at || registro.created_at)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              <p className="text-[11px] leading-relaxed text-muted">
                {tf('cliente.perfil.fotosNota')}
              </p>
            </div>
          ) : null}
        </article>

        {/* Acceso rápido: Avisar falta */}
        <article className="rounded-2xl border border-line bg-surface p-3.5">
          <button
            type="button"
            aria-expanded={ausenciaAbierta}
            onClick={() => setAusenciaAbierta((v) => !v)}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-between text-left"
          >
            <div>
              <span className="block text-sm font-semibold text-ink">
                {idioma === 'en' ? 'Report absence' : 'Avisar falta'}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {tf('cliente.perfil.ausenciaTitulo')}
              </span>
            </div>
            <span aria-hidden="true" className="text-muted">
              →
            </span>
          </button>

          {ausenciaAbierta ? (
            <form
              onSubmit={enviarAusencia}
              className="mt-3 flex flex-wrap items-end gap-2.5 border-t border-line pt-3"
            >
              <div className="min-w-[130px] flex-1">
                <label htmlFor="ausencia-motivo" className="block text-xs font-semibold text-ink">
                  {idioma === 'en' ? 'Reason' : 'Motivo'}
                </label>
                <select
                  id="ausencia-motivo"
                  value={motivoAusencia}
                  onChange={(e) => setMotivoAusencia(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink"
                >
                  <option value="travel">{idioma === 'en' ? 'Travel' : 'Viaje'}</option>
                  <option value="illness">{idioma === 'en' ? 'Health' : 'Salud'}</option>
                  <option value="schedule_change">
                    {idioma === 'en' ? 'Schedule change' : 'Cambio de horario'}
                  </option>
                </select>
              </div>
              <div className="w-24">
                <label htmlFor="ausencia-dias" className="block text-xs font-semibold text-ink">
                  {idioma === 'en' ? 'Days' : 'Días'}
                </label>
                <input
                  id="ausencia-dias"
                  type="number"
                  min="1"
                  max="60"
                  value={diasAusencia}
                  onChange={(e) => setDiasAusencia(e.target.value)}
                  className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink"
                />
              </div>
              <Boton type="submit" tamano="sm" className="w-full">
                {tf('cliente.perfil.ausenciaEnviar')}
              </Boton>
              {ausenciaOk ? (
                <p role="status" className="w-full text-xs font-semibold text-olive">
                  {tf('cliente.perfil.ausenciaOk')}
                </p>
              ) : null}
            </form>
          ) : null}
        </article>

        {/* Acceso rápido: Buzón del gimnasio */}
        <article className="rounded-2xl border border-line bg-surface p-3.5">
          <button
            type="button"
            aria-expanded={buzonAbierto}
            onClick={() => setBuzonAbierto((v) => !v)}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 text-left"
          >
            <div>
              <span className="block text-sm font-semibold text-ink">
                {idioma === 'en' ? 'Gym mailbox' : 'Buzón del gimnasio'}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {tf('cliente.perfil.buzonNota')}
              </span>
            </div>
            <span className="shrink-0 rounded bg-accent/10 px-2 py-0.5 text-xs font-bold text-accent">
              {idioma === 'en' ? 'Direct' : 'Directo'}
            </span>
          </button>

          {buzonAbierto ? (
            <div className="mt-3 border-t border-line pt-3">
              <BuzonEmpresaForm />
            </div>
          ) : null}
        </article>
      </div>

      {/* 3. Sesión y botón claro Cerrar sesión */}
      <article className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
            {idioma === 'en' ? 'SESSION' : 'SESIÓN'}
          </p>
          <p className="truncate text-xs text-ink">
            {sesion?.usuario?.fullName || sesion?.usuario?.email || 'Cuenta activa en SEM'}
          </p>
        </div>
        <Boton
          variante="secundario"
          tamano="sm"
          cargando={cerrandoSesion}
          onClick={manejarCerrarSesion}
        >
          {t('comun.cerrarSesion')}
        </Boton>
      </article>

      {/* Fallback local QR modal si ClientePerfilPagina se renderiza fuera de ClienteLayout */}
      <ModalClienteSem
        abierto={qrLocalAbierto}
        onCerrar={() => setQrLocalAbierto(false)}
        eyebrow={idioma === 'en' ? 'Entry / Attendance QR' : 'QR de Entrada / Asistencia'}
        titulo={idioma === 'en' ? 'Floor QR' : 'QR Sala'}
      >
        <QrEntradaRotativo prefijo="SEM-IN" intervaloSegundos={60} />
      </ModalClienteSem>
    </div>
  );
}

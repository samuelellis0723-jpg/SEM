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
  obtenerProgresoCliente,
  reportarAusenciaCliente,
} from '../../servicios/rutinasServicio.js';

export function ClientePerfilPagina() {
  const { idioma, t } = useI18n();
  const { tf } = useEntrenamientoI18n();
  const navigate = useNavigate();
  const sesion = useSesionOpcional();
  const clienteUi = useClienteUiOpcional();

  const { datos: progreso } = useConsultaApi(
    async (signal) => {
      const resp = await obtenerProgresoCliente({ signal });
      return resp?.dato && Object.keys(resp.dato).length > 0 ? resp.dato : null;
    },
    { claveDependencia: 'client-profile' },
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

  const latestInBody = progreso?.latestInBody || progreso?.inBody || null;

  async function enviarAusencia(evento) {
    evento.preventDefault();
    await reportarAusenciaCliente({
      reasonType: motivoAusencia,
      expectedDaysOff: Number(diasAusencia) || 7,
    }).catch(() => {});
    setAusenciaOk(true);
    clienteUi?.mostrarToast(tf('cliente.perfil.ausenciaOk'));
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
          <p className="text-xs text-muted">
            {progreso?.cycleLabel ||
              (idioma === 'en' ? 'Active cycle · SEM' : 'Ciclo activo · SEM')}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-olive">
            {idioma === 'en'
              ? 'Membership active · QR ready'
              : 'Membresía al día · QR activo'}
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
                  {latestInBody.weightKg != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Weight' : 'Peso'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {latestInBody.weightKg} kg
                      </strong>
                    </div>
                  ) : null}
                  {latestInBody.skeletalMuscleKg != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Skeletal muscle' : 'Masa muscular'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {latestInBody.skeletalMuscleKg} kg
                      </strong>
                    </div>
                  ) : null}
                  {latestInBody.bodyFatPct != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Body fat %' : '% Grasa corporal'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-ink">
                        {latestInBody.bodyFatPct} %
                      </strong>
                    </div>
                  ) : null}
                  {latestInBody.visceralFatLevel != null ? (
                    <div className="rounded-xl border border-line bg-paper p-2.5">
                      <span className="block text-xs text-muted">
                        {idioma === 'en' ? 'Visceral fat' : 'Grasa visceral'}
                      </span>
                      <strong className="sem-tabular mt-0.5 block text-sm font-bold text-olive">
                        {idioma === 'en' ? 'Level' : 'Nivel'} {latestInBody.visceralFatLevel}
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

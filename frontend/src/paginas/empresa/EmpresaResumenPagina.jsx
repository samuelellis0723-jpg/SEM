import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { TarjetaInsightRetencionIa } from '../../componentes/empresa/TarjetaInsightRetencionIa.jsx';
import { useOutletContext } from 'react-router-dom';
import { GraficaMembresiasDonut } from '../../componentes/empresa/GraficaMembresiasDonut.jsx';
import { GraficaSaturacionSala } from '../../componentes/empresa/GraficaSaturacionSala.jsx';
import { GraficaTendenciaSemanal } from '../../componentes/empresa/GraficaTendenciaSemanal.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { TarjetaQrDescargaPwa } from '../../componentes/ui/TarjetaQrDescargaPwa.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  actualizarMiembro,
  asignarEntrenadorMiembro,
  eliminarMiembro,
  listarMiembrosEmpresa,
  listarPersonalEmpresa,
  listarReportesMaquinas,
  registrarMiembroEmpresa,
} from '../../servicios/operacionServicio.js';
import { obtenerPisoEnVivoEntrenador } from '../../servicios/rutinasServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESES_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function calcularEdadDesdeFecha(fechaIso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fechaIso || '').trim());
  if (!m) return '';
  const hoy = new Date();
  let anos = hoy.getFullYear() - Number(m[1]);
  const mesDiff = hoy.getMonth() + 1 - Number(m[2]);
  if (mesDiff < 0 || (mesDiff === 0 && hoy.getDate() < Number(m[3]))) anos -= 1;
  return anos >= 1 && anos <= 120 ? String(anos) : '';
}

function generarClaveTemporal() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const a = letras[Math.floor(Math.random() * letras.length)];
  const b = letras[Math.floor(Math.random() * letras.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `Sem-${a}${b}${num}!`;
}

function formatearVencimiento(valor, esEn = false) {
  const texto = String(valor || '').trim();
  if (!texto || texto === '—') return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (!match) return texto;
  const [, anio, mes, dia] = match;
  const idxMes = Number(mes) - 1;
  if (idxMes < 0 || idxMes > 11) return `${anio}-${mes}-${dia}`;
  const nombreMes = (esEn ? MESES_EN : MESES_ES)[idxMes];
  return esEn ? `${nombreMes} ${dia}, ${anio}` : `${dia} ${nombreMes} ${anio}`;
}

function normalizarEstadoMembresia(miembro) {
  const vencimiento =
    miembro?.membershipEndsAt ||
    miembro?.membership_ends_at ||
    miembro?.periodEnd ||
    miembro?.validUntil ||
    miembro?.membershipExpiresAt ||
    miembro?.fechaVencimiento ||
    null;
  const raw = String(
    miembro?.membershipStatus ||
      miembro?.paymentStatus ||
      miembro?.paymentSemaphore ||
      miembro?.estado ||
      miembro?.status ||
      'al_dia',
  ).toLowerCase();

  if (raw.includes('grac') || raw === 'amber' || raw === 'ambar') return 'en_gracia';
  if (raw.includes('venc') || raw.includes('over') || raw.includes('expir') || raw === 'red' || raw === 'voided') {
    return vencimiento ? 'vencido' : 'al_dia';
  }
  return 'al_dia';
}

function normalizarMiembro(raw, mapaPersonal) {
  const trainerId = raw.assignedTrainerId || raw.assigned_trainer_id || '';
  const trainerObj = mapaPersonal.get(String(trainerId));
  const estadoMembresia = normalizarEstadoMembresia(raw);
  const onboarding = String(raw.onboardingState || raw.onboarding_state || raw.appState || '').toLowerCase();
  const pendienteDiaCero =
    onboarding === 'day_zero' ||
    onboarding === 'dia_0' ||
    raw.pendingDayZero === true ||
    raw.hasApprovedMesocycle === false;

  const vencimientoRaw =
    raw.membershipEndsAt ||
    raw.membership_ends_at ||
    raw.periodEnd ||
    raw.validUntil ||
    raw.membershipExpiresAt ||
    raw.fechaVencimiento ||
    '';

  return {
    id: raw.id || raw.clientProfileId || raw.userId || `cli-${raw.cedula || raw.nationalId || Math.random()}`,
    fullName: raw.fullName || raw.nombre || raw.name || 'Cliente SEM',
    cedula: raw.cedula || raw.nationalId || raw.national_id || '—',
    phone: raw.phone || raw.telefono || '—',
    email: raw.email || raw.correo || '—',
    birthDate: raw.birthDate || raw.birth_date || '',
    age: raw.age ?? calcularEdadDesdeFecha(raw.birthDate || raw.birth_date || ''),
    biologicalSex: raw.biologicalSex || raw.biological_sex || '',
    emergencyPhone: raw.emergencyPhone || raw.emergency_phone || '',
    membershipStatus: estadoMembresia,
    validUntil: vencimientoRaw,
    assignedTrainerId: trainerId,
    assignedTrainerName:
      raw.assignedTrainerName ||
      raw.trainerName ||
      trainerObj?.fullName ||
      (trainerId ? 'Entrenador asignado' : 'Sin asignar'),
    pendienteDiaCero,
  };
}

function normalizarPersonal(raw) {
  return {
    id: raw.id || raw.userId || raw.staffId,
    fullName: raw.fullName || raw.nombre || raw.name || 'Entrenador SEM',
    role: raw.role || 'trainer',
    shiftStatus: raw.shiftStatus || raw.shift_status || 'off_duty',
  };
}

export function EmpresaResumenPagina({
  estadoVista = 'success',
  bloques: bloquesProp,
  metricas: metricasProp,
  alReintentar,
}) {
  const { idioma, te } = useEmpresaI18n();
  const esEn = idioma === 'en';
  const contexto = useOutletContext?.() || {};
  const sedeActivaId = contexto?.sedeActivaId;

  const busquedaId = useId();
  const nombreId = useId();
  const cedulaId = useId();
  const telefonoId = useId();
  const correoId = useId();
  const vencimientoId = useId();
  const entrenadorId = useId();

  const [miembrosRaw, setMiembrosRaw] = useState([]);
  const [personalRaw, setPersonalRaw] = useState([]);
  const [metricasReales, setMetricasReales] = useState({
    aforoActual: 0,
    entrenadoresTurno: 0,
    reactivadosMes: 0,
    maquinasReparacion: 0,
  });
  const [bloquesReales, setBloquesReales] = useState([]);
  // Los KPI y gráficas se alimentan únicamente de respuestas reales del backend.
  const metricas = metricasReales;
  const bloques = bloquesReales;
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos');

  const [modalAbierto, setModalAbierto] = useState(false);
  const [formNombre, setFormNombre] = useState('');
  const [formCedula, setFormCedula] = useState('');
  const [formTelefono, setFormTelefono] = useState('');
  const [formCorreo, setFormCorreo] = useState('');
  const [formNacimiento, setFormNacimiento] = useState('');
  const [formEdad, setFormEdad] = useState('');
  const [formSexo, setFormSexo] = useState('');
  const [formTelEmergencia, setFormTelEmergencia] = useState('');
  const [formVencimiento, setFormVencimiento] = useState('2027-01-31');
  const [formEntrenadorId, setFormEntrenadorId] = useState('');
  const [formPasswordTemporal, setFormPasswordTemporal] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorRegistro, setErrorRegistro] = useState('');
  const [enlaceActivacion, setEnlaceActivacion] = useState('');
  const [credencialesCreadas, setCredencialesCreadas] = useState(null);
  const [copiadoOk, setCopiadoOk] = useState(false);
  const [miembroEditando, setMiembroEditando] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState('');
  const [miembroEliminando, setMiembroEliminando] = useState(null);
  const [eliminandoMiembro, setEliminandoMiembro] = useState(false);

  const cargarDatosEmpresa = useCallback(
    async (signal) => {
      const query = ES_UUID_RE.test(sedeActivaId || '') ? { branchId: sedeActivaId } : {};
      const [respMiembros, respPersonal, respMaquinas, respPiso] = await Promise.all([
        listarMiembrosEmpresa(query, { signal }).catch(() => null),
        listarPersonalEmpresa({ signal }).catch(() => null),
        listarReportesMaquinas(query, { signal }).catch(() => null),
        obtenerPisoEnVivoEntrenador(query, { signal }).catch(() => null),
      ]);

      const listaPersonal = extraerListaRespuesta(respPersonal, ['staff', 'items'])
        .map(normalizarPersonal)
        .filter((persona) => persona.role === 'trainer' && persona.id);
      setPersonalRaw(listaPersonal);
      setFormEntrenadorId((prev) =>
        prev && listaPersonal.some((p) => String(p.id) === String(prev))
          ? prev
          : String(listaPersonal[0]?.id || ''),
      );

      const listaMiembros = extraerListaRespuesta(respMiembros, ['members', 'items']);
      setMiembrosRaw(listaMiembros);

      const reportes = extraerListaRespuesta(respMaquinas, ['reports', 'items']);
      const enReparacion = reportes.filter(
        (reporte) => (reporte.status || reporte.estado) === 'in_repair',
      ).length;
      const aforoActual = Number(
        respPiso?.dato?.activeCount ?? respPiso?.activeCount ?? 0,
      );
      const entrenadoresTurno = listaPersonal.filter((p) => p.shiftStatus === 'on_duty').length;

      setMetricasReales({
        aforoActual,
        entrenadoresTurno,
        reactivadosMes: 0,
        maquinasReparacion: enReparacion,
      });

      setBloquesReales([
        {
          hora: esEn ? 'Now' : 'Ahora',
          aforo: aforoActual,
          entrenadoresEnTurno: entrenadoresTurno,
          llamadosEnCola: Number(respPiso?.dato?.queueCount ?? 0),
        },
      ]);
    },
    [sedeActivaId, esEn],
  );

  useEffect(() => {
    if (estadoVista !== 'success') return undefined;
    const controlador = new AbortController();
    cargarDatosEmpresa(controlador.signal);
    return () => controlador.abort();
  }, [estadoVista, cargarDatosEmpresa]);

  const personal = useMemo(() => personalRaw.map(normalizarPersonal), [personalRaw]);

  const entrenadoresDisponibles = useMemo(
    () => personal.filter((persona) => persona.role === 'trainer' && persona.id),
    [personal],
  );

  const mapaPersonal = useMemo(
    () => new Map(entrenadoresDisponibles.map((p) => [String(p.id), p])),
    [entrenadoresDisponibles],
  );

  const miembros = useMemo(
    () => miembrosRaw.map((m) => normalizarMiembro(m, mapaPersonal)),
    [miembrosRaw, mapaPersonal],
  );

  const conteoMembresias = useMemo(() => {
    let alDia = 0;
    let enGracia = 0;
    let vencidos = 0;
    for (const m of miembros) {
      if (m.membershipStatus === 'en_gracia') enGracia += 1;
      else if (m.membershipStatus === 'vencido') vencidos += 1;
      else alDia += 1;
    }
    return { alDia, enGracia, vencidos };
  }, [miembros]);

  const serieTendencia = useMemo(() => {
    const dias = esEn
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const diasEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const aforoActual = Number(bloquesReales[0]?.aforo || 0);
    return dias.map((dia, idx) => ({
      dia,
      diaEn: diasEn[idx],
      asistencias: aforoActual,
    }));
  }, [bloquesReales, esEn]);

  const miembrosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return miembros.filter((m) => {
      if (filtroEstado !== 'todos' && m.membershipStatus !== filtroEstado) {
        return false;
      }
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.cedula.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
      );
    });
  }, [miembros, busqueda, filtroEstado]);

  if (estadoVista === 'loading') {
    return (
      <TarjetaWashi role="status" className="text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </TarjetaWashi>
    );
  }

  if (estadoVista === 'error') {
    return (
      <TarjetaWashi role="alert" className="border-clinical-red/40 text-center">
        <h1 className="sem-serif text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <div className="mt-4 flex justify-center">
          <Boton variante="acento" onClick={() => alReintentar?.()}>
            {te('comun.reintentar')}
          </Boton>
        </div>
      </TarjetaWashi>
    );
  }

  if (estadoVista === 'empty') {
    return (
      <TarjetaWashi role="status" className="text-center">
        <h1 className="sem-serif text-2xl text-ink">{te('comun.vacioTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.vacioDescripcion')}</p>
      </TarjetaWashi>
    );
  }

  async function manejarRegistrarCliente(evento) {
    evento.preventDefault();
    if (!formNombre.trim() || !formCedula.trim()) return;

    setEnviando(true);
    setErrorRegistro('');
    setCopiadoOk(false);

    const entrenadorSeleccionadoId = String(formEntrenadorId || '').trim();
    if (
      entrenadorSeleccionadoId &&
      !entrenadoresDisponibles.some(
        (persona) => String(persona.id) === String(entrenadorSeleccionadoId),
      )
    ) {
      setEnviando(false);
      setErrorRegistro(
        esEn
          ? 'Select a valid trainer (company administrators are excluded).'
          : 'Selecciona un entrenador válido (los administradores de empresa quedan excluidos).',
      );
      return;
    }
    const passLimpia = formPasswordTemporal.trim();
    if (passLimpia.length < 8) {
      setEnviando(false);
      setErrorRegistro(
        esEn
          ? 'Temporary password is required and must be at least 8 characters.'
          : 'La contraseña temporal es obligatoria y debe tener al menos 8 caracteres.',
      );
      return;
    }

    const esUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sedeActivaId || '',
    );
    const payload = {
      fullName: formNombre.trim(),
      cedula: formCedula.trim(),
      nationalId: formCedula.trim(),
      phone: formTelefono.trim(),
      email: formCorreo.trim(),
      ...(formNacimiento ? { birthDate: formNacimiento } : {}),
      ...(formEdad !== '' ? { age: Number(formEdad) } : {}),
      ...(formSexo ? { biologicalSex: formSexo } : {}),
      ...(formTelEmergencia.trim() ? { emergencyPhone: formTelEmergencia.trim() } : {}),
      validUntil: formVencimiento,
      membershipExpiresAt: formVencimiento,
      assignedTrainerId: entrenadorSeleccionadoId || undefined,
      branchId: esUuid ? sedeActivaId : undefined,
      ...(passLimpia ? { temporaryPassword: passLimpia } : {}),
    };

    try {
      const resp = await registrarMiembroEmpresa(payload);
      const dato = resp?.dato || resp || {};

      const entrenadorObj = mapaPersonal.get(String(entrenadorSeleccionadoId));
      const nuevoRegistro = {
        id: dato.id || dato.clientProfileId || `cli-${Date.now()}`,
        fullName: dato.fullName || payload.fullName,
        cedula: dato.cedula || dato.nationalId || payload.cedula,
        nationalId: dato.nationalId || dato.cedula || payload.nationalId,
        phone: dato.phone || payload.phone || '—',
        email: dato.email || payload.email || '—',
        membershipStatus: 'al_dia',
        membershipEndsAt: dato.membershipEndsAt || dato.validUntil || payload.validUntil,
        validUntil: dato.membershipEndsAt || dato.validUntil || payload.validUntil,
        assignedTrainerId: entrenadorSeleccionadoId || '',
        assignedTrainerName:
          dato.assignedTrainerName ||
          entrenadorObj?.fullName ||
          (entrenadorSeleccionadoId ? 'Entrenador asignado' : 'Sin asignar'),
        onboardingState: 'day_zero',
        pendingDayZero: true,
      };

      await cargarDatosEmpresa();
      setMiembrosRaw((prev) => {
        const idNuevo = String(nuevoRegistro.id || '');
        const cedulaNueva = String(nuevoRegistro.nationalId || nuevoRegistro.cedula || '').trim();
        const emailNuevo = String(nuevoRegistro.email || '').trim().toLowerCase();
        const yaExiste = prev.some((item) => {
          if (idNuevo && String(item.id || item.clientProfileId || '') === idNuevo) {
            return true;
          }
          const cedulaItem = String(item.nationalId || item.cedula || '').trim();
          if (cedulaNueva && cedulaNueva !== '—' && cedulaItem === cedulaNueva) {
            return true;
          }
          const emailItem = String(item.email || item.correo || '').trim().toLowerCase();
          if (emailNuevo && emailNuevo !== '—' && emailItem === emailNuevo) {
            return true;
          }
          return false;
        });
        return yaExiste ? prev : [nuevoRegistro, ...prev];
      });

      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.sem.fit';
      const tokenDemo = dato.activationToken || dato.token || '';
      const linkFinal =
        dato.activationLink ||
        dato.activationUrl ||
        (tokenDemo ? `${origin}/activar/${tokenDemo}` : '');
      setEnlaceActivacion(linkFinal);
      setCredencialesCreadas({
        fullName: dato.member?.fullName || payload.fullName,
        email: dato.member?.email || payload.email,
        temporaryPassword: dato.temporaryPassword || null,
        activationLink: linkFinal,
      });

      setFormNombre('');
      setFormCedula('');
      setFormTelefono('');
      setFormCorreo('');
      setFormNacimiento('');
      setFormEdad('');
      setFormSexo('');
      setFormTelEmergencia('');
      setFormPasswordTemporal('');
    } catch (err) {
      setErrorRegistro(
        err?.mensaje || err?.message || (esEn ? 'Could not register member.' : 'No se pudo registrar al cliente.'),
      );
    } finally {
      setEnviando(false);
    }
  }

  async function copiarEnlaceActivacion() {
    if (!enlaceActivacion) return;
    const origen = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://app.sem.fit';
    const texto = credencialesCreadas
      ? [
          `¡Hola ${credencialesCreadas.fullName || 'Cliente'}!`,
          `Tu perfil en SEM ya está activo (Cliente).`,
          '',
          `🔗 Acceso web: ${origen}/login`,
          `📧 Correo: ${credencialesCreadas.email || '—'}`,
          credencialesCreadas.temporaryPassword
            ? `🔑 Contraseña temporal: ${credencialesCreadas.temporaryPassword}`
            : `🔑 Tu cuenta previa en SEM quedó vinculada (conservas tu contraseña actual).`,
          `🛡️ Activar cuenta / cambiar contraseña (válido 48 h): ${enlaceActivacion}`,
          '',
          '— Equipo SEM',
        ].join('\n')
      : enlaceActivacion;
    try {
      await navigator.clipboard?.writeText?.(texto);
      setCopiadoOk(true);
    } catch {
      setCopiadoOk(true);
    }
  }

  async function manejarGuardarEdicion(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    if (!miembroEditando) return;
    if (!miembroEditando.fullName.trim() || miembroEditando.fullName.trim().length < 2) {
      setErrorEdicion(esEn ? 'Full name must have at least 2 characters.' : 'El nombre completo debe tener al menos 2 caracteres.');
      return;
    }
    if (!miembroEditando.nationalId.trim() || miembroEditando.nationalId.trim().length < 3) {
      setErrorEdicion(esEn ? 'National ID must have at least 3 characters.' : 'La cédula debe tener al menos 3 caracteres.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(miembroEditando.email.trim())) {
      setErrorEdicion(esEn ? 'Enter a valid email.' : 'Ingresa un correo electrónico válido.');
      return;
    }
    setGuardandoEdicion(true);
    setErrorEdicion('');
    try {
      await actualizarMiembro(miembroEditando.id, {
        fullName: miembroEditando.fullName.trim(),
        nationalId: miembroEditando.nationalId.trim(),
        phone: miembroEditando.phone.trim() || null,
        email: miembroEditando.email.trim(),
        birthDate: miembroEditando.birthDate || null,
        age: miembroEditando.age !== '' && miembroEditando.age !== null ? Number(miembroEditando.age) : null,
        biologicalSex: miembroEditando.biologicalSex || null,
        emergencyPhone: miembroEditando.emergencyPhone.trim() || null,
        assignedTrainerId: miembroEditando.assignedTrainerId || null,
      });
      setMiembroEditando(null);
      await cargarDatosEmpresa();
    } catch (err) {
      const detalle = Array.isArray(err?.detalles) && err.detalles[0]?.mensaje;
      setErrorEdicion(detalle || err?.mensaje || (esEn ? 'Could not update member.' : 'No se pudieron guardar los cambios.'));
    } finally {
      setGuardandoEdicion(false);
    }
  }

  async function manejarConfirmarEliminar() {
    if (!miembroEliminando) return;
    setEliminandoMiembro(true);
    try {
      await eliminarMiembro(miembroEliminando.id);
      setMiembrosRaw((prev) =>
        prev.filter((item) => String(item.id || item.clientProfileId) !== String(miembroEliminando.id)),
      );
      setMiembroEliminando(null);
      await cargarDatosEmpresa();
    } catch (err) {
      setErrorRegistro(err?.mensaje || (esEn ? 'Could not delete member.' : 'No se pudo eliminar al cliente.'));
      setMiembroEliminando(null);
    } finally {
      setEliminandoMiembro(false);
    }
  }

  const kpis = [
    {
      titulo: te('resumen.kpiAforo'),
      valor: metricas.aforoActual,
      meta: te('resumen.kpiAforoMeta'),
      tono: 'text-accent',
      dot: 'bg-accent',
    },
    {
      titulo: te('resumen.kpiEntrenadores'),
      valor: metricas.entrenadoresTurno,
      meta: te('resumen.kpiEntrenadoresMeta'),
      tono: 'text-olive',
      dot: 'bg-olive',
    },
    {
      titulo: te('resumen.kpiRetencion'),
      valor: `+${metricas.reactivadosMes}`,
      meta: te('resumen.kpiRetencionMeta'),
      tono: 'text-ink',
      dot: 'bg-ink',
    },
    {
      titulo: te('resumen.kpiMaquinas'),
      valor: metricas.maquinasReparacion,
      meta: te('resumen.kpiMaquinasMeta'),
      tono: 'text-amber',
      dot: 'bg-amber',
    },
  ];

  const filtrosEstado = [
    { id: 'todos', etiqueta: esEn ? 'All' : 'Todos' },
    { id: 'al_dia', etiqueta: esEn ? 'Up to date' : 'Al día' },
    { id: 'en_gracia', etiqueta: esEn ? 'Grace period' : 'En gracia' },
    { id: 'vencido', etiqueta: esEn ? 'Overdue' : 'Vencidos' },
  ];

  function pillEstado(estado) {
    if (estado === 'en_gracia') {
      return {
        texto: esEn ? 'Grace period' : 'En gracia',
        clases: 'border-[#B47B2B]/40 bg-[#B47B2B]/12 text-[#7D5318]',
      };
    }
    if (estado === 'vencido') {
      return {
        texto: esEn ? 'Overdue' : 'Vencido',
        clases: 'border-[#A52D23]/40 bg-[#A52D23]/12 text-[#8E231A]',
      };
    }
    return {
      texto: esEn ? 'Up to date' : 'Al día',
      clases: 'border-[#45624A]/40 bg-[#45624A]/12 text-[#334B37]',
    };
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">
            {esEn ? 'DAILY OPERATIONS' : 'OPERACIÓN DIARIA'}
          </p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('resumen.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{te('resumen.subtitulo')}</p>
        </div>

        <Boton
          variante="acento"
          onClick={() => {
            setEnlaceActivacion('');
            setCopiadoOk(false);
            setErrorRegistro('');
            setModalAbierto(true);
          }}
        >
          {esEn ? '+ Register new member' : '+ Registrar nuevo cliente'}
        </Boton>
      </header>

      <section
        aria-label={te('resumen.titulo')}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        {kpis.map((kpi) => (
          <TarjetaWashi
            key={kpi.titulo}
            as="article"
            variante="compacta"
            className="flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="sem-meta text-[11px] font-semibold text-muted">{kpi.titulo}</p>
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${kpi.dot}`} />
            </div>
            <p className={`sem-tabular font-serif text-3xl font-semibold ${kpi.tono}`}>
              {kpi.valor}
            </p>
            <p className="text-xs text-muted">{kpi.meta}</p>
          </TarjetaWashi>
        ))}
      </section>

      {/* Panel de Gráficas Wabi-Sabi (SVG puro) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <GraficaMembresiasDonut
          alDia={conteoMembresias.alDia}
          enGracia={conteoMembresias.enGracia}
          vencidos={conteoMembresias.vencidos}
          idioma={idioma}
        />
        <GraficaTendenciaSemanal
          serie={serieTendencia}
          reactivadosMes={metricas.reactivadosMes}
          idioma={idioma}
        />
      </div>

      <GraficaSaturacionSala bloques={bloques} />

      {/* Gestión Administrativa de Clientes (SIN datos físicos ni clínicos) */}
      <TarjetaWashi as="section" aria-labelledby="resumen-clientes-titulo" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="sem-meta text-[11px] font-semibold text-accent">
              {esEn ? 'ADMINISTRATIVE DIRECTORY · NO CLINICAL DATA' : 'GESTIÓN ADMINISTRATIVA · SIN DATOS CLÍNICOS'}
            </p>
            <h2 id="resumen-clientes-titulo" className="sem-serif mt-0.5 text-2xl text-ink">
              {esEn ? 'Members & Day 0 assignment' : 'Clientes y asignación inicial'}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {esEn
                ? 'Administrative overview only (contact, membership status, and assigned trainer). Physical evaluations live privately in the trainer portal.'
                : 'Vista exclusivamente administrativa (contacto, vigencia y entrenador asignado). Las evaluaciones físicas y clínicas viven únicamente en el portal del entrenador.'}
            </p>
          </div>

          <Boton
            variante="primario"
            tamano="sm"
            onClick={() => {
              setEnlaceActivacion('');
              setCopiadoOk(false);
              setErrorRegistro('');
              setModalAbierto(true);
            }}
          >
            {esEn ? 'Registrar nuevo cliente' : 'Registrar nuevo cliente'}
          </Boton>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <label htmlFor={busquedaId} className="sr-only">
              {esEn ? 'Search by name, ID or email' : 'Buscar por nombre, cédula o correo'}
            </label>
            <input
              id={busquedaId}
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={
                esEn ? 'Search name, ID or email…' : 'Buscar por nombre, cédula o correo…'
              }
              className="min-h-[44px] w-full rounded-xl border border-line bg-paper px-3.5 py-2 text-sm text-ink"
            />
          </div>

          <div
            role="group"
            aria-label={esEn ? 'Filter by membership status' : 'Filtrar por estado de membresía'}
            className="flex flex-wrap gap-2"
          >
            {filtrosEstado.map((f) => {
              const activo = filtroEstado === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setFiltroEstado(f.id)}
                  className={`min-h-[44px] cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    activo
                      ? 'border-ink bg-ink text-paper'
                      : 'border-line bg-paper text-ink hover:border-ink/40'
                  }`}
                >
                  {f.etiqueta}
                </button>
              );
            })}
          </div>
        </div>

        {miembrosFiltrados.length === 0 ? (
          <p role="status" className="rounded-xl border border-line bg-paper p-5 text-center text-sm text-muted">
            {esEn ? 'No members match the selected filter.' : 'No hay clientes con el filtro o búsqueda actual.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-[11px] uppercase tracking-wider text-muted">
                  <th scope="col" className="px-4 py-3">{esEn ? 'Name' : 'Nombre'}</th>
                  <th scope="col" className="px-4 py-3">{esEn ? 'ID' : 'Cédula'}</th>
                  <th scope="col" className="px-4 py-3">{esEn ? 'Phone' : 'Teléfono'}</th>
                  <th scope="col" className="px-4 py-3">{esEn ? 'Email' : 'Correo'}</th>
                  <th scope="col" className="px-4 py-3">{esEn ? 'Status' : 'Estado'}</th>
                  <th scope="col" className="px-4 py-3">{esEn ? 'Expiration' : 'Vencimiento'}</th>
                  <th scope="col" className="px-4 py-3">{esEn ? 'Assigned trainer' : 'Entrenador asignado'}</th>
                  <th scope="col" className="px-4 py-3 text-right">{esEn ? 'Actions' : 'Acciones'}</th>
                </tr>
              </thead>
              <tbody>
                {miembrosFiltrados.map((m) => {
                  const pill = pillEstado(m.membershipStatus);
                  return (
                    <tr key={m.id} className="border-b border-line/70 last:border-b-0">
                      <td className="px-4 py-3 font-medium text-ink">{m.fullName}</td>
                      <td className="sem-tabular px-4 py-3 text-xs text-ink">{m.cedula}</td>
                      <td className="sem-tabular px-4 py-3 text-xs text-muted">{m.phone}</td>
                      <td className="px-4 py-3 text-xs text-muted">{m.email}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pill.clases}`}
                        >
                          {pill.texto}
                        </span>
                      </td>
                      <td className="sem-tabular px-4 py-3 text-xs text-ink">
                        {formatearVencimiento(m.validUntil, esEn)}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink">
                        {entrenadoresDisponibles.length > 0 && ES_UUID_RE.test(String(m.id || '')) ? (
                          <select
                            aria-label={`${esEn ? 'Assign trainer to' : 'Asignar entrenador a'} ${m.fullName}`}
                            value={m.assignedTrainerId || ''}
                            onChange={async (e) => {
                              const nuevoId = e.target.value || null;
                              try {
                                await asignarEntrenadorMiembro(m.id, nuevoId);
                                setMiembrosRaw((prev) =>
                                  prev.map((item) =>
                                    String(item.id || item.clientProfileId) === String(m.id)
                                      ? { ...item, assignedTrainerId: nuevoId }
                                      : item,
                                  ),
                                );
                              } catch {
                                // mantener estado previo si falla
                              }
                            }}
                            className="min-h-[34px] max-w-[190px] rounded-lg border border-line bg-paper px-2 py-1 text-xs font-medium text-ink"
                          >
                            <option value="">{esEn ? 'Unassigned' : 'Sin asignar'}</option>
                            {entrenadoresDisponibles.map((tr) => (
                              <option key={tr.id} value={tr.id}>
                                {tr.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-medium">{m.assignedTrainerName}</span>
                        )}
                        {m.pendienteDiaCero ? (
                          <span className="mt-0.5 block text-[11px] font-medium text-[#7D5318]">
                            {esEn ? 'Pending Day 0 evaluation' : 'Pendiente de evaluación Día 0'}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {ES_UUID_RE.test(String(m.id || '')) ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setErrorEdicion('');
                                setMiembroEditando({
                                  id: m.id,
                                  fullName: m.fullName === 'Cliente SEM' ? '' : m.fullName,
                                  nationalId: m.cedula === '—' ? '' : m.cedula,
                                  phone: m.phone === '—' ? '' : m.phone,
                                  email: m.email === '—' ? '' : m.email,
                                  birthDate: m.birthDate || '',
                                  age: m.age ?? calcularEdadDesdeFecha(m.birthDate || ''),
                                  biologicalSex: m.biologicalSex || '',
                                  emergencyPhone: m.emergencyPhone || '',
                                  assignedTrainerId: m.assignedTrainerId || '',
                                });
                              }}
                              className="cursor-pointer rounded-lg border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-ink hover:border-ink/40"
                            >
                              {esEn ? 'Edit' : 'Editar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setMiembroEliminando(m)}
                              className="cursor-pointer rounded-lg border border-accent/35 bg-paper px-2.5 py-1 text-xs font-semibold text-accent hover:bg-[#FDF2F1]"
                            >
                              {esEn ? 'Delete' : 'Eliminar'}
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaWashi>

      {/* Modal accesible: Registrar nuevo cliente */}
      <ModalAccesible
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={esEn ? 'Register new member' : 'Registrar nuevo cliente'}
        descripcion={
          esEn
            ? 'Creates the administrative account and assigns a trainer in Day 0 State.'
            : 'Crea el perfil administrativo y genera el enlace de activación PWA.'
        }
      >
        {enlaceActivacion ? (
          <div className="space-y-4">
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[#45624A]/40 bg-[#45624A]/10 p-4 text-sm text-ink"
            >
              <p className="font-semibold text-[#334B37]">
                {esEn
                  ? 'Member registered and assigned in Day 0 State.'
                  : 'Cliente registrado y asignado en Estado Día 0.'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {esEn
                  ? 'Share this personal PWA activation link with the member:'
                  : 'Comparte este enlace personal de activación PWA con el cliente:'}
              </p>
              <p className="mt-2 break-all rounded-lg border border-line bg-paper px-3 py-2 font-mono text-xs text-ink">
                {enlaceActivacion}
              </p>
              {credencialesCreadas?.temporaryPassword ? (
                <div className="mt-2.5 space-y-1 rounded-lg border border-line bg-paper px-3 py-2 text-xs">
                  <p>
                    <span className="text-muted">{esEn ? 'Email: ' : 'Correo: '}</span>
                    <strong className="font-mono text-ink">{credencialesCreadas.email}</strong>
                  </p>
                  <p>
                    <span className="text-muted">{esEn ? 'Temporary password: ' : 'Contraseña temporal: '}</span>
                    <strong className="font-mono text-accent">{credencialesCreadas.temporaryPassword}</strong>
                  </p>
                </div>
              ) : null}
            </div>

            <TarjetaQrDescargaPwa
              url={enlaceActivacion}
              titulo={esEn ? 'QR to download PWA & activate account' : 'QR para descargar la app y activar cuenta'}
              descripcion={
                esEn
                  ? 'Scan with the client phone camera to set their password and install the SEM PWA.'
                  : 'Escanea con el celular del cliente para que cree su contraseña e instale la app SEM.'
              }
              tamano="sm"
              mostrarEnlace={false}
            />

            <div className="flex flex-wrap justify-end gap-2">
              <Boton variante="oliva" onClick={copiarEnlaceActivacion}>
                {copiadoOk
                  ? esEn
                    ? '✓ Kit copied'
                    : '✓ Kit copiado'
                  : esEn
                    ? 'Copy WhatsApp kit'
                    : 'Copiar kit WhatsApp'}
              </Boton>
              <Boton variante="secundario" onClick={() => setModalAbierto(false)}>
                {te('comun.cerrar')}
              </Boton>
            </div>
          </div>
        ) : (
          <form onSubmit={manejarRegistrarCliente} className="space-y-3.5">
            <div>
              <label htmlFor={nombreId} className="block text-xs font-semibold text-ink">
                {esEn ? 'Full name' : 'Nombre completo'}
              </label>
              <input
                id={nombreId}
                type="text"
                required
                value={formNombre}
                onChange={(e) => setFormNombre(e.target.value)}
                placeholder="Ej. Valeria Castro Jiménez"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={cedulaId} className="block text-xs font-semibold text-ink">
                  {esEn ? 'ID number' : 'Número de cédula'}
                </label>
                <input
                  id={cedulaId}
                  type="text"
                  required
                  value={formCedula}
                  onChange={(e) => setFormCedula(e.target.value)}
                  placeholder="1-1589-0234"
                  className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>

              <div>
                <label htmlFor={telefonoId} className="block text-xs font-semibold text-ink">
                  {esEn ? 'Phone' : 'Teléfono'}
                </label>
                <input
                  id={telefonoId}
                  type="tel"
                  required
                  value={formTelefono}
                  onChange={(e) => setFormTelefono(e.target.value)}
                  placeholder="8800-1122"
                  className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={correoId} className="block text-xs font-semibold text-ink">
                  {esEn ? 'Email address' : 'Correo electrónico'}
                </label>
                <input
                  id={correoId}
                  type="email"
                  required
                  value={formCorreo}
                  onChange={(e) => setFormCorreo(e.target.value)}
                  placeholder="cliente@correo.cr"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>

              <div>
                <label htmlFor={vencimientoId} className="block text-xs font-semibold text-ink">
                  {esEn ? 'Membership expiration date' : 'Fecha de vencimiento'}
                </label>
                <input
                  id={vencimientoId}
                  type="date"
                  required
                  value={formVencimiento}
                  onChange={(e) => setFormVencimiento(e.target.value)}
                  className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="resumen-nac" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Birth date' : 'Fecha de nacimiento'}
                </label>
                <input
                  id="resumen-nac"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={formNacimiento}
                  onChange={(e) => {
                    const fecha = e.target.value;
                    setFormNacimiento(fecha);
                    setFormEdad(calcularEdadDesdeFecha(fecha));
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="resumen-edad" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Age (automatic)' : 'Edad (automática)'}
                </label>
                <input
                  id="resumen-edad"
                  type="text"
                  readOnly
                  value={formEdad ? `${formEdad} ${esEn ? 'yrs' : 'años'}` : ''}
                  placeholder={esEn ? 'Calculated from birth date' : 'Se calcula con la fecha'}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 text-sm text-muted"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="resumen-sexo" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Sex' : 'Sexo'}
                </label>
                <select
                  id="resumen-sexo"
                  value={formSexo}
                  onChange={(e) => setFormSexo(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                >
                  <option value="">{esEn ? 'Select...' : 'Seleccionar...'}</option>
                  <option value="male">{esEn ? 'Male' : 'Hombre'}</option>
                  <option value="female">{esEn ? 'Female' : 'Mujer'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="resumen-emergencia" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Emergency phone' : 'Tel. de emergencia'}
                </label>
                <input
                  id="resumen-emergencia"
                  type="tel"
                  value={formTelEmergencia}
                  onChange={(e) => setFormTelEmergencia(e.target.value)}
                  placeholder="8800-0000"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                />
              </div>
            </div>

            <div>
              <label htmlFor={entrenadorId} className="block text-xs font-semibold text-ink">
                {esEn ? 'Assigned trainer (optional)' : 'Entrenador asignado (opcional)'}
              </label>
              <select
                id={entrenadorId}
                value={formEntrenadorId}
                onChange={(e) => setFormEntrenadorId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              >
                <option value="">
                  {esEn ? 'Unassigned (assign later)' : 'Sin asignar (asignar después)'}
                </option>
                {entrenadoresDisponibles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 rounded-lg border border-line bg-paper px-3 py-2 text-[11px] text-muted">
                {entrenadoresDisponibles.length === 0
                  ? esEn
                    ? 'You can register this member now and assign a trainer later from this table or in Members.'
                    : 'Puedes registrar al cliente ahora sin entrenador y asignarle uno después desde esta misma lista o en Miembros.'
                  : esEn
                    ? 'Optional: assign a trainer now to place the member in Day 0 State, or leave unassigned and assign later.'
                    : 'Opcional: si seleccionas un entrenador, recibirá al cliente en Estado Día 0; si lo dejas sin asignar, podrás asignarlo después.'}
              </p>
            </div>

            <div>
              <label htmlFor="resumen-pass-temporal" className="block text-xs font-semibold text-ink">
                {esEn
                  ? 'Temporary password (min. 8 chars)'
                  : 'Contraseña temporal (mín. 8 caracteres)'}{' '}
                <span className="text-accent">*</span>
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="resumen-pass-temporal"
                  type="text"
                  required
                  minLength={8}
                  value={formPasswordTemporal}
                  onChange={(e) => setFormPasswordTemporal(e.target.value)}
                  placeholder={esEn ? 'Ex. Sem-AB1234!' : 'Ej. Sem-AB1234!'}
                  className="min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 font-mono text-sm text-ink"
                />
                <button
                  type="button"
                  onClick={() => setFormPasswordTemporal(generarClaveTemporal())}
                  className="shrink-0 cursor-pointer rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-ink/40"
                >
                  {esEn ? 'Generate' : 'Generar'}
                </button>
              </div>
            </div>

            {errorRegistro ? (
              <p role="alert" className="text-xs font-medium text-clinical-red">
                {errorRegistro}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Boton variante="secundario" onClick={() => setModalAbierto(false)}>
                {te('comun.cancelar')}
              </Boton>
              <Boton type="submit" variante="acento" cargando={enviando}>
                {esEn ? 'Register & generate link' : 'Registrar y generar enlace'}
              </Boton>
            </div>
          </form>
        )}
      </ModalAccesible>

      <ModalAccesible
        abierto={Boolean(miembroEditando)}
        onCerrar={() => setMiembroEditando(null)}
        titulo={esEn ? 'Edit member details' : 'Editar datos del cliente'}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setMiembroEditando(null)}>
              {te('comun.cancelar')}
            </Boton>
            <Boton variante="primario" cargando={guardandoEdicion} onClick={manejarGuardarEdicion}>
              {esEn ? 'Save changes' : 'Guardar cambios'}
            </Boton>
          </>
        }
      >
        {miembroEditando ? (
          <form onSubmit={manejarGuardarEdicion} className="space-y-3">
            {errorEdicion ? (
              <p role="alert" className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3 py-2 text-xs font-semibold text-accent">
                {errorEdicion}
              </p>
            ) : null}
            <div>
              <label htmlFor="resumen-edit-nombre" className="block text-xs font-semibold text-ink">
                {esEn ? 'Full name' : 'Nombre completo'} <span className="text-accent">*</span>
              </label>
              <input
                id="resumen-edit-nombre"
                type="text"
                required
                value={miembroEditando.fullName}
                onChange={(e) => setMiembroEditando((p) => ({ ...p, fullName: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="resumen-edit-cedula" className="block text-xs font-semibold text-ink">
                  {esEn ? 'National ID' : 'Cédula / ID'} <span className="text-accent">*</span>
                </label>
                <input
                  id="resumen-edit-cedula"
                  type="text"
                  required
                  value={miembroEditando.nationalId}
                  onChange={(e) => setMiembroEditando((p) => ({ ...p, nationalId: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="resumen-edit-tel" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Phone / WhatsApp' : 'Teléfono / WhatsApp'}
                </label>
                <input
                  id="resumen-edit-tel"
                  type="tel"
                  value={miembroEditando.phone}
                  onChange={(e) => setMiembroEditando((p) => ({ ...p, phone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="resumen-edit-email" className="block text-xs font-semibold text-ink">
                {esEn ? 'Email' : 'Correo electrónico'} <span className="text-accent">*</span>
              </label>
              <input
                id="resumen-edit-email"
                type="email"
                required
                value={miembroEditando.email}
                onChange={(e) => setMiembroEditando((p) => ({ ...p, email: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="resumen-edit-nac" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Birth date' : 'Fecha de nacimiento'}
                </label>
                <input
                  id="resumen-edit-nac"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={miembroEditando.birthDate || ''}
                  onChange={(e) => {
                    const fecha = e.target.value;
                    setMiembroEditando((p) => ({
                      ...p,
                      birthDate: fecha,
                      age: calcularEdadDesdeFecha(fecha),
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="resumen-edit-edad" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Age (automatic)' : 'Edad (automática)'}
                </label>
                <input
                  id="resumen-edit-edad"
                  type="text"
                  readOnly
                  value={miembroEditando.age ? `${miembroEditando.age} ${esEn ? 'yrs' : 'años'}` : ''}
                  placeholder={esEn ? 'Calculated from birth date' : 'Se calcula con la fecha'}
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="resumen-edit-sexo" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Sex' : 'Sexo'}
                </label>
                <select
                  id="resumen-edit-sexo"
                  value={miembroEditando.biologicalSex}
                  onChange={(e) => setMiembroEditando((p) => ({ ...p, biologicalSex: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  <option value="">{esEn ? 'Select...' : 'Seleccionar...'}</option>
                  <option value="male">{esEn ? 'Male' : 'Hombre'}</option>
                  <option value="female">{esEn ? 'Female' : 'Mujer'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="resumen-edit-emergencia" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Emergency phone' : 'Tel. de emergencia'}
                </label>
                <input
                  id="resumen-edit-emergencia"
                  type="tel"
                  value={miembroEditando.emergencyPhone}
                  onChange={(e) => setMiembroEditando((p) => ({ ...p, emergencyPhone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="resumen-edit-trainer" className="block text-xs font-semibold text-ink">
                {esEn ? 'Assigned trainer' : 'Entrenador asignado'}
              </label>
              <select
                id="resumen-edit-trainer"
                value={miembroEditando.assignedTrainerId || ''}
                onChange={(e) => setMiembroEditando((p) => ({ ...p, assignedTrainerId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                <option value="">{esEn ? 'Unassigned' : 'Sin asignar'}</option>
                {entrenadoresDisponibles.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.fullName}
                  </option>
                ))}
              </select>
            </div>
          </form>
        ) : null}
      </ModalAccesible>

      <ModalAccesible
        abierto={Boolean(miembroEliminando)}
        onCerrar={() => setMiembroEliminando(null)}
        titulo={esEn ? 'Delete member' : 'Eliminar cliente del gimnasio'}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setMiembroEliminando(null)}>
              {te('comun.cancelar')}
            </Boton>
            <Boton variante="acento" cargando={eliminandoMiembro} onClick={manejarConfirmarEliminar}>
              {esEn ? 'Yes, delete member' : 'Sí, eliminar cliente'}
            </Boton>
          </>
        }
      >
        {miembroEliminando ? (
          <p className="text-sm text-ink">
            {esEn
              ? `Confirm removing ${miembroEliminando.fullName} (${miembroEliminando.email}) from this gym? Their access will be revoked.`
              : `¿Confirmas que deseas eliminar a ${miembroEliminando.fullName} (${miembroEliminando.email}) de este gimnasio? Su acceso quedará revocado.`}
          </p>
        ) : null}
      </ModalAccesible>

      {/* Agente 9: Analista de Retención y Adherencia (agregados anónimos sin PII) */}
      <TarjetaInsightRetencionIa
        idioma={esEn ? 'en' : 'es'}
        metrics={{
          totalClients: metricas.totalMiembros || 0,
          active7d: metricas.aforoActual || 0,
          absent21dPlus: metricas.vencidos || 0,
          graceMembers: metricas.enGracia || 0,
          openMachineReports: metricas.maquinasReparacion || 0,
        }}
      />
    </div>
  );
}

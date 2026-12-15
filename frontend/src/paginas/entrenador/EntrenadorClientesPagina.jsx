import { useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useEntrenadorWebOpcional } from '../../componentes/entrenador/EntrenadorWebContexto.jsx';
import { ModalQrPwaCliente } from '../../componentes/entrenador/ModalQrPwaCliente.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useSesionOpcional } from '../../contextos/SesionContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  actualizarClienteEntrenador,
  crearClienteEntrenador,
  eliminarClienteEntrenador,
  listarBandejaIaEntrenador,
  listarClientesEntrenador,
  obtenerPisoEnVivoEntrenador,
} from '../../servicios/rutinasServicio.js';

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

function resolverEstadoCliente(cli, idsEnSala, idsPorAprobar) {
  const estadoRaw = String(
    cli?.approvalStatus || cli?.planState || cli?.state || cli?.appState || cli?.onboardingState || '',
  ).toLowerCase();
  const pagoRaw = String(cli?.paymentStatus || cli?.membershipStatus || '').toLowerCase();

  const idPerfil = cli?.clientProfileId || cli?.id;
  const idUsuario = cli?.userId;

  const enPisoVivo = Boolean(
    (idPerfil && idsEnSala.has(idPerfil)) || (idUsuario && idsEnSala.has(idUsuario)),
  );
  const enInboxPendiente = Boolean(idPerfil && idsPorAprobar.has(idPerfil));

  const esPropuestaIa =
    estadoRaw.includes('propuesta') ||
    estadoRaw === 'ai_proposal' ||
    cli?.hasAiProposal === true ||
    enInboxPendiente;
  const esDiaCero = estadoRaw === 'day_zero' || estadoRaw === 'dia_0';
  const esAprobado =
    !esPropuestaIa &&
    !esDiaCero &&
    (estadoRaw.includes('aprobado') ||
      estadoRaw === 'approved_by_trainer' ||
      estadoRaw === 'active' ||
      estadoRaw === 'active_plan');

  const enSala = typeof cli?.inGym === 'boolean' ? cli.inGym : enPisoVivo;

  const activoHoy =
    typeof cli?.inGym === 'boolean'
      ? cli.inGym
      : enPisoVivo || (esAprobado && !pagoRaw.includes('over') && !pagoRaw.includes('venc'));

  const porAprobar = esPropuestaIa || esDiaCero;

  const finCiclo =
    Boolean(cli?.expiring) ||
    pagoRaw.includes('venc') ||
    pagoRaw.includes('over') ||
    pagoRaw.includes('expir') ||
    pagoRaw === 'voided';

  return {
    esPropuestaIa,
    esDiaCero,
    esAprobado,
    enSala,
    activoHoy,
    porAprobar,
    finCiclo,
  };
}

export function EntrenadorClientesPagina() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { esModoPiso = false } = useOutletContext?.() || {};
  const sesion = useSesionOpcional();
  const entrenadorWeb = useEntrenadorWebOpcional();
  const { idioma } = useEntrenamientoI18n();
  const esEn = idioma === 'en';
  const base = slug ? `/g/${slug}/entrenador` : '/entrenador';

  const busquedaId = useId();
  const nombreId = useId();
  const correoId = useId();
  const telefonoId = useId();
  const metaId = useId();

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('all');
  const [idsEnSala, setIdsEnSala] = useState(() => new Set());
  const [idsPorAprobar, setIdsPorAprobar] = useState(() => new Set());
  const [modalLocalAbierto, setModalLocalAbierto] = useState(false);
  const [clienteQr, setClienteQr] = useState(null);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoCorreo, setNuevoCorreo] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [nuevaMeta, setNuevaMeta] = useState('');
  const [nuevaFechaNac, setNuevaFechaNac] = useState('');
  const [nuevaEdad, setNuevaEdad] = useState('');
  const [nuevoSexo, setNuevoSexo] = useState('');
  const [nuevoTelEmergencia, setNuevoTelEmergencia] = useState('');
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [creando, setCreando] = useState(false);
  const [avisoNuevo, setAvisoNuevo] = useState('');
  const [clienteEditando, setClienteEditando] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState('');
  const [clienteEliminando, setClienteEliminando] = useState(null);
  const [eliminandoCliente, setEliminandoCliente] = useState(false);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const resp = await listarClientesEntrenador({}, { signal });
      return extraerListaRespuesta(resp);
    },
    { datosIniciales: [] },
  );

  const cargarContextoOperativo = async (signal) => {
    const [pisoResp, inboxResp] = await Promise.all([
      obtenerPisoEnVivoEntrenador({}, signal ? { signal } : {}).catch(() => null),
      listarBandejaIaEntrenador({}, signal ? { signal } : {}).catch(() => null),
    ]);
    if (signal?.aborted) return;

    const presentes = extraerListaRespuesta(pisoResp, ['activeInFloor', 'items']);
    const nuevoEnSala = new Set();
    for (const p of presentes) {
      if (p?.clientProfileId) nuevoEnSala.add(p.clientProfileId);
      if (p?.userId) nuevoEnSala.add(p.userId);
      if (p?.id && !p?.clientProfileId) nuevoEnSala.add(p.id);
    }
    setIdsEnSala(nuevoEnSala);

    const alertasInbox = extraerListaRespuesta(inboxResp);
    const nuevoPorAprobar = new Set();
    for (const a of alertasInbox) {
      if (a?.type === 'ai_proposal' || a?.status === 'ai_proposal') {
        if (a?.clientProfileId) nuevoPorAprobar.add(a.clientProfileId);
        if (a?.clientId) nuevoPorAprobar.add(a.clientId);
      }
    }
    setIdsPorAprobar(nuevoPorAprobar);
  };

  useEffect(() => {
    const controlador = new AbortController();
    cargarContextoOperativo(controlador.signal);
    return () => {
      controlador.abort();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const alCrear = (ev) => {
      const creado = ev?.detail;
      if (!creado) return;
      setDatos((prev) => {
        const lista = Array.isArray(prev) ? prev : [];
        if (creado.id && lista.some((c) => c.id === creado.id)) return lista;
        return [creado, ...lista];
      });
    };
    const alActualizarPiso = () => {
      recargar();
      cargarContextoOperativo();
    };
    window.addEventListener('sem:cliente-creado', alCrear);
    window.addEventListener('sem:piso-actualizado', alActualizarPiso);
    return () => {
      window.removeEventListener('sem:cliente-creado', alCrear);
      window.removeEventListener('sem:piso-actualizado', alActualizarPiso);
    };
  }, [recargar, setDatos]);

  const clientes = useMemo(() => (Array.isArray(datos) ? datos : []), [datos]);

  const filtroActivoPiso =
    esModoPiso && filtroEstado === 'expiring' ? 'all' : filtroEstado;

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtroAplicado = esModoPiso ? filtroActivoPiso : filtroEstado;

    return clientes.filter((cli) => {
      const metaEstado = resolverEstadoCliente(cli, idsEnSala, idsPorAprobar);
      if (filtroAplicado === 'in_gym') {
        if (esModoPiso ? !metaEstado.enSala : !metaEstado.activoHoy) return false;
      }
      if (filtroAplicado === 'pending' && !metaEstado.porAprobar) {
        return false;
      }
      if (filtroAplicado === 'expiring' && (metaEstado.esDiaCero || !metaEstado.finCiclo)) return false;

      if (!q) return true;
      const nombre = String(cli.fullName || cli.name || cli.clientName || '').toLowerCase();
      if (esModoPiso) {
        return nombre.includes(q);
      }
      const email = String(cli.email || '').toLowerCase();
      const meta = String(cli.goalText || cli.primaryGoal || cli.goal || '').toLowerCase();
      return nombre.includes(q) || email.includes(q) || meta.includes(q);
    });
  }, [clientes, busqueda, filtroEstado, filtroActivoPiso, esModoPiso, idsEnSala, idsPorAprobar]);

  const esGimnasio = Boolean(entrenadorWeb?.enProveedor && entrenadorWeb?.workspaceTipo === 'gym');

  const eyebrowDinamico = useMemo(() => {
    const tenant = sesion?.entornoActivo?.tenantName || sesion?.entornoActivo?.name;
    if (esGimnasio) {
      return esEn
        ? `Gym roster · ${tenant || 'Gym Enterprise'}`
        : `Cartera de sede · ${tenant || 'Gimnasio Empresa'}`;
    }
    return tenant
      ? esEn
        ? `Roster · ${tenant}`
        : `Cartera · ${tenant}`
      : esEn
        ? 'Private roster · Independent Coach'
        : 'Cartera privada · Entrenador Individual';
  }, [esGimnasio, sesion?.entornoActivo?.tenantName, sesion?.entornoActivo?.name, esEn]);

  function manejarClickAgregarUsuario() {
    if (entrenadorWeb?.enProveedor && typeof entrenadorWeb.abrirModalAgregarUsuario === 'function') {
      entrenadorWeb.abrirModalAgregarUsuario();
      return;
    }
    setModalLocalAbierto(true);
  }

  async function manejarCrearClienteLocal(evento) {
    evento.preventDefault();
    if (!nuevoNombre.trim()) return;
    setCreando(true);
    setAvisoNuevo('');

    const payload = {
      fullName: nuevoNombre.trim(),
      email: nuevoCorreo.trim() || undefined,
      phone: nuevoTelefono.trim() || undefined,
      ...(nuevaFechaNac ? { birthDate: nuevaFechaNac } : {}),
      ...(nuevaEdad !== '' ? { age: Number(nuevaEdad) } : {}),
      ...(nuevoSexo ? { biologicalSex: nuevoSexo } : {}),
      ...(nuevoTelEmergencia.trim() ? { emergencyPhone: nuevoTelEmergencia.trim() } : {}),
      primaryGoal: nuevaMeta.trim() || 'Fuerza y salud articular',
      ...(nuevaPassword.trim() ? { temporaryPassword: nuevaPassword.trim() } : {}),
    };

    try {
      const resp = await crearClienteEntrenador(payload).catch(() => null);
      const creado = resp?.dato || {
        id: `cli-${Date.now()}`,
        fullName: payload.fullName,
        email: payload.email || null,
        state: 'DAY_ZERO',
        appState: 'day_zero',
        primaryGoal: payload.primaryGoal,
        frequency: '3 días/sem',
      };
      setDatos((prev) => [creado, ...(Array.isArray(prev) ? prev : [])]);
      setAvisoNuevo(
        esEn
          ? `${payload.fullName} added in Day 0 State.`
          : `${payload.fullName} agregado en Estado Día 0.`,
      );
      setNuevoNombre('');
      setNuevoCorreo('');
      setNuevoTelefono('');
      setNuevaMeta('');
      setNuevaFechaNac('');
      setNuevaEdad('');
      setNuevoSexo('');
      setNuevoTelEmergencia('');
      setNuevaPassword('');
      setModalLocalAbierto(false);
      setClienteQr(creado);
    } finally {
      setCreando(false);
    }
  }

  async function manejarGuardarEdicionCliente(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    if (!clienteEditando) return;
    if (!clienteEditando.fullName.trim() || clienteEditando.fullName.trim().length < 2) {
      setErrorEdicion(esEn ? 'Full name must have at least 2 characters.' : 'El nombre completo debe tener al menos 2 caracteres.');
      return;
    }
    if (clienteEditando.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clienteEditando.email.trim())) {
      setErrorEdicion(esEn ? 'Enter a valid email.' : 'Ingresa un correo electrónico válido.');
      return;
    }
    setGuardandoEdicion(true);
    setErrorEdicion('');
    try {
      const resp = await actualizarClienteEntrenador(clienteEditando.id, {
        fullName: clienteEditando.fullName.trim(),
        ...(clienteEditando.nationalId.trim() ? { nationalId: clienteEditando.nationalId.trim() } : {}),
        phone: clienteEditando.phone.trim() || null,
        ...(clienteEditando.email.trim() ? { email: clienteEditando.email.trim() } : {}),
        birthDate: clienteEditando.birthDate || null,
        age: clienteEditando.age !== '' && clienteEditando.age !== null ? Number(clienteEditando.age) : null,
        biologicalSex: clienteEditando.biologicalSex || null,
        emergencyPhone: clienteEditando.emergencyPhone.trim() || null,
        primaryGoal: clienteEditando.primaryGoal.trim() || null,
      });
      const actualizado = resp?.dato || {};
      setDatos((prev) =>
        (Array.isArray(prev) ? prev : []).map((item) =>
          String(item.id) === String(clienteEditando.id)
            ? {
                ...item,
                fullName: actualizado.fullName || clienteEditando.fullName.trim(),
                name: actualizado.fullName || clienteEditando.fullName.trim(),
                email: actualizado.email || clienteEditando.email.trim() || item.email,
                phone: actualizado.phone ?? clienteEditando.phone.trim(),
                nationalId: actualizado.nationalId || clienteEditando.nationalId.trim() || item.nationalId,
                birthDate: actualizado.birthDate ?? clienteEditando.birthDate,
                age: actualizado.age ?? clienteEditando.age,
                biologicalSex: actualizado.biologicalSex ?? clienteEditando.biologicalSex,
                emergencyPhone: actualizado.emergencyPhone ?? clienteEditando.emergencyPhone.trim(),
                primaryGoal: actualizado.primaryGoal ?? clienteEditando.primaryGoal.trim(),
              }
            : item,
        ),
      );
      setAvisoNuevo(esEn ? 'Client updated.' : 'Datos del cliente actualizados.');
      setClienteEditando(null);
    } catch (err) {
      const detalle = Array.isArray(err?.detalles) && err.detalles[0]?.mensaje;
      setErrorEdicion(detalle || err?.mensaje || (esEn ? 'Could not update client.' : 'No se pudieron guardar los cambios.'));
    } finally {
      setGuardandoEdicion(false);
    }
  }

  async function manejarEliminarCliente() {
    if (!clienteEliminando) return;
    setEliminandoCliente(true);
    try {
      await eliminarClienteEntrenador(clienteEliminando.id);
      setDatos((prev) => (Array.isArray(prev) ? prev : []).filter((item) => String(item.id) !== String(clienteEliminando.id)));
      setAvisoNuevo(esEn ? 'Client removed.' : 'Cliente eliminado de tu cartera.');
      setClienteEliminando(null);
    } catch (err) {
      setAvisoNuevo(err?.mensaje || (esEn ? 'Could not delete client.' : 'No se pudo eliminar el cliente.'));
      setClienteEliminando(null);
    } finally {
      setEliminandoCliente(false);
    }
  }

  const filtrosEstudio = [
    { id: 'all', etiqueta: esEn ? 'All' : 'Todos' },
    { id: 'in_gym', etiqueta: esEn ? 'Active today' : 'Activos hoy' },
    { id: 'pending', etiqueta: esEn ? 'AI Proposal' : 'Propuesta IA' },
    { id: 'expiring', etiqueta: esEn ? 'End of cycle' : 'Fin de ciclo' },
  ];

  const filtrosPiso = [
    { id: 'all', etiqueta: esEn ? 'All' : 'Todos' },
    { id: 'in_gym', etiqueta: esEn ? 'On floor' : 'En sala' },
    { id: 'pending', etiqueta: esEn ? 'To approve' : 'Por aprobar' },
  ];

  return (
    <div className={esModoPiso ? 'view-fade space-y-4' : 'space-y-8'}>
      {esModoPiso ? (
        <>
          <header className="flex items-center justify-between gap-3">
            <h1 className="font-serif text-[26px] leading-tight text-[#252520]">
              {esEn ? 'Clients' : 'Clientes'}
            </h1>
            {!esGimnasio ? (
              <button
                type="button"
                onClick={manejarClickAgregarUsuario}
                className="min-h-[36px] shrink-0 cursor-pointer rounded-xl bg-[#A52D23] px-3 py-1.5 text-xs font-semibold text-[#FAF9F5] transition-colors hover:bg-[#252520]"
              >
                {esEn ? '+ Add' : '+ Agregar'}
              </button>
            ) : null}
          </header>

          <div role="search" className="block space-y-3">
            <div>
              <label htmlFor={busquedaId} className="sr-only">
                {esEn ? 'Search client by name' : 'Buscar cliente por nombre'}
              </label>
              <input
                id={busquedaId}
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={esEn ? 'Search client by name...' : 'Buscar cliente por nombre...'}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DEDDD3] bg-[#FAF9F5] text-sm text-[#252520] placeholder:text-[#6B6B62] focus:border-[#252520] focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label={esEn ? 'Filter clients' : 'Filtrar clientes'}
              className="flex flex-wrap gap-2"
            >
              {filtrosPiso.map((f) => {
                const activo = filtroActivoPiso === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => setFiltroEstado(f.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                      activo
                        ? 'bg-[#252520] text-[#FAF9F5] border border-[#252520]'
                        : 'bg-[#FAF9F5] border border-[#DEDDD3] text-[#252520] hover:border-[#252520]/50'
                    }`}
                  >
                    {f.etiqueta}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <>
          <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="sem-meta text-xs font-semibold text-muted">{eyebrowDinamico}</p>
              <h1 className="sem-serif mt-1 text-3xl text-ink">
                {esEn ? 'Clients' : 'Clientes'}
              </h1>
            </div>

            <div className="flex w-full sm:w-auto flex-wrap items-center gap-3">
              <div className="w-full sm:w-60 min-w-0">
                <label htmlFor={busquedaId} className="sr-only">
                  {esEn ? 'Search client' : 'Buscar cliente'}
                </label>
                <input
                  id={busquedaId}
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder={esEn ? 'Search client...' : 'Buscar cliente...'}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="min-h-[42px] w-full rounded-xl border border-line bg-surface px-4 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                />
              </div>
              {!esGimnasio ? (
                <button
                  type="button"
                  onClick={manejarClickAgregarUsuario}
                  className="sword-terracotta min-h-[42px] cursor-pointer rounded-xl border border-accent bg-accent px-4 py-2 text-xs font-semibold text-surface transition hover:border-ink hover:bg-ink"
                >
                  {esEn ? '+ Add user' : '+ Agregar usuario'}
                </button>
              ) : (
                <span className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-muted">
                  {esEn ? 'Member onboarding managed by Gym' : 'Altas gestionadas por Sede'}
                </span>
              )}
            </div>
          </header>

          <div
            role="group"
            aria-label={esEn ? 'Filter clients' : 'Filtrar clientes'}
            className="flex flex-wrap gap-2"
          >
            {filtrosEstudio.map((f) => {
              const activo = filtroEstado === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setFiltroEstado(f.id)}
                  className={`min-h-[38px] cursor-pointer rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    activo
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-ink hover:border-ink/50'
                  }`}
                >
                  {f.etiqueta}
                </button>
              );
            })}
          </div>
        </>
      )}

      {avisoNuevo ? (
        <p
          role="status"
          className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-2.5 text-xs font-medium text-ink"
        >
          {avisoNuevo}
        </p>
      ) : null}

      <EstadoVista
        estado={estado}
        tituloVacio={esEn ? 'No assigned clients.' : 'No hay clientes asignados.'}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        {clientesFiltrados.length === 0 ? (
          esModoPiso ? (
            <div
              role="status"
              className="rounded-2xl border border-[#DEDDD3] bg-[#FAF9F5] p-5 text-center"
            >
              <p className="text-sm text-[#6B6B62]">
                {esEn
                  ? 'No clients match this filter or search.'
                  : 'No hay clientes para este filtro o búsqueda.'}
              </p>
            </div>
          ) : (
            <TarjetaWashi role="status" className="text-center">
              <p className="text-sm text-muted">
                {esEn
                  ? 'No clients match this filter or search.'
                  : 'No hay clientes para este filtro o búsqueda.'}
              </p>
            </TarjetaWashi>
          )
        ) : esModoPiso ? (
          <div className="space-y-2.5">
            {clientesFiltrados.map((cli, idx) => {
              const idCliente = cli.id || cli.clientProfileId || `cli-${idx}`;
              const nombre = cli.fullName || cli.name || cli.clientName || 'Cliente SEM';
              const rutaFicha = `${base}/clientes/${encodeURIComponent(idCliente)}`;
              const estadoCli = resolverEstadoCliente(cli, idsEnSala, idsPorAprobar);

              return (
                <button
                  key={idCliente}
                  type="button"
                  onClick={() => navigate(rutaFicha)}
                  className="w-full cursor-pointer rounded-2xl bg-[#FAF9F5] border border-[#DEDDD3] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:border-[#252520] active:scale-[0.99]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-11 h-11 rounded-full bg-[#252520] text-[#FAF9F5] flex items-center justify-center font-serif text-sm font-semibold shrink-0"
                    >
                      {obtenerIniciales(nombre)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-[15px] text-[#252520]">
                        {nombre}
                      </span>
                      <span
                        className={`block text-xs mt-0.5 ${
                          estadoCli.enSala ? 'text-[#45624A] font-medium' : 'text-[#6B6B62]'
                        }`}
                      >
                        {estadoCli.enSala
                          ? esEn
                            ? '• On floor now'
                            : '• En sala ahora'
                          : esEn
                            ? '○ Off floor'
                            : '○ Fuera de sala'}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-[#252520]">
                    {esEn ? 'Open ›' : 'Abrir ›'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {clientesFiltrados.map((cli, idx) => {
              const idCliente = cli.id || cli.clientProfileId || `cli-${idx}`;
              const nombre = cli.fullName || cli.name || cli.clientName || 'Cliente SEM';
              const objetivo = cli.goalText || cli.primaryGoal || cli.goal || 'Fuerza e hipertrofia';
              const frecuencia = cli.frequency || '3–4 días/sem';
              const rutaFicha = `${base}/clientes/${encodeURIComponent(idCliente)}`;
              const estadoCli = resolverEstadoCliente(cli, idsEnSala, idsPorAprobar);

              const selloTexto = estadoCli.esPropuestaIa
                ? esEn
                  ? 'AI Proposal'
                  : 'Propuesta IA'
                : estadoCli.esDiaCero
                  ? esEn
                    ? 'Day 0'
                    : 'Día 0'
                  : esEn
                    ? 'Approved'
                    : 'Aprobado';
              const esOliva = !estadoCli.esPropuestaIa && !estadoCli.esDiaCero;

              return (
                <TarjetaWashi
                  key={idCliente}
                  as="div"
                  role="button"
                  tabIndex={0}
                  aria-label={`Abrir ficha de ${nombre}`}
                  onClick={() => navigate(rutaFicha)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(rutaFicha);
                    }
                  }}
                  className="flex cursor-pointer flex-col justify-between gap-5 transition-colors hover:border-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink font-serif text-lg text-surface">
                      {obtenerIniciales(nombre)}
                    </div>
                    <div className="min-w-0">
                      <h2 className="sem-serif truncate text-xl text-ink">{nombre}</h2>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {objetivo} · {frecuencia}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                    <span
                      className={
                        esOliva
                          ? 'stamp-olive inline-flex items-center gap-1.5 rounded-[2px] border-[1.5px] border-olive bg-olive/10 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.07em] uppercase text-olive'
                          : 'stamp-terracotta inline-flex items-center gap-1.5 rounded-[2px] border-[1.5px] border-accent bg-accent/5 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.07em] uppercase text-accent'
                      }
                    >
                      {selloTexto}
                    </span>
                    {!esGimnasio ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setErrorEdicion('');
                            setClienteEditando({
                              id: cliente.id,
                              fullName: nombre,
                              email: cliente.email || '',
                              phone: cliente.phone || cliente.telefono || '',
                              nationalId: cliente.nationalId || cliente.cedula || '',
                              birthDate: cliente.birthDate || cliente.birth_date || '',
                              age: cliente.age ?? calcularEdadDesdeFecha(cliente.birthDate || cliente.birth_date || ''),
                              biologicalSex: cliente.biologicalSex || '',
                              emergencyPhone: cliente.emergencyPhone || '',
                              primaryGoal: cliente.primaryGoal || '',
                            });
                          }}
                          className="cursor-pointer rounded-lg border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink/40"
                        >
                          {esEn ? 'Edit' : 'Editar'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setClienteEliminando({ id: cliente.id, fullName: nombre, email: cliente.email || '' });
                          }}
                          className="cursor-pointer rounded-lg border border-accent/35 bg-paper px-2.5 py-1 text-[11px] font-semibold text-accent hover:bg-[#FDF2F1]"
                        >
                          {esEn ? 'Delete' : 'Eliminar'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </TarjetaWashi>
              );
            })}
          </div>
        )}
      </EstadoVista>

      <ModalAccesible
        abierto={modalLocalAbierto}
        onCerrar={() => setModalLocalAbierto(false)}
        titulo="Agregar usuario"
        descripcion="Registra al cliente en Estado Día 0 para completar su evaluación y prescribir su plan."
      >
        <form onSubmit={manejarCrearClienteLocal} className="space-y-3.5">
          <div>
            <label htmlFor={nombreId} className="block text-xs font-semibold text-ink">
              Nombre completo
            </label>
            <input
              id={nombreId}
              type="text"
              required
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              placeholder="Ej. Elena Mora Solís"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={correoId} className="block text-xs font-semibold text-ink">
                Correo electrónico
              </label>
              <input
                id={correoId}
                type="email"
                value={nuevoCorreo}
                onChange={(e) => setNuevoCorreo(e.target.value)}
                placeholder="elena@correo.cr"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor={telefonoId} className="block text-xs font-semibold text-ink">
                Teléfono
              </label>
              <input
                id={telefonoId}
                type="tel"
                value={nuevoTelefono}
                onChange={(e) => setNuevoTelefono(e.target.value)}
                placeholder="8812-3456"
                className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="trainer-cli-nac" className="block text-xs font-semibold text-ink">
                Fecha de nacimiento
              </label>
              <input
                id="trainer-cli-nac"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={nuevaFechaNac}
                onChange={(e) => {
                  const fecha = e.target.value;
                  setNuevaFechaNac(fecha);
                  setNuevaEdad(calcularEdadDesdeFecha(fecha));
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="trainer-cli-edad" className="block text-xs font-semibold text-ink">
                Edad (automática)
              </label>
              <input
                id="trainer-cli-edad"
                type="text"
                readOnly
                value={nuevaEdad ? `${nuevaEdad} años` : ''}
                placeholder="Se calcula con la fecha"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 text-sm text-muted"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="trainer-cli-sexo" className="block text-xs font-semibold text-ink">
                Sexo
              </label>
              <select
                id="trainer-cli-sexo"
                value={nuevoSexo}
                onChange={(e) => setNuevoSexo(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              >
                <option value="">Seleccionar...</option>
                <option value="male">Hombre</option>
                <option value="female">Mujer</option>
              </select>
            </div>
            <div>
              <label htmlFor="trainer-cli-emergencia" className="block text-xs font-semibold text-ink">
                Tel. de emergencia
              </label>
              <input
                id="trainer-cli-emergencia"
                type="tel"
                value={nuevoTelEmergencia}
                onChange={(e) => setNuevoTelEmergencia(e.target.value)}
                placeholder="8800-0000"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor={metaId} className="block text-xs font-semibold text-ink">
              Objetivo principal
            </label>
            <input
              id={metaId}
              type="text"
              value={nuevaMeta}
              onChange={(e) => setNuevaMeta(e.target.value)}
              placeholder="Recomposición corporal y movilidad"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="trainer-cli-pass" className="block text-xs font-semibold text-ink">
              Contraseña temporal (mín. 8 caracteres) <span className="text-accent">*</span>
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="trainer-cli-pass"
                type="text"
                required
                minLength={8}
                value={nuevaPassword}
                onChange={(e) => setNuevaPassword(e.target.value)}
                placeholder="Ej. Sem-AB1234!"
                className="min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 font-mono text-sm text-ink"
              />
              <button
                type="button"
                onClick={() => setNuevaPassword(generarClaveTemporal())}
                className="shrink-0 cursor-pointer rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-ink/40"
              >
                Generar
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Boton variante="secundario" onClick={() => setModalLocalAbierto(false)}>
              Cancelar
            </Boton>
            <Boton type="submit" variante="acento" cargando={creando}>
              Crear cliente
            </Boton>
          </div>
        </form>
      </ModalAccesible>

      <ModalQrPwaCliente
        abierto={Boolean(clienteQr)}
        onCerrar={() => setClienteQr(null)}
        cliente={clienteQr}
      />

      <ModalAccesible
        abierto={Boolean(clienteEditando)}
        onCerrar={() => setClienteEditando(null)}
        titulo={esEn ? 'Edit client' : 'Editar datos del cliente'}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setClienteEditando(null)}>
              {esEn ? 'Cancel' : 'Cancelar'}
            </Boton>
            <Boton variante="primario" cargando={guardandoEdicion} onClick={manejarGuardarEdicionCliente}>
              {esEn ? 'Save changes' : 'Guardar cambios'}
            </Boton>
          </>
        }
      >
        {clienteEditando ? (
          <form onSubmit={manejarGuardarEdicionCliente} className="space-y-3">
            {errorEdicion ? (
              <p role="alert" className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3 py-2 text-xs font-semibold text-accent">
                {errorEdicion}
              </p>
            ) : null}
            <div>
              <label htmlFor="tr-edit-nombre" className="block text-xs font-semibold text-ink">
                {esEn ? 'Full name' : 'Nombre completo'} <span className="text-accent">*</span>
              </label>
              <input
                id="tr-edit-nombre"
                type="text"
                required
                value={clienteEditando.fullName}
                onChange={(e) => setClienteEditando((p) => ({ ...p, fullName: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tr-edit-tel" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Phone / WhatsApp' : 'Teléfono / WhatsApp'}
                </label>
                <input
                  id="tr-edit-tel"
                  type="tel"
                  value={clienteEditando.phone}
                  onChange={(e) => setClienteEditando((p) => ({ ...p, phone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="tr-edit-cedula" className="block text-xs font-semibold text-ink">
                  {esEn ? 'National ID' : 'Cédula / ID'}
                </label>
                <input
                  id="tr-edit-cedula"
                  type="text"
                  value={clienteEditando.nationalId}
                  onChange={(e) => setClienteEditando((p) => ({ ...p, nationalId: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="tr-edit-email" className="block text-xs font-semibold text-ink">
                {esEn ? 'Email' : 'Correo electrónico'}
              </label>
              <input
                id="tr-edit-email"
                type="email"
                value={clienteEditando.email}
                onChange={(e) => setClienteEditando((p) => ({ ...p, email: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tr-edit-nac" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Birth date' : 'Fecha de nacimiento'}
                </label>
                <input
                  id="tr-edit-nac"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={clienteEditando.birthDate || ''}
                  onChange={(e) => {
                    const fecha = e.target.value;
                    setClienteEditando((p) => ({
                      ...p,
                      birthDate: fecha,
                      age: calcularEdadDesdeFecha(fecha),
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="tr-edit-edad" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Age (automatic)' : 'Edad (automática)'}
                </label>
                <input
                  id="tr-edit-edad"
                  type="text"
                  readOnly
                  value={clienteEditando.age ? `${clienteEditando.age} ${esEn ? 'yrs' : 'años'}` : ''}
                  placeholder={esEn ? 'Calculated from birth date' : 'Se calcula con la fecha'}
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tr-edit-sexo" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Sex' : 'Sexo'}
                </label>
                <select
                  id="tr-edit-sexo"
                  value={clienteEditando.biologicalSex}
                  onChange={(e) => setClienteEditando((p) => ({ ...p, biologicalSex: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  <option value="">{esEn ? 'Select...' : 'Seleccionar...'}</option>
                  <option value="male">{esEn ? 'Male' : 'Hombre'}</option>
                  <option value="female">{esEn ? 'Female' : 'Mujer'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="tr-edit-emergencia" className="block text-xs font-semibold text-ink">
                  {esEn ? 'Emergency phone' : 'Tel. de emergencia'}
                </label>
                <input
                  id="tr-edit-emergencia"
                  type="tel"
                  value={clienteEditando.emergencyPhone}
                  onChange={(e) => setClienteEditando((p) => ({ ...p, emergencyPhone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="tr-edit-meta" className="block text-xs font-semibold text-ink">
                {esEn ? 'Primary goal' : 'Objetivo principal'}
              </label>
              <input
                id="tr-edit-meta"
                type="text"
                value={clienteEditando.primaryGoal}
                onChange={(e) => setClienteEditando((p) => ({ ...p, primaryGoal: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          </form>
        ) : null}
      </ModalAccesible>

      <ModalAccesible
        abierto={Boolean(clienteEliminando)}
        onCerrar={() => setClienteEliminando(null)}
        titulo={esEn ? 'Delete client' : 'Eliminar cliente'}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setClienteEliminando(null)}>
              {esEn ? 'Cancel' : 'Cancelar'}
            </Boton>
            <Boton variante="acento" cargando={eliminandoCliente} onClick={manejarEliminarCliente}>
              {esEn ? 'Yes, delete client' : 'Sí, eliminar cliente'}
            </Boton>
          </>
        }
      >
        {clienteEliminando ? (
          <p className="text-sm text-ink">
            {esEn
              ? `Confirm removing ${clienteEliminando.fullName} from your roster? Their access will be revoked.`
              : `¿Confirmas que deseas eliminar a ${clienteEliminando.fullName} de tu cartera? Su acceso quedará revocado.`}
          </p>
        ) : null}
      </ModalAccesible>
    </div>
  );
}

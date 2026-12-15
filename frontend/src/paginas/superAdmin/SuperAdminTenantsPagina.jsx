import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { TarjetaQrDescargaPwa } from '../../componentes/ui/TarjetaQrDescargaPwa.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  archivarTenantSuperAdmin,
  crearTenantSuperAdmin,
  listarTenantsSuperAdmin,
  reactivarTenant,
  reenviarInvitacionTenant,
  suspenderTenant,
} from '../../servicios/tenantServicio.js';

function generarSlugPreview(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function generarContrasenaLocal() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const pick = (chars, count) =>
    Array.from({ length: count }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `Sem-${pick(upper, 2)}${pick(digits, 2)}-${pick(lower, 3)}!`;
}

const FORM_INICIAL = {
  name: '',
  slug: '',
  tenantType: 'gym_b2b',
  currency: 'CRC',
  branchQuota: 1,
  ownerFullName: '',
  ownerEmail: '',
  ownerPhone: '',
  ownerPassword: '',
  sendWelcomeEmail: true,
};

export function SuperAdminTenantsPagina() {
  const { t, idioma } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [procesandoId, setProcesandoId] = useState(null);
  const [reenviandoId, setReenviandoId] = useState(null);
  const [archivandoId, setArchivandoId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('all');
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState(false);
  const [creandoTenant, setCreandoTenant] = useState(false);
  const [errorModal, setErrorModal] = useState('');
  const [avisoTenant, setAvisoTenant] = useState('');
  const [mostrarPass, setMostrarPass] = useState(true);
  const [formTenant, setFormTenant] = useState(FORM_INICIAL);
  const [resultadoCreacion, setResultadoCreacion] = useState(null);
  const [copiadoCampo, setCopiadoCampo] = useState('');

  useEffect(() => {
    const prefill = location.state?.prefill;
    if (!prefill) return;
    setFormTenant({
      ...FORM_INICIAL,
      name: prefill.name || '',
      slug: generarSlugPreview(prefill.name || ''),
      tenantType: prefill.tenantType === 'independent' ? 'independent' : 'gym_b2b',
      branchQuota: prefill.tenantType === 'independent' ? 1 : Number(prefill.branchQuota) || 1,
      ownerFullName: prefill.ownerFullName || prefill.name || '',
      ownerEmail: prefill.ownerEmail || '',
      ownerPhone: prefill.ownerPhone || '',
      ownerPassword: generarContrasenaLocal(),
      sendWelcomeEmail: true,
    });
    setResultadoCreacion(null);
    setErrorModal('');
    setMostrarPass(true);
    setModalNuevoAbierto(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const respuesta = await listarTenantsSuperAdmin({}, { signal });
      return extraerListaRespuesta(respuesta);
    },
    { datosIniciales: [] },
  );

  const tenants = Array.isArray(datos) ? datos : [];
  const tenantsFiltrados = tenants.filter((tenant) => {
    const tipoTenant =
      tenant.tenantType || tenant.tenant_type || (tenant.isFlagship ? 'flagship' : 'gym_b2b');
    if (filtroEstado === 'active' && tenant.status !== 'active') return false;
    if (filtroEstado === 'suspended' && tenant.status !== 'suspended') return false;
    if (filtroEstado === 'independent' && tipoTenant !== 'independent') return false;
    if (filtroEstado === 'gym_b2b' && tipoTenant !== 'gym_b2b' && tipoTenant !== 'flagship')
      return false;
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    return (
      String(tenant.name || '').toLowerCase().includes(q) ||
      String(tenant.slug || '').toLowerCase().includes(q)
    );
  });

  const slugEfectivo = generarSlugPreview(formTenant.slug || formTenant.name);
  const esEntrenadorIndep = formTenant.tenantType === 'independent';

  function abrirModalNuevoCliente() {
    setFormTenant({
      ...FORM_INICIAL,
      ownerPassword: generarContrasenaLocal(),
    });
    setResultadoCreacion(null);
    setErrorModal('');
    setCopiadoCampo('');
    setMostrarPass(true);
    setModalNuevoAbierto(true);
  }

  function cerrarModalNuevoCliente() {
    setModalNuevoAbierto(false);
    setResultadoCreacion(null);
    setErrorModal('');
    setCopiadoCampo('');
  }

  async function copiarTexto(texto, etiqueta) {
    if (!texto) return;
    try {
      await navigator.clipboard?.writeText(texto);
      setCopiadoCampo(etiqueta);
      setTimeout(() => setCopiadoCampo((prev) => (prev === etiqueta ? '' : prev)), 2500);
    } catch {
      setCopiadoCampo(etiqueta);
    }
  }

  async function alternarSuspension(tenant) {
    setProcesandoId(tenant.id);
    try {
      if (tenant.status === 'suspended') {
        await reactivarTenant(tenant.id);
      } else {
        await suspenderTenant(tenant.id, { reason: 'Pausa administrativa desde Super-Admin' });
      }
      setDatos((prev) =>
        (prev || []).map((item) =>
          item.id === tenant.id
            ? { ...item, status: item.status === 'suspended' ? 'active' : 'suspended' }
            : item,
        ),
      );
    } finally {
      setProcesandoId(null);
    }
  }

  async function manejarReenviarInvitacion(tenant) {
    setReenviandoId(tenant.id);
    setAvisoTenant('');
    try {
      const res = await reenviarInvitacionTenant(tenant.id);
      setResultadoCreacion(res?.dato || null);
      setModalNuevoAbierto(true);
      setAvisoTenant(`Nuevo enlace de acceso (48 h) generado para ${tenant.name}.`);
    } catch (err) {
      setAvisoTenant(err?.mensaje || 'No se pudo reenviar la invitación.');
    } finally {
      setReenviandoId(null);
    }
  }

  async function manejarArchivarTenant(tenant) {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`¿Archivar el cliente "${tenant.name}"? Se ocultará de la lista activa.`)
    ) {
      return;
    }
    setArchivandoId(tenant.id);
    setAvisoTenant('');
    try {
      await archivarTenantSuperAdmin(tenant.id);
      setDatos((prev) => (prev || []).filter((item) => item.id !== tenant.id));
      setAvisoTenant(`Cliente "${tenant.name}" archivado correctamente.`);
    } catch (err) {
      setAvisoTenant(err?.mensaje || 'No se pudo archivar el cliente.');
    } finally {
      setArchivandoId(null);
    }
  }

  async function manejarCrearTenant(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    if (!formTenant.name.trim()) {
      setErrorModal('Escribe el nombre del gimnasio o entrenador.');
      return;
    }
    if (!formTenant.ownerEmail.trim()) {
      setErrorModal('Escribe el correo electrónico de acceso del cliente.');
      return;
    }
    setCreandoTenant(true);
    setErrorModal('');
    setAvisoTenant('');
    try {
      const res = await crearTenantSuperAdmin({
        name: formTenant.name.trim(),
        slug: formTenant.slug.trim() || undefined,
        tenantType: formTenant.tenantType,
        currency: formTenant.currency,
        branchQuota: esEntrenadorIndep ? 1 : Number(formTenant.branchQuota) || 1,
        ownerFullName: formTenant.ownerFullName.trim() || formTenant.name.trim(),
        ownerEmail: formTenant.ownerEmail.trim(),
        ownerPhone: formTenant.ownerPhone.trim() || undefined,
        ownerPassword: formTenant.ownerPassword.trim() || undefined,
        sendWelcomeEmail: Boolean(formTenant.sendWelcomeEmail),
      });
      setResultadoCreacion(res?.dato || null);
      setAvisoTenant(`Cliente "${formTenant.name.trim()}" creado con su cuenta de acceso beta.`);
      recargar();
    } catch (err) {
      setErrorModal(err?.mensaje || 'No se pudo crear el cliente.');
    } finally {
      setCreandoTenant(false);
    }
  }

  function construirKitTexto(res) {
    if (!res) return '';
    const cuenta = res.ownerAccount || {};
    const rolLabel =
      cuenta.role === 'trainer' ? 'Entrenador Independiente' : 'Administrador de Gimnasio';
    return [
      `¡Hola ${cuenta.fullName || res.name}!`,
      `Tu perfil beta en SEM ya está activo (${res.name} · ${rolLabel}).`,
      ``,
      `🔗 Acceso web: ${res.loginUrl || `${window.location.origin}/login`}`,
      `📧 Correo: ${cuenta.email || '—'}`,
      cuenta.temporaryPassword
        ? `🔑 Contraseña temporal: ${cuenta.temporaryPassword}`
        : `🔑 Tu cuenta previa en SEM quedó vinculada (conservas tu contraseña actual).`,
      res.passwordChangeUrl
        ? `🛡️ Cambiar contraseña (válido 48 h): ${res.passwordChangeUrl}`
        : '',
      ``,
      `— Equipo SEM`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">MULTI-TENANT · CUOTAS IA</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{t('superAdmin.tenants.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{t('superAdmin.tenants.subtitulo')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SelloHanko tono="oliva">{t('superAdmin.tenants.pagosSinIa')}</SelloHanko>
          <Boton variante="primario" tamano="sm" onClick={abrirModalNuevoCliente}>
            {idioma === 'en' ? '+ New Client' : '+ Nuevo Cliente'}
          </Boton>
        </div>
      </div>

      {avisoTenant ? (
        <p
          role="status"
          className="rounded-xl border border-olive/30 bg-[#EEF3EE] px-4 py-2.5 text-sm text-[#334B37]"
        >
          {avisoTenant}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={
            idioma === 'en' ? 'Search by name or slug...' : 'Buscar por nombre o slug...'
          }
          aria-label={idioma === 'en' ? 'Search tenants' : 'Buscar tenants'}
          className="min-h-[44px] w-full max-w-xs rounded-xl border border-line bg-surface px-3.5 text-sm text-ink"
        />
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={idioma === 'en' ? 'Filter by category' : 'Filtrar por categoría'}
        >
          {[
            { id: 'all', label: idioma === 'en' ? 'All' : 'Todos' },
            { id: 'active', label: idioma === 'en' ? 'Active' : 'Activos' },
            { id: 'suspended', label: idioma === 'en' ? 'Suspended' : 'Suspendidos' },
            { id: 'independent', label: idioma === 'en' ? 'Trainers' : 'Entrenadores' },
            { id: 'gym_b2b', label: idioma === 'en' ? 'Gyms' : 'Gimnasios' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFiltroEstado(opt.id)}
              aria-pressed={filtroEstado === opt.id}
              className={`min-h-[40px] cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                filtroEstado === opt.id
                  ? 'border-ink bg-ink text-surface'
                  : 'border-line bg-surface text-ink hover:bg-paper'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <EstadoVista
        estado={estado}
        tituloVacio={t('superAdmin.tenants.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        {tenantsFiltrados.length === 0 ? (
          <TarjetaWashi className="py-10 text-center">
            <p className="sem-serif text-xl text-ink">
              {idioma === 'en'
                ? 'No clients match this filter'
                : 'No hay clientes en esta categoría'}
            </p>
            <p className="mt-1 text-xs text-muted">
              {idioma === 'en'
                ? 'Try another category or register a new client.'
                : 'Prueba con otro filtro o registra un nuevo cliente desde "+ Nuevo Cliente".'}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Boton variante="secundario" tamano="sm" onClick={() => setFiltroEstado('all')}>
                {idioma === 'en' ? 'Show all' : 'Ver todos'}
              </Boton>
            </div>
          </TarjetaWashi>
        ) : (
          <div className="grid gap-4">
            {tenantsFiltrados.map((tenant) => {
              const esFlagship = Boolean(tenant.isFlagship || tenant.slug === 'sem-flagship');
              const tipoTenant =
                tenant.tenantType || tenant.tenant_type || (esFlagship ? 'flagship' : 'gym_b2b');
              const usados = tenant.aiQuota?.usedRequests ?? 0;
              const limite = tenant.aiQuota?.monthlyRequestLimit ?? 100;
              const porcentaje = Math.min(100, Math.round((usados / Math.max(1, limite)) * 100));

              return (
                <TarjetaWashi
                  key={tenant.id}
                  as="article"
                  className={esFlagship ? 'border-accent/60' : ''}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="sem-serif text-2xl text-ink">{tenant.name}</h2>
                        <SelloHanko tono={tenant.status === 'active' ? 'oliva' : 'clinico'}>
                          {tenant.status}
                        </SelloHanko>
                        <SelloHanko tono="neutro">
                          {tipoTenant === 'independent' ? 'Entrenador' : 'Gimnasio B2B'}
                        </SelloHanko>
                        {esFlagship ? (
                          <SelloHanko tono="acento">
                            {t('superAdmin.tenants.flagshipBadge')}
                          </SelloHanko>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted">
                        /g/{tenant.slug} ·{' '}
                        {tenant.customBrandEnabled
                          ? t('superAdmin.tenants.identidadPersonalizada')
                          : t('superAdmin.tenants.identidadOficial')}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/super-admin/estudio-marca/${encodeURIComponent(tenant.id)}`}
                        className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-paper px-4 text-xs font-semibold text-ink hover:bg-surface"
                      >
                        {t('superAdmin.tenants.abrirEstudioMarca')}
                      </Link>
                      {!esFlagship ? (
                        <>
                          <Boton
                            variante="secundario"
                            tamano="sm"
                            cargando={reenviandoId === tenant.id}
                            onClick={() => manejarReenviarInvitacion(tenant)}
                          >
                            {idioma === 'en' ? 'Resend invite' : 'Reenviar invitación'}
                          </Boton>
                          <Boton
                            variante={tenant.status === 'suspended' ? 'oliva' : 'secundario'}
                            tamano="sm"
                            cargando={procesandoId === tenant.id}
                            onClick={() => alternarSuspension(tenant)}
                          >
                            {tenant.status === 'suspended'
                              ? t('superAdmin.tenants.reactivar')
                              : t('superAdmin.tenants.suspender')}
                          </Boton>
                          <Boton
                            variante="peligro"
                            tamano="sm"
                            cargando={archivandoId === tenant.id}
                            onClick={() => manejarArchivarTenant(tenant)}
                          >
                            {idioma === 'en' ? 'Archive' : 'Archivar'}
                          </Boton>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="sem-meta text-[11px] text-muted">
                        {t('superAdmin.tenants.sedes')}
                      </p>
                      <p className="sem-tabular mt-1 text-lg font-semibold text-ink">
                        {tenant.branchesCount ?? 1}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="sem-meta text-[11px] text-muted">
                        {t('superAdmin.tenants.entrenadores')}
                      </p>
                      <p className="sem-tabular mt-1 text-lg font-semibold text-ink">
                        {tenant.trainersCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="sem-meta text-[11px] text-muted">
                        {t('superAdmin.tenants.clientes')}
                      </p>
                      <p className="sem-tabular mt-1 text-lg font-semibold text-ink">
                        {tenant.clientsCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="sem-meta text-[11px] text-muted">
                        {t('superAdmin.tenants.cuotaIa')}
                      </p>
                      <p className="sem-tabular mt-1 text-sm font-semibold text-ink">
                        {usados} / {limite} ({porcentaje}%)
                      </p>
                      <p className="mt-1 text-[11px] text-olive">
                        {t('superAdmin.tenants.pagosSinIa')}
                      </p>
                    </div>
                  </div>
                </TarjetaWashi>
              );
            })}
          </div>
        )}
      </EstadoVista>

      <ModalAccesible
        abierto={modalNuevoAbierto}
        onCerrar={cerrarModalNuevoCliente}
        titulo={
          resultadoCreacion
            ? 'Cliente creado · Credenciales listas'
            : idioma === 'en'
              ? 'Register new client'
              : 'Dar de alta nuevo cliente'
        }
        pie={
          resultadoCreacion ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Link
                to={`/super-admin/estudio-marca/${encodeURIComponent(resultadoCreacion.slug || resultadoCreacion.id)}`}
                onClick={cerrarModalNuevoCliente}
                className="inline-flex min-h-[38px] items-center rounded-full border border-line bg-paper px-3.5 text-xs font-semibold text-ink hover:bg-surface"
              >
                Estudio de Marca
              </Link>
              <Boton
                variante="primario"
                tamano="sm"
                onClick={() => copiarTexto(construirKitTexto(resultadoCreacion), 'kit')}
              >
                {copiadoCampo === 'kit' ? '✓ Copiado' : 'Copiar kit WhatsApp'}
              </Boton>
              <Boton variante="secundario" tamano="sm" onClick={cerrarModalNuevoCliente}>
                Listo
              </Boton>
            </div>
          ) : (
            <>
              <Boton variante="secundario" onClick={cerrarModalNuevoCliente}>
                {t('comun.cancelar')}
              </Boton>
              <Boton
                variante="primario"
                disabled={
                  creandoTenant || !formTenant.name.trim() || !formTenant.ownerEmail.trim()
                }
                onClick={manejarCrearTenant}
              >
                {creandoTenant ? 'Creando cliente...' : 'Crear cliente y cuenta'}
              </Boton>
            </>
          )
        }
      >
        {resultadoCreacion ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-olive/35 bg-[#EEF3EE] p-3.5 text-xs text-[#334B37]">
              <p className="font-semibold">
                Espacio «{resultadoCreacion.name}» activado (/g/{resultadoCreacion.slug})
              </p>
              <p className="mt-1">
                {resultadoCreacion.emailDispatch?.sent
                  ? resultadoCreacion.emailDispatch.mocked
                    ? `Invitación beta preparada para ${resultadoCreacion.ownerAccount?.email} (modo local: copia el kit abajo para enviarlo directo por WhatsApp o correo).`
                    : `Correo beta enviado automáticamente a ${resultadoCreacion.ownerAccount?.email} con el enlace para cambiar contraseña.`
                  : 'Cuenta creada lista para entregar manualmente.'}
              </p>
            </div>

            {resultadoCreacion.ownerAccount ? (
              <div className="space-y-3 rounded-xl border border-line bg-paper p-4 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
                  <span className="font-semibold uppercase tracking-wider text-muted">
                    Cuenta de acceso del cliente
                  </span>
                  <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink">
                    {resultadoCreacion.ownerAccount.role === 'trainer'
                      ? 'Entrenador Independiente'
                      : 'Admin de Gimnasio'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-muted">Correo de acceso</p>
                    <p className="font-mono text-sm font-semibold text-ink">
                      {resultadoCreacion.ownerAccount.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copiarTexto(resultadoCreacion.ownerAccount.email, 'email')}
                    className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                  >
                    {copiadoCampo === 'email' ? '✓ Copiado' : 'Copiar'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-muted">Contraseña temporal</p>
                    <p className="font-mono text-sm font-semibold text-accent">
                      {resultadoCreacion.ownerAccount.temporaryPassword ||
                        'Cuenta existente vinculada (conserva su contraseña)'}
                    </p>
                  </div>
                  {resultadoCreacion.ownerAccount.temporaryPassword ? (
                    <button
                      type="button"
                      onClick={() =>
                        copiarTexto(resultadoCreacion.ownerAccount.temporaryPassword, 'pass')
                      }
                      className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                    >
                      {copiadoCampo === 'pass' ? '✓ Copiado' : 'Copiar'}
                    </button>
                  ) : null}
                </div>

                {resultadoCreacion.passwordChangeUrl ? (
                  <div className="border-t border-line pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-muted">
                        Enlace para cambiar contraseña (válido 48 h)
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          copiarTexto(resultadoCreacion.passwordChangeUrl, 'resetLink')
                        }
                        className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                      >
                        {copiadoCampo === 'resetLink' ? '✓ Copiado' : 'Copiar enlace'}
                      </button>
                    </div>
                    <p className="mt-1 break-all rounded-lg bg-surface p-2 font-mono text-[11px] text-ink">
                      {resultadoCreacion.passwordChangeUrl}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <TarjetaQrDescargaPwa
              url={
                resultadoCreacion.passwordChangeUrl ||
                (typeof window !== 'undefined' && window.location?.origin
                  ? `${window.location.origin}/g/${encodeURIComponent(resultadoCreacion.slug || '')}?instalar=1`
                  : '')
              }
              titulo="QR para descargar la app y configurar contraseña"
              descripcion="Pide al cliente que escanee este QR con su teléfono para configurar su contraseña e instalar la PWA de SEM."
              etiquetaEnlace="Enlace QR"
              tamano="sm"
              mostrarEnlace={false}
            />
          </div>
        ) : (
          <form onSubmit={manejarCrearTenant} className="space-y-4">
            {errorModal ? (
              <p
                role="alert"
                className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3.5 py-2 text-xs font-semibold text-accent"
              >
                {errorModal}
              </p>
            ) : null}

            {/* Bloque 1: Espacio / Organización */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-line pb-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  1. Organización o espacio
                </p>
                <span className="rounded-full bg-[#EEF3EE] px-2.5 py-0.5 text-[11px] font-semibold text-olive">
                  Rol: {esEntrenadorIndep ? 'Entrenador Independiente' : 'Admin de Gimnasio'}
                </span>
              </div>

              <div>
                <label htmlFor="nuevo-tenant-nombre" className="block text-xs font-semibold text-ink">
                  Nombre del gimnasio o coach <span className="text-accent">*</span>
                </label>
                <input
                  id="nuevo-tenant-nombre"
                  type="text"
                  required
                  value={formTenant.name}
                  onChange={(e) => setFormTenant((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ej. Estudio Fuerza Norte o Coach Andrea Solís"
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="nuevo-tenant-tipo" className="block text-xs font-semibold text-ink">
                    Tipo de cliente
                  </label>
                  <select
                    id="nuevo-tenant-tipo"
                    value={formTenant.tenantType}
                    onChange={(e) =>
                      setFormTenant((f) => ({
                        ...f,
                        tenantType: e.target.value,
                        branchQuota: e.target.value === 'independent' ? 1 : f.branchQuota,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  >
                    <option value="gym_b2b">Gimnasio B2B</option>
                    <option value="independent">Coach Independiente</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="nuevo-tenant-slug" className="block text-xs font-semibold text-ink">
                    Slug / subruta
                  </label>
                  <input
                    id="nuevo-tenant-slug"
                    type="text"
                    value={formTenant.slug}
                    onChange={(e) => setFormTenant((f) => ({ ...f, slug: e.target.value }))}
                    placeholder={slugEfectivo || 'estudio-fuerza-norte'}
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                  <p className="mt-0.5 text-[11px] text-muted">
                    URL: <span className="font-mono">/g/{slugEfectivo || 'tu-slug'}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="nuevo-tenant-moneda"
                    className="block text-xs font-semibold text-ink"
                  >
                    Moneda
                  </label>
                  <select
                    id="nuevo-tenant-moneda"
                    value={formTenant.currency}
                    onChange={(e) => setFormTenant((f) => ({ ...f, currency: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  >
                    <option value="CRC">CRC (Colones)</option>
                    <option value="USD">USD (Dólares)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="nuevo-tenant-sedes" className="block text-xs font-semibold text-ink">
                    Cuota de sedes
                  </label>
                  <input
                    id="nuevo-tenant-sedes"
                    type="number"
                    min={1}
                    max={50}
                    disabled={esEntrenadorIndep}
                    value={esEntrenadorIndep ? 1 : formTenant.branchQuota}
                    onChange={(e) => setFormTenant((f) => ({ ...f, branchQuota: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink disabled:opacity-60"
                  />
                  {esEntrenadorIndep ? (
                    <p className="mt-0.5 text-[11px] text-muted">1 espacio personal fijo</p>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Bloque 2: Cuenta de acceso del cliente */}
            <div className="space-y-3 pt-1">
              <div className="border-b border-line pb-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  2. Cuenta de acceso (Perfil Beta)
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="nuevo-owner-nombre" className="block text-xs font-semibold text-ink">
                    Nombre del titular
                  </label>
                  <input
                    id="nuevo-owner-nombre"
                    type="text"
                    value={formTenant.ownerFullName}
                    onChange={(e) => setFormTenant((f) => ({ ...f, ownerFullName: e.target.value }))}
                    placeholder="Ej. Andrea Solís"
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="nuevo-owner-email" className="block text-xs font-semibold text-ink">
                    Correo electrónico <span className="text-accent">*</span>
                  </label>
                  <input
                    id="nuevo-owner-email"
                    type="email"
                    required
                    value={formTenant.ownerEmail}
                    onChange={(e) => setFormTenant((f) => ({ ...f, ownerEmail: e.target.value }))}
                    placeholder="cliente@gimnasio.com"
                    className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="nuevo-owner-pass" className="block text-xs font-semibold text-ink">
                    Contraseña temporal
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMostrarPass((v) => !v)}
                      className="text-[11px] font-semibold text-muted hover:text-ink"
                    >
                      {mostrarPass ? 'Ocultar' : 'Mostrar'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormTenant((f) => ({ ...f, ownerPassword: generarContrasenaLocal() }))
                      }
                      className="rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold text-accent hover:bg-paper"
                    >
                      ⚡ Generar automática
                    </button>
                  </div>
                </div>
                <input
                  id="nuevo-owner-pass"
                  type={mostrarPass ? 'text' : 'password'}
                  value={formTenant.ownerPassword}
                  onChange={(e) => setFormTenant((f) => ({ ...f, ownerPassword: e.target.value }))}
                  placeholder="Si la dejas vacía, se genera automáticamente"
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-paper p-3 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={formTenant.sendWelcomeEmail}
                  onChange={(e) =>
                    setFormTenant((f) => ({ ...f, sendWelcomeEmail: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-line text-accent focus:ring-accent"
                />
                <span>
                  <strong className="block">Enviar invitación beta por correo electrónico</strong>
                  <span className="text-[11px] text-muted">
                    Incluye el acceso y un enlace seguro (48 h) para que el cliente cambie su contraseña.
                  </span>
                </span>
              </label>
            </div>
          </form>
        )}
      </ModalAccesible>
    </div>
  );
}

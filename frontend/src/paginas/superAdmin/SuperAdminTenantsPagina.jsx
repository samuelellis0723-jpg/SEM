import { useEffect, useMemo, useState } from 'react';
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
  actualizarCuotaIaTenant,
  archivarTenantSuperAdmin,
  crearTenantSuperAdmin,
  listarTenantsSuperAdmin,
  reactivarTenant,
  reenviarInvitacionTenant,
  suspenderTenant,
} from '../../servicios/tenantServicio.js';

function formatearTokensCorto(valor) {
  const n = Number(valor || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function obtenerMetricasTokens(tenant) {
  const inputTokens = Number(tenant?.aiUsage?.inputTokens ?? 0);
  const outputTokens = Number(tenant?.aiUsage?.outputTokens ?? 0);
  const totalTokens = Number(tenant?.aiUsage?.totalTokens ?? tenant?.aiQuota?.usedTokens ?? inputTokens + outputTokens);
  const limitTokens = Math.max(1000, Number(tenant?.aiQuota?.monthlyTokenLimit ?? tenant?.brandTokens?.aiMonthlyTokenLimit ?? 500000));
  const pct = Math.min(100, Math.round((totalTokens / limitTokens) * 100));
  const costUsd = Number(tenant?.aiUsage?.estimatedCostUsd ?? 0);
  const requests = Number(tenant?.aiUsage?.totalRequests ?? tenant?.aiQuota?.usedRequests ?? 0);
  return { inputTokens, outputTokens, totalTokens, limitTokens, pct, costUsd, requests };
}

function construirUnidadesSedes(tenants, modoVista = 'sedes') {
  const items = [];
  for (const tItem of tenants) {
    const mTenant = obtenerMetricasTokens(tItem);
    const branches = Array.isArray(tItem.branches) ? tItem.branches : [];
    const tieneMultiSedeReal =
      modoVista === 'sedes' &&
      branches.length > 0 &&
      !(branches.length === 1 && branches[0].isSyntheticPrimary);

    if (tieneMultiSedeReal) {
      for (const br of branches) {
        const inputTokens = Number(br.inputTokens ?? 0);
        const outputTokens = Number(br.outputTokens ?? 0);
        const totalTokens = Number(br.totalTokens ?? inputTokens + outputTokens);
        const limitTokens = Math.max(
          1000,
          Number(
            tItem?.aiQuota?.branchTokenLimits?.[br.id] ??
              br.monthlyTokenLimit ??
              mTenant.limitTokens,
          ),
        );
        const pct = Math.min(100, Math.round((totalTokens / limitTokens) * 100));
        const etiqueta =
          branches.length > 1 ? `${tItem.name} · ${br.name}` : `${tItem.name} (${br.name})`;
        items.push({
          key: `${tItem.id}::${br.id}`,
          tenantId: tItem.id,
          tenantName: tItem.name,
          branchId: branches.length > 1 || br.id !== tItem.id ? br.id : null,
          branchName: br.name,
          name: etiqueta,
          slug: tItem.slug,
          status: tItem.status,
          inputTokens,
          outputTokens,
          totalTokens,
          limitTokens,
          pct,
          costUsd: Number(br.estimatedCostUsd ?? 0),
          requests: Number(br.totalRequests ?? 0),
        });
      }
    } else {
      items.push({
        key: tItem.id,
        tenantId: tItem.id,
        tenantName: tItem.name,
        branchId: null,
        branchName: null,
        name: tItem.name,
        slug: tItem.slug,
        status: tItem.status,
        ...mTenant,
      });
    }
  }
  return items;
}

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
  const [modoVistaTokens, setModoVistaTokens] = useState('sedes');
  const [sedeSeleccionadaId, setSedeSeleccionadaId] = useState('');
  const [limiteInput, setLimiteInput] = useState('');
  const [guardandoLimite, setGuardandoLimite] = useState(false);
  const [editandoTarjetaId, setEditandoTarjetaId] = useState(null);
  const [limiteTarjetaInput, setLimiteTarjetaInput] = useState('');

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

  const resumenTokensGlobal = useMemo(() => {
    let totalInput = 0;
    let totalOutput = 0;
    let totalTokens = 0;
    let totalLimit = 0;
    let totalCostUsd = 0;
    let totalRequests = 0;
    let maxSedeTokens = 1;

    for (const tItem of tenants) {
      const m = obtenerMetricasTokens(tItem);
      totalInput += m.inputTokens;
      totalOutput += m.outputTokens;
      totalTokens += m.totalTokens;
      totalLimit += m.limitTokens;
      totalCostUsd += m.costUsd;
      totalRequests += m.requests;
    }

    const unidades = construirUnidadesSedes(tenants, modoVistaTokens);
    for (const u of unidades) {
      if (u.totalTokens > maxSedeTokens) maxSedeTokens = u.totalTokens;
    }
    unidades.sort((a, b) => b.totalTokens - a.totalTokens);

    const pctGlobal = totalLimit > 0 ? Math.min(100, Math.round((totalTokens / totalLimit) * 100)) : 0;

    return {
      totalInput,
      totalOutput,
      totalTokens,
      totalLimit,
      totalCostUsd,
      totalRequests,
      pctGlobal,
      maxSedeTokens,
      totalSedes: unidades.length,
      porSede: unidades,
    };
  }, [tenants, modoVistaTokens]);

  const sedeActiva = useMemo(() => {
    const lista = resumenTokensGlobal.porSede;
    if (!lista.length) return null;
    const encontrada = lista.find(
      (item) => item.key === sedeSeleccionadaId || item.tenantId === sedeSeleccionadaId,
    );
    return encontrada || lista[0];
  }, [resumenTokensGlobal.porSede, sedeSeleccionadaId]);

  const claveSedeActiva = sedeActiva?.key || '';
  const limiteSedeActiva = sedeActiva?.limitTokens ?? 500000;

  useEffect(() => {
    if (!claveSedeActiva) return;
    setSedeSeleccionadaId((prev) => (prev === claveSedeActiva ? prev : claveSedeActiva));
    setLimiteInput(String(limiteSedeActiva));
  }, [claveSedeActiva, limiteSedeActiva]);

  async function guardarLimiteTokens(objetivo, nuevoValorRaw, branchIdExplicito = null) {
    if (!objetivo) return;
    const tenantIdDestino = objetivo.tenantId || objetivo.id;
    const branchIdDestino = branchIdExplicito ?? objetivo.branchId ?? null;
    const nombreDestino = objetivo.name || objetivo.tenantName || 'Sede';
    const valorNumerico = Math.round(Number(nuevoValorRaw));
    if (!Number.isFinite(valorNumerico) || valorNumerico < 1000) {
      setAvisoTenant(
        idioma === 'en'
          ? 'Token limit must be at least 1,000 tokens.'
          : 'El límite máximo de tokens debe ser al menos 1,000.',
      );
      return;
    }
    setGuardandoLimite(true);
    setAvisoTenant('');
    try {
      const payload = branchIdDestino
        ? { monthlyTokenLimit: valorNumerico, branchId: branchIdDestino }
        : { monthlyTokenLimit: valorNumerico };
      await actualizarCuotaIaTenant(tenantIdDestino, payload);
      setDatos((prev) =>
        (prev || []).map((item) => {
          if (item.id !== tenantIdDestino) return item;
          if (branchIdDestino) {
            const nuevosBranchLimits = {
              ...(item.aiQuota?.branchTokenLimits || {}),
              [branchIdDestino]: valorNumerico,
            };
            const nuevasBranches = Array.isArray(item.branches)
              ? item.branches.map((b) =>
                  b.id === branchIdDestino
                    ? { ...b, monthlyTokenLimit: valorNumerico, hasCustomLimit: true }
                    : b,
                )
              : item.branches;
            return {
              ...item,
              branches: nuevasBranches,
              aiQuota: { ...(item.aiQuota || {}), branchTokenLimits: nuevosBranchLimits },
              brandTokens: {
                ...(item.brandTokens || {}),
                aiBranchTokenLimits: nuevosBranchLimits,
              },
            };
          }
          return {
            ...item,
            aiQuota: { ...(item.aiQuota || {}), monthlyTokenLimit: valorNumerico },
            brandTokens: { ...(item.brandTokens || {}), aiMonthlyTokenLimit: valorNumerico },
          };
        }),
      );
      setEditandoTarjetaId(null);
      setAvisoTenant(
        idioma === 'en'
          ? `Max token limit for "${nombreDestino}" updated to ${valorNumerico.toLocaleString()} tokens.`
          : `Consumo máximo de tokens para "${nombreDestino}" actualizado a ${valorNumerico.toLocaleString()} tokens.`,
      );
    } catch (err) {
      setAvisoTenant(
        err?.mensaje ||
          (idioma === 'en'
            ? 'Could not update token limit.'
            : 'No se pudo actualizar el límite máximo de tokens.'),
      );
    } finally {
      setGuardandoLimite(false);
    }
  }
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

      {tenants.length > 0 ? (
        <section
          aria-label={idioma === 'en' ? 'AI Token Consumption by Branch' : 'Consumo de tokens IA por sede'}
          className="space-y-4"
        >
          {/* KPIs globales de tokens */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <TarjetaWashi className="p-4">
              <p className="sem-meta text-[11px] text-muted">
                {idioma === 'en' ? 'TOTAL TOKENS (ALL BRANCHES)' : 'CONSUMO TOTAL (TODAS LAS SEDES)'}
              </p>
              <p className="sem-serif sem-tabular mt-1 text-2xl text-ink">
                {resumenTokensGlobal.totalTokens.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                In {formatearTokensCorto(resumenTokensGlobal.totalInput)} · Out{' '}
                {formatearTokensCorto(resumenTokensGlobal.totalOutput)}
              </p>
            </TarjetaWashi>

            <TarjetaWashi className="p-4">
              <p className="sem-meta text-[11px] text-muted">
                {idioma === 'en' ? 'COMBINED TOKEN CAP' : 'LÍMITE GLOBAL ACUMULADO'}
              </p>
              <p className="sem-serif sem-tabular mt-1 text-2xl text-ink">
                {formatearTokensCorto(resumenTokensGlobal.totalLimit)}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {tenants.length} {idioma === 'en' ? 'active tenants/branches' : 'tenants / sedes'}
              </p>
            </TarjetaWashi>

            <TarjetaWashi className="p-4">
              <p className="sem-meta text-[11px] text-muted">
                {idioma === 'en' ? 'GLOBAL UTILIZATION' : 'USO GLOBAL DEL LÍMITE'}
              </p>
              <p className="sem-serif sem-tabular mt-1 text-2xl text-ink">
                {resumenTokensGlobal.pctGlobal}%
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper">
                <div
                  className={`h-full rounded-full transition-all ${
                    resumenTokensGlobal.pctGlobal >= 90
                      ? 'bg-[#A52D23]'
                      : resumenTokensGlobal.pctGlobal >= 70
                        ? 'bg-[#B45309]'
                        : 'bg-[#45624A]'
                  }`}
                  style={{ width: `${Math.max(resumenTokensGlobal.pctGlobal, 2)}%` }}
                />
              </div>
            </TarjetaWashi>

            <TarjetaWashi className="p-4">
              <p className="sem-meta text-[11px] text-muted">
                {idioma === 'en' ? 'AI REQUESTS · EST. COST' : 'SOLICITUDES IA · COSTO EST.'}
              </p>
              <p className="sem-serif sem-tabular mt-1 text-2xl text-ink">
                {resumenTokensGlobal.totalRequests.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-olive">
                ${resumenTokensGlobal.totalCostUsd.toFixed(4)} USD
              </p>
            </TarjetaWashi>
          </div>

          {/* Grid de 2 Charts: Comparativo de todas las sedes + Detalle individual + Límite */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Chart 1: Todas las sedes */}
            <TarjetaWashi className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div>
                  <p className="sem-meta text-[11px] text-accent">
                    {idioma === 'en' ? 'MULTI-BRANCH CONSUMPTION' : 'CONSUMO COMPARATIVO'}
                  </p>
                  <h2 className="sem-serif text-xl text-ink">
                    {idioma === 'en' ? 'Token usage across all branches' : 'Consumo de tokens de todas las sedes'}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
                  <div className="inline-flex rounded-lg border border-line bg-paper p-0.5">
                    <button
                      type="button"
                      onClick={() => setModoVistaTokens('sedes')}
                      aria-pressed={modoVistaTokens === 'sedes'}
                      className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition-colors ${
                        modoVistaTokens === 'sedes' ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {idioma === 'en' ? 'By branch' : 'Por sede'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoVistaTokens('tenants')}
                      aria-pressed={modoVistaTokens === 'tenants'}
                      className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition-colors ${
                        modoVistaTokens === 'tenants' ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {idioma === 'en' ? 'By tenant' : 'Por tenant'}
                    </button>
                  </div>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#252520]" />
                    Input
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#A52D23]" />
                    Output
                  </span>
                </div>
              </div>

              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {resumenTokensGlobal.porSede.map((sede) => {
                  const seleccionada = sedeActiva?.key === sede.key;
                  const anchoRelativo = Math.max(
                    sede.totalTokens > 0 ? 4 : 0,
                    Math.round((sede.totalTokens / Math.max(1, resumenTokensGlobal.maxSedeTokens)) * 100),
                  );
                  const ratioInput =
                    sede.totalTokens > 0 ? Math.round((sede.inputTokens / sede.totalTokens) * 100) : 50;
                  return (
                    <button
                      key={sede.key}
                      type="button"
                      onClick={() => setSedeSeleccionadaId(sede.key)}
                      className={`w-full cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                        seleccionada
                          ? 'border-ink bg-paper'
                          : 'border-line bg-surface hover:border-ink/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink truncate">{sede.name}</span>
                        <span className="sem-tabular shrink-0 font-mono text-[11px] text-muted">
                          {formatearTokensCorto(sede.totalTokens)} / {formatearTokensCorto(sede.limitTokens)}{' '}
                          <strong className={sede.pct >= 90 ? 'text-[#A52D23]' : 'text-ink'}>
                            ({sede.pct}%)
                          </strong>
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-line/50">
                        <div
                          className="flex h-full overflow-hidden rounded-full transition-all"
                          style={{ width: `${anchoRelativo}%` }}
                        >
                          <div className="h-full bg-[#252520]" style={{ width: `${ratioInput}%` }} />
                          <div className="h-full bg-[#A52D23]" style={{ width: `${100 - ratioInput}%` }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </TarjetaWashi>

            {/* Chart 2: Consumo individual + Control de consumo máximo */}
            {sedeActiva ? (() => {
              const m = sedeActiva;
              const radio = 46;
              const circunferencia = 2 * Math.PI * radio;
              const offset = circunferencia - (m.pct / 100) * circunferencia;
              const colorAnillo =
                m.pct >= 90 ? '#A52D23' : m.pct >= 70 ? '#B45309' : '#45624A';
              const restante = Math.max(0, m.limitTokens - m.totalTokens);

              return (
                <TarjetaWashi className="lg:col-span-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                      <div>
                        <p className="sem-meta text-[11px] text-accent">
                          {idioma === 'en' ? 'INDIVIDUAL BRANCH DETAIL' : 'CONSUMO INDIVIDUAL'}
                        </p>
                        <h2 className="sem-serif text-xl text-ink">
                          {idioma === 'en' ? 'Branch Token Quota' : 'Detalle y límite por sede'}
                        </h2>
                      </div>
                    </div>

                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-muted">
                        {idioma === 'en' ? 'Select branch / tenant' : 'Seleccionar sede / tenant'}
                      </span>
                      <select
                        value={sedeActiva.key}
                        onChange={(e) => setSedeSeleccionadaId(e.target.value)}
                        className="min-h-[40px] w-full rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink"
                      >
                        {resumenTokensGlobal.porSede.map((sOpt) => (
                          <option key={sOpt.key} value={sOpt.key}>
                            {sOpt.name} ({formatearTokensCorto(sOpt.totalTokens)} tokens)
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex items-center gap-4 pt-1">
                      <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                        <svg viewBox="0 0 120 120" className="h-28 w-28 -rotate-90" aria-hidden="true">
                          <circle
                            cx="60"
                            cy="60"
                            r={radio}
                            fill="none"
                            stroke="#DEDDD3"
                            strokeWidth="10"
                          />
                          <circle
                            cx="60"
                            cy="60"
                            r={radio}
                            fill="none"
                            stroke={colorAnillo}
                            strokeWidth="10"
                            strokeDasharray={circunferencia}
                            strokeDashoffset={offset}
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="sem-serif text-xl font-bold text-ink">{m.pct}%</span>
                          <span className="text-[10px] uppercase tracking-wider text-muted">
                            {idioma === 'en' ? 'used' : 'usado'}
                          </span>
                        </div>
                      </div>

                      <div className="grid flex-1 grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-line bg-paper p-2">
                          <p className="text-[10px] uppercase text-muted">Input</p>
                          <p className="sem-tabular font-semibold text-ink">
                            {m.inputTokens.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-paper p-2">
                          <p className="text-[10px] uppercase text-muted">Output</p>
                          <p className="sem-tabular font-semibold text-[#A52D23]">
                            {m.outputTokens.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-paper p-2">
                          <p className="text-[10px] uppercase text-muted">
                            {idioma === 'en' ? 'Remaining' : 'Disponible'}
                          </p>
                          <p className="sem-tabular font-semibold text-[#45624A]">
                            {formatearTokensCorto(restante)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-paper p-2">
                          <p className="text-[10px] uppercase text-muted">
                            {idioma === 'en' ? 'Est. cost' : 'Costo est.'}
                          </p>
                          <p className="sem-tabular font-semibold text-ink">
                            ${m.costUsd.toFixed(4)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Configurar consumo máximo de tokens */}
                  <div className="space-y-2 rounded-xl border border-line bg-paper p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        {idioma === 'en' ? 'Max token limit (monthly)' : 'Consumo máximo de tokens'}
                      </span>
                      <div className="flex gap-1">
                        {[100000, 500000, 1000000, 5000000].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setLimiteInput(String(preset))}
                            className="cursor-pointer rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted hover:border-ink hover:text-ink"
                          >
                            {formatearTokensCorto(preset)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1000}
                        step={10000}
                        value={limiteInput}
                        onChange={(e) => setLimiteInput(e.target.value)}
                        aria-label={idioma === 'en' ? 'Max token limit' : 'Consumo máximo de tokens'}
                        className="min-h-[40px] flex-1 rounded-xl border border-line bg-surface px-3 text-sm font-mono text-ink"
                      />
                      <Boton
                        variante="primario"
                        tamano="sm"
                        cargando={guardandoLimite}
                        onClick={() => guardarLimiteTokens(sedeActiva, limiteInput)}
                      >
                        {idioma === 'en' ? 'Save cap' : 'Guardar límite'}
                      </Boton>
                    </div>
                  </div>
                </TarjetaWashi>
              );
            })() : null}
          </div>
        </section>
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
                      <div className="flex items-center justify-between gap-1">
                        <p className="sem-meta text-[11px] text-muted">
                          {idioma === 'en' ? 'AI TOKENS / CAP' : 'TOKENS IA / LÍMITE'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const m = obtenerMetricasTokens(tenant);
                            setSedeSeleccionadaId(tenant.id);
                            setEditandoTarjetaId((prev) => (prev === tenant.id ? null : tenant.id));
                            setLimiteTarjetaInput(String(m.limitTokens));
                          }}
                          className="cursor-pointer text-[11px] font-semibold text-accent hover:underline"
                        >
                          {editandoTarjetaId === tenant.id
                            ? idioma === 'en'
                              ? 'Close'
                              : 'Cerrar'
                            : idioma === 'en'
                              ? 'Set cap'
                              : 'Ajustar límite'}
                        </button>
                      </div>
                      {(() => {
                        const m = obtenerMetricasTokens(tenant);
                        return (
                          <>
                            <p className="sem-tabular mt-1 text-sm font-semibold text-ink">
                              {formatearTokensCorto(m.totalTokens)} / {formatearTokensCorto(m.limitTokens)} ({m.pct}%)
                            </p>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                              <div
                                className={`h-full rounded-full ${
                                  m.pct >= 90
                                    ? 'bg-[#A52D23]'
                                    : m.pct >= 70
                                      ? 'bg-[#B45309]'
                                      : 'bg-[#45624A]'
                                }`}
                                style={{ width: `${Math.max(m.pct, m.totalTokens > 0 ? 3 : 0)}%` }}
                              />
                            </div>
                            <p className="mt-1 text-[11px] text-muted">
                              {usados} req · In {formatearTokensCorto(m.inputTokens)} · Out{' '}
                              {formatearTokensCorto(m.outputTokens)}
                            </p>
                            {editandoTarjetaId === tenant.id ? (
                              <div className="mt-2 flex gap-1.5">
                                <input
                                  type="number"
                                  min={1000}
                                  step={10000}
                                  value={limiteTarjetaInput}
                                  onChange={(e) => setLimiteTarjetaInput(e.target.value)}
                                  className="min-h-[34px] w-full rounded-lg border border-line bg-surface px-2 text-xs font-mono text-ink"
                                />
                                <Boton
                                  variante="primario"
                                  tamano="sm"
                                  cargando={guardandoLimite}
                                  onClick={() => guardarLimiteTokens(tenant, limiteTarjetaInput)}
                                >
                                  OK
                                </Boton>
                              </div>
                            ) : null}
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  {Array.isArray(tenant.branches) &&
                  tenant.branches.length > 1 ? (
                    <div className="mt-3 rounded-xl border border-line bg-paper p-3">
                      <p className="sem-meta mb-2 text-[11px] text-muted">
                        {idioma === 'en'
                          ? 'INDIVIDUAL BRANCH TOKEN USAGE'
                          : 'DESGLOSE DE TOKENS POR SEDE INDIVIDUAL'}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {tenant.branches.map((br) => {
                          const brTotal = Number(br.totalTokens ?? Number(br.inputTokens || 0) + Number(br.outputTokens || 0));
                          const brLim = Math.max(
                            1000,
                            Number(
                              tenant.aiQuota?.branchTokenLimits?.[br.id] ??
                                br.monthlyTokenLimit ??
                                obtenerMetricasTokens(tenant).limitTokens,
                            ),
                          );
                          const brPct = Math.min(100, Math.round((brTotal / brLim) * 100));
                          const claveUnidad = `${tenant.id}::${br.id}`;
                          return (
                            <button
                              key={br.id}
                              type="button"
                              onClick={() => {
                                setModoVistaTokens('sedes');
                                setSedeSeleccionadaId(claveUnidad);
                              }}
                              className="cursor-pointer rounded-lg border border-line bg-surface p-2.5 text-left transition-colors hover:border-ink"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="truncate font-semibold text-ink">{br.name}</span>
                                <span className="sem-tabular font-mono text-[11px] text-muted">
                                  {formatearTokensCorto(brTotal)} / {formatearTokensCorto(brLim)} ({brPct}%)
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                                <div
                                  className={`h-full rounded-full ${
                                    brPct >= 90 ? 'bg-[#A52D23]' : brPct >= 70 ? 'bg-[#B45309]' : 'bg-[#45624A]'
                                  }`}
                                  style={{ width: `${Math.max(brPct, brTotal > 0 ? 3 : 0)}%` }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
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

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  crearTenantSuperAdmin,
  listarTenantsSuperAdmin,
  reactivarTenant,
  suspenderTenant,
} from '../../servicios/tenantServicio.js';

export function SuperAdminTenantsPagina() {
  const { t, idioma } = useI18n();
  const [procesandoId, setProcesandoId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('all');
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState(false);
  const [creandoTenant, setCreandoTenant] = useState(false);
  const [avisoTenant, setAvisoTenant] = useState('');
  const [formTenant, setFormTenant] = useState({
    name: '',
    slug: '',
    tenantType: 'gym_b2b',
    currency: 'CRC',
    branchQuota: 1,
  });

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const respuesta = await listarTenantsSuperAdmin({}, { signal });
      return extraerListaRespuesta(respuesta);
    },
    { datosIniciales: [] },
  );

  const tenants = Array.isArray(datos) ? datos : [];
  const tenantsFiltrados = tenants.filter((tenant) => {
    const tipoTenant = tenant.tenantType || tenant.tenant_type || (tenant.isFlagship ? 'flagship' : 'gym_b2b');
    if (filtroEstado === 'active' && tenant.status !== 'active') return false;
    if (filtroEstado === 'suspended' && tenant.status !== 'suspended') return false;
    if (filtroEstado === 'independent' && tipoTenant !== 'independent') return false;
    if (filtroEstado === 'gym_b2b' && tipoTenant !== 'gym_b2b' && tipoTenant !== 'flagship') return false;
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    return (
      String(tenant.name || '').toLowerCase().includes(q) ||
      String(tenant.slug || '').toLowerCase().includes(q)
    );
  });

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

  async function manejarCrearTenant(evento) {
    evento.preventDefault();
    if (!formTenant.name.trim()) return;
    setCreandoTenant(true);
    setAvisoTenant('');
    try {
      await crearTenantSuperAdmin({
        name: formTenant.name.trim(),
        slug: formTenant.slug.trim() || undefined,
        tenantType: formTenant.tenantType,
        currency: formTenant.currency,
        branchQuota: Number(formTenant.branchQuota) || 1,
      });
      setModalNuevoAbierto(false);
      setFormTenant({ name: '', slug: '', tenantType: 'gym_b2b', currency: 'CRC', branchQuota: 1 });
      setAvisoTenant('Cliente creado y activado correctamente.');
      recargar();
    } catch (err) {
      setAvisoTenant(err?.mensaje || 'No se pudo crear el cliente.');
    } finally {
      setCreandoTenant(false);
    }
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
          <Boton variante="primario" tamano="sm" onClick={() => setModalNuevoAbierto(true)}>
            {idioma === 'en' ? '+ New Client' : '+ Nuevo Cliente'}
          </Boton>
        </div>
      </div>

      {avisoTenant ? (
        <p role="status" className="rounded-xl border border-olive/30 bg-[#EEF3EE] px-4 py-2.5 text-sm text-[#334B37]">
          {avisoTenant}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={idioma === 'en' ? 'Search by name or slug...' : 'Buscar por nombre o slug...'}
          aria-label={idioma === 'en' ? 'Search tenants' : 'Buscar tenants'}
          className="min-h-[44px] w-full max-w-xs rounded-xl border border-line bg-surface px-3.5 text-sm text-ink"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label={idioma === 'en' ? 'Filter by category' : 'Filtrar por categoría'}>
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
        <div className="grid gap-4">
          {tenantsFiltrados.map((tenant) => {
            const esFlagship = Boolean(tenant.isFlagship || tenant.slug === 'sem-flagship');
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
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-line bg-paper p-3">
                    <p className="sem-meta text-[11px] text-muted">{t('superAdmin.tenants.sedes')}</p>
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
      </EstadoVista>

      <ModalAccesible
        abierto={modalNuevoAbierto}
        onCerrar={() => setModalNuevoAbierto(false)}
        titulo={idioma === 'en' ? 'Register new client' : 'Dar de alta nuevo cliente'}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setModalNuevoAbierto(false)}>
              {t('comun.cancelar')}
            </Boton>
            <Boton
              variante="primario"
              disabled={creandoTenant || !formTenant.name.trim()}
              onClick={manejarCrearTenant}
            >
              {creandoTenant ? 'Creando...' : 'Crear cliente'}
            </Boton>
          </>
        }
      >
        <form onSubmit={manejarCrearTenant} className="space-y-3">
          <div>
            <label htmlFor="nuevo-tenant-nombre" className="block text-xs font-semibold text-ink">
              Nombre del gimnasio o coach
            </label>
            <input
              id="nuevo-tenant-nombre"
              type="text"
              required
              value={formTenant.name}
              onChange={(e) => setFormTenant((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ej. Estudio Fuerza Norte"
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="nuevo-tenant-slug" className="block text-xs font-semibold text-ink">
                Slug / subruta (/g/slug)
              </label>
              <input
                id="nuevo-tenant-slug"
                type="text"
                value={formTenant.slug}
                onChange={(e) => setFormTenant((f) => ({ ...f, slug: e.target.value }))}
                placeholder="estudio-fuerza-norte"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="nuevo-tenant-tipo" className="block text-xs font-semibold text-ink">
                Tipo de organización
              </label>
              <select
                id="nuevo-tenant-tipo"
                value={formTenant.tenantType}
                onChange={(e) => setFormTenant((f) => ({ ...f, tenantType: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                <option value="gym_b2b">Gimnasio B2B</option>
                <option value="independent">Coach Independiente</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="nuevo-tenant-moneda" className="block text-xs font-semibold text-ink">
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
                value={formTenant.branchQuota}
                onChange={(e) => setFormTenant((f) => ({ ...f, branchQuota: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
        </form>
      </ModalAccesible>
    </div>
  );
}

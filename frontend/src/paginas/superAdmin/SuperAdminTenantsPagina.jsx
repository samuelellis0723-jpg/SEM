import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  listarTenantsSuperAdmin,
  reactivarTenant,
  suspenderTenant,
} from '../../servicios/tenantServicio.js';

export function SuperAdminTenantsPagina() {
  const { t, idioma } = useI18n();
  const [procesandoId, setProcesandoId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('all');

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const respuesta = await listarTenantsSuperAdmin({}, { signal });
      return extraerListaRespuesta(respuesta);
    },
    { datosIniciales: [] },
  );

  const tenants = Array.isArray(datos) ? datos : [];
  const tenantsFiltrados = tenants.filter((tenant) => {
    if (filtroEstado !== 'all' && tenant.status !== filtroEstado) return false;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">MULTI-TENANT · CUOTAS IA</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{t('superAdmin.tenants.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{t('superAdmin.tenants.subtitulo')}</p>
        </div>
        <SelloHanko tono="oliva">{t('superAdmin.tenants.pagosSinIa')}</SelloHanko>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={idioma === 'en' ? 'Search by name or slug...' : 'Buscar por nombre o slug...'}
          aria-label={idioma === 'en' ? 'Search tenants' : 'Buscar tenants'}
          className="min-h-[44px] w-full max-w-xs rounded-xl border border-line bg-surface px-3.5 text-sm text-ink"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label={idioma === 'en' ? 'Filter by status' : 'Filtrar por estado'}>
          {[
            { id: 'all', label: idioma === 'en' ? 'All' : 'Todos' },
            { id: 'active', label: idioma === 'en' ? 'Active' : 'Activos' },
            { id: 'suspended', label: idioma === 'en' ? 'Suspended' : 'Suspendidos' },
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
    </div>
  );
}

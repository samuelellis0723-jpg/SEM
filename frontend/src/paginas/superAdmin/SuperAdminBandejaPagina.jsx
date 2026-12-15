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
  actualizarSolicitudConcierge,
  listarSolicitudesConcierge,
  sincronizarEvidenciaCientifica,
} from '../../servicios/tenantServicio.js';

const FILTROS_ESTADO = [
  { id: 'all', clave: 'superAdmin.bandeja.filtroTodos' },
  { id: 'pending', clave: 'superAdmin.bandeja.estadoPendiente' },
  { id: 'contacting', clave: 'superAdmin.bandeja.estadoEnContacto' },
  { id: 'brand_configuring', clave: 'superAdmin.bandeja.estadoMarca' },
  { id: 'approved', clave: 'superAdmin.bandeja.estadoAprobado' },
  { id: 'rejected', clave: 'superAdmin.bandeja.estadoRechazado' },
];

const TONO_ESTADO = Object.freeze({
  pending: 'ambar',
  contacting: 'neutro',
  brand_configuring: 'acento',
  approved: 'oliva',
  rejected: 'clinico',
});

export function SuperAdminBandejaPagina() {
  const { t, idioma } = useI18n();
  const [filtroEstado, setFiltroEstado] = useState('all');
  const [procesandoId, setProcesandoId] = useState(null);
  const [sincronizandoEvidencia, setSincronizandoEvidencia] = useState(false);
  const [avisoAccion, setAvisoAccion] = useState(null);
  const [modalRechazar, setModalRechazar] = useState(null);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const respuesta = await listarSolicitudesConcierge(
        filtroEstado === 'all' ? {} : { status: filtroEstado },
        { signal },
      );
      return extraerListaRespuesta(respuesta);
    },
    { claveDependencia: filtroEstado, datosIniciales: [] },
  );

  const solicitudes = Array.isArray(datos) ? datos : [];

  function etiquetaEstado(status) {
    const mapa = {
      pending: t('superAdmin.bandeja.estadoPendiente'),
      contacting: t('superAdmin.bandeja.estadoEnContacto'),
      brand_configuring: t('superAdmin.bandeja.estadoMarca'),
      approved: t('superAdmin.bandeja.estadoAprobado'),
      rejected: t('superAdmin.bandeja.estadoRechazado'),
    };
    return mapa[status] || status;
  }

  async function cambiarEstadoSolicitud(solicitud, nuevoEstado, notes) {
    setProcesandoId(solicitud.id);
    setAvisoAccion(null);

    try {
      await actualizarSolicitudConcierge(solicitud.id, {
        status: nuevoEstado,
        ...(notes ? { notes } : {}),
      });

      setDatos((previas) =>
        (previas || []).map((item) =>
          item.id === solicitud.id ? { ...item, status: nuevoEstado } : item,
        ),
      );
      setAvisoAccion(`${solicitud.businessName}: ${etiquetaEstado(nuevoEstado)}`);
    } catch (err) {
      setAvisoAccion(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setProcesandoId(null);
      setModalRechazar(null);
    }
  }

  async function manejarSincronizarEvidencia() {
    setSincronizandoEvidencia(true);
    setAvisoAccion(null);
    try {
      const resp = await sincronizarEvidenciaCientifica();
      const total = resp?.dato?.documents?.length || 0;
      setAvisoAccion(
        idioma === 'en'
          ? `Scientific Research Agent synced ${total} standardized Markdown/JSON document(s) for RAG.`
          : `Agente Investigador Científico sincronizó ${total} documento(s) estandarizados (MD/JSON) para el RAG.`,
      );
    } catch (err) {
      setAvisoAccion(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setSincronizandoEvidencia(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">
            {idioma === 'en' ? 'CONCIERGE · ADMISSIONS' : 'CONCIERGE · ADMISIÓN'}
          </p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{t('superAdmin.bandeja.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{t('superAdmin.bandeja.subtitulo')}</p>
        </div>
        <Boton
          type="button"
          variante="secundario"
          tamano="sm"
          cargando={sincronizandoEvidencia}
          onClick={manejarSincronizarEvidencia}
        >
          {idioma === 'en' ? 'Sync scientific evidence (AI)' : 'Sincronizar evidencia científica (IA)'}
        </Boton>
      </div>

      <div role="tablist" aria-label="Filtros de estado Concierge" className="flex flex-wrap gap-2">
        {FILTROS_ESTADO.map(({ id, clave }) => {
          const activo = filtroEstado === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activo}
              onClick={() => setFiltroEstado(id)}
              className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-xs font-semibold transition-colors ${
                activo
                  ? 'border-accent bg-accent text-surface'
                  : 'border-line bg-surface text-ink hover:bg-paper'
              }`}
            >
              {t(clave)}
            </button>
          );
        })}
      </div>

      {avisoAccion ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-ink"
        >
          {avisoAccion}
        </p>
      ) : null}

      <EstadoVista
        estado={estado}
        tituloVacio={t('superAdmin.bandeja.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        <div className="grid gap-4">
          {solicitudes.map((solicitud) => {
            const nombreNegocio =
              solicitud.businessName || solicitud.organization_name || solicitud.contactName || solicitud.contact_name || 'Solicitud SEM';
            const nombreContacto = solicitud.contactName || solicitud.contact_name || '';
            const correoContacto = solicitud.email || solicitud.contact_email || '';
            const telefonoContacto = solicitud.phoneWhatsapp || solicitud.contact_phone || '';
            const sedesEstimadas = solicitud.branchesCount ?? solicitud.estimated_branches ?? 1;
            const destinoEstudio =
              solicitud.tenantId || solicitud.created_tenant_id || 'sem-flagship';
            const metaContacto = [
              nombreContacto,
              correoContacto,
              telefonoContacto,
              sedesEstimadas ? `${sedesEstimadas} ${idioma === 'en' ? 'branch(es)' : 'sede(s)'}` : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
            <TarjetaWashi key={solicitud.id} as="article" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="sem-serif text-2xl text-ink">{nombreNegocio}</h2>
                    <SelloHanko tono={TONO_ESTADO[solicitud.status] || 'neutro'}>
                      {etiquetaEstado(solicitud.status)}
                    </SelloHanko>
                  </div>
                  <p className="mt-1 text-xs text-muted">{metaContacto}</p>
                  {solicitud.notes ? (
                    <p className="mt-1.5 text-xs text-ink/80">{solicitud.notes}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/super-admin/tenants"
                    state={{
                      prefill: {
                        name: nombreNegocio,
                        ownerFullName: nombreContacto,
                        ownerEmail: correoContacto,
                        ownerPhone: telefonoContacto,
                        tenantType:
                          solicitud.requesterType === 'independent' ||
                          solicitud.requester_type === 'independent'
                            ? 'independent'
                            : 'gym_b2b',
                        branchQuota: sedesEstimadas || 1,
                      },
                    }}
                    className="inline-flex min-h-[44px] items-center rounded-full bg-accent px-4 text-xs font-semibold text-paper hover:opacity-95"
                  >
                    {idioma === 'en' ? 'Create beta profile' : 'Crear perfil beta'}
                  </Link>
                  <Link
                    to={`/super-admin/estudio-marca/${encodeURIComponent(destinoEstudio)}`}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-paper px-4 text-xs font-semibold text-ink hover:bg-surface"
                  >
                    {t('superAdmin.bandeja.abrirEstudio')}
                  </Link>
                </div>
              </div>

              {solicitud.existingAccountDetected ? (
                <div
                  role="note"
                  className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-xs text-ink"
                >
                  {t('superAdmin.bandeja.badgeEntrenadorMixto')}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <Boton
                  variante="secundario"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => cambiarEstadoSolicitud(solicitud, 'contacting')}
                >
                  {t('superAdmin.bandeja.estadoEnContacto')}
                </Boton>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => cambiarEstadoSolicitud(solicitud, 'brand_configuring')}
                >
                  {t('superAdmin.bandeja.estadoMarca')}
                </Boton>
                <Boton
                  variante="oliva"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => cambiarEstadoSolicitud(solicitud, 'approved')}
                >
                  {t('superAdmin.bandeja.estadoAprobado')}
                </Boton>
                <Boton
                  variante="peligro"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => setModalRechazar(solicitud)}
                >
                  {t('superAdmin.bandeja.estadoRechazado')}
                </Boton>
              </div>
            </TarjetaWashi>
            );
          })}
        </div>
      </EstadoVista>

      <ModalAccesible
        abierto={Boolean(modalRechazar)}
        onCerrar={() => setModalRechazar(null)}
        titulo={t('superAdmin.bandeja.estadoRechazado')}
        descripcion={t('superAdmin.bandeja.avisoRechazo')}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setModalRechazar(null)}>
              {t('comun.cancelar')}
            </Boton>
            <Boton
              variante="peligro"
              onClick={() =>
                cambiarEstadoSolicitud(
                  modalRechazar,
                  'rejected',
                  'No cumple requisitos de incorporación',
                )
              }
            >
              {t('comun.confirmar')}
            </Boton>
          </>
        }
      >
        <p className="text-sm text-ink">{modalRechazar?.businessName}</p>
      </ModalAccesible>
    </div>
  );
}

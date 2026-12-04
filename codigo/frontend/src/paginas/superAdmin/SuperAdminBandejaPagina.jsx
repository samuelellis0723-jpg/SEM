import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import {
  actualizarSolicitudConcierge,
  aprobarSolicitudConcierge,
  listarSolicitudesConcierge,
  rechazarSolicitudConcierge,
} from '../../servicios/tenantServicio.js';

const FILTROS_ESTADO = [
  { id: 'all', clave: 'superAdmin.bandeja.filtroTodos' },
  { id: 'pending', clave: 'superAdmin.bandeja.estadoPendiente' },
  { id: 'in_contact', clave: 'superAdmin.bandeja.estadoEnContacto' },
  { id: 'brand_setup', clave: 'superAdmin.bandeja.estadoMarca' },
  { id: 'active', clave: 'superAdmin.bandeja.estadoActivo' },
  { id: 'suspended', clave: 'superAdmin.bandeja.estadoSuspendido' },
];

const TONO_ESTADO = Object.freeze({
  pending: 'ambar',
  in_contact: 'neutro',
  brand_setup: 'acento',
  active: 'oliva',
  suspended: 'clinico',
  rejected: 'clinico',
});

export function SuperAdminBandejaPagina() {
  const { t } = useI18n();
  const [filtroEstado, setFiltroEstado] = useState('all');
  const [procesandoId, setProcesandoId] = useState(null);
  const [avisoAccion, setAvisoAccion] = useState(null);
  const [modalSuspender, setModalSuspender] = useState(null);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const respuesta = await listarSolicitudesConcierge(
        filtroEstado === 'all' ? {} : { status: filtroEstado },
        { signal },
      );
      return Array.isArray(respuesta?.datos) ? respuesta.datos : [];
    },
    { claveDependencia: filtroEstado, datosIniciales: [] },
  );

  const solicitudes = Array.isArray(datos) ? datos : [];

  function etiquetaEstado(status) {
    const mapa = {
      pending: t('superAdmin.bandeja.estadoPendiente'),
      in_contact: t('superAdmin.bandeja.estadoEnContacto'),
      brand_setup: t('superAdmin.bandeja.estadoMarca'),
      active: t('superAdmin.bandeja.estadoActivo'),
      suspended: t('superAdmin.bandeja.estadoSuspendido'),
      rejected: t('superAdmin.bandeja.estadoRechazado'),
    };
    return mapa[status] || status;
  }

  async function cambiarEstadoSolicitud(solicitud, nuevoEstado) {
    setProcesandoId(solicitud.id);
    setAvisoAccion(null);

    try {
      if (nuevoEstado === 'active') {
        const slugBase = (solicitud.businessName || 'gimnasio')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        await aprobarSolicitudConcierge(solicitud.id, {
          slug: slugBase || 'tenant-sem',
          planTier: 'standard',
          maxClients: solicitud.estimatedClients || 150,
          defaultCurrency: solicitud.currencyPreference || 'CRC',
        });
      } else if (nuevoEstado === 'rejected') {
        await rechazarSolicitudConcierge(solicitud.id, {
          reason: 'No cumple requisitos de incorporación',
        });
      } else {
        await actualizarSolicitudConcierge(solicitud.id, { status: nuevoEstado });
      }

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
      setModalSuspender(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="sem-serif text-3xl text-ink">{t('superAdmin.bandeja.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{t('superAdmin.bandeja.subtitulo')}</p>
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
          {solicitudes.map((solicitud) => (
            <TarjetaWashi key={solicitud.id} as="article" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="sem-serif text-2xl text-ink">{solicitud.businessName}</h2>
                    <SelloHanko tono={TONO_ESTADO[solicitud.status] || 'neutro'}>
                      {etiquetaEstado(solicitud.status)}
                    </SelloHanko>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {solicitud.contactName} · {solicitud.email} · {solicitud.phoneWhatsapp}
                  </p>
                </div>

                <Link
                  to={`/super-admin/estudio-marca/${encodeURIComponent(
                    solicitud.tenantId || solicitud.id,
                  )}`}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-paper px-4 text-xs font-semibold text-ink hover:bg-surface"
                >
                  {t('superAdmin.bandeja.abrirEstudio')}
                </Link>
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
                  onClick={() => cambiarEstadoSolicitud(solicitud, 'in_contact')}
                >
                  {t('superAdmin.bandeja.estadoEnContacto')}
                </Boton>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => cambiarEstadoSolicitud(solicitud, 'brand_setup')}
                >
                  {t('superAdmin.bandeja.estadoMarca')}
                </Boton>
                <Boton
                  variante="oliva"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => cambiarEstadoSolicitud(solicitud, 'active')}
                >
                  {t('superAdmin.bandeja.estadoActivo')}
                </Boton>
                <Boton
                  variante="peligro"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => setModalSuspender(solicitud)}
                >
                  {t('superAdmin.bandeja.estadoSuspendido')}
                </Boton>
              </div>
            </TarjetaWashi>
          ))}
        </div>
      </EstadoVista>

      <ModalAccesible
        abierto={Boolean(modalSuspender)}
        onCerrar={() => setModalSuspender(null)}
        titulo={t('superAdmin.bandeja.estadoSuspendido')}
        descripcion={t('superAdmin.bandeja.avisoSuspension')}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setModalSuspender(null)}>
              {t('comun.cancelar')}
            </Boton>
            <Boton
              variante="peligro"
              onClick={() => cambiarEstadoSolicitud(modalSuspender, 'suspended')}
            >
              {t('comun.confirmar')}
            </Boton>
          </>
        }
      >
        <p className="text-sm text-ink">{modalSuspender?.businessName}</p>
      </ModalAccesible>
    </div>
  );
}

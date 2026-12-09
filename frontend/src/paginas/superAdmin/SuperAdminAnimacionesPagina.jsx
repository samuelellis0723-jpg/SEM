import { useState } from 'react';
import { VisorAnatomico } from '../../componentes/anatomia/VisorAnatomico.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useI18n } from '../../contextos/I18nContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  aprobarSolicitudAnimacion,
  listarSolicitudesAnimacion,
  rechazarSolicitudAnimacion,
} from '../../servicios/tenantServicio.js';

const PATRONES_MOVIMIENTO_VALIDOS = new Set([
  'push_horizontal',
  'push_vertical',
  'pull_horizontal',
  'pull_vertical',
  'knee_dominant',
  'hip_hinge',
  'core_stability',
  'cardio',
  'mobility_corrective',
  'isolation',
]);

export function SuperAdminAnimacionesPagina() {
  const { t } = useI18n();
  const [procesandoId, setProcesandoId] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [solicitudRechazo, setSolicitudRechazo] = useState(null);
  const [motivoRechazo, setMotivoRechazo] = useState('');

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(
    async (signal) => {
      const respuesta = await listarSolicitudesAnimacion({ status: 'pending' }, { signal });
      return extraerListaRespuesta(respuesta);
    },
    { datosIniciales: [] },
  );

  const solicitudes = Array.isArray(datos) ? datos : [];

  async function manejarAprobar(solicitud) {
    setProcesandoId(solicitud.id);
    setAviso(null);
    try {
      const patronCandidato = solicitud.movementPattern || solicitud.biomechanicalPattern;
      const movementPattern = PATRONES_MOVIMIENTO_VALIDOS.has(patronCandidato)
        ? patronCandidato
        : 'isolation';

      await aprobarSolicitudAnimacion(solicitud.id, {
        nameEs: solicitud.proposedName || solicitud.nameEs,
        nameEn: solicitud.nameEn || solicitud.proposedName || solicitud.nameEs,
        primaryMuscleGroup:
          solicitud.primaryMuscleGroup || solicitud.primaryMuscle || 'General',
        secondaryMuscles: Array.isArray(solicitud.secondaryMuscles)
          ? solicitud.secondaryMuscles
          : [],
        movementPattern,
        equipmentType: solicitud.equipmentType || solicitud.equipment || 'bodyweight',
        gifStoragePath:
          solicitud.gifStoragePath ||
          solicitud.animationAssetUrl ||
          '/animations/oficial-pendiente.gif',
        contraindications: Array.isArray(solicitud.contraindications)
          ? solicitud.contraindications
          : [],
      });
      setDatos((prev) => (prev || []).filter((item) => item.id !== solicitud.id));
      setAviso(`${solicitud.proposedName || solicitud.nameEs}: aprobado en catálogo global`);
    } catch (err) {
      setAviso(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setProcesandoId(null);
    }
  }

  async function confirmarRechazo() {
    if (!solicitudRechazo) {
      return;
    }
    setProcesandoId(solicitudRechazo.id);
    setAviso(null);
    try {
      await rechazarSolicitudAnimacion(solicitudRechazo.id, {
        reason: motivoRechazo.trim() || 'Duplicado de ejercicio ya existente en catálogo',
      });
      setDatos((prev) => (prev || []).filter((item) => item.id !== solicitudRechazo.id));
      setSolicitudRechazo(null);
      setMotivoRechazo('');
    } catch (err) {
      setAviso(err?.mensaje || t('comun.errorGenerico'));
    } finally {
      setProcesandoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="sem-meta text-xs font-semibold text-accent">CATÁLOGO ANATÓMICO GLOBAL</p>
        <h1 className="sem-serif mt-0.5 text-3xl text-ink">{t('superAdmin.animaciones.titulo')}</h1>
        <p className="mt-1 text-sm text-muted">{t('superAdmin.animaciones.subtitulo')}</p>
      </div>

      {aviso ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-ink"
        >
          {aviso}
        </p>
      ) : null}

      <EstadoVista
        estado={estado}
        tituloVacio={t('superAdmin.animaciones.vacio')}
        mensajeError={error?.mensaje}
        onReintentar={recargar}
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {solicitudes.map((solicitud) => (
            <TarjetaWashi key={solicitud.id} as="article" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="sem-serif text-2xl text-ink">
                    {solicitud.proposedName || solicitud.nameEs}
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {solicitud.primaryMuscleGroup || solicitud.primaryMuscle} ·{' '}
                    {solicitud.requesterName || 'Entrenador SEM'}
                  </p>
                </div>
                <SelloHanko tono="ambar">
                  {t('superAdmin.animaciones.solicitudesSimilares')}:{' '}
                  {solicitud.similarRequestsCount ?? 1}
                </SelloHanko>
              </div>

              {solicitud.description ? (
                <p className="text-sm text-muted">{solicitud.description}</p>
              ) : null}

              <VisorAnatomico
                ejercicio={{
                  id: solicitud.id,
                  nameEs: solicitud.proposedName || solicitud.nameEs,
                  primaryMuscle: solicitud.primaryMuscleGroup || solicitud.primaryMuscle,
                  animationUrl:
                    solicitud.gifStoragePath || solicitud.animationAssetUrl || null,
                }}
                isActive
              />

              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <Boton
                  variante="oliva"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => manejarAprobar(solicitud)}
                >
                  {t('superAdmin.animaciones.aprobarPublicar')}
                </Boton>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  cargando={procesandoId === solicitud.id}
                  onClick={() => setSolicitudRechazo(solicitud)}
                >
                  {t('superAdmin.animaciones.rechazar')}
                </Boton>
              </div>
            </TarjetaWashi>
          ))}
        </div>
      </EstadoVista>

      <ModalAccesible
        abierto={Boolean(solicitudRechazo)}
        onCerrar={() => setSolicitudRechazo(null)}
        titulo={t('superAdmin.animaciones.rechazar')}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setSolicitudRechazo(null)}>
              {t('comun.cancelar')}
            </Boton>
            <Boton variante="peligro" onClick={confirmarRechazo}>
              {t('comun.confirmar')}
            </Boton>
          </>
        }
      >
        <label htmlFor="motivo-rechazo-anim" className="block text-xs font-semibold text-ink">
          {t('superAdmin.animaciones.motivoRechazo')}
        </label>
        <textarea
          id="motivo-rechazo-anim"
          rows={3}
          value={motivoRechazo}
          onChange={(e) => setMotivoRechazo(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-line bg-paper p-3 text-sm text-ink"
        />
      </ModalAccesible>
    </div>
  );
}

import { useEffect, useState } from 'react';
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
  actualizarEjercicioGlobalSuperAdmin,
  aprobarSolicitudAnimacion,
  crearEjercicioGlobalSuperAdmin,
  listarEjerciciosGlobalesSuperAdmin,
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
  const [catalogoGlobal, setCatalogoGlobal] = useState([]);
  const [filtroPatron, setFiltroPatron] = useState('all');
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');
  const [modalEjercicioAbierto, setModalEjercicioAbierto] = useState(false);
  const [editandoEjercicio, setEditandoEjercicio] = useState(null);
  const [guardandoEjercicio, setGuardandoEjercicio] = useState(false);
  const [formEjercicio, setFormEjercicio] = useState({
    nameEs: '',
    primaryMuscleGroup: 'quadriceps',
    movementPattern: 'knee_dominant',
    equipmentType: 'barbell',
    gifStoragePath: '',
  });

  async function cargarCatalogoGlobal() {
    try {
      const res = await listarEjerciciosGlobalesSuperAdmin({
        pattern: filtroPatron === 'all' ? undefined : filtroPatron,
        search: busquedaCatalogo.trim() || undefined,
      });
      setCatalogoGlobal(res?.dato?.items || []);
    } catch {
      setCatalogoGlobal([]);
    }
  }

  useEffect(() => {
    cargarCatalogoGlobal();
  }, [filtroPatron]);

  function abrirCrearEjercicio() {
    setEditandoEjercicio(null);
    setFormEjercicio({
      nameEs: '',
      primaryMuscleGroup: 'quadriceps',
      movementPattern: 'knee_dominant',
      equipmentType: 'barbell',
      gifStoragePath: '',
    });
    setModalEjercicioAbierto(true);
  }

  function abrirEditarEjercicio(ex) {
    setEditandoEjercicio(ex);
    setFormEjercicio({
      nameEs: ex.name_es || '',
      primaryMuscleGroup: ex.primary_muscle_group || 'quadriceps',
      movementPattern: ex.movement_pattern || 'isolation',
      equipmentType: ex.equipment_type || 'bodyweight',
      gifStoragePath: ex.gif_storage_path || '',
    });
    setModalEjercicioAbierto(true);
  }

  async function guardarEjercicioGlobal(evento) {
    evento.preventDefault();
    if (!formEjercicio.nameEs.trim()) return;
    setGuardandoEjercicio(true);
    try {
      if (editandoEjercicio) {
        await actualizarEjercicioGlobalSuperAdmin(editandoEjercicio.id, {
          nameEs: formEjercicio.nameEs.trim(),
          primaryMuscleGroup: formEjercicio.primaryMuscleGroup.trim(),
          movementPattern: formEjercicio.movementPattern,
          equipmentType: formEjercicio.equipmentType.trim(),
          gifStoragePath: formEjercicio.gifStoragePath.trim() || null,
        });
        setAviso(`Ejercicio "${formEjercicio.nameEs}" actualizado en el catálogo global.`);
      } else {
        await crearEjercicioGlobalSuperAdmin({
          nameEs: formEjercicio.nameEs.trim(),
          primaryMuscleGroup: formEjercicio.primaryMuscleGroup.trim(),
          movementPattern: formEjercicio.movementPattern,
          equipmentType: formEjercicio.equipmentType.trim(),
          gifStoragePath: formEjercicio.gifStoragePath.trim() || null,
        });
        setAviso(`Animación "${formEjercicio.nameEs}" agregada al catálogo global.`);
      }
      setModalEjercicioAbierto(false);
      await cargarCatalogoGlobal();
    } catch (err) {
      setAviso(err?.mensaje || 'No se pudo guardar el ejercicio global.');
    } finally {
      setGuardandoEjercicio(false);
    }
  }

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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">CATÁLOGO ANATÓMICO GLOBAL</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{t('superAdmin.animaciones.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{t('superAdmin.animaciones.subtitulo')}</p>
        </div>
        <Boton variante="primario" tamano="sm" onClick={abrirCrearEjercicio}>
          + Agregar animación
        </Boton>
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

      {/* Biblioteca Global de Animaciones Biomecánicas */}
      <section className="space-y-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="sem-serif text-2xl text-ink">Biblioteca Global de Animaciones</h2>
            <p className="text-xs text-muted">
              Toca cualquier ejercicio para editar su patrón biomecánico, grupo muscular o archivo GIF/Lottie.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por patrón de movimiento"
              value={filtroPatron}
              onChange={(e) => setFiltroPatron(e.target.value)}
              className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink"
            >
              <option value="all">Todos los patrones</option>
              {[...PATRONES_MOVIMIENTO_VALIDOS].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={busquedaCatalogo}
              onChange={(e) => setBusquedaCatalogo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && cargarCatalogoGlobal()}
              placeholder="Buscar ejercicio..."
              className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {catalogoGlobal
            .filter((ex) => {
              const q = busquedaCatalogo.trim().toLowerCase();
              if (!q) return true;
              return (
                String(ex.name_es || '').toLowerCase().includes(q) ||
                String(ex.primary_muscle_group || '').toLowerCase().includes(q)
              );
            })
            .slice(0, 24)
            .map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => abrirEditarEjercicio(ex)}
                className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-accent/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-[6px] border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted">
                    {ex.movement_pattern}
                  </span>
                  <span className="text-[10px] font-semibold text-olive">
                    {ex.gif_storage_path ? 'Animación lista' : 'Sin GIF'}
                  </span>
                </div>
                <p className="sem-serif text-base text-ink">{ex.name_es}</p>
                <p className="text-xs text-muted">
                  {ex.primary_muscle_group} · {ex.equipment_type}
                </p>
              </button>
            ))}
        </div>
      </section>

      <ModalAccesible
        abierto={modalEjercicioAbierto}
        onCerrar={() => setModalEjercicioAbierto(false)}
        titulo={editandoEjercicio ? 'Editar animación global' : 'Agregar animación global'}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setModalEjercicioAbierto(false)}>
              {t('comun.cancelar')}
            </Boton>
            <Boton
              variante="primario"
              disabled={guardandoEjercicio || !formEjercicio.nameEs.trim()}
              onClick={guardarEjercicioGlobal}
            >
              {guardandoEjercicio ? 'Guardando...' : 'Guardar'}
            </Boton>
          </>
        }
      >
        <form onSubmit={guardarEjercicioGlobal} className="space-y-3">
          <div>
            <label htmlFor="ex-name-es" className="block text-xs font-semibold text-ink">
              Nombre del ejercicio
            </label>
            <input
              id="ex-name-es"
              type="text"
              required
              value={formEjercicio.nameEs}
              onChange={(e) => setFormEjercicio((f) => ({ ...f, nameEs: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-muscle" className="block text-xs font-semibold text-ink">
                Grupo muscular principal
              </label>
              <input
                id="ex-muscle"
                type="text"
                value={formEjercicio.primaryMuscleGroup}
                onChange={(e) =>
                  setFormEjercicio((f) => ({ ...f, primaryMuscleGroup: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="ex-pattern" className="block text-xs font-semibold text-ink">
                Patrón biomecánico
              </label>
              <select
                id="ex-pattern"
                value={formEjercicio.movementPattern}
                onChange={(e) => setFormEjercicio((f) => ({ ...f, movementPattern: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                {[...PATRONES_MOVIMIENTO_VALIDOS].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-equip" className="block text-xs font-semibold text-ink">
                Equipo
              </label>
              <input
                id="ex-equip"
                type="text"
                value={formEjercicio.equipmentType}
                onChange={(e) => setFormEjercicio((f) => ({ ...f, equipmentType: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="ex-gif" className="block text-xs font-semibold text-ink">
                Ruta GIF / Video / Lottie
              </label>
              <input
                id="ex-gif"
                type="text"
                value={formEjercicio.gifStoragePath}
                onChange={(e) => setFormEjercicio((f) => ({ ...f, gifStoragePath: e.target.value }))}
                placeholder="/animations/ejercicios/..."
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
        </form>
      </ModalAccesible>
    </div>
  );
}

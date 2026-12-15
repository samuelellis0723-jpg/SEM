import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ModalReasignarCartera } from '../../componentes/empresa/ModalReasignarCartera.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { TarjetaQrDescargaPwa } from '../../componentes/ui/TarjetaQrDescargaPwa.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  crearPersonal,
  listarMiembros,
  listarPersonal,
  reasignarCartera,
} from '../../servicios/operacionServicio.js';

const ROLES_PERSONAL = {
  trainer: 'Entrenador',
  branch_manager: 'Encargado de sede',
  receptionist: 'Recepción',
  company_admin: 'Admin de empresa',
};

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapearEntrenador(raw, sedes) {
  const branchId = raw.branchId || raw.branch_id || null;
  const turnoCrudo = raw.shiftStatus || raw.shift_status || '—';
  const turno = ({ on_duty: 'En turno', off_duty: 'Fuera de turno', in_evaluation: 'En evaluación' })[turnoCrudo] || turnoCrudo;
  return {
    id: raw.id,
    nombre: raw.fullName || raw.nombre || 'Entrenador SEM',
    rol: raw.role || 'trainer',
    branchId,
    sede:
      branchId && sedes.length > 0
        ? sedes.find((s) => String(s.id) === String(branchId))?.nombre || '—'
        : sedes.length > 0
          ? sedes[0].nombre
          : '—',
    turno,
    clientesActivos: Number(raw.activeClientsCount ?? raw.active_clients_count ?? 0),
  };
}

function repartirIds(ids, destinos) {
  if (destinos.length === 0) return [];
  const chunks = destinos.map(() => []);
  ids.forEach((id, idx) => {
    chunks[idx % destinos.length].push(id);
  });
  return chunks;
}

export function EmpresaPersonalPagina({
  estadoVista = 'success',
  entrenadoresIniciales,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const contexto = useOutletContext?.() || {};
  const sedesContexto = contexto.sedes;
  const sedes = useMemo(
    () => (Array.isArray(sedesContexto) ? sedesContexto : []),
    [sedesContexto],
  );
  const sedeActivaId = contexto.sedeActivaId;

  const [entrenadores, setEntrenadores] = useState(entrenadoresIniciales || []);
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');
  const [entrenadorSeleccionado, setEntrenadorSeleccionado] = useState(null);
  const [mensajeFeedback, setMensajeFeedback] = useState('');
  const [mensajeError, setMensajeError] = useState('');
  const [procesando, setProcesando] = useState(false);
  const [modalPersonalAbierto, setModalPersonalAbierto] = useState(false);
  const [creandoPersonal, setCreandoPersonal] = useState(false);
  const [errorPersonal, setErrorPersonal] = useState('');
  const [personalCreado, setPersonalCreado] = useState(null);
  const [copiadoCampo, setCopiadoCampo] = useState('');
  const [formPersonal, setFormPersonal] = useState({
    fullName: '',
    email: '',
    role: 'trainer',
    temporaryPassword: '',
  });

  const cargarPersonal = useCallback(
    async (signal) => {
      const query = ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {};
      setEstadoCarga('loading');
      setErrorCarga(false);
      try {
        const respuesta = await listarPersonal(query, { signal });
        const items = extraerListaRespuesta(respuesta, ['staff', 'items'])
          .map((item) => mapearEntrenador(item, sedes))
          .filter((item) => item.id);
        setEntrenadores(items);
        setEstadoCarga('success');
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setErrorCarga(true);
        setEstadoCarga('error');
      }
    },
    [sedeActivaId, sedes],
  );

  useEffect(() => {
    if (entrenadoresIniciales) return undefined;
    const controlador = new AbortController();
    cargarPersonal(controlador.signal);
    return () => controlador.abort();
  }, [cargarPersonal, entrenadoresIniciales]);

  if (estadoVista === 'loading' || estadoCarga === 'loading') {
    return (
      <section role="status" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-muted">{te('comun.cargando')}</p>
      </section>
    );
  }

  if (errorCarga) {
    return (
      <section role="alert" className="rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
        <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
        <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
        <button
          type="button"
          onClick={() => {
            if (alReintentar) {
              alReintentar();
              return;
            }
            cargarPersonal();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  async function confirmarReasignacion({
    entrenadorOrigenId,
    modalidad,
    fechaRegreso,
    destinoTipo,
    entrenadorDestinoId,
  }) {
    const origen = entrenadores.find((e) => e.id === entrenadorOrigenId);
    if (!origen) return;

    const destinos = entrenadores.filter((e) => e.id !== entrenadorOrigenId);
    if (destinos.length === 0) {
      setMensajeError(
        te('personal.sinDestino') ||
          'No hay otro entrenador válido para recibir la cartera.',
      );
      return;
    }

    setProcesando(true);
    setMensajeError('');
    setMensajeFeedback('');

    const mode = modalidad === 'temporal' ? 'temporary' : 'permanent';
    const endsAt = modalidad === 'temporal' ? fechaRegreso : undefined;

    try {
      if (destinoTipo === 'especifico' && entrenadorDestinoId) {
        await reasignarCartera({
          fromTrainerId: entrenadorOrigenId,
          toTrainerId: entrenadorDestinoId,
          mode,
          endsAt,
        });
      } else {
        const respuestaMiembros = await listarMiembros();
        const ids = extraerListaRespuesta(respuestaMiembros, ['members', 'items'])
          .filter(
            (miembro) =>
              String(miembro.assignedTrainerId || miembro.assigned_trainer_id || '') ===
              String(entrenadorOrigenId),
          )
          .map((miembro) => miembro.id);
        const chunks = repartirIds(ids, destinos);

        if (ids.length === 0) {
          await reasignarCartera({
            fromTrainerId: entrenadorOrigenId,
            toTrainerId: destinos[0].id,
            mode,
            endsAt,
          });
        } else {
          await Promise.all(
            destinos.map((destino, idx) =>
              chunks[idx].length > 0
                ? reasignarCartera({
                    fromTrainerId: entrenadorOrigenId,
                    toTrainerId: destino.id,
                    mode,
                    endsAt,
                    clientProfileIds: chunks[idx],
                  })
                : Promise.resolve(),
            ),
          );
        }
      }

      await cargarPersonal();
      setEntrenadorSeleccionado(null);
      setMensajeFeedback(
        te('personal.reasignacionOk', {
          origen: origen.nombre,
          modalidad:
            modalidad === 'temporal'
              ? te('personal.modalidadTemporal')
              : te('personal.modalidadPermanente'),
        }),
      );
    } catch (err) {
      setMensajeError(
        err?.mensaje || 'No se pudo reasignar la cartera. Intenta nuevamente.',
      );
    } finally {
      setProcesando(false);
    }
  }

  const listaVisible = estadoVista === 'empty' ? [] : entrenadores;

  async function copiarTexto(texto, clave) {
    if (!texto) return;
    try {
      await navigator.clipboard?.writeText?.(texto);
    } catch {
      // Fallback silencioso si el navegador bloquea el portapapeles
    }
    setCopiadoCampo(clave);
    setTimeout(() => setCopiadoCampo((prev) => (prev === clave ? '' : prev)), 2500);
  }

  function construirKitPersonalTexto(creado) {
    if (!creado) return '';
    const origen =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://app.sem.fit';
    const rolEtiqueta = ROLES_PERSONAL[creado.role] || creado.role;
    return [
      `¡Hola ${creado.fullName}!`,
      `Tu perfil en SEM ya está activo (${creado.tenantName || 'SEM'} · ${rolEtiqueta}).`,
      '',
      `🔗 Acceso web: ${origen}/login`,
      `📧 Correo: ${creado.email}`,
      creado.temporaryPassword
        ? `🔑 Contraseña temporal: ${creado.temporaryPassword}`
        : `🔑 Tu cuenta previa en SEM quedó vinculada (conservas tu contraseña actual).`,
      creado.passwordChangeUrl
        ? `🛡️ Cambiar contraseña (válido 48 h): ${creado.passwordChangeUrl}`
        : '',
      '',
      '— Equipo SEM',
    ]
      .filter(Boolean)
      .join('\n');
  }

  async function manejarCrearPersonal(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    const nombreLimpio = formPersonal.fullName.trim();
    const correoLimpio = formPersonal.email.trim();
    const passLimpia = formPersonal.temporaryPassword.trim();

    if (nombreLimpio.length < 2) {
      setErrorPersonal('Escribe el nombre completo del colaborador (mínimo 2 caracteres).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
      setErrorPersonal('Ingresa un correo electrónico válido.');
      return;
    }
    if (passLimpia && passLimpia.length < 8) {
      setErrorPersonal('La contraseña temporal debe tener al menos 8 caracteres (o déjala vacía para generarla automática).');
      return;
    }

    setCreandoPersonal(true);
    setErrorPersonal('');
    setCopiadoCampo('');
    try {
      const res = await crearPersonal({
        fullName: nombreLimpio,
        email: correoLimpio,
        role: formPersonal.role,
        ...(ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {}),
        ...(passLimpia ? { temporaryPassword: passLimpia } : {}),
      });
      setPersonalCreado(res?.dato || null);
      setMensajeFeedback(`Colaborador "${nombreLimpio}" agregado al equipo.`);
      setFormPersonal({ fullName: '', email: '', role: 'trainer', temporaryPassword: '' });
      await cargarPersonal();
    } catch (err) {
      const detalle = Array.isArray(err?.detalles) && err.detalles[0]?.mensaje;
      setErrorPersonal(detalle || err?.mensaje || 'No se pudo agregar el personal.');
    } finally {
      setCreandoPersonal(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">EQUIPO Y CARTERAS</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('personal.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{te('personal.subtitulo')}</p>
        </div>
        <Boton
          variante="primario"
          tamano="sm"
          onClick={() => {
            setPersonalCreado(null);
            setErrorPersonal('');
            setModalPersonalAbierto(true);
          }}
        >
          + Agregar personal
        </Boton>
      </header>

      {mensajeFeedback ? (
        <p
          role="status"
          className="rounded-md border border-olive/40 bg-olive/10 px-4 py-3 text-sm text-olive"
        >
          {mensajeFeedback}
        </p>
      ) : null}

      {mensajeError ? (
        <p
          role="alert"
          className="rounded-md border border-clinical-red/40 bg-surface px-4 py-3 text-sm text-clinical-red"
        >
          {mensajeError}
        </p>
      ) : null}

      {listaVisible.length === 0 ? (
        <p role="status" className="rounded-lg border border-line bg-surface p-6 text-sm text-muted">
          {te('personal.sinPersonal')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {listaVisible.map((entrenador) => (
            <article
              key={entrenador.id}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="sem-meta text-xs text-muted">{entrenador.sede}</p>
                  <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-muted">
                    {ROLES_PERSONAL[entrenador.rol] || entrenador.rol}
                  </span>
                </div>
                <h2 className="mt-1 text-xl text-ink">{entrenador.nombre}</h2>
                <p className="mt-1 text-xs text-muted">
                  {te('personal.turnoLabel')}: <span className="sem-tabular">{entrenador.turno}</span>
                </p>
                {entrenador.rol === 'trainer' ? (
                  <p className="sem-tabular mt-3 text-2xl font-serif text-ink">
                    {entrenador.clientesActivos}{' '}
                    <span className="font-sans text-xs text-muted">
                      {te('personal.carteraLabel')}
                    </span>
                  </p>
                ) : null}
              </div>

              {entrenador.rol === 'trainer' ? (
                <button
                  type="button"
                  onClick={() => setEntrenadorSeleccionado(entrenador)}
                  className="mt-5 min-h-[44px] w-full cursor-pointer rounded-md border border-accent bg-paper px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-surface"
                >
                  {te('personal.reasignarBtn')}
                </button>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <ModalReasignarCartera
        entrenadorOrigen={entrenadorSeleccionado}
        entrenadoresDisponibles={entrenadores.filter(
          (e) => e.id !== entrenadorSeleccionado?.id,
        )}
        alCerrar={() => {
          if (!procesando) setEntrenadorSeleccionado(null);
        }}
        alConfirmar={confirmarReasignacion}
      />

      <ModalAccesible
        abierto={modalPersonalAbierto}
        onCerrar={() => setModalPersonalAbierto(false)}
        titulo={personalCreado ? 'Personal agregado · Kit de acceso listo' : 'Agregar personal al equipo'}
        pie={
          personalCreado ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Boton
                variante="primario"
                tamano="sm"
                onClick={() => copiarTexto(construirKitPersonalTexto(personalCreado), 'kit')}
              >
                {copiadoCampo === 'kit' ? '✓ Kit copiado' : 'Copiar kit WhatsApp'}
              </Boton>
              <Boton variante="secundario" tamano="sm" onClick={() => setModalPersonalAbierto(false)}>
                Listo
              </Boton>
            </div>
          ) : (
            <>
              <Boton variante="secundario" onClick={() => setModalPersonalAbierto(false)}>
                Cancelar
              </Boton>
              <Boton
                variante="primario"
                disabled={creandoPersonal || !formPersonal.fullName.trim() || !formPersonal.email.trim()}
                onClick={manejarCrearPersonal}
              >
                {creandoPersonal ? 'Agregando...' : 'Agregar personal'}
              </Boton>
            </>
          )
        }
      >
        {personalCreado ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-olive/35 bg-[#EEF3EE] p-3.5 text-xs text-[#334B37]">
              <p className="font-semibold">
                {personalCreado.fullName} ya tiene acceso al equipo.
              </p>
              <p className="mt-1">
                Comparte el kit de acceso por WhatsApp o pídele que escanee el código QR para descargar la app y cambiar su contraseña.
              </p>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-paper p-4 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
                <span className="font-semibold uppercase tracking-wider text-muted">
                  Cuenta de acceso del colaborador
                </span>
                <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink">
                  {ROLES_PERSONAL[personalCreado.role] || personalCreado.role}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-muted">Correo de acceso</p>
                  <p className="font-mono text-sm font-semibold text-ink">
                    {personalCreado.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copiarTexto(personalCreado.email, 'email')}
                  className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                >
                  {copiadoCampo === 'email' ? '✓ Copiado' : 'Copiar'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-muted">Contraseña temporal</p>
                  <p className="font-mono text-sm font-semibold text-accent">
                    {personalCreado.temporaryPassword ||
                      'Cuenta existente vinculada (conserva su contraseña)'}
                  </p>
                </div>
                {personalCreado.temporaryPassword ? (
                  <button
                    type="button"
                    onClick={() => copiarTexto(personalCreado.temporaryPassword, 'pass')}
                    className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                  >
                    {copiadoCampo === 'pass' ? '✓ Copiado' : 'Copiar'}
                  </button>
                ) : null}
              </div>

              {personalCreado.passwordChangeUrl ? (
                <div className="border-t border-line pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-muted">
                      Enlace para cambiar contraseña (válido 48 h)
                    </p>
                    <button
                      type="button"
                      onClick={() => copiarTexto(personalCreado.passwordChangeUrl, 'resetLink')}
                      className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                    >
                      {copiadoCampo === 'resetLink' ? '✓ Copiado' : 'Copiar enlace'}
                    </button>
                  </div>
                  <p className="mt-1 break-all rounded-lg bg-surface p-2 font-mono text-[11px] text-ink">
                    {personalCreado.passwordChangeUrl}
                  </p>
                </div>
              ) : null}
            </div>

            <TarjetaQrDescargaPwa
              url={
                personalCreado.passwordChangeUrl ||
                (typeof window !== 'undefined' && window.location?.origin
                  ? `${window.location.origin}/?instalar=1`
                  : 'https://app.sem.fit/?instalar=1')
              }
              titulo="QR para descargar la app y cambiar contraseña"
              descripcion="Pide al colaborador que escanee este QR con su teléfono para instalar la PWA de SEM y elegir su contraseña personal si lo desea."
              tamano="sm"
              mostrarEnlace={false}
            />
          </div>
        ) : (
          <form onSubmit={manejarCrearPersonal} className="space-y-3">
            {errorPersonal ? (
              <p role="alert" className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3 py-2 text-xs font-semibold text-accent">
                {errorPersonal}
              </p>
            ) : null}
            <div>
              <label htmlFor="staff-nombre" className="block text-xs font-semibold text-ink">
                Nombre completo <span className="text-accent">*</span>
              </label>
              <input
                id="staff-nombre"
                type="text"
                required
                value={formPersonal.fullName}
                onChange={(e) => setFormPersonal((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Ej. Sofía Méndez"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="staff-email" className="block text-xs font-semibold text-ink">
                  Correo electrónico <span className="text-accent">*</span>
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  value={formPersonal.email}
                  onChange={(e) => setFormPersonal((f) => ({ ...f, email: e.target.value }))}
                  placeholder="coach@gimnasio.com"
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="staff-rol" className="block text-xs font-semibold text-ink">
                  Rol
                </label>
                <select
                  id="staff-rol"
                  value={formPersonal.role}
                  onChange={(e) => setFormPersonal((f) => ({ ...f, role: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  <option value="trainer">Entrenador</option>
                  <option value="branch_manager">Encargado de sede</option>
                  <option value="receptionist">Recepción</option>
                  <option value="company_admin">Admin de empresa</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="staff-pass" className="block text-xs font-semibold text-ink">
                Contraseña temporal (opcional · mín. 8 caracteres; si la dejas vacía se genera automática)
              </label>
              <input
                id="staff-pass"
                type="text"
                minLength={8}
                value={formPersonal.temporaryPassword}
                onChange={(e) => setFormPersonal((f) => ({ ...f, temporaryPassword: e.target.value }))}
                placeholder="Déjalo vacío para generar automática (ej. Sem-AB12-xyz!)"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
              />
            </div>
          </form>
        )}
      </ModalAccesible>
    </div>
  );
}

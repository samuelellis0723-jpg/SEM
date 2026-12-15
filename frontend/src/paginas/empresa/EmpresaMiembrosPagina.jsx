import { useCallback, useEffect, useId, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ImportadorCsvPreview } from '../../componentes/empresa/ImportadorCsvPreview.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { TarjetaQrDescargaPwa } from '../../componentes/ui/TarjetaQrDescargaPwa.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  asignarEntrenadorMiembro,
  confirmarImportacionMiembros,
  crearMiembro,
  listarMiembros,
  listarPersonalEmpresa,
  previsualizarImportacionMiembros,
} from '../../servicios/operacionServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ESTADO_PLAN = {
  up_to_date: 'Al día',
  in_grace: 'En gracia',
  overdue: 'Vencido',
  paid: 'Al día',
};

function mapearMiembro(raw) {
  const vencimiento = raw.membershipEndsAt || raw.validUntil || raw.membershipExpiresAt || null;
  const estadoPlan =
    !vencimiento && (raw.paymentStatus === 'overdue' || raw.paymentStatus === 'up_to_date' || !raw.paymentStatus)
      ? 'Pendiente de plan'
      : ESTADO_PLAN[raw.paymentStatus] || raw.paymentStatus || 'Al día';
  return {
    id: raw.id,
    cedula: raw.nationalId || raw.national_id || raw.cedula || '—',
    nombre: raw.fullName || raw.nombre || 'Cliente SEM',
    estado: raw.paymentStatus || 'up_to_date',
    plan: vencimiento ? `${estadoPlan} · Vence ${String(vencimiento).slice(0, 10)}` : estadoPlan,
    email: raw.email || '—',
    telefono: raw.phone || '—',
    assignedTrainerId: raw.assignedTrainerId || raw.assigned_trainer_id || '',
  };
}

export function EmpresaMiembrosPagina({
  estadoVista = 'success',
  miembrosIniciales,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const contexto = useOutletContext?.() || {};
  const sedeActivaId = contexto.sedeActivaId;
  const busquedaId = useId();
  const [miembros, setMiembros] = useState(miembrosIniciales || []);
  const [entrenadores, setEntrenadores] = useState([]);
  const [consulta, setConsulta] = useState('');
  const [modalManualAbierto, setModalManualAbierto] = useState(false);
  const [creandoMiembro, setCreandoMiembro] = useState(false);
  const [errorManual, setErrorManual] = useState('');
  const [avisoManual, setAvisoManual] = useState('');
  const [enlaceCreado, setEnlaceCreado] = useState('');
  const [copiadoEnlace, setCopiadoEnlace] = useState(false);
  const [formMiembro, setFormMiembro] = useState({
    fullName: '',
    nationalId: '',
    email: '',
    phone: '',
    assignedTrainerId: '',
    membershipEndsAt: '',
  });
  const [estadoCarga, setEstadoCarga] = useState(
    estadoVista === 'loading' ? 'loading' : 'success',
  );
  const [errorCarga, setErrorCarga] = useState(estadoVista === 'error');

  const cargarMiembros = useCallback(async (signal) => {
    setEstadoCarga('loading');
    setErrorCarga(false);
    try {
      const [respuesta, respPersonal] = await Promise.all([
        listarMiembros({}, { signal }),
        listarPersonalEmpresa({ signal }).catch(() => null),
      ]);
      setMiembros(
        extraerListaRespuesta(respuesta, ['members', 'items']).map(mapearMiembro),
      );
      const listaEntrenadores = extraerListaRespuesta(respPersonal, ['staff', 'items'])
        .filter((p) => (p.role || 'trainer') === 'trainer' && p.id)
        .map((p) => ({ id: p.id, nombre: p.fullName || p.nombre || 'Entrenador' }));
      setEntrenadores(listaEntrenadores);
      setEstadoCarga('success');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setErrorCarga(true);
      setEstadoCarga('error');
    }
  }, []);

  useEffect(() => {
    if (miembrosIniciales) return undefined;
    const controlador = new AbortController();
    cargarMiembros(controlador.signal);
    return () => controlador.abort();
  }, [cargarMiembros, miembrosIniciales]);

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
            cargarMiembros();
          }}
          className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
        >
          {te('comun.reintentar')}
        </button>
      </section>
    );
  }

  async function manejarImportacion(registrosValidos) {
    const filas = registrosValidos
      .map((registro) => ({
        fullName: String(registro.nombre || '').trim(),
        nationalId: String(registro.cedula || '').trim(),
      }))
      .filter((fila) => fila.fullName && fila.nationalId && fila.nationalId !== '—');

    if (filas.length === 0) {
      return { createdCount: 0, updatedCount: 0 };
    }

    const preview = await previsualizarImportacionMiembros({ rows: filas });
    const previewId = preview?.dato?.previewId;
    const commit = await confirmarImportacionMiembros(
      previewId ? { previewId } : { rows: filas },
    );

    await cargarMiembros();

    return {
      createdCount: commit?.dato?.createdCount ?? preview?.dato?.toCreateCount ?? 0,
      updatedCount: commit?.dato?.updatedCount ?? preview?.dato?.toUpdateCount ?? 0,
    };
  }

  const filtrados =
    estadoVista === 'empty'
      ? []
      : miembros.filter((m) => {
          const termino = consulta.trim().toLowerCase();
          if (!termino) return true;
          return (
            m.nombre.toLowerCase().includes(termino) ||
            m.cedula.toLowerCase().includes(termino) ||
            m.email.toLowerCase().includes(termino)
          );
        });

  async function manejarCrearMiembroManual(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    if (!formMiembro.fullName.trim() || !formMiembro.email.trim()) {
      setErrorManual('Completa al menos el nombre completo y el correo del miembro.');
      return;
    }
    if (formMiembro.nationalId.trim().length < 3) {
      setErrorManual('Ingresa la cédula o identificación del cliente (mínimo 3 caracteres).');
      return;
    }
    setCreandoMiembro(true);
    setErrorManual('');
    setEnlaceCreado('');
    setCopiadoEnlace(false);
    try {
      const resp = await crearMiembro({
        fullName: formMiembro.fullName.trim(),
        nationalId: formMiembro.nationalId.trim() || undefined,
        email: formMiembro.email.trim(),
        phone: formMiembro.phone.trim() || undefined,
        ...(ES_UUID_RE.test(String(formMiembro.assignedTrainerId || ''))
          ? { assignedTrainerId: formMiembro.assignedTrainerId }
          : {}),
        ...(formMiembro.membershipEndsAt ? { membershipEndsAt: formMiembro.membershipEndsAt } : {}),
        ...(ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {}),
      });
      const link = resp?.dato?.activationLink || resp?.dato?.activationUrl || '';
      setAvisoManual(`Miembro "${formMiembro.fullName.trim()}" agregado al directorio.`);
      setFormMiembro({
        fullName: '',
        nationalId: '',
        email: '',
        phone: '',
        assignedTrainerId: '',
        membershipEndsAt: '',
      });
      if (link) {
        setEnlaceCreado(link);
      } else {
        setModalManualAbierto(false);
      }
      await cargarMiembros();
    } catch (err) {
      const detalle = Array.isArray(err?.detalles) && err.detalles[0]?.mensaje;
      setErrorManual(detalle || err?.mensaje || 'No se pudo registrar el miembro.');
    } finally {
      setCreandoMiembro(false);
    }
  }

  async function manejarAsignarEntrenadorFila(miembroId, trainerId) {
    try {
      await asignarEntrenadorMiembro(miembroId, trainerId || null);
      setMiembros((prev) =>
        prev.map((m) => (m.id === miembroId ? { ...m, assignedTrainerId: trainerId || '' } : m)),
      );
      setAvisoManual('Entrenador asignado correctamente.');
    } catch (err) {
      setAvisoManual(err?.mensaje || 'No se pudo asignar el entrenador.');
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sem-meta text-xs font-semibold text-accent">DIRECTORIO · UPSERT</p>
          <h1 className="sem-serif mt-0.5 text-3xl text-ink">{te('miembros.titulo')}</h1>
          <p className="mt-1 text-sm text-muted">{te('miembros.subtitulo')}</p>
        </div>
        <Boton
          variante="primario"
          tamano="sm"
          onClick={() => {
            setErrorManual('');
            setEnlaceCreado('');
            setCopiadoEnlace(false);
            setModalManualAbierto(true);
          }}
        >
          + Agregar miembro
        </Boton>
      </header>

      {avisoManual ? (
        <p role="status" className="rounded-xl border border-olive/35 bg-[#EEF3EE] px-4 py-2.5 text-sm text-[#334B37]">
          {avisoManual}
        </p>
      ) : null}

      <ImportadorCsvPreview
        cedulasExistentes={miembros.map((m) => m.cedula)}
        alConfirmarImportacion={manejarImportacion}
      />

      <section
        aria-labelledby="directorio-miembros-titulo"
        className="rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="directorio-miembros-titulo" className="text-xl text-ink">
            {te('miembros.directorioTitulo')}
          </h2>

          <div className="w-full sm:w-72">
            <label htmlFor={busquedaId} className="sr-only">
              {te('comun.buscar')}
            </label>
            <input
              id={busquedaId}
              type="search"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              placeholder={te('miembros.buscarPlaceholder')}
              className="min-h-[44px] w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        {filtrados.length === 0 ? (
          <p role="status" className="mt-5 text-sm text-muted">
            {te('miembros.sinMiembros')}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-md border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                  <th scope="col" className="px-4 py-3">{te('miembros.colCedula')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colNombre')}</th>
                  <th scope="col" className="px-4 py-3">{te('miembros.colPlan')}</th>
                  <th scope="col" className="px-4 py-3">Entrenador asignado</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((miembro) => (
                  <tr key={miembro.id} className="border-b border-line/70 last:border-b-0">
                    <td className="sem-tabular px-4 py-3 font-medium text-ink">{miembro.cedula}</td>
                    <td className="px-4 py-3 text-ink">{miembro.nombre}</td>
                    <td className="px-4 py-3 text-muted">{miembro.plan}</td>
                    <td className="px-4 py-3">
                      {entrenadores.length > 0 && ES_UUID_RE.test(String(miembro.id || '')) ? (
                        <select
                          aria-label={`Asignar entrenador a ${miembro.nombre}`}
                          value={miembro.assignedTrainerId || ''}
                          onChange={(e) => manejarAsignarEntrenadorFila(miembro.id, e.target.value)}
                          className="min-h-[34px] rounded-lg border border-line bg-paper px-2 py-1 text-xs text-ink"
                        >
                          <option value="">Sin asignar (asignar después)</option>
                          {entrenadores.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.nombre}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-muted">Sin asignar</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ModalAccesible
        abierto={modalManualAbierto}
        onCerrar={() => setModalManualAbierto(false)}
        titulo={enlaceCreado ? 'Miembro creado · Enlace de activación' : 'Agregar miembro manualmente'}
        pie={
          enlaceCreado ? (
            <>
              <Boton
                variante="primario"
                onClick={async () => {
                  try {
                    await navigator.clipboard?.writeText(enlaceCreado);
                  } catch {
                    // ignore
                  }
                  setCopiadoEnlace(true);
                }}
              >
                {copiadoEnlace ? '✓ Enlace copiado' : 'Copiar enlace para WhatsApp'}
              </Boton>
              <Boton variante="secundario" onClick={() => setModalManualAbierto(false)}>
                Listo
              </Boton>
            </>
          ) : (
            <>
              <Boton variante="secundario" onClick={() => setModalManualAbierto(false)}>
                Cancelar
              </Boton>
              <Boton
                variante="primario"
                disabled={creandoMiembro || !formMiembro.fullName.trim() || !formMiembro.email.trim()}
                onClick={manejarCrearMiembroManual}
              >
                {creandoMiembro ? 'Guardando...' : 'Guardar miembro'}
              </Boton>
            </>
          )
        }
      >
        {enlaceCreado ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-olive/35 bg-[#EEF3EE] p-4 text-xs text-[#334B37]">
              <p className="font-semibold">Comparte este enlace para que el cliente active su app SEM:</p>
              <p className="break-all rounded-lg bg-surface p-2.5 font-mono text-[11px] text-ink">
                {enlaceCreado}
              </p>
            </div>
            <TarjetaQrDescargaPwa
              url={enlaceCreado}
              titulo="QR para descargar la app y activar cuenta"
              descripcion="El cliente puede escanear este QR con su teléfono para crear su contraseña e instalar la PWA."
              tamano="sm"
              mostrarEnlace={false}
            />
          </div>
        ) : (
        <form onSubmit={manejarCrearMiembroManual} className="space-y-3">
          {errorManual ? (
            <p role="alert" className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3 py-2 text-xs font-semibold text-accent">
              {errorManual}
            </p>
          ) : null}
          <div>
            <label htmlFor="miembro-manual-nombre" className="block text-xs font-semibold text-ink">
              Nombre completo <span className="text-accent">*</span>
            </label>
            <input
              id="miembro-manual-nombre"
              type="text"
              required
              value={formMiembro.fullName}
              onChange={(e) => setFormMiembro((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Ej. María Fernanda Castro"
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="miembro-manual-cedula" className="block text-xs font-semibold text-ink">
                Cédula / ID <span className="text-accent">*</span>
              </label>
              <input
                id="miembro-manual-cedula"
                type="text"
                required
                value={formMiembro.nationalId}
                onChange={(e) => setFormMiembro((f) => ({ ...f, nationalId: e.target.value }))}
                placeholder="1-1234-5678"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="miembro-manual-tel" className="block text-xs font-semibold text-ink">
                WhatsApp / Teléfono
              </label>
              <input
                id="miembro-manual-tel"
                type="tel"
                value={formMiembro.phone}
                onChange={(e) => setFormMiembro((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+506 8888-0000"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label htmlFor="miembro-manual-email" className="block text-xs font-semibold text-ink">
              Correo electrónico <span className="text-accent">*</span>
            </label>
            <input
              id="miembro-manual-email"
              type="email"
              required
              value={formMiembro.email}
              onChange={(e) => setFormMiembro((f) => ({ ...f, email: e.target.value }))}
              placeholder="cliente@correo.com"
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="miembro-manual-trainer" className="block text-xs font-semibold text-ink">
                Entrenador asignado
              </label>
              <select
                id="miembro-manual-trainer"
                value={formMiembro.assignedTrainerId}
                onChange={(e) => setFormMiembro((f) => ({ ...f, assignedTrainerId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                <option value="">Sin asignar (asignar después)</option>
                {entrenadores.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="miembro-manual-vence" className="block text-xs font-semibold text-ink">
                Fecha de vencimiento (opcional)
              </label>
              <input
                id="miembro-manual-vence"
                type="date"
                value={formMiembro.membershipEndsAt}
                onChange={(e) => setFormMiembro((f) => ({ ...f, membershipEndsAt: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
        </form>
        )}
      </ModalAccesible>
    </div>
  );
}

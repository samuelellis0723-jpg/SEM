import { useCallback, useEffect, useId, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ImportadorCsvPreview } from '../../componentes/empresa/ImportadorCsvPreview.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { ModalAccesible } from '../../componentes/ui/ModalAccesible.jsx';
import { TarjetaQrDescargaPwa } from '../../componentes/ui/TarjetaQrDescargaPwa.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { extraerListaRespuesta } from '../../servicios/apiCliente.js';
import {
  actualizarMiembro,
  asignarEntrenadorMiembro,
  confirmarImportacionMiembros,
  crearMiembro,
  eliminarMiembro,
  listarMiembros,
  listarPersonalEmpresa,
  previsualizarImportacionMiembros,
} from '../../servicios/operacionServicio.js';

const ES_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function calcularEdadDesdeFecha(fechaIso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fechaIso || '').trim());
  if (!m) return '';
  const hoy = new Date();
  let anos = hoy.getFullYear() - Number(m[1]);
  const mesDiff = hoy.getMonth() + 1 - Number(m[2]);
  if (mesDiff < 0 || (mesDiff === 0 && hoy.getDate() < Number(m[3]))) anos -= 1;
  return anos >= 1 && anos <= 120 ? String(anos) : '';
}

function generarClaveTemporal() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const a = letras[Math.floor(Math.random() * letras.length)];
  const b = letras[Math.floor(Math.random() * letras.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `Sem-${a}${b}${num}!`;
}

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
    birthDate: raw.birthDate || raw.birth_date || '',
    age: raw.age ?? calcularEdadDesdeFecha(raw.birthDate || raw.birth_date || ''),
    biologicalSex: raw.biologicalSex || raw.biological_sex || '',
    emergencyPhone: raw.emergencyPhone || raw.emergency_phone || '',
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
  const [miembroCreadoKit, setMiembroCreadoKit] = useState(null);
  const [copiadoEnlace, setCopiadoEnlace] = useState(false);
  const [copiadoCampo, setCopiadoCampo] = useState('');
  const [formMiembro, setFormMiembro] = useState({
    fullName: '',
    nationalId: '',
    email: '',
    phone: '',
    birthDate: '',
    age: '',
    biologicalSex: '',
    emergencyPhone: '',
    assignedTrainerId: '',
    membershipEndsAt: '',
    temporaryPassword: '',
  });
  const [miembroEditando, setMiembroEditando] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState('');
  const [miembroEliminando, setMiembroEliminando] = useState(null);
  const [eliminandoMiembro, setEliminandoMiembro] = useState(false);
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

  async function copiarTexto(texto, clave) {
    if (!texto) return;
    try {
      await navigator.clipboard?.writeText?.(texto);
    } catch {
      // ignore
    }
    setCopiadoCampo(clave);
    setTimeout(() => setCopiadoCampo((prev) => (prev === clave ? '' : prev)), 2500);
  }

  function construirKitMiembro(kit) {
    if (!kit) return '';
    const origen = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://app.sem.fit';
    return [
      `¡Hola ${kit.fullName}!`,
      `Tu perfil en SEM ya está activo (Cliente).`,
      '',
      `🔗 Acceso web: ${origen}/login`,
      `📧 Correo: ${kit.email}`,
      kit.temporaryPassword
        ? `🔑 Contraseña temporal: ${kit.temporaryPassword}`
        : `🔑 Tu cuenta previa en SEM quedó vinculada (conservas tu contraseña actual).`,
      kit.activationLink
        ? `🛡️ Activar cuenta / cambiar contraseña (válido 48 h): ${kit.activationLink}`
        : '',
      '',
      '— Equipo SEM',
    ]
      .filter(Boolean)
      .join('\n');
  }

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
    const passLimpia = formMiembro.temporaryPassword.trim();
    if (passLimpia.length < 8) {
      setErrorManual('La contraseña temporal es obligatoria y debe tener al menos 8 caracteres.');
      return;
    }
    setCreandoMiembro(true);
    setErrorManual('');
    setEnlaceCreado('');
    setMiembroCreadoKit(null);
    setCopiadoEnlace(false);
    setCopiadoCampo('');
    try {
      const resp = await crearMiembro({
        fullName: formMiembro.fullName.trim(),
        nationalId: formMiembro.nationalId.trim() || undefined,
        email: formMiembro.email.trim(),
        phone: formMiembro.phone.trim() || undefined,
        ...(formMiembro.birthDate ? { birthDate: formMiembro.birthDate } : {}),
        ...(formMiembro.age !== '' ? { age: Number(formMiembro.age) } : {}),
        ...(formMiembro.biologicalSex ? { biologicalSex: formMiembro.biologicalSex } : {}),
        ...(formMiembro.emergencyPhone.trim() ? { emergencyPhone: formMiembro.emergencyPhone.trim() } : {}),
        ...(ES_UUID_RE.test(String(formMiembro.assignedTrainerId || ''))
          ? { assignedTrainerId: formMiembro.assignedTrainerId }
          : {}),
        ...(formMiembro.membershipEndsAt ? { membershipEndsAt: formMiembro.membershipEndsAt } : {}),
        ...(ES_UUID_RE.test(String(sedeActivaId || '')) ? { branchId: sedeActivaId } : {}),
        ...(passLimpia ? { temporaryPassword: passLimpia } : {}),
      });
      const dato = resp?.dato || {};
      const link = dato.activationLink || dato.activationUrl || '';
      const kit = {
        fullName: dato.member?.fullName || formMiembro.fullName.trim(),
        email: dato.member?.email || formMiembro.email.trim(),
        temporaryPassword: dato.temporaryPassword || null,
        activationLink: link,
      };
      setAvisoManual(`Miembro "${kit.fullName}" agregado al directorio.`);
      setFormMiembro({
        fullName: '',
        nationalId: '',
        email: '',
        phone: '',
        birthDate: '',
        age: '',
        biologicalSex: '',
        emergencyPhone: '',
        assignedTrainerId: '',
        membershipEndsAt: '',
        temporaryPassword: '',
      });
      setEnlaceCreado(link || `${window.location.origin}/login`);
      setMiembroCreadoKit(kit);
      await cargarMiembros();
    } catch (err) {
      const detalle = Array.isArray(err?.detalles) && err.detalles[0]?.mensaje;
      setErrorManual(detalle || err?.mensaje || 'No se pudo registrar el miembro.');
    } finally {
      setCreandoMiembro(false);
    }
  }

  async function manejarGuardarEdicion(evento) {
    if (evento?.preventDefault) evento.preventDefault();
    if (!miembroEditando) return;
    if (!miembroEditando.fullName.trim() || miembroEditando.fullName.trim().length < 2) {
      setErrorEdicion('El nombre completo debe tener al menos 2 caracteres.');
      return;
    }
    if (!miembroEditando.nationalId.trim() || miembroEditando.nationalId.trim().length < 3) {
      setErrorEdicion('La cédula debe tener al menos 3 caracteres.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(miembroEditando.email.trim())) {
      setErrorEdicion('Ingresa un correo electrónico válido.');
      return;
    }
    setGuardandoEdicion(true);
    setErrorEdicion('');
    try {
      await actualizarMiembro(miembroEditando.id, {
        fullName: miembroEditando.fullName.trim(),
        nationalId: miembroEditando.nationalId.trim(),
        phone: miembroEditando.phone.trim() || null,
        email: miembroEditando.email.trim(),
        birthDate: miembroEditando.birthDate || null,
        age: miembroEditando.age !== '' && miembroEditando.age !== null ? Number(miembroEditando.age) : null,
        biologicalSex: miembroEditando.biologicalSex || null,
        emergencyPhone: miembroEditando.emergencyPhone.trim() || null,
        assignedTrainerId: miembroEditando.assignedTrainerId || null,
      });
      setAvisoManual(`Datos de "${miembroEditando.fullName.trim()}" actualizados.`);
      setMiembroEditando(null);
      await cargarMiembros();
    } catch (err) {
      const detalle = Array.isArray(err?.detalles) && err.detalles[0]?.mensaje;
      setErrorEdicion(detalle || err?.mensaje || 'No se pudieron guardar los cambios.');
    } finally {
      setGuardandoEdicion(false);
    }
  }

  async function manejarConfirmarEliminar() {
    if (!miembroEliminando) return;
    setEliminandoMiembro(true);
    try {
      await eliminarMiembro(miembroEliminando.id);
      setMiembros((prev) => prev.filter((m) => m.id !== miembroEliminando.id));
      setAvisoManual(`Cliente "${miembroEliminando.nombre}" eliminado permanentemente de la base de datos.`);
      setMiembroEliminando(null);
      await cargarMiembros();
    } catch (err) {
      setAvisoManual(err?.mensaje || 'No se pudo eliminar el cliente.');
      setMiembroEliminando(null);
    } finally {
      setEliminandoMiembro(false);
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
                  <th scope="col" className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((miembro) => (
                  <tr key={miembro.id} className="border-b border-line/70 last:border-b-0">
                    <td className="sem-tabular px-4 py-3 font-medium text-ink">{miembro.cedula}</td>
                    <td className="px-4 py-3 text-ink">
                      <p className="font-medium">{miembro.nombre}</p>
                      <p className="text-[11px] text-muted">{miembro.email} · {miembro.telefono}</p>
                    </td>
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
                    <td className="px-4 py-3 text-right">
                      {ES_UUID_RE.test(String(miembro.id || '')) ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setErrorEdicion('');
                              setMiembroEditando({
                                id: miembro.id,
                                fullName: miembro.nombre === 'Cliente SEM' ? '' : miembro.nombre,
                                nationalId: miembro.cedula === '—' ? '' : miembro.cedula,
                                phone: miembro.telefono === '—' ? '' : miembro.telefono,
                                email: miembro.email === '—' ? '' : miembro.email,
                                birthDate: miembro.birthDate || '',
                                age: miembro.age ?? calcularEdadDesdeFecha(miembro.birthDate || ''),
                                biologicalSex: miembro.biologicalSex || '',
                                emergencyPhone: miembro.emergencyPhone || '',
                                assignedTrainerId: miembro.assignedTrainerId || '',
                              });
                            }}
                            className="cursor-pointer rounded-lg border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-ink hover:border-ink/40"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setMiembroEliminando(miembro)}
                            className="cursor-pointer rounded-lg border border-accent/35 bg-paper px-2.5 py-1 text-xs font-semibold text-accent hover:bg-[#FDF2F1]"
                          >
                            Eliminar
                          </button>
                        </div>
                      ) : null}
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
        titulo={enlaceCreado ? 'Miembro creado · Kit de acceso listo' : 'Agregar miembro manualmente'}
        pie={
          enlaceCreado ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Boton
                variante="primario"
                onClick={async () => {
                  const texto = miembroCreadoKit ? construirKitMiembro(miembroCreadoKit) : enlaceCreado;
                  try {
                    await navigator.clipboard?.writeText(texto);
                  } catch {
                    // ignore
                  }
                  setCopiadoEnlace(true);
                }}
              >
                {copiadoEnlace ? '✓ Kit copiado' : 'Copiar kit WhatsApp'}
              </Boton>
              <Boton variante="secundario" onClick={() => setModalManualAbierto(false)}>
                Listo
              </Boton>
            </div>
          ) : (
            <>
              <Boton variante="secundario" onClick={() => setModalManualAbierto(false)}>
                Cancelar
              </Boton>
              <Boton
                variante="primario"
                disabled={
                  creandoMiembro ||
                  !formMiembro.fullName.trim() ||
                  !formMiembro.email.trim() ||
                  formMiembro.temporaryPassword.trim().length < 8
                }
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
            <div className="space-y-3 rounded-xl border border-line bg-paper p-4 text-xs">
              {miembroCreadoKit?.email ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-muted">Correo de acceso</p>
                    <p className="font-mono text-sm font-semibold text-ink">{miembroCreadoKit.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copiarTexto(miembroCreadoKit.email, 'email')}
                    className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                  >
                    {copiadoCampo === 'email' ? '✓ Copiado' : 'Copiar'}
                  </button>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-muted">Contraseña temporal</p>
                  <p className="font-mono text-sm font-semibold text-accent">
                    {miembroCreadoKit?.temporaryPassword || 'Cuenta existente vinculada (conserva su contraseña)'}
                  </p>
                </div>
                {miembroCreadoKit?.temporaryPassword ? (
                  <button
                    type="button"
                    onClick={() => copiarTexto(miembroCreadoKit.temporaryPassword, 'pass')}
                    className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
                  >
                    {copiadoCampo === 'pass' ? '✓ Copiado' : 'Copiar'}
                  </button>
                ) : null}
              </div>

              <div className="border-t border-line pt-2.5">
                <p className="text-[11px] text-muted">Enlace de activación (para crear contraseña propia)</p>
                <p className="mt-1 break-all rounded-lg bg-surface p-2 font-mono text-[11px] text-ink">
                  {enlaceCreado}
                </p>
              </div>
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="miembro-manual-nac" className="block text-xs font-semibold text-ink">
                Fecha de nacimiento
              </label>
              <input
                id="miembro-manual-nac"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={formMiembro.birthDate}
                onChange={(e) => {
                  const fecha = e.target.value;
                  setFormMiembro((f) => ({
                    ...f,
                    birthDate: fecha,
                    age: calcularEdadDesdeFecha(fecha),
                  }));
                }}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="miembro-manual-edad" className="block text-xs font-semibold text-ink">
                Edad (automática)
              </label>
              <input
                id="miembro-manual-edad"
                type="text"
                readOnly
                value={formMiembro.age ? `${formMiembro.age} años` : ''}
                placeholder="Se calcula con la fecha"
                className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="miembro-manual-sexo" className="block text-xs font-semibold text-ink">
                Sexo
              </label>
              <select
                id="miembro-manual-sexo"
                value={formMiembro.biologicalSex}
                onChange={(e) => setFormMiembro((f) => ({ ...f, biologicalSex: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                <option value="">Seleccionar...</option>
                <option value="male">Hombre</option>
                <option value="female">Mujer</option>
              </select>
            </div>
            <div>
              <label htmlFor="miembro-manual-emergencia" className="block text-xs font-semibold text-ink">
                Tel. de emergencia
              </label>
              <input
                id="miembro-manual-emergencia"
                type="tel"
                value={formMiembro.emergencyPhone}
                onChange={(e) => setFormMiembro((f) => ({ ...f, emergencyPhone: e.target.value }))}
                placeholder="+506 8800-0000"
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
          <div>
            <label htmlFor="miembro-manual-pass" className="block text-xs font-semibold text-ink">
              Contraseña temporal (mín. 8 caracteres) <span className="text-accent">*</span>
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="miembro-manual-pass"
                type="text"
                required
                minLength={8}
                value={formMiembro.temporaryPassword}
                onChange={(e) => setFormMiembro((f) => ({ ...f, temporaryPassword: e.target.value }))}
                placeholder="Ej. Sem-AB1234!"
                className="w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-sm text-ink"
              />
              <button
                type="button"
                onClick={() => setFormMiembro((f) => ({ ...f, temporaryPassword: generarClaveTemporal() }))}
                className="shrink-0 cursor-pointer rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:border-ink/40"
              >
                Generar
              </button>
            </div>
          </div>
        </form>
        )}
      </ModalAccesible>

      <ModalAccesible
        abierto={Boolean(miembroEditando)}
        onCerrar={() => setMiembroEditando(null)}
        titulo="Editar datos del cliente"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setMiembroEditando(null)}>
              Cancelar
            </Boton>
            <Boton variante="primario" cargando={guardandoEdicion} onClick={manejarGuardarEdicion}>
              Guardar cambios
            </Boton>
          </>
        }
      >
        {miembroEditando ? (
          <form onSubmit={manejarGuardarEdicion} className="space-y-3">
            {errorEdicion ? (
              <p role="alert" className="rounded-xl border border-accent/40 bg-[#FDF2F1] px-3 py-2 text-xs font-semibold text-accent">
                {errorEdicion}
              </p>
            ) : null}
            <div>
              <label htmlFor="edit-miembro-nombre" className="block text-xs font-semibold text-ink">
                Nombre completo <span className="text-accent">*</span>
              </label>
              <input
                id="edit-miembro-nombre"
                type="text"
                required
                value={miembroEditando.fullName}
                onChange={(e) => setMiembroEditando((prev) => ({ ...prev, fullName: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-miembro-cedula" className="block text-xs font-semibold text-ink">
                  Cédula / ID <span className="text-accent">*</span>
                </label>
                <input
                  id="edit-miembro-cedula"
                  type="text"
                  required
                  value={miembroEditando.nationalId}
                  onChange={(e) => setMiembroEditando((prev) => ({ ...prev, nationalId: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="edit-miembro-tel" className="block text-xs font-semibold text-ink">
                  Teléfono / WhatsApp
                </label>
                <input
                  id="edit-miembro-tel"
                  type="tel"
                  value={miembroEditando.phone}
                  onChange={(e) => setMiembroEditando((prev) => ({ ...prev, phone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-miembro-email" className="block text-xs font-semibold text-ink">
                Correo electrónico <span className="text-accent">*</span>
              </label>
              <input
                id="edit-miembro-email"
                type="email"
                required
                value={miembroEditando.email}
                onChange={(e) => setMiembroEditando((prev) => ({ ...prev, email: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-miembro-nac" className="block text-xs font-semibold text-ink">
                  Fecha de nacimiento
                </label>
                <input
                  id="edit-miembro-nac"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={miembroEditando.birthDate || ''}
                  onChange={(e) => {
                    const fecha = e.target.value;
                    setMiembroEditando((prev) => ({
                      ...prev,
                      birthDate: fecha,
                      age: calcularEdadDesdeFecha(fecha),
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="edit-miembro-edad" className="block text-xs font-semibold text-ink">
                  Edad (automática)
                </label>
                <input
                  id="edit-miembro-edad"
                  type="text"
                  readOnly
                  value={miembroEditando.age ? `${miembroEditando.age} años` : ''}
                  placeholder="Se calcula con la fecha"
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-miembro-sexo" className="block text-xs font-semibold text-ink">
                  Sexo
                </label>
                <select
                  id="edit-miembro-sexo"
                  value={miembroEditando.biologicalSex}
                  onChange={(e) => setMiembroEditando((prev) => ({ ...prev, biologicalSex: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                >
                  <option value="">Seleccionar...</option>
                  <option value="male">Hombre</option>
                  <option value="female">Mujer</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-miembro-emergencia" className="block text-xs font-semibold text-ink">
                  Tel. de emergencia
                </label>
                <input
                  id="edit-miembro-emergencia"
                  type="tel"
                  value={miembroEditando.emergencyPhone}
                  onChange={(e) => setMiembroEditando((prev) => ({ ...prev, emergencyPhone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-miembro-trainer" className="block text-xs font-semibold text-ink">
                Entrenador asignado
              </label>
              <select
                id="edit-miembro-trainer"
                value={miembroEditando.assignedTrainerId || ''}
                onChange={(e) => setMiembroEditando((prev) => ({ ...prev, assignedTrainerId: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              >
                <option value="">Sin asignar</option>
                {entrenadores.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.nombre}
                  </option>
                ))}
              </select>
            </div>
          </form>
        ) : null}
      </ModalAccesible>

      <ModalAccesible
        abierto={Boolean(miembroEliminando)}
        onCerrar={() => setMiembroEliminando(null)}
        titulo="Eliminar cliente del gimnasio"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setMiembroEliminando(null)}>
              Cancelar
            </Boton>
            <Boton variante="acento" cargando={eliminandoMiembro} onClick={manejarConfirmarEliminar}>
              Sí, eliminar cliente
            </Boton>
          </>
        }
      >
        {miembroEliminando ? (
          <p className="text-sm text-ink">
            ¿Confirmas que deseas eliminar a <strong>{miembroEliminando.nombre}</strong> ({miembroEliminando.email}) de este gimnasio? Su acceso quedará revocado.
          </p>
        ) : null}
      </ModalAccesible>
    </div>
  );
}

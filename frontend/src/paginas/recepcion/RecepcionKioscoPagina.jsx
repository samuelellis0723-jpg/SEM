import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EscanerQrCamara } from '../../componentes/qr/EscanerQrCamara.jsx';
import { SlotBiometricoAdaptador } from '../../componentes/qr/SlotBiometricoAdaptador.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { LogoSem } from '../../componentes/ui/LogoSem.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import {
  resolverRutaInicialSesion,
  useSesionOpcional,
} from '../../contextos/SesionContexto.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
import { bloquearPinRecepcion } from '../../servicios/authServicio.js';
import {
  autorizarPasePorHoy as autorizarPasePorHoyApi,
  registrarCheckInRecepcion,
  registrarPagoManualRecepcion,
} from '../../servicios/operacionServicio.js';
import { RecepcionPinPagina } from './RecepcionPinPagina.jsx';

const FOTO_SVG_BASE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#EAE6DC"/><circle cx="60" cy="44" r="22" fill="#69685E"/><path d="M24 108c6-22 22-32 36-32s30 10 36 32" fill="#69685E"/></svg>',
  );

const MAPA_SEMAFORO = {
  green: 'verde',
  day_pass: 'verde',
  amber_grace: 'ambar',
  terracotta_overdue: 'terracota',
};

function fechaIsoLocal(fecha = new Date()) {
  return fecha.toISOString().slice(0, 10);
}

function sumarDias(fecha, dias) {
  const copia = new Date(fecha);
  copia.setUTCDate(copia.getUTCDate() + dias);
  return fechaIsoLocal(copia);
}

export function RecepcionKioscoPagina({
  estadoVista = 'success',
  pinSalida,
  validarPinSalida,
  alSalirAGerencia,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
  const navigate = useNavigate();
  const sesion = useSesionOpcional();
  const cedulaInputId = useId();
  const [cedulaBusqueda, setCedulaBusqueda] = useState('');
  const [verificacionActiva, setVerificacionActiva] = useState(null);
  const [segundosRestantes, setSegundosRestantes] = useState(4);
  const [pausado, setPausado] = useState(false);
  const [bitacora, setBitacora] = useState([]);
  const [mensajeAccion, setMensajeAccion] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [validando, setValidando] = useState(false);
  const [mostrarPagoRapido, setMostrarPagoRapido] = useState(false);
  const [montoManual, setMontoManual] = useState('35000');
  const [metodoManual, setMetodoManual] = useState('SINPE');
  const [referenciaManual, setReferenciaManual] = useState('');
  const [mostrarModalPin, setMostrarModalPin] = useState(false);

  useEffect(() => {
    if (!verificacionActiva || pausado) {
      return undefined;
    }

    const intervalo = window.setInterval(() => {
      setSegundosRestantes((prev) => {
        if (prev <= 1) {
          setVerificacionActiva(null);
          return 4;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalo);
  }, [verificacionActiva, pausado]);

  function registrarEnBitacora(persona, nota) {
    const hora = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setBitacora((prev) => [
      {
        id: `${persona.id}-${Date.now()}`,
        hora,
        nombre: persona.nombre,
        semaforo: persona.semaforo,
        nota,
      },
      ...prev,
    ]);
  }

  function mapearVerificacion(dato) {
    const miembro = dato?.memberSummary || {};
    const semaforo = MAPA_SEMAFORO[dato?.paymentSemaphore] || 'terracota';
    return {
      id: miembro.clientProfileId || miembro.userId || `m-${Date.now()}`,
      clientProfileId: miembro.clientProfileId || null,
      userId: miembro.userId || null,
      cedula: miembro.nationalId || '',
      nombre: miembro.fullName || 'Cliente SEM',
      sede: sesion?.entornoActivo?.branchName || 'Sede activa',
      entrenadorHoy: miembro.assignedTrainerId ? 'Entrenador asignado' : 'Sin asignar',
      semaforo,
      diaGracia: Number(dato?.graceDaysRemaining ?? 0),
      fotoUrl: miembro.avatarStoragePath || FOTO_SVG_BASE,
      attendanceId: dato?.attendanceId || null,
      entryGranted: Boolean(dato?.entryGranted),
    };
  }

  async function procesarCodigo(codigo) {
    const valor = String(codigo || '').trim();
    if (!valor || validando) return;

    let payload;
    if (valor.startsWith('sem_entry_v1.')) {
      payload = { method: 'qr_hmac', qrToken: valor };
    } else if (/^[0-9]{1,2}-?[0-9]{3,5}-?[0-9]{3,5}$/.test(valor)) {
      payload = { method: 'national_id', nationalId: valor };
    } else {
      setVerificacionActiva(null);
      setErrorAccion(
        'Código QR inválido. Pide al cliente abrir "QR Sala" en su app SEM o verifica la cédula.',
      );
      return;
    }

    setValidando(true);
    setErrorAccion('');
    setMensajeAccion('');
    try {
      const respuesta = await registrarCheckInRecepcion(payload);
      const dato = respuesta?.dato;
      if (!dato?.memberSummary) {
        throw new Error('La recepción no devolvió los datos del miembro.');
      }
      const persona = mapearVerificacion(dato);
      setVerificacionActiva(persona);
      setSegundosRestantes(4);
      setPausado(false);
      setMostrarPagoRapido(false);

      if (persona.entryGranted) {
        registrarEnBitacora(
          persona,
          persona.semaforo === 'verde' ? 'Al día · Ingreso registrado' : 'Gracia · Ingreso registrado',
        );
      } else {
        setMensajeAccion(dato.message || te('recepcion.semaforoTerracotaDetalle'));
      }
    } catch (err) {
      setVerificacionActiva(null);
      setErrorAccion(err?.mensaje || te('comun.errorDescripcion'));
    } finally {
      setValidando(false);
    }
  }

  function buscarPorCedula(evento) {
    evento.preventDefault();
    const valor = cedulaBusqueda.trim();
    if (!valor) return;
    procesarCodigo(valor);
    setCedulaBusqueda('');
  }

  function abrirPagoManual() {
    setPausado(true);
    setMostrarPagoRapido(true);
  }

  function metodoPagoApi(metodo) {
    if (metodo === 'SINPE') return 'sinpe';
    if (metodo === 'Transferencia') return 'transfer';
    if (metodo === 'Tarjeta') return 'card';
    return 'cash';
  }

  async function confirmarPagoManualKiosco(evento) {
    evento.preventDefault();
    if (!verificacionActiva?.clientProfileId) return;

    const monto = Number(montoManual);
    if (!Number.isFinite(monto) || monto <= 0) {
      setErrorAccion(te('pagos.campoMonto') + ': ' + montoManual);
      return;
    }

    setValidando(true);
    setErrorAccion('');
    try {
      const hoy = new Date();
      await registrarPagoManualRecepcion({
        clientProfileId: verificacionActiva.clientProfileId,
        amount: monto,
        currency: 'CRC',
        paymentMethod: metodoPagoApi(metodoManual),
        periodStart: fechaIsoLocal(hoy),
        periodEnd: sumarDias(hoy, 30),
        referenceCode: referenciaManual.trim() || undefined,
      });

      const actualizado = { ...verificacionActiva, semaforo: 'verde', diaGracia: 0 };
      setVerificacionActiva(actualizado);
      setMostrarPagoRapido(false);
      setMensajeAccion(te('recepcion.pagoKioscoMsg'));
      registrarEnBitacora(actualizado, `Pago manual (${metodoManual})`);
      setReferenciaManual('');
    } catch (err) {
      setErrorAccion(err?.mensaje || te('comun.errorDescripcion'));
    } finally {
      setValidando(false);
    }
  }

  async function autorizarPasePorHoy() {
    if (!verificacionActiva?.clientProfileId) return;
    setValidando(true);
    setErrorAccion('');
    try {
      await autorizarPasePorHoyApi(verificacionActiva.clientProfileId, {
        amount: 0,
        currency: 'CRC',
        paymentMethod: 'cash',
      });
      const actualizado = { ...verificacionActiva, semaforo: 'verde', diaGracia: 0 };
      setVerificacionActiva(actualizado);
      setPausado(true);
      setMensajeAccion(te('recepcion.paseAutorizadoMsg'));
      registrarEnBitacora(actualizado, 'Pase autorizado por hoy');
    } catch (err) {
      setErrorAccion(err?.mensaje || te('comun.errorDescripcion'));
    } finally {
      setValidando(false);
    }
  }

  async function manejarValidacionPinSalida(pinIngresado) {
    if (typeof validarPinSalida === 'function') {
      const valido = await validarPinSalida(pinIngresado);
      if (valido) {
        setMostrarModalPin(false);
        alSalirAGerencia?.();
      }
      return Boolean(valido);
    }

    if (typeof pinSalida === 'string') {
      const valido = pinIngresado === pinSalida;
      if (valido) {
        setMostrarModalPin(false);
        alSalirAGerencia?.();
      }
      return valido;
    }

    if (sesion?.estaAutenticado) {
      try {
        await bloquearPinRecepcion();
        const dato = await sesion.recargarSesion();
        setMostrarModalPin(false);
        if (alSalirAGerencia) {
          alSalirAGerencia();
        } else {
          navigate(dato?.user ? resolverRutaInicialSesion(dato) : '/login', { replace: true });
        }
        return true;
      } catch {
        return false;
      }
    }

    const valido = pinIngresado === '1234';
    if (valido) {
      setMostrarModalPin(false);
      alSalirAGerencia?.();
    }
    return valido;
  }

  if (estadoVista === 'loading') {
    return (
      <main className="min-h-dvh bg-paper p-6">
        <TarjetaWashi role="status" className="mx-auto max-w-4xl text-center">
          <p className="text-sm text-muted">{te('comun.cargando')}</p>
        </TarjetaWashi>
      </main>
    );
  }

  if (estadoVista === 'error') {
    return (
      <main className="min-h-dvh bg-paper p-6">
        <TarjetaWashi role="alert" className="mx-auto max-w-4xl border-clinical-red/40 text-center">
          <h1 className="sem-serif text-2xl text-ink">{te('comun.errorTitulo')}</h1>
          <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
          <div className="mt-4 flex justify-center">
            <Boton variante="acento" onClick={() => alReintentar?.()}>
              {te('comun.reintentar')}
            </Boton>
          </div>
        </TarjetaWashi>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="border-b border-line bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <LogoSem className="h-6 w-auto object-contain" />
            <span aria-hidden="true" className="h-4 w-px bg-line" />
            <h1 className="sem-serif text-xl text-ink">{te('recepcion.kioscoTitulo')}</h1>
            <SelloHanko tono="oliva">{te('recepcion.kioscoBadgeAislado')}</SelloHanko>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!pinSalida && typeof validarPinSalida !== 'function' ? (
              <div
                role="group"
                aria-label="Modo de operación"
                className="inline-flex items-center rounded-full border border-line bg-paper p-1"
              >
                <button
                  type="button"
                  aria-pressed="false"
                  onClick={() => {
                    if (sesion?.tieneRol?.(['RECEPTION_KIOSK', 'RECEPTION'])) {
                      setMostrarModalPin(true);
                    } else {
                      navigate('/empresa/resumen');
                    }
                  }}
                  className="min-h-[40px] cursor-pointer rounded-full bg-transparent px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface"
                >
                  Empresa
                </button>
                <button
                  type="button"
                  aria-pressed="true"
                  className="min-h-[40px] cursor-default rounded-full bg-ink px-3 text-xs font-semibold text-paper"
                >
                  Kiosco
                </button>
              </div>
            ) : null}
            <SelectorIdioma />
            {pinSalida || typeof validarPinSalida === 'function' ? (
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={() => setMostrarModalPin(true)}
              >
                {te('recepcion.salirGerenciaBtn')}
              </Boton>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <EscanerQrCamara alEscanearCodigo={procesarCodigo} mostrarSimulacion={false} />

          <TarjetaWashi aria-labelledby="busqueda-cedula-titulo">
            <p className="sem-meta text-[11px] font-semibold text-accent">VERIFICACIÓN DIRECTA</p>
            <h2 id="busqueda-cedula-titulo" className="sem-serif mt-1 text-lg text-ink">
              {te('recepcion.busquedaCedulaLabel')}
            </h2>
            <form onSubmit={buscarPorCedula} className="mt-3 flex flex-wrap gap-2">
              <label htmlFor={cedulaInputId} className="sr-only">
                {te('recepcion.busquedaCedulaLabel')}
              </label>
              <input
                id={cedulaInputId}
                type="text"
                value={cedulaBusqueda}
                onChange={(e) => setCedulaBusqueda(e.target.value)}
                placeholder={te('recepcion.busquedaCedulaPlaceholder')}
                className="min-h-[44px] flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
              <Boton type="submit">{te('recepcion.buscarCedulaBtn')}</Boton>
            </form>
          </TarjetaWashi>

          <SlotBiometricoAdaptador
            alSimularLectura={() => {
              setErrorAccion(te('recepcion.biometriaNoConfigurada'));
            }}
          />
        </div>

        <div className="space-y-6 lg:col-span-7">
          {errorAccion ? (
            <div
              role="alert"
              className="rounded-2xl border border-accent/50 bg-accent/10 px-4 py-3 text-sm font-medium text-accent"
            >
              {errorAccion}
            </div>
          ) : null}

          {verificacionActiva ? (
            <TarjetaWashi
              aria-live="polite"
              activa
              className="space-y-4"
            >
              <div className="flex flex-wrap items-start gap-5">
                <img
                  src={verificacionActiva.fotoUrl}
                  alt={te('recepcion.fotoOficialAlt', { nombre: verificacionActiva.nombre })}
                  className="h-28 w-28 rounded-2xl border border-line object-cover"
                />

                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="sem-serif text-2xl text-ink">{verificacionActiva.nombre}</h2>
                    <span className="sem-tabular rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-muted">
                      {pausado
                        ? te('recepcion.pausadoBadge')
                        : te('recepcion.cuentaRegresiva', { segundos: segundosRestantes })}
                    </span>
                  </div>

                  <p className="text-sm text-muted">
                    {verificacionActiva.sede} · {te('recepcion.entrenadorAsignado')}:{' '}
                    <strong className="text-ink">{verificacionActiva.entrenadorHoy}</strong>
                  </p>

                  {verificacionActiva.semaforo === 'verde' ? (
                    <div className="rounded-xl border-l-[3.5px] border border-olive/40 border-l-olive bg-olive/10 p-4 text-olive">
                      <p className="text-sm font-semibold">{te('recepcion.semaforoVerdeTitulo')}</p>
                      <p className="mt-1 text-xs">{te('recepcion.semaforoVerdeDetalle')}</p>
                    </div>
                  ) : null}

                  {verificacionActiva.semaforo === 'ambar' ? (
                    <div className="rounded-xl border-l-[3.5px] border border-amber/50 border-l-amber bg-amber/10 p-4 text-ink">
                      <p className="text-sm font-semibold text-amber">
                        {te('recepcion.semaforoAmbarTitulo', { dia: verificacionActiva.diaGracia })}
                      </p>
                      <p className="mt-1 text-xs text-muted">{te('recepcion.semaforoAmbarDetalle')}</p>
                      <div className="mt-3">
                        <Boton variante="secundario" tamano="sm" onClick={abrirPagoManual}>
                          {te('recepcion.registrarPagoManualBtn')}
                        </Boton>
                      </div>
                    </div>
                  ) : null}

                  {verificacionActiva.semaforo === 'terracota' ? (
                    <div className="rounded-xl border-l-[3.5px] border border-accent/50 border-l-accent bg-accent/10 p-4 text-accent">
                      <p className="text-sm font-semibold">{te('recepcion.semaforoTerracotaTitulo')}</p>
                      <p className="mt-1 text-xs">{te('recepcion.semaforoTerracotaDetalle')}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Boton variante="acento" tamano="sm" onClick={abrirPagoManual}>
                          {te('recepcion.registrarPagoManualBtn')}
                        </Boton>
                        <Boton variante="secundario" tamano="sm" onClick={autorizarPasePorHoy}>
                          {te('recepcion.autorizarPaseHoyBtn')}
                        </Boton>
                      </div>
                    </div>
                  ) : null}

                  <div className="pt-1">
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => {
                        setPausado((prev) => !prev);
                        setSegundosRestantes(4);
                      }}
                    >
                      {pausado ? te('recepcion.reanudarBtn') : te('recepcion.pausarBtn')}
                    </Boton>
                  </div>
                </div>
              </div>

              {mensajeAccion ? (
                <p
                  role="status"
                  className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-3 text-xs font-medium text-olive"
                >
                  {mensajeAccion}
                </p>
              ) : null}

              {mostrarPagoRapido ? (
                <form
                  onSubmit={confirmarPagoManualKiosco}
                  className="mt-4 space-y-3 rounded-2xl border border-line bg-paper p-4"
                >
                  <h3 className="sem-serif text-base text-ink">{te('pagos.modalTitulo')}</h3>
                  <p className="text-xs text-muted">{te('pagos.avisoSinIa')}</p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="kiosco-monto" className="block text-xs text-muted">
                        {te('pagos.campoMonto')}
                      </label>
                      <input
                        id="kiosco-monto"
                        type="number"
                        value={montoManual}
                        onChange={(e) => setMontoManual(e.target.value)}
                        required
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="kiosco-metodo" className="block text-xs text-muted">
                        {te('pagos.campoMetodo')}
                      </label>
                      <select
                        id="kiosco-metodo"
                        value={metodoManual}
                        onChange={(e) => setMetodoManual(e.target.value)}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
                      >
                        <option value="SINPE">{te('pagos.metodoSinpe')}</option>
                        <option value="Transferencia">{te('pagos.metodoTransferencia')}</option>
                        <option value="Efectivo">{te('pagos.metodoEfectivo')}</option>
                        <option value="Tarjeta">{te('pagos.metodoTarjeta')}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="kiosco-referencia" className="block text-xs text-muted">
                        {te('pagos.campoReferencia')}
                      </label>
                      <input
                        id="kiosco-referencia"
                        type="text"
                        value={referenciaManual}
                        onChange={(e) => setReferenciaManual(e.target.value)}
                        required
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => setMostrarPagoRapido(false)}
                    >
                      {te('comun.cancelar')}
                    </Boton>
                    <Boton type="submit" variante="acento" tamano="sm">
                      {te('pagos.guardarPago')}
                    </Boton>
                  </div>
                </form>
              ) : null}
            </TarjetaWashi>
          ) : (
            <TarjetaWashi className="py-10 text-center">
              <p className="sem-meta text-xs font-semibold text-accent">EN ESPERA</p>
              <p className="mt-2 text-sm text-muted">{te('recepcion.sinVerificacionActiva')}</p>
            </TarjetaWashi>
          )}

          <TarjetaWashi aria-labelledby="bitacora-kiosco-titulo">
            <p className="sem-meta text-[11px] font-semibold text-accent">REGISTRO EN VIVO</p>
            <h2 id="bitacora-kiosco-titulo" className="sem-serif mt-1 text-lg text-ink">
              {te('recepcion.bitacoraTitulo')}
            </h2>

            {estadoVista === 'empty' || bitacora.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{te('recepcion.bitacoraVacia')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {bitacora.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${
                          item.semaforo === 'verde'
                            ? 'bg-olive'
                            : item.semaforo === 'ambar'
                              ? 'bg-amber'
                              : 'bg-accent'
                        }`}
                      />
                      <span className="font-medium text-ink">{item.nombre}</span>
                      <span className="text-xs text-muted">· {item.nota}</span>
                    </div>
                    <span className="sem-tabular text-xs text-muted">{item.hora}</span>
                  </li>
                ))}
              </ul>
            )}
          </TarjetaWashi>
        </div>
      </main>

      {mostrarModalPin ? (
        <RecepcionPinPagina
          esModal
          alValidarPin={manejarValidacionPinSalida}
          alCancelar={() => setMostrarModalPin(false)}
        />
      ) : null}
    </div>
  );
}

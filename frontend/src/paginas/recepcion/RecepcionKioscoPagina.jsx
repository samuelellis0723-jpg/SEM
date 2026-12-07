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
import { RecepcionPinPagina } from './RecepcionPinPagina.jsx';

const FOTO_SVG_BASE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#EAE6DC"/><circle cx="60" cy="44" r="22" fill="#69685E"/><path d="M24 108c6-22 22-32 36-32s30 10 36 32" fill="#69685E"/></svg>',
  );

const CATALOGO_VERIFICACION = {
  'SEM-IN-VERDE-001': {
    id: 'm-1',
    cedula: '1-1452-0891',
    nombre: 'Camila Rojas Méndez',
    sede: 'Sede Central',
    entrenadorHoy: 'Mateo Solano',
    semaforo: 'verde',
    diaGracia: 0,
    fotoUrl: FOTO_SVG_BASE,
  },
  'SEM-IN-AMBAR-002': {
    id: 'm-2',
    cedula: '1-1620-0442',
    nombre: 'Diego Vargas Mora',
    sede: 'Sede Central',
    entrenadorHoy: 'Laura Jiménez',
    semaforo: 'ambar',
    diaGracia: 2,
    fotoUrl: FOTO_SVG_BASE,
  },
  'SEM-IN-TERRACOTA-003': {
    id: 'm-3',
    cedula: '2-0745-0118',
    nombre: 'Sofía Chacón Quesada',
    sede: 'Sede Central',
    entrenadorHoy: 'Mateo Solano',
    semaforo: 'terracota',
    diaGracia: 0,
    fotoUrl: FOTO_SVG_BASE,
  },
  'SEM-IN-ENTRENADOR-004': {
    id: 'e-1',
    cedula: '1-1098-0330',
    nombre: 'Mateo Solano (Entrenador)',
    sede: 'Sede Central',
    entrenadorHoy: 'Turno Mañana',
    semaforo: 'verde',
    diaGracia: 0,
    fotoUrl: FOTO_SVG_BASE,
  },
  'BIO-HUELLA-001': {
    id: 'm-1',
    cedula: '1-1452-0891',
    nombre: 'Camila Rojas Méndez',
    sede: 'Sede Central',
    entrenadorHoy: 'Mateo Solano',
    semaforo: 'verde',
    diaGracia: 0,
    fotoUrl: FOTO_SVG_BASE,
  },
};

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

  function procesarCodigo(codigo) {
    const encontrado =
      CATALOGO_VERIFICACION[codigo] ||
      Object.values(CATALOGO_VERIFICACION).find((item) => item.cedula === codigo) ||
      CATALOGO_VERIFICACION['SEM-IN-VERDE-001'];

    setVerificacionActiva(encontrado);
    setSegundosRestantes(4);
    setPausado(false);
    setMostrarPagoRapido(false);
    setMensajeAccion('');

    if (encontrado.semaforo !== 'terracota') {
      registrarEnBitacora(encontrado, encontrado.semaforo === 'verde' ? 'Al día' : 'Gracia');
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

  function confirmarPagoManualKiosco(evento) {
    evento.preventDefault();
    if (!verificacionActiva) return;

    const actualizado = {
      ...verificacionActiva,
      semaforo: 'verde',
      diaGracia: 0,
    };
    setVerificacionActiva(actualizado);
    setMostrarPagoRapido(false);
    setMensajeAccion(te('recepcion.pagoKioscoMsg'));
    registrarEnBitacora(actualizado, `Pago manual (${metodoManual})`);
    setReferenciaManual('');
  }

  function autorizarPasePorHoy() {
    if (!verificacionActiva) return;
    setPausado(true);
    setMensajeAccion(te('recepcion.paseAutorizadoMsg'));
    registrarEnBitacora(verificacionActiva, 'Pase autorizado por hoy');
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
            <SelectorIdioma />
            <Boton
              variante="secundario"
              tamano="sm"
              onClick={() => setMostrarModalPin(true)}
            >
              {te('recepcion.salirGerenciaBtn')}
            </Boton>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <EscanerQrCamara alEscanearCodigo={procesarCodigo} />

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

          <SlotBiometricoAdaptador alSimularLectura={procesarCodigo} />
        </div>

        <div className="space-y-6 lg:col-span-7">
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

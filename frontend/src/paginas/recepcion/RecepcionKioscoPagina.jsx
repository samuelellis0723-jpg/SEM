import { useEffect, useId, useState } from 'react';
import { EscanerQrCamara } from '../../componentes/qr/EscanerQrCamara.jsx';
import { SlotBiometricoAdaptador } from '../../componentes/qr/SlotBiometricoAdaptador.jsx';
import { SelectorIdioma } from '../../componentes/ui/SelectorIdioma.jsx';
import { useEmpresaI18n } from '../../i18n/empresaTextos.js';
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
  pinSalida = '1234',
  validarPinSalida,
  alSalirAGerencia,
  alReintentar,
}) {
  const { te } = useEmpresaI18n();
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
    const valido =
      typeof validarPinSalida === 'function'
        ? await validarPinSalida(pinIngresado)
        : pinIngresado === pinSalida;

    if (valido) {
      setMostrarModalPin(false);
      alSalirAGerencia?.();
    }
    return Boolean(valido);
  }

  if (estadoVista === 'loading') {
    return (
      <main className="min-h-dvh bg-paper p-6">
        <div role="status" className="mx-auto max-w-4xl rounded-lg border border-line bg-surface p-8 text-center">
          <p className="text-sm text-muted">{te('comun.cargando')}</p>
        </div>
      </main>
    );
  }

  if (estadoVista === 'error') {
    return (
      <main className="min-h-dvh bg-paper p-6">
        <div role="alert" className="mx-auto max-w-4xl rounded-lg border border-clinical-red/40 bg-surface p-8 text-center">
          <h1 className="text-2xl text-ink">{te('comun.errorTitulo')}</h1>
          <p className="mt-2 text-sm text-muted">{te('comun.errorDescripcion')}</p>
          <button
            type="button"
            onClick={() => alReintentar?.()}
            className="mt-4 min-h-[44px] cursor-pointer rounded-md bg-accent px-5 py-2 text-sm font-medium text-surface"
          >
            {te('comun.reintentar')}
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="border-b border-line bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="sem-serif text-lg text-ink">SEM</span>
            <h1 className="text-xl text-ink">{te('recepcion.kioscoTitulo')}</h1>
            <span className="sem-meta rounded-full border border-olive/40 bg-olive/10 px-3 py-1 text-[11px] font-semibold text-olive">
              {te('recepcion.kioscoBadgeAislado')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SelectorIdioma />
            <button
              type="button"
              onClick={() => setMostrarModalPin(true)}
              className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
            >
              {te('recepcion.salirGerenciaBtn')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <EscanerQrCamara alEscanearCodigo={procesarCodigo} />

          <section
            aria-labelledby="busqueda-cedula-titulo"
            className="rounded-lg border border-line bg-surface p-5"
          >
            <h2 id="busqueda-cedula-titulo" className="text-base text-ink">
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
                className="min-h-[44px] flex-1 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink"
              />
              <button
                type="submit"
                className="min-h-[44px] cursor-pointer rounded-md bg-ink px-4 py-2 text-sm font-medium text-surface"
              >
                {te('recepcion.buscarCedulaBtn')}
              </button>
            </form>
          </section>

          <SlotBiometricoAdaptador alSimularLectura={procesarCodigo} />
        </div>

        <div className="space-y-6 lg:col-span-7">
          {verificacionActiva ? (
            <section
              aria-live="polite"
              className="rounded-lg border border-line bg-surface p-6"
            >
              <div className="flex flex-wrap items-start gap-5">
                <img
                  src={verificacionActiva.fotoUrl}
                  alt={te('recepcion.fotoOficialAlt', { nombre: verificacionActiva.nombre })}
                  className="h-28 w-28 rounded-lg border border-line object-cover"
                />

                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl text-ink">{verificacionActiva.nombre}</h2>
                    <span className="sem-tabular text-xs font-medium text-muted">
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
                    <div className="rounded-md border border-olive/40 bg-olive/10 p-4 text-olive">
                      <p className="text-sm font-semibold">{te('recepcion.semaforoVerdeTitulo')}</p>
                      <p className="mt-1 text-xs">{te('recepcion.semaforoVerdeDetalle')}</p>
                    </div>
                  ) : null}

                  {verificacionActiva.semaforo === 'ambar' ? (
                    <div className="rounded-md border border-amber/50 bg-amber/10 p-4 text-amber">
                      <p className="text-sm font-semibold">
                        {te('recepcion.semaforoAmbarTitulo', { dia: verificacionActiva.diaGracia })}
                      </p>
                      <p className="mt-1 text-xs">{te('recepcion.semaforoAmbarDetalle')}</p>
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={abrirPagoManual}
                          className="min-h-[44px] cursor-pointer rounded-md border border-amber bg-surface px-4 py-2 text-xs font-semibold text-ink"
                        >
                          {te('recepcion.registrarPagoManualBtn')}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {verificacionActiva.semaforo === 'terracota' ? (
                    <div className="rounded-md border border-accent/50 bg-accent/10 p-4 text-accent">
                      <p className="text-sm font-semibold">{te('recepcion.semaforoTerracotaTitulo')}</p>
                      <p className="mt-1 text-xs">{te('recepcion.semaforoTerracotaDetalle')}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={abrirPagoManual}
                          className="min-h-[44px] cursor-pointer rounded-md bg-accent px-4 py-2 text-xs font-semibold text-surface"
                        >
                          {te('recepcion.registrarPagoManualBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={autorizarPasePorHoy}
                          className="min-h-[44px] cursor-pointer rounded-md border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink"
                        >
                          {te('recepcion.autorizarPaseHoyBtn')}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPausado((prev) => !prev);
                        setSegundosRestantes(4);
                      }}
                      className="min-h-[44px] cursor-pointer rounded-md border border-line bg-paper px-3 py-2 text-xs font-medium text-ink"
                    >
                      {pausado ? te('recepcion.reanudarBtn') : te('recepcion.pausarBtn')}
                    </button>
                  </div>
                </div>
              </div>

              {mensajeAccion ? (
                <p
                  role="status"
                  className="mt-4 rounded-md border border-olive/40 bg-olive/10 px-4 py-3 text-xs font-medium text-olive"
                >
                  {mensajeAccion}
                </p>
              ) : null}

              {mostrarPagoRapido ? (
                <form
                  onSubmit={confirmarPagoManualKiosco}
                  className="mt-5 space-y-3 rounded-md border border-line bg-paper p-4"
                >
                  <h3 className="text-base text-ink">{te('pagos.modalTitulo')}</h3>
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
                        className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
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
                        className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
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
                        className="mt-1 min-h-[44px] w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setMostrarPagoRapido(false)}
                      className="min-h-[44px] cursor-pointer rounded-md border border-line bg-surface px-4 py-2 text-xs text-ink"
                    >
                      {te('comun.cancelar')}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[44px] cursor-pointer rounded-md bg-accent px-4 py-2 text-xs font-semibold text-surface"
                    >
                      {te('pagos.guardarPago')}
                    </button>
                  </div>
                </form>
              ) : null}
            </section>
          ) : (
            <section className="rounded-lg border border-line bg-surface p-8 text-center">
              <p className="text-sm text-muted">{te('recepcion.sinVerificacionActiva')}</p>
            </section>
          )}

          <section
            aria-labelledby="bitacora-kiosco-titulo"
            className="rounded-lg border border-line bg-surface p-6"
          >
            <h2 id="bitacora-kiosco-titulo" className="text-lg text-ink">
              {te('recepcion.bitacoraTitulo')}
            </h2>

            {estadoVista === 'empty' || bitacora.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{te('recepcion.bitacoraVacia')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {bitacora.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium text-ink">{item.nombre}</span>
                      <span className="ml-2 text-xs text-muted">· {item.nota}</span>
                    </div>
                    <span className="sem-tabular text-xs text-muted">{item.hora}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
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

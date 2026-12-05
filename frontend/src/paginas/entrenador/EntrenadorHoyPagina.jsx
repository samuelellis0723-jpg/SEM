import { useEffect, useState } from 'react';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import {
  completarLlamadoFifo,
  liberarLlamadoFifo,
  listarColaFifoEntrenador,
  obtenerPisoEnVivoEntrenador,
  registrarSelloLlamadoFifo,
  tomarLlamadoFifo,
} from '../../servicios/rutinasServicio.js';

export function EntrenadorHoyPagina() {
  const { tf } = useEntrenamientoI18n();
  const [selloPendienteCallId, setSelloPendienteCallId] = useState(null);
  const [aviso, setAviso] = useState(null);

  const { estado, datos, error, recargar, setDatos } = useConsultaApi(async (signal) => {
    const [colaResp, pisoResp] = await Promise.all([
      listarColaFifoEntrenador({}, { signal }),
      obtenerPisoEnVivoEntrenador({}, { signal }).catch(() => ({ dato: { activeInFloor: [] } })),
    ]);
    return {
      cola: Array.isArray(colaResp?.datos) ? colaResp.datos : [],
      presentes: Array.isArray(pisoResp?.dato?.activeInFloor) ? pisoResp.dato.activeInFloor : [],
    };
  });

  useEffect(() => {
    if (!selloPendienteCallId) return undefined;
    const tId = window.setTimeout(() => setSelloPendienteCallId(null), 2500);
    return () => window.clearTimeout(tId);
  }, [selloPendienteCallId]);

  const cola = datos?.cola || [];
  const presentes = datos?.presentes || [];

  async function manejarVoyYo(callId) {
    await tomarLlamadoFifo(callId).catch(() => {});
    setDatos((prev) => ({
      ...prev,
      cola: (prev?.cola || []).map((c) => (c.callId === callId ? { ...c, status: 'claimed' } : c)),
    }));
  }

  async function manejarLiberar(callId) {
    await liberarLlamadoFifo(callId).catch(() => {});
    setDatos((prev) => ({
      ...prev,
      cola: (prev?.cola || []).map((c) => (c.callId === callId ? { ...c, status: 'queued' } : c)),
    }));
  }

  async function manejarHecho(callId) {
    await completarLlamadoFifo(callId).catch(() => {});
    setDatos((prev) => ({
      ...prev,
      cola: (prev?.cola || []).filter((c) => c.callId !== callId),
    }));
    setSelloPendienteCallId(callId);
  }

  async function enviarMicroSello(stamp) {
    if (!selloPendienteCallId) return;
    await registrarSelloLlamadoFifo(selloPendienteCallId, stamp).catch(() => {});
    setAviso(`Sello registrado: ${stamp}`);
    setSelloPendienteCallId(null);
  }

  return (
    <div className="space-y-6">
      <h1 className="sem-serif text-3xl text-ink">{tf('entrenador.hoy.titulo')}</h1>

      {selloPendienteCallId ? (
        <TarjetaWashi role="status" aria-live="polite" className="space-y-3 border-olive/50">
          <p className="text-xs font-semibold text-ink">{tf('entrenador.hoy.microSelloTitulo')}</p>
          <div className="flex flex-wrap gap-2">
            <Boton variante="oliva" tamano="sm" onClick={() => enviarMicroSello('mastered')}>
              {tf('entrenador.hoy.selloDominado')}
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => enviarMicroSello('posture_corrected')}>
              {tf('entrenador.hoy.selloCorregido')}
            </Boton>
            <Boton variante="peligro" tamano="sm" onClick={() => enviarMicroSello('pain_persists')}>
              {tf('entrenador.hoy.selloDolor')}
            </Boton>
          </div>
        </TarjetaWashi>
      ) : null}

      {aviso ? (
        <p role="status" className="text-xs text-olive">
          {aviso}
        </p>
      ) : null}

      <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
        <section className="space-y-3">
          <h2 className="sem-serif text-2xl text-ink">{tf('entrenador.hoy.colaTitulo')}</h2>
          {cola.length === 0 ? (
            <TarjetaWashi>
              <p className="text-sm text-muted">{tf('entrenador.hoy.colaVacia')}</p>
            </TarjetaWashi>
          ) : (
            <div className="grid gap-3">
              {cola.map((llamado) => (
                <TarjetaWashi key={llamado.callId} as="article" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="sem-serif text-xl text-ink">
                        #{llamado.position} · {llamado.clientName}
                      </p>
                      <p className="text-xs text-muted">
                        {llamado.activeExerciseName} · {llamado.machineZone || 'Sala principal'}
                      </p>
                    </div>
                    <SelloHanko tono={llamado.status === 'claimed' ? 'oliva' : 'ambar'}>
                      {llamado.status}
                    </SelloHanko>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Boton
                      variante="primario"
                      tamano="sm"
                      onClick={() => manejarVoyYo(llamado.callId)}
                    >
                      {tf('entrenador.hoy.voyYo')}
                    </Boton>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => manejarLiberar(llamado.callId)}
                    >
                      {tf('entrenador.hoy.liberar')}
                    </Boton>
                    <Boton
                      variante="oliva"
                      tamano="sm"
                      onClick={() => manejarHecho(llamado.callId)}
                    >
                      {tf('entrenador.hoy.hecho')}
                    </Boton>
                  </div>
                </TarjetaWashi>
              ))}
            </div>
          )}
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="sem-serif text-2xl text-ink">{tf('entrenador.hoy.presentesTitulo')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {presentes.map((cli) => (
              <TarjetaWashi key={cli.id} as="article">
                <p className="sem-serif text-lg text-ink">{cli.name}</p>
                <p className="text-xs text-muted">{cli.activeExercise || 'En calentamiento'}</p>
              </TarjetaWashi>
            ))}
          </div>
        </section>
      </EstadoVista>
    </div>
  );
}

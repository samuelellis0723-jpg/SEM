import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { VisorAnatomico } from '../../componentes/anatomia/VisorAnatomico.jsx';
import { BotonLlamarEntrenador } from '../../componentes/cliente/BotonLlamarEntrenador.jsx';
import { TimerDescanso } from '../../componentes/cliente/TimerDescanso.jsx';
import { Boton } from '../../componentes/ui/Boton.jsx';
import { EstadoVista } from '../../componentes/ui/EstadoVista.jsx';
import { SelloHanko } from '../../componentes/ui/SelloHanko.jsx';
import { TarjetaWashi } from '../../componentes/ui/TarjetaWashi.jsx';
import { useOffline } from '../../contextos/OfflineContexto.jsx';
import { useConsultaApi } from '../../hooks/useConsultaApi.js';
import { useWakeLock } from '../../hooks/useWakeLock.js';
import { useEntrenamientoI18n } from '../../i18n/entrenamientoTextos.js';
import { guardarSesionActivaOffline } from '../../servicios/offlineDb.js';
import {
  obtenerEntrenoHoyCliente,
  registrarSeriesCliente,
  reordenarEjerciciosSesionCliente,
} from '../../servicios/rutinasServicio.js';

export function ClienteEntrenoPagina() {
  const { slug } = useParams();
  const { tf } = useEntrenamientoI18n();
  const { enLinea, encolarAccionOffline } = useOffline();
  useWakeLock(true);

  const { estado, datos, error, recargar } = useConsultaApi(async (signal) => {
    const resp = await obtenerEntrenoHoyCliente({}, { signal });
    return resp?.dato || null;
  });

  const [itemsOrdenados, setItemsOrdenados] = useState(null);
  const [activoId, setActivoId] = useState(null);
  const [usandoAlternativa, setUsandoAlternativa] = useState({});
  const [seriesRegistradas, setSeriesRegistradas] = useState({});
  const [pesosConfirmados, setPesosConfirmados] = useState({});
  const [mensajeGuardado, setMensajeGuardado] = useState(null);

  const items = itemsOrdenados ?? (Array.isArray(datos?.items) ? datos.items : []);
  const idActivoEfectivo = activoId ?? items[0]?.id ?? null;

  useEffect(() => {
    setItemsOrdenados(null);
  }, [datos]);

  const rutaInicio = slug ? `/g/${slug}/cliente/inicio` : '/cliente/inicio';

  const bloqueadoDiaCero =
    error?.codigo === 'MODO_DIA_CERO_BLOQUEADO' ||
    error?.status === 403 ||
    datos?.appState === 'day_zero' ||
    datos?.status === 'ai_proposal';

  if (bloqueadoDiaCero) {
    return (
      <TarjetaWashi data-testid="entreno-bloqueado-dia-cero" role="alert" className="space-y-4 text-center">
        <SelloHanko tono="ambar">{tf('cliente.diaCero.sello')}</SelloHanko>
        <h1 className="sem-serif text-3xl text-ink">
          {tf('cliente.diaCero.entrenoBloqueadoTitulo')}
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted">
          {tf('cliente.diaCero.entrenoBloqueadoDesc')}
        </p>
        <div className="pt-2">
          <Link
            to={rutaInicio}
            className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-paper px-5 text-sm font-medium text-ink"
          >
            {tf('cliente.diaCero.volverInicio')}
          </Link>
        </div>
      </TarjetaWashi>
    );
  }

  async function moverOrden(indice, direccion) {
    const destino = indice + direccion;
    if (destino < 0 || destino >= items.length) return;
    const copia = [...items];
    const [movido] = copia.splice(indice, 1);
    copia.splice(destino, 0, movido);
    setItemsOrdenados(copia);

    const sessionId = datos?.activeSession?.id || 'ses-local';
    const orderedItemIds = copia.map((it) => it.id);
    if (enLinea) {
      await reordenarEjerciciosSesionCliente(sessionId, orderedItemIds).catch(() => {});
    }
  }

  function alternarVariante(itemId) {
    setUsandoAlternativa((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }

  async function registrarSerie(item) {
    const actuales = seriesRegistradas[item.id] || 0;
    const numeroSerie = actuales + 1;
    const peso = Number(pesosConfirmados[item.id] ?? item.targetWeightKg ?? 0);
    const sessionId = datos?.activeSession?.id || 'ses-local';

    const log = {
      dayItemId: item.id,
      setNumber: numeroSerie,
      completedReps: Number(item.targetReps) || 10,
      confirmedWeightKg: peso,
      usedAlternative: Boolean(usandoAlternativa[item.id]),
      loggedAt: new Date().toISOString(),
    };

    const nuevoMapa = { ...seriesRegistradas, [item.id]: numeroSerie };
    setSeriesRegistradas(nuevoMapa);

    // Persistencia offline-first en IndexedDB siempre antes de red.
    await guardarSesionActivaOffline({
      id: sessionId,
      dayId: datos?.day?.id || 'dia-hoy',
      seriesRegistradas: nuevoMapa,
      ultimoLog: log,
    });

    if (!enLinea) {
      await encolarAccionOffline({
        endpoint: `/api/v1/client/workouts/sessions/${sessionId}/sets`,
        method: 'POST',
        payload: { logs: [log] },
      });
      setMensajeGuardado(tf('cliente.entreno.guardadoOffline'));
      return;
    }

    try {
      await registrarSeriesCliente(sessionId, [log]);
      setMensajeGuardado(tf('cliente.entreno.serieCompletada'));
    } catch {
      await encolarAccionOffline({
        endpoint: `/api/v1/client/workouts/sessions/${sessionId}/sets`,
        method: 'POST',
        payload: { logs: [log] },
      });
      setMensajeGuardado(tf('cliente.entreno.guardadoOffline'));
    }
  }

  return (
    <EstadoVista estado={estado} mensajeError={error?.mensaje} onReintentar={recargar}>
      <div className="space-y-5">
        <div className="space-y-2">
          <h1 className="sem-serif text-3xl text-ink">
            {datos?.day?.label || tf('cliente.entreno.titulo')}
          </h1>
          <p className="text-xs text-muted">{tf('cliente.entreno.soloLecturaNota')}</p>
        </div>

        {Array.isArray(datos?.warmup) && datos.warmup.length > 0 ? (
          <TarjetaWashi className="space-y-2">
            <h2 className="sem-serif text-xl text-ink">{tf('cliente.entreno.calentamiento')}</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {datos.warmup.map((paso, idx) => (
                <li key={`warmup-${idx}`}>{typeof paso === 'string' ? paso : paso.name}</li>
              ))}
            </ul>
          </TarjetaWashi>
        ) : null}

        {mensajeGuardado ? (
          <p
            role="status"
            aria-live="polite"
            className="rounded-xl border border-olive/40 bg-olive/10 px-4 py-2 text-xs text-ink"
          >
            {mensajeGuardado}
          </p>
        ) : null}

        <div className="space-y-4">
          {items.map((item, indice) => {
            const esActivo = idActivoEfectivo === item.id;
            const enAlternativa = Boolean(usandoAlternativa[item.id] && item.alternativeExercise);
            const ejercicioMostrado = enAlternativa ? item.alternativeExercise : item.exercise;
            const seriesHechas = seriesRegistradas[item.id] || 0;

            return (
              <TarjetaWashi key={item.id} as="article" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => setActivoId(item.id)}
                      className="sem-serif cursor-pointer text-left text-2xl text-ink underline-offset-4 hover:underline"
                    >
                      {ejercicioMostrado?.nameEs || item.nameEs}
                    </button>
                    <p className="sem-tabular mt-1 text-xs text-muted">
                      {item.sets} × {item.targetReps} · {item.targetWeightKg ?? 0} kg ·{' '}
                      {seriesHechas}/{item.sets}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      disabled={indice === 0}
                      onClick={() => moverOrden(indice, -1)}
                    >
                      ↑ {tf('cliente.entreno.subirOrden')}
                    </Boton>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      disabled={indice === items.length - 1}
                      onClick={() => moverOrden(indice, 1)}
                    >
                      ↓ {tf('cliente.entreno.bajarOrden')}
                    </Boton>
                  </div>
                </div>

                <VisorAnatomico ejercicio={ejercicioMostrado} isActive={esActivo} />

                <div className="flex flex-wrap items-end gap-3">
                  {item.alternativeExercise ? (
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => alternarVariante(item.id)}
                    >
                      {enAlternativa
                        ? tf('cliente.entreno.volverPrincipal')
                        : tf('cliente.entreno.usarAlternativa')}
                    </Boton>
                  ) : null}

                  <div className="w-32">
                    <label
                      htmlFor={`peso-${item.id}`}
                      className="block text-[11px] font-semibold text-muted"
                    >
                      {tf('cliente.entreno.pesoConfirmado')}
                    </label>
                    <input
                      id={`peso-${item.id}`}
                      type="number"
                      min="0"
                      step="0.5"
                      value={pesosConfirmados[item.id] ?? item.targetWeightKg ?? ''}
                      onChange={(e) =>
                        setPesosConfirmados((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="sem-tabular mt-1 min-h-[44px] w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink"
                    />
                  </div>

                  <Boton variante="oliva" tamano="sm" onClick={() => registrarSerie(item)}>
                    {tf('cliente.entreno.marcarSerie')}
                  </Boton>
                </div>
              </TarjetaWashi>
            );
          })}
        </div>

        <TimerDescanso segundosIniciales={90} />

        <BotonLlamarEntrenador sessionId={datos?.activeSession?.id || 'ses-local'} />
      </div>
    </EstadoVista>
  );
}

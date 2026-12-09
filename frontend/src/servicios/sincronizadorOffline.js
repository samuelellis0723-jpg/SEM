import { solicitarApi } from './apiCliente.js';
import {
  NOMBRE_BD_OFFLINE,
  eliminarMutacionOffline,
  listarMutacionesPendientes,
  registrarReintentoMutacion,
} from './offlineDb.js';

/**
 * Drena en orden FIFO la cola de mutaciones offline en IndexedDB,
 * enviando `client_sync_id` e `Idempotency-Key` para garantizar idempotencia.
 * Compatible con iOS Safari (no depende de Background Sync).
 */
export async function sincronizarColaOffline({
  nombreBd = NOMBRE_BD_OFFLINE,
  ejecutor = solicitarApi,
  signal,
} = {}) {
  const pendientes = await listarMutacionesPendientes(nombreBd);
  const resultados = {
    procesadas: 0,
    fallidas: 0,
    restantes: pendientes.length,
    sincronizadasIds: [],
  };

  for (const mutacion of pendientes) {
    if (signal?.aborted) {
      break;
    }

    try {
      const cuerpoIdempotente =
        mutacion.payload && typeof mutacion.payload === 'object'
          ? { ...mutacion.payload, client_sync_id: mutacion.client_sync_id }
          : { value: mutacion.payload, client_sync_id: mutacion.client_sync_id };

      await ejecutor(mutacion.endpoint, {
        method: mutacion.method || 'POST',
        body: cuerpoIdempotente,
        idempotencyKey: mutacion.client_sync_id,
        signal,
      });

      await eliminarMutacionOffline(mutacion.client_sync_id, nombreBd);
      resultados.procesadas += 1;
      resultados.sincronizadasIds.push(mutacion.client_sync_id);
    } catch (err) {
      if (err?.name === 'AbortError') {
        break;
      }
      await registrarReintentoMutacion(mutacion.client_sync_id, err?.mensaje || err?.message, nombreBd);
      resultados.fallidas += 1;
      // Si no hay conexión, detener el drenado para reintentar al volver online.
      if (err?.status === 0 || err?.codigo === 'ERROR_RED') {
        break;
      }
    }
  }

  const restantesActuales = await listarMutacionesPendientes(nombreBd);
  resultados.restantes = restantesActuales.length;
  return resultados;
}

/**
 * Registra listeners `online` y `visibilitychange` (compatible con iOS Safari)
 * para drenar la cola offline automáticamente.
 */
export function registrarListenersSincronizacion(onSincronizar) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  function manejarOnline() {
    onSincronizar?.();
  }

  function manejarVisibilidad() {
    if (document.visibilityState === 'visible' && navigator.onLine !== false) {
      onSincronizar?.();
    }
  }

  window.addEventListener('online', manejarOnline);
  document.addEventListener('visibilitychange', manejarVisibilidad);

  return () => {
    window.removeEventListener('online', manejarOnline);
    document.removeEventListener('visibilitychange', manejarVisibilidad);
  };
}

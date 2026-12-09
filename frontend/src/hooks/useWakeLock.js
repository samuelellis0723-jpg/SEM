import { useEffect, useRef, useState } from 'react';
import { adquirirWakeLockPantalla } from '../servicios/plataforma.js';

/**
 * Mantiene la pantalla activa durante sesiones de entrenamiento o kiosco,
 * re-solicitando el candado en `visibilitychange` con manejo seguro.
 */
export function useWakeLock(activo = false) {
  const sentinelRef = useRef(null);
  const [bloqueoActivo, setBloqueoActivo] = useState(false);

  useEffect(() => {
    if (!activo || typeof document === 'undefined') {
      return undefined;
    }

    let montado = true;

    async function solicitar() {
      const sentinel = await adquirirWakeLockPantalla();
      if (!montado) {
        await sentinel?.release?.().catch(() => {});
        return;
      }
      sentinelRef.current = sentinel;
      setBloqueoActivo(Boolean(sentinel));
    }

    function alCambiarVisibilidad() {
      if (document.visibilityState === 'visible') {
        solicitar();
      }
    }

    solicitar();
    document.addEventListener('visibilitychange', alCambiarVisibilidad);

    return () => {
      montado = false;
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      sentinelRef.current?.release?.().catch(() => {});
      sentinelRef.current = null;
      setBloqueoActivo(false);
    };
  }, [activo]);

  return { bloqueoActivo };
}

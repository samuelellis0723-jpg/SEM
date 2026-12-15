import { useEffect, useRef, useState } from 'react';

const INTERVALO_VERIFICACION_MS = 5 * 60 * 1000;

/**
 * Detecta nuevas versiones del Service Worker de la PWA al abrir o volver a la app
 * y ofrece al usuario actualizar con un clic sin perder su sesión.
 */
export function ActualizacionPwaBanner() {
  const [hayActualizacion, setHayActualizacion] = useState(false);
  const [actualizando, setActualizando] = useState(false);
  const [descartado, setDescartado] = useState(false);
  const workerEnEsperaRef = useRef(null);
  const recargandoRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return undefined;
    if (!('serviceWorker' in navigator)) return undefined;

    let activo = true;
    let registroActual = null;
    let manejadorUpdateFound = null;

    function marcarWorkerEnEspera(worker) {
      if (!activo || !worker) return;
      workerEnEsperaRef.current = worker;
      setHayActualizacion(true);
      setDescartado(false);
    }

    function escucharInstalacion(reg) {
      if (!reg) return;
      if (reg.waiting) {
        marcarWorkerEnEspera(reg.waiting);
      }

      manejadorUpdateFound = () => {
        const instalando = reg.installing;
        if (!instalando) return;
        instalando.addEventListener('statechange', () => {
          if (instalando.state === 'installed' && navigator.serviceWorker.controller) {
            marcarWorkerEnEspera(reg.waiting || instalando);
          }
        });
      };
      reg.addEventListener('updatefound', manejadorUpdateFound);
    }

    async function verificarActualizacion() {
      if (navigator.onLine === false) return;
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg || !activo) return;
        if (!registroActual) {
          registroActual = reg;
          escucharInstalacion(reg);
        } else if (reg.waiting) {
          marcarWorkerEnEspera(reg.waiting);
        }
        await reg.update();
      } catch {
        // Silencioso si el navegador aún no registra el SW o no hay red
      }
    }

    function manejarControllerChange() {
      if (recargandoRef.current) return;
      recargandoRef.current = true;
      window.location.reload();
    }

    function manejarVisibilidad() {
      if (document.visibilityState === 'visible') {
        verificarActualizacion();
      }
    }

    navigator.serviceWorker.addEventListener('controllerchange', manejarControllerChange);
    document.addEventListener('visibilitychange', manejarVisibilidad);
    window.addEventListener('online', verificarActualizacion);

    verificarActualizacion();
    const temporizador = window.setInterval(verificarActualizacion, INTERVALO_VERIFICACION_MS);

    return () => {
      activo = false;
      window.clearInterval(temporizador);
      navigator.serviceWorker.removeEventListener('controllerchange', manejarControllerChange);
      document.removeEventListener('visibilitychange', manejarVisibilidad);
      window.removeEventListener('online', verificarActualizacion);
      if (registroActual && manejadorUpdateFound) {
        registroActual.removeEventListener('updatefound', manejadorUpdateFound);
      }
    };
  }, []);

  async function manejarActualizarAhora() {
    if (actualizando) return;
    setActualizando(true);

    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      const worker = workerEnEsperaRef.current || reg?.waiting;
      if (worker) {
        worker.postMessage({ type: 'SKIP_WAITING' });
        window.setTimeout(() => {
          if (!recargandoRef.current) {
            recargandoRef.current = true;
            window.location.reload();
          }
        }, 1200);
        return;
      }
    } catch {
      // Fallback directo a recarga
    }

    window.location.reload();
  }

  if (!hayActualizacion || descartado) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      data-testid="banner-actualizacion-pwa"
      className="fixed right-4 bottom-4 left-4 z-50 mx-auto max-w-md rounded-2xl border border-ink/20 bg-surface p-4 shadow-xl sm:left-auto sm:w-96"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-olive">
            Actualización disponible
          </p>
          <h2 className="sem-serif mt-0.5 text-lg text-ink">
            Nueva versión de SEM lista
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Hay mejoras y correcciones nuevas en la aplicación. Actualiza ahora para usar la última versión.
          </p>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setDescartado(true)}
          disabled={actualizando}
          className="min-h-[38px] cursor-pointer rounded-xl border border-line bg-paper px-3.5 text-xs font-semibold text-muted transition hover:border-ink/40 hover:text-ink"
        >
          Más tarde
        </button>
        <button
          type="button"
          onClick={manejarActualizarAhora}
          disabled={actualizando}
          className="min-h-[38px] cursor-pointer rounded-xl bg-olive px-4 text-xs font-semibold text-surface transition hover:bg-ink disabled:opacity-60"
        >
          {actualizando ? 'Actualizando...' : 'Actualizar ahora'}
        </button>
      </div>
    </aside>
  );
}

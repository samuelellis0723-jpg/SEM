import { useCallback, useEffect, useState } from 'react';

let eventoInstalacionGlobal = null;
const suscriptores = new Set();

function notificarSuscriptores() {
  suscriptores.forEach((fn) => fn(eventoInstalacionGlobal));
}

if (typeof window !== 'undefined' && !window.__semPwaListenerRegistrado) {
  window.__semPwaListenerRegistrado = true;

  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    eventoInstalacionGlobal = evento;
    notificarSuscriptores();
  });

  window.addEventListener('appinstalled', () => {
    eventoInstalacionGlobal = null;
    notificarSuscriptores();
  });
}

function detectarModoStandalone() {
  if (typeof window === 'undefined') return false;
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(window.navigator?.standalone);
  return Boolean(matchStandalone || iosStandalone);
}

function detectarDispositivo() {
  if (typeof navigator === 'undefined') {
    return { esIos: false, esAndroid: false, esMovil: false };
  }
  const ua = navigator.userAgent || '';
  const esIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1);
  const esAndroid = /Android/i.test(ua);
  const esMovil = esIos || esAndroid || /Mobile/i.test(ua);
  return { esIos, esAndroid, esMovil };
}

/**
 * Hook centralizado para instalación nativa de la PWA (Android/Chrome/Edge)
 * y guía asistida para iOS Safari / navegadores sin beforeinstallprompt.
 */
export function useInstalacionPwa() {
  const [eventoDiferido, setEventoDiferido] = useState(eventoInstalacionGlobal);
  const [estaInstalada, setEstaInstalada] = useState(detectarModoStandalone);
  const [instalando, setInstalando] = useState(false);
  const [resultadoInstalacion, setResultadoInstalacion] = useState(null);

  const { esIos, esAndroid, esMovil } = detectarDispositivo();

  useEffect(() => {
    const actualizar = (ev) => setEventoDiferido(ev);
    suscriptores.add(actualizar);
    setEventoDiferido(eventoInstalacionGlobal);

    const manejarInstalada = () => {
      setEstaInstalada(true);
      setResultadoInstalacion('accepted');
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('appinstalled', manejarInstalada);
    }

    return () => {
      suscriptores.delete(actualizar);
      if (typeof window !== 'undefined') {
        window.removeEventListener('appinstalled', manejarInstalada);
      }
    };
  }, []);

  const instalar = useCallback(async () => {
    if (!eventoDiferido || typeof eventoDiferido.prompt !== 'function') {
      return { outcome: 'unavailable' };
    }
    setInstalando(true);
    try {
      await eventoDiferido.prompt();
      const eleccion = await eventoDiferido.userChoice;
      const outcome = eleccion?.outcome || 'dismissed';
      setResultadoInstalacion(outcome);
      if (outcome === 'accepted') {
        eventoInstalacionGlobal = null;
        notificarSuscriptores();
        setEstaInstalada(true);
      }
      return { outcome };
    } catch {
      return { outcome: 'error' };
    } finally {
      setInstalando(false);
    }
  }, [eventoDiferido]);

  return {
    puedeInstalarNativo: Boolean(eventoDiferido) && !estaInstalada,
    estaInstalada,
    instalando,
    resultadoInstalacion,
    esIos,
    esAndroid,
    esMovil,
    instalar,
  };
}

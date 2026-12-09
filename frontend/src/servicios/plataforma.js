/**
 * Costura Capacitor-ready de SEM:
 * abstrae detección standalone, iOS, Wake Lock y cámara para envolver en app nativa
 * en fases futuras sin modificar páginas ni componentes.
 */

export function esCapacitorNativo() {
  return Boolean(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());
}

export function esStandalonePwa() {
  if (typeof window === 'undefined') {
    return false;
  }
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return Boolean(mediaStandalone || window.navigator?.standalone === true || esCapacitorNativo());
}

export function esDispositivoIos() {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /iPad|iPhone|iPod/i.test(navigator.userAgent || '');
}

export function soportaWakeLock() {
  return Boolean(typeof navigator !== 'undefined' && navigator.wakeLock?.request);
}

export async function adquirirWakeLockPantalla() {
  if (!soportaWakeLock()) {
    return null;
  }
  try {
    return await navigator.wakeLock.request('screen');
  } catch {
    return null;
  }
}

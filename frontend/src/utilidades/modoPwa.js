/**
 * Detecta si la aplicación se está ejecutando como PWA instalada
 * (Android WebAPK/Chrome/Edge, iOS Safari Home Screen, Desktop PWA o TWA).
 */
export function esEjecucionPwa() {
  if (typeof window === 'undefined') {
    return false;
  }

  const porMediaQuery =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches);

  const porIosStandalone = window.navigator?.standalone === true;
  const porAndroidTwa =
    typeof document !== 'undefined' &&
    typeof document.referrer === 'string' &&
    document.referrer.startsWith('android-app://');

  return Boolean(porMediaQuery || porIosStandalone || porAndroidTwa);
}

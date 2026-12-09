import { solicitarApi } from './apiCliente.js';
import { esDispositivoIos, esStandalonePwa } from './plataforma.js';

export function urlBase64AUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = typeof atob === 'function' ? atob(base64) : '';
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function requiereInstalacionIosParaPush() {
  return esDispositivoIos() && !esStandalonePwa();
}

export function soportaWebPush() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Debe invocarse exclusivamente tras clic explícito del usuario.
 */
export async function suscribirWebPush({ vapidPublicKey, deviceLabel = 'SEM PWA' } = {}) {
  if (requiereInstalacionIosParaPush()) {
    return { ok: false, motivo: 'REQUIERE_INSTALACION_IOS' };
  }
  if (!soportaWebPush()) {
    return { ok: false, motivo: 'NO_SOPORTADO' };
  }

  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    return { ok: false, motivo: 'PERMISO_DENEGADO' };
  }

  let clavePublica = vapidPublicKey;
  if (!clavePublica) {
    const respClave = await solicitarApi('/api/v1/notifications/vapid-public-key');
    clavePublica = respClave?.dato?.publicKey;
  }
  if (!clavePublica) {
    return { ok: false, motivo: 'SIN_CLAVE_VAPID' };
  }

  const registro = await navigator.serviceWorker.ready;
  const suscripcion = await registro.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64AUint8Array(clavePublica),
  });

  const json = suscripcion.toJSON();
  await solicitarApi('/api/v1/notifications/push-subscriptions', {
    method: 'POST',
    body: {
      endpoint: json.endpoint,
      keys: json.keys,
      deviceLabel,
    },
  });

  return { ok: true, suscripcion: json };
}

import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { filtrarUrlsPrecargaSeguras } from './servicios/swUrlValidador.js';

const CACHE_ANIMACIONES = 'sem-animaciones-v1';
const CACHE_PWA_IDENTIDAD = 'sem-pwa-identidad-v2';

cleanupOutdatedCaches();

registerRoute(
  ({ url }) =>
    url.pathname.endsWith('/manifest.webmanifest') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/apple-touch-icon-precomposed.png' ||
    url.pathname === '/favicon.ico',
  new NetworkFirst({
    cacheName: CACHE_PWA_IDENTIDAD,
    networkTimeoutSeconds: 4,
  }),
);

precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//, /^\/socket\.io\//, /manifest\.webmanifest$/i],
  }),
);

registerRoute(
  ({ url }) => url.pathname.startsWith('/animations/'),
  new CacheFirst({
    cacheName: CACHE_ANIMACIONES,
  }),
);

self.addEventListener('message', (event) => {
  const mensaje = event.data;
  if (!mensaje || typeof mensaje !== 'object') {
    return;
  }

  if (mensaje.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (mensaje.type === 'PRECARGAR_ANIMACIONES' && Array.isArray(mensaje.urls)) {
    const urlsSeguras = filtrarUrlsPrecargaSeguras(mensaje.urls);
    if (urlsSeguras.length === 0) {
      return;
    }
    event.waitUntil(
      caches.open(CACHE_ANIMACIONES).then((cache) => Promise.allSettled(urlsSeguras.map((url) => cache.add(url)))),
    );
    return;
  }

  if (mensaje.type === 'LIMPIAR_CACHE_SESION') {
    event.waitUntil(caches.delete(CACHE_ANIMACIONES));
  }
});

self.addEventListener('push', (event) => {
  let datos = {
    title: 'SEM',
    body: 'Tienes una nueva actualización en sala.',
    url: '/',
  };

  if (event.data) {
    try {
      const payload = event.data.json();
      datos = {
        title: typeof payload.title === 'string' ? payload.title : datos.title,
        body: typeof payload.body === 'string' ? payload.body : datos.body,
        url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/',
      };
    } catch {
      const texto = event.data.text();
      if (texto) {
        datos.body = texto;
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(datos.title, {
      body: datos.body,
      icon: '/icons/sem-icon-192.png?v=20261216-2',
      badge: '/icons/sem-icon-192.png?v=20261216-2',
      vibrate: [120, 60, 120],
      data: { url: datos.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      for (const cliente of ventanas) {
        if (cliente.url.includes(self.location.origin) && 'focus' in cliente) {
          return cliente.focus();
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});

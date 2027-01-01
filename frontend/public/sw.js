// Solo guarda la aplicación (la página y sus archivos), nunca datos: ni la API,
// ni la federación, ni adjuntos. Sin conexión se abre, pero no muestra nada leído.
const SHELL = 'neurea-shell-v1';
const ASSETS = 'neurea-assets-v1';
const MAX_ASSETS = 20;
const SERVER_PATHS = /^\/(api|users|inbox|nodeinfo|\.well-known)(\/|$)/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.add('/')));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name !== SHELL && name !== ASSETS)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (SERVER_PATHS.test(url.pathname)) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(asset(request));
});

/** Primero la red, para no quedarse en una versión vieja. */
async function page(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
      await cache.put('/', response.clone());
    }
    return response;
  } catch (error) {
    const saved = await cache.match('/');
    if (saved) return saved;
    throw error;
  }
}

/** Llevan un resumen en el nombre: si están guardados, valen. */
async function asset(request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, -MAX_ASSETS).map((key) => cache.delete(key)));
  }
  return response;
}

// Avisos: llegan cifrados para este navegador, con el texto ya en su idioma.
self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification('Neurea', {
      body: data.body ?? '',
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: '/icon-192.png',
      data: { url: data.url ?? '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Solo direcciones propias.
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (windows) => {
      const [open] = windows;
      if (!open) return self.clients.openWindow(url.href);
      await open.focus();
      return open.navigate(url.href);
    }),
  );
});

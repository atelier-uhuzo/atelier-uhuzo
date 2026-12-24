// Atelier Uhuzo — service worker PWA (simple et prudent)
// Stratégie : réseau d'abord pour la page (jamais de vieille version servie),
// cache en secours hors-ligne. Le catalogue CSV (Google Sheets) et les
// commandes (Apps Script) ne sont JAMAIS mis en cache : toujours le réseau.
const CACHE = 'atelier-uhuzo-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon.png',
  './logo-atelier-uhuzo-transparent.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Jamais de cache pour le catalogue, les commandes ni les services Google :
  // ces appels passent toujours par le réseau, sans interception.
  if (url.hostname.endsWith('google.com') ||
      url.hostname.endsWith('googleapis.com') ||
      url.hostname.endsWith('gstatic.com')) {
    return;
  }

  // Navigation (la page) : réseau d'abord, cache seulement en secours hors-ligne.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Ressources du site (icônes, manifest, images locales) : cache d'abord,
  // puis réseau, avec mise en cache au passage.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
  // Tout le reste (CDN Tailwind, polices…) : réseau direct, sans cache.
});

// Atelier Uhuzo — service worker PWA (simple et prudent)
// Stratégie : réseau d'abord pour la page (jamais de vieille version servie),
// cache en secours hors-ligne. Le catalogue CSV (Google Sheets) et les
// commandes (Apps Script) ne sont JAMAIS mis en cache : toujours le réseau.
const CACHE = 'atelier-uhuzo-v3';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon-v2.png',
  './logo-atelier-uhuzo-transparent.png',
  './icon-192-v2.png',
  './icon-512-v2.png'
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

  // Manifest, icônes, favicon et logo : réseau d'abord (jamais une ancienne
  // icône resservie depuis le cache), cache seulement en secours hors-ligne.
  if (url.origin === self.location.origin &&
      /(manifest\.json|icon-\d+(-v\d+)?\.png|favicon(-v\d+)?\.(png|svg|ico)|logo-[^/]+\.png)$/.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Autres ressources du site (images locales) : cache d'abord,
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

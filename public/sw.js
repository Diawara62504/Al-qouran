// Service worker : cache de l'app et des données, pour relire hors ligne.
// Les données du Coran sont aussi en cache dans IndexedDB (voir js/data.js).

const CACHE = 'al-qouran-v13';
const APP_SHELL = [
  './',
  'index.html',
  'css/style.css?v=13',
  'js/app.js?v=13',
  'js/data.js',
  'js/logic.js',
  'js/mushaf.js',
  'js/similar.js',
  'js/state.js',
  'js/study.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];

// Hôtes dont les réponses sont gardées en cache (données + police du mushaf).
const CACHEABLE_HOSTS = [
  'api.quran.com',
  'api.alquran.cloud',
  'verses.quran.foundation',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  // Données du Coran et police : cache d'abord, réseau ensuite.
  if (CACHEABLE_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return response;
        });
      }),
    );
    return;
  }

  // Fichiers de l'app : réseau d'abord (mises à jour), cache si hors ligne.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
  }
});

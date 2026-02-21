const CACHE_NAME = "inpolsa-2026-M11-v1";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./config.json",
  "./voters.json",
  "./manifest.webmanifest",
  "./service-worker.js",
  "../shared/styles.css",
  "../shared/app.js",
  "../shared/db.js",
  "../shared/candidatos.json",
  "../shared/assets/escudo-placeholder.svg",
  "../shared/assets/icon-192.svg",
  "../shared/assets/icon-512.svg"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.map((k) => (k.startsWith('inpolsa-2026-') && k !== CACHE_NAME) ? caches.delete(k) : null)
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return resp;
      }).catch(() => cached);
    })
  );
});

// Offline worker. The build fills the two placeholders below (see build/swPlugin.ts).
const CACHE = 'flute-hero-__VERSION__';
const FILES = __PRECACHE__;

self.addEventListener('install', (event) => {
  // No skipWaiting here: the Reload button sends SKIP_WAITING.
  // cache: 'reload' skips the HTTP cache. Pages sends max-age=600, so a plain fetch could store the
  // previous deploy's index.html next to this deploy's hashed files: a blank app after Reload.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./', ...FILES].map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('./index.html').then((page) => page || fetch(req));
      return fetch(req);
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

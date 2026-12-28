// Family Board service worker: network-first for the app shell so a redeployed
// version lands on the next normal reload (the cache fallback keeps the wall
// alive when the NAS is down), cache-first for build-hashed assets, and
// network-first for /api GETs with cache fallback.
//
// Every network attempt is time-boxed (NETWORK_TIMEOUT_MS). A bare fetch() to
// an unreachable host can hang for minutes (DNS/TCP retries with no browser
// deadline); an installed PWA's launch navigation runs through this worker, so
// that hang would pin the page on the OS splash screen long after the cached
// fallback could have served it. The deadline makes the cache fallback kick in
// within seconds, so the app starts — and stays usable from the cached
// snapshot — even when the server is gone.
const SHELL_CACHE = 'fb-shell-v2';
const API_CACHE = 'fb-api-v1';
const NETWORK_TIMEOUT_MS = 3000;

/** fetch() bounded by a deadline; rejects (AbortError) instead of hanging. */
function fetchTimed(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(['/', '/manifest.webmanifest'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== API_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetchTimed(request)
        .then((response) => {
          // Cache only usable bodies: a 304 carries no payload and would
          // evict the last good snapshot the offline fallback needs.
          if (response.ok) {
            const copy = response.clone();
            caches.open(API_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit ?? Response.error())),
    );
    return;
  }

  // HTML documents (navigations and the SPA fallback): network-first, so the
  // freshly deployed index.html replaces the cached one on the next reload;
  // the cached shell is only the offline fallback.
  const isDocument = request.mode === 'navigate' || (request.headers.get('accept') ?? '').includes('text/html');
  if (isDocument) {
    event.respondWith(
      fetchTimed(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit ?? Response.error())),
    );
    return;
  }

  // Static assets: cache-first is safe here - bundle/style filenames carry a
  // build hash, so a cache hit can only be a file the current shell references.
  event.respondWith(
    caches.match(request).then((hit) => {
      if (hit) return hit;
      return fetchTimed(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => Response.error());
    }),
  );
});

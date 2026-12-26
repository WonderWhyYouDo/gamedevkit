// Gamekit offline support. The page registers this when it is served over http(s).
// Network first, so a new version shows up as soon as you are online; the cached copy is used offline.
const CACHE = 'gamekit-v40';
const CORE = ['./', 'index.html', 'apple-touch-icon.png'];
self.addEventListener('message', e => {
  if (Array.isArray(e.data?.cache)) {
    e.waitUntil(caches.open(CACHE).then(async cache => {
      for (const path of e.data.cache) if (!await cache.match(path)) await cache.add(path).catch(() => {});
    }).catch(() => {}));
    return;
  }
  if (e.data !== 'gamekit-cache-three') return;
  e.waitUntil(caches.open(CACHE).then(async cache => {
    if (!await cache.match('./three.min.js')) await cache.add('./three.min.js');
  }).catch(() => {}));
});

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});

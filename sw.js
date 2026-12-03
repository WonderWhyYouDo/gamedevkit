// Gamekit offline support. The page registers this when it is served over http(s).
// Network first, so a new version shows up as soon as you are online; the cached copy is used offline.
const CACHE = 'gamekit-v31';
const CORE = ['./', 'index.html', 'apple-touch-icon.png'];
const THREE = ['gamekit-3d.js','gamekit-3d.css'];
const MODEL_TOOLS = ['gamekit-3d.css','vendor/gamekit-three.js','gamekit-3d-viewer.js','gamekit-3d-wave2.js'];

self.addEventListener('message', e => {
  const files = e.data === 'gamekit-cache-3d' ? THREE : e.data === 'gamekit-cache-3d-wave2' ? MODEL_TOOLS : null;
  if (!files) return;
  e.waitUntil(caches.open(CACHE).then(cache => Promise.all(files.map(async path => {
    if (!await cache.match(path)) await cache.add(path);
  }))).catch(() => {}));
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
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});

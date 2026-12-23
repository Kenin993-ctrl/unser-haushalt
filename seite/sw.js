// Lädt immer zuerst die neueste Fassung, ohne Internet die zuletzt gespeicherte
const CACHE = 'haushalt-1';
const FILES = ['./', 'konfig.js', 'daten.js', 'manifest.webmanifest', 'symbol-180.png', 'symbol-192.png', 'symbol-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) || Response.error()));
});

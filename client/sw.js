// Service worker: lets Snowtopia be installed and start fast. Network-first so updates
// always arrive; falls back to the cache when offline (solo play works offline).
const CACHE = 'snowtopia-v59';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'index.html', 'css/game.css', 'fonts/fredoka.woff2', 'img/title-wide.jpg', 'img/title-tall.jpg', 'img/faces.webp', 'js/main.js', 'manifest.webmanifest', 'icons/icon-192.png?v=3e25b6e6', 'icons/icon-512.png?v=2b478f5e', 'icons/favicon.svg?v=6befa6d1', 'icons/apple-touch-icon.png?v=cacd18f0']).catch(() => {}))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin || req.url.includes('/api/') || req.url.includes('/ws') || /\/(thanks|shopkeeper|family-pack|privacy|terms)\b/.test(req.url)) return; // (the shop's pages always come from the server)
  e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req)));
});

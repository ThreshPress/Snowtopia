// The saved copy of the game on this device (v0.47): it opens at once, even with the server asleep or no signal at all.
// The server fills in the next line (server/pack.js): a name made from everything in it, and the list of what to save.
// When any of it changes, so does this file; the browser notices, saves the new set behind the scenes, and only when all of
// it has arrived does it take over. So a page never gets half of one version and half of another. The game itself notices
// if it was opened from an old copy and starts again with the new one (App.newer in js/main.js).
const CACHE = 'snowtopia', SHELL = null;
// (always from the server: whatever it works out for itself, and pages opened by test scripts)
const LIVE = /^\/(api|ws|thanks|shopkeeper|family-pack|privacy|terms|counts|healthz)\b/;

self.addEventListener('install', (e) => {
  if (!SHELL) { self.skipWaiting(); return; }
  e.waitUntil(caches.open(CACHE).then(async (c) => { await c.addAll(SHELL); const page = await (await c.match('./')).text(); if (!page.includes('id="gl"')) { await caches.delete(CACHE); throw new Error('that wasn\'t the game'); } }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || LIVE.test(u.pathname)) return;
  if (!SHELL) { e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req))); return; } // (while working on the game: always the files as they are)
  if (req.mode === 'navigate') { if (/^\/(index\.html)?$/.test(u.pathname) && !u.searchParams.has('test')) e.respondWith(caches.open(CACHE).then((c) => c.match('./')).then((hit) => hit || fetch(req))); return; }
  e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.status === 200) c.put(req, res.clone()); return res; }))));
});

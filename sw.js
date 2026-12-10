// Voxelia offline support: keeps the game files so it opens without internet.
// Network first, so updates pushed to GitHub arrive straight away; the cache is the fallback.
const CACHE = 'voxelia-v1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/three.min.js', 'js/core.js', 'js/world.js', 'js/entities.js', 'js/game.js', 'js/firebase-config.js', 'js/net.js', 'js/multiplayer.js', 'js/app.js', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Firebase and fonts go straight to the network
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// Service worker for "מסע הספרים": precache the game so it works offline.
// Bump VERSION on every release so phones pick up the new files.
const VERSION = 'seforim-v17';
const PRECACHE = [
  './',
  './index.html',
  './assets/main.js',
  './assets/index.css',
  './assets/jolt-physics.wasm.wasm',
  './assets/recast-navigation.wasm.wasm',
  './manifest.webmanifest',
  './icon-192.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Cache first for the game's own files; anything else (e.g. optional narration files) goes to the network.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => hit || fetch(request).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(request, copy));
      }
      return res;
    })),
  );
});

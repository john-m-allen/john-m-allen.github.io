/* Offline-first Service Worker for Princess House (relative ./ paths). */
const SHELL_CACHE = 'princess-house-shell-v17';
const MODEL_CACHE = 'princess-house-models-v1';

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './vendor/three.global.js',
  './vendor/three-loaders.global.js',
  './vendor/draco/draco_decoder.js',
  './vendor/draco/draco_decoder.wasm',
  './vendor/draco/draco_wasm_wrapper.js',
  './js/app.js',
  './js/core/assetManifest.js',
  './js/core/roomRegistry.js',
  './js/core/saveSystem.js',
  './js/core/audio.js',
  './js/core/lockdown.js',
  './js/core/icons.js',
  './js/core/portraits.js',
  './js/core/personalities.js',
  './js/scene/lighting.js',
  './js/scene/particles.js',
  './js/scene/animator.js',
  './js/scene/modelNormalizer.js',
  './js/scene/dollhouse.js',
  './js/rooms/bedroomRoom.js',
  './js/rooms/diningRoom.js',
  './js/rooms/kitchenRoom.js',
  './js/rooms/classroomRoom.js',
  './js/rooms/livingRoom.js',
  './js/rooms/greenhouseRoom.js',
  './js/rooms/petPatioRoom.js',
  './js/rooms/artRoom.js',
  './js/rooms/ballroomRoom.js',
  './js/rooms/stubRooms.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('princess-house-') && k !== SHELL_CACHE && k !== MODEL_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isGlb = url.pathname.toLowerCase().endsWith('.glb');
  const isSameOrigin = url.origin === self.location.origin;
  const isPokemonCdn = url.hostname === 'raw.githubusercontent.com' && url.pathname.includes('/Pokemon-3D-api/');

  // Cache-first for .glb models (local & verified Pokemon-3D-api CDN)
  if (isGlb && (isSameOrigin || isPokemonCdn)) {
    event.respondWith(
      caches.open(MODEL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      })
    );
    return;
  }

  // Network-first with cache fallback for same-origin app shell
  if (isSameOrigin) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            caches.open(SHELL_CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
    );
  }
});

// Pokémon Park 3D - Service Worker
const CACHE_NAME = 'pokepark-v9';
const APP_SCOPE = self.registration.scope;
const PRECACHE_ASSETS = [
  'index.html',
  'styles.css?v=9',
  'manifest.webmanifest',
  'public/manifest.json',
  'public/manifest.webmanifest',
  'public/icon.svg',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
  'public/apple-touch-icon.png',
  'vendor/three.global.js',
  'js/species.js?v=9',
  'js/rules.js?v=9',
  'js/audio.js?v=9',
  'js/textures.js?v=9',
  'js/pokemonFeatures.js?v=9',
  'js/pokemonBuilder.js?v=9',
  'js/stage3d.js?v=9',
  'js/parkScene.js?v=9',
  'js/app.js?v=9'
].map((asset) => new URL(asset, APP_SCOPE).href);

const appUrl = (path) => new URL(path, APP_SCOPE).href;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('pokepark-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(APP_SCOPE)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(request);
          return cached || cache.match(appUrl('index.html'));
        })
    );
    return;
  }

  // Keep static vendor/image assets fast via cache-first, but always fetch JS/CSS/JSON network-first
  const isStaticAsset = /\.(png|svg|jpg|jpeg|webp|ico)$/i.test(url.pathname) || url.pathname.endsWith('/three.global.js');
  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const copy = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return networkResponse;
          })
          .catch(async () => {
            const cache = await caches.open(CACHE_NAME);
            return (await cache.match(url.href)) || new Response(null, { status: 404 });
          });
      })
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return networkResponse;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request)) || (await cache.match(url.href)) || new Response(null, { status: 404 });
      })
  );
});

// Pokémon Park 3D - Service Worker
const CACHE_NAME = 'pokepark-v13';
const APP_SCOPE = self.registration.scope;
const PRECACHE_ASSETS = [
  'index.html',
  'styles.css?v=13',
  'manifest.webmanifest',
  'public/manifest.json',
  'public/manifest.webmanifest',
  'public/icon.svg',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
  'public/apple-touch-icon.png',
  'vendor/three.global.js',
  'vendor/three-loaders.global.js',
  'vendor/draco/draco_decoder.js',
  'vendor/draco/draco_decoder.wasm',
  'vendor/draco/draco_wasm_wrapper.js',
  'js/species.js?v=13',
  'js/rules.js?v=13',
  'js/audio.js?v=13',
  'js/textures.js?v=13',
  'js/pokemonFeatures.js?v=13',
  'js/pokemonBuilder.js?v=13',
  'js/pokemonModelLoader.js?v=13',
  'js/stage3d.js?v=13',
  'js/parkScene.js?v=13',
  'js/app.js?v=13'
].map((asset) => new URL(asset, APP_SCOPE).href);

const appUrl = (path) => new URL(path, APP_SCOPE).href;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (assetUrl) => {
          try {
            const resp = await fetch(assetUrl, { cache: 'reload' });
            if (resp && resp.status === 200) {
              await cache.put(assetUrl, resp);
            }
          } catch {
            // Do not abort SW install if a secondary asset temporarily fails
          }
        })
      );
    })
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
      fetch(new Request(request, { cache: 'no-cache' }))
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy.clone());
              cache.put(appUrl('index.html'), copy);
            });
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
  const isStaticAsset =
    /\.(png|svg|jpg|jpeg|webp|ico|wasm)$/i.test(url.pathname) ||
    url.pathname.includes('/vendor/');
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
    fetch(new Request(request, { cache: 'no-cache' }))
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

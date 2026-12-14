// Paw Patrol Adventure - Offline Service Worker
const CACHE_NAME = 'paw-adventure-v5';
const MODEL_CACHE_NAME = 'paw-adventure-models-v2';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=5',
  'manifest.webmanifest',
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
  'js/rules.js?v=5',
  'js/audio.js?v=5',
  'js/pupModels.js?v=5',
  'js/enemyModels.js?v=5',
  'js/engine.js?v=5',
  'js/app.js?v=5',
  "/models/paw-patrol/chase.glb",
  "/models/paw-patrol/marshall.glb",
  "/models/paw-patrol/skye.glb",
  "/models/paw-patrol/rubble.glb",
  "/models/paw-patrol/rocky.glb",
  "/models/paw-patrol/zuma.glb",
].map((asset) => new URL(asset, APP_SCOPE).href);

const appUrl = (path) => new URL(path, APP_SCOPE).href;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const modelCache = await caches.open(MODEL_CACHE_NAME);
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (assetUrl) => {
          try {
            const targetCache = /\.glb$/i.test(assetUrl) ? modelCache : cache;
            if (/\.glb$/i.test(assetUrl)) {
              const existing = await targetCache.match(assetUrl, { ignoreSearch: true });
              if (existing && existing.ok) return;
            }
            const resp = await fetch(assetUrl, { cache: 'reload' });
            if (resp && resp.status === 200) {
              await targetCache.put(assetUrl, resp);
            }
          } catch {
            // Network fetch failed during install; skip gracefully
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
          .filter((key) => key.startsWith('paw-adventure-') && key !== CACHE_NAME && key !== MODEL_CACHE_NAME)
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

  if (/\.glb$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(MODEL_CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(url.href, { ignoreSearch: true }));
        if (cached && cached.ok) {
          return cached;
        }
        try {
          const networkResp = await fetch(request);
          if (networkResp && networkResp.status === 200) {
            await cache.put(url.href, networkResp.clone());
          }
          return networkResp;
        } catch {
          return new Response(null, { status: 404 });
        }
      })
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(request, { cache: 'no-cache' }))
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, clone.clone());
              cache.put(appUrl('index.html'), clone);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(appUrl('index.html'))) ||
            new Response('Offline', { status: 503, statusText: 'Offline' })
          );
        })
    );
    return;
  }

  const isStaticAsset =
    /\.(png|svg|jpg|jpeg|webp|ico|wasm)$/i.test(url.pathname) ||
    url.pathname.includes('/vendor/');

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
          .catch(() => new Response(null, { status: 404 }));
      })
    );
    return;
  }

  event.respondWith(
    fetch(new Request(request, { cache: 'no-cache' }))
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (
          (await cache.match(request)) ||
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(url.href, { ignoreSearch: true })) ||
          new Response(null, { status: 404 })
        );
      })
  );
});

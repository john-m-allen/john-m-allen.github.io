// Pup Treat Factory - Offline Service Worker (Precaches UI, Vendor libs & Shared GLB Models)
const CACHE_NAME = 'pup-treat-factory-v13';
const MODEL_CACHE_NAME = 'paw-treat-factory-models-v1';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=12',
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
  'js/rules.js?v=12',
  'js/upgradeIcons.js?v=12',
  'js/audio.js?v=12',
  'js/pupModels.js?v=12',
  'js/factoryScene.js?v=12',
  'js/app.js?v=12',
  '../paw-patrol-adventure/models/chase.glb',
  '../paw-patrol-adventure/models/marshall.glb',
  '../paw-patrol-adventure/models/skye.glb',
  '../paw-patrol-adventure/models/rubble.glb',
  '../paw-patrol-adventure/models/rocky.glb',
  '../paw-patrol-adventure/models/zuma.glb',
  'models/robo_dog.glb',
  'models/cali_katies_kitty.glb',
  'models/monkey.glb',
  'models/captain_turbot.glb',
  'models/katie.glb',
  'models/carlos_paw_patrol.glb',
  'models/princess_of_barkingburg.glb',
  'models/humdinger_paw_patrol_movie.glb',
  'models/ryder_from_paw_patrol.glb',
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
            const isGlb = /\.glb$/i.test(assetUrl);
            const targetCache = isGlb ? modelCache : cache;
            if (isGlb) {
              const existing = await targetCache.match(assetUrl, { ignoreSearch: true });
              if (existing && existing.ok) return;
            }
            const resp = await fetch(assetUrl, { cache: 'reload' });
            if (resp && resp.status === 200) {
              await targetCache.put(assetUrl, resp);
            }
          } catch {
            // Skip failed fetch gracefully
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
          .filter((key) => key.startsWith('pup-treat-factory-') && key !== CACHE_NAME && key !== MODEL_CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Serve & cache shared .glb pup models offline even from sibling folder
  if (/\.glb$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(MODEL_CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(url.href, { ignoreSearch: true }));
        if (cached && cached.ok) return cached;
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

  if (!url.href.startsWith(APP_SCOPE)) return;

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
          new Response(null, { status: 404 })
        );
      })
  );
});

// Pup Treat Factory - Offline Service Worker (Precaches UI, Vendor libs & Shared GLB Models)
const CACHE_NAME = 'pup-treat-factory-v18';
const MODEL_CACHE_NAME = 'paw-treat-factory-models-v2';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=18',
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
  'js/rules.js?v=18',
  'js/upgradeIcons.js?v=18',
  'js/audio.js?v=18',
  'js/pupModels.js?v=18',
  'js/factoryScene.js?v=18',
  'js/app.js?v=18',
  '../../shared/save-tracker.js',
  "/models/paw-patrol/chase.glb",
  "/models/paw-patrol/marshall.glb",
  "/models/paw-patrol/skye.glb",
  "/models/paw-patrol/rubble.glb",
  "/models/paw-patrol/rocky.glb",
  "/models/paw-patrol/zuma.glb",
  "/models/paw-patrol/chase__mighty.glb",
  "/models/paw-patrol/marshall_mighty.glb",
  "/models/paw-patrol/might_skye.glb",
  "/models/paw-patrol/might_rubble.glb",
  "/models/paw-patrol/rocky_moto.glb",
  "/models/paw-patrol/might_zuma.glb",
  "/models/paw-patrol/robo_dog.glb",
  "/models/paw-patrol/cali_katies_kitty.glb",
  "/models/paw-patrol/monkey.glb",
  "/models/paw-patrol/captain_turbot.glb",
  "/models/paw-patrol/katie.glb",
  "/models/paw-patrol/carlos_paw_patrol.glb",
  "/models/paw-patrol/princess_of_barkingburg.glb",
  "/models/paw-patrol/humdinger_paw_patrol_movie.glb",
  "/models/paw-patrol/ryder_from_paw_patrol.glb",
].map((asset) => new URL(asset, APP_SCOPE).href);

const appUrl = (path) => new URL(path, APP_SCOPE).href;

async function fetchWithTimeout(req, timeoutMs = 1500) {
  if (typeof AbortController !== 'function') {
    return fetch(req);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(req, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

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
              if (existing && existing.ok) {
                const buf = await existing.clone().arrayBuffer();
                if (buf && buf.byteLength >= 4096) return;
                await targetCache.delete(assetUrl, { ignoreSearch: true });
              }
            }
            const resp = await fetch(assetUrl, { cache: 'reload' });
            if (resp && resp.status === 200) {
              if (isGlb) {
                const buf = await resp.clone().arrayBuffer();
                if (buf && buf.byteLength >= 4096) {
                  await targetCache.put(assetUrl, resp);
                }
              } else {
                await targetCache.put(assetUrl, resp);
              }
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

  // Serve & cache shared .glb pup & helper models offline even from sibling folder
  if (/\.glb$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(MODEL_CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(url.href, { ignoreSearch: true }));
        if (cached && cached.ok) {
          const buf = await cached.clone().arrayBuffer();
          if (buf && buf.byteLength >= 4096) return cached;
          await cache.delete(url.href, { ignoreSearch: true });
        }
        try {
          const networkResp = await fetch(request);
          if (networkResp && networkResp.status === 200) {
            const buf = await networkResp.clone().arrayBuffer();
            if (buf && buf.byteLength >= 4096) {
              await cache.put(url.href, networkResp.clone());
            }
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

  // Navigation requests (installed PWA launch / reload): fast network race -> reliable offline HTML shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetchWithTimeout(new Request(request, { cache: 'no-cache' }), 1500);
          if (response && response.status === 200) {
            const clone = response.clone();
            cache.put(request, clone.clone()).catch(() => {});
            cache.put(appUrl('./'), clone.clone()).catch(() => {});
            cache.put(appUrl('index.html'), clone).catch(() => {});
            return response;
          }
        } catch {
          // Fall through to cached offline HTML shell
        }
        return (
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(appUrl('index.html'))) ||
          (await cache.match(appUrl('./'))) ||
          new Response('Offline', { status: 503, statusText: 'Offline' })
        );
      })()
    );
    return;
  }

  // Static app shell, scripts, vendor libs, Draco decoders, and icons: Cache-First for instant offline launch
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached =
        (await cache.match(request)) ||
        (await cache.match(request, { ignoreSearch: true }));
      if (cached && cached.ok) return cached;

      try {
        const networkResp = await fetch(request);
        if (networkResp && networkResp.status === 200) {
          await cache.put(request, networkResp.clone());
        }
        return networkResp;
      } catch {
        return new Response(null, { status: 404 });
      }
    })
  );
});

// Sonic Gauntlet - Offline Service Worker
const CACHE_NAME = 'sonic-gauntlet-v16';
const MODEL_CACHE_NAME = 'sonic-gauntlet-models-v2';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=10',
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
  'js/rules.js?v=11',
  'js/audio.js?v=3',
  'js/sonicModels.js?v=11',
  'js/dungeonScene.js?v=13',
  'js/app.js?v=11',
  '/models/sonic-the-hedgehog/sonic-hd.glb',
  '/models/sonic-the-hedgehog/tails_sonic_the_hedgehog.glb',
  '/models/sonic-the-hedgehog/knuckles_sonic_the_hedgehog.glb',
  '/models/sonic-the-hedgehog/amy_rose_sonic_rumble.glb',
  '/models/sonic-the-hedgehog/shadow_movie_sonic_movie_3.glb',
  '/models/sonic-the-hedgehog/silver_the_hedgehog.glb',
  '/models/sonic-the-hedgehog/mighty_the_armadillo_modern_sonic_blitz.glb',
  '/models/sonic-the-hedgehog/rouge_the_bat_sonic_prime.glb',
  '/models/sonic-the-hedgehog/tikal_the_echidna_modern_sonic_blitz.glb',
  '/models/sonic-the-hedgehog/super_sonic_the_hedgehog.glb',
  '/models/sonic-the-hedgehog/sonic_forces_-_dr._eggman.glb',
  '/models/sonic-the-hedgehog/chaos_sonic.glb',
  '/models/sonic-the-hedgehog/rusty_rose_-__sonic_dash.glb',
  '/models/sonic-the-hedgehog/buzzbomber.glb',
  '/models/sonic-the-hedgehog/Spinner.glb',
  '/models/sonic-the-hedgehog/sonic_adventure_-_egg_keeper.glb',
  '/models/sonic-the-hedgehog/e-102_gamma-_sonic_adventure_dx_directors_cut.glb',
  '/models/sonic-the-hedgehog/sonic_generations_-_e-123_omega_statue.glb',
  '/models/sonic-the-hedgehog/sonic_blitz_-_metal_sonic.glb',
  '/models/sonic-the-hedgehog/scene%20500%207.glb',
  '/models/sonic-the-hedgehog/death_egg_robot.glb',
  '/models/sonic-the-hedgehog/chao.glb',
  '/models/sonic-the-hedgehog/sonic_generations_-_big_the_cat_statue.glb',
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
            // Skip failed precache items silently so install still succeeds
          }
        })
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('sonic-gauntlet-') && key !== CACHE_NAME && key !== MODEL_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Serve cached GLB models across both /models/ and game scope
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

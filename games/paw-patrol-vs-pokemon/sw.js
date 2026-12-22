// Paw Patrol vs Pokémon - Offline Service Worker (Precaches UI, Vendor libs, Pokémon scripts, and all 15 Paw Patrol & Helper GLBs)
const CACHE_NAME = 'paw-vs-pokemon-v29';
const MODEL_CACHE_NAME = 'paw-vs-pokemon-models-v1';
const POKEMON_API_CACHE = 'pokepark-models-v1';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=28',
  'manifest.webmanifest',
  'public/icon.svg',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
  'public/apple-touch-icon.png',
  '../../public/assets/aistudio/image_0087c087.png',
  'assets/portraits/cali.png?v=25',
  'assets/portraits/mandy.png?v=25',
  'assets/portraits/robo_dog.png?v=25',
  'assets/portraits/carlos.png?v=25',
  'assets/portraits/katie.png?v=25',
  'assets/portraits/captain_turbot.png?v=25',
  'assets/portraits/princess.png?v=25',
  'assets/portraits/humdinger.png?v=25',
  'assets/portraits/zuma.png?v=25',
  'assets/portraits/rocky.png?v=25',
  'assets/portraits/skye.png?v=25',
  'assets/portraits/rubble.png?v=25',
  'assets/portraits/chase.png?v=25',
  'assets/portraits/marshall.png?v=25',
  'vendor/three.global.js',
  'vendor/three-loaders.global.js',
  'vendor/draco/draco_decoder.js',
  'vendor/draco/draco_decoder.wasm',
  'vendor/draco/draco_wasm_wrapper.js',
  'js/rules.js?v=28',
  'js/uiArt.js?v=28',
  'js/audio.js?v=28',
  'js/unitModels.js?v=28',
  'js/battleScene.js?v=28',
  'js/app.js?v=28',
  '../../shared/save-tracker.js',
  '../pokemon-park-3d/js/species.js',
  '../pokemon-park-3d/js/rules.js',
  '../pokemon-park-3d/js/textures.js',
  '../pokemon-park-3d/js/pokemonFeatures.js',
  '../pokemon-park-3d/js/pokemonBuilder.js',
  '../pokemon-park-3d/js/pokemonModelLoader.js',
  '../../models/pokemon/pokemon_sv_scyther.glb',
  '../../models/pokemon/tyranitar.glb',
  '../../models/pokemon/dragonite.glb',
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

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const modelCache = await caches.open(MODEL_CACHE_NAME);
      const lightAssets = PRECACHE_ASSETS.filter((u) => !/\.glb$/i.test(u));
      const glbAssets = PRECACHE_ASSETS.filter((u) => /\.glb$/i.test(u));
      await Promise.allSettled(
        lightAssets.map(async (assetUrl) => {
          try {
            const resp = await fetch(assetUrl, { cache: 'reload' });
            if (resp && resp.status === 200) {
              await cache.put(assetUrl, resp);
            }
          } catch {}
        })
      );
      for (let i = 0; i < glbAssets.length; i += 2) {
        const batch = glbAssets.slice(i, i + 2);
        await Promise.allSettled(
          batch.map(async (assetUrl) => {
            try {
              const existing = await modelCache.match(assetUrl, { ignoreSearch: true });
              if (existing && existing.ok) {
                const buf = await existing.clone().arrayBuffer();
                if (buf && buf.byteLength >= 4096) return;
                await modelCache.delete(assetUrl, { ignoreSearch: true });
              }
              const resp = await fetch(assetUrl, { cache: 'reload' });
              if (resp && resp.status === 200) {
                const buf = await resp.clone().arrayBuffer();
                if (buf && buf.byteLength >= 4096) {
                  await modelCache.put(assetUrl, resp);
                }
              }
            } catch {}
          })
        );
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('paw-vs-pokemon-') && key !== CACHE_NAME && key !== MODEL_CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Remote Pokémon GLB cache-first
  if (
    url.origin === 'https://raw.githubusercontent.com' &&
    url.pathname.startsWith('/Pokemon-3D-api/assets/') &&
    /\.glb$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(POKEMON_API_CACHE).then(async (cache) => {
        const cached = await cache.match(url.href, { ignoreVary: true });
        if (cached && cached.ok) return cached;
        try {
          const networkResp = await fetch(request);
          if (networkResp && networkResp.status === 200) {
            cache.put(url.href, networkResp.clone()).catch(() => {});
          }
          return networkResp;
        } catch {
          return new Response(null, { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Serve & cache shared .glb models offline across sibling directories
  if (/\.glb$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(MODEL_CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(url.href, { ignoreSearch: true }));
        if (cached && cached.ok) {
          const cachedBuf = await cached.clone().arrayBuffer();
          if (cachedBuf && cachedBuf.byteLength >= 4096) return cached;
          await cache.delete(url.href, { ignoreSearch: true }).catch(() => {});
        }
        try {
          const networkResp = await fetch(request);
          if (networkResp && networkResp.status === 200) {
            const netBuf = await networkResp.clone().arrayBuffer();
            if (netBuf && netBuf.byteLength >= 4096) {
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

  if (request.mode === 'navigate' && url.href.startsWith(APP_SCOPE)) {
    event.respondWith(
      fetch(new Request(request, { cache: 'no-cache' }))
        .then((networkResp) => {
          if (networkResp && networkResp.status === 200) {
            const copy = networkResp.clone();
            caches.open(CACHE_NAME).then((c) => {
              c.put(request, copy.clone());
              c.put(appUrl('index.html'), copy);
            });
          }
          return networkResp;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(appUrl('index.html'))) ||
            new Response('Offline', { status: 503 })
          );
        })
    );
    return;
  }

  // Network-first for app scripts & stylesheets when online so updates reach phones immediately,
  // with full offline cache fallback!
  if (/\.(js|css)$/i.test(url.pathname) && !/\/vendor\//i.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkResp = await fetch(new Request(request, { cache: 'no-cache' }));
          if (networkResp && networkResp.status === 200) {
            await cache.put(request, networkResp.clone());
          }
          return networkResp;
        } catch {
          const cached =
            (await cache.match(request)) ||
            (await cache.match(request, { ignoreSearch: true }));
          return cached || new Response('', { status: 504 });
        }
      })
    );
    return;
  }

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

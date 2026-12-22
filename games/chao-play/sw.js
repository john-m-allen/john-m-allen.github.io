// Chao Play — Offline Service Worker (strictly versioned)
const CACHE_NAME = 'chao-garden-v7';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=7',
  'manifest.webmanifest',
  'public/icon.svg',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
  'public/apple-touch-icon.png',
  'public/cups/run.png',
  'public/cups/swim.png',
  'public/cups/arena.png',
  'public/cups/sky.png',
  'public/helpers/amy.png',
  'public/helpers/big.png',
  'public/helpers/chaos.png',
  'public/helpers/eggman.png',
  'public/helpers/gamma.png',
  'public/helpers/knuckles.png',
  'public/helpers/metal_sonic.png',
  'public/helpers/mighty.png',
  'public/helpers/omega.png',
  'public/helpers/rouge.png',
  'public/helpers/rusty_rose.png',
  'public/helpers/shadow.png',
  'public/helpers/silver.png',
  'public/helpers/sonic.png',
  'public/helpers/super_sonic.png',
  'public/helpers/tails.png',
  'public/helpers/tikal.png',
  'vendor/three.global.js',
  'vendor/three-loaders.global.js',
  'js/data/catalog.js?v=7',
  'js/storage/storage.js?v=7',
  'js/economy/economy.js?v=7',
  'js/learning-games/addition.js?v=7',
  'js/learning-games/trace-letter.js?v=7',
  'js/learning-games/puzzles.js?v=7',
  'js/help-wanted/helpWanted.js?v=7',
  'js/competitions/competitions.js?v=7',
  'js/shop/shop.js?v=7',
  'js/audio/audioSynth.js?v=7',
  'js/audio/voice.js?v=7',
  'js/ui/icons.js?v=7',
  'js/chao-model/attachments.js?v=7',
  'js/chao-model/loader.js?v=7',
  'js/scene/garden.js?v=7',
  'js/scene/raceScene.js?v=7',
  'js/scene/miniScene.js?v=7',
  'js/ui/uiOverlays.js?v=7',
  'js/app.js?v=7',
  '../../shared/save-tracker.js',
  '../../models/sonic-the-hedgehog/chao.glb',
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
            // Skip transient errors so install still succeeds on older tablets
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
            .filter((key) => key.startsWith('chao-garden-') && key !== CACHE_NAME)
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

  const isModelAsset = /\/models\/sonic-the-hedgehog\/[^/]+\.glb$/i.test(url.pathname);
  if (!isModelAsset && !url.href.startsWith(APP_SCOPE)) return;

  // Network-first with clean cache fallback so new builds never get trapped stale!
  event.respondWith(
    fetch(new Request(request, { cache: 'no-cache' }))
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, clone.clone());
            if (request.mode === 'navigate') {
              cache.put(appUrl('index.html'), clone);
            }
          });
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (
          (await cache.match(request)) ||
          (await cache.match(request, { ignoreSearch: true })) ||
          (request.mode === 'navigate' ? await cache.match(appUrl('index.html')) : null) ||
          new Response('Offline', { status: 503, statusText: 'Offline' })
        );
      })
  );
});

// Chao Play — Offline Service Worker (strictly versioned)
const CACHE_NAME = 'chao-garden-v13';
const APP_SCOPE = self.registration.scope;

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=13',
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
  'public/jobs/underwater_treasure.png',
  'public/jobs/crystal_mining.png',
  'public/jobs/berry_harvest.png',
  'public/jobs/cloud_delivery.png',
  'public/items/fruit_berry.png',
  'public/items/fruit_garden_fruit.png',
  'public/items/fruit_star_fruit.png',
  'public/items/fruit_heart_fruit.png',
  'public/items/animal_dolphin.png',
  'public/items/animal_otter.png',
  'public/items/animal_frog.png',
  'public/items/animal_mermaid.png',
  'public/items/animal_mole.png',
  'public/items/animal_beetle.png',
  'public/items/animal_gopher.png',
  'public/items/animal_dragon.png',
  'public/items/animal_cheetah.png',
  'public/items/animal_pony.png',
  'public/items/animal_husky.png',
  'public/items/animal_rainbow_unicorn.png',
  'public/items/animal_eagle.png',
  'public/items/animal_duck.png',
  'public/items/animal_cardinal.png',
  'public/items/animal_phoenix.png',
  'public/classes/band.png',
  'public/classes/archeology.png',
  'public/classes/choir.png',
  'public/classes/pe.png',
  'public/classes/drama.png',
  'public/classes/history.png',
  'public/classes/science.png',
  'public/classes/smithing.png',
  'public/classes/farming.png',
  'public/classes/baking.png',
  'public/classes/fishing.png',
  'public/classes/weaving.png',
  'public/classes/tailoring.png',
  'public/classes/jestering.png',
  'public/classes/cooking.png',
  'public/classes/woodcutting.png',
  'public/classes/painting.png',
  'public/items/drive_swim.png',
  'public/items/drive_fly.png',
  'public/items/drive_run.png',
  'public/items/drive_power.png',
  'public/items/drive_stamina.png',
  'public/items/hat_bucket.png',
  'public/items/hat_cardboard_box.png',
  'public/items/hat_bush_branch.png',
  'public/items/hat_traffic_cone.png',
  'public/items/hat_rubber_ducky.png',
  'public/items/hat_flower_pot.png',
  'public/items/hat_tiny_crown.png',
  'public/items/hat_golden_bucket.png',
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
  'js/data/catalog.js?v=13',
  'js/storage/storage.js?v=13',
  'js/economy/economy.js?v=13',
  'js/learning-games/addition.js?v=13',
  'js/learning-games/trace-letter.js?v=13',
  'js/learning-games/puzzles.js?v=13',
  'js/help-wanted/helpWanted.js?v=13',
  'js/competitions/competitions.js?v=13',
  'js/shop/shop.js?v=13',
  'js/audio/audioSynth.js?v=13',
  'js/audio/voice.js?v=13',
  'js/ui/icons.js?v=13',
  'js/chao-model/attachments.js?v=13',
  'js/chao-model/loader.js?v=13',
  'js/scene/garden.js?v=13',
  'js/scene/raceScene.js?v=13',
  'js/scene/miniScene.js?v=13',
  'js/ui/uiOverlays.js?v=13',
  'js/app.js?v=13',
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

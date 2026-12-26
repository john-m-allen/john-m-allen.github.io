// Chao Play — Offline Service Worker (strictly versioned)
const CACHE_NAME = 'chao-garden-v24';
const APP_SCOPE = self.registration.scope;
const AUDIO_CACHE_IDLE_MS = 60000;
const audioBufferCache = new Map(); // url -> { buf, contentType, timer }

function releaseAudioBuffer(targetUrl) {
  if (targetUrl) {
    const resolved = (() => {
      try { return new URL(targetUrl, APP_SCOPE).href; } catch { return targetUrl; }
    })();
    for (const key of [targetUrl, resolved]) {
      const entry = audioBufferCache.get(key);
      if (entry) {
        if (entry.timer) clearTimeout(entry.timer);
        audioBufferCache.delete(key);
      }
    }
    return;
  }
  for (const [, entry] of audioBufferCache) {
    if (entry && entry.timer) clearTimeout(entry.timer);
  }
  audioBufferCache.clear();
}

function touchAudioBufferIdleTimer(audioKey) {
  const entry = audioBufferCache.get(audioKey);
  if (!entry) return;
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    releaseAudioBuffer(audioKey);
  }, AUDIO_CACHE_IDLE_MS);
}

self.addEventListener('message', (event) => {
  if (event && event.data && event.data.type === 'RELEASE_AUDIO_CACHE') {
    releaseAudioBuffer(event.data.url || null);
  }
});

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'styles.css?v=24',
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
  'public/items/animal_penguin.png',
  'public/items/animal_seal.png',
  'public/items/animal_bear.png',
  'public/items/animal_bunny.png',
  'public/items/animal_peacock.png',
  'public/items/animal_boar.png',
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
  'js/data/catalog.js?v=24',
  'js/storage/storage.js?v=24',
  'js/economy/economy.js?v=24',
  'js/learning-games/addition.js?v=24',
  'js/learning-games/trace-letter.js?v=24',
  'js/learning-games/puzzles.js?v=24',
  'js/help-wanted/helpWanted.js?v=24',
  'js/competitions/competitions.js?v=24',
  'js/shop/shop.js?v=24',
  'js/audio/audioSynth.js?v=24',
  'js/audio/voice.js?v=24',
  'js/ui/icons.js?v=24',
  'js/chao-model/attachments.js?v=24',
  'js/chao-model/loader.js?v=24',
  'js/scene/garden.js?v=24',
  'js/scene/raceScene.js?v=24',
  'js/scene/miniScene.js?v=24',
  'js/ui/uiOverlays.js?v=24',
  'js/app.js?v=24',
  '../../shared/save-tracker.js',
  '../../models/sonic-the-hedgehog/chao.glb',
].map((asset) => new URL(asset, APP_SCOPE).href);

const RACE_BGM_ASSET_URL = new URL('../../audio/chaorace.mp3', APP_SCOPE).href;
const OVERWORLD_BGM_ASSET_URL = new URL('../../audio/chao_garden_overworld.mp3', APP_SCOPE).href;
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
      // Non-atomic precache for large MP3 soundtracks so install never blocks/fails on flaky Wi-Fi
      cache.add(RACE_BGM_ASSET_URL).catch(() => {});
      cache.add(OVERWORLD_BGM_ASSET_URL).catch(() => {});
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

function getAudioBuffer(fullResponse, audioKey) {
  const existing = audioBufferCache.get(audioKey);
  if (existing && existing.buf) {
    touchAudioBufferIdleTimer(audioKey);
    return Promise.resolve({ buf: existing.buf, contentType: existing.contentType });
  }
  return fullResponse.clone().arrayBuffer().then((buf) => {
    const contentType = fullResponse.headers.get('Content-Type') || 'audio/mpeg';
    audioBufferCache.set(audioKey, { buf, contentType, timer: null });
    touchAudioBufferIdleTimer(audioKey);
    return { buf, contentType };
  });
}

function buildRangeResponse(fullResponse, rangeHeader, audioKey) {
  return getAudioBuffer(fullResponse, audioKey || fullResponse.url || RACE_BGM_ASSET_URL).then(({ buf, contentType }) => {
    const size = buf.byteLength;
    const m = /^bytes=(\d*)-(\d*)$/i.exec((rangeHeader || '').trim());
    if (!m) {
      return new Response(buf, {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(size),
        },
      });
    }
    const rawStart = m[1];
    const rawEnd = m[2];
    let start = 0;
    let end = size - 1;
    if (rawStart === '' && rawEnd !== '') {
      // Suffix range: bytes=-N
      const suffix = parseInt(rawEnd, 10);
      if (!Number.isFinite(suffix) || suffix <= 0 || size === 0) {
        return new Response(null, {
          status: 416,
          statusText: 'Range Not Satisfiable',
          headers: { 'Content-Range': 'bytes */' + size },
        });
      }
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else if (rawStart !== '' && rawEnd === '') {
      // Open-ended range: bytes=start-
      start = parseInt(rawStart, 10);
      end = size - 1;
    } else if (rawStart !== '' && rawEnd !== '') {
      start = parseInt(rawStart, 10);
      end = parseInt(rawEnd, 10);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || end < start) {
      return new Response(null, {
        status: 416,
        statusText: 'Range Not Satisfiable',
        headers: { 'Content-Range': 'bytes */' + size },
      });
    }
    end = Math.min(end, size - 1);
    const slice = buf.slice(start, end + 1);
    return new Response(slice, {
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': String(slice.byteLength),
      },
    });
  });
}

function makeFullRequestWithoutRange(request) {
  const headers = new Headers(request.headers);
  headers.delete('range');
  headers.delete('Range');
  const reqUrl = new URL(request.url);
  const accept = request.headers.get('accept') || '';
  const isHtmlNav = request.mode === 'navigate' || /text\/html/i.test(accept);
  const isVersioned = reqUrl.searchParams.has('v');
  const cacheMode = (isHtmlNav || !isVersioned) ? 'no-cache' : 'default';
  return new Request(request.url, {
    method: 'GET',
    headers: headers,
    mode: request.mode === 'navigate' ? 'same-origin' : request.mode,
    credentials: request.credentials,
    cache: cacheMode,
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isModelAsset = /\/models\/sonic-the-hedgehog\/[^/]+\.glb$/i.test(url.pathname);
  const isAudioAsset = /\/audio\/[^/]+\.mp3$/i.test(url.pathname) || /\/chaorace\.mp3$/i.test(url.pathname);
  if (!isModelAsset && !isAudioAsset && !url.href.startsWith(APP_SCOPE)) return;

  // Cache-first + HTTP 206 Range slicing for MP3 / chaorace.mp3 so offline playback & looping always work!
  if (isAudioAsset) {
    const rangeHeader = request.headers.get('range');
    const canonicalReq = new Request(url.href, { method: 'GET' });
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        let cachedFull = (await cache.match(canonicalReq)) || (await cache.match(url.href, { ignoreSearch: true }));
        if (!cachedFull) {
          try {
            const netRes = await fetch(makeFullRequestWithoutRange(request));
            if (netRes && netRes.ok && netRes.status === 200) {
              await cache.put(canonicalReq, netRes.clone());
              cachedFull = netRes;
            } else {
              return netRes;
            }
          } catch {
            return new Response('Offline', { status: 503, statusText: 'Offline' });
          }
        }
        if (rangeHeader) {
          return buildRangeResponse(cachedFull, rangeHeader, url.href);
        }
        return cachedFull;
      })
    );
    return;
  }

  // Network-first with clean cache fallback so new builds never get trapped stale!
  event.respondWith(
    fetch(makeFullRequestWithoutRange(request))
      .then((response) => {
        if (response && response.ok && response.status === 200) {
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

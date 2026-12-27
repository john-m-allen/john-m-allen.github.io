/* Shared per-game localStorage save tracker (zero-dependency, offline-first) */
(function (root) {
  'use strict';

  var META_KEY = 'games_hub_sync_meta_v1';
  var SYNC_PREFIX = 'games_hub_sync_';

  // Exact registry of all 9 hub games, their persisted localStorage keys, and low-priority prefs.
  var GAME_SAVE_REGISTRY = {
    'chao-play': {
      coreKeys: ['chaoGarden_save_v1'],
      prefKeys: [],
      embeddedTimestampKey: null,
    },
    'paw-patrol-adventure': {
      coreKeys: [],
      prefKeys: ['paw_adventure_muted'],
      embeddedTimestampKey: null,
    },
    'paw-patrol-vs-pokemon': {
      coreKeys: ['paw_vs_pokemon_save_v1'],
      prefKeys: [],
      embeddedTimestampKey: null,
    },
    'pokemon-park-3d': {
      coreKeys: [
        'pokemon_park_3d_box_v5',
        'pokemon_park_3d_box_v4',
        'pokemon_park_3d_balls_v5',
        'pokemon_park_3d_berries_v1',
        'pokemon_park_3d_world_v1',
        'pokemon_park_3d_buddy_v1',
        'pokemon_park_3d_shop_v1',
      ],
      prefKeys: [],
      embeddedTimestampKey: 'savedAt',
    },
    'pokemon-sleep-3d-campsite': {
      coreKeys: ['pokemon_sleep_3d_camp_v2'],
      prefKeys: [],
      embeddedTimestampKey: null,
    },
    'princess-house': {
      coreKeys: ['princess_house_save_v1'],
      prefKeys: ['princess_house_muted'],
      embeddedTimestampKey: 'updatedAt',
    },
    'princess-tea-party': {
      coreKeys: [],
      prefKeys: [],
      embeddedTimestampKey: null,
    },
    'pup-ice-cream-party': {
      coreKeys: ['pup_party_score'],
      prefKeys: [],
      embeddedTimestampKey: null,
    },
    'pup-treat-factory': {
      coreKeys: ['pup_treat_factory_save_v1'],
      prefKeys: ['pup_treat_factory_muted'],
      embeddedTimestampKey: 'lastSavedAt',
    },
    'sonic-gauntlet': {
      coreKeys: ['sonic_gauntlet_meta_v1'],
      prefKeys: [],
      embeddedTimestampKey: null,
    },
  };

  // Build reverse lookup: key -> { gameId, isPref }
  var KEY_TO_GAME = {};
  Object.keys(GAME_SAVE_REGISTRY).forEach(function (gameId) {
    var def = GAME_SAVE_REGISTRY[gameId];
    def.coreKeys.forEach(function (k) { KEY_TO_GAME[k] = { gameId: gameId, isPref: false }; });
    def.prefKeys.forEach(function (k) { KEY_TO_GAME[k] = { gameId: gameId, isPref: true }; });
  });

  function isIgnoredSyncKey(key) {
    return typeof key !== 'string' || key.indexOf(SYNC_PREFIX) === 0;
  }

  // Deterministic FNV-1a 32-bit hash over sorted key/value pairs.
  function computeHash(keysMap) {
    var keys = Object.keys(keysMap || {}).sort();
    var h = 0x811c9dc5;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = keysMap[k];
      if (v === null || v === undefined) continue;
      var s = k + '=' + String(v) + '\n';
      for (var j = 0; j < s.length; j++) {
        h ^= s.charCodeAt(j);
        h = Math.imul(h, 0x01000193);
      }
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function readGameCoreKeys(storage, gameId) {
    var def = GAME_SAVE_REGISTRY[gameId];
    var out = {};
    if (!def || !storage) return out;
    for (var i = 0; i < def.coreKeys.length; i++) {
      var k = def.coreKeys[i];
      try {
        var val = storage.getItem(k);
        if (val !== null && val !== undefined) out[k] = String(val);
      } catch (_err) {
        // Ignore storage read error
      }
    }
    return out;
  }

  function readEmbeddedTimestamp(keysMap, fieldName) {
    if (!fieldName || !keysMap) return 0;
    var best = 0;
    var keys = Object.keys(keysMap);
    for (var i = 0; i < keys.length; i++) {
      var raw = keysMap[keys[i]];
      if (!raw || raw.charAt(0) !== '{') continue;
      try {
        var parsed = JSON.parse(raw);
        var val = parsed && parsed[fieldName];
        if (typeof val === 'number' && isFinite(val) && val > best) {
          best = val;
        }
      } catch (_err) {
        // Ignore non-JSON values
      }
    }
    return best;
  }

  function loadMeta(storage, rawGetItem) {
    try {
      var raw = rawGetItem ? rawGetItem.call(storage, META_KEY) : storage.getItem(META_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_err) {
      return {};
    }
  }

  function saveMeta(storage, meta, rawSetItem) {
    try {
      var str = JSON.stringify(meta);
      if (rawSetItem) rawSetItem.call(storage, META_KEY, str);
      else storage.setItem(META_KEY, str);
    } catch (_err) {
      // Ignore quota or disabled storage errors
    }
  }

  function recordKeyChange(storage, key, rawGetItem, rawSetItem, nowMs) {
    if (isIgnoredSyncKey(key)) return null;
    var info = KEY_TO_GAME[key];
    // Low-priority prefs (e.g. mute flags) do NOT bump sync timestamp or hash.
    if (!info || info.isPref) return null;

    var gameId = info.gameId;
    var keysMap = readGameCoreKeys(storage, gameId);
    var hash = computeHash(keysMap);
    var meta = loadMeta(storage, rawGetItem);
    var prev = meta[gameId];
    if (prev && prev.hash === hash) return prev;

    var ts = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();
    var entry = { updatedAt: ts, hash: hash };
    meta[gameId] = entry;
    saveMeta(storage, meta, rawSetItem);
    return entry;
  }

  // Reconcile pre-existing saves already in localStorage that have no meta entry yet.
  function reconcileMeta(storage, rawGetItem, rawSetItem, nowMs) {
    var meta = loadMeta(storage, rawGetItem);
    var changed = false;
    var fallbackNow = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();

    Object.keys(GAME_SAVE_REGISTRY).forEach(function (gameId) {
      var def = GAME_SAVE_REGISTRY[gameId];
      var keysMap = readGameCoreKeys(storage, gameId);
      var hasData = Object.keys(keysMap).length > 0;
      var hash = computeHash(keysMap);
      var prev = meta[gameId];

      if (!hasData) {
        if (!prev) {
          meta[gameId] = { updatedAt: 0, hash: hash };
          changed = true;
        }
        return;
      }

      if (!prev || prev.hash !== hash) {
        var embeddedTs = readEmbeddedTimestamp(keysMap, def.embeddedTimestampKey);
        var updatedAt = embeddedTs > 0 ? embeddedTs : (prev && prev.updatedAt > 0 ? Math.max(prev.updatedAt, fallbackNow) : fallbackNow);
        meta[gameId] = { updatedAt: updatedAt, hash: hash };
        changed = true;
      }
    });

    if (changed) saveMeta(storage, meta, rawSetItem);
    return meta;
  }

  function installTracker(targetWindow) {
    var w = targetWindow || (typeof window !== 'undefined' ? window : null);
    if (!w || !w.Storage || !w.localStorage) return false;
    var proto = w.Storage.prototype;
    if (proto.__gamesHubSaveTrackerInstalled) return true;

    var rawGetItem = proto.getItem;
    var rawSetItem = proto.setItem;
    var rawRemoveItem = proto.removeItem;
    var localStore = w.localStorage;
    var isInternalWrite = false;

    proto.setItem = function (key, value) {
      var res = rawSetItem.call(this, key, value);
      if (!isInternalWrite && this === localStore && !isIgnoredSyncKey(key)) {
        try {
          isInternalWrite = true;
          recordKeyChange(localStore, String(key), rawGetItem, rawSetItem);
        } finally {
          isInternalWrite = false;
        }
      }
      return res;
    };

    proto.removeItem = function (key) {
      var res = rawRemoveItem.call(this, key);
      if (!isInternalWrite && this === localStore && !isIgnoredSyncKey(key)) {
        try {
          isInternalWrite = true;
          recordKeyChange(localStore, String(key), rawGetItem, rawSetItem);
        } finally {
          isInternalWrite = false;
        }
      }
      return res;
    };

    proto.__gamesHubSaveTrackerInstalled = true;
    proto.__gamesHubRawGetItem = rawGetItem;
    proto.__gamesHubRawSetItem = rawSetItem;
    proto.__gamesHubRawRemoveItem = rawRemoveItem;
    return true;
  }

  var api = {
    META_KEY: META_KEY,
    SYNC_PREFIX: SYNC_PREFIX,
    GAME_SAVE_REGISTRY: GAME_SAVE_REGISTRY,
    KEY_TO_GAME: KEY_TO_GAME,
    isIgnoredSyncKey: isIgnoredSyncKey,
    computeHash: computeHash,
    readGameCoreKeys: readGameCoreKeys,
    readEmbeddedTimestamp: readEmbeddedTimestamp,
    loadMeta: loadMeta,
    saveMeta: saveMeta,
    recordKeyChange: recordKeyChange,
    reconcileMeta: reconcileMeta,
    installTracker: installTracker,
  };

  if (typeof window !== 'undefined') {
    installTracker(window);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.GamesHubSaveTracker = api;
})(typeof window !== 'undefined' ? window : globalThis);

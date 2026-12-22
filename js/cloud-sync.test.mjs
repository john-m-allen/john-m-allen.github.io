import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function loadGlobals() {
  const ctx = { console, Math, Date, Number, String, Boolean, Array, Object, Set, JSON, RegExp, isFinite, URLSearchParams, Uint8Array };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../shared/save-tracker.js'), 'utf8'), ctx, { filename: 'save-tracker.js' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'cloud-sync.js'), 'utf8'), ctx, { filename: 'cloud-sync.js' });
  return { Tracker: ctx.GamesHubSaveTracker, CloudSync: ctx.GamesHubCloudSync };
}
const { Tracker, CloudSync } = loadGlobals();

function makeMemStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    dump() { return Object.fromEntries(map.entries()); },
  };
}

test('computeHash is deterministic and order-independent', () => {
  const h1 = CloudSync.computeHash({ a: '1', b: '2' });
  const h2 = CloudSync.computeHash({ b: '2', a: '1' });
  const h3 = CloudSync.computeHash({ a: '1', b: '3' });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('save-tracker ignores games_hub_sync_* and low-priority mute keys', () => {
  const store = makeMemStorage();
  assert.equal(Tracker.recordKeyChange(store, 'games_hub_sync_hint_v1', null, null, 1000), null);
  assert.equal(Tracker.recordKeyChange(store, 'paw_adventure_muted', null, null, 1000), null);
  assert.equal(Tracker.recordKeyChange(store, 'pup_treat_factory_muted', null, null, 1000), null);

  store.setItem('chaoGarden_save_v1', '{"gold":42}');
  const entry = Tracker.recordKeyChange(store, 'chaoGarden_save_v1', null, null, 5000);
  assert.ok(entry);
  assert.equal(entry.updatedAt, 5000);

  // Repeating identical value keeps prior timestamp
  const same = Tracker.recordKeyChange(store, 'chaoGarden_save_v1', null, null, 9999);
  assert.equal(same.updatedAt, 5000);
});

test('reconcileMeta prefers embedded savedAt/lastSavedAt timestamps', () => {
  const store = makeMemStorage({
    pokemon_park_3d_box_v5: JSON.stringify({ savedAt: 1234567, list: [] }),
    pup_treat_factory_save_v1: JSON.stringify({ lastSavedAt: 7654321, coins: 10 }),
    sonic_gauntlet_meta_v1: JSON.stringify({ rings: 50 }),
  });
  const meta = Tracker.reconcileMeta(store, null, null, 9999999);
  assert.equal(meta['pokemon-park-3d'].updatedAt, 1234567);
  assert.equal(meta['pup-treat-factory'].updatedAt, 7654321);
  assert.equal(meta['sonic-gauntlet'].updatedAt, 9999999);
  assert.equal(meta['princess-tea-party'].updatedAt, 0);
});

test('mergeEnvelopes performs per-game timestamp-wins merge cleanly', () => {
  const localEnv = {
    schemaVersion: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
    games: {
      'chao-play': { updatedAt: 2000, hash: CloudSync.computeHash({ chaoGarden_save_v1: '{"gold":99}' }), keys: { chaoGarden_save_v1: '{"gold":99}' } },
      'sonic-gauntlet': { updatedAt: 1000, hash: CloudSync.computeHash({ sonic_gauntlet_meta_v1: '{"r":1}' }), keys: { sonic_gauntlet_meta_v1: '{"r":1}' } },
    },
  };
  const remoteEnv = {
    schemaVersion: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
    games: {
      'chao-play': { updatedAt: 1500, hash: CloudSync.computeHash({ chaoGarden_save_v1: '{"gold":10}' }), keys: { chaoGarden_save_v1: '{"gold":10}' } },
      'sonic-gauntlet': { updatedAt: 3000, hash: CloudSync.computeHash({ sonic_gauntlet_meta_v1: '{"r":999}' }), keys: { sonic_gauntlet_meta_v1: '{"r":999}' } },
      'pup-ice-cream-party': { updatedAt: 2500, hash: CloudSync.computeHash({ pup_party_score: '7' }), keys: { pup_party_score: '7' } },
    },
  };

  const merged = CloudSync.mergeEnvelopes(localEnv, remoteEnv, 5000);
  assert.equal(merged.shouldUpload, true);
  assert.deepEqual(Array.from(merged.applyRemoteGameIds.sort()), ['pup-ice-cream-party', 'sonic-gauntlet']);
  assert.equal(merged.mergedEnvelope.games['chao-play'].keys.chaoGarden_save_v1, '{"gold":99}');
  assert.equal(merged.mergedEnvelope.games['sonic-gauntlet'].keys.sonic_gauntlet_meta_v1, '{"r":999}');
  assert.equal(merged.mergedEnvelope.games['pup-ice-cream-party'].keys.pup_party_score, '7');
});

test('isConfiguredClientId detects placeholder config', () => {
  assert.equal(CloudSync.isConfiguredClientId('REPLACE_WITH_YOUR_WEB_CLIENT_ID.apps.googleusercontent.com'), false);
  assert.equal(CloudSync.isConfiguredClientId('123456789-abcdef.apps.googleusercontent.com'), true);
});

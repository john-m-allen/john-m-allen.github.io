import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './rules.js';
import './upgradeIcons.js';

const {
  MODEL_CACHE_NAME,
  PUPS,
  FACTORY_UPGRADES,
  getPupById,
  createInitialState,
  getFactoryModifiersPure,
  getPupUpgradeCostPure,
  getPupStatsPure,
  computeTotalAutoTreatsPerSecPure,
  rollTreatTypePure,
  tapPupPure,
  buyPupUpgradePure,
  buyFactoryUpgradePure,
  stepFactorySimulationPure,
  computeOfflineEarningsPure,
  applyOfflineEarningsPure,
  serializeStatePure,
  deserializeStatePure,
  formatTreatCountPure,
  resolvePwaInstallUiState,
} = globalThis.PupFactoryRules;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(__dirname, '..');

test('all 6 pups exist, reference shared valid GLBs on disk, and have unique themed upgrades', () => {
  assert.equal(PUPS.length, 6);
  PUPS.forEach((pup) => {
    assert.ok(pup.upgrades.autoEat);
    assert.ok(pup.upgrades.fasterEat);
    assert.ok(pup.upgrades.multiBite);
    assert.ok(pup.upgrades.treatPower);

    const resolvedModelPath = path.resolve(gameRoot, pup.modelUrl);
    assert.ok(fs.existsSync(resolvedModelPath), `${pup.id} model exists at ${resolvedModelPath}`);
    const bytes = fs.statSync(resolvedModelPath).size;
    assert.ok(bytes > 1024 && bytes < 25 * 1024 * 1024, `${pup.id}.glb under 25MB GitHub limit`);
  });
});

test('tapping a pup earns treats, and pup upgrades reduce cooldown (-0.2s) & add bites at once (+1)', () => {
  const state = createInitialState(1000);
  const tap1 = tapPupPure(state, 'chase', () => 0.99);
  assert.equal(tap1.gained, 1);
  assert.equal(state.treats, 1);

  const chaseBefore = getPupStatsPure(state, 'chase');
  assert.equal(chaseBefore.eatIntervalSec, 2.2);
  assert.equal(chaseBefore.bitesPerEat, 1);

  state.treats = 1000;
  const speedBuy = buyPupUpgradePure(state, 'chase', 'fasterEat');
  const biteBuy = buyPupUpgradePure(state, 'chase', 'multiBite');
  assert.equal(speedBuy.ok, true);
  assert.equal(biteBuy.ok, true);

  const chaseAfter = getPupStatsPure(state, 'chase');
  assert.equal(chaseAfter.eatIntervalSec, 2.0); // 2.2 - 0.2 = 2.0s!
  assert.equal(chaseAfter.bitesPerEat, 2); // Eats 2 treats at once!

  const tap2 = tapPupPure(state, 'chase', () => 0.99);
  assert.equal(tap2.bites, 2);
  assert.equal(tap2.gained, 2);
});

test('factory has exactly 16 upgrades including 10% Red Pup Treat worth 5x, scaling from quick early to months-long late', () => {
  assert.equal(FACTORY_UPGRADES.length, 16);
  const redVat = FACTORY_UPGRADES.find((u) => u.id === 'red-treat-hopper');
  assert.ok(redVat);
  assert.equal(redVat.effect.redChanceAdd, 0.1);
  assert.equal(redVat.effect.redMult, 5);

  // Early upgrades are super fast; final upgrade reaches multi-trillion scale requiring months of gameplay
  assert.ok(FACTORY_UPGRADES[0].cost <= 20);
  const lastUpgrade = FACTORY_UPGRADES[FACTORY_UPGRADES.length - 1];
  assert.ok(lastUpgrade.cost >= 5e13, `Final factory upgrade (${lastUpgrade.cost}) scales to months-long progression`);

  // Also test high-level pup upgrade costs stretch past trillions
  const chaseLateCost = getPupUpgradeCostPure('chase', 'treatPower', 18);
  assert.ok(chaseLateCost >= 1e14, `Late pup rank scales into months (${chaseLateCost})`);

  // Verify Red Treat probability rolls 5x treat value properly
  const state = createInitialState(1000);
  state.treats = 500;
  const bought = buyFactoryUpgradePure(state, 'red-treat-hopper');
  assert.equal(bought.ok, true);
  const mods = getFactoryModifiersPure(state);
  assert.ok(Math.abs(mods.redChance - 0.1) < 1e-6);
  assert.equal(mods.redMult, 5);

  const rolledRed = rollTreatTypePure(mods, () => 0.05);
  assert.equal(rolledRed.kind, 'red');
  assert.equal(rolledRed.mult, 5);

  const tapRed = tapPupPure(state, 'chase', () => 0.05);
  assert.equal(tapRed.specialKind, 'red');
  assert.equal(tapRed.gained, 5);
});

test('auto-eat feeds pups automatically over simulation ticks and grants offline earnings only when auto-eat is unlocked', () => {
  const lockedState = createInitialState(1000);
  // No auto-eat unlocked -> zero offline earnings even after 10 hours!
  const noOffline = computeOfflineEarningsPure(lockedState, 36000);
  assert.equal(noOffline.earned, 0);
  assert.equal(noOffline.activeAutoPups, 0);

  // Unlock Chase Auto-Eat
  lockedState.treats = 25;
  const unlock = buyPupUpgradePure(lockedState, 'chase', 'autoEat');
  assert.equal(unlock.ok, true);

  // Active simulation ticks trigger auto-chomp events
  let chompEvents = 0;
  for (let i = 0; i < 60; i += 1) {
    const res = stepFactorySimulationPure(lockedState, 0.05, () => 0.99);
    chompEvents += res.events.length;
  }
  assert.ok(chompEvents >= 1, 'Auto-eat triggered automatic biting on the belt');
  assert.ok(lockedState.treats > 15, 'Treats increased while idling');

  // Offline earnings work accurately when auto-eat is unlocked
  const tpsInfo = computeTotalAutoTreatsPerSecPure(lockedState);
  assert.ok(tpsInfo.tps > 0);
  const offlineRes = applyOfflineEarningsPure(lockedState, 1000 + 3600 * 1000); // 1 hour offline
  assert.ok(offlineRes.earned > 1000, `1 hour offline with Chase earned ${offlineRes.earned} treats`);

  // Serialization round-trip preserves unlocked upgrades and bank
  const saved = serializeStatePure(lockedState, 9000);
  const loaded = deserializeStatePure(saved, 9000);
  assert.equal(loaded.treats, lockedState.treats);
  assert.equal(getPupStatsPure(loaded, 'chase').autoEatUnlocked, true);
});

test('number formatting and PWA manifest + offline SW precaching checks', () => {
  assert.equal(formatTreatCountPure(42), '42');
  assert.equal(formatTreatCountPure(1500), '1.5K');
  assert.equal(formatTreatCountPure(2500000), '2.5M');
  assert.equal(formatTreatCountPure(85000000000000), '85T');

  assert.equal(resolvePwaInstallUiState({ isStandalone: true, hasDeferredPrompt: true, isIOS: false }).visible, false);

  const manifest = JSON.parse(fs.readFileSync(path.join(gameRoot, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'fullscreen');
  assert.deepEqual(manifest.display_override, ['fullscreen', 'standalone']);
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(gameRoot, icon.src.replace(/^\.\//, ''))), `${icon.src} exists`);
  }
  assert.ok(fs.existsSync(path.join(gameRoot, 'public/apple-touch-icon.png')));

  const swText = fs.readFileSync(path.join(gameRoot, 'sw.js'), 'utf8');
  assert.ok(swText.includes(MODEL_CACHE_NAME), 'sw.js references MODEL_CACHE_NAME');
  assert.ok(swText.includes('upgradeIcons.js'), 'sw.js precaches upgradeIcons.js');
  for (const pup of PUPS) {
    assert.ok(swText.includes(`${pup.id}.glb`), `sw.js precaches ${pup.id}.glb`);
  }

  // Verify all 24 pup upgrades + 16 factory upgrades have unique SVG icons
  const iconsMod = globalThis.PupFactoryIcons;
  assert.ok(iconsMod);
  const seenSvgs = new Set();
  for (const pup of PUPS) {
    for (const key of Object.keys(pup.upgrades)) {
      const svg = iconsMod.getUpgradeIconSvg(`${pup.id}-${key}`);
      assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `SVG exists for ${pup.id}-${key}`);
      assert.equal(seenSvgs.has(svg), false, `Icon for ${pup.id}-${key} is unique`);
      seenSvgs.add(svg);
    }
  }
  for (const up of FACTORY_UPGRADES) {
    const svg = iconsMod.getUpgradeIconSvg(up.id);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `SVG exists for ${up.id}`);
    assert.equal(seenSvgs.has(svg), false, `Icon for ${up.id} is unique`);
    seenSvgs.add(svg);
  }
  assert.equal(seenSvgs.size, 40);
});

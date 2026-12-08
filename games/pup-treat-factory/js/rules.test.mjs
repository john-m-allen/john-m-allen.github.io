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
  HELPERS,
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
  buyHelperPure,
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
  assert.equal(chaseBefore.eatIntervalSec, 3.6);
  assert.equal(chaseBefore.bitesPerEat, 1);

  state.treats = 1000;
  const speedBuy = buyPupUpgradePure(state, 'chase', 'fasterEat');
  const biteBuy = buyPupUpgradePure(state, 'chase', 'multiBite');
  assert.equal(speedBuy.ok, true);
  assert.equal(biteBuy.ok, true);

  const chaseAfter = getPupStatsPure(state, 'chase');
  assert.equal(chaseAfter.eatIntervalSec, 3.4); // 3.6 - 0.2 = 3.4s!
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

  // Early upgrades are super fast (60% slower overall scaling); final upgrade reaches multi-trillion scale
  assert.ok(FACTORY_UPGRADES[0].cost <= 50);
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
  lockedState.treats = 40;
  const unlock = buyPupUpgradePure(lockedState, 'chase', 'autoEat');
  assert.equal(unlock.ok, true);

  // Active simulation ticks trigger auto-chomp events
  let chompEvents = 0;
  for (let i = 0; i < 60; i += 1) {
    const res = stepFactorySimulationPure(lockedState, 0.05, () => 0.99);
    chompEvents += res.events.length;
  }
  assert.ok(chompEvents >= 1, 'Auto-eat triggered automatic biting on the belt');
  assert.ok(lockedState.treats > 16, 'Treats increased while idling');

  // Offline earnings work accurately when auto-eat is unlocked
  const tpsInfo = computeTotalAutoTreatsPerSecPure(lockedState);
  assert.ok(tpsInfo.tps > 0);
  const offlineRes = applyOfflineEarningsPure(lockedState, 1000 + 3600 * 1000); // 1 hour offline
  assert.ok(offlineRes.earned >= 900, `1 hour offline with Chase earned ${offlineRes.earned} treats`);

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
  for (const h of HELPERS) {
    const fileName = path.basename(h.modelUrl);
    assert.ok(swText.includes(fileName), `sw.js precaches helper ${fileName}`);
  }

  // Verify lookout-slide replaced double-chute inside 16 factory upgrades
  assert.ok(FACTORY_UPGRADES.some((u) => u.id === 'lookout-slide'), 'lookout-slide upgrade exists');

  // Verify all 24 pup upgrades + 16 factory upgrades + 9 help wanted characters have unique SVG icons (49 total)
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
  for (const h of HELPERS) {
    const svg = iconsMod.getUpgradeIconSvg(`helper-${h.id}`);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `SVG exists for helper-${h.id}`);
    assert.equal(seenSvgs.has(svg), false, `Icon for helper-${h.id} is unique`);
    seenSvgs.add(svg);
  }
  assert.equal(seenSvgs.size, 49);
});

test('all 9 Help Wanted characters exist with valid GLBs, escalating costs, 80% scurry speeds & treat generation', () => {
  // Verify pup treatPower multipliers stay modest (1.1x Chase up to 1.3x Zuma)
  assert.equal(getPupStatsPure({ pupUpgrades: { chase: { treatPower: 1 } } }, 'chase').pupValueMult, 1.1);
  assert.equal(getPupStatsPure({ pupUpgrades: { zuma: { treatPower: 1 } } }, 'zuma').pupValueMult, 1.3);
  PUPS.forEach((p) => {
    const mult = Number(p.upgrades.treatPower.desc.match(/([\d.]+)x/)?.[1]);
    assert.ok(mult >= 1.1 && mult <= 1.3, `${p.id} treatPower (${mult}x) stays within 1.1x-1.3x`);
  });

  assert.equal(HELPERS.length, 9);
  for (let i = 0; i < HELPERS.length; i += 1) {
    const h = HELPERS[i];
    const glbPath = path.resolve(gameRoot, h.modelUrl);
    assert.ok(fs.existsSync(glbPath), `${h.id} GLB exists at ${glbPath}`);
    const bytes = fs.statSync(glbPath).size;
    assert.ok(bytes > 1024 && bytes < 25 * 1024 * 1024, `${h.id} GLB under 25MB limit`);
    assert.ok(h.scurrySpeed >= 5.0 && h.scurrySpeed <= 7.2, `${h.id} speed (${h.scurrySpeed}) scaled to 80%`);
    assert.ok(h.walkKind === 'humanoid' || h.walkKind === 'quadruped', `${h.id} has valid walkKind`);
    assert.ok(typeof h.modelFacingYaw === 'number', `${h.id} has modelFacingYaw`);
    if (i > 0) {
      assert.ok(h.cost > HELPERS[i - 1].cost, `Helper ${h.id} cost strictly increases`);
    }
  }

  const state = createInitialState(1000);
  state.treats = 650;
  const hire = buyHelperPure(state, 'robo_dog');
  assert.equal(hire.ok, true);
  assert.equal(state.helpersUnlocked.robo_dog, true);

  const tpsBefore = computeTotalAutoTreatsPerSecPure(state);
  assert.ok(tpsBefore.hiredHelpersCount === 1 && tpsBefore.tps >= 1.5);

  // Simulate scurrying left <-> right indefinitely & generating helper-chomp events
  let helperChomps = 0;
  const seenXs = [];
  for (let step = 0; step < 120; step += 1) {
    const res = stepFactorySimulationPure(state, 0.08, () => 0.99);
    seenXs.push(state.helperTimers.robo_dog.x);
    helperChomps += res.events.filter((e) => e.type === 'helper-chomp').length;
  }
  assert.ok(helperChomps >= 4, 'Scurrying helper triggered multiple treat consumption events');
  assert.ok(Math.max(...seenXs) > 8.5 && Math.min(...seenXs) < -8.5, 'Helper scurries across screen left to right');
  assert.ok(state.totalEatenCount >= helperChomps);
});

test('UI locks panel height and blocks pinch, gesture, double-tap, and wheel zoom across the entire game', () => {
  const html = fs.readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(gameRoot, 'styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(gameRoot, 'js/app.js'), 'utf8');
  const sceneJs = fs.readFileSync(path.join(gameRoot, 'js/factoryScene.js'), 'utf8');

  assert.ok(html.includes('minimum-scale=1.0') && html.includes('user-scalable=no'));
  assert.ok(css.includes('touch-action: none;'));
  assert.ok(css.includes('height: 176px;'));
  assert.ok(appJs.includes('ResizeObserver') && appJs.includes('gesturestart') && appJs.includes('dblclick'));
  assert.ok(sceneJs.includes('helpSignGroup.scale.setScalar(1)'));
});


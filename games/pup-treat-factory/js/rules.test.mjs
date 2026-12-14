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

    const resolvedModelPath = path.resolve(__dirname, "../../..", pup.modelUrl.replace(/^\//, ""));
    assert.ok(fs.existsSync(resolvedModelPath), `${pup.id} model exists at ${resolvedModelPath}`);
    const bytes = fs.statSync(resolvedModelPath).size;
    assert.ok(bytes > 1024 && bytes < 25 * 1024 * 1024, `${pup.id}.glb under 25MB GitHub limit`);

    const resolvedMightyPath = path.resolve(__dirname, "../../..", pup.mightyModelUrl.replace(/^\//, ""));
    assert.ok(fs.existsSync(resolvedMightyPath), `${pup.id} mighty model exists at ${resolvedMightyPath}`);
    const mightyBytes = fs.statSync(resolvedMightyPath).size;
    assert.ok(mightyBytes > 1024 && mightyBytes < 25 * 1024 * 1024, `${pup.id} mighty GLB under 25MB`);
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
    assert.ok(swText.includes(path.basename(pup.mightyModelUrl)), `sw.js precaches ${path.basename(pup.mightyModelUrl)}`);
  }
  for (const h of HELPERS) {
    const fileName = path.basename(h.modelUrl);
    assert.ok(swText.includes(fileName), `sw.js precaches helper ${fileName}`);
  }

  // Verify lookout-slide replaced double-chute inside 16 factory upgrades
  assert.ok(FACTORY_UPGRADES.some((u) => u.id === 'lookout-slide'), 'lookout-slide upgrade exists');

  // Verify all 30 pup upgrades + 16 factory upgrades + 9 help wanted characters have unique SVG icons (55 total)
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
  assert.equal(seenSvgs.size, 55);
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
    const glbPath = path.resolve(__dirname, "../../..", h.modelUrl.replace(/^\//, ""));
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

test('pups evaluate cute idle sitting pose, multi-phase eating curves, and grounded non-clipping jumbo paw cutter', () => {
  const { evaluatePupAnimationPosePure } = globalThis.PupFactoryRules;
  assert.equal(typeof evaluatePupAnimationPosePure, 'function');

  // Idle cute sitting pose
  const idleA = evaluatePupAnimationPosePure({ time: 0.4, eatElapsed: -1, autoEatUnlocked: false, seed: 0 });
  const idleB = evaluatePupAnimationPosePure({ time: 1.9, eatElapsed: -1, autoEatUnlocked: false, seed: 0 });
  assert.equal(idleA.eating, false);
  assert.equal(idleA.treatVisible, false);
  assert.notEqual(idleA.headTilt, idleB.headTilt, 'Idle pup gently tilts head');
  assert.notEqual(idleA.tailYaw, idleB.tailYaw, 'Idle pup wags tail');

  // Eating Stage 1: treat arcs into opening mouth & pup lunges forward
  const snatch = evaluatePupAnimationPosePure({ time: 2.0, eatElapsed: 0.095, autoEatUnlocked: false, seed: 0 });
  assert.equal(snatch.eating, true);
  assert.equal(snatch.treatVisible, true);
  assert.ok(snatch.jawOpen > 0.25, 'Mouth opens to snatch treat');
  assert.ok(snatch.headPitch > 0.15, 'Head lunges forward toward snack');

  // Eating Stage 2: chew "nom-nom-nom" with brow lift, tongue pop, and alternating happy paw taps
  const chew = evaluatePupAnimationPosePure({ time: 2.3, eatElapsed: 0.34, autoEatUnlocked: false, seed: 0 });
  assert.equal(chew.eating, true);
  assert.equal(chew.treatVisible, false);
  assert.ok(chew.jawOpen > 0.15, 'Jaw chews during nom-nom phase');
  assert.ok(chew.tonguePop > 0.02, 'Tongue animates happily');
  assert.ok(chew.browLift > 0.01, 'Brows lift excitedly');
  assert.ok(chew.pawTapL > 0.1 || chew.pawTapR > 0.1, 'Front paws tap happily while eating');

  // Stage 3 settles cleanly back to idle when duration completes
  const done = evaluatePupAnimationPosePure({ time: 2.7, eatElapsed: 0.68, autoEatUnlocked: false, seed: 0 });
  assert.equal(done.eating, false);
  assert.equal(done.treatVisible, false);

  // Verify grounded gantry Jumbo Paw Cutter and SkinnedMesh sit controller exist cleanly
  const sceneJs = fs.readFileSync(path.join(gameRoot, 'js/factoryScene.js'), 'utf8');
  const modelsJs = fs.readFileSync(path.join(gameRoot, 'js/pupModels.js'), 'utf8');
  assert.ok(sceneJs.includes('gantryBeam') && sceneJs.includes('pistonRod') && sceneJs.includes('stamperPlate'));
  assert.ok(modelsJs.includes('buildSittingAnimatedPupController') && modelsJs.includes('sitDeformPoint'));
});

test('cheapest-to-most-expensive upgrade curve from Chase Auto-Eat follows smooth exponential growth over ~6 months', () => {
  const {
    PUPS,
    FACTORY_UPGRADES,
    HELPERS,
    createInitialState,
    getPupUpgradeCostPure,
    computeTotalAutoTreatsPerSecPure,
    buyPupUpgradePure,
    buyFactoryUpgradePure,
    buyHelperPure,
  } = globalThis.PupFactoryRules;

  const state = createInitialState(0);
  state.pupUpgrades.chase.autoEat = 1;

  const pickCheapest = () => {
    const candidates = [];
    for (const p of PUPS) {
      for (const [k, sp] of Object.entries(p.upgrades)) {
        if (k === 'mighty' && (state.pupUpgrades[p.id].autoEat || 0) < 1) continue;
        const lv = state.pupUpgrades[p.id][k] || 0;
        if (lv < sp.maxLevel) {
          candidates.push({
            cat: 'pup',
            pupId: p.id,
            key: k,
            id: `${p.id}.${k}.${lv + 1}`,
            cost: getPupUpgradeCostPure(p.id, k, lv),
          });
        }
      }
    }
    for (const f of FACTORY_UPGRADES) {
      if (!state.factoryUnlocked[f.id]) {
        candidates.push({ cat: 'factory', facId: f.id, id: `fac.${f.id}`, cost: f.cost });
      }
    }
    for (const h of HELPERS) {
      if (!state.helpersUnlocked[h.id]) {
        candidates.push({ cat: 'helper', helperId: h.id, id: `help.${h.id}`, cost: h.cost });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
    return candidates[0] || null;
  };

  let cumSec = 0;
  let prevTps = computeTotalAutoTreatsPerSecPure(state).tps;
  const dts = [];
  while (true) {
    const next = pickCheapest();
    if (!next) break;
    const tpsBefore = computeTotalAutoTreatsPerSecPure(state).tps;
    assert.ok(tpsBefore > 0);
    const dtSec = next.cost / tpsBefore;
    cumSec += dtSec;
    dts.push(dtSec);

    state.treats = next.cost;
    if (next.cat === 'pup') buyPupUpgradePure(state, next.pupId, next.key);
    else if (next.cat === 'factory') buyFactoryUpgradePure(state, next.facId);
    else buyHelperPure(state, next.helperId);

    const tpsAfter = computeTotalAutoTreatsPerSecPure(state).tps;
    assert.ok(tpsAfter > prevTps, `TPS strictly increases after ${next.id}`);
    prevTps = tpsAfter;
  }

  assert.equal(dts.length, 403);
  const totalDays = cumSec / 86400;
  assert.ok(totalDays >= 165 && totalDays <= 195, `Total time (${totalDays.toFixed(1)}d) is ~6 months`);
  assert.ok(dts[0] >= 100 && dts[0] <= 150, `First upgrade ~2m (${dts[0]}s)`);
  assert.ok(dts[dts.length - 1] >= 2 * 86400 && dts[dts.length - 1] <= 5 * 86400, 'Final upgrade takes ~3.5 days');

  // Verify consistent smooth exponential step ratios (no sudden crashes or multi-year cliffs)
  for (let i = 1; i < dts.length; i += 1) {
    const ratio = dts[i] / dts[i - 1];
    assert.ok(ratio >= 0.95 && ratio <= 1.15, `Step #${i + 1} ratio (${ratio.toFixed(4)}) is smooth`);
  }
});

test('helpers stay timing-offset with up to 0.5s start variance, ordered shortest-to-tallest, and never stack', () => {
  const { HELPER_LANE_ORDER, MAX_HELPER_START_VARIANCE_SEC, getHelperById } = globalThis.PupFactoryRules;
  assert.equal(HELPER_LANE_ORDER.length, 9);
  assert.equal(MAX_HELPER_START_VARIANCE_SEC, 0.5);

  // Shortest quadrupeds in front, taller humanoids behind
  for (let i = 1; i < HELPER_LANE_ORDER.length; i += 1) {
    const prev = getHelperById(HELPER_LANE_ORDER[i - 1]);
    const curr = getHelperById(HELPER_LANE_ORDER[i]);
    assert.ok(prev.scale <= curr.scale, `${prev.id} (${prev.scale}) should not stand behind shorter ${curr.id} (${curr.scale})`);
  }

  const state = createInitialState(0);
  HELPERS.forEach((h) => {
    state.helpersUnlocked[h.id] = true;
  });

  // Initial x positions across all 9 helpers must be cleanly staggered
  const initXs = HELPERS.map((h) => state.helperTimers[h.id].x).sort((a, b) => a - b);
  for (let i = 1; i < initXs.length; i += 1) {
    assert.ok(initXs[i] - initXs[i - 1] >= 1.0, `Initial helpers spread evenly: gap=${(initXs[i] - initXs[i - 1]).toFixed(2)}`);
  }

  // Deterministic pseudo-random sequence in [0, 1) to exercise turnaround start variance
  let seed = 42;
  const seqRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const seenDelays = new Set();

  // Simulate 20 seconds: same-direction helpers stay cleanly spaced, adjacent Z lanes never cross centrally, & delays vary up to 0.5s
  for (let step = 0; step < 400; step += 1) {
    stepFactorySimulationPure(state, 0.05, seqRng);
    for (let i = 0; i < HELPER_LANE_ORDER.length; i += 1) {
      const a = state.helperTimers[HELPER_LANE_ORDER[i]];
      seenDelays.add(a.lastStartDelay);
      assert.ok(a.lastStartDelay >= 0 && a.lastStartDelay <= 0.5, 'Start delay stays within 0..0.5s');
      for (let j = i + 1; j < HELPER_LANE_ORDER.length; j += 1) {
        const b = state.helperTimers[HELPER_LANE_ORDER[j]];
        if (a.dir === b.dir && Math.abs(a.x) < 7.2 && Math.abs(b.x) < 7.2) {
          assert.ok(Math.abs(a.x - b.x) >= 1.6, `On-screen same-dir ${HELPER_LANE_ORDER[i]} & ${HELPER_LANE_ORDER[j]} stay >=1.6u apart (${Math.abs(a.x - b.x).toFixed(2)})`);
        }
        if (j - i === 1 && Math.abs(a.x) < 5.6 && Math.abs(b.x) < 5.6) {
          assert.ok(Math.abs(a.x - b.x) >= 0.8, `Adjacent Z lanes ${HELPER_LANE_ORDER[i]} & ${HELPER_LANE_ORDER[j]} never cross centrally`);
        }
      }
    }
  }
  assert.ok(seenDelays.size >= 15, `Turnaround start delays varied naturally (${seenDelays.size} distinct delays)`);
});

test('Snack Party triggers on 18 manual taps for 2x bonus & 1.8x speed, plus balloon, console, helper taps, and visual affordance helpers', () => {
  const {
    PARTY_TAP_TARGET,
    PARTY_DURATION_SEC,
    BALLOON_MAX_HITS,
    tapHelperPure,
    tapConsoleButtonPure,
    tapBalloonPure,
    getAffordableMenuSummaryPure,
    getUpgradeProgressFracPure,
  } = globalThis.PupFactoryRules;

  const state = createInitialState(0);
  assert.equal(state.partyCharge, 0);
  assert.equal(state.partyTimerSec, 0);

  // 17 taps build charge without triggering party
  for (let i = 0; i < PARTY_TAP_TARGET - 1; i += 1) {
    const r = tapPupPure(state, 'chase', () => 0.99);
    assert.equal(r.partyTriggered, false);
    assert.equal(r.gained, 1);
  }
  assert.equal(state.partyCharge, PARTY_TAP_TARGET - 1);

  // 18th tap triggers Snack Party!
  const triggerRes = tapPupPure(state, 'chase', () => 0.99);
  assert.equal(triggerRes.partyTriggered, true);
  assert.equal(triggerRes.partyActive, true);
  assert.equal(state.partyCharge, 0);
  assert.equal(state.partyTimerSec, PARTY_DURATION_SEC);

  // Tapping during Snack Party grants 2x treats & sparkles
  const partyTap = tapPupPure(state, 'chase', () => 0.99);
  assert.equal(partyTap.gained, 2);
  assert.equal(partyTap.specialKind, 'gold');

  // Floating balloon spawns after 12s of simulation (also lets party timer count down)
  for (let i = 0; i < 130; i += 1) {
    stepFactorySimulationPure(state, 0.1, () => 0.5);
  }
  assert.equal(state.partyTimerSec, 0, 'Party expires cleanly after 10s');
  assert.equal(state.bonusBalloon.active, true, 'Bonus balloon spawns after initial delay');

  // Enable Chase auto-eat so auto-collect rate > 0, then verify balloon awards 0 before pop and 30s auto-collect on pop
  state.pupUpgrades.chase.autoEat = 1;
  const autoTps = computeTotalAutoTreatsPerSecPure(state).tps;
  const expected30s = Math.round(autoTps * 30);
  const beforeHit1 = state.treats;

  const hit1 = tapBalloonPure(state, () => 0.5);
  const hit2 = tapBalloonPure(state, () => 0.5);
  assert.equal(hit1.ok && !hit1.popped && hit1.gained === 0, true);
  assert.equal(hit2.ok && !hit2.popped && hit2.hits === 2 && hit2.gained === 0, true);
  assert.equal(state.treats, beforeHit1, 'Non-pop balloon taps award 0 points');

  const hit3 = tapBalloonPure(state, () => 0.5);
  assert.equal(hit3.ok && hit3.popped && hit3.hits === BALLOON_MAX_HITS, true);
  assert.equal(hit3.gained, expected30s, 'Balloon pop awards exact 30s of auto-collect value');
  assert.equal(state.treats, beforeHit1 + expected30s);
  assert.equal(state.bonusBalloon.active, false);
  assert.ok(state.bonusBalloon.respawnTimer >= 24 && state.bonusBalloon.respawnTimer <= 34);

  // Console button musical tap gives 0 points
  const beforeConsole = state.treats;
  const noteRes = tapConsoleButtonPure(state, 4);
  assert.equal(noteRes.ok, true);
  assert.equal(noteRes.gained, 0);
  assert.equal(state.treats, beforeConsole);

  // Locked helper cannot be tapped, hired helper tap plays silly animation with 0 points
  assert.equal(tapHelperPure(state, 'robo_dog').ok, false);
  state.helpersUnlocked.robo_dog = true;
  const beforeHelperTap = state.treats;
  const helpTap = tapHelperPure(state, 'robo_dog');
  assert.equal(helpTap.ok, true);
  assert.equal(helpTap.gained, 0);
  assert.equal(state.treats, beforeHelperTap);

  // Affordable summary & progress fraction helpers work accurately
  const affState = createInitialState(0);
  affState.treats = 21;
  assert.equal(getUpgradeProgressFracPure(21, 42), 0.5);
  const lowAff = getAffordableMenuSummaryPure(affState);
  assert.equal(lowAff.pupsAny, false);
  assert.equal(lowAff.factoryAny, false);

  affState.treats = 40;
  const midAff = getAffordableMenuSummaryPure(affState);
  assert.equal(midAff.pupMap.chase, true);
  assert.equal(midAff.factoryAny, true);
  assert.equal(midAff.helpersAny, false);

  affState.treats = 700;
  assert.equal(getAffordableMenuSummaryPure(affState).helpersAny, true);
});

test('online simulation and offline progress map 1:1 across early, mid, late tiers, Snack Party, and fractional seconds', () => {
  const {
    createInitialState,
    computeTotalAutoTreatsPerSecPure,
    stepFactorySimulationPure,
    computeOfflineEarningsPure,
    applyOfflineEarningsPure,
    serializeStatePure,
    deserializeStatePure,
  } = globalThis.PupFactoryRules;

  const scenarios = [
    {
      name: 'early chase autoEat only',
      setup: (s) => {
        s.pupUpgrades.chase.autoEat = 1;
      },
      durationSec: 3600,
    },
    {
      name: 'mid game pups + helpers + RedBerry Vat',
      setup: (s) => {
        s.pupUpgrades.chase.autoEat = 1;
        s.pupUpgrades.chase.fasterEat = 3;
        s.pupUpgrades.chase.multiBite = 2;
        s.pupUpgrades.marshall.autoEat = 1;
        s.factoryUnlocked['warm-ovens'] = true;
        s.factoryUnlocked['butter-mixer'] = true;
        s.factoryUnlocked['red-treat-hopper'] = true;
        s.helpersUnlocked.robo_dog = true;
        s.helpersUnlocked.cali = true;
      },
      durationSec: 1800,
    },
    {
      name: 'late game heavy exponential damping (tps / rawSum < 0.1)',
      setup: (s) => {
        PUPS.forEach((p) => {
          s.pupUpgrades[p.id].autoEat = 1;
          s.pupUpgrades[p.id].fasterEat = 10;
          s.pupUpgrades[p.id].multiBite = 10;
          s.pupUpgrades[p.id].treatPower = 10;
        });
        FACTORY_UPGRADES.slice(0, 12).forEach((u) => {
          s.factoryUnlocked[u.id] = true;
        });
        HELPERS.forEach((h) => {
          s.helpersUnlocked[h.id] = true;
        });
      },
      durationSec: 1200,
    },
  ];

  for (const sc of scenarios) {
    const onlineState = createInitialState(0);
    const offlineState = createInitialState(0);
    sc.setup(onlineState);
    sc.setup(offlineState);

    const tpsInfo = computeTotalAutoTreatsPerSecPure(onlineState);
    assert.ok(tpsInfo.tps > 0, `${sc.name} has positive TPS`);

    // Step online simulation at 0.05s ticks across entire duration
    const steps = Math.round(sc.durationSec / 0.05);
    for (let i = 0; i < steps; i += 1) {
      stepFactorySimulationPure(onlineState, 0.05, () => 0.99);
    }
    const onlineExact = onlineState.treats + (onlineState.treatFraction || 0);

    // Compute exact offline earnings over same duration
    const offlineCalc = applyOfflineEarningsPure(offlineState, sc.durationSec * 1000);
    const offlineExact = offlineCalc.earned + (offlineState.treatFraction || 0);

    const relDiff = Math.abs(onlineExact - offlineExact) / Math.max(1, offlineExact);
    assert.ok(
      relDiff < 0.015,
      `${sc.name}: online (${onlineExact.toFixed(2)}) vs offline (${offlineExact.toFixed(2)}) drifted ${(relDiff * 100).toFixed(3)}%`
    );
  }

  // Verify Snack Party 2x window + sub-2s intervals map 1:1 across serialize/deserialize
  const partyOnline = createInitialState(1000);
  partyOnline.pupUpgrades.chase.autoEat = 1;
  partyOnline.factoryUnlocked['warm-ovens'] = true;
  partyOnline.helpersUnlocked.robo_dog = true;
  partyOnline.partyTimerSec = 6;

  const partySavedRaw = serializeStatePure(partyOnline, 1000);
  const partyOffline = deserializeStatePure(partySavedRaw, 1000);
  assert.equal(partyOffline.partyTimerSec, 6);

  // Run 10s online (6s at 2x + 4s at 1x = 16s equivalent) vs 10s offline
  for (let i = 0; i < 200; i += 1) {
    stepFactorySimulationPure(partyOnline, 0.05, () => 0.99);
  }
  const offPartyCalc = applyOfflineEarningsPure(partyOffline, 1000 + 10000);
  assert.equal(partyOffline.partyTimerSec, 0);
  const tpsParty = computeTotalAutoTreatsPerSecPure(partyOffline).tps;
  assert.ok(Math.abs(offPartyCalc.exactEarned - tpsParty * 16) < 1e-9, 'Offline accounts for remaining 2x Snack Party time 1:1');
  const partyOnlineTotal = partyOnline.treats + (partyOnline.treatFraction || 0);
  assert.ok(
    Math.abs(partyOnlineTotal - (offPartyCalc.earned + partyOffline.treatFraction)) <= 2.5,
    `Snack Party 10s online (${partyOnlineTotal.toFixed(2)}) aligns with offline (${(offPartyCalc.earned + partyOffline.treatFraction).toFixed(2)})`
  );

  // Verify repeated short 1.2s offline pulses never lose fractional treats (10 x 1.2s = 12s exact)
  const shortOff = createInitialState(0);
  shortOff.pupUpgrades.chase.autoEat = 1; // 1 / 3.6s = 0.27778/s -> 12s = 3.333 treats
  let tNow = 0;
  for (let i = 0; i < 10; i += 1) {
    tNow += 1200;
    applyOfflineEarningsPure(shortOff, tNow);
  }
  assert.equal(shortOff.treats, 3, 'Sub-2s offline pulses accumulate fractionally without dropping treats');
  assert.ok(shortOff.treatFraction > 0.3 && shortOff.treatFraction < 0.4);
});

test('all index.html assets, manifest icons, and GLBs match sw.js offline precache verbatim and exist on disk', () => {
  const html = fs.readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(gameRoot, 'sw.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(gameRoot, 'manifest.webmanifest'), 'utf8'));

  assert.ok(manifest.short_name.length <= 12, `short_name "${manifest.short_name}" <= 12 chars`);

  const refs = new Set();
  const attrRegex = /\b(?:src|href)="\.\/([^"]+)"/g;
  let m;
  while ((m = attrRegex.exec(html)) !== null) {
    refs.add(m[1]);
  }
  for (const icon of manifest.icons) {
    refs.add(icon.src.replace(/^\.\//, ''));
  }

  for (const ref of refs) {
    assert.ok(sw.includes(`'${ref}'`), `sw.js PRECACHE_ASSETS includes '${ref}' verbatim`);
    const diskPath = path.join(gameRoot, ref.split('?')[0]);
    assert.ok(fs.existsSync(diskPath), `Asset exists on disk: ${diskPath}`);
  }

  // Verify external/CDN URLs are never referenced in index.html or JS runtime
  assert.ok(!/https?:\/\/fonts\.googleapis|cdn\.|unpkg\.com|jsdelivr\.net/i.test(html));
});

test('hold-to-feed triggers continuous chomps after hold threshold and isolates pointer release', () => {
  const {
    HOLD_INITIAL_DELAY_SEC,
    HOLD_REPEAT_INTERVAL_SEC,
    createHoldFeedStatePure,
    startHoldFeedPure,
    stopHoldFeedPure,
    stepHoldFeedPure,
  } = globalThis.PupFactoryRules;

  const hold = createHoldFeedStatePure();
  assert.equal(stepHoldFeedPure(hold, 0.2).triggers, 0);

  startHoldFeedPure(hold, 'chase', 11);
  // Before 0.28s delay finishes, no hold repeats trigger yet
  assert.equal(stepHoldFeedPure(hold, HOLD_INITIAL_DELAY_SEC - 0.05).triggers, 0);
  // Crossing 0.28s fires the first continuous repeat
  const firstCross = stepHoldFeedPure(hold, 0.06);
  assert.equal(firstCross.triggers, 1);
  assert.equal(firstCross.activePupId, 'chase');

  // Holding another 0.48s (~3 intervals of 0.16s) fires 3 more rapid chomps
  let repeatCount = 0;
  for (let i = 0; i < 12; i += 1) {
    repeatCount += stepHoldFeedPure(hold, HOLD_REPEAT_INTERVAL_SEC / 4).triggers;
  }
  assert.equal(repeatCount, 3);

  // Unrelated pointer release does NOT cancel active pointer 11
  assert.equal(stopHoldFeedPure(hold, 99), false);
  assert.equal(hold.activePupId, 'chase');

  // Releasing pointer 11 cleanly stops hold feeding
  assert.equal(stopHoldFeedPure(hold, 11), true);
  assert.equal(hold.activePupId, null);
  assert.equal(stepHoldFeedPure(hold, 0.25).triggers, 0);
});

test('idle pup reactions wait for quiet time, award 0 treats, and drive yawn/giggle/hum poses', () => {
  const {
    IDLE_QUIET_AFTER_TAP_SEC,
    createIdleReactionStatePure,
    stepIdleReactionSchedulerPure,
    evaluatePupAnimationPosePure,
  } = globalThis.PupFactoryRules;

  const idleState = createIdleReactionStatePure(() => 0);
  assert.ok(idleState.nextWaitSec >= 5.5 && idleState.nextWaitSec <= 10.5);

  // Blocked while holding / modal open or too soon after tap
  assert.equal(stepIdleReactionSchedulerPure(idleState, 0.25, IDLE_QUIET_AFTER_TAP_SEC - 0.5, false, () => 0.1), null);
  assert.equal(stepIdleReactionSchedulerPure(idleState, 0.25, IDLE_QUIET_AFTER_TAP_SEC + 2, true, () => 0.1), null);
  assert.equal(idleState.timerSec, 0);

  // Step until reaction fires deterministically
  let emitted = null;
  for (let i = 0; i < 30 && !emitted; i += 1) {
    emitted = stepIdleReactionSchedulerPure(idleState, 0.25, 6.0, false, () => 0.2);
  }
  assert.ok(emitted !== null, 'Idle reaction emitted after quiet window');
  assert.equal(emitted.gained, 0, 'Idle reactions give zero points');
  assert.ok(['yawn', 'giggle', 'hum'].includes(emitted.kind));

  // Verify idle reaction poses deform head/jaw distinctly when idle, and yield while eating
  const baseIdle = evaluatePupAnimationPosePure({ time: 2.0, eatElapsed: -1 });
  const yawnPose = evaluatePupAnimationPosePure({
    time: 2.0,
    eatElapsed: -1,
    idleReactionKind: 'yawn',
    idleReactionElapsed: 0.65,
  });
  const gigglePose = evaluatePupAnimationPosePure({
    time: 2.0,
    eatElapsed: -1,
    idleReactionKind: 'giggle',
    idleReactionElapsed: 0.35,
  });
  const humPose = evaluatePupAnimationPosePure({
    time: 2.0,
    eatElapsed: -1,
    idleReactionKind: 'hum',
    idleReactionElapsed: 0.4,
  });
  const eatingPose = evaluatePupAnimationPosePure({
    time: 2.0,
    eatElapsed: 0.2,
    idleReactionKind: 'yawn',
    idleReactionElapsed: 0.65,
  });

  assert.equal(yawnPose.idleReacting, true);
  assert.ok(yawnPose.jawOpen > baseIdle.jawOpen + 0.35, 'Yawn opens jaw wide');
  assert.equal(gigglePose.idleReacting, true);
  assert.ok(gigglePose.torsoBounceY > baseIdle.torsoBounceY + 0.01, 'Giggle adds playful bounce');
  assert.equal(humPose.idleReacting, true);
  assert.notEqual(humPose.headTilt, baseIdle.headTilt, 'Hum gently sways head');
  assert.equal(eatingPose.eating, true);
  assert.equal(eatingPose.idleReacting, false, 'Active chomp overrides idle reaction');
});

test('Mighty Pup end-game upgrades require Auto-Eat, grant 2x pup power, persist cleanly, and fix Mighty Skye scale', () => {
  const { computeGlbNormalizeScalePure } = globalThis.PupFactoryRules;
  const st = createInitialState(1000);
  st.treats = 1e16;

  // Mighty requires autoEat first
  const lockedRes = buyPupUpgradePure(st, 'skye', 'mighty');
  assert.equal(lockedRes.ok, false);
  assert.equal(lockedRes.reason, 'requires-auto-eat');

  // Unlock Auto-Eat then upgrade to Mighty Skye
  assert.equal(buyPupUpgradePure(st, 'skye', 'autoEat').ok, true);
  const beforeStats = getPupStatsPure(st, 'skye');
  const beforeTap = tapPupPure(st, 'skye', () => 0.99);
  assert.equal(beforeStats.mightyUnlocked, false);

  const mightyRes = buyPupUpgradePure(st, 'skye', 'mighty');
  assert.equal(mightyRes.ok, true);
  const afterStats = getPupStatsPure(st, 'skye');
  assert.equal(afterStats.mightyUnlocked, true);
  assert.equal(afterStats.pupValueMult, beforeStats.pupValueMult * 2);

  const afterTap = tapPupPure(st, 'skye', () => 0.99);
  assert.equal(afterTap.gained, beforeTap.gained * 2);

  // Serialization round-trip preserves mightyUnlocked
  const reloaded = deserializeStatePure(serializeStatePure(st, 2000), 2000);
  assert.equal(getPupStatsPure(reloaded, 'skye').mightyUnlocked, true);

  // Mighty Skye scale normalization fixes wide wingspan bounding box ([8.351, 7.881, 6.393])
  const skyePup = getPupById('skye');
  const oldScale = computeGlbNormalizeScalePure({ x: 8.351, y: 7.881, z: 6.393 }, skyePup.scale);
  const mightyScale = computeGlbNormalizeScalePure(
    { x: 8.351, y: 7.881, z: 6.393 },
    skyePup.scale,
    { useHeight: true, scaleMult: skyePup.mightyScaleMult }
  );
  assert.ok(mightyScale >= oldScale * 2.3, `Mighty Skye scale (${mightyScale.toFixed(3)}) must boost >2.3x over old (${oldScale.toFixed(3)})`);
});









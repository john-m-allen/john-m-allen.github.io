import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './rules.js';

const {
  PUPS,
  LEVELS,
  getPupById,
  getLevelById,
  createSimulationState,
  stepSimulation,
  matchGlbPupSubtreeNamePure,
  computeGlbNormalizeScalePure,
  resolvePwaInstallUiState,
  shouldRequestAndroidImmersiveFullscreenPure,
} = globalThis.PawAdventureRules;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(__dirname, '..');

test('all 6 pups have distinct sizes and specialized mechanics', () => {
  assert.equal(PUPS.length, 6);
  const chase = getPupById('chase');
  const marshall = getPupById('marshall');
  const skye = getPupById('skye');
  const rubble = getPupById('rubble');
  const zuma = getPupById('zuma');

  // Skye is smaller; Rubble is larger
  assert.ok(skye.scale < chase.scale);
  assert.ok(rubble.scale > chase.scale);

  // Chase is fastest; Marshall jumps highest
  assert.ok(chase.walkSpeed > marshall.walkSpeed);
  assert.ok(chase.walkSpeed > rubble.walkSpeed);
  assert.ok(marshall.jumpVel > chase.jumpVel);
  assert.ok(marshall.jumpVel > skye.jumpVel);

  // Skye glides gently (lower gravity); Rubble takes least stumble impact
  assert.ok(skye.gravityScale < chase.gravityScale);
  assert.ok(rubble.hitDuration < chase.hitDuration);
  assert.ok(rubble.hitSlowFactor > chase.hitSlowFactor);
  assert.ok(rubble.knockbackMult < chase.knockbackMult);

  // Zuma splashes cleanly through water hazards
  assert.equal(zuma.waterImmunity, true);
});

test('all 4 requested themed worlds exist with platforms, hazards, enemies, and finish', () => {
  assert.deepEqual(
    LEVELS.map((l) => l.id),
    ['adventure-bay', 'the-city', 'dino-island', 'pirate-ship']
  );
  LEVELS.forEach((lvl) => {
    assert.ok(lvl.platforms.length >= 4);
    assert.ok(lvl.obstacles.length >= 5);
    assert.ok(lvl.obstacles.some((o) => Boolean(o.attachedTop)), `${lvl.id} includes attached top hazard`);
    assert.ok(lvl.enemies.length >= 3);
    assert.ok(lvl.treats.length >= 6);
    assert.ok(lvl.finishX > 3500);
  });
});

test('pup auto-walks continuously and Marshall jumps higher than Chase', () => {
  const chaseSim = createSimulationState('chase', 'adventure-bay');
  const marshallSim = createSimulationState('marshall', 'adventure-bay');

  // Auto-walk advances forward without any jump input
  for (let i = 0; i < 15; i += 1) {
    stepSimulation(chaseSim, 0.03);
    stepSimulation(marshallSim, 0.03);
  }
  assert.ok(chaseSim.x > marshallSim.x, 'Chase auto-walks faster than Marshall');

  // Compare peak jump heights
  stepSimulation(chaseSim, 0.016, { jumpPressed: true });
  stepSimulation(marshallSim, 0.016, { jumpPressed: true });
  let chasePeak = 0;
  let marshallPeak = 0;
  for (let i = 0; i < 40; i += 1) {
    stepSimulation(chaseSim, 0.03);
    stepSimulation(marshallSim, 0.03);
    chasePeak = Math.max(chasePeak, chaseSim.y);
    marshallPeak = Math.max(marshallPeak, marshallSim.y);
  }
  assert.ok(marshallPeak > chasePeak + 25, 'Marshall jumps noticeably higher than Chase');
});

test('falling into a pit immediately respawns pup right on safe ground where they fell from', () => {
  const sim = createSimulationState('skye', 'adventure-bay');
  // Walk slightly onto safe ground first, then move over the first gap (x ~ 965)
  for (let i = 0; i < 20; i += 1) {
    stepSimulation(sim, 0.03);
  }
  const recordedSafeX = sim.safeX;
  assert.ok(recordedSafeX > 90);

  // Move right into pit past first platform (end = 900)
  sim.x = 950;
  sim.y = -20;
  sim.onGround = false;

  let respawnEvent = null;
  for (let i = 0; i < 40; i += 1) {
    const res = stepSimulation(sim, 0.03);
    const ev = res.events.find((e) => e.type === 'respawn');
    if (ev) {
      respawnEvent = ev;
      break;
    }
  }
  assert.ok(respawnEvent, 'Expected instant respawn event when falling below pit threshold');
  assert.equal(sim.respawnCount, 1);
  assert.ok(Math.abs(sim.x - recordedSafeX) < 30, 'Respawns near last safe ground before pit');
  assert.ok(sim.y >= 0, 'Respawns above safe ground surface');
});

test('Rubble is affected noticeably less by attacks/obstacles than other pups', () => {
  const level = getLevelById('adventure-bay');
  const firstObs = level.obstacles[0];

  const chaseSim = createSimulationState('chase', 'adventure-bay');
  chaseSim.x = firstObs.x - 10;
  const chaseRes = stepSimulation(chaseSim, 0.016);
  const chaseBump = chaseRes.events.find((e) => e.type === 'bump');

  const rubbleSim = createSimulationState('rubble', 'adventure-bay');
  rubbleSim.x = firstObs.x - 10;
  const rubbleRes = stepSimulation(rubbleSim, 0.016);
  const rubbleBump = rubbleRes.events.find((e) => e.type === 'bump');

  assert.ok(chaseBump && rubbleBump);
  stepSimulation(chaseSim, 0.016);
  stepSimulation(rubbleSim, 0.016);
  assert.ok(rubbleSim.stumbleTimer < chaseSim.stumbleTimer * 0.5);
  assert.ok(rubbleSim.vx > chaseSim.vx, 'Rubble keeps more forward speed after bumping');
  assert.ok(rubbleSim.vy < chaseSim.vy, 'Rubble gets knocked back less vertically');
});

test('reaching finishX triggers Save the Day completion', () => {
  const sim = createSimulationState('chase', 'adventure-bay');
  const level = getLevelById('adventure-bay');
  sim.x = level.finishX - 4;
  const res = stepSimulation(sim, 0.03);
  assert.equal(sim.finished, true);
  assert.ok(res.events.some((e) => e.type === 'finish'));
});

test('GLB node name matcher and normalize scale support Paw Patrol character pack', () => {
  assert.equal(matchGlbPupSubtreeNamePure('PAW_Chase_Mesh'), 'chase');
  assert.equal(matchGlbPupSubtreeNamePure('skye_armature'), 'skye');
  assert.equal(matchGlbPupSubtreeNamePure('Marshall_Dog'), 'marshall');
  assert.equal(matchGlbPupSubtreeNamePure('Rubble01'), 'rubble');
  assert.equal(matchGlbPupSubtreeNamePure('Rocky_Pack'), 'rocky');
  assert.equal(matchGlbPupSubtreeNamePure('zuma_water'), 'zuma');
  assert.equal(matchGlbPupSubtreeNamePure('CameraLight'), null);

  const skyeScale = computeGlbNormalizeScalePure({ x: 1, y: 2, z: 1 }, 0.8);
  const rubbleScale = computeGlbNormalizeScalePure({ x: 1, y: 2, z: 1 }, 1.14);
  assert.ok(skyeScale < rubbleScale);
});

test('Paw Patrol Adventure PWA manifest, icons, offline SW, and Android fullscreen helpers are valid', () => {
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
  assert.ok(fs.existsSync(path.join(gameRoot, 'models/.gitkeep')));

  const swText = fs.readFileSync(path.join(gameRoot, 'sw.js'), 'utf8');
  assert.match(swText, /Paw%20Patrol%20character%20pack\.glb/);
  assert.match(swText, /Promise\.allSettled/);

  assert.equal(resolvePwaInstallUiState({ isStandalone: true, hasDeferredPrompt: false, isIOS: false }).visible, false);
  assert.equal(
    shouldRequestAndroidImmersiveFullscreenPure({
      isAndroid: true,
      isPwaSession: true,
      isFullscreenActive: false,
      hasFullscreenApi: true,
      userActivationActive: true,
    }),
    true
  );
  assert.equal(
    shouldRequestAndroidImmersiveFullscreenPure({
      isAndroid: true,
      isPwaSession: false,
      isFullscreenActive: false,
      hasFullscreenApi: true,
      userActivationActive: true,
    }),
    false
  );
});

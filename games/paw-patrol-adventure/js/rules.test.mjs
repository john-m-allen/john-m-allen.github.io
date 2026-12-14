import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './rules.js';

const {
  MODEL_CACHE_NAME,
  SAFE_RUNWAY_SECONDS,
  MAX_PUP_WALK_SPEED,
  SAFE_RUNWAY_DISTANCE,
  TARGET_AHEAD_WORLD,
  CAMERA_ANCHOR_X_FRAC,
  PUPS,
  LEVELS,
  getPupById,
  getPupModelUrl,
  getLevelById,
  computeCameraZoomPure,
  getPlatformSurfaceY,
  createSimulationState,
  stepSimulation,
  resolvePitRespawnPointPure,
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

  assert.ok(skye.scale < chase.scale);
  assert.ok(rubble.scale > chase.scale);

  assert.ok(chase.walkSpeed > marshall.walkSpeed);
  assert.ok(chase.walkSpeed > rubble.walkSpeed);
  assert.ok(marshall.jumpVel > chase.jumpVel);
  assert.ok(marshall.jumpVel > skye.jumpVel);

  assert.ok(skye.gravityScale < chase.gravityScale);
  assert.ok(rubble.hitDuration < chase.hitDuration);
  assert.ok(rubble.hitSlowFactor > chase.hitSlowFactor);
  assert.ok(rubble.knockbackMult < chase.knockbackMult);

  assert.equal(zuma.waterImmunity, true);
});

test('all 4 levels are 10x longer, feature walkable landmarks, and guarantee >= 2s runway before hazards and pits', () => {
  assert.deepEqual(
    LEVELS.map((l) => l.id),
    ['adventure-bay', 'the-city', 'dino-island', 'pirate-ship']
  );

  const maxSpeed = Math.max(...PUPS.map((p) => p.walkSpeed));
  assert.equal(maxSpeed, MAX_PUP_WALK_SPEED);
  const minRequiredTwoSecGap = maxSpeed * SAFE_RUNWAY_SECONDS;
  assert.ok(SAFE_RUNWAY_DISTANCE >= minRequiredTwoSecGap);

  LEVELS.forEach((lvl) => {
    assert.ok(lvl.finishX >= 43000, `${lvl.id} is 10x longer (finishX=${lvl.finishX})`);
    assert.ok(lvl.obstacles.some((o) => Boolean(o.attachedTop)), `${lvl.id} includes attached top hazard`);
    assert.ok(lvl.enemies.length >= 10, `${lvl.id} has enemies along the 10x course`);
    assert.ok(lvl.treats.length >= 30, `${lvl.id} has treats along the 10x course`);
    assert.ok(lvl.platforms.some((p) => Boolean(p.contour)), `${lvl.id} incorporates walkable themed terrain`);

    const mainPlats = lvl.platforms.filter((p) => !p.contour && p.topY <= 10).sort((a, b) => a.x - b.x);
    assert.ok(mainPlats.length >= 10, `${lvl.id} has full multi-segment course`);

    mainPlats.forEach((plat, idx) => {
      const startRunX = idx === 0 ? 90 : plat.x;
      const groundHazards = [];

      lvl.obstacles.forEach((obs) => {
        if (obs.x >= plat.x && obs.x <= plat.x + plat.width && obs.y <= 10) {
          groundHazards.push({
            id: obs.id,
            left: obs.x - obs.width * 0.5,
            right: obs.x + obs.width * 0.5,
          });
        }
      });

      lvl.enemies.forEach((en) => {
        if (!en.flying && en.baseX >= plat.x && en.baseX <= plat.x + plat.width) {
          groundHazards.push({
            id: en.id,
            left: en.minX - en.width * 0.45,
            right: en.maxX + en.width * 0.45,
          });
        }
      });

      groundHazards.sort((a, b) => a.left - b.left);
      let prevRight = startRunX;
      groundHazards.forEach((hz) => {
        const gapBefore = hz.left - prevRight;
        assert.ok(
          gapBefore >= minRequiredTwoSecGap,
          `${lvl.id} ${hz.id} gapBefore=${gapBefore.toFixed(1)} >= ${minRequiredTwoSecGap}`
        );
        prevRight = hz.right;
      });

      if (idx < mainPlats.length - 1) {
        const pitEdgeX = plat.x + plat.width;
        const gapBeforePit = pitEdgeX - prevRight;
        assert.ok(
          gapBeforePit >= minRequiredTwoSecGap,
          `${lvl.id} pit ${idx} gapBefore=${gapBeforePit.toFixed(1)} >= ${minRequiredTwoSecGap}`
        );
      }
    });
  });
});

test('camera zooms in ~30% vs 1480 and keeps uniform horizontal draw distance ahead of the pup', () => {
  assert.equal(TARGET_AHEAD_WORLD, 1140);
  const viewports = [
    [390, 844],
    [844, 390],
    [1024, 768],
    [1440, 900],
    [1920, 1080],
  ];
  const aheadDistances = viewports.map(([w, h]) => {
    const z = computeCameraZoomPure(w, h);
    return (w * (1 - CAMERA_ANCHOR_X_FRAC)) / z;
  });

  // Wider screens zoom in proportionally more than narrow phones, and zoom is ~30% closer than old 1480 ahead
  const desktopZoom = computeCameraZoomPure(1440, 900);
  const oldDesktopZoom = (1440 * 0.8) / 1480;
  assert.ok(desktopZoom / oldDesktopZoom >= 1.28 && desktopZoom / oldDesktopZoom <= 1.32);
  assert.ok(desktopZoom > computeCameraZoomPure(390, 844) * 3);
  aheadDistances.forEach((ahead, i) => {
    assert.ok(
      Math.abs(ahead - TARGET_AHEAD_WORLD) < 40,
      `Viewport ${viewports[i]} ahead=${ahead.toFixed(1)} matches target ${TARGET_AHEAD_WORLD}`
    );
  });
});

test('all 4 levels have diverse jump traps per level (not just water)', () => {
  LEVELS.forEach((lvl) => {
    assert.ok(Array.isArray(lvl.pits) && lvl.pits.length >= 6, `${lvl.id} defines pit traps`);
    const uniqueTraps = new Set(lvl.pits.map((p) => p.trapType));
    assert.ok(uniqueTraps.size >= 3, `${lvl.id} has >= 3 distinct pit trap types (got ${[...uniqueTraps]})`);
  });

  const dino = getLevelById('dino-island');
  const dinoTraps = new Set(dino.pits.map((p) => p.trapType));
  assert.ok(dinoTraps.has('bubbling-lava'), 'Dino Island includes bubbling lava pits');
  assert.ok(dinoTraps.has('tar-pit') || dinoTraps.has('canyon-gorge'), 'Dino Island has rocky/tar pits too');

  const pirate = getLevelById('pirate-ship');
  const pirateTraps = new Set(pirate.pits.map((p) => p.trapType));
  assert.ok(pirateTraps.has('coral-spikes'), 'Pirate Ship includes spiky coral pits');
  assert.ok(pirateTraps.has('whirlpool-swirl') || pirateTraps.has('shark-waters'), 'Pirate Ship has diverse sea traps');
});

test('Dino Island includes a walkable Brontosaurus back that pups smoothly climb up and down', () => {
  const dino = getLevelById('dino-island');
  const bronto = dino.platforms.find((p) => p.landmarkKind === 'brontosaurus');
  assert.ok(bronto, 'Dino Island has a brontosaurus landmark');
  assert.equal(getPlatformSurfaceY(bronto, bronto.x), 0);
  assert.ok(getPlatformSurfaceY(bronto, bronto.x + bronto.width * 0.5) >= 120);

  const sim = createSimulationState('chase', 'dino-island');
  sim.x = bronto.x - 10;
  sim.y = 0;
  sim.onGround = true;

  let peakReached = 0;
  for (let i = 0; i < 120; i += 1) {
    stepSimulation(sim, 0.03);
    peakReached = Math.max(peakReached, sim.y);
    if (sim.x > bronto.x + bronto.width + 20) break;
  }
  assert.ok(peakReached >= 115, `Pup walked up the brontosaurus back to y=${peakReached.toFixed(1)}`);
  assert.equal(sim.y, 0, 'Pup descended cleanly back to ground after brontosaurus head');
});

test('pup auto-walks continuously and Marshall jumps higher than Chase', () => {
  const chaseSim = createSimulationState('chase', 'adventure-bay');
  const marshallSim = createSimulationState('marshall', 'adventure-bay');

  for (let i = 0; i < 15; i += 1) {
    stepSimulation(chaseSim, 0.03);
    stepSimulation(marshallSim, 0.03);
  }
  assert.ok(chaseSim.x > marshallSim.x, 'Chase auto-walks faster than Marshall');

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

test('missing a pit jump respawns a full 2-second runway back from the pit edge even for Chase', () => {
  const chase = getPupById('chase');
  const level = getLevelById('adventure-bay');
  const firstPlat = level.platforms.find((p) => p.topY <= 10);
  const firstPitEdge = firstPlat.x + firstPlat.width;

  const sim = createSimulationState('chase', 'adventure-bay');
  sim.x = firstPitEdge + 45;
  sim.y = -205;
  sim.vy = -420;
  sim.onGround = false;

  let respawnEvent = null;
  for (let i = 0; i < 10; i += 1) {
    const res = stepSimulation(sim, 0.03);
    const ev = res.events.find((e) => e.type === 'respawn');
    if (ev) {
      respawnEvent = ev;
      break;
    }
  }
  assert.ok(respawnEvent, 'Expected instant respawn event when falling below pit threshold');
  assert.equal(sim.respawnCount, 1);

  const runwayBack = firstPitEdge - sim.x;
  assert.ok(
    runwayBack >= chase.walkSpeed * SAFE_RUNWAY_SECONDS,
    `Respawned ${runwayBack.toFixed(1)} units back (>= ${chase.walkSpeed * 2} for 2s runway)`
  );
  assert.ok(sim.y >= 0, 'Respawns cleanly on ground platform surface');

  // Also verify later pit fallback point resolution
  const secondPlat = level.platforms.filter((p) => p.topY <= 10)[1];
  const secondPitEdge = secondPlat.x + secondPlat.width;
  const rp2 = resolvePitRespawnPointPure(level, secondPitEdge + 40, secondPlat.x + 100, 0);
  assert.ok(secondPitEdge - rp2.x >= chase.walkSpeed * SAFE_RUNWAY_SECONDS);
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

test('all 6 pups reference direct split GLB files present in repo models directory', () => {
  for (const pup of PUPS) {
    const modelUrl = getPupModelUrl(pup.id);
    assert.equal(modelUrl, `/models/paw-patrol/${pup.id}.glb`);
    const workspaceRoot = path.resolve(__dirname, '../../..');
    const absPath = path.resolve(workspaceRoot, modelUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(absPath), `${modelUrl} exists on disk`);
    const sizeBytes = fs.statSync(absPath).size;
    assert.ok(sizeBytes > 1024 && sizeBytes < 25 * 1024 * 1024, `${pup.id}.glb is valid & under 25MB`);
  }

  const skyeScale = computeGlbNormalizeScalePure({ x: 1, y: 2, z: 1 }, 0.8);
  const rubbleScale = computeGlbNormalizeScalePure({ x: 1, y: 2, z: 1 }, 1.14);
  assert.ok(skyeScale < rubbleScale);
});

test('legacy GLB pack/splitter references are removed and PWA offline precaching is configured', () => {
  assert.equal(fs.existsSync(path.join(gameRoot, 'js/glbSplitter.js')), false);

  const htmlText = fs.readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
  assert.doesNotMatch(htmlText, /glbSplitter/);
  assert.doesNotMatch(htmlText, /btn-import-glb/);
  assert.doesNotMatch(htmlText, /split-modal/);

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
  assert.doesNotMatch(swText, /Paw%20Patrol%20character%20pack\.glb/);
  assert.doesNotMatch(swText, /glbSplitter/);
  assert.ok(swText.includes(MODEL_CACHE_NAME), 'sw.js uses same MODEL_CACHE_NAME as rules.js');
  for (const pup of PUPS) {
    assert.ok(swText.includes(`/models/paw-patrol/${pup.id}.glb`), `sw.js precaches /models/paw-patrol/${pup.id}.glb`);
  }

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

// Pure, deterministic rules & physics for Paw Patrol Adventure
(function (root) {
  const BASE_GROUND_Y = 0; // Ground surface height in logical world Y (Y-up!)
  const PIT_FALL_Y = -210; // Fall depth threshold triggering instant safe respawn
  const BASE_GRAVITY = 1760; // px / s^2 downward
  const COYOTE_TIME_SEC = 0.14;
  const JUMP_BUFFER_SEC = 0.15;
  const INVULN_DURATION_SEC = 1.15;
  const DEFAULT_PUP_WIDTH = 52;
  const DEFAULT_PUP_HEIGHT = 64;
  const SAFE_RUNWAY_SECONDS = 2.0; // Guaranteed runway before any jump even at max speed
  const MAX_PUP_WALK_SPEED = 318; // Chase's walkSpeed
  const SAFE_RUNWAY_DISTANCE = 660; // > 2.0s at 318 px/s (660 / 318 = 2.075s)
  const TARGET_AHEAD_WORLD = 1140; // ~30% closer zoom vs 1480 while keeping uniform horizontal draw distance across devices
  const CAMERA_ANCHOR_X_FRAC = 0.2;

  const MODEL_CACHE_NAME = 'paw-adventure-models-v2';

  function computeCameraZoomPure(viewW, viewH) {
    const w = Math.max(320, Number(viewW) || 960);
    const h = Math.max(320, Number(viewH) || 600);
    const aheadPx = w * (1 - CAMERA_ANCHOR_X_FRAC);
    const rawZoom = aheadPx / TARGET_AHEAD_WORLD;
    const maxVertZoom = (h * 0.74) / 250;
    return Math.max(0.2, Math.min(rawZoom, maxVertZoom, 1.85));
  }

  function getPlatformSurfaceY(plat, x) {
    if (!plat) return 0;
    if (!plat.contour || !plat.peakY) return plat.topY || 0;
    const w = Math.max(1, plat.width || 1);
    const t = Math.max(0, Math.min(1, (x - plat.x) / w));
    const base = plat.topY || 0;
    const peak = plat.peakY;
    if (plat.contour === 'bronto') {
      if (t < 0.3) {
        const u = t / 0.3;
        return base + peak * 0.78 * (0.5 - 0.5 * Math.cos(Math.PI * u));
      }
      if (t < 0.7) {
        const u = (t - 0.3) / 0.4;
        return base + peak * (0.78 + 0.22 * Math.sin(Math.PI * u));
      }
      const u = (t - 0.7) / 0.3;
      return base + peak * 0.78 * (0.5 + 0.5 * Math.cos(Math.PI * u));
    }
    if (plat.contour === 'forecastle' || plat.contour === 'skywalk' || plat.contour === 'plateau') {
      if (t < 0.26) {
        const u = t / 0.26;
        return base + peak * (0.5 - 0.5 * Math.cos(Math.PI * u));
      }
      if (t <= 0.74) return base + peak;
      const u = (t - 0.74) / 0.26;
      return base + peak * (0.5 + 0.5 * Math.cos(Math.PI * u));
    }
    // Smooth bridge arch / whale back / coastal arch
    return base + peak * Math.pow(Math.sin(Math.PI * t), 1.3);
  }

  const PUPS = [
    {
      id: 'chase',
      name: 'Chase',
      role: 'Speed Pup',
      perkShort: 'Super Fast',
      perkDetail: 'Zooms fastest down every path!',
      scale: 1.0,
      walkSpeed: 318,
      jumpVel: 655,
      gravityScale: 1.0,
      hitDuration: 0.5,
      hitSlowFactor: 0.52,
      knockbackMult: 1.0,
      waterImmunity: false,
      colorPrimary: '#2563eb',
      colorSecondary: '#1e3a8a',
      colorAccent: '#facc15',
      furColor: '#9a5b25',
      muzzleColor: '#efc086',
      hatType: 'police',
      earType: 'pointy',
      modelUrl: "/models/paw-patrol/chase.glb",
    },
    {
      id: 'marshall',
      name: 'Marshall',
      role: 'Fire Pup',
      perkShort: 'Super High Jump',
      perkDetail: 'Leaps highest over big obstacles!',
      scale: 1.02,
      walkSpeed: 262,
      jumpVel: 785,
      gravityScale: 0.94,
      hitDuration: 0.5,
      hitSlowFactor: 0.52,
      knockbackMult: 1.0,
      waterImmunity: false,
      colorPrimary: '#ef4444',
      colorSecondary: '#991b1b',
      colorAccent: '#fde047',
      furColor: '#f8fafc',
      muzzleColor: '#ffffff',
      hatType: 'fire',
      earType: 'floppy',
      modelUrl: "/models/paw-patrol/marshall.glb",
    },
    {
      id: 'skye',
      name: 'Skye',
      role: 'Pilot Pup',
      perkShort: 'Small & Floaty',
      perkDetail: 'Tiny size & gentle glide jumps!',
      scale: 0.8,
      walkSpeed: 274,
      jumpVel: 660,
      gravityScale: 0.78,
      hitDuration: 0.45,
      hitSlowFactor: 0.56,
      knockbackMult: 0.95,
      waterImmunity: false,
      colorPrimary: '#ec4899',
      colorSecondary: '#9d174d',
      colorAccent: '#67e8f9',
      furColor: '#d9a473',
      muzzleColor: '#f8dfc2',
      hatType: 'pilot',
      earType: 'curly',
      modelUrl: "/models/paw-patrol/skye.glb",
    },
    {
      id: 'rubble',
      name: 'Rubble',
      role: 'Builder Pup',
      perkShort: 'Tough Armor',
      perkDetail: 'Bigger pup who shrugs off bumps!',
      scale: 1.14,
      walkSpeed: 248,
      jumpVel: 635,
      gravityScale: 1.04,
      hitDuration: 0.16,
      hitSlowFactor: 0.88,
      knockbackMult: 0.25,
      waterImmunity: false,
      colorPrimary: '#eab308',
      colorSecondary: '#a16207',
      colorAccent: '#334155',
      furColor: '#d7a86e',
      muzzleColor: '#f5dec0',
      hatType: 'builder',
      earType: 'floppy',
      modelUrl: "/models/paw-patrol/rubble.glb",
    },
    {
      id: 'rocky',
      name: 'Rocky',
      role: 'Eco Pup',
      perkShort: 'Springy Hopper',
      perkDetail: 'Bouncy leaps & quick recovery!',
      scale: 0.96,
      walkSpeed: 280,
      jumpVel: 700,
      gravityScale: 0.89,
      hitDuration: 0.36,
      hitSlowFactor: 0.64,
      knockbackMult: 0.8,
      waterImmunity: false,
      colorPrimary: '#22c55e',
      colorSecondary: '#15803d',
      colorAccent: '#bef264',
      furColor: '#9c8b83',
      muzzleColor: '#e2d7d2',
      hatType: 'cap',
      earType: 'mixed',
      modelUrl: "/models/paw-patrol/rocky.glb",
    },
    {
      id: 'zuma',
      name: 'Zuma',
      role: 'Water Pup',
      perkShort: 'Splash Dash',
      perkDetail: 'Zooms right through splashes!',
      scale: 0.98,
      walkSpeed: 286,
      jumpVel: 665,
      gravityScale: 0.97,
      hitDuration: 0.4,
      hitSlowFactor: 0.64,
      knockbackMult: 0.8,
      waterImmunity: true,
      colorPrimary: '#f97316',
      colorSecondary: '#9a3412',
      colorAccent: '#38bdf8',
      furColor: '#b56e35',
      muzzleColor: '#e8b384',
      hatType: 'water',
      earType: 'floppy',
      modelUrl: "/models/paw-patrol/zuma.glb",
    },
  ];

  const PUP_MAP = Object.fromEntries(PUPS.map((p) => [p.id, p]));

  function getPupById(pupId) {
    return PUP_MAP[pupId] || PUPS[0];
  }

  function getPupModelUrl(pupId) {
    return getPupById(pupId).modelUrl;
  }

  function buildThemedCourse({
    id,
    name,
    subtitle,
    theme,
    skyTop,
    skyBottom,
    groundTop,
    groundBody,
    accentColor,
    finishX,
    badgeIcon,
    mainStyle,
    altMainStyle,
    stepStyle,
    landmarkFeatures,
    obstacleTemplates,
    pitTrapTypes,
    attachedKinds,
    groundEnemyTemplates,
    flyingEnemyTemplates,
  }) {
    const platforms = [];
    const obstacles = [];
    const pits = [];
    const enemies = [];
    const treats = [];

    // Segment length ~3440 units: leaves generous flat >= 2.1s runways before Hazard 1, around landmark, before Hazard 2, and before the pit
    const segmentSpan = 3440;
    const segmentCount = Math.floor((finishX - 1800) / segmentSpan);

    let cursorX = -120;
    const platWidthFirst = 3480; // Start x=-120 -> ends 3360 (starts at sim.x=90)
    let treatCounter = 1;

    for (let seg = 0; seg < segmentCount; seg += 1) {
      const isLastMain = seg === segmentCount - 1;
      const platWidth = seg === 0 ? platWidthFirst : 3300;
      const startX = cursorX;
      const endX = isLastMain ? finishX + 420 : startX + platWidth;
      const style = seg % 3 === 1 && altMainStyle ? altMainStyle : mainStyle;

      platforms.push({
        id: `${id}-p${seg}`,
        x: startX,
        width: endX - startX,
        topY: 0,
        style,
      });

      const safeOrigin = seg === 0 ? 90 : startX;
      // Hazard 1: >= 730 units after start / pit landing (>2.1s clear runway)
      const h1X = safeOrigin + 730;
      const obsTpl1 = obstacleTemplates[seg % obstacleTemplates.length];
      const useAttached1 = seg % 2 === 0;
      obstacles.push({
        id: `${id}-o${seg}a`,
        kind: obsTpl1.kind,
        x: h1X,
        y: 0,
        width: obsTpl1.width,
        height: obsTpl1.height,
        isWater: Boolean(obsTpl1.isWater),
        attachedTop: !obsTpl1.isWater && useAttached1 ? attachedKinds[seg % attachedKinds.length] : undefined,
      });
      treats.push({ id: `${id}-t${treatCounter++}`, x: h1X, y: obsTpl1.height + (useAttached1 ? 74 : 52) });

      // Signature Walkable Landmark (Brontosaurus back, Lookout pier, City bridge, Whale back, etc.)
      const feat =
        landmarkFeatures && landmarkFeatures.length > 0
          ? landmarkFeatures[seg % landmarkFeatures.length]
          : null;
      const featX = h1X + 130;
      const featWidth = feat ? feat.width || 680 : 620;
      let postFeatureX = featX + featWidth;

      if (feat && postFeatureX + 1480 < (isLastMain ? finishX : endX)) {
        const featPlat = {
          id: `${id}-feat${seg}`,
          x: featX,
          width: featWidth,
          topY: 0,
          peakY: feat.peakY || 112,
          contour: feat.contour,
          style: feat.style || stepStyle,
          landmarkKind: feat.kind,
        };
        platforms.push(featPlat);

        // Arc treats along the walkable spine/deck of the landmark
        [0.32, 0.5, 0.68].forEach((frac) => {
          const tx = featX + featWidth * frac;
          const ty = getPlatformSurfaceY(featPlat, tx) + 42;
          treats.push({ id: `${id}-t${treatCounter++}`, x: tx, y: ty });
        });

        // Flying enemy patrolling high above the raised landmark deck
        if (seg % 2 === 1 && flyingEnemyTemplates.length > 0) {
          const flyTpl = flyingEnemyTemplates[seg % flyingEnemyTemplates.length];
          enemies.push({
            id: `${id}-e${seg}f`,
            kind: flyTpl.kind,
            baseX: featX + featWidth * 0.5,
            minX: featX + featWidth * 0.25,
            maxX: featX + featWidth * 0.75,
            y: (feat.peakY || 112) + 64,
            speed: flyTpl.speed,
            width: flyTpl.width,
            height: flyTpl.height,
            flying: true,
          });
        }
      } else {
        // Compact bonus sky-platform if near final stretch
        const stepX = h1X + 340;
        const stepWidth = 240;
        const stepTopY = 86;
        platforms.push({
          id: `${id}-step${seg}`,
          x: stepX,
          width: stepWidth,
          topY: stepTopY,
          style: stepStyle,
        });
        treats.push({ id: `${id}-t${treatCounter++}`, x: stepX + stepWidth * 0.5, y: stepTopY + 42 });
        postFeatureX = stepX + stepWidth;
      }

      // Hazard 2: placed >= 740 units past landmark descent so flat runway is > 2.2s even at Chase speed!
      const h2X = Math.max(h1X + 830, postFeatureX + 740);
      if (h2X + 800 < (isLastMain ? finishX : endX)) {
        if (seg % 2 === 0) {
          const enTpl = groundEnemyTemplates[seg % groundEnemyTemplates.length];
          enemies.push({
            id: `${id}-e${seg}g`,
            kind: enTpl.kind,
            baseX: h2X,
            minX: h2X - 55,
            maxX: h2X + 55,
            y: 0,
            speed: enTpl.speed,
            width: enTpl.width,
            height: enTpl.height,
          });
          treats.push({ id: `${id}-t${treatCounter++}`, x: h2X, y: 96 });
        } else {
          const obsTpl2 = obstacleTemplates[(seg + 2) % obstacleTemplates.length];
          const useAttached2 = !obsTpl2.isWater && seg % 3 === 1;
          obstacles.push({
            id: `${id}-o${seg}b`,
            kind: obsTpl2.kind,
            x: h2X,
            y: 0,
            width: obsTpl2.width,
            height: obsTpl2.height,
            isWater: Boolean(obsTpl2.isWater),
            attachedTop: useAttached2 ? attachedKinds[(seg + 1) % attachedKinds.length] : undefined,
          });
          treats.push({ id: `${id}-t${treatCounter++}`, x: h2X, y: obsTpl2.height + (useAttached2 ? 74 : 54) });
        }
      }

      if (!isLastMain) {
        const gapWidth = 132 + (seg % 3) * 6;
        const trapList = Array.isArray(pitTrapTypes) && pitTrapTypes.length > 0 ? pitTrapTypes : ['bay-water'];
        pits.push({
          id: `${id}-pit${seg}`,
          x: endX,
          width: gapWidth,
          trapType: trapList[seg % trapList.length],
        });
        treats.push({ id: `${id}-t${treatCounter++}`, x: endX + gapWidth * 0.5, y: 92 });
        cursorX = endX + gapWidth;
      } else {
        treats.push({ id: `${id}-t${treatCounter++}`, x: finishX - 220, y: 42 });
      }
    }

    return {
      id,
      name,
      subtitle,
      theme,
      skyTop,
      skyBottom,
      groundTop,
      groundBody,
      accentColor,
      finishX,
      badgeIcon,
      platforms,
      pits,
      obstacles,
      enemies,
      treats,
    };
  }

  function buildLevels() {
    return [
      buildThemedCourse({
        id: 'adventure-bay',
        name: 'Adventure Bay',
        subtitle: 'Sunny Boardwalk & Lookout',
        theme: 'bay',
        skyTop: '#2ea8ff',
        skyBottom: '#d8f3ff',
        groundTop: '#4ade80',
        groundBody: '#c28550',
        accentColor: '#0284c7',
        finishX: 43000,
        badgeIcon: '🏠',
        mainStyle: 'grass',
        altMainStyle: 'boardwalk',
        stepStyle: 'deck',
        landmarkFeatures: [
          { kind: 'lookout-pier', contour: 'plateau', width: 720, peakY: 102, style: 'deck' },
          { kind: 'harbor-bridge', contour: 'arch', width: 680, peakY: 112, style: 'boardwalk' },
        ],
        obstacleTemplates: [
          { kind: 'cone', width: 42, height: 50 },
          { kind: 'hydrant', width: 44, height: 56 },
          { kind: 'crate', width: 56, height: 54 },
          { kind: 'starfish-rock', width: 58, height: 42 },
          { kind: 'puddle', width: 92, height: 18, isWater: true },
        ],
        pitTrapTypes: ['bay-water', 'starfish-tidepool', 'rocky-cove', 'kelp-trench'],
        attachedKinds: ['seagull', 'crab'],
        groundEnemyTemplates: [
          { kind: 'crab', speed: 56, width: 44, height: 34 },
          { kind: 'robodog', speed: 62, width: 46, height: 40 },
        ],
        flyingEnemyTemplates: [{ kind: 'seagull', speed: 72, width: 46, height: 34 }],
      }),
      buildThemedCourse({
        id: 'the-city',
        name: 'The City',
        subtitle: 'Adventure City Streets',
        theme: 'city',
        skyTop: '#4f92ff',
        skyBottom: '#e0edff',
        groundTop: '#64748b',
        groundBody: '#334155',
        accentColor: '#6366f1',
        finishX: 44500,
        badgeIcon: '🏙️',
        mainStyle: 'road',
        altMainStyle: 'road',
        stepStyle: 'steel',
        landmarkFeatures: [
          { kind: 'suspension-bridge', contour: 'arch', width: 760, peakY: 118, style: 'steel' },
          { kind: 'skywalk-station', contour: 'skywalk', width: 720, peakY: 108, style: 'steel' },
        ],
        obstacleTemplates: [
          { kind: 'barrier', width: 58, height: 50 },
          { kind: 'taxi', width: 78, height: 52 },
          { kind: 'steam', width: 52, height: 62 },
          { kind: 'manhole', width: 78, height: 24 },
          { kind: 'puddle', width: 94, height: 18, isWater: true },
        ],
        pitTrapTypes: ['roadwork-trench', 'subway-chasm', 'wet-cement', 'storm-drain'],
        attachedKinds: ['pigeon', 'robocat'],
        groundEnemyTemplates: [
          { kind: 'robocat', speed: 68, width: 46, height: 38 },
          { kind: 'tire', speed: 78, width: 42, height: 42 },
        ],
        flyingEnemyTemplates: [{ kind: 'pigeon', speed: 80, width: 44, height: 32 }],
      }),
      buildThemedCourse({
        id: 'dino-island',
        name: 'Dino Island',
        subtitle: 'Jungle & Volcano Trail',
        theme: 'dino',
        skyTop: '#1cc8b8',
        skyBottom: '#fef3b0',
        groundTop: '#16a34a',
        groundBody: '#78350f',
        accentColor: '#15803d',
        finishX: 45500,
        badgeIcon: '🦕',
        mainStyle: 'jungle',
        altMainStyle: 'jungle',
        stepStyle: 'log',
        landmarkFeatures: [
          { kind: 'brontosaurus', contour: 'bronto', width: 820, peakY: 124, style: 'bronto' },
          { kind: 'volcano-ridge', contour: 'plateau', width: 700, peakY: 106, style: 'log' },
        ],
        obstacleTemplates: [
          { kind: 'boulder', width: 58, height: 54 },
          { kind: 'lava-vent', width: 66, height: 42 },
          { kind: 'geyser', width: 48, height: 64 },
          { kind: 'tar-gloop', width: 86, height: 22 },
          { kind: 'totem', width: 48, height: 66 },
        ],
        pitTrapTypes: ['bubbling-lava', 'tar-pit', 'canyon-gorge', 'jungle-lagoon'],
        attachedKinds: ['pterodactyl', 'baby-dino'],
        groundEnemyTemplates: [
          { kind: 'baby-dino', speed: 66, width: 52, height: 42 },
          { kind: 'raptor', speed: 72, width: 50, height: 42 },
        ],
        flyingEnemyTemplates: [{ kind: 'pterodactyl', speed: 86, width: 56, height: 34 }],
      }),
      buildThemedCourse({
        id: 'pirate-ship',
        name: 'Pirate Ship',
        subtitle: 'High-Seas Galleon Deck',
        theme: 'pirate',
        skyTop: '#0284c7',
        skyBottom: '#fde68a',
        groundTop: '#b45309',
        groundBody: '#78350f',
        accentColor: '#d97706',
        finishX: 46000,
        badgeIcon: '🏴‍☠️',
        mainStyle: 'shipdeck',
        altMainStyle: 'shipdeck',
        stepStyle: 'plank',
        landmarkFeatures: [
          { kind: 'whale-back', contour: 'arch', width: 760, peakY: 118, style: 'whale' },
          { kind: 'quarterdeck', contour: 'forecastle', width: 720, peakY: 108, style: 'plank' },
        ],
        obstacleTemplates: [
          { kind: 'barrel', width: 52, height: 56 },
          { kind: 'coral-cluster', width: 62, height: 46 },
          { kind: 'cannon', width: 64, height: 50 },
          { kind: 'anchor', width: 50, height: 60 },
          { kind: 'puddle', width: 96, height: 18, isWater: true },
        ],
        pitTrapTypes: ['coral-spikes', 'shark-waters', 'whirlpool-swirl', 'sunken-wreck'],
        attachedKinds: ['parrot', 'crab'],
        groundEnemyTemplates: [
          { kind: 'pirate-crab', speed: 68, width: 46, height: 34 },
          { kind: 'cannonball', speed: 84, width: 40, height: 40 },
        ],
        flyingEnemyTemplates: [{ kind: 'parrot', speed: 86, width: 46, height: 34 }],
      }),
    ];
  }

  const LEVELS = buildLevels();
  const LEVEL_MAP = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

  function getLevelById(levelId) {
    return LEVEL_MAP[levelId] || LEVELS[0];
  }

  function createSimulationState(pupId, levelId) {
    const pup = getPupById(pupId);
    const level = getLevelById(levelId);
    const firstPlat = level.platforms[0];
    return {
      pupId: pup.id,
      levelId: level.id,
      time: 0,
      x: 90,
      y: firstPlat.topY,
      vx: pup.walkSpeed,
      vy: 0,
      onGround: true,
      coyoteTimer: COYOTE_TIME_SEC,
      jumpBufferTimer: 0,
      stumbleTimer: 0,
      invulnTimer: 0,
      respawnFlashTimer: 0,
      safeX: 90,
      safeY: firstPlat.topY,
      treatsCollected: 0,
      totalTreats: level.treats.length,
      collectedTreatIds: {},
      bumpedHazardIds: {},
      respawnCount: 0,
      bumpCount: 0,
      finished: false,
      finishTimer: 0,
      squashY: 1,
      squashX: 1,
      enemies: level.enemies.map((e) => ({
        ...e,
        x: e.baseX,
        dir: -1,
      })),
    };
  }

  function queueJump(sim) {
    if (!sim || sim.finished) return sim;
    sim.jumpBufferTimer = JUMP_BUFFER_SEC;
    return sim;
  }

  function getPupHitbox(pup, sim) {
    const w = DEFAULT_PUP_WIDTH * pup.scale * 0.78;
    const h = DEFAULT_PUP_HEIGHT * pup.scale * 0.9;
    return {
      left: sim.x - w * 0.5,
      right: sim.x + w * 0.5,
      bottom: sim.y,
      top: sim.y + h,
      width: w,
      height: h,
    };
  }

  function aabbOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
  }

  function stepSimulation(sim, dtRaw, inputs = {}) {
    const dt = Math.min(0.05, Math.max(0, Number(dtRaw) || 0));
    const events = [];
    if (!sim) return { sim, events };

    const pup = getPupById(sim.pupId);
    const level = getLevelById(sim.levelId);

    if (inputs.jumpPressed) {
      queueJump(sim);
    }

    if (sim.finished) {
      sim.finishTimer += dt;
      sim.time += dt;
      sim.vx = 0;
      return { sim, events };
    }

    sim.time += dt;
    if (sim.jumpBufferTimer > 0) sim.jumpBufferTimer = Math.max(0, sim.jumpBufferTimer - dt);
    if (sim.stumbleTimer > 0) sim.stumbleTimer = Math.max(0, sim.stumbleTimer - dt);
    if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
    if (sim.respawnFlashTimer > 0) sim.respawnFlashTimer = Math.max(0, sim.respawnFlashTimer - dt);

    // Elastic squash/stretch ease back to (1, 1)
    sim.squashX += (1 - sim.squashX) * Math.min(1, dt * 12);
    sim.squashY += (1 - sim.squashY) * Math.min(1, dt * 12);

    // Execute buffered jump if on ground or within coyote window
    let justJumped = false;
    if (sim.jumpBufferTimer > 0 && (sim.onGround || sim.coyoteTimer > 0)) {
      sim.vy = pup.jumpVel;
      sim.onGround = false;
      sim.coyoteTimer = 0;
      sim.jumpBufferTimer = 0;
      sim.squashX = 0.84;
      sim.squashY = 1.22;
      justJumped = true;
      events.push({ type: 'jump', x: sim.x, y: sim.y });
    }

    // Auto-walk velocity (reduced gently while stumbling, Rubble keeps most momentum!)
    const speedMult = sim.stumbleTimer > 0 ? pup.hitSlowFactor : 1.0;
    sim.vx = pup.walkSpeed * speedMult;

    // Gentle Skye flutter glide when falling while holding jump
    let gravScale = pup.gravityScale;
    if (pup.id === 'skye' && inputs.jumpHeld && sim.vy < 0) {
      gravScale *= 0.56;
    }

    const prevY = sim.y;
    const wasOnGround = sim.onGround;
    sim.x += sim.vx * dt;
    sim.vy -= BASE_GRAVITY * gravScale * dt;
    sim.y += sim.vy * dt;

    // Resolve platform & contoured terrain landings (Brontosaurus back, arches, bridges, flat decks)
    let landedPlatform = null;
    let landedSurfaceY = -Infinity;
    const halfFoot = DEFAULT_PUP_WIDTH * pup.scale * 0.34;
    const slopeSticky = wasOnGround && !justJumped ? 24 : 4;
    if (sim.vy <= 0) {
      for (let i = 0; i < level.platforms.length; i += 1) {
        const plat = level.platforms[i];
        if (sim.x + halfFoot >= plat.x && sim.x - halfFoot <= plat.x + plat.width) {
          const surfaceY = getPlatformSurfaceY(plat, sim.x);
          const climbAllowance = plat.contour ? 24 : 10;
          if (prevY >= surfaceY - climbAllowance && sim.y <= surfaceY + (plat.contour ? slopeSticky : 2)) {
            if (!landedPlatform || surfaceY > landedSurfaceY) {
              landedPlatform = plat;
              landedSurfaceY = surfaceY;
            }
          }
        }
      }
    }

    if (landedPlatform) {
      const wasAirborne = !wasOnGround && sim.vy < -180;
      sim.y = landedSurfaceY;
      sim.vy = 0;
      sim.onGround = true;
      sim.coyoteTimer = COYOTE_TIME_SEC;
      if (wasAirborne) {
        sim.squashX = 1.18;
        sim.squashY = 0.82;
        events.push({ type: 'land', x: sim.x, y: sim.y });
      }
      // Keep safeX at least SAFE_RUNWAY_DISTANCE behind the platform's pit edge
      const margin = 48;
      const safeMin = landedPlatform.x + margin;
      const safeMax = landedPlatform.x + landedPlatform.width - SAFE_RUNWAY_DISTANCE;
      if (!landedPlatform.contour && landedPlatform.topY <= 10 && safeMax > safeMin && sim.x >= safeMin) {
        const clampedSafe = Math.min(sim.x, safeMax);
        const nearHazard = level.obstacles.some(
          (obs) => Math.abs(obs.x - clampedSafe) < 62 && Math.abs(obs.y - landedPlatform.topY) < 20
        );
        if (!nearHazard) {
          sim.safeX = clampedSafe;
          sim.safeY = landedPlatform.topY;
        }
      }
    } else {
      sim.onGround = false;
      if (sim.coyoteTimer > 0) {
        sim.coyoteTimer = Math.max(0, sim.coyoteTimer - dt);
      }
    }

    // Immediate forgiving respawn a full 2-second runway back from the jump they missed!
    if (sim.y < PIT_FALL_Y) {
      const rp = resolvePitRespawnPointPure(level, sim.x, sim.safeX, sim.safeY);
      sim.x = rp.x;
      sim.y = rp.y;
      sim.vy = 0;
      sim.stumbleTimer = 0;
      sim.invulnTimer = INVULN_DURATION_SEC;
      sim.respawnFlashTimer = 0.9;
      sim.respawnCount += 1;
      sim.squashX = 0.9;
      sim.squashY = 1.12;
      events.push({ type: 'respawn', x: sim.x, y: sim.y, pitEdgeX: rp.pitEdgeX });
    }

    // Update patrolling enemies
    for (let i = 0; i < sim.enemies.length; i += 1) {
      const e = sim.enemies[i];
      e.x += e.dir * e.speed * dt;
      if (e.x <= e.minX) {
        e.x = e.minX;
        e.dir = 1;
      } else if (e.x >= e.maxX) {
        e.x = e.maxX;
        e.dir = -1;
      }
    }

    const box = getPupHitbox(pup, sim);

    // Collect treats
    for (let i = 0; i < level.treats.length; i += 1) {
      const tr = level.treats[i];
      if (sim.collectedTreatIds[tr.id]) continue;
      const tBox = {
        left: tr.x - 24,
        right: tr.x + 24,
        bottom: tr.y - 24,
        top: tr.y + 24,
      };
      if (aabbOverlap(box, tBox)) {
        sim.collectedTreatIds[tr.id] = true;
        sim.treatsCollected += 1;
        events.push({ type: 'treat', id: tr.id, x: tr.x, y: tr.y });
      }
    }

    // Check obstacles & attached hazards
    if (sim.invulnTimer <= 0) {
      for (let i = 0; i < level.obstacles.length; i += 1) {
        const obs = level.obstacles[i];
        if (obs.isWater && pup.waterImmunity) {
          // Zuma splashes happily right across puddles without slowing down!
          continue;
        }
        const inset = 6;
        const oBox = {
          left: obs.x - obs.width * 0.5 + inset,
          right: obs.x + obs.width * 0.5 - inset,
          bottom: obs.y,
          top: obs.y + obs.height - 4,
        };
        if (aabbOverlap(box, oBox)) {
          sim.stumbleTimer = pup.hitDuration;
          sim.invulnTimer = INVULN_DURATION_SEC;
          sim.bumpCount += 1;
          sim.bumpedHazardIds[obs.id] = (sim.bumpedHazardIds[obs.id] || 0) + 1;
          if (!obs.isWater) {
            sim.vy = Math.max(sim.vy, 250 * pup.knockbackMult);
          }
          events.push({
            type: 'bump',
            hazardType: 'obstacle',
            id: obs.id,
            x: sim.x,
            y: sim.y,
            stumbleDuration: pup.hitDuration,
          });
          break;
        }

        // Attached hazard perched on top of the obstacle (if present)
        if (obs.attachedTop) {
          const attBox = {
            left: obs.x - 16,
            right: obs.x + 16,
            bottom: obs.y + obs.height,
            top: obs.y + obs.height + 28,
          };
          if (aabbOverlap(box, attBox)) {
            sim.stumbleTimer = pup.hitDuration;
            sim.invulnTimer = INVULN_DURATION_SEC;
            sim.bumpCount += 1;
            sim.bumpedHazardIds[obs.id + '-top'] = (sim.bumpedHazardIds[obs.id + '-top'] || 0) + 1;
            sim.vy = Math.max(sim.vy, 240 * pup.knockbackMult);
            events.push({
              type: 'bump',
              hazardType: 'attached',
              id: obs.id,
              x: sim.x,
              y: sim.y,
              stumbleDuration: pup.hitDuration,
            });
            break;
          }
        }
      }
    }

    // Check moving enemies (landing from above safely bounces the pup!)
    if (sim.invulnTimer <= 0) {
      for (let i = 0; i < sim.enemies.length; i += 1) {
        const en = sim.enemies[i];
        const eBox = {
          left: en.x - en.width * 0.42,
          right: en.x + en.width * 0.42,
          bottom: en.y + 4,
          top: en.y + en.height - 4,
        };
        if (aabbOverlap(box, eBox)) {
          if (prevY >= eBox.top - 10 && sim.vy < 0) {
            // Playful bounce off enemy head!
            sim.vy = pup.jumpVel * 0.68;
            sim.invulnTimer = 0.45;
            events.push({ type: 'bounce', id: en.id, x: en.x, y: eBox.top });
          } else {
            sim.stumbleTimer = pup.hitDuration;
            sim.invulnTimer = INVULN_DURATION_SEC;
            sim.bumpCount += 1;
            sim.bumpedHazardIds[en.id] = (sim.bumpedHazardIds[en.id] || 0) + 1;
            sim.vy = Math.max(sim.vy, 240 * pup.knockbackMult);
            events.push({
              type: 'bump',
              hazardType: 'enemy',
              id: en.id,
              x: sim.x,
              y: sim.y,
              stumbleDuration: pup.hitDuration,
            });
          }
          break;
        }
      }
    }

    // Finish line check!
    if (sim.x >= level.finishX) {
      sim.x = level.finishX;
      sim.finished = true;
      sim.vx = 0;
      events.push({ type: 'finish', x: sim.x, y: sim.y });
    }

    return { sim, events };
  }

  function resolvePitRespawnPointPure(level, fallX, fallbackSafeX, fallbackSafeY) {
    let sourcePlat = null;
    for (let i = 0; i < level.platforms.length; i += 1) {
      const p = level.platforms[i];
      if (p.topY > 10) continue;
      if (p.x + p.width <= fallX + 120) {
        if (!sourcePlat || p.x + p.width > sourcePlat.x + sourcePlat.width) {
          sourcePlat = p;
        }
      }
    }
    if (sourcePlat) {
      const pitEdgeX = sourcePlat.x + sourcePlat.width;
      const respawnX = Math.max(sourcePlat.x + 48, pitEdgeX - SAFE_RUNWAY_DISTANCE);
      return { x: respawnX, y: sourcePlat.topY + 12, pitEdgeX };
    }
    const firstMain = level.platforms.find((p) => p.topY <= 10) || level.platforms[0];
    const clampedX = Math.max(
      firstMain.x + 48,
      Math.min(fallbackSafeX || firstMain.x + 48, firstMain.x + firstMain.width - SAFE_RUNWAY_DISTANCE)
    );
    return { x: clampedX, y: (fallbackSafeY || 0) + 12, pitEdgeX: firstMain.x + firstMain.width };
  }

  function computeGlbNormalizeScalePure(boundsSize, pupScale) {
    const h = Math.max(0.01, Number(boundsSize && boundsSize.y) || 1);
    const w = Math.max(0.01, Number(boundsSize && boundsSize.x) || 1);
    const d = Math.max(0.01, Number(boundsSize && boundsSize.z) || 1);
    const maxDim = Math.max(h, w, d);
    return (1.65 / maxDim) * (Number(pupScale) || 1);
  }

  function resolvePwaInstallUiState({ isStandalone, hasDeferredPrompt, isIOS }) {
    if (isStandalone) {
      return { visible: false, mode: 'none', label: '' };
    }
    if (hasDeferredPrompt) {
      return { visible: true, mode: 'prompt', label: 'Install App' };
    }
    if (isIOS) {
      return { visible: true, mode: 'ios-help', label: 'Add to Home' };
    }
    return { visible: true, mode: 'guide', label: 'Install App' };
  }

  function shouldRequestAndroidImmersiveFullscreenPure({
    isAndroid,
    isPwaSession,
    isFullscreenActive,
    hasFullscreenApi,
    userActivationActive,
  }) {
    if (!isAndroid || !isPwaSession) return false;
    if (isFullscreenActive || !hasFullscreenApi) return false;
    return Boolean(userActivationActive);
  }

  const exported = {
    BASE_GROUND_Y,
    PIT_FALL_Y,
    SAFE_RUNWAY_SECONDS,
    MAX_PUP_WALK_SPEED,
    SAFE_RUNWAY_DISTANCE,
    TARGET_AHEAD_WORLD,
    CAMERA_ANCHOR_X_FRAC,
    MODEL_CACHE_NAME,
    PUPS,
    LEVELS,
    getPupById,
    getPupModelUrl,
    getLevelById,
    computeCameraZoomPure,
    getPlatformSurfaceY,
    createSimulationState,
    queueJump,
    getPupHitbox,
    stepSimulation,
    resolvePitRespawnPointPure,
    computeGlbNormalizeScalePure,
    resolvePwaInstallUiState,
    shouldRequestAndroidImmersiveFullscreenPure,
  };

  root.PawAdventureRules = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

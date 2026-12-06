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

  const GLB_PACK_URL = './models/Paw%20Patrol%20character%20pack.glb';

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
      glbAliases: ['chase', 'police', 'shepherd'],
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
      glbAliases: ['marshall', 'marshal', 'fire', 'dalmatian'],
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
      glbAliases: ['skye', 'sky', 'pilot', 'cockapoo'],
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
      glbAliases: ['rubble', 'rubel', 'builder', 'bulldog'],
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
      glbAliases: ['rocky', 'recycle', 'eco'],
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
      glbAliases: ['zuma', 'water', 'labrador'],
    },
  ];

  const PUP_MAP = Object.fromEntries(PUPS.map((p) => [p.id, p]));

  function getPupById(pupId) {
    return PUP_MAP[pupId] || PUPS[0];
  }

  function buildLevels() {
    return [
      {
        id: 'adventure-bay',
        name: 'Adventure Bay',
        subtitle: 'Sunny Boardwalk & Lookout',
        theme: 'bay',
        skyTop: '#38bdf8',
        skyBottom: '#bae6fd',
        groundTop: '#4ade80',
        groundBody: '#c28550',
        accentColor: '#0284c7',
        finishX: 4300,
        badgeIcon: '🏠',
        platforms: [
          { id: 'bay-p1', x: -120, width: 1020, topY: 0, style: 'grass' },
          // Forgiving gap 1 (width 130)
          { id: 'bay-p2', x: 1030, width: 820, topY: 0, style: 'boardwalk' },
          // Raised dock step
          { id: 'bay-step1', x: 1290, width: 220, topY: 78, style: 'deck' },
          // Forgiving gap 2 (width 140)
          { id: 'bay-p3', x: 1990, width: 1040, topY: 0, style: 'grass' },
          { id: 'bay-step2', x: 2440, width: 240, topY: 88, style: 'deck' },
          // Gap 3 (width 135)
          { id: 'bay-p4', x: 3165, width: 1450, topY: 0, style: 'grass' },
        ],
        obstacles: [
          // Attached cone + seagull perched above cone
          { id: 'bay-o1', kind: 'cone', x: 520, y: 0, width: 42, height: 50, attachedTop: 'seagull' },
          { id: 'bay-o2', kind: 'hydrant', x: 1180, y: 0, width: 44, height: 56 },
          { id: 'bay-o3', kind: 'crate', x: 1620, y: 0, width: 56, height: 54, attachedTop: 'crab' },
          { id: 'bay-o4', kind: 'puddle', x: 2180, y: 0, width: 92, height: 18, isWater: true },
          { id: 'bay-o5', kind: 'cone', x: 2790, y: 0, width: 42, height: 50 },
          { id: 'bay-o6', kind: 'crate', x: 3420, y: 0, width: 58, height: 56, attachedTop: 'crab' },
          { id: 'bay-o7', kind: 'hydrant', x: 3820, y: 0, width: 44, height: 56 },
        ],
        enemies: [
          { id: 'bay-e1', kind: 'crab', baseX: 740, minX: 660, maxX: 830, y: 0, speed: 58, width: 44, height: 34 },
          { id: 'bay-e2', kind: 'seagull', baseX: 1460, minX: 1360, maxX: 1550, y: 128, speed: 75, width: 46, height: 34, flying: true },
          { id: 'bay-e3', kind: 'robodog', baseX: 2560, minX: 2450, maxX: 2700, y: 88, speed: 62, width: 46, height: 40 },
          { id: 'bay-e4', kind: 'crab', baseX: 3630, minX: 3530, maxX: 3740, y: 0, speed: 68, width: 44, height: 34 },
        ],
        treats: [
          { id: 'bt1', x: 420, y: 34 },
          { id: 'bt2', x: 520, y: 112 },
          { id: 'bt3', x: 965, y: 86 },
          { id: 'bt4', x: 1380, y: 120 },
          { id: 'bt5', x: 1920, y: 92 },
          { id: 'bt6', x: 2550, y: 136 },
          { id: 'bt7', x: 3100, y: 88 },
          { id: 'bt8', x: 3630, y: 92 },
          { id: 'bt9', x: 4020, y: 40 },
        ],
      },
      {
        id: 'the-city',
        name: 'The City',
        subtitle: 'Adventure City Streets',
        theme: 'city',
        skyTop: '#60a5fa',
        skyBottom: '#dbeafe',
        groundTop: '#64748b',
        groundBody: '#334155',
        accentColor: '#6366f1',
        finishX: 4450,
        badgeIcon: '🏙️',
        platforms: [
          { id: 'city-p1', x: -120, width: 980, topY: 0, style: 'road' },
          { id: 'city-p2', x: 1005, width: 920, topY: 0, style: 'road' },
          { id: 'city-bus', x: 1320, width: 240, topY: 86, style: 'steel' },
          { id: 'city-p3', x: 2075, width: 1020, topY: 0, style: 'road' },
          { id: 'city-ledge', x: 2490, width: 220, topY: 94, style: 'steel' },
          { id: 'city-p4', x: 3240, width: 1500, topY: 0, style: 'road' },
        ],
        obstacles: [
          { id: 'city-o1', kind: 'barrier', x: 510, y: 0, width: 58, height: 50, attachedTop: 'pigeon' },
          { id: 'city-o2', kind: 'taxi', x: 1140, y: 0, width: 78, height: 52 },
          { id: 'city-o3', kind: 'steam', x: 1690, y: 0, width: 52, height: 62 },
          { id: 'city-o4', kind: 'puddle', x: 2260, y: 0, width: 94, height: 18, isWater: true },
          { id: 'city-o5', kind: 'barrier', x: 2860, y: 0, width: 58, height: 50, attachedTop: 'robocat' },
          { id: 'city-o6', kind: 'taxi', x: 3500, y: 0, width: 78, height: 52 },
          { id: 'city-o7', kind: 'steam', x: 3940, y: 0, width: 52, height: 62 },
        ],
        enemies: [
          { id: 'city-e1', kind: 'robocat', baseX: 730, minX: 640, maxX: 810, y: 0, speed: 70, width: 46, height: 38 },
          { id: 'city-e2', kind: 'pigeon', baseX: 1450, minX: 1330, maxX: 1580, y: 140, speed: 84, width: 44, height: 32, flying: true },
          { id: 'city-e3', kind: 'tire', baseX: 2630, minX: 2510, maxX: 2770, y: 0, speed: 88, width: 42, height: 42 },
          { id: 'city-e4', kind: 'robocat', baseX: 3730, minX: 3630, maxX: 3840, y: 0, speed: 76, width: 46, height: 38 },
        ],
        treats: [
          { id: 'ct1', x: 400, y: 34 },
          { id: 'ct2', x: 510, y: 116 },
          { id: 'ct3', x: 935, y: 88 },
          { id: 'ct4', x: 1430, y: 130 },
          { id: 'ct5', x: 2000, y: 92 },
          { id: 'ct6', x: 2595, y: 140 },
          { id: 'ct7', x: 3170, y: 88 },
          { id: 'ct8', x: 3730, y: 95 },
          { id: 'ct9', x: 4160, y: 40 },
        ],
      },
      {
        id: 'dino-island',
        name: 'Dino Island',
        subtitle: 'Jungle & Volcano Trail',
        theme: 'dino',
        skyTop: '#2dd4bf',
        skyBottom: '#fef08a',
        groundTop: '#16a34a',
        groundBody: '#78350f',
        accentColor: '#15803d',
        finishX: 4550,
        badgeIcon: '🦕',
        platforms: [
          { id: 'dino-p1', x: -120, width: 960, topY: 0, style: 'jungle' },
          { id: 'dino-p2', x: 990, width: 920, topY: 0, style: 'jungle' },
          { id: 'dino-log', x: 1320, width: 230, topY: 84, style: 'log' },
          { id: 'dino-p3', x: 2060, width: 1020, topY: 0, style: 'jungle' },
          { id: 'dino-rock', x: 2490, width: 220, topY: 92, style: 'stone' },
          { id: 'dino-p4', x: 3230, width: 1620, topY: 0, style: 'jungle' },
        ],
        obstacles: [
          { id: 'dino-o1', kind: 'boulder', x: 500, y: 0, width: 58, height: 54, attachedTop: 'pterodactyl' },
          { id: 'dino-o2', kind: 'geyser', x: 1160, y: 0, width: 48, height: 64 },
          { id: 'dino-o3', kind: 'puddle', x: 1650, y: 0, width: 98, height: 18, isWater: true },
          { id: 'dino-o4', kind: 'boulder', x: 2290, y: 0, width: 58, height: 54 },
          { id: 'dino-o5', kind: 'totem', x: 2900, y: 0, width: 48, height: 66, attachedTop: 'baby-dino' },
          { id: 'dino-o6', kind: 'geyser', x: 3560, y: 0, width: 48, height: 64 },
          { id: 'dino-o7', kind: 'boulder', x: 3990, y: 0, width: 58, height: 54 },
        ],
        enemies: [
          { id: 'dino-e1', kind: 'baby-dino', baseX: 720, minX: 620, maxX: 800, y: 0, speed: 68, width: 52, height: 42 },
          { id: 'dino-e2', kind: 'pterodactyl', baseX: 1450, minX: 1320, maxX: 1600, y: 145, speed: 90, width: 56, height: 34, flying: true },
          { id: 'dino-e3', kind: 'raptor', baseX: 2600, minX: 2490, maxX: 2710, y: 92, speed: 74, width: 50, height: 42 },
          { id: 'dino-e4', kind: 'baby-dino', baseX: 3770, minX: 3660, maxX: 3890, y: 0, speed: 78, width: 52, height: 42 },
        ],
        treats: [
          { id: 'dt1', x: 390, y: 34 },
          { id: 'dt2', x: 500, y: 120 },
          { id: 'dt3', x: 915, y: 90 },
          { id: 'dt4', x: 1430, y: 132 },
          { id: 'dt5', x: 1985, y: 90 },
          { id: 'dt6', x: 2600, y: 142 },
          { id: 'dt7', x: 3155, y: 88 },
          { id: 'dt8', x: 3770, y: 96 },
          { id: 'dt9', x: 4240, y: 40 },
        ],
      },
      {
        id: 'pirate-ship',
        name: 'Pirate Ship',
        subtitle: 'High-Seas Galleon Deck',
        theme: 'pirate',
        skyTop: '#0284c7',
        skyBottom: '#fde68a',
        groundTop: '#b45309',
        groundBody: '#78350f',
        accentColor: '#d97706',
        finishX: 4600,
        badgeIcon: '🏴‍☠️',
        platforms: [
          { id: 'ship-p1', x: -120, width: 970, topY: 0, style: 'shipdeck' },
          { id: 'ship-p2', x: 995, width: 930, topY: 0, style: 'shipdeck' },
          { id: 'ship-plank', x: 1310, width: 240, topY: 86, style: 'plank' },
          { id: 'ship-p3', x: 2070, width: 1020, topY: 0, style: 'shipdeck' },
          { id: 'ship-bridge', x: 2480, width: 240, topY: 96, style: 'plank' },
          { id: 'ship-p4', x: 3235, width: 1680, topY: 0, style: 'shipdeck' },
        ],
        obstacles: [
          { id: 'ship-o1', kind: 'barrel', x: 510, y: 0, width: 52, height: 56, attachedTop: 'parrot' },
          { id: 'ship-o2', kind: 'cannon', x: 1150, y: 0, width: 64, height: 50 },
          { id: 'ship-o3', kind: 'puddle', x: 1680, y: 0, width: 96, height: 18, isWater: true },
          { id: 'ship-o4', kind: 'barrel', x: 2290, y: 0, width: 52, height: 56, attachedTop: 'crab' },
          { id: 'ship-o5', kind: 'anchor', x: 2910, y: 0, width: 50, height: 60 },
          { id: 'ship-o6', kind: 'barrel', x: 3560, y: 0, width: 52, height: 56, attachedTop: 'parrot' },
          { id: 'ship-o7', kind: 'cannon', x: 4010, y: 0, width: 64, height: 50 },
        ],
        enemies: [
          { id: 'ship-e1', kind: 'pirate-crab', baseX: 730, minX: 640, maxX: 810, y: 0, speed: 70, width: 46, height: 34 },
          { id: 'ship-e2', kind: 'parrot', baseX: 1450, minX: 1310, maxX: 1580, y: 142, speed: 92, width: 46, height: 34, flying: true },
          { id: 'ship-e3', kind: 'cannonball', baseX: 2630, minX: 2510, maxX: 2770, y: 0, speed: 94, width: 40, height: 40 },
          { id: 'ship-e4', kind: 'pirate-crab', baseX: 3780, minX: 3670, maxX: 3900, y: 0, speed: 78, width: 46, height: 34 },
        ],
        treats: [
          { id: 'st1', x: 400, y: 34 },
          { id: 'st2', x: 510, y: 120 },
          { id: 'st3', x: 925, y: 90 },
          { id: 'st4', x: 1430, y: 132 },
          { id: 'st5', x: 1995, y: 92 },
          { id: 'st6', x: 2600, y: 144 },
          { id: 'st7', x: 3165, y: 88 },
          { id: 'st8', x: 3780, y: 96 },
          { id: 'st9', x: 4290, y: 40 },
        ],
      },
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
    if (sim.jumpBufferTimer > 0 && (sim.onGround || sim.coyoteTimer > 0)) {
      sim.vy = pup.jumpVel;
      sim.onGround = false;
      sim.coyoteTimer = 0;
      sim.jumpBufferTimer = 0;
      sim.squashX = 0.84;
      sim.squashY = 1.22;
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
    sim.x += sim.vx * dt;
    sim.vy -= BASE_GRAVITY * gravScale * dt;
    sim.y += sim.vy * dt;

    // Resolve platform landings (one-way top landing for raised steps, solid deck for main platforms)
    let landedPlatform = null;
    const halfFoot = DEFAULT_PUP_WIDTH * pup.scale * 0.34;
    if (sim.vy <= 0) {
      for (let i = 0; i < level.platforms.length; i += 1) {
        const plat = level.platforms[i];
        if (sim.x + halfFoot >= plat.x && sim.x - halfFoot <= plat.x + plat.width) {
          if (prevY >= plat.topY - 8 && sim.y <= plat.topY) {
            if (!landedPlatform || plat.topY > landedPlatform.topY) {
              landedPlatform = plat;
            }
          }
        }
      }
    }

    if (landedPlatform) {
      const wasAirborne = !sim.onGround && sim.vy < -160;
      sim.y = landedPlatform.topY;
      sim.vy = 0;
      sim.onGround = true;
      sim.coyoteTimer = COYOTE_TIME_SEC;
      if (wasAirborne) {
        sim.squashX = 1.18;
        sim.squashY = 0.82;
        events.push({ type: 'land', x: sim.x, y: sim.y });
      }
      // Update last safe ground checkpoint safely inset from the gap edge!
      const margin = 42;
      const safeMin = landedPlatform.x + margin;
      const safeMax = landedPlatform.x + landedPlatform.width - 78;
      if (safeMax > safeMin && sim.x >= safeMin && sim.x <= safeMax) {
        const nearHazard = level.obstacles.some(
          (obs) => Math.abs(obs.x - sim.x) < 62 && Math.abs(obs.y - landedPlatform.topY) < 20
        );
        if (!nearHazard) {
          sim.safeX = sim.x;
          sim.safeY = landedPlatform.topY;
        }
      }
    } else {
      sim.onGround = false;
      if (sim.coyoteTimer > 0) {
        sim.coyoteTimer = Math.max(0, sim.coyoteTimer - dt);
      }
    }

    // Immediate forgiving respawn right where they fell from if falling into a pit!
    if (sim.y < PIT_FALL_Y) {
      sim.x = sim.safeX;
      sim.y = sim.safeY + 12;
      sim.vy = 0;
      sim.stumbleTimer = 0;
      sim.invulnTimer = INVULN_DURATION_SEC;
      sim.respawnFlashTimer = 0.9;
      sim.respawnCount += 1;
      sim.squashX = 0.9;
      sim.squashY = 1.12;
      events.push({ type: 'respawn', x: sim.x, y: sim.y });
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

  function matchGlbPupSubtreeNamePure(nodeName) {
    if (!nodeName || typeof nodeName !== 'string') return null;
    const lower = nodeName.toLowerCase();
    for (let i = 0; i < PUPS.length; i += 1) {
      const pup = PUPS[i];
      for (let j = 0; j < pup.glbAliases.length; j += 1) {
        if (lower.includes(pup.glbAliases[j])) {
          return pup.id;
        }
      }
    }
    return null;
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
    GLB_PACK_URL,
    PUPS,
    LEVELS,
    getPupById,
    getLevelById,
    createSimulationState,
    queueJump,
    getPupHitbox,
    stepSimulation,
    matchGlbPupSubtreeNamePure,
    computeGlbNormalizeScalePure,
    resolvePwaInstallUiState,
    shouldRequestAndroidImmersiveFullscreenPure,
  };

  root.PawAdventureRules = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

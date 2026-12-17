// Pure, deterministic economy, conveyor, pup upgrades & offline rules for Pup Treat Factory
(function (root) {
  const SAVE_KEY = 'pup_treat_factory_save_v1';
  const MODEL_CACHE_NAME = 'paw-treat-factory-models-v2';

  const PUPS = [
    {
      id: 'chase',
      name: 'Chase',
      role: 'Speedy Chomper',
      icon: '🚓',
      colorPrimary: '#2563eb',
      colorSecondary: '#1e3a8a',
      colorAccent: '#facc15',
      furColor: '#9a5b25',
      muzzleColor: '#efc086',
      hatType: 'police',
      earType: 'pointy',
      scale: 1.14,
      modelUrl: "/models/paw-patrol/chase.glb",
      mightyModelUrl: "/models/paw-patrol/chase__mighty.glb",
      baseIntervalSec: 3.6,
      baseBites: 1,
      stationPos: { row: 0, col: 0, beltX: 0.22 },
      upgrades: {
        autoEat: { name: 'Sirens On! Auto-Eat', icon: '🤖', desc: 'Chase eats treats automatically, even offline!', baseCost: 24, maxLevel: 1 },
        fasterEat: { name: 'Turbo Paws', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 42, costMult: 4.8, maxLevel: 15 },
        multiBite: { name: 'Double Crunch', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 85, costMult: 5.8, maxLevel: 20 },
        treatPower: { name: 'Police Badge Bonus', icon: '⭐', desc: 'Treats worth 1.1x more!', baseCost: 160, costMult: 6.5, maxLevel: 25 },
        mighty: { name: 'Mighty Chase', icon: '⚡', desc: 'Unlocks Mighty Form! 2x total treat output!', baseCost: 85000000000, maxLevel: 1, requiresAutoEat: true },
      },
    },
    {
      id: 'marshall',
      name: 'Marshall',
      role: 'Firehouse Foodie',
      icon: '🚒',
      colorPrimary: '#ef4444',
      colorSecondary: '#991b1b',
      colorAccent: '#fde047',
      furColor: '#f8fafc',
      muzzleColor: '#ffffff',
      hatType: 'fire',
      earType: 'floppy',
      scale: 1.18,
      modelUrl: "/models/paw-patrol/marshall.glb",
      mightyModelUrl: "/models/paw-patrol/marshall_mighty.glb",
      baseIntervalSec: 4.0,
      baseBites: 1,
      stationPos: { row: 0, col: 1, beltX: 0.5 },
      upgrades: {
        autoEat: { name: 'Firehouse Auto-Bowl', icon: '🤖', desc: 'Marshall auto-eats day & night!', baseCost: 210, maxLevel: 1 },
        fasterEat: { name: 'Ladder Dash', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 340, costMult: 4.9, maxLevel: 16 },
        multiBite: { name: 'Hydrant Gulp', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 620, costMult: 5.9, maxLevel: 20 },
        treatPower: { name: 'Dalmatian Delight', icon: '⭐', desc: 'Treats worth 1.14x more!', baseCost: 1150, costMult: 6.6, maxLevel: 25 },
        mighty: { name: 'Mighty Marshall', icon: '⚡', desc: 'Unlocks Mighty Form! 2x total treat output!', baseCost: 720000000000, maxLevel: 1, requiresAutoEat: true },
      },
    },
    {
      id: 'skye',
      name: 'Skye',
      role: 'Sky Swooper',
      icon: '🚁',
      colorPrimary: '#ec4899',
      colorSecondary: '#9d174d',
      colorAccent: '#67e8f9',
      furColor: '#d9a473',
      muzzleColor: '#f8dfc2',
      hatType: 'pilot',
      earType: 'curly',
      scale: 1.02,
      mightyScaleMult: 2.4,
      modelUrl: "/models/paw-patrol/skye.glb",
      mightyModelUrl: "/models/paw-patrol/might_skye.glb",
      baseIntervalSec: 3.8,
      baseBites: 1,
      stationPos: { row: 0, col: 2, beltX: 0.78 },
      upgrades: {
        autoEat: { name: 'Winged Auto-Snack', icon: '🤖', desc: 'Skye swoops treats automatically!', baseCost: 1500, maxLevel: 1 },
        fasterEat: { name: 'Propeller Spin', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 2400, costMult: 4.9, maxLevel: 16 },
        multiBite: { name: 'Airborne Grab', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 4400, costMult: 6.0, maxLevel: 20 },
        treatPower: { name: 'Cloud Berry Charm', icon: '⭐', desc: 'Treats worth 1.18x more!', baseCost: 8200, costMult: 6.7, maxLevel: 25 },
        mighty: { name: 'Mighty Skye', icon: '⚡', desc: 'Unlocks Mighty Form! 2x total treat output!', baseCost: 5800000000000, maxLevel: 1, requiresAutoEat: true },
      },
    },
    {
      id: 'rubble',
      name: 'Rubble',
      role: 'Big Belly Builder',
      icon: '🚜',
      colorPrimary: '#eab308',
      colorSecondary: '#a16207',
      colorAccent: '#334155',
      furColor: '#d7a86e',
      muzzleColor: '#f5dec0',
      hatType: 'builder',
      earType: 'floppy',
      scale: 1.24,
      modelUrl: "/models/paw-patrol/rubble.glb",
      mightyModelUrl: "/models/paw-patrol/might_rubble.glb",
      baseIntervalSec: 4.4,
      baseBites: 1,
      stationPos: { row: 1, col: 0, beltX: 0.22 },
      upgrades: {
        autoEat: { name: 'Scooper Auto-Feed', icon: '🤖', desc: 'Rubble scoops treats automatically!', baseCost: 11000, maxLevel: 1 },
        fasterEat: { name: 'Digger Speed', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 18000, costMult: 5.0, maxLevel: 17 },
        multiBite: { name: 'Bulldozer Scoop', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 34000, costMult: 6.1, maxLevel: 20 },
        treatPower: { name: 'Snack Lover Gold', icon: '⭐', desc: 'Treats worth 1.22x more!', baseCost: 64000, costMult: 6.8, maxLevel: 25 },
        mighty: { name: 'Mighty Rubble', icon: '⚡', desc: 'Unlocks Mighty Form! 2x total treat output!', baseCost: 48000000000000, maxLevel: 1, requiresAutoEat: true },
      },
    },
    {
      id: 'rocky',
      name: 'Rocky',
      role: 'Clever Tinker Pup',
      icon: '♻️',
      colorPrimary: '#22c55e',
      colorSecondary: '#15803d',
      colorAccent: '#bef264',
      furColor: '#9c8b83',
      muzzleColor: '#e2d7d2',
      hatType: 'cap',
      earType: 'mixed',
      scale: 1.12,
      modelUrl: "/models/paw-patrol/rocky.glb",
      mightyModelUrl: "/models/paw-patrol/rocky_moto.glb",
      baseIntervalSec: 4.2,
      baseBites: 1,
      stationPos: { row: 1, col: 1, beltX: 0.5 },
      upgrades: {
        autoEat: { name: 'Robo-Bowl Arm', icon: '🤖', desc: 'Rocky builds an automatic feeder!', baseCost: 85000, maxLevel: 1 },
        fasterEat: { name: 'Wrench Tune-Up', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 140000, costMult: 5.1, maxLevel: 17 },
        multiBite: { name: 'Super Grabber', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 270000, costMult: 6.2, maxLevel: 20 },
        treatPower: { name: 'Eco Mint Glaze', icon: '⭐', desc: 'Treats worth 1.26x more!', baseCost: 520000, costMult: 6.9, maxLevel: 25 },
        mighty: { name: 'Mighty Rocky', icon: '⚡', desc: 'Unlocks Mighty Form! 2x total treat output!', baseCost: 390000000000000, maxLevel: 1, requiresAutoEat: true },
      },
    },
    {
      id: 'zuma',
      name: 'Zuma',
      role: 'Splash Snacker',
      icon: '🚤',
      colorPrimary: '#f97316',
      colorSecondary: '#9a3412',
      colorAccent: '#38bdf8',
      furColor: '#b56e35',
      muzzleColor: '#e8b384',
      hatType: 'water',
      earType: 'floppy',
      scale: 1.14,
      modelUrl: "/models/paw-patrol/zuma.glb",
      mightyModelUrl: "/models/paw-patrol/might_zuma.glb",
      baseIntervalSec: 4.0,
      baseBites: 1,
      stationPos: { row: 1, col: 2, beltX: 0.78 },
      upgrades: {
        autoEat: { name: 'Hovercraft Feeder', icon: '🤖', desc: 'Zuma rides & eats automatically!', baseCost: 750000, maxLevel: 1 },
        fasterEat: { name: 'Jet Splash Chomp', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 1200000, costMult: 5.2, maxLevel: 16 },
        multiBite: { name: 'Tidal Wave Bite', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 2300000, costMult: 6.3, maxLevel: 20 },
        treatPower: { name: 'Ocean Berry Feast', icon: '⭐', desc: 'Treats worth 1.3x more!', baseCost: 4500000, costMult: 7.0, maxLevel: 25 },
        mighty: { name: 'Mighty Zuma', icon: '⚡', desc: 'Unlocks Mighty Form! 2x total treat output!', baseCost: 3200000000000000, maxLevel: 1, requiresAutoEat: true },
      },
    },
  ];

  const PUP_MAP = Object.fromEntries(PUPS.map((p) => [p.id, p]));

  // Exactly 16 Factory Upgrades paced 60% slower so progression stays rewarding over months
  const FACTORY_UPGRADES = [
    { id: 'warm-ovens', name: 'Warm Ovens', icon: '🔥', desc: 'Belts move 15% faster & glowing ovens bake bigger!', cost: 35, effect: { speedMult: 1.15, sizeScale: 1.05 } },
    { id: 'butter-mixer', name: 'Butter Dough Mixer', icon: '🥣', desc: 'Adds a Lookout Dough Mixer! +1 extra treat value!', cost: 110, effect: { flatValueAdd: 1, sizeScale: 1.08 } },
    { id: 'red-treat-hopper', name: 'RedBerry Treat Vat', icon: '🍓', desc: 'Adds berry vat! 10% chance for Red Treat worth 5x!', cost: 380, effect: { redChanceAdd: 0.1, redMult: 5 } },
    { id: 'lookout-slide', name: 'Lookout Treat Slide', icon: '🛝', desc: 'Builds the purple Lookout Slide! +25% more treats!', cost: 1300, effect: { spawnRateMult: 1.25 } },
    { id: 'peanut-glaze', name: 'Crunchy Peanut Glaze', icon: '🥜', desc: 'Adds glaze arches! Coated treats worth 1.5x!', cost: 4600, effect: { valueMult: 1.5, sizeScale: 1.1 } },
    { id: 'berry-dipper', name: 'Extra RedBerry Dip', icon: '🍒', desc: 'Adds twin berry tanks! +10% Red 5x Treat chance!', cost: 18000, effect: { redChanceAdd: 0.1 } },
    { id: 'turbo-rollers', name: 'Turbo Belt Rollers', icon: '⚡', desc: 'Adds turbo cyan rollers! Belts roll 25% faster!', cost: 85000, effect: { speedMult: 1.25 } },
    { id: 'jumbo-cutters', name: 'Jumbo Paw Cutters', icon: '🐾', desc: 'Adds paw stamper arches! Giant biscuits worth 1.8x!', cost: 450000, effect: { valueMult: 1.8, sizeScale: 1.14 } },
    { id: 'golden-vault', name: 'Golden Bone Vault', icon: '✨', desc: 'Adds golden vault! 6% Golden Treat worth 12x!', cost: 2800000, effect: { goldChanceAdd: 0.06, goldMult: 12 } },
    { id: 'twin-ovens', name: 'Twin Baking Ovens', icon: '🏭', desc: 'Tall double-decker ovens! +30% speed & treats!', cost: 18500000, effect: { speedMult: 1.3, spawnRateMult: 1.3 } },
    { id: 'super-red-syrup', name: 'Super Red Syrup', icon: '❤️', desc: 'Adds neon syrup pipes! +12% Red chance & Red = 8x!', cost: 140000000, effect: { redChanceAdd: 0.12, redMultSet: 8 } },
    { id: 'triple-frosting', name: 'Triple-Layer Icing', icon: '🧁', desc: 'Adds giant cake tower! Stacked treats worth 2x!', cost: 1200000000, effect: { valueMult: 2, sizeScale: 1.14 } },
    { id: 'royal-gold-press', name: 'Royal Gold Press', icon: '👑', desc: 'Royal crown ovens & gold pillars! Gold = 25x!', cost: 15000000000, effect: { goldChanceAdd: 0.08, goldMultSet: 25 } },
    { id: 'rocket-belts', name: 'Rocket Belt Turbines', icon: '🚀', desc: 'Adds rocket thrusters! 35% faster & 2.5x treat size!', cost: 280000000000, effect: { speedMult: 1.35, valueMult: 2.5 } },
    { id: 'rainbow-foundry', name: 'Rainbow Bark Foundry', icon: '🌈', desc: 'Spans a giant Lookout rainbow! 4% Rainbow = 60x!', cost: 6500000000000, effect: { rainbowChanceAdd: 0.04, rainbowMult: 60 } },
    { id: 'lookout-bakery', name: 'Lookout Grand Bakery', icon: '🏰', desc: 'Golden floor & star crown! 5x Cosmic Treat Feast!', cost: 220000000000000, effect: { valueMult: 5, sizeScale: 1.2 } },
  ];

  const FACTORY_MAP = Object.fromEntries(FACTORY_UPGRADES.map((u) => [u.id, u]));

  // 9 Help Wanted Characters (models under ../../models/paw-patrol/*.glb) that walk/scurry behind the pups
  // Synchronized scurrySpeed keeps staggered phase offsets locked permanently so helpers never overtake/bunch up
  const HELPERS = [
    {
      id: 'robo_dog',
      name: 'Robo-Dog',
      role: 'Turbo Fetcher',
      icon: '🤖',
      desc: 'Zooms back & forth gobbling treats!',
      modelUrl: "/models/paw-patrol/robo_dog.glb",
      scale: 0.84,
      modelFacingYaw: 0,
      walkKind: 'quadruped',
      cost: 600,
      baseTreatsPerSec: 1.8,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.6,
      colorPrimary: '#94a3b8',
    },
    {
      id: 'cali',
      name: 'Cali',
      role: 'Sassy Snacker',
      icon: '🐱',
      desc: 'Katie’s kitty dashes for treats!',
      modelUrl: "/models/paw-patrol/cali_katies_kitty.glb",
      scale: 0.72,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'quadruped',
      cost: 5400,
      baseTreatsPerSec: 5,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.5,
      colorPrimary: '#a855f7',
    },
    {
      id: 'monkey',
      name: 'Mandy',
      role: 'Monkey Dasher',
      icon: '🐒',
      desc: 'Scampers wildly for extra snacks!',
      modelUrl: "/models/paw-patrol/monkey.glb",
      scale: 0.78,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'quadruped',
      cost: 44000,
      baseTreatsPerSec: 14,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.4,
      colorPrimary: '#b45309',
    },
    {
      id: 'captain_turbot',
      name: "Cap'n Turbot",
      role: 'Sea Biscuit Mate',
      icon: '⚓',
      desc: 'Walks across deck for treats!',
      modelUrl: "/models/paw-patrol/captain_turbot.glb",
      scale: 1.16,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'humanoid',
      armDropRad: 1.24,
      cost: 400000,
      baseTreatsPerSec: 40,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.55,
      colorPrimary: '#0284c7',
    },
    {
      id: 'katie',
      name: 'Katie',
      role: 'Pet Parlor Chef',
      icon: '🎀',
      desc: 'Speeds treats to every hungry pup!',
      modelUrl: "/models/paw-patrol/katie.glb",
      scale: 1.14,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 3800000,
      baseTreatsPerSec: 115,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.45,
      colorPrimary: '#ec4899',
    },
    {
      id: 'carlos',
      name: 'Carlos',
      role: 'Jungle Sprinter',
      icon: '🌴',
      desc: 'Dashes back and forth with snacks!',
      modelUrl: "/models/paw-patrol/carlos_paw_patrol.glb",
      scale: 1.12,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 40000000,
      baseTreatsPerSec: 320,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.35,
      colorPrimary: '#16a34a',
    },
    {
      id: 'princess',
      name: 'Princess',
      role: 'Royal Treat Taster',
      icon: '👑',
      desc: 'Royal Barkingburg treat speed-run!',
      modelUrl: "/models/paw-patrol/princess_of_barkingburg.glb",
      scale: 1.08,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'humanoid',
      armDropRad: 0.88,
      cost: 500000000,
      baseTreatsPerSec: 900,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.4,
      colorPrimary: '#db2777',
    },
    {
      id: 'humdinger',
      name: 'Humdinger',
      role: 'Sneaky Snatcher',
      icon: '🎩',
      desc: 'Frantically swipes huge treat piles!',
      modelUrl: "/models/paw-patrol/humdinger_paw_patrol_movie.glb",
      scale: 1.16,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 8500000000,
      baseTreatsPerSec: 2500,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.25,
      colorPrimary: '#7e22ce',
    },
    {
      id: 'ryder',
      name: 'Ryder',
      role: 'Lookout Leader',
      icon: '📱',
      desc: 'Leads an unstoppable treat frenzy!',
      modelUrl: "/models/paw-patrol/ryder_from_paw_patrol.glb",
      scale: 1.18,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 185000000000,
      baseTreatsPerSec: 7000,
      scurrySpeed: 5.85,
      eatIntervalSec: 1.2,
      colorPrimary: '#ef4444',
    },
  ];

  // Shortest-to-tallest front-to-back lane ordering so shorter characters never hide behind taller ones
  const HELPER_LANE_ORDER = [
    'cali',
    'monkey',
    'robo_dog',
    'princess',
    'carlos',
    'katie',
    'captain_turbot',
    'humdinger',
    'ryder',
  ];

  const SCURRY_BOUND = 9.4;
  const SCURRY_SLOT_SEC = 3.5; // Half-cycle budget (waitTimer + crossTime = 3.5s -> zero long-term drift)
  const MAX_HELPER_START_VARIANCE_SEC = 0.5;
  const INIT_HELPER_DELAYS = [0.08, 0.12, 0.06, 0.1, 0.38, 0.08, 0.14, 0.36, 0.42];

  function createInitialHelperTimerState(h) {
    const laneIdx = Math.max(0, HELPER_LANE_ORDER.indexOf(h.id));
    const slotPhaseSec = ((laneIdx + 0.25) / HELPERS.length) * (SCURRY_SLOT_SEC * 2);
    const dir = slotPhaseSec < SCURRY_SLOT_SEC ? 1 : -1;
    const slotElapsed = slotPhaseSec % SCURRY_SLOT_SEC;
    const startDelay = INIT_HELPER_DELAYS[laneIdx % INIT_HELPER_DELAYS.length];
    const passSpeed = (SCURRY_BOUND * 2) / (SCURRY_SLOT_SEC - startDelay);
    const waitTimer = Math.max(0, startDelay - slotElapsed);
    const runElapsed = Math.max(0, slotElapsed - startDelay);
    const x =
      dir > 0
        ? Math.min(SCURRY_BOUND, -SCURRY_BOUND + runElapsed * passSpeed)
        : Math.max(-SCURRY_BOUND, SCURRY_BOUND - runElapsed * passSpeed);

    return {
      eatTimer: h.eatIntervalSec * 0.5,
      x,
      dir,
      waitTimer,
      passSpeed,
      lastStartDelay: startDelay,
    };
  }

  function stepSingleHelperMotion(ht, dt, rng = Math.random) {
    let rem = dt;
    let guard = 0;
    while (rem > 1e-6 && guard < 4) {
      guard += 1;
      if (ht.waitTimer > 0) {
        const spent = Math.min(rem, ht.waitTimer);
        ht.waitTimer -= spent;
        rem -= spent;
        if (rem <= 1e-6) break;
      }

      const speed = Math.max(4.5, Number(ht.passSpeed) || 5.85);
      const targetEdge = ht.dir > 0 ? SCURRY_BOUND : -SCURRY_BOUND;
      const distToEdge = Math.abs(targetEdge - ht.x);
      const timeToEdge = distToEdge / speed;

      if (rem < timeToEdge) {
        ht.x += ht.dir * speed * rem;
        rem = 0;
      } else {
        rem -= timeToEdge;
        ht.x = targetEdge;
        ht.dir = ht.dir > 0 ? -1 : 1;
        const r = Math.min(1, Math.max(0, Number(typeof rng === 'function' ? rng() : Math.random()) || 0));
        const nextDelay = r * MAX_HELPER_START_VARIANCE_SEC;
        ht.waitTimer = nextDelay;
        ht.lastStartDelay = nextDelay;
        ht.passSpeed = (SCURRY_BOUND * 2) / Math.max(2.4, SCURRY_SLOT_SEC - nextDelay);
      }
    }
  }

  const HELPER_MAP = Object.fromEntries(HELPERS.map((h) => [h.id, h]));

  // Precompute smooth exponential per-upgrade acquisition multipliers targeting ~6 months (180 days)
  const UPGRADE_STEP_LOG_MULT = (() => {
    const ordered = [];
    for (let i = 0; i < PUPS.length; i += 1) {
      const p = PUPS[i];
      const keys = Object.keys(p.upgrades);
      for (let j = 0; j < keys.length; j += 1) {
        const k = keys[j];
        const spec = p.upgrades[k];
        const startLv = p.id === 'chase' && k === 'autoEat' ? 1 : 0;
        for (let lv = startLv; lv < spec.maxLevel; lv += 1) {
          const cost =
            k === 'autoEat' || k === 'mighty'
              ? spec.baseCost
              : Math.round(spec.baseCost * Math.pow(spec.costMult || 4, lv));
          ordered.push({ id: `${p.id}.${k}.${lv + 1}`, cost });
        }
      }
    }
    for (let i = 0; i < FACTORY_UPGRADES.length; i += 1) {
      ordered.push({ id: `fac.${FACTORY_UPGRADES[i].id}`, cost: FACTORY_UPGRADES[i].cost });
    }
    for (let i = 0; i < HELPERS.length; i += 1) {
      ordered.push({ id: `help.${HELPERS[i].id}`, cost: HELPERS[i].cost });
    }
    ordered.sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));

    const anchorRate = 1 / PUPS[0].baseIntervalSec; // Chase base auto rate (0.2778/s)
    const dt1 = ordered[0].cost / anchorRate; // 126s
    const targetTotalSec = 180 * 86400; // 6 months
    let lo = 1.001;
    let hi = 1.05;
    for (let it = 0; it < 60; it += 1) {
      const mid = (lo + hi) * 0.5;
      let sum = 0;
      for (let k = 0; k < ordered.length; k += 1) sum += dt1 * Math.pow(mid, k);
      if (sum < targetTotalSec) lo = mid;
      else hi = mid;
    }
    const r = (lo + hi) * 0.5;

    const map = Object.create(null);
    let prevTps = anchorRate;
    for (let k = 0; k < ordered.length; k += 1) {
      let nextTps;
      if (k + 1 < ordered.length) {
        const nextDt = dt1 * Math.pow(r, k + 1);
        const rawNext = ordered[k + 1].cost / nextDt;
        nextTps = Math.max(prevTps * 1.015, rawNext);
      } else {
        nextTps = prevTps * 1.25;
      }
      map[ordered[k].id] = Math.log(nextTps / prevTps);
      prevTps = nextTps;
    }
    return map;
  })();

  function getPupById(pupId) {
    return PUP_MAP[pupId] || PUPS[0];
  }

  function getHelperById(helperId) {
    return HELPER_MAP[helperId] || HELPERS[0];
  }

  const PARTY_TAP_TARGET = 18;
  const PARTY_DURATION_SEC = 10;
  const BALLOON_MAX_HITS = 3;
  const BALLOON_FIRST_SPAWN_SEC = 12;
  const BALLOON_RESPAWN_MIN_SEC = 24;
  const BALLOON_RESPAWN_MAX_SEC = 34;

  function createInitialBalloonState() {
    return {
      active: false,
      hits: 0,
      maxHits: BALLOON_MAX_HITS,
      x: -5.8,
      dir: 1,
      phase: 0,
      respawnTimer: BALLOON_FIRST_SPAWN_SEC,
    };
  }

  function createInitialState(nowMs = Date.now()) {
    const pupUpgrades = {};
    const pupTimers = {};
    PUPS.forEach((p) => {
      pupUpgrades[p.id] = {
        autoEat: 0,
        fasterEat: 0,
        multiBite: 0,
        treatPower: 0,
        mighty: 0,
      };
      pupTimers[p.id] = p.baseIntervalSec * 0.45;
    });

    const helperTimers = {};
    HELPERS.forEach((h) => {
      helperTimers[h.id] = createInitialHelperTimerState(h);
    });

    return {
      treats: 0,
      lifetimeTreats: 0,
      totalEatenCount: 0,
      selectedPupId: PUPS[0].id,
      factoryUnlocked: {},
      helpersUnlocked: {},
      helperTimers,
      pupUpgrades,
      pupTimers,
      lastSavedAt: nowMs,
      treatFraction: 0,
      beltItems: [],
      spawnAccumulator: 0,
      nextBeltId: 1,
      partyCharge: 0,
      partyTimerSec: 0,
      bonusBalloon: createInitialBalloonState(),
    };
  }

  function creditFractionalTreats(state, exactAmount) {
    const amt = Number(exactAmount) || 0;
    if (!state || !Number.isFinite(amt) || amt <= 0) return 0;
    const sum = (Number(state.treatFraction) || 0) + amt;
    const whole = Math.floor(sum);
    state.treatFraction = sum - whole;
    if (whole > 0) {
      state.treats += whole;
      state.lifetimeTreats += whole;
    }
    return whole;
  }

  function getFactoryModifiersPure(state) {
    const unlocked = (state && state.factoryUnlocked) || {};
    let speedMult = 1;
    let spawnRateMult = 1;
    let flatValueAdd = 0;
    let valueMult = 1;
    let sizeScale = 1;
    let redChance = 0;
    let redMult = 5;
    let goldChance = 0;
    let goldMult = 20;
    let rainbowChance = 0;
    let rainbowMult = 100;

    for (let i = 0; i < FACTORY_UPGRADES.length; i += 1) {
      const up = FACTORY_UPGRADES[i];
      if (!unlocked[up.id]) continue;
      const ef = up.effect;
      if (ef.speedMult) speedMult *= ef.speedMult;
      if (ef.spawnRateMult) spawnRateMult *= ef.spawnRateMult;
      if (ef.flatValueAdd) flatValueAdd += ef.flatValueAdd;
      if (ef.valueMult) valueMult *= ef.valueMult;
      if (ef.sizeScale) sizeScale *= ef.sizeScale;
      if (ef.redChanceAdd) redChance += ef.redChanceAdd;
      if (ef.redMult) redMult = Math.max(redMult, ef.redMult);
      if (ef.redMultSet) redMult = ef.redMultSet;
      if (ef.goldChanceAdd) goldChance += ef.goldChanceAdd;
      if (ef.goldMult) goldMult = Math.max(goldMult, ef.goldMult);
      if (ef.goldMultSet) goldMult = ef.goldMultSet;
      if (ef.rainbowChanceAdd) rainbowChance += ef.rainbowChanceAdd;
      if (ef.rainbowMult) rainbowMult = Math.max(rainbowMult, ef.rainbowMult);
    }

    redChance = Math.min(0.65, redChance);
    goldChance = Math.min(0.35, goldChance);
    rainbowChance = Math.min(0.18, rainbowChance);
    const baseValue = (1 + flatValueAdd) * valueMult;

    // Normalize probability sum cleanly below 1.0
    const totalSpecial = rainbowChance + goldChance + redChance;
    const scaleDown = totalSpecial > 0.9 ? 0.9 / totalSpecial : 1;
    const effRainbow = rainbowChance * scaleDown;
    const effGold = goldChance * scaleDown;
    const effRed = redChance * scaleDown;
    const normalChance = Math.max(0, 1 - (effRainbow + effGold + effRed));
    const expectedSpecialMult =
      normalChance * 1 + effRed * redMult + effGold * goldMult + effRainbow * rainbowMult;

    return {
      speedMult,
      spawnRateMult,
      baseValue,
      sizeScale: Math.min(2.2, sizeScale),
      redChance: effRed,
      redMult,
      goldChance: effGold,
      goldMult,
      rainbowChance: effRainbow,
      rainbowMult,
      expectedValuePerTreat: baseValue * expectedSpecialMult,
      unlockedCount: FACTORY_UPGRADES.filter((u) => Boolean(unlocked[u.id])).length,
    };
  }

  function getPupUpgradeCostPure(pupId, upgradeKey, currentLevel) {
    const pup = getPupById(pupId);
    const spec = pup.upgrades[upgradeKey];
    if (!spec) return Infinity;
    if (currentLevel >= spec.maxLevel) return Infinity;
    if (upgradeKey === 'autoEat' || upgradeKey === 'mighty') return spec.baseCost;
    return Math.round(spec.baseCost * Math.pow(spec.costMult || 4, currentLevel));
  }

  function getPupStatsPure(state, pupId) {
    const pup = getPupById(pupId);
    const levels = (state && state.pupUpgrades && state.pupUpgrades[pup.id]) || {};
    const autoEatUnlocked = (levels.autoEat || 0) >= 1;
    const mightyUnlocked = (levels.mighty || 0) >= 1;
    const fasterLv = levels.fasterEat || 0;
    const multiLv = levels.multiBite || 0;
    const powerLv = levels.treatPower || 0;

    const eatIntervalSec = Math.max(0.4, Math.round((pup.baseIntervalSec - fasterLv * 0.2) * 100) / 100);
    const bitesPerEat = pup.baseBites + multiLv;
    const powerSpec = pup.upgrades.treatPower;
    const perLvFactor = Number(powerSpec.desc.match(/([\d.]+)x/)?.[1]) || 1.1;
    const mightyMult = mightyUnlocked ? 2 : 1;
    const pupValueMult = Math.pow(perLvFactor, powerLv) * mightyMult;

    return {
      pup,
      autoEatUnlocked,
      mightyUnlocked,
      eatIntervalSec,
      bitesPerEat,
      pupValueMult,
      levels: {
        autoEat: autoEatUnlocked ? 1 : 0,
        fasterEat: fasterLv,
        multiBite: multiLv,
        treatPower: powerLv,
        mighty: mightyUnlocked ? 1 : 0,
      },
    };
  }

  function getProgressionAcqInfoPure(state) {
    let sumLog = 0;
    let unlockedCount = 0;
    let autoEatCount = 0;

    const pupUpgrades = (state && state.pupUpgrades) || {};
    for (let i = 0; i < PUPS.length; i += 1) {
      const p = PUPS[i];
      const lvMap = pupUpgrades[p.id];
      if (!lvMap) continue;
      if ((lvMap.autoEat || 0) >= 1) autoEatCount += 1;
      const keys = Object.keys(p.upgrades);
      for (let j = 0; j < keys.length; j += 1) {
        const k = keys[j];
        const lv = Math.max(0, Math.floor(Number(lvMap[k]) || 0));
        const startLv = p.id === 'chase' && k === 'autoEat' ? 1 : 0;
        for (let r = startLv; r < lv; r += 1) {
          const w = UPGRADE_STEP_LOG_MULT[`${p.id}.${k}.${r + 1}`];
          if (w !== undefined) {
            sumLog += w;
            unlockedCount += 1;
          }
        }
      }
    }

    const factoryUnlocked = (state && state.factoryUnlocked) || {};
    for (let i = 0; i < FACTORY_UPGRADES.length; i += 1) {
      const id = FACTORY_UPGRADES[i].id;
      if (!factoryUnlocked[id]) continue;
      const w = UPGRADE_STEP_LOG_MULT[`fac.${id}`];
      if (w !== undefined) {
        sumLog += w;
        unlockedCount += 1;
      }
    }

    const helpersUnlocked = (state && state.helpersUnlocked) || {};
    for (let i = 0; i < HELPERS.length; i += 1) {
      const id = HELPERS[i].id;
      if (!helpersUnlocked[id]) continue;
      const w = UPGRADE_STEP_LOG_MULT[`help.${id}`];
      if (w !== undefined) {
        sumLog += w;
        unlockedCount += 1;
      }
    }

    return {
      progMult: Math.exp(sumLog),
      unlockedCount,
      autoEatCount,
    };
  }

  function computeTotalAutoTreatsPerSecPure(state) {
    const factory = getFactoryModifiersPure(state);
    let rawPupTps = 0;
    let activeAutoPups = 0;
    let firstAutoPupRate = 0;
    let chaseAuto = false;
    for (let i = 0; i < PUPS.length; i += 1) {
      const stats = getPupStatsPure(state, PUPS[i].id);
      if (!stats.autoEatUnlocked) continue;
      activeAutoPups += 1;
      if (PUPS[i].id === 'chase') chaseAuto = true;
      if (firstAutoPupRate <= 0) firstAutoPupRate = 1 / PUPS[i].baseIntervalSec;
      const perBite = stats.bitesPerEat * factory.expectedValuePerTreat * stats.pupValueMult;
      rawPupTps += perBite / stats.eatIntervalSec;
    }

    const helpersMap = (state && state.helpersUnlocked) || {};
    let hiredHelpersCount = 0;
    let rawHelperTps = 0;
    for (let i = 0; i < HELPERS.length; i += 1) {
      const h = HELPERS[i];
      if (!helpersMap[h.id]) continue;
      hiredHelpersCount += 1;
      rawHelperTps += h.baseTreatsPerSec * factory.expectedValuePerTreat;
    }

    const rawSum = rawPupTps + rawHelperTps;
    const acq = getProgressionAcqInfoPure(state);
    let tps = 0;
    let helperTps = 0;
    if (activeAutoPups === 0 && hiredHelpersCount === 0) {
      tps = 0;
      helperTps = 0;
    } else if (activeAutoPups === 0) {
      // Helpers hired without any pup Auto-Eat enabled
      const otherFactor = acq.unlockedCount > 1 ? acq.progMult : 1;
      tps = rawHelperTps * otherFactor;
      helperTps = tps;
    } else {
      const anchor = chaseAuto ? 1 / PUPS[0].baseIntervalSec : firstAutoPupRate;
      tps = anchor * acq.progMult;
      helperTps = rawSum > 0 ? tps * (rawHelperTps / rawSum) : 0;
    }

    return { tps, activeAutoPups, hiredHelpersCount, helperTps, rawSum };
  }

  function rollTreatTypePure(factoryMods, rng = Math.random) {
    const r = rng();
    if (r < factoryMods.rainbowChance) {
      return { kind: 'rainbow', mult: factoryMods.rainbowMult };
    }
    if (r < factoryMods.rainbowChance + factoryMods.goldChance) {
      return { kind: 'gold', mult: factoryMods.goldMult };
    }
    if (r < factoryMods.rainbowChance + factoryMods.goldChance + factoryMods.redChance) {
      return { kind: 'red', mult: factoryMods.redMult };
    }
    return { kind: 'normal', mult: 1 };
  }

  function consumeBeltTreatsForPup(state, pup, stats, factoryMods, rng, scaleMult = 1) {
    const stationX = pup.stationPos.beltX;
    const row = pup.stationPos.row;
    const beltItems = state.beltItems || [];

    // Find treats closest to this pup's station in the same lane
    const nearbyIndices = [];
    for (let i = 0; i < beltItems.length; i += 1) {
      const item = beltItems[i];
      if (item.row === row && Math.abs(item.x - stationX) <= 0.24) {
        nearbyIndices.push({ idx: i, dist: Math.abs(item.x - stationX) });
      }
    }
    nearbyIndices.sort((a, b) => a.dist - b.dist);

    let gained = 0;
    let hitRed = false;
    let hitGold = false;
    let hitRainbow = false;
    const removeSet = new Set();
    const takeFromBelt = Math.min(stats.bitesPerEat, nearbyIndices.length);

    for (let k = 0; k < takeFromBelt; k += 1) {
      const idx = nearbyIndices[k].idx;
      const item = beltItems[idx];
      removeSet.add(idx);
      const val = factoryMods.baseValue * item.mult * stats.pupValueMult;
      gained += val;
      if (item.kind === 'red') hitRed = true;
      else if (item.kind === 'gold') hitGold = true;
      else if (item.kind === 'rainbow') hitRainbow = true;
    }

    if (removeSet.size > 0) {
      state.beltItems = beltItems.filter((_, i) => !removeSet.has(i));
    }

    // Also pull remaining bites straight out of the oven bowl so clicking NEVER yields zero!
    const remaining = stats.bitesPerEat - takeFromBelt;
    for (let k = 0; k < remaining; k += 1) {
      const rolled = rollTreatTypePure(factoryMods, rng);
      gained += factoryMods.baseValue * rolled.mult * stats.pupValueMult;
      if (rolled.kind === 'red') hitRed = true;
      else if (rolled.kind === 'gold') hitGold = true;
      else if (rolled.kind === 'rainbow') hitRainbow = true;
    }

    return {
      gained: Math.max(1, Math.round(gained * scaleMult)),
      specialKind: hitRainbow ? 'rainbow' : hitGold ? 'gold' : hitRed ? 'red' : 'normal',
      bites: stats.bitesPerEat,
    };
  }

  function tapPupPure(state, pupId, rng = Math.random) {
    const pup = getPupById(pupId);
    const factory = getFactoryModifiersPure(state);
    const stats = getPupStatsPure(state, pup.id);
    const acq = getProgressionAcqInfoPure(state);
    let tapScale = 1;
    if (acq.unlockedCount >= 3 || (acq.autoEatCount >= 1 && acq.unlockedCount >= 1)) {
      const tpsInfo = computeTotalAutoTreatsPerSecPure(state);
      const rawRef = Math.max(1 / PUPS[0].baseIntervalSec, tpsInfo.rawSum);
      tapScale = Math.max(1, tpsInfo.tps / rawRef);
    }
    const partyActive = (state.partyTimerSec || 0) > 0;
    const partyMult = partyActive ? 2 : 1;
    const res = consumeBeltTreatsForPup(state, pup, stats, factory, rng, tapScale * partyMult);
    state.treats += res.gained;
    state.lifetimeTreats += res.gained;
    state.totalEatenCount += res.bites;

    let partyTriggered = false;
    if (!partyActive) {
      state.partyCharge = (Number(state.partyCharge) || 0) + 1;
      if (state.partyCharge >= PARTY_TAP_TARGET) {
        state.partyCharge = 0;
        state.partyTimerSec = PARTY_DURATION_SEC;
        partyTriggered = true;
      }
    }

    return {
      pupId: pup.id,
      gained: res.gained,
      bites: res.bites,
      specialKind: partyActive && res.specialKind === 'normal' ? 'gold' : res.specialKind,
      partyTriggered,
      partyActive: partyActive || partyTriggered,
    };
  }

  function tapHelperPure(state, helperId) {
    const helper = getHelperById(helperId);
    if (!state || !state.helpersUnlocked || !state.helpersUnlocked[helper.id]) {
      return { ok: false, reason: 'locked', gained: 0 };
    }
    return {
      ok: true,
      helperId: helper.id,
      gained: 0,
      specialKind: 'gold',
    };
  }

  function tapConsoleButtonPure(state, noteIndex = 0) {
    if (!state) return { ok: false, gained: 0 };
    return { ok: true, noteIndex, gained: 0 };
  }

  function tapBalloonPure(state, rng = Math.random) {
    if (!state || !state.bonusBalloon || !state.bonusBalloon.active) {
      return { ok: false, popped: false, gained: 0 };
    }
    const b = state.bonusBalloon;
    b.hits = (b.hits || 0) + 1;
    const hitCount = b.hits;
    const popped = hitCount >= (b.maxHits || BALLOON_MAX_HITS);
    let gained = 0;

    if (popped) {
      const tpsInfo = computeTotalAutoTreatsPerSecPure(state);
      gained = Math.max(0, Math.round(tpsInfo.tps * 30));
      if (gained > 0) {
        state.treats += gained;
        state.lifetimeTreats += gained;
        state.totalEatenCount += 1;
      }
      const r = typeof rng === 'function' ? rng() : Math.random();
      b.active = false;
      b.hits = 0;
      b.respawnTimer =
        BALLOON_RESPAWN_MIN_SEC + r * (BALLOON_RESPAWN_MAX_SEC - BALLOON_RESPAWN_MIN_SEC);
    }

    return {
      ok: true,
      popped,
      hits: hitCount,
      maxHits: b.maxHits || BALLOON_MAX_HITS,
      gained,
      specialKind: popped ? 'rainbow' : 'gold',
    };
  }

  function getAffordableMenuSummaryPure(state) {
    const pupMap = {};
    let pupsAny = false;
    const treats = (state && state.treats) || 0;
    for (let i = 0; i < PUPS.length; i += 1) {
      const p = PUPS[i];
      const lvMap = (state && state.pupUpgrades && state.pupUpgrades[p.id]) || {};
      let canAny = false;
      const keys = Object.keys(p.upgrades);
      for (let j = 0; j < keys.length; j += 1) {
        const k = keys[j];
        if (k === 'mighty' && (lvMap.autoEat || 0) < 1) continue;
        const lv = lvMap[k] || 0;
        if (lv < p.upgrades[k].maxLevel && treats >= getPupUpgradeCostPure(p.id, k, lv)) {
          canAny = true;
          break;
        }
      }
      pupMap[p.id] = canAny;
      if (canAny) pupsAny = true;
    }

    const facOwned = (state && state.factoryUnlocked) || {};
    let factoryAny = false;
    for (let i = 0; i < FACTORY_UPGRADES.length; i += 1) {
      const u = FACTORY_UPGRADES[i];
      if (!facOwned[u.id] && treats >= u.cost) {
        factoryAny = true;
        break;
      }
    }

    const helpOwned = (state && state.helpersUnlocked) || {};
    let helpersAny = false;
    for (let i = 0; i < HELPERS.length; i += 1) {
      const h = HELPERS[i];
      if (!helpOwned[h.id] && treats >= h.cost) {
        helpersAny = true;
        break;
      }
    }

    return { pupsAny, pupMap, factoryAny, helpersAny };
  }

  function getUpgradeProgressFracPure(treats, cost) {
    const c = Number(cost);
    if (!Number.isFinite(c) || c <= 0) return 1;
    return Math.min(1, Math.max(0, (Number(treats) || 0) / c));
  }

  function buyPupUpgradePure(state, pupId, upgradeKey) {
    const pup = getPupById(pupId);
    const spec = pup.upgrades[upgradeKey];
    if (!spec) return { ok: false, reason: 'invalid' };
    const lvMap = state.pupUpgrades[pup.id];
    if (upgradeKey === 'mighty' && (lvMap.autoEat || 0) < 1) {
      return { ok: false, reason: 'requires-auto-eat' };
    }
    const currentLv = lvMap[upgradeKey] || 0;
    if (currentLv >= spec.maxLevel) return { ok: false, reason: 'maxed' };
    const cost = getPupUpgradeCostPure(pup.id, upgradeKey, currentLv);
    if (state.treats < cost) return { ok: false, reason: 'funds', cost };

    state.treats -= cost;
    lvMap[upgradeKey] = currentLv + 1;
    return { ok: true, pupId: pup.id, upgradeKey, newLevel: lvMap[upgradeKey], cost };
  }

  function buyFactoryUpgradePure(state, upgradeId) {
    const up = FACTORY_MAP[upgradeId];
    if (!up) return { ok: false, reason: 'invalid' };
    if (state.factoryUnlocked[up.id]) return { ok: false, reason: 'owned' };
    if (state.treats < up.cost) return { ok: false, reason: 'funds', cost: up.cost };

    state.treats -= up.cost;
    state.factoryUnlocked[up.id] = true;
    return { ok: true, upgradeId: up.id, cost: up.cost };
  }

  function buyHelperPure(state, helperId) {
    const helper = HELPER_MAP[helperId];
    if (!helper) return { ok: false, reason: 'invalid' };
    if (state.helpersUnlocked && state.helpersUnlocked[helper.id]) return { ok: false, reason: 'owned' };
    if (state.treats < helper.cost) return { ok: false, reason: 'funds', cost: helper.cost };

    if (!state.helpersUnlocked) state.helpersUnlocked = {};
    state.treats -= helper.cost;
    state.helpersUnlocked[helper.id] = true;
    return { ok: true, helperId: helper.id, cost: helper.cost };
  }

  function stepFactorySimulationPure(state, dtRaw, rng = Math.random) {
    const dt = Math.min(0.1, Math.max(0, Number(dtRaw) || 0));
    const events = [];
    if (!state || dt <= 0) return { state, events };

    // Update Snack Party frenzy timer and exact effective 2x multiplier over dt
    const prevPartySec = Math.max(0, Number(state.partyTimerSec) || 0);
    const partyDt = Math.min(dt, prevPartySec);
    if (prevPartySec > 0) {
      state.partyTimerSec = Math.max(0, prevPartySec - dt);
    }
    const partyActive = (state.partyTimerSec || 0) > 0 || partyDt > 0;
    const effectivePartyMult = dt > 0 ? 1 + partyDt / dt : 1;

    // Update Floating Bonus Balloon (drifts gently across screen, respawns periodically)
    if (!state.bonusBalloon) state.bonusBalloon = createInitialBalloonState();
    const balloon = state.bonusBalloon;
    if (balloon.active) {
      balloon.phase = (balloon.phase || 0) + dt * 2.2;
      balloon.x += (balloon.dir || 1) * 1.15 * dt;
      if (balloon.x >= 5.6) {
        balloon.x = 5.6;
        balloon.dir = -1;
      } else if (balloon.x <= -5.6) {
        balloon.x = -5.6;
        balloon.dir = 1;
      }
    } else {
      balloon.respawnTimer = (Number(balloon.respawnTimer) || 0) - dt;
      if (balloon.respawnTimer <= 0) {
        const r = typeof rng === 'function' ? rng() : Math.random();
        balloon.active = true;
        balloon.hits = 0;
        balloon.maxHits = BALLOON_MAX_HITS;
        balloon.dir = r < 0.5 ? 1 : -1;
        balloon.x = balloon.dir > 0 ? -5.4 : 5.4;
        balloon.phase = 0;
      }
    }

    const factory = getFactoryModifiersPure(state);
    const partyBeltMult = partyActive ? 1.8 : 1;
    const beltSpeed = 0.24 * factory.speedMult * partyBeltMult; // fraction of lane per second
    const spawnInterval = Math.max(0.14, 0.72 / (factory.spawnRateMult * partyBeltMult));

    // Move existing belt treats and despawn past lane end
    const kept = [];
    const list = state.beltItems || [];
    for (let i = 0; i < list.length; i += 1) {
      const it = list[i];
      const nextX = it.x + beltSpeed * dt;
      if (nextX <= 1.04) {
        it.x = nextX;
        kept.push(it);
      }
    }
    state.beltItems = kept;

    // Spawn treats along both rows up to cap 28
    state.spawnAccumulator = (state.spawnAccumulator || 0) + dt;
    while (state.spawnAccumulator >= spawnInterval) {
      state.spawnAccumulator -= spawnInterval;
      if (state.beltItems.length < 28) {
        const row = (state.nextBeltId % 2);
        const rolled = rollTreatTypePure(factory, rng);
        state.beltItems.push({
          id: state.nextBeltId++,
          row,
          x: -0.02,
          kind: rolled.kind,
          mult: rolled.mult,
          sizeScale: factory.sizeScale,
        });
      }
    }

    const tpsInfo = computeTotalAutoTreatsPerSecPure(state);
    const simScale = (tpsInfo.rawSum > 0 ? tpsInfo.tps / tpsInfo.rawSum : 1) * effectivePartyMult;

    // Auto-eating timer for each pup with Auto-Eat unlocked (exact 1:1 rate parity with offline)
    for (let i = 0; i < PUPS.length; i += 1) {
      const pup = PUPS[i];
      const stats = getPupStatsPure(state, pup.id);
      if (!stats.autoEatUnlocked) continue;

      state.pupTimers[pup.id] = (state.pupTimers[pup.id] || 0) - dt;
      while (state.pupTimers[pup.id] <= 0) {
        state.pupTimers[pup.id] += stats.eatIntervalSec;
        const chomp = consumeBeltTreatsForPup(state, pup, stats, factory, rng, 0);
        const exactShare =
          stats.bitesPerEat * factory.expectedValuePerTreat * stats.pupValueMult * simScale;
        const gained = creditFractionalTreats(state, exactShare);
        state.totalEatenCount += chomp.bites;
        events.push({
          type: 'auto-chomp',
          pupId: pup.id,
          gained,
          bites: chomp.bites,
          specialKind: chomp.specialKind,
        });
      }
    }

    // Hired Help characters scurry off-screen left <-> right with organic 0..0.5s turnaround start variance
    const helpersUnlocked = state.helpersUnlocked || {};
    if (!state.helperTimers) state.helperTimers = {};
    for (let i = 0; i < HELPERS.length; i += 1) {
      const h = HELPERS[i];
      if (!state.helperTimers[h.id]) {
        state.helperTimers[h.id] = createInitialHelperTimerState(h);
      }
      const ht = state.helperTimers[h.id];
      if (!Number.isFinite(ht.passSpeed)) {
        ht.passSpeed = h.scurrySpeed || 5.85;
        ht.waitTimer = Number(ht.waitTimer) || 0;
      }
      stepSingleHelperMotion(ht, dt, rng);

      if (!helpersUnlocked[h.id]) continue;

      ht.eatTimer -= dt;
      while (ht.eatTimer <= 0) {
        ht.eatTimer += h.eatIntervalSec;
        const rolled = rollTreatTypePure(factory, rng);
        const exactShare =
          h.baseTreatsPerSec * h.eatIntervalSec * factory.expectedValuePerTreat * simScale;
        const gained = creditFractionalTreats(state, exactShare);
        state.totalEatenCount += 1;
        events.push({
          type: 'helper-chomp',
          helperId: h.id,
          gained,
          specialKind: rolled.kind,
          x: ht.x,
        });
      }
    }

    return { state, events };
  }

  function computeOfflineEarningsPure(state, elapsedSecRaw) {
    const elapsedSec = Math.max(0, Number(elapsedSecRaw) || 0);
    const { tps, activeAutoPups, hiredHelpersCount } = computeTotalAutoTreatsPerSecPure(state);
    const curPartySec = Math.max(0, Number(state && state.partyTimerSec) || 0);
    const prevFrac = Math.max(0, Number(state && state.treatFraction) || 0);
    if ((activeAutoPups <= 0 && hiredHelpersCount <= 0) || tps <= 0 || elapsedSec <= 0) {
      return {
        earned: 0,
        exactEarned: 0,
        elapsedSec,
        tps: 0,
        activeAutoPups: 0,
        hiredHelpersCount: 0,
        nextTreatFraction: prevFrac,
        nextPartyTimerSec: Math.max(0, curPartySec - elapsedSec),
      };
    }
    const partyDt = Math.min(elapsedSec, curPartySec);
    const normalDt = Math.max(0, elapsedSec - partyDt);
    const exactEarned = tps * (partyDt * 2 + normalDt);
    const totalWithFrac = prevFrac + exactEarned;
    const earned = Math.floor(totalWithFrac);
    const nextTreatFraction = totalWithFrac - earned;
    const nextPartyTimerSec = Math.max(0, curPartySec - elapsedSec);
    return {
      earned,
      exactEarned,
      elapsedSec,
      tps,
      activeAutoPups,
      hiredHelpersCount,
      nextTreatFraction,
      nextPartyTimerSec,
    };
  }

  function applyOfflineEarningsPure(state, nowMs = Date.now()) {
    const rawSaved = state ? Number(state.lastSavedAt) : NaN;
    const prevSaved = Number.isFinite(rawSaved) ? rawSaved : nowMs;
    const elapsedSec = Math.max(0, (nowMs - prevSaved) / 1000);
    const calc = computeOfflineEarningsPure(state, elapsedSec);
    if (state) {
      if (calc.earned > 0) {
        state.treats += calc.earned;
        state.lifetimeTreats += calc.earned;
      }
      state.treatFraction = calc.nextTreatFraction;
      state.partyTimerSec = calc.nextPartyTimerSec;
      state.lastSavedAt = nowMs;
    }
    return calc;
  }

  function serializeStatePure(state, nowMs = Date.now()) {
    return JSON.stringify({
      treats: state.treats,
      lifetimeTreats: state.lifetimeTreats,
      totalEatenCount: state.totalEatenCount,
      treatFraction: Number(state.treatFraction) || 0,
      partyCharge: Number(state.partyCharge) || 0,
      partyTimerSec: Math.max(0, Number(state.partyTimerSec) || 0),
      selectedPupId: state.selectedPupId,
      factoryUnlocked: state.factoryUnlocked,
      helpersUnlocked: state.helpersUnlocked,
      pupUpgrades: state.pupUpgrades,
      pupTimers: state.pupTimers,
      lastSavedAt: nowMs,
    });
  }

  function deserializeStatePure(rawJson, nowMs = Date.now()) {
    const fresh = createInitialState(nowMs);
    if (!rawJson || typeof rawJson !== 'string') return fresh;
    try {
      const parsed = JSON.parse(rawJson);
      if (Number.isFinite(parsed.treats) && parsed.treats >= 0) fresh.treats = parsed.treats;
      if (Number.isFinite(parsed.lifetimeTreats) && parsed.lifetimeTreats >= 0) {
        fresh.lifetimeTreats = parsed.lifetimeTreats;
      }
      if (Number.isFinite(parsed.totalEatenCount) && parsed.totalEatenCount >= 0) {
        fresh.totalEatenCount = parsed.totalEatenCount;
      }
      if (parsed.selectedPupId && PUP_MAP[parsed.selectedPupId]) {
        fresh.selectedPupId = parsed.selectedPupId;
      }
      if (parsed.factoryUnlocked && typeof parsed.factoryUnlocked === 'object') {
        for (const id of Object.keys(parsed.factoryUnlocked)) {
          if (FACTORY_MAP[id] && parsed.factoryUnlocked[id]) {
            fresh.factoryUnlocked[id] = true;
          }
        }
      }
      if (parsed.helpersUnlocked && typeof parsed.helpersUnlocked === 'object') {
        for (const id of Object.keys(parsed.helpersUnlocked)) {
          if (HELPER_MAP[id] && parsed.helpersUnlocked[id]) {
            fresh.helpersUnlocked[id] = true;
          }
        }
      }
      if (parsed.pupUpgrades && typeof parsed.pupUpgrades === 'object') {
        PUPS.forEach((p) => {
          const src = parsed.pupUpgrades[p.id];
          if (!src || typeof src !== 'object') return;
          Object.keys(fresh.pupUpgrades[p.id]).forEach((k) => {
            const maxLv = p.upgrades[k].maxLevel;
            const lv = Math.max(0, Math.min(maxLv, Math.floor(Number(src[k]) || 0)));
            fresh.pupUpgrades[p.id][k] = lv;
          });
        });
      }
      if (Number.isFinite(parsed.treatFraction) && parsed.treatFraction >= 0 && parsed.treatFraction < 1) {
        fresh.treatFraction = parsed.treatFraction;
      }
      if (Number.isFinite(parsed.partyCharge) && parsed.partyCharge >= 0) {
        fresh.partyCharge = Math.min(PARTY_TAP_TARGET - 1, Math.floor(parsed.partyCharge));
      }
      if (Number.isFinite(parsed.partyTimerSec) && parsed.partyTimerSec >= 0) {
        fresh.partyTimerSec = Math.min(PARTY_DURATION_SEC, parsed.partyTimerSec);
      }
      if (parsed.pupTimers && typeof parsed.pupTimers === 'object') {
        PUPS.forEach((p) => {
          const val = Number(parsed.pupTimers[p.id]);
          if (Number.isFinite(val) && val > 0 && val <= p.baseIntervalSec) {
            fresh.pupTimers[p.id] = val;
          }
        });
      }
      if (Number.isFinite(parsed.lastSavedAt) && parsed.lastSavedAt >= 0) {
        fresh.lastSavedAt = parsed.lastSavedAt;
      }
      return fresh;
    } catch {
      return fresh;
    }
  }

  function formatTreatCountPure(num) {
    const n = Math.max(0, Number(num) || 0);
    if (n < 1000) return String(Math.round(n));
    const units = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx'];
    const tier = Math.min(units.length - 1, Math.floor(Math.log10(n) / 3));
    const val = n / Math.pow(10, tier * 3);
    const fixed = val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2);
    return `${fixed.replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1')}${units[tier]}`;
  }

  function computeGlbNormalizeScalePure(boundsSize, pupScale, opts = {}) {
    const h = Math.max(0.01, Number(boundsSize && boundsSize.y) || 1);
    const w = Math.max(0.01, Number(boundsSize && boundsSize.x) || 1);
    const d = Math.max(0.01, Number(boundsSize && boundsSize.z) || 1);
    const refDim = opts && opts.useHeight ? h : Math.max(h, w, d);
    const extraMult = Math.max(0.1, Number(opts && opts.scaleMult) || 1);
    return (1.5 / refDim) * (Number(pupScale) || 1) * extraMult;
  }

  function resolvePwaInstallUiState({ isStandalone, hasDeferredPrompt, isIOS }) {
    if (isStandalone) return { visible: false, mode: 'none', label: '' };
    if (hasDeferredPrompt) return { visible: true, mode: 'prompt', label: 'Install' };
    if (isIOS) return { visible: true, mode: 'ios-help', label: 'Add App' };
    return { visible: true, mode: 'guide', label: 'Install' };
  }

  const HOLD_INITIAL_DELAY_SEC = 0.28;
  const HOLD_REPEAT_INTERVAL_SEC = 0.16;

  function createHoldFeedStatePure() {
    return {
      activePupId: null,
      pointerId: null,
      elapsedSec: 0,
      repeatTimerSec: 0,
      hasRepeated: false,
    };
  }

  function startHoldFeedPure(holdState, pupId, pointerId = null) {
    if (!holdState || !pupId) return holdState;
    holdState.activePupId = pupId;
    holdState.pointerId = pointerId === undefined ? null : pointerId;
    holdState.elapsedSec = 0;
    holdState.repeatTimerSec = 0;
    holdState.hasRepeated = false;
    return holdState;
  }

  function stopHoldFeedPure(holdState, pointerId = null) {
    if (!holdState || !holdState.activePupId) return false;
    if (
      pointerId !== null &&
      pointerId !== undefined &&
      holdState.pointerId !== null &&
      holdState.pointerId !== pointerId
    ) {
      return false;
    }
    holdState.activePupId = null;
    holdState.pointerId = null;
    holdState.elapsedSec = 0;
    holdState.repeatTimerSec = 0;
    holdState.hasRepeated = false;
    return true;
  }

  function stepHoldFeedPure(holdState, dt) {
    if (!holdState || !holdState.activePupId) {
      return { triggers: 0, activePupId: null };
    }
    const stepDt = Math.min(0.25, Math.max(0, Number(dt) || 0));
    if (stepDt <= 0) {
      return { triggers: 0, activePupId: holdState.activePupId };
    }

    let triggers = 0;
    if (!holdState.hasRepeated) {
      holdState.elapsedSec += stepDt;
      if (holdState.elapsedSec >= HOLD_INITIAL_DELAY_SEC) {
        holdState.hasRepeated = true;
        holdState.repeatTimerSec = holdState.elapsedSec - HOLD_INITIAL_DELAY_SEC;
        triggers = 1;
      }
    } else {
      holdState.repeatTimerSec += stepDt;
    }

    while (holdState.hasRepeated && holdState.repeatTimerSec >= HOLD_REPEAT_INTERVAL_SEC && triggers < 4) {
      holdState.repeatTimerSec -= HOLD_REPEAT_INTERVAL_SEC;
      triggers += 1;
    }
    if (holdState.repeatTimerSec >= HOLD_REPEAT_INTERVAL_SEC) {
      holdState.repeatTimerSec %= HOLD_REPEAT_INTERVAL_SEC;
    }

    return { triggers, activePupId: holdState.activePupId };
  }

  const IDLE_REACTION_TYPES = ['yawn', 'giggle', 'hum'];
  const IDLE_REACTION_DURATIONS = { yawn: 1.35, giggle: 0.95, hum: 1.1 };
  const IDLE_REACTION_EMOJIS = { yawn: '🥱', giggle: '🤭', hum: '🎵' };
  const IDLE_QUIET_AFTER_TAP_SEC = 3.2;
  const IDLE_REACTION_MIN_SEC = 5.5;
  const IDLE_REACTION_MAX_SEC = 10.5;

  function createIdleReactionStatePure(rng = Math.random) {
    const r = Math.min(0.999999, Math.max(0, Number(rng()) || 0));
    return {
      timerSec: 0,
      nextWaitSec: IDLE_REACTION_MIN_SEC + r * (IDLE_REACTION_MAX_SEC - IDLE_REACTION_MIN_SEC),
      lastPupIdx: -1,
      lastKindIdx: -1,
    };
  }

  function stepIdleReactionSchedulerPure(
    idleState,
    dt,
    idleSinceLastTapSec = 0,
    isBlocked = false,
    rng = Math.random
  ) {
    if (!idleState || isBlocked || (Number(idleSinceLastTapSec) || 0) < IDLE_QUIET_AFTER_TAP_SEC) {
      return null;
    }
    const stepDt = Math.min(0.25, Math.max(0, Number(dt) || 0));
    if (stepDt <= 0) return null;

    idleState.timerSec += stepDt;
    if (idleState.timerSec < idleState.nextWaitSec) return null;

    const r1 = Math.min(0.999999, Math.max(0, Number(rng()) || 0));
    const r2 = Math.min(0.999999, Math.max(0, Number(rng()) || 0));
    const r3 = Math.min(0.999999, Math.max(0, Number(rng()) || 0));

    let pupIdx = Math.floor(r1 * PUPS.length);
    if (PUPS.length > 1 && pupIdx === idleState.lastPupIdx) {
      pupIdx = (pupIdx + 1) % PUPS.length;
    }
    let kindIdx = Math.floor(r2 * IDLE_REACTION_TYPES.length);
    if (IDLE_REACTION_TYPES.length > 1 && kindIdx === idleState.lastKindIdx) {
      kindIdx = (kindIdx + 1) % IDLE_REACTION_TYPES.length;
    }

    idleState.lastPupIdx = pupIdx;
    idleState.lastKindIdx = kindIdx;
    idleState.timerSec = 0;
    idleState.nextWaitSec = IDLE_REACTION_MIN_SEC + r3 * (IDLE_REACTION_MAX_SEC - IDLE_REACTION_MIN_SEC);

    const pup = PUPS[pupIdx];
    const kind = IDLE_REACTION_TYPES[kindIdx];
    return {
      pupId: pup.id,
      kind,
      durationSec: IDLE_REACTION_DURATIONS[kind] || 1.1,
      emoji: IDLE_REACTION_EMOJIS[kind] || '🎵',
      gained: 0,
    };
  }

  function evaluatePupAnimationPosePure({
    time = 0,
    eatElapsed = -1,
    eatDuration = 0.68,
    autoEatUnlocked = false,
    seed = 0,
    idleReactionKind = null,
    idleReactionElapsed = -1,
  } = {}) {
    const t = Math.max(0, Number(time) || 0);
    const s = Number(seed) || 0;
    const eating = eatElapsed >= 0 && eatElapsed < eatDuration;
    const p = eating ? Math.min(1, Math.max(0, eatElapsed / eatDuration)) : 0;

    // Gentle idle sitting animation (curious puppy head tilts, soft chest breathing, happy wag)
    const breathe = Math.sin(t * 2.5 + s);
    const excitedRate = autoEatUnlocked ? 1.75 : 1.0;
    const idleHeadTilt =
      Math.sin(t * 1.15 + s * 1.7) * 0.085 + Math.sin(t * 0.55 + s * 0.7) * 0.04;
    const idleHeadYaw = Math.sin(t * 0.85 + s * 1.3) * 0.09;
    const idleBrowLift =
      Math.pow(Math.max(0, Math.sin(t * 1.4 + s * 2.3)), 8) * 0.018;

    let torsoPitch = -0.02 + breathe * (autoEatUnlocked ? 0.022 : 0.012);
    let torsoBounceY = autoEatUnlocked ? Math.abs(Math.sin(t * 5.2 + s)) * 0.022 : 0;
    let torsoSquash = autoEatUnlocked ? Math.sin(t * 5.2 + s) * 0.025 : breathe * 0.01;

    // Base upright chin-up look so sitting pups gaze warmly at the player
    let headPitch = -0.04 + breathe * 0.028;
    let headYaw = idleHeadYaw;
    let headTilt = idleHeadTilt;
    let headSquash = 0;

    let jawOpen = 0.03 + Math.max(0, Math.sin(t * 4.5 + s)) * 0.035;
    let tonguePop = autoEatUnlocked ? 0.012 + Math.max(0, Math.sin(t * 6.0 + s)) * 0.014 : 0.004;
    let browLift = idleBrowLift;

    let tailYaw = Math.sin(t * (autoEatUnlocked ? 9.5 : 5.0) + s) * (autoEatUnlocked ? 0.42 : 0.28);
    let tailPitch = Math.sin(t * (autoEatUnlocked ? 19.0 : 10.0) + s) * 0.1;

    let pawTapL = 0;
    let pawTapR = 0;
    let treatVisible = false;
    let treatArcFrac = 0;
    const idleDuration = (idleReactionKind && IDLE_REACTION_DURATIONS[idleReactionKind]) || 0;
    const idleReacting =
      !eating && idleDuration > 0 && idleReactionElapsed >= 0 && idleReactionElapsed < idleDuration;

    if (eating) {
      // Smooth envelope at start/end so pose blends seamlessly out of & back into sit idle
      const envIn = Math.min(1, p / 0.08);
      const envOut = Math.min(1, (1 - p) / 0.14);
      const env = envIn * envOut;

      if (p < 0.28) {
        // Stage 1: Eager Snatch & Chomp! Treat arcs from dish into opening mouth
        const u = p / 0.28;
        const lunge = Math.sin(u * Math.PI);
        torsoPitch += lunge * 0.28;
        headPitch += lunge * 0.38;
        headTilt *= 1 - lunge * 0.6;
        jawOpen = 0.08 + lunge * 0.52;
        tonguePop = 0.03 + lunge * 0.07;
        browLift += lunge * 0.045;
        headSquash = -lunge * 0.08;
        torsoSquash = -lunge * 0.06;
        pawTapL = lunge * 0.82;
        pawTapR = lunge * 0.7;
        treatVisible = true;
        treatArcFrac = u;
      } else if (p < 0.80) {
        // Stage 2: Adorable 3-Bite "Nom-Nom-Nom" Happy Chew + Alternating Tippy-Tap Paws!
        const c = (p - 0.28) / 0.52;
        const chewWave = Math.abs(Math.sin(c * Math.PI * 3));
        const chewBeat = Math.sin(c * Math.PI * 6);
        const sideWiggle = Math.sin(c * Math.PI * 3);

        torsoPitch += -0.06 + chewBeat * 0.055;
        torsoBounceY += Math.abs(chewWave) * 0.068;
        torsoSquash = chewBeat * 0.085;

        headPitch += -0.14 + chewWave * 0.24;
        headTilt += sideWiggle * 0.20;
        headYaw += Math.cos(c * Math.PI * 3) * 0.11;
        headSquash = chewWave * 0.10;

        jawOpen = 0.06 + chewWave * 0.44;
        tonguePop = 0.025 + chewWave * 0.075;
        browLift += chewWave * 0.046;

        pawTapL = Math.max(0, Math.sin(c * Math.PI * 4)) * 1.15;
        pawTapR = Math.max(0, -Math.sin(c * Math.PI * 4)) * 1.15;
      } else {
        // Stage 3: Happy Swallow & Proud Puppy Nod back to Cute Sit
        const s3 = (p - 0.80) / 0.20;
        const nod = Math.sin(s3 * Math.PI);
        headPitch += -0.15 * nod;
        headSquash = nod * 0.06;
        browLift += nod * 0.03;
        tonguePop = 0.022 * (1 - s3);
      }

      // Turbo happy puppy tail wag throughout eating
      const turboWag = Math.sin(t * 24 + p * Math.PI * 6 + s);
      tailYaw = tailYaw * (1 - env) + turboWag * 0.58 * env;
      tailPitch = tailPitch * (1 - env) + Math.abs(turboWag) * 0.24 * env;
      torsoBounceY *= env * 0.35 + 0.65;
      headYaw *= env * 0.5 + 0.5;
    } else if (autoEatUnlocked) {
      headPitch += Math.sin(t * 5.2 + s) * 0.045;
      pawTapL = Math.max(0, Math.sin(t * 5.2 + s)) * 0.14;
      pawTapR = Math.max(0, -Math.sin(t * 5.2 + s)) * 0.14;
    }

    if (idleReacting) {
      const ip = Math.min(1, Math.max(0, idleReactionElapsed / idleDuration));
      const env = Math.sin(ip * Math.PI);
      if (idleReactionKind === 'yawn') {
        const mouthCurve = Math.pow(Math.sin(ip * Math.PI), 0.75);
        torsoPitch += -0.055 * mouthCurve;
        torsoSquash += -mouthCurve * 0.038;
        headPitch += -0.18 * mouthCurve;
        headTilt += Math.sin(ip * Math.PI * 2) * 0.065 * env;
        jawOpen = 0.05 + mouthCurve * 0.56;
        tonguePop = 0.015 + mouthCurve * 0.045;
        browLift += mouthCurve * 0.042;
      } else if (idleReactionKind === 'giggle') {
        const giggles = Math.abs(Math.sin(ip * Math.PI * 3));
        torsoBounceY += giggles * 0.048 * env;
        torsoSquash += Math.sin(ip * Math.PI * 6) * 0.055 * env;
        headTilt += Math.sin(ip * Math.PI * 4) * 0.22 * env;
        headYaw += Math.cos(ip * Math.PI * 3) * 0.14 * env;
        headPitch += -0.08 * env + giggles * 0.1 * env;
        jawOpen = 0.06 + giggles * 0.28 * env;
        tonguePop = 0.02 + giggles * 0.05 * env;
        browLift += giggles * 0.036 * env;
        tailYaw += Math.sin(ip * Math.PI * 10) * 0.42 * env;
        pawTapL = Math.max(pawTapL, Math.max(0, Math.sin(ip * Math.PI * 4)) * 0.55 * env);
        pawTapR = Math.max(pawTapR, Math.max(0, -Math.sin(ip * Math.PI * 4)) * 0.55 * env);
      } else if (idleReactionKind === 'hum') {
        const sway = Math.sin(ip * Math.PI * 3);
        const bob = Math.abs(Math.sin(ip * Math.PI * 4));
        torsoPitch += Math.sin(ip * Math.PI * 2) * 0.035 * env;
        headTilt += sway * 0.19 * env;
        headPitch += -0.06 * env + bob * 0.11 * env;
        headYaw += sway * 0.08 * env;
        jawOpen = 0.04 + bob * 0.14 * env;
        browLift += bob * 0.024 * env;
        tailYaw += Math.sin(ip * Math.PI * 6) * 0.34 * env;
      }
    }

    return {
      eating,
      idleReacting,
      progress: p,
      torsoPitch,
      torsoBounceY,
      torsoSquash,
      headPitch,
      headYaw,
      headTilt,
      headSquash,
      jawOpen,
      tonguePop,
      browLift,
      tailYaw,
      tailPitch,
      pawTapL,
      pawTapR,
      treatVisible,
      treatArcFrac,
      excitedRate,
    };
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
    SAVE_KEY,
    MODEL_CACHE_NAME,
    PUPS,
    FACTORY_UPGRADES,
    HELPERS,
    HELPER_LANE_ORDER,
    SCURRY_BOUND,
    SCURRY_SLOT_SEC,
    MAX_HELPER_START_VARIANCE_SEC,
    PARTY_TAP_TARGET,
    PARTY_DURATION_SEC,
    BALLOON_MAX_HITS,
    HOLD_INITIAL_DELAY_SEC,
    HOLD_REPEAT_INTERVAL_SEC,
    IDLE_REACTION_TYPES,
    IDLE_REACTION_DURATIONS,
    IDLE_REACTION_EMOJIS,
    IDLE_QUIET_AFTER_TAP_SEC,
    IDLE_REACTION_MIN_SEC,
    IDLE_REACTION_MAX_SEC,
    getPupById,
    getHelperById,
    createInitialState,
    getFactoryModifiersPure,
    getPupUpgradeCostPure,
    getPupStatsPure,
    computeTotalAutoTreatsPerSecPure,
    getAffordableMenuSummaryPure,
    getUpgradeProgressFracPure,
    rollTreatTypePure,
    tapPupPure,
    tapHelperPure,
    tapConsoleButtonPure,
    tapBalloonPure,
    buyPupUpgradePure,
    buyFactoryUpgradePure,
    buyHelperPure,
    stepFactorySimulationPure,
    computeOfflineEarningsPure,
    applyOfflineEarningsPure,
    serializeStatePure,
    deserializeStatePure,
    formatTreatCountPure,
    computeGlbNormalizeScalePure,
    createHoldFeedStatePure,
    startHoldFeedPure,
    stopHoldFeedPure,
    stepHoldFeedPure,
    createIdleReactionStatePure,
    stepIdleReactionSchedulerPure,
    evaluatePupAnimationPosePure,
    resolvePwaInstallUiState,
    shouldRequestAndroidImmersiveFullscreenPure,
  };

  root.PupFactoryRules = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

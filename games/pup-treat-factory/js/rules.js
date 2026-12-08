// Pure, deterministic economy, conveyor, pup upgrades & offline rules for Pup Treat Factory
(function (root) {
  const SAVE_KEY = 'pup_treat_factory_save_v1';
  const MODEL_CACHE_NAME = 'paw-treat-factory-models-v1';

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
      modelUrl: '../paw-patrol-adventure/models/chase.glb',
      baseIntervalSec: 3.6,
      baseBites: 1,
      stationPos: { row: 0, col: 0, beltX: 0.22 },
      upgrades: {
        autoEat: { name: 'Sirens On! Auto-Eat', icon: '🤖', desc: 'Chase eats treats automatically, even offline!', baseCost: 24, maxLevel: 1 },
        fasterEat: { name: 'Turbo Paws', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 42, costMult: 4.8, maxLevel: 15 },
        multiBite: { name: 'Double Crunch', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 85, costMult: 5.8, maxLevel: 20 },
        treatPower: { name: 'Police Badge Bonus', icon: '⭐', desc: 'Treats worth 1.1x more!', baseCost: 160, costMult: 6.5, maxLevel: 25 },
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
      modelUrl: '../paw-patrol-adventure/models/marshall.glb',
      baseIntervalSec: 4.0,
      baseBites: 1,
      stationPos: { row: 0, col: 1, beltX: 0.5 },
      upgrades: {
        autoEat: { name: 'Firehouse Auto-Bowl', icon: '🤖', desc: 'Marshall auto-eats day & night!', baseCost: 210, maxLevel: 1 },
        fasterEat: { name: 'Ladder Dash', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 340, costMult: 4.9, maxLevel: 16 },
        multiBite: { name: 'Hydrant Gulp', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 620, costMult: 5.9, maxLevel: 20 },
        treatPower: { name: 'Dalmatian Delight', icon: '⭐', desc: 'Treats worth 1.14x more!', baseCost: 1150, costMult: 6.6, maxLevel: 25 },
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
      modelUrl: '../paw-patrol-adventure/models/skye.glb',
      baseIntervalSec: 3.8,
      baseBites: 1,
      stationPos: { row: 0, col: 2, beltX: 0.78 },
      upgrades: {
        autoEat: { name: 'Winged Auto-Snack', icon: '🤖', desc: 'Skye swoops treats automatically!', baseCost: 1500, maxLevel: 1 },
        fasterEat: { name: 'Propeller Spin', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 2400, costMult: 4.9, maxLevel: 16 },
        multiBite: { name: 'Airborne Grab', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 4400, costMult: 6.0, maxLevel: 20 },
        treatPower: { name: 'Cloud Berry Charm', icon: '⭐', desc: 'Treats worth 1.18x more!', baseCost: 8200, costMult: 6.7, maxLevel: 25 },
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
      modelUrl: '../paw-patrol-adventure/models/rubble.glb',
      baseIntervalSec: 4.4,
      baseBites: 1,
      stationPos: { row: 1, col: 0, beltX: 0.22 },
      upgrades: {
        autoEat: { name: 'Scooper Auto-Feed', icon: '🤖', desc: 'Rubble scoops treats automatically!', baseCost: 11000, maxLevel: 1 },
        fasterEat: { name: 'Digger Speed', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 18000, costMult: 5.0, maxLevel: 17 },
        multiBite: { name: 'Bulldozer Scoop', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 34000, costMult: 6.1, maxLevel: 20 },
        treatPower: { name: 'Snack Lover Gold', icon: '⭐', desc: 'Treats worth 1.22x more!', baseCost: 64000, costMult: 6.8, maxLevel: 25 },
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
      modelUrl: '../paw-patrol-adventure/models/rocky.glb',
      baseIntervalSec: 4.2,
      baseBites: 1,
      stationPos: { row: 1, col: 1, beltX: 0.5 },
      upgrades: {
        autoEat: { name: 'Robo-Bowl Arm', icon: '🤖', desc: 'Rocky builds an automatic feeder!', baseCost: 85000, maxLevel: 1 },
        fasterEat: { name: 'Wrench Tune-Up', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 140000, costMult: 5.1, maxLevel: 17 },
        multiBite: { name: 'Super Grabber', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 270000, costMult: 6.2, maxLevel: 20 },
        treatPower: { name: 'Eco Mint Glaze', icon: '⭐', desc: 'Treats worth 1.26x more!', baseCost: 520000, costMult: 6.9, maxLevel: 25 },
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
      modelUrl: '../paw-patrol-adventure/models/zuma.glb',
      baseIntervalSec: 4.0,
      baseBites: 1,
      stationPos: { row: 1, col: 2, beltX: 0.78 },
      upgrades: {
        autoEat: { name: 'Hovercraft Feeder', icon: '🤖', desc: 'Zuma rides & eats automatically!', baseCost: 750000, maxLevel: 1 },
        fasterEat: { name: 'Jet Splash Chomp', icon: '⚡', desc: 'Eats 0.2s faster!', baseCost: 1200000, costMult: 5.2, maxLevel: 16 },
        multiBite: { name: 'Tidal Wave Bite', icon: '🦴', desc: 'Eats +1 more treat at once!', baseCost: 2300000, costMult: 6.3, maxLevel: 20 },
        treatPower: { name: 'Ocean Berry Feast', icon: '⭐', desc: 'Treats worth 1.3x more!', baseCost: 4500000, costMult: 7.0, maxLevel: 25 },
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

  // 9 Help Wanted Characters (models under ./models/*.glb) that walk/scurry behind the pups
  const HELPERS = [
    {
      id: 'robo_dog',
      name: 'Robo-Dog',
      role: 'Turbo Fetcher',
      icon: '🤖',
      desc: 'Zooms back & forth gobbling treats!',
      modelUrl: './models/robo_dog.glb',
      scale: 0.84,
      modelFacingYaw: 0,
      walkKind: 'quadruped',
      cost: 600,
      baseTreatsPerSec: 1.8,
      scurrySpeed: 5.44,
      eatIntervalSec: 1.6,
      colorPrimary: '#94a3b8',
    },
    {
      id: 'cali',
      name: 'Cali',
      role: 'Sassy Snacker',
      icon: '🐱',
      desc: 'Katie’s kitty dashes for treats!',
      modelUrl: './models/cali_katies_kitty.glb',
      scale: 0.72,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'quadruped',
      cost: 5400,
      baseTreatsPerSec: 12,
      scurrySpeed: 5.92,
      eatIntervalSec: 1.5,
      colorPrimary: '#a855f7',
    },
    {
      id: 'monkey',
      name: 'Mandy',
      role: 'Monkey Dasher',
      icon: '🐒',
      desc: 'Scampers wildly for extra snacks!',
      modelUrl: './models/monkey.glb',
      scale: 0.78,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'quadruped',
      cost: 44000,
      baseTreatsPerSec: 80,
      scurrySpeed: 6.64,
      eatIntervalSec: 1.4,
      colorPrimary: '#b45309',
    },
    {
      id: 'captain_turbot',
      name: "Cap'n Turbot",
      role: 'Sea Biscuit Mate',
      icon: '⚓',
      desc: 'Walks across deck for treats!',
      modelUrl: './models/captain_turbot.glb',
      scale: 1.16,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'humanoid',
      armDropRad: 1.24,
      cost: 400000,
      baseTreatsPerSec: 580,
      scurrySpeed: 5.12,
      eatIntervalSec: 1.55,
      colorPrimary: '#0284c7',
    },
    {
      id: 'katie',
      name: 'Katie',
      role: 'Pet Parlor Chef',
      icon: '🎀',
      desc: 'Speeds treats to every hungry pup!',
      modelUrl: './models/katie.glb',
      scale: 1.14,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 3800000,
      baseTreatsPerSec: 4500,
      scurrySpeed: 5.68,
      eatIntervalSec: 1.45,
      colorPrimary: '#ec4899',
    },
    {
      id: 'carlos',
      name: 'Carlos',
      role: 'Jungle Sprinter',
      icon: '🌴',
      desc: 'Dashes back and forth with snacks!',
      modelUrl: './models/carlos_paw_patrol.glb',
      scale: 1.12,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 40000000,
      baseTreatsPerSec: 38000,
      scurrySpeed: 6.24,
      eatIntervalSec: 1.35,
      colorPrimary: '#16a34a',
    },
    {
      id: 'princess',
      name: 'Princess',
      role: 'Royal Treat Taster',
      icon: '👑',
      desc: 'Royal Barkingburg treat speed-run!',
      modelUrl: './models/princess_of_barkingburg.glb',
      scale: 1.08,
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'humanoid',
      armDropRad: 0.88,
      cost: 500000000,
      baseTreatsPerSec: 340000,
      scurrySpeed: 5.44,
      eatIntervalSec: 1.4,
      colorPrimary: '#db2777',
    },
    {
      id: 'humdinger',
      name: 'Humdinger',
      role: 'Sneaky Snatcher',
      icon: '🎩',
      desc: 'Frantically swipes huge treat piles!',
      modelUrl: './models/humdinger_paw_patrol_movie.glb',
      scale: 1.16,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 8500000000,
      baseTreatsPerSec: 3400000,
      scurrySpeed: 7.04,
      eatIntervalSec: 1.25,
      colorPrimary: '#7e22ce',
    },
    {
      id: 'ryder',
      name: 'Ryder',
      role: 'Lookout Leader',
      icon: '📱',
      desc: 'Leads an unstoppable treat frenzy!',
      modelUrl: './models/ryder_from_paw_patrol.glb',
      scale: 1.18,
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      cost: 185000000000,
      baseTreatsPerSec: 38000000,
      scurrySpeed: 6.48,
      eatIntervalSec: 1.2,
      colorPrimary: '#ef4444',
    },
  ];

  const HELPER_MAP = Object.fromEntries(HELPERS.map((h) => [h.id, h]));

  function getPupById(pupId) {
    return PUP_MAP[pupId] || PUPS[0];
  }

  function getHelperById(helperId) {
    return HELPER_MAP[helperId] || HELPERS[0];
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
      };
      pupTimers[p.id] = p.baseIntervalSec * 0.45;
    });

    const helperTimers = {};
    HELPERS.forEach((h, idx) => {
      helperTimers[h.id] = {
        eatTimer: h.eatIntervalSec * 0.5,
        x: idx % 2 === 0 ? -7.2 : 7.2,
        dir: idx % 2 === 0 ? 1 : -1,
      };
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
      beltItems: [],
      spawnAccumulator: 0,
      nextBeltId: 1,
    };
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
    if (upgradeKey === 'autoEat') return spec.baseCost;
    return Math.round(spec.baseCost * Math.pow(spec.costMult || 4, currentLevel));
  }

  function getPupStatsPure(state, pupId) {
    const pup = getPupById(pupId);
    const levels = (state && state.pupUpgrades && state.pupUpgrades[pup.id]) || {};
    const autoEatUnlocked = (levels.autoEat || 0) >= 1;
    const fasterLv = levels.fasterEat || 0;
    const multiLv = levels.multiBite || 0;
    const powerLv = levels.treatPower || 0;

    const eatIntervalSec = Math.max(0.4, Math.round((pup.baseIntervalSec - fasterLv * 0.2) * 100) / 100);
    const bitesPerEat = pup.baseBites + multiLv;
    const powerSpec = pup.upgrades.treatPower;
    const perLvFactor = Number(powerSpec.desc.match(/([\d.]+)x/)?.[1]) || 1.1;
    const pupValueMult = Math.pow(perLvFactor, powerLv);

    return {
      pup,
      autoEatUnlocked,
      eatIntervalSec,
      bitesPerEat,
      pupValueMult,
      levels: {
        autoEat: autoEatUnlocked ? 1 : 0,
        fasterEat: fasterLv,
        multiBite: multiLv,
        treatPower: powerLv,
      },
    };
  }

  function computeTotalAutoTreatsPerSecPure(state) {
    const factory = getFactoryModifiersPure(state);
    let tps = 0;
    let activeAutoPups = 0;
    for (let i = 0; i < PUPS.length; i += 1) {
      const stats = getPupStatsPure(state, PUPS[i].id);
      if (!stats.autoEatUnlocked) continue;
      activeAutoPups += 1;
      const perBite = stats.bitesPerEat * factory.expectedValuePerTreat * stats.pupValueMult;
      tps += perBite / stats.eatIntervalSec;
    }

    const helpersMap = (state && state.helpersUnlocked) || {};
    let hiredHelpersCount = 0;
    for (let i = 0; i < HELPERS.length; i += 1) {
      const h = HELPERS[i];
      if (!helpersMap[h.id]) continue;
      hiredHelpersCount += 1;
      tps += h.baseTreatsPerSec * factory.expectedValuePerTreat;
    }

    return { tps, activeAutoPups, hiredHelpersCount };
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

  function consumeBeltTreatsForPup(state, pup, stats, factoryMods, rng) {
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
      gained: Math.max(1, Math.round(gained)),
      specialKind: hitRainbow ? 'rainbow' : hitGold ? 'gold' : hitRed ? 'red' : 'normal',
      bites: stats.bitesPerEat,
    };
  }

  function tapPupPure(state, pupId, rng = Math.random) {
    const pup = getPupById(pupId);
    const factory = getFactoryModifiersPure(state);
    const stats = getPupStatsPure(state, pup.id);
    const res = consumeBeltTreatsForPup(state, pup, stats, factory, rng);
    state.treats += res.gained;
    state.lifetimeTreats += res.gained;
    state.totalEatenCount += res.bites;
    return {
      pupId: pup.id,
      gained: res.gained,
      bites: res.bites,
      specialKind: res.specialKind,
    };
  }

  function buyPupUpgradePure(state, pupId, upgradeKey) {
    const pup = getPupById(pupId);
    const spec = pup.upgrades[upgradeKey];
    if (!spec) return { ok: false, reason: 'invalid' };
    const lvMap = state.pupUpgrades[pup.id];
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

    const factory = getFactoryModifiersPure(state);
    const beltSpeed = 0.24 * factory.speedMult; // fraction of lane per second
    const spawnInterval = Math.max(0.18, 0.72 / factory.spawnRateMult);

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

    // Auto-eating timer for each pup with Auto-Eat unlocked
    for (let i = 0; i < PUPS.length; i += 1) {
      const pup = PUPS[i];
      const stats = getPupStatsPure(state, pup.id);
      if (!stats.autoEatUnlocked) continue;

      state.pupTimers[pup.id] = (state.pupTimers[pup.id] || 0) - dt;
      if (state.pupTimers[pup.id] <= 0) {
        state.pupTimers[pup.id] += stats.eatIntervalSec;
        if (state.pupTimers[pup.id] < 0) state.pupTimers[pup.id] = stats.eatIntervalSec;
        const chomp = consumeBeltTreatsForPup(state, pup, stats, factory, rng);
        state.treats += chomp.gained;
        state.lifetimeTreats += chomp.gained;
        state.totalEatenCount += chomp.bites;
        events.push({
          type: 'auto-chomp',
          pupId: pup.id,
          gained: chomp.gained,
          bites: chomp.bites,
          specialKind: chomp.specialKind,
        });
      }
    }

    // Hired Help characters scurry off-screen left <-> right frantically & generate treat consumptions
    const helpersUnlocked = state.helpersUnlocked || {};
    if (!state.helperTimers) state.helperTimers = {};
    const SCURRY_BOUND = 9.2;
    for (let i = 0; i < HELPERS.length; i += 1) {
      const h = HELPERS[i];
      if (!helpersUnlocked[h.id]) continue;
      if (!state.helperTimers[h.id]) {
        state.helperTimers[h.id] = { eatTimer: h.eatIntervalSec * 0.5, x: -SCURRY_BOUND, dir: 1 };
      }
      const ht = state.helperTimers[h.id];
      ht.x += ht.dir * h.scurrySpeed * dt;
      if (ht.x >= SCURRY_BOUND) {
        ht.x = SCURRY_BOUND;
        ht.dir = -1;
      } else if (ht.x <= -SCURRY_BOUND) {
        ht.x = -SCURRY_BOUND;
        ht.dir = 1;
      }

      ht.eatTimer -= dt;
      if (ht.eatTimer <= 0) {
        ht.eatTimer += h.eatIntervalSec;
        if (ht.eatTimer < 0) ht.eatTimer = h.eatIntervalSec;
        const rolled = rollTreatTypePure(factory, rng);
        const gained = Math.max(
          1,
          Math.round(h.baseTreatsPerSec * h.eatIntervalSec * factory.baseValue * rolled.mult)
        );
        state.treats += gained;
        state.lifetimeTreats += gained;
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
    if ((activeAutoPups <= 0 && hiredHelpersCount <= 0) || tps <= 0 || elapsedSec < 2) {
      return { earned: 0, elapsedSec, tps: 0, activeAutoPups: 0, hiredHelpersCount: 0 };
    }
    const earned = Math.floor(tps * elapsedSec);
    return { earned, elapsedSec, tps, activeAutoPups, hiredHelpersCount };
  }

  function applyOfflineEarningsPure(state, nowMs = Date.now()) {
    const prevSaved = Number(state && state.lastSavedAt) || nowMs;
    const elapsedSec = Math.max(0, (nowMs - prevSaved) / 1000);
    const calc = computeOfflineEarningsPure(state, elapsedSec);
    if (calc.earned > 0) {
      state.treats += calc.earned;
      state.lifetimeTreats += calc.earned;
    }
    state.lastSavedAt = nowMs;
    return calc;
  }

  function serializeStatePure(state, nowMs = Date.now()) {
    return JSON.stringify({
      treats: state.treats,
      lifetimeTreats: state.lifetimeTreats,
      totalEatenCount: state.totalEatenCount,
      selectedPupId: state.selectedPupId,
      factoryUnlocked: state.factoryUnlocked,
      helpersUnlocked: state.helpersUnlocked,
      pupUpgrades: state.pupUpgrades,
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
      if (Number.isFinite(parsed.lastSavedAt) && parsed.lastSavedAt > 0) {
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

  function computeGlbNormalizeScalePure(boundsSize, pupScale) {
    const h = Math.max(0.01, Number(boundsSize && boundsSize.y) || 1);
    const w = Math.max(0.01, Number(boundsSize && boundsSize.x) || 1);
    const d = Math.max(0.01, Number(boundsSize && boundsSize.z) || 1);
    const maxDim = Math.max(h, w, d);
    return (1.5 / maxDim) * (Number(pupScale) || 1);
  }

  function resolvePwaInstallUiState({ isStandalone, hasDeferredPrompt, isIOS }) {
    if (isStandalone) return { visible: false, mode: 'none', label: '' };
    if (hasDeferredPrompt) return { visible: true, mode: 'prompt', label: 'Install' };
    if (isIOS) return { visible: true, mode: 'ios-help', label: 'Add App' };
    return { visible: true, mode: 'guide', label: 'Install' };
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
    getPupById,
    getHelperById,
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
    computeGlbNormalizeScalePure,
    resolvePwaInstallUiState,
    shouldRequestAndroidImmersiveFullscreenPure,
  };

  root.PupFactoryRules = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

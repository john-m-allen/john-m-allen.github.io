// Sonic Gauntlet — Pure Rules, Roster, Dungeon Generator, Combat & Persistent Progression Engine
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.SonicGauntletRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const META_STORAGE_KEY = 'sonic_gauntlet_meta_v1';
  const CELL_SIZE = 2.0; // Each dungeon tile is 2x2m; corridors are 3+ tiles (>= 6m wide)
  const MAX_SIM_DT = 0.05;
  const DEFAULT_HEAL_COOLDOWN = 60.0;
  const DEFAULT_HEAL_RATIO = 0.42;

  const ARENA_HALF_SIZE = 60; // 120m x 120m (half of prior 240m) cohesive wrap-around Warcraft-3-style map!
  const MAX_HERO_LEVEL = 99;
  const SUPER_SONIC_DURATION = 15.0;
  const ULTIMATE_DURATION = 4.0;
  const DEATH_ANIM_DURATION = 2.0;
  const CHAO_GUARDIAN_INTERVAL = 7.0;
  const CHAO_GUARDIAN_POPUP_SEC = 2.0;
  const DEFAULT_ULT_COOLDOWN = 45.0;
  const PORTAL_SPAWN_DELAY_SEC = 5.0;
  const RING_HEAL_RATIO = 0.05;
  const RING_SCATTER_INVULN_SEC = 1.0;
  const CONTACT_DAMAGE_COOLDOWN_SEC = 0.45;
  const BOSS_UPGRADE_DELAY_SEC = 0.85;
  const BOSSES_PER_ZONE = 5;
  const ENRAGE_START_SEC = 300; // 5 minutes
  const ENRAGE_INTERVAL_SEC = 20; // +10% compounding every 20s after 5 min
  const RECOMMENDED_LEVELS = [1, 10, 20, 30, 40, 50, 60, 70];
  const HERO_ULTIMATES = {
    sonic: {
      id: 'spin_attack',
      name: 'Spin Attack',
      color: '#38bdf8',
      desc: 'Bounces across enemies 20 times in a blazing spin ball!',
    },
    shadow: {
      id: 'dual_pistols',
      name: 'Dual Pistols',
      color: '#ef4444',
      desc: 'Locks onto the closest enemy for 20 rapid pistol shots!',
    },
    knuckles: {
      id: 'knuckles_punch',
      name: 'Knuckles Punch',
      color: '#f97316',
      desc: 'Delivers a massive 10x damage explosion punch!',
    },
    tails: {
      id: 'flying_tornado',
      name: 'Flying Tornado',
      color: '#dc2626',
      desc: 'The Tornado biplane drops 30 explosions across the screen!',
    },
    amy: {
      id: 'hammer_spin',
      name: 'Hammer Spin',
      color: '#ec4899',
      desc: 'Spins 360 degrees hitting nearby enemies 15 times!',
    },
    silver: {
      id: 'psychic_storm',
      name: 'Psychic Storm',
      color: '#2dd4bf',
      desc: 'Marks enemies forever: 1-shot non-bosses, +20% damage to bosses!',
    },
    mighty: {
      id: 'earth_fissure',
      name: 'Earth Fissure',
      color: '#f59e0b',
      desc: 'Splits the earth through the nearest foe with a 10x mountain ridge!',
    },
    tikal: {
      id: 'chao_guardian',
      name: 'Chao Guardian',
      color: '#22c55e',
      desc: 'Summons 1 Chao (lost on hit) that clears projectiles every 7s!',
    },
  };
  const CHAOS_EMERALD_COLORS = [
    { id: 'red', hex: '#ef4444', name: 'Red Emerald' },
    { id: 'blue', hex: '#3b82f6', name: 'Blue Emerald' },
    { id: 'yellow', hex: '#facc15', name: 'Yellow Emerald' },
    { id: 'green', hex: '#22c55e', name: 'Green Emerald' },
    { id: 'cyan', hex: '#06b6d4', name: 'Cyan Emerald' },
    { id: 'purple', hex: '#a855f7', name: 'Purple Emerald' },
    { id: 'white', hex: '#f8fafc', name: 'White Emerald' },
  ];

  function wrapCoord(val, half = ARENA_HALF_SIZE) {
    const span = half * 2;
    let r = (val + half) % span;
    if (r < 0) r += span;
    return r - half;
  }

  function wrapDelta(target, origin, half = ARENA_HALF_SIZE) {
    const span = half * 2;
    let d = target - origin;
    if (d > half) d -= span;
    else if (d < -half) d += span;
    return d;
  }

  function wrapDistance(x1, z1, x2, z2, half = ARENA_HALF_SIZE) {
    const dx = wrapDelta(x2, x1, half);
    const dz = wrapDelta(z2, z1, half);
    return Math.hypot(dx, dz);
  }

  function angleDiffRad(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  const KILLS_BETWEEN_BOSSES = 25;
  const ENDLESS_ZONE_NUM = 9;
  const ENDLESS_THEME_ROTATE_SEC = 300;

  function getBossKillThresholdPure(_zone, bossesDefeatedSoFar = 0) {
    const idx = Math.max(0, Math.min(BOSSES_PER_ZONE - 1, Math.floor(bossesDefeatedSoFar || 0)));
    return (idx + 1) * KILLS_BETWEEN_BOSSES;
  }

  function getEndlessEnemyZone(elapsedSec = 0) {
    const idx = Math.floor(Math.max(0, Number(elapsedSec) || 0) / ENDLESS_THEME_ROTATE_SEC) % ZONES.length;
    return ZONES[idx] || ZONES[0];
  }

  function getEndlessWaveScaling(killsCount = 0) {
    const tier = Math.floor(Math.max(0, Number(killsCount) || 0) / KILLS_BETWEEN_BOSSES);
    return {
      tier,
      spawnRateMult: Math.pow(1.20, tier),
      dmgMult: Math.pow(1.20, tier),
      hpMult: Math.pow(1.10, tier),
      speedMult: Math.pow(1.05, tier),
    };
  }

  function getProjectileSpeedMultForZone(globalZoneNum = 1) {
    const z = Math.min(8, Math.max(1, Number(globalZoneNum) || 1));
    return 0.4 + ((z - 1) / 7) * 0.6;
  }

  const HEROES = [
    {
      id: 'sonic',
      name: 'Sonic',
      role: 'Speedster',
      modelUrl: '/models/sonic-the-hedgehog/sonic-hd.glb',
      color: '#2563eb',
      accent: '#facc15',
      walkSpeed: 7.4,
      attackRange: 2.5,
      attackInterval: 0.42,
      baseDmg: 26,
      baseHp: 51,
      attackStyle: 'melee_spin',
      aoeRadius: 1.5,
      projectileSpeed: 0,
      pierceCount: 1,
      bonusTag: 'swarmer',
      bonusMult: 1.28,
      luckBonus: 0.15,
      magnetBonus: 2.2,
      healCooldownMult: 1.0,
      healPowerMult: 1.0,
      damageReduction: 0.0,
      regenPerSec: 0,
      perkTitle: 'Super Sonic Emeralds',
      perkDesc: 'Spin-Dash +28% vs Swarmers. Collect 7 Chaos Emeralds to become invincible Super Sonic (1-shot KOs for 15s)!',
      speedRating: 5,
      powerRating: 3,
      rangeRating: 2,
      toughRating: 3,
    },
    {
      id: 'tails',
      name: 'Tails',
      role: 'Inventor',
      modelUrl: '/models/sonic-the-hedgehog/tails_sonic_the_hedgehog.glb',
      color: '#f59e0b',
      accent: '#fef08a',
      walkSpeed: 6.3,
      attackRange: 6.5,
      attackInterval: 0.58,
      baseDmg: 17,
      baseHp: 32,
      attackStyle: 'twin_bolt',
      aoeRadius: 0.8,
      projectileSpeed: 15.5,
      pierceCount: 1,
      bonusTag: 'aerial',
      bonusMult: 1.30,
      luckBonus: 0.10,
      magnetBonus: 1.0,
      healCooldownMult: 0.75,
      healPowerMult: 1.08,
      damageReduction: 0.0,
      regenPerSec: 0,
      perkTitle: 'Workshop Tinker',
      perkDesc: 'Fires twin energy bolts from afar, 25% faster Heal cooldown, +30% vs Flying Bots.',
      speedRating: 4,
      powerRating: 3,
      rangeRating: 5,
      toughRating: 2,
    },
    {
      id: 'knuckles',
      name: 'Knuckles',
      role: 'Brawler',
      modelUrl: '/models/sonic-the-hedgehog/knuckles_sonic_the_hedgehog.glb',
      color: '#dc2626',
      accent: '#10b981',
      walkSpeed: 5.5,
      attackRange: 2.35,
      attackInterval: 0.66,
      baseDmg: 43,
      baseHp: 66,
      attackStyle: 'melee_smash',
      aoeRadius: 2.25,
      knockback: 2.4,
      projectileSpeed: 0,
      pierceCount: 1,
      bonusTag: 'armored',
      bonusMult: 1.38,
      luckBonus: 0.0,
      magnetBonus: 0.5,
      healCooldownMult: 1.0,
      healPowerMult: 1.0,
      damageReduction: 0.08,
      regenPerSec: 0,
      perkTitle: 'Emerald Uppercut',
      perkDesc: 'Heavy AoE shockwave punches knock foes back, +38% vs Armored Bots.',
      speedRating: 3,
      powerRating: 5,
      rangeRating: 2,
      toughRating: 4,
    },
    {
      id: 'amy',
      name: 'Amy Rose',
      role: 'Hammer Ace',
      modelUrl: '/models/sonic-the-hedgehog/amy_rose_sonic_rumble.glb',
      color: '#ec4899',
      accent: '#f43f5e',
      walkSpeed: 6.1,
      attackRange: 2.95,
      attackInterval: 0.60,
      baseDmg: 33,
      baseHp: 56,
      attackStyle: 'hammer_cleave',
      aoeRadius: 2.5,
      knockback: 1.5,
      projectileSpeed: 0,
      pierceCount: 1,
      bonusTag: 'ground',
      bonusMult: 1.28,
      luckBonus: 0.10,
      magnetBonus: 0.8,
      healCooldownMult: 0.92,
      healPowerMult: 1.15,
      damageReduction: 0.04,
      regenPerSec: 0,
      healEveryNthHit: 4,
      perkTitle: 'Piko Heart Swing',
      perkDesc: 'Wide Piko Hammer cleave hits crowds; every 4th smash restores +5 HP!',
      speedRating: 4,
      powerRating: 4,
      rangeRating: 3,
      toughRating: 3,
    },
    {
      id: 'shadow',
      name: 'Shadow',
      role: 'Chaos Striker',
      modelUrl: '/models/sonic-the-hedgehog/shadow_movie_sonic_movie_3.glb',
      color: '#1e293b',
      accent: '#ef4444',
      walkSpeed: 7.0,
      attackRange: 6.4,
      attackInterval: 0.44,
      baseDmg: 24,
      baseHp: 35,
      attackStyle: 'dual_pistol',
      aoeRadius: 0.85,
      projectileSpeed: 21.0,
      pierceCount: 2,
      bonusTag: 'boss',
      bonusMult: 1.32,
      luckBonus: 0.05,
      magnetBonus: 0.8,
      healCooldownMult: 1.0,
      healPowerMult: 1.0,
      damageReduction: 0.04,
      regenPerSec: 0,
      perkTitle: 'Dual Pistols',
      perkDesc: 'Fires piercing rounds from his dual pistols & deals +32% vs Elites and Bosses.',
      speedRating: 5,
      powerRating: 4,
      rangeRating: 4,
      toughRating: 3,
    },
    {
      id: 'silver',
      name: 'Silver',
      role: 'Telekinetic',
      modelUrl: '/models/sonic-the-hedgehog/silver_the_hedgehog.glb',
      color: '#06b6d4',
      accent: '#e2e8f0',
      walkSpeed: 5.8,
      attackRange: 7.5,
      attackInterval: 0.65,
      baseDmg: 21,
      baseHp: 32,
      attackStyle: 'psychic_wave',
      aoeRadius: 1.4,
      knockback: 1.4,
      slowSec: 1.6,
      projectileSpeed: 14.0,
      pierceCount: 1,
      bonusTag: 'ranged',
      bonusMult: 1.30,
      luckBonus: 0.08,
      magnetBonus: 1.5,
      healCooldownMult: 1.0,
      healPowerMult: 1.0,
      damageReduction: 0.0,
      regenPerSec: 0,
      perkTitle: 'Psychokinesis',
      perkDesc: 'Longest-range psychic blasts slow enemies by 35% and push Badniks back!',
      speedRating: 3,
      powerRating: 3,
      rangeRating: 5,
      toughRating: 2,
    },
    {
      id: 'mighty',
      name: 'Mighty',
      role: 'Armored Tank',
      modelUrl: '/models/sonic-the-hedgehog/mighty_the_armadillo_modern_sonic_blitz.glb',
      color: '#991b1b',
      accent: '#fbbf24',
      walkSpeed: 5.2,
      attackRange: 2.4,
      attackInterval: 0.72,
      baseDmg: 39,
      baseHp: 81,
      attackStyle: 'melee_smash',
      aoeRadius: 2.3,
      knockback: 2.0,
      projectileSpeed: 0,
      pierceCount: 1,
      bonusTag: 'armored',
      bonusMult: 1.30,
      luckBonus: 0.0,
      magnetBonus: 0.4,
      healCooldownMult: 1.0,
      healPowerMult: 1.05,
      damageReduction: 0.25,
      regenPerSec: 0,
      perkTitle: 'Hard Shell',
      perkDesc: 'Takes 25% less damage from all hits and slams the ground with sturdy armor.',
      speedRating: 2,
      powerRating: 4,
      rangeRating: 2,
      toughRating: 5,
    },
    {
      id: 'tikal',
      name: 'Tikal',
      role: 'Emerald Mystic',
      modelUrl: '/models/sonic-the-hedgehog/tikal_the_echidna_modern_sonic_blitz.glb',
      color: '#ea580c',
      accent: '#34d399',
      walkSpeed: 5.9,
      attackRange: 6.1,
      attackInterval: 0.56,
      baseDmg: 20,
      baseHp: 37,
      attackStyle: 'light_orb',
      aoeRadius: 1.1,
      projectileSpeed: 14.5,
      pierceCount: 1,
      bonusTag: 'boss',
      bonusMult: 1.28,
      luckBonus: 0.20,
      magnetBonus: 1.2,
      healCooldownMult: 0.85,
      healPowerMult: 1.45,
      damageReduction: 0.06,
      regenPerSec: 0.8,
      perkTitle: 'Emerald Blessing',
      perkDesc: 'Heal ability restores +45% more HP, cools faster, and grants gentle HP regen!',
      speedRating: 3,
      powerRating: 3,
      rangeRating: 4,
      toughRating: 4,
    },
  ];

  const ZONES = [
    {
      id: 'green_hill',
      zoneIndex: 1,
      name: 'Green Hill Ruins',
      subtitle: 'Open Emerald Field & Badnik Swarms',
      floorsCount: 1,
      bossKillsTarget: 125,
      bossId: 'boss_rusty_rose',
      bossIds: [
        'boss_gh_mototank',
        'boss_gh_buzzqueen',
        'boss_gh_buzzalpha',
        'boss_gh_spina',
        'boss_rusty_rose',
      ],
      bossName: 'Rusty Rose',
      waveEnemyIds: ['motobug', 'buzzbomber', 'crabmeat', 'eggpawn'],
      skyColor: '#38bdf8',
      fogColor: '#93c5fd',
      floorColorA: '#4ade80',
      floorColorB: '#16a34a',
      wallColor: '#b45309',
      wallTrim: '#facc15',
      accentColor: '#10b981',
      landmark: 'none',
    },
    {
      id: 'chemical_plant',
      zoneIndex: 2,
      name: 'Chemical Plant',
      subtitle: 'Neon Arena & Rogue Boss Hunt',
      floorsCount: 1,
      bossKillsTarget: 125,
      bossId: 'boss_rouge',
      bossIds: [
        'boss_cp_crabtitan',
        'boss_cp_eggbruiser',
        'boss_cp_eggkeeper',
        'boss_cp_gamma',
        'boss_rouge',
      ],
      bossName: 'Rouge the Bat',
      waveEnemyIds: ['cp_sludgebot', 'cp_acidwasp', 'cp_toxictank', 'cp_pipelancer'],
      skyColor: '#312e81',
      fogColor: '#4338ca',
      floorColorA: '#0ea5e9',
      floorColorB: '#db2777',
      wallColor: '#475569',
      wallTrim: '#06b6d4',
      accentColor: '#ec4899',
      landmark: 'none',
    },
    {
      id: 'sky_sanctuary',
      zoneIndex: 3,
      name: 'Sky Sanctuary',
      subtitle: 'Golden Clouds & Aerial Siege',
      floorsCount: 1,
      bossKillsTarget: 125,
      bossId: 'boss_chaos_sonic',
      bossIds: [
        'boss_ss_galesentinel',
        'boss_ss_thunderbeetle',
        'boss_ss_omega',
        'boss_ss_metalsonic',
        'boss_chaos_sonic',
      ],
      bossName: 'Chaos',
      waveEnemyIds: ['ss_cloudskimmer', 'ss_galehawk', 'ss_pillarbot', 'ss_skyknight'],
      skyColor: '#38bdf8',
      fogColor: '#bae6fd',
      floorColorA: '#f8fafc',
      floorColorB: '#fef08a',
      wallColor: '#d97706',
      wallTrim: '#fde047',
      accentColor: '#3b82f6',
      landmark: 'none',
    },
    {
      id: 'eggman_fortress',
      zoneIndex: 4,
      name: 'Eggman Fortress',
      subtitle: 'Iron Arena & Final Showdown',
      floorsCount: 1,
      bossKillsTarget: 125,
      bossId: 'boss_eggman',
      bossIds: [
        'boss_ef_crusher',
        'boss_ef_dreadwalker',
        'boss_ef_mechawing',
        'boss_ef_deatheggrobot',
        'boss_eggman',
      ],
      bossName: 'Dr. Eggman Mega-Pod',
      waveEnemyIds: ['ef_sawdrone', 'ef_laserturret', 'ef_ironjuggernaut', 'ef_fortresspawn'],
      skyColor: '#1f2937',
      fogColor: '#374151',
      floorColorA: '#450a0a',
      floorColorB: '#27272a',
      wallColor: '#7f1d1d',
      wallTrim: '#f59e0b',
      accentColor: '#ef4444',
      landmark: 'none',
    },
  ];

  const ENEMY_TYPES = {
    motobug: {
      id: 'motobug',
      name: 'Moto Bug',
      policy: 'chaser',
      tags: ['ground', 'swarmer'],
      isArmored: false,
      baseHp: 38,
      baseDmg: 7,
      speed: 4.1,
      range: 1.35,
      attackInterval: 1.05,
      xpValue: 18,
      ringValue: 3,
      radius: 0.65,
      scale: 1.0,
    },
    buzzbomber: {
      id: 'buzzbomber',
      name: 'Buzz Bomber',
      policy: 'kiter',
      tags: ['aerial', 'ranged'],
      isArmored: false,
      baseHp: 34,
      baseDmg: 9,
      speed: 3.6,
      range: 6.2,
      attackInterval: 1.65,
      telegraphSec: 0.45,
      xpValue: 24,
      ringValue: 4,
      radius: 0.65,
      scale: 1.0,
    },
    crabmeat: {
      id: 'crabmeat',
      name: 'Crabmeat',
      policy: 'turret',
      tags: ['ground', 'armored', 'ranged'],
      isArmored: true,
      baseHp: 68,
      baseDmg: 11,
      speed: 2.3,
      range: 5.5,
      attackInterval: 1.85,
      telegraphSec: 0.50,
      xpValue: 30,
      ringValue: 5,
      radius: 0.85,
      scale: 1.1,
    },
    eggpawn: {
      id: 'eggpawn',
      name: 'Egg Pawn',
      policy: 'charger',
      tags: ['ground', 'armored'],
      isArmored: true,
      baseHp: 78,
      baseDmg: 14,
      speed: 2.9,
      range: 5.8,
      attackInterval: 2.2,
      telegraphSec: 0.65,
      chargeSpeed: 10.5,
      xpValue: 34,
      ringValue: 6,
      radius: 0.8,
      scale: 1.05,
    },
    // Zone 2 — Chemical Plant unique themed wave enemies
    cp_sludgebot: {
      id: 'cp_sludgebot',
      name: 'Sludge Bot',
      policy: 'chaser',
      tags: ['ground', 'swarmer'],
      isArmored: false,
      baseHp: 42,
      baseDmg: 8,
      speed: 4.3,
      range: 1.35,
      attackInterval: 1.02,
      xpValue: 20,
      ringValue: 3,
      radius: 0.68,
      scale: 1.0,
      roleDmgFactor: 0.85,
      meleeColor: '#e879f9',
    },
    cp_acidwasp: {
      id: 'cp_acidwasp',
      name: 'Acid Wasp',
      policy: 'kiter',
      tags: ['aerial', 'ranged'],
      isArmored: false,
      baseHp: 38,
      baseDmg: 9,
      speed: 3.8,
      range: 6.4,
      attackInterval: 1.58,
      telegraphSec: 0.45,
      xpValue: 26,
      ringValue: 4,
      radius: 0.66,
      scale: 1.02,
      roleDmgFactor: 0.92,
      projStyle: 'laser',
      projColor: '#e879f9',
    },
    cp_toxictank: {
      id: 'cp_toxictank',
      name: 'Toxic Tank',
      policy: 'turret',
      tags: ['ground', 'armored', 'ranged'],
      isArmored: true,
      baseHp: 74,
      baseDmg: 12,
      speed: 2.35,
      range: 5.8,
      attackInterval: 1.82,
      telegraphSec: 0.5,
      xpValue: 32,
      ringValue: 5,
      radius: 0.86,
      scale: 1.12,
      roleDmgFactor: 1.0,
      projStyle: 'missile',
      projColor: '#22d3ee',
    },
    cp_pipelancer: {
      id: 'cp_pipelancer',
      name: 'Pipe Lancer',
      policy: 'charger',
      tags: ['ground', 'armored'],
      isArmored: true,
      baseHp: 82,
      baseDmg: 14,
      speed: 3.05,
      range: 6.0,
      attackInterval: 2.15,
      telegraphSec: 0.62,
      chargeSpeed: 10.8,
      xpValue: 36,
      ringValue: 6,
      radius: 0.8,
      scale: 1.08,
      roleDmgFactor: 1.12,
      meleeColor: '#06b6d4',
    },
    // Zone 3 — Sky Sanctuary unique themed wave enemies
    ss_cloudskimmer: {
      id: 'ss_cloudskimmer',
      name: 'Cloud Skimmer',
      policy: 'chaser',
      tags: ['aerial', 'swarmer'],
      isArmored: false,
      baseHp: 46,
      baseDmg: 8,
      speed: 4.45,
      range: 1.4,
      attackInterval: 1.0,
      xpValue: 22,
      ringValue: 3,
      radius: 0.66,
      scale: 1.02,
      roleDmgFactor: 0.85,
      meleeColor: '#38bdf8',
    },
    ss_galehawk: {
      id: 'ss_galehawk',
      name: 'Gale Hawk',
      policy: 'kiter',
      tags: ['aerial', 'ranged'],
      isArmored: false,
      baseHp: 42,
      baseDmg: 10,
      speed: 4.0,
      range: 6.6,
      attackInterval: 1.54,
      telegraphSec: 0.44,
      xpValue: 28,
      ringValue: 4,
      radius: 0.68,
      scale: 1.06,
      roleDmgFactor: 0.92,
      projStyle: 'laser',
      projColor: '#38bdf8',
    },
    ss_pillarbot: {
      id: 'ss_pillarbot',
      name: 'Pillar Guard',
      policy: 'turret',
      tags: ['ground', 'armored', 'ranged'],
      isArmored: true,
      baseHp: 78,
      baseDmg: 12,
      speed: 2.35,
      range: 5.9,
      attackInterval: 1.8,
      telegraphSec: 0.5,
      xpValue: 34,
      ringValue: 5,
      radius: 0.86,
      scale: 1.12,
      roleDmgFactor: 1.0,
      projStyle: 'orb',
      projColor: '#facc15',
    },
    ss_skyknight: {
      id: 'ss_skyknight',
      name: 'Sky Knight',
      policy: 'charger',
      tags: ['ground', 'armored'],
      isArmored: true,
      baseHp: 86,
      baseDmg: 15,
      speed: 3.15,
      range: 6.2,
      attackInterval: 2.1,
      telegraphSec: 0.6,
      chargeSpeed: 11.2,
      xpValue: 38,
      ringValue: 6,
      radius: 0.82,
      scale: 1.1,
      roleDmgFactor: 1.12,
      meleeColor: '#facc15',
    },
    // Zone 4 — Eggman Fortress unique themed wave enemies
    ef_sawdrone: {
      id: 'ef_sawdrone',
      name: 'Saw Drone',
      policy: 'chaser',
      tags: ['ground', 'swarmer'],
      isArmored: false,
      baseHp: 50,
      baseDmg: 9,
      speed: 4.55,
      range: 1.42,
      attackInterval: 0.96,
      xpValue: 24,
      ringValue: 4,
      radius: 0.68,
      scale: 1.04,
      roleDmgFactor: 0.85,
      meleeColor: '#ef4444',
    },
    ef_laserturret: {
      id: 'ef_laserturret',
      name: 'Laser Drone',
      policy: 'kiter',
      tags: ['aerial', 'ranged'],
      isArmored: false,
      baseHp: 46,
      baseDmg: 10,
      speed: 3.9,
      range: 6.8,
      attackInterval: 1.48,
      telegraphSec: 0.42,
      xpValue: 30,
      ringValue: 5,
      radius: 0.68,
      scale: 1.06,
      roleDmgFactor: 0.92,
      projStyle: 'laser',
      projColor: '#ef4444',
    },
    ef_ironjuggernaut: {
      id: 'ef_ironjuggernaut',
      name: 'Iron Turret',
      policy: 'turret',
      tags: ['ground', 'armored', 'ranged'],
      isArmored: true,
      baseHp: 84,
      baseDmg: 13,
      speed: 2.35,
      range: 6.1,
      attackInterval: 1.75,
      telegraphSec: 0.48,
      xpValue: 36,
      ringValue: 6,
      radius: 0.88,
      scale: 1.15,
      roleDmgFactor: 1.0,
      projStyle: 'missile',
      projColor: '#f59e0b',
    },
    ef_fortresspawn: {
      id: 'ef_fortresspawn',
      name: 'Iron Pawn',
      policy: 'charger',
      tags: ['ground', 'armored'],
      isArmored: true,
      baseHp: 92,
      baseDmg: 16,
      speed: 3.2,
      range: 6.4,
      attackInterval: 2.05,
      telegraphSec: 0.58,
      chargeSpeed: 11.6,
      xpValue: 40,
      ringValue: 6,
      radius: 0.82,
      scale: 1.12,
      roleDmgFactor: 1.12,
      meleeColor: '#f59e0b',
    },
    spinner: {
      id: 'spinner',
      name: 'Spinner',
      policy: 'orbiter',
      tags: ['aerial', 'swarmer'],
      isArmored: false,
      baseHp: 42,
      baseDmg: 8,
      speed: 4.5,
      range: 1.6,
      attackInterval: 1.15,
      xpValue: 22,
      ringValue: 4,
      radius: 0.65,
      scale: 1.0,
    },
    // --- Level 1: Green Hill Ruins (5 Unique Bosses) ---
    boss_gh_mototank: {
      id: 'boss_gh_mototank',
      name: 'Mega Moto-Tank',
      policy: 'boss',
      movePattern: 'charge_lunge',
      tags: ['boss', 'armored', 'ground'],
      isArmored: true,
      isBoss: true,
      baseHp: 465,
      baseDmg: 15,
      speed: 3.1,
      range: 2.8,
      attackInterval: 1.55,
      telegraphSec: 0.85,
      slamRadius: 3.7,
      slamCooldown: 4.7,
      xpValue: 180,
      ringValue: 1,
      radius: 1.45,
      scale: 1.75,
    },
    boss_gh_buzzqueen: {
      id: 'boss_gh_buzzqueen',
      name: 'Buzz-Queen Hornet',
      policy: 'boss',
      movePattern: 'orbit_loop',
      tags: ['boss', 'aerial', 'ranged'],
      isArmored: false,
      isBoss: true,
      baseHp: 540,
      baseDmg: 16,
      speed: 3.7,
      range: 5.5,
      attackInterval: 1.45,
      telegraphSec: 0.82,
      slamRadius: 3.8,
      slamCooldown: 4.4,
      xpValue: 210,
      ringValue: 1,
      radius: 1.38,
      scale: 1.7,
    },
    boss_gh_buzzalpha: {
      id: 'boss_gh_buzzalpha',
      name: 'Sky Buzz Alpha',
      policy: 'boss',
      movePattern: 'retreat_dash',
      modelUrl: '/models/sonic-the-hedgehog/buzzbomber.glb',
      tags: ['boss', 'aerial', 'ranged'],
      isArmored: false,
      isBoss: true,
      baseHp: 660,
      baseDmg: 17,
      speed: 3.9,
      range: 5.8,
      attackInterval: 1.4,
      telegraphSec: 0.8,
      slamRadius: 4.0,
      slamCooldown: 4.3,
      xpValue: 240,
      ringValue: 1,
      radius: 1.42,
      scale: 1.85,
    },
    boss_gh_spina: {
      id: 'boss_gh_spina',
      name: 'Spina Blade',
      policy: 'boss',
      movePattern: 'strafe_hop',
      modelUrl: '/models/sonic-the-hedgehog/Spinner.glb',
      modelRot: { x: -Math.PI / 2, y: 0, z: 0 },
      tags: ['boss', 'aerial', 'swarmer'],
      isArmored: true,
      isBoss: true,
      baseHp: 765,
      baseDmg: 18,
      speed: 4.2,
      range: 3.0,
      attackInterval: 1.35,
      telegraphSec: 0.78,
      slamRadius: 4.2,
      slamCooldown: 4.1,
      xpValue: 260,
      ringValue: 1,
      radius: 1.4,
      scale: 1.85,
    },
    boss_rusty_rose: {
      id: 'boss_rusty_rose',
      name: 'Rusty Rose',
      policy: 'boss',
      movePattern: 'retreat_dash',
      modelUrl: '/models/sonic-the-hedgehog/rusty_rose_-__sonic_dash.glb',
      tags: ['boss', 'armored', 'ground'],
      isArmored: true,
      isBoss: true,
      baseHp: 930,
      baseDmg: 19,
      speed: 3.6,
      range: 2.8,
      attackInterval: 1.35,
      telegraphSec: 0.8,
      slamRadius: 4.2,
      slamCooldown: 4.2,
      xpValue: 300,
      ringValue: 1,
      radius: 1.45,
      scale: 1.95,
    },

    // --- Level 2: Chemical Plant (5 Unique Bosses) ---
    boss_cp_crabtitan: {
      id: 'boss_cp_crabtitan',
      name: 'Toxic Crab-Titan',
      policy: 'boss',
      movePattern: 'strafe_hop',
      tags: ['boss', 'armored', 'ranged'],
      isArmored: true,
      isBoss: true,
      baseHp: 690,
      baseDmg: 18,
      speed: 2.8,
      range: 5.5,
      attackInterval: 1.5,
      telegraphSec: 0.82,
      slamRadius: 4.1,
      slamCooldown: 4.5,
      xpValue: 250,
      ringValue: 1,
      radius: 1.55,
      scale: 1.82,
    },
    boss_cp_eggbruiser: {
      id: 'boss_cp_eggbruiser',
      name: 'Neon Egg-Bruiser',
      policy: 'boss',
      movePattern: 'charge_lunge',
      tags: ['boss', 'armored', 'ground'],
      isArmored: true,
      isBoss: true,
      baseHp: 795,
      baseDmg: 19,
      speed: 3.3,
      range: 3.0,
      attackInterval: 1.42,
      telegraphSec: 0.8,
      slamRadius: 4.2,
      slamCooldown: 4.2,
      xpValue: 280,
      ringValue: 1,
      radius: 1.48,
      scale: 1.78,
    },
    boss_cp_eggkeeper: {
      id: 'boss_cp_eggkeeper',
      name: 'Egg Keeper E-106',
      policy: 'boss',
      movePattern: 'relentless_march',
      modelUrl: '/models/sonic-the-hedgehog/sonic_adventure_-_egg_keeper.glb',
      tags: ['boss', 'armored', 'ground'],
      isArmored: true,
      isBoss: true,
      baseHp: 930,
      baseDmg: 20,
      speed: 3.5,
      range: 3.6,
      attackInterval: 1.38,
      telegraphSec: 0.78,
      slamRadius: 4.3,
      slamCooldown: 4.1,
      xpValue: 320,
      ringValue: 1,
      radius: 1.46,
      scale: 1.9,
    },
    boss_cp_gamma: {
      id: 'boss_cp_gamma',
      name: 'E-102 Gamma',
      policy: 'boss',
      movePattern: 'retreat_dash',
      modelUrl: '/models/sonic-the-hedgehog/e-102_gamma-_sonic_adventure_dx_directors_cut.glb',
      tags: ['boss', 'armored', 'ranged'],
      isArmored: true,
      isBoss: true,
      baseHp: 1065,
      baseDmg: 21,
      speed: 3.6,
      range: 6.2,
      attackInterval: 1.32,
      telegraphSec: 0.78,
      slamRadius: 4.4,
      slamCooldown: 4.0,
      xpValue: 350,
      ringValue: 1,
      radius: 1.48,
      scale: 1.95,
    },
    boss_rouge: {
      id: 'boss_rouge',
      name: 'Rouge the Bat',
      policy: 'boss',
      movePattern: 'orbit_loop',
      modelUrl: '/models/sonic-the-hedgehog/rouge_the_bat_sonic_prime.glb',
      tags: ['boss', 'aerial', 'swarmer'],
      isArmored: false,
      isBoss: true,
      baseHp: 1200,
      baseDmg: 22,
      speed: 4.5,
      range: 5.2,
      attackInterval: 1.28,
      telegraphSec: 0.75,
      slamRadius: 4.4,
      slamCooldown: 3.9,
      xpValue: 390,
      ringValue: 1,
      radius: 1.42,
      scale: 1.88,
    },

    // --- Level 3: Sky Sanctuary (5 Unique Bosses) ---
    boss_ss_galesentinel: {
      id: 'boss_ss_galesentinel',
      name: 'Gale Sentinel',
      policy: 'boss',
      movePattern: 'orbit_loop',
      tags: ['boss', 'aerial', 'ranged'],
      isArmored: true,
      isBoss: true,
      baseHp: 930,
      baseDmg: 21,
      speed: 3.8,
      range: 5.8,
      attackInterval: 1.4,
      telegraphSec: 0.78,
      slamRadius: 4.3,
      slamCooldown: 4.2,
      xpValue: 320,
      ringValue: 1,
      radius: 1.46,
      scale: 1.78,
    },
    boss_ss_thunderbeetle: {
      id: 'boss_ss_thunderbeetle',
      name: 'Thunder Beetle',
      policy: 'boss',
      movePattern: 'charge_lunge',
      tags: ['boss', 'armored', 'swarmer'],
      isArmored: true,
      isBoss: true,
      baseHp: 1065,
      baseDmg: 22,
      speed: 3.9,
      range: 3.1,
      attackInterval: 1.34,
      telegraphSec: 0.76,
      slamRadius: 4.4,
      slamCooldown: 4.0,
      xpValue: 360,
      ringValue: 1,
      radius: 1.5,
      scale: 1.82,
    },
    boss_ss_omega: {
      id: 'boss_ss_omega',
      name: 'E-123 Omega',
      policy: 'boss',
      movePattern: 'relentless_march',
      modelUrl: '/models/sonic-the-hedgehog/sonic_generations_-_e-123_omega_statue.glb',
      stripGround: true,
      tags: ['boss', 'armored', 'ranged'],
      isArmored: true,
      isBoss: true,
      baseHp: 1230,
      baseDmg: 24,
      speed: 3.2,
      range: 6.4,
      attackInterval: 1.3,
      telegraphSec: 0.76,
      slamRadius: 4.6,
      slamCooldown: 3.9,
      xpValue: 410,
      ringValue: 1,
      radius: 1.55,
      scale: 2.05,
    },
    boss_ss_metalsonic: {
      id: 'boss_ss_metalsonic',
      name: 'Metal Sonic',
      policy: 'boss',
      movePattern: 'retreat_dash',
      modelUrl: '/models/sonic-the-hedgehog/sonic_blitz_-_metal_sonic.glb',
      tags: ['boss', 'aerial', 'swarmer'],
      isArmored: false,
      isBoss: true,
      baseHp: 1365,
      baseDmg: 25,
      speed: 4.9,
      range: 3.5,
      attackInterval: 1.22,
      telegraphSec: 0.72,
      slamRadius: 4.5,
      slamCooldown: 3.7,
      xpValue: 450,
      ringValue: 1,
      radius: 1.4,
      scale: 1.85,
    },
    boss_chaos_sonic: {
      id: 'boss_chaos_sonic',
      name: 'Chaos',
      policy: 'boss',
      movePattern: 'strafe_hop',
      modelUrl: '/models/sonic-the-hedgehog/chaos_sonic.glb',
      tags: ['boss', 'swarmer'],
      isArmored: false,
      isBoss: true,
      baseHp: 1530,
      baseDmg: 26,
      speed: 4.7,
      range: 2.9,
      attackInterval: 1.2,
      telegraphSec: 0.74,
      slamRadius: 4.7,
      slamCooldown: 3.7,
      xpValue: 490,
      ringValue: 1,
      radius: 1.45,
      scale: 1.95,
    },

    // --- Level 4: Eggman Fortress (5 Unique Bosses) ---
    boss_ef_crusher: {
      id: 'boss_ef_crusher',
      name: 'Obsidian Crusher',
      policy: 'boss',
      movePattern: 'charge_lunge',
      tags: ['boss', 'armored', 'ground'],
      isArmored: true,
      isBoss: true,
      baseHp: 1230,
      baseDmg: 25,
      speed: 3.2,
      range: 3.2,
      attackInterval: 1.42,
      telegraphSec: 0.8,
      slamRadius: 4.6,
      slamCooldown: 4.1,
      xpValue: 420,
      ringValue: 1,
      radius: 1.56,
      scale: 1.85,
    },
    boss_ef_dreadwalker: {
      id: 'boss_ef_dreadwalker',
      name: 'Inferno Dread-Walker',
      policy: 'boss',
      movePattern: 'relentless_march',
      tags: ['boss', 'armored', 'ranged'],
      isArmored: true,
      isBoss: true,
      baseHp: 1410,
      baseDmg: 26,
      speed: 3.3,
      range: 6.2,
      attackInterval: 1.35,
      telegraphSec: 0.78,
      slamRadius: 4.7,
      slamCooldown: 3.9,
      xpValue: 470,
      ringValue: 1,
      radius: 1.62,
      scale: 1.85,
    },
    boss_ef_mechawing: {
      id: 'boss_ef_mechawing',
      name: 'Jet-Wing Mecha',
      policy: 'boss',
      movePattern: 'orbit_loop',
      modelUrl: '/models/sonic-the-hedgehog/scene%20500%207.glb',
      tags: ['boss', 'aerial', 'ranged'],
      isArmored: false,
      isBoss: true,
      baseHp: 1620,
      baseDmg: 27,
      speed: 4.6,
      range: 5.8,
      attackInterval: 1.26,
      telegraphSec: 0.74,
      slamRadius: 4.8,
      slamCooldown: 3.7,
      xpValue: 530,
      ringValue: 1,
      radius: 1.48,
      scale: 1.9,
    },
    boss_ef_deatheggrobot: {
      id: 'boss_ef_deatheggrobot',
      name: 'Death Egg Robot',
      policy: 'boss',
      movePattern: 'retreat_dash',
      modelUrl: '/models/sonic-the-hedgehog/death_egg_robot.glb',
      tags: ['boss', 'armored', 'ground'],
      isArmored: true,
      isBoss: true,
      baseHp: 1920,
      baseDmg: 29,
      speed: 3.1,
      range: 4.2,
      attackInterval: 1.32,
      telegraphSec: 0.78,
      slamRadius: 5.2,
      slamCooldown: 3.6,
      xpValue: 610,
      ringValue: 1,
      radius: 1.68,
      scale: 2.15,
    },
    boss_chaos_sonic_mega: {
      id: 'boss_chaos_sonic_mega',
      name: 'Overcharged Chaos',
      policy: 'boss',
      movePattern: 'strafe_hop',
      modelUrl: '/models/sonic-the-hedgehog/chaos_sonic.glb',
      tags: ['boss', 'aerial', 'armored'],
      isArmored: true,
      isBoss: true,
      baseHp: 1380,
      baseDmg: 26,
      speed: 4.8,
      range: 2.8,
      attackInterval: 1.15,
      telegraphSec: 0.75,
      slamRadius: 4.7,
      slamCooldown: 3.6,
      xpValue: 480,
      ringValue: 1,
      radius: 1.4,
      scale: 1.72,
    },
    boss_eggman: {
      id: 'boss_eggman',
      name: 'Dr. Eggman Mega-Pod',
      policy: 'boss',
      movePattern: 'orbit_loop',
      modelUrl: '/models/sonic-the-hedgehog/sonic_forces_-_dr._eggman.glb',
      tags: ['boss', 'armored', 'ranged'],
      isArmored: true,
      isBoss: true,
      baseHp: 2250,
      baseDmg: 31,
      speed: 3.5,
      range: 6.8,
      attackInterval: 1.38,
      telegraphSec: 0.8,
      slamRadius: 5.2,
      slamCooldown: 3.6,
      xpValue: 750,
      ringValue: 1,
      radius: 1.62,
      scale: 1.95,
    },
  };

  const UPGRADES = [
    {
      id: 'fire_fists',
      name: 'Chaos Fire Gloves',
      rarityBias: 1.05,
      maxStacks: 4,
      icon: 'fire',
      color: '#f97316',
      desc: 'Ignites Badniks for massive blazing Damage-over-Time!',
    },
    {
      id: 'lightning_arc',
      name: 'Lightning Arc Coil',
      rarityBias: 1.05,
      maxStacks: 4,
      icon: 'lightning',
      color: '#06b6d4',
      desc: 'Bounces powerful chain lightning between nearby enemies!',
    },
    {
      id: 'rapid_spin',
      name: 'Hyper Speed Boots',
      rarityBias: 1.15,
      maxStacks: 5,
      icon: 'boots',
      color: '#3b82f6',
      desc: '+28% Attack Speed and +16% Walk Speed!',
    },
    {
      id: 'power_emerald',
      name: 'Power Emerald',
      rarityBias: 1.15,
      maxStacks: 5,
      icon: 'power',
      color: '#ef4444',
      desc: '+40% Attack Damage and huge shockwave reach!',
    },
    {
      id: 'heal_mastery',
      name: 'Vital Recovery',
      rarityBias: 1.0,
      maxStacks: 3,
      icon: 'heal',
      color: '#22c55e',
      desc: 'Ultimate cools 8s faster & Rings/Hearts heal +35% more!',
    },
    {
      id: 'armor_shell',
      name: 'Chaos Armor Vest',
      rarityBias: 1.05,
      maxStacks: 4,
      icon: 'shield',
      color: '#eab308',
      desc: '+28 Max HP (heals now!) and +14% Armor protection!',
    },
    {
      id: 'lucky_clover',
      name: 'Lucky Ring Magnet',
      rarityBias: 0.9,
      maxStacks: 3,
      icon: 'luck',
      color: '#a855f7',
      desc: 'Better Epics, +35% XP & giant Ring magnet pull!',
    },
    {
      id: 'vampire_rings',
      name: 'Heart Ring Leech',
      rarityBias: 0.95,
      maxStacks: 4,
      icon: 'heart',
      color: '#ec4899',
      desc: 'Every Badnik defeated restores +6 HP automatically!',
    },
    {
      id: 'follower_chao',
      name: 'Chao Guardian',
      rarityBias: 0.78,
      maxStacks: 3,
      icon: 'chao',
      color: '#38bdf8',
      desc: 'Summons a floating Chao buddy that fires homing aqua bolts!',
    },
    {
      id: 'follower_big',
      name: 'Big the Cat',
      rarityBias: 0.75,
      maxStacks: 3,
      icon: 'big',
      color: '#a855f7',
      desc: 'Summons Big the Cat who dashes into Badniks for heavy melee damage!',
    },
  ];

  const RARITIES = [
    { id: 'common', label: 'Hero Gear', mult: 1.0, color: '#38bdf8', weight: 32 },
    { id: 'rare', label: 'Super Rare', mult: 1.4, color: '#a855f7', weight: 44 },
    { id: 'epic', label: 'Chaos Epic', mult: 1.85, color: '#f59e0b', weight: 24 },
  ];

  function getHeroById(heroId) {
    return HEROES.find((h) => h.id === heroId) || HEROES[0];
  }

  function xpRequiredForLevel(level) {
    const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(level || 1)));
    return Math.round((3200 + (lv - 1) * 180 + Math.pow(lv - 1, 1.15) * 45) * 0.5);
  }

  function createDefaultMetaSave() {
    const heroes = {};
    for (const h of HEROES) {
      heroes[h.id] = {
        level: 1,
        xp: 0,
        totalKills: 0,
        bestFloor: 1,
      };
    }
    return {
      version: 1,
      selectedHeroId: 'sonic',
      highestZoneCleared: 0, // 0 => only Zone 1 unlocked; 1 => Zone 2 checkpoint unlocked, etc.
      totalRings: 0,
      bossesDefeated: 0,
      heroes,
    };
  }

  function normalizeMetaSave(raw) {
    const base = createDefaultMetaSave();
    if (!raw || typeof raw !== 'object') return base;
    if (HEROES.some((h) => h.id === raw.selectedHeroId)) {
      base.selectedHeroId = raw.selectedHeroId;
    }
    base.highestZoneCleared = Math.max(0, Math.floor(Number(raw.highestZoneCleared) || 0));
    base.totalRings = Math.max(0, Math.floor(Number(raw.totalRings) || 0));
    base.bossesDefeated = Math.max(0, Math.floor(Number(raw.bossesDefeated) || 0));
    if (raw.heroes && typeof raw.heroes === 'object') {
      for (const h of HEROES) {
        const src = raw.heroes[h.id];
        if (src && typeof src === 'object') {
          base.heroes[h.id] = {
            level: Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(src.level) || 1))),
            xp: Math.max(0, Math.floor(Number(src.xp) || 0)),
            totalKills: Math.max(0, Math.floor(Number(src.totalKills) || 0)),
            bestFloor: Math.max(1, Math.floor(Number(src.bestFloor) || 1)),
          };
        }
      }
    }
    return base;
  }

  function loadMetaSavePure(storageObj) {
    try {
      const store =
        storageObj || (typeof root.localStorage !== 'undefined' ? root.localStorage : null);
      if (!store) return createDefaultMetaSave();
      const str = store.getItem(META_STORAGE_KEY);
      if (!str) return createDefaultMetaSave();
      return normalizeMetaSave(JSON.parse(str));
    } catch {
      return createDefaultMetaSave();
    }
  }

  function saveMetaSavePure(meta, storageObj) {
    const clean = normalizeMetaSave(meta);
    try {
      const store =
        storageObj || (typeof root.localStorage !== 'undefined' ? root.localStorage : null);
      if (store) {
        store.setItem(META_STORAGE_KEY, JSON.stringify(clean));
      }
    } catch {
      // Ignore storage quota errors in restricted environments
    }
    return clean;
  }

  function awardHeroXpPure(meta, heroId, amount) {
    const gain = Math.max(0, Math.round(amount || 0));
    const entry = meta.heroes[heroId] || { level: 1, xp: 0, totalKills: 0, bestFloor: 1 };
    meta.heroes[heroId] = entry;
    if (entry.level >= MAX_HERO_LEVEL) {
      entry.level = MAX_HERO_LEVEL;
      entry.xp = 0;
      return {
        level: MAX_HERO_LEVEL,
        xp: 0,
        xpToNext: xpRequiredForLevel(MAX_HERO_LEVEL),
        leveledUp: 0,
      };
    }
    entry.xp += gain;
    let leveledUp = 0;
    while (entry.level < MAX_HERO_LEVEL && entry.xp >= xpRequiredForLevel(entry.level)) {
      entry.xp -= xpRequiredForLevel(entry.level);
      entry.level += 1;
      leveledUp += 1;
    }
    if (entry.level >= MAX_HERO_LEVEL) {
      entry.level = MAX_HERO_LEVEL;
      entry.xp = 0;
    }
    return {
      level: entry.level,
      xp: entry.xp,
      xpToNext: xpRequiredForLevel(entry.level),
      leveledUp,
    };
  }

  function getRecommendedLevelForZone(globalZoneNum) {
    const idx = Math.max(1, Math.floor(globalZoneNum || 1));
    if (idx <= RECOMMENDED_LEVELS.length) return RECOMMENDED_LEVELS[idx - 1];
    return RECOMMENDED_LEVELS[RECOMMENDED_LEVELS.length - 1] + (idx - RECOMMENDED_LEVELS.length) * 10;
  }

  function getLevelHpMult(level) {
    const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(level || 1)));
    return 1 + (lv - 1) * 0.18 + Math.pow(lv - 1, 1.65) * 0.045;
  }

  function getLevelDmgMult(level) {
    const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(level || 1)));
    return 1 + (lv - 1) * 0.16 + Math.pow(lv - 1, 1.55) * 0.038;
  }

  function getZoneAndTierForStartIndex(startZoneIdx) {
    const idx = Math.max(1, Math.floor(startZoneIdx || 1));
    const zoneIndexZero = (idx - 1) % ZONES.length;
    const chaosTier = Math.floor((idx - 1) / ZONES.length);
    const recommendedLevel = getRecommendedLevelForZone(idx);
    return {
      globalZoneNum: idx,
      zone: ZONES[zoneIndexZero],
      chaosTier,
      recommendedLevel,
    };
  }

  function getMaxUnlockedStartZonePure(meta) {
    return Math.max(1, (meta && Number(meta.highestZoneCleared)) ? meta.highestZoneCleared + 1 : 1);
  }

  function getHeroEffectiveStatsPure(heroId, level, runState) {
    const hero = getHeroById(heroId);
    const lv = Math.max(1, Math.floor(level || 1));
    const lvlBonusHp = getLevelHpMult(lv);
    const lvlBonusDmg = getLevelDmgMult(lv);
    const lvlSpeedBoost = Math.min(0.28, (lv - 1) * 0.006);

    const upg = (runState && runState.upgrades) || {};
    const rapidStacks = upg.rapid_spin || 0;
    const powerStacks = upg.power_emerald || 0;
    const armorStacks = upg.armor_shell || 0;
    const healStacks = upg.heal_mastery || 0;
    const luckyStacks = upg.lucky_clover || 0;
    const fireStacks = upg.fire_fists || 0;
    const lightningStacks = upg.lightning_arc || 0;
    const vampStacks = upg.vampire_rings || 0;

    const rarityMultSum = (runState && runState.upgradeRarityPower) || 0;

    const frenzyMult = runState && runState.frenzyTimer > 0 ? 1.55 : 1.0;
    const frenzyMoveMult = runState && runState.frenzyTimer > 0 ? 1.28 : 1.0;
    const powerPotionMult = runState && runState.powerPotionTimer > 0 ? 1.45 : 1.0;
    const superActive = Boolean(runState && runState.superSonicTimer > 0);
    const superSpeedMult = superActive ? 1.35 : 1.0;
    const superAtkMult = superActive ? 1.45 : 1.0;

    const ringsHeld = Math.max(0, Math.floor((runState && runState.ringsHeld) || 0));
    const ringDmgBonusPct = ringsHeld; // +1% damage per held ring!
    const ringDmgMult = 1 + ringDmgBonusPct * 0.01;

    const maxHp = Math.round(hero.baseHp * lvlBonusHp + armorStacks * 28 + rarityMultSum * 6);
    const atkDmg = Math.round(
      hero.baseDmg *
        lvlBonusDmg *
        (1 + powerStacks * 0.40 + rarityMultSum * 0.08) *
        powerPotionMult *
        ringDmgMult
    );
    const slowMult = runState && runState.player && runState.player.slowTimer > 0 ? 0.58 : 1.0;
    const atkSpeedMult = (1 + rapidStacks * 0.28 + lvlSpeedBoost * 0.65) * frenzyMult * superAtkMult;
    const attackInterval = Math.max(0.12, hero.attackInterval / atkSpeedMult);
    const walkSpeed = hero.walkSpeed * (1 + rapidStacks * 0.16 + lvlSpeedBoost) * frenzyMoveMult * superSpeedMult * slowMult;
    const damageReduction = Math.min(0.70, hero.damageReduction + armorStacks * 0.14);
    const healCooldown = Math.max(15, DEFAULT_HEAL_COOLDOWN * hero.healCooldownMult - healStacks * 15);
    const healRatio = Math.min(0.90, DEFAULT_HEAL_RATIO * hero.healPowerMult + healStacks * 0.20);
    const ultCooldown = Math.max(15, DEFAULT_ULT_COOLDOWN * (hero.healCooldownMult || 1) - healStacks * 8);
    const ringHealMult = 1 + healStacks * 0.35;
    const magnetRadius = (superActive ? 5.2 : 2.6) + hero.magnetBonus + luckyStacks * 2.2;
    const luckScore = hero.luckBonus + luckyStacks * 0.45;

    return {
      maxHp,
      atkDmg,
      ringDmgBonusPct,
      attackInterval,
      attackRange: hero.attackRange + powerStacks * 0.25 + (superActive ? 0.65 : 0),
      walkSpeed,
      aoeRadius: (hero.aoeRadius || 1.2) + powerStacks * 0.28 + (superActive ? 0.55 : 0),
      damageReduction,
      healCooldown,
      healRatio,
      ultCooldown,
      ringHealMult,
      magnetRadius,
      luckScore,
      fireDps: fireStacks > 0 ? Math.round(atkDmg * (0.60 + (fireStacks - 1) * 0.40)) : 0,
      lightningBounces: lightningStacks > 0 ? lightningStacks + 2 : 0,
      lightningDmgRatio: lightningStacks > 0 ? 0.65 + (lightningStacks - 1) * 0.15 : 0,
      vampHealOnKill: vampStacks * 6,
      xpRingMult: 1 + luckyStacks * 0.35,
      regenPerSec: hero.regenPerSec || 0,
    };
  }

  function createRng(seed) {
    let s = (Math.floor(seed) >>> 0) || 1337;
    return function next() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function createEnemyEntity(layout, typeId, x, z, isElite = false, rngFn = Math.random, extraOpts = null) {
    const def = ENEMY_TYPES[typeId] || ENEMY_TYPES.motobug;
    const globalZoneNum = layout.globalZoneNum || 1;
    const recLv = layout.recommendedLevel || getRecommendedLevelForZone(globalZoneNum);
    const hpScale = getLevelDmgMult(recLv);
    const dmgScale = getLevelHpMult(recLv);
    const eliteHpMult = isElite ? 2.15 : 1.0;
    const eliteDmgMult = isElite ? 1.32 : 1.0;
    const isHardMode = Boolean(def.isBoss && ((extraOpts && extraOpts.isHardMode) || (layout.chaosTier || 0) >= 1));
    const hardHpMult = isHardMode ? 1.2 : 1.0;
    const hardDmgMult = isHardMode ? 1.15 : 1.0;
    const eScale = extraOpts && extraOpts.endlessScaling ? extraOpts.endlessScaling : null;
    const endlessHpMult = eScale ? eScale.hpMult : 1.0;
    const endlessDmgMult = eScale ? eScale.dmgMult : 1.0;
    const endlessSpdMult = eScale ? eScale.speedMult : 1.0;
    const hp = Math.max(1, Math.round(def.baseHp * hpScale * eliteHpMult * hardHpMult * endlessHpMult * 0.5));
    // Normalize enemy damage relative to recLv hero HP (so ~3-5 hits at recLv, ~1-hit threat at half recLv!)
    const roleDmgFactor = def.isBoss
      ? 1.32
      : typeof def.roleDmgFactor === 'number'
      ? def.roleDmgFactor
      : def.policy === 'charger'
      ? 1.12
      : def.policy === 'turret'
      ? 1.0
      : def.policy === 'kiter'
      ? 0.92
      : 0.85;
    const baseDmgZone = Math.max(4, Math.round(9.4 * roleDmgFactor * dmgScale * eliteDmgMult * hardDmgMult * endlessDmgMult));
    const uid = layout.nextUid++;
    return {
      uid,
      typeId: def.id,
      name: isHardMode ? `Chaos ${def.name}` : isElite ? `Golden ${def.name}` : def.name,
      policy: def.policy,
      tags: [...def.tags, ...(isElite ? ['elite'] : []), ...(isHardMode ? ['hard'] : [])],
      isArmored: Boolean(def.isArmored),
      isBoss: Boolean(def.isBoss),
      isElite,
      isHardMode,
      bossOrderIndex: (extraOpts && extraOpts.bossOrderIndex) || 1,
      x,
      z,
      vx: 0,
      vz: 0,
      faceYaw: 0,
      hp,
      maxHp: hp,
      baseDmgZone,
      dmg: baseDmgZone,
      baseSpeed: def.speed * (isHardMode ? 1.12 : 1.0) * endlessSpdMult,
      speed: def.speed * (isHardMode ? 1.12 : 1.0) * endlessSpdMult,
      range: def.range,
      attackInterval: Math.max(0.75, def.attackInterval - Math.min(0.45, (globalZoneNum - 1) * 0.06)),
      atkCooldown: 0.45 + rngFn() * 0.6,
      telegraphSec: def.telegraphSec || 0,
      telegraphTimer: 0,
      telegraphKind: null,
      telegraphTargetX: 0,
      telegraphTargetZ: 0,
      chargeDirX: 0,
      chargeDirZ: 0,
      chargeActiveTimer: 0,
      slamCooldown: def.slamCooldown || 4.0,
      slamTimer: isHardMode ? 1.5 : 2.0,
      shieldTimer: 0,
      shieldCooldown: isHardMode ? 6.5 : 0,
      jumpTimer: 0,
      jumpDuration: 0.72,
      jumpStartX: x,
      jumpStartZ: z,
      jumpTargetX: x,
      jumpTargetZ: z,
      jumpY: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: 0,
      hardMechanicIndex: 0,
      movePattern: def.movePattern || (def.isBoss ? 'relentless_march' : null),
      patternTimer: def.isBoss ? 1.8 : 0,
      patternPhase: 'approach',
      radius: def.radius * (isElite ? 1.25 : 1.0),
      scale: def.scale * (isElite ? 1.32 : 1.0),
      xpValue: Math.round(def.xpValue * (1 + (globalZoneNum - 1) * 0.35) * (isElite ? 2.6 : 1)),
      ringValue: 1,
      burnTimer: 0,
      burnDps: 0,
      slowTimer: 0,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      koTimer: 0,
      bulletPhase: rngFn() * Math.PI * 2,
      alive: true,
      orbitSign: uid % 2 === 0 ? 1 : -1,
    };
  }

  function spawnChaosEmeraldsPure(layout, px = 0, pz = 0, rngFn = Math.random, excludeIds = null) {
    const emeralds = [];
    const half = (layout && layout.arenaHalfSize) || ARENA_HALF_SIZE;
    const skip = excludeIds instanceof Set ? excludeIds : new Set(Array.isArray(excludeIds) ? excludeIds : []);
    const missing = CHAOS_EMERALD_COLORS.filter((em) => !skip.has(em.id));
    if (missing.length === 0) return emeralds;
    const baseAngle = rngFn() * Math.PI * 2;
    missing.forEach((em, idx) => {
      const ang = baseAngle + (idx / missing.length) * Math.PI * 2 + (rngFn() - 0.5) * 0.45;
      const dist = 16 + rngFn() * 34;
      emeralds.push({
        uid: layout.nextUid++,
        emeraldId: em.id,
        name: em.name,
        colorHex: em.hex,
        x: wrapCoord(px + Math.cos(ang) * dist, half),
        z: wrapCoord(pz + Math.sin(ang) * dist, half),
        collected: false,
      });
    });
    return emeralds;
  }

  // Build cohesive Warcraft-3-style open survival arena (120x120m toroidal wrap)!
  function generateFloorLayoutPure(globalZoneNum, floorInZone = 1, seed = 101) {
    const { zone, chaosTier, recommendedLevel } = getZoneAndTierForStartIndex(globalZoneNum);
    const rng = createRng(seed + globalZoneNum * 997 + floorInZone * 313);

    const startWorld = { x: 0, z: 0 };
    const arenaWorld = { x: 0, z: 0 };
    const bossKillsTarget = getBossKillThresholdPure(zone, 0);

    const layout = {
      globalZoneNum,
      zone,
      chaosTier,
      recommendedLevel,
      floorInZone: 1,
      isBossFloor: true,
      isOpenArena: true,
      arenaHalfSize: ARENA_HALF_SIZE,
      startWorld,
      arenaWorld,
      portalPos: { x: 0, z: -12 },
      portalUnlocked: false,
      bossesPerZone: BOSSES_PER_ZONE,
      bossKillsTarget,
      enemies: [],
      chests: [],
      pickups: [],
      props: [],
      nextUid: 1,
    };

    // 4 welcome Gold Rings in an inviting arc ahead of spawn (each worth strictly 1!)
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (i - 1.5) * 0.42;
      layout.pickups.push({
        uid: layout.nextUid++,
        kind: 'ring',
        x: Math.cos(a) * 6.8,
        z: Math.sin(a) * 6.8,
        value: 1,
        collected: false,
      });
    }

    // 10 rare additional Gold Rings scattered across the cohesive 120x120 arena (total 14!)
    for (let i = 0; i < 10; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = 16 + rng() * (ARENA_HALF_SIZE - 22);
      layout.pickups.push({
        uid: layout.nextUid++,
        kind: 'ring',
        x: wrapCoord(Math.cos(ang) * dist, ARENA_HALF_SIZE),
        z: wrapCoord(Math.sin(ang) * dist, ARENA_HALF_SIZE),
        value: 1,
        collected: false,
      });
    }

    // No chests and no statues — upgrades come EXCLUSIVELY from defeating Zone Bosses!
    // Initial themed wave enemies spawned in a comfortable perimeter ring (15m-24m away so player has time to react)
    // Zones 5-8 automatically reuse Zones 1-4's themed enemies via layout.zone.waveEnemyIds while keeping advanced stats/movesets.
    const poolByZone =
      Array.isArray(zone.waveEnemyIds) && zone.waveEnemyIds.length >= 4
        ? zone.waveEnemyIds
        : ['motobug', 'buzzbomber', 'crabmeat', 'eggpawn'];
    const initCount = 8 + Math.min(6, globalZoneNum * 2);
    for (let i = 0; i < initCount; i++) {
      const ang = (i / initCount) * Math.PI * 2 + rng() * 0.25;
      const dist = 15 + rng() * 9;
      const typeId = poolByZone[i % poolByZone.length];
      layout.enemies.push(
        createEnemyEntity(layout, typeId, wrapCoord(Math.cos(ang) * dist), wrapCoord(Math.sin(ang) * dist), false, rng)
      );
    }

    return layout;
  }

  function isWalkablePointPure(layout, x, z, radius = 0.45) {
    const limit = ((layout && layout.arenaHalfSize) || ARENA_HALF_SIZE) - radius;
    return Math.abs(x) <= limit && Math.abs(z) <= limit;
  }

  function clampToWalkablePure(layout, _oldX, _oldZ, newX, newZ, _radius = 0.45) {
    const half = (layout && layout.arenaHalfSize) || ARENA_HALF_SIZE;
    if (layout && layout.isOpenArena) {
      return {
        x: wrapCoord(newX, half),
        z: wrapCoord(newZ, half),
      };
    }
    const limit = half - 1.5;
    return {
      x: Math.max(-limit, Math.min(limit, newX)),
      z: Math.max(-limit, Math.min(limit, newZ)),
    };
  }

  function rollUpgradeChoicesPure(state, count = 3, rngFn = Math.random) {
    const heroStats = getHeroEffectiveStatsPure(state.heroId, state.heroLevel, state);
    const luck = heroStats.luckScore;
    const available = state.isEndless
      ? [...UPGRADES]
      : UPGRADES.filter((u) => (state.upgrades[u.id] || 0) < u.maxStacks);
    const pool = available.length > 0 ? [...available] : [...UPGRADES];

    // Weighted shuffle without replacement
    const picked = [];
    for (let i = 0; i < Math.min(count, pool.length); i++) {
      let totalW = 0;
      for (const item of pool) totalW += item.rarityBias;
      let r = rngFn() * totalW;
      let chosenIdx = 0;
      for (let j = 0; j < pool.length; j++) {
        r -= pool[j].rarityBias;
        if (r <= 0) {
          chosenIdx = j;
          break;
        }
      }
      const u = pool.splice(chosenIdx, 1)[0];
      // Roll rarity weighted by Hero Luck + Lucky Clover
      const epicW = RARITIES[2].weight * (1 + luck * 1.45);
      const rareW = RARITIES[1].weight * (1 + luck * 0.85);
      const commonW = Math.max(20, RARITIES[0].weight - luck * 18);
      const rollR = rngFn() * (epicW + rareW + commonW);
      let rarity = RARITIES[0];
      if (rollR < epicW) rarity = RARITIES[2];
      else if (rollR < epicW + rareW) rarity = RARITIES[1];

      picked.push({
        upgradeId: u.id,
        name: u.name,
        desc: u.desc,
        icon: u.icon,
        color: u.color,
        rarity: rarity.id,
        rarityLabel: rarity.label,
        rarityColor: rarity.color,
        rarityMult: rarity.mult,
        currentStacks: state.upgrades[u.id] || 0,
      });
    }
    return picked;
  }

  function syncCompanionsPure(state) {
    if (!state) return;
    if (!Array.isArray(state.companions)) state.companions = [];
    const chaoCount = Math.min(6, state.upgrades.follower_chao || 0);
    const bigCount = Math.min(6, state.upgrades.follower_big || 0);
    const curChao = state.companions.filter((c) => c.kind === 'chao' && !c.isTikalGuardian);
    const curBig = state.companions.filter((c) => c.kind === 'big');
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;

    while (curChao.length < chaoCount) {
      const ang = curChao.length * 2.1;
      const c = {
        uid: state.layout.nextUid++,
        kind: 'chao',
        rank: chaoCount,
        x: wrapCoord(state.player.x + Math.cos(ang) * 2.4, half),
        z: wrapCoord(state.player.z + Math.sin(ang) * 2.4, half),
        orbitOffset: ang,
        faceYaw: 0,
        atkCooldown: 0.4,
        attackAnimTimer: 0,
      };
      state.companions.push(c);
      curChao.push(c);
    }
    while (curBig.length < bigCount) {
      const ang = curBig.length * 2.1 + 1.1;
      const b = {
        uid: state.layout.nextUid++,
        kind: 'big',
        rank: bigCount,
        x: wrapCoord(state.player.x + Math.cos(ang) * 3.0, half),
        z: wrapCoord(state.player.z + Math.sin(ang) * 3.0, half),
        orbitOffset: ang,
        faceYaw: 0,
        atkCooldown: 0.6,
        attackAnimTimer: 0,
      };
      state.companions.push(b);
      curBig.push(b);
    }
  }

  function applyUpgradeChoicePure(state, choice) {
    if (!state || !choice) return state;
    const id = choice.upgradeId;
    state.upgrades[id] = (state.upgrades[id] || 0) + 1;
    state.upgradeRarityPower = (state.upgradeRarityPower || 0) + ((choice.rarityMult || 1) - 1);
    const stats = getHeroEffectiveStatsPure(state.heroId, state.heroLevel, state);
    state.player.maxHp = stats.maxHp;
    if (id === 'armor_shell') {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 28);
    } else {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 10);
    }
    if (id === 'follower_chao' || id === 'follower_big') {
      syncCompanionsPure(state);
    }
    state.pendingUpgradeChoices = null;
    if (state.status === 'upgrade') {
      state.status = 'playing';
    }
    state.events.push({ type: 'upgradeApplied', upgradeId: id, name: choice.name });
    return state;
  }

  function createRunStatePure(meta, heroId, startZoneNum = 1, seed = Date.now()) {
    const cleanMeta = normalizeMetaSave(meta);
    const isEndless = startZoneNum === ENDLESS_ZONE_NUM || startZoneNum === 'endless';
    const maxAllowedZone = getMaxUnlockedStartZonePure(cleanMeta);
    const chosenZone = isEndless
      ? ENDLESS_ZONE_NUM
      : Math.max(1, Math.min(maxAllowedZone, Math.floor(startZoneNum || 1)));
    const chosenHero = HEROES.some((h) => h.id === heroId) ? heroId : cleanMeta.selectedHeroId;
    cleanMeta.selectedHeroId = chosenHero;

    const heroMeta = cleanMeta.heroes[chosenHero] || { level: 1, xp: 0 };
    const effectiveLevel = isEndless ? 1 : heroMeta.level;
    const effectiveXp = isEndless ? 0 : heroMeta.xp;
    const layout = generateFloorLayoutPure(isEndless ? 1 : chosenZone, 1, seed);
    if (isEndless) {
      layout.globalZoneNum = 1;
      layout.recommendedLevel = 1;
      layout.isEndless = true;
      layout.chaosTier = 0;
      layout.bossesPerZone = 999999;
      layout.bossKillsTarget = KILLS_BETWEEN_BOSSES;
    }
    const rng = createRng(seed + 41);
    const chaosEmeraldPickups =
      chosenHero === 'sonic' ? spawnChaosEmeraldsPure(layout, 0, 0, rng) : [];
    const stats = getHeroEffectiveStatsPure(chosenHero, effectiveLevel, null);

    return {
      status: 'playing', // 'playing' | 'upgrade' | 'paused' | 'gameover' | 'victory'
      heroId: chosenHero,
      heroLevel: effectiveLevel,
      heroXp: effectiveXp,
      heroXpToNext: xpRequiredForLevel(effectiveLevel),
      isEndless,
      endlessThemeIndex: 0,
      endlessNextBossKills: KILLS_BETWEEN_BOSSES,
      endlessScaling: getEndlessWaveScaling(0),
      startZoneNum: chosenZone,
      globalZoneNum: isEndless ? 1 : chosenZone,
      floorInZone: 1,
      floorTotal: 1,
      seed,
      layout,
      player: {
        x: layout.startWorld.x,
        z: layout.startWorld.z,
        vx: 0,
        vz: 0,
        faceYaw: Math.PI,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        atkCooldown: 0,
        attackAnimTimer: 0,
        attackHitCount: 0,
        contactDamageCooldown: 0,
        hitFlashTimer: 0,
        slowTimer: 0,
        walkDistance: 0,
        isMoving: false,
        radius: 0.55,
      },
      healCooldownRemaining: 0,
      healCooldownTotal: stats.healCooldown,
      ultCooldownRemaining: 0,
      ultCooldownTotal: stats.ultCooldown,
      ultimate: null,
      portalSpawnTimer: 0,
      frenzyTimer: 0,
      powerPotionTimer: 0,
      ringsHeld: 0,
      ringScatterTimer: 0,
      scatteredRings: [],
      chaosEmeraldsCollected: 0,
      collectedEmeraldIds: [],
      superSonicTimer: 0,
      chaosEmeraldPickups,
      emeraldRadarActive: false,
      emeraldRadarModalTimer: 0,
      companions: [],
      waveSpawnTimer: 1.8,
      emptyScreenTimer: 0,
      lastMoveDirX: 0,
      lastMoveDirZ: -1,
      ringReplenishTimer: 9.0,
      bossUpgradePendingTimer: 0,
      zoneBossesDefeated: 0,
      bossesPerZone: isEndless ? 999999 : BOSSES_PER_ZONE,
      nextBossKillThreshold: isEndless
        ? KILLS_BETWEEN_BOSSES
        : getBossKillThresholdPure(layout.zone, 0),
      zoneKills: 0,
      zoneElapsedSec: 0,
      enrageStacks: 0,
      enrageMult: 1.0,
      bossSpawned: false,
      upgrades: {},
      upgradeRarityPower: 0,
      pendingUpgradeChoices: null,
      projectiles: [],
      enemyProjectiles: [],
      lightningArcs: [],
      aoeEffects: [],
      ringsCollected: 0,
      killsCount: 0,
      bossesDefeatedRun: 0,
      totalDamageDealt: 0,
      runXpEarned: 0,
      elapsedSec: 0,
      hitstopTimer: 0,
      cameraTrauma: 0,
      meta: cleanMeta,
      events: [],
    };
  }

  function getHeroUltimateDef(heroId) {
    return HERO_ULTIMATES[heroId] || HERO_ULTIMATES.sonic;
  }

  function findNearestLivingEnemy(state, x, z, maxRange = Infinity, onlyBounds = null) {
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    let best = null;
    let bestD = Infinity;
    for (const e of state.layout.enemies) {
      if (!e.alive) continue;
      if (onlyBounds && isOutsideProjBounds(e.x, e.z, state.player.x, state.player.z, half, onlyBounds)) continue;
      const d = wrapDistance(x, z, e.x, e.z, half);
      if (d <= maxRange && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  function getOnScreenLivingEnemies(state, projBounds) {
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    const list = [];
    for (const e of state.layout.enemies) {
      if (!e.alive) continue;
      if (projBounds && isOutsideProjBounds(e.x, e.z, state.player.x, state.player.z, half, projBounds)) continue;
      list.push(e);
    }
    return list;
  }

  function triggerUltimatePure(state, rngFn = Math.random) {
    if (!state || state.status !== 'playing') return { ok: false, reason: 'not-playing' };
    if (state.ultimate && state.ultimate.timer > 0) {
      return { ok: false, reason: 'active' };
    }
    if ((state.ultCooldownRemaining || 0) > 0.01) {
      return { ok: false, reason: 'cooldown', remaining: state.ultCooldownRemaining };
    }
    const stats = getHeroEffectiveStatsPure(state.heroId, state.heroLevel, state);
    const def = getHeroUltimateDef(state.heroId);
    const nearest = findNearestLivingEnemy(state, state.player.x, state.player.z);
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    const baseYaw = nearest
      ? Math.atan2(wrapDelta(nearest.x, state.player.x, half), wrapDelta(nearest.z, state.player.z, half))
      : state.player.faceYaw;

    const fissureDirX = Math.sin(baseYaw);
    const fissureDirZ = Math.cos(baseYaw);

    state.ultimate = {
      id: def.id,
      heroId: state.heroId,
      name: def.name,
      color: def.color,
      duration: ULTIMATE_DURATION,
      timer: ULTIMATE_DURATION,
      elapsed: 0,
      originX: state.player.x,
      originZ: state.player.z,
      originYaw: baseYaw,
      targetUid: nearest ? nearest.uid : null,
      targetX: nearest ? nearest.x : wrapCoord(state.player.x + Math.sin(baseYaw) * 4.5, half),
      targetZ: nearest ? nearest.z : wrapCoord(state.player.z + Math.cos(baseYaw) * 4.5, half),
      fissureDirX,
      fissureDirZ,
      fissureLength: 46.0,
      fissureWidth: 3.4,
      fissureErupted: false,
      hitsDone: 0,
      wavesDone: 0,
      totalHits:
        state.heroId === 'sonic' || state.heroId === 'shadow'
          ? 20
          : state.heroId === 'tails'
          ? 30
          : state.heroId === 'amy'
          ? 15
          : state.heroId === 'silver'
          ? 12
          : state.heroId === 'tikal'
          ? 1
          : state.heroId === 'mighty'
          ? 1
          : 1,
      nextActionAt:
        state.heroId === 'knuckles'
          ? 1.55
          : state.heroId === 'tails'
          ? 0.48
          : state.heroId === 'mighty'
          ? 0.42
          : 0.14,
      punchFired: false,
      bounceIdx: 0,
      planeProgress: 0,
      lastX: state.player.x,
      lastZ: state.player.z,
    };

    state.player.faceYaw = baseYaw;
    state.player.vx = 0;
    state.player.vz = 0;
    state.player.isMoving = false;
    state.ultCooldownRemaining = stats.ultCooldown;
    state.ultCooldownTotal = stats.ultCooldown;
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.35);

    if (state.heroId === 'tikal') {
      if (!Array.isArray(state.companions)) state.companions = [];
      const existingGuardian = state.companions.find((c) => c.isTikalGuardian);
      if (!existingGuardian) {
        const gComp = {
          uid: state.layout.nextUid++,
          kind: 'chao',
          isTikalGuardian: true,
          rank: 1,
          x: wrapCoord(state.player.x + 2.0, half),
          z: wrapCoord(state.player.z + 1.2, half),
          orbitOffset: 0.85,
          faceYaw: baseYaw,
          atkCooldown: 99,
          attackAnimTimer: 0,
        };
        state.companions.push(gComp);
      }
      if (!state.tikalChaoGuardian) {
        state.tikalChaoGuardian = {
          active: true,
          helpTimer: CHAO_GUARDIAN_INTERVAL,
          popupTimer: 0,
        };
      }
    }

    if (state.heroId === 'mighty') {
      state.aoeEffects.push({
        kind: 'ult_fissure_telegraph',
        x: state.player.x,
        z: state.player.z,
        dirX: fissureDirX,
        dirZ: fissureDirZ,
        length: 46.0,
        width: 3.4,
        color: '#f59e0b',
        timer: 0.48,
        maxTimer: 0.48,
      });
    }

    state.events.push({
      type: 'ultimateStart',
      heroId: state.heroId,
      ultId: def.id,
      name: def.name,
      color: def.color,
      duration: ULTIMATE_DURATION,
      x: state.player.x,
      z: state.player.z,
      targetX: state.ultimate.targetX,
      targetZ: state.ultimate.targetZ,
    });
    void rngFn;
    return { ok: true, ultId: def.id, name: def.name, duration: ULTIMATE_DURATION, cooldown: stats.ultCooldown };
  }

  function triggerHealSkillPure(state) {
    return triggerUltimatePure(state);
  }

  function computeDamageVsEnemy(baseDmg, hero, enemy) {
    let mult = 1.0;
    if (hero.bonusTag === 'all') {
      mult *= hero.bonusMult || 1.18;
    } else if (enemy.tags && enemy.tags.includes(hero.bonusTag)) {
      mult *= hero.bonusMult || 1.25;
    }
    return Math.max(1, Math.round(baseDmg * mult));
  }

  function finalizeEnemyKo(state, enemy, stats, rngFn = Math.random) {
    if (!enemy || !enemy.alive) return;
    enemy.hp = 0;
    enemy.alive = false;
    enemy.koTimer = 0.35;
    state.killsCount += 1;
    if (!enemy.isBoss) {
      state.zoneKills = (state.zoneKills || 0) + 1;
    }
    const metaEntry = state.meta.heroes[state.heroId];
    if (metaEntry) metaEntry.totalKills += 1;

    if (stats.vampHealOnKill > 0) {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + stats.vampHealOnKill);
    }

    const xpGain = Math.round(enemy.xpValue * stats.xpRingMult);
    state.runXpEarned += xpGain;
    if (!state.isEndless) {
      const lvlRes = awardHeroXpPure(state.meta, state.heroId, xpGain);
      state.heroLevel = lvlRes.level;
      state.heroXp = lvlRes.xp;
      state.heroXpToNext = lvlRes.xpToNext;
      if (lvlRes.leveledUp > 0) {
        const updatedStats = getHeroEffectiveStatsPure(state.heroId, state.heroLevel, state);
        state.player.maxHp = updatedStats.maxHp;
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + 25);
        state.events.push({ type: 'levelUp', level: state.heroLevel, x: state.player.x, z: state.player.z });
      }
    }

    // Rare Gold Ring drops — strictly value: 1 per ring!
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    if (enemy.isBoss) {
      for (let r = 0; r < 3; r++) {
        const ang = (r / 3) * Math.PI * 2 + rngFn() * 0.4;
        state.layout.pickups.push({
          uid: state.layout.nextUid++,
          kind: 'ring',
          x: wrapCoord(enemy.x + Math.cos(ang) * 1.4, half),
          z: wrapCoord(enemy.z + Math.sin(ang) * 1.4, half),
          value: 1,
          collected: false,
        });
      }
    } else if (rngFn() < (enemy.isElite ? 0.65 : 0.22)) {
      state.layout.pickups.push({
        uid: state.layout.nextUid++,
        kind: 'ring',
        x: wrapCoord(enemy.x + (rngFn() - 0.5) * 0.8, half),
        z: wrapCoord(enemy.z + (rngFn() - 0.5) * 0.8, half),
        value: 1,
        collected: false,
      });
    }

    // Heart drops removed: only gold rings/coins heal HP!
    if (!enemy.isBoss && rngFn() < 0.14 + stats.luckScore * 0.06) {
      state.layout.pickups.push({
        uid: state.layout.nextUid++,
        kind: rngFn() < 0.5 ? 'potion_frenzy' : 'potion_power',
        x: wrapCoord(enemy.x - 0.65, half),
        z: wrapCoord(enemy.z + 0.45, half),
        value: 1,
        collected: false,
      });
    }

    // Guaranteed Upgrade after EVERY Boss; Exit Goal Ring waits 5s after Boss 5 in normal mode (no exit in Endless!)
    if (enemy.isBoss) {
      state.bossesDefeatedRun += 1;
      state.meta.bossesDefeated = (state.meta.bossesDefeated || 0) + 1;
      state.zoneBossesDefeated = (state.zoneBossesDefeated || 0) + 1;
      state.bossUpgradePendingTimer = BOSS_UPGRADE_DELAY_SEC;

      const stillBossAlive = state.layout.enemies.some((e) => e.alive && e.isBoss && e.uid !== enemy.uid);
      if (state.isEndless) {
        if (!stillBossAlive && state.heroId === 'sonic' && state.superSonicTimer <= 0 && (!state.chaosEmeraldPickups || state.chaosEmeraldPickups.length === 0)) {
          state.chaosEmeraldPickups = spawnChaosEmeraldsPure(state.layout, state.player.x, state.player.z, rngFn, state.collectedEmeraldIds);
        }
      } else {
        const bossesNeeded = state.bossesPerZone || BOSSES_PER_ZONE;
        if (state.zoneBossesDefeated >= bossesNeeded) {
          if (state.globalZoneNum > (state.meta.highestZoneCleared || 0)) {
            state.meta.highestZoneCleared = state.globalZoneNum;
          }
          state.portalSpawnTimer = PORTAL_SPAWN_DELAY_SEC;
          state.layout.portalUnlocked = false;
          state.events.push({ type: 'portalCountdown', seconds: PORTAL_SPAWN_DELAY_SEC });
        } else {
          // Prepare next Boss in the 5-boss ladder!
          state.bossSpawned = false;
          const nextThreshold = getBossKillThresholdPure(state.layout.zone, state.zoneBossesDefeated);
          state.nextBossKillThreshold = nextThreshold;
          state.layout.bossKillsTarget = nextThreshold;
          if (state.heroId === 'sonic' && state.superSonicTimer <= 0 && (!state.chaosEmeraldPickups || state.chaosEmeraldPickups.length === 0)) {
            state.chaosEmeraldPickups = spawnChaosEmeraldsPure(state.layout, state.player.x, state.player.z, rngFn, state.collectedEmeraldIds);
          }
          state.events.push({
            type: 'nextBossQueued',
            defeated: state.zoneBossesDefeated,
            total: bossesNeeded,
            nextKills: nextThreshold,
          });
        }
      }
    }

    state.hitstopTimer = Math.max(state.hitstopTimer, enemy.isBoss ? 0.08 : 0.032);
    state.cameraTrauma = Math.min(1, state.cameraTrauma + (enemy.isBoss ? 0.72 : 0.22));
    state.events.push({
      type: 'enemyKo',
      enemyUid: enemy.uid,
      typeId: enemy.typeId,
      isBoss: Boolean(enemy.isBoss),
      isElite: Boolean(enemy.isElite),
      name: enemy.name,
      x: enemy.x,
      z: enemy.z,
    });
  }

  function damageEnemy(state, enemy, rawDmg, hero, stats, isChain = false, rngFn = Math.random, opts = null) {
    if (!enemy || !enemy.alive) return 0;
    const isUltimateHit = Boolean(opts && opts.isUltimate);
    const isSuperKo = Boolean(state.superSonicTimer > 0 && state.heroId === 'sonic');
    let effectiveRaw = rawDmg;
    // Hard Mode reflective shield reduces melee/direct damage & emits counter-spark (bypassed by Super Sonic & Ultimates!)
    if (enemy.shieldTimer > 0 && !isSuperKo && !isChain && !isUltimateHit) {
      effectiveRaw = Math.max(1, Math.round(rawDmg * 0.45));
      state.events.push({ type: 'bossShieldBlock', enemyUid: enemy.uid, x: enemy.x, z: enemy.z });
      const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
      const dx = wrapDelta(state.player.x, enemy.x, half);
      const dz = wrapDelta(state.player.z, enemy.z, half);
      const d = Math.hypot(dx, dz) || 1;
      spawnEnemyProjectile(
        state,
        enemy.x + (dx / d) * (enemy.radius + 0.4),
        enemy.z + (dz / d) * (enemy.radius + 0.4),
        (dx / d) * 9.8,
        (dz / d) * 9.8,
        Math.max(4, Math.round(enemy.dmg * 0.65)),
        2.6,
        '#e879f9',
        'laser',
        0.38,
        { hasTrail: true }
      );
    }
    // Silver's indefinite weakness debuff: +20% damage on bosses, instant 1-shot on non-bosses!
    const weaknessTriggered = Boolean(!isUltimateHit && enemy.weaknessDebuff);
    if (weaknessTriggered && enemy.isBoss) {
      effectiveRaw *= 1.20;
    }
    const isOneShot = (isSuperKo && !isUltimateHit) || (weaknessTriggered && !enemy.isBoss);
    const dmg = isOneShot ? Math.max(enemy.hp, enemy.maxHp) : Math.max(1, Math.round(effectiveRaw));
    enemy.hp -= dmg;
    state.totalDamageDealt = (state.totalDamageDealt || 0) + dmg;
    enemy.hitFlashTimer = 0.09;

    // Fire DoT application on primary hits
    if (!isChain && !isUltimateHit && stats.fireDps > 0) {
      enemy.burnTimer = 3.0;
      enemy.burnDps = Math.max(enemy.burnDps || 0, stats.fireDps);
    }
    // Silver slow
    if ((!isChain && hero.slowSec > 0) || (opts && opts.slowSec > 0)) {
      const sSec = Math.max(hero.slowSec || 0, (opts && opts.slowSec) || 0);
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, sSec);
    }

    state.events.push({
      type: 'damageEnemy',
      enemyUid: enemy.uid,
      x: enemy.x,
      z: enemy.z,
      dmg,
      isChain,
      isBoss: Boolean(enemy.isBoss),
      isSuperKo,
      isWeaknessKo: weaknessTriggered && !enemy.isBoss,
      isWeaknessAmp: weaknessTriggered && Boolean(enemy.isBoss),
      isUltimate: isUltimateHit,
    });

    if (enemy.hp <= 0) {
      // During a time-stop Ultimate Attack, enemies freeze in place and die ONLY once unfrozen!
      if (state.ultimate && state.ultimate.timer > 0) {
        enemy.hp = Math.min(0, enemy.hp);
      } else {
        finalizeEnemyKo(state, enemy, stats, rngFn);
      }
    }
    return dmg;
  }

  function triggerLightningChain(state, sourceEnemy, baseHitDmg, hero, stats, rngFn) {
    if (!stats.lightningBounces || stats.lightningBounces <= 0) return;
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    const hitIds = new Set([sourceEnemy.uid]);
    let prevX = sourceEnemy.x;
    let prevZ = sourceEnemy.z;
    const chainDmg = Math.max(1, Math.round(baseHitDmg * stats.lightningDmgRatio));

    for (let b = 0; b < stats.lightningBounces; b++) {
      let best = null;
      let bestDistSq = 7.5 * 7.5;
      for (const cand of state.layout.enemies) {
        if (!cand.alive || hitIds.has(cand.uid)) continue;
        const dx = wrapDelta(cand.x, prevX, half);
        const dz = wrapDelta(cand.z, prevZ, half);
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = cand;
        }
      }
      if (!best) break;
      hitIds.add(best.uid);
      state.lightningArcs.push({
        x1: prevX,
        z1: prevZ,
        x2: prevX + wrapDelta(best.x, prevX, half),
        z2: prevZ + wrapDelta(best.z, prevZ, half),
        timer: 0.22,
      });
      damageEnemy(state, best, chainDmg, hero, stats, true, rngFn);
      prevX = best.x;
      prevZ = best.z;
    }
  }

  function applyPlayerDamage(state, rawDmg, stats, rngFn = Math.random) {
    if (state.status !== 'playing') return 0;
    // Invincible during Ultimate Attack, Super Sonic, OR during the funny 1-second ring-scatter animation!
    if ((state.ultimate && state.ultimate.timer > 0) || state.superSonicTimer > 0 || state.ringScatterTimer > 0) return 0;

    // Tikal loses her Chao Guardian on ANY connecting hit (ring-absorbed or HP hit!)
    const dismissTikalGuardian = () => {
      if (state.tikalChaoGuardian) {
        state.tikalChaoGuardian = null;
        if (Array.isArray(state.companions)) {
          state.companions = state.companions.filter((c) => !c.isTikalGuardian);
        }
        state.events.push({ type: 'chaoGuardianLost', x: state.player.x, z: state.player.z });
      }
    };

    // Gold Rings shield absorbs a single attack and scatters ALL held rings in a funny 1s animation!
    if ((state.ringsHeld || 0) > 0) {
      dismissTikalGuardian();
      const lostCount = state.ringsHeld;
      state.ringsHeld = 0;
      state.ringScatterTimer = RING_SCATTER_INVULN_SEC;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.35);
      const visualCount = Math.min(24, Math.max(8, lostCount));
      state.scatteredRings = [];
      for (let i = 0; i < visualCount; i++) {
        const ang = (i / visualCount) * Math.PI * 2 + (rngFn() - 0.5) * 0.3;
        const spd = 4.6 + rngFn() * 4.4;
        state.scatteredRings.push({
          x: state.player.x,
          y: 0.85,
          z: state.player.z,
          vx: Math.cos(ang) * spd,
          vy: 4.5 + rngFn() * 3.8,
          vz: Math.sin(ang) * spd,
          life: RING_SCATTER_INVULN_SEC,
        });
      }
      state.events.push({
        type: 'ringScatter',
        lostCount,
        x: state.player.x,
        z: state.player.z,
      });
      return 0;
    }

    dismissTikalGuardian();
    const dmg = Math.max(1, Math.round(rawDmg * (1 - stats.damageReduction)));
    state.player.hp = Math.max(0, state.player.hp - dmg);
    state.player.hitFlashTimer = 0.14;
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.28);
    state.events.push({
      type: 'playerHurt',
      dmg,
      x: state.player.x,
      z: state.player.z,
    });
    if (state.player.hp <= 0) {
      state.status = 'dying';
      state.deathTimer = DEATH_ANIM_DURATION;
      state.deathDuration = DEATH_ANIM_DURATION;
      state.ultimate = null;
      state.player.vx = 0;
      state.player.vz = 0;
      state.player.isMoving = false;
      state.events.push({ type: 'playerDying', duration: DEATH_ANIM_DURATION, x: state.player.x, z: state.player.z });
    }
    return dmg;
  }

  function advanceToNextFloorPure(state) {
    const nextZone = state.globalZoneNum + 1;
    state.globalZoneNum = nextZone;
    state.floorInZone = 1;
    state.floorTotal += 1;
    state.zoneKills = 0;
    state.zoneBossesDefeated = 0;
    state.bossesPerZone = BOSSES_PER_ZONE;
    state.zoneElapsedSec = 0;
    state.enrageStacks = 0;
    state.enrageMult = 1.0;
    state.bossSpawned = false;
    state.bossUpgradePendingTimer = 0;
    state.portalSpawnTimer = 0;
    state.ultimate = null;
    state.ultCooldownRemaining = 0;
    state.waveSpawnTimer = 1.6;
    state.ringReplenishTimer = 9.0;

    // Reset all run upgrades & followers when advancing to the next level!
    state.upgrades = {};
    state.upgradeRarityPower = 0;
    state.pendingUpgradeChoices = null;
    state.companions = [];
    state.tikalChaoGuardian = null;
    state.frenzyTimer = 0;
    state.powerPotionTimer = 0;

    const metaEntry = state.meta.heroes[state.heroId];
    if (metaEntry && state.floorTotal > metaEntry.bestFloor) {
      metaEntry.bestFloor = state.floorTotal;
    }

    const layout = generateFloorLayoutPure(nextZone, 1, state.seed + state.floorTotal * 77);
    state.layout = layout;
    state.nextBossKillThreshold = getBossKillThresholdPure(layout.zone, 0);
    state.layout.bossKillsTarget = state.nextBossKillThreshold;

    const freshStats = getHeroEffectiveStatsPure(state.heroId, state.heroLevel, state);
    state.player.maxHp = freshStats.maxHp;
    state.player.hp = Math.min(state.player.maxHp, Math.max(Math.round(state.player.maxHp * 0.55), state.player.hp + Math.round(state.player.maxHp * 0.25)));
    state.player.x = layout.startWorld.x;
    state.player.z = layout.startWorld.z;
    state.player.faceYaw = Math.PI;
    state.player.contactDamageCooldown = 0;
    state.player.slowTimer = 0;
    state.projectiles = [];
    state.enemyProjectiles = [];
    state.lightningArcs = [];
    state.aoeEffects = [];
    state.scatteredRings = [];
    state.emeraldRadarActive = false;
    state.emeraldRadarModalTimer = 0;
    state.collectedEmeraldIds = [];
    state.chaosEmeraldsCollected = 0;
    if (state.heroId === 'sonic' && state.superSonicTimer <= 0) {
      const rng = createRng(state.seed + state.floorTotal * 131);
      state.chaosEmeraldPickups = spawnChaosEmeraldsPure(layout, 0, 0, rng);
    }
    state.events.push({ type: 'upgradesReset' });
    state.events.push({
      type: 'floorAdvance',
      globalZoneNum: nextZone,
      zoneName: layout.zone.name,
      floorInZone: 1,
      floorTotal: state.floorTotal,
    });
    return state;
  }

  function spawnEnemyProjectile(state, x, z, vx, vz, dmg, life, color = '#f43f5e', style = 'orb', radius = 0.36, opts = {}) {
    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    const spdMult = getProjectileSpeedMultForZone(state.isEndless ? 1 : (state.globalZoneNum || 1));
    const scaledLife = Math.min(9.0, Math.max(0.5, life / spdMult));
    state.enemyProjectiles.push({
      uid: state.layout.nextUid++,
      x: wrapCoord(x, half),
      z: wrapCoord(z, half),
      vx: vx * spdMult,
      vz: vz * spdMult,
      dmg,
      life: scaledLife,
      maxLife: scaledLife,
      color,
      style, // 'orb' | 'missile' | 'rocket' | 'laser' | 'frost' | 'heart_blade'
      radius,
      slowSec: opts.slowSec || 0,
      hasTrail: opts.hasTrail !== undefined ? opts.hasTrail : style !== 'orb',
      trail: [],
      exitedScreen: false,
    });
  }

  function isOutsideProjBounds(x, z, px, pz, half, bounds) {
    if (!bounds) return false;
    const dx = wrapDelta(x, px, half);
    const dz = wrapDelta(z, pz, half);
    return dx < bounds.minDx || dx > bounds.maxDx || dz < bounds.minDz || dz > bounds.maxDz;
  }

  function stepGauntletPure(state, rawDt, input = {}, rngFn = Math.random) {
    if (!state) return state;
    state.events = [];
    if (state.status === 'dying') {
      const dtDie = Math.min(MAX_SIM_DT, Math.max(0.001, rawDt || 0.016));
      state.deathTimer = Math.max(0, (state.deathTimer || 0) - dtDie);
      state.elapsedSec += dtDie;
      state.cameraTrauma = Math.max(0, state.cameraTrauma - dtDie * 1.1);
      for (let i = state.lightningArcs.length - 1; i >= 0; i--) {
        state.lightningArcs[i].timer -= dtDie;
        if (state.lightningArcs[i].timer <= 0) state.lightningArcs.splice(i, 1);
      }
      for (let i = state.aoeEffects.length - 1; i >= 0; i--) {
        state.aoeEffects[i].timer -= dtDie;
        if (state.aoeEffects[i].timer <= 0) state.aoeEffects.splice(i, 1);
      }
      if (state.deathTimer <= 0) {
        state.status = 'gameover';
        state.events.push({
          type: 'gameover',
          floorTotal: state.floorTotal,
          isEndless: Boolean(state.isEndless),
          killsCount: state.killsCount || 0,
          bossesDefeatedRun: state.bossesDefeatedRun || 0,
          totalDamageDealt: Math.round(state.totalDamageDealt || 0),
        });
      }
      return state;
    }
    if (state.status !== 'playing') return state;

    const dt = Math.min(MAX_SIM_DT, Math.max(0.001, rawDt || 0.016));
    state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.4);

    // Decay visual timers even during hitstop
    state.player.hitFlashTimer = Math.max(0, state.player.hitFlashTimer - dt);
    state.player.attackAnimTimer = Math.max(0, state.player.attackAnimTimer - dt);
    state.player.contactDamageCooldown = Math.max(0, (state.player.contactDamageCooldown || 0) - dt);
    state.player.slowTimer = Math.max(0, (state.player.slowTimer || 0) - dt);
    for (let i = state.lightningArcs.length - 1; i >= 0; i--) {
      state.lightningArcs[i].timer -= dt;
      if (state.lightningArcs[i].timer <= 0) state.lightningArcs.splice(i, 1);
    }
    for (let i = state.aoeEffects.length - 1; i >= 0; i--) {
      state.aoeEffects[i].timer -= dt;
      if (state.aoeEffects[i].timer <= 0) state.aoeEffects.splice(i, 1);
    }

    if (state.hitstopTimer > 0) {
      state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
      return state;
    }

    const half = (state.layout && state.layout.arenaHalfSize) || ARENA_HALF_SIZE;
    state.elapsedSec += dt;
    state.zoneElapsedSec = (state.zoneElapsedSec || 0) + dt;
    const hero = getHeroById(state.heroId);

    // Enrage mechanic (> 5 min / 300s): every 20s all enemies get 10% stronger exponentially! (Normal mode only; Endless uses 25-kill scaling)
    if (!state.isEndless) {
      const nextEnrageStacks =
        state.zoneElapsedSec > ENRAGE_START_SEC
          ? Math.floor((state.zoneElapsedSec - ENRAGE_START_SEC) / ENRAGE_INTERVAL_SEC) + 1
          : 0;
      if (nextEnrageStacks !== (state.enrageStacks || 0)) {
        const increased = nextEnrageStacks > (state.enrageStacks || 0);
        state.enrageStacks = nextEnrageStacks;
        state.enrageMult = Math.pow(1.10, nextEnrageStacks);
        if (increased && nextEnrageStacks > 0) {
          state.events.push({
            type: 'enrageTick',
            stacks: nextEnrageStacks,
            multPct: Math.round((state.enrageMult - 1) * 100),
          });
        }
      }
    } else {
      const endlessZone = getEndlessEnemyZone(state.elapsedSec);
      const nextIdx = Math.floor(Math.max(0, state.elapsedSec) / ENDLESS_THEME_ROTATE_SEC) % ZONES.length;
      if (nextIdx !== (state.endlessThemeIndex || 0)) {
        state.endlessThemeIndex = nextIdx;
        state.events.push({ type: 'endlessThemeShift', themeName: endlessZone.name, themeIndex: nextIdx });
      }
      state.endlessScaling = getEndlessWaveScaling(state.killsCount || 0);
    }

    // Delayed Boss-Exclusive Upgrade Modal (after players enjoy the boss fireworks!)
    if (state.bossUpgradePendingTimer > 0) {
      state.bossUpgradePendingTimer = Math.max(0, state.bossUpgradePendingTimer - dt);
      if (state.bossUpgradePendingTimer <= 0) {
        const choices = rollUpgradeChoicesPure(state, 3, rngFn);
        state.pendingUpgradeChoices = choices;
        state.status = 'upgrade';
        state.events.push({ type: 'bossUpgradeReady' });
        return state;
      }
    }

    // Tick Ring-Scatter funny 1s invulnerability + bouncing ring physics
    if (state.ringScatterTimer > 0) {
      state.ringScatterTimer = Math.max(0, state.ringScatterTimer - dt);
    }
    if (state.scatteredRings && state.scatteredRings.length > 0) {
      for (let i = state.scatteredRings.length - 1; i >= 0; i--) {
        const sr = state.scatteredRings[i];
        sr.life -= dt;
        if (sr.life <= 0) {
          state.scatteredRings.splice(i, 1);
          continue;
        }
        sr.vy -= 14.5 * dt;
        sr.x = wrapCoord(sr.x + sr.vx * dt, half);
        sr.y += sr.vy * dt;
        sr.z = wrapCoord(sr.z + sr.vz * dt, half);
        if (sr.y < 0.28) {
          sr.y = 0.28;
          sr.vy = Math.abs(sr.vy) * 0.56;
        }
      }
    }

    // Tick Super Sonic timer; when it ends, redisperse all 7 Chaos Emeralds (ONLY if no boss is alive!)
    if (state.superSonicTimer > 0) {
      state.superSonicTimer = Math.max(0, state.superSonicTimer - dt);
      if (state.superSonicTimer <= 0 && state.heroId === 'sonic') {
        state.chaosEmeraldsCollected = 0;
        state.collectedEmeraldIds = [];
        const bossCurrentlyAlive = state.layout.enemies.some((e) => e.alive && e.isBoss);
        state.chaosEmeraldPickups = bossCurrentlyAlive
          ? []
          : spawnChaosEmeraldsPure(state.layout, state.player.x, state.player.z, rngFn);
        state.events.push({ type: 'superSonicEnd', x: state.player.x, z: state.player.z });
      }
    }

    const stats = getHeroEffectiveStatsPure(state.heroId, state.heroLevel, state);
    const projBounds = input.projBounds || { minDx: -20, maxDx: 20, minDz: -16, maxDz: 13 };
    state.healCooldownTotal = stats.healCooldown;
    state.healCooldownRemaining = Math.max(0, state.healCooldownRemaining - dt);
    state.ultCooldownTotal = stats.ultCooldown;
    if (!(state.ultimate && state.ultimate.timer > 0)) {
      state.ultCooldownRemaining = Math.max(0, (state.ultCooldownRemaining || 0) - dt);
    }
    state.frenzyTimer = Math.max(0, state.frenzyTimer - dt);
    if ((state.emeraldRadarModalTimer || 0) > 0) {
      state.emeraldRadarModalTimer = Math.max(0, state.emeraldRadarModalTimer - dt);
    }
    state.powerPotionTimer = Math.max(0, state.powerPotionTimer - dt);

    if (stats.regenPerSec > 0 && state.player.hp > 0 && state.player.hp < state.player.maxHp) {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + stats.regenPerSec * dt);
    }

    // Tikal's Chao Guardian: every 7s pops "chao is helping" for 2s & clears ALL enemy projectiles!
    if (state.tikalChaoGuardian && state.tikalChaoGuardian.active) {
      const g = state.tikalChaoGuardian;
      if (g.popupTimer > 0) g.popupTimer = Math.max(0, g.popupTimer - dt);
      g.helpTimer = Math.max(0, (g.helpTimer || 0) - dt);
      if (g.helpTimer <= 0) {
        g.helpTimer = CHAO_GUARDIAN_INTERVAL;
        g.popupTimer = CHAO_GUARDIAN_POPUP_SEC;
        const cleared = state.enemyProjectiles.length;
        state.enemyProjectiles = [];
        state.events.push({
          type: 'chaoHelp',
          cleared,
          x: state.player.x,
          z: state.player.z,
        });
      }
      // Keep guardian orbiting gently beside Tikal even during ultimates
      const gComp = (state.companions || []).find((c) => c.isTikalGuardian);
      if (gComp) {
        const ang = state.elapsedSec * 2.2 + (gComp.orbitOffset || 0);
        gComp.x = wrapCoord(state.player.x + Math.cos(ang) * 1.9, half);
        gComp.z = wrapCoord(state.player.z + Math.sin(ang) * 1.9, half);
        gComp.faceYaw = Math.atan2(state.player.x - gComp.x, state.player.z - gComp.z) + Math.PI;
      }
    }

    // 0. Active 4s Time-Stop Ultimate Attack! Freezes ALL enemies & enemy projectiles in place!
    if (state.ultimate && state.ultimate.timer > 0) {
      const ult = state.ultimate;
      ult.elapsed += dt;
      ult.timer = Math.max(0, ult.timer - dt);
      ult.planeProgress = Math.min(1, ult.elapsed / Math.max(0.1, ult.duration));
      state.player.vx = 0;
      state.player.vz = 0;
      state.player.isMoving = false;
      state.player.attackAnimTimer = 0.25;

      if (ult.heroId === 'sonic') {
        while (ult.hitsDone < ult.totalHits && ult.elapsed >= ult.nextActionAt) {
          ult.hitsDone += 1;
          ult.nextActionAt = 0.14 + ult.hitsDone * 0.185;
          let pool = getOnScreenLivingEnemies(state, projBounds);
          if (pool.length === 0) pool = state.layout.enemies.filter((e) => e.alive);
          if (pool.length > 0) {
            const target = pool[ult.bounceIdx % pool.length];
            ult.bounceIdx += 1;
            const prevX = state.player.x;
            const prevZ = state.player.z;
            state.player.x = wrapCoord(target.x + Math.sin(ult.hitsDone * 1.9) * 0.55, half);
            state.player.z = wrapCoord(target.z + Math.cos(ult.hitsDone * 1.9) * 0.55, half);
            state.player.faceYaw = Math.atan2(wrapDelta(target.x, prevX, half), wrapDelta(target.z, prevZ, half));
            state.lightningArcs.push({
              x1: prevX,
              z1: prevZ,
              x2: prevX + wrapDelta(target.x, prevX, half),
              z2: prevZ + wrapDelta(target.z, prevZ, half),
              color: '#38bdf8',
              timer: 0.22,
            });
            state.aoeEffects.push({
              kind: 'ult_spin_hit',
              x: target.x,
              z: target.z,
              radius: 1.9,
              color: '#38bdf8',
              timer: 0.24,
              maxTimer: 0.24,
            });
            const dmg = computeDamageVsEnemy(stats.atkDmg, hero, target);
            damageEnemy(state, target, dmg, hero, stats, true, rngFn, { isUltimate: true });
            state.events.push({ type: 'ultimateHit', heroId: 'sonic', x: target.x, z: target.z });
          } else {
            // Dramatic spin-dash around arena even if empty
            const a = ult.hitsDone * 0.9;
            state.player.x = wrapCoord(ult.originX + Math.cos(a) * 3.8, half);
            state.player.z = wrapCoord(ult.originZ + Math.sin(a) * 2.8, half);
          }
        }
      } else if (ult.heroId === 'shadow') {
        while (ult.hitsDone < ult.totalHits && ult.elapsed >= ult.nextActionAt) {
          ult.hitsDone += 1;
          ult.nextActionAt = 0.14 + ult.hitsDone * 0.185;
          let target = state.layout.enemies.find((e) => e.alive && e.uid === ult.targetUid);
          if (!target) {
            target = findNearestLivingEnemy(state, state.player.x, state.player.z);
            if (target) ult.targetUid = target.uid;
          }
          const tx = target ? target.x : ult.targetX;
          const tz = target ? target.z : ult.targetZ;
          ult.targetX = tx;
          ult.targetZ = tz;
          const dx = wrapDelta(tx, state.player.x, half);
          const dz = wrapDelta(tz, state.player.z, half);
          state.player.faceYaw = Math.atan2(dx, dz);
          const handSide = ult.hitsDone % 2 === 0 ? 1 : -1;
          const perpX = Math.cos(state.player.faceYaw) * 0.45 * handSide;
          const perpZ = -Math.sin(state.player.faceYaw) * 0.45 * handSide;
          state.lightningArcs.push({
            x1: state.player.x + perpX,
            z1: state.player.z + perpZ,
            x2: state.player.x + dx,
            z2: state.player.z + dz,
            color: ult.hitsDone % 2 === 0 ? '#ef4444' : '#facc15',
            timer: 0.14,
          });
          state.aoeEffects.push({
            kind: 'ult_shot_spark',
            x: tx,
            z: tz,
            radius: 1.2,
            color: '#ef4444',
            timer: 0.18,
            maxTimer: 0.18,
          });
          if (target) {
            const dmg = computeDamageVsEnemy(stats.atkDmg, hero, target);
            damageEnemy(state, target, dmg, hero, stats, true, rngFn, { isUltimate: true });
          }
          state.events.push({ type: 'ultimateHit', heroId: 'shadow', x: tx, z: tz, handSide });
        }
      } else if (ult.heroId === 'knuckles') {
        if (!ult.punchFired && ult.elapsed >= ult.nextActionAt) {
          ult.punchFired = true;
          ult.hitsDone = 1;
          const target =
            state.layout.enemies.find((e) => e.alive && e.uid === ult.targetUid) ||
            findNearestLivingEnemy(state, state.player.x, state.player.z);
          const tx = target ? target.x : ult.targetX;
          const tz = target ? target.z : ult.targetZ;
          const dx = wrapDelta(tx, state.player.x, half);
          const dz = wrapDelta(tz, state.player.z, half);
          state.player.faceYaw = Math.atan2(dx, dz);
          const blastRadius = 4.6;
          state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.95);
          state.aoeEffects.push({
            kind: 'ult_mega_explosion',
            x: tx,
            z: tz,
            radius: blastRadius,
            color: '#f97316',
            timer: 1.35,
            maxTimer: 1.35,
          });
          for (const e of state.layout.enemies) {
            if (!e.alive) continue;
            if (e === target || wrapDistance(tx, tz, e.x, e.z, half) <= blastRadius + e.radius) {
              const dmg = computeDamageVsEnemy(stats.atkDmg * 10, hero, e);
              damageEnemy(state, e, dmg, hero, stats, true, rngFn, { isUltimate: true });
            }
          }
          state.events.push({ type: 'ultimateExplosion', heroId: 'knuckles', x: tx, z: tz, radius: blastRadius });
        }
      } else if (ult.heroId === 'tails') {
        // 6 waves × 5 random small explosions = 30 explosions across the screen!
        while (ult.wavesDone < 6 && ult.elapsed >= ult.nextActionAt) {
          ult.wavesDone += 1;
          ult.nextActionAt = 0.48 + ult.wavesDone * 0.56;
          const spanX = Math.min(14, (projBounds.maxDx - projBounds.minDx) * 0.38);
          const spanZ = Math.min(10, (projBounds.maxDz - projBounds.minDz) * 0.36);
          const blastRadius = 3.8;
          for (let b = 0; b < 5; b++) {
            ult.hitsDone += 1;
            const ex = wrapCoord(ult.originX + (rngFn() * 2 - 1) * spanX, half);
            const ez = wrapCoord(ult.originZ + (rngFn() * 2 - 1) * spanZ, half);
            state.aoeEffects.push({
              kind: 'ult_tornado_boom',
              x: ex,
              z: ez,
              radius: blastRadius * 0.72,
              color: '#f97316',
              timer: 0.48,
              maxTimer: 0.48,
            });
            for (const e of state.layout.enemies) {
              if (!e.alive) continue;
              if (wrapDistance(ex, ez, e.x, e.z, half) <= blastRadius + e.radius) {
                const dmg = computeDamageVsEnemy(stats.atkDmg, hero, e);
                damageEnemy(state, e, dmg, hero, stats, true, rngFn, { isUltimate: true });
              }
            }
          }
          state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.32);
          state.events.push({ type: 'ultimateWave', heroId: 'tails', wave: ult.wavesDone });
        }
      } else if (ult.heroId === 'amy') {
        const spinRange = Math.max(stats.attackRange, stats.aoeRadius * 1.15) + 0.85;
        state.player.faceYaw += dt * 19.0;
        while (ult.hitsDone < ult.totalHits && ult.elapsed >= ult.nextActionAt) {
          ult.hitsDone += 1;
          ult.nextActionAt = 0.14 + ult.hitsDone * 0.245;
          state.aoeEffects.push({
            kind: 'ult_hammer_ring',
            x: state.player.x,
            z: state.player.z,
            radius: spinRange,
            color: '#ec4899',
            timer: 0.26,
            maxTimer: 0.26,
          });
          for (const e of state.layout.enemies) {
            if (!e.alive) continue;
            if (wrapDistance(state.player.x, state.player.z, e.x, e.z, half) <= spinRange + e.radius) {
              const dmg = computeDamageVsEnemy(stats.atkDmg, hero, e);
              damageEnemy(state, e, dmg, hero, stats, true, rngFn, { isUltimate: true });
            }
          }
          state.events.push({ type: 'ultimateHit', heroId: 'amy', x: state.player.x, z: state.player.z });
        }
      } else if (ult.heroId === 'silver') {
        // Psychic Storm: applies indefinite Weakness debuff (NO direct damage!)
        // Non-bosses are 1-shot on the next attack; bosses take +20% damage indefinitely.
        while (ult.hitsDone < ult.totalHits && ult.elapsed >= ult.nextActionAt) {
          ult.hitsDone += 1;
          ult.nextActionAt = 0.14 + ult.hitsDone * 0.28;
          const pool = getOnScreenLivingEnemies(state, projBounds);
          const allTargets = pool.length > 0 ? pool : state.layout.enemies.filter((e) => e.alive);
          for (const target of allTargets) {
            if (!target.weaknessDebuff) {
              target.weaknessDebuff = true;
              state.events.push({ type: 'weaknessApplied', enemyUid: target.uid, isBoss: Boolean(target.isBoss), x: target.x, z: target.z });
            }
          }
          const focus = allTargets.length > 0 ? allTargets[(ult.hitsDone - 1) % allTargets.length] : null;
          const tx = focus ? focus.x : wrapCoord(ult.originX + (rngFn() * 2 - 1) * 9.0, half);
          const tz = focus ? focus.z : wrapCoord(ult.originZ + (rngFn() * 2 - 1) * 6.5, half);
          state.aoeEffects.push({
            kind: 'ult_psychic_blast',
            x: tx,
            z: tz,
            radius: 2.6,
            color: '#2dd4bf',
            timer: 0.36,
            maxTimer: 0.36,
          });
          state.lightningArcs.push({
            x1: state.player.x,
            z1: state.player.z,
            x2: state.player.x + wrapDelta(tx, state.player.x, half),
            z2: state.player.z + wrapDelta(tz, state.player.z, half),
            color: '#a855f7',
            timer: 0.22,
          });
          state.events.push({ type: 'ultimateHit', heroId: 'silver', x: tx, z: tz });
        }
      } else if (ult.heroId === 'mighty') {
        // Earth Fissure: straight line through closest enemy off screen that erupts as a mountain ridge (10x dmg!)
        if (!ult.fissureErupted && ult.elapsed >= ult.nextActionAt) {
          ult.fissureErupted = true;
          ult.hitsDone = 1;
          const ox = ult.originX;
          const oz = ult.originZ;
          const dirX = ult.fissureDirX;
          const dirZ = ult.fissureDirZ;
          const length = ult.fissureLength || 46.0;
          const halfW = (ult.fissureWidth || 3.4) * 0.5;
          state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.95);
          state.aoeEffects.push({
            kind: 'ult_earth_fissure',
            x: ox,
            z: oz,
            dirX,
            dirZ,
            length,
            width: ult.fissureWidth || 3.4,
            color: '#f59e0b',
            timer: 3.1,
            maxTimer: 3.1,
          });
          for (const e of state.layout.enemies) {
            if (!e.alive) continue;
            const dx = wrapDelta(e.x, ox, half);
            const dz = wrapDelta(e.z, oz, half);
            const proj = dx * dirX + dz * dirZ;
            if (proj < -1.2 || proj > length) continue;
            const perp = Math.abs(dx * -dirZ + dz * dirX);
            if (perp <= halfW + e.radius) {
              const dmg = computeDamageVsEnemy(stats.atkDmg * 10, hero, e);
              damageEnemy(state, e, dmg, hero, stats, true, rngFn, { isUltimate: true });
            }
          }
          state.events.push({
            type: 'ultimateFissure',
            heroId: 'mighty',
            x: ox,
            z: oz,
            dirX,
            dirZ,
            length,
          });
        }
      } else if (ult.heroId === 'tikal') {
        // Chao Guardian summon pulse
        if (ult.hitsDone === 0 && ult.elapsed >= 0.25) {
          ult.hitsDone = 1;
          state.aoeEffects.push({
            kind: 'ult_spirit_beam',
            x: state.player.x,
            z: state.player.z,
            radius: 3.8,
            color: '#22c55e',
            timer: 0.9,
            maxTimer: 0.9,
          });
          state.events.push({ type: 'chaoGuardianSummoned', x: state.player.x, z: state.player.z });
        }
      }

      if (ult.timer <= 0) {
        if (ult.heroId === 'sonic') {
          state.player.x = ult.originX;
          state.player.z = ult.originZ;
          state.emeraldRadarActive = true;
          state.emeraldRadarModalTimer = 2.8;
        }
        state.ultimate = null;
        // Unfreeze all enemies and immediately eliminate every enemy whose HP reached <= 0!
        let deferredKills = 0;
        for (const e of state.layout.enemies) {
          if (e.alive && e.hp <= 0) {
            finalizeEnemyKo(state, e, stats, rngFn);
            deferredKills += 1;
          }
        }
        state.events.push({
          type: 'ultimateEnd',
          heroId: ult.heroId,
          name: ult.name,
          kills: deferredKills,
        });
        if (ult.heroId === 'sonic') {
          state.events.push({
            type: 'emeraldRadarEnabled',
            remainingCount: (state.chaosEmeraldPickups || []).filter((em) => !em.collected).length,
          });
        }
      }
      // Return early so ALL enemies, spawns, and enemyProjectiles remain 100% frozen in place!
      return state;
    }

    // Delayed Exit Goal Ring spawn (5s after Boss 5/5 defeated), placed just off screen relative to player!
    if ((state.portalSpawnTimer || 0) > 0) {
      state.portalSpawnTimer = Math.max(0, state.portalSpawnTimer - dt);
      if (state.portalSpawnTimer <= 0 && !state.layout.portalUnlocked) {
        const edgeX = Math.max(12, Math.abs(projBounds.maxDx || 18)) + 3.5;
        const edgeZ = Math.max(10, Math.abs(projBounds.minDz || -14)) + 3.5;
        const spawnRight = (state.player.faceYaw || 0) >= 0;
        const px = wrapCoord(state.player.x + (spawnRight ? edgeX : -edgeX), half);
        const pz = wrapCoord(state.player.z - Math.min(edgeZ * 0.42, 6.5), half);
        state.layout.portalPos = { x: px, z: pz };
        state.layout.portalUnlocked = true;
        state.events.push({ type: 'portalUnlocked', isBossFloor: true, x: px, z: pz });
      }
    }

    const livingBoss = state.layout.enemies.some((e) => e.alive && e.isBoss);
    const endlessScaling = state.isEndless ? (state.endlessScaling || getEndlessWaveScaling(state.killsCount || 0)) : null;
    const activeWaveZone = state.isEndless ? getEndlessEnemyZone(state.elapsedSec) : state.layout.zone;
    const activeWaveIds = activeWaveZone && Array.isArray(activeWaveZone.waveEnemyIds) && activeWaveZone.waveEnemyIds.length >= 4
      ? activeWaveZone.waveEnemyIds
      : ['motobug', 'buzzbomber', 'crabmeat', 'eggpawn'];

    // Continuous Badnik wave spawner — in normal mode stops while a boss is alive; in Endless Mode NEVER stops!
    if (state.isEndless || !livingBoss) {
      state.waveSpawnTimer = (state.waveSpawnTimer ?? 1.8) - dt;
      if (state.waveSpawnTimer <= 0) {
        const effZone = state.isEndless ? 1 : (state.globalZoneNum || 1);
        state.waveSpawnTimer = state.isEndless
          ? Math.max(0.22, (2.05 - effZone * 0.14) / endlessScaling.spawnRateMult)
          : Math.max(1.0, 2.05 - effZone * 0.14);
        const aliveCount = state.layout.enemies.reduce((acc, e) => acc + (e.alive ? 1 : 0), 0);
        const cap = state.isEndless
          ? Math.min(54, (15 + effZone * 4) + endlessScaling.tier * 3)
          : Math.min(34, 15 + effZone * 4);
        if (aliveCount < cap) {
          const batch = Math.min(cap - aliveCount, 2 + Math.floor(rngFn() * 3));
          for (let b = 0; b < batch; b++) {
            const ang = rngFn() * Math.PI * 2;
            const dist = 16 + rngFn() * 10;
            const sx = wrapCoord(state.player.x + Math.cos(ang) * dist, half);
            const sz = wrapCoord(state.player.z + Math.sin(ang) * dist, half);
            const typeId = activeWaveIds[Math.floor(rngFn() * activeWaveIds.length)];
            const isElite = rngFn() < 0.08 + effZone * 0.02 + (endlessScaling ? endlessScaling.tier * 0.015 : 0);
            state.layout.enemies.push(
              createEnemyEntity(state.layout, typeId, sx, sz, isElite, rngFn, endlessScaling ? { endlessScaling } : null)
            );
          }
        }
      }

      // If NO enemies are currently visible on screen (and not in a normal boss fight),
      // spawn 1-3 after 2s just off-screen in the direction the player was last moving!
      const onScreenNow = getOnScreenLivingEnemies(state, projBounds);
      if (!livingBoss && onScreenNow.length === 0) {
        state.emptyScreenTimer = (state.emptyScreenTimer || 0) + dt;
        if (state.emptyScreenTimer >= 2.0) {
          state.emptyScreenTimer = 0;
          let dirX = Number(state.lastMoveDirX) || 0;
          let dirZ = Number(state.lastMoveDirZ) || 0;
          const dirLen = Math.hypot(dirX, dirZ);
          if (dirLen < 1e-4) {
            dirX = Math.sin(state.player.faceYaw || 0);
            dirZ = Math.cos(state.player.faceYaw || 0);
          } else {
            dirX /= dirLen;
            dirZ /= dirLen;
          }
          const perpX = -dirZ;
          const perpZ = dirX;
          const edgeHalfX = Math.max(10, Math.max(Math.abs(projBounds.minDx || -20), Math.abs(projBounds.maxDx || 20)));
          const edgeHalfZ = Math.max(8, Math.max(Math.abs(projBounds.minDz || -16), Math.abs(projBounds.maxDz || 13)));
          const sxAxis = Math.abs(dirX) > 1e-4 ? edgeHalfX / Math.abs(dirX) : Infinity;
          const szAxis = Math.abs(dirZ) > 1e-4 ? edgeHalfZ / Math.abs(dirZ) : Infinity;
          const spawnDist = Math.min(sxAxis, szAxis) + 3.4;
          const spawnCount = 1 + Math.floor(rngFn() * 3); // 1, 2, or 3 enemies
          for (let k = 0; k < spawnCount; k++) {
            const fan = (k - (spawnCount - 1) * 0.5) * 3.1;
            const jitter = (rngFn() - 0.5) * 1.4;
            const sx = wrapCoord(state.player.x + dirX * (spawnDist + Math.abs(jitter)) + perpX * fan, half);
            const sz = wrapCoord(state.player.z + dirZ * (spawnDist + Math.abs(jitter)) + perpZ * fan, half);
            const typeId = activeWaveIds[Math.floor(rngFn() * activeWaveIds.length)];
            const ambushZone = state.isEndless ? 1 : (state.globalZoneNum || 1);
            const isElite = rngFn() < 0.08 + ambushZone * 0.02;
            state.layout.enemies.push(
              createEnemyEntity(state.layout, typeId, sx, sz, isElite, rngFn, endlessScaling ? { endlessScaling } : null)
            );
          }
          state.events.push({
            type: 'ambushSpawn',
            count: spawnCount,
            dirX,
            dirZ,
            x: wrapCoord(state.player.x + dirX * spawnDist, half),
            z: wrapCoord(state.player.z + dirZ * spawnDist, half),
          });
        }
      } else {
        state.emptyScreenTimer = 0;
      }
    } else {
      state.emptyScreenTimer = 0;
    }

    // Rare Gold Ring replenish (strictly value: 1, max 16 rings across 120x120 map!)
    state.ringReplenishTimer = (state.ringReplenishTimer ?? 9.0) - dt;
    if (state.ringReplenishTimer <= 0) {
      state.ringReplenishTimer = 9.0;
      const ringCount = state.layout.pickups.reduce((acc, p) => acc + (p.kind === 'ring' ? 1 : 0), 0);
      if (ringCount < 16) {
        const toAdd = Math.min(2, 16 - ringCount);
        for (let r = 0; r < toAdd; r++) {
          const ang = rngFn() * Math.PI * 2;
          const dist = 14 + rngFn() * (half - 18);
          state.layout.pickups.push({
            uid: state.layout.nextUid++,
            kind: 'ring',
            x: wrapCoord(state.player.x + Math.cos(ang) * dist, half),
            z: wrapCoord(state.player.z + Math.sin(ang) * dist, half),
            value: 1,
            collected: false,
          });
        }
      }
    }

    // Boss Spawner:
    // - Endless Mode: every 25 kills, spawns a random boss from ANY level regardless of living bosses!
    // - Normal Mode: 5-boss ladder strictly once kill threshold is reached AND not while Super Sonic.
    if (state.isEndless) {
      const allBossIds = ZONES.flatMap((z) => (Array.isArray(z.bossIds) ? z.bossIds : [z.bossId]));
      state.endlessNextBossKills = state.endlessNextBossKills || KILLS_BETWEEN_BOSSES;
      state.layout.bossKillsTarget = state.endlessNextBossKills;
      while ((state.killsCount || 0) >= state.endlessNextBossKills && !(state.superSonicTimer > 0)) {
        const nextBossId = allBossIds[Math.floor(rngFn() * allBossIds.length)] || 'boss_gh_mototank';
        const ang = rngFn() * Math.PI * 2;
        const bx = wrapCoord(state.player.x + Math.cos(ang) * 16, half);
        const bz = wrapCoord(state.player.z + Math.sin(ang) * 16, half);
        const bossEnt = createEnemyEntity(state.layout, nextBossId, bx, bz, false, rngFn, {
          bossOrderIndex: Math.floor(state.endlessNextBossKills / KILLS_BETWEEN_BOSSES),
          endlessScaling,
        });
        state.layout.enemies.push(bossEnt);
        state.chaosEmeraldPickups = [];
        state.events.push({
          type: 'bossSpawned',
          name: bossEnt.name,
          bossId: bossEnt.typeId,
          orderIndex: Math.floor(state.endlessNextBossKills / KILLS_BETWEEN_BOSSES),
          total: 0,
          isHardMode: false,
          x: bx,
          z: bz,
        });
        state.endlessNextBossKills += KILLS_BETWEEN_BOSSES;
        state.layout.bossKillsTarget = state.endlessNextBossKills;
      }
    } else {
      const bossesNeeded = state.bossesPerZone || BOSSES_PER_ZONE;
      const defeatedSoFar = state.zoneBossesDefeated || 0;
      const targetKills = state.nextBossKillThreshold || getBossKillThresholdPure(state.layout.zone, defeatedSoFar);
      state.layout.bossKillsTarget = targetKills;
      if (
        !state.bossSpawned &&
        !livingBoss &&
        defeatedSoFar < bossesNeeded &&
        (state.zoneKills || 0) >= targetKills &&
        !(state.superSonicTimer > 0)
      ) {
        state.bossSpawned = true;
        state.chaosEmeraldPickups = [];
        const zone = state.layout.zone;
        const ladder = Array.isArray(zone.bossIds) && zone.bossIds.length > 0 ? zone.bossIds : [zone.bossId];
        const nextBossId = ladder[Math.min(ladder.length - 1, defeatedSoFar)] || zone.bossId;
        const bx = wrapCoord(state.player.x, half);
        const bz = wrapCoord(state.player.z - 16, half);
        const bossEnt = createEnemyEntity(state.layout, nextBossId, bx, bz, false, rngFn, {
          isHardMode: (state.layout.chaosTier || 0) >= 1,
          bossOrderIndex: defeatedSoFar + 1,
        });
        state.layout.enemies.push(bossEnt);
        state.events.push({
          type: 'bossSpawned',
          name: bossEnt.name,
          bossId: bossEnt.typeId,
          orderIndex: defeatedSoFar + 1,
          total: bossesNeeded,
          isHardMode: bossEnt.isHardMode,
          x: bx,
          z: bz,
        });
      }
    }
    // Safety: keep Chaos Emeralds despawned for the entire duration of a live boss fight
    if (state.layout.enemies.some((e) => e.alive && e.isBoss) && state.chaosEmeraldPickups && state.chaosEmeraldPickups.length > 0) {
      state.chaosEmeraldPickups = [];
    }

    // 1. Player movement with seamless toroidal wrap-around!
    let moveX = Number(input.moveX) || 0;
    let moveZ = Number(input.moveZ) || 0;
    const moveMag = Math.hypot(moveX, moveZ);
    if (moveMag > 1e-4) {
      const clampedMag = Math.min(1, moveMag);
      const nx = moveX / moveMag;
      const nz = moveZ / moveMag;
      const stepDist = stats.walkSpeed * clampedMag * dt;
      const rawX = state.player.x + nx * stepDist;
      const rawZ = state.player.z + nz * stepDist;
      const nextX = wrapCoord(rawX, half);
      const nextZ = wrapCoord(rawZ, half);
      const wrapDx = nextX - rawX;
      const wrapDz = nextZ - rawZ;
      if (Math.abs(wrapDx) > half * 0.5 || Math.abs(wrapDz) > half * 0.5) {
        state.events.push({ type: 'playerWrapped', dx: wrapDx, dz: wrapDz });
      }
      state.player.x = nextX;
      state.player.z = nextZ;
      state.player.vx = nx * stats.walkSpeed * clampedMag;
      state.player.vz = nz * stats.walkSpeed * clampedMag;
      state.player.walkDistance += stepDist;
      state.player.isMoving = stepDist > 0.002;
      if (state.player.isMoving) {
        state.lastMoveDirX = nx;
        state.lastMoveDirZ = nz;
      }
      if (state.player.attackAnimTimer <= 0.05) {
        state.player.faceYaw = Math.atan2(nx, nz);
      }
    } else {
      state.player.vx = 0;
      state.player.vz = 0;
      state.player.isMoving = false;
    }

    // 2. Auto-Attack when any enemy is within character's attackRange!
    state.player.atkCooldown = Math.max(0, state.player.atkCooldown - dt);
    const livingEnemies = state.layout.enemies.filter((e) => e.alive);
    if (state.player.atkCooldown <= 0 && livingEnemies.length > 0) {
      let target = null;
      let bestDist = Infinity;
      for (const e of livingEnemies) {
        const d = wrapDistance(state.player.x, state.player.z, e.x, e.z, half) - e.radius;
        if (d <= stats.attackRange && d < bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (target) {
        state.player.atkCooldown = stats.attackInterval;
        state.player.attackAnimTimer = 0.28;
        state.player.attackHitCount += 1;
        const dx = wrapDelta(target.x, state.player.x, half);
        const dz = wrapDelta(target.z, state.player.z, half);
        const dist = Math.hypot(dx, dz) || 1;
        const dirX = dx / dist;
        const dirZ = dz / dist;
        const atkAngle = Math.atan2(dirX, dirZ);
        state.player.faceYaw = atkAngle;

        state.events.push({
          type: 'playerAttack',
          style: hero.attackStyle,
          color: hero.color,
          x: state.player.x,
          z: state.player.z,
          targetX: target.x,
          targetZ: target.z,
        });

        // Amy Rose every 4th hit self-heals!
        if (hero.healEveryNthHit && state.player.attackHitCount % hero.healEveryNthHit === 0) {
          state.player.hp = Math.min(state.player.maxHp, state.player.hp + 5);
          state.events.push({ type: 'heal', amount: 5, x: state.player.x, z: state.player.z });
        }

        if (hero.projectileSpeed > 0) {
          // Small directional muzzle cone showing ranged hero's signature attack hue
          state.aoeEffects.push({
            kind: 'melee_cone',
            x: wrapCoord(state.player.x + dirX * 0.6, half),
            z: wrapCoord(state.player.z + dirZ * 0.6, half),
            radius: Math.max(1.25, stats.aoeRadius * 1.15),
            angle: atkAngle,
            halfAngle: 0.48,
            color: hero.color,
            timer: 0.18,
            maxTimer: 0.18,
          });
          const isDualPistol = hero.attackStyle === 'dual_pistol';
          const shots = hero.attackStyle === 'twin_bolt' ? [-0.14, 0.14] : [0];
          const sideSign = isDualPistol ? ((state.player.attackHitCount || 0) % 2 === 0 ? 1 : -1) : 0;
          const rightX = dirZ * sideSign * 0.42;
          const rightZ = -dirX * sideSign * 0.42;
          for (const offsetAng of shots) {
            const cos = Math.cos(offsetAng);
            const sin = Math.sin(offsetAng);
            const vx = (dirX * cos - dirZ * sin) * hero.projectileSpeed;
            const vz = (dirX * sin + dirZ * cos) * hero.projectileSpeed;
            state.projectiles.push({
              uid: state.layout.nextUid++,
              style: hero.attackStyle,
              color: isDualPistol ? '#ef4444' : hero.color,
              x: wrapCoord(state.player.x + dirX * 0.85 + rightX, half),
              z: wrapCoord(state.player.z + dirZ * 0.85 + rightZ, half),
              vx,
              vz,
              dmg: Math.round(stats.atkDmg * (shots.length > 1 ? 0.62 : 1.0)),
              aoeRadius: hero.attackStyle === 'egg_rocket' ? stats.aoeRadius : 0,
              pierceLeft: hero.pierceCount || 1,
              hitUids: new Set(),
              life: 1.4,
            });
          }
        } else {
          // Exact directional melee sector/cone matching BOTH physics hitbox & visual arc!
          const halfAngleMap = {
            knuckles: 0.90, // ~103° total punch cone
            sonic: 0.98,    // ~112° total spin-slash cone
            amy: 1.38,      // ~158° wide Piko Hammer cleave
            mighty: 1.18,   // ~135° heavy armadillo smash
          };
          const halfAngle = halfAngleMap[state.heroId] || 0.95;
          const exactReach = Math.max(stats.aoeRadius * 1.15, stats.attackRange * 1.05);

          state.aoeEffects.push({
            kind: 'melee_cone',
            x: state.player.x,
            z: state.player.z,
            radius: exactReach,
            angle: atkAngle,
            halfAngle,
            color: state.heroId === 'sonic' && state.superSonicTimer > 0 ? '#fde047' : hero.color,
            timer: 0.28,
            maxTimer: 0.28,
          });

          const hitTargets = [];
          for (const e of livingEnemies) {
            if ((e.jumpY || 0) > 1.2) continue; // Airborne jumping bosses dodge melee swings!
            if (e === target) {
              hitTargets.push(e);
              continue;
            }
            const edx = wrapDelta(e.x, state.player.x, half);
            const edz = wrapDelta(e.z, state.player.z, half);
            const edist = Math.hypot(edx, edz);
            if (edist - e.radius > exactReach) continue;
            const eAngle = Math.atan2(edx, edz);
            const angPad = Math.asin(Math.min(1, (e.radius * 0.45) / Math.max(0.01, edist)));
            if (Math.abs(angleDiffRad(eAngle, atkAngle)) <= halfAngle + angPad) {
              hitTargets.push(e);
            }
          }
          for (const e of hitTargets) {
            const dmg = computeDamageVsEnemy(stats.atkDmg, hero, e);
            damageEnemy(state, e, dmg, hero, stats, false, rngFn);
            if (hero.knockback && !e.isBoss && e.alive) {
              const ex = wrapDelta(e.x, state.player.x, half);
              const ez = wrapDelta(e.z, state.player.z, half);
              const ed = Math.hypot(ex, ez) || 1;
              e.x = wrapCoord(e.x + (ex / ed) * hero.knockback * 0.48, half);
              e.z = wrapCoord(e.z + (ez / ed) * hero.knockback * 0.48, half);
            }
          }
          if (hitTargets[0]) {
            triggerLightningChain(state, hitTargets[0], stats.atkDmg, hero, stats, rngFn);
          }
        }
      }
    }

    // 2b. Step Rare Boss Follower Companions (Chao Guardian & Big the Cat!)
    if (Array.isArray(state.companions) && state.companions.length > 0) {
      for (const comp of state.companions) {
        comp.atkCooldown = Math.max(0, (comp.atkCooldown || 0) - dt);
        comp.attackAnimTimer = Math.max(0, (comp.attackAnimTimer || 0) - dt);
        const prevX = comp.x;
        const prevZ = comp.z;

        if (comp.kind === 'big' && (comp.dashTimer || 0) > 0) {
          // Big the Cat high-momentum melee dash straight into enemies!
          comp.dashTimer = Math.max(0, comp.dashTimer - dt);
          const dashSpeed = comp.dashSpeed || 19.0;
          comp.x = wrapCoord(comp.x + (comp.dashDirX || 0) * dashSpeed * dt, half);
          comp.z = wrapCoord(comp.z + (comp.dashDirZ || 0) * dashSpeed * dt, half);
          comp.faceYaw = Math.atan2(comp.dashDirX || 0, comp.dashDirZ || 0);
          comp.attackAnimTimer = Math.max(comp.attackAnimTimer || 0, 0.14);
          comp.isMoving = true;
          comp.isDashing = true;
          if (!comp.dashHitUids) comp.dashHitUids = new Set();
          const bigHitDmg = Math.round(stats.atkDmg * 1.72);
          for (const e of livingEnemies) {
            if (!e.alive || comp.dashHitUids.has(e.uid)) continue;
            if ((e.jumpY || 0) > 1.2) continue;
            if (wrapDistance(comp.x, comp.z, e.x, e.z, half) <= 1.38 + e.radius) {
              comp.dashHitUids.add(e.uid);
              damageEnemy(state, e, bigHitDmg, hero, stats, true, rngFn);
              state.aoeEffects.push({
                kind: 'big_slam',
                x: e.x,
                z: e.z,
                radius: 2.3 + (state.upgrades.follower_big || 1) * 0.25,
                angle: comp.faceYaw,
                color: '#a855f7',
                timer: 0.28,
                maxTimer: 0.28,
              });
              if (!e.isBoss && e.alive) {
                e.x = wrapCoord(e.x + (comp.dashDirX || 0) * 1.15, half);
                e.z = wrapCoord(e.z + (comp.dashDirZ || 0) * 1.15, half);
              }
            }
          }
          if (comp.dashTimer <= 0) {
            comp.isDashing = false;
            comp.dashHitUids = null;
          }
          comp.moveSpeed = dashSpeed;
          continue;
        }

        comp.isDashing = false;
        const orbitAng = state.elapsedSec * (comp.kind === 'chao' ? 1.8 : 0.9) + (comp.orbitOffset || 0);
        const orbitDist = comp.kind === 'chao' ? 2.5 : 3.4;
        const desiredX = wrapCoord(state.player.x + Math.cos(orbitAng) * orbitDist, half);
        const desiredZ = wrapCoord(state.player.z + Math.sin(orbitAng) * orbitDist, half);
        const moveDx = wrapDelta(desiredX, comp.x, half);
        const moveDz = wrapDelta(desiredZ, comp.z, half);
        const followRate = 1 - Math.exp(-(comp.kind === 'chao' ? 5.5 : 3.8) * dt);
        comp.x = wrapCoord(comp.x + moveDx * followRate, half);
        comp.z = wrapCoord(comp.z + moveDz * followRate, half);
        const movedDist = wrapDistance(comp.x, comp.z, prevX, prevZ, half);
        comp.moveSpeed = dt > 1e-4 ? movedDist / dt : 0;
        comp.isMoving = comp.moveSpeed > 0.35;
        if (Math.hypot(moveDx, moveDz) > 0.08) {
          comp.faceYaw = Math.atan2(moveDx, moveDz);
        }

        if (comp.atkCooldown <= 0 && livingEnemies.length > 0) {
          let target = null;
          let bestDist = comp.kind === 'chao' ? 11.0 : 8.5;
          for (const e of livingEnemies) {
            const d = wrapDistance(comp.x, comp.z, e.x, e.z, half) - e.radius;
            if (d < bestDist) {
              bestDist = d;
              target = e;
            }
          }
          if (target) {
            const dx = wrapDelta(target.x, comp.x, half);
            const dz = wrapDelta(target.z, comp.z, half);
            const dist = Math.hypot(dx, dz) || 1;
            comp.faceYaw = Math.atan2(dx, dz);
            if (comp.kind === 'chao') {
              comp.attackAnimTimer = 0.3;
              comp.atkCooldown = Math.max(0.45, 1.05 - (state.upgrades.follower_chao || 1) * 0.16);
              state.projectiles.push({
                uid: state.layout.nextUid++,
                style: 'chao_bolt',
                color: '#38bdf8',
                x: comp.x,
                z: comp.z,
                vx: (dx / dist) * 14.5,
                vz: (dz / dist) * 14.5,
                dmg: Math.round(stats.atkDmg * 0.58),
                aoeRadius: 0,
                pierceLeft: 1,
                hitUids: new Set(),
                life: 1.35,
              });
            } else {
              // Big the Cat attacks ~3x less often than Chao for ~3x melee damage per dash (matching Chao DPS!)
              const bigRank = state.upgrades.follower_big || 1;
              comp.atkCooldown = Math.max(1.55, 3.05 - bigRank * 0.42);
              comp.dashDirX = dx / dist;
              comp.dashDirZ = dz / dist;
              comp.dashDuration = 0.38;
              comp.dashTimer = 0.38;
              comp.dashSpeed = Math.max(16.5, Math.min(24.0, (dist + 1.8) / 0.36));
              comp.dashHitUids = new Set();
              comp.attackAnimTimer = 0.42;
              comp.isDashing = true;
              comp.isMoving = true;
              state.events.push({ type: 'bigDash', x: comp.x, z: comp.z, targetX: target.x, targetZ: target.z });
            }
          }
        }
      }
    }

    // 3. Step Player Projectiles (despawn permanently when leaving screen!)
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.life -= dt;
      p.x = wrapCoord(p.x + p.vx * dt, half);
      p.z = wrapCoord(p.z + p.vz * dt, half);
      if (p.exitedScreen || isOutsideProjBounds(p.x, p.z, state.player.x, state.player.z, half, projBounds)) {
        state.projectiles.splice(i, 1);
        continue;
      }
      if (p.life <= 0) {
        if (p.aoeRadius > 0) {
          state.aoeEffects.push({
            kind: 'explosion',
            x: p.x,
            z: p.z,
            radius: p.aoeRadius,
            color: '#f97316',
            timer: 0.28,
          });
        }
        state.projectiles.splice(i, 1);
        continue;
      }
      let hitAny = null;
      for (const e of state.layout.enemies) {
        if (!e.alive || p.hitUids.has(e.uid) || (e.jumpY || 0) > 1.2) continue;
        if (wrapDistance(p.x, p.z, e.x, e.z, half) <= e.radius + 0.5) {
          hitAny = e;
          break;
        }
      }
      if (hitAny) {
        // Hard Mode Boss Reflective Shield bounces player projectiles straight back at the hero!
        if (hitAny.shieldTimer > 0) {
          const rdx = wrapDelta(state.player.x, p.x, half);
          const rdz = wrapDelta(state.player.z, p.z, half);
          const rd = Math.hypot(rdx, rdz) || 1;
          const rSpd = Math.max(9.5, Math.hypot(p.vx, p.vz) * 0.72);
          spawnEnemyProjectile(
            state,
            p.x,
            p.z,
            (rdx / rd) * rSpd,
            (rdz / rd) * rSpd,
            Math.max(5, Math.round(hitAny.dmg * 0.85)),
            3.0,
            '#e879f9',
            'laser',
            0.42,
            { hasTrail: true }
          );
          state.events.push({ type: 'projectileReflected', x: p.x, z: p.z });
          state.projectiles.splice(i, 1);
          continue;
        }
        p.hitUids.add(hitAny.uid);
        if (p.aoeRadius > 0) {
          state.aoeEffects.push({
            kind: 'explosion',
            x: p.x,
            z: p.z,
            radius: p.aoeRadius,
            color: '#f97316',
            timer: 0.30,
          });
          for (const e of state.layout.enemies) {
            if (!e.alive || (e.jumpY || 0) > 1.2) continue;
            if (wrapDistance(p.x, p.z, e.x, e.z, half) <= p.aoeRadius + e.radius) {
              const dmg = computeDamageVsEnemy(p.dmg, hero, e);
              damageEnemy(state, e, dmg, hero, stats, false, rngFn);
            }
          }
          triggerLightningChain(state, hitAny, p.dmg, hero, stats, rngFn);
          state.projectiles.splice(i, 1);
        } else {
          const dmg = computeDamageVsEnemy(p.dmg, hero, hitAny);
          damageEnemy(state, hitAny, dmg, hero, stats, false, rngFn);
          triggerLightningChain(state, hitAny, p.dmg, hero, stats, rngFn);
          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            state.projectiles.splice(i, 1);
          }
        }
      }
    }

    // 4. Step Enemies (Toroidal AI + Contact Self-Damage + Escalating Bullet-Hell Patterns!)
    let activeCrowdAttackers = 0;
    const zTier = state.isEndless ? 1 : Math.max(1, state.globalZoneNum || 1);
    for (let i = state.layout.enemies.length - 1; i >= 0; i--) {
      const e = state.layout.enemies[i];
      if (!e.alive) {
        e.koTimer -= dt;
        if (e.koTimer <= 0) state.layout.enemies.splice(i, 1);
        continue;
      }

      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt);
      e.atkCooldown = Math.max(0, e.atkCooldown - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.shieldTimer > 0) e.shieldTimer = Math.max(0, e.shieldTimer - dt);
      if (e.shieldCooldown > 0) e.shieldCooldown = Math.max(0, e.shieldCooldown - dt);
      e.bulletPhase = (e.bulletPhase || 0) + dt * (e.isBoss ? 1.8 : 0.7);
      // Apply compounding Enrage multiplier dynamically without double-compounding!
      const enrageM = state.enrageMult || 1.0;
      if (e.baseDmgZone) e.dmg = Math.round(e.baseDmgZone * enrageM);
      if (e.baseSpeed) e.speed = e.baseSpeed * Math.min(1.65, 1 + (enrageM - 1) * 0.25);

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTickAccum = (e.burnTickAccum || 0) + dt;
        if (e.burnTickAccum >= 0.5) {
          e.burnTickAccum -= 0.5;
          damageEnemy(state, e, Math.max(1, Math.round((e.burnDps || 4) * 0.5)), hero, stats, true, rngFn);
          if (!e.alive) continue;
        }
      }

      const dx = wrapDelta(state.player.x, e.x, half);
      const dz = wrapDelta(state.player.z, e.z, half);
      const dist = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      // Active Hard Mode Boss Jump Leap (parabolic arc + shockwave on landing!)
      if (e.jumpTimer > 0) {
        e.jumpTimer = Math.max(0, e.jumpTimer - dt);
        const dur = e.jumpDuration || 0.72;
        const tNorm = 1 - e.jumpTimer / dur;
        e.x = wrapCoord(e.jumpStartX + wrapDelta(e.jumpTargetX, e.jumpStartX, half) * tNorm, half);
        e.z = wrapCoord(e.jumpStartZ + wrapDelta(e.jumpTargetZ, e.jumpStartZ, half) * tNorm, half);
        e.jumpY = Math.sin(tNorm * Math.PI) * 5.8;
        if (e.jumpTimer <= 0) {
          e.jumpY = 0;
          const slamRad = (ENEMY_TYPES[e.typeId]?.slamRadius || 4.2) + 0.85;
          state.aoeEffects.push({
            kind: 'boss_slam',
            x: e.x,
            z: e.z,
            radius: slamRad,
            color: '#dc2626',
            timer: 0.4,
            maxTimer: 0.4,
          });
          state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.45);
          if (wrapDistance(state.player.x, state.player.z, e.x, e.z, half) <= slamRad + state.player.radius * 0.5) {
            applyPlayerDamage(state, Math.round(e.dmg * 1.3), stats, rngFn);
          }
          // Landing crimson radial burst
          const burstCount = 12;
          for (let k = 0; k < burstCount; k++) {
            const a = (k / burstCount) * Math.PI * 2 + e.bulletPhase;
            spawnEnemyProjectile(
              state,
              e.x + Math.cos(a) * 0.9,
              e.z + Math.sin(a) * 0.9,
              Math.cos(a) * 8.6,
              Math.sin(a) * 8.6,
              Math.round(e.dmg * 0.85),
              3.4,
              '#ef4444',
              k % 2 === 0 ? 'rocket' : 'laser',
              0.42,
              { hasTrail: true }
            );
          }
        }
        continue;
      }

      // Active Hard Mode Boss Dash (high-speed lunge leaving side frost/laser hazards!)
      if (e.dashTimer > 0) {
        e.dashTimer = Math.max(0, e.dashTimer - dt);
        const dashSpd = 18.5;
        e.x = wrapCoord(e.x + e.dashDirX * dashSpd * dt, half);
        e.z = wrapCoord(e.z + e.dashDirZ * dashSpd * dt, half);
        if (Math.random() < dt * 9) {
          const perpX = -e.dashDirZ;
          const perpZ = e.dashDirX;
          for (const s of [-1, 1]) {
            spawnEnemyProjectile(
              state,
              e.x,
              e.z,
              perpX * s * 6.8,
              perpZ * s * 6.8,
              Math.round(e.dmg * 0.72),
              2.6,
              '#f87171',
              'laser',
              0.38,
              { hasTrail: true }
            );
          }
        }
        if (wrapDistance(e.x, e.z, state.player.x, state.player.z, half) <= e.radius + state.player.radius + 0.35 && e.atkCooldown <= 0) {
          applyPlayerDamage(state, Math.round(e.dmg * 1.15), stats, rngFn);
          e.atkCooldown = 0.75;
        }
        continue;
      }

      // Super Sonic contact insta-KO on ANY enemy (including bosses)!
      if (state.heroId === 'sonic' && state.superSonicTimer > 0 && dist <= e.radius + 1.25) {
        damageEnemy(state, e, e.maxHp, hero, stats, false, rngFn);
        if (!e.alive) continue;
      }

      // ALL unit collisions cause self-damage! (respects ring shield, scatter invuln, Super Sonic & short cooldown)
      if (dist <= e.radius + state.player.radius && state.player.contactDamageCooldown <= 0) {
        state.player.contactDamageCooldown = CONTACT_DAMAGE_COOLDOWN_SEC;
        applyPlayerDamage(state, Math.max(4, Math.round(e.dmg * 0.75)), stats, rngFn);
      }

      const speedMult = e.slowTimer > 0 ? 0.65 : 1.0;

      // Active Telegraph Execution + Escalating Bullet-Hell Attacks!
      if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          if (e.telegraphKind === 'boss_dash') {
            e.dashTimer = 0.44;
            state.aoeEffects.push({
              kind: 'melee_cone',
              x: e.x,
              z: e.z,
              radius: e.radius + 2.1,
              angle: Math.atan2(e.dashDirX, e.dashDirZ),
              halfAngle: 0.78,
              color: '#dc2626',
              timer: 0.32,
              maxTimer: 0.32,
            });
            state.events.push({ type: 'bossDash', name: e.name, x: e.x, z: e.z });
          } else if (e.telegraphKind === 'boss_jump') {
            e.jumpStartX = e.x;
            e.jumpStartZ = e.z;
            e.jumpTargetX = e.telegraphTargetX ?? state.player.x;
            e.jumpTargetZ = e.telegraphTargetZ ?? state.player.z;
            e.jumpDuration = 0.72;
            e.jumpTimer = 0.72;
            state.events.push({ type: 'bossJump', name: e.name, x: e.x, z: e.z });
          } else if (e.telegraphKind === 'boss_shield') {
            e.shieldTimer = 3.0;
            e.shieldCooldown = 8.0;
            state.events.push({ type: 'bossShield', name: e.name, x: e.x, z: e.z });
          } else if (e.telegraphKind === 'boss_slam') {
            const def = ENEMY_TYPES[e.typeId] || {};
            const slamRad = def.slamRadius || 4.0;
            state.aoeEffects.push({
              kind: 'boss_slam',
              x: e.telegraphTargetX,
              z: e.telegraphTargetZ,
              radius: slamRad,
              color: '#ef4444',
              timer: 0.35,
            });
            if (
              wrapDistance(state.player.x, state.player.z, e.telegraphTargetX, e.telegraphTargetZ, half) <=
              slamRad + state.player.radius * 0.5
            ) {
              applyPlayerDamage(state, Math.round(e.dmg * 1.35), stats, rngFn);
            }
            // Bosses unleash unique bullet-hell bursts after slamming! Hard Mode fires +50% extra!
            const baseRingCount = e.typeId === 'boss_eggman' ? Math.min(18, 12 + Math.floor(zTier / 2)) : zTier >= 3 ? 10 : zTier === 2 ? 8 : 6;
            const ringCount = e.isHardMode ? Math.min(24, Math.round(baseRingCount * 1.5)) : baseRingCount;
            const ringSpeed = (e.typeId === 'boss_eggman' ? 7.6 : 6.6) + Math.min(3.0, (zTier - 1) * 0.45) + (e.isHardMode ? 1.4 : 0);
            const col = e.typeId === 'boss_rouge' ? '#ec4899' : e.typeId === 'boss_chaos_sonic' || e.typeId === 'boss_ss_metalsonic' ? '#06b6d4' : e.typeId === 'boss_rusty_rose' ? '#f43f5e' : '#f97316';
            const style = e.typeId === 'boss_eggman' || e.typeId === 'boss_ef_deatheggrobot' ? 'rocket' : e.typeId === 'boss_rouge' ? 'heart_blade' : e.typeId === 'boss_chaos_sonic' ? 'frost' : 'missile';
            for (let k = 0; k < ringCount; k++) {
              const a = (k / ringCount) * Math.PI * 2 + e.bulletPhase;
              const isSlowShot = style === 'frost' || (zTier >= 2 && k % 3 === 0);
              spawnEnemyProjectile(
                state,
                e.x + Math.cos(a) * 0.9,
                e.z + Math.sin(a) * 0.9,
                Math.cos(a) * ringSpeed,
                Math.sin(a) * ringSpeed,
                Math.round(e.dmg * 0.8),
                3.4,
                isSlowShot ? '#38bdf8' : col,
                isSlowShot ? 'frost' : style,
                style === 'rocket' ? 0.44 : 0.39,
                { slowSec: isSlowShot ? 2.0 : 0, hasTrail: true }
              );
            }
          } else if (e.telegraphKind === 'boss_barrage') {
            // Dedicated Unique Boss Barrage (rockets, heart-blades, sweeping lasers, frost waves!)
            const baseAng = Math.atan2(dirZ, dirX);
            const speedBonus = Math.min(3.2, (zTier - 1) * 0.5) + (e.isHardMode ? 1.5 : 0);
            if (e.typeId === 'boss_eggman' || e.typeId === 'boss_ef_deatheggrobot') {
              const baseR = Math.min(16, 10 + Math.floor(zTier / 2));
              const rocketCount = e.isHardMode ? Math.min(22, Math.round(baseR * 1.45)) : baseR;
              for (let k = 0; k < rocketCount; k++) {
                const a = baseAng + (k / rocketCount) * Math.PI * 2 + e.bulletPhase * 0.6;
                const isLaser = k % 4 === 0;
                const isFrost = k % 5 === 0 && zTier >= 2;
                spawnEnemyProjectile(
                  state,
                  e.x + Math.cos(a) * 1.1,
                  e.z + Math.sin(a) * 1.1,
                  Math.cos(a) * ((isLaser ? 11.2 : 8.0) + speedBonus),
                  Math.sin(a) * ((isLaser ? 11.2 : 8.0) + speedBonus),
                  e.dmg,
                  3.8,
                  isFrost ? '#38bdf8' : isLaser ? '#fef08a' : '#ef4444',
                  isFrost ? 'frost' : isLaser ? 'laser' : 'rocket',
                  isFrost ? 0.44 : 0.42,
                  { slowSec: isFrost ? 2.2 : 0, hasTrail: true }
                );
              }
            } else {
              const baseC = Math.min(11, (zTier >= 3 ? 7 : 5) + Math.floor(zTier / 3));
              const count = e.isHardMode ? Math.min(15, baseC + 4) : baseC;
              const spread = e.isHardMode ? 0.19 : 0.22;
              const col = e.typeId === 'boss_rouge' ? '#f472b6' : e.typeId === 'boss_chaos_sonic' || e.typeId === 'boss_ss_metalsonic' ? '#22d3ee' : '#fb7185';
              const pStyle = e.typeId === 'boss_rouge' ? 'heart_blade' : e.typeId === 'boss_chaos_sonic' || e.typeId === 'boss_ss_omega' ? 'laser' : 'missile';
              for (let k = 0; k < count; k++) {
                const a = baseAng + (k - (count - 1) / 2) * spread;
                const isFrost = (e.typeId === 'boss_chaos_sonic' || e.isHardMode) && k % 3 === 1;
                spawnEnemyProjectile(
                  state,
                  e.x + Math.cos(a) * 0.8,
                  e.z + Math.sin(a) * 0.8,
                  Math.cos(a) * ((pStyle === 'laser' ? 10.6 : 7.5) + speedBonus),
                  Math.sin(a) * ((pStyle === 'laser' ? 10.6 : 7.5) + speedBonus),
                  Math.round(e.dmg * 0.85),
                  3.4,
                  isFrost ? '#38bdf8' : col,
                  isFrost ? 'frost' : pStyle,
                  0.40,
                  { slowSec: isFrost ? 2.0 : 0, hasTrail: true }
                );
              }
            }
          } else if (e.telegraphKind === 'charge') {
            e.chargeActiveTimer = 0.42;
            state.aoeEffects.push({
              kind: 'enemy_melee',
              x: e.x,
              z: e.z,
              radius: e.radius + 1.4,
              angle: Math.atan2(e.chargeDirX || dirX, e.chargeDirZ || dirZ),
              halfAngle: 0.72,
              color: '#ef4444',
              timer: 0.26,
              maxTimer: 0.26,
            });
          } else if (e.telegraphKind === 'ranged_shot') {
            const eDef = ENEMY_TYPES[e.typeId] || {};
            const baseAng = Math.atan2(dirZ, dirX);
            const isBuzz = e.policy === 'kiter';
            const isCrab = e.policy === 'turret';
            const count = Math.min(7, zTier >= 5 ? 6 : zTier === 4 ? 5 : zTier >= 2 ? 3 : 1);
            const spread = isBuzz ? 0.16 : 0.26;
            const speedBonus = Math.min(3.0, (zTier - 1) * 0.42);
            const baseSpd = isBuzz ? 10.4 : isCrab ? 6.8 : 7.2;
            const pStyle = eDef.projStyle || (isBuzz ? 'laser' : isCrab ? 'missile' : 'orb');
            const baseCol = eDef.projColor || (isBuzz ? '#facc15' : isCrab ? '#f97316' : '#f43f5e');
            for (let k = 0; k < count; k++) {
              const a = baseAng + (k - (count - 1) / 2) * spread;
              const isFrost = zTier >= 2 && isCrab && k === Math.floor(count / 2);
              spawnEnemyProjectile(
                state,
                e.x + Math.cos(a) * 0.75,
                e.z + Math.sin(a) * 0.75,
                Math.cos(a) * (baseSpd + speedBonus),
                Math.sin(a) * (baseSpd + speedBonus),
                e.dmg,
                3.2,
                isFrost ? '#38bdf8' : baseCol,
                isFrost ? 'frost' : pStyle,
                isFrost ? 0.4 : 0.36,
                { slowSec: isFrost ? 2.1 : 0, hasTrail: true }
              );
            }
            if (zTier >= 4) {
              for (const extra of [Math.PI / 2, -Math.PI / 2]) {
                const a = baseAng + extra + e.bulletPhase * 0.25;
                spawnEnemyProjectile(
                  state,
                  e.x + Math.cos(a) * 0.75,
                  e.z + Math.sin(a) * 0.75,
                  Math.cos(a) * (6.2 + speedBonus * 0.6),
                  Math.sin(a) * (6.2 + speedBonus * 0.6),
                  e.dmg,
                  2.8,
                  '#38bdf8',
                  'frost',
                  0.36,
                  { slowSec: 2.0, hasTrail: true }
                );
              }
            }
          }
          e.telegraphKind = null;
          e.attackAnimTimer = 0.38;
        }
        continue;
      }

      // Active Egg Pawn Bull Charge
      if (e.chargeActiveTimer > 0) {
        e.chargeActiveTimer -= dt;
        const chargeSpeed = (ENEMY_TYPES[e.typeId]?.chargeSpeed || 10.0) * speedMult;
        e.x = wrapCoord(e.x + e.chargeDirX * chargeSpeed * dt, half);
        e.z = wrapCoord(e.z + e.chargeDirZ * chargeSpeed * dt, half);
        if (wrapDistance(e.x, e.z, state.player.x, state.player.z, half) <= e.radius + state.player.radius + 0.35 && e.atkCooldown <= 0) {
          applyPlayerDamage(state, e.dmg, stats, rngFn);
          e.atkCooldown = 0.9;
        }
        continue;
      }

      e.faceYaw = Math.atan2(dirX, dirZ);

      // Movement by Policy
      let moveVx = 0;
      let moveVz = 0;
      if (e.policy === 'chaser') {
        if (dist > e.range * 0.65) {
          moveVx = dirX * e.speed * speedMult;
          moveVz = dirZ * e.speed * speedMult;
        }
      } else if (e.policy === 'kiter') {
        if (dist > e.range + 1.2) {
          moveVx = dirX * e.speed * speedMult;
          moveVz = dirZ * e.speed * speedMult;
        } else if (dist < 4.5) {
          moveVx = -dirX * e.speed * 0.75 * speedMult;
          moveVz = -dirZ * e.speed * 0.75 * speedMult;
        } else {
          moveVx = -dirZ * e.orbitSign * e.speed * 0.65 * speedMult;
          moveVz = dirX * e.orbitSign * e.speed * 0.65 * speedMult;
        }
      } else if (e.policy === 'turret') {
        if (dist > e.range * 0.88) {
          moveVx = dirX * e.speed * speedMult;
          moveVz = dirZ * e.speed * speedMult;
        }
      } else if (e.policy === 'orbiter') {
        const tangX = -dirZ * e.orbitSign;
        const tangZ = dirX * e.orbitSign;
        const radialWeight = dist > 2.2 ? 0.75 : 0.25;
        moveVx = (dirX * radialWeight + tangX * 0.75) * e.speed * speedMult;
        moveVz = (dirZ * radialWeight + tangZ * 0.75) * e.speed * speedMult;
      } else if (e.policy === 'charger') {
        if (dist > e.range * 0.88) {
          moveVx = dirX * e.speed * speedMult;
          moveVz = dirZ * e.speed * speedMult;
        }
      } else if (e.policy === 'boss') {
        const pattern = e.movePattern || 'relentless_march';
        e.patternTimer = (e.patternTimer || 0) - dt;
        const baseSpd = e.speed * speedMult;
        if (pattern === 'retreat_dash') {
          if (e.patternPhase === 'approach') {
            moveVx = dirX * baseSpd * 0.95;
            moveVz = dirZ * baseSpd * 0.95;
            if (dist < 6.5 || e.patternTimer <= 0) {
              e.patternPhase = 'retreat';
              e.patternTimer = 1.65;
            }
          } else if (e.patternPhase === 'retreat') {
            // Pull back decisively while slightly strafing to gain runway!
            moveVx = (-dirX * 1.15 - dirZ * e.orbitSign * 0.35) * baseSpd * 1.08;
            moveVz = (-dirZ * 1.15 + dirX * e.orbitSign * 0.35) * baseSpd * 1.08;
            if (e.patternTimer <= 0 || dist > 11.5) {
              e.patternPhase = 'approach';
              e.patternTimer = 2.1;
              e.dashDirX = dirX;
              e.dashDirZ = dirZ;
              e.dashTimer = 0.42;
              e.orbitSign = -e.orbitSign;
              state.events.push({ type: 'bossDash', name: e.name, x: e.x, z: e.z });
            }
          } else {
            e.patternPhase = 'retreat';
            e.patternTimer = 1.5;
          }
        } else if (pattern === 'orbit_loop') {
          // Sweeping loop circling around the player at mid-range!
          if (e.patternTimer <= 0) {
            e.patternTimer = 3.2;
            e.orbitSign = -e.orbitSign;
          }
          const tangX = -dirZ * e.orbitSign;
          const tangZ = dirX * e.orbitSign;
          const desiredDist = Math.max(5.5, e.range * 1.05);
          const radial = dist > desiredDist + 1.5 ? 0.65 : dist < desiredDist - 1.5 ? -0.6 : 0.05;
          moveVx = (tangX * 1.15 + dirX * radial) * baseSpd * 1.05;
          moveVz = (tangZ * 1.15 + dirZ * radial) * baseSpd * 1.05;
        } else if (pattern === 'charge_lunge') {
          if (e.patternPhase === 'windup') {
            moveVx = -dirX * baseSpd * 0.42;
            moveVz = -dirZ * baseSpd * 0.42;
            if (e.patternTimer <= 0) {
              e.patternPhase = 'charge';
              e.patternTimer = 2.8;
              e.dashDirX = dirX;
              e.dashDirZ = dirZ;
              e.dashTimer = 0.48;
              state.events.push({ type: 'bossDash', name: e.name, x: e.x, z: e.z });
            }
          } else {
            moveVx = dirX * baseSpd * 0.85;
            moveVz = dirZ * baseSpd * 0.85;
            if (e.patternTimer <= 0 && dist <= 13.5) {
              e.patternPhase = 'windup';
              e.patternTimer = 0.72;
            }
          }
        } else if (pattern === 'strafe_hop') {
          const weave = Math.sin(state.elapsedSec * 3.2 + e.uid) * 1.15;
          const tangX = -dirZ * weave;
          const tangZ = dirX * weave;
          const rad = dist > 5.0 ? 0.82 : dist < 2.6 ? -0.45 : 0.2;
          moveVx = (dirX * rad + tangX * 0.88) * baseSpd * 1.02;
          moveVz = (dirZ * rad + tangZ * 0.88) * baseSpd * 1.02;
          if (e.patternTimer <= 0 && dist <= 12.0) {
            e.patternTimer = 3.6;
            e.jumpStartX = e.x;
            e.jumpStartZ = e.z;
            e.jumpTargetX = wrapCoord(state.player.x + dirX * 1.2, half);
            e.jumpTargetZ = wrapCoord(state.player.z + dirZ * 1.2, half);
            e.jumpDuration = 0.62;
            e.jumpTimer = 0.62;
            state.events.push({ type: 'bossJump', name: e.name, x: e.x, z: e.z });
          }
        } else {
          // relentless_march: steady menacing advance with brief flanking sway
          const sway = Math.sin(state.elapsedSec * 1.6 + e.uid) * 0.28;
          if (dist > e.range * 0.78) {
            moveVx = (dirX - dirZ * sway) * baseSpd;
            moveVz = (dirZ + dirX * sway) * baseSpd;
          }
        }
      }

      if (moveVx !== 0 || moveVz !== 0) {
        e.x = wrapCoord(e.x + moveVx * dt, half);
        e.z = wrapCoord(e.z + moveVz * dt, half);
        e.vx = moveVx;
        e.vz = moveVz;
      } else {
        e.vx = 0;
        e.vz = 0;
      }

      // Boss Slam, Barrage & Hard Mode Signature Mechanics (Dash, Jump, Reflective Shield)
      if (e.isBoss) {
        e.slamTimer = Math.max(0, e.slamTimer - dt);
        if (e.slamTimer <= 0 && dist <= 16.0) {
          const baseCd = Math.max(2.6, (ENEMY_TYPES[e.typeId]?.slamCooldown || 4.0) - zTier * 0.16);
          e.slamTimer = e.isHardMode ? Math.max(2.2, baseCd * 0.82) : baseCd;
          if (e.isHardMode) {
            const slot = (e.hardMechanicIndex || 0) % 5;
            e.hardMechanicIndex = (e.hardMechanicIndex || 0) + 1;
            if (slot === 0) {
              e.telegraphKind = 'boss_dash';
              e.telegraphTimer = 0.56;
              e.dashDirX = dirX;
              e.dashDirZ = dirZ;
            } else if (slot === 1) {
              e.telegraphKind = 'boss_barrage';
              e.telegraphTimer = 0.52;
            } else if (slot === 2) {
              e.telegraphKind = 'boss_jump';
              e.telegraphTimer = 0.52;
              e.telegraphTargetX = state.player.x;
              e.telegraphTargetZ = state.player.z;
            } else if (slot === 3 && e.shieldCooldown <= 0) {
              e.telegraphKind = 'boss_shield';
              e.telegraphTimer = 0.45;
            } else {
              e.telegraphKind = 'boss_slam';
              e.telegraphTimer = e.telegraphSec || 0.78;
              e.telegraphTargetX = state.player.x;
              e.telegraphTargetZ = state.player.z;
            }
          } else {
            if (rngFn() < 0.52 || dist > 6.8) {
              e.telegraphKind = 'boss_barrage';
              e.telegraphTimer = 0.55;
            } else {
              e.telegraphKind = 'boss_slam';
              e.telegraphTimer = e.telegraphSec || 0.85;
              e.telegraphTargetX = state.player.x;
              e.telegraphTargetZ = state.player.z;
            }
          }
          state.events.push({ type: 'bossTelegraph', kind: e.telegraphKind, x: e.x, z: e.z });
          continue;
        }
      }

      // Regular Enemy Attacks (slightly wider token pool at higher zones for thrilling bullet-hell!)
      const maxAttackers = zTier >= 4 ? 7 : zTier >= 3 ? 6 : 5;
      if (e.atkCooldown <= 0 && activeCrowdAttackers < maxAttackers) {
        if ((e.policy === 'kiter' || e.policy === 'turret') && dist <= e.range + 4.5) {
          activeCrowdAttackers += 1;
          e.atkCooldown = Math.max(1.15, e.attackInterval - zTier * 0.12);
          e.telegraphKind = 'ranged_shot';
          e.telegraphTimer = e.telegraphSec || 0.42;
        } else if (e.policy === 'charger' && dist <= e.range + 1.0 && dist >= 2.1) {
          activeCrowdAttackers += 1;
          e.atkCooldown = e.attackInterval;
          e.telegraphKind = 'charge';
          e.telegraphTimer = e.telegraphSec || 0.62;
          e.chargeDirX = dirX;
          e.chargeDirZ = dirZ;
        } else if (dist <= e.range + state.player.radius) {
          activeCrowdAttackers += 1;
          e.atkCooldown = e.attackInterval;
          e.attackAnimTimer = 0.34;
          state.aoeEffects.push({
            kind: 'enemy_melee',
            x: e.x,
            z: e.z,
            radius: e.radius + 1.25,
            angle: Math.atan2(dirX, dirZ),
            halfAngle: 0.85,
            color: (ENEMY_TYPES[e.typeId] && ENEMY_TYPES[e.typeId].meleeColor) || (e.typeId === 'motobug' ? '#ef4444' : '#f97316'),
            timer: 0.24,
            maxTimer: 0.24,
          });
          applyPlayerDamage(state, e.dmg, stats, rngFn);
        }
      }
    }

    // 5. Step Enemy Projectiles (despawn permanently when leaving screen, record trails, apply frost slow!)
    for (let i = state.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = state.enemyProjectiles[i];
      ep.life -= dt;
      if (ep.hasTrail) {
        if (!Array.isArray(ep.trail)) ep.trail = [];
        ep.trail.push({ x: ep.x, z: ep.z });
        if (ep.trail.length > 7) ep.trail.shift();
      }
      ep.x = wrapCoord(ep.x + ep.vx * dt, half);
      ep.z = wrapCoord(ep.z + ep.vz * dt, half);
      if (
        ep.life <= 0 ||
        ep.exitedScreen ||
        isOutsideProjBounds(ep.x, ep.z, state.player.x, state.player.z, half, projBounds)
      ) {
        state.enemyProjectiles.splice(i, 1);
        continue;
      }
      if (wrapDistance(ep.x, ep.z, state.player.x, state.player.z, half) <= state.player.radius + (ep.radius || 0.36)) {
        const dealt = applyPlayerDamage(state, ep.dmg, stats, rngFn);
        if (dealt > 0 && ep.slowSec > 0) {
          state.player.slowTimer = Math.max(state.player.slowTimer || 0, ep.slowSec);
          state.events.push({ type: 'playerSlowed', duration: ep.slowSec });
        }
        state.enemyProjectiles.splice(i, 1);
      }
    }

    // 6. Pickups Magnet & Collection (toroidal!)
    for (let i = state.layout.pickups.length - 1; i >= 0; i--) {
      const pk = state.layout.pickups[i];
      if (pk.collected) {
        state.layout.pickups.splice(i, 1);
        continue;
      }
      const dx = wrapDelta(state.player.x, pk.x, half);
      const dz = wrapDelta(state.player.z, pk.z, half);
      const d = Math.hypot(dx, dz) || 0.001;
      if (d <= stats.magnetRadius) {
        const pull = Math.min(d, 10.5 * dt);
        pk.x = wrapCoord(pk.x + (dx / d) * pull, half);
        pk.z = wrapCoord(pk.z + (dz / d) * pull, half);
      }
      if (d <= 1.0) {
        pk.collected = true;
        if (pk.kind === 'ring') {
          const val = 1; // Every ring gives strictly 1!
          state.ringsHeld = (state.ringsHeld || 0) + val;
          state.ringsCollected += val;
          state.meta.totalRings = (state.meta.totalRings || 0) + val;
          const healAmt = Math.max(1, Math.round(state.player.maxHp * RING_HEAL_RATIO * (stats.ringHealMult || 1)));
          const beforeHp = state.player.hp;
          state.player.hp = Math.min(state.player.maxHp, state.player.hp + healAmt);
          const gainedHp = Math.round(state.player.hp - beforeHp);
          const lvlRes = awardHeroXpPure(state.meta, state.heroId, 12);
          state.heroLevel = lvlRes.level;
          state.heroXp = lvlRes.xp;
          state.heroXpToNext = lvlRes.xpToNext;
          state.events.push({ type: 'pickupRing', value: val, healAmt: gainedHp, x: pk.x, z: pk.z });
          if (gainedHp > 0) {
            state.events.push({ type: 'heal', amount: gainedHp, x: state.player.x, z: state.player.z, fromRing: true });
          }
        } else if (pk.kind === 'potion_frenzy') {
          state.frenzyTimer = Math.max(state.frenzyTimer, 10.0);
          state.events.push({ type: 'pickupPotion', kind: 'frenzy', x: pk.x, z: pk.z });
        } else if (pk.kind === 'potion_power') {
          state.powerPotionTimer = Math.max(state.powerPotionTimer, 12.0);
          state.events.push({ type: 'pickupPotion', kind: 'power', x: pk.x, z: pk.z });
        }
        state.layout.pickups.splice(i, 1);
      }
    }

    // 6b. Chaos Emerald Pickups (Sonic ONLY while not Super Sonic!)
    if (state.heroId === 'sonic' && state.superSonicTimer <= 0 && state.chaosEmeraldPickups) {
      for (let i = state.chaosEmeraldPickups.length - 1; i >= 0; i--) {
        const em = state.chaosEmeraldPickups[i];
        if (em.collected) {
          state.chaosEmeraldPickups.splice(i, 1);
          continue;
        }
        const dx = wrapDelta(state.player.x, em.x, half);
        const dz = wrapDelta(state.player.z, em.z, half);
        const d = Math.hypot(dx, dz) || 0.001;
        if (d <= 3.8) {
          const pull = Math.min(d, 11.5 * dt);
          em.x = wrapCoord(em.x + (dx / d) * pull, half);
          em.z = wrapCoord(em.z + (dz / d) * pull, half);
        }
        if (d <= 1.35) {
          em.collected = true;
          state.chaosEmeraldPickups.splice(i, 1);
          if (!Array.isArray(state.collectedEmeraldIds)) state.collectedEmeraldIds = [];
          if (em.emeraldId && !state.collectedEmeraldIds.includes(em.emeraldId)) {
            state.collectedEmeraldIds.push(em.emeraldId);
          }
          state.chaosEmeraldsCollected = state.collectedEmeraldIds.length;
          state.events.push({
            type: 'emeraldPickup',
            count: state.chaosEmeraldsCollected,
            name: em.name,
            emeraldId: em.emeraldId,
            colorHex: em.colorHex,
            x: em.x,
            z: em.z,
          });
          if (state.chaosEmeraldsCollected >= 7) {
            state.superSonicTimer = SUPER_SONIC_DURATION;
            state.chaosEmeraldPickups = [];
            state.collectedEmeraldIds = [];
            state.emeraldRadarActive = false;
            state.emeraldRadarModalTimer = 0;
            state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.55);
            state.events.push({
              type: 'superSonicStart',
              duration: SUPER_SONIC_DURATION,
              x: state.player.x,
              z: state.player.z,
            });
            break;
          }
        }
      }
    }

    // 7. Enter Exit Portal after Zone Boss is defeated!
    if (state.layout.portalUnlocked) {
      const pPos = state.layout.portalPos;
      if (wrapDistance(state.player.x, state.player.z, pPos.x, pPos.z, half) <= 2.1) {
        advanceToNextFloorPure(state);
      }
    }

    return state;
  }

  return {
    META_STORAGE_KEY,
    CELL_SIZE,
    ARENA_HALF_SIZE,
    MAX_HERO_LEVEL,
    SUPER_SONIC_DURATION,
    ULTIMATE_DURATION,
    DEATH_ANIM_DURATION,
    CHAO_GUARDIAN_INTERVAL,
    CHAO_GUARDIAN_POPUP_SEC,
    DEFAULT_ULT_COOLDOWN,
    PORTAL_SPAWN_DELAY_SEC,
    RING_HEAL_RATIO,
    RING_SCATTER_INVULN_SEC,
    CONTACT_DAMAGE_COOLDOWN_SEC,
    BOSSES_PER_ZONE,
    KILLS_BETWEEN_BOSSES,
    ENDLESS_ZONE_NUM,
    ENDLESS_THEME_ROTATE_SEC,
    CHAOS_EMERALD_COLORS,
    HERO_ULTIMATES,
    DEFAULT_HEAL_COOLDOWN,
    ENRAGE_START_SEC,
    ENRAGE_INTERVAL_SEC,
    RECOMMENDED_LEVELS,
    HEROES,
    ZONES,
    ENEMY_TYPES,
    UPGRADES,
    RARITIES,
    wrapCoord,
    wrapDelta,
    wrapDistance,
    angleDiffRad,
    getBossKillThresholdPure,
    getEndlessEnemyZone,
    getEndlessWaveScaling,
    getProjectileSpeedMultForZone,
    getHeroById,
    getHeroUltimateDef,
    getRecommendedLevelForZone,
    getLevelHpMult,
    getLevelDmgMult,
    xpRequiredForLevel,
    createDefaultMetaSave,
    normalizeMetaSave,
    loadMetaSavePure,
    saveMetaSavePure,
    awardHeroXpPure,
    getZoneAndTierForStartIndex,
    getMaxUnlockedStartZonePure,
    getHeroEffectiveStatsPure,
    spawnChaosEmeraldsPure,
    generateFloorLayoutPure,
    isWalkablePointPure,
    clampToWalkablePure,
    rollUpgradeChoicesPure,
    applyUpgradeChoicePure,
    syncCompanionsPure,
    createRunStatePure,
    triggerUltimatePure,
    triggerHealSkillPure,
    computeDamageVsEnemy,
    advanceToNextFloorPure,
    stepGauntletPure,
  };
});

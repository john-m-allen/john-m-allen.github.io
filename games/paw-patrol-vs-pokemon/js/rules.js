// Pure game rules, combat triangle, 40-wave + endless simulation, and save persistence for Paw Patrol vs Pokémon
// Works both in browser (<script>) and in Node unit tests (via globalThis / module.exports).
(function (root) {
  const SAVE_KEY = 'paw_vs_pokemon_save_v1';
  const MODEL_CACHE_NAME = 'paw-vs-pokemon-models-v1';

  const GRID_COLS = 5;
  const GRID_ROWS = 6;
  const BUILD_DURATION_SEC = 60;
  const MAX_STORY_WAVES = 40;
  const ENDLESS_WAVE_NUM = 41;
  const STARTING_GOLD = 72;
  const INTEREST_RATE = 0.10;
  const TARGETING_MODES = ['nearest', 'first', 'strongest', 'weakest'];
  const TARGETING_MODE_LABELS = {
    nearest: 'Nearest',
    first: 'First',
    strongest: 'Strongest',
    weakest: 'Weakest',
  };
  const ENRAGE_INTERVAL_SEC = 30;
  const ENRAGE_DPS_GROWTH = 1.10; // Exponential +10% compounding every 30s
  const SHINY_CHANCE = 0.01; // 1/100 random shiny spawn rarity per spawn
  const POKEMON_SIZE_MULT = 1.95; // +30% base boost then +50% additional boost (1.30 * 1.50)
  const ENEMY_HP_DIFFICULTY_MULT = 1.30;
  const SPAWN_GOLD_MULT = 0.25;
  const SPAWN_PORTAL_Z = -12.6;
  const RYDER_Z = 9.4;
  const RYDER_ENGAGE_Z = 6.9;
  const SKYE_HEAL_RADIUS = 2.94; // 30% reduced from 4.2
  const MEGA_BLASTOISE_EQ_RADIUS = Number((SKYE_HEAL_RADIUS * 1.5).toFixed(2)); // +50% enlarged Earthquake radius (4.41)
  const LANE_X_BOUND = 6.5;

  // Triangle advantages: Warrior > Ranger > Mage > Warrior
  const TRIANGLE = {
    warrior: { id: 'warrior', label: 'Warrior', icon: 'warrior', beats: 'ranger', weakTo: 'mage', color: '#ef4444', badgeBg: '#fee2e2' },
    ranger: { id: 'ranger', label: 'Ranger', icon: 'ranger', beats: 'mage', weakTo: 'warrior', color: '#16a34a', badgeBg: '#dcfce7' },
    mage: { id: 'mage', label: 'Mage', icon: 'mage', beats: 'warrior', weakTo: 'ranger', color: '#7c3aed', badgeBg: '#ede9fe' },
  };

  const TRIANGLE_STRONG_MULT = Number((1 + 0.38 * 1.35).toFixed(2)); // +35% triangle bonus (+38% -> +51%)
  const TRIANGLE_WEAK_MULT = 0.76;

  function getTriangleMultiplierPure(attackerClass, defenderClass) {
    const atk = TRIANGLE[attackerClass];
    if (!atk || !TRIANGLE[defenderClass]) return 1.0;
    if (atk.beats === defenderClass) return TRIANGLE_STRONG_MULT;
    if (atk.weakTo === defenderClass) return TRIANGLE_WEAK_MULT;
    return 1.0;
  }

  // All 14 purchasable Paw Patrol & Helper models from paw-patrol-adventure & pup-treat-factory.
  // Ryder (ryder_from_paw_patrol.glb) is the King guarding the base!
  // Balanced class distribution: 4 Warriors, 5 Rangers, 5 Mages.
  // Pups are stronger and pricier than Helpers; Marshall is the strongest and most expensive unit.
  const DEFENDER_UNITS = [
    // --- HELPERS (Tier 1 & 2, 15g - 88g) ---
    {
      id: 'cali',
      name: 'Cali',
      shortName: 'Cali',
      tier: 'helper',
      combatClass: 'mage',
      icon: 'mage',
      roleLabel: 'Spark Kitty',
      cost: 15,
      hp: 33,
      atk: 13,
      attackInterval: 1.02,
      range: 4.1,
      splashRadius: 0,
      moveSpeed: 2.5,
      scale: 0.76,
      modelUrl: "/models/paw-patrol/cali_katies_kitty.glb",
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'quadruped',
      projectileColor: '#c084fc',
      projectileKind: 'magic',
      colorPrimary: '#a855f7',
      skillDesc: null,
    },
    {
      id: 'mandy',
      name: 'Mandy',
      shortName: 'Mandy',
      tier: 'helper',
      combatClass: 'ranger',
      icon: 'ranger',
      roleLabel: 'Coconut Tosser',
      cost: 22,
      hp: 38,
      atk: 19,
      attackInterval: 0.92,
      range: 4.7,
      splashRadius: 0,
      moveSpeed: 2.6,
      scale: 0.80,
      modelUrl: "/models/paw-patrol/monkey.glb",
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'quadruped',
      projectileColor: '#a16207',
      projectileKind: 'arrow',
      colorPrimary: '#b45309',
      skillDesc: null,
    },
    {
      id: 'robo_dog',
      name: 'Robo-Dog',
      shortName: 'Robo',
      tier: 'helper',
      combatClass: 'warrior',
      icon: 'warrior',
      roleLabel: 'Mech Guard',
      cost: 28,
      hp: 102,
      atk: 17,
      attackInterval: 1.0,
      range: 1.95,
      splashRadius: 0,
      moveSpeed: 3.0,
      scale: 0.88,
      modelUrl: "/models/paw-patrol/robo_dog.glb",
      modelFacingYaw: 0,
      walkKind: 'quadruped',
      projectileColor: '#94a3b8',
      projectileKind: 'melee',
      colorPrimary: '#64748b',
      skillDesc: null,
    },
    {
      id: 'carlos',
      name: 'Carlos',
      shortName: 'Carlos',
      tier: 'helper',
      combatClass: 'ranger',
      icon: 'ranger',
      roleLabel: 'Vine Slinger',
      cost: 38,
      hp: 56,
      atk: 25,
      attackInterval: 0.90,
      range: 9.8, // 2x normal attack range
      splashRadius: 0,
      moveSpeed: 2.55,
      scale: 1.12,
      modelUrl: "/models/paw-patrol/carlos_paw_patrol.glb",
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      projectileColor: '#22c55e',
      projectileKind: 'arrow',
      colorPrimary: '#16a34a',
      skillDesc: 'Attacks from 2x farther away.',
    },
    {
      id: 'katie',
      name: 'Katie',
      shortName: 'Katie',
      tier: 'helper',
      combatClass: 'mage',
      icon: 'mage',
      roleLabel: 'Star Healer-Mage',
      cost: 48,
      hp: 54,
      atk: 31,
      attackInterval: 1.02,
      range: 4.3,
      splashRadius: 0,
      moveSpeed: 2.4,
      scale: 1.12,
      modelUrl: "/models/paw-patrol/katie.glb",
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      projectileColor: '#f472b6',
      projectileKind: 'magic',
      colorPrimary: '#ec4899',
      skillDesc: 'Slows hit enemies attack speed by 30%.',
    },
    {
      id: 'captain_turbot',
      name: "Cap'n Turbot",
      shortName: 'Turbot',
      tier: 'helper',
      combatClass: 'warrior',
      icon: 'warrior',
      roleLabel: 'Anchor Tank',
      cost: 60,
      hp: 184,
      atk: 28,
      attackInterval: 1.10,
      range: 2.05,
      splashRadius: 0,
      moveSpeed: 2.6,
      scale: 1.16,
      modelUrl: "/models/paw-patrol/captain_turbot.glb",
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'humanoid',
      armDropRad: 1.24,
      projectileColor: '#0284c7',
      projectileKind: 'melee',
      colorPrimary: '#0284c7',
      skillDesc: 'Dodges every 3rd attack.',
    },
    {
      id: 'princess',
      name: 'Princess',
      shortName: 'Princess',
      tier: 'helper',
      combatClass: 'ranger',
      icon: 'ranger',
      roleLabel: 'Royal Marksman',
      cost: 74,
      hp: 78,
      atk: 42,
      attackInterval: 0.86,
      range: 5.2,
      splashRadius: 0,
      moveSpeed: 2.5,
      scale: 1.10,
      modelUrl: "/models/paw-patrol/princess_of_barkingburg.glb",
      modelFacingYaw: -Math.PI * 0.5,
      walkKind: 'humanoid',
      armDropRad: 0.88,
      projectileColor: '#facc15',
      projectileKind: 'arrow',
      colorPrimary: '#db2777',
      skillDesc: 'Every 5s boosts costliest unbuffed ally +30% speed for 5s.',
    },
    {
      id: 'humdinger',
      name: 'Humdinger',
      shortName: 'Mayor H',
      tier: 'helper',
      combatClass: 'mage',
      icon: 'mage',
      roleLabel: 'Storm Top-Hat',
      cost: 88,
      hp: 82,
      atk: 54,
      attackInterval: 1.05,
      range: 4.5,
      splashRadius: 0,
      moveSpeed: 2.4,
      scale: 1.16,
      modelUrl: "/models/paw-patrol/humdinger_paw_patrol_movie.glb",
      modelFacingYaw: 0,
      walkKind: 'humanoid',
      projectileColor: '#a855f7',
      projectileKind: 'magic',
      colorPrimary: '#7e22ce',
      skillDesc: 'Drops 1 active 5s acid pool at a time (non-stacking damage/sec).',
    },

    // --- PAW PATROL PUPS (Hero Tier, stronger & costlier, 115g - 320g) ---
    {
      id: 'zuma',
      name: 'Zuma',
      shortName: 'Zuma',
      tier: 'pup',
      combatClass: 'warrior',
      icon: 'warrior',
      roleLabel: 'Wave Tank',
      cost: 115,
      hp: 344,
      atk: 54,
      attackInterval: 0.92,
      range: 2.15,
      splashRadius: 0,
      moveSpeed: 3.3,
      scale: 1.12,
      modelUrl: "/models/paw-patrol/zuma.glb",
      modelFacingYaw: 0,
      walkKind: 'pup',
      projectileColor: '#38bdf8',
      projectileKind: 'melee',
      colorPrimary: '#f97316',
      reflectRatio: 0.75,
      mighty: {
        name: 'Mighty Zuma',
        roleLabel: 'Super Wave Guardian',
        hp: 1290,
        atk: 81,
        attackInterval: 0.84,
        range: 2.35,
        splashRadius: 0,
        moveSpeed: 3.55,
        reflectRatio: 1.125,
        fixedCost: 306,
        abilityPremium: 1.08,
        modelUrl: '/models/paw-patrol/might_zuma.glb',
        scale: 1.24,
        projectileColor: '#38bdf8',
        projectileKind: 'melee',
        skillDesc: 'Mighty Form: Huge HP boost & reflects 112.5% of damage taken!',
      },
      skillDesc: 'Reflects 75% of damage taken.',
    },
    {
      id: 'rocky',
      name: 'Rocky',
      shortName: 'Rocky',
      tier: 'pup',
      combatClass: 'ranger',
      icon: 'ranger',
      roleLabel: 'Tool Launcher',
      cost: 138,
      hp: 160,
      atk: 84,
      attackInterval: 0.80,
      range: 5.5,
      splashRadius: 0,
      moveSpeed: 2.75,
      scale: 1.10,
      modelUrl: "/models/paw-patrol/rocky.glb",
      modelFacingYaw: 0,
      walkKind: 'pup',
      projectileColor: '#4ade80',
      projectileKind: 'arrow',
      colorPrimary: '#22c55e',
      bounceCount: 2,
      mighty: {
        name: 'Mighty Rocky',
        roleLabel: 'Moto Energy Blaster',
        hp: 240,
        atk: 252,
        attackInterval: 0.74,
        range: 6.1,
        splashRadius: 0,
        moveSpeed: 3.1,
        bounceCount: 4,
        fixedCost: 376,
        abilityPremium: 1.12,
        modelUrl: '/models/paw-patrol/rocky_moto.glb',
        scale: 1.22,
        projectileColor: '#22c55e',
        projectileKind: 'arrow',
        skillDesc: 'Mighty Form: Attacks bounce to 4 extra enemies with higher arc power!',
      },
      skillDesc: 'Attacks bounce to 2 extra enemies.',
    },
    {
      id: 'skye',
      name: 'Skye',
      shortName: 'Skye',
      tier: 'pup',
      combatClass: 'mage',
      icon: 'mage',
      roleLabel: 'Sky Storm Mage',
      cost: 168,
      hp: 144,
      atk: 90,
      attackInterval: 0.90,
      range: 4.7,
      splashRadius: 0,
      moveSpeed: 2.85,
      scale: 1.05,
      modelUrl: "/models/paw-patrol/skye.glb",
      modelFacingYaw: 0,
      walkKind: 'pup',
      projectileColor: '#f472b6',
      projectileKind: 'magic',
      colorPrimary: '#ec4899',
      healRadius: SKYE_HEAL_RADIUS,
      healPct: 0.05,
      mighty: {
        name: 'Mighty Skye',
        roleLabel: 'Whirlwind Healer',
        hp: 216,
        atk: 135,
        attackInterval: 0.82,
        range: 5.3,
        splashRadius: 0,
        moveSpeed: 3.25,
        healRadius: Number((SKYE_HEAL_RADIUS * 1.45).toFixed(2)),
        healPct: 0.09,
        abilityPremium: 1.15,
        modelUrl: '/models/paw-patrol/might_skye.glb',
        scale: 1.18,
        projectileColor: '#f472b6',
        projectileKind: 'magic',
        skillDesc: 'Mighty Form: Huge heal aura heals nearby allies 9% HP per second (non-stacking)!',
      },
      skillDesc: 'Heals nearby units 5% HP per second (non-stacking).',
    },
    {
      id: 'rubble',
      name: 'Rubble',
      shortName: 'Rubble',
      tier: 'pup',
      combatClass: 'warrior',
      icon: 'warrior',
      roleLabel: 'Bulldozer Tank',
      cost: 198,
      hp: 608,
      atk: 56,
      attackInterval: 0.98,
      range: 2.25,
      splashRadius: 0,
      moveSpeed: 3.1,
      scale: 1.22,
      modelUrl: "/models/paw-patrol/rubble.glb",
      modelFacingYaw: 0,
      walkKind: 'pup',
      projectileColor: '#facc15',
      projectileKind: 'melee',
      colorPrimary: '#eab308',
      damageTakenMult: 0.50,
      mighty: {
        name: 'Mighty Rubble',
        roleLabel: 'Wrecking Titan',
        hp: 730,
        atk: 120,
        attackInterval: 0.90,
        range: 2.55,
        splashRadius: 0,
        moveSpeed: 3.35,
        damageTakenMult: 0.35,
        fixedCost: 305,
        abilityPremium: 1.10,
        modelUrl: '/models/paw-patrol/might_rubble.glb',
        scale: 1.34,
        projectileColor: '#fde047',
        projectileKind: 'melee',
        skillDesc: 'Mighty Form: Takes 65% reduced damage!',
      },
      skillDesc: 'Takes 50% reduced damage.',
    },
    {
      id: 'chase',
      name: 'Chase',
      shortName: 'Chase',
      tier: 'pup',
      combatClass: 'ranger',
      icon: 'ranger',
      roleLabel: 'Net & Drone Sniper',
      cost: 235,
      hp: 224,
      atk: 83,
      attackInterval: 0.30, // 3x normal unit attack speed
      range: 5.8,
      splashRadius: 0,
      moveSpeed: 2.85,
      scale: 1.15,
      modelUrl: "/models/paw-patrol/chase.glb",
      modelFacingYaw: 0,
      walkKind: 'pup',
      projectileColor: '#38bdf8',
      projectileKind: 'arrow',
      colorPrimary: '#2563eb',
      mighty: {
        name: 'Mighty Chase',
        roleLabel: 'Super Sonic Laser',
        hp: 336,
        atk: 286,
        attackInterval: 0.21,
        range: 6.8,
        splashRadius: 0,
        moveSpeed: 3.45,
        fixedCost: 785,
        abilityPremium: 1.10,
        modelUrl: '/models/paw-patrol/chase__mighty.glb',
        scale: 1.26,
        projectileColor: '#38bdf8',
        projectileKind: 'laser',
        skillDesc: 'Mighty Form: Fires blazing sonic laser beams ~4.8x per second!',
      },
      skillDesc: 'Attacks 3x faster than normal units.',
    },
    {
      id: 'marshall',
      name: 'Marshall',
      shortName: 'Marshall',
      tier: 'pup',
      combatClass: 'mage',
      icon: 'mage',
      roleLabel: 'Supreme Fire-Cannon',
      cost: 320,
      hp: 432,
      atk: 165,
      attackInterval: 0.78,
      range: 5.0,
      splashRadius: 2.85,
      moveSpeed: 2.95,
      scale: 1.18,
      modelUrl: "/models/paw-patrol/marshall.glb",
      modelFacingYaw: 0,
      walkKind: 'pup',
      projectileColor: '#ef4444',
      projectileKind: 'magic',
      colorPrimary: '#ef4444',
      mighty: {
        name: 'Mighty Marshall',
        roleLabel: 'Inferno Nova Mage',
        hp: 648,
        atk: 620,
        attackInterval: 0.70,
        range: 5.6,
        splashRadius: 3.9,
        moveSpeed: 3.2,
        fixedCost: 900,
        abilityPremium: 1.12,
        modelUrl: '/models/paw-patrol/marshall_mighty.glb',
        scale: 1.30,
        projectileColor: '#fb923c',
        projectileKind: 'magic',
        skillDesc: 'Mighty Form: Massive fireball bursts hit a much wider AOE!',
      },
      skillDesc: 'Deals wide AOE splash damage.',
    },
  ];

  const DEFENDER_MAP = Object.fromEntries(DEFENDER_UNITS.map((u) => [u.id, u]));

  function getMightyUpgradeCostPure(unitId) {
    const unit = DEFENDER_MAP[unitId];
    if (!unit || !unit.mighty) return 0;
    const m = unit.mighty;
    if (typeof m.fixedCost === 'number' && m.fixedCost > 0) {
      return Math.round(m.fixedCost);
    }
    const baseMit = unit.damageTakenMult || (unit.id === 'rubble' ? 0.5 : 1.0);
    const mightyMit = m.damageTakenMult || baseMit;
    const baseEffHp = unit.hp / Math.max(0.05, baseMit);
    const mightyEffHp = m.hp / Math.max(0.05, mightyMit);
    const hpEffMult = mightyEffHp / Math.max(1, baseEffHp);
    const baseDps = unit.atk / Math.max(0.1, unit.attackInterval);
    const mightyDps = m.atk / Math.max(0.1, m.attackInterval);
    const dpsMult = mightyDps / Math.max(0.1, baseDps);
    const abilityPremium = m.abilityPremium || 1.1;
    return Math.round(unit.cost * hpEffMult * dpsMult * abilityPremium);
  }

  function getPlacementStatsPure(placementOrUnitId, forceMighty = false) {
    const isObj = placementOrUnitId && typeof placementOrUnitId === 'object';
    const unitId = isObj ? placementOrUnitId.unitId : placementOrUnitId;
    const isMighty = isObj ? Boolean(placementOrUnitId.isMighty) : Boolean(forceMighty);
    const unit = DEFENDER_MAP[unitId];
    if (!unit) return null;
    if (!isMighty || !unit.mighty) {
      return {
        ...unit,
        isMighty: false,
        reflectRatio: typeof unit.reflectRatio === 'number' ? unit.reflectRatio : (unit.id === 'zuma' ? 0.75 : 0),
        damageTakenMult: unit.damageTakenMult || (unit.id === 'rubble' ? 0.5 : 1.0),
        bounceCount: unit.bounceCount || (unit.id === 'rocky' ? 2 : 0),
        healRadius: unit.healRadius || (unit.id === 'skye' ? SKYE_HEAL_RADIUS : 0),
        healPct: unit.healPct || (unit.id === 'skye' ? 0.05 : 0),
      };
    }
    const stats = {
      ...unit,
      ...unit.mighty,
      id: unit.id,
      combatClass: unit.combatClass,
      tier: unit.tier,
      cost: unit.cost,
      isMighty: true,
    };
    delete stats.fixedCost;
    return stats;
  }

  function canUpgradeMightyPure(state, uid) {
    if (!state || state.status !== 'playing' || state.phase !== 'build') return { ok: false, reason: 'locked', cost: 0 };
    const pl = state.placements.find((p) => p.uid === uid);
    if (!pl) return { ok: false, reason: 'missing', cost: 0 };
    const unit = DEFENDER_MAP[pl.unitId];
    if (!unit || unit.tier !== 'pup' || !unit.mighty) return { ok: false, reason: 'not-pup', cost: 0 };
    if (pl.isMighty) return { ok: false, reason: 'already-mighty', cost: 0 };
    const cost = getMightyUpgradeCostPure(pl.unitId);
    if (state.gold < cost) return { ok: false, reason: 'insufficient-gold', cost };
    return { ok: true, cost, placement: pl };
  }

  function upgradePlacementToMightyPure(state, uid) {
    const check = canUpgradeMightyPure(state, uid);
    if (!check.ok) return { ok: false, reason: check.reason, cost: check.cost };
    const pl = check.placement;
    const unit = DEFENDER_MAP[pl.unitId];
    state.gold -= check.cost;
    pl.isMighty = true;
    pl.investedCost = (pl.investedCost || unit.cost) + check.cost;
    const stats = getPlacementStatsPure(pl);
    pl.maxHp = stats.hp;
    pl.hp = stats.hp;
    return { ok: true, cost: check.cost, placement: pl };
  }

  const RYDER_KING_CONFIG = {
    id: 'ryder',
    name: 'Ryder',
    roleLabel: 'Lookout King',
    icon: 'crest',
    modelUrl: "/models/paw-patrol/ryder_from_paw_patrol.glb",
    scale: 1.38,
    baseHp: 380,
    hpPerWave: 115,
    baseAtk: 26,
    atkPerWave: 8,
    attackInterval: 0.88,
    range: 4.3,
    splashRadius: 1.5,
  };

  const RYDER_UPGRADES = {
    regen: {
      key: 'regen',
      stateField: 'regenTier',
      name: 'King Regen',
      tiers: [
        { cost: 90, value: 0.02, label: '2% HP/s' },
        { cost: 190, value: 0.05, label: '5% HP/s' },
      ],
    },
    dmg: {
      key: 'dmg',
      stateField: 'dmgTier',
      name: 'Squad Power',
      tiers: [
        { cost: 140, value: 0.10, label: '+10% DMG' },
        { cost: 320, value: 0.25, label: '+25% DMG' },
      ],
    },
    killGold: {
      key: 'killGold',
      stateField: 'killGoldTier',
      name: 'Ryder KO Coins',
      tiers: [
        { cost: 70, value: 2, label: '+2g per KO (only when Ryder gets the KO)' },
        { cost: 165, value: 5, label: '+5g per KO (only when Ryder gets the KO)' },
      ],
    },
  };

  function ensureRyderUpgradesObj(state) {
    if (!state) return { regenTier: 0, dmgTier: 0, killGoldTier: 0 };
    if (!state.ryderUpgrades || typeof state.ryderUpgrades !== 'object') {
      state.ryderUpgrades = { regenTier: 0, dmgTier: 0, killGoldTier: 0 };
    }
    return state.ryderUpgrades;
  }

  function getRyderRegenRatePure(state) {
    const tier = state && state.ryderUpgrades ? (state.ryderUpgrades.regenTier || 0) : 0;
    if (tier >= 2) return 0.05;
    if (tier === 1) return 0.02;
    return 0;
  }

  function getTeamDamageMultPure(state) {
    const tier = state && state.ryderUpgrades ? (state.ryderUpgrades.dmgTier || 0) : 0;
    if (tier >= 2) return 1.25;
    if (tier === 1) return 1.10;
    return 1.0;
  }

  function getRyderKillGoldBonusPure(state) {
    const tier = state && state.ryderUpgrades ? (state.ryderUpgrades.killGoldTier || 0) : 0;
    if (tier >= 2) return 5;
    if (tier === 1) return 2;
    return 0;
  }

  function getRyderUpgradeNextPure(state, trackKey) {
    const cfg = RYDER_UPGRADES[trackKey];
    if (!cfg) return null;
    const u = state && state.ryderUpgrades ? state.ryderUpgrades : { regenTier: 0, dmgTier: 0, killGoldTier: 0 };
    const currentTier = Math.max(0, Math.min(2, Math.floor(u[cfg.stateField] || 0)));
    const maxed = currentTier >= 2;
    const nextSpec = maxed ? null : cfg.tiers[currentTier];
    const currentSpec = currentTier > 0 ? cfg.tiers[currentTier - 1] : null;
    return {
      trackKey,
      name: cfg.name,
      currentTier,
      maxTier: 2,
      maxed,
      cost: nextSpec ? nextSpec.cost : 0,
      nextValue: nextSpec ? nextSpec.value : (currentSpec ? currentSpec.value : 0),
      nextLabel: nextSpec ? nextSpec.label : (currentSpec ? currentSpec.label : ''),
      currentLabel: currentSpec ? currentSpec.label : '0',
    };
  }

  function canUpgradeRyderPure(state, trackKey) {
    if (!state || state.status !== 'playing' || state.phase !== 'build') {
      return { ok: false, reason: 'locked', cost: 0 };
    }
    const info = getRyderUpgradeNextPure(state, trackKey);
    if (!info) return { ok: false, reason: 'unknown-track', cost: 0 };
    if (info.maxed) return { ok: false, reason: 'maxed', cost: 0, ...info };
    if (state.gold < info.cost) return { ok: false, reason: 'insufficient-gold', cost: info.cost, ...info };
    return { ok: true, ...info };
  }

  function upgradeRyderPure(state, trackKey) {
    const check = canUpgradeRyderPure(state, trackKey);
    if (!check.ok) return { ok: false, reason: check.reason, cost: check.cost };
    const cfg = RYDER_UPGRADES[trackKey];
    const up = ensureRyderUpgradesObj(state);
    state.gold -= check.cost;
    const nextTier = check.currentTier + 1;
    up[cfg.stateField] = nextTier;
    return {
      ok: true,
      trackKey,
      cost: check.cost,
      newTier: nextTier,
      label: check.nextLabel,
    };
  }

  function getRyderMaxHpPure(wave) {
    const w = Math.max(1, Math.floor(wave || 1));
    return Math.round(RYDER_KING_CONFIG.baseHp + (w - 1) * RYDER_KING_CONFIG.hpPerWave);
  }

  function getRyderAtkPure(wave) {
    const w = Math.max(1, Math.floor(wave || 1));
    return Math.round(RYDER_KING_CONFIG.baseAtk + (w - 1) * RYDER_KING_CONFIG.atkPerWave);
  }

  function computeDefenderPowerScore(unit) {
    if (!unit) return 0;
    const dps = unit.atk / Math.max(0.2, unit.attackInterval);
    const splashBonus = unit.splashRadius > 0 ? 1 + Math.max(0.24, unit.splashRadius * 0.16) : 1.0;
    const rangeBonus = unit.range >= 5 ? 1.12 : 1.0;
    return unit.hp * 0.42 + dps * 14 * splashBonus * rangeBonus;
  }

  // Balanced Pokémon Enemy Archetypes across Combat Triangle Categories
  // stage: 1 = First Evolution (weakest), 2 = Middle/Max Evolution (strong), 3 = Legendary/Mythical (strongest), 4 = Mega Boss
  const POKEMON_CATALOG = [
    // --- WARRIORS (Stage 1) ---
    { speciesId: 'bulbasaur', name: 'Bulbasaur', stage: 1, combatClass: 'warrior', baseHp: 68, baseAtk: 6, interval: 1.15, range: 1.7, speed: 1.85, gold: 4, scale: 0.85 },
    { speciesId: 'totodile', name: 'Totodile', stage: 1, combatClass: 'warrior', baseHp: 72, baseAtk: 7, interval: 1.05, range: 1.7, speed: 1.95, gold: 4, scale: 0.85 },
    { speciesId: 'nacli', name: 'Nacli', stage: 1, combatClass: 'warrior', baseHp: 82, baseAtk: 6, interval: 1.2, range: 1.65, speed: 1.7, gold: 4, scale: 0.82 },
    { speciesId: 'corphish', name: 'Corphish', stage: 1, combatClass: 'warrior', baseHp: 74, baseAtk: 7, interval: 1.1, range: 1.7, speed: 1.9, gold: 4, scale: 0.84 },
    { speciesId: 'growlithe', name: 'Growlithe', stage: 1, combatClass: 'warrior', baseHp: 70, baseAtk: 8, interval: 1.0, range: 1.75, speed: 2.05, gold: 4, scale: 0.86 },
    { speciesId: 'snorunt', name: 'Snorunt', stage: 1, combatClass: 'warrior', baseHp: 76, baseAtk: 6, interval: 1.15, range: 1.7, speed: 1.85, gold: 4, scale: 0.84 },
    { speciesId: 'wooper', name: 'Wooper', stage: 1, combatClass: 'warrior', baseHp: 80, baseAtk: 6, interval: 1.15, range: 1.65, speed: 1.8, gold: 4, scale: 0.82 },
    { speciesId: 'caterpie', name: 'Caterpie', stage: 1, combatClass: 'warrior', baseHp: 62, baseAtk: 5, interval: 1.15, range: 1.65, speed: 1.9, gold: 3, scale: 0.8 },
    { speciesId: 'scyther', name: 'Scyther', stage: 1, combatClass: 'warrior', baseHp: 8, baseAtk: 7, interval: 0.34, range: 1.85, speed: 4.1, gold: 2, scale: 1.02, acidWeaknessMult: 3.0, modelUrl: '/models/pokemon/pokemon_sv_scyther.glb' },
    { speciesId: 'onix', name: 'Onix', stage: 1, combatClass: 'warrior', baseHp: 280, baseAtk: 21, interval: 1.2, range: 1.9, speed: 1.75, gold: 9, scale: 1.25 },

    // --- WARRIORS (Middle Evolutions) ---
    { speciesId: 'naclstack', name: 'Naclstack', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 260, baseAtk: 19, interval: 1.2, range: 1.8, speed: 1.7, gold: 8, scale: 1.05 },
    { speciesId: 'wartortle', name: 'Wartortle', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 245, baseAtk: 20, interval: 1.05, range: 1.85, speed: 1.9, gold: 8, scale: 1.05 },
    { speciesId: 'poliwhirl', name: 'Poliwhirl', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 255, baseAtk: 21, interval: 1.05, range: 1.85, speed: 1.9, gold: 8, scale: 1.05 },
    { speciesId: 'ivysaur', name: 'Ivysaur', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 285, baseAtk: 22, interval: 1.1, range: 1.9, speed: 1.8, gold: 9, scale: 1.1 },
    { speciesId: 'vigoroth', name: 'Vigoroth', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 310, baseAtk: 26, interval: 0.95, range: 1.9, speed: 2.0, gold: 10, scale: 1.12 },
    { speciesId: 'thwackey', name: 'Thwackey', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 290, baseAtk: 24, interval: 1.0, range: 1.9, speed: 1.95, gold: 9, scale: 1.08 },
    { speciesId: 'metapod', name: 'Metapod', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 360, baseAtk: 18, interval: 1.2, range: 1.8, speed: 1.65, gold: 8, scale: 1.04 },
    { speciesId: 'gloom', name: 'Gloom', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 270, baseAtk: 22, interval: 1.1, range: 1.85, speed: 1.8, gold: 9, scale: 1.04 },
    { speciesId: 'torracat', name: 'Torracat', stage: 2, isMiddleEvo: true, combatClass: 'warrior', baseHp: 325, baseAtk: 28, interval: 0.96, range: 1.9, speed: 2.0, gold: 10, scale: 1.12 },

    // --- WARRIORS (Max Evolutions & Pseudos) ---
    { speciesId: 'snorlax', name: 'Snorlax', stage: 2, combatClass: 'warrior', baseHp: 560, baseAtk: 34, interval: 1.25, range: 1.95, speed: 1.55, gold: 13, scale: 1.45 },
    { speciesId: 'machamp', name: 'Machamp', stage: 2, combatClass: 'warrior', baseHp: 840, baseAtk: 38, interval: 1.0, range: 1.95, speed: 1.85, gold: 12, scale: 1.28, isThirdEvo: true },
    { speciesId: 'tyranitar', name: 'Tyranitar', stage: 2, combatClass: 'warrior', baseHp: 1040, baseAtk: 42, interval: 1.15, range: 2.0, speed: 1.7, gold: 16, scale: 1.38, isThirdEvo: true, isPseudo: true },
    { speciesId: 'garganacl', name: 'Garganacl', stage: 2, combatClass: 'warrior', baseHp: 1020, baseAtk: 32, interval: 1.25, range: 1.95, speed: 1.6, gold: 13, scale: 1.35, isThirdEvo: true },
    { speciesId: 'steelix', name: 'Steelix', stage: 2, combatClass: 'warrior', baseHp: 540, baseAtk: 36, interval: 1.2, range: 2.05, speed: 1.65, gold: 14, scale: 1.42 },
    { speciesId: 'poliwrath', name: 'Poliwrath', stage: 2, combatClass: 'warrior', baseHp: 780, baseAtk: 32, interval: 1.05, range: 1.9, speed: 1.9, gold: 11, scale: 1.22, isThirdEvo: true },
    { speciesId: 'venusaur', name: 'Venusaur', stage: 2, combatClass: 'warrior', baseHp: 940, baseAtk: 34, interval: 1.15, range: 2.0, speed: 1.75, gold: 12, scale: 1.32, isThirdEvo: true },
    { speciesId: 'coalossal', name: 'Coalossal', stage: 2, combatClass: 'warrior', baseHp: 990, baseAtk: 36, interval: 1.2, range: 1.95, speed: 1.65, gold: 13, scale: 1.35, isThirdEvo: true },
    { speciesId: 'donphan', name: 'Donphan', stage: 2, combatClass: 'warrior', baseHp: 410, baseAtk: 31, interval: 1.1, range: 1.9, speed: 1.85, gold: 11, scale: 1.22 },
    { speciesId: 'kingambit', name: 'Kingambit', stage: 2, combatClass: 'warrior', baseHp: 920, baseAtk: 40, interval: 1.08, range: 2.0, speed: 1.8, gold: 13, scale: 1.28, isThirdEvo: true },
    { speciesId: 'great-tusk', name: 'Great Tusk', stage: 2, combatClass: 'warrior', baseHp: 530, baseAtk: 41, interval: 1.15, range: 2.0, speed: 1.75, gold: 14, scale: 1.36 },
    { speciesId: 'tangrowth', name: 'Tangrowth', stage: 2, combatClass: 'warrior', baseHp: 455, baseAtk: 33, interval: 1.18, range: 2.0, speed: 1.7, gold: 12, scale: 1.3 },
    { speciesId: 'vileplume', name: 'Vileplume', stage: 2, combatClass: 'warrior', baseHp: 660, baseAtk: 28, interval: 1.15, range: 1.9, speed: 1.75, gold: 10, scale: 1.15, isThirdEvo: true },
    { speciesId: 'arcanine', name: 'Arcanine', stage: 2, combatClass: 'warrior', baseHp: 440, baseAtk: 39, interval: 1.05, range: 1.95, speed: 1.95, gold: 12, scale: 1.3 },
    { speciesId: 'swampert', name: 'Swampert', stage: 2, combatClass: 'warrior', baseHp: 930, baseAtk: 37, interval: 1.12, range: 1.95, speed: 1.8, gold: 13, scale: 1.32, isThirdEvo: true },
    { speciesId: 'annihilape', name: 'Annihilape', stage: 2, combatClass: 'warrior', baseHp: 900, baseAtk: 44, interval: 1.0, range: 1.95, speed: 1.9, gold: 13, scale: 1.25, isThirdEvo: true },
    { speciesId: 'falinks', name: 'Falinks', stage: 2, combatClass: 'warrior', baseHp: 385, baseAtk: 34, interval: 1.08, range: 1.9, speed: 1.85, gold: 11, scale: 1.16 },
    { speciesId: 'granbull', name: 'Granbull', stage: 2, combatClass: 'warrior', baseHp: 640, baseAtk: 38, interval: 1.05, range: 1.95, speed: 1.85, gold: 12, scale: 1.2, isFairy: true },
    { speciesId: 'wigglytuff', name: 'Wigglytuff', stage: 2, combatClass: 'warrior', baseHp: 610, baseAtk: 38, interval: 0.98, range: 1.95, speed: 1.9, gold: 12, scale: 1.16, isFairy: true },

    // --- WARRIORS (Stage 3 Legendaries & Mythicals) ---
    { speciesId: 'melmetal', name: 'Melmetal', stage: 3, combatClass: 'warrior', baseHp: 4350, baseAtk: 74, interval: 1.15, range: 2.3, speed: 1.45, gold: 45, scale: 1.95, isLegendary: true },
    { speciesId: 'zygarde', name: 'Zygarde', stage: 3, combatClass: 'warrior', baseHp: 3750, baseAtk: 66, interval: 1.1, range: 2.2, speed: 1.65, gold: 35, scale: 1.6, isLegendary: true },
    { speciesId: 'koraidon', name: 'Koraidon', stage: 3, combatClass: 'warrior', baseHp: 3960, baseAtk: 72, interval: 1.05, range: 2.2, speed: 1.75, gold: 38, scale: 1.65, isLegendary: true },
    { speciesId: 'ting-lu', name: 'Ting-Lu', stage: 3, combatClass: 'warrior', baseHp: 4440, baseAtk: 70, interval: 1.18, range: 2.2, speed: 1.5, gold: 40, scale: 1.72, isLegendary: true },
    { speciesId: 'wo-chien', name: 'Wo-Chien', stage: 3, combatClass: 'warrior', baseHp: 4200, baseAtk: 68, interval: 1.15, range: 2.2, speed: 1.55, gold: 38, scale: 1.66, isLegendary: true },

    // --- RANGERS (Stage 1) ---
    { speciesId: 'rowlet', name: 'Rowlet', stage: 1, combatClass: 'ranger', baseHp: 50, baseAtk: 7, interval: 0.98, range: 4.5, speed: 2.05, gold: 4, scale: 0.8 },
    { speciesId: 'pikipek', name: 'Pikipek', stage: 1, combatClass: 'ranger', baseHp: 46, baseAtk: 7, interval: 0.94, range: 4.6, speed: 2.15, gold: 4, scale: 0.8 },
    { speciesId: 'spearow', name: 'Spearow', stage: 1, combatClass: 'ranger', baseHp: 52, baseAtk: 8, interval: 0.96, range: 4.5, speed: 2.1, gold: 4, scale: 0.82 },
    { speciesId: 'diglett', name: 'Diglett', stage: 1, combatClass: 'ranger', baseHp: 48, baseAtk: 8, interval: 1.0, range: 4.2, speed: 2.05, gold: 4, scale: 0.78 },
    { speciesId: 'weedle', name: 'Weedle', stage: 1, combatClass: 'ranger', baseHp: 44, baseAtk: 6, interval: 0.95, range: 4.0, speed: 2.05, gold: 3, scale: 0.78 },
    { speciesId: 'rattata', name: 'Rattata', stage: 1, combatClass: 'ranger', baseHp: 50, baseAtk: 7, interval: 0.92, range: 4.1, speed: 2.2, gold: 4, scale: 0.8 },
    { speciesId: 'sentret', name: 'Sentret', stage: 1, combatClass: 'ranger', baseHp: 54, baseAtk: 7, interval: 0.95, range: 4.2, speed: 2.1, gold: 4, scale: 0.82 },
    { speciesId: 'arrokuda', name: 'Arrokuda', stage: 1, combatClass: 'ranger', baseHp: 52, baseAtk: 9, interval: 0.90, range: 4.4, speed: 2.25, gold: 5, scale: 0.85 },

    // --- RANGERS (Middle Evolutions) ---
    { speciesId: 'trumbeak', name: 'Trumbeak', stage: 2, isMiddleEvo: true, combatClass: 'ranger', baseHp: 215, baseAtk: 24, interval: 0.90, range: 5.2, speed: 2.1, gold: 9, scale: 1.04 },
    { speciesId: 'golbat', name: 'Golbat', stage: 2, isMiddleEvo: true, combatClass: 'ranger', baseHp: 225, baseAtk: 25, interval: 0.88, range: 5.2, speed: 2.15, gold: 9, scale: 1.08 },
    { speciesId: 'kakuna', name: 'Kakuna', stage: 2, isMiddleEvo: true, combatClass: 'ranger', baseHp: 265, baseAtk: 22, interval: 0.94, range: 5.0, speed: 1.85, gold: 8, scale: 1.02 },
    { speciesId: 'raboot', name: 'Raboot', stage: 2, isMiddleEvo: true, combatClass: 'ranger', baseHp: 245, baseAtk: 29, interval: 0.84, range: 5.4, speed: 2.2, gold: 10, scale: 1.08 },
    { speciesId: 'drakloak', name: 'Drakloak', stage: 2, isMiddleEvo: true, combatClass: 'ranger', baseHp: 260, baseAtk: 31, interval: 0.85, range: 5.5, speed: 2.18, gold: 10, scale: 1.12 },

    // --- RANGERS (Max Evolutions & Pseudos) ---
    { speciesId: 'greninja', name: 'Greninja', stage: 2, combatClass: 'ranger', baseHp: 590, baseAtk: 42, interval: 0.82, range: 5.8, speed: 2.2, gold: 12, scale: 1.18, isThirdEvo: true },
    { speciesId: 'scizor', name: 'Scizor', stage: 2, combatClass: 'ranger', baseHp: 340, baseAtk: 40, interval: 0.88, range: 5.2, speed: 2.1, gold: 12, scale: 1.22 },
    { speciesId: 'tinkaton', name: 'Tinkaton', stage: 2, combatClass: 'ranger', baseHp: 650, baseAtk: 41, interval: 0.92, range: 5.5, speed: 2.05, gold: 12, scale: 1.12, isThirdEvo: true, isFairy: true },
    { speciesId: 'aerodactyl', name: 'Aerodactyl', stage: 2, combatClass: 'ranger', baseHp: 310, baseAtk: 39, interval: 0.88, range: 5.4, speed: 2.15, gold: 12, scale: 1.28 },
    { speciesId: 'toucannon', name: 'Toucannon', stage: 2, combatClass: 'ranger', baseHp: 570, baseAtk: 37, interval: 0.90, range: 5.6, speed: 2.0, gold: 11, scale: 1.16, isThirdEvo: true },
    { speciesId: 'fearow', name: 'Fearow', stage: 2, combatClass: 'ranger', baseHp: 230, baseAtk: 28, interval: 0.90, range: 5.2, speed: 2.15, gold: 9, scale: 1.15 },
    { speciesId: 'skarmory', name: 'Skarmory', stage: 2, combatClass: 'ranger', baseHp: 290, baseAtk: 29, interval: 0.92, range: 5.3, speed: 2.05, gold: 10, scale: 1.2 },
    { speciesId: 'lucario', name: 'Lucario', stage: 2, combatClass: 'ranger', baseHp: 315, baseAtk: 38, interval: 0.85, range: 5.5, speed: 2.15, gold: 12, scale: 1.16 },
    { speciesId: 'garchomp', name: 'Garchomp', stage: 2, combatClass: 'ranger', baseHp: 760, baseAtk: 46, interval: 0.86, range: 5.2, speed: 2.1, gold: 16, scale: 1.32, isThirdEvo: true, isPseudo: true },
    { speciesId: 'salamence', name: 'Salamence', stage: 2, combatClass: 'ranger', baseHp: 740, baseAtk: 45, interval: 0.88, range: 5.4, speed: 2.1, gold: 16, scale: 1.3, isThirdEvo: true, isPseudo: true },
    { speciesId: 'noivern', name: 'Noivern', stage: 2, combatClass: 'ranger', baseHp: 490, baseAtk: 40, interval: 0.85, range: 5.6, speed: 2.2, gold: 12, scale: 1.22 },
    { speciesId: 'feraligatr', name: 'Feraligatr', stage: 2, combatClass: 'ranger', baseHp: 690, baseAtk: 36, interval: 0.95, range: 4.8, speed: 1.95, gold: 12, scale: 1.24, isThirdEvo: true },
    { speciesId: 'metagross', name: 'Metagross', stage: 2, combatClass: 'ranger', baseHp: 840, baseAtk: 44, interval: 0.92, range: 5.2, speed: 1.9, gold: 16, scale: 1.32, isThirdEvo: true, isPseudo: true },
    { speciesId: 'ceruledge', name: 'Ceruledge', stage: 2, combatClass: 'ranger', baseHp: 560, baseAtk: 48, interval: 0.82, range: 5.2, speed: 2.15, gold: 14, scale: 1.22 },
    { speciesId: 'beedrill', name: 'Beedrill', stage: 2, combatClass: 'ranger', baseHp: 450, baseAtk: 36, interval: 0.80, range: 5.4, speed: 2.25, gold: 10, scale: 1.12, isThirdEvo: true },
    { speciesId: 'dugtrio', name: 'Dugtrio', stage: 2, combatClass: 'ranger', baseHp: 435, baseAtk: 36, interval: 0.86, range: 5.0, speed: 2.1, gold: 10, scale: 1.1 },
    { speciesId: 'lycanroc', name: 'Lycanroc', stage: 2, combatClass: 'ranger', baseHp: 480, baseAtk: 40, interval: 0.84, range: 5.3, speed: 2.2, gold: 11, scale: 1.14 },
    { speciesId: 'blaziken', name: 'Blaziken', stage: 2, combatClass: 'ranger', baseHp: 660, baseAtk: 45, interval: 0.84, range: 5.3, speed: 2.15, gold: 13, scale: 1.22, isThirdEvo: true },
    { speciesId: 'absol', name: 'Absol', stage: 2, combatClass: 'ranger', baseHp: 465, baseAtk: 41, interval: 0.82, range: 5.5, speed: 2.2, gold: 11, scale: 1.16 },
    { speciesId: 'mimikyu', name: 'Mimikyu', stage: 2, combatClass: 'ranger', baseHp: 580, baseAtk: 42, interval: 0.86, range: 5.3, speed: 2.15, gold: 12, scale: 1.08, isFairy: true },
    { speciesId: 'clefable', name: 'Clefable', stage: 2, combatClass: 'ranger', baseHp: 580, baseAtk: 40, interval: 0.96, range: 5.5, speed: 1.95, gold: 12, scale: 1.16, isFairy: true },
    { speciesId: 'gholdengo', name: 'Gholdengo', stage: 2, combatClass: 'ranger', baseHp: 720, baseAtk: 68, interval: 0.88, range: 5.5, speed: 2.15, gold: 18, scale: 1.32 },

    // --- RANGERS (Stage 3 Legendaries & Mythicals) ---
    { speciesId: 'rayquaza', name: 'Rayquaza', stage: 3, combatClass: 'ranger', baseHp: 5250, baseAtk: 96, interval: 0.92, range: 6.0, speed: 1.45, gold: 65, scale: 2.15, isLegendary: true },
    { speciesId: 'landorus', name: 'Landorus', stage: 3, combatClass: 'ranger', baseHp: 3150, baseAtk: 68, interval: 0.90, range: 5.8, speed: 1.8, gold: 34, scale: 1.55, isLegendary: true },
    { speciesId: 'chien-pao', name: 'Chien-Pao', stage: 3, combatClass: 'ranger', baseHp: 2940, baseAtk: 74, interval: 0.84, range: 5.4, speed: 1.95, gold: 34, scale: 1.5, isLegendary: true },
    { speciesId: 'zeraora', name: 'Zeraora', stage: 3, combatClass: 'ranger', baseHp: 3360, baseAtk: 76, interval: 0.82, range: 5.6, speed: 2.0, gold: 38, scale: 1.55, isLegendary: true },
    { speciesId: 'deoxys', name: 'Deoxys', stage: 3, combatClass: 'ranger', baseHp: 3250, baseAtk: 82, interval: 0.84, range: 5.8, speed: 2.0, gold: 40, scale: 1.56, isLegendary: true },
    { speciesId: 'marshadow', name: 'Marshadow', stage: 3, combatClass: 'ranger', baseHp: 3100, baseAtk: 78, interval: 0.80, range: 5.4, speed: 2.05, gold: 38, scale: 1.35, isLegendary: true },
    { speciesId: 'silvally', name: 'Silvally', stage: 3, combatClass: 'ranger', baseHp: 3450, baseAtk: 74, interval: 0.86, range: 5.6, speed: 1.9, gold: 38, scale: 1.6, isLegendary: true },
    { speciesId: 'miraidon', name: 'Miraidon', stage: 3, combatClass: 'ranger', baseHp: 3880, baseAtk: 80, interval: 0.88, range: 5.8, speed: 1.85, gold: 42, scale: 1.65, isLegendary: true },

    // --- MAGES (Stage 1) ---
    { speciesId: 'pikachu', name: 'Pikachu', stage: 1, combatClass: 'mage', baseHp: 48, baseAtk: 8, interval: 1.0, range: 4.8, speed: 2.1, gold: 4, scale: 0.84 },
    { speciesId: 'squirtle', name: 'Squirtle', stage: 1, combatClass: 'mage', baseHp: 56, baseAtk: 7, interval: 1.05, range: 4.6, speed: 1.95, gold: 4, scale: 0.84 },
    { speciesId: 'piplup', name: 'Piplup', stage: 1, combatClass: 'mage', baseHp: 54, baseAtk: 7, interval: 1.05, range: 4.6, speed: 1.95, gold: 4, scale: 0.82 },
    { speciesId: 'charmander', name: 'Charmander', stage: 1, combatClass: 'mage', baseHp: 52, baseAtk: 9, interval: 1.02, range: 4.7, speed: 2.0, gold: 4, scale: 0.84 },
    { speciesId: 'fuecoco', name: 'Fuecoco', stage: 1, combatClass: 'mage', baseHp: 58, baseAtk: 8, interval: 1.05, range: 4.5, speed: 1.9, gold: 4, scale: 0.84 },
    { speciesId: 'psyduck', name: 'Psyduck', stage: 1, combatClass: 'mage', baseHp: 60, baseAtk: 8, interval: 1.05, range: 4.6, speed: 1.95, gold: 4, scale: 0.86 },
    { speciesId: 'mudkip', name: 'Mudkip', stage: 1, combatClass: 'mage', baseHp: 58, baseAtk: 8, interval: 1.05, range: 4.6, speed: 1.95, gold: 4, scale: 0.82 },
    { speciesId: 'eevee', name: 'Eevee', stage: 1, combatClass: 'mage', baseHp: 56, baseAtk: 8, interval: 0.98, range: 4.5, speed: 2.1, gold: 4, scale: 0.84 },
    { speciesId: 'magnemite', name: 'Magnemite', stage: 1, combatClass: 'mage', baseHp: 115, baseAtk: 14, interval: 0.98, range: 5.0, speed: 2.0, gold: 6, scale: 0.92 },

    // --- MAGES (Middle Evolutions) ---
    { speciesId: 'electabuzz', name: 'Electabuzz', stage: 2, isMiddleEvo: true, combatClass: 'mage', baseHp: 220, baseAtk: 28, interval: 0.94, range: 5.4, speed: 2.0, gold: 9, scale: 1.14 },
    { speciesId: 'charmeleon', name: 'Charmeleon', stage: 2, isMiddleEvo: true, combatClass: 'mage', baseHp: 205, baseAtk: 27, interval: 0.96, range: 5.2, speed: 2.0, gold: 8, scale: 1.08 },
    { speciesId: 'braixen', name: 'Braixen', stage: 2, isMiddleEvo: true, combatClass: 'mage', baseHp: 220, baseAtk: 31, interval: 0.95, range: 5.5, speed: 2.0, gold: 9, scale: 1.1 },
    { speciesId: 'duosion', name: 'Duosion', stage: 2, isMiddleEvo: true, combatClass: 'mage', baseHp: 235, baseAtk: 32, interval: 0.96, range: 5.5, speed: 1.95, gold: 9, scale: 1.02 },
    { speciesId: 'crocalor', name: 'Crocalor', stage: 2, isMiddleEvo: true, combatClass: 'mage', baseHp: 260, baseAtk: 31, interval: 0.98, range: 5.3, speed: 1.9, gold: 9, scale: 1.12 },
    { speciesId: 'floette', name: 'Floette', stage: 2, isMiddleEvo: true, combatClass: 'mage', baseHp: 210, baseAtk: 29, interval: 0.94, range: 5.5, speed: 2.05, gold: 9, scale: 1.0, isFairy: true },

    // --- MAGES (Max Evolutions & Pseudos) ---
    { speciesId: 'charizard', name: 'Charizard', stage: 2, combatClass: 'mage', baseHp: 650, baseAtk: 48, interval: 0.95, range: 14.5, speed: 2.0, gold: 14, scale: 1.32, isThirdEvo: true },
    { speciesId: 'blastoise', name: 'Blastoise', stage: 2, combatClass: 'mage', baseHp: 790, baseAtk: 42, interval: 1.02, range: 5.6, speed: 1.85, gold: 13, scale: 1.3, isThirdEvo: true },
    { speciesId: 'gengar', name: 'Gengar', stage: 2, combatClass: 'mage', baseHp: 540, baseAtk: 46, interval: 0.90, range: 5.7, speed: 2.1, gold: 12, scale: 1.2, isThirdEvo: true },
    { speciesId: 'alakazam', name: 'Alakazam', stage: 2, combatClass: 'mage', baseHp: 510, baseAtk: 50, interval: 0.92, range: 6.0, speed: 2.05, gold: 12, scale: 1.2, isThirdEvo: true },
    { speciesId: 'gardevoir', name: 'Gardevoir', stage: 2, combatClass: 'mage', baseHp: 590, baseAtk: 46, interval: 0.94, range: 6.0, speed: 2.0, gold: 13, scale: 1.22, isThirdEvo: true, isFairy: true },
    { speciesId: 'raichu', name: 'Raichu', stage: 2, combatClass: 'mage', baseHp: 560, baseAtk: 44, interval: 0.88, range: 5.7, speed: 2.1, gold: 12, scale: 1.18, isThirdEvo: true },
    { speciesId: 'lapras', name: 'Lapras', stage: 2, combatClass: 'mage', baseHp: 410, baseAtk: 39, interval: 1.05, range: 5.5, speed: 1.8, gold: 13, scale: 1.32 },
    { speciesId: 'dragonite', name: 'Dragonite', stage: 2, combatClass: 'mage', baseHp: 770, baseAtk: 46, interval: 0.96, range: 5.6, speed: 2.0, gold: 16, scale: 1.34, isThirdEvo: true, isPseudo: true },
    { speciesId: 'gyarados', name: 'Gyarados', stage: 2, combatClass: 'mage', baseHp: 390, baseAtk: 45, interval: 1.0, range: 5.6, speed: 1.95, gold: 14, scale: 1.4 },
    { speciesId: 'jolteon', name: 'Jolteon', stage: 2, combatClass: 'mage', baseHp: 440, baseAtk: 40, interval: 0.86, range: 5.5, speed: 2.15, gold: 11, scale: 1.12 },
    { speciesId: 'ninetales', name: 'Ninetales', stage: 2, combatClass: 'mage', baseHp: 460, baseAtk: 42, interval: 0.94, range: 5.6, speed: 2.05, gold: 11, scale: 1.14 },
    { speciesId: 'espeon', name: 'Espeon', stage: 2, combatClass: 'mage', baseHp: 450, baseAtk: 44, interval: 0.92, range: 5.7, speed: 2.05, gold: 11, scale: 1.12 },
    { speciesId: 'reuniclus', name: 'Reuniclus', stage: 2, combatClass: 'mage', baseHp: 570, baseAtk: 37, interval: 1.02, range: 5.6, speed: 1.85, gold: 11, scale: 1.18, isThirdEvo: true },
    { speciesId: 'chimecho', name: 'Chimecho', stage: 2, combatClass: 'mage', baseHp: 445, baseAtk: 42, interval: 0.96, range: 5.8, speed: 2.0, gold: 11, scale: 1.1 },
    { speciesId: 'delphox', name: 'Delphox', stage: 2, combatClass: 'mage', baseHp: 590, baseAtk: 44, interval: 0.95, range: 5.9, speed: 1.98, gold: 12, scale: 1.2, isThirdEvo: true },
    { speciesId: 'vaporeon', name: 'Vaporeon', stage: 2, combatClass: 'mage', baseHp: 520, baseAtk: 42, interval: 0.98, range: 5.5, speed: 1.95, gold: 12, scale: 1.16 },
    { speciesId: 'sylveon', name: 'Sylveon', stage: 2, combatClass: 'mage', baseHp: 540, baseAtk: 44, interval: 0.94, range: 5.7, speed: 2.0, gold: 12, scale: 1.16, isFairy: true },

    // --- MAGES (Stage 3 Legendaries & Mythicals) ---
    { speciesId: 'zapdos', name: 'Zapdos', stage: 3, combatClass: 'mage', baseHp: 3360, baseAtk: 68, interval: 0.95, range: 5.9, speed: 1.65, gold: 34, scale: 1.7, isLegendary: true },
    { speciesId: 'mewtwo', name: 'Mewtwo', stage: 3, combatClass: 'mage', baseHp: 4800, baseAtk: 92, interval: 0.88, range: 6.2, speed: 1.75, gold: 48, scale: 1.72, isLegendary: true },
    { speciesId: 'articuno', name: 'Articuno', stage: 3, combatClass: 'mage', baseHp: 3540, baseAtk: 68, interval: 0.95, range: 6.0, speed: 1.7, gold: 36, scale: 1.7, isLegendary: true },
    { speciesId: 'moltres', name: 'Moltres', stage: 3, combatClass: 'mage', baseHp: 3660, baseAtk: 74, interval: 0.94, range: 6.0, speed: 1.7, gold: 36, scale: 1.72, isLegendary: true },
    { speciesId: 'lugia', name: 'Lugia', stage: 3, combatClass: 'mage', baseHp: 6200, baseAtk: 108, interval: 0.96, range: 12.4, speed: 1.55, gold: 52, scale: 1.92, isLegendary: true },
    { speciesId: 'ho-oh', name: 'Ho-Oh', stage: 3, combatClass: 'mage', baseHp: 4740, baseAtk: 82, interval: 0.96, range: 6.0, speed: 1.55, gold: 45, scale: 1.0, isLegendary: true },
    { speciesId: 'mew', name: 'Mew', stage: 3, combatClass: 'mage', baseHp: 2950, baseAtk: 74, interval: 0.90, range: 6.0, speed: 1.9, gold: 36, scale: 1.35, isLegendary: true },
    { speciesId: 'celebi', name: 'Celebi', stage: 3, combatClass: 'mage', baseHp: 2900, baseAtk: 72, interval: 0.90, range: 6.0, speed: 1.88, gold: 36, scale: 1.32, isLegendary: true },
    { speciesId: 'manaphy', name: 'Manaphy', stage: 3, combatClass: 'mage', baseHp: 2980, baseAtk: 74, interval: 0.92, range: 5.9, speed: 1.85, gold: 36, scale: 1.32, isLegendary: true },
    { speciesId: 'darkrai', name: 'Darkrai', stage: 3, combatClass: 'mage', baseHp: 3480, baseAtk: 86, interval: 0.90, range: 6.2, speed: 1.85, gold: 42, scale: 1.56, isLegendary: true },
    { speciesId: 'tapu-fini', name: 'Tapu Fini', stage: 3, combatClass: 'mage', baseHp: 3560, baseAtk: 76, interval: 0.94, range: 6.0, speed: 1.75, gold: 40, scale: 1.54, isLegendary: true, isFairy: true },
    { speciesId: 'chi-yu', name: 'Chi-Yu', stage: 3, combatClass: 'mage', baseHp: 3320, baseAtk: 88, interval: 0.88, range: 6.1, speed: 1.85, gold: 40, scale: 1.44, isLegendary: true },

    // --- MEGAS (Stage 4: BOSS ROUNDS ONLY; Mega Gardevoir has old Mega Rayquaza Wave 30 stats; Mega Rayquaza scaled for Wave 40) ---
    { speciesId: 'mega-raichu-y', name: 'Mega Raichu Y', stage: 4, combatClass: 'mage', baseHp: 940, baseAtk: 56, interval: 0.94, range: 5.9, speed: 1.5, gold: 40, scale: 1.95, isMega: true },
    { speciesId: 'mega-blastoise', name: 'Mega Blastoise', stage: 4, combatClass: 'warrior', baseHp: 23400, baseAtk: 144, interval: 1.15, range: 2.3, speed: 1.45, gold: 52, scale: 2.0, isMega: true },
    { speciesId: 'mega-gardevoir', name: 'Mega Gardevoir', stage: 4, combatClass: 'mage', baseHp: 20350, baseAtk: 192, interval: 0.92, range: 6.0, speed: 1.45, gold: 85, scale: 2.2, isMega: true, isFairy: true },
    { speciesId: 'mega-rayquaza', name: 'Mega Rayquaza', stage: 4, combatClass: 'ranger', baseHp: 42000, baseAtk: 265, interval: 0.90, range: 6.4, speed: 1.45, gold: 120, scale: 2.25, isMega: true },
  ];

  const POKEMON_MAP = Object.fromEntries(POKEMON_CATALOG.map((p) => [p.speciesId, p]));

  // 40 Visually & Triangle Cohesive Waves + Wave 41 Endless Rush
  // Rules:
  // - Waves 1-10: First-stage Pokémon only (except Wave 5 Mini-Boss Charizard & Wave 10 Boss Mega Raichu Y)
  // - Waves 11-20: Middle-evolution & First-stage Pokémon only (except Wave 15 Mini-Bosses Tyranitar & Dragonite, Wave 20 Boss Mega Blastoise)
  // - Waves 21-30: Max-evolution non-legendary/non-pseudo + middle/first stage only (except Wave 25 Mini-Boss Lugia, Wave 30 Boss Mega Gardevoir + Fairy escorts)
  // - Waves 31-40: Pseudo-legendary, Legendary, & Mythical Pokémon (Wave 35 Mini-Boss Mewtwo, Wave 40 Boss Mega Rayquaza)
  // - Wave 41: Endless Gholdengo Finale
  const WAVES = [
    // Rounds 1-10: Approachable Tier (First-stage evolution Pokémon only; clearable spending ~70% gold per wave)
    { wave: 1, title: 'Electric Sparks', themeColor: '#facc15', combatClass: 'mage', spawns: [{ id: 'pikachu', count: 4 }], clearBonus: 13, fastSec: 16, hpMult: 0.70, atkMult: 0.62 },
    { wave: 2, title: 'Squirtle Splashers', themeColor: '#38bdf8', combatClass: 'mage', spawns: [{ id: 'squirtle', count: 3 }, { id: 'piplup', count: 2 }], clearBonus: 14, fastSec: 17, hpMult: 0.74, atkMult: 0.66 },
    { wave: 3, title: 'Sprout March', themeColor: '#22c55e', combatClass: 'warrior', spawns: [{ id: 'bulbasaur', count: 3 }, { id: 'caterpie', count: 3 }], clearBonus: 15, fastSec: 17, hpMult: 0.78, atkMult: 0.70 },
    { wave: 4, title: 'Wing Scouts', themeColor: '#84cc16', combatClass: 'ranger', spawns: [{ id: 'rowlet', count: 3 }, { id: 'pikipek', count: 3 }], clearBonus: 16, fastSec: 18, hpMult: 0.82, atkMult: 0.74 },
    { wave: 5, title: 'MINI-BOSS: Charizard', themeColor: '#ef4444', combatClass: 'mage', isMiniBoss: true, miniBossId: 'charizard', spawns: [{ id: 'charizard', count: 1 }, { id: 'growlithe', count: 3 }, { id: 'nacli', count: 2 }], clearBonus: 26, fastSec: 22, hpMult: 0.65, atkMult: 0.55, miniBossHpMult: 0.95, miniBossAtkMult: 0.42, miniBossScale: 1.35 },
    { wave: 6, title: 'Salt & Mud Pack', themeColor: '#a8a29e', combatClass: 'warrior', spawns: [{ id: 'nacli', count: 4 }, { id: 'wooper', count: 3 }], clearBonus: 22, fastSec: 19, hpMult: 0.90, atkMult: 0.80 },
    { wave: 7, title: 'Scyther Swarm', themeColor: '#22c55e', combatClass: 'warrior', isSwarm: true, spawns: [{ id: 'scyther', count: 28 }], clearBonus: 26, fastSec: 19, hpMult: 0.72, atkMult: 1.0 },
    { wave: 8, title: 'Pond Friends', themeColor: '#0ea5e9', combatClass: 'mage', spawns: [{ id: 'psyduck', count: 4 }, { id: 'mudkip', count: 4 }], clearBonus: 31, fastSec: 20, hpMult: 0.92, atkMult: 0.80 },
    { wave: 9, title: 'Fluffy Tail Dash', themeColor: '#f59e0b', combatClass: 'ranger', spawns: [{ id: 'rattata', count: 4 }, { id: 'sentret', count: 4 }], clearBonus: 34, fastSec: 20, hpMult: 0.98, atkMult: 0.85 },

    // Round 10: Giant Mega Boss #1 — Mega Raichu Y (Mage)
    { wave: 10, title: 'BOSS: Mega Raichu Y', themeColor: '#facc15', combatClass: 'mage', isBoss: true, bossId: 'mega-raichu-y', spawns: [{ id: 'mega-raichu-y', count: 1 }], clearBonus: 54, fastSec: 22, hpMult: 0.82, atkMult: 0.72, bossScale: 1.22 },

    // Rounds 11-20: Middle Evolutions & First-Stage Only (Tanks in front required; +11% to +20% sliding-scale HP; includes Flankers & Swarm!)
    { wave: 11, title: 'Rock Fortress', themeColor: '#78716c', combatClass: 'warrior', spawns: [{ id: 'naclstack', count: 4 }, { id: 'onix', count: 3 }], clearBonus: 36, fastSec: 22, hpMult: 1.3875, atkMult: 0.86 },
    { wave: 12, title: 'Thunder Battery', themeColor: '#eab308', combatClass: 'mage', spawns: [{ id: 'electabuzz', count: 4 }, { id: 'magnemite', count: 3 }, { id: 'pikachu', count: 2 }], clearBonus: 40, fastSec: 22, hpMult: 1.2544, atkMult: 0.82 },
    { wave: 13, title: 'Steel Wing Flankers', themeColor: '#94a3b8', combatClass: 'ranger', spawnMode: 'flankers', speedMult: 1.22, spawns: [{ id: 'trumbeak', count: 4 }, { id: 'golbat', count: 4 }], clearBonus: 44, fastSec: 23, hpMult: 1.2995, atkMult: 0.78 },
    { wave: 14, title: 'Tidal Breakers', themeColor: '#2563eb', combatClass: 'warrior', spawns: [{ id: 'wartortle', count: 4 }, { id: 'poliwhirl', count: 4 }], clearBonus: 50, fastSec: 23, hpMult: 1.3452, atkMult: 0.74 },
    // Round 15: Mini-Boss #2 — ONLY Tyranitar (Warrior tank + knockback) & Dragonite (Mage 0.25s continuous laser), each 1.5x normal unit scale
    {
      wave: 15,
      title: 'MINI-BOSS: Tyranitar & Dragonite',
      themeColor: '#16a34a',
      combatClass: 'warrior',
      isMiniBoss: true,
      miniBossId: 'tyranitar',
      miniBossIds: ['tyranitar', 'dragonite'],
      spawns: [
        { id: 'tyranitar', count: 1, hpMult: 3.22, atkMult: 0.45 },
        { id: 'dragonite', count: 1, hpMult: 1.5525, atkMult: 0.30, attackInterval: 0.25, isContinuousLaser: true },
      ],
      clearBonus: 76,
      fastSec: 25,
      hpMult: 1.15,
      atkMult: 0.55,
      miniBossScale: 1.5,
    },
    { wave: 16, title: 'Dojo Heavyweights', themeColor: '#c2410c', combatClass: 'warrior', spawns: [{ id: 'vigoroth', count: 4 }, { id: 'thwackey', count: 3 }, { id: 'ivysaur', count: 3 }], clearBonus: 62, fastSec: 24, hpMult: 1.334, atkMult: 1.05 },
    { wave: 17, title: 'Shadow Rush Swarm', themeColor: '#ec4899', combatClass: 'ranger', isSwarm: true, spawns: [{ id: 'arrokuda', count: 12 }, { id: 'raboot', count: 4 }, { id: 'drakloak', count: 3 }], clearBonus: 84, fastSec: 24, hpMult: 1.25, atkMult: 0.90 },
    { wave: 18, title: 'Psychic & Flame Council', themeColor: '#a855f7', combatClass: 'mage', spawns: [{ id: 'duosion', count: 4 }, { id: 'braixen', count: 3 }, { id: 'charmeleon', count: 3 }], clearBonus: 92, fastSec: 24, hpMult: 1.3924, atkMult: 0.92 },
    { wave: 19, title: 'Boulder & Claw Colossi', themeColor: '#57534e', combatClass: 'warrior', spawns: [{ id: 'naclstack', count: 4 }, { id: 'torracat', count: 4 }, { id: 'metapod', count: 3 }], clearBonus: 102, fastSec: 25, hpMult: 1.4875, atkMult: 1.35 },

    // Round 20: Giant Mega Boss #2 — Mega Blastoise (Warrior, 1x Earthquake + ground cracks)
    { wave: 20, title: 'BOSS: Mega Blastoise', themeColor: '#2563eb', combatClass: 'warrior', isBoss: true, bossId: 'mega-blastoise', spawns: [{ id: 'mega-blastoise', count: 1 }], clearBonus: 105, fastSec: 26, hpMult: 1.128, atkMult: 0.62, bossScale: 1.24 },

    // Rounds 21-30: Max Evolution Non-Legendary / Non-Pseudo Pokémon (+ Wave 25 Mini-Boss Lugia, Wave 30 Boss Mega Gardevoir + Fairy Escorts; +21% to +30% sliding-scale HP)
    { wave: 21, title: 'Aqua Shinobi Flankers', themeColor: '#1d4ed8', combatClass: 'ranger', spawnMode: 'flankers', speedMult: 1.20, spawns: [{ id: 'greninja', count: 5 }, { id: 'feraligatr', count: 3 }], clearBonus: 92, fastSec: 25, hpMult: 1.2778, atkMult: 0.50 },
    { wave: 22, title: 'Jungle Guardians', themeColor: '#15803d', combatClass: 'warrior', spawns: [{ id: 'venusaur', count: 4 }, { id: 'tangrowth', count: 3 }, { id: 'vileplume', count: 3 }], clearBonus: 98, fastSec: 25, hpMult: 1.3335, atkMult: 0.48 },
    { wave: 23, title: 'Phantom Coven', themeColor: '#6366f1', combatClass: 'mage', spawns: [{ id: 'gengar', count: 4 }, { id: 'delphox', count: 3 }, { id: 'chimecho', count: 3 }], clearBonus: 105, fastSec: 26, hpMult: 1.3899, atkMult: 0.48 },
    { wave: 24, title: 'Iron & Rock Titans', themeColor: '#78716c', combatClass: 'warrior', spawns: [{ id: 'steelix', count: 4 }, { id: 'coalossal', count: 3 }, { id: 'garganacl', count: 3 }], clearBonus: 112, fastSec: 26, hpMult: 1.4806, atkMult: 0.48 },
    // Round 25: Mini-Boss #3 — Lugia ONLY on Wave 25 (Mage, 2x Ranger range) + Non-Pseudo/Non-Leg Warrior Escorts
    { wave: 25, title: 'MINI-BOSS: Lugia', themeColor: '#38bdf8', combatClass: 'mage', isMiniBoss: true, miniBossId: 'lugia', spawns: [{ id: 'lugia', count: 1 }, { id: 'steelix', count: 3 }, { id: 'machamp', count: 3 }, { id: 'snorlax', count: 2 }], clearBonus: 138, fastSec: 28, hpMult: 1.4713, atkMult: 0.45, miniBossHpMult: 2.1388, miniBossAtkMult: 0.42, miniBossScale: 1.08 },
    { wave: 26, title: 'Sky Storm Flankers', themeColor: '#3b82f6', combatClass: 'ranger', spawnMode: 'flankers', speedMult: 1.20, spawns: [{ id: 'noivern', count: 4 }, { id: 'toucannon', count: 3 }, { id: 'skarmory', count: 3 }], clearBonus: 124, fastSec: 27, hpMult: 1.5989, atkMult: 0.48 },
    { wave: 27, title: 'Donphan Stampede Swarm', themeColor: '#0e7490', combatClass: 'warrior', isSwarm: true, spawns: [{ id: 'donphan', count: 10 }, { id: 'annihilape', count: 3 }, { id: 'snorlax', count: 3 }], clearBonus: 162, fastSec: 27, hpMult: 1.42, atkMult: 0.45 },
    { wave: 28, title: 'Elemental Conclave', themeColor: '#ef4444', combatClass: 'mage', spawns: [{ id: 'blastoise', count: 3 }, { id: 'charizard', count: 3 }, { id: 'alakazam', count: 3 }, { id: 'reuniclus', count: 2 }], clearBonus: 176, fastSec: 28, hpMult: 1.7216, atkMult: 0.42 },
    { wave: 29, title: 'Blade & Aura Vanguard', themeColor: '#4f46e5', combatClass: 'ranger', spawns: [{ id: 'ceruledge', count: 4 }, { id: 'lucario', count: 4 }, { id: 'blaziken', count: 3 }], clearBonus: 194, fastSec: 28, hpMult: 1.8241, atkMult: 0.46 },

    // Round 30: Boss #3 — Mega Gardevoir (Mage, old Mega Rayquaza stats + 5s Dazzling Gleam 10% heal + Fairy Escorts w/ 2x HP & 0.5x DMG)
    {
      wave: 30,
      title: 'BOSS: Mega Gardevoir',
      themeColor: '#ec4899',
      combatClass: 'mage',
      isBoss: true,
      bossId: 'mega-gardevoir',
      spawns: [
        { id: 'mega-gardevoir', count: 1 },
        { id: 'granbull', count: 2 },
        { id: 'tinkaton', count: 2 },
        { id: 'sylveon', count: 2 },
        { id: 'clefable', count: 1 },
        { id: 'wigglytuff', count: 1 },
      ],
      clearBonus: 185,
      fastSec: 34,
      hpMult: 5.3352,
      atkMult: 0.46,
      bossHpMult: 1.2316,
      bossAtkMult: 0.46,
      escortHpMult: 2.0,
      escortAtkMult: 0.5,
      bossScale: 1.26,
    },

    // Rounds 31-40: Pseudo-Legendary, Legendary & Mythical Pokémon (+31% to +40% sliding-scale HP)
    { wave: 31, title: 'Pseudo Strike Force', themeColor: '#16a34a', combatClass: 'warrior', spawns: [{ id: 'tyranitar', count: 5 }, { id: 'garchomp', count: 4 }, { id: 'salamence', count: 3 }], clearBonus: 180, fastSec: 28, hpMult: 2.2296, atkMult: 0.54 },
    { wave: 32, title: 'Dragon & Steel Titans', themeColor: '#38bdf8', combatClass: 'ranger', spawns: [{ id: 'metagross', count: 5 }, { id: 'salamence', count: 4 }, { id: 'dragonite', count: 4 }], clearBonus: 195, fastSec: 29, hpMult: 2.4592, atkMult: 0.56 },
    { wave: 33, title: 'Mythic Flankers', themeColor: '#f472b6', combatClass: 'mage', spawnMode: 'flankers', speedMult: 1.18, spawns: [{ id: 'mew', count: 4 }, { id: 'celebi', count: 4 }, { id: 'manaphy', count: 4 }], clearBonus: 210, fastSec: 29, hpMult: 1.7689, atkMult: 0.55 },
    { wave: 34, title: 'Winged Legend Triad', themeColor: '#ef4444', combatClass: 'mage', spawns: [{ id: 'articuno', count: 3 }, { id: 'zapdos', count: 3 }, { id: 'moltres', count: 3 }, { id: 'ho-oh', count: 2 }], clearBonus: 230, fastSec: 30, hpMult: 1.9671, atkMult: 0.56 },
    // Round 35: Mini-Boss #4 — Mewtwo scaled up for Wave 35 + Pseudo/Legendary Warrior Escorts
    { wave: 35, title: 'MINI-BOSS: Mewtwo', themeColor: '#9333ea', combatClass: 'mage', isMiniBoss: true, miniBossId: 'mewtwo', spawns: [{ id: 'mewtwo', count: 1 }, { id: 'tyranitar', count: 4 }, { id: 'melmetal', count: 3 }, { id: 'zygarde', count: 2 }], clearBonus: 270, fastSec: 32, hpMult: 2.1263, atkMult: 0.56, miniBossHpMult: 5.4351, miniBossAtkMult: 0.58, miniBossScale: 1.18 },
    { wave: 36, title: 'Ruinous Treasures', themeColor: '#b91c1c', combatClass: 'ranger', spawns: [{ id: 'chien-pao', count: 3 }, { id: 'chi-yu', count: 3 }, { id: 'wo-chien', count: 3 }, { id: 'ting-lu', count: 2 }], clearBonus: 260, fastSec: 31, hpMult: 2.2413, atkMult: 0.58 },
    { wave: 37, title: 'Paradox Apex', themeColor: '#0ea5e9', combatClass: 'warrior', spawns: [{ id: 'koraidon', count: 3 }, { id: 'miraidon', count: 3 }, { id: 'melmetal', count: 3 }, { id: 'silvally', count: 3 }], clearBonus: 340, fastSec: 32, hpMult: 2.4646, atkMult: 0.60 },
    { wave: 38, title: 'Shadow Mythic Flankers', themeColor: '#6366f1', combatClass: 'ranger', spawnMode: 'flankers', speedMult: 1.18, spawns: [{ id: 'zeraora', count: 3 }, { id: 'marshadow', count: 3 }, { id: 'deoxys', count: 3 }, { id: 'darkrai', count: 3 }], clearBonus: 366, fastSec: 32, hpMult: 2.6441, atkMult: 0.62 },
    { wave: 39, title: 'Divine Pantheon', themeColor: '#eab308', combatClass: 'warrior', spawns: [{ id: 'zygarde', count: 3 }, { id: 'landorus', count: 3 }, { id: 'rayquaza', count: 2 }, { id: 'tapu-fini', count: 3 }], clearBonus: 398, fastSec: 34, hpMult: 2.8578, atkMult: 0.64 },

    // Round 40: Grand Finale Boss #4 — Mega Rayquaza (Ranger, scaled up for Wave 40!)
    { wave: 40, title: 'BOSS: Mega Rayquaza', themeColor: '#16a34a', combatClass: 'ranger', isBoss: true, bossId: 'mega-rayquaza', spawns: [{ id: 'mega-rayquaza', count: 1 }], clearBonus: 360, fastSec: 36, hpMult: 2.8, atkMult: 0.68, bossScale: 1.32 },
  ];

  function getWaveDefinitionPure(waveNum) {
    const w = Math.max(1, Math.floor(waveNum || 1));
    if (w <= MAX_STORY_WAVES) {
      return WAVES[w - 1];
    }
    return {
      wave: ENDLESS_WAVE_NUM,
      title: 'Gholdengo Finale',
      themeColor: '#facc15',
      combatClass: 'ranger',
      isEndless: true,
      spawns: [],
      clearBonus: 0,
      fastSec: 30,
      hpMult: 1.0,
      atkMult: 1.0,
    };
  }

  function tileToWorldPosPure(col, row) {
    const c = Math.max(0, Math.min(GRID_COLS - 1, col));
    const r = Math.max(0, Math.min(GRID_ROWS - 1, row));
    const x = (c - (GRID_COLS - 1) * 0.5) * 2.65;
    const z = -5.4 + r * 2.15;
    return { x, z };
  }

  function loadHighScoresPure(rawJson) {
    if (!rawJson) return { bestEndlessKills: 0, bestWave: 1, totalVictories: 0 };
    try {
      const parsed = JSON.parse(rawJson);
      return {
        bestEndlessKills: Math.max(0, Math.floor(Number(parsed.bestEndlessKills) || 0)),
        bestWave: Math.max(1, Math.floor(Number(parsed.bestWave) || 1)),
        totalVictories: Math.max(0, Math.floor(Number(parsed.totalVictories) || 0)),
      };
    } catch {
      return { bestEndlessKills: 0, bestWave: 1, totalVictories: 0 };
    }
  }

  function serializeHighScoresPure(scores) {
    return JSON.stringify({
      bestEndlessKills: Math.max(0, Math.floor(Number(scores && scores.bestEndlessKills) || 0)),
      bestWave: Math.max(1, Math.floor(Number(scores && scores.bestWave) || 1)),
      totalVictories: Math.max(0, Math.floor(Number(scores && scores.totalVictories) || 0)),
    });
  }

  function createInitialGameStatePure(highScores = null) {
    const hs = highScores || loadHighScoresPure(null);
    return {
      status: 'playing', // 'title' | 'playing' | 'gameover'
      phase: 'build', // 'build' | 'combat'
      wave: 1,
      gold: STARTING_GOLD,
      buildTimerSec: BUILD_DURATION_SEC,
      combatElapsedSec: 0,
      enrageStacks: 0,
      ryderHp: getRyderMaxHpPure(1),
      ryderMaxHp: getRyderMaxHpPure(1),
      ryderAtk: getRyderAtkPure(1),
      ryderAtkCooldown: 0,
      ryderFaceYaw: Math.PI,
      ryderUpgrades: {
        regenTier: 0,
        dmgTier: 0,
        killGoldTier: 0,
      },
      selectedUnitId: 'robo_dog',
      nextPlacementUid: 1,
      nextEnemyUid: 1,
      nextProjUid: 1,
      nextPoolUid: 1,
      placements: [], // { uid, unitId, col, row, x, z, hp, maxHp, alive, atkCooldown, faceYaw, animState, ... }
      enemies: [], // Active wave enemies
      spawnQueue: [], // Delayed spawn entries for wave pacing / finale
      projectiles: [],
      acidPools: [], // Humdinger non-stacking 5s acid pools
      events: [], // Simulation -> UI/Scene events
      speedMult: 1,
      paused: false,
      totalKills: 0,
      endlessKills: 0,
      endlessCycle: 1,
      endlessCycleSpawned: 0,
      endlessNextSpawnSec: 1.0,
      endlessTotalSpawned: 0,
      endlessWaveTimer: 0,
      endlessSpawnRateSec: 1.0,
      endlessTier: 0,
      bestEndlessKills: hs.bestEndlessKills || 0,
      bestWave: hs.bestWave || 1,
      totalVictories: hs.totalVictories || 0,
      beatStoryMode: false,
      lastClearBonus: 0,
      lastSpeedBonus: 0,
      lastInterestBonus: 0,
      lastRoundSummary: null,
    };
  }

  function getPlacementAtTilePure(state, col, row) {
    if (!state || !Array.isArray(state.placements)) return null;
    return state.placements.find((p) => p.col === col && p.row === row) || null;
  }

  function placeUnitOnGridPure(state, unitId, col, row) {
    if (!state || state.status !== 'playing') return { ok: false, reason: 'not-playing' };
    if (state.phase !== 'build') return { ok: false, reason: 'combat-locked' };
    const unit = DEFENDER_MAP[unitId];
    if (!unit) return { ok: false, reason: 'unknown-unit' };
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return { ok: false, reason: 'out-of-bounds' };
    if (getPlacementAtTilePure(state, col, row)) return { ok: false, reason: 'tile-occupied' };
    if (state.gold < unit.cost) return { ok: false, reason: 'insufficient-gold' };

    state.gold -= unit.cost;
    const world = tileToWorldPosPure(col, row);
    const placement = {
      uid: state.nextPlacementUid++,
      unitId: unit.id,
      isMighty: false,
      investedCost: unit.cost,
      col,
      row,
      baseX: world.x,
      baseZ: world.z,
      x: world.x,
      z: world.z,
      hp: unit.hp,
      maxHp: unit.hp,
      alive: true,
      atkCooldown: 0.15,
      faceYaw: Math.PI, // Facing north (-Z) toward incoming Pokémon!
      animState: 'idle',
      attackAnimTimer: 0,
      hitCount: 0,
      inspiredRemaining: 0,
      fearRemaining: 0,
      slowAtkRemaining: 0,
      inspireCooldown: 5.0,
      healPulseTimer: 0,
      roundDamageDealt: 0,
      roundDamageBlocked: 0,
      targetingMode: 'nearest',
    };
    state.placements.push(placement);
    return { ok: true, placement };
  }

  function setPlacementTargetingModePure(state, uid, mode) {
    if (!state || state.status !== 'playing') return { ok: false, reason: 'not-playing' };
    if (!TARGETING_MODES.includes(mode)) return { ok: false, reason: 'invalid-mode' };
    const pl = Array.isArray(state.placements) ? state.placements.find((p) => p.uid === uid) : null;
    if (!pl) return { ok: false, reason: 'missing' };
    pl.targetingMode = mode;
    pl.targetUid = null;
    return { ok: true, placement: pl, mode };
  }

  function cyclePlacementTargetingModePure(state, uid) {
    if (!state || state.status !== 'playing') return { ok: false, reason: 'not-playing' };
    const pl = Array.isArray(state.placements) ? state.placements.find((p) => p.uid === uid) : null;
    if (!pl) return { ok: false, reason: 'missing' };
    const cur = TARGETING_MODES.includes(pl.targetingMode) ? pl.targetingMode : 'nearest';
    const nextMode = TARGETING_MODES[(TARGETING_MODES.indexOf(cur) + 1) % TARGETING_MODES.length];
    return setPlacementTargetingModePure(state, uid, nextMode);
  }

  function movePlacementPure(state, uid, toCol, toRow) {
    if (!state || state.status !== 'playing' || state.phase !== 'build') return { ok: false };
    if (toCol < 0 || toCol >= GRID_COLS || toRow < 0 || toRow >= GRID_ROWS) return { ok: false };
    if (getPlacementAtTilePure(state, toCol, toRow)) return { ok: false };
    const pl = state.placements.find((p) => p.uid === uid);
    if (!pl) return { ok: false };
    const world = tileToWorldPosPure(toCol, toRow);
    pl.col = toCol;
    pl.row = toRow;
    pl.baseX = world.x;
    pl.baseZ = world.z;
    pl.x = world.x;
    pl.z = world.z;
    return { ok: true, placement: pl };
  }

  function sellPlacementPure(state, uid) {
    if (!state || state.status !== 'playing' || state.phase !== 'build') return { ok: false, refund: 0 };
    const idx = state.placements.findIndex((p) => p.uid === uid);
    if (idx === -1) return { ok: false, refund: 0 };
    const pl = state.placements[idx];
    const unit = DEFENDER_MAP[pl.unitId];
    const baseCost = pl.investedCost || (unit ? unit.cost : 0);
    const refund = baseCost > 0 ? Math.round(baseCost * 0.8) : 0;
    state.placements.splice(idx, 1);
    state.gold += refund;
    return { ok: true, refund };
  }

  function getEnemyHitRadiusPure(specOrEnemy, scaleOverride = null, isBossFlag = false, isMiniBossFlag = false) {
    if (!specOrEnemy) return 0;
    const isBossUnit = Boolean(isBossFlag || specOrEnemy.isBoss);
    const isMiniBossUnit = Boolean(isMiniBossFlag || specOrEnemy.isMiniBoss);
    const s = scaleOverride !== null ? scaleOverride : (specOrEnemy.scale || 1.0);
    if (isBossUnit) {
      return Math.max(1.9, Number((s * 0.45).toFixed(2)));
    }
    if (isMiniBossUnit) {
      return Math.max(1.38, Number((s * 0.41).toFixed(2)));
    }
    return 0;
  }

  function createEnemyFromSpec(state, specId, waveDef, laneIndex, totalCount, powerScale = 1.0, rng = Math.random, spawnOverride = null) {
    const proto = POKEMON_MAP[specId] || POKEMON_CATALOG[0];
    const bossIdTarget = waveDef.bossId || (waveDef.isBoss && Array.isArray(waveDef.spawns) && waveDef.spawns[0] ? waveDef.spawns[0].id : null);
    const isBossUnit = Boolean(waveDef.isBoss && (!bossIdTarget || specId === bossIdTarget));
    const miniBossList = Array.isArray(waveDef.miniBossIds)
      ? waveDef.miniBossIds
      : (waveDef.miniBossId ? [waveDef.miniBossId] : []);
    const isFeaturedMiniBoss = Boolean(
      waveDef.isMiniBoss && (miniBossList.length === 0 || miniBossList.includes(specId))
    );
    const isFeaturedBoss = isBossUnit || isFeaturedMiniBoss;
    const isBossEscort = Boolean(waveDef.isBoss && !isBossUnit);
    const rollFn = typeof rng === 'function' ? rng : Math.random;
    const isShiny = rollFn() < SHINY_CHANCE;

    const baseWaveHpMult = (spawnOverride && spawnOverride.hpMult)
      ? spawnOverride.hpMult
      : isBossUnit && waveDef.bossHpMult
        ? waveDef.bossHpMult
        : isFeaturedMiniBoss && waveDef.miniBossHpMult
          ? waveDef.miniBossHpMult
          : (waveDef.hpMult || 1.0) * (isBossEscort && waveDef.escortHpMult ? waveDef.escortHpMult : 1.0);
    const baseWaveAtkMult = (spawnOverride && spawnOverride.atkMult)
      ? spawnOverride.atkMult
      : isBossUnit && waveDef.bossAtkMult
        ? waveDef.bossAtkMult
        : isFeaturedMiniBoss && waveDef.miniBossAtkMult
          ? waveDef.miniBossAtkMult
          : (waveDef.atkMult || 1.0) * (isBossEscort && waveDef.escortAtkMult ? waveDef.escortAtkMult : 1.0);
    const hpMult = baseWaveHpMult * ENEMY_HP_DIFFICULTY_MULT * powerScale;
    const atkMult = waveDef.isEndless
      ? baseWaveAtkMult * powerScale
      : baseWaveAtkMult * Math.pow(powerScale, 0.8);
    const minHpFloor = proto.baseHp <= 10 ? 1 : 15;
    const maxHp = Math.max(minHpFloor, Math.round(proto.baseHp * hpMult));
    const atk = Math.max(3, Math.round(proto.baseAtk * atkMult));

    // Featured Boss/Mini-Boss & Cycle 1 Finale solo Gholdengo spawn down center;
    // flanker waves spawn on outer lane edges; regular packs spread across 5 lanes
    const isCenterSolo = (isFeaturedBoss && miniBossList.length <= 1) || (waveDef.isEndless && totalCount === 1 && laneIndex === 2);
    let colFloat;
    if (isCenterSolo) {
      colFloat = 2;
    } else if (isFeaturedMiniBoss && miniBossList.length > 1) {
      colFloat = specId === miniBossList[0] ? 1.4 : 2.6;
    } else if (waveDef.spawnMode === 'flankers') {
      colFloat = laneIndex % 2 === 0
        ? (0.04 + ((laneIndex * 0.13) % 0.42))
        : (3.96 - ((laneIndex * 0.13) % 0.42));
    } else {
      colFloat = ((laneIndex * 1.7 + (laneIndex % 2) * 0.6) % GRID_COLS);
    }
    const xOffset = (colFloat - (GRID_COLS - 1) * 0.5) * 2.45;
    const clampedX = Math.max(-5.8, Math.min(5.8, xOffset));

    const tierScale = isBossUnit && waveDef.bossScale
      ? waveDef.bossScale
      : isFeaturedMiniBoss && waveDef.miniBossScale
        ? waveDef.miniBossScale
        : 1.0;
    const scale = (proto.scale || 1.0) * POKEMON_SIZE_MULT * tierScale;
    const targetWorldHeight = getEnemyTargetHeightPure(waveDef.wave, proto.speciesId);
    const hitRadius = getEnemyHitRadiusPure(proto, scale, isBossUnit, isFeaturedMiniBoss);
    const rangeBoost = isBossUnit
      ? Math.max(2.15, hitRadius * 1.1)
      : isFeaturedMiniBoss
        ? Math.max(1.45, hitRadius * 1.05)
        : 0;
    const baseEnemyRange = proto.range + rangeBoost;
    const isBossRangedOrMage = isFeaturedBoss && (proto.combatClass === 'mage' || proto.combatClass === 'ranger');
    const enemyRange = Number((baseEnemyRange * (isBossRangedOrMage ? 3.0 : 1.0)).toFixed(2));
    const attackInterval = (spawnOverride && spawnOverride.attackInterval) ? spawnOverride.attackInterval : proto.interval;
    const isContinuousLaser = Boolean(spawnOverride && spawnOverride.isContinuousLaser);
    return {
      uid: state.nextEnemyUid++,
      speciesId: proto.speciesId,
      name: proto.name,
      stage: proto.stage,
      combatClass: proto.combatClass,
      isBoss: isBossUnit,
      isMiniBoss: isFeaturedMiniBoss,
      isLegendary: Boolean(proto.isLegendary),
      isFairy: Boolean(proto.isFairy),
      isShiny,
      acidWeaknessMult: proto.acidWeaknessMult || 1.0,
      isContinuousLaser,
      laserActive: false,
      laserTargetUid: null,
      laserTargetKind: null,
      laserTargetX: clampedX,
      laserTargetZ: SPAWN_PORTAL_Z,
      laserColor: '#fb923c',
      hasKnockback: Boolean(waveDef.wave === 15 && proto.speciesId === 'tyranitar'),
      knockbackCooldown: 0,
      dazzlingGleamTimer: 0,
      x: clampedX,
      z: SPAWN_PORTAL_Z - (isFeaturedBoss ? 0 : (laneIndex % 3) * 0.45),
      hp: maxHp,
      maxHp,
      atk,
      attackInterval,
      range: enemyRange,
      hitRadius,
      isFlanker: waveDef.spawnMode === 'flankers' && !isFeaturedBoss,
      speed: proto.speed * (isBossUnit ? 0.92 : isFeaturedMiniBoss ? 0.95 : (waveDef.speedMult || 1.0)),
      gold: Math.max(1, Math.round(proto.gold * SPAWN_GOLD_MULT * (waveDef.isEndless ? 1 + Math.min(1.5, (powerScale - 1) * 0.3) : 1))),
      scale,
      targetWorldHeight,
      atkCooldown: 0.25,
      faceYaw: 0, // Facing south (+Z) toward Ryder!
      attackAnimTimer: 0,
      earthquakeAnimTimer: 0,
      slowAtkRemaining: 0,
      earthquakeTimer: 0,
      lugiaWaveTimer: 0,
      hyperBeamCycle: 0,
      hyperBeamWarned: false,
      psychicGlareCycle: 0,
      psychicGlareWarned: false,
      psychicGlareAfterTimer: 0,
      isAttackingRyder: false,
      alive: true,
    };
  }

  function getEnemyTargetHeightPure(waveNum, speciesId) {
    const w = Math.floor(waveNum || 1);
    // Wave 15 Tyranitar & Dragonite: 75% bigger than previous ~2.53u (~4.43u)
    if (w === 15 && (speciesId === 'tyranitar' || speciesId === 'dragonite')) {
      return 4.43;
    }
    // Wave 31: Tyranitar same height as Garchomp & Salamence (~4.08u)
    if (w === 31 && (speciesId === 'tyranitar' || speciesId === 'garchomp' || speciesId === 'salamence')) {
      return 4.08;
    }
    // Wave 32: Dragonite matches Metagross & Salamence (~4.05u)
    if (w === 32 && (speciesId === 'dragonite' || speciesId === 'metagross' || speciesId === 'salamence')) {
      return 4.05;
    }
    // Wave 35 (Mewtwo): Mewtwo towers at 6.20u; all other Pokemon (Tyranitar, Melmetal, Zygarde) <= 60% of Mewtwo even during animated arm swings
    if (w === 35) {
      if (speciesId === 'mewtwo') return 6.20;
      if (speciesId === 'melmetal') return 2.75;
      return 3.15;
    }
    return null;
  }

  function startWaveCombatPure(state) {
    if (!state || state.status !== 'playing' || state.phase !== 'build') return false;
    state.phase = 'combat';
    state.combatElapsedSec = 0;
    state.enrageStacks = 0;
    state.enemies = [];
    state.spawnQueue = [];
    state.projectiles = [];
    state.acidPools = [];
    state.ryderAtkCooldown = 0;
    state.ryderFaceYaw = Math.PI;

    // Ensure every defender is full HP & at assigned grid position at wave start
    for (const pl of state.placements) {
      const unit = getPlacementStatsPure(pl);
      if (!unit) continue;
      pl.maxHp = unit.hp;
      pl.hp = unit.hp;
      pl.alive = true;
      pl.x = pl.baseX;
      pl.z = pl.baseZ;
      pl.atkCooldown = 0.15 + ((pl.uid * 17) % 10) * 0.025;
      pl.faceYaw = Math.PI;
      pl.animState = 'idle';
      pl.attackAnimTimer = 0;
      pl.targetUid = null;
      pl.hitCount = 0;
      pl.inspiredRemaining = 0;
      pl.fearRemaining = 0;
      pl.slowAtkRemaining = 0;
      pl.inspireCooldown = 5.0;
      pl.healPulseTimer = 0;
      pl.roundDamageDealt = 0;
      pl.roundDamageBlocked = 0;
    }

    const waveDef = getWaveDefinitionPure(state.wave);
    if (waveDef.isEndless) {
      state.endlessWaveTimer = 0;
      state.endlessCycle = 1;
      state.endlessTier = 0;
      state.endlessCycleSpawned = 1;
      state.endlessNextSpawnSec = 1.0;
      state.endlessTotalSpawned = 1;
      // Cycle 1: spawn 1x Gholdengo immediately at normal strength (1.0x), then 1 per second endlessly
      state.spawnQueue.push({
        delay: 0,
        speciesId: 'gholdengo',
        powerScale: 1.0,
        laneIdx: 2,
      });
      state.events.push({ type: 'boss', wave: state.wave, title: waveDef.title });
      return true;
    }

    let flatList = [];
    if (waveDef.isMiniBoss && (waveDef.miniBossIds || waveDef.miniBossId)) {
      const miniIds = Array.isArray(waveDef.miniBossIds) ? waveDef.miniBossIds : [waveDef.miniBossId];
      const leadEntries = [];
      const rearEntries = [];
      const escortEntries = [];
      for (const group of waveDef.spawns) {
        for (let c = 0; c < group.count; c++) {
          const item = { id: group.id, override: group };
          if (miniIds.includes(group.id)) {
            const spec = POKEMON_MAP[group.id];
            if (spec && spec.combatClass === 'warrior') {
              leadEntries.push(item);
            } else {
              rearEntries.push(item);
            }
          } else {
            escortEntries.push(item);
          }
        }
      }
      // Warrior mini-bosses lead BEFORE escorts; Mage/Ranger mini-bosses spawn AFTER escorts!
      flatList = [...leadEntries, ...escortEntries, ...rearEntries];
    } else if (waveDef.isBoss && waveDef.bossId && waveDef.spawns.length > 1) {
      const bossEntries = [];
      const escortEntries = [];
      for (const group of waveDef.spawns) {
        for (let c = 0; c < group.count; c++) {
          const item = { id: group.id, override: group };
          if (group.id === waveDef.bossId) bossEntries.push(item);
          else escortEntries.push(item);
        }
      }
      flatList = [...escortEntries, ...bossEntries];
    } else {
      for (const group of waveDef.spawns) {
        for (let c = 0; c < group.count; c++) {
          flatList.push({ id: group.id, override: group });
        }
      }
    }
    const spacing = waveDef.isBoss && flatList.length === 1
      ? 0
      : waveDef.isSwarm
        ? 0.14
        : Math.max(0.28, Math.min(0.85, 5.2 / Math.max(1, flatList.length)));
    flatList.forEach((entry, idx) => {
      state.spawnQueue.push({
        delay: idx * spacing,
        speciesId: entry.id,
        spawnOverride: entry.override || null,
        powerScale: 1.0,
        laneIdx: idx,
      });
    });

    if (waveDef.isBoss || waveDef.isMiniBoss) {
      state.events.push({ type: 'boss', wave: state.wave, title: waveDef.title, isMiniBoss: Boolean(waveDef.isMiniBoss) });
    }
    return true;
  }

  function respawnAllDefendersPure(state) {
    for (const pl of state.placements) {
      const unit = getPlacementStatsPure(pl);
      if (!unit) continue;
      pl.maxHp = unit.hp;
      pl.hp = unit.hp;
      pl.alive = true;
      pl.x = pl.baseX;
      pl.z = pl.baseZ;
      pl.atkCooldown = 0.2;
      pl.faceYaw = Math.PI;
      pl.animState = 'idle';
      pl.attackAnimTimer = 0;
      pl.targetUid = null;
      pl.hitCount = 0;
      pl.inspiredRemaining = 0;
      pl.fearRemaining = 0;
      pl.slowAtkRemaining = 0;
      pl.inspireCooldown = 5.0;
      pl.healPulseTimer = 0;
    }
  }

  function pickEndlessSpeciesPure() {
    return 'gholdengo';
  }

  function updateHighScoresOnState(state) {
    if (state.wave > state.bestWave) {
      state.bestWave = Math.min(ENDLESS_WAVE_NUM, state.wave);
    }
    if (state.endlessKills > state.bestEndlessKills) {
      state.bestEndlessKills = state.endlessKills;
    }
  }

  function computeRoundSummaryPure(state, waveNum) {
    const placements = Array.isArray(state && state.placements) ? state.placements : [];
    let bestDmgPl = null;
    let bestDmgVal = 0;
    let bestBlkPl = null;
    let bestBlkVal = 0;
    for (let i = 0; i < placements.length; i++) {
      const pl = placements[i];
      const dmg = Math.round(pl.roundDamageDealt || 0);
      const blk = Math.round(pl.roundDamageBlocked || 0);
      if (dmg > bestDmgVal) {
        bestDmgVal = dmg;
        bestDmgPl = pl;
      }
      if (blk > bestBlkVal) {
        bestBlkVal = blk;
        bestBlkPl = pl;
      }
    }
    const formatEntry = (pl, val) => {
      if (!pl || val <= 0) return null;
      const stats = getPlacementStatsPure(pl);
      const base = DEFENDER_MAP[pl.unitId];
      return {
        uid: pl.uid,
        unitId: pl.unitId,
        name: stats ? stats.name : (base ? base.name : pl.unitId),
        isMighty: Boolean(pl.isMighty),
        combatClass: stats ? stats.combatClass : (base ? base.combatClass : 'warrior'),
        value: val,
      };
    };
    return {
      wave: waveNum,
      topDamager: formatEntry(bestDmgPl, bestDmgVal),
      topBlocker: formatEntry(bestBlkPl, bestBlkVal),
    };
  }

  function computeInterestBonusPure(gold) {
    let remaining = Math.max(0, Number(gold) || 0);
    let bracket = 0;
    let totalInterest = 0;
    while (remaining > 0) {
      const chunk = Math.min(100, remaining);
      const rate = Math.max(0.01, INTEREST_RATE - bracket * 0.01);
      totalInterest += chunk * rate;
      remaining -= chunk;
      bracket += 1;
    }
    return Math.floor(totalInterest);
  }

  function getEnrageStacksPure(combatElapsedSec) {
    return Math.max(0, Math.floor(Math.max(0, Number(combatElapsedSec) || 0) / ENRAGE_INTERVAL_SEC));
  }

  function getEnrageMultiplierPure(stateOrElapsed) {
    const elapsed = typeof stateOrElapsed === 'number'
      ? stateOrElapsed
      : (stateOrElapsed && typeof stateOrElapsed.combatElapsedSec === 'number' ? stateOrElapsed.combatElapsedSec : 0);
    const stacks = typeof stateOrElapsed === 'object' && stateOrElapsed && typeof stateOrElapsed.enrageStacks === 'number'
      ? Math.max(stateOrElapsed.enrageStacks, getEnrageStacksPure(elapsed))
      : getEnrageStacksPure(elapsed);
    return Math.pow(ENRAGE_DPS_GROWTH, stacks);
  }

  function advanceToNextWaveBuildPure(state) {
    const prevWave = state.wave;
    const waveDef = getWaveDefinitionPure(prevWave);
    const clearBonus = waveDef.clearBonus || 30;
    const isFast = state.combatElapsedSec <= (waveDef.fastSec || 20);
    const speedBonus = isFast ? Math.max(1, Math.round(clearBonus * 0.1)) : 0; // small/trivial speed bonus
    const interestBonus = computeInterestBonusPure(state.gold);
    state.gold += clearBonus + speedBonus + interestBonus;
    state.lastClearBonus = clearBonus;
    state.lastSpeedBonus = speedBonus;
    state.lastInterestBonus = interestBonus;
    const roundSummary = computeRoundSummaryPure(state, prevWave);
    state.lastRoundSummary = roundSummary;
    state.projectiles = [];
    state.enemies = [];
    state.spawnQueue = [];
    state.acidPools = [];

    if (prevWave >= MAX_STORY_WAVES) {
      state.beatStoryMode = true;
      state.totalVictories += 1;
      state.wave = ENDLESS_WAVE_NUM;
      state.events.push({ type: 'endlessUnlock', wave: MAX_STORY_WAVES, clearBonus, speedBonus, interestBonus, roundSummary });
    } else {
      state.wave = prevWave + 1;
      state.events.push({ type: 'clear', wave: prevWave, nextWave: state.wave, clearBonus, speedBonus, interestBonus, roundSummary });
    }

    // Scale Ryder King HP max & Attack for new level: current HP increases by exact pool increase!
    const prevMaxHp = state.ryderMaxHp;
    const nextMaxHp = getRyderMaxHpPure(state.wave);
    const poolIncrease = Math.max(0, nextMaxHp - prevMaxHp);
    state.ryderMaxHp = nextMaxHp;
    state.ryderAtk = getRyderAtkPure(state.wave);
    state.ryderHp = Math.min(nextMaxHp, state.ryderHp + poolIncrease);

    respawnAllDefendersPure(state);
    updateHighScoresOnState(state);
    state.phase = 'build';
    state.buildTimerSec = BUILD_DURATION_SEC;
  }

  function dist2D(ax, az, bx, bz) {
    return Math.hypot(ax - bx, az - bz);
  }

  function findClosestTarget(ax, az, list) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item.alive) continue;
      const d = dist2D(ax, az, item.x, item.z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return { target: best, dist: bestD };
  }

  function findWeakestEnemyInRangePure(ax, az, maxRange, list, includeRyderAttackers = false) {
    let best = null;
    let bestHp = Infinity;
    let bestDist = Infinity;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      const d = dist2D(ax, az, e.x, e.z);
      const inRange = d <= maxRange || (includeRyderAttackers && Boolean(e.isAttackingRyder));
      if (!inRange) continue;
      if (e.hp < bestHp - 1e-6 || (Math.abs(e.hp - bestHp) <= 1e-6 && d < bestDist)) {
        bestHp = e.hp;
        bestDist = d;
        best = e;
      }
    }
    return { target: best, dist: bestDist };
  }

  function damageDefenderPure(state, def, rawDmg, attackerEnemy = null, opts = null) {
    if (!def || !def.alive) return 0;
    const isUltimateKo = Boolean(opts && opts.isUltimateKo);
    def.hitCount = (def.hitCount || 0) + 1;
    const incomingDmg = Math.max(1, Math.round(rawDmg));

    // Cap'n Turbot: dodges every 3rd incoming attack (non-ultimate)
    if (!isUltimateKo && def.unitId === 'captain_turbot' && def.hitCount % 3 === 0) {
      def.roundDamageBlocked = (def.roundDamageBlocked || 0) + incomingDmg;
      state.events.push({ type: 'dodge', uid: def.uid, unitId: def.unitId, x: def.x, z: def.z });
      return 0;
    }

    let dmg = incomingDmg;
    const defStats = getPlacementStatsPure(def);
    const mit = (!isUltimateKo && defStats && defStats.damageTakenMult < 1) ? defStats.damageTakenMult : 1.0;
    // Rubble / Mighty Rubble: takes reduced damage (50% base, 65% Mighty)
    if (mit < 1) {
      dmg = Math.max(1, Math.round(dmg * mit));
    }

    const prevHp = def.hp;
    def.hp = Math.max(0, def.hp - dmg);
    if (!isUltimateKo) {
      const actualTaken = Math.max(0, prevHp - def.hp);
      const blocked = Math.min(incomingDmg, Math.round(actualTaken / Math.max(0.05, mit)));
      def.roundDamageBlocked = (def.roundDamageBlocked || 0) + blocked;
    }
    if (def.hp <= 0) {
      def.alive = false;
      def.animState = 'ko';
      state.events.push({ type: 'defenderKo', uid: def.uid, unitId: def.unitId, x: def.x, z: def.z });
    }

    // Zuma / Mighty Zuma: reflects damage taken back to attacker
    const reflectRatio = defStats ? (defStats.reflectRatio || 0) : 0;
    if (!isUltimateKo && reflectRatio > 0 && dmg > 0 && attackerEnemy && attackerEnemy.alive) {
      const reflectDmg = Math.max(1, Math.round(dmg * reflectRatio));
      applyDamageToEnemy(state, attackerEnemy, reflectDmg, null, 0, 'zuma_reflect', def.uid);
      state.events.push({
        type: 'reflect',
        fromX: def.x,
        fromZ: def.z,
        toX: attackerEnemy.x,
        toZ: attackerEnemy.z,
        dmg: reflectDmg,
      });
    }
    return dmg;
  }

  function spawnOrRefreshAcidPool(state, x, z, ownerUid = null) {
    if (!Array.isArray(state.acidPools)) state.acidPools = [];
    // Each Humdinger can only have 1 acid pool active at a time; it persists for 5s until recast.
    if (ownerUid !== null && ownerUid !== undefined) {
      const ownActive = state.acidPools.find((p) => p.ownerUid === ownerUid && p.remainingSec > 0);
      if (ownActive) {
        return false;
      }
    } else {
      const overlap = state.acidPools.find((p) => dist2D(p.x, p.z, x, z) < 2.2);
      if (overlap) {
        overlap.x = x;
        overlap.z = z;
        overlap.remainingSec = 5.0;
        return false;
      }
    }
    state.acidPools.push({
      uid: state.nextPoolUid++,
      ownerUid: ownerUid !== null && ownerUid !== undefined ? ownerUid : null,
      x,
      z,
      radius: 2.35,
      remainingSec: 5.0,
      tickAccum: 0.24, // ticks every 0.25s so fast Scyther swarms cannot slip through between 1s ticks
      dps: 22,
    });
    return true;
  }

  function stepBattlePure(state, dt, rng = Math.random) {
    if (!state || state.status !== 'playing') return;
    const clampedDt = Math.max(0, Math.min(0.1, dt));
    if (clampedDt <= 0) return;

    if (state.phase === 'build') {
      state.buildTimerSec = Math.max(0, state.buildTimerSec - clampedDt);
      if (state.buildTimerSec <= 0) {
        startWaveCombatPure(state);
      }
      return;
    }

    state.combatElapsedSec += clampedDt;
    const nextEnrageStacks = getEnrageStacksPure(state.combatElapsedSec);
    if (nextEnrageStacks > (state.enrageStacks || 0)) {
      state.enrageStacks = nextEnrageStacks;
      const enrageMult = Math.pow(ENRAGE_DPS_GROWTH, nextEnrageStacks);
      const bonusPct = Math.round((enrageMult - 1) * 100);
      state.events.push({ type: 'enrage', stacks: nextEnrageStacks, mult: enrageMult });
      state.events.push({
        type: 'bossAlert',
        text: `Pokémon Enrage x${nextEnrageStacks}! (+${bonusPct}% DPS)`,
        duration: 2.6,
        icon: 'flame',
      });
    }
    const enrageMult = getEnrageMultiplierPure(state);
    const waveDef = getWaveDefinitionPure(state.wave);

    // 1. Drain wave spawn queue
    for (let i = state.spawnQueue.length - 1; i >= 0; i--) {
      const item = state.spawnQueue[i];
      if (state.combatElapsedSec >= item.delay) {
        const enemy = createEnemyFromSpec(
          state,
          item.speciesId,
          waveDef,
          item.laneIdx,
          Math.max(1, state.spawnQueue.length),
          item.powerScale || 1.0,
          rng,
          item.spawnOverride || null
        );
        state.enemies.push(enemy);
        state.spawnQueue.splice(i, 1);
      }
    }

    // 1b. Gholdengo Finale constant drip-feed: spawn 1 Gholdengo every 1.0s & advance cycles without waiting for prior spawns to die
    if (waveDef.isEndless) {
      state.endlessWaveTimer += clampedDt;
      while (state.ryderHp > 0 && state.combatElapsedSec >= (state.endlessNextSpawnSec ?? 1.0) - 1e-6) {
        if ((state.endlessCycleSpawned || 0) >= (state.endlessCycle || 1)) {
          state.endlessCycle = (state.endlessCycle || 1) + 1;
          state.endlessTier = state.endlessCycle - 1;
          state.endlessCycleSpawned = 0;
          state.events.push({
            type: 'finaleCycle',
            cycle: state.endlessCycle,
            count: state.endlessCycle,
            strengthMult: Math.pow(1.3, state.endlessCycle - 1),
          });
        }
        const spawnPower = Math.pow(1.3, Math.max(0, (state.endlessCycle || 1) - 1));
        const laneIdx = state.endlessTotalSpawned || 0;
        const scheduledSec = state.endlessNextSpawnSec ?? 1.0;
        state.endlessCycleSpawned = (state.endlessCycleSpawned || 0) + 1;
        state.endlessTotalSpawned = laneIdx + 1;
        state.endlessNextSpawnSec = scheduledSec + 1.0;
        const enemy = createEnemyFromSpec(
          state,
          'gholdengo',
          waveDef,
          laneIdx,
          Math.max(2, state.endlessCycle || 1),
          spawnPower,
          rng,
          null
        );
        state.enemies.push(enemy);
      }
    }

    const aliveEnemies = state.enemies.filter((e) => e.alive);
    const aliveDefenders = state.placements.filter((p) => p.alive);

    // Pre-pass defender buff/debuff timers so array order never skews Princess targeting
    for (let i = 0; i < aliveDefenders.length; i++) {
      const pl = aliveDefenders[i];
      pl.inspiredRemaining = Math.max(0, (pl.inspiredRemaining || 0) - clampedDt);
      pl.fearRemaining = Math.max(0, (pl.fearRemaining || 0) - clampedDt);
      pl.slowAtkRemaining = Math.max(0, (pl.slowAtkRemaining || 0) - clampedDt);
    }

    // Non-stacking Skye / Mighty Skye healing aura: each alive defender receives only the highest healPct in range
    const skyeBestHealByUid = new Map();
    for (let i = 0; i < aliveDefenders.length; i++) {
      const pl = aliveDefenders[i];
      if (pl.unitId !== 'skye' || (pl.fearRemaining || 0) > 0) continue;
      const unit = getPlacementStatsPure(pl);
      if (!unit) continue;
      const healRadius = unit.healRadius || SKYE_HEAL_RADIUS;
      const healPct = unit.healPct || 0.05;
      pl.healPulseTimer = (pl.healPulseTimer || 0) + clampedDt;
      for (let h = 0; h < aliveDefenders.length; h++) {
        const ally = aliveDefenders[h];
        if (!ally.alive) continue;
        if (dist2D(pl.x, pl.z, ally.x, ally.z) <= healRadius) {
          const prevPct = skyeBestHealByUid.get(ally.uid) || 0;
          if (healPct > prevPct) {
            skyeBestHealByUid.set(ally.uid, healPct);
          }
        }
      }
      if (pl.healPulseTimer >= 1.2) {
        pl.healPulseTimer -= 1.2;
        state.events.push({ type: 'healAura', x: pl.x, z: pl.z, radius: healRadius });
      }
    }
    for (let h = 0; h < aliveDefenders.length; h++) {
      const ally = aliveDefenders[h];
      const bestHealPct = skyeBestHealByUid.get(ally.uid) || 0;
      if (bestHealPct > 0 && ally.hp < ally.maxHp) {
        ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * bestHealPct * clampedDt);
      }
    }

    // 2. Step Defenders (+ Princess inspire, Chase 3x speed / Mighty skills, Mewtwo fear paralysis)
    for (let i = 0; i < aliveDefenders.length; i++) {
      const pl = aliveDefenders[i];
      const unit = getPlacementStatsPure(pl);
      if (!unit) continue;
      pl.atkCooldown = Math.max(0, pl.atkCooldown - clampedDt);
      pl.attackAnimTimer = Math.max(0, (pl.attackAnimTimer || 0) - clampedDt);

      // Frozen by Mewtwo Psychic Glare: cannot move or attack
      if ((pl.fearRemaining || 0) > 0) {
        pl.animState = 'idle';
        pl.attackAnimTimer = 0;
        continue;
      }

      // Princess skill: every 5s inspires the most expensive unbuffed alive ally (+30% atk speed for 5s)
      if (pl.unitId === 'princess') {
        pl.inspireCooldown = Math.max(0, (pl.inspireCooldown ?? 5.0) - clampedDt);
        if (pl.inspireCooldown <= 0) {
          const unbuffed = aliveDefenders.filter(
            (d) => d.uid !== pl.uid && d.alive && (d.inspiredRemaining || 0) <= 0
          );
          if (unbuffed.length > 0) {
            pl.inspireCooldown = 5.0;
            unbuffed.sort((a, b) => {
              const costA = a.investedCost || DEFENDER_MAP[a.unitId]?.cost || 0;
              const costB = b.investedCost || DEFENDER_MAP[b.unitId]?.cost || 0;
              const costDiff = costB - costA;
              if (costDiff !== 0) return costDiff;
              return (getPlacementStatsPure(b)?.atk || 0) - (getPlacementStatsPure(a)?.atk || 0);
            });
            const blessed = unbuffed[0];
            blessed.inspiredRemaining = 5.0;
            state.events.push({
              type: 'inspire',
              fromX: pl.x,
              fromZ: pl.z,
              toX: blessed.x,
              toZ: blessed.z,
              targetUid: blessed.uid,
            });
          } else {
            // All allies currently have Princess's buff; wait briefly until one needs refreshing
            pl.inspireCooldown = 0.25;
          }
        }
      }

      // Acquire target honoring unit's selected targetingMode ('nearest' | 'first' | 'strongest' | 'weakest')
      const mode = TARGETING_MODES.includes(pl.targetingMode) ? pl.targetingMode : 'nearest';
      const closest = findClosestTarget(pl.x, pl.z, aliveEnemies);
      let target = null;
      let dist = Infinity;
      if (mode === 'nearest') {
        if (pl.targetUid) {
          const locked = aliveEnemies.find((e) => e.uid === pl.targetUid);
          if (locked) {
            const lockedDist = dist2D(pl.x, pl.z, locked.x, locked.z);
            if (closest.target && closest.dist + 0.55 < lockedDist) {
              target = closest.target;
              dist = closest.dist;
            } else {
              target = locked;
              dist = lockedDist;
            }
          }
        }
        if (!target) {
          target = closest.target;
          dist = closest.dist;
        }
      } else {
        let bestInRange = null;
        let bestInRangeDist = Infinity;
        let firstFallback = null;
        let firstFallbackDist = Infinity;
        for (let ei = 0; ei < aliveEnemies.length; ei++) {
          const e = aliveEnemies[ei];
          const d = dist2D(pl.x, pl.z, e.x, e.z);
          if (!firstFallback || e.z > firstFallback.z + 1e-6 || (Math.abs(e.z - firstFallback.z) <= 1e-6 && d < firstFallbackDist)) {
            firstFallback = e;
            firstFallbackDist = d;
          }
          const edgeD = Math.max(0, d - (e.hitRadius || 0));
          if (edgeD > unit.range) continue;
          if (!bestInRange) {
            bestInRange = e;
            bestInRangeDist = d;
            continue;
          }
          let wins = false;
          if (mode === 'first') {
            wins = e.z > bestInRange.z + 1e-6 || (Math.abs(e.z - bestInRange.z) <= 1e-6 && d < bestInRangeDist);
          } else if (mode === 'strongest') {
            wins = e.hp > bestInRange.hp + 1e-6 || (Math.abs(e.hp - bestInRange.hp) <= 1e-6 && (e.maxHp > bestInRange.maxHp || (e.maxHp === bestInRange.maxHp && d < bestInRangeDist)));
          } else if (mode === 'weakest') {
            wins = e.hp < bestInRange.hp - 1e-6 || (Math.abs(e.hp - bestInRange.hp) <= 1e-6 && d < bestInRangeDist);
          }
          if (wins) {
            bestInRange = e;
            bestInRangeDist = d;
          }
        }
        if (bestInRange) {
          target = bestInRange;
          dist = bestInRangeDist;
        } else if (mode === 'first' && firstFallback) {
          target = firstFallback;
          dist = firstFallbackDist;
        } else {
          target = closest.target;
          dist = closest.dist;
        }
      }
      pl.targetUid = target ? target.uid : null;

      if (target) {
        pl.faceYaw = Math.atan2(target.x - pl.x, target.z - pl.z);
        const edgeDist = Math.max(0, dist - (target.hitRadius || 0));
        const canAttackNow = edgeDist <= unit.range;
        if (canAttackNow) {
          // Only stop & attack when firing or comfortably inside attack range;
          // if right on the outer edge between reloads, keep closing in smoothly so ranged units stay active,
          // while respecting Boss / Mini-Boss hitbox radius so units never step underneath them!
          const comfortablyInRange = edgeDist <= unit.range * 0.90 || pl.atkCooldown <= 0.14 || pl.attackAnimTimer > 0;
          if (!comfortablyInRange) {
            const dx = target.x - pl.x;
            const dz = target.z - pl.z;
            const len = Math.max(0.001, Math.hypot(dx, dz));
            const step = Math.min(len, unit.moveSpeed * clampedDt);
            pl.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, pl.x + (dx / len) * step));
            pl.z = Math.max(SPAWN_PORTAL_Z + 1.1, Math.min(RYDER_Z - 1.2, pl.z + (dz / len) * step));
            pl.animState = 'move';
          } else {
            pl.animState = 'attack';
            if (pl.atkCooldown <= 0) {
              const boostMult = (pl.inspiredRemaining || 0) > 0 ? 1.3 : 1.0;
              const slowMult = (pl.slowAtkRemaining || 0) > 0 ? 0.7 : 1.0;
              pl.atkCooldown = unit.attackInterval / (boostMult * slowMult);
              pl.attackAnimTimer = 0.28;
              const mult = getTriangleMultiplierPure(unit.combatClass, target.combatClass);
              const teamDmgMult = getTeamDamageMultPure(state);
              const rawDmg = unit.atk * mult * teamDmgMult;
              if (unit.combatClass === 'warrior') {
                // Instant melee strike (+ cleave if splashRadius > 0)
                applyDamageToEnemy(state, target, rawDmg, aliveEnemies, unit.splashRadius, pl.unitId, pl.uid);
              } else if (unit.projectileKind === 'laser') {
                // Mighty Chase sonic laser beam: instant beam strike + visible laser VFX
                const tx = target.x;
                const tz = target.z;
                applyDamageToEnemy(state, target, rawDmg, aliveEnemies, unit.splashRadius || 0, pl.unitId, pl.uid);
                state.events.push({
                  type: 'laser',
                  fromX: pl.x,
                  fromZ: pl.z,
                  toX: tx,
                  toZ: tz,
                  color: unit.projectileColor || '#38bdf8',
                });
              } else {
                // Visible ranged projectile
                state.projectiles.push({
                  uid: state.nextProjUid++,
                  fromUnitId: pl.unitId,
                  fromUid: pl.uid,
                  isMighty: Boolean(pl.isMighty),
                  bounceCount: unit.bounceCount || 0,
                  kind: unit.projectileKind,
                  color: unit.projectileColor,
                  x: pl.x,
                  y: 0.95,
                  z: pl.z,
                  targetUid: target.uid,
                  targetX: target.x,
                  targetZ: target.z,
                  speed: unit.combatClass === 'ranger' ? 12.5 : 10.5,
                  dmg: rawDmg,
                  splashRadius: unit.splashRadius || 0,
                  combatClass: unit.combatClass,
                  baseAtk: unit.atk * teamDmgMult,
                });
              }
            }
          }
        } else {
          // Map-wide aggression radius: keep moving until entering attack range of target!
          const dx = target.x - pl.x;
          const dz = target.z - pl.z;
          const len = Math.max(0.001, Math.hypot(dx, dz));
          const step = Math.min(len, unit.moveSpeed * clampedDt);
          pl.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, pl.x + (dx / len) * step));
          pl.z = Math.max(SPAWN_PORTAL_Z + 1.1, Math.min(RYDER_Z - 1.2, pl.z + (dz / len) * step));
          pl.animState = 'move';
        }
      } else if (state.spawnQueue.length > 0 || waveDef.isEndless) {
        // More enemies are mid-spawn: advance toward center-north portal lane instead of retreating south!
        const scoutX = pl.baseX * 0.65;
        const scoutZ = Math.min(pl.z, -2.5);
        const dScout = dist2D(pl.x, pl.z, scoutX, scoutZ);
        if (dScout > 0.2) {
          const step = Math.min(dScout, unit.moveSpeed * clampedDt);
          pl.x += ((scoutX - pl.x) / dScout) * step;
          pl.z += ((scoutZ - pl.z) / dScout) * step;
          pl.faceYaw = Math.atan2(scoutX - pl.x, scoutZ - pl.z);
          pl.animState = 'move';
        } else {
          pl.faceYaw = Math.PI;
          pl.animState = 'idle';
        }
      } else {
        // Walk calmly back to tile once the wave is empty
        const dHome = dist2D(pl.x, pl.z, pl.baseX, pl.baseZ);
        if (dHome > 0.08) {
          const step = Math.min(dHome, unit.moveSpeed * clampedDt);
          pl.x += ((pl.baseX - pl.x) / dHome) * step;
          pl.z += ((pl.baseZ - pl.z) / dHome) * step;
          pl.faceYaw = Math.atan2(pl.baseX - pl.x, pl.baseZ - pl.z);
          pl.animState = 'move';
        } else {
          pl.faceYaw = Math.PI;
          pl.animState = 'idle';
        }
      }
    }

    // 2b. Defender–Defender Anti-Collision Separation (prevents Robo-Dog & Turbot stacking on top of each other)
    const minDefSep = 1.28;
    for (let i = 0; i < aliveDefenders.length; i++) {
      for (let j = i + 1; j < aliveDefenders.length; j++) {
        const a = aliveDefenders[i];
        const b = aliveDefenders[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d < minDefSep) {
          if (d < 0.001) {
            dx = ((a.uid % 2 === 0) ? 1 : -1) * 0.1;
            dz = 0.02;
            d = Math.hypot(dx, dz);
          }
          const push = (minDefSep - d) * 0.45;
          const nx = dx / d;
          const nz = dz / d;
          a.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, a.x - nx * push));
          a.z = Math.max(SPAWN_PORTAL_Z + 1.1, Math.min(RYDER_Z - 1.2, a.z - nz * push));
          b.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, b.x + nx * push));
          b.z = Math.max(SPAWN_PORTAL_Z + 1.1, Math.min(RYDER_Z - 1.2, b.z + nz * push));
        }
      }
    }

    // 3. Step Projectiles (both Defender and Enemy ranged shots!)
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      if (pr.fromSide === 'enemy') {
        if (pr.targetKind === 'ryder') {
          pr.targetX = 0;
          pr.targetZ = RYDER_Z;
        } else {
          const liveDef = state.placements.find((p) => p.uid === pr.targetUid && p.alive);
          if (liveDef) {
            pr.targetX = liveDef.x;
            pr.targetZ = liveDef.z;
          }
        }
        const dx = pr.targetX - pr.x;
        const dz = pr.targetZ - pr.z;
        const d = Math.hypot(dx, dz);
        const step = pr.speed * clampedDt;
        if (d <= step + 0.28) {
          if (pr.targetKind === 'ryder') {
            if (state.ryderHp > 0) {
              const dmg = Math.max(1, Math.round(pr.dmg));
              state.ryderHp = Math.max(0, state.ryderHp - dmg);
              state.events.push({ type: 'ryderHit', dmg, ryderHp: state.ryderHp, x: 0, z: RYDER_Z });
              if (state.ryderHp <= 0) {
                state.enemies = state.enemies.filter((e) => e.alive);
                state.status = 'gameover';
                updateHighScoresOnState(state);
                state.events.push({ type: 'gameover', wave: state.wave, endlessKills: state.endlessKills });
                return;
              }
            }
          } else {
            const liveDef = state.placements.find((p) => p.uid === pr.targetUid && p.alive);
            if (liveDef) {
              const shooter = pr.fromEnemyUid ? state.enemies.find((en) => en.uid === pr.fromEnemyUid && en.alive) : null;
              if (pr.kind === 'chainLightning') {
                // Mega Raichu Y chain lightning bounce to up to 2 extra defenders
                const points = [{ x: pr.originX ?? liveDef.x, y: 1.1, z: pr.originZ ?? liveDef.z }];
                const hitUids = new Set([liveDef.uid]);
                damageDefenderPure(state, liveDef, pr.dmg, shooter);
                points.push({ x: liveDef.x, y: 0.9, z: liveDef.z });
                let prev = liveDef;
                for (let b = 0; b < 2; b++) {
                  const hop = state.placements
                    .filter((p) => p.alive && !hitUids.has(p.uid))
                    .map((p) => ({ p, d: dist2D(prev.x, prev.z, p.x, p.z) }))
                    .filter((row) => row.d <= 5.2)
                    .sort((a, b2) => a.d - b2.d)[0];
                  if (!hop) break;
                  hitUids.add(hop.p.uid);
                  const multBounce = b === 0 ? 0.975 : 0.675; // 25% reduced from 1.30 / 0.90
                  damageDefenderPure(state, hop.p, pr.dmg * multBounce, shooter);
                  points.push({ x: hop.p.x, y: 0.9, z: hop.p.z });
                  prev = hop.p;
                }
                state.events.push({ type: 'chainLightning', points, color: '#facc15' });
              } else {
                damageDefenderPure(state, liveDef, pr.dmg, shooter);
                if (pr.kind === 'lugiaWater') {
                  state.events.push({
                    type: 'waterSplash',
                    x: liveDef.x,
                    z: liveDef.z,
                    fromX: pr.originX ?? liveDef.x,
                    fromZ: pr.originZ ?? liveDef.z,
                  });
                }
              }
            }
          }
          state.projectiles.splice(i, 1);
        } else {
          pr.x += (dx / d) * step;
          pr.z += (dz / d) * step;
        }
        continue;
      }

      const liveTarget = state.enemies.find((e) => e.uid === pr.targetUid && e.alive);
      if (liveTarget) {
        pr.targetX = liveTarget.x;
        pr.targetZ = liveTarget.z;
      }
      const dx = pr.targetX - pr.x;
      const dz = pr.targetZ - pr.z;
      const d = Math.hypot(dx, dz);
      const step = pr.speed * clampedDt;
      const hitPad = liveTarget ? (liveTarget.hitRadius || 0) * 0.72 : 0;
      if (d <= step + 0.25 + hitPad) {
        const currentAlive = state.enemies.filter((e) => e.alive);
        if (liveTarget) {
          const mult = getTriangleMultiplierPure(pr.combatClass, liveTarget.combatClass);
          const dmg = pr.combatClass === 'neutral' ? pr.baseAtk : pr.baseAtk * mult;
          applyDamageToEnemy(state, liveTarget, dmg, currentAlive, pr.splashRadius, pr.fromUnitId, pr.fromUid);
          // Katie: slows hit enemy attack speed by 30%
          if (pr.fromUnitId === 'katie') {
            if (liveTarget.alive) liveTarget.slowAtkRemaining = 4.0;
            if (pr.splashRadius > 0) {
              for (const e of currentAlive) {
                if (e.alive && e.uid !== liveTarget.uid && dist2D(e.x, e.z, liveTarget.x, liveTarget.z) <= pr.splashRadius) {
                  e.slowAtkRemaining = 4.0;
                }
              }
            }
          }
          // Rocky / Mighty Rocky: attack bounces to extra enemy units (2 base, 4 Mighty)
          if (pr.fromUnitId === 'rocky') {
            const maxBounces = pr.bounceCount || (pr.isMighty ? 4 : 2);
            const bounceMults = pr.isMighty ? [0.78, 0.62, 0.50, 0.40] : [0.72, 0.52];
            const bounced = [liveTarget];
            const hitIds = new Set([liveTarget.uid]);
            let prevE = liveTarget;
            for (let b = 0; b < maxBounces; b++) {
              const nextHop = currentAlive
                .filter((e) => e.alive && !hitIds.has(e.uid))
                .map((e) => ({ e, d: dist2D(prevE.x, prevE.z, e.x, e.z) }))
                .filter((row) => row.d <= (pr.isMighty ? 6.4 : 5.5))
                .sort((a, b2) => a.d - b2.d)[0];
              if (!nextHop) break;
              hitIds.add(nextHop.e.uid);
              const bounceMult = bounceMults[b] || 0.4;
              const hopTri = getTriangleMultiplierPure(pr.combatClass, nextHop.e.combatClass);
              applyDamageToEnemy(state, nextHop.e, pr.baseAtk * hopTri * bounceMult, null, 0, 'rocky_bounce', pr.fromUid);
              bounced.push(nextHop.e);
              prevE = nextHop.e;
            }
            if (bounced.length > 1) {
              state.events.push({
                type: 'chainLightning',
                points: bounced.map((be) => ({ x: be.x, y: 0.9, z: be.z })),
                color: pr.isMighty ? '#22c55e' : '#4ade80',
              });
            }
          }
          // Humdinger: drops 1 active 5s acid pool at target impact until expired
          if (pr.fromUnitId === 'humdinger') {
            spawnOrRefreshAcidPool(state, liveTarget.x, liveTarget.z, pr.fromUid);
          }
          // Marshall: extra visible fire AOE ring
          if (pr.fromUnitId === 'marshall') {
            state.events.push({ type: 'marshallBlast', x: liveTarget.x, z: liveTarget.z, radius: pr.splashRadius || 2.85 });
          }
        } else if (pr.splashRadius > 0) {
          const splashMult = pr.fromUnitId === 'marshall' ? 0.78 : 1.0;
          for (const e of currentAlive) {
            if (e.alive && dist2D(e.x, e.z, pr.targetX, pr.targetZ) <= pr.splashRadius) {
              const mult = pr.combatClass === 'neutral' ? 1 : getTriangleMultiplierPure(pr.combatClass, e.combatClass);
              applyDamageToEnemy(state, e, pr.baseAtk * mult * splashMult, [], 0, pr.fromUnitId, pr.fromUid);
              if (pr.fromUnitId === 'katie' && e.alive) e.slowAtkRemaining = 4.0;
            }
          }
          if (pr.fromUnitId === 'marshall') {
            state.events.push({ type: 'marshallBlast', x: pr.targetX, z: pr.targetZ, radius: pr.splashRadius || 2.85 });
          }
          if (pr.fromUnitId === 'humdinger') {
            spawnOrRefreshAcidPool(state, pr.targetX, pr.targetZ, pr.fromUid);
          }
        } else if (pr.fromUnitId === 'humdinger') {
          spawnOrRefreshAcidPool(state, pr.targetX, pr.targetZ, pr.fromUid);
        }
        state.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / d) * step;
        pr.z += (dz / d) * step;
      }
    }

    // 3b. Step Humdinger Acid Pools (non-stacking: each enemy inside any pool takes damage every 0.25s)
    if (Array.isArray(state.acidPools) && state.acidPools.length > 0) {
      const damagedThisStep = new Set();
      const tickInterval = 0.25;
      for (let pIdx = state.acidPools.length - 1; pIdx >= 0; pIdx--) {
        const pool = state.acidPools[pIdx];
        pool.remainingSec -= clampedDt;
        pool.tickAccum = (pool.tickAccum || 0) + clampedDt;
        if (pool.tickAccum >= tickInterval) {
          pool.tickAccum -= tickInterval;
          for (const e of aliveEnemies) {
            if (!e.alive || damagedThisStep.has(e.uid)) continue;
            if (dist2D(e.x, e.z, pool.x, pool.z) <= pool.radius + (e.hitRadius || 0) * 0.5) {
              damagedThisStep.add(e.uid);
              const acidMult = e.acidWeaknessMult || 1.0;
              applyDamageToEnemy(state, e, pool.dps * tickInterval * acidMult, null, 0, 'humdinger_acid', pool.ownerUid);
            }
          }
        }
        if (pool.remainingSec <= 0) {
          state.acidPools.splice(pIdx, 1);
        }
      }
    }

    // 4. Step Enemies (March smoothly onto battle lane -> engage defenders -> break through to Ryder!)
    for (let i = 0; i < aliveEnemies.length; i++) {
      const e = aliveEnemies[i];
      if (!e.alive) continue;
      e.slowAtkRemaining = Math.max(0, (e.slowAtkRemaining || 0) - clampedDt);
      e.atkCooldown = Math.max(0, e.atkCooldown - clampedDt);
      e.attackAnimTimer = Math.max(0, (e.attackAnimTimer || 0) - clampedDt);
      e.earthquakeAnimTimer = Math.max(0, (e.earthquakeAnimTimer || 0) - clampedDt);
      e.knockbackCooldown = Math.max(0, (e.knockbackCooldown || 0) - clampedDt);
      const prevX = e.x;
      const prevZ = e.z;
      const atkIntervalMult = (e.slowAtkRemaining || 0) > 0 ? 1 / 0.70 : 1.0; // Katie 30% attack-speed slow
      const effAtkInterval = e.attackInterval * atkIntervalMult;

      // Mega Blastoise AOE Earthquake every 5s (+50% radius = 4.41, equal to 1x normal auto-attack damage * enrage)
      if (e.speciesId === 'mega-blastoise' && e.z >= -12.0) {
        e.earthquakeTimer = (e.earthquakeTimer || 0) + clampedDt;
        if (e.earthquakeTimer >= 5.0) {
          e.earthquakeTimer -= 5.0;
          e.earthquakeAnimTimer = 0.85;
          const eqRadius = MEGA_BLASTOISE_EQ_RADIUS;
          const eqDmg = Math.max(1, Math.round(e.atk * enrageMult));
          for (const def of state.placements) {
            if (!def.alive) continue;
            if (dist2D(e.x, e.z, def.x, def.z) <= eqRadius) {
              damageDefenderPure(state, def, eqDmg, e);
            }
          }
          // Ryder is immune to special abilities (cannot be damaged by Mega Blastoise Earthquake)
          state.events.push({ type: 'earthquake', x: e.x, z: e.z, radius: eqRadius });
        }
      }

      // Lugia Mini-Boss Skill: every 7s sends a top-to-bottom tidal wave dealing 25 damage (* enrage) to all alive Paw Patrol units
      if (e.speciesId === 'lugia') {
        e.lugiaWaveTimer = (e.lugiaWaveTimer || 0) + clampedDt;
        if (e.lugiaWaveTimer >= 7.0) {
          e.lugiaWaveTimer -= 7.0;
          e.attackAnimTimer = 0.55;
          const waveDmg = Math.max(1, Math.round(25 * enrageMult));
          for (const def of state.placements) {
            if (!def.alive) continue;
            damageDefenderPure(state, def, waveDmg, e);
          }
          // Ryder is immune to special abilities (cannot be damaged by Lugia's tidal wave)
          state.events.push({ type: 'lugiaWave', x: e.x, z: e.z, dmg: waveDmg });
          state.events.push({
            type: 'bossAlert',
            text: `Lugia unleashes a Tidal Wave! (-${waveDmg} HP)`,
            duration: 2.2,
            icon: 'battle',
          });
        }
      }

      // Mega Gardevoir Skill: Dazzling Gleam every 5s heals all alive Pokémon +10% max HP & deals small AoE damage
      if (e.speciesId === 'mega-gardevoir' && e.z >= -12.0) {
        e.dazzlingGleamTimer = (e.dazzlingGleamTimer || 0) + clampedDt;
        if (e.dazzlingGleamTimer >= 5.0) {
          e.dazzlingGleamTimer -= 5.0;
          e.attackAnimTimer = 0.45;
          const gleamRadius = 5.0;
          let healedCount = 0;
          const healedTargets = [];
          for (const ally of state.enemies) {
            if (!ally.alive) continue;
            const prevHp = ally.hp;
            ally.hp = Math.min(ally.maxHp, Math.round(ally.hp + ally.maxHp * 0.10));
            if (ally.hp > prevHp) healedCount += 1;
            healedTargets.push({ x: ally.x, z: ally.z, radius: ally.isBoss ? 2.6 : 1.55 });
          }
          const gleamDmg = Math.max(1, Math.round(e.atk * 0.35 * enrageMult));
          for (const def of state.placements) {
            if (!def.alive) continue;
            if (dist2D(e.x, e.z, def.x, def.z) <= gleamRadius) {
              damageDefenderPure(state, def, gleamDmg, e);
            }
          }
          state.events.push({
            type: 'dazzlingGleam',
            x: e.x,
            z: e.z,
            radius: gleamRadius,
            healedCount,
            healedTargets,
          });
          state.events.push({
            type: 'bossAlert',
            text: 'Mega Gardevoir is healing her team! (+10% HP)',
            duration: 2.4,
            icon: 'mage',
            variant: 'heal',
          });
        }
      }

      // Mewtwo Mini-Boss Skill: Psychic Glare every 5s paralyzes 1/3 of alive Paw Patrol units for 5s
      if (e.speciesId === 'mewtwo') {
        const glarePeriod = 5.0;
        const warnAt = 4.0; // 1s before attack
        if ((e.psychicGlareAfterTimer || 0) > 0) {
          e.psychicGlareAfterTimer -= clampedDt;
          if (e.psychicGlareAfterTimer <= 0) {
            e.psychicGlareAfterTimer = 0;
            if (state.placements.some((p) => p.alive && (p.fearRemaining || 0) > 0)) {
              state.events.push({
                type: 'bossAlert',
                text: 'Some of the team are afraid!',
                duration: 2.2,
                icon: 'mage',
              });
            }
          }
        }
        e.psychicGlareCycle = (e.psychicGlareCycle || 0) + clampedDt;
        if (!e.psychicGlareWarned && e.psychicGlareCycle >= warnAt) {
          e.psychicGlareWarned = true;
          state.events.push({
            type: 'bossAlert',
            text: 'Mewtwo uses psychic glare!',
            duration: 1.6,
            icon: 'mage',
          });
        }
        if (e.psychicGlareCycle >= glarePeriod) {
          e.psychicGlareCycle -= glarePeriod;
          e.psychicGlareWarned = false;
          const liveDefs = state.placements.filter((p) => p.alive);
          if (liveDefs.length > 0) {
            const pool = liveDefs.slice();
            const rollFn = typeof rng === 'function' ? rng : Math.random;
            for (let k = pool.length - 1; k > 0; k--) {
              const swapIdx = Math.floor(rollFn() * (k + 1));
              const tmp = pool[k];
              pool[k] = pool[swapIdx];
              pool[swapIdx] = tmp;
            }
            const targetCount = Math.max(1, Math.round(pool.length / 3));
            const chosen = pool.slice(0, targetCount);
            for (const targetDef of chosen) {
              targetDef.fearRemaining = 5.0;
              targetDef.animState = 'idle';
              targetDef.attackAnimTimer = 0;
            }
            e.attackAnimTimer = 0.35;
            e.psychicGlareAfterTimer = 1.0; // 1s after attack -> "Some of the team are afraid!"
            state.events.push({
              type: 'psychicGlare',
              fromX: e.x,
              fromZ: e.z,
              targets: chosen.map((d) => ({ uid: d.uid, x: d.x, z: d.z })),
            });
          }
        }
      }

      // Mega Rayquaza Hyper Beam (+30% timing speed: ~5.385s cycle, warn 3s at 2.385s -> instant-KO furthest defender)
      if (e.speciesId === 'mega-rayquaza') {
        const hyperBeamPeriod = 7.0 / 1.3;
        const warnAt = Math.max(0.5, hyperBeamPeriod - 3.0);
        e.hyperBeamCycle = (e.hyperBeamCycle || 0) + clampedDt;
        if (!e.hyperBeamWarned && e.hyperBeamCycle >= warnAt) {
          e.hyperBeamWarned = true;
          state.events.push({ type: 'bossAlert', text: 'preparing ultimate attack...', duration: 3.0, icon: 'battle' });
        }
        if (e.hyperBeamCycle >= hyperBeamPeriod) {
          e.hyperBeamCycle -= hyperBeamPeriod;
          e.hyperBeamWarned = false;
          const liveDefs = state.placements.filter((p) => p.alive);
          if (liveDefs.length > 0) {
            let furthestDef = liveDefs[0];
            let maxD = -1;
            for (const d of liveDefs) {
              const dd = dist2D(e.x, e.z, d.x, d.z);
              if (dd > maxD) {
                maxD = dd;
                furthestDef = d;
              }
            }
            const koX = furthestDef.x;
            const koZ = furthestDef.z;
            damageDefenderPure(state, furthestDef, furthestDef.hp + 99999, e, { isUltimateKo: true });
            state.events.push({ type: 'hyperBeam', fromX: e.x, fromZ: e.z, toX: koX, toZ: koZ });
          }
          state.events.push({ type: 'bossAlert', text: 'unleashing hyper beam!', duration: 2.0, icon: 'flame' });
        }
      }

      // Find nearest defender blocking path (ahead or beside enemy, padded by Boss hitbox radius)
      let engageDef = null;
      let engageDist = Infinity;
      const flankBackPad = 2.2 + (e.hitRadius || 0);
      const currentAliveDefs = state.placements.filter((p) => p.alive);
      for (let j = 0; j < currentAliveDefs.length; j++) {
        const def = currentAliveDefs[j];
        if (def.z >= e.z - flankBackPad) {
          const d = dist2D(e.x, e.z, def.x, def.z);
          if (d < engageDist) {
            engageDist = d;
            engageDef = def;
          }
        }
      }

      const distToRyder = dist2D(e.x, e.z, 0, RYDER_Z);
      const ryderAttackDist = e.combatClass === 'warrior' ? Math.max(2.75, e.range) : e.range;
      // Lugia stops only ~10% down the battlefield from spawn portal (z = -10.2) and attacks on the ground;
      // other ranged Pokémon step past z = -8.0 unless already tightly engaged.
      const canHoldAndShoot = e.speciesId === 'lugia'
        ? e.z >= -10.2
        : (e.z >= -8.0 || engageDist <= 2.5 + (e.hitRadius || 0));
      let activelyAttacking = false;

      // Did enemy reach Ryder within its normal attack range without a defender blocking it?
      e.laserActive = false;
      e.isAttackingRyder = false;
      if (canHoldAndShoot && distToRyder <= ryderAttackDist && (!engageDef || engageDist > e.range)) {
        activelyAttacking = true;
        e.isAttackingRyder = true;
        e.faceYaw = Math.atan2(-e.x, RYDER_Z - e.z);
        if (e.isContinuousLaser) {
          e.laserActive = true;
          e.laserTargetKind = 'ryder';
          e.laserTargetUid = null;
          e.laserTargetX = 0;
          e.laserTargetZ = RYDER_Z;
        }
        if (e.atkCooldown <= 0) {
          e.atkCooldown = effAtkInterval;
          e.attackAnimTimer = e.speciesId === 'lugia' ? 0.42 : 0.25;
          const autoMult = e.speciesId === 'mega-blastoise' ? 0.70 : 1.0;
          const dmg = Math.max(1, Math.round(e.atk * autoMult * enrageMult));
          if (e.combatClass === 'warrior' || e.isContinuousLaser) {
            state.ryderHp = Math.max(0, state.ryderHp - dmg);
            state.events.push({ type: 'ryderHit', dmg, ryderHp: state.ryderHp, x: 0, z: RYDER_Z });
            if (state.ryderHp <= 0) {
              state.enemies = state.enemies.filter((en) => en.alive);
              state.status = 'gameover';
              updateHighScoresOnState(state);
              state.events.push({ type: 'gameover', wave: state.wave, endlessKills: state.endlessKills });
              return;
            }
          } else {
            const projKind =
              e.speciesId === 'lugia'
                ? 'lugiaWater'
                : e.speciesId === 'charizard'
                  ? 'fire'
                  : 'enemyShot';
            const projColor =
              e.speciesId === 'lugia'
                ? '#38bdf8'
                : e.speciesId === 'charizard'
                  ? '#f97316'
                  : (TRIANGLE[e.combatClass]?.color || '#facc15');
            state.projectiles.push({
              uid: state.nextProjUid++,
              fromSide: 'enemy',
              fromEnemyUid: e.uid,
              kind: projKind,
              color: projColor,
              originX: e.x,
              originZ: e.z,
              x: e.x,
              y: e.speciesId === 'lugia' ? 1.55 : e.speciesId === 'charizard' ? 1.25 : 0.85,
              z: e.z,
              targetKind: 'ryder',
              targetX: 0,
              targetZ: RYDER_Z,
              speed: e.speciesId === 'lugia' ? 12.5 : 14.5,
              dmg,
            });
          }
        }
      } else if (engageDef && engageDist <= e.range && canHoldAndShoot) {
        // Battle blocking Paw Patrol defender!
        activelyAttacking = true;
        e.faceYaw = Math.atan2(engageDef.x - e.x, engageDef.z - e.z);
        if (e.isContinuousLaser) {
          e.laserActive = true;
          e.laserTargetKind = 'defender';
          e.laserTargetUid = engageDef.uid;
          e.laserTargetX = engageDef.x;
          e.laserTargetZ = engageDef.z;
        }
        if (e.atkCooldown <= 0) {
          e.atkCooldown = effAtkInterval;
          e.attackAnimTimer = e.speciesId === 'lugia' ? 0.42 : 0.25;
          const defSpec = DEFENDER_MAP[engageDef.unitId];
          const mult = defSpec ? getTriangleMultiplierPure(e.combatClass, defSpec.combatClass) : 1;
          const autoMult = e.speciesId === 'mega-blastoise' ? 0.70 : 1.0;
          const dmg = Math.max(1, Math.round(e.atk * mult * autoMult * enrageMult));
          if (e.combatClass === 'warrior') {
            damageDefenderPure(state, engageDef, dmg, e);
            if (e.speciesId === 'mega-blastoise') {
              state.events.push({ type: 'megaBlastoiseMelee', x: engageDef.x, z: engageDef.z, fromX: e.x, fromZ: e.z });
            }
            // Tyranitar knockback skill (Round 15 special move ONLY): pushes nearby blocking defenders to the back of the wave
            if (e.hasKnockback && e.knockbackCooldown <= 0) {
              e.knockbackCooldown = 2.8;
              const pushed = [];
              const kbBackZ = 5.35; // Back of the enlarged 5x6 wave grid
              for (const def of state.placements) {
                if (!def.alive) continue;
                if (dist2D(e.x, e.z, def.x, def.z) <= e.range + 1.15) {
                  const targetBackZ = Math.min(RYDER_Z - 1.35, Math.max(def.z + 1.8, kbBackZ));
                  if (targetBackZ > def.z + 0.25) {
                    def.z = targetBackZ;
                    def.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, def.baseX));
                    def.animState = 'move';
                    pushed.push({ uid: def.uid, x: def.x, z: def.z });
                  }
                }
              }
              if (pushed.length > 0) {
                state.events.push({ type: 'tyranitarKnockback', fromX: e.x, fromZ: e.z, targets: pushed });
              }
            }
          } else if (e.isContinuousLaser) {
            damageDefenderPure(state, engageDef, dmg, e);
          } else {
            const projKind =
              e.speciesId === 'mega-raichu-y'
                ? 'chainLightning'
                : e.speciesId === 'lugia'
                  ? 'lugiaWater'
                  : e.speciesId === 'charizard'
                    ? 'fire'
                    : 'enemyShot';
            const projColor =
              e.speciesId === 'lugia'
                ? '#38bdf8'
                : e.speciesId === 'mega-raichu-y'
                  ? '#facc15'
                  : e.speciesId === 'charizard'
                    ? '#f97316'
                    : (TRIANGLE[e.combatClass]?.color || '#facc15');
            state.projectiles.push({
              uid: state.nextProjUid++,
              fromSide: 'enemy',
              fromEnemyUid: e.uid,
              kind: projKind,
              color: projColor,
              originX: e.x,
              originZ: e.z,
              x: e.x,
              y: e.speciesId === 'lugia' ? 1.55 : e.speciesId === 'charizard' ? 1.25 : 0.85,
              z: e.z,
              targetKind: 'defender',
              targetUid: engageDef.uid,
              targetX: engageDef.x,
              targetZ: engageDef.z,
              speed: e.speciesId === 'lugia' ? 12.5 : 14.5,
              dmg,
            });
          }
        }
      } else {
        // March toward blocking frontline defender, outer flank lane (for flankers), or straight toward Ryder
        let targetX = e.isFlanker && e.z < 2.2 ? e.x * 0.92 : 0;
        let targetZ = RYDER_Z;
        if (engageDef && engageDist <= 4.6 && canHoldAndShoot) {
          targetX = engageDef.x;
          targetZ = engageDef.z;
        }
        const dx = targetX - e.x;
        const dz = targetZ - e.z;
        const len = Math.max(0.001, Math.hypot(dx, dz));
        const step = Math.min(len, e.speed * clampedDt);
        e.x += (dx / len) * step;
        e.z += (dz / len) * step;
        e.faceYaw = Math.atan2(dx, dz);
      }

      // Anti-stuck watchdog: if an enemy isn't actively attacking and made near-zero progress, steer laterally + south!
      const moved = Math.hypot(e.x - prevX, e.z - prevZ);
      if (activelyAttacking) {
        e._stallTimer = 0;
      } else if (moved < e.speed * clampedDt * 0.25) {
        e._stallTimer = (e._stallTimer || 0) + clampedDt;
        if (e._stallTimer > 0.75) {
          const dir = (e.uid % 2 === 0 ? 1 : -1);
          e.x += dir * e.speed * 0.85 * clampedDt;
          e.z += e.speed * 0.75 * clampedDt;
        }
      } else {
        e._stallTimer = 0;
      }

      e.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, e.x));
      e.z = Math.max(SPAWN_PORTAL_Z - 1.5, Math.min(RYDER_Z - 0.5, e.z));
    }

    // 4b. Enemy–Enemy Anti-Collision Separation (keeps packs spread smoothly without clumping/jamming)
    for (let i = 0; i < aliveEnemies.length; i++) {
      const a = aliveEnemies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < aliveEnemies.length; j++) {
        const b = aliveEnemies[j];
        if (!b.alive) continue;
        const baseSep = 0.82 * Math.sqrt((a.scale || 1) * (b.scale || 1));
        const bossPad = Math.max(a.hitRadius || 0, b.hitRadius || 0) * 0.55;
        const minEnemySep = Math.max(baseSep, bossPad + 0.85);
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d < minEnemySep) {
          if (d < 0.001) {
            dx = ((a.uid % 2 === 0) ? 1 : -1) * 0.1;
            dz = 0.05;
            d = Math.hypot(dx, dz);
          }
          const push = (minEnemySep - d) * 0.42;
          const nx = dx / d;
          const nz = dz / d;
          a.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, a.x - nx * push));
          a.z = Math.max(SPAWN_PORTAL_Z - 1.5, Math.min(RYDER_Z - 0.5, a.z - nz * push));
          b.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, b.x + nx * push));
          b.z = Math.max(SPAWN_PORTAL_Z - 1.5, Math.min(RYDER_Z - 0.5, b.z + nz * push));
        }
      }
    }

    // 4c. Defender–Boss/Mini-Boss Hitbox Separation (keeps Paw Patrol units outside giant Boss silhouettes!)
    for (let i = 0; i < aliveEnemies.length; i++) {
      const boss = aliveEnemies[i];
      const hitRad = boss.hitRadius || 0;
      if (hitRad <= 0) continue;
      const minSep = hitRad + 0.75;
      for (let j = 0; j < aliveDefenders.length; j++) {
        const def = aliveDefenders[j];
        let dx = def.x - boss.x;
        let dz = def.z - boss.z;
        let d = Math.hypot(dx, dz);
        if (d < minSep) {
          if (d < 0.01) {
            dx = (def.uid % 2 === 0 ? 1 : -1) * 0.35;
            dz = 0.94;
            d = Math.hypot(dx, dz);
          }
          const overlap = minSep - d;
          const nx = dx / d;
          const nz = dz / d;
          def.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, def.x + nx * overlap * 0.85));
          def.z = Math.max(SPAWN_PORTAL_Z + 1.1, Math.min(RYDER_Z - 1.2, def.z + nz * overlap * 0.85));
          boss.x = Math.max(-LANE_X_BOUND, Math.min(LANE_X_BOUND, boss.x - nx * overlap * 0.15));
          boss.z = Math.max(SPAWN_PORTAL_Z - 1.5, Math.min(RYDER_Z - 0.5, boss.z - nz * overlap * 0.15));
        }
      }
    }

    // 5. Ryder King Self-Heal Regen + Defense Attack (targets weakest enemy by HP first within range!)
    const ryderRegen = getRyderRegenRatePure(state);
    if (ryderRegen > 0 && state.ryderHp > 0 && state.ryderHp < state.ryderMaxHp) {
      state.ryderHp = Math.min(state.ryderMaxHp, state.ryderHp + state.ryderMaxHp * ryderRegen * clampedDt);
    }
    state.ryderAtkCooldown = Math.max(0, state.ryderAtkCooldown - clampedDt);
    const ryderTargetSearch = findWeakestEnemyInRangePure(
      0,
      RYDER_Z,
      RYDER_KING_CONFIG.range,
      state.enemies.filter((e) => e.alive),
      true
    );
    if (ryderTargetSearch.target) {
      const teamDmgMult = getTeamDamageMultPure(state);
      const ryderEffectiveAtk = state.ryderAtk * teamDmgMult;
      state.ryderFaceYaw = Math.atan2(ryderTargetSearch.target.x, ryderTargetSearch.target.z - RYDER_Z);
      if (state.ryderAtkCooldown <= 0) {
        state.ryderAtkCooldown = RYDER_KING_CONFIG.attackInterval;
        state.projectiles.push({
          uid: state.nextProjUid++,
          fromUnitId: 'ryder',
          kind: 'magic',
          color: '#38bdf8',
          x: 0,
          y: 1.5,
          z: RYDER_Z - 0.5,
          targetUid: ryderTargetSearch.target.uid,
          targetX: ryderTargetSearch.target.x,
          targetZ: ryderTargetSearch.target.z,
          speed: 17,
          dmg: ryderEffectiveAtk,
          splashRadius: RYDER_KING_CONFIG.splashRadius,
          combatClass: 'neutral',
          baseAtk: ryderEffectiveAtk,
        });
      }
    } else {
      state.ryderFaceYaw = Math.PI;
    }

    // Prune dead enemies cleanly
    state.enemies = state.enemies.filter((e) => e.alive);

    // 6. Standard Wave Clear check (Gholdengo Finale runs continuously via 1b drip feed)
    if (!waveDef.isEndless && state.spawnQueue.length === 0 && state.enemies.length === 0 && state.ryderHp > 0) {
      advanceToNextWaveBuildPure(state);
    }
  }

  function applyDamageToEnemy(state, target, dmg, aliveEnemies, splashRadius, sourceUnitId, sourceUid = null) {
    if (!target || !target.alive) return;
    const hitSingle = (e, amount) => {
      if (!e.alive) return;
      const actualDmg = Math.min(e.hp, Math.max(0, amount));
      e.hp = Math.max(0, e.hp - amount);
      if (sourceUid !== null && sourceUid !== undefined && actualDmg > 0 && Array.isArray(state.placements)) {
        const srcPl = state.placements.find((p) => p.uid === sourceUid);
        if (srcPl) {
          srcPl.roundDamageDealt = (srcPl.roundDamageDealt || 0) + actualDmg;
        }
      }
      if (e.hp <= 0) {
        e.alive = false;
        const killBonus = sourceUnitId === 'ryder' ? getRyderKillGoldBonusPure(state) : 0;
        const awardedGold = e.gold + killBonus;
        state.gold += awardedGold;
        state.totalKills += 1;
        if (state.wave >= ENDLESS_WAVE_NUM) {
          state.endlessKills += 1;
          updateHighScoresOnState(state);
        }
        state.events.push({
          type: 'kill',
          speciesId: e.speciesId,
          gold: awardedGold,
          x: e.x,
          z: e.z,
          by: sourceUnitId,
        });
      }
    };

    hitSingle(target, dmg);
    if (splashRadius > 0 && Array.isArray(aliveEnemies)) {
      const splashMult = sourceUnitId === 'marshall' ? 0.78 : 0.58;
      for (let i = 0; i < aliveEnemies.length; i++) {
        const other = aliveEnemies[i];
        if (!other.alive || other.uid === target.uid) continue;
        if (dist2D(other.x, other.z, target.x, target.z) <= splashRadius) {
          hitSingle(other, dmg * splashMult);
        }
      }
    }
  }

  function isTileRecommendedForClass(combatClass, row) {
    if (combatClass === 'warrior') return row <= 2;
    return row >= 3;
  }

  const exported = {
    SAVE_KEY,
    MODEL_CACHE_NAME,
    GRID_COLS,
    GRID_ROWS,
    BUILD_DURATION_SEC,
    MAX_STORY_WAVES,
    ENDLESS_WAVE_NUM,
    STARTING_GOLD,
    INTEREST_RATE,
    TARGETING_MODES,
    TARGETING_MODE_LABELS,
    ENRAGE_INTERVAL_SEC,
    ENRAGE_DPS_GROWTH,
    SHINY_CHANCE,
    POKEMON_SIZE_MULT,
    ENEMY_HP_DIFFICULTY_MULT,
    SPAWN_GOLD_MULT,
    SPAWN_PORTAL_Z,
    RYDER_Z,
    RYDER_ENGAGE_Z,
    SKYE_HEAL_RADIUS,
    MEGA_BLASTOISE_EQ_RADIUS,
    LANE_X_BOUND,
    TRIANGLE,
    TRIANGLE_STRONG_MULT,
    TRIANGLE_WEAK_MULT,
    DEFENDER_UNITS,
    DEFENDER_MAP,
    getMightyUpgradeCostPure,
    getPlacementStatsPure,
    canUpgradeMightyPure,
    upgradePlacementToMightyPure,
    setPlacementTargetingModePure,
    cyclePlacementTargetingModePure,
    computeInterestBonusPure,
    getEnrageStacksPure,
    getEnrageMultiplierPure,
    RYDER_KING_CONFIG,
    RYDER_UPGRADES,
    getRyderRegenRatePure,
    getTeamDamageMultPure,
    getRyderKillGoldBonusPure,
    getRyderUpgradeNextPure,
    canUpgradeRyderPure,
    upgradeRyderPure,
    POKEMON_CATALOG,
    POKEMON_MAP,
    WAVES,
    getTriangleMultiplierPure,
    getRyderMaxHpPure,
    getRyderAtkPure,
    computeDefenderPowerScore,
    getWaveDefinitionPure,
    getEnemyHitRadiusPure,
    getEnemyTargetHeightPure,
    createEnemyFromSpec,
    tileToWorldPosPure,
    loadHighScoresPure,
    serializeHighScoresPure,
    createInitialGameStatePure,
    getPlacementAtTilePure,
    placeUnitOnGridPure,
    movePlacementPure,
    sellPlacementPure,
    findWeakestEnemyInRangePure,
    damageDefenderPure,
    startWaveCombatPure,
    respawnAllDefendersPure,
    pickEndlessSpeciesPure,
    stepBattlePure,
    isTileRecommendedForClass,
  };

  root.PawPokeRules = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

// Pure game rules, ball physics, star appraisal, and buddy follower kinematics.
// Works directly in browser (<script>) and in Node unit tests (via global/CommonJS export).
(function (root) {
  const NATURES = [
    { name: 'Jolly', desc: 'Cheerful & bouncy' },
    { name: 'Brave', desc: 'Bold & heroic' },
    { name: 'Sleepy', desc: 'Cozy & yawning' },
    { name: 'Sassy', desc: 'Cheeky & playful' },
    { name: 'Timid', desc: 'Sweet & shy' },
    { name: 'Fierce', desc: 'Spirited & roaring' },
  ];

  const BALL_CONFIG = {
    poke: { key: 'poke', label: 'Poké', color: '#ef4444', catchRate: 0.25, maxCount: 10, respawnSec: 10 },
    great: { key: 'great', label: 'Great', color: '#2563eb', stripe: '#ef4444', catchRate: 0.4, maxCount: 10, respawnSec: 30 },
    ultra: { key: 'ultra', label: 'Ultra', color: '#1e293b', stripe: '#facc15', catchRate: 0.65, maxCount: 10, respawnSec: 300 },
    master: { key: 'master', label: 'Master', color: '#7e22ce', stripe: '#ec4899', catchRate: 1.0, maxCount: 10, respawnSec: 1200 },
  };

  const BALL_ORDER = ['poke', 'great', 'ultra', 'master'];

  const BERRY_CONFIG = {
    oran: { key: 'oran', label: 'Oran', bonus: 0.05, color: '#38bdf8', maxCount: Infinity, weight: 40 },
    razz: { key: 'razz', label: 'Razz', bonus: 0.10, color: '#fb7185', maxCount: Infinity, weight: 30 },
    pinap: { key: 'pinap', label: 'Pinap', bonus: 0.15, color: '#facc15', maxCount: Infinity, weight: 20 },
    golden: { key: 'golden', label: 'Golden', bonus: 0.20, color: '#f59e0b', maxCount: Infinity, weight: 10 },
  };

  const BERRY_ORDER = ['oran', 'razz', 'pinap', 'golden'];

  const TYPE_COLORS = {
    normal: '#a8a29e',
    fire: '#ef4444',
    water: '#3b82f6',
    electric: '#eab308',
    grass: '#22c55e',
    ice: '#38bdf8',
    fighting: '#c2410c',
    poison: '#a855f7',
    ground: '#ca8a04',
    flying: '#60a5fa',
    psychic: '#ec4899',
    bug: '#84cc16',
    rock: '#78716c',
    ghost: '#6366f1',
    dragon: '#4f46e5',
    dark: '#334155',
    steel: '#94a3b8',
    fairy: '#f472b6',
  };

  const PARK_RADIUS = 16.2;
  const MAX_WILD_ON_MAP = 10;
  const WILD_DESPAWN_SEC = 120;
  const AUTO_SPAWN_SEC = 30;
  const MAX_BERRIES_ON_MAP = 8;
  const BERRY_AUTO_SPAWN_SEC = 18;
  const BERRY_DESPAWN_SEC = 120;
  const BALLOON_INTERVAL_SEC = 120;
  const BALLOON_CLICK_WINDOW_SEC = 30;
  const RAID_INTERVAL_SEC = 300;
  const RAID_SPAWN_WINDOW_SEC = 60;
  const BATTLE_DURATION_SEC = 10;
  const PLAYER_RADIUS = 0.55;

  // Elevated ball rest coordinates so the 3D Poké Ball / Berry sits cleanly above the berry & ball docks
  const BALL_REST_COORDS = { x: 0, y: 1.74, z: 4.85 };
  const POKEMON_HIT_COORDS = { x: 0, y: 2.12, z: -1.65 };

  function rollNature(rng) {
    const fn = rng || Math.random;
    const idx = Math.min(NATURES.length - 1, Math.floor(fn() * NATURES.length));
    return NATURES[idx];
  }

  function rollStarRating(rng) {
    const fn = rng || Math.random;
    const r = fn();
    if (r < 0.25) return 0;
    if (r < 0.55) return 1;
    if (r < 0.80) return 2;
    if (r < 0.97) return 3;
    return 4;
  }

  function formatStars(stars) {
    const clamped = Math.max(0, Math.min(4, Math.round(stars)));
    return '★'.repeat(clamped) + '☆'.repeat(4 - clamped);
  }

  function getStarLabel(stars) {
    if (stars === 4) return '4★ Perfect!';
    if (stars === 3) return '3★ Amazing!';
    if (stars === 2) return '2★ Great!';
    if (stars === 1) return '1★ Nice!';
    return '0★ Cute!';
  }

  function shouldShowFourStarAura(stars, context) {
    if (stars !== 4) return false;
    return context === 'reveal' || context === 'box';
  }

  function formatCountdown(sec) {
    const s = Math.max(0, Math.ceil(sec));
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${m}:${String(rem).padStart(2, '0')}`;
    }
    return `${s}s`;
  }

  function createInitialBallState() {
    return {
      selected: 'poke',
      counts: { poke: 10, great: 10, ultra: 10, master: 10 },
      timers: { poke: 0, great: 0, ultra: 0, master: 0 },
    };
  }

  function tickBallRespawnsPure(state, dt) {
    let dirty = false;
    for (const key of BALL_ORDER) {
      const cfg = BALL_CONFIG[key];
      if (state.counts[key] >= cfg.maxCount) {
        state.timers[key] = 0;
        continue;
      }
      state.timers[key] += dt;
      while (state.timers[key] >= cfg.respawnSec && state.counts[key] < cfg.maxCount) {
        state.timers[key] -= cfg.respawnSec;
        state.counts[key] += 1;
        dirty = true;
      }
      if (state.counts[key] >= cfg.maxCount) {
        state.timers[key] = 0;
      }
    }
    return dirty;
  }

  function resolveActiveBallSelection(state) {
    if (!state || !state.counts) return null;
    if (state.selected && state.counts[state.selected] > 0) {
      return state.selected;
    }
    for (const key of BALL_ORDER) {
      if (state.counts[key] > 0) {
        return key;
      }
    }
    return null;
  }

  function resolvePwaInstallUiState(opts) {
    const { isStandalone, hasDeferredPrompt, isIOS } = opts || {};
    if (isStandalone) {
      return { visible: false, label: '' };
    }
    if (hasDeferredPrompt || isIOS) {
      return { visible: true, label: 'Install App' };
    }
    return { visible: false, label: '' };
  }

  function shouldRequestAndroidImmersiveFullscreenPure(opts) {
    const {
      isAndroid,
      isPwaSession,
      isFullscreenActive,
      hasFullscreenApi,
      userActivationActive,
    } = opts || {};
    return Boolean(
      isAndroid &&
      isPwaSession &&
      !isFullscreenActive &&
      hasFullscreenApi &&
      userActivationActive !== false
    );
  }

  function createInitialBerryState() {
    return {
      counts: { oran: 0, razz: 0, pinap: 0, golden: 0 },
    };
  }

  function rollRandomBerryKey(rng) {
    const fn = rng || Math.random;
    let total = 0;
    for (const key of BERRY_ORDER) {
      total += BERRY_CONFIG[key].weight || 10;
    }
    let roll = fn() * total;
    for (const key of BERRY_ORDER) {
      roll -= BERRY_CONFIG[key].weight || 10;
      if (roll <= 0) return key;
    }
    return BERRY_ORDER[0];
  }

  function getTypeColor(typeName) {
    const k = typeof typeName === 'string' ? typeName.toLowerCase() : 'normal';
    return TYPE_COLORS[k] || '#dc2626';
  }

  function computeEffectiveCatchRate(baseCatchRate, berryBonus) {
    const base = typeof baseCatchRate === 'number' ? baseCatchRate : 0;
    const bonus = typeof berryBonus === 'number' ? berryBonus : 0;
    return Math.max(0, Math.min(1, base + bonus));
  }

  function darkenHexColor(hex, factor) {
    const f = factor === undefined ? 0.3 : factor;
    if (typeof hex !== 'string') return hex;
    const cleaned = hex.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return hex;
    const scale = Math.max(0, Math.min(1, 1 - f));
    const r = Math.round(parseInt(cleaned.slice(0, 2), 16) * scale);
    const g = Math.round(parseInt(cleaned.slice(2, 4), 16) * scale);
    const b = Math.round(parseInt(cleaned.slice(4, 6), 16) * scale);
    return (
      '#' +
      [r, g, b]
        .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
        .join('')
    );
  }

  const TYPE_CHART = {
    normal: { rock: 0.5, ghost: 0, steel: 0.5 },
    fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
    water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
    ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
    poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
    ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
    flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
    psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
    rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
    ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
    dragon: { dragon: 2, steel: 0.5, fairy: 0 },
    dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
    steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
    fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
  };

  function computeTypeEffectiveness(attackerTypes, defenderTypes) {
    const atk = Array.isArray(attackerTypes) && attackerTypes.length > 0 ? attackerTypes : ['normal'];
    const def = Array.isArray(defenderTypes) && defenderTypes.length > 0 ? defenderTypes : ['normal'];
    let bestMult = 1;
    for (const aType of atk) {
      let mult = 1;
      const chart = TYPE_CHART[aType] || {};
      for (const dType of def) {
        if (chart[dType] !== undefined) {
          mult *= chart[dType];
        }
      }
      if (mult > bestMult) bestMult = mult;
    }
    return bestMult;
  }

  function formatTypeName(typeName) {
    if (typeof typeName !== 'string' || !typeName) return 'Normal';
    const lower = typeName.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }

  function getTypeAdvantageSummary(types) {
    const typeList = Array.isArray(types) && types.length > 0 ? types : ['normal'];
    const strongSet = new Set();
    const weakSet = new Set();
    const allTypes = Object.keys(TYPE_CHART);

    for (const t of typeList) {
      const chart = TYPE_CHART[t] || {};
      for (const [defType, mult] of Object.entries(chart)) {
        if (mult > 1) {
          strongSet.add(defType);
        }
      }
      for (const atkType of allTypes) {
        const atkChart = TYPE_CHART[atkType] || {};
        if ((atkChart[t] || 1) > 1) {
          weakSet.add(atkType);
        }
      }
    }

    const strongAgainst = Array.from(strongSet);
    const weakAgainst = Array.from(weakSet);
    const description =
      strongAgainst.length > 0
        ? `Strong vs ${strongAgainst.map(formatTypeName).join(', ')}`
        : 'Even neutral coverage (no 2× advantage)';

    return {
      types: typeList.slice(),
      strongAgainst,
      weakAgainst,
      description,
    };
  }

  const MAX_POKEMON_LEVEL = 10;

  function normalizePokemonLevel(level) {
    if (typeof level !== 'number' || !Number.isFinite(level)) return 1;
    return Math.max(1, Math.min(MAX_POKEMON_LEVEL, Math.floor(level)));
  }

  const POKEMON_TYPES = [
    'normal',
    'fire',
    'water',
    'electric',
    'grass',
    'ice',
    'fighting',
    'poison',
    'ground',
    'flying',
    'psychic',
    'bug',
    'rock',
    'ghost',
    'dragon',
    'dark',
    'steel',
    'fairy',
  ];

  const SHOP_CONFIG = {
    incense: { key: 'incense', name: 'Typed Incense', cost: 25, charges: 10 },
    bottleCap: { key: 'bottleCap', name: 'Bottle Cap', cost: 50 },
    purificationOrb: { key: 'purificationOrb', name: 'Purification Orb', cost: 100 },
    eliteFourPass: { key: 'eliteFourPass', name: 'Elite Four Pass', cost: 100 },
  };

  function createInitialShopState() {
    return {
      coins: 0,
      bottleCaps: 0,
      purificationOrbs: 0,
      eliteFourPasses: 0,
      activeIncense: null,
    };
  }

  function normalizeShopState(raw) {
    const base = createInitialShopState();
    if (!raw || typeof raw !== 'object') return base;
    base.coins = typeof raw.coins === 'number' && Number.isFinite(raw.coins) ? Math.max(0, Math.floor(raw.coins)) : 0;
    base.bottleCaps = typeof raw.bottleCaps === 'number' && Number.isFinite(raw.bottleCaps) ? Math.max(0, Math.floor(raw.bottleCaps)) : 0;
    base.purificationOrbs = typeof raw.purificationOrbs === 'number' && Number.isFinite(raw.purificationOrbs) ? Math.max(0, Math.floor(raw.purificationOrbs)) : 0;
    base.eliteFourPasses = typeof raw.eliteFourPasses === 'number' && Number.isFinite(raw.eliteFourPasses) ? Math.max(0, Math.floor(raw.eliteFourPasses)) : 0;
    if (
      raw.activeIncense &&
      typeof raw.activeIncense === 'object' &&
      typeof raw.activeIncense.type === 'string' &&
      POKEMON_TYPES.includes(raw.activeIncense.type.toLowerCase()) &&
      typeof raw.activeIncense.remaining === 'number' &&
      raw.activeIncense.remaining > 0
    ) {
      base.activeIncense = {
        type: raw.activeIncense.type.toLowerCase(),
        remaining: Math.floor(raw.activeIncense.remaining),
      };
    }
    return base;
  }

  function buyShopItemPure(shopState, itemKey, incenseType) {
    const state = normalizeShopState(shopState);
    const cfg = SHOP_CONFIG[itemKey];
    if (!cfg) {
      return { ok: false, reason: 'unknown-item', shopState: state };
    }
    if (state.coins < cfg.cost) {
      return { ok: false, reason: 'insufficient-coins', shopState: state };
    }
    if (itemKey === 'incense') {
      const t = typeof incenseType === 'string' ? incenseType.trim().toLowerCase() : '';
      if (!POKEMON_TYPES.includes(t)) {
        return { ok: false, reason: 'invalid-type', shopState: state };
      }
      state.coins -= cfg.cost;
      if (state.activeIncense && state.activeIncense.type === t) {
        state.activeIncense = { type: t, remaining: state.activeIncense.remaining + cfg.charges };
      } else {
        state.activeIncense = { type: t, remaining: cfg.charges };
      }
      return { ok: true, itemKey, incenseType: t, shopState: state };
    }
    state.coins -= cfg.cost;
    if (itemKey === 'bottleCap') state.bottleCaps += 1;
    else if (itemKey === 'purificationOrb') state.purificationOrbs += 1;
    else if (itemKey === 'eliteFourPass') state.eliteFourPasses += 1;
    return { ok: true, itemKey, shopState: state };
  }

  function applyBottleCapPure(record, shopState) {
    const shop = normalizeShopState(shopState);
    if (!record || !record.species) {
      return { ok: false, reason: 'invalid-record', record, shopState: shop };
    }
    if (shop.bottleCaps <= 0) {
      return { ok: false, reason: 'no-bottle-caps', record, shopState: shop };
    }
    const curStars = typeof record.stars === 'number' ? Math.max(0, Math.min(4, Math.round(record.stars))) : 0;
    if (curStars >= 4) {
      return { ok: false, reason: 'already-max-stars', record, shopState: shop };
    }
    shop.bottleCaps -= 1;
    const nextRecord = Object.assign({}, record, { stars: curStars + 1 });
    return { ok: true, record: nextRecord, shopState: shop };
  }

  function purifyDarkPokemonPure(record, shopState) {
    const shop = normalizeShopState(shopState);
    if (!record || !record.species) {
      return { ok: false, reason: 'invalid-record', record, shopState: shop };
    }
    if (shop.purificationOrbs <= 0) {
      return { ok: false, reason: 'no-orbs', record, shopState: shop };
    }
    if (!record.isDark || record.isLight) {
      return { ok: false, reason: 'not-dark', record, shopState: shop };
    }
    shop.purificationOrbs -= 1;
    const nextRecord = Object.assign({}, record, { isDark: false, isLight: true });
    return { ok: true, record: nextRecord, shopState: shop };
  }

  const LEGENDARY_BATTLE_BONUS = 0.05;
  const LEGENDARY_SPAWN_WEIGHT_DIVISOR = 3;
  const LEGENDARY_SPECIES_ID_SET = new Set([
    'articuno',
    'zapdos',
    'moltres',
    'mewtwo',
    'mew',
    'lugia',
    'ho-oh',
    'celebi',
    'rayquaza',
    'mega-rayquaza',
    'deoxys',
    'manaphy',
    'darkrai',
    'mega-darkrai',
    'landorus',
    'zygarde',
    'silvally',
    'tapu-fini',
    'cosmoem',
    'marshadow',
    'mega-marshadow',
    'zeraora',
    'mega-zeraora',
    'melmetal',
    'wo-chien',
    'chien-pao',
    'ting-lu',
    'chi-yu',
    'koraidon',
    'miraidon',
  ]);

  function isLegendarySpeciesPure(species) {
    if (!species || typeof species !== 'object') return false;
    return Boolean(species.isLegendary || (species.id && LEGENDARY_SPECIES_ID_SET.has(species.id)));
  }

  function getWildSpeciesSpawnWeightPure(species) {
    if (!species) return 0;
    const baseWeight = species.isOriginal50 ? 2.0 : 1.0;
    return isLegendarySpeciesPure(species) ? baseWeight / LEGENDARY_SPAWN_WEIGHT_DIVISOR : baseWeight;
  }

  function pickWildSpeciesForType(speciesList, targetType, rng) {
    const fn = rng || Math.random;
    const list = Array.isArray(speciesList) ? speciesList : [];
    const norm = typeof targetType === 'string' ? targetType.toLowerCase() : '';
    const nonMegaTyped = list.filter(
      (s) => s && !s.isMega && Array.isArray(s.types) && s.types.includes(norm)
    );
    const pool =
      nonMegaTyped.length > 0
        ? nonMegaTyped
        : list.filter((s) => s && Array.isArray(s.types) && s.types.includes(norm));
    if (pool.length === 0) return pickWeightedWildSpecies(list, fn);
    let totalWeight = 0;
    for (const s of pool) {
      totalWeight += getWildSpeciesSpawnWeightPure(s);
    }
    let roll = fn() * totalWeight;
    for (const s of pool) {
      roll -= getWildSpeciesSpawnWeightPure(s);
      if (roll <= 0) return s;
    }
    return pool[pool.length - 1];
  }

  function consumeIncenseSpawnPure(shopState, speciesList, rng) {
    const fn = rng || Math.random;
    const shop = normalizeShopState(shopState);
    if (shop.activeIncense && shop.activeIncense.remaining > 0) {
      const usedType = shop.activeIncense.type;
      const species = pickWildSpeciesForType(speciesList, usedType, fn);
      const nextRem = shop.activeIncense.remaining - 1;
      shop.activeIncense = nextRem > 0 ? { type: usedType, remaining: nextRem } : null;
      return { species, usedType, shopState: shop };
    }
    return {
      species: pickWeightedWildSpecies(speciesList, fn),
      usedType: null,
      shopState: shop,
    };
  }

  function isSupremePokemon(record) {
    if (!record || !record.species) return false;
    return Boolean(
      (record.isDark || record.isLight || record.isLarge) &&
      record.species.isMega &&
      record.stars === 4 &&
      record.isShiny
    );
  }

  function formatLevelUpPrompt(pokemonName, prevLevel, nextLevel) {
    return `${pokemonName} has increased from level ${prevLevel} to ${nextLevel}!`;
  }

  function formatEvolutionConfirmText(targetSpeciesName) {
    return `this pokemon will evolve into ${targetSpeciesName} and revert to level 1, are you sure you want to proceed`;
  }

  function getEvolutionOptionsPure(species, level, speciesList) {
    if (!species || normalizePokemonLevel(level) < MAX_POKEMON_LEVEL) {
      return { canEvolve: false, evolveTargets: [], megaTargets: [] };
    }
    const list = Array.isArray(speciesList) ? speciesList : [];
    const byId = new Map(list.map((s) => [s.id, s]));
    const evolveTargets = (Array.isArray(species.evolvesTo) ? species.evolvesTo : [])
      .map((id) => byId.get(id))
      .filter(Boolean);
    const megaTargets = (Array.isArray(species.megaIds) ? species.megaIds : [])
      .map((id) => byId.get(id))
      .filter(Boolean);
    return {
      canEvolve: evolveTargets.length > 0 || megaTargets.length > 0,
      evolveTargets,
      megaTargets,
    };
  }

  function pickWeightedWildSpecies(speciesList, rng) {
    const fn = rng || Math.random;
    const list = Array.isArray(speciesList) ? speciesList : [];
    const eligible = list.filter((s) => s && !s.isMega);
    const pool = eligible.length > 0 ? eligible : list;
    if (pool.length === 0) return null;
    let totalWeight = 0;
    for (const s of pool) {
      totalWeight += getWildSpeciesSpawnWeightPure(s);
    }
    let roll = fn() * totalWeight;
    for (const s of pool) {
      roll -= getWildSpeciesSpawnWeightPure(s);
      if (roll <= 0) return s;
    }
    return pool[pool.length - 1];
  }

  function rollMegaEncounter(baseSpecies, speciesList, rng) {
    const fn = rng || Math.random;
    if (!baseSpecies || !Array.isArray(baseSpecies.megaIds) || baseSpecies.megaIds.length === 0) {
      return { isMegaEncounter: false, megaSpecies: null, isShiny: false };
    }
    if (fn() >= 0.05) {
      return { isMegaEncounter: false, megaSpecies: null, isShiny: false };
    }
    const list = Array.isArray(speciesList) ? speciesList : [];
    const megaId =
      baseSpecies.megaIds[Math.min(baseSpecies.megaIds.length - 1, Math.floor(fn() * baseSpecies.megaIds.length))];
    const megaSpecies = list.find((s) => s && s.id === megaId) || null;
    if (!megaSpecies) {
      return { isMegaEncounter: false, megaSpecies: null, isShiny: false };
    }
    return {
      isMegaEncounter: true,
      megaSpecies,
      isShiny: fn() < 0.05,
    };
  }

  function getRocketBattleBonus(options) {
    const opts = options || {};
    const affinityBonus = opts.isDark || opts.isLight || opts.isLarge ? 0.05 : 0;
    const darkBonus = affinityBonus;
    const rawStars = typeof opts.stars === 'number' ? Math.round(opts.stars) : 0;
    const starBonus =
      rawStars >= 4
        ? 0.05
        : rawStars === 3
          ? 0.03
          : rawStars === 2
            ? 0.02
            : rawStars === 1
              ? 0.01
              : 0;
    const rawLevel =
      typeof opts.level === 'number' && Number.isFinite(opts.level) && opts.level >= 1
        ? Math.min(MAX_POKEMON_LEVEL, Math.floor(opts.level))
        : 0;
    const levelBonus = rawLevel * 0.01;
    const megaBonus = opts.isMega ? 0.10 : 0;
    const legendaryBonus = opts.isLegendary ? LEGENDARY_BATTLE_BONUS : 0;
    const totalBonus =
      Math.round((affinityBonus + starBonus + levelBonus + megaBonus + legendaryBonus) * 1000) / 1000;
    return { darkBonus, affinityBonus, starBonus, levelBonus, megaBonus, legendaryBonus, totalBonus };
  }

  function resolveRocketBattleOutcome(playerTypes, enemyTypes, rngOrOptions, maybeOptions) {
    let fn = Math.random;
    let options = {};
    if (typeof rngOrOptions === 'function') {
      fn = rngOrOptions;
      options = maybeOptions || {};
    } else if (rngOrOptions && typeof rngOrOptions === 'object') {
      options = rngOrOptions;
    }

    const playerEff = computeTypeEffectiveness(playerTypes, enemyTypes);
    const enemyEff = computeTypeEffectiveness(enemyTypes, playerTypes);
    const playerAdvantage = playerEff > 1;
    const enemyAdvantage = enemyEff > 1;
    const bonusInfo = getRocketBattleBonus(options);

    let reason = 'neutral';
    let baseChance = 0.7;
    if (playerAdvantage && !enemyAdvantage) {
      reason = 'type-advantage';
      baseChance = 1.0;
    } else if (enemyAdvantage && !playerAdvantage) {
      reason = 'type-disadvantage';
      baseChance = 0.0;
    }

    const winChance = Math.max(
      0,
      Math.min(1, Math.round((baseChance + bonusInfo.totalBonus) * 1000) / 1000)
    );
    const playerWon = winChance >= 1 ? true : winChance <= 0 ? false : fn() < winChance;

    return {
      playerWon,
      reason,
      winChance,
      baseChance,
      bonus: bonusInfo.totalBonus,
      darkBonus: bonusInfo.darkBonus,
      starBonus: bonusInfo.starBonus,
      legendaryBonus: bonusInfo.legendaryBonus,
      playerEff,
      enemyEff,
    };
  }

  function advancePersistedWorldState(savedState, nowMs, speciesList, rng, options) {
    const fn = rng || Math.random;
    const opts = options || {};
    const list = Array.isArray(speciesList) ? speciesList : [];
    const safeSaved = savedState || {};
    const savedAt = typeof safeSaved.savedAt === 'number' && safeSaved.savedAt > 0 ? safeSaved.savedAt : nowMs;
    const elapsedSec = Math.max(0, (nowMs - savedAt) / 1000);
    let workingIncense = opts.activeIncense
      ? Object.assign({}, opts.activeIncense)
      : safeSaved.activeIncense
        ? Object.assign({}, safeSaved.activeIncense)
        : null;

    const pickNextWild = () => {
      if (workingIncense && workingIncense.remaining > 0) {
        const sp = pickWildSpeciesForType(list, workingIncense.type, fn);
        workingIncense.remaining -= 1;
        if (workingIncense.remaining <= 0) workingIncense = null;
        return sp;
      }
      return pickWeightedWildSpecies(list, fn);
    };

    const surviving = [];
    const rawSpawns = Array.isArray(safeSaved.wildSpawns) ? safeSaved.wildSpawns : [];
    for (const w of rawSpawns) {
      const nextAge = (typeof w.ageSec === 'number' ? w.ageSec : 0) + elapsedSec;
      if (nextAge < WILD_DESPAWN_SEC) {
        surviving.push(Object.assign({}, w, { ageSec: nextAge }));
      }
    }

    const prevAuto = typeof safeSaved.autoSpawnTimer === 'number' ? Math.max(0, safeSaved.autoSpawnTimer) : 0;
    const totalAutoTime = prevAuto + elapsedSec;
    const spawnCount = Math.floor(totalAutoTime / AUTO_SPAWN_SEC);
    const nextAutoSpawnTimer = totalAutoTime % AUTO_SPAWN_SEC;

    if (list.length > 0 && elapsedSec >= MAX_WILD_ON_MAP * AUTO_SPAWN_SEC) {
      // Extended absence (e.g. closed for hours or a day): fill park to full 10 wild spawns with staggered fresh timers
      let idxCounter = 0;
      while (surviving.length < MAX_WILD_ON_MAP) {
        const species = pickNextWild();
        if (!species) break;
        const ageSec = (idxCounter * 7) % 60;
        surviving.push({
          id: `${species.id}_${Math.round(nowMs)}_full_${idxCounter}_${Math.floor(fn() * 10000)}`,
          speciesId: species.id,
          isShiny: fn() < 0.05,
          isDark: false,
          natureName: rollNature(fn).name,
          stars: rollStarRating(fn),
          maxAttempts: 2 + Math.floor(fn() * 4),
          attemptsUsed: 0,
          ageSec,
          x: null,
          z: null,
          heading: fn() * Math.PI * 2,
        });
        idxCounter += 1;
      }
    } else if (spawnCount > 0 && list.length > 0) {
      const maxRelevant = Math.ceil(WILD_DESPAWN_SEC / AUTO_SPAWN_SEC) + 2;
      const startIdx = Math.max(0, spawnCount - maxRelevant);
      for (let i = startIdx; i < spawnCount; i++) {
        const ageSec = totalAutoTime - (i + 1) * AUTO_SPAWN_SEC;
        if (ageSec >= WILD_DESPAWN_SEC) continue;
        while (surviving.length >= MAX_WILD_ON_MAP) {
          surviving.shift();
        }
        const species = pickNextWild();
        if (!species) continue;
        const isShiny = fn() < 0.05;
        const nature = rollNature(fn);
        const stars = rollStarRating(fn);
        const maxAttempts = 2 + Math.floor(fn() * 4);
        surviving.push({
          id: `${species.id}_${Math.round(nowMs)}_${i}_${Math.floor(fn() * 10000)}`,
          speciesId: species.id,
          isShiny,
          isDark: false,
          natureName: nature.name,
          stars,
          maxAttempts,
          attemptsUsed: 0,
          ageSec,
          x: null,
          z: null,
          heading: fn() * Math.PI * 2,
        });
      }
    }

    const survivingBerries = [];
    const rawBerries = Array.isArray(safeSaved.berrySpawns) ? safeSaved.berrySpawns : [];
    for (const b of rawBerries) {
      if (!BERRY_CONFIG[b.berryKey]) continue;
      const nextAge = (typeof b.ageSec === 'number' ? b.ageSec : 0) + elapsedSec;
      if (nextAge < BERRY_DESPAWN_SEC) {
        survivingBerries.push(Object.assign({}, b, { ageSec: nextAge }));
      }
    }

    const prevBerryAuto =
      typeof safeSaved.berrySpawnTimer === 'number' ? Math.max(0, safeSaved.berrySpawnTimer) : 0;
    const totalBerryTime = prevBerryAuto + elapsedSec;
    const berrySpawnCount = Math.floor(totalBerryTime / BERRY_AUTO_SPAWN_SEC);
    const nextBerrySpawnTimer = totalBerryTime % BERRY_AUTO_SPAWN_SEC;

    if (elapsedSec >= MAX_WILD_ON_MAP * AUTO_SPAWN_SEC) {
      let bIdx = 0;
      while (survivingBerries.length < MAX_BERRIES_ON_MAP) {
        const berryKey = rollRandomBerryKey(fn);
        survivingBerries.push({
          id: `berry_${berryKey}_${Math.round(nowMs)}_full_${bIdx}_${Math.floor(fn() * 10000)}`,
          berryKey,
          ageSec: (bIdx * 8) % 55,
          x: null,
          z: null,
        });
        bIdx += 1;
      }
    } else if (berrySpawnCount > 0) {
      const maxRelevantB = Math.ceil(BERRY_DESPAWN_SEC / BERRY_AUTO_SPAWN_SEC) + 2;
      const startB = Math.max(0, berrySpawnCount - maxRelevantB);
      for (let i = startB; i < berrySpawnCount; i++) {
        const ageSec = totalBerryTime - (i + 1) * BERRY_AUTO_SPAWN_SEC;
        if (ageSec >= BERRY_DESPAWN_SEC) continue;
        while (survivingBerries.length >= MAX_BERRIES_ON_MAP) {
          survivingBerries.shift();
        }
        const berryKey = rollRandomBerryKey(fn);
        survivingBerries.push({
          id: `berry_${berryKey}_${Math.round(nowMs)}_${i}_${Math.floor(fn() * 10000)}`,
          berryKey,
          ageSec,
          x: null,
          z: null,
        });
      }
    }

    const prevBalloon = typeof safeSaved.balloonTimer === 'number' ? Math.max(0, safeSaved.balloonTimer) : 0;
    const totalBalloon = prevBalloon + elapsedSec;
    const balloonDue = totalBalloon >= BALLOON_INTERVAL_SEC;
    const nextBalloonTimer = balloonDue ? 0 : totalBalloon;

    const prevRaid = typeof safeSaved.raidTimer === 'number' ? Math.max(0, safeSaved.raidTimer) : 0;
    const totalRaid = prevRaid + elapsedSec;
    const raidDue = totalRaid >= RAID_INTERVAL_SEC;
    const nextRaidTimer = raidDue ? 0 : totalRaid;

    return {
      wildSpawns: surviving,
      autoSpawnTimer: nextAutoSpawnTimer,
      berrySpawns: survivingBerries,
      berrySpawnTimer: nextBerrySpawnTimer,
      balloonTimer: nextBalloonTimer,
      balloonDue,
      raidTimer: nextRaidTimer,
      raidDue,
      elapsedSec,
      nextActiveIncense: workingIncense,
    };
  }

  function lerpAngle(current, target, t) {
    const diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return current + diff * Math.min(1, t);
  }

  function isPointOpenInPark(x, z, obstacles, playerPos, clearance) {
    const clr = clearance === undefined ? 1.25 : clearance;
    if (Math.hypot(x, z) > PARK_RADIUS - clr) return false;
    for (const obs of obstacles) {
      if (Math.hypot(x - obs.x, z - obs.z) < obs.r + clr) return false;
    }
    if (playerPos && Math.hypot(x - playerPos.x, z - playerPos.z) < PLAYER_RADIUS + clr) {
      return false;
    }
    return true;
  }

  function computeSwipeThrowParamsPure(params) {
    const {
      startX,
      startY,
      endX,
      endY,
      curveAccumX,
      samples,
      viewportWidth,
      viewportHeight,
      ballKey,
    } = params;
    const upwardFlick = startY - endY;
    const totalDx = endX - startX;
    const totalSwipeDist = Math.hypot(totalDx, upwardFlick);

    const viewW = Math.max(320, viewportWidth);
    const viewH = Math.max(540, viewportHeight);
    const isLargeDevice = viewW >= 600;

    let tailDx = totalDx;
    let tailDy = upwardFlick;
    let upwardSpeed = 0;

    if (samples && samples.length >= 2) {
      const last = samples[samples.length - 1];
      let anchorIdx = Math.max(0, samples.length - 6);
      for (let i = samples.length - 2; i >= 0; i--) {
        if (last.t - samples[i].t <= 140) {
          anchorIdx = i;
        } else {
          break;
        }
      }
      const anchor = samples[anchorIdx];
      tailDx = endX - anchor.x;
      tailDy = anchor.y - endY;
      const dtMs = Math.max(16, (last.t - anchor.t) || 100);
      upwardSpeed = Math.max(0, tailDy) / dtMs;
    }

    const overallSlope = totalDx / Math.max(36, upwardFlick);
    const tailSlope = tailDy > 16 ? tailDx / Math.max(26, tailDy) : overallSlope;
    const aimSlope = Math.max(-2.4, Math.min(2.4, tailSlope * 0.62 + overallSlope * 0.38));

    // Extrapolate swipe trajectory onto the Pokémon's screen plane (center X, ~44% height)
    const targetScreenX = viewW * 0.5;
    const targetScreenY = viewH * 0.44;
    const remY = Math.max(0, Math.min(viewH * 0.25, endY - targetScreenY));
    const projectedScreenX = endX + aimSlope * remY;

    // Perspective camera at FOV 44°, distance 11.15 spans ~9.0 world units vertically at z = -1.65
    const worldPerPx = 9.0 / viewH;
    const rawAimX = (projectedScreenX - targetScreenX) * worldPerPx;
    const bendCurveX = Math.max(-1.8, Math.min(1.8, (curveAccumX / viewH) * 5.2));
    const rawLandingX = Math.max(-5.2, Math.min(5.2, rawAimX + aimSlope * 0.55));
    const effectiveAimX = rawLandingX + bendCurveX * 0.35;

    // Master Balls always home onto the Pokémon on any deliberate swipe, even a bad one
    if (ballKey === 'master' && (upwardFlick > 16 || totalSwipeDist > 20)) {
      return {
        upwardFlick: Math.max(upwardFlick, 24),
        landingX: Math.max(-0.35, Math.min(0.35, effectiveAimX * 0.12)),
        landingY: POKEMON_HIT_COORDS.y,
        landingZ: POKEMON_HIT_COORDS.z,
        bendCurveX: bendCurveX * 0.2,
        effectiveAimX,
        arcPeak: 0.95,
        willHit: true,
      };
    }

    // Cap vertical flick distance scaling on tablets so thumb swipes feel identical to phones
    const refFlickHeight = isLargeDevice ? Math.min(viewH, 860) : viewH;
    const distPower = upwardFlick / (refFlickHeight * 0.23);
    const speedBonus =
      upwardFlick > 80 ? Math.min(0.22, Math.max(0, (upwardSpeed - 0.85) * 0.14)) : 0;
    const clampedPower = Math.max(0.25, Math.min(1.75, distPower + speedBonus));

    const landingZ = POKEMON_HIT_COORDS.z + (1.0 - clampedPower) * 4.4;
    const landingY =
      clampedPower < 0.48
        ? 1.48
        : clampedPower > 1.55
          ? 3.25
          : POKEMON_HIT_COORDS.y + (clampedPower - 1.0) * 0.32;

    // Larger devices (tablets/desktops) get a proportionally wider hitbox so physical swipe effort matches phones
    const tabletHitboxMult = isLargeDevice ? Math.min(1.45, 1.2 + (viewW - 600) * 0.0004) : 1.0;
    const maxAimX = 1.65 * tabletHitboxMult;
    const maxDepthError = 2.45 * (isLargeDevice ? 1.2 : 1.0);
    const minPower = isLargeDevice ? 0.42 : 0.48;
    const maxPower = isLargeDevice ? 1.62 : 1.55;

    const depthError = Math.abs(landingZ - POKEMON_HIT_COORDS.z);
    const willHit =
      clampedPower >= minPower &&
      clampedPower <= maxPower &&
      Math.abs(effectiveAimX) <= maxAimX &&
      depthError <= maxDepthError;

    // Both preview arc and actual ball flight use landingX so the thrown ball matches the guide 1:1
    const landingX = willHit
      ? Math.max(-1.1, Math.min(1.1, effectiveAimX * 0.55))
      : rawLandingX;

    return {
      upwardFlick,
      landingX,
      landingY,
      landingZ,
      bendCurveX,
      effectiveAimX,
      arcPeak: Math.max(0.68, Math.min(1.42, 0.72 + clampedPower * 0.36)),
      willHit,
    };
  }

  function computeBuddyFollowStep(input) {
    const {
      buddyX,
      buddyZ,
      buddyHeading,
      buddyRadius,
      playerX,
      playerZ,
      playerHeading,
      obstacles,
      dt,
    } = input;

    const backX = -Math.sin(playerHeading) * 1.45 + Math.cos(playerHeading) * 0.85;
    const backZ = -Math.cos(playerHeading) * 1.45 - Math.sin(playerHeading) * 0.85;
    const targetX = playerX + backX;
    const targetZ = playerZ + backZ;

    const dxToTarget = targetX - buddyX;
    const dzToTarget = targetZ - buddyZ;
    const distToTarget = Math.hypot(dxToTarget, dzToTarget);

    const dxToPlayer = playerX - buddyX;
    const dzToPlayer = playerZ - buddyZ;
    const distToPlayer = Math.hypot(dxToPlayer, dzToPlayer);

    if (distToPlayer > 14) {
      return {
        x: targetX,
        z: targetZ,
        heading: playerHeading,
        speed: 0,
        isMoving: false,
      };
    }

    let nextX = buddyX;
    let nextZ = buddyZ;
    let nextHeading = buddyHeading;
    let moveSpeed = 0;
    let isMoving = false;

    if (distToTarget > 0.45) {
      isMoving = true;
      const baseSpeed = distToTarget > 4.0 ? 6.2 : distToTarget > 2.0 ? 5.2 : 3.9;
      moveSpeed = Math.min(baseSpeed, distToTarget / Math.max(0.016, dt));
      const step = Math.min(distToTarget, moveSpeed * dt);
      const dirX = dxToTarget / distToTarget;
      const dirZ = dzToTarget / distToTarget;

      nextX += dirX * step;
      nextZ += dirZ * step;

      const desiredHeading = Math.atan2(dirX, dirZ);
      nextHeading = lerpAngle(buddyHeading, desiredHeading, dt * 8.5);
    } else {
      const lookHeading = distToPlayer > 0.25 ? Math.atan2(dxToPlayer, dzToPlayer) : playerHeading;
      nextHeading = lerpAngle(buddyHeading, lookHeading, dt * 4.0);
    }

    const minPlayerSep = PLAYER_RADIUS + buddyRadius + 0.35;
    const pDx = nextX - playerX;
    const pDz = nextZ - playerZ;
    const pDist = Math.hypot(pDx, pDz);
    if (pDist > 0.0001 && pDist < minPlayerSep) {
      const push = minPlayerSep - pDist;
      nextX += (pDx / pDist) * push;
      nextZ += (pDz / pDist) * push;
    }

    for (const obs of obstacles) {
      const oDx = nextX - obs.x;
      const oDz = nextZ - obs.z;
      const oDist = Math.hypot(oDx, oDz);
      const minObsSep = obs.r + buddyRadius + 0.12;
      if (oDist > 0.0001 && oDist < minObsSep) {
        const push = minObsSep - oDist;
        nextX += (oDx / oDist) * push;
        nextZ += (oDz / oDist) * push;
      }
    }

    const radial = Math.hypot(nextX, nextZ);
    if (radial > PARK_RADIUS - buddyRadius) {
      const k = (PARK_RADIUS - buddyRadius) / radial;
      nextX *= k;
      nextZ *= k;
    }

    return {
      x: nextX,
      z: nextZ,
      heading: nextHeading,
      speed: moveSpeed,
      isMoving,
    };
  }

  function getSpeciesOverworldScale(species) {
    if (!species) return 1.0;
    if (typeof species.overworldScale === 'number' && species.overworldScale > 0) {
      return species.overworldScale;
    }
    const base = species.scale || 1.0;
    if (species.sizeClass === 'xl') return Math.round(base * 2.0 * 100) / 100;
    if (species.sizeClass === 'lg') return Math.round(base * 1.5 * 100) / 100;
    if (species.sizeClass === 'sm') return Math.round(base * 0.85 * 100) / 100;
    return Math.round(base * 0.92 * 100) / 100;
  }

  function getBuddyScaleMultiplierPure(record) {
    return record && record.isLarge ? 1.5 : 1.0;
  }

  const RAID_OVERWORLD_SIZE_MULT = 2.0;

  function computeOverworldRaidBossScaleSpecPure(overworldScale) {
    const ov = typeof overworldScale === 'number' && overworldScale > 0 ? overworldScale : 1.0;
    const baseHeight = Math.min(3.35, Math.max(2.45, ov * 2.28));
    return {
      targetHeight: Math.round(baseHeight * RAID_OVERWORLD_SIZE_MULT * 1000) / 1000,
      minFitScale: 2.5,
      maxFitScale: 8.5,
    };
  }

  function getSpeciesShowcaseScale(species) {
    if (!species) return 1.0;
    if (typeof species.showcaseScale === 'number' && species.showcaseScale > 0) {
      return Math.min(5.0, Math.max(0.5, species.showcaseScale));
    }
    const h = typeof species.heightM === 'number' && species.heightM > 0 ? species.heightM : 1.0;
    return Math.round(Math.max(0.68, Math.min(5.0, 0.52 + h * 0.68)) * 100) / 100;
  }

  function computeGlbNormalizeTarget(species, context) {
    const isOverworld = context === 'overworld' || context === 'buddy';
    const scaleFactor = isOverworld
      ? getSpeciesOverworldScale(species)
      : getSpeciesShowcaseScale(species);
    const targetHeight = 1.42 * scaleFactor;
    // Allow serpentine/dragon/large models generous horizontal span so coiled Rayquaza/Gyarados aren't shrunk vertically
    const isLongForm =
      species &&
      (species.archetype === 'serpent' || species.sizeClass === 'xl' || species.sizeClass === 'lg');
    const maxHorizontalSpan = targetHeight * (isLongForm ? 2.25 : 1.38);
    return { targetHeight, maxHorizontalSpan, scaleFactor };
  }

  function computeBattleFramingPure(width, height, maxFighterScale) {
    const safeW = Math.max(280, typeof width === 'number' ? width : 390);
    const safeH = Math.max(420, typeof height === 'number' ? height : 844);
    const aspect = Math.max(0.32, safeW / safeH);
    const isPortrait = aspect < 0.85;
    const sizeRelief =
      typeof maxFighterScale === 'number' && maxFighterScale > 1.4
        ? Math.min(1.85, 1 + (maxFighterScale - 1.4) * 0.22)
        : 1.0;

    const fov = isPortrait ? 48 : 44;
    const camZ = (isPortrait ? Math.min(16.0, Math.max(11.6, 5.8 / aspect)) : 9.8) * sizeRelief;
    const camY = (isPortrait ? 3.55 : 3.0) * (1 + (sizeRelief - 1) * 0.55);
    const lookAtY = isPortrait ? 1.25 : 1.35;
    const fighterOffsetX = (isPortrait ? 1.22 : 2.05) * (1 + (sizeRelief - 1) * 0.65);
    const baseScale = isPortrait ? 0.62 : 0.92;
    const targetSpanLimit = (isPortrait ? 1.65 : 2.6) * sizeRelief;
    const halfHorizontalSpan = Math.tan((fov * Math.PI) / 360) * camZ * aspect;

    return {
      isPortrait,
      aspect,
      fov,
      camY,
      camZ,
      lookAtY,
      fighterOffsetX,
      baseScale,
      targetSpanLimit,
      halfHorizontalSpan,
      sizeRelief,
    };
  }

  const POKEMON_3D_ASSET_BASE_URL =
    'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt';

  const SPECIES_DEX_MAP = {"squirtle":7,"pikachu":25,"eevee":133,"espeon":196,"mew":151,"gengar":94,"blastoise":9,"applin":840,"zapdos":145,"fuecoco":909,"charizard":6,"venusaur":3,"snorlax":143,"lucario":448,"greninja":658,"dragonite":149,"gyarados":130,"rayquaza":384,"gardevoir":282,"mimikyu":778,"arcanine":59,"tyranitar":248,"metagross":376,"salamence":373,"garchomp":445,"togepi":175,"jigglypuff":39,"psyduck":54,"meowth":52,"machamp":68,"alakazam":65,"lapras":131,"ditto":132,"aerodactyl":142,"articuno":144,"moltres":146,"mewtwo":150,"cyndaquil":155,"totodile":158,"lugia":249,"ho-oh":250,"mudkip":258,"torchic":255,"treecko":252,"piplup":393,"rowlet":722,"tinkaton":959,"ceruledge":937,"scizor":212,"absol":359,"bulbasaur":1,"ivysaur":2,"charmander":4,"charmeleon":5,"wartortle":8,"caterpie":10,"metapod":11,"butterfree":12,"weedle":13,"kakuna":14,"beedrill":15,"rattata":19,"raticate":20,"spearow":21,"fearow":22,"ekans":23,"arbok":24,"raichu":26,"nidoran-f":29,"nidoqueen":31,"clefairy":35,"clefable":36,"ninetales":38,"wigglytuff":40,"golbat":42,"oddish":43,"gloom":44,"vileplume":45,"paras":46,"parasect":47,"venomoth":49,"diglett":50,"dugtrio":51,"persian":53,"golduck":55,"growlithe":58,"poliwag":60,"poliwhirl":61,"poliwrath":62,"magnemite":81,"onix":95,"electabuzz":125,"magikarp":129,"vaporeon":134,"jolteon":135,"feraligatr":160,"sentret":161,"bellossom":182,"politoed":186,"wooper":194,"umbreon":197,"unown":201,"steelix":208,"granbull":210,"skarmory":227,"donphan":232,"celebi":251,"blaziken":257,"swampert":260,"lotad":270,"vigoroth":288,"manectric":310,"flygon":330,"corphish":341,"chimecho":358,"snorunt":361,"deoxys":386,"tangrowth":465,"manaphy":490,"darkrai":491,"audino":531,"solosis":577,"duosion":578,"reuniclus":579,"landorus":645,"fennekin":653,"braixen":654,"delphox":655,"floette":670,"malamar":687,"sylveon":700,"phantump":708,"noivern":715,"zygarde":718,"torracat":726,"pikipek":731,"trumbeak":732,"toucannon":733,"lycanroc":745,"mareanie":747,"araquanid":752,"silvally":773,"tapu-fini":788,"cosmoem":790,"marshadow":802,"poipole":803,"naganadel":804,"zeraora":807,"melmetal":809,"thwackey":811,"raboot":814,"thievul":828,"coalossal":839,"sandaconda":844,"arrokuda":846,"toxel":848,"obstagoon":862,"falinks":870,"pincurchin":871,"eiscue":875,"drakloak":886,"overqwil":904,"crocalor":910,"nacli":932,"naclstack":933,"garganacl":934,"bramblin":946,"brambleghast":947,"cyclizar":967,"annihilape":979,"farigiraf":981,"kingambit":983,"great-tusk":984,"gimmighoul":999,"gholdengo":1000,"wo-chien":1001,"chien-pao":1002,"ting-lu":1003,"chi-yu":1004,"koraidon":1007,"miraidon":1008};

  // All 150 verified shiny GLB files currently hosted in Pokemon-3D-api/assets/models/opt/shiny
  const SHINY_GLB_DEX_SET = new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,19,20,21,22,23,24,25,26,29,31,35,36,38,39,40,42,43,44,45,46,47,49,50,51,52,53,54,55,58,59,60,61,62,81,95,125,129,131,132,134,135,143,144,149,150,151,160,161,182,186,194,196,197,201,208,210,232,249,250,251,257,260,270,282,288,330,341,358,361,376,384,386,448,465,490,531,577,578,579,645,653,654,655,658,700,708,715,718,726,731,732,733,745,747,752,773,788,790,802,803,804,809,811,814,828,839,844,846,848,862,870,871,875,886,904,909,910,932,933,934,946,947,967,979,981,983,984,999,1000,1001,1002,1003,1004,1007,1008]);

  // All 21 Mega forms with verified shiny & regular GLB files
  const MEGA_GLB_MAP = {"mega-blastoise":{"dex":9,"regFolder":"y","shinyFolder":"megaShiny"},"mega-raichu-x":{"dex":26,"regFolder":"x","shinyFolder":"sx"},"mega-raichu-y":{"dex":26,"regFolder":"y","shinyFolder":"sy"},"mega-feraligatr":{"dex":160,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-scizor":{"dex":212,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-skarmory":{"dex":227,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-blaziken":{"dex":257,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-swampert":{"dex":260,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-gardevoir":{"dex":282,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-manectric":{"dex":310,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-absol":{"dex":359,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-rayquaza":{"dex":384,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-garchomp-z":{"dex":445,"regFolder":"za","shinyFolder":"sza"},"mega-lucario-z":{"dex":448,"regFolder":"za","shinyFolder":"sza"},"mega-darkrai":{"dex":491,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-delphox":{"dex":655,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-greninja":{"dex":658,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-floette":{"dex":670,"regFolder":"mega","shinyFolder":"megaShiny"},"mega-malamar":{"dex":687,"regFolder":"za","shinyFolder":"sza"},"mega-marshadow":{"dex":802,"regFolder":"za","shinyFolder":"sza"},"mega-zeraora":{"dex":807,"regFolder":"mega","shinyFolder":"megaShiny"}};

  function getPokemonGlbSpec(speciesId, isShiny) {
    const megaInfo = MEGA_GLB_MAP[speciesId] || null;
    if (megaInfo) {
      const folder = isShiny ? megaInfo.shinyFolder : megaInfo.regFolder;
      return {
        dex: megaInfo.dex,
        url: `${POKEMON_3D_ASSET_BASE_URL}/${folder}/${megaInfo.dex}.glb`,
        isDedicatedShiny: Boolean(isShiny),
        needsShinyTint: false,
        isMega: true,
      };
    }
    const dex = SPECIES_DEX_MAP[speciesId] || null;
    if (!dex) return null;
    const hasDedicatedShiny = Boolean(isShiny) && SHINY_GLB_DEX_SET.has(dex);
    const folder = hasDedicatedShiny ? 'shiny' : 'regular';
    return {
      dex,
      url: `${POKEMON_3D_ASSET_BASE_URL}/${folder}/${dex}.glb`,
      isDedicatedShiny: hasDedicatedShiny,
      needsShinyTint: Boolean(isShiny) && !hasDedicatedShiny,
      isMega: false,
    };
  }

  function computeGlbFitTransformPure(boundsMin, boundsMax, targetHeight, maxHorizontalSpan) {
    const tH = typeof targetHeight === 'number' && targetHeight > 0 ? targetHeight : 1.5;
    const maxW = typeof maxHorizontalSpan === 'number' && maxHorizontalSpan > 0 ? maxHorizontalSpan : 1.85;
    if (!boundsMin || !boundsMax) {
      return { scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0 };
    }
    const sizeX = Math.max(0.0001, (boundsMax.x || 0) - (boundsMin.x || 0));
    const sizeY = Math.max(0.0001, (boundsMax.y || 0) - (boundsMin.y || 0));
    const sizeZ = Math.max(0.0001, (boundsMax.z || 0) - (boundsMin.z || 0));

    const scaleByH = tH / sizeY;
    const maxHoriz = Math.max(sizeX, sizeZ);
    const scaleByW = maxW / maxHoriz;
    const rawScale = Math.min(scaleByH, scaleByW);
    const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;

    const centerX = ((boundsMin.x || 0) + (boundsMax.x || 0)) * 0.5;
    const centerZ = ((boundsMin.z || 0) + (boundsMax.z || 0)) * 0.5;
    const minY = boundsMin.y || 0;

    return {
      scale,
      offsetX: -centerX * scale,
      offsetY: -minY * scale,
      offsetZ: -centerZ * scale,
    };
  }

  const EXCLUDED_GLB_CLIP_PATTERN =
    /dizzy|impactrueno|appearloop|sleeploop|faiyaa_10\|bd_appear|eye\d+|mouth\d+|stun|down\d+|_ko\b|damage|hate|faint|lose|die|death|dead|sleep/i;

  function pickBestGlbAnimationClipName(clipNames) {
    if (!Array.isArray(clipNames) || clipNames.length === 0) return null;
    const eligible = clipNames.filter(
      (name) => typeof name === 'string' && name.trim().length > 0 && !EXCLUDED_GLB_CLIP_PATTERN.test(name)
    );
    if (eligible.length === 0) return null;

    const primaryPreferred = [
      /idle/i,
      /wait/i,
      /stand/i,
      /hover/i,
      /fly/i,
      /float/i,
      /breath/i,
    ];
    for (const pat of primaryPreferred) {
      const hit = eligible.find((name) => pat.test(name));
      if (hit) return hit;
    }

    const loopHit = eligible.find((name) => /loop/i.test(name));
    if (loopHit) return loopHit;

    const wholeBodyFallbacks = [
      /^bd_appear$/i,
      /bd_appear/i,
      /bd_ev\d+_taa/i,
      /^armatureaction$/i,
      /armatureaction/i,
      /^take\s*\d+/i,
      /^animation$/i,
      /danc/i,
      /roar\d*/i,
    ];
    for (const pat of wholeBodyFallbacks) {
      const hit = eligible.find((name) => pat.test(name));
      if (hit) return hit;
    }
    return null;
  }

  function clipNeedsPingPongLoopPure(clipName) {
    if (typeof clipName !== 'string' || !clipName) return false;
    if (/idle|wait|hover|fly|float|breath|loop|stand|danc|armatureaction|take|animation/i.test(clipName)) {
      return false;
    }
    return /appear|roar|attack|taa/i.test(clipName);
  }

  const SKYSERPENT_IDS = new Set([
    'rayquaza',
    'mega-rayquaza',
    'gyarados',
    'steelix',
    'onix',
    'drakloak',
    'sandaconda',
  ]);
  const HOVER_FLYER_IDS = new Set([
    'butterfree',
    'beedrill',
    'venomoth',
    'golbat',
    'magnemite',
    'mew',
    'mewtwo',
    'articuno',
    'zapdos',
    'moltres',
    'lugia',
    'ho-oh',
    'unown',
    'celebi',
    'flygon',
    'chimecho',
    'latios',
    'latias',
    'manaphy',
    'darkrai',
    'mega-darkrai',
    'solosis',
    'duosion',
    'reuniclus',
    'landorus',
    'floette',
    'mega-floette',
    'noivern',
    'pikipek',
    'trumbeak',
    'toucannon',
    'tapu-fini',
    'cosmoem',
    'poipole',
    'naganadel',
    'bramblin',
    'brambleghast',
    'chi-yu',
    'miraidon',
    'gholdengo',
    'gimmighoul',
    'charizard',
    'dragonite',
    'salamence',
    'aerodactyl',
    'skarmory',
    'mega-skarmory',
    'gardevoir',
    'mega-gardevoir',
    'malamar',
    'mega-malamar',
  ]);
  const QUADRUPED_IDS = new Set([
    'arcanine',
    'growlithe',
    'ninetales',
    'eevee',
    'espeon',
    'vaporeon',
    'jolteon',
    'umbreon',
    'sylveon',
    'absol',
    'mega-absol',
    'bulbasaur',
    'ivysaur',
    'venusaur',
    'lapras',
    'torracat',
    'lycanroc',
    'manectric',
    'mega-manectric',
    'donphan',
    'farigiraf',
    'ting-lu',
    'chien-pao',
    'wo-chien',
    'mudkip',
    'cyclizar',
    'rattata',
    'raticate',
    'persian',
    'paras',
    'parasect',
    'nidoran-f',
    'fennekin',
    'thievul',
    'coalossal',
    'great-tusk',
    'koraidon',
    'cyndaquil',
    'metagross',
    'silvally',
    'araquanid',
    'zygarde',
    'corphish',
    'lotad',
    'mareanie',
  ]);
  const BLOB_IDS = new Set([
    'ditto',
    'jigglypuff',
    'wigglytuff',
    'clefairy',
    'clefable',
    'oddish',
    'gloom',
    'poliwag',
    'pincurchin',
    'nacli',
    'naclstack',
    'garganacl',
    'applin',
    'togepi',
    'rowlet',
    'metapod',
    'kakuna',
    'diglett',
    'dugtrio',
    'snorunt',
    'wooper',
    'eiscue',
    'magikarp',
    'arrokuda',
    'overqwil',
    'bellossom',
    'vileplume',
    'snorlax',
    'tangrowth',
  ]);

  function classifyProceduralMotionStylePure(species) {
    if (!species || !species.id) return 'biped';
    const id = species.id;
    if (id === 'ekans' || id === 'arbok') return 'cobra';
    if (id === 'caterpie' || id === 'weedle' || id === 'falinks') return 'caterpillar';
    if (SKYSERPENT_IDS.has(id)) return 'skyserpent';
    if (
      species.archetype === 'avian' ||
      species.archetype === 'bird' ||
      HOVER_FLYER_IDS.has(id)
    ) {
      return 'flyer';
    }
    if (species.archetype === 'quadruped' || QUADRUPED_IDS.has(id)) return 'quadruped';
    if (species.archetype === 'blob' || BLOB_IDS.has(id)) return 'blob';
    return 'biped';
  }

  const WINGED_SPECIES_IDS = new Set([
    'charizard',
    'mega-charizard-x',
    'mega-charizard-y',
    'butterfree',
    'beedrill',
    'spearow',
    'fearow',
    'golbat',
    'venomoth',
    'articuno',
    'zapdos',
    'moltres',
    'dragonite',
    'aerodactyl',
    'lugia',
    'ho-oh',
    'skarmory',
    'mega-skarmory',
    'flygon',
    'salamence',
    'latios',
    'latias',
    'noivern',
    'pikipek',
    'trumbeak',
    'toucannon',
    'naganadel',
    'poipole',
  ]);

  function hasTrueWingsPure(species) {
    if (!species) return false;
    return (
      species.archetype === 'avian' ||
      species.archetype === 'bird' ||
      WINGED_SPECIES_IDS.has(species.id)
    );
  }

  function canonGlbBoneNamePure(name) {
    if (!name || typeof name !== 'string') return '';
    return name
      .replace(/^\d+[\s_]+/, '')
      .replace(/^pm\d+_\d+_\d+_/, '')
      .replace(/_\d+$/, '')
      .trim();
  }

  function extractOrderNum(str) {
    if (!str) return 0;
    const m = String(str).match(/(\d+)(?:_\d+)?$/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function classifyGlbBoneRolePure(rawBoneName, species) {
    const raw = String(rawBoneName || '');
    const cn = canonGlbBoneNamePure(raw);
    const id = species && species.id ? species.id : '';
    const winged = hasTrueWingsPure(species);

    if (!cn) return { role: 'ignore', side: 'center', chainKey: '', order: 0 };

    if (
      /^\d+$/.test(cn) ||
      /^(_rootJoint|GLTF_created|Origin|Wait|Center|prefab|lod\d*|lod_group|pointlight.*|pm\d+_\d+_\d+.*|.*Skin|.*_mesh(_lod\d+)?|End.*|Eff.*|PT_.*|VriTex.*|RootEye|bashaamo_mega|mesh\d*|02)$/i.test(
        cn
      ) ||
      /^(Hips|Hip|Waist|Pelvis|left_crotch|right_crotch|[LR]Hips)$/i.test(cn)
    ) {
      return { role: 'ignore', side: 'center', chainKey: '', order: 0 };
    }

    if (
      /(Finger|Toe|Thumb|Index|Middle|Ring|Pinky|Eyelid|eyelid|Eye\d*|Teeth|IK|Target|_end)$/i.test(cn) &&
      !/(Foot|Hand|Feeler)/i.test(cn)
    ) {
      return { role: 'ignore', side: 'center', chainKey: '', order: 0 };
    }

    const rawOrd = extractOrderNum(raw);
    const ord = extractOrderNum(cn) || rawOrd;

    if (/^(Spine|Chest|Torso)[A-Z_]?\d*$/i.test(cn) || /^spine(_\d+)?$/i.test(cn)) {
      return { role: 'spine', side: 'center', chainKey: 'spine', order: ord };
    }
    if (/^(PG_)?Neck\d*$/i.test(cn) || /^neck(_\d+)?$/i.test(cn)) {
      return { role: 'neck', side: 'center', chainKey: 'neck', order: ord };
    }
    if (/^Head([A-C]|\d*)$/i.test(cn)) {
      const letter = cn.match(/^Head([A-C])$/i);
      return {
        role: 'head',
        side: 'center',
        chainKey: letter ? `Head${letter[1].toUpperCase()}` : 'Head',
        order: ord,
      };
    }

    // Skirts, floating jelly lobes, Dress rims
    if (/^(Pelvis_ex\d+|(front|back|left|right)_skirt(_\d+)?|root_skirt|[LR]Hips[A-D])$/i.test(cn)) {
      const mSide = cn.match(/^(left|L|right|R)/i);
      const side = mSide ? (/^l/i.test(mSide[1]) ? 'left' : 'right') : 'center';
      return {
        role: 'skirt',
        side,
        chainKey: cn.replace(/\d+$/, ''),
        order: ord || rawOrd,
      };
    }

    // Tails (single & Ninetales / Ho-Oh multi-tails)
    const tailMatch = cn.match(/^([LR])?Tail([A-Z]?)\d*$/i);
    if (tailMatch) {
      const sidePrefix = tailMatch[1] ? tailMatch[1].toUpperCase() : '';
      const branch = tailMatch[2] ? tailMatch[2].toUpperCase() : '';
      const side = sidePrefix === 'L' ? 'left' : sidePrefix === 'R' ? 'right' : 'center';
      return {
        role: 'tail',
        side,
        chainKey: `${sidePrefix}Tail${branch}`,
        order: ord,
      };
    }

    // Jaws, Mouths, Beaks, Tongues
    if (
      /^(RootJaw|UpperJaw\d*|LowerJaw\d*|Jaw\d*|[LR](UpperJaw|LowerJaw|Jaw|Beak[A-B]?)\d*|Mouth|UpperBeak|LowerBeak|Beak\d*|Tongue\d*|upper_jaw|lower_jaw|root_lower_jaw|left_jaw|right_jaw|left_upper_jaw|right_upper_jaw|left_lower_jaw|right_lower_jaw)$/i.test(
        cn
      )
    ) {
      const side = /^(L|left)/i.test(cn) ? 'left' : /^(R|right)/i.test(cn) ? 'right' : 'center';
      return { role: 'jaw', side, chainKey: cn.replace(/\d+$/, ''), order: ord };
    }

    // Head crests, trunks, noses, central Hair/Curl
    if (/^(Head_ex|Curl|Nose\d*|[LR]Nose|Hair[A-Z]?\d*|Hair|root_hair)$/i.test(cn)) {
      const side = /^L/i.test(cn) ? 'left' : /^R/i.test(cn) ? 'right' : 'center';
      return { role: 'headEx', side, chainKey: cn.replace(/\d+$/, ''), order: ord };
    }

    // Ears & Horns
    if (/^((L_?|Left_?|R_?|Right_?)(Ear|Horn)\d*|Ear|horn|left_horn|right_horn)$/i.test(cn)) {
      const side = /^(L|left)/i.test(cn) ? 'left' : /^(R|right)/i.test(cn) ? 'right' : 'center';
      return { role: 'ear', side, chainKey: `${side}Ear`, order: ord };
    }

    // Charizard's wings are LFeeler1..6 / RFeeler1..6 while LArm..LHand are its front claws
    if (id === 'charizard') {
      const chWing = cn.match(/^([LR])Feeler(\d+)$/i);
      if (chWing) {
        const side = chWing[1].toUpperCase() === 'L' ? 'left' : 'right';
        return { role: 'wing', side, chainKey: `${side}MainWing`, order: parseInt(chWing[2], 10) };
      }
    }

    // Butterfree's wings are LFeelerC1..7 / RFeelerC1..7
    if (id === 'butterfree') {
      const bfWing = cn.match(/^([LR])FeelerC(\d+)$/i);
      if (bfWing) {
        const side = bfWing[1].toUpperCase() === 'L' ? 'left' : 'right';
        return { role: 'wing', side, chainKey: `${side}MainWing`, order: parseInt(bfWing[2], 10) };
      }
    }

    // Mega Absol's angel wings are LFeelerB..M / RFeelerB..M
    if (id === 'mega-absol') {
      const maWing = cn.match(/^([LR])Feeler([B-M])(\d*)$/i);
      if (maWing) {
        const side = maWing[1].toUpperCase() === 'L' ? 'left' : 'right';
        const branch = maWing[2].toUpperCase();
        const seg = maWing[3] ? parseInt(maWing[3], 10) : 1;
        return { role: 'wingFeather', side, chainKey: `${side}Wing_${branch}`, order: seg };
      }
    }

    // Explicit wing bones & feathered flyer Arm/Forearm/Hand/Wing_ex chains
    const snakeWing = cn.match(/^(left|right)_(?:root_)?wing(?:_([a-z]))?(?:_(\d+))?$/i);
    if (snakeWing) {
      const side = snakeWing[1].toLowerCase();
      const branch = snakeWing[2] ? snakeWing[2].toUpperCase() : 'Main';
      return {
        role: 'wing',
        side,
        chainKey: `${side}Wing_${branch}`,
        order: snakeWing[3] ? parseInt(snakeWing[3], 10) : snakeWing[2] ? rawOrd : 0,
      };
    }
    const pgWingEx = cn.match(/^([LR])_Wing(_ex)?$/i);
    if (pgWingEx) {
      const side = pgWingEx[1].toUpperCase() === 'L' ? 'left' : 'right';
      return { role: 'wing', side, chainKey: `${side}MainWing`, order: 8 };
    }

    // Winged species whose wings use UpperArm/Shoulder/Arm/Forearm/Hand (excl. Charizard claws)
    if (winged && id !== 'charizard') {
      const birdArmMatch = cn.match(
        /^(L_?|Left_?|R_?|Right_?)(Shoulder|Upper_?Arm|ArmSub|Arm|Clavicle|Fore_?arm|Lower_?Arm|Hand)([A-Z]?)(\d*)$/i
      );
      if (birdArmMatch) {
        const side = /^l/i.test(birdArmMatch[1]) ? 'left' : 'right';
        const part = birdArmMatch[2].toLowerCase();
        const subNum = birdArmMatch[4] ? parseInt(birdArmMatch[4], 10) : 1;
        // Venomoth uses Arm/Arm2/Arm3 for multiple pairs of insect wings
        const chainSuffix = id === 'venomoth' && subNum > 1 ? `_${subNum}` : '';
        let depth = 2;
        if (/shoulder|clavicle/.test(part)) depth = 1;
        else if (/fore|lower/.test(part)) depth = 4 + (subNum > 1 ? subNum : 0);
        else if (/hand/.test(part)) depth = 6 + (subNum > 1 ? subNum : 0);
        else if (/armsub/.test(part)) depth = 3;
        return { role: 'wing', side, chainKey: `${side}MainWing${chainSuffix}`, order: depth };
      }

      const flyerFeeler = cn.match(/^(tr)?([LR])(Feeler)([A-Z]?)(\d*)$/i);
      if (flyerFeeler) {
        const side = flyerFeeler[2].toUpperCase() === 'L' ? 'left' : 'right';
        const branch = flyerFeeler[4] ? flyerFeeler[4].toUpperCase() : 'Main';
        const seg = flyerFeeler[5] ? parseInt(flyerFeeler[5], 10) : 1;
        return { role: 'wingFeather', side, chainKey: `${side}Feather_${branch}`, order: seg };
      }
    }

    // Machamp upper pair of arms (*2)
    if (id === 'machamp') {
      if (/^([LR])(Shoulder|Arm)2$/i.test(cn)) {
        const side = /^L/i.test(cn) ? 'left' : 'right';
        return { role: 'upperArm', side, chainKey: `${side}UpperArm`, order: /Shoulder/i.test(cn) ? 1 : 2 };
      }
      if (/^([LR])ForeArm2$/i.test(cn)) {
        const side = /^L/i.test(cn) ? 'left' : 'right';
        return { role: 'upperForeArm', side, chainKey: `${side}UpperArm`, order: 3 };
      }
    }

    // Arms, Shoulders, Forearms, Hands, Claws
    const shoulderM = cn.match(/^(L_?|Left_?|R_?|Right_?)(Shoulder|Clavicle)\d*$/i);
    if (shoulderM) {
      const side = /^l/i.test(shoulderM[1]) ? 'left' : 'right';
      return { role: 'armShoulder', side, chainKey: `${side}Arm${ord || 1}`, order: 1 };
    }
    const armM = cn.match(/^(L_?|Left_?|R_?|Right_?)(Upper_?Arm|ArmSub|Arm)\d*$/i) || cn.match(/^(left|right)_arm$/i);
    if (armM) {
      const side = /^l/i.test(armM[1]) ? 'left' : 'right';
      return {
        role: 'arm',
        side,
        chainKey: `${side}Arm${ord || 1}`,
        order: /sub/i.test(cn) ? 3 : rawOrd || 2,
      };
    }
    const forearmM =
      cn.match(/^(L_?|Left_?|R_?|Right_?)(Fore_?arm|Lower_?Arm|ForeArmSub)\d*$/i) ||
      cn.match(/^(left|right)_arm_\d+_roll$/i);
    if (forearmM) {
      const side = /^l/i.test(forearmM[1]) ? 'left' : 'right';
      return { role: 'foreArm', side, chainKey: `${side}Arm${ord || 1}`, order: 4 };
    }
    const handM =
      cn.match(/^(L_?|Left_?|R_?|Right_?)(Hand|Claw)[A-Z]?\d*$/i) ||
      cn.match(/^(left|right)_hand(_roll)?$/i);
    if (handM) {
      const side = /^l/i.test(handM[1]) ? 'left' : 'right';
      return { role: 'hand', side, chainKey: `${side}Arm${ord || 1}`, order: 5 };
    }

    // Legs (Thigh -> Calf/Leg -> Foot)
    const legM =
      cn.match(/^(L_?|Left_?|R_?|Right_?)(Thigh|HindLeg|FrontLeg|Leg|Calf|Foot)[A-Z]?\d*$/i) ||
      cn.match(/^(left|right)_(leg|foot)$/i);
    if (legM) {
      const side = /^l/i.test(legM[1]) ? 'left' : 'right';
      let depth = 1;
      if (/leg|calf/i.test(cn)) depth = 2;
      else if (/foot/i.test(cn)) depth = 3;
      return { role: 'leg', side, chainKey: `${side}Leg${ord || 1}`, order: depth };
    }

    // Feelers, Whiskers (Magikarp LFeeler1..5), Barbels, Side-Hair, Wrist Fire Plumes (Mega Blaziken L_Fire1..8)
    const feelerSideM =
      cn.match(/^(?:tr)?(L|Left_?|R|Right_?)(Feeler|Hair|_Fire)([A-Z_]?)(\d*)$/i) ||
      cn.match(/^(left|right)_(feeler|hair)(?:_([a-z]))?(?:_\d+)?$/i);
    if (feelerSideM) {
      const side = /^l/i.test(feelerSideM[1]) ? 'left' : 'right';
      const stem = feelerSideM[2].replace(/^_/, '');
      const branch = feelerSideM[3] ? feelerSideM[3].toUpperCase() : '';
      const seg = feelerSideM[4] ? parseInt(feelerSideM[4], 10) : rawOrd || 1;
      return {
        role: 'feeler',
        side,
        chainKey: `${side}_${stem}${branch}`,
        order: seg,
      };
    }

    const feelerCenterM = cn.match(/^(Feeler|feeler|UpperFeeler|LowerFeeler|RootFeeler)([A-Z_]?)(\d*)$/i);
    if (feelerCenterM) {
      const stem = feelerCenterM[1];
      const branch = feelerCenterM[2] ? feelerCenterM[2].toUpperCase() : '';
      const seg = feelerCenterM[3] ? parseInt(feelerCenterM[3], 10) : rawOrd || 1;
      return {
        role: 'feeler',
        side: 'center',
        chainKey: `${stem}${branch}`,
        order: seg,
      };
    }

    return { role: 'other', side: 'center', chainKey: cn, order: ord };
  }

  // Signature Moves & Type VFX Registry
  const DEFAULT_MOVE_BY_TYPE = {
    normal: { name: 'Hyper Beam', type: 'normal', vfx: 'beam' },
    fire: { name: 'Flamethrower', type: 'fire', vfx: 'flamethrower' },
    water: { name: 'Hydro Pump', type: 'water', vfx: 'hydropump' },
    electric: { name: 'Thunderbolt', type: 'electric', vfx: 'thunderbolt' },
    grass: { name: 'Vine Whip', type: 'grass', vfx: 'vinewhip' },
    ice: { name: 'Blizzard', type: 'ice', vfx: 'blizzard' },
    fighting: { name: 'Aura Sphere', type: 'fighting', vfx: 'aura' },
    poison: { name: 'Sludge Bomb', type: 'poison', vfx: 'sludge' },
    ground: { name: 'Earthquake', type: 'ground', vfx: 'earth' },
    flying: { name: 'Wing Attack', type: 'flying', vfx: 'wingattack' },
    psychic: { name: 'Psychic', type: 'psychic', vfx: 'psychic' },
    bug: { name: 'X-Scissor', type: 'bug', vfx: 'slash' },
    rock: { name: 'Stone Edge', type: 'rock', vfx: 'rock' },
    ghost: { name: 'Shadow Ball', type: 'ghost', vfx: 'shadow' },
    dragon: { name: 'Dragon Pulse', type: 'dragon', vfx: 'dragon' },
    dark: { name: 'Dark Pulse', type: 'dark', vfx: 'dark' },
    steel: { name: 'Flash Cannon', type: 'steel', vfx: 'steel' },
    fairy: { name: 'Moonblast', type: 'fairy', vfx: 'fairy' },
  };

  const SIGNATURE_MOVES_BY_SPECIES = {
    charizard: [
      { name: 'Flamethrower', type: 'fire', vfx: 'flamethrower' },
      { name: 'Wing Attack', type: 'flying', vfx: 'wingattack' },
    ],
    blastoise: [{ name: 'Hydro Pump', type: 'water', vfx: 'hydropump' }],
    'mega-blastoise': [{ name: 'Hydro Cannon', type: 'water', vfx: 'hydropump' }],
    venusaur: [
      { name: 'Vine Whip', type: 'grass', vfx: 'vinewhip' },
      { name: 'Sludge Bomb', type: 'poison', vfx: 'sludge' },
    ],
    articuno: [
      { name: 'Blizzard', type: 'ice', vfx: 'blizzard' },
      { name: 'Wing Attack', type: 'flying', vfx: 'wingattack' },
    ],
    zapdos: [
      { name: 'Thunderbolt', type: 'electric', vfx: 'thunderbolt' },
      { name: 'Drill Peck', type: 'flying', vfx: 'wingattack' },
    ],
    moltres: [
      { name: 'Fire Blast', type: 'fire', vfx: 'flamethrower' },
      { name: 'Sky Attack', type: 'flying', vfx: 'wingattack' },
    ],
    pikachu: [{ name: 'Thunderbolt', type: 'electric', vfx: 'thunderbolt' }],
    raichu: [{ name: 'Volt Tackle', type: 'electric', vfx: 'thunderbolt' }],
    'mega-raichu-x': [
      { name: 'Thunder Punch', type: 'electric', vfx: 'thunderbolt' },
      { name: 'Close Combat', type: 'fighting', vfx: 'aura' },
    ],
    'mega-raichu-y': [
      { name: 'Thunderbolt', type: 'electric', vfx: 'thunderbolt' },
      { name: 'Psychic', type: 'psychic', vfx: 'psychic' },
    ],
    squirtle: [{ name: 'Water Gun', type: 'water', vfx: 'hydropump' }],
    wartortle: [{ name: 'Water Pulse', type: 'water', vfx: 'hydropump' }],
    bulbasaur: [
      { name: 'Vine Whip', type: 'grass', vfx: 'vinewhip' },
      { name: 'Sludge Bomb', type: 'poison', vfx: 'sludge' },
    ],
    ivysaur: [
      { name: 'Razor Leaf', type: 'grass', vfx: 'vinewhip' },
      { name: 'Sludge Bomb', type: 'poison', vfx: 'sludge' },
    ],
    charmander: [{ name: 'Flamethrower', type: 'fire', vfx: 'flamethrower' }],
    charmeleon: [{ name: 'Flame Burst', type: 'fire', vfx: 'flamethrower' }],
    gengar: [
      { name: 'Shadow Ball', type: 'ghost', vfx: 'shadow' },
      { name: 'Sludge Bomb', type: 'poison', vfx: 'sludge' },
    ],
    mewtwo: [{ name: 'Psystrike', type: 'psychic', vfx: 'psychic' }],
    mew: [{ name: 'Psychic', type: 'psychic', vfx: 'psychic' }],
    rayquaza: [
      { name: 'Outrage', type: 'dragon', vfx: 'dragon' },
      { name: 'Dragon Ascent', type: 'flying', vfx: 'wingattack' },
    ],
    'mega-rayquaza': [
      { name: 'Outrage', type: 'dragon', vfx: 'dragon' },
      { name: 'Dragon Ascent', type: 'flying', vfx: 'wingattack' },
    ],
    gyarados: [
      { name: 'Hydro Pump', type: 'water', vfx: 'hydropump' },
      { name: 'Hurricane', type: 'flying', vfx: 'wingattack' },
    ],
    dragonite: [
      { name: 'Dragon Claw', type: 'dragon', vfx: 'dragon' },
      { name: 'Wing Attack', type: 'flying', vfx: 'wingattack' },
    ],
    lucario: [
      { name: 'Aura Sphere', type: 'fighting', vfx: 'aura' },
      { name: 'Flash Cannon', type: 'steel', vfx: 'steel' },
    ],
    'mega-lucario-z': [
      { name: 'Aura Sphere', type: 'fighting', vfx: 'aura' },
      { name: 'Meteor Mash', type: 'steel', vfx: 'steel' },
    ],
    greninja: [
      { name: 'Water Shuriken', type: 'water', vfx: 'hydropump' },
      { name: 'Dark Pulse', type: 'dark', vfx: 'dark' },
    ],
    'mega-greninja': [
      { name: 'Water Shuriken', type: 'water', vfx: 'hydropump' },
      { name: 'Night Slash', type: 'dark', vfx: 'dark' },
    ],
    arcanine: [{ name: 'Flare Blitz', type: 'fire', vfx: 'flamethrower' }],
    snorlax: [{ name: 'Body Slam', type: 'normal', vfx: 'beam' }],
    tyranitar: [
      { name: 'Stone Edge', type: 'rock', vfx: 'rock' },
      { name: 'Crunch', type: 'dark', vfx: 'dark' },
    ],
    metagross: [
      { name: 'Meteor Mash', type: 'steel', vfx: 'steel' },
      { name: 'Zen Headbutt', type: 'psychic', vfx: 'psychic' },
    ],
    salamence: [
      { name: 'Draco Meteor', type: 'dragon', vfx: 'dragon' },
      { name: 'Fly', type: 'flying', vfx: 'wingattack' },
    ],
    garchomp: [
      { name: 'Dragon Claw', type: 'dragon', vfx: 'dragon' },
      { name: 'Earthquake', type: 'ground', vfx: 'earth' },
    ],
    'mega-garchomp-z': [
      { name: 'Draco Meteor', type: 'dragon', vfx: 'dragon' },
      { name: 'Earth Power', type: 'ground', vfx: 'earth' },
    ],
    gardevoir: [
      { name: 'Psychic', type: 'psychic', vfx: 'psychic' },
      { name: 'Moonblast', type: 'fairy', vfx: 'fairy' },
    ],
    'mega-gardevoir': [
      { name: 'Psychic', type: 'psychic', vfx: 'psychic' },
      { name: 'Moonblast', type: 'fairy', vfx: 'fairy' },
    ],
    scizor: [
      { name: 'X-Scissor', type: 'bug', vfx: 'slash' },
      { name: 'Bullet Punch', type: 'steel', vfx: 'steel' },
    ],
    'mega-scizor': [
      { name: 'X-Scissor', type: 'bug', vfx: 'slash' },
      { name: 'Bullet Punch', type: 'steel', vfx: 'steel' },
    ],
    lugia: [
      { name: 'Psychic', type: 'psychic', vfx: 'psychic' },
      { name: 'Aeroblast', type: 'flying', vfx: 'wingattack' },
    ],
    'ho-oh': [
      { name: 'Sacred Fire', type: 'fire', vfx: 'flamethrower' },
      { name: 'Brave Bird', type: 'flying', vfx: 'wingattack' },
    ],
    blaziken: [
      { name: 'Blaze Kick', type: 'fire', vfx: 'flamethrower' },
      { name: 'Sky Uppercut', type: 'fighting', vfx: 'aura' },
    ],
    'mega-blaziken': [
      { name: 'Blaze Kick', type: 'fire', vfx: 'flamethrower' },
      { name: 'Close Combat', type: 'fighting', vfx: 'aura' },
    ],
    swampert: [
      { name: 'Muddy Water', type: 'water', vfx: 'hydropump' },
      { name: 'Earthquake', type: 'ground', vfx: 'earth' },
    ],
    'mega-swampert': [
      { name: 'Hydro Pump', type: 'water', vfx: 'hydropump' },
      { name: 'Earthquake', type: 'ground', vfx: 'earth' },
    ],
    ceruledge: [
      { name: 'Bitter Blade', type: 'fire', vfx: 'flamethrower' },
      { name: 'Shadow Claw', type: 'ghost', vfx: 'shadow' },
    ],
    tinkaton: [
      { name: 'Play Rough', type: 'fairy', vfx: 'fairy' },
      { name: 'Gigaton Hammer', type: 'steel', vfx: 'steel' },
    ],
    darkrai: [{ name: 'Dark Void', type: 'dark', vfx: 'dark' }],
    'mega-darkrai': [{ name: 'Dark Void', type: 'dark', vfx: 'dark' }],
    zeraora: [{ name: 'Plasma Fists', type: 'electric', vfx: 'thunderbolt' }],
    'mega-zeraora': [{ name: 'Plasma Fists', type: 'electric', vfx: 'thunderbolt' }],
    marshadow: [
      { name: 'Close Combat', type: 'fighting', vfx: 'aura' },
      { name: 'Spectral Thief', type: 'ghost', vfx: 'shadow' },
    ],
    'mega-marshadow': [
      { name: 'Close Combat', type: 'fighting', vfx: 'aura' },
      { name: 'Spectral Thief', type: 'ghost', vfx: 'shadow' },
    ],
    koraidon: [
      { name: 'Collision Course', type: 'fighting', vfx: 'aura' },
      { name: 'Outrage', type: 'dragon', vfx: 'dragon' },
    ],
    miraidon: [
      { name: 'Electro Drift', type: 'electric', vfx: 'thunderbolt' },
      { name: 'Dragon Pulse', type: 'dragon', vfx: 'dragon' },
    ],
    lapras: [
      { name: 'Surf', type: 'water', vfx: 'hydropump' },
      { name: 'Ice Beam', type: 'ice', vfx: 'blizzard' },
    ],
    machamp: [{ name: 'Dynamic Punch', type: 'fighting', vfx: 'aura' }],
    alakazam: [{ name: 'Psychic', type: 'psychic', vfx: 'psychic' }],
    absol: [{ name: 'Night Slash', type: 'dark', vfx: 'dark' }],
    'mega-absol': [{ name: 'Night Slash', type: 'dark', vfx: 'dark' }],
    eevee: [{ name: 'Swift', type: 'normal', vfx: 'beam' }],
    espeon: [{ name: 'Psychic', type: 'psychic', vfx: 'psychic' }],
    umbreon: [{ name: 'Dark Pulse', type: 'dark', vfx: 'dark' }],
    sylveon: [{ name: 'Moonblast', type: 'fairy', vfx: 'fairy' }],
    jolteon: [{ name: 'Thunderbolt', type: 'electric', vfx: 'thunderbolt' }],
    vaporeon: [{ name: 'Hydro Pump', type: 'water', vfx: 'hydropump' }],
    mimikyu: [
      { name: 'Shadow Claw', type: 'ghost', vfx: 'shadow' },
      { name: 'Play Rough', type: 'fairy', vfx: 'fairy' },
    ],
    delphox: [
      { name: 'Mystical Fire', type: 'fire', vfx: 'flamethrower' },
      { name: 'Psychic', type: 'psychic', vfx: 'psychic' },
    ],
    'mega-delphox': [
      { name: 'Mystical Fire', type: 'fire', vfx: 'flamethrower' },
      { name: 'Psyshock', type: 'psychic', vfx: 'psychic' },
    ],
    gholdengo: [
      { name: 'Make It Rain', type: 'steel', vfx: 'steel' },
      { name: 'Shadow Ball', type: 'ghost', vfx: 'shadow' },
    ],
    kingambit: [
      { name: 'Kowtow Cleave', type: 'dark', vfx: 'dark' },
      { name: 'Iron Head', type: 'steel', vfx: 'steel' },
    ],
  };

  function getPokemonMovesPure(species) {
    const id = species && species.id ? species.id : '';
    const types = species && Array.isArray(species.types) && species.types.length > 0 ? species.types : ['normal'];
    const custom = SIGNATURE_MOVES_BY_SPECIES[id];
    if (Array.isArray(custom) && custom.length > 0) {
      const primary = Object.assign({}, custom[0]);
      let secondary = custom[1] ? Object.assign({}, custom[1]) : null;
      if (!secondary && types.length > 1 && types[1] && types[1] !== primary.type) {
        const fb2 = DEFAULT_MOVE_BY_TYPE[types[1]] || DEFAULT_MOVE_BY_TYPE.normal;
        secondary = Object.assign({}, fb2);
      }
      return { primary, secondary };
    }
    const primaryType = types[0] || 'normal';
    const pDef = DEFAULT_MOVE_BY_TYPE[primaryType] || DEFAULT_MOVE_BY_TYPE.normal;
    const primary = Object.assign({}, pDef);
    let secondary = null;
    if (types.length > 1 && types[1] && types[1] !== primaryType) {
      const sDef = DEFAULT_MOVE_BY_TYPE[types[1]] || DEFAULT_MOVE_BY_TYPE.normal;
      secondary = Object.assign({}, sDef);
    }
    return { primary, secondary };
  }

  const RECESSED_OR_FORWARD_EYE_SPECIES = new Set([
    'kingambit',
    'garganacl',
    'great-tusk',
    'blastoise',
    'mega-blaziken',
    'gimmighoul',
    'gholdengo',
    'darkrai',
    'mega-darkrai',
    'gardevoir',
    'mega-gardevoir',
    'nacli',
    'naclstack',
    'cyclizar',
    'ekans',
    'arbok',
    'rayquaza',
    'mega-rayquaza',
    'mega-skarmory',
    'skarmory',
    'flygon',
    'araquanid',
    'absol',
    'mega-absol',
    'donphan',
    'ting-lu',
    'wo-chien',
    'coalossal',
    'ceruledge',
    'eiscue',
  ]);

  function shouldUseAerialCatchPitchPure(species, sizeX, sizeY) {
    if (!species) return false;
    return Boolean(hasTrueWingsPure(species));
  }

  function getCatchPitchSlopePure(species, sizeX, sizeY) {
    if (!species) return 0.06;
    if (species.id === 'metagross') return 0.03;
    if (RECESSED_OR_FORWARD_EYE_SPECIES.has(species.id)) return 0.04;
    if (shouldUseAerialCatchPitchPure(species, sizeX, sizeY)) return 0.10;
    return 0.06;
  }

  function computeCatchCameraFramingPure(params) {
    const p = params || {};
    const species = p.species || null;
    const sizeX = Math.max(0.9, typeof p.sizeX === 'number' ? p.sizeX : 1.6);
    const sizeY = Math.max(0.9, typeof p.sizeY === 'number' ? p.sizeY : 1.6);
    const sizeZ = Math.max(0.9, typeof p.sizeZ === 'number' ? p.sizeZ : 1.4);
    const centerY = typeof p.centerY === 'number' ? p.centerY : 1.45 + sizeY * 0.5;
    const stageZ = typeof p.stageZ === 'number' ? p.stageZ : -1.65;
    const width = Math.max(1, typeof p.width === 'number' ? p.width : 1440);
    const height = Math.max(1, typeof p.height === 'number' ? p.height : 900);
    const aspect = Math.max(0.35, width / height);

    const fov = aspect < 0.75 ? 50 : 44;
    const vTan = Math.tan((fov * Math.PI) / 360);
    const hTan = vTan * aspect;
    const usableHeightFrac = 0.48;
    const usableWidthFrac = aspect < 0.75 ? 0.80 : 0.78;

    const reqDistV = (sizeY * 0.5) / (vTan * usableHeightFrac);
    const reqDistH = (Math.max(sizeX, sizeZ * 0.75) * 0.5) / (hTan * usableWidthFrac);
    const distFromFront = Math.max(6.0, reqDistV, reqDistH) + sizeZ * 0.42;
    const camZ = stageZ + distFromFront;
    const halfHAtTarget = distFromFront * vTan;
    const centerBiasFrac = aspect < 0.75 ? 0.18 : 0.20;
    const lookY = Math.max(1.15, centerY - halfHAtTarget * centerBiasFrac);

    const pitchSlope = getCatchPitchSlopePure(species, sizeX, sizeY);
    const minPitchDrop = species && species.id === 'metagross' ? 0.22 : Math.max(0.24, Math.min(0.45, sizeY * 0.25));
    const camY = lookY + Math.max(minPitchDrop, distFromFront * pitchSlope);

    const ballDist = Math.min(4.8, Math.max(3.2, distFromFront * 0.42));
    const halfHAtBall = ballDist * vTan;
    const ndcBallY = aspect < 0.75 ? -0.35 : -0.36;

    return {
      fov,
      aspect,
      distFromFront,
      camY,
      camZ,
      lookY,
      pitchSlope,
      ballDist,
      halfHAtBall,
      ndcBallY,
      hitY: Math.min(5.4, Math.max(1.85, centerY)),
    };
  }

  const GLB_FACING_CORRECTIONS = {
    koraidon: { yawY: 1.88, pitchX: 0 },
    miraidon: { yawY: 1.15, pitchX: 0 },
    melmetal: { yawY: Math.PI * 0.5, pitchX: 0 },
    'mega-lucario-z': { yawY: -0.42, pitchX: 0 },
    rayquaza: { yawY: -0.32, pitchX: 0 },
    'mega-rayquaza': { yawY: -0.26, pitchX: 0 },
    gyarados: { yawY: -0.28, pitchX: 0 },
    cyclizar: { yawY: 0.14, pitchX: -0.14 },
    sandaconda: { yawY: 0.55, pitchX: 0 },
    donphan: { yawY: 0.42, pitchX: 0 },
    metapod: { yawY: -0.42, pitchX: 0 },
    toucannon: { yawY: 0.42, pitchX: 0 },
    'mega-skarmory': { yawY: 0.35, pitchX: 0.12 },
    arrokuda: { yawY: 0.55, pitchX: 0 },
    'mega-feraligatr': { yawY: 0.24, pitchX: 0 },
  };

  function getGlbCatchFacingRotationPure(speciesId) {
    if (!speciesId || !GLB_FACING_CORRECTIONS[speciesId]) {
      return { yawY: 0, pitchX: 0 };
    }
    return {
      yawY: GLB_FACING_CORRECTIONS[speciesId].yawY || 0,
      pitchX: GLB_FACING_CORRECTIONS[speciesId].pitchX || 0,
    };
  }

  function classifyBattleVfxVariantPure(move) {
    const baseVfx = (move && move.vfx) || 'beam';
    const name = String((move && move.name) || '').toLowerCase();

    if (baseVfx === 'flamethrower') {
      if (/fire blast|sacred fire|flare blitz/.test(name)) return 'fire_blast';
      return 'flamethrower';
    }
    if (baseVfx === 'hydropump') {
      if (/shuriken/.test(name)) return 'water_shuriken';
      if (/surf|muddy water/.test(name)) return 'water_surf';
      return 'hydropump';
    }
    if (baseVfx === 'vinewhip') {
      if (/razor leaf/.test(name)) return 'razor_leaf';
      return 'vinewhip';
    }
    if (baseVfx === 'blizzard') {
      if (/ice beam/.test(name)) return 'ice_beam';
      return 'blizzard';
    }
    if (baseVfx === 'wingattack') {
      if (/aeroblast|dragon ascent|hurricane|sky attack/.test(name)) return 'aeroblast';
      return 'wingattack';
    }
    if (baseVfx === 'aura') {
      if (/close combat|dynamic punch|sky uppercut|collision/.test(name)) return 'aura_rush';
      return 'aura_sphere';
    }
    if (baseVfx === 'steel') {
      if (/make it rain/.test(name)) return 'steel_rain';
      if (/meteor mash|gigaton|iron head|bullet punch/.test(name)) return 'steel_meteor';
      return 'steel_beam';
    }
    if (baseVfx === 'dragon') {
      if (/draco meteor/.test(name)) return 'dragon_meteor';
      if (/dragon claw/.test(name)) return 'dragon_claw';
      return 'dragon_pulse';
    }
    return baseVfx;
  }

  function selectBattleMovePure(attackerSpecies, defenderTypes) {
    const moves = getPokemonMovesPure(attackerSpecies);
    const eff1 = computeTypeEffectiveness([moves.primary.type], defenderTypes);
    if (moves.secondary) {
      const eff2 = computeTypeEffectiveness([moves.secondary.type], defenderTypes);
      // Secondary move is used ONLY if it has type advantage (>1) and the primary move does NOT (<=1)
      if (eff2 > 1 && eff1 <= 1) {
        return Object.assign({}, moves.secondary, { isSecondary: true, effectiveness: eff2 });
      }
    }
    return Object.assign({}, moves.primary, { isSecondary: false, effectiveness: eff1 });
  }

  function recommendRocketCounterPure(collection, balloonTypes) {
    if (!Array.isArray(collection) || collection.length === 0) return null;
    const enemyTypes =
      Array.isArray(balloonTypes) && balloonTypes.length > 0 ? balloonTypes : ['normal'];

    let best = null;
    for (const rec of collection) {
      if (!rec || !rec.species) continue;
      const lv = normalizePokemonLevel(rec.level);
      const outcome = resolveRocketBattleOutcome(rec.species.types, enemyTypes, {
        isDark: Boolean(rec.isDark),
        isLight: Boolean(rec.isLight),
        isLarge: Boolean(rec.isLarge),
        stars: rec.stars,
        level: lv,
        isMega: Boolean(rec.species.isMega),
        isLegendary: isLegendarySpeciesPure(rec.species),
      });
      const candidate = {
        record: rec,
        winChance: outcome.winChance,
        reason: outcome.reason,
        notMaxLevel: lv < MAX_POKEMON_LEVEL ? 1 : 0,
        hasMega: Array.isArray(rec.species.megaIds) && rec.species.megaIds.length > 0 ? 1 : 0,
        hasNormalEvo: Array.isArray(rec.species.evolvesTo) && rec.species.evolvesTo.length > 0 ? 1 : 0,
        stars: typeof rec.stars === 'number' ? rec.stars : 0,
        level: lv,
      };
      if (!best) {
        best = candidate;
        continue;
      }
      const winDiff = candidate.winChance - best.winChance;
      if (winDiff > 1e-6) {
        best = candidate;
      } else if (Math.abs(winDiff) <= 1e-6) {
        if (candidate.notMaxLevel !== best.notMaxLevel) {
          if (candidate.notMaxLevel > best.notMaxLevel) best = candidate;
        } else if (candidate.hasMega !== best.hasMega) {
          if (candidate.hasMega > best.hasMega) best = candidate;
        } else if (candidate.hasNormalEvo !== best.hasNormalEvo) {
          if (candidate.hasNormalEvo > best.hasNormalEvo) best = candidate;
        } else if (candidate.stars !== best.stars) {
          if (candidate.stars > best.stars) best = candidate;
        } else if (candidate.level < best.level) {
          best = candidate;
        }
      }
    }
    return best;
  }

  function rollEliteFourRewardEncounterPure(speciesList, rng) {
    const fn = rng || Math.random;
    const list = Array.isArray(speciesList) ? speciesList : [];
    const megaPool = list.filter((s) => s && s.isMega);
    const wantMega = megaPool.length > 0 && fn() < 0.1;
    const species = wantMega
      ? megaPool[Math.min(megaPool.length - 1, Math.floor(fn() * megaPool.length))]
      : pickWeightedWildSpecies(list, fn);
    const isShiny = fn() < 0.1;
    return {
      species,
      isShiny,
      isDark: false,
      isLight: false,
      stars: 4,
      nature: rollNature(fn),
      maxAttempts: 6,
      attemptsUsed: 0,
      isEliteFourReward: true,
    };
  }

  function filterAndSortBoxCollectionPure(collection, opts) {
    const list = Array.isArray(collection) ? collection : [];
    const options = opts || {};
    const filter = options.filter || 'all';
    const q = typeof options.searchQuery === 'string' ? options.searchQuery.trim().toLowerCase() : '';
    const sortBy = options.sortBy || 'caught-desc';

    const indexed = list
      .map((rec, idx) => ({ rec, idx }))
      .filter(({ rec }) => {
        if (!rec || !rec.species) return false;
        if (filter === '4star' && rec.stars !== 4) return false;
        if (filter === 'favorite' && !rec.isFavorite) return false;
        if (filter === 'shiny' && !rec.isShiny) return false;
        if (filter === 'dark' && !rec.isDark) return false;
        if (filter === 'light' && !rec.isLight) return false;
        if (filter === 'large' && !rec.isLarge) return false;
        if (filter === 'mega' && !rec.species.isMega) return false;
        if (filter === 'legendary' && !isLegendarySpeciesPure(rec.species)) return false;
        if (filter === 'supreme' && !isSupremePokemon(rec)) return false;
        if (filter === 'champion' && !rec.isChampion) return false;
        if (q && !(rec.species.name || '').toLowerCase().includes(q)) return false;
        return true;
      });

    indexed.sort((a, b) => {
      if (sortBy === 'level-desc') {
        const lvDiff = normalizePokemonLevel(b.rec.level) - normalizePokemonLevel(a.rec.level);
        if (lvDiff !== 0) return lvDiff;
        const starDiff = (b.rec.stars || 0) - (a.rec.stars || 0);
        return starDiff !== 0 ? starDiff : a.idx - b.idx;
      }
      if (sortBy === 'level-asc') {
        const lvDiff = normalizePokemonLevel(a.rec.level) - normalizePokemonLevel(b.rec.level);
        if (lvDiff !== 0) return lvDiff;
        return a.idx - b.idx;
      }
      if (sortBy === 'name-asc') {
        const cmp = (a.rec.species.name || '').localeCompare(b.rec.species.name || '');
        return cmp !== 0 ? cmp : a.idx - b.idx;
      }
      if (sortBy === 'name-desc') {
        const cmp = (b.rec.species.name || '').localeCompare(a.rec.species.name || '');
        return cmp !== 0 ? cmp : a.idx - b.idx;
      }
      const tsA = typeof a.rec.caughtTs === 'number' ? a.rec.caughtTs : null;
      const tsB = typeof b.rec.caughtTs === 'number' ? b.rec.caughtTs : null;
      if (sortBy === 'caught-asc') {
        if (tsA !== null && tsB !== null && tsA !== tsB) return tsA - tsB;
        return b.idx - a.idx;
      }
      // caught-desc
      if (tsA !== null && tsB !== null && tsA !== tsB) return tsB - tsA;
      return a.idx - b.idx;
    });

    return indexed.map((item) => item.rec);
  }

  function createEliteFourRunStatePure(team, enemies) {
    return {
      team: Array.isArray(team) ? [...team] : [],
      enemies: Array.isArray(enemies) ? [...enemies] : [],
      playerIndex: 0,
      enemyIndex: 0,
      status: 'ongoing',
      enemiesDefeated: 0,
    };
  }

  function advanceEliteFourStatePure(runState, battleWon) {
    const run = runState || {};
    const team = Array.isArray(run.team) ? run.team : [];
    const enemies = Array.isArray(run.enemies) ? run.enemies : [];
    const playerIndex = typeof run.playerIndex === 'number' ? run.playerIndex : 0;
    const enemyIndex = typeof run.enemyIndex === 'number' ? run.enemyIndex : 0;

    if (battleWon) {
      const nextEnemyIndex = enemyIndex + 1;
      const defeated = Math.min(enemies.length, nextEnemyIndex);
      if (nextEnemyIndex >= enemies.length) {
        return {
          team,
          enemies,
          playerIndex,
          enemyIndex,
          status: 'won',
          enemiesDefeated: defeated,
        };
      }
      return {
        team,
        enemies,
        playerIndex,
        enemyIndex: nextEnemyIndex,
        status: 'ongoing',
        enemiesDefeated: defeated,
      };
    }

    // Player's active Pokémon lost -> move to the next Pokémon; all 4 must lose for run loss
    const nextPlayerIndex = playerIndex + 1;
    if (nextPlayerIndex >= team.length) {
      return {
        team,
        enemies,
        playerIndex,
        enemyIndex,
        status: 'lost',
        enemiesDefeated: enemyIndex,
      };
    }
    return {
      team,
      enemies,
      playerIndex: nextPlayerIndex,
      enemyIndex,
      status: 'ongoing',
      enemiesDefeated: enemyIndex,
    };
  }

  const RAID_COIN_REWARD = 10;
  const RAID_DISCLAIMER_TEXT = 'Your pokemon are battling with all their heart!';

  function classifyRaidMatchupPure(playerTypes, bossTypes) {
    const playerEff = computeTypeEffectiveness(playerTypes, bossTypes);
    const enemyEff = computeTypeEffectiveness(bossTypes, playerTypes);
    const playerAdvantage = playerEff > 1;
    const enemyAdvantage = enemyEff > 1;
    if (playerAdvantage && !enemyAdvantage) return 'strong';
    if (enemyAdvantage && !playerAdvantage) return 'weak';
    return 'equal';
  }

  function computeRaidWinChancePure(teamRecords, bossTypes) {
    const team = Array.isArray(teamRecords) ? teamRecords : [];
    const enemyTypes = Array.isArray(bossTypes) && bossTypes.length > 0 ? bossTypes : ['normal'];
    const individualChances = team.map((rec) => {
      const pTypes =
        (rec && rec.species && Array.isArray(rec.species.types) && rec.species.types) ||
        (rec && Array.isArray(rec.types) && rec.types) ||
        ['normal'];
      const out = resolveRocketBattleOutcome(pTypes, enemyTypes, () => 0.5, {
        isDark: Boolean(rec && rec.isDark),
        isLight: Boolean(rec && rec.isLight),
        isLarge: Boolean(rec && rec.isLarge),
        stars: rec ? rec.stars : 0,
        level: rec ? normalizePokemonLevel(rec.level) : 1,
        isMega: Boolean(rec && rec.species && rec.species.isMega),
        isLegendary: isLegendarySpeciesPure(rec && rec.species),
      });
      return out.winChance;
    });
    const individualPcts = individualChances.map((c) => Math.round(c * 1000) / 10);
    const sumPct = Math.round(individualPcts.reduce((acc, v) => acc + v, 0) * 10) / 10;
    const maxPct = Math.max(100, team.length * 100);
    const winChance = Math.max(0, Math.min(1, Math.round((sumPct / maxPct) * 1000) / 1000));
    return { winChance, sumPct, maxPct, individualChances, individualPcts };
  }

  function determineRaidBattleDurationPure(teamRecords, bossTypes) {
    const team = Array.isArray(teamRecords) ? teamRecords : [];
    const enemyTypes = Array.isArray(bossTypes) && bossTypes.length > 0 ? bossTypes : ['normal'];
    const allEffective =
      team.length > 0 &&
      team.every((rec) => {
        const pTypes =
          (rec && rec.species && Array.isArray(rec.species.types) && rec.species.types) ||
          (rec && Array.isArray(rec.types) && rec.types) ||
          ['normal'];
        return computeTypeEffectiveness(pTypes, enemyTypes) > 1;
      });
    return {
      allEffective,
      durationSec: allEffective ? BATTLE_DURATION_SEC : BATTLE_DURATION_SEC * 2,
      disclaimer: allEffective ? RAID_DISCLAIMER_TEXT : '',
    };
  }

  function resolveRaidBattleOutcomePure(teamRecords, bossTypes, rng) {
    const fn = rng || Math.random;
    const team = Array.isArray(teamRecords) ? teamRecords : [];
    const enemyTypes = Array.isArray(bossTypes) && bossTypes.length > 0 ? bossTypes : ['normal'];
    const odds = computeRaidWinChancePure(team, enemyTypes);
    const durationInfo = determineRaidBattleDurationPure(team, enemyTypes);
    const matchups = [];
    const bossSuperEffectiveFlags = [];
    for (const rec of team) {
      const pTypes =
        (rec && rec.species && Array.isArray(rec.species.types) && rec.species.types) ||
        (rec && Array.isArray(rec.types) && rec.types) ||
        ['normal'];
      matchups.push(classifyRaidMatchupPure(pTypes, enemyTypes));
      bossSuperEffectiveFlags.push(computeTypeEffectiveness(enemyTypes, pTypes) > 1);
    }

    const playerWon = odds.winChance >= 1 ? true : odds.winChance <= 0 ? false : fn() < odds.winChance;
    let standingFlags;
    if (!playerWon) {
      standingFlags = team.map(() => false);
    } else {
      standingFlags = matchups.map((m) => {
        if (m === 'weak') return true;
        if (m === 'strong') return fn() < 0.9;
        return fn() < 0.5;
      });
      if (standingFlags.length > 0 && standingFlags.every((s) => !s)) {
        let bestIdx = 0;
        let bestScore = -1;
        for (let i = 0; i < team.length; i++) {
          const score = (odds.individualChances[i] || 0) + (matchups[i] === 'strong' ? 1 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
        standingFlags[bestIdx] = true;
      }
    }

    // Stagger mid-battle faints randomly; super-effective boss faints are 80% weighted into the first half
    const faintFractions = standingFlags.map((staysStanding, i) => {
      if (staysStanding) return null;
      const bossIsSuperEffective = Boolean(bossSuperEffectiveFlags[i]);
      let rawFrac;
      if (bossIsSuperEffective) {
        const inFirstHalf = fn() < 0.8;
        rawFrac = inFirstHalf ? 0.14 + fn() * 0.34 : 0.50 + fn() * 0.32;
      } else {
        rawFrac = 0.14 + fn() * 0.68;
      }
      return Math.round(rawFrac * 1000) / 1000;
    });

    const allFainted = standingFlags.length > 0 && standingFlags.every((s) => !s);
    const faintNums = faintFractions.filter((v) => typeof v === 'number');
    const earlyEndFrac =
      allFainted && faintNums.length > 0
        ? Math.min(0.95, Math.round((Math.max(...faintNums) + 0.08) * 1000) / 1000)
        : null;

    return {
      playerWon,
      winChance: odds.winChance,
      sumPct: odds.sumPct,
      maxPct: odds.maxPct,
      individualChances: odds.individualChances,
      individualPcts: odds.individualPcts,
      matchups,
      bossSuperEffectiveFlags,
      standingFlags,
      faintFractions,
      earlyEndFrac,
      allEffective: durationInfo.allEffective,
      durationSec: durationInfo.durationSec,
      disclaimer: durationInfo.disclaimer,
    };
  }

  function applyRaidLevelUpsPure(collection, teamUids, won = true) {
    const list = Array.isArray(collection) ? collection : [];
    if (!won) {
      return { collection: list, leveledUp: [] };
    }
    const uidSet = new Set(Array.isArray(teamUids) ? teamUids.filter(Boolean) : []);
    const leveledUp = [];
    const nextCollection = list.map((rec) => {
      if (!rec || !uidSet.has(rec.uid)) return rec;
      const prevLevel = normalizePokemonLevel(rec.level);
      if (prevLevel >= MAX_POKEMON_LEVEL) return rec;
      const nextLevel = Math.min(MAX_POKEMON_LEVEL, prevLevel + 1);
      leveledUp.push({
        uid: rec.uid,
        name: rec.species ? rec.species.name : 'Pokémon',
        prevLevel,
        nextLevel,
      });
      return Object.assign({}, rec, { level: nextLevel });
    });
    return { collection: nextCollection, leveledUp };
  }

  function prepareRaidSelectionOpenPure(prevState, bossCandidate) {
    return Object.assign({}, prevState || {}, {
      activeRaidBossCandidate: bossCandidate || null,
      teamPickerMode: 'raid',
      raidTeamUids: [],
      elite4Open: Boolean(bossCandidate),
    });
  }

  function rollRaidRewardEncounterPure(bossSpecies, rngOrOpts, maybeOpts) {
    let fn = Math.random;
    let opts = {};
    if (typeof rngOrOpts === 'function') {
      fn = rngOrOpts;
      opts = maybeOpts || {};
    } else if (rngOrOpts && typeof rngOrOpts === 'object') {
      opts = rngOrOpts;
    }
    const stars = fn() < 0.25 ? 4 : 3;
    const isShiny = typeof opts.isShiny === 'boolean' ? opts.isShiny : fn() < 0.05;
    return {
      species: bossSpecies,
      isShiny,
      isDark: false,
      isLight: false,
      isLarge: true,
      stars,
      nature: opts.nature || rollNature(fn),
      maxAttempts: 6,
      attemptsUsed: 0,
      isRaidReward: true,
    };
  }

  const api = {
    NATURES,
    POKEMON_TYPES,
    SHOP_CONFIG,
    BALL_CONFIG,
    BALL_ORDER,
    BERRY_CONFIG,
    BERRY_ORDER,
    TYPE_COLORS,
    PARK_RADIUS,
    MAX_WILD_ON_MAP,
    WILD_DESPAWN_SEC,
    AUTO_SPAWN_SEC,
    MAX_BERRIES_ON_MAP,
    BERRY_AUTO_SPAWN_SEC,
    BERRY_DESPAWN_SEC,
    BALLOON_INTERVAL_SEC,
    BALLOON_CLICK_WINDOW_SEC,
    RAID_INTERVAL_SEC,
    RAID_SPAWN_WINDOW_SEC,
    BATTLE_DURATION_SEC,
    RAID_COIN_REWARD,
    RAID_DISCLAIMER_TEXT,
    RAID_OVERWORLD_SIZE_MULT,
    PLAYER_RADIUS,
    BALL_REST_COORDS,
    POKEMON_HIT_COORDS,
    TYPE_CHART,
    MAX_POKEMON_LEVEL,
    LEGENDARY_BATTLE_BONUS,
    LEGENDARY_SPAWN_WEIGHT_DIVISOR,
    POKEMON_3D_ASSET_BASE_URL,
    SPECIES_DEX_MAP,
    SHINY_GLB_DEX_SET,
    MEGA_GLB_MAP,
    createInitialShopState,
    normalizeShopState,
    buyShopItemPure,
    applyBottleCapPure,
    purifyDarkPokemonPure,
    isLegendarySpeciesPure,
    getWildSpeciesSpawnWeightPure,
    pickWildSpeciesForType,
    consumeIncenseSpawnPure,
    rollNature,
    rollStarRating,
    formatStars,
    getStarLabel,
    shouldShowFourStarAura,
    formatCountdown,
    createInitialBallState,
    tickBallRespawnsPure,
    resolveActiveBallSelection,
    createInitialBerryState,
    rollRandomBerryKey,
    getTypeColor,
    formatTypeName,
    getTypeAdvantageSummary,
    normalizePokemonLevel,
    isSupremePokemon,
    formatLevelUpPrompt,
    formatEvolutionConfirmText,
    getEvolutionOptionsPure,
    pickWeightedWildSpecies,
    rollMegaEncounter,
    getRocketBattleBonus,
    computeEffectiveCatchRate,
    darkenHexColor,
    computeTypeEffectiveness,
    resolveRocketBattleOutcome,
    advancePersistedWorldState,
    resolvePwaInstallUiState,
    shouldRequestAndroidImmersiveFullscreenPure,
    lerpAngle,
    isPointOpenInPark,
    computeSwipeThrowParamsPure,
    computeBuddyFollowStep,
    getSpeciesOverworldScale,
    getBuddyScaleMultiplierPure,
    getSpeciesShowcaseScale,
    computeGlbNormalizeTarget,
    computeOverworldRaidBossScaleSpecPure,
    computeBattleFramingPure,
    getPokemonGlbSpec,
    computeGlbFitTransformPure,
    pickBestGlbAnimationClipName,
    clipNeedsPingPongLoopPure,
    classifyProceduralMotionStylePure,
    hasTrueWingsPure,
    canonGlbBoneNamePure,
    classifyGlbBoneRolePure,
    DEFAULT_MOVE_BY_TYPE,
    SIGNATURE_MOVES_BY_SPECIES,
    getPokemonMovesPure,
    selectBattleMovePure,
    shouldUseAerialCatchPitchPure,
    getCatchPitchSlopePure,
    computeCatchCameraFramingPure,
    getGlbCatchFacingRotationPure,
    classifyBattleVfxVariantPure,
    recommendRocketCounterPure,
    rollEliteFourRewardEncounterPure,
    filterAndSortBoxCollectionPure,
    createEliteFourRunStatePure,
    advanceEliteFourStatePure,
    classifyRaidMatchupPure,
    computeRaidWinChancePure,
    determineRaidBattleDurationPure,
    resolveRaidBattleOutcomePure,
    applyRaidLevelUpsPure,
    prepareRaidSelectionOpenPure,
    rollRaidRewardEncounterPure,
  };

  root.ParkRules = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

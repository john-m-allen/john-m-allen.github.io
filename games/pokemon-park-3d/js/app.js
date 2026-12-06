// Pure Vanilla JS UI Controller & State Manager (Zero Node / Zero TypeScript / Zero React)
(function (root) {
  function recoverFromStaleCache(reason) {
    try {
      const flag = 'pokepark_sw_recovery_v16';
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        const tasks = [];
        if ('caches' in window) {
          tasks.push(
            caches.keys().then((keys) =>
              Promise.all(
                keys
                  .filter((k) => k.startsWith('pokepark-') && k !== 'pokepark-models-v1')
                  .map((k) => caches.delete(k))
              )
            )
          );
        }
        if ('serviceWorker' in navigator) {
          tasks.push(
            navigator.serviceWorker.getRegistrations().then((regs) =>
              Promise.all(regs.map((r) => r.unregister()))
            )
          );
        }
        Promise.all(tasks)
          .catch(() => {})
          .finally(() => {
            window.location.reload();
          });
        return true;
      }
    } catch {
      // Ignore storage/SW cleanup errors
    }
    const mount = document.getElementById('canvas-mount');
    if (mount) {
      mount.innerHTML = `
        <div class="load-error-card" role="alert">
          <h2>Unable to Start Pokémon Park 3D</h2>
          <p>${reason || 'A cached file or 3D graphics context failed to initialize.'}</p>
          <button type="button" class="load-error-btn" id="btn-retry-load">Reload Game</button>
        </div>
      `;
      const btn = document.getElementById('btn-retry-load');
      if (btn) {
        btn.addEventListener('click', () => window.location.reload());
      }
    }
    return false;
  }

  const POKEMON_SPECIES = root.POKEMON_SPECIES;
  const rules = root.ParkRules;
  if (
    !root.THREE ||
    !Array.isArray(POKEMON_SPECIES) ||
    POKEMON_SPECIES.length === 0 ||
    !rules ||
    typeof rules.resolvePwaInstallUiState !== 'function' ||
    typeof rules.advancePersistedWorldState !== 'function' ||
    typeof rules.getTypeAdvantageSummary !== 'function' ||
    typeof rules.computeBattleFramingPure !== 'function' ||
    typeof rules.consumeIncenseSpawnPure !== 'function' ||
    typeof rules.buyShopItemPure !== 'function' ||
    !root.ParkSFX ||
    !root.PokemonFeatures ||
    !root.PokemonBuilder ||
    !root.ParkEngine ||
    !root.Stage3D
  ) {
    recoverFromStaleCache('Some game files were outdated in browser cache.');
    return;
  }
  const {
    BALL_CONFIG,
    BALL_ORDER,
    BALLOON_INTERVAL_SEC,
    BATTLE_DURATION_SEC,
    BERRY_CONFIG,
    BERRY_ORDER,
    MAX_BERRIES_ON_MAP,
    MAX_POKEMON_LEVEL,
    MAX_WILD_ON_MAP,
    NATURES,
    POKEMON_TYPES,
    RAID_COIN_REWARD,
    RAID_DISCLAIMER_TEXT,
    RAID_INTERVAL_SEC,
    SHOP_CONFIG,
    applyBottleCapPure,
    applyRaidLevelUpsPure,
    prepareRaidSelectionOpenPure,
    buyShopItemPure,
    computeEffectiveCatchRate,
    consumeIncenseSpawnPure,
    createEliteFourRunStatePure,
    advanceEliteFourStatePure,
    createInitialBallState,
    createInitialBerryState,
    createInitialShopState,
    darkenHexColor,
    filterAndSortBoxCollectionPure,
    formatCountdown,
    formatEvolutionConfirmText,
    formatLevelUpPrompt,
    formatStars,
    formatTypeName,
    getEvolutionOptionsPure,
    getRocketBattleBonus,
    getStarLabel,
    getTypeAdvantageSummary,
    getTypeColor,
    isLegendarySpeciesPure,
    isSupremePokemon,
    normalizePokemonLevel,
    normalizeShopState,
    pickWeightedWildSpecies,
    purifyDarkPokemonPure,
    recommendRocketCounterPure,
    resolveActiveBallSelection,
    resolvePwaInstallUiState,
    shouldRequestAndroidImmersiveFullscreenPure,
    resolveRaidBattleOutcomePure,
    resolveRocketBattleOutcome,
    rollEliteFourRewardEncounterPure,
    rollNature,
    rollRaidRewardEncounterPure,
    rollStarRating,
    tickBallRespawnsPure,
    advancePersistedWorldState,
  } = rules;
  const SFX = root.ParkSFX;
  const ParkEngine = root.ParkEngine;
  const Stage3D = root.Stage3D;

  const BOX_STORAGE_KEY = 'pokemon_park_3d_box_v5';
  const LEGACY_BOX_STORAGE_KEY = 'pokemon_park_3d_box_v4';
  const BALL_STORAGE_KEY = 'pokemon_park_3d_balls_v5';
  const BERRY_STORAGE_KEY = 'pokemon_park_3d_berries_v1';
  const WORLD_STORAGE_KEY = 'pokemon_park_3d_world_v1';
  const BUDDY_STORAGE_KEY = 'pokemon_park_3d_buddy_v1';
  const SHOP_STORAGE_KEY = 'pokemon_park_3d_shop_v1';

  // Crisp inline SVG Icons
  const ICONS = {
    soundOn: `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    soundOff: `<svg class="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
    heart: `<svg class="icon-sm" viewBox="0 0 24 24" fill="#f43f5e" stroke="#f43f5e" stroke-width="2" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
    x: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    footprints: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/></svg>`,
    check: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  };

  function getBallSwatchSVG(ballKey) {
    if (ballKey === 'great') {
      return `<svg viewBox="0 0 36 36" class="ball-swatch-svg" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#f8fafc" stroke="#1e293b" stroke-width="2.4"/>
        <path d="M2 18a16 16 0 0 1 32 0z" fill="#2563eb"/>
        <path d="M6.2 9.5l5.4 5.4-2.3 1.7-4.8-4.7zM29.8 9.5l-5.4 5.4 2.3 1.7 4.8-4.7z" fill="#ef4444" stroke="#1e293b" stroke-width="0.9"/>
        <ellipse cx="13" cy="8.5" rx="3.2" ry="1.6" transform="rotate(-25 13 8.5)" fill="rgba(255,255,255,0.45)"/>
        <rect x="2" y="16.4" width="32" height="3.2" fill="#1e293b"/>
        <circle cx="18" cy="18" r="5.2" fill="#fff" stroke="#1e293b" stroke-width="2.4"/>
        <circle cx="18" cy="18" r="2.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/>
      </svg>`;
    }
    if (ballKey === 'ultra') {
      return `<svg viewBox="0 0 36 36" class="ball-swatch-svg" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#f8fafc" stroke="#1e293b" stroke-width="2.4"/>
        <path d="M2 18a16 16 0 0 1 32 0z" fill="#1e293b"/>
        <path d="M8.5 5.8v10.6h3.2V8.6c2-.9 4.1-1.4 6.3-1.4s4.3.5 6.3 1.4v7.8h3.2V5.8c-2.8-1.9-6-2.9-9.5-2.9s-6.7 1-9.5 2.9z" fill="#facc15"/>
        <rect x="2" y="16.4" width="32" height="3.2" fill="#1e293b"/>
        <circle cx="18" cy="18" r="5.2" fill="#fff" stroke="#1e293b" stroke-width="2.4"/>
        <circle cx="18" cy="18" r="2.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/>
      </svg>`;
    }
    if (ballKey === 'master') {
      return `<svg viewBox="0 0 36 36" class="ball-swatch-svg" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#f8fafc" stroke="#1e293b" stroke-width="2.4"/>
        <path d="M2 18a16 16 0 0 1 32 0z" fill="#7e22ce"/>
        <ellipse cx="8.6" cy="9.2" rx="4.2" ry="3.2" transform="rotate(-35 8.6 9.2)" fill="#ec4899" stroke="#1e293b" stroke-width="0.9"/>
        <ellipse cx="27.4" cy="9.2" rx="4.2" ry="3.2" transform="rotate(35 27.4 9.2)" fill="#ec4899" stroke="#1e293b" stroke-width="0.9"/>
        <path d="M13.5 13V7l4.5 4.2L22.5 7v6" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="2" y="16.4" width="32" height="3.2" fill="#1e293b"/>
        <circle cx="18" cy="18" r="5.2" fill="#fff" stroke="#1e293b" stroke-width="2.4"/>
        <circle cx="18" cy="18" r="2.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 36 36" class="ball-swatch-svg" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#f8fafc" stroke="#1e293b" stroke-width="2.4"/>
      <path d="M2 18a16 16 0 0 1 32 0z" fill="#ef4444"/>
      <ellipse cx="13" cy="8.5" rx="3.2" ry="1.6" transform="rotate(-25 13 8.5)" fill="rgba(255,255,255,0.45)"/>
      <rect x="2" y="16.4" width="32" height="3.2" fill="#1e293b"/>
      <circle cx="18" cy="18" r="5.2" fill="#fff" stroke="#1e293b" stroke-width="2.4"/>
      <circle cx="18" cy="18" r="2.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/>
    </svg>`;
  }

  function getBerrySwatchSVG(berryKey) {
    if (berryKey === 'pinap') {
      return `<svg viewBox="0 0 32 32" class="berry-swatch-svg" aria-hidden="true">
        <path d="M16 2.5L13.6 9 9.5 4.6l1.8 6L7 8.5l4.2 3.8h9.6L25 8.5l-4.3 2.1 1.8-6L18.4 9z" fill="#16a34a" stroke="#14532d" stroke-width="1.2" stroke-linejoin="round"/>
        <ellipse cx="16" cy="20.2" rx="7.6" ry="9.4" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
        <path d="M10.5 14.8l11 6.4M10 19.6l11 6.2M21.5 14.8l-11 6.4M22 19.6l-11 6.2" stroke="#ca8a04" stroke-width="1.15" stroke-linecap="round" opacity="0.65"/>
        <ellipse cx="13" cy="15.5" rx="2" ry="1.2" transform="rotate(-25 13 15.5)" fill="rgba(255,255,255,0.55)"/>
      </svg>`;
    }
    if (berryKey === 'razz') {
      return `<svg viewBox="0 0 32 32" class="berry-swatch-svg" aria-hidden="true">
        <path d="M16 4v4M9 8.2c2.2-1.8 5-.8 7 1.4 2-2.2 4.8-3.2 7-1.4-1 2.4-3.6 3.5-7 3.2-3.4.3-6-.8-7-3.2z" fill="#22c55e" stroke="#14532d" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="11.5" cy="14" r="4.2" fill="#fb7185" stroke="#e11d48" stroke-width="1.6"/>
        <circle cx="20.5" cy="14" r="4.2" fill="#fb7185" stroke="#e11d48" stroke-width="1.6"/>
        <circle cx="16" cy="13.5" r="4.4" fill="#fda4af" stroke="#e11d48" stroke-width="1.5"/>
        <circle cx="11.5" cy="20.2" r="4.1" fill="#fb7185" stroke="#e11d48" stroke-width="1.6"/>
        <circle cx="20.5" cy="20.2" r="4.1" fill="#fb7185" stroke="#e11d48" stroke-width="1.6"/>
        <circle cx="16" cy="19.5" r="4.4" fill="#fb7185" stroke="#e11d48" stroke-width="1.5"/>
        <circle cx="16" cy="25.2" r="4.1" fill="#f43f5e" stroke="#e11d48" stroke-width="1.6"/>
        <circle cx="14.2" cy="12" r="1.3" fill="rgba(255,255,255,0.6)"/>
      </svg>`;
    }
    if (berryKey === 'golden') {
      return `<svg viewBox="0 0 32 32" class="berry-swatch-svg" aria-hidden="true">
        <path d="M16 3.2L13 8.8 8.2 5.8l3.5 5.4h8.6l3.5-5.4L19 8.8z" fill="#fef08a" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M10.5 11.5h11c2.4 3.4 3.2 8.2 1.2 12.2-1.7 3.5-4.4 5.5-6.7 5.8-2.3-.3-5-2.3-6.7-5.8-2-4-1.2-8.8 1.2-12.2z" fill="#f59e0b" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>
        <path d="M16 12.2v15.8M12 13.5c-1 3.8-.5 8.5 1.8 12.6M20 13.5c1 3.8.5 8.5-1.8 12.6" stroke="#fde047" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <path d="M6.2 13l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="#fef9c3"/>
        <path d="M25.5 18.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z" fill="#fef9c3"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 32 32" class="berry-swatch-svg" aria-hidden="true">
      <path d="M16 6.5c-2.4-2.8-6.4-2.8-7.4-1.2 1.6 1.6 4.2 2.5 7.4 2.5s5.8-.9 7.4-2.5c-1-1.6-5-1.6-7.4 1.2z" fill="#22c55e" stroke="#14532d" stroke-width="1.2"/>
      <ellipse cx="16" cy="18.8" rx="11.2" ry="9.6" fill="#38bdf8" stroke="#0284c7" stroke-width="2"/>
      <circle cx="15.8" cy="20.4" r="3.4" fill="#bae6fd" opacity="0.85"/>
      <circle cx="10.4" cy="17" r="1.2" fill="#0284c7" opacity="0.55"/>
      <circle cx="21.5" cy="17.4" r="1.2" fill="#0284c7" opacity="0.55"/>
      <ellipse cx="12.2" cy="14.2" rx="2.5" ry="1.4" transform="rotate(-26 12.2 14.2)" fill="rgba(255,255,255,0.55)"/>
    </svg>`;
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getRecordSwatchColor(rec) {
    const base = rec.isShiny ? rec.species.shinyBody : rec.species.body;
    return rec.isDark ? darkenHexColor(base, 0.3) : base;
  }

  function loadInitialCollection() {
    try {
      const raw =
        localStorage.getItem(BOX_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_BOX_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const out = [];
      for (const item of parsed) {
        const speciesId = item.speciesId || (item.species && item.species.id);
        const species = POKEMON_SPECIES.find((s) => s.id === speciesId);
        if (!species) continue;
        const nature = NATURES.find((n) => n.name === item.natureName) || NATURES[0];
        out.push({
          uid: item.uid || `caught_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          species,
          isShiny: Boolean(item.isShiny),
          isDark: Boolean(item.isDark) && !item.isLight,
          isLarge: Boolean(item.isLarge),
          isLight: Boolean(item.isLight),
          isChampion: Boolean(item.isChampion),
          isFavorite: Boolean(item.isFavorite),
          nature,
          stars: typeof item.stars === 'number' ? Math.max(0, Math.min(4, item.stars)) : 1,
          level: normalizePokemonLevel(item.level),
          caughtTs: typeof item.caughtTs === 'number' ? item.caughtTs : null,
          caughtAt: item.caughtAt || 'Earlier',
        });
      }
      return out;
    } catch {
      return [];
    }
  }

  function saveCollection(collection) {
    try {
      const payload = collection.map((c) => ({
        uid: c.uid,
        speciesId: c.species.id,
        isShiny: c.isShiny,
        isDark: Boolean(c.isDark) && !c.isLight,
        isLarge: Boolean(c.isLarge),
        isLight: Boolean(c.isLight),
        isChampion: Boolean(c.isChampion),
        isFavorite: Boolean(c.isFavorite),
        natureName: c.nature.name,
        stars: c.stars,
        level: normalizePokemonLevel(c.level),
        caughtTs: typeof c.caughtTs === 'number' ? c.caughtTs : null,
        caughtAt: c.caughtAt,
      }));
      localStorage.setItem(BOX_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadInitialBallState() {
    const base = createInitialBallState();
    try {
      const raw = localStorage.getItem(BALL_STORAGE_KEY);
      if (!raw) return base;
      const data = JSON.parse(raw);
      if (data.selected && BALL_ORDER.includes(data.selected)) {
        base.selected = data.selected;
      }
      for (const key of BALL_ORDER) {
        const cfg = BALL_CONFIG[key];
        if (data.counts && typeof data.counts[key] === 'number') {
          base.counts[key] = Math.max(0, Math.min(cfg.maxCount, data.counts[key]));
        }
        if (data.timers && typeof data.timers[key] === 'number') {
          base.timers[key] = Math.max(0, data.timers[key]);
        }
      }
      if (typeof data.savedAt === 'number' && data.savedAt > 0) {
        const elapsedSec = Math.max(0, (Date.now() - data.savedAt) / 1000);
        tickBallRespawnsPure(base, elapsedSec);
      }
    } catch {
      // Ignore malformed cache
    }
    return base;
  }

  function saveBallState(ballState) {
    try {
      localStorage.setItem(
        BALL_STORAGE_KEY,
        JSON.stringify({
          selected: ballState.selected,
          counts: ballState.counts,
          timers: ballState.timers,
          savedAt: Date.now(),
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadInitialBerryState() {
    const base = createInitialBerryState();
    try {
      const raw = localStorage.getItem(BERRY_STORAGE_KEY);
      if (!raw) return base;
      const data = JSON.parse(raw);
      for (const key of BERRY_ORDER) {
        const cfg = BERRY_CONFIG[key];
        if (data.counts && typeof data.counts[key] === 'number' && Number.isFinite(data.counts[key])) {
          const cap = Number.isFinite(cfg.maxCount) ? cfg.maxCount : Infinity;
          base.counts[key] = Math.max(0, Math.min(cap, Math.floor(data.counts[key])));
        }
      }
    } catch {
      // Ignore malformed cache
    }
    return base;
  }

  function saveBerryState(berryState) {
    try {
      localStorage.setItem(
        BERRY_STORAGE_KEY,
        JSON.stringify({
          counts: berryState.counts,
          savedAt: Date.now(),
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadInitialWorldState() {
    try {
      const raw = localStorage.getItem(WORLD_STORAGE_KEY);
      if (!raw) return { hasPersistedState: false };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.savedAt !== 'number' || !Array.isArray(parsed.wildSpawns)) {
        return { hasPersistedState: false };
      }
      const advanced = advancePersistedWorldState(parsed, Date.now(), POKEMON_SPECIES);
      return Object.assign({ hasPersistedState: true }, advanced);
    } catch {
      return { hasPersistedState: false };
    }
  }

  function saveWorldState(snapshot) {
    if (!snapshot) return;
    try {
      localStorage.setItem(WORLD_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadInitialBuddyUid(collection) {
    try {
      const uid = localStorage.getItem(BUDDY_STORAGE_KEY);
      if (!uid) return null;
      return collection.some((c) => c.uid === uid) ? uid : null;
    } catch {
      return null;
    }
  }

  function loadInitialShopState() {
    try {
      const raw = localStorage.getItem(SHOP_STORAGE_KEY);
      if (!raw) return createInitialShopState();
      return normalizeShopState(JSON.parse(raw));
    } catch {
      return createInitialShopState();
    }
  }

  function saveShopState(shopState) {
    try {
      localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(normalizeShopState(shopState)));
    } catch {
      // Ignore storage quota errors
    }
  }

  function initApp() {
    const collection = loadInitialCollection();
    const initialWorldState = loadInitialWorldState();
    const state = {
      collection,
      buddyUid: loadInitialBuddyUid(collection),
      ballState: loadInitialBallState(),
      berryState: loadInitialBerryState(),
      shopState: loadInitialShopState(),
      gameMode: 'overworld',
      encounter: null,
      balloonVisible: false,
      raidVisible: false,
      activeRaidBossCandidate: null,
      balloonMeta: {
        balloonActive: false,
        balloonCountdownSec: BALLOON_INTERVAL_SEC,
        balloonType: null,
        balloonTypeColor: null,
        raidActive: false,
        raidCountdownSec: RAID_INTERVAL_SEC,
        raidBossName: null,
        mapBerryCount: 5,
      },
      battleConfig: null,
      wildCount: 8,
      nextSpawnSec: 30,
      soundEnabled: true,
      revealRecord: null,
      megaEncounter: null,
      pendingEvolution: null,
      boxOpen: false,
      boxFilter: 'all',
      boxSearch: '',
      boxSort: 'caught-desc',
      boxSelectedUid: null,
      shopOpen: false,
      selectedIncenseType: 'fire',
      elite4Open: false,
      teamPickerMode: 'elite4',
      elite4Filter: 'all',
      elite4Search: '',
      elite4Sort: 'level-desc',
      elite4TeamUids: [],
      raidTeamUids: [],
      elite4Run: null,
      elite4Result: null,
    };

    const el = {
      canvasMount: document.getElementById('canvas-mount'),
      toast: document.getElementById('toast-banner'),
      levelupPrompt: document.getElementById('levelup-prompt'),
      overworldHud: document.getElementById('overworld-hud'),
      wildCount: document.getElementById('wild-count'),
      nextSpawn: document.getElementById('next-spawn'),
      balloonCountdown: document.getElementById('balloon-countdown'),
      raidCountdown: document.getElementById('raid-countdown'),
      mapBerryCount: document.getElementById('map-berry-count'),
      hudCoins: document.getElementById('hud-coins'),
      hudIncense: document.getElementById('hud-incense'),
      btnInstallApp: document.getElementById('btn-install-app'),
      btnInstallLabel: document.getElementById('btn-install-label'),
      btnSound: document.getElementById('btn-sound'),
      btnOpenElite4: document.getElementById('btn-open-elite4'),
      btnOpenShop: document.getElementById('btn-open-shop'),
      btnOpenBox: document.getElementById('btn-open-box'),
      boxBtnSub: document.getElementById('box-btn-sub'),
      btnRaidAlert: document.getElementById('btn-raid-alert'),
      raidAlertLabel: document.getElementById('raid-alert-label'),
      btnBalloonAlert: document.getElementById('btn-balloon-alert'),
      balloonAlertBadge: document.getElementById('balloon-alert-badge'),
      balloonAlertLabel: document.getElementById('balloon-alert-label'),
      offlineBanner: document.getElementById('offline-banner'),
      iosInstallModal: document.getElementById('ios-install-modal'),
      btnIosInstallClose: document.getElementById('btn-ios-install-close'),

      battleOverlay: document.getElementById('battle-overlay'),
      battleKicker: document.getElementById('battle-kicker'),
      battlePlayerName: document.getElementById('battle-player-name'),
      battlePlayerTypes: document.getElementById('battle-player-types'),
      battlePlayerHp: document.getElementById('battle-player-hp'),
      battleRaidRoster: document.getElementById('battle-raid-roster'),
      battleTimer: document.getElementById('battle-timer'),
      battleMatchupBadge: document.getElementById('battle-matchup-badge'),
      battleEnemyName: document.getElementById('battle-enemy-name'),
      battleEnemyTypes: document.getElementById('battle-enemy-types'),
      battleEnemyHp: document.getElementById('battle-enemy-hp'),
      battleRaidDisclaimer: document.getElementById('battle-raid-disclaimer'),
      battleBanner: document.getElementById('battle-banner'),

      catchOverlay: document.getElementById('catch-overlay'),
      btnBackPark: document.getElementById('btn-back-park'),
      encounterName: document.getElementById('encounter-name'),
      encounterMega: document.getElementById('encounter-mega'),
      encounterDark: document.getElementById('encounter-dark'),
      encounterLarge: document.getElementById('encounter-large'),
      encounterLight: document.getElementById('encounter-light'),
      encounterShiny: document.getElementById('encounter-shiny'),
      encounterLegendary: document.getElementById('encounter-legendary'),
      encounterSupreme: document.getElementById('encounter-supreme'),
      encounterSub: document.getElementById('encounter-sub'),
      encounterBerryActive: document.getElementById('encounter-berry-active'),
      swipePrompt: document.getElementById('swipe-prompt'),
      catchRateValue: document.getElementById('catch-rate-value'),
      berryDock: document.getElementById('berry-dock'),
      ballDock: document.getElementById('ball-dock'),

      revealModal: document.getElementById('reveal-modal'),
      revealCard: document.getElementById('reveal-card'),
      revealKicker: document.getElementById('reveal-kicker'),
      revealTitle: document.getElementById('reveal-title'),
      revealSupreme: document.getElementById('reveal-supreme'),
      revealCanvas: document.getElementById('reveal-stage-canvas'),
      revealStars: document.getElementById('reveal-stars'),
      revealStarLabel: document.getElementById('reveal-star-label'),
      revealNatureName: document.getElementById('reveal-nature-name'),
      revealNatureDesc: document.getElementById('reveal-nature-desc'),
      revealPalette: document.getElementById('reveal-palette'),
      revealAppraisalNote: document.getElementById('reveal-appraisal-note'),
      btnWalkWithMe: document.getElementById('btn-walk-with-me'),
      btnRevealContinue: document.getElementById('btn-reveal-continue'),

      boxModal: document.getElementById('box-modal'),
      boxSub: document.getElementById('box-sub'),
      btnBoxDone: document.getElementById('btn-box-done'),
      boxStageFrame: document.getElementById('box-stage-frame'),
      boxStageCanvas: document.getElementById('box-stage-canvas'),
      showcaseName: document.getElementById('showcase-name'),
      showcaseLevel: document.getElementById('showcase-level'),
      showcaseMega: document.getElementById('showcase-mega'),
      showcaseDark: document.getElementById('showcase-dark'),
      showcaseLarge: document.getElementById('showcase-large'),
      showcaseLight: document.getElementById('showcase-light'),
      showcaseShiny: document.getElementById('showcase-shiny'),
      showcaseLegendary: document.getElementById('showcase-legendary'),
      showcaseSupreme: document.getElementById('showcase-supreme'),
      showcaseChampion: document.getElementById('showcase-champion'),
      showcaseFavorite: document.getElementById('showcase-favorite'),
      showcaseTypes: document.getElementById('showcase-types'),
      showcaseStars: document.getElementById('showcase-stars'),
      showcaseDetail: document.getElementById('showcase-detail'),
      showcaseBattleInfo: document.getElementById('showcase-battle-info'),
      btnShowcaseFollow: document.getElementById('btn-showcase-follow'),
      btnShowcaseFavorite: document.getElementById('btn-showcase-favorite'),
      showcaseEvolveActions: document.getElementById('showcase-evolve-actions'),
      showcaseItemActions: document.getElementById('showcase-item-actions'),
      btnUseBottlecap: document.getElementById('btn-use-bottlecap'),
      btnUsePurify: document.getElementById('btn-use-purify'),
      boxRecommendedBanner: document.getElementById('box-recommended-banner'),
      boxRecommendedLabel: document.getElementById('box-recommended-label'),
      btnBoxRecommendedFollow: document.getElementById('btn-box-recommended-follow'),
      boxSearchInput: document.getElementById('box-search-input'),
      boxSortSelect: document.getElementById('box-sort-select'),
      boxFilterTabs: document.getElementById('box-filter-tabs'),
      boxGrid: document.getElementById('box-grid'),

      megaEncounterModal: document.getElementById('mega-encounter-modal'),
      megaEncounterCard: document.getElementById('mega-encounter-card'),
      megaEncounterTitle: document.getElementById('mega-encounter-title'),
      megaEncounterShiny: document.getElementById('mega-encounter-shiny'),
      megaEncounterTypes: document.getElementById('mega-encounter-types'),
      megaStageCanvas: document.getElementById('mega-stage-canvas'),
      megaEncounterNote: document.getElementById('mega-encounter-note'),
      btnMegaCatch: document.getElementById('btn-mega-catch'),
      btnMegaDismiss: document.getElementById('btn-mega-dismiss'),

      evolveConfirmModal: document.getElementById('evolve-confirm-modal'),
      evolveConfirmTitle: document.getElementById('evolve-confirm-title'),
      evolveConfirmText: document.getElementById('evolve-confirm-text'),
      btnEvolveCancel: document.getElementById('btn-evolve-cancel'),
      btnEvolveConfirm: document.getElementById('btn-evolve-confirm'),

      evolveCutsceneModal: document.getElementById('evolve-cutscene-modal'),
      evolveCutsceneStageFrame: document.getElementById('evolve-cutscene-stage-frame'),
      evolveCutsceneCanvas: document.getElementById('evolve-cutscene-canvas'),
      evolveCutsceneText: document.getElementById('evolve-cutscene-text'),
      btnEvolveCutsceneDone: document.getElementById('btn-evolve-cutscene-done'),

      shopModal: document.getElementById('shop-modal'),
      shopCoins: document.getElementById('shop-coins'),
      btnShopDone: document.getElementById('btn-shop-done'),
      shopIncenseType: document.getElementById('shop-incense-type'),
      shopIncenseActive: document.getElementById('shop-incense-active'),
      shopQtyBottleCap: document.getElementById('shop-qty-bottleCap'),
      shopQtyPurificationOrb: document.getElementById('shop-qty-purificationOrb'),
      shopQtyEliteFourPass: document.getElementById('shop-qty-eliteFourPass'),
      btnShopEnterE4: document.getElementById('btn-shop-enter-e4'),

      elite4Modal: document.getElementById('elite4-modal'),
      e4DialogCard: document.getElementById('e4-dialog-card'),
      e4ModalTitle: document.getElementById('e4-modal-title'),
      e4ModalSub: document.getElementById('e4-modal-sub'),
      e4PassesLeft: document.getElementById('e4-passes-left'),
      btnE4Cancel: document.getElementById('btn-e4-cancel'),
      e4TeamSlots: document.getElementById('e4-team-slots'),
      btnE4Start: document.getElementById('btn-e4-start'),
      e4SearchInput: document.getElementById('e4-search-input'),
      e4SortSelect: document.getElementById('e4-sort-select'),
      e4FilterTabs: document.getElementById('e4-filter-tabs'),
      e4PickerGrid: document.getElementById('e4-picker-grid'),

      elite4ResultModal: document.getElementById('elite4-result-modal'),
      e4ResultCard: document.querySelector('#elite4-result-modal .e4-result-card'),
      e4ResultKicker: document.getElementById('e4-result-kicker'),
      e4ResultTitle: document.getElementById('e4-result-title'),
      e4ResultBody: document.getElementById('e4-result-body'),
      btnE4RewardCatch: document.getElementById('btn-e4-reward-catch'),
      btnE4ResultClose: document.getElementById('btn-e4-result-close'),
    };

    let toastTimer = null;
    let levelUpTimer = null;
    let revealStage = null;
    let boxStage = null;
    let megaStage = null;
    let evolveStage = null;
    let evolveCutsceneTimer = null;
    let recommendedCounterUid = null;

    function getActiveBuddy() {
      return state.collection.find((c) => c.uid === state.buddyUid) || null;
    }

    function syncBodyState() {
      document.body.dataset.state = state.boxOpen
        ? 'box'
        : state.revealRecord
          ? 'reveal'
          : state.gameMode === 'battle'
            ? 'battle'
            : state.gameMode === 'catch'
              ? 'catch'
              : 'overworld';
    }

    function showToast(message, durationMs) {
      el.toast.textContent = message;
      el.toast.classList.remove('hidden');
      if (toastTimer !== null) {
        clearTimeout(toastTimer);
      }
      toastTimer = window.setTimeout(() => {
        el.toast.classList.add('hidden');
        toastTimer = null;
      }, durationMs || 2000);
    }

    function showLevelUpPrompt(message, durationMs) {
      if (!el.levelupPrompt || !message) return;
      el.levelupPrompt.textContent = message;
      el.levelupPrompt.classList.remove('hidden');
      if (levelUpTimer !== null) {
        clearTimeout(levelUpTimer);
      }
      levelUpTimer = window.setTimeout(() => {
        el.levelupPrompt.classList.add('hidden');
        levelUpTimer = null;
      }, durationMs || 4200);
    }

    function renderOverworldHud() {
      const visible = state.gameMode === 'overworld';
      el.overworldHud.classList.toggle('hidden', !visible);
      if (!visible) return;

      el.wildCount.textContent = `Wild: ${state.wildCount}/${MAX_WILD_ON_MAP}`;
      el.nextSpawn.textContent = `Next: ${formatCountdown(state.nextSpawnSec)}`;

      if (el.balloonCountdown) {
        const meta = state.balloonMeta;
        if (meta.balloonActive) {
          el.balloonCountdown.textContent = `Rocket Balloon: ${formatCountdown(meta.balloonCountdownSec)}! Tap it!`;
          el.balloonCountdown.classList.add('active');
        } else {
          el.balloonCountdown.textContent = `Rocket Balloon: ${formatCountdown(meta.balloonCountdownSec)}`;
          el.balloonCountdown.classList.remove('active');
        }
      }
      if (el.raidCountdown) {
        const meta = state.balloonMeta;
        if (meta.raidActive) {
          el.raidCountdown.textContent = `Raid Boss (${meta.raidBossName || 'Giant'}): ${formatCountdown(meta.raidCountdownSec)}!`;
          el.raidCountdown.classList.add('active');
        } else {
          const sec = typeof meta.raidCountdownSec === 'number' ? meta.raidCountdownSec : RAID_INTERVAL_SEC;
          el.raidCountdown.textContent = `Raid Boss: ${formatCountdown(sec)}`;
          el.raidCountdown.classList.remove('active');
        }
      }
      if (el.mapBerryCount) {
        el.mapBerryCount.textContent = `Berries: ${state.balloonMeta.mapBerryCount}/${MAX_BERRIES_ON_MAP}`;
      }
      if (el.hudCoins) {
        const c = state.shopState.coins || 0;
        el.hudCoins.textContent = `${c} Coin${c === 1 ? '' : 's'}`;
      }
      if (el.hudIncense) {
        const inc = state.shopState.activeIncense;
        el.hudIncense.classList.toggle('hidden', !(inc && inc.remaining > 0));
        if (inc && inc.remaining > 0) {
          el.hudIncense.textContent = `${formatTypeName(inc.type)} Incense · ${inc.remaining} left`;
          el.hudIncense.style.backgroundColor = getTypeColor(inc.type);
        }
      }
      if (el.btnOpenElite4) {
        const passes = state.shopState.eliteFourPasses || 0;
        el.btnOpenElite4.classList.toggle('hidden', passes <= 0);
      }

      const uniqueCount = new Set(state.collection.map((c) => c.species.id)).size;
      el.boxBtnSub.textContent = `${state.collection.length} · ${uniqueCount}/${POKEMON_SPECIES.length}`;

      el.btnSound.innerHTML = state.soundEnabled ? ICONS.soundOn : ICONS.soundOff;
      el.btnSound.classList.toggle('muted', !state.soundEnabled);
      el.btnSound.setAttribute('aria-label', state.soundEnabled ? 'Mute sound' : 'Unmute sound');

      if (el.btnRaidAlert) {
        const meta = state.balloonMeta;
        const showRaid = Boolean(state.raidVisible || meta.raidActive);
        el.btnRaidAlert.classList.toggle('hidden', !showRaid);
        if (showRaid && el.raidAlertLabel) {
          const sec = typeof meta.raidCountdownSec === 'number' ? meta.raidCountdownSec : 60;
          el.raidAlertLabel.textContent = `Giant ${meta.raidBossName || 'Raid Boss'} · ${formatCountdown(sec)}!`;
        }
      }

      if (el.btnBalloonAlert) {
        const meta = state.balloonMeta;
        el.btnBalloonAlert.classList.toggle('hidden', !state.balloonVisible);
        if (state.balloonVisible) {
          const typeColor = meta.balloonTypeColor || getTypeColor(meta.balloonType);
          const typeLabel = meta.balloonType
            ? meta.balloonType.charAt(0).toUpperCase() + meta.balloonType.slice(1)
            : 'Dark';
          el.btnBalloonAlert.style.borderColor = typeColor;
          if (el.balloonAlertBadge) {
            el.balloonAlertBadge.style.backgroundColor = typeColor;
          }
          if (el.balloonAlertLabel) {
            el.balloonAlertLabel.textContent = `Team Rocket (${typeLabel}) · ${formatCountdown(meta.balloonCountdownSec)}!`;
          }
        }
      }
    }

    function renderBattleOverlay(tick) {
      const visible = state.gameMode === 'battle' && Boolean(state.battleConfig);
      if (el.battleOverlay) {
        el.battleOverlay.classList.toggle('hidden', !visible);
      }
      if (!visible) return;
      const cfg = state.battleConfig;
      const isRaid = cfg.mode === 'raid';
      const isElite4 = cfg.mode === 'elite4';
      const roundIdx = cfg.roundIndex || 0;
      const totalRounds = cfg.totalRounds || 4;
      const playerIdx = cfg.playerIndex || 0;
      const isDarkEnemy = cfg.enemyIsDark !== false && !isElite4 && !isRaid;

      if (!tick) {
        if (el.battleKicker) {
          el.battleKicker.textContent = isRaid
            ? '3v1 Raid Battle'
            : isElite4
              ? `Elite 4 · Foe ${roundIdx + 1}/${totalRounds} · Pokémon #${playerIdx + 1}/4`
              : 'Team Rocket';
        }
        if (isRaid) {
          const team = Array.isArray(cfg.playerTeam) ? cfg.playerTeam : [];
          const uniqTypes = [...new Set(team.flatMap((m) => (m.species && m.species.types) || []))];
          el.battlePlayerName.textContent = `Raid Team (${team.length})`;
          el.battlePlayerTypes.textContent = uniqTypes.slice(0, 3).map(formatTypeName).join(' / ');
          el.battleEnemyName.textContent = `Boss ${cfg.enemyCandidate.species.name}`;
          el.battleEnemyTypes.textContent = (cfg.enemyCandidate.species.types || []).join(' / ');
          const winPct = Math.round(((cfg.outcome && cfg.outcome.winChance) || 0) * 100);
          const sumPct = cfg.outcome ? cfg.outcome.sumPct : 0;
          const maxPct = cfg.outcome ? cfg.outcome.maxPct : 300;
          el.battleMatchupBadge.textContent = `${winPct}% (${sumPct}/${maxPct})`;
          if (el.battleRaidDisclaimer) {
            const showHeart = Boolean(cfg.outcome && cfg.outcome.allEffective);
            el.battleRaidDisclaimer.classList.toggle('hidden', !showHeart);
            if (showHeart) {
              el.battleRaidDisclaimer.textContent =
                (cfg.outcome && cfg.outcome.disclaimer) || RAID_DISCLAIMER_TEXT;
            }
          }
          if (el.battleRaidRoster) {
            el.battleRaidRoster.classList.remove('hidden');
            el.battleRaidRoster.innerHTML = team
              .map(
                (m, idx) =>
                  `<span class="raid-member-pill" data-raid-member-idx="${idx}">${escapeHTML(m.species.name)}</span>`
              )
              .join('');
          }
          el.battlePlayerHp.style.width = '100%';
          el.battleEnemyHp.style.width = '100%';
          el.battleTimer.textContent = `${Math.ceil(cfg.duration || BATTLE_DURATION_SEC * 2)}s`;
          el.battleBanner.textContent = `Oversized Boss ${cfg.enemyCandidate.species.name} appeared!`;
          return;
        }

        if (el.battleRaidDisclaimer) {
          el.battleRaidDisclaimer.classList.add('hidden');
        }
        if (el.battleRaidRoster) {
          el.battleRaidRoster.classList.add('hidden');
          el.battleRaidRoster.innerHTML = '';
        }
        el.battlePlayerName.textContent = cfg.playerRecord.species.name;
        el.battlePlayerTypes.textContent = (cfg.playerRecord.species.types || []).join(' / ');
        el.battleEnemyName.textContent = isDarkEnemy
          ? `Dark ${cfg.enemyCandidate.species.name}`
          : cfg.enemyCandidate.species.name;
        el.battleEnemyTypes.textContent = (cfg.enemyCandidate.species.types || []).join(' / ');
        const winPct = Math.round((cfg.outcome.winChance || 0) * 100);
        el.battleMatchupBadge.textContent =
          cfg.outcome.reason === 'type-advantage'
            ? `Type Advantage · ${winPct}%`
            : cfg.outcome.reason === 'type-disadvantage'
              ? `Tough Matchup · ${winPct}%`
              : `Even Fight · ${winPct}%`;
        el.battlePlayerHp.style.width = '100%';
        el.battleEnemyHp.style.width = '100%';
        el.battleTimer.textContent = `${Math.ceil(cfg.duration || 10)}s`;
        el.battleBanner.textContent = isElite4
          ? `Elite Four challenger sent out ${cfg.enemyCandidate.species.name}!`
          : `Team Rocket sent out Dark ${cfg.enemyCandidate.species.name}!`;
        return;
      }

      el.battleTimer.textContent = `${tick.remainingSec}s`;
      el.battlePlayerHp.style.width = `${Math.max(0, Math.min(100, tick.playerHp))}%`;
      el.battleEnemyHp.style.width = `${Math.max(0, Math.min(100, tick.enemyHp))}%`;
      el.battleBanner.textContent = tick.banner;
      if (isRaid && el.battleRaidRoster && Array.isArray(tick.standingFlags)) {
        const pills = el.battleRaidRoster.querySelectorAll('[data-raid-member-idx]');
        pills.forEach((pill, i) => {
          pill.classList.toggle('fallen', !tick.standingFlags[i]);
        });
      }
    }

    function renderCatchOverlay() {
      const visible = state.gameMode === 'catch' && Boolean(state.encounter);
      el.catchOverlay.classList.toggle('hidden', !visible);
      if (!visible) return;

      const enc = state.encounter;
      const isSupreme = isSupremePokemon(enc);
      el.encounterName.textContent = enc.species.name;
      if (el.encounterMega) {
        el.encounterMega.classList.toggle('hidden', !enc.species.isMega);
      }
      if (el.encounterDark) {
        el.encounterDark.classList.toggle('hidden', !enc.isDark);
      }
      if (el.encounterLarge) {
        el.encounterLarge.classList.toggle('hidden', !enc.isLarge);
      }
      if (el.encounterLight) {
        el.encounterLight.classList.toggle('hidden', !enc.isLight);
      }
      el.encounterShiny.classList.toggle('hidden', !enc.isShiny);
      if (el.encounterLegendary) {
        el.encounterLegendary.classList.toggle('hidden', !isLegendarySpeciesPure(enc.species));
      }
      if (el.encounterSupreme) {
        el.encounterSupreme.classList.toggle('hidden', !isSupreme);
      }
      if (el.encounterSub) {
        el.encounterSub.textContent = enc.isRaidReward
          ? 'Raid Boss Encounter!'
          : enc.isEliteFourReward
            ? 'Elite 4 Champion 4★ Reward!'
            : enc.isDark && enc.species.isMega
              ? 'Team Rocket Dark Mega!'
              : enc.species.isMega
                ? 'Special Mega Encounter!'
                : enc.isDark
                  ? 'Team Rocket Dark Encounter'
                  : 'Wild Encounter';
      }
      if (el.encounterBerryActive) {
        if (enc.activeBerryKey && BERRY_CONFIG[enc.activeBerryKey]) {
          const bCfg = BERRY_CONFIG[enc.activeBerryKey];
          el.encounterBerryActive.textContent = `${bCfg.label} Berry (+${Math.round(enc.activeBerryBonus * 100)}%)`;
          el.encounterBerryActive.classList.remove('hidden');
        } else {
          el.encounterBerryActive.classList.add('hidden');
        }
      }

      const activeKey = resolveActiveBallSelection(state.ballState);
      if (activeKey) {
        const activeCfg = BALL_CONFIG[activeKey];
        const eff = computeEffectiveCatchRate(activeCfg.catchRate, enc.activeBerryBonus || 0);
        el.catchRateValue.textContent = `${Math.round(eff * 100)}%`;
      } else {
        el.catchRateValue.textContent = '0%';
      }

      if (el.swipePrompt) {
        if (enc.selectedBerryKey && BERRY_CONFIG[enc.selectedBerryKey]) {
          el.swipePrompt.textContent = `Swipe upward to throw ${BERRY_CONFIG[enc.selectedBerryKey].label} Berry!`;
        } else {
          el.swipePrompt.textContent = 'Swipe upward toward the Pokémon to throw!';
        }
      }

      if (el.berryDock) {
        if (el.berryDock.children.length !== BERRY_ORDER.length) {
          el.berryDock.innerHTML = BERRY_ORDER.map((key) => {
            const cfg = BERRY_CONFIG[key];
            return `
              <button
                type="button"
                data-berry-key="${key}"
                class="berry-btn"
              >
                ${getBerrySwatchSVG(key)}
                <div class="ball-name">${escapeHTML(cfg.label)}</div>
                <div class="berry-bonus">+${Math.round(cfg.bonus * 100)}%</div>
                <div class="ball-count tabular-nums"></div>
                <div class="ball-timer hidden"></div>
              </button>
            `;
          }).join('');
        }
        for (const key of BERRY_ORDER) {
          const btn = el.berryDock.querySelector(`[data-berry-key="${key}"]`);
          if (!btn) continue;
          const count = state.berryState.counts[key] || 0;
          const isEmpty = count <= 0;
          const isActive = enc.activeBerryKey === key;
          const isSelected = enc.selectedBerryKey === key;
          const statusText = isSelected ? 'In Hand' : isActive ? 'Applied' : '';

          btn.className = `berry-btn ${isSelected ? 'selected' : ''} ${isActive ? 'active' : ''} ${isEmpty ? 'empty' : ''}`;
          const countEl = btn.querySelector('.ball-count');
          if (countEl) {
            countEl.textContent = `×${count}`;
            countEl.className = `ball-count tabular-nums ${isEmpty ? 'no-stock' : 'has-stock'}`;
          }
          const timerEl = btn.querySelector('.ball-timer');
          if (timerEl) {
            timerEl.textContent = statusText;
            timerEl.classList.toggle('hidden', !statusText);
          }
        }
      }

      if (el.ballDock.children.length !== BALL_ORDER.length) {
        el.ballDock.innerHTML = BALL_ORDER.map((key) => {
          const cfg = BALL_CONFIG[key];
          return `
            <button
              type="button"
              data-ball-key="${key}"
              class="ball-btn"
            >
              ${getBallSwatchSVG(key)}
              <div class="ball-name">${escapeHTML(cfg.label)}</div>
              <div class="ball-count tabular-nums"></div>
              <div class="ball-timer tabular-nums"></div>
            </button>
          `;
        }).join('');
      }
      for (const key of BALL_ORDER) {
        const btn = el.ballDock.querySelector(`[data-ball-key="${key}"]`);
        if (!btn) continue;
        const cfg = BALL_CONFIG[key];
        const count = state.ballState.counts[key] || 0;
        const isEmpty = count <= 0;
        const isSelected = activeKey === key;
        const remSec = count < cfg.maxCount ? Math.max(0, cfg.respawnSec - state.ballState.timers[key]) : 0;
        const timerText = count < cfg.maxCount ? `+${formatCountdown(remSec)}` : 'Full';

        btn.className = `ball-btn ${isSelected ? 'selected' : ''} ${isEmpty ? 'empty' : ''}`;
        const countEl = btn.querySelector('.ball-count');
        if (countEl) {
          countEl.textContent = `${count}/${cfg.maxCount}`;
          countEl.className = `ball-count tabular-nums ${isEmpty ? 'no-stock' : 'has-stock'}`;
        }
        const timerEl = btn.querySelector('.ball-timer');
        if (timerEl) {
          timerEl.textContent = timerText;
        }
      }
    }

    function renderRevealModal() {
      const rec = state.revealRecord;
      if (!rec) {
        el.revealModal.classList.add('hidden');
        if (revealStage) {
          revealStage.destroy();
          revealStage = null;
        }
        return;
      }

      const is4Star = rec.stars === 4;
      const isSupreme = isSupremePokemon(rec);
      const isLegendary = isLegendarySpeciesPure(rec.species);
      const isLight = Boolean(rec.isLight);
      const isLarge = Boolean(rec.isLarge);
      const isMega = Boolean(rec.species.isMega);
      const lv = normalizePokemonLevel(rec.level);
      const tags = [
        isSupreme ? 'Supreme' : '',
        isLegendary ? 'Legendary' : '',
        isMega ? 'Mega' : '',
        rec.isDark ? 'Dark' : '',
        isLarge ? 'Large' : '',
        isLight ? 'Light' : '',
        rec.isShiny ? 'Rare Shiny' : '',
      ].filter(Boolean);
      el.revealModal.classList.remove('hidden');
      el.revealModal.setAttribute(
        'aria-label',
        `Caught ${rec.isDark ? 'Dark ' : isLight ? 'Light ' : isLarge ? 'Large ' : ''}${rec.species.name}`
      );
      el.revealCard.classList.toggle('card-4star-rim', is4Star && !isSupreme);
      el.revealCard.classList.toggle('card-light-rim', isLight && !isSupreme && !is4Star);
      el.revealCard.classList.toggle('card-supreme-rim', isSupreme);
      if (el.revealSupreme) {
        el.revealSupreme.classList.toggle('hidden', !isSupreme);
      }
      el.revealKicker.textContent = tags.length > 0 ? `Gotcha! · ${tags.join(' · ')}` : 'Gotcha!';
      el.revealTitle.textContent = rec.isDark
        ? `Dark ${rec.species.name}`
        : isLight
          ? `Light ${rec.species.name}`
          : isLarge
            ? `Large ${rec.species.name}`
            : rec.species.name;
      el.revealStars.textContent = formatStars(rec.stars);
      el.revealStarLabel.textContent = `${getStarLabel(rec.stars)} · Lv. ${lv}`;
      el.revealNatureName.textContent = rec.nature.name;
      el.revealNatureDesc.textContent = rec.nature.desc;
      el.revealPalette.textContent =
        [isLegendary ? 'Legendary' : '', isMega ? 'Mega' : '', rec.isDark ? 'Dark Shadow' : '', isLarge ? 'Large Raid' : '', isLight ? 'Light Aura' : '', rec.isShiny ? 'Shiny' : '']
          .filter(Boolean)
          .join(' · ') || 'Standard';
      el.revealAppraisalNote.textContent = isSupreme
        ? 'Supreme Electric Aura'
        : is4Star
          ? '4★ Golden Edge Aura (+1 Coin!)'
          : isLarge
            ? 'Large Power (+5% Win & 1.5× Battle Size)'
            : isMega
              ? 'Mega (+10% Rocket Win · +1 Coin)'
              : isLegendary
                ? 'Legendary Power (+5% Battle Win)'
                : rec.isDark
                  ? 'Rescued Dark Pokémon (+1 Coin)'
                  : rec.isShiny
                    ? 'Rare Shiny Variant (+1 Coin)'
                    : '+1 Poké Coin · Added to Box';

      if (!revealStage) {
        revealStage = new Stage3D(el.revealCanvas);
      }
      revealStage.setRecord(rec);
    }

    function renderBoxModal() {
      if (!state.boxOpen) {
        el.boxModal.classList.add('hidden');
        if (boxStage) {
          boxStage.destroy();
          boxStage = null;
        }
        return;
      }

      el.boxModal.classList.remove('hidden');

      const uniqueCount = new Set(state.collection.map((r) => r.species.id)).size;
      el.boxSub.innerHTML = `Caught: <strong>${state.collection.length}</strong> · Park Pokédex: <strong class="dex-green">${uniqueCount}</strong>/${POKEMON_SPECIES.length}`;

      if (el.boxSearchInput && el.boxSearchInput.value !== state.boxSearch) {
        el.boxSearchInput.value = state.boxSearch;
      }
      if (el.boxSortSelect && el.boxSortSelect.value !== state.boxSort) {
        el.boxSortSelect.value = state.boxSort;
      }

      const filtered = filterAndSortBoxCollectionPure(state.collection, {
        filter: state.boxFilter,
        searchQuery: state.boxSearch,
        sortBy: state.boxSort,
      });

      const activeEnemy = engine && engine.getActiveRocketEnemyCandidate ? engine.getActiveRocketEnemyCandidate() : null;
      const rocketTypes = state.balloonVisible
        ? (activeEnemy && activeEnemy.species && Array.isArray(activeEnemy.species.types) && activeEnemy.species.types.length > 0
            ? activeEnemy.species.types
            : state.balloonMeta.balloonType
              ? [state.balloonMeta.balloonType]
              : ['dark'])
        : null;
      const recCounter =
        rocketTypes && state.collection.length > 0
          ? recommendRocketCounterPure(state.collection, rocketTypes)
          : null;
      recommendedCounterUid = recCounter && recCounter.record ? recCounter.record.uid : null;

      if (el.boxRecommendedBanner) {
        el.boxRecommendedBanner.classList.toggle('hidden', !recCounter);
        if (recCounter && el.boxRecommendedLabel) {
          const pct = Math.round((recCounter.winChance || 0) * 100);
          const typeLabel = rocketTypes.map(formatTypeName).join('/');
          const perks = [];
          if (recCounter.notMaxLevel) perks.push('Can Level Up');
          if (recCounter.hasMega) perks.push('Mega Evo');
          else if (recCounter.hasNormalEvo) perks.push('Evolves');
          const perkNote = perks.length > 0 ? ` · ${perks.join(' · ')}` : '';
          el.boxRecommendedLabel.textContent = `vs ${typeLabel} Rocket: ${recCounter.record.species.name} (${pct}% win${perkNote})`;
        }
      }

      const activeRecord =
        filtered.find((r) => r.uid === state.boxSelectedUid) ||
        filtered[0] ||
        state.collection.find((r) => r.uid === state.boxSelectedUid) ||
        state.collection[0] ||
        null;
      const activeIsBuddy = Boolean(activeRecord && activeRecord.uid === state.buddyUid);
      const activeLevel = activeRecord ? normalizePokemonLevel(activeRecord.level) : 1;
      const activeSupreme = Boolean(activeRecord && isSupremePokemon(activeRecord));
      const activeLarge = Boolean(activeRecord && activeRecord.isLarge);
      const activeLight = Boolean(activeRecord && activeRecord.isLight);
      const activeMega = Boolean(activeRecord && activeRecord.species.isMega);
      const activeLegendary = Boolean(activeRecord && isLegendarySpeciesPure(activeRecord.species));
      const activeChampion = Boolean(activeRecord && activeRecord.isChampion);
      const activeFavorite = Boolean(activeRecord && activeRecord.isFavorite);

      el.boxStageFrame.classList.toggle(
        'card-4star-rim',
        Boolean(activeRecord && activeRecord.stars === 4 && !activeSupreme)
      );
      el.boxStageFrame.classList.toggle(
        'card-light-rim',
        Boolean(activeLight && !activeSupreme && activeRecord.stars !== 4)
      );
      el.boxStageFrame.classList.toggle('card-supreme-rim', activeSupreme);
      el.showcaseName.textContent = activeRecord ? activeRecord.species.name : 'No Pokémon Yet';
      if (el.showcaseLevel) {
        el.showcaseLevel.classList.toggle('hidden', !activeRecord);
        if (activeRecord) {
          el.showcaseLevel.textContent =
            activeLevel >= MAX_POKEMON_LEVEL ? `Lv. ${activeLevel} MAX` : `Lv. ${activeLevel}`;
        }
      }
      if (el.showcaseMega) {
        el.showcaseMega.classList.toggle('hidden', !activeMega);
      }
      if (el.showcaseDark) {
        el.showcaseDark.classList.toggle('hidden', !(activeRecord && activeRecord.isDark));
      }
      if (el.showcaseLarge) {
        el.showcaseLarge.classList.toggle('hidden', !activeLarge);
      }
      if (el.showcaseLight) {
        el.showcaseLight.classList.toggle('hidden', !activeLight);
      }
      el.showcaseShiny.classList.toggle('hidden', !(activeRecord && activeRecord.isShiny));
      if (el.showcaseLegendary) {
        el.showcaseLegendary.classList.toggle('hidden', !activeLegendary);
      }
      if (el.showcaseSupreme) {
        el.showcaseSupreme.classList.toggle('hidden', !activeSupreme);
      }
      if (el.showcaseChampion) {
        el.showcaseChampion.classList.toggle('hidden', !activeChampion);
      }
      if (el.showcaseFavorite) {
        el.showcaseFavorite.classList.toggle('hidden', !activeFavorite);
      }
      el.showcaseStars.textContent = activeRecord ? formatStars(activeRecord.stars) : '☆☆☆☆';
      el.showcaseDetail.textContent = activeRecord
        ? `${getStarLabel(activeRecord.stars)} · ${activeRecord.nature.name} Nature`
        : 'Tap any wild Pokémon in the park to catch one!';

      if (el.showcaseTypes) {
        if (activeRecord && Array.isArray(activeRecord.species.types)) {
          el.showcaseTypes.innerHTML = activeRecord.species.types
            .map(
              (t) =>
                `<span class="type-badge" style="background-color: ${escapeHTML(getTypeColor(t))}">${escapeHTML(formatTypeName(t))}</span>`
            )
            .join('');
        } else {
          el.showcaseTypes.innerHTML = '';
        }
      }

      if (el.showcaseBattleInfo) {
        if (activeRecord) {
          const summary = getTypeAdvantageSummary(activeRecord.species.types);
          const bonus = getRocketBattleBonus({
            isDark: Boolean(activeRecord.isDark),
            isLarge: Boolean(activeRecord.isLarge),
            isLight: Boolean(activeRecord.isLight),
            stars: activeRecord.stars,
            level: activeLevel,
            isMega: activeMega,
            isLegendary: activeLegendary,
          });
          const bonusPct = Math.round(bonus.totalBonus * 100);
          const bonusText = bonusPct > 0 ? ` · +${bonusPct}% Rocket Win Boost` : '';
          el.showcaseBattleInfo.textContent = `Rocket Battles: ${summary.description}${bonusText}`;
          el.showcaseBattleInfo.classList.remove('hidden');
        } else {
          el.showcaseBattleInfo.textContent = '';
          el.showcaseBattleInfo.classList.add('hidden');
        }
      }

      if (activeRecord) {
        el.btnShowcaseFollow.classList.remove('hidden');
        el.btnShowcaseFollow.classList.toggle('active', activeIsBuddy);
        el.btnShowcaseFollow.innerHTML = activeIsBuddy
          ? `${ICONS.check}<span>Following (Recall)</span>`
          : `${ICONS.footprints}<span>Follow Me in Park</span>`;
        el.btnShowcaseFollow.dataset.targetUid = activeRecord.uid;

        if (el.btnShowcaseFavorite) {
          el.btnShowcaseFavorite.classList.remove('hidden');
          el.btnShowcaseFavorite.classList.toggle('active', activeFavorite);
          el.btnShowcaseFavorite.textContent = activeFavorite ? '♥ Favorited' : '♡ Favorite';
          el.btnShowcaseFavorite.setAttribute(
            'aria-label',
            activeFavorite
              ? `Remove ${activeRecord.species.name} from Favorites`
              : `Add ${activeRecord.species.name} to Favorites`
          );
          el.btnShowcaseFavorite.dataset.targetUid = activeRecord.uid;
        }
      } else {
        el.btnShowcaseFollow.classList.add('hidden');
        if (el.btnShowcaseFavorite) {
          el.btnShowcaseFavorite.classList.add('hidden');
        }
      }

      if (el.showcaseEvolveActions) {
        const evoInfo = activeRecord
          ? getEvolutionOptionsPure(activeRecord.species, activeLevel, POKEMON_SPECIES)
          : { canEvolve: false, evolveTargets: [], megaTargets: [] };
        const combinedButtons = [
          ...evoInfo.evolveTargets.map((target) => ({
            kind: 'evolve',
            target,
            label: evoInfo.evolveTargets.length > 1 ? `Evolve (${target.name})` : 'Evolve',
          })),
          ...evoInfo.megaTargets.map((target) => ({
            kind: 'mega',
            target,
            label:
              evoInfo.megaTargets.length > 1
                ? `Mega Evolve (${target.name.replace(/^Mega\s+/i, '')})`
                : 'Mega Evolve',
          })),
        ];
        if (activeRecord && combinedButtons.length > 0) {
          el.showcaseEvolveActions.classList.remove('hidden');
          el.showcaseEvolveActions.innerHTML = combinedButtons
            .map((opt) => {
              const cls = opt.kind === 'mega' ? 'btn-mega-evolve' : 'btn-evolve';
              return `<button type="button" class="${cls}" data-evolve-uid="${escapeHTML(activeRecord.uid)}" data-evolve-target="${escapeHTML(opt.target.id)}" aria-label="${escapeHTML(opt.label)} into ${escapeHTML(opt.target.name)}">${escapeHTML(opt.label)}</button>`;
            })
            .join('');
        } else {
          el.showcaseEvolveActions.classList.add('hidden');
          el.showcaseEvolveActions.innerHTML = '';
        }
      }

      if (el.showcaseItemActions) {
        const canBottleCap = Boolean(
          activeRecord && activeRecord.stars < 4 && (state.shopState.bottleCaps || 0) > 0
        );
        const canPurify = Boolean(
          activeRecord &&
            activeRecord.isDark &&
            !activeRecord.isLight &&
            (state.shopState.purificationOrbs || 0) > 0
        );
        el.showcaseItemActions.classList.toggle('hidden', !canBottleCap && !canPurify);
        if (el.btnUseBottlecap) {
          el.btnUseBottlecap.classList.toggle('hidden', !canBottleCap);
          el.btnUseBottlecap.textContent = `Use Bottle Cap +1★ (×${state.shopState.bottleCaps || 0})`;
          el.btnUseBottlecap.dataset.targetUid = activeRecord ? activeRecord.uid : '';
        }
        if (el.btnUsePurify) {
          el.btnUsePurify.classList.toggle('hidden', !canPurify);
          el.btnUsePurify.textContent = `Use Purification Orb (×${state.shopState.purificationOrbs || 0})`;
          el.btnUsePurify.dataset.targetUid = activeRecord ? activeRecord.uid : '';
        }
      }

      if (!boxStage) {
        boxStage = new Stage3D(el.boxStageCanvas);
      }
      boxStage.setRecord(activeRecord);

      const tabBtns = el.boxFilterTabs.querySelectorAll('[data-filter]');
      tabBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-filter') === state.boxFilter);
      });

      if (filtered.length === 0) {
        el.boxGrid.innerHTML = `
          <div class="box-empty">
            <div class="box-empty-title">No Pokémon in this view yet!</div>
            <div class="box-empty-sub">Tap a Pokémon in the park and swipe a Poké Ball to catch it.</div>
          </div>
        `;
        return;
      }

      el.boxGrid.innerHTML = filtered
        .map((rec) => {
          const isSelected = activeRecord && activeRecord.uid === rec.uid;
          const isBuddy = state.buddyUid === rec.uid;
          const isRec = recommendedCounterUid && rec.uid === recommendedCounterUid;
          const is4Star = rec.stars === 4;
          const recSupreme = isSupremePokemon(rec);
          const recLv = normalizePokemonLevel(rec.level);
          const swatch = getRecordSwatchColor(rec);
          const typeHtml = (rec.species.types || [])
            .map(
              (t) =>
                `<span class="type-badge type-badge-sm" style="background-color: ${escapeHTML(getTypeColor(t))}">${escapeHTML(formatTypeName(t))}</span>`
            )
            .join('');

          return `
            <div class="poke-card ${isSelected ? 'selected' : ''} ${recSupreme ? 'card-supreme-rim' : is4Star ? 'card-4star-rim' : rec.isLight ? 'card-light-rim' : isRec ? 'card-recommended-rim' : ''}">
              <button type="button" class="poke-card-select" data-select-uid="${escapeHTML(rec.uid)}">
                <div class="poke-card-top">
                  <span class="swatch-dot" style="background-color: ${escapeHTML(swatch)}"></span>
                  <span class="level-tag level-tag-sm">Lv.${recLv}</span>
                  ${rec.isFavorite ? '<span class="favorite-tag favorite-tag-sm">♥</span>' : ''}
                  ${isRec ? '<span class="recommended-tag">Recommended</span>' : ''}
                  ${rec.species.isMega ? '<span class="mega-tag">Mega</span>' : ''}
                  ${rec.isDark ? '<span class="dark-tag">Dark</span>' : ''}
                  ${rec.isLarge ? '<span class="large-tag">Large</span>' : ''}
                  ${rec.isLight ? '<span class="light-tag">Light</span>' : ''}
                  ${rec.isShiny ? '<span class="shiny-tag">Shiny</span>' : ''}
                  ${isLegendarySpeciesPure(rec.species) ? '<span class="legendary-tag legendary-tag-sm">Legendary</span>' : ''}
                  ${rec.isChampion ? '<span class="champion-tag champion-tag-sm">Champion</span>' : ''}
                  ${recSupreme ? '<span class="supreme-tag supreme-tag-sm">Supreme</span>' : ''}
                </div>
                <div class="poke-card-name font-display">${escapeHTML(rec.species.name)}</div>
                <div class="poke-card-types">${typeHtml}</div>
                <div class="poke-card-stars">${formatStars(rec.stars)}</div>
                <div class="poke-card-nature">${escapeHTML(rec.nature.name)}</div>
              </button>
              <div class="poke-card-actions">
                <button
                  type="button"
                  data-follow-uid="${escapeHTML(rec.uid)}"
                  aria-label="${isBuddy ? `Stop ${escapeHTML(rec.species.name)} from following` : `Have ${escapeHTML(rec.species.name)} follow you`}"
                  class="btn-card-follow ${isBuddy ? 'active' : ''}"
                >
                  ${isBuddy ? `${ICONS.check}<span>Following</span>` : `${ICONS.footprints}<span>Follow</span>`}
                </button>
                <button
                  type="button"
                  data-favorite-uid="${escapeHTML(rec.uid)}"
                  aria-label="${rec.isFavorite ? `Remove ${escapeHTML(rec.species.name)} from Favorites` : `Tag ${escapeHTML(rec.species.name)} as Favorite`}"
                  class="btn-card-favorite ${rec.isFavorite ? 'active' : ''}"
                >
                  ${rec.isFavorite ? '♥' : '♡'}
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    function openMegaEncounterModal(megaEntry) {
      if (!megaEntry || !megaEntry.species || !el.megaEncounterModal) {
        if (megaEntry) engine.confirmMegaEncounter(megaEntry);
        return;
      }
      state.megaEncounter = megaEntry;
      el.megaEncounterModal.classList.remove('hidden');
      if (el.megaEncounterTitle) {
        el.megaEncounterTitle.textContent = megaEntry.species.name;
      }
      if (el.megaEncounterShiny) {
        el.megaEncounterShiny.classList.toggle('hidden', !megaEntry.isShiny);
      }
      if (el.megaEncounterTypes) {
        el.megaEncounterTypes.innerHTML = (megaEntry.species.types || [])
          .map(
            (t) =>
              `<span class="type-badge" style="background-color: ${escapeHTML(getTypeColor(t))}">${escapeHTML(formatTypeName(t))}</span>`
          )
          .join('');
      }
      if (el.megaEncounterNote) {
        el.megaEncounterNote.textContent = megaEntry.isShiny
          ? 'Shiny Special Mega! +10% Win Chance in Team Rocket Battles!'
          : 'Mega Boost: +10% Win Chance in Team Rocket Battles!';
      }
      if (!megaStage && el.megaStageCanvas) {
        megaStage = new Stage3D(el.megaStageCanvas);
      }
      if (megaStage) {
        megaStage.setRecord({
          species: megaEntry.species,
          isShiny: Boolean(megaEntry.isShiny),
          isDark: false,
          stars: 3,
          level: 1,
        });
      }
    }

    function closeMegaEncounterModal() {
      state.megaEncounter = null;
      if (el.megaEncounterModal) {
        el.megaEncounterModal.classList.add('hidden');
      }
      if (megaStage) {
        megaStage.destroy();
        megaStage = null;
      }
    }

    function openEvolutionConfirmModal(record, targetSpecies) {
      if (!record || !targetSpecies || !el.evolveConfirmModal) return;
      state.pendingEvolution = { recordUid: record.uid, targetSpecies };
      if (el.evolveConfirmTitle) {
        el.evolveConfirmTitle.textContent = targetSpecies.isMega
          ? `Mega Evolve ${record.species.name}?`
          : `Evolve ${record.species.name}?`;
      }
      if (el.evolveConfirmText) {
        el.evolveConfirmText.textContent = formatEvolutionConfirmText(targetSpecies.name);
      }
      if (root.PokemonModelLoader && typeof root.PokemonModelLoader.preloadSpecies === 'function') {
        root.PokemonModelLoader.preloadSpecies(targetSpecies.id, Boolean(record.isShiny));
      }
      el.evolveConfirmModal.classList.remove('hidden');
    }

    function closeEvolutionConfirmModal() {
      state.pendingEvolution = null;
      if (el.evolveConfirmModal) {
        el.evolveConfirmModal.classList.add('hidden');
      }
    }

    function closeEvolutionCutsceneModal() {
      if (evolveCutsceneTimer !== null) {
        clearTimeout(evolveCutsceneTimer);
        evolveCutsceneTimer = null;
      }
      if (el.evolveCutsceneModal) {
        el.evolveCutsceneModal.classList.add('hidden');
      }
      if (evolveStage) {
        evolveStage.setEvolutionSpin(false);
        evolveStage.destroy();
        evolveStage = null;
      }
    }

    function openEvolutionCutsceneModal(record, targetSpecies) {
      if (!record || !targetSpecies || !el.evolveCutsceneModal) return;
      const oldName = record.species.name;
      if (evolveCutsceneTimer !== null) {
        clearTimeout(evolveCutsceneTimer);
        evolveCutsceneTimer = null;
      }
      el.evolveCutsceneModal.classList.remove('hidden');
      if (el.evolveCutsceneStageFrame) {
        el.evolveCutsceneStageFrame.classList.remove('evolved');
      }
      if (el.evolveCutsceneText) {
        el.evolveCutsceneText.textContent = `What? ${oldName} is evolving!`;
      }
      if (el.btnEvolveCutsceneDone) {
        el.btnEvolveCutsceneDone.classList.add('hidden');
      }
      if (!evolveStage && el.evolveCutsceneCanvas) {
        evolveStage = new Stage3D(el.evolveCutsceneCanvas);
      }
      if (evolveStage) {
        evolveStage.setRecord(record);
        evolveStage.setEvolutionSpin(true);
      }
      SFX.throwBall();

      evolveCutsceneTimer = window.setTimeout(() => {
        evolveCutsceneTimer = null;
        record.species = targetSpecies;
        record.level = 1;
        saveCollection(state.collection);
        if (state.buddyUid === record.uid) {
          engine.setBuddyFollower(record);
        }
        if (el.evolveCutsceneStageFrame) {
          el.evolveCutsceneStageFrame.classList.add('evolved');
        }
        if (evolveStage) {
          evolveStage.setEvolutionSpin(false);
          evolveStage.setRecord(record);
        }
        SFX.catchFanfare(record.stars);
        if (el.evolveCutsceneText) {
          el.evolveCutsceneText.textContent = `${oldName} evolved to ${targetSpecies.name}!`;
        }
        if (el.btnEvolveCutsceneDone) {
          el.btnEvolveCutsceneDone.classList.remove('hidden');
        }
        renderOverworldHud();
        if (state.boxOpen) renderBoxModal();
      }, 1500);
    }

    function renderShopModal() {
      if (!el.shopModal) return;
      if (!state.shopOpen) {
        el.shopModal.classList.add('hidden');
        return;
      }
      el.shopModal.classList.remove('hidden');
      const shop = state.shopState;
      if (el.shopCoins) {
        el.shopCoins.textContent = `${shop.coins} Poké Coin${shop.coins === 1 ? '' : 's'}`;
      }
      if (el.shopIncenseType && el.shopIncenseType.options.length !== POKEMON_TYPES.length) {
        el.shopIncenseType.innerHTML = POKEMON_TYPES.map(
          (t) => `<option value="${escapeHTML(t)}">${escapeHTML(formatTypeName(t))}</option>`
        ).join('');
      }
      if (el.shopIncenseType) {
        el.shopIncenseType.value = state.selectedIncenseType;
      }
      if (el.shopIncenseActive) {
        const inc = shop.activeIncense;
        el.shopIncenseActive.classList.toggle('hidden', !(inc && inc.remaining > 0));
        if (inc && inc.remaining > 0) {
          el.shopIncenseActive.textContent = `Active: ${formatTypeName(inc.type)} Incense (${inc.remaining} spawns remaining)`;
        }
      }
      if (el.shopQtyBottleCap) {
        el.shopQtyBottleCap.textContent = `Owned: ${shop.bottleCaps || 0}`;
      }
      if (el.shopQtyPurificationOrb) {
        el.shopQtyPurificationOrb.textContent = `Owned: ${shop.purificationOrbs || 0}`;
      }
      if (el.shopQtyEliteFourPass) {
        el.shopQtyEliteFourPass.textContent = `Owned: ${shop.eliteFourPasses || 0}`;
      }
      el.shopModal.querySelectorAll('[data-buy-item]').forEach((btn) => {
        const itemKey = btn.getAttribute('data-buy-item');
        const cfg = SHOP_CONFIG[itemKey];
        btn.disabled = !cfg || shop.coins < cfg.cost;
      });
      if (el.btnShopEnterE4) {
        el.btnShopEnterE4.disabled = (shop.eliteFourPasses || 0) <= 0 || state.collection.length < 4;
      }
    }

    function renderElite4Modal() {
      if (!el.elite4Modal) return;
      if (!state.elite4Open) {
        el.elite4Modal.classList.add('hidden');
        return;
      }
      el.elite4Modal.classList.remove('hidden');
      const isRaid = state.teamPickerMode === 'raid';
      const requiredCount = isRaid ? 3 : 4;
      const passes = state.shopState.eliteFourPasses || 0;
      if (el.e4DialogCard) {
        el.e4DialogCard.classList.toggle('raid-mode', isRaid);
      }
      if (el.e4ModalTitle) {
        const activeBoss =
          isRaid &&
          (state.activeRaidBossCandidate ||
            (engine && engine.getActiveRaidBossCandidate && engine.getActiveRaidBossCandidate()));
        el.e4ModalTitle.textContent =
          isRaid && activeBoss && activeBoss.species
            ? `Raid vs Giant ${activeBoss.species.name}`
            : isRaid
              ? 'Raid Battle'
              : 'Elite Four Challenge';
      }
      if (el.e4ModalSub) {
        const activeBoss =
          isRaid &&
          (state.activeRaidBossCandidate ||
            (engine && engine.getActiveRaidBossCandidate && engine.getActiveRaidBossCandidate()));
        const bossTypeStr =
          activeBoss && activeBoss.species && Array.isArray(activeBoss.species.types)
            ? ` (${activeBoss.species.types.map(formatTypeName).join('/')})`
            : '';
        el.e4ModalSub.innerHTML = isRaid
          ? `Select 3 Pokémon · 3v1 Giant Raid Boss${escapeHTML(bossTypeStr)}`
          : `Select 4 Pokémon · <strong id="e4-passes-left">Passes: ${passes}</strong>`;
      }
      const teamKey = isRaid ? 'raidTeamUids' : 'elite4TeamUids';
      state[teamKey] = state[teamKey].filter((uid) =>
        state.collection.some((c) => c.uid === uid)
      );
      const selectedTeamUids = state[teamKey];

      if (el.e4TeamSlots) {
        const slots = [];
        for (let i = 0; i < requiredCount; i++) {
          const uid = selectedTeamUids[i] || null;
          const rec = uid ? state.collection.find((c) => c.uid === uid) : null;
          slots.push(
            `<button type="button" class="e4-slot-pill ${rec ? 'filled' : ''}" data-e4-slot-uid="${rec ? escapeHTML(rec.uid) : ''}">${
              rec ? escapeHTML(rec.species.name) : `Slot ${i + 1}`
            }</button>`
          );
        }
        el.e4TeamSlots.innerHTML = slots.join('');
      }
      if (el.btnE4Start) {
        el.btnE4Start.disabled = isRaid
          ? selectedTeamUids.length !== 3
          : selectedTeamUids.length !== 4 || passes <= 0;
        el.btnE4Start.textContent = isRaid
          ? 'Start Raid Battle!'
          : 'Battle Elite Four (Use 1 Pass)';
      }
      if (el.e4SearchInput && el.e4SearchInput.value !== state.elite4Search) {
        el.e4SearchInput.value = state.elite4Search;
      }
      if (el.e4SortSelect && el.e4SortSelect.value !== state.elite4Sort) {
        el.e4SortSelect.value = state.elite4Sort;
      }
      if (el.e4FilterTabs) {
        const e4Tabs = el.e4FilterTabs.querySelectorAll('[data-e4-filter]');
        e4Tabs.forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-e4-filter') === state.elite4Filter);
        });
      }
      if (el.e4PickerGrid) {
        if (state.collection.length < requiredCount) {
          el.e4PickerGrid.innerHTML = `
            <div class="box-empty">
              <div class="box-empty-title">Catch at least ${requiredCount} Pokémon!</div>
              <div class="box-empty-sub">${
                isRaid
                  ? 'You need 3 Pokémon in your Poké Box to enter a 3v1 Raid Battle.'
                  : 'You need 4 Pokémon in your Poké Box to challenge the Elite Four.'
              }</div>
            </div>
          `;
        } else {
          const filteredRoster = filterAndSortBoxCollectionPure(state.collection, {
            filter: state.elite4Filter,
            searchQuery: state.elite4Search,
            sortBy: state.elite4Sort,
          });
          if (filteredRoster.length === 0) {
            el.e4PickerGrid.innerHTML = `
              <div class="box-empty">
                <div class="box-empty-title">No Pokémon match this filter!</div>
                <div class="box-empty-sub">Try clearing the search or picking another filter tab.</div>
              </div>
            `;
          } else {
            el.e4PickerGrid.innerHTML = filteredRoster
              .map((rec) => {
                const selectedIdx = selectedTeamUids.indexOf(rec.uid);
                const isSelected = selectedIdx >= 0;
                const recSupreme = isSupremePokemon(rec);
                const swatch = getRecordSwatchColor(rec);
                const typeHtml = (rec.species.types || [])
                  .map(
                    (t) =>
                      `<span class="type-badge type-badge-sm" style="background-color: ${escapeHTML(getTypeColor(t))}">${escapeHTML(formatTypeName(t))}</span>`
                  )
                  .join('');
                return `
                  <button type="button" class="poke-card poke-card-select ${isSelected ? 'selected' : ''}" data-e4-pick-uid="${escapeHTML(rec.uid)}">
                    <div class="poke-card-top">
                      <span class="swatch-dot" style="background-color: ${escapeHTML(swatch)}"></span>
                      <span class="level-tag level-tag-sm">Lv.${normalizePokemonLevel(rec.level)}</span>
                      ${rec.isFavorite ? '<span class="favorite-tag favorite-tag-sm">♥</span>' : ''}
                      ${rec.species.isMega ? '<span class="mega-tag">Mega</span>' : ''}
                      ${rec.isDark ? '<span class="dark-tag">Dark</span>' : ''}
                      ${rec.isLarge ? '<span class="large-tag">Large</span>' : ''}
                      ${rec.isLight ? '<span class="light-tag">Light</span>' : ''}
                      ${rec.isShiny ? '<span class="shiny-tag">Shiny</span>' : ''}
                      ${isLegendarySpeciesPure(rec.species) ? '<span class="legendary-tag legendary-tag-sm">Legendary</span>' : ''}
                      ${rec.isChampion ? '<span class="champion-tag champion-tag-sm">Champion</span>' : ''}
                      ${recSupreme ? '<span class="supreme-tag supreme-tag-sm">Supreme</span>' : ''}
                      ${isSelected ? `<span class="recommended-tag">#${selectedIdx + 1}</span>` : ''}
                    </div>
                    <div class="poke-card-name font-display">${escapeHTML(rec.species.name)}</div>
                    <div class="poke-card-types">${typeHtml}</div>
                    <div class="poke-card-stars">${formatStars(rec.stars)}</div>
                  </button>
                `;
              })
              .join('');
          }
        }
      }
    }

    function renderElite4ResultModal() {
      if (!el.elite4ResultModal) return;
      const res = state.elite4Result;
      if (!res) {
        el.elite4ResultModal.classList.add('hidden');
        return;
      }
      el.elite4ResultModal.classList.remove('hidden');
      const isRaid = res.mode === 'raid';
      if (el.e4ResultCard) {
        el.e4ResultCard.classList.toggle('raid-mode', isRaid);
      }
      if (isRaid) {
        if (el.e4ResultKicker) {
          el.e4ResultKicker.textContent = res.won ? 'Raid Victory!' : 'Raid Failed';
        }
        if (el.e4ResultTitle) {
          el.e4ResultTitle.textContent = res.won
            ? `Defeated Boss ${res.bossName}!`
            : 'All 3 Pokémon Fainted!';
        }
        if (el.e4ResultBody) {
          const lvNote = res.levelUpSummary ? ` Pokémon leveled up: ${res.levelUpSummary}!` : '';
          el.e4ResultBody.textContent = res.won
            ? `Still standing: ${res.standingNames.join(', ')}. Earned +${res.coinsEarned} Poké Coins!${lvNote} Catch your Giant ${res.bossName} reward!`
            : `Giant ${res.bossName} overpowered ${res.teamNames.join(', ')}, leaving no Pokémon standing.${lvNote} Power up and challenge the next Raid!`;
        }
        if (el.btnE4RewardCatch) {
          el.btnE4RewardCatch.classList.toggle('hidden', !res.won);
          el.btnE4RewardCatch.textContent = 'Catch Raid Boss!';
        }
        return;
      }
      if (el.e4ResultKicker) {
        el.e4ResultKicker.textContent = res.won ? 'Elite Four Cleared!' : 'Valiant Performance!';
      }
      if (el.e4ResultTitle) {
        el.e4ResultTitle.textContent = res.won ? 'You Are Champion!' : 'So Close — Keep Training!';
      }
      if (el.e4ResultBody) {
        const defeated = typeof res.enemiesDefeated === 'number' ? res.enemiesDefeated : Math.max(0, (res.roundReached || 1) - 1);
        el.e4ResultBody.textContent = res.won
          ? `${res.teamNames.join(', ')} defeated all 4 Elite Four Pokémon and earned the Champion tag! Catch your guaranteed 4★ reward Pokémon!`
          : `All 4 Pokémon fought bravely (${defeated}/4 Elite Four defeated)! What a valiant performance — 50 Poké Coins have been refunded to your pouch.`;
      }
      if (el.btnE4RewardCatch) {
        el.btnE4RewardCatch.classList.toggle('hidden', !res.won);
        el.btnE4RewardCatch.textContent = 'Encounter 4★ Reward!';
      }
    }

    function launchEliteFourRound(run) {
      const playerRecord = run.team[run.playerIndex];
      const enemyCandidate = run.enemies[run.enemyIndex];
      if (!playerRecord || !enemyCandidate) return;
      const outcome = resolveRocketBattleOutcome(
        playerRecord.species.types,
        enemyCandidate.species.types,
        Math.random,
        {
          isDark: Boolean(playerRecord.isDark),
          isLarge: Boolean(playerRecord.isLarge),
          isLight: Boolean(playerRecord.isLight),
          stars: playerRecord.stars,
          level: normalizePokemonLevel(playerRecord.level),
          isMega: Boolean(playerRecord.species.isMega),
          isLegendary: isLegendarySpeciesPure(playerRecord.species),
        }
      );
      engine.enterRocketBattle({
        mode: 'elite4',
        duration: 4.5,
        roundIndex: run.enemyIndex,
        playerIndex: run.playerIndex,
        totalRounds: run.enemies.length,
        enemyIsDark: false,
        playerRecord,
        enemyCandidate,
        outcome,
      });
    }

    function startEliteFourChallenge(teamUids) {
      if ((state.shopState.eliteFourPasses || 0) <= 0) {
        showToast('Buy an Elite Four Pass in the Shop first!', 2200);
        return;
      }
      const team = teamUids
        .map((uid) => state.collection.find((c) => c.uid === uid))
        .filter(Boolean);
      if (team.length !== 4) {
        showToast('Select 4 Pokémon for your Elite Four team.', 2200);
        return;
      }
      state.shopState.eliteFourPasses = Math.max(0, state.shopState.eliteFourPasses - 1);
      saveShopState(state.shopState);

      const enemies = [];
      for (let i = 0; i < 4; i++) {
        enemies.push({
          species: pickWeightedWildSpecies(POKEMON_SPECIES, Math.random),
          isShiny: Math.random() < 0.05,
          isDark: false,
          isLight: false,
          nature: rollNature(),
          stars: 3,
        });
      }
      const run = createEliteFourRunStatePure(team, enemies);
      state.elite4Run = run;
      state.elite4Open = false;
      state.shopOpen = false;
      renderShopModal();
      renderElite4Modal();
      renderOverworldHud();
      launchEliteFourRound(run);
    }

    function startRaidBattle(teamUids) {
      const team = teamUids
        .map((uid) => state.collection.find((c) => c.uid === uid))
        .filter(Boolean);
      if (team.length !== 3) {
        showToast('Select 3 Pokémon for the Raid Battle!', 2200);
        return;
      }
      const existingBoss =
        state.activeRaidBossCandidate ||
        (engine && engine.getActiveRaidBossCandidate && engine.getActiveRaidBossCandidate());
      const bossCandidate = existingBoss || {
        species: pickWeightedWildSpecies(POKEMON_SPECIES, Math.random),
        isShiny: Math.random() < 0.08,
        isDark: false,
        isLarge: true,
        isLight: false,
        nature: rollNature(),
        stars: 4,
      };
      state.activeRaidBossCandidate = null;
      state.raidTeamUids = [];
      const outcome = resolveRaidBattleOutcomePure(team, bossCandidate.species.types, Math.random);
      state.elite4Open = false;
      state.shopOpen = false;
      renderShopModal();
      renderElite4Modal();
      renderOverworldHud();
      engine.enterRocketBattle({
        mode: 'raid',
        duration: outcome.durationSec,
        enemyIsDark: false,
        playerTeam: team,
        enemyCandidate: bossCandidate,
        outcome,
      });
    }

    function setBuddyUid(nextUid) {
      state.buddyUid = nextUid;
      const buddy = getActiveBuddy();
      engine.setBuddyFollower(buddy);
      try {
        if (nextUid && buddy) {
          localStorage.setItem(BUDDY_STORAGE_KEY, nextUid);
        } else {
          localStorage.removeItem(BUDDY_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
      renderOverworldHud();
      if (state.boxOpen) renderBoxModal();
    }

    function toggleBuddy(record) {
      if (!record) return;
      if (state.buddyUid === record.uid) {
        setBuddyUid(null);
        showToast(`${record.species.name} returned to your Poké Box.`, 1800);
      } else {
        setBuddyUid(record.uid);
        SFX.buddyCheer();
        showToast(`${record.species.name} is now following you!`, 2000);
      }
    }

    function toggleFavorite(record) {
      if (!record) return;
      record.isFavorite = !Boolean(record.isFavorite);
      saveCollection(state.collection);
      SFX.tapPokemon();
      showToast(
        record.isFavorite
          ? `♥ Tagged ${record.species.name} as Favorite!`
          : `Removed ${record.species.name} from Favorites.`,
        1800
      );
      if (state.boxOpen) renderBoxModal();
      if (state.elite4Open) renderElite4Modal();
    }

    function handleRocketBalloonActivate(preRolledEnemy) {
      const playerRecord = getActiveBuddy() || state.collection[0] || null;
      if (!playerRecord) {
        showToast('Catch a Pokémon first to battle Team Rocket!', 2200);
        return;
      }
      const existingEnemy =
        preRolledEnemy || (engine && engine.getActiveRocketEnemyCandidate());
      const enemyCandidate = existingEnemy || {
        species: pickWeightedWildSpecies(POKEMON_SPECIES),
        isShiny: Math.random() < 0.05,
        isDark: true,
        nature: rollNature(),
        stars: rollStarRating(),
      };
      const outcome = resolveRocketBattleOutcome(
        playerRecord.species.types,
        enemyCandidate.species.types,
        Math.random,
        {
          isDark: Boolean(playerRecord.isDark),
          isLarge: Boolean(playerRecord.isLarge),
          isLight: Boolean(playerRecord.isLight),
          stars: playerRecord.stars,
          level: normalizePokemonLevel(playerRecord.level),
          isMega: Boolean(playerRecord.species.isMega),
          isLegendary: isLegendarySpeciesPure(playerRecord.species),
        }
      );
      engine.enterRocketBattle({
        mode: 'rocket',
        enemyIsDark: true,
        playerRecord,
        enemyCandidate,
        outcome,
      });
    }

    let engine = null;
    try {
      engine = new ParkEngine(
        el.canvasMount,
        state.ballState,
        state.berryState,
        initialWorldState,
        {
          onModeChange: (mode, nextEncounter) => {
            state.gameMode = mode;
            state.encounter = nextEncounter;
            if (mode !== 'battle') {
              state.battleConfig = null;
            }
            renderOverworldHud();
            renderBattleOverlay();
            renderCatchOverlay();
            syncBodyState();
          },
          onConsumeWildSpecies: () => {
            const consumed = consumeIncenseSpawnPure(
              state.shopState,
              POKEMON_SPECIES,
              Math.random
            );
            state.shopState = consumed.shopState;
            saveShopState(state.shopState);
            if (state.shopOpen) renderShopModal();
            if (state.gameMode === 'overworld') renderOverworldHud();
            return consumed.species;
          },
          onHudTick: (count, nextSec, nextBalls, nextBerries, hudMeta) => {
            state.wildCount = count;
            state.nextSpawnSec = nextSec;
            state.ballState = nextBalls;
            if (nextBerries) {
              state.berryState = nextBerries;
              saveBerryState(nextBerries);
            }
            if (hudMeta) {
              state.balloonMeta = hudMeta;
              state.balloonVisible = Boolean(hudMeta.balloonActive);
              state.raidVisible = Boolean(hudMeta.raidActive);
            }
            saveBallState(nextBalls);
            if (state.gameMode === 'overworld') {
              renderOverworldHud();
            } else if (state.gameMode === 'catch') {
              renderCatchOverlay();
            }
          },
          onEncounterUpdate: (patch) => {
            if (state.encounter && patch) {
              Object.assign(state.encounter, patch);
              renderCatchOverlay();
            }
          },
          onWorldDirty: (snapshot) => {
            if (snapshot) {
              saveWorldState(snapshot);
            } else if (engine) {
              saveWorldState(engine.getWorldSnapshot());
            }
          },
          onBalloonChange: (info) => {
            if (info && typeof info === 'object') {
              state.balloonVisible = Boolean(info.visible);
              state.balloonMeta.balloonActive = Boolean(info.visible);
              state.balloonMeta.balloonCountdownSec = info.remainingSec || 0;
              state.balloonMeta.balloonType = info.type || null;
              state.balloonMeta.balloonTypeColor = info.typeColor || null;
            } else {
              state.balloonVisible = Boolean(info);
            }
            renderOverworldHud();
          },
          onBalloonTap: (enemyCandidate) => {
            handleRocketBalloonActivate(enemyCandidate);
          },
          onRaidChange: (info) => {
            if (info && typeof info === 'object') {
              state.raidVisible = Boolean(info.visible);
              state.balloonMeta.raidActive = Boolean(info.visible);
              state.balloonMeta.raidCountdownSec = info.remainingSec || 0;
              state.balloonMeta.raidBossName =
                info.bossCandidate && info.bossCandidate.species
                  ? info.bossCandidate.species.name
                  : null;
              if (!info.visible) {
                state.activeRaidBossCandidate = null;
              }
            }
            renderOverworldHud();
          },
          onRaidBossTap: (bossCandidate) => {
            openRaidPicker(bossCandidate);
          },
          onBattleStart: (cfg) => {
            state.battleConfig = cfg;
            state.gameMode = 'battle';
            renderBattleOverlay();
            syncBodyState();
          },
          onBattleTick: (tick) => {
            renderBattleOverlay(tick);
          },
          onBattleComplete: (info) => {
            if (!info) return;
            if (info.mode === 'raid') {
              const team = Array.isArray(info.playerTeam) ? info.playerTeam : [];
              const teamNames = team.map((m) => m.species.name);
              const standingFlags = (info.outcome && info.outcome.standingFlags) || [];
              const standingNames = team
                .filter((_, idx) => Boolean(standingFlags[idx]))
                .map((m) => m.species.name);
              const wonRaid = Boolean(info.won);
              const lvRes = applyRaidLevelUpsPure(
                state.collection,
                team.map((m) => m.uid),
                wonRaid
              );
              state.collection = lvRes.collection;
              if (wonRaid) {
                saveCollection(state.collection);
                if (state.buddyUid) {
                  const buddy = getActiveBuddy();
                  if (buddy) engine.setBuddyFollower(buddy);
                }
              }
              const levelUpSummary =
                wonRaid && lvRes.leveledUp.length > 0
                  ? lvRes.leveledUp
                      .map((u) => `${u.name || u.speciesName || 'Pokémon'} Lv.${u.prevLevel}→${u.nextLevel}`)
                      .join(', ')
                  : '';
              if (levelUpSummary) {
                showLevelUpPrompt(`⬆️ Raid Victory! Level Up: ${levelUpSummary}`, 4600);
              }
              engine.returnToOverworld();
              if (wonRaid) {
                state.shopState.coins = (state.shopState.coins || 0) + RAID_COIN_REWARD;
                saveShopState(state.shopState);
              }
              state.elite4Result = {
                mode: 'raid',
                won: Boolean(info.won),
                bossCandidate: info.enemyCandidate,
                bossName: info.enemyCandidate.species.name,
                teamNames,
                standingNames,
                levelUpSummary,
                coinsEarned: info.won ? RAID_COIN_REWARD : 0,
              };
              renderOverworldHud();
              if (state.boxOpen) renderBoxModal();
              renderElite4ResultModal();
              return;
            }
            if (info.mode !== 'elite4') return;
            const run = state.elite4Run;
            if (!run) {
              engine.returnToOverworld();
              return;
            }
            const nextRun = advanceEliteFourStatePure(run, Boolean(info.won));
            state.elite4Run = nextRun;

            if (nextRun.status === 'ongoing') {
              if (info.won) {
                showToast(
                  `${info.playerRecord.species.name} advances to Challenger ${nextRun.enemyIndex + 1}/4!`,
                  1600
                );
              } else {
                const nextFighter = nextRun.team[nextRun.playerIndex];
                showToast(
                  `${info.playerRecord.species.name} fell! Go, ${nextFighter ? nextFighter.species.name : 'teammate'}!`,
                  1800
                );
              }
              launchEliteFourRound(nextRun);
              return;
            }

            if (nextRun.status === 'won') {
              // Champion victory!
              nextRun.team.forEach((member) => {
                const live = state.collection.find((c) => c.uid === member.uid);
                if (live) live.isChampion = true;
              });
              saveCollection(state.collection);
              if (state.buddyUid) {
                const buddy = getActiveBuddy();
                if (buddy) engine.setBuddyFollower(buddy);
              }
              const teamNames = nextRun.team.map((m) => m.species.name);
              state.elite4Run = null;
              engine.returnToOverworld();
              state.elite4Result = {
                mode: 'elite4',
                won: true,
                enemiesDefeated: nextRun.enemiesDefeated,
                roundReached: 4,
                teamNames,
              };
              renderOverworldHud();
              renderElite4ResultModal();
            } else {
              state.shopState.coins = (state.shopState.coins || 0) + 50;
              saveShopState(state.shopState);
              state.elite4Run = null;
              engine.returnToOverworld();
              state.elite4Result = {
                mode: 'elite4',
                won: false,
                enemiesDefeated: nextRun.enemiesDefeated,
                roundReached: Math.min(4, nextRun.enemiesDefeated + 1),
                teamNames: [],
              };
              renderOverworldHud();
              renderElite4ResultModal();
            }
          },
          onMegaEncounter: (megaEntry) => {
            openMegaEncounterModal(megaEntry);
          },
          onBattleWin: (playerRec) => {
            if (!playerRec) return;
            const live = state.collection.find((c) => c.uid === playerRec.uid);
            if (!live) return;
            const prevLv = normalizePokemonLevel(live.level);
            if (prevLv < MAX_POKEMON_LEVEL) {
              const nextLv = prevLv + 1;
              live.level = nextLv;
              saveCollection(state.collection);
              if (state.buddyUid === live.uid) {
                engine.setBuddyFollower(live);
              }
              showLevelUpPrompt(formatLevelUpPrompt(live.species.name, prevLv, nextLv));
            } else {
              showToast(`${live.species.name} is already Max Level ${MAX_POKEMON_LEVEL}!`, 2400);
            }
            if (state.boxOpen) {
              renderBoxModal();
            }
          },
          onToast: (message, durationMs) => {
            showToast(message, durationMs);
          },
          onCatchSuccess: (record) => {
            const normalizedRecord = Object.assign({}, record, {
              level: normalizePokemonLevel(record.level),
              isLarge: Boolean(record.isLarge),
              isLight: Boolean(record.isLight),
              isChampion: Boolean(record.isChampion),
              isFavorite: Boolean(record.isFavorite),
              caughtTs: typeof record.caughtTs === 'number' ? record.caughtTs : Date.now(),
            });
            state.collection.unshift(normalizedRecord);
            saveCollection(state.collection);
            state.shopState.coins = (state.shopState.coins || 0) + 1;
            saveShopState(state.shopState);
            state.revealRecord = normalizedRecord;
            renderOverworldHud();
            renderRevealModal();
            syncBodyState();
          },
        }
      );
    } catch {
      recoverFromStaleCache('3D graphics could not be initialized on this browser tab.');
      return;
    }

    // Clear recovery flag once engine booted successfully
    try {
      sessionStorage.removeItem('pokepark_sw_recovery_v16');
    } catch {
      // Ignore storage errors
    }

    // Persist initial snapshot immediately so even rapid reloads preserve exact map spawns
    saveWorldState(engine.getWorldSnapshot());

    // Restore saved buddy follower immediately on boot
    if (state.buddyUid) {
      engine.setBuddyFollower(getActiveBuddy());
    }

    // Background lazy preloader for remaining uncached GLB models
    if (root.PokemonModelLoader && typeof root.PokemonModelLoader.startLazyPreload === 'function') {
      root.PokemonModelLoader.startLazyPreload(
        POKEMON_SPECIES,
        () => state.gameMode !== 'overworld'
      );
    }

    // Event Bindings
    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      SFX.enabled = state.soundEnabled;
      if (state.soundEnabled) SFX.tapPokemon();
      renderOverworldHud();
    });

    el.btnOpenBox.addEventListener('click', () => {
      state.boxOpen = true;
      renderBoxModal();
      syncBodyState();
    });

    if (el.btnOpenShop) {
      el.btnOpenShop.addEventListener('click', () => {
        state.shopOpen = true;
        renderShopModal();
      });
    }

    function openRaidPicker(preRolledBoss) {
      const boss =
        preRolledBoss ||
        (engine && engine.getActiveRaidBossCandidate && engine.getActiveRaidBossCandidate());
      if (!boss) {
        showToast('Wait for the Giant Raid Boss to appear in the park!', 2200);
        return;
      }
      const nextPicker = prepareRaidSelectionOpenPure(state, boss);
      state.activeRaidBossCandidate = nextPicker.activeRaidBossCandidate;
      state.teamPickerMode = nextPicker.teamPickerMode;
      state.raidTeamUids = nextPicker.raidTeamUids;
      state.elite4Open = nextPicker.elite4Open;
      state.boxOpen = false;
      state.shopOpen = false;
      state.elite4Result = null;
      renderBoxModal();
      renderShopModal();
      renderElite4ResultModal();
      renderElite4Modal();
    }

    if (el.btnRaidAlert) {
      el.btnRaidAlert.addEventListener('click', () => {
        openRaidPicker();
      });
    }

    if (el.btnOpenElite4) {
      el.btnOpenElite4.addEventListener('click', () => {
        state.teamPickerMode = 'elite4';
        state.elite4Open = true;
        renderElite4Modal();
      });
    }

    if (el.btnShopDone) {
      el.btnShopDone.addEventListener('click', () => {
        state.shopOpen = false;
        renderShopModal();
      });
    }

    if (el.shopIncenseType) {
      el.shopIncenseType.addEventListener('change', (e) => {
        state.selectedIncenseType = e.target.value || 'fire';
      });
    }

    if (el.shopModal) {
      el.shopModal.addEventListener('click', (e) => {
        const buyBtn = e.target.closest('[data-buy-item]');
        if (!buyBtn) return;
        const itemKey = buyBtn.getAttribute('data-buy-item');
        const res = buyShopItemPure(state.shopState, itemKey, state.selectedIncenseType);
        if (!res.ok) {
          showToast('Not enough Poké Coins!', 2000);
          return;
        }
        state.shopState = res.shopState;
        saveShopState(state.shopState);
        SFX.buddyCheer();
        const cfg = SHOP_CONFIG[itemKey];
        showToast(
          itemKey === 'incense'
            ? `${formatTypeName(res.incenseType)} Incense activated (10 spawns)!`
            : `Purchased ${cfg ? cfg.name : 'item'}!`,
          2200
        );
        renderOverworldHud();
        renderShopModal();
        if (state.boxOpen) renderBoxModal();
      });
    }

    if (el.btnShopEnterE4) {
      el.btnShopEnterE4.addEventListener('click', () => {
        state.shopOpen = false;
        renderShopModal();
        state.teamPickerMode = 'elite4';
        state.elite4Open = true;
        renderElite4Modal();
      });
    }

    if (el.btnE4Cancel) {
      el.btnE4Cancel.addEventListener('click', () => {
        state.elite4Open = false;
        renderElite4Modal();
      });
    }

    if (el.e4SearchInput) {
      el.e4SearchInput.addEventListener('input', (e) => {
        state.elite4Search = e.target.value || '';
        renderElite4Modal();
      });
    }

    if (el.e4SortSelect) {
      el.e4SortSelect.addEventListener('change', (e) => {
        state.elite4Sort = e.target.value || 'level-desc';
        renderElite4Modal();
      });
    }

    if (el.e4FilterTabs) {
      el.e4FilterTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-e4-filter]');
        if (!btn) return;
        state.elite4Filter = btn.getAttribute('data-e4-filter') || 'all';
        renderElite4Modal();
      });
    }

    if (el.e4TeamSlots) {
      el.e4TeamSlots.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-e4-slot-uid]');
        if (!btn) return;
        const uid = btn.getAttribute('data-e4-slot-uid');
        if (!uid) return;
        const teamKey = state.teamPickerMode === 'raid' ? 'raidTeamUids' : 'elite4TeamUids';
        state[teamKey] = state[teamKey].filter((id) => id !== uid);
        renderElite4Modal();
      });
    }

    if (el.e4PickerGrid) {
      el.e4PickerGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-e4-pick-uid]');
        if (!btn) return;
        const uid = btn.getAttribute('data-e4-pick-uid');
        if (!uid) return;
        const isRaid = state.teamPickerMode === 'raid';
        const teamKey = isRaid ? 'raidTeamUids' : 'elite4TeamUids';
        const maxSlots = isRaid ? 3 : 4;
        if (state[teamKey].includes(uid)) {
          state[teamKey] = state[teamKey].filter((id) => id !== uid);
        } else if (state[teamKey].length < maxSlots) {
          state[teamKey].push(uid);
        } else {
          showToast('Team full! Tap a slot above to swap a Pokémon.', 1800);
          return;
        }
        renderElite4Modal();
      });
    }

    if (el.btnE4Start) {
      el.btnE4Start.addEventListener('click', () => {
        if (state.teamPickerMode === 'raid') {
          startRaidBattle(state.raidTeamUids);
        } else {
          startEliteFourChallenge(state.elite4TeamUids);
        }
      });
    }

    if (el.btnE4RewardCatch) {
      el.btnE4RewardCatch.addEventListener('click', () => {
        const prevResult = state.elite4Result;
        state.elite4Result = null;
        renderElite4ResultModal();
        if (prevResult && prevResult.mode === 'raid' && prevResult.bossCandidate) {
          const boss = prevResult.bossCandidate;
          const reward = rollRaidRewardEncounterPure(boss.species, Math.random, {
            isShiny: Boolean(boss.isShiny),
            nature: boss.nature,
          });
          if (reward && reward.species) {
            engine.enterCatchMiniGame(Object.assign({ id: `raid_reward_${Date.now()}` }, reward));
          }
          return;
        }
        const reward = rollEliteFourRewardEncounterPure(POKEMON_SPECIES, Math.random);
        if (reward && reward.species) {
          engine.enterCatchMiniGame(Object.assign({ id: `e4_reward_${Date.now()}` }, reward));
        }
      });
    }

    if (el.btnE4ResultClose) {
      el.btnE4ResultClose.addEventListener('click', () => {
        state.elite4Result = null;
        renderElite4ResultModal();
      });
    }

    if (el.btnBalloonAlert) {
      el.btnBalloonAlert.addEventListener('click', () => {
        handleRocketBalloonActivate();
      });
    }

    el.btnBackPark.addEventListener('click', () => {
      engine.exitCatchToOverworld();
    });

    if (el.berryDock) {
      el.berryDock.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-berry-key]');
        if (!btn) return;
        const key = btn.getAttribute('data-berry-key');
        if (key) {
          engine.selectBerry(key);
        }
      });
    }

    el.ballDock.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ball-key]');
      if (!btn) return;
      const key = btn.getAttribute('data-ball-key');
      if (key) {
        engine.selectBall(key);
      }
    });

    el.btnWalkWithMe.addEventListener('click', () => {
      if (!state.revealRecord) return;
      const rec = state.revealRecord;
      state.revealRecord = null;
      renderRevealModal();
      setBuddyUid(rec.uid);
      SFX.buddyCheer();
      showToast(`${rec.species.name} is walking beside you!`, 2200);
      syncBodyState();
    });

    el.btnRevealContinue.addEventListener('click', () => {
      state.revealRecord = null;
      renderRevealModal();
      syncBodyState();
    });

    el.btnBoxDone.addEventListener('click', () => {
      state.boxOpen = false;
      renderBoxModal();
      syncBodyState();
    });

    if (el.boxSearchInput) {
      el.boxSearchInput.addEventListener('input', (e) => {
        state.boxSearch = e.target.value || '';
        renderBoxModal();
      });
    }

    if (el.boxSortSelect) {
      el.boxSortSelect.addEventListener('change', (e) => {
        state.boxSort = e.target.value || 'caught-desc';
        renderBoxModal();
      });
    }

    if (el.btnBoxRecommendedFollow) {
      el.btnBoxRecommendedFollow.addEventListener('click', () => {
        if (!recommendedCounterUid) return;
        const rec = state.collection.find((c) => c.uid === recommendedCounterUid);
        if (!rec) return;
        state.boxSelectedUid = rec.uid;
        if (state.buddyUid !== rec.uid) {
          setBuddyUid(rec.uid);
          SFX.buddyCheer();
          showToast(`${rec.species.name} selected to counter Team Rocket!`, 2000);
        } else {
          renderBoxModal();
        }
      });
    }

    el.btnShowcaseFollow.addEventListener('click', () => {
      const uid = el.btnShowcaseFollow.dataset.targetUid;
      const rec = state.collection.find((c) => c.uid === uid);
      if (rec) toggleBuddy(rec);
    });

    if (el.btnShowcaseFavorite) {
      el.btnShowcaseFavorite.addEventListener('click', () => {
        const uid = el.btnShowcaseFavorite.dataset.targetUid;
        const rec = state.collection.find((c) => c.uid === uid);
        if (rec) toggleFavorite(rec);
      });
    }

    if (el.btnUseBottlecap) {
      el.btnUseBottlecap.addEventListener('click', () => {
        const uid = el.btnUseBottlecap.dataset.targetUid;
        const idx = state.collection.findIndex((c) => c.uid === uid);
        if (idx < 0) return;
        const res = applyBottleCapPure(state.collection[idx], state.shopState);
        if (!res.ok) return;
        state.collection[idx] = res.record;
        state.shopState = res.shopState;
        saveCollection(state.collection);
        saveShopState(state.shopState);
        if (state.buddyUid === res.record.uid) {
          engine.setBuddyFollower(res.record);
        }
        SFX.catchFanfare(res.record.stars);
        showToast(`${res.record.species.name} upgraded to ${res.record.stars}★!`, 2200);
        renderOverworldHud();
        renderBoxModal();
      });
    }

    if (el.btnUsePurify) {
      el.btnUsePurify.addEventListener('click', () => {
        const uid = el.btnUsePurify.dataset.targetUid;
        const idx = state.collection.findIndex((c) => c.uid === uid);
        if (idx < 0) return;
        const res = purifyDarkPokemonPure(state.collection[idx], state.shopState);
        if (!res.ok) return;
        state.collection[idx] = res.record;
        state.shopState = res.shopState;
        saveCollection(state.collection);
        saveShopState(state.shopState);
        if (state.buddyUid === res.record.uid) {
          engine.setBuddyFollower(res.record);
        }
        SFX.catchFanfare(res.record.stars);
        showToast(`${res.record.species.name} became a Light Pokémon!`, 2400);
        renderOverworldHud();
        renderBoxModal();
      });
    }

    el.boxFilterTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      state.boxFilter = btn.getAttribute('data-filter') || 'all';
      renderBoxModal();
    });

    el.boxGrid.addEventListener('click', (e) => {
      const favBtn = e.target.closest('[data-favorite-uid]');
      if (favBtn) {
        const uid = favBtn.getAttribute('data-favorite-uid');
        const rec = state.collection.find((c) => c.uid === uid);
        if (rec) {
          state.boxSelectedUid = rec.uid;
          toggleFavorite(rec);
        }
        return;
      }
      const followBtn = e.target.closest('[data-follow-uid]');
      if (followBtn) {
        const uid = followBtn.getAttribute('data-follow-uid');
        const rec = state.collection.find((c) => c.uid === uid);
        if (rec) {
          state.boxSelectedUid = rec.uid;
          toggleBuddy(rec);
        }
        return;
      }
      const selectBtn = e.target.closest('[data-select-uid]');
      if (selectBtn) {
        state.boxSelectedUid = selectBtn.getAttribute('data-select-uid');
        renderBoxModal();
      }
    });

    if (el.showcaseEvolveActions) {
      el.showcaseEvolveActions.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-evolve-target]');
        if (!btn) return;
        const uid = btn.getAttribute('data-evolve-uid');
        const targetId = btn.getAttribute('data-evolve-target');
        const rec = state.collection.find((c) => c.uid === uid);
        const target = POKEMON_SPECIES.find((s) => s.id === targetId);
        if (rec && target && normalizePokemonLevel(rec.level) >= MAX_POKEMON_LEVEL) {
          openEvolutionConfirmModal(rec, target);
        }
      });
    }

    if (el.btnEvolveCancel) {
      el.btnEvolveCancel.addEventListener('click', () => {
        closeEvolutionConfirmModal();
      });
    }

    if (el.btnEvolveConfirm) {
      el.btnEvolveConfirm.addEventListener('click', () => {
        const pending = state.pendingEvolution;
        if (!pending) return;
        const rec = state.collection.find((c) => c.uid === pending.recordUid);
        const target = pending.targetSpecies;
        closeEvolutionConfirmModal();
        if (!rec || !target) return;
        openEvolutionCutsceneModal(rec, target);
      });
    }

    if (el.btnEvolveCutsceneDone) {
      el.btnEvolveCutsceneDone.addEventListener('click', () => {
        closeEvolutionCutsceneModal();
      });
    }

    if (el.btnMegaCatch) {
      el.btnMegaCatch.addEventListener('click', () => {
        const entry = state.megaEncounter;
        closeMegaEncounterModal();
        if (entry) {
          engine.confirmMegaEncounter(entry);
        }
      });
    }

    if (el.btnMegaDismiss) {
      el.btnMegaDismiss.addEventListener('click', () => {
        closeMegaEncounterModal();
      });
    }

    // PWA install & offline experience
    let deferredInstallPrompt = null;
    const standaloneMedia = window.matchMedia
      ? window.matchMedia('(display-mode: standalone)')
      : null;
    const fullscreenMedia = window.matchMedia
      ? window.matchMedia('(display-mode: fullscreen)')
      : null;

    function isAppStandalone() {
      return (
        Boolean(standaloneMedia && standaloneMedia.matches) ||
        Boolean(fullscreenMedia && fullscreenMedia.matches) ||
        window.navigator.standalone === true
      );
    }

    function isIOSDevice() {
      const ua = (window.navigator && window.navigator.userAgent || '').toLowerCase();
      return /iphone|ipad|ipod/.test(ua);
    }

    function syncPwaInstallUi() {
      if (!el.btnInstallApp) return;
      const uiState = resolvePwaInstallUiState({
        isStandalone: isAppStandalone(),
        hasDeferredPrompt: Boolean(deferredInstallPrompt),
        isIOS: isIOSDevice(),
      });
      el.btnInstallApp.classList.toggle('hidden', !uiState.visible);
      if (uiState.visible && el.btnInstallLabel) {
        el.btnInstallLabel.textContent = uiState.label;
      }
    }

    function syncOfflineUi() {
      if (!el.offlineBanner) return;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      el.offlineBanner.classList.toggle('hidden', !offline);
    }

    function handleBeforeInstallPrompt(e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      syncPwaInstallUi();
    }

    function handleAppInstalled() {
      deferredInstallPrompt = null;
      syncPwaInstallUi();
      showToast('Pokémon Park 3D installed!', 2400);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', syncOfflineUi);
    window.addEventListener('offline', syncOfflineUi);
    if (standaloneMedia && typeof standaloneMedia.addEventListener === 'function') {
      standaloneMedia.addEventListener('change', syncPwaInstallUi);
    }
    if (fullscreenMedia && typeof fullscreenMedia.addEventListener === 'function') {
      fullscreenMedia.addEventListener('change', syncPwaInstallUi);
    }

    if (el.btnInstallApp) {
      el.btnInstallApp.addEventListener('click', async () => {
        if (deferredInstallPrompt) {
          await deferredInstallPrompt.prompt();
          try {
            const choice = await deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
              deferredInstallPrompt = null;
            }
          } catch {
            deferredInstallPrompt = null;
          }
          syncPwaInstallUi();
          return;
        }
        if (isIOSDevice() && el.iosInstallModal) {
          el.iosInstallModal.classList.remove('hidden');
        }
      });
    }

    function isAndroidDevice() {
      const ua = (window.navigator && window.navigator.userAgent || '').toLowerCase();
      return /android/.test(ua);
    }

    function isPwaLaunchContext() {
      return (
        isAppStandalone() ||
        Boolean(window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) ||
        (typeof document.referrer === 'string' && document.referrer.startsWith('android-app://'))
      );
    }

    let lastFullscreenAttemptMs = 0;
    function tryEnterAndroidImmersiveFullscreen() {
      const target = document.documentElement;
      if (!target) return;
      const isFullscreenActive = Boolean(
        document.fullscreenElement || document.webkitFullscreenElement
      );
      const hasFullscreenApi =
        typeof target.requestFullscreen === 'function' ||
        typeof target.webkitRequestFullscreen === 'function';
      const userActivationActive =
        window.navigator && window.navigator.userActivation
          ? window.navigator.userActivation.isActive
          : true;

      const allowed = typeof shouldRequestAndroidImmersiveFullscreenPure === 'function'
        ? shouldRequestAndroidImmersiveFullscreenPure({
            isAndroid: isAndroidDevice(),
            isPwaSession: isPwaLaunchContext(),
            isFullscreenActive,
            hasFullscreenApi,
            userActivationActive,
          })
        : isAndroidDevice() && isPwaLaunchContext() && !isFullscreenActive && hasFullscreenApi && userActivationActive;

      if (!allowed) return;
      const now = Date.now();
      if (now - lastFullscreenAttemptMs < 500) return;
      lastFullscreenAttemptMs = now;

      if (typeof target.requestFullscreen === 'function') {
        try {
          const p = target.requestFullscreen({ navigationUI: 'hide' });
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              try {
                const p2 = target.requestFullscreen();
                if (p2 && typeof p2.catch === 'function') {
                  p2.catch(() => {
                    lastFullscreenAttemptMs = 0;
                  });
                }
              } catch {
                lastFullscreenAttemptMs = 0;
              }
            });
          }
        } catch {
          try {
            const p2 = target.requestFullscreen();
            if (p2 && typeof p2.catch === 'function') {
              p2.catch(() => {
                lastFullscreenAttemptMs = 0;
              });
            }
          } catch {
            lastFullscreenAttemptMs = 0;
          }
        }
      } else if (typeof target.webkitRequestFullscreen === 'function') {
        try {
          target.webkitRequestFullscreen();
        } catch {}
      }
    }

    function handleFullscreenChange() {
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 120);
      syncPwaInstallUi();
    }

    document.addEventListener('pointerup', tryEnterAndroidImmersiveFullscreen, { capture: true, passive: true });
    document.addEventListener('touchend', tryEnterAndroidImmersiveFullscreen, { capture: true, passive: true });
    document.addEventListener('click', tryEnterAndroidImmersiveFullscreen, { capture: true, passive: true });
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        const hadController = Boolean(navigator.serviceWorker.controller);
        let refreshedForSw = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (hadController && !refreshedForSw) {
            refreshedForSw = true;
            window.location.reload();
          }
        });
        navigator.serviceWorker
          .register('./sw.js', { scope: './', updateViaCache: 'none' })
          .then((reg) => {
            reg.update().catch(() => {});
          })
          .catch((err) => {
            console.warn('Service worker registration failed:', err);
          });
      });
    }

    if (el.btnIosInstallClose && el.iosInstallModal) {
      el.btnIosInstallClose.addEventListener('click', () => {
        el.iosInstallModal.classList.add('hidden');
      });
    }

    syncPwaInstallUi();
    syncOfflineUi();

    // Initial render
    renderOverworldHud();
    syncBodyState();

    function flushAllPersistence() {
      saveBallState(engine.getBallState());
      saveBerryState(engine.getBerryState());
      saveWorldState(engine.getWorldSnapshot());
    }

    function handleVisibilitySave() {
      if (document.visibilityState === 'hidden') {
        flushAllPersistence();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilitySave);
    window.addEventListener('pagehide', flushAllPersistence);

    window.addEventListener('beforeunload', () => {
      flushAllPersistence();
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', syncOfflineUi);
      window.removeEventListener('offline', syncOfflineUi);
      window.removeEventListener('pagehide', flushAllPersistence);
      document.removeEventListener('visibilitychange', handleVisibilitySave);
      if (revealStage) revealStage.destroy();
      if (boxStage) boxStage.destroy();
      if (megaStage) megaStage.destroy();
      if (evolveStage) evolveStage.destroy();
      if (evolveCutsceneTimer !== null) clearTimeout(evolveCutsceneTimer);
      engine.destroy();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})(window);

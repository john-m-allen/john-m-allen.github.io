import test from 'node:test';
import assert from 'node:assert/strict';
import './species.js';
import './rules.js';

const {
  BALL_CONFIG,
  BERRY_CONFIG,
  BALLOON_INTERVAL_SEC,
  BALLOON_CLICK_WINDOW_SEC,
  RAID_INTERVAL_SEC,
  RAID_SPAWN_WINDOW_SEC,
  BERRY_AUTO_SPAWN_SEC,
  MAX_BERRIES_ON_MAP,
  MAX_POKEMON_LEVEL,
  MAX_WILD_ON_MAP,
  LEGENDARY_BATTLE_BONUS,
  LEGENDARY_SPAWN_WEIGHT_DIVISOR,
  createInitialBallState,
  createInitialBerryState,
  tickBallRespawnsPure,
  computeEffectiveCatchRate,
  darkenHexColor,
  getTypeColor,
  formatTypeName,
  getTypeAdvantageSummary,
  normalizePokemonLevel,
  isLegendarySpeciesPure,
  getWildSpeciesSpawnWeightPure,
  isSupremePokemon,
  formatLevelUpPrompt,
  formatEvolutionConfirmText,
  getEvolutionOptionsPure,
  pickWeightedWildSpecies,
  pickWildSpeciesForType,
  rollMegaEncounter,
  getRocketBattleBonus,
  rollRandomBerryKey,
  resolveActiveBallSelection,
  resolvePwaInstallUiState,
  shouldRequestAndroidImmersiveFullscreenPure,
  resolveRocketBattleOutcome,
  advancePersistedWorldState,
  rollStarRating,
  formatStars,
  getStarLabel,
  shouldShowFourStarAura,
  computeSwipeThrowParamsPure,
  computeBuddyFollowStep,
  getSpeciesOverworldScale,
  getBuddyScaleMultiplierPure,
  getSpeciesShowcaseScale,
  computeGlbNormalizeTarget,
  computeBattleFramingPure,
  SPECIES_DEX_MAP,
  SHINY_GLB_DEX_SET,
  MEGA_GLB_MAP,
  getPokemonGlbSpec,
  computeGlbFitTransformPure,
  pickBestGlbAnimationClipName,
  clipNeedsPingPongLoopPure,
  classifyProceduralMotionStylePure,
  hasTrueWingsPure,
  classifyGlbBoneRolePure,
  isPointOpenInPark,
  POKEMON_TYPES,
  SHOP_CONFIG,
  createInitialShopState,
  buyShopItemPure,
  applyBottleCapPure,
  purifyDarkPokemonPure,
  consumeIncenseSpawnPure,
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
  BATTLE_DURATION_SEC,
  RAID_COIN_REWARD,
  RAID_DISCLAIMER_TEXT,
  RAID_OVERWORLD_SIZE_MULT,
  computeOverworldRaidBossScaleSpecPure,
  classifyRaidMatchupPure,
  computeRaidWinChancePure,
  determineRaidBattleDurationPure,
  resolveRaidBattleOutcomePure,
  applyRaidLevelUpsPure,
  prepareRaidSelectionOpenPure,
  rollRaidRewardEncounterPure,
} = globalThis.ParkRules;
const POKEMON_SPECIES = globalThis.POKEMON_SPECIES;

test('rollStarRating covers all weighted tiers deterministically', () => {
  assert.equal(rollStarRating(() => 0.1), 0);
  assert.equal(rollStarRating(() => 0.4), 1);
  assert.equal(rollStarRating(() => 0.7), 2);
  assert.equal(rollStarRating(() => 0.9), 3);
  assert.equal(rollStarRating(() => 0.99), 4);
  assert.equal(formatStars(4), '★★★★');
  assert.equal(formatStars(0), '☆☆☆☆');
  assert.equal(getStarLabel(4), '4★ Perfect!');
});

test('shouldShowFourStarAura hides 4-star aura during catching mini-game and buddy following', () => {
  assert.equal(shouldShowFourStarAura(4, 'catch'), false);
  assert.equal(shouldShowFourStarAura(4, 'buddy'), false);
  assert.equal(shouldShowFourStarAura(4, 'overworld'), false);
  assert.equal(shouldShowFourStarAura(4, 'reveal'), true);
  assert.equal(shouldShowFourStarAura(4, 'box'), true);
  assert.equal(shouldShowFourStarAura(3, 'reveal'), false);
  assert.equal(shouldShowFourStarAura(3, 'box'), false);
});

test('tickBallRespawnsPure replenishes balls over time and caps at maxCount', () => {
  const state = createInitialBallState();
  state.counts.poke = 8;
  state.timers.poke = 0;

  const changed1 = tickBallRespawnsPure(state, BALL_CONFIG.poke.respawnSec);
  assert.equal(changed1, true);
  assert.equal(state.counts.poke, 9);

  const changed2 = tickBallRespawnsPure(state, BALL_CONFIG.poke.respawnSec * 3);
  assert.equal(changed2, true);
  assert.equal(state.counts.poke, BALL_CONFIG.poke.maxCount);
  assert.equal(state.timers.poke, 0);
});

test('resolveActiveBallSelection hides depleted balls and falls back to available stock', () => {
  const state = createInitialBallState();
  assert.equal(resolveActiveBallSelection(state), 'poke');

  state.counts.poke = 0;
  assert.equal(resolveActiveBallSelection(state), 'great');

  state.counts.great = 0;
  state.counts.ultra = 0;
  state.selected = 'ultra';
  assert.equal(resolveActiveBallSelection(state), 'master');

  state.counts.master = 0;
  assert.equal(resolveActiveBallSelection(state), null);
});

test('resolvePwaInstallUiState returns visibility and label for each platform state', () => {
  assert.deepEqual(
    resolvePwaInstallUiState({ isStandalone: true, hasDeferredPrompt: true, isIOS: true }),
    { visible: false, label: '' }
  );
  assert.deepEqual(
    resolvePwaInstallUiState({ isStandalone: false, hasDeferredPrompt: true, isIOS: false }),
    { visible: true, label: 'Install App' }
  );
  assert.deepEqual(
    resolvePwaInstallUiState({ isStandalone: false, hasDeferredPrompt: false, isIOS: true }),
    { visible: true, label: 'Install App' }
  );
  assert.deepEqual(
    resolvePwaInstallUiState({ isStandalone: false, hasDeferredPrompt: false, isIOS: false }),
    { visible: false, label: '' }
  );
});

test('computeSwipeThrowParamsPure follows swipe trajectory with generous toddler-friendly hitbox', () => {
  // Straight center swipe on mobile
  const hit = computeSwipeThrowParamsPure({
    startX: 195,
    startY: 600,
    endX: 195,
    endY: 390,
    curveAccumX: 0,
    samples: [
      { x: 195, y: 600, t: 0 },
      { x: 195, y: 390, t: 100 },
    ],
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(hit.willHit, true);

  // Diagonal swipe starting bottom-left and aimed straight into the center Pokémon
  const diagonalAimHit = computeSwipeThrowParamsPure({
    startX: 480,
    startY: 680,
    endX: 720,
    endY: 420,
    curveAccumX: 0,
    samples: [
      { x: 480, y: 680, t: 0 },
      { x: 600, y: 550, t: 70 },
      { x: 720, y: 420, t: 140 },
    ],
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(diagonalAimHit.willHit, true);

  // Slightly wobbly toddler swipe (gentle upward push, ~70px off-center) still lands
  const toddlerWobbleHit = computeSwipeThrowParamsPure({
    startX: 195,
    startY: 660,
    endX: 255,
    endY: 500,
    curveAccumX: 15,
    samples: [
      { x: 195, y: 660, t: 0 },
      { x: 225, y: 580, t: 90 },
      { x: 255, y: 500, t: 180 },
    ],
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(toddlerWobbleHit.willHit, true);

  // Tiny short nudge clearly drops short
  const shortMiss = computeSwipeThrowParamsPure({
    startX: 195,
    startY: 600,
    endX: 195,
    endY: 540,
    curveAccumX: 0,
    samples: [
      { x: 195, y: 600, t: 0 },
      { x: 195, y: 540, t: 100 },
    ],
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(shortMiss.willHit, false);

  // Wildly off-target sideways swipe clearly misses
  const wideMiss = computeSwipeThrowParamsPure({
    startX: 200,
    startY: 600,
    endX: 380,
    endY: 390,
    curveAccumX: 120,
    samples: [
      { x: 200, y: 600, t: 0 },
      { x: 380, y: 390, t: 100 },
    ],
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(wideMiss.willHit, false);

  // Excessive sky-high fast flick overshoots
  const overshootMiss = computeSwipeThrowParamsPure({
    startX: 720,
    startY: 750,
    endX: 720,
    endY: 330,
    curveAccumX: 0,
    samples: [
      { x: 720, y: 750, t: 0 },
      { x: 720, y: 540, t: 40 },
      { x: 720, y: 330, t: 80 },
    ],
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(overshootMiss.willHit, false);
});

test('computeBuddyFollowStep moves buddy toward trainer and respects obstacles & separation', () => {
  const obstacles = [{ x: 0, z: 0, r: 2.0 }];
  const step1 = computeBuddyFollowStep({
    buddyX: -6,
    buddyZ: 4,
    buddyHeading: 0,
    buddyRadius: 0.72,
    playerX: 0,
    playerZ: 4,
    playerHeading: 0,
    obstacles,
    dt: 0.1,
  });
  assert.equal(step1.isMoving, true);
  assert.ok(step1.x > -6, 'buddy moves right toward trainer');

  const stepObs = computeBuddyFollowStep({
    buddyX: 0.5,
    buddyZ: 0.5,
    buddyHeading: 0,
    buddyRadius: 0.72,
    playerX: 4,
    playerZ: 4,
    playerHeading: 0,
    obstacles,
    dt: 0.05,
  });
  assert.ok(Math.hypot(stepObs.x, stepObs.z) >= 2.0 + 0.72, 'buddy stays outside obstacle');
});

test('isPointOpenInPark rejects obstacles and outer boundary', () => {
  const obs = [{ x: -8, z: -7, r: 3.5 }];
  assert.equal(isPointOpenInPark(-8, -7, obs), false);
  assert.equal(isPointOpenInPark(20, 0, obs), false);
  assert.equal(isPointOpenInPark(2, 2, obs), true);
});

test('berries configure 5/10/15/20% catch boosts, start empty in pouch, and roll by map weights', () => {
  assert.equal(BERRY_CONFIG.oran.bonus, 0.05);
  assert.equal(BERRY_CONFIG.razz.bonus, 0.10);
  assert.equal(BERRY_CONFIG.pinap.bonus, 0.15);
  assert.equal(BERRY_CONFIG.golden.bonus, 0.20);

  const bState = createInitialBerryState();
  assert.deepEqual(bState.counts, { oran: 0, razz: 0, pinap: 0, golden: 0 });
  assert.equal(bState.timers, undefined);

  assert.equal(rollRandomBerryKey(() => 0.1), 'oran');
  assert.equal(rollRandomBerryKey(() => 0.5), 'razz');
  assert.equal(rollRandomBerryKey(() => 0.8), 'pinap');
  assert.equal(rollRandomBerryKey(() => 0.99), 'golden');

  assert.ok(Math.abs(computeEffectiveCatchRate(0.25, 0.20) - 0.45) < 1e-9);
  assert.equal(computeEffectiveCatchRate(0.95, 0.20), 1);

  assert.equal(BALLOON_CLICK_WINDOW_SEC, 30);
  assert.equal(getTypeColor('water'), '#3b82f6');
  assert.equal(getTypeColor('fire'), '#ef4444');
});

test('tablet hitbox scaling allows phone-length swipes on tablets and master balls always hit', () => {
  // Phone-effort 200px upward swipe on an iPad / tablet viewport (820x1180) with slight horizontal offset
  const tabletSwipe = computeSwipeThrowParamsPure({
    startX: 410,
    startY: 920,
    endX: 500,
    endY: 720,
    curveAccumX: 18,
    samples: [
      { x: 410, y: 920, t: 0 },
      { x: 455, y: 820, t: 80 },
      { x: 500, y: 720, t: 160 },
    ],
    viewportWidth: 820,
    viewportHeight: 1180,
    ballKey: 'poke',
  });
  assert.equal(tabletSwipe.willHit, true);

  // Bad short & wildly off-target sideways swipe still hits when using a Master Ball
  const badMasterSwipe = computeSwipeThrowParamsPure({
    startX: 200,
    startY: 700,
    endX: 390,
    endY: 665,
    curveAccumX: 140,
    samples: [
      { x: 200, y: 700, t: 0 },
      { x: 390, y: 665, t: 120 },
    ],
    viewportWidth: 820,
    viewportHeight: 1180,
    ballKey: 'master',
  });
  assert.equal(badMasterSwipe.willHit, true);
});

test('darkenHexColor darkens hex colors by 30% for Dark Pokemon', () => {
  assert.equal(darkenHexColor('#ffffff', 0.3), '#b3b3b3');
  assert.equal(darkenHexColor('#6496c8', 0.3), '#46698c');
});

test('resolveRocketBattleOutcome enforces type advantage and 70% win rate when neutral', () => {
  const adv = resolveRocketBattleOutcome(['water'], ['fire'], () => 0.99);
  assert.equal(adv.playerWon, true);
  assert.equal(adv.reason, 'type-advantage');

  const disadv = resolveRocketBattleOutcome(['grass'], ['fire'], () => 0.01);
  assert.equal(disadv.playerWon, false);
  assert.equal(disadv.reason, 'type-disadvantage');

  let wins = 0;
  for (let i = 0; i < 100; i++) {
    const res = resolveRocketBattleOutcome(['normal'], ['normal'], () => (i + 0.5) / 100);
    if (res.playerWon) wins++;
  }
  assert.equal(wins, 70);
});

test('dark pokemon (+5%) and star ratings (+1/2/3/5%) boost Rocket battle win rates including losing matchups', () => {
  assert.equal(getRocketBattleBonus({ isDark: false, stars: 0 }).totalBonus, 0);
  assert.equal(getRocketBattleBonus({ isDark: true, stars: 0 }).totalBonus, 0.05);
  assert.equal(getRocketBattleBonus({ isDark: false, stars: 1 }).totalBonus, 0.01);
  assert.equal(getRocketBattleBonus({ isDark: false, stars: 2 }).totalBonus, 0.02);
  assert.equal(getRocketBattleBonus({ isDark: false, stars: 3 }).totalBonus, 0.03);
  assert.equal(getRocketBattleBonus({ isDark: false, stars: 4 }).totalBonus, 0.05);
  assert.equal(getRocketBattleBonus({ isDark: true, stars: 4 }).totalBonus, 0.10);

  // Dark 4* Pokémon in a losing matchup (Grass vs Fire) has 10% (1/10) chance to win
  const losingLowRoll = resolveRocketBattleOutcome(['grass'], ['fire'], () => 0.09, {
    isDark: true,
    stars: 4,
  });
  assert.equal(losingLowRoll.reason, 'type-disadvantage');
  assert.equal(losingLowRoll.winChance, 0.10);
  assert.equal(losingLowRoll.playerWon, true);

  const losingHighRoll = resolveRocketBattleOutcome(['grass'], ['fire'], () => 0.10, {
    isDark: true,
    stars: 4,
  });
  assert.equal(losingHighRoll.playerWon, false);

  // Neutral matchup gets boosted too (70% + 5% + 3% = 78%)
  const neutralBoost = resolveRocketBattleOutcome(['normal'], ['normal'], () => 0.77, {
    isDark: true,
    stars: 3,
  });
  assert.equal(neutralBoost.winChance, 0.78);
  assert.equal(neutralBoost.playerWon, true);
});

test('getTypeAdvantageSummary and computeBattleFramingPure report Box advantages and non-clipped Android phone framing', () => {
  const waterInfo = getTypeAdvantageSummary(['water']);
  assert.equal(formatTypeName('water'), 'Water');
  assert.equal(waterInfo.strongAgainst.includes('fire'), true);
  assert.equal(waterInfo.strongAgainst.includes('rock'), true);
  assert.match(waterInfo.description, /Strong vs .*Fire/);

  const normalInfo = getTypeAdvantageSummary(['normal']);
  assert.equal(normalInfo.strongAgainst.length, 0);
  assert.match(normalInfo.description, /neutral/i);

  // Android portrait screens (360x780, 390x844, 412x915) keep both fighters inside horizontal frustum
  for (const [w, h] of [
    [360, 780],
    [390, 844],
    [412, 915],
  ]) {
    const f = computeBattleFramingPure(w, h);
    assert.equal(f.isPortrait, true);
    assert.ok(f.baseScale < 0.8, 'shrinks models for narrow portrait battle');
    assert.ok(
      f.fighterOffsetX + f.targetSpanLimit * 0.5 < f.halfHorizontalSpan,
      `fighters stay unclipped on ${w}x${h}`
    );
  }
});

test('advancePersistedWorldState preserves spawns and map berries across reload and advances elapsed time', () => {
  const fakeSpecies = [
    { id: 'pikachu', name: 'Pikachu' },
    { id: 'bulbasaur', name: 'Bulbasaur' },
  ];
  const saved = {
    savedAt: 100000,
    autoSpawnTimer: 10,
    berrySpawnTimer: 5,
    balloonTimer: 20,
    wildSpawns: [
      { id: 'p1', speciesId: 'pikachu', ageSec: 15, x: 2, z: 3, heading: 0.5 },
      { id: 'p2', speciesId: 'bulbasaur', ageSec: 110, x: -2, z: 1, heading: 1.0 },
    ],
    berrySpawns: [
      { id: 'b1', berryKey: 'oran', ageSec: 10, x: 1, z: 2 },
      { id: 'b2', berryKey: 'golden', ageSec: 115, x: -1, z: -2 },
    ],
  };

  // Force reload 2 seconds later: keeps both spawns and both berries without generating new ones
  const shortReload = advancePersistedWorldState(saved, 102000, fakeSpecies, () => 0.4);
  assert.equal(shortReload.wildSpawns.length, 2);
  assert.equal(shortReload.wildSpawns[0].id, 'p1');
  assert.equal(shortReload.wildSpawns[1].id, 'p2');
  assert.equal(shortReload.berrySpawns.length, 2);
  assert.equal(shortReload.berrySpawns[0].id, 'b1');
  assert.equal(shortReload.balloonDue, false);

  // Return 30s later: p2 and b2 (>=120s) despawn; autoSpawnTimer & berrySpawnTimer generate new spawns
  const mediumReturn = advancePersistedWorldState(saved, 130000, fakeSpecies, () => 0.4);
  assert.equal(mediumReturn.wildSpawns.some((w) => w.id === 'p1'), true);
  assert.equal(mediumReturn.wildSpawns.some((w) => w.id === 'p2'), false);
  assert.equal(mediumReturn.wildSpawns.length, 2);
  assert.ok(mediumReturn.wildSpawns.length <= MAX_WILD_ON_MAP);
  assert.equal(mediumReturn.berrySpawns.some((b) => b.id === 'b1'), true);
  assert.equal(mediumReturn.berrySpawns.some((b) => b.id === 'b2'), false);
  assert.ok(mediumReturn.berrySpawns.length >= 2);
  assert.ok(mediumReturn.berrySpawns.length <= MAX_BERRIES_ON_MAP);
  assert.ok(mediumReturn.berrySpawnTimer < BERRY_AUTO_SPAWN_SEC);

  // Return after balloon interval (100s+ later -> 20 + 100 = 120s): balloonDue is true
  const balloonReturn = advancePersistedWorldState(
    saved,
    100000 + BALLOON_INTERVAL_SEC * 1000,
    fakeSpecies,
    () => 0.4
  );
  assert.equal(balloonReturn.balloonDue, true);
});

test('expanded 202 species pool (181 wild + 21 Mega, 150 shiny GLBs) maps to GLB URLs & normalizes bounds', () => {
  assert.equal(Object.keys(SPECIES_DEX_MAP).length, 181);
  assert.equal(SHINY_GLB_DEX_SET.size, 150);
  assert.equal(Object.keys(MEGA_GLB_MAP).length, 21);
  assert.equal(POKEMON_SPECIES.length, 202);

  const sqReg = getPokemonGlbSpec('squirtle', false);
  assert.equal(sqReg.dex, 7);
  assert.match(sqReg.url, /\/regular\/7\.glb$/);
  assert.equal(sqReg.isDedicatedShiny, false);
  assert.equal(sqReg.needsShinyTint, false);

  const sqShiny = getPokemonGlbSpec('squirtle', true);
  assert.match(sqShiny.url, /\/shiny\/7\.glb$/);
  assert.equal(sqShiny.isDedicatedShiny, true);
  assert.equal(sqShiny.needsShinyTint, false);

  // Mega Rayquaza (384) maps to mega / megaShiny folders
  const mRayReg = getPokemonGlbSpec('mega-rayquaza', false);
  assert.equal(mRayReg.dex, 384);
  assert.equal(mRayReg.isMega, true);
  assert.match(mRayReg.url, /\/mega\/384\.glb$/);

  const mRayShiny = getPokemonGlbSpec('mega-rayquaza', true);
  assert.equal(mRayShiny.isDedicatedShiny, true);
  assert.match(mRayShiny.url, /\/megaShiny\/384\.glb$/);

  // Mega Garchomp Z & Mega Raichu X/Y
  assert.match(getPokemonGlbSpec('mega-garchomp-z', true).url, /\/sza\/445\.glb$/);
  assert.match(getPokemonGlbSpec('mega-raichu-x', true).url, /\/sx\/26\.glb$/);
  assert.match(getPokemonGlbSpec('mega-raichu-y', false).url, /\/y\/26\.glb$/);

  // Gengar (94) has no dedicated shiny GLB in repo -> uses regular + shiny tint fallback
  const gengarShiny = getPokemonGlbSpec('gengar', true);
  assert.equal(gengarShiny.dex, 94);
  assert.match(gengarShiny.url, /\/regular\/94\.glb$/);
  assert.equal(gengarShiny.isDedicatedShiny, false);
  assert.equal(gengarShiny.needsShinyTint, true);

  assert.equal(getPokemonGlbSpec('unknown-mon', false), null);

  // Oversized uncentered bounding box (like Snorlax 143) normalizes onto ground (y=0) and centered (0,0)
  const fit = computeGlbFitTransformPure(
    { x: -10, y: -5, z: -8 },
    { x: 14, y: 25, z: 8 },
    1.5,
    1.8
  );
  assert.ok(Math.abs(fit.scale - 0.05) < 1e-6);
  assert.ok(Math.abs(fit.offsetX - -0.1) < 1e-6);
  assert.ok(Math.abs(fit.offsetY - 0.25) < 1e-6);
  assert.ok(Math.abs(fit.offsetZ - 0) < 1e-6);

  // Wide winged Pokémon constrained by maxHorizontalSpan
  const wideFit = computeGlbFitTransformPure(
    { x: -5, y: 0, z: -1 },
    { x: 5, y: 2, z: 1 },
    1.5,
    1.8
  );
  assert.ok(Math.abs(wideFit.scale - 0.18) < 1e-6);

  assert.equal(pickBestGlbAnimationClipName(['Chariard_dizzy', 'Impactrueno']), null);
  assert.equal(pickBestGlbAnimationClipName(['Attack_01', 'Idle_01']), 'Idle_01');
  assert.equal(pickBestGlbAnimationClipName(['Hover_loop']), 'Hover_loop');
});

test('unlimited berries, weighted wild spawns excluding Megas, and 1/20 Mega ambush (1/400 shiny)', () => {
  assert.equal(BERRY_CONFIG.oran.maxCount, Infinity);
  assert.equal(BERRY_CONFIG.golden.maxCount, Infinity);

  // Sample wild spawns never emit Megas and weight Original 50 higher than additions
  let origCount = 0;
  let newCount = 0;
  for (let i = 0; i < 400; i++) {
    const pick = pickWeightedWildSpecies(POKEMON_SPECIES, () => i / 400);
    assert.equal(Boolean(pick.isMega), false);
    if (pick.isOriginal50) origCount++;
    else newCount++;
  }
  assert.ok(origCount > 0 && newCount > 0);
  // 50 originals * weight 2 = 100; 131 non-originals * weight 1 = 131 -> ~43.3% original share
  assert.ok(origCount > 150, `original 50 boosted share (${origCount}/400)`);

  const ray = POKEMON_SPECIES.find((s) => s.id === 'rayquaza');
  assert.ok(ray && ray.megaIds.includes('mega-rayquaza'));
  assert.equal(rollMegaEncounter(ray, POKEMON_SPECIES, () => 0.05).isMegaEncounter, false);

  let seqCalls = 0;
  const shinyMega = rollMegaEncounter(ray, POKEMON_SPECIES, () => {
    seqCalls += 1;
    // 1st call < 0.05 (1/20 mega), 2nd call 0.0 (mega choice), 3rd call < 0.05 (1/20 shiny)
    if (seqCalls === 1) return 0.02;
    if (seqCalls === 2) return 0.0;
    return 0.01;
  });
  assert.equal(shinyMega.isMegaEncounter, true);
  assert.equal(shinyMega.megaSpecies.id, 'mega-rayquaza');
  assert.equal(shinyMega.isShiny, true);

  const nonMegaBase = POKEMON_SPECIES.find((s) => s.id === 'pikachu');
  assert.equal(rollMegaEncounter(nonMegaBase, POKEMON_SPECIES, () => 0.0).isMegaEncounter, false);
});

test('levels 1-10 boost Team Rocket (+1%/lvl, +10% Mega), unlock Lv.10 Evolutions, and tag Supreme Pokemon', () => {
  assert.equal(MAX_POKEMON_LEVEL, 10);
  assert.equal(normalizePokemonLevel(undefined), 1);
  assert.equal(normalizePokemonLevel(0), 1);
  assert.equal(normalizePokemonLevel(15), 10);

  assert.equal(
    formatLevelUpPrompt('Pikachu', 1, 2),
    'Pikachu has increased from level 1 to 2!'
  );
  assert.equal(
    formatEvolutionConfirmText('Raichu'),
    'this pokemon will evolve into Raichu and revert to level 1, are you sure you want to proceed'
  );

  // Level 10 (+10%) + Mega (+10%) + Dark (+5%) + 4* (+5%) = +30% combined bonus
  const maxBonus = getRocketBattleBonus({ isDark: true, stars: 4, level: 10, isMega: true });
  assert.equal(maxBonus.levelBonus, 0.1);
  assert.equal(maxBonus.megaBonus, 0.1);
  assert.equal(maxBonus.totalBonus, 0.3);

  const sq = POKEMON_SPECIES.find((s) => s.id === 'squirtle');
  assert.equal(getEvolutionOptionsPure(sq, 9, POKEMON_SPECIES).canEvolve, false);
  const sqLv10 = getEvolutionOptionsPure(sq, 10, POKEMON_SPECIES);
  assert.equal(sqLv10.canEvolve, true);
  assert.equal(sqLv10.evolveTargets[0].id, 'wartortle');

  const blastoise = POKEMON_SPECIES.find((s) => s.id === 'blastoise');
  const blastoiseLv10 = getEvolutionOptionsPure(blastoise, 10, POKEMON_SPECIES);
  assert.equal(blastoiseLv10.canEvolve, true);
  assert.equal(blastoiseLv10.megaTargets[0].id, 'mega-blastoise');

  const megaRay = POKEMON_SPECIES.find((s) => s.id === 'mega-rayquaza');
  assert.equal(
    isSupremePokemon({ species: megaRay, isDark: true, stars: 4, isShiny: true }),
    true
  );
  assert.equal(
    isSupremePokemon({ species: megaRay, isDark: false, stars: 4, isShiny: true }),
    false
  );
  assert.equal(
    isSupremePokemon({ species: rayFrom(POKEMON_SPECIES), isDark: true, stars: 4, isShiny: true }),
    false
  );
});

function rayFrom(list) {
  return list.find((s) => s.id === 'rayquaza');
}

test('true-scale overworld (1.5x/2x) vs showcase/catch (up to 5x) and unclipped portrait Rayquaza battle framing', () => {
  const ray = POKEMON_SPECIES.find((s) => s.id === 'rayquaza');
  const pikachu = POKEMON_SPECIES.find((s) => s.id === 'pikachu');
  const dragonite = POKEMON_SPECIES.find((s) => s.id === 'dragonite');

  assert.equal(getSpeciesShowcaseScale(ray), 5.0);
  assert.ok(getSpeciesShowcaseScale(pikachu) < 1.0);
  assert.ok(getSpeciesOverworldScale(dragonite) >= 1.5);
  assert.ok(getSpeciesOverworldScale(ray) >= 2.0);

  const rayOver = computeGlbNormalizeTarget(ray, 'overworld');
  const rayCatch = computeGlbNormalizeTarget(ray, 'catch');
  assert.ok(rayCatch.targetHeight > rayOver.targetHeight);
  assert.ok(rayCatch.maxHorizontalSpan >= rayCatch.targetHeight * 2);

  // Even a 5x giant inside a 390x844 mobile Rocket battle enlarges camera framing instead of clipping
  const giantFraming = computeBattleFramingPure(390, 844, 5.0);
  assert.ok(giantFraming.sizeRelief > 1.5);
  assert.ok(
    giantFraming.fighterOffsetX + giantFraming.targetSpanLimit * 0.5 < giantFraming.halfHorizontalSpan
  );
});

test('1-day offline absence recovers full 10 wild spawns, full Pokeballs, berries, and Rocket balloon', () => {
  const ballState = createInitialBallState();
  for (const k of Object.keys(ballState.counts)) {
    ballState.counts[k] = 0;
  }
  tickBallRespawnsPure(ballState, 86400);
  assert.deepEqual(ballState.counts, { poke: 10, great: 10, ultra: 10, master: 10 });

  const oneDayWorld = advancePersistedWorldState(
    {
      savedAt: 1000,
      autoSpawnTimer: 0,
      berrySpawnTimer: 0,
      balloonTimer: 0,
      wildSpawns: [],
      berrySpawns: [],
    },
    1000 + 86400 * 1000,
    POKEMON_SPECIES,
    () => 0.25
  );
  assert.equal(oneDayWorld.wildSpawns.length, MAX_WILD_ON_MAP);
  assert.equal(oneDayWorld.berrySpawns.length, MAX_BERRIES_ON_MAP);
  assert.equal(oneDayWorld.balloonDue, true);
  for (const w of oneDayWorld.wildSpawns) {
    const sp = POKEMON_SPECIES.find((s) => s.id === w.speciesId);
    assert.equal(Boolean(sp && sp.isMega), false);
  }
});

test('GLB clip selector accepts whole-body action clips, skips bad loops, and classifies procedural styles', () => {
  assert.equal(pickBestGlbAnimationClipName(['Chariard_dizzy', 'Impactrueno']), null);
  assert.equal(pickBestGlbAnimationClipName(['ArmatureAction']), 'ArmatureAction');
  assert.equal(pickBestGlbAnimationClipName(['Take 001']), 'Take 001');
  assert.equal(pickBestGlbAnimationClipName(['Animation']), 'Animation');
  assert.equal(pickBestGlbAnimationClipName(['Dancing']), 'Dancing');
  assert.equal(pickBestGlbAnimationClipName(['ba02_roar01']), 'ba02_roar01');
  // Moltres/Wigglytuff: exclude appearloop / sleeploop & collapsed faiyaa_10|bd_appear in favor of full-wingspan flap or taa clips
  assert.equal(
    pickBestGlbAnimationClipName(['PT_head|bd_appearloop|Base Layer', 'bd_appear']),
    'bd_appear'
  );
  assert.equal(
    pickBestGlbAnimationClipName(['faiyaa_10|bd_appear|Base Layer', 'PT_head|bd_appearloop|Base Layer']),
    null
  );
  assert.equal(
    pickBestGlbAnimationClipName(['bd_ev103_sleeploop', 'bd_ev103_taa']),
    'bd_ev103_taa'
  );

  assert.equal(clipNeedsPingPongLoopPure('bd_appear'), true);
  assert.equal(clipNeedsPingPongLoopPure('ba02_roar01'), true);
  assert.equal(clipNeedsPingPongLoopPure('bd_ev103_taa'), true);
  assert.equal(clipNeedsPingPongLoopPure('ArmatureAction'), false);
  assert.equal(clipNeedsPingPongLoopPure('Idle_01'), false);

  const findSp = (id) => POKEMON_SPECIES.find((s) => s.id === id);
  assert.equal(classifyProceduralMotionStylePure(findSp('ekans')), 'cobra');
  assert.equal(classifyProceduralMotionStylePure(findSp('arbok')), 'cobra');
  assert.equal(classifyProceduralMotionStylePure(findSp('caterpie')), 'caterpillar');
  assert.equal(classifyProceduralMotionStylePure(findSp('weedle')), 'caterpillar');
  assert.equal(classifyProceduralMotionStylePure(findSp('rayquaza')), 'skyserpent');
  assert.equal(classifyProceduralMotionStylePure(findSp('mega-rayquaza')), 'skyserpent');
  assert.equal(classifyProceduralMotionStylePure(findSp('zapdos')), 'flyer');
  assert.equal(classifyProceduralMotionStylePure(findSp('butterfree')), 'flyer');
  assert.equal(classifyProceduralMotionStylePure(findSp('noivern')), 'flyer');
  assert.equal(classifyProceduralMotionStylePure(findSp('arcanine')), 'quadruped');
  assert.equal(classifyProceduralMotionStylePure(findSp('absol')), 'quadruped');
  assert.equal(classifyProceduralMotionStylePure(findSp('ditto')), 'blob');
  assert.equal(classifyProceduralMotionStylePure(findSp('jigglypuff')), 'blob');
  assert.equal(classifyProceduralMotionStylePure(findSp('granbull')), 'biped');
  assert.equal(classifyProceduralMotionStylePure(findSp('machamp')), 'biped');
});

test('shop purchases (incense 25, bottle cap 50, orb 100, e4 pass 100), typed incense spawns, bottle cap & purification orb', () => {
  assert.equal(POKEMON_TYPES.length, 18);
  assert.equal(SHOP_CONFIG.incense.cost, 25);
  assert.equal(SHOP_CONFIG.bottleCap.cost, 50);
  assert.equal(SHOP_CONFIG.purificationOrb.cost, 100);
  assert.equal(SHOP_CONFIG.eliteFourPass.cost, 100);

  let shop = createInitialShopState();
  shop.coins = 300;

  // Buy Fire Incense (25 coins -> 10 spawns)
  const incRes = buyShopItemPure(shop, 'incense', 'fire');
  assert.equal(incRes.ok, true);
  shop = incRes.shopState;
  assert.equal(shop.coins, 275);
  assert.deepEqual(shop.activeIncense, { type: 'fire', remaining: 10 });

  // Buy Bottle Cap (50), Purification Orb (100), Elite Four Pass (100)
  shop = buyShopItemPure(shop, 'bottleCap').shopState;
  shop = buyShopItemPure(shop, 'purificationOrb').shopState;
  shop = buyShopItemPure(shop, 'eliteFourPass').shopState;
  assert.equal(shop.coins, 25);
  assert.equal(shop.bottleCaps, 1);
  assert.equal(shop.purificationOrbs, 1);
  assert.equal(shop.eliteFourPasses, 1);

  // Insufficient coins check for another orb (100 > 25)
  const failOrb = buyShopItemPure(shop, 'purificationOrb');
  assert.equal(failOrb.ok, false);
  assert.equal(failOrb.reason, 'insufficient-coins');

  // Consume all 10 Fire Incense spawns and verify every spawn has Fire type
  for (let i = 0; i < 10; i++) {
    const pick = consumeIncenseSpawnPure(shop, POKEMON_SPECIES, () => ((i * 0.17) % 1));
    assert.equal(pick.usedType, 'fire');
    assert.ok(pick.species.types.includes('fire'), `${pick.species.id} is fire type`);
    shop = pick.shopState;
  }
  assert.equal(shop.activeIncense, null);

  // Use Bottle Cap to raise stars 3 -> 4
  const megaRay = POKEMON_SPECIES.find((s) => s.id === 'mega-rayquaza');
  let rec = { uid: 'u1', species: megaRay, isDark: true, isLight: false, isShiny: true, stars: 3, level: 1 };
  const capRes = applyBottleCapPure(rec, shop);
  assert.equal(capRes.ok, true);
  rec = capRes.record;
  shop = capRes.shopState;
  assert.equal(rec.stars, 4);
  assert.equal(shop.bottleCaps, 0);

  // Purify Dark -> Light: grants same +5% battle boost and Supreme qualification
  const orbRes = purifyDarkPokemonPure(rec, shop);
  assert.equal(orbRes.ok, true);
  rec = orbRes.record;
  shop = orbRes.shopState;
  assert.equal(rec.isDark, false);
  assert.equal(rec.isLight, true);
  assert.equal(shop.purificationOrbs, 0);
  assert.equal(isSupremePokemon(rec), true);
  const lightBonus = getRocketBattleBonus({ isDark: false, isLight: true, stars: 4, level: 1, isMega: true });
  assert.equal(lightBonus.affinityBonus, 0.05);
  assert.equal(lightBonus.darkBonus, 0.05);
});

test('iconic signature moves and dual-type secondary selection rule', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);

  assert.equal(getPokemonMovesPure(sp('charizard')).primary.name, 'Flamethrower');
  assert.equal(getPokemonMovesPure(sp('charizard')).secondary.name, 'Wing Attack');
  assert.equal(getPokemonMovesPure(sp('blastoise')).primary.name, 'Hydro Pump');
  assert.equal(getPokemonMovesPure(sp('venusaur')).primary.name, 'Vine Whip');
  assert.equal(getPokemonMovesPure(sp('articuno')).primary.name, 'Blizzard');

  // Charizard (fire/flying):
  // - vs Grass (primary Fire is 2x): uses Flamethrower
  assert.equal(selectBattleMovePure(sp('charizard'), ['grass']).name, 'Flamethrower');
  // - vs Fighting (primary Fire is 1x <= 1, secondary Flying is 2x > 1): uses Wing Attack
  const vsFighting = selectBattleMovePure(sp('charizard'), ['fighting']);
  assert.equal(vsFighting.name, 'Wing Attack');
  assert.equal(vsFighting.isSecondary, true);
  // - vs Water (primary Fire 0.5x, secondary Flying 1x <= 1): still uses primary Flamethrower
  assert.equal(selectBattleMovePure(sp('charizard'), ['water']).name, 'Flamethrower');
});

test('recommendRocketCounterPure ranks highest win rate, then non-Lv10, Mega-capable, and normal evo', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);
  // Vs Fire balloon: Water Pokémon beat Fire. Tie between:
  // A) Squirtle Lv 10 (no mega)
  // B) Blastoise Lv 5 (has Mega!)
  // C) Squirtle Lv 5 (normal evo only)
  // D) Feraligatr Lv 10 (has Mega but Lv 10)
  const box = [
    { uid: 'sq10', species: sp('squirtle'), stars: 0, level: 10, isDark: false, isLight: false },
    { uid: 'fer10', species: sp('feraligatr'), stars: 0, level: 10, isDark: false, isLight: false },
    { uid: 'sq5', species: sp('squirtle'), stars: 0, level: 5, isDark: false, isLight: false },
    { uid: 'bl5', species: sp('blastoise'), stars: 0, level: 5, isDark: false, isLight: false },
  ];

  // Make all have identical win rate if Blastoise wasn't higher; here let's align stars/level for exact winChance tie test:
  const tiedBox = [
    { uid: 'blas10', species: sp('blastoise'), stars: 0, level: 10, isDark: false, isLight: false },
    { uid: 'lapras5', species: sp('lapras'), stars: 3, level: 7, isDark: false, isLight: false }, // Lv 7 (7%) + 3* (3%) = 10% boost -> winChance 1.0 already capped!
    { uid: 'sq5', species: sp('squirtle'), stars: 0, level: 5, isDark: false, isLight: false },
    { uid: 'blas5', species: sp('blastoise'), stars: 0, level: 5, isDark: false, isLight: false },
  ];
  // Because base advantage vs Fire is already 1.0 winChance, all Water picks tie at winChance = 1.0!
  // Winner must be non-Lv10 + has Mega -> blas5!
  const best1 = recommendRocketCounterPure(tiedBox, ['fire']);
  assert.equal(best1.record.uid, 'blas5');

  // Remove blas5: remaining non-Lv10 are lapras5 (no evo/mega) and sq5 (normal evo squirtle->wartortle) -> sq5 wins!
  const best2 = recommendRocketCounterPure(
    tiedBox.filter((r) => r.uid !== 'blas5'),
    ['fire']
  );
  assert.equal(best2.record.uid, 'sq5');
  assert.ok(box.length === 4);
});

test('Elite Four reward rolls guaranteed 4-star, 1/10 shiny, 1/10 mega, and Box sort/search works', () => {
  let step = 0;
  // First 2 rolls < 0.1 -> Mega + Shiny!
  const megaShinyReward = rollEliteFourRewardEncounterPure(POKEMON_SPECIES, () => {
    step += 1;
    if (step === 1) return 0.05; // < 0.1 -> mega
    if (step === 2) return 0.5;  // pick mid mega
    if (step === 3) return 0.04; // < 0.1 -> shiny
    return 0.5;
  });
  assert.equal(megaShinyReward.stars, 4);
  assert.equal(megaShinyReward.isShiny, true);
  assert.equal(megaShinyReward.species.isMega, true);

  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);
  const coll = [
    { uid: '1', species: sp('zapdos'), stars: 2, isShiny: false, isDark: false, isLight: true, isChampion: true, caughtTs: 300 },
    { uid: '2', species: sp('bulbasaur'), stars: 4, isShiny: true, isDark: true, isLight: false, isChampion: false, caughtTs: 100 },
    { uid: '3', species: sp('charizard'), stars: 1, isShiny: false, isDark: false, isLight: false, isChampion: true, caughtTs: 200 },
  ];

  assert.deepEqual(
    filterAndSortBoxCollectionPure(coll, { sortBy: 'name-asc' }).map((r) => r.species.id),
    ['bulbasaur', 'charizard', 'zapdos']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(coll, { sortBy: 'caught-asc' }).map((r) => r.uid),
    ['2', '3', '1']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(coll, { searchQuery: 'zard' }).map((r) => r.species.id),
    ['charizard']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(coll, { filter: 'light' }).map((r) => r.uid),
    ['1']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(coll, { filter: 'champion' }).map((r) => r.uid),
    ['1', '3']
  );
});

test('classifyGlbBoneRolePure identifies Charizard LFeeler wings, Moltres wing chains, Magikarp whiskers, and special extremities', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);

  const charizard = sp('charizard');
  assert.equal(hasTrueWingsPure(charizard), true);
  assert.deepEqual(classifyGlbBoneRolePure('LFeeler1_5', charizard), {
    role: 'wing',
    side: 'left',
    chainKey: 'leftMainWing',
    order: 1,
  });
  assert.deepEqual(classifyGlbBoneRolePure('RFeeler6_6', charizard), {
    role: 'wing',
    side: 'right',
    chainKey: 'rightMainWing',
    order: 6,
  });
  assert.equal(classifyGlbBoneRolePure('LArm_12', charizard).role, 'arm');
  assert.equal(classifyGlbBoneRolePure('Tongue', charizard).role, 'jaw');

  const moltres = sp('moltres');
  assert.equal(classifyGlbBoneRolePure('L_UpperArm', moltres).role, 'wing');
  assert.equal(classifyGlbBoneRolePure('L_Forearm', moltres).role, 'wing');
  assert.equal(classifyGlbBoneRolePure('L_Hand', moltres).role, 'wing');
  assert.equal(classifyGlbBoneRolePure('L_Wing_ex', moltres).role, 'wing');
  assert.ok(
    classifyGlbBoneRolePure('L_UpperArm', moltres).order <
      classifyGlbBoneRolePure('L_Forearm', moltres).order &&
      classifyGlbBoneRolePure('L_Forearm', moltres).order <
        classifyGlbBoneRolePure('L_Hand', moltres).order &&
      classifyGlbBoneRolePure('L_Hand', moltres).order <
        classifyGlbBoneRolePure('L_Wing_ex', moltres).order
  );
  assert.equal(classifyGlbBoneRolePure('Head_ex', moltres).role, 'headEx');
  assert.equal(classifyGlbBoneRolePure('Mouth', moltres).role, 'jaw');

  const magikarp = sp('magikarp');
  assert.equal(hasTrueWingsPure(magikarp), false);
  assert.deepEqual(classifyGlbBoneRolePure('LFeeler3', magikarp), {
    role: 'feeler',
    side: 'left',
    chainKey: 'left_Feeler',
    order: 3,
  });
  assert.deepEqual(classifyGlbBoneRolePure('RFeeler5', magikarp), {
    role: 'feeler',
    side: 'right',
    chainKey: 'right_Feeler',
    order: 5,
  });
  assert.equal(classifyGlbBoneRolePure('FeelerA', magikarp).role, 'feeler');
  assert.equal(classifyGlbBoneRolePure('LArm', magikarp).role, 'arm');
  assert.equal(classifyGlbBoneRolePure('LowerBeak', magikarp).role, 'jaw');

  const blaz = sp('mega-blaziken');
  assert.equal(classifyGlbBoneRolePure('L_Fire4', blaz).role, 'feeler');
  const gard = sp('mega-gardevoir');
  assert.equal(classifyGlbBoneRolePure('Pelvis_ex7', gard).role, 'skirt');
  const ninetales = sp('ninetales');
  assert.equal(classifyGlbBoneRolePure('LTailC2', ninetales).role, 'tail');
});

test('shouldUseAerialCatchPitchPure keeps Metagross eye-level and classifyBattleVfxVariantPure yields diverse attack archetypes', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);

  assert.equal(shouldUseAerialCatchPitchPure(sp('metagross'), 3.82, 2.4), false);
  assert.equal(shouldUseAerialCatchPitchPure(sp('charizard'), 3.5, 2.1), true);
  assert.equal(shouldUseAerialCatchPitchPure(sp('moltres'), 4.2, 1.9), true);

  const sampleMoves = [
    { name: 'Flamethrower', vfx: 'flamethrower' },
    { name: 'Fire Blast', vfx: 'flamethrower' },
    { name: 'Hydro Pump', vfx: 'hydropump' },
    { name: 'Water Shuriken', vfx: 'hydropump' },
    { name: 'Surf', vfx: 'hydropump' },
    { name: 'Vine Whip', vfx: 'vinewhip' },
    { name: 'Razor Leaf', vfx: 'vinewhip' },
    { name: 'Blizzard', vfx: 'blizzard' },
    { name: 'Ice Beam', vfx: 'blizzard' },
    { name: 'Wing Attack', vfx: 'wingattack' },
    { name: 'Aeroblast', vfx: 'wingattack' },
    { name: 'X-Scissor', vfx: 'slash' },
    { name: 'Thunderbolt', vfx: 'thunderbolt' },
    { name: 'Stone Edge', vfx: 'rock' },
    { name: 'Earthquake', vfx: 'earth' },
    { name: 'Psychic', vfx: 'psychic' },
    { name: 'Moonblast', vfx: 'fairy' },
    { name: 'Aura Sphere', vfx: 'aura' },
    { name: 'Close Combat', vfx: 'aura' },
    { name: 'Sludge Bomb', vfx: 'sludge' },
    { name: 'Shadow Ball', vfx: 'shadow' },
    { name: 'Dark Pulse', vfx: 'dark' },
    { name: 'Flash Cannon', vfx: 'steel' },
    { name: 'Meteor Mash', vfx: 'steel' },
    { name: 'Make It Rain', vfx: 'steel' },
    { name: 'Dragon Pulse', vfx: 'dragon' },
    { name: 'Draco Meteor', vfx: 'dragon' },
    { name: 'Dragon Claw', vfx: 'dragon' },
    { name: 'Hyper Beam', vfx: 'beam' },
  ];
  const variants = new Set(sampleMoves.map((m) => classifyBattleVfxVariantPure(m)));
  assert.equal(variants.size, sampleMoves.length);
});

test('catch camera pitch/framing keeps recessed eyes visible across desktop & portrait mobile and applies facing corrections', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);

  assert.equal(shouldUseAerialCatchPitchPure(sp('mega-skarmory'), 3.2, 2.0), true);
  assert.equal(shouldUseAerialCatchPitchPure(sp('garchomp'), 3.1, 2.0), false);
  assert.equal(getCatchPitchSlopePure(sp('metagross'), 3.2, 2.0), 0.03);
  assert.equal(getCatchPitchSlopePure(sp('gimmighoul'), 1.5, 1.5), 0.04);
  assert.equal(getCatchPitchSlopePure(sp('mega-skarmory'), 3.2, 2.0), 0.04);
  assert.equal(getCatchPitchSlopePure(sp('charizard'), 3.2, 2.0), 0.10);
  assert.equal(getCatchPitchSlopePure(sp('pikachu'), 1.2, 1.2), 0.06);

  const deskFrame = computeCatchCameraFramingPure({
    species: sp('gimmighoul'),
    sizeX: 1.5,
    sizeY: 1.5,
    sizeZ: 1.2,
    width: 1440,
    height: 900,
  });
  const mobFrame = computeCatchCameraFramingPure({
    species: sp('gimmighoul'),
    sizeX: 1.5,
    sizeY: 1.5,
    sizeZ: 1.2,
    width: 390,
    height: 844,
  });
  const wideMobFrame = computeCatchCameraFramingPure({
    species: sp('charizard'),
    sizeX: 4.8,
    sizeY: 2.4,
    sizeZ: 2.2,
    width: 390,
    height: 844,
  });
  const wideDeskFrame = computeCatchCameraFramingPure({
    species: sp('charizard'),
    sizeX: 4.8,
    sizeY: 2.4,
    sizeZ: 2.2,
    width: 1440,
    height: 900,
  });
  assert.ok(deskFrame.distFromFront < 7.0, 'gimmighoul close camera zoom on desktop');
  assert.ok(mobFrame.distFromFront < 7.0, 'gimmighoul close camera zoom on mobile');
  assert.ok(wideMobFrame.distFromFront > wideDeskFrame.distFromFront, 'portrait pulls back for wide winged species');
  assert.ok(deskFrame.ballDist >= 3.2 && deskFrame.ballDist <= 4.8);

  const melFace = getGlbCatchFacingRotationPure('melmetal');
  assert.ok(Math.abs(melFace.yawY - Math.PI * 0.5) < 1e-6);
  const cycFace = getGlbCatchFacingRotationPure('cyclizar');
  assert.ok(cycFace.yawY > 0 && cycFace.pitchX < 0);
  assert.deepEqual(getGlbCatchFacingRotationPure('pikachu'), { yawY: 0, pitchX: 0 });
});

test('Elite Four roster supports level sort & Dark/Mega filters and knockout gauntlet keeps active winner until defeat', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);
  const roster = [
    { uid: 'a', species: sp('pikachu'), level: 3, stars: 2, isDark: false, isMega: false, caughtTs: 10 },
    { uid: 'b', species: sp('mega-rayquaza'), level: 10, stars: 4, isDark: true, isShiny: true, caughtTs: 20 },
    { uid: 'c', species: sp('darkrai'), level: 8, stars: 3, isDark: true, isShiny: false, caughtTs: 30 },
    { uid: 'd', species: sp('mega-blaziken'), level: 10, stars: 1, isDark: false, isShiny: false, caughtTs: 40 },
  ];

  // Level descending sort puts 4* Lv.10 before 1* Lv.10, then Lv.8, then Lv.3
  assert.deepEqual(
    filterAndSortBoxCollectionPure(roster, { sortBy: 'level-desc' }).map((r) => r.uid),
    ['b', 'd', 'c', 'a']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(roster, { sortBy: 'level-asc' }).map((r) => r.uid),
    ['a', 'c', 'b', 'd']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(roster, { filter: 'dark', sortBy: 'level-desc' }).map((r) => r.uid),
    ['b', 'c']
  );
  assert.deepEqual(
    filterAndSortBoxCollectionPure(roster, { filter: 'mega', sortBy: 'level-desc' }).map((r) => r.uid),
    ['b', 'd']
  );

  // Gauntlet state machine: same Pokemon stays active on win; moves to next Pokemon on loss; all 4 must lose for defeat
  const team = roster;
  const enemies = [1, 2, 3, 4].map((n) => ({ id: `e${n}` }));
  let run = createEliteFourRunStatePure(team, enemies);
  assert.equal(run.playerIndex, 0);
  assert.equal(run.enemyIndex, 0);
  assert.equal(run.status, 'ongoing');

  // Pokemon #0 beats Foe #0 and Foe #1 -> stays Pokemon #0!
  run = advanceEliteFourStatePure(run, true);
  assert.equal(run.playerIndex, 0);
  assert.equal(run.enemyIndex, 1);
  assert.equal(run.enemiesDefeated, 1);
  run = advanceEliteFourStatePure(run, true);
  assert.equal(run.playerIndex, 0);
  assert.equal(run.enemyIndex, 2);

  // Pokemon #0 loses to Foe #2 -> Pokemon #1 steps in vs Foe #2!
  run = advanceEliteFourStatePure(run, false);
  assert.equal(run.status, 'ongoing');
  assert.equal(run.playerIndex, 1);
  assert.equal(run.enemyIndex, 2);

  // Pokemon #1 loses to Foe #2 -> Pokemon #2 steps in vs Foe #2!
  run = advanceEliteFourStatePure(run, false);
  assert.equal(run.status, 'ongoing');
  assert.equal(run.playerIndex, 2);
  assert.equal(run.enemyIndex, 2);

  // Pokemon #2 loses to Foe #2 -> Pokemon #3 steps in vs Foe #2!
  run = advanceEliteFourStatePure(run, false);
  assert.equal(run.status, 'ongoing');
  assert.equal(run.playerIndex, 3);
  assert.equal(run.enemyIndex, 2);

  // Pokemon #3 sweeps Foe #2 and Foe #3 -> Champion victory!
  const sweepWin = advanceEliteFourStatePure(advanceEliteFourStatePure(run, true), true);
  assert.equal(sweepWin.status, 'won');
  assert.equal(sweepWin.enemiesDefeated, 4);

  // Or if Pokemon #3 loses too (all 4 lost) -> Defeat!
  const allLost = advanceEliteFourStatePure(run, false);
  assert.equal(allLost.status, 'lost');
  assert.equal(allLost.enemiesDefeated, 2);
});

test('Favorites filter and 3v1 Raid odds, survival rules, duration/disclaimer, and rewards', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);

  // Favorites filter
  const favColl = [
    { uid: 'f1', species: sp('pikachu'), stars: 2, level: 3, isFavorite: true, caughtTs: 10 },
    { uid: 'f2', species: sp('charmander'), stars: 3, level: 5, isFavorite: false, caughtTs: 20 },
    { uid: 'f3', species: sp('bulbasaur'), stars: 4, level: 8, isFavorite: true, caughtTs: 30 },
  ];
  assert.deepEqual(
    filterAndSortBoxCollectionPure(favColl, { filter: 'favorite', sortBy: 'level-desc' }).map((r) => r.uid),
    ['f3', 'f1']
  );

  // Prompt's exact example: 10% (weak Grass+Dark/Mega/level? -> Fire with Dark+4*=10%), 70% (Equal Normal), 100% (Strong Water)
  // vs Fire boss (e.g. charmander):
  // - Oddish (Grass, weak=0% + 4*5% + Dark 5% = 10%)
  // - Meowth (Normal, equal=70%)
  // - Squirtle (Water, strong=100%)
  const bossFire = ['fire'];
  const teamMixed = [
    { uid: 'm1', species: sp('bulbasaur'), isDark: true, stars: 4, level: 1 }, // 0% + 5%(Dark) + 5%(4*) = 10%? Wait check lv1 adds +1%! Wait: stars=3 (3%) + level=2 (2%) + isDark (5%) = 10%!
    { uid: 'm2', species: sp('snorlax'), stars: 0, level: 1 }, // Wait lv1 adds 1%! Adjust to get exact 70% or verify sum/300
    { uid: 'm3', species: sp('squirtle'), stars: 0, level: 1 }, // 100%
  ];
  // Zero-level mock entries test exact 10%, 70%, 100% -> 180/300 = 0.60
  const exactTeam = [
    { uid: 'e1', species: { types: ['grass'] }, isDark: true, stars: 4, level: 0 }, // wait normalizePokemonLevel(0)=1 -> 1+5+5=11; isDark:true, stars:4 (0+0.05+0.04+0.01=0.10): 3*(0.03)+isDark(0.05)+lv2(0.02)=10%
    { uid: 'e2', species: { types: ['normal'] }, isDark: false, stars: 0, level: 1 },
    { uid: 'e3', species: { types: ['water'] }, isDark: false, stars: 0, level: 1 },
  ];
  exactTeam[0].stars = 3;
  exactTeam[0].level = 2; // 0.03 + 0.02 + 0.05 = 0.10 (10%)
  const mixedOdds = computeRaidWinChancePure(
    [
      { uid: 'w', species: { types: ['grass'] }, isDark: true, stars: 3, level: 2 },
      { uid: 'eq', species: { types: ['normal'] }, isDark: false, stars: 0, level: 1 },
      { uid: 'st', species: { types: ['water'] }, isDark: false, stars: 0, level: 1 },
    ],
    bossFire
  );
  // 10% + 71% + 100% = 181 / 300 = 0.603
  assert.equal(mixedOdds.individualPcts[0], 10);
  assert.equal(mixedOdds.individualPcts[2], 100);
  assert.equal(mixedOdds.sumPct, 181);
  assert.equal(mixedOdds.maxPct, 300);
  assert.equal(mixedOdds.winChance, 0.603);
  assert.ok(teamMixed.length === 3);

  // Duration: 2x (20s) unless all 3 are effective -> 1x (10s) + disclaimer
  const durMixed = determineRaidBattleDurationPure(exactTeam, bossFire);
  assert.equal(durMixed.allEffective, false);
  assert.equal(durMixed.durationSec, BATTLE_DURATION_SEC * 2);
  assert.equal(durMixed.disclaimer, '');

  const allWaterTeam = [
    { uid: 'w1', species: sp('squirtle'), stars: 1, level: 1 },
    { uid: 'w2', species: sp('vaporeon'), stars: 1, level: 1 },
    { uid: 'w3', species: sp('lapras'), stars: 1, level: 1 },
  ];
  const durAllEff = determineRaidBattleDurationPure(allWaterTeam, bossFire);
  assert.equal(durAllEff.allEffective, true);
  assert.equal(durAllEff.durationSec, BATTLE_DURATION_SEC);
  assert.equal(durAllEff.disclaimer, 'Your pokemon are battling with all their heart!');
  assert.equal(RAID_DISCLAIMER_TEXT, 'Your pokemon are battling with all their heart!');

  // Standing rules:
  // 1) Loss -> 0 standing regardless of matchup
  assert.equal(classifyRaidMatchupPure(['grass'], ['fire']), 'weak');
  assert.equal(classifyRaidMatchupPure(['normal'], ['fire']), 'equal');
  assert.equal(classifyRaidMatchupPure(['water'], ['fire']), 'strong');

  const lostRes = resolveRaidBattleOutcomePure(
    [
      { uid: 'a', species: sp('bulbasaur'), level: 2, stars: 3, isDark: true }, // weak
      { uid: 'b', species: sp('snorlax'), level: 1, stars: 0 }, // equal
      { uid: 'c', species: sp('squirtle'), level: 1, stars: 0 }, // strong
    ],
    bossFire,
    () => 0.99 // > winChance -> LOSE
  );
  assert.equal(lostRes.playerWon, false);
  assert.deepEqual(lostRes.standingFlags, [false, false, false]);

  // 2) Win -> weak stands (always), equal rolls 50%, strong rolls 90%; AND win guarantees >= 1 standing even if all rolls fail (0.95)
  let seq = 0;
  const winMinOne = resolveRaidBattleOutcomePure(
    [
      { uid: 'eq1', species: sp('snorlax'), level: 1, stars: 0 },
      { uid: 'eq2', species: sp('eevee'), level: 1, stars: 0 },
      { uid: 'st1', species: sp('squirtle'), level: 1, stars: 0 },
    ],
    bossFire,
    () => {
      seq += 1;
      if (seq === 1) return 0.05; // win roll
      return 0.95; // all equal/strong standing rolls fail -> must force >= 1 standing
    }
  );
  assert.equal(winMinOne.playerWon, true);
  assert.ok(winMinOne.standingFlags.filter(Boolean).length >= 1);

  // Mid-roll 0.60: equal (< 0.5 false), strong (< 0.9 true), weak (always true)
  let seq2 = 0;
  const winMatchup = resolveRaidBattleOutcomePure(
    [
      { uid: 'wk', species: sp('bulbasaur'), level: 2, stars: 3, isDark: true }, // weak -> true
      { uid: 'eq', species: sp('snorlax'), level: 1, stars: 0 }, // equal -> 0.6 >= 0.5 -> false
      { uid: 'st', species: sp('squirtle'), level: 1, stars: 0 }, // strong -> 0.6 < 0.9 -> true
    ],
    bossFire,
    () => {
      seq2 += 1;
      if (seq2 === 1) return 0.1; // win roll
      return 0.6;
    }
  );
  assert.equal(winMatchup.playerWon, true);
  assert.deepEqual(winMatchup.standingFlags, [true, false, true]);

  // Coins & Reward Catch: +10 coins, 3* (75%) or 4* (25%), and always tagged Large
  assert.equal(RAID_COIN_REWARD, 10);
  const reward3 = rollRaidRewardEncounterPure(sp('tyranitar'), () => 0.30);
  assert.equal(reward3.stars, 3);
  assert.equal(reward3.isRaidReward, true);
  assert.equal(reward3.isLarge, true);
  const reward4 = rollRaidRewardEncounterPure(sp('tyranitar'), () => 0.10);
  assert.equal(reward4.stars, 4);
  assert.equal(reward4.species.id, 'tyranitar');
  assert.equal(reward4.isLarge, true);
});

test('5-min timed Raid spawns, Large tag bonuses/filtering, Raid Lv+1 up to 10, and mid-battle faint/early end', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);
  assert.equal(RAID_INTERVAL_SEC, 300);
  assert.equal(RAID_SPAWN_WINDOW_SEC, 60);

  // 5-min raidTimer tracking across offline/elapsed world state
  const preDue = advancePersistedWorldState(
    { savedAt: 100000, raidTimer: 120, wildSpawns: [], berrySpawns: [] },
    100000 + 100 * 1000,
    POKEMON_SPECIES,
    () => 0.4
  );
  assert.equal(preDue.raidDue, false);
  assert.equal(preDue.raidTimer, 220);

  const dueNow = advancePersistedWorldState(
    { savedAt: 100000, raidTimer: 120, wildSpawns: [], berrySpawns: [] },
    100000 + 185 * 1000,
    POKEMON_SPECIES,
    () => 0.4
  );
  assert.equal(dueNow.raidDue, true);
  assert.equal(dueNow.raidTimer, 0);

  // Large gives +5% bonus, counts toward Supreme, and filters via 'large'
  const largeBonus = getRocketBattleBonus({ isDark: false, isLight: false, isLarge: true, stars: 4, level: 1, isMega: true });
  assert.equal(largeBonus.affinityBonus, 0.05);
  assert.equal(largeBonus.totalBonus, 0.21);

  const megaRay = sp('mega-rayquaza');
  assert.equal(
    isSupremePokemon({ species: megaRay, isDark: false, isLight: false, isLarge: true, stars: 4, isShiny: true }),
    true
  );

  const filterList = [
    { uid: 'r1', species: sp('snorlax'), isLarge: true, stars: 3, level: 2, caughtTs: 10 },
    { uid: 'r2', species: sp('pikachu'), isLarge: false, stars: 4, level: 5, caughtTs: 20 },
  ];
  assert.deepEqual(
    filterAndSortBoxCollectionPure(filterList, { filter: 'large' }).map((r) => r.uid),
    ['r1']
  );

  // Raid victory gives +1 level to participating Pokemon (capped at Lv. 10); defeat gives no level ups
  const levelWinRes = applyRaidLevelUpsPure(
    [
      { uid: 'u1', species: sp('squirtle'), level: 2 },
      { uid: 'u2', species: sp('blastoise'), level: 10 },
      { uid: 'u3', species: sp('pikachu'), level: 9 },
      { uid: 'bench', species: sp('eevee'), level: 4 },
    ],
    ['u1', 'u2', 'u3'],
    true
  );
  assert.equal(levelWinRes.collection.find((r) => r.uid === 'u1').level, 3);
  assert.equal(levelWinRes.collection.find((r) => r.uid === 'u2').level, 10);
  assert.equal(levelWinRes.collection.find((r) => r.uid === 'u3').level, 10);
  assert.equal(levelWinRes.collection.find((r) => r.uid === 'bench').level, 4);
  assert.equal(levelWinRes.leveledUp.length, 2);

  const levelLossRes = applyRaidLevelUpsPure(
    [
      { uid: 'u1', species: sp('squirtle'), level: 2 },
      { uid: 'u3', species: sp('pikachu'), level: 9 },
    ],
    ['u1', 'u3'],
    false
  );
  assert.equal(levelLossRes.leveledUp.length, 0);
  assert.equal(levelLossRes.collection.find((r) => r.uid === 'u1').level, 2);
  assert.equal(levelLossRes.collection.find((r) => r.uid === 'u3').level, 9);

  // Overworld Raid Boss size spec is 2x the previous range (2.45..3.35 -> 4.9..6.7)
  assert.equal(RAID_OVERWORLD_SIZE_MULT, 2.0);
  const smallRaidSpec = computeOverworldRaidBossScaleSpecPure(0.85);
  const giantRaidSpec = computeOverworldRaidBossScaleSpecPure(2.0);
  assert.equal(smallRaidSpec.targetHeight, 4.9);
  assert.equal(giantRaidSpec.targetHeight, 6.7);
  assert.ok(smallRaidSpec.maxFitScale >= 8.0);

  // Clicking Raid Boss resets any prior team selection so unit selection menu shows fresh every time
  const nextPickerState = prepareRaidSelectionOpenPure(
    { raidTeamUids: ['u1', 'u2', 'u3'], teamPickerMode: 'elite4', elite4Open: false },
    { species: sp('snorlax'), stars: 4 }
  );
  assert.equal(nextPickerState.elite4Open, true);
  assert.equal(nextPickerState.teamPickerMode, 'raid');
  assert.deepEqual(nextPickerState.raidTeamUids, []);
  assert.equal(nextPickerState.activeRaidBossCandidate.species.id, 'snorlax');

  // All 3 faint on Raid loss -> earlyEndFrac triggers early end (< 1.0)
  const fullLoss = resolveRaidBattleOutcomePure(
    [
      { uid: 'f1', species: sp('bulbasaur'), level: 1, stars: 0 },
      { uid: 'f2', species: sp('oddish'), level: 1, stars: 0 },
      { uid: 'f3', species: sp('caterpie'), level: 1, stars: 0 },
    ],
    ['fire'],
    () => 0.99
  );
  assert.equal(fullLoss.playerWon, false);
  assert.deepEqual(fullLoss.bossSuperEffectiveFlags, [true, true, true]);
  assert.ok(typeof fullLoss.earlyEndFrac === 'number' && fullLoss.earlyEndFrac < 1.0);

  // Super-effective boss vs fainting Pokemon weights fainting 80% into first half (< 0.5)
  let firstHalfCount = 0;
  const trials = 100;
  for (let i = 0; i < trials; i++) {
    let call = 0;
    const out = resolveRaidBattleOutcomePure(
      [{ uid: 's1', species: sp('bulbasaur'), level: 1, stars: 0 }],
      ['fire'],
      () => {
        call += 1;
        // call 1 is winChance roll (> 0.01 -> lose), call 2 picks first-half vs second-half (i/trials), call 3 is offset inside half
        if (call === 1) return 0.99;
        if (call === 2) return (i + 0.5) / trials;
        return 0.5;
      }
    );
    if (out.faintFractions[0] < 0.5) firstHalfCount += 1;
  }
  assert.equal(firstHalfCount, 80);
});

test('Large Pokemon follow at 1.5x overworld scale multiplier with scaled follow clearance', () => {
  assert.equal(getBuddyScaleMultiplierPure(null), 1.0);
  assert.equal(getBuddyScaleMultiplierPure({ isLarge: false }), 1.0);
  assert.equal(getBuddyScaleMultiplierPure({ isLarge: true }), 1.5);

  const normalStep = computeBuddyFollowStep({
    buddyX: 0,
    buddyZ: 0.9,
    buddyHeading: 0,
    buddyRadius: 0.72 * getBuddyScaleMultiplierPure({ isLarge: false }),
    playerX: 0,
    playerZ: 0,
    playerHeading: 0,
    obstacles: [],
    dt: 0.016,
  });
  const largeStep = computeBuddyFollowStep({
    buddyX: 0,
    buddyZ: 0.9,
    buddyHeading: 0,
    buddyRadius: 0.72 * getBuddyScaleMultiplierPure({ isLarge: true }),
    playerX: 0,
    playerZ: 0,
    playerHeading: 0,
    obstacles: [],
    dt: 0.016,
  });
  assert.ok(
    Math.hypot(largeStep.x, largeStep.z) > Math.hypot(normalStep.x, normalStep.z),
    'Large 1.5x buddy maintains larger separation radius from trainer'
  );
});

test('All four PWA games enforce fullscreen display mode, valid icons, and offline SW readiness', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '..', '..');

  const pwaGames = [
    {
      dir: 'pokemon-park-3d',
      manifests: ['manifest.webmanifest', 'public/manifest.json', 'public/manifest.webmanifest'],
      sw: 'sw.js',
    },
    {
      dir: 'pup-ice-cream-party',
      manifests: ['manifest.json'],
      sw: 'sw.js',
    },
    {
      dir: 'pokemon-sleep-3d-campsite',
      manifests: ['manifest.webmanifest'],
      sw: 'sw.js',
    },
    {
      dir: 'princess-tea-party',
      manifests: ['manifest.webmanifest'],
      sw: 'sw.js',
    },
  ];

  for (const game of pwaGames) {
    const gameDir = path.join(rootDir, game.dir);
    const html = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
    assert.ok(html.includes('viewport-fit=cover'), `${game.dir} index.html includes viewport-fit=cover`);
    assert.match(html, /<link\s+rel="manifest"\s+href="\.\/manifest\.(?:webmanifest|json)"/i, `${game.dir} links static manifest`);
    assert.ok(!/createObjectURL\s*\(\s*manifestBlob/i.test(html), `${game.dir} does not use Blob URL manifest`);
    assert.ok(!/createObjectURL\s*\(\s*swBlob/i.test(html), `${game.dir} does not use Blob URL SW`);
    assert.ok(!/<script[^>]+src="https?:\/\//i.test(html), `${game.dir} does not depend on external CDN scripts`);
    assert.ok(!/<link[^>]+href="https?:\/\/fonts\.googleapis\.com/i.test(html), `${game.dir} does not depend on external Google Fonts CSS`);
    const appJsPath = path.join(gameDir, 'js', 'app.js');
    const regSource = html + (fs.existsSync(appJsPath) ? fs.readFileSync(appJsPath, 'utf8') : '');
    assert.ok(regSource.includes('./sw.js'), `${game.dir} registers ./sw.js`);
    assert.ok(regSource.includes('requestFullscreen'), `${game.dir} requests immersive fullscreen on Android PWA interaction`);
    assert.match(regSource, /navigationUI\s*:\s*['"]hide['"]/, `${game.dir} hides Android navigation bar via navigationUI: hide`);
    assert.ok(fs.existsSync(path.join(gameDir, game.sw)), `${game.dir}/${game.sw} exists`);

    for (const relManifest of game.manifests) {
      const manifestPath = path.join(gameDir, relManifest);
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      assert.equal(manifest.display, 'fullscreen', `${game.dir}/${relManifest} uses fullscreen display`);
      assert.deepEqual(
        manifest.display_override,
        ['fullscreen', 'standalone'],
        `${game.dir}/${relManifest} uses fullscreen display_override`
      );
      assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, `${game.dir}/${relManifest} has icons`);
      const manifestDir = path.dirname(manifestPath);
      for (const icon of manifest.icons) {
        const iconPath = path.resolve(manifestDir, icon.src);
        assert.ok(fs.existsSync(iconPath), `Icon exists: ${iconPath}`);
        const buf = fs.readFileSync(iconPath);
        assert.ok(buf.length > 1000, `Icon non-empty: ${iconPath}`);
      }
    }
  }
});

test('shouldRequestAndroidImmersiveFullscreenPure triggers only for Android PWA gestures when not fullscreen', () => {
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
      isAndroid: false,
      isPwaSession: true,
      isFullscreenActive: false,
      hasFullscreenApi: true,
      userActivationActive: true,
    }),
    false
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
  assert.equal(
    shouldRequestAndroidImmersiveFullscreenPure({
      isAndroid: true,
      isPwaSession: true,
      isFullscreenActive: true,
      hasFullscreenApi: true,
      userActivationActive: true,
    }),
    false
  );
  assert.equal(
    shouldRequestAndroidImmersiveFullscreenPure({
      isAndroid: true,
      isPwaSession: true,
      isFullscreenActive: false,
      hasFullscreenApi: true,
      userActivationActive: false,
    }),
    false
  );
});

test('Legendary Pokemon get +5% battle boost across Rocket, Raid & Recommender and appear 3x less often', () => {
  const sp = (id) => POKEMON_SPECIES.find((s) => s.id === id);

  assert.equal(LEGENDARY_BATTLE_BONUS, 0.05);
  assert.equal(LEGENDARY_SPAWN_WEIGHT_DIVISOR, 3);

  // Legendary species tagging (base Legendaries, Mythicals, and their Megas)
  const expectedLegendaries = [
    'articuno', 'zapdos', 'moltres', 'mewtwo', 'mew',
    'lugia', 'ho-oh', 'celebi',
    'rayquaza', 'mega-rayquaza', 'deoxys',
    'manaphy', 'darkrai', 'mega-darkrai',
    'landorus', 'zygarde', 'silvally', 'tapu-fini', 'cosmoem',
    'marshadow', 'mega-marshadow', 'zeraora', 'mega-zeraora', 'melmetal',
    'wo-chien', 'chien-pao', 'ting-lu', 'chi-yu', 'koraidon', 'miraidon',
  ];
  for (const id of expectedLegendaries) {
    assert.equal(isLegendarySpeciesPure(sp(id)), true, `${id} should be marked Legendary`);
  }
  for (const id of ['pikachu', 'dragonite', 'charizard', 'tyranitar', 'garchomp', 'poipole', 'great-tusk']) {
    assert.equal(isLegendarySpeciesPure(sp(id)), false, `${id} should not be Legendary`);
  }

  // +5% Legendary battle boost standalone and stacked
  const legOnly = getRocketBattleBonus({ isLegendary: true });
  assert.equal(legOnly.legendaryBonus, 0.05);
  assert.equal(legOnly.totalBonus, 0.05);

  const stacked = getRocketBattleBonus({
    isDark: true,
    stars: 4,
    level: 10,
    isMega: true,
    isLegendary: true,
  });
  assert.equal(stacked.legendaryBonus, 0.05);
  assert.equal(stacked.totalBonus, 0.35);

  // Team Rocket / E4 outcome gains +5% win chance for Legendary vs identical non-Legendary type
  const legBattle = resolveRocketBattleOutcome(sp('mewtwo').types, ['normal'], () => 0.5, {
    stars: 0,
    level: 1,
    isMega: false,
    isLegendary: isLegendarySpeciesPure(sp('mewtwo')),
  });
  const nonLegBattle = resolveRocketBattleOutcome(sp('espeon').types, ['normal'], () => 0.5, {
    stars: 0,
    level: 1,
    isMega: false,
    isLegendary: isLegendarySpeciesPure(sp('espeon')),
  });
  assert.equal(legBattle.legendaryBonus, 0.05);
  assert.equal(Math.round((legBattle.winChance - nonLegBattle.winChance) * 1000) / 1000, 0.05);

  // Raid win chance includes +5% per Legendary team member (neutral boss so not capped at 100%)
  const raidWithoutLeg = computeRaidWinChancePure(
    [
      { uid: 'r1', species: sp('espeon'), stars: 0, level: 1 },
      { uid: 'r2', species: sp('snorlax'), stars: 0, level: 1 },
      { uid: 'r3', species: sp('meowth'), stars: 0, level: 1 },
    ],
    ['water']
  );
  const raidWithLeg = computeRaidWinChancePure(
    [
      { uid: 'r1', species: sp('mewtwo'), stars: 0, level: 1 },
      { uid: 'r2', species: sp('snorlax'), stars: 0, level: 1 },
      { uid: 'r3', species: sp('meowth'), stars: 0, level: 1 },
    ],
    ['water']
  );
  assert.equal(raidWithoutLeg.individualPcts[0], 71);
  assert.equal(raidWithLeg.individualPcts[0], 76);
  assert.equal(Math.round((raidWithLeg.individualPcts[0] - raidWithoutLeg.individualPcts[0]) * 10) / 10, 5);

  // Recommender ranks Legendary higher than identical non-Legendary peer
  const rec = recommendRocketCounterPure(
    [
      { uid: 'esp', species: sp('espeon'), stars: 0, level: 1, isDark: false, isLight: false },
      { uid: 'mew2', species: sp('mewtwo'), stars: 0, level: 1, isDark: false, isLight: false },
    ],
    ['normal']
  );
  assert.equal(rec.record.uid, 'mew2');

  // Legendary filter in Box/Picker
  const filteredLeg = filterAndSortBoxCollectionPure(
    [
      { uid: 'a', species: sp('pikachu'), stars: 3, level: 5 },
      { uid: 'b', species: sp('rayquaza'), stars: 4, level: 8 },
      { uid: 'c', species: sp('mega-darkrai'), stars: 4, level: 10 },
    ],
    { filter: 'legendary' }
  );
  assert.deepEqual(filteredLeg.map((r) => r.uid), ['b', 'c']);

  // Spawn weights: 3x lower for Legendaries vs matching Original-50 / post-50 peers
  assert.equal(getWildSpeciesSpawnWeightPure(sp('pikachu')), 2.0);
  assert.ok(Math.abs(getWildSpeciesSpawnWeightPure(sp('mewtwo')) - 2.0 / 3) < 1e-9);
  assert.equal(getWildSpeciesSpawnWeightPure(sp('bulbasaur')), 1.0);
  assert.ok(Math.abs(getWildSpeciesSpawnWeightPure(sp('koraidon')) - 1.0 / 3) < 1e-9);

  // Deterministic uniform sweep confirms 1:3 spawn ratio in pickWeightedWildSpecies & pickWildSpeciesForType
  const pairPool = [sp('pikachu'), sp('zapdos')]; // both orig50; pikachu=2.0, zapdos=2/3 -> 3:1
  let pikCount = 0;
  let zapCount = 0;
  for (let i = 0; i < 4000; i++) {
    const pick = pickWeightedWildSpecies(pairPool, () => (i + 0.5) / 4000);
    if (pick.id === 'pikachu') pikCount += 1;
    else if (pick.id === 'zapdos') zapCount += 1;
  }
  assert.equal(pikCount, 3000);
  assert.equal(zapCount, 1000);

  const typedPairPool = [sp('fennekin'), sp('chi-yu')]; // both post-50 fire; fennekin=1.0, chi-yu=1/3 -> 3:1
  let fenCount = 0;
  let chiCount = 0;
  for (let i = 0; i < 4000; i++) {
    const pick = pickWildSpeciesForType(typedPairPool, 'fire', () => (i + 0.5) / 4000);
    if (pick.id === 'fennekin') fenCount += 1;
    else if (pick.id === 'chi-yu') chiCount += 1;
  }
  assert.equal(fenCount, 3000);
  assert.equal(chiCount, 1000);
});



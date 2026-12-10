import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import './rules.js';

const gameDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const repoRoot = path.resolve(gameDir, '../..');
const Rules = globalThis.PawPokeRules;

function loadPokemonSpeciesIds() {
  const speciesCode = fs.readFileSync(
    path.join(repoRoot, 'games/pokemon-park-3d/js/species.js'),
    'utf8'
  );
  const sandbox = { window: {}, globalThis: {} };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(speciesCode, sandbox);
  const list = sandbox.POKEMON_SPECIES || sandbox.window.POKEMON_SPECIES || [];
  return new Set(list.map((s) => s.id));
}

function simulateCombatToEnd(state, maxSeconds = 120) {
  const dt = 0.05;
  const maxSteps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxSteps; i++) {
    if (state.status !== 'playing' || state.phase !== 'combat') break;
    Rules.stepBattlePure(state, dt);
  }
}

test('Combat triangle multipliers & balanced class pools', () => {
  assert.equal(Rules.getTriangleMultiplierPure('warrior', 'ranger'), Rules.TRIANGLE_STRONG_MULT);
  assert.equal(Rules.getTriangleMultiplierPure('ranger', 'mage'), Rules.TRIANGLE_STRONG_MULT);
  assert.equal(Rules.getTriangleMultiplierPure('mage', 'warrior'), Rules.TRIANGLE_STRONG_MULT);

  assert.equal(Rules.getTriangleMultiplierPure('warrior', 'mage'), Rules.TRIANGLE_WEAK_MULT);
  assert.equal(Rules.getTriangleMultiplierPure('ranger', 'warrior'), Rules.TRIANGLE_WEAK_MULT);
  assert.equal(Rules.getTriangleMultiplierPure('mage', 'ranger'), Rules.TRIANGLE_WEAK_MULT);

  assert.equal(Rules.getTriangleMultiplierPure('warrior', 'warrior'), 1.0);
  assert.equal(Rules.getTriangleMultiplierPure('mage', 'mage'), 1.0);

  const defCounts = { warrior: 0, ranger: 0, mage: 0 };
  for (const u of Rules.DEFENDER_UNITS) {
    defCounts[u.combatClass] = (defCounts[u.combatClass] || 0) + 1;
  }
  assert.ok(Math.abs(defCounts.warrior - defCounts.ranger) <= 1);
  assert.ok(Math.abs(defCounts.ranger - defCounts.mage) <= 1);

  const pokeCounts = { warrior: 0, ranger: 0, mage: 0 };
  for (const p of Rules.POKEMON_CATALOG) {
    pokeCounts[p.combatClass] = (pokeCounts[p.combatClass] || 0) + 1;
  }
  assert.ok(pokeCounts.warrior >= 16);
  assert.ok(pokeCounts.ranger >= 16);
  assert.ok(pokeCounts.mage >= 16);
  const spread = Math.max(pokeCounts.warrior, pokeCounts.ranger, pokeCounts.mage) -
                 Math.min(pokeCounts.warrior, pokeCounts.ranger, pokeCounts.mage);
  assert.ok(spread <= 2, `Expected balanced enemy classes (spread <= 2), got ${JSON.stringify(pokeCounts)}`);
});

test('Unit tiering: Pups beat Helpers in cost & power, and Marshall is strongest & costliest', () => {
  const helpers = Rules.DEFENDER_UNITS.filter((u) => u.tier === 'helper');
  const pups = Rules.DEFENDER_UNITS.filter((u) => u.tier === 'pup');
  assert.equal(pups.length, 6);
  assert.ok(helpers.length >= 8);

  const maxHelperCost = Math.max(...helpers.map((u) => u.cost));
  const minPupCost = Math.min(...pups.map((u) => u.cost));
  assert.ok(minPupCost > maxHelperCost, `Min pup cost ${minPupCost} should exceed max helper cost ${maxHelperCost}`);

  const maxHelperPower = Math.max(...helpers.map((u) => Rules.computeDefenderPowerScore(u)));
  const minPupPower = Math.min(...pups.map((u) => Rules.computeDefenderPowerScore(u)));
  assert.ok(minPupPower > maxHelperPower, `Min pup power ${minPupPower} should exceed max helper power ${maxHelperPower}`);

  const marshall = Rules.DEFENDER_MAP.marshall;
  assert.ok(marshall);
  for (const u of Rules.DEFENDER_UNITS) {
    if (u.id === 'marshall') continue;
    assert.ok(marshall.cost > u.cost, `Marshall (${marshall.cost}) should cost more than ${u.id} (${u.cost})`);
    assert.ok(
      Rules.computeDefenderPowerScore(marshall) > Rules.computeDefenderPowerScore(u),
      `Marshall power should exceed ${u.id}`
    );
  }
});

test('All Pokémon species exist in species.js; Megas only for bosses 10/20/30; Max Evolutions after Wave 10; Legendaries after Wave 20', () => {
  const validSpecies = loadPokemonSpeciesIds();
  assert.ok(validSpecies.size >= 150);

  for (const p of Rules.POKEMON_CATALOG) {
    assert.ok(validSpecies.has(p.speciesId), `Species ${p.speciesId} missing from species.js`);
  }

  assert.equal(Rules.WAVES.length, 30);
  let sawLegendaryAfter20 = false;
  for (let i = 0; i < 30; i++) {
    const w = Rules.WAVES[i];
    const waveNum = i + 1;
    assert.equal(w.wave, waveNum);
    assert.ok(w.spawns.length >= 1);
    for (const s of w.spawns) {
      const spec = Rules.POKEMON_MAP[s.id];
      assert.ok(spec, `Wave ${w.wave} spawn ${s.id} missing from POKEMON_MAP`);
      assert.ok(validSpecies.has(s.id), `Wave ${w.wave} spawn ${s.id} missing from species.js`);
      // Mewtwo ONLY on Wave 25; Lugia ONLY on Wave 15
      if (s.id === 'mewtwo') {
        assert.equal(waveNum, 25, `Mewtwo must ONLY appear on Wave 25 (found on Wave ${waveNum})`);
      }
      if (s.id === 'lugia') {
        assert.equal(waveNum, 15, `Lugia must ONLY appear on Wave 15 (found on Wave ${waveNum})`);
      }
      const isFeaturedMiniBossSpawn = Boolean(w.isMiniBoss && s.id === w.miniBossId);
      if (waveNum <= 10 && !w.isBoss && !isFeaturedMiniBossSpawn) {
        assert.equal(spec.stage, 1, `Wave ${waveNum} (${s.id}) must not contain Max Evolutions before Wave 11`);
      }
      if (waveNum <= 20 && !isFeaturedMiniBossSpawn) {
        assert.ok(!spec.isLegendary && spec.stage !== 3, `Wave ${waveNum} (${s.id}) must not contain Legendaries on or before Wave 20`);
      } else if (waveNum > 20 && waveNum < 30 && (spec.isLegendary || spec.stage === 3)) {
        sawLegendaryAfter20 = true;
      }
      if (!w.isBoss) {
        assert.ok(!spec.isMega, `Non-boss Wave ${waveNum} (${s.id}) must NEVER contain Megas`);
      }
    }
    if (waveNum % 10 === 0) {
      assert.equal(w.isBoss, true, `Wave ${waveNum} must be a boss round`);
      assert.equal(w.spawns.length, 1);
      assert.equal(w.spawns[0].count, 1);
      assert.equal(Rules.POKEMON_MAP[w.spawns[0].id].isMega, true, `Boss Wave ${waveNum} must be a Mega`);
    } else if (waveNum === 5 || waveNum === 15 || waveNum === 25) {
      assert.equal(w.isMiniBoss, true, `Wave ${waveNum} must be a Mini-Boss round`);
      assert.ok(w.spawns.length >= 2, `Mini-Boss Wave ${waveNum} must include escort enemies in addition to the Mini-Boss`);
      const totalCount = w.spawns.reduce((acc, g) => acc + g.count, 0);
      assert.ok(totalCount >= 5, `Mini-Boss Wave ${waveNum} should field a full wave alongside the Mini-Boss (got ${totalCount})`);
      const mbGroup = w.spawns.find((g) => g.id === w.miniBossId);
      assert.ok(mbGroup && mbGroup.count === 1, `Mini-Boss Wave ${waveNum} must include 1 featured Mini-Boss (${w.miniBossId})`);
      assert.ok(!w.isBoss);
    } else {
      assert.ok(!w.isBoss, `Wave ${waveNum} should not be a boss round`);
      assert.ok(!w.isMiniBoss, `Wave ${waveNum} should not be a mini-boss round`);
    }
  }

  assert.equal(sawLegendaryAfter20, true, 'Waves 21-29 should feature Legendary Pokémon');

  // Verify exact requested Boss & Mini-Boss assignments
  assert.equal(Rules.WAVES[4].miniBossId, 'charizard');
  assert.equal(Rules.WAVES[9].spawns[0].id, 'mega-raichu-y');
  assert.equal(Rules.WAVES[9].combatClass, 'mage');
  assert.equal(Rules.WAVES[14].miniBossId, 'lugia');
  assert.equal(Rules.WAVES[19].spawns[0].id, 'mega-blastoise');
  assert.equal(Rules.WAVES[19].combatClass, 'warrior');
  assert.equal(Rules.WAVES[24].miniBossId, 'mewtwo');
  assert.equal(Rules.WAVES[29].spawns[0].id, 'mega-rayquaza');
  assert.equal(Rules.WAVES[29].combatClass, 'ranger');

  // Verify Endless never spawns Megas, Lugia, or Mewtwo
  for (let t = 0; t < 120; t += 5) {
    for (let c = 0; c < 15; c++) {
      const id = Rules.pickEndlessSpeciesPure(t, c);
      assert.ok(!Rules.POKEMON_MAP[id]?.isMega, `Endless spawned forbidden Mega ${id}`);
      assert.notEqual(id, 'mewtwo', 'Endless must never spawn Mewtwo');
      assert.notEqual(id, 'lugia', 'Endless must never spawn Lugia');
    }
  }

  const endless = Rules.getWaveDefinitionPure(31);
  assert.equal(endless.isEndless, true);
  assert.equal(endless.wave, Rules.ENDLESS_WAVE_NUM);
});

test('All local assets in index.html, manifest.webmanifest, sw.js, and DEFENDER_UNITS exist on disk', () => {
  for (const u of Rules.DEFENDER_UNITS) {
    const abs = path.resolve(gameDir, u.modelUrl);
    assert.ok(fs.existsSync(abs), `Missing defender GLB for ${u.id}: ${u.modelUrl}`);
    const portraitAbs = path.resolve(gameDir, `assets/portraits/${u.id}.png`);
    assert.ok(fs.existsSync(portraitAbs), `Missing 3D portrait PNG for ${u.id}: assets/portraits/${u.id}.png`);
  }
  const ryderAbs = path.resolve(gameDir, Rules.RYDER_KING_CONFIG.modelUrl);
  assert.ok(fs.existsSync(ryderAbs), `Missing Ryder GLB: ${Rules.RYDER_KING_CONFIG.modelUrl}`);

  const manifest = JSON.parse(fs.readFileSync(path.join(gameDir, 'manifest.webmanifest'), 'utf8'));
  for (const icon of manifest.icons) {
    const abs = path.resolve(gameDir, icon.src);
    assert.ok(fs.existsSync(abs), `Missing manifest icon: ${icon.src}`);
  }

  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const precacheMatch = swText.match(/const PRECACHE_ASSETS = \[([\s\S]*?)\]\.map/);
  assert.ok(precacheMatch, 'PRECACHE_ASSETS array should exist in sw.js');
  const entries = [...precacheMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.length >= 30);
  for (const entry of entries) {
    if (entry === './') continue;
    const cleanRel = entry.split('?')[0];
    const abs = path.resolve(gameDir, cleanRel);
    assert.ok(fs.existsSync(abs), `Missing precache asset referenced in sw.js: ${entry}`);
  }
});

test('Grid placement (multiple copies), move/sell, 30s build countdown, defender heal & non-regenerating Ryder HP', () => {
  const state = Rules.createInitialGameStatePure();
  assert.equal(state.phase, 'build');
  assert.equal(state.buildTimerSec, 30);

  // Can place multiple copies of Robo-Dog on different open tiles
  const p1 = Rules.placeUnitOnGridPure(state, 'robo_dog', 1, 1);
  const p2 = Rules.placeUnitOnGridPure(state, 'robo_dog', 2, 1);
  assert.equal(p1.ok, true);
  assert.equal(p2.ok, true);
  assert.equal(state.placements.length, 2);

  // Cannot stack on occupied tile
  const pDup = Rules.placeUnitOnGridPure(state, 'cali', 1, 1);
  assert.equal(pDup.ok, false);
  assert.equal(pDup.reason, 'tile-occupied');

  // Move and sell
  const mv = Rules.movePlacementPure(state, p2.placement.uid, 3, 2);
  assert.equal(mv.ok, true);
  assert.equal(mv.placement.col, 3);
  const goldBeforeSell = state.gold;
  const sell = Rules.sellPlacementPure(state, mv.placement.uid);
  assert.equal(sell.ok, true);
  assert.ok(state.gold > goldBeforeSell);

  // 30s build countdown triggers combat automatically
  for (let i = 0; i < 305; i++) {
    Rules.stepBattlePure(state, 0.1);
  }
  assert.equal(state.phase, 'combat');

  // Simulate wave 1 victory while Ryder has taken partial damage AND a defender was KO'd
  state.ryderHp = state.ryderMaxHp - 50;
  p1.placement.alive = false;
  p1.placement.hp = 0;
  state.spawnQueue = [];
  state.enemies = [];
  Rules.stepBattlePure(state, 0.05);

  assert.equal(state.wave, 2);
  assert.equal(state.phase, 'build');
  assert.equal(state.buildTimerSec, 30);
  // Defender respawns & heals to 100%
  assert.equal(p1.placement.alive, true);
  assert.equal(p1.placement.hp, p1.placement.maxHp);
  // Ryder max pool scales up, but damaged HP does NOT regenerate!
  assert.equal(state.ryderMaxHp, Rules.getRyderMaxHpPure(2));
  assert.equal(state.ryderHp, Rules.getRyderMaxHpPure(1) - 50);
  // Trivial/small speed bonus awarded (<= 15% of clearBonus)
  assert.ok(state.lastClearBonus > 0);
  assert.ok(state.lastSpeedBonus <= Math.ceil(state.lastClearBonus * 0.15));
});

test('Difficulty progression: Waves 1-9 pass effortlessly without strategy', () => {
  const state = Rules.createInitialGameStatePure();
  // Unstrategic placement: place cheap random helpers blindly in random back rows
  Rules.placeUnitOnGridPure(state, 'cali', 0, 5);
  Rules.placeUnitOnGridPure(state, 'mandy', 4, 5);
  Rules.placeUnitOnGridPure(state, 'robo_dog', 2, 4);

  for (let w = 1; w <= 9; w++) {
    assert.equal(state.wave, w);
    // Spends leftover gold haphazardly when affordable
    if (state.gold >= 138 && state.placements.length < 10) {
      Rules.placeUnitOnGridPure(state, 'rocky', w % 5, 4);
    } else if (state.gold >= 48 && state.placements.length < 10) {
      Rules.placeUnitOnGridPure(state, 'katie', w % 5, 5);
    }
    Rules.startWaveCombatPure(state);
    simulateCombatToEnd(state, 90);
    assert.equal(state.status, 'playing', `Expected wave ${w} to be easily beatable; Ryder HP=${state.ryderHp}`);
  }
  assert.equal(state.wave, 10);
});

test('Positioning check (Rounds 10-19): Warriors in front preserve squishies far better than squishies in front', () => {
  function runWave16WithLayout(frontTanks) {
    const s = Rules.createInitialGameStatePure();
    s.wave = 16; // Dojo Heavyweights (Warriors: Machamp + Donphan)
    s.ryderMaxHp = Rules.getRyderMaxHpPure(16);
    s.ryderHp = s.ryderMaxHp;
    s.ryderAtk = Rules.getRyderAtkPure(16);
    s.gold = 2000;

    if (frontTanks) {
      // Strategic: Zuma + Rubble up front (row 0), Skye + Chase safely in back (row 4/5)
      Rules.placeUnitOnGridPure(s, 'zuma', 1, 0);
      Rules.placeUnitOnGridPure(s, 'rubble', 3, 0);
      Rules.placeUnitOnGridPure(s, 'skye', 1, 5);
      Rules.placeUnitOnGridPure(s, 'skye', 3, 5);
      Rules.placeUnitOnGridPure(s, 'chase', 2, 4);
    } else {
      // Poor positioning: Squishy Mages/Rangers exposed in row 0, Tanks buried in row 5
      Rules.placeUnitOnGridPure(s, 'skye', 1, 0);
      Rules.placeUnitOnGridPure(s, 'skye', 3, 0);
      Rules.placeUnitOnGridPure(s, 'chase', 2, 0);
      Rules.placeUnitOnGridPure(s, 'zuma', 1, 5);
      Rules.placeUnitOnGridPure(s, 'rubble', 3, 5);
    }
    Rules.startWaveCombatPure(s);
    simulateCombatToEnd(s, 90);
    return {
      ryderHpLeft: s.ryderHp,
      backlineAlive: s.placements.filter((p) => p.alive && (p.unitId === 'skye' || p.unitId === 'chase')).length,
    };
  }

  const good = runWave16WithLayout(true);
  const bad = runWave16WithLayout(false);
  assert.ok(good.backlineAlive >= bad.backlineAlive, `Front tanks should protect backline (${good.backlineAlive} vs ${bad.backlineAlive})`);
  assert.ok(good.ryderHpLeft >= bad.ryderHpLeft, `Strategic front-tank layout should finish with >= Ryder HP (${good.ryderHpLeft} vs ${bad.ryderHpLeft})`);
});

test('Full 30-wave campaign balance -> defeats Wave 30 Rayquaza Boss -> unlocks Endless Wave 31 -> high score until loss', () => {
  const state = Rules.createInitialGameStatePure();

  for (let w = 1; w <= 30; w++) {
    assert.equal(state.wave, w);
    const waveDef = Rules.getWaveDefinitionPure(w);
    // Smart player strategy: place tanks up front (rows 0-2) and triangle-counter DPS in back (rows 3-5)
    // Counter map: warrior enemy -> mage defender (marshall/skye/humdinger)
    //              mage enemy    -> ranger defender (chase/rocky/princess/carlos)
    //              ranger enemy  -> warrior defender (rubble/zuma/captain_turbot)
    const counterClass = Rules.TRIANGLE[waveDef.combatClass]?.weakTo || 'mage';
    const preferredOrder =
      counterClass === 'mage'
        ? ['marshall', 'skye', 'humdinger', 'katie', 'rubble', 'zuma']
        : counterClass === 'ranger'
          ? ['chase', 'rocky', 'princess', 'carlos', 'rubble', 'zuma']
          : ['rubble', 'zuma', 'marshall', 'chase', 'skye'];

    // Upgrade by selling early low-tier helpers once mid/late game rich
    if (w >= 14) {
      const cheapHelpers = state.placements.filter((p) => {
        const u = Rules.DEFENDER_MAP[p.unitId];
        return u && u.tier === 'helper';
      });
      for (const h of cheapHelpers.slice(0, 3)) {
        if (state.gold + Rules.DEFENDER_MAP[h.unitId].cost * 0.8 >= 168) {
          Rules.sellPlacementPure(state, h.uid);
        }
      }
    }

    // Buy units greedily respecting front/back grid zones
    let guard = 0;
    while (guard++ < 15) {
      let placedAny = false;
      for (const unitId of preferredOrder) {
        const u = Rules.DEFENDER_MAP[unitId];
        if (!u || state.gold < u.cost) continue;
        // Skip cheap helpers after wave 10 unless desperate
        if (w > 10 && u.tier === 'helper' && state.gold >= 115) continue;
        const rows = u.combatClass === 'warrior' ? [0, 1, 2, 3, 4, 5] : [4, 5, 3, 2, 1, 0];
        const cols = [2, 1, 3, 0, 4];
        let done = false;
        for (const r of rows) {
          for (const c of cols) {
            if (!Rules.getPlacementAtTilePure(state, c, r)) {
              const res = Rules.placeUnitOnGridPure(state, unitId, c, r);
              if (res.ok) {
                placedAny = true;
                done = true;
                break;
              }
            }
          }
          if (done) break;
        }
        if (done) break;
      }
      if (!placedAny) break;
    }

    Rules.startWaveCombatPure(state);
    simulateCombatToEnd(state, 120);
    assert.equal(
      state.status,
      'playing',
      `Failed at Wave ${w} (${waveDef.title}) with ${state.placements.length} units, ryderHp=${state.ryderHp}, gold=${state.gold}`
    );
  }

  // Beat all 30 waves -> Wave 31 Endless unlocked!
  assert.equal(state.beatStoryMode, true);
  assert.equal(state.wave, Rules.ENDLESS_WAVE_NUM);
  assert.equal(state.phase, 'build');

  // Start Endless Wave 31 and run until inevitable defeat; kills must climb & high score updates!
  Rules.startWaveCombatPure(state);
  simulateCombatToEnd(state, 360);
  assert.equal(state.status, 'gameover', 'Endless mode should eventually overwhelm and trigger gameover');
  assert.ok(state.endlessKills >= 5, `Expected meaningful endless kills, got ${state.endlessKills}`);
  assert.equal(state.bestEndlessKills, state.endlessKills);
});

test('Anti-stuck & anti-collision: Pikachu never freezes out of melee reach and defenders/enemies stay separated', () => {
  const state = Rules.createInitialGameStatePure();
  // Exact setup from user report: Turbot + Robo-Dog in front, Carlos in back vs Pikachu wave
  const robo = Rules.placeUnitOnGridPure(state, 'robo_dog', 1, 1);
  const turbot = Rules.placeUnitOnGridPure(state, 'captain_turbot', 1, 0);
  const carlos = Rules.placeUnitOnGridPure(state, 'carlos', 3, 2);
  assert.equal(robo.ok, true);
  assert.equal(turbot.ok, true);
  assert.equal(carlos.ok, true);

  Rules.startWaveCombatPure(state);

  let minSeenDefSep = Infinity;
  let clearedQuickly = false;
  for (let i = 0; i < 600; i++) {
    Rules.stepBattlePure(state, 0.05);
    if (robo.placement.alive && turbot.placement.alive) {
      const d = Math.hypot(robo.placement.x - turbot.placement.x, robo.placement.z - turbot.placement.z);
      if (d < minSeenDefSep) minSeenDefSep = d;
    }
    // Check enemies stay separated from each other
    for (let a = 0; a < state.enemies.length; a++) {
      for (let b = a + 1; b < state.enemies.length; b++) {
        const ea = state.enemies[a];
        const eb = state.enemies[b];
        if (!ea.alive || !eb.alive) continue;
        const ed = Math.hypot(ea.x - eb.x, ea.z - eb.z);
        assert.ok(ed >= 0.45, `Enemies overlapped too closely: d=${ed}`);
      }
    }
    if (state.phase === 'build' && state.wave === 2) {
      clearedQuickly = true;
      break;
    }
  }

  assert.equal(clearedQuickly, true, `Wave 1 Pikachu stalled or failed to clear! phase=${state.phase}, wave=${state.wave}, enemiesLeft=${state.enemies.length}`);
  assert.ok(minSeenDefSep >= 1.0, `Frontline defenders overlapped too closely: minDist=${minSeenDefSep}`);
});

test('Map-wide aggression radius: backline Rangers advance across the lane to engage instead of sitting idle', () => {
  const state = Rules.createInitialGameStatePure();
  state.gold = 500;
  // Place Warrior tank up front & Ranger far in the back corner (row 5 -> z = 4.7)
  const rubble = Rules.placeUnitOnGridPure(state, 'rubble', 2, 0);
  const carlos = Rules.placeUnitOnGridPure(state, 'carlos', 0, 5);
  assert.equal(rubble.ok, true);
  assert.equal(carlos.ok, true);

  Rules.startWaveCombatPure(state);
  // Keep only 1 slow distant Warrior enemy at the north side of the lane
  state.spawnQueue = [];
  state.enemies = [
    {
      uid: 999,
      speciesId: 'snorunt',
      name: 'Snorunt',
      stage: 1,
      combatClass: 'warrior',
      isBoss: false,
      isLegendary: false,
      x: 2.0,
      z: -11.5,
      hp: 500,
      maxHp: 500,
      atk: 1,
      attackInterval: 1.5,
      range: 1.7,
      speed: 0.4,
      gold: 4,
      scale: 0.9,
      atkCooldown: 1.0,
      faceYaw: 0,
      attackAnimTimer: 0,
      alive: true,
    },
  ];

  const startCarlosZ = carlos.placement.z; // 4.7
  let sawRangerShot = false;
  for (let i = 0; i < 100; i++) {
    Rules.stepBattlePure(state, 0.05);
    if (state.projectiles.some((pr) => pr.fromUnitId === 'carlos')) {
      sawRangerShot = true;
    }
  }

  assert.ok(
    carlos.placement.z < startCarlosZ - 0.5,
    `Backline Carlos must advance north toward distant target (startZ=${startCarlosZ}, endZ=${carlos.placement.z})`
  );
  assert.equal(sawRangerShot, true, 'Carlos should enter firing range and launch projectiles instead of idling');
});

test('Income mechanic: clearing a wave awards 10% interest on unspent currency', () => {
  function clearWaveWithGold(unspentGold) {
    const s = Rules.createInitialGameStatePure();
    s.gold = unspentGold;
    Rules.startWaveCombatPure(s);
    s.spawnQueue = [];
    s.enemies = [];
    s.events = [];
    const goldBeforeClear = s.gold;
    Rules.stepBattlePure(s, 0.05);
    const clearEv = s.events.find((e) => e.type === 'clear');
    return { s, goldBeforeClear, clearEv };
  }

  const rich = clearWaveWithGold(200);
  const broke = clearWaveWithGold(0);

  assert.equal(rich.s.lastInterestBonus, 20);
  assert.equal(broke.s.lastInterestBonus, 0);
  assert.equal(rich.clearEv.interestBonus, 20);
  assert.equal(broke.clearEv.interestBonus, 0);
  assert.equal(
    rich.s.gold - rich.goldBeforeClear,
    broke.s.gold - broke.goldBeforeClear + 20,
    'Wave clear should award exact 10% saved-gold interest delta'
  );
});

test('Mini-boss scale & HP rules, +95% total Pokémon scale (+30% then +50%), +30% HP, and -50% spawn kill gold', () => {
  assert.equal(Rules.POKEMON_SIZE_MULT, 1.95);
  assert.equal(Rules.ENEMY_HP_DIFFICULTY_MULT, 1.3);
  assert.equal(Rules.SPAWN_GOLD_MULT, 0.5);

  function spawnFirstForWave(w) {
    const s = Rules.createInitialGameStatePure();
    s.wave = w;
    Rules.startWaveCombatPure(s);
    Rules.stepBattlePure(s, 0.05);
    return s.enemies[0];
  }

  const pika = spawnFirstForWave(1);
  const zard = spawnFirstForWave(5);
  const raichuBoss = spawnFirstForWave(10);
  const lugia = spawnFirstForWave(15);
  const blastoiseBoss = spawnFirstForWave(20);
  const mewtwo = spawnFirstForWave(25);
  const rayBoss = spawnFirstForWave(30);

  // 1.95x total scale and -50% kill gold verified on Wave 1 Pikachu
  assert.ok(Math.abs(pika.scale - Rules.POKEMON_MAP.pikachu.scale * 1.95) < 0.01);
  assert.equal(pika.gold, Math.floor(Rules.POKEMON_MAP.pikachu.gold * 0.5));
  assert.equal(pika.maxHp, Math.round(Rules.POKEMON_MAP.pikachu.baseHp * Rules.WAVES[0].hpMult * 1.3));

  // Mini-bosses are strictly bigger than normal Stage 2s yet smaller than full Mega Bosses!
  const normalCharizardScale = Rules.POKEMON_MAP.charizard.scale * 1.95;
  assert.ok(zard.scale > normalCharizardScale, 'Mini-boss Charizard should be larger than normal Charizard');
  assert.ok(zard.scale < raichuBoss.scale, 'Mini-boss Charizard must be smaller than Mega Boss');
  assert.ok(lugia.scale > normalCharizardScale && lugia.scale < blastoiseBoss.scale, 'Lugia scale must sit between normal Stage 2 and Mega Boss');
  assert.ok(mewtwo.scale > Rules.POKEMON_MAP.mewtwo.scale * 1.95, 'Mini-boss Mewtwo should be larger than normal size');
  assert.ok(mewtwo.scale < blastoiseBoss.scale && mewtwo.scale < rayBoss.scale, 'Mewtwo must be smaller than full Mega Boss');
  assert.ok(mewtwo.maxHp >= 4500, `Mini-boss Mewtwo needs a hefty HP pool (got ${mewtwo.maxHp})`);
});

test('Ranged units keep moving after killing first target to re-acquire and fire at next distant enemy', () => {
  const state = Rules.createInitialGameStatePure();
  state.gold = 500;
  const carlos = Rules.placeUnitOnGridPure(state, 'carlos', 2, 5); // Starts at z = +4.7
  assert.equal(carlos.ok, true);
  Rules.startWaveCombatPure(state);
  state.spawnQueue = [];
  state.enemies = [
    {
      uid: 1001, speciesId: 'pikachu', name: 'Pikachu A', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, isLegendary: false,
      x: 0, z: -2.0, hp: 10, maxHp: 10, atk: 1, attackInterval: 2, range: 1.5, speed: 0.05,
      gold: 2, scale: 1.1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
    {
      uid: 1002, speciesId: 'pikachu', name: 'Pikachu B', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, isLegendary: false,
      x: 0, z: -12.0, hp: 400, maxHp: 400, atk: 1, attackInterval: 2, range: 1.5, speed: 0.05,
      gold: 2, scale: 1.1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
  ];

  let zAfterFirstKill = null;
  let hitSecondTarget = false;
  for (let i = 0; i < 160; i++) {
    Rules.stepBattlePure(state, 0.05);
    const e1 = state.enemies.find((e) => e.uid === 1001);
    const e2 = state.enemies.find((e) => e.uid === 1002);
    if (!e1 && zAfterFirstKill === null) {
      zAfterFirstKill = carlos.placement.z;
    }
    if (e2 && e2.hp < e2.maxHp) {
      hitSecondTarget = true;
      break;
    }
  }

  assert.ok(zAfterFirstKill !== null, 'Carlos should kill the first target');
  assert.equal(hitSecondTarget, true, 'Carlos should resume moving north and hit the second distant target');
  assert.ok(
    carlos.placement.z < zAfterFirstKill - 2.0,
    `Carlos must advance significantly toward target #2 after killing target #1 (after1=${zAfterFirstKill}, finalZ=${carlos.placement.z})`
  );
});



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

  assert.equal(Rules.DEFENDER_MAP.cali.hp, 33);
  assert.equal(Rules.DEFENDER_MAP.robo_dog.hp, 102);
  assert.equal(Rules.DEFENDER_MAP.rubble.hp, 608);
  assert.equal(Rules.DEFENDER_MAP.marshall.hp, 432);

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

  // Verify Gholdengo Finale only spawns gholdengo and configures Wave 31
  for (let t = 0; t < 120; t += 10) {
    for (let c = 0; c < 5; c++) {
      assert.equal(Rules.pickEndlessSpeciesPure(t, c), 'gholdengo');
    }
  }

  const finale = Rules.getWaveDefinitionPure(31);
  assert.equal(finale.isEndless, true);
  assert.equal(finale.wave, Rules.ENDLESS_WAVE_NUM);
  assert.equal(finale.title, 'Gholdengo Finale');
  assert.equal(finale.combatClass, 'ranger');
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

test('Grid placement (multiple copies), move/sell, 30s build countdown, defender heal & Ryder HP pool delta', () => {
  assert.equal(Rules.STARTING_GOLD, 72);
  assert.equal(Rules.SPAWN_GOLD_MULT, 0.25);
  assert.equal(Rules.SHINY_CHANCE, 0.05);

  const state = Rules.createInitialGameStatePure();
  assert.equal(state.gold, 72);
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
  // Ryder max pool scales up AND current HP increases by exact pool increase!
  assert.equal(state.ryderMaxHp, Rules.getRyderMaxHpPure(2));
  assert.equal(state.ryderHp, Rules.getRyderMaxHpPure(2) - 50);
  // Trivial/small speed bonus awarded (<= 15% of clearBonus)
  assert.ok(state.lastClearBonus > 0);
  assert.ok(state.lastSpeedBonus <= Math.ceil(state.lastClearBonus * 0.15));
});

test('Shiny spawns ~1/20 (5%) rate and defeated Pokémon are pruned from state.enemies immediately', () => {
  const s = Rules.createInitialGameStatePure();
  const wave1 = Rules.getWaveDefinitionPure(1);
  let seed = 424242;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let shinyCount = 0;
  const samples = 2000;
  for (let i = 0; i < samples; i++) {
    const enemy = Rules.createEnemyFromSpec(s, 'pikachu', wave1, i % 5, 6, 1.0, rng);
    if (enemy.isShiny) shinyCount += 1;
  }
  assert.ok(shinyCount >= 65 && shinyCount <= 145, `Expected ~100/2000 (5%) shinies, got ${shinyCount}`);

  // Also ensure dead enemies are pruned even on the same step as gameover
  const gs = Rules.createInitialGameStatePure();
  Rules.startWaveCombatPure(gs);
  gs.spawnQueue = [];
  gs.ryderHp = 5;
  gs.enemies = [
    {
      uid: 7001, speciesId: 'pikachu', name: 'Pikachu A', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, isLegendary: false, isShiny: false,
      x: 0, z: Rules.RYDER_Z - 1.2, hp: 0, maxHp: 50, atk: 5, attackInterval: 1,
      range: 1.5, speed: 1, gold: 1, scale: 1, atkCooldown: 0, faceYaw: 0, attackAnimTimer: 0, alive: false,
    },
    {
      uid: 7002, speciesId: 'snorunt', name: 'Snorunt B', stage: 1, combatClass: 'warrior',
      isBoss: false, isMiniBoss: false, isLegendary: false, isShiny: false,
      x: 0, z: Rules.RYDER_Z - 1.0, hp: 100, maxHp: 100, atk: 50, attackInterval: 1,
      range: 2.0, speed: 1, gold: 1, scale: 1, atkCooldown: 0, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
  ];
  Rules.stepBattlePure(gs, 0.05);
  assert.equal(gs.status, 'gameover');
  assert.ok(gs.enemies.every((e) => e.alive), 'All defeated Pokémon must be removed from state.enemies');
});

test('Difficulty progression: Waves 1-10 are beatable spending ~70% of gold regardless of unit choice', () => {
  const strategies = ['cali', 'mandy', 'robo_dog', 'carlos', 'katie', 'random'];
  const affordableIds = ['cali', 'mandy', 'robo_dog', 'carlos', 'katie', 'captain_turbot', 'princess', 'humdinger'];
  for (const strat of strategies) {
    const s = Rules.createInitialGameStatePure();
    let seed = 1337;
    const nextRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const openCols = [2, 1, 3, 0, 4];
    const openRows = [3, 4, 2, 5, 1, 0];

    for (let w = 1; w <= 10; w++) {
      assert.equal(s.wave, w);
      let budgetToSpend = Math.floor(s.gold * 0.70);
      let placed = 0;
      while (placed++ < 10) {
        const candidates = strat === 'random'
          ? affordableIds.filter((id) => Rules.DEFENDER_MAP[id].cost <= budgetToSpend)
          : [strat];
        if (candidates.length === 0) break;
        const unitId = strat === 'random'
          ? candidates[Math.floor(nextRng() * candidates.length)]
          : strat;
        const cost = Rules.DEFENDER_MAP[unitId].cost;
        if (cost > budgetToSpend || cost > s.gold) break;
        let spot = null;
        for (const r of openRows) {
          for (const c of openCols) {
            if (!Rules.getPlacementAtTilePure(s, c, r)) {
              spot = { c, r };
              break;
            }
          }
          if (spot) break;
        }
        if (!spot) break;
        const res = Rules.placeUnitOnGridPure(s, unitId, spot.c, spot.r);
        if (!res.ok) break;
        budgetToSpend -= cost;
      }
      Rules.startWaveCombatPure(s);
      simulateCombatToEnd(s, 120);
      assert.equal(s.status, 'playing', `Waves 1-10 should clear at 70% gold spend for unit=${strat} (failed wave ${w}, ryderHp=${s.ryderHp})`);
    }
    assert.equal(s.wave, 11);
  }
});

test('Positioning requirement (Waves 11-20): Tanks in front clear Wave 20 while squishies in front or no tanks fail', () => {
  function runWaves1To20(mode) {
    const s = Rules.createInitialGameStatePure();
    const w1To10Order = mode === 'no_tanks'
      ? ['cali', 'mandy', 'carlos', 'katie', 'princess', 'skye', 'chase']
      : ['cali', 'robo_dog', 'carlos', 'katie', 'zuma', 'skye', 'chase', 'rubble'];

    for (let w = 1; w <= 20; w++) {
      const order = w <= 10
        ? w1To10Order
        : (mode === 'no_tanks'
          ? ['skye', 'chase', 'rocky', 'princess', 'katie', 'carlos']
          : ['zuma', 'rubble', 'skye', 'chase', 'rocky', 'humdinger']);

      let guard = 0;
      while (guard++ < 15) {
        let bought = false;
        for (const uid of order) {
          const u = Rules.DEFENDER_MAP[uid];
          if (!u || s.gold < u.cost) continue;
          if (w > 10 && u.tier === 'helper' && s.gold >= 100) continue;
          let rows;
          if (mode === 'tanks_front') {
            rows = u.combatClass === 'warrior' ? [0, 1, 2] : [4, 5, 3];
          } else if (mode === 'squishy_front') {
            rows = u.combatClass === 'warrior' ? [5, 4] : [0, 1, 2, 3];
          } else {
            rows = [1, 2, 3, 4, 5];
          }
          let placed = false;
          for (const r of rows) {
            for (const c of [2, 1, 3, 0, 4]) {
              if (!Rules.getPlacementAtTilePure(s, c, r)) {
                const res = Rules.placeUnitOnGridPure(s, uid, c, r);
                if (res.ok) {
                  bought = true;
                  placed = true;
                  break;
                }
              }
            }
            if (placed) break;
          }
          if (placed) break;
        }
        if (!bought) break;
      }
      Rules.startWaveCombatPure(s);
      simulateCombatToEnd(s, 140);
      if (s.status !== 'playing') {
        return { passed: false, failedWave: w, ryderHp: s.ryderHp };
      }
    }
    return { passed: true, failedWave: null, ryderHp: s.ryderHp };
  }

  const tanksFront = runWaves1To20('tanks_front');
  const squishyFront = runWaves1To20('squishy_front');
  const noTanks = runWaves1To20('no_tanks');

  assert.equal(tanksFront.passed, true, `Tanks in front must clear Waves 11-20 (failed at wave ${tanksFront.failedWave})`);
  assert.equal(squishyFront.passed, false, 'Putting squishies in front on Waves 11-20 must lose without tanks shielding them');
  assert.equal(noTanks.passed, false, 'Skipping Tanks on Waves 11-20 must lose');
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
        ? ['marshall', 'skye', 'humdinger', 'katie', 'rubble', 'zuma', 'captain_turbot']
        : counterClass === 'ranger'
          ? ['chase', 'rocky', 'princess', 'carlos', 'rubble', 'zuma', 'captain_turbot']
          : ['rubble', 'zuma', 'captain_turbot', 'marshall', 'chase', 'skye'];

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
  state.gold = 200;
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
  assert.equal(Rules.SPAWN_GOLD_MULT, 0.25);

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

  // 1.95x total scale and halved kill gold verified on Wave 1 Pikachu
  assert.ok(Math.abs(pika.scale - Rules.POKEMON_MAP.pikachu.scale * 1.95) < 0.01);
  assert.equal(pika.gold, Math.max(1, Math.round(Rules.POKEMON_MAP.pikachu.gold * Rules.SPAWN_GOLD_MULT)));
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

test('Boss & Mini-Boss enlarged hitboxes and ranges keep Paw Patrol units from going underneath them', () => {
  for (const w of [5, 10, 15, 20, 25, 30]) {
    const s = Rules.createInitialGameStatePure();
    s.gold = 9999;
    s.wave = w;
    // Place melee Warrior tanks + Rangers right in the center lane where the Boss marches
    const rubble = Rules.placeUnitOnGridPure(s, 'rubble', 2, 0);
    const zuma = Rules.placeUnitOnGridPure(s, 'zuma', 2, 1);
    const chase = Rules.placeUnitOnGridPure(s, 'chase', 2, 3);
    assert.equal(rubble.ok, true);
    assert.equal(zuma.ok, true);
    assert.equal(chase.ok, true);

    Rules.startWaveCombatPure(s);
    Rules.stepBattlePure(s, 0.05);

    const featured = s.enemies.find((e) => e.isBoss || e.isMiniBoss);
    assert.ok(featured, `Wave ${w} must spawn a featured Boss or Mini-Boss`);
    const baseProto = Rules.POKEMON_MAP[featured.speciesId];
    const minExpectedHitRadius = featured.isBoss ? 1.9 : 1.38;
    assert.ok(
      featured.hitRadius >= minExpectedHitRadius,
      `Wave ${w} ${featured.name} hitRadius=${featured.hitRadius} should be >= ${minExpectedHitRadius}`
    );
    assert.ok(
      featured.range >= baseProto.range + minExpectedHitRadius * 0.9,
      `Wave ${w} ${featured.name} range=${featured.range} should exceed base range ${baseProto.range} by hitbox margin`
    );

    const minAllowedDist = featured.hitRadius + 0.7;
    let sawRubbleEngage = false;
    for (let step = 0; step < 260; step++) {
      Rules.stepBattlePure(s, 0.05);
      if (!featured.alive || s.phase !== 'combat' || s.status !== 'playing') break;
      for (const pl of s.placements) {
        if (!pl.alive) continue;
        const d = Math.hypot(pl.x - featured.x, pl.z - featured.z);
        assert.ok(
          d >= minAllowedDist - 0.05,
          `Wave ${w}: ${pl.unitId} walked underneath ${featured.name} (dist=${d.toFixed(2)} < minAllowed=${minAllowedDist.toFixed(2)})`
        );
      }
      if (rubble.placement.alive && rubble.placement.animState === 'attack') {
        sawRubbleEngage = true;
      }
    }
    assert.equal(sawRubbleEngage, true, `Wave ${w}: frontline melee unit should engage ${featured.name} at hitbox edge`);
  }
});

test('Eliminated Paw Patrol unit emits defenderKo and battleScene removes !pl.alive defenders from the battlefield', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  const cali = Rules.placeUnitOnGridPure(s, 'cali', 2, 0);
  assert.equal(cali.ok, true);
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];
  s.enemies = [
    {
      uid: s.nextEnemyUid++,
      speciesId: 'charizard',
      name: 'Charizard',
      stage: 2,
      combatClass: 'warrior',
      isBoss: false,
      isMiniBoss: false,
      isLegendary: false,
      isShiny: false,
      x: cali.placement.x,
      z: cali.placement.z - 0.9,
      hp: 5000,
      maxHp: 5000,
      atk: 5000,
      attackInterval: 0.4,
      range: 3.0,
      hitRadius: 0,
      speed: 2.0,
      gold: 10,
      scale: 1.5,
      atkCooldown: 0,
      faceYaw: 0,
      attackAnimTimer: 0,
      alive: true,
    },
  ];
  for (let i = 0; i < 20 && cali.placement.alive; i++) {
    Rules.stepBattlePure(s, 0.05);
  }
  assert.equal(cali.placement.alive, false, 'Paw Patrol unit should be eliminated by lethal damage');
  assert.ok(
    s.events.some((ev) => ev.type === 'defenderKo' && ev.uid === cali.placement.uid),
    'Eliminated Paw Patrol unit should emit defenderKo event'
  );

  const sceneSrc = fs.readFileSync(path.join(gameDir, 'js/battleScene.js'), 'utf8');
  assert.match(
    sceneSrc,
    /syncDefenderEntities[\s\S]*?if\s*\(!pl\.alive\)\s*continue;/,
    'syncDefenderEntities must skip !pl.alive so eliminated Paw Patrol units are removed from the battlefield'
  );
});

test('3rd evolution (+100%), Legendary (+200%), Mega Blastoise (+500%), Mega Rayquaza (+1000%) HP scaling and Mini-Boss escort classes', () => {
  const thirdEvos = Rules.POKEMON_CATALOG.filter((p) => p.isThirdEvo);
  const legendaries = Rules.POKEMON_CATALOG.filter((p) => p.isLegendary);
  assert.equal(thirdEvos.length, 28, 'Expected 28 3rd-evolution Pokémon');
  assert.equal(legendaries.length, 14, 'Expected 14 Legendary Pokémon');
  assert.equal(Rules.POKEMON_MAP.machamp.baseHp, 840);
  assert.equal(Rules.POKEMON_MAP.charizard.baseHp, 650);
  assert.equal(Rules.POKEMON_MAP.lugia.baseHp, 4800);
  assert.equal(Rules.POKEMON_MAP.mewtwo.baseHp, 4140);
  assert.equal(Rules.POKEMON_MAP['mega-blastoise'].baseHp, 9360);
  assert.equal(Rules.POKEMON_MAP['mega-rayquaza'].baseHp, 20350);

  for (const wNum of [5, 15, 25]) {
    const waveDef = Rules.getWaveDefinitionPure(wNum);
    const bossSpec = Rules.POKEMON_MAP[waveDef.miniBossId];
    assert.ok(bossSpec, `Missing miniBoss spec on wave ${wNum}`);
    const escorts = waveDef.spawns.filter((g) => g.id !== waveDef.miniBossId);
    assert.ok(escorts.length >= 1, `Mini-Boss wave ${wNum} needs non-boss summons`);
    for (const g of escorts) {
      const esc = Rules.POKEMON_MAP[g.id];
      if (bossSpec.combatClass === 'warrior') {
        assert.ok(
          esc.combatClass === 'ranger' || esc.combatClass === 'mage',
          `Wave ${wNum} warrior mini-boss escort ${esc.speciesId} must be ranger or mage`
        );
      } else {
        assert.equal(
          esc.combatClass,
          'warrior',
          `Wave ${wNum} ${bossSpec.combatClass} mini-boss escort ${esc.speciesId} must be warrior`
        );
      }
    }
  }
});

test('Gholdengo Finale spawns 1x -> 2x -> 3x Gholdengo cycles, each +1 count and +30% stats after elimination', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  s.wave = Rules.ENDLESS_WAVE_NUM;
  s.beatStoryMode = true;
  // Strong frontline so defenders survive through 3 cycles cleanly
  Rules.placeUnitOnGridPure(s, 'rubble', 2, 0);
  Rules.placeUnitOnGridPure(s, 'zuma', 1, 0);
  Rules.placeUnitOnGridPure(s, 'zuma', 3, 0);
  Rules.placeUnitOnGridPure(s, 'chase', 2, 3);
  Rules.placeUnitOnGridPure(s, 'marshall', 1, 3);

  Rules.startWaveCombatPure(s);
  assert.equal(s.endlessCycle, 1);

  // Step 1: Cycle 1 spawns exactly 1 Gholdengo at 1.0x normal strength
  Rules.stepBattlePure(s, 0.05);
  assert.equal(s.enemies.length, 1);
  assert.equal(s.spawnQueue.length, 0);
  const c1Enemy = s.enemies[0];
  assert.equal(c1Enemy.speciesId, 'gholdengo');
  const c1Hp = c1Enemy.maxHp;
  const c1Atk = c1Enemy.atk;
  assert.equal(c1Hp, Math.round(Rules.POKEMON_MAP.gholdengo.baseHp * Rules.ENEMY_HP_DIFFICULTY_MULT));
  assert.equal(c1Atk, Rules.POKEMON_MAP.gholdengo.baseAtk);

  // Verify Cycle 2 does NOT spawn until Cycle 1 Gholdengo is eliminated
  Rules.stepBattlePure(s, 0.05);
  assert.equal(s.endlessCycle, 1);

  // Eliminate Cycle 1 and step to trigger Cycle 2
  c1Enemy.hp = 0;
  c1Enemy.alive = false;
  Rules.stepBattlePure(s, 0.05);
  assert.equal(s.endlessCycle, 2, 'Cycle 2 should begin once Cycle 1 Gholdengo is eliminated');

  // Drain Cycle 2 spawn queue (staggered 0.32s) without advancing to Cycle 3 yet
  const cycle2Enemies = [];
  const seenUids = new Set();
  for (let i = 0; i < 20 && (s.spawnQueue.length > 0 || cycle2Enemies.length < 2); i++) {
    Rules.stepBattlePure(s, 0.05);
    for (const e of s.enemies) {
      if (!seenUids.has(e.uid)) {
        seenUids.add(e.uid);
        cycle2Enemies.push(e);
        // Freeze its combat movement/damage while draining queue so Cycle 2 completes cleanly
        e.hp = e.maxHp * 10;
      }
    }
  }
  assert.equal(cycle2Enemies.length, 2, 'Cycle 2 must spawn 2 Gholdengo');
  assert.equal(s.endlessCycle, 2, 'Cycle 3 must wait until all Cycle 2 Gholdengo are eliminated');
  for (const e of cycle2Enemies) {
    assert.equal(e.speciesId, 'gholdengo');
    assert.equal(e.maxHp, Math.round(Rules.POKEMON_MAP.gholdengo.baseHp * Rules.ENEMY_HP_DIFFICULTY_MULT * 1.3));
    assert.equal(e.atk, Math.round(Rules.POKEMON_MAP.gholdengo.baseAtk * 1.3));
    assert.ok(Math.abs(e.maxHp / c1Hp - 1.3) < 0.02, `Cycle 2 HP ratio ${e.maxHp / c1Hp} should be ~1.3x`);
    assert.ok(Math.abs(e.atk / c1Atk - 1.3) < 0.03, `Cycle 2 ATK ratio ${e.atk / c1Atk} should be ~1.3x`);
  }

  // Eliminate all Cycle 2 Gholdengos -> triggers Cycle 3 (3x at 1.69x strength)
  for (const e of s.enemies) {
    e.hp = 0;
    e.alive = false;
  }
  Rules.stepBattlePure(s, 0.05);
  assert.equal(s.endlessCycle, 3, 'Cycle 3 should begin once Cycle 2 Gholdengos are eliminated');

  const cycle3Enemies = [];
  for (let i = 0; i < 30 && (s.spawnQueue.length > 0 || cycle3Enemies.length < 3); i++) {
    Rules.stepBattlePure(s, 0.05);
    for (const e of s.enemies) {
      if (!seenUids.has(e.uid)) {
        seenUids.add(e.uid);
        cycle3Enemies.push(e);
      }
    }
  }
  assert.equal(cycle3Enemies.length, 3, 'Cycle 3 must spawn 3 Gholdengo');
  const c2Hp = cycle2Enemies[0].maxHp;
  const c2Atk = cycle2Enemies[0].atk;
  for (const e of cycle3Enemies) {
    assert.equal(e.speciesId, 'gholdengo');
    assert.ok(Math.abs(e.maxHp / c2Hp - 1.3) < 0.02, `Cycle 3 HP ratio ${e.maxHp / c2Hp} should be ~1.3x Cycle 2`);
    assert.ok(Math.abs(e.atk / c2Atk - 1.3) < 0.03, `Cycle 3 ATK ratio ${e.atk / c2Atk} should be ~1.3x Cycle 2`);
  }
});


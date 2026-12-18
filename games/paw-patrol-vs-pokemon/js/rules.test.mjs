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

test('All Pokémon species exist in species.js (or custom GLB for Scyther); evolution tiers per wave bracket; 40 waves + Wave 41 Finale', () => {
  const validSpecies = loadPokemonSpeciesIds();
  assert.ok(validSpecies.size >= 150);

  for (const p of Rules.POKEMON_CATALOG) {
    if (p.speciesId === 'scyther') {
      const scytherAbs = path.resolve(repoRoot, 'models/pokemon/pokemon_sv_scyther.glb');
      assert.ok(fs.existsSync(scytherAbs), 'Missing custom Scyther GLB at /models/pokemon/pokemon_sv_scyther.glb');
    } else {
      assert.ok(validSpecies.has(p.speciesId), `Species ${p.speciesId} missing from species.js`);
    }
  }

  assert.equal(Rules.MAX_STORY_WAVES, 40);
  assert.equal(Rules.ENDLESS_WAVE_NUM, 41);
  assert.equal(Rules.WAVES.length, 40);

  let sawPseudoOrLegendary31To40 = false;
  for (let i = 0; i < 40; i++) {
    const w = Rules.WAVES[i];
    const waveNum = i + 1;
    assert.equal(w.wave, waveNum);
    assert.ok(w.spawns.length >= 1);
    const miniBossList = Array.isArray(w.miniBossIds) ? w.miniBossIds : (w.miniBossId ? [w.miniBossId] : []);

    for (const s of w.spawns) {
      const spec = Rules.POKEMON_MAP[s.id];
      assert.ok(spec, `Wave ${w.wave} spawn ${s.id} missing from POKEMON_MAP`);
      if (s.id !== 'scyther') {
        assert.ok(validSpecies.has(s.id), `Wave ${w.wave} spawn ${s.id} missing from species.js`);
      }
      // Mewtwo ONLY on Wave 35; Lugia ONLY on Wave 25
      if (s.id === 'mewtwo') {
        assert.equal(waveNum, 35, `Mewtwo must ONLY appear on Wave 35 (found on Wave ${waveNum})`);
      }
      if (s.id === 'lugia') {
        assert.equal(waveNum, 25, `Lugia must ONLY appear on Wave 25 (found on Wave ${waveNum})`);
      }

      const isFeaturedMiniBossSpawn = Boolean(w.isMiniBoss && miniBossList.includes(s.id));
      const isBossUnit = Boolean(w.isBoss && (s.id === w.bossId || s.id === w.spawns[0].id));

      if (waveNum <= 10 && !isBossUnit && !isFeaturedMiniBossSpawn) {
        assert.equal(spec.stage, 1, `Wave ${waveNum} (${s.id}) must use Stage 1 Pokémon only`);
      } else if (waveNum >= 11 && waveNum <= 20 && !isBossUnit && !isFeaturedMiniBossSpawn) {
        assert.ok(
          spec.stage === 1 || spec.isMiddleEvo,
          `Wave ${waveNum} (${s.id}) must only use middle-evolution or Stage 1 Pokémon`
        );
      } else if (waveNum >= 21 && waveNum <= 30 && !isBossUnit && !isFeaturedMiniBossSpawn) {
        assert.ok(
          !spec.isPseudo && !spec.isLegendary && !spec.isMythical,
          `Wave ${waveNum} (${s.id}) must not contain pseudo-legendary or legendary Pokémon`
        );
      } else if (waveNum >= 31 && waveNum <= 40 && !isBossUnit) {
        assert.ok(
          spec.isPseudo || spec.isLegendary || spec.isMythical,
          `Wave ${waveNum} (${s.id}) must only use pseudo-legendary, legendary, or mythical Pokémon`
        );
        sawPseudoOrLegendary31To40 = true;
      }

      if (!isBossUnit) {
        assert.ok(!spec.isMega, `Non-boss spawn on Wave ${waveNum} (${s.id}) must NEVER be a Mega`);
      }
    }

    if (waveNum % 10 === 0) {
      assert.equal(w.isBoss, true, `Wave ${waveNum} must be a boss round`);
      if (waveNum === 30) {
        assert.ok(w.spawns.length > 1, 'Wave 30 Mega Gardevoir must be surrounded by Fairy escorts');
      } else {
        assert.equal(w.spawns.length, 1);
        assert.equal(w.spawns[0].count, 1);
      }
      assert.equal(Rules.POKEMON_MAP[w.spawns[0].id].isMega, true, `Boss Wave ${waveNum} lead must be a Mega`);
    } else if (waveNum === 5 || waveNum === 15 || waveNum === 25 || waveNum === 35) {
      assert.equal(w.isMiniBoss, true, `Wave ${waveNum} must be a Mini-Boss round`);
      assert.ok(!w.isBoss);
      if (waveNum === 15) {
        assert.equal(w.spawns.length, 2, 'Wave 15 must have ONLY Tyranitar & Dragonite');
        assert.deepEqual(w.spawns.map((g) => g.id).sort(), ['dragonite', 'tyranitar']);
        assert.equal(w.spawns[0].count, 1);
        assert.equal(w.spawns[1].count, 1);
      } else {
        assert.ok(w.spawns.length >= 2, `Mini-Boss Wave ${waveNum} must include escort enemies in addition to the Mini-Boss`);
        const totalCount = w.spawns.reduce((acc, g) => acc + g.count, 0);
        assert.ok(totalCount >= 5, `Mini-Boss Wave ${waveNum} should field a full wave alongside the Mini-Boss (got ${totalCount})`);
        const mbGroup = w.spawns.find((g) => g.id === w.miniBossId);
        assert.ok(mbGroup && mbGroup.count === 1, `Mini-Boss Wave ${waveNum} must include 1 featured Mini-Boss (${w.miniBossId})`);
      }
    } else {
      assert.ok(!w.isBoss, `Wave ${waveNum} should not be a boss round`);
      assert.ok(!w.isMiniBoss, `Wave ${waveNum} should not be a mini-boss round`);
    }
  }

  assert.equal(sawPseudoOrLegendary31To40, true, 'Waves 31-40 should feature Pseudo-Legendary, Legendary & Mythical Pokémon');

  // Verify exact requested Boss, Special & Mini-Boss assignments
  assert.equal(Rules.WAVES[4].miniBossId, 'charizard');
  assert.equal(Rules.WAVES[6].spawns[0].id, 'scyther');
  assert.equal(Rules.WAVES[9].spawns[0].id, 'mega-raichu-y');
  assert.equal(Rules.WAVES[9].combatClass, 'mage');
  assert.deepEqual(Rules.WAVES[14].miniBossIds, ['tyranitar', 'dragonite']);
  assert.equal(Rules.WAVES[19].spawns[0].id, 'mega-blastoise');
  assert.equal(Rules.WAVES[19].combatClass, 'warrior');
  assert.equal(Rules.WAVES[24].miniBossId, 'lugia');
  assert.equal(Rules.WAVES[29].spawns[0].id, 'mega-gardevoir');
  assert.equal(Rules.WAVES[29].combatClass, 'mage');
  assert.equal(Rules.WAVES[34].miniBossId, 'mewtwo');
  assert.equal(Rules.WAVES[39].spawns[0].id, 'mega-rayquaza');
  assert.equal(Rules.WAVES[39].combatClass, 'ranger');

  // Verify Gholdengo Finale only spawns gholdengo and configures Wave 41
  for (let t = 0; t < 120; t += 10) {
    for (let c = 0; c < 5; c++) {
      assert.equal(Rules.pickEndlessSpeciesPure(t, c), 'gholdengo');
    }
  }

  const finale = Rules.getWaveDefinitionPure(41);
  assert.equal(finale.isEndless, true);
  assert.equal(finale.wave, Rules.ENDLESS_WAVE_NUM);
  assert.equal(finale.title, 'Gholdengo Finale');
  assert.equal(finale.combatClass, 'ranger');
});

test('All local assets in index.html, manifest.webmanifest, sw.js, and DEFENDER_UNITS exist on disk', () => {
  for (const u of Rules.DEFENDER_UNITS) {
    const abs = path.resolve(repoRoot, u.modelUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(abs), `Missing defender GLB for ${u.id}: ${u.modelUrl}`);
    if (u.mighty && u.mighty.modelUrl) {
      const mightyAbs = path.resolve(repoRoot, u.mighty.modelUrl.replace(/^\//, ''));
      assert.ok(fs.existsSync(mightyAbs), `Missing Mighty Pup GLB for ${u.id}: ${u.mighty.modelUrl}`);
    }
    const portraitAbs = path.resolve(gameDir, `assets/portraits/${u.id}.png`);
    assert.ok(fs.existsSync(portraitAbs), `Missing 3D portrait PNG for ${u.id}: assets/portraits/${u.id}.png`);
  }
  const ryderAbs = path.resolve(repoRoot, Rules.RYDER_KING_CONFIG.modelUrl.replace(/^\//, ''));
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

test('Grid placement (multiple copies), move/sell, 60s build countdown, defender heal & Ryder HP pool delta', () => {
  assert.equal(Rules.STARTING_GOLD, 72);
  assert.equal(Rules.SPAWN_GOLD_MULT, 0.25);
  assert.equal(Rules.SHINY_CHANCE, 0.01);
  assert.equal(Rules.BUILD_DURATION_SEC, 60);

  const state = Rules.createInitialGameStatePure();
  assert.equal(state.gold, 72);
  assert.equal(state.phase, 'build');
  assert.equal(state.buildTimerSec, 60);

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

  // 60s build countdown triggers combat automatically
  for (let i = 0; i < 605; i++) {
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
  assert.equal(state.buildTimerSec, 60);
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

test('Shiny spawns ~1/100 (1%) rate per spawn with default Math.random and defeated Pokémon are pruned', () => {
  const s = Rules.createInitialGameStatePure();
  const wave1 = Rules.getWaveDefinitionPure(1);
  let seed = 424242;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let shinyCount = 0;
  const samples = 6000;
  for (let i = 0; i < samples; i++) {
    const enemy = Rules.createEnemyFromSpec(s, 'pikachu', wave1, i % 5, 6, 1.0, rng);
    if (enemy.isShiny) shinyCount += 1;
  }
  assert.ok(shinyCount >= 35 && shinyCount <= 90, `Expected ~60/6000 (1%) shinies, got ${shinyCount}`);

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
  assert.ok(
    !squishyFront.passed || squishyFront.ryderHp < tanksFront.ryderHp * 0.65,
    `Putting squishies in front on Waves 11-20 must either fail or take heavy Ryder damage compared to tanks in front (squishyHp=${squishyFront.ryderHp}, tanksHp=${tanksFront.ryderHp})`
  );
  assert.equal(noTanks.passed, false, 'Skipping Tanks on Waves 11-20 must lose');
});

test('Full 40-wave campaign balance -> affords >= 5 Mighty Pups -> defeats Wave 40 Mega Rayquaza Boss -> unlocks Endless Wave 41', () => {
  const state = Rules.createInitialGameStatePure();

  for (let w = 1; w <= 40; w++) {
    assert.equal(state.wave, w);
    const waveDef = Rules.getWaveDefinitionPure(w);
    const counterClass = Rules.TRIANGLE[waveDef.combatClass]?.weakTo || 'mage';

    // Upgrade by selling early low-tier helpers once Pups/Mighty upgrades are online in late game
    if (w >= 18) {
      const cheapHelpers = state.placements.filter((p) => {
        const u = Rules.DEFENDER_MAP[p.unitId];
        return u && u.tier === 'helper';
      });
      for (const h of cheapHelpers.slice(0, w >= 24 ? 4 : 2)) {
        if (state.placements.length > 8) {
          Rules.sellPlacementPure(state, h.uid);
        }
      }
    }

    if (w >= 21) {
      for (const uid of ['rubble', 'zuma', 'marshall', 'chase', 'rocky', 'skye']) {
        for (const pl of state.placements) {
          if (pl.unitId === uid && Rules.canUpgradeMightyPure(state, pl.uid).ok) {
            Rules.upgradePlacementToMightyPure(state, pl.uid);
          }
        }
      }
    }

    if (w >= 24) {
      while (Rules.canUpgradeRyderPure(state, 'dmg').ok) Rules.upgradeRyderPure(state, 'dmg');
      if (w >= 31) {
        while (Rules.canUpgradeRyderPure(state, 'regen').ok) Rules.upgradeRyderPure(state, 'regen');
      }
    }

    // Buy units greedily respecting front/healer/DPS grid zones and upgrade Pups to Mighty from Wave 21+
    let guard = 0;
    while (guard++ < 25) {
      let placedAny = false;
      const tankCount = state.placements.filter((p) => Rules.DEFENDER_MAP[p.unitId]?.combatClass === 'warrior').length;
      const healerCount = state.placements.filter((p) => p.unitId === 'skye').length;
      const rockyCount = state.placements.filter((p) => p.unitId === 'rocky').length;
      const chaseCount = state.placements.filter((p) => p.unitId === 'chase').length;
      const marshallCount = state.placements.filter((p) => p.unitId === 'marshall').length;
      let preferredOrder;
      if (tankCount < Math.min(4, Math.floor(w / 5) + 2)) {
        preferredOrder = w >= 10 ? ['rubble', 'zuma'] : ['zuma', 'rubble', 'captain_turbot'];
      } else if (healerCount < Math.min(2, Math.floor(w / 10) + 1)) {
        preferredOrder = ['skye'];
      } else if (w >= 14 && marshallCount < 2) {
        preferredOrder = ['marshall'];
      } else if (w >= 14 && chaseCount < 2) {
        preferredOrder = ['chase'];
      } else if (counterClass === 'mage') {
        preferredOrder = ['marshall', 'chase', 'rocky', 'humdinger', 'katie'];
      } else if (counterClass === 'ranger') {
        preferredOrder = rockyCount < 2 ? ['chase', 'rocky', 'marshall', 'princess', 'carlos'] : ['chase', 'marshall', 'rocky'];
      } else {
        preferredOrder = ['rubble', 'zuma', 'marshall', 'chase'];
      }
      if (w >= 21 && state.placements.length >= 10) {
        for (const uid of ['rubble', 'zuma', 'marshall', 'chase', 'rocky', 'skye']) {
          const pl = state.placements.find((p) => p.unitId === uid && Rules.canUpgradeMightyPure(state, p.uid).ok);
          if (pl) {
            Rules.upgradePlacementToMightyPure(state, pl.uid);
            placedAny = true;
            break;
          }
        }
        if (placedAny) continue;
        const unmightyPups = state.placements.filter((p) => Rules.DEFENDER_MAP[p.unitId]?.tier === 'pup' && !p.isMighty);
        if (state.placements.length >= (w >= 33 ? 14 : 11) && unmightyPups.length >= 2) break;
      }
      for (const unitId of preferredOrder) {
        const u = Rules.DEFENDER_MAP[unitId];
        if (!u || state.gold < u.cost) continue;
        if (w > 10 && u.tier === 'helper' && state.gold >= 115) continue;
        const rows = unitId === 'skye'
          ? [2, 3, 4, 5, 1, 0]
          : u.combatClass === 'warrior'
            ? [0, 1, 2, 3, 4, 5]
            : [4, 5, 3, 2, 1, 0];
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

    if (w >= 21) {
      for (const pl of state.placements) {
        const check = Rules.canUpgradeMightyPure(state, pl.uid);
        if (check.ok) {
          Rules.upgradePlacementToMightyPure(state, pl.uid);
        }
      }
    }

    Rules.startWaveCombatPure(state);
    simulateCombatToEnd(state, 150);
    assert.equal(
      state.status,
      'playing',
      `Failed at Wave ${w} (${waveDef.title}) with ${state.placements.length} units, ryderHp=${state.ryderHp}, gold=${state.gold}`
    );
  }

  const mightyCount = state.placements.filter((p) => p.isMighty).length;
  assert.ok(mightyCount >= 5, `Player should afford >= 5 Mighty Pups across 40 waves (got ${mightyCount})`);

  // Beat all 40 waves -> Wave 41 Endless unlocked!
  assert.equal(state.beatStoryMode, true);
  assert.equal(state.wave, Rules.ENDLESS_WAVE_NUM);
  assert.equal(state.phase, 'build');

  // Start Endless Wave 41 and run until inevitable defeat; kills must climb & high score updates!
  Rules.startWaveCombatPure(state);
  simulateCombatToEnd(state, 360);
  assert.equal(state.status, 'gameover', 'Endless mode should eventually overwhelm and trigger gameover');
  assert.ok(state.endlessKills >= 3, `Expected meaningful endless kills, got ${state.endlessKills}`);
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

test('Income mechanic: progressive linear bracket interest (10% first 100g, stepping down 1% per 100g to 1% floor)', () => {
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

  assert.equal(Rules.computeInterestBonusPure(0), 0);
  assert.equal(Rules.computeInterestBonusPure(100), 10);
  assert.equal(Rules.computeInterestBonusPure(200), 19);
  assert.equal(Rules.computeInterestBonusPure(300), 27);
  assert.equal(Rules.computeInterestBonusPure(1200), 57);

  const broke = clearWaveWithGold(0);
  const b100 = clearWaveWithGold(100);
  const b200 = clearWaveWithGold(200);
  const b300 = clearWaveWithGold(300);
  const b1200 = clearWaveWithGold(1200);

  assert.equal(broke.s.lastInterestBonus, 0);
  assert.equal(b100.s.lastInterestBonus, 10);
  assert.equal(b200.s.lastInterestBonus, 19);
  assert.equal(b300.s.lastInterestBonus, 27);
  assert.equal(b1200.s.lastInterestBonus, 57);
  assert.equal(b200.clearEv.interestBonus, 19);
  assert.equal(
    b200.s.gold - b200.goldBeforeClear,
    broke.s.gold - broke.goldBeforeClear + 19,
    'Wave clear at 200g must award exact 10% (10g) + 9% (9g) = 19g interest'
  );
});

test('Mini-boss scale & HP rules, +95% total Pokémon scale (+30% then +50%), +30% HP, and -50% spawn kill gold', () => {
  assert.equal(Rules.POKEMON_SIZE_MULT, 1.95);
  assert.equal(Rules.ENEMY_HP_DIFFICULTY_MULT, 1.3);
  assert.equal(Rules.SPAWN_GOLD_MULT, 0.25);

  function spawnFirstForWave(w, wantFeatured = false) {
    const s = Rules.createInitialGameStatePure();
    s.wave = w;
    Rules.startWaveCombatPure(s);
    for (let i = 0; i < 160; i++) {
      Rules.stepBattlePure(s, 0.05);
      if (wantFeatured) {
        const featured = s.enemies.find((e) => e.isBoss || e.isMiniBoss);
        if (featured) return featured;
      } else if (s.enemies.length > 0) {
        return s.enemies[0];
      }
    }
    return s.enemies[0];
  }

  const pika = spawnFirstForWave(1, false);
  const zard = spawnFirstForWave(5, true);
  const raichuBoss = spawnFirstForWave(10, true);
  const tyranitarMini = spawnFirstForWave(15, true);
  const blastoiseBoss = spawnFirstForWave(20, true);
  const lugia = spawnFirstForWave(25, true);
  const gardevoirBoss = spawnFirstForWave(30, true);
  const mewtwo = spawnFirstForWave(35, true);
  const rayBoss = spawnFirstForWave(40, true);

  // 1.95x total scale and halved kill gold verified on Wave 1 Pikachu
  assert.ok(Math.abs(pika.scale - Rules.POKEMON_MAP.pikachu.scale * 1.95) < 0.01);
  assert.equal(pika.gold, Math.max(1, Math.round(Rules.POKEMON_MAP.pikachu.gold * Rules.SPAWN_GOLD_MULT)));
  assert.equal(pika.maxHp, Math.round(Rules.POKEMON_MAP.pikachu.baseHp * Rules.WAVES[0].hpMult * 1.3));

  // Mini-bosses are strictly bigger than normal Stage 2s yet smaller than full Mega Bosses!
  const normalCharizardScale = Rules.POKEMON_MAP.charizard.scale * 1.95;
  assert.ok(zard.scale > normalCharizardScale, 'Mini-boss Charizard should be larger than normal Charizard');
  assert.ok(zard.scale < raichuBoss.scale, 'Mini-boss Charizard must be smaller than Mega Boss');
  assert.ok(
    Math.abs((tyranitarMini.targetWorldHeight || 0) - 4.43) < 0.05,
    `Wave 15 Tyranitar mini-boss must be scaled +75% larger (~4.43u height, got ${tyranitarMini.targetWorldHeight})`
  );
  assert.ok(lugia.scale > normalCharizardScale && lugia.scale < gardevoirBoss.scale, 'Lugia scale must sit between normal Stage 2 and Mega Boss');
  assert.ok(mewtwo.scale > Rules.POKEMON_MAP.mewtwo.scale * 1.95, 'Mini-boss Mewtwo should be larger than normal size');
  assert.ok(mewtwo.scale < blastoiseBoss.scale && mewtwo.scale < rayBoss.scale, 'Mewtwo must be smaller than full Mega Boss');
  assert.ok(mewtwo.maxHp >= 9000, `Mini-boss Mewtwo on Wave 35 needs a hefty HP pool (got ${mewtwo.maxHp})`);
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
  for (const w of [5, 10, 15, 20, 25, 30, 35, 40]) {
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
    let featured = null;
    for (let wait = 0; wait < 160 && !featured; wait++) {
      Rules.stepBattlePure(s, 0.05);
      featured = s.enemies.find((e) => e.isBoss || e.isMiniBoss) || null;
    }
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

test('3rd evolution (+100%), Legendary (+200%), Mega Blastoise, Mega Gardevoir (20350 HP), Mega Rayquaza (42000 HP) and Mini-Boss escort classes', () => {
  const thirdEvos = Rules.POKEMON_CATALOG.filter((p) => p.isThirdEvo);
  const legendaries = Rules.POKEMON_CATALOG.filter((p) => p.isLegendary);
  assert.ok(thirdEvos.length >= 28, 'Expected >= 28 3rd-evolution Pokémon');
  assert.ok(legendaries.length >= 14, 'Expected >= 14 Legendary/Mythical Pokémon');
  assert.equal(Rules.POKEMON_MAP.machamp.baseHp, 840);
  assert.equal(Rules.POKEMON_MAP.charizard.baseHp, 650);
  assert.equal(Rules.POKEMON_MAP.lugia.baseHp, 6200);
  assert.equal(Rules.POKEMON_MAP.mewtwo.baseHp, 4800);
  assert.equal(Rules.POKEMON_MAP['mega-blastoise'].baseHp, 23400);
  assert.equal(Rules.POKEMON_MAP['mega-gardevoir'].baseHp, 20350);
  assert.equal(Rules.POKEMON_MAP['mega-rayquaza'].baseHp, 42000);

  for (const wNum of [5, 25, 35]) {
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

test('Gholdengo Finale spawns 1 Gholdengo every 1s continuously, advancing cycles (1x -> 2x -> 3x at +30% stats) even while previous Gholdengo live', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  s.wave = Rules.ENDLESS_WAVE_NUM;
  s.beatStoryMode = true;
  // Strong frontline so defenders survive through 3 cycles cleanly
  Rules.placeUnitOnGridPure(s, 'rubble', 2, 0);
  Rules.placeUnitOnGridPure(s, 'zuma', 1, 0);
  Rules.placeUnitOnGridPure(s, 'zuma', 3, 0);

  Rules.startWaveCombatPure(s);
  assert.equal(s.endlessCycle, 1);

  // Step to t=0.05s: Cycle 1 spawns exactly 1 Gholdengo at 1.0x normal strength
  Rules.stepBattlePure(s, 0.05);
  assert.equal(s.enemies.length, 1);
  assert.equal(s.spawnQueue.length, 0);
  const c1Enemy = s.enemies[0];
  c1Enemy.hp = 999999;
  c1Enemy.maxHp = 999999;
  c1Enemy.atk = 0;
  assert.equal(c1Enemy.speciesId, 'gholdengo');
  const expectedC1Hp = Math.round(Rules.POKEMON_MAP.gholdengo.baseHp * Rules.ENEMY_HP_DIFFICULTY_MULT);
  const c1Atk = c1Enemy.atk;

  // Before t=1.0s, still Cycle 1 and still only 1 Gholdengo
  for (let i = 0; i < 18; i++) Rules.stepBattlePure(s, 0.05); // t = 0.95s
  assert.equal(s.endlessCycle, 1);
  assert.equal(s.enemies.length, 1);

  // At t=1.0s: Cycle 2 starts IMMEDIATELY (1x/s) even though Cycle 1 Gholdengo is still alive!
  Rules.stepBattlePure(s, 0.05); // t = 1.00s
  assert.equal(s.endlessCycle, 2, 'Cycle 2 should begin at t=1.0s even while Cycle 1 Gholdengo is alive');
  assert.equal(s.enemies.length, 2, 'At t=1.0s there must be 2 alive Gholdengos (Cycle 1 + 1st of Cycle 2)');
  const c2First = s.enemies[1];
  const c2ExpectedAtk = c2First.atk;
  assert.equal(c2First.maxHp, Math.round(expectedC1Hp * 1.3));
  assert.equal(c2ExpectedAtk, Math.round(Rules.POKEMON_MAP.gholdengo.baseAtk * 1.3));
  c2First.hp = 999999;
  c2First.atk = 0;

  // At t=2.0s: 2nd Gholdengo of Cycle 2 spawns (still Cycle 2)
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(s, 0.05); // t = 2.00s
  assert.equal(s.endlessCycle, 2, 'Still Cycle 2 while spawning its 2nd Gholdengo at t=2.0s');
  assert.equal(s.enemies.length, 3, 'At t=2.0s there must be 3 alive Gholdengos');
  const c2Second = s.enemies[2];
  assert.equal(c2Second.maxHp, c2First.maxHp);
  c2Second.hp = 999999;
  c2Second.atk = 0;

  // At t=3.0s: Cycle 3 begins immediately while Cycle 1 & 2 Gholdengos remain alive!
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(s, 0.05); // t = 3.00s
  assert.equal(s.endlessCycle, 3, 'Cycle 3 must start at t=3.0s without waiting for prior cycles to die');
  assert.equal(s.enemies.length, 4, 'At t=3.0s there must be 4 alive Gholdengos (1/sec drip feed)');
  const c3First = s.enemies[3];
  assert.ok(Math.abs(c3First.maxHp / c2First.maxHp - 1.3) < 0.02, `Cycle 3 HP ratio ${c3First.maxHp / c2First.maxHp} should be ~1.3x Cycle 2`);
  assert.ok(Math.abs(c3First.atk / c2ExpectedAtk - 1.3) < 0.03, `Cycle 3 ATK ratio ${c3First.atk / c2ExpectedAtk} should be ~1.3x Cycle 2`);
  assert.ok(c1Atk === 0);
});

test('Ryder attacks weakest Pokémon by HP first within range', () => {
  const s = Rules.createInitialGameStatePure();
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];
  s.enemies = [
    {
      uid: 901, speciesId: 'snorlax', name: 'Strong Closer', stage: 2, combatClass: 'warrior',
      isBoss: false, isMiniBoss: false, x: 0, z: Rules.RYDER_Z - 1.5,
      hp: 500, maxHp: 500, atk: 1, attackInterval: 2, range: 1.5, hitRadius: 0, speed: 0.1,
      gold: 5, scale: 1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
    {
      uid: 902, speciesId: 'pikachu', name: 'Weakest Farther', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, x: 1.0, z: Rules.RYDER_Z - 3.2,
      hp: 45, maxHp: 100, atk: 1, attackInterval: 2, range: 1.5, hitRadius: 0, speed: 0.1,
      gold: 5, scale: 1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
  ];
  Rules.stepBattlePure(s, 0.05);
  const ryderProj = s.projectiles.find((pr) => pr.fromUnitId === 'ryder');
  assert.ok(ryderProj, 'Ryder should fire projectile at enemy in range');
  assert.equal(ryderProj.targetUid, 902, 'Ryder must target weakest HP enemy first even if another is closer');
});

test('All 11 Paw Patrol unit special skills work as specified', () => {
  // Chase 3x speed & Carlos 2x range
  assert.ok(Rules.DEFENDER_MAP.chase.attackInterval <= 0.32, 'Chase must attack at ~3x normal speed (<=0.32s)');
  assert.ok(Rules.DEFENDER_MAP.carlos.range >= 9.5, 'Carlos must have 2x attack range (~9.8)');

  // Skye 5%/sec heal, Princess 5s +30% atk speed inspire, Turbot 3rd dodge, Rubble -50% dmg, Zuma 50% reflect
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  const skye = Rules.placeUnitOnGridPure(s, 'skye', 2, 2).placement;
  const princess = Rules.placeUnitOnGridPure(s, 'princess', 1, 2).placement;
  const rubble = Rules.placeUnitOnGridPure(s, 'rubble', 2, 1).placement;
  const zuma = Rules.placeUnitOnGridPure(s, 'zuma', 3, 0).placement;
  const turbot = Rules.placeUnitOnGridPure(s, 'captain_turbot', 1, 0).placement;
  const chase = Rules.placeUnitOnGridPure(s, 'chase', 2, 3).placement;

  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];
  const dummyEnemy = {
    uid: 8001, speciesId: 'machamp', name: 'Machamp', stage: 2, combatClass: 'warrior',
    isBoss: false, isMiniBoss: false, x: 2, z: -8, hp: 5000, maxHp: 5000,
    atk: 100, attackInterval: 2, range: 1.8, hitRadius: 0, speed: 0.01,
    gold: 5, scale: 1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  s.enemies = [dummyEnemy];

  // Rubble takes 50% damage
  const rubbleTaken = Rules.damageDefenderPure(s, rubble, 100, dummyEnemy);
  assert.equal(rubbleTaken, 50, 'Rubble must take 50% damage');

  // Zuma reflects 75% damage (+50% from 50%)
  const hpBeforeReflect = dummyEnemy.hp;
  const zumaTaken = Rules.damageDefenderPure(s, zuma, 100, dummyEnemy);
  assert.equal(zumaTaken, 100);
  assert.equal(hpBeforeReflect - dummyEnemy.hp, 75, 'Zuma must reflect 75% damage back to attacker');
  assert.ok(s.events.some((ev) => ev.type === 'reflect' && ev.dmg === 75));

  // Turbot dodges every 3rd attack
  assert.equal(Rules.damageDefenderPure(s, turbot, 30, dummyEnemy), 30);
  assert.equal(Rules.damageDefenderPure(s, turbot, 30, dummyEnemy), 30);
  assert.equal(Rules.damageDefenderPure(s, turbot, 30, dummyEnemy), 0, 'Turbot must dodge every 3rd attack');
  assert.ok(s.events.some((ev) => ev.type === 'dodge' && ev.uid === turbot.uid));

  // Skye heals 5% maxHP/sec & Princess inspires after 5s
  rubble.hp = rubble.maxHp - 100;
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(s, 0.05); // 1 second
  assert.ok(rubble.hp > rubble.maxHp - 100, 'Skye must heal injured nearby unit');
  for (let i = 0; i < 85; i++) Rules.stepBattlePure(s, 0.05); // past 5s
  const inspiredAny = s.placements.some((p) => (p.inspiredRemaining || 0) > 0);
  assert.equal(inspiredAny, true, 'Princess must inspire another unit every 5s');
  assert.ok(s.events.some((ev) => ev.type === 'inspire'));
  assert.ok(chase.maxHp > 0 && skye.maxHp > 0 && princess.maxHp > 0);

  // Rocky 2-bounce, Katie 30% slow, Humdinger non-stacking 5s acid pool, Marshall AOE
  const s2 = Rules.createInitialGameStatePure();
  s2.gold = 9999;
  const rocky = Rules.placeUnitOnGridPure(s2, 'rocky', 2, 3).placement;
  const katie = Rules.placeUnitOnGridPure(s2, 'katie', 1, 3).placement;
  const hum = Rules.placeUnitOnGridPure(s2, 'humdinger', 3, 3).placement;
  const marshall = Rules.placeUnitOnGridPure(s2, 'marshall', 2, 4).placement;
  Rules.startWaveCombatPure(s2);
  s2.spawnQueue = [];
  s2.enemies = [
    {
      uid: 8101, speciesId: 'pikachu', name: 'P1', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, x: 0, z: -2.0, hp: 900, maxHp: 900, atk: 1,
      attackInterval: 1.0, range: 1.2, hitRadius: 0, speed: 0.01, gold: 2, scale: 1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
    {
      uid: 8102, speciesId: 'pikachu', name: 'P2', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, x: 1.5, z: -2.5, hp: 900, maxHp: 900, atk: 1,
      attackInterval: 1.0, range: 1.2, hitRadius: 0, speed: 0.01, gold: 2, scale: 1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
    {
      uid: 8103, speciesId: 'pikachu', name: 'P3', stage: 1, combatClass: 'mage',
      isBoss: false, isMiniBoss: false, x: -1.5, z: -2.5, hp: 900, maxHp: 900, atk: 1,
      attackInterval: 1.0, range: 1.2, hitRadius: 0, speed: 0.01, gold: 2, scale: 1, atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
    },
  ];
  for (let i = 0; i < 45; i++) Rules.stepBattlePure(s2, 0.05);
  assert.ok(s2.enemies.every((e) => e.hp < 900), 'Rocky bounce + Marshall AOE should hit multiple clustered enemies');
  assert.ok(s2.enemies.some((e) => (e.slowAtkRemaining || 0) > 0), 'Katie must slow enemy attack speed');
  assert.equal(s2.acidPools.length, 1, 'Humdinger overlapping acid pools must not stack');
  assert.ok(s2.events.some((ev) => ev.type === 'marshallBlast'), 'Marshall must emit AOE blast event');
  assert.ok(rocky.alive && katie.alive && hum.alive && marshall.alive);
});

test('Boss/Mini-Boss +200% mage/ranger range, Mini-Boss spawn order, and Mega/Lugia boss skills', () => {
  // Mage/Ranger mini-bosses spawn AFTER escorts; Wave 15 has ONLY Tyranitar + Dragonite
  const sW5 = Rules.createInitialGameStatePure();
  sW5.wave = 5;
  Rules.startWaveCombatPure(sW5);
  const lastW5 = sW5.spawnQueue[sW5.spawnQueue.length - 1];
  assert.equal(lastW5.speciesId, 'charizard', 'Mage Mini-Boss Charizard must spawn after all other spawns');

  const sW15 = Rules.createInitialGameStatePure();
  sW15.wave = 15;
  Rules.startWaveCombatPure(sW15);
  assert.equal(sW15.spawnQueue.length, 2, 'Wave 15 must queue ONLY Tyranitar & Dragonite');
  assert.equal(sW15.spawnQueue[0].speciesId, 'tyranitar', 'Warrior Mini-Boss Tyranitar leads Wave 15');
  assert.equal(sW15.spawnQueue[1].speciesId, 'dragonite', 'Mage Mini-Boss Dragonite backs up Wave 15');

  const sW25 = Rules.createInitialGameStatePure();
  sW25.wave = 25;
  Rules.startWaveCombatPure(sW25);
  const lastW25 = sW25.spawnQueue[sW25.spawnQueue.length - 1];
  assert.equal(lastW25.speciesId, 'lugia', 'Mage Mini-Boss Lugia on Wave 25 must spawn after escorts');

  const sW35 = Rules.createInitialGameStatePure();
  sW35.wave = 35;
  Rules.startWaveCombatPure(sW35);
  const lastW35 = sW35.spawnQueue[sW35.spawnQueue.length - 1];
  assert.equal(lastW35.speciesId, 'mewtwo', 'Mage Mini-Boss Mewtwo on Wave 35 must spawn after escorts');

  // +200% range check (3.0x base+pad)
  const w10Def = Rules.getWaveDefinitionPure(10);
  const raichuBoss = Rules.createEnemyFromSpec(sW5, 'mega-raichu-y', w10Def, 2, 1, 1.0);
  assert.ok(raichuBoss.range >= 20, `Mega Raichu Y mage boss range should get +200% (got ${raichuBoss.range})`);
  const w20Def = Rules.getWaveDefinitionPure(20);
  const blastoiseBoss = Rules.createEnemyFromSpec(sW5, 'mega-blastoise', w20Def, 2, 1, 1.0);
  assert.ok(blastoiseBoss.range < 10, `Mega Blastoise warrior boss keeps melee range (got ${blastoiseBoss.range})`);

  // Mega ATK checks
  assert.equal(Rules.POKEMON_MAP['mega-blastoise'].baseAtk, 144);
  assert.equal(Rules.POKEMON_MAP['mega-gardevoir'].baseAtk, 192);
  assert.equal(Rules.POKEMON_MAP['mega-rayquaza'].baseAtk, 265);

  // Mega Blastoise 5s Earthquake + earthquakeAnimTimer
  const sEq = Rules.createInitialGameStatePure();
  sEq.gold = 9999;
  sEq.wave = 20;
  const r1 = Rules.placeUnitOnGridPure(sEq, 'rubble', 2, 1).placement;
  Rules.startWaveCombatPure(sEq);
  for (let i = 0; i < 160; i++) Rules.stepBattlePure(sEq, 0.05);
  assert.ok(sEq.events.some((ev) => ev.type === 'earthquake'), 'Mega Blastoise must fire AOE Earthquake every 5s');
  assert.ok(r1.hp < r1.maxHp || !r1.alive);
  assert.ok(sEq.enemies[0].earthquakeAnimTimer > 0 || sEq.events.some((ev) => ev.type === 'earthquake'));

  // Mega Raichu Y Chain Lightning (-25% bouncing damage: 0.975x hop 1, 0.675x hop 2)
  const sCl = Rules.createInitialGameStatePure();
  sCl.gold = 9999;
  sCl.wave = 10;
  const clA = Rules.placeUnitOnGridPure(sCl, 'rubble', 2, 0).placement;
  const clB = Rules.placeUnitOnGridPure(sCl, 'skye', 1, 0).placement; // Mage vs Mage = 1.0x
  const clC = Rules.placeUnitOnGridPure(sCl, 'katie', 0, 0).placement; // Mage vs Mage = 1.0x
  Rules.startWaveCombatPure(sCl);
  sCl.spawnQueue = [];
  const raichuUnit = Rules.createEnemyFromSpec(sCl, 'mega-raichu-y', w10Def, 2, 1, 1.0);
  raichuUnit.z = -7.0;
  sCl.enemies = [raichuUnit];
  for (let i = 0; i < 40 && !sCl.events.some((ev) => ev.type === 'chainLightning'); i++) {
    Rules.stepBattlePure(sCl, 0.05);
  }
  assert.ok(sCl.events.some((ev) => ev.type === 'chainLightning'), 'Mega Raichu Y must fire Chain Lightning');
  const bounceDmgTaken = clB.maxHp - clB.hp;
  const expectedPrimary = Math.round(raichuUnit.atk * Rules.TRIANGLE_STRONG_MULT);
  const expectedHop1 = Math.round(expectedPrimary * 0.975);
  assert.ok(
    Math.abs(bounceDmgTaken - expectedHop1) <= 2,
    `Mega Raichu Y 1st bounce should deal -25% reduced bounce (~${expectedHop1}, took ${bounceDmgTaken})`
  );
  assert.ok(clC.hp < clC.maxHp && clA.maxHp > 0, '2nd bounce should also hit extra defender');

  // Mega Rayquaza (Wave 40) Hyper Beam + exact prompts + furthest KO
  const sRay = Rules.createInitialGameStatePure();
  sRay.gold = 9999;
  sRay.wave = 40;
  const nearDef = Rules.placeUnitOnGridPure(sRay, 'rubble', 2, 0).placement;
  const farDef = Rules.placeUnitOnGridPure(sRay, 'carlos', 2, 5).placement;
  Rules.startWaveCombatPure(sRay);
  for (let i = 0; i < 110; i++) Rules.stepBattlePure(sRay, 0.05);
  const warnEv = sRay.events.find((ev) => ev.type === 'bossAlert' && ev.text === 'preparing ultimate attack...');
  const fireEv = sRay.events.find((ev) => ev.type === 'bossAlert' && ev.text === 'unleashing hyper beam!');
  assert.ok(warnEv && warnEv.duration === 3.0, 'Must emit 3s "preparing ultimate attack..." prompt');
  assert.ok(fireEv && fireEv.duration === 2.0, 'Must emit 2s "unleashing hyper beam!" prompt');
  assert.equal(farDef.alive, false, 'Hyper Beam must instant-KO furthest defender by 5.5s');
  assert.equal(nearDef.alive, true, 'Closer defender should not be the Hyper Beam target');

  // Wave 25 Lugia: 2x Ranger range (>= 20 total range), holds ~10% down lane (z ~ -10.2), emits waterSplash on hit
  assert.ok(Rules.POKEMON_MAP.lugia.range >= 11.5, 'Lugia base range must be >= 2x normal Ranger range');
  const sLug = Rules.createInitialGameStatePure();
  sLug.gold = 9999;
  const d1 = Rules.placeUnitOnGridPure(sLug, 'rubble', 2, 0).placement;
  Rules.startWaveCombatPure(sLug);
  sLug.spawnQueue = [];
  const lugiaUnit = Rules.createEnemyFromSpec(sLug, 'lugia', Rules.getWaveDefinitionPure(25), 2, 1, 1.0);
  assert.ok(lugiaUnit.range >= 30, `Wave 25 Lugia boosted range should exceed 30 (got ${lugiaUnit.range})`);
  sLug.enemies = [lugiaUnit];
  for (let i = 0; i < 120; i++) Rules.stepBattlePure(sLug, 0.05);
  assert.ok(
    sLug.enemies[0].z >= -10.5 && sLug.enemies[0].z <= -8.5,
    `Lugia must move only ~10% down screen and hold (z=${sLug.enemies[0].z.toFixed(2)})`
  );
  assert.ok(sLug.events.some((ev) => ev.type === 'waterSplash'), 'Lugia attack must emit waterSplash effect on hit');
  assert.ok(d1.maxHp > 0);
});

test('Unit tooltip skillDesc definitions and Ho-Oh -20% smaller bird scale', () => {
  for (const id of ['cali', 'mandy', 'robo_dog']) {
    assert.equal(Rules.DEFENDER_MAP[id].skillDesc, null, `${id} has no special ability`);
  }
  for (const id of ['carlos', 'katie', 'captain_turbot', 'princess', 'humdinger', 'zuma', 'rocky', 'skye', 'rubble', 'chase', 'marshall']) {
    assert.ok(
      typeof Rules.DEFENDER_MAP[id].skillDesc === 'string' && Rules.DEFENDER_MAP[id].skillDesc.length > 5,
      `${id} must define non-empty skillDesc tooltip`
    );
  }
  const hoohScale = Rules.POKEMON_MAP['ho-oh'].scale;
  assert.ok(hoohScale <= 1.05, `Ho-Oh scale (${hoohScale}) must be shrunk another 20% to <= 1.0`);
});

test('Skye -30% heal radius, Princess targets costliest unbuffed ally, Mega Blastoise +50% Earthquake, and Mewtwo Psychic Glare', () => {
  // 1. Skye radius = 2.94 (-30% from 4.2)
  assert.ok(Math.abs(Rules.SKYE_HEAL_RADIUS - 2.94) < 0.02);
  const sHeal = Rules.createInitialGameStatePure();
  sHeal.gold = 9999;
  Rules.placeUnitOnGridPure(sHeal, 'skye', 2, 2); // world x=0, z=-1.0
  const nearAlly = Rules.placeUnitOnGridPure(sHeal, 'rubble', 2, 1).placement; // dist 1.9 <= 2.94
  const farAlly = Rules.placeUnitOnGridPure(sHeal, 'zuma', 2, 4).placement; // dist 3.8 > 2.94
  Rules.startWaveCombatPure(sHeal);
  sHeal.spawnQueue = [];
  sHeal.enemies = [Rules.createEnemyFromSpec(sHeal, 'snorunt', Rules.getWaveDefinitionPure(1), 2, 1, 1.0)];
  sHeal.enemies[0].hp = 9999;
  sHeal.enemies[0].atk = 0;
  sHeal.enemies[0].speed = 0;
  nearAlly.hp = 100;
  farAlly.hp = 100;
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(sHeal, 0.05);
  assert.ok(nearAlly.hp > 100, 'Ally within reduced 2.94 radius must receive healing');
  assert.equal(farAlly.hp, 100, 'Ally outside reduced 2.94 radius (3.8 units) must NOT heal');

  // 2. Princess targets costliest unbuffed ally (two Princesses buff two different costliest units)
  const sPri = Rules.createInitialGameStatePure();
  sPri.gold = 9999;
  Rules.placeUnitOnGridPure(sPri, 'princess', 0, 4);
  Rules.placeUnitOnGridPure(sPri, 'princess', 4, 4);
  const cali = Rules.placeUnitOnGridPure(sPri, 'cali', 1, 4).placement;     // 15g
  const rubble = Rules.placeUnitOnGridPure(sPri, 'rubble', 2, 1).placement; // 198g
  const chase = Rules.placeUnitOnGridPure(sPri, 'chase', 3, 4).placement;   // 235g
  Rules.startWaveCombatPure(sPri);
  sPri.spawnQueue = [];
  sPri.enemies = [Rules.createEnemyFromSpec(sPri, 'snorunt', Rules.getWaveDefinitionPure(1), 2, 1, 1.0)];
  sPri.enemies[0].hp = 99999;
  sPri.enemies[0].atk = 0;
  sPri.enemies[0].speed = 0;
  for (let i = 0; i < 105; i++) Rules.stepBattlePure(sPri, 0.05); // 5.25s -> both Princesses cast
  assert.ok((chase.inspiredRemaining || 0) > 0, 'Princess #1 must buff costliest unit (Chase, 235g)');
  assert.ok((rubble.inspiredRemaining || 0) > 0, 'Princess #2 must skip already-buffed Chase and buff 2nd costliest (Rubble, 198g)');
  assert.equal(cali.inspiredRemaining || 0, 0, 'Cheapest unit (Cali, 15g) must not be buffed before costlier allies');

  // 3. Mega Blastoise Earthquake uses +50% enlarged radius (4.41) & deals 1x normal attack damage + auto-attack melee
  assert.ok(Math.abs(Rules.MEGA_BLASTOISE_EQ_RADIUS - 4.41) < 0.02, 'Earthquake radius must be +50% over 2.94 (4.41)');
  const sEq = Rules.createInitialGameStatePure();
  sEq.gold = 9999;
  sEq.wave = 20;
  const eqTarget = Rules.placeUnitOnGridPure(sEq, 'chase', 2, 2).placement;
  const eqMidExpanded = Rules.placeUnitOnGridPure(sEq, 'rubble', 2, 4).placement; // z=3.20 -> dist 4.40 (outside old 2.94, inside new 4.41!)
  const eqFar = Rules.placeUnitOnGridPure(sEq, 'zuma', 2, 5).placement; // z=5.35 -> dist 6.55 > 4.41
  Rules.startWaveCombatPure(sEq);
  sEq.spawnQueue = [];
  const mb = Rules.createEnemyFromSpec(sEq, 'mega-blastoise', Rules.getWaveDefinitionPure(20), 2, 1, 1.0);
  mb.z = -1.2;
  mb.atkCooldown = 99; // isolate earthquake damage first
  sEq.enemies = [mb];
  for (let i = 0; i < 105; i++) Rules.stepBattlePure(sEq, 0.05); // 5.25s -> 1 earthquake
  const expectedEqDmg = Math.max(1, Math.round(mb.atk));
  assert.equal(eqTarget.maxHp - eqTarget.hp, expectedEqDmg, `Earthquake damage must equal 1x normal attack (${expectedEqDmg})`);
  assert.ok(eqMidExpanded.hp < eqMidExpanded.maxHp, 'Ally within +50% expanded Earthquake radius (4.40 <= 4.41) must take Earthquake');
  assert.equal(eqFar.hp, eqFar.maxHp, 'Ally outside +50% Earthquake radius (4.41) must not take Mega Blastoise Earthquake');
  const eqEv = sEq.events.find((ev) => ev.type === 'earthquake');
  assert.ok(eqEv && Math.abs(eqEv.radius - Rules.MEGA_BLASTOISE_EQ_RADIUS) < 0.01, 'Earthquake event radius must match MEGA_BLASTOISE_EQ_RADIUS');

  // 4. Mewtwo Psychic Glare (Wave 35): warns 1s before (4.0s), freezes 1/3 of alive units 5s (5.0s), warns 1s after (6.0s)
  const sMew = Rules.createInitialGameStatePure();
  sMew.gold = 9999;
  sMew.wave = 35;
  const defs = [
    Rules.placeUnitOnGridPure(sMew, 'rubble', 1, 0).placement,
    Rules.placeUnitOnGridPure(sMew, 'zuma', 3, 0).placement,
    Rules.placeUnitOnGridPure(sMew, 'skye', 2, 3).placement,
    Rules.placeUnitOnGridPure(sMew, 'chase', 1, 4).placement,
    Rules.placeUnitOnGridPure(sMew, 'katie', 3, 4).placement,
    Rules.placeUnitOnGridPure(sMew, 'marshall', 2, 4).placement,
  ];
  Rules.startWaveCombatPure(sMew);
  sMew.spawnQueue = [];
  const mewtwo = Rules.createEnemyFromSpec(sMew, 'mewtwo', Rules.getWaveDefinitionPure(35), 2, 1, 1.0);
  mewtwo.atk = 0; // avoid killing units during test
  mewtwo.z = -9.0;
  sMew.enemies = [mewtwo];

  // Step 4.1s -> "Mewtwo uses psychic glare!" emitted 1s before attack, nobody frozen yet
  for (let i = 0; i < 82; i++) Rules.stepBattlePure(sMew, 0.05);
  assert.ok(
    sMew.events.some((ev) => ev.type === 'bossAlert' && ev.text === 'Mewtwo uses psychic glare!'),
    'Must emit "Mewtwo uses psychic glare!" 1s before attack'
  );
  assert.equal(defs.filter((d) => (d.fearRemaining || 0) > 0).length, 0);

  // Step to 5.1s -> 1/3 of 6 alive defenders (2 units) frozen in fear; confirm frozen defenders neither move nor attack
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(sMew, 0.05);
  const frozenDefs = defs.filter((d) => (d.fearRemaining || 0) > 0);
  assert.equal(frozenDefs.length, 2, 'Mewtwo Psychic Glare must paralyze 1/3 of 6 alive units (2)');
  assert.ok(sMew.events.some((ev) => ev.type === 'psychicGlare'), 'Must emit psychicGlare visual event');
  const posSnapshot = frozenDefs.map((d) => ({ uid: d.uid, x: d.x, z: d.z, cd: d.atkCooldown }));

  // Step 1.0s (to 6.1s) -> "Some of the team are afraid!" emitted 1s after attack while still frozen
  sMew.projectiles = [];
  for (let i = 0; i < 22; i++) Rules.stepBattlePure(sMew, 0.05);
  assert.ok(
    sMew.events.some((ev) => ev.type === 'bossAlert' && ev.text === 'Some of the team are afraid!'),
    'Must emit "Some of the team are afraid!" 1s after Psychic Glare while units remain frozen'
  );
  for (const snap of posSnapshot) {
    const cur = defs.find((d) => d.uid === snap.uid);
    assert.ok((cur.fearRemaining || 0) > 0, 'Units should still be frozen at t=6.1s (~4s remaining)');
    assert.ok(
      Math.hypot(cur.x - snap.x, cur.z - snap.z) < 0.2,
      'Frozen Paw Patrol units must not advance while paralyzed'
    );
    assert.equal(
      sMew.projectiles.some((pr) => pr.fromUnitId === cur.unitId && Math.hypot(pr.x - cur.x, pr.z - cur.z) < 0.2),
      false,
      'Frozen units must not fire projectiles'
    );
  }
});

test('Charizard +150% range (14.5), Mega Blastoise Warrior auto-attack, and Mighty Pup on-map upgrades & abilities', () => {
  // Charizard range = 14.5 (+150% over 5.8)
  assert.equal(Rules.POKEMON_MAP.charizard.range, 14.5);

  // Mega Blastoise performs Warrior auto-attack (-30% reduced damage) in combat & emits megaBlastoiseMelee
  const sMb = Rules.createInitialGameStatePure();
  sMb.gold = 9999;
  sMb.wave = 20;
  const tank = Rules.placeUnitOnGridPure(sMb, 'zuma', 2, 0).placement; // warrior vs warrior = 1.0x triangle, 1.0x dmg taken
  Rules.startWaveCombatPure(sMb);
  sMb.spawnQueue = [];
  const mb = Rules.createEnemyFromSpec(sMb, 'mega-blastoise', Rules.getWaveDefinitionPure(20), 2, 1, 1.0);
  mb.z = tank.z - 2.0;
  mb.atkCooldown = 0;
  mb.earthquakeTimer = -99; // isolate auto-attack
  sMb.enemies = [mb];
  Rules.stepBattlePure(sMb, 0.05);
  const expectedAutoDmg = Math.max(1, Math.round(mb.atk * 0.70));
  assert.equal(tank.maxHp - tank.hp, expectedAutoDmg, `Mega Blastoise auto-attack must deal 30% reduced damage (${expectedAutoDmg})`);
  assert.ok(sMb.events.some((ev) => ev.type === 'megaBlastoiseMelee'), 'Mega Blastoise must emit megaBlastoiseMelee event');

  // Helper units cannot upgrade to Mighty; all 6 Pups can upgrade with proportional cost & boosted stats
  const sM = Rules.createInitialGameStatePure();
  sM.gold = 99999;
  const helper = Rules.placeUnitOnGridPure(sM, 'cali', 0, 5).placement;
  assert.equal(Rules.canUpgradeMightyPure(sM, helper.uid).ok, false);

  const chasePl = Rules.placeUnitOnGridPure(sM, 'chase', 1, 4).placement;
  const expectedChaseCost = Rules.getMightyUpgradeCostPure('chase');
  assert.ok(expectedChaseCost > Rules.DEFENDER_MAP.chase.cost * 2);
  const upChase = Rules.upgradePlacementToMightyPure(sM, chasePl.uid);
  assert.equal(upChase.ok, true);
  assert.equal(chasePl.isMighty, true);
  assert.equal(chasePl.maxHp, 336);
  assert.equal(Rules.canUpgradeMightyPure(sM, chasePl.uid).ok, false, 'Cannot double-upgrade Mighty Pup');

  // Sell refund returns 80% of total invested gold (placement + Mighty upgrade)
  const goldBeforeSell = sM.gold;
  const sellRes = Rules.sellPlacementPure(sM, chasePl.uid);
  assert.equal(sellRes.refund, Math.round((Rules.DEFENDER_MAP.chase.cost + expectedChaseCost) * 0.8));
  assert.equal(sM.gold, goldBeforeSell + sellRes.refund);

  // Mighty Chase fires laser beams & Mighty Rocky bounces up to 4 extra targets & Mighty Skye heals 9%/s
  const chase2 = Rules.placeUnitOnGridPure(sM, 'chase', 2, 4).placement;
  const rockyPl = Rules.placeUnitOnGridPure(sM, 'rocky', 1, 4).placement;
  const skyePl = Rules.placeUnitOnGridPure(sM, 'skye', 2, 3).placement;
  Rules.upgradePlacementToMightyPure(sM, chase2.uid);
  Rules.upgradePlacementToMightyPure(sM, rockyPl.uid);
  Rules.upgradePlacementToMightyPure(sM, skyePl.uid);
  chase2.hp = 100;

  Rules.startWaveCombatPure(sM);
  sM.spawnQueue = [];
  chase2.hp = 100;
  chase2.atkCooldown = 0;
  rockyPl.atkCooldown = 0;
  sM.enemies = [0, 1, 2, 3, 4].map((idx) => {
    const en = Rules.createEnemyFromSpec(sM, 'pikachu', Rules.getWaveDefinitionPure(1), idx, 5, 1.0);
    en.x = -2 + idx * 1.0;
    en.z = 0.0;
    en.hp = 5000;
    en.maxHp = 5000;
    en.atk = 0;
    en.speed = 0;
    return en;
  });

  for (let i = 0; i < 30; i++) Rules.stepBattlePure(sM, 0.05);
  assert.ok(sM.events.some((ev) => ev.type === 'laser'), 'Mighty Chase must emit laser attack event');
  assert.ok(
    sM.events.some((ev) => ev.type === 'chainLightning' && ev.points && ev.points.length >= 5),
    'Mighty Rocky must bounce attacks to 4 extra enemies (5 total points)'
  );
  assert.ok(chase2.hp > 115, 'Mighty Skye must heal nearby allies across widened aura at 9%/s');
});

test('Wave 7 Scyther Swarm: fast low-HP Warriors die in <1s inside Humdinger acid yet rush undefended Ryder King', () => {
  // 1. Undefended Wave 7 Scyther rush defeats Ryder King!
  const sUndef = Rules.createInitialGameStatePure();
  sUndef.wave = 7;
  sUndef.ryderHp = Rules.getRyderMaxHpPure(7);
  sUndef.ryderMaxHp = Rules.getRyderMaxHpPure(7);
  sUndef.ryderAtk = Rules.getRyderAtkPure(7);
  Rules.startWaveCombatPure(sUndef);
  assert.equal(sUndef.spawnQueue.length, 28, 'Wave 7 must field 28 Scyther warriors');
  simulateCombatToEnd(sUndef, 60);
  assert.equal(sUndef.status, 'gameover', 'Undefended Wave 7 Scyther swarm must beat Ryder King');

  // 2. Scyther inside Humdinger acid pool dies within 1.0s
  const sAcid = Rules.createInitialGameStatePure();
  sAcid.wave = 7;
  Rules.startWaveCombatPure(sAcid);
  sAcid.spawnQueue = [];
  const scyther = Rules.createEnemyFromSpec(sAcid, 'scyther', Rules.getWaveDefinitionPure(7), 2, 1, 1.0);
  scyther.x = 0;
  scyther.z = 0;
  scyther.speed = 0;
  sAcid.enemies = [scyther];
  sAcid.acidPools = [{ uid: 99, x: 0, z: 0, radius: 3.1, remainingSec: 5.0, tickAccum: 0.24, dps: 22 }];
  for (let i = 0; i < 20 && scyther.alive; i++) {
    Rules.stepBattlePure(sAcid, 0.05); // 1.0s max
  }
  assert.equal(scyther.alive, false, 'Wave 7 Scyther must die within <= 1s inside Humdinger acid pool');

  // 3. Every defender unit in DEFENDER_UNITS must 1-shot Wave 7 Scyther with a normal auto-attack
  const w7Scyther = Rules.createEnemyFromSpec(Rules.createInitialGameStatePure(), 'scyther', Rules.getWaveDefinitionPure(7), 2, 1, 1.0);
  for (const def of Rules.DEFENDER_UNITS) {
    const triMult = Rules.getTriangleMultiplierPure(def.combatClass, w7Scyther.combatClass);
    const hitDmg = Math.max(1, Math.round(def.atk * triMult));
    assert.ok(
      hitDmg >= w7Scyther.maxHp,
      `${def.name} (${def.atk} atk * ${triMult} = ${hitDmg} dmg) must 1-shot Wave 7 Scyther (${w7Scyther.maxHp} HP)`
    );
  }
});

test('Wave 15 Tyranitar & Dragonite (1.5x scale, Tyranitar knockback, Dragonite continuous 0.25s laser) and Charizard fire projectile', () => {
  // 1. Charizard shoots fire projectile at range
  const sZard = Rules.createInitialGameStatePure();
  sZard.gold = 9999;
  sZard.wave = 5;
  Rules.placeUnitOnGridPure(sZard, 'rubble', 2, 0);
  Rules.startWaveCombatPure(sZard);
  sZard.spawnQueue = [];
  const zard = Rules.createEnemyFromSpec(sZard, 'charizard', Rules.getWaveDefinitionPure(5), 2, 1, 1.0);
  zard.z = -7.5;
  zard.atkCooldown = 0;
  sZard.enemies = [zard];
  Rules.stepBattlePure(sZard, 0.05);
  assert.ok(
    sZard.projectiles.some((pr) => pr.fromSide === 'enemy' && pr.kind === 'fire'),
    'Charizard must fire a visual fire projectile'
  );

  // 2. Wave 15 Tyranitar knockback pushes defenders back toward row 5 & Dragonite runs continuous laser
  const s15 = Rules.createInitialGameStatePure();
  s15.gold = 9999;
  s15.wave = 15;
  const frontTank = Rules.placeUnitOnGridPure(s15, 'rubble', 2, 0).placement; // z = -4.8
  Rules.startWaveCombatPure(s15);
  for (let i = 0; i < 80; i++) Rules.stepBattlePure(s15, 0.05); // step 4.0s
  const tyr = s15.enemies.find((e) => e.speciesId === 'tyranitar');
  const drag = s15.enemies.find((e) => e.speciesId === 'dragonite');
  assert.ok(tyr && drag, 'Wave 15 must spawn both Tyranitar and Dragonite');
  assert.ok(tyr.maxHp > drag.maxHp * 1.5, 'Tyranitar must have a much larger HP pool than Dragonite');
  const tyrDps = tyr.atk / tyr.attackInterval;
  const dragDps = drag.atk / drag.attackInterval;
  assert.ok(dragDps > tyrDps * 2.0, `Dragonite continuous laser DPS (${dragDps.toFixed(1)}) must far exceed Tyranitar DPS (${tyrDps.toFixed(1)})`);
  assert.equal(drag.attackInterval, 0.25, 'Dragonite laser must tick every 0.25s');
  assert.equal(drag.isContinuousLaser, true, 'Dragonite must have continuous laser enabled');

  // Force knockback by putting Tyranitar next to frontline defender and resetting cooldowns
  tyr.x = frontTank.x;
  tyr.z = frontTank.z - 2.0;
  tyr.knockbackCooldown = 0;
  tyr.atkCooldown = 0;
  drag.z = -7.5;
  drag.laserActive = false;
  s15.events = [];
  for (let i = 0; i < 4; i++) Rules.stepBattlePure(s15, 0.05);
  assert.ok(s15.events.some((ev) => ev.type === 'tyranitarKnockback'), 'Tyranitar must trigger knockback ability');
  assert.ok(frontTank.z >= 4.0, `Knocked-back defender should be pushed to the back row (got z=${frontTank.z})`);
  assert.equal(drag.laserActive, true, 'Dragonite continuous laser should lock onto a target and stay visually on');
});

test('Wave 30 Mega Gardevoir Dazzling Gleam (10% heal + AoE) & Fairy Escorts (2x HP, 0.5x ATK)', () => {
  const s30 = Rules.createInitialGameStatePure();
  s30.gold = 9999;
  s30.wave = 30;
  const defender = Rules.placeUnitOnGridPure(s30, 'rubble', 2, 1).placement;
  Rules.startWaveCombatPure(s30);

  // Spawn all Wave 30 units by advancing spawnQueue without lethal combat
  defender.atkCooldown = 99;
  for (let i = 0; i < 120; i++) Rules.stepBattlePure(s30, 0.05);

  const gardevoir = s30.enemies.find((e) => e.speciesId === 'mega-gardevoir');
  const fairyEscort = s30.enemies.find((e) => e.speciesId !== 'mega-gardevoir');
  assert.ok(gardevoir && fairyEscort, 'Wave 30 must spawn Mega Gardevoir and Fairy escorts');
  const expectedFairyHp = Math.round(
    Rules.POKEMON_MAP[fairyEscort.speciesId].baseHp * Rules.WAVES[29].hpMult * 2.0 * Rules.ENEMY_HP_DIFFICULTY_MULT
  );
  assert.equal(fairyEscort.maxHp, expectedFairyHp, 'Wave 30 Fairy escorts must have 2x normal HP');

  // Damage both enemies to 50% HP and position Gardevoir near defender, then trigger Dazzling Gleam
  gardevoir.hp = Math.round(gardevoir.maxHp * 0.5);
  fairyEscort.hp = Math.round(fairyEscort.maxHp * 0.5);
  const gHpBefore = gardevoir.hp;
  const fHpBefore = fairyEscort.hp;
  gardevoir.x = defender.x;
  gardevoir.z = defender.z - 2.0;
  gardevoir.dazzlingGleamTimer = 4.98;
  const defHpBefore = defender.hp;

  Rules.stepBattlePure(s30, 0.05);
  assert.ok(s30.events.some((ev) => ev.type === 'dazzlingGleam'), 'Mega Gardevoir must emit dazzlingGleam every 5s');
  assert.ok(gardevoir.hp >= gHpBefore + Math.round(gardevoir.maxHp * 0.1) - 1, 'Dazzling Gleam must heal Gardevoir by 10% maxHP');
  assert.ok(fairyEscort.hp >= fHpBefore + Math.round(fairyEscort.maxHp * 0.1) - 1, 'Dazzling Gleam must heal Fairy allies by 10% maxHP');
  assert.ok(defender.hp < defHpBefore, 'Dazzling Gleam must deal small AoE damage to nearby Paw Patrol units');
});

test('Request #10 balance: Zuma/Mighty Zuma/Mandy/Rocky/Chase/Rubble/Mighty Marshall stats, zero non-Marshall splash, and triangle +35%', () => {
  assert.equal(Rules.TRIANGLE_STRONG_MULT, 1.51);
  assert.equal(Rules.DEFENDER_MAP.zuma.reflectRatio, 0.75);
  assert.equal(Rules.DEFENDER_MAP.zuma.mighty.reflectRatio, 1.125);
  assert.equal(Rules.DEFENDER_MAP.zuma.mighty.hp, 1290);
  assert.equal(Rules.DEFENDER_MAP.mandy.atk, 19);
  assert.equal(Rules.DEFENDER_MAP.rocky.atk, 84);
  assert.equal(Rules.DEFENDER_MAP.rocky.mighty.atk, 252);
  assert.equal(Rules.DEFENDER_MAP.chase.atk, 83);
  assert.equal(Rules.DEFENDER_MAP.chase.mighty.atk, 286);
  assert.equal(Rules.DEFENDER_MAP.rubble.atk, 56);
  assert.equal(Rules.getMightyUpgradeCostPure('zuma'), 306);
  assert.equal(Rules.getMightyUpgradeCostPure('rocky'), 376);
  assert.equal(Rules.getMightyUpgradeCostPure('skye'), 477);
  assert.equal(Rules.getMightyUpgradeCostPure('rubble'), 305);
  assert.equal(Rules.getMightyUpgradeCostPure('chase'), 785);
  assert.equal(Rules.getMightyUpgradeCostPure('marshall'), 900);
  assert.equal(Rules.DEFENDER_MAP.marshall.mighty.atk, 620);

  // Splash damage removed from all Paw Patrol Mages except Marshall, and all Warriors
  for (const u of Rules.DEFENDER_UNITS) {
    if (u.id === 'marshall') {
      assert.ok(u.splashRadius > 2.5 && u.mighty.splashRadius > 3.5, 'Marshall & Mighty Marshall retain AOE splash');
    } else if (u.combatClass === 'mage' || u.combatClass === 'warrior') {
      assert.equal(u.splashRadius, 0, `${u.id} (${u.combatClass}) must have splashRadius = 0`);
      if (u.mighty) {
        assert.equal(u.mighty.splashRadius, 0, `Mighty ${u.id} (${u.combatClass}) must have splashRadius = 0`);
      }
    }
  }
});

test('Humdinger can only have 1 active acid pool for 5s before recasting; 2 Humdingers keep 1 each', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  const h1 = Rules.placeUnitOnGridPure(s, 'humdinger', 1, 3).placement;
  const h2 = Rules.placeUnitOnGridPure(s, 'humdinger', 3, 3).placement;
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];

  const targetA = {
    uid: 9201, speciesId: 'pikachu', name: 'A', stage: 1, combatClass: 'mage',
    isBoss: false, isMiniBoss: false, x: -3.5, z: -2.0, hp: 5000, maxHp: 5000,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  s.enemies = [targetA];

  // Disable h2 temporarily so h1 casts first
  h2.atkCooldown = 99;
  h1.atkCooldown = 0;
  for (let i = 0; i < 15; i++) Rules.stepBattlePure(s, 0.05);
  assert.equal(s.acidPools.length, 1, 'First Humdinger spawns 1 acid pool');
  const firstPool = s.acidPools[0];
  assert.equal(firstPool.ownerUid, h1.uid);
  const initialX = firstPool.x;

  // Move targetA far away & force h1 to fire again before 5s passes: pool MUST NOT move or double
  targetA.x = 3.5;
  targetA.z = -1.0;
  h1.atkCooldown = 0;
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(s, 0.05);
  assert.equal(s.acidPools.length, 1, 'Humdinger cannot spawn a second pool while its 5s pool is active');
  assert.equal(s.acidPools[0].uid, firstPool.uid, 'Existing acid pool must persist rather than being replaced');
  assert.equal(s.acidPools[0].x, initialX, 'Existing acid pool must not move while active (<5s)');

  // Now let h2 attack: a separate Humdinger gets its own 1 pool
  h2.atkCooldown = 0;
  for (let i = 0; i < 15; i++) Rules.stepBattlePure(s, 0.05);
  assert.equal(s.acidPools.length, 2, 'Two distinct Humdingers can each maintain 1 active pool');

  // Advance past remaining ~3.2s of firstPool so it expires, then h1 can cast at targetA new location
  h2.atkCooldown = 99;
  for (let i = 0; i < 75; i++) Rules.stepBattlePure(s, 0.05);
  assert.ok(
    s.acidPools.some((p) => p.ownerUid === h1.uid && Math.abs(p.x - 3.5) < 0.8),
    'Once its 5s pool expires, Humdinger can recast a new pool at the new target location'
  );
});

test('Enemy height scaling: Wave 15 +75% larger, Wave 31 Tyranitar normal-sized, Wave 35 escorts <= 60% Mewtwo height', () => {
  const s = Rules.createInitialGameStatePure();
  const w15 = Rules.getWaveDefinitionPure(15);
  const t15 = Rules.createEnemyFromSpec(s, 'tyranitar', w15, 2, 2, 1.0);
  const d15 = Rules.createEnemyFromSpec(s, 'dragonite', w15, 2, 2, 1.0);
  assert.ok(Math.abs(t15.targetWorldHeight - 4.43) < 0.05);
  assert.ok(Math.abs(d15.targetWorldHeight - 4.43) < 0.05);

  const w31 = Rules.getWaveDefinitionPure(31);
  const t31 = Rules.createEnemyFromSpec(s, 'tyranitar', w31, 0, 3, 1.0);
  const g31 = Rules.createEnemyFromSpec(s, 'garchomp', w31, 1, 3, 1.0);
  assert.equal(t31.targetWorldHeight, g31.targetWorldHeight, 'Wave 31 Tyranitar matches other Wave 31 Pokémon heights');
  assert.equal(t31.hasKnockback, false, 'Wave 31 Tyranitar must NOT have knockback');

  const w35 = Rules.getWaveDefinitionPure(35);
  const m35 = Rules.createEnemyFromSpec(s, 'mewtwo', w35, 3, 4, 1.0);
  const t35 = Rules.createEnemyFromSpec(s, 'tyranitar', w35, 0, 4, 1.0);
  const mel35 = Rules.createEnemyFromSpec(s, 'melmetal', w35, 1, 4, 1.0);
  const zyg35 = Rules.createEnemyFromSpec(s, 'zygarde', w35, 2, 4, 1.0);
  assert.equal(t35.hasKnockback, false, 'Wave 35 Tyranitar must NOT have knockback');
  for (const esc of [t35, mel35, zyg35]) {
    assert.ok(
      esc.targetWorldHeight <= m35.targetWorldHeight * 0.60,
      `Wave 35 ${esc.speciesId} height (${esc.targetWorldHeight}) must be <= 60% of Mewtwo (${m35.targetWorldHeight})`
    );
  }
});

test('Ryder King Upgrades: 2-tier Regen (2%->5%), Team Damage (+10%->+25%), and Ryder Final-Hit Kill Gold (+2->+5)', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 2000;

  // 1. Regen Track: Tier 1 (2%/s) -> Tier 2 (5%/s)
  assert.equal(Rules.getRyderRegenRatePure(s), 0);
  assert.equal(Rules.upgradeRyderPure(s, 'regen').ok, true);
  assert.equal(Rules.getRyderRegenRatePure(s), 0.02);
  assert.equal(Rules.upgradeRyderPure(s, 'regen').ok, true);
  assert.equal(Rules.getRyderRegenRatePure(s), 0.05);
  assert.equal(Rules.upgradeRyderPure(s, 'regen').reason, 'maxed');

  // 2. Team Damage Track: Tier 1 (+10%) -> Tier 2 (+25%)
  assert.equal(Rules.getTeamDamageMultPure(s), 1.0);
  assert.equal(Rules.upgradeRyderPure(s, 'dmg').ok, true);
  assert.equal(Rules.getTeamDamageMultPure(s), 1.10);
  assert.equal(Rules.upgradeRyderPure(s, 'dmg').ok, true);
  assert.equal(Rules.getTeamDamageMultPure(s), 1.25);

  // 3. Ryder KO Coins Track: Tier 1 (+2g) -> Tier 2 (+5g) with kid-friendly KO wording (no "kill")
  assert.ok(!/kill/i.test(Rules.RYDER_UPGRADES.killGold.name), 'Ryder upgrade name must avoid "kill"');
  assert.ok(/ko/i.test(Rules.RYDER_UPGRADES.killGold.name), 'Ryder upgrade name must use "KO"');
  for (const tier of Rules.RYDER_UPGRADES.killGold.tiers) {
    assert.ok(!/kill/i.test(tier.label), `Tier label "${tier.label}" must avoid "kill"`);
    assert.ok(/ko/i.test(tier.label) && /ryder/i.test(tier.label), `Tier label "${tier.label}" must clarify Ryder-only KO bonus`);
  }
  assert.equal(Rules.getRyderKillGoldBonusPure(s), 0);
  assert.equal(Rules.upgradeRyderPure(s, 'killGold').ok, true);
  assert.equal(Rules.getRyderKillGoldBonusPure(s), 2);
  assert.equal(Rules.upgradeRyderPure(s, 'killGold').ok, true);
  assert.equal(Rules.getRyderKillGoldBonusPure(s), 5);

  // Verify Regen in combat, Team Damage (+25%) on Pup & Ryder, and Kill Gold ONLY on Ryder final hit
  const carlos = Rules.placeUnitOnGridPure(s, 'carlos', 2, 5).placement; // same class vs ranger = 1.0x
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];
  s.ryderHp = Math.round(s.ryderMaxHp * 0.5);
  const ryderBefore = s.ryderHp;

  const dummyRanger = {
    uid: 9501, speciesId: 'scyther', name: 'Dummy', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: 0, z: 3.0, hp: 1000, maxHp: 1000,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 10, scale: 1,
    atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  s.enemies = [dummyRanger];
  carlos.atkCooldown = 0;
  s.ryderAtkCooldown = 99;
  // Step 1 second -> Carlos hits boosted (+25% => 25 * 1.25 = 31) and Ryder regenerates 5%/s!
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(s, 0.05);
  assert.ok(s.ryderHp > ryderBefore + s.ryderMaxHp * 0.04, 'Ryder self-heal regen must restore ~5% maxHp/sec');
  const carlosProjOrDmg = 1000 - dummyRanger.hp;
  assert.ok(carlosProjOrDmg >= Math.round(25 * 1.25), `Team +25% dmg must boost Carlos attack (dealt ${carlosProjOrDmg})`);

  // Verify Pup final hit does NOT grant Ryder +5 kill gold
  const ePupKill = {
    uid: 9502, speciesId: 'pikachu', name: 'PupTarget', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: carlos.x, z: carlos.z - 2.0, hp: 5, maxHp: 100,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 4, scale: 1,
    atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  const dummyKeepAlive = {
    uid: 9599, speciesId: 'scyther', name: 'KeepAlive', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: 5, z: -25, hp: 99999, maxHp: 99999,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.0001, gold: 10, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  s.enemies = [ePupKill, dummyKeepAlive];
  s.ryderAtkCooldown = 99;
  carlos.atkCooldown = 0;
  const goldBeforePupKill = s.gold;
  for (let i = 0; i < 15 && ePupKill.alive; i++) Rules.stepBattlePure(s, 0.05);
  assert.equal(ePupKill.alive, false);
  assert.equal(s.gold - goldBeforePupKill, 4, 'Pup final hit must only award normal 4g (no Ryder +5 kill bonus)');

  // Verify Ryder final hit DOES grant +5 kill gold bonus
  const eRyderKill = {
    uid: 9503, speciesId: 'pikachu', name: 'RyderTarget', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: 0, z: Rules.RYDER_Z - 2.0, hp: 5, maxHp: 100,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 4, scale: 1,
    atkCooldown: 2, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  carlos.atkCooldown = 99;
  s.enemies = [eRyderKill, dummyKeepAlive];
  s.ryderAtkCooldown = 0;
  const goldBeforeRyderKill = s.gold;
  for (let i = 0; i < 20 && eRyderKill.alive; i++) Rules.stepBattlePure(s, 0.05);
  assert.equal(eRyderKill.alive, false);
  assert.equal(s.gold - goldBeforeRyderKill, 4 + 5, 'Ryder final hit must award normal 4g + 5g Ryder kill bonus');
});

test('Chase (+15% -> 83) and Mighty Chase (+40% -> 286) buffs keep exact gold costs', () => {
  assert.equal(Rules.DEFENDER_MAP.chase.atk, 83);
  assert.equal(Rules.DEFENDER_MAP.chase.cost, 235);
  assert.equal(Rules.DEFENDER_MAP.chase.mighty.atk, 286);
  assert.equal(Rules.getMightyUpgradeCostPure('chase'), 785);
});

test('Pokemon attack Ryder from normal range, Ryder is immune to special abilities, and Ryder retaliates at any range only against attackers', () => {
  // 1. Ranged Pokemon (Pikachu range 4.8) stops at normal range (~4.6 when RYDER_Z=9.4) and shoots Ryder
  const s = Rules.createInitialGameStatePure();
  s.wave = 5;
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];
  s.ryderAtkCooldown = 99;
  const pika = {
    uid: 9601, speciesId: 'pikachu', name: 'Pikachu', stage: 1, combatClass: 'mage',
    isBoss: false, isMiniBoss: false, x: 0, z: Rules.RYDER_Z - 4.7, hp: 500, maxHp: 500,
    atk: 18, attackInterval: 1.0, range: 4.8, hitRadius: 0, speed: 1.5, gold: 4, scale: 1,
    atkCooldown: 0, faceYaw: 0, attackAnimTimer: 0, alive: true, isAttackingRyder: false,
  };
  s.enemies = [pika];
  const zBefore = pika.z;
  const ryderHpBefore = s.ryderHp;
  Rules.stepBattlePure(s, 0.05);
  assert.equal(pika.z, zBefore, 'Ranged Pokemon within its normal range of Ryder must stop and attack without walking to RYDER_ENGAGE_Z');
  assert.equal(pika.isAttackingRyder, true, 'Enemy attacking Ryder from range must set isAttackingRyder = true');
  assert.ok(s.projectiles.some((p) => p.fromSide === 'enemy' && p.targetKind === 'ryder'), 'Ranged enemy must fire projectile at Ryder');
  for (let i = 0; i < 15; i++) Rules.stepBattlePure(s, 0.05);
  assert.ok(s.ryderHp < ryderHpBefore, 'Ranged projectile hitting Ryder must deal damage');

  // 2. Ryder attacks a distant Pokemon ONLY if it is attacking Ryder; ignores non-attackers outside RYDER_KING_CONFIG.range (4.3)
  const s2 = Rules.createInitialGameStatePure();
  s2.wave = 5;
  Rules.startWaveCombatPure(s2);
  s2.spawnQueue = [];
  const farAttacker = {
    uid: 9602, speciesId: 'lugia', name: 'Lugia', stage: 3, combatClass: 'ranger',
    isBoss: false, isMiniBoss: true, x: 0, z: 0.2, hp: 900, maxHp: 900, // dist = 9.2 > 4.3, <= Lugia range 9.8
    atk: 10, attackInterval: 1.5, range: 9.8, hitRadius: 0, speed: 1.1, gold: 20, scale: 1,
    atkCooldown: 0.5, faceYaw: 0, attackAnimTimer: 0, alive: true, isAttackingRyder: false,
  };
  const closerNonAttacker = {
    uid: 9603, speciesId: 'charizard', name: 'Charizard', stage: 3, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: 0, z: 2.5, hp: 200, maxHp: 200, // dist = 6.9 > 4.3 and > Charizard range
    atk: 10, attackInterval: 1.5, range: 4.9, hitRadius: 0, speed: 0.001, gold: 10, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true, isAttackingRyder: false,
  };
  s2.enemies = [closerNonAttacker, farAttacker];
  s2.ryderAtkCooldown = 0;
  Rules.stepBattlePure(s2, 0.05);
  assert.equal(farAttacker.isAttackingRyder, true);
  assert.equal(closerNonAttacker.isAttackingRyder, false);
  const ryderProj = s2.projectiles.find((p) => p.fromUnitId === 'ryder');
  assert.ok(ryderProj, 'Ryder must fire at distant enemy attacking him');
  assert.equal(ryderProj.targetUid, farAttacker.uid, 'Ryder must target the enemy attacking him at long range and ignore closer non-attacker outside normal range');

  // Verify non-attacking enemy outside Ryder normal range is NOT targeted by Ryder
  const s3 = Rules.createInitialGameStatePure();
  Rules.startWaveCombatPure(s3);
  s3.spawnQueue = [];
  s3.enemies = [{
    uid: 9604, speciesId: 'charizard', name: 'Charizard', stage: 3, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: 0, z: 2.5, hp: 200, maxHp: 200,
    atk: 10, attackInterval: 1.5, range: 4.9, hitRadius: 0, speed: 0.001, gold: 10, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true, isAttackingRyder: false,
  }];
  s3.ryderAtkCooldown = 0;
  Rules.stepBattlePure(s3, 0.05);
  assert.equal(s3.projectiles.some((p) => p.fromUnitId === 'ryder'), false, 'Ryder must NOT fire beyond normal range when enemy is not attacking him');

  // 3. Ryder is immune to special abilities (Mega Blastoise Earthquake, Hyper Beam, Dazzling Gleam, Psychic Glare)
  const s4 = Rules.createInitialGameStatePure();
  s4.wave = 20;
  Rules.startWaveCombatPure(s4);
  s4.spawnQueue = [];
  const blastoise = Rules.createEnemyFromSpec(s4, 'mega-blastoise', Rules.getWaveDefinitionPure(20), 2, 3, 1.0);
  blastoise.x = 0;
  blastoise.z = Rules.RYDER_Z - 2.0;
  blastoise.earthquakeTimer = 4.98;
  blastoise.atkCooldown = 99;
  const rayquaza = Rules.createEnemyFromSpec(s4, 'mega-rayquaza', Rules.getWaveDefinitionPure(40), 2, 1, 1.0);
  rayquaza.x = 0;
  rayquaza.z = Rules.RYDER_Z - 3.0;
  rayquaza.hyperBeamCycle = (7.0 / 1.3) - 0.02;
  rayquaza.atkCooldown = 99;
  const gardevoir = Rules.createEnemyFromSpec(s4, 'mega-gardevoir', Rules.getWaveDefinitionPure(30), 2, 1, 1.0);
  gardevoir.x = 0;
  gardevoir.z = Rules.RYDER_Z - 2.0;
  gardevoir.dazzlingGleamTimer = 4.98;
  gardevoir.atkCooldown = 99;
  s4.enemies = [blastoise, rayquaza, gardevoir];
  const rHpImmuneBefore = s4.ryderHp;
  Rules.stepBattlePure(s4, 0.05);
  assert.equal(s4.ryderHp, rHpImmuneBefore, 'Ryder must take 0 damage from Mega Blastoise Earthquake, Hyper Beam, and Dazzling Gleam');
  assert.equal(s4.events.some((ev) => ev.type === 'hyperBeam'), false, 'Hyper Beam cannot target Ryder when no Paw Patrol defenders exist');
});

test('End-of-round summary tracks Most Damage and Most Blocked per round and resets cleanly next wave', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  const rocky = Rules.placeUnitOnGridPure(s, 'rocky', 1, 3).placement;
  const rubble = Rules.placeUnitOnGridPure(s, 'rubble', 2, 1).placement;
  const turbot = Rules.placeUnitOnGridPure(s, 'captain_turbot', 3, 1).placement;
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];

  // Create one weak enemy for Rocky to kill and verify roundDamageDealt + roundDamageBlocked
  const target = {
    uid: 9701, speciesId: 'pikachu', name: 'Target', stage: 1, combatClass: 'mage',
    isBoss: false, isMiniBoss: false, x: rocky.x, z: rocky.z - 2.0, hp: 120, maxHp: 120,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 4, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  s.enemies = [target];
  // Simulate Rubble blocking 100 incoming damage (takes 50 with 50% mitigation -> blocked 100) and Turbot dodging 40
  Rules.damageDefenderPure(s, rubble, 100, target);
  turbot.hitCount = 2; // next hit is 3rd -> dodge
  Rules.damageDefenderPure(s, turbot, 40, target);
  // Ultimate KO should NOT inflate blocked stats
  Rules.damageDefenderPure(s, turbot, 99999, target, { isUltimateKo: true });
  assert.equal(rubble.roundDamageBlocked, 100);
  assert.equal(turbot.roundDamageBlocked, 40);

  rocky.atkCooldown = 0;
  s.ryderAtkCooldown = 99;
  for (let i = 0; i < 30 && s.phase === 'combat'; i++) {
    Rules.stepBattlePure(s, 0.05);
  }
  assert.equal(s.phase, 'build', 'Wave must clear once enemy is defeated');
  const clearEv = s.events.find((ev) => ev.type === 'clear');
  assert.ok(clearEv && clearEv.roundSummary, 'Clear event must include roundSummary');
  assert.equal(clearEv.roundSummary.wave, 1);
  assert.equal(clearEv.roundSummary.topDamager.unitId, 'rocky');
  assert.equal(clearEv.roundSummary.topDamager.value, 120);
  assert.equal(clearEv.roundSummary.topBlocker.unitId, 'rubble');
  assert.equal(clearEv.roundSummary.topBlocker.value, 100);

  // Starting wave 2 combat must reset round counters to 0
  Rules.startWaveCombatPure(s);
  assert.equal(rocky.roundDamageDealt, 0);
  assert.equal(rubble.roundDamageBlocked, 0);
});

test('Special damage sources count toward round damage calculation (Zuma reflect, Rocky bounce, Marshall AoE, Humdinger acid pool)', () => {
  // 1. Zuma reflect damage counts toward roundDamageDealt & topDamager
  const sZ = Rules.createInitialGameStatePure();
  sZ.gold = 9999;
  const zuma = Rules.placeUnitOnGridPure(sZ, 'zuma', 2, 1).placement;
  Rules.startWaveCombatPure(sZ);
  sZ.spawnQueue = [];
  zuma.atkCooldown = 99; // isolate reflect damage only
  sZ.ryderAtkCooldown = 99;
  const att = {
    uid: 9801, speciesId: 'pikachu', name: 'Attacker', stage: 1, combatClass: 'warrior',
    isBoss: false, isMiniBoss: false, x: zuma.x, z: zuma.z - 1.0, hp: 75, maxHp: 75,
    atk: 100, attackInterval: 2, range: 2.0, hitRadius: 0, speed: 0.001, gold: 4, scale: 1,
    atkCooldown: 0, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  sZ.enemies = [att];
  Rules.stepBattlePure(sZ, 0.05);
  assert.equal(zuma.roundDamageDealt, 75, 'Zuma reflect damage (75% of 100) must count in roundDamageDealt');
  const clearZ = sZ.events.find((ev) => ev.type === 'clear');
  assert.ok(clearZ && clearZ.roundSummary && clearZ.roundSummary.topDamager.unitId === 'zuma');
  assert.equal(clearZ.roundSummary.topDamager.value, 75);

  // 2. Rocky primary + bouncing attack damage counts in roundDamageDealt
  const sR = Rules.createInitialGameStatePure();
  sR.gold = 9999;
  const rocky = Rules.placeUnitOnGridPure(sR, 'rocky', 2, 3).placement;
  Rules.startWaveCombatPure(sR);
  sR.spawnQueue = [];
  sR.ryderAtkCooldown = 99;
  const r1 = {
    uid: 9811, speciesId: 'pikachu', name: 'R1', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: rocky.x, z: rocky.z - 2.0, hp: 200, maxHp: 200,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  const r2 = {
    uid: 9812, speciesId: 'pikachu', name: 'R2', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: rocky.x + 1.5, z: rocky.z - 2.5, hp: 200, maxHp: 200,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  const r3 = {
    uid: 9813, speciesId: 'pikachu', name: 'R3', stage: 1, combatClass: 'ranger',
    isBoss: false, isMiniBoss: false, x: rocky.x + 3.0, z: rocky.z - 2.5, hp: 200, maxHp: 200,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  sR.enemies = [r1, r2, r3];
  rocky.atkCooldown = 0;
  for (let i = 0; i < 15; i++) {
    Rules.stepBattlePure(sR, 0.05);
    if (r2.hp < 200 && r3.hp < 200) break;
  }
  const expectedRockyTotal = (200 - r1.hp) + (200 - r2.hp) + (200 - r3.hp);
  assert.ok(r2.hp < 200 && r3.hp < 200, 'Rocky bounce must hit extra targets');
  assert.equal(Math.round(rocky.roundDamageDealt), Math.round(expectedRockyTotal), 'Rocky primary + bounce damage must sum accurately in roundDamageDealt');

  // 3. Marshall AoE primary + splash hits count in roundDamageDealt
  const sM = Rules.createInitialGameStatePure();
  sM.gold = 9999;
  const marshall = Rules.placeUnitOnGridPure(sM, 'marshall', 2, 4).placement;
  Rules.startWaveCombatPure(sM);
  sM.spawnQueue = [];
  sM.ryderAtkCooldown = 99;
  const m1 = {
    uid: 9821, speciesId: 'pikachu', name: 'M1', stage: 1, combatClass: 'mage',
    isBoss: false, isMiniBoss: false, x: marshall.x, z: marshall.z - 2.0, hp: 500, maxHp: 500,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  const m2 = {
    uid: 9822, speciesId: 'pikachu', name: 'M2', stage: 1, combatClass: 'mage',
    isBoss: false, isMiniBoss: false, x: marshall.x + 1.2, z: marshall.z - 2.0, hp: 500, maxHp: 500,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  sM.enemies = [m1, m2];
  marshall.atkCooldown = 0;
  for (let i = 0; i < 15; i++) {
    Rules.stepBattlePure(sM, 0.05);
    if (m2.hp < 500) break;
  }
  const expectedMarshallTotal = (500 - m1.hp) + (500 - m2.hp);
  assert.ok(m2.hp < 500, 'Marshall AoE splash must damage nearby enemy');
  assert.equal(Math.round(marshall.roundDamageDealt), Math.round(expectedMarshallTotal), 'Marshall AoE damage must count primary + all splash hits');

  // 4. Humdinger acid pool damage ticks count in roundDamageDealt
  const sH = Rules.createInitialGameStatePure();
  sH.gold = 9999;
  const hum = Rules.placeUnitOnGridPure(sH, 'humdinger', 2, 3).placement;
  Rules.startWaveCombatPure(sH);
  sH.spawnQueue = [];
  sH.ryderAtkCooldown = 99;
  const hTarget = {
    uid: 9831, speciesId: 'pikachu', name: 'H1', stage: 1, combatClass: 'mage',
    isBoss: false, isMiniBoss: false, x: hum.x, z: hum.z - 2.0, hp: 500, maxHp: 500,
    atk: 0, attackInterval: 2, range: 1.2, hitRadius: 0, speed: 0.001, gold: 2, scale: 1,
    atkCooldown: 99, faceYaw: 0, attackAnimTimer: 0, alive: true,
  };
  sH.enemies = [hTarget];
  hum.atkCooldown = 0;
  for (let i = 0; i < 15 && sH.acidPools.length === 0; i++) {
    Rules.stepBattlePure(sH, 0.05);
  }
  assert.equal(sH.acidPools.length, 1, 'Humdinger must spawn 1 acid pool');
  hum.atkCooldown = 99; // disable further direct attacks so only acid pool ticks damage hTarget
  const dmgBeforeAcid = hum.roundDamageDealt;
  const hpBeforeAcid = hTarget.hp;
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(sH, 0.05); // 1.0s of acid ticks
  const acidDealt = hpBeforeAcid - hTarget.hp;
  assert.ok(acidDealt > 0, 'Humdinger acid pool must deal damage over time');
  assert.equal(
    Math.round(hum.roundDamageDealt - dmgBeforeAcid),
    Math.round(acidDealt),
    'Humdinger acid pool DoT damage must count in roundDamageDealt'
  );
});

test('Waves 11-40 sliding-scale HP (+11% to +40%, Waves 1-10 untouched), Lugia 7s 25-dmg wave, Skye non-stacking heal, Mewtwo 1/3 scaling, and Gardevoir team heal alert', () => {
  // 1. Waves 1-10 remain unchanged and Waves 11-40 apply sliding scale (+11% -> +40%)
  assert.equal(Rules.getWaveDefinitionPure(1).hpMult, 0.70, 'Wave 1 hpMult untouched');
  assert.equal(Rules.getWaveDefinitionPure(10).hpMult, 0.82, 'Wave 10 hpMult untouched');
  assert.equal(Rules.getWaveDefinitionPure(11).hpMult, 1.3875, 'Wave 11 hpMult reflects +11% buff (1.25 * 1.11)');
  assert.equal(Rules.getWaveDefinitionPure(21).hpMult, 1.2778, 'Wave 21 hpMult reflects +21% buff');
  assert.equal(Rules.getWaveDefinitionPure(30).bossHpMult, 1.2316, 'Wave 30 Mega Gardevoir bossHpMult reflects +30% sliding buff');
  assert.equal(Rules.getWaveDefinitionPure(30).hpMult, 5.3352, 'Wave 30 Fairy escorts hpMult reflects +30% sliding buff');
  assert.equal(Rules.getWaveDefinitionPure(40).hpMult, 2.8, 'Wave 40 Mega Rayquaza hpMult reflects +40% sliding buff (2.0 * 1.4)');

  // 2. Skye + Mighty Skye healing does NOT stack — only takes the greater (9%/sec, not 5% + 9% = 14%/sec)
  const sSkye = Rules.createInitialGameStatePure();
  sSkye.gold = 9999;
  const tank = Rules.placeUnitOnGridPure(sSkye, 'rubble', 2, 1).placement;
  Rules.placeUnitOnGridPure(sSkye, 'skye', 1, 2); // 5%/sec regular Skye
  const mightySkye = Rules.placeUnitOnGridPure(sSkye, 'skye', 3, 2).placement;
  Rules.upgradePlacementToMightyPure(sSkye, mightySkye.uid); // 9%/sec Mighty Skye
  Rules.startWaveCombatPure(sSkye);
  sSkye.spawnQueue = [];
  const dummy = Rules.createEnemyFromSpec(sSkye, 'pikachu', Rules.getWaveDefinitionPure(1), 2, 1, 1.0);
  dummy.hp = 99999;
  dummy.atk = 0;
  dummy.speed = 0;
  dummy.z = -9.0;
  sSkye.enemies = [dummy];
  tank.hp = 100;
  for (let i = 0; i < 20; i++) Rules.stepBattlePure(sSkye, 0.05); // 1.0s
  const healedAmt = tank.hp - 100;
  const expectedMightyOnly = tank.maxHp * 0.09; // 9% = 54.72 HP/s, NOT 14% = 85.12 HP/s
  assert.ok(
    Math.abs(healedAmt - expectedMightyOnly) < 1.0,
    `Overlapping Skye (5%) + Mighty Skye (9%) must heal at max rate (${expectedMightyOnly.toFixed(2)}), got ${healedAmt.toFixed(2)}`
  );

  // 3. Lugia 7s Tidal Wave deals 25 damage to every alive Paw Patrol unit (Ryder immune) and emits lugiaWave
  const sLug = Rules.createInitialGameStatePure();
  sLug.gold = 9999;
  sLug.wave = 25;
  const u1 = Rules.placeUnitOnGridPure(sLug, 'chase', 1, 4).placement;
  const u2 = Rules.placeUnitOnGridPure(sLug, 'katie', 3, 4).placement;
  Rules.startWaveCombatPure(sLug);
  sLug.spawnQueue = [];
  const lugia = Rules.createEnemyFromSpec(sLug, 'lugia', Rules.getWaveDefinitionPure(25), 2, 1, 1.0);
  lugia.atk = 0;
  lugia.atkCooldown = 999; // isolate tidal wave 25 dmg
  lugia.z = -10.0;
  sLug.enemies = [lugia];
  const ryderBefore = sLug.ryderHp;
  for (let i = 0; i < 141; i++) Rules.stepBattlePure(sLug, 0.05); // 7.05s
  assert.ok(sLug.events.some((ev) => ev.type === 'lugiaWave' && ev.dmg === 25), 'Lugia must emit lugiaWave every 7s');
  assert.equal(u1.maxHp - u1.hp, 25, 'Lugia tidal wave must deal 25 damage to Chase');
  assert.equal(u2.maxHp - u2.hp, 25, 'Lugia tidal wave must deal 25 damage to Katie');
  assert.equal(sLug.ryderHp, ryderBefore, 'Ryder must remain immune to Lugia tidal wave');

  // 4. Mewtwo Psychic Glare scales 1/3 with 9 alive units -> freezes 3
  const sMew9 = Rules.createInitialGameStatePure();
  sMew9.gold = 9999;
  sMew9.wave = 35;
  for (let i = 0; i < 9; i++) {
    Rules.placeUnitOnGridPure(sMew9, 'chase', i % 5, 3 + Math.floor(i / 5));
  }
  Rules.startWaveCombatPure(sMew9);
  sMew9.spawnQueue = [];
  const mew9 = Rules.createEnemyFromSpec(sMew9, 'mewtwo', Rules.getWaveDefinitionPure(35), 2, 1, 1.0);
  mew9.atk = 0;
  mew9.z = -10.0;
  sMew9.enemies = [mew9];
  for (let i = 0; i < 101; i++) Rules.stepBattlePure(sMew9, 0.05);
  assert.equal(sMew9.placements.filter((p) => (p.fearRemaining || 0) > 0).length, 3, 'Mewtwo must freeze 1/3 of 9 alive units (3)');

  // 5. Hoarding gold from Wave 21+ (zero spending after clearing Wave 20) must lose before beating Wave 40
  const state = Rules.createInitialGameStatePure();
  let failedWave = null;
  for (let w = 1; w <= 40; w++) {
    if (w <= 20) {
      let guard = 0;
      while (guard++ < 25) {
        let acted = false;
        const tanks = state.placements.filter((p) => Rules.DEFENDER_MAP[p.unitId]?.combatClass === 'warrior').length;
        const healers = state.placements.filter((p) => p.unitId === 'skye').length;
        const order = tanks < 2 + Math.floor(w / 5)
          ? ['zuma', 'rubble', 'captain_turbot']
          : healers < 1 + Math.floor(w / 10)
            ? ['skye', 'humdinger', 'katie']
            : ['marshall', 'chase', 'rocky', 'skye', 'zuma', 'humdinger'];
        for (const uid of order) {
          const u = Rules.DEFENDER_MAP[uid];
          if (!u || state.gold < u.cost) continue;
          const rows = uid === 'skye' ? [2, 3, 4, 5] : u.combatClass === 'warrior' ? [0, 1, 2] : [4, 5, 3, 2];
          let placed = false;
          for (const r of rows) {
            for (const c of [2, 1, 3, 0, 4]) {
              if (!Rules.getPlacementAtTilePure(state, c, r) && Rules.placeUnitOnGridPure(state, uid, c, r).ok) {
                acted = true;
                placed = true;
                break;
              }
            }
            if (placed) break;
          }
          if (acted) break;
        }
        if (!acted) break;
      }
    }
    Rules.startWaveCombatPure(state);
    simulateCombatToEnd(state, 180);
    if (state.status !== 'playing') {
      failedWave = w;
      break;
    }
  }
  assert.equal(state.status, 'gameover', 'Not spending gold on Waves 21-40 should result in defeat');
  assert.ok(failedWave !== null && failedWave >= 21 && failedWave <= 40, `Expected defeat inside Waves 21-40 when hoarding gold (failedWave=${failedWave})`);
});

test('Unit targeting modes (Nearest -> First -> Strongest -> Weakest) change target selection in combat', () => {
  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  const carlos = Rules.placeUnitOnGridPure(s, 'carlos', 2, 4).placement; // range 9.8, z = 3.2
  assert.equal(carlos.targetingMode, 'nearest', 'New placements default to nearest targeting');

  const c1 = Rules.cyclePlacementTargetingModePure(s, carlos.uid);
  assert.equal(c1.ok, true);
  assert.equal(c1.mode, 'first');
  assert.equal(carlos.targetingMode, 'first');
  assert.equal(Rules.cyclePlacementTargetingModePure(s, carlos.uid).mode, 'strongest');
  assert.equal(Rules.cyclePlacementTargetingModePure(s, carlos.uid).mode, 'weakest');
  assert.equal(Rules.cyclePlacementTargetingModePure(s, carlos.uid).mode, 'nearest');

  function makeDummyEnemy(uid, z, hp) {
    return {
      uid,
      speciesId: 'snorunt',
      name: `Dummy ${uid}`,
      stage: 1,
      combatClass: 'warrior',
      isBoss: false,
      isMiniBoss: false,
      isLegendary: false,
      isShiny: false,
      x: 0,
      z,
      hp,
      maxHp: Math.max(hp, 500),
      atk: 0,
      attackInterval: 2,
      range: 1.0,
      hitRadius: 0,
      speed: 0.001,
      gold: 2,
      scale: 1,
      atkCooldown: 99,
      faceYaw: 0,
      attackAnimTimer: 0,
      alive: true,
    };
  }

  function shootWithMode(mode) {
    const sim = Rules.createInitialGameStatePure();
    sim.gold = 9999;
    const unit = Rules.placeUnitOnGridPure(sim, 'carlos', 2, 4).placement;
    Rules.setPlacementTargetingModePure(sim, unit.uid, mode);
    Rules.startWaveCombatPure(sim);
    sim.spawnQueue = [];
    sim.ryderAtkCooldown = 99;
    unit.atkCooldown = 0;
    sim.enemies = [
      makeDummyEnemy(9901, 1.8, 250),  // nearest to carlos (dist ~1.4), medium z, mid HP
      makeDummyEnemy(9902, 6.2, 300),  // first (highest z toward Ryder, dist ~3.0)
      makeDummyEnemy(9903, -1.0, 900), // strongest HP (dist ~4.2)
      makeDummyEnemy(9904, -2.0, 45),  // weakest HP (dist ~5.2)
    ];
    Rules.stepBattlePure(sim, 0.05);
    const proj = sim.projectiles.find((pr) => pr.fromUnitId === 'carlos');
    return proj ? proj.targetUid : null;
  }

  assert.equal(shootWithMode('nearest'), 9901, 'Nearest mode targets closest enemy');
  assert.equal(shootWithMode('first'), 9902, 'First mode targets enemy closest to Ryder (highest z)');
  assert.equal(shootWithMode('strongest'), 9903, 'Strongest mode targets highest current HP enemy');
  assert.equal(shootWithMode('weakest'), 9904, 'Weakest mode targets lowest current HP enemy');
});

test('Pokemon Enrage compounds +10% DPS every 30s and increases enemy damage', () => {
  assert.equal(Rules.getEnrageStacksPure(29.9), 0);
  assert.equal(Rules.getEnrageStacksPure(30), 1);
  assert.equal(Rules.getEnrageStacksPure(60), 2);
  assert.equal(Rules.getEnrageStacksPure(90), 3);
  assert.ok(Math.abs(Rules.getEnrageMultiplierPure(0) - 1.0) < 1e-6);
  assert.ok(Math.abs(Rules.getEnrageMultiplierPure(30) - 1.1) < 1e-6);
  assert.ok(Math.abs(Rules.getEnrageMultiplierPure(60) - 1.21) < 1e-6);
  assert.ok(Math.abs(Rules.getEnrageMultiplierPure(90) - 1.331) < 1e-6);

  const s = Rules.createInitialGameStatePure();
  s.gold = 9999;
  const tank = Rules.placeUnitOnGridPure(s, 'zuma', 2, 1).placement; // warrior vs warrior = 1.0x
  Rules.startWaveCombatPure(s);
  s.spawnQueue = [];
  s.ryderAtkCooldown = 99;
  tank.atkCooldown = 99;
  const e = {
    uid: 9910,
    speciesId: 'snorunt',
    name: 'Tester',
    stage: 1,
    combatClass: 'warrior',
    isBoss: false,
    isMiniBoss: false,
    isLegendary: false,
    isShiny: false,
    x: tank.x,
    z: tank.z - 0.9,
    hp: 9999,
    maxHp: 9999,
    atk: 100,
    attackInterval: 5,
    range: 2.0,
    hitRadius: 0,
    speed: 0.001,
    gold: 2,
    scale: 1,
    atkCooldown: 99,
    faceYaw: 0,
    attackAnimTimer: 0,
    alive: true,
  };
  s.enemies = [e];

  // Trigger 60s -> 2 stacks (+21% DPS -> 100 * 1.21 = 121 dmg)
  s.combatElapsedSec = 59.96;
  e.atkCooldown = 0;
  Rules.stepBattlePure(s, 0.05);
  assert.equal(s.enrageStacks, 2);
  assert.equal(tank.maxHp - tank.hp, 121, 'At 60s (2 enrage stacks), enemy 100 ATK hit deals 121 damage');
  assert.ok(s.events.some((ev) => ev.type === 'enrage' && ev.stacks === 2), 'Must emit enrage event');
  assert.ok(s.events.some((ev) => ev.type === 'bossAlert' && /Enrage/i.test(ev.text)), 'Must emit Enrage alert banner');
});

test('Waves 11+ add Flanker & Swarm variety matching wave classes and pre-boss waves front-load clearBonus', () => {
  // Verify flanker waves (13, 21, 26, 33, 38) spawn on outer lane edges and maintain wave class
  for (const wNum of [13, 21, 26, 33, 38]) {
    const def = Rules.getWaveDefinitionPure(wNum);
    assert.equal(def.spawnMode, 'flankers', `Wave ${wNum} should use flankers spawnMode`);
    const s = Rules.createInitialGameStatePure();
    const outerEnemy = Rules.createEnemyFromSpec(s, def.spawns[0].id, def, 0, 8, 1.0);
    const outerRight = Rules.createEnemyFromSpec(s, def.spawns[0].id, def, 1, 8, 1.0);
    assert.ok(outerEnemy.x <= -4.0, `Flanker even lane on Wave ${wNum} should spawn on left edge (got x=${outerEnemy.x})`);
    assert.ok(outerRight.x >= 1.5, `Flanker odd lane on Wave ${wNum} should spawn on right edge (got x=${outerRight.x})`);
    assert.equal(outerEnemy.isFlanker, true);
  }

  // Verify Swarm waves (17, 27) and Wave 27 Donphan replacement (no centipede/falinks)
  assert.equal(Rules.getWaveDefinitionPure(17).isSwarm, true);
  const w27 = Rules.getWaveDefinitionPure(27);
  assert.equal(w27.isSwarm, true);
  assert.ok(w27.spawns.some((sp) => sp.id === 'donphan'), 'Wave 27 should spawn Donphan instead of Falinks');
  assert.ok(!Rules.WAVES.some((w) => w.spawns.some((sp) => sp.id === 'falinks')), 'No wave should spawn Falinks centipede');

  // Verify pre-boss clearBonus economy front-loading (9 vs 10, 19 vs 20, 29 vs 30, 39 vs 40)
  assert.ok(Rules.getWaveDefinitionPure(9).clearBonus >= 34);
  assert.ok(Rules.getWaveDefinitionPure(19).clearBonus >= 100);
  assert.ok(Rules.getWaveDefinitionPure(29).clearBonus >= 190);
  assert.ok(Rules.getWaveDefinitionPure(39).clearBonus >= 390);
  assert.ok(Rules.getWaveDefinitionPure(19).clearBonus / Rules.getWaveDefinitionPure(20).clearBonus >= 0.90);
  assert.ok(Rules.getWaveDefinitionPure(29).clearBonus / Rules.getWaveDefinitionPure(30).clearBonus >= 0.95);
  assert.ok(Rules.getWaveDefinitionPure(39).clearBonus > Rules.getWaveDefinitionPure(40).clearBonus);
});



import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadChaoPlayGlobals() {
  const ctx = { console, Math, Date, Number, String, Boolean, Array, Object, Set, JSON, RegExp, isFinite };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const files = [
    'data/catalog.js',
    'storage/storage.js',
    'economy/economy.js',
    'learning-games/addition.js',
    'learning-games/trace-letter.js',
    'learning-games/puzzles.js',
    'help-wanted/helpWanted.js',
    'competitions/competitions.js',
    'shop/shop.js',
    'audio/voice.js',
  ];
  for (const rel of files) {
    const code = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return {
    Catalog: ctx.ChaoPlayCatalog,
    Storage: ctx.ChaoPlayStorage,
    Economy: ctx.ChaoPlayEconomy,
    Addition: ctx.ChaoPlayAddition,
    Trace: ctx.ChaoPlayTraceLetter,
    Puzzles: ctx.ChaoPlayPuzzles,
    HelpWanted: ctx.ChaoPlayHelpWanted,
    Competitions: ctx.ChaoPlayCompetitions,
    Shop: ctx.ChaoPlayShop,
    Voice: ctx.ChaoPlayVoice,
  };
}

const { Catalog, Storage, Economy, Addition, Trace, Puzzles, HelpWanted, Competitions, Shop, Voice } = loadChaoPlayGlobals();

function makeMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('storage defaults to Pip + ready starter egg, expressions, zero voiceEnabled', () => {
  const store = makeMemStorage();
  const def = Storage.loadSave(store);
  assert.equal(def.chao.length, 1);
  assert.equal(def.chao[0].name, 'Pip');
  assert.equal(def.chao[0].colorId, 'classic');
  assert.ok(Catalog.EXPRESSIONS.some((e) => e.id === def.chao[0].expression));
  assert.equal(def.eggs.length, 1);
  assert.equal(def.eggs[0].colorId, 'pink');
  assert.equal(def.eggs[0].laidAtMs, 0);
  assert.equal(Economy.isEggReadyToHatch(def.eggs[0], Date.now()), true);
  assert.equal(def.gold, 0);
  assert.deepEqual(Array.from(def.unlockedHelpers), ['sonic']);
  assert.equal(def.activeHelperId, 'sonic');
  assert.deepEqual(Array.from(def.daycare), []);
  assert.equal('voiceEnabled' in def.settings, false);

  store.setItem(Storage.SAVE_KEY, '{bad-json');
  assert.equal(Storage.loadSave(store).chao[0].name, 'Pip');

  const migrated = Storage.migrateSave({
    gold: 120,
    chao: [{ id: 'c1', name: 'Bubbles', colorId: 'blue', stats: { swim: { level: 99, xp: 500 } } }],
  });
  assert.equal(migrated.gold, 120);
  assert.equal(migrated.chao[0].stats.swim.level, 20);
  assert.equal(migrated.chao[0].stats.swim.xp, 39);
  assert.ok(Catalog.EXPRESSIONS.some((e) => e.id === migrated.chao[0].expression));
});

test('single-item prize capsule, egg >60s incubation timer, random facial expression & leveling', () => {
  const save = Storage.createDefaultSave();
  const chao = save.chao[0];
  assert.equal(Economy.computeJobGold(1, 'C'), 11);
  assert.equal(Economy.computeJobGold(1, 'A'), 13);
  assert.equal(Economy.computeJobGold(1, 'E'), 8);
  assert.equal(Economy.computeJobGold(1, 'D'), 9);
  assert.equal(Economy.computeJobGold(1, 'B'), 12);
  assert.equal(Economy.computeJobGold(1, 'S'), 13);
  assert.equal(Economy.computeJobGold(20, 'S'), 37);
  assert.equal(Economy.computeJobGold(5, 'C'), 15);

  const lvlRes = Economy.addStatXp(chao, 'swim', 85);
  assert.equal(lvlRes.levelsGained, 2);
  assert.equal(chao.stats.swim.level, 3);
  assert.equal(chao.stats.swim.xp, 5);

  // EXACTLY 1 item per prize capsule
  const capFruit = Economy.rollPrizeCapsule(chao, () => 0.1);
  assert.equal(capFruit.kind, 'fruit');
  assert.ok(Catalog.FRUITS[capFruit.fruitId]);
  assert.equal(capFruit.animalId, null);
  assert.equal(capFruit.drives.length, 0);

  const capAnimal = Economy.rollPrizeCapsule(chao, () => 0.5);
  assert.equal(capAnimal.kind, 'animal');
  assert.equal(capAnimal.fruitId, null);
  assert.ok(Catalog.ANIMALS[capAnimal.animalId]);
  assert.equal(capAnimal.drives.length, 0);

  const capDrive = Economy.rollPrizeCapsule(chao, () => 0.9);
  assert.equal(capDrive.kind, 'drive');
  assert.equal(capDrive.fruitId, null);
  assert.equal(capDrive.animalId, null);
  assert.equal(capDrive.drives.length, 1);

  Economy.addCapsuleToInventory(save, capAnimal);
  assert.equal(save.inventory.animals[capAnimal.animalId], 1);

  // Activity-exclusive animal pools + rare unlock at >= 30 gold
  assert.deepEqual(Array.from(Catalog.ANIMAL_SLOTS), ['head', 'body', 'hands', 'feet', 'tail']);
  assert.equal(Object.keys(Catalog.ANIMALS).length, 16);
  const swimPoolLow = Economy.getJobRewardPool('underwater_treasure', 15);
  assert.equal(swimPoolLow.rareUnlocked, false);
  assert.deepEqual(Array.from(swimPoolLow.commonAnimals), ['dolphin', 'otter', 'frog']);
  assert.equal(swimPoolLow.rareAnimal, 'mermaid');
  const swimPoolHigh = Economy.getJobRewardPool('underwater_treasure', 30);
  assert.equal(swimPoolHigh.rareUnlocked, true);

  // Below 30 gold: animal rolls MUST stay within activity's common animals (never rare!)
  for (let s = 0; s < 10; s++) {
    const seq = [0.5, 0.99];
    let idx = 0;
    const roll = Economy.rollPrizeCapsule(chao, () => seq[idx++ % seq.length], 'crystal_mining', 29);
    assert.equal(roll.kind, 'animal');
    assert.ok(['mole', 'beetle', 'gopher'].includes(roll.animalId), 'rare dragon must stay locked below 30 gold');
  }
  // At >= 30 gold: rare animal unlocks for each activity!
  const expectedRares = {
    underwater_treasure: 'mermaid',
    crystal_mining: 'dragon',
    berry_harvest: 'rainbow_unicorn',
    cloud_delivery: 'phoenix',
  };
  Object.entries(expectedRares).forEach(([jobId, rareId]) => {
    const seq = [0.5, 0.05]; // bucket = animal (0.5), rare roll < 0.25 (0.05)
    let idx = 0;
    const roll = Economy.rollPrizeCapsule(chao, () => seq[idx++ % seq.length], jobId, 30);
    assert.equal(roll.kind, 'animal');
    assert.equal(roll.animalId, rareId, jobId + ' should award rare ' + rareId + ' at 30+ gold');
  });

  // 1/5 (20%) chance to apply exactly 1 aesthetic modifier across 5 slots (and overwrite same slot!)
  const modChao = Storage.createDefaultSave().chao[0];
  const modSave = Storage.createDefaultSave();
  modSave.chao = [modChao];
  modSave.inventory.animals.dolphin = 2;
  modSave.inventory.animals.dragon = 1;
  const noChange = Economy.applyAnimalToChao(modSave, modChao.id, 'dolphin', () => 0.5);
  assert.equal(noChange.ok, true);
  assert.equal(noChange.changedSlot, null, 'rng=0.5 should NOT trigger 1/5 aesthetic modifier');
  assert.equal(Object.values(modChao.attachments).filter(Boolean).length, 0);
  // Trigger modifier with rng=0.1 -> first slot of dolphin ('head')
  const seqHit = [0.1, 0.0];
  let hitIdx = 0;
  const didChange = Economy.applyAnimalToChao(modSave, modChao.id, 'dolphin', () => seqHit[hitIdx++]);
  assert.equal(didChange.changedSlot, 'head');
  assert.equal(modChao.attachments.head, 'dolphin');
  // Overwrite 'head' with dragon
  let ovIdx = 0;
  const over = Economy.applyAnimalToChao(modSave, modChao.id, 'dragon', () => seqHit[ovIdx++]);
  assert.equal(over.changedSlot, 'head');
  assert.equal(modChao.attachments.head, 'dragon');

  // Legacy attachment migration (ears/forehead->head, back->body, arms->hands)
  const legMigrated = Storage.migrateSave({
    chao: [{ id: 'leg1', name: 'Oldie', attachments: { ears: 'bunny', back: 'dragon', arms: 'penguin', feet: 'seal' } }],
  });
  assert.equal(legMigrated.chao[0].attachments.head, 'bunny');
  assert.equal(legMigrated.chao[0].attachments.body, 'dragon');
  assert.equal(legMigrated.chao[0].attachments.hands, 'penguin');
  assert.equal(legMigrated.chao[0].attachments.feet, 'seal');

  // Incubation timer > 60s
  save.gold = 1000;
  const buy = Shop.buyEgg(save, 'blue');
  assert.equal(buy.ok, true);
  const newEgg = save.eggs[save.eggs.length - 1];
  const now = newEgg.laidAtMs + 10000;
  assert.equal(Economy.isEggReadyToHatch(newEgg, now), false);
  assert.ok(Economy.getEggRemainingSec(newEgg, now) >= 49);
  assert.equal(Economy.isEggReadyToHatch(newEgg, newEgg.laidAtMs + 60000), true);

  // Random facial expression on hatch
  const hatchRes = Economy.hatchEgg(save, 'egg-1', 'Berry', () => 0.42);
  assert.equal(hatchRes.ok, true);
  assert.ok(Catalog.EXPRESSIONS.some((e) => e.id === hatchRes.chao.expression));
  assert.ok(Economy.getExpressionLabel(hatchRes.chao.expression).length > 0);
});

test('silent voice module is a clean no-op with zero speech synthesis', () => {
  assert.equal(Voice.isEnabled(), false);
  assert.doesNotThrow(() => Voice.speak('Hello'));
  assert.doesNotThrow(() => Voice.setEnabled(true));
  assert.equal(Voice.isEnabled(), false);
});

test('addition generates 1+2..5+5 with 3 unique choices', () => {
  for (let i = 0; i < 40; i++) {
    const p = Addition.generateAdditionProblem();
    assert.ok(p.a >= 1 && p.a <= 5);
    assert.ok(p.b >= 1 && p.b <= 5);
    assert.equal(new Set(p.choices).size, 3);
    assert.equal(Addition.checkAdditionAnswer(p, p.answer), true);
  }
});

test('trace letter supports all 26 A-Z with multi-stroke checkpoints', () => {
  assert.equal(Trace.ALPHABET.length, 26);
  const sessE = Trace.createTraceSession('E');
  assert.equal(sessE.strokes.length, 4);
  for (const stroke of sessE.strokes) {
    for (const cp of stroke.checkpoints) {
      Trace.advanceTracePoint(sessE, cp.x, cp.y);
    }
    assert.equal(stroke.done, true);
  }
  assert.equal(sessE.completed, true);
});

test('puzzles have 4-6 unique silhouettes (no duplicate eggs in chao_outfit)', () => {
  for (const def of Puzzles.PUZZLE_DEFS) {
    assert.ok(def.pieces.length >= 4 && def.pieces.length <= 6);
    const shapes = def.pieces.map((p) => p.shape);
    assert.equal(new Set(shapes).size, shapes.length, 'duplicate silhouette in ' + def.id);
  }
  const outfit = Puzzles.PUZZLE_DEFS.find((d) => d.id === 'chao_outfit');
  assert.ok(outfit);
  assert.equal(outfit.pieces.some((p) => p.shape === 'egg_pink'), false);
  assert.equal(outfit.pieces.some((p) => p.shape === 'hat_cardboard_box'), true);
});

test('4 cup categories x 8 sequential levels, unique terrains, Arena battle, Fly-stat Sky flight & unlocks', () => {
  const save = Storage.createDefaultSave();
  const chao = save.chao[0];
  assert.equal(Catalog.CUP_CATEGORIES.length, 4);
  assert.deepEqual(Array.from(Catalog.CUP_CATEGORIES.map((c) => c.id)), ['run', 'swim', 'arena', 'sky']);
  assert.equal(Catalog.CUP_CATEGORIES[3].name, 'Fly');
  assert.equal(Catalog.CUPS.length, 32);

  for (const cat of Catalog.CUP_CATEGORIES) {
    assert.ok(cat.imageUrl.startsWith('./public/cups/'));
    const list = Competitions.getCupsByCategory(cat.id);
    assert.equal(list.length, 8);
    assert.equal(Competitions.isCupLevelUnlocked(save, list[0].id), true);
    assert.equal(Competitions.isCupLevelUnlocked(save, list[1].id), false);
    const terrains = new Set(list.map((c) => c.terrain.id));
    assert.equal(terrains.size, 8, 'terrains must be unique per level for ' + cat.id);
    for (let i = 1; i < list.length; i++) {
      assert.ok(list[i].goldReward > list[i - 1].goldReward, 'gold must scale up');
    }
  }

  // Unlock Lv 2 after winning Lv 1
  save.wonCups.push('run_1');
  assert.equal(Competitions.isCupLevelUnlocked(save, 'run_2'), true);
  assert.equal(Competitions.isCupLevelUnlocked(save, 'run_3'), false);

  // Starting-line intro phase blocks movement & cheers until countdown finishes
  const runMatch = Competitions.createMatch(chao, 'run_1');
  assert.equal(runMatch.phase, 'intro');
  assert.equal(Competitions.triggerCheerBoost(runMatch), false);
  Competitions.stepMatch(runMatch, 0.05);
  assert.equal(runMatch.playerProg, 0);
  for (let i = 0; i < 60 && runMatch.phase === 'intro'; i++) {
    Competitions.stepMatch(runMatch, 0.05);
  }
  assert.equal(runMatch.phase, 'running');
  // Smooth non-teleporting cheer boost queues scurry movement instead of jumping instantly
  const progBefore = runMatch.playerProg;
  assert.equal(Competitions.triggerCheerBoost(runMatch), true);
  assert.equal(runMatch.cheerBoost, 3.75);
  assert.equal(runMatch.playerProg, progBefore, 'cheer must NOT teleport player forward instantly');
  assert.equal(Number(runMatch.cheerScurryDist.toFixed(2)), 1.75);
  // Rival periodic stamina boosts trigger during race (with doubled duration, allow up to 900 steps)
  let rivalBoostSeen = false;
  for (let i = 0; i < 900 && !runMatch.finished; i++) {
    Competitions.stepMatch(runMatch, 0.05);
    if (runMatch.rivals.some((rv) => rv.cheerTimer > 0)) rivalBoostSeen = true;
  }
  assert.equal(runMatch.finished, true, 'run race should finish cleanly');
  assert.ok(runMatch.elapsed >= 18, 'doubled run cup duration should take noticeably longer');
  assert.equal(rivalBoostSeen, true, 'rivals should perform periodic stamina boosts');
  const standings = Competitions.getStandings(runMatch);
  assert.equal(standings.length, 4);
  assert.equal(standings[0].place, 1);

  // Arena circular gladiator karate match is 1v1, doubled time limit (90s), runs to finish & awards gold
  const arenaMatch = Competitions.createMatch(chao, 'arena_1');
  assert.equal(arenaMatch.cup.eventType, 'arena');
  assert.equal(arenaMatch.rivals.length, 1, 'arena must be 1v1');
  assert.equal(arenaMatch.arenaTimeLimit, 90);
  for (let i = 0; i < 2400 && !arenaMatch.finished; i++) {
    if (arenaMatch.phase === 'running' && i % 15 === 0 && !arenaMatch.exhausted) {
      Competitions.triggerCheerBoost(arenaMatch);
    }
    Competitions.stepMatch(arenaMatch, 0.05);
  }
  assert.equal(arenaMatch.finished, true);
  const aRes = Competitions.finalizeMatchResult(save, arenaMatch);
  assert.equal(aRes.ok, true);
  assert.equal(aRes.standings.length, 2);
  assert.ok(aRes.goldEarned > 0);

  // Fly cliff flight distance scales clearly with Fly stat!
  const lowFly = Storage.createDefaultSave().chao[0];
  lowFly.stats.fly.level = 1;
  const highFly = Storage.createDefaultSave().chao[0];
  highFly.stats.fly.level = 15;
  const mLow = Competitions.createMatch(lowFly, 'sky_1');
  const mHigh = Competitions.createMatch(highFly, 'sky_1');
  for (let i = 0; i < 1200 && !mLow.finished; i++) Competitions.stepMatch(mLow, 0.05);
  for (let i = 0; i < 1200 && !mHigh.finished; i++) Competitions.stepMatch(mHigh, 0.05);
  assert.ok(mHigh.playerDistance > mLow.playerDistance * 1.6, 'higher Fly stat should glide much farther');
  const sRes = Competitions.finalizeMatchResult(save, mHigh);
  assert.ok(sRes.distanceMeters > 0);
  assert.equal(sRes.standings.length, 4);

  // Progression unlock gates
  save.wonCups.push('run_2', 'swim_1', 'arena_1');
  assert.equal(Economy.getUnlockState(save).intermediateHatsUnlocked, true);
  save.wonCups.push('run_5');
  assert.equal(Economy.getUnlockState(save).blackEggUnlocked, false);
  save.wonCups.push('run_6');
  assert.equal(Economy.getUnlockState(save).blackEggUnlocked, true);
  save.wonCups.push('sky_8');
  assert.equal(Economy.getUnlockState(save).rainbowEggUnlocked, true);
  assert.equal(Shop.isHatUnlocked(save, 'golden_bucket'), true);
});

test('slow ±80 Fierce-Kind progression, evolved-only breeding, clinic anim unlocks & zero spoilers', () => {
  const save = Storage.createDefaultSave();
  const c1 = save.chao[0];
  assert.equal(Catalog.HERO_THRESHOLD, 80);
  assert.equal(Catalog.DARK_THRESHOLD, -80);

  // Small shift stays neutral (much slower than old ±30)
  Economy.adjustAlignment(c1, 20);
  assert.equal(c1.alignment, 'neutral');
  Economy.adjustAlignment(c1, 65);
  assert.equal(c1.alignment, 'hero');

  // Helper alignment shifts are gentle (<= 3 per pet)
  Catalog.HELPERS.forEach((h) => {
    assert.ok(Math.abs(h.shiftDelta || 0) <= 3, h.id + ' shiftDelta too big: ' + h.shiftDelta);
    assert.equal(/evolv|angelic|demon|hero|dark|alignment/i.test(h.desc), false);
  });

  // Hatch second Chao -> Breeding LOCKED until BOTH are evolved!
  const hatch = Economy.hatchEgg(save, 'egg-1', 'Mochi', () => 0.5);
  const c2 = hatch.chao;
  assert.equal(Economy.canChaoBreed(c1), false);
  assert.equal(Economy.getEligibleBreedPartners(save, c1.id).length, 0);
  assert.equal(Economy.breedChao(save, c1.id, c2.id).reason, 'not_ready');

  // Evolve only c1 -> still locked until c2 evolves too
  Catalog.STATS.forEach((k) => { c1.stats[k].level = 5; });
  Economy.evolveChao(save, c1.id);
  assert.equal(Economy.canChaoBreed(c1), true);
  assert.equal(Economy.getEligibleBreedPartners(save, c1.id).length, 0);
  assert.equal(Economy.breedChao(save, c1.id, c2.id).reason, 'not_ready');

  // Evolve c2 -> NOW breeding succeeds!
  Catalog.STATS.forEach((k) => { c2.stats[k].level = 5; });
  Economy.evolveChao(save, c2.id);
  assert.equal(Economy.getEligibleBreedPartners(save, c1.id).length, 1);
  const bRes = Economy.breedChao(save, c1.id, c2.id, () => 0.5);
  assert.equal(bRes.ok, true);

  // Clinic idle animations unlock progressively with stats/grades/evolution
  const fresh = Storage.createDefaultSave().chao[0];
  const freshAnims = Economy.getClinicAnimations(fresh);
  assert.ok(freshAnims.length >= 10);
  assert.equal(freshAnims.find((a) => a.id === 'breathing').unlocked, true);
  assert.equal(freshAnims.find((a) => a.id === 'big_cheer').unlocked, false);

  const evoAnims = Economy.getClinicAnimations(c1);
  assert.equal(evoAnims.find((a) => a.id === 'big_cheer').unlocked, true);
  assert.equal(evoAnims.find((a) => a.id === 'run_in_place').unlocked, true);
});

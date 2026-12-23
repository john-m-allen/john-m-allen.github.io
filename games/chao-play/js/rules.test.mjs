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
  save.gold = 2000;
  const buy = Shop.buyEgg(save, 'blue');
  assert.equal(buy.ok, true);
  assert.deepEqual(Array.from(buy.egg.baseRgb), [66, 165, 245]);
  assert.equal(buy.egg.isRainbow, false);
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

test('economy base prices: 10x hats/helpers, linear eggs 75..750 + 1500/2000', () => {
  assert.equal(Catalog.HATS.bucket.price, 300);
  assert.equal(Catalog.HATS.cardboard_box.price, 350);
  assert.equal(Catalog.HATS.bush_branch.price, 400);
  assert.equal(Catalog.HATS.traffic_cone.price, 900);
  assert.equal(Catalog.HATS.rubber_ducky.price, 1000);
  assert.equal(Catalog.HATS.flower_pot.price, 1100);
  assert.equal(Catalog.HATS.tiny_crown.price, 1200);
  assert.equal(Catalog.HATS.golden_bucket.price, 5000);

  const eggPrices = ['classic', 'red', 'blue', 'yellow', 'green', 'pink', 'black', 'rainbow'].map((id) => Catalog.CHAO_COLORS[id].price);
  assert.deepEqual(eggPrices, [75, 210, 345, 480, 615, 750, 1500, 2000]);

  const helperPrices = Object.fromEntries(Catalog.HELPERS.map((h) => [h.id, h.price]));
  assert.equal(helperPrices.sonic, 0);
  assert.equal(helperPrices.tails, 350);
  assert.equal(helperPrices.eggman, 350);
  assert.equal(helperPrices.shadow, 450);
  assert.equal(helperPrices.knuckles, 1100);
  assert.equal(helperPrices.amy, 1200);
  assert.equal(helperPrices.rouge, 1250);
  assert.equal(helperPrices.mighty, 1500);
  assert.equal(helperPrices.tikal, 1650);
  assert.equal(helperPrices.silver, 1900);
  assert.equal(helperPrices.gamma, 2400);
  assert.equal(helperPrices.omega, 2800);
  assert.equal(helperPrices.big, 3000);
  assert.equal(helperPrices.chaos, 3200);
  assert.equal(helperPrices.rusty_rose, 3600);
  assert.equal(helperPrices.metal_sonic, 3800);
  assert.equal(helperPrices.super_sonic, 4500);
});

test('breeding skill floor, normalized weights & RGB/Rainbow color inheritance', () => {
  // Verify AACCA + CCCCC => floor CCDDC
  const p1 = ['A', 'A', 'C', 'C', 'A'];
  const p2 = ['C', 'C', 'C', 'C', 'C'];
  const floors = p1.map((g, i) => Catalog.GRADE_ORDER[Economy.getBreedFloorIndex(g, p2[i])]);
  assert.deepEqual(floors, ['C', 'C', 'D', 'D', 'C']);

  // Raw shop egg floor (E=0) weights: E:30, D:30, C:20, B:13, A:5, S:2
  assert.equal(Economy.rollGrade(() => 0.0), 'E');
  assert.equal(Economy.rollGrade(() => 0.299), 'E');
  assert.equal(Economy.rollGrade(() => 0.30), 'D');
  assert.equal(Economy.rollGrade(() => 0.599), 'D');
  assert.equal(Economy.rollGrade(() => 0.60), 'C');
  assert.equal(Economy.rollGrade(() => 0.799), 'C');
  assert.equal(Economy.rollGrade(() => 0.80), 'B');
  assert.equal(Economy.rollGrade(() => 0.929), 'B');
  assert.equal(Economy.rollGrade(() => 0.93), 'A');
  assert.equal(Economy.rollGrade(() => 0.979), 'A');
  assert.equal(Economy.rollGrade(() => 0.98), 'S');

  // Floor A (4): remaining [A:5, S:2], total=7 -> 5/7 A, 2/7 S
  assert.equal(Economy.rollGradeWithFloor(4, () => 0.0), 'A');
  assert.equal(Economy.rollGradeWithFloor(4, () => 4.99 / 7), 'A');
  assert.equal(Economy.rollGradeWithFloor(4, () => 5.01 / 7), 'S');

  // RGB hybrid averaging with Math.floor
  const red = { colorId: 'custom_red', baseRgb: [255, 0, 0], isRainbow: false };
  const green = { colorId: 'custom_green', baseRgb: [0, 255, 0], isRainbow: false };
  const r1 = Economy.inheritColor(red, green, () => 0.1);
  assert.deepEqual(Array.from(r1.baseRgb), [255, 0, 0]);
  const r2 = Economy.inheritColor(red, green, () => 0.5);
  assert.deepEqual(Array.from(r2.baseRgb), [0, 255, 0]);
  const rH = Economy.inheritColor(red, green, () => 0.9);
  assert.deepEqual(Array.from(rH.baseRgb), [127, 127, 0]);
  assert.equal(rH.isRainbow, false);

  // Rainbow exception: 1 Rainbow => 2/3 Rainbow (rolls 0..1/3 and 2/3..1)
  const rb = { colorId: 'rainbow', baseRgb: [255, 110, 199], isRainbow: true };
  assert.equal(Economy.inheritColor(rb, red, () => 0.1).isRainbow, true);
  assert.equal(Economy.inheritColor(rb, red, () => 0.5).isRainbow, false);
  assert.equal(Economy.inheritColor(rb, red, () => 0.9).isRainbow, true);
  // 2 Rainbow => 100% Rainbow
  assert.equal(Economy.inheritColor(rb, rb, () => 0.1).isRainbow, true);
  assert.equal(Economy.inheritColor(rb, rb, () => 0.5).isRainbow, true);
  assert.equal(Economy.inheritColor(rb, rb, () => 0.9).isRainbow, true);

  // Storage preserves hybrid baseRgb and isRainbow on Chao & eggs
  const migrated = Storage.migrateSave({
    chao: [{ id: 'hyb1', name: 'Mix', colorId: 'hybrid', baseRgb: [127, 127, 0], isRainbow: false }],
    eggs: [{ id: 'egg-h', colorId: 'hybrid', baseRgb: [63, 191, 128], isRainbow: false, laidAtMs: 0 }],
  });
  assert.deepEqual(Array.from(migrated.chao[0].baseRgb), [127, 127, 0]);
  assert.equal(migrated.chao[0].isRainbow, false);
  assert.deepEqual(Array.from(migrated.eggs[0].baseRgb), [63, 191, 128]);
  assert.equal(migrated.eggs[0].isRainbow, false);
  assert.equal(Catalog.resolveColorData(migrated.chao[0]).primary, '#7f7f00');
});

test('sw.js precache contains zero nonexistent animal PNGs and UI omits expression labels', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const matches = swText.match(/public\/items\/animal_[a-z0-9_]+\.png/g) || [];
  assert.ok(matches.length > 0);
  for (const rel of matches) {
    assert.equal(fs.existsSync(path.join(gameDir, rel)), true, 'Missing precached asset: ' + rel);
  }
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  assert.equal(/getExpressionLabel/.test(uiText), false, 'UI must not render mouth/personality preset labels');
});

test('classroom defaults, hidden 14 unlocks, level milestones, cup wins, and per-Chao isolation', () => {
  // Exact 14 hidden surprise classes + 3 starters = 17 total
  assert.deepEqual(Array.from(Catalog.STARTER_CLASSES), ['band', 'archeology', 'choir']);
  const expectedHidden = [
    'pe', 'drama', 'history', 'science', 'smithing', 'farming', 'baking',
    'fishing', 'weaving', 'tailoring', 'jestering', 'cooking', 'woodcutting', 'painting',
  ];
  assert.equal(Catalog.HIDDEN_CLASSES.length, 14);
  for (const h of expectedHidden) {
    assert.ok(Catalog.HIDDEN_CLASSES.includes(h), 'Missing hidden class: ' + h);
  }
  assert.equal(Catalog.CLASSES.length, 17);

  // Backward-compatible migration adds starter classes & empty completed/unseen arrays
  const save = Storage.migrateSave({
    chao: [
      { id: 'c1', name: 'Pip', stats: { swim: { level: 1, xp: 0 }, fly: { level: 1, xp: 0 }, run: { level: 1, xp: 0 }, power: { level: 1, xp: 0 }, stamina: { level: 1, xp: 0 } } },
      { id: 'c2', name: 'Momo', stats: { swim: { level: 1, xp: 0 }, fly: { level: 1, xp: 0 }, run: { level: 1, xp: 0 }, power: { level: 1, xp: 0 }, stamina: { level: 1, xp: 0 } } },
    ],
  });
  const pip = save.chao[0];
  const momo = save.chao[1];
  assert.deepEqual(Array.from(pip.unlockedClasses), ['band', 'archeology', 'choir']);
  assert.deepEqual(Array.from(pip.completedClasses), []);
  assert.deepEqual(Array.from(pip.unseenClasses), []);

  // Fresh Chao menu exposes ONLY the 3 starters (zero hidden classes leaked)
  assert.deepEqual(Array.from(Economy.getAvailableClasses(pip)), ['band', 'archeology', 'choir']);

  // Completing a class removes it from THAT Chao only; other Chao keep it
  const cRes1 = Economy.completeClass(pip, 'band');
  assert.equal(cRes1.ok, true);
  assert.equal(cRes1.alreadyCompleted, false);
  const cRes2 = Economy.completeClass(pip, 'band');
  assert.equal(cRes2.ok, true);
  assert.equal(cRes2.alreadyCompleted, true, 'Idempotent repeat completion');
  assert.deepEqual(Array.from(Economy.getAvailableClasses(pip)), ['archeology', 'choir']);
  assert.deepEqual(Array.from(Economy.getAvailableClasses(momo)), ['band', 'archeology', 'choir']);

  // Deterministic level-up milestones (totalLevels 7 -> pe, 10 -> history, 13 -> farming & baking)
  pip.stats.run.level = 3; // total = 1+1+3+1+1 = 7
  const u7 = Economy.unlockClassesForLevel(pip);
  assert.deepEqual(Array.from(u7), ['pe']);
  assert.ok(pip.unseenClasses.includes('pe'));
  assert.ok(!momo.unlockedClasses.includes('pe'), 'Level unlock must be per-Chao');

  pip.stats.fly.level = 4; // total = 10
  const u10 = Economy.unlockClassesForLevel(pip);
  assert.deepEqual(Array.from(u10), ['history']);

  pip.stats.power.level = 4; // total = 13
  const u13 = Economy.unlockClassesForLevel(pip);
  assert.deepEqual(Array.from(u13), ['farming', 'baking']);

  // Cup victory unlocks next hidden class for winning Chao only & returns newlyUnlockedClasses
  const cupDef = Catalog.CUPS[0];
  const match = {
    cup: cupDef,
    cupId: cupDef.id,
    chaoId: momo.id,
    won: true,
    place: 1,
    finished: true,
    racers: [
      { id: momo.id, name: momo.name, isPlayer: true, progress: 100 },
      { id: 'npc1', name: 'NPC', isPlayer: false, progress: 70 },
    ],
  };
  const cupRes = Competitions.finalizeMatchResult(save, match);
  assert.equal(cupRes.won, true);
  assert.deepEqual(Array.from(cupRes.newlyUnlockedClasses), ['drama']);
  assert.ok(momo.unlockedClasses.includes('drama'));
  assert.ok(momo.unseenClasses.includes('drama'));
  assert.ok(!pip.unlockedClasses.includes('drama'), 'Cup unlock must be scoped to winning Chao');

  // Marking seen clears unseen badge for that Chao only
  assert.equal(Economy.getTotalUnseenClasses(save), 5); // pip: pe,history,farming,baking; momo: drama
  Economy.markClassesSeen(momo);
  assert.deepEqual(Array.from(momo.unseenClasses), []);
  assert.equal(Economy.getTotalUnseenClasses(save), 4);
});

test('all 16 animal photos, all 17 classroom photos, 5 face-covering hats, 3x eat timer, and top-left schoolhouse', () => {
  const gameDir = path.resolve(__dirname, '..');
  const animalIds = Object.keys(Catalog.ANIMALS);
  assert.equal(animalIds.length, 16);
  for (const aid of animalIds) {
    const p = path.join(gameDir, 'public/items/animal_' + aid + '.png');
    assert.equal(fs.existsSync(p), true, 'Missing rendered animal photo: ' + aid);
    assert.ok(fs.statSync(p).size > 2000, 'Animal photo unexpectedly tiny: ' + aid);
  }
  const classIds = Catalog.CLASSES.map((c) => c.id);
  assert.equal(classIds.length, 17);
  for (const cid of classIds) {
    const p = path.join(gameDir, 'public/classes/' + cid + '.png');
    assert.equal(fs.existsSync(p), true, 'Missing rendered classroom photo: ' + cid);
    assert.ok(fs.statSync(p).size > 2000, 'Classroom photo unexpectedly tiny: ' + cid);
  }
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  assert.equal(/hf\.timer\s*=\s*5\.0/.test(loaderText), true, 'Eating timer must be 5.0s');
  assert.equal(/state\.eatTimer\s*=\s*5\.0/.test(loaderText), true, 'state.eatTimer must be 5.0s');
  assert.equal(/onDoneEat/.test(loaderText) && /autoSkinFromExistingBones/.test(loaderText), true, 'Must trigger celebration after eating and auto-skin unskinned helpers');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  assert.equal(/if \(!usingHandoff\)/.test(appText), true, 'app.js must not cancel fruit eating handoff with immediate celebrateChao');
  for (const hatId of ['cardboard_box', 'bucket', 'golden_bucket', 'flower_pot', 'traffic_cone']) {
    assert.equal(new RegExp(hatId + ':[^}]*coversEyes:\\s*true').test(loaderText), true, 'Missing coversEyes for ' + hatId);
  }
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  assert.equal(/name:\s*'classroom',\s*x:\s*-5\.2,\s*z:\s*-5\.1/.test(gardenText), true, 'Classroom obstacle must sit at top left');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v13'"), true);
  for (const cid of classIds) {
    assert.equal(swText.includes('public/classes/' + cid + '.png'), true, 'sw.js missing class photo ' + cid);
  }
});


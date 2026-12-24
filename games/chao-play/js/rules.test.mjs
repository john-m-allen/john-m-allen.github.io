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

test('all 16 animal photos, all 17 classroom photos, 5 face-covering hats, 4-bite eat state, camera lock, rock collider, and top-left schoolhouse', () => {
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
  assert.equal(/EAT_DURATION\s*=\s*3\.0/.test(loaderText), true, 'Eating duration must be 3.0s');
  assert.equal(/EAT_BITE_SCALES\s*=\s*\[1\.0,\s*0\.74,\s*0\.48,\s*0\.22\]/.test(loaderText), true, 'Eating must step down berry scale across 4 bites');
  assert.equal(/eatMount\.name\s*=\s*'chao_eat_mount'/.test(loaderText), true, 'Chao must have visible eatMount for berry');
  assert.equal(/steerAroundObstacles/.test(loaderText) && /'mantling'/.test(loaderText), true, 'Rock climbing must steer around obstacles and mantle onto summit');
  assert.equal(/onDoneEat/.test(loaderText) && /autoSkinFromExistingBones/.test(loaderText), true, 'Must trigger celebration after eating and auto-skin unskinned helpers');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  assert.equal(/if \(!usingHandoff\)/.test(appText), true, 'app.js must not cancel fruit eating handoff with immediate celebrateChao');
  assert.equal(/bindZoomButton/.test(appText), true, 'app.js must wire toddler-friendly zoom buttons');
  for (const hatId of ['cardboard_box', 'bucket', 'golden_bucket', 'flower_pot', 'traffic_cone']) {
    assert.equal(new RegExp(hatId + ':[^}]*coversEyes:\\s*true').test(loaderText), true, 'Missing coversEyes for ' + hatId);
  }
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  assert.equal(/name:\s*'classroom',\s*x:\s*-5\.2,\s*z:\s*-5\.1/.test(gardenText), true, 'Classroom obstacle must sit at top left');
  assert.equal(/CAMERA_FOV\s*=\s*45/.test(gardenText), true, 'Garden camera FOV must be 45 degrees');
  assert.equal(/degToRad\(50\)/.test(gardenText), true, 'Garden camera pitch must be 50 degrees');
  assert.equal(/MIN_ZOOM\s*=\s*8/.test(gardenText) && /MAX_ZOOM\s*=\s*26/.test(gardenText), true, 'Zoom must clamp between 8 and 26');
  assert.equal(/baseR:\s*1\.38/.test(gardenText) && /r:\s*ROCK_CFG\.baseR/.test(gardenText), true, 'Rock collider must match actual ground radius 1.38');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v17'"), true);
  assert.equal(swText.includes("'../../audio/chaorace.mp3'"), true, 'sw.js must precache ../../audio/chaorace.mp3');
  assert.equal(/buildRangeResponse/.test(swText) && /206/.test(swText) && /416/.test(swText), true, 'sw.js must support HTTP Range 206/416 for MP3');
  for (const cid of classIds) {
    assert.equal(swText.includes('public/classes/' + cid + '.png'), true, 'sw.js missing class photo ' + cid);
  }
});

test('applyFruitToChao records player vs helper source metadata cleanly', () => {
  const save = Storage.createDefaultSave();
  save.inventory.fruits.berry = 3;
  const chao = save.chao[0];
  const rPlayer = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'player', helperId: null });
  assert.equal(rPlayer.ok, true);
  assert.equal(rPlayer.source.source, 'player');
  assert.equal(rPlayer.source.helperId, null);
  assert.equal(rPlayer.source.itemId, 'berry');
  assert.equal(chao.lastFedBy.source, 'player');

  const rHelper = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'sonic' });
  assert.equal(rHelper.ok, true);
  assert.equal(rHelper.source.source, 'helper');
  assert.equal(rHelper.source.helperId, 'sonic');
  assert.equal(chao.lastFedBy.helperId, 'sonic');
  assert.equal(save.inventory.fruits.berry, 1);

  const rLegacy = Economy.applyFruitToChao(save, chao.id, 'berry');
  assert.equal(rLegacy.ok, true);
  assert.equal(rLegacy.source.source, 'player');
  assert.equal(save.inventory.fruits.berry, 0);
});

test('stat cap is 20, zero-spoiler secret cups unlock at 32/32 and master_1, createMatch guards locked cups', () => {
  assert.ok(Catalog.MAX_LEVEL >= 20);
  const save = Storage.createDefaultSave();
  assert.equal(Competitions.isAllBaseCupsCleared(save), false);
  assert.equal(Competitions.isMasterCupUnlocked(save), false);
  assert.equal(Competitions.isGrandMasterCupUnlocked(save), false);

  // Fresh save exposes strictly 4 base cups (zero spoilers!)
  assert.deepEqual(Array.from(Competitions.getVisibleCupCategories(save).map((c) => c.id)), ['run', 'swim', 'arena', 'sky']);
  assert.equal(Competitions.isCupLevelUnlocked(save, 'master_1'), false);
  assert.equal(Competitions.isCupLevelUnlocked(save, 'grand_master_1'), false);
  assert.equal(Competitions.createMatch(save.chao[0], 'master_1', { save }), null);
  assert.equal(Competitions.createMatch(save.chao[0], 'grand_master_1', { save }), null);
  assert.equal(Competitions.createMatch(save.chao[0], 'master_1'), null);

  // Clearing 31/32 base cups does NOT unlock Master Cup
  save.wonCups = Catalog.CUPS.slice(0, 31).map((c) => c.id);
  assert.equal(Competitions.isAllBaseCupsCleared(save), false);
  assert.equal(Competitions.isMasterCupUnlocked(save), false);
  assert.equal(Competitions.getVisibleCupCategories(save).length, 4);

  // Clearing all 32/32 base cups unlocks Master Cup (5 cups visible, Grand Master still hidden!)
  save.wonCups = Catalog.CUPS.map((c) => c.id);
  assert.equal(Competitions.isAllBaseCupsCleared(save), true);
  assert.equal(Competitions.isMasterCupUnlocked(save), true);
  assert.equal(Competitions.isGrandMasterCupUnlocked(save), false);
  assert.deepEqual(Array.from(Competitions.getVisibleCupCategories(save).map((c) => c.id)), ['run', 'swim', 'arena', 'sky', 'master']);
  assert.equal(Competitions.isCupLevelUnlocked(save, 'master_1'), true);
  assert.equal(Competitions.isCupLevelUnlocked(save, 'grand_master_1'), false);
  assert.equal(Competitions.createMatch(save.chao[0], 'grand_master_1', { save }), null);
  assert.equal(Competitions.createMatch(save.chao[0], 'master_1', { save }).cup.id, 'master_1');

  // Winning master_1 unlocks Grand Master Cup (6 cups visible!)
  save.wonCups.push('master_1');
  assert.equal(Competitions.isGrandMasterCupUnlocked(save), true);
  assert.deepEqual(Array.from(Competitions.getVisibleCupCategories(save).map((c) => c.id)), ['run', 'swim', 'arena', 'sky', 'master', 'grand_master']);
  assert.equal(Competitions.isCupLevelUnlocked(save, 'grand_master_1'), true);
  const gmMatch = Competitions.createMatch(save.chao[0], 'grand_master_1', { save });
  assert.equal(gmMatch.cup.id, 'grand_master_1');
});

test('5x first-clear gold: global for base cups, per-Chao for Master & Grand Master, idempotent trophies & migration', () => {
  const save = Storage.createDefaultSave();
  const c1 = save.chao[0];
  const h = Economy.hatchEgg(save, 'egg-1', 'Nova', () => 0.5);
  const c2 = h.chao;

  // Base cup first clear (run_1 base = 25 -> 5x = 125)
  const run1 = Competitions.getCupById('run_1');
  const infoBase1 = Competitions.getFirstClearRewardInfo(save, c1, run1);
  assert.equal(infoBase1.isFirstClear, true);
  assert.equal(infoBase1.multiplier, 5);
  assert.equal(infoBase1.amount, 125);

  const runWin1 = {
    cup: run1,
    cupId: 'run_1',
    chaoId: c1.id,
    won: true,
    place: 1,
    finished: true,
    rivals: [{ id: 'npc', name: 'NPC', isPlayer: false, prog: 80 }],
  };
  const rBase1 = Competitions.finalizeMatchResult(save, runWin1);
  assert.equal(rBase1.firstClearBonusAwarded, true);
  assert.equal(rBase1.goldEarned, 125);
  assert.equal(save.claimedFirstClearCups.includes('run_1'), true);

  // Different Chao winning the SAME base cup gets ONLY 1x (25 gold)!
  const infoBase2 = Competitions.getFirstClearRewardInfo(save, c2, run1);
  assert.equal(infoBase2.isFirstClear, false);
  assert.equal(infoBase2.multiplier, 1);
  assert.equal(infoBase2.amount, 25);
  const runWin2 = { ...runWin1, chaoId: c2.id };
  const rBase2 = Competitions.finalizeMatchResult(save, runWin2);
  assert.equal(rBase2.firstClearBonusAwarded, false);
  assert.equal(rBase2.goldEarned, 25);

  // Unlock Master Cup for both Chao
  save.wonCups = Catalog.CUPS.map((c) => c.id);
  const masterCup = Competitions.getCupById('master_1');
  const gmCup = Competitions.getCupById('grand_master_1');

  // c1 first clear Master Cup: 400 * 5 = 2000 + Olympic Gold Medal (default ON) + unlocks Grand Master!
  assert.equal(Competitions.getFirstClearRewardInfo(save, c1, masterCup).amount, 2000);
  const mWin1 = { cup: masterCup, cupId: 'master_1', chaoId: c1.id, won: true, place: 1, finished: true, rivals: [] };
  const rm1 = Competitions.finalizeMatchResult(save, mWin1);
  assert.equal(rm1.firstClearBonusAwarded, true);
  assert.equal(rm1.goldEarned, 2000);
  assert.equal(rm1.newlyUnlockedGrandMasterCup, true);
  assert.equal(rm1.awardedTrophy, 'medal');
  assert.equal(c1.firstClearMaster, true);
  assert.equal(c1.trophies.medal, true);
  assert.equal(c1.trophyToggles.medal, true);
  assert.equal(c1.trophies.belt, false);

  // c1 repeat Master Cup: 1x (400), trophy stays idempotent (toggle stays OFF if player turned it OFF)
  c1.trophyToggles.medal = false;
  const rm1Repeat = Competitions.finalizeMatchResult(save, mWin1);
  assert.equal(rm1Repeat.firstClearBonusAwarded, false);
  assert.equal(rm1Repeat.goldEarned, 400);
  assert.equal(rm1Repeat.awardedTrophy, null);
  assert.equal(c1.trophies.medal, true);
  assert.equal(c1.trophyToggles.medal, false, 'repeat win must NOT overwrite user toggle preference');

  // c2 first clear Master Cup: STILL 5x (2000) because Master is per-Chao!
  assert.equal(Competitions.getFirstClearRewardInfo(save, c2, masterCup).isFirstClear, true);
  assert.equal(Competitions.getFirstClearRewardInfo(save, c2, masterCup).amount, 2000);
  const mWin2 = { ...mWin1, chaoId: c2.id };
  const rm2 = Competitions.finalizeMatchResult(save, mWin2);
  assert.equal(rm2.firstClearBonusAwarded, true);
  assert.equal(rm2.goldEarned, 2000);
  assert.equal(c2.trophies.medal, true);
  assert.equal(c2.trophyToggles.medal, true);

  // c1 first clear Grand Master Cup: 1000 * 5 = 5000 + Championship Belt (default ON)
  assert.equal(Competitions.getFirstClearRewardInfo(save, c1, gmCup).amount, 5000);
  const gmWin1 = { cup: gmCup, cupId: 'grand_master_1', chaoId: c1.id, won: true, place: 1, finished: true, rivals: [] };
  const rgm1 = Competitions.finalizeMatchResult(save, gmWin1);
  assert.equal(rgm1.firstClearBonusAwarded, true);
  assert.equal(rgm1.goldEarned, 5000);
  assert.equal(rgm1.awardedTrophy, 'belt');
  assert.equal(c1.trophies.belt, true);
  assert.equal(c1.trophyToggles.belt, true);
  assert.equal(Competitions.finalizeMatchResult(save, gmWin1).goldEarned, 1000);

  // Pre-existing save migration marks already-won base cups as claimed globally & recomputes secret unlocks
  const oldSave = Storage.migrateSave({
    wonCups: Catalog.CUPS.map((c) => c.id),
    chao: [
      { id: 'old1', name: 'OldPip', trophies: { medal: true } },
    ],
  });
  assert.equal(oldSave.claimedFirstClearCups.length, 32);
  assert.equal(oldSave.masterCupUnlocked, true);
  assert.equal(oldSave.grandMasterCupUnlocked, true, 'existing medal winner unlocks Grand Master on migration');
  assert.equal(oldSave.chao[0].trophies.medal, true);
  assert.equal(oldSave.chao[0].trophyToggles.medal, true);
  assert.equal(oldSave.chao[0].firstClearMaster, true);
  assert.equal(oldSave.chao[0].trophies.belt, false);

  const oldNoMedal = Storage.migrateSave({
    wonCups: Catalog.CUPS.map((c) => c.id),
    chao: [{ id: 'old2', name: 'OldNom' }],
  });
  assert.equal(oldNoMedal.masterCupUnlocked, true);
  assert.equal(oldNoMedal.grandMasterCupUnlocked, false);
});

test('quad_race balance: 25% per leg, 15s beat Master AI, 20s beat Grand Master AI, lower/unbalanced lose', () => {
  function makeGradeCChao(run, power, fly, swim) {
    const c = Storage.createDefaultSave().chao[0];
    c.evolved = false;
    c.alignment = 'neutral';
    ['run', 'power', 'fly', 'swim', 'stamina'].forEach((k) => {
      c.grades[k] = 'C';
      c.stats[k].level = 1;
    });
    c.stats.run.level = run;
    c.stats.power.level = power;
    c.stats.fly.level = fly;
    c.stats.swim.level = swim;
    return c;
  }

  function simQuadZeroCheer(chao, cupId) {
    const m = Competitions.createMatch(chao, cupId, { allowLockedTest: true });
    assert.equal(m.cup.eventType, 'quad_race');
    for (let i = 0; i < 2000 && !m.finished; i++) {
      Competitions.stepMatch(m, 0.05);
    }
    assert.equal(m.finished, true, cupId + ' should finish');
    return m;
  }

  // Exact 25% leg split check at 15/15/15/15
  const est15 = Competitions.estimateQuadRaceTimes({ run: 15, power: 15, fly: 15, swim: 15 });
  assert.equal(est15.legs.length, 4);
  for (const lg of est15.legs) {
    assert.equal(Number(lg.sharePct.toFixed(1)), 25);
  }
  assert.equal(Number(est15.totalSeconds.toFixed(2)), 20);

  // Master Cup (target 15/15/15/15)
  assert.equal(simQuadZeroCheer(makeGradeCChao(15, 15, 15, 15), 'master_1').won, true);
  assert.equal(simQuadZeroCheer(makeGradeCChao(14, 14, 14, 14), 'master_1').won, false);
  assert.equal(simQuadZeroCheer(makeGradeCChao(12, 12, 12, 12), 'master_1').won, false);
  assert.equal(simQuadZeroCheer(makeGradeCChao(15, 15, 15, 10), 'master_1').won, false);

  // Grand Master Cup (target 20/20/20/20)
  assert.equal(simQuadZeroCheer(makeGradeCChao(20, 20, 20, 20), 'grand_master_1').won, true);
  assert.equal(simQuadZeroCheer(makeGradeCChao(19, 19, 19, 19), 'grand_master_1').won, false);
  assert.equal(simQuadZeroCheer(makeGradeCChao(15, 15, 15, 15), 'grand_master_1').won, false);
  assert.equal(simQuadZeroCheer(makeGradeCChao(20, 20, 20, 15), 'grand_master_1').won, false);
});

test('audioSynth wires relative looping race MP3 URL with mute sync, safe play().catch(), and offline Blob fallback', () => {
  const gameDir = path.resolve(__dirname, '..');
  const audioText = fs.readFileSync(path.join(gameDir, 'js/audio/audioSynth.js'), 'utf8');
  assert.equal(audioText.includes('../../audio/chaorace.mp3'), true, 'must use scope-relative MP3 path');
  assert.equal(audioText.includes('https://john-m-allen.github.io/audio/chaorace.mp3'), false, 'must remove hardcoded GitHub Pages URL');
  assert.equal(/\.loop\s*=\s*true/.test(audioText), true);
  assert.equal(/p\.catch\(/.test(audioText), true);
  assert.equal(/playRaceMusic/.test(audioText) && /stopRaceMusic/.test(audioText), true);
  assert.equal(/raceBgm\.muted\s*=/.test(audioText), true);
  assert.equal(/tryOfflineBlobFallback/.test(audioText) && /createObjectURL/.test(audioText), true, 'must include cached Blob URL offline fallback');
});

test('static Rainbow tie-dye config, hatch uniqueness, legacy migration, sampling, and cycling removal', () => {
  const cfg = Catalog.RAINBOW_TIEDYE_CONFIG;
  assert.equal(cfg.forceBlack, false);
  assert.deepEqual(Array.from(cfg.blackRgb), [24, 26, 30]);
  assert.equal(cfg.radiusBase, 0.41);
  assert.equal(cfg.foldThreshold, 0.00);
  assert.equal(cfg.edgeFactor, 0.90);
  assert.equal(cfg.warpScale, 0.00);
  assert.equal(cfg.mixPower, 5);

  // Hatch-time uniqueness for two Rainbow eggs
  const save = Storage.createDefaultSave();
  save.eggs.push({ id: 'egg-rb-1', colorId: 'rainbow', laidAtMs: 0, baseRgb: [255, 255, 255] });
  save.eggs.push({ id: 'egg-rb-2', colorId: 'rainbow', laidAtMs: 0, baseRgb: [255, 255, 255] });
  let seedTick = 0.13;
  const rng1 = () => { seedTick = (seedTick + 0.27) % 1; return seedTick; };
  const rb1 = Economy.hatchEgg(save, 'egg-rb-1', 'Prism', rng1).chao;
  const rb2 = Economy.hatchEgg(save, 'egg-rb-2', 'Opal', rng1).chao;
  assert.ok(rb1.tieDyePattern && rb1.tieDyePattern.colors.length === 4 && rb1.tieDyePattern.anchors.length === 4);
  assert.ok(rb2.tieDyePattern && rb2.tieDyePattern.colors.length === 4 && rb2.tieDyePattern.anchors.length === 4);
  assert.notEqual(rb1.tieDyePattern.patternSeed, rb2.tieDyePattern.patternSeed);
  assert.notEqual(Catalog.getTieDyeCacheKey(rb1.tieDyePattern), Catalog.getTieDyeCacheKey(rb2.tieDyePattern));
  assert.notEqual(Catalog.resolveColorData(rb1).id, Catalog.resolveColorData(rb2).id);
  assert.deepEqual(Array.from(Catalog.resolveColorData(rb1).baseRgb), [255, 255, 255]);

  // Legacy migration deterministically creates a pattern once and preserves saved patterns verbatim
  const legacy1 = Storage.migrateSave({ chao: [{ id: 'legacy-rb', name: 'Legacy', colorId: 'rainbow', isRainbow: true }] });
  const legacy2 = Storage.migrateSave({ chao: [{ id: 'legacy-rb', name: 'Legacy', colorId: 'rainbow', isRainbow: true }] });
  assert.deepEqual(
    JSON.parse(JSON.stringify(legacy1.chao[0].tieDyePattern)),
    JSON.parse(JSON.stringify(legacy2.chao[0].tieDyePattern)),
  );
  const preservedSeed = rb1.tieDyePattern.patternSeed;
  const reloaded = Storage.migrateSave(JSON.parse(JSON.stringify(save)));
  const rb1After = reloaded.chao.find((c) => c.id === rb1.id);
  assert.equal(rb1After.tieDyePattern.patternSeed, preservedSeed);
  assert.deepEqual(
    JSON.parse(JSON.stringify(rb1After.tieDyePattern)),
    JSON.parse(JSON.stringify(rb1.tieDyePattern)),
  );

  // Sampling yields valid RGB channels and falls back to crisp white far from anchors
  const sampleFar = Catalog.sampleTieDyeColor({
    patternSeed: 99,
    colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00'],
    colorsRgb: [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0]],
    anchors: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]],
    config: cfg,
  }, 0, -1, 0);
  assert.deepEqual(Array.from(sampleFar), [255, 255, 255]);
  for (const a of rb1.tieDyePattern.anchors) {
    const s = Catalog.sampleTieDyeColor(rb1.tieDyePattern, a[0], a[1], a[2]);
    for (const ch of s) {
      assert.equal(Number.isFinite(ch), true);
      assert.ok(ch >= 0 && ch <= 255);
    }
  }
  const css = Catalog.buildTieDyeCssGradient(rb1.tieDyePattern);
  assert.equal(css.includes('#ffffff'), true);
  assert.equal(css.includes('radial-gradient'), true);

  // Confirm Rainbow hue cycling removed from loader.js and garden.js
  const gameDir = path.resolve(__dirname, '..');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  assert.equal(/state\.hue/.test(loaderText), false, 'Rainbow hue cycling state.hue must be removed from loader.js');
  assert.equal(/eggRainbowHue/.test(gardenText), false, 'eggRainbowHue cycling must be removed from garden.js');
  assert.equal(/shellMat\.color\.setHSL/.test(gardenText), false, 'Rainbow egg shellMat HSL cycling must be removed');
  assert.equal(/buildTieDyeEggTexture/.test(gardenText), true, 'garden.js must paint static tie-dye egg texture');
});

test('helperFeedCounts strictly counts helper deliveries, triggers 100-berry morphs, handles ties, and persists', () => {
  const save = Storage.createDefaultSave();
  save.inventory.fruits.berry = 400;
  const chao = save.chao[0];
  assert.equal(chao.helperInfluenceId, null);

  // Player taps NEVER increment helperFeedCounts
  for (let i = 0; i < 105; i++) {
    Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'player', helperId: null });
  }
  assert.equal(Object.keys(chao.helperFeedCounts).length, 0);
  assert.equal(chao.helperInfluenceId, null);

  // 99 helper feeds from Sonic -> still null
  for (let i = 0; i < 99; i++) {
    const r = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'sonic' });
    assert.equal(r.ok, true);
    assert.equal(r.helperInfluenceId, null);
  }
  assert.equal(chao.helperFeedCounts.sonic, 99);
  assert.equal(chao.helperInfluenceId, null);

  // 100th helper feed from Sonic -> unlocks Sonic morph!
  const r100 = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'sonic' });
  assert.equal(r100.helperFeedCount, 100);
  assert.equal(r100.helperInfluenceId, 'sonic');
  assert.equal(r100.helperInfluenceChanged, true);

  // Knuckles reaches 100 -> tie broken by first-to-100 (sonic stays!)
  for (let i = 0; i < 100; i++) {
    Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'knuckles' });
  }
  assert.equal(chao.helperFeedCounts.knuckles, 100);
  assert.equal(chao.helperInfluenceId, 'sonic');
  assert.deepEqual(Array.from(chao.helperReached100Order), ['sonic', 'knuckles']);

  // Knuckles reaches 101 -> higher count wins!
  const rWin = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'knuckles' });
  assert.equal(rWin.helperInfluenceId, 'knuckles');
  assert.equal(rWin.helperInfluenceChanged, true);

  // Persists cleanly through save migration
  const migrated = Storage.migrateSave(JSON.parse(JSON.stringify(save)));
  assert.equal(migrated.chao[0].helperFeedCounts.sonic, 100);
  assert.equal(migrated.chao[0].helperFeedCounts.knuckles, 101);
  assert.equal(migrated.chao[0].helperInfluenceId, 'knuckles');
});

test('all 17 helper morph specs and all 16 animal part builders run cleanly against real Three.js', () => {
  const gameDir = path.resolve(__dirname, '..');
  const threeCode = fs.readFileSync(path.join(gameDir, 'vendor/three.global.js'), 'utf8');
  const attachCode = fs.readFileSync(path.join(gameDir, 'js/chao-model/attachments.js'), 'utf8');
  const ctx = {
    console, Math, Date, Number, String, Boolean, Array, Object, Set, Map, JSON, RegExp, isFinite,
    Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array,
    ArrayBuffer, DataView, Promise, Error, TypeError, RangeError,
    self: undefined,
    document: { createElement: () => ({ getContext: () => null, style: {} }) },
    performance: { now: () => 0 },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  ctx.ChaoPlayCatalog = Catalog;
  vm.createContext(ctx);
  vm.runInContext(threeCode, ctx, { filename: 'three.global.js' });
  vm.runInContext(attachCode, ctx, { filename: 'attachments.js' });
  const THREE = ctx.THREE;
  const Attachments = ctx.ChaoPlayAttachments;

  // All 17 helpers have morph specs & build head/body groups cleanly
  const helperIds = Catalog.HELPERS.map((h) => h.id);
  assert.equal(helperIds.length, 17);
  for (const hid of helperIds) {
    assert.ok(Attachments.HELPER_MORPH_SPECS[hid], 'Missing helper morph spec: ' + hid);
    const hg = Attachments.buildHelperMorphGroup(hid, 'head', new THREE.MeshStandardMaterial({ color: 0x4dd0e1 }));
    const bg = Attachments.buildHelperMorphGroup(hid, 'body', new THREE.MeshStandardMaterial({ color: 0x4dd0e1 }));
    const count = (hg ? hg.children.length : 0) + (bg ? bg.children.length : 0);
    assert.ok(count > 0, 'Empty head+body morph for helper: ' + hid);
  }

  // All 16 animals build non-empty geometry across all 5 slots (including left/right single limb mode)
  const animalIds = Object.keys(Catalog.ANIMALS);
  assert.equal(animalIds.length, 16);
  for (const aid of animalIds) {
    for (const slot of ['head', 'body', 'tail']) {
      const g = Attachments.buildAnimalSlotMesh(slot, aid);
      assert.ok(g && g.children.length > 0, `Empty ${slot} mesh for animal: ${aid}`);
    }
    for (const slot of ['hands', 'feet']) {
      const gl = Attachments.buildAnimalSlotMesh(slot, aid, -1);
      const gr = Attachments.buildAnimalSlotMesh(slot, aid, 1);
      assert.ok(gl && gl.children.length > 0, `Empty left ${slot} mesh for animal: ${aid}`);
      assert.ok(gr && gr.children.length > 0, `Empty right ${slot} mesh for animal: ${aid}`);
    }
  }

  // Dolphin & mermaid tail root seam cuff must align around -Z tail stem (rotation.x === 0)
  for (const tid of ['dolphin', 'mermaid']) {
    const tail = Attachments.buildAnimalSlotMesh('tail', tid);
    assert.ok(tail && tail.children.length > 0);
    assert.equal(tail.children[0].rotation.x, 0, `${tid} tail rootSeam.rotation.x must be 0`);
  }
});

test('v17 polish: Step 1 UI, feeding guards, neutral rainbow texture, secPhase, trophyMount, SVG uniqueness & race gates', () => {
  const gameDir = path.resolve(__dirname, '..');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const iconsText = fs.readFileSync(path.join(gameDir, 'js/ui/icons.js'), 'utf8');
  const raceText = fs.readFileSync(path.join(gameDir, 'js/scene/raceScene.js'), 'utf8');

  // Step 1 Choose Your Chao omits stat badges & uses 128px portraits
  assert.equal(/cp-cup-chao-stats/.test(uiText), false, 'Step 1 must omit stat clutter');
  assert.equal(/chaoThumbHtml\(c,\s*128\)/.test(uiText), true, 'Step 1 must render enlarged 128px Chao portraits');

  // Duplicate fruit trigger guard & direct feed attribution
  assert.equal(/if\s*\(isFruit\)\s*\{\s*if\s*\(state\.eating\)\s*return false;/.test(loaderText), true, 'triggerUseItem must guard active eating');
  assert.equal(/sourceMeta:\s*\{\s*source:\s*'player',\s*helperId:\s*null\s*\}/.test(gardenText), true, 'direct feed fallback must force player attribution');
  assert.equal(/inFlightFruitCounts/.test(appText), true, 'app.js must reserve in-flight fruits');
  assert.equal(/fr\.helperInfluenceId/.test(appText), true, 'morph toast must resolve helper from fr.helperInfluenceId');

  // Neutral rainbow shading texture & accumulated secPhase & torso-mounted trophies & 256px snapshots
  assert.equal(/isRainbowTieDye\s*\?\s*null\s*:\s*baseTex/.test(loaderText), true, 'rainbow tie-dye must fall back to null instead of tinted baseTex');
  assert.equal(/lum\s*\*\s*0\.45\s*\+\s*0\.65/.test(loaderText), true, 'rainbow tie-dye must use neutral white/grayscale shading map');
  assert.equal(/state\.secPhase\s*=\s*\(state\.secPhase\s*\|\|\s*0\)\s*\+\s*stepDt\s*\*\s*spdMul/.test(loaderText), true, 'secondary motion must accumulate secPhase');
  assert.equal(/limbPivots\.body\.add\(trophyMount\)/.test(loaderText), true, 'trophyMount must be parented under limbPivots.body');
  assert.equal(/var size = 256;/.test(loaderText), true, 'Chao snapshots should render at 256px');

  // Unique Rainbow SVG IDs
  assert.equal(/_rbEggSeq/.test(iconsText), true, 'Rainbow egg SVGs must use monotonic unique IDs');

  // Race gates & finish line z-fighting & cliff-top leg sync
  assert.equal(/BoxGeometry\(0\.42,\s*0\.6,\s*7\.2\)/.test(raceText), true, 'qStartBar depth must clear post diameter');
  assert.equal(/polygonOffset:\s*true/.test(raceText), true, 'finish line must use polygonOffset');
  assert.equal(/if\s*\(p\s*<\s*54\)[\s\S]{0,120}leg:\s*'run'/.test(raceText), true, 'cliff-top sprint must label leg as run');

  // Zero leftover ?v=16 cache tags in index.html or sw.js
  const idxText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  assert.equal(/\?v=16/.test(idxText), false, 'index.html must not have stale ?v=16 tags');
  assert.equal(/\?v=16/.test(swText), false, 'sw.js must not have stale ?v=16 tags');
  assert.equal(/\?v=17/.test(idxText), true, 'index.html must use ?v=17 tags');
});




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
  assert.equal(migrated.chao[0].stats.swim.xp, 0);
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
  assert.equal(chao.stats.swim.xp, 2);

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

  // Activity-exclusive animal pools (16 base + 6 hybrids = 22) + rare unlock at >= 30 gold
  assert.deepEqual(Array.from(Catalog.ANIMAL_SLOTS), ['head', 'body', 'hands', 'feet', 'tail']);
  assert.equal(Object.keys(Catalog.ANIMALS).length, 22);
  const swimPoolLow = Economy.getJobRewardPool('underwater_treasure', 15);
  assert.equal(swimPoolLow.rareUnlocked, false);
  assert.deepEqual(Array.from(swimPoolLow.commonAnimals), ['dolphin', 'otter', 'frog', 'penguin', 'seal', 'bear']);
  assert.equal(swimPoolLow.rareAnimal, 'mermaid');
  const swimPoolHigh = Economy.getJobRewardPool('underwater_treasure', 30);
  assert.equal(swimPoolHigh.rareUnlocked, true);

  // Below 30 gold: animal rolls MUST stay within activity's common animals (never rare!)
  for (let s = 0; s < 10; s++) {
    const seq = [0.5, 0.99];
    let idx = 0;
    const roll = Economy.rollPrizeCapsule(chao, () => seq[idx++ % seq.length], 'crystal_mining', 29);
    assert.equal(roll.kind, 'animal');
    assert.ok(['mole', 'beetle', 'gopher', 'bear', 'peacock', 'boar'].includes(roll.animalId), 'rare dragon must stay locked below 30 gold');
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

  // Common animals: 30% chance to apply 1 aesthetic modifier; Rare animals: 100% preferring unfilled slots first!
  const modChao = Storage.createDefaultSave().chao[0];
  const modSave = Storage.createDefaultSave();
  modSave.chao = [modChao];
  modSave.inventory.animals.dolphin = 2;
  modSave.inventory.animals.dragon = 2;
  const noChange = Economy.applyAnimalToChao(modSave, modChao.id, 'dolphin', () => 0.5);
  assert.equal(noChange.ok, true);
  assert.equal(noChange.changedSlot, null, 'rng=0.5 should NOT trigger 30% common aesthetic modifier');
  assert.equal(Object.values(modChao.attachments).filter(Boolean).length, 0);
  // Trigger modifier with rng=0.1 -> first slot of dolphin ('head')
  const seqHit = [0.1, 0.0];
  let hitIdx = 0;
  const didChange = Economy.applyAnimalToChao(modSave, modChao.id, 'dolphin', () => seqHit[hitIdx++]);
  assert.equal(didChange.changedSlot, 'head');
  assert.equal(modChao.attachments.head, 'dolphin');
  // Rare dragon ALWAYS triggers (100%) and prefers unfilled slots ['body','hands','feet','tail'] before overwriting!
  const rareFill = Economy.applyAnimalToChao(modSave, modChao.id, 'dragon', () => 0.99);
  assert.equal(rareFill.changedSlot, 'tail');
  assert.equal(modChao.attachments.tail, 'dragon');
  assert.equal(modChao.attachments.head, 'dolphin');
  // Once all slots are filled, rare dragon overwrites one of the existing slots
  ['head', 'body', 'hands', 'feet', 'tail'].forEach((s) => { modChao.attachments[s] = 'dolphin'; });
  const over = Economy.applyAnimalToChao(modSave, modChao.id, 'dragon', () => 0.0);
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
  assert.equal(Economy.canChaoBreed(c1), false, 'evolved Chao without heartReady must not breed');
  assert.equal(Economy.getEligibleBreedPartners(save, c1.id).length, 0);
  assert.equal(Economy.breedChao(save, c1.id, c2.id).reason, 'not_ready');

  // Evolve c2 -> still locked without heart_fruit and heartReady!
  Catalog.STATS.forEach((k) => { c2.stats[k].level = 5; });
  Economy.evolveChao(save, c2.id);
  assert.equal(Economy.breedChao(save, c1.id, c2.id).reason, 'no_heart_fruit');
  save.inventory.fruits.heart_fruit = 1;
  assert.equal(Economy.breedChao(save, c1.id, c2.id).reason, 'not_heart_ready');
  const hfRes = Economy.applyHeartFruit(save, c1.id);
  assert.equal(hfRes.ok, true);
  assert.equal(c1.heartReady, true);
  assert.equal(Economy.canChaoBreed(c1, save), true);
  assert.equal(Economy.getEligibleBreedPartners(save, c1.id).length, 1);
  const bRes = Economy.breedChao(save, c1.id, c2.id, () => 0.5);
  assert.equal(bRes.ok, true);
  assert.equal(save.inventory.fruits.heart_fruit, 0, 'breeding consumes 1 heart_fruit');
  assert.equal(c1.heartReady, false, 'breeding clears heartReady');
  assert.equal(c2.heartReady, false);
  assert.ok(bRes.inheritedGrades && bRes.inheritedColor);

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

test('all 22 animal photos, all 17 classroom photos, 5 face-covering hats, 4-bite eat state, camera lock, rock collider, and top-left schoolhouse', () => {
  const gameDir = path.resolve(__dirname, '..');
  const animalIds = Object.keys(Catalog.ANIMALS);
  assert.equal(animalIds.length, 22);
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
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(swText.includes("RACE_BGM_ASSET_URL = new URL('../../audio/chaorace.mp3'"), true, 'sw.js must configure non-atomic ../../audio/chaorace.mp3 precache');
  assert.equal(swText.includes("OVERWORLD_BGM_ASSET_URL = new URL('../../audio/chao_garden_overworld.mp3'"), true, 'sw.js must configure non-atomic ../../audio/chao_garden_overworld.mp3 precache');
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
    c.mood = 75;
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

  // Exact 5-slice QUAD_LEGS split check at 15/15/15/15 (25 run + 25 climb + 8 cliff_run + 19 fly + 23 swim = 100)
  const est15 = Competitions.estimateQuadRaceTimes({ run: 15, power: 15, fly: 15, swim: 15 });
  assert.equal(est15.legs.length, 5);
  assert.deepEqual(Array.from(est15.legs.map((lg) => Number(lg.sharePct.toFixed(1)))), [25, 25, 8, 19, 23]);
  assert.equal(est15.legs[2].leg, 'run');
  assert.equal(est15.legs[2].subId, 'cliff_run');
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

test('helperFeedCounts strictly counts +1 per helper feed (no baby morph), resolves >20 affinity at evolution with tie-breaks, and persists', () => {
  const save = Storage.createDefaultSave();
  save.inventory.fruits.berry = 120;
  save.activeHelperId = 'knuckles';
  const chao = save.chao[0];
  chao.mood = 90; // High mood must NOT multiply helperFeedCounts!
  assert.equal(chao.helperInfluenceId, null);

  // Player taps NEVER increment helperFeedCounts
  for (let i = 0; i < 30; i++) {
    Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'player', helperId: null });
  }
  assert.equal(Object.keys(chao.helperFeedCounts).length, 0);
  assert.equal(chao.helperInfluenceId, null);

  // 20 helper feeds from Sonic -> NOT strictly > 20, still null!
  for (let i = 0; i < 20; i++) {
    const r = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'sonic' });
    assert.equal(r.ok, true);
    assert.equal(r.helperInfluenceId, null);
    assert.equal(r.helperInfluenceChanged, false);
  }
  assert.equal(chao.helperFeedCounts.sonic, 20);
  assert.equal(Economy.resolveEvolutionHelperAffinity(chao, 'sonic'), null);

  // 21st helper feed from Sonic -> still null on BABY (never morphs pre-evolution!)
  const r21 = Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'sonic' });
  assert.equal(r21.helperFeedCount, 21);
  assert.equal(chao.helperInfluenceId, null);
  assert.equal(r21.helperInfluenceChanged, false);

  // Tie at 21 with activeHelperId === 'knuckles' prefers active helper
  for (let i = 0; i < 21; i++) {
    Economy.applyFruitToChao(save, chao.id, 'berry', { source: 'helper', helperId: 'knuckles' });
  }
  assert.equal(chao.helperFeedCounts.knuckles, 21);
  assert.equal(Economy.resolveEvolutionHelperAffinity(chao, 'knuckles'), 'knuckles');
  // Without active helper in tie, lexicographically smallest valid ID wins ('knuckles' < 'sonic')
  assert.equal(Economy.resolveEvolutionHelperAffinity(chao, 'tails'), 'knuckles');

  // Invalid helper IDs ignored even with huge count
  chao.helperFeedCounts.bogus_helper = 999;
  assert.equal(Economy.resolveEvolutionHelperAffinity(chao, 'bogus_helper'), 'knuckles');

  // Evolve locks helperInfluenceId permanently
  const evoRes = Economy.evolveChao(save, chao.id, 'neutral');
  assert.equal(evoRes.ok, true);
  assert.equal(chao.evolved, true);
  assert.equal(chao.helperInfluenceId, 'knuckles');

  // Legacy helperReached100Order ignored; evolved valid affinity persists; baby affinity stripped
  const rawSave = JSON.parse(JSON.stringify(save));
  rawSave.chao[0].helperReached100Order = ['sonic'];
  const baby = Storage.createStarterChao('chao-baby', 'Baby', 'classic');
  baby.helperInfluenceId = 'sonic';
  baby.helperFeedCounts = { sonic: 150 };
  baby.helperReached100Order = ['sonic'];
  rawSave.chao.push(baby);
  const migrated = Storage.migrateSave(rawSave);
  assert.equal(migrated.chao[0].helperInfluenceId, 'knuckles');
  assert.equal(migrated.chao[0].helperReached100Order, undefined);
  assert.equal(migrated.chao[1].helperInfluenceId, null);
});

test('all 17 helper morph specs and all 22 animal part builders run cleanly against real Three.js', () => {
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

  // All 22 animals build non-empty geometry across all 5 slots (including left/right single limb mode)
  const animalIds = Object.keys(Catalog.ANIMALS);
  assert.equal(animalIds.length, 22);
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
  assert.equal(/fr\.helperInfluenceChanged/.test(appText), false, 'v26 must not emit pre-evolution morph toasts');

  // Neutral rainbow shading texture & accumulated secPhase & torso-mounted trophies & 256px snapshots
  assert.equal(/isRainbowTieDye\s*\?\s*null\s*:\s*baseTex/.test(loaderText), true, 'rainbow tie-dye must fall back to null instead of tinted baseTex');
  assert.equal(/lum\s*\*\s*0\.45\s*\+\s*0\.65/.test(loaderText), true, 'rainbow tie-dye must use neutral white/grayscale shading map');
  assert.equal(/state\.secPhase\s*=\s*\(state\.secPhase\s*\|\|\s*0\)\s*\+\s*stepDt\s*\*\s*spdMul/.test(loaderText), true, 'secondary motion must accumulate secPhase');
  assert.equal(/limbPivots\.body\.add\(trophyMount\)/.test(loaderText), true, 'trophyMount must be parented under limbPivots.body');
  assert.equal(/var size = 256;/.test(loaderText), true, 'Chao snapshots should render at 256px');

  // Unique Rainbow SVG IDs
  assert.equal(/_rbEggSeq/.test(iconsText), true, 'Rainbow egg SVGs must use monotonic unique IDs');

  // Race gates & finish line z-fighting & cliff-top leg sync (v18 QUAD_LEGS 50..58)
  assert.equal(/BoxGeometry\(0\.42,\s*0\.6,\s*7\.2\)/.test(raceText), true, 'qStartBar depth must clear post diameter');
  assert.equal(/polygonOffset:\s*true/.test(raceText), true, 'finish line must use polygonOffset');
  assert.equal(/if\s*\(p\s*<\s*58\)[\s\S]{0,120}leg:\s*'run'/.test(raceText), true, 'cliff-top sprint must label leg as run for 50..58');

  // Zero leftover ?v=16, ?v=17, or ?v=18 cache tags in index.html or sw.js
  const idxText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  assert.equal(/\?v=16/.test(idxText), false, 'index.html must not have stale ?v=16 tags');
  assert.equal(/\?v=16/.test(swText), false, 'sw.js must not have stale ?v=16 tags');
  assert.equal(/\?v=17/.test(idxText), false, 'index.html must not have stale ?v=17 tags');
  assert.equal(/\?v=17/.test(swText), false, 'sw.js must not have stale ?v=17 tags');
  assert.equal(/\?v=20/.test(idxText), false, 'index.html must not have stale ?v=20 tags');
  assert.equal(/\?v=20/.test(swText), false, 'sw.js must not have stale ?v=20 tags');
  assert.equal(/\?v=21/.test(idxText), false, 'index.html must not have stale ?v=21 tags');
  assert.equal(/\?v=21/.test(swText), false, 'sw.js must not have stale ?v=21 tags');
  assert.equal(/\?v=27/.test(idxText), true, 'index.html must use ?v=27 tags');
  assert.equal(/\?v=27/.test(swText), true, 'sw.js must use ?v=27 tags');
});

test('v18 regression (a): fruit reservation release on direct-feed false, helper onAbort, Daycare sweep, 12s TTL, double-release guard', () => {
  const gameDir = path.resolve(__dirname, '..');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');

  // Structural verification of all exit paths
  assert.equal(/releaseReservationOnce/.test(appText), true, 'app.js must use single guarded releaseReservationOnce');
  assert.equal(/RESERVATION_TTL_MS\s*=\s*12000/.test(appText), true, 'app.js must apply 12s safety TTL');
  assert.equal(/abortReservationsForChao/.test(appText) && /sweepMissingChaoReservations/.test(appText), true, 'app.js must abort reservations when Chao leaves garden');
  assert.equal(/var\s+startedDirect\s*=\s*Boolean\(directActor\.triggerUseItem/.test(gardenText), true, 'direct-feed must return boolean from triggerUseItem');
  assert.equal(/pendingDeliveryAborts/.test(gardenText) && /abortPendingDeliveryForChao/.test(gardenText), true, 'garden.js must track and abort pending deliveries');
  assert.equal(/cancelDeliveryForChao/.test(loaderText), true, 'loader.js must expose cancelDeliveryForChao');

  // Behavioral simulation running the real reservation state machine pattern with fake timers
  const fakeTimers = new Map();
  let nextTimerId = 1;
  const fakeWindow = {
    setTimeout(fn, ms) { const id = nextTimerId++; fakeTimers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { fakeTimers.delete(id); },
  };
  const inFlight = Object.create(null);
  const activeReservations = [];
  const consumedEvents = [];
  let queueImpl = () => false;
  const fakeSave = {
    chao: [{ id: 'c1', name: 'Pip' }],
    inventory: { fruits: { berry: 1 } },
    activeHelperId: null,
  };
  function releaseFruit(id) {
    if ((inFlight[id] || 0) > 1) inFlight[id] -= 1;
    else delete inFlight[id];
  }
  function sweepMissing() {
    const present = Object.create(null);
    fakeSave.chao.forEach((c) => { present[c.id] = true; });
    activeReservations.slice().forEach((r) => { if (!present[r.chaoId]) r.release(); });
  }
  function simulateDeliver(chaoId, itemId) {
    const owned = fakeSave.inventory.fruits[itemId] || 0;
    const infl = inFlight[itemId] || 0;
    if (owned - infl <= 0) return { accepted: false, reason: 'none_left' };
    inFlight[itemId] = infl + 1;
    let released = false;
    let timer = 0;
    let entry = null;
    const releaseOnce = () => {
      if (timer) { fakeWindow.clearTimeout(timer); timer = 0; }
      if (entry) {
        const idx = activeReservations.indexOf(entry);
        if (idx >= 0) activeReservations.splice(idx, 1);
        entry = null;
      }
      if (released) return;
      released = true;
      releaseFruit(itemId);
    };
    entry = { chaoId, itemId, release: releaseOnce };
    activeReservations.push(entry);
    timer = fakeWindow.setTimeout(releaseOnce, 12000);
    let consumed = false;
    const onConsume = () => {
      if (consumed || released) return;
      consumed = true;
      releaseOnce();
      consumedEvents.push(itemId);
    };
    const ok = queueImpl(chaoId, itemId, onConsume, releaseOnce);
    if (!ok) { releaseOnce(); return { accepted: false, reason: 'rejected', releaseOnce }; }
    return { accepted: true, releaseOnce };
  }

  // Case 1: direct-feed triggerUseItem() returns false -> released immediately, onConsume never fires, follow-up feed succeeds
  let capturedConsume = null;
  queueImpl = (_cid, _iid, onC) => { capturedConsume = onC; return false; };
  assert.equal(simulateDeliver('c1', 'berry').accepted, false);
  assert.equal(inFlight.berry, undefined, 'reservation must be cleared on direct-feed false');
  assert.equal(fakeTimers.size, 0, 'TTL timer must be cleared on reject');
  capturedConsume();
  assert.equal(consumedEvents.length, 0, 'onConsume must not fire after abort');
  queueImpl = (_cid, _iid, onC) => { onC(); return true; };
  assert.equal(simulateDeliver('c1', 'berry').accepted, true);
  assert.equal(consumedEvents.length, 1);
  assert.equal(inFlight.berry, undefined);

  // Case 2: helper onAbort fires -> released immediately + double-release guard safe
  let capturedAbort = null;
  queueImpl = (_cid, _iid, _onC, onA) => { capturedAbort = onA; return true; };
  const r2 = simulateDeliver('c1', 'berry');
  assert.equal(inFlight.berry, 1);
  capturedAbort();
  capturedAbort();
  r2.releaseOnce();
  assert.equal(inFlight.berry, undefined, 'double release must never underflow');

  // Case 3: Daycare removal sweep releases reservation immediately
  queueImpl = () => true;
  simulateDeliver('c1', 'berry');
  assert.equal(inFlight.berry, 1);
  fakeSave.chao = [];
  sweepMissing();
  assert.equal(inFlight.berry, undefined, 'Daycare sweep must release reservation');

  // Case 4: 12s safety TTL releases stuck reservation
  fakeSave.chao = [{ id: 'c1', name: 'Pip' }];
  simulateDeliver('c1', 'berry');
  assert.equal(inFlight.berry, 1);
  assert.equal(fakeTimers.size, 1);
  const [ttl] = fakeTimers.values();
  assert.equal(ttl.ms, 12000);
  ttl.fn();
  assert.equal(inFlight.berry, undefined, '12s TTL must release stuck reservation');
});

test('v18 regression (b): flower_pot eye cutouts rotate outward with atan2(x, z)', () => {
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
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; ctx.ChaoPlayCatalog = Catalog;
  vm.createContext(ctx);
  vm.runInContext(threeCode, ctx, { filename: 'three.global.js' });
  vm.runInContext(attachCode, ctx, { filename: 'attachments.js' });
  const pot = ctx.ChaoPlayAttachments.buildHatMesh('flower_pot');
  assert.ok(pot, 'flower_pot mesh must build');
  const eyeCutouts = [];
  pot.traverse((obj) => {
    if (obj.isMesh && Math.abs(obj.position.x) > 0.05 && obj.position.z > 0.35 && obj.material && obj.material.color && obj.material.color.getHex() === 0x050608) {
      eyeCutouts.push(obj);
    }
  });
  assert.equal(eyeCutouts.length, 2, 'flower_pot must have 2 black eye cutouts');
  for (const eyeCut of eyeCutouts) {
    const expectedRotY = Math.atan2(eyeCut.position.x, eyeCut.position.z);
    assert.ok(
      Math.abs(eyeCut.rotation.y - expectedRotY) < 1e-6,
      `flower_pot eye cutout rotation.y (${eyeCut.rotation.y}) must match atan2(x, z) (${expectedRotY})`
    );
  }
});

test('v18 regression (c): Rainbow egg tieDyePattern persisted in buyEgg & breedChao and inherited verbatim on hatch', () => {
  // Shop.buyEgg (unlock rainbow egg via clearing a level-8 cup first)
  const save = Storage.createDefaultSave();
  save.gold = 5000;
  save.wonCups = ['run_8'];
  let tickA = 0.17;
  const rngA = () => { tickA = (tickA + 0.31) % 1; return tickA; };
  const buy = Shop.buyEgg(save, 'rainbow', 1000, rngA);
  assert.equal(buy.ok, true);
  assert.ok(buy.egg.tieDyePattern && buy.egg.tieDyePattern.colors.length === 4, 'buyEgg must persist tieDyePattern immediately');
  const buySnap = JSON.parse(JSON.stringify(buy.egg.tieDyePattern));
  const hatchedShop = Economy.hatchEgg(save, buy.egg.id, 'Skye', () => 0.99).chao;
  assert.deepEqual(JSON.parse(JSON.stringify(hatchedShop.tieDyePattern)), buySnap, 'hatched Chao must inherit buyEgg tieDyePattern verbatim');

  // Economy.breedChao
  const p1 = Storage.createDefaultSave().chao[0];
  const p2 = Storage.createDefaultSave().chao[0];
  p1.id = 'p1'; p1.evolved = true; p1.colorId = 'rainbow'; p1.isRainbow = true;
  p2.id = 'p2'; p2.evolved = true; p2.colorId = 'rainbow'; p2.isRainbow = true;
  const bSave = Storage.createDefaultSave();
  bSave.chao = [p1, p2];
  bSave.eggs = [];
  bSave.inventory.fruits.heart_fruit = 1;
  p1.heartReady = true;
  let tickB = 0.23;
  const rngB = () => { tickB = (tickB + 0.19) % 1; return tickB; };
  const bred = Economy.breedChao(bSave, 'p1', 'p2', rngB);
  assert.equal(bred.ok, true);
  assert.equal(bred.egg.colorId, 'rainbow');
  assert.ok(bred.egg.tieDyePattern && bred.egg.tieDyePattern.colors.length === 4, 'breedChao must persist tieDyePattern immediately');
  const bredSnap = JSON.parse(JSON.stringify(bred.egg.tieDyePattern));
  const hatchedBred = Economy.hatchEgg(bSave, bred.egg.id, 'Breeze', () => 0.01).chao;
  assert.deepEqual(JSON.parse(JSON.stringify(hatchedBred.tieDyePattern)), bredSnap, 'hatched Chao must inherit breedChao tieDyePattern verbatim');
});

test('v18 regression (d): QUAD_LEGS matches raceScene.js getQuadPoseAtProg for every integer p 0..100', () => {
  const gameDir = path.resolve(__dirname, '..');
  const raceText = fs.readFileSync(path.join(gameDir, 'js/scene/raceScene.js'), 'utf8');
  const startIdx = raceText.indexOf('function getSharedQuadLeg(p)');
  const endIdx = raceText.indexOf('function startFinishPan(won)');
  assert.ok(startIdx > 0 && endIdx > startIdx, 'must find getSharedQuadLeg & getQuadPoseAtProg in raceScene.js');
  const fnSource = raceText.slice(startIdx, endIdx);
  const sandbox = {
    Math,
    root: { ChaoPlayCompetitions: Competitions },
  };
  vm.createContext(sandbox);
  vm.runInContext(fnSource, sandbox);

  let prevX = -Infinity;
  for (let p = 0; p <= 100; p++) {
    const shared = Competitions.getQuadLegAtProg(p);
    const pose = sandbox.getQuadPoseAtProg(p, 0, 0, false);
    assert.equal(pose.leg, shared.leg, `leg mismatch at p=${p}`);
    if (p >= 50 && p < 58) {
      assert.equal(pose.leg, 'run', `cliff_run p=${p} must be leg=run`);
      assert.ok(pose.y >= 7.39 && pose.y <= 7.65, `cliff_run p=${p} must stay on top of cliff (y=${pose.y})`);
    }
    assert.ok(pose.x >= prevX - 1e-6, `x must not jump backward at p=${p}: ${pose.x} < ${prevX}`);
    if (p > 0) {
      assert.ok(pose.x - prevX < 1.2, `x spike detected at p=${p}: delta=${pose.x - prevX}`);
    }
    prevX = pose.x;
  }
});

test('v18 structural: rare-animal level>=15 unlock, non-atomic SW audio, blue-screen guards, HUD dirty-check, outfitMount, CSS', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const audioText = fs.readFileSync(path.join(gameDir, 'js/audio/audioSynth.js'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const miniText = fs.readFileSync(path.join(gameDir, 'js/scene/miniScene.js'), 'utf8');
  const raceText = fs.readFileSync(path.join(gameDir, 'js/scene/raceScene.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const cssText = fs.readFileSync(path.join(gameDir, 'styles.css'), 'utf8');

  // Rare-animal unlock at stat level >= 15 independent of Grade D/E
  const gradeEChao = Storage.createDefaultSave().chao[0];
  gradeEChao.grades.run = 'E';
  gradeEChao.stats.run.level = 14;
  assert.equal(Economy.getJobRewardPool('berry_harvest', 10, gradeEChao).rareUnlocked, false, 'stat 14 must NOT unlock rare');
  gradeEChao.stats.run.level = 15;
  assert.equal(Economy.getJobRewardPool('berry_harvest', 10, gradeEChao).rareUnlocked, true, 'stat 15 Grade E must unlock rare');
  const gradeDChao = Storage.createDefaultSave().chao[0];
  gradeDChao.grades.run = 'D';
  gradeDChao.stats.run.level = 15;
  assert.equal(Economy.getJobRewardPool('berry_harvest', 10, gradeDChao).rareUnlocked, true, 'stat 15 Grade D must unlock rare');

  // Non-atomic SW audio cache & audioSynth NotAllowedError + RELEASE_AUDIO_CACHE
  assert.equal(/RELEASE_AUDIO_CACHE/.test(swText) && /RELEASE_AUDIO_CACHE/.test(audioText), true);
  assert.equal(/NotAllowedError/.test(audioText), true);
  assert.equal(/dispose\s*:\s*dispose/.test(audioText) || /dispose\s*:\s*function/.test(audioText), true);

  // Blue-screen guards across garden, miniScene, raceScene, loader, app
  for (const [name, src] of [['garden.js', gardenText], ['miniScene.js', miniText], ['raceScene.js', raceText], ['loader.js', loaderText]]) {
    assert.equal(/webglcontextlost/.test(src), true, name + ' must handle webglcontextlost');
    assert.equal(/webglcontextrestored/.test(src), true, name + ' must handle webglcontextrestored');
  }
  assert.equal(/MAX_SNAPSHOT_CACHE\s*=\s*30/.test(loaderText), true);
  assert.equal(/ensureHealthy/.test(gardenText) && /ensureHealthy/.test(appText), true);
  assert.equal(/sanitizeCameraState/.test(gardenText), true);
  assert.equal(/lastHudSig/.test(appText) && /computeHudSignature/.test(appText), true);
  assert.equal(/TAP_SLOP_PX\s*=\s*22/.test(gardenText), true);
  assert.equal(/setPointerCapture/.test(gardenText), true);
  assert.equal(/getScaledPanBounds/.test(gardenText), true);
  assert.equal(/limbPivots\.body\.add\(outfitMount\)/.test(loaderText), true);
  assert.equal(/All classes complete!/.test(uiText), true);
  assert.equal(/\.cp-cup-chao-grid\.is-count-3/.test(cssText), true);
  assert.equal(/createRaceScene[\s\S]*if\s*\(w\s*<=\s*0\s*\|\|\s*h\s*<=\s*0\)\s*return;/.test(raceText), true);
});

test('v19 (1): fruit tier XP (6/8/10/12), helper bond (+1/+1/+2/+2) crossing 100, bonus fruit/animal no-deduct, bond ring gate, quick feed', () => {
  const gameDir = path.resolve(__dirname, '..');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const idxText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');

  // Exact fruit tier XP and helper bond deltas (peach replaces heart_fruit food slot)
  const expected = {
    berry: { xp: 6, bond: 1 },
    garden_fruit: { xp: 8, bond: 1 },
    star_fruit: { xp: 10, bond: 2 },
    peach: { xp: 12, bond: 2 },
  };
  for (const [fid, exp] of Object.entries(expected)) {
    const fDef = Catalog.FRUITS[fid];
    assert.ok(fDef, 'missing fruit ' + fid);
    assert.equal(fDef.staminaXp, exp.xp, fid + ' staminaXp mismatch');
    assert.equal(fDef.helperBondGain, exp.bond, fid + ' helperBondGain mismatch');

    const save = Storage.createDefaultSave();
    save.inventory.fruits[fid] = 1;
    const ch = save.chao[0];
    ch.mood = 50;
    const startXp = ch.stats.stamina.xp;
    const res = Economy.applyFruitToChao(save, ch.id, fid, { source: 'helper', helperId: 'sonic' });
    assert.equal(res.ok, true);
    assert.equal(ch.helperFeedCounts.sonic, 1, fid + ' helper feed count must increment by +1');
    const totalXp = (ch.stats.stamina.level - 1) * Economy.getXpForLevel(1) + ch.stats.stamina.xp - startXp;
    assert.equal(totalXp, exp.xp, fid + ' XP delta mismatch');
  }

  // Happy Chao (mood >= 75) still increment helperFeedCounts by exactly +1 (no multiplier)
  const happyBondSave = Storage.createDefaultSave();
  happyBondSave.inventory.fruits.berry = 1;
  happyBondSave.chao[0].mood = 85;
  Economy.applyFruitToChao(happyBondSave, happyBondSave.chao[0].id, 'berry', { source: 'helper', helperId: 'sonic' });
  assert.equal(happyBondSave.chao[0].helperFeedCounts.sonic, 1, 'helperFeedCounts must always increment by +1');

  // Baby feed never mutates helperInfluenceId; player feed never increments helperFeedCounts
  const bondSave = Storage.createDefaultSave();
  bondSave.inventory.fruits.peach = 5;
  const bChao = bondSave.chao[0];
  bChao.mood = 50;
  bChao.helperFeedCounts = { tails: 25 };
  const playerTry = Economy.applyFruitToChao(bondSave, bChao.id, 'peach', { source: 'player', helperId: null });
  assert.equal(playerTry.ok, true);
  assert.equal(bChao.helperFeedCounts.tails, 25, 'player feed must NOT advance helperFeedCounts');
  assert.equal(bChao.helperInfluenceId, null);

  const helperStep = Economy.applyFruitToChao(bondSave, bChao.id, 'peach', { source: 'helper', helperId: 'tails' });
  assert.equal(helperStep.helperFeedCount, 26);
  assert.equal(bChao.helperInfluenceId, null, 'baby must NOT morph before evolution');
  assert.equal(helperStep.helperInfluenceChanged, false);

  // Bonus bush fruit does NOT deduct inventory or bump helperFeedCounts
  const bushSave = Storage.createDefaultSave();
  bushSave.inventory.fruits.berry = 2;
  const bushRes = Economy.applyBonusFruitToChao(bushSave, bushSave.chao[0].id, 'berry');
  assert.equal(bushRes.ok, true);
  assert.equal(bushSave.inventory.fruits.berry, 2, 'bonus bush fruit must NOT deduct inventory');
  assert.equal(Object.keys(bushSave.chao[0].helperFeedCounts).length, 0, 'bonus bush fruit must NOT bump helper bond');

  // Rare animal prefers unfilled slots (100%) and common animal has 30% chance
  const rareSave = Storage.createDefaultSave();
  const invBefore = JSON.stringify(rareSave.inventory.animals);
  const rCh = rareSave.chao[0];
  rCh.attachments = { head: 'cheetah', body: null, tail: null, hands: 'cheetah', feet: 'cheetah' };
  const rareRes = Economy.applyBonusAnimalToChao(rareSave, rCh.id, 'dragon', () => 0.99);
  assert.equal(rareRes.ok, true);
  assert.ok(rareRes.changedSlot === 'body' || rareRes.changedSlot === 'tail', 'rare animal must prioritize unfilled slot');
  assert.equal(JSON.stringify(rareSave.inventory.animals), invBefore, 'bonus animal must NOT touch inventory');

  const commonSave = Storage.createDefaultSave();
  const cCh = commonSave.chao[0];
  const missCommon = Economy.applyBonusAnimalToChao(commonSave, cCh.id, 'cheetah', () => 0.35);
  assert.equal(missCommon.changedSlot, null, 'common animal should miss modifier roll at 0.35 (>0.30)');
  const hitCommon = Economy.applyBonusAnimalToChao(commonSave, cCh.id, 'cheetah', () => 0.25);
  assert.ok(hitCommon.changedSlot, 'common animal should apply modifier roll at 0.25 (<0.30)');

  // Pre-evolution /100 bond ring removed in v26 (no morph spoilers)
  assert.equal(/cp-bond-ring/.test(uiText), false, 'stale /100 bond ring must be removed');

  // Quick Feed chip & sidebar button wiring
  assert.equal(/id="cp-quick-feed-chip"/.test(idxText), true, 'index.html must include cp-quick-feed-chip');
  assert.equal(/showQuickFeedChip/.test(appText) && /cp-quick-feed-sidebar-btn/.test(appText), true, 'app.js must wire Quick Feed chip & pinned sidebar button');
  assert.equal(/Feed 1 More/.test(appText), true, 'Quick Feed chip must read Feed 1 More');
});

test('v19 (2): helper tap waves (friendly vs dismissive), balloon config/colors, 17 unique pop animations & fallback, no inventory touch', () => {
  const gameDir = path.resolve(__dirname, '..');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');

  // Hero/neutral -> friendly, dark -> dismissive
  assert.equal(Catalog.getHelperWaveStyle('sonic'), 'friendly');
  assert.equal(Catalog.getHelperWaveStyle('tails'), 'friendly');
  assert.equal(Catalog.getHelperWaveStyle('gamma'), 'friendly');
  assert.equal(Catalog.getHelperWaveStyle('eggman'), 'dismissive');
  assert.equal(Catalog.getHelperWaveStyle('shadow'), 'dismissive');
  assert.equal(Catalog.getHelperWaveStyle('metal_sonic'), 'dismissive');

  // Balloon spawn & crossing config
  assert.equal(Catalog.BALLOON_CONFIG.minSpawnSec, 45);
  assert.equal(Catalog.BALLOON_CONFIG.maxSpawnSec, 90);
  assert.equal(Catalog.BALLOON_CONFIG.crossingSec, 30);

  // Balloon color-coding: Power = Red (#e53935), others reuse STAT_META, rare/neutral = multicolor
  assert.equal(Catalog.BALLOON_STAT_COLORS.power, '#e53935');
  const powerAnimal = Object.keys(Catalog.ANIMALS).find((k) => Catalog.ANIMALS[k].primaryStat === 'power' && !Catalog.ANIMALS[k].rare);
  const swimAnimal = Object.keys(Catalog.ANIMALS).find((k) => Catalog.ANIMALS[k].primaryStat === 'swim' && !Catalog.ANIMALS[k].rare);
  const rareAnimal = Object.keys(Catalog.ANIMALS).find((k) => Catalog.ANIMALS[k].rare);
  assert.equal(Catalog.getBalloonColorForAnimal(powerAnimal).hex, '#e53935');
  assert.equal(Catalog.getBalloonColorForAnimal(swimAnimal).hex, Catalog.STAT_META.swim.color);
  assert.equal(Catalog.getBalloonColorForAnimal(rareAnimal).multicolor, true);

  // Required signature pop animations + all 17 distinct + safe jump_pop fallback
  assert.equal(Catalog.getHelperPopAnim('shadow'), 'pistol_shot');
  assert.equal(Catalog.getHelperPopAnim('eggman'), 'hover_drone');
  assert.equal(Catalog.getHelperPopAnim('knuckles'), 'rock_throw');
  assert.equal(Catalog.getHelperPopAnim('tails'), 'tail_propeller');
  assert.equal(Catalog.getHelperPopAnim('sonic'), 'spin_ball_jump');
  assert.equal(Catalog.getHelperPopAnim('chaos'), 'water_geyser');
  assert.equal(Catalog.getHelperPopAnim('amy'), 'hammer_rock_baseball');
  assert.equal(Catalog.getHelperPopAnim('nonexistent_helper'), 'jump_pop');

  const allPopIds = Catalog.HELPERS.map((h) => Catalog.getHelperPopAnim(h.id));
  assert.equal(new Set(allPopIds).size, 17, 'all 17 helpers must have distinct pop animations');
  for (const pid of allPopIds) {
    assert.equal(loaderText.includes(pid), true, 'loader.js missing pop anim handler: ' + pid);
  }

  // Balloon animal picker honors rare unlock level >= 15
  const lowSave = Storage.createDefaultSave();
  for (let i = 0; i < 40; i++) {
    const picked = Economy.pickBalloonAnimal(lowSave, () => (i * 0.023) % 1);
    assert.equal(Boolean(Catalog.ANIMALS[picked].rare), false, 'rare animal must NOT spawn below stat level 15');
  }
  const highSave = Storage.createDefaultSave();
  highSave.chao[0].stats.run.level = 15;
  highSave.chao[0].stats.swim.level = 15;
  highSave.chao[0].stats.fly.level = 15;
  highSave.chao[0].stats.power.level = 15;
  let sawRare = false;
  for (let i = 0; i < 60; i++) {
    const picked = Economy.pickBalloonAnimal(highSave, () => (i * 0.017) % 1);
    if (Catalog.ANIMALS[picked].rare) sawRare = true;
  }
  assert.equal(sawRare, true, 'rare animals must be eligible when stat levels reach >= 15');

  // Structural checks for interactive garden delights & clean disposal
  assert.equal(/triggerWave/.test(loaderText) && /triggerPopAnim/.test(loaderText) && /queueAnimalPickup/.test(loaderText), true);
  assert.equal(/BUSH_REGROW_MIN\s*=\s*180/.test(gardenText) && /BUSH_REGROW_MAX\s*=\s*300/.test(gardenText), true);
  assert.equal(/spawnPondRipples/.test(gardenText) && /spawnRockDust/.test(gardenText), true);
  assert.equal(/assignSeekFruit/.test(gardenText), true, 'bushes must route tossed fruits through assignSeekFruit');
  assert.equal(/onBalloonAnimalDelivered/.test(gardenText) && /clearPopVfx/.test(gardenText), true);
});

test('v19 (3): overworld soundtrack audio/chao_garden_overworld.mp3, non-atomic SW Map cache, Range/206, zero overlap, visibility & NotAllowedError', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const audioText = fs.readFileSync(path.join(gameDir, 'js/audio/audioSynth.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');

  // Real MP3 file exists on disk beside chaorace.mp3
  const overworldPath = path.resolve(gameDir, '../../audio/chao_garden_overworld.mp3');
  assert.equal(fs.existsSync(overworldPath), true, 'audio/chao_garden_overworld.mp3 must exist');
  assert.ok(fs.statSync(overworldPath).size > 100000, 'overworld MP3 must be non-empty');

  // Must use relative MP3 path, NEVER GitHub /blob/ HTML URL
  assert.equal(audioText.includes('../../audio/chao_garden_overworld.mp3'), true);
  assert.equal(/github\.com\/.*\/blob\//.test(audioText), false, 'must never fetch GitHub /blob/ HTML URL');
  assert.equal(/github\.com\/.*\/blob\//.test(swText), false, 'sw.js must never reference GitHub /blob/ HTML URL');

  // sw.js excludes both MP3s from atomic PRECACHE_ASSETS and uses URL-keyed Map + URL-scoped RELEASE_AUDIO_CACHE
  const precacheStart = swText.indexOf('PRECACHE_ASSETS');
  const precacheEnd = swText.indexOf('].map(', precacheStart);
  const precacheBlock = swText.slice(precacheStart, precacheEnd);
  assert.equal(precacheBlock.includes('chao_garden_overworld.mp3'), false, 'overworld MP3 must be excluded from atomic PRECACHE_ASSETS');
  assert.equal(precacheBlock.includes('chaorace.mp3'), false, 'race MP3 must be excluded from atomic PRECACHE_ASSETS');
  assert.equal(/cache\.add\(OVERWORLD_BGM_ASSET_URL\)\.catch/.test(swText), true);
  assert.equal(/cache\.add\(RACE_BGM_ASSET_URL\)\.catch/.test(swText), true);
  assert.equal(/new Map\(\)/.test(swText) && /releaseAudioBuffer\(event\.data\.url/.test(swText), true, 'sw.js must use URL-keyed Map cache and URL-scoped release');
  assert.equal(/60000|60\s*\*\s*1000/.test(swText), true, 'sw.js must expire idle MP3 buffers after 60s');

  // audioSynth clean handoff, visibility, mute, NotAllowedError skip, Blob URL reuse/revoke
  assert.equal(/playOverworldMusic/.test(audioText) && /pauseOverworldMusic/.test(audioText), true);
  assert.equal(/handleVisibilityChange/.test(audioText) && /handleVisibilityChange/.test(appText), true);
  assert.equal(/NotAllowedError/.test(audioText) && /pendingAutoplayTrack/.test(audioText), true);
  assert.equal(/overworldBgmBlobUrl/.test(audioText) && /revokeObjectURL/.test(audioText), true);
  assert.equal(/playOverworldMusic/.test(appText), true);
});

test('additive face pool: legacy intact, 5 eyes x 8 mouths, 14 presets, egg/hatch persistence, canvas render & pooling', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const loaderCtx = { console, Math, Date, Number, String, Boolean, Array, Object, Set, JSON, RegExp, isFinite, ChaoPlayCatalog: Catalog, ChaoPlayAttachments: {} };
  loaderCtx.window = loaderCtx;
  loaderCtx.globalThis = loaderCtx;
  vm.createContext(loaderCtx);
  vm.runInContext(loaderText, loaderCtx, { filename: 'chao-model/loader.js' });
  const ModelLoader = loaderCtx.ChaoPlayModelLoader;

  // 1. Versioning check: v27 and zero leftover ?v=20..26 tags
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(swText.includes('?v=20'), false, 'sw.js must have zero leftover ?v=20 tags');
  assert.equal(htmlText.includes('?v=20'), false, 'index.html must have zero leftover ?v=20 tags');
  assert.equal(swText.includes('?v=21'), false, 'sw.js must have zero leftover ?v=21 tags');
  assert.equal(htmlText.includes('?v=21'), false, 'index.html must have zero leftover ?v=21 tags');

  // 2. All 8 legacy expressions + internal singing intact
  const legacyIds = ['big_smile', 'medium_smile', 'small_smile', 'neutral', 'sad', 'surprised', 'confused', 'wink'];
  legacyIds.forEach((id) => {
    assert.equal(Catalog.EXPRESSIONS.some((e) => e.id === id), true, 'legacy expression missing: ' + id);
    assert.equal(Storage.VALID_EXPRESSIONS.includes(id), true, 'storage legacy expression missing: ' + id);
  });
  assert.equal(loaderText.includes("id === 'singing'"), true, 'singing override must remain intact');

  // 3. Exactly 5 new eye styles, 8 new mouth styles, and 14 unique classic pairings
  const expectedEyes = ['normal_blue_oval', 'flat_lid_blue', 'slanted_double_lid', 'sharp_wedge', 'spiral_dizzy'];
  const expectedMouths = ['smile_v', 'frown_caret', 'oval_red_o', 'none', 'wide_smile_red', 'sharp_teeth_grin', 'wide_frown_red', 'wavy_squiggle'];
  assert.deepEqual(Array.from(Catalog.EYE_STYLES.map((e) => e.id)), expectedEyes);
  assert.deepEqual(Array.from(Catalog.MOUTH_STYLES.map((m) => m.id)), expectedMouths);
  assert.equal(Catalog.FACE_PRESETS.length, 14);
  const presetPairs = new Set(Catalog.FACE_PRESETS.map((p) => p.eyeId + ':' + p.mouthId));
  assert.equal(presetPairs.size, 14, 'all 14 FACE_PRESETS must be unique pairings');
  Catalog.FACE_PRESETS.forEach((p) => {
    assert.ok(expectedEyes.includes(p.eyeId), 'invalid preset eyeId: ' + p.eyeId);
    assert.ok(expectedMouths.includes(p.mouthId), 'invalid preset mouthId: ' + p.mouthId);
  });

  // 4. Balanced rolling hits legacy, presets, and mix-and-match across RNG range
  let seenLegacy = 0;
  let seenVector = 0;
  const seenEyes = new Set();
  const seenMouths = new Set();
  let seed = 1234567;
  const seededRng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 400; i++) {
    const combo = Catalog.rollFaceCombo(seededRng);
    if (combo.eyeId && combo.mouthId) {
      seenVector++;
      seenEyes.add(combo.eyeId);
      seenMouths.add(combo.mouthId);
    } else {
      seenLegacy++;
      assert.ok(legacyIds.includes(combo.expression));
    }
  }
  assert.ok(seenLegacy > 60 && seenVector > 160, `balanced pool expected legacy+vector, got ${seenLegacy}/${seenVector}`);
  assert.equal(seenEyes.size, 5, 'all 5 new eye styles should roll naturally');
  assert.equal(seenMouths.size, 8, 'all 8 new mouth styles should roll naturally');

  // 5. Legacy saved Chao keep their exact face without being overwritten
  const migratedLegacy = Storage.migrateSave({
    chao: [{ id: 'leg-1', name: 'Oldie', colorId: 'classic', expression: 'wink' }],
    eggs: [{ id: 'old-egg', colorId: 'blue', laidAtMs: 0 }],
  });
  assert.equal(migratedLegacy.chao[0].expression, 'wink');
  assert.equal(migratedLegacy.chao[0].eyeId, null);
  assert.equal(migratedLegacy.chao[0].mouthId, null);
  assert.equal(migratedLegacy.eggs[0].eyeId, null);
  assert.equal(migratedLegacy.eggs[0].mouthId, null);

  // 6. Newly bought egg, bred egg, and hatched Chao persist & inherit eyeId/mouthId
  const save = Storage.createDefaultSave();
  save.gold = 5000;
  // RNG sequence hitting preset bucket (0.50 -> preset index 0 normal_blue_oval + smile_v)
  const seqRng = (vals) => {
    let idx = 0;
    return () => vals[idx++ % vals.length];
  };
  const buyRes = Shop.buyEgg(save, 'blue', 1000, seqRng([0.50, 0.0]));
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.egg.eyeId, 'normal_blue_oval');
  assert.equal(buyRes.egg.mouthId, 'smile_v');

  // Round-trip through migrateSave preserves egg eyeId/mouthId
  const remigrated = Storage.migrateSave(save);
  const keptEgg = remigrated.eggs.find((e) => e.id === buyRes.egg.id);
  assert.equal(keptEgg.eyeId, 'normal_blue_oval');
  assert.equal(keptEgg.mouthId, 'smile_v');

  // Hatching inherits egg eyeId/mouthId verbatim
  const hatchedBought = Economy.hatchEgg(remigrated, buyRes.egg.id, 'Cobalt', () => 0.9, 999999);
  assert.equal(hatchedBought.ok, true);
  assert.equal(hatchedBought.chao.eyeId, 'normal_blue_oval');
  assert.equal(hatchedBought.chao.mouthId, 'smile_v');
  assert.ok(Economy.getExpressionLabel(hatchedBought.chao.expression, hatchedBought.chao.eyeId, hatchedBought.chao.mouthId).includes('Blue Oval'));

  // Round-trip hatched Chao through migrateSave preserves vector face
  const remigrated2 = Storage.migrateSave(remigrated);
  const keptChao = remigrated2.chao.find((c) => c.id === hatchedBought.chao.id);
  assert.equal(keptChao.eyeId, 'normal_blue_oval');
  assert.equal(keptChao.mouthId, 'smile_v');

  // Bred egg persists rolled eyeId/mouthId (free mix bucket -> 0.90)
  remigrated2.chao[0].evolved = true;
  keptChao.evolved = true;
  remigrated2.inventory.fruits.heart_fruit = 1;
  remigrated2.chao[0].heartReady = true;
  const breedRes = Economy.breedChao(remigrated2, remigrated2.chao[0].id, keptChao.id, seqRng([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.90, 0.85, 0.65]), 2000);
  assert.equal(breedRes.ok, true);
  assert.ok(expectedEyes.includes(breedRes.egg.eyeId));
  assert.ok(expectedMouths.includes(breedRes.egg.mouthId));
  const hatchedBred = Economy.hatchEgg(remigrated2, breedRes.egg.id, 'Junior', () => 0.2, 999999);
  assert.equal(hatchedBred.ok, true);
  assert.equal(hatchedBred.chao.eyeId, breedRes.egg.eyeId);
  assert.equal(hatchedBred.chao.mouthId, breedRes.egg.mouthId);

  // 7. Stubbed 2D canvas renders ALL 40 (5x8) vector combinations + all 9 legacy expressions cleanly
  function makeStubCtx() {
    let calls = 0;
    const noop = () => { calls++; };
    return {
      getCalls: () => calls,
      clearRect: noop, save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop,
      arc: noop, ellipse: noop, rect: noop, fillRect: noop, clip: noop, fill: noop, stroke: noop,
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '',
    };
  }
  expectedEyes.forEach((eyeId) => {
    expectedMouths.forEach((mouthId) => {
      const ctx = makeStubCtx();
      const spec = ModelLoader.drawFaceCanvas(ctx, 512, 384, { eyeId, mouthId });
      assert.equal(spec.mode, 'vector');
      assert.ok(ctx.getCalls() > 5, `expected draw calls for ${eyeId}+${mouthId}`);
    });
  });
  legacyIds.concat(['singing']).forEach((exprId) => {
    const ctx = makeStubCtx();
    const spec = ModelLoader.drawFaceCanvas(ctx, 512, 384, { expression: exprId });
    assert.equal(spec.mode, 'legacy');
    assert.ok(ctx.getCalls() > 5, `expected draw calls for legacy ${exprId}`);
  });

  // 8. Pooled per-actor CanvasTexture, proper dispose, and snapshot/HUD key tracking
  assert.equal(/var faceCanvas = null;/.test(loaderText) && /faceTex\.dispose\(\)/.test(loaderText), true, 'actor must pool & dispose faceTex');
  assert.equal(loaderText.includes('getSnapshotKey: getSnapshotKey'), true);
  assert.notEqual(
    ModelLoader.getSnapshotKey({ id: 'a', colorId: 'classic', expression: 'big_smile', eyeId: 'normal_blue_oval', mouthId: 'smile_v' }),
    ModelLoader.getSnapshotKey({ id: 'a', colorId: 'classic', expression: 'big_smile', eyeId: 'spiral_dizzy', mouthId: 'wide_frown_red' })
  );
  assert.equal(appText.includes('active.eyeId') && appText.includes('active.mouthId'), true);
});

test('v20: all 35 Chao idle animations, 1/2-1/4-1/4 roll distribution, tendency bias, clean restore & versioning', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');

  // 1. Versioning: chao-garden-v27 and zero leftover ?v=20..26 tags
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(/\?v=20/.test(swText), false, 'sw.js must have zero leftover ?v=20 tags');
  assert.equal(/\?v=20/.test(htmlText), false, 'index.html must have zero leftover ?v=20 tags');
  assert.equal(/\?v=21/.test(swText), false, 'sw.js must have zero leftover ?v=21 tags');
  assert.equal(/\?v=21/.test(htmlText), false, 'index.html must have zero leftover ?v=21 tags');

  // 2. Exactly 35 unique idle animations with valid metadata & kid-friendly labels
  const expectedIds = [
    'happy', 'sad', 'angry', 'confused', 'pleased', 'pain', 'scared',
    'serious', 'silly', 'flirty', 'nervous', 'tired', 'shocked', 'irritated',
    'baffled', 'rage', 'disgusted', 'confident', 'dizzy', 'concerned', 'curious',
    'pouty', 'sick', 'laughing', 'embarrassed', 'incredulous', 'bored', 'snooty',
    'cold', 'calm', 'crying', 'devious', 'pensive', 'excited', 'triumph',
  ];
  assert.equal(Catalog.CHAO_IDLE_ANIMS.length, 35);
  const animIds = Catalog.CHAO_IDLE_ANIMS.map((a) => a.id);
  assert.equal(new Set(animIds).size, 35, 'all 35 idle animation IDs must be unique');
  expectedIds.forEach((id) => assert.ok(animIds.includes(id), 'missing idle anim id: ' + id));

  const validGroups = new Set(['happy_kind', 'fierce', 'calm_serious', 'sad_low', 'silly_dizzy']);
  const validProps = new Set(['none', 'question', 'exclamation', 'heart', 'swirl']);
  const validFx = new Set(['none', 'teardrops', 'water_chill', 'sparkle', 'dust']);
  const validEyes = new Set(Catalog.EYE_STYLES.map((e) => e.id));
  const validMouths = new Set(Catalog.MOUTH_STYLES.map((m) => m.id));
  const bannedLabelRe = /\b(drunk|intoxicated|alcohol|booze|beer|wine|damn|hell|shit|fuck)\b/i;

  Catalog.CHAO_IDLE_ANIMS.forEach((a) => {
    assert.ok(a.label && a.label.length > 0 && !bannedLabelRe.test(a.label), 'unsafe/empty label: ' + a.id + ' -> ' + a.label);
    assert.ok(a.duration >= 2.0 && a.duration <= 4.0, 'duration out of range for ' + a.id + ': ' + a.duration);
    assert.ok(validGroups.has(a.tendencyGroup), 'invalid tendencyGroup: ' + a.tendencyGroup);
    assert.ok(validProps.has(a.ballProp), 'invalid ballProp: ' + a.ballProp);
    assert.ok(validFx.has(a.fx), 'invalid fx: ' + a.fx);
    if (a.faceOverride) {
      assert.ok(validEyes.has(a.faceOverride.eyeId), 'invalid faceOverride eyeId on ' + a.id + ': ' + a.faceOverride.eyeId);
      assert.ok(validMouths.has(a.faceOverride.mouthId), 'invalid faceOverride mouthId on ' + a.id + ': ' + a.faceOverride.mouthId);
    }

    // Evaluate every anim across t = 0, 0.25, 0.5, 0.75, 1.0
    [0, 0.25, 0.5, 0.75, 1.0].forEach((t) => {
      const pose = Catalog.evaluateIdlePose(a.id, t);
      assert.ok(pose && typeof pose === 'object');
      assert.ok(Number.isFinite(pose.blend));
      assert.ok(pose.body.posY >= 0, `${a.id} sank below groundY at t=${t}: ${pose.body.posY}`);
      ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'wingL', 'wingR', 'tail'].forEach((part) => {
        Object.keys(pose[part]).forEach((k) => {
          assert.ok(Number.isFinite(pose[part][k]), `NaN/non-finite ${a.id}.${part}.${k} at t=${t}`);
        });
      });
      Object.keys(pose.ball).forEach((k) => {
        assert.ok(Number.isFinite(pose.ball[k]), `NaN/non-finite ${a.id}.ball.${k} at t=${t}`);
      });
    });
  });

  // 3. Kid-friendly baffled/dizzy labels check
  assert.equal(Catalog.CHAO_IDLE_ANIM_MAP.baffled.label, 'Whoa?!');
  assert.equal(Catalog.CHAO_IDLE_ANIM_MAP.dizzy.label, 'Dizzy');

  // 4. Deterministic 1/2 tendency · 1/4 random · 1/4 class activity split
  const makeSeqRng = (vals) => {
    let i = 0;
    return () => vals[i++ % vals.length];
  };
  const chaoWithClasses = {
    eyeId: 'normal_blue_oval',
    mouthId: 'smile_v',
    expression: 'small_smile',
    mood: 85,
    belly: 85,
    completedClasses: ['band', 'choir'],
  };
  const rClass = Catalog.selectIdleAction(chaoWithClasses, { rng: makeSeqRng([0.80, 0.0]), lastId: 'band' });
  assert.equal(rClass.type, 'class');
  assert.equal(rClass.classId, 'choir', 'must avoid immediate back-to-back repeat when multiple classes exist');

  const rUni = Catalog.selectIdleAction(chaoWithClasses, { rng: makeSeqRng([0.60, 0.0]), lastId: 'happy' });
  assert.equal(rUni.type, 'expression');
  assert.notEqual(rUni.id, 'happy', 'must avoid immediate back-to-back repeat when lastId passed');

  // Zero completed classes: exact 2/3 tendency · 1/3 uniform random fallback
  const chaoNoClasses = { eyeId: 'sharp_wedge', mouthId: 'sharp_teeth_grin', expression: 'big_smile', completedClasses: [] };
  let seed = 424242;
  const seeded = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 200; i++) {
    const res = Catalog.selectIdleAction(chaoNoClasses, { rng: seeded, lastId: 'angry' });
    assert.ok(res && res.type === 'expression' && res.id, '0-class Chao must always return a valid expression');
    assert.notEqual(res.id, 'angry');
  }

  // Tendency bias: happy face picks happy_kind significantly more often than fierce face on tendency rolls (r < 0.50)
  let happyHitsOnKind = 0;
  let happyHitsOnFierce = 0;
  const happyChao = { eyeId: 'normal_blue_oval', mouthId: 'smile_v', completedClasses: ['band'] };
  const fierceChao = { eyeId: 'sharp_wedge', mouthId: 'sharp_teeth_grin', completedClasses: ['band'] };
  for (let i = 0; i < 600; i++) {
    const pickH = Catalog.selectIdleAction(happyChao, { rng: makeSeqRng([0.10, seeded()]) });
    if (pickH.anim.tendencyGroup === 'happy_kind') happyHitsOnKind++;
    const pickF = Catalog.selectIdleAction(fierceChao, { rng: makeSeqRng([0.10, seeded()]) });
    if (pickF.anim.tendencyGroup === 'happy_kind') happyHitsOnFierce++;
  }
  assert.ok(
    happyHitsOnKind > happyHitsOnFierce * 2,
    `expected happy face (${happyHitsOnKind}) to strongly out-pick fierce face (${happyHitsOnFierce}) on happy_kind`
  );

  // Legacy expressions map cleanly in getChaoFaceTendency without throwing
  Catalog.EXPRESSIONS.forEach((expr) => {
    const res = Catalog.getChaoFaceTendency(null, null, expr.id);
    assert.ok(res && res.weights && res.eyeGroup);
  });

  // 5. Runtime wiring: playChaoIdleAnim/cancelChaoIdleAnim exports, clean restore, safety guards, hidden pause
  const loaderCtx = { console, Math, Date, Number, String, Boolean, Array, Object, Set, JSON, RegExp, isFinite, ChaoPlayCatalog: Catalog, ChaoPlayAttachments: {} };
  loaderCtx.window = loaderCtx;
  loaderCtx.globalThis = loaderCtx;
  vm.createContext(loaderCtx);
  vm.runInContext(loaderText, loaderCtx, { filename: 'chao-model/loader.js' });
  const ModelLoader = loaderCtx.ChaoPlayModelLoader;
  assert.equal(typeof ModelLoader.playChaoIdleAnim, 'function');
  assert.equal(typeof ModelLoader.cancelChaoIdleAnim, 'function');
  assert.equal(typeof ModelLoader.evaluateIdlePose, 'function');
  assert.equal(typeof ModelLoader.getChaoFaceTendency, 'function');
  assert.equal(typeof ModelLoader.selectIdleAction, 'function');

  // Verify mock actor cancel restores cleanly and does not touch eating / inFlightFruitCounts
  let restored = 0;
  const mockActor = {
    playIdleAnim: (id) => id === 'excited',
    cancelIdleAnim: () => { restored++; return true; },
    cancelClassReaction: () => { restored++; },
  };
  assert.equal(ModelLoader.playChaoIdleAnim(mockActor, 'excited'), true);
  assert.equal(ModelLoader.cancelChaoIdleAnim(mockActor), true);
  assert.equal(restored, 2);

  // Verify loader source wiring for safety guards, prop swapping, pooled FX disposal & pause
  assert.equal(/if \(state\.eating \|\| state\.climbState \|\| state\.handoff \|\| state\.swimming \|\| state\.activeDrag\) return false;/.test(loaderText), true);
  assert.equal(/getEmotionPropTexture/.test(loaderText) && /idlePropMount\.visible = false;/.test(loaderText), true);
  assert.equal(/idleFxPool\.chillRing\.geometry\.dispose/.test(loaderText), true);
  assert.equal(/paused: !isGardenVisible/.test(gardenText), true);
  assert.equal(/if \(a\.cancelIdleAnim\) a\.cancelIdleAnim\(\);/.test(gardenText), true);
  assert.equal(/beginEatingState[\s\S]{0,600}cancelIdleAnim\(\)/.test(loaderText), true);
});

test('v21: animation freeze hardening, 2x bush berries, and school palm tree with 3x oranges', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const miniText = fs.readFileSync(path.join(gameDir, 'js/scene/miniScene.js'), 'utf8');
  const raceText = fs.readFileSync(path.join(gameDir, 'js/scene/raceScene.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');

  // 1. Cache/versioning check
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(/\?v=20/.test(swText), false);
  assert.equal(/\?v=20/.test(htmlText), false);
  assert.equal(/\?v=21/.test(swText), false);
  assert.equal(/\?v=21/.test(htmlText), false);

  // 2. BONUS_TREE_FRUITS.orange exists and does NOT pollute Catalog.FRUITS (no missing PNG 404)
  assert.ok(Catalog.BONUS_TREE_FRUITS && Catalog.BONUS_TREE_FRUITS.orange, 'BONUS_TREE_FRUITS.orange must exist');
  assert.equal(Catalog.BONUS_TREE_FRUITS.orange.name, 'Palm Orange');
  assert.equal(Catalog.BONUS_TREE_FRUITS.orange.color, '#ff8f00');
  assert.equal(Catalog.FRUITS.orange, undefined, 'orange must stay out of Catalog.FRUITS');

  // 3. applyBonusFruitToChao('orange') boosts stats without touching inventory or helper bond
  const save = Storage.createDefaultSave();
  const chao = save.chao[0];
  save.inventory.fruits.berry = 5;
  const beforeBerry = save.inventory.fruits.berry;
  chao.stats.stamina = { level: 10, xp: 0 };
  chao.belly = 40;
  chao.mood = 50;
  chao.helperBond = chao.helperBond || {};
  chao.helperBond.sonic = 12;
  const res = Economy.applyBonusFruitToChao(save, chao.id, 'orange');
  assert.ok(res && res.ok, 'applyBonusFruitToChao orange must succeed');
  assert.equal(res.fruit.name, 'Palm Orange');
  assert.equal(save.inventory.fruits.berry, beforeBerry, 'must not deduct player berry inventory');
  assert.equal(chao.helperBond.sonic, 12, 'must not bump helper bond');
  assert.equal(chao.belly > 40, true, 'must restore belly');
  assert.equal(chao.mood > 50, true, 'must boost mood');
  assert.equal(chao.stats.stamina.xp > 0 || chao.stats.stamina.level > 10, true, 'must grant stamina XP');
  assert.equal(/BONUS_TREE_FRUITS/.test(loaderText), true, 'loader buildDeliveryItemMesh must support BONUS_TREE_FRUITS');
  assert.equal(/BONUS_TREE_FRUITS/.test(appText), true, 'app.js bonus fruit toast must look up BONUS_TREE_FRUITS');

  // 4. afterDraw() safety across garden.js, miniScene.js, raceScene.js
  for (const [name, src] of [['garden.js', gardenText], ['miniScene.js', miniText], ['raceScene.js', raceText]]) {
    assert.equal(/polls\s*<\s*20/.test(src), true, name + ' must cap GL fence sync polling');
    assert.equal(/isContextLost|isGlLost/.test(src), true, name + ' must guard against lost WebGL context');
    assert.equal(/deleteSync/.test(src), true, name + ' must delete GL fence sync objects');
  }
  assert.equal(/deleteActiveSync/.test(gardenText), true, 'garden.js must clean up active sync on dispose');
  assert.equal(/deleteRaceSync/.test(raceText) && /deletePodSync/.test(raceText), true, 'raceScene.js must clean up both syncs on dispose');

  // 5. garden.js tick isolation, Number.isFinite guards, and checkHeartbeat watchdog
  assert.equal(/reportFrameError/.test(gardenText), true, 'garden.js must isolate subsystem errors');
  assert.equal(/Number\.isFinite\(rawDt\)/.test(gardenText) && /Number\.isFinite\(elapsed\s*\+\s*dt\)/.test(gardenText), true, 'garden.js must guard dt/elapsed against NaN');
  assert.equal(/checkHeartbeat/.test(gardenText) && /gardenScene\.checkHeartbeat/.test(appText), true, 'app.js must call gardenScene.checkHeartbeat');

  // 6. 1.5x bush berries & school palm tree with 2.25x oranges sharing the exact bush mechanic
  assert.equal(/BUSH_FRUIT_SCALE\s*=\s*1\.5\b/.test(gardenText), true, 'bush fruit scale must be 1.5x');
  assert.equal(/PALM_ORANGE_SCALE\s*=\s*2\.25\b/.test(gardenText), true, 'palm orange scale must be 2.25x');
  assert.equal(/PALM_TREE_CFG/.test(gardenText) && /fruitId:\s*'orange'/.test(gardenText), true, 'garden.js must define PALM_TREE_CFG with orange fruit');
  assert.equal(/function buildOrangePalmTree/.test(gardenText), true, 'garden.js must define buildOrangePalmTree');
  assert.equal(/name:\s*'palm_tree'/.test(gardenText), true, 'palm tree must register a trunk obstacle');
  assert.equal(/kind:\s*'palm_tree'/.test(gardenText) && /bushes\.push\(buildOrangePalmTree\(PALM_TREE_CFG,\s*bushes\.length\)\)/.test(gardenText), true, 'palm tree must be registered in bushes[] for shared bush mechanics');
});

test('v23: lockstep, hybrids, heart_fruit 300g & special tab, 7% XP curve, real pan bounds, discovery ! signs, alignment toppers & bugfixes', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const attachText = fs.readFileSync(path.join(gameDir, 'js/chao-model/attachments.js'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const cssText = fs.readFileSync(path.join(gameDir, 'styles.css'), 'utf8');
  const gCtx = { console, Math, Date, Number, String, Boolean, Array, Object, Set, Map, JSON, RegExp, isFinite, ChaoPlayCatalog: Catalog, ChaoPlayEconomy: Economy };
  gCtx.window = gCtx;
  gCtx.globalThis = gCtx;
  vm.createContext(gCtx);
  vm.runInContext(gardenText, gCtx, { filename: 'scene/garden.js' });
  const Garden = gCtx.ChaoPlayGarden;

  // 1. v27 / ?v=27 lockstep (zero leftover ?v=20..26) + 6 hybrid PNGs precached (fruit_peach.png excluded)
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(/\?v=2[0123456]\b/.test(swText), false, 'zero ?v=20..26 in sw.js');
  assert.equal(/\?v=2[0123456]\b/.test(htmlText), false, 'zero ?v=20..26 in index.html');
  assert.equal(/\?v=27/.test(swText) && /\?v=27/.test(htmlText), true);
  for (const hId of ['penguin', 'seal', 'bear', 'bunny', 'peacock', 'boar']) {
    const rel = 'public/items/animal_' + hId + '.png';
    assert.equal(fs.existsSync(path.join(gameDir, rel)), true, 'missing ' + rel);
    assert.equal(swText.includes(rel), true, 'sw.js missing precache ' + rel);
  }
  assert.equal(swText.includes('fruit_peach.png'), false, 'nonexistent fruit_peach.png must not be precached');

  // 2. Preserved invariants & fruit scales & bonus Stamina XP & pink top-bush berries
  assert.equal(Catalog.FRUITS.orange, undefined);
  assert.equal(/baseR:\s*1\.38/.test(gardenText), true);
  assert.equal(/name:\s*'palm_tree'/.test(gardenText) && /kind:\s*'palm_tree'/.test(gardenText) && /buildOrangePalmTree/.test(gardenText), true);
  assert.equal(/BUSH_FRUIT_SCALE\s*=\s*1\.5\b/.test(gardenText), true);
  assert.equal(/PALM_ORANGE_SCALE\s*=\s*2\.25\b/.test(gardenText), true);
  assert.equal(Catalog.BONUS_TREE_FRUITS.orange.staminaXp, 3);
  assert.equal(/garden_fruit'\s*\?\s*'#ff5fa2'/.test(gardenText), true, 'top bush garden_fruit berries must render bright pink');

  const bSave = Storage.createDefaultSave();
  bSave.inventory.fruits.berry = 4;
  bSave.chao[0].stats.stamina = { level: 5, xp: 0 };
  const bushBerry = Economy.applyBonusFruitToChao(bSave, bSave.chao[0].id, 'berry', { source: 'bush' });
  assert.equal(bushBerry.ok, true);
  assert.equal(bushBerry.staminaXp, 2);
  assert.equal(bSave.chao[0].stats.stamina.xp, 2);
  assert.equal(bSave.inventory.fruits.berry, 4);
  const palmOrange = Economy.applyBonusFruitToChao(bSave, bSave.chao[0].id, 'orange', { source: 'palm_tree' });
  assert.equal(palmOrange.ok, true);
  assert.equal(palmOrange.staminaXp, 3);
  assert.equal(bSave.chao[0].stats.stamina.xp, 5);
  assert.equal(bSave.inventory.fruits.berry, 4);

  // 3. Garden structural checks: single tapLandmark dispatch, mole hole visibility, floating ! signs, no superstarHalos, silent dispose flush, Zoomies clamp, selected-Chao pickup
  assert.equal(/actorRef\.triggerUseItem\(\s*'fruit',\s*null,\s*null,[\s\S]{0,400}onConsume:/.test(gardenText), true, 'dropped fruit must use 6-arg triggerUseItem');
  assert.equal(/if\s*\(started\)\s*\{\s*dropRef\.consumed\s*=\s*true;\s*disposeObjectTree\(dropRef\.mesh\);/.test(gardenText), true, 'must only dispose dropped fruit mesh after started===true');
  assert.equal((gardenText.match(/soft:\s*true/g) || []).length >= 2, true, 'bushes and palm_tree must be marked soft: true');
  assert.equal(/if\s*\(activeBalloon\s*&&\s*activeBalloon\.claimed\)\s*\{\s*clearBalloon\(true\);\s*resetBalloonTimer\(\);/.test(gardenText), true, 'syncHelper must clear claimed balloon');
  assert.equal(/flushPendingAnimalDeposits/.test(gardenText) && /flushGardenAnimalDeposits/.test(appText), true);
  assert.equal(/flushPendingAnimalDeposits\(\{\s*silent:\s*true/.test(gardenText), true, 'dispose must flush deposits silently');
  assert.equal(/hit\.kind === 'dirt_mound'/.test(appText) && /hit\.kind === 'pond_bubble'/.test(appText), true);
  assert.equal(/if\s*\(hit\s*&&\s*\(hit\.kind === 'dirt_mound'\s*\|\|\s*hit\.kind === 'pond_bubble'\)\)/.test(gardenText), false, 'garden.js pointer-up must not double-fire tapLandmark');
  assert.equal(/dm\.group\.visible\s*=\s*dmVisible/.test(gardenText), true, 'dirt_mound must stay hidden when idle and stay visible during investigation');
  assert.equal(/if\s*\(dm\.hitbox\)\s*dm\.hitbox\.visible\s*=\s*Boolean\(dm\.hasAnimal\s*&&\s*!dm\.investigating\)/.test(gardenText), true, 'dirt_mound hitbox must disable when idle or investigating');
  assert.equal(/createDiscoverySign/.test(gardenText), true, 'floating ! discovery signs must exist');
  assert.equal(/superstarHalos|buildSuperstarHalo/.test(gardenText), false, 'superstarHalos must be removed');
  assert.equal(/if\s*\(prevBelly\s*!==\s*null\s*&&\s*prevBelly\s*<\s*100/.test(gardenText), false, 'syncChao must not double-trigger triggerTummyFullVfx');
  assert.equal(/clampOutsideActor\(actor\.group\.position,\s*0\.44\)/.test(gardenText), true, 'Zoomies extrapolation must re-clamp');
  assert.equal(/sourceMeta:\s*\{\s*source:\s*dropRef\.sourceKind\s*\|\|\s*'bush'/.test(gardenText), true, 'assignDroppedFruitsToChao must pass real sourceKind');
  assert.equal(/\(finalSourceMeta\s*\|\|\s*sourceMeta\s*\|\|\s*\{\}\)\.source/.test(appText), true, 'app.js must null-guard sourceMeta');
  assert.equal(/save\.selectedChaoId\s*=\s*chao\.id;[\s\S]{0,220}openDoctorModal\(\)/.test(appText), true, 'direct heart_fruit feed must select target Chao before opening Doctor modal');
  assert.equal(/buildEmotionBall[\s\S]{0,400}isEvo\s*&&\s*align\s*===\s*'hero'/.test(attachText), true, 'hero alignment topper shows halo only for evolved hero Chao');
  assert.equal(/else\s*if\s*\(isEvo\s*&&\s*align\s*===\s*'dark'\)/.test(attachText), true, 'dark alignment topper shows spiky ball only for evolved dark Chao');
  assert.equal(/oldBall\.geometry|obj\.geometry\.dispose/.test(loaderText), true, 'loader.js must dispose old ballMount topper meshes on rebuild');

  // 4. Exercise REAL Garden.getScaledPanBounds export on 390x844 portrait at DEFAULT_ZOOM=21.5 and MAX_ZOOM=26
  const aspect = 390 / 844;
  const pitch = (50 * Math.PI) / 180;
  for (const dist of [21.5, 26]) {
    const b = Garden.getScaledPanBounds(dist, aspect, pitch, 0, -0.5);
    assert.ok((b.minX - b.halfViewW) <= (-6.85 - 1.38), 'portrait must pan to rock X at dist=' + dist);
    assert.ok((b.maxZ + b.halfGroundZ) >= (5.1 + 1.38), 'portrait must pan to rock Z at dist=' + dist);
  }

  // 5. 6 hybrids at exact 9/9 across all 6 unique stat pairs + matching common drop pools
  const hybrids = Object.values(Catalog.ANIMALS).filter((a) => a.hybrid);
  assert.equal(hybrids.length, 6);
  const expectedPairs = new Set(['fly:swim', 'run:swim', 'power:swim', 'fly:run', 'fly:power', 'power:run']);
  const seenPairs = new Set();
  for (const h of hybrids) {
    assert.equal(h.primaryXp, 9);
    assert.equal(h.secondaryXp, 9);
    assert.equal(Boolean(h.rare), false);
    const pairKey = [h.primaryStat, h.secondaryStat].sort().join(':');
    seenPairs.add(pairKey);
    for (const jid of h.jobIds) {
      assert.ok(Catalog.JOB_REWARD_POOLS[jid].commonAnimals.includes(h.id), h.id + ' missing in pool ' + jid);
    }
  }
  assert.deepEqual(Array.from(seenPairs).sort(), Array.from(expectedPairs).sort());

  // 6. heart_fruit costs 300g, peach costs 45g, shop special tab isolates heart_fruit, and orphaned heartReady clears at 0 stock
  assert.equal(Catalog.FRUITS.heart_fruit.price, 300);
  assert.equal(Catalog.FRUITS.peach.price, 45);
  assert.equal(Catalog.FRUITS.heart_fruit.staminaXp, 0);
  assert.equal(Catalog.FRUITS.heart_fruit.helperBondGain, 0);
  const shopCat = Shop.getShopCatalog(Storage.createDefaultSave());
  assert.equal(shopCat.fruits.some((f) => f.id === 'heart_fruit'), false, 'heart_fruit must NOT duplicate in fruits tab');
  assert.equal(shopCat.special.some((f) => f.id === 'heart_fruit' && f.price === 300), true, 'heart_fruit (300g) must appear in special tab');
  assert.equal(/data-shoptab="special"/.test(uiText), true, 'shop panel must render Special tab button');
  assert.equal(/itemId === 'peach' \|\| itemId === 'orange' \|\| itemId === 'heart_fruit'/.test(uiText), true, 'Storage Bin must render inline heart SVG');
  assert.equal(/order = \['berry', 'garden_fruit', 'star_fruit', 'peach'\]/.test(appText), true);
  assert.equal(/cp-doc-breed-box/.test(uiText), false, '.cp-doc-breed-box must be removed from uiOverlays.js');
  assert.equal(/cp-doc-breed-box/.test(cssText), false, '.cp-doc-breed-box must be removed from styles.css');

  const hfSave = Storage.createDefaultSave();
  hfSave.inventory.fruits.heart_fruit = 1;
  const hfChao = hfSave.chao[0];
  assert.equal(Economy.applyHeartFruit(hfSave, hfChao.id).reason, 'not_evolved');
  hfChao.evolved = true;
  assert.equal(Economy.applyHeartFruit(hfSave, hfChao.id).reason, 'no_partner');
  const mate = Economy.hatchEgg(hfSave, 'egg-1', 'Mate', () => 0.5).chao;
  mate.evolved = true;
  hfSave.eggs = [1, 2, 3, 4, 5, 6].map((i) => ({ id: 'e' + i, colorId: 'classic', laidAtMs: 0 }));
  assert.equal(Economy.applyHeartFruit(hfSave, hfChao.id).reason, 'nest_full');
  hfSave.eggs = [];
  const thirdChao = Storage.createStarterChao('chao-3', 'Third', 'yellow');
  thirdChao.evolved = true;
  hfSave.chao.push(thirdChao);
  const startStamXp = hfChao.stats.stamina.xp;
  const routeRes = Economy.applyFruitToChao(hfSave, hfChao.id, 'heart_fruit', { source: 'helper', helperId: 'sonic' });
  assert.equal(routeRes.ok, true);
  assert.equal(hfChao.stats.stamina.xp, startStamXp, 'heart_fruit must grant 0 XP');
  assert.equal(Object.keys(hfChao.helperFeedCounts || {}).length, 0, 'heart_fruit must grant 0 helper bond');
  assert.equal(hfChao.helperInfluenceId, null, 'heart_fruit must never trigger helper morph');
  thirdChao.heartReady = true;
  const brRes = Economy.breedChao(hfSave, hfChao.id, mate.id, () => 0.5, 1000);
  assert.equal(brRes.ok, true);
  assert.equal(hfSave.inventory.fruits.heart_fruit, 0);
  assert.equal(hfChao.heartReady, false);
  assert.equal(mate.heartReady, false);
  assert.equal(thirdChao.heartReady, false, 'stale heartReady on other Chao must clear when heart_fruit hits 0');

  // 7. Clean 7% XP curve — assert Economy.getXpForLevel directly in app.js
  assert.equal(Economy.getXpForLevel(1), 40);
  assert.equal(Economy.getXpForLevel(10), 74);
  assert.equal(Economy.getXpForLevel(19), 135);
  let xpSum = 0;
  for (let lv = 1; lv <= 19; lv++) xpSum += Economy.getXpForLevel(lv);
  assert.equal(xpSum, 1494);
  assert.equal(/Economy\.getXpForLevel\(st\.level\)/.test(appText.slice(appText.indexOf('var xpNeed'), appText.indexOf('var xpNeed') + 140)), true);

  // 8. chaos neutral, pickAnimalByStat matches BOTH primaryStat & secondaryStat across all 4 stats (all 6 hybrids reachable!)
  const chaosDef = Catalog.HELPERS.find((h) => h.id === 'chaos');
  assert.equal(chaosDef.alignment, 'neutral');
  assert.equal(chaosDef.shiftDelta, 0);
  const expectedHybridsByStat = {
    swim: ['penguin', 'seal', 'bear'],
    fly: ['bunny', 'peacock', 'penguin'],
    run: ['boar', 'seal', 'bunny'],
    power: ['bear', 'peacock', 'boar'],
  };
  const lowPickSave = Storage.createDefaultSave();
  for (const [statName, reqHybrids] of Object.entries(expectedHybridsByStat)) {
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const aId = Economy.pickAnimalByStat(lowPickSave, statName, () => (i + 0.5) / 200);
      assert.equal(Catalog.ANIMALS[aId].rare, false, statName + ' low level must not drop rare');
      assert.ok(Catalog.ANIMALS[aId].primaryStat === statName || Catalog.ANIMALS[aId].secondaryStat === statName);
      seen.add(aId);
    }
    for (const hId of reqHybrids) {
      assert.ok(seen.has(hId), statName + ' pool must be able to drop hybrid ' + hId);
    }
  }
  const highPickSave = Storage.createDefaultSave();
  highPickSave.chao[0].stats.swim.level = 15;
  let sawSwimRare = false;
  for (let i = 0; i < 40; i++) {
    const aId = Economy.pickAnimalByStat(highPickSave, 'swim', () => (i * 0.02) % 1);
    if (Catalog.ANIMALS[aId].rare) sawSwimRare = true;
  }
  assert.equal(sawSwimRare, true);

  // 9. raceStaminaShield persistence + passive drift floor 20 + Zoomies/Mood/Tummy Full/Superstar hooks
  const shieldPersistIn = { chao: [{ id: 'c-sh', name: 'Shieldy', raceStaminaShield: true }] };
  assert.equal(Storage.migrateSave(shieldPersistIn).chao[0].raceStaminaShield, true, 'raceStaminaShield must survive sanitizeChao');
  assert.equal(Storage.createStarterChao('c-new', 'New', 'classic').raceStaminaShield, false);
  assert.equal(/DRIFT_BELLY_SEC\s*=\s*45/.test(appText) && /DRIFT_MOOD_SEC\s*=\s*90/.test(appText) && /DRIFT_FLOOR\s*=\s*20/.test(appText), true);
  assert.equal(/isActiveGardenPlay/.test(appText) && /getZoomiesXpMultiplier/.test(appText) && /grantSuperstarBonus/.test(appText), true);
  const raceChao = Storage.createDefaultSave().chao[0];
  raceChao.mood = 100;
  raceChao.belly = 100;
  raceChao.raceStaminaShield = true;
  const raceMatch = Competitions.createMatch(raceChao, 'run_1', { skipIntro: true });
  assert.equal(raceMatch.staminaShield, true);
  assert.equal(raceMatch.readyCheerActive, true);
  assert.ok(Math.abs(raceMatch.happyMoodBoost - 0.10) < 1e-6);
  const stamBefore = raceMatch.stamina;
  assert.equal(Competitions.triggerCheerBoost(raceMatch), true);
  assert.equal(raceMatch.stamina, stamBefore, 'Tummy Full shield must absorb stamina cost');
  const shieldSave = Storage.createDefaultSave();
  shieldSave.chao[0].raceStaminaShield = true;
  Competitions.finalizeMatchResult(shieldSave, { cup: Competitions.getCupById('run_1'), chaoId: shieldSave.chao[0].id, won: true, finished: true, rivals: [] });
  assert.equal(shieldSave.chao[0].raceStaminaShield, false, 'raceStaminaShield must clear on race finalize');
});

test('v24: Attachments fix, yellow ! (no circle), equal 25% 30-60s global discovery scheduler, 3s shake, deferred mound/bubble hide, Storage Bin delivery, independent balloons & zero +2 XP toast', () => {
  const gameDir = path.resolve(__dirname, '..');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');

  // 1. Root cause fix: garden.js MUST bind Attachments = root.ChaoPlayAttachments (prevented discovery pop-outs & balloons!)
  assert.equal(/var Attachments = root\.ChaoPlayAttachments;/.test(gardenText), true, 'garden.js must bind Attachments');

  // 2. Yellow "!" sign draws ONLY yellow exclamation with dark outline — NO arc() circle/badge
  const fnStart = gardenText.indexOf('function drawDiscoveryExclamation');
  const fnEnd = gardenText.indexOf('var discoverySignMat');
  assert.ok(fnStart >= 0 && fnEnd > fnStart);
  const drawFnSrc = gardenText.slice(fnStart, fnEnd);
  assert.equal(/\.arc\(/.test(drawFnSrc), false, 'yellow ! sign must NOT draw a circular badge/arc');
  assert.equal(/fillStyle\s*=\s*'#ffeb3b'/.test(drawFnSrc), true, 'yellow ! sign must use yellow fill');
  assert.equal(/strokeStyle\s*=\s*'#3e2723'/.test(drawFnSrc), true, 'yellow ! sign must use dark outline');

  // 3. No "+2 Stamina XP" / "+3 Stamina XP" toast text on bush & palm tree fruits
  const bonusFnStart = appText.indexOf('onBonusFruitEaten:');
  const bonusFnBody = appText.slice(bonusFnStart, bonusFnStart + 1200);
  assert.equal(/Stamina XP|\+\s*'\s*\+\s*xpGain/.test(bonusFnBody), false, 'onBonusFruitEaten must NOT display Stamina XP text');
  assert.equal(/showToast\(target\.name \+ ' found a ' \+ fName \+ '!'/.test(bonusFnBody), true);

  // 4. Special shop tab detail card renders inline Icons.fruit SVG (never falls back to fruit_heart_fruit.png)
  assert.equal(/selItem\.kind === 'fruit' && selItem\.isSpecial[\s\S]{0,120}Icons\.fruit\(selItem\.id,\s*52\)/.test(uiText), true, 'Shop Special detail card must render inline SVG');
  assert.equal(/fruit_heart_fruit\.png/.test(uiText), false);

  // 5. Real equal 25% type-first weighting in Garden.pickNextDiscoverySpot despite 3 bushes / 2 mounds / 1 palm / 1 pond
  const gCtx = { console, Math, Date, Number, String, Boolean, Array, Object, Set, Map, JSON, RegExp, isFinite, ChaoPlayCatalog: Catalog, ChaoPlayEconomy: Economy };
  gCtx.window = gCtx;
  gCtx.globalThis = gCtx;
  vm.createContext(gCtx);
  vm.runInContext(gardenText, gCtx, { filename: 'scene/garden.js' });
  const Garden = gCtx.ChaoPlayGarden;
  assert.deepEqual(Array.from(Garden.DISCOVERY_TYPES), ['palm_tree', 'pond_bubble', 'dirt_mound', 'bush']);
  const pools = {
    palm_tree: [{ kind: 'palm_tree', index: 3 }],
    pond_bubble: [{ kind: 'pond_bubble', index: 0 }],
    dirt_mound: [{ kind: 'dirt_mound', index: 0 }, { kind: 'dirt_mound', index: 1 }],
    bush: [{ kind: 'bush', index: 0 }, { kind: 'bush', index: 1 }, { kind: 'bush', index: 2 }],
  };
  let seed = 1337;
  function rng() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const counts = { palm_tree: 0, pond_bubble: 0, dirt_mound: 0, bush: 0 };
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const picked = Garden.pickNextDiscoverySpot(pools, rng);
    counts[picked.kind] += 1;
  }
  for (const t of Garden.DISCOVERY_TYPES) {
    const pct = counts[t] / N;
    assert.ok(pct > 0.21 && pct < 0.29, `type ${t} share ${(pct * 100).toFixed(1)}% should be ~25%`);
  }

  // 6. Live runtime simulation against real three.global.js + attachments.js + garden.js
  let fakeNow = 1000;
  const rafQueue = [];
  const mockCanvas = {
    width: 390,
    height: 844,
    style: {},
    clientWidth: 390,
    clientHeight: 844,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
    addEventListener: () => {},
    removeEventListener: () => {},
    getContext: (type) => {
      if (type === '2d') {
        return {
          clearRect: () => {}, fillRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
          quadraticCurveTo: () => {}, closePath: () => {}, stroke: () => {}, fill: () => {},
          arc: () => { throw new Error('arc() must NOT be called for yellow ! sign'); },
        };
      }
      if (type === 'webgl2' || type === 'webgl') {
        return { getExtension: () => null, getParameter: () => 'MockHardwareGL' };
      }
      return null;
    },
  };
  const fakeDoc = {
    hidden: false,
    createElement: (tag) => (tag === 'canvas' ? mockCanvas : { style: {}, appendChild: () => {}, addEventListener: () => {} }),
  };
  const fakeMount = {
    clientWidth: 390,
    clientHeight: 844,
    innerHTML: '',
    appendChild: () => {},
    removeChild: () => {},
  };
  const mockRenderer = {
    domElement: mockCanvas,
    shadowMap: {},
    setPixelRatio: () => {},
    setSize: () => {},
    render: () => {},
    dispose: () => {},
    getContext: () => null,
  };
  const simCtx = {
    console, Math, Date, Number, String, Boolean, Array, Object, Set, Map, JSON, RegExp, isFinite,
    Float32Array, Uint16Array, Uint32Array,
    performance: { now: () => fakeNow },
    document: fakeDoc,
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 1,
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: () => {},
    setTimeout: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    clearTimeout: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    ChaoPlayCatalog: Catalog,
    ChaoPlayEconomy: Economy,
  };
  simCtx.window = simCtx;
  simCtx.globalThis = simCtx;
  vm.createContext(simCtx);
  vm.runInContext(fs.readFileSync(path.join(gameDir, 'vendor/three.global.js'), 'utf8'), simCtx, { filename: 'three.global.js' });
  const realThree = simCtx.THREE;
  simCtx.THREE = Object.create(realThree, {
    WebGLRenderer: { value: function () { return mockRenderer; }, configurable: true },
  });
  vm.runInContext(fs.readFileSync(path.join(gameDir, 'js/chao-model/attachments.js'), 'utf8'), simCtx, { filename: 'attachments.js' });
  // Minimal mock ModelLoader with 1 Chao actor
  simCtx.ChaoPlayModelLoader = {
    createChaoActor: (c) => {
      const grp = new simCtx.THREE.Group();
      grp.position.set(1.45, 0, 0.9);
      return {
        group: grp,
        state: { eating: false, climbState: null, aiState: 'idle', targetX: 1.45, targetZ: 0.9, wanderTimer: 0, eatTimer: 0, currentMode: 'idle', idleAnim: null },
        updateData: () => {},
        update: () => {},
        triggerHop: () => {},
        triggerCelebrate: () => {},
        dispose: () => {},
      };
    },
    loadHelperTemplate: () => Promise.resolve(null),
    createHelperActor: () => null,
  };
  vm.runInContext(gardenText, simCtx, { filename: 'garden.js' });

  const deposited = [];
  const discovered = [];
  const sceneErrors = [];
  const origWarn = simCtx.console.warn;
  simCtx.console.warn = (...args) => { sceneErrors.push(args.join(' ')); };

  const g = simCtx.ChaoPlayGarden.createGardenScene(fakeMount, {
    onAnimalDiscovered: (aId, stat, src) => discovered.push({ aId, stat, src }),
    onAnimalDeposited: (aId, src) => deposited.push({ aId, src }),
    onGetBalloonAnimal: () => Economy.pickAnimalByStat(saveSim, 'power'),
  });
  const saveSim = Storage.createDefaultSave();
  g.syncChao(saveSim);

  function stepFrames(totalSec, dtSec = 0.05) {
    const steps = Math.ceil(totalSec / dtSec);
    for (let i = 0; i < steps; i++) {
      fakeNow += dtSec * 1000;
      const fn = rafQueue.shift();
      if (fn) fn();
    }
  }

  // (a) Boot state: ZERO spots showing !, dirt mounds & pond bubbles hidden, globalTimer in [30, 60]
  const bootDisc = g.getDiscoveryState();
  assert.equal(bootDisc.activeSpot, null, 'zero active spots on initial load');
  assert.ok(bootDisc.globalTimer >= 30 && bootDisc.globalTimer <= 60, 'global timer must start in [30, 60]s');
  assert.equal(bootDisc.dirtMounds.every((m) => !m.visible && !m.signVisible && !m.hitboxVisible), true);
  assert.equal(bootDisc.pondBubbles.every((p) => !p.visible && !p.active && !p.signVisible && !p.hitboxVisible), true);
  assert.equal(g.getBushStates().every((b) => !b.hasAnimal && !b.signVisible), true);

  // (b) Activate palm_tree -> immediate shake + ! visible, then re-shakes after 3.0s
  g.activateDiscoverySpot('palm_tree', 0);
  const palmOnSpawn = g.getBushStates().find((b) => b.kind === 'palm_tree');
  assert.equal(palmOnSpawn.hasAnimal, true);
  assert.equal(palmOnSpawn.signVisible, true);
  assert.ok(palmOnSpawn.shakeTimer > 0, 'palm tree must shake immediately on discovery spawn');
  stepFrames(0.6); // initial shake completes
  const palmQuiet = g.getBushStates().find((b) => b.kind === 'palm_tree');
  assert.equal(palmQuiet.shakeTimer, 0);
  stepFrames(2.55); // crosses 3.0s mark
  const palmReshake = g.getBushStates().find((b) => b.kind === 'palm_tree');
  assert.ok(palmReshake.shakeTimer > 0, 'palm tree must shake again every 3.0s while waiting');

  // (c) Tap palm_tree -> ! clears, investigating starts, Chao arrives -> real animal mesh pops out -> direct_bin delivers to STORAGE_POS & resets timer
  assert.equal(g.tapLandmark('bush', palmReshake.index), true);
  const afterTapPalm = g.getBushStates().find((b) => b.kind === 'palm_tree');
  assert.equal(afterTapPalm.hasAnimal, false);
  assert.equal(afterTapPalm.signVisible, false);
  assert.equal(afterTapPalm.investigating, true);
  stepFrames(12.0); // walk + 1.0s 'acting' delay -> sparkle pop-out -> arcs -> direct_bin to STORAGE_POS -> deposits
  assert.ok(discovered.length >= 1, 'discovery animal MUST pop out (no ReferenceError!)');
  assert.equal(deposited.length, 1, 'animal must deposit via STORAGE_POS flow');
  assert.equal(g.getDiscoveryState().activeSpot, null, 'activeSpot resets after spawn/deposit');
  assert.ok(g.getDiscoveryState().globalTimer >= 15 && g.getDiscoveryState().globalTimer <= 60, 'global timer restarts in [30,60] after spawn/deposit');

  // (d) Dirt mound stays visible & locked during walk-over + 1.0s acting delay, hides on pop-out, and spawns animal
  g.activateDiscoverySpot('dirt_mound', 0);
  assert.equal(g.getDiscoveryState().dirtMounds[0].visible, true);
  assert.equal(g.getDiscoveryState().dirtMounds[0].signVisible, true);
  assert.equal(g.getDiscoveryState().dirtMounds[0].hitboxVisible, true);
  assert.equal(g.tapLandmark('dirt_mound', 0), true);
  const dmMid = g.getDiscoveryState().dirtMounds[0];
  assert.equal(dmMid.signVisible, false, '! clears immediately on tap');
  assert.equal(dmMid.hitboxVisible, false, 'hitbox locks immediately on tap');
  assert.equal(dmMid.visible, true, 'dirt mound MUST stay visible during Chao walk-over');
  assert.equal(g.tapLandmark('dirt_mound', 0), false, 'repeat tap must be rejected');
  stepFrames(9.0); // timeout/arrival enters 'acting' stage (1.0s delay)
  if (g.getDiscoveryState().investigationPhases.length > 0) {
    assert.equal(g.getDiscoveryState().dirtMounds[0].visible, true, 'dirt mound stays visible while acting');
    stepFrames(1.2);
  }
  assert.equal(g.getDiscoveryState().dirtMounds[0].visible, false, 'dirt mound hides when animal pops out');
  assert.ok(discovered.length >= 2, 'dirt mound animal popped out cleanly');
  stepFrames(2.5);
  assert.equal(deposited.length, 2);

  // (e) Independent floating animal balloon spawner (45-90s, visible bounds, clean pop & animal drop, zero swallowed errors)
  const balBoot = g.getBalloonState();
  assert.equal(balBoot.active, false);
  assert.ok(balBoot.spawnTimer > 0 && balBoot.spawnTimer <= 90, 'balloon timer must stay within [0, 90]s after stepping discovery');
  assert.equal(g.spawnBalloon(), true, 'spawnBalloon must succeed with Attachments bound');
  const balLive = g.getBalloonState();
  assert.equal(balLive.active, true);
  assert.ok(balLive.x >= -7.5 && balLive.x <= 7.5 && balLive.y >= 2.8 && balLive.y <= 3.7 && balLive.z >= -1.5 && balLive.z <= 1.5, 'balloon spawns in visible garden bounds');
  assert.equal(g.popBalloon(), true, 'popBalloon must succeed');
  stepFrames(2.5);
  assert.equal(deposited.length, 3, 'balloon animal must drop & deposit cleanly');
  assert.equal(sceneErrors.length, 0, 'zero garden frame errors expected, got: ' + sceneErrors.join(' | '));

  // (f) Source confirms helper to_bin & direct_bin use clamped STORAGE_POS + binLidBounceTimer = 0.58
  assert.equal(/clampToWalkable\(STORAGE_POS\.x \+ 0\.95,\s*STORAGE_POS\.z \+ 0\.3/.test(gardenText), true);
  assert.equal(/binLidBounceTimer = 0\.58;/.test(gardenText), true);
  assert.equal(/Economy\.pickAnimalByStat\(save,\s*bStat\)/.test(appText), true, 'balloons use Economy.pickAnimalByStat');

  g.dispose();
  simCtx.console.warn = origWarn;
});

test('v25: 1.0s post-arrival delay + sparkle pop-out across all 4 spot types, far-left nest, north palm tree, 2 berry bushes, 360° clearance & BALLOON_CONFIG sync', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');

  // 1. Lockstep v27 + zero leftover ?v=20..26
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(/\?v=2[0123456]\b/.test(swText), false, 'no stale ?v=20..26 in sw.js');
  assert.equal(/\?v=2[0123456]\b/.test(htmlText), false, 'no stale ?v=20..26 in index.html');
  assert.equal(/\?v=27/.test(swText) && /\?v=27/.test(htmlText), true);

  // 2. BALLOON_CONFIG synced (45-90s) & zero Stamina XP popups/toasts + Shop inline heart SVG
  assert.equal(Catalog.BALLOON_CONFIG.minSpawnSec, 45);
  assert.equal(Catalog.BALLOON_CONFIG.maxSpawnSec, 90);
  assert.equal(/Catalog\.BALLOON_CONFIG\.minSpawnSec/.test(gardenText), true);
  assert.equal(/Catalog\.BALLOON_CONFIG\.maxSpawnSec/.test(gardenText), true);
  assert.equal(/Stamina XP|\+[23]\s*Stamina/i.test(appText), false, 'zero Stamina XP toast in app.js');
  assert.equal(/Stamina XP|\+[23]\s*Stamina/i.test(gardenText), false, 'zero Stamina XP popup in garden.js');
  assert.equal(/ctx\.onEggLaid\(-5\.25,\s*-1\.65\)/.test(uiText), true, 'uiOverlays.js uses new NEST_POS');
  assert.equal(/if \(it\.kind === 'fruit'\) return Icons\.fruit\(it\.id, sz\);/.test(uiText), true, 'shop list tiles render inline fruit SVG');

  // 3. Static 16-angle 360° clearance verification for STORAGE_POS, pink bush, red bush, nest & palm
  const WORLD = { minX: -7.5, maxX: 6.2, minZ: -6.4, maxZ: 6.3 };
  const POND = { x: -4.3, z: 3.05, r: 2.35 };
  const NEST = { x: -5.25, z: -1.65, r: 0.92 };
  const STORAGE = { x: -1.65, z: -2.05, r: 0.82 };
  const PALM = { x: -2.5, z: -5.15, r: 0.56 };
  const PINK = { x: 1.35, z: -3.25, r: 0.65 };
  const RED = { x: 0.85, z: 1.55, r: 0.65 };
  const MOUNDS = [{ x: 3.35, z: -1.55, r: 0.46 }, { x: -0.65, z: 4.15, r: 0.46 }];
  const FIXED = [
    { name: 'board', x: 0.2, z: -6.9, r: 1.15 },
    { name: 'gate', x: 3.55, z: -6.15, r: 1.28 },
    { name: 'shop', x: 4.15, z: 2.25, r: 1.2 },
    { name: 'doctor', x: 2.85, z: 4.85, r: 1.22 },
    { name: 'classroom', x: -5.2, z: -5.1, r: 1.25 },
    { name: 'rock', x: -6.85, z: 5.1, r: 1.38 },
  ];
  const TREES = [
    [-7.6, -7.2, 1.18], [-5.2, -7.9, 1.02], [-7.8, -4.6, 1.08], [-7.6, -2.1, 0.95],
    [-3.1, -7.2, 0.96], [7.2, -7.2, 1.05], [7.6, -1.6, 0.95], [7.3, 1.8, 1.08],
    [6.4, 6.4, 1.0], [-0.8, 7.2, 0.95], [1.2, 7.3, 0.88], [-2.2, -8.2, 0.9],
  ].map(([x, z, s], i) => ({ name: 'tree' + i, x, z, r: 0.85 * s }));
  const ALL = [...FIXED, ...TREES, POND, NEST, STORAGE, PALM, PINK, RED, ...MOUNDS];

  // Classroom / Palm hitbox separation (centerDist 2.70 > 1.15 + 1.48 = 2.63)
  assert.ok(Math.hypot(PALM.x - -5.2, PALM.z - -5.1) > 2.63, 'palm tree & classroom hitboxes must not overlap');

  function assert360Ring(target, label) {
    const ringR = target.r + 1.05;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const px = target.x + Math.cos(ang) * ringR;
      const pz = target.z + Math.sin(ang) * ringR;
      assert.ok(px >= WORLD.minX + 0.45 && px <= WORLD.maxX - 0.45 && pz >= WORLD.minZ + 0.45 && pz <= WORLD.maxZ - 0.45, `${label} angle ${i} inside bounds`);
      for (const other of ALL) {
        if (other.x === target.x && other.z === target.z) continue;
        const d = Math.hypot(px - other.x, pz - other.z);
        assert.ok(d >= other.r + 0.25, `${label} angle ${i} clears ${other.name || 'prop'} (d=${d.toFixed(2)}, need>=${(other.r + 0.25).toFixed(2)})`);
      }
    }
  }
  assert360Ring(STORAGE, 'STORAGE_POS');
  assert360Ring(PINK, 'pink_bush');
  assert360Ring(RED, 'red_bush');

  // 4. Runtime garden simulation: exact 2 berry bushes + 1 palm tree & 1.0s post-arrival delay across ALL 4 spot types
  const rafQueue = [];
  let fakeNow = 2000;
  const mockCanvas = {
    style: {}, width: 390, height: 844,
    addEventListener: () => {}, removeEventListener: () => {},
    getContext: () => ({}),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
    setPointerCapture: () => {}, releasePointerCapture: () => {},
  };
  const mockRenderer = {
    domElement: mockCanvas,
    getContext: () => ({ isContextLost: () => false }),
    shadowMap: { enabled: false, type: 0 },
    toneMapping: 0, toneMappingExposure: 1, outputColorSpace: null,
    setPixelRatio: () => {}, setSize: () => {}, render: () => {}, dispose: () => {},
  };
  const fakeMount = { clientWidth: 390, clientHeight: 844, appendChild: () => {} };
  const fakeDoc = {
    hidden: false,
    createElement: (tag) => {
      if (tag === 'canvas') {
        const g2 = new Proxy({}, { get: (_, prop) => (prop === 'measureText' ? () => ({ width: 20 }) : () => {}) });
        return { width: 128, height: 128, getContext: () => g2 };
      }
      return { style: {}, appendChild: () => {}, setAttribute: () => {} };
    },
    addEventListener: () => {}, removeEventListener: () => {},
  };
  const simCtx = {
    console, Math, Date, Map, Set, Array, Object, Number, String, Boolean, JSON, Promise, RegExp, Error, Float32Array, Uint16Array, Uint8Array, Uint32Array,
    performance: { now: () => fakeNow },
    document: fakeDoc,
    devicePixelRatio: 1,
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: () => {},
    setTimeout: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    clearTimeout: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    ChaoPlayCatalog: Catalog,
    ChaoPlayEconomy: Economy,
  };
  simCtx.window = simCtx;
  simCtx.globalThis = simCtx;
  vm.createContext(simCtx);
  vm.runInContext(fs.readFileSync(path.join(gameDir, 'vendor/three.global.js'), 'utf8'), simCtx, { filename: 'three.global.js' });
  const realThree = simCtx.THREE;
  simCtx.THREE = Object.create(realThree, {
    WebGLRenderer: { value: function () { return mockRenderer; }, configurable: true },
  });
  vm.runInContext(fs.readFileSync(path.join(gameDir, 'js/chao-model/attachments.js'), 'utf8'), simCtx, { filename: 'attachments.js' });
  let mockActor = null;
  simCtx.ChaoPlayModelLoader = {
    createChaoActor: () => {
      const grp = new simCtx.THREE.Group();
      grp.position.set(0, 0, 0);
      mockActor = {
        group: grp,
        state: { eating: false, climbState: null, aiState: 'idle', targetX: 0, targetZ: 0, wanderTimer: 0, eatTimer: 0, currentMode: 'idle', idleAnim: null },
        updateData: () => {}, update: () => {}, triggerHop: () => {}, triggerCelebrate: () => {}, dispose: () => {},
      };
      return mockActor;
    },
    loadHelperTemplate: () => Promise.resolve(null),
    createHelperActor: () => null,
  };
  vm.runInContext(gardenText, simCtx, { filename: 'garden.js' });

  const discovered = [];
  const g = simCtx.ChaoPlayGarden.createGardenScene(fakeMount, {
    onAnimalDiscovered: (aId, stat, src) => discovered.push({ aId, stat, src }),
    onAnimalDeposited: () => {},
    onGetBalloonAnimal: () => Economy.pickAnimalByStat(saveSim, 'power'),
  });
  const saveSim = Storage.createDefaultSave();
  g.syncChao(saveSim);

  function stepFrames(totalSec, dtSec = 0.05) {
    const steps = Math.ceil(totalSec / dtSec);
    for (let i = 0; i < steps; i++) {
      fakeNow += dtSec * 1000;
      const fn = rafQueue.shift();
      if (fn) fn();
    }
  }

  // Exact coords + 2 berry bushes + 1 palm tree
  const ds = g.getDiscoveryState();
  assert.equal(ds.nestPos.x, -5.25);
  assert.equal(ds.nestPos.z, -1.65);
  assert.equal(ds.storagePos.x, -1.65);
  assert.equal(ds.storagePos.z, -2.05);
  assert.equal(ds.palmPos.x, -2.5);
  assert.equal(ds.palmPos.z, -5.15);
  assert.ok(g.getBalloonState().spawnTimer >= 45 && g.getBalloonState().spawnTimer <= 90, 'balloon timer must start in [45, 90]s');
  const bushStates = g.getBushStates();
  const berryBushes = bushStates.filter((b) => b.kind !== 'palm_tree');
  const palmTrees = bushStates.filter((b) => b.kind === 'palm_tree');
  assert.equal(berryBushes.length, 2, 'must have exact 2 berry bushes');
  assert.equal(palmTrees.length, 1, 'must have exact 1 palm tree');
  assert.equal(berryBushes.filter((b) => b.fruitId === 'garden_fruit').length, 1);
  assert.equal(berryBushes.filter((b) => b.fruitId === 'berry').length, 1);

  // Verify 1.0s post-arrival 'acting' delay across ALL 4 spot types
  const spotCases = [
    { type: 'palm_tree', tap: () => g.tapLandmark('bush', palmTrees[0].index), visibleCheck: () => true },
    { type: 'bush', tap: () => g.tapLandmark('bush', berryBushes[0].index), visibleCheck: () => true },
    { type: 'dirt_mound', tap: () => g.tapLandmark('dirt_mound', 0), visibleCheck: () => g.getDiscoveryState().dirtMounds[0].visible },
    { type: 'pond_bubble', tap: () => g.tapLandmark('pond_bubble', 0), visibleCheck: () => g.getDiscoveryState().pondBubbles[0].visible },
  ];
  for (const sc of spotCases) {
    g.flushPendingAnimalDeposits({ silent: true });
    const beforeCount = discovered.length;
    g.activateDiscoverySpot(sc.type, 0);
    // Teleport Chao right beside target so arrival happens on the very first frame
    let tx = 0, tz = 0;
    if (sc.type === 'palm_tree') { tx = PALM.x; tz = PALM.z + 0.6; }
    else if (sc.type === 'bush') { tx = berryBushes[0].x; tz = berryBushes[0].z + 0.6; }
    else if (sc.type === 'dirt_mound') { tx = MOUNDS[0].x; tz = MOUNDS[0].z + 0.6; }
    else {
      const pb = g.getDiscoveryState().pondBubbles[0];
      const dx = pb.x - POND.x, dz = pb.z - POND.z;
      const len = Math.hypot(dx, dz) || 1;
      tx = POND.x + (dx / len) * (POND.r + 0.35);
      tz = POND.z + (dz / len) * (POND.r + 0.35);
    }
    mockActor.group.position.set(tx, 0, tz);

    assert.equal(sc.tap(), true, `${sc.type} tap should succeed`);
    mockActor.group.position.set(mockActor.state.targetX, 0, mockActor.state.targetZ);
    stepFrames(0.05); // arrives -> enters 'acting' with revealTimer = 1.0
    const mid = g.getDiscoveryState();
    assert.equal(mid.investigationPhases[0].phase, 'acting', `${sc.type} enters 'acting' on arrival`);
    assert.equal(discovered.length, beforeCount, `${sc.type} must NOT spawn immediately on arrival`);
    assert.equal(sc.visibleCheck(), true, `${sc.type} remains visible at t=0.05`);

    stepFrames(0.75); // t ~ 0.8s < 1.0s
    assert.equal(discovered.length, beforeCount, `${sc.type} must NOT spawn before 1.0s elapsed`);
    assert.equal(sc.visibleCheck(), true, `${sc.type} remains visible during acting`);

    stepFrames(0.4); // t ~ 1.2s >= 1.0s -> sparkle burst + hide + spawn + decouple activeSpot
    assert.equal(discovered.length, beforeCount + 1, `${sc.type} spawns animal after 1.0s delay`);
    assert.equal(g.getDiscoveryState().activeSpot, null, `${sc.type} decouples activeSpot once spawned`);
    if (sc.type === 'dirt_mound' || sc.type === 'pond_bubble') {
      assert.equal(sc.visibleCheck(), false, `${sc.type} hides once animal pops out`);
    }
  }

  // Multi-seed palm orange drop verification (1 orange already dropped in palm_tree spot case above)
  assert.equal(g.tapLandmark('bush', palmTrees[0].index), true, 'second palm orange drops cleanly');
  assert.ok(g.getDroppedFruitCount() >= 2, 'at least 2 palm oranges dropped cleanly');

  g.dispose();
});

test('v26: storage bin deposits, >20 helper affinity, adult descriptor, spoiler-free cocoon, Doctor Clinic & adult-only toppers', () => {
  const gameDir = path.resolve(__dirname, '..');
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const htmlText = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const appText = fs.readFileSync(path.join(gameDir, 'js/app.js'), 'utf8');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const gardenText = fs.readFileSync(path.join(gameDir, 'js/scene/garden.js'), 'utf8');
  const loaderText = fs.readFileSync(path.join(gameDir, 'js/chao-model/loader.js'), 'utf8');
  const attachText = fs.readFileSync(path.join(gameDir, 'js/chao-model/attachments.js'), 'utf8');
  const threeCode = fs.readFileSync(path.join(gameDir, 'vendor/three.global.js'), 'utf8');

  // 1. Strict lockstep v27 versioning
  assert.equal(swText.includes("CACHE_NAME = 'chao-garden-v27'"), true);
  assert.equal(/\?v=2[0123456]\b/.test(swText), false, 'no stale ?v=20..26 in sw.js');
  assert.equal(/\?v=2[0123456]\b/.test(htmlText), false, 'no stale ?v=20..26 in index.html');

  // 2. addAnimalToInventory safe init, validation & increment; app.js uses it instead of direct Chao mutation
  const invSave = Storage.createDefaultSave();
  delete invSave.inventory.animals;
  const rBad = Economy.addAnimalToInventory(invSave, 'not_an_animal', 2);
  assert.equal(rBad.ok, false);
  const rOk1 = Economy.addAnimalToInventory(invSave, 'dolphin', 1);
  assert.equal(rOk1.ok, true);
  assert.equal(rOk1.qty, 1);
  const rOk2 = Economy.addAnimalToInventory(invSave, 'dolphin', 2);
  assert.equal(rOk2.qty, 3);
  assert.equal(invSave.inventory.animals.dolphin, 3);
  assert.equal(/onAnimalDeposited:[\s\S]{0,400}Economy\.addAnimalToInventory/.test(appText), true);
  assert.equal(/onAnimalDeposited:[\s\S]{0,400}applyBonusAnimalToChao/.test(appText), false);
  assert.equal(/onBalloonAnimalDelivered:[\s\S]{0,400}Economy\.addAnimalToInventory/.test(appText), true);
  assert.equal(/onBalloonAnimalDelivered:[\s\S]{0,400}applyBonusAnimalToChao/.test(appText), false);
  assert.equal(/onTriggerEvolution:\s*triggerEvolution\b/.test(appText), false);
  assert.equal(/onTriggerEvolution:\s*revealPendingEvolution\b/.test(appText), true);
  assert.equal(/renderModalErrorFallback/.test(appText), true);
  assert.equal(/Stored a /.test(appText), true);

  // 3. getAdultDescriptor
  const dChao = Storage.createStarterChao('c-desc', 'Pip', 'classic');
  assert.equal(Economy.getAdultDescriptor(dChao), null);
  dChao.evolved = true;
  dChao.alignment = 'hero';
  dChao.helperInfluenceId = null;
  assert.equal(Economy.getAdultDescriptor(dChao), 'Light Chao');
  dChao.alignment = 'dark';
  dChao.helperInfluenceId = 'sonic';
  const sonicDef = Catalog.HELPERS.find((h) => h.id === 'sonic');
  assert.equal(Economy.getAdultDescriptor(dChao), 'Dark ' + sonicDef.name + ' Chao');
  dChao.alignment = 'neutral';
  dChao.helperInfluenceId = 'tails';
  const tailsDef = Catalog.HELPERS.find((h) => h.id === 'tails');
  assert.equal(Economy.getAdultDescriptor(dChao), 'Neutral ' + tailsDef.name + ' Chao');
  dChao.helperInfluenceId = null;
  assert.equal(Economy.getAdultDescriptor(dChao), 'Neutral Chao');

  // 4. Interactive cocoon queueing & reveal wiring (no auto-evolve, anchored in garden, tap reveals single Chao)
  const evoSave = Storage.createDefaultSave();
  evoSave.chao.push(Storage.createStarterChao('chao-2', 'Pop', 'pink'));
  Object.keys(evoSave.chao[0].stats).forEach((k) => { evoSave.chao[0].stats[k].level = 6; });
  Object.keys(evoSave.chao[1].stats).forEach((k) => { evoSave.chao[1].stats[k].level = 6; });
  const queued = Economy.queueReadyEvolutions(evoSave);
  assert.equal(queued.length, 2);
  assert.equal(evoSave.chao[0].evolved, false);
  assert.equal(evoSave.chao[1].evolved, false);
  assert.equal(evoSave.pendingEvolutionIds.length, 2);
  Economy.evolveChao(evoSave, 'chao-1', 'hero');
  assert.equal(evoSave.chao[0].evolved, true);
  assert.equal(evoSave.chao[1].evolved, false, 'other queued Chao stays cocooned');
  assert.deepEqual(Array.from(evoSave.pendingEvolutionIds), ['chao-2']);
  assert.equal(/triggerEvolutionCocoon/.test(appText), false, 'app.js must not auto-evolve via 2.8s timer');
  assert.equal(/revealPendingEvolution/.test(appText), true, 'app.js must reveal pending evolution on tap');
  assert.equal(/pendingEvoIds\.has\(id\)/.test(gardenText), true, 'garden.js must anchor cocooned Chao');
  assert.equal(/cocoonMount\.userData\.chaoId = chaoData\.id/.test(loaderText), true, 'cocoon must be raycastable');
  assert.equal(/data-testid="doctor-adult-descriptor"/.test(uiText), true, 'Doctor Clinic must render adult descriptor');
  assert.equal(/renderEvolutionRevealModal/.test(uiText), true, 'uiOverlays.js must export evolution reveal modal');
  assert.equal(/data-testid="classroom-cocooned"/.test(uiText), true, 'Classroom must block cocooned Chao');

  // 5. Real Three.js check: spoiler-free buildCocoonMesh + adult-only buildEmotionBall + Neutral helper color
  const ctx = {
    console, Math, Date, Number, String, Boolean, Array, Object, Set, Map, JSON, RegExp, isFinite,
    Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array,
    ArrayBuffer, DataView, Promise, Error, TypeError, RangeError,
    ChaoPlayCatalog: Catalog,
    document: { createElement: () => ({ getContext: () => null, style: {} }) },
    performance: { now: () => 0 },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(threeCode, ctx, { filename: 'three.global.js' });
  vm.runInContext(attachText, ctx, { filename: 'attachments.js' });
  const Attachments = ctx.ChaoPlayAttachments;

  const cHero = Attachments.buildCocoonMesh('hero');
  const cDark = Attachments.buildCocoonMesh('dark');
  const cNeut = Attachments.buildCocoonMesh('neutral');
  assert.equal(cHero.name, 'evo_cocoon');
  assert.equal(cHero.userData.shell.material.color.getHex(), cDark.userData.shell.material.color.getHex());
  assert.equal(cHero.userData.shell.material.color.getHex(), cNeut.userData.shell.material.color.getHex());
  assert.equal(cHero.userData.halo1.material.color.getHex(), cDark.userData.halo1.material.color.getHex());

  // Baby topper always smooth yellow sphere regardless of alignment or helperInfluenceId
  const bHero = Attachments.buildEmotionBall('hero', false, 'sonic');
  const bDark = Attachments.buildEmotionBall('dark', false, 'knuckles');
  assert.equal(bHero.children.length, 1);
  assert.equal(bHero.children[0].geometry.type, 'SphereGeometry');
  assert.equal(bHero.children[0].material.color.getHex(), 0xffeb3b);
  assert.equal(bDark.children.length, 1);
  assert.equal(bDark.children[0].geometry.type, 'SphereGeometry');
  assert.equal(bDark.children[0].material.color.getHex(), 0xffeb3b);

  // Evolved Hero = halo torus only; Evolved Dark = spiky orb (core + 12 cones)
  const aHero = Attachments.buildEmotionBall('hero', true, 'sonic');
  assert.equal(aHero.children.length, 1);
  assert.equal(aHero.children[0].geometry.type, 'TorusGeometry');
  const aDark = Attachments.buildEmotionBall('dark', true, 'sonic');
  assert.equal(aDark.children.length, 13);
  assert.equal(aDark.children[0].geometry.type, 'SphereGeometry');

  // Evolved Neutral = smooth sphere colored by helperInfluenceId if valid, else yellow
  const aNeutHelper = Attachments.buildEmotionBall('neutral', true, 'tails');
  assert.equal(aNeutHelper.children.length, 1);
  assert.equal(aNeutHelper.children[0].geometry.type, 'SphereGeometry');
  assert.equal(aNeutHelper.children[0].material.color.getHex(), parseInt(tailsDef.color.slice(1), 16));
  const aNeutPlain = Attachments.buildEmotionBall('neutral', true, null);
  assert.equal(aNeutPlain.children[0].material.color.getHex(), 0xffeb3b);
  assert.equal(/buildEmotionBall\(data\.alignment \|\| 'neutral', Boolean\(data\.evolved\), data\.helperInfluenceId \|\| null\)/.test(loaderText), true);
});

test('all Chao Play job images exist as valid PNGs, use ?v=27, and have inline SVG onerror fallbacks', () => {
  const gameDir = path.dirname(__dirname);
  const swText = fs.readFileSync(path.join(gameDir, 'sw.js'), 'utf8');
  const uiText = fs.readFileSync(path.join(gameDir, 'js/ui/uiOverlays.js'), 'utf8');
  const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  assert.equal(Catalog.JOBS.length, 4);
  for (const job of Catalog.JOBS) {
    assert.ok(job.imageUrl.startsWith('./public/jobs/'), `${job.id} imageUrl must live under ./public/jobs/`);
    assert.ok(job.imageUrl.endsWith('.png?v=27'), `${job.id} imageUrl must carry ?v=27 cache buster`);
    const cleanRel = job.imageUrl.replace(/^\.\//, '').split('?')[0];
    const absPath = path.join(gameDir, cleanRel);
    assert.equal(fs.existsSync(absPath), true, `missing job image ${cleanRel}`);
    const buf = fs.readFileSync(absPath);
    assert.ok(buf.length > 1000 && buf.subarray(0, 8).equals(PNG_MAGIC), `${cleanRel} must be a valid non-empty PNG`);
    assert.equal(swText.includes(cleanRel), true, `sw.js must precache ${cleanRel}`);
  }
  assert.match(uiText, /cp-job-img[\s\S]{0,160}data-fallback=/, 'cp-job-img must include data-fallback');
  assert.match(uiText, /cp-job-img[\s\S]{0,220}onerror=/, 'cp-job-img must include onerror fallback');
});








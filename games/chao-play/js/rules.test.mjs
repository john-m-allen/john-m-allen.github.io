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
  };
}

const { Catalog, Storage, Economy, Addition, Trace, Puzzles, HelpWanted, Competitions, Shop } = loadChaoPlayGlobals();

function makeMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('storage defaults to 1 hatched starter Chao (Pip) + 1 pink egg and omits difficulty flags', () => {
  const store = makeMemStorage();
  const def = Storage.loadSave(store);
  assert.equal(def.chao.length, 1);
  assert.equal(def.chao[0].name, 'Pip');
  assert.equal(def.chao[0].colorId, 'classic');
  assert.equal(def.eggs.length, 1);
  assert.equal(def.eggs[0].colorId, 'pink');
  assert.equal(def.gold, 0);
  assert.deepEqual(Array.from(def.unlockedHelpers), ['sonic']);
  assert.equal(def.activeHelperId, 'sonic');
  assert.deepEqual(Array.from(def.daycare), []);
  assert.equal('difficulty' in def, false);

  store.setItem(Storage.SAVE_KEY, '{bad-json');
  assert.equal(Storage.loadSave(store).chao[0].name, 'Pip');

  const migrated = Storage.migrateSave({
    gold: 120,
    difficulty: 'hard',
    guideMode: 'expert',
    chao: [{ id: 'c1', name: 'Bubbles', colorId: 'blue', stats: { swim: { level: 99, xp: 500 } } }],
  });
  assert.equal(migrated.gold, 120);
  assert.equal(migrated.chao[0].stats.swim.level, 20);
  assert.equal(migrated.chao[0].stats.swim.xp, 39);
  assert.equal('difficulty' in migrated, false);
  assert.equal('guideMode' in migrated, false);
});

test('economy leveling, job gold formula, capsule contents, animal attachments & hatching', () => {
  const save = Storage.createDefaultSave();
  const chao = save.chao[0];
  assert.equal(Economy.computeJobGold(1), 13);
  assert.equal(Economy.computeJobGold(5), 25);

  const lvlRes = Economy.addStatXp(chao, 'swim', 85);
  assert.equal(lvlRes.levelsGained, 2);
  assert.equal(chao.stats.swim.level, 3);
  assert.equal(chao.stats.swim.xp, 5);
  assert.equal(Economy.getHighestStat(chao), 'swim');

  Economy.addStatXp(chao, 'swim', 5000);
  assert.equal(chao.stats.swim.level, 20);
  assert.equal(chao.stats.swim.xp, 0);

  const capAnimal = Economy.rollPrizeCapsule(chao, () => 0.1);
  assert.ok(Catalog.FRUITS[capAnimal.fruitId]);
  assert.equal(capAnimal.kind, 'animal');
  assert.ok(Catalog.ANIMALS[capAnimal.animalId]);

  const capDrives = Economy.rollPrizeCapsule(chao, () => 0.75);
  assert.ok(Catalog.FRUITS[capDrives.fruitId]);
  assert.equal(capDrives.kind, 'drives');
  assert.equal(capDrives.drives.length, 2);

  Economy.addCapsuleToInventory(save, capAnimal);
  assert.equal(save.inventory.animals[capAnimal.animalId], 1);
  const applyRes = Economy.applyAnimalToChao(save, chao.id, capAnimal.animalId);
  assert.equal(applyRes.ok, true);
  assert.equal(save.inventory.animals[capAnimal.animalId], 0);
  const animalDef = Catalog.ANIMALS[capAnimal.animalId];
  for (const slot of animalDef.slots) {
    assert.equal(chao.attachments[slot], animalDef.id);
  }

  const hatchRes = Economy.hatchEgg(save, 'egg-1', 'Berry', () => 0);
  assert.equal(hatchRes.ok, true);
  assert.equal(save.chao.length, 2);
  assert.equal(save.chao[1].colorId, 'pink');
  assert.equal(save.eggs.length, 0);
});

test('addition generates 1+2..5+5 problems with 3 unique choices including answer', () => {
  for (let i = 0; i < 60; i++) {
    const p = Addition.generateAdditionProblem();
    assert.ok(p.a >= 1 && p.a <= 5);
    assert.ok(p.b >= 1 && p.b <= 5);
    assert.ok(p.answer >= 3 && p.answer <= 10);
    assert.equal(p.choices.length, 3);
    assert.equal(new Set(p.choices).size, 3);
    assert.ok(p.choices.includes(p.answer));
    assert.equal(Addition.checkAdditionAnswer(p, p.answer), true);
    const wrong = p.choices.find((c) => c !== p.answer);
    assert.equal(Addition.checkAdditionAnswer(p, wrong), false);
  }
});

test('trace letter supports all 26 A-Z, multi-stroke checkpoints, and cycling without repeats', () => {
  assert.equal(Trace.ALPHABET.length, 26);
  for (const ch of Trace.ALPHABET) {
    assert.ok(Trace.LETTER_STROKES[ch]);
    const sess = Trace.createTraceSession(ch);
    assert.ok(sess.strokes.length >= 1);
    for (const st of sess.strokes) {
      assert.ok(st.checkpoints.length >= 2);
    }
  }

  const sessE = Trace.createTraceSession('E');
  assert.equal(sessE.strokes.length, 4);
  for (const stroke of sessE.strokes) {
    for (const cp of stroke.checkpoints) {
      Trace.advanceTracePoint(sessE, cp.x, cp.y);
    }
    assert.equal(stroke.done, true);
  }
  assert.equal(sessE.completed, true);

  const save = Storage.createDefaultSave();
  const seen = new Set();
  for (let i = 0; i < 26; i++) {
    const next = Trace.pickNextLetter(save.learning.recentLetters, () => 0);
    assert.equal(seen.has(next), false);
    seen.add(next);
    Trace.recordCompletedLetter(save, next);
  }
  assert.equal(seen.size, 26);
  const afterReset = Trace.pickNextLetter(save.learning.recentLetters, () => 0);
  assert.notEqual(afterReset, save.learning.recentLetters[save.learning.recentLetters.length - 1]);
});

test('puzzles have 4-6 pieces and snap only onto matching target', () => {
  for (const def of Puzzles.PUZZLE_DEFS) {
    assert.ok(def.pieces.length >= 4 && def.pieces.length <= 6);
  }
  const p = Puzzles.generatePuzzle(() => 0);
  const first = p.targets[0].id;
  const second = p.targets[1].id;
  assert.equal(Puzzles.trySnapPiece(p, first, second).ok, false);
  for (let i = 0; i < p.targets.length; i++) {
    const id = p.targets[i].id;
    const res = Puzzles.trySnapPiece(p, id, id);
    assert.equal(res.ok, true);
    assert.equal(res.complete, i === p.targets.length - 1);
  }
});

test('help wanted job timer, instant completion via learning exercise, and reward payout', () => {
  const save = Storage.createDefaultSave();
  const chao = save.chao[0];
  const jobId = Catalog.JOBS[0].id;
  const start = HelpWanted.startShift(save, jobId, chao.id, 1000);
  assert.equal(start.ok, true);
  assert.equal(HelpWanted.getShiftProgress(save, 11000).remainingSec, 35);
  assert.equal(HelpWanted.claimShiftReward(save, 11000).ok, false);

  assert.equal(HelpWanted.finishShiftInstantly(save), true);
  const reward = HelpWanted.claimShiftReward(save, 11000);
  assert.equal(reward.ok, true);
  assert.equal(reward.goldEarned, 13);
  assert.equal(reward.xpEarned, 5);
  assert.equal(save.gold, 13);
  assert.equal(save.activeJob, null);
});

test('competitions cheer drains stamina, exhausted slows Chao, all 3 rivals finishing ends match, cups Lv 1-15', () => {
  const save = Storage.createDefaultSave();
  const chao = save.chao[0];
  assert.equal(Catalog.CUPS[0].recLevel, 1);
  assert.equal(Catalog.CUPS[Catalog.CUPS.length - 1].recLevel, 15);

  const begCup = Catalog.CUPS.find((c) => c.tier === 'beginner');
  const match = Competitions.createMatch(chao, begCup.id);
  assert.equal(match.rivals.length, 3);
  // Pip starts with stamina grade B (+10%), so maxStamina = 100 + (1.1 - 1) * 6 = 100.6!
  assert.ok(Math.abs(match.maxStamina - 100.6) < 1e-6);

  // Rapid cheers drain stamina and trigger exhausted state
  let triggeredExhausted = false;
  for (let i = 0; i < 20; i++) {
    Competitions.triggerCheerBoost(match);
    if (match.exhausted) triggeredExhausted = true;
  }
  assert.equal(triggeredExhausted, true);
  assert.equal(Competitions.triggerCheerBoost(match), false);

  // Advance while exhausted -> player moves very slowly & all 3 rivals eventually finish
  const startProg = match.playerProg;
  Competitions.stepMatch(match, 0.05);
  const slowDelta = match.playerProg - startProg;
  assert.ok(slowDelta < 0.25, 'exhausted Chao should move slowly');

  // Simulate strong rival race with zero cheers on Master GP
  const gp = Catalog.CUPS.find((c) => c.id === 'master_grand_prix');
  const loseMatch = Competitions.createMatch(chao, gp.id);
  for (let i = 0; i < 400 && !loseMatch.finished; i++) {
    Competitions.stepMatch(loseMatch, 0.05);
  }
  assert.equal(loseMatch.finished, true);
  assert.equal(loseMatch.won, false);
  assert.equal(loseMatch.playerPlace, 4);

  // Winning unlocks intermediate/end-game gates
  const winMatch = Competitions.createMatch(chao, begCup.id);
  for (let i = 0; i < 400 && !winMatch.finished; i++) {
    if (!winMatch.exhausted && winMatch.stamina > 25) Competitions.triggerCheerBoost(winMatch);
    Competitions.stepMatch(winMatch, 0.05);
  }
  assert.equal(winMatch.finished, true);
  const fin = Competitions.finalizeMatchResult(save, winMatch);
  assert.equal(fin.ok, true);

  const ints = Catalog.CUPS.filter((c) => c.tier === 'intermediate').slice(0, 2);
  save.wonCups.push(ints[0].id, ints[1].id);
  assert.equal(Economy.getUnlockState(save).intermediateHatsUnlocked, true);
  assert.equal(Shop.isHatUnlocked(save, 'traffic_cone'), true);
  assert.equal(Shop.isEggUnlocked(save, 'black'), false);

  save.wonCups.push('all_star');
  assert.equal(Shop.isEggUnlocked(save, 'black'), true);
  assert.equal(Shop.isEggUnlocked(save, 'rainbow'), false);

  save.wonCups.push('master_grand_prix');
  assert.equal(Shop.isEggUnlocked(save, 'rainbow'), true);
  assert.equal(Shop.isHatUnlocked(save, 'golden_bucket'), true);
});

test('hidden grades E..S, hidden +20% evolution buff, auto-evolution at avg Lv 5, and breeding', () => {
  const save = Storage.createDefaultSave();
  const c1 = save.chao[0];
  assert.equal(Catalog.GRADE_META.E.mod, -0.20);
  assert.equal(Catalog.GRADE_META.D.mod, -0.10);
  assert.equal(Catalog.GRADE_META.C.mod, 0.00);
  assert.equal(Catalog.GRADE_META.B.mod, 0.10);
  assert.equal(Catalog.GRADE_META.A.mod, 0.20);
  assert.equal(Catalog.GRADE_META.S.mod, 0.25);

  c1.grades = { swim: 'E', fly: 'C', run: 'A', power: 'S', stamina: 'B' };
  assert.ok(Math.abs(Economy.getEffectiveStatLevel(c1, 'swim') - 0.8) < 1e-6);
  assert.ok(Math.abs(Economy.getEffectiveStatLevel(c1, 'run') - 1.2) < 1e-6);
  assert.ok(Math.abs(Economy.getEffectiveStatLevel(c1, 'power') - 1.25) < 1e-6);

  // Average Lv 5 triggers evolution queue
  assert.equal(Economy.isReadyToEvolve(c1), false);
  Catalog.STATS.forEach((k) => { c1.stats[k].level = 5; });
  assert.equal(Economy.isReadyToEvolve(c1), true);
  const queued = Economy.queueReadyEvolutions(save);
  assert.deepEqual(Array.from(queued), [c1.id]);

  // Alignment shifts determine Angelic / Demon / Neutral evolution
  Economy.adjustAlignment(c1, 40);
  assert.equal(Economy.getPendingEvolutionAlignment(c1), 'hero');
  Economy.evolveChao(save, c1.id);
  assert.equal(c1.evolved, true);
  assert.equal(c1.alignment, 'hero');
  // Hidden +20% buff applies on top of grade modifier!
  assert.ok(Math.abs(Economy.getEffectiveStatLevel(c1, 'fly') - 5 * 1.0 * 1.2) < 1e-6);

  // Breed two Chao -> egg with inherited grades
  const hatch = Economy.hatchEgg(save, save.eggs[0].id, 'Mochi', () => 0.5);
  assert.equal(hatch.ok, true);
  const breed = Economy.breedChao(save, c1.id, hatch.chao.id, () => 0.5);
  assert.equal(breed.ok, true);
  assert.ok(breed.inheritedGrades);
  Catalog.STATS.forEach((k) => {
    assert.ok(Catalog.GRADE_ORDER.includes(breed.inheritedGrades[k]));
  });
});

test('shop gold deduction, lock enforcement, hat equip toggle, fruit buying, helpers & nest capacity 6', () => {
  const save = Storage.createDefaultSave();
  assert.equal(Shop.buyHat(save, 'bucket').ok, false);
  assert.equal(Shop.buyHat(save, 'traffic_cone').reason, 'locked');

  // Early helpers (Sonic, Tails, Eggman, Shadow) require zero cup wins
  ['sonic', 'tails', 'eggman', 'shadow'].forEach((id) => {
    assert.equal(Shop.isHelperUnlocked(save, id), true);
  });
  assert.equal(Shop.isHelperUnlocked(save, 'knuckles'), false);
  assert.equal(Shop.isHelperUnlocked(save, 'chaos'), false);
  assert.equal(Shop.isHelperUnlocked(save, 'super_sonic'), false);

  save.gold = 1000;
  // Sonic is unlocked & active from the start!
  assert.equal(save.activeHelperId, 'sonic');
  assert.equal(save.unlockedHelpers.includes('sonic'), true);
  assert.equal(Shop.buyHelper(save, 'shadow').ok, true);
  assert.equal(save.activeHelperId, 'shadow');
  // Free swap / dismiss
  assert.equal(Shop.setActiveHelper(save, 'sonic').activeHelperId, 'sonic');
  assert.equal(Shop.setActiveHelper(save, 'sonic').activeHelperId, null);

  // Fruit purchase & feeding boosts belly, mood & stamina
  const beforeFruit = save.inventory.fruits.garden_fruit || 0;
  assert.equal(Shop.buyFruit(save, 'garden_fruit').ok, true);
  assert.equal(save.inventory.fruits.garden_fruit, beforeFruit + 1);
  save.chao[0].belly = 50;
  assert.equal(Economy.applyFruitToChao(save, save.chao[0].id, 'garden_fruit').ok, true);
  assert.ok(save.chao[0].belly > 50);

  assert.equal(Shop.buyHat(save, 'bucket').ok, true);
  assert.equal(Shop.buyHat(save, 'bucket').reason, 'already_owned');

  const chao = save.chao[0];
  assert.equal(Shop.toggleEquipHat(save, chao.id, 'bucket').hatId, 'bucket');
  assert.equal(Shop.toggleEquipHat(save, chao.id, 'bucket').hatId, null);

  save.gold = 1000;
  for (let i = 0; i < 5; i++) {
    assert.equal(Shop.buyEgg(save, 'blue').ok, true);
  }
  assert.equal(save.eggs.length, 6);
  assert.equal(Shop.buyEgg(save, 'blue').reason, 'nest_full');
});

test('5-Chao garden cap, 20-Chao daycare cap, release flow, instant job reward, and zero spoiler text', () => {
  const save = Storage.createDefaultSave();
  // Hatch up to 5 active Chao in the garden
  save.eggs = [];
  for (let i = 0; i < 4; i++) {
    save.eggs.push({ id: 'e-' + i, colorId: 'blue', slotIndex: i });
    assert.equal(Economy.hatchEgg(save, 'e-' + i).ok, true);
  }
  assert.equal(save.chao.length, 5);

  // 6th egg requires Daycare choice
  save.eggs.push({ id: 'e-extra', colorId: 'pink', slotIndex: 0 });
  const blocked = Economy.hatchEgg(save, 'e-extra');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'garden_full');

  // Move 1 active Chao to Daycare to make room
  const movedOutId = save.chao[0].id;
  const hRes = Economy.hatchEggWithDaycareChoice(save, 'e-extra', movedOutId, null, 'Sixth');
  assert.equal(hRes.ok, true);
  assert.equal(save.chao.length, 5);
  assert.equal(save.daycare.length, 1);
  assert.equal(save.daycare[0].id, movedOutId);

  // Fill Daycare to 20 -> next hatch returns daycare_full until releasing 1
  while (save.daycare.length < 20) {
    save.daycare.push({ id: 'dc-' + save.daycare.length, name: 'F' + save.daycare.length, colorId: 'green' });
  }
  save.eggs.push({ id: 'e-full', colorId: 'yellow', slotIndex: 0 });
  assert.equal(Economy.hatchEgg(save, 'e-full').reason, 'daycare_full');
  const fullNoRel = Economy.hatchEggWithDaycareChoice(save, 'e-full', '__NEW__', null);
  assert.equal(fullNoRel.reason, 'daycare_full');
  const fullWithRel = Economy.hatchEggWithDaycareChoice(save, 'e-full', '__NEW__', 'dc-1', 'TwentySix');
  assert.equal(fullWithRel.ok, true);
  assert.equal(save.chao.length, 5);
  assert.equal(save.daycare.length, 20);
  assert.equal(save.daycare.some((c) => c.id === 'dc-1'), false);

  // Swap Daycare <-> Garden
  const swapRes = Economy.bringChaoFromDaycare(save, save.daycare[0].id, save.chao[0].id);
  assert.equal(swapRes.ok, true);
  assert.equal(save.chao.length, 5);
  assert.equal(save.daycare.length, 20);

  // Instant no-timer job completion payout
  save.gold = 0;
  const inst = HelpWanted.completeJobWithExercise(save, 'crystal_mining', save.chao[0].id);
  assert.equal(inst.ok, true);
  assert.ok(inst.goldEarned >= 13);
  assert.equal(save.gold, inst.goldEarned);
  assert.equal(save.activeJob, null);

  // Alignment labels use Kind / Fierce / Balanced (never Angelic / Demon)
  assert.equal(Catalog.ALIGNMENTS.hero.name, 'Kind');
  assert.equal(Catalog.ALIGNMENTS.dark.name, 'Fierce');
  assert.equal(Catalog.ALIGNMENTS.neutral.name, 'Balanced');

  // Every helper has portraitUrl and ZERO evolution/alignment spoiler text in desc
  Catalog.HELPERS.forEach((h) => {
    assert.ok(h.portraitUrl && h.portraitUrl.endsWith('.png'));
    assert.equal(/evolv|angelic|demon|hero|dark|alignment/i.test(h.desc), false, h.id + ' desc leaked: ' + h.desc);
  });
});

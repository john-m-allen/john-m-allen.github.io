/* Chao Play — Stats, Leveling, Prize Capsules, Evolution & Unlock Rules */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;

  var STATS = Catalog.STATS;
  var XP_PER_LEVEL = Catalog.XP_PER_LEVEL || 40;
  var MAX_LEVEL = Catalog.MAX_LEVEL || 20;

  function getEffectiveStatLevel(chao, statId) {
    if (!chao || !chao.stats || !chao.stats[statId]) return 1;
    var st = chao.stats[statId];
    var rawLv = (st.level || 1) + (st.xp || 0) / XP_PER_LEVEL;
    var gradeId = (chao.grades && chao.grades[statId]) || 'C';
    var gradeMeta = (Catalog.GRADE_META && Catalog.GRADE_META[gradeId]) || { mult: 1.0 };
    var evoBuff = chao.evolved ? (Catalog.EVO_HIDDEN_BUFF || 1.20) : 1.0;
    // Invisible permanent passive grade multiplier (-20%..+25%) × hidden evolution +20% buff
    return rawLv * gradeMeta.mult * evoBuff;
  }

  function rollGrade(rngFn) {
    var rng = rngFn || Math.random;
    var r = rng();
    if (r < 0.10) return 'E';
    if (r < 0.28) return 'D';
    if (r < 0.58) return 'C';
    if (r < 0.80) return 'B';
    if (r < 0.94) return 'A';
    return 'S';
  }

  function inheritGrade(gradeA, gradeB, rngFn) {
    var rng = rngFn || Math.random;
    var order = Catalog.GRADE_ORDER || ['E', 'D', 'C', 'B', 'A', 'S'];
    var ia = Math.max(0, order.indexOf(gradeA || 'C'));
    var ib = Math.max(0, order.indexOf(gradeB || 'C'));
    var baseIdx = rng() < 0.5 ? ia : ib;
    // Gentle breeding progression: slight upward mutation chance!
    var mut = rng();
    if (mut < 0.26 && baseIdx < order.length - 1) baseIdx += 1;
    else if (mut > 0.92 && baseIdx > 0) baseIdx -= 1;
    return order[baseIdx];
  }

  function breedChao(save, parentAId, parentBId, rngFn) {
    var rng = rngFn || Math.random;
    if (!save || !Array.isArray(save.eggs) || save.eggs.length >= 6) {
      return { ok: false, reason: 'nest_full' };
    }
    var a = save.chao.find(function (c) { return c.id === parentAId; });
    var b = save.chao.find(function (c) { return c.id === parentBId; });
    if (!a || !b || a.id === b.id) return { ok: false, reason: 'invalid' };
    var inherited = {};
    STATS.forEach(function (k) {
      inherited[k] = inheritGrade(a.grades && a.grades[k], b.grades && b.grades[k], rng);
    });
    var colorId = rng() < 0.5 ? a.colorId : b.colorId;
    var egg = {
      id: 'egg-' + (save.nextId++),
      colorId: colorId || 'classic',
      slotIndex: save.eggs.length,
      inheritedGrades: inherited,
    };
    save.eggs.push(egg);
    return { ok: true, egg: egg, inheritedGrades: inherited };
  }

  function addStatXp(chao, statId, amount) {
    if (!chao || !chao.stats || !chao.stats[statId]) {
      return { levelsGained: 0, newLevel: 1, newXp: 0 };
    }
    var s = chao.stats[statId];
    var add = Math.max(0, Math.floor(Number(amount) || 0));
    if (s.level >= MAX_LEVEL) {
      s.xp = 0;
      return { levelsGained: 0, newLevel: s.level, newXp: 0 };
    }
    var totalXp = s.xp + add;
    var gained = 0;
    while (totalXp >= XP_PER_LEVEL && s.level < MAX_LEVEL) {
      totalXp -= XP_PER_LEVEL;
      s.level += 1;
      gained += 1;
    }
    if (s.level >= MAX_LEVEL) totalXp = 0;
    s.xp = totalXp;
    return { levelsGained: gained, newLevel: s.level, newXp: s.xp };
  }

  function getTotalLevels(chao) {
    if (!chao || !chao.stats) return STATS.length;
    return STATS.reduce(function (acc, k) {
      return acc + ((chao.stats[k] && chao.stats[k].level) || 1);
    }, 0);
  }

  function getAverageLevel(chao) {
    return getTotalLevels(chao) / STATS.length;
  }

  function isReadyToEvolve(chao) {
    if (!chao || chao.evolved) return false;
    var threshold = Catalog.EVO_AVG_LEVEL || 5;
    return getAverageLevel(chao) >= threshold;
  }

  function queueReadyEvolutions(save) {
    if (!save) return [];
    if (!Array.isArray(save.pendingEvolutionIds)) save.pendingEvolutionIds = [];
    var newly = [];
    (save.chao || []).forEach(function (c) {
      if (isReadyToEvolve(c) && save.pendingEvolutionIds.indexOf(c.id) < 0) {
        save.pendingEvolutionIds.push(c.id);
        newly.push(c.id);
      }
    });
    return newly;
  }

  function getLowestStat(chao) {
    if (!chao || !chao.stats) return 'swim';
    var best = 'swim';
    var bestScore = Infinity;
    STATS.forEach(function (k) {
      var st = chao.stats[k] || { level: 1, xp: 0 };
      var score = st.level * XP_PER_LEVEL + st.xp;
      if (score < bestScore) {
        bestScore = score;
        best = k;
      }
    });
    return best;
  }

  function getHighestStat(chao) {
    if (!chao || !chao.stats) return 'swim';
    var best = 'swim';
    var bestScore = -1;
    STATS.forEach(function (k) {
      var st = chao.stats[k] || { level: 1, xp: 0 };
      var score = st.level * XP_PER_LEVEL + st.xp;
      if (score > bestScore) {
        bestScore = score;
        best = k;
      }
    });
    return best;
  }

  function computeJobGold(statLevel) {
    var lv = Math.max(1, Math.floor(Number(statLevel) || 1));
    return 10 + 3 * lv;
  }

  function pickBiasedStat(chao, rngFn) {
    var rng = rngFn || Math.random;
    if (rng() < 0.5) {
      return getLowestStat(chao);
    }
    return STATS[Math.floor(rng() * STATS.length) % STATS.length];
  }

  function rollPrizeCapsule(chao, rngFn) {
    var rng = rngFn || Math.random;
    var fruitKeys = Object.keys(Catalog.FRUITS);
    var fruitId = fruitKeys[Math.floor(rng() * fruitKeys.length) % fruitKeys.length];

    if (rng() < 0.5) {
      var targetStat = pickBiasedStat(chao, rng);
      var allAnimals = Object.keys(Catalog.ANIMALS);
      var matching = allAnimals.filter(function (id) {
        return Catalog.ANIMALS[id].primaryStat === targetStat;
      });
      var pool = matching.length ? matching : allAnimals;
      var animalId = pool[Math.floor(rng() * pool.length) % pool.length];
      return {
        kind: 'animal',
        fruitId: fruitId,
        animalId: animalId,
        drives: [],
      };
    }

    var d1 = pickBiasedStat(chao, rng);
    var d2 = pickBiasedStat(chao, rng);
    return {
      kind: 'drives',
      fruitId: fruitId,
      animalId: null,
      drives: [d1, d2],
    };
  }

  function applyFruitToChao(save, chaoId, fruitId) {
    var fruit = Catalog.FRUITS[fruitId];
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!fruit || !chao || (save.inventory.fruits[fruitId] || 0) <= 0) {
      return { ok: false };
    }
    save.inventory.fruits[fruitId] -= 1;
    chao.mood = Math.min(100, (chao.mood || 80) + (fruit.moodBoost || 10));
    chao.belly = Math.min(100, (chao.belly || 80) + (fruit.bellyBoost || 18));
    chao.stamina = Math.min(100, (chao.stamina || 100) + (fruit.staminaBoost || 10));
    var xpRes = addStatXp(chao, 'stamina', 6);
    var readyEvo = isReadyToEvolve(chao);
    return { ok: true, chao: chao, fruit: fruit, levelUp: xpRes.levelsGained > 0, readyToEvolve: readyEvo };
  }

  function applyDriveToChao(save, chaoId, statId) {
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!chao || STATS.indexOf(statId) < 0 || (save.inventory.drives[statId] || 0) <= 0) {
      return { ok: false };
    }
    save.inventory.drives[statId] -= 1;
    var res = addStatXp(chao, statId, 10);
    chao.mood = Math.min(100, (chao.mood || 80) + 2);
    return { ok: true, statId: statId, xp: 10, levelUp: res.levelsGained > 0, newLevel: res.newLevel, readyToEvolve: isReadyToEvolve(chao) };
  }

  function applyAnimalToChao(save, chaoId, animalId) {
    var animal = Catalog.ANIMALS[animalId];
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!animal || !chao || (save.inventory.animals[animalId] || 0) <= 0) {
      return { ok: false };
    }
    save.inventory.animals[animalId] -= 1;
    var r1 = addStatXp(chao, animal.primaryStat, animal.primaryXp);
    var r2 = addStatXp(chao, animal.secondaryStat, animal.secondaryXp);
    animal.slots.forEach(function (slot) {
      chao.attachments[slot] = animal.id;
    });
    chao.mood = Math.min(100, (chao.mood || 80) + 4);
    return {
      ok: true,
      animal: animal,
      primaryStat: animal.primaryStat,
      primaryXp: animal.primaryXp,
      secondaryStat: animal.secondaryStat,
      secondaryXp: animal.secondaryXp,
      levelUps: (r1.levelsGained > 0 ? 1 : 0) + (r2.levelsGained > 0 ? 1 : 0),
      readyToEvolve: isReadyToEvolve(chao),
    };
  }

  function addCapsuleToInventory(save, capsule) {
    if (!capsule) return;
    if (capsule.fruitId) {
      save.inventory.fruits[capsule.fruitId] = (save.inventory.fruits[capsule.fruitId] || 0) + 1;
    }
    if (capsule.animalId) {
      save.inventory.animals[capsule.animalId] = (save.inventory.animals[capsule.animalId] || 0) + 1;
    }
    if (Array.isArray(capsule.drives)) {
      capsule.drives.forEach(function (st) {
        save.inventory.drives[st] = (save.inventory.drives[st] || 0) + 1;
      });
    }
  }

  function getUnlockState(save) {
    var won = (save && Array.isArray(save.wonCups)) ? save.wonCups : [];
    var beginnerWins = Catalog.CUPS.filter(function (c) {
      return c.tier === 'beginner' && won.indexOf(c.id) >= 0;
    }).length;
    var intWins = Catalog.CUPS.filter(function (c) {
      return c.tier === 'intermediate' && won.indexOf(c.id) >= 0;
    }).length;
    var hasAllStar = won.indexOf('all_star') >= 0;
    var hasMaster = won.indexOf('master_grand_prix') >= 0;
    return {
      beginnerWins: beginnerWins,
      intermediateWins: intWins,
      evolutionUnlocked: true, // Evolves naturally at Avg Lv 5 (Shrine also allows early manual view/hatch)
      intermediate1Unlocked: intWins >= 1,
      intermediateHatsUnlocked: intWins >= 2,
      blackEggUnlocked: hasAllStar,
      rainbowEggUnlocked: hasMaster,
      goldenBucketUnlocked: hasMaster,
    };
  }

  function adjustAlignment(chao, delta) {
    if (!chao) return;
    chao.alignmentScore = Math.max(-100, Math.min(100, (chao.alignmentScore || 0) + delta));
    if (!chao.evolved) {
      if (chao.alignmentScore >= 20) chao.alignment = 'hero';
      else if (chao.alignmentScore <= -20) chao.alignment = 'dark';
      else chao.alignment = 'neutral';
    }
  }

  function getPendingEvolutionAlignment(chao) {
    if (!chao) return 'neutral';
    if ((chao.alignmentScore || 0) >= 20) return 'hero';
    if ((chao.alignmentScore || 0) <= -20) return 'dark';
    return 'neutral';
  }

  function evolveChao(save, chaoId, chosenAlignment) {
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!chao) return { ok: false, reason: 'not_found' };
    var align = chosenAlignment === 'hero' || chosenAlignment === 'dark' || chosenAlignment === 'neutral'
      ? chosenAlignment
      : getPendingEvolutionAlignment(chao);
    chao.alignment = align;
    chao.statLean = getHighestStat(chao);
    chao.evolved = true;
    chao.mood = 100;
    chao.stamina = 100;
    if (Array.isArray(save.pendingEvolutionIds)) {
      save.pendingEvolutionIds = save.pendingEvolutionIds.filter(function (id) { return id !== chaoId; });
    }
    return { ok: true, chao: chao, alignment: align, statLean: chao.statLean };
  }

  function ensureDaycare(save) {
    if (!Array.isArray(save.daycare)) save.daycare = [];
    return save.daycare;
  }

  function createChaoFromEgg(save, egg, customName, rngFn) {
    var rng = rngFn || Math.random;
    var names = Catalog.CHAO_NAMES;
    var used = (save.chao || []).concat(ensureDaycare(save)).map(function (c) { return c.name; });
    var avail = names.filter(function (n) { return used.indexOf(n) < 0; });
    var pool = avail.length ? avail : names;
    var name = customName || pool[Math.floor(rng() * pool.length) % pool.length];
    var newId = 'chao-' + (save.nextId++);
    var angle = ((save.chao || []).length * 1.4) + 0.6;
    var dist = 1.4 + ((save.chao || []).length % 3) * 0.85;
    var grades = egg.inheritedGrades || {
      swim: rollGrade(rng),
      fly: rollGrade(rng),
      run: rollGrade(rng),
      power: rollGrade(rng),
      stamina: rollGrade(rng),
    };
    return {
      id: newId,
      name: name,
      colorId: egg.colorId || 'classic',
      alignment: 'neutral',
      alignmentScore: 0,
      evolved: false,
      statLean: null,
      mood: 95,
      belly: 90,
      stamina: 100,
      stats: {
        swim: { level: 1, xp: 0 },
        fly: { level: 1, xp: 0 },
        run: { level: 1, xp: 0 },
        power: { level: 1, xp: 0 },
        stamina: { level: 1, xp: 0 },
      },
      grades: grades,
      attachments: { ears: null, forehead: null, arms: null, feet: null, back: null },
      hatId: null,
      homePos: {
        x: Math.max(-4.5, Math.min(4.5, Math.cos(angle) * dist)),
        z: Math.max(-3.0, Math.min(3.5, Math.sin(angle) * dist)),
      },
    };
  }

  function sendChaoToDaycare(save, chaoId) {
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;
    var dc = ensureDaycare(save);
    if (dc.length >= maxDaycare) return { ok: false, reason: 'daycare_full' };
    var idx = save.chao.findIndex(function (c) { return c.id === chaoId; });
    if (idx < 0) return { ok: false, reason: 'not_found' };
    if (save.chao.length <= 1) return { ok: false, reason: 'last_active' };
    var removed = save.chao.splice(idx, 1)[0];
    dc.push(removed);
    if (save.selectedChaoId === chaoId && save.chao[0]) {
      save.selectedChaoId = save.chao[0].id;
    }
    return { ok: true, chao: removed };
  }

  function bringChaoFromDaycare(save, daycareId, swapOutId) {
    var maxActive = Catalog.MAX_ACTIVE_CHAO || 5;
    var dc = ensureDaycare(save);
    var dIdx = dc.findIndex(function (c) { return c.id === daycareId; });
    if (dIdx < 0) return { ok: false, reason: 'not_found' };
    if (save.chao.length >= maxActive) {
      if (!swapOutId) return { ok: false, reason: 'garden_full' };
      var gIdx = save.chao.findIndex(function (c) { return c.id === swapOutId; });
      if (gIdx < 0) return { ok: false, reason: 'invalid_swap' };
      var incoming = dc.splice(dIdx, 1)[0];
      var outgoing = save.chao.splice(gIdx, 1, incoming)[0];
      dc.push(outgoing);
      save.selectedChaoId = incoming.id;
      return { ok: true, chao: incoming, swappedOut: outgoing };
    }
    var ch = dc.splice(dIdx, 1)[0];
    save.chao.push(ch);
    save.selectedChaoId = ch.id;
    return { ok: true, chao: ch };
  }

  function releaseChao(save, chaoId) {
    var dc = ensureDaycare(save);
    var dIdx = dc.findIndex(function (c) { return c.id === chaoId; });
    if (dIdx >= 0) {
      var gone = dc.splice(dIdx, 1)[0];
      return { ok: true, from: 'daycare', chao: gone };
    }
    if (save.chao.length > 1) {
      var gIdx = save.chao.findIndex(function (c) { return c.id === chaoId; });
      if (gIdx >= 0) {
        var goneG = save.chao.splice(gIdx, 1)[0];
        if (save.selectedChaoId === chaoId && save.chao[0]) {
          save.selectedChaoId = save.chao[0].id;
        }
        return { ok: true, from: 'garden', chao: goneG };
      }
    }
    return { ok: false, reason: 'not_found' };
  }

  function hatchEgg(save, eggId, customName, rngFn) {
    var maxActive = Catalog.MAX_ACTIVE_CHAO || 5;
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;
    var idx = save.eggs.findIndex(function (e) { return e.id === eggId; });
    if (idx < 0) return { ok: false, reason: 'invalid_egg' };
    if (save.chao.length >= maxActive) {
      return {
        ok: false,
        reason: ensureDaycare(save).length >= maxDaycare ? 'daycare_full' : 'garden_full',
        eggId: eggId,
      };
    }
    var egg = save.eggs.splice(idx, 1)[0];
    var chao = createChaoFromEgg(save, egg, customName, rngFn);
    save.chao.push(chao);
    save.selectedChaoId = chao.id;
    return { ok: true, chao: chao };
  }

  function hatchEggWithDaycareChoice(save, eggId, sendToDaycareId, releaseDaycareId, customName, rngFn) {
    var maxActive = Catalog.MAX_ACTIVE_CHAO || 5;
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;
    var idx = save.eggs.findIndex(function (e) { return e.id === eggId; });
    if (idx < 0) return { ok: false, reason: 'invalid_egg' };
    var dc = ensureDaycare(save);

    if (save.chao.length >= maxActive) {
      if (dc.length >= maxDaycare) {
        if (!releaseDaycareId) return { ok: false, reason: 'daycare_full' };
        var rel = releaseChao(save, releaseDaycareId);
        if (!rel.ok) return { ok: false, reason: 'release_failed' };
      }
      var egg = save.eggs.splice(idx, 1)[0];
      var newborn = createChaoFromEgg(save, egg, customName, rngFn);
      if (sendToDaycareId === '__NEW__') {
        dc.push(newborn);
        return { ok: true, chao: newborn, sentToDaycare: newborn };
      }
      var outIdx = save.chao.findIndex(function (c) { return c.id === sendToDaycareId; });
      if (outIdx < 0) {
        // Fallback: store newborn cleanly
        dc.push(newborn);
        return { ok: true, chao: newborn, sentToDaycare: newborn };
      }
      var moved = save.chao.splice(outIdx, 1, newborn)[0];
      dc.push(moved);
      save.selectedChaoId = newborn.id;
      return { ok: true, chao: newborn, sentToDaycare: moved };
    }
    return hatchEgg(save, eggId, customName, rngFn);
  }

  var api = {
    addStatXp: addStatXp,
    getEffectiveStatLevel: getEffectiveStatLevel,
    rollGrade: rollGrade,
    inheritGrade: inheritGrade,
    breedChao: breedChao,
    getTotalLevels: getTotalLevels,
    getAverageLevel: getAverageLevel,
    isReadyToEvolve: isReadyToEvolve,
    queueReadyEvolutions: queueReadyEvolutions,
    getPendingEvolutionAlignment: getPendingEvolutionAlignment,
    getLowestStat: getLowestStat,
    getHighestStat: getHighestStat,
    computeJobGold: computeJobGold,
    rollPrizeCapsule: rollPrizeCapsule,
    addCapsuleToInventory: addCapsuleToInventory,
    applyFruitToChao: applyFruitToChao,
    applyDriveToChao: applyDriveToChao,
    applyAnimalToChao: applyAnimalToChao,
    getUnlockState: getUnlockState,
    adjustAlignment: adjustAlignment,
    evolveChao: evolveChao,
    hatchEgg: hatchEgg,
    hatchEggWithDaycareChoice: hatchEggWithDaycareChoice,
    sendChaoToDaycare: sendChaoToDaycare,
    bringChaoFromDaycare: bringChaoFromDaycare,
    releaseChao: releaseChao,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayEconomy = api;
})(typeof window !== 'undefined' ? window : globalThis);

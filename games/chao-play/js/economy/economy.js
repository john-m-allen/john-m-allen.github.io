/* Chao Play — Stats, Leveling, Single-Item Prize Capsules, Egg Timer, Slow Alignment, Breeding & Clinic Anims */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;

  var STATS = Catalog.STATS;
  var XP_PER_LEVEL = Catalog.XP_PER_LEVEL || 40;
  var MAX_LEVEL = Catalog.MAX_LEVEL || 20;
  var HERO_THRESHOLD = Catalog.HERO_THRESHOLD || 80;
  var DARK_THRESHOLD = Catalog.DARK_THRESHOLD || -80;
  var EGG_HATCH_MS = Catalog.EGG_HATCH_MS || 60000;
  var HELPER_MORPH_THRESHOLD = 100;

  function resolveHelperInfluence(chao) {
    if (!chao) return null;
    if (!chao.helperFeedCounts || typeof chao.helperFeedCounts !== 'object') chao.helperFeedCounts = {};
    if (!Array.isArray(chao.helperReached100Order)) chao.helperReached100Order = [];
    var counts = chao.helperFeedCounts;
    var order = chao.helperReached100Order;
    Object.keys(counts).forEach(function (hid) {
      if ((counts[hid] || 0) >= HELPER_MORPH_THRESHOLD && order.indexOf(hid) < 0) {
        order.push(hid);
      }
    });
    var bestHid = null;
    var bestCount = HELPER_MORPH_THRESHOLD - 1;
    order.forEach(function (hid) {
      var c = counts[hid] || 0;
      if (c > bestCount) {
        bestCount = c;
        bestHid = hid;
      }
    });
    chao.helperInfluenceId = bestHid;
    return bestHid;
  }

  function getEffectiveStatLevel(chao, statId) {
    if (!chao || !chao.stats || !chao.stats[statId]) return 1;
    var st = chao.stats[statId];
    var rawLv = (st.level || 1) + (st.xp || 0) / XP_PER_LEVEL;
    var gradeId = (chao.grades && chao.grades[statId]) || 'C';
    var gradeMeta = (Catalog.GRADE_META && Catalog.GRADE_META[gradeId]) || { mult: 1.0 };
    var evoBuff = chao.evolved ? (Catalog.EVO_HIDDEN_BUFF || 1.20) : 1.0;
    return rawLv * gradeMeta.mult * evoBuff;
  }

  function rollGradeWithFloor(floorIndex, rngFn) {
    var rng = rngFn || Math.random;
    var order = Catalog.GRADE_ORDER || ['E', 'D', 'C', 'B', 'A', 'S'];
    var weights = Catalog.GRADE_WEIGHTS || { E: 30, D: 30, C: 20, B: 13, A: 5, S: 2 };
    var minIdx = Math.max(0, Math.min(order.length - 1, Math.floor(Number(floorIndex) || 0)));
    var eligible = [];
    var total = 0;
    for (var i = minIdx; i < order.length; i++) {
      var g = order[i];
      var w = weights[g] || 0;
      if (w > 0) {
        eligible.push({ grade: g, weight: w });
        total += w;
      }
    }
    if (eligible.length === 0 || total <= 0) return order[minIdx];
    var pick = rng() * total;
    var acc = 0;
    for (var j = 0; j < eligible.length; j++) {
      acc += eligible[j].weight;
      if (pick < acc) return eligible[j].grade;
    }
    return eligible[eligible.length - 1].grade;
  }

  function rollGrade(rngFn) {
    return rollGradeWithFloor(0, rngFn);
  }

  function rollExpression(rngFn) {
    var rng = rngFn || Math.random;
    var list = Catalog.EXPRESSIONS || [{ id: 'big_smile' }];
    var pick = list[Math.floor(rng() * list.length) % list.length];
    return pick.id;
  }

  function getExpressionLabel(exprId) {
    var list = Catalog.EXPRESSIONS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === exprId) return list[i].label;
    }
    return 'Happy';
  }

  function isEggReadyToHatch(egg, nowMs) {
    if (!egg) return false;
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var laid = Number(egg.laidAtMs);
    if (!Number.isFinite(laid) || laid <= 0) return true;
    return (now - laid) >= EGG_HATCH_MS;
  }

  function getEggRemainingSec(egg, nowMs) {
    if (!egg) return 0;
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var laid = Number(egg.laidAtMs);
    if (!Number.isFinite(laid) || laid <= 0) return 0;
    var remMs = EGG_HATCH_MS - (now - laid);
    return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
  }

  function getBreedFloorIndex(gradeA, gradeB) {
    var order = Catalog.GRADE_ORDER || ['E', 'D', 'C', 'B', 'A', 'S'];
    var ia = Math.max(0, order.indexOf(gradeA || 'E'));
    var ib = Math.max(0, order.indexOf(gradeB || 'E'));
    return Math.max(0, Math.floor((ia + ib) / 2) - 1);
  }

  function inheritGrade(gradeA, gradeB, rngFn) {
    return rollGradeWithFloor(getBreedFloorIndex(gradeA, gradeB), rngFn);
  }

  function resolveParentColor(parent) {
    if (Catalog.resolveColorData) {
      var resolved = Catalog.resolveColorData(parent);
      return {
        baseRgb: [resolved.baseRgb[0], resolved.baseRgb[1], resolved.baseRgb[2]],
        isRainbow: Boolean(resolved.isRainbow),
        colorId: (parent && parent.colorId) || 'classic',
      };
    }
    return { baseRgb: [77, 208, 225], isRainbow: Boolean(parent && parent.isRainbow), colorId: (parent && parent.colorId) || 'classic' };
  }

  function inheritColor(parentA, parentB, rngFn) {
    var rng = rngFn || Math.random;
    var pa = resolveParentColor(parentA);
    var pb = resolveParentColor(parentB);
    var r = rng();
    if (r < 1 / 3) {
      return { baseRgb: [pa.baseRgb[0], pa.baseRgb[1], pa.baseRgb[2]], isRainbow: pa.isRainbow, colorId: pa.isRainbow ? 'rainbow' : pa.colorId };
    }
    if (r < 2 / 3) {
      return { baseRgb: [pb.baseRgb[0], pb.baseRgb[1], pb.baseRgb[2]], isRainbow: pb.isRainbow, colorId: pb.isRainbow ? 'rainbow' : pb.colorId };
    }
    // Hybrid roll: Rainbow cannot be RGB-averaged
    if (pa.isRainbow || pb.isRainbow) {
      return { baseRgb: [255, 110, 199], isRainbow: true, colorId: 'rainbow' };
    }
    return {
      baseRgb: [
        Math.floor((pa.baseRgb[0] + pb.baseRgb[0]) / 2),
        Math.floor((pa.baseRgb[1] + pb.baseRgb[1]) / 2),
        Math.floor((pa.baseRgb[2] + pb.baseRgb[2]) / 2),
      ],
      isRainbow: false,
      colorId: 'hybrid',
    };
  }

  function canChaoBreed(chao) {
    return Boolean(chao && chao.evolved === true);
  }

  function getEligibleBreedPartners(save, chaoId) {
    if (!save || !Array.isArray(save.chao)) return [];
    var me = save.chao.find(function (c) { return c.id === chaoId; });
    if (!canChaoBreed(me)) return [];
    return save.chao.filter(function (c) {
      return c.id !== chaoId && canChaoBreed(c);
    });
  }

  function breedChao(save, parentAId, parentBId, rngFn, nowMs) {
    var rng = rngFn || Math.random;
    if (!save || !Array.isArray(save.eggs) || save.eggs.length >= 6) {
      return { ok: false, reason: 'nest_full' };
    }
    var a = save.chao.find(function (c) { return c.id === parentAId; });
    var b = save.chao.find(function (c) { return c.id === parentBId; });
    if (!a || !b || a.id === b.id) return { ok: false, reason: 'invalid' };
    if (!canChaoBreed(a) || !canChaoBreed(b)) {
      return { ok: false, reason: 'not_ready' };
    }
    var inherited = {};
    STATS.forEach(function (k) {
      inherited[k] = inheritGrade(a.grades && a.grades[k], b.grades && b.grades[k], rng);
    });
    var inheritedColor = inheritColor(a, b, rng);
    var egg = {
      id: 'egg-' + (save.nextId++),
      colorId: inheritedColor.colorId,
      baseRgb: inheritedColor.baseRgb,
      isRainbow: inheritedColor.isRainbow,
      slotIndex: save.eggs.length,
      laidAtMs: Number.isFinite(nowMs) ? nowMs : Date.now(),
      inheritedGrades: inherited,
    };
    save.eggs.push(egg);
    return { ok: true, egg: egg, inheritedGrades: inherited, inheritedColor: inheritedColor };
  }

  function gradeAtLeast(grade, minGrade) {
    var order = Catalog.GRADE_ORDER || ['E', 'D', 'C', 'B', 'A', 'S'];
    return order.indexOf(grade || 'C') >= order.indexOf(minGrade || 'B');
  }

  // Returns unlocked Doctor Clinic animations without exposing % modifiers or evolution rules
  function getClinicAnimations(chao) {
    var list = Catalog.CLINIC_ANIMS || [];
    var grades = (chao && chao.grades) || {};
    var score = (chao && chao.alignmentScore) || 0;
    return list.map(function (anim) {
      var unlocked = false;
      if (anim.unlockType === 'always') {
        unlocked = true;
      } else if (anim.unlockType === 'grade') {
        unlocked = gradeAtLeast(grades[anim.stat], anim.minGrade);
      } else if (anim.unlockType === 'grade_any') {
        unlocked = (anim.stats || []).some(function (s) {
          return gradeAtLeast(grades[s], anim.minGrade);
        });
      } else if (anim.unlockType === 'kind') {
        unlocked = score >= (anim.minScore || 20);
      } else if (anim.unlockType === 'fierce') {
        unlocked = score <= (anim.maxScore || -20);
      }
      return {
        id: anim.id,
        label: anim.label,
        unlocked: unlocked,
      };
    });
  }

  function ensureChaoClasses(chao) {
    if (!chao) return { unlockedClasses: [], completedClasses: [], unseenClasses: [] };
    var starters = Catalog.STARTER_CLASSES || ['band', 'archeology', 'choir'];
    if (!Array.isArray(chao.unlockedClasses)) chao.unlockedClasses = [];
    if (!Array.isArray(chao.completedClasses)) chao.completedClasses = [];
    if (!Array.isArray(chao.unseenClasses)) chao.unseenClasses = [];
    starters.forEach(function (id) {
      if (chao.unlockedClasses.indexOf(id) < 0) chao.unlockedClasses.push(id);
    });
    return chao;
  }

  function getAvailableClasses(chao) {
    if (!chao) return [];
    ensureChaoClasses(chao);
    return chao.unlockedClasses.filter(function (id) {
      return chao.completedClasses.indexOf(id) < 0 && (!Catalog.CLASS_MAP || Boolean(Catalog.CLASS_MAP[id]));
    });
  }

  function unlockClassesForLevel(chao) {
    if (!chao) return [];
    ensureChaoClasses(chao);
    var totalLv = getTotalLevels(chao);
    var milestones = Catalog.CLASS_LEVEL_MILESTONES || [];
    var newly = [];
    for (var i = 0; i < milestones.length; i++) {
      var m = milestones[i];
      if (totalLv >= m.totalLevels) {
        for (var j = 0; j < m.classes.length; j++) {
          var cid = m.classes[j];
          if (chao.unlockedClasses.indexOf(cid) < 0) {
            chao.unlockedClasses.push(cid);
            if (chao.completedClasses.indexOf(cid) < 0 && chao.unseenClasses.indexOf(cid) < 0) {
              chao.unseenClasses.push(cid);
            }
            newly.push(cid);
          }
        }
      }
    }
    return newly;
  }

  function unlockNextCupClass(chao) {
    if (!chao) return null;
    ensureChaoClasses(chao);
    var order = Catalog.CLASS_CUP_ORDER || Catalog.HIDDEN_CLASSES || [];
    for (var i = 0; i < order.length; i++) {
      var cid = order[i];
      if (chao.unlockedClasses.indexOf(cid) < 0) {
        chao.unlockedClasses.push(cid);
        if (chao.completedClasses.indexOf(cid) < 0 && chao.unseenClasses.indexOf(cid) < 0) {
          chao.unseenClasses.push(cid);
        }
        return cid;
      }
    }
    return null;
  }

  function completeClass(chao, classId) {
    if (!chao || !classId) return { ok: false };
    ensureChaoClasses(chao);
    if (chao.unlockedClasses.indexOf(classId) < 0) return { ok: false, reason: 'locked' };
    var already = chao.completedClasses.indexOf(classId) >= 0;
    if (!already) {
      chao.completedClasses.push(classId);
    }
    chao.unseenClasses = chao.unseenClasses.filter(function (id) { return id !== classId; });
    return { ok: true, alreadyCompleted: already, classId: classId };
  }

  function markClassesSeen(chao) {
    if (!chao) return;
    ensureChaoClasses(chao);
    chao.unseenClasses = [];
  }

  function getTotalUnseenClasses(save) {
    if (!save || !Array.isArray(save.chao)) return 0;
    var count = 0;
    save.chao.forEach(function (c) {
      if (c && Array.isArray(c.unseenClasses)) count += c.unseenClasses.length;
    });
    return count;
  }

  function addStatXp(chao, statId, amount) {
    if (!chao || !chao.stats || !chao.stats[statId]) {
      return { levelsGained: 0, newLevel: 1, newXp: 0, newlyUnlockedClasses: [] };
    }
    var s = chao.stats[statId];
    var add = Math.max(0, Math.floor(Number(amount) || 0));
    if (s.level >= MAX_LEVEL) {
      s.xp = 0;
      return { levelsGained: 0, newLevel: s.level, newXp: 0, newlyUnlockedClasses: [] };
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
    var newlyUnlockedClasses = gained > 0 ? unlockClassesForLevel(chao) : [];
    return { levelsGained: gained, newLevel: s.level, newXp: s.xp, newlyUnlockedClasses: newlyUnlockedClasses };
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

  function computeJobGold(statLevel, gradeId) {
    var lv = Math.max(1, Math.floor(Number(statLevel) || 1));
    var gm = gradeId && Catalog.GRADE_META ? Catalog.GRADE_META[gradeId] : null;
    var mult = gm && typeof gm.mult === 'number' ? gm.mult : 1.0;
    return Math.floor((10 + lv) * mult);
  }

  function pickBiasedStat(chao, rngFn) {
    var rng = rngFn || Math.random;
    if (rng() < 0.5) return getLowestStat(chao);
    return STATS[Math.floor(rng() * STATS.length) % STATS.length];
  }

  function getJobRewardPool(jobId, goldEarned) {
    var genericFruits = Object.keys(Catalog.FRUITS);
    var genericDrives = STATS.slice();
    var jp = (jobId && Catalog.JOB_REWARD_POOLS) ? Catalog.JOB_REWARD_POOLS[jobId] : null;
    if (!jp) {
      return {
        fruits: genericFruits,
        drives: genericDrives,
        commonAnimals: Object.keys(Catalog.ANIMALS).filter(function (id) { return !Catalog.ANIMALS[id].rare; }),
        rareAnimal: null,
        rareUnlocked: false,
      };
    }
    var rareUnlocked = Number(goldEarned) >= 30 && Boolean(jp.rareAnimal);
    return {
      fruits: genericFruits,
      drives: genericDrives,
      commonAnimals: jp.commonAnimals.slice(),
      rareAnimal: jp.rareAnimal || null,
      rareUnlocked: rareUnlocked,
    };
  }

  // Job prize capsule awards EXACTLY 1 item from generic pool (fruits/drives) + activity-exclusive animals (rare at 30+ gold!)
  function rollPrizeCapsule(chao, rngFn, jobId, goldEarned) {
    var rng = rngFn || Math.random;
    var r = rng();
    var poolInfo = getJobRewardPool(jobId, goldEarned);
    var fruitCutoff = jobId ? 0.30 : 0.34;
    var animalCutoff = jobId ? 0.72 : 0.67;

    if (r < fruitCutoff) {
      var fruitKeys = poolInfo.fruits;
      var fruitId = fruitKeys[Math.floor(rng() * fruitKeys.length) % fruitKeys.length];
      return {
        kind: 'fruit',
        itemId: fruitId,
        fruitId: fruitId,
        animalId: null,
        driveStat: null,
        drives: [],
      };
    }
    if (r < animalCutoff) {
      var animalId = null;
      if (poolInfo.rareUnlocked && poolInfo.rareAnimal && rng() < 0.25) {
        animalId = poolInfo.rareAnimal;
      } else if (jobId && poolInfo.commonAnimals.length > 0) {
        animalId = poolInfo.commonAnimals[Math.floor(rng() * poolInfo.commonAnimals.length) % poolInfo.commonAnimals.length];
      } else {
        var targetStat = pickBiasedStat(chao, rng);
        var commonAll = poolInfo.commonAnimals;
        var matching = commonAll.filter(function (id) {
          return Catalog.ANIMALS[id] && Catalog.ANIMALS[id].primaryStat === targetStat;
        });
        var pickPool = matching.length ? matching : commonAll;
        animalId = pickPool[Math.floor(rng() * pickPool.length) % pickPool.length];
      }
      return {
        kind: 'animal',
        itemId: animalId,
        fruitId: null,
        animalId: animalId,
        driveStat: null,
        drives: [],
      };
    }
    var driveStat = (jobId && Catalog.JOB_REWARD_POOLS && Catalog.JOB_REWARD_POOLS[jobId] && rng() < 0.5)
      ? Catalog.JOB_REWARD_POOLS[jobId].stat
      : pickBiasedStat(chao, rng);
    return {
      kind: 'drive',
      itemId: driveStat,
      fruitId: null,
      animalId: null,
      driveStat: driveStat,
      drives: [driveStat],
    };
  }

  function applyFruitToChao(save, chaoId, fruitId, sourceMeta) {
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
    var src = (sourceMeta && sourceMeta.source === 'helper') ? 'helper' : 'player';
    var hId = (sourceMeta && sourceMeta.helperId) ? String(sourceMeta.helperId) : null;
    var helperFeedCount = 0;
    var helperInfluenceChanged = false;
    if (src === 'helper' && hId) {
      if (!chao.helperFeedCounts || typeof chao.helperFeedCounts !== 'object') chao.helperFeedCounts = {};
      if (!Array.isArray(chao.helperReached100Order)) chao.helperReached100Order = [];
      var prevInfluence = chao.helperInfluenceId || null;
      helperFeedCount = (chao.helperFeedCounts[hId] || 0) + 1;
      chao.helperFeedCounts[hId] = helperFeedCount;
      if (helperFeedCount >= HELPER_MORPH_THRESHOLD && chao.helperReached100Order.indexOf(hId) < 0) {
        chao.helperReached100Order.push(hId);
      }
      var nextInfluence = resolveHelperInfluence(chao);
      helperInfluenceChanged = nextInfluence !== prevInfluence;
    }
    chao.lastFedBy = {
      source: src,
      helperId: hId,
      itemId: fruitId,
      at: Date.now(),
    };
    return {
      ok: true,
      chao: chao,
      fruit: fruit,
      source: chao.lastFedBy,
      helperFeedCount: helperFeedCount,
      helperInfluenceId: chao.helperInfluenceId || null,
      helperInfluenceChanged: helperInfluenceChanged,
      levelUp: xpRes.levelsGained > 0,
      newlyUnlockedClasses: xpRes.newlyUnlockedClasses || [],
      readyToEvolve: isReadyToEvolve(chao),
    };
  }

  function applyDriveToChao(save, chaoId, statId) {
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!chao || STATS.indexOf(statId) < 0 || (save.inventory.drives[statId] || 0) <= 0) {
      return { ok: false };
    }
    save.inventory.drives[statId] -= 1;
    var res = addStatXp(chao, statId, 10);
    chao.mood = Math.min(100, (chao.mood || 80) + 2);
    return { ok: true, statId: statId, xp: 10, levelUp: res.levelsGained > 0, newLevel: res.newLevel, newlyUnlockedClasses: res.newlyUnlockedClasses || [], readyToEvolve: isReadyToEvolve(chao) };
  }

  function applyAnimalToChao(save, chaoId, animalId, rngFn) {
    var rng = rngFn || Math.random;
    var animal = Catalog.ANIMALS[animalId];
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!animal || !chao || (save.inventory.animals[animalId] || 0) <= 0) {
      return { ok: false };
    }
    save.inventory.animals[animalId] -= 1;
    var r1 = addStatXp(chao, animal.primaryStat, animal.primaryXp);
    var r2 = addStatXp(chao, animal.secondaryStat, animal.secondaryXp);
    var newlyClasses = (r1.newlyUnlockedClasses || []).concat(r2.newlyUnlockedClasses || []);
    if (!chao.attachments || typeof chao.attachments !== 'object') {
      chao.attachments = { head: null, body: null, hands: null, feet: null, tail: null };
    }
    // 1/5 (20%) chance per animal to change 1 aspect slot (overwriting existing part in that slot!)
    var changedSlot = null;
    var modSlots = Array.isArray(animal.modifiers) && animal.modifiers.length > 0
      ? animal.modifiers
      : ['head', 'body', 'tail'];
    if (rng() < 0.2) {
      changedSlot = modSlots[Math.floor(rng() * modSlots.length) % modSlots.length];
      chao.attachments[changedSlot] = animal.id;
    }
    chao.mood = Math.min(100, (chao.mood || 80) + 4);
    return {
      ok: true,
      animal: animal,
      primaryStat: animal.primaryStat,
      primaryXp: animal.primaryXp,
      secondaryStat: animal.secondaryStat,
      secondaryXp: animal.secondaryXp,
      changedSlot: changedSlot,
      levelUps: (r1.levelsGained > 0 ? 1 : 0) + (r2.levelsGained > 0 ? 1 : 0),
      newlyUnlockedClasses: Array.from(new Set(newlyClasses)),
      readyToEvolve: isReadyToEvolve(chao),
    };
  }

  function addCapsuleToInventory(save, capsule) {
    if (!capsule || !save || !save.inventory) return;
    if (capsule.kind === 'fruit' && capsule.fruitId) {
      save.inventory.fruits[capsule.fruitId] = (save.inventory.fruits[capsule.fruitId] || 0) + 1;
      return;
    }
    if (capsule.kind === 'animal' && capsule.animalId) {
      save.inventory.animals[capsule.animalId] = (save.inventory.animals[capsule.animalId] || 0) + 1;
      return;
    }
    if (capsule.kind === 'drive' && capsule.driveStat) {
      save.inventory.drives[capsule.driveStat] = (save.inventory.drives[capsule.driveStat] || 0) + 1;
      return;
    }
    // Defensive legacy fallback (still max 1 item)
    if (capsule.fruitId) {
      save.inventory.fruits[capsule.fruitId] = (save.inventory.fruits[capsule.fruitId] || 0) + 1;
    } else if (capsule.animalId) {
      save.inventory.animals[capsule.animalId] = (save.inventory.animals[capsule.animalId] || 0) + 1;
    } else if (Array.isArray(capsule.drives) && capsule.drives[0]) {
      save.inventory.drives[capsule.drives[0]] = (save.inventory.drives[capsule.drives[0]] || 0) + 1;
    }
  }

  function getUnlockState(save) {
    var won = (save && Array.isArray(save.wonCups)) ? save.wonCups : [];
    var totalWins = won.length;
    var highestLevelWon = 0;
    Catalog.CUPS.forEach(function (c) {
      if (won.indexOf(c.id) >= 0 && (c.level || 0) > highestLevelWon) {
        highestLevelWon = c.level;
      }
    });
    // Support legacy cup ids softly
    var hasLegacyAllStar = won.indexOf('all_star') >= 0;
    var hasLegacyMaster = won.indexOf('master_grand_prix') >= 0;
    return {
      totalWins: totalWins,
      highestLevelWon: highestLevelWon,
      beginnerWins: totalWins,
      intermediateWins: Math.floor(totalWins / 2),
      evolutionUnlocked: true,
      intermediate1Unlocked: totalWins >= 2,
      intermediateHatsUnlocked: totalWins >= 4,
      blackEggUnlocked: highestLevelWon >= 6 || hasLegacyAllStar,
      rainbowEggUnlocked: highestLevelWon >= 8 || hasLegacyMaster,
      goldenBucketUnlocked: highestLevelWon >= 8 || hasLegacyMaster,
    };
  }

  function adjustAlignment(chao, delta) {
    if (!chao) return;
    chao.alignmentScore = Math.max(-100, Math.min(100, (chao.alignmentScore || 0) + delta));
    if (!chao.evolved) {
      if (chao.alignmentScore >= HERO_THRESHOLD) chao.alignment = 'hero';
      else if (chao.alignmentScore <= DARK_THRESHOLD) chao.alignment = 'dark';
      else chao.alignment = 'neutral';
    }
  }

  function getPendingEvolutionAlignment(chao) {
    if (!chao) return 'neutral';
    if ((chao.alignmentScore || 0) >= HERO_THRESHOLD) return 'hero';
    if ((chao.alignmentScore || 0) <= DARK_THRESHOLD) return 'dark';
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
    var eggColor = resolveParentColor(egg);
    var tieDyePattern = (eggColor.isRainbow && Catalog.generateTieDyePattern)
      ? Catalog.generateTieDyePattern(rng)
      : null;
    return {
      id: newId,
      name: name,
      colorId: egg.colorId || (eggColor.isRainbow ? 'rainbow' : 'classic'),
      baseRgb: eggColor.baseRgb,
      isRainbow: eggColor.isRainbow,
      tieDyePattern: tieDyePattern,
      helperFeedCounts: {},
      helperReached100Order: [],
      helperInfluenceId: null,
      expression: rollExpression(rng),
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
      attachments: { head: null, body: null, hands: null, feet: null, tail: null },
      hatId: null,
      unlockedClasses: (Catalog.STARTER_CLASSES || ['band', 'archeology', 'choir']).slice(),
      completedClasses: [],
      unseenClasses: [],
      homePos: {
        x: Math.max(-4.0, Math.min(4.0, Math.cos(angle) * dist)),
        z: Math.max(-2.6, Math.min(3.2, Math.sin(angle) * dist)),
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
    rollGradeWithFloor: rollGradeWithFloor,
    getBreedFloorIndex: getBreedFloorIndex,
    inheritColor: inheritColor,
    rollExpression: rollExpression,
    getExpressionLabel: getExpressionLabel,
    isEggReadyToHatch: isEggReadyToHatch,
    getEggRemainingSec: getEggRemainingSec,
    inheritGrade: inheritGrade,
    canChaoBreed: canChaoBreed,
    getEligibleBreedPartners: getEligibleBreedPartners,
    breedChao: breedChao,
    getClinicAnimations: getClinicAnimations,
    ensureChaoClasses: ensureChaoClasses,
    getAvailableClasses: getAvailableClasses,
    unlockClassesForLevel: unlockClassesForLevel,
    unlockNextCupClass: unlockNextCupClass,
    completeClass: completeClass,
    markClassesSeen: markClassesSeen,
    getTotalUnseenClasses: getTotalUnseenClasses,
    getTotalLevels: getTotalLevels,
    getAverageLevel: getAverageLevel,
    isReadyToEvolve: isReadyToEvolve,
    queueReadyEvolutions: queueReadyEvolutions,
    getPendingEvolutionAlignment: getPendingEvolutionAlignment,
    getLowestStat: getLowestStat,
    getHighestStat: getHighestStat,
    computeJobGold: computeJobGold,
    getJobRewardPool: getJobRewardPool,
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
    resolveHelperInfluence: resolveHelperInfluence,
    HELPER_MORPH_THRESHOLD: HELPER_MORPH_THRESHOLD,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayEconomy = api;
})(typeof window !== 'undefined' ? window : globalThis);

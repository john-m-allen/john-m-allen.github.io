/* Chao Play — Competitions (4 Categories x 8 Levels: Run, Swim, Circular Karate Arena, Cliff Sky Flight) */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;
  var Economy = (typeof module !== 'undefined' && module.exports)
    ? require('../economy/economy.js')
    : root.ChaoPlayEconomy;

  function getAllCups() {
    return Catalog.ALL_CUPS || Catalog.CUPS;
  }

  function getAllCupCategories() {
    return Catalog.ALL_CUP_CATEGORIES || Catalog.CUP_CATEGORIES;
  }

  function getCupById(cupId) {
    return getAllCups().find(function (c) { return c.id === cupId; }) || null;
  }

  function getCategoryById(categoryId) {
    return getAllCupCategories().find(function (c) { return c.id === categoryId; }) || null;
  }

  function getCupsByCategory(categoryId) {
    return getAllCups().filter(function (c) { return c.categoryId === categoryId; })
      .sort(function (a, b) { return a.level - b.level; });
  }

  function isAllBaseCupsCleared(save) {
    var won = (save && Array.isArray(save.wonCups)) ? save.wonCups : [];
    var baseCups = Catalog.CUPS || [];
    if (baseCups.length === 0) return false;
    return baseCups.every(function (c) { return won.indexOf(c.id) >= 0; });
  }

  function isMasterCupUnlocked(save) {
    if (!save) return false;
    return Boolean(save.masterCupUnlocked) || isAllBaseCupsCleared(save);
  }

  function isGrandMasterCupUnlocked(save) {
    if (!save) return false;
    var won = Array.isArray(save.wonCups) ? save.wonCups : [];
    return Boolean(save.grandMasterCupUnlocked) || won.indexOf('master_1') >= 0;
  }

  function getVisibleCupCategories(save) {
    var list = (Catalog.CUP_CATEGORIES || []).slice();
    var secrets = Catalog.SECRET_CUP_CATEGORIES || [];
    if (isMasterCupUnlocked(save)) {
      var mCat = secrets.find(function (c) { return c.id === 'master'; });
      if (mCat) list.push(mCat);
    }
    if (isGrandMasterCupUnlocked(save)) {
      var gmCat = secrets.find(function (c) { return c.id === 'grand_master'; });
      if (gmCat) list.push(gmCat);
    }
    return list;
  }

  function isCupLevelUnlocked(save, cupId) {
    var cup = getCupById(cupId);
    if (!cup) return false;
    if (cup.categoryId === 'master' || cup.id === 'master_1') {
      return isMasterCupUnlocked(save);
    }
    if (cup.categoryId === 'grand_master' || cup.id === 'grand_master_1') {
      return isGrandMasterCupUnlocked(save);
    }
    if (cup.level <= 1) return true;
    var won = (save && Array.isArray(save.wonCups)) ? save.wonCups : [];
    var prevId = cup.categoryId + '_' + (cup.level - 1);
    return won.indexOf(prevId) >= 0;
  }

  function isFirstClearEligible(save, chao, cup) {
    if (!cup) return false;
    if (cup.categoryId === 'master' || cup.id === 'master_1') {
      return !(chao && (chao.firstClearMaster || (chao.trophies && chao.trophies.medal)));
    }
    if (cup.categoryId === 'grand_master' || cup.id === 'grand_master_1') {
      return !(chao && (chao.firstClearGrandMaster || (chao.trophies && chao.trophies.belt)));
    }
    var claimed = (save && Array.isArray(save.claimedFirstClearCups)) ? save.claimedFirstClearCups : [];
    return claimed.indexOf(cup.id) < 0;
  }

  function getFirstClearRewardInfo(save, chao, cup) {
    var baseGold = cup ? (cup.goldReward || 30) : 0;
    var eligible = isFirstClearEligible(save, chao, cup);
    return {
      baseGold: baseGold,
      isFirstClear: eligible,
      multiplier: eligible ? 5 : 1,
      amount: eligible ? baseGold * 5 : baseGold,
    };
  }

  var QUAD_LEGS = [
    { id: 'run', leg: 'run', stat: 'run', start: 0, end: 25 },
    { id: 'climb', leg: 'climb', stat: 'power', start: 25, end: 50 },
    { id: 'run', leg: 'run', subId: 'cliff_run', stat: 'run', start: 50, end: 58 },
    { id: 'fly', leg: 'fly', stat: 'fly', start: 58, end: 77 },
    { id: 'swim', leg: 'swim', stat: 'swim', start: 77, end: 100 },
  ];

  function quadLegSpeed(statLevel) {
    var lv = Math.max(1, Number(statLevel) || 1);
    return 2.0 + lv * 0.20;
  }

  function getQuadLegAtProg(prog) {
    var p = Math.max(0, Math.min(100, Number(prog) || 0));
    for (var i = 0; i < QUAD_LEGS.length; i++) {
      var lg = QUAD_LEGS[i];
      if (p < lg.end || i === QUAD_LEGS.length - 1) return lg;
    }
    return QUAD_LEGS[QUAD_LEGS.length - 1];
  }

  function estimateQuadRaceTimes(statLevels) {
    var s = statLevels || {};
    var legs = QUAD_LEGS.map(function (lg) {
      var lv = Math.max(1, Number(s[lg.stat]) || 1);
      var spd = quadLegSpeed(lv);
      var span = lg.end - lg.start;
      var sec = span / spd;
      return { id: lg.id, leg: lg.leg, subId: lg.subId || lg.id, stat: lg.stat, level: lv, speed: spd, seconds: sec };
    });
    var total = legs.reduce(function (acc, item) { return acc + item.seconds; }, 0);
    legs.forEach(function (item) { item.sharePct = (item.seconds / total) * 100; });
    return { legs: legs, totalSeconds: total };
  }

  function getChaoEffectiveScore(chao, cup) {
    if (!chao || !cup) return 1;
    if (cup.stat === 'all') {
      var total = 0;
      Catalog.STATS.forEach(function (k) {
        total += Economy.getEffectiveStatLevel(chao, k);
      });
      return total / Catalog.STATS.length;
    }
    return Economy.getEffectiveStatLevel(chao, cup.stat);
  }

  function getRecommendedStat(chao, cup) {
    if (!cup) return 'run';
    if (cup.stat === 'all') return Economy.getLowestStat(chao);
    return cup.stat;
  }

  function createMatch(chao, cupId, opts) {
    var cup = getCupById(cupId);
    if (!chao || !cup) return null;
    var options = opts || {};
    if (cup.secret && options.save && !isCupLevelUnlocked(options.save, cup.id)) {
      return null;
    }
    if (cup.secret && !options.save && !options.allowLockedTest) {
      return null;
    }
    var score = getChaoEffectiveScore(chao, cup);
    var stamScore = Economy.getEffectiveStatLevel(chao, 'stamina');
    var flyScore = Economy.getEffectiveStatLevel(chao, 'fly');
    var quadStats = {
      run: Economy.getEffectiveStatLevel(chao, 'run'),
      power: Economy.getEffectiveStatLevel(chao, 'power'),
      fly: flyScore,
      swim: Economy.getEffectiveStatLevel(chao, 'swim'),
    };
    var recStat = getRecommendedStat(chao, cup);
    var baseCupLv = Math.max(1, Math.min(20, cup.targetScore || 1));
    var isArena = cup.eventType === 'arena';
    var isQuad = cup.eventType === 'quad_race';

    var chaoMood = typeof chao.mood === 'number' ? chao.mood : 80;
    var happyMoodBoost = chaoMood >= 80 ? Math.min(0.10, ((chaoMood - 80) / 20) * 0.10) : 0;
    var happySpeedMult = 1 + happyMoodBoost;
    var hasStaminaShield = Boolean(chao.raceStaminaShield);
    var maxStamina = 100 + Math.min(100, (stamScore - 1) * 6);
    var playerSpeed = (5.6 + Math.min(16, score * 0.85)) * 0.5 * happySpeedMult;
    var presetRivals = Array.isArray(cup.rivals) && cup.rivals.length >= 1 ? cup.rivals : [
      { name: 'Pebble', colorId: 'red', hatId: null, alignment: 'neutral', evolved: false, expression: 'medium_smile', attachments: {} },
      { name: 'Bubbles', colorId: 'blue', hatId: 'bucket', alignment: 'hero', evolved: false, expression: 'wink', attachments: {} },
      { name: 'Mochi', colorId: 'pink', hatId: 'cardboard_box', alignment: 'dark', evolved: false, expression: 'surprised', attachments: {} },
    ];
    var rivalCount = isArena ? 1 : 3;
    var rivalMaxStam = 95 + Math.min(90, (baseCupLv - 1) * 5.5);
    var aiTargetStats = Array.isArray(cup.aiTargetStats) ? cup.aiTargetStats : null;

    var rivals = presetRivals.slice(0, rivalCount).map(function (preset, i) {
      var bias = i === 0 ? 1.0 : i === 1 ? 0.94 : 0.88;
      var targetDist = (28 + baseCupLv * 6.4) * bias;
      var aiStatLv = aiTargetStats ? (aiTargetStats[i] || aiTargetStats[aiTargetStats.length - 1]) : (baseCupLv * bias);
      return {
        id: 'rival-' + (i + 1),
        name: preset.name,
        colorId: preset.colorId,
        hatId: preset.hatId || null,
        alignment: preset.alignment || 'neutral',
        evolved: Boolean(preset.evolved),
        expression: preset.expression || 'medium_smile',
        attachments: preset.attachments || {},
        prog: 0,
        quadLeg: 'run',
        quadStats: { run: aiStatLv, power: aiStatLv, fly: aiStatLv, swim: aiStatLv },
        speed: (5.3 + Math.min(15, baseCupLv * 0.82)) * bias * 0.5,
        finished: false,
        finishTime: 0,
        finishOrder: 0,
        // Rival stamina & periodic boost state (smooth scurry burst, zero teleporting!)
        maxStamina: rivalMaxStam,
        stamina: rivalMaxStam,
        exhausted: false,
        cheerBoost: 0,
        cheerTimer: 0,
        cheerScurryDist: 0,
        cheerScurryAlt: 0,
        boostCd: isQuad ? (3.2 + i * 1.45) : (1.6 + i * 0.85),
        // Fly cliff flight distance (meters)
        distance: 0,
        targetDistance: targetDist,
        altitude: 100,
        vy: 0,
        vx: 0,
        landed: false,
        // Arena 1v1 circular karate state (rival left, player right)
        x: isArena ? -2.4 : Math.cos(((i + 1) / 4) * Math.PI * 2) * 2.6,
        z: isArena ? 0 : Math.sin(((i + 1) / 4) * Math.PI * 2) * 2.6,
        facing: isArena ? Math.PI * 0.5 : (((i + 1) / 4) * Math.PI * 2 + Math.PI),
        hp: 85 + baseCupLv * 7,
        maxHp: 85 + baseCupLv * 7,
        ko: false,
        atkCd: 0.7 + i * 0.35,
        hitFlash: 0,
        knockVx: 0,
        knockVz: 0,
        attackPower: (8 + baseCupLv * 0.9) * bias * 0.5,
      };
    });

    var playerTargetDist = 26 + flyScore * 6.8;
    var playerMaxHp = 90 + score * 8;
    var introDuration = options.skipIntro ? 0 : (isArena ? 1.8 : 2.4);

    return {
      cup: cup,
      chaoId: chao.id,
      chaoName: chao.name,
      chaoColorId: chao.colorId,
      chaoIsRainbow: Boolean(chao.isRainbow || chao.colorId === 'rainbow'),
      chaoBaseRgb: chao.baseRgb || null,
      chaoTieDyePattern: chao.tieDyePattern || null,
      chaoHelperInfluenceId: chao.helperInfluenceId || null,
      chaoHatId: chao.hatId || null,
      chaoAlignment: chao.alignment || 'neutral',
      chaoEvolved: Boolean(chao.evolved),
      chaoExpression: chao.expression || 'big_smile',
      chaoEyeId: chao.eyeId || null,
      chaoMouthId: chao.mouthId || null,
      chaoAttachments: chao.attachments || {},
      chaoTrophies: chao.trophies ? { medal: Boolean(chao.trophies.medal), belt: Boolean(chao.trophies.belt) } : { medal: false, belt: false },
      chaoTrophyToggles: chao.trophyToggles ? { medal: Boolean(chao.trophyToggles.medal), belt: Boolean(chao.trophyToggles.belt) } : { medal: false, belt: false },
      score: score,
      flyScore: flyScore,
      stamScore: stamScore,
      quadStats: quadStats,
      playerQuadLeg: 'run',
      playerFinishTime: 0,
      recStat: recStat,
      phase: introDuration > 0 ? 'intro' : 'running',
      introDuration: introDuration,
      introTimer: introDuration,
      elapsed: 0,
      playerProg: 0,
      playerSpeed: playerSpeed,
      playerFinished: false,
      playerPlace: 0,
      rivals: rivals,
      finishCount: 0,
      maxStamina: maxStamina,
      stamina: maxStamina,
      exhausted: false,
      staminaShield: hasStaminaShield,
      staminaShieldCharges: hasStaminaShield ? 3 : 0,
      chaoMood: chaoMood,
      happyMoodBoost: happyMoodBoost,
      happySpeedMult: happySpeedMult,
      readyCheerActive: chaoMood >= 80,
      readyCheerTimer: chaoMood >= 80 ? 1.15 : 0,
      readyCheerFired: false,
      cheerBoost: 0,
      cheerTimer: 0,
      cheerScurryDist: 0,
      cheerScurryAlt: 0,
      cheerCount: 0,
      bopFlash: 0,
      // Fly cliff flight state
      skyPhase: 'launch', // 'launch' | 'gliding' | 'landed'
      playerDistance: 0,
      playerTargetDist: playerTargetDist,
      playerAltitude: 100, // 100 = cliff top, 0 = ground
      playerLanded: false,
      // Arena 1v1 circular karate state (player right facing left)
      arenaRadius: 3.9,
      arenaTimeLimit: 90,
      playerX: isArena ? 2.4 : 2.6,
      playerZ: 0,
      playerFacing: -Math.PI * 0.5,
      playerHp: playerMaxHp,
      playerMaxHp: playerMaxHp,
      playerKo: false,
      playerAtkCd: 0.45,
      playerHitFlash: 0,
      playerKnockVx: 0,
      playerKnockVz: 0,
      playerAttackPower: (11 + score * 1.15) * 0.5,
      arenaHits: [], // ephemeral hit spark events consumed by renderer
      finished: false,
      won: false,
      // Legacy aliases
      rivalProg: 0,
      rival2Prog: 0,
    };
  }

  // Smooth straining scurry cheer boost (NO instant teleport — same total movement gain over ~0.8s!)
  function triggerCheerBoost(match) {
    if (!match || match.finished || match.playerFinished || match.phase === 'intro') return false;
    var cost = Math.max(10, 18 - Math.min(6, (match.stamScore - 1) * 0.35));
    if (match.staminaShield && match.staminaShieldCharges > 0) {
      cost = 0;
      match.staminaShieldCharges -= 1;
      if (match.staminaShieldCharges <= 0) match.staminaShield = false;
    } else if (match.stamina <= 0 || match.exhausted) {
      match.exhausted = true;
      match.stamina = Math.max(0, match.stamina);
      return false;
    }
    match.stamina = Math.max(0, match.stamina - cost);
    if (cost > 0 && match.stamina <= 0.1) match.exhausted = true;
    match.cheerBoost = Math.min(9, match.cheerBoost + 3.75);
    match.cheerTimer = 0.85;
    match.cheerCount += 1;

    if (match.cup.eventType === 'arena') {
      match.bopFlash = 0.3;
      match.playerAtkCd = Math.min(match.playerAtkCd, 0.2);
      if (match.arenaHits.length < 8) {
        match.arenaHits.push({ type: 'cheer', x: match.playerX, z: match.playerZ });
      }
      return true;
    }

    if (match.cup.eventType === 'fly_distance') {
      if (!match.playerLanded) {
        match.cheerScurryAlt = Math.min(14, (match.cheerScurryAlt || 0) + 4.75);
        match.cheerScurryDist = Math.min(10, (match.cheerScurryDist || 0) + (1.1 + match.flyScore * 0.125));
      }
      return true;
    }

    if (match.cup.eventType === 'quad_race') {
      match.cheerScurryDist = Math.min(2.5, (match.cheerScurryDist || 0) + 0.50);
      return true;
    }

    // Run & Swim race: queue smooth scurry burst instead of instant teleport
    match.cheerScurryDist = Math.min(7.5, (match.cheerScurryDist || 0) + 1.75);
    return true;
  }

  function stepRivalStamina(match, rv, step) {
    var baseCupLv = Math.max(1, Math.min(15, (match.cup && match.cup.targetScore) || 1));
    rv.cheerBoost = Math.max(0, (rv.cheerBoost || 0) - step * 11.5);
    rv.cheerTimer = Math.max(0, (rv.cheerTimer || 0) - step);
    rv.boostCd = Math.max(0, (rv.boostCd || 0) - step);

    var rRegen = rv.exhausted ? 7.2 + baseCupLv * 0.38 : 3.2 + baseCupLv * 0.24;
    rv.stamina = Math.min(rv.maxStamina, (rv.stamina || 0) + rRegen * step);
    if (rv.exhausted && rv.stamina >= rv.maxStamina * 0.3) {
      rv.exhausted = false;
    }

    // Periodic rival stamina boost (smooth scurry, zero teleporting!)
    var isActive = match.cup.eventType === 'fly_distance' ? !rv.landed : match.cup.eventType === 'arena' ? !rv.ko : !rv.finished;
    if (isActive && !rv.exhausted && rv.boostCd <= 0) {
      var cost = Math.max(11, 18 - Math.min(5, baseCupLv * 0.3));
      if (rv.stamina >= cost + 6) {
        rv.stamina = Math.max(0, rv.stamina - cost);
        if (rv.stamina <= 0.1) rv.exhausted = true;
        rv.cheerBoost = Math.min(9, rv.cheerBoost + 3.75);
        rv.cheerTimer = 0.82;
        if (match.cup.eventType === 'fly_distance') {
          rv.cheerScurryAlt = Math.min(14, (rv.cheerScurryAlt || 0) + 4.4);
          rv.cheerScurryDist = Math.min(10, (rv.cheerScurryDist || 0) + (0.95 + baseCupLv * 0.11));
        } else if (match.cup.eventType === 'arena') {
          rv.atkCd = Math.min(rv.atkCd, 0.25);
          if (match.arenaHits && match.arenaHits.length < 10) {
            match.arenaHits.push({ type: 'cheer', x: rv.x, z: rv.z });
          }
        } else if (match.cup.eventType === 'quad_race') {
          rv.cheerScurryDist = Math.min(1.2, (rv.cheerScurryDist || 0) + 0.24);
          rv.boostCd = 4.6 + Math.random() * 2.4;
          return;
        } else {
          rv.cheerScurryDist = Math.min(7.5, (rv.cheerScurryDist || 0) + 1.65);
        }
        rv.boostCd = 2.6 + Math.random() * 2.2;
      } else {
        rv.boostCd = 1.6;
      }
    }
  }

  function drainScurry(obj, key, step) {
    var pool = obj[key] || 0;
    if (pool <= 0.0001) { obj[key] = 0; return 0; }
    var take = pool <= 0.02 ? pool : Math.min(pool, pool * Math.min(1, step * 5.2));
    obj[key] = Math.max(0, pool - take);
    return take;
  }

  function stepSkyMatch(match, step) {
    // Brief run-up along cliff edge (0.85s), then leap & glide!
    if (match.elapsed < 0.85) {
      match.skyPhase = 'launch';
      var runFrac = match.elapsed / 0.85;
      match.playerProg = runFrac * 8;
      match.rivals.forEach(function (rv) { rv.prog = runFrac * 8; });
      return match;
    }
    match.skyPhase = 'gliding';

    if (!match.playerLanded) {
      var stamMult = match.exhausted ? 0.55 : 1.0;
      var flyFactor = 1.0 + match.flyScore * 0.14;
      var happyMult = match.happySpeedMult || 1.0;
      var horizSpeed = (11.5 * flyFactor * stamMult * happyMult * 0.5) + (match.exhausted ? 0 : match.cheerBoost * 0.325);
      var sinkRate = Math.max(8.5, 22 - Math.min(13, match.flyScore * 0.82)) * 0.5;
      if (match.exhausted) sinkRate *= 1.45;
      else if (match.cheerBoost > 1) sinkRate *= 0.72;
      var scurryDist = match.exhausted ? 0 : drainScurry(match, 'cheerScurryDist', step);
      var scurryAlt = match.exhausted ? 0 : drainScurry(match, 'cheerScurryAlt', step);
      match.playerDistance += horizSpeed * step + scurryDist;
      match.playerAltitude = Math.max(0, Math.min(108, match.playerAltitude - sinkRate * step + scurryAlt));
      match.playerProg = Math.min(100, (match.playerDistance / Math.max(60, match.playerTargetDist * 1.15)) * 100);
      if (match.playerAltitude <= 0) {
        match.playerLanded = true;
        match.playerFinished = true;
      }
    }

    var allDone = match.playerLanded;
    match.rivals.forEach(function (rv, i) {
      stepRivalStamina(match, rv, step);
      if (!rv.landed) {
        var rStamMult = rv.exhausted ? 0.62 : 1.0;
        var rHoriz = (11.0 + (match.cup.targetScore || 1) * 0.85) * (i === 0 ? 1.0 : i === 1 ? 0.94 : 0.88) * rStamMult * 0.5
          + (rv.exhausted ? 0 : rv.cheerBoost * 0.275);
        var wobble = 1 + Math.sin(match.elapsed * 2.5 + i * 1.8) * 0.08;
        var rScurryDist = rv.exhausted ? 0 : drainScurry(rv, 'cheerScurryDist', step);
        var rScurryAlt = rv.exhausted ? 0 : drainScurry(rv, 'cheerScurryAlt', step);
        rv.distance += rHoriz * wobble * step + rScurryDist;
        var rSink = Math.max(9.0, 21.5 - (match.cup.targetScore || 1) * 0.72) * (1 + i * 0.06) * 0.5;
        if (rv.exhausted) rSink *= 1.3;
        else if (rv.cheerBoost > 1) rSink *= 0.78;
        rv.altitude = Math.max(0, Math.min(106, rv.altitude - rSink * step + rScurryAlt));
        rv.prog = Math.min(100, (rv.distance / Math.max(60, match.playerTargetDist * 1.15)) * 100);
        if (rv.altitude <= 0) {
          rv.landed = true;
          rv.finished = true;
        } else {
          allDone = false;
        }
      }
    });

    if (allDone) {
      var board = [{ isPlayer: true, dist: match.playerDistance }];
      match.rivals.forEach(function (rv) {
        board.push({ isPlayer: false, rv: rv, dist: rv.distance });
      });
      board.sort(function (a, b) { return b.dist - a.dist; });
      board.forEach(function (entry, idx) {
        if (entry.isPlayer) match.playerPlace = idx + 1;
        else entry.rv.finishOrder = idx + 1;
      });
      match.finished = true;
      match.phase = 'done';
      match.won = match.playerPlace === 1;
    }
    return match;
  }

  function stepArenaFighter(fighter, allFighters, match, step, isPlayer) {
    if (fighter.ko) return;
    fighter.atkCd = Math.max(0, fighter.atkCd - step);
    fighter.hitFlash = Math.max(0, fighter.hitFlash - step);

    fighter.x += fighter.knockVx * step;
    fighter.z += fighter.knockVz * step;
    fighter.knockVx *= Math.pow(0.08, step);
    fighter.knockVz *= Math.pow(0.08, step);

    var target = null;
    var bestD = Infinity;
    for (var i = 0; i < allFighters.length; i++) {
      var cand = allFighters[i];
      if (cand === fighter || cand.ko) continue;
      var dx = cand.x - fighter.x;
      var dz = cand.z - fighter.z;
      var d = Math.hypot(dx, dz);
      if (d < bestD) { bestD = d; target = cand; }
    }

    if (target) {
      var tdx = target.x - fighter.x;
      var tdz = target.z - fighter.z;
      var dist = Math.max(0.001, Math.hypot(tdx, tdz));
      fighter.facing = Math.atan2(tdx, tdz);

      var boostActive = isPlayer ? match.cheerBoost > 0.5 : (fighter.cheerBoost || 0) > 0.5;
      var tired = isPlayer ? match.exhausted : Boolean(fighter.exhausted);
      var pHappy = isPlayer ? (match.happySpeedMult || 1.0) : 1.0;
      var speedBase = isPlayer
        ? (tired ? 1.1 : (2.1 + (boostActive ? 0.58 : 0)) * pHappy)
        : (tired ? 1.05 : 1.95 + (boostActive ? 0.55 : 0));
      if (dist > 1.05) {
        fighter.x += (tdx / dist) * speedBase * step;
        fighter.z += (tdz / dist) * speedBase * step;
      } else if (fighter.atkCd <= 0) {
        var dmg = fighter.atkPower * (boostActive ? 1.19 : 1.0) * (tired ? 0.58 : 1.0);
        target.hp = Math.max(0, target.hp - dmg);
        target.hitFlash = 0.25;
        target.knockVx += (tdx / dist) * 4.0;
        target.knockVz += (tdz / dist) * 4.0;
        fighter.atkCd = isPlayer ? (boostActive ? 0.58 : 0.78) : (boostActive ? 0.74 : (0.95 + Math.random() * 0.4));
        if (match.arenaHits.length < 10) {
          match.arenaHits.push({ type: 'hit', x: (fighter.x + target.x) * 0.5, z: (fighter.z + target.z) * 0.5, fromPlayer: isPlayer });
        }
        if (target.hp <= 0) {
          target.ko = true;
        }
      }
    }

    var rMax = match.arenaRadius - 0.55;
    var r = Math.hypot(fighter.x, fighter.z);
    if (r > rMax) {
      fighter.x = (fighter.x / r) * rMax;
      fighter.z = (fighter.z / r) * rMax;
    }
  }

  function stepArenaMatch(match, step) {
    var pObj = {
      isPlayer: true,
      x: match.playerX,
      z: match.playerZ,
      facing: match.playerFacing,
      hp: match.playerHp,
      maxHp: match.playerMaxHp,
      ko: match.playerKo,
      atkCd: match.playerAtkCd,
      hitFlash: match.playerHitFlash,
      knockVx: match.playerKnockVx,
      knockVz: match.playerKnockVz,
      atkPower: match.playerAttackPower,
    };
    var all = [pObj].concat(match.rivals.map(function (rv) {
      rv.atkPower = rv.attackPower;
      return rv;
    }));

    match.rivals.forEach(function (rv) { stepRivalStamina(match, rv, step); });

    stepArenaFighter(pObj, all, match, step, true);
    for (var i = 0; i < match.rivals.length; i++) {
      stepArenaFighter(match.rivals[i], all, match, step, false);
    }

    for (var a = 0; a < all.length; a++) {
      if (all[a].ko) continue;
      for (var b = a + 1; b < all.length; b++) {
        if (all[b].ko) continue;
        var dx = all[b].x - all[a].x;
        var dz = all[b].z - all[a].z;
        var d = Math.hypot(dx, dz);
        var minSep = 0.85;
        if (d > 0.001 && d < minSep) {
          var push = (minSep - d) * 0.5;
          all[a].x -= (dx / d) * push;
          all[a].z -= (dz / d) * push;
          all[b].x += (dx / d) * push;
          all[b].z += (dz / d) * push;
        }
      }
    }

    match.playerX = pObj.x;
    match.playerZ = pObj.z;
    match.playerFacing = pObj.facing;
    match.playerHp = pObj.hp;
    match.playerKo = pObj.ko;
    match.playerAtkCd = pObj.atkCd;
    match.playerHitFlash = pObj.hitFlash;
    match.playerKnockVx = pObj.knockVx;
    match.playerKnockVz = pObj.knockVz;

    var aliveRivals = match.rivals.filter(function (rv) { return !rv.ko; }).length;
    match.playerProg = Math.min(100, (1 - aliveRivals / Math.max(1, match.rivals.length)) * 100);

    if (match.playerKo || aliveRivals === 0 || match.elapsed >= match.arenaTimeLimit) {
      var board = [{ isPlayer: true, hpRatio: match.playerKo ? -1 : (match.playerHp / match.playerMaxHp) }];
      match.rivals.forEach(function (rv) {
        board.push({ isPlayer: false, rv: rv, hpRatio: rv.ko ? -1 : (rv.hp / rv.maxHp) });
      });
      board.sort(function (x, y) { return y.hpRatio - x.hpRatio; });
      board.forEach(function (entry, idx) {
        if (entry.isPlayer) match.playerPlace = idx + 1;
        else entry.rv.finishOrder = idx + 1;
      });
      match.finished = true;
      match.phase = 'done';
      match.won = match.playerPlace === 1;
    }
    return match;
  }

  function stepQuadMatch(match, step) {
    if (!match.playerFinished) {
      var pLeg = getQuadLegAtProg(match.playerProg);
      var pStatLv = (match.quadStats && match.quadStats[pLeg.stat]) || 1;
      var pBaseSpd = quadLegSpeed(pStatLv) * (match.happySpeedMult || 1.0);
      var pStamMult = match.exhausted ? 0.68 : 1.0;
      var pCheerAdd = match.exhausted ? 0 : Math.min(0.95, match.cheerBoost * 0.14);
      var pScurry = match.exhausted ? 0 : drainScurry(match, 'cheerScurryDist', step);
      match.playerProg = Math.min(100, match.playerProg + (pBaseSpd * pStamMult + pCheerAdd) * step + pScurry);
      match.playerQuadLeg = getQuadLegAtProg(match.playerProg).id;
      if (match.playerProg >= 100) {
        match.playerFinished = true;
        match.playerFinishTime = match.elapsed;
        match.finishCount += 1;
        match.playerPlace = match.finishCount;
        match.finished = true;
        match.phase = 'done';
        match.won = match.playerPlace === 1;
      }
    }

    var allRivalsDone = true;
    for (var i = 0; i < match.rivals.length; i++) {
      var rv = match.rivals[i];
      if (!rv.finished) {
        stepRivalStamina(match, rv, step);
        var rLeg = getQuadLegAtProg(rv.prog);
        var rStatLv = (rv.quadStats && rv.quadStats[rLeg.stat]) || 1;
        var rSpd = quadLegSpeed(rStatLv);
        var rStamMult = rv.exhausted ? 0.88 : 1.0;
        var rScurry = rv.exhausted ? 0 : drainScurry(rv, 'cheerScurryDist', step);
        rv.prog = Math.min(100, rv.prog + rSpd * rStamMult * step + rScurry);
        rv.quadLeg = getQuadLegAtProg(rv.prog).id;
        if (rv.prog >= 100) {
          rv.finished = true;
          rv.finishTime = match.elapsed;
          match.finishCount += 1;
          rv.finishOrder = match.finishCount;
        } else {
          allRivalsDone = false;
        }
      }
    }
    match.rivalProg = match.rivals[0] ? match.rivals[0].prog : 0;
    match.rival2Prog = match.rivals[1] ? match.rivals[1].prog : 0;

    if (!match.playerFinished && allRivalsDone) {
      match.finished = true;
      match.phase = 'done';
      match.playerPlace = match.rivals.length + 1;
      match.won = false;
    }
    return match;
  }

  function stepMatch(match, dt) {
    if (!match || match.finished) return match;
    var step = Math.min(0.05, Math.max(0.001, dt || 0.016));

    // Starting-line intro countdown before moving!
    if (match.phase === 'intro' && match.introTimer > 0) {
      match.introTimer = Math.max(0, match.introTimer - step);
      if (match.introTimer <= 0) {
        match.phase = 'running';
      }
      return match;
    }

    match.elapsed += step;
    if (match.readyCheerActive && !match.readyCheerFired) {
      match.readyCheerFired = true;
      match.cheerTimer = Math.max(match.cheerTimer || 0, 0.65);
      if (match.cup.eventType !== 'arena' && match.cup.eventType !== 'quad_race') {
        match.cheerScurryDist = Math.max(match.cheerScurryDist || 0, 0.35);
      }
    }
    if (match.readyCheerTimer > 0) {
      match.readyCheerTimer = Math.max(0, match.readyCheerTimer - step);
    }
    match.cheerBoost = Math.max(0, match.cheerBoost - step * 11.5);
    match.cheerTimer = Math.max(0, match.cheerTimer - step);
    match.bopFlash = Math.max(0, match.bopFlash - step);

    var regen = match.exhausted ? 7.5 + match.stamScore * 0.45 : 3.2 + match.stamScore * 0.3;
    match.stamina = Math.min(match.maxStamina, match.stamina + regen * step);
    if (match.exhausted && match.stamina >= match.maxStamina * 0.28) {
      match.exhausted = false;
    }

    if (match.cup.eventType === 'fly_distance') return stepSkyMatch(match, step);
    if (match.cup.eventType === 'arena') return stepArenaMatch(match, step);
    if (match.cup.eventType === 'quad_race') return stepQuadMatch(match, step);

    // Run & Swim race progression (smooth scurry burst replaces instant cheer teleport!)
    if (!match.playerFinished) {
      var stamMult = match.exhausted ? 0.36 : (match.stamina < match.maxStamina * 0.2 ? 0.68 : 1.0);
      var effSpeed = (match.playerSpeed * stamMult) + (match.exhausted ? 0 : match.cheerBoost);
      var pScurry = match.exhausted ? 0 : drainScurry(match, 'cheerScurryDist', step);
      match.playerProg = Math.min(100, match.playerProg + effSpeed * step + pScurry);
      if (match.playerProg >= 100) {
        match.playerFinished = true;
        match.finishCount += 1;
        match.playerPlace = match.finishCount;
        match.finished = true;
        match.phase = 'done';
        match.won = match.playerPlace === 1;
      }
    }

    var allRivalsDone = true;
    for (var i = 0; i < match.rivals.length; i++) {
      var rv = match.rivals[i];
      stepRivalStamina(match, rv, step);
      if (!rv.finished) {
        var rStamMult = rv.exhausted ? 0.44 : (rv.stamina < rv.maxStamina * 0.2 ? 0.72 : 1.0);
        var wobble = 1 + Math.sin(match.elapsed * 2.2 + i * 2.1) * 0.08;
        var rEff = (rv.speed * rStamMult * wobble) + (rv.exhausted ? 0 : rv.cheerBoost * 0.85);
        var rScurry = rv.exhausted ? 0 : drainScurry(rv, 'cheerScurryDist', step);
        rv.prog = Math.min(100, rv.prog + rEff * step + rScurry);
        if (rv.prog >= 100) {
          rv.finished = true;
          match.finishCount += 1;
          rv.finishOrder = match.finishCount;
        } else {
          allRivalsDone = false;
        }
      }
    }
    match.rivalProg = match.rivals[0] ? match.rivals[0].prog : 0;
    match.rival2Prog = match.rivals[1] ? match.rivals[1].prog : 0;

    if (!match.playerFinished && allRivalsDone) {
      match.finished = true;
      match.phase = 'done';
      match.playerPlace = match.rivals.length + 1;
      match.won = false;
    }
    return match;
  }

  function getStandings(match) {
    if (!match) return [];
    var isFly = match.cup && match.cup.eventType === 'fly_distance';
    var isArena = match.cup && match.cup.eventType === 'arena';
    var list = [{
      isPlayer: true,
      id: match.chaoId,
      name: match.chaoName,
      colorId: match.chaoColorId,
      isRainbow: Boolean(match.chaoIsRainbow || match.chaoColorId === 'rainbow'),
      baseRgb: match.chaoBaseRgb || null,
      tieDyePattern: match.chaoTieDyePattern || null,
      helperInfluenceId: match.chaoHelperInfluenceId || null,
      hatId: match.chaoHatId || null,
      alignment: match.chaoAlignment || 'neutral',
      evolved: Boolean(match.chaoEvolved),
      expression: match.chaoExpression || 'big_smile',
      attachments: match.chaoAttachments || {},
      trophies: match.chaoTrophies || { medal: false, belt: false },
      trophyToggles: match.chaoTrophyToggles || { medal: false, belt: false },
      finishOrder: match.playerPlace || 0,
      sortScore: isFly
        ? match.playerDistance
        : isArena
          ? (match.playerKo ? -1 : (match.playerHp / Math.max(1, match.playerMaxHp)))
          : match.playerProg,
    }];
    (match.rivals || []).forEach(function (rv) {
      list.push({
        isPlayer: false,
        id: rv.id,
        name: rv.name,
        colorId: rv.colorId,
        hatId: rv.hatId || null,
        alignment: rv.alignment || 'neutral',
        evolved: Boolean(rv.evolved),
        expression: rv.expression || 'medium_smile',
        attachments: rv.attachments || {},
        finishOrder: rv.finishOrder || 0,
        sortScore: isFly
          ? rv.distance
          : isArena
            ? (rv.ko ? -1 : (rv.hp / Math.max(1, rv.maxHp)))
            : rv.prog,
      });
    });

    list.sort(function (a, b) {
      if (a.finishOrder > 0 && b.finishOrder > 0) return a.finishOrder - b.finishOrder;
      if (a.finishOrder > 0) return -1;
      if (b.finishOrder > 0) return 1;
      return b.sortScore - a.sortScore;
    });
    list.forEach(function (entry, idx) { entry.place = idx + 1; });
    return list;
  }

  function finalizeMatchResult(save, match) {
    if (!save || !match || !match.finished) return { ok: false };
    var prevUnlocks = Economy.getUnlockState(save);
    var prevMasterUnlocked = isMasterCupUnlocked(save);
    var prevGrandMasterUnlocked = isGrandMasterCupUnlocked(save);
    var newlyUnlocked = [];
    var newlyUnlockedClasses = [];
    var newlyUnlockedMasterCup = false;
    var newlyUnlockedGrandMasterCup = false;
    var awardedTrophy = null;
    var firstClearBonusAwarded = false;
    var winner = Array.isArray(save.chao)
      ? save.chao.find(function (c) { return c.id === match.chaoId; })
      : null;
    if (winner && winner.raceStaminaShield) {
      winner.raceStaminaShield = false;
    }

    var baseGold = match.cup.goldReward || 30;
    var goldEarned = match.cup.consolationGold || 8;
    if (match.won) {
      if (!Array.isArray(save.claimedFirstClearCups)) save.claimedFirstClearCups = [];
      if (match.cup.id === 'master_1') {
        if (winner && !winner.firstClearMaster && !(winner.trophies && winner.trophies.medal)) {
          firstClearBonusAwarded = true;
          winner.firstClearMaster = true;
          goldEarned = baseGold * 5;
        } else {
          goldEarned = baseGold;
        }
      } else if (match.cup.id === 'grand_master_1') {
        if (winner && !winner.firstClearGrandMaster && !(winner.trophies && winner.trophies.belt)) {
          firstClearBonusAwarded = true;
          winner.firstClearGrandMaster = true;
          goldEarned = baseGold * 5;
        } else {
          goldEarned = baseGold;
        }
      } else {
        if (save.claimedFirstClearCups.indexOf(match.cup.id) < 0) {
          save.claimedFirstClearCups.push(match.cup.id);
          firstClearBonusAwarded = true;
          goldEarned = baseGold * 5;
        } else {
          goldEarned = baseGold;
        }
      }
    }

    save.gold = (save.gold || 0) + goldEarned;
    if (match.won) {
      if (!Array.isArray(save.wonCups)) save.wonCups = [];
      if (save.wonCups.indexOf(match.cup.id) < 0) {
        save.wonCups.push(match.cup.id);
      }

      // Permanent wearable trophy awards (idempotent, default toggle = ON on first win)
      if (winner) {
        if (!winner.trophies || typeof winner.trophies !== 'object') {
          winner.trophies = { medal: false, belt: false };
        }
        if (!winner.trophyToggles || typeof winner.trophyToggles !== 'object') {
          winner.trophyToggles = { medal: false, belt: false };
        }
        if (match.cup.id === 'master_1') {
          if (!winner.trophies.medal) {
            winner.trophies.medal = true;
            winner.trophyToggles.medal = true;
            awardedTrophy = 'medal';
          }
          winner.firstClearMaster = true;
        } else if (match.cup.id === 'grand_master_1') {
          if (!winner.trophies.belt) {
            winner.trophies.belt = true;
            winner.trophyToggles.belt = true;
            awardedTrophy = 'belt';
          }
          winner.firstClearGrandMaster = true;
        }
      }

      // Secret Cup unlock transitions
      if (!prevMasterUnlocked && isAllBaseCupsCleared(save)) {
        save.masterCupUnlocked = true;
        newlyUnlockedMasterCup = true;
      }
      if (match.cup.id === 'master_1' && !prevGrandMasterUnlocked) {
        save.grandMasterCupUnlocked = true;
        newlyUnlockedGrandMasterCup = true;
      }

      var nextUnlocks = Economy.getUnlockState(save);
      if (!prevUnlocks.intermediateHatsUnlocked && nextUnlocks.intermediateHatsUnlocked) {
        newlyUnlocked.push('Silly Shop Hats');
      }
      if (!prevUnlocks.blackEggUnlocked && nextUnlocks.blackEggUnlocked) {
        newlyUnlocked.push('Obsidian Egg & Friends');
      }
      if (!prevUnlocks.rainbowEggUnlocked && nextUnlocks.rainbowEggUnlocked) {
        newlyUnlocked.push('Rainbow Egg & Gold Bucket');
      }
      if (Economy.unlockNextCupClass && winner) {
        var newClassId = Economy.unlockNextCupClass(winner);
        if (newClassId) newlyUnlockedClasses.push(newClassId);
      }
    }
    return {
      ok: true,
      won: match.won,
      place: match.playerPlace || (match.won ? 1 : (match.rivals.length + 1)),
      cup: match.cup,
      recStat: match.recStat,
      baseGold: baseGold,
      goldEarned: goldEarned,
      firstClearBonusAwarded: firstClearBonusAwarded,
      awardedTrophy: awardedTrophy,
      newlyUnlockedMasterCup: newlyUnlockedMasterCup,
      newlyUnlockedGrandMasterCup: newlyUnlockedGrandMasterCup,
      distanceMeters: match.cup.eventType === 'fly_distance' ? Math.round(match.playerDistance) : null,
      standings: getStandings(match),
      newlyUnlocked: newlyUnlocked,
      newlyUnlockedClasses: newlyUnlockedClasses,
    };
  }

  var api = {
    getCupById: getCupById,
    getCategoryById: getCategoryById,
    getCupsByCategory: getCupsByCategory,
    isAllBaseCupsCleared: isAllBaseCupsCleared,
    isMasterCupUnlocked: isMasterCupUnlocked,
    isGrandMasterCupUnlocked: isGrandMasterCupUnlocked,
    getVisibleCupCategories: getVisibleCupCategories,
    isCupLevelUnlocked: isCupLevelUnlocked,
    isFirstClearEligible: isFirstClearEligible,
    getFirstClearRewardInfo: getFirstClearRewardInfo,
    QUAD_LEGS: QUAD_LEGS,
    quadLegSpeed: quadLegSpeed,
    getQuadLegAtProg: getQuadLegAtProg,
    estimateQuadRaceTimes: estimateQuadRaceTimes,
    getChaoEffectiveScore: getChaoEffectiveScore,
    getRecommendedStat: getRecommendedStat,
    createMatch: createMatch,
    triggerCheerBoost: triggerCheerBoost,
    stepMatch: stepMatch,
    getStandings: getStandings,
    finalizeMatchResult: finalizeMatchResult,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayCompetitions = api;
})(typeof window !== 'undefined' ? window : globalThis);

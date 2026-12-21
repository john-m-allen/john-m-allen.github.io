/* Chao Play — Competitions (Race, Goofy Bop Fight, Target Jump / Fly Sprint, All-Star & Master GP) */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;
  var Economy = (typeof module !== 'undefined' && module.exports)
    ? require('../economy/economy.js')
    : root.ChaoPlayEconomy;

  var RIVAL_PRESETS = [
    { name: 'Pebble', colorId: 'red', hatId: null, align: 'neutral' },
    { name: 'Bubbles', colorId: 'blue', hatId: 'bucket', align: 'hero' },
    { name: 'Mochi', colorId: 'pink', hatId: 'cardboard_box', align: 'dark' },
    { name: 'Sunny', colorId: 'yellow', hatId: null, align: 'hero' },
    { name: 'Leafy', colorId: 'green', hatId: 'bush_branch', align: 'neutral' },
    { name: 'Obsid', colorId: 'black', hatId: 'tiny_crown', align: 'dark' },
  ];

  function getCupById(cupId) {
    return Catalog.CUPS.find(function (c) { return c.id === cupId; }) || null;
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
    if (!cup) return 'swim';
    if (cup.stat === 'all') return Economy.getLowestStat(chao);
    return cup.stat;
  }

  function createMatch(chao, cupId) {
    var cup = getCupById(cupId);
    if (!chao || !cup) return null;
    var score = getChaoEffectiveScore(chao, cup);
    var stamScore = Economy.getEffectiveStatLevel(chao, 'stamina');
    var recStat = getRecommendedStat(chao, cup);

    // Cups scale smoothly from Lv 1 to Lv 15 (max Chao stat is Lv 20)
    var baseCupLv = Math.max(1, Math.min(15, cup.targetScore || 1));
    var playerSpeed = 5.4 + Math.min(16, score * 0.85);
    var maxStamina = 100 + Math.min(100, (stamScore - 1) * 6);

    // Build 3 distinct rival Chao racing alongside player
    var rivals = [0, 1, 2].map(function (i) {
      var preset = RIVAL_PRESETS[(i + Math.floor(baseCupLv)) % RIVAL_PRESETS.length];
      var bias = i === 0 ? 1.0 : i === 1 ? 0.94 : 0.88;
      return {
        id: 'rival-' + (i + 1),
        name: preset.name,
        colorId: preset.colorId,
        hatId: preset.hatId,
        alignment: preset.align,
        prog: 0,
        speed: (5.2 + Math.min(15, baseCupLv * 0.82)) * bias,
        finished: false,
        finishOrder: 0,
      };
    });

    return {
      cup: cup,
      chaoId: chao.id,
      chaoName: chao.name,
      chaoColorId: chao.colorId,
      chaoHatId: chao.hatId || null,
      chaoAlignment: chao.alignment || 'neutral',
      chaoEvolved: Boolean(chao.evolved),
      chaoAttachments: chao.attachments || {},
      score: score,
      stamScore: stamScore,
      recStat: recStat,
      elapsed: 0,
      playerProg: 0, // 0..100
      playerSpeed: playerSpeed,
      playerFinished: false,
      playerPlace: 0,
      rivals: rivals,
      finishCount: 0,
      // SA2 Stamina Cheer System!
      maxStamina: maxStamina,
      stamina: maxStamina,
      exhausted: false,
      cheerBoost: 0,
      cheerTimer: 0, // shows green "!" over Chao
      cheerCount: 0,
      bopFlash: 0,
      finished: false,
      won: false,
      // Legacy aliases kept for compatibility
      rivalProg: 0,
      rival2Prog: 0,
    };
  }

  function triggerCheerBoost(match) {
    if (!match || match.finished || match.playerFinished) return false;
    // Cheer consumes stamina; if out of stamina, Chao slows down until stamina recovers!
    var cost = Math.max(10, 18 - Math.min(6, (match.stamScore - 1) * 0.35));
    if (match.stamina <= 0 || match.exhausted) {
      match.exhausted = true;
      match.stamina = Math.max(0, match.stamina);
      return false;
    }
    match.stamina = Math.max(0, match.stamina - cost);
    if (match.stamina <= 0.1) {
      match.exhausted = true;
    }
    match.cheerBoost = Math.min(18, match.cheerBoost + 7.5);
    match.cheerTimer = 0.75;
    match.cheerCount += 1;
    if (match.cup.eventType === 'bop') {
      match.playerProg = Math.min(100, match.playerProg + 5.0 + Math.min(5, match.score * 0.45));
      match.bopFlash = 0.25;
    } else {
      match.playerProg = Math.min(100, match.playerProg + 3.4);
    }
    if (match.playerProg >= 100 && !match.playerFinished) {
      match.playerFinished = true;
      match.finishCount += 1;
      match.playerPlace = match.finishCount;
      match.finished = true;
      match.won = match.playerPlace === 1;
    }
    return true;
  }

  function stepMatch(match, dt) {
    if (!match || match.finished) return match;
    var step = Math.min(0.05, Math.max(0.001, dt || 0.016));
    match.elapsed += step;
    match.cheerBoost = Math.max(0, match.cheerBoost - step * 11.5);
    match.cheerTimer = Math.max(0, match.cheerTimer - step);
    match.bopFlash = Math.max(0, match.bopFlash - step);

    // Passive stamina trickle & recovery from exhausted state
    var regen = match.exhausted ? 7.5 + match.stamScore * 0.45 : 3.2 + match.stamScore * 0.3;
    match.stamina = Math.min(match.maxStamina, match.stamina + regen * step);
    if (match.exhausted && match.stamina >= match.maxStamina * 0.28) {
      match.exhausted = false;
    }

    // Player progression — moves VERY slowly when out of stamina!
    if (!match.playerFinished) {
      var stamMult = match.exhausted ? 0.36 : (match.stamina < match.maxStamina * 0.2 ? 0.68 : 1.0);
      var effSpeed = (match.playerSpeed * stamMult) + (match.exhausted ? 0 : match.cheerBoost);
      match.playerProg = Math.min(100, match.playerProg + effSpeed * step);
      if (match.playerProg >= 100) {
        match.playerFinished = true;
        match.finishCount += 1;
        match.playerPlace = match.finishCount;
        match.finished = true;
        match.won = match.playerPlace === 1;
      }
    }

    // Rival progression (3 rival Chao!)
    var allRivalsDone = true;
    for (var i = 0; i < match.rivals.length; i++) {
      var rv = match.rivals[i];
      if (!rv.finished) {
        var wobble = 1 + Math.sin(match.elapsed * 2.2 + i * 2.1) * 0.08;
        rv.prog = Math.min(100, rv.prog + rv.speed * wobble * step);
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

    // If ALL other Chao win/finish before player, match ends immediately!
    if (!match.playerFinished && allRivalsDone) {
      match.finished = true;
      match.playerPlace = match.rivals.length + 1;
      match.won = false;
    }
    return match;
  }

  function finalizeMatchResult(save, match) {
    if (!save || !match || !match.finished) return { ok: false };
    var prevUnlocks = Economy.getUnlockState(save);
    var newlyUnlocked = [];
    if (match.won) {
      if (save.wonCups.indexOf(match.cup.id) < 0) {
        save.wonCups.push(match.cup.id);
      }
      var nextUnlocks = Economy.getUnlockState(save);
      if (!prevUnlocks.intermediateHatsUnlocked && nextUnlocks.intermediateHatsUnlocked) {
        newlyUnlocked.push('Silly Shop Hats');
      }
      if (!prevUnlocks.blackEggUnlocked && nextUnlocks.blackEggUnlocked) {
        newlyUnlocked.push('Black Egg & End-Game Helpers');
      }
      if (!prevUnlocks.rainbowEggUnlocked && nextUnlocks.rainbowEggUnlocked) {
        newlyUnlocked.push('Rainbow Egg & Golden Bucket');
      }
    }
    return {
      ok: true,
      won: match.won,
      place: match.playerPlace || (match.won ? 1 : 4),
      cup: match.cup,
      recStat: match.recStat,
      newlyUnlocked: newlyUnlocked,
    };
  }

  var api = {
    getCupById: getCupById,
    getChaoEffectiveScore: getChaoEffectiveScore,
    getRecommendedStat: getRecommendedStat,
    createMatch: createMatch,
    triggerCheerBoost: triggerCheerBoost,
    stepMatch: stepMatch,
    finalizeMatchResult: finalizeMatchResult,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayCompetitions = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* Chao Play — Garden Shop (Gold-only purchases, Storage Bin delivery & updated 4x8 Cup unlocks) */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;
  var Economy = (typeof module !== 'undefined' && module.exports)
    ? require('../economy/economy.js')
    : root.ChaoPlayEconomy;

  function isHatUnlocked(save, hatId) {
    var hat = Catalog.HATS[hatId];
    if (!hat) return false;
    var unlocks = Economy.getUnlockState(save);
    if (!hat.unlockRule) return true;
    if (hat.unlockRule === 'intermediate_2') return unlocks.intermediateHatsUnlocked;
    if (hat.unlockRule === 'master_grand_prix') return unlocks.goldenBucketUnlocked;
    return false;
  }

  function isEggUnlocked(save, colorId) {
    var c = Catalog.CHAO_COLORS[colorId];
    if (!c) return false;
    var unlocks = Economy.getUnlockState(save);
    if (!c.unlockCup) return true;
    if (c.unlockCup === 'all_star') return unlocks.blackEggUnlocked;
    if (c.unlockCup === 'master_grand_prix') return unlocks.rainbowEggUnlocked;
    return false;
  }

  function isHelperUnlocked(save, helperId) {
    var h = (Catalog.HELPERS || []).find(function (x) { return x.id === helperId; });
    if (!h) return false;
    if (!h.unlockRule) return true;
    var unlocks = Economy.getUnlockState(save);
    if (h.unlockRule === 'beginner_1') return unlocks.totalWins >= 1;
    if (h.unlockRule === 'intermediate_1') return unlocks.totalWins >= 2;
    if (h.unlockRule === 'intermediate_2') return unlocks.totalWins >= 4;
    if (h.unlockRule === 'all_star') return unlocks.blackEggUnlocked;
    if (h.unlockRule === 'master_grand_prix') return unlocks.rainbowEggUnlocked;
    return false;
  }

  function getShopCatalog(save) {
    var hats = Object.keys(Catalog.HATS).map(function (id) {
      var h = Catalog.HATS[id];
      return {
        id: h.id,
        kind: 'hat',
        name: h.name,
        price: h.price,
        color: h.color,
        accent: h.accent,
        unlocked: isHatUnlocked(save, id),
        owned: save.ownedHats.indexOf(id) >= 0,
        unlockLabel: h.unlockLabel,
        desc: h.id === 'cardboard_box'
          ? 'A classic brown box that slips right over your Chao eyes!'
          : 'A silly garden hat stored in your Storage Bin!',
      };
    });
    var eggs = Object.keys(Catalog.CHAO_COLORS).map(function (id) {
      var c = Catalog.CHAO_COLORS[id];
      var unlockLabel = c.unlockCup === 'all_star'
        ? 'Win Lv 6 Cup'
        : c.unlockCup === 'master_grand_prix'
          ? 'Win Lv 8 Cup'
          : '';
      return {
        id: c.id,
        kind: 'egg',
        name: c.name + ' Egg',
        price: c.price,
        color: c.primary,
        accent: c.eggSpot,
        unlocked: isEggUnlocked(save, id),
        owned: false,
        unlockLabel: unlockLabel,
        desc: 'Hatches a cheerful ' + c.name + ' Chao after 60 seconds in the nest!',
      };
    });
    var allFruits = Object.keys(Catalog.FRUITS).map(function (id) {
      var f = Catalog.FRUITS[id];
      var isSpecial = Boolean(f.isSpecial || id === 'heart_fruit');
      return {
        id: f.id,
        kind: 'fruit',
        category: isSpecial ? 'special' : 'fruits',
        isSpecial: isSpecial,
        name: f.name,
        price: f.price || 15,
        color: f.color,
        unlocked: true,
        owned: false,
        moodBoost: f.moodBoost || 0,
        bellyBoost: f.bellyBoost || 0,
        staminaBoost: f.staminaBoost || 0,
        desc: f.desc || 'A yummy fruit snack!',
      };
    });
    var fruits = allFruits.filter(function (f) { return !f.isSpecial; });
    var special = allFruits.filter(function (f) { return f.isSpecial; });
    var helpers = (Catalog.HELPERS || []).map(function (h) {
      return {
        id: h.id,
        kind: 'helper',
        name: h.name,
        tier: h.tier,
        price: h.price,
        color: h.color,
        portraitUrl: h.portraitUrl || ('./public/helpers/' + h.id + '.png'),
        unlocked: isHelperUnlocked(save, h.id),
        owned: (save.unlockedHelpers || []).indexOf(h.id) >= 0,
        active: save.activeHelperId === h.id,
        unlockLabel: h.unlockLabel,
        desc: h.desc,
      };
    });
    return { hats: hats, eggs: eggs, fruits: fruits, special: special, helpers: helpers };
  }

  function buyFruit(save, fruitId) {
    var f = Catalog.FRUITS[fruitId];
    if (!f) return { ok: false, reason: 'invalid' };
    var price = f.price || 15;
    if ((save.gold || 0) < price) return { ok: false, reason: 'no_gold' };
    save.gold -= price;
    save.inventory.fruits[fruitId] = (save.inventory.fruits[fruitId] || 0) + 1;
    return { ok: true, fruit: f };
  }

  function buyHat(save, hatId) {
    var hat = Catalog.HATS[hatId];
    if (!hat) return { ok: false, reason: 'invalid' };
    if (!isHatUnlocked(save, hatId)) return { ok: false, reason: 'locked' };
    if (save.ownedHats.indexOf(hatId) >= 0) return { ok: false, reason: 'already_owned' };
    if ((save.gold || 0) < hat.price) return { ok: false, reason: 'no_gold' };
    save.gold -= hat.price;
    save.ownedHats.push(hatId);
    return { ok: true, hat: hat };
  }

  function buyEgg(save, colorId, nowMs, rngFn) {
    var c = Catalog.CHAO_COLORS[colorId];
    if (!c) return { ok: false, reason: 'invalid' };
    if (!isEggUnlocked(save, colorId)) return { ok: false, reason: 'locked' };
    if ((save.gold || 0) < c.price) return { ok: false, reason: 'no_gold' };
    if (save.eggs.length >= 6) return { ok: false, reason: 'nest_full' };
    save.gold -= c.price;
    var rgb = Catalog.hexToRgb ? Catalog.hexToRgb(c.primary) : [77, 208, 225];
    var tieDyePattern = null;
    if (c.isRainbow && Catalog.generateTieDyePattern) {
      tieDyePattern = Catalog.generateTieDyePattern(rngFn);
    }
    var faceCombo = (Catalog.rollFaceCombo)
      ? Catalog.rollFaceCombo(rngFn)
      : { expression: 'medium_smile', eyeId: null, mouthId: null };
    var egg = {
      id: 'egg-' + (save.nextId++),
      colorId: colorId,
      baseRgb: [rgb[0], rgb[1], rgb[2]],
      isRainbow: Boolean(c.isRainbow),
      tieDyePattern: tieDyePattern,
      slotIndex: save.eggs.length,
      laidAtMs: Number.isFinite(nowMs) ? nowMs : Date.now(),
      inheritedGrades: null,
      eyeId: faceCombo.eyeId || null,
      mouthId: faceCombo.mouthId || null,
      expression: faceCombo.expression || null,
    };
    save.eggs.push(egg);
    return { ok: true, egg: egg, color: c };
  }

  function buyHelper(save, helperId) {
    var h = (Catalog.HELPERS || []).find(function (x) { return x.id === helperId; });
    if (!h) return { ok: false, reason: 'invalid' };
    if (!isHelperUnlocked(save, helperId)) return { ok: false, reason: 'locked' };
    if (!Array.isArray(save.unlockedHelpers)) save.unlockedHelpers = [];
    if (save.unlockedHelpers.indexOf(helperId) >= 0) return { ok: false, reason: 'already_owned' };
    if ((save.gold || 0) < h.price) return { ok: false, reason: 'no_gold' };
    save.gold -= h.price;
    save.unlockedHelpers.push(helperId);
    save.activeHelperId = helperId;
    return { ok: true, helper: h };
  }

  function setActiveHelper(save, helperId) {
    if (helperId === null || helperId === '') {
      save.activeHelperId = null;
      return { ok: true, activeHelperId: null };
    }
    if (!Array.isArray(save.unlockedHelpers) || save.unlockedHelpers.indexOf(helperId) < 0) {
      return { ok: false, reason: 'not_owned' };
    }
    save.activeHelperId = save.activeHelperId === helperId ? null : helperId;
    return { ok: true, activeHelperId: save.activeHelperId };
  }

  function toggleEquipHat(save, chaoId, hatId) {
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!chao) return { ok: false };
    if (hatId === null || chao.hatId === hatId) {
      chao.hatId = null;
      return { ok: true, hatId: null };
    }
    if (save.ownedHats.indexOf(hatId) < 0) return { ok: false };
    chao.hatId = hatId;
    return { ok: true, hatId: hatId };
  }

  var api = {
    isHatUnlocked: isHatUnlocked,
    isEggUnlocked: isEggUnlocked,
    isHelperUnlocked: isHelperUnlocked,
    getShopCatalog: getShopCatalog,
    buyFruit: buyFruit,
    buyHat: buyHat,
    buyEgg: buyEgg,
    buyHelper: buyHelper,
    setActiveHelper: setActiveHelper,
    toggleEquipHat: toggleEquipHat,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayShop = api;
})(typeof window !== 'undefined' ? window : globalThis);

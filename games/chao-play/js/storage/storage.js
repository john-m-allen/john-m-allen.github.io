/* Chao Play — Versioned localStorage Persistence (chaoGarden_save_v1) */
(function (root) {
  'use strict';

  var SAVE_KEY = 'chaoGarden_save_v1';
  var SAVE_VERSION = 1;
  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;

  function getMaxXpForLevel(level) {
    var econ = root.ChaoPlayEconomy;
    if (econ && typeof econ.getXpForLevel === 'function') {
      return econ.getXpForLevel(level);
    }
    var lv = Math.max(1, Math.floor(Number(level) || 1));
    return Math.round(40 * Math.pow(1.07, lv - 1));
  }

  var HELPER_MORPH_THRESHOLD = 100;

  var VALID_GRADES = ['E', 'D', 'C', 'B', 'A', 'S'];
  var VALID_EXPRESSIONS = [
    'big_smile', 'medium_smile', 'small_smile', 'neutral',
    'sad', 'surprised', 'confused', 'wink',
  ];

  var DEFAULT_COLOR_RGB = {
    classic: [77, 208, 225],
    red: [239, 83, 80],
    blue: [66, 165, 245],
    yellow: [255, 202, 40],
    green: [102, 187, 106],
    pink: [240, 98, 146],
    black: [38, 50, 56],
    rainbow: [255, 110, 199],
  };

  function sanitizeRgb(raw, fallbackColorId) {
    if (Array.isArray(raw) && raw.length === 3) {
      var r = Math.floor(Number(raw[0]));
      var g = Math.floor(Number(raw[1]));
      var b = Math.floor(Number(raw[2]));
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return [
          Math.max(0, Math.min(255, r)),
          Math.max(0, Math.min(255, g)),
          Math.max(0, Math.min(255, b)),
        ];
      }
    }
    var preset = DEFAULT_COLOR_RGB[fallbackColorId] || DEFAULT_COLOR_RGB.classic;
    return [preset[0], preset[1], preset[2]];
  }

  function rollStarterGrade() {
    var r = Math.random();
    if (r < 0.08) return 'E';
    if (r < 0.24) return 'D';
    if (r < 0.58) return 'C';
    if (r < 0.82) return 'B';
    if (r < 0.95) return 'A';
    return 'S';
  }

  function rollExpression() {
    return VALID_EXPRESSIONS[Math.floor(Math.random() * VALID_EXPRESSIONS.length) % VALID_EXPRESSIONS.length];
  }

  function createStarterChao(id, name, colorId, presetGrades, expression, eyeId, mouthId) {
    var grades = presetGrades || {
      swim: rollStarterGrade(),
      fly: rollStarterGrade(),
      run: rollStarterGrade(),
      power: rollStarterGrade(),
      stamina: rollStarterGrade(),
    };
    var expr = VALID_EXPRESSIONS.indexOf(expression) >= 0 ? expression : rollExpression();
    var resolvedEyeId = (Catalog && Catalog.sanitizeEyeId) ? Catalog.sanitizeEyeId(eyeId) : null;
    var resolvedMouthId = (Catalog && Catalog.sanitizeMouthId) ? Catalog.sanitizeMouthId(mouthId) : null;
    var resolvedColorId = colorId || 'classic';
    var isRainbow = resolvedColorId === 'rainbow';
    var tieDyePattern = (isRainbow && Catalog && Catalog.generateTieDyePattern)
      ? Catalog.generateTieDyePattern(id || 'starter-rainbow')
      : null;
    return {
      id: id,
      name: name,
      colorId: resolvedColorId,
      baseRgb: sanitizeRgb(null, resolvedColorId),
      isRainbow: isRainbow,
      tieDyePattern: tieDyePattern,
      helperFeedCounts: {},
      helperReached100Order: [],
      helperInfluenceId: null,
      expression: expr,
      eyeId: resolvedEyeId,
      mouthId: resolvedMouthId,
      alignment: 'neutral',
      alignmentScore: 0,
      evolved: false,
      heartReady: false,
      raceStaminaShield: false,
      statLean: null,
      mood: 85,
      belly: 85,
      stamina: 100,
      stats: {
        swim: { level: 1, xp: 0 },
        fly: { level: 1, xp: 0 },
        run: { level: 1, xp: 0 },
        power: { level: 1, xp: 0 },
        stamina: { level: 1, xp: 0 },
      },
      grades: {
        swim: VALID_GRADES.indexOf(grades.swim) >= 0 ? grades.swim : 'C',
        fly: VALID_GRADES.indexOf(grades.fly) >= 0 ? grades.fly : 'C',
        run: VALID_GRADES.indexOf(grades.run) >= 0 ? grades.run : 'C',
        power: VALID_GRADES.indexOf(grades.power) >= 0 ? grades.power : 'C',
        stamina: VALID_GRADES.indexOf(grades.stamina) >= 0 ? grades.stamina : 'C',
      },
      attachments: {
        head: null,
        body: null,
        hands: null,
        feet: null,
        tail: null,
      },
      hatId: null,
      unlockedClasses: ['band', 'archeology', 'choir'],
      completedClasses: [],
      unseenClasses: [],
      firstClearMaster: false,
      firstClearGrandMaster: false,
      trophies: { medal: false, belt: false },
      trophyToggles: { medal: false, belt: false },
      homePos: { x: -1.1, z: 0.9 },
    };
  }

  var STARTER_CLASSES = ['band', 'archeology', 'choir'];
  var VALID_CLASSES = [
    'band', 'archeology', 'choir',
    'pe', 'drama', 'history', 'science', 'smithing',
    'farming', 'baking', 'fishing', 'weaving', 'tailoring',
    'jestering', 'cooking', 'woodcutting', 'painting',
  ];

  function sanitizeClassList(rawList) {
    if (!Array.isArray(rawList)) return [];
    var seen = new Set();
    var out = [];
    for (var i = 0; i < rawList.length; i++) {
      var id = rawList[i];
      if (typeof id === 'string' && VALID_CLASSES.indexOf(id) >= 0 && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }

  function createDefaultSave() {
    return {
      version: SAVE_VERSION,
      gold: 0,
      nextId: 3,
      selectedChaoId: 'chao-1',
      chao: [
        createStarterChao('chao-1', 'Pip', 'classic', {
          swim: 'C',
          fly: 'B',
          run: 'A',
          power: 'C',
          stamina: 'B',
        }, 'big_smile'),
      ],
      eggs: [
        // Starter egg starts ready to hatch (>60s old)
        { id: 'egg-1', colorId: 'pink', baseRgb: [240, 98, 146], isRainbow: false, slotIndex: 0, laidAtMs: 0, inheritedGrades: null },
      ],
      inventory: {
        fruits: { berry: 2, garden_fruit: 0, star_fruit: 0, peach: 0, heart_fruit: 0 },
        animals: {
          dolphin: 0, otter: 0, frog: 0, mermaid: 0,
          mole: 0, beetle: 0, gopher: 0, dragon: 0,
          cheetah: 0, pony: 0, husky: 0, rainbow_unicorn: 0,
          eagle: 0, duck: 0, cardinal: 0, phoenix: 0,
          penguin: 0, seal: 0, bear: 0, bunny: 0, peacock: 0, boar: 0,
        },
        drives: { swim: 0, fly: 0, run: 0, power: 0, stamina: 0 },
      },
      daycare: [],
      ownedHats: [],
      unlockedHelpers: ['sonic'],
      activeHelperId: 'sonic',
      wonCups: [],
      claimedFirstClearCups: [],
      masterCupUnlocked: false,
      grandMasterCupUnlocked: false,
      pendingEvolutionIds: [],
      activeJob: null,
      learning: {
        nextExerciseIndex: 0,
        recentLetters: [],
        exercisesCompleted: 0,
      },
      settings: {
        soundMuted: false,
      },
    };
  }

  function clampNum(val, min, max, fallback) {
    var n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function sanitizeStat(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var level = Math.floor(clampNum(src.level, 1, 20, 1));
    var maxXp = level >= 20 ? 0 : Math.max(0, getMaxXpForLevel(level) - 1);
    return {
      level: level,
      xp: Math.floor(clampNum(src.xp, 0, maxXp, 0)),
    };
  }

  function sanitizeGrades(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var out = {};
    ['swim', 'fly', 'run', 'power', 'stamina'].forEach(function (k) {
      var g = typeof src[k] === 'string' ? src[k].toUpperCase() : '';
      out[k] = VALID_GRADES.indexOf(g) >= 0 ? g : 'C';
    });
    return out;
  }

  function sanitizeChao(raw, idx) {
    var expr = (typeof raw.expression === 'string' && VALID_EXPRESSIONS.indexOf(raw.expression) >= 0)
      ? raw.expression
      : undefined;
    var rawEyeId = (Catalog && Catalog.sanitizeEyeId) ? Catalog.sanitizeEyeId(raw.eyeId) : null;
    var rawMouthId = (Catalog && Catalog.sanitizeMouthId) ? Catalog.sanitizeMouthId(raw.mouthId) : null;
    var base = createStarterChao(
      typeof raw.id === 'string' && raw.id ? raw.id : 'chao-' + (idx + 1),
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 16) : 'Pip',
      typeof raw.colorId === 'string' ? raw.colorId : 'classic',
      raw.grades ? sanitizeGrades(raw.grades) : undefined,
      expr,
      rawEyeId && rawMouthId ? rawEyeId : null,
      rawEyeId && rawMouthId ? rawMouthId : null
    );
    var align = raw.alignment === 'hero' || raw.alignment === 'dark' ? raw.alignment : 'neutral';
    base.baseRgb = sanitizeRgb(raw.baseRgb, base.colorId);
    base.isRainbow = typeof raw.isRainbow === 'boolean' ? raw.isRainbow : (base.colorId === 'rainbow');
    if (base.isRainbow && Catalog && Catalog.sanitizeTieDyePattern) {
      // Preserve saved tieDyePattern verbatim; migrate legacy Rainbow Chao deterministically ONCE from chao.id
      base.tieDyePattern = Catalog.sanitizeTieDyePattern(raw.tieDyePattern, base.id);
    } else {
      base.tieDyePattern = null;
    }
    var counts = {};
    if (raw.helperFeedCounts && typeof raw.helperFeedCounts === 'object') {
      Object.keys(raw.helperFeedCounts).forEach(function (hid) {
        if (typeof hid === 'string' && hid) {
          var v = Math.floor(Number(raw.helperFeedCounts[hid]) || 0);
          if (v > 0) counts[hid] = v;
        }
      });
    }
    base.helperFeedCounts = counts;
    var order = [];
    if (Array.isArray(raw.helperReached100Order)) {
      raw.helperReached100Order.forEach(function (hid) {
        if (typeof hid === 'string' && hid && (counts[hid] || 0) >= HELPER_MORPH_THRESHOLD && order.indexOf(hid) < 0) {
          order.push(hid);
        }
      });
    }
    Object.keys(counts).forEach(function (hid) {
      if (counts[hid] >= HELPER_MORPH_THRESHOLD && order.indexOf(hid) < 0) {
        order.push(hid);
      }
    });
    base.helperReached100Order = order;
    // Resolve winning helper influence (highest count >= 100, tie-break by first in order)
    var bestHid = null;
    var bestCount = HELPER_MORPH_THRESHOLD - 1;
    order.forEach(function (hid) {
      var c = counts[hid] || 0;
      if (c > bestCount) {
        bestCount = c;
        bestHid = hid;
      }
    });
    base.helperInfluenceId = bestHid;
    base.alignment = align;
    base.alignmentScore = clampNum(raw.alignmentScore, -100, 100, 0);
    base.evolved = Boolean(raw.evolved);
    base.heartReady = Boolean(raw.heartReady);
    base.raceStaminaShield = Boolean(raw.raceStaminaShield);
    base.statLean = ['swim', 'fly', 'run', 'power', 'stamina'].indexOf(raw.statLean) >= 0 ? raw.statLean : null;
    base.mood = clampNum(raw.mood, 20, 100, 85);
    base.belly = clampNum(raw.belly, 20, 100, 85);
    base.stamina = clampNum(raw.stamina, 20, 100, 100);
    if (raw.stats && typeof raw.stats === 'object') {
      base.stats.swim = sanitizeStat(raw.stats.swim);
      base.stats.fly = sanitizeStat(raw.stats.fly);
      base.stats.run = sanitizeStat(raw.stats.run);
      base.stats.power = sanitizeStat(raw.stats.power);
      base.stats.stamina = sanitizeStat(raw.stats.stamina);
    }
    if (raw.attachments && typeof raw.attachments === 'object') {
      ['head', 'body', 'hands', 'feet', 'tail'].forEach(function (slot) {
        var v = raw.attachments[slot];
        base.attachments[slot] = typeof v === 'string' && v ? v : null;
      });
      // Migrate legacy slot keys softly
      if (!base.attachments.head && (raw.attachments.ears || raw.attachments.forehead)) {
        base.attachments.head = raw.attachments.ears || raw.attachments.forehead;
      }
      if (!base.attachments.body && raw.attachments.back) {
        base.attachments.body = raw.attachments.back;
      }
      if (!base.attachments.hands && raw.attachments.arms) {
        base.attachments.hands = raw.attachments.arms;
      }
    }
    base.hatId = typeof raw.hatId === 'string' && raw.hatId ? raw.hatId : null;
    var unlocked = sanitizeClassList(raw.unlockedClasses);
    STARTER_CLASSES.forEach(function (sc) {
      if (unlocked.indexOf(sc) < 0) unlocked.push(sc);
    });
    var completed = sanitizeClassList(raw.completedClasses).filter(function (id) {
      return unlocked.indexOf(id) >= 0;
    });
    var unseen = sanitizeClassList(raw.unseenClasses).filter(function (id) {
      return unlocked.indexOf(id) >= 0 && completed.indexOf(id) < 0;
    });
    base.unlockedClasses = unlocked;
    base.completedClasses = completed;
    base.unseenClasses = unseen;
    var rawTrophies = raw.trophies && typeof raw.trophies === 'object' ? raw.trophies : {};
    var hasMedal = Boolean(rawTrophies.medal);
    var hasBelt = Boolean(rawTrophies.belt);
    base.trophies = { medal: hasMedal, belt: hasBelt };
    var rawToggles = raw.trophyToggles && typeof raw.trophyToggles === 'object' ? raw.trophyToggles : {};
    base.trophyToggles = {
      medal: hasMedal ? (typeof rawToggles.medal === 'boolean' ? rawToggles.medal : true) : false,
      belt: hasBelt ? (typeof rawToggles.belt === 'boolean' ? rawToggles.belt : true) : false,
    };
    base.firstClearMaster = Boolean(raw.firstClearMaster || hasMedal);
    base.firstClearGrandMaster = Boolean(raw.firstClearGrandMaster || hasBelt);
    if (raw.homePos && typeof raw.homePos === 'object') {
      base.homePos = {
        x: clampNum(raw.homePos.x, -9, 9, base.homePos.x),
        z: clampNum(raw.homePos.z, -9, 9, base.homePos.z),
      };
    }
    return base;
  }

  function migrateSave(raw) {
    if (!raw || typeof raw !== 'object') return createDefaultSave();
    var out = createDefaultSave();
    out.version = SAVE_VERSION;
    out.gold = Math.max(0, Math.floor(Number(raw.gold) || 0));
    out.nextId = Math.max(3, Math.floor(Number(raw.nextId) || 3));

    if (Array.isArray(raw.daycare)) {
      out.daycare = raw.daycare.slice(0, 20).map(sanitizeChao);
    }
    if (Array.isArray(raw.chao) && raw.chao.length > 0) {
      var allSan = raw.chao.map(sanitizeChao);
      out.chao = allSan.slice(0, 5);
      if (allSan.length > 5) {
        var extra = allSan.slice(5);
        extra.forEach(function (ec) {
          if (out.daycare.length < 20) out.daycare.push(ec);
        });
      }
    }
    if (Array.isArray(raw.eggs)) {
      out.eggs = raw.eggs.slice(0, 6).map(function (e, i) {
        var laid = Number(e.laidAtMs);
        var eColorId = typeof e.colorId === 'string' && e.colorId ? e.colorId : 'classic';
        var eEye = (Catalog && Catalog.sanitizeEyeId) ? Catalog.sanitizeEyeId(e.eyeId) : null;
        var eMouth = (Catalog && Catalog.sanitizeMouthId) ? Catalog.sanitizeMouthId(e.mouthId) : null;
        var eExpr = (typeof e.expression === 'string' && VALID_EXPRESSIONS.indexOf(e.expression) >= 0) ? e.expression : null;
        var eIsRainbow = typeof e.isRainbow === 'boolean' ? e.isRainbow : (eColorId === 'rainbow');
        var eTieDye = (eIsRainbow && Catalog && Catalog.sanitizeTieDyePattern)
          ? Catalog.sanitizeTieDyePattern(e.tieDyePattern, e.id || ('egg-' + (i + 1)))
          : null;
        return {
          id: typeof e.id === 'string' && e.id ? e.id : 'egg-' + (i + 1),
          colorId: eColorId,
          baseRgb: sanitizeRgb(e.baseRgb, eColorId),
          isRainbow: eIsRainbow,
          tieDyePattern: eTieDye,
          slotIndex: Math.floor(clampNum(e.slotIndex, 0, 5, i)),
          laidAtMs: Number.isFinite(laid) && laid >= 0 ? laid : 0,
          inheritedGrades: e.inheritedGrades ? sanitizeGrades(e.inheritedGrades) : null,
          eyeId: eEye && eMouth ? eEye : null,
          mouthId: eEye && eMouth ? eMouth : null,
          expression: eExpr,
        };
      });
    }
    var hasSelected = out.chao.some(function (c) { return c.id === raw.selectedChaoId; });
    out.selectedChaoId = hasSelected ? raw.selectedChaoId : out.chao[0].id;

    if (raw.inventory && typeof raw.inventory === 'object') {
      var inv = raw.inventory;
      ['fruits', 'animals', 'drives'].forEach(function (bucket) {
        if (inv[bucket] && typeof inv[bucket] === 'object') {
          Object.keys(out.inventory[bucket]).forEach(function (k) {
            out.inventory[bucket][k] = Math.max(0, Math.floor(Number(inv[bucket][k]) || 0));
          });
        }
      });
    }
    if (Array.isArray(raw.ownedHats)) {
      out.ownedHats = Array.from(new Set(raw.ownedHats.filter(function (x) { return typeof x === 'string'; })));
    }
    if (Array.isArray(raw.unlockedHelpers)) {
      out.unlockedHelpers = Array.from(new Set(raw.unlockedHelpers.filter(function (x) { return typeof x === 'string'; })));
    }
    if (out.unlockedHelpers.indexOf('sonic') < 0) {
      out.unlockedHelpers.unshift('sonic');
    }
    if (typeof raw.activeHelperId === 'string' && out.unlockedHelpers.indexOf(raw.activeHelperId) >= 0) {
      out.activeHelperId = raw.activeHelperId;
    } else if (raw.activeHelperId === null) {
      out.activeHelperId = null;
    } else {
      out.activeHelperId = 'sonic';
    }
    if (Array.isArray(raw.wonCups)) {
      out.wonCups = Array.from(new Set(raw.wonCups.filter(function (x) { return typeof x === 'string'; })));
    }
    var BASE_CATS = ['run', 'swim', 'arena', 'sky'];
    var ALL_BASE_IDS = [];
    BASE_CATS.forEach(function (cid) {
      for (var lv = 1; lv <= 8; lv++) ALL_BASE_IDS.push(cid + '_' + lv);
    });
    if (Array.isArray(raw.claimedFirstClearCups)) {
      out.claimedFirstClearCups = Array.from(new Set(raw.claimedFirstClearCups.filter(function (x) { return typeof x === 'string'; })));
    } else {
      // Pre-existing save migration: treat already-won base cups as already claimed globally
      out.claimedFirstClearCups = out.wonCups.filter(function (id) { return ALL_BASE_IDS.indexOf(id) >= 0; });
    }
    var allBaseCleared = ALL_BASE_IDS.every(function (id) { return out.wonCups.indexOf(id) >= 0; });
    out.masterCupUnlocked = Boolean(raw.masterCupUnlocked) || allBaseCleared;
    var hasMasterWin = out.wonCups.indexOf('master_1') >= 0 || out.chao.some(function (c) { return c.trophies && c.trophies.medal; }) || out.daycare.some(function (c) { return c.trophies && c.trophies.medal; });
    out.grandMasterCupUnlocked = Boolean(raw.grandMasterCupUnlocked) || hasMasterWin;
    if (Array.isArray(raw.pendingEvolutionIds)) {
      out.pendingEvolutionIds = Array.from(new Set(raw.pendingEvolutionIds.filter(function (x) {
        return typeof x === 'string' && out.chao.some(function (c) { return c.id === x && !c.evolved; });
      })));
    }
    if (raw.activeJob && typeof raw.activeJob === 'object' && raw.activeJob.jobId && raw.activeJob.chaoId) {
      var jobChaoOk = out.chao.some(function (c) { return c.id === raw.activeJob.chaoId; });
      if (jobChaoOk) {
        out.activeJob = {
          jobId: String(raw.activeJob.jobId),
          chaoId: String(raw.activeJob.chaoId),
          startedAtMs: Math.max(0, Number(raw.activeJob.startedAtMs) || Date.now()),
          durationSec: clampNum(raw.activeJob.durationSec, 5, 120, 45),
          completed: Boolean(raw.activeJob.completed),
        };
      }
    }
    if (raw.learning && typeof raw.learning === 'object') {
      out.learning.nextExerciseIndex = Math.max(0, Math.floor(Number(raw.learning.nextExerciseIndex) || 0)) % 3;
      out.learning.exercisesCompleted = Math.max(0, Math.floor(Number(raw.learning.exercisesCompleted) || 0));
      if (Array.isArray(raw.learning.recentLetters)) {
        out.learning.recentLetters = raw.learning.recentLetters
          .filter(function (l) { return typeof l === 'string' && /^[A-Z]$/.test(l); })
          .slice(-26);
      }
    }
    if (raw.settings && typeof raw.settings === 'object') {
      out.settings.soundMuted = Boolean(raw.settings.soundMuted);
    }
    return out;
  }

  function loadSave(storageObj) {
    var store = storageObj || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return createDefaultSave();
    try {
      var text = store.getItem(SAVE_KEY);
      if (!text) return createDefaultSave();
      var parsed = JSON.parse(text);
      return migrateSave(parsed);
    } catch {
      return createDefaultSave();
    }
  }

  function persistSave(save, storageObj) {
    var store = storageObj || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return false;
    try {
      store.setItem(SAVE_KEY, JSON.stringify(save));
      return true;
    } catch {
      return false;
    }
  }

  function clearSave(storageObj) {
    var store = storageObj || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    try { store.removeItem(SAVE_KEY); } catch {}
  }

  var api = {
    SAVE_KEY: SAVE_KEY,
    SAVE_VERSION: SAVE_VERSION,
    VALID_EXPRESSIONS: VALID_EXPRESSIONS,
    rollExpression: rollExpression,
    createStarterChao: createStarterChao,
    createDefaultSave: createDefaultSave,
    migrateSave: migrateSave,
    loadSave: loadSave,
    persistSave: persistSave,
    clearSave: clearSave,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayStorage = api;
})(typeof window !== 'undefined' ? window : globalThis);

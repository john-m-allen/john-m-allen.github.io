/* Chao Play — Static Data Catalog (Colors, Expressions, Animals, Hats, Fruits, Jobs, 4x8 Cups, Helpers, Clinic Anims) */
(function (root) {
  'use strict';

  var STATS = ['swim', 'fly', 'run', 'power', 'stamina'];

  var STAT_META = {
    swim: { id: 'swim', label: 'Swim', short: 'Sw', color: '#29b6f6', light: '#b3e5fc', dark: '#0277bd' },
    fly: { id: 'fly', label: 'Fly', short: 'Fl', color: '#ab47bc', light: '#e1bee7', dark: '#6a1b9a' },
    run: { id: 'run', label: 'Run', short: 'Ru', color: '#66bb6a', light: '#c8e6c9', dark: '#2e7d32' },
    power: { id: 'power', label: 'Power', short: 'Po', color: '#ff7043', light: '#ffccbc', dark: '#d84315' },
    stamina: { id: 'stamina', label: 'Stamina', short: 'St', color: '#fbc02d', light: '#fff9c4', dark: '#f57f17' },
  };

  // Permanent passive hidden modifiers (letter grades visible only on Doctor's Health Chart; NO % shown in UI)
  var GRADE_ORDER = ['E', 'D', 'C', 'B', 'A', 'S'];
  var GRADE_WEIGHTS = { E: 30, D: 30, C: 20, B: 13, A: 5, S: 2 };
  var GRADE_META = {
    E: { id: 'E', mod: -0.20, mult: 0.80, color: '#78909c', bg: '#eceff1' },
    D: { id: 'D', mod: -0.10, mult: 0.90, color: '#ef6c00', bg: '#fff3e0' },
    C: { id: 'C', mod: 0.00, mult: 1.00, color: '#0288d1', bg: '#e1f5fe' },
    B: { id: 'B', mod: 0.10, mult: 1.10, color: '#2e7d32', bg: '#e8f5e9' },
    A: { id: 'A', mod: 0.20, mult: 1.20, color: '#d81b60', bg: '#fce4ec' },
    S: { id: 'S', mod: 0.25, mult: 1.25, color: '#b8860b', bg: '#fff8e1' },
  };

  // Kid-friendly facial expressions rolled randomly when a Chao hatches
  var EXPRESSIONS = [
    { id: 'big_smile', label: 'Big Smile' },
    { id: 'medium_smile', label: 'Happy' },
    { id: 'small_smile', label: 'Sweet Smile' },
    { id: 'neutral', label: 'Calm' },
    { id: 'sad', label: 'Pouty' },
    { id: 'surprised', label: 'Surprised' },
    { id: 'confused', label: 'Curious' },
    { id: 'wink', label: 'Wink' },
  ];

  // Additive vector-style eye variations (paired with MOUTH_STYLES; legacy EXPRESSIONS remain intact)
  var EYE_STYLES = [
    { id: 'normal_blue_oval', label: 'Blue Oval' },
    { id: 'flat_lid_blue', label: 'Sleepy Lid' },
    { id: 'slanted_double_lid', label: 'Double Lid' },
    { id: 'sharp_wedge', label: 'Sharp Wedge' },
    { id: 'spiral_dizzy', label: 'Swirl Dizzy' },
  ];

  // Additive vector-style mouth variations
  var MOUTH_STYLES = [
    { id: 'smile_v', label: 'Tiny Smile' },
    { id: 'frown_caret', label: 'Tiny Pout' },
    { id: 'oval_red_o', label: 'O Mouth' },
    { id: 'none', label: 'No Mouth' },
    { id: 'wide_smile_red', label: 'Wide Smile' },
    { id: 'sharp_teeth_grin', label: 'Toothy Grin' },
    { id: 'wide_frown_red', label: 'Big Frown' },
    { id: 'wavy_squiggle', label: 'Wavy' },
  ];

  // 14 unique classic pairings combining the additive eye & mouth styles
  var FACE_PRESETS = [
    { id: 'classic_blue_smile', eyeId: 'normal_blue_oval', mouthId: 'smile_v', expression: 'small_smile' },
    { id: 'classic_blue_frown', eyeId: 'normal_blue_oval', mouthId: 'frown_caret', expression: 'sad' },
    { id: 'classic_blue_o', eyeId: 'normal_blue_oval', mouthId: 'oval_red_o', expression: 'surprised' },
    { id: 'classic_blue_grin', eyeId: 'normal_blue_oval', mouthId: 'sharp_teeth_grin', expression: 'big_smile' },
    { id: 'sleepy_blank', eyeId: 'flat_lid_blue', mouthId: 'none', expression: 'neutral' },
    { id: 'double_lid_o', eyeId: 'slanted_double_lid', mouthId: 'oval_red_o', expression: 'surprised' },
    { id: 'double_lid_wide_smile', eyeId: 'slanted_double_lid', mouthId: 'wide_smile_red', expression: 'big_smile' },
    { id: 'double_lid_smile', eyeId: 'slanted_double_lid', mouthId: 'smile_v', expression: 'medium_smile' },
    { id: 'double_lid_frown', eyeId: 'slanted_double_lid', mouthId: 'frown_caret', expression: 'sad' },
    { id: 'double_lid_wavy', eyeId: 'slanted_double_lid', mouthId: 'wavy_squiggle', expression: 'confused' },
    { id: 'wedge_frown', eyeId: 'sharp_wedge', mouthId: 'wide_frown_red', expression: 'sad' },
    { id: 'wedge_smile', eyeId: 'sharp_wedge', mouthId: 'smile_v', expression: 'small_smile' },
    { id: 'wedge_grin', eyeId: 'sharp_wedge', mouthId: 'sharp_teeth_grin', expression: 'big_smile' },
    { id: 'dizzy_frown', eyeId: 'spiral_dizzy', mouthId: 'wide_frown_red', expression: 'confused' },
  ];

  var EYE_STYLE_IDS = EYE_STYLES.map(function (e) { return e.id; });
  var MOUTH_STYLE_IDS = MOUTH_STYLES.map(function (m) { return m.id; });
  var MOUTH_TO_FALLBACK_EXPR = {
    smile_v: 'small_smile',
    frown_caret: 'sad',
    oval_red_o: 'surprised',
    none: 'neutral',
    wide_smile_red: 'big_smile',
    sharp_teeth_grin: 'big_smile',
    wide_frown_red: 'sad',
    wavy_squiggle: 'confused',
  };

  function sanitizeEyeId(id) {
    return (typeof id === 'string' && EYE_STYLE_IDS.indexOf(id) >= 0) ? id : null;
  }

  function sanitizeMouthId(id) {
    return (typeof id === 'string' && MOUTH_STYLE_IDS.indexOf(id) >= 0) ? id : null;
  }

  function rollFaceCombo(rngFn) {
    var rng = rngFn || Math.random;
    var bucket = rng();
    // 30% legacy expressions, 45% curated 14 classic presets, 25% free eye+mouth mix-and-match
    if (bucket < 0.30) {
      var legacy = EXPRESSIONS[Math.floor(rng() * EXPRESSIONS.length) % EXPRESSIONS.length];
      return { expression: legacy.id, eyeId: null, mouthId: null };
    }
    if (bucket < 0.75) {
      var preset = FACE_PRESETS[Math.floor(rng() * FACE_PRESETS.length) % FACE_PRESETS.length];
      return { expression: preset.expression, eyeId: preset.eyeId, mouthId: preset.mouthId };
    }
    var eye = EYE_STYLES[Math.floor(rng() * EYE_STYLES.length) % EYE_STYLES.length];
    var mouth = MOUTH_STYLES[Math.floor(rng() * MOUTH_STYLES.length) % MOUTH_STYLES.length];
    return {
      expression: MOUTH_TO_FALLBACK_EXPR[mouth.id] || 'medium_smile',
      eyeId: eye.id,
      mouthId: mouth.id,
    };
  }

  function getFaceLabel(exprId, eyeId, mouthId) {
    var eId = sanitizeEyeId(eyeId);
    var mId = sanitizeMouthId(mouthId);
    if (eId && mId) {
      var eDef = EYE_STYLES.find(function (x) { return x.id === eId; });
      var mDef = MOUTH_STYLES.find(function (x) { return x.id === mId; });
      if (eDef && mDef) return eDef.label + ' + ' + mDef.label;
    }
    for (var i = 0; i < EXPRESSIONS.length; i++) {
      if (EXPRESSIONS[i].id === exprId) return EXPRESSIONS[i].label;
    }
    return 'Happy';
  }

  // ---- 35 Autonomous Chao Idle Animations (Data-Driven Registry + Tendency Blending + Pure Pose Evaluator) ----
  var IDLE_TENDENCY_GROUPS = ['happy_kind', 'fierce', 'calm_serious', 'sad_low', 'silly_dizzy'];

  var CHAO_IDLE_ANIMS = [
    { id: 'happy', label: 'Happy', duration: 2.6, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'wide_smile_red' }, ballProp: 'none', fx: 'none' },
    { id: 'sad', label: 'Sad', duration: 3.2, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'wide_frown_red' }, ballProp: 'none', fx: 'none' },
    { id: 'angry', label: 'Angry', duration: 2.8, tendencyGroup: 'fierce', faceOverride: { eyeId: 'sharp_wedge', mouthId: 'frown_caret' }, ballProp: 'none', fx: 'none' },
    { id: 'confused', label: 'Confused', duration: 3.0, tendencyGroup: 'silly_dizzy', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'wavy_squiggle' }, ballProp: 'question', fx: 'none' },
    { id: 'pleased', label: 'Pleased', duration: 2.8, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'smile_v' }, ballProp: 'none', fx: 'none' },
    { id: 'pain', label: 'Oops/Bonk', duration: 2.6, tendencyGroup: 'silly_dizzy', faceOverride: { eyeId: 'sharp_wedge', mouthId: 'wavy_squiggle' }, ballProp: 'swirl', fx: 'none' },
    { id: 'scared', label: 'Scared', duration: 2.8, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'wavy_squiggle' }, ballProp: 'none', fx: 'none' },
    { id: 'serious', label: 'Serious', duration: 3.2, tendencyGroup: 'calm_serious', faceOverride: { eyeId: 'flat_lid_blue', mouthId: 'none' }, ballProp: 'none', fx: 'none' },
    { id: 'silly', label: 'Silly', duration: 2.8, tendencyGroup: 'silly_dizzy', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'wide_smile_red' }, ballProp: 'swirl', fx: 'none' },
    { id: 'flirty', label: 'Flirty', duration: 2.9, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'smile_v' }, ballProp: 'heart', fx: 'sparkle' },
    { id: 'nervous', label: 'Nervous', duration: 2.9, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'wavy_squiggle' }, ballProp: 'none', fx: 'none' },
    { id: 'tired', label: 'Tired', duration: 3.6, tendencyGroup: 'calm_serious', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'oval_red_o' }, ballProp: 'none', fx: 'none' },
    { id: 'shocked', label: 'Shocked', duration: 2.2, tendencyGroup: 'silly_dizzy', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'oval_red_o' }, ballProp: 'exclamation', fx: 'none' },
    { id: 'irritated', label: 'Irritated', duration: 2.8, tendencyGroup: 'fierce', faceOverride: { eyeId: 'flat_lid_blue', mouthId: 'frown_caret' }, ballProp: 'none', fx: 'none' },
    { id: 'baffled', label: 'Whoa?!', duration: 2.7, tendencyGroup: 'silly_dizzy', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'oval_red_o' }, ballProp: 'none', fx: 'none' },
    { id: 'rage', label: 'Big Tantrum', duration: 3.0, tendencyGroup: 'fierce', faceOverride: { eyeId: 'sharp_wedge', mouthId: 'wide_frown_red' }, ballProp: 'none', fx: 'dust' },
    { id: 'disgusted', label: 'Disgusted', duration: 2.7, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'wavy_squiggle' }, ballProp: 'none', fx: 'none' },
    { id: 'confident', label: 'Confident', duration: 2.9, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'smile_v' }, ballProp: 'none', fx: 'none' },
    { id: 'dizzy', label: 'Dizzy', duration: 3.2, tendencyGroup: 'silly_dizzy', faceOverride: { eyeId: 'spiral_dizzy', mouthId: 'wavy_squiggle' }, ballProp: 'none', fx: 'none' },
    { id: 'concerned', label: 'Concerned', duration: 2.9, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'oval_red_o' }, ballProp: 'none', fx: 'none' },
    { id: 'curious', label: 'Curious', duration: 3.0, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'oval_red_o' }, ballProp: 'question', fx: 'none' },
    { id: 'pouty', label: 'Pouty', duration: 3.0, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'frown_caret' }, ballProp: 'none', fx: 'none' },
    { id: 'sick', label: 'Sniffly/Woozy', duration: 3.4, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'wide_frown_red' }, ballProp: 'none', fx: 'none' },
    { id: 'laughing', label: 'Laughing', duration: 2.6, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'wide_smile_red' }, ballProp: 'none', fx: 'none' },
    { id: 'embarrassed', label: 'Shy', duration: 3.0, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'frown_caret' }, ballProp: 'none', fx: 'none' },
    { id: 'incredulous', label: 'Really?', duration: 2.9, tendencyGroup: 'calm_serious', faceOverride: { eyeId: 'flat_lid_blue', mouthId: 'frown_caret' }, ballProp: 'none', fx: 'none' },
    { id: 'bored', label: 'Bored', duration: 3.6, tendencyGroup: 'calm_serious', faceOverride: { eyeId: 'flat_lid_blue', mouthId: 'frown_caret' }, ballProp: 'none', fx: 'none' },
    { id: 'snooty', label: 'Snooty', duration: 3.0, tendencyGroup: 'fierce', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'smile_v' }, ballProp: 'none', fx: 'none' },
    { id: 'cold', label: 'Cold', duration: 3.1, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'slanted_double_lid', mouthId: 'wavy_squiggle' }, ballProp: 'none', fx: 'water_chill' },
    { id: 'calm', label: 'Calm', duration: 3.4, tendencyGroup: 'calm_serious', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'smile_v' }, ballProp: 'none', fx: 'none' },
    { id: 'crying', label: 'Crying', duration: 3.1, tendencyGroup: 'sad_low', faceOverride: { eyeId: 'sharp_wedge', mouthId: 'wide_frown_red' }, ballProp: 'none', fx: 'teardrops' },
    { id: 'devious', label: 'Devious', duration: 3.0, tendencyGroup: 'fierce', faceOverride: { eyeId: 'sharp_wedge', mouthId: 'sharp_teeth_grin' }, ballProp: 'none', fx: 'dust' },
    { id: 'pensive', label: 'Pensive', duration: 3.4, tendencyGroup: 'calm_serious', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'none' }, ballProp: 'none', fx: 'none' },
    { id: 'excited', label: 'Excited', duration: 2.5, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'normal_blue_oval', mouthId: 'wide_smile_red' }, ballProp: 'heart', fx: 'sparkle' },
    { id: 'triumph', label: 'Triumph', duration: 2.8, tendencyGroup: 'happy_kind', faceOverride: { eyeId: 'sharp_wedge', mouthId: 'smile_v' }, ballProp: 'none', fx: 'sparkle' },
  ];

  var CHAO_IDLE_ANIM_MAP = {};
  CHAO_IDLE_ANIMS.forEach(function (a) { CHAO_IDLE_ANIM_MAP[a.id] = a; });

  var EYE_TENDENCY_MAP = {
    normal_blue_oval: 'happy_kind',
    flat_lid_blue: 'calm_serious',
    slanted_double_lid: 'calm_serious',
    sharp_wedge: 'fierce',
    spiral_dizzy: 'silly_dizzy',
  };

  var MOUTH_TENDENCY_MAP = {
    smile_v: 'happy_kind',
    wide_smile_red: 'happy_kind',
    oval_red_o: 'happy_kind',
    sharp_teeth_grin: 'fierce',
    none: 'calm_serious',
    frown_caret: 'sad_low',
    wide_frown_red: 'sad_low',
    wavy_squiggle: 'sad_low',
  };

  var LEGACY_EXPR_TENDENCY_MAP = {
    big_smile: 'happy_kind',
    medium_smile: 'happy_kind',
    small_smile: 'happy_kind',
    wink: 'happy_kind',
    neutral: 'calm_serious',
    sad: 'sad_low',
    surprised: 'silly_dizzy',
    confused: 'silly_dizzy',
  };

  function getChaoFaceTendency(eyeId, mouthId, expression) {
    var weights = {
      happy_kind: 0.25,
      fierce: 0.25,
      calm_serious: 0.25,
      sad_low: 0.25,
      silly_dizzy: 0.25,
    };
    var safeEye = sanitizeEyeId(eyeId);
    var safeMouth = sanitizeMouthId(mouthId);
    var legacyArg = (!safeEye && !safeMouth && typeof eyeId === 'string' && LEGACY_EXPR_TENDENCY_MAP[eyeId])
      ? eyeId
      : (typeof expression === 'string' ? expression : null);
    var eyeGroup = safeEye ? EYE_TENDENCY_MAP[safeEye] : null;
    var mouthGroup = safeMouth ? MOUTH_TENDENCY_MAP[safeMouth] : null;
    var legacyGroup = legacyArg ? (LEGACY_EXPR_TENDENCY_MAP[legacyArg] || 'happy_kind') : null;

    if (eyeGroup) weights[eyeGroup] += 4.2;
    if (mouthGroup) weights[mouthGroup] += 4.2;
    if (eyeGroup && mouthGroup && eyeGroup === mouthGroup) {
      weights[eyeGroup] += 2.6;
    }
    // Cross-group affinity nudges matching prompt tendency groups
    if (safeEye === 'slanted_double_lid') weights.sad_low += 1.0;
    if (safeEye === 'sharp_wedge') weights.happy_kind += 0.35;
    if (safeMouth === 'oval_red_o') weights.silly_dizzy += 1.3;
    if (!eyeGroup && !mouthGroup && legacyGroup) {
      weights[legacyGroup] += 8.0;
    }
    return { weights: weights, eyeGroup: eyeGroup || legacyGroup || null, mouthGroup: mouthGroup || legacyGroup || null };
  }

  function pickWeightedAnim(candidates, weights, rng, animBonus) {
    var bonus = animBonus || null;
    var total = 0;
    for (var i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      var baseW = Math.max(0.05, weights[cand.tendencyGroup] || 0.25);
      var extra = bonus && bonus[cand.id] ? bonus[cand.id] : 0;
      total += baseW + extra;
    }
    var roll = rng() * total;
    var acc = 0;
    for (var j = 0; j < candidates.length; j++) {
      var cand2 = candidates[j];
      var baseW2 = Math.max(0.05, weights[cand2.tendencyGroup] || 0.25);
      var extra2 = bonus && bonus[cand2.id] ? bonus[cand2.id] : 0;
      acc += baseW2 + extra2;
      if (roll < acc) return cand2;
    }
    return candidates[candidates.length - 1];
  }

  var HIGH_MOOD_IDLES = ['happy', 'excited', 'laughing', 'silly', 'flirty', 'triumph', 'confident', 'pleased'];
  var MID_MOOD_IDLES = ['curious', 'baffled', 'pleased', 'calm'];
  var LOW_MOOD_IDLES = ['calm', 'tired', 'pensive', 'pleased', 'serious'];

  function selectIdleAction(chao, opts) {
    var options = opts || {};
    var rng = typeof options.rng === 'function' ? options.rng : Math.random;
    var lastId = options.lastId || null;
    var c = chao || {};
    var completed = Array.isArray(c.completedClasses)
      ? c.completedClasses.filter(function (id) { return typeof id === 'string' && id.length > 0; })
      : [];

    var r = rng();
    var pickClass = false;
    var pickTendency = false;

    if (completed.length > 0) {
      // Exact 1/2 tendency · 1/4 uniform random across all 35 · 1/4 learned class activity
      if (r < 0.50) {
        pickTendency = true;
      } else if (r < 0.75) {
        pickTendency = false;
      } else {
        pickClass = true;
      }
    } else {
      // Exact conditional redistribution when 0 completed classes: 2/3 tendency · 1/3 uniform random
      if (r < (2 / 3)) {
        pickTendency = true;
      } else {
        pickTendency = false;
      }
    }

    if (pickClass) {
      var classPool = completed.length > 1
        ? completed.filter(function (id) { return id !== lastId; })
        : completed;
      if (classPool.length === 0) classPool = completed;
      var clsId = classPool[Math.floor(rng() * classPool.length) % classPool.length];
      return { type: 'class', id: clsId, classId: clsId };
    }

    var exprPool = CHAO_IDLE_ANIMS.length > 1
      ? CHAO_IDLE_ANIMS.filter(function (a) { return a.id !== lastId; })
      : CHAO_IDLE_ANIMS;
    if (exprPool.length === 0) exprPool = CHAO_IDLE_ANIMS;

    if (!pickTendency) {
      var uni = exprPool[Math.floor(rng() * exprPool.length) % exprPool.length];
      return { type: 'expression', id: uni.id, anim: uni };
    }

    var tend = getChaoFaceTendency(c.eyeId || null, c.mouthId || null, c.expression || null);
    var w = tend.weights;
    // 3 gentle positive-only mood tiers while keeping face personality dominant (never boost sad/distressed idles)
    var mood = typeof c.mood === 'number' ? c.mood : 85;
    var animBonus = {};
    if (mood >= 80) {
      // High (80-100): boost playful/social/dance/wave idles
      HIGH_MOOD_IDLES.forEach(function (id) { animBonus[id] = 0.75; });
    } else if (mood >= 45) {
      // Mid (45-79): standard curious idle pool
      MID_MOOD_IDLES.forEach(function (id) { animBonus[id] = 0.35; });
    } else {
      // Low (20-44): boost calm/sleepy/cuddly idles (sitting, yawning, resting — never sad/distressed)
      LOW_MOOD_IDLES.forEach(function (id) { animBonus[id] = 0.75; });
    }
    var picked = pickWeightedAnim(exprPool, w, rng, animBonus);
    return { type: 'expression', id: picked.id, anim: picked };
  }

  function smooth01(x) {
    var v = Math.max(0, Math.min(1, x));
    return v * v * (3 - 2 * v);
  }

  function evaluateIdlePose(animId, rawT) {
    var t = Number.isFinite(rawT) ? Math.max(0, Math.min(1, rawT)) : 0;
    var blendIn = smooth01(t / 0.16);
    var blendOut = smooth01((1 - t) / 0.16);
    var env = Math.min(blendIn, blendOut);
    var pi = Math.PI;
    var s1 = Math.sin(t * pi * 2);
    var s2 = Math.sin(t * pi * 4);
    var s3 = Math.sin(t * pi * 6);
    var s4 = Math.sin(t * pi * 8);
    var s6 = Math.sin(t * pi * 12);
    var c1 = Math.cos(t * pi * 2);

    var pose = {
      blend: env,
      body: { posY: 0, rotX: 0, rotY: 0, rotZ: 0 },
      head: { rotX: 0, rotY: 0, rotZ: 0 },
      armL: { rotX: 0, rotY: 0, rotZ: 0 },
      armR: { rotX: 0, rotY: 0, rotZ: 0 },
      legL: { rotX: 0, rotY: 0, rotZ: 0 },
      legR: { rotX: 0, rotY: 0, rotZ: 0 },
      wingL: { rotX: 0, rotY: 0, rotZ: 0 },
      wingR: { rotX: 0, rotY: 0, rotZ: 0 },
      tail: { rotX: 0, rotY: 0, rotZ: 0 },
      ball: { offsetX: 0, offsetY: 0, offsetZ: 0, rotZ: 0, scale: 1, spin: 0 },
    };

    switch (animId) {
      case 'happy':
        pose.body.posY = Math.abs(s2) * 0.12;
        pose.body.rotZ = s1 * 0.08;
        pose.armL.rotZ = -1.25; pose.armL.rotX = -0.35 + s2 * 0.18;
        pose.armR.rotZ = 1.25; pose.armR.rotX = -0.35 - s2 * 0.18;
        pose.head.rotX = -0.14; pose.head.rotZ = s1 * 0.10;
        pose.wingL.rotY = s3 * 0.35; pose.wingR.rotY = -s3 * 0.35;
        pose.ball.offsetY = Math.abs(s2) * 0.10;
        break;
      case 'sad':
        pose.body.rotX = 0.16; pose.body.rotZ = -0.22;
        pose.head.rotX = 0.32; pose.head.rotZ = -0.18;
        pose.armL.rotZ = -0.10; pose.armR.rotZ = 0.10;
        pose.armL.rotX = 0.25; pose.armR.rotX = 0.25;
        pose.wingL.rotZ = -0.35; pose.wingR.rotZ = 0.35;
        pose.ball.offsetX = -0.20; pose.ball.offsetY = -0.14;
        break;
      case 'angry':
        pose.body.posY = Math.abs(s2) * 0.04;
        pose.body.rotX = 0.20;
        pose.head.rotX = 0.16; pose.head.rotZ = s2 * 0.06;
        pose.armL.rotZ = -0.62; pose.armL.rotX = -0.38;
        pose.armR.rotZ = 0.62; pose.armR.rotX = -0.38;
        pose.ball.offsetY = Math.abs(s3) * 0.06;
        break;
      case 'confused':
        pose.head.rotZ = 0.30 * s1; pose.head.rotY = 0.18 * c1;
        pose.armL.rotZ = -0.92; pose.armL.rotX = -0.55;
        pose.armR.rotZ = 0.92; pose.armR.rotX = -0.55;
        pose.ball.offsetY = 0.10 + Math.abs(s1) * 0.08;
        break;
      case 'pleased':
        pose.body.posY = Math.abs(s1) * 0.04;
        pose.head.rotZ = s1 * 0.09; pose.head.rotX = -0.06;
        pose.armL.rotX = -0.68; pose.armL.rotZ = 0.38;
        pose.armR.rotX = -0.68; pose.armR.rotZ = -0.38;
        pose.tail.rotY = s2 * 0.22;
        break;
      case 'pain':
        pose.body.posY = 0.22;
        pose.body.rotZ = 1.05; pose.body.rotX = 0.18;
        pose.head.rotZ = -0.25 + s3 * 0.12;
        pose.armL.rotX = -0.9 + s4 * 0.45; pose.armR.rotX = -0.9 - s4 * 0.45;
        pose.legL.rotX = s4 * 0.55; pose.legR.rotX = -s4 * 0.55;
        pose.ball.offsetY = 0.14; pose.ball.spin = 4.2;
        break;
      case 'scared':
        pose.body.posY = Math.abs(s6) * 0.015;
        pose.body.rotX = 0.14; pose.body.rotZ = s6 * 0.06;
        pose.head.rotX = 0.12; pose.head.rotZ = s6 * 0.05;
        pose.armL.rotX = -1.05; pose.armL.rotZ = 0.52;
        pose.armR.rotX = -1.05; pose.armR.rotZ = -0.52;
        pose.legL.rotZ = 0.12; pose.legR.rotZ = -0.12;
        pose.ball.offsetY = -0.05;
        break;
      case 'serious':
        pose.body.posY = (s1 * 0.5 + 0.5) * 0.015;
        pose.armL.rotZ = -0.18; pose.armR.rotZ = 0.18;
        pose.head.rotX = 0.02;
        break;
      case 'silly':
        pose.body.posY = Math.abs(s2) * 0.08;
        pose.body.rotZ = s1 * 0.16;
        pose.head.rotZ = -s1 * 0.24;
        pose.armL.rotZ = -0.55; pose.armR.rotX = -1.25; pose.armR.rotZ = 0.45 + s3 * 0.28;
        pose.ball.offsetY = 0.10 + s2 * 0.05; pose.ball.spin = 3.0;
        break;
      case 'flirty':
        pose.body.rotX = 0.12; pose.body.rotY = s1 * 0.16;
        pose.head.rotZ = 0.22 * s1; pose.head.rotX = -0.08;
        pose.armL.rotX = -0.98; pose.armL.rotZ = 0.42;
        pose.armR.rotX = -0.98; pose.armR.rotZ = -0.42;
        pose.ball.offsetY = 0.12 + Math.abs(s1) * 0.06;
        break;
      case 'nervous':
        pose.body.rotZ = 0.14 + s2 * 0.09;
        pose.head.rotY = s1 * 0.26; pose.head.rotZ = -0.12;
        pose.armL.rotX = -0.35; pose.armL.rotZ = 0.22;
        pose.armR.rotX = -0.35; pose.armR.rotZ = -0.22;
        pose.legL.rotX = s3 * 0.14; pose.legR.rotX = -s3 * 0.14;
        break;
      case 'tired':
        pose.body.posY = 0.14;
        pose.body.rotX = -0.62;
        pose.head.rotX = -0.38;
        pose.armL.rotX = 0.45; pose.armL.rotZ = -0.65;
        pose.armR.rotX = 0.45; pose.armR.rotZ = 0.65;
        pose.ball.offsetX = -0.16; pose.ball.offsetY = -0.12;
        break;
      case 'shocked':
        pose.body.posY = Math.sin(Math.min(1, t * 2) * pi) * 0.20;
        pose.body.rotX = -0.26; pose.body.rotZ = s6 * 0.04;
        pose.armL.rotZ = -1.45; pose.armL.rotX = -0.25;
        pose.armR.rotZ = 1.45; pose.armR.rotX = -0.25;
        pose.ball.offsetY = 0.16; pose.ball.scale = 1.15;
        break;
      case 'irritated':
        pose.body.rotX = 0.08;
        pose.armL.rotX = -0.92; pose.armL.rotZ = 0.56;
        pose.armR.rotX = -0.92; pose.armR.rotZ = -0.56;
        pose.head.rotZ = -0.12 + s2 * 0.05;
        pose.legR.rotX = Math.max(0, s3) * 0.36;
        break;
      case 'baffled':
        pose.body.posY = Math.abs(s1) * 0.09;
        pose.body.rotZ = -0.14 * s1;
        pose.armL.rotZ = -1.18; pose.armL.rotX = -0.35;
        pose.armR.rotX = -1.25; pose.armR.rotZ = 0.25;
        pose.head.rotZ = 0.20;
        break;
      case 'rage':
        pose.body.posY = 0.32;
        pose.body.rotX = -1.22; pose.body.rotZ = s4 * 0.12;
        pose.armL.rotX = -1.3 + s4 * 0.65; pose.armR.rotX = -1.3 - s4 * 0.65;
        pose.legL.rotX = -0.8 + s4 * 0.65; pose.legR.rotX = -0.8 - s4 * 0.65;
        pose.head.rotZ = s4 * 0.18;
        break;
      case 'disgusted':
        pose.body.rotY = -0.35; pose.body.rotZ = -0.14;
        pose.head.rotY = -0.24; pose.head.rotX = -0.12;
        pose.armL.rotX = -0.85; pose.armL.rotZ = -0.45 + s2 * 0.24;
        pose.armR.rotX = -0.85; pose.armR.rotZ = 0.45 + s2 * 0.24;
        break;
      case 'confident':
        pose.body.posY = Math.abs(s1) * 0.05;
        pose.body.rotX = 0.10;
        pose.head.rotX = -0.14; pose.head.rotZ = s1 * 0.06;
        pose.armL.rotX = -0.88; pose.armL.rotZ = 0.44;
        pose.armR.rotX = -0.88; pose.armR.rotZ = -0.44;
        break;
      case 'dizzy':
        pose.body.rotZ = 0.26 + s1 * 0.18; pose.body.rotX = c1 * 0.14;
        pose.head.rotZ = -s1 * 0.28; pose.head.rotY = c1 * 0.22;
        pose.armL.rotZ = -0.82; pose.armR.rotZ = 0.42;
        pose.ball.offsetX = s1 * 0.18; pose.ball.rotZ = s1 * 0.4;
        break;
      case 'concerned':
        pose.body.rotX = 0.18; pose.body.rotZ = s1 * 0.06;
        pose.head.rotZ = 0.16; pose.head.rotX = 0.08;
        pose.armL.rotX = -1.02; pose.armL.rotZ = 0.34;
        pose.armR.rotX = -1.02; pose.armR.rotZ = -0.34;
        break;
      case 'curious':
        pose.body.rotX = 0.28; pose.body.rotZ = 0.12 * s1;
        pose.head.rotX = 0.20; pose.head.rotZ = 0.24 * c1;
        pose.armL.rotX = -0.68; pose.armR.rotX = -0.68;
        pose.ball.offsetY = 0.10 + Math.abs(s1) * 0.06;
        break;
      case 'pouty':
        pose.body.rotX = 0.14; pose.body.posY = Math.abs(s2) * 0.025;
        pose.head.rotX = 0.20;
        pose.armL.rotX = -0.86; pose.armL.rotZ = 0.58;
        pose.armR.rotX = -0.86; pose.armR.rotZ = -0.58;
        break;
      case 'sick':
        pose.body.rotX = 0.38; pose.body.rotZ = s2 * 0.08;
        pose.head.rotX = 0.34;
        pose.armL.rotX = 0.20; pose.armR.rotX = 0.20;
        pose.ball.offsetX = 0.22; pose.ball.offsetY = -0.18;
        break;
      case 'laughing':
        pose.body.posY = Math.abs(s4) * 0.09;
        pose.body.rotX = -0.26;
        pose.head.rotX = -0.18 + s4 * 0.09;
        pose.armL.rotZ = -1.15; pose.armL.rotX = -0.35 + s4 * 0.2;
        pose.armR.rotZ = 1.15; pose.armR.rotX = -0.35 + s4 * 0.2;
        pose.ball.offsetY = Math.abs(s4) * 0.11;
        break;
      case 'embarrassed':
        pose.body.rotY = s1 * 0.22; pose.body.rotX = 0.16;
        pose.head.rotX = 0.30; pose.head.rotZ = s1 * 0.14;
        pose.armL.rotX = -1.02; pose.armL.rotZ = 0.48;
        pose.armR.rotX = -1.02; pose.armR.rotZ = -0.48;
        break;
      case 'incredulous':
        pose.head.rotZ = -0.24; pose.head.rotX = -0.06;
        pose.armL.rotZ = -0.22; pose.armR.rotZ = 0.22;
        pose.head.rotY = s1 * 0.10;
        break;
      case 'bored':
        pose.body.posY = 0.02;
        pose.body.rotX = 0.26; pose.body.rotZ = s1 * 0.06;
        pose.head.rotX = 0.22;
        pose.armL.rotX = 0.36; pose.armR.rotX = 0.36;
        pose.armL.rotZ = -0.12; pose.armR.rotZ = 0.12;
        pose.ball.offsetY = -0.08;
        break;
      case 'snooty':
        pose.body.rotY = 0.42; pose.body.rotZ = -0.06;
        pose.head.rotX = -0.28; pose.head.rotY = -0.12;
        pose.armR.rotX = -1.05; pose.armR.rotZ = -0.35;
        pose.armL.rotZ = -0.45; pose.armL.rotX = 0.22;
        break;
      case 'cold':
        pose.body.rotX = 0.18; pose.body.rotZ = s6 * 0.07;
        pose.head.rotZ = s6 * 0.06; pose.head.rotX = 0.14;
        pose.armL.rotX = -0.96; pose.armL.rotZ = 0.54;
        pose.armR.rotX = -0.96; pose.armR.rotZ = -0.54;
        break;
      case 'calm':
        pose.body.posY = (s1 * 0.5 + 0.5) * 0.035;
        pose.armL.rotZ = -0.22; pose.armR.rotZ = 0.22;
        pose.wingL.rotY = s1 * 0.08; pose.wingR.rotY = -s1 * 0.08;
        break;
      case 'crying':
        pose.body.posY = Math.abs(s4) * 0.04;
        pose.body.rotX = 0.14;
        pose.head.rotX = 0.16; pose.head.rotZ = s4 * 0.07;
        pose.armL.rotX = -1.28 + s3 * 0.16; pose.armL.rotZ = 0.40;
        pose.armR.rotX = -1.28 - s3 * 0.16; pose.armR.rotZ = -0.40;
        break;
      case 'devious':
        pose.body.posY = 0.06;
        pose.body.rotX = 0.52; pose.body.rotZ = s1 * 0.08;
        pose.head.rotX = -0.34; pose.head.rotZ = s2 * 0.16;
        pose.armL.rotX = -0.95 + s3 * 0.20; pose.armL.rotZ = 0.36;
        pose.armR.rotX = -0.95 - s3 * 0.20; pose.armR.rotZ = -0.36;
        break;
      case 'pensive':
        pose.head.rotZ = 0.16 * s1; pose.head.rotX = 0.14;
        pose.armL.rotX = -0.72; pose.armL.rotZ = 0.42;
        pose.armR.rotX = -0.72; pose.armR.rotZ = -0.42;
        break;
      case 'excited':
        pose.body.posY = Math.abs(s3) * 0.18;
        pose.armL.rotZ = -1.42; pose.armL.rotX = -0.75 + s3 * 0.22;
        pose.armR.rotZ = 1.42; pose.armR.rotX = -0.75 + s3 * 0.22;
        pose.head.rotX = -0.18;
        pose.wingL.rotY = s4 * 0.42; pose.wingR.rotY = -s4 * 0.42;
        pose.ball.offsetY = 0.14 + Math.abs(s3) * 0.09;
        break;
      case 'triumph':
        pose.body.posY = Math.abs(s2) * 0.10;
        pose.body.rotX = -0.10;
        pose.head.rotX = -0.22;
        pose.armL.rotZ = -1.48; pose.armL.rotX = -0.95;
        pose.armR.rotZ = 1.48; pose.armR.rotX = -0.95;
        pose.ball.offsetY = 0.12 + Math.abs(s2) * 0.06;
        break;
      default:
        break;
    }

    // Apply smooth ease-in/out envelope so every idle blends gently to/from neutral
    pose.body.posY = Math.max(0, pose.body.posY * env);
    pose.body.rotX *= env; pose.body.rotY *= env; pose.body.rotZ *= env;
    pose.head.rotX *= env; pose.head.rotY *= env; pose.head.rotZ *= env;
    pose.armL.rotX *= env; pose.armL.rotY *= env; pose.armL.rotZ *= env;
    pose.armR.rotX *= env; pose.armR.rotY *= env; pose.armR.rotZ *= env;
    pose.legL.rotX *= env; pose.legL.rotY *= env; pose.legL.rotZ *= env;
    pose.legR.rotX *= env; pose.legR.rotY *= env; pose.legR.rotZ *= env;
    pose.wingL.rotX *= env; pose.wingL.rotY *= env; pose.wingL.rotZ *= env;
    pose.wingR.rotX *= env; pose.wingR.rotY *= env; pose.wingR.rotZ *= env;
    pose.tail.rotX *= env; pose.tail.rotY *= env; pose.tail.rotZ *= env;
    pose.ball.offsetX *= env; pose.ball.offsetY *= env; pose.ball.offsetZ *= env;
    pose.ball.rotZ *= env;
    pose.ball.scale = 1 + (pose.ball.scale - 1) * env;
    pose.ball.spin *= env;
    return pose;
  }




  var CHAO_COLORS = {
    classic: {
      id: 'classic',
      name: 'Classic',
      primary: '#4dd0e1',
      belly: '#e0f7fa',
      tip: '#ffd54f',
      accent: '#ffeb3b',
      eggSpot: '#00acc1',
      tier: 'starter',
      price: 75,
      unlockCup: null,
    },
    red: {
      id: 'red',
      name: 'Berry Red',
      primary: '#ef5350',
      belly: '#ffebee',
      tip: '#ffd54f',
      accent: '#ff8a65',
      eggSpot: '#c62828',
      tier: 'starter',
      price: 210,
      unlockCup: null,
    },
    blue: {
      id: 'blue',
      name: 'Sky Blue',
      primary: '#42a5f5',
      belly: '#e3f2fd',
      tip: '#fff176',
      accent: '#64b5f6',
      eggSpot: '#1565c0',
      tier: 'starter',
      price: 345,
      unlockCup: null,
    },
    yellow: {
      id: 'yellow',
      name: 'Sunny',
      primary: '#ffca28',
      belly: '#fffde7',
      tip: '#ff8a65',
      accent: '#ffee58',
      eggSpot: '#f57f17',
      tier: 'starter',
      price: 480,
      unlockCup: null,
    },
    green: {
      id: 'green',
      name: 'Meadow',
      primary: '#66bb6a',
      belly: '#e8f5e9',
      tip: '#fff176',
      accent: '#81c784',
      eggSpot: '#2e7d32',
      tier: 'starter',
      price: 615,
      unlockCup: null,
    },
    pink: {
      id: 'pink',
      name: 'Blossom',
      primary: '#f06292',
      belly: '#fce4ec',
      tip: '#fff59d',
      accent: '#f48fb1',
      eggSpot: '#ad1457',
      tier: 'starter',
      price: 750,
      unlockCup: null,
    },
    black: {
      id: 'black',
      name: 'Obsidian',
      primary: '#263238',
      belly: '#455a64',
      tip: '#ff5252',
      accent: '#ff6e40',
      eggSpot: '#ff5252',
      tier: 'rare',
      price: 1500,
      unlockCup: 'all_star',
      isObsidian: true,
    },
    rainbow: {
      id: 'rainbow',
      name: 'Rainbow',
      primary: '#ff6ec7',
      belly: '#ffffff',
      tip: '#ffe066',
      accent: '#66fff2',
      eggSpot: '#7c4dff',
      tier: 'master',
      price: 2000,
      unlockCup: 'master_grand_prix',
      isRainbow: true,
    },
  };

  var ANIMAL_SLOTS = ['head', 'body', 'hands', 'feet', 'tail'];

  // 22 Activity Animals (16 base: 3 common + 1 rare per activity; plus 6 common dual-activity hybrids)
  var ANIMALS = {
    // Treasure Swim (Swim) — Common: Dolphin, Otter, Frog | Rare (Lv 15+ in balloons/discovery; Lv 15+ or 30+ Gold in jobs): Mermaid
    dolphin: { id: 'dolphin', name: 'Dolphin', primaryStat: 'swim', primaryXp: 12, secondaryStat: 'fly', secondaryXp: 6, jobId: 'underwater_treasure', rare: false, modifiers: ['head', 'body', 'feet', 'tail'], color: '#4fc3f7', accent: '#e1f5fe' },
    otter: { id: 'otter', name: 'Otter', primaryStat: 'swim', primaryXp: 12, secondaryStat: 'run', secondaryXp: 6, jobId: 'underwater_treasure', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#8d6e63', accent: '#efebe9' },
    frog: { id: 'frog', name: 'Frog', primaryStat: 'swim', primaryXp: 12, secondaryStat: 'power', secondaryXp: 6, jobId: 'underwater_treasure', rare: false, modifiers: ['head', 'body', 'hands', 'feet'], color: '#66bb6a', accent: '#c8e6c9' },
    mermaid: { id: 'mermaid', name: 'Mermaid', primaryStat: 'swim', primaryXp: 18, secondaryStat: 'fly', secondaryXp: 8, jobId: 'underwater_treasure', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#26c6da', accent: '#f48fb1' },

    // Crystal Mine (Power) — Common: Mole, Beetle, Gopher | Rare (Lv 15+ in balloons/discovery; Lv 15+ or 30+ Gold in jobs): Dragon
    mole: { id: 'mole', name: 'Mole', primaryStat: 'power', primaryXp: 12, secondaryStat: 'stamina', secondaryXp: 6, jobId: 'crystal_mining', rare: false, modifiers: ['head', 'hands', 'feet', 'tail'], color: '#6d4c41', accent: '#f8bbd0' },
    beetle: { id: 'beetle', name: 'Beetle', primaryStat: 'power', primaryXp: 12, secondaryStat: 'fly', secondaryXp: 6, jobId: 'crystal_mining', rare: false, modifiers: ['head', 'body', 'hands', 'feet'], color: '#3949ab', accent: '#ffca28' },
    gopher: { id: 'gopher', name: 'Gopher', primaryStat: 'power', primaryXp: 12, secondaryStat: 'run', secondaryXp: 6, jobId: 'crystal_mining', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#a1887f', accent: '#fff8e1' },
    dragon: { id: 'dragon', name: 'Dragon', primaryStat: 'power', primaryXp: 18, secondaryStat: 'fly', secondaryXp: 8, jobId: 'crystal_mining', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#7e57c2', accent: '#ffd54f' },

    // Berry Dash (Run) — Common: Cheetah, Pony, Husky | Rare (Lv 15+ in balloons/discovery; Lv 15+ or 30+ Gold in jobs): Rainbow Unicorn
    cheetah: { id: 'cheetah', name: 'Cheetah', primaryStat: 'run', primaryXp: 12, secondaryStat: 'power', secondaryXp: 6, jobId: 'berry_harvest', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ffb74d', accent: '#4e342e' },
    pony: { id: 'pony', name: 'Pony', primaryStat: 'run', primaryXp: 12, secondaryStat: 'stamina', secondaryXp: 6, jobId: 'berry_harvest', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#f48fb1', accent: '#ffd54f' },
    husky: { id: 'husky', name: 'Husky', primaryStat: 'run', primaryXp: 12, secondaryStat: 'swim', secondaryXp: 6, jobId: 'berry_harvest', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#78909c', accent: '#eceff1' },
    rainbow_unicorn: { id: 'rainbow_unicorn', name: 'Rainbow Unicorn', primaryStat: 'run', primaryXp: 18, secondaryStat: 'fly', secondaryXp: 8, jobId: 'berry_harvest', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ff80ab', accent: '#64ffda' },

    // Cloud Mail (Fly) — Common: Eagle, Duck, Cardinal | Rare (Lv 15+ in balloons/discovery; Lv 15+ or 30+ Gold in jobs): Phoenix
    eagle: { id: 'eagle', name: 'Eagle', primaryStat: 'fly', primaryXp: 12, secondaryStat: 'power', secondaryXp: 6, jobId: 'cloud_delivery', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#795548', accent: '#ffd54f' },
    duck: { id: 'duck', name: 'Duck', primaryStat: 'fly', primaryXp: 12, secondaryStat: 'swim', secondaryXp: 6, jobId: 'cloud_delivery', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ffee58', accent: '#ff8f00' },
    cardinal: { id: 'cardinal', name: 'Cardinal', primaryStat: 'fly', primaryXp: 12, secondaryStat: 'run', secondaryXp: 6, jobId: 'cloud_delivery', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#e53935', accent: '#212121' },
    phoenix: { id: 'phoenix', name: 'Phoenix', primaryStat: 'fly', primaryXp: 18, secondaryStat: 'power', secondaryXp: 8, jobId: 'cloud_delivery', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ff6d00', accent: '#ffea00' },

    // 6 Dual-Activity Hybrid Animals (equal primary/secondary XP, common rarity)
    penguin: { id: 'penguin', name: 'Penguin', primaryStat: 'swim', primaryXp: 9, secondaryStat: 'fly', secondaryXp: 9, jobId: 'underwater_treasure', jobIds: ['underwater_treasure', 'cloud_delivery'], hybrid: true, rare: false, modifiers: ['head', 'body', 'hands', 'feet'], color: '#263238', accent: '#fff8e1' },
    seal: { id: 'seal', name: 'Seal', primaryStat: 'swim', primaryXp: 9, secondaryStat: 'run', secondaryXp: 9, jobId: 'underwater_treasure', jobIds: ['underwater_treasure', 'berry_harvest'], hybrid: true, rare: false, modifiers: ['head', 'body', 'hands', 'tail'], color: '#90a4ae', accent: '#eceff1' },
    bear: { id: 'bear', name: 'Bear', primaryStat: 'swim', primaryXp: 9, secondaryStat: 'power', secondaryXp: 9, jobId: 'underwater_treasure', jobIds: ['underwater_treasure', 'crystal_mining'], hybrid: true, rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#6d4c41', accent: '#d7ccc8' },
    bunny: { id: 'bunny', name: 'Bunny', primaryStat: 'fly', primaryXp: 9, secondaryStat: 'run', secondaryXp: 9, jobId: 'cloud_delivery', jobIds: ['cloud_delivery', 'berry_harvest'], hybrid: true, rare: false, modifiers: ['head', 'hands', 'feet', 'tail'], color: '#f8bbd0', accent: '#ffffff' },
    peacock: { id: 'peacock', name: 'Peacock', primaryStat: 'fly', primaryXp: 9, secondaryStat: 'power', secondaryXp: 9, jobId: 'cloud_delivery', jobIds: ['cloud_delivery', 'crystal_mining'], hybrid: true, rare: false, modifiers: ['head', 'body', 'feet', 'tail'], color: '#00897b', accent: '#ffd54f' },
    boar: { id: 'boar', name: 'Boar', primaryStat: 'run', primaryXp: 9, secondaryStat: 'power', secondaryXp: 9, jobId: 'berry_harvest', jobIds: ['berry_harvest', 'crystal_mining'], hybrid: true, rare: false, modifiers: ['head', 'body', 'feet', 'tail'], color: '#5d4037', accent: '#ffe0b2' },
  };

  var JOB_REWARD_POOLS = {
    underwater_treasure: { stat: 'swim', commonAnimals: ['dolphin', 'otter', 'frog', 'penguin', 'seal', 'bear'], rareAnimal: 'mermaid' },
    crystal_mining: { stat: 'power', commonAnimals: ['mole', 'beetle', 'gopher', 'bear', 'peacock', 'boar'], rareAnimal: 'dragon' },
    berry_harvest: { stat: 'run', commonAnimals: ['cheetah', 'pony', 'husky', 'seal', 'bunny', 'boar'], rareAnimal: 'rainbow_unicorn' },
    cloud_delivery: { stat: 'fly', commonAnimals: ['eagle', 'duck', 'cardinal', 'penguin', 'bunny', 'peacock'], rareAnimal: 'phoenix' },
  };

  var FRUITS = {
    berry: { id: 'berry', name: 'Sweet Berry', price: 15, color: '#ec407a', moodBoost: 12, bellyBoost: 18, staminaBoost: 10, staminaXp: 6, helperBondGain: 1, desc: 'A plump garden berry that fills belly and boosts cheer.' },
    garden_fruit: { id: 'garden_fruit', name: 'Garden Apple', price: 25, color: '#66bb6a', moodBoost: 14, bellyBoost: 24, staminaBoost: 16, staminaXp: 8, helperBondGain: 1, desc: 'Crisp and sweet! Great for belly and stamina.' },
    star_fruit: { id: 'star_fruit', name: 'Star Fruit', price: 35, color: '#ffca28', moodBoost: 18, bellyBoost: 20, staminaBoost: 22, staminaXp: 10, helperBondGain: 2, desc: 'Sparkly star snack for extra race pep!' },
    peach: { id: 'peach', name: 'Sweet Peach', price: 45, color: '#ff8a65', moodBoost: 25, bellyBoost: 28, staminaBoost: 18, staminaXp: 12, helperBondGain: 2, desc: 'Juicy peach that fills belly and makes Chao super happy.' },
    // Priced at 300g (Special tab item); triggers heart mode instead of snack stats
    heart_fruit: { id: 'heart_fruit', name: 'Heart Fruit', price: 300, color: '#ec407a', moodBoost: 0, bellyBoost: 0, staminaBoost: 0, staminaXp: 0, helperBondGain: 0, isSpecial: true, desc: 'Triggers heart mode so two evolved Chao can lay an egg.' },
  };

  // Free garden tree bonus fruits (kept outside Catalog.FRUITS to avoid missing shop PNG 404s)
  var BONUS_TREE_FRUITS = {
    orange: { id: 'orange', name: 'Palm Orange', color: '#ff8f00', moodBoost: 16, bellyBoost: 22, staminaBoost: 18, staminaXp: 3, desc: 'Juicy palm tree orange!' },
  };

  var HATS = {
    bucket: { id: 'bucket', name: 'Bucket', price: 300, tier: 'starter', unlockRule: null, unlockLabel: '', color: '#90a4ae', accent: '#546e7a' },
    cardboard_box: { id: 'cardboard_box', name: 'Cardboard Box', price: 350, tier: 'starter', unlockRule: null, unlockLabel: '', color: '#c8a165', accent: '#8d6e63' },
    bush_branch: { id: 'bush_branch', name: 'Bush Branch', price: 400, tier: 'starter', unlockRule: null, unlockLabel: '', color: '#6d4c41', accent: '#66bb6a' },
    traffic_cone: { id: 'traffic_cone', name: 'Traffic Cone', price: 900, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#ff6f00', accent: '#ffffff' },
    rubber_ducky: { id: 'rubber_ducky', name: 'Rubber Ducky', price: 1000, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#ffeb3b', accent: '#ff7043' },
    flower_pot: { id: 'flower_pot', name: 'Flower Pot', price: 1100, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#d8704a', accent: '#f06292' },
    tiny_crown: { id: 'tiny_crown', name: 'Tiny Crown', price: 1200, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#ffd54f', accent: '#e91e63' },
    golden_bucket: { id: 'golden_bucket', name: 'Golden Bucket', price: 5000, tier: 'master', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', color: '#ffd700', accent: '#fff8c4' },
  };

  var JOBS = [
    { id: 'underwater_treasure', name: 'Treasure Swim', stat: 'swim', xpReward: 5, durationSec: 45, color: '#29b6f6', icon: 'job_swim', imageUrl: './public/jobs/underwater_treasure.png?v=27' },
    { id: 'crystal_mining', name: 'Crystal Mine', stat: 'power', xpReward: 5, durationSec: 45, color: '#ff7043', icon: 'job_power', imageUrl: './public/jobs/crystal_mining.png?v=27' },
    { id: 'berry_harvest', name: 'Berry Dash', stat: 'run', xpReward: 5, durationSec: 45, color: '#66bb6a', icon: 'job_run', imageUrl: './public/jobs/berry_harvest.png?v=27' },
    { id: 'cloud_delivery', name: 'Cloud Mail', stat: 'fly', xpReward: 5, durationSec: 45, color: '#ab47bc', icon: 'job_fly', imageUrl: './public/jobs/cloud_delivery.png?v=27' },
  ];

  // 4 Cup Categories shown on main Cups screen using real base chao.glb portraits
  var CUP_CATEGORIES = [
    { id: 'run', name: 'Run', subtitle: 'Meadow Race', stat: 'run', eventType: 'race', color: '#66bb6a', accent: '#e8f5e9', imageUrl: './public/cups/run.png' },
    { id: 'swim', name: 'Swim', subtitle: 'Pond Splash', stat: 'swim', eventType: 'race', color: '#29b6f6', accent: '#e1f5fe', imageUrl: './public/cups/swim.png' },
    { id: 'arena', name: 'Arena', subtitle: 'Karate Bop', stat: 'power', eventType: 'arena', color: '#ff7043', accent: '#fbe9e7', imageUrl: './public/cups/arena.png' },
    { id: 'sky', name: 'Fly', subtitle: 'Cliff Flight', stat: 'fly', eventType: 'fly_distance', color: '#ab47bc', accent: '#f3e5f5', imageUrl: './public/cups/sky.png' },
  ];

  // 8 unique terrain themes per category
  var RUN_TERRAINS = [
    { id: 'meadow', name: 'Sunny Meadow', ground: '#66bb6a', groundAlt: '#57a85c', track: '#e7c98f', skyTop: '#6ec6ff', skyBot: '#e3f7ff', fog: '#c7ecff', prop: 'flowers' },
    { id: 'dirt_trail', name: 'Acorn Trail', ground: '#8bc34a', groundAlt: '#7cb342', track: '#c5925d', skyTop: '#81d4fa', skyBot: '#fff8e1', fog: '#e3f0d4', prop: 'mushrooms' },
    { id: 'flower_path', name: 'Blossom Path', ground: '#7ed98b', groundAlt: '#68c276', track: '#f8d7e8', skyTop: '#ff9ec7', skyBot: '#fff1f7', fog: '#ffe4ef', prop: 'tulips' },
    { id: 'autumn_woods', name: 'Maple Grove', ground: '#d4a359', groundAlt: '#c18e44', track: '#9f6a45', skyTop: '#ffab6e', skyBot: '#fff0d4', fog: '#f8dcc0', prop: 'autumn' },
    { id: 'beach_walk', name: 'Beach Boardwalk', ground: '#f5dd9d', groundAlt: '#e9cc84', track: '#c98e5b', skyTop: '#3cb9fc', skyBot: '#d6f5ff', fog: '#d2f0ff', prop: 'palms' },
    { id: 'bamboo_run', name: 'Bamboo Run', ground: '#4e9e63', groundAlt: '#408853', track: '#c8c49e', skyTop: '#88d4ab', skyBot: '#ebfff4', fog: '#d5f2e1', prop: 'bamboo' },
    { id: 'sunset_track', name: 'Sunset Track', ground: '#7c8b5e', groundAlt: '#68764d', track: '#d96e52', skyTop: '#ef6c7c', skyBot: '#ffd285', fog: '#f6b99c', prop: 'lamps' },
    { id: 'rainbow_stadium', name: 'Star Stadium', ground: '#59b997', groundAlt: '#4aa584', track: '#f5e169', skyTop: '#4a85f7', skyBot: '#c6f1ff', fog: '#d2ecff', prop: 'banners' },
  ];

  var SWIM_TERRAINS = [
    { id: 'garden_pond', name: 'Garden Pond', ground: '#5fb763', water: '#2eb5ea', waterDeep: '#1d8ec2', edge: '#d5be87', skyTop: '#6ec6ff', skyBot: '#dcf4ff', fog: '#c7ecff', prop: 'reeds' },
    { id: 'lily_marsh', name: 'Lily Marsh', ground: '#5c9c56', water: '#34a99d', waterDeep: '#207f76', edge: '#9ab07c', skyTop: '#8dd8cb', skyBot: '#ebfff9', fog: '#d0f2ea', prop: 'lilies' },
    { id: 'coral_reef', name: 'Coral Reef', ground: '#f2cf94', water: '#1cc5dc', waterDeep: '#0c8fa8', edge: '#e8b976', skyTop: '#4ec5ff', skyBot: '#d6f8ff', fog: '#ccf4ff', prop: 'coral' },
    { id: 'tropical_lagoon', name: 'Lagoon Cove', ground: '#f4df9e', water: '#00bcd4', waterDeep: '#008ba3', edge: '#e5cc80', skyTop: '#2cb0f6', skyBot: '#ccf5ff', fog: '#c8f1fc', prop: 'palms' },
    { id: 'waterfall_pool', name: 'Mist Pool', ground: '#78967c', water: '#38bdf8', waterDeep: '#0284c7', edge: '#98a6aa', skyTop: '#80c6f4', skyBot: '#e8f5ff', fog: '#d7eeff', prop: 'rocks' },
    { id: 'ice_springs', name: 'Crystal Springs', ground: '#d9f1ff', water: '#4cc3f7', waterDeep: '#2491d0', edge: '#b5dff5', skyTop: '#7db8f5', skyBot: '#f0faff', fog: '#e3f4ff', prop: 'crystals' },
    { id: 'sunset_cove', name: 'Sunset Cove', ground: '#d69c6d', water: '#2b93b8', waterDeep: '#1d6285', edge: '#e5b884', skyTop: '#f17c67', skyBot: '#ffd28e', fog: '#f5be9f', prop: 'lamps' },
    { id: 'golden_oasis', name: 'Golden Oasis', ground: '#e9c87a', water: '#1ed6c8', waterDeep: '#0f9e9b', edge: '#ffd670', skyTop: '#5aa6ff', skyBot: '#fff4d4', fog: '#e4f0e8', prop: 'banners' },
  ];

  var ARENA_TERRAINS = [
    { id: 'dojo_sand', name: 'Sand Dojo', floor: '#e7c98f', floorInner: '#f0d8a8', wall: '#8d6e63', ring: '#ff7043', skyTop: '#74c6ff', skyBot: '#e6f5ff', fog: '#d6ecff', prop: 'flags' },
    { id: 'grass_ring', name: 'Meadow Ring', floor: '#7ec96c', floorInner: '#98db84', wall: '#6d4c41', ring: '#fbc02d', skyTop: '#77ccf8', skyBot: '#e5f8e6', fog: '#d5f1e2', prop: 'flowers' },
    { id: 'stone_courtyard', name: 'Stone Ring', floor: '#b0b8c0', floorInner: '#ced5dc', wall: '#69747e', ring: '#42a5f5', skyTop: '#7ca7d9', skyBot: '#eaf2fa', fog: '#d9e5f2', prop: 'pillars' },
    { id: 'bamboo_dojo', name: 'Bamboo Dojo', floor: '#d6c89a', floorInner: '#e7dcba', wall: '#4e8c57', ring: '#66bb6a', skyTop: '#89d4ae', skyBot: '#ebfff4', fog: '#d4f2e1', prop: 'bamboo' },
    { id: 'desert_pit', name: 'Dune Ring', floor: '#eab96e', floorInner: '#f5ce8d', wall: '#b87643', ring: '#ef5350', skyTop: '#f6a868', skyBot: '#fff1cc', fog: '#f5dbb8', prop: 'torches' },
    { id: 'ice_ring', name: 'Frost Ring', floor: '#cbe9f8', floorInner: '#e6f7ff', wall: '#6aa4c9', ring: '#29b6f6', skyTop: '#77b7f5', skyBot: '#eef9ff', fog: '#ddf2ff', prop: 'crystals' },
    { id: 'sunset_coliseum', name: 'Sunset Ring', floor: '#d9a480', floorInner: '#e8bd9e', wall: '#8e5148', ring: '#ff5252', skyTop: '#ef6c7c', skyBot: '#ffd285', fog: '#f4bc9c', prop: 'lamps' },
    { id: 'champion_ring', name: 'Gold Coliseum', floor: '#f0df9d', floorInner: '#fff2c2', wall: '#6c5a3f', ring: '#ffd700', skyTop: '#4a85f7', skyBot: '#e1f4ff', fog: '#d6ecff', prop: 'banners' },
  ];

  var SKY_TERRAINS = [
    { id: 'puff_clouds', name: 'Puff Clouds', cliff: '#8d6e63', cliffTop: '#66bb6a', cloud: '#ffffff', skyTop: '#4cb6ff', skyBot: '#dff5ff', fog: '#c7ecff', accent: '#ffd54f' },
    { id: 'mint_breeze', name: 'Mint Breeze', cliff: '#7d8a78', cliffTop: '#56c28a', cloud: '#f2fff9', skyTop: '#4fc7b4', skyBot: '#e5fff8', fog: '#ccf7ed', accent: '#81d4fa' },
    { id: 'peach_sky', name: 'Peach Skies', cliff: '#a47065', cliffTop: '#c48f6e', cloud: '#fff2e8', skyTop: '#ff9680', skyBot: '#ffe6cb', fog: '#ffdcc4', accent: '#ffca28' },
    { id: 'canyon_leap', name: 'Canyon Cliff', cliff: '#b36b4a', cliffTop: '#e0a26c', cloud: '#fff5e0', skyTop: '#48a4f0', skyBot: '#ffedc2', fog: '#edd9bc', accent: '#ff7043' },
    { id: 'berry_horizon', name: 'Berry Drift', cliff: '#78687f', cliffTop: '#f086aa', cloud: '#ffedf5', skyTop: '#c972c4', skyBot: '#ffe6f2', fog: '#f5d2e7', accent: '#fff176' },
    { id: 'frost_peaks', name: 'Frost Peaks', cliff: '#6b8aa6', cliffTop: '#e6f5ff', cloud: '#f7fcff', skyTop: '#5da6ef', skyBot: '#e8f6ff', fog: '#d8eeff', accent: '#80deea' },
    { id: 'golden_hour', name: 'Golden Leap', cliff: '#7f5e53', cliffTop: '#e6b865', cloud: '#fff0c7', skyTop: '#ef7161', skyBot: '#ffe08a', fog: '#f7c598', accent: '#ffd54f' },
    { id: 'star_heights', name: 'Star Heights', cliff: '#5b6796', cliffTop: '#89d4ff', cloud: '#eef6ff', skyTop: '#325bc4', skyBot: '#9fd8ff', fog: '#b5dcff', accent: '#ffd700' },
  ];

  // Rival templates escalating from beginner Lv 1 to champion Lv 8!
  var LEVEL_REC_LEVELS = [1, 3, 5, 7, 9, 11, 13, 15];
  var LEVEL_GOLD_REWARDS = [25, 35, 50, 65, 85, 110, 140, 180];
  var RIVAL_NAMES = [
    ['Pebble', 'Pico', 'Clover'],
    ['Bubbles', 'Fizz', 'Sunny'],
    ['Mochi', 'Kiki', 'Mango'],
    ['Tofu', 'Lulu', 'Nori'],
    ['Dash', 'Ripple', 'Breeze'],
    ['Blaze', 'Coral', 'Glider'],
    ['Nova', 'Titan', 'Spark'],
    ['Obsid', 'Apex', 'Solar'],
  ];

  var RIVAL_COLOR_POOLS = [
    ['red', 'blue', 'yellow'],
    ['green', 'pink', 'blue'],
    ['red', 'yellow', 'green'],
    ['pink', 'blue', 'classic'],
    ['red', 'green', 'pink'],
    ['blue', 'black', 'yellow'],
    ['black', 'red', 'rainbow'],
    ['black', 'rainbow', 'yellow'],
  ];

  function buildCategoryCups(cat, terrains) {
    var out = [];
    for (var lv = 1; lv <= 8; lv++) {
      var idx = lv - 1;
      var t = terrains[idx];
      var tier = lv <= 2 ? 'beginner' : lv <= 5 ? 'intermediate' : lv <= 7 ? 'all_star' : 'master';
      var names = RIVAL_NAMES[idx];
      var colors = RIVAL_COLOR_POOLS[idx];
      var hatPool = lv <= 2
        ? [null, null, null]
        : lv <= 4
          ? ['bucket', null, 'bush_branch']
          : lv <= 6
            ? ['cardboard_box', 'traffic_cone', 'rubber_ducky']
            : lv === 7
              ? ['flower_pot', 'tiny_crown', 'traffic_cone']
              : ['golden_bucket', 'tiny_crown', 'rubber_ducky'];
      var animalPool = lv <= 2
        ? [{}, {}, {}]
        : lv <= 4
          ? [{ head: 'otter' }, {}, { tail: 'cardinal' }]
          : lv <= 6
            ? [{ head: 'husky', feet: 'cheetah' }, { head: 'dragon' }, { head: 'duck', body: 'dolphin' }]
            : [{ head: 'dragon', body: 'dragon', tail: 'dragon' }, { head: 'mermaid', body: 'eagle', tail: 'mermaid' }, { head: 'rainbow_unicorn', body: 'phoenix', feet: 'cheetah' }];
      var exprPool = [
        ['medium_smile', 'small_smile', 'neutral'],
        ['big_smile', 'wink', 'small_smile'],
        ['surprised', 'confused', 'medium_smile'],
        ['wink', 'big_smile', 'sad'],
        ['neutral', 'confused', 'surprised'],
        ['big_smile', 'wink', 'neutral'],
        ['surprised', 'wink', 'neutral'],
        ['big_smile', 'wink', 'surprised'],
      ][idx];
      var evolvedFlags = lv >= 6 ? [true, lv >= 7, lv >= 8] : [false, false, false];
      var alignPool = lv <= 3
        ? ['neutral', 'neutral', 'neutral']
        : lv <= 5
          ? ['hero', 'neutral', 'dark']
          : ['hero', 'dark', 'hero'];

      var rivals = [0, 1, 2].map(function (r) {
        return {
          name: names[r],
          colorId: colors[r],
          hatId: hatPool[r],
          alignment: alignPool[r],
          evolved: evolvedFlags[r],
          expression: exprPool[r],
          attachments: Object.assign({ head: null, body: null, hands: null, feet: null, tail: null }, animalPool[r]),
        };
      });

      out.push({
        id: cat.id + '_' + lv,
        categoryId: cat.id,
        level: lv,
        name: cat.name + ' Lv ' + lv,
        terrainName: t.name,
        terrain: t,
        tier: tier,
        eventType: cat.eventType,
        stat: cat.stat,
        recLevel: LEVEL_REC_LEVELS[idx],
        targetScore: LEVEL_REC_LEVELS[idx],
        goldReward: LEVEL_GOLD_REWARDS[idx],
        consolationGold: Math.max(8, Math.floor(LEVEL_GOLD_REWARDS[idx] * 0.28)),
        color: cat.color,
        trackTheme: t.id,
        rivals: rivals,
      });
    }
    return out;
  }

  var CUPS = []
    .concat(buildCategoryCups(CUP_CATEGORIES[0], RUN_TERRAINS))
    .concat(buildCategoryCups(CUP_CATEGORIES[1], SWIM_TERRAINS))
    .concat(buildCategoryCups(CUP_CATEGORIES[2], ARENA_TERRAINS))
    .concat(buildCategoryCups(CUP_CATEGORIES[3], SKY_TERRAINS));

  // Secret Endgame Cups (NEVER rendered or mentioned until unlocked!)
  var SECRET_CUP_CATEGORIES = [
    {
      id: 'master',
      name: 'Master',
      subtitle: '4-Stage Cup',
      stat: 'all',
      eventType: 'quad_race',
      color: '#f59e0b',
      accent: '#fff8e1',
      secret: true,
      singleRace: true,
      imageUrl: './public/cups/run.png',
    },
    {
      id: 'grand_master',
      name: 'Grand Master',
      subtitle: 'Champion Cup',
      stat: 'all',
      eventType: 'quad_race',
      color: '#d97706',
      accent: '#fef3c7',
      secret: true,
      singleRace: true,
      isGrandMaster: true,
      imageUrl: './public/cups/sky.png',
    },
  ];

  var SECRET_CUPS = [
    {
      id: 'master_1',
      categoryId: 'master',
      level: 1,
      name: 'Master Cup',
      terrainName: 'Summit Gauntlet',
      terrain: {
        id: 'master_gauntlet',
        name: 'Summit Gauntlet',
        ground: '#59b97e',
        groundAlt: '#4aa56b',
        track: '#e7c98f',
        cliff: '#7c6252',
        cliffTop: '#66bb6a',
        water: '#29b6f6',
        waterDeep: '#0288d1',
        skyTop: '#3b82f6',
        skyBot: '#dcf4ff',
        fog: '#c8ebff',
        accent: '#f59e0b',
        prop: 'banners',
      },
      tier: 'master',
      secret: true,
      eventType: 'quad_race',
      stat: 'all',
      recLevel: 15,
      targetScore: 15,
      aiTargetStats: [14.3, 13.6, 12.8],
      goldReward: 400,
      consolationGold: 80,
      color: '#f59e0b',
      trackTheme: 'master_gauntlet',
      rivals: [
        { name: 'Valiant', colorId: 'red', hatId: 'tiny_crown', alignment: 'hero', evolved: true, expression: 'big_smile', attachments: { head: 'dragon', body: 'eagle', tail: 'dragon' } },
        { name: 'Riptide', colorId: 'blue', hatId: 'traffic_cone', alignment: 'neutral', evolved: true, expression: 'wink', attachments: { head: 'dolphin', body: 'mermaid', feet: 'cheetah' } },
        { name: 'Cinder', colorId: 'black', hatId: 'golden_bucket', alignment: 'dark', evolved: true, expression: 'surprised', attachments: { head: 'husky', body: 'phoenix', tail: 'phoenix' } },
      ],
    },
    {
      id: 'grand_master_1',
      categoryId: 'grand_master',
      level: 1,
      name: 'Grand Master Cup',
      terrainName: 'Champion Summit',
      terrain: {
        id: 'grand_master_summit',
        name: 'Champion Summit',
        ground: '#52b788',
        groundAlt: '#40916c',
        track: '#f7df85',
        cliff: '#6c5a4f',
        cliffTop: '#f4c95d',
        water: '#00bcd4',
        waterDeep: '#0077b6',
        skyTop: '#1e3a8a',
        skyBot: '#fef3c7',
        fog: '#e9f1ff',
        accent: '#ffd700',
        prop: 'banners',
      },
      tier: 'grand_master',
      secret: true,
      isGrandMaster: true,
      eventType: 'quad_race',
      stat: 'all',
      recLevel: 20,
      targetScore: 20,
      aiTargetStats: [19.2, 18.5, 17.8],
      goldReward: 1000,
      consolationGold: 150,
      color: '#d97706',
      trackTheme: 'grand_master_summit',
      rivals: [
        { name: 'Apex', colorId: 'rainbow', hatId: 'tiny_crown', alignment: 'hero', evolved: true, expression: 'big_smile', attachments: { head: 'rainbow_unicorn', body: 'phoenix', feet: 'cheetah', tail: 'dragon' } },
        { name: 'Monarch', colorId: 'yellow', hatId: 'golden_bucket', alignment: 'hero', evolved: true, expression: 'wink', attachments: { head: 'dragon', body: 'eagle', hands: 'dragon', tail: 'dragon' } },
        { name: 'Eclipse', colorId: 'black', hatId: 'tiny_crown', alignment: 'dark', evolved: true, expression: 'neutral', attachments: { head: 'phoenix', body: 'mermaid', feet: 'cheetah', tail: 'phoenix' } },
      ],
    },
  ];

  var ALL_CUP_CATEGORIES = CUP_CATEGORIES.concat(SECRET_CUP_CATEGORIES);
  var ALL_CUPS = CUPS.concat(SECRET_CUPS);

  // Doctor Clinic interactive idle animations unlocked by base / grades / Kind-Fierce personality
  var CLINIC_ANIMS = [
    { id: 'breathing', label: 'Relax', unlockType: 'always' },
    { id: 'look_around', label: 'Peek', unlockType: 'always' },
    { id: 'hop', label: 'Bounce', unlockType: 'always' },
    { id: 'run_in_place', label: 'Jog', unlockType: 'grade', stat: 'run', minGrade: 'B' },
    { id: 'swim_paddle', label: 'Paddle', unlockType: 'grade', stat: 'swim', minGrade: 'B' },
    { id: 'think', label: 'Think', unlockType: 'grade_any', stats: ['fly', 'stamina'], minGrade: 'B' },
    { id: 'stomp', label: 'Stomp', unlockType: 'grade', stat: 'power', minGrade: 'B' },
    { id: 'victory_spin', label: 'Spin', unlockType: 'grade_any', stats: ['swim', 'fly', 'run', 'power', 'stamina'], minGrade: 'S' },
    { id: 'wave', label: 'Wave', unlockType: 'kind', minScore: 20 },
    { id: 'big_cheer', label: 'Cheer', unlockType: 'kind', minScore: 55 },
    { id: 'flex_pose', label: 'Flex', unlockType: 'fierce', maxScore: -20 },
    { id: 'grumpy_stomp', label: 'Huff', unlockType: 'fierce', maxScore: -55 },
  ];

  // Much slower alignment shifts so Chao remain Balanced for a long time!
  var HELPERS = [
    { id: 'sonic', name: 'Sonic', tier: 'early', price: 0, alignment: 'hero', waveStyle: 'friendly', popAnim: 'spin_ball_jump', shiftDelta: 1.5, color: '#2196f3', modelUrl: '../../models/sonic-the-hedgehog/sonic-hd.glb', portraitUrl: './public/helpers/sonic.png', unlockRule: null, unlockLabel: '', desc: 'Fast blue friend! Races around the meadow, taps his foot, and brings items.' },
    { id: 'tails', name: 'Tails', tier: 'early', price: 350, alignment: 'hero', waveStyle: 'friendly', popAnim: 'tail_propeller', shiftDelta: 1.5, color: '#ff9800', modelUrl: '../../models/sonic-the-hedgehog/tails_sonic_the_hedgehog.glb', portraitUrl: './public/helpers/tails.png', unlockRule: null, unlockLabel: '', desc: 'Kind inventor fox who loves bringing snacks and toys to your Chao.' },
    { id: 'eggman', name: 'Eggman', tier: 'early', price: 350, alignment: 'dark', waveStyle: 'dismissive', popAnim: 'hover_drone', shiftDelta: -1.5, color: '#e53935', modelUrl: '../../models/sonic-the-hedgehog/sonic_forces_-_dr._eggman.glb', portraitUrl: './public/helpers/eggman.png', unlockRule: null, unlockLabel: '', desc: 'Loud mustachioed genius who stomps around keeping an eye on the garden.' },
    { id: 'shadow', name: 'Shadow', tier: 'early', price: 450, alignment: 'dark', waveStyle: 'dismissive', popAnim: 'pistol_shot', shiftDelta: -1.8, color: '#37474f', modelUrl: '../../models/sonic-the-hedgehog/shadow_movie_sonic_movie_3.glb', portraitUrl: './public/helpers/shadow.png', unlockRule: null, unlockLabel: '', desc: 'Quiet, cool speedster who always delivers treats right on time.' },
    // Mid-game unlocks
    { id: 'knuckles', name: 'Knuckles', tier: 'mid', price: 1100, alignment: 'hero', waveStyle: 'friendly', popAnim: 'rock_throw', shiftDelta: 1.8, color: '#ef5350', modelUrl: '../../models/sonic-the-hedgehog/knuckles_sonic_the_hedgehog.glb', portraitUrl: './public/helpers/knuckles.png', unlockRule: 'beginner_1', unlockLabel: 'Win 1 Cup', desc: 'Tough guardian who takes great care of every Chao in the meadow.' },
    { id: 'amy', name: 'Amy Rose', tier: 'mid', price: 1200, alignment: 'hero', waveStyle: 'friendly', popAnim: 'hammer_rock_baseball', shiftDelta: 2.0, color: '#f06292', modelUrl: '../../models/sonic-the-hedgehog/amy_rose_sonic_rumble.glb', portraitUrl: './public/helpers/amy.png', unlockRule: 'beginner_1', unlockLabel: 'Win 1 Cup', desc: 'Cheerful pal who gives extra big hugs and brings bright smiles.' },
    { id: 'rouge', name: 'Rouge', tier: 'mid', price: 1250, alignment: 'dark', waveStyle: 'dismissive', popAnim: 'heart_glide_pop', shiftDelta: -1.8, color: '#ab47bc', modelUrl: '../../models/sonic-the-hedgehog/rouge_the_bat_sonic_prime.glb', portraitUrl: './public/helpers/rouge.png', unlockRule: 'beginner_1', unlockLabel: 'Win 1 Cup', desc: 'Clever treasure hunter who glides by to check on your Chao.' },
    { id: 'mighty', name: 'Mighty', tier: 'mid', price: 1500, alignment: 'hero', waveStyle: 'friendly', popAnim: 'shell_roll_bounce', shiftDelta: 1.7, color: '#5c6bc0', modelUrl: '../../models/sonic-the-hedgehog/mighty_the_armadillo_modern_sonic_blitz.glb', portraitUrl: './public/helpers/mighty.png', unlockRule: 'intermediate_1', unlockLabel: 'Win 2 Cups', desc: 'Steady, dependable armadillo pal who loves cozy afternoons.' },
    { id: 'tikal', name: 'Tikal', tier: 'mid', price: 1650, alignment: 'hero', waveStyle: 'friendly', popAnim: 'chao_light_orb', shiftDelta: 2.2, color: '#ffa726', modelUrl: '../../models/sonic-the-hedgehog/tikal_the_echidna_modern_sonic_blitz.glb', portraitUrl: './public/helpers/tikal.png', unlockRule: 'intermediate_1', unlockLabel: 'Win 2 Cups', desc: 'Gentle ancient friend who brings peaceful sunshine wherever she goes.' },
    { id: 'silver', name: 'Silver', tier: 'mid', price: 1900, alignment: 'hero', waveStyle: 'friendly', popAnim: 'psychic_burst', shiftDelta: 2.0, color: '#90a4ae', modelUrl: '../../models/sonic-the-hedgehog/silver_the_hedgehog.glb', portraitUrl: './public/helpers/silver.png', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', desc: 'Friendly traveler from the future watching over your garden.' },
    // End-game unlocks
    { id: 'gamma', name: 'E-102 Gamma', tier: 'end', price: 2400, alignment: 'neutral', waveStyle: 'friendly', popAnim: 'lockon_laser', shiftDelta: 0, color: '#d84315', modelUrl: '../../models/sonic-the-hedgehog/e-102_gamma-_sonic_adventure_dx_directors_cut.glb', portraitUrl: './public/helpers/gamma.png', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', desc: 'Polite robot pal who delivers every berry and hat with precision.' },
    { id: 'omega', name: 'E-123 Omega', tier: 'end', price: 2800, alignment: 'dark', waveStyle: 'dismissive', popAnim: 'shoulder_rocket', shiftDelta: -2.1, color: '#b71c1c', modelUrl: '../../models/sonic-the-hedgehog/sonic_generations_-_e-123_omega_statue.glb', portraitUrl: './public/helpers/omega.png', unlockRule: 'all_star', unlockLabel: 'Win Lv 6 Cup', desc: 'Heavy-duty bot stomping around like a gentle giant.' },
    { id: 'chaos', name: 'Chaos', tier: 'end', price: 3200, alignment: 'neutral', waveStyle: 'friendly', popAnim: 'water_geyser', shiftDelta: 0, color: '#00bcd4', modelUrl: '../../models/sonic-the-hedgehog/chaos_sonic.glb', portraitUrl: './public/helpers/chaos.png', unlockRule: 'all_star', unlockLabel: 'Win Lv 6 Cup', desc: 'Splashy water guardian who loves hanging out beside the pond!' },
    { id: 'big', name: 'Big the Cat', tier: 'end', price: 3000, alignment: 'neutral', waveStyle: 'friendly', popAnim: 'fishing_bobber_cast', shiftDelta: 0.6, color: '#7e57c2', modelUrl: '../../models/sonic-the-hedgehog/sonic_generations_-_big_the_cat_statue.glb', portraitUrl: './public/helpers/big.png', unlockRule: 'all_star', unlockLabel: 'Win Lv 6 Cup', desc: 'Cozy fishing buddy who keeps the garden super relaxed.' },
    { id: 'rusty_rose', name: 'Rusty Rose', tier: 'end', price: 3600, alignment: 'dark', waveStyle: 'dismissive', popAnim: 'cyber_hammer_toss', shiftDelta: -2.2, color: '#78909c', modelUrl: '../../models/sonic-the-hedgehog/rusty_rose_-__sonic_dash.glb', portraitUrl: './public/helpers/rusty_rose.png', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', desc: 'Cyber metal helper zooming around the checkered meadow!' },
    { id: 'metal_sonic', name: 'Metal Sonic', tier: 'end', price: 3800, alignment: 'dark', waveStyle: 'dismissive', popAnim: 'jet_dash_arc', shiftDelta: -2.4, color: '#1565c0', modelUrl: '../../models/sonic-the-hedgehog/sonic_blitz_-_metal_sonic.glb', portraitUrl: './public/helpers/metal_sonic.png', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', desc: 'Sleek metal speedster patrolling the garden at top speed.' },
    { id: 'super_sonic', name: 'Super Sonic', tier: 'end', price: 4500, alignment: 'hero', waveStyle: 'friendly', popAnim: 'golden_chaos_nova', shiftDelta: 2.5, color: '#ffd54f', modelUrl: '../../models/sonic-the-hedgehog/super_sonic_the_hedgehog.glb', portraitUrl: './public/helpers/super_sonic.png', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', desc: 'Golden legend shining brightly over your Chao garden!' },
  ];

  var BALLOON_CONFIG = Object.freeze({
    minSpawnSec: 45,
    maxSpawnSec: 90,
    crossingSec: 30,
  });

  var BALLOON_STAT_COLORS = Object.freeze({
    swim: STAT_META.swim.color,
    fly: STAT_META.fly.color,
    run: STAT_META.run.color,
    power: '#e53935', // Red for Strength / Power
    stamina: STAT_META.stamina.color,
    neutral: '#ff6ec7',
  });

  function resolveHelperObj(helperOrId) {
    if (!helperOrId) return null;
    if (typeof helperOrId === 'string') {
      return HELPERS.find(function (h) { return h.id === helperOrId; }) || null;
    }
    return helperOrId;
  }

  function getHelperWaveStyle(helperOrId) {
    var h = resolveHelperObj(helperOrId);
    if (!h) return 'friendly';
    if (h.waveStyle === 'dismissive' || h.waveStyle === 'friendly') return h.waveStyle;
    return h.alignment === 'dark' ? 'dismissive' : 'friendly';
  }

  function getHelperPopAnim(helperOrId) {
    var h = resolveHelperObj(helperOrId);
    if (!h || !h.popAnim) return 'jump_pop';
    return h.popAnim;
  }

  function getBalloonColorForAnimal(animalOrId) {
    var a = typeof animalOrId === 'string' ? ANIMALS[animalOrId] : animalOrId;
    if (!a || !a.primaryStat || a.primaryStat === 'all' || a.primaryStat === 'neutral') {
      return { stat: 'neutral', hex: BALLOON_STAT_COLORS.neutral, multicolor: true, isRare: Boolean(a && a.rare) };
    }
    var st = a.primaryStat;
    var hex = BALLOON_STAT_COLORS[st] || (STAT_META[st] && STAT_META[st].color) || BALLOON_STAT_COLORS.neutral;
    return { stat: st, hex: hex, multicolor: Boolean(a.rare), isRare: Boolean(a.rare) };
  }

  var CHAO_NAMES = [
    'Pip', 'Bloop', 'Mochi', 'Sunny', 'Lulu', 'Tofu',
    'Pebble', 'Fizz', 'Bubbles', 'Clover', 'Mango', 'Star',
    'Kiki', 'Nori', 'Daisy', 'Puffy',
  ];

  var ALIGNMENTS = {
    neutral: { id: 'neutral', name: 'Balanced', formName: 'Balanced', color: '#4dd0e1', aura: '#80deea', ballColor: '#ffeb3b', ballShape: 'sphere' },
    hero: { id: 'hero', name: 'Kind', formName: 'Kind', color: '#fffde7', aura: '#ffe082', ballColor: '#ffd54f', ballShape: 'halo' },
    dark: { id: 'dark', name: 'Fierce', formName: 'Fierce', color: '#455a64', aura: '#e040fb', ballColor: '#ff1744', ballShape: 'spiky' },
  };

  function hexToRgb(hex) {
    var clean = String(hex || '#4dd0e1').replace('#', '');
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    var n = parseInt(clean, 16);
    if (!Number.isFinite(n)) n = 0x4dd0e1;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(rgb) {
    var r = Math.max(0, Math.min(255, Math.floor(Number(rgb && rgb[0]) || 0)));
    var g = Math.max(0, Math.min(255, Math.floor(Number(rgb && rgb[1]) || 0)));
    var b = Math.max(0, Math.min(255, Math.floor(Number(rgb && rgb[2]) || 0)));
    return '#' + [r, g, b].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  function isValidRgb(rgb) {
    return Array.isArray(rgb) && rgb.length === 3 &&
      Number.isFinite(Number(rgb[0])) && Number.isFinite(Number(rgb[1])) && Number.isFinite(Number(rgb[2]));
  }

  // Locked static 4-color tie-dye generator defaults for Rainbow Chao (zero hue cycling)
  var RAINBOW_TIEDYE_CONFIG = Object.freeze({
    forceBlack: false,
    blackRgb: Object.freeze([24, 26, 30]),
    blackHex: '#181a1e',
    radiusBase: 0.41,
    foldThreshold: 0.00,
    edgeFactor: 0.90,
    warpScale: 0.00,
    mixPower: 5,
  });

  function hashStringSeed(str) {
    var s = String(str || 'chao-rainbow');
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return (h >>> 0) || 0x9e3779b9;
  }

  function makeSeededRng(seed) {
    var a = (typeof seed === 'number' ? seed : hashStringSeed(seed)) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hslToRgb(hDeg, s, l) {
    var h = ((hDeg % 360) + 360) % 360 / 360;
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    function hue2rgb(t) {
      var tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    }
    return [
      Math.round(hue2rgb(h + 1 / 3) * 255),
      Math.round(hue2rgb(h) * 255),
      Math.round(hue2rgb(h - 1 / 3) * 255),
    ];
  }

  function normalizeVec3(v) {
    var x = Number(v && v[0]) || 0;
    var y = Number(v && v[1]) || 0;
    var z = Number(v && v[2]) || 0;
    var len = Math.sqrt(x * x + y * y + z * z);
    if (len < 1e-6) return [0, 1, 0];
    return [x / len, y / len, z / len];
  }

  function generateTieDyePattern(rngOrSeed) {
    var rng;
    var patternSeed;
    if (typeof rngOrSeed === 'function') {
      rng = rngOrSeed;
      patternSeed = (Math.floor(rng() * 0xffffffff) >>> 0) || 1;
    } else if (typeof rngOrSeed === 'number' || (typeof rngOrSeed === 'string' && rngOrSeed.length > 0)) {
      patternSeed = (typeof rngOrSeed === 'number' ? (rngOrSeed >>> 0) : hashStringSeed(rngOrSeed)) || 1;
      rng = makeSeededRng(patternSeed);
    } else {
      patternSeed = (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
      rng = makeSeededRng(patternSeed);
    }

    // 4 distinct saturated colors spaced around the hue wheel.
    // If RNG rolls Black, use Charcoal #181a1e ([24, 26, 30]); forceBlack remains false.
    var baseHue = rng() * 360;
    var colorsRgb = [];
    var colors = [];
    var blackSlot = (!RAINBOW_TIEDYE_CONFIG.forceBlack && rng() < 0.08) ? Math.floor(rng() * 4) : -1;
    for (var i = 0; i < 4; i++) {
      var rgb;
      if (i === blackSlot) {
        rgb = [RAINBOW_TIEDYE_CONFIG.blackRgb[0], RAINBOW_TIEDYE_CONFIG.blackRgb[1], RAINBOW_TIEDYE_CONFIG.blackRgb[2]];
      } else {
        var hue = (baseHue + i * 90 + (rng() * 34 - 17)) % 360;
        var sat = 0.84 + rng() * 0.14;
        var light = 0.48 + rng() * 0.12;
        rgb = hslToRgb(hue, sat, light);
      }
      colorsRgb.push(rgb);
      colors.push(rgbToHex(rgb));
    }

    // 4 normalized 3D unit-sphere anchors separated with gentle repulsion
    var anchors = [];
    for (var j = 0; j < 4; j++) {
      var z = rng() * 2 - 1;
      var phi = rng() * Math.PI * 2;
      var rad = Math.sqrt(Math.max(0, 1 - z * z));
      anchors.push(normalizeVec3([rad * Math.cos(phi), z, rad * Math.sin(phi)]));
    }
    for (var step = 0; step < 14; step++) {
      var forces = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (var a = 0; a < 4; a++) {
        for (var b = a + 1; b < 4; b++) {
          var dx = anchors[a][0] - anchors[b][0];
          var dy = anchors[a][1] - anchors[b][1];
          var dz = anchors[a][2] - anchors[b][2];
          var d2 = dx * dx + dy * dy + dz * dz + 0.04;
          var inv = 0.16 / d2;
          forces[a][0] += dx * inv; forces[a][1] += dy * inv; forces[a][2] += dz * inv;
          forces[b][0] -= dx * inv; forces[b][1] -= dy * inv; forces[b][2] -= dz * inv;
        }
      }
      for (var k = 0; k < 4; k++) {
        anchors[k] = normalizeVec3([
          anchors[k][0] + forces[k][0],
          anchors[k][1] + forces[k][1],
          anchors[k][2] + forces[k][2],
        ]);
      }
    }
    // Round cleanly for compact save storage
    anchors = anchors.map(function (v) {
      return [
        Math.round(v[0] * 10000) / 10000,
        Math.round(v[1] * 10000) / 10000,
        Math.round(v[2] * 10000) / 10000,
      ];
    });

    return {
      patternSeed: patternSeed,
      colors: colors,
      colorsRgb: colorsRgb,
      anchors: anchors,
      config: {
        forceBlack: RAINBOW_TIEDYE_CONFIG.forceBlack,
        blackRgb: [RAINBOW_TIEDYE_CONFIG.blackRgb[0], RAINBOW_TIEDYE_CONFIG.blackRgb[1], RAINBOW_TIEDYE_CONFIG.blackRgb[2]],
        radiusBase: RAINBOW_TIEDYE_CONFIG.radiusBase,
        foldThreshold: RAINBOW_TIEDYE_CONFIG.foldThreshold,
        edgeFactor: RAINBOW_TIEDYE_CONFIG.edgeFactor,
        warpScale: RAINBOW_TIEDYE_CONFIG.warpScale,
        mixPower: RAINBOW_TIEDYE_CONFIG.mixPower,
      },
    };
  }

  function sanitizeTieDyePattern(raw, fallbackSeed) {
    if (!raw || typeof raw !== 'object') {
      return fallbackSeed !== undefined ? generateTieDyePattern(fallbackSeed) : null;
    }
    var okColors = Array.isArray(raw.colors) && raw.colors.length === 4;
    var okAnchors = Array.isArray(raw.anchors) && raw.anchors.length === 4;
    var seedNum = Number(raw.patternSeed);
    if (!okColors || !okAnchors || !Number.isFinite(seedNum) || seedNum <= 0) {
      return fallbackSeed !== undefined ? generateTieDyePattern(fallbackSeed) : null;
    }
    var colorsRgb = [];
    var colors = [];
    for (var i = 0; i < 4; i++) {
      var rgb;
      if (Array.isArray(raw.colorsRgb) && isValidRgb(raw.colorsRgb[i])) {
        rgb = [
          Math.max(0, Math.min(255, Math.floor(Number(raw.colorsRgb[i][0])))),
          Math.max(0, Math.min(255, Math.floor(Number(raw.colorsRgb[i][1])))),
          Math.max(0, Math.min(255, Math.floor(Number(raw.colorsRgb[i][2])))),
        ];
      } else {
        rgb = hexToRgb(raw.colors[i]);
      }
      // Enforce Charcoal #181a1e if pure black slipped in
      if (rgb[0] < 12 && rgb[1] < 12 && rgb[2] < 12) {
        rgb = [RAINBOW_TIEDYE_CONFIG.blackRgb[0], RAINBOW_TIEDYE_CONFIG.blackRgb[1], RAINBOW_TIEDYE_CONFIG.blackRgb[2]];
      }
      colorsRgb.push(rgb);
      colors.push(rgbToHex(rgb));
    }
    var anchors = [];
    for (var j = 0; j < 4; j++) {
      var n = normalizeVec3(raw.anchors[j]);
      anchors.push([
        Math.round(n[0] * 10000) / 10000,
        Math.round(n[1] * 10000) / 10000,
        Math.round(n[2] * 10000) / 10000,
      ]);
    }
    return {
      patternSeed: (seedNum >>> 0) || 1,
      colors: colors,
      colorsRgb: colorsRgb,
      anchors: anchors,
      config: {
        forceBlack: RAINBOW_TIEDYE_CONFIG.forceBlack,
        blackRgb: [RAINBOW_TIEDYE_CONFIG.blackRgb[0], RAINBOW_TIEDYE_CONFIG.blackRgb[1], RAINBOW_TIEDYE_CONFIG.blackRgb[2]],
        radiusBase: RAINBOW_TIEDYE_CONFIG.radiusBase,
        foldThreshold: RAINBOW_TIEDYE_CONFIG.foldThreshold,
        edgeFactor: RAINBOW_TIEDYE_CONFIG.edgeFactor,
        warpScale: RAINBOW_TIEDYE_CONFIG.warpScale,
        mixPower: RAINBOW_TIEDYE_CONFIG.mixPower,
      },
    };
  }

  function getTieDyeCacheKey(pattern) {
    if (!pattern || !Array.isArray(pattern.colors)) return 'rainbow_default';
    return 'td_' + (pattern.patternSeed || 0) + '_' + pattern.colors.join('').replace(/#/g, '');
  }

  // Samples static 4-color tie-dye over white base [255,255,255] using locked RAINBOW_TIEDYE_CONFIG
  function sampleTieDyeColor(pattern, nx, ny, nz) {
    var p = pattern && Array.isArray(pattern.anchors) && Array.isArray(pattern.colorsRgb) ? pattern : null;
    if (!p) return [255, 255, 255];
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len < 1e-6) return [255, 255, 255];
    var ux = nx / len;
    var uy = ny / len;
    var uz = nz / len;

    var radius = RAINBOW_TIEDYE_CONFIG.radiusBase;
    var edge = Math.max(0.05, radius * RAINBOW_TIEDYE_CONFIG.edgeFactor);
    var mixPow = RAINBOW_TIEDYE_CONFIG.mixPower;

    var sumW = 0;
    var rSum = 0;
    var gSum = 0;
    var bSum = 0;
    var maxT = 0;

    for (var i = 0; i < 4; i++) {
      var anc = p.anchors[i];
      var dot = ux * anc[0] + uy * anc[1] + uz * anc[2];
      if (dot > 1) dot = 1;
      if (dot < -1) dot = -1;
      var dist = Math.acos(dot) / Math.PI;
      var t = (radius - dist) / edge;
      if (t > 1) t = 1;
      if (t > 0) {
        if (t > maxT) maxT = t;
        var w = Math.pow(t, mixPow);
        var c = p.colorsRgb[i];
        sumW += w;
        rSum += c[0] * w;
        gSum += c[1] * w;
        bSum += c[2] * w;
      }
    }

    if (sumW <= 1e-7) return [255, 255, 255];
    var br = rSum / sumW;
    var bg = gSum / sumW;
    var bb = bSum / sumW;
    // Soft feathered transition into crisp white base [255, 255, 255]
    var cov = maxT * 1.48;
    if (cov > 1) cov = 1;
    cov = cov * cov * (3 - 2 * cov);
    return [
      Math.round(255 + (br - 255) * cov),
      Math.round(255 + (bg - 255) * cov),
      Math.round(255 + (bb - 255) * cov),
    ];
  }

  function buildTieDyeCssGradient(pattern) {
    var p = (pattern && Array.isArray(pattern.colors) && pattern.colors.length === 4)
      ? pattern
      : generateTieDyePattern('default-rainbow');
    var c = p.colors;
    return [
      'radial-gradient(circle at 22% 24%, ' + c[0] + ' 0%, ' + c[0] + ' 18%, transparent 52%)',
      'radial-gradient(circle at 78% 26%, ' + c[1] + ' 0%, ' + c[1] + ' 18%, transparent 52%)',
      'radial-gradient(circle at 26% 78%, ' + c[2] + ' 0%, ' + c[2] + ' 18%, transparent 52%)',
      'radial-gradient(circle at 76% 74%, ' + c[3] + ' 0%, ' + c[3] + ' 18%, transparent 52%)',
      '#ffffff',
    ].join(', ');
  }

  function resolveColorData(entity) {
    var fallback = CHAO_COLORS.classic;
    var preset = (entity && entity.colorId && CHAO_COLORS[entity.colorId]) ? CHAO_COLORS[entity.colorId] : null;
    var isRainbow = Boolean((entity && entity.isRainbow) || (preset && preset.isRainbow));
    var baseRgb;
    if (entity && isValidRgb(entity.baseRgb)) {
      baseRgb = [
        Math.max(0, Math.min(255, Math.floor(Number(entity.baseRgb[0])))),
        Math.max(0, Math.min(255, Math.floor(Number(entity.baseRgb[1])))),
        Math.max(0, Math.min(255, Math.floor(Number(entity.baseRgb[2])))),
      ];
    } else if (preset) {
      baseRgb = hexToRgb(preset.primary);
    } else {
      baseRgb = hexToRgb(fallback.primary);
    }
    var primaryHex = rgbToHex(baseRgb);
    var isObsidian = Boolean(!isRainbow && preset && preset.isObsidian && !(entity && entity.isHybrid) && rgbToHex(hexToRgb(preset.primary)) === primaryHex);
    var bellyRgb = [
      Math.min(255, Math.floor(baseRgb[0] + (255 - baseRgb[0]) * 0.72)),
      Math.min(255, Math.floor(baseRgb[1] + (255 - baseRgb[1]) * 0.72)),
      Math.min(255, Math.floor(baseRgb[2] + (255 - baseRgb[2]) * 0.72)),
    ];
    var spotRgb = [
      Math.floor(baseRgb[0] * 0.62),
      Math.floor(baseRgb[1] * 0.62),
      Math.floor(baseRgb[2] * 0.62),
    ];
    var tieDyePattern = null;
    var tieDyeCss = null;
    if (isRainbow) {
      var fallbackSeed = (entity && (entity.id || entity.name)) ? String(entity.id || entity.name) : 'rainbow-preview';
      tieDyePattern = sanitizeTieDyePattern(entity && entity.tieDyePattern, fallbackSeed);
      tieDyeCss = buildTieDyeCssGradient(tieDyePattern);
    }
    return {
      id: isRainbow ? getTieDyeCacheKey(tieDyePattern) : ('rgb_' + baseRgb[0] + '_' + baseRgb[1] + '_' + baseRgb[2]),
      primary: isRainbow ? tieDyePattern.colors[0] : primaryHex,
      belly: isRainbow ? '#ffffff' : (preset && rgbToHex(hexToRgb(preset.primary)) === primaryHex ? preset.belly : rgbToHex(bellyRgb)),
      tip: isRainbow ? tieDyePattern.colors[1] : (preset && rgbToHex(hexToRgb(preset.primary)) === primaryHex ? preset.tip : '#ffd54f'),
      accent: isRainbow ? tieDyePattern.colors[2] : (preset && rgbToHex(hexToRgb(preset.primary)) === primaryHex ? preset.accent : primaryHex),
      eggSpot: isRainbow ? tieDyePattern.colors[3] : (preset && rgbToHex(hexToRgb(preset.primary)) === primaryHex ? preset.eggSpot : rgbToHex(spotRgb)),
      baseRgb: isRainbow ? [255, 255, 255] : baseRgb,
      isRainbow: isRainbow,
      isObsidian: isObsidian,
      tieDyePattern: tieDyePattern,
      tieDyeCss: tieDyeCss,
    };
  }

  var STARTER_CLASSES = ['band', 'archeology', 'choir'];
  var HIDDEN_CLASSES = [
    'pe', 'drama', 'history', 'science', 'smithing',
    'farming', 'baking', 'fishing', 'weaving', 'tailoring',
    'jestering', 'cooking', 'woodcutting', 'painting',
  ];

  var CLASSES = [
    // 3 Starter Classes (available immediately for every Chao)
    { id: 'band', name: 'Band', category: 'starter', color: '#f59e0b', bg: '#fff8e1', prop: 'trumpet', desc: 'Toot a bright golden trumpet!' },
    { id: 'archeology', name: 'Archeology', category: 'starter', color: '#8d6e63', bg: '#efebe9', prop: 'trowel', desc: 'Dig carefully for garden relics!' },
    { id: 'choir', name: 'Choir', category: 'starter', color: '#ec407a', bg: '#fce4ec', prop: 'notes', desc: 'Sing sweet notes with a big voice!' },
    // 14 Hidden Surprise Classes (never shown in menu before unlock)
    { id: 'pe', name: 'P.E.', category: 'hidden', color: '#43a047', bg: '#e8f5e9', prop: 'barbell', desc: 'Jump and lift a tiny barbell!' },
    { id: 'drama', name: 'Drama', category: 'hidden', color: '#8e24aa', bg: '#f3e5f5', prop: 'drama_mask', desc: 'Take a grand bow with a shiny mask!' },
    { id: 'history', name: 'History', category: 'hidden', color: '#a16207', bg: '#fef3c7', prop: 'scroll', desc: 'Inspect an ancient scroll up close!' },
    { id: 'science', name: 'Science', category: 'hidden', color: '#0288d1', bg: '#e1f5fe', prop: 'beaker', desc: 'Mix a fizzy bubbling beaker!' },
    { id: 'smithing', name: 'Smithing', category: 'hidden', color: '#546e7a', bg: '#eceff1', prop: 'anvil', desc: 'Clink a hammer on a mini anvil!' },
    { id: 'farming', name: 'Farming', category: 'hidden', color: '#558b2f', bg: '#f1f8e9', prop: 'watering_can', desc: 'Water a happy sprouting plant!' },
    { id: 'baking', name: 'Baking', category: 'hidden', color: '#d8704a', bg: '#fbe9e7', prop: 'cupcake', desc: 'Stir dough and puff sweet flour!' },
    { id: 'fishing', name: 'Fishing', category: 'hidden', color: '#00838f', bg: '#e0f7fa', prop: 'fishing_rod', desc: 'Cast a line and reel a bobber!' },
    { id: 'weaving', name: 'Weaving', category: 'hidden', color: '#c2185b', bg: '#fce4ec', prop: 'yarn_shuttle', desc: 'Loop bright yarn back and forth!' },
    { id: 'tailoring', name: 'Tailoring', category: 'hidden', color: '#5e35b1', bg: '#ede7f6', prop: 'scissors', desc: 'Snip a neat colorful ribbon!' },
    { id: 'jestering', name: 'Jestering', category: 'hidden', color: '#ef5350', bg: '#ffebee', prop: 'juggle_balls', desc: 'Juggle three bouncing balls!' },
    { id: 'cooking', name: 'Cooking', category: 'hidden', color: '#f4511e', bg: '#fbe9e7', prop: 'pan', desc: 'Flip a warm snack in a pan!' },
    { id: 'woodcutting', name: 'Woodcutting', category: 'hidden', color: '#6d4c41', bg: '#efebe9', prop: 'axe', desc: 'Chop tiny logs into wood chips!' },
    { id: 'painting', name: 'Painting', category: 'hidden', color: '#3949ab', bg: '#e8eaf6', prop: 'easel', desc: 'Splash bright colors on an easel!' },
  ];

  var CLASS_MAP = {};
  CLASSES.forEach(function (cl) { CLASS_MAP[cl.id] = cl; });

  // Deterministic unlock milestones: 1-2 hidden classes at key totalLevels thresholds (starts at 5 for Lv1 x 5)
  var CLASS_LEVEL_MILESTONES = [
    { totalLevels: 7, classes: ['pe'] },
    { totalLevels: 10, classes: ['history'] },
    { totalLevels: 13, classes: ['farming', 'baking'] },
    { totalLevels: 17, classes: ['fishing', 'cooking'] },
    { totalLevels: 21, classes: ['woodcutting', 'painting'] },
    { totalLevels: 26, classes: ['weaving', 'tailoring'] },
  ];

  // Deterministic cup victory unlock priority (1 new class per cup win!)
  var CLASS_CUP_ORDER = [
    'drama', 'science', 'smithing', 'jestering',
    'pe', 'history', 'farming', 'baking',
    'fishing', 'cooking', 'woodcutting', 'painting',
    'weaving', 'tailoring',
  ];

  var api = {
    STATS: STATS,
    STAT_META: STAT_META,
    GRADE_ORDER: GRADE_ORDER,
    GRADE_WEIGHTS: GRADE_WEIGHTS,
    GRADE_META: GRADE_META,
    EXPRESSIONS: EXPRESSIONS,
    EYE_STYLES: EYE_STYLES,
    MOUTH_STYLES: MOUTH_STYLES,
    FACE_PRESETS: FACE_PRESETS,
    sanitizeEyeId: sanitizeEyeId,
    sanitizeMouthId: sanitizeMouthId,
    rollFaceCombo: rollFaceCombo,
    getFaceLabel: getFaceLabel,
    IDLE_TENDENCY_GROUPS: IDLE_TENDENCY_GROUPS,
    CHAO_IDLE_ANIMS: CHAO_IDLE_ANIMS,
    CHAO_IDLE_ANIM_MAP: CHAO_IDLE_ANIM_MAP,
    getChaoFaceTendency: getChaoFaceTendency,
    selectIdleAction: selectIdleAction,
    evaluateIdlePose: evaluateIdlePose,
    CHAO_COLORS: CHAO_COLORS,
    RAINBOW_TIEDYE_CONFIG: RAINBOW_TIEDYE_CONFIG,
    generateTieDyePattern: generateTieDyePattern,
    sanitizeTieDyePattern: sanitizeTieDyePattern,
    getTieDyeCacheKey: getTieDyeCacheKey,
    sampleTieDyeColor: sampleTieDyeColor,
    buildTieDyeCssGradient: buildTieDyeCssGradient,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    resolveColorData: resolveColorData,
    ANIMALS: ANIMALS,
    ANIMAL_SLOTS: ANIMAL_SLOTS,
    JOB_REWARD_POOLS: JOB_REWARD_POOLS,
    FRUITS: FRUITS,
    BONUS_TREE_FRUITS: BONUS_TREE_FRUITS,
    HATS: HATS,
    JOBS: JOBS,
    CUP_CATEGORIES: CUP_CATEGORIES,
    CUPS: CUPS,
    SECRET_CUP_CATEGORIES: SECRET_CUP_CATEGORIES,
    SECRET_CUPS: SECRET_CUPS,
    ALL_CUP_CATEGORIES: ALL_CUP_CATEGORIES,
    ALL_CUPS: ALL_CUPS,
    CLINIC_ANIMS: CLINIC_ANIMS,
    STARTER_CLASSES: STARTER_CLASSES,
    HIDDEN_CLASSES: HIDDEN_CLASSES,
    CLASSES: CLASSES,
    CLASS_MAP: CLASS_MAP,
    CLASS_LEVEL_MILESTONES: CLASS_LEVEL_MILESTONES,
    CLASS_CUP_ORDER: CLASS_CUP_ORDER,
    HELPERS: HELPERS,
    BALLOON_CONFIG: BALLOON_CONFIG,
    BALLOON_STAT_COLORS: BALLOON_STAT_COLORS,
    getHelperWaveStyle: getHelperWaveStyle,
    getHelperPopAnim: getHelperPopAnim,
    getBalloonColorForAnimal: getBalloonColorForAnimal,
    CHAO_NAMES: CHAO_NAMES,
    ALIGNMENTS: ALIGNMENTS,
    CHAO_MODEL_URL: '../../models/sonic-the-hedgehog/chao.glb',
    XP_PER_LEVEL: 40,
    MAX_LEVEL: 20,
    MAX_ACTIVE_CHAO: 5,
    MAX_DAYCARE_CHAO: 20,
    EVO_AVG_LEVEL: 5,
    EVO_HIDDEN_BUFF: 1.20,
    HERO_THRESHOLD: 80,
    DARK_THRESHOLD: -80,
    EGG_HATCH_MS: 60000,
    SHIFT_DURATION_SEC: 45,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);

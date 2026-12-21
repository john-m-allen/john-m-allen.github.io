/* Chao Play — Learning Game 2: Multi-Stroke Uppercase Letter Tracing (A-Z) */
(function (root) {
  'use strict';

  // Coordinates normalized inside 0..100 x 0..100 box (comfortable 18..82 padding for toddler fingers)
  var LETTER_STROKES = {
    A: { sound: 'ah, like apple', strokes: [[[50, 14], [22, 86]], [[50, 14], [78, 86]], [[32, 60], [68, 60]]] },
    B: { sound: 'buh, like berry', strokes: [[[28, 14], [28, 86]], [[28, 14], [64, 18], [70, 32], [60, 48], [28, 49]], [[28, 49], [66, 52], [74, 68], [62, 84], [28, 86]]] },
    C: { sound: 'kuh, like cloud', strokes: [[[74, 24], [54, 14], [34, 24], [24, 50], [34, 76], [54, 86], [74, 76]]] },
    D: { sound: 'duh, like duck', strokes: [[[28, 14], [28, 86]], [[28, 14], [58, 18], [74, 34], [74, 66], [58, 82], [28, 86]]] },
    E: { sound: 'eh, like egg', strokes: [[[30, 14], [30, 86]], [[30, 14], [72, 14]], [[30, 50], [64, 50]], [[30, 86], [72, 86]]] },
    F: { sound: 'fuh, like fruit', strokes: [[[30, 14], [30, 86]], [[30, 14], [72, 14]], [[30, 50], [64, 50]]] },
    G: { sound: 'guh, like garden', strokes: [[[74, 26], [54, 14], [32, 24], [24, 50], [32, 76], [54, 86], [74, 74], [74, 52], [54, 52]]] },
    H: { sound: 'huh, like hat', strokes: [[[26, 14], [26, 86]], [[74, 14], [74, 86]], [[26, 50], [74, 50]]] },
    I: { sound: 'ih, like island', strokes: [[[50, 14], [50, 86]], [[32, 14], [68, 14]], [[32, 86], [68, 86]]] },
    J: { sound: 'juh, like jump', strokes: [[[64, 14], [64, 66], [56, 82], [40, 86], [28, 76], [26, 66]]] },
    K: { sound: 'kuh, like kite', strokes: [[[28, 14], [28, 86]], [[72, 16], [28, 52]], [[36, 46], [74, 86]]] },
    L: { sound: 'luh, like leaf', strokes: [[[30, 14], [30, 86]], [[30, 86], [74, 86]]] },
    M: { sound: 'muh, like mango', strokes: [[[20, 86], [20, 16]], [[20, 16], [50, 58]], [[50, 58], [80, 16]], [[80, 16], [80, 86]]] },
    N: { sound: 'nuh, like nest', strokes: [[[26, 86], [26, 14]], [[26, 14], [74, 86]], [[74, 86], [74, 14]]] },
    O: { sound: 'oh, like orange', strokes: [[[50, 14], [72, 26], [78, 50], [72, 74], [50, 86], [28, 74], [22, 50], [28, 26], [50, 14]]] },
    P: { sound: 'puh, like pond', strokes: [[[28, 14], [28, 86]], [[28, 14], [62, 16], [74, 32], [62, 50], [28, 52]]] },
    Q: { sound: 'kwuh, like queen', strokes: [[[50, 14], [72, 26], [78, 50], [72, 74], [50, 86], [28, 74], [22, 50], [28, 26], [50, 14]], [[56, 62], [78, 86]]] },
    R: { sound: 'ruh, like race', strokes: [[[28, 14], [28, 86]], [[28, 14], [62, 16], [74, 32], [62, 48], [28, 50]], [[44, 50], [74, 86]]] },
    S: { sound: 'suh, like sun', strokes: [[[72, 24], [54, 14], [32, 20], [28, 36], [50, 49], [72, 62], [68, 80], [48, 86], [26, 76]]] },
    T: { sound: 'tuh, like tree', strokes: [[[18, 16], [82, 16]], [[50, 16], [50, 86]]] },
    U: { sound: 'uh, like up', strokes: [[[26, 14], [26, 64], [38, 84], [62, 84], [74, 64], [74, 14]]] },
    V: { sound: 'vuh, like vine', strokes: [[[20, 14], [50, 86]], [[50, 86], [80, 14]]] },
    W: { sound: 'wuh, like water', strokes: [[[14, 14], [28, 86]], [[28, 86], [50, 42]], [[50, 42], [72, 86]], [[72, 86], [86, 14]]] },
    X: { sound: 'ks, like x-ray', strokes: [[[24, 14], [76, 86]], [[76, 14], [24, 86]]] },
    Y: { sound: 'yuh, like yellow', strokes: [[[22, 14], [50, 50]], [[78, 14], [50, 50]], [[50, 50], [50, 86]]] },
    Z: { sound: 'zuh, like zip', strokes: [[[24, 18], [76, 18]], [[76, 18], [24, 82]], [[24, 82], [76, 82]]] },
  };

  var ALPHABET = Object.keys(LETTER_STROKES);

  function pickNextLetter(recentLetters, rngFn) {
    var rng = rngFn || Math.random;
    var recent = Array.isArray(recentLetters) ? recentLetters : [];
    var remaining = ALPHABET.filter(function (ch) {
      return recent.indexOf(ch) < 0;
    });
    if (remaining.length === 0) {
      // Full cycle done! Avoid immediate repeat of the very last letter
      var last = recent[recent.length - 1];
      remaining = ALPHABET.filter(function (ch) { return ch !== last; });
    }
    return remaining[Math.floor(rng() * remaining.length) % remaining.length];
  }

  function recordCompletedLetter(save, letter) {
    if (!save || !save.learning || !LETTER_STROKES[letter]) return;
    var rec = save.learning.recentLetters || [];
    if (rec.length >= ALPHABET.length) {
      rec = [];
    }
    if (rec.indexOf(letter) < 0) {
      rec.push(letter);
    } else if (rec[rec.length - 1] !== letter) {
      rec.push(letter);
    }
    save.learning.recentLetters = rec;
  }

  // Subdivide each stroke polyline into evenly spaced forgiving checkpoints
  function buildStrokeCheckpoints(points, spacing) {
    var step = spacing || 10;
    var out = [];
    if (!points || points.length === 0) return out;
    out.push({ x: points[0][0], y: points[0][1] });
    for (var i = 1; i < points.length; i++) {
      var x0 = points[i - 1][0];
      var y0 = points[i - 1][1];
      var x1 = points[i][0];
      var y1 = points[i][1];
      var dist = Math.hypot(x1 - x0, y1 - y0);
      var segs = Math.max(1, Math.ceil(dist / step));
      for (var s = 1; s <= segs; s++) {
        var t = s / segs;
        out.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
      }
    }
    return out;
  }

  function createTraceSession(letter) {
    var ch = LETTER_STROKES[letter] ? letter : 'A';
    var def = LETTER_STROKES[ch];
    var strokes = def.strokes.map(function (pts, idx) {
      return {
        index: idx,
        points: pts,
        checkpoints: buildStrokeCheckpoints(pts, 11),
        nextCheckpoint: 0,
        done: false,
      };
    });
    return {
      letter: ch,
      sound: def.sound,
      strokes: strokes,
      currentStrokeIndex: 0,
      completed: false,
      hitRadius: 18, // Wide forgiving radius for 3-year-old fingers on tablets!
    };
  }

  function advanceTracePoint(session, nx, ny) {
    if (!session || session.completed) {
      return { hit: false, strokeDone: false, letterDone: Boolean(session && session.completed) };
    }
    var stroke = session.strokes[session.currentStrokeIndex];
    if (!stroke) {
      session.completed = true;
      return { hit: false, strokeDone: false, letterDone: true };
    }
    var hitAny = false;
    // Allow slight look-ahead (+2 checkpoints) so brisk finger swipes still feel super responsive
    while (stroke.nextCheckpoint < stroke.checkpoints.length) {
      var target = stroke.checkpoints[stroke.nextCheckpoint];
      var d = Math.hypot(nx - target.x, ny - target.y);
      var lookAhead = stroke.nextCheckpoint + 1 < stroke.checkpoints.length
        ? stroke.checkpoints[stroke.nextCheckpoint + 1]
        : null;
      var dAhead = lookAhead ? Math.hypot(nx - lookAhead.x, ny - lookAhead.y) : Infinity;
      if (d <= session.hitRadius || dAhead <= session.hitRadius * 0.92) {
        stroke.nextCheckpoint += 1;
        hitAny = true;
      } else {
        break;
      }
    }

    var strokeDone = false;
    var letterDone = false;
    if (stroke.nextCheckpoint >= stroke.checkpoints.length) {
      stroke.done = true;
      strokeDone = true;
      session.currentStrokeIndex += 1;
      if (session.currentStrokeIndex >= session.strokes.length) {
        session.completed = true;
        letterDone = true;
      }
    }
    return { hit: hitAny, strokeDone: strokeDone, letterDone: letterDone };
  }

  var api = {
    ALPHABET: ALPHABET,
    LETTER_STROKES: LETTER_STROKES,
    pickNextLetter: pickNextLetter,
    recordCompletedLetter: recordCompletedLetter,
    buildStrokeCheckpoints: buildStrokeCheckpoints,
    createTraceSession: createTraceSession,
    advanceTracePoint: advanceTracePoint,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayTraceLetter = api;
})(typeof window !== 'undefined' ? window : globalThis);

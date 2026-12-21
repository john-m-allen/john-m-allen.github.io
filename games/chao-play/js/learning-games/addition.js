/* Chao Play — Learning Game 1: Symbolic Addition (1 + 2 up to 5 + 5) */
(function (root) {
  'use strict';

  var FRUIT_HINTS = ['berry', 'garden_fruit', 'star_fruit', 'heart_fruit'];

  function generateAdditionProblem(rngFn) {
    var rng = rngFn || Math.random;
    // Generate pairs from 1+1 up to 5+5 (avoiding trivial 0s, favoring lively 1+2 .. 5+5 sums)
    var a = 1 + Math.floor(rng() * 5);
    var b = 1 + Math.floor(rng() * 5);
    if (a === 1 && b === 1) {
      b = 2; // Keep baseline matching "1 + 2 = ?" up to "5 + 5 = ?"
    }
    var answer = a + b;
    var hintFruit = FRUIT_HINTS[Math.floor(rng() * FRUIT_HINTS.length) % FRUIT_HINTS.length];

    // Pick 2 distinct plausible distractors within [2, 10]
    var choiceSet = [answer];
    var candidates = [answer - 1, answer + 1, answer - 2, answer + 2, answer + 3, answer - 3]
      .filter(function (v) { return v >= 2 && v <= 10 && v !== answer; });
    while (choiceSet.length < 3 && candidates.length > 0) {
      var idx = Math.floor(rng() * candidates.length) % candidates.length;
      choiceSet.push(candidates.splice(idx, 1)[0]);
    }
    // Shuffle choices
    for (var i = choiceSet.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)) % (i + 1);
      var tmp = choiceSet[i];
      choiceSet[i] = choiceSet[j];
      choiceSet[j] = tmp;
    }

    return {
      a: a,
      b: b,
      answer: answer,
      choices: choiceSet,
      hintFruit: hintFruit,
      promptText: 'What is ' + a + ' plus ' + b + '?',
    };
  }

  function checkAdditionAnswer(problem, selected) {
    if (!problem) return false;
    return Number(selected) === Number(problem.answer);
  }

  var api = {
    generateAdditionProblem: generateAdditionProblem,
    checkAdditionAnswer: checkAdditionAnswer,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayAddition = api;
})(typeof window !== 'undefined' ? window : globalThis);

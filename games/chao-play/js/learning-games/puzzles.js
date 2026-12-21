/* Chao Play — Learning Game 3: Chao-Themed 4-6 Piece Drag-and-Drop Puzzles */
(function (root) {
  'use strict';

  var PUZZLE_DEFS = [
    {
      id: 'garden_shapes',
      title: 'Garden Shapes',
      voice: 'Match the shapes to the shadows!',
      pieces: [
        { id: 'star', label: 'Star', shape: 'star', color: '#ffca28' },
        { id: 'heart', label: 'Heart', shape: 'heart', color: '#ec407a' },
        { id: 'circle', label: 'Ball', shape: 'circle', color: '#29b6f6' },
        { id: 'diamond', label: 'Gem', shape: 'diamond', color: '#ab47bc' },
      ],
    },
    {
      id: 'chao_snacks',
      title: 'Fruit Basket',
      voice: 'Put each fruit in its matching spot!',
      pieces: [
        { id: 'berry', label: 'Berry', shape: 'berry', color: '#ec407a' },
        { id: 'apple', label: 'Apple', shape: 'garden_fruit', color: '#66bb6a' },
        { id: 'star_f', label: 'Star', shape: 'star_fruit', color: '#ffca28' },
        { id: 'pear', label: 'Pear', shape: 'heart_fruit', color: '#ff7043' },
        { id: 'ring', label: 'Ring', shape: 'ring', color: '#ffd54f' },
      ],
    },
    {
      id: 'chao_outfit',
      title: 'Silly Hat Parade',
      voice: 'Match the silly hats and eggs!',
      pieces: [
        { id: 'bucket', label: 'Bucket', shape: 'hat_bucket', color: '#90a4ae' },
        { id: 'crown', label: 'Crown', shape: 'hat_tiny_crown', color: '#ffd54f' },
        { id: 'duck', label: 'Duck', shape: 'hat_rubber_ducky', color: '#ffeb3b' },
        { id: 'cone', label: 'Cone', shape: 'hat_traffic_cone', color: '#ff6f00' },
        { id: 'egg_b', label: 'Blue', shape: 'egg_blue', color: '#42a5f5' },
        { id: 'egg_p', label: 'Pink', shape: 'egg_pink', color: '#f06292' },
      ],
    },
    {
      id: 'chao_sky',
      title: 'Pond and Sky',
      voice: 'Match each picture to its shadow!',
      pieces: [
        { id: 'cloud', label: 'Cloud', shape: 'cloud', color: '#81d4fa' },
        { id: 'sun', label: 'Sun', shape: 'sun', color: '#ffca28' },
        { id: 'leaf', label: 'Leaf', shape: 'leaf', color: '#66bb6a' },
        { id: 'drop', label: 'Drop', shape: 'drop', color: '#29b6f6' },
        { id: 'flower', label: 'Flower', shape: 'flower', color: '#f48fb1' },
      ],
    },
  ];

  function shuffleArray(arr, rngFn) {
    var rng = rngFn || Math.random;
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)) % (i + 1);
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function generatePuzzle(rngFn) {
    var rng = rngFn || Math.random;
    var def = PUZZLE_DEFS[Math.floor(rng() * PUZZLE_DEFS.length) % PUZZLE_DEFS.length];
    return {
      id: def.id,
      title: def.title,
      voice: def.voice,
      targets: def.pieces.slice(),
      tray: shuffleArray(def.pieces, rng),
      placedIds: [],
    };
  }

  function trySnapPiece(puzzle, pieceId, targetId) {
    if (!puzzle || pieceId !== targetId) return { ok: false, complete: false };
    if (puzzle.placedIds.indexOf(pieceId) < 0) {
      puzzle.placedIds.push(pieceId);
    }
    return {
      ok: true,
      complete: puzzle.placedIds.length >= puzzle.targets.length,
    };
  }

  var api = {
    PUZZLE_DEFS: PUZZLE_DEFS,
    generatePuzzle: generatePuzzle,
    trySnapPiece: trySnapPiece,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayPuzzles = api;
})(typeof window !== 'undefined' ? window : globalThis);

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
      price: 75,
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
      price: 75,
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
      price: 75,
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
      price: 75,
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
      price: 75,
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
      price: 250,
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
      price: 500,
      unlockCup: 'master_grand_prix',
      isRainbow: true,
    },
  };

  var ANIMAL_SLOTS = ['head', 'body', 'hands', 'feet', 'tail'];

  // 16 Exclusive Activity Animals (3 common + 1 rare per activity; each has 3-5 aesthetic modifiers across head/body/hands/feet/tail)
  var ANIMALS = {
    // Treasure Swim (Swim) — Common: Dolphin, Otter, Frog | Rare (30+ Gold): Mermaid
    dolphin: { id: 'dolphin', name: 'Dolphin', primaryStat: 'swim', primaryXp: 12, secondaryStat: 'fly', secondaryXp: 6, jobId: 'underwater_treasure', rare: false, modifiers: ['head', 'body', 'feet', 'tail'], color: '#4fc3f7', accent: '#e1f5fe' },
    otter: { id: 'otter', name: 'Otter', primaryStat: 'swim', primaryXp: 12, secondaryStat: 'run', secondaryXp: 6, jobId: 'underwater_treasure', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#8d6e63', accent: '#efebe9' },
    frog: { id: 'frog', name: 'Frog', primaryStat: 'swim', primaryXp: 12, secondaryStat: 'power', secondaryXp: 6, jobId: 'underwater_treasure', rare: false, modifiers: ['head', 'body', 'hands', 'feet'], color: '#66bb6a', accent: '#c8e6c9' },
    mermaid: { id: 'mermaid', name: 'Mermaid', primaryStat: 'swim', primaryXp: 18, secondaryStat: 'fly', secondaryXp: 8, jobId: 'underwater_treasure', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#26c6da', accent: '#f48fb1' },

    // Crystal Mine (Power) — Common: Mole, Beetle, Gopher | Rare (30+ Gold): Dragon
    mole: { id: 'mole', name: 'Mole', primaryStat: 'power', primaryXp: 12, secondaryStat: 'stamina', secondaryXp: 6, jobId: 'crystal_mining', rare: false, modifiers: ['head', 'hands', 'feet', 'tail'], color: '#6d4c41', accent: '#f8bbd0' },
    beetle: { id: 'beetle', name: 'Beetle', primaryStat: 'power', primaryXp: 12, secondaryStat: 'fly', secondaryXp: 6, jobId: 'crystal_mining', rare: false, modifiers: ['head', 'body', 'hands', 'feet'], color: '#3949ab', accent: '#ffca28' },
    gopher: { id: 'gopher', name: 'Gopher', primaryStat: 'power', primaryXp: 12, secondaryStat: 'run', secondaryXp: 6, jobId: 'crystal_mining', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#a1887f', accent: '#fff8e1' },
    dragon: { id: 'dragon', name: 'Dragon', primaryStat: 'power', primaryXp: 18, secondaryStat: 'fly', secondaryXp: 8, jobId: 'crystal_mining', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#7e57c2', accent: '#ffd54f' },

    // Berry Dash (Run) — Common: Cheetah, Pony, Husky | Rare (30+ Gold): Rainbow Unicorn
    cheetah: { id: 'cheetah', name: 'Cheetah', primaryStat: 'run', primaryXp: 12, secondaryStat: 'power', secondaryXp: 6, jobId: 'berry_harvest', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ffb74d', accent: '#4e342e' },
    pony: { id: 'pony', name: 'Pony', primaryStat: 'run', primaryXp: 12, secondaryStat: 'stamina', secondaryXp: 6, jobId: 'berry_harvest', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#f48fb1', accent: '#ffd54f' },
    husky: { id: 'husky', name: 'Husky', primaryStat: 'run', primaryXp: 12, secondaryStat: 'swim', secondaryXp: 6, jobId: 'berry_harvest', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#78909c', accent: '#eceff1' },
    rainbow_unicorn: { id: 'rainbow_unicorn', name: 'Rainbow Unicorn', primaryStat: 'run', primaryXp: 18, secondaryStat: 'fly', secondaryXp: 8, jobId: 'berry_harvest', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ff80ab', accent: '#64ffda' },

    // Cloud Mail (Fly) — Common: Eagle, Duck, Cardinal | Rare (30+ Gold): Phoenix
    eagle: { id: 'eagle', name: 'Eagle', primaryStat: 'fly', primaryXp: 12, secondaryStat: 'power', secondaryXp: 6, jobId: 'cloud_delivery', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#795548', accent: '#ffd54f' },
    duck: { id: 'duck', name: 'Duck', primaryStat: 'fly', primaryXp: 12, secondaryStat: 'swim', secondaryXp: 6, jobId: 'cloud_delivery', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ffee58', accent: '#ff8f00' },
    cardinal: { id: 'cardinal', name: 'Cardinal', primaryStat: 'fly', primaryXp: 12, secondaryStat: 'run', secondaryXp: 6, jobId: 'cloud_delivery', rare: false, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#e53935', accent: '#212121' },
    phoenix: { id: 'phoenix', name: 'Phoenix', primaryStat: 'fly', primaryXp: 18, secondaryStat: 'power', secondaryXp: 8, jobId: 'cloud_delivery', rare: true, modifiers: ['head', 'body', 'hands', 'feet', 'tail'], color: '#ff6d00', accent: '#ffea00' },
  };

  var JOB_REWARD_POOLS = {
    underwater_treasure: { stat: 'swim', commonAnimals: ['dolphin', 'otter', 'frog'], rareAnimal: 'mermaid' },
    crystal_mining: { stat: 'power', commonAnimals: ['mole', 'beetle', 'gopher'], rareAnimal: 'dragon' },
    berry_harvest: { stat: 'run', commonAnimals: ['cheetah', 'pony', 'husky'], rareAnimal: 'rainbow_unicorn' },
    cloud_delivery: { stat: 'fly', commonAnimals: ['eagle', 'duck', 'cardinal'], rareAnimal: 'phoenix' },
  };

  var FRUITS = {
    berry: { id: 'berry', name: 'Sweet Berry', price: 15, color: '#ec407a', moodBoost: 12, bellyBoost: 18, staminaBoost: 10, desc: 'A plump garden berry that fills belly and boosts cheer.' },
    garden_fruit: { id: 'garden_fruit', name: 'Garden Apple', price: 25, color: '#66bb6a', moodBoost: 14, bellyBoost: 24, staminaBoost: 16, desc: 'Crisp and sweet! Great for belly and stamina.' },
    star_fruit: { id: 'star_fruit', name: 'Star Fruit', price: 35, color: '#ffca28', moodBoost: 18, bellyBoost: 20, staminaBoost: 22, desc: 'Sparkly star snack for extra race pep!' },
    heart_fruit: { id: 'heart_fruit', name: 'Heart Pear', price: 45, color: '#ff7043', moodBoost: 25, bellyBoost: 28, staminaBoost: 18, desc: 'Warm and cozy fruit that makes Chao super happy.' },
  };

  var HATS = {
    bucket: { id: 'bucket', name: 'Bucket', price: 30, tier: 'starter', unlockRule: null, unlockLabel: '', color: '#90a4ae', accent: '#546e7a' },
    cardboard_box: { id: 'cardboard_box', name: 'Cardboard Box', price: 35, tier: 'starter', unlockRule: null, unlockLabel: '', color: '#c8a165', accent: '#8d6e63' },
    bush_branch: { id: 'bush_branch', name: 'Bush Branch', price: 40, tier: 'starter', unlockRule: null, unlockLabel: '', color: '#6d4c41', accent: '#66bb6a' },
    traffic_cone: { id: 'traffic_cone', name: 'Traffic Cone', price: 90, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#ff6f00', accent: '#ffffff' },
    rubber_ducky: { id: 'rubber_ducky', name: 'Rubber Ducky', price: 100, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#ffeb3b', accent: '#ff7043' },
    flower_pot: { id: 'flower_pot', name: 'Flower Pot', price: 110, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#d8704a', accent: '#f06292' },
    tiny_crown: { id: 'tiny_crown', name: 'Tiny Crown', price: 120, tier: 'intermediate', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', color: '#ffd54f', accent: '#e91e63' },
    golden_bucket: { id: 'golden_bucket', name: 'Golden Bucket', price: 500, tier: 'master', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', color: '#ffd700', accent: '#fff8c4' },
  };

  var JOBS = [
    { id: 'underwater_treasure', name: 'Treasure Swim', stat: 'swim', xpReward: 5, durationSec: 45, color: '#29b6f6', icon: 'job_swim', imageUrl: './public/jobs/underwater_treasure.png' },
    { id: 'crystal_mining', name: 'Crystal Mine', stat: 'power', xpReward: 5, durationSec: 45, color: '#ff7043', icon: 'job_power', imageUrl: './public/jobs/crystal_mining.png' },
    { id: 'berry_harvest', name: 'Berry Dash', stat: 'run', xpReward: 5, durationSec: 45, color: '#66bb6a', icon: 'job_run', imageUrl: './public/jobs/berry_harvest.png' },
    { id: 'cloud_delivery', name: 'Cloud Mail', stat: 'fly', xpReward: 5, durationSec: 45, color: '#ab47bc', icon: 'job_fly', imageUrl: './public/jobs/cloud_delivery.png' },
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
    { id: 'sonic', name: 'Sonic', tier: 'early', price: 0, alignment: 'hero', shiftDelta: 1.5, color: '#2196f3', modelUrl: '../../models/sonic-the-hedgehog/sonic-hd.glb', portraitUrl: './public/helpers/sonic.png', unlockRule: null, unlockLabel: '', desc: 'Fast blue friend! Races around the meadow, taps his foot, and brings items.' },
    { id: 'tails', name: 'Tails', tier: 'early', price: 35, alignment: 'hero', shiftDelta: 1.5, color: '#ff9800', modelUrl: '../../models/sonic-the-hedgehog/tails_sonic_the_hedgehog.glb', portraitUrl: './public/helpers/tails.png', unlockRule: null, unlockLabel: '', desc: 'Kind inventor fox who loves bringing snacks and toys to your Chao.' },
    { id: 'eggman', name: 'Eggman', tier: 'early', price: 35, alignment: 'dark', shiftDelta: -1.5, color: '#e53935', modelUrl: '../../models/sonic-the-hedgehog/sonic_forces_-_dr._eggman.glb', portraitUrl: './public/helpers/eggman.png', unlockRule: null, unlockLabel: '', desc: 'Loud mustachioed genius who stomps around keeping an eye on the garden.' },
    { id: 'shadow', name: 'Shadow', tier: 'early', price: 45, alignment: 'dark', shiftDelta: -1.8, color: '#37474f', modelUrl: '../../models/sonic-the-hedgehog/shadow_movie_sonic_movie_3.glb', portraitUrl: './public/helpers/shadow.png', unlockRule: null, unlockLabel: '', desc: 'Quiet, cool speedster who always delivers treats right on time.' },
    // Mid-game unlocks
    { id: 'knuckles', name: 'Knuckles', tier: 'mid', price: 110, alignment: 'hero', shiftDelta: 1.8, color: '#ef5350', modelUrl: '../../models/sonic-the-hedgehog/knuckles_sonic_the_hedgehog.glb', portraitUrl: './public/helpers/knuckles.png', unlockRule: 'beginner_1', unlockLabel: 'Win 1 Cup', desc: 'Tough guardian who takes great care of every Chao in the meadow.' },
    { id: 'amy', name: 'Amy Rose', tier: 'mid', price: 120, alignment: 'hero', shiftDelta: 2.0, color: '#f06292', modelUrl: '../../models/sonic-the-hedgehog/amy_rose_sonic_rumble.glb', portraitUrl: './public/helpers/amy.png', unlockRule: 'beginner_1', unlockLabel: 'Win 1 Cup', desc: 'Cheerful pal who gives extra big hugs and brings bright smiles.' },
    { id: 'rouge', name: 'Rouge', tier: 'mid', price: 125, alignment: 'dark', shiftDelta: -1.8, color: '#ab47bc', modelUrl: '../../models/sonic-the-hedgehog/rouge_the_bat_sonic_prime.glb', portraitUrl: './public/helpers/rouge.png', unlockRule: 'beginner_1', unlockLabel: 'Win 1 Cup', desc: 'Clever treasure hunter who glides by to check on your Chao.' },
    { id: 'mighty', name: 'Mighty', tier: 'mid', price: 150, alignment: 'hero', shiftDelta: 1.7, color: '#5c6bc0', modelUrl: '../../models/sonic-the-hedgehog/mighty_the_armadillo_modern_sonic_blitz.glb', portraitUrl: './public/helpers/mighty.png', unlockRule: 'intermediate_1', unlockLabel: 'Win 2 Cups', desc: 'Steady, dependable armadillo pal who loves cozy afternoons.' },
    { id: 'tikal', name: 'Tikal', tier: 'mid', price: 165, alignment: 'hero', shiftDelta: 2.2, color: '#ffa726', modelUrl: '../../models/sonic-the-hedgehog/tikal_the_echidna_modern_sonic_blitz.glb', portraitUrl: './public/helpers/tikal.png', unlockRule: 'intermediate_1', unlockLabel: 'Win 2 Cups', desc: 'Gentle ancient friend who brings peaceful sunshine wherever she goes.' },
    { id: 'silver', name: 'Silver', tier: 'mid', price: 190, alignment: 'hero', shiftDelta: 2.0, color: '#90a4ae', modelUrl: '../../models/sonic-the-hedgehog/silver_the_hedgehog.glb', portraitUrl: './public/helpers/silver.png', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', desc: 'Friendly traveler from the future watching over your garden.' },
    // End-game unlocks
    { id: 'gamma', name: 'E-102 Gamma', tier: 'end', price: 240, alignment: 'neutral', shiftDelta: 0, color: '#d84315', modelUrl: '../../models/sonic-the-hedgehog/e-102_gamma-_sonic_adventure_dx_directors_cut.glb', portraitUrl: './public/helpers/gamma.png', unlockRule: 'intermediate_2', unlockLabel: 'Win 4 Cups', desc: 'Polite robot pal who delivers every berry and hat with precision.' },
    { id: 'omega', name: 'E-123 Omega', tier: 'end', price: 280, alignment: 'dark', shiftDelta: -2.1, color: '#b71c1c', modelUrl: '../../models/sonic-the-hedgehog/sonic_generations_-_e-123_omega_statue.glb', portraitUrl: './public/helpers/omega.png', unlockRule: 'all_star', unlockLabel: 'Win Lv 6 Cup', desc: 'Heavy-duty bot stomping around like a gentle giant.' },
    { id: 'chaos', name: 'Chaos', tier: 'end', price: 320, alignment: 'hero', shiftDelta: 2.1, color: '#00bcd4', modelUrl: '../../models/sonic-the-hedgehog/chaos_sonic.glb', portraitUrl: './public/helpers/chaos.png', unlockRule: 'all_star', unlockLabel: 'Win Lv 6 Cup', desc: 'Splashy water guardian who loves hanging out beside the pond!' },
    { id: 'big', name: 'Big the Cat', tier: 'end', price: 300, alignment: 'neutral', shiftDelta: 0.6, color: '#7e57c2', modelUrl: '../../models/sonic-the-hedgehog/sonic_generations_-_big_the_cat_statue.glb', portraitUrl: './public/helpers/big.png', unlockRule: 'all_star', unlockLabel: 'Win Lv 6 Cup', desc: 'Cozy fishing buddy who keeps the garden super relaxed.' },
    { id: 'rusty_rose', name: 'Rusty Rose', tier: 'end', price: 360, alignment: 'dark', shiftDelta: -2.2, color: '#78909c', modelUrl: '../../models/sonic-the-hedgehog/rusty_rose_-__sonic_dash.glb', portraitUrl: './public/helpers/rusty_rose.png', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', desc: 'Cyber metal helper zooming around the checkered meadow!' },
    { id: 'metal_sonic', name: 'Metal Sonic', tier: 'end', price: 380, alignment: 'dark', shiftDelta: -2.4, color: '#1565c0', modelUrl: '../../models/sonic-the-hedgehog/sonic_blitz_-_metal_sonic.glb', portraitUrl: './public/helpers/metal_sonic.png', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', desc: 'Sleek metal speedster patrolling the garden at top speed.' },
    { id: 'super_sonic', name: 'Super Sonic', tier: 'end', price: 450, alignment: 'hero', shiftDelta: 2.5, color: '#ffd54f', modelUrl: '../../models/sonic-the-hedgehog/super_sonic_the_hedgehog.glb', portraitUrl: './public/helpers/super_sonic.png', unlockRule: 'master_grand_prix', unlockLabel: 'Win Lv 8 Cup', desc: 'Golden legend shining brightly over your Chao garden!' },
  ];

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

  var api = {
    STATS: STATS,
    STAT_META: STAT_META,
    GRADE_ORDER: GRADE_ORDER,
    GRADE_META: GRADE_META,
    EXPRESSIONS: EXPRESSIONS,
    CHAO_COLORS: CHAO_COLORS,
    ANIMALS: ANIMALS,
    ANIMAL_SLOTS: ANIMAL_SLOTS,
    JOB_REWARD_POOLS: JOB_REWARD_POOLS,
    FRUITS: FRUITS,
    HATS: HATS,
    JOBS: JOBS,
    CUP_CATEGORIES: CUP_CATEGORIES,
    CUPS: CUPS,
    CLINIC_ANIMS: CLINIC_ANIMS,
    HELPERS: HELPERS,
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

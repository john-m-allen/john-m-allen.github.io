/* Centralized asset manifest for Princess House (zero emojis, strict exclusions). */

export const ASSET_BASES = Object.freeze({
  princesses: '../../models/princesses/',
  animals: '../../models/animals/',
  pawPatrol: '../../models/paw-patrol/',
  pokemonCdn: 'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/',
});

export const SCALE_CLASSES = Object.freeze({
  princess: 1.6,
  animal: 0.65,
  puppy: 0.62,
  kitten: 0.56,
  bunny: 0.72,
  paw_patrol: 0.85,
  cute_pokemon: 0.48,
});

export const EXCLUDED_PAW_PATROL = Object.freeze([
  'humdinger_paw_patrol_movie.glb',
]);

export const EXCLUDED_LOCAL_POKEMON = Object.freeze([
  'dragonite.glb',
  'pokemon_sv_scyther.glb',
  'tyranitar.glb',
]);

/* Only these 10 dex IDs have verified shiny GLBs on Pokemon-3D-api. */
export const SHINY_GLB_DEX_SET = new Set([
  25, 35, 39, 151, 182, 194, 196, 251, 653, 700,
]);

export const FLOATING_POKEMON_DEX_SET = new Set([
  151, 251, 385, 742, 764, 333,
]);

export const PRINCESSES = Object.freeze([
  { id: 'cinderella', name: 'Cinderella', file: 'cinderella.glb', portraitVersion: 2, forwardYaw: Math.PI, color: '#7cc7f8', accent: '#fff4d6', dressColor: '#8fd3ff', hairColor: '#f5d061', category: 'princess', targetHeight: 1.6 },
  { id: 'elsa', name: 'Elsa', file: 'elsa.glb', forwardYaw: Math.PI, color: '#84e1f5', accent: '#e7faff', dressColor: '#9ceeff', hairColor: '#f7efd2', category: 'princess', targetHeight: 1.6 },
  { id: 'anna', name: 'Anna', file: 'anna_healed_no_white_hair_streaks_from_frozen.glb', color: '#6ec0a8', accent: '#f28bb2', dressColor: '#4c9e8d', hairColor: '#c26b42', category: 'princess', targetHeight: 1.56 },
  { id: 'aurora', name: 'Aurora', file: 'aurora_bones_rigged.glb', portraitVersion: 2, color: '#f7a1c4', accent: '#ffe184', dressColor: '#ff9ec7', hairColor: '#f3cf68', category: 'princess', targetHeight: 1.6 },
  { id: 'rapunzel', name: 'Rapunzel', file: 'rapunzel_3d_model.glb', color: '#c89cf5', accent: '#ffe375', dressColor: '#d6a8ff', hairColor: '#f5d45e', category: 'princess', targetHeight: 1.58 },
  { id: 'tiana', name: 'Tiana', file: 'tiana.glb', portraitVersion: 3, color: '#9ed98d', accent: '#f9f1a5', dressColor: '#a2df8f', hairColor: '#422c24', category: 'princess', targetHeight: 1.6 },
  { id: 'snow_white', name: 'Snow White', file: 'snow_white_bones_rigged.glb', color: '#ffe074', accent: '#ef6b7e', dressColor: '#ffe37d', hairColor: '#2d2633', category: 'princess', targetHeight: 1.52 },
  { id: 'jasmine', name: 'Jasmine', file: 'jasmine_bones_rigged.glb', color: '#5ed5cb', accent: '#ffd96b', dressColor: '#66ddd4', hairColor: '#2b2430', category: 'princess', targetHeight: 1.58 },
  { id: 'mulan', name: 'Mulan', file: 'mulan_3d_model.glb', color: '#f27f94', accent: '#91d3b1', dressColor: '#f58ca0', hairColor: '#2c2530', category: 'princess', targetHeight: 1.58 },
  { id: 'peach', name: 'Peach', file: 'princess_peach.glb', portraitVersion: 4, hidePropPattern: 'Object_164|Object_166', color: '#ff99c2', accent: '#ffe066', dressColor: '#ffa6ca', hairColor: '#f8d25c', category: 'princess', targetHeight: 1.6 },
  { id: 'sofia', name: 'Sofia', file: 'princess_sofia_walt_disneys_sofia_the_first.glb', color: '#bca0f7', accent: '#ffffff', dressColor: '#cbb2ff', hairColor: '#6e4532', category: 'princess', targetHeight: 1.38 },
  { id: 'alice', name: 'Alice', file: 'alice_bones_rigged.glb', color: '#8cc9fa', accent: '#ffffff', dressColor: '#98d2ff', hairColor: '#f4d36e', category: 'princess', targetHeight: 1.48 },
  { id: 'megara', name: 'Megara', file: 'megara_hercules.glb', portraitVersion: 2, color: '#d094f0', accent: '#f8c8d8', dressColor: '#d49ff2', hairColor: '#7a3c2f', category: 'princess', targetHeight: 1.62 },
  { id: 'tinkerbell', name: 'Tinker Bell', file: 'tinkerbell_disney_fairies.glb', portraitVersion: 2, color: '#b5e878', accent: '#fff4a3', dressColor: '#b9ee7d', hairColor: '#f7dc6f', category: 'princess', targetHeight: 1.34 },
  { id: 'gabby', name: 'Gabby', file: 'gabby_girl.glb', color: '#f896c8', accent: '#a2e4f5', dressColor: '#ff9ed0', hairColor: '#4f352e', category: 'princess', targetHeight: 1.42 },
]);

export const ANIMALS = Object.freeze([
  { id: 'puppy', name: 'Puppy', file: 'labrador_retriever_puppy.glb', loadPolicy: 'eager', approxBytes: 221 * 1024, color: '#f1c78f', accent: '#c99762', category: 'animal', scaleClass: 'puppy', targetHeight: 0.62 },
  { id: 'kitten', name: 'Kitten', file: 'cute_baby_kitten_3d_model.glb', forwardYaw: -Math.PI / 2, loadPolicy: 'lazy', approxBytes: 3.5 * 1024 * 1024, color: '#f7dfd4', accent: '#f5a9c0', category: 'animal', scaleClass: 'kitten', targetHeight: 0.56 },
  { id: 'bunny', name: 'Mrs. Bunny', file: 'mrs_brown_bunny_in_an_outfit.glb', loadPolicy: 'strict_lazy', approxBytes: 12.0 * 1024 * 1024, color: '#d4b399', accent: '#f4a8c3', category: 'animal', scaleClass: 'bunny', targetHeight: 0.72 },
  { id: 'baby_box', name: 'Baby Box', file: 'baby_box.glb', loadPolicy: 'lazy', approxBytes: 1196 * 1024, color: '#f5a8c8', accent: '#9ce0ff', category: 'animal', scaleClass: 'animal', targetHeight: 0.62 },
  { id: 'cakey', name: 'Cakey', file: 'cakey_rig_gabby_dollhouse.glb', loadPolicy: 'lazy', approxBytes: 311 * 1024, color: '#fff4ec', accent: '#ff9ec4', category: 'animal', scaleClass: 'animal', targetHeight: 0.56 },
  { id: 'mama_box', name: 'Mama Box', file: 'mama_box.glb', loadPolicy: 'lazy', approxBytes: 1037 * 1024, color: '#f4b6c2', accent: '#ffd966', category: 'animal', scaleClass: 'animal', targetHeight: 0.78 },
  { id: 'mercat', name: 'MerCat', file: 'mercat.glb', loadPolicy: 'lazy', approxBytes: 2895 * 1024, color: '#9de8ea', accent: '#f9a8d4', category: 'animal', scaleClass: 'animal', targetHeight: 0.68 },
  { id: 'pandy_paws', name: 'Pandy Paws', file: 'pandy_paws.glb', loadPolicy: 'lazy', approxBytes: 1887 * 1024, color: '#fff8fb', accent: '#3d3448', category: 'animal', scaleClass: 'animal', targetHeight: 0.66 },
]);

export const PAW_PATROL = Object.freeze([
  { id: 'skye', name: 'Skye', file: 'skye.glb', color: '#f998c2', accent: '#f4d5b6', category: 'paw_patrol', targetHeight: 0.78 },
  { id: 'chase', name: 'Chase', file: 'chase.glb', color: '#7ea8f5', accent: '#ffe17a', category: 'paw_patrol', targetHeight: 0.84 },
  { id: 'marshall', name: 'Marshall', file: 'marshall.glb', color: '#f48484', accent: '#ffffff', category: 'paw_patrol', targetHeight: 0.84 },
  { id: 'rubble', name: 'Rubble', file: 'rubble.glb', color: '#fbd873', accent: '#d8b489', category: 'paw_patrol', targetHeight: 0.82 },
  { id: 'rocky', name: 'Rocky', file: 'rocky.glb', color: '#8ad49a', accent: '#dfe7ed', category: 'paw_patrol', targetHeight: 0.82 },
  { id: 'zuma', name: 'Zuma', file: 'zuma.glb', color: '#f9ae7a', accent: '#a87c5d', category: 'paw_patrol', targetHeight: 0.82 },
  { id: 'cali', name: 'Cali', file: 'cali_katies_kitty.glb', forwardYaw: -Math.PI / 2, color: '#e6c5ea', accent: '#f5a9c2', category: 'paw_patrol', targetHeight: 0.62 },
  { id: 'katie', name: 'Katie', file: 'katie.glb', color: '#a8d5fb', accent: '#f59dc4', category: 'paw_patrol', targetHeight: 1.32 },
  { id: 'ryder', name: 'Ryder', file: 'ryder_from_paw_patrol.glb', color: '#f28787', accent: '#80bfff', category: 'paw_patrol', targetHeight: 1.32 },
  { id: 'barkingburg', name: 'Sweetie Princess', file: 'princess_of_barkingburg.glb', forwardYaw: -Math.PI / 2, color: '#e3a8f5', accent: '#ffe184', category: 'paw_patrol', targetHeight: 1.28 },
  { id: 'robo_dog', name: 'Robo-Dog', file: 'robo_dog.glb', color: '#c8d6e5', accent: '#80d8ff', category: 'paw_patrol', targetHeight: 0.8 },
  { id: 'monkey', name: 'Mandy', file: 'monkey.glb', forwardYaw: -Math.PI / 2, color: '#cfa17d', accent: '#f5c79e', category: 'paw_patrol', targetHeight: 0.72 },
  { id: 'turbot', name: 'Cap Turbot', file: 'captain_turbot.glb', forwardYaw: -Math.PI / 2, color: '#f9dc7a', accent: '#84c5f4', category: 'paw_patrol', targetHeight: 1.48 },
  { id: 'carlos', name: 'Carlos', file: 'carlos_paw_patrol.glb', color: '#9ed19c', accent: '#e5be91', category: 'paw_patrol', targetHeight: 1.26 },
  { id: 'mighty_skye', name: 'Mighty Skye', file: 'might_skye.glb', color: '#ff8cc2', accent: '#ffe074', category: 'paw_patrol', targetHeight: 0.84, hidePropPattern: 'PROP_SKYE_TWIST' },
  { id: 'mighty_chase', name: 'Mighty Chase', file: 'chase__mighty.glb', color: '#7fa8ff', accent: '#8ae8ff', category: 'paw_patrol', targetHeight: 0.86 },
  { id: 'mighty_marshall', name: 'Mighty Marshall', file: 'marshall_mighty.glb', color: '#ff8b8b', accent: '#ffe174', category: 'paw_patrol', targetHeight: 0.86 },
  { id: 'mighty_rubble', name: 'Mighty Rubble', file: 'might_rubble.glb', color: '#ffe06b', accent: '#ffba74', category: 'paw_patrol', targetHeight: 0.84 },
  { id: 'mighty_zuma', name: 'Mighty Zuma', file: 'might_zuma.glb', color: '#ffb374', accent: '#7ce4f5', category: 'paw_patrol', targetHeight: 0.84 },
  { id: 'rocky_moto', name: 'Moto Rocky', file: 'rocky_moto.glb', color: '#7fd99a', accent: '#ffe07a', category: 'paw_patrol', targetHeight: 0.84 },
]);

/* Exactly 42 verified cute small Pokemon (Marill 183 omitted; Azurill 298 included). */
export const POKEMON_CUTE_MANIFEST = Object.freeze([
  // 12 Headliners
  { dex: 25, id: 'pk_25', name: 'Pikachu', color: '#ffe066', accent: '#f58ca0', headliner: true, floating: false, targetHeight: 0.5, preferredClips: ['idle', 'stand', 'breath', 'wait'], uprightPitchCorrection: -1.18 },
  { dex: 133, id: 'pk_133', name: 'Eevee', color: '#d9b38c', accent: '#fff4df', headliner: true, floating: false, targetHeight: 0.48 },
  { dex: 700, id: 'pk_700', name: 'Sylveon', color: '#ffb6d5', accent: '#9ce0ff', headliner: true, floating: false, targetHeight: 0.58 },
  { dex: 175, id: 'pk_175', name: 'Togepi', color: '#fff5e6', accent: '#f48fa4', headliner: true, floating: false, targetHeight: 0.42 },
  { dex: 39, id: 'pk_39', name: 'Jigglypuff', color: '#ffbdd6', accent: '#80d8ff', headliner: true, floating: false, targetHeight: 0.46 },
  { dex: 151, id: 'pk_151', name: 'Mew', color: '#f9c2df', accent: '#9fd8ff', headliner: true, floating: true, targetHeight: 0.46 },
  { dex: 172, id: 'pk_172', name: 'Pichu', color: '#ffeb82', accent: '#f9a1b4', headliner: true, floating: false, targetHeight: 0.42 },
  { dex: 300, id: 'pk_300', name: 'Skitty', color: '#f7adc9', accent: '#fff2cc', headliner: true, floating: false, targetHeight: 0.46 },
  { dex: 869, id: 'pk_869', name: 'Alcremie', color: '#fff6f0', accent: '#f79bbf', headliner: true, floating: false, targetHeight: 0.48 },
  { dex: 906, id: 'pk_906', name: 'Sprigatito', color: '#a2e4a8', accent: '#f7a5b8', headliner: true, floating: false, targetHeight: 0.48 },
  { dex: 926, id: 'pk_926', name: 'Fidough', color: '#f9d79f', accent: '#f7b2b7', headliner: true, floating: false, targetHeight: 0.44 },
  { dex: 196, id: 'pk_196', name: 'Espeon', color: '#d7b5f7', accent: '#f48fb1', headliner: true, floating: false, targetHeight: 0.56 },

  // 30 Additional Cute Roster
  { dex: 35, id: 'pk_35', name: 'Clefairy', color: '#f9cbe0', accent: '#c29788', headliner: false, floating: false, targetHeight: 0.5 },
  { dex: 37, id: 'pk_37', name: 'Vulpix', color: '#f2a478', accent: '#fff0d6', headliner: false, floating: false, targetHeight: 0.48 },
  { dex: 173, id: 'pk_173', name: 'Cleffa', color: '#fccbe0', accent: '#d8a596', headliner: false, floating: false, targetHeight: 0.4 },
  { dex: 174, id: 'pk_174', name: 'Igglybuff', color: '#ffc2d9', accent: '#ff7096', headliner: false, floating: false, targetHeight: 0.4 },
  { dex: 182, id: 'pk_182', name: 'Bellossom', color: '#99db86', accent: '#f48fb1', headliner: false, floating: false, targetHeight: 0.46 },
  { dex: 194, id: 'pk_194', name: 'Wooper', color: '#9ad5f8', accent: '#e592c7', headliner: false, floating: false, targetHeight: 0.44 },
  { dex: 251, id: 'pk_251', name: 'Celebi', color: '#b8ed9a', accent: '#80d8ff', headliner: false, floating: true, targetHeight: 0.46 },
  { dex: 255, id: 'pk_255', name: 'Torchic', color: '#ffab66', accent: '#ffe182', headliner: false, floating: false, targetHeight: 0.44 },
  { dex: 258, id: 'pk_258', name: 'Mudkip', color: '#7cc2f5', accent: '#ffb27d', headliner: false, floating: false, targetHeight: 0.46 },
  { dex: 298, id: 'pk_298', name: 'Azurill', color: '#8ccdf9', accent: '#f7a5b8', headliner: false, floating: false, targetHeight: 0.4 },
  { dex: 333, id: 'pk_333', name: 'Swablu', color: '#9ed9fc', accent: '#ffffff', headliner: false, floating: true, targetHeight: 0.44 },
  { dex: 363, id: 'pk_363', name: 'Spheal', color: '#8fc5f2', accent: '#fff4df', headliner: false, floating: false, targetHeight: 0.44 },
  { dex: 385, id: 'pk_385', name: 'Jirachi', color: '#ffe57f', accent: '#9ee8f7', headliner: false, floating: true, targetHeight: 0.46 },
  { dex: 393, id: 'pk_393', name: 'Piplup', color: '#7fc0f5', accent: '#ffe27c', headliner: false, floating: false, targetHeight: 0.46 },
  { dex: 417, id: 'pk_417', name: 'Pachirisu', color: '#f2f7ff', accent: '#8fd5ff', headliner: false, floating: false, targetHeight: 0.44 },
  { dex: 427, id: 'pk_427', name: 'Buneary', color: '#c49674', accent: '#ffeec9', headliner: false, floating: false, targetHeight: 0.5 },
  { dex: 492, id: 'pk_492', name: 'Shaymin', color: '#a8e38d', accent: '#f9a3bd', headliner: false, floating: false, targetHeight: 0.42 },
  { dex: 546, id: 'pk_546', name: 'Cottonee', color: '#f5f9f2', accent: '#9ae0a4', headliner: false, floating: false, targetHeight: 0.4 },
  { dex: 572, id: 'pk_572', name: 'Minccino', color: '#dad6db', accent: '#f7c2cf', headliner: false, floating: false, targetHeight: 0.46 },
  { dex: 653, id: 'pk_653', name: 'Fennekin', color: '#ffe384', accent: '#f59e67', headliner: false, floating: false, targetHeight: 0.48 },
  { dex: 669, id: 'pk_669', name: 'Flabebe', color: '#fff8ec', accent: '#f48fb1', headliner: false, floating: false, targetHeight: 0.38 },
  { dex: 684, id: 'pk_684', name: 'Swirlix', color: '#fff0f6', accent: '#ffa8cc', headliner: false, floating: false, targetHeight: 0.42 },
  { dex: 702, id: 'pk_702', name: 'Dedenne', color: '#f7be76', accent: '#f58ca0', headliner: false, floating: false, targetHeight: 0.42 },
  { dex: 728, id: 'pk_728', name: 'Popplio', color: '#87c5f8', accent: '#ffa6ca', headliner: false, floating: false, targetHeight: 0.46 },
  { dex: 742, id: 'pk_742', name: 'Cutiefly', color: '#fff099', accent: '#f5c2d9', headliner: false, floating: true, targetHeight: 0.38 },
  { dex: 761, id: 'pk_761', name: 'Bounsweet', color: '#f7a5cc', accent: '#98e08e', headliner: false, floating: false, targetHeight: 0.4 },
  { dex: 764, id: 'pk_764', name: 'Comfey', color: '#a8e3a2', accent: '#ff9ec2', headliner: false, floating: true, targetHeight: 0.44 },
  { dex: 840, id: 'pk_840', name: 'Applin', color: '#f27f8c', accent: '#98dc8c', headliner: false, floating: false, targetHeight: 0.38 },
  { dex: 872, id: 'pk_872', name: 'Snom', color: '#f0f8ff', accent: '#b8e2f8', headliner: false, floating: false, targetHeight: 0.38 },
  { dex: 921, id: 'pk_921', name: 'Pawmi', color: '#ffc980', accent: '#fff4df', headliner: false, floating: false, targetHeight: 0.42 },
]);

export const HEADLINER_POKEMON = Object.freeze(
  POKEMON_CUTE_MANIFEST.filter((p) => p.headliner)
);

export const ACCESSORIES = Object.freeze([
  { id: 'tiara', name: 'Tiara', color: '#ffd966', accent: '#ff80ab' },
  { id: 'bow', name: 'Bow', color: '#ff8fb8', accent: '#ffd6e7' },
  { id: 'fairy_wings', name: 'Wings', color: '#b8f2ff', accent: '#f7c8ff' },
  { id: 'flower_crown', name: 'Flowers', color: '#a8e6a3', accent: '#ff99c2' },
  { id: 'sparkly_wand', name: 'Wand', color: '#ffe174', accent: '#ffb3d9' },
]);

export const DRESS_ACCENTS = Object.freeze([
  { id: 'original', name: 'Original', color: '#ffffff', isOriginal: true },
  { id: 'rose', name: 'Rose', color: '#ff9ec4' },
  { id: 'lavender', name: 'Lavender', color: '#cfa8ff' },
  { id: 'sky', name: 'Sky', color: '#8fd5ff' },
  { id: 'mint', name: 'Mint', color: '#9de8bd' },
  { id: 'butter', name: 'Sunbeam', color: '#ffe280' },
  { id: 'peach', name: 'Peach', color: '#ffba94' },
]);

export const TEA_PARTY_ITEMS = Object.freeze([
  { id: 'tea_cup', name: 'Tea Cup', color: '#ffd6e7', accent: '#d9b38c', isDrink: true, clearsAfterUse: true, loveBoost: 12 },
  { id: 'cucumber_sandwich', name: 'Sandwich', color: '#fff3d6', accent: '#90d894', isDrink: false, clearsAfterUse: true, loveBoost: 10 },
  { id: 'cupcake', name: 'Cupcake', color: '#ffa8cc', accent: '#e5bc96', isDrink: false, clearsAfterUse: true, loveBoost: 14 },
  { id: 'macaron', name: 'Macaron', color: '#d7b5f7', accent: '#fff4fa', isDrink: false, clearsAfterUse: true, loveBoost: 11 },
  { id: 'strawberry', name: 'Strawberry', color: '#ff6f8b', accent: '#80cf7b', isDrink: false, clearsAfterUse: true, loveBoost: 10 },
]);

export const KITCHEN_INGREDIENTS = Object.freeze([
  { id: 'berries', name: 'Berries', color: '#ff6f91', accent: '#7bd483' },
  { id: 'cream', name: 'Cream', color: '#fff5ee', accent: '#f7d6e4' },
  { id: 'chocolate_chips', name: 'Choco', color: '#9c6851', accent: '#e6be9a' },
  { id: 'honey', name: 'Honey', color: '#ffcf56', accent: '#fff0ad' },
  { id: 'sprinkles', name: 'Sprinkles', color: '#ff96c5', accent: '#8fd5ff' },
  { id: 'rainbow_frosting', name: 'Frosting', color: '#d7b5f7', accent: '#ffd6e7' },
  { id: 'teacup', name: 'Tea Drop', color: '#c8e8d8', accent: '#ffd6e7' },
]);

export const MIN_KITCHEN_INGREDIENTS = 3;

export const KITCHEN_TREATS = Object.freeze([
  { id: 'chocolate_cake', name: 'Chocolate Cake', color: '#7a4936', accent: '#ffd966', loveBoost: 18, isSweet: true, requiredAny: ['chocolate_chips'] },
  { id: 'strawberry_shortcake', name: 'Shortcake', color: '#fff6ee', accent: '#ff6f91', loveBoost: 16, isSweet: true, requiredAll: ['berries', 'cream'] },
  { id: 'berry_cupcake', name: 'Berry Cupcake', color: '#ff9ec4', accent: '#ff5e80', loveBoost: 14, isSweet: true, requiredAny: ['berries'] },
  { id: 'honey_pancake', name: 'Honey Pancake', color: '#f7c982', accent: '#ffcf56', loveBoost: 14, isSweet: true, requiredAny: ['honey'] },
  { id: 'frosted_donut', name: 'Frosted Donut', color: '#ffa6d0', accent: '#9ce0ff', loveBoost: 15, isSweet: true, requiredAll: ['rainbow_frosting', 'sprinkles'] },
  { id: 'macaron_tower', name: 'Macaron Tower', color: '#d7b5f7', accent: '#ffc2dc', loveBoost: 16, isSweet: true, requiredAny: ['rainbow_frosting', 'teacup', 'cream'] },
  { id: 'star_cookie', name: 'Star Cookie', color: '#ffe07d', accent: '#d9a452', loveBoost: 12, isSweet: true, requiredAny: ['chocolate_chips', 'sprinkles'] },
]);

/* Serving sweet treats to these 4 triggers an extra pastel frosting/confetti Easter egg. */
export const SWEET_EASTER_EGG_DEX_SET = new Set([869, 684, 926, 133]);

export function pickTreatFromIngredients(ingredientIds = []) {
  const byId = (id) => KITCHEN_TREATS.find((t) => t.id === id);
  const set = new Set(ingredientIds);
  // Strict ingredient-to-dish mapping (overlap allowed; signature ingredients are strictly required)
  if (set.has('chocolate_chips') && set.has('honey')) {
    return byId('star_cookie');
  }
  if (set.has('chocolate_chips') && (set.has('cream') || set.has('rainbow_frosting') || set.has('berries') || set.has('sprinkles'))) {
    return byId('chocolate_cake');
  }
  if (set.has('berries') && set.has('cream')) return byId('strawberry_shortcake');
  if (set.has('chocolate_chips')) return byId('chocolate_cake');
  if (set.has('honey')) return byId('honey_pancake');
  if (set.has('rainbow_frosting') && set.has('sprinkles')) return byId('frosted_donut');
  if (set.has('berries')) return byId('berry_cupcake');
  if (set.has('rainbow_frosting') || set.has('teacup')) return byId('macaron_tower');
  if (set.has('sprinkles')) return byId('star_cookie');
  if (set.has('cream')) return byId('macaron_tower');
  return byId('star_cookie');
}

export const CLASSROOM_COLOR_GROUPS = Object.freeze([
  { id: 'yellow', name: 'Yellow', color: '#ffe066', stroke: '#b88b00', dexList: [25, 702, 172] },
  { id: 'pink', name: 'Pink', color: '#ff9ec4', stroke: '#b83b6a', dexList: [39, 700, 35, 151, 300, 761] },
  { id: 'cream', name: 'Cream', color: '#e8cfa9', stroke: '#8f6942', dexList: [133, 926, 869] },
  { id: 'blue', name: 'Blue', color: '#8fd0ff', stroke: '#3c78a8', dexList: [393, 298, 194, 363, 333] },
  { id: 'green', name: 'Green', color: '#98e09e', stroke: '#3d8a4b', dexList: [906, 182, 492, 251] },
  { id: 'orange', name: 'Peach', color: '#ffb374', stroke: '#b36224', dexList: [255, 37, 653] },
]);

export const CLASSROOM_PUZZLE_POOLS = Object.freeze({
  find_friend: [25, 133, 700, 175, 39, 151, 172, 300, 869, 926, 906, 684],
  how_many: [172, 175, 298, 872, 194, 840],
  color_match: CLASSROOM_COLOR_GROUPS.flatMap((g) => g.dexList),
});

export const TV_CHANNELS = Object.freeze([
  {
    id: 'pokemon',
    name: 'Cute Friends',
    shortName: 'Cute',
    icon: 'ch_pokemon',
    color: '#ff9ec4',
    accent: '#ffe066',
    vignetteDurationSec: 12,
    vignettes: [
      {
        id: 'sparkle_pop',
        title: 'Sparkle Pop Stage',
        backdrop: 'stage_pop',
        motion: 'circle_hop',
        cast: [
          { kind: 'pokemon', id: '25' },
          { kind: 'pokemon', id: '133' },
          { kind: 'pokemon', id: '700' },
          { kind: 'pokemon', id: '39' },
        ],
      },
      {
        id: 'berry_picnic',
        title: 'Berry Tea Picnic',
        backdrop: 'picnic',
        motion: 'picnic_bounce',
        cast: [
          { kind: 'pokemon', id: '869' },
          { kind: 'pokemon', id: '684' },
          { kind: 'pokemon', id: '926' },
          { kind: 'pokemon', id: '175' },
          { kind: 'pokemon', id: '840' },
        ],
      },
      {
        id: 'fairy_garden',
        title: 'Flower Garden Fairy Show',
        backdrop: 'fairy_garden',
        motion: 'fairy_twirl',
        cast: [
          { kind: 'pokemon', id: '151' },
          { kind: 'pokemon', id: '251' },
          { kind: 'pokemon', id: '182' },
          { kind: 'pokemon', id: '669' },
          { kind: 'pokemon', id: '764' },
          { kind: 'pokemon', id: '742' },
        ],
      },
      {
        id: 'fluffy_parade',
        title: 'Cozy Fluffy Parade',
        backdrop: 'rainbow',
        motion: 'march',
        cast: [
          { kind: 'pokemon', id: '172' },
          { kind: 'pokemon', id: '300' },
          { kind: 'pokemon', id: '427' },
          { kind: 'pokemon', id: '572' },
          { kind: 'pokemon', id: '417' },
          { kind: 'pokemon', id: '906' },
          { kind: 'pokemon', id: '921' },
        ],
      },
      {
        id: 'bubble_splash',
        title: 'Bubble Splash Trio',
        backdrop: 'bubbles',
        motion: 'splash_bounce',
        cast: [
          { kind: 'pokemon', id: '298' },
          { kind: 'pokemon', id: '393' },
          { kind: 'pokemon', id: '194' },
          { kind: 'pokemon', id: '363' },
          { kind: 'pokemon', id: '728' },
        ],
      },
    ],
  },
  {
    id: 'paw_patrol',
    name: 'PAW Stage',
    shortName: 'PAW',
    icon: 'ch_paw',
    color: '#8fd5ff',
    accent: '#ffe074',
    vignetteDurationSec: 12,
    vignettes: [
      {
        id: 'pup_boogie',
        title: 'Adventure Bay Boogie',
        backdrop: 'meadow_bay',
        motion: 'circle_hop',
        cast: [
          { kind: 'paw_patrol', id: 'skye' },
          { kind: 'paw_patrol', id: 'chase' },
          { kind: 'paw_patrol', id: 'marshall' },
          { kind: 'paw_patrol', id: 'rubble' },
        ],
      },
      {
        id: 'sunny_parade',
        title: 'Sunny Pup Parade',
        backdrop: 'meadow_bay',
        motion: 'march',
        cast: [
          { kind: 'paw_patrol', id: 'rocky' },
          { kind: 'paw_patrol', id: 'zuma' },
          { kind: 'paw_patrol', id: 'cali' },
          { kind: 'paw_patrol', id: 'mighty_skye' },
        ],
      },
      {
        id: 'royal_pups',
        title: 'Barkingburg Friends',
        backdrop: 'stage_pop',
        motion: 'picnic_bounce',
        cast: [
          { kind: 'paw_patrol', id: 'barkingburg' },
          { kind: 'paw_patrol', id: 'katie' },
          { kind: 'paw_patrol', id: 'ryder' },
          { kind: 'paw_patrol', id: 'skye' },
        ],
      },
    ],
  },
  {
    id: 'animals',
    name: 'Animal Parade',
    shortName: 'Pets',
    icon: 'ch_animals',
    color: '#9ee8be',
    accent: '#ffd966',
    vignetteDurationSec: 12,
    vignettes: [
      {
        id: 'daisy_hop',
        title: 'Daisy Meadow Parade',
        backdrop: 'daisy_meadow',
        motion: 'meadow_play',
        cast: [
          { kind: 'animal', id: 'puppy' },
          { kind: 'animal', id: 'kitten' },
          { kind: 'animal', id: 'bunny' },
        ],
      },
    ],
  },
  {
    id: 'royal_dance',
    name: 'Royal Dance',
    shortName: 'Royal',
    icon: 'ch_royal',
    color: '#d7b5f7',
    accent: '#ff9ec4',
    vignetteDurationSec: 12,
    vignettes: [
      {
        id: 'royal_elsa_rapunzel',
        title: 'Sparkle Ball',
        backdrop: 'disco',
        motion: 'royal_twirl',
        cast: [
          { kind: 'princess', id: 'elsa' },
          { kind: 'princess', id: 'rapunzel' },
          { kind: 'pokemon', id: '25' },
          { kind: 'pokemon', id: '133' },
          { kind: 'pokemon', id: '700' },
        ],
      },
      {
        id: 'royal_sofia_gabby',
        title: 'Friendship Waltz',
        backdrop: 'disco',
        motion: 'royal_twirl',
        cast: [
          { kind: 'princess', id: 'sofia' },
          { kind: 'princess', id: 'gabby' },
          { kind: 'pokemon', id: '25' },
          { kind: 'pokemon', id: '133' },
          { kind: 'pokemon', id: '700' },
        ],
      },
      {
        id: 'royal_peach_cinderella',
        title: 'Starlight Twirl',
        backdrop: 'disco',
        motion: 'royal_twirl',
        cast: [
          { kind: 'princess', id: 'peach' },
          { kind: 'princess', id: 'cinderella' },
          { kind: 'pokemon', id: '25' },
          { kind: 'pokemon', id: '133' },
          { kind: 'pokemon', id: '700' },
        ],
      },
      {
        id: 'royal_tink_aurora',
        title: 'Fairytale Groove',
        backdrop: 'disco',
        motion: 'royal_twirl',
        cast: [
          { kind: 'princess', id: 'tinkerbell' },
          { kind: 'princess', id: 'aurora' },
          { kind: 'pokemon', id: '25' },
          { kind: 'pokemon', id: '133' },
          { kind: 'pokemon', id: '700' },
        ],
      },
    ],
  },
]);

export function getTvChannelById(channelId) {
  return TV_CHANNELS.find((c) => c.id === channelId) || TV_CHANNELS[0];
}

export function isSafeTvActorRef(ref) {
  if (!ref || typeof ref !== 'object') return false;
  const charData = getCharacterByRef(ref);
  if (!charData) return false;
  if (ref.kind === 'pokemon') {
    const dex = Number(ref.id);
    return POKEMON_CUTE_MANIFEST.some((p) => p.dex === dex) && dex !== 183;
  }
  const url = getCharacterModelUrl(ref);
  return Boolean(url) && !isBlockedAssetPath(url);
}

export function isBlockedAssetPath(pathOrName) {
  if (!pathOrName || typeof pathOrName !== 'string') return false;
  const lower = pathOrName.toLowerCase();
  if (lower.includes('/models/pokemon/') || lower.startsWith('models/pokemon/')) return true;
  if (EXCLUDED_PAW_PATROL.some((f) => lower.includes(f.toLowerCase()))) return true;
  if (EXCLUDED_LOCAL_POKEMON.some((f) => lower.includes(f.toLowerCase()))) return true;
  return false;
}

export function getPrincessById(id) {
  return PRINCESSES.find((p) => p.id === id) || PRINCESSES[0];
}

export function getAnimalById(id) {
  return ANIMALS.find((a) => a.id === id) || null;
}

export function getPokemonByDex(dex) {
  const num = Number(dex);
  return POKEMON_CUTE_MANIFEST.find((p) => p.dex === num) || null;
}

export function getPawPatrolById(id) {
  return PAW_PATROL.find((p) => p.id === id) || null;
}

export function getCharacterByRef(ref) {
  if (!ref || typeof ref !== 'object') return null;
  if (ref.kind === 'princess') return { ...getPrincessById(ref.id), kind: 'princess' };
  if (ref.kind === 'animal') {
    const a = getAnimalById(ref.id);
    return a ? { ...a, kind: 'animal' } : null;
  }
  if (ref.kind === 'pokemon') {
    const p = getPokemonByDex(ref.id);
    return p ? { ...p, kind: 'pokemon', id: String(p.dex) } : null;
  }
  if (ref.kind === 'paw_patrol') {
    const f = getPawPatrolById(ref.id);
    return f ? { ...f, kind: 'paw_patrol' } : null;
  }
  return null;
}

export function getPokemonModelUrl(dex, isShiny = false) {
  const num = Number(dex);
  if (!POKEMON_CUTE_MANIFEST.some((p) => p.dex === num)) {
    return null;
  }
  const useShiny = Boolean(isShiny) && SHINY_GLB_DEX_SET.has(num);
  const folder = useShiny ? 'shiny' : 'regular';
  return `${ASSET_BASES.pokemonCdn}${folder}/${num}.glb`;
}

export function getCharacterModelUrl(ref, opts = {}) {
  if (!ref || typeof ref !== 'object') return null;
  if (ref.kind === 'princess') {
    const p = getPrincessById(ref.id);
    const url = `${ASSET_BASES.princesses}${p.file}`;
    return isBlockedAssetPath(url) ? null : url;
  }
  if (ref.kind === 'animal') {
    const a = getAnimalById(ref.id);
    if (!a) return null;
    const url = `${ASSET_BASES.animals}${a.file}`;
    return isBlockedAssetPath(url) ? null : url;
  }
  if (ref.kind === 'paw_patrol') {
    const f = getPawPatrolById(ref.id);
    if (!f) return null;
    const url = `${ASSET_BASES.pawPatrol}${f.file}`;
    return isBlockedAssetPath(url) ? null : url;
  }
  if (ref.kind === 'pokemon') {
    return getPokemonModelUrl(ref.id, Boolean(opts.isShiny));
  }
  return null;
}

export function getCharacterKey(ref) {
  if (!ref) return 'princess:cinderella';
  return `${ref.kind}:${ref.id}`;
}

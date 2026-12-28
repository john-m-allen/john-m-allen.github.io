import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PRINCESSES,
  ANIMALS,
  PAW_PATROL,
  POKEMON_CUTE_MANIFEST,
  HEADLINER_POKEMON,
  SHINY_GLB_DEX_SET,
  FLOATING_POKEMON_DEX_SET,
  EXCLUDED_PAW_PATROL,
  EXCLUDED_LOCAL_POKEMON,
  isBlockedAssetPath,
  getPokemonModelUrl,
  getCharacterModelUrl,
  ACCESSORIES,
  DRESS_ACCENTS,
  TEA_PARTY_ITEMS,
  KITCHEN_INGREDIENTS,
  KITCHEN_TREATS,
  SWEET_EASTER_EGG_DEX_SET,
  pickTreatFromIngredients,
  CLASSROOM_COLOR_GROUPS,
  CLASSROOM_PUZZLE_POOLS,
  TV_CHANNELS,
  isSafeTvActorRef,
} from './core/assetManifest.js';
import { createRoomRegistry } from './core/roomRegistry.js';
import {
  createDefaultSave,
  sanitizeSave,
  getOutfitForPrincess,
  toggleAccessory,
  setDressAccent,
  addLove,
  getLoveProgressPercent,
  recordRecipeBaked,
  recordBuddyFed,
  recordClassroomSticker,
  recordTvChannel,
  recordTvVignette,
  recordTvApplause,
  setPendingTeaTreat,
  saveArtToGallery,
  GREENHOUSE_SEEDS,
  PET_PATIO_BALL_COLORS,
  MAX_ART_GALLERY_SLOTS,
  MAX_ART_THUMBNAIL_LEN,
  PRINCESS_ROOM_IDS,
  DEFAULT_ROOM_PRINCESSES,
  getPrincessForRoom,
  setPrincessForRoom,
} from './core/saveSystem.js';
import {
  PORTRAIT_CACHE_PREFIX,
  PORTRAIT_SIZE,
  getPortraitCacheKey,
  isStrictLazyAnimal,
} from './core/portraits.js';
import {
  isDressMaterialName,
  findAttachmentBone,
  computeAccessoryInverseScale,
} from './scene/modelNormalizer.js';
import { registerUpcomingRooms } from './rooms/stubRooms.js';
import {
  computeFacingYaw,
  selectIdleClip,
  PRINCESS_IDLE_ACTIONS,
  ANIMAL_IDLE_ACTIONS,
} from './scene/animator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('manifest counts match exact Princess House spec', () => {
  assert.equal(PRINCESSES.length, 15, 'must have exactly 15 princesses');
  assert.equal(ANIMALS.length, 3, 'must have exactly 3 cute animals');
  assert.equal(PAW_PATROL.length, 20, 'must have exactly 20 friendly PAW Patrol friends');
  assert.equal(POKEMON_CUTE_MANIFEST.length, 42, 'must have exactly 42 cute Pokemon');
  assert.equal(HEADLINER_POKEMON.length, 12, 'must have exactly 12 headliner Pokemon');
  assert.equal(SHINY_GLB_DEX_SET.size, 10, 'must have exactly 10 verified shiny dex IDs');
  assert.equal(ACCESSORIES.length, 5, 'must have all 5 dress-up accessories');
  assert.equal(TEA_PARTY_ITEMS.length, 5, 'must have all 5 tea-party items');
});

test('Mrs. Brown Bunny uses strict_lazy policy, puppy eager, kitten lazy', () => {
  const puppy = ANIMALS.find((a) => a.id === 'puppy');
  const kitten = ANIMALS.find((a) => a.id === 'kitten');
  const bunny = ANIMALS.find((a) => a.id === 'bunny');
  assert.equal(puppy.loadPolicy, 'eager');
  assert.equal(kitten.loadPolicy, 'lazy');
  assert.equal(bunny.loadPolicy, 'strict_lazy');
  assert.equal(bunny.file, 'mrs_brown_bunny_in_an_outfit.glb');
});

test('Marill 183 is omitted and Azurill 298 is included', () => {
  assert.equal(POKEMON_CUTE_MANIFEST.some((p) => p.dex === 183), false);
  assert.equal(POKEMON_CUTE_MANIFEST.some((p) => p.dex === 298), true);
  assert.deepEqual(
    Array.from(FLOATING_POKEMON_DEX_SET).sort((a, b) => a - b),
    [151, 251, 333, 385, 742, 764]
  );
});

test('strict blocklist rejects excluded PAW Patrol and local Pokemon files', () => {
  assert.equal(EXCLUDED_PAW_PATROL.includes('humdinger_paw_patrol_movie.glb'), true);
  assert.equal(isBlockedAssetPath('../../models/paw-patrol/humdinger_paw_patrol_movie.glb'), true);
  for (const excluded of EXCLUDED_LOCAL_POKEMON) {
    assert.equal(isBlockedAssetPath(excluded), true, `${excluded} must be blocked`);
  }
  assert.equal(isBlockedAssetPath('../../models/pokemon/dragonite.glb'), true);
  assert.equal(isBlockedAssetPath('../../models/pokemon/anything.glb'), true);
  assert.equal(isBlockedAssetPath('../../models/princesses/elsa.glb'), false);
  assert.equal(PAW_PATROL.some((p) => p.file.includes('humdinger')), false);
});

test('shiny URL allowlist strictly permits only 10 verified dex IDs', () => {
  assert.match(getPokemonModelUrl(25, true), /\/shiny\/25\.glb$/);
  assert.match(getPokemonModelUrl(700, true), /\/shiny\/700\.glb$/);
  // Eevee 133 is NOT in verified shiny set — must fall back to regular!
  assert.match(getPokemonModelUrl(133, true), /\/regular\/133\.glb$/);
  assert.equal(getPokemonModelUrl(183, false), null);
  assert.equal(getCharacterModelUrl({ kind: 'pokemon', id: '25' }), 'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt/regular/25.glb');
});

test('room registry exposes all 8 active playable dollhouse rooms', () => {
  const reg = createRoomRegistry();
  registerUpcomingRooms(reg);
  const expectedRooms = [
    'bedroom',
    'dining',
    'kitchen',
    'classroom',
    'living',
    'greenhouse',
    'pet_patio',
    'art_room',
  ];
  for (const id of expectedRooms) {
    assert.equal(reg.getRoom(id)?.status, 'active', `${id} must have status active`);
    assert.equal(reg.isPlayable(id), true, `${id} must be playable`);
  }
  assert.equal(reg.getRoom('overview')?.status, 'active');
  assert.ok(Array.isArray(reg.getRoom('art_room')?.easelCamera?.pos), 'art_room must define easelCamera');
});

test('Kitchen ingredients, treats, recipe mapping, and sweet Easter egg set', () => {
  assert.equal(KITCHEN_INGREDIENTS.length, 7, 'must have 7 kitchen ingredients');
  assert.equal(KITCHEN_TREATS.length, 6, 'must have 6 kitchen treats');
  assert.deepEqual(
    Array.from(SWEET_EASTER_EGG_DEX_SET).sort((a, b) => a - b),
    [133, 684, 869, 926]
  );
  for (const dex of SWEET_EASTER_EGG_DEX_SET) {
    assert.equal(POKEMON_CUTE_MANIFEST.some((p) => p.dex === dex), true, `sweet egg dex ${dex} must be in cute manifest`);
  }
  assert.equal(pickTreatFromIngredients(['berries', 'cream']).id, 'strawberry_shortcake');
  assert.equal(pickTreatFromIngredients(['berries']).id, 'berry_cupcake');
  assert.equal(pickTreatFromIngredients(['honey']).id, 'honey_pancake');
  assert.equal(pickTreatFromIngredients(['rainbow_frosting', 'sprinkles']).id, 'frosted_donut');
  assert.equal(pickTreatFromIngredients(['rainbow_frosting']).id, 'macaron_tower');
  assert.equal(pickTreatFromIngredients(['chocolate_chips']).id, 'star_cookie');
});

test('Classroom puzzle pools and color groups only use valid cute manifest dex IDs', () => {
  const validDex = new Set(POKEMON_CUTE_MANIFEST.map((p) => p.dex));
  assert.equal(CLASSROOM_COLOR_GROUPS.length, 6, 'must have 6 color match groups');
  for (const [poolName, dexList] of Object.entries(CLASSROOM_PUZZLE_POOLS)) {
    assert.ok(dexList.length > 0, `pool ${poolName} must not be empty`);
    for (const dex of dexList) {
      assert.equal(validDex.has(dex), true, `pool ${poolName} dex ${dex} must exist in POKEMON_CUTE_MANIFEST`);
      assert.notEqual(dex, 183, `Marill 183 must never appear in ${poolName}`);
    }
  }
  for (const g of CLASSROOM_COLOR_GROUPS) {
    assert.ok(g.dexList.length >= 3, `color group ${g.id} must have >=3 cute friends`);
    for (const dex of g.dexList) {
      assert.equal(validDex.has(dex), true, `color group ${g.id} dex ${dex} must be valid`);
    }
  }
});

test('save system persists Kitchen recipe/feeding counts and Classroom stickers', () => {
  const s = createDefaultSave(2000);
  assert.deepEqual(s.kitchen.buddy, { kind: 'pokemon', id: '869' });
  assert.equal(s.kitchen.totalBaked, 0);
  assert.equal(s.classroom.stickers, 0);

  recordRecipeBaked(s, 'berry_cupcake');
  recordRecipeBaked(s, 'berry_cupcake');
  recordBuddyFed(s, 'pokemon:869');
  const stickers1 = recordClassroomSticker(s, 'find_friend');
  const stickers2 = recordClassroomSticker(s, 'how_many');
  assert.equal(stickers1, 1);
  assert.equal(stickers2, 2);

  const clean = sanitizeSave(s);
  assert.equal(clean.kitchen.totalBaked, 2);
  assert.equal(clean.kitchen.favoriteRecipes.berry_cupcake, 2);
  assert.equal(clean.kitchen.buddyFeedCounts['pokemon:869'], 1);
  assert.equal(clean.classroom.stickers, 2);
  assert.equal(clean.classroom.puzzlesCompleted.find_friend, 1);
  assert.equal(clean.classroom.puzzlesCompleted.how_many, 1);
  assert.equal(clean.classroom.puzzlesCompleted.color_match, 0);

  // Blocked Marill 183 as kitchen buddy falls back to Alcremie 869
  const safeBad = sanitizeSave({ ...s, kitchen: { ...s.kitchen, buddy: { kind: 'pokemon', id: '183' } } });
  assert.equal(safeBad.kitchen.buddy.id, '869');
});

test('TV Theater channels enforce strict Pokemon/PAW/Animal rosters and zero exclusions', () => {
  assert.equal(TV_CHANNELS.length, 4, 'must have all 4 TV channels');
  const pk = TV_CHANNELS.find((c) => c.id === 'pokemon');
  const paw = TV_CHANNELS.find((c) => c.id === 'paw_patrol');
  const anim = TV_CHANNELS.find((c) => c.id === 'animals');
  const royal = TV_CHANNELS.find((c) => c.id === 'royal_dance');

  assert.equal(pk.vignettes.length, 5, 'Channel 1 must have 5 cute vignettes');
  assert.equal(paw.vignettes.length, 3, 'Channel 2 must have 3 PAW vignettes');
  assert.equal(anim.vignettes.length, 1, 'Channel 3 must have Animal Parade vignette');
  assert.equal(royal.vignettes.length, 4, 'Channel 4 must have 4 Royal Dance rotations');

  const validDex = new Set(POKEMON_CUTE_MANIFEST.map((p) => p.dex));
  for (const ch of TV_CHANNELS) {
    for (const v of ch.vignettes) {
      assert.ok(v.cast.length >= 3, `${v.id} must have >=3 cast members`);
      for (const ref of v.cast) {
        assert.equal(isSafeTvActorRef(ref), true, `unsafe TV actor ${JSON.stringify(ref)} in ${v.id}`);
        if (ref.kind === 'pokemon') {
          const dex = Number(ref.id);
          assert.equal(validDex.has(dex), true, `TV dex ${dex} must be in POKEMON_CUTE_MANIFEST`);
          assert.notEqual(dex, 183, 'Marill 183 must never appear on TV');
        }
        if (ref.kind === 'paw_patrol') {
          assert.notEqual(ref.id, 'humdinger', 'Humdinger must never appear on TV');
        }
      }
    }
  }
  assert.equal(isSafeTvActorRef({ kind: 'pokemon', id: '183' }), false);
  assert.equal(isSafeTvActorRef({ kind: 'pokemon', id: '149' }), false);
});

test('save system persists Living Room last TV channel, vignette counts, and applause', () => {
  const s = createDefaultSave(3000);
  assert.equal(s.living.lastChannel, 'pokemon');
  assert.equal(s.living.applauseCount, 0);

  recordTvChannel(s, 'paw_patrol');
  recordTvVignette(s, 'pup_boogie');
  recordTvVignette(s, 'pup_boogie');
  recordTvApplause(s);

  const clean = sanitizeSave(s);
  assert.equal(clean.living.lastChannel, 'paw_patrol');
  assert.equal(clean.living.totalWatched, 2);
  assert.equal(clean.living.favoriteVignettes.pup_boogie, 2);
  assert.equal(clean.living.applauseCount, 1);

  const safeBad = sanitizeSave({ ...s, living: { lastChannel: 'bad_ch', applauseCount: -5 } });
  assert.equal(safeBad.living.lastChannel, 'pokemon');
  assert.equal(safeBad.living.applauseCount, 0);
});

test('save system sanitizes, persists outfits, seats, and Love Meter milestones', () => {
  const s = createDefaultSave(1000);
  assert.equal(s.teaPartySeats.length, 4);
  assert.equal(s.teaPartySeats[0].id, '25');
  assert.equal(s.teaPartySeats[1].id, '133');

  const r1 = toggleAccessory(s, 'cinderella', 'fairy_wings');
  assert.equal(r1.equipped, true);
  assert.equal(s.outfits.cinderella.accessories.includes('fairy_wings'), true);

  setDressAccent(s, 'cinderella', 'lavender');
  assert.equal(s.outfits.cinderella.dressAccent, 'lavender');

  const loveRes = addLove(s, 'princess:cinderella', 10);
  assert.equal(loveRes.totalLove, 30);
  assert.equal(loveRes.milestoneHit, 25);
  assert.equal(getLoveProgressPercent(30), 60);

  const clean = sanitizeSave({
    ...s,
    outfits: {
      cinderella: { dressAccent: 'invalid_color', accessories: ['tiara', 'bogus'] },
    },
    teaPartySeats: [
      { kind: 'pokemon', id: '183' }, // omitted Marill should fall back safely!
      { kind: 'pokemon', id: '133' },
      { kind: 'animal', id: 'kitten' },
      { kind: 'animal', id: 'bunny' },
    ],
  });
  assert.equal(clean.outfits.cinderella.dressAccent, 'original');
  assert.deepEqual(clean.outfits.cinderella.accessories, ['tiara']);
  assert.equal(clean.teaPartySeats[0].id, '25');
});

test('PWA manifest uses fullscreen, relative ./ paths, and valid icons', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'fullscreen');
  assert.ok(manifest.display_override.includes('fullscreen'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(manifest.icons.length >= 3);
  for (const ic of manifest.icons) {
    assert.ok(ic.src.startsWith('./'));
    assert.ok(fs.existsSync(path.join(APP_ROOT, ic.src.slice(2))), `missing icon ${ic.src}`);
  }
});

test('zero Unicode emojis exist anywhere in Princess House source files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const exts = new Set(['.html', '.css', '.js', '.mjs', '.svg', '.webmanifest']);
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'vendor') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (exts.has(path.extname(entry.name))) {
        const text = fs.readFileSync(full, 'utf8');
        const m = text.match(emojiRe);
        assert.equal(m, null, `Found forbidden emoji in ${full}: ${m && m[0]}`);
      }
    }
  }
  walk(APP_ROOT);
});

test('computeFacingYaw turns toward target with shortest-arc camera blend', () => {
  const yawStraight = computeFacingYaw({ x: 0, z: 0 }, { x: 0, z: 2 });
  assert.ok(Math.abs(yawStraight) < 1e-6, 'target along +Z should be 0 rad');

  const yawLeft = computeFacingYaw({ x: 1, z: 0 }, { x: 0, z: 0 });
  assert.ok(Math.abs(yawLeft + Math.PI / 2) < 1e-6, 'target along -X should be -PI/2');

  const yawBlended = computeFacingYaw(
    { x: 1, z: 0 },
    { x: 0, z: 0 },
    { x: 1, z: 5 },
    { camBlend: 0.35 }
  );
  assert.ok(yawBlended > -Math.PI / 2 && yawBlended < 0, 'camBlend should turn slightly toward camera (+Z)');

  // Wrap-around across +/- PI (e.g. target behind-left, cam behind-right)
  const yawWrap = computeFacingYaw(
    { x: 0, z: 0 },
    { x: -0.2, z: -2 },
    { x: 0.2, z: -2 },
    { camBlend: 0.5 }
  );
  assert.ok(Math.abs(Math.abs(yawWrap) - Math.PI) < 0.05, 'shortest-arc blend across +/- PI should stay near PI');
});

test('selectIdleClip prefers standing idle clips and rejects battle/crawl/sleep clips', () => {
  assert.equal(selectIdleClip([{ name: 'Impactrueno' }], ['idle', 'stand']), null);
  assert.equal(selectIdleClip([{ name: 'sleep_loop' }, { name: 'crawl' }], ['idle']), null);
  const picked = selectIdleClip(
    [{ name: 'attack_01' }, { name: 'walk' }, { name: 'happy_idle' }],
    ['idle', 'stand']
  );
  assert.equal(picked?.name, 'happy_idle');
});

test('calibrated forwardYaw and Pikachu uprightPitchCorrection are configured cleanly', () => {
  const elsa = PRINCESSES.find((p) => p.id === 'elsa');
  const kitten = ANIMALS.find((a) => a.id === 'kitten');
  const pikachu = POKEMON_CUTE_MANIFEST.find((p) => p.dex === 25);
  assert.equal(elsa.forwardYaw, Math.PI);
  assert.equal(kitten.forwardYaw, -Math.PI / 2);
  assert.ok(Array.isArray(pikachu.preferredClips) && pikachu.preferredClips.includes('idle'));
  assert.ok(typeof pikachu.uprightPitchCorrection === 'number' && pikachu.uprightPitchCorrection < -0.9);
  for (const offId of ['cali', 'barkingburg', 'monkey', 'turbot']) {
    const entry = PAW_PATROL.find((p) => p.id === offId);
    assert.equal(entry.forwardYaw, -Math.PI / 2, `${offId} must face +Z after forwardYaw`);
  }
});

test('DRESS_ACCENTS includes original swatch and saveSystem validates it cleanly', () => {
  const orig = DRESS_ACCENTS.find((d) => d.id === 'original');
  assert.ok(orig, 'DRESS_ACCENTS must include original');
  assert.equal(orig.isOriginal, true);
  assert.ok(DRESS_ACCENTS.some((d) => d.id === 'rose'));
  assert.ok(DRESS_ACCENTS.some((d) => d.id === 'lavender'));

  const save = createDefaultSave();
  setDressAccent(save, 'tiana', 'lavender');
  assert.equal(getOutfitForPrincess(save, 'tiana').dressAccent, 'lavender');
  setDressAccent(save, 'tiana', 'original');
  assert.equal(getOutfitForPrincess(save, 'tiana').dressAccent, 'original');
  setDressAccent(save, 'tiana', 'not_a_color');
  assert.equal(getOutfitForPrincess(save, 'tiana').dressAccent, 'original');
  const clean = sanitizeSave({ outfits: { sofia: { dressAccent: 'bogus', accessories: ['bow'] } } });
  assert.equal(clean.outfits.sofia.dressAccent, 'original');
  assert.deepEqual(clean.outfits.sofia.accessories, ['bow']);
});

test('isDressMaterialName includes dress keywords and strictly excludes skin/hair/face/metal/shoes/wings', () => {
  for (const inc of ['ballgown_skirt', 'princess_dress', 'bodice_mat', 'satin_robe', 'leaf_tunic', 'petal_apron']) {
    assert.equal(isDressMaterialName(inc), true, `expected dress match for ${inc}`);
  }
  for (const exc of [
    'face_skin',
    'head_mesh',
    'eye_lash',
    'brow_left',
    'lip_gloss',
    'hair_braid',
    'golden_crown',
    'tiara_gem',
    'silver_shoe',
    'leather_boot',
    'fairy_wing',
    'white_glove',
    'Sofia_Rig_Amulet1',
  ]) {
    assert.equal(isDressMaterialName(exc), false, `expected exclusion for ${exc}`);
  }
  assert.equal(isDressMaterialName('material_5'), null);
  assert.equal(isDressMaterialName('texture001.png'), null);
});

test('findAttachmentBone and computeAccessoryInverseScale handle varied GLB rigs and cm/mm scales', () => {
  const makeFakeRoot = (names) => ({
    traverse(fn) {
      names.forEach((name) => fn({ isBone: true, name }));
    },
  });

  const sofiaRoot = makeFakeRoot([
    'Sofia_Rig:head1_neck_029_38',
    'Sofia_Rig:head1_head_030_39',
    'Sofia_Rig:spine1_hiResSpine1_04_13',
    'Sofia_Rig:spine1_hiResSpine3_026_35',
    'Sofia_Rig:rightArm1_HiResHand_062',
    'Sofia_Rig:rightArm1_HiResHandThumb1_063',
  ]);
  assert.equal(findAttachmentBone(sofiaRoot, 'head')?.name, 'Sofia_Rig:head1_head_030_39');
  assert.equal(findAttachmentBone(sofiaRoot, 'chest')?.name, 'Sofia_Rig:spine1_hiResSpine3_026_35');
  assert.equal(findAttachmentBone(sofiaRoot, 'hand')?.name, 'Sofia_Rig:rightArm1_HiResHand_062');

  const bipRoot = makeFakeRoot([
    'Bip001_Head_027_32',
    'Bip001_Spine1_012_17',
    'Bip001_Spine2_013_18',
    'Bip001_L_Hand_062_69',
  ]);
  assert.equal(findAttachmentBone(bipRoot, 'head')?.name, 'Bip001_Head_027_32');
  assert.equal(findAttachmentBone(bipRoot, 'chest')?.name, 'Bip001_Spine2_013_18');
  assert.equal(findAttachmentBone(bipRoot, 'hand')?.name, 'Bip001_L_Hand_062_69');

  const invCm = computeAccessoryInverseScale(1, { x: 0.01, y: 0.01, z: 0.01 });
  assert.ok(Math.abs(invCm.x - 100) < 1e-4 && Math.abs(invCm.scalar - 100) < 1e-4);

  const invHuge = computeAccessoryInverseScale(0.5, { x: 100, y: 100, z: 100 });
  assert.ok(Math.abs(invHuge.x - 0.005) < 1e-6);

  const invZeroSafe = computeAccessoryInverseScale(1, { x: 0, y: 0, z: 0 });
  assert.ok(Number.isFinite(invZeroSafe.x) && invZeroSafe.x > 0);
});

test('kitchen pendingTeaTreat transfer validates against KITCHEN_TREATS', () => {
  const s = createDefaultSave(4000);
  assert.equal(s.kitchen.pendingTeaTreat, null);

  assert.equal(setPendingTeaTreat(s, 'berry_cupcake'), 'berry_cupcake');
  assert.equal(sanitizeSave(s).kitchen.pendingTeaTreat, 'berry_cupcake');

  // Invalid treat ID must be dropped cleanly
  assert.equal(setPendingTeaTreat(s, 'poison_apple'), null);
  assert.equal(sanitizeSave({ ...s, kitchen: { ...s.kitchen, pendingTeaTreat: 'not_real' } }).kitchen.pendingTeaTreat, null);
});

test('portrait cache keys and strict_lazy animal policy are enforced', () => {
  assert.equal(PORTRAIT_CACHE_PREFIX, 'ph_portrait_v1:');
  assert.equal(PORTRAIT_SIZE, 128);
  assert.equal(getPortraitCacheKey({ kind: 'princess', id: 'elsa' }), 'princess:elsa:v1');
  assert.equal(getPortraitCacheKey({ kind: 'pokemon', id: '025' }), 'pokemon:25:v1');
  assert.equal(getPortraitCacheKey({ kind: 'animal', id: 'kitten' }), 'animal:kitten:v1');
  assert.equal(isStrictLazyAnimal({ kind: 'animal', id: 'bunny' }), true);
  assert.equal(isStrictLazyAnimal({ kind: 'animal', id: 'puppy' }), false);
  assert.equal(isStrictLazyAnimal({ kind: 'animal', id: 'kitten' }), false);
  assert.equal(isStrictLazyAnimal({ kind: 'pokemon', id: '25' }), false);
});

test('greenhouse, petPatio, and artRoom save slices sanitize strictly', () => {
  const s = createDefaultSave(5000);
  assert.equal(s.greenhouse.pots.length, 4);
  assert.equal(GREENHOUSE_SEEDS.length, 5);
  assert.equal(PET_PATIO_BALL_COLORS.length, 5);
  assert.equal(MAX_ART_GALLERY_SLOTS, 3);

  const dirty = sanitizeSave({
    greenhouse: {
      harvestCount: -3,
      pots: [
        { seedId: 'rose', stage: 99, harvestCount: 2 },
        { seedId: 'bogus_weed', stage: 2, harvestCount: -1 },
        { seedId: 'tulip', stage: -4, harvestCount: 1 },
        null,
      ],
    },
    petPatio: {
      visitingFriend: { kind: 'pokemon', id: '183' }, // blocked Marill -> falls back to Eevee 133
      ballColor: '#123456',
      treatCount: -7,
    },
  });
  assert.equal(dirty.greenhouse.harvestCount, 0);
  assert.deepEqual(dirty.greenhouse.pots[0], { seedId: 'rose', stage: 3, harvestCount: 2 });
  assert.deepEqual(dirty.greenhouse.pots[1], { seedId: null, stage: 0, harvestCount: 0 });
  assert.deepEqual(dirty.greenhouse.pots[2], { seedId: 'tulip', stage: 0, harvestCount: 1 });
  assert.deepEqual(dirty.greenhouse.pots[3], { seedId: null, stage: 0, harvestCount: 0 });
  assert.deepEqual(dirty.petPatio.visitingFriend, { kind: 'pokemon', id: '133' });
  assert.equal(dirty.petPatio.ballColor, '#ff9ec4');
  assert.equal(dirty.petPatio.treatCount, 0);

  // Art Room gallery caps at 3 slots, enforces data:image/ prefix, and caps length
  const tinyPng = 'data:image/png;base64,iVBORw0KGgo=';
  saveArtToGallery(s, 'javascript:alert(1)', 1);
  saveArtToGallery(s, 'data:image/png;base64,' + 'A'.repeat(MAX_ART_THUMBNAIL_LEN + 10), 2);
  assert.equal(s.artRoom.gallery.length, 0);

  saveArtToGallery(s, tinyPng, 10);
  saveArtToGallery(s, tinyPng, 20);
  saveArtToGallery(s, tinyPng, 30);
  saveArtToGallery(s, tinyPng, 40);
  assert.equal(s.artRoom.gallery.length, 3);
  assert.equal(s.artRoom.gallery[0].savedAt, 40);
});

test('service worker is at princess-house-shell-v7 and precaches all new room & portrait modules', () => {
  const sw = fs.readFileSync(path.join(APP_ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /SHELL_CACHE\s*=\s*'princess-house-shell-v7'/);
  for (const mod of [
    './js/core/portraits.js',
    './js/rooms/greenhouseRoom.js',
    './js/rooms/petPatioRoom.js',
    './js/rooms/artRoom.js',
  ]) {
    assert.ok(sw.includes(mod), `sw.js must precache ${mod}`);
  }
});

test('room-specific princess selection isolates changes per room across all 8 rooms', () => {
  const s = createDefaultSave(6000);
  assert.equal(PRINCESS_ROOM_IDS.length, 8);
  for (const rid of PRINCESS_ROOM_IDS) {
    assert.equal(getPrincessForRoom(s, rid), DEFAULT_ROOM_PRINCESSES[rid]);
  }

  setPrincessForRoom(s, 'kitchen', 'elsa');
  setPrincessForRoom(s, 'art_room', 'aurora');
  const clean = sanitizeSave(s);
  assert.equal(getPrincessForRoom(clean, 'kitchen'), 'elsa');
  assert.equal(getPrincessForRoom(clean, 'art_room'), 'aurora');
  assert.equal(getPrincessForRoom(clean, 'bedroom'), DEFAULT_ROOM_PRINCESSES.bedroom);
  assert.equal(getPrincessForRoom(clean, 'greenhouse'), DEFAULT_ROOM_PRINCESSES.greenhouse);
  assert.equal(getPrincessForRoom(clean, 'living'), DEFAULT_ROOM_PRINCESSES.living);
  assert.equal(getPrincessForRoom(clean, 'pet_patio'), DEFAULT_ROOM_PRINCESSES.pet_patio);
  assert.equal(getPrincessForRoom(clean, 'classroom'), DEFAULT_ROOM_PRINCESSES.classroom);
  assert.equal(getPrincessForRoom(clean, 'dining'), DEFAULT_ROOM_PRINCESSES.dining);

  // Invalid princess ID safely falls back to activePrincess
  const dirty = sanitizeSave({ activePrincess: 'tiana', roomPrincesses: { kitchen: 'not_a_princess' } });
  assert.equal(getPrincessForRoom(dirty, 'kitchen'), 'tiana');
});

test('parent menu is removed, top-right sound button exists, and overview has no haze fog', () => {
  const html = fs.readFileSync(path.join(APP_ROOT, 'index.html'), 'utf8');
  assert.equal(html.includes('btn-parent-gate'), false, 'parent gate button must be removed');
  assert.equal(html.includes('parent-modal'), false, 'parent modal must be removed');
  assert.equal(html.includes('btn-sound-toggle'), true, 'top-right sound toggle button must exist');

  const appSrc = fs.readFileSync(path.join(APP_ROOT, 'js/app.js'), 'utf8');
  assert.equal(appSrc.includes('parent-modal'), false, 'app.js must not reference parent-modal');
  assert.equal(appSrc.includes('btn-parent-gate'), false, 'app.js must not reference btn-parent-gate');
  assert.equal(appSrc.includes('btn-hud-mute'), false, 'app.js must not reference btn-hud-mute');

  const lighting = fs.readFileSync(path.join(APP_ROOT, 'js/scene/lighting.js'), 'utf8');
  assert.match(lighting, /scene\.fog\s*=\s*null/);
  assert.match(lighting, /SphereGeometry\(180,/);
});

test('ActorAnimator supports non-T-pose auto-rigging, princess idle repertoire, and cute animal idle repertoire', () => {
  const animSrc = fs.readFileSync(path.join(APP_ROOT, 'js/scene/animator.js'), 'utf8');
  for (const token of [
    'clipAnimatedNames',
    '_autoMapUnnamedSkeleton',
    '_applyNaturalArmsAndGestures',
    '_applyUpperBodyWarmth',
    '_aimBoneToward',
    'leftUpperArm',
    'rightUpperArm',
    'forearmBones',
    'headBone',
    'neckBone',
    'spineBone',
    'jawBone',
  ]) {
    assert.ok(animSrc.includes(token), `animator.js must include ${token}`);
  }

  const pIds = new Set(PRINCESS_IDLE_ACTIONS.map((a) => a.id));
  for (const req of ['look_around', 'smile', 'laugh', 'hair_twirl', 'wave', 'point', 'hip_rest', 'curtsy_bow']) {
    assert.ok(pIds.has(req), `PRINCESS_IDLE_ACTIONS missing ${req}`);
  }
  const aIds = new Set(ANIMAL_IDLE_ACTIONS.map((a) => a.id));
  for (const req of ['stretch', 'meow', 'dig', 'sniff', 'groom', 'tail_chase', 'head_tilt', 'happy_hop']) {
    assert.ok(aIds.has(req), `ANIMAL_IDLE_ACTIONS missing ${req}`);
  }
});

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
  MIN_KITCHEN_INGREDIENTS,
  KITCHEN_TREATS,
  SWEET_EASTER_EGG_DEX_SET,
  pickTreatFromIngredients,
  CLASSROOM_COLOR_GROUPS,
  CLASSROOM_PUZZLE_POOLS,
  TV_CHANNELS,
  isSafeTvActorRef,
} from './core/assetManifest.js';
import {
  DANCE_STYLES,
  CHARACTER_PERSONALITIES,
  getCharacterPersonality,
  getDanceStyleForPersonality,
  computeBallroomDanceStep,
} from './core/personalities.js';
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
import { KitchenRoomController, makeIngredientPictureTexture } from './rooms/kitchenRoom.js';
import { DiningRoomController } from './rooms/diningRoom.js';
import { ArtRoomController, ART_SWATCHES, ART_BRUSHES } from './rooms/artRoom.js';
import { BedroomRoomController } from './rooms/bedroomRoom.js';
import { LivingRoomController } from './rooms/livingRoom.js';
import { ClassroomRoomController } from './rooms/classroomRoom.js';
import { GreenhouseRoomController } from './rooms/greenhouseRoom.js';
import { PetPatioRoomController } from './rooms/petPatioRoom.js';
import { BallroomRoomController, BALLROOM_MIN_ACTIVE, BALLROOM_MAX_ACTIVE } from './rooms/ballroomRoom.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('manifest counts match exact Princess House spec', () => {
  assert.equal(PRINCESSES.length, 15, 'must have exactly 15 princesses');
  assert.equal(ANIMALS.length, 8, 'must have exactly 8 cute animals');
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

test('room registry exposes all 9 active playable dollhouse rooms', () => {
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
    'ballroom',
  ];
  for (const id of expectedRooms) {
    assert.equal(reg.getRoom(id)?.status, 'active', `${id} must have status active`);
    assert.equal(reg.isPlayable(id), true, `${id} must be playable`);
  }
  assert.equal(reg.getRoom('overview')?.status, 'active');
  assert.ok(Array.isArray(reg.getRoom('art_room')?.easelCamera?.pos), 'art_room must define easelCamera');
});

test('Kitchen ingredients, treats, strict recipe mapping, and sweet Easter egg set', () => {
  assert.equal(KITCHEN_INGREDIENTS.length, 7, 'must have 7 kitchen ingredients');
  assert.equal(MIN_KITCHEN_INGREDIENTS, 3, 'must require at least 3 ingredients');
  assert.equal(KITCHEN_TREATS.length, 7, 'must have 7 kitchen treats including chocolate_cake');
  assert.deepEqual(
    Array.from(SWEET_EASTER_EGG_DEX_SET).sort((a, b) => a - b),
    [133, 684, 869, 926]
  );
  for (const dex of SWEET_EASTER_EGG_DEX_SET) {
    assert.equal(POKEMON_CUTE_MANIFEST.some((p) => p.dex === dex), true, `sweet egg dex ${dex} must be in cute manifest`);
  }
  // Positive recipe checks
  assert.equal(pickTreatFromIngredients(['chocolate_chips', 'cream', 'sprinkles']).id, 'chocolate_cake');
  assert.equal(pickTreatFromIngredients(['berries', 'cream', 'sprinkles']).id, 'strawberry_shortcake');
  assert.equal(pickTreatFromIngredients(['berries', 'sprinkles', 'teacup']).id, 'berry_cupcake');
  assert.equal(pickTreatFromIngredients(['honey', 'cream', 'teacup']).id, 'honey_pancake');
  assert.equal(pickTreatFromIngredients(['rainbow_frosting', 'sprinkles', 'teacup']).id, 'frosted_donut');
  assert.equal(pickTreatFromIngredients(['rainbow_frosting', 'cream', 'teacup']).id, 'macaron_tower');
  assert.equal(pickTreatFromIngredients(['chocolate_chips', 'honey', 'sprinkles']).id, 'star_cookie');
  // Strict negative checks: chocolate_cake requires chocolate_chips; shortcake requires berries+cream
  assert.notEqual(pickTreatFromIngredients(['berries', 'cream', 'honey']).id, 'chocolate_cake');
  assert.notEqual(pickTreatFromIngredients(['rainbow_frosting', 'sprinkles', 'cream']).id, 'strawberry_shortcake');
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

test('service worker is at princess-house-shell-v17 and precaches all new room & personality modules', () => {
  const sw = fs.readFileSync(path.join(APP_ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /SHELL_CACHE\s*=\s*'princess-house-shell-v17'/);
  assert.equal(sw.includes("fetch(req, { cache: 'no-store' })"), true);
  assert.equal(sw.includes('ignoreSearch: true'), true);
  for (const mod of [
    './js/core/portraits.js',
    './js/core/personalities.js',
    './js/rooms/greenhouseRoom.js',
    './js/rooms/petPatioRoom.js',
    './js/rooms/artRoom.js',
    './js/rooms/ballroomRoom.js',
  ]) {
    assert.ok(sw.includes(mod), `sw.js must precache ${mod}`);
  }
});

test('room-specific princess selection isolates changes across 7 rooms and keeps legacy dining save', () => {
  const s = createDefaultSave(6000);
  assert.equal(PRINCESS_ROOM_IDS.length, 7);
  assert.equal(PRINCESS_ROOM_IDS.includes('dining'), false);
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

  // Backward compat: legacy save containing roomPrincesses.dining stays preserved
  const legacy = sanitizeSave({ roomPrincesses: { dining: 'anna', kitchen: 'tiana' } });
  assert.equal(legacy.roomPrincesses.dining, 'anna');
  assert.equal(getPrincessForRoom(legacy, 'kitchen'), 'tiana');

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

function createMockTHREE() {
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    set(x, y, z) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
    setScalar(s) {
      this.x = s;
      this.y = s;
      this.z = s;
      return this;
    }
    copy(v) {
      this.x = v.x;
      this.y = v.y;
      this.z = v.z;
      return this;
    }
    clone() {
      return new Vec3(this.x, this.y, this.z);
    }
    multiplyScalar(s) {
      this.x *= s;
      this.y *= s;
      this.z *= s;
      return this;
    }
  }
  class Color {
    constructor(v = '#ffffff') {
      this.value = v;
    }
    set(v) {
      this.value = v;
      return this;
    }
    getHSL(target = {}) {
      target.h = 0;
      target.s = 0;
      target.l = 0.5;
      return target;
    }
    setHSL() { return this; }
  }
  class Obj3D {
    constructor() {
      this.children = [];
      this.parent = null;
      this.position = new Vec3();
      this.rotation = new Vec3();
      this.scale = new Vec3(1, 1, 1);
      this.userData = {};
      this.visible = true;
      this.name = '';
    }
    add(...items) {
      items.forEach((c) => {
        if (!c) return;
        c.parent = this;
        this.children.push(c);
      });
      return this;
    }
    remove(c) {
      const idx = this.children.indexOf(c);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        c.parent = null;
      }
      return this;
    }
    traverse(fn) {
      fn(this);
      this.children.forEach((c) => c.traverse?.(fn));
    }
    updateMatrixWorld() {}
    localToWorld(v) {
      return v;
    }
    worldToLocal(v) {
      return v;
    }
    getWorldScale(v) {
      return v ? v.set(this.scale.x, this.scale.y, this.scale.z) : new Vec3(this.scale.x, this.scale.y, this.scale.z);
    }
  }
  class Group extends Obj3D {}
  class Scene extends Obj3D {}
  class Mesh extends Obj3D {
    constructor(geometry, material) {
      super();
      this.isMesh = true;
      this.geometry = geometry;
      this.material = material;
    }
  }
  class Disposable {
    constructor(opts = {}) {
      Object.assign(this, opts);
      this.disposed = false;
      this.color = new Color(opts.color || '#ffffff');
    }
    dispose() {
      this.disposed = true;
    }
  }
  class PerspectiveCamera extends Obj3D {
    constructor(fov, aspect, near, far) {
      super();
      this.fov = fov;
      this.aspect = aspect;
      this.near = near;
      this.far = far;
    }
    lookAt() {}
  }
  class WebGLRenderTarget {
    constructor(w, h) {
      this.width = w;
      this.height = h;
      this.texture = new Disposable();
      this.disposed = false;
    }
    dispose() {
      this.disposed = true;
      this.texture.dispose();
    }
  }
  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) {
      this.x = x;
      this.y = y;
      this.z = z;
      this.w = w;
    }
    copy(q) {
      this.x = q.x;
      this.y = q.y;
      this.z = q.z;
      this.w = q.w;
      return this;
    }
    clone() {
      return new Quaternion(this.x, this.y, this.z, this.w);
    }
    setFromEuler() { return this; }
    setFromUnitVectors() { return this; }
    multiply() { return this; }
    premultiply() { return this; }
    invert() { return this; }
    identity() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; return this; }
  }
  class Euler {
    constructor(x = 0, y = 0, z = 0, order = 'XYZ') {
      this.x = x;
      this.y = y;
      this.z = z;
      this.order = order;
    }
    set(x, y, z, order = this.order) {
      this.x = x;
      this.y = y;
      this.z = z;
      this.order = order;
      return this;
    }
  }
  class Light extends Obj3D {}
  return {
    Scene,
    Group,
    Mesh,
    Vector3: Vec3,
    Quaternion,
    Euler,
    Color,
    PerspectiveCamera,
    WebGLRenderTarget,
    HemisphereLight: Light,
    DirectionalLight: Light,
    BoxGeometry: class extends Disposable {},
    CylinderGeometry: class extends Disposable {},
    SphereGeometry: class extends Disposable {},
    TorusGeometry: class extends Disposable {},
    CircleGeometry: class extends Disposable {},
    ConeGeometry: class extends Disposable {},
    PlaneGeometry: class extends Disposable {},
    RingGeometry: class extends Disposable {},
    OctahedronGeometry: class extends Disposable {},
    IcosahedronGeometry: class extends Disposable {},
    LatheGeometry: class extends Disposable {},
    MeshBasicMaterial: class extends Disposable {},
    MeshStandardMaterial: class extends Disposable {},
    CanvasTexture: class extends Disposable {},
    DoubleSide: 2,
    LinearFilter: 1006,
    RGBAFormat: 1023,
    SRGBColorSpace: 'srgb',
  };
}

function makeRoomTestDeps() {
  const THREE = createMockTHREE();
  const scene = new THREE.Scene();
  let save = createDefaultSave(7000);
  const loveEvents = [];
  const soundCalls = [];
  const anchors = {
    kitchenPrincess: new THREE.Vector3(1.88, 0, 0.2),
    kitchenBuddy: new THREE.Vector3(3.45, 0, 0.3),
    kitchenBowl: new THREE.Vector3(2.96, 0.86, 0.12),
    kitchenTreatSpot: new THREE.Vector3(2.96, 0.86, 0.68),
    diningTableCenter: new THREE.Vector3(-2.6, 0.89, 0.34),
    teaSeats: [
      { index: 0, worldPos: new THREE.Vector3(-3.65, 0, 0.4), platePos: new THREE.Vector3(-3.15, 0.89, 0.28), facingYaw: 0 },
      { index: 1, worldPos: new THREE.Vector3(-1.55, 0, 0.4), platePos: new THREE.Vector3(-2.05, 0.89, 0.28), facingYaw: 0 },
      { index: 2, worldPos: new THREE.Vector3(-3.2, 0, -0.82), platePos: new THREE.Vector3(-2.95, 0.89, -0.25), facingYaw: 0 },
      { index: 3, worldPos: new THREE.Vector3(-2.0, 0, -0.82), platePos: new THREE.Vector3(-2.25, 0.89, -0.25), facingYaw: 0 },
    ],
    artRoomEasel: new THREE.Vector3(-8.0, 3.9, -0.416),
    artRoomPrincess: new THREE.Vector3(-8.9, 2.66, 0.6),
    artRoomBuddy: new THREE.Vector3(-7.0, 2.66, 0.6),
    artRoomGalleryFrames: [
      { position: new THREE.Vector3(-9.55, 4.22, -1.62), material: new THREE.MeshBasicMaterial() },
      { position: new THREE.Vector3(-6.45, 4.22, -1.62), material: new THREE.MeshBasicMaterial() },
      { position: new THREE.Vector3(-6.45, 3.32, -1.62), material: new THREE.MeshBasicMaterial() },
    ],
    bedroomPrincess: new THREE.Vector3(-2.55, 2.66, 0.45),
    bedroomBuddy: new THREE.Vector3(-1.45, 2.66, 0.78),
    livingPrincess: new THREE.Vector3(-2.0, 5.54, 0.38),
    livingBuddy: new THREE.Vector3(1.86, 5.5, 0.32),
    livingSofaCenter: new THREE.Vector3(-1.92, 5.26, 0.22),
    tvScreenMesh: new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial()),
    classroomPrincess: new THREE.Vector3(4.02, 2.66, 0.35),
    greenhousePrincess: new THREE.Vector3(-9.55, 0.16, 0.62),
    greenhouseBuddy: new THREE.Vector3(-6.48, 0.16, 0.72),
    greenhousePots: [
      new THREE.Vector3(-9.35, 0.84, -0.95),
      new THREE.Vector3(-8.45, 0.84, -0.95),
      new THREE.Vector3(-7.55, 0.84, -0.95),
      new THREE.Vector3(-6.65, 0.84, -0.95),
    ],
    greenhouseCan: new THREE.Vector3(-8.0, 0.2, 0.72),
    petPatioPrincess: new THREE.Vector3(6.65, 0.16, 0.22),
    petPatioBuddy: new THREE.Vector3(7.75, 0.16, 0.42),
    petPatioVisitor: new THREE.Vector3(8.85, 0.16, 0.28),
    petPatioBed: new THREE.Vector3(9.43, 0.22, -0.58),
    petPatioBowl: new THREE.Vector3(6.7, 0.3, -0.78),
    petPatioBall: new THREE.Vector3(7.85, 0.34, 1.05),
  };
  const sound = new Proxy({}, { get: (_, prop) => () => soundCalls.push(String(prop)) });
  const particles = { burst: () => {} };
  const deps = {
    scene,
    THREE,
    loader: { loadCharacter: async () => ({ group: new THREE.Group(), kind: 'pokemon', animations: [] }) },
    anchors,
    particles,
    sound,
    getSave: () => save,
    persist: () => {
      save = sanitizeSave(save);
      return save;
    },
    onLove: (charKey, amount) => {
      loveEvents.push({ charKey, amount });
      addLove(save, charKey, amount);
      save = sanitizeSave(save);
    },
  };
  return { THREE, deps, getSave: () => save, loveEvents, soundCalls };
}

test('Kitchen 3D props expose visible hit colliders, actions, and reaction-only character taps', () => {
  const { deps } = makeRoomTestDeps();
  const kitchen = new KitchenRoomController(deps);
  const items = kitchen.getInteractiveObjects();

  // All 7 ingredient jars have visible colliders with kitchen_add_ingredient
  const jarCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'kitchen_add_ingredient');
  assert.equal(jarCols.length, 7);
  const jarIds = new Set(jarCols.map((o) => o.userData.ingredientId));
  for (const ing of KITCHEN_INGREDIENTS) {
    assert.ok(jarIds.has(ing.id), `missing 3D jar collider for ${ing.id}`);
  }
  jarCols.forEach((c) => assert.equal(c.visible, true));

  // Bowl and buddy tasting plate have visible hit colliders; cake dome tray is only active once baked so it never blocks jars behind it
  const bowlCol = items.find((o) => o.userData?.isHitCollider && o.userData?.action === 'kitchen_bake');
  const plateCol = items.find((o) => o.userData?.isHitCollider && o.userData?.action === 'kitchen_serve_treat');
  assert.equal(bowlCol?.visible, true);
  assert.equal(plateCol?.visible, true);
  assert.equal(items.some((o) => o.userData?.action === 'kitchen_tea_transfer'), false);

  // Enforce strict 3-ingredient minimum + flying ingredient launch
  assert.equal(typeof makeIngredientPictureTexture, 'function');
  assert.equal(kitchen.bakeTreat(), null, 'bakeTreat must be blocked with 0 ingredients');
  assert.equal(kitchen.addIngredient('berries'), true);
  assert.equal(kitchen.bakeTreat(), null, 'bakeTreat must be blocked with 1 ingredient');
  assert.equal(kitchen.addIngredient('cream'), true);
  assert.equal(kitchen.bakeTreat(), null, 'bakeTreat must be blocked with 2 ingredients');
  assert.equal(kitchen.flyingIngredients.length, 2, 'clicked jars must launch flying ingredient meshes');
  assert.equal(kitchen.addIngredient('sprinkles'), true);
  assert.equal(kitchen.canBake(), true);
  const treat = kitchen.bakeTreat();
  assert.equal(treat.id, 'strawberry_shortcake');
  assert.ok(kitchen.treatMesh, 'baked treat mesh must mount on cakeDomeTray');
  assert.equal(kitchen.treatMesh.userData.action, 'kitchen_tea_transfer');
  const bakedItems = kitchen.getInteractiveObjects();
  const trayCol = bakedItems.find((o) => o.userData?.isHitCollider && o.userData?.action === 'kitchen_tea_transfer');
  assert.equal(trayCol?.visible, true);

  // Chocolate cake strictly bakes with chocolate_chips among 3 ingredients
  kitchen.transferToTeaParty();
  kitchen.addIngredient('chocolate_chips');
  kitchen.addIngredient('cream');
  kitchen.addIngredient('sprinkles');
  assert.equal(kitchen.bakeTreat().id, 'chocolate_cake');

  // Dispose cleans up shared pools cleanly
  const geoCount = kitchen._sharedGeos.length;
  assert.ok(geoCount > 0);
  kitchen.dispose();
  assert.equal(kitchen._sharedGeos.length, 0);
  assert.equal(kitchen._sharedMats.length, 0);
});

test('Dining 3D props expose visible hit colliders and complete Kitchen -> Dining treat transfer', () => {
  const { deps, getSave } = makeRoomTestDeps();
  const kitchen = new KitchenRoomController(deps);
  const dining = new DiningRoomController(deps);

  const items = dining.getInteractiveObjects();
  const foodCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'dining_serve_item');
  assert.equal(foodCols.length, 5);
  const foodIds = new Set(foodCols.map((o) => o.userData.itemId));
  for (const item of TEA_PARTY_ITEMS) {
    assert.ok(foodIds.has(item.id), `missing 3D dining prop collider for ${item.id}`);
  }
  foodCols.forEach((c) => assert.equal(c.visible, true));

  const platterCol = items.find((o) => o.userData?.isHitCollider && o.userData?.action === 'dining_serve_kitchen_treat');
  assert.equal(platterCol?.visible, true);

  const placardCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'dining_swap_seat');
  assert.equal(placardCols.length, 4);
  assert.deepEqual(placardCols.map((c) => c.userData.seatIndex).sort((a, b) => a - b), [0, 1, 2, 3]);
  placardCols.forEach((c) => assert.equal(c.visible, true));

  // End-to-end Kitchen -> Dining protected treat transfer (requires 3 ingredients)
  kitchen.addIngredient('honey');
  kitchen.addIngredient('cream');
  kitchen.addIngredient('teacup');
  const baked = kitchen.bakeTreat();
  assert.equal(baked.id, 'honey_pancake');
  const moved = kitchen.transferToTeaParty();
  assert.equal(moved?.id, 'honey_pancake');
  assert.equal(getSave().kitchen.pendingTeaTreat, 'honey_pancake');

  const presented = dining.presentPendingTeaTreat();
  assert.equal(presented?.id, 'honey_pancake');
  assert.equal(getSave().kitchen.pendingTeaTreat, null);
  assert.ok(dining.centerTreatMesh, 'Dining centerpiece treat must appear after transfer');

  // Platter cycles KITCHEN_TREATS directly
  const platterTreat = dining.serveKitchenTreat();
  assert.ok(platterTreat && KITCHEN_TREATS.some((t) => t.id === platterTreat.id));

  // Dispose clears shared pools cleanly
  dining.dispose();
  kitchen.dispose();
  assert.equal(dining._sharedGeos.length, 0);
  assert.equal(dining._sharedMats.length, 0);
});

test('app.js removes redundant Dining princess switch & 2D Kitchen/Dining action buttons', () => {
  const appSrc = fs.readFileSync(path.join(APP_ROOT, 'js/app.js'), 'utf8');
  assert.equal(appSrc.includes("_createPrincessSwitchButton('dining')"), false);
  const setRoomPrincessMatch = appSrc.match(/_setRoomPrincess\([^)]*\)\s*\{([\s\S]*?)\n  \}/);
  assert.ok(setRoomPrincessMatch, '_setRoomPrincess method must exist');
  assert.equal(setRoomPrincessMatch[1].includes("roomId === 'dining'"), false);
  assert.equal(appSrc.includes("action === 'kitchen_add_ingredient'"), true);
  assert.equal(appSrc.includes("action === 'kitchen_bake'"), true);
  assert.equal(appSrc.includes("action === 'kitchen_tea_transfer'"), true);
  assert.equal(appSrc.includes("action === 'kitchen_serve_treat'"), true);
  assert.equal(appSrc.includes("action === 'dining_swap_seat'"), true);
  assert.equal(appSrc.includes("action === 'dining_serve_item'"), true);
  assert.equal(appSrc.includes("action === 'dining_serve_kitchen_treat'"), true);
  assert.equal(appSrc.includes("this._createPrincessSwitchButton('kitchen')"), true);
});

test('Art Room 3D props expose visible colliders, isolate easel drag surface, and dispose cleanly', () => {
  const { deps } = makeRoomTestDeps();
  const art = new ArtRoomController(deps);

  const nonEasel = art.getNonEaselInteractiveObjects();
  const all = art.getInteractiveObjects();
  const easel = art.getEaselObject();
  assert.ok(easel, 'Art Room must expose easelMesh');
  assert.equal(easel.userData.action, 'art_paint_canvas');
  assert.equal(nonEasel.includes(easel), false, 'easelMesh must be excluded from getNonEaselInteractiveObjects()');
  assert.equal(all.includes(easel), true, 'easelMesh must be included in getInteractiveObjects()');

  const colorCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_select_color');
  assert.equal(colorCols.length, ART_SWATCHES.length);
  colorCols.forEach((c) => assert.equal(c.visible, true));

  const brushCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_select_brush');
  assert.equal(brushCols.length, ART_BRUSHES.length);
  brushCols.forEach((c) => assert.equal(c.visible, true));

  const eraserCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_clear_canvas');
  assert.equal(eraserCols.length, 1);
  assert.equal(eraserCols[0].visible, true);

  const zoomCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_toggle_zoom');
  assert.equal(zoomCols.length, 1);
  assert.equal(zoomCols[0].visible, true);

  const frameCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_hang_gallery');
  assert.equal(frameCols.length, 3);
  assert.deepEqual(frameCols.map((c) => c.userData.slotIndex).sort((a, b) => a - b), [0, 1, 2]);
  frameCols.forEach((c) => assert.equal(c.visible, true));

  const pSwapCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_swap_princess');
  const bSwapCols = nonEasel.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'art_swap_buddy');
  assert.equal(pSwapCols.length, 1);
  assert.equal(bSwapCols.length, 1);
  assert.equal(pSwapCols[0].visible, true);
  assert.equal(bSwapCols[0].visible, true);

  // Verify shared pools dispose cleanly
  assert.ok(art._sharedGeos.length > 0);
  art.dispose();
  assert.equal(art._sharedGeos.length, 0);
  assert.equal(art._sharedMats.length, 0);
});

test('Bedroom 3D props expose visible colliders for swatches, accessories, mirror, and cushion', () => {
  const { deps } = makeRoomTestDeps();
  const bedroom = new BedroomRoomController(deps);
  const items = bedroom.getInteractiveObjects();

  const ribbonCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'bedroom_select_dress_accent');
  assert.equal(ribbonCols.length, DRESS_ACCENTS.length);
  ribbonCols.forEach((c) => assert.equal(c.visible, true));

  const accCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'bedroom_toggle_accessory');
  assert.equal(accCols.length, ACCESSORIES.length);
  accCols.forEach((c) => assert.equal(c.visible, true));

  const mirrorCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'bedroom_swap_princess');
  assert.equal(mirrorCols.length, 1);
  assert.equal(mirrorCols[0].visible, true);

  const cushionCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'bedroom_swap_buddy');
  assert.equal(cushionCols.length, 1);
  assert.equal(cushionCols[0].visible, true);

  // Verify reaction-only character taps do not overlap swap actions
  const swapCharCollisions = items.filter((o) => (o === bedroom.princessRoot || o === bedroom.buddyRoot) && o.userData?.action?.includes('_swap_'));
  assert.equal(swapCharCollisions.length, 0);

  assert.ok(bedroom._sharedGeos.length > 0);
  bedroom.dispose();
  assert.equal(bedroom._sharedGeos.length, 0);
  assert.equal(bedroom._sharedMats.length, 0);
});

test('Living Room 3D props expose visible colliders for channels, applause, swaps, and TV screen', () => {
  const { deps } = makeRoomTestDeps();
  const living = new LivingRoomController(deps);
  const items = living.getInteractiveObjects();

  const channelCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'living_select_channel');
  assert.equal(channelCols.length, TV_CHANNELS.length);
  channelCols.forEach((c) => assert.equal(c.visible, true));

  const applauseCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'living_applause');
  assert.equal(applauseCols.length, 1);
  assert.equal(applauseCols[0].visible, true);

  const frameCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'living_swap_princess');
  assert.equal(frameCols.length, 1);
  assert.equal(frameCols[0].visible, true);

  const buddyCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'living_swap_buddy');
  assert.equal(buddyCols.length, 1);
  assert.equal(buddyCols[0].visible, true);

  assert.equal(living.tvScreenMesh.userData.action, 'living_next_vignette');
  assert.ok(items.includes(living.tvScreenMesh));

  assert.ok(living._sharedGeos.length > 0);
  living.dispose();
  assert.equal(living._sharedGeos.length, 0);
  assert.equal(living._sharedMats.length, 0);
});

test('app.js & index.html remove easel-focus pill & Art/Bedroom/Living dock buttons and wire 3D actions', () => {
  const html = fs.readFileSync(path.join(APP_ROOT, 'index.html'), 'utf8');
  assert.equal(html.includes('btn-easel-focus'), false, '#btn-easel-focus must be removed');
  assert.equal(html.includes('label-easel-focus'), false, '#label-easel-focus must be removed');
  assert.equal(html.includes('./js/app.js?v=19'), true, 'index.html must bump app.js query string to ?v=19');
  assert.equal(html.includes('id="ballroom-pill"'), true, 'index.html must include #ballroom-pill');

  const appSrc = fs.readFileSync(path.join(APP_ROOT, 'js/app.js'), 'utf8');
  assert.equal(appSrc.includes('btn-easel-focus'), false);
  assert.equal(appSrc.includes('icon-easel-focus'), false);
  assert.equal(appSrc.includes('label-easel-focus'), false);
  assert.equal(appSrc.includes('getNonEaselInteractiveObjects'), true);
  assert.equal(appSrc.includes("action === 'art_select_color'"), true);
  assert.equal(appSrc.includes("action === 'art_select_brush'"), true);
  assert.equal(appSrc.includes("action === 'art_clear_canvas'"), true);
  assert.equal(appSrc.includes("action === 'art_hang_gallery'"), true);
  assert.equal(appSrc.includes("action === 'art_toggle_zoom'"), true);
  assert.equal(appSrc.includes("action === 'bedroom_swap_princess'"), true);
  assert.equal(appSrc.includes("action === 'bedroom_swap_buddy'"), true);
  assert.equal(appSrc.includes("action === 'bedroom_toggle_accessory'"), true);
  assert.equal(appSrc.includes("action === 'bedroom_select_dress_accent'"), true);
  assert.equal(appSrc.includes("action === 'living_select_channel'"), true);
  assert.equal(appSrc.includes("action === 'living_next_vignette'"), true);
  assert.equal(appSrc.includes("action === 'living_applause'"), true);
  assert.equal(appSrc.includes("action === 'living_swap_princess'"), true);
  assert.equal(appSrc.includes("action === 'living_swap_buddy'"), true);
  assert.equal(appSrc.includes("_createPrincessSwitchButton('bedroom')"), false);
  assert.equal(appSrc.includes("_createPrincessSwitchButton('living')"), false);
  assert.equal(appSrc.includes("this._createPrincessSwitchButton('art_room')"), true);
  assert.equal(appSrc.includes('ACCESSORIES.forEach'), false);
  assert.equal(appSrc.includes('DRESS_ACCENTS.forEach'), false);
  assert.equal(appSrc.includes('ART_SWATCHES.forEach'), false);
  assert.equal(appSrc.includes('ART_BRUSHES.forEach'), false);
  assert.equal(appSrc.includes('TV_CHANNELS.forEach'), false);
});

test('Classroom 3D props expose visible colliders for mode books, refresh star, answer tiles, and dispose cleanly', async () => {
  const { deps } = makeRoomTestDeps();
  const classroom = new ClassroomRoomController(deps);
  await classroom.setPrincess('sofia', { silent: true });
  await classroom.startPuzzle('find_friend');

  const items = classroom.getInteractiveObjects();
  const modeCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'classroom_select_puzzle');
  assert.equal(modeCols.length, 3);
  assert.deepEqual(
    modeCols.map((c) => c.userData.puzzleType).sort(),
    ['color_match', 'find_friend', 'how_many']
  );
  modeCols.forEach((c) => assert.equal(c.visible, true));

  const starCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'classroom_refresh_puzzle');
  assert.equal(starCols.length, 1);
  assert.equal(starCols[0].visible, true);

  const answerCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'classroom_answer');
  assert.equal(answerCols.length, 3);
  answerCols.forEach((c) => assert.equal(c.visible, true));

  assert.equal(classroom.princessRoot?.userData?.action, 'classroom_react_princess');
  const pSwapCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'classroom_swap_princess');
  assert.equal(pSwapCols.length, 1);
  assert.equal(pSwapCols[0].visible, true);

  // Rebuilding puzzle must NOT dispose shared _hitMat
  await classroom.startPuzzle('how_many');
  assert.equal(classroom._hitMat.disposed, false);
  const answerCols2 = classroom.getInteractiveObjects().filter((o) => o.userData?.isHitCollider && o.userData?.action === 'classroom_answer');
  assert.equal(answerCols2.length, 3);

  assert.ok(classroom._sharedGeos.length > 0);
  classroom.dispose();
  assert.equal(classroom._sharedGeos.length, 0);
  assert.equal(classroom._sharedMats.length, 0);
});

test('Greenhouse 3D props expose visible colliders for seed bins, pots, watering can, mature glow ring, and dispose cleanly', async () => {
  const { deps, getSave } = makeRoomTestDeps();
  const gh = new GreenhouseRoomController(deps);
  await gh.syncFromSave();

  const items = gh.getInteractiveObjects();
  const seedCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'greenhouse_select_seed');
  assert.equal(seedCols.length, GREENHOUSE_SEEDS.length);
  seedCols.forEach((c) => assert.equal(c.visible, true));

  const potCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'greenhouse_interact_pot');
  assert.equal(potCols.length, 4);
  potCols.forEach((c) => assert.equal(c.visible, true));

  const canCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'greenhouse_water_all');
  assert.equal(canCols.length, 1);
  assert.equal(canCols[0].visible, true);

  assert.equal(gh.princessRoot?.userData?.action, 'greenhouse_react_princess');
  assert.equal(gh.buddyRoot?.userData?.action, 'greenhouse_react_buddy');

  // Default save has mature sunflower in pot[2] and empty pot[3]
  assert.equal(gh.bloomRings[2].visible, true, 'default mature sunflower ring must be visible');
  assert.equal(gh.bloomRings[3].visible, false, 'empty pot[3] ring must start hidden');

  // Plant -> Water -> Water -> Mature Bloom ring activates on empty pot[3]!
  gh.selectSeed('rose');
  gh.interactPot(3);
  assert.equal(getSave().greenhouse.pots[3].stage, 1);
  assert.equal(gh.bloomRings[3].visible, false);
  gh.interactPot(3);
  assert.equal(getSave().greenhouse.pots[3].stage, 2);
  gh.interactPot(3);
  assert.equal(getSave().greenhouse.pots[3].stage, 3);
  assert.equal(gh.bloomRings[3].visible, true, 'mature bloom ring must be visible at stage 3');

  // Harvest clears pot & hides ring
  gh.interactPot(3);
  assert.equal(getSave().greenhouse.pots[3].stage, 0);
  assert.equal(gh.bloomRings[3].visible, false);

  assert.ok(gh._sharedGeos.length > 0);
  gh.dispose();
  assert.equal(gh._sharedGeos.length, 0);
  assert.equal(gh._sharedMats.length, 0);
});

test('Pet Patio 3D props expose visible colliders for ball basket, fetch ball, bubbles, brush, rest bed, visitor cushion & reaction-only characters', async () => {
  const { deps, getSave } = makeRoomTestDeps();
  const patio = new PetPatioRoomController(deps);
  await patio.syncFromSave();

  const items = patio.getInteractiveObjects();
  const colorCols = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === 'pet_patio_select_ball_color');
  assert.equal(colorCols.length, PET_PATIO_BALL_COLORS.length);
  colorCols.forEach((c) => assert.equal(c.visible, true));

  const singleActions = [
    'pet_patio_toss_ball',
    'pet_patio_blow_bubbles',
    'pet_patio_brush_friends',
    'pet_patio_rest',
    'pet_patio_swap_buddy',
    'pet_patio_swap_visitor',
  ];
  for (const act of singleActions) {
    const found = items.filter((o) => o.userData?.isHitCollider && o.userData?.action === act);
    assert.equal(found.length, 1, `expected 1 visible collider for ${act}`);
    assert.equal(found[0].visible, true);
  }

  assert.equal(patio.princessRoot?.userData?.action, 'pet_patio_react_princess');
  assert.equal(patio.buddyRoot?.userData?.action, 'pet_patio_react_buddy');
  assert.equal(patio.visitorRoot?.userData?.action, 'pet_patio_react_visitor');

  patio.selectBallColor(PET_PATIO_BALL_COLORS[2]);
  assert.equal(getSave().petPatio.ballColor, PET_PATIO_BALL_COLORS[2]);

  patio.blowBubbles();
  assert.ok(patio.bubbles.length >= 6);
  assert.equal(patio.bubbles[0].userData.action, 'pet_patio_pop_bubble');

  assert.ok(patio._sharedGeos.length > 0);
  patio.dispose();
  assert.equal(patio._sharedGeos.length, 0);
  assert.equal(patio._sharedMats.length, 0);
});

test('Global HUD keeps home/sound/love, removes redundant nav & parent gate, hides empty dock, and wires Prompt 3 actions', () => {
  const html = fs.readFileSync(path.join(APP_ROOT, 'index.html'), 'utf8');
  assert.equal(html.includes('id="btn-home"'), true);
  assert.equal(html.includes('id="btn-sound-toggle"'), true);
  assert.equal(html.includes('love-pill'), true);
  assert.equal(html.includes('id="bottom-dock" class="bottom-dock hidden"'), true);
  assert.equal(html.includes('btn-parent-gate'), false);
  assert.equal(html.includes('parent-modal'), false);

  const css = fs.readFileSync(path.join(APP_ROOT, 'styles.css'), 'utf8');
  assert.match(css, /\.bottom-dock:empty\s*\{[^}]*display:\s*none/);

  const appSrc = fs.readFileSync(path.join(APP_ROOT, 'js/app.js'), 'utf8');
  assert.equal(appSrc.includes('Open ${room.name}'), false, 'redundant overview room nav buttons must be removed');
  assert.equal(appSrc.includes('GREENHOUSE_SEEDS.forEach'), false);
  assert.equal(appSrc.includes('PET_PATIO_BALL_COLORS.forEach'), false);
  for (const act of [
    'classroom_select_puzzle',
    'classroom_refresh_puzzle',
    'classroom_answer',
    'classroom_react_princess',
    'greenhouse_select_seed',
    'greenhouse_water_all',
    'greenhouse_interact_pot',
    'greenhouse_react_princess',
    'greenhouse_react_buddy',
    'pet_patio_pop_bubble',
    'pet_patio_select_ball_color',
    'pet_patio_toss_ball',
    'pet_patio_blow_bubbles',
    'pet_patio_brush_friends',
    'pet_patio_rest',
    'pet_patio_swap_visitor',
    'pet_patio_react_princess',
    'pet_patio_react_buddy',
    'pet_patio_react_visitor',
  ]) {
    assert.equal(appSrc.includes(`action === '${act}'`), true, `app.js must route action ${act}`);
  }
  assert.equal(appSrc.includes("this._createPrincessSwitchButton('classroom')"), true);
  assert.equal(appSrc.includes("this._createPrincessSwitchButton('greenhouse')"), true);
  assert.equal(appSrc.includes("this._createPrincessSwitchButton('pet_patio')"), true);
});

test('Aurora uses aurora_bones_rigged.glb, old GLB is deleted, zero stale refs remain, and portrait cache invalidates', () => {
  const aurora = PRINCESSES.find((p) => p.id === 'aurora');
  assert.ok(aurora, 'Aurora must exist in PRINCESSES');
  assert.equal(aurora.file, 'aurora_bones_rigged.glb');
  assert.equal(aurora.portraitVersion, 2);
  assert.equal(getPortraitCacheKey({ kind: 'princess', id: 'aurora' }), 'princess:aurora:v2');
  assert.equal(getPortraitCacheKey({ kind: 'princess', id: 'elsa' }), 'princess:elsa:v1');

  const repoRoot = path.resolve(APP_ROOT, '../..');
  assert.equal(fs.existsSync(path.join(repoRoot, 'models/princesses/aurora_bones_rigged.glb')), true);
  assert.equal(fs.existsSync(path.join(repoRoot, 'models/princesses/princess_aurora.glb')), false);

  const exts = new Set(['.html', '.css', '.js', '.mjs', '.webmanifest', '.json']);
  function walkCheck(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'vendor') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkCheck(full);
      else if (exts.has(path.extname(entry.name))) {
        const text = fs.readFileSync(full, 'utf8');
        if (full.endsWith('rules.test.mjs')) continue;
        assert.equal(text.includes('princess_aurora.glb'), false, `stale princess_aurora.glb reference in ${full}`);
      }
    }
  }
  walkCheck(APP_ROOT);

  const normalizerSrc = fs.readFileSync(path.join(APP_ROOT, 'js/scene/modelNormalizer.js'), 'utf8');
  assert.equal(normalizerSrc.includes('actorMeta._resolvedBones'), true);
  assert.equal(normalizerSrc.includes('srgb.g - srgb.b'), true);

  const animSrc = fs.readFileSync(path.join(APP_ROOT, 'js/scene/animator.js'), 'utf8');
  assert.equal(animSrc.includes('this.meta._resolvedBones'), true);
  assert.equal(animSrc.includes('Horizontal side-hair lock chains'), true);
});

test('Playtest fixes: Mighty Skye scale, sleep/groom APIs, Pet Patio drag brush & Pet 1/2, Dining serving table, Classroom 3D model tiles & safe cleanup, and app.js picker guard & switchers', async () => {
  // 1. Mighty Skye hides her giant tornado prop so normalization measures her body cleanly
  const skye = PAW_PATROL.find((p) => p.id === 'mighty_skye');
  assert.ok(skye, 'mighty_skye must exist in PAW_PATROL');
  assert.equal(skye.hidePropPattern, 'PROP_SKYE_TWIST');
  assert.equal(skye.targetHeight, 0.84);

  // 2. Animator exposes distinct sleep/wake/groom triggers
  const animSrc = fs.readFileSync(path.join(APP_ROOT, 'js/scene/animator.js'), 'utf8');
  assert.equal(animSrc.includes('triggerGroom('), true);
  assert.equal(animSrc.includes('setSleeping('), true);
  assert.equal(animSrc.includes('wakeUp('), true);

  // 3. Pet Patio drag brush & real sleep + Zzz + Pet 1 / Pet 2 cushions
  const { deps } = makeRoomTestDeps();
  const patio = new PetPatioRoomController(deps);
  await patio.syncFromSave();
  assert.ok(patio.getBrushObject(), 'Pet Patio must expose draggable brush object');
  assert.ok(patio.buddyCushionGroup, 'Pet Patio must expose Pet 1 buddy cushion');
  patio.cozyRest();
  assert.equal(patio.buddyAnimator?.isSleeping, true);
  assert.equal(patio.visitorAnimator?.isSleeping, true);
  patio.tapBuddy();
  assert.equal(patio.buddyAnimator?.isSleeping, false);
  patio.dispose();

  // 4. Dining Room has separate front serving table holding selectable foods & platter
  const dining = new DiningRoomController(deps);
  assert.ok(dining.servingTableGroup, 'Dining Room must build separate servingTableGroup');
  const foodCols = dining.getInteractiveObjects().filter(
    (o) => o.userData?.isHitCollider && (o.userData?.action === 'dining_serve_item' || o.userData?.action === 'dining_serve_kitchen_treat')
  );
  assert.equal(foodCols.length, 6);
  foodCols.forEach((c) => {
    assert.ok(Math.abs((c.parent?.position?.z ?? 0) - 1.56) < 0.01, 'selectable food must sit on front serving table');
  });
  dining.dispose();

  // 5. Classroom find_friend mounts 3 cached GLB holders and safely detaches them before disposal
  const cachedGeo = new deps.THREE.BoxGeometry();
  const cachedMat = new deps.THREE.MeshStandardMaterial();
  const cachedDeps = {
    ...deps,
    loader: {
      loadCharacter: async () => {
        const g = new deps.THREE.Group();
        g.add(new deps.THREE.Mesh(cachedGeo, cachedMat));
        return { group: g, kind: 'pokemon', animations: [] };
      },
    },
  };
  const classroom = new ClassroomRoomController(cachedDeps);
  await classroom.startPuzzle('find_friend');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(classroom.answerModelHolders.length, 3);
  await classroom.startPuzzle('color_match');
  assert.equal(cachedGeo.disposed, false, 'switching puzzles must NOT dispose shared cached GLB geometry');
  assert.equal(cachedMat.disposed, false, 'switching puzzles must NOT dispose shared cached GLB material');
  assert.equal(classroom._hitMat.disposed, false);
  classroom.dispose();

  // 6. app.js global 1.2s picker guard, brush drag wiring, and switchers
  const appSrc = fs.readFileSync(path.join(APP_ROOT, 'js/app.js'), 'utf8');
  assert.equal(appSrc.includes('_pickerLockedUntil = performance.now() + 1200'), true);
  assert.equal(appSrc.includes('_draggingBrushPointerId'), true);
  assert.equal(appSrc.includes("action === 'pet_patio_swap_buddy'"), true);
  assert.equal(appSrc.includes("this._createBuddySwitchButton('greenhouse')"), true);
  assert.equal(appSrc.includes("this._createBuddySwitchButton('art_room')"), true);
  assert.equal(appSrc.includes("this._createBuddySwitchButton('pet_patio', 'Pet 1')"), true);
  assert.equal(appSrc.includes('this._createPatioVisitorSwitchButton()'), true);
  assert.equal(appSrc.includes("action === 'art_swap_princess'"), true);
  assert.equal(appSrc.includes("action === 'art_swap_buddy'"), true);
  assert.equal(appSrc.includes("action === 'classroom_swap_princess'"), true);
  assert.equal(appSrc.includes('seat-portrait-row'), true);
});

test('new rigged princess GLBs, 5 new animals, and Peach specular-glossiness plugin are wired', () => {
  const expectedPrincessFiles = {
    cinderella: 'cinderella.glb',
    tiana: 'tiana.glb',
    peach: 'princess_peach.glb',
    tinkerbell: 'tinkerbell_disney_fairies.glb',
  };
  for (const [id, file] of Object.entries(expectedPrincessFiles)) {
    const entry = PRINCESSES.find((p) => p.id === id);
    assert.ok(entry, `missing princess ${id}`);
    assert.equal(entry.file, file, `${id} must reference ${file}`);
    const minVer = id === 'peach' ? 4 : id === 'tiana' ? 3 : 2;
    assert.equal(entry.portraitVersion, minVer, `${id} must bump portraitVersion to ${minVer}`);
  }

  const staleFiles = [
    'cinderella_3d_model.glb',
    'tiana_3d_model.glb',
    'princess_peach_lm3.glb',
    'tinkerbell.glb',
  ];
  const manifestSrc = fs.readFileSync(path.join(APP_ROOT, 'js/core/assetManifest.js'), 'utf8');
  for (const stale of staleFiles) {
    assert.equal(manifestSrc.includes(stale), false, `stale filename ${stale} must not remain in assetManifest.js`);
  }

  const expectedAnimals = {
    baby_box: 'baby_box.glb',
    cakey: 'cakey_rig_gabby_dollhouse.glb',
    mama_box: 'mama_box.glb',
    mercat: 'mercat.glb',
    pandy_paws: 'pandy_paws.glb',
  };
  for (const [id, file] of Object.entries(expectedAnimals)) {
    const entry = ANIMALS.find((a) => a.id === id);
    assert.ok(entry, `missing animal ${id}`);
    assert.equal(entry.file, file, `${id} must reference ${file}`);
    assert.equal(entry.loadPolicy, 'lazy');
  }

  const appSrc = fs.readFileSync(path.join(APP_ROOT, 'js/app.js'), 'utf8');
  assert.equal(appSrc.includes('Pets (3)'), false, 'picker Pets tab label must not be hardcoded to 3');
  assert.equal(appSrc.includes('Pets (${ANIMALS.length})'), true, 'picker Pets tab label must use ANIMALS.length');

  const normalizerSrc = fs.readFileSync(path.join(APP_ROOT, 'js/scene/modelNormalizer.js'), 'utf8');
  assert.equal(
    normalizerSrc.includes("name: 'KHR_materials_pbrSpecularGlossiness'"),
    true,
    'modelNormalizer must register KHR_materials_pbrSpecularGlossiness plugin for princess_peach.glb'
  );
  assert.equal(
    normalizerSrc.includes('reattachPeachIrises'),
    true,
    'modelNormalizer must restore Peach blue iris decals onto her head bone'
  );
  const cinderella = PRINCESSES.find((p) => p.id === 'cinderella');
  const peach = PRINCESSES.find((p) => p.id === 'peach');
  assert.equal(cinderella.forwardYaw, Math.PI, 'Cinderella must face +Z (forwardYaw: Math.PI)');
  assert.equal(peach.hidePropPattern, 'Object_164|Object_166', 'Peach must hide broken detached eye meshes during normalization');
  assert.equal(normalizerSrc.includes('id: charData.id,'), true, 'modelNormalizer actorMeta must include id so wide-gown arm clearance activates');
  assert.equal(normalizerSrc.includes('pch_hair') && normalizerSrc.includes('THREE.DoubleSide'), true, 'modelNormalizer must set DoubleSide on pch_hair to close behind-ear gap');

  const animatorSrc = fs.readFileSync(path.join(APP_ROOT, 'js/scene/animator.js'), 'utf8');
  assert.equal(animatorSrc.includes('_collectUpperArmHelpers()'), true, 'animator must sync co-located upper-arm helper skin bones');
  assert.equal(animatorSrc.includes('_pruneArmBonesFromHair()'), true, 'animator must prune arm ancestors/clavicles and upper-arm helpers from hairBones');
  assert.equal(animatorSrc.includes('if (pNode !== this.headBone) skipSet.add(pNode);'), true, 'walkHead must exclude arm ancestors (clavicles) from hairBones');
  assert.equal(normalizerSrc.includes('#13457A'), true, 'Peach eye recolor must match Nintendo reference #13457A -> #1A80C4 -> #5EB0EB');
  assert.equal(normalizerSrc.includes('#1A80C4'), true, 'Peach eye recolor must include #1A80C4 azure mid-tone');
});

test('all 85 characters have personalities mapped to 4 dance styles and Ballroom manages 10-20 dancers + princess twirl', async () => {
  const allRefs = [
    ...PRINCESSES.map((p) => ({ kind: 'princess', id: p.id })),
    ...ANIMALS.map((a) => ({ kind: 'animal', id: a.id })),
    ...PAW_PATROL.map((f) => ({ kind: 'paw_patrol', id: f.id })),
    ...POKEMON_CUTE_MANIFEST.map((pk) => ({ kind: 'pokemon', id: String(pk.dex) })),
  ];
  assert.equal(allRefs.length, 85);
  const seenStyles = new Set();
  for (const ref of allRefs) {
    const p = getCharacterPersonality(ref);
    assert.ok(CHARACTER_PERSONALITIES[p.key], `missing explicit personality entry for ${p.key}`);
    assert.ok(p.social === 'extrovert' || p.social === 'introvert');
    assert.ok(p.temperament === 'silly' || p.temperament === 'stoic');
    assert.equal(p.style, getDanceStyleForPersonality(p));
    seenStyles.add(p.style);
  }
  assert.deepEqual(Array.from(seenStyles).sort(), Object.keys(DANCE_STYLES).sort());

  // Verify all 4 dance style motion formulas yield distinct, finite values
  const steps = Object.keys(DANCE_STYLES).map((st) => computeBallroomDanceStep(st, 1.3, 0.2));
  steps.forEach((s) => {
    for (const v of Object.values(s)) assert.equal(Number.isFinite(v), true);
  });
  assert.notEqual(steps[0].dy, steps[3].dy);

  // BallroomRoomController lifecycle test
  const { deps } = makeRoomTestDeps();
  const ballroom = new BallroomRoomController({
    ...deps,
    loader: {
      loadCharacter: async (ref) => ({
        group: new deps.THREE.Group(),
        kind: ref.kind,
        id: ref.id,
        animations: [],
      }),
    },
  });
  await ballroom.enter();
  const count = ballroom.getActiveCount();
  assert.ok(count >= BALLROOM_MIN_ACTIVE && count <= BALLROOM_MAX_ACTIVE, `expected 10..20 dancers, got ${count}`);
  assert.equal(ballroom.dancers.some((d) => d.key === 'animal:bunny'), false, 'strict_lazy bunny must not auto-spawn');
  const megaraEntry = PRINCESSES.find((p) => p.id === 'megara');
  assert.equal(megaraEntry?.file, 'megara_hercules.glb');
  assert.equal(megaraEntry?.portraitVersion, 2);
  const repoRoot = path.resolve(APP_ROOT, '../..');
  assert.equal(fs.existsSync(path.join(repoRoot, 'models/princesses/megara_hercules.glb')), true, 'megara_hercules.glb must exist on disk');
  assert.equal(ballroom._pool.princesses.some((r) => r.id === 'megara'), true, 'Megara must be included in Ballroom pool');

  const princessDancer = ballroom.dancers.find((d) => d.isPrincess);
  assert.ok(princessDancer, 'Ballroom must include at least one dancing princess');
  assert.equal(ballroom.tapActor(princessDancer.root), true);
  assert.ok(princessDancer.animator.twirlTimer > 0, 'tapping princess in Ballroom must trigger twirl');

  // Step simulation loop inside ballroom & ensure count remains bounded
  for (let i = 0; i < 6; i++) {
    ballroom.update(0.05, 1 + i * 0.05, 'ballroom');
  }
  assert.ok(ballroom.getActiveCount() >= BALLROOM_MIN_ACTIVE && ballroom.getActiveCount() <= BALLROOM_MAX_ACTIVE);

  ballroom.leave();
  assert.equal(ballroom.group.visible, false);
  ballroom.dispose();
  assert.equal(ballroom.getActiveCount(), 0);
  assert.equal(ballroom._sharedGeos.length, 0);
  assert.equal(ballroom._sharedMats.length, 0);
});



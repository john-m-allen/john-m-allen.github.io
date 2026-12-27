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
} from './core/saveSystem.js';
import { registerUpcomingRooms } from './rooms/stubRooms.js';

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

test('room registry supports playable, stub, and reserved future rooms', () => {
  const reg = createRoomRegistry();
  registerUpcomingRooms(reg);
  assert.equal(reg.isPlayable('bedroom'), true);
  assert.equal(reg.isPlayable('dining'), true);
  assert.equal(reg.isPlayable('kitchen'), true);
  assert.equal(reg.isPlayable('classroom'), true);
  assert.equal(reg.isPlayable('living'), true);
  assert.equal(reg.getRoom('greenhouse').status, 'reserved');
  assert.equal(reg.getRoom('pet_patio').status, 'reserved');

  // Plug in a future room cleanly without rewriting core
  reg.registerRoom({ id: 'greenhouse', status: 'playable', name: 'Greenhouse' });
  assert.equal(reg.isPlayable('greenhouse'), true);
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
  assert.equal(clean.outfits.cinderella.dressAccent, null);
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

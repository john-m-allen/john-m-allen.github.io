/* Persistent save system with localStorage fallback & GamesHubSaveTracker / Drive AppData compatibility. */
import {
  PRINCESSES,
  ACCESSORIES,
  DRESS_ACCENTS,
  getPrincessById,
  getAnimalById,
  getPokemonByDex,
  getPawPatrolById,
  TV_CHANNELS,
  KITCHEN_TREATS,
} from './assetManifest.js';

const VALID_TV_CHANNELS = new Set(TV_CHANNELS.map((c) => c.id));
const VALID_KITCHEN_TREAT_IDS = new Set(KITCHEN_TREATS.map((t) => t.id));

export const GREENHOUSE_SEEDS = Object.freeze([
  { id: 'tulip', name: 'Tulip', icon: 'seed_tulip', color: '#ff8fb8', accent: '#ffd6e7' },
  { id: 'daisy', name: 'Daisy', icon: 'seed_daisy', color: '#fff9fc', accent: '#ffe066' },
  { id: 'rose', name: 'Rose', icon: 'seed_rose', color: '#ff6b98', accent: '#ffb8d0' },
  { id: 'sunflower', name: 'Sun', icon: 'seed_sunflower', color: '#ffe066', accent: '#9c6340' },
  { id: 'strawberry', name: 'Berry', icon: 'seed_strawberry', color: '#ff6685', accent: '#77cf7e' },
]);
const VALID_SEED_IDS = new Set(GREENHOUSE_SEEDS.map((s) => s.id));

export const PET_PATIO_BALL_COLORS = Object.freeze(['#ff9ec4', '#8fd5ff', '#ffe066', '#9de8bd', '#d7b5f7']);
const VALID_BALL_COLORS = new Set(PET_PATIO_BALL_COLORS);

export const MAX_ART_GALLERY_SLOTS = 3;
export const MAX_ART_THUMBNAIL_LEN = 48000;

export const SAVE_KEY = 'princess_house_save_v1';
export const MUTE_KEY = 'princess_house_muted';
export const LOVE_MILESTONES = Object.freeze([25, 50, 100, 150, 200]);

const VALID_ACCESSORY_IDS = new Set(ACCESSORIES.map((a) => a.id));
const VALID_DRESS_ACCENTS = new Set(DRESS_ACCENTS.map((d) => d.id));

export const PRINCESS_ROOM_IDS = Object.freeze([
  'bedroom',
  'kitchen',
  'classroom',
  'living',
  'greenhouse',
  'pet_patio',
  'art_room',
]);

export const DEFAULT_ROOM_PRINCESSES = {
  bedroom: 'elsa',
  kitchen: 'rapunzel',
  classroom: 'sofia',
  living: 'aurora',
  greenhouse: 'mulan',
  pet_patio: 'alice',
  art_room: 'jasmine',
};

export function createDefaultSave(nowMs = Date.now()) {
  const roomPrincesses = {};
  PRINCESS_ROOM_IDS.forEach((rid) => {
    roomPrincesses[rid] = DEFAULT_ROOM_PRINCESSES[rid] || 'elsa';
  });
  return {
    version: 1,
    updatedAt: nowMs,
    activeRoom: 'overview',
    favoritePrincess: 'elsa',
    activePrincess: 'elsa',
    roomPrincesses,
    activeBuddy: { kind: 'pokemon', id: '25' }, // Pikachu starter buddy
    unlockedPrincesses: PRINCESSES.map((p) => p.id),
    outfits: {
      cinderella: {
        dressAccent: 'sky',
        accessories: ['tiara'],
      },
    },
    roomDecor: {
      bedroom: { wallTheme: 'blush', rugStyle: 'heart' },
      dining: { tableCloth: 'cream', banner: 'pastel' },
      kitchen: { theme: 'mint' },
      classroom: { theme: 'sky' },
      living: { theme: 'lavender' },
      greenhouse: { theme: 'bloom' },
      pet_patio: { theme: 'sunny' },
      art_room: { theme: 'studio' },
    },
    teaPartySeats: [
      { kind: 'pokemon', id: '25' },   // Pikachu
      { kind: 'pokemon', id: '133' },  // Eevee
      { kind: 'animal', id: 'kitten' },
      { kind: 'animal', id: 'bunny' },
    ],
    loveMeter: {
      'princess:cinderella': 10,
      'pokemon:25': 5,
      'pokemon:133': 5,
    },
    totalLove: 20,
    celebratedMilestones: [],
    kitchen: {
      favoriteRecipes: {},
      totalBaked: 0,
      buddyFeedCounts: {},
      buddy: { kind: 'pokemon', id: '869' }, // Default Alcremie sweet buddy
      pendingTeaTreat: null,
    },
    classroom: {
      stickers: 0,
      puzzlesCompleted: {
        find_friend: 0,
        how_many: 0,
        color_match: 0,
      },
    },
    living: {
      lastChannel: 'pokemon',
      favoriteVignettes: {},
      applauseCount: 0,
      totalWatched: 0,
    },
    greenhouse: {
      pots: [
        { seedId: 'tulip', stage: 2, harvestCount: 0 },
        { seedId: 'daisy', stage: 1, harvestCount: 0 },
        { seedId: 'sunflower', stage: 3, harvestCount: 0 },
        { seedId: null, stage: 0, harvestCount: 0 },
      ],
      harvestCount: 0,
    },
    petPatio: {
      visitingFriend: { kind: 'pokemon', id: '133' }, // Eevee visits Puppy/buddy!
      ballColor: '#ff9ec4',
      treatCount: 0,
    },
    artRoom: {
      gallery: [],
    },
  };
}

function sanitizeGuestRef(raw, fallback) {
  if (!raw || typeof raw !== 'object') return fallback;
  const kind = raw.kind;
  const id = String(raw.id ?? '');
  if (kind === 'princess' && PRINCESSES.some((p) => p.id === id)) return { kind: 'princess', id };
  if (kind === 'animal' && getAnimalById(id)) return { kind: 'animal', id };
  if (kind === 'pokemon' && getPokemonByDex(id)) return { kind: 'pokemon', id: String(Number(id)) };
  if (kind === 'paw_patrol' && getPawPatrolById(id)) return { kind: 'paw_patrol', id };
  return fallback;
}

export function sanitizeSave(raw, nowMs = Date.now()) {
  const base = createDefaultSave(nowMs);
  if (!raw || typeof raw !== 'object') return base;

  base.updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : nowMs;
  if (typeof raw.activeRoom === 'string') base.activeRoom = raw.activeRoom;
  base.favoritePrincess = getPrincessById(raw.favoritePrincess).id;
  base.activePrincess = getPrincessById(raw.activePrincess).id;
  base.roomPrincesses = {};
  PRINCESS_ROOM_IDS.forEach((rid) => {
    const rawPid = raw.roomPrincesses && typeof raw.roomPrincesses === 'object' ? raw.roomPrincesses[rid] : null;
    base.roomPrincesses[rid] = PRINCESSES.some((p) => p.id === rawPid) ? rawPid : base.activePrincess;
  });
  // Backward compatibility: preserve valid legacy roomPrincesses.dining from older saves
  const legacyDiningPid =
    raw.roomPrincesses && typeof raw.roomPrincesses === 'object' ? raw.roomPrincesses.dining : null;
  if (legacyDiningPid && PRINCESSES.some((p) => p.id === legacyDiningPid)) {
    base.roomPrincesses.dining = legacyDiningPid;
  }
  base.activeBuddy = sanitizeGuestRef(raw.activeBuddy, base.activeBuddy);

  if (Array.isArray(raw.unlockedPrincesses)) {
    const valid = raw.unlockedPrincesses.filter((id) => PRINCESSES.some((p) => p.id === id));
    base.unlockedPrincesses = Array.from(new Set([...PRINCESSES.map((p) => p.id), ...valid]));
  }

  base.outfits = {};
  if (raw.outfits && typeof raw.outfits === 'object') {
    Object.keys(raw.outfits).forEach((pid) => {
      if (!PRINCESSES.some((p) => p.id === pid)) return;
      const entry = raw.outfits[pid] || {};
      const acc = Array.isArray(entry.accessories)
        ? Array.from(new Set(entry.accessories.filter((a) => VALID_ACCESSORY_IDS.has(a))))
        : [];
      const dressAccent = VALID_DRESS_ACCENTS.has(entry.dressAccent) ? entry.dressAccent : 'original';
      base.outfits[pid] = { dressAccent, accessories: acc };
    });
  }

  if (raw.roomDecor && typeof raw.roomDecor === 'object') {
    Object.keys(base.roomDecor).forEach((rk) => {
      if (raw.roomDecor[rk] && typeof raw.roomDecor[rk] === 'object') {
        base.roomDecor[rk] = { ...base.roomDecor[rk], ...raw.roomDecor[rk] };
      }
    });
  }

  if (Array.isArray(raw.teaPartySeats) && raw.teaPartySeats.length === 4) {
    base.teaPartySeats = raw.teaPartySeats.map((s, idx) => sanitizeGuestRef(s, base.teaPartySeats[idx]));
  }

  base.loveMeter = {};
  let total = 0;
  if (raw.loveMeter && typeof raw.loveMeter === 'object') {
    Object.keys(raw.loveMeter).forEach((k) => {
      const val = Math.max(0, Math.min(9999, Math.floor(Number(raw.loveMeter[k]) || 0)));
      if (val > 0) {
        base.loveMeter[k] = val;
        total += val;
      }
    });
  }
  base.totalLove = total;

  if (Array.isArray(raw.celebratedMilestones)) {
    base.celebratedMilestones = raw.celebratedMilestones
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n > 0);
  }

  if (raw.kitchen && typeof raw.kitchen === 'object') {
    const rk = raw.kitchen;
    base.kitchen.totalBaked = Math.max(0, Math.floor(Number(rk.totalBaked) || 0));
    base.kitchen.buddy = sanitizeGuestRef(rk.buddy, base.kitchen.buddy);
    base.kitchen.pendingTeaTreat =
      typeof rk.pendingTeaTreat === 'string' && VALID_KITCHEN_TREAT_IDS.has(rk.pendingTeaTreat)
        ? rk.pendingTeaTreat
        : null;
    if (rk.favoriteRecipes && typeof rk.favoriteRecipes === 'object') {
      Object.keys(rk.favoriteRecipes).forEach((id) => {
        const count = Math.max(0, Math.floor(Number(rk.favoriteRecipes[id]) || 0));
        if (count > 0) base.kitchen.favoriteRecipes[id] = count;
      });
    }
    if (rk.buddyFeedCounts && typeof rk.buddyFeedCounts === 'object') {
      Object.keys(rk.buddyFeedCounts).forEach((k) => {
        const count = Math.max(0, Math.floor(Number(rk.buddyFeedCounts[k]) || 0));
        if (count > 0) base.kitchen.buddyFeedCounts[k] = count;
      });
    }
  }

  if (raw.classroom && typeof raw.classroom === 'object') {
    const rc = raw.classroom;
    base.classroom.stickers = Math.max(0, Math.floor(Number(rc.stickers) || 0));
    if (rc.puzzlesCompleted && typeof rc.puzzlesCompleted === 'object') {
      ['find_friend', 'how_many', 'color_match'].forEach((pt) => {
        base.classroom.puzzlesCompleted[pt] = Math.max(0, Math.floor(Number(rc.puzzlesCompleted[pt]) || 0));
      });
    }
  }

  if (raw.living && typeof raw.living === 'object') {
    const rl = raw.living;
    base.living.lastChannel = VALID_TV_CHANNELS.has(rl.lastChannel) ? rl.lastChannel : 'pokemon';
    base.living.applauseCount = Math.max(0, Math.floor(Number(rl.applauseCount) || 0));
    base.living.totalWatched = Math.max(0, Math.floor(Number(rl.totalWatched) || 0));
    if (rl.favoriteVignettes && typeof rl.favoriteVignettes === 'object') {
      Object.keys(rl.favoriteVignettes).forEach((vid) => {
        const count = Math.max(0, Math.floor(Number(rl.favoriteVignettes[vid]) || 0));
        if (count > 0) base.living.favoriteVignettes[vid] = count;
      });
    }
  }

  if (raw.greenhouse && typeof raw.greenhouse === 'object') {
    const rg = raw.greenhouse;
    base.greenhouse.harvestCount = Math.max(0, Math.floor(Number(rg.harvestCount) || 0));
    if (Array.isArray(rg.pots)) {
      base.greenhouse.pots = [0, 1, 2, 3].map((idx) => {
        const p = rg.pots[idx];
        const seedId = p && typeof p.seedId === 'string' && VALID_SEED_IDS.has(p.seedId) ? p.seedId : null;
        const stage = seedId ? Math.max(0, Math.min(3, Math.floor(Number(p.stage) || 0))) : 0;
        const harvestCount = Math.max(0, Math.floor(Number(p?.harvestCount) || 0));
        return { seedId, stage, harvestCount };
      });
    }
  }

  if (raw.petPatio && typeof raw.petPatio === 'object') {
    const rp = raw.petPatio;
    const rawVisitor = rp.visitingFriend || rp.visitingFriendId;
    base.petPatio.visitingFriend = sanitizeGuestRef(rawVisitor, base.petPatio.visitingFriend);
    base.petPatio.ballColor = VALID_BALL_COLORS.has(rp.ballColor) ? rp.ballColor : '#ff9ec4';
    base.petPatio.treatCount = Math.max(0, Math.floor(Number(rp.treatCount) || 0));
  }

  if (raw.artRoom && typeof raw.artRoom === 'object' && Array.isArray(raw.artRoom.gallery)) {
    const cleanGallery = [];
    for (const entry of raw.artRoom.gallery) {
      if (cleanGallery.length >= MAX_ART_GALLERY_SLOTS) break;
      const dataUrl = typeof entry === 'string' ? entry : entry?.dataUrl;
      if (
        typeof dataUrl === 'string' &&
        dataUrl.startsWith('data:image/') &&
        dataUrl.length <= MAX_ART_THUMBNAIL_LEN
      ) {
        cleanGallery.push({
          dataUrl,
          savedAt: typeof entry?.savedAt === 'number' && Number.isFinite(entry.savedAt) ? entry.savedAt : nowMs,
        });
      }
    }
    base.artRoom.gallery = cleanGallery;
  }

  return base;
}

export function recordRecipeBaked(save, treatId) {
  if (!save.kitchen) {
    save.kitchen = { favoriteRecipes: {}, totalBaked: 0, buddyFeedCounts: {}, buddy: { kind: 'pokemon', id: '869' } };
  }
  save.kitchen.totalBaked = (save.kitchen.totalBaked || 0) + 1;
  save.kitchen.favoriteRecipes[treatId] = (save.kitchen.favoriteRecipes[treatId] || 0) + 1;
  save.updatedAt = Date.now();
  return save.kitchen.favoriteRecipes[treatId];
}

export function recordBuddyFed(save, buddyKey) {
  if (!save.kitchen) {
    save.kitchen = { favoriteRecipes: {}, totalBaked: 0, buddyFeedCounts: {}, buddy: { kind: 'pokemon', id: '869' } };
  }
  save.kitchen.buddyFeedCounts[buddyKey] = (save.kitchen.buddyFeedCounts[buddyKey] || 0) + 1;
  save.updatedAt = Date.now();
  return save.kitchen.buddyFeedCounts[buddyKey];
}

export function recordClassroomSticker(save, puzzleType) {
  if (!save.classroom) {
    save.classroom = { stickers: 0, puzzlesCompleted: { find_friend: 0, how_many: 0, color_match: 0 } };
  }
  save.classroom.stickers = (save.classroom.stickers || 0) + 1;
  if (puzzleType && save.classroom.puzzlesCompleted) {
    save.classroom.puzzlesCompleted[puzzleType] = (save.classroom.puzzlesCompleted[puzzleType] || 0) + 1;
  }
  save.updatedAt = Date.now();
  return save.classroom.stickers;
}

export function recordTvChannel(save, channelId) {
  if (!save.living) {
    save.living = { lastChannel: 'pokemon', favoriteVignettes: {}, applauseCount: 0, totalWatched: 0 };
  }
  save.living.lastChannel = VALID_TV_CHANNELS.has(channelId) ? channelId : 'pokemon';
  save.updatedAt = Date.now();
  return save.living.lastChannel;
}

export function recordTvVignette(save, vignetteId) {
  if (!save.living) {
    save.living = { lastChannel: 'pokemon', favoriteVignettes: {}, applauseCount: 0, totalWatched: 0 };
  }
  if (vignetteId) {
    save.living.favoriteVignettes[vignetteId] = (save.living.favoriteVignettes[vignetteId] || 0) + 1;
  }
  save.living.totalWatched = (save.living.totalWatched || 0) + 1;
  save.updatedAt = Date.now();
  return save.living.totalWatched;
}

export function recordTvApplause(save) {
  if (!save.living) {
    save.living = { lastChannel: 'pokemon', favoriteVignettes: {}, applauseCount: 0, totalWatched: 0 };
  }
  save.living.applauseCount = (save.living.applauseCount || 0) + 1;
  save.updatedAt = Date.now();
  return save.living.applauseCount;
}

export function setPendingTeaTreat(save, treatId) {
  if (!save.kitchen) {
    save.kitchen = { favoriteRecipes: {}, totalBaked: 0, buddyFeedCounts: {}, buddy: { kind: 'pokemon', id: '869' }, pendingTeaTreat: null };
  }
  save.kitchen.pendingTeaTreat =
    typeof treatId === 'string' && VALID_KITCHEN_TREAT_IDS.has(treatId) ? treatId : null;
  save.updatedAt = Date.now();
  return save.kitchen.pendingTeaTreat;
}

export function saveArtToGallery(save, dataUrl, nowMs = Date.now()) {
  if (!save.artRoom) save.artRoom = { gallery: [] };
  if (
    typeof dataUrl !== 'string' ||
    !dataUrl.startsWith('data:image/') ||
    dataUrl.length > MAX_ART_THUMBNAIL_LEN
  ) {
    return save.artRoom.gallery;
  }
  const next = [{ dataUrl, savedAt: nowMs }, ...save.artRoom.gallery].slice(0, MAX_ART_GALLERY_SLOTS);
  save.artRoom.gallery = next;
  save.updatedAt = nowMs;
  return next;
}

export function getPrincessForRoom(save, roomId) {
  const fallback = save?.activePrincess && PRINCESSES.some((p) => p.id === save.activePrincess)
    ? save.activePrincess
    : 'cinderella';
  const pid = roomId && save?.roomPrincesses ? save.roomPrincesses[roomId] : null;
  return PRINCESSES.some((p) => p.id === pid) ? pid : fallback;
}

export function setPrincessForRoom(save, roomId, princessId) {
  const validId = getPrincessById(princessId).id;
  if (!save.roomPrincesses || typeof save.roomPrincesses !== 'object') {
    save.roomPrincesses = {};
  }
  const targetRoom = PRINCESS_ROOM_IDS.includes(roomId) ? roomId : 'bedroom';
  save.roomPrincesses[targetRoom] = validId;
  save.updatedAt = Date.now();
  return validId;
}

export function getOutfitForPrincess(save, princessId) {
  const entry = save?.outfits?.[princessId];
  const rawAccent = entry?.dressAccent;
  return {
    dressAccent: VALID_DRESS_ACCENTS.has(rawAccent) ? rawAccent : 'original',
    accessories: Array.isArray(entry?.accessories) ? [...entry.accessories] : [],
  };
}

export function toggleAccessory(save, princessId, accessoryId) {
  if (!VALID_ACCESSORY_IDS.has(accessoryId)) return { save, equipped: false };
  const current = getOutfitForPrincess(save, princessId);
  const idx = current.accessories.indexOf(accessoryId);
  let equipped = false;
  if (idx >= 0) {
    current.accessories.splice(idx, 1);
  } else {
    current.accessories.push(accessoryId);
    equipped = true;
  }
  save.outfits[princessId] = current;
  save.updatedAt = Date.now();
  return { save, equipped };
}

export function setDressAccent(save, princessId, accentId) {
  const current = getOutfitForPrincess(save, princessId);
  current.dressAccent = VALID_DRESS_ACCENTS.has(accentId) ? accentId : 'original';
  save.outfits[princessId] = current;
  save.updatedAt = Date.now();
  return save;
}

export function addLove(save, charKey, amount = 5) {
  const inc = Math.max(1, Math.floor(Number(amount) || 1));
  const prevTotal = save.totalLove || 0;
  save.loveMeter[charKey] = Math.min(9999, (save.loveMeter[charKey] || 0) + inc);
  save.totalLove = Object.values(save.loveMeter).reduce((sum, n) => sum + n, 0);
  save.updatedAt = Date.now();

  let milestoneHit = null;
  for (const m of LOVE_MILESTONES) {
    if (prevTotal < m && save.totalLove >= m && !save.celebratedMilestones.includes(m)) {
      save.celebratedMilestones.push(m);
      milestoneHit = m;
      break;
    }
  }
  // Celebrate every extra +50 hearts past the table.
  if (!milestoneHit && Math.floor(save.totalLove / 50) > Math.floor(prevTotal / 50) && save.totalLove > 200) {
    milestoneHit = Math.floor(save.totalLove / 50) * 50;
  }

  return { charLove: save.loveMeter[charKey], totalLove: save.totalLove, milestoneHit };
}

export function getLoveProgressPercent(totalLove) {
  const val = Math.max(0, Number(totalLove) || 0);
  return ((val % 50) / 50) * 100;
}

export function loadSave(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return createDefaultSave();
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    return sanitizeSave(JSON.parse(raw));
  } catch (_err) {
    return createDefaultSave();
  }
}

export function persistSave(save, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const clean = sanitizeSave(save);
  if (storage) {
    try {
      storage.setItem(SAVE_KEY, JSON.stringify(clean));
    } catch (_err) {
      // Ignore quota errors gracefully
    }
  }
  return clean;
}

export function loadMuted(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return false;
  try {
    return storage.getItem(MUTE_KEY) === '1';
  } catch (_err) {
    return false;
  }
}

export function persistMuted(muted, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch (_err) {
    // Ignore storage errors
  }
}

/* Safe Drive AppData backup bridge using GamesHubSaveTracker metadata. */
export function getCloudSyncInfo() {
  const hasTracker = typeof window !== 'undefined' && Boolean(window.GamesHubSaveTracker);
  let lastMetaTs = 0;
  try {
    if (hasTracker) {
      const meta = window.GamesHubSaveTracker.loadMeta(window.localStorage);
      lastMetaTs = meta?.['princess-house']?.updatedAt || 0;
    }
  } catch (_err) {
    lastMetaTs = 0;
  }
  return {
    trackerReady: hasTracker,
    lastSavedAt: lastMetaTs,
    hubBackupUrl: '../../index.html',
  };
}

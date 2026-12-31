/* Grand Royal Ballroom pavilion: 10–20 autonomous dancing characters keeping Bedroom outfits, 4 personality dance styles, click-to-twirl princesses. */
import {
  PRINCESSES,
  ANIMALS,
  PAW_PATROL,
  POKEMON_CUTE_MANIFEST,
  getCharacterKey,
} from '../core/assetManifest.js';
import {
  getCharacterPersonality,
  computeBallroomDanceStep,
} from '../core/personalities.js';
import { getOutfitForPrincess } from '../core/saveSystem.js';
import { attachOutfitAndAccessories, disposeObjectTree, disposeClonedMaterials } from '../scene/modelNormalizer.js';
import { ActorAnimator } from '../scene/animator.js';

export const BALLROOM_ORIGIN = Object.freeze({ x: 28, y: 0, z: 0 });
export const BALLROOM_MIN_ACTIVE = 10;
export const BALLROOM_MAX_ACTIVE = 20;

const FLOOR_MIN_X = -5.4;
const FLOOR_MAX_X = 5.4;
const FLOOR_MIN_Z = -2.25;
const FLOOR_MAX_Z = 2.45;
const DOOR_X = 6.55;
const DOOR_Z = -0.35;

// Excluded from autonomous crowd: strict_lazy Mrs. Bunny (12 MB)
const SKIP_AUTO_KEYS = new Set(['animal:bunny']);

function makeMarbleFloorTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff5ea';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#fff6ed' : '#f7e4d4';
      ctx.fillRect(col * step, r * step, step, step);
      ctx.strokeStyle = 'rgba(218, 178, 112, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * step + 1, r * step + 1, step - 2, step - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat?.set?.(5, 3);
  return tex;
}

function makeBallroomWallTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff1f5';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#fce0ea';
  for (let x = 0; x < 128; x += 32) {
    ctx.fillRect(x, 0, 14, 128);
  }
  ctx.fillStyle = 'rgba(232, 189, 102, 0.45)';
  ctx.fillRect(0, 104, 128, 6);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat?.set?.(6, 1);
  return tex;
}

function makeMedallionTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffeaf3';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e6b85c';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 106, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#f5c7d9';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 82, 0, Math.PI * 2);
  ctx.stroke();
  // 8-point royal compass star
  ctx.fillStyle = 'rgba(238, 193, 98, 0.45)';
  ctx.beginPath();
  for (let p = 0; p < 16; p++) {
    const ang = (p * Math.PI) / 8;
    const rad = p % 2 === 0 ? 64 : 26;
    const x = 128 + Math.cos(ang) * rad;
    const y = 128 + Math.sin(ang) * rad;
    if (p === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPool() {
  const princesses = PRINCESSES
    .map((p) => ({ kind: 'princess', id: p.id }))
    .filter((r) => !SKIP_AUTO_KEYS.has(getCharacterKey(r)));
  const animals = ANIMALS
    .map((a) => ({ kind: 'animal', id: a.id }))
    .filter((r) => !SKIP_AUTO_KEYS.has(getCharacterKey(r)));
  const paw = PAW_PATROL.map((f) => ({ kind: 'paw_patrol', id: f.id }));
  const pokemon = POKEMON_CUTE_MANIFEST.slice(0, 18).map((pk) => ({
    kind: 'pokemon',
    id: String(pk.dex),
  }));
  return { princesses, animals, paw, pokemon, all: [...princesses, ...animals, ...paw, ...pokemon] };
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export class BallroomRoomController {
  constructor({ scene, THREE, loader, particles, sound, getSave, onLove, onStateChange }) {
    this.scene = scene;
    this.THREE = THREE;
    this.loader = loader;
    this.particles = particles;
    this.sound = sound;
    this.getSave = getSave || (() => ({}));
    this.onLove = onLove || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.group = new THREE.Group();
    this.group.name = 'ballroom_pavilion';
    this.group.position.set(BALLROOM_ORIGIN.x, BALLROOM_ORIGIN.y, BALLROOM_ORIGIN.z);
    this.group.visible = false;
    scene.add(this.group);

    this.actorsGroup = new THREE.Group();
    this.actorsGroup.name = 'ballroom_actors';
    this.group.add(this.actorsGroup);

    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this.spotlights = [];
    this.chandelier = null;
    this.dancers = []; // [{ key, ref, personality, root, meta, animator, state, homeX, homeZ, x, z, targetX, targetZ, doorX, stayTimer, speed, phase, isPrincess }]
    this._pendingKeys = new Set();
    this._spawnCooldown = 0;
    this._targetCount = 14;
    this._pool = buildPool();
    this._active = false;
    this._entering = false;

    this._buildArchitecture();
  }

  _trackGeo(g) {
    this._sharedGeos.push(g);
    return g;
  }

  _trackMat(m) {
    this._sharedMats.push(m);
    return m;
  }

  _trackTex(t) {
    if (t) this._sharedTextures.push(t);
    return t;
  }

  _buildArchitecture() {
    const THREE = this.THREE;

    // Cream & gold marble dance floor
    const floorTex = this._trackTex(makeMarbleFloorTexture(THREE));
    const floorMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex || null,
        color: '#fff4e8',
        roughness: 0.42,
        metalness: 0.08,
      })
    );
    const floor = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(15.2, 0.24, 9.2)), floorMat);
    floor.position.set(0, -0.12, 0.0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Center gold medallion inlay
    const medTex = this._trackTex(makeMedallionTexture(THREE));
    const med = new THREE.Mesh(
      this._trackGeo(new THREE.CircleGeometry(3.1, 40)),
      this._trackMat(
        new THREE.MeshStandardMaterial({
          map: medTex || null,
          color: '#ffebf3',
          transparent: true,
          roughness: 0.36,
          metalness: 0.12,
        })
      )
    );
    med.rotation.x = -Math.PI / 2;
    med.position.set(0, 0.015, 0.15);
    med.receiveShadow = true;
    this.group.add(med);

    // Curved-feel blush & gold back wall + wainscot trim
    const wallTex = this._trackTex(makeBallroomWallTexture(THREE));
    const wallMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        map: wallTex || null,
        color: '#fff0f6',
        roughness: 0.85,
      })
    );
    const backWall = new THREE.Mesh(this._trackGeo(new THREE.PlaneGeometry(15.2, 5.6)), wallMat);
    backWall.position.set(0, 2.8, -3.55);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    // Side walls framing the glowing arched entrance doorways
    const sideMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#fce8f0', roughness: 0.82 }));
    [-7.35, 7.35].forEach((sx) => {
      const sWall = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.28, 5.6, 8.2)), sideMat);
      sWall.position.set(sx, 2.8, 0.25);
      sWall.receiveShadow = true;
      this.group.add(sWall);
    });

    const goldMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: '#f0c869', roughness: 0.3, metalness: 0.45 })
    );
    const crownTrim = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(15.2, 0.22, 0.3)), goldMat);
    crownTrim.position.set(0, 5.45, -3.45);
    this.group.add(crownTrim);

    // 5 tall arched windows along the back wall with velvet drapes
    const winGlassMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dceeff',
        emissive: '#ffe9b8',
        emissiveIntensity: 0.42,
        roughness: 0.2,
      })
    );
    const drapeMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: '#e98eb2', roughness: 0.85 })
    );
    [-4.8, -2.4, 0, 2.4, 4.8].forEach((wx) => {
      const wz = -3.42;
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 2.7, wz);
      // Use explicit yaw rather than lookAt so headless Node test stubs stay clean
      wGroup.rotation.y = Math.atan2(-wx, -wz) * 0.06;

      const pane = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(1.35, 2.6, 0.08)), winGlassMat);
      wGroup.add(pane);
      const arch = new THREE.Mesh(
        this._trackGeo(new THREE.CircleGeometry(0.675, 18, 0, Math.PI)),
        winGlassMat
      );
      arch.position.set(0, 1.3, 0.045);
      wGroup.add(arch);
      const frame = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(1.5, 0.12, 0.14)), goldMat);
      frame.position.set(0, -1.32, 0.04);
      wGroup.add(frame);
      const mullionV = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.055, 3.25, 0.06)), goldMat);
      mullionV.position.set(0, 0.32, 0.06);
      wGroup.add(mullionV);
      const mullionH = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(1.36, 0.055, 0.06)), goldMat);
      mullionH.position.set(0, 0.35, 0.06);
      wGroup.add(mullionH);
      const valance = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(1.86, 0.16, 0.22)), goldMat);
      valance.position.set(0, 1.98, 0.16);
      wGroup.add(valance);

      [-0.78, 0.78].forEach((dx) => {
        const drape = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.14, 0.21, 3.25, 10)), drapeMat);
        drape.position.set(dx, 0.24, 0.16);
        wGroup.add(drape);
        const tieback = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.17, 0.032, 8, 16)), goldMat);
        tieback.rotation.x = Math.PI / 2;
        tieback.position.set(dx, -0.35, 0.17);
        wGroup.add(tieback);
      });
      this.group.add(wGroup);
    });

    // Left & Right glowing arched doorways where characters enter and exit
    const portalMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff4cf',
        emissive: '#ffd984',
        emissiveIntensity: 0.55,
        roughness: 0.35,
      })
    );
    [-1, 1].forEach((side) => {
      const door = new THREE.Group();
      door.name = side < 0 ? 'ballroom_door_left' : 'ballroom_door_right';
      door.position.set(side * 7.12, 0, DOOR_Z);
      door.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const opening = new THREE.Mesh(this._trackGeo(new THREE.PlaneGeometry(1.9, 3.16)), portalMat);
      opening.position.set(0, 1.58, 0.02);
      door.add(opening);
      const transom = new THREE.Mesh(
        this._trackGeo(new THREE.CircleGeometry(0.95, 24, 0, Math.PI)),
        portalMat
      );
      transom.position.set(0, 3.15, 0.021);
      door.add(transom);
      const archTop = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.96, 0.12, 10, 22, Math.PI)), goldMat);
      archTop.position.set(0, 3.15, 0.05);
      door.add(archTop);
      [-0.96, 0.96].forEach((px) => {
        const pilaster = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.18, 3.16, 0.16)), goldMat);
        pilaster.position.set(px, 1.58, 0.05);
        door.add(pilaster);
      });
      this.group.add(door);
    });

    // Hanging rotating crystal chandelier
    const chandelier = new THREE.Group();
    chandelier.name = 'ballroom_chandelier';
    chandelier.position.set(0, 4.55, -0.15);
    const stem = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8)), goldMat);
    stem.position.y = 0.65;
    chandelier.add(stem);
    const ring = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(1.15, 0.06, 8, 28)), goldMat);
    ring.rotation.x = Math.PI / 2;
    chandelier.add(ring);
    const crystalMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fffbe0',
        emissive: '#ffe082',
        emissiveIntensity: 0.78,
        roughness: 0.15,
      })
    );
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2;
      const bulb = new THREE.Mesh(this._trackGeo(new THREE.OctahedronGeometry(0.16, 0)), crystalMat);
      bulb.position.set(Math.cos(ang) * 1.15, -0.1, Math.sin(ang) * 1.15);
      chandelier.add(bulb);
    }
    const core = new THREE.Mesh(this._trackGeo(new THREE.OctahedronGeometry(0.38, 0)), crystalMat);
    core.position.y = -0.35;
    chandelier.add(core);
    this.chandelier = chandelier;
    this.group.add(chandelier);

    // Optional warm PointLight guarded for headless test stubs
    if (typeof THREE.PointLight === 'function') {
      const warmLight = new THREE.PointLight('#ffecc4', 1.15, 22);
      warmLight.position.set(0, 4.2, 0.5);
      this.group.add(warmLight);
    }

    // Sweeping pastel floor spotlights adding disco/royal motion feel
    const spotColors = ['#ff9ec4', '#9ce6ff', '#ffe066', '#d7b5f7'];
    spotColors.forEach((col, idx) => {
      const spot = new THREE.Mesh(
        this._trackGeo(new THREE.CircleGeometry(1.15, 24)),
        this._trackMat(
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.18,
            depthWrite: false,
          })
        )
      );
      spot.rotation.x = -Math.PI / 2;
      spot.position.set((idx - 1.5) * 2.2, 0.025, 0.4);
      spot.userData = { phase: idx * 1.57 };
      this.group.add(spot);
      this.spotlights.push(spot);
    });
  }

  getActiveCount() {
    return this.dancers.length;
  }

  getInteractiveObjects() {
    return this.dancers.map((d) => d.root).filter(Boolean);
  }

  async enter() {
    this._active = true;
    this.group.visible = true;
    if (this._entering) return;
    this._entering = true;
    try {
      this._targetCount = 12 + Math.floor(Math.random() * 4); // 12–15 on entry, drifts between 10 and 20
      if (this.dancers.length < BALLROOM_MIN_ACTIVE) {
        const needed = Math.max(0, this._targetCount - this.dancers.length);
        // Seed initial dancers evenly across all 4 personality styles & categories
        const starters = this._pickInitialRoster(needed);
        await Promise.all(starters.map((ref) => this._spawnDancer(ref, { startOnFloor: true })));
      }
      this.refreshOutfitVisuals();
      this.onStateChange();
    } finally {
      this._entering = false;
    }
  }

  leave() {
    this._active = false;
    this.group.visible = false;
    // Free cloned dancer materials when returning to the dollhouse so 3 GB tablets reclaim GPU memory
    while (this.dancers.length > 0) {
      this._removeDancer(this.dancers.length - 1);
    }
    this.onStateChange();
  }

  _pickInitialRoster(count) {
    const out = [];
    const used = new Set(this.dancers.map((d) => d.key));
    const addFrom = (list, maxAdd) => {
      let added = 0;
      const shuffled = [...list].sort(() => Math.random() - 0.5);
      for (const ref of shuffled) {
        if (out.length >= count || added >= maxAdd) break;
        const k = getCharacterKey(ref);
        if (used.has(k)) continue;
        used.add(k);
        out.push(ref);
        added++;
      }
    };
    // Guarantee at least one representative of each of the 4 dance styles among starter princesses
    const desiredStyles = ['disco_bounce', 'royal_waltz', 'quirky_shuffle', 'slow_sway'];
    for (const st of desiredStyles) {
      if (out.length >= count) break;
      const match = this._pool.princesses.find(
        (ref) => !used.has(getCharacterKey(ref)) && getCharacterPersonality(ref).style === st
      );
      if (match) {
        used.add(getCharacterKey(match));
        out.push(match);
      }
    }
    addFrom(this._pool.princesses, 3);
    addFrom(this._pool.animals, 3);
    addFrom(this._pool.paw, 3);
    addFrom(this._pool.pokemon, count);
    return out.slice(0, count);
  }

  _pickNextVisitorRef() {
    const activeKeys = new Set(this.dancers.map((d) => d.key));
    const candidates = this._pool.all.filter(
      (r) => !activeKeys.has(getCharacterKey(r)) && !this._pendingKeys.has(getCharacterKey(r))
    );
    if (candidates.length === 0) return null;
    return pickRandom(candidates);
  }

  _pickSpotAwayFromOthers(preferredX = null, preferredZ = null) {
    let best = { x: 0, z: 0.2 };
    let bestScore = -1;
    for (let attempt = 0; attempt < 16; attempt++) {
      const x = preferredX !== null && attempt === 0
        ? preferredX
        : FLOOR_MIN_X + 0.6 + Math.random() * (FLOOR_MAX_X - FLOOR_MIN_X - 1.2);
      const z = preferredZ !== null && attempt === 0
        ? preferredZ
        : FLOOR_MIN_Z + 0.4 + Math.random() * (FLOOR_MAX_Z - FLOOR_MIN_Z - 0.8);
      let minDist = 999;
      for (const d of this.dancers) {
        const dist = Math.hypot(d.homeX - x, d.homeZ - z);
        if (dist < minDist) minDist = dist;
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        best = { x, z };
      }
      if (minDist >= 1.55) break;
    }
    return best;
  }

  async _spawnDancer(ref, { startOnFloor = false } = {}) {
    if (!ref || this.dancers.length + this._pendingKeys.size >= BALLROOM_MAX_ACTIVE) return null;
    const key = getCharacterKey(ref);
    if (this._pendingKeys.has(key) || this.dancers.some((d) => d.key === key)) return null;
    this._pendingKeys.add(key);

    try {
      const loaded = await this.loader.loadCharacter(ref);
      if (!loaded?.group || !this._active) return null;
      const personality = getCharacterPersonality(ref);
      const isPrincess = ref.kind === 'princess';
      const spot = this._pickSpotAwayFromOthers();
      const side = Math.random() < 0.5 ? -1 : 1;
      const doorX = side * DOOR_X;

      const root = loaded.group;
      root.userData = {
        interactKind: isPrincess ? 'ballroom_princess' : 'ballroom_guest',
        action: isPrincess ? 'ballroom_twirl_princess' : 'ballroom_bounce_guest',
        charKey: key,
        isPrincess,
        princessId: isPrincess ? ref.id : null,
        danceStyle: personality.style,
      };
      const startX = startOnFloor ? spot.x : doorX;
      const startZ = startOnFloor ? spot.z : DOOR_Z + (Math.random() - 0.5) * 0.6;
      root.position.set(startX, 0, startZ);
      this.actorsGroup.add(root);

      const animator = new ActorAnimator(root, loaded, this.THREE);
      animator.setBallroomDance(personality);
      animator.setBasePosition(startX, 0, startZ);

      // Preserve Bedroom dress accent & accessories for every princess!
      if (isPrincess) {
        const outfit = getOutfitForPrincess(this.getSave(), ref.id);
        attachOutfitAndAccessories(loaded, outfit, this.THREE);
        animator.setHoldingWand(Boolean(outfit.accessories?.includes('sparkly_wand')));
      }

      const dancer = {
        key,
        ref,
        isPrincess,
        personality,
        root,
        meta: loaded,
        animator,
        state: startOnFloor ? 'dancing' : 'entering',
        homeX: spot.x,
        homeZ: spot.z,
        x: startX,
        z: startZ,
        targetX: spot.x,
        targetZ: spot.z,
        doorX,
        speed: 1.55 + Math.random() * 0.45,
        stayTimer: 14 + Math.random() * 20,
        phase: Math.random() * Math.PI * 2,
      };
      this.dancers.push(dancer);
      this.onStateChange();
      return dancer;
    } catch {
      return null;
    } finally {
      this._pendingKeys.delete(key);
    }
  }

  _removeDancer(index) {
    const d = this.dancers[index];
    if (!d) return;
    if (d.animator) d.animator.dispose();
    if (d.isPrincess && d.meta) {
      attachOutfitAndAccessories(d.meta, { dressAccent: 'original', accessories: [] }, this.THREE);
      disposeClonedMaterials(d.root);
    }
    if (d.root?.parent) d.root.parent.remove(d.root);
    this.dancers.splice(index, 1);
    this.onStateChange();
  }

  refreshOutfitVisuals() {
    const save = this.getSave();
    for (const d of this.dancers) {
      if (!d.isPrincess || !d.meta) continue;
      const outfit = getOutfitForPrincess(save, d.ref.id);
      attachOutfitAndAccessories(d.meta, outfit, this.THREE);
      if (d.animator) {
        d.animator.setHoldingWand(Boolean(outfit.accessories?.includes('sparkly_wand')));
      }
    }
  }

  tapActor(node) {
    if (!node) return false;
    const key = node.userData?.charKey;
    const dancer = this.dancers.find((d) => d.key === key || d.root === node);
    if (!dancer) return false;

    const worldPos = {
      x: BALLROOM_ORIGIN.x + dancer.x,
      y: BALLROOM_ORIGIN.y + 1.05,
      z: BALLROOM_ORIGIN.z + dancer.z + 0.12,
    };
    if (dancer.isPrincess) {
      dancer.animator?.triggerTwirl(0.95);
      this.sound?.playWave?.();
      this.particles?.burst?.(worldPos, { count: 14, kind: 'sparkle', spread: 0.78, lift: 1.9 });
      this.onLove?.(dancer.key, 2);
      return true;
    }
    dancer.animator?.triggerBounce(0.68);
    dancer.animator?.triggerDance(1.2);
    this.sound?.playLoveHeart?.();
    this.particles?.burst?.(worldPos, { count: 10, kind: 'heart', spread: 0.65, lift: 1.6 });
    return true;
  }

  update(dt, elapsed, activeRoomId) {
    if (activeRoomId !== 'ballroom' && !this._active) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));

    // Rotate chandelier & sweep pastel spotlights across the marble floor
    if (this.chandelier) {
      this.chandelier.rotation.y = elapsed * 0.28;
    }
    this.spotlights.forEach((spot, idx) => {
      const ph = spot.userData.phase || idx;
      spot.position.x = Math.sin(elapsed * 0.55 + ph) * 4.2;
      spot.position.z = Math.cos(elapsed * 0.42 + ph * 1.3) * 1.85 + 0.2;
    });

    // Autonomous crowd sizing: drift smoothly between 10 and 20 active models
    this._spawnCooldown -= safeDt;
    if (this._spawnCooldown <= 0) {
      const total = this.dancers.length + this._pendingKeys.size;
      if (total < BALLROOM_MIN_ACTIVE) {
        const ref = this._pickNextVisitorRef();
        if (ref) this._spawnDancer(ref, { startOnFloor: false });
        this._spawnCooldown = 0.8;
      } else if (total < BALLROOM_MAX_ACTIVE && Math.random() < 0.55) {
        const ref = this._pickNextVisitorRef();
        if (ref) this._spawnDancer(ref, { startOnFloor: false });
        this._spawnCooldown = 4.2 + Math.random() * 4.5;
      } else {
        this._spawnCooldown = 3.5;
      }
    }

    // Update each dancer's state machine, steering, separation, and personality dance step
    for (let idx = this.dancers.length - 1; idx >= 0; idx--) {
      const d = this.dancers[idx];
      if (d.state === 'entering') {
        const dx = d.targetX - d.x;
        const dz = d.targetZ - d.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.14) {
          d.x = d.targetX;
          d.z = d.targetZ;
          d.state = 'dancing';
          d.animator?.setBaseRotationY(0);
        } else {
          const step = Math.min(dist, d.speed * safeDt);
          d.x += (dx / dist) * step;
          d.z += (dz / dist) * step;
          d.animator?.setBaseRotationY(Math.atan2(dx, dz));
        }
        d.animator?.setBasePosition(d.x, Math.abs(Math.sin(elapsed * 8.5 + d.phase)) * 0.04, d.z);
      } else if (d.state === 'exiting') {
        const dx = d.doorX - d.x;
        const dz = DOOR_Z - d.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          this._removeDancer(idx);
          continue;
        }
        const step = Math.min(dist, d.speed * safeDt);
        d.x += (dx / dist) * step;
        d.z += (dz / dist) * step;
        d.animator?.setBaseRotationY(Math.atan2(dx, dz));
        d.animator?.setBasePosition(d.x, Math.abs(Math.sin(elapsed * 8.5 + d.phase)) * 0.04, d.z);
      } else {
        // Dancing in place around homeX/homeZ with personality-driven step & gentle drift
        d.stayTimer -= safeDt;
        const dancingCount = this.dancers.filter((x) => x.state === 'dancing').length;
        if (d.stayTimer <= 0 && dancingCount > BALLROOM_MIN_ACTIVE) {
          d.state = 'exiting';
          d.doorX = (d.x < 0 ? -1 : 1) * DOOR_X;
        } else {
          const step = computeBallroomDanceStep(d.personality.style, elapsed, d.phase);
          d.x = d.homeX + step.dx;
          d.z = d.homeZ + step.dz;
          d.animator?.setBasePosition(d.x, step.dy, d.z);
          d.animator?.setBaseRotationY(step.yawOffset);
        }
      }
      d.animator?.update(safeDt, elapsed);
    }
  }

  dispose() {
    for (let i = this.dancers.length - 1; i >= 0; i--) {
      this._removeDancer(i);
    }
    this._sharedGeos.forEach((g) => g.dispose?.());
    this._sharedMats.forEach((m) => m.dispose?.());
    this._sharedTextures.forEach((t) => t.dispose?.());
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this.spotlights = [];
    this.scene.remove(this.group);
  }
}

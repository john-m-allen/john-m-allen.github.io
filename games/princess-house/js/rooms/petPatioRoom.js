/* Pet Patio Room controller: sunny fenced lawn, 2nd visiting friend cushion, fetch ball + color basket, bubble bottle, fence pet brush, rest bed & reaction-only characters. */
import { getCharacterByRef, getCharacterKey } from '../core/assetManifest.js';
import { PET_PATIO_BALL_COLORS, getOutfitForPrincess, getPrincessForRoom } from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

function makeHitCollider(THREE, w, h, d, hitMat, meta, yOffset = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, hitMat);
  mesh.position.set(0, yOffset, 0);
  mesh.visible = true;
  mesh.userData = { ...meta, isHitCollider: true };
  return mesh;
}

function makeBadgeTexture(THREE, text, bg = '#fff7fb', fg = '#633452', border = '#ff9ec4') {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 96);
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.roundRect(10, 12, 236, 72, 32);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = '800 42px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text).slice(0, 11), 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeZzzTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 128, 128);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.font = '900 84px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('Z', 64, 68);
  ctx.fillStyle = '#7ea8f5';
  ctx.fillText('Z', 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PetPatioRoomController {
  constructor({ scene, THREE, loader, anchors, particles, sound, getSave, persist, onLove, onStateChange }) {
    this.scene = scene;
    this.THREE = THREE;
    this.loader = loader;
    this.anchors = anchors;
    this.particles = particles;
    this.sound = sound;
    this.getSave = getSave;
    this.persist = persist;
    this.onLove = onLove;
    this.onStateChange = onStateChange || (() => {});

    this.group = new THREE.Group();
    this.group.name = 'pet_patio_actors';
    scene.add(this.group);

    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = this._trackMat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    this.visitorRoot = null;
    this.visitorAnimator = null;
    this.visitorToken = 0;

    this.ballMesh = null;
    this.ballVelY = 0;
    this.ballBounceTimer = 0;
    this.bubbles = [];

    this.ballColorMeshes = [];
    this.bubbleBottleGroup = null;
    this.petBrushGroup = null;
    this.brushRestPos = { x: 8.05, y: 0.86, z: -1.58 };
    this.brushDragging = false;
    this.brushHintTimer = 0;
    this._brushCooldowns = { buddy: 0, visitor: 0 };
    this._brushHitCount = 0;
    this.zzzSprites = [];
    this._zzzTex = null;
    this._zzzGeo = null;
    this._zzzSpawnTimer = 0;
    this.isSleeping = false;
    this.restBedProp = null;
    this.buddyCushionGroup = null;
    this.visitorCushionGroup = null;
    this.propColliders = [];

    this._buildFetchBall();
    this._buildBallBasket();
    this._buildBubbleBottle();
    this._buildPetBrush();
    this._buildRestBedProp();
    this._buildBuddyCushion();
    this._buildVisitorCushion();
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

  _buildFetchBall() {
    const THREE = this.THREE;
    const save = this.getSave();
    const color = save.petPatio?.ballColor || PET_PATIO_BALL_COLORS[0];
    const ball = new THREE.Group();
    ball.name = 'pet_patio_ball';
    const bPos = this.anchors.petPatioBall;
    ball.position.set(bPos.x, bPos.y, bPos.z);
    const meta = { interactKind: 'patio_ball', action: 'pet_patio_toss_ball' };
    ball.userData = { ...meta };

    const sphereMat = this._trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 }));
    const sphere = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.18, 16, 14)), sphereMat);
    sphere.castShadow = true;
    ball.add(sphere);

    const stripe = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.182, 0.025, 8, 20)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffe066', roughness: 0.45 }))
    );
    stripe.rotation.x = Math.PI / 2;
    ball.add(stripe);

    const col = makeHitCollider(THREE, 0.48, 0.48, 0.48, this._hitMat, meta, 0.0);
    col.name = 'pet_patio_ball_collider';
    this._trackGeo(col.geometry);
    ball.add(col);
    this.propColliders.push(col);

    this.ballSphereMat = sphereMat;
    this.ballMesh = ball;
    this.group.add(ball);
  }

  _buildBallBasket() {
    const THREE = this.THREE;
    // Woven pastel toy basket with 5 mini colored balls tucked on the left-front lawn
    const basket = new THREE.Group();
    basket.name = 'pet_patio_ball_basket';
    basket.position.set(6.72, 0.16, 1.06);
    const rimMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#f0cfa0', roughness: 0.85 }));
    const base = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.56, 0.48, 0.10, 20)), rimMat);
    base.position.y = 0.05;
    base.scale.set(1.26, 1, 0.80);
    base.receiveShadow = true;
    basket.add(base);
    this.group.add(basket);

    const activeColor = this.getSave().petPatio?.ballColor || PET_PATIO_BALL_COLORS[0];
    PET_PATIO_BALL_COLORS.forEach((colHex, idx) => {
      const mini = new THREE.Group();
      const angle = (idx - 2) * 0.24;
      const mx = 6.72 + Math.sin(angle) * 0.92;
      const my = 0.26;
      const mz = 1.06 - Math.cos(angle) * 0.02 + (idx % 2) * 0.18;
      mini.name = `pet_patio_ball_color_${idx}`;
      mini.position.set(mx, my, mz);
      const meta = {
        interactKind: 'patio_ball_color',
        action: 'pet_patio_select_ball_color',
        color: colHex,
      };
      mini.userData = { ...meta, baseY: my };

      const mat = this._trackMat(
        new THREE.MeshStandardMaterial({
          color: colHex,
          emissive: colHex,
          emissiveIntensity: colHex === activeColor ? 0.45 : 0.06,
          roughness: 0.38,
        })
      );
      const ball = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.105, 12, 10)), mat);
      ball.castShadow = true;
      mini.add(ball);

      const col = makeHitCollider(THREE, 0.26, 0.30, 0.26, this._hitMat, meta, 0.0);
      col.name = `pet_patio_ball_color_collider_${idx}`;
      this._trackGeo(col.geometry);
      mini.add(col);
      this.propColliders.push(col);

      mini.userData.ballMat = mat;
      this.ballColorMeshes.push(mini);
      this.group.add(mini);
    });
    this._syncBallColorHighlights();
  }

  _syncBallColorHighlights() {
    const activeColor = this.getSave().petPatio?.ballColor || PET_PATIO_BALL_COLORS[0];
    this.ballColorMeshes.forEach((mini) => {
      const active = mini.userData.color === activeColor;
      mini.position.y = mini.userData.baseY + (active ? 0.055 : 0);
      if (mini.userData.ballMat) {
        mini.userData.ballMat.emissiveIntensity = active ? 0.5 : 0.06;
      }
    });
  }

  _buildBubbleBottle() {
    const THREE = this.THREE;
    const grp = new THREE.Group();
    grp.name = 'pet_patio_bubble_bottle';
    grp.position.set(8.42, 0.16, 1.28);
    const meta = { interactKind: 'patio_bubble_bottle', action: 'pet_patio_blow_bubbles' };
    grp.userData = { ...meta };

    const bottle = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 0.34, 14)),
      this._trackMat(
        new THREE.MeshStandardMaterial({
          color: '#b8e8ff',
          emissive: '#8fd5ff',
          emissiveIntensity: 0.25,
          roughness: 0.2,
          transparent: true,
          opacity: 0.88,
        })
      )
    );
    bottle.position.y = 0.17;
    bottle.castShadow = true;
    grp.add(bottle);

    const wand = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.085, 0.02, 8, 16)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.4 }))
    );
    wand.position.set(0, 0.46, 0);
    grp.add(wand);

    const stem = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.4 }))
    );
    stem.position.set(0, 0.36, 0);
    grp.add(stem);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Bubbles', '#e9f7ff', '#21557a', '#8fd5ff'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.17)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.64, 0.04);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.46, 0.72, 0.42, this._hitMat, meta, 0.34);
    col.name = 'pet_patio_bubble_bottle_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.bubbleBottleGroup = grp;
    this.group.add(grp);
  }

  _buildPetBrush() {
    const THREE = this.THREE;
    // Cute pastel pet brush hanging on the back picket fence
    const grp = new THREE.Group();
    grp.name = 'pet_patio_brush';
    grp.position.set(8.05, 0.86, -1.58);
    const meta = { interactKind: 'patio_brush', action: 'pet_patio_brush_friends' };
    grp.userData = { ...meta };

    const head = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.10)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.48 }))
    );
    head.position.y = 0.08;
    head.castShadow = true;
    grp.add(head);

    const bristles = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.08)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8ee', roughness: 0.92 }))
    );
    bristles.position.set(0, 0.08, 0.07);
    grp.add(bristles);

    const handle = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.28, 10)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.46 }))
    );
    handle.position.y = -0.14;
    grp.add(handle);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Brush', '#ffeaf4', '#8f2c5b', '#ff9ec4'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.17)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.30, 0.06);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.62, 0.82, 0.42, this._hitMat, meta, 0.06);
    col.name = 'pet_patio_brush_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.petBrushGroup = grp;
    this.group.add(grp);
  }

  _buildRestBedProp() {
    const THREE = this.THREE;
    const grp = new THREE.Group();
    grp.name = 'pet_patio_rest_bed';
    const bPos = this.anchors.petPatioBed;
    grp.position.set(bPos.x, bPos.y, bPos.z);
    const meta = { interactKind: 'patio_rest_bed', action: 'pet_patio_rest' };
    grp.userData = { ...meta };

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Rest', '#fff8df', '#8c5a00', '#ffd966'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.44, 0.16)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.46, 0.24);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.92, 0.56, 0.88, this._hitMat, meta, 0.30);
    col.name = 'pet_patio_rest_bed_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.restBedProp = grp;
    this.group.add(grp);
  }

  _buildBuddyCushion() {
    const THREE = this.THREE;
    // Dedicated 1st friend cushion beside the main buddy slot so BOTH pets are easily swappable
    const grp = new THREE.Group();
    grp.name = 'pet_patio_buddy_cushion';
    grp.position.set(7.52, 0.16, 1.72);
    const meta = { interactKind: 'patio_buddy_cushion', action: 'pet_patio_swap_buddy' };
    grp.userData = { ...meta };

    const pad = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 20)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#b8e8ff', roughness: 0.82 }))
    );
    pad.position.y = 0.07;
    pad.castShadow = true;
    pad.receiveShadow = true;
    grp.add(pad);

    const ring = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.33, 0.024, 8, 22)),
      this._trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffd966',
          emissive: '#ffb300',
          emissiveIntensity: 0.35,
          roughness: 0.4,
        })
      )
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.145;
    grp.add(ring);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Pet 1', '#eaf7ff', '#21557a', '#7ec8f2'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.17)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.36, 0.10);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.76, 0.46, 0.72, this._hitMat, meta, 0.22);
    col.name = 'pet_patio_buddy_cushion_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.buddyCushionGroup = grp;
    this.group.add(grp);
  }

  _buildVisitorCushion() {
    const THREE = this.THREE;
    // Dedicated 2nd friend cushion beside the visiting slot so swapping never steals taps from characters
    const grp = new THREE.Group();
    grp.name = 'pet_patio_visitor_cushion';
    grp.position.set(9.52, 0.16, 1.48);
    const meta = { interactKind: 'patio_visitor_cushion', action: 'pet_patio_swap_visitor' };
    grp.userData = { ...meta };

    const pad = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 20)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#d8c2ff', roughness: 0.82 }))
    );
    pad.position.y = 0.07;
    pad.castShadow = true;
    pad.receiveShadow = true;
    grp.add(pad);

    const ring = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.33, 0.024, 8, 22)),
      this._trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffd966',
          emissive: '#ffb300',
          emissiveIntensity: 0.35,
          roughness: 0.4,
        })
      )
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.145;
    grp.add(ring);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Pet 2', '#f5efff', '#553285', '#c3a1f7'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.17)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.36, 0.10);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.78, 0.46, 0.72, this._hitMat, meta, 0.22);
    col.name = 'pet_patio_visitor_cushion_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.visitorCushionGroup = grp;
    this.group.add(grp);
  }

  async syncFromSave() {
    const save = this.getSave();
    const visitorRef = save.petPatio?.visitingFriend || { kind: 'pokemon', id: '133' };
    if (this.ballSphereMat && save.petPatio?.ballColor) {
      this.ballSphereMat.color.set(save.petPatio.ballColor);
    }
    this._syncBallColorHighlights();
    await Promise.all([
      this.setPrincess(getPrincessForRoom(save, 'pet_patio'), { silent: true }),
      this.setBuddy(save.activeBuddy, { silent: true }),
      this.setVisitor(visitorRef, { silent: true }),
    ]);
  }

  async setPrincess(princessId, { silent = false } = {}) {
    const token = ++this.princessToken;
    const loaded = await this.loader.loadCharacter({ kind: 'princess', id: princessId });
    if (token !== this.princessToken) return;
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (this.princessRoot) this.group.remove(this.princessRoot);

    this.princessMeta = loaded;
    this.princessRoot = loaded.group;
    this.princessRoot.userData = {
      interactKind: 'patio_princess',
      action: 'pet_patio_react_princess',
      princessId,
    };
    this.princessRoot.position.set(
      this.anchors.petPatioPrincess.x,
      this.anchors.petPatioPrincess.y,
      this.anchors.petPatioPrincess.z
    );
    this.princessRoot.rotation.y = 0.36;
    this.group.add(this.princessRoot);
    this.princessAnimator = new ActorAnimator(this.princessRoot, loaded, this.THREE);
    this.refreshOutfitVisuals();
    if (!silent) {
      this.princessAnimator.triggerWave(0.9);
      this.sound.playTap();
    }
  }

  refreshOutfitVisuals() {
    if (!this.princessMeta) return;
    const pid = this.princessRoot?.userData?.princessId || getPrincessForRoom(this.getSave(), 'pet_patio');
    const outfit = getOutfitForPrincess(this.getSave(), pid);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
  }

  async setBuddy(buddyRef, { silent = false } = {}) {
    const token = ++this.buddyToken;
    const charData = getCharacterByRef(buddyRef);
    const camPos = defaultRoomRegistry.getRoom('pet_patio')?.camera?.pos || [8.05, 2.35, 5.95];
    const buddyYaw = computeFacingYaw(
      this.anchors.petPatioBuddy,
      this.anchors.petPatioPrincess,
      { x: camPos[0], y: camPos[1], z: camPos[2] },
      { camBlend: 0.45 }
    );
    if (buddyRef?.kind === 'animal' && buddyRef?.id === 'bunny') {
      if (this.buddyAnimator) this.buddyAnimator.dispose();
      if (this.buddyRoot) {
        if (this.buddyRoot.userData?.isPlaceholder) disposeObjectTree(this.buddyRoot);
        this.group.remove(this.buddyRoot);
      }
      const ph = buildFallbackCreature(charData, this.THREE, { isLoadingBunny: true });
      ph.position.set(this.anchors.petPatioBuddy.x, this.anchors.petPatioBuddy.y, this.anchors.petPatioBuddy.z);
      ph.rotation.y = buddyYaw;
      ph.userData = {
        interactKind: 'patio_buddy',
        action: 'pet_patio_react_buddy',
        buddyRef,
        isPlaceholder: true,
      };
      this.buddyRoot = ph;
      this.group.add(ph);
      this.buddyAnimator = new ActorAnimator(ph, { isLoadingPlaceholder: true }, this.THREE);
    }

    const loaded = await this.loader.loadCharacter(buddyRef);
    if (token !== this.buddyToken) return;
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.buddyRoot) {
      if (this.buddyRoot.userData?.isPlaceholder) disposeObjectTree(this.buddyRoot);
      this.group.remove(this.buddyRoot);
    }

    this.buddyRoot = loaded.group;
    this.buddyRoot.userData = {
      interactKind: 'patio_buddy',
      action: 'pet_patio_react_buddy',
      buddyRef,
    };
    if (buddyRef?.kind === 'pokemon') this.buddyRoot.scale.multiplyScalar(1.24);
    this.buddyRoot.position.set(
      this.anchors.petPatioBuddy.x,
      this.anchors.petPatioBuddy.y,
      this.anchors.petPatioBuddy.z
    );
    this.buddyRoot.rotation.y = buddyYaw;
    this.group.add(this.buddyRoot);
    this.buddyAnimator = new ActorAnimator(this.buddyRoot, loaded, this.THREE);
    if (!silent) {
      this.buddyAnimator.triggerBounce(0.6);
      this.sound.playTap();
    }
  }

  async setVisitor(visitorRef, { silent = false } = {}) {
    const token = ++this.visitorToken;
    const charData = getCharacterByRef(visitorRef);
    const camPos = defaultRoomRegistry.getRoom('pet_patio')?.camera?.pos || [8.05, 2.35, 5.95];
    const visitorYaw = computeFacingYaw(
      this.anchors.petPatioVisitor,
      this.anchors.petPatioPrincess,
      { x: camPos[0], y: camPos[1], z: camPos[2] },
      { camBlend: 0.45 }
    );
    if (visitorRef?.kind === 'animal' && visitorRef?.id === 'bunny') {
      if (this.visitorAnimator) this.visitorAnimator.dispose();
      if (this.visitorRoot) {
        if (this.visitorRoot.userData?.isPlaceholder) disposeObjectTree(this.visitorRoot);
        this.group.remove(this.visitorRoot);
      }
      const ph = buildFallbackCreature(charData, this.THREE, { isLoadingBunny: true });
      ph.position.set(this.anchors.petPatioVisitor.x, this.anchors.petPatioVisitor.y, this.anchors.petPatioVisitor.z);
      ph.rotation.y = visitorYaw;
      ph.userData = {
        interactKind: 'patio_visitor',
        action: 'pet_patio_react_visitor',
        visitorRef,
        isPlaceholder: true,
      };
      this.visitorRoot = ph;
      this.group.add(ph);
      this.visitorAnimator = new ActorAnimator(ph, { isLoadingPlaceholder: true }, this.THREE);
    }

    const loaded = await this.loader.loadCharacter(visitorRef);
    if (token !== this.visitorToken) return;
    if (this.visitorAnimator) this.visitorAnimator.dispose();
    if (this.visitorRoot) {
      if (this.visitorRoot.userData?.isPlaceholder) disposeObjectTree(this.visitorRoot);
      this.group.remove(this.visitorRoot);
    }

    this.visitorRoot = loaded.group;
    this.visitorRoot.userData = {
      interactKind: 'patio_visitor',
      action: 'pet_patio_react_visitor',
      visitorRef,
    };
    if (visitorRef?.kind === 'pokemon') this.visitorRoot.scale.multiplyScalar(1.24);
    else if (visitorRef?.kind === 'princess') this.visitorRoot.scale.multiplyScalar(0.84);
    this.visitorRoot.position.set(
      this.anchors.petPatioVisitor.x,
      this.anchors.petPatioVisitor.y,
      this.anchors.petPatioVisitor.z
    );
    this.visitorRoot.rotation.y = visitorYaw;
    this.group.add(this.visitorRoot);
    this.visitorAnimator = new ActorAnimator(this.visitorRoot, loaded, this.THREE);

    if (!silent) {
      const save = this.getSave();
      if (!save.petPatio) save.petPatio = { visitingFriend: visitorRef, ballColor: '#ff9ec4', treatCount: 0 };
      save.petPatio.visitingFriend = visitorRef;
      this.persist();
      this.visitorAnimator.triggerBounce(0.75);
      this.sound.playLoveHeart();
      this.particles.burst(
        { x: this.anchors.petPatioVisitor.x, y: this.anchors.petPatioVisitor.y + 0.65, z: this.anchors.petPatioVisitor.z },
        { count: 14, kind: 'sparkle', spread: 0.7, lift: 1.7 }
      );
      this.onStateChange();
    }
  }

  selectBallColor(colorHex) {
    if (!PET_PATIO_BALL_COLORS.includes(colorHex)) return;
    const save = this.getSave();
    if (!save.petPatio) save.petPatio = { visitingFriend: { kind: 'pokemon', id: '133' }, ballColor: colorHex, treatCount: 0 };
    save.petPatio.ballColor = colorHex;
    this.persist();
    if (this.ballSphereMat) this.ballSphereMat.color.set(colorHex);
    this._syncBallColorHighlights();
    this.ballBounceTimer = 1.15;
    this.ballVelY = 2.8;
    this.sound.playBallBounce();
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.65);
    if (this.visitorAnimator) this.visitorAnimator.triggerBounce(0.65);
  }

  tossBall() {
    const save = this.getSave();
    const curIdx = PET_PATIO_BALL_COLORS.indexOf(save.petPatio?.ballColor || '#ff9ec4');
    const nextColor = PET_PATIO_BALL_COLORS[(curIdx + 1) % PET_PATIO_BALL_COLORS.length];
    if (!save.petPatio) save.petPatio = { visitingFriend: { kind: 'pokemon', id: '133' }, ballColor: nextColor, treatCount: 0 };
    save.petPatio.ballColor = nextColor;
    this.persist();

    if (this.ballSphereMat) this.ballSphereMat.color.set(nextColor);
    this._syncBallColorHighlights();
    this.ballBounceTimer = 1.45;
    this.ballVelY = 3.2;
    this.sound.playBallBounce();

    if (this.buddyAnimator) this.buddyAnimator.triggerDance(1.5);
    if (this.visitorAnimator) this.visitorAnimator.triggerDance(1.6);
    if (this.princessAnimator) this.princessAnimator.triggerWave(0.8);
    this.particles.burst(
      { x: this.anchors.petPatioBall.x, y: this.anchors.petPatioBall.y + 0.35, z: this.anchors.petPatioBall.z },
      { count: 10, kind: 'sparkle', spread: 0.6, lift: 1.5 }
    );
    this.onLove(getCharacterKey(save.activeBuddy), 4);
    if (save.petPatio.visitingFriend) {
      this.onLove(getCharacterKey(save.petPatio.visitingFriend), 4);
    }
  }

  blowBubbles() {
    const THREE = this.THREE;
    const cols = ['#d7f3ff', '#ffe6f6', '#e9dbff', '#fff8cc'];
    for (let i = 0; i < 6; i++) {
      if (this.bubbles.length >= 16) break;
      const r = 0.14 + Math.random() * 0.08;
      const mat = new THREE.MeshStandardMaterial({
        color: cols[i % cols.length],
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.66,
        emissive: cols[(i + 1) % cols.length],
        emissiveIntensity: 0.25,
      });
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
      bubble.position.set(
        this.anchors.petPatioPrincess.x + 0.3 + Math.random() * 2.2,
        0.9 + Math.random() * 0.6,
        0.3 + (Math.random() - 0.5) * 0.9
      );
      bubble.userData = {
        interactKind: 'patio_bubble',
        action: 'pet_patio_pop_bubble',
        phase: Math.random() * Math.PI * 2,
        riseSpeed: 0.32 + Math.random() * 0.24,
        life: 8.5,
      };
      this.group.add(bubble);
      this.bubbles.push(bubble);
    }
    this.sound.playBubblePop();
    if (this.princessAnimator) this.princessAnimator.triggerWave(0.8);
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.55);
    if (this.visitorAnimator) this.visitorAnimator.triggerBounce(0.55);
  }

  popBubble(bubbleObj) {
    const idx = this.bubbles.indexOf(bubbleObj);
    if (idx < 0) return false;
    const pos = bubbleObj.position.clone();
    this.group.remove(bubbleObj);
    disposeObjectTree(bubbleObj);
    this.bubbles.splice(idx, 1);

    this.sound.playBubblePop();
    this.particles.burst({ x: pos.x, y: pos.y, z: pos.z }, { count: 14, kind: 'sparkle', spread: 0.55, lift: 1.4 });
    this.onLove(getCharacterKey(this.getSave().activeBuddy), 3);
    return true;
  }

  getBrushObject() {
    return this.petBrushGroup;
  }

  startBrushDrag() {
    this.brushDragging = true;
    this._brushHitCount = 0;
    if (this.petBrushGroup) {
      this.petBrushGroup.scale.setScalar(1.22);
      this.petBrushGroup.rotation.z = -0.32;
    }
    this.sound.playTap();
  }

  moveBrushTo(worldPos) {
    if (!this.brushDragging || !this.petBrushGroup || !worldPos) return false;
    // Clamp gently inside the sunny patio lawn
    const bx = Math.max(6.2, Math.min(9.9, worldPos.x));
    const bz = Math.max(-1.45, Math.min(1.55, worldPos.z));
    this.petBrushGroup.position.set(bx, 0.78, bz);
    this.petBrushGroup.rotation.z = -0.3 + Math.sin(bx * 10 + bz * 6) * 0.25;

    let groomedAny = false;
    const targets = [
      { key: 'buddy', pos: this.anchors.petPatioBuddy, anim: this.buddyAnimator, ref: this.getSave().activeBuddy },
      { key: 'visitor', pos: this.anchors.petPatioVisitor, anim: this.visitorAnimator, ref: this.getSave().petPatio?.visitingFriend },
    ];
    for (const t of targets) {
      if (!t.pos || this._brushCooldowns[t.key] > 0) continue;
      const dist = Math.hypot(bx - t.pos.x, bz - t.pos.z);
      if (dist <= 0.78) {
        this._brushCooldowns[t.key] = 0.55;
        this._brushHitCount += 1;
        this.isSleeping = false;
        if (t.anim?.triggerGroom) t.anim.triggerGroom(0.75);
        this.sound.playLoveHeart();
        this.particles.burst(
          { x: t.pos.x, y: t.pos.y + 0.72, z: t.pos.z },
          { count: 10, kind: 'heart', spread: 0.65, lift: 1.55 }
        );
        if (t.ref) this.onLove(getCharacterKey(t.ref), 3);
        const save = this.getSave();
        if (!save.petPatio) save.petPatio = { visitingFriend: { kind: 'pokemon', id: '133' }, ballColor: '#ff9ec4', treatCount: 0 };
        save.petPatio.treatCount = (save.petPatio.treatCount || 0) + 1;
        this.persist();
        groomedAny = true;
      }
    }
    return groomedAny;
  }

  endBrushDrag() {
    this.brushDragging = false;
    if (this.petBrushGroup) {
      this.petBrushGroup.scale.setScalar(1);
      this.petBrushGroup.rotation.set(0, 0, 0);
      this.petBrushGroup.position.set(this.brushRestPos.x, this.brushRestPos.y, this.brushRestPos.z);
    }
    const hadGroom = this._brushHitCount > 0;
    this._brushHitCount = 0;
    return hadGroom;
  }

  brushFriends() {
    // Gentle visual nudge when tapped instead of dragged (drag brush over a pet to groom!)
    this.brushHintTimer = 0.85;
    this.sound.playTap();
    if (this.petBrushGroup) {
      this.particles.burst(
        { x: this.brushRestPos.x, y: this.brushRestPos.y + 0.25, z: this.brushRestPos.z + 0.15 },
        { count: 8, kind: 'sparkle', spread: 0.45, lift: 1.1 }
      );
    }
  }

  _spawnZzzSprite(pos) {
    const THREE = this.THREE;
    if (!this._zzzTex) this._zzzTex = this._trackTex(makeZzzTexture(THREE));
    if (!this._zzzTex) return;
    if (!this._zzzGeo) this._zzzGeo = this._trackGeo(new THREE.PlaneGeometry(0.28, 0.28));
    const mat = new THREE.MeshBasicMaterial({
      map: this._zzzTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const sprite = new THREE.Mesh(this._zzzGeo, mat);
    sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.22,
      pos.y + 0.56,
      pos.z + 0.18
    );
    sprite.userData = {
      life: 2.1,
      maxLife: 2.1,
      phase: Math.random() * Math.PI * 2,
      driftX: (Math.random() - 0.5) * 0.18,
    };
    this.group.add(sprite);
    this.zzzSprites.push(sprite);
  }

  cozyRest() {
    // Real cozy sleep animation on both pets with floating Zzz sprites!
    this.isSleeping = true;
    this._zzzSpawnTimer = 0.1;
    this.sound.playBloomChime();
    if (this.buddyAnimator?.setSleeping) this.buddyAnimator.setSleeping(true, 10.0);
    if (this.visitorAnimator?.setSleeping) this.visitorAnimator.setSleeping(true, 10.0);
    this._spawnZzzSprite(this.anchors.petPatioBuddy);
    this._spawnZzzSprite(this.anchors.petPatioVisitor);
    this.onLove(getCharacterKey(this.getSave().activeBuddy), 4);
  }

  tapPrincess() {
    if (this.princessAnimator) {
      this.princessAnimator.triggerWave(1.0);
      this.princessAnimator.triggerBounce(0.45);
    }
    this.sound.playWave();
  }

  tapBuddy() {
    this.isSleeping = false;
    if (this.buddyAnimator) {
      this.buddyAnimator.triggerBounce(0.7);
    }
    this.sound.playLoveHeart();
  }

  tapVisitor() {
    this.isSleeping = false;
    if (this.visitorAnimator) {
      this.visitorAnimator.triggerBounce(0.7);
    }
    this.sound.playLoveHeart();
  }

  getInteractiveObjects() {
    const arr = [...this.bubbles, ...this.propColliders, ...this.ballColorMeshes];
    if (this.ballMesh) arr.push(this.ballMesh);
    if (this.bubbleBottleGroup) arr.push(this.bubbleBottleGroup);
    if (this.petBrushGroup) arr.push(this.petBrushGroup);
    if (this.restBedProp) arr.push(this.restBedProp);
    if (this.buddyCushionGroup) arr.push(this.buddyCushionGroup);
    if (this.visitorCushionGroup) arr.push(this.visitorCushionGroup);
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    if (this.visitorRoot) arr.push(this.visitorRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);
    if (this.visitorAnimator) this.visitorAnimator.update(dt, elapsed);

    this._brushCooldowns.buddy = Math.max(0, this._brushCooldowns.buddy - dt);
    this._brushCooldowns.visitor = Math.max(0, this._brushCooldowns.visitor - dt);

    if (!this.brushDragging && this.brushHintTimer > 0 && this.petBrushGroup) {
      this.brushHintTimer = Math.max(0, this.brushHintTimer - dt);
      this.petBrushGroup.rotation.z = Math.sin(elapsed * 18) * 0.28 * (this.brushHintTimer / 0.85);
      if (this.brushHintTimer === 0) this.petBrushGroup.rotation.z = 0;
    }

    const anyoneSleeping = Boolean(this.buddyAnimator?.isSleeping || this.visitorAnimator?.isSleeping);
    this.isSleeping = anyoneSleeping;
    if (anyoneSleeping) {
      this._zzzSpawnTimer -= dt;
      if (this._zzzSpawnTimer <= 0 && this.zzzSprites.length < 8) {
        this._zzzSpawnTimer = 0.85;
        if (this.buddyAnimator?.isSleeping) this._spawnZzzSprite(this.anchors.petPatioBuddy);
        if (this.visitorAnimator?.isSleeping) this._spawnZzzSprite(this.anchors.petPatioVisitor);
      }
    }
    for (let i = this.zzzSprites.length - 1; i >= 0; i--) {
      const z = this.zzzSprites[i];
      z.userData.life -= dt;
      const p = 1 - Math.max(0, z.userData.life) / z.userData.maxLife;
      z.position.y += 0.42 * dt;
      z.position.x += (Math.sin(elapsed * 2.4 + z.userData.phase) * 0.14 + z.userData.driftX) * dt;
      z.scale.setScalar(0.65 + p * 0.65);
      if (z.material) z.material.opacity = Math.max(0, (1 - p) * 0.95);
      if (z.userData.life <= 0) {
        this.group.remove(z);
        z.material?.dispose?.();
        this.zzzSprites.splice(i, 1);
      }
    }

    if (this.ballBounceTimer > 0 && this.ballMesh) {
      this.ballBounceTimer = Math.max(0, this.ballBounceTimer - dt);
      const t = 1.45 - this.ballBounceTimer;
      const bounceY = Math.abs(Math.sin(t * 7.5)) * (0.72 * (this.ballBounceTimer / 1.45));
      this.ballMesh.position.y = this.anchors.petPatioBall.y + bounceY;
      this.ballMesh.position.x = this.anchors.petPatioBall.x + Math.sin(t * 4.5) * 0.42;
      this.ballMesh.rotation.z += dt * 5.2;
      if (this.ballBounceTimer === 0) {
        this.ballMesh.position.set(
          this.anchors.petPatioBall.x,
          this.anchors.petPatioBall.y,
          this.anchors.petPatioBall.z
        );
      }
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.userData.life -= dt;
      b.position.y += b.userData.riseSpeed * dt;
      b.position.x += Math.sin(elapsed * 2.1 + b.userData.phase) * 0.25 * dt;
      if (b.userData.life <= 0 || b.position.y > 3.2) {
        this.group.remove(b);
        disposeObjectTree(b);
        this.bubbles.splice(i, 1);
      }
    }
  }

  dispose() {
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.visitorAnimator) this.visitorAnimator.dispose();
    this.bubbles.forEach((b) => {
      this.group.remove(b);
      disposeObjectTree(b);
    });
    this.bubbles = [];
    this.zzzSprites.forEach((z) => {
      this.group.remove(z);
      z.material?.dispose?.();
    });
    this.zzzSprites = [];
    this.ballColorMeshes.forEach((m) => this.group.remove(m));
    this.ballColorMeshes = [];
    if (this.ballMesh) this.group.remove(this.ballMesh);
    if (this.bubbleBottleGroup) this.group.remove(this.bubbleBottleGroup);
    if (this.petBrushGroup) this.group.remove(this.petBrushGroup);
    if (this.restBedProp) this.group.remove(this.restBedProp);
    if (this.buddyCushionGroup) this.group.remove(this.buddyCushionGroup);
    if (this.visitorCushionGroup) this.group.remove(this.visitorCushionGroup);
    this.propColliders = [];
    this._sharedTextures.forEach((t) => t?.dispose?.());
    this._sharedTextures = [];
    this._sharedGeos.forEach((g) => g?.dispose?.());
    this._sharedGeos = [];
    this._sharedMats.forEach((m) => m?.dispose?.());
    this._sharedMats = [];
    this.scene.remove(this.group);
  }
}

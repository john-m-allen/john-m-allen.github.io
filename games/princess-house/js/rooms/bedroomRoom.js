/* Bedroom (Dress-Up Mode) controller: active princess, 3D dress color ribbons, 3D vanity accessory rack, vanity mirror princess swap, pet cushion buddy swap. */
import {
  ACCESSORIES,
  DRESS_ACCENTS,
  getCharacterByRef,
  getCharacterKey,
} from '../core/assetManifest.js';
import {
  getOutfitForPrincess,
  getPrincessForRoom,
  toggleAccessory,
  setDressAccent,
} from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildAccessoryMesh,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

function makeHitCollider(THREE, w, h, d, mat, userData, y = h * 0.5) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(0, y, 0);
  m.visible = true; // Must stay visible for THREE.Raycaster
  m.userData = { ...userData, isHitCollider: true };
  return m;
}

function makeBadgeTexture(THREE, text, bg, fg, border = '#ffffff') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 144;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(4, 4, 136, 40, 20);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = '700 19px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 72, 25);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BedroomRoomController {
  constructor({ scene, THREE, loader, anchors, particles, sound, getSave, persist, onLove }) {
    this.scene = scene;
    this.THREE = THREE;
    this.loader = loader;
    this.anchors = anchors;
    this.particles = particles;
    this.sound = sound;
    this.getSave = getSave;
    this.persist = persist;
    this.onLove = onLove;

    this.group = new THREE.Group();
    this.group.name = 'bedroom_actors';
    scene.add(this.group);

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessLoadToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyLoadToken = 0;

    // Shared disposable resource pools for Bedroom interactive props
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._sharedMats.push(this._hitMat);

    this.dressRibbonProps = [];
    this.accessoryProps = [];
    this.mirrorSwapGroup = null;
    this.petCushionGroup = null;
    this.propColliders = [];

    this._buildVanityMirrorSwap();
    this._buildPetCushionSwap();
    this._buildAccessoryRack();
    this._buildDressRibbons();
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

  _buildVanityMirrorSwap() {
    const THREE = this.THREE;
    // Matches dollhouse bedroomGroup (-2.6, 2.66, 0) + vanity mirror local (1.75, 1.15, -1.47)
    const mGroup = new THREE.Group();
    mGroup.name = 'bedroom_mirror_princess_swap';
    mGroup.position.set(-0.85, 3.81, -1.39);
    const meta = { interactKind: 'bedroom_mirror_swap', action: 'bedroom_swap_princess' };
    mGroup.userData = { ...meta, baseY: 3.81 };

    const sparkleRing = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.42, 0.02, 8, 24)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe082',
        emissive: '#ffd54f',
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.62,
      }))
    );
    mGroup.add(sparkleRing);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Princess', '#ffeaf4', '#8f2c5b', '#ff9ec4'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.62, 0.2)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, -0.45, 0.05);
      mGroup.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.86, 0.88, 0.28, this._hitMat, meta, -0.02);
    col.name = 'bedroom_mirror_swap_collider';
    this._trackGeo(col.geometry);
    mGroup.add(col);
    this.propColliders.push(col);

    this.mirrorSwapGroup = mGroup;
    this.group.add(mGroup);
  }

  _buildPetCushionSwap() {
    const THREE = this.THREE;
    // Grounded plush pet cushion right beside Bedroom Buddy (clear of Buddy reaction taps)
    const cGroup = new THREE.Group();
    cGroup.name = 'bedroom_pet_cushion_swap';
    cGroup.position.set(-0.74, 2.66, 0.78);
    const meta = { interactKind: 'bedroom_cushion_swap', action: 'bedroom_swap_buddy' };
    cGroup.userData = { ...meta, baseY: 2.66 };

    const cushion = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.28, 0.31, 0.12, 18)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#d8f3ff', roughness: 0.86 }))
    );
    cushion.position.y = 0.06;
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    cGroup.add(cushion);

    const ring = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.295, 0.018, 6, 20)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#8fd5ff',
        emissive: '#6ec4f2',
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.7,
      }))
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.125;
    cGroup.add(ring);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Buddy', '#e3f5ff', '#1e5078', '#7cc7f8'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.16)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.22, 0.24);
      cGroup.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.62, 0.36, 0.58, this._hitMat, meta, 0.16);
    col.name = 'bedroom_cushion_swap_collider';
    this._trackGeo(col.geometry);
    cGroup.add(col);
    this.propColliders.push(col);

    this.petCushionGroup = cGroup;
    this.group.add(cGroup);
  }

  _buildAccessoryRack() {
    const THREE = this.THREE;
    // Wide boutique display shelf resting neatly on the vanity top below the mirror
    const shelfY = 3.38;
    const shelfZ = -1.04;
    const bar = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(1.96, 0.06, 0.34)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.55 }))
    );
    bar.position.set(-0.96, shelfY - 0.03, shelfZ);
    bar.castShadow = true;
    bar.receiveShadow = true;
    this.group.add(bar);

    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.135, 0.018, 6, 18));
    const displayLandmarks = { height: 1.5, headRadius: 0.22, headWidth: 0.44, shoulderWidth: 0.44 };

    ACCESSORIES.forEach((acc, idx) => {
      const prop = new THREE.Group();
      prop.name = `bedroom_accessory_${acc.id}`;
      const ax = -1.72 + idx * 0.38;
      prop.position.set(ax, shelfY, shelfZ);
      const meta = {
        interactKind: 'bedroom_accessory',
        action: 'bedroom_toggle_accessory',
        accessoryId: acc.id,
      };
      prop.userData = { ...meta, baseY: shelfY };

      const stand = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.085, 0.11, 0.11, 14)),
        this._trackMat(new THREE.MeshStandardMaterial({ color: '#f7dce9', roughness: 0.6 }))
      );
      stand.position.y = 0.055;
      prop.add(stand);

      let charm = null;
      if (THREE.Shape && THREE.ExtrudeGeometry && THREE.ShapeGeometry) {
        charm = buildAccessoryMesh(acc.id, THREE, displayLandmarks);
        if (acc.id === 'tiara') {
          charm.scale.setScalar(1.05);
          charm.position.y = 0.13;
        } else if (acc.id === 'bow') {
          charm.scale.setScalar(1.38);
          charm.position.y = 0.22;
        } else if (acc.id === 'fairy_wings') {
          charm.scale.setScalar(0.62);
          charm.position.y = 0.24;
        } else if (acc.id === 'flower_crown') {
          charm.scale.setScalar(0.95);
          charm.position.y = 0.20;
        } else {
          // sparkly_wand
          charm.scale.setScalar(0.56);
          charm.position.set(-0.04, 0.12, 0);
          charm.rotation.z = -0.28;
        }
        charm.traverse((obj) => {
          if (obj.geometry) this._trackGeo(obj.geometry);
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => this._trackMat(m));
          }
        });
      } else {
        // Lightweight fallback solely for minimal Node unit-test mock THREE
        charm = new THREE.Mesh(
          this._trackGeo(new THREE.SphereGeometry(0.09, 10, 8)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: acc.color, roughness: 0.4 }))
        );
        charm.position.y = 0.18;
      }
      prop.add(charm);

      const lblTex = this._trackTex(makeBadgeTexture(THREE, acc.name, '#fff7fb', '#633452', acc.color));
      if (lblTex) {
        const lbl = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.32, 0.11)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
        );
        lbl.position.set(0, 0.04, 0.18);
        prop.add(lbl);
      }

      const ringMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffcf40',
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0,
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      prop.add(ring);

      const col = makeHitCollider(THREE, 0.36, 0.50, 0.36, this._hitMat, meta, 0.24);
      col.name = `bedroom_accessory_collider_${acc.id}`;
      this._trackGeo(col.geometry);
      prop.add(col);
      this.propColliders.push(col);

      prop.userData.ringMat = ringMat;
      this.accessoryProps.push(prop);
      this.group.add(prop);
    });
  }

  _buildDressRibbons() {
    const THREE = this.THREE;
    // 7 chunky, tall dress-paint pots laid cleanly along the front rug edge so toddlers tap them effortlessly!
    const potGeo = this._trackGeo(new THREE.CylinderGeometry(0.145, 0.16, 0.21, 18));
    const capGeo = this._trackGeo(new THREE.SphereGeometry(0.13, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.175, 0.022, 6, 18));
    const cupMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.42 }));

    DRESS_ACCENTS.forEach((sw, idx) => {
      const rGroup = new THREE.Group();
      rGroup.name = `bedroom_dress_ribbon_${sw.id}`;
      const t = (idx / Math.max(1, DRESS_ACCENTS.length - 1)) * 2 - 1; // -1..1
      const rx = -2.76 + t * 1.24;
      const rz = 1.32 - Math.abs(t) * 0.14;
      const ry = 2.665;
      rGroup.position.set(rx, ry, rz);

      const meta = {
        interactKind: 'bedroom_dress_ribbon',
        action: 'bedroom_select_dress_accent',
        accentId: sw.id,
      };
      rGroup.userData = { ...meta, baseY: ry };

      const mat = this._trackMat(new THREE.MeshStandardMaterial({
        color: sw.isOriginal ? '#ffffff' : sw.color,
        emissive: sw.isOriginal ? '#f5e0f0' : sw.color,
        emissiveIntensity: 0.2,
        roughness: 0.42,
      }));
      const pot = new THREE.Mesh(potGeo, mat);
      pot.position.y = 0.105;
      pot.castShadow = true;
      pot.receiveShadow = true;
      rGroup.add(pot);

      const rim = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.155, 0.155, 0.032, 18)),
        cupMat
      );
      rim.position.y = 0.21;
      rGroup.add(rim);

      const dome = new THREE.Mesh(capGeo, mat);
      dome.position.y = 0.21;
      rGroup.add(dome);

      const ringMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffcf40',
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0,
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      rGroup.add(ring);

      const col = makeHitCollider(THREE, 0.38, 0.44, 0.42, this._hitMat, meta, 0.20);
      col.name = `bedroom_dress_ribbon_collider_${sw.id}`;
      this._trackGeo(col.geometry);
      rGroup.add(col);
      this.propColliders.push(col);

      rGroup.userData.ringMat = ringMat;
      rGroup.userData.swatchMat = mat;
      this.dressRibbonProps.push(rGroup);
      this.group.add(rGroup);
    });
  }

  _syncPropHighlights(princessId) {
    const save = this.getSave();
    const pid = princessId || getPrincessForRoom(save, 'bedroom');
    const outfit = getOutfitForPrincess(save, pid);

    this.accessoryProps.forEach((prop) => {
      const active = outfit.accessories.includes(prop.userData.accessoryId);
      if (prop.userData.ringMat) prop.userData.ringMat.opacity = active ? 0.95 : 0;
      prop.position.y = prop.userData.baseY + (active ? 0.05 : 0);
    });

    this.dressRibbonProps.forEach((r) => {
      const active = outfit.dressAccent === r.userData.accentId;
      if (r.userData.ringMat) r.userData.ringMat.opacity = active ? 0.95 : 0;
      if (r.userData.swatchMat) r.userData.swatchMat.emissiveIntensity = active ? 0.45 : 0.12;
      r.position.y = r.userData.baseY + (active ? 0.045 : 0);
    });
  }

  async syncFromSave() {
    const save = this.getSave();
    const pid = getPrincessForRoom(save, 'bedroom');
    await Promise.all([
      this.setPrincess(pid, { silent: true }),
      this.setBuddy(save.activeBuddy, { silent: true }),
    ]);
    this._syncPropHighlights(pid);
  }

  async setPrincess(princessId, { silent = false } = {}) {
    const token = ++this.princessLoadToken;
    const loaded = await this.loader.loadCharacter({ kind: 'princess', id: princessId });
    if (token !== this.princessLoadToken) return;

    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    if (this.princessRoot) this.group.remove(this.princessRoot);

    this.princessMeta = loaded;
    this.princessRoot = loaded.group;
    this.princessRoot.userData = { interactKind: 'bedroom_princess', action: 'bedroom_react_princess', princessId };
    this.princessRoot.position.set(
      this.anchors.bedroomPrincess.x,
      this.anchors.bedroomPrincess.y,
      this.anchors.bedroomPrincess.z
    );
    this.group.add(this.princessRoot);

    const bedCam = defaultRoomRegistry.getRoom('bedroom')?.camera?.pos || [-2.4, 3.85, 5.4];
    const pFacing = computeFacingYaw(
      this.anchors.bedroomPrincess,
      this.anchors.bedroomBuddy,
      { x: bedCam[0], y: bedCam[1], z: bedCam[2] },
      { camBlend: 0.72 }
    );
    this.princessRoot.rotation.y = pFacing;
    this.princessAnimator = new ActorAnimator(this.princessRoot, loaded, this.THREE);
    this.applyOutfitVisuals(princessId);
    this._syncPropHighlights(princessId);

    if (!silent) {
      this.princessAnimator.triggerTwirl();
      this.sound.playSparkleTwirl();
      this.particles.burst(
        {
          x: this.anchors.bedroomPrincess.x,
          y: this.anchors.bedroomPrincess.y + 1.0,
          z: this.anchors.bedroomPrincess.z + 0.15,
        },
        { count: 16, kind: 'sparkle', spread: 1.0, lift: 1.9 }
      );
      this.onLove(getCharacterKey({ kind: 'princess', id: princessId }), 5);
    }
  }

  applyOutfitVisuals(princessId) {
    if (!this.princessMeta) return;
    const outfit = getOutfitForPrincess(this.getSave(), princessId);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
    this._syncPropHighlights(princessId);
  }

  onToggleAccessory(accessoryId) {
    const save = this.getSave();
    const pid = getPrincessForRoom(save, 'bedroom');
    const { equipped } = toggleAccessory(save, pid, accessoryId);
    this.persist();
    this.applyOutfitVisuals(pid);
    if (this.princessAnimator) this.princessAnimator.triggerTwirl();
    this.sound.playAccessoryPop(equipped);
    this.particles.burst(
      {
        x: this.anchors.bedroomPrincess.x,
        y: this.anchors.bedroomPrincess.y + 1.25,
        z: this.anchors.bedroomPrincess.z + 0.2,
      },
      { count: equipped ? 18 : 8, kind: equipped ? 'sparkle' : 'heart', spread: 0.9, lift: 1.8 }
    );
    if (equipped) {
      this.onLove(getCharacterKey({ kind: 'princess', id: pid }), 6);
    }
    return equipped;
  }

  onSelectDressAccent(accentId) {
    const save = this.getSave();
    const pid = getPrincessForRoom(save, 'bedroom');
    setDressAccent(save, pid, accentId);
    this.persist();
    this.applyOutfitVisuals(pid);
    if (this.princessAnimator) this.princessAnimator.triggerTwirl();
    this.sound.playSparkleTwirl();
    this.particles.burst(
      {
        x: this.anchors.bedroomPrincess.x,
        y: this.anchors.bedroomPrincess.y + 0.9,
        z: this.anchors.bedroomPrincess.z + 0.2,
      },
      { count: 16, kind: 'sparkle', spread: 1.05, lift: 1.6 }
    );
    this.onLove(getCharacterKey({ kind: 'princess', id: pid }), 5);
  }

  async setBuddy(buddyRef, { silent = false } = {}) {
    const token = ++this.buddyLoadToken;
    const charData = getCharacterByRef(buddyRef);

    // Show cute pastel bouncing bunny silhouette IMMEDIATELY while Mrs. Brown Bunny (12 MB) loads!
    if (buddyRef && buddyRef.kind === 'animal' && buddyRef.id === 'bunny') {
      this._mountBuddyPlaceholder(charData, true);
    }

    const loaded = await this.loader.loadCharacter(buddyRef);
    if (token !== this.buddyLoadToken) return;

    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.buddyRoot) this.group.remove(this.buddyRoot);

    this.buddyRoot = loaded.group;
    this.buddyRoot.userData = { interactKind: 'bedroom_buddy', action: 'bedroom_react_buddy', buddyRef };
    this.buddyRoot.position.set(
      this.anchors.bedroomBuddy.x,
      this.anchors.bedroomBuddy.y,
      this.anchors.bedroomBuddy.z
    );
    const bedCam = defaultRoomRegistry.getRoom('bedroom')?.camera?.pos || [-2.4, 3.85, 5.4];
    const buddyYaw = computeFacingYaw(
      this.anchors.bedroomBuddy,
      this.anchors.bedroomPrincess,
      { x: bedCam[0], y: bedCam[1], z: bedCam[2] },
      { camBlend: 0.35 }
    );
    this.buddyRoot.rotation.y = buddyYaw;
    this.group.add(this.buddyRoot);

    this.buddyAnimator = new ActorAnimator(this.buddyRoot, loaded, this.THREE);
    if (!silent) {
      this.buddyAnimator.triggerBounce();
      this.sound.playLoveHeart();
      this.particles.burst(
        {
          x: this.anchors.bedroomBuddy.x,
          y: this.anchors.bedroomBuddy.y + 0.65,
          z: this.anchors.bedroomBuddy.z + 0.1,
        },
        { count: 10, kind: 'heart', spread: 0.6, lift: 1.6 }
      );
      this.onLove(getCharacterKey(buddyRef), 4);
    }
  }

  _mountBuddyPlaceholder(charData, isLoadingBunny) {
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.buddyRoot) {
      if (this.buddyRoot.userData?.isPlaceholder) disposeObjectTree(this.buddyRoot);
      this.group.remove(this.buddyRoot);
    }
    const placeholder = buildFallbackCreature(charData, this.THREE, { isLoadingBunny });
    placeholder.userData = { isPlaceholder: true, interactKind: 'bedroom_buddy', action: 'bedroom_react_buddy' };
    placeholder.position.set(
      this.anchors.bedroomBuddy.x,
      this.anchors.bedroomBuddy.y,
      this.anchors.bedroomBuddy.z
    );
    const bedCam = defaultRoomRegistry.getRoom('bedroom')?.camera?.pos || [-2.4, 3.85, 5.4];
    placeholder.rotation.y = computeFacingYaw(
      this.anchors.bedroomBuddy,
      this.anchors.bedroomPrincess,
      { x: bedCam[0], y: bedCam[1], z: bedCam[2] },
      { camBlend: 0.35 }
    );
    this.buddyRoot = placeholder;
    this.group.add(placeholder);
    this.buddyAnimator = new ActorAnimator(placeholder, { isLoadingPlaceholder: true }, this.THREE);
    this.buddyAnimator.triggerBounce(1.2);
  }

  tapPrincess() {
    const save = this.getSave();
    if (this.princessAnimator) this.princessAnimator.triggerTwirl();
    this.sound.playSparkleTwirl();
    this.particles.burst(
      {
        x: this.anchors.bedroomPrincess.x,
        y: this.anchors.bedroomPrincess.y + 1.1,
        z: this.anchors.bedroomPrincess.z + 0.2,
      },
      { count: 14, kind: 'heart', spread: 0.8, lift: 1.8 }
    );
    this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'bedroom') }), 5);
  }

  tapBuddy() {
    const save = this.getSave();
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce();
    this.sound.playLoveHeart();
    this.particles.burst(
      {
        x: this.anchors.bedroomBuddy.x,
        y: this.anchors.bedroomBuddy.y + 0.6,
        z: this.anchors.bedroomBuddy.z + 0.15,
      },
      { count: 10, kind: 'heart', spread: 0.55, lift: 1.6 }
    );
    this.onLove(getCharacterKey(save.activeBuddy), 4);
  }

  getInteractiveObjects() {
    const list = [
      ...this.propColliders,
      ...this.dressRibbonProps,
      ...this.accessoryProps,
    ];
    if (this.mirrorSwapGroup) list.push(this.mirrorSwapGroup);
    if (this.petCushionGroup) list.push(this.petCushionGroup);
    if (this.princessRoot) list.push(this.princessRoot);
    if (this.buddyRoot) list.push(this.buddyRoot);
    return list;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);
    if (this.mirrorSwapGroup) {
      this.mirrorSwapGroup.position.y = this.mirrorSwapGroup.userData.baseY + Math.sin(elapsed * 2.0) * 0.012;
    }
  }

  dispose() {
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    this._sharedGeos.forEach((g) => g.dispose());
    this._sharedMats.forEach((m) => m.dispose());
    this._sharedTextures.forEach((t) => t.dispose());
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this.scene.remove(this.group);
  }
}

/* Greenhouse Room controller: sunlit conservatory, 4 terracotta planter pots, 5 clickable 3D seed bins, watering can, mature bloom glow, butterflies & sparkles. */
import { getCharacterByRef, getCharacterKey } from '../core/assetManifest.js';
import { GREENHOUSE_SEEDS, getOutfitForPrincess, getPrincessForRoom } from '../core/saveSystem.js';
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

function makeBadgeTexture(THREE, text, bg = '#f2fff5', fg = '#2d6a3e', border = '#84d996') {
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

function buildPlantStageMesh(seedMeta, stage, THREE) {
  const g = new THREE.Group();
  if (!seedMeta || stage <= 0) return g;

  const stemMat = new THREE.MeshStandardMaterial({ color: '#5cb86b', roughness: 0.82 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#7ee08c', roughness: 0.78 });
  const petalMat = new THREE.MeshStandardMaterial({ color: seedMeta.color, roughness: 0.62 });
  const accentMat = new THREE.MeshStandardMaterial({ color: seedMeta.accent, roughness: 0.58 });

  if (stage === 1) {
    // Cute sprout
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.16, 8), stemMat);
    stem.position.y = 0.08;
    g.add(stem);
    [-1, 1].forEach((dir) => {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), leafMat);
      leaf.scale.set(1.25, 0.45, 0.7);
      leaf.position.set(dir * 0.06, 0.15, 0);
      leaf.rotation.z = dir * -0.4;
      g.add(leaf);
    });
    return g;
  }

  if (stage === 2) {
    // Growing leafy bud
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.3, 8), stemMat);
    stem.position.y = 0.15;
    g.add(stem);
    [-1, 1].forEach((dir) => {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), leafMat);
      leaf.scale.set(1.3, 0.45, 0.72);
      leaf.position.set(dir * 0.09, 0.17, 0);
      leaf.rotation.z = dir * -0.35;
      g.add(leaf);
    });
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), petalMat);
    bud.scale.set(0.85, 1.15, 0.85);
    bud.position.y = 0.33;
    g.add(bud);
    return g;
  }

  // Stage 3: Full joyous bloom!
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.42, 8), stemMat);
  stem.position.y = 0.21;
  g.add(stem);
  [-1, 1].forEach((dir) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), leafMat);
    leaf.scale.set(1.35, 0.45, 0.75);
    leaf.position.set(dir * 0.12, 0.2, 0);
    leaf.rotation.z = dir * -0.32;
    g.add(leaf);
  });

  if (seedMeta.id === 'strawberry') {
    [-0.08, 0.08, 0].forEach((ox, idx) => {
      const berry = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.14, 10), petalMat);
      berry.rotation.x = Math.PI;
      berry.position.set(ox, 0.34 + (idx === 2 ? 0.08 : 0), idx === 2 ? 0.06 : -0.02);
      g.add(berry);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.02, 0.02, 6), accentMat);
      cap.position.set(ox, 0.41 + (idx === 2 ? 0.08 : 0), idx === 2 ? 0.06 : -0.02);
      g.add(cap);
    });
  } else if (seedMeta.id === 'tulip') {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.8), petalMat);
    cup.scale.set(0.9, 1.25, 0.9);
    cup.position.y = 0.46;
    g.add(cup);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), accentMat);
    core.position.y = 0.46;
    g.add(core);
  } else if (seedMeta.id === 'sunflower' || seedMeta.id === 'daisy') {
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), accentMat);
    center.scale.set(1, 1, 0.52);
    center.position.set(0, 0.48, 0.03);
    g.add(center);
    const pCount = 8;
    for (let i = 0; i < pCount; i++) {
      const a = (i / pCount) * Math.PI * 2;
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), petalMat);
      pet.scale.set(1.25, 0.65, 0.38);
      pet.position.set(Math.cos(a) * 0.14, 0.48 + Math.sin(a) * 0.14, 0.02);
      pet.rotation.z = a;
      g.add(pet);
    }
  } else {
    // Rose bloom
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), petalMat);
    outer.scale.set(1.1, 0.9, 1.0);
    outer.position.y = 0.46;
    g.add(outer);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), accentMat);
    inner.position.set(0, 0.51, 0.04);
    g.add(inner);
  }

  return g;
}

export class GreenhouseRoomController {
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
    this.group.name = 'greenhouse_actors';
    scene.add(this.group);

    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = this._trackMat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );

    this.selectedSeedId = GREENHOUSE_SEEDS[0].id;
    this.wateringMode = false;
    this.potMeshes = [];
    this.plantMeshes = [];
    this.bloomRings = [];
    this.potMature = [false, false, false, false];
    this.seedPackets = [];
    this.propColliders = [];
    this.potPopTimers = [0, 0, 0, 0];
    this.canTiltTimer = 0;
    this.butterflies = [];

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    this._buildPotsAndProps();
    this._buildSeedBins();
    this._buildButterflies();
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

  _buildPotsAndProps() {
    const THREE = this.THREE;
    const potMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#e28f6c', roughness: 0.8 }));
    const rimMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#f0a686', roughness: 0.78 }));
    const soilMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#7a543f', roughness: 0.94 }));

    this.anchors.greenhousePots.forEach((pos, idx) => {
      const potGroup = new THREE.Group();
      potGroup.name = `greenhouse_pot_${idx}`;
      potGroup.position.set(pos.x, pos.y, pos.z);
      const meta = {
        interactKind: 'greenhouse_pot',
        action: 'greenhouse_interact_pot',
        potIndex: idx,
      };
      potGroup.userData = { ...meta };

      const body = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.26, 0.19, 0.34, 16)), potMat);
      body.position.y = 0.01;
      body.castShadow = true;
      body.receiveShadow = true;
      potGroup.add(body);

      const rim = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.29, 0.27, 0.08, 16)), rimMat);
      rim.position.y = 0.16;
      potGroup.add(rim);

      const soil = new THREE.Mesh(this._trackGeo(new THREE.CircleGeometry(0.24, 14)), soilMat);
      soil.rotation.x = -Math.PI / 2;
      soil.position.y = 0.195;
      potGroup.add(soil);

      // Unmistakable golden harvest halo ring (pulses brightly when stage === 3!)
      const glowRing = new THREE.Mesh(
        this._trackGeo(new THREE.TorusGeometry(0.35, 0.028, 8, 22)),
        this._trackMat(
          new THREE.MeshStandardMaterial({
            color: '#ffe57f',
            emissive: '#ffca28',
            emissiveIntensity: 0.95,
            transparent: true,
            opacity: 0,
          })
        )
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = 0.22;
      glowRing.visible = false;
      potGroup.add(glowRing);
      this.bloomRings.push(glowRing);

      const plantAnchor = new THREE.Group();
      plantAnchor.position.y = 0.19;
      potGroup.add(plantAnchor);

      const col = makeHitCollider(THREE, 0.66, 0.92, 0.66, this._hitMat, meta, 0.36);
      col.name = `greenhouse_pot_collider_${idx}`;
      this._trackGeo(col.geometry);
      potGroup.add(col);
      this.propColliders.push(col);

      this.group.add(potGroup);
      this.potMeshes.push(potGroup);
      this.plantMeshes.push(plantAnchor);
    });

    // Cute cream wooden garden stool so the watering can stands tall above the seed bins
    const stool = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 0.40, 16)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#f5dec2', roughness: 0.78 }))
    );
    stool.position.set(-7.10, 0.36, 0.12);
    stool.castShadow = true;
    stool.receiveShadow = true;
    this.group.add(stool);
    this._canStool = stool;

    // Cute pastel blue watering can perched on the garden stool
    const can = new THREE.Group();
    can.name = 'greenhouse_watering_can';
    const canBaseY = 0.56;
    can.position.set(-7.10, canBaseY, 0.12);
    const canMeta = { interactKind: 'greenhouse_can', action: 'greenhouse_water_all' };
    can.userData = { ...canMeta, baseY: canBaseY };

    const canMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#8fd5ff', roughness: 0.42, metalness: 0.1 }));
    const canBody = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.26, 16)), canMat);
    canBody.position.y = 0.13;
    canBody.castShadow = true;
    can.add(canBody);
    const spout = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.032, 0.048, 0.28, 10)), canMat);
    spout.position.set(0.22, 0.2, 0);
    spout.rotation.z = -0.78;
    can.add(spout);
    const rose = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.055, 10, 8)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.35, metalness: 0.35 }))
    );
    rose.position.set(0.32, 0.3, 0);
    can.add(rose);
    const handle = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.12, 0.025, 8, 16, Math.PI * 1.1)), canMat);
    handle.position.set(-0.18, 0.16, 0);
    handle.rotation.z = Math.PI * 0.45;
    can.add(handle);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Water!', '#e3f5ff', '#1e5078', '#7cc7f8'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.17)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.46, 0.08);
      can.add(lbl);
    }

    const canCol = makeHitCollider(THREE, 0.68, 0.58, 0.54, this._hitMat, canMeta, 0.26);
    canCol.name = 'greenhouse_can_collider';
    this._trackGeo(canCol.geometry);
    can.add(canCol);
    this.propColliders.push(canCol);

    this.wateringCan = can;
    this.group.add(can);
  }

  _buildSeedBins() {
    const THREE = this.THREE;
    // 5 colorful 3D seed packets / bins lined neatly along the front potting bench floor edge so they never block pots or watering can
    GREENHOUSE_SEEDS.forEach((seed, idx) => {
      const bin = new THREE.Group();
      const sx = -8.92 + idx * 0.46;
      const sy = 0.16;
      const sz = 1.06;
      bin.name = `greenhouse_seed_${seed.id}`;
      bin.position.set(sx, sy, sz);
      const meta = {
        interactKind: 'greenhouse_seed_packet',
        action: 'greenhouse_select_seed',
        seedId: seed.id,
      };
      bin.userData = { ...meta, baseY: sy };

      const trayMat = this._trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fff6e8',
          emissive: seed.color,
          emissiveIntensity: 0.05,
          roughness: 0.72,
        })
      );
      const tray = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.36, 0.14, 0.28)), trayMat);
      tray.position.y = 0.07;
      tray.castShadow = true;
      bin.add(tray);

      const packet = new THREE.Mesh(
        this._trackGeo(new THREE.BoxGeometry(0.28, 0.24, 0.07)),
        this._trackMat(
          new THREE.MeshStandardMaterial({
            color: seed.color,
            emissive: seed.accent,
            emissiveIntensity: 0.12,
            roughness: 0.54,
          })
        )
      );
      packet.position.set(0, 0.22, -0.02);
      packet.rotation.x = -0.18;
      packet.castShadow = true;
      bin.add(packet);

      const gem = new THREE.Mesh(
        this._trackGeo(new THREE.SphereGeometry(0.065, 10, 8)),
        this._trackMat(new THREE.MeshStandardMaterial({ color: seed.accent, roughness: 0.42 }))
      );
      gem.position.set(0, 0.24, 0.035);
      bin.add(gem);

      const lblTex = this._trackTex(makeBadgeTexture(THREE, seed.name, '#ffffff', '#2d6a3e', seed.color));
      if (lblTex) {
        const lbl = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.40, 0.15)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
        );
        lbl.position.set(0, 0.44, 0.05);
        bin.add(lbl);
      }

      const col = makeHitCollider(THREE, 0.40, 0.44, 0.36, this._hitMat, meta, 0.21);
      col.name = `greenhouse_seed_collider_${seed.id}`;
      this._trackGeo(col.geometry);
      bin.add(col);
      this.propColliders.push(col);

      bin.userData.trayMat = trayMat;
      this.seedPackets.push(bin);
      this.group.add(bin);
    });
    this._syncSeedHighlights();
  }

  _syncSeedHighlights() {
    this.seedPackets.forEach((bin) => {
      const active = bin.userData.seedId === this.selectedSeedId;
      bin.position.y = bin.userData.baseY + (active ? 0.055 : 0);
      if (bin.userData.trayMat) {
        bin.userData.trayMat.emissiveIntensity = active ? 0.48 : 0.05;
      }
    });
  }

  _buildButterflies() {
    const THREE = this.THREE;
    const cols = ['#ff9ec4', '#ffe066', '#d7b5f7'];
    for (let i = 0; i < 3; i++) {
      const bf = new THREE.Group();
      const mat = this._trackMat(new THREE.MeshBasicMaterial({ color: cols[i], side: THREE.DoubleSide }));
      const wL = new THREE.Mesh(this._trackGeo(new THREE.CircleGeometry(0.07, 8)), mat);
      wL.position.x = -0.05;
      bf.add(wL);
      const wR = new THREE.Mesh(this._trackGeo(new THREE.CircleGeometry(0.07, 8)), mat);
      wR.position.x = 0.05;
      bf.add(wR);
      bf.userData = { wL, wR, phase: i * 2.1, radius: 0.78 + i * 0.28, speed: 0.9 + i * 0.2, baseY: 1.42 + i * 0.16 };
      this.group.add(bf);
      this.butterflies.push(bf);
    }
  }

  _rebuildPotVisuals() {
    const save = this.getSave();
    const pots = save.greenhouse?.pots || [];
    this.plantMeshes.forEach((anchor, idx) => {
      while (anchor.children.length > 0) {
        const child = anchor.children[0];
        anchor.remove(child);
        disposeObjectTree(child);
      }
      const p = pots[idx];
      const mature = Boolean(p && p.seedId && p.stage >= 3);
      this.potMature[idx] = mature;
      if (this.bloomRings[idx]) {
        this.bloomRings[idx].visible = mature;
        if (!mature && this.bloomRings[idx].material) this.bloomRings[idx].material.opacity = 0;
      }
      if (!p || !p.seedId || p.stage <= 0) return;
      const seedMeta = GREENHOUSE_SEEDS.find((s) => s.id === p.seedId);
      const mesh = buildPlantStageMesh(seedMeta, p.stage, this.THREE);
      anchor.add(mesh);
    });
  }

  async syncFromSave() {
    const save = this.getSave();
    this._rebuildPotVisuals();
    this._syncSeedHighlights();
    await Promise.all([
      this.setPrincess(getPrincessForRoom(save, 'greenhouse'), { silent: true }),
      this.setBuddy(save.activeBuddy, { silent: true }),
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
      interactKind: 'greenhouse_princess',
      action: 'greenhouse_react_princess',
      princessId,
    };
    this.princessRoot.position.set(
      this.anchors.greenhousePrincess.x,
      this.anchors.greenhousePrincess.y,
      this.anchors.greenhousePrincess.z
    );
    this.princessRoot.rotation.y = 0.42;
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
    const pid = this.princessRoot?.userData?.princessId || getPrincessForRoom(this.getSave(), 'greenhouse');
    const outfit = getOutfitForPrincess(this.getSave(), pid);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
  }

  async setBuddy(buddyRef, { silent = false } = {}) {
    const token = ++this.buddyToken;
    const charData = getCharacterByRef(buddyRef);
    const camPos = defaultRoomRegistry.getRoom('greenhouse')?.camera?.pos || [-7.95, 2.15, 5.7];
    const buddyYaw = computeFacingYaw(
      this.anchors.greenhouseBuddy,
      this.anchors.greenhousePrincess,
      { x: camPos[0], y: camPos[1], z: camPos[2] },
      { camBlend: 0.35 }
    );
    if (buddyRef?.kind === 'animal' && buddyRef?.id === 'bunny') {
      if (this.buddyAnimator) this.buddyAnimator.dispose();
      if (this.buddyRoot) {
        if (this.buddyRoot.userData?.isPlaceholder) disposeObjectTree(this.buddyRoot);
        this.group.remove(this.buddyRoot);
      }
      const ph = buildFallbackCreature(charData, this.THREE, { isLoadingBunny: true });
      ph.position.set(this.anchors.greenhouseBuddy.x, this.anchors.greenhouseBuddy.y, this.anchors.greenhouseBuddy.z);
      ph.rotation.y = buddyYaw;
      ph.userData = {
        interactKind: 'greenhouse_buddy',
        action: 'greenhouse_react_buddy',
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
      interactKind: 'greenhouse_buddy',
      action: 'greenhouse_react_buddy',
      buddyRef,
    };
    if (buddyRef?.kind === 'pokemon') this.buddyRoot.scale.multiplyScalar(1.22);
    this.buddyRoot.position.set(
      this.anchors.greenhouseBuddy.x,
      this.anchors.greenhouseBuddy.y,
      this.anchors.greenhouseBuddy.z
    );
    this.buddyRoot.rotation.y = buddyYaw;
    this.group.add(this.buddyRoot);
    this.buddyAnimator = new ActorAnimator(this.buddyRoot, loaded, this.THREE);
    if (!silent) {
      this.buddyAnimator.triggerBounce(0.6);
      this.sound.playTap();
    }
  }

  selectSeed(seedId) {
    if (!GREENHOUSE_SEEDS.some((s) => s.id === seedId)) return;
    this.selectedSeedId = seedId;
    this.wateringMode = false;
    this._syncSeedHighlights();
    this.sound.playTap();
    this.onStateChange();
  }

  toggleWateringMode() {
    this.wateringMode = !this.wateringMode;
    this.sound.playWaterDrop();
    this.canTiltTimer = 0.65;
    this.onStateChange();
  }

  interactPot(potIndex) {
    const save = this.getSave();
    if (!save.greenhouse) {
      save.greenhouse = {
        pots: [0, 1, 2, 3].map(() => ({ seedId: null, stage: 0, harvestCount: 0 })),
        harvestCount: 0,
      };
    }
    const pot = save.greenhouse.pots[potIndex];
    if (!pot) return null;
    const pos = this.anchors.greenhousePots[potIndex];

    // If pot is empty, plant selected seed immediately!
    if (!pot.seedId || pot.stage === 0) {
      pot.seedId = this.selectedSeedId;
      pot.stage = 1;
      this.potPopTimers[potIndex] = 0.45;
      this.sound.playTap();
      this.particles.burst({ x: pos.x, y: pos.y + 0.35, z: pos.z }, { count: 10, kind: 'sparkle', spread: 0.45, lift: 1.4 });
      if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.45);
    } else if (pot.stage < 3) {
      // Water -> advance stage!
      pot.stage += 1;
      this.potPopTimers[potIndex] = 0.55;
      this.canTiltTimer = 0.7;
      if (pot.stage === 3) {
        this.sound.playBloomChime();
        this.particles.burst({ x: pos.x, y: pos.y + 0.55, z: pos.z }, { count: 20, kind: 'confetti', spread: 0.8, lift: 2.0 });
        this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'greenhouse') }), 6);
        this.onLove(getCharacterKey(save.activeBuddy), 4);
      } else {
        this.sound.playWaterDrop();
        this.particles.burst({ x: pos.x, y: pos.y + 0.42, z: pos.z }, { count: 14, kind: 'sparkle', spread: 0.5, lift: 1.6 });
      }
      if (this.princessAnimator) this.princessAnimator.triggerWave(0.75);
      if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.55);
    } else {
      // Stage 3 bloom -> Harvest & Cheer!
      pot.harvestCount = (pot.harvestCount || 0) + 1;
      save.greenhouse.harvestCount = (save.greenhouse.harvestCount || 0) + 1;
      pot.seedId = null;
      pot.stage = 0;
      this.sound.playCelebration();
      this.particles.burst({ x: pos.x, y: pos.y + 0.65, z: pos.z }, { count: 24, kind: 'heart', spread: 0.9, lift: 2.2 });
      this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'greenhouse') }), 8);
      this.onLove(getCharacterKey(save.activeBuddy), 6);
      if (this.princessAnimator) this.princessAnimator.triggerTwirl(0.95);
      if (this.buddyAnimator) this.buddyAnimator.triggerDance(1.5);
    }

    this.persist();
    this._rebuildPotVisuals();
    this.onStateChange();
    return { ...pot };
  }

  waterAll() {
    const save = this.getSave();
    if (!save.greenhouse) return;
    let changed = false;
    let bloomed = false;
    save.greenhouse.pots.forEach((pot, idx) => {
      if (!pot.seedId) {
        pot.seedId = this.selectedSeedId;
        pot.stage = 1;
        this.potPopTimers[idx] = 0.45;
        changed = true;
      } else if (pot.stage < 3) {
        pot.stage += 1;
        this.potPopTimers[idx] = 0.5;
        changed = true;
        if (pot.stage === 3) bloomed = true;
      }
      const pos = this.anchors.greenhousePots[idx];
      this.particles.burst({ x: pos.x, y: pos.y + 0.45, z: pos.z }, { count: 10, kind: 'sparkle', spread: 0.45, lift: 1.6 });
    });
    this.canTiltTimer = 0.85;
    if (bloomed) {
      this.sound.playBloomChime();
      this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'greenhouse') }), 6);
    } else {
      this.sound.playWaterDrop();
    }
    if (changed) {
      this.persist();
      this._rebuildPotVisuals();
    }
    if (this.princessAnimator) this.princessAnimator.triggerWave(0.8);
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.65);
    this.onStateChange();
  }

  harvestAll() {
    const save = this.getSave();
    if (!save.greenhouse) return 0;
    let count = 0;
    save.greenhouse.pots.forEach((pot, idx) => {
      if (pot.stage === 3) {
        count += 1;
        pot.harvestCount = (pot.harvestCount || 0) + 1;
        save.greenhouse.harvestCount = (save.greenhouse.harvestCount || 0) + 1;
        pot.seedId = null;
        pot.stage = 0;
        const pos = this.anchors.greenhousePots[idx];
        this.particles.burst({ x: pos.x, y: pos.y + 0.65, z: pos.z }, { count: 18, kind: 'heart', spread: 0.75, lift: 2.0 });
      }
    });
    if (count > 0) {
      this.persist();
      this._rebuildPotVisuals();
      this.sound.playCelebration();
      this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'greenhouse') }), count * 6);
      this.onLove(getCharacterKey(save.activeBuddy), count * 4);
      if (this.princessAnimator) this.princessAnimator.triggerTwirl(0.95);
      if (this.buddyAnimator) this.buddyAnimator.triggerDance(1.6);
      this.onStateChange();
    } else {
      this.waterAll();
    }
    return count;
  }

  getInteractiveObjects() {
    const arr = [...this.propColliders, ...this.seedPackets, ...this.potMeshes];
    if (this.wateringCan) arr.push(this.wateringCan);
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);

    this.potPopTimers.forEach((t, idx) => {
      if (t > 0) {
        this.potPopTimers[idx] = Math.max(0, t - dt);
        const s = 1 + Math.sin((this.potPopTimers[idx] / 0.5) * Math.PI) * 0.16;
        this.plantMeshes[idx].scale.setScalar(s);
        if (this.potPopTimers[idx] === 0) this.plantMeshes[idx].scale.setScalar(1);
      } else if (this.potMature[idx]) {
        // Gentle celebratory pulse on mature Stage 3 blooms so harvesting reads clearly
        const pulse = 1 + Math.sin(elapsed * 3.6 + idx * 0.9) * 0.065;
        this.plantMeshes[idx].scale.setScalar(pulse);
      }
      const ring = this.bloomRings[idx];
      if (ring && this.potMature[idx]) {
        const glow = 0.5 + 0.5 * Math.sin(elapsed * 4.2 + idx * 0.8);
        ring.visible = true;
        ring.scale.setScalar(0.96 + glow * 0.14);
        if (ring.material) {
          ring.material.opacity = 0.42 + glow * 0.48;
          ring.material.emissiveIntensity = 0.7 + glow * 0.7;
        }
      }
    });

    if (this.canTiltTimer > 0 && this.wateringCan) {
      const restY = this.wateringCan.userData?.baseY ?? this.anchors.greenhouseCan.y;
      this.canTiltTimer = Math.max(0, this.canTiltTimer - dt);
      this.wateringCan.rotation.z = Math.sin((this.canTiltTimer / 0.7) * Math.PI) * -0.52;
      this.wateringCan.position.y = restY + Math.sin((this.canTiltTimer / 0.7) * Math.PI) * 0.22;
      if (this.canTiltTimer === 0) {
        this.wateringCan.rotation.z = 0;
        this.wateringCan.position.y = restY;
      }
    }

    this.butterflies.forEach((bf) => {
      const { wL, wR, phase, radius, speed, baseY } = bf.userData;
      const a = elapsed * speed + phase;
      bf.position.set(
        -8.0 + Math.cos(a) * radius,
        baseY + Math.sin(elapsed * 2.4 + phase) * 0.22,
        -0.1 + Math.sin(a * 1.4) * 0.65
      );
      bf.rotation.y = -a;
      const flap = Math.sin(elapsed * 18 + phase) * 0.8;
      wL.rotation.y = flap;
      wR.rotation.y = -flap;
    });
  }

  dispose() {
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    this.plantMeshes.forEach((anchor) => {
      while (anchor.children.length > 0) {
        const ch = anchor.children[0];
        anchor.remove(ch);
        disposeObjectTree(ch);
      }
    });
    this.potMeshes.forEach((p) => this.group.remove(p));
    this.seedPackets.forEach((s) => this.group.remove(s));
    this.butterflies.forEach((b) => this.group.remove(b));
    if (this.wateringCan) this.group.remove(this.wateringCan);
    if (this._canStool) {
      this.group.remove(this._canStool);
      this._canStool = null;
    }
    this.potMeshes = [];
    this.plantMeshes = [];
    this.bloomRings = [];
    this.seedPackets = [];
    this.butterflies = [];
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

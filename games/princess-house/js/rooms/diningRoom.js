/* Dining Room (Tea Party Mode) controller: 4 cozy guest seats, 3D seat-swap placards, 3D tea-table props (5 TEA_PARTY_ITEMS + kitchen-treat platter), sipping/clearing, happy dance, and wave. */
import {
  TEA_PARTY_ITEMS,
  KITCHEN_TREATS,
  getCharacterByRef,
  getCharacterKey,
} from '../core/assetManifest.js';
import { getOutfitForPrincess, setPendingTeaTreat } from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { ActorAnimator } from '../scene/animator.js';
import { build3DTreatMesh } from './kitchenRoom.js';

function buildFoodMesh(itemId, THREE) {
  const g = new THREE.Group();
  g.name = `food_${itemId}`;

  if (itemId === 'tea_cup') {
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.1, 0.025, 16),
      new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.4 })
    );
    saucer.position.y = 0.015;
    g.add(saucer);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.062, 0.11, 14),
      new THREE.MeshStandardMaterial({ color: '#fff4f8', roughness: 0.35 })
    );
    cup.position.y = 0.08;
    g.add(cup);
    const tea = new THREE.Mesh(
      new THREE.CircleGeometry(0.075, 12),
      new THREE.MeshStandardMaterial({ color: '#d49a6a', roughness: 0.25 })
    );
    tea.rotation.x = -Math.PI / 2;
    tea.position.y = 0.125;
    g.add(tea);
  } else if (itemId === 'cucumber_sandwich') {
    const bread = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.06, 3),
      new THREE.MeshStandardMaterial({ color: '#fff0cf', roughness: 0.85 })
    );
    bread.position.y = 0.035;
    g.add(bread);
    const cuc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.135, 0.024, 3),
      new THREE.MeshStandardMaterial({ color: '#8ad492', roughness: 0.72 })
    );
    cuc.position.y = 0.04;
    g.add(cuc);
  } else if (itemId === 'cupcake') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.065, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: '#f5c493', roughness: 0.85 })
    );
    base.position.y = 0.05;
    g.add(base);
    const frost = new THREE.Mesh(
      new THREE.SphereGeometry(0.098, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#ff96c0', roughness: 0.62 })
    );
    frost.scale.set(1, 0.78, 1);
    frost.position.y = 0.12;
    g.add(frost);
    const cherry = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ff4d79', roughness: 0.35 })
    );
    cherry.position.y = 0.2;
    g.add(cherry);
  } else if (itemId === 'macaron') {
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: '#d7b5f7', roughness: 0.65 })
    );
    top.position.y = 0.085;
    g.add(top);
    const fill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.086, 0.086, 0.025, 14),
      new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.7 })
    );
    fill.position.y = 0.055;
    g.add(fill);
    const bot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: '#d7b5f7', roughness: 0.65 })
    );
    bot.position.y = 0.025;
    g.add(bot);
  } else {
    // Strawberry
    const berry = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: '#ff5e80', roughness: 0.58 })
    );
    berry.rotation.x = Math.PI;
    berry.position.y = 0.085;
    g.add(berry);
    const leaf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.02, 0.025, 6),
      new THREE.MeshStandardMaterial({ color: '#78cf7e', roughness: 0.75 })
    );
    leaf.position.y = 0.165;
    g.add(leaf);
  }
  return g;
}

function makeHitCollider(THREE, w, h, d, mat, userData, y = h * 0.5) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(0, y, 0);
  m.visible = true; // Must stay visible for THREE.Raycaster
  m.userData = { ...userData, isHitCollider: true };
  return m;
}

function makePlacardTexture(THREE, _seatNumber, accentHex) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 128, 128);
  // Bright circular medallion matching chair cushion color + friendly crown silhouette (no tiny numbers!)
  ctx.fillStyle = '#fff9fc';
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(64, 64, 42, 0, Math.PI * 2);
  ctx.fill();
  // Cute white crown icon in center
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(38, 80);
  ctx.lineTo(36, 52);
  ctx.lineTo(50, 64);
  ctx.lineTo(64, 42);
  ctx.lineTo(78, 64);
  ctx.lineTo(92, 52);
  ctx.lineTo(90, 80);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff2a8';
  ctx.beginPath();
  ctx.arc(64, 42, 5, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DiningRoomController {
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
    this.group.name = 'dining_actors';
    scene.add(this.group);

    this.seats = anchors.teaSeats.map((seatCfg) => ({
      ...seatCfg,
      root: null,
      loadedMeta: null,
      animator: null,
      foodMesh: null,
      foodTimer: 0,
      loadToken: 0,
      guestRef: null,
    }));

    this.centerTreatMesh = null;
    this.centerTreatTimer = 0;
    this._treatCycleIdx = 0;

    // Shared disposable resources for table props & seat-swap placards
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._sharedMats.push(this._hitMat);

    this.servingTableGroup = null;
    this.tableProps = [];
    this.tableColliders = [];
    this.tablePopTimers = new Map();
    this.seatPlacards = [];
    this.seatPlacardColliders = [];

    this._buildServingTable();
    this._buildTableProps();
    this._buildSeatPlacards();
  }

  _buildServingTable() {
    const THREE = this.THREE;
    // Separate low pastel buffet/serving table in front so selectable food clearly isn't already served!
    const tbl = new THREE.Group();
    tbl.name = 'dining_serving_table';
    tbl.position.set(-2.6, 0, 1.56);

    const topMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff7fb', roughness: 0.58 }));
    const apronMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.65 }));
    const legMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#f7e6cf', roughness: 0.72 }));
    const goldMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.34, metalness: 0.4 }));

    const top = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(3.32, 0.075, 0.68)), topMat);
    top.position.y = 0.46;
    top.castShadow = true;
    top.receiveShadow = true;
    tbl.add(top);

    const trim = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(3.22, 0.085, 0.60)), apronMat);
    trim.position.y = 0.39;
    tbl.add(trim);

    const legGeo = this._trackGeo(new THREE.CylinderGeometry(0.045, 0.036, 0.44, 10));
    [[-1.48, -0.22], [1.48, -0.22], [-1.48, 0.22], [1.48, 0.22]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, 0.22, lz);
      leg.castShadow = true;
      tbl.add(leg);
    });

    // Cute brass handles on each end
    const handleGeo = this._trackGeo(new THREE.TorusGeometry(0.08, 0.016, 6, 14, Math.PI));
    [-1.68, 1.68].forEach((hx) => {
      const h = new THREE.Mesh(handleGeo, goldMat);
      h.position.set(hx, 0.48, 0);
      h.rotation.y = Math.PI / 2;
      tbl.add(h);
    });

    // Pastel runner cloth down the center of the serving table
    const runner = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(3.0, 0.012, 0.38)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffe6f2', roughness: 0.85 }))
    );
    runner.position.y = 0.502;
    tbl.add(runner);

    this.servingTableGroup = tbl;
    this.group.add(tbl);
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

  _buildTableProps() {
    const THREE = this.THREE;
    const serveY = 0.508;
    const serveZ = 1.56;
    const plateMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.4 }));
    const goldMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.32, metalness: 0.4 }));
    const dishGeo = this._trackGeo(new THREE.CylinderGeometry(0.20, 0.16, 0.032, 16));
    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.22, 0.018, 6, 20));

    // All 5 selectable TEA_PARTY_ITEMS + kitchen-treat serving platter sit cleanly on the SEPARATE front serving table!
    const specs = [
      { key: 'tea_cup', action: 'dining_serve_item', itemId: 'tea_cup', x: -3.90, y: serveY, z: serveZ, color: '#ff9ec4' },
      { key: 'cucumber_sandwich', action: 'dining_serve_item', itemId: 'cucumber_sandwich', x: -3.38, y: serveY, z: serveZ, color: '#8ad492' },
      { key: 'cupcake', action: 'dining_serve_item', itemId: 'cupcake', x: -2.86, y: serveY, z: serveZ, color: '#ff96c0' },
      { key: 'macaron', action: 'dining_serve_item', itemId: 'macaron', x: -2.34, y: serveY, z: serveZ, color: '#d7b5f7' },
      { key: 'strawberry', action: 'dining_serve_item', itemId: 'strawberry', x: -1.82, y: serveY, z: serveZ, color: '#ff5e80' },
      { key: 'kitchen_treat_platter', action: 'dining_serve_kitchen_treat', x: -1.28, y: serveY, z: serveZ, color: '#ffd966', isPlatter: true },
    ];

    specs.forEach((sp, idx) => {
      const prop = new THREE.Group();
      prop.name = `dining_prop_${sp.key}`;
      prop.position.set(sp.x, sp.y, sp.z);
      const meta = {
        interactKind: sp.isPlatter ? 'dining_treat_platter' : 'dining_table_item',
        action: sp.action,
        itemId: sp.itemId || null,
      };
      prop.userData = { ...meta, key: sp.key, baseY: sp.y, phase: idx * 0.85 };

      const glowRing = new THREE.Mesh(
        ringGeo,
        this._trackMat(new THREE.MeshStandardMaterial({
          color: sp.color,
          emissive: sp.color,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          transparent: true,
          opacity: sp.isPlatter ? 0.68 : 0.46,
        }))
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = 0.02;
      if (sp.isPlatter) glowRing.scale.setScalar(1.16);
      prop.add(glowRing);
      prop.userData.glowRing = glowRing;

      if (sp.isPlatter) {
        const platter = new THREE.Mesh(
          this._trackGeo(new THREE.CylinderGeometry(0.22, 0.19, 0.036, 18)),
          goldMat
        );
        platter.position.y = 0.02;
        prop.add(platter);
        const rim = new THREE.Mesh(
          this._trackGeo(new THREE.TorusGeometry(0.215, 0.018, 6, 18)),
          plateMat
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.038;
        prop.add(rim);
        const miniDome = new THREE.Mesh(
          this._trackGeo(new THREE.SphereGeometry(0.088, 12, 10)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.45 }))
        );
        miniDome.position.y = 0.11;
        miniDome.scale.set(1.12, 0.88, 1.12);
        prop.add(miniDome);

        const col = makeHitCollider(THREE, 0.48, 0.38, 0.50, this._hitMat, meta, 0.18);
        col.name = 'dining_collider_kitchen_treat_platter';
        this._trackGeo(col.geometry);
        prop.add(col);
        this.tableColliders.push(col);
      } else {
        const dish = new THREE.Mesh(dishGeo, plateMat);
        dish.position.y = 0.016;
        prop.add(dish);

        const sample = buildFoodMesh(sp.itemId, THREE);
        sample.scale.setScalar(sp.itemId === 'cupcake' ? 1.24 : 1.18);
        sample.position.y = 0.032;
        sample.traverse((obj) => {
          if (obj.geometry) this._trackGeo(obj.geometry);
          if (obj.material) this._trackMat(obj.material);
        });
        prop.add(sample);

        const col = makeHitCollider(THREE, 0.46, 0.38, 0.48, this._hitMat, meta, 0.18);
        col.name = `dining_collider_${sp.itemId}`;
        this._trackGeo(col.geometry);
        prop.add(col);
        this.tableColliders.push(col);
      }

      this.group.add(prop);
      this.tableProps.push(prop);
    });
  }

  _buildSeatPlacards() {
    const THREE = this.THREE;
    const chairAccents = ['#ffb8d5', '#d8c2ff', '#a8e4f9', '#ffe0a3'];
    // Larger, high-contrast color-coded crown medallions hovering beside each chair (easy toddler target!)
    const placardOffsets = [
      { dx: -0.42, dy: 0.78, dz: 0.18, rotY: 0.25 },
      { dx: -0.58, dy: 1.05, dz: 0.12, rotY: 0.16 },
      { dx: 0.58, dy: 1.05, dz: 0.12, rotY: -0.16 },
      { dx: 0.42, dy: 0.78, dz: 0.18, rotY: -0.25 },
    ];
    const discGeo = this._trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.045, 20));
    const faceGeo = this._trackGeo(new THREE.CircleGeometry(0.21, 20));

    this.seats.forEach((seat, idx) => {
      const off = placardOffsets[idx] || { dx: 0, dy: 0.85, dz: 0.18, rotY: 0 };
      const accent = chairAccents[idx % chairAccents.length];
      const placard = new THREE.Group();
      placard.name = `dining_seat_placard_${idx}`;
      const px = seat.worldPos.x + off.dx;
      const py = seat.worldPos.y + off.dy;
      const pz = seat.worldPos.z + off.dz;
      placard.position.set(px, py, pz);
      placard.rotation.y = off.rotY;

      const meta = {
        interactKind: 'dining_seat_swap',
        action: 'dining_swap_seat',
        seatIndex: idx,
      };
      placard.userData = { ...meta, baseY: py, phase: idx * 1.15 };

      const disc = new THREE.Mesh(
        discGeo,
        this._trackMat(new THREE.MeshStandardMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 0.26,
          roughness: 0.42,
        }))
      );
      disc.rotation.x = Math.PI / 2;
      disc.castShadow = true;
      placard.add(disc);

      const faceTex = this._trackTex(makePlacardTexture(THREE, idx + 1, accent));
      if (faceTex) {
        const face = new THREE.Mesh(
          faceGeo,
          this._trackMat(new THREE.MeshBasicMaterial({ map: faceTex }))
        );
        face.position.z = 0.026;
        placard.add(face);
      }

      const col = makeHitCollider(THREE, 0.56, 0.56, 0.42, this._hitMat, meta, 0);
      col.name = `dining_seat_swap_collider_${idx}`;
      this._trackGeo(col.geometry);
      placard.add(col);

      this.group.add(placard);
      this.seatPlacards.push(placard);
      this.seatPlacardColliders.push(col);
    });
  }

  _pulseTableProp(key) {
    this.tablePopTimers.set(key, 0.42);
  }

  async syncFromSave() {
    const save = this.getSave();
    await Promise.all(
      this.seats.map((seat, idx) =>
        this.setSeatGuest(idx, save.teaPartySeats[idx], { silent: true })
      )
    );
  }

  async setSeatGuest(seatIndex, guestRef, { silent = false } = {}) {
    const seat = this.seats[seatIndex];
    if (!seat || !guestRef) return;
    const token = ++seat.loadToken;
    seat.guestRef = guestRef;

    const charData = getCharacterByRef(guestRef);
    // Cute pastel bouncing bunny silhouette immediately while Mrs. Brown Bunny (12 MB) loads!
    if (guestRef.kind === 'animal' && guestRef.id === 'bunny') {
      this._mountSeatPlaceholder(seat, charData, true);
    }

    const loaded = await this.loader.loadCharacter(guestRef);
    if (token !== seat.loadToken) return;

    if (seat.animator) seat.animator.dispose();
    if (seat.loadedMeta && seat.loadedMeta.kind === 'princess') {
      attachOutfitAndAccessories(seat.loadedMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (seat.root) {
      if (seat.root.userData?.isPlaceholder) disposeObjectTree(seat.root);
      this.group.remove(seat.root);
    }

    seat.loadedMeta = loaded;
    seat.root = loaded.group;
    seat.root.userData = { interactKind: 'dining_guest', action: 'dining_react_guest', seatIndex, guestRef };
    // Slightly scale tall princesses down when seated so they feel cozy around the tea table
    if (guestRef.kind === 'princess') {
      seat.root.scale.multiplyScalar(0.76);
    } else if (guestRef.kind === 'pokemon') {
      seat.root.scale.multiplyScalar(1.38);
    }
    seat.root.position.set(seat.worldPos.x, seat.worldPos.y, seat.worldPos.z);
    seat.root.rotation.y = seat.rotY;
    this.group.add(seat.root);

    seat.animator = new ActorAnimator(seat.root, loaded, this.THREE);
    if (guestRef.kind === 'princess') {
      const outfit = getOutfitForPrincess(this.getSave(), guestRef.id);
      attachOutfitAndAccessories(seat.loadedMeta, outfit, this.THREE);
      seat.animator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
      seat.animator.setPose('seated');
    }
    if (!silent) {
      const save = this.getSave();
      save.teaPartySeats[seatIndex] = guestRef;
      this.persist();
      seat.animator.triggerBounce();
      this.sound.playTap();
      this.particles.burst(
        { x: seat.worldPos.x, y: seat.worldPos.y + 0.65, z: seat.worldPos.z + 0.1 },
        { count: 10, kind: 'sparkle', spread: 0.6, lift: 1.5 }
      );
    }
  }

  refreshOutfitVisuals() {
    const save = this.getSave();
    this.seats.forEach((seat) => {
      if (seat.guestRef?.kind === 'princess' && seat.loadedMeta) {
        const outfit = getOutfitForPrincess(save, seat.guestRef.id);
        attachOutfitAndAccessories(seat.loadedMeta, outfit, this.THREE);
        if (seat.animator) {
          seat.animator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
        }
      }
    });
  }

  _mountSeatPlaceholder(seat, charData, isLoadingBunny) {
    if (seat.animator) seat.animator.dispose();
    if (seat.root) {
      if (seat.root.userData?.isPlaceholder) disposeObjectTree(seat.root);
      this.group.remove(seat.root);
    }
    const placeholder = buildFallbackCreature(charData, this.THREE, { isLoadingBunny });
    placeholder.position.set(seat.worldPos.x, seat.worldPos.y, seat.worldPos.z);
    placeholder.rotation.y = seat.rotY;
    placeholder.userData = { interactKind: 'dining_guest', action: 'dining_react_guest', seatIndex: seat.index, guestRef: seat.guestRef, isPlaceholder: true };
    seat.root = placeholder;
    seat.loadedMeta = null;
    this.group.add(placeholder);
    seat.animator = new ActorAnimator(placeholder, { isLoadingPlaceholder: true }, this.THREE);
    seat.animator.triggerBounce(1.2);
  }

  _clearSeatFood(seat) {
    if (seat.foodMesh) {
      this.group.remove(seat.foodMesh);
      disposeObjectTree(seat.foodMesh);
      seat.foodMesh = null;
    }
  }

  serveItem(itemId, seatIndex = -1) {
    const item = TEA_PARTY_ITEMS.find((t) => t.id === itemId);
    if (!item) return;

    this._pulseTableProp(itemId);

    // Serve targeted seat or all 4 seats together for joyous toddler taps!
    const targets = seatIndex >= 0 && this.seats[seatIndex] ? [this.seats[seatIndex]] : this.seats;

    targets.forEach((seat) => {
      this._clearSeatFood(seat);
      const mesh = buildFoodMesh(item.id, this.THREE);
      mesh.position.set(seat.platePos.x, seat.platePos.y, seat.platePos.z);
      this.group.add(mesh);
      seat.foodMesh = mesh;
      // Cup & treats clear cleanly after drinking/eating animation finishes
      seat.foodTimer = item.isDrink ? 2.1 : 2.3;

      if (seat.animator) {
        seat.animator.triggerEat(1.1);
        seat.animator.triggerDance(1.7);
      }
      this.particles.burst(
        { x: seat.platePos.x, y: seat.platePos.y + 0.35, z: seat.platePos.z },
        { count: 8, kind: 'heart', spread: 0.5, lift: 1.4 }
      );
      if (seat.guestRef) {
        this.onLove(getCharacterKey(seat.guestRef), Math.max(3, Math.round(item.loveBoost / 2)));
      }
    });

    if (item.isDrink) this.sound.playTeaSip();
    else this.sound.playMunch();
  }

  serveKitchenTreat(treatId = null) {
    const treat =
      (treatId && KITCHEN_TREATS.find((t) => t.id === treatId)) ||
      KITCHEN_TREATS[this._treatCycleIdx++ % KITCHEN_TREATS.length];
    if (!treat) return null;
    this._pulseTableProp('kitchen_treat_platter');
    return this._displayCenterpieceAndShare(treat, { isTransfer: false });
  }

  _displayCenterpieceAndShare(treat, { isTransfer = false } = {}) {
    if (this.centerTreatMesh) {
      this.group.remove(this.centerTreatMesh);
      disposeObjectTree(this.centerTreatMesh);
      this.centerTreatMesh = null;
    }

    const centerSpot = this.anchors.diningTableCenter || { x: -2.6, y: 0.89, z: 0.34 };
    const mesh = build3DTreatMesh(treat.id, this.THREE);
    mesh.position.set(centerSpot.x, centerSpot.y + 0.04, centerSpot.z + 0.62);
    mesh.scale.setScalar(1.05);
    this.group.add(mesh);
    this.centerTreatMesh = mesh;
    this.centerTreatTimer = isTransfer ? 3.2 : 2.6;

    this.seats.forEach((seat) => {
      this._clearSeatFood(seat);
      const mini = build3DTreatMesh(treat.id, this.THREE);
      mini.position.set(seat.platePos.x, seat.platePos.y, seat.platePos.z);
      mini.scale.setScalar(0.54);
      this.group.add(mini);
      seat.foodMesh = mini;
      seat.foodTimer = isTransfer ? 2.9 : 2.4;

      if (seat.animator) {
        seat.animator.triggerEat(1.1);
        seat.animator.triggerDance(2.2);
      }
      this.particles.burst(
        { x: seat.worldPos.x, y: seat.worldPos.y + 0.72, z: seat.worldPos.z + 0.1 },
        { count: 10, kind: 'heart', spread: 0.65, lift: 1.8 }
      );
      if (seat.guestRef) {
        this.onLove(getCharacterKey(seat.guestRef), Math.max(4, Math.round((treat.loveBoost || 12) / 3)));
      }
    });

    this.particles.burst(
      { x: centerSpot.x, y: centerSpot.y + 0.45, z: centerSpot.z + 0.34 },
      { count: isTransfer ? 22 : 16, kind: 'confetti', spread: 1.1, lift: 2.3 }
    );
    if (isTransfer) this.sound.playCelebration();
    else this.sound.playMunch();
    return treat;
  }

  presentPendingTeaTreat() {
    const save = this.getSave();
    const treatId = save.kitchen?.pendingTeaTreat;
    if (!treatId) return null;
    const treat = KITCHEN_TREATS.find((t) => t.id === treatId);
    if (!treat) {
      setPendingTeaTreat(save, null);
      this.persist();
      return null;
    }

    this._displayCenterpieceAndShare(treat, { isTransfer: true });

    // Re-read current save (onLove returns a fresh sanitized save object via persistSave)
    setPendingTeaTreat(this.getSave(), null);
    this.persist();
    return treat;
  }

  tapSeat(seatIndex) {
    const seat = this.seats[seatIndex];
    if (!seat) return;
    const isPrincess = seat.guestRef && seat.guestRef.kind === 'princess';
    if (seat.animator) {
      if (isPrincess) seat.animator.triggerWave(1.2);
      else seat.animator.triggerBounce(0.7);
    }
    // Other guests happily bounce/dance along!
    this.seats.forEach((other, idx) => {
      if (idx !== seatIndex && other.animator) {
        other.animator.triggerDance(1.4);
      }
    });
    this.sound.playWave();
    this.particles.burst(
      { x: seat.worldPos.x, y: seat.worldPos.y + 0.72, z: seat.worldPos.z + 0.1 },
      { count: 12, kind: 'heart', spread: 0.65, lift: 1.7 }
    );
    if (seat.guestRef) {
      this.onLove(getCharacterKey(seat.guestRef), 5);
    }
  }

  getInteractiveObjects() {
    // Prioritize front clickable 3D props/colliders before seated guest meshes
    const arr = [
      ...this.seatPlacardColliders,
      ...this.seatPlacards,
      ...this.tableColliders,
      ...this.tableProps,
    ];
    this.seats.forEach((s) => {
      if (s.root) arr.push(s.root);
    });
    return arr;
  }

  update(dt, elapsed) {
    // Subtle idle float/glow on table props & seat-swap placards
    this.tableProps.forEach((prop) => {
      const key = prop.userData.key;
      const baseY = prop.userData.baseY || 0.89;
      let t = this.tablePopTimers.get(key) || 0;
      if (t > 0) {
        t = Math.max(0, t - dt);
        this.tablePopTimers.set(key, t);
        const pop = Math.sin((1 - t / 0.42) * Math.PI);
        prop.position.y = baseY + pop * 0.09;
        prop.scale.setScalar(1 + pop * 0.18);
      } else {
        prop.position.y = baseY;
        prop.scale.setScalar(1);
      }
      if (prop.userData.glowRing) {
        const pulse = 0.28 + Math.sin(elapsed * 2.8 + prop.userData.phase) * 0.18;
        prop.userData.glowRing.material.opacity = key === 'kitchen_treat_platter' ? pulse + 0.2 : pulse;
      }
    });

    this.seatPlacards.forEach((placard) => {
      const baseY = placard.userData.baseY || 0.5;
      placard.position.y = baseY + Math.sin(elapsed * 2.4 + placard.userData.phase) * 0.018;
    });

    this.seats.forEach((seat) => {
      if (seat.animator) seat.animator.update(dt, elapsed);
      if (seat.foodMesh && seat.foodTimer > 0) {
        seat.foodTimer -= dt;
        // Shrink & fade gently right before clearing (cup clears after drinking!)
        if (seat.foodTimer < 0.55) {
          const s = Math.max(0.01, seat.foodTimer / 0.55);
          seat.foodMesh.scale.setScalar(s);
        }
        if (seat.foodTimer <= 0) {
          this._clearSeatFood(seat);
        }
      }
    });

    if (this.centerTreatMesh && this.centerTreatTimer > 0) {
      this.centerTreatTimer -= dt;
      this.centerTreatMesh.rotation.y += dt * 1.4;
      if (this.centerTreatTimer < 0.6) {
        const s = Math.max(0.01, (this.centerTreatTimer / 0.6) * 1.15);
        this.centerTreatMesh.scale.setScalar(s);
      }
      if (this.centerTreatTimer <= 0) {
        this.group.remove(this.centerTreatMesh);
        disposeObjectTree(this.centerTreatMesh);
        this.centerTreatMesh = null;
      }
    }
  }

  dispose() {
    this.seats.forEach((seat) => {
      if (seat.animator) seat.animator.dispose();
      if (seat.loadedMeta && seat.loadedMeta.kind === 'princess') {
        attachOutfitAndAccessories(seat.loadedMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
      }
      this._clearSeatFood(seat);
    });
    if (this.centerTreatMesh) {
      this.group.remove(this.centerTreatMesh);
      disposeObjectTree(this.centerTreatMesh);
      this.centerTreatMesh = null;
    }
    if (this.servingTableGroup) {
      this.group.remove(this.servingTableGroup);
      this.servingTableGroup = null;
    }
    this._sharedGeos.forEach((g) => g.dispose());
    this._sharedMats.forEach((m) => m.dispose());
    this._sharedTextures.forEach((t) => t.dispose());
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this.scene.remove(this.group);
  }
}

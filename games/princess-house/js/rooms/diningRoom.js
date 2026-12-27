/* Dining Room (Tea Party Mode) controller: 4 cozy guest seats, serving food/drink (teacup clears after sipping), happy dance, and wave. */
import {
  TEA_PARTY_ITEMS,
  getCharacterByRef,
  getCharacterKey,
} from '../core/assetManifest.js';
import { buildFallbackCreature } from '../scene/modelNormalizer.js';
import { ActorAnimator } from '../scene/animator.js';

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
    const bot = top.clone();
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
      animator: null,
      foodMesh: null,
      foodTimer: 0,
      loadToken: 0,
      guestRef: null,
    }));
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
    if (seat.root) this.group.remove(seat.root);

    seat.root = loaded.group;
    seat.root.userData = { interactKind: 'dining_guest', seatIndex, guestRef };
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

  _mountSeatPlaceholder(seat, charData, isLoadingBunny) {
    if (seat.animator) seat.animator.dispose();
    if (seat.root) this.group.remove(seat.root);
    const placeholder = buildFallbackCreature(charData, this.THREE, { isLoadingBunny });
    placeholder.position.set(seat.worldPos.x, seat.worldPos.y, seat.worldPos.z);
    placeholder.rotation.y = seat.rotY;
    placeholder.userData = { interactKind: 'dining_guest', seatIndex: seat.index, guestRef: seat.guestRef };
    seat.root = placeholder;
    this.group.add(placeholder);
    seat.animator = new ActorAnimator(placeholder, { isLoadingPlaceholder: true }, this.THREE);
    seat.animator.triggerBounce(1.2);
  }

  serveItem(itemId, seatIndex = -1) {
    const item = TEA_PARTY_ITEMS.find((t) => t.id === itemId);
    if (!item) return;

    // Serve targeted seat or all 4 seats together for joyous toddler taps!
    const targets = seatIndex >= 0 && this.seats[seatIndex] ? [this.seats[seatIndex]] : this.seats;

    targets.forEach((seat) => {
      if (seat.foodMesh) {
        this.group.remove(seat.foodMesh);
        seat.foodMesh = null;
      }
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
    return this.seats.map((s) => s.root).filter(Boolean);
  }

  update(dt, elapsed) {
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
          this.group.remove(seat.foodMesh);
          seat.foodMesh = null;
        }
      }
    });
  }

  dispose() {
    this.seats.forEach((seat) => {
      if (seat.animator) seat.animator.dispose();
      if (seat.foodMesh) this.group.remove(seat.foodMesh);
    });
    this.scene.remove(this.group);
  }
}

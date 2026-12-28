/* Kitchen (Meal-Maker & Tasting Mode): single-tap 1-3 ingredients, mixing bowl, Bake/Mix sparkle rise, 6 cute 3D treats, sweet Easter egg. */
import {
  KITCHEN_INGREDIENTS,
  SWEET_EASTER_EGG_DEX_SET,
  pickTreatFromIngredients,
  getCharacterByRef,
  getCharacterKey,
} from '../core/assetManifest.js';
import { recordRecipeBaked, recordBuddyFed, getOutfitForPrincess, getPrincessForRoom, setPendingTeaTreat } from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

export function build3DTreatMesh(treatId, THREE) {
  const g = new THREE.Group();
  g.name = `treat_${treatId}`;

  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.22, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.42 })
  );
  plate.position.y = 0.02;
  plate.receiveShadow = true;
  g.add(plate);

  if (treatId === 'berry_cupcake') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.1, 0.16, 14),
      new THREE.MeshStandardMaterial({ color: '#f5c493', roughness: 0.85 })
    );
    cup.position.y = 0.11;
    g.add(cup);
    const frost = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.62 })
    );
    frost.scale.set(1, 0.78, 1);
    frost.position.y = 0.21;
    g.add(frost);
    const berry = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#ff4d79', roughness: 0.35 })
    );
    berry.position.y = 0.34;
    g.add(berry);
  } else if (treatId === 'macaron_tower') {
    const cols = ['#d7b5f7', '#ffb8d5', '#a8e8c8'];
    cols.forEach((c, i) => {
      const r = 0.17 - i * 0.032;
      const mac = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, 0.075, 18),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 })
      );
      mac.position.y = 0.075 + i * 0.095;
      g.add(mac);
      const cream = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.028, 16),
        new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.72 })
      );
      cream.position.y = 0.075 + i * 0.095;
      g.add(cream);
    });
  } else if (treatId === 'strawberry_shortcake') {
    const cake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: '#fff5eb', roughness: 0.78 })
    );
    cake.position.y = 0.13;
    g.add(cake);
    const jam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.194, 0.194, 0.045, 20),
      new THREE.MeshStandardMaterial({ color: '#ff6f91', roughness: 0.5 })
    );
    jam.position.y = 0.13;
    g.add(jam);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#ff4d79', roughness: 0.35 })
      );
      b.position.set(Math.cos(a) * 0.09, 0.25, Math.sin(a) * 0.09);
      g.add(b);
    }
  } else if (treatId === 'star_cookie') {
    const cookie = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.06, 5),
      new THREE.MeshStandardMaterial({ color: '#ffe07d', roughness: 0.75 })
    );
    cookie.position.y = 0.08;
    g.add(cookie);
    [[-0.06, 0.03], [0.06, -0.02], [0.0, 0.07]].forEach(([x, z]) => {
      const chip = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#824d36', roughness: 0.5 })
      );
      chip.position.set(x, 0.115, z);
      g.add(chip);
    });
  } else if (treatId === 'frosted_donut') {
    const base = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.065, 12, 22),
      new THREE.MeshStandardMaterial({ color: '#f2bd74', roughness: 0.75 })
    );
    base.rotation.x = Math.PI / 2;
    base.position.y = 0.11;
    g.add(base);
    const frost = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.056, 10, 22),
      new THREE.MeshStandardMaterial({ color: '#ff96c5', roughness: 0.48 })
    );
    frost.rotation.x = Math.PI / 2;
    frost.position.y = 0.135;
    g.add(frost);
  } else {
    // Honey pancake stack
    [0, 1, 2].forEach((i) => {
      const pan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19 - i * 0.015, 0.19 - i * 0.015, 0.05, 18),
        new THREE.MeshStandardMaterial({ color: i === 2 ? '#ffcf56' : '#f7c982', roughness: 0.72 })
      );
      pan.position.y = 0.065 + i * 0.052;
      g.add(pan);
    });
    const butter = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.04, 0.075),
      new THREE.MeshStandardMaterial({ color: '#fff5b8', roughness: 0.45 })
    );
    butter.position.y = 0.21;
    g.add(butter);
  }
  return g;
}

export class KitchenRoomController {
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
    this.group.name = 'kitchen_actors';
    scene.add(this.group);

    this.selectedIngredients = [];
    this.readyTreat = null;
    this.treatMesh = null;
    this.treatRise = 0;
    this.bowlFillMesh = null;
    this.bowlSwirlTimer = 0;
    this.ingPuffs = [];

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    this._buildMixingBowl();
  }

  _buildMixingBowl() {
    const THREE = this.THREE;
    const bowl = new THREE.Group();
    bowl.name = 'kitchen_mixing_bowl';
    bowl.position.set(this.anchors.kitchenBowl.x, this.anchors.kitchenBowl.y, this.anchors.kitchenBowl.z);
    bowl.userData = { interactKind: 'kitchen_bowl' };

    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.16, 0.2, 18, 1, false),
      new THREE.MeshStandardMaterial({ color: '#ffb8d5', roughness: 0.42, metalness: 0.06 })
    );
    shell.position.y = 0.1;
    shell.castShadow = true;
    bowl.add(shell);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.255, 0.028, 8, 22),
      new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.35 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.2;
    bowl.add(rim);

    this.bowlFillMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 18),
      new THREE.MeshStandardMaterial({ color: '#fff4d6', roughness: 0.55 })
    );
    this.bowlFillMesh.rotation.x = -Math.PI / 2;
    this.bowlFillMesh.position.y = 0.195;
    this.bowlFillMesh.visible = false;
    bowl.add(this.bowlFillMesh);

    this.bowlGroup = bowl;
    this.group.add(bowl);
  }

  async syncFromSave() {
    const save = this.getSave();
    const buddyRef = save.kitchen?.buddy || { kind: 'pokemon', id: '869' };
    await Promise.all([
      this.setPrincess(getPrincessForRoom(save, 'kitchen'), { silent: true }),
      this.setBuddy(buddyRef, { silent: true }),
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
    this.princessRoot.userData = { interactKind: 'kitchen_princess', princessId };
    this.princessRoot.position.set(
      this.anchors.kitchenPrincess.x,
      this.anchors.kitchenPrincess.y,
      this.anchors.kitchenPrincess.z
    );
    this.princessRoot.rotation.y = 0.35;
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
    const pid = this.princessRoot?.userData?.princessId || getPrincessForRoom(this.getSave(), 'kitchen');
    const outfit = getOutfitForPrincess(this.getSave(), pid);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
  }

  async setBuddy(buddyRef, { silent = false } = {}) {
    const token = ++this.buddyToken;
    const charData = getCharacterByRef(buddyRef);
    const kitCam = defaultRoomRegistry.getRoom('kitchen')?.camera?.pos || [2.8, 2.15, 5.7];
    const buddyYaw = computeFacingYaw(
      this.anchors.kitchenBuddy,
      this.anchors.kitchenPrincess,
      { x: kitCam[0], y: kitCam[1], z: kitCam[2] },
      { camBlend: 0.35 }
    );
    if (buddyRef?.kind === 'animal' && buddyRef?.id === 'bunny') {
      if (this.buddyAnimator) this.buddyAnimator.dispose();
      if (this.buddyRoot) {
        if (this.buddyRoot.userData?.isPlaceholder) disposeObjectTree(this.buddyRoot);
        this.group.remove(this.buddyRoot);
      }
      const ph = buildFallbackCreature(charData, this.THREE, { isLoadingBunny: true });
      ph.position.set(this.anchors.kitchenBuddy.x, this.anchors.kitchenBuddy.y, this.anchors.kitchenBuddy.z);
      ph.rotation.y = buddyYaw;
      ph.userData = { interactKind: 'kitchen_buddy', buddyRef, isPlaceholder: true };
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
    this.buddyRoot.userData = { interactKind: 'kitchen_buddy', buddyRef };
    if (buddyRef?.kind === 'pokemon') {
      this.buddyRoot.scale.multiplyScalar(1.22);
    }
    this.buddyRoot.position.set(
      this.anchors.kitchenBuddy.x,
      this.anchors.kitchenBuddy.y,
      this.anchors.kitchenBuddy.z
    );
    this.buddyRoot.rotation.y = buddyYaw;
    this.group.add(this.buddyRoot);
    this.buddyAnimator = new ActorAnimator(this.buddyRoot, loaded, this.THREE);

    if (!silent) {
      const save = this.getSave();
      if (!save.kitchen) save.kitchen = { favoriteRecipes: {}, totalBaked: 0, buddyFeedCounts: {}, buddy: buddyRef };
      save.kitchen.buddy = buddyRef;
      this.persist();
      this.buddyAnimator.triggerBounce();
      this.sound.playLoveHeart();
      this.onStateChange();
    }
  }

  addIngredient(ingredientId) {
    const ing = KITCHEN_INGREDIENTS.find((i) => i.id === ingredientId);
    if (!ing) return false;
    if (this.selectedIngredients.length >= 3) {
      this.selectedIngredients.shift();
    }
    this.selectedIngredients.push(ingredientId);

    // Update bowl swirl tint & splash particle burst
    if (this.bowlFillMesh) {
      this.bowlFillMesh.visible = true;
      this.bowlFillMesh.material.color.set(ing.color);
    }
    this.bowlSwirlTimer = 0.55;
    this.sound.playIngredientSplash();
    this.particles.burst(
      {
        x: this.anchors.kitchenBowl.x,
        y: this.anchors.kitchenBowl.y + 0.35,
        z: this.anchors.kitchenBowl.z,
      },
      { count: 12, kind: 'sparkle', spread: 0.55, lift: 1.7 }
    );
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.42);
    this.onStateChange();
    return true;
  }

  bakeTreat() {
    if (this.selectedIngredients.length === 0) {
      // Friendly toddler fallback: toss in berries automatically so Bake always delights!
      this.selectedIngredients = ['berries', 'cream'];
    }
    const treat = pickTreatFromIngredients(this.selectedIngredients);
    this.readyTreat = treat;
    this.selectedIngredients = [];

    if (this.bowlFillMesh) this.bowlFillMesh.visible = false;
    if (this.treatMesh) {
      this.group.remove(this.treatMesh);
      this.treatMesh = null;
    }

    const mesh = build3DTreatMesh(treat.id, this.THREE);
    mesh.position.set(
      this.anchors.kitchenTreatSpot.x,
      this.anchors.kitchenTreatSpot.y,
      this.anchors.kitchenTreatSpot.z
    );
    mesh.userData = { interactKind: 'kitchen_treat', treatId: treat.id };
    mesh.scale.setScalar(0.1);
    this.treatMesh = mesh;
    this.treatRise = 0.72;
    this.group.add(mesh);

    const save = this.getSave();
    recordRecipeBaked(save, treat.id);
    this.persist();

    this.sound.playOvenBake();
    this.particles.burst(
      {
        x: this.anchors.kitchenTreatSpot.x,
        y: this.anchors.kitchenTreatSpot.y + 0.42,
        z: this.anchors.kitchenTreatSpot.z,
      },
      { count: 20, kind: 'sparkle', spread: 0.85, lift: 2.2 }
    );
    if (this.princessAnimator) this.princessAnimator.triggerBounce(0.65);
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.75);
    this.onStateChange();
    return treat;
  }

  serveTreat() {
    if (!this.readyTreat) {
      // Gentle zero-fail fallback: bake & serve on single tap if no treat is waiting
      this.bakeTreat();
    }
    const treat = this.readyTreat;
    const save = this.getSave();
    const buddyRef = save.kitchen?.buddy || { kind: 'pokemon', id: '869' };
    const isSweetEasterEgg =
      buddyRef.kind === 'pokemon' && SWEET_EASTER_EGG_DEX_SET.has(Number(buddyRef.id));

    recordBuddyFed(save, getCharacterKey(buddyRef));
    this.persist();

    // Eat / happy hop / spin animations
    if (this.princessAnimator) {
      this.princessAnimator.triggerEat(1.0);
      this.princessAnimator.triggerTwirl(0.9);
    }
    if (this.buddyAnimator) {
      this.buddyAnimator.triggerEat(1.1);
      this.buddyAnimator.triggerDance(1.9);
    }

    // Sweet Easter Egg: extra pastel frosting/confetti sparkles for Alcremie (869), Swirlix (684), Fidough (926), Eevee (133)!
    if (isSweetEasterEgg) {
      this.sound.playSweetEasterEgg();
      this.particles.burst(
        {
          x: this.anchors.kitchenBuddy.x,
          y: this.anchors.kitchenBuddy.y + 0.85,
          z: this.anchors.kitchenBuddy.z + 0.1,
        },
        { count: 32, kind: 'confetti', spread: 1.5, lift: 2.8 }
      );
      this.particles.burst(
        {
          x: this.anchors.kitchenTreatSpot.x,
          y: this.anchors.kitchenTreatSpot.y + 0.65,
          z: this.anchors.kitchenTreatSpot.z,
        },
        { count: 16, kind: 'heart', spread: 1.0, lift: 2.0 }
      );
    } else {
      this.sound.playMunch();
      this.particles.burst(
        {
          x: this.anchors.kitchenBuddy.x,
          y: this.anchors.kitchenBuddy.y + 0.72,
          z: this.anchors.kitchenBuddy.z + 0.1,
        },
        { count: 16, kind: 'heart', spread: 0.85, lift: 1.9 }
      );
    }

    // Award Love Meter XP to both princess & buddy
    const boost = treat?.loveBoost || 12;
    this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'kitchen') }), Math.round(boost / 2));
    this.onLove(getCharacterKey(buddyRef), Math.round(boost / 2) + (isSweetEasterEgg ? 4 : 0));

    // Clear treat cleanly after serving
    if (this.treatMesh) {
      this.group.remove(this.treatMesh);
      this.treatMesh = null;
    }
    this.readyTreat = null;
    this.onStateChange();
    return { treat, isSweetEasterEgg };
  }

  transferToTeaParty() {
    if (!this.readyTreat) return null;
    const treat = this.readyTreat;
    const save = this.getSave();
    setPendingTeaTreat(save, treat.id);
    this.persist();

    if (this.treatMesh) {
      this.group.remove(this.treatMesh);
      this.treatMesh = null;
    }
    this.readyTreat = null;
    this.sound.playRoomChime();
    this.onStateChange();
    return treat;
  }

  getInteractiveObjects() {
    const arr = [this.bowlGroup];
    if (this.treatMesh) arr.push(this.treatMesh);
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);

    if (this.bowlSwirlTimer > 0 && this.bowlGroup) {
      this.bowlSwirlTimer = Math.max(0, this.bowlSwirlTimer - dt);
      this.bowlGroup.scale.setScalar(1 + Math.sin(this.bowlSwirlTimer * 24) * 0.09);
      if (this.bowlSwirlTimer === 0) this.bowlGroup.scale.setScalar(1);
    }

    if (this.treatMesh) {
      if (this.treatRise > 0) {
        this.treatRise = Math.max(0, this.treatRise - dt);
        const p = 1 - this.treatRise / 0.72;
        const bounce = 1 + Math.sin(p * Math.PI) * 0.25;
        this.treatMesh.scale.setScalar(Math.min(1.05, p * 1.15) * (p > 0.7 ? 1 : bounce));
        this.treatMesh.position.y = this.anchors.kitchenTreatSpot.y + Math.sin(p * Math.PI) * 0.22;
      } else {
        this.treatMesh.rotation.y = Math.sin(elapsed * 1.6) * 0.35;
      }
    }
  }

  dispose() {
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.treatMesh) this.group.remove(this.treatMesh);
    this.scene.remove(this.group);
  }
}

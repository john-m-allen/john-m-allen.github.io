/* Bedroom (Dress-Up Mode) controller: active princess, pastel dress accents, 5 toggleable accessories, cute buddy. */
import {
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
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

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
  }

  async syncFromSave() {
    const save = this.getSave();
    await Promise.all([
      this.setPrincess(getPrincessForRoom(save, 'bedroom'), { silent: true }),
      this.setBuddy(save.activeBuddy, { silent: true }),
    ]);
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
    this.princessRoot.userData = { interactKind: 'bedroom_princess', princessId };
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
  }

  onToggleAccessory(accessoryId) {
    const save = this.getSave();
    const { equipped } = toggleAccessory(save, getPrincessForRoom(save, 'bedroom'), accessoryId);
    this.persist();
    this.applyOutfitVisuals(getPrincessForRoom(save, 'bedroom'));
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
      this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'bedroom') }), 6);
    }
    return equipped;
  }

  onSelectDressAccent(accentId) {
    const save = this.getSave();
    setDressAccent(save, getPrincessForRoom(save, 'bedroom'), accentId);
    this.persist();
    this.applyOutfitVisuals(getPrincessForRoom(save, 'bedroom'));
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
    this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'bedroom') }), 5);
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
    this.buddyRoot.userData = { interactKind: 'bedroom_buddy', buddyRef };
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
    placeholder.userData = { isPlaceholder: true };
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
    const list = [];
    if (this.princessRoot) list.push(this.princessRoot);
    if (this.buddyRoot) list.push(this.buddyRoot);
    return list;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);
  }

  dispose() {
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    this.scene.remove(this.group);
  }
}

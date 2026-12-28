/* Pet Patio Room controller: sunny fenced lawn, 2nd visiting friend slot, bouncing fetch ball, poppable iridescent bubbles, brush & rest bed. */
import { getCharacterByRef, getCharacterKey } from '../core/assetManifest.js';
import { PET_PATIO_BALL_COLORS, getOutfitForPrincess, getPrincessForRoom } from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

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

    this._buildFetchBall();
  }

  _buildFetchBall() {
    const THREE = this.THREE;
    const save = this.getSave();
    const color = save.petPatio?.ballColor || PET_PATIO_BALL_COLORS[0];
    const ball = new THREE.Group();
    ball.name = 'pet_patio_ball';
    const bPos = this.anchors.petPatioBall;
    ball.position.set(bPos.x, bPos.y, bPos.z);
    ball.userData = { interactKind: 'patio_ball' };

    const sphereMat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), sphereMat);
    sphere.castShadow = true;
    ball.add(sphere);

    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.182, 0.025, 8, 20),
      new THREE.MeshStandardMaterial({ color: '#ffe066', roughness: 0.45 })
    );
    stripe.rotation.x = Math.PI / 2;
    ball.add(stripe);

    this.ballSphereMat = sphereMat;
    this.ballMesh = ball;
    this.group.add(ball);
  }

  async syncFromSave() {
    const save = this.getSave();
    const visitorRef = save.petPatio?.visitingFriend || { kind: 'pokemon', id: '133' };
    if (this.ballSphereMat && save.petPatio?.ballColor) {
      this.ballSphereMat.color.set(save.petPatio.ballColor);
    }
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
    this.princessRoot.userData = { interactKind: 'patio_princess', princessId };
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
      ph.userData = { interactKind: 'patio_buddy', buddyRef, isPlaceholder: true };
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
    this.buddyRoot.userData = { interactKind: 'patio_buddy', buddyRef };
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
      ph.userData = { interactKind: 'patio_visitor', visitorRef, isPlaceholder: true };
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
    this.visitorRoot.userData = { interactKind: 'patio_visitor', visitorRef };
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

  tossBall() {
    const save = this.getSave();
    const curIdx = PET_PATIO_BALL_COLORS.indexOf(save.petPatio?.ballColor || '#ff9ec4');
    const nextColor = PET_PATIO_BALL_COLORS[(curIdx + 1) % PET_PATIO_BALL_COLORS.length];
    if (!save.petPatio) save.petPatio = { visitingFriend: { kind: 'pokemon', id: '133' }, ballColor: nextColor, treatCount: 0 };
    save.petPatio.ballColor = nextColor;
    this.persist();

    if (this.ballSphereMat) this.ballSphereMat.color.set(nextColor);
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

  brushFriends() {
    const save = this.getSave();
    if (!save.petPatio) save.petPatio = { visitingFriend: { kind: 'pokemon', id: '133' }, ballColor: '#ff9ec4', treatCount: 0 };
    save.petPatio.treatCount = (save.petPatio.treatCount || 0) + 1;
    this.persist();

    this.sound.playLoveHeart();
    if (this.buddyAnimator) this.buddyAnimator.triggerDance(1.5);
    if (this.visitorAnimator) this.visitorAnimator.triggerDance(1.5);
    if (this.princessAnimator) this.princessAnimator.triggerTwirl(0.75);
    this.particles.burst(
      { x: this.anchors.petPatioBuddy.x, y: this.anchors.petPatioBuddy.y + 0.72, z: this.anchors.petPatioBuddy.z },
      { count: 14, kind: 'heart', spread: 0.85, lift: 1.8 }
    );
    this.particles.burst(
      { x: this.anchors.petPatioVisitor.x, y: this.anchors.petPatioVisitor.y + 0.72, z: this.anchors.petPatioVisitor.z },
      { count: 14, kind: 'heart', spread: 0.85, lift: 1.8 }
    );
    this.onLove(getCharacterKey(save.activeBuddy), 5);
    if (save.petPatio.visitingFriend) {
      this.onLove(getCharacterKey(save.petPatio.visitingFriend), 5);
    }
  }

  cozyRest() {
    this.sound.playBloomChime();
    if (this.buddyAnimator) this.buddyAnimator.triggerEat(1.0);
    if (this.visitorAnimator) this.visitorAnimator.triggerEat(1.0);
    this.particles.burst(
      { x: this.anchors.petPatioBed.x, y: this.anchors.petPatioBed.y + 0.55, z: this.anchors.petPatioBed.z },
      { count: 14, kind: 'heart', spread: 0.65, lift: 1.5 }
    );
    this.onLove(getCharacterKey(this.getSave().activeBuddy), 4);
  }

  getInteractiveObjects() {
    const arr = [...this.bubbles];
    if (this.ballMesh) arr.push(this.ballMesh);
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    if (this.visitorRoot) arr.push(this.visitorRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);
    if (this.visitorAnimator) this.visitorAnimator.update(dt, elapsed);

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
    if (this.ballMesh) disposeObjectTree(this.ballMesh);
    this.bubbles.forEach((b) => disposeObjectTree(b));
    this.bubbles = [];
    this.scene.remove(this.group);
  }
}

/* Classroom (Scissor PiP Mini-Puzzles): Three.js Scissor-Viewport PiP preview + 3 zero-fail single-tap toddler puzzles. */
import {
  CLASSROOM_PUZZLE_POOLS,
  CLASSROOM_COLOR_GROUPS,
  getPokemonByDex,
  getCharacterKey,
} from '../core/assetManifest.js';
import { recordClassroomSticker, getOutfitForPrincess, getPrincessForRoom } from '../core/saveSystem.js';
import { attachOutfitAndAccessories } from '../scene/modelNormalizer.js';
import { ActorAnimator } from '../scene/animator.js';

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class ClassroomRoomController {
  constructor({ scene, THREE, loader, anchors, particles, sound, getSave, persist, onLove, onPuzzleUpdate }) {
    this.scene = scene;
    this.THREE = THREE;
    this.loader = loader;
    this.anchors = anchors;
    this.particles = particles;
    this.sound = sound;
    this.getSave = getSave;
    this.persist = persist;
    this.onLove = onLove;
    this.onPuzzleUpdate = onPuzzleUpdate || (() => {});

    this.group = new THREE.Group();
    this.group.name = 'classroom_actors';
    scene.add(this.group);

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    // Dedicated Scissor-Viewport Picture-in-Picture mini 3D scene
    this.pipScene = new THREE.Scene();
    this.pipScene.background = new THREE.Color('#fff5fa');
    this.pipCamera = new THREE.PerspectiveCamera(36, 1, 0.2, 30);
    this.pipCamera.position.set(0, 0.72, 2.9);
    this.pipCamera.lookAt(0, 0.36, 0);

    const pipHemi = new THREE.HemisphereLight('#ffffff', '#f5d8e8', 1.35);
    const pipKey = new THREE.DirectionalLight('#fff2e0', 1.3);
    pipKey.position.set(3, 5, 4);
    const pipFill = new THREE.DirectionalLight('#cde6ff', 0.65);
    pipFill.position.set(-3, 2, 2);
    this.pipScene.add(pipHemi, pipKey, pipFill);

    // Cute pastel circular pedestal stage inside the PiP window
    const stageMat = new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.78 });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.24, 0.14, 28), stageMat);
    stage.position.set(0, -0.07, 0);
    this.pipScene.add(stage);

    this.pipActorsGroup = new THREE.Group();
    this.pipScene.add(this.pipActorsGroup);
    this.pipAnimators = [];
    this.pipSavedMats = [];
    this.pipLoadToken = 0;
    this.pipRectEl = null;

    // Active puzzle state
    this.puzzleType = 'find_friend'; // 'find_friend' | 'how_many' | 'color_match'
    this.puzzle = null;
    this.solved = false;
    this._nextTimer = 0;
  }

  setPipFrameElement(el) {
    this.pipRectEl = el;
  }

  async syncFromSave() {
    const save = this.getSave();
    await this.setPrincess(getPrincessForRoom(save, 'classroom'), { silent: true });
    if (!this.puzzle) {
      await this.startPuzzle(this.puzzleType);
    }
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
    this.princessRoot.userData = { interactKind: 'classroom_princess', princessId };
    this.princessRoot.position.set(
      this.anchors.classroomPrincess.x,
      this.anchors.classroomPrincess.y,
      this.anchors.classroomPrincess.z
    );
    this.princessRoot.rotation.y = -0.3;
    this.group.add(this.princessRoot);
    this.princessAnimator = new ActorAnimator(this.princessRoot, loaded, this.THREE);
    this.refreshOutfitVisuals();
    if (!silent) {
      this.princessAnimator.triggerWave(0.8);
    }
  }

  refreshOutfitVisuals() {
    if (!this.princessMeta) return;
    const pid = this.princessRoot?.userData?.princessId || getPrincessForRoom(this.getSave(), 'classroom');
    const outfit = getOutfitForPrincess(this.getSave(), pid);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
  }

  _disposeSavedSilhouetteMats() {
    const seen = new Set();
    this.pipSavedMats.forEach(({ silMat }) => {
      if (silMat && !seen.has(silMat)) {
        seen.add(silMat);
        if (typeof silMat.dispose === 'function') silMat.dispose();
      }
    });
    this.pipSavedMats = [];
  }

  _clearPipActors() {
    this.pipAnimators.forEach((a) => a.dispose());
    this.pipAnimators = [];
    this._disposeSavedSilhouetteMats();
    while (this.pipActorsGroup.children.length > 0) {
      this.pipActorsGroup.remove(this.pipActorsGroup.children[0]);
    }
  }

  _applySilhouette(root, enabled) {
    if (!root) return;
    if (enabled) {
      this._disposeSavedSilhouetteMats();
      const silMat = new this.THREE.MeshBasicMaterial({ color: '#6b4d78' });
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        this.pipSavedMats.push({ mesh: obj, mat: obj.material, silMat });
        obj.material = silMat;
      });
    } else if (this.pipSavedMats.length > 0) {
      this.pipSavedMats.forEach(({ mesh, mat }) => {
        mesh.material = mat;
      });
      this._disposeSavedSilhouetteMats();
    }
  }

  async startPuzzle(type = 'find_friend') {
    this.puzzleType = type;
    this.solved = false;
    window.clearTimeout(this._nextTimer);

    const token = ++this.pipLoadToken;
    this._clearPipActors();

    if (type === 'find_friend') {
      const targetDex = pickRandom(CLASSROOM_PUZZLE_POOLS.find_friend);
      const others = shuffle(CLASSROOM_PUZZLE_POOLS.find_friend.filter((d) => d !== targetDex)).slice(0, 2);
      const choices = shuffle([targetDex, ...others]).map((dex) => ({
        value: dex,
        label: getPokemonByDex(dex)?.name || `#${dex}`,
        dex,
      }));
      this.puzzle = {
        type: 'find_friend',
        prompt: 'Find the Friend!',
        targetDex,
        choices,
        correctValue: targetDex,
      };
      this.onPuzzleUpdate(this.puzzle);

      const loaded = await this.loader.loadCharacter({ kind: 'pokemon', id: String(targetDex) });
      if (token !== this.pipLoadToken) return;
      loaded.group.scale.multiplyScalar(1.65);
      loaded.group.position.set(0, 0, 0);
      this._applySilhouette(loaded.group, true);
      this.pipActorsGroup.add(loaded.group);
      this.pipAnimators.push(new ActorAnimator(loaded.group, { ...loaded, floating: false }, this.THREE));
      this.pipCamera.position.set(0, 0.72, 2.75);
      this.pipCamera.lookAt(0, 0.42, 0);
    } else if (type === 'how_many') {
      const count = 1 + Math.floor(Math.random() * 3); // 1, 2, or 3
      const dex = pickRandom(CLASSROOM_PUZZLE_POOLS.how_many);
      this.puzzle = {
        type: 'how_many',
        prompt: 'How Many?',
        dex,
        count,
        choices: [1, 2, 3].map((n) => ({ value: n, label: String(n), count: n })),
        correctValue: count,
      };
      this.onPuzzleUpdate(this.puzzle);

      const positions =
        count === 1
          ? [0]
          : count === 2
            ? [-0.52, 0.52]
            : [-0.74, 0, 0.74];
      const loadedList = await Promise.all(
        positions.map(() => this.loader.loadCharacter({ kind: 'pokemon', id: String(dex) }))
      );
      if (token !== this.pipLoadToken) return;

      loadedList.forEach((loaded, idx) => {
        loaded.group.scale.multiplyScalar(count === 3 ? 1.05 : 1.25);
        loaded.group.position.set(positions[idx], 0, 0);
        this.pipActorsGroup.add(loaded.group);
        const anim = new ActorAnimator(loaded.group, { ...loaded, floating: false }, this.THREE);
        // Sequential adorable pop timing
        window.setTimeout(() => anim.triggerBounce(0.65), idx * 240);
        this.pipAnimators.push(anim);
      });
      this.pipCamera.position.set(0, 0.78, count === 3 ? 3.55 : 3.0);
      this.pipCamera.lookAt(0, 0.34, 0);
    } else {
      const group = pickRandom(CLASSROOM_COLOR_GROUPS);
      const dex = pickRandom(group.dexList);
      const otherGroups = shuffle(CLASSROOM_COLOR_GROUPS.filter((g) => g.id !== group.id)).slice(0, 2);
      const choices = shuffle([group, ...otherGroups]).map((g) => ({
        value: g.id,
        label: g.name,
        color: g.color,
        stroke: g.stroke,
      }));
      this.puzzle = {
        type: 'color_match',
        prompt: 'Color Match!',
        dex,
        colorId: group.id,
        choices,
        correctValue: group.id,
      };
      this.onPuzzleUpdate(this.puzzle);

      const loaded = await this.loader.loadCharacter({ kind: 'pokemon', id: String(dex) });
      if (token !== this.pipLoadToken) return;
      loaded.group.scale.multiplyScalar(1.65);
      loaded.group.position.set(0, 0, 0);
      this.pipActorsGroup.add(loaded.group);
      this.pipAnimators.push(new ActorAnimator(loaded.group, { ...loaded, floating: false }, this.THREE));
      this.pipCamera.position.set(0, 0.72, 2.75);
      this.pipCamera.lookAt(0, 0.42, 0);
    }
  }

  answer(value) {
    if (!this.puzzle || this.solved) return { correct: false, solved: false };
    const correct = value === this.puzzle.correctValue;

    if (!correct) {
      // Gentle toddler-safe wiggle — zero buzzer!
      this.sound.playGentleWiggle();
      this.pipAnimators.forEach((a) => a.triggerBounce(0.35));
      return { correct: false, solved: false };
    }

    this.solved = true;
    // Reveal full vibrant model if it was a silhouette puzzle!
    if (this.puzzle.type === 'find_friend') {
      this.pipActorsGroup.children.forEach((c) => this._applySilhouette(c, false));
    }
    this.pipAnimators.forEach((a) => a.triggerDance(1.5));

    // Princess cheering dance + confetti + sticker saved in Drive-backed save!
    if (this.princessAnimator) {
      this.princessAnimator.triggerDance(1.8);
      this.princessAnimator.triggerWave(1.2);
    }
    this.sound.playStickerFanfare();
    this.particles.burst(
      {
        x: this.anchors.classroomPrincess.x,
        y: this.anchors.classroomPrincess.y + 1.2,
        z: this.anchors.classroomPrincess.z + 0.15,
      },
      { count: 26, kind: 'confetti', spread: 1.4, lift: 2.5 }
    );

    const save = this.getSave();
    const stickers = recordClassroomSticker(save, this.puzzle.type);
    this.persist();
    this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'classroom') }), 8);
    if (this.puzzle.dex || this.puzzle.targetDex) {
      this.onLove(getCharacterKey({ kind: 'pokemon', id: String(this.puzzle.targetDex || this.puzzle.dex) }), 4);
    }

    // Smoothly cycle to the next cute friend after celebrating
    this._nextTimer = window.setTimeout(() => {
      this.startPuzzle(this.puzzleType);
    }, 1750);

    return { correct: true, solved: true, stickers };
  }

  tapPrincess() {
    if (this.princessAnimator) {
      this.princessAnimator.triggerWave(1.0);
      this.princessAnimator.triggerBounce(0.5);
    }
    this.sound.playWave();
  }

  getInteractiveObjects() {
    return this.princessRoot ? [this.princessRoot] : [];
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    // Slowly rotate the PiP mini-stage so kids admire the cute 3D model from every angle
    this.pipActorsGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.55;
    this.pipAnimators.forEach((a) => a.update(dt, elapsed));
  }

  /* Scissor-Viewport PiP render pass — ALWAYS restores full viewport & disables scissor test cleanly. */
  renderPiP(renderer, activeRoomId) {
    if (activeRoomId !== 'classroom' || !this.pipRectEl) return;
    const rect = this.pipRectEl.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) return;

    const canvasRect = renderer.domElement.getBoundingClientRect();
    const x = Math.max(0, Math.round(rect.left - canvasRect.left));
    const y = Math.max(0, Math.round(canvasRect.bottom - rect.bottom));
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));

    this.pipCamera.aspect = w / h;
    this.pipCamera.updateProjectionMatrix();

    renderer.setScissorTest(true);
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(this.pipScene, this.pipCamera);
    // Always restore full-viewport scissor state before exiting the render pass!
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, canvasRect.width, canvasRect.height);
  }

  dispose() {
    window.clearTimeout(this._nextTimer);
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    this._clearPipActors();
    this.scene.remove(this.group);
  }
}

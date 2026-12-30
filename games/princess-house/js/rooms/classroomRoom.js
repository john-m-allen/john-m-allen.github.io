/* Classroom (Scissor PiP Mini-Puzzles): Three.js Scissor-Viewport PiP preview + 3D storybooks, refresh star & desk answer tiles. */
import {
  CLASSROOM_PUZZLE_POOLS,
  CLASSROOM_COLOR_GROUPS,
  getPokemonByDex,
  getCharacterKey,
} from '../core/assetManifest.js';
import { recordClassroomSticker, getOutfitForPrincess, getPrincessForRoom } from '../core/saveSystem.js';
import { attachOutfitAndAccessories, disposeObjectTree } from '../scene/modelNormalizer.js';
import { ActorAnimator } from '../scene/animator.js';

const CLASSROOM_MODES = [
  { id: 'find_friend', label: 'Find', coverColor: '#f8a5c2', spineColor: '#e05692', textColor: '#7a1f4a' },
  { id: 'how_many', label: 'Count', coverColor: '#8fd5ff', spineColor: '#4596cc', textColor: '#174f78' },
  { id: 'color_match', label: 'Color', coverColor: '#ffe074', spineColor: '#d9a416', textColor: '#734e00' },
];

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

function makeHitCollider(THREE, w, h, d, hitMat, meta, yOffset = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, hitMat);
  mesh.position.set(0, yOffset, 0);
  mesh.visible = true;
  mesh.userData = { ...meta, isHitCollider: true };
  return mesh;
}

function makeBadgeTexture(THREE, text, bg = '#fff7fb', fg = '#5c2d4a', border = '#f2a7c3', fontSize = 52) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(10, 14, 236, 100, 34);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = `800 ${fontSize}px Fredoka, Nunito, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text).slice(0, 12), 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
    const stageMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.78 }));
    const stage = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(1.15, 1.24, 0.14, 28)), stageMat);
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

    // 3D prop collections
    this.modeBooks = [];
    this.refreshStarGroup = null;
    this.princessCushionGroup = null;
    this.answerTilesGroup = new THREE.Group();
    this.answerTilesGroup.name = 'classroom_answer_tiles';
    this.group.add(this.answerTilesGroup);
    this.answerTiles = [];
    this.answerModelAnimators = [];
    this.answerModelHolders = [];
    this._answerTileLoadToken = 0;
    this._tileTextures = [];
    this.propColliders = [];
    this._tileWiggleTimers = [0, 0, 0];
    this._starPopTimer = 0;

    this._buildModeBooks();
    this._buildRefreshStar();
    this._buildPrincessCushion();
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

  _buildModeBooks() {
    const THREE = this.THREE;
    // Wooden desk top in dollhouse.js is world x=[1.29, 2.47], top y=3.28, z=[-0.83, -0.21]
    CLASSROOM_MODES.forEach((mode, idx) => {
      const book = new THREE.Group();
      const bx = 1.48 + idx * 0.40;
      const by = 3.28;
      const bz = -0.38;
      book.name = `classroom_book_${mode.id}`;
      book.position.set(bx, by, bz);
      const meta = {
        interactKind: 'classroom_mode_book',
        action: 'classroom_select_puzzle',
        puzzleType: mode.id,
      };
      book.userData = { ...meta, baseY: by };

      const coverMat = this._trackMat(
        new THREE.MeshStandardMaterial({
          color: mode.coverColor,
          emissive: mode.spineColor,
          emissiveIntensity: 0.08,
          roughness: 0.56,
        })
      );
      const spineMat = this._trackMat(
        new THREE.MeshStandardMaterial({ color: mode.spineColor, roughness: 0.62 })
      );
      const pageMat = this._trackMat(
        new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.88 })
      );

      // Chunky stacked storybook pair
      const lower = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.30, 0.075, 0.24)), spineMat);
      lower.position.y = 0.038;
      lower.castShadow = true;
      book.add(lower);

      const pages = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.28, 0.06, 0.22)), pageMat);
      pages.position.set(0.01, 0.105, 0.005);
      book.add(pages);

      const upper = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.30, 0.045, 0.24)), coverMat);
      upper.position.y = 0.145;
      upper.castShadow = true;
      book.add(upper);

      const badgeTex = this._trackTex(makeBadgeTexture(THREE, mode.label, '#ffffff', mode.textColor, mode.coverColor, 54));
      if (badgeTex) {
        const badge = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.34, 0.17)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true }))
        );
        badge.position.set(0, 0.28, 0.04);
        book.add(badge);
      }

      const col = makeHitCollider(THREE, 0.36, 0.42, 0.34, this._hitMat, meta, 0.18);
      col.name = `classroom_book_collider_${mode.id}`;
      this._trackGeo(col.geometry);
      book.add(col);
      this.propColliders.push(col);

      book.userData.coverMat = coverMat;
      this.modeBooks.push(book);
      this.group.add(book);
    });
    this._syncModeHighlights();
  }

  _buildRefreshStar() {
    const THREE = this.THREE;
    // Cheerful golden star block right beside the desk edge to refresh the current puzzle
    const starGrp = new THREE.Group();
    const sx = 2.90;
    const sy = 2.66;
    const sz = -0.44;
    starGrp.name = 'classroom_refresh_star';
    starGrp.position.set(sx, sy, sz);
    const meta = {
      interactKind: 'classroom_refresh_star',
      action: 'classroom_refresh_puzzle',
    };
    starGrp.userData = { ...meta, baseY: sy };

    const plinth = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 16)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff3d1', roughness: 0.7 }))
    );
    plinth.position.y = 0.36;
    plinth.castShadow = true;
    starGrp.add(plinth);

    const starMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffb300',
        emissiveIntensity: 0.28,
        roughness: 0.34,
        metalness: 0.22,
      })
    );
    const star = new THREE.Mesh(this._trackGeo(new THREE.OctahedronGeometry(0.19, 0)), starMat);
    star.position.y = 0.94;
    star.scale.set(1.05, 1.05, 0.55);
    star.castShadow = true;
    starGrp.add(star);
    this._refreshStarMesh = star;

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'New!', '#fff9df', '#8c5a00', '#ffd966', 54));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.38, 0.19)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 1.24, 0.04);
      starGrp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.46, 0.68, 0.46, this._hitMat, meta, 0.96);
    col.name = 'classroom_refresh_star_collider';
    this._trackGeo(col.geometry);
    starGrp.add(col);
    this.propColliders.push(col);

    this.refreshStarGroup = starGrp;
    this.group.add(starGrp);
  }

  _syncModeHighlights() {
    this.modeBooks.forEach((book) => {
      const active = book.userData.puzzleType === this.puzzleType;
      book.position.y = book.userData.baseY + (active ? 0.05 : 0);
      if (book.userData.coverMat) {
        book.userData.coverMat.emissiveIntensity = active ? 0.5 : 0.08;
      }
    });
  }

  _clearAnswerTiles() {
    this._answerTileLoadToken += 1;
    this.answerModelAnimators.forEach((a) => a?.dispose?.());
    this.answerModelAnimators = [];
    this.answerModelHolders = [];
    this.propColliders = this.propColliders.filter((c) => c.userData?.action !== 'classroom_answer');
    this._tileTextures.forEach((t) => t?.dispose?.());
    this._tileTextures = [];
    while (this.answerTilesGroup.children.length > 0) {
      const child = this.answerTilesGroup.children[0];
      // Detach cached GLB subtrees BEFORE disposeObjectTree so shared cache geometries/materials are never destroyed!
      const glbHolders = [];
      child.traverse((obj) => {
        if (obj.userData?.isCachedGlbHolder) glbHolders.push(obj);
        if (obj.material === this._hitMat) obj.material = null;
      });
      glbHolders.forEach((holder) => {
        if (holder.parent) holder.parent.remove(holder);
      });
      this.answerTilesGroup.remove(child);
      disposeObjectTree(child);
    }
    this.answerTiles = [];
  }

  _buildColorMedallion(color, strokeColor) {
    const THREE = this.THREE;
    const grp = new THREE.Group();

    const rimMat = new THREE.MeshStandardMaterial({
      color: strokeColor || '#ffffff',
      roughness: 0.48,
    });
    const fillMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.14,
      roughness: 0.36,
    });

    // Plump upright disc frame so the color reads clearly from the room camera
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 22), rimMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 0.24;
    disc.castShadow = true;
    grp.add(disc);

    if (typeof THREE.Shape === 'function' && typeof THREE.ExtrudeGeometry === 'function') {
      const heartShape = new THREE.Shape();
      heartShape.moveTo(0, -0.14);
      heartShape.bezierCurveTo(0.18, -0.02, 0.20, 0.14, 0.09, 0.16);
      heartShape.bezierCurveTo(0.03, 0.17, 0.0, 0.11, 0, 0.08);
      heartShape.bezierCurveTo(0, 0.11, -0.03, 0.17, -0.09, 0.16);
      heartShape.bezierCurveTo(-0.20, 0.14, -0.18, -0.02, 0, -0.14);
      const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      const heart = new THREE.Mesh(heartGeo, fillMat);
      heart.position.set(0, 0.24, 0.02);
      heart.castShadow = true;
      grp.add(heart);
    } else {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), fillMat);
      blob.position.set(0, 0.24, 0.03);
      grp.add(blob);
    }

    // Matching glossy paint drop floating slightly on the pedestal top
    const topDrop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), fillMat);
    topDrop.scale.set(1.2, 0.65, 1.2);
    topDrop.position.set(0, 0.04, 0.16);
    grp.add(topDrop);

    return grp;
  }

  _rebuildAnswerTiles() {
    const THREE = this.THREE;
    this._clearAnswerTiles();
    if (!this.puzzle || !Array.isArray(this.puzzle.choices)) return;

    const loadToken = this._answerTileLoadToken;
    const isFindFriend = this.puzzle.type === 'find_friend';
    const isColorMatch = this.puzzle.type === 'color_match';
    const isHowMany = this.puzzle.type === 'how_many';

    this.puzzle.choices.forEach((choice, idx) => {
      const tile = new THREE.Group();
      const tx = 1.66 + idx * 0.80;
      const ty = 2.66;
      const tz = 0.90;
      tile.name = `classroom_answer_tile_${idx}`;
      tile.position.set(tx, ty, tz);
      const meta = {
        interactKind: 'classroom_answer_tile',
        action: 'classroom_answer',
        choiceIndex: idx,
        value: choice.value,
      };
      tile.userData = { ...meta, baseX: tx, baseY: ty };

      const tileColor = isColorMatch
        ? choice.color
        : isHowMany
          ? ['#ffd6e7', '#cdeeff', '#fff0b3'][idx % 3]
          : ['#fff0f7', '#eef8ff', '#fff8df'][idx % 3];
      const borderColor = isColorMatch
        ? choice.stroke || '#ffffff'
        : '#ff9ec4';

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.14, 0.52),
        new THREE.MeshStandardMaterial({ color: tileColor, roughness: 0.48 })
      );
      base.position.y = 0.07;
      base.castShadow = true;
      base.receiveShadow = true;
      tile.add(base);

      if (isFindFriend && choice.dex !== undefined) {
        // Pedestal disc ring + full-color 3D GLB model right on top (zero reading required!)
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.30, 0.04, 22),
          new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42 })
        );
        ring.position.y = 0.15;
        tile.add(ring);

        const holder = new THREE.Group();
        holder.name = `classroom_answer_model_${choice.dex}`;
        holder.position.set(0, 0.17, 0);
        holder.userData = { isCachedGlbHolder: true, phase: idx * 1.4 };
        tile.add(holder);
        this.answerModelHolders.push(holder);

        if (this.loader && typeof this.loader.loadCharacter === 'function') {
          this.loader
            .loadCharacter({ kind: 'pokemon', id: String(choice.dex) })
            .then((loaded) => {
              if (loadToken !== this._answerTileLoadToken || !loaded?.group) return;
              // Gently normalize model size to fit cleanly on its pedestal without clipping neighbors
              if (typeof THREE.Box3 === 'function' && typeof THREE.Vector3 === 'function') {
                loaded.group.updateMatrixWorld?.(true);
                const box = new THREE.Box3().setFromObject(loaded.group);
                const size = new THREE.Vector3();
                box.getSize(size);
                const maxSpan = Math.max(size.x, size.y, size.z, 0.001);
                const targetSpan = 0.62;
                if (Number.isFinite(maxSpan) && maxSpan > 0.001) {
                  loaded.group.scale.multiplyScalar(targetSpan / maxSpan);
                }
                loaded.group.updateMatrixWorld?.(true);
                const scaledBox = new THREE.Box3().setFromObject(loaded.group);
                if (Number.isFinite(scaledBox.min.y)) {
                  loaded.group.position.y -= scaledBox.min.y;
                }
              } else {
                loaded.group.scale.multiplyScalar(0.92);
              }
              holder.add(loaded.group);
              const anim = new ActorAnimator(loaded.group, { ...loaded, floating: false }, THREE);
              this.answerModelAnimators.push(anim);
            })
            .catch(() => {});
        }
      } else if (isColorMatch) {
        // Vivid solid 3D colored heart medallion (zero text words!)
        const med = this._buildColorMedallion(choice.color, choice.stroke);
        med.position.y = 0.14;
        tile.add(med);
      } else {
        // How Many: bold numeral badge PLUS matching 1/2/3 glowing 3D counting beads on top!
        const lblTex = makeBadgeTexture(THREE, choice.label, tileColor, '#355f87', borderColor, 90);
        if (lblTex) {
          this._tileTextures.push(lblTex);
          const stand = new THREE.Mesh(
            new THREE.PlaneGeometry(0.60, 0.34),
            new THREE.MeshBasicMaterial({ map: lblTex, transparent: true })
          );
          stand.position.set(0, 0.30, -0.06);
          stand.rotation.x = -0.18;
          tile.add(stand);
        }
        const beadCount = Math.max(1, Math.min(3, Number(choice.count || choice.value || 1)));
        const beadMat = new THREE.MeshStandardMaterial({
          color: '#ff6ca5',
          emissive: '#ff8fb8',
          emissiveIntensity: 0.22,
          roughness: 0.32,
        });
        for (let b = 0; b < beadCount; b++) {
          const offset = (b - (beadCount - 1) / 2) * 0.18;
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), beadMat);
          bead.position.set(offset, 0.20, 0.14);
          bead.castShadow = true;
          tile.add(bead);
        }
      }

      const colHeight = isFindFriend ? 0.86 : 0.62;
      const col = makeHitCollider(THREE, 0.76, colHeight, 0.60, this._hitMat, meta, colHeight * 0.48);
      col.name = `classroom_answer_collider_${idx}`;
      tile.add(col);
      this.propColliders.push(col);

      this.answerTiles.push(tile);
      this.answerTilesGroup.add(tile);
    });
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
    this.princessRoot.userData = {
      interactKind: 'classroom_princess',
      action: 'classroom_react_princess',
      princessId,
    };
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
    this._syncModeHighlights();
    if (typeof window !== 'undefined') window.clearTimeout(this._nextTimer);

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
      this._rebuildAnswerTiles();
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
      this._rebuildAnswerTiles();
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
        if (typeof window !== 'undefined') {
          window.setTimeout(() => anim.triggerBounce(0.65), idx * 240);
        }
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
      this._rebuildAnswerTiles();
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

  refreshPuzzle() {
    this._starPopTimer = 0.45;
    this.sound.playTap();
    return this.startPuzzle(this.puzzleType);
  }

  answer(value, choiceIndex = -1) {
    if (!this.puzzle || this.solved) return { correct: false, solved: false };
    const correct = value === this.puzzle.correctValue;

    if (!correct) {
      // Gentle toddler-safe wiggle — zero buzzer!
      this.sound.playGentleWiggle();
      this.pipAnimators.forEach((a) => a.triggerBounce(0.35));
      if (choiceIndex >= 0 && choiceIndex < this._tileWiggleTimers.length) {
        this._tileWiggleTimers[choiceIndex] = 0.42;
      }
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
    if (typeof window !== 'undefined') {
      this._nextTimer = window.setTimeout(() => {
        this.startPuzzle(this.puzzleType);
      }, 1750);
    }

    return { correct: true, solved: true, stickers };
  }

  tapPrincess() {
    if (this.princessAnimator) {
      this.princessAnimator.triggerWave(1.0);
      this.princessAnimator.triggerBounce(0.5);
    }
    this.sound.playWave();
  }

  _buildPrincessCushion() {
    const THREE = this.THREE;
    const grp = new THREE.Group();
    grp.name = 'classroom_princess_cushion';
    const px = 4.24;
    const py = 2.66;
    const pz = 1.24;
    grp.position.set(px, py, pz);
    const meta = {
      interactKind: 'classroom_princess_cushion',
      action: 'classroom_swap_princess',
    };
    grp.userData = { ...meta };

    const pad = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.30, 0.34, 0.13, 20)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffc6de', roughness: 0.78 }))
    );
    pad.position.y = 0.065;
    pad.castShadow = true;
    pad.receiveShadow = true;
    grp.add(pad);

    const ring = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.31, 0.022, 8, 22)),
      this._trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffd966',
          emissive: '#ffb300',
          emissiveIntensity: 0.32,
          roughness: 0.38,
        })
      )
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.135;
    grp.add(ring);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Princess', '#fff0f6', '#8a2350', '#ff8fb8', 46));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.54, 0.20)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.35, 0.08);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.78, 0.52, 0.74, this._hitMat, meta, 0.25);
    col.name = 'classroom_princess_cushion_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.princessCushionGroup = grp;
    this.group.add(grp);
  }

  getInteractiveObjects() {
    const arr = [...this.propColliders, ...this.modeBooks, ...this.answerTiles];
    if (this.refreshStarGroup) arr.push(this.refreshStarGroup);
    if (this.princessCushionGroup) arr.push(this.princessCushionGroup);
    if (this.princessRoot) arr.push(this.princessRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    // Slowly rotate the PiP mini-stage so kids admire the cute 3D model from every angle
    this.pipActorsGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.55;
    this.pipAnimators.forEach((a) => a.update(dt, elapsed));

    // Gently turn & animate the full-color 3D answer models on the Classroom pedestals
    this.answerModelHolders.forEach((holder) => {
      const phase = holder.userData?.phase || 0;
      holder.rotation.y = Math.sin(elapsed * 0.85 + phase) * 0.5;
    });
    this.answerModelAnimators.forEach((a) => a.update(dt, elapsed));

    if (this._refreshStarMesh) {
      this._refreshStarMesh.rotation.y = elapsed * 1.4;
      if (this._starPopTimer > 0) {
        this._starPopTimer = Math.max(0, this._starPopTimer - dt);
        const s = 1 + Math.sin((this._starPopTimer / 0.45) * Math.PI) * 0.25;
        this._refreshStarMesh.scale.set(1.05 * s, 1.05 * s, 0.55 * s);
      } else {
        this._refreshStarMesh.scale.set(1.05, 1.05, 0.55);
      }
    }

    this._tileWiggleTimers.forEach((t, idx) => {
      const tile = this.answerTiles[idx];
      if (!tile) return;
      if (t > 0) {
        this._tileWiggleTimers[idx] = Math.max(0, t - dt);
        const p = this._tileWiggleTimers[idx] / 0.42;
        tile.position.x = tile.userData.baseX + Math.sin(p * Math.PI * 5) * 0.08 * p;
        tile.rotation.z = Math.sin(p * Math.PI * 5) * 0.06 * p;
      } else {
        tile.position.x = tile.userData.baseX;
        tile.rotation.z = 0;
      }
    });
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
    if (typeof window !== 'undefined') window.clearTimeout(this._nextTimer);
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    this._clearPipActors();
    this._clearAnswerTiles();
    this.modeBooks.forEach((b) => this.group.remove(b));
    this.modeBooks = [];
    if (this.refreshStarGroup) {
      this.group.remove(this.refreshStarGroup);
      this.refreshStarGroup = null;
    }
    if (this.princessCushionGroup) {
      this.group.remove(this.princessCushionGroup);
      this.princessCushionGroup = null;
    }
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

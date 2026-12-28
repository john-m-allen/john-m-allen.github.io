/* Art Room controller: skylight studio with wooden easel 2D CanvasTexture (zero extra WebGL context), raycast UV finger-painting, 6 pastel swatches, 3 stamp brushes, rainbow brush, Clear sparkle wipe, and 3-slot wall gallery. */
import { getCharacterByRef, getCharacterKey } from '../core/assetManifest.js';
import { getOutfitForPrincess, getPrincessForRoom, saveArtToGallery } from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

export const ART_SWATCHES = Object.freeze([
  { id: 'pink', name: 'Pink', color: '#ff8fb8' },
  { id: 'lavender', name: 'Lilac', color: '#c49cf7' },
  { id: 'sky', name: 'Sky', color: '#7cc7f8' },
  { id: 'mint', name: 'Mint', color: '#77db9c' },
  { id: 'sun', name: 'Sun', color: '#ffd95e' },
  { id: 'peach', name: 'Peach', color: '#ffaa80' },
]);

export const ART_BRUSHES = Object.freeze([
  { id: 'paint', name: 'Brush', icon: 'palette' },
  { id: 'rainbow', name: 'Rainbow', icon: 'rainbow_brush' },
  { id: 'heart', name: 'Heart', icon: 'stamp_heart' },
  { id: 'star', name: 'Star', icon: 'stamp_star' },
  { id: 'flower', name: 'Flower', icon: 'stamp_flower' },
]);

const EASEL_W = 512;
const EASEL_H = 384;
const THUMB_W = 128;
const THUMB_H = 96;

export class ArtRoomController {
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
    this.group.name = 'art_room_actors';
    scene.add(this.group);

    this.brushColor = ART_SWATCHES[0].color;
    this.brushMode = 'paint'; // paint | rainbow | heart | star | flower
    this.easelFocused = false;
    this._rainbowHue = 0;
    this._isPainting = false;
    this._lastPaintPt = null;
    this._lastSoundAt = 0;

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    this.galleryTextures = [];
    this._buildEaselCanvas();
  }

  _buildEaselCanvas() {
    const THREE = this.THREE;
    this.canvas = document.createElement('canvas');
    this.canvas.width = EASEL_W;
    this.canvas.height = EASEL_H;
    this.ctx = this.canvas.getContext('2d');
    this._fillBlankPaper();

    this.canvasTexture = new THREE.CanvasTexture(this.canvas);
    this.canvasTexture.colorSpace = THREE.SRGBColorSpace;
    this.canvasTexture.minFilter = THREE.LinearFilter;
    this.canvasTexture.magFilter = THREE.LinearFilter;

    this.easelGeo = new THREE.PlaneGeometry(1.5, 1.06);
    this.easelMat = new THREE.MeshBasicMaterial({ map: this.canvasTexture });
    this.easelMesh = new THREE.Mesh(this.easelGeo, this.easelMat);
    this.easelMesh.name = 'art_easel_canvas';
    const ep = this.anchors.artRoomEasel;
    this.easelMesh.position.set(ep.x, ep.y, ep.z + 0.024);
    this.easelMesh.userData = { interactKind: 'art_easel' };
    this.group.add(this.easelMesh);
  }

  _fillBlankPaper() {
    if (!this.ctx) return;
    this.ctx.fillStyle = '#fffdf8';
    this.ctx.fillRect(0, 0, EASEL_W, EASEL_H);
    // Faint warm paper border guide
    this.ctx.strokeStyle = '#f5e4ec';
    this.ctx.lineWidth = 6;
    this.ctx.strokeRect(10, 10, EASEL_W - 20, EASEL_H - 20);
  }

  _refreshGalleryFrames() {
    const frames = this.anchors.artRoomGalleryFrames || [];
    const gallery = this.getSave().artRoom?.gallery || [];

    this.galleryTextures.forEach((t) => t.dispose());
    this.galleryTextures = [];

    frames.forEach((frame, idx) => {
      const entry = gallery[idx];
      if (!entry || !entry.dataUrl) {
        frame.material.map = null;
        frame.material.color.set('#fffdf9');
        frame.material.needsUpdate = true;
        return;
      }
      const img = new Image();
      img.onload = () => {
        const tex = new this.THREE.CanvasTexture(img);
        tex.colorSpace = this.THREE.SRGBColorSpace;
        this.galleryTextures.push(tex);
        frame.material.map = tex;
        frame.material.color.set('#ffffff');
        frame.material.needsUpdate = true;
      };
      img.src = entry.dataUrl;
    });
  }

  async syncFromSave() {
    const save = this.getSave();
    this._refreshGalleryFrames();
    await Promise.all([
      this.setPrincess(getPrincessForRoom(save, 'art_room'), { silent: true }),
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
    this.princessRoot.userData = { interactKind: 'art_princess', princessId };
    this.princessRoot.position.set(
      this.anchors.artRoomPrincess.x,
      this.anchors.artRoomPrincess.y,
      this.anchors.artRoomPrincess.z
    );
    this.princessRoot.rotation.y = 0.45;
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
    const pid = this.princessRoot?.userData?.princessId || getPrincessForRoom(this.getSave(), 'art_room');
    const outfit = getOutfitForPrincess(this.getSave(), pid);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
  }

  async setBuddy(buddyRef, { silent = false } = {}) {
    const token = ++this.buddyToken;
    const charData = getCharacterByRef(buddyRef);
    const camPos = defaultRoomRegistry.getRoom('art_room')?.camera?.pos || [-7.95, 4.18, 5.65];
    const buddyYaw = computeFacingYaw(
      this.anchors.artRoomBuddy,
      this.anchors.artRoomPrincess,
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
      ph.position.set(this.anchors.artRoomBuddy.x, this.anchors.artRoomBuddy.y, this.anchors.artRoomBuddy.z);
      ph.rotation.y = buddyYaw;
      ph.userData = { interactKind: 'art_buddy', buddyRef, isPlaceholder: true };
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
    this.buddyRoot.userData = { interactKind: 'art_buddy', buddyRef };
    if (buddyRef?.kind === 'pokemon') this.buddyRoot.scale.multiplyScalar(1.2);
    this.buddyRoot.position.set(
      this.anchors.artRoomBuddy.x,
      this.anchors.artRoomBuddy.y,
      this.anchors.artRoomBuddy.z
    );
    this.buddyRoot.rotation.y = buddyYaw;
    this.group.add(this.buddyRoot);
    this.buddyAnimator = new ActorAnimator(this.buddyRoot, loaded, this.THREE);
    if (!silent) {
      this.buddyAnimator.triggerBounce(0.6);
      this.sound.playTap();
    }
  }

  setBrushColor(hex) {
    this.brushColor = hex;
    if (this.brushMode === 'rainbow') this.brushMode = 'paint';
    this.sound.playTap();
    this.onStateChange();
  }

  setBrushMode(mode) {
    this.brushMode = mode;
    this.sound.playTap();
    this.onStateChange();
  }

  toggleEaselFocus() {
    this.easelFocused = !this.easelFocused;
    this.sound.playTap();
    this.onStateChange();
    return this.easelFocused;
  }

  _drawStamp(kind, x, y, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;

    if (kind === 'heart') {
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.bezierCurveTo(-30, 0, -28, -26, -12, -26);
      ctx.bezierCurveTo(-4, -26, 0, -18, 0, -13);
      ctx.bezierCurveTo(0, -18, 4, -26, 12, -26);
      ctx.bezierCurveTo(28, -26, 30, 0, 0, 22);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 28 : 13;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'flower') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 14, Math.sin(a) * 14, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  paintAtUv(uv, { isDown = false } = {}) {
    if (!uv || !this.ctx) return false;
    const x = Math.max(0, Math.min(EASEL_W, uv.x * EASEL_W));
    const y = Math.max(0, Math.min(EASEL_H, (1 - uv.y) * EASEL_H));

    if (this.brushMode === 'heart' || this.brushMode === 'star' || this.brushMode === 'flower') {
      if (isDown) {
        this._drawStamp(this.brushMode, x, y, this.brushColor);
        this.canvasTexture.needsUpdate = true;
        this.sound.playTap();
        this.particles.burst(
          { x: this.anchors.artRoomEasel.x, y: this.anchors.artRoomEasel.y + 0.15, z: this.anchors.artRoomEasel.z + 0.25 },
          { count: 8, kind: 'sparkle', spread: 0.45, lift: 1.2 }
        );
      }
      return true;
    }

    const strokeColor =
      this.brushMode === 'rainbow'
        ? `hsl(${(this._rainbowHue = (this._rainbowHue + 10) % 360)}, 88%, 68%)`
        : this.brushColor;

    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = strokeColor;
    this.ctx.fillStyle = strokeColor;
    this.ctx.lineWidth = this.brushMode === 'rainbow' ? 22 : 18;

    if (isDown || !this._lastPaintPt) {
      this.ctx.beginPath();
      this.ctx.arc(x, y, this.ctx.lineWidth * 0.5, 0, Math.PI * 2);
      this.ctx.fill();
    } else {
      this.ctx.beginPath();
      this.ctx.moveTo(this._lastPaintPt.x, this._lastPaintPt.y);
      this.ctx.lineTo(x, y);
      this.ctx.stroke();
    }
    this._lastPaintPt = { x, y };
    this.canvasTexture.needsUpdate = true;

    const now = performance.now();
    if (now - this._lastSoundAt > 110) {
      this._lastSoundAt = now;
      this.sound.playBrushStroke();
    }
    return true;
  }

  endStroke() {
    this._isPainting = false;
    this._lastPaintPt = null;
  }

  clearCanvas() {
    this._fillBlankPaper();
    this.canvasTexture.needsUpdate = true;
    this.sound.playSparkleTwirl();
    this.particles.burst(
      { x: this.anchors.artRoomEasel.x, y: this.anchors.artRoomEasel.y, z: this.anchors.artRoomEasel.z + 0.25 },
      { count: 16, kind: 'sparkle', spread: 0.75, lift: 1.5 }
    );
  }

  hangArt() {
    const thumb = document.createElement('canvas');
    thumb.width = THUMB_W;
    thumb.height = THUMB_H;
    const tctx = thumb.getContext('2d');
    tctx.drawImage(this.canvas, 0, 0, THUMB_W, THUMB_H);

    let dataUrl = '';
    try {
      dataUrl = thumb.toDataURL('image/webp', 0.8);
      if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
        dataUrl = thumb.toDataURL('image/jpeg', 0.82);
      }
    } catch (_e) {
      dataUrl = thumb.toDataURL('image/png');
    }

    const save = this.getSave();
    saveArtToGallery(save, dataUrl);
    this.persist();
    this._refreshGalleryFrames();

    this.sound.playHangArt();
    this.particles.burst(
      { x: this.anchors.artRoomEasel.x, y: this.anchors.artRoomEasel.y + 0.35, z: this.anchors.artRoomEasel.z + 0.28 },
      { count: 22, kind: 'confetti', spread: 1.1, lift: 2.2 }
    );
    if (this.princessAnimator) this.princessAnimator.triggerTwirl(0.95);
    if (this.buddyAnimator) this.buddyAnimator.triggerDance(1.5);
    this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'art_room') }), 8);
    this.onLove(getCharacterKey(save.activeBuddy), 6);
    this.onStateChange();
    return dataUrl;
  }

  getEaselObject() {
    return this.easelMesh;
  }

  getInteractiveObjects() {
    const arr = [this.easelMesh];
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);
  }

  dispose() {
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.easelGeo) this.easelGeo.dispose();
    if (this.easelMat) this.easelMat.dispose();
    if (this.canvasTexture) this.canvasTexture.dispose();
    this.galleryTextures.forEach((t) => t.dispose());
    this.galleryTextures = [];
    this.scene.remove(this.group);
  }
}

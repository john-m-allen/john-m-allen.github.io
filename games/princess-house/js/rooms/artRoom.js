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
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(4, 4, 120, 40, 20);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = '700 20px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 25);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

    // Shared disposable resource pools for Art Room 3D interactive props
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._sharedMats.push(this._hitMat);

    this.paintPots = [];
    this.brushProps = [];
    this.galleryFrameProps = [];
    this.eraserGroup = null;
    this.eraserCollider = null;
    this.eraserPopTimer = 0;
    this.zoomGlassGroup = null;
    this.zoomGlassCollider = null;
    this.zoomGlowRing = null;
    this.princessCushionGroup = null;
    this.buddyCushionGroup = null;
    this.propColliders = [];
    this.framePopTimers = [0, 0, 0];

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    this.galleryTextures = [];
    this._buildEaselCanvas();
    this._buildPaintPots();
    this._buildEraser();
    this._buildBrushShelf();
    this._buildZoomGlass();
    this._buildGalleryFrameProps();
    this._buildCharacterSwapCushions();
    this._syncToolHighlights();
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

  _buildEaselCanvas() {
    const THREE = this.THREE;
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = EASEL_W;
      this.canvas.height = EASEL_H;
      this.ctx = this.canvas.getContext('2d');
      this._fillBlankPaper();
      this.canvasTexture = new THREE.CanvasTexture(this.canvas);
      this.canvasTexture.colorSpace = THREE.SRGBColorSpace;
      this.canvasTexture.minFilter = THREE.LinearFilter;
      this.canvasTexture.magFilter = THREE.LinearFilter;
    } else {
      this.canvas = null;
      this.ctx = null;
      this.canvasTexture = null;
    }

    this.easelGeo = new THREE.PlaneGeometry(1.5, 1.06);
    this.easelMat = new THREE.MeshBasicMaterial(
      this.canvasTexture ? { map: this.canvasTexture } : { color: '#fffdf8' }
    );
    this.easelMesh = new THREE.Mesh(this.easelGeo, this.easelMat);
    this.easelMesh.name = 'art_easel_canvas';
    const ep = this.anchors.artRoomEasel;
    this.easelMesh.position.set(ep.x, ep.y, ep.z + 0.024);
    this.easelMesh.userData = { interactKind: 'art_easel', action: 'art_paint_canvas' };
    this.group.add(this.easelMesh);
  }

  _buildPaintPots() {
    const THREE = this.THREE;
    const ep = this.anchors.artRoomEasel;
    const trayY = ep.y - 0.58; // Rests squarely on dollhouse tray top (3.32)
    const trayZ = ep.z + 0.16;

    const cupGeo = this._trackGeo(new THREE.CylinderGeometry(0.095, 0.082, 0.17, 14));
    const paintGeo = this._trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 14));
    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.106, 0.016, 6, 16));
    const cupMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.45 }));

    ART_SWATCHES.forEach((sw, idx) => {
      const pot = new THREE.Group();
      pot.name = `art_paint_pot_${sw.id}`;
      const px = ep.x - 0.80 + idx * 0.24;
      pot.position.set(px, trayY, trayZ);
      const meta = {
        interactKind: 'art_paint_pot',
        action: 'art_select_color',
        swatchId: sw.id,
        color: sw.color,
      };
      pot.userData = { ...meta, baseY: trayY };

      const cup = new THREE.Mesh(cupGeo, cupMat);
      cup.position.y = 0.085;
      cup.castShadow = true;
      pot.add(cup);

      const fillMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: sw.color,
        emissive: sw.color,
        emissiveIntensity: 0.18,
        roughness: 0.3,
      }));
      const fill = new THREE.Mesh(paintGeo, fillMat);
      fill.position.y = 0.162;
      pot.add(fill);

      const ringMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffcf40',
        emissiveIntensity: 0.85,
        roughness: 0.3,
        transparent: true,
        opacity: 0,
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.175;
      pot.add(ring);

      const col = makeHitCollider(THREE, 0.24, 0.30, 0.28, this._hitMat, meta, 0.14);
      col.name = `art_paint_pot_collider_${sw.id}`;
      this._trackGeo(col.geometry);
      pot.add(col);
      this.propColliders.push(col);

      pot.userData.fillMat = fillMat;
      pot.userData.ringMat = ringMat;
      this.paintPots.push(pot);
      this.group.add(pot);
    });
  }

  _buildEraser() {
    const THREE = this.THREE;
    const ep = this.anchors.artRoomEasel;
    const baseY = ep.y - 0.58;
    const eraser = new THREE.Group();
    eraser.name = 'art_eraser';
    eraser.position.set(ep.x + 0.72, baseY, ep.z + 0.16);
    const meta = { interactKind: 'art_eraser', action: 'art_clear_canvas' };
    eraser.userData = { ...meta, baseY };

    const pinkBlock = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.18)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.72 }))
    );
    pinkBlock.position.set(-0.05, 0.072, 0);
    pinkBlock.castShadow = true;
    eraser.add(pinkBlock);

    const sleeve = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.14, 0.148, 0.19)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8d6', roughness: 0.62 }))
    );
    sleeve.position.set(0.07, 0.072, 0);
    eraser.add(sleeve);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Clear', '#ffe6f0', '#9f2a57', '#ff85b3'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.38, 0.14)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.08, 0.15);
      eraser.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.36, 0.32, 0.32, this._hitMat, meta, 0.14);
    col.name = 'art_eraser_collider';
    this._trackGeo(col.geometry);
    eraser.add(col);
    this.eraserCollider = col;
    this.propColliders.push(col);

    this.eraserGroup = eraser;
    this.group.add(eraser);
  }

  _buildBrushShelf() {
    const THREE = this.THREE;
    const ep = this.anchors.artRoomEasel;
    const shelfY = ep.y - 0.94; // Clean low caddy right below the easel tray (2.96)
    const shelfZ = ep.z + 0.24;

    // Warm studio wooden brush caddy shelf (widened for larger toddler-friendly stamps & brushes!)
    const shelf = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(1.94, 0.075, 0.34)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#f2d3b1', roughness: 0.78 }))
    );
    shelf.position.set(ep.x, shelfY - 0.035, shelfZ);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    this.group.add(shelf);

    // Slim support legs grounding the caddy neatly on the studio floor (y=2.66)
    const legGeo = this._trackGeo(new THREE.CylinderGeometry(0.028, 0.034, 0.28, 8));
    const legMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#d7a97e', roughness: 0.8 }));
    [-0.86, 0.86].forEach((dx) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(ep.x + dx, shelfY - 0.17, shelfZ);
      this.group.add(leg);
    });

    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.135, 0.018, 6, 18));
    ART_BRUSHES.forEach((br, idx) => {
      const tool = new THREE.Group();
      tool.name = `art_brush_${br.id}`;
      const bx = ep.x - 0.74 + idx * 0.37;
      tool.position.set(bx, shelfY, shelfZ);
      const meta = {
        interactKind: 'art_brush_tool',
        action: 'art_select_brush',
        brushMode: br.id,
      };
      tool.userData = { ...meta, baseY: shelfY };

      if (br.id === 'paint' || br.id === 'rainbow') {
        const cup = new THREE.Mesh(
          this._trackGeo(new THREE.CylinderGeometry(0.095, 0.078, 0.14, 12)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.45 }))
        );
        cup.position.y = 0.07;
        tool.add(cup);

        const handle = new THREE.Mesh(
          this._trackGeo(new THREE.CylinderGeometry(0.026, 0.022, 0.24, 8)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: br.id === 'rainbow' ? '#ff9ec4' : '#e0b084', roughness: 0.5 }))
        );
        handle.position.y = 0.20;
        handle.rotation.z = br.id === 'rainbow' ? 0.16 : -0.14;
        tool.add(handle);

        const tipColor = br.id === 'rainbow' ? '#7cc7f8' : '#ff8fb8';
        const tip = new THREE.Mesh(
          this._trackGeo(new THREE.ConeGeometry(0.044, 0.095, 10)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: tipColor, roughness: 0.4 }))
        );
        tip.position.set(br.id === 'rainbow' ? -0.024 : 0.022, 0.33, 0);
        tool.add(tip);
        if (br.id === 'rainbow') {
          const band = new THREE.Mesh(
            this._trackGeo(new THREE.TorusGeometry(0.082, 0.018, 6, 14, Math.PI)),
            this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd95e', roughness: 0.4 }))
          );
          band.position.set(0, 0.13, 0.045);
          tool.add(band);
        }
      } else if (br.id === 'heart') {
        const block = new THREE.Mesh(
          this._trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 16)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.5 }))
        );
        block.position.y = 0.045;
        block.castShadow = true;
        tool.add(block);

        const heartMat = this._trackMat(new THREE.MeshStandardMaterial({
          color: '#ff6ba0',
          emissive: '#ff8fb8',
          emissiveIntensity: 0.22,
          roughness: 0.35,
        }));
        if (THREE.Shape && THREE.ExtrudeGeometry) {
          const s = new THREE.Shape();
          s.moveTo(0, -0.09);
          s.bezierCurveTo(0.02, -0.07, 0.12, 0.0, 0.12, 0.065);
          s.bezierCurveTo(0.12, 0.13, 0.03, 0.14, 0, 0.075);
          s.bezierCurveTo(-0.03, 0.14, -0.12, 0.13, -0.12, 0.065);
          s.bezierCurveTo(-0.12, 0.0, -0.02, -0.07, 0, -0.09);
          const hGeo = this._trackGeo(new THREE.ExtrudeGeometry(s, {
            depth: 0.055,
            bevelEnabled: true,
            bevelThickness: 0.014,
            bevelSize: 0.012,
            bevelSegments: 2,
          }));
          hGeo.center();
          const heart = new THREE.Mesh(hGeo, heartMat);
          heart.position.y = 0.21;
          heart.castShadow = true;
          tool.add(heart);
        } else {
          const heartFallback = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.08, 10, 8)), heartMat);
          heartFallback.position.y = 0.20;
          tool.add(heartFallback);
        }
      } else if (br.id === 'star') {
        const block = new THREE.Mesh(
          this._trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 16)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.5 }))
        );
        block.position.y = 0.045;
        block.castShadow = true;
        tool.add(block);

        const starMat = this._trackMat(new THREE.MeshStandardMaterial({
          color: '#ffd94a',
          emissive: '#ffcf33',
          emissiveIntensity: 0.28,
          roughness: 0.32,
          metalness: 0.18,
        }));
        if (THREE.Shape && THREE.ExtrudeGeometry) {
          const s = new THREE.Shape();
          for (let i = 0; i < 10; i++) {
            const ang = (i * Math.PI) / 5 - Math.PI / 2;
            const r = i % 2 === 0 ? 0.13 : 0.056;
            const x = Math.cos(ang) * r;
            const y = -Math.sin(ang) * r;
            if (i === 0) s.moveTo(x, y);
            else s.lineTo(x, y);
          }
          s.closePath();
          const stGeo = this._trackGeo(new THREE.ExtrudeGeometry(s, {
            depth: 0.052,
            bevelEnabled: true,
            bevelThickness: 0.012,
            bevelSize: 0.01,
            bevelSegments: 2,
          }));
          stGeo.center();
          const star = new THREE.Mesh(stGeo, starMat);
          star.position.y = 0.22;
          star.castShadow = true;
          tool.add(star);
        } else {
          const starFallback = new THREE.Mesh(this._trackGeo(new THREE.OctahedronGeometry(0.085, 0)), starMat);
          starFallback.position.y = 0.21;
          tool.add(starFallback);
        }
      } else {
        // Unmistakable 5-petal 3D flower stamp!
        const block = new THREE.Mesh(
          this._trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 16)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.5 }))
        );
        block.position.y = 0.045;
        block.castShadow = true;
        tool.add(block);

        const flower = new THREE.Group();
        flower.position.y = 0.22;
        const petalGeo = this._trackGeo(new THREE.SphereGeometry(0.052, 10, 8));
        const petalMat = this._trackMat(new THREE.MeshStandardMaterial({
          color: '#c49cf7',
          emissive: '#b388ff',
          emissiveIntensity: 0.22,
          roughness: 0.42,
        }));
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(petalGeo, petalMat);
          petal.scale.set(1.05, 1.05, 0.58);
          petal.position.set(Math.cos(pa) * 0.072, Math.sin(pa) * 0.072, 0);
          petal.castShadow = true;
          flower.add(petal);
        }
        const center = new THREE.Mesh(
          this._trackGeo(new THREE.SphereGeometry(0.046, 10, 8)),
          this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffe066', roughness: 0.38 }))
        );
        center.position.z = 0.025;
        flower.add(center);
        tool.add(flower);
      }

      const ringMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: '#8fd5ff',
        emissive: '#6ec4f2',
        emissiveIntensity: 0.85,
        roughness: 0.3,
        transparent: true,
        opacity: 0,
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.015;
      tool.add(ring);

      const lblTex = this._trackTex(makeBadgeTexture(THREE, br.name, '#ffffff', '#6d4057', '#d8c2ff'));
      if (lblTex) {
        const lbl = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.30, 0.11)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
        );
        lbl.position.set(0, 0.06, 0.17);
        tool.add(lbl);
      }

      const col = makeHitCollider(THREE, 0.34, 0.38, 0.34, this._hitMat, meta, 0.18);
      col.name = `art_brush_collider_${br.id}`;
      this._trackGeo(col.geometry);
      tool.add(col);
      this.propColliders.push(col);

      tool.userData.ringMat = ringMat;
      this.brushProps.push(tool);
      this.group.add(tool);
    });
  }

  _buildZoomGlass() {
    const THREE = this.THREE;
    const ep = this.anchors.artRoomEasel;
    // Mounted cleanly to the lower-right of the easel shelf, clear of easelMesh (max X = ep.x + 0.75, min Y = ep.y - 0.53) and gallery frames 1/2/3
    const mg = new THREE.Group();
    mg.name = 'art_magnifying_glass';
    mg.position.set(ep.x + 1.08, ep.y - 0.78, ep.z + 0.36);
    const meta = { interactKind: 'art_zoom_glass', action: 'art_toggle_zoom' };
    mg.userData = { ...meta, baseY: ep.y - 0.78 };

    const rim = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.145, 0.028, 10, 22)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.3, metalness: 0.48 }))
    );
    rim.position.y = 0.08;
    mg.add(rim);

    const lens = new THREE.Mesh(
      this._trackGeo(new THREE.CircleGeometry(0.132, 20)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#cfefff',
        emissive: '#8fd5ff',
        emissiveIntensity: 0.28,
        roughness: 0.12,
        transparent: true,
        opacity: 0.58,
      }))
    );
    lens.position.set(0, 0.08, 0.008);
    mg.add(lens);

    const handle = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.028, 0.036, 0.24, 10)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#e6a8c6', roughness: 0.48 }))
    );
    handle.position.set(0.09, -0.11, 0);
    handle.rotation.z = 0.52;
    mg.add(handle);

    this.zoomGlowRing = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.185, 0.015, 6, 22)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#8fd5ff',
        emissive: '#4fc3f7',
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.15,
      }))
    );
    this.zoomGlowRing.position.y = 0.08;
    mg.add(this.zoomGlowRing);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Zoom', '#e3f5ff', '#1e5078', '#7cc7f8'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.32, 0.12)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, -0.26, 0.06);
      mg.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.36, 0.44, 0.24, this._hitMat, meta, 0.02);
    col.name = 'art_zoom_glass_collider';
    this._trackGeo(col.geometry);
    mg.add(col);
    this.zoomGlassCollider = col;
    this.propColliders.push(col);

    this.zoomGlassGroup = mg;
    this.group.add(mg);
  }

  _buildGalleryFrameProps() {
    const THREE = this.THREE;
    const frames = this.anchors.artRoomGalleryFrames || [];
    const roomOrigin = { x: -8.0, y: 2.66, z: 0.0 };

    frames.forEach((frame, idx) => {
      const fProp = new THREE.Group();
      fProp.name = `art_gallery_slot_${idx}`;
      const fp = frame.group?.position || { x: idx === 0 ? -1.55 : 1.55, y: idx === 2 ? 0.66 : 1.56, z: -1.62 };
      const wx = roomOrigin.x + fp.x;
      const wy = roomOrigin.y + fp.y;
      const wz = roomOrigin.z + fp.z;
      fProp.position.set(wx, wy, wz);
      const meta = {
        interactKind: 'art_gallery_frame',
        action: 'art_hang_gallery',
        slotIndex: idx,
      };
      fProp.userData = { ...meta, baseY: wy };

      const rim = new THREE.Mesh(
        this._trackGeo(new THREE.TorusGeometry(0.46, 0.018, 6, 4)),
        this._trackMat(new THREE.MeshStandardMaterial({
          color: '#ffe066',
          emissive: '#ffcf40',
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.4,
        }))
      );
      rim.rotation.z = Math.PI / 4;
      rim.scale.set(1.38, 1.1, 1);
      rim.position.z = 0.05;
      fProp.add(rim);

      const lblTex = this._trackTex(makeBadgeTexture(THREE, `Hang ${idx + 1}`, '#fff7d6', '#7d5300', '#ffd966'));
      if (lblTex) {
        const lbl = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.36, 0.13)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
        );
        lbl.position.set(0, -0.34, 0.08);
        fProp.add(lbl);
      }

      const col = makeHitCollider(THREE, 0.96, 0.76, 0.22, this._hitMat, meta, 0.0);
      col.name = `art_gallery_frame_collider_${idx}`;
      this._trackGeo(col.geometry);
      fProp.add(col);
      this.propColliders.push(col);

      this.galleryFrameProps.push(fProp);
      this.group.add(fProp);
    });
  }

  _syncToolHighlights() {
    this.paintPots.forEach((pot) => {
      const active = this.brushMode !== 'rainbow' && pot.userData.color === this.brushColor;
      if (pot.userData.ringMat) pot.userData.ringMat.opacity = active ? 0.95 : 0;
      if (pot.userData.fillMat) pot.userData.fillMat.emissiveIntensity = active ? 0.55 : 0.12;
      pot.position.y = pot.userData.baseY + (active ? 0.06 : 0);
    });
    this.brushProps.forEach((tool) => {
      const active = this.brushMode === tool.userData.brushMode;
      if (tool.userData.ringMat) tool.userData.ringMat.opacity = active ? 0.95 : 0;
      tool.position.y = tool.userData.baseY + (active ? 0.055 : 0);
    });
    if (this.zoomGlowRing) {
      this.zoomGlowRing.material.opacity = this.easelFocused ? 0.92 : 0.22;
    }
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
        if (frame.material) {
          frame.material.map = null;
          frame.material.color.set('#fffdf9');
          frame.material.needsUpdate = true;
        }
        return;
      }
      if (typeof Image === 'undefined') return;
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
    this.princessRoot.userData = { interactKind: 'art_princess', action: 'art_react_princess', princessId };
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
      ph.userData = { interactKind: 'art_buddy', action: 'art_react_buddy', buddyRef, isPlaceholder: true };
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
    this.buddyRoot.userData = { interactKind: 'art_buddy', action: 'art_react_buddy', buddyRef };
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
    this._syncToolHighlights();
    this.sound.playTap();
    this.onStateChange();
  }

  setBrushMode(mode) {
    this.brushMode = mode;
    this._syncToolHighlights();
    this.sound.playTap();
    this.onStateChange();
  }

  toggleEaselFocus() {
    this.easelFocused = !this.easelFocused;
    this._syncToolHighlights();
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
    if (this.canvasTexture) this.canvasTexture.needsUpdate = true;
    this.eraserPopTimer = 0.4;
    this.sound.playSparkleTwirl();
    this.particles.burst(
      { x: this.anchors.artRoomEasel.x, y: this.anchors.artRoomEasel.y, z: this.anchors.artRoomEasel.z + 0.25 },
      { count: 16, kind: 'sparkle', spread: 0.75, lift: 1.5 }
    );
  }

  hangArt(slotIndex = 0) {
    let dataUrl = '';
    if (typeof document !== 'undefined' && this.canvas) {
      const thumb = document.createElement('canvas');
      thumb.width = THUMB_W;
      thumb.height = THUMB_H;
      const tctx = thumb.getContext('2d');
      tctx.drawImage(this.canvas, 0, 0, THUMB_W, THUMB_H);

      try {
        dataUrl = thumb.toDataURL('image/webp', 0.8);
        if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
          dataUrl = thumb.toDataURL('image/jpeg', 0.82);
        }
      } catch (_e) {
        dataUrl = thumb.toDataURL('image/png');
      }
    }

    const save = this.getSave();
    if (dataUrl) saveArtToGallery(save, dataUrl);
    this.persist();
    this._refreshGalleryFrames();
    if (slotIndex >= 0 && slotIndex < this.framePopTimers.length) {
      this.framePopTimers[slotIndex] = 0.45;
    }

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

  _buildCharacterSwapCushions() {
    const THREE = this.THREE;
    const makeCushion = ({ name, x, y, z, color, label, bg, fg, border, interactKind, action }) => {
      const grp = new THREE.Group();
      grp.name = name;
      grp.position.set(x, y, z);
      const meta = { interactKind, action };
      grp.userData = { ...meta };

      const pad = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.30, 0.34, 0.13, 20)),
        this._trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.78 }))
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

      const lblTex = this._trackTex(makeBadgeTexture(THREE, label, bg, fg, border));
      if (lblTex) {
        const lbl = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.50, 0.18)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
        );
        lbl.position.set(0, 0.34, 0.08);
        grp.add(lbl);
      }

      const col = makeHitCollider(THREE, 0.76, 0.50, 0.72, this._hitMat, meta, 0.24);
      col.name = `${name}_collider`;
      this._trackGeo(col.geometry);
      grp.add(col);
      this.propColliders.push(col);

      this.group.add(grp);
      return grp;
    };

    const p = this.anchors.artRoomPrincess || { x: -8.9, y: 2.66, z: 0.6 };
    const b = this.anchors.artRoomBuddy || { x: -7.0, y: 2.66, z: 0.6 };

    this.princessCushionGroup = makeCushion({
      name: 'art_princess_cushion',
      x: p.x - 0.32,
      y: p.y,
      z: p.z + 0.68,
      color: '#ffc6de',
      label: 'Princess',
      bg: '#fff0f6',
      fg: '#8a2350',
      border: '#ff8fb8',
      interactKind: 'art_princess_cushion',
      action: 'art_swap_princess',
    });

    this.buddyCushionGroup = makeCushion({
      name: 'art_buddy_cushion',
      x: b.x + 0.32,
      y: b.y,
      z: b.z + 0.68,
      color: '#b8e8ff',
      label: 'Friend',
      bg: '#eaf7ff',
      fg: '#21557a',
      border: '#7ec8f2',
      interactKind: 'art_buddy_cushion',
      action: 'art_swap_buddy',
    });
  }

  getEaselObject() {
    return this.easelMesh;
  }

  getNonEaselInteractiveObjects() {
    // All discrete tap-only props around the easel (checked before starting drag-painting)
    const arr = [
      ...this.propColliders,
      ...this.paintPots,
      ...this.brushProps,
      ...this.galleryFrameProps,
    ];
    if (this.eraserGroup) arr.push(this.eraserGroup);
    if (this.zoomGlassGroup) arr.push(this.zoomGlassGroup);
    if (this.princessCushionGroup) arr.push(this.princessCushionGroup);
    if (this.buddyCushionGroup) arr.push(this.buddyCushionGroup);
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    return arr;
  }

  getInteractiveObjects() {
    return [...this.getNonEaselInteractiveObjects(), this.easelMesh];
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);

    if (this.eraserGroup && this.eraserPopTimer > 0) {
      this.eraserPopTimer = Math.max(0, this.eraserPopTimer - dt);
      const p = Math.sin((1 - this.eraserPopTimer / 0.4) * Math.PI);
      this.eraserGroup.position.y = this.eraserGroup.userData.baseY + p * 0.08;
      this.eraserGroup.scale.setScalar(1 + p * 0.16);
    } else if (this.eraserGroup) {
      this.eraserGroup.position.y = this.eraserGroup.userData.baseY;
      this.eraserGroup.scale.setScalar(1);
    }

    if (this.zoomGlassGroup) {
      this.zoomGlassGroup.position.y = this.zoomGlassGroup.userData.baseY + Math.sin(elapsed * 2.2) * 0.015;
    }

    this.galleryFrameProps.forEach((f, idx) => {
      if (this.framePopTimers[idx] > 0) {
        this.framePopTimers[idx] = Math.max(0, this.framePopTimers[idx] - dt);
        const p = Math.sin((1 - this.framePopTimers[idx] / 0.45) * Math.PI);
        f.scale.setScalar(1 + p * 0.1);
      } else {
        f.scale.setScalar(1);
      }
    });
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
    if (this.princessCushionGroup) this.group.remove(this.princessCushionGroup);
    if (this.buddyCushionGroup) this.group.remove(this.buddyCushionGroup);
    this.princessCushionGroup = null;
    this.buddyCushionGroup = null;
    this._sharedGeos.forEach((g) => g.dispose());
    this._sharedMats.forEach((m) => m.dispose());
    this._sharedTextures.forEach((t) => t.dispose());
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this.scene.remove(this.group);
  }
}

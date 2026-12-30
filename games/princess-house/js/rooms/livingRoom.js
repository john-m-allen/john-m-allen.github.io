/* Living Room TV Theater: offscreen WebGLRenderTarget 3D TV, 4 strict channels, looping vignettes, rare Shiny cameos, sofa viewers. */
import {
  TV_CHANNELS,
  SHINY_GLB_DEX_SET,
  getTvChannelById,
  getCharacterByRef,
  getCharacterKey,
  isSafeTvActorRef,
} from '../core/assetManifest.js';
import {
  recordTvChannel,
  recordTvVignette,
  recordTvApplause,
  getOutfitForPrincess,
  getPrincessForRoom,
} from '../core/saveSystem.js';
import {
  attachOutfitAndAccessories,
  buildFallbackCreature,
  disposeObjectTree,
} from '../scene/modelNormalizer.js';
import { defaultRoomRegistry } from '../core/roomRegistry.js';
import { ActorAnimator, computeFacingYaw } from '../scene/animator.js';

const RT_WIDTH = 512;
const RT_HEIGHT = 288;
const RT_FRAME_INTERVAL = 1 / 30; // Smooth ~30 fps throttle for mobile/tablet battery

function disposeDynamicGroup(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
        if (typeof m.dispose === 'function') m.dispose();
      });
    }
  });
}

function makeStarMesh(THREE, color, size = 0.16) {
  const g = new THREE.Mesh(
    new THREE.OctahedronGeometry(size, 0),
    new THREE.MeshBasicMaterial({ color })
  );
  return g;
}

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

function buildStageBackdrop(THREE, backdropId) {
  const stage = new THREE.Group();
  stage.name = `tv_stage_${backdropId}`;
  const animProps = [];

  const skyColors = {
    stage_pop: '#ffe4f2',
    picnic: '#e8f9ff',
    fairy_garden: '#e9fce9',
    rainbow: '#e4f3ff',
    bubbles: '#dcf7ff',
    meadow_bay: '#cceeff',
    daisy_meadow: '#e4f7d4',
    disco: '#f0dcff',
  };
  const floorColors = {
    stage_pop: '#f7c4e0',
    picnic: '#9fe0a6',
    fairy_garden: '#a8e6a3',
    rainbow: '#c7e9ff',
    bubbles: '#8fd8ff',
    meadow_bay: '#8cd98c',
    daisy_meadow: '#9de08f',
    disco: '#d8b6f7',
  };

  // Bright pastel floor plane / circular stage
  const floorGeo = new THREE.CylinderGeometry(3.4, 3.6, 0.24, 32);
  const floorMat = new THREE.MeshStandardMaterial({
    color: floorColors[backdropId] || '#ffd6e7',
    roughness: 0.85,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(0, -0.12, 0);
  stage.add(floor);

  if (backdropId === 'picnic') {
    // Mini pink picnic blanket & cute teapot/teacup centerpiece
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.04, 1.45),
      new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.88 })
    );
    blanket.position.set(0, 0.02, 0);
    stage.add(blanket);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.17, 0.045, 0.36),
      new THREE.MeshStandardMaterial({ color: '#fff4f8', roughness: 0.88 })
    );
    stripe.position.set(0, 0.022, 0);
    stage.add(stripe);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.16, 14),
      new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.4 })
    );
    cup.position.set(0, 0.11, 0);
    stage.add(cup);
    const teaTop = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 12),
      new THREE.MeshStandardMaterial({ color: '#f2b88f', roughness: 0.3 })
    );
    teaTop.rotation.x = -Math.PI / 2;
    teaTop.position.set(0, 0.192, 0);
    stage.add(teaTop);
  }

  if (backdropId === 'rainbow') {
    const bandColors = ['#ff9ec4', '#ffe066', '#9ee8be', '#8fd5ff', '#d7b5f7'];
    bandColors.forEach((col, i) => {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(2.25 - i * 0.16, 0.095, 10, 32, Math.PI),
        new THREE.MeshBasicMaterial({ color: col })
      );
      arch.position.set(0, 0.0, -1.65);
      stage.add(arch);
    });
    [-1.95, 1.95].forEach((cx) => {
      const cloud = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 })
      );
      cloud.scale.set(1.4, 0.65, 0.9);
      cloud.position.set(cx, 0.12, -1.4);
      stage.add(cloud);
    });
  }

  if (backdropId === 'stage_pop') {
    const starCols = ['#ffe066', '#ff8fb8', '#9ce6ff', '#d7b5f7'];
    for (let i = 0; i < 10; i++) {
      const s = makeStarMesh(THREE, starCols[i % starCols.length], 0.11 + (i % 2) * 0.04);
      const bx = -2.2 + (i / 9) * 4.4;
      const by = 1.05 + (i % 3) * 0.42;
      const bz = -1.2 - (i % 2) * 0.5;
      s.position.set(bx, by, bz);
      stage.add(s);
      animProps.push({ mesh: s, kind: 'float_spin', bx, by, bz, phase: i * 0.8 });
    }
  }

  if (backdropId === 'fairy_garden' || backdropId === 'daisy_meadow') {
    const petalCols = backdropId === 'daisy_meadow' ? ['#ffffff', '#ffe066', '#fff8d4'] : ['#ff9ec4', '#ffd6e7', '#d7b5f7', '#ffe066'];
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const dist = 1.45 + (i % 3) * 0.38;
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshStandardMaterial({ color: petalCols[i % petalCols.length], roughness: 0.78 })
      );
      fl.scale.set(1.2, 0.45, 1.2);
      fl.position.set(Math.cos(angle) * dist, 0.06, Math.sin(angle) * dist * 0.72);
      stage.add(fl);
    }
    if (backdropId === 'fairy_garden') {
      for (let i = 0; i < 12; i++) {
        const petal = new THREE.Mesh(
          new THREE.CircleGeometry(0.08, 6),
          new THREE.MeshBasicMaterial({ color: petalCols[i % petalCols.length], side: THREE.DoubleSide })
        );
        const bx = -2.1 + Math.random() * 4.2;
        const by = 0.6 + Math.random() * 1.8;
        const bz = -0.8 + Math.random() * 1.4;
        petal.position.set(bx, by, bz);
        stage.add(petal);
        animProps.push({ mesh: petal, kind: 'drift_petal', bx, by, bz, phase: i * 0.65 });
      }
    }
  }

  if (backdropId === 'bubbles') {
    const bubMat = new THREE.MeshStandardMaterial({
      color: '#e8fbff',
      transparent: true,
      opacity: 0.58,
      roughness: 0.12,
      metalness: 0.25,
    });
    for (let i = 0; i < 14; i++) {
      const r = 0.09 + (i % 4) * 0.045;
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), bubMat.clone());
      const bx = -2.2 + (i / 13) * 4.4;
      const by = 0.25 + (i % 3) * 0.5;
      const bz = -1.1 + (i % 3) * 0.55;
      b.position.set(bx, by, bz);
      stage.add(b);
      animProps.push({ mesh: b, kind: 'bubble_rise', bx, by, bz, phase: i * 0.7 });
    }
  }

  if (backdropId === 'meadow_bay') {
    // Sunny hills & clouds
    const hillMat = new THREE.MeshStandardMaterial({ color: '#8ad48f', roughness: 0.9 });
    [[-1.8, -1.65, 1.35], [1.7, -1.8, 1.5], [0.0, -2.05, 1.25]].forEach(([hx, hz, r]) => {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), hillMat);
      hill.scale.set(1.3, 0.55, 0.7);
      hill.position.set(hx, -0.02, hz);
      stage.add(hill);
    });
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 12),
      new THREE.MeshBasicMaterial({ color: '#ffe57f' })
    );
    sun.position.set(2.15, 1.95, -2.4);
    stage.add(sun);
  }

  if (backdropId === 'disco') {
    // Sparkling pastel disco ball & drifting hearts/stars
    const ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.38, 1),
      new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.18, metalness: 0.72, emissive: '#e6c8ff', emissiveIntensity: 0.35 })
    );
    ball.position.set(0, 2.05, -0.3);
    stage.add(ball);
    animProps.push({ mesh: ball, kind: 'disco_spin', bx: 0, by: 2.05, bz: -0.3, phase: 0 });
    const cols = ['#ff9ec4', '#ffe066', '#8fd5ff', '#d7b5f7'];
    for (let i = 0; i < 12; i++) {
      const gem = makeStarMesh(THREE, cols[i % cols.length], 0.085);
      const bx = -2.1 + (i / 11) * 4.2;
      const by = 0.8 + (i % 3) * 0.45;
      const bz = -1.0 + (i % 2) * 0.6;
      gem.position.set(bx, by, bz);
      stage.add(gem);
      animProps.push({ mesh: gem, kind: 'drift_petal', bx, by, bz, phase: i * 0.55 });
    }
  }

  return {
    group: stage,
    bgColor: skyColors[backdropId] || '#ffeaf4',
    animProps,
  };
}

export class LivingRoomController {
  constructor({ scene, THREE, loader, anchors, particles, sound, getSave, persist, onLove, onChannelChange }) {
    this.scene = scene;
    this.THREE = THREE;
    this.loader = loader;
    this.anchors = anchors;
    this.particles = particles;
    this.sound = sound;
    this.getSave = getSave;
    this.persist = persist;
    this.onLove = onLove;
    this.onChannelChange = onChannelChange || (() => {});

    // Foreground Living Room viewer actors (Princess on sofa + Buddy on floor cushion)
    this.group = new THREE.Group();
    this.group.name = 'living_actors';
    scene.add(this.group);

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    // Dedicated offscreen WebGLRenderTarget for the live 3D TV screen
    this.renderTarget = new THREE.WebGLRenderTarget(RT_WIDTH, RT_HEIGHT, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.tvScreenMesh = anchors.tvScreenMesh || null;
    if (this.tvScreenMesh) {
      this.tvScreenMesh.material = new THREE.MeshBasicMaterial({
        map: this.renderTarget.texture,
        toneMapped: false,
      });
      this.tvScreenMesh.userData = { interactKind: 'tv_screen', action: 'living_next_vignette' };
    }

    // Shared disposable resource pools for Living Room 3D interactive props
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._sharedMats.push(this._hitMat);

    this.channelButtons = [];
    this.applauseProp = null;
    this.sofaSwapFrame = null;
    this.cushionSwapSpot = null;
    this.propColliders = [];

    this.tvScene = new THREE.Scene();
    this.tvScene.background = new THREE.Color('#ffe8f3');
    this.tvCamera = new THREE.PerspectiveCamera(38, RT_WIDTH / RT_HEIGHT, 0.2, 40);
    this.tvCamera.position.set(0, 1.48, 5.2);
    this.tvCamera.lookAt(0, 0.56, 0);

    const tvHemi = new THREE.HemisphereLight('#ffffff', '#f7dce9', 1.4);
    const tvKey = new THREE.DirectionalLight('#fff2e0', 1.25);
    tvKey.position.set(4, 6, 5);
    const tvFill = new THREE.DirectionalLight('#d0e8ff', 0.65);
    tvFill.position.set(-4, 2, 3);
    this.tvScene.add(tvHemi, tvKey, tvFill);

    this.stageGroup = null;
    this.stageProps = [];
    this.shinyParticles = [];
    this.tvActorsGroup = new THREE.Group();
    this.tvScene.add(this.tvActorsGroup);
    this.tvActorEntries = []; // { root, animator, basePos, phase, isFloating }

    this.activeChannelId = 'pokemon';
    this.vignetteIndex = 0;
    this.activeVignette = null;
    this.hasShinyCameo = false;
    this.loadToken = 0;
    this._vignetteElapsed = 0;
    this._rtAccum = 0;
    this._needsInitialFrame = true;
    this._forceShinyNext = false; // Optional debug/test hook

    this._buildChannelButtons();
    this._buildApplauseButton();
    this._buildViewerSwapProps();
    this._syncChannelHighlights();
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

  _buildChannelButtons() {
    const THREE = this.THREE;
    // 4 chunky colored buttons resting cleanly on the TV console front edge (livingGroup y=5.26 + console top 0.475 -> 5.735)
    const btnGeo = this._trackGeo(new THREE.BoxGeometry(0.42, 0.14, 0.24));
    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.18, 0.016, 6, 18));

    TV_CHANNELS.forEach((ch, idx) => {
      const grp = new THREE.Group();
      grp.name = `living_channel_btn_${ch.id}`;
      const bx = -0.84 + idx * 0.56;
      const by = 5.735;
      const bz = -1.24;
      grp.position.set(bx, by, bz);

      const meta = {
        interactKind: 'living_channel_button',
        action: 'living_select_channel',
        channelId: ch.id,
      };
      grp.userData = { ...meta, baseY: by };

      const capMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: ch.color,
        emissive: ch.color,
        emissiveIntensity: 0.18,
        roughness: 0.35,
      }));
      const cap = new THREE.Mesh(btnGeo, capMat);
      cap.position.y = 0.07;
      cap.castShadow = true;
      grp.add(cap);

      const ringMat = this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffcf40',
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0,
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1.22, 0.85, 1);
      ring.position.y = 0.145;
      grp.add(ring);

      const lblTex = this._trackTex(makeBadgeTexture(THREE, ch.shortName, '#ffffff', '#5e2e49', ch.color));
      if (lblTex) {
        const lbl = new THREE.Mesh(
          this._trackGeo(new THREE.PlaneGeometry(0.38, 0.13)),
          this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
        );
        lbl.position.set(0, 0.09, 0.145);
        grp.add(lbl);
      }

      const col = makeHitCollider(THREE, 0.46, 0.28, 0.32, this._hitMat, meta, 0.12);
      col.name = `living_channel_collider_${ch.id}`;
      this._trackGeo(col.geometry);
      grp.add(col);
      this.propColliders.push(col);

      grp.userData.capMat = capMat;
      grp.userData.ringMat = ringMat;
      this.channelButtons.push(grp);
      this.group.add(grp);
    });
  }

  _buildApplauseButton() {
    const THREE = this.THREE;
    // Chunky sparkle applause star resting on a low pastel remote coaster between floor cushions
    const grp = new THREE.Group();
    grp.name = 'living_applause_star';
    grp.position.set(0.0, 5.28, 0.96);
    const meta = { interactKind: 'living_applause_prop', action: 'living_applause' };
    grp.userData = { ...meta, baseY: 5.28 };

    const coaster = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.08, 18)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff3f8', roughness: 0.55 }))
    );
    coaster.position.y = 0.04;
    coaster.castShadow = true;
    grp.add(coaster);

    const star = new THREE.Mesh(
      this._trackGeo(new THREE.OctahedronGeometry(0.14, 0)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffcf40',
        emissiveIntensity: 0.45,
        roughness: 0.28,
      }))
    );
    star.position.y = 0.22;
    grp.add(star);

    const lblTex = this._trackTex(makeBadgeTexture(THREE, 'Cheer!', '#fff4c4', '#7a5200', '#ffd966'));
    if (lblTex) {
      const lbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.16)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true }))
      );
      lbl.position.set(0, 0.18, 0.26);
      grp.add(lbl);
    }

    const col = makeHitCollider(THREE, 0.52, 0.42, 0.52, this._hitMat, meta, 0.18);
    col.name = 'living_applause_collider';
    this._trackGeo(col.geometry);
    grp.add(col);
    this.propColliders.push(col);

    this.applauseProp = grp;
    this.group.add(grp);
  }

  _buildViewerSwapProps() {
    const THREE = this.THREE;
    // 1. Sofa-arm portrait frame (swaps seated Living Room princess without disturbing sofa pose)
    const pFrame = new THREE.Group();
    pFrame.name = 'living_sofa_princess_frame';
    pFrame.position.set(-2.18, 5.66, 0.78);
    pFrame.rotation.y = 0.36;
    const pMeta = { interactKind: 'living_sofa_frame', action: 'living_swap_princess' };
    pFrame.userData = { ...pMeta, baseY: 5.66 };

    const stand = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.36, 0.42, 0.08)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffb8d5', roughness: 0.5 }))
    );
    stand.castShadow = true;
    pFrame.add(stand);

    const inner = new THREE.Mesh(
      this._trackGeo(new THREE.PlaneGeometry(0.26, 0.30)),
      this._trackMat(new THREE.MeshBasicMaterial({ color: '#fff8fb' }))
    );
    inner.position.z = 0.045;
    pFrame.add(inner);

    const pLblTex = this._trackTex(makeBadgeTexture(THREE, 'Princess', '#ffeaf4', '#8f2c5b', '#ff9ec4'));
    if (pLblTex) {
      const pLbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.15)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: pLblTex, transparent: true }))
      );
      pLbl.position.set(0, -0.26, 0.08);
      pFrame.add(pLbl);
    }

    const pCol = makeHitCollider(THREE, 0.50, 0.58, 0.36, this._hitMat, pMeta, 0.0);
    pCol.name = 'living_sofa_frame_collider';
    this._trackGeo(pCol.geometry);
    pFrame.add(pCol);
    this.propColliders.push(pCol);

    this.sofaSwapFrame = pFrame;
    this.group.add(pFrame);

    // 2. Empty mint cushion spot (swaps Living Room buddy; tapping Buddy directly stays reaction-only)
    const cSpot = new THREE.Group();
    cSpot.name = 'living_cushion_buddy_swap';
    cSpot.position.set(1.05, 5.40, 0.96);
    const cMeta = { interactKind: 'living_buddy_cushion', action: 'living_swap_buddy' };
    cSpot.userData = { ...cMeta, baseY: 5.40 };

    const ring = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.32, 0.022, 8, 22)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#9ee8be',
        emissive: '#64c995',
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.78,
      }))
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.015;
    cSpot.add(ring);

    const bLblTex = this._trackTex(makeBadgeTexture(THREE, 'Buddy', '#e7faf0', '#246b45', '#76c48c'));
    if (bLblTex) {
      const bLbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.46, 0.15)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: bLblTex, transparent: true }))
      );
      bLbl.position.set(0, 0.14, 0.24);
      cSpot.add(bLbl);
    }

    const cCol = makeHitCollider(THREE, 0.66, 0.34, 0.66, this._hitMat, cMeta, 0.12);
    cCol.name = 'living_buddy_cushion_collider';
    this._trackGeo(cCol.geometry);
    cSpot.add(cCol);
    this.propColliders.push(cCol);

    this.cushionSwapSpot = cSpot;
    this.group.add(cSpot);
  }

  _syncChannelHighlights() {
    this.channelButtons.forEach((grp) => {
      const active = grp.userData.channelId === this.activeChannelId;
      if (grp.userData.ringMat) grp.userData.ringMat.opacity = active ? 0.95 : 0;
      if (grp.userData.capMat) grp.userData.capMat.emissiveIntensity = active ? 0.58 : 0.18;
      grp.position.y = grp.userData.baseY + (active ? 0.045 : 0);
    });
  }

  async syncFromSave() {
    const save = this.getSave();
    this.activeChannelId = getTvChannelById(save.living?.lastChannel || 'pokemon').id;
    await Promise.all([
      this.setPrincess(getPrincessForRoom(save, 'living'), { silent: true }),
      this.setBuddy(save.activeBuddy, { silent: true }),
      this.loadVignette(this.activeChannelId, 0, { persist: false }),
    ]);
  }

  _computeLivingViewerYaw(pos, otherPos) {
    const tvPos = { x: 0.0, y: 6.5, z: -1.56 };
    const camArr = defaultRoomRegistry.getRoom('living')?.camera?.pos || [0.0, 6.45, 5.55];
    const camPos = { x: camArr[0], y: camArr[1], z: camArr[2] };
    // Look toward the TV screen, softly blended toward the buddy & camera for a cozy 3/4 profile
    const tvAndBuddyTarget = {
      x: tvPos.x * 0.68 + otherPos.x * 0.32,
      y: tvPos.y,
      z: tvPos.z * 0.68 + otherPos.z * 0.32,
    };
    return computeFacingYaw(pos, tvAndBuddyTarget, camPos, { camBlend: 0.42 });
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
    this.princessRoot.scale.multiplyScalar(0.76);
    this.princessRoot.userData = { interactKind: 'living_princess', action: 'living_react_princess', princessId };
    this.princessRoot.position.set(
      this.anchors.livingPrincess.x,
      this.anchors.livingPrincess.y,
      this.anchors.livingPrincess.z
    );
    this.princessRoot.rotation.y = this._computeLivingViewerYaw(
      this.anchors.livingPrincess,
      this.anchors.livingBuddy
    );
    this.group.add(this.princessRoot);
    this.princessAnimator = new ActorAnimator(this.princessRoot, loaded, this.THREE);
    this.refreshOutfitVisuals();
    this.princessAnimator.setPose('seated');
    if (!silent) {
      this.princessAnimator.triggerWave(0.8);
    }
  }

  refreshOutfitVisuals() {
    if (!this.princessMeta) return;
    const pid = this.princessRoot?.userData?.princessId || getPrincessForRoom(this.getSave(), 'living');
    const outfit = getOutfitForPrincess(this.getSave(), pid);
    attachOutfitAndAccessories(this.princessMeta, outfit, this.THREE);
    if (this.princessAnimator) {
      this.princessAnimator.setHoldingWand(outfit.accessories.includes('sparkly_wand'));
    }
  }

  async setBuddy(buddyRef, { silent = false } = {}) {
    const token = ++this.buddyToken;
    const charData = getCharacterByRef(buddyRef);
    const buddyYaw = this._computeLivingViewerYaw(
      this.anchors.livingBuddy,
      this.anchors.livingPrincess
    );
    if (buddyRef?.kind === 'animal' && buddyRef?.id === 'bunny') {
      if (this.buddyAnimator) this.buddyAnimator.dispose();
      if (this.buddyRoot) {
        if (this.buddyRoot.userData?.isPlaceholder) disposeObjectTree(this.buddyRoot);
        this.group.remove(this.buddyRoot);
      }
      const ph = buildFallbackCreature(charData, this.THREE, { isLoadingBunny: true });
      ph.position.set(this.anchors.livingBuddy.x, this.anchors.livingBuddy.y, this.anchors.livingBuddy.z);
      ph.rotation.y = buddyYaw;
      ph.userData = { interactKind: 'living_buddy', action: 'living_react_buddy', buddyRef, isPlaceholder: true };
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
    this.buddyRoot.userData = { interactKind: 'living_buddy', action: 'living_react_buddy', buddyRef };
    if (buddyRef?.kind === 'pokemon') {
      this.buddyRoot.scale.multiplyScalar(1.18);
    }
    this.buddyRoot.position.set(
      this.anchors.livingBuddy.x,
      this.anchors.livingBuddy.y,
      this.anchors.livingBuddy.z
    );
    this.buddyRoot.rotation.y = buddyYaw;
    this.group.add(this.buddyRoot);
    this.buddyAnimator = new ActorAnimator(this.buddyRoot, loaded, this.THREE);
    if (!silent) {
      this.buddyAnimator.triggerBounce(0.5);
    }
  }

  _clearStageAndActors() {
    this.tvActorEntries.forEach((e) => {
      if (e.animator) e.animator.dispose();
      if (e.root && e.root.userData?.isPlaceholder) {
        disposeDynamicGroup(e.root);
      }
    });
    this.tvActorEntries = [];
    while (this.tvActorsGroup.children.length > 0) {
      this.tvActorsGroup.remove(this.tvActorsGroup.children[0]);
    }
    if (this.stageGroup) {
      this.tvScene.remove(this.stageGroup);
      disposeDynamicGroup(this.stageGroup);
      this.stageGroup = null;
    }
    this.stageProps = [];
    this.shinyParticles = [];
  }

  async selectChannel(channelId, { startMusic = true } = {}) {
    const ch = getTvChannelById(channelId);
    this.activeChannelId = ch.id;
    this.vignetteIndex = 0;
    this._syncChannelHighlights();
    const save = this.getSave();
    recordTvChannel(save, ch.id);
    this.persist();
    this.sound.playChannelClick();
    if (startMusic) {
      this.sound.startChannelMusic(ch.id);
    }
    if (this.princessAnimator) this.princessAnimator.triggerWave(0.7);
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.55);
    await this.loadVignette(ch.id, 0, { persist: true });
  }

  async nextVignette({ startMusic = false } = {}) {
    const ch = getTvChannelById(this.activeChannelId);
    this.vignetteIndex = (this.vignetteIndex + 1) % ch.vignettes.length;
    this.sound.playChannelClick();
    if (startMusic) this.sound.startChannelMusic(ch.id);
    await this.loadVignette(ch.id, this.vignetteIndex, { persist: true });
  }

  async loadVignette(channelId, idx = 0, { persist = true } = {}) {
    const token = ++this.loadToken;
    const ch = getTvChannelById(channelId);
    const vig = ch.vignettes[idx % ch.vignettes.length];
    this.activeChannelId = ch.id;
    this.vignetteIndex = idx % ch.vignettes.length;
    this.activeVignette = vig;
    this._vignetteElapsed = 0;
    this.hasShinyCameo = false;

    this._clearStageAndActors();

    // Build cheerful pastel stage backdrop
    const built = buildStageBackdrop(this.THREE, vig.backdrop);
    this.stageGroup = built.group;
    this.stageProps = built.animProps;
    this.tvScene.background = new this.THREE.Color(built.bgColor);
    this.tvScene.add(this.stageGroup);

    // Pick at most one optional rare Shiny cameo (~10% chance) strictly from SHINY_GLB_DEX_SET
    const cast = vig.cast.filter(isSafeTvActorRef);
    const shinyEligibleIndices = [];
    cast.forEach((ref, i) => {
      if (ref.kind === 'pokemon' && SHINY_GLB_DEX_SET.has(Number(ref.id))) {
        shinyEligibleIndices.push(i);
      }
    });
    const wantShiny =
      ch.id === 'pokemon' &&
      shinyEligibleIndices.length > 0 &&
      (this._forceShinyNext || Math.random() < 0.1);
    this._forceShinyNext = false;
    const shinySlot = wantShiny
      ? shinyEligibleIndices[Math.floor(Math.random() * shinyEligibleIndices.length)]
      : -1;
    this.hasShinyCameo = shinySlot >= 0;

    if (persist) {
      const save = this.getSave();
      recordTvVignette(save, vig.id);
      this.persist();
    }

    this.onChannelChange({
      channel: ch,
      vignette: vig,
      hasShiny: this.hasShinyCameo,
    });

    if (this.hasShinyCameo && this.sound.playShinyChime) {
      this.sound.playShinyChime();
    }

    // Add sparkle orbit stars if rare Shiny cameo appeared
    if (this.hasShinyCameo) {
      for (let i = 0; i < 8; i++) {
        const twinkle = makeStarMesh(this.THREE, i % 2 === 0 ? '#ffe066' : '#ffffff', 0.09);
        this.stageGroup.add(twinkle);
        this.shinyParticles.push({ mesh: twinkle, phase: (i / 8) * Math.PI * 2 });
      }
    }

    // Arrange cast slots neatly across the 16:9 stage
    const count = cast.length;
    const computeSlot = (i) => {
      if (count === 1) return { x: 0, z: 0 };
      if (count <= 3) {
        const span = count === 2 ? 1.55 : 2.5;
        return { x: -span / 2 + (i / (count - 1)) * span, z: 0 };
      }
      if (vig.motion === 'march') {
        return { x: -2.2 + (i / (count - 1)) * 4.4, z: (i % 2) * 0.35 - 0.15 };
      }
      const span = Math.min(4.2, count * 0.72);
      const x = -span / 2 + (i / (count - 1)) * span;
      const z = (i % 2 === 0 ? 0.18 : -0.35);
      return { x, z };
    };

    // Channel 3 (Animals): Puppy eager, Kitten lazy, Mrs. Brown Bunny strict_lazy behind bouncing silhouette
    if (ch.id === 'animals') {
      cast.forEach((ref, i) => {
        const slot = computeSlot(i);
        const charData = getCharacterByRef(ref);
        const ph = buildFallbackCreature(charData, this.THREE, { isLoadingBunny: ref.id === 'bunny' });
        ph.userData = { isPlaceholder: true };
        ph.position.set(slot.x, 0, slot.z);
        ph.scale.multiplyScalar(1.35);
        this.tvActorsGroup.add(ph);
        const entry = {
          ref,
          root: ph,
          animator: new ActorAnimator(ph, { isLoadingPlaceholder: true }, this.THREE),
          baseX: slot.x,
          baseZ: slot.z,
          phase: i * 1.1,
        };
        this.tvActorEntries.push(entry);

        // Stream in real GLB asynchronously (Puppy first, then Kitten, then 12MB Bunny last!)
        const delayMs = ref.id === 'puppy' ? 0 : ref.id === 'kitten' ? 120 : 280;
        window.setTimeout(async () => {
          if (token !== this.loadToken) return;
          const loaded = await this.loader.loadCharacter(ref);
          if (token !== this.loadToken) return;
          const idx = this.tvActorEntries.indexOf(entry);
          if (idx < 0) return;
          if (entry.animator) entry.animator.dispose();
          if (entry.root) {
            this.tvActorsGroup.remove(entry.root);
            if (entry.root.userData?.isPlaceholder) disposeDynamicGroup(entry.root);
          }
          loaded.group.scale.multiplyScalar(1.45);
          loaded.group.position.set(slot.x, 0, slot.z);
          this.tvActorsGroup.add(loaded.group);
          entry.root = loaded.group;
          entry.animator = new ActorAnimator(loaded.group, loaded, this.THREE);
          entry.animator.triggerBounce(0.6);
          this._needsInitialFrame = true;
        }, delayMs);
      });
      this._needsInitialFrame = true;
      return;
    }

    // Standard parallel load for Pokemon / PAW Patrol / Royal Dance casts
    const results = await Promise.all(
      cast.map((ref, i) => this.loader.loadCharacter(ref, { isShiny: i === shinySlot }))
    );
    if (token !== this.loadToken) return;

    results.forEach((loaded, i) => {
      const ref = cast[i];
      const slot = computeSlot(i);
      const scaleBoost =
        ref.kind === 'princess'
          ? 0.96
          : ref.kind === 'paw_patrol'
            ? 1.18
            : count >= 6
              ? 1.25
              : 1.48;
      loaded.group.scale.multiplyScalar(scaleBoost);
      loaded.group.position.set(slot.x, 0, slot.z);
      this.tvActorsGroup.add(loaded.group);
      const anim = new ActorAnimator(loaded.group, loaded, this.THREE);
      if (ref.kind === 'princess') anim.triggerWave(1.2);
      else anim.triggerBounce(0.5);
      this.tvActorEntries.push({
        ref,
        root: loaded.group,
        animator: anim,
        baseX: slot.x,
        baseZ: slot.z,
        phase: (i / Math.max(1, count)) * Math.PI * 2,
        isFloating: Boolean(loaded.floating),
        isShiny: i === shinySlot,
      });
    });

    this._needsInitialFrame = true;
  }

  triggerApplause() {
    const save = this.getSave();
    const count = recordTvApplause(save);
    this.persist();
    this.sound.playApplause();

    if (this.princessAnimator) {
      this.princessAnimator.triggerDance(1.5);
      this.princessAnimator.triggerWave(1.2);
    }
    if (this.buddyAnimator) {
      this.buddyAnimator.triggerDance(1.5);
      this.buddyAnimator.triggerBounce(0.75);
    }
    this.tvActorEntries.forEach((e) => {
      if (e.animator) e.animator.triggerDance(1.3);
    });

    this.particles.burst(
      {
        x: this.anchors.livingSofaCenter.x,
        y: this.anchors.livingSofaCenter.y + 0.35,
        z: this.anchors.livingSofaCenter.z,
      },
      { count: 28, kind: 'heart', spread: 1.9, lift: 2.6 }
    );
    this.particles.burst(
      {
        x: this.anchors.livingPrincess.x,
        y: this.anchors.livingPrincess.y + 0.9,
        z: this.anchors.livingPrincess.z + 0.1,
      },
      { count: 14, kind: 'confetti', spread: 1.2, lift: 2.1 }
    );

    this.onLove(getCharacterKey({ kind: 'princess', id: getPrincessForRoom(save, 'living') }), 5);
    this.onLove(getCharacterKey(save.activeBuddy), 4);
    return count;
  }

  tapPrincess() {
    this.sound.playWave();
    if (this.princessAnimator) {
      this.princessAnimator.triggerWave(1.0);
      this.princessAnimator.triggerBounce(0.5);
    }
    this.particles.burst(
      {
        x: this.anchors.livingPrincess.x,
        y: this.anchors.livingPrincess.y + 1.0,
        z: this.anchors.livingPrincess.z + 0.12,
      },
      { count: 10, kind: 'heart', spread: 0.7, lift: 1.6 }
    );
  }

  tapBuddy() {
    this.sound.playLoveHeart();
    if (this.buddyAnimator) {
      this.buddyAnimator.triggerBounce(0.6);
      this.buddyAnimator.triggerDance(1.0);
    }
    this.particles.burst(
      {
        x: this.anchors.livingBuddy.x,
        y: this.anchors.livingBuddy.y + 0.55,
        z: this.anchors.livingBuddy.z + 0.12,
      },
      { count: 10, kind: 'heart', spread: 0.65, lift: 1.5 }
    );
  }

  getInteractiveObjects() {
    const arr = [
      ...this.propColliders,
      ...this.channelButtons,
    ];
    if (this.applauseProp) arr.push(this.applauseProp);
    if (this.sofaSwapFrame) arr.push(this.sofaSwapFrame);
    if (this.cushionSwapSpot) arr.push(this.cushionSwapSpot);
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    if (this.tvScreenMesh) arr.push(this.tvScreenMesh);
    return arr;
  }

  update(dt, elapsed, activeRoomId) {
    // Gentle sway while watching TV
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);

    // Pause TV simulation when user leaves Living Room or backgrounds the PWA
    if (activeRoomId !== 'living' || document.hidden) return;

    const ch = getTvChannelById(this.activeChannelId);
    this._vignetteElapsed += dt;
    if (ch.vignettes.length > 1 && this._vignetteElapsed >= (ch.vignetteDurationSec || 12)) {
      this._vignetteElapsed = 0;
      this.vignetteIndex = (this.vignetteIndex + 1) % ch.vignettes.length;
      this.loadVignette(ch.id, this.vignetteIndex, { persist: true });
    }

    // Animate TV stage props
    this.stageProps.forEach((p) => {
      const t = elapsed + p.phase;
      if (p.kind === 'float_spin') {
        p.mesh.position.y = p.by + Math.sin(t * 2.2) * 0.14;
        p.mesh.rotation.y = t * 1.6;
      } else if (p.kind === 'drift_petal') {
        p.mesh.position.x = p.bx + Math.sin(t * 0.9) * 0.28;
        p.mesh.position.y = ((p.by - elapsed * 0.32) % 2.1 + 2.1) % 2.1 + 0.15;
        p.mesh.rotation.z = t * 1.4;
      } else if (p.kind === 'bubble_rise') {
        p.mesh.position.y = ((p.by + elapsed * 0.45) % 2.0) + 0.15;
        p.mesh.position.x = p.bx + Math.sin(t * 1.4) * 0.12;
      } else if (p.kind === 'disco_spin') {
        p.mesh.rotation.y = elapsed * 1.1;
      }
    });

    // Animate rare Shiny twinkle orbit
    this.shinyParticles.forEach((sp) => {
      const a = elapsed * 2.2 + sp.phase;
      sp.mesh.position.set(Math.cos(a) * 1.6, 0.95 + Math.sin(a * 1.5) * 0.32, Math.sin(a) * 0.8);
      sp.mesh.rotation.y = a * 2;
    });

    // Animate vignette cast motions cleanly around their stage positions
    const motion = this.activeVignette?.motion || 'circle_hop';
    const n = Math.max(1, this.tvActorEntries.length);
    this.tvActorEntries.forEach((e, i) => {
      if (!e.root) return;
      const t = elapsed + e.phase;
      if (motion === 'circle_hop') {
        const a = elapsed * 0.72 + (i / n) * Math.PI * 2;
        e.root.position.x = Math.cos(a) * 1.35;
        e.root.position.z = Math.sin(a) * 0.72;
        e.animator.baseRotY = Math.atan2(Math.cos(a), -Math.sin(a)) * 0.25;
        e.animator.baseY = Math.abs(Math.sin(t * 3.8)) * 0.16;
      } else if (motion === 'march') {
        const span = 5.4;
        const offset = ((i / n) * span + elapsed * 0.75) % span;
        e.root.position.x = -span / 2 + offset;
        e.root.position.z = e.baseZ;
        e.animator.baseRotY = Math.PI * 0.42;
        e.animator.baseY = Math.abs(Math.sin(t * 5.2)) * 0.12;
      } else if (motion === 'fairy_twirl') {
        e.root.position.x = e.baseX + Math.sin(t * 1.1) * 0.22;
        e.root.position.z = e.baseZ + Math.cos(t * 0.9) * 0.18;
        e.animator.baseRotY = Math.sin(t * 1.4) * 0.85;
        e.animator.baseY = e.isFloating ? 0.08 + Math.sin(t * 2.5) * 0.12 : Math.abs(Math.sin(t * 3.0)) * 0.1;
      } else if (motion === 'royal_twirl') {
        e.root.position.x = e.baseX;
        e.root.position.z = e.baseZ;
        e.animator.baseRotY = e.ref.kind === 'princess' ? Math.sin(t * 1.35) * 0.65 : t * 0.9;
        e.animator.baseY = Math.abs(Math.sin(t * 3.6)) * (e.ref.kind === 'princess' ? 0.08 : 0.15);
      } else if (motion === 'splash_bounce') {
        e.root.position.x = e.baseX;
        e.root.position.z = e.baseZ + Math.sin(t * 2.0) * 0.15;
        e.animator.baseRotY = Math.sin(t * 1.4) * 0.35;
        e.animator.baseY = Math.abs(Math.sin(t * 4.5)) * 0.2;
      } else if (motion === 'meadow_play') {
        e.root.position.x = e.baseX + Math.sin(t * 1.0) * 0.28;
        e.root.position.z = e.baseZ;
        e.animator.baseRotY = Math.sin(t * 1.5) * 0.5;
        e.animator.baseY = Math.abs(Math.sin(t * 3.4)) * 0.14;
      } else {
        // picnic_bounce
        e.root.position.x = e.baseX;
        e.root.position.z = e.baseZ;
        e.animator.baseRotY = Math.sin(t * 1.2) * 0.32;
        e.animator.baseY = Math.abs(Math.sin(t * 3.5)) * 0.14;
      }
      e.animator.update(dt, elapsed);
    });
  }

  /* Renders offscreen tvScene into WebGLRenderTarget (~30 fps throttle, paused outside Living Room / background). */
  renderTV(renderer, activeRoomId, dt) {
    if (document.hidden) return;
    if (activeRoomId !== 'living') {
      if (!this._needsInitialFrame) return;
    } else {
      this._rtAccum += dt;
      if (!this._needsInitialFrame && this._rtAccum < RT_FRAME_INTERVAL) return;
      this._rtAccum = 0;
    }
    this._needsInitialFrame = false;

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.renderTarget);
    renderer.render(this.tvScene, this.tvCamera);
    renderer.setRenderTarget(prevTarget);
  }

  dispose() {
    this._clearStageAndActors();
    if (this.princessAnimator) this.princessAnimator.dispose();
    if (this.princessMeta) {
      attachOutfitAndAccessories(this.princessMeta, { dressAccent: 'original', accessories: [] }, this.THREE);
    }
    if (this.buddyAnimator) this.buddyAnimator.dispose();
    if (this.renderTarget) this.renderTarget.dispose();
    if (this.tvScreenMesh?.material && typeof this.tvScreenMesh.material.dispose === 'function') {
      this.tvScreenMesh.material.dispose();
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

export { TV_CHANNELS };

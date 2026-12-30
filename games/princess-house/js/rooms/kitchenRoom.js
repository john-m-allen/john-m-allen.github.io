/* Kitchen (Meal-Maker & Tasting Mode): 3D ingredient jars, glowing mixing bowl, cake-dome tea-party transfer tray, buddy tasting plate, 6 cute 3D treats, sweet Easter egg. */
import {
  KITCHEN_INGREDIENTS,
  MIN_KITCHEN_INGREDIENTS,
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
  } else if (treatId === 'chocolate_cake') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.19, 20),
      new THREE.MeshStandardMaterial({ color: '#5b3424', roughness: 0.72 })
    );
    base.position.y = 0.135;
    g.add(base);
    const fudge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.206, 0.206, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: '#3e2116', roughness: 0.42 })
    );
    fudge.position.y = 0.21;
    g.add(fudge);
    const drip = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.028, 8, 18),
      new THREE.MeshStandardMaterial({ color: '#472619', roughness: 0.4 })
    );
    drip.rotation.x = Math.PI / 2;
    drip.position.y = 0.205;
    g.add(drip);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const swirl = new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#fff5eb', roughness: 0.65 })
      );
      swirl.position.set(Math.cos(a) * 0.11, 0.265, Math.sin(a) * 0.11);
      g.add(swirl);
    }
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.35, metalness: 0.3 })
    );
    star.position.y = 0.31;
    g.add(star);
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

function makeHitCollider(THREE, w, h, d, mat, userData, y = h * 0.5) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(0, y, 0);
  m.visible = true; // Must stay visible for THREE.Raycaster
  m.userData = { ...userData, isHitCollider: true };
  return m;
}

function makeLabelBadgeTexture(THREE, text, bg, fg, border = '#ffffff') {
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

export function makeIngredientPictureTexture(THREE, ing) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 128, 128);

  // Soft white circular sticker badge with colored border
  ctx.fillStyle = '#fffdf9';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ing.accent || ing.color || '#ff8fb8';
  ctx.lineWidth = 8;
  ctx.stroke();

  const id = ing.id;
  if (id === 'berries') {
    // Cute strawberry with green leaves & seeds
    ctx.fillStyle = '#ff4d79';
    ctx.beginPath();
    ctx.moveTo(64, 102);
    ctx.bezierCurveTo(32, 86, 30, 44, 64, 42);
    ctx.bezierCurveTo(98, 44, 96, 86, 64, 102);
    ctx.fill();
    ctx.fillStyle = '#4ec774';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(64 + i * 16, 40, 14, 7, i * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe588';
    [[50, 62], [78, 62], [64, 68], [56, 82], [72, 82]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.ellipse(x, y, 3, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (id === 'cream') {
    // Fluffy whipped cream swirl
    ctx.fillStyle = '#ffeef6';
    ctx.strokeStyle = '#d9b5c8';
    ctx.lineWidth = 4;
    [[64, 86, 34, 16], [64, 68, 26, 14], [64, 52, 17, 12]].forEach(([x, y, rx, ry]) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(54, 46);
    ctx.quadraticCurveTo(66, 22, 74, 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'chocolate_chips') {
    // 3 plump glossy chocolate chip drops
    [
      [44, 78],
      [84, 78],
      [64, 50],
    ].forEach(([cx, cy]) => {
      ctx.fillStyle = '#5c3322';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.bezierCurveTo(cx + 22, cy - 4, cx + 22, cy + 20, cx, cy + 20);
      ctx.bezierCurveTo(cx - 22, cy + 20, cx - 22, cy - 4, cx, cy - 22);
      ctx.fill();
      ctx.fillStyle = '#9a654b';
      ctx.beginPath();
      ctx.ellipse(cx - 6, cy + 2, 4, 8, -0.35, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (id === 'honey') {
    // Golden honey drop
    ctx.fillStyle = '#ffbe2e';
    ctx.beginPath();
    ctx.moveTo(64, 24);
    ctx.bezierCurveTo(96, 60, 96, 98, 64, 102);
    ctx.bezierCurveTo(32, 98, 32, 60, 64, 24);
    ctx.fill();
    ctx.strokeStyle = '#d98c00';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath();
    ctx.ellipse(50, 66, 7, 15, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'sprinkles') {
    // Rainbow confetti sprinkle pills
    const pills = [
      [46, 48, 0.5, '#ff5b99'],
      [78, 44, -0.4, '#4fd1ff'],
      [62, 64, 0.15, '#ffcf33'],
      [44, 80, -0.5, '#6ce08e'],
      [82, 78, 0.6, '#b57cff'],
      [64, 92, -0.2, '#ff8559'],
    ];
    pills.forEach(([x, y, ang, col]) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(-14, -7, 28, 14, 7);
      ctx.fill();
      ctx.restore();
    });
  } else if (id === 'rainbow_frosting') {
    // Pastel rainbow frosting arcs
    [
      [42, '#ff6ea8'],
      [33, '#ffd24d'],
      [24, '#70e0a8'],
      [15, '#7bc8ff'],
    ].forEach(([r, col]) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 80, r, Math.PI, 0, false);
      ctx.stroke();
    });
  } else {
    // Teacup / Vanilla milk splash
    ctx.fillStyle = '#8fd5ff';
    ctx.beginPath();
    ctx.roundRect(36, 54, 48, 36, 12);
    ctx.fill();
    ctx.strokeStyle = '#5ca9e6';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(84, 70, 11, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd966';
    ctx.fillRect(30, 90, 62, 8);
    ctx.strokeStyle = '#c8e8ff';
    ctx.lineWidth = 5;
    [52, 68].forEach((sx) => {
      ctx.beginPath();
      ctx.moveTo(sx, 46);
      ctx.quadraticCurveTo(sx - 6, 36, sx, 28);
      ctx.stroke();
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFlyingIngredientMesh(THREE, ing) {
  const g = new THREE.Group();
  const col = ing.color || '#ffb8d5';
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.25,
    roughness: 0.42,
  });
  let core;
  if (ing.id === 'chocolate_chips') {
    core = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 10), mat);
  } else if (ing.id === 'sprinkles') {
    core = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.08), mat);
  } else if (ing.id === 'rainbow_frosting') {
    core = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 16), mat);
  } else {
    core = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mat);
  }
  g.add(core);
  if (ing.id === 'berries') {
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.08, 5),
      new THREE.MeshStandardMaterial({ color: '#4ec774', roughness: 0.65 })
    );
    leaf.position.y = 0.1;
    g.add(leaf);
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
    this.bowlGlowRing = null;
    this.bowlSwirlTimer = 0;
    this.bowlNudgeTimer = 0;
    this.bowlLabelMat = null;
    this._bowlLabelCache = new Map();
    this.flyingIngredients = [];
    this.ingPuffs = [];

    // Shared disposable resource pools for static kitchen interactive props
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this._hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._sharedMats.push(this._hitMat);

    this.ingredientJars = [];
    this.jarColliders = [];
    this.jarPopTimers = [];
    this.riserGroup = null;
    this.bowlCollider = null;
    this.cakeDomeTray = null;
    this.cakeDomeCollider = null;
    this.cakeDomeGlass = null;
    this.cakeDomeRim = null;
    this.trailDots = [];
    this.buddyPlateGroup = null;
    this.buddyPlateCollider = null;
    this.buddyPlateGlow = null;

    this.princessRoot = null;
    this.princessMeta = null;
    this.princessAnimator = null;
    this.princessToken = 0;

    this.buddyRoot = null;
    this.buddyAnimator = null;
    this.buddyToken = 0;

    this._buildMixingBowl();
    this._buildIngredientJars();
    this._buildCakeDomeTray();
    this._buildBuddyTastingPlate();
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

  _buildMixingBowl() {
    const THREE = this.THREE;
    const bowl = new THREE.Group();
    bowl.name = 'kitchen_mixing_bowl';
    bowl.position.set(this.anchors.kitchenBowl.x, this.anchors.kitchenBowl.y, this.anchors.kitchenBowl.z);
    const meta = { interactKind: 'kitchen_bowl', action: 'kitchen_bake' };
    bowl.userData = meta;

    const shell = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.33, 0.21, 0.25, 18, 1, false)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffb8d5', roughness: 0.42, metalness: 0.06 }))
    );
    shell.position.y = 0.125;
    shell.castShadow = true;
    bowl.add(shell);

    const rim = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.325, 0.034, 8, 22)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.35 }))
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.25;
    bowl.add(rim);

    this.bowlFillMesh = new THREE.Mesh(
      this._trackGeo(new THREE.CircleGeometry(0.28, 18)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff4d6', roughness: 0.55 }))
    );
    this.bowlFillMesh.rotation.x = -Math.PI / 2;
    this.bowlFillMesh.position.y = 0.245;
    this.bowlFillMesh.visible = false;
    bowl.add(this.bowlFillMesh);

    // Glowing golden halo ring inviting toddlers to tap the bowl to bake!
    this.bowlGlowRing = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.40, 0.032, 8, 28)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffca28',
        emissiveIntensity: 0.85,
        roughness: 0.3,
        transparent: true,
        opacity: 0.0,
      }))
    );
    this.bowlGlowRing.rotation.x = Math.PI / 2;
    this.bowlGlowRing.position.y = 0.03;
    bowl.add(this.bowlGlowRing);

    const bowlLabelTex = this._getBowlLabelTexture('0/3');
    if (bowlLabelTex) {
      this.bowlLabelMat = this._trackMat(new THREE.MeshBasicMaterial({ map: bowlLabelTex, transparent: true }));
      const labelPlane = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.68, 0.26)),
        this.bowlLabelMat
      );
      labelPlane.position.set(0, 0.14, 0.42);
      bowl.add(labelPlane);
    }

    // Generous visible=true raycast collider around the mixing bowl
    const col = makeHitCollider(THREE, 0.90, 0.56, 0.78, this._hitMat, meta, 0.26);
    col.name = 'kitchen_bowl_collider';
    this._trackGeo(col.geometry);
    bowl.add(col);
    this.bowlCollider = col;

    this.bowlGroup = bowl;
    this.group.add(bowl);
  }

  _buildIngredientJars() {
    const THREE = this.THREE;
    // Cute white wooden riser step on the back counter for the top 3 jars so all 7 jars read clearly above the island
    const riser = new THREE.Group();
    riser.name = 'kitchen_ingredient_riser';
    const riserMesh = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(1.98, 0.32, 0.42)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.76 }))
    );
    riserMesh.position.set(3.08, 1.215, -1.48);
    riserMesh.castShadow = true;
    riserMesh.receiveShadow = true;
    riser.add(riserMesh);
    this.riserGroup = riser;
    this.group.add(riser);

    // 4 chunky jars along the counter front edge + 3 chunky jars elevated on the riser behind them
    const jarSpots = [
      { x: 2.24, y: 1.055, z: -1.04 },
      { x: 2.80, y: 1.055, z: -1.04 },
      { x: 3.36, y: 1.055, z: -1.04 },
      { x: 3.92, y: 1.055, z: -1.04 },
      { x: 2.48, y: 1.375, z: -1.48 },
      { x: 3.08, y: 1.375, z: -1.48 },
      { x: 3.68, y: 1.375, z: -1.48 },
    ];

    const jarBodyGeo = this._trackGeo(new THREE.CylinderGeometry(0.16, 0.175, 0.33, 14));
    const jarRimGeo = this._trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.062, 14));
    const jarKnobGeo = this._trackGeo(new THREE.SphereGeometry(0.05, 8, 8));
    const ringGeo = this._trackGeo(new THREE.TorusGeometry(0.20, 0.024, 6, 18));
    const glassRimMat = this._trackMat(new THREE.MeshStandardMaterial({ color: '#fffdf9', roughness: 0.35 }));
    const picGeo = this._trackGeo(new THREE.PlaneGeometry(0.42, 0.42));

    KITCHEN_INGREDIENTS.forEach((ing, idx) => {
      const spot = jarSpots[idx] || { x: 2.24 + idx * 0.34, y: 1.055, z: -1.04 };
      const jar = new THREE.Group();
      jar.name = `kitchen_jar_${ing.id}`;
      jar.position.set(spot.x, spot.y, spot.z);

      const meta = {
        interactKind: 'kitchen_ingredient',
        action: 'kitchen_add_ingredient',
        ingredientId: ing.id,
      };
      jar.userData = { ...meta, baseY: spot.y, phase: idx * 0.72 };

      const fillMat = this._trackMat(
        new THREE.MeshStandardMaterial({
          color: ing.color,
          roughness: 0.56,
          metalness: 0.04,
          emissive: ing.color,
          emissiveIntensity: 0.12,
        })
      );
      const lidMat = this._trackMat(
        new THREE.MeshStandardMaterial({
          color: ing.accent,
          roughness: 0.45,
          metalness: 0.08,
        })
      );

      const body = new THREE.Mesh(jarBodyGeo, fillMat);
      body.position.y = 0.165;
      body.castShadow = true;
      jar.add(body);

      const rim = new THREE.Mesh(jarRimGeo, lidMat);
      rim.position.y = 0.355;
      jar.add(rim);

      const knob = new THREE.Mesh(jarKnobGeo, glassRimMat);
      knob.position.y = 0.42;
      jar.add(knob);

      const highlightRing = new THREE.Mesh(
        ringGeo,
        this._trackMat(
          new THREE.MeshStandardMaterial({
            color: '#ffe066',
            emissive: '#ff9ec4',
            emissiveIntensity: 0.75,
            roughness: 0.3,
            transparent: true,
            opacity: 0,
          })
        )
      );
      highlightRing.rotation.x = Math.PI / 2;
      highlightRing.position.y = 0.025;
      jar.add(highlightRing);
      jar.userData.highlightRing = highlightRing;
      jar.userData.fillMat = fillMat;

      const picTex = this._trackTex(makeIngredientPictureTexture(THREE, ing));
      if (picTex) {
        const pic = new THREE.Mesh(
          picGeo,
          this._trackMat(new THREE.MeshBasicMaterial({ map: picTex, transparent: true }))
        );
        pic.position.set(0, 0.185, 0.195);
        pic.userData = { isPictureSticker: true, ingredientId: ing.id };
        jar.add(pic);
      }

      const col = makeHitCollider(THREE, 0.52, 0.62, 0.46, this._hitMat, meta, 0.28);
      col.name = `kitchen_jar_collider_${ing.id}`;
      this._trackGeo(col.geometry);
      jar.add(col);

      this.group.add(jar);
      this.ingredientJars.push(jar);
      this.jarColliders.push(col);
      this.jarPopTimers.push(0);
    });
  }

  _buildCakeDomeTray() {
    const THREE = this.THREE;
    const spot = this.anchors.kitchenTreatSpot;
    const tray = new THREE.Group();
    tray.name = 'kitchen_cake_dome_tray';
    tray.position.set(spot.x, spot.y, spot.z);
    const meta = { interactKind: 'kitchen_tea_tray', action: 'kitchen_tea_transfer' };
    tray.userData = { ...meta, baseY: spot.y };

    // Porcelain pedestal serving tray (always visible on the right side of the front island)
    const foot = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.06, 16)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff4f8', roughness: 0.4 }))
    );
    foot.position.y = 0.03;
    tray.add(foot);

    const platter = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.43, 0.38, 0.055, 22)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#d9f2ff', roughness: 0.36, metalness: 0.08 }))
    );
    platter.position.y = 0.08;
    platter.receiveShadow = true;
    tray.add(platter);

    // Soft sky-blue glowing halo ring around tray when a baked treat is ready to bring to Tea Party!
    this.cakeDomeRim = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.46, 0.032, 8, 28)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#8fd5ff',
        emissive: '#6ec4f2',
        emissiveIntensity: 0.9,
        roughness: 0.25,
        transparent: true,
        opacity: 0,
      }))
    );
    this.cakeDomeRim.rotation.x = Math.PI / 2;
    this.cakeDomeRim.position.y = 0.105;
    tray.add(this.cakeDomeRim);

    // Translucent glass cake-dome covering the treat once baked
    const dome = new THREE.Group();
    const glassMesh = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.39, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#e8f9ff',
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.28,
        emissive: '#b8e8ff',
        emissiveIntensity: 0.22,
        depthWrite: false,
      }))
    );
    glassMesh.position.y = 0.10;
    dome.add(glassMesh);
    const handle = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.065, 10, 8)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.28, metalness: 0.45 }))
    );
    handle.position.y = 0.52;
    dome.add(handle);
    dome.visible = false;
    tray.add(dome);
    this.cakeDomeGlass = dome;

    const teaTex = this._trackTex(makeLabelBadgeTexture(THREE, 'Tea!', '#d8f3ff', '#1f4b70', '#6ec4f2'));
    if (teaTex) {
      const teaLbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.64, 0.24)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: teaTex, transparent: true }))
      );
      teaLbl.position.set(0, 0.16, 0.46);
      teaLbl.visible = false;
      tray.add(teaLbl);
      tray.userData.labelMesh = teaLbl;
    }

    // Generous visible=true hit collider over the cake dome / serving tray (only active when readyTreat is baked)
    const col = makeHitCollider(THREE, 0.94, 0.58, 0.78, this._hitMat, meta, 0.26);
    col.name = 'kitchen_cake_dome_collider';
    this._trackGeo(col.geometry);
    tray.add(col);
    this.cakeDomeCollider = col;

    // Sparkle trail dots gently arching left toward the Dining Room archway when readyTreat is present
    const dotGeo = this._trackGeo(new THREE.OctahedronGeometry(0.055, 0));
    for (let i = 0; i < 4; i++) {
      const dot = new THREE.Mesh(
        dotGeo,
        this._trackMat(new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ffe066' : '#8fd5ff',
          transparent: true,
          opacity: 0.9,
        }))
      );
      dot.visible = false;
      dot.userData = { index: i };
      this.group.add(dot);
      this.trailDots.push(dot);
    }

    this.cakeDomeTray = tray;
    this.group.add(tray);
  }

  _buildBuddyTastingPlate() {
    const THREE = this.THREE;
    // Dedicated 3D prop beside Kitchen Buddy so feeding / SWEET_EASTER_EGG_DEX_SET stays separate from character reaction taps!
    const plate = new THREE.Group();
    plate.name = 'kitchen_buddy_plate';
    plate.position.set(this.anchors.kitchenBuddy.x - 0.42, this.anchors.kitchenBuddy.y + 0.02, this.anchors.kitchenBuddy.z + 0.32);
    const meta = { interactKind: 'kitchen_serve_plate', action: 'kitchen_serve_treat' };
    plate.userData = meta;

    const stand = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.31, 0.34, 0.19, 18)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.55 }))
    );
    stand.position.y = 0.095;
    stand.castShadow = true;
    stand.receiveShadow = true;
    plate.add(stand);

    const dish = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.34, 0.28, 0.05, 18)),
      this._trackMat(new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.38 }))
    );
    dish.position.y = 0.21;
    plate.add(dish);

    this.buddyPlateGlow = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.36, 0.03, 8, 22)),
      this._trackMat(new THREE.MeshStandardMaterial({
        color: '#ff96c0',
        emissive: '#ec407a',
        emissiveIntensity: 0.8,
        roughness: 0.3,
        transparent: true,
        opacity: 0.15,
      }))
    );
    this.buddyPlateGlow.rotation.x = Math.PI / 2;
    this.buddyPlateGlow.position.y = 0.22;
    plate.add(this.buddyPlateGlow);

    const feedTex = this._trackTex(makeLabelBadgeTexture(THREE, 'Feed', '#ffe4ef', '#ad325d', '#ff85b3'));
    if (feedTex) {
      const feedLbl = new THREE.Mesh(
        this._trackGeo(new THREE.PlaneGeometry(0.60, 0.23)),
        this._trackMat(new THREE.MeshBasicMaterial({ map: feedTex, transparent: true }))
      );
      feedLbl.position.set(0, 0.24, 0.39);
      plate.add(feedLbl);
    }

    const col = makeHitCollider(THREE, 0.78, 0.68, 0.78, this._hitMat, meta, 0.32);
    col.name = 'kitchen_buddy_plate_collider';
    this._trackGeo(col.geometry);
    plate.add(col);
    this.buddyPlateCollider = col;

    this.buddyPlateGroup = plate;
    this.group.add(plate);
  }

  _syncPropHighlights() {
    const selectedSet = new Set(this.selectedIngredients);
    this.ingredientJars.forEach((jar) => {
      const isSelected = selectedSet.has(jar.userData.ingredientId);
      const ring = jar.userData.highlightRing;
      if (ring) {
        ring.material.opacity = isSelected ? 0.95 : 0.0;
      }
      if (jar.userData.fillMat) {
        jar.userData.fillMat.emissiveIntensity = isSelected ? 0.42 : 0.12;
      }
    });

    const hasTreat = Boolean(this.readyTreat);
    if (this.cakeDomeGlass) this.cakeDomeGlass.visible = hasTreat;
    if (this.cakeDomeTray?.userData?.labelMesh) {
      this.cakeDomeTray.userData.labelMesh.visible = hasTreat;
    }
    this.trailDots.forEach((dot) => {
      dot.visible = hasTreat;
    });
    this._updateBowlLabel();
  }

  _getBowlLabelTexture(key) {
    if (this._bowlLabelCache.has(key)) return this._bowlLabelCache.get(key);
    const isReady = key === 'Mix!';
    const tex = makeLabelBadgeTexture(
      this.THREE,
      key,
      isReady ? '#fff3b8' : '#ffe8f2',
      isReady ? '#8a5700' : '#9c2d5c',
      isReady ? '#ffd966' : '#ff9ec4'
    );
    if (tex) {
      this._bowlLabelCache.set(key, tex);
      this._trackTex(tex);
    }
    return tex;
  }

  _updateBowlLabel() {
    if (!this.bowlLabelMat) return;
    const count = this.selectedIngredients.length;
    const key = count >= MIN_KITCHEN_INGREDIENTS ? 'Mix!' : `${count}/${MIN_KITCHEN_INGREDIENTS}`;
    const tex = this._getBowlLabelTexture(key);
    if (tex && this.bowlLabelMat.map !== tex) {
      this.bowlLabelMat.map = tex;
      this.bowlLabelMat.needsUpdate = true;
    }
  }

  canBake() {
    return this.selectedIngredients.length >= MIN_KITCHEN_INGREDIENTS;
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
    this.princessRoot.userData = { interactKind: 'kitchen_princess', action: 'kitchen_react_princess', princessId };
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
      ph.userData = { interactKind: 'kitchen_buddy', action: 'kitchen_react_buddy', buddyRef, isPlaceholder: true };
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
    this.buddyRoot.userData = { interactKind: 'kitchen_buddy', action: 'kitchen_react_buddy', buddyRef };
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

  tapPrincess() {
    if (this.princessAnimator) {
      this.princessAnimator.triggerWave(1.0);
      this.princessAnimator.triggerBounce(0.45);
    }
    this.sound.playWave();
    this.particles.burst(
      {
        x: this.anchors.kitchenPrincess.x,
        y: this.anchors.kitchenPrincess.y + 1.05,
        z: this.anchors.kitchenPrincess.z + 0.15,
      },
      { count: 10, kind: 'heart', spread: 0.7, lift: 1.6 }
    );
  }

  tapBuddy() {
    if (this.buddyAnimator) {
      this.buddyAnimator.triggerBounce(0.75);
      this.buddyAnimator.triggerDance(1.1);
    }
    this.sound.playLoveHeart();
    this.particles.burst(
      {
        x: this.anchors.kitchenBuddy.x,
        y: this.anchors.kitchenBuddy.y + 0.65,
        z: this.anchors.kitchenBuddy.z + 0.15,
      },
      { count: 10, kind: 'heart', spread: 0.65, lift: 1.6 }
    );
  }

  addIngredient(ingredientId) {
    const idx = KITCHEN_INGREDIENTS.findIndex((i) => i.id === ingredientId);
    const ing = idx >= 0 ? KITCHEN_INGREDIENTS[idx] : null;
    if (!ing) return false;
    if (this.selectedIngredients.length >= MIN_KITCHEN_INGREDIENTS) {
      this.selectedIngredients.shift();
    }
    this.selectedIngredients.push(ingredientId);

    if (idx >= 0) this.jarPopTimers[idx] = 0.42;

    // Launch a flying 3D ingredient token arcing smoothly from the jar into the mixing bowl
    const jar = idx >= 0 ? this.ingredientJars[idx] : null;
    const startX = jar ? jar.position.x : this.anchors.kitchenBowl.x + 0.6;
    const startY = jar ? (jar.userData.baseY || 1.055) + 0.44 : this.anchors.kitchenBowl.y + 0.7;
    const startZ = jar ? jar.position.z : this.anchors.kitchenBowl.z - 0.6;
    const mesh = buildFlyingIngredientMesh(this.THREE, ing);
    mesh.position.set(startX, startY, startZ);
    mesh.userData = { ingredientId: ing.id };
    this.group.add(mesh);
    this.flyingIngredients.push({
      mesh,
      color: ing.color,
      startX,
      startY,
      startZ,
      endX: this.anchors.kitchenBowl.x,
      endY: this.anchors.kitchenBowl.y + 0.24,
      endZ: this.anchors.kitchenBowl.z,
      t: 0,
      dur: 0.56,
    });

    this._syncPropHighlights();
    this.sound.playTap();
    if (this.buddyAnimator) this.buddyAnimator.triggerBounce(0.42);
    this.onStateChange();
    return true;
  }

  _clearFlyingIngredients() {
    while (this.flyingIngredients.length > 0) {
      const f = this.flyingIngredients.pop();
      if (f.mesh?.parent) f.mesh.parent.remove(f.mesh);
      disposeObjectTree(f.mesh);
    }
  }

  _disposeTreatMesh() {
    if (this.treatMesh) {
      if (this.treatMesh.parent) this.treatMesh.parent.remove(this.treatMesh);
      disposeObjectTree(this.treatMesh);
      this.treatMesh = null;
    }
  }

  bakeTreat() {
    if (!this.canBake()) {
      // Gently nudge the bowl and bounce jars until 3 ingredients are added
      this.bowlNudgeTimer = 0.48;
      this.jarPopTimers = this.jarPopTimers.map((t, i) =>
        this.selectedIngredients.includes(KITCHEN_INGREDIENTS[i]?.id) ? t : Math.max(t, 0.24)
      );
      this.sound.playTap();
      this.onStateChange();
      return null;
    }
    this._clearFlyingIngredients();
    const treat = pickTreatFromIngredients(this.selectedIngredients);
    this.readyTreat = treat;
    this.selectedIngredients = [];

    if (this.bowlFillMesh) this.bowlFillMesh.visible = false;
    this._disposeTreatMesh();

    const mesh = build3DTreatMesh(treat.id, this.THREE);
    mesh.position.set(0, 0.1, 0);
    mesh.userData = { interactKind: 'kitchen_tea_tray', action: 'kitchen_tea_transfer', treatId: treat.id };
    mesh.scale.setScalar(0.1);
    this.treatMesh = mesh;
    this.treatRise = 0.72;
    this.cakeDomeTray.add(mesh);

    const save = this.getSave();
    recordRecipeBaked(save, treat.id);
    this.persist();
    this._syncPropHighlights();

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
      this.bowlNudgeTimer = 0.48;
      this.sound.playTap();
      return null;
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
    this._disposeTreatMesh();
    this.readyTreat = null;
    this._syncPropHighlights();
    this.onStateChange();
    return { treat, isSweetEasterEgg };
  }

  transferToTeaParty() {
    if (!this.readyTreat) return null;
    const treat = this.readyTreat;
    const save = this.getSave();
    setPendingTeaTreat(save, treat.id);
    this.persist();

    this._disposeTreatMesh();
    this.readyTreat = null;
    this._syncPropHighlights();
    this.sound.playRoomChime();
    this.onStateChange();
    return treat;
  }

  getInteractiveObjects() {
    // Prioritize front clickable props/colliders before character meshes.
    // Only expose the cake-dome transfer tray when a treat is actually ready so it never blocks jar taps behind it.
    const arr = [
      ...this.jarColliders,
      ...this.ingredientJars,
      this.bowlCollider,
      this.bowlGroup,
      this.buddyPlateCollider,
      this.buddyPlateGroup,
    ].filter(Boolean);
    if (this.readyTreat) {
      if (this.cakeDomeCollider) arr.unshift(this.cakeDomeCollider);
      if (this.cakeDomeTray) arr.push(this.cakeDomeTray);
      if (this.treatMesh) arr.push(this.treatMesh);
    }
    if (this.princessRoot) arr.push(this.princessRoot);
    if (this.buddyRoot) arr.push(this.buddyRoot);
    return arr;
  }

  update(dt, elapsed) {
    if (this.princessAnimator) this.princessAnimator.update(dt, elapsed);
    if (this.buddyAnimator) this.buddyAnimator.update(dt, elapsed);

    // Subtle idle breathing & pop feedback on ingredient jars
    this.ingredientJars.forEach((jar, idx) => {
      const baseY = jar.userData.baseY || 1.055;
      if (this.jarPopTimers[idx] > 0) {
        this.jarPopTimers[idx] = Math.max(0, this.jarPopTimers[idx] - dt);
        const p = 1 - this.jarPopTimers[idx] / 0.42;
        const pop = Math.sin(p * Math.PI);
        jar.position.y = baseY + pop * 0.14;
        jar.scale.setScalar(1 + pop * 0.18);
      } else {
        jar.position.y = baseY + Math.sin(elapsed * 2.1 + jar.userData.phase) * 0.012;
        jar.scale.setScalar(1);
      }
    });

    // Animate flying ingredients arcing from jars into the mixing bowl
    for (let i = this.flyingIngredients.length - 1; i >= 0; i--) {
      const f = this.flyingIngredients[i];
      f.t = Math.min(f.dur, f.t + dt);
      const u = f.t / f.dur;
      const x = f.startX + (f.endX - f.startX) * u;
      const z = f.startZ + (f.endZ - f.startZ) * u;
      const y = f.startY + (f.endY - f.startY) * u + Math.sin(u * Math.PI) * 0.95;
      f.mesh.position.set(x, y, z);
      f.mesh.rotation.y += dt * 7.5;
      f.mesh.rotation.x += dt * 4.5;
      const sc = u > 0.82 ? 1 - (u - 0.82) * 3.0 : 1 + Math.sin(u * Math.PI) * 0.25;
      f.mesh.scale.setScalar(Math.max(0.2, sc));
      if (u >= 1) {
        if (f.mesh.parent) f.mesh.parent.remove(f.mesh);
        disposeObjectTree(f.mesh);
        this.flyingIngredients.splice(i, 1);
        if (this.bowlFillMesh) {
          this.bowlFillMesh.visible = true;
          this.bowlFillMesh.material.color.set(f.color);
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
      }
    }

    // Mixing bowl gentle glow/wiggle when 3 ingredients are ready to bake!
    const readyToMix = this.canBake();
    const hasSome = this.selectedIngredients.length > 0;
    if (this.bowlNudgeTimer > 0 && this.bowlGroup) {
      this.bowlNudgeTimer = Math.max(0, this.bowlNudgeTimer - dt);
      this.bowlGroup.rotation.z = Math.sin(this.bowlNudgeTimer * 36) * 0.14;
      this.bowlGroup.scale.setScalar(1 + Math.sin(this.bowlNudgeTimer * 28) * 0.05);
      if (this.bowlNudgeTimer === 0) {
        this.bowlGroup.rotation.z = 0;
        this.bowlGroup.scale.setScalar(1);
      }
    } else if (this.bowlSwirlTimer > 0 && this.bowlGroup) {
      this.bowlSwirlTimer = Math.max(0, this.bowlSwirlTimer - dt);
      this.bowlGroup.scale.setScalar(1 + Math.sin(this.bowlSwirlTimer * 24) * 0.09);
      this.bowlGroup.rotation.z = Math.sin(this.bowlSwirlTimer * 26) * 0.08;
      if (this.bowlSwirlTimer === 0) {
        this.bowlGroup.scale.setScalar(1);
        this.bowlGroup.rotation.z = 0;
      }
    } else if (this.bowlGroup && readyToMix) {
      this.bowlGroup.rotation.z = Math.sin(elapsed * 4.6) * 0.06;
      this.bowlGroup.scale.setScalar(1 + Math.sin(elapsed * 4.2) * 0.042);
    } else if (this.bowlGroup) {
      this.bowlGroup.rotation.z = 0;
      this.bowlGroup.scale.setScalar(1);
    }
    if (this.bowlGlowRing) {
      this.bowlGlowRing.material.opacity = readyToMix
        ? 0.58 + Math.sin(elapsed * 5.2) * 0.34
        : hasSome
          ? 0.18
          : 0.0;
    }

    // Glowing, bobbing cake-dome tray + sparkle trail toward dining archway when treat is baked
    const hasTreat = Boolean(this.readyTreat);
    if (this.cakeDomeTray) {
      const baseY = this.cakeDomeTray.userData.baseY || this.anchors.kitchenTreatSpot.y;
      if (hasTreat) {
        this.cakeDomeTray.position.y = baseY + 0.04 + Math.sin(elapsed * 3.0) * 0.032;
        this.cakeDomeTray.rotation.y = Math.sin(elapsed * 1.4) * 0.14;
      } else {
        this.cakeDomeTray.position.y = baseY;
        this.cakeDomeTray.rotation.y = 0;
      }
    }
    if (this.cakeDomeRim) {
      this.cakeDomeRim.material.opacity = hasTreat ? 0.65 + Math.sin(elapsed * 4.8) * 0.3 : 0.14;
    }
    if (this.buddyPlateGlow) {
      this.buddyPlateGlow.material.opacity = hasTreat ? 0.62 + Math.sin(elapsed * 4.5 + 1.0) * 0.3 : 0.16;
    }

    if (hasTreat) {
      const startX = this.anchors.kitchenTreatSpot.x - 0.35;
      const startY = this.anchors.kitchenTreatSpot.y + 0.42;
      const startZ = this.anchors.kitchenTreatSpot.z;
      this.trailDots.forEach((dot, i) => {
        const u = ((elapsed * 0.85 + i * 0.25) % 1);
        dot.position.set(
          startX - u * 2.15,
          startY + Math.sin(u * Math.PI) * 0.48,
          startZ - u * 0.2
        );
        dot.rotation.y = elapsed * 3.0 + i;
        dot.scale.setScalar(0.55 + Math.sin(u * Math.PI) * 0.75);
      });
    }

    if (this.treatMesh) {
      if (this.treatRise > 0) {
        this.treatRise = Math.max(0, this.treatRise - dt);
        const p = 1 - this.treatRise / 0.72;
        const bounce = 1 + Math.sin(p * Math.PI) * 0.25;
        this.treatMesh.scale.setScalar(Math.min(1.0, p * 1.1) * (p > 0.7 ? 1 : bounce));
        this.treatMesh.position.y = 0.1 + Math.sin(p * Math.PI) * 0.2;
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
    this._clearFlyingIngredients();
    this._disposeTreatMesh();
    this._bowlLabelCache.clear();
    this._sharedGeos.forEach((g) => g.dispose());
    this._sharedMats.forEach((m) => m.dispose());
    this._sharedTextures.forEach((t) => t.dispose());
    this._sharedGeos = [];
    this._sharedMats = [];
    this._sharedTextures = [];
    this.scene.remove(this.group);
  }
}

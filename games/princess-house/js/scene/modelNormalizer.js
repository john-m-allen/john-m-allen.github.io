/* CORS-safe GLTFLoader + DRACOLoader + CacheStorage normalizer & handcrafted pastel fallbacks. */
import {
  DRESS_ACCENTS,
  getCharacterByRef,
  getCharacterModelUrl,
  getCharacterKey,
  isBlockedAssetPath,
  FLOATING_POKEMON_DEX_SET,
  SCALE_CLASSES,
} from '../core/assetManifest.js';

const MODEL_CACHE_NAME = 'princess-house-models-v1';

export const DRESS_INCLUDE_RE = /dress|gown|skirt|bodice|robe|tunic|outfit|cloth|fabric|petal|apron|bod/i;
export const DRESS_EXCLUDE_RE =
  /skin|face|head|eye|lash|brow|lip|mouth|tooth|teeth|hair|bang|braid|crown|tiara|metal|gold|silver|gem|jewel|shoe|boot|heel|wing|glov|amulet/i;

/* Pure material-name classifier: false = strictly excluded, true = explicitly dress, null = fallback needed. */
export function isDressMaterialName(name = '') {
  const s = String(name || '');
  if (!s) return null;
  if (DRESS_EXCLUDE_RE.test(s)) return false;
  if (DRESS_INCLUDE_RE.test(s)) return true;
  return null;
}

/* Pure inverse-scale compensation so GLBs with 0.01/100 armature scales get exact life-sized accessories. */
export function computeAccessoryInverseScale(desiredWorldSize, boneWorldScale = 1) {
  const want = Math.max(0.001, Number(desiredWorldSize) || 1);
  let sx = 1;
  let sy = 1;
  let sz = 1;
  if (typeof boneWorldScale === 'number') {
    sx = sy = sz = Math.max(1e-5, Math.abs(boneWorldScale) || 1);
  } else if (boneWorldScale && typeof boneWorldScale === 'object') {
    sx = Math.max(1e-5, Math.abs(boneWorldScale.x) || 1);
    sy = Math.max(1e-5, Math.abs(boneWorldScale.y) || 1);
    sz = Math.max(1e-5, Math.abs(boneWorldScale.z) || 1);
  }
  const avg = (sx + sy + sz) / 3;
  return {
    scalar: want / avg,
    x: want / sx,
    y: want / sy,
    z: want / sz,
  };
}

/* Find canonical rig attachment bone ('head' | 'chest' | 'hand') on any GLB skeleton. */
export function findAttachmentBone(root, targetType) {
  if (!root || typeof root.traverse !== 'function') return null;
  const candidates = [];
  root.traverse((node) => {
    if (!node || !node.isBone || !node.name) return;
    candidates.push(node);
  });
  if (candidates.length === 0) return null;

  if (targetType === 'head') {
    const valid = candidates.filter(
      (b) =>
        /head/i.test(b.name) &&
        !/hair|face|eye|jaw|neck|lid|brow|lip|tooth|tongue|ear|end|nub|top/i.test(b.name)
    );
    return (
      valid.find((b) => /head1_head|bip001_head|mixamorig.*head$/i.test(b.name)) ||
      valid[0] ||
      candidates.find((b) => /^face2?_\d+$/i.test(b.name)) ||
      null
    );
  }

  if (targetType === 'chest') {
    const order = [
      /upperchest/i,
      /spine2/i,
      /hiresspine3|loresspine3|spine3/i,
      /chest/i,
      /spine1/i,
      /torso/i,
      /spine/i,
    ];
    for (const re of order) {
      const hit = candidates.find((b) => re.test(b.name) && !/twist|end|nub|collar|clavic/i.test(b.name));
      if (hit) return hit;
    }
    return null;
  }

  if (targetType === 'hand') {
    const skipHand = /thumb|index|middle|ring|pinky|finger|twist|end|nub|tip|toe/i;
    const rightHit = candidates.find(
      (b) =>
        /righthand|hand_r|hand\.r|r_hand|mixamorigrighthand|rightarm.*(?:lo|hi)reshand|right.*hand/i.test(
          b.name
        ) && !skipHand.test(b.name)
    );
    if (rightHit) return rightHit;
    const leftHit = candidates.find(
      (b) =>
        /lefthand|hand_l|hand\.l|l_hand|mixamoriglefthand|leftarm.*(?:lo|hi)reshand|left.*hand/i.test(
          b.name
        ) && !skipHand.test(b.name)
    );
    return leftHit || null;
  }

  return null;
}

/* Safely dispose geometries and materials owned by dynamically created accessory/placeholder trees. */
export function disposeObjectTree(obj, { disposeTextures = false } = {}) {
  if (!obj || typeof obj.traverse !== 'function') return;
  const seenGeo = new Set();
  const seenMat = new Set();
  obj.traverse((child) => {
    if (child.geometry && !seenGeo.has(child.geometry)) {
      seenGeo.add(child.geometry);
      if (typeof child.geometry.dispose === 'function') child.geometry.dispose();
    }
    const mats = child.material
      ? Array.isArray(child.material)
        ? child.material
        : [child.material]
      : [];
    mats.forEach((m) => {
      if (!m || seenMat.has(m)) return;
      seenMat.add(m);
      if (disposeTextures) {
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => {
          if (m[k] && typeof m[k].dispose === 'function') m[k].dispose();
        });
      }
      if (typeof m.dispose === 'function') m.dispose();
    });
  });
}

export function buildFallbackCreature(charData, THREE, { isLoadingBunny = false } = {}) {
  const group = new THREE.Group();
  group.name = `fallback_${charData?.id || 'friend'}`;

  const bodyColor = isLoadingBunny ? '#f4dce6' : charData?.dressColor || charData?.color || '#ffb8d5';
  const accentColor = isLoadingBunny ? '#e7b8cf' : charData?.accent || '#ffe082';
  const hairColor = charData?.hairColor || '#f5d061';
  const isPrincess = charData?.kind === 'princess' || charData?.category === 'princess';
  const isBunny = isLoadingBunny || charData?.id === 'bunny';
  const isKitten = charData?.id === 'kitten';
  const isPuppy = charData?.id === 'puppy';
  const targetH = charData?.targetHeight || (isPrincess ? 1.55 : SCALE_CLASSES[charData?.scaleClass] || 0.52);

  const matBody = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.78, metalness: 0.04 });
  const matAccent = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.72, metalness: 0.06 });
  const matSkin = new THREE.MeshStandardMaterial({
    color: isPrincess ? '#ffe3d2' : bodyColor,
    roughness: 0.76,
    metalness: 0.02,
  });
  const matEye = new THREE.MeshStandardMaterial({ color: '#3b242c', roughness: 0.4, metalness: 0.05 });
  const matBlush = new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.85, metalness: 0.0 });
  const matGold = new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.35, metalness: 0.38 });

  if (isPrincess) {
    // Graceful multi-part dress silhouette using LatheGeometry
    const pts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.46, 0.02),
      new THREE.Vector2(0.4, 0.25),
      new THREE.Vector2(0.24, 0.58),
      new THREE.Vector2(0.14, 0.88),
      new THREE.Vector2(0.16, 1.05),
      new THREE.Vector2(0.09, 1.16),
    ];
    const dressGeo = new THREE.LatheGeometry(pts, 20);
    const dress = new THREE.Mesh(dressGeo, matBody);
    dress.name = 'princess_dress';
    dress.castShadow = true;
    dress.receiveShadow = true;
    group.add(dress);

    // Sash / bow
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 20), matAccent);
    sash.name = 'dress_sash';
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.84;
    group.add(sash);

    // Shoulders & head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), matSkin);
    head.name = 'princess_head_skin';
    head.position.y = 1.32;
    head.castShadow = true;
    group.add(head);

    // Hair cap + flowing back
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72, metalness: 0.04 });
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.name = 'princess_hair_cap';
    hairCap.position.set(0, 1.34, -0.02);
    group.add(hairCap);
    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 14), hairMat);
    hairBack.name = 'princess_hair_back';
    hairBack.position.set(0, 1.18, -0.09);
    group.add(hairBack);

    // Small golden crown
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.11, 5), matGold);
    crown.name = 'princess_default_crown';
    crown.position.set(0, 1.56, 0.03);
    group.add(crown);

    // Sweet button eyes + blush
    const eyeGeo = new THREE.SphereGeometry(0.026, 10, 10);
    [-0.072, 0.072].forEach((x) => {
      const eye = new THREE.Mesh(eyeGeo, matEye);
      eye.name = 'princess_eye';
      eye.position.set(x, 1.33, 0.188);
      group.add(eye);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), matBlush);
      blush.name = 'princess_face_blush';
      blush.scale.set(1.2, 0.65, 0.4);
      blush.position.set(x * 1.6, 1.27, 0.175);
      group.add(blush);
    });

    // Little arms
    const armGeo = new THREE.CapsuleGeometry(0.042, 0.22, 6, 10);
    [-0.22, 0.22].forEach((x, idx) => {
      const arm = new THREE.Mesh(armGeo, matSkin);
      arm.name = idx === 0 ? 'left_arm_skin' : 'right_arm_skin';
      arm.position.set(x, 0.94, 0.03);
      arm.rotation.z = idx === 0 ? 0.38 : -0.38;
      group.add(arm);
    });
  } else {
    // Cozy rounded buddy creature (puppy / kitten / bunny / cute Pokemon)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), matBody);
    body.scale.set(1.0, 0.96, 1.06);
    body.position.y = 0.24;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), matAccent);
    belly.position.set(0, 0.22, 0.12);
    belly.scale.set(0.95, 0.9, 0.55);
    group.add(belly);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 16), matBody);
    head.position.set(0, 0.47, 0.06);
    head.castShadow = true;
    group.add(head);

    // Ears by species
    [-0.12, 0.12].forEach((x, idx) => {
      let ear;
      if (isBunny) {
        ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.24, 6, 10), matBody);
        ear.position.set(x * 0.9, 0.72, 0.02);
        ear.rotation.z = idx === 0 ? 0.18 : -0.18;
      } else if (isKitten) {
        ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 6), matBody);
        ear.position.set(x * 1.15, 0.66, 0.04);
        ear.rotation.z = idx === 0 ? 0.25 : -0.25;
      } else if (isPuppy) {
        ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.13, 6, 8), matAccent);
        ear.position.set(x * 1.55, 0.46, 0.06);
        ear.rotation.z = idx === 0 ? 0.35 : -0.35;
      } else {
        ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.12, 6, 8), matBody);
        ear.position.set(x * 1.1, 0.65, 0.04);
        ear.rotation.z = idx === 0 ? 0.32 : -0.32;
      }
      ear.name = idx === 0 ? 'left_ear' : 'right_ear';
      ear.castShadow = true;
      group.add(ear);
    });

    // Eyes, cheeks, nose
    [-0.075, 0.075].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), matEye);
      eye.position.set(x, 0.48, 0.235);
      group.add(eye);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), matBlush);
      blush.scale.set(1.2, 0.7, 0.4);
      blush.position.set(x * 1.5, 0.42, 0.215);
      group.add(blush);
    });

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), isBunny || isKitten ? matBlush : matEye);
    nose.position.set(0, 0.44, 0.255);
    group.add(nose);

    // Paws & tail
    [-0.11, 0.11].forEach((x) => {
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), matBody);
      paw.scale.set(1, 0.65, 1.3);
      paw.position.set(x, 0.042, 0.11);
      group.add(paw);
    });

    const tail = new THREE.Mesh(new THREE.SphereGeometry(isBunny ? 0.08 : 0.06, 10, 10), isBunny ? matAccent : matBody);
    tail.name = 'tail_puff';
    tail.position.set(0, 0.18, -0.24);
    group.add(tail);

    if (isBunny) {
      // Cute pastel apron collar for Mrs. Brown Bunny
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 8, 18), matAccent);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.35, 0.04);
      group.add(collar);
    }
  }

  // Normalize height to targetH and ground cleanly at y = 0
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y > 0.01) {
    const s = targetH / size.y;
    group.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(group);
    group.position.y -= box2.min.y;
  }

  return group;
}

/* Measure life-sized head, shoulder, torso, and hand landmarks in normalized actorMeta.group space. */
export function measurePrincessLandmarks(actorMeta, THREE) {
  if (actorMeta?.landmarks) return actorMeta.landmarks;
  const holder = actorMeta?.group;
  const H = Math.max(0.4, Number(actorMeta?.measuredHeight) || 1.55);

  const fallback = {
    height: H,
    headWidth: H * 0.18,
    headDepth: H * 0.18,
    headRadius: H * 0.09,
    headCenterZ: 0,
    headTopY: H,
    headCenterY: H * 0.89,
    shoulderWidth: H * 0.28,
    chestY: H * 0.69,
    chestBackZ: -H * 0.08,
    handPos: { x: H * 0.2, y: H * 0.48, z: H * 0.08 },
  };
  if (!holder || !THREE) return fallback;

  holder.updateMatrixWorld(true);
  const invHolder = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  const tempV = new THREE.Vector3();

  let hMinX = Infinity, hMaxX = -Infinity, hMinZ = Infinity, hMaxZ = -Infinity, hMaxY = -Infinity;
  let headPts = 0;
  let sMinX = Infinity, sMaxX = -Infinity, cMinZ = Infinity;
  let chestPts = 0;
  let bestHandX = -Infinity;
  let handSum = { x: 0, y: 0, z: 0, n: 0 };

  holder.traverse((child) => {
    if (!child.isMesh || !child.geometry?.attributes?.position) return;
    if (child.userData?.isAccessoryPart) return;
    const pos = child.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 700));
    const canBone = Boolean(
      child.isSkinnedMesh && child.skeleton && typeof child.applyBoneTransform === 'function'
    );
    const localToHolder = new THREE.Matrix4().multiplyMatrices(invHolder, child.matrixWorld);
    for (let i = 0; i < pos.count; i += step) {
      tempV.fromBufferAttribute(pos, i);
      if (canBone) {
        try {
          child.applyBoneTransform(i, tempV);
        } catch (_e) {
          // keep rest vertex
        }
      }
      tempV.applyMatrix4(localToHolder);
      if (!Number.isFinite(tempV.y)) continue;
      const yn = tempV.y / H;

      if (yn >= 0.8 && yn <= 1.02) {
        if (Math.abs(tempV.x) < H * 0.24 && Math.abs(tempV.z) < H * 0.24) {
          hMinX = Math.min(hMinX, tempV.x);
          hMaxX = Math.max(hMaxX, tempV.x);
          hMinZ = Math.min(hMinZ, tempV.z);
          hMaxZ = Math.max(hMaxZ, tempV.z);
          hMaxY = Math.max(hMaxY, tempV.y);
          headPts += 1;
        }
      }
      if (yn >= 0.56 && yn <= 0.76) {
        if (Math.abs(tempV.x) < H * 0.28) {
          sMinX = Math.min(sMinX, tempV.x);
          sMaxX = Math.max(sMaxX, tempV.x);
        }
        if (Math.abs(tempV.x) < H * 0.14 && tempV.z > -H * 0.22 && tempV.z < H * 0.22) {
          cMinZ = Math.min(cMinZ, tempV.z);
          chestPts += 1;
        }
      }
      if (yn >= 0.36 && yn <= 0.82 && tempV.x > H * 0.12) {
        if (tempV.x > bestHandX - H * 0.035) {
          if (tempV.x > bestHandX + H * 0.035) {
            bestHandX = tempV.x;
            handSum = { x: tempV.x, y: tempV.y, z: tempV.z, n: 1 };
          } else {
            bestHandX = Math.max(bestHandX, tempV.x);
            handSum.x += tempV.x;
            handSum.y += tempV.y;
            handSum.z += tempV.z;
            handSum.n += 1;
          }
        }
      }
    }
  });

  const headWidth = headPts > 8
    ? Math.max(H * 0.13, Math.min(H * 0.21, hMaxX - hMinX))
    : fallback.headWidth;
  const headDepth = headPts > 8
    ? Math.max(H * 0.12, Math.min(H * 0.2, hMaxZ - hMinZ))
    : fallback.headDepth;
  const headTopY = headPts > 8 && Number.isFinite(hMaxY) ? hMaxY : H;
  const headCenterZ = headPts > 8 ? (hMinZ + hMaxZ) * 0.5 : 0;
  const shoulderWidth = Number.isFinite(sMaxX - sMinX)
    ? Math.max(H * 0.22, Math.min(H * 0.36, sMaxX - sMinX))
    : fallback.shoulderWidth;
  const chestBackZ = chestPts > 4 && Number.isFinite(cMinZ)
    ? Math.max(-H * 0.14, Math.min(-H * 0.04, cMinZ))
    : fallback.chestBackZ;
  const handPos = handSum.n > 0
    ? { x: handSum.x / handSum.n, y: handSum.y / handSum.n, z: handSum.z / handSum.n + H * 0.015 }
    : fallback.handPos;

  const landmarks = {
    height: H,
    headWidth,
    headDepth,
    headRadius: Math.min(headWidth, headDepth) * 0.5,
    headCenterZ,
    headTopY,
    headCenterY: headTopY - H * 0.09,
    shoulderWidth,
    chestY: H * 0.68,
    chestBackZ,
    handPos,
  };
  actorMeta.landmarks = landmarks;
  return landmarks;
}

function createStarShape(THREE, outerR, innerR, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = -Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createFairyWingShape(THREE, width, height, upper = true) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  if (upper) {
    s.bezierCurveTo(width * 0.35, height * 0.55, width * 0.95, height * 0.85, width * 1.0, height * 0.48);
    s.bezierCurveTo(width * 1.05, height * 0.12, width * 0.55, -height * 0.05, 0, 0);
  } else {
    s.bezierCurveTo(width * 0.45, -height * 0.05, width * 0.78, -height * 0.38, width * 0.52, -height * 0.68);
    s.bezierCurveTo(width * 0.25, -height * 0.85, width * 0.08, -height * 0.45, 0, 0);
  }
  return s;
}

/* Sculpted life-sized accessories sized in normalized actor units (1.0 = 1m). */
export function buildAccessoryMesh(accessoryId, THREE, landmarks = null) {
  const g = new THREE.Group();
  g.name = `accessory_${accessoryId}`;
  const H = landmarks?.height || 1.56;
  const headW = landmarks?.headWidth || H * 0.18;
  const headR = landmarks?.headRadius || H * 0.09;
  const shoulderW = landmarks?.shoulderWidth || H * 0.28;

  if (accessoryId === 'tiara') {
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.28, metalness: 0.58 });
    const pearl = new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.25, metalness: 0.12 });
    const gem = new THREE.MeshStandardMaterial({
      color: '#ff6ba0',
      roughness: 0.2,
      metalness: 0.15,
      emissive: '#ff80ab',
      emissiveIntensity: 0.28,
    });
    const bandR = headW * 0.36;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(bandR, bandR * 0.072, 8, 28, Math.PI * 1.05),
      gold
    );
    band.rotation.x = Math.PI / 2;
    band.rotation.z = -Math.PI * 0.025;
    band.rotation.y = 0;
    g.add(band);

    const spikes = [
      { a: Math.PI * 0.5, h: bandR * 0.62, r: bandR * 0.12 },
      { a: Math.PI * 0.34, h: bandR * 0.42, r: bandR * 0.09 },
      { a: Math.PI * 0.66, h: bandR * 0.42, r: bandR * 0.09 },
      { a: Math.PI * 0.2, h: bandR * 0.26, r: bandR * 0.07 },
      { a: Math.PI * 0.8, h: bandR * 0.26, r: bandR * 0.07 },
    ];
    spikes.forEach((sp, idx) => {
      const px = Math.cos(sp.a) * bandR;
      const pz = Math.sin(sp.a) * bandR;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(sp.r, sp.h, 6), gold);
      spike.position.set(px, sp.h * 0.5, pz);
      spike.rotation.z = -(px / bandR) * 0.22;
      g.add(spike);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(sp.r * 0.48, 8, 8), pearl);
      tip.position.set(px * 1.02, sp.h * 0.98, pz);
      g.add(tip);
      if (idx === 0) {
        const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(sp.r * 1.05, 0), gem);
        jewel.position.set(px, sp.h * 0.45, pz + sp.r * 0.55);
        g.add(jewel);
      }
    });
    g.rotation.x = -0.14;
  } else if (accessoryId === 'bow') {
    const pink = new THREE.MeshStandardMaterial({ color: '#ff7fb2', roughness: 0.52, metalness: 0.04 });
    const innerPink = new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.48, metalness: 0.04 });
    const trim = new THREE.MeshStandardMaterial({ color: '#ffd1e5', roughness: 0.48, metalness: 0.06 });
    const w = headW * 0.52;

    const lobeShape = new THREE.Shape();
    lobeShape.moveTo(0, 0);
    lobeShape.bezierCurveTo(w * 0.16, w * 0.24, w * 0.48, w * 0.30, w * 0.50, w * 0.04);
    lobeShape.bezierCurveTo(w * 0.50, -w * 0.18, w * 0.20, -w * 0.24, 0, -w * 0.02);
    const lobeGeo = new THREE.ExtrudeGeometry(lobeShape, {
      depth: w * 0.11,
      bevelEnabled: true,
      bevelSize: w * 0.032,
      bevelThickness: w * 0.038,
      bevelSegments: 3,
      curveSegments: 14,
    });
    lobeGeo.translate(0, 0, -w * 0.055);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(-w * 0.05, 0);
    tailShape.lineTo(w * 0.06, 0);
    tailShape.lineTo(w * 0.14, -w * 0.34);
    tailShape.lineTo(w * 0.02, -w * 0.26);
    tailShape.lineTo(-w * 0.08, -w * 0.36);
    tailShape.closePath();
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
      depth: w * 0.035,
      bevelEnabled: true,
      bevelSize: w * 0.012,
      bevelThickness: w * 0.012,
      bevelSegments: 2,
    });

    [-1, 1].forEach((dir) => {
      const lobe = new THREE.Mesh(lobeGeo, pink);
      lobe.scale.x = dir;
      lobe.position.set(dir * w * 0.03, 0, 0);
      lobe.rotation.y = dir * -0.22;
      lobe.rotation.z = dir * 0.08;
      g.add(lobe);

      // Soft satin fold puff on front of each lobe
      const puff = new THREE.Mesh(new THREE.SphereGeometry(w * 0.105, 10, 8), innerPink);
      puff.scale.set(1.45, 0.72, 0.55);
      puff.position.set(dir * w * 0.24, w * 0.02, w * 0.085);
      puff.rotation.z = dir * 0.12;
      g.add(puff);

      // Draping notched satin tail tucked beneath
      const tail = new THREE.Mesh(tailGeo, pink);
      tail.position.set(dir * w * 0.06, -w * 0.06, -w * 0.02);
      tail.rotation.z = dir * 0.36;
      tail.rotation.x = 0.12;
      g.add(tail);
    });

    // Cute rounded center ribbon knot
    const knot = new THREE.Mesh(new THREE.SphereGeometry(w * 0.125, 12, 10), trim);
    knot.scale.set(0.95, 1.05, 0.92);
    knot.position.set(0, 0, w * 0.03);
    g.add(knot);
  } else if (accessoryId === 'fairy_wings') {
    const span = shoulderW * 1.48; // ~1.3–1.6x shoulder width total
    const wingW = span * 0.48;
    const wingH = span * 0.56;
    const wingMatL = new THREE.MeshStandardMaterial({
      color: '#c4f3ff',
      roughness: 0.26,
      metalness: 0.14,
      transparent: true,
      opacity: 0.78,
      emissive: '#9be4ff',
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    const wingMatR = wingMatL.clone();
    wingMatR.color.set('#f9d4ff');
    wingMatR.emissive.set('#f0b6ff');
    const veinMat = new THREE.MeshStandardMaterial({
      color: '#fff8fe',
      roughness: 0.3,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82,
    });

    const upGeo = new THREE.ShapeGeometry(createFairyWingShape(THREE, wingW, wingH, true), 16);
    const lowGeo = new THREE.ShapeGeometry(createFairyWingShape(THREE, wingW * 0.82, wingH * 0.82, false), 14);

    [-1, 1].forEach((dir) => {
      const pivot = new THREE.Group();
      pivot.name = dir < 0 ? 'acc_wing_left' : 'acc_wing_right';
      const mat = dir < 0 ? wingMatL : wingMatR;
      const top = new THREE.Mesh(upGeo, mat);
      top.position.set(dir * wingW * 0.04, 0, 0);
      top.scale.x = dir;
      pivot.add(top);

      const low = new THREE.Mesh(lowGeo, mat);
      low.position.set(dir * wingW * 0.03, -wingH * 0.03, -0.008);
      low.scale.x = dir;
      pivot.add(low);

      // Subtle glowing filigree center vein
      const vein = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, wingW * 0.68, 6), veinMat);
      vein.rotation.z = dir * -1.08;
      vein.position.set(dir * wingW * 0.28, wingH * 0.19, 0.004);
      pivot.add(vein);

      pivot.rotation.y = dir * -0.46;
      g.add(pivot);
    });
  } else if (accessoryId === 'flower_crown') {
    const stemMat = new THREE.MeshStandardMaterial({ color: '#70c982', roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#8ad892', roughness: 0.78 });
    const r = Math.min(headR * 1.05, H * 0.125); // snug ~1.05x head radius
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.095, 8, 28), stemMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    const flowerColors = ['#ff8fb8', '#ffe066', '#d7b5f7', '#9ce0ff', '#ffab91', '#ffb8d5'];
    const centerMat = new THREE.MeshStandardMaterial({ color: '#ffe57f', roughness: 0.55 });
    const count = 9;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const fx = Math.cos(a) * r;
      const fz = Math.sin(a) * r;
      const flGroup = new THREE.Group();
      flGroup.position.set(fx, r * 0.06, fz);
      flGroup.lookAt(fx * 2, r * 0.22, fz * 2);

      const petMat = new THREE.MeshStandardMaterial({
        color: flowerColors[i % flowerColors.length],
        roughness: 0.68,
      });
      const petR = r * (i % 2 === 0 ? 0.18 : 0.15);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(petR, 7, 6), petMat);
        pet.scale.set(1.1, 1.0, 0.45);
        pet.position.set(Math.cos(pa) * petR * 0.85, Math.sin(pa) * petR * 0.85, 0);
        flGroup.add(pet);
      }
      const mid = new THREE.Mesh(new THREE.SphereGeometry(petR * 0.65, 7, 6), centerMat);
      mid.position.z = petR * 0.22;
      flGroup.add(mid);
      g.add(flGroup);

      const leaf = new THREE.Mesh(new THREE.SphereGeometry(r * 0.14, 6, 5), leafMat);
      leaf.scale.set(1.5, 0.3, 0.7);
      const la = a + Math.PI / count;
      leaf.position.set(Math.cos(la) * r * 1.04, 0, Math.sin(la) * r * 1.04);
      leaf.rotation.y = -la;
      g.add(leaf);
    }
    g.rotation.x = -0.14;
  } else if (accessoryId === 'sparkly_wand') {
    const len = H * 0.45; // life-sized ~0.42–0.50x character height
    const shaftMat = new THREE.MeshStandardMaterial({ color: '#fff5fa', roughness: 0.38, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ffd966',
      roughness: 0.26,
      metalness: 0.56,
      emissive: '#ffcf40',
      emissiveIntensity: 0.28,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: '#ff96c5',
      roughness: 0.2,
      metalness: 0.18,
      emissive: '#ff80b5',
      emissiveIntensity: 0.35,
    });

    const gripCap = new THREE.Mesh(new THREE.SphereGeometry(len * 0.04, 10, 8), goldMat);
    gripCap.position.y = -len * 0.14;
    g.add(gripCap);

    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(len * 0.018, len * 0.024, len * 0.96, 10),
      shaftMat
    );
    stick.position.y = len * 0.34;
    g.add(stick);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(len * 0.036, len * 0.011, 8, 16), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = len * 0.78;
    g.add(collar);

    const starShape = createStarShape(THREE, len * 0.13, len * 0.056, 5);
    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: len * 0.028,
      bevelEnabled: true,
      bevelSize: len * 0.008,
      bevelThickness: len * 0.008,
      bevelSegments: 2,
    });
    starGeo.center();
    const star = new THREE.Mesh(starGeo, goldMat);
    star.position.y = len * 0.88;
    g.add(star);

    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(len * 0.042, 0), gemMat);
    jewel.position.set(0, len * 0.88, len * 0.022);
    g.add(jewel);
  }

  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.isAccessoryPart = true;
      obj.castShadow = false;
    }
  });
  return g;
}

/* Inject height-masked luminance-preserving dress tint shader into any cloned map-bearing material. */
function installDressTintShader(mat, heightRow, fullMesh, THREE) {
  const isTintableMat =
    mat &&
    (mat.isMeshStandardMaterial ||
      mat.isMeshBasicMaterial ||
      mat.isMeshPhongMaterial ||
      mat.isMeshLambertMaterial);
  if (!isTintableMat || mat.userData.phShaderInstalled) return;
  const uniforms = {
    uPHDressColor: { value: new THREE.Color('#ffffff') },
    uPHDressStrength: { value: 0.0 },
    uPHHeightRow: { value: heightRow ? heightRow.clone() : new THREE.Vector4(0, 1, 0, 0) },
    uPHFullMesh: { value: fullMesh ? 1.0 : 0.0 },
    uPHBandMin: { value: 0.05 },
    uPHBandMax: { value: 0.78 },
  };
  mat.userData.phDressUniforms = uniforms;
  mat.userData.phShaderInstalled = true;
  const matTypeKey = mat.type || 'mat';
  mat.customProgramCacheKey = () => `ph-dress-tint-v2-${matTypeKey}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPHDressColor = uniforms.uPHDressColor;
    shader.uniforms.uPHDressStrength = uniforms.uPHDressStrength;
    shader.uniforms.uPHHeightRow = uniforms.uPHHeightRow;
    shader.uniforms.uPHFullMesh = uniforms.uPHFullMesh;
    shader.uniforms.uPHBandMin = uniforms.uPHBandMin;
    shader.uniforms.uPHBandMax = uniforms.uPHBandMax;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec4 uPHHeightRow;
      varying float vPHHeightNorm;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vPHHeightNorm = dot(vec4(transformed, 1.0), uPHHeightRow);`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uPHDressColor;
      uniform float uPHDressStrength;
      uniform float uPHFullMesh;
      uniform float uPHBandMin;
      uniform float uPHBandMax;
      varying float vPHHeightNorm;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      if (uPHDressStrength > 0.001) {
        float phBand = mix(
          smoothstep(uPHBandMin, uPHBandMin + 0.05, vPHHeightNorm) *
            (1.0 - smoothstep(uPHBandMax - 0.028, uPHBandMax + 0.015, vPHHeightNorm)),
          1.0,
          uPHFullMesh
        );
        vec3 srgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
        float maxC = max(srgb.r, max(srgb.g, srgb.b));
        float minC = min(srgb.r, min(srgb.g, srgb.b));
        float sat = (maxC > 0.001) ? (maxC - minC) / maxC : 0.0;
        float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
        // Protect fair, peach, tan & rich brown skin tones + golden/auburn hair (r > g > b),
        // while keeping coral-pink / rose / magenta dresses (b >= g) fully tintable!
        float isSkin = smoothstep(0.04, 0.095, srgb.r - srgb.g)
                     * smoothstep(0.07, 0.16, srgb.r - srgb.b)
                     * smoothstep(0.02, 0.065, srgb.g - srgb.b)
                     * smoothstep(0.11, 0.24, luma)
                     * (1.0 - smoothstep(0.68, 0.85, sat));
        float isDarkNeutral = 1.0 - smoothstep(0.05, 0.15, luma);
        float phMask = phBand * (1.0 - isSkin) * (1.0 - isDarkNeutral) * uPHDressStrength;
        float shade = mix(0.28, 1.32, clamp(luma * 1.18, 0.0, 1.0));
        vec3 tinted = uPHDressColor * shade;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(tinted, diffuseColor.rgb, 0.08), phMask);
      }`
    );
  };
}

/* Recolor princess dress materials in HSL/luminance-preserving manner; 'original' restores verbatim. */
export function applyDressColor(actorMeta, accentId, THREE) {
  if (!actorMeta?.group || !THREE) return;
  const accentMeta = DRESS_ACCENTS.find((d) => d.id === accentId) || DRESS_ACCENTS[0];
  const isOriginal = !accentMeta || Boolean(accentMeta.isOriginal) || accentMeta.id === 'original';
  const swatchColor = new THREE.Color(isOriginal ? '#ffffff' : accentMeta.color);
  const swatchHSL = { h: 0, s: 0, l: 0 };
  swatchColor.getHSL(swatchHSL);

  actorMeta.group.traverse((child) => {
    if (!child.isMesh || child.userData?.isAccessoryPart || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    mats.forEach((mat) => {
      if (!mat) return;
      if (mat.userData?.origColor && mat.color) {
        mat.color.copy(mat.userData.origColor);
      }
      if (mat.userData?.phDressUniforms) {
        mat.userData.phDressUniforms.uPHDressColor.value.copy(swatchColor);
        mat.userData.phDressUniforms.uPHDressStrength.value = isOriginal ? 0.0 : 0.9;
        return;
      }
      // Untextured explicit dress mesh fallback (e.g., handcrafted fallback princess)
      if (!isOriginal && mat.userData?.phDressEligible && mat.color) {
        const orig = mat.userData.origColor || mat.color;
        const origHSL = { h: 0, s: 0, l: 0 };
        orig.getHSL(origHSL);
        mat.color.setHSL(
          swatchHSL.h,
          Math.max(0.42, swatchHSL.s * 0.95),
          Math.max(0.38, Math.min(0.84, origHSL.l * 0.45 + swatchHSL.l * 0.55))
        );
      }
    });
  });
}

function detachExistingAccessories(actorMeta) {
  if (!actorMeta) return;
  if (Array.isArray(actorMeta._accessoryAnchors)) {
    actorMeta._accessoryAnchors.forEach((anchor) => {
      if (anchor.parent) anchor.parent.remove(anchor);
      disposeObjectTree(anchor, { disposeTextures: false });
    });
  }
  actorMeta._accessoryAnchors = [];
  actorMeta._wingPivots = [];
}

function createAlignedBoneAnchor(bone, holder, worldPos, THREE) {
  holder.updateMatrixWorld(true);
  const actorWQ = new THREE.Quaternion();
  const actorWS = new THREE.Vector3();
  holder.getWorldQuaternion(actorWQ);
  holder.getWorldScale(actorWS);

  const anchor = new THREE.Group();
  anchor.name = 'ph_accessory_anchor';
  anchor.userData.isAccessoryAnchor = true;

  if (bone) {
    bone.updateMatrixWorld(true);
    const boneWQ = new THREE.Quaternion();
    const boneWS = new THREE.Vector3();
    bone.getWorldQuaternion(boneWQ);
    bone.getWorldScale(boneWS);

    const invScale = computeAccessoryInverseScale(1, boneWS);
    anchor.quaternion.copy(boneWQ).invert().multiply(actorWQ);
    anchor.scale.set(
      invScale.x * Math.max(0.001, actorWS.x),
      invScale.y * Math.max(0.001, actorWS.y),
      invScale.z * Math.max(0.001, actorWS.z)
    );
    const localPos = bone.worldToLocal(worldPos.clone());
    anchor.position.copy(localPos);
    bone.add(anchor);
  } else {
    const localPos = holder.worldToLocal(worldPos.clone());
    anchor.position.copy(localPos);
    holder.add(anchor);
  }
  return anchor;
}

/* Attach bone-locked, scale-compensated life-sized accessories and apply dress color for any princess actor. */
export function attachOutfitAndAccessories(actorMeta, outfit, THREE) {
  if (!actorMeta?.group || !THREE) return;
  const holder = actorMeta.group;
  const modelRoot = actorMeta.modelRoot || holder;

  detachExistingAccessories(actorMeta);
  applyDressColor(actorMeta, outfit?.dressAccent || 'original', THREE);

  const accessories = Array.isArray(outfit?.accessories) ? outfit.accessories : [];
  if (accessories.length === 0) return;

  const landmarks = measurePrincessLandmarks(actorMeta, THREE);
  const H = landmarks.height;
  holder.updateMatrixWorld(true);

  const headBone = findAttachmentBone(modelRoot, 'head') || actorMeta._resolvedBones?.head || null;
  const chestBone = findAttachmentBone(modelRoot, 'chest') || actorMeta._resolvedBones?.chest || null;
  const handBone = findAttachmentBone(modelRoot, 'hand') || actorMeta._resolvedBones?.hand || null;

  const toWorld = (lx, ly, lz) => holder.localToWorld(new THREE.Vector3(lx, ly, lz));
  const anchors = [];
  const wingPivots = [];

  accessories.forEach((accId) => {
    const mesh = buildAccessoryMesh(accId, THREE, landmarks);
    let anchor = null;

    if (accId === 'tiara') {
      const wp = toWorld(0, landmarks.headTopY - H * 0.074, landmarks.headCenterZ + landmarks.headDepth * 0.18);
      anchor = createAlignedBoneAnchor(headBone, holder, wp, THREE);
      anchor.add(mesh);
    } else if (accId === 'bow') {
      // Nestled snugly as a side-crown ribbon bow flush against upper hair — never floating or blocking tiara!
      const wp = toWorld(
        landmarks.headWidth * 0.26,
        landmarks.headTopY - H * 0.055,
        landmarks.headCenterZ + landmarks.headDepth * 0.08
      );
      anchor = createAlignedBoneAnchor(headBone, holder, wp, THREE);
      mesh.rotation.set(-0.14, 0.34, -0.34);
      anchor.add(mesh);
    } else if (accId === 'flower_crown') {
      const wp = toWorld(0, landmarks.headTopY - H * 0.074, landmarks.headCenterZ + landmarks.headDepth * 0.04);
      anchor = createAlignedBoneAnchor(headBone, holder, wp, THREE);
      anchor.add(mesh);
    } else if (accId === 'fairy_wings') {
      const wp = toWorld(0, landmarks.chestY, landmarks.chestBackZ - H * 0.008);
      anchor = createAlignedBoneAnchor(chestBone, holder, wp, THREE);
      anchor.add(mesh);
      mesh.traverse((child) => {
        if (child.name === 'acc_wing_left' || child.name === 'acc_wing_right') {
          wingPivots.push({ node: child, restY: child.rotation.y, side: child.name.includes('left') ? -1 : 1 });
        }
      });
    } else if (accId === 'sparkly_wand') {
      let wp;
      if (handBone) {
        handBone.updateMatrixWorld(true);
        wp = new THREE.Vector3();
        handBone.getWorldPosition(wp);
        anchor = createAlignedBoneAnchor(handBone, holder, wp, THREE);
        mesh.rotation.set(0.46, 0.0, -0.26);
      } else {
        wp = toWorld(landmarks.handPos.x, landmarks.handPos.y, landmarks.handPos.z);
        anchor = createAlignedBoneAnchor(null, holder, wp, THREE);
        // Lean wand upward, forward, and outward away from skirt on static T-pose outstretched hand
        const outDir = landmarks.handPos.x >= 0 ? -0.32 : 0.32;
        mesh.rotation.set(0.28, 0.0, outDir);
      }
      anchor.add(mesh);
    }

    if (anchor) anchors.push(anchor);
  });

  actorMeta._accessoryAnchors = anchors;
  actorMeta._wingPivots = wingPivots;
}

const _maskedIrisTexCache = new WeakMap();

/* Strip outer white background via edge flood-fill and crop tightly to the iris oval while keeping inner catchlights intact. */
function getMaskedIrisTexture(sourceTex, THREE) {
  const img = sourceTex?.image;
  if (!img || typeof document === 'undefined') return null;
  if (_maskedIrisTexCache.has(img)) return _maskedIrisTexCache.get(img);
  const w = img.naturalWidth || img.width || 256;
  const h = img.naturalHeight || img.height || 256;
  if (!w || !h) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const seen = new Uint8Array(w * h);
  const stack = [0, w - 1, (h - 1) * w, (h - 1) * w + w - 1];
  while (stack.length > 0) {
    const idx = stack.pop();
    if (idx < 0 || idx >= w * h || seen[idx]) continue;
    seen[idx] = 1;
    const p = idx * 4;
    if (d[p] > 232 && d[p + 1] > 232 && d[p + 2] > 232) {
      d[p + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) stack.push(idx - 1);
      if (x + 1 < w) stack.push(idx + 1);
      if (y > 0) stack.push(idx - w);
      if (y + 1 < h) stack.push(idx + w);
    }
  }
  ctx.putImageData(im, 0, 0);

  // Measure tight non-transparent iris bounds so UV [0..1] matches the actual oval cleanly
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = Math.max(16, maxX - minX + 1);
  const ch = Math.max(16, maxY - minY + 1);
  const out = document.createElement('canvas');
  out.width = 128;
  out.height = 128;
  const octx = out.getContext('2d');
  if (octx) {
    octx.drawImage(canvas, minX, minY, cw, ch, 2, 2, 124, 124);
    const oim = octx.getImageData(0, 0, 128, 128);
    const od = oim.data;
    const cx = 64;
    const cy = 64;
    for (let y = 0; y < 128; y++) {
      const ny = (y - cy) / 60;
      for (let x = 0; x < 128; x++) {
        const i = (y * 128 + x) * 4;
        if (od[i + 3] < 20) continue;
        const r = od[i];
        const g = od[i + 1];
        const b = od[i + 2];
        const dist = Math.hypot((x - cx) / 60, ny);
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        if (r > 215 && g > 215 && b > 215 && dist < 0.85) {
          od[i] = 250; od[i + 1] = 252; od[i + 2] = 255;
          continue;
        }
        if (lum < 48 || dist < 0.34) {
          const ps = Math.min(1, lum / 48);
          od[i] = Math.round(14 + ps * 12);
          od[i + 1] = Math.round(22 + ps * 20);
          od[i + 2] = Math.round(38 + ps * 34);
          continue;
        }
        // Nintendo official Peach eye reference: #13457A upper -> #1A80C4 mid -> #5EB0EB lower glow
        const t = Math.max(0, Math.min(1, (ny + 0.85) / 1.7));
        let ir; let ig; let ib;
        if (t < 0.48) {
          const k = t / 0.48;
          ir = 19 + 7 * k; ig = 69 + 59 * k; ib = 122 + 74 * k;
        } else {
          const k = (t - 0.48) / 0.52;
          ir = 26 + 68 * k; ig = 128 + 48 * k; ib = 196 + 39 * k;
        }
        if (dist > 0.80) {
          const rim = Math.min(1, (dist - 0.80) / 0.22);
          ir *= 1 - rim * 0.58; ig *= 1 - rim * 0.55; ib *= 1 - rim * 0.42;
        }
        od[i] = Math.round(Math.max(0, Math.min(255, ir)));
        od[i + 1] = Math.round(Math.max(0, Math.min(255, ig)));
        od[i + 2] = Math.round(Math.max(0, Math.min(255, ib)));
      }
    }
    octx.putImageData(oim, 0, 0);
  }
  const tex = new THREE.CanvasTexture(octx ? out : canvas);
  if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _maskedIrisTexCache.set(img, tex);
  return tex;
}

/* Re-seat Princess Peach's authentic blue irises as curved sclera-hugging decals locked to her head bone. */
function reattachPeachIrises(holder, gltfScene, THREE) {
  if (!holder || !gltfScene || !THREE) return;
  let eyeMesh = null;
  let eyeWhiteMesh = null;
  gltfScene.traverse((c) => {
    if (!c.isMesh) return;
    if (!eyeMesh && c.name === 'Object_164' && c.material?.map) eyeMesh = c;
    if (!eyeWhiteMesh && c.name === 'Object_160') eyeWhiteMesh = c;
    // Close back-face gap visible behind Peach's ears from 3/4 & side views
    const mats = Array.isArray(c.material) ? c.material : [c.material];
    mats.forEach((m) => {
      if (m && /pch_hair/i.test(m.name || '')) {
        m.side = THREE.DoubleSide;
      }
    });
  });
  if (!eyeMesh || !eyeWhiteMesh) return;
  const irisTex = getMaskedIrisTexture(eyeMesh.material.map, THREE);
  if (!irisTex) return;

  holder.updateMatrixWorld(true);
  const invHolder = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  const leftBox = new THREE.Box3();
  const rightBox = new THREE.Box3();
  const pos = eyeWhiteMesh.geometry?.attributes?.position;
  if (!pos) return;
  const tmpV = new THREE.Vector3();
  const canBone = Boolean(
    eyeWhiteMesh.isSkinnedMesh &&
      eyeWhiteMesh.skeleton &&
      typeof eyeWhiteMesh.applyBoneTransform === 'function'
  );
  const meshToHolder = new THREE.Matrix4().multiplyMatrices(invHolder, eyeWhiteMesh.matrixWorld);
  for (let i = 0; i < pos.count; i++) {
    tmpV.fromBufferAttribute(pos, i);
    if (canBone) {
      try {
        eyeWhiteMesh.applyBoneTransform(i, tmpV);
      } catch (_e) {
        // keep rest vertex
      }
    }
    tmpV.applyMatrix4(meshToHolder);
    if (Number.isFinite(tmpV.x) && Number.isFinite(tmpV.y) && Number.isFinite(tmpV.z)) {
      if (tmpV.x >= 0) leftBox.expandByPoint(tmpV);
      else rightBox.expandByPoint(tmpV);
    }
  }
  if (leftBox.isEmpty() || rightBox.isEmpty()) return;

  const headBone = findAttachmentBone(gltfScene, 'head');
  const irisMat = new THREE.MeshBasicMaterial({
    map: irisTex,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });

  // Measure left eye socket dimensions (right is mirrored exact -x)
  const lSize = new THREE.Vector3();
  const lCenter = new THREE.Vector3();
  leftBox.getSize(lSize);
  leftBox.getCenter(lCenter);

  // Build gently curved oval iris patch that hugs the convex sclera with zero floating edge from any angle
  const irisW = lSize.x * 0.62;
  const irisH = lSize.y * 0.80;
  const irisGeo = new THREE.PlaneGeometry(irisW, irisH, 8, 8);
  const pAttr = irisGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const px = pAttr.getX(i) / (irisW * 0.5);
    const py = pAttr.getY(i) / (irisH * 0.5);
    // Gentle spherical wrap backward at outer/top/bottom edges to hug the eyeball curvature
    const curveZ = -(px * px * lSize.z * 0.24 + py * py * lSize.z * 0.18);
    pAttr.setZ(i, curveZ);
  }
  pAttr.needsUpdate = true;
  irisGeo.computeVertexNormals();

  [
    { dir: 1, box: leftBox, name: 'peach_iris_left' },
    { dir: -1, box: rightBox, name: 'peach_iris_right' },
  ].forEach(({ dir, box, name }) => {
    const bSize = new THREE.Vector3();
    const bCenter = new THREE.Vector3();
    box.getSize(bSize);
    box.getCenter(bCenter);
    // Place slightly inward toward nose bridge & tucked gently up under upper lashes for a warm royal gaze
    const eyeX = bCenter.x - dir * bSize.x * 0.16;
    const eyeY = bCenter.y + bSize.y * 0.04;
    const eyeZ = box.max.z + 0.0016;
    const wp = holder.localToWorld(new THREE.Vector3(eyeX, eyeY, eyeZ));
    const anchor = createAlignedBoneAnchor(headBone, holder, wp, THREE);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.name = name;
    iris.userData.isAccessoryPart = true; // never tint irises with dress shader
    iris.rotation.set(-0.04, dir * 0.22, 0);
    anchor.add(iris);
  });
}

export class ModelLoaderService {
  constructor(THREE) {
    this.THREE = THREE;
    this.cache = new Map();
    this.inflight = new Map();
    this.gltfLoader = null;
    this.dracoLoader = null;
    this._initLoaders();
  }

  _initLoaders() {
    const GLTF = window.GLTFLoader;
    const DRACO = window.DRACOLoader;
    if (!GLTF) return;
    this.gltfLoader = new GLTF();
    if (this.gltfLoader.setCrossOrigin) {
      this.gltfLoader.setCrossOrigin('anonymous');
    }
    if (typeof this.gltfLoader.register === 'function') {
      const THREE = this.THREE;
      this.gltfLoader.register((parser) => ({
        name: 'KHR_materials_pbrSpecularGlossiness',
        getMaterialType: (materialIndex) => {
          const def = parser.json?.materials?.[materialIndex];
          return def?.extensions?.KHR_materials_pbrSpecularGlossiness
            ? THREE.MeshStandardMaterial
            : null;
        },
        extendMaterialParams: (materialIndex, materialParams) => {
          const def = parser.json?.materials?.[materialIndex];
          const ext = def?.extensions?.KHR_materials_pbrSpecularGlossiness;
          if (!ext) return Promise.resolve();
          const pending = [];
          if (Array.isArray(ext.diffuseFactor)) {
            const [r, g, b, a] = ext.diffuseFactor;
            if (!materialParams.color) materialParams.color = new THREE.Color();
            if (THREE.LinearSRGBColorSpace !== undefined) {
              materialParams.color.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
            } else {
              materialParams.color.setRGB(r, g, b);
            }
            materialParams.opacity = typeof a === 'number' ? a : 1;
          }
          if (ext.diffuseTexture) {
            pending.push(
              parser.assignTexture(
                materialParams,
                'map',
                ext.diffuseTexture,
                THREE.SRGBColorSpace
              )
            );
          }
          materialParams.metalness = 0.08;
          const gloss = typeof ext.glossinessFactor === 'number' ? ext.glossinessFactor : 0.3;
          const maxSpec = Array.isArray(ext.specularFactor)
            ? Math.max(...ext.specularFactor)
            : 0.2;
          materialParams.roughness =
            maxSpec < 0.05 ? 0.74 : Math.max(0.4, Math.min(0.88, 1.0 - gloss * 0.62));
          return Promise.all(pending);
        },
      }));
    }
    if (DRACO) {
      this.dracoLoader = new DRACO();
      this.dracoLoader.setDecoderPath('./vendor/draco/');
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
    }
  }

  async _fetchWithCache(url, { useCacheStorage = false } = {}) {
    if (isBlockedAssetPath(url)) {
      throw new Error(`Blocked asset path: ${url}`);
    }
    if (useCacheStorage && typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(MODEL_CACHE_NAME);
        const hit = await cache.match(url);
        if (hit) {
          return await hit.arrayBuffer();
        }
        const res = await fetch(url, { mode: 'cors' });
        if (res.status === 404) {
          throw Object.assign(new Error('HTTP 404'), { noRetry: true });
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await cache.put(url, res.clone()).catch(() => {});
        return await res.arrayBuffer();
      } catch (err) {
        if (err && err.noRetry) throw err;
        // Fallback to direct fetch below only for CacheStorage issues
      }
    }
    const res = await fetch(url, { mode: url.startsWith('http') ? 'cors' : 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.arrayBuffer();
  }

  _measureVisibleBounds(root) {
    const THREE = this.THREE;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let meshCount = 0;
    const tempV = new THREE.Vector3();

    root.traverse((child) => {
      if (!child.isMesh || !child.geometry || !child.geometry.attributes || !child.geometry.attributes.position) {
        return;
      }
      // Skip meshes hidden by hidePropPattern (e.g. Mighty Skye's oversized twister prop)
      let anc = child;
      while (anc) {
        if (anc.visible === false) return;
        if (anc === root) break;
        anc = anc.parent;
      }
      meshCount += 1;
      const pos = child.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 600));
      const canBoneTransform = Boolean(
        child.isSkinnedMesh && child.skeleton && typeof child.applyBoneTransform === 'function'
      );
      for (let i = 0; i < pos.count; i += step) {
        tempV.fromBufferAttribute(pos, i);
        if (canBoneTransform) {
          try {
            child.applyBoneTransform(i, tempV);
          } catch (_e) {
            // Leave raw vertex position if skeleton bone index is missing
          }
        }
        tempV.applyMatrix4(child.matrixWorld);
        if (Number.isFinite(tempV.x) && Number.isFinite(tempV.y) && Number.isFinite(tempV.z)) {
          box.expandByPoint(tempV);
        }
      }
    });

    if (meshCount === 0 || box.isEmpty()) {
      box.setFromObject(root);
    }
    return box;
  }

  _auditAndNormalize(gltfScene, gltfAnimations, charData) {
    const THREE = this.THREE;
    const hideRe = charData?.hidePropPattern ? new RegExp(charData.hidePropPattern, 'i') : null;
    const isRigged = { hasSkinned: false, bones: 0, limbNodes: [] };
    gltfScene.traverse((child) => {
      if (hideRe && child.name && hideRe.test(child.name)) {
        child.visible = false;
      }
      if (child.isSkinnedMesh) {
        isRigged.hasSkinned = true;
        // Prevent frustum-culling flicker after procedural upright pitch / seated poses
        child.frustumCulled = false;
      }
      if (child.isBone) isRigged.bones += 1;
      if (child.name && /arm|hand|leg|foot|tail|wing|ear|head|neck|spine|hair/i.test(child.name)) {
        isRigged.limbNodes.push(child.name);
      }
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        // Soften harsh metallic plastic look slightly for storybook harmony
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m && m.isMeshStandardMaterial) {
            if (typeof m.roughness === 'number' && m.roughness < 0.35) m.roughness = 0.58;
          }
        });
      }
    });

    const holder = new THREE.Group();
    holder.name = `actor_${charData.kind}_${charData.id}`;

    // Dedicated orientation wrapper so uprightPitchCorrection pitches raw local X first,
    // then forwardYaw turns the character so its face/chest faces local +Z cleanly.
    const orientGroup = new THREE.Group();
    orientGroup.name = 'model_orient';
    const uprightPitch = Number(charData.uprightPitchCorrection) || 0;
    const forwardYaw = Number(charData.forwardYaw) || 0;
    if (uprightPitch !== 0) {
      gltfScene.rotation.x += uprightPitch;
    }
    if (forwardYaw !== 0) {
      orientGroup.rotation.y = forwardYaw;
    }
    orientGroup.add(gltfScene);
    holder.add(orientGroup);

    // First clean measurement pass (post uprightPitch + forwardYaw, SkinnedMesh bone-aware)
    const box = this._measureVisibleBounds(orientGroup);
    const size = new THREE.Vector3();
    box.getSize(size);
    const targetHeight = charData.targetHeight || (charData.kind === 'princess' ? 1.6 : 0.5);
    const maxDim = Math.max(size.y, size.x * 0.72, size.z * 0.72, 0.001);
    const scale = targetHeight / maxDim;
    orientGroup.scale.setScalar(scale);

    // Second exact centering & grounding pass on orientGroup inside holder
    const box2 = this._measureVisibleBounds(orientGroup);
    const c2 = new THREE.Vector3();
    const s2 = new THREE.Vector3();
    box2.getCenter(c2);
    box2.getSize(s2);
    orientGroup.position.x -= c2.x;
    orientGroup.position.z -= c2.z;
    orientGroup.position.y -= box2.min.y;
    const measuredHeight = Number.isFinite(s2.y) && s2.y > 0.01 ? s2.y : targetHeight;

    // For princess actors: clone materials per instance (never mutate shared cache!),
    // store userData.origColor, and install height-masked luminance-preserving dress tint shader.
    if (charData.kind === 'princess') {
      if (charData.id === 'peach') {
        reattachPeachIrises(holder, gltfScene, THREE);
      }
      holder.updateMatrixWorld(true);
      const invHolder = new THREE.Matrix4().copy(holder.matrixWorld).invert();
      const meshToHolder = new THREE.Matrix4();
      const matCloneMap = new Map();

      gltfScene.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const isArray = Array.isArray(child.material);
        const origMats = isArray ? child.material : [child.material];
        meshToHolder.multiplyMatrices(invHolder, child.matrixWorld);
        const te = meshToHolder.elements;
        // Row 1 (Y component) of meshToHolder divided by measuredHeight maps rest-pose vertex Y -> [0..1]
        const heightRow = new THREE.Vector4(
          te[1] / measuredHeight,
          te[5] / measuredHeight,
          te[9] / measuredHeight,
          te[13] / measuredHeight
        );

        // Calibrate heightRow for SkinnedMeshes whose bind/skeleton scale differs from child.matrixWorld
        // (e.g., cm/mm rigged GLBs like Sofia where raw vertices span 0..210 while skinned height is 1.38m)
        if (child.isSkinnedMesh && child.skeleton && typeof child.applyBoneTransform === 'function' && child.geometry?.attributes?.position) {
          const pos = child.geometry.attributes.position;
          const step = Math.max(1, Math.floor(pos.count / 400));
          const rawV = new THREE.Vector3();
          const skV = new THREE.Vector3();
          const rawLen = Math.hypot(te[1], te[5], te[9]) || 1;
          const dx = te[1] / rawLen;
          const dy = te[5] / rawLen;
          const dz = te[9] / rawLen;
          let rMin = Infinity, rMax = -Infinity;
          let sMin = Infinity, sMax = -Infinity;
          for (let i = 0; i < pos.count; i += step) {
            rawV.fromBufferAttribute(pos, i);
            const rProj = rawV.x * dx + rawV.y * dy + rawV.z * dz;
            skV.copy(rawV);
            try {
              child.applyBoneTransform(i, skV);
            } catch (_e) {
              // ignore missing bone weight
            }
            skV.applyMatrix4(meshToHolder);
            if (Number.isFinite(rProj) && Number.isFinite(skV.y)) {
              if (rProj < rMin) rMin = rProj;
              if (rProj > rMax) rMax = rProj;
              if (skV.y < sMin) sMin = skV.y;
              if (skV.y > sMax) sMax = skV.y;
            }
          }
          if (rMax - rMin > 1e-4 && sMax - sMin > 1e-4) {
            const k = (sMax - sMin) / (rMax - rMin);
            heightRow.set(
              (dx * k) / measuredHeight,
              (dy * k) / measuredHeight,
              (dz * k) / measuredHeight,
              (sMin - rMin * k) / measuredHeight
            );
          }
        }

        const nextMats = origMats.map((srcMat, mIdx) => {
          if (!srcMat) return srcMat;
          const key = `${child.uuid || child.id || 'm'}:${mIdx}:${srcMat.uuid || mIdx}`;
          let cloned = matCloneMap.get(key);
          if (!cloned) {
            cloned = typeof srcMat.clone === 'function' ? srcMat.clone() : srcMat;
            cloned.userData = { ...(srcMat.userData || {}), _clonedForPrincess: true };
            if (cloned.color && typeof cloned.color.clone === 'function') {
              cloned.userData.origColor = cloned.color.clone();
            }
            const nameCheck = isDressMaterialName(`${child.name || ''} ${cloned.name || ''}`);
            const isTransparentWing = Boolean(cloned.transparent && (cloned.opacity ?? 1) < 0.92);
            if (nameCheck !== false && !isTransparentWing) {
              cloned.userData.phDressEligible = true;
              const supportsShader = Boolean(
                cloned.isMeshStandardMaterial ||
                  cloned.isMeshBasicMaterial ||
                  cloned.isMeshPhongMaterial ||
                  cloned.isMeshLambertMaterial
              );
              if (cloned.map && supportsShader) {
                installDressTintShader(cloned, heightRow, nameCheck === true, THREE);
              }
            } else {
              cloned.userData.phDressEligible = false;
            }
            matCloneMap.set(key, cloned);
          }
          return cloned;
        });

        child.material = isArray ? nextMats : nextMats[0];
      });
    }

    const anims = gltfAnimations || [];
    const floating =
      charData.kind === 'pokemon' && FLOATING_POKEMON_DEX_SET.has(Number(charData.dex || charData.id));

    return {
      group: holder,
      modelRoot: gltfScene,
      orientGroup,
      id: charData.id,
      kind: charData.kind,
      animations: anims,
      preferredClips: charData.preferredClips || [],
      forwardYaw,
      uprightPitchCorrection: uprightPitch,
      measuredHeight,
      hasSkinned: isRigged.hasSkinned,
      _accessoryAnchors: [],
      _wingPivots: [],
      audit: {
        clips: anims.map((c) => c.name),
        hasSkinned: isRigged.hasSkinned,
        bones: isRigged.bones,
        limbSample: isRigged.limbNodes.slice(0, 8),
        rawSize: [+size.x.toFixed(3), +size.y.toFixed(3), +size.z.toFixed(3)],
        finalSize: [+s2.x.toFixed(3), +s2.y.toFixed(3), +s2.z.toFixed(3)],
      },
      floating,
      isFallback: false,
    };
  }

  _cloneLoaded(entry, charData) {
    const THREE = this.THREE;
    const SkeletonUtils = window.SkeletonUtils;
    const cloned =
      entry.hasSkinned && SkeletonUtils && SkeletonUtils.clone
        ? SkeletonUtils.clone(entry.scene)
        : entry.scene.clone(true);
    return this._auditAndNormalize(cloned, entry.animations, charData);
  }

  async loadCharacter(ref, { isShiny = false } = {}) {
    const charData = getCharacterByRef(ref);
    if (!charData) {
      return {
        group: buildFallbackCreature({ name: 'Friend', color: '#ffd6e7' }, this.THREE),
        modelRoot: null,
        animations: [],
        floating: false,
        isFallback: true,
      };
    }

    const url = getCharacterModelUrl(ref, { isShiny });
    const cacheKey = `${getCharacterKey(ref)}:${isShiny ? 'shiny' : 'reg'}`;

    if (!url || !this.gltfLoader || isBlockedAssetPath(url)) {
      const fb = buildFallbackCreature(charData, this.THREE);
      return {
        group: fb,
        modelRoot: fb,
        animations: [],
        floating: Boolean(charData.floating),
        isFallback: true,
      };
    }

    if (this.cache.has(cacheKey)) {
      const hit = this.cache.get(cacheKey);
      // Refresh LRU order
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, hit);
      return this._cloneLoaded(hit, charData);
    }

    if (!this.inflight.has(cacheKey)) {
      const useCacheStorage =
        charData.kind === 'pokemon' ||
        (charData.kind === 'animal' && charData.loadPolicy !== 'eager');
      const p = (async () => {
        const buffer = await this._fetchWithCache(url, { useCacheStorage });
        const gltf = await new Promise((resolve, reject) => {
          this.gltfLoader.parse(buffer, '', resolve, reject);
        });
        let hasSkinned = false;
        gltf.scene.traverse((o) => {
          if (o.isSkinnedMesh) hasSkinned = true;
        });
        const record = {
          scene: gltf.scene,
          animations: gltf.animations || [],
          hasSkinned,
        };
        this.cache.set(cacheKey, record);
        // Bound in-memory GLB template cache for 3 GB tablets (never disposes live shared buffers)
        const maxEntries = this.maxCacheEntries || 22;
        while (this.cache.size > maxEntries) {
          const oldestKey = this.cache.keys().next().value;
          if (oldestKey === undefined || oldestKey === cacheKey) break;
          this.cache.delete(oldestKey);
        }
        return record;
      })().finally(() => {
        this.inflight.delete(cacheKey);
      });
      this.inflight.set(cacheKey, p);
    }

    try {
      const record = await this.inflight.get(cacheKey);
      return this._cloneLoaded(record, charData);
    } catch (_err) {
      const fb = buildFallbackCreature(charData, this.THREE);
      return {
        group: fb,
        modelRoot: fb,
        animations: [],
        floating: Boolean(charData.floating),
        isFallback: true,
      };
    }
  }

  dispose() {
    if (this.dracoLoader && this.dracoLoader.dispose) {
      this.dracoLoader.dispose();
    }
    this.cache.clear();
    this.inflight.clear();
  }
}

/* Safely dispose per-instance cloned princess materials without touching shared GLB textures/geometries. */
export function disposeClonedMaterials(root) {
  if (!root || typeof root.traverse !== 'function') return;
  const seen = new Set();
  root.traverse((obj) => {
    if (!obj?.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && m.userData?._clonedForPrincess && !seen.has(m)) {
        seen.add(m);
        try {
          if (typeof m.dispose === 'function') m.dispose();
        } catch (_e) {
          // ignore
        }
      }
    }
  });
}

/* CORS-safe GLTFLoader + DRACOLoader + CacheStorage normalizer & handcrafted pastel fallbacks. */
import {
  getCharacterByRef,
  getCharacterModelUrl,
  getCharacterKey,
  isBlockedAssetPath,
  FLOATING_POKEMON_DEX_SET,
  SCALE_CLASSES,
} from '../core/assetManifest.js';

const MODEL_CACHE_NAME = 'princess-house-models-v1';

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
    dress.castShadow = true;
    dress.receiveShadow = true;
    group.add(dress);

    // Sash / bow
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 20), matAccent);
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.84;
    group.add(sash);

    // Shoulders & head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), matSkin);
    head.position.y = 1.32;
    head.castShadow = true;
    group.add(head);

    // Hair cap + flowing back
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72, metalness: 0.04 });
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.set(0, 1.34, -0.02);
    group.add(hairCap);
    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 14), hairMat);
    hairBack.position.set(0, 1.18, -0.09);
    group.add(hairBack);

    // Small golden crown
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.11, 5), matGold);
    crown.position.set(0, 1.56, 0.03);
    group.add(crown);

    // Sweet button eyes + blush
    const eyeGeo = new THREE.SphereGeometry(0.026, 10, 10);
    [-0.072, 0.072].forEach((x) => {
      const eye = new THREE.Mesh(eyeGeo, matEye);
      eye.position.set(x, 1.33, 0.188);
      group.add(eye);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), matBlush);
      blush.scale.set(1.2, 0.65, 0.4);
      blush.position.set(x * 1.6, 1.27, 0.175);
      group.add(blush);
    });

    // Little arms
    const armGeo = new THREE.CapsuleGeometry(0.042, 0.22, 6, 10);
    [-0.22, 0.22].forEach((x, idx) => {
      const arm = new THREE.Mesh(armGeo, matSkin);
      arm.name = idx === 0 ? 'left_arm' : 'right_arm';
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

export function buildAccessoryMesh(accessoryId, THREE) {
  const g = new THREE.Group();
  g.name = `accessory_${accessoryId}`;

  if (accessoryId === 'tiara') {
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.32, metalness: 0.48 });
    const gem = new THREE.MeshStandardMaterial({ color: '#ff6ba0', roughness: 0.25, metalness: 0.2, emissive: '#ff80ab', emissiveIntensity: 0.22 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 22, Math.PI * 1.25), gold);
    band.rotation.x = Math.PI / 2;
    band.rotation.z = Math.PI * 0.875;
    g.add(band);
    [-0.08, 0, 0.08].forEach((x, idx) => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(idx === 1 ? 0.048 : 0.034, idx === 1 ? 0.14 : 0.095, 5), gold);
      spike.position.set(x, idx === 1 ? 0.075 : 0.05, 0.13);
      g.add(spike);
    });
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), gem);
    jewel.position.set(0, 0.08, 0.155);
    g.add(jewel);
    g.scale.setScalar(0.72);
    g.position.set(0, 1.49, 0.02);
  } else if (accessoryId === 'bow') {
    const pink = new THREE.MeshStandardMaterial({ color: '#ff85b3', roughness: 0.65, metalness: 0.04 });
    const knotMat = new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.65, metalness: 0.04 });
    [-0.095, 0.095].forEach((x, i) => {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), pink);
      loop.scale.set(1.25, 0.72, 0.45);
      loop.position.set(x, 0, 0);
      loop.rotation.z = i === 0 ? 0.25 : -0.25;
      g.add(loop);
    });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), knotMat);
    g.add(knot);
    g.position.set(0, 1.62, -0.04);
  } else if (accessoryId === 'fairy_wings') {
    const wingMatL = new THREE.MeshStandardMaterial({
      color: '#c9f5ff',
      roughness: 0.35,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
      emissive: '#a0e7ff',
      emissiveIntensity: 0.18,
      side: THREE.DoubleSide,
    });
    const wingMatR = wingMatL.clone();
    wingMatR.color.set('#f8d6ff');
    wingMatR.emissive.set('#f2b8ff');
    [-1, 1].forEach((dir) => {
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), dir < 0 ? wingMatL : wingMatR);
      top.name = dir < 0 ? 'wing_left_top' : 'wing_right_top';
      top.scale.set(1.2, 1.45, 1);
      top.position.set(dir * 0.26, 0.16, -0.06);
      top.rotation.y = dir * -0.45;
      top.rotation.z = dir * -0.35;
      g.add(top);
      const low = new THREE.Mesh(new THREE.CircleGeometry(0.18, 14), dir < 0 ? wingMatL : wingMatR);
      low.name = dir < 0 ? 'wing_left_low' : 'wing_right_low';
      low.scale.set(1.0, 1.25, 1);
      low.position.set(dir * 0.2, -0.1, -0.08);
      low.rotation.y = dir * -0.4;
      low.rotation.z = dir * 0.28;
      g.add(low);
    });
    g.position.set(0, 1.05, -0.16);
  } else if (accessoryId === 'flower_crown') {
    const stemMat = new THREE.MeshStandardMaterial({ color: '#78cf88', roughness: 0.82 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 22), stemMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const flowerColors = ['#ff8fb8', '#ffe066', '#d7b5f7', '#9ce0ff', '#ffab91'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 10, 8),
        new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.72 })
      );
      fl.position.set(Math.cos(a) * 0.18, 0.022, Math.sin(a) * 0.18);
      g.add(fl);
    }
    g.position.set(0, 1.54, 0.0);
  } else if (accessoryId === 'sparkly_wand') {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.018, 0.62, 8),
      new THREE.MeshStandardMaterial({ color: '#fff3f8', roughness: 0.45 })
    );
    stick.position.y = 0.26;
    g.add(stick);
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({
        color: '#ffe066',
        roughness: 0.28,
        metalness: 0.35,
        emissive: '#ffcf40',
        emissiveIntensity: 0.35,
      })
    );
    star.position.y = 0.6;
    g.add(star);
    g.position.set(0.32, 0.8, 0.14);
    g.rotation.z = -0.35;
  }

  return g;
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

  _auditAndNormalize(gltfScene, gltfAnimations, charData) {
    const THREE = this.THREE;
    const isRigged = { hasSkinned: false, bones: 0, limbNodes: [] };
    gltfScene.traverse((child) => {
      if (child.isSkinnedMesh) isRigged.hasSkinned = true;
      if (child.isBone) isRigged.bones += 1;
      if (child.name && /arm|hand|leg|foot|tail|wing|ear|head|neck|spine/i.test(child.name)) {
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
    holder.add(gltfScene);

    // Measure true visible geometry bounds after updating world matrices
    gltfScene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let meshCount = 0;
    const tempV = new THREE.Vector3();
    gltfScene.traverse((child) => {
      if (!child.isMesh || !child.geometry || !child.geometry.attributes.position) return;
      meshCount += 1;
      const pos = child.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 600));
      for (let i = 0; i < pos.count; i += step) {
        tempV.fromBufferAttribute(pos, i);
        // Apply world matrix (including any bone/armature container scale)
        tempV.applyMatrix4(child.matrixWorld);
        if (Number.isFinite(tempV.x) && Number.isFinite(tempV.y) && Number.isFinite(tempV.z)) {
          box.expandByPoint(tempV);
        }
      }
    });
    if (meshCount === 0 || box.isEmpty()) {
      box.setFromObject(gltfScene);
    }

    const size = new THREE.Vector3();
    box.getSize(size);
    const targetHeight = charData.targetHeight || (charData.kind === 'princess' ? 1.6 : 0.5);
    const maxDim = Math.max(size.y, size.x * 0.72, size.z * 0.72, 0.001);
    const scale = targetHeight / maxDim;
    gltfScene.scale.setScalar(scale);

    // Recompute exact bottom/center after scaling
    gltfScene.updateMatrixWorld(true);
    const box2 = new THREE.Box3();
    gltfScene.traverse((child) => {
      if (!child.isMesh || !child.geometry || !child.geometry.attributes.position) return;
      const pos = child.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 400));
      for (let i = 0; i < pos.count; i += step) {
        tempV.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
        if (Number.isFinite(tempV.x) && Number.isFinite(tempV.y) && Number.isFinite(tempV.z)) {
          box2.expandByPoint(tempV);
        }
      }
    });
    if (box2.isEmpty()) box2.setFromObject(gltfScene);
    const c2 = new THREE.Vector3();
    box2.getCenter(c2);
    gltfScene.position.x -= c2.x;
    gltfScene.position.z -= c2.z;
    gltfScene.position.y -= box2.min.y;

    // Second corrective pass using rendered Three.js Box3 so SkinnedMesh models (e.g. Pikachu 25)
    // never shrink to specks or float above their chair/rug.
    holder.updateMatrixWorld(true);
    const finalBox = new THREE.Box3().setFromObject(holder);
    const finalSize = new THREE.Vector3();
    finalBox.getSize(finalSize);
    if (finalSize.y > 0.005 && (finalSize.y < targetHeight * 0.55 || finalSize.y > targetHeight * 1.65)) {
      const fix = targetHeight / finalSize.y;
      gltfScene.scale.multiplyScalar(fix);
      holder.updateMatrixWorld(true);
      const fixBox = new THREE.Box3().setFromObject(holder);
      const fixCenter = new THREE.Vector3();
      fixBox.getCenter(fixCenter);
      gltfScene.position.x -= fixCenter.x;
      gltfScene.position.z -= fixCenter.z;
      gltfScene.position.y -= fixBox.min.y;
    } else if (finalBox.min.y > 0.05 || finalBox.min.y < -0.05) {
      gltfScene.position.y -= finalBox.min.y;
    }

    const anims = gltfAnimations || [];
    const floating =
      charData.kind === 'pokemon' && FLOATING_POKEMON_DEX_SET.has(Number(charData.dex || charData.id));

    return {
      group: holder,
      modelRoot: gltfScene,
      animations: anims,
      audit: {
        clips: anims.map((c) => c.name),
        hasSkinned: isRigged.hasSkinned,
        bones: isRigged.bones,
        limbSample: isRigged.limbNodes.slice(0, 8),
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
      return this._cloneLoaded(this.cache.get(cacheKey), charData);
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

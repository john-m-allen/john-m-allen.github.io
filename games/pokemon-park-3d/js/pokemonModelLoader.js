// Asynchronous Draco-GLB Model Loader, Pose Normalizer, Procedural Animator & Persistent Cache
// Streams official 3D .glb assets from Pokemon-3D-api/assets into CacheStorage with seamless animation for all 202 species.
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const DRACOLoader = root.DRACOLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.ParkRules;

  if (!THREE || !GLTFLoader || !DRACOLoader || !SkeletonUtils || !Rules) {
    return;
  }

  const MODEL_CACHE_NAME = 'pokepark-models-v1';

  const dracoLoader = new DRACOLoader();
  const dracoBaseUrl = new URL('./vendor/draco/', root.location.href).href;
  dracoLoader.setDecoderPath(dracoBaseUrl);
  dracoLoader.preload();

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setCrossOrigin('anonymous');

  const pendingCache = new Map();
  const resolvedCache = new Map();
  const _tmpRgb = { r: 0, g: 0, b: 0 };
  const _tmpColor = new THREE.Color();

  // Reusable scratch objects for bone transforms & per-frame animation
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vC = new THREE.Vector3();
  const _vLocal = new THREE.Vector3();
  const _vPivot = new THREE.Vector3();
  const _qParent = new THREE.Quaternion();
  const _qParentInv = new THREE.Quaternion();
  const _qWorldDelta = new THREE.Quaternion();
  const _qLocalDelta = new THREE.Quaternion();
  const _mToScene = new THREE.Matrix4();
  const _mToMesh = new THREE.Matrix4();
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _worldRight = new THREE.Vector3(1, 0, 0);
  const _worldForward = new THREE.Vector3(0, 0, 1);
  const _eulerTmp = new THREE.Euler();

  const STATIC_TPOSE_IDS = new Set([
    'vigoroth',
    'electabuzz',
    'politoed',
    'braixen',
    'treecko',
    'tangrowth',
    'reuniclus',
    'snorlax',
    'granbull',
    'audino',
    'obstagoon',
    'annihilape',
    'nidoqueen',
    'poliwrath',
    'swampert',
    'blaziken',
    'delphox',
    'raboot',
    'thwackey',
    'crocalor',
    'melmetal',
  ]);

  let modelCachePromise = null;
  function openModelCache() {
    if (modelCachePromise) return modelCachePromise;
    if (typeof root.caches === 'undefined' || !root.caches || typeof root.caches.open !== 'function') {
      return Promise.resolve(null);
    }
    modelCachePromise = root.caches.open(MODEL_CACHE_NAME).catch(() => null);
    return modelCachePromise;
  }

  function parseGlbArrayBuffer(buffer) {
    return new Promise((resolve, reject) => {
      gltfLoader.parse(
        buffer,
        '',
        (gltf) => resolve(gltf),
        (err) => reject(err)
      );
    });
  }

  async function fetchAndCacheGlbBuffer(url) {
    const cache = await openModelCache();
    if (cache) {
      try {
        const cachedResp = await cache.match(url);
        if (cachedResp && cachedResp.ok) {
          return await cachedResp.arrayBuffer();
        }
      } catch {
        // Fall through to network
      }
    }

    const resp = await fetch(url, { mode: 'cors' });
    if (!resp || !resp.ok) {
      throw new Error(`HTTP ${resp ? resp.status : 'error'} loading ${url}`);
    }
    if (cache) {
      try {
        await cache.put(url, resp.clone());
      } catch {
        // Ignore storage quota errors
      }
    }
    return await resp.arrayBuffer();
  }

  function loadGlbTemplate(url) {
    if (resolvedCache.has(url)) {
      return Promise.resolve(resolvedCache.get(url));
    }
    if (pendingCache.has(url)) {
      return pendingCache.get(url);
    }
    const promise = (async () => {
      try {
        const buffer = await fetchAndCacheGlbBuffer(url);
        const gltf = await parseGlbArrayBuffer(buffer);
        resolvedCache.set(url, gltf);
        return gltf;
      } finally {
        pendingCache.delete(url);
      }
    })();
    pendingCache.set(url, promise);
    return promise;
  }

  const textureAlphaCache = typeof WeakMap === 'function' ? new WeakMap() : null;

  function textureHasTransparency(tex) {
    if (!tex || !tex.image || typeof document === 'undefined') return true;
    if (textureAlphaCache && textureAlphaCache.has(tex)) {
      return textureAlphaCache.get(tex);
    }
    let hasAlpha = true;
    try {
      const img = tex.image;
      const w = Math.min(24, img.width || 0);
      const h = Math.min(24, img.height || 0);
      if (w > 0 && h > 0) {
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          hasAlpha = false;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 245) {
              hasAlpha = true;
              break;
            }
          }
        }
      }
    } catch {
      hasAlpha = true;
    }
    if (textureAlphaCache) textureAlphaCache.set(tex, hasAlpha);
    return hasAlpha;
  }

  function cloneAndStyleMaterial(mat, species, isDark, needsShinyTint, isLight) {
    if (!mat || typeof mat.clone !== 'function') return mat;
    const cloned = mat.clone();

    if (cloned.transparent && cloned.opacity >= 0.99 && cloned.map && !textureHasTransparency(cloned.map)) {
      cloned.transparent = false;
      cloned.depthWrite = true;
    } else if (cloned.transparent) {
      cloned.alphaTest = Math.max(cloned.alphaTest || 0, 0.02);
      if (/fire|flame/i.test(cloned.name || '')) {
        if (cloned.emissive && cloned.emissive.r === 0 && cloned.emissive.g === 0 && cloned.emissive.b === 0) {
          cloned.emissive.set('#f97316');
          cloned.emissiveIntensity = 0.24;
        }
        cloned.userData = Object.assign({}, cloned.userData, { isTranslucentFx: true });
      } else {
        // Transparent overlay decals (e.g. Wartortle Iris1) must render cleanly over coplanar sclera without z-fighting
        cloned.polygonOffset = true;
        cloned.polygonOffsetFactor = -4;
        cloned.polygonOffsetUnits = -4;
        if (typeof cloned.metalness === 'number') {
          cloned.metalness = Math.min(cloned.metalness, 0.05);
        }
        if (typeof cloned.roughness === 'number') {
          cloned.roughness = Math.max(cloned.roughness, 0.35);
        }
        cloned.userData = Object.assign({}, cloned.userData, { isTranslucentOverlay: true });
      }
    }

    if (
      cloned.map &&
      /eye|iris/i.test(cloned.map.name || cloned.name || '') &&
      typeof cloned.metalness === 'number'
    ) {
      cloned.metalness = Math.min(cloned.metalness, 0.05);
      if (typeof cloned.roughness === 'number') {
        cloned.roughness = Math.max(cloned.roughness, 0.38);
      }
    }

    if (needsShinyTint && cloned.color) {
      cloned.color.offsetHSL(0.18, 0.1, 0.04);
      if (species && species.shinyBody) {
        _tmpColor.set(species.shinyBody);
        cloned.color.lerp(_tmpColor, 0.25);
      }
    }

    if (isDark && cloned.color) {
      cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
      cloned.color.setRGB(_tmpRgb.r * 0.7, _tmpRgb.g * 0.7, _tmpRgb.b * 0.7, THREE.SRGBColorSpace);
      if (cloned.emissive) {
        cloned.emissive.set('#3b0764');
        cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity || 0, 0.22);
      }
    } else if (isLight && cloned.color) {
      cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
      cloned.color.setRGB(
        Math.min(1, _tmpRgb.r * 1.12 + 0.04),
        Math.min(1, _tmpRgb.g * 1.12 + 0.04),
        Math.min(1, _tmpRgb.b * 1.12 + 0.03),
        THREE.SRGBColorSpace
      );
      if (cloned.emissive) {
        cloned.emissive.set('#fef3c7');
        cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity || 0, 0.22);
      }
    }

    if (typeof cloned.envMapIntensity === 'number') {
      cloned.envMapIntensity = Math.max(cloned.envMapIntensity, 0.65);
    }
    cloned.needsUpdate = true;
    return cloned;
  }

  function updateSkinnedBounds(obj) {
    obj.updateMatrixWorld(true);
    obj.traverse((child) => {
      if (child.isMesh) {
        if (child.isSkinnedMesh && child.skeleton) {
          for (const bone of child.skeleton.bones) {
            bone.updateMatrixWorld(true);
          }
          child.skeleton.update();
        }
        if (child.geometry && typeof child.geometry.computeBoundingBox === 'function') {
          child.geometry.computeBoundingBox();
        }
        if (typeof child.computeBoundingBox === 'function') {
          child.computeBoundingBox();
        }
      }
    });
    obj.updateMatrixWorld(true);
  }

  function clipHasRealMotion(clip) {
    if (!clip || !Array.isArray(clip.tracks) || clip.tracks.length === 0) return false;
    if (!(clip.duration > 0.05)) return false;

    let maxTimes = 0;
    let maxSpan = 0;
    for (let t = 0; t < clip.tracks.length; t++) {
      const track = clip.tracks[t];
      if (!track || !track.times || !track.values) continue;
      if (track.times.length > maxTimes) maxTimes = track.times.length;
      if (track.times.length < 2) continue;

      const stride = typeof track.getValueSize === 'function' ? track.getValueSize() : 1;
      const vals = track.values;
      if (stride <= 0 || vals.length < stride * 2) continue;

      for (let c = 0; c < stride; c++) {
        let minV = Infinity;
        let maxV = -Infinity;
        for (let idx = c; idx < vals.length; idx += stride) {
          const v = vals[idx];
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        const span = maxV - minV;
        if (span > maxSpan) maxSpan = span;
      }
      if (maxTimes >= 3 && maxSpan > 0.008) {
        return true;
      }
    }
    return maxTimes >= 3 && maxSpan > 0.005;
  }

  function canonBoneName(name) {
    if (!name || typeof name !== 'string') return '';
    return name
      .replace(/^\d+[\s_]+/, '')
      .replace(/^pm\d+_\d+_\d+_/, '')
      .replace(/_\d+$/, '')
      .trim();
  }

  function getBoneList(rootObj) {
    const bones = [];
    const seen = new Set();
    rootObj.traverse((node) => {
      if (node.isSkinnedMesh && node.skeleton && Array.isArray(node.skeleton.bones)) {
        for (const b of node.skeleton.bones) {
          if (b && !seen.has(b)) {
            seen.add(b);
            bones.push(b);
          }
        }
      } else if (node.isBone && !seen.has(node)) {
        seen.add(node);
        bones.push(node);
      }
    });
    return bones;
  }

  function getChainChild(bone, preferredPat) {
    if (!bone || !bone.children || bone.children.length === 0) return null;
    if (preferredPat) {
      for (const c of bone.children) {
        if (c && c.isBone && preferredPat.test(canonBoneName(c.name))) {
          return c;
        }
      }
    }
    for (const c of bone.children) {
      if (c && c.isBone && !/finger|toe|sub|feeler|foot|leg|thigh|hip/i.test(canonBoneName(c.name))) {
        return c;
      }
    }
    for (const c of bone.children) {
      if (c && c.isBone && !/finger|toe|sub/i.test(canonBoneName(c.name))) {
        return c;
      }
    }
    for (const c of bone.children) {
      if (c && c.isBone) return c;
    }
    return null;
  }

  function applyWorldQuatDeltaToBone(bone, worldDeltaQuat) {
    if (!bone) return;
    if (bone.parent) {
      bone.parent.getWorldQuaternion(_qParent);
      _qParentInv.copy(_qParent).invert();
      _qLocalDelta.copy(_qParentInv).multiply(worldDeltaQuat).multiply(_qParent);
      bone.quaternion.premultiply(_qLocalDelta);
    } else {
      bone.quaternion.premultiply(worldDeltaQuat);
    }
    bone.updateMatrixWorld(true);
  }

  function rotateBoneAroundWorldAxis(bone, worldAxis, angleRad) {
    if (!bone || Math.abs(angleRad) < 1e-5) return;
    _qWorldDelta.setFromAxisAngle(worldAxis, angleRad);
    applyWorldQuatDeltaToBone(bone, _qWorldDelta);
  }

  function alignBoneToWorldDir(bone, childBone, targetWorldDir, blend) {
    if (!bone || !childBone) return false;
    bone.getWorldPosition(_vA);
    childBone.getWorldPosition(_vB);
    _vB.sub(_vA);
    if (_vB.lengthSq() < 1e-6) return false;
    _vB.normalize();
    _vC.copy(targetWorldDir).normalize();
    const dot = Math.max(-1, Math.min(1, _vB.dot(_vC)));
    if (dot > 0.998) return false;
    if (dot < -0.998) {
      _qWorldDelta.setFromAxisAngle(_worldRight, Math.PI * (blend === undefined ? 1 : blend));
    } else {
      _qWorldDelta.setFromUnitVectors(_vB, _vC);
      if (blend !== undefined && blend < 1) {
        _qParentInv.identity().slerp(_qWorldDelta, blend);
        _qWorldDelta.copy(_qParentInv);
      }
    }
    applyWorldQuatDeltaToBone(bone, _qWorldDelta);
    return true;
  }

  function cleanupMeshArtifacts(clonedScene, species) {
    const id = species ? species.id : '';
    const isMarshadow = id === 'marshadow' || id === 'mega-marshadow';
    const isDelphox = id === 'delphox' || id === 'mega-delphox';
    const isBraixen = id === 'braixen';
    const toRemove = [];

    clonedScene.traverse((child) => {
      const nodeName = child.name || '';
      const parentName = child.parent && child.parent.name ? child.parent.name : '';

      if (isDelphox && (/^Delphox_Stick/i.test(nodeName) || /^Delphox_Stick/i.test(parentName))) {
        toRemove.push(child);
        return;
      }

      if (!child.isMesh) return;
      const matNames = Array.isArray(child.material)
        ? child.material.map((m) => (m && m.name) || '')
        : [child.material && child.material.name ? child.material.name : ''];

      if (isMarshadow) {
        if (
          nodeName === 'Object_39' ||
          nodeName === 'Object_2' ||
          matNames.some((n) => /^Material\.003$/i.test(n))
        ) {
          toRemove.push(child);
        }
      }

      if (isBraixen) {
        if (
          nodeName === 'Object_23' ||
          matNames.some((n) => /^Material_147$/i.test(n))
        ) {
          toRemove.push(child);
        } else if (
          nodeName === 'Object_22' ||
          matNames.some((n) => /^Material_146/i.test(n))
        ) {
          child.userData.ignoreBoundsMinY = true;
        }
      }
    });

    for (const node of toRemove) {
      if (node.parent) {
        node.parent.remove(node);
      }
    }
  }

  const WINGED_SPECIES_IDS = new Set([
    'charizard',
    'butterfree',
    'beedrill',
    'spearow',
    'fearow',
    'golbat',
    'venomoth',
    'articuno',
    'zapdos',
    'moltres',
    'dragonite',
    'aerodactyl',
    'lugia',
    'ho-oh',
    'skarmory',
    'mega-skarmory',
    'flygon',
    'salamence',
    'latios',
    'latias',
    'noivern',
    'pikipek',
    'trumbeak',
    'toucannon',
    'naganadel',
    'poipole',
  ]);

  function hasTrueWings(species) {
    if (!species) return false;
    return (
      species.archetype === 'avian' ||
      species.archetype === 'bird' ||
      WINGED_SPECIES_IDS.has(species.id)
    );
  }

  function collectSkeletonRig(clonedScene, species) {
    const bones = getBoneList(clonedScene);
    if (bones.length === 0) return null;

    clonedScene.updateMatrixWorld(true);
    const rig = {
      bones,
      spineBones: [],
      tailBones: [],
      neckBone: null,
      headBone: null,
      leftArmRoots: [],
      rightArmRoots: [],
      leftForeArms: [],
      rightForeArms: [],
      leftUpperArmRoots: [],
      rightUpperArmRoots: [],
      leftUpperForeArms: [],
      rightUpperForeArms: [],
      leftWingBones: [],
      rightWingBones: [],
      leftLegs: [],
      rightLegs: [],
    };

    const style = Rules.classifyProceduralMotionStylePure
      ? Rules.classifyProceduralMotionStylePure(species)
      : 'biped';
    const id = species ? species.id : '';

    // Overall skeleton bounding box for geometric fallback (handles garbled bone names like Manaphy)
    const skelBox = new THREE.Box3();
    for (const b of bones) {
      b.getWorldPosition(_vA);
      skelBox.expandByPoint(_vA);
    }
    const skelCenterX = (skelBox.min.x + skelBox.max.x) * 0.5;
    const skelWidth = Math.max(0.001, skelBox.max.x - skelBox.min.x);
    const skelHeight = Math.max(0.001, skelBox.max.y - skelBox.min.y);

    const sortBySuffixNum = (a, b) => {
      const ma = canonBoneName(a.name).match(/(\d+)$/);
      const mb = canonBoneName(b.name).match(/(\d+)$/);
      return (ma ? parseInt(ma[1], 10) : 0) - (mb ? parseInt(mb[1], 10) : 0);
    };

    for (const b of bones) {
      const cn = canonBoneName(b.name);
      if (/^Spine\d*$/i.test(cn)) {
        rig.spineBones.push(b);
      } else if (/^Tail([A-Z]?\d*)$/i.test(cn)) {
        rig.tailBones.push(b);
      } else if (/^(PG_)?Neck\d*$/i.test(cn) && !rig.neckBone) {
        rig.neckBone = b;
      } else if (/^Head\d*$/i.test(cn) && !rig.headBone) {
        rig.headBone = b;
      } else if (id === 'machamp' && /^L(Shoulder|Arm)2$/i.test(cn)) {
        rig.leftUpperArmRoots.push(b);
      } else if (id === 'machamp' && /^R(Shoulder|Arm)2$/i.test(cn)) {
        rig.rightUpperArmRoots.push(b);
      } else if (id === 'machamp' && /^LForeArm2$/i.test(cn)) {
        rig.leftUpperForeArms.push(b);
      } else if (id === 'machamp' && /^RForeArm2$/i.test(cn)) {
        rig.rightUpperForeArms.push(b);
      } else if (/^((L|Left_?)(Shoulder|Upper_?Arm|Arm|Clavicle)\d*)$/i.test(cn)) {
        rig.leftArmRoots.push(b);
      } else if (/^((R|Right_?)(Shoulder|Upper_?Arm|Arm|Clavicle)\d*)$/i.test(cn)) {
        rig.rightArmRoots.push(b);
      } else if (/^((L|Left_?)(Fore_?arm|Lower_?Arm)\d*)$/i.test(cn)) {
        rig.leftForeArms.push(b);
      } else if (/^((R|Right_?)(Fore_?arm|Lower_?Arm)\d*)$/i.test(cn)) {
        rig.rightForeArms.push(b);
      } else if (id === 'deoxys' && /^(tr)?LFeeler[AB]1$/i.test(cn)) {
        rig.leftArmRoots.push(b);
      } else if (id === 'deoxys' && /^(tr)?RFeeler[AB]1$/i.test(cn)) {
        rig.rightArmRoots.push(b);
      } else if (/^((L|Left_?)(Thigh|HindLeg|FrontLeg|Leg)\d*)$/i.test(cn)) {
        rig.leftLegs.push(b);
      } else if (/^((R|Right_?)(Thigh|HindLeg|FrontLeg|Leg)\d*)$/i.test(cn)) {
        rig.rightLegs.push(b);
      } else if (id === 'butterfree' && /^LFeelerC1$/i.test(cn)) {
        rig.leftWingBones.push(b);
      } else if (id === 'butterfree' && /^RFeelerC1$/i.test(cn)) {
        rig.rightWingBones.push(b);
      }
    }

    rig.spineBones.sort(sortBySuffixNum);
    rig.tailBones.sort(sortBySuffixNum);

    if (style === 'flyer' && hasTrueWings(species)) {
      if (rig.leftWingBones.length === 0 && rig.leftArmRoots.length > 0) {
        rig.leftWingBones.push(...rig.leftArmRoots);
      }
      if (rig.rightWingBones.length === 0 && rig.rightArmRoots.length > 0) {
        rig.rightWingBones.push(...rig.rightArmRoots);
      }
    }

    // Geometric lateral arm detection if named detector found nothing (e.g. garbled Shift-JIS names on Manaphy)
    if (
      rig.leftArmRoots.length === 0 &&
      rig.rightArmRoots.length === 0 &&
      rig.leftWingBones.length === 0 &&
      style !== 'cobra' &&
      style !== 'caterpillar' &&
      style !== 'skyserpent'
    ) {
      for (const b of bones) {
        const child = getChainChild(b);
        if (!child) continue;
        b.getWorldPosition(_vA);
        child.getWorldPosition(_vB);
        _vC.copy(_vB).sub(_vA);
        const segLen = _vC.length();
        if (segLen < skelWidth * 0.04) continue;
        _vC.divideScalar(segLen);
        const relY = (_vA.y - skelBox.min.y) / skelHeight;
        const offX = _vA.x - skelCenterX;
        const parentName = b.parent ? canonBoneName(b.parent.name) : '';
        if (
          relY > 0.35 &&
          relY < 0.85 &&
          Math.abs(_vC.x) > 0.65 &&
          Math.abs(_vC.y) < 0.42 &&
          Math.abs(offX) >= skelWidth * 0.05 &&
          Math.abs(offX) <= skelWidth * 0.32 &&
          !/Arm|Shoulder/i.test(parentName)
        ) {
          if (offX > 0) {
            if (!rig.leftArmRoots.some((x) => x.children.includes(b))) {
              rig.leftArmRoots.push(b);
            }
          } else {
            if (!rig.rightArmRoots.some((x) => x.children.includes(b))) {
              rig.rightArmRoots.push(b);
            }
          }
        }
      }
    }

    return rig;
  }

  function applyProceduralSkeletonRestPose(clonedScene, species, rig) {
    if (!rig || !species) return;
    const style = Rules.classifyProceduralMotionStylePure
      ? Rules.classifyProceduralMotionStylePure(species)
      : 'biped';
    const id = species.id;

    clonedScene.updateMatrixWorld(true);

    // 1. Serpents (Ekans / Arbok): Coil tail horizontally in a snake spiral, arch cobra hood facing +Z
    if (style === 'cobra') {
      const tailRoot = rig.tailBones[0];
      if (tailRoot) {
        const tailChild = getChainChild(tailRoot, /^Tail/i);
        if (tailChild) {
          tailRoot.getWorldPosition(_vA);
          tailChild.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (_vB.y < -0.45 || Math.abs(_vB.y) > 0.6) {
            alignBoneToWorldDir(tailRoot, tailChild, new THREE.Vector3(0, 0.02, -1), 1.0);
          }
        }
      }
      for (let i = 1; i < rig.tailBones.length; i++) {
        const tb = rig.tailBones[i];
        const yawStep = 0.42 - Math.min(0.14, i * 0.008);
        rotateBoneAroundWorldAxis(tb, _worldUp, yawStep);
        rotateBoneAroundWorldAxis(tb, _worldRight, i === 1 ? -0.14 : 0.01);
      }

      if (rig.spineBones.length > 0) {
        const s0 = rig.spineBones[0];
        const s0Child = getChainChild(s0, /^Spine|^Neck|^Head/i);
        if (s0Child) {
          s0.getWorldPosition(_vA);
          s0Child.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (_vB.y > 0.72) {
            alignBoneToWorldDir(s0, s0Child, new THREE.Vector3(0, 0.68, 0.73), 1.0);
          }
        }
        const n = rig.spineBones.length;
        for (let i = 1; i < n; i++) {
          const sb = rig.spineBones[i];
          const frac = i / Math.max(1, n - 1);
          const pitch = frac < 0.55 ? -0.12 : 0.06;
          rotateBoneAroundWorldAxis(sb, _worldRight, pitch);
          rotateBoneAroundWorldAxis(sb, _worldUp, Math.sin(i * 0.8) * 0.08);
        }
      }
      if (rig.neckBone) {
        rotateBoneAroundWorldAxis(rig.neckBone, _worldRight, 0.14);
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, 0.16);
      }
      clonedScene.updateMatrixWorld(true);
      return;
    }

    // 2. Caterpillars (Caterpie / Weedle): Lay horizontally along Z with cute lifted head
    if (style === 'caterpillar') {
      const tailRoot = rig.tailBones[0];
      if (tailRoot) {
        const tailChild = getChainChild(tailRoot, /^Tail/i);
        if (tailChild) {
          tailRoot.getWorldPosition(_vA);
          tailChild.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (Math.abs(_vB.y) > 0.5) {
            alignBoneToWorldDir(tailRoot, tailChild, new THREE.Vector3(0, 0.05, -1), 1.0);
          }
        }
      }
      for (let i = 1; i < rig.tailBones.length; i++) {
        rotateBoneAroundWorldAxis(rig.tailBones[i], _worldUp, i % 2 === 0 ? 0.2 : -0.16);
      }
      if (rig.spineBones.length > 0) {
        const s0 = rig.spineBones[0];
        const s0Child = getChainChild(s0, /^Spine|^Head|^Neck/i);
        if (s0Child) {
          s0.getWorldPosition(_vA);
          s0Child.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (_vB.y > 0.5) {
            alignBoneToWorldDir(s0, s0Child, new THREE.Vector3(0, 0.42, 0.90), 1.0);
          }
        }
        for (let i = 1; i < rig.spineBones.length; i++) {
          rotateBoneAroundWorldAxis(rig.spineBones[i], _worldRight, -0.12);
          rotateBoneAroundWorldAxis(rig.spineBones[i], _worldUp, (i % 2 === 0 ? 1 : -1) * 0.08);
        }
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, -0.15);
      }
      clonedScene.updateMatrixWorld(true);
      return;
    }

    // 3. Sky Serpents (Rayquaza / Mega Rayquaza): Dramatic airborne 3D S-coil
    if (id === 'rayquaza' || id === 'mega-rayquaza') {
      const tailRoot = rig.tailBones[0];
      if (tailRoot) {
        const tc = getChainChild(tailRoot, /^Tail/i);
        if (tc) {
          tailRoot.getWorldPosition(_vA);
          tc.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (Math.abs(_vB.y) > 0.55) {
            alignBoneToWorldDir(tailRoot, tc, new THREE.Vector3(0, -0.18, -0.98), 1.0);
          }
        }
      }
      for (let i = 0; i < rig.tailBones.length; i++) {
        const tb = rig.tailBones[i];
        rotateBoneAroundWorldAxis(tb, _worldUp, Math.sin(i * 0.58 + 0.5) * 0.46);
        rotateBoneAroundWorldAxis(tb, _worldRight, Math.cos(i * 0.62) * 0.30);
      }
      if (rig.spineBones.length > 0) {
        const s0 = rig.spineBones[0];
        const sc = getChainChild(s0, /^Spine|^Neck/i);
        if (sc) {
          s0.getWorldPosition(_vA);
          sc.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (_vB.y > 0.72) {
            alignBoneToWorldDir(s0, sc, new THREE.Vector3(0, 0.78, 0.62), 1.0);
          } else if (_vB.y < 0.25) {
            alignBoneToWorldDir(s0, sc, new THREE.Vector3(0, 0.58, 0.81), 1.0);
          }
        }
        for (let i = 1; i < rig.spineBones.length; i++) {
          rotateBoneAroundWorldAxis(rig.spineBones[i], _worldRight, 0.24);
          rotateBoneAroundWorldAxis(rig.spineBones[i], _worldUp, Math.sin(i * 0.9) * 0.16);
        }
      }
      if (rig.neckBone) {
        rotateBoneAroundWorldAxis(rig.neckBone, _worldRight, 0.16);
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, 0.18);
      }
      clonedScene.updateMatrixWorld(true);
      return;
    }

    // 4. Winged Flyers: Elegant dihedral wing arch (instead of rigid horizontal plank)
    if (style === 'flyer' && (rig.leftWingBones.length > 0 || rig.rightWingBones.length > 0)) {
      const relaxWingSide = (wingList, sideSign) => {
        for (let i = 0; i < wingList.length; i++) {
          const wb = wingList[i];
          const child = getChainChild(wb);
          if (!child) continue;
          wb.getWorldPosition(_vA);
          child.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (Math.abs(_vB.x) > 0.45 && Math.abs(_vB.y) < 0.25) {
            rotateBoneAroundWorldAxis(wb, _worldForward, sideSign * 0.24);
          }
        }
      };
      relaxWingSide(rig.leftWingBones, 1);
      relaxWingSide(rig.rightWingBones, -1);
      clonedScene.updateMatrixWorld(true);
      return;
    }

    // 5. Bipeds & Hovering Creatures (Deoxys, Machamp, Poliwrath, Poliwhirl, Golduck, Celebi, Manaphy, etc.):
    const relaxArmList = (armRoots, foreArms, fallbackSideSign) => {
      for (let i = 0; i < armRoots.length; i++) {
        const ab = armRoots[i];
        let child = getChainChild(ab, /Arm|ForeArm|Hand|Feeler/i);
        while (child) {
          ab.getWorldPosition(_vA);
          child.getWorldPosition(_vB);
          _vB.sub(_vA);
          if (_vB.lengthSq() > 1e-4) break;
          child = getChainChild(child, /Arm|ForeArm|Hand|Feeler/i);
        }
        if (!child || _vB.lengthSq() <= 1e-4) continue;
        _vB.normalize();
        if (_vB.y <= -0.45 || Math.abs(_vB.x) < 0.24) {
          continue;
        }
        const sideSign = Math.abs(_vB.x) > 0.2 ? (_vB.x >= 0 ? 1 : -1) : fallbackSideSign;
        const lowerSpreadY = armRoots.length > 1 && i > 0 ? -0.78 : -0.84;
        const fwdZ = armRoots.length > 1 && i > 0 ? 0.36 : 0.26;
        const sideX = sideSign * (armRoots.length > 1 && i > 0 ? 0.51 : 0.47);
        alignBoneToWorldDir(ab, child, new THREE.Vector3(sideX, lowerSpreadY, fwdZ), 0.92);
      }
      for (const fb of foreArms) {
        const fChild = getChainChild(fb);
        if (!fChild) continue;
        fb.getWorldPosition(_vA);
        fChild.getWorldPosition(_vB);
        if (_vB.distanceToSquared(_vA) <= 1e-4) continue;
        _vB.sub(_vA).normalize();
        const fSide = _vB.x >= 0 ? 1 : -1;
        rotateBoneAroundWorldAxis(fb, _worldUp, -fSide * 0.36);
        rotateBoneAroundWorldAxis(fb, _worldRight, -0.22);
      }
    };

    relaxArmList(rig.leftArmRoots, rig.leftForeArms, 1);
    relaxArmList(rig.rightArmRoots, rig.rightForeArms, -1);

    // Machamp: Keep lower arms down in guard stance, lift upper arms heroically UP
    if (id === 'machamp') {
      const liftUpperArm = (upperRoots, upperForeArms, sideSign) => {
        for (const ua of upperRoots) {
          const isShoulder = /Shoulder/i.test(canonBoneName(ua.name));
          let child = getChainChild(ua, /Arm|ForeArm|Hand/i);
          while (child) {
            ua.getWorldPosition(_vA);
            child.getWorldPosition(_vB);
            _vB.sub(_vA);
            if (_vB.lengthSq() > 1e-4) break;
            child = getChainChild(child, /Arm|ForeArm|Hand/i);
          }
          if (!child || _vB.lengthSq() <= 1e-4) continue;
          const targetDir = isShoulder
            ? new THREE.Vector3(sideSign * 0.78, 0.56, -0.04)
            : new THREE.Vector3(sideSign * 0.66, 0.73, 0.18);
          alignBoneToWorldDir(ua, child, targetDir, 0.96);
        }
        for (const ufa of upperForeArms) {
          rotateBoneAroundWorldAxis(ufa, _worldForward, sideSign * 0.24);
          rotateBoneAroundWorldAxis(ufa, _worldRight, -0.32);
        }
      };
      liftUpperArm(rig.leftUpperArmRoots, rig.leftUpperForeArms, 1);
      liftUpperArm(rig.rightUpperArmRoots, rig.rightUpperForeArms, -1);
    }

    // Wartortle: Lift tail slightly so feet rest cleanly on ground & tilt head gently forward so eyes are clearly visible
    if (id === 'wartortle') {
      if (rig.tailBones.length > 0) {
        rotateBoneAroundWorldAxis(rig.tailBones[0], _worldRight, 0.45);
        for (let i = 1; i < rig.tailBones.length; i++) {
          rotateBoneAroundWorldAxis(rig.tailBones[i], _worldRight, 0.15);
        }
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, 0.24);
      }
    }

    // Pikachu fallback upright check if bind pose is lying horizontally along Z
    if (id === 'pikachu' && rig.headBone) {
      const waist = rig.bones.find((b) => /^Waist/i.test(canonBoneName(b.name)));
      if (waist) {
        waist.getWorldPosition(_vA);
        rig.headBone.getWorldPosition(_vB);
        if (_vB.y - _vA.y < 0.25) {
          const rootJoint =
            rig.bones.find((b) => /^Pikachu/i.test(b.name)) ||
            rig.bones.find((b) => /^Origin/i.test(canonBoneName(b.name))) ||
            waist;
          if (rootJoint) {
            rotateBoneAroundWorldAxis(rootJoint, _worldRight, -Math.PI * 0.5);
          }
        }
      }
    }

    if (id === 'deoxys') {
      for (const b of rig.bones) {
        const cn = canonBoneName(b.name);
        const m = cn.match(/^(?:tr)?([LR])Feeler([AB])([2-7])$/i);
        if (m) {
          const s = m[1].toUpperCase() === 'L' ? 1 : -1;
          rotateBoneAroundWorldAxis(b, _worldForward, -s * 0.08);
          rotateBoneAroundWorldAxis(b, _worldRight, -0.14);
        }
      }
    }
    clonedScene.updateMatrixWorld(true);
  }

  function relaxStaticArmTPose(clonedScene, species) {
    if (!species || !STATIC_TPOSE_IDS.has(species.id)) return;
    clonedScene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    clonedScene.traverse((c) => {
      if (c.isMesh && c.visible !== false && !c.userData.ignoreBounds && !c.userData.ignoreBoundsMinY) {
        box.expandByObject(c);
      }
    });
    if (box.isEmpty()) return;

    const width = box.max.x - box.min.x;
    const height = box.max.y - box.min.y;
    const centerX = (box.min.x + box.max.x) * 0.5;
    const centerZ = (box.min.z + box.max.z) * 0.5;

    if (width < height * 0.65) return;

    // Conservative torso shoulder boundary per body proportion
    let shoulderWidthRatio = 0.17;
    let shoulderHeightFrac = 0.62;
    let dropAngle = 0.88;
    if (species.id === 'snorlax' || species.id === 'tangrowth' || species.id === 'politoed') {
      shoulderWidthRatio = 0.22;
      shoulderHeightFrac = 0.56;
      dropAngle = species.id === 'tangrowth' ? 0.96 : 0.72;
    } else if (species.id === 'reuniclus') {
      shoulderWidthRatio = 0.20;
      shoulderHeightFrac = 0.58;
      dropAngle = 0.96;
    } else if (species.id === 'braixen' || species.id === 'treecko') {
      shoulderWidthRatio = 0.13;
      shoulderHeightFrac = 0.58;
      dropAngle = 0.85;
    }

    const shoulderX = width * shoulderWidthRatio;
    const shoulderY = box.min.y + height * shoulderHeightFrac;
    const bandYMin = box.min.y + height * 0.24;
    const bandYMax = box.min.y + height * 0.90;
    const rampSpan = Math.max(0.02, width * 0.14);

    const clonedInvRoot = clonedScene.matrixWorld.clone().invert();

    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.geometry || child.visible === false || child.userData.ignoreBounds) {
        return;
      }
      child.geometry = child.geometry.clone();
      const pos = child.geometry.attributes.position;
      if (!pos) return;

      _mToScene.multiplyMatrices(clonedInvRoot, child.matrixWorld);
      _mToMesh.copy(_mToScene).invert();

      let modified = false;
      for (let i = 0; i < pos.count; i++) {
        _vLocal.fromBufferAttribute(pos, i).applyMatrix4(_mToScene);
        const dx = _vLocal.x - centerX;
        const dxAbs = Math.abs(dx);
        if (dxAbs > shoulderX && _vLocal.y >= bandYMin && _vLocal.y <= bandYMax) {
          const blend = Math.min(1, (dxAbs - shoulderX) / rampSpan);
          const side = dx >= 0 ? 1 : -1;
          const ang = -side * dropAngle * blend;
          const yaw = -side * 0.20 * blend;

          _vPivot.set(centerX + side * shoulderX, shoulderY, centerZ);
          _vLocal.sub(_vPivot);

          // Drop around Z axis
          const c = Math.cos(ang);
          const s = Math.sin(ang);
          const rx = _vLocal.x * c - _vLocal.y * s;
          const ry = _vLocal.x * s + _vLocal.y * c;
          _vLocal.x = rx;
          _vLocal.y = ry;

          // Bring arm subtly forward (+Z) around Y axis
          const cy = Math.cos(yaw);
          const sy = Math.sin(yaw);
          const fx = _vLocal.x * cy + _vLocal.z * sy;
          const fz = -_vLocal.x * sy + _vLocal.z * cy;
          _vLocal.x = fx;
          _vLocal.z = fz;

          _vLocal.add(_vPivot).applyMatrix4(_mToMesh);
          pos.setXYZ(i, _vLocal.x, _vLocal.y, _vLocal.z);
          modified = true;
        }
      }

      if (modified) {
        pos.needsUpdate = true;
        child.geometry.computeVertexNormals();
        child.geometry.computeBoundingBox();
        child.geometry.computeBoundingSphere();
      }
    });
    clonedScene.updateMatrixWorld(true);
  }

  function createProceduralAnimator(outerGroup, bodyNode, species, rig, hasMixer) {
    const style = Rules.classifyProceduralMotionStylePure
      ? Rules.classifyProceduralMotionStylePure(species)
      : 'biped';
    const boneBaseQuats = new WeakMap();
    if (rig && Array.isArray(rig.bones)) {
      for (const b of rig.bones) {
        boneBaseQuats.set(b, b.quaternion.clone());
      }
    }

    // Seed deterministic phase offset per model instance
    let seed = 0;
    const idStr = (species && species.id) || 'poke';
    for (let i = 0; i < idStr.length; i++) {
      seed = (seed * 31 + idStr.charCodeAt(i)) % 997;
    }

    return {
      style,
      bodyNode,
      rig: hasMixer ? null : rig,
      hasMixer: Boolean(hasMixer),
      boneBaseQuats,
      baseScaleX: bodyNode.scale.x,
      baseScaleY: bodyNode.scale.y,
      baseScaleZ: bodyNode.scale.z,
      basePosX: bodyNode.position.x,
      basePosY: bodyNode.position.y,
      basePosZ: bodyNode.position.z,
      phase: (seed * 0.13) + Math.random() * 1.4,
    };
  }

  function applyProceduralAnimationFrame(outerGroup, timeSec, dt, opts) {
    if (!outerGroup || outerGroup.userData.disposed) return;

    if (outerGroup.userData.glbMixer && dt > 0) {
      outerGroup.userData.glbMixer.update(dt);
    }

    let anim = outerGroup.userData.procAnim;
    if (!anim) {
      const targetBody =
        outerGroup.getObjectByName('glbBody') || outerGroup.getObjectByName('proceduralBody');
      if (!targetBody) return;
      anim = createProceduralAnimator(
        outerGroup,
        targetBody,
        outerGroup.userData.species || null,
        null,
        Boolean(outerGroup.userData.glbMixer)
      );
      outerGroup.userData.procAnim = anim;
    }

    const t = timeSec + anim.phase + (opts && opts.phaseOffset ? opts.phaseOffset : 0);
    const isMoving = Boolean(opts && opts.isMoving);
    const disableHover = Boolean(opts && opts.disableHover);
    const moveBoost = isMoving ? 1.55 : 1.0;

    // 1. Skeletal bone animation for rigged GLBs without an active clip
    if (anim.rig && !anim.hasMixer) {
      const rig = anim.rig;
      const resetBones = (list) => {
        for (const b of list) {
          const baseQ = anim.boneBaseQuats.get(b);
          if (baseQ) b.quaternion.copy(baseQ);
        }
      };

      resetBones(rig.spineBones);
      resetBones(rig.tailBones);
      resetBones(rig.leftWingBones);
      resetBones(rig.rightWingBones);
      resetBones(rig.leftArmRoots);
      resetBones(rig.rightArmRoots);
      resetBones(rig.leftForeArms);
      resetBones(rig.rightForeArms);
      resetBones(rig.leftUpperArmRoots);
      resetBones(rig.rightUpperArmRoots);
      resetBones(rig.leftUpperForeArms);
      resetBones(rig.rightUpperForeArms);
      resetBones(rig.leftLegs);
      resetBones(rig.rightLegs);
      if (rig.neckBone) {
        const bq = anim.boneBaseQuats.get(rig.neckBone);
        if (bq) rig.neckBone.quaternion.copy(bq);
      }
      if (rig.headBone) {
        const bq = anim.boneBaseQuats.get(rig.headBone);
        if (bq) rig.headBone.quaternion.copy(bq);
      }

      if (anim.style === 'cobra' || anim.style === 'caterpillar' || anim.style === 'skyserpent') {
        const slitherSpeed = (anim.style === 'caterpillar' ? 3.8 : 3.0) * moveBoost;
        const yawAmp = anim.style === 'skyserpent' ? 0.14 : anim.style === 'caterpillar' ? 0.13 : 0.10;
        for (let i = 0; i < rig.spineBones.length; i++) {
          const sb = rig.spineBones[i];
          rotateBoneAroundWorldAxis(sb, _worldUp, Math.sin(t * slitherSpeed - i * 0.55) * yawAmp);
          rotateBoneAroundWorldAxis(sb, _worldRight, Math.cos(t * 2.4 - i * 0.45) * 0.045);
        }
        for (let i = 0; i < Math.min(rig.tailBones.length, 14); i++) {
          const tb = rig.tailBones[i];
          const tailAmp = anim.style === 'cobra' ? 0.055 : 0.14;
          rotateBoneAroundWorldAxis(tb, _worldUp, Math.sin(t * slitherSpeed + i * 0.52) * tailAmp);
          if (anim.style === 'skyserpent') {
            rotateBoneAroundWorldAxis(tb, _worldRight, Math.cos(t * 2.6 + i * 0.5) * 0.08);
          }
        }
      } else {
        // Biped / Quadruped / Flyer spine breath & head look
        for (let i = 0; i < rig.spineBones.length; i++) {
          rotateBoneAroundWorldAxis(
            rig.spineBones[i],
            _worldRight,
            Math.sin(t * 2.5 + i * 0.3) * 0.045
          );
        }
        for (let i = 0; i < Math.min(rig.tailBones.length, 6); i++) {
          rotateBoneAroundWorldAxis(
            rig.tailBones[i],
            _worldUp,
            Math.sin(t * 3.1 - i * 0.45) * 0.10 * moveBoost
          );
        }
      }

      if (rig.neckBone) {
        rotateBoneAroundWorldAxis(rig.neckBone, _worldRight, Math.sin(t * 2.2) * 0.055);
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldUp, Math.sin(t * 1.15) * 0.11);
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, Math.sin(t * 2.3 + 0.5) * 0.055);
      }

      // Wing flapping for winged birds/moths/dragons
      if (rig.leftWingBones.length > 0 || rig.rightWingBones.length > 0) {
        const flap = Math.sin(t * 6.4) * 0.42;
        for (const lwb of rig.leftWingBones) {
          rotateBoneAroundWorldAxis(lwb, _worldForward, flap);
        }
        for (const rwb of rig.rightWingBones) {
          rotateBoneAroundWorldAxis(rwb, _worldForward, -flap);
        }
      }

      // Natural arm sway + walk stride (skip clavicle/shoulder parent if Arm child is also present)
      const armAmp = isMoving ? 0.32 : 0.085;
      const armSpeed = isMoving ? 7.0 : 2.5;
      const hasLeftArmChild = rig.leftArmRoots.some((b) => /^Arm/i.test(canonBoneName(b.name)));
      const hasRightArmChild = rig.rightArmRoots.some((b) => /^Arm/i.test(canonBoneName(b.name)));
      for (const la of rig.leftArmRoots) {
        if (anim.leftArmRootsSkipWing && rig.leftWingBones.includes(la)) continue;
        if (rig.leftWingBones.includes(la)) continue;
        if (hasLeftArmChild && /Shoulder/i.test(canonBoneName(la.name))) continue;
        rotateBoneAroundWorldAxis(la, _worldRight, Math.sin(t * armSpeed) * armAmp);
        rotateBoneAroundWorldAxis(la, _worldForward, Math.sin(t * 2.1) * 0.04);
      }
      for (const ra of rig.rightArmRoots) {
        if (rig.rightWingBones.includes(ra)) continue;
        if (hasRightArmChild && /Shoulder/i.test(canonBoneName(ra.name))) continue;
        rotateBoneAroundWorldAxis(ra, _worldRight, -Math.sin(t * armSpeed) * armAmp);
        rotateBoneAroundWorldAxis(ra, _worldForward, -Math.sin(t * 2.1) * 0.04);
      }

      // Machamp upper flexed arms gentle victory pump
      for (const lua of rig.leftUpperArmRoots) {
        if (/Shoulder/i.test(canonBoneName(lua.name))) continue;
        rotateBoneAroundWorldAxis(lua, _worldForward, Math.sin(t * 2.8) * 0.11 * moveBoost);
        rotateBoneAroundWorldAxis(lua, _worldRight, Math.cos(t * 2.3) * 0.08);
      }
      for (const rua of rig.rightUpperArmRoots) {
        if (/Shoulder/i.test(canonBoneName(rua.name))) continue;
        rotateBoneAroundWorldAxis(rua, _worldForward, -Math.sin(t * 2.8) * 0.11 * moveBoost);
        rotateBoneAroundWorldAxis(rua, _worldRight, Math.cos(t * 2.3 + 0.4) * 0.08);
      }

      if (isMoving) {
        const stride = Math.sin(t * 7.0) * 0.28;
        for (const ll of rig.leftLegs) {
          rotateBoneAroundWorldAxis(ll, _worldRight, stride);
        }
        for (const rl of rig.rightLegs) {
          rotateBoneAroundWorldAxis(rl, _worldRight, -stride);
        }
      }

      anim.bodyNode.updateMatrixWorld(true);
    }

    // 2. Grounded breathing squash-stretch & hover/sway on bodyNode (drives 0-bone static GLBs & procedural meshes!)
    if (!anim.hasMixer) {
      const body = anim.bodyNode;
      const isBlob = anim.style === 'blob';
      const isQuad = anim.style === 'quadruped';
      const breathSpeed = anim.style === 'flyer' ? 3.2 : isBlob ? 3.4 : 2.6;
      const breathWave = Math.sin(t * breathSpeed);
      const breathY = isBlob
        ? breathWave * (isMoving ? 0.085 : 0.055)
        : breathWave * (anim.rig ? 0.022 : isQuad ? 0.036 : 0.044);
      const breathXZ = isBlob
        ? -breathY * 0.65
        : -breathWave * (anim.rig ? 0.012 : 0.024);

      body.scale.set(
        anim.baseScaleX * (1 + breathXZ),
        anim.baseScaleY * (1 + breathY),
        anim.baseScaleZ * (1 + breathXZ)
      );

      let hoverY = 0;
      if (!disableHover && (anim.style === 'flyer' || anim.style === 'skyserpent')) {
        hoverY = 0.09 + Math.sin(t * 2.7) * 0.075;
      } else if (!disableHover && isBlob && isMoving) {
        hoverY = Math.abs(Math.sin(t * 5.2)) * 0.085;
      }

      // Pin baseOffsetY proportional to scaleY so grounded feet never sink below or float above y = 0
      body.position.set(
        anim.basePosX + (isMoving ? Math.sin(t * 6.5) * 0.022 : 0),
        anim.basePosY * (1 + breathY) + hoverY,
        anim.basePosZ
      );

      if (anim.style === 'cobra' || anim.style === 'caterpillar') {
        body.rotation.y = Math.sin(t * 2.6 * moveBoost) * 0.085;
        body.rotation.z = Math.sin(t * 2.6 * moveBoost) * 0.035;
        body.rotation.x = Math.sin(t * 1.9) * 0.03;
      } else if (anim.style === 'flyer' || anim.style === 'skyserpent') {
        body.rotation.y = Math.sin(t * 1.5) * 0.065;
        body.rotation.z = Math.sin(t * 2.1) * 0.045;
        body.rotation.x = Math.sin(t * 2.7) * 0.04;
      } else if (isQuad) {
        body.rotation.y = Math.sin(t * 1.6) * 0.05;
        body.rotation.z = Math.sin(t * (isMoving ? 6.8 : 2.1)) * (isMoving ? 0.042 : 0.018);
        body.rotation.x = Math.sin(t * (isMoving ? 6.8 : 2.4)) * (isMoving ? 0.05 : 0.022);
      } else if (isBlob) {
        body.rotation.y = Math.sin(t * 1.8) * 0.08;
        body.rotation.z = Math.sin(t * 3.1) * (isMoving ? 0.08 : 0.045);
        body.rotation.x = Math.cos(t * 2.9) * 0.045;
      } else {
        body.rotation.y = Math.sin(t * 1.4) * 0.055;
        body.rotation.z = Math.sin(t * (isMoving ? 6.5 : 2.2)) * (isMoving ? 0.055 : 0.028);
        body.rotation.x = Math.sin(t * 2.6) * 0.03;
      }
    }
  }

  function instantiateNormalizedGlb(gltf, species, spec, isDark, options) {
    const clonedScene = SkeletonUtils.clone(gltf.scene);
    const glbMaterials = [];
    const isLight = Boolean(options && options.isLight);

    clonedScene.traverse((child) => {
      if (child.isMesh) {
        child.frustumCulled = false;
        child.castShadow = true;
        child.receiveShadow = true;

        if (Array.isArray(child.material)) {
          child.material = child.material.map((m) => {
            const styled = cloneAndStyleMaterial(m, species, isDark, spec.needsShinyTint, isLight);
            if (styled && !glbMaterials.includes(styled)) glbMaterials.push(styled);
            if (styled && styled.userData && styled.userData.isTranslucentFx) {
              child.renderOrder = 2;
            } else if (styled && styled.userData && styled.userData.isTranslucentOverlay) {
              child.renderOrder = 3;
            }
            return styled;
          });
        } else if (child.material) {
          const styled = cloneAndStyleMaterial(child.material, species, isDark, spec.needsShinyTint, isLight);
          child.material = styled;
          if (styled) glbMaterials.push(styled);
          if (styled && styled.userData && styled.userData.isTranslucentFx) {
            child.renderOrder = 2;
          } else if (styled && styled.userData && styled.userData.isTranslucentOverlay) {
            child.renderOrder = 3;
          }
        }
      }
    });

    cleanupMeshArtifacts(clonedScene, species);

    let mixer = null;
    let pickedClipName = null;
    const animations = gltf.animations || [];
    if (animations.length > 0) {
      const activeClips = animations.filter(clipHasRealMotion);
      pickedClipName = Rules.pickBestGlbAnimationClipName(activeClips.map((c) => c.name));
      if (pickedClipName) {
        const clip = THREE.AnimationClip.findByName(activeClips, pickedClipName);
        if (clip) {
          // Guard against jumping/flipping clips (like Eevee's ArmatureAction) that vault out of the camera
          updateSkinnedBounds(clonedScene);
          const restBox = new THREE.Box3().setFromObject(clonedScene);
          const restH = Math.max(0.001, restBox.max.y - restBox.min.y);
          const savedPose = [];
          clonedScene.traverse((n) => {
            if (n.isBone) {
              savedPose.push([n, n.position.clone(), n.quaternion.clone(), n.scale.clone()]);
            }
          });

          mixer = new THREE.AnimationMixer(clonedScene);
          const action = mixer.clipAction(clip);
          if (
            typeof Rules.clipNeedsPingPongLoopPure === 'function' &&
            Rules.clipNeedsPingPongLoopPure(pickedClipName)
          ) {
            action.setLoop(THREE.LoopPingPong, Infinity);
          }
          action.play();

          let extremeJump = false;
          for (const frac of [0.25, 0.5, 0.75]) {
            mixer.setTime(clip.duration * frac);
            updateSkinnedBounds(clonedScene);
            const sb = new THREE.Box3().setFromObject(clonedScene);
            if (
              !sb.isEmpty() &&
              (sb.max.y > restBox.max.y + restH * 0.75 || sb.min.y < restBox.min.y - restH * 0.65)
            ) {
              extremeJump = true;
              break;
            }
          }

          if (extremeJump) {
            action.stop();
            mixer.uncacheRoot(clonedScene);
            mixer = null;
            for (const [b, pos, quat, sc] of savedPose) {
              b.position.copy(pos);
              b.quaternion.copy(quat);
              b.scale.copy(sc);
            }
            updateSkinnedBounds(clonedScene);
          } else {
            mixer.setTime(0.016);
          }
        }
      }
    }

    // Pikachu's 25.glb bind pose is horizontal along +Z; apply frame 0 of Impactrueno to stand upright on feet cleanly
    if (!mixer && species && species.id === 'pikachu' && animations.length > 0) {
      const standClip = animations[0];
      if (standClip) {
        const standMixer = new THREE.AnimationMixer(clonedScene);
        const standAction = standMixer.clipAction(standClip);
        standAction.play();
        standMixer.setTime(0.0);
        updateSkinnedBounds(clonedScene);
        standAction.stop();
        standMixer.uncacheRoot(clonedScene);
      }
    }

    const rig = collectSkeletonRig(clonedScene, species);
    if (!mixer) {
      if (rig && rig.bones.length > 0) {
        applyProceduralSkeletonRestPose(clonedScene, species, rig);
      } else {
        relaxStaticArmTPose(clonedScene, species);
      }
    }

    const normRoot = new THREE.Group();
    normRoot.name = 'glbBody';
    normRoot.add(clonedScene);

    updateSkinnedBounds(normRoot);

    const fitBox = new THREE.Box3();
    const minYRefBox = new THREE.Box3();
    normRoot.traverse((child) => {
      if (!child.isMesh || child.visible === false || child.userData.ignoreBounds) return;
      fitBox.expandByObject(child);
      if (!child.userData.ignoreBoundsMinY) {
        minYRefBox.expandByObject(child);
      }
    });
    if (fitBox.isEmpty()) {
      fitBox.setFromObject(normRoot);
    }
    if (!minYRefBox.isEmpty() && Number.isFinite(minYRefBox.min.y)) {
      fitBox.min.y = Math.max(fitBox.min.y, minYRefBox.min.y);
    }

    if (!fitBox.isEmpty() && Number.isFinite(fitBox.min.y) && Number.isFinite(fitBox.max.y)) {
      const scaleContext = (options && options.scaleContext) || 'overworld';
      const target = Rules.computeGlbNormalizeTarget(species, scaleContext);
      const fit = Rules.computeGlbFitTransformPure(
        fitBox.min,
        fitBox.max,
        target.targetHeight,
        target.maxHorizontalSpan
      );
      normRoot.scale.setScalar(fit.scale);
      normRoot.position.set(fit.offsetX, fit.offsetY, fit.offsetZ);
    }

    normRoot.userData.glbMaterials = glbMaterials;
    return { normRoot, mixer, rig };
  }

  function applyGlbToOuterGroup(outerGroup, gltf, species, spec, isDark, options) {
    if (!outerGroup || outerGroup.userData.disposed) return;
    const { normRoot, mixer, rig } = instantiateNormalizedGlb(gltf, species, spec, isDark, options);

    const existingProc = outerGroup.getObjectByName('proceduralBody');
    if (existingProc) {
      outerGroup.remove(existingProc);
    }
    const existingGlb = outerGroup.getObjectByName('glbBody');
    if (existingGlb) {
      outerGroup.remove(existingGlb);
    }

    outerGroup.add(normRoot);
    outerGroup.userData.isGlb = true;
    outerGroup.userData.species = species;
    outerGroup.userData.glbMixer = mixer;
    outerGroup.userData.glbMaterials = normRoot.userData.glbMaterials;
    outerGroup.userData.glbFacingCheck = true;
    outerGroup.userData.procAnim = createProceduralAnimator(
      outerGroup,
      normRoot,
      species,
      rig,
      Boolean(mixer)
    );

    if (!mixer) {
      applyProceduralAnimationFrame(outerGroup, 0.25, 0, { disableHover: true });
    }

    if (options && typeof options.onGlbReady === 'function') {
      options.onGlbReady(outerGroup);
    }
  }

  function upgradePokemonGroup(outerGroup, species, isShiny, isDark, options) {
    if (!outerGroup || !species) return;
    outerGroup.userData.species = species;
    const spec = Rules.getPokemonGlbSpec(species.id, Boolean(isShiny));
    if (!spec) return;

    if (resolvedCache.has(spec.url)) {
      applyGlbToOuterGroup(
        outerGroup,
        resolvedCache.get(spec.url),
        species,
        spec,
        Boolean(isDark),
        options
      );
      return;
    }

    loadGlbTemplate(spec.url)
      .then((gltf) => {
        applyGlbToOuterGroup(outerGroup, gltf, species, spec, Boolean(isDark), options);
      })
      .catch(() => {
        // Keep animated procedural placeholder if offline or request fails
      });
  }

  let lazyPreloadStarted = false;
  let lazyPreloadStop = false;

  function buildLazyUrlQueue(speciesList) {
    const list = Array.isArray(speciesList) ? speciesList : [];
    const seen = new Set();
    const urls = [];
    const pushUrl = (id, isShiny) => {
      const spec = Rules.getPokemonGlbSpec(id, isShiny);
      if (!spec || !spec.url || seen.has(spec.url)) return;
      seen.add(spec.url);
      urls.push(spec.url);
    };

    for (const s of list) {
      if (s && s.isOriginal50 && !s.isMega) pushUrl(s.id, false);
    }
    for (const s of list) {
      if (s && s.isMega) pushUrl(s.id, false);
    }
    for (const s of list) {
      if (s && !s.isOriginal50 && !s.isMega) pushUrl(s.id, false);
    }
    for (const s of list) {
      if (s && (s.hasShinyGlb || s.isMega)) pushUrl(s.id, true);
    }
    return urls;
  }

  function startLazyPreload(speciesList, isBusyFn) {
    if (lazyPreloadStarted) return;
    lazyPreloadStarted = true;
    lazyPreloadStop = false;

    const urls = buildLazyUrlQueue(speciesList);
    if (urls.length === 0) return;

    const sleep = (ms) => new Promise((r) => root.setTimeout(r, ms));

    (async () => {
      await sleep(2500);
      const cache = await openModelCache();
      let idx = 0;
      while (idx < urls.length && !lazyPreloadStop) {
        if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) {
          await sleep(4000);
          continue;
        }
        if (typeof isBusyFn === 'function' && isBusyFn()) {
          await sleep(1200);
          continue;
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          await sleep(2500);
          continue;
        }
        const url = urls[idx];
        idx += 1;
        try {
          if (resolvedCache.has(url) || pendingCache.has(url)) {
            continue;
          }
          if (cache) {
            const hit = await cache.match(url);
            if (hit) continue;
          }
          const resp = await fetch(url, { mode: 'cors', priority: 'low' });
          if (resp && resp.ok && cache) {
            await cache.put(url, resp);
          } else if (resp && resp.body && typeof resp.body.cancel === 'function') {
            resp.body.cancel().catch(() => {});
          }
        } catch {
          // Ignore individual background fetch issues cleanly
        }
        await sleep(240);
      }
    })();
  }

  root.PokemonModelLoader = {
    MODEL_CACHE_NAME,
    upgradePokemonGroup,
    animatePokemonGroup: applyProceduralAnimationFrame,
    preloadSpecies: (speciesId, isShiny) => {
      const spec = Rules.getPokemonGlbSpec(speciesId, Boolean(isShiny));
      if (!spec) return Promise.resolve(null);
      return loadGlbTemplate(spec.url).catch(() => null);
    },
    startLazyPreload,
    stopLazyPreload: () => {
      lazyPreloadStop = true;
    },
  };
})(window);

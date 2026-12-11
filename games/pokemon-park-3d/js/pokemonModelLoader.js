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
        const cachedResp =
          (await cache.match(url, { ignoreVary: true })) ||
          (await cache.match(url));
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

  const MAX_PARSED_TEMPLATES =
    typeof root.navigator !== 'undefined' &&
    ((root.navigator.deviceMemory && root.navigator.deviceMemory <= 4) ||
      (root.navigator.hardwareConcurrency && root.navigator.hardwareConcurrency <= 4))
      ? 12
      : 24;

  function touchResolvedCache(url, gltf) {
    if (resolvedCache.has(url)) {
      resolvedCache.delete(url);
    }
    resolvedCache.set(url, gltf);
    while (resolvedCache.size > MAX_PARSED_TEMPLATES) {
      const oldestUrl = resolvedCache.keys().next().value;
      if (!oldestUrl || oldestUrl === url) break;
      resolvedCache.delete(oldestUrl);
    }
  }

  function loadGlbTemplate(url) {
    if (resolvedCache.has(url)) {
      const hit = resolvedCache.get(url);
      touchResolvedCache(url, hit);
      return Promise.resolve(hit);
    }
    if (pendingCache.has(url)) {
      return pendingCache.get(url);
    }
    const promise = (async () => {
      try {
        const buffer = await fetchAndCacheGlbBuffer(url);
        const gltf = await parseGlbArrayBuffer(buffer);
        touchResolvedCache(url, gltf);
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

  function cloneAndStyleMaterial(mat, species, isDark, needsShinyTint, isLight, meshName) {
    if (!mat || typeof mat.clone !== 'function') return mat;
    const cloned = mat.clone();
    const spId = species ? species.id : '';
    const mName = typeof meshName === 'string' ? meshName : '';
    const matName = typeof cloned.name === 'string' ? cloned.name : '';
    const mapName = cloned.map && typeof cloned.map.name === 'string' ? cloned.map.name : '';
    const combinedNames = `${matName} ${mapName} ${mName}`;

    const isEyeMaterial =
      (/(eye|iris)/i.test(combinedNames) && !/(eyebrow|eyelash|eyelid|eye_?shadow)/i.test(combinedNames)) ||
      (spId === 'nacli' && (/^material$/i.test(matName) || /^Object_9$/i.test(mName))) ||
      (spId === 'melmetal' && (/^PaletteMaterial003$/i.test(matName) || /^Object_50$/i.test(mName)));

    const isOuterShell =
      (spId === 'solosis' && (/^green$/i.test(matName) || /^Object_16001$/i.test(mName))) ||
      (spId === 'duosion' && (/^Material\.001$/i.test(matName) || /^Object_3002$/i.test(mName))) ||
      (spId === 'reuniclus' && (/^Material\.001$/i.test(matName) || /^Object_3001$/i.test(mName))) ||
      (spId === 'araquanid' && (/^body_b_02$/i.test(matName) || /^Object_26$/i.test(mName))) ||
      (spId === 'flygon' && (/^body_b_01$/i.test(matName) || /^Object_138$/i.test(mName)));

    if (isOuterShell) {
      cloned.transparent = true;
      cloned.opacity = spId === 'flygon' || spId === 'araquanid' ? 0.15 : 0.18;
      cloned.depthWrite = false;
      if (typeof cloned.metalness === 'number') {
        cloned.metalness = Math.min(cloned.metalness, 0.05);
      }
      if (typeof cloned.roughness === 'number') {
        cloned.roughness = Math.min(cloned.roughness, 0.25);
      }
      cloned.userData = Object.assign({}, cloned.userData, { isOuterShellOverlay: true });
    } else if (cloned.transparent && cloned.opacity >= 0.99 && cloned.map && !textureHasTransparency(cloned.map)) {
      cloned.transparent = false;
      cloned.depthWrite = true;
    } else if (cloned.transparent) {
      cloned.alphaTest = Math.max(cloned.alphaTest || 0, 0.02);
      if (/fire|flame/i.test(matName)) {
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

    const isSteelSpecies = Array.isArray(species && species.types) && species.types.includes('steel');
    if (
      !isEyeMaterial &&
      !isOuterShell &&
      !isSteelSpecies &&
      spId !== 'falinks' &&
      spId !== 'moltres' &&
      typeof cloned.metalness === 'number' &&
      cloned.metalness >= 0.75
    ) {
      cloned.metalness = 0.12;
    }

    const hadOriginalEmissive = Boolean(
      cloned.emissive &&
        (cloned.emissive.r > 0.015 || cloned.emissive.g > 0.015 || cloned.emissive.b > 0.015)
    );
    const baseEmissiveIntensity = hadOriginalEmissive ? (cloned.emissiveIntensity || 0.35) : 0;

    if (isEyeMaterial) {
      if (typeof cloned.metalness === 'number') {
        cloned.metalness = Math.min(cloned.metalness, 0.05);
      }
      if (typeof cloned.roughness === 'number') {
        cloned.roughness = Math.max(cloned.roughness, 0.35);
      }
      if (spId === 'nacli') {
        cloned.polygonOffset = true;
        cloned.polygonOffsetFactor = -6;
        cloned.polygonOffsetUnits = -6;
        cloned.userData = Object.assign({}, cloned.userData, { isTranslucentOverlay: true });
      }
      const skipEyeEmissiveGlow = spId === 'clefairy' || spId === 'clefable' || spId === 'granbull';
      const supportsEmissive = Boolean(
        cloned.emissive &&
          (cloned.isMeshStandardMaterial ||
            cloned.isMeshPhysicalMaterial ||
            cloned.isMeshPhongMaterial ||
            cloned.isMeshLambertMaterial)
      );
      if (skipEyeEmissiveGlow && cloned.emissive) {
        cloned.emissive.setRGB(0, 0, 0);
        cloned.emissiveMap = null;
        cloned.emissiveIntensity = 0;
      } else if (cloned.map && supportsEmissive) {
        cloned.emissiveMap = cloned.map;
        cloned.emissive.set(needsShinyTint ? '#fef08a' : '#ffffff');
        const minGlow = spId === 'metagross' ? 0.65 : 0.36;
        cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, minGlow);
      } else if (!cloned.map && supportsEmissive && cloned.color) {
        cloned.emissive.copy(cloned.color);
        cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, 0.28);
      }
    }

    if (needsShinyTint && cloned.color && !isEyeMaterial) {
      cloned.color.offsetHSL(0.18, 0.1, 0.04);
      if (species && species.shinyBody) {
        _tmpColor.set(species.shinyBody);
        cloned.color.lerp(_tmpColor, 0.25);
      }
    }

    if (isDark && cloned.color) {
      if (isEyeMaterial) {
        const hasGlowingEye =
          spId === 'metagross' ||
          spId === 'gengar' ||
          spId === 'ceruledge' ||
          spId === 'darkrai';
        // Match mapped eye-socket/eyelid skin patches (e.g. Venusaur Eye1) closely to the darkened face
        const eyeDarkMult = hasGlowingEye ? 0.86 : cloned.map ? 0.72 : 0.76;
        cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
        cloned.color.setRGB(
          _tmpRgb.r * eyeDarkMult,
          _tmpRgb.g * eyeDarkMult,
          _tmpRgb.b * eyeDarkMult,
          THREE.SRGBColorSpace
        );
        if (cloned.emissive && !(spId === 'clefairy' || spId === 'clefable' || spId === 'granbull')) {
          if (hasGlowingEye) {
            _tmpColor.set('#c4b5fd');
            cloned.emissive.lerp(_tmpColor, 0.45);
            cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity || 0, 0.55);
          } else if (cloned.map) {
            // Keep Dark mapped eyes + surrounding socket shading cohesive (shadow-purple tint, not pale white wash)
            cloned.emissive.set('#6d4c9c');
            cloned.emissiveIntensity = 0.26;
          } else {
            _tmpColor.set('#581c87');
            cloned.emissive.lerp(_tmpColor, 0.35);
            cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, 0.24);
          }
        }
      } else {
        cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
        cloned.color.setRGB(_tmpRgb.r * 0.7, _tmpRgb.g * 0.7, _tmpRgb.b * 0.7, THREE.SRGBColorSpace);
        if (cloned.emissive && !isOuterShell) {
          cloned.emissive.set('#3b0764');
          cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, 0.24);
        }
      }
    } else if (isLight && cloned.color && !isOuterShell) {
      if (isEyeMaterial) {
        cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
        cloned.color.setRGB(
          Math.min(1, _tmpRgb.r * 1.08 + 0.04),
          Math.min(1, _tmpRgb.g * 1.08 + 0.04),
          Math.min(1, _tmpRgb.b * 1.06 + 0.02),
          THREE.SRGBColorSpace
        );
        if (cloned.emissive && cloned.map && cloned.emissiveIntensity > 0) {
          _tmpColor.set('#fef3c7');
          cloned.emissive.lerp(_tmpColor, 0.35);
          cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, 0.38);
        } else if (cloned.emissive && !cloned.map) {
          cloned.emissive.set('#fef9c3');
          cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, 0.22);
        }
      } else {
        cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
        cloned.color.setRGB(
          Math.min(1, _tmpRgb.r * 1.12 + 0.04),
          Math.min(1, _tmpRgb.g * 1.12 + 0.04),
          Math.min(1, _tmpRgb.b * 1.12 + 0.03),
          THREE.SRGBColorSpace
        );
        if (cloned.emissive) {
          cloned.emissive.set('#fef3c7');
          cloned.emissiveIntensity = Math.max(baseEmissiveIntensity, 0.22);
        }
      }
    }

    if (isOuterShell && cloned.emissive) {
      cloned.emissiveIntensity = Math.min(cloned.emissiveIntensity || 0, 0.05);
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

      if (id === 'nacli' && nodeName === 'Object_9' && !child.isSkinnedMesh) {
        child.position.z += 0.014;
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
    return typeof Rules.hasTrueWingsPure === 'function' ? Rules.hasTrueWingsPure(species) : false;
  }

  function pushToChainMap(map, key, bone, order) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({ bone, order: typeof order === 'number' ? order : 0 });
  }

  function finalizeChainMap(map) {
    const out = [];
    for (const entries of map.values()) {
      entries.sort((a, b) => a.order - b.order);
      out.push(entries.map((e) => e.bone));
    }
    return out;
  }

  function collectSkeletonRig(clonedScene, species) {
    const bones = getBoneList(clonedScene);
    if (bones.length === 0) return null;

    clonedScene.updateMatrixWorld(true);
    const rig = {
      bones,
      spineBones: [],
      tailBones: [],
      tailChains: [],
      neckBone: null,
      neckBones: [],
      headBone: null,
      extraHeadBones: [],
      headExBones: [],
      jawBones: [],
      earBones: [],
      leftEarBones: [],
      rightEarBones: [],
      leftArmRoots: [],
      rightArmRoots: [],
      leftForeArms: [],
      rightForeArms: [],
      leftHands: [],
      rightHands: [],
      leftUpperArmRoots: [],
      rightUpperArmRoots: [],
      leftUpperForeArms: [],
      rightUpperForeArms: [],
      leftWingBones: [],
      rightWingBones: [],
      leftWingChains: [],
      rightWingChains: [],
      leftFeatherChains: [],
      rightFeatherChains: [],
      feelerChains: [],
      skirtChains: [],
      leftLegs: [],
      rightLegs: [],
      leftLegChains: [],
      rightLegChains: [],
    };

    const style = Rules.classifyProceduralMotionStylePure
      ? Rules.classifyProceduralMotionStylePure(species)
      : 'biped';
    const id = species ? species.id : '';
    const winged = hasTrueWings(species);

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

    const tailMap = new Map();
    const leftWingMap = new Map();
    const rightWingMap = new Map();
    const leftFeatherMap = new Map();
    const rightFeatherMap = new Map();
    const feelerMap = new Map();
    const skirtMap = new Map();
    const leftLegMap = new Map();
    const rightLegMap = new Map();

    const classify =
      typeof Rules.classifyGlbBoneRolePure === 'function' ? Rules.classifyGlbBoneRolePure : null;

    for (const b of bones) {
      const info = classify ? classify(b.name, species) : { role: 'other', side: 'center', chainKey: b.name, order: 0 };
      const role = info.role;

      if (role === 'ignore') continue;

      if (role === 'spine') {
        rig.spineBones.push(b);
      } else if (role === 'neck') {
        rig.neckBones.push(b);
        if (!rig.neckBone) rig.neckBone = b;
      } else if (role === 'head') {
        if (!rig.headBone) {
          rig.headBone = b;
        } else {
          rig.extraHeadBones.push(b);
        }
      } else if (role === 'headEx') {
        rig.headExBones.push(b);
      } else if (role === 'tail') {
        rig.tailBones.push(b);
        pushToChainMap(tailMap, info.chainKey || 'Tail', b, info.order);
      } else if (role === 'jaw') {
        rig.jawBones.push(b);
      } else if (role === 'ear') {
        rig.earBones.push(b);
        if (info.side === 'left') rig.leftEarBones.push(b);
        else if (info.side === 'right') rig.rightEarBones.push(b);
      } else if (role === 'skirt') {
        pushToChainMap(skirtMap, info.chainKey || 'skirt', b, info.order);
      } else if (role === 'wing') {
        if (info.side === 'left') {
          rig.leftWingBones.push(b);
          pushToChainMap(leftWingMap, info.chainKey || 'leftWing', b, info.order);
        } else {
          rig.rightWingBones.push(b);
          pushToChainMap(rightWingMap, info.chainKey || 'rightWing', b, info.order);
        }
      } else if (role === 'wingFeather') {
        if (info.side === 'left') {
          pushToChainMap(leftFeatherMap, info.chainKey || 'leftFeather', b, info.order);
        } else {
          pushToChainMap(rightFeatherMap, info.chainKey || 'rightFeather', b, info.order);
        }
      } else if (role === 'upperArm') {
        if (info.side === 'left') rig.leftUpperArmRoots.push(b);
        else rig.rightUpperArmRoots.push(b);
      } else if (role === 'upperForeArm') {
        if (info.side === 'left') rig.leftUpperForeArms.push(b);
        else rig.rightUpperForeArms.push(b);
      } else if (role === 'armShoulder' || role === 'arm') {
        if (info.side === 'left') rig.leftArmRoots.push(b);
        else rig.rightArmRoots.push(b);
      } else if (role === 'foreArm') {
        if (info.side === 'left') rig.leftForeArms.push(b);
        else rig.rightForeArms.push(b);
      } else if (role === 'hand') {
        if (info.side === 'left') rig.leftHands.push(b);
        else rig.rightHands.push(b);
      } else if (role === 'leg') {
        if (info.side === 'left') {
          rig.leftLegs.push(b);
          pushToChainMap(leftLegMap, info.chainKey || 'leftLeg', b, info.order);
        } else {
          rig.rightLegs.push(b);
          pushToChainMap(rightLegMap, info.chainKey || 'rightLeg', b, info.order);
        }
      } else if (role === 'feeler') {
        // Deoxys arms are FeelerA1/B1 shoulders
        if (id === 'deoxys' && info.order === 1 && /Feeler[AB]/i.test(canonBoneName(b.name))) {
          if (info.side === 'left') rig.leftArmRoots.push(b);
          else if (info.side === 'right') rig.rightArmRoots.push(b);
        } else {
          pushToChainMap(feelerMap, info.chainKey || b.name, b, info.order);
        }
      }
    }

    rig.spineBones.sort(sortBySuffixNum);
    rig.tailBones.sort(sortBySuffixNum);
    rig.neckBones.sort(sortBySuffixNum);
    rig.tailChains = finalizeChainMap(tailMap);
    rig.leftWingChains = finalizeChainMap(leftWingMap);
    rig.rightWingChains = finalizeChainMap(rightWingMap);
    rig.leftFeatherChains = finalizeChainMap(leftFeatherMap);
    rig.rightFeatherChains = finalizeChainMap(rightFeatherMap);
    rig.feelerChains = finalizeChainMap(feelerMap);
    rig.skirtChains = finalizeChainMap(skirtMap);
    rig.leftLegChains = finalizeChainMap(leftLegMap);
    rig.rightLegChains = finalizeChainMap(rightLegMap);

    // Fallback wing hookup if winged flyer only has arm chains (not Charizard whose claws are arms)
    if (style === 'flyer' && winged && id !== 'charizard') {
      if (rig.leftWingBones.length === 0 && rig.leftArmRoots.length > 0) {
        rig.leftWingBones.push(...rig.leftArmRoots);
        rig.leftWingChains.push([...rig.leftArmRoots]);
      }
      if (rig.rightWingBones.length === 0 && rig.rightArmRoots.length > 0) {
        rig.rightWingBones.push(...rig.rightArmRoots);
        rig.rightWingChains.push([...rig.rightArmRoots]);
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
          const pitch = frac < 0.55 ? (id === 'ekans' ? -0.07 : -0.12) : id === 'ekans' ? 0.09 : 0.06;
          rotateBoneAroundWorldAxis(sb, _worldRight, pitch);
          rotateBoneAroundWorldAxis(sb, _worldUp, Math.sin(i * 0.8) * 0.08);
        }
      }
      if (rig.neckBone) {
        rotateBoneAroundWorldAxis(rig.neckBone, _worldRight, id === 'ekans' ? 0.28 : 0.14);
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, id === 'ekans' ? 0.34 : 0.16);
        if (id === 'ekans') {
          rotateBoneAroundWorldAxis(rig.headBone, _worldUp, -0.24);
        }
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

    // 4. Winged Flyers: Elegant dihedral wing arch on root wing joint (Charizard uses LFeeler1..6 chains!)
    if (style === 'flyer' && (rig.leftWingChains.length > 0 || rig.rightWingChains.length > 0)) {
      const relaxWingChains = (chains, sideSign) => {
        for (const chain of chains) {
          const wb = chain[0];
          if (!wb) continue;
          const child = chain[1] || getChainChild(wb);
          if (!child) continue;
          wb.getWorldPosition(_vA);
          child.getWorldPosition(_vB);
          _vB.sub(_vA).normalize();
          if (Math.abs(_vB.x) > 0.42 && Math.abs(_vB.y) < 0.28) {
            rotateBoneAroundWorldAxis(wb, _worldForward, sideSign * 0.24);
          }
        }
      };
      relaxWingChains(rig.leftWingChains, 1);
      relaxWingChains(rig.rightWingChains, -1);
      if (id !== 'charizard') {
        clonedScene.updateMatrixWorld(true);
        return;
      }
    }

    // 5. Bipeds & Hovering Creatures (Deoxys, Machamp, Poliwrath, Charizard front claws, etc.):
    const relaxArmList = (armRoots, foreArms, wingSet, fallbackSideSign) => {
      for (let i = 0; i < armRoots.length; i++) {
        const ab = armRoots[i];
        if (wingSet && wingSet.has(ab)) continue;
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
        if (wingSet && wingSet.has(fb)) continue;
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

    const wingSet = new Set([...rig.leftWingBones, ...rig.rightWingBones]);
    relaxArmList(rig.leftArmRoots, rig.leftForeArms, wingSet, 1);
    relaxArmList(rig.rightArmRoots, rig.rightForeArms, wingSet, -1);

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
      child.geometry.userData._staticCloned = true;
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

  function createStaticVertexRig(clonedScene, species, style) {
    if (!clonedScene || !species) return null;
    clonedScene.updateMatrixWorld(true);

    let totalVerts = 0;
    const meshes = [];
    const box = new THREE.Box3();
    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.geometry || child.visible === false || child.userData.ignoreBounds) {
        return;
      }
      const pos = child.geometry.attributes && child.geometry.attributes.position;
      if (!pos || pos.count === 0) return;
      totalVerts += pos.count;
      meshes.push(child);
      box.expandByObject(child);
    });

    if (meshes.length === 0 || box.isEmpty() || totalVerts > 65000) {
      return null;
    }

    const w = Math.max(0.001, box.max.x - box.min.x);
    const h = Math.max(0.001, box.max.y - box.min.y);
    const d = Math.max(0.001, box.max.z - box.min.z);
    const centerX = (box.min.x + box.max.x) * 0.5;
    const centerY = (box.min.y + box.max.y) * 0.5;
    const centerZ = (box.min.z + box.max.z) * 0.5;
    const id = species.id;

    const isWingedStatic = style === 'flyer' && (hasTrueWings(species) || w > h * 0.9);
    const isElongatedStatic = (style === 'skyserpent' || style === 'caterpillar') && d > h * 1.1;

    let armRatio = 0.19;
    if (isWingedStatic) armRatio = 0.14;
    else if (style === 'quadruped') armRatio = 0.27;
    else if (id === 'electabuzz' || id === 'snorlax' || id === 'politoed' || id === 'tangrowth' || id === 'lapras') armRatio = 0.22;
    else if (style === 'blob') armRatio = 0.24;

    const armThreshX = w * armRatio;
    const armRampX = Math.max(0.001, w * (isWingedStatic ? 0.34 : 0.26));
    const armOuterX = w * 0.30;
    const armYMinInner = box.min.y + h * (isWingedStatic ? 0.08 : 0.24);
    const armYMinOuter = box.min.y + h * 0.02;
    const armYBlendSpan = Math.max(0.001, h * 0.12);
    const armYMax = box.min.y + h * (isWingedStatic ? 0.96 : 0.88);
    const shoulderY = box.min.y + h * (isWingedStatic ? 0.54 : 0.60);

    const crownThreshY = box.min.y + h * 0.78;
    const crownSpanY = Math.max(0.001, h * 0.22);
    const tailThreshZ = -d * 0.23;
    const tailSpanZ = Math.max(0.001, d * 0.26);

    const clonedInvRoot = clonedScene.matrixWorld.clone().invert();
    const parts = [];

    for (const mesh of meshes) {
      if (!mesh.geometry.userData._staticCloned) {
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.userData._staticCloned = true;
      }
      const geom = mesh.geometry;
      const posAttr = geom.attributes.position;
      const normAttr = geom.attributes.normal || null;

      const mToScene = new THREE.Matrix4().multiplyMatrices(clonedInvRoot, mesh.matrixWorld);
      const mToMesh = mToScene.clone().invert();

      const idxList = [];
      const grpList = [];
      const sideList = [];
      const wtList = [];

      for (let i = 0; i < posAttr.count; i++) {
        _vLocal.fromBufferAttribute(posAttr, i).applyMatrix4(mToScene);
        const dx = _vLocal.x - centerX;
        const dxAbs = Math.abs(dx);
        const dy = _vLocal.y;
        const dz = _vLocal.z - centerZ;

        if (isElongatedStatic) {
          idxList.push(i);
          grpList.push(5);
          sideList.push(dz >= 0 ? 1 : -1);
          wtList.push((_vLocal.z - box.min.z) / d);
          continue;
        }

        const outerT = Math.min(1, Math.max(0, (dxAbs - armThreshX) / Math.max(0.001, armOuterX - armThreshX)));
        const outerSmooth = outerT * outerT * (3 - 2 * outerT);
        const yLow = armYMinInner + (armYMinOuter - armYMinInner) * outerSmooth;
        if (dxAbs > armThreshX && dy >= yLow && dy <= armYMax) {
          const xT = Math.min(1, (dxAbs - armThreshX) / armRampX);
          const wx = xT * xT * (3 - 2 * xT);
          const yT = Math.min(1, Math.max(0, (dy - yLow) / armYBlendSpan));
          const wy = yT * yT * (3 - 2 * yT);
          const wt = wx * wy;
          if (wt > 0.002) {
            idxList.push(i);
            grpList.push(1);
            sideList.push(dx >= 0 ? 1 : -1);
            wtList.push(wt);
            continue;
          }
        }
        if (dy > crownThreshY && dxAbs <= w * 0.26 && dz > -d * 0.24) {
          const wt = Math.min(1, (dy - crownThreshY) / crownSpanY);
          idxList.push(i);
          grpList.push(2);
          sideList.push(dx >= 0 ? 1 : -1);
          wtList.push(wt);
        } else if (dz < tailThreshZ && dy < box.min.y + h * 0.70 && dxAbs < w * 0.30) {
          const wt = Math.min(1, (tailThreshZ - dz) / tailSpanZ);
          idxList.push(i);
          grpList.push(3);
          sideList.push(1);
          wtList.push(wt);
        }
      }

      if (idxList.length === 0) continue;

      const restPos = new Float32Array(posAttr.array.length);
      restPos.set(posAttr.array);
      let restNorm = null;
      if (normAttr) {
        restNorm = new Float32Array(normAttr.array.length);
        restNorm.set(normAttr.array);
      }

      parts.push({
        posAttr,
        normAttr,
        restPos,
        restNorm,
        indices: new Uint32Array(idxList),
        groups: new Uint8Array(grpList),
        sides: new Int8Array(sideList),
        weights: new Float32Array(wtList),
        mToScene,
        mToMesh,
      });
    }

    if (parts.length === 0) return null;

    return {
      isWingedStatic,
      isElongatedStatic,
      style,
      w,
      h,
      d,
      centerX,
      centerY,
      centerZ,
      armThreshX,
      shoulderY,
      crownThreshY,
      tailRootZ: centerZ + tailThreshZ,
      tailRootY: box.min.y + h * 0.32,
      parts,
    };
  }

  function updateStaticVertexRig(vRig, t, isMoving, moveBoost) {
    if (!vRig || !vRig.parts || vRig.parts.length === 0) return;

    const armSpeed = isMoving ? 6.6 : 2.9;
    const wingBeat = Math.sin(t * 6.4);
    const wingSweep = Math.cos(t * 6.4);
    const armPitchWave = Math.sin(t * armSpeed);
    const armLiftWave = Math.sin(t * (isMoving ? 6.6 : 2.7));
    const crownPitchWave = Math.sin(t * 3.5);
    const crownTiltWave = Math.cos(t * 2.4);
    const tailYawWave = Math.sin(t * (3.9 * moveBoost));
    const tailPitchWave = Math.cos(t * 2.8);

    const pShoulderL_X = vRig.centerX + vRig.armThreshX;
    const pShoulderR_X = vRig.centerX - vRig.armThreshX;
    const pShoulder_Y = vRig.shoulderY;
    const pShoulder_Z = vRig.centerZ;

    const pCrown_X = vRig.centerX;
    const pCrown_Y = vRig.crownThreshY;
    const pCrown_Z = vRig.centerZ;

    const pTail_X = vRig.centerX;
    const pTail_Y = vRig.tailRootY;
    const pTail_Z = vRig.tailRootZ;

    for (let pIdx = 0; pIdx < vRig.parts.length; pIdx++) {
      const part = vRig.parts[pIdx];
      const posArr = part.posAttr.array;
      const normArr = part.normAttr ? part.normAttr.array : null;
      const restPos = part.restPos;
      const restNorm = part.restNorm;
      const indices = part.indices;
      const groups = part.groups;
      const sides = part.sides;
      const weights = part.weights;
      const ms = part.mToScene.elements;
      const mm = part.mToMesh.elements;

      for (let k = 0; k < indices.length; k++) {
        const vi = indices[k] * 3;
        const grp = groups[k];
        const side = sides[k];
        const wt = weights[k];

        const lx = restPos[vi];
        const ly = restPos[vi + 1];
        const lz = restPos[vi + 2];

        // Local -> Scene space
        let sx = ms[0] * lx + ms[4] * ly + ms[8] * lz + ms[12];
        let sy = ms[1] * lx + ms[5] * ly + ms[9] * lz + ms[13];
        let sz = ms[2] * lx + ms[6] * ly + ms[10] * lz + ms[14];

        let rx = 0;
        let ry = 0;
        let rz = 0;
        let px = 0;
        let py = 0;
        let pz = 0;

        if (grp === 5) {
          // Serpent / Caterpillar travelling sinusoidal wave along Z
          const phase = t * (3.2 * moveBoost) - wt * 4.8;
          sx += Math.sin(phase) * vRig.w * 0.14 * (0.25 + 0.75 * wt);
          sy += Math.max(0, Math.cos(phase * 1.1)) * vRig.h * 0.08 * (1 - wt * 0.25);
        } else if (grp === 1) {
          px = side > 0 ? pShoulderL_X : pShoulderR_X;
          py = pShoulder_Y;
          pz = pShoulder_Z;
          if (vRig.isWingedStatic) {
            rz = side * wingBeat * 0.44 * wt;
            ry = -side * wingSweep * 0.14 * wt;
          } else {
            rx = side * armPitchWave * (isMoving ? 0.28 : 0.18) * wt;
            rz = side * (0.04 + armLiftWave * 0.12) * wt;
          }
        } else if (grp === 2) {
          px = pCrown_X;
          py = pCrown_Y;
          pz = pCrown_Z;
          rx = crownPitchWave * 0.14 * wt;
          rz = crownTiltWave * 0.12 * wt;
        } else if (grp === 3) {
          px = pTail_X;
          py = pTail_Y;
          pz = pTail_Z;
          ry = tailYawWave * 0.28 * wt;
          rx = tailPitchWave * 0.10 * wt;
        }

        if (grp !== 5) {
          let vx = sx - px;
          let vy = sy - py;
          let vz = sz - pz;

          if (rz !== 0) {
            const cz = Math.cos(rz);
            const szz = Math.sin(rz);
            const nx = vx * cz - vy * szz;
            const ny = vx * szz + vy * cz;
            vx = nx;
            vy = ny;
          }
          if (rx !== 0) {
            const cx = Math.cos(rx);
            const sxx = Math.sin(rx);
            const ny = vy * cx - vz * sxx;
            const nz = vy * sxx + vz * cx;
            vy = ny;
            vz = nz;
          }
          if (ry !== 0) {
            const cy = Math.cos(ry);
            const syy = Math.sin(ry);
            const nx = vx * cy + vz * syy;
            const nz = -vx * syy + vz * cy;
            vx = nx;
            vz = nz;
          }

          sx = vx + px;
          sy = vy + py;
          sz = vz + pz;
        }

        // Scene -> Local mesh space
        posArr[vi] = mm[0] * sx + mm[4] * sy + mm[8] * sz + mm[12];
        posArr[vi + 1] = mm[1] * sx + mm[5] * sy + mm[9] * sz + mm[13];
        posArr[vi + 2] = mm[2] * sx + mm[6] * sy + mm[10] * sz + mm[14];

        // Keep lighting normals consistent without allocating
        if (normArr && restNorm && grp !== 5) {
          const nlx = restNorm[vi];
          const nly = restNorm[vi + 1];
          const nlz = restNorm[vi + 2];
          let nsx = ms[0] * nlx + ms[4] * nly + ms[8] * nlz;
          let nsy = ms[1] * nlx + ms[5] * nly + ms[9] * nlz;
          let nsz = ms[2] * nlx + ms[6] * nly + ms[10] * nlz;
          if (rz !== 0) {
            const cz = Math.cos(rz);
            const szz = Math.sin(rz);
            const nx = nsx * cz - nsy * szz;
            const ny = nsx * szz + nsy * cz;
            nsx = nx;
            nsy = ny;
          }
          if (rx !== 0) {
            const cx = Math.cos(rx);
            const sxx = Math.sin(rx);
            const ny = nsy * cx - nsz * sxx;
            const nz = nsy * sxx + nsz * cx;
            nsy = ny;
            nsz = nz;
          }
          if (ry !== 0) {
            const cy = Math.cos(ry);
            const syy = Math.sin(ry);
            const nx = nsx * cy + nsz * syy;
            const nz = -nsx * syy + nsz * cy;
            nsx = nx;
            nsz = nz;
          }
          normArr[vi] = mm[0] * nsx + mm[4] * nsy + mm[8] * nsz;
          normArr[vi + 1] = mm[1] * nsx + mm[5] * nsy + mm[9] * nsz;
          normArr[vi + 2] = mm[2] * nsx + mm[6] * nsy + mm[10] * nsz;
        }
      }

      part.posAttr.needsUpdate = true;
      if (part.normAttr && restNorm) {
        part.normAttr.needsUpdate = true;
      }
    }
  }

  function createProceduralAnimator(outerGroup, bodyNode, species, rig, hasMixer, vRig) {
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
      speciesId: idStr,
      bodyNode,
      rig: hasMixer ? null : rig,
      vRig: hasMixer ? null : vRig || null,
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
        Boolean(outerGroup.userData.glbMixer),
        null
      );
      outerGroup.userData.procAnim = anim;
    }

    const t = timeSec + anim.phase + (opts && opts.phaseOffset ? opts.phaseOffset : 0);
    const isMoving = Boolean(opts && opts.isMoving);
    const disableHover = Boolean(opts && opts.disableHover);
    const moveBoost = isMoving ? 1.55 : 1.0;

    // 1. Skeletal bone animation for rigged GLBs without an active clip (animates ALL extremities)
    if (anim.rig && !anim.hasMixer) {
      const rig = anim.rig;
      for (const b of rig.bones) {
        const baseQ = anim.boneBaseQuats.get(b);
        if (baseQ) b.quaternion.copy(baseQ);
      }

      if (anim.style === 'cobra' || anim.style === 'caterpillar' || anim.style === 'skyserpent') {
        const slitherSpeed = (anim.style === 'caterpillar' ? 3.8 : 3.0) * moveBoost;
        const yawAmp = anim.style === 'skyserpent' ? 0.14 : anim.style === 'caterpillar' ? 0.13 : 0.10;
        for (let i = 0; i < rig.spineBones.length; i++) {
          const sb = rig.spineBones[i];
          rotateBoneAroundWorldAxis(sb, _worldUp, Math.sin(t * slitherSpeed - i * 0.55) * yawAmp);
          rotateBoneAroundWorldAxis(sb, _worldRight, Math.cos(t * 2.4 - i * 0.45) * 0.045);
        }
        const tChains = rig.tailChains && rig.tailChains.length > 0 ? rig.tailChains : [rig.tailBones];
        for (let cIdx = 0; cIdx < tChains.length; cIdx++) {
          const chain = tChains[cIdx];
          for (let i = 0; i < Math.min(chain.length, 14); i++) {
            const tb = chain[i];
            const tailAmp = anim.style === 'cobra' ? 0.055 : 0.14;
            rotateBoneAroundWorldAxis(tb, _worldUp, Math.sin(t * slitherSpeed + i * 0.52 + cIdx * 0.4) * tailAmp);
            if (anim.style === 'skyserpent') {
              rotateBoneAroundWorldAxis(tb, _worldRight, Math.cos(t * 2.6 + i * 0.5 + cIdx * 0.3) * 0.08);
            }
          }
        }
      } else {
        for (let i = 0; i < rig.spineBones.length; i++) {
          rotateBoneAroundWorldAxis(
            rig.spineBones[i],
            _worldRight,
            Math.sin(t * 2.5 + i * 0.3) * 0.045
          );
        }
        // Animate EVERY tail branch independently (e.g. Ninetales 9 tails, Ho-Oh plumes, Magikarp tail)
        const tailSpeed = anim.speciesId === 'magikarp' ? 5.6 : 3.2;
        const tChains = rig.tailChains && rig.tailChains.length > 0 ? rig.tailChains : [rig.tailBones];
        for (let cIdx = 0; cIdx < tChains.length; cIdx++) {
          const chain = tChains[cIdx];
          for (let i = 0; i < Math.min(chain.length, 10); i++) {
            rotateBoneAroundWorldAxis(
              chain[i],
              _worldUp,
              Math.sin(t * tailSpeed - i * 0.45 + cIdx * 0.65) * 0.11 * moveBoost
            );
            rotateBoneAroundWorldAxis(
              chain[i],
              _worldRight,
              Math.cos(t * 2.4 - i * 0.35 + cIdx * 0.5) * 0.035
            );
          }
        }
      }

      const necks = rig.neckBones && rig.neckBones.length > 0 ? rig.neckBones : rig.neckBone ? [rig.neckBone] : [];
      for (let i = 0; i < necks.length; i++) {
        rotateBoneAroundWorldAxis(necks[i], _worldRight, Math.sin(t * 2.2 - i * 0.25) * 0.045);
        rotateBoneAroundWorldAxis(necks[i], _worldUp, Math.sin(t * 1.15 - i * 0.2) * 0.03);
      }
      if (rig.headBone) {
        rotateBoneAroundWorldAxis(rig.headBone, _worldUp, Math.sin(t * 1.15) * 0.11);
        rotateBoneAroundWorldAxis(rig.headBone, _worldRight, Math.sin(t * 2.3 + 0.5) * 0.055);
      }
      if (rig.extraHeadBones) {
        for (let i = 0; i < rig.extraHeadBones.length; i++) {
          const hb = rig.extraHeadBones[i];
          rotateBoneAroundWorldAxis(hb, _worldUp, Math.sin(t * 1.4 + i * 1.2) * 0.12);
          rotateBoneAroundWorldAxis(hb, _worldRight, Math.cos(t * 2.4 + i * 1.0) * 0.07);
        }
      }

      // Head crests, trunks (Donphan), Clefable Curl, central Hair tufts
      if (rig.headExBones) {
        for (let i = 0; i < rig.headExBones.length; i++) {
          const hx = rig.headExBones[i];
          const isTrunk = /Nose/i.test(canonBoneName(hx.name));
          rotateBoneAroundWorldAxis(
            hx,
            _worldRight,
            Math.sin(t * (isTrunk ? 2.8 : 3.4) - i * 0.4) * (isTrunk ? 0.14 : 0.09)
          );
          rotateBoneAroundWorldAxis(hx, _worldUp, Math.cos(t * 2.1 - i * 0.35) * 0.06);
        }
      }

      // Jaws / Beaks / Mouths / Tongues (e.g. Moltres Mouth, Magikarp LowerBeak/UpperBeak, Charizard Jaw/Tongue)
      if (rig.jawBones) {
        for (let i = 0; i < rig.jawBones.length; i++) {
          const jb = rig.jawBones[i];
          const cn = canonBoneName(jb.name);
          const isUpper = /Upper/i.test(cn);
          const isTongue = /Tongue/i.test(cn);
          const openAmt = Math.max(0, Math.sin(t * (anim.speciesId === 'magikarp' ? 4.2 : 2.1) + i * 0.15));
          if (isTongue) {
            rotateBoneAroundWorldAxis(jb, _worldRight, openAmt * 0.10);
          } else {
            rotateBoneAroundWorldAxis(jb, _worldRight, (isUpper ? -0.05 : 0.14) * openAmt);
          }
        }
      }

      // Ears & Horns
      if (rig.earBones) {
        for (let i = 0; i < rig.earBones.length; i++) {
          const eb = rig.earBones[i];
          const isLeft = rig.leftEarBones.includes(eb);
          const sideSign = isLeft ? 1 : rig.rightEarBones.includes(eb) ? -1 : 0;
          rotateBoneAroundWorldAxis(eb, _worldForward, sideSign * Math.sin(t * 3.4 + (sideSign > 0 ? 0 : 0.7)) * 0.11);
          rotateBoneAroundWorldAxis(eb, _worldRight, Math.cos(t * 2.6 + i * 0.4) * 0.07);
        }
      }

      // Cascading multi-segment wing beat (handles Charizard LFeeler1..6 wings & Moltres UpperArm->Forearm->Hand->Wing_ex!)
      const animateWingSide = (chains, sideSign) => {
        for (let cIdx = 0; cIdx < chains.length; cIdx++) {
          const chain = chains[cIdx];
          for (let segIdx = 0; segIdx < chain.length; segIdx++) {
            const wb = chain[segIdx];
            const phaseLag = segIdx * 0.42 + cIdx * 0.35;
            const rootAmp = segIdx === 0 ? 0.36 : segIdx === 1 ? 0.16 : 0.11;
            const flap = Math.sin(t * 6.2 - phaseLag) * rootAmp;
            rotateBoneAroundWorldAxis(wb, _worldForward, sideSign * flap);
            if (segIdx <= 1) {
              rotateBoneAroundWorldAxis(wb, _worldUp, -sideSign * Math.cos(t * 6.2 - phaseLag) * (segIdx === 0 ? 0.08 : 0.05));
            }
          }
        }
      };
      if (rig.leftWingChains.length > 0 || rig.rightWingChains.length > 0) {
        animateWingSide(rig.leftWingChains, 1);
        animateWingSide(rig.rightWingChains, -1);
      }

      // Secondary wing feathers & angel wing chains (Zapdos, Ho-Oh, Pikipek, Toucannon, Mega Absol)
      const animateFeatherSide = (chains, sideSign) => {
        for (let cIdx = 0; cIdx < chains.length; cIdx++) {
          const chain = chains[cIdx];
          for (let segIdx = 0; segIdx < chain.length; segIdx++) {
            const fb = chain[segIdx];
            const wave = Math.sin(t * 6.2 - 0.55 - segIdx * 0.38 - cIdx * 0.22);
            const amp = Math.max(0.06, 0.16 - segIdx * 0.015);
            rotateBoneAroundWorldAxis(fb, _worldForward, sideSign * wave * amp);
            rotateBoneAroundWorldAxis(fb, _worldRight, Math.cos(t * 4.5 - segIdx * 0.4) * 0.05);
          }
        }
      };
      if (rig.leftFeatherChains.length > 0 || rig.rightFeatherChains.length > 0) {
        animateFeatherSide(rig.leftFeatherChains, 1);
        animateFeatherSide(rig.rightFeatherChains, -1);
      }

      // Whiskers (Magikarp LFeeler1..5), Barbels, Side-Hair, Wrist Flames (Mega Blaziken), Ribbons (Mega Rayquaza), Cannons, Petals
      if (rig.feelerChains && rig.feelerChains.length > 0) {
        const isFish = anim.speciesId === 'magikarp' || anim.speciesId === 'arrokuda';
        const feelerSpeed = isFish ? 4.4 : 3.4 * moveBoost;
        for (let cIdx = 0; cIdx < rig.feelerChains.length; cIdx++) {
          const chain = rig.feelerChains[cIdx];
          const len = chain.length;
          const isPairLeft = /^([LR]|left|right)/i.test(canonBoneName(chain[0].name));
          const firstName = canonBoneName(chain[0].name);
          const sideSign = isPairLeft ? (/^(tr)?(L|left)/i.test(firstName) ? 1 : -1) : 1;
          for (let segIdx = 0; segIdx < len; segIdx++) {
            const fb = chain[segIdx];
            const lag = segIdx * 0.48 + cIdx * 0.55;
            const yawAmp = len === 1 ? 0.14 : Math.max(0.04, Math.min(0.16, 0.42 / len));
            const pitchAmp = len === 1 ? 0.09 : Math.max(0.03, Math.min(0.11, 0.28 / len));
            rotateBoneAroundWorldAxis(fb, _worldUp, sideSign * Math.sin(t * feelerSpeed - lag) * yawAmp);
            rotateBoneAroundWorldAxis(fb, _worldRight, Math.cos(t * (feelerSpeed * 0.8) - lag) * pitchAmp);
            if (len === 1) {
              rotateBoneAroundWorldAxis(fb, _worldForward, sideSign * Math.sin(t * feelerSpeed + cIdx) * 0.11);
            }
          }
        }
      }

      // Dress skirts & floating jelly lobes (Mega Gardevoir Pelvis_ex*, Tinkaton skirt, Solosis LHips*)
      if (rig.skirtChains && rig.skirtChains.length > 0) {
        for (let cIdx = 0; cIdx < rig.skirtChains.length; cIdx++) {
          const chain = rig.skirtChains[cIdx];
          for (let segIdx = 0; segIdx < chain.length; segIdx++) {
            const sb = chain[segIdx];
            const wave = Math.sin(t * 2.8 - segIdx * 0.4 + cIdx * 0.7);
            rotateBoneAroundWorldAxis(sb, _worldRight, wave * 0.065);
            rotateBoneAroundWorldAxis(sb, _worldForward, Math.cos(t * 2.3 + cIdx * 0.8) * 0.05);
          }
        }
      }

      // Natural arm sway + forearm flex + hand follow + walk stride (excluding wings)
      const isPectoralFin = anim.speciesId === 'magikarp';
      const armAmp = isPectoralFin ? 0.24 : isMoving ? 0.34 : 0.10;
      const armSpeed = isPectoralFin ? 5.2 : isMoving ? 7.0 : 2.6;
      const wingSet = new Set([...rig.leftWingBones, ...rig.rightWingBones]);
      const hasLeftArmChild = rig.leftArmRoots.some((b) => /^Arm/i.test(canonBoneName(b.name)));
      const hasRightArmChild = rig.rightArmRoots.some((b) => /^Arm/i.test(canonBoneName(b.name)));

      for (const la of rig.leftArmRoots) {
        if (wingSet.has(la)) continue;
        if (hasLeftArmChild && /Shoulder/i.test(canonBoneName(la.name))) continue;
        rotateBoneAroundWorldAxis(la, isPectoralFin ? _worldUp : _worldRight, Math.sin(t * armSpeed) * armAmp);
        rotateBoneAroundWorldAxis(la, _worldForward, Math.sin(t * 2.3) * 0.06);
      }
      for (const ra of rig.rightArmRoots) {
        if (wingSet.has(ra)) continue;
        if (hasRightArmChild && /Shoulder/i.test(canonBoneName(ra.name))) continue;
        rotateBoneAroundWorldAxis(ra, isPectoralFin ? _worldUp : _worldRight, -Math.sin(t * armSpeed) * armAmp);
        rotateBoneAroundWorldAxis(ra, _worldForward, -Math.sin(t * 2.3) * 0.06);
      }
      for (const lfa of rig.leftForeArms) {
        if (wingSet.has(lfa)) continue;
        rotateBoneAroundWorldAxis(lfa, _worldRight, Math.sin(t * armSpeed - 0.45) * (armAmp * 0.65));
      }
      for (const rfa of rig.rightForeArms) {
        if (wingSet.has(rfa)) continue;
        rotateBoneAroundWorldAxis(rfa, _worldRight, -Math.sin(t * armSpeed - 0.45) * (armAmp * 0.65));
      }
      for (const lh of rig.leftHands) {
        if (wingSet.has(lh)) continue;
        rotateBoneAroundWorldAxis(lh, _worldForward, Math.sin(t * 3.1) * 0.08);
      }
      for (const rh of rig.rightHands) {
        if (wingSet.has(rh)) continue;
        rotateBoneAroundWorldAxis(rh, _worldForward, -Math.sin(t * 3.1) * 0.08);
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

      // Leg stride (hip -> calf -> foot cascade during walk, subtle idle weight shift)
      const legChainsL = rig.leftLegChains || [];
      const legChainsR = rig.rightLegChains || [];
      if (isMoving) {
        const stride = Math.sin(t * 7.0) * 0.28;
        for (const chain of legChainsL) {
          for (let j = 0; j < chain.length; j++) {
            rotateBoneAroundWorldAxis(chain[j], _worldRight, j === 0 ? stride : -stride * 0.35);
          }
        }
        for (const chain of legChainsR) {
          for (let j = 0; j < chain.length; j++) {
            rotateBoneAroundWorldAxis(chain[j], _worldRight, j === 0 ? -stride : stride * 0.35);
          }
        }
      } else {
        const idleKnee = Math.sin(t * 2.6) * 0.03;
        for (const chain of legChainsL) {
          if (chain[0]) rotateBoneAroundWorldAxis(chain[0], _worldRight, idleKnee);
        }
        for (const chain of legChainsR) {
          if (chain[0]) rotateBoneAroundWorldAxis(chain[0], _worldRight, -idleKnee);
        }
      }

      anim.bodyNode.updateMatrixWorld(true);
    }

    // 1b. Auto-rigged extremity deformation for 0-bone static GLBs (Electabuzz, Politoed, Golbat, etc.)
    if (anim.vRig && !anim.hasMixer) {
      updateStaticVertexRig(anim.vRig, t, isMoving, moveBoost);
    }

    // 2. Grounded breathing squash-stretch & hover/sway on bodyNode (drives all non-clipped GLBs & procedural meshes!)
    if (!anim.hasMixer) {
      const body = anim.bodyNode;
      const isBlob = anim.style === 'blob';
      const isQuad = anim.style === 'quadruped';
      const isStaticZeroBone = !anim.rig && !anim.hasMixer;
      const breathSpeed = anim.style === 'flyer' ? 3.2 : isBlob ? 3.6 : 2.8;
      const breathWave = Math.sin(t * breathSpeed);
      const breathY = isBlob
        ? breathWave * (isMoving ? 0.095 : 0.068)
        : breathWave * (anim.rig ? 0.025 : isQuad ? 0.044 : isStaticZeroBone ? 0.056 : 0.048);
      const breathXZ = isBlob
        ? -breathY * 0.65
        : -breathWave * (anim.rig ? 0.013 : isStaticZeroBone ? 0.032 : 0.026);

      body.scale.set(
        anim.baseScaleX * (1 + breathXZ),
        anim.baseScaleY * (1 + breathY),
        anim.baseScaleZ * (1 + breathXZ)
      );

      let hoverY = 0;
      if (!disableHover && (anim.style === 'flyer' || anim.style === 'skyserpent')) {
        hoverY = 0.09 + Math.sin(t * 2.7) * 0.075;
      } else if (!disableHover && (isBlob || isStaticZeroBone) && isMoving) {
        hoverY = Math.abs(Math.sin(t * 5.6)) * 0.085;
      }

      // Pin baseOffsetY proportional to scaleY so grounded feet never sink below or float above y = 0
      body.position.set(
        anim.basePosX + (isMoving ? Math.sin(t * 6.5) * 0.024 : 0),
        anim.basePosY * (1 + breathY) + hoverY,
        anim.basePosZ
      );

      if (anim.style === 'cobra' || anim.style === 'caterpillar') {
        body.rotation.y = Math.sin(t * 2.6 * moveBoost) * 0.085;
        body.rotation.z = Math.sin(t * 2.6 * moveBoost) * 0.035;
        body.rotation.x = Math.sin(t * 1.9) * 0.03;
      } else if (anim.speciesId === 'chimecho') {
        body.rotation.y = Math.sin(t * 1.9) * 0.14;
        body.rotation.z = Math.sin(t * 2.7) * 0.12;
        body.rotation.x = Math.cos(t * 2.3) * 0.09;
      } else if (anim.style === 'flyer' || anim.style === 'skyserpent') {
        body.rotation.y = Math.sin(t * 1.5) * 0.065;
        body.rotation.z = Math.sin(t * 2.1) * 0.045;
        body.rotation.x = Math.sin(t * 2.7) * 0.04;
      } else if (isQuad) {
        body.rotation.y = Math.sin(t * 1.6) * 0.055;
        body.rotation.z = Math.sin(t * (isMoving ? 6.8 : 2.1)) * (isMoving ? 0.048 : 0.024);
        body.rotation.x = Math.sin(t * (isMoving ? 6.8 : 2.4)) * (isMoving ? 0.055 : 0.028);
      } else if (isBlob) {
        body.rotation.y = Math.sin(t * 2.1) * 0.11;
        body.rotation.z = Math.sin(t * 3.3) * (isMoving ? 0.10 : 0.065);
        body.rotation.x = Math.cos(t * 2.9) * 0.06;
      } else {
        body.rotation.y = Math.sin(t * 1.7) * (isStaticZeroBone ? 0.10 : 0.065);
        body.rotation.z = Math.sin(t * (isMoving ? 6.5 : 2.4)) * (isMoving ? 0.065 : isStaticZeroBone ? 0.045 : 0.03);
        body.rotation.x = Math.sin(t * 2.7) * (isStaticZeroBone ? 0.048 : 0.032);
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
            const styled = cloneAndStyleMaterial(m, species, isDark, spec.needsShinyTint, isLight, child.name);
            if (styled && !glbMaterials.includes(styled)) glbMaterials.push(styled);
            if (styled && styled.userData && styled.userData.isOuterShellOverlay) {
              child.renderOrder = 4;
            } else if (styled && styled.userData && styled.userData.isTranslucentFx) {
              child.renderOrder = 2;
            } else if (styled && styled.userData && styled.userData.isTranslucentOverlay) {
              child.renderOrder = 3;
            }
            return styled;
          });
        } else if (child.material) {
          const styled = cloneAndStyleMaterial(child.material, species, isDark, spec.needsShinyTint, isLight, child.name);
          child.material = styled;
          if (styled) glbMaterials.push(styled);
          if (styled && styled.userData && styled.userData.isOuterShellOverlay) {
            child.renderOrder = 4;
          } else if (styled && styled.userData && styled.userData.isTranslucentFx) {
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
          // Guard against jumping/flipping or squashing clips that distort or vault out of camera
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
          for (const frac of [0.02, 0.25, 0.5, 0.75]) {
            mixer.setTime(clip.duration * frac);
            updateSkinnedBounds(clonedScene);
            const sb = new THREE.Box3().setFromObject(clonedScene);
            const sh = sb.max.y - sb.min.y;
            if (
              !sb.isEmpty() &&
              (sb.max.y > restBox.max.y + restH * 0.75 ||
                sb.min.y < restBox.min.y - restH * 0.65 ||
                sh < restH * 0.45)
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
            const initTime =
              species && species.id === 'cyclizar' ? Math.min(clip.duration * 0.5, 1.5) : 0.016;
            mixer.setTime(initTime);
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
    let vRig = null;
    if (!mixer) {
      if (rig && rig.bones.length > 0) {
        applyProceduralSkeletonRestPose(clonedScene, species, rig);
      } else {
        relaxStaticArmTPose(clonedScene, species);
        const procStyle = Rules.classifyProceduralMotionStylePure
          ? Rules.classifyProceduralMotionStylePure(species)
          : 'biped';
        vRig = createStaticVertexRig(clonedScene, species, procStyle);
      }
    }

    const facingCorr =
      typeof Rules.getGlbCatchFacingRotationPure === 'function'
        ? Rules.getGlbCatchFacingRotationPure(species ? species.id : '')
        : { yawY: 0, pitchX: 0 };
    if (facingCorr.yawY) {
      clonedScene.rotation.y += facingCorr.yawY;
    }
    if (facingCorr.pitchX) {
      clonedScene.rotation.x += facingCorr.pitchX;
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
    return { normRoot, mixer, rig, vRig };
  }

  function applyGlbToOuterGroup(outerGroup, gltf, species, spec, isDark, options) {
    if (!outerGroup || outerGroup.userData.disposed) return;
    const { normRoot, mixer, rig, vRig } = instantiateNormalizedGlb(gltf, species, spec, isDark, options);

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
      Boolean(mixer),
      vRig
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
    const waitOnline = () =>
      new Promise((resolve) => {
        if (typeof root.navigator === 'undefined' || root.navigator.onLine !== false) {
          resolve();
          return;
        }
        const onUp = () => {
          root.removeEventListener('online', onUp);
          resolve();
        };
        root.addEventListener('online', onUp);
        root.setTimeout(() => {
          root.removeEventListener('online', onUp);
          resolve();
        }, 5000);
      });

    (async () => {
      await sleep(450);
      const cache = await openModelCache();
      let sharedIdx = 0;

      const runWorker = async () => {
        while (sharedIdx < urls.length && !lazyPreloadStop) {
          if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) {
            await waitOnline();
            continue;
          }
          if (typeof isBusyFn === 'function' && isBusyFn()) {
            await sleep(750);
            continue;
          }
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            await sleep(1500);
            continue;
          }
          const idx = sharedIdx;
          sharedIdx += 1;
          if (idx >= urls.length) break;
          const url = urls[idx];
          try {
            if (resolvedCache.has(url) || pendingCache.has(url)) {
              continue;
            }
            if (cache) {
              const hit =
                (await cache.match(url, { ignoreVary: true })) ||
                (await cache.match(url));
              if (hit && hit.ok) continue;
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
          await sleep(isLowMem ? 120 : 40);
        }
      };

      const isLowMem =
        typeof root.navigator !== 'undefined' &&
        ((root.navigator.deviceMemory && root.navigator.deviceMemory <= 4) ||
          (root.navigator.hardwareConcurrency && root.navigator.hardwareConcurrency <= 4));
      const workerCount = isLowMem ? 1 : 2;
      const workers = [];
      for (let w = 0; w < workerCount; w++) {
        workers.push(runWorker());
      }
      await Promise.all(workers);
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

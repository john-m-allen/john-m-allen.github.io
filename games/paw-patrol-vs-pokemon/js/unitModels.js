// Unified 3D Model Manager: Reuses all Paw Patrol & Helper GLBs and all Pokémon 3D models
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.PawPokeRules;

  if (!THREE || !Rules) return;

  const MODEL_CACHE_NAME = Rules.MODEL_CACHE_NAME || 'paw-vs-pokemon-models-v1';
  const glbCache = new Map();
  const inFlight = new Map();
  const portraitCache = new Map();
  const loadListeners = new Set();
  let preloadPromise = null;
  let sharedGltfLoader = null;
  let portraitRenderer = null;
  let sharedMainRenderer = null;
  let portraitScene = null;
  let portraitCamera = null;
  let portraitDisposeTimer = null;

  function isLowPowerDevice() {
    if (typeof root.navigator === 'undefined') return false;
    const mem = Number(root.navigator.deviceMemory || 0);
    const cores = Number(root.navigator.hardwareConcurrency || 0);
    return Boolean(root.isSoftwareWebGL || (mem > 0 && mem <= 4) || (cores > 0 && cores <= 4));
  }

  function yieldToBrowserIdle(ms = 28) {
    return new Promise((resolve) => {
      if (typeof root.requestIdleCallback === 'function') {
        let done = false;
        const timer = root.setTimeout(() => {
          if (!done) {
            done = true;
            resolve();
          }
        }, ms + 60);
        root.requestIdleCallback(() => {
          if (!done) {
            done = true;
            root.clearTimeout(timer);
            resolve();
          }
        });
      } else {
        root.setTimeout(resolve, ms);
      }
    });
  }

  function getSharedGltfLoader() {
    if (sharedGltfLoader || !GLTFLoader) return sharedGltfLoader;
    const loader = new GLTFLoader();
    if (root.DRACOLoader) {
      const draco = new root.DRACOLoader();
      draco.setDecoderPath(new URL('./vendor/draco/', root.location.href).href);
      loader.setDRACOLoader(draco);
    }
    sharedGltfLoader = loader;
    return sharedGltfLoader;
  }

  async function openModelCache() {
    if (typeof root.caches === 'undefined' || !root.caches || typeof root.caches.open !== 'function') {
      return null;
    }
    try {
      return await root.caches.open(MODEL_CACHE_NAME);
    } catch {
      return null;
    }
  }

  function parseGlbBuffer(loader, buffer, baseDirUrl) {
    return new Promise((resolve, reject) => {
      loader.parse(buffer, baseDirUrl, resolve, reject);
    });
  }

  async function loadSingleGlb(cacheKey, modelUrl, sharedCache) {
    if (glbCache.has(cacheKey)) return glbCache.get(cacheKey);
    if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

    const job = (async () => {
      const loader = getSharedGltfLoader();
      if (!loader) return null;
      const absUrl = new URL(modelUrl, root.location.href).href;
      const baseDirUrl = absUrl.slice(0, absUrl.lastIndexOf('/') + 1);
      const cache = sharedCache !== undefined ? sharedCache : await openModelCache();

      try {
        let buffer = null;
        if (cache) {
          const cached = await cache.match(absUrl, { ignoreSearch: true });
          if (cached && cached.ok) buffer = await cached.arrayBuffer();
        }
        if (!buffer) {
          if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) {
            return null;
          }
          const resp = await fetch(absUrl, { cache: 'default' });
          if (!resp || !resp.ok) return null;
          buffer = await resp.arrayBuffer();
          if (cache) {
            await cache
              .put(
                absUrl,
                new Response(buffer, {
                  status: 200,
                  headers: { 'Content-Type': 'model/gltf-binary' },
                })
              )
              .catch(() => {});
          }
        }
        const gltf = await parseGlbBuffer(loader, buffer, baseDirUrl);
        const entry = {
          scene: gltf.scene,
          animations: Array.isArray(gltf.animations) ? gltf.animations : [],
        };
        glbCache.set(cacheKey, entry);
        return entry;
      } catch {
        return null;
      } finally {
        inFlight.delete(cacheKey);
      }
    })();

    inFlight.set(cacheKey, job);
    return job;
  }

  function ensurePortraitScene() {
    if (!portraitScene) {
      portraitScene = new THREE.Scene();
      portraitScene.add(new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.15));
      const keyLight = new THREE.DirectionalLight('#fffbeb', 1.45);
      keyLight.position.set(2.2, 3.6, 4.2);
      portraitScene.add(keyLight);
      const fillLight = new THREE.DirectionalLight('#bae6fd', 0.65);
      fillLight.position.set(-2.6, 1.8, 2.5);
      portraitScene.add(fillLight);
    }
    if (!portraitCamera) {
      portraitCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    }
  }

  function ensurePortraitRig() {
    ensurePortraitScene();
    if (portraitRenderer) return true;
    try {
      portraitRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      });
      portraitRenderer.setSize(128, 128, false);
      portraitRenderer.setPixelRatio(1);
      portraitRenderer.outputColorSpace = THREE.SRGBColorSpace;
      portraitRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      portraitRenderer.toneMappingExposure = 1.12;
      portraitRenderer.setClearColor(0x000000, 0);
      return true;
    } catch {
      portraitRenderer = null;
      return Boolean(sharedMainRenderer);
    }
  }

  function renderPortraitViaSharedRenderer(renderer) {
    const size = 128;
    const rt = new THREE.WebGLRenderTarget(size, size, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    const prevTarget = renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    try {
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(portraitScene, portraitCamera);

      const pixels = new Uint8Array(size * size * 4);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);

      const canvas2d = document.createElement('canvas');
      canvas2d.width = size;
      canvas2d.height = size;
      const ctx = canvas2d.getContext('2d');
      const imgData = ctx.createImageData(size, size);
      // Flip Y from WebGL bottom-up origin to 2D canvas top-down origin
      for (let y = 0; y < size; y++) {
        const srcRow = (size - 1 - y) * size * 4;
        const dstRow = y * size * 4;
        for (let x = 0; x < size * 4; x++) {
          imgData.data[dstRow + x] = pixels[srcRow + x];
        }
      }
      ctx.putImageData(imgData, 0, 0);
      return canvas2d.toDataURL('image/png');
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      rt.dispose();
    }
  }

  function schedulePortraitRendererDispose() {
    if (portraitDisposeTimer) clearTimeout(portraitDisposeTimer);
    portraitDisposeTimer = setTimeout(() => {
      if (portraitRenderer) {
        try {
          portraitRenderer.dispose();
        } catch {}
        portraitRenderer = null;
        portraitScene = null;
        portraitCamera = null;
      }
    }, 1500);
  }

  function renderDefenderPortrait(unitId) {
    if (portraitCache.has(unitId)) return portraitCache.get(unitId);
    const spec = Rules.DEFENDER_MAP[unitId];
    const entry = glbCache.get(`def:${unitId}`);
    if (!spec || !entry || !entry.scene) return null;
    if (!ensurePortraitRig()) return null;

    try {
      const norm = createNormalizedGlbPivot(entry, 1.0, spec.modelFacingYaw || 0);
      const pivot = norm.pivot;
      const rigCtrl =
        relaxHumanoidSkeleton(pivot, norm.clone, spec) ||
        buildStaticHumanoidSkinDrop(pivot, norm.clone, norm.height, spec);
      if (rigCtrl) rigCtrl.update(0, false, 0);

      pivot.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(pivot);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);

      // Slight friendly 3/4 turn toward camera so ears/hats/equipment read immediately
      pivot.rotation.y = spec.walkKind === 'quadruped' || spec.walkKind === 'pup' ? 0.34 : 0.22;
      portraitScene.add(pivot);

      const maxSpan = Math.max(0.5, size.x, size.y * 1.04);
      const halfFovRad = THREE.MathUtils.degToRad(portraitCamera.fov * 0.5);
      const dist = (maxSpan * 0.56) / Math.tan(halfFovRad);
      portraitCamera.position.set(0, center.y + size.y * 0.06, dist + size.z * 0.35);
      portraitCamera.lookAt(0, center.y, 0);
      portraitCamera.updateProjectionMatrix();

      let dataUrl = null;
      if (portraitRenderer) {
        portraitRenderer.render(portraitScene, portraitCamera);
        dataUrl = portraitRenderer.domElement.toDataURL('image/png');
        schedulePortraitRendererDispose();
      } else if (sharedMainRenderer) {
        dataUrl = renderPortraitViaSharedRenderer(sharedMainRenderer);
      }

      portraitScene.remove(pivot);
      if (dataUrl) portraitCache.set(unitId, dataUrl);
      return dataUrl;
    } catch {
      return null;
    }
  }

  function notifyLoaded(unitId) {
    for (const cb of loadListeners) {
      try {
        cb(unitId);
      } catch {}
    }
  }

  let waveLookaheadQueue = [];
  let waveLookaheadRunning = false;
  const warmedPokemonSpecies = new Set();

  function collectWaveSpeciesIds(startWave, span = 3) {
    const ids = [];
    const seen = new Set();
    const w0 = Math.max(1, Math.floor(startWave || 1));
    for (let offset = 0; offset < span; offset++) {
      const w = w0 + offset;
      if (w <= Rules.MAX_STORY_WAVES) {
        const def = Rules.getWaveDefinitionPure(w);
        if (def && Array.isArray(def.spawns)) {
          for (const g of def.spawns) {
            if (g && g.id && !seen.has(g.id)) {
              seen.add(g.id);
              ids.push(g.id);
            }
          }
        }
      } else {
        for (let k = 0; k < 6; k++) {
          const eid = Rules.pickEndlessSpeciesPure((w - Rules.MAX_STORY_WAVES) * 14, k * 3);
          if (eid && !seen.has(eid)) {
            seen.add(eid);
            ids.push(eid);
          }
        }
      }
    }
    return ids;
  }

  function preloadUpcomingWaveModels(currentWave = 1, isBusyFn = null) {
    if (!root.PokemonModelLoader || typeof root.PokemonModelLoader.preloadSpecies !== 'function') return;
    const needed = collectWaveSpeciesIds(currentWave, isLowPowerDevice() ? 2 : 3);
    for (const spId of needed) {
      if (!warmedPokemonSpecies.has(spId) && !waveLookaheadQueue.includes(spId)) {
        waveLookaheadQueue.push(spId);
      }
    }
    if (waveLookaheadRunning || waveLookaheadQueue.length === 0) return;

    waveLookaheadRunning = true;
    (async () => {
      try {
        while (waveLookaheadQueue.length > 0) {
          if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) break;
          if (typeof isBusyFn === 'function' && isBusyFn()) {
            await yieldToBrowserIdle(160);
            continue;
          }
          const spId = waveLookaheadQueue.shift();
          if (!spId || warmedPokemonSpecies.has(spId)) continue;
          warmedPokemonSpecies.add(spId);
          await root.PokemonModelLoader.preloadSpecies(spId, false).catch(() => null);
          await yieldToBrowserIdle(isLowPowerDevice() ? 70 : 32);
        }
      } finally {
        waveLookaheadRunning = false;
      }
    })();
  }

  function loadDefenderGlbNow(unitId) {
    const cacheKey = unitId === 'ryder' ? 'king:ryder' : `def:${unitId}`;
    const url = unitId === 'ryder' ? Rules.RYDER_KING_CONFIG.modelUrl : (Rules.DEFENDER_MAP[unitId]?.modelUrl);
    if (!url) return Promise.resolve(null);
    return loadSingleGlb(cacheKey, url).then((entry) => {
      if (entry) notifyLoaded(unitId);
      return entry;
    });
  }

  function ensureDefenderModelsLoaded(onAnyLoaded, isBusyFn = null) {
    if (typeof onAnyLoaded === 'function') {
      loadListeners.add(onAnyLoaded);
    }
    if (preloadPromise) return preloadPromise;

    preloadPromise = (async () => {
      const cache = await openModelCache();
      // Load Ryder first, then stagger Paw Patrol defenders cleanly from cheapest to costliest
      // so the main thread never hitches on startup or low-RAM devices!
      const queue = [
        { key: 'king:ryder', id: 'ryder', url: Rules.RYDER_KING_CONFIG.modelUrl },
        ...Rules.DEFENDER_UNITS.map((u) => ({ key: `def:${u.id}`, id: u.id, url: u.modelUrl })),
      ];

      let loadedCount = 0;
      const concurrency = isLowPowerDevice() ? 1 : 2;
      let cursor = 0;

      const runWorker = async () => {
        while (cursor < queue.length) {
          const item = queue[cursor++];
          if (!item) break;
          const entry = await loadSingleGlb(item.key, item.url, cache);
          if (entry) {
            loadedCount += 1;
            notifyLoaded(item.id);
          }
          await yieldToBrowserIdle(isLowPowerDevice() ? 45 : 18);
        }
      };

      const workers = [];
      for (let i = 0; i < concurrency; i++) {
        workers.push(runWorker());
      }
      await Promise.all(workers);

      // Start gentle lookahead parsing for Wave 1..3 + throttled offline CacheStorage fill
      preloadUpcomingWaveModels(1, isBusyFn);
      if (root.PokemonModelLoader && typeof root.PokemonModelLoader.startLazyPreload === 'function') {
        root.PokemonModelLoader.startLazyPreload(root.POKEMON_SPECIES || [], isBusyFn);
      }
      return loadedCount;
    })();
    return preloadPromise;
  }

  function applyBoneRotationInPivotSpace(pivot, bone, restQuat, pivotAxis, angleRad) {
    if (!bone || !bone.parent || Math.abs(angleRad) < 1e-5) {
      if (bone && restQuat) bone.quaternion.copy(restQuat);
      return;
    }
    const pivotWorldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    pivot.getWorldQuaternion(pivotWorldQ);
    bone.parent.getWorldQuaternion(parentWorldQ);

    const relParentQ = pivotWorldQ.clone().invert().multiply(parentWorldQ);
    const deltaPivotQ = new THREE.Quaternion().setFromAxisAngle(pivotAxis, angleRad);
    bone.quaternion
      .copy(relParentQ)
      .invert()
      .multiply(deltaPivotQ)
      .multiply(relParentQ)
      .multiply(restQuat);
  }

  function findFirstChildBone(bone) {
    if (!bone || !bone.children) return null;
    for (let i = 0; i < bone.children.length; i += 1) {
      if (bone.children[i] && bone.children[i].isBone) return bone.children[i];
    }
    return null;
  }

  function relaxHumanoidSkeleton(pivot, clone, spec) {
    const bones = [];
    clone.traverse((obj) => {
      if (obj && obj.isBone) bones.push(obj);
    });
    if (bones.length < 4 || spec.walkKind !== 'humanoid') return null;

    const pick = (re) => bones.find((b) => re.test(b.name));
    const armL = pick(/(LeftArm|arm_l_1|Upperarm_L)/i);
    const armR = pick(/(RightArm|arm_r_1|Upperarm_R)/i);
    const foreL = pick(/(LeftForeArm|elbow_l_1|Elbow_L)/i);
    const foreR = pick(/(RightForeArm|elbow_r_1|Elbow_R)/i);
    const legL = pick(/(LeftUpLeg|leg_l_1|Upperleg_L)/i);
    const legR = pick(/(RightUpLeg|leg_r_1|Upperleg_R)/i);

    pivot.updateMatrixWorld(true);
    const down = new THREE.Vector3(0, -1, 0);
    const pivotWorldInv = new THREE.Matrix4().copy(pivot.matrixWorld).invert();
    const minFlare = spec.id === 'humdinger' ? 0.24 : spec.id === 'katie' ? 0.16 : 0.2;

    const dropArm = (armBone) => {
      if (!armBone) return;
      const child = findFirstChildBone(armBone);
      if (!child) return;
      let midBone = null;
      let dirEnd = child;
      if (child && !/elbow|forearm|wrist|hand/i.test(child.name)) {
        midBone = child;
        let cur = child;
        for (let step = 0; step < 3; step += 1) {
          const next = findFirstChildBone(cur);
          if (!next) break;
          dirEnd = next;
          if (/elbow|forearm/i.test(next.name)) break;
          cur = next;
        }
      }
      const pA = new THREE.Vector3().setFromMatrixPosition(armBone.matrixWorld).applyMatrix4(pivotWorldInv);
      const pB = new THREE.Vector3().setFromMatrixPosition(dirEnd.matrixWorld).applyMatrix4(pivotWorldInv);
      const armDir = pB.sub(pA);
      if (armDir.lengthSq() < 1e-8) return;
      armDir.normalize();
      const angleFromDown = Math.acos(THREE.MathUtils.clamp(armDir.dot(down), -1, 1));
      if (angleFromDown > minFlare + 0.06) {
        const dropAxis = new THREE.Vector3().crossVectors(armDir, down);
        if (dropAxis.lengthSq() > 1e-6) {
          dropAxis.normalize();
          const dropAngle = Math.max(0, angleFromDown - minFlare);
          if (midBone) {
            applyBoneRotationInPivotSpace(pivot, armBone, armBone.quaternion.clone(), dropAxis, dropAngle * 0.42);
            armBone.updateMatrixWorld(true);
            applyBoneRotationInPivotSpace(pivot, midBone, midBone.quaternion.clone(), dropAxis, dropAngle * 0.58);
            midBone.updateMatrixWorld(true);
          } else {
            applyBoneRotationInPivotSpace(pivot, armBone, armBone.quaternion.clone(), dropAxis, dropAngle);
            armBone.updateMatrixWorld(true);
          }
        }
      }
    };
    dropArm(armL);
    dropArm(armR);

    const controlled = [armL, armR, foreL, foreR, legL, legR].filter(Boolean);
    const rests = new Map(controlled.map((b) => [b, b.quaternion.clone()]));
    const latAxis = new THREE.Vector3(1, 0, 0);

    return {
      update(phase, isMoving, atkBump) {
        const s = isMoving ? Math.sin(phase) : 0;
        const armSwingL = isMoving ? s * 0.42 : atkBump * -0.5;
        const armSwingR = isMoving ? -s * 0.42 : atkBump * -0.5;
        if (armL) applyBoneRotationInPivotSpace(pivot, armL, rests.get(armL), latAxis, armSwingL);
        if (armR) applyBoneRotationInPivotSpace(pivot, armR, rests.get(armR), latAxis, armSwingR);
        if (foreL) applyBoneRotationInPivotSpace(pivot, foreL, rests.get(foreL), latAxis, -0.3);
        if (foreR) applyBoneRotationInPivotSpace(pivot, foreR, rests.get(foreR), latAxis, -0.3);
        if (legL) applyBoneRotationInPivotSpace(pivot, legL, rests.get(legL), latAxis, isMoving ? -s * 0.48 : 0);
        if (legR) applyBoneRotationInPivotSpace(pivot, legR, rests.get(legR), latAxis, isMoving ? s * 0.48 : 0);
      },
    };
  }

  function buildStaticHumanoidSkinDrop(pivot, clone, height, spec) {
    if (spec.walkKind !== 'humanoid') return null;
    const meshes = [];
    clone.traverse((obj) => {
      if (obj && obj.isMesh && !obj.isSkinnedMesh && obj.geometry) {
        meshes.push(obj);
      }
    });
    if (meshes.length === 0) return null;

    const H = Math.max(0.2, height);
    pivot.updateMatrixWorld(true);
    const pivotInv = new THREE.Matrix4().copy(pivot.matrixWorld).invert();

    const isTurbot = spec.id === 'captain_turbot';
    const shY = isTurbot ? 0.65 * H : 0.56 * H;
    const shX = isTurbot ? 0.095 * H : 0.145 * H;
    const hipY = isTurbot ? 0.44 * H : 0.4 * H;
    const hipX = isTurbot ? 0.055 * H : 0.08 * H;

    const rootBone = new THREE.Bone();
    const leftArm = new THREE.Bone();
    leftArm.position.set(shX, shY, 0);
    leftArm.rotation.order = 'XYZ';
    const rightArm = new THREE.Bone();
    rightArm.position.set(-shX, shY, 0);
    rightArm.rotation.order = 'XYZ';
    const leftLeg = new THREE.Bone();
    leftLeg.position.set(hipX, hipY, 0);
    const rightLeg = new THREE.Bone();
    rightLeg.position.set(-hipX, hipY, 0);
    const head = new THREE.Bone();
    head.position.set(0, 0.76 * H, 0);

    rootBone.add(leftArm, rightArm, leftLeg, rightLeg, head);
    const bones = [rootBone, leftArm, rightArm, leftLeg, rightLeg, head];
    const dropLeft = -(spec.armDropRad || 0.95);
    const dropRight = spec.armDropRad || 0.95;

    const skeleton = new THREE.Skeleton(bones);
    const armMinX = isTurbot ? 0.088 * H : 0.145 * H;
    const armYMin = isTurbot ? 0.55 * H : 0.46 * H;
    const armYMax = isTurbot ? 0.73 * H : 0.64 * H;
    const hipCutoff = isTurbot ? 0.45 * H : 0.4 * H;

    const skinnedMeshes = [];
    for (let mIdx = 0; mIdx < meshes.length; mIdx += 1) {
      const src = meshes[mIdx];
      const bakeMat = new THREE.Matrix4().multiplyMatrices(pivotInv, src.matrixWorld);
      const geom = src.geometry.clone();
      geom.applyMatrix4(bakeMat);

      const pos = geom.attributes.position;
      const count = pos.count;
      const skinIndices = new Uint16Array(count * 4);
      const skinWeights = new Float32Array(count * 4);

      for (let i = 0; i < count; i += 1) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        let b0 = 0;
        let w0 = 1;
        let b1 = 0;
        let w1 = 0;

        if (vy >= armYMin && vy <= armYMax && Math.abs(vx) > armMinX) {
          const wArm = THREE.MathUtils.clamp((Math.abs(vx) - armMinX) / (0.045 * H), 0, 1);
          b0 = vx >= 0 ? 1 : 2;
          w0 = wArm;
          b1 = 0;
          w1 = 1 - wArm;
        } else if (vy < hipCutoff) {
          const wLeg = THREE.MathUtils.clamp((hipCutoff - vy) / (0.06 * H), 0, 1);
          const seamBlend = THREE.MathUtils.clamp(Math.abs(vx) / (0.015 * H), 0, 1);
          b0 = vx >= 0 ? 3 : 4;
          w0 = wLeg * seamBlend;
          b1 = 0;
          w1 = 1 - w0;
        } else if (vy > 0.78 * H) {
          const wHead = THREE.MathUtils.clamp((vy - 0.78 * H) / (0.06 * H), 0, 1);
          b0 = 5;
          w0 = wHead;
          b1 = 0;
          w1 = 1 - wHead;
        }

        skinIndices[i * 4] = b0;
        skinIndices[i * 4 + 1] = b1;
        skinWeights[i * 4] = w0;
        skinWeights[i * 4 + 1] = w1;
      }

      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

      const sm = new THREE.SkinnedMesh(geom, src.material);
      sm.frustumCulled = false;
      skinnedMeshes.push(sm);
    }

    pivot.remove(clone);
    pivot.add(rootBone);
    pivot.updateMatrixWorld(true);
    skeleton.calculateInverses();
    skinnedMeshes.forEach((sm) => {
      pivot.add(sm);
      sm.updateMatrixWorld(true);
      sm.bind(skeleton, sm.matrixWorld);
    });

    bones[1].rotation.z = dropLeft;
    bones[2].rotation.z = dropRight;

    return {
      update(phase, isMoving, atkBump) {
        const s = isMoving ? Math.sin(phase) : 0;
        const legAmp = spec.id === 'princess' ? 0.36 : 0.54;
        bones[1].rotation.z = dropLeft;
        bones[2].rotation.z = dropRight;
        bones[1].rotation.x = isMoving ? s * 0.48 : atkBump * -0.45;
        bones[2].rotation.x = isMoving ? -s * 0.48 : atkBump * -0.45;
        bones[3].rotation.x = isMoving ? -s * legAmp : 0;
        bones[4].rotation.x = isMoving ? s * legAmp : 0;
      },
    };
  }

  function createNormalizedGlbPivot(entry, targetScale, facingYawOffset = 0) {
    const clone =
      SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(entry.scene) : entry.scene.clone();
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, facingYawOffset, 0);
    clone.updateMatrixWorld(true);

    clone.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = false;
        c.receiveShadow = false;
        c.frustumCulled = false;
      }
    });

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(0.01, size.x, size.y, size.z);
    const normScale = (targetScale * 1.45) / maxDim;
    clone.scale.multiplyScalar(normScale);
    clone.updateMatrixWorld(true);

    const boxAfter = new THREE.Box3().setFromObject(clone);
    const centerAfter = new THREE.Vector3();
    boxAfter.getCenter(centerAfter);
    clone.position.x -= centerAfter.x;
    clone.position.z -= centerAfter.z;
    clone.position.y -= boxAfter.min.y;
    clone.updateMatrixWorld(true);

    const height = Math.max(0.4, boxAfter.max.y - boxAfter.min.y);
    const pivot = new THREE.Group();
    pivot.add(clone);
    return { pivot, clone, height };
  }

  function buildProceduralDefenderMesh(spec) {
    const pivot = new THREE.Group();
    const color = spec.colorPrimary || '#3b82f6';
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.12 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.48, 6, 12), bodyMat);
    body.position.y = 0.52;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), headMat);
    head.position.y = 1.08;
    pivot.add(body, head);
    pivot.scale.setScalar(spec.scale || 1.0);
    return { pivot, height: 1.35 * (spec.scale || 1.0) };
  }

  function createDefenderVisual(unitId, cacheKeyOverride = null) {
    const spec =
      unitId === 'ryder'
        ? { ...Rules.RYDER_KING_CONFIG, walkKind: 'humanoid' }
        : Rules.DEFENDER_MAP[unitId] || Rules.DEFENDER_UNITS[0];
    const cacheKey = cacheKeyOverride || (unitId === 'ryder' ? 'king:ryder' : `def:${spec.id}`);
    const entry = glbCache.get(cacheKey);

    const container = new THREE.Group();
    let pivot;
    let height = 1.4;
    let isGlb = false;
    let rigCtrl = null;

    if (entry && entry.scene) {
      isGlb = true;
      const norm = createNormalizedGlbPivot(entry, spec.scale || 1.0, spec.modelFacingYaw || 0);
      pivot = norm.pivot;
      height = norm.height;
      rigCtrl =
        relaxHumanoidSkeleton(pivot, norm.clone, spec) ||
        buildStaticHumanoidSkinDrop(pivot, norm.clone, height, spec);
    } else {
      const fallback = buildProceduralDefenderMesh(spec);
      pivot = fallback.pivot;
      height = fallback.height;
    }

    container.add(pivot);

    return {
      group: container,
      pivot,
      height,
      isGlb,
      animate(time, stateMode, attackTimer, seed = 0) {
        const atkBump = attackTimer > 0 ? Math.sin((attackTimer / 0.28) * Math.PI) : 0;
        if (stateMode === 'ko') {
          pivot.position.y = 0.08;
          pivot.rotation.z = Math.PI * 0.42;
          pivot.rotation.x = 0.15;
          pivot.scale.setScalar(0.86);
          return;
        }
        pivot.scale.setScalar(1);
        pivot.rotation.z = 0;
        const phase = time * 11 + seed;
        if (rigCtrl) {
          rigCtrl.update(phase, stateMode === 'move', atkBump);
        }
        if (stateMode === 'move') {
          pivot.position.y = Math.abs(Math.sin(phase)) * 0.12 + atkBump * 0.1;
          pivot.rotation.z = Math.sin(phase) * 0.08;
          pivot.rotation.x = 0.12 + atkBump * 0.25;
        } else if (stateMode === 'attack') {
          pivot.position.y = Math.abs(Math.sin(time * 4 + seed)) * 0.04 + atkBump * 0.15;
          pivot.rotation.x = atkBump * 0.34;
          pivot.position.z = atkBump * 0.22;
        } else {
          pivot.position.y = Math.sin(time * 2.8 + seed) * 0.035;
          pivot.position.z = 0;
          pivot.rotation.x = 0;
        }
      },
    };
  }

  function findSpeciesDef(speciesId) {
    const list = root.POKEMON_SPECIES || [];
    return list.find((s) => s.id === speciesId) || list[0] || {
      id: speciesId,
      name: speciesId,
      body: '#ef4444',
      accent: '#facc15',
      belly: '#fef3c7',
      detail: '#ffffff',
      iris: '#1e293b',
      scale: 1,
      types: ['normal'],
      archetype: 'starter',
      sizeClass: 'md',
    };
  }

  function disposeObject3DSafely(rootObj) {
    if (!rootObj) return;
    const disposedMats = new Set();
    const disposedGeos = new Set();
    rootObj.traverse((node) => {
      if (node.userData) {
        if (node.userData.glbMixer && typeof node.userData.glbMixer.stopAllAction === 'function') {
          try {
            node.userData.glbMixer.stopAllAction();
            node.userData.glbMixer.uncacheRoot(node);
          } catch {}
          node.userData.glbMixer = null;
        }
        node.userData.disposed = true;
      }
      if (node.isSkinnedMesh && node.skeleton && typeof node.skeleton.dispose === 'function') {
        try {
          node.skeleton.dispose();
        } catch {}
      }
      if (node.isMesh) {
        if (node.geometry && node.geometry.userData && node.geometry.userData._staticCloned && !disposedGeos.has(node.geometry)) {
          disposedGeos.add(node.geometry);
          try {
            node.geometry.dispose();
          } catch {}
        }
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m) && (!m.userData || !m.userData._sharedAsset)) {
            disposedMats.add(m);
            try {
              m.dispose();
            } catch {}
          }
        }
      }
    });
    if (typeof rootObj.clear === 'function') {
      rootObj.clear();
    }
  }

  function simplifyEnemyForCrowdLod(visualRoot) {
    if (!visualRoot || visualRoot.userData._crowdLodApplied) return;
    visualRoot.userData._crowdLodApplied = true;
    visualRoot.traverse((child) => {
      if (!child.isMesh) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      let hideOverlay = false;
      for (const m of mats) {
        if (!m) continue;
        if (m.userData && (m.userData.isOuterShellOverlay || m.userData.isTranslucentOverlay || m.userData.isTranslucentFx)) {
          hideOverlay = true;
        }
        if (typeof m.envMapIntensity === 'number' && m.envMapIntensity > 0) {
          m.envMapIntensity = 0;
        }
      }
      if (hideOverlay) {
        child.visible = false;
      }
    });
  }

  function createEnemyVisual(enemySpec) {
    const sp = findSpeciesDef(enemySpec.speciesId);
    const isShiny = Boolean(enemySpec && enemySpec.isShiny);
    const group = new THREE.Group();
    let visualRoot = null;

    if (root.PokemonBuilder && typeof root.PokemonBuilder.buildPokemon3D === 'function') {
      visualRoot = root.PokemonBuilder.buildPokemon3D(sp, {
        isShiny,
        isDark: false,
        isLight: false,
        forShowcase: false,
      });
    } else {
      visualRoot = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 10, 8),
        new THREE.MeshStandardMaterial({ color: sp.body || '#ef4444', roughness: 0.5 })
      );
      mesh.position.y = 0.6;
      visualRoot.add(mesh);
    }

    // Remove built-in park blob shadow if PokemonBuilder added one (we attach our own crisp shadow ring)
    const oldShadow = visualRoot.getObjectByName && visualRoot.getObjectByName('blobShadow');
    if (oldShadow && oldShadow.parent) oldShadow.parent.remove(oldShadow);

    const baseEnemyRootScale = (enemySpec.scale || 1.0) * 0.68;
    visualRoot.scale.setScalar(baseEnemyRootScale);
    group.add(visualRoot);

    if (root.PokemonModelLoader && typeof root.PokemonModelLoader.upgradePokemonGroup === 'function') {
      root.PokemonModelLoader.upgradePokemonGroup(visualRoot, sp, isShiny, false, {
        scaleContext: 'overworld',
      });
    }

    return {
      group,
      visualRoot,
      animate(time, dt, enemyData, lodOpts = null) {
        const useLite = Boolean(lodOpts && (lodOpts.crowdLod || lodOpts.liteSkip));
        const animSpeed = (enemyData.slowAtkRemaining || 0) > 0 ? 0.65 : 1.0;
        const keepGrounded = enemyData.speciesId === 'lugia' || enemyData.speciesId === 'mega-blastoise';
        const ph = time * animSpeed * 5.2 + enemyData.uid * 0.67;

        // Always reset visualRoot baseline Y so animations never accumulate upward drift frame-over-frame!
        visualRoot.position.y = useLite && !keepGrounded ? Math.abs(Math.sin(ph)) * 0.085 : 0;

        if (!useLite && root.PokemonModelLoader && typeof root.PokemonModelLoader.animatePokemonGroup === 'function') {
          root.PokemonModelLoader.animatePokemonGroup(visualRoot, time * animSpeed, dt * animSpeed, {
            isMoving: true,
            phaseOffset: enemyData.uid * 0.53,
            disableHover: keepGrounded,
          });
        } else {
          // Ultra-lightweight hop & waddle for dense crowds / low-power devices (skips skeletal matrix walks)
          visualRoot.rotation.z = Math.sin(ph * 0.5) * 0.06;
        }

        // If GLB clip exists on a grounded giant boss, pin root Y cleanly to the arena lane
        if (keepGrounded) {
          visualRoot.position.y = 0;
        }

        const eqTimer = enemyData.earthquakeAnimTimer || 0;
        if (enemyData.speciesId === 'mega-blastoise' && eqTimer > 0) {
          const u = 1 - Math.max(0, Math.min(1, eqTimer / 0.72));
          if (u < 0.48) {
            const chargeT = u / 0.48;
            const charge = Math.sin(chargeT * Math.PI * 0.5);
            visualRoot.position.y = 0;
            visualRoot.position.z = -charge * 0.16;
            visualRoot.rotation.x = -charge * 0.18;
            visualRoot.scale.set(
              baseEnemyRootScale * (1 + 0.07 * charge),
              baseEnemyRootScale * (1 - 0.12 * charge),
              baseEnemyRootScale * (1 + 0.07 * charge)
            );
          } else {
            const slamT = (u - 0.48) / 0.52;
            const recoil = Math.sin(slamT * Math.PI);
            visualRoot.position.y = 0;
            visualRoot.position.z = recoil * 0.24;
            visualRoot.rotation.x = recoil * 0.34;
            visualRoot.scale.set(
              baseEnemyRootScale * (1 + 0.16 * recoil),
              baseEnemyRootScale * (1 - 0.14 * recoil),
              baseEnemyRootScale * (1 + 0.16 * recoil)
            );
          }
          return;
        }

        visualRoot.scale.setScalar(baseEnemyRootScale);
        if (enemyData.attackAnimTimer > 0) {
          if (enemyData.speciesId === 'lugia') {
            const u = Math.min(1, enemyData.attackAnimTimer / 0.42);
            const arc = Math.sin(u * Math.PI);
            visualRoot.position.y = 0;
            visualRoot.position.z = arc * 0.42;
            visualRoot.rotation.x = arc * 0.30;
          } else {
            const lunge = Math.sin((enemyData.attackAnimTimer / 0.25) * Math.PI) * 0.22;
            visualRoot.position.z = lunge;
            visualRoot.rotation.x = 0;
          }
        } else {
          visualRoot.position.z = 0;
          visualRoot.rotation.x = 0;
        }
      },
    };
  }

  root.PawPokeModels = {
    ensureDefenderModelsLoaded,
    loadDefenderGlbNow,
    preloadUpcomingWaveModels,
    createDefenderVisual,
    createEnemyVisual,
    disposeObject3DSafely,
    simplifyEnemyForCrowdLod,
    hasLoadedDefender: (unitId) => glbCache.has(unitId === 'ryder' ? 'king:ryder' : `def:${unitId}`),
    getDefenderPortrait: (unitId) => portraitCache.get(unitId) || null,
    renderDefenderPortrait,
    setSharedRenderer: (r) => {
      sharedMainRenderer = r || null;
    },
    onDefenderModelLoaded: (cb) => {
      if (typeof cb === 'function') loadListeners.add(cb);
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

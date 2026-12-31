// Unified 3D Model Manager: Reuses all Paw Patrol & Helper GLBs and all Pokémon 3D models
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.PawPokeRules;

  if (!THREE || !Rules) return;

  const MODEL_CACHE_NAME = Rules.MODEL_CACHE_NAME || 'paw-vs-pokemon-models-v1';
  const POKEMON_CUSTOM_GLB_URLS = {
    scyther: '/models/pokemon/pokemon_sv_scyther.glb',
    tyranitar: '/models/pokemon/tyranitar.glb',
    dragonite: '/models/pokemon/dragonite.glb',
  };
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

  function hasAnyMesh(scene) {
    if (!scene) return false;
    let found = false;
    scene.traverse((node) => {
      if (
        node &&
        node.isMesh &&
        node.geometry &&
        node.geometry.attributes &&
        node.geometry.attributes.position &&
        node.geometry.attributes.position.count > 0
      ) {
        found = true;
      }
    });
    return found;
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
        let gltf = null;
        let bustedStaleCache = false;
        if (cache) {
          const cached = await cache.match(absUrl, { ignoreSearch: true });
          if (cached && cached.ok) {
            try {
              const cachedBuf = await cached.arrayBuffer();
              if (cachedBuf && cachedBuf.byteLength > 2048) {
                const parsed = await parseGlbBuffer(loader, cachedBuf, baseDirUrl);
                if (hasAnyMesh(parsed.scene)) {
                  gltf = parsed;
                }
              }
            } catch {}
            if (!gltf) {
              bustedStaleCache = true;
              await cache.delete(absUrl, { ignoreSearch: true }).catch(() => {});
            }
          }
        }
        if (!gltf) {
          if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) {
            return null;
          }
          const resp = await fetch(absUrl, { cache: bustedStaleCache ? 'reload' : 'default' });
          if (!resp || !resp.ok) return null;
          const buffer = await resp.arrayBuffer();
          if (!buffer || buffer.byteLength <= 2048) {
            return null;
          }
          const parsed = await parseGlbBuffer(loader, buffer, baseDirUrl);
          if (!hasAnyMesh(parsed.scene)) {
            return null;
          }
          gltf = parsed;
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
        preserveDrawingBuffer: false,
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
    const spec = unitId === 'ryder' ? Rules.RYDER_KING_CONFIG : Rules.DEFENDER_MAP[unitId];
    if (!spec) return null;
    const entry = glbCache.get(unitId === 'ryder' ? 'king:ryder' : `def:${unitId}`);
    if (!ensurePortraitRig()) return null;

    try {
      let pivot;
      let height = 1.4;
      let rigCtrl = null;
      if (entry && entry.scene && hasAnyMesh(entry.scene)) {
        const norm = createNormalizedGlbPivot(entry, 1.0, spec.modelFacingYaw || 0);
        pivot = norm.pivot;
        height = norm.height;
        rigCtrl =
          relaxHumanoidSkeleton(pivot, norm.clone, spec) ||
          buildStaticHumanoidSkinDrop(pivot, norm.clone, norm.height, spec);
      } else {
        const fallback = buildProceduralDefenderMesh(spec);
        pivot = fallback.pivot;
        height = fallback.height;
        rigCtrl = fallback.rigCtrl;
      }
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

  function notifyLoaded(unitId, isMighty = false) {
    for (const cb of loadListeners) {
      try {
        cb(unitId, Boolean(isMighty));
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
          if (POKEMON_CUSTOM_GLB_URLS[spId]) {
            await loadSingleGlb(`enemy:${spId}`, POKEMON_CUSTOM_GLB_URLS[spId]).catch(() => null);
          } else if (root.PokemonModelLoader && typeof root.PokemonModelLoader.preloadSpecies === 'function') {
            await root.PokemonModelLoader.preloadSpecies(spId, false).catch(() => null);
          }
          await yieldToBrowserIdle(isLowPowerDevice() ? 70 : 32);
        }
      } finally {
        waveLookaheadRunning = false;
      }
    })();
  }

  function loadDefenderGlbNow(unitId, isMighty = false) {
    const unit = Rules.DEFENDER_MAP[unitId];
    const useMighty = Boolean(isMighty && unit && unit.mighty && unit.mighty.modelUrl);
    const cacheKey = useMighty ? `mighty:${unitId}` : (unitId === 'ryder' ? 'king:ryder' : `def:${unitId}`);
    const url = useMighty
      ? unit.mighty.modelUrl
      : unitId === 'ryder'
        ? Rules.RYDER_KING_CONFIG.modelUrl
        : (unit?.modelUrl);
    if (!url) return Promise.resolve(null);
    return loadSingleGlb(cacheKey, url).then((entry) => {
      if (entry) notifyLoaded(unitId, useMighty);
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
      // Load Ryder first, then stagger Paw Patrol defenders & Mighty Pup forms cleanly
      // so the main thread never hitches on startup or low-RAM devices!
      const queue = [
        { key: 'king:ryder', id: 'ryder', isMighty: false, url: Rules.RYDER_KING_CONFIG.modelUrl },
        ...Rules.DEFENDER_UNITS.map((u) => ({ key: `def:${u.id}`, id: u.id, isMighty: false, url: u.modelUrl })),
        ...Rules.DEFENDER_UNITS
          .filter((u) => u.mighty && u.mighty.modelUrl)
          .map((u) => ({ key: `mighty:${u.id}`, id: u.id, isMighty: true, url: u.mighty.modelUrl })),
        ...Object.entries(POKEMON_CUSTOM_GLB_URLS).map(([spId, url]) => ({
          key: `enemy:${spId}`,
          id: `enemy:${spId}`,
          isMighty: false,
          url,
        })),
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
            notifyLoaded(item.id, item.isMighty);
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

  function applyBoneDualAxisInPivotSpace(pivot, bone, restQuat, axisA, angleA, axisB, angleB) {
    if (!bone || !bone.parent || (Math.abs(angleA) < 1e-5 && Math.abs(angleB) < 1e-5)) {
      if (bone && restQuat) bone.quaternion.copy(restQuat);
      return;
    }
    const pivotWorldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    pivot.getWorldQuaternion(pivotWorldQ);
    bone.parent.getWorldQuaternion(parentWorldQ);

    const relParentQ = pivotWorldQ.clone().invert().multiply(parentWorldQ);
    const qA = new THREE.Quaternion().setFromAxisAngle(axisA, angleA);
    const qB = new THREE.Quaternion().setFromAxisAngle(axisB, angleB);
    const deltaPivotQ = qB.multiply(qA);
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

  function stripChainNodes(rootObj) {
    if (!rootObj) return;
    const toRemove = [];
    rootObj.traverse((node) => {
      if (node === rootObj) return;
      if (node.isSkinnedMesh && node.skeleton && Array.isArray(node.skeleton.bones) && node.geometry) {
        const chainBoneSet = new Set();
        node.skeleton.bones.forEach((b, idx) => {
          if (b && b.name && /chain|prop_skye_twist/i.test(b.name)) chainBoneSet.add(idx);
        });
        if (chainBoneSet.size > 0) {
          const skinIdx = node.geometry.attributes && node.geometry.attributes.skinIndex;
          const skinWt = node.geometry.attributes && node.geometry.attributes.skinWeight;
          if (skinIdx && skinWt) {
            const count = skinIdx.count;
            let chainVerts = 0;
            const isChainVert = new Uint8Array(count);
            for (let v = 0; v < count; v++) {
              for (let k = 0; k < 4; k++) {
                const bi = Math.round(skinIdx.array[v * 4 + k]);
                const w = skinWt.array[v * 4 + k];
                if (w > 0.1 && chainBoneSet.has(bi)) {
                  isChainVert[v] = 1;
                  chainVerts++;
                  break;
                }
              }
            }
            if (chainVerts >= count) {
              toRemove.push(node);
              return;
            }
            if (chainVerts > 0 && node.geometry.index) {
              const clonedGeo = node.geometry.clone();
              const idxArr = clonedGeo.index.array;
              const kept = [];
              for (let i = 0; i < idxArr.length; i += 3) {
                if (!isChainVert[idxArr[i]] && !isChainVert[idxArr[i + 1]] && !isChainVert[idxArr[i + 2]]) {
                  kept.push(idxArr[i], idxArr[i + 1], idxArr[i + 2]);
                }
              }
              clonedGeo.setIndex(kept);
              node.geometry = clonedGeo;
            }
          }
        }
      }
      if (!node.isBone && node.name && /chain|prop_skye_twist/i.test(node.name)) {
        toRemove.push(node);
      }
    });
    for (const node of toRemove) {
      if (node.parent) {
        node.parent.remove(node);
      }
    }
  }

  function createNormalizedGlbPivot(entry, targetScale, facingYawOffset = 0, useHeightNorm = false) {
    const clone =
      SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(entry.scene) : entry.scene.clone();
    stripChainNodes(clone);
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
    const maxDim = useHeightNorm
      ? Math.max(0.01, size.y)
      : Math.max(0.01, size.x, size.y, size.z);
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

  const PUP_CONFIGS = {
    chase: {
      furColor: '#9a5b25',
      muzzleColor: '#efc086',
      gearColor: '#2563eb',
      gearDark: '#1e3a8a',
      accentColor: '#facc15',
      hatType: 'police',
      earType: 'pointy',
      packTool: 'net_drone',
    },
    marshall: {
      furColor: '#f8fafc',
      muzzleColor: '#ffffff',
      gearColor: '#ef4444',
      gearDark: '#991b1b',
      accentColor: '#fde047',
      hatType: 'fire',
      earType: 'floppy',
      packTool: 'water_cannons',
    },
    skye: {
      furColor: '#d9a473',
      muzzleColor: '#f8dfc2',
      gearColor: '#ec4899',
      gearDark: '#9d174d',
      accentColor: '#67e8f9',
      hatType: 'pilot',
      earType: 'curly',
      packTool: 'jet_wings',
    },
    rubble: {
      furColor: '#d7a86e',
      muzzleColor: '#f5dec0',
      gearColor: '#eab308',
      gearDark: '#a16207',
      accentColor: '#334155',
      hatType: 'builder',
      earType: 'floppy',
      packTool: 'excavator',
    },
    rocky: {
      furColor: '#9c8b83',
      muzzleColor: '#e2d7d2',
      gearColor: '#22c55e',
      gearDark: '#15803d',
      accentColor: '#bef264',
      hatType: 'cap',
      earType: 'mixed',
      packTool: 'claw',
    },
    zuma: {
      furColor: '#b56e35',
      muzzleColor: '#e8b384',
      gearColor: '#f97316',
      gearDark: '#9a3412',
      accentColor: '#38bdf8',
      hatType: 'water',
      earType: 'floppy',
      packTool: 'scuba_jets',
    },
  };

  function buildProceduralDefenderMesh(spec, isMighty = false) {
    const pivot = new THREE.Group();
    const id = spec.id;
    const isPup = Boolean(PUP_CONFIGS[id] || spec.walkKind === 'pup');
    let rigCtrl = null;
    let baseHeight = 1.35;

    const makeMat = (hex, roughness = 0.52, metalness = 0.08) =>
      new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    const whiteMat = makeMat('#ffffff', 0.28, 0.02);
    const darkMat = makeMat('#1e293b', 0.45, 0.1);

    if (isPup) {
      const cfg = PUP_CONFIGS[id] || {
        furColor: '#9a5b25',
        muzzleColor: '#efc086',
        gearColor: spec.colorPrimary || '#2563eb',
        gearDark: '#1e3a8a',
        accentColor: '#facc15',
        hatType: 'police',
        earType: 'pointy',
        packTool: 'none',
      };

      const furMat = makeMat(cfg.furColor, 0.72, 0.04);
      const muzzleMat = makeMat(cfg.muzzleColor, 0.68, 0.02);
      const gearMat = isMighty
        ? new THREE.MeshStandardMaterial({ color: cfg.gearColor, emissive: cfg.gearColor, emissiveIntensity: 0.32, roughness: 0.3, metalness: 0.32 })
        : makeMat(cfg.gearColor, 0.42, 0.14);
      const gearDarkMat = makeMat(cfg.gearDark, 0.45, 0.16);
      const accentMat = isMighty
        ? new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 0.72, roughness: 0.22, metalness: 0.5 })
        : makeMat(cfg.accentColor, 0.35, 0.32);

      const rig = new THREE.Group();
      pivot.add(rig);

      const bodyWidth = id === 'rubble' ? 0.52 : 0.44;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(bodyWidth * 0.5, 0.42, 6, 12), gearMat);
      body.rotation.x = Math.PI * 0.5;
      body.position.set(0, 0.48, 0);
      rig.add(body);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 12), gearDarkMat);
      collar.rotation.x = 0.3;
      collar.position.set(0, 0.58, 0.22);
      rig.add(collar);

      const badge = new THREE.Mesh(new THREE.CylinderGeometry(isMighty ? 0.115 : 0.085, 0.085, 0.05, 10), accentMat);
      badge.position.set(0, 0.55, 0.34);
      rig.add(badge);

      if (isMighty) {
        const cape = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.04, 0.52),
          new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 0.38, roughness: 0.35 })
        );
        cape.position.set(0, 0.68, -0.22);
        cape.rotation.x = -0.35;
        const crownStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
        crownStar.position.set(0, 1.18, 0.16);
        rig.add(cape, crownStar);
      }

      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.36), gearMat);
      pack.position.set(0, 0.72, -0.06);
      const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.38), accentMat);
      packTrim.position.set(0, 0.78, -0.06);
      rig.add(pack, packTrim);

      if (cfg.packTool === 'water_cannons') {
        [-0.18, 0.18].forEach((x) => {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.30, 8), makeMat('#e2e8f0', 0.3, 0.5));
          tube.rotation.x = Math.PI * 0.48;
          tube.position.set(x, 0.84, 0.06);
          const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 8), gearMat);
          tip.rotation.x = Math.PI * 0.48;
          tip.position.set(x, 0.84, 0.22);
          rig.add(tube, tip);
        });
      } else if (cfg.packTool === 'jet_wings') {
        [-0.28, 0.28].forEach((x, i) => {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.18), makeMat('#f472b6', 0.35, 0.3));
          wing.position.set(x, 0.74, -0.06);
          wing.rotation.z = (i === 0 ? -1 : 1) * 0.25;
          rig.add(wing);
        });
      } else if (cfg.packTool === 'excavator') {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), gearDarkMat);
        arm.position.set(0.12, 0.90, -0.10);
        arm.rotation.x = -0.38;
        const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.16), gearMat);
        bucket.position.set(0.12, 1.0, 0.02);
        rig.add(arm, bucket);
      } else if (cfg.packTool === 'claw') {
        const clawArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 6), gearDarkMat);
        clawArm.position.set(-0.12, 0.90, -0.06);
        clawArm.rotation.x = 0.32;
        rig.add(clawArm);
      } else if (cfg.packTool === 'scuba_jets') {
        [-0.14, 0.14].forEach((x) => {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 8), gearMat);
          tank.position.set(x, 0.78, -0.18);
          rig.add(tank);
        });
      } else if (cfg.packTool === 'net_drone') {
        const drone = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8), darkMat);
        drone.position.set(0, 0.92, -0.06);
        rig.add(drone);
      }

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.54, -0.28);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), furMat);
      tail.rotation.x = -0.72;
      tail.position.set(0, 0.1, -0.1);
      tailPivot.add(tail);
      rig.add(tailPivot);

      const legGeo = new THREE.CapsuleGeometry(0.08, 0.24, 4, 8);
      const pawGeo = new THREE.SphereGeometry(0.09, 10, 8);
      const legConfigs = [
        { key: 'fl', x: 0.16, z: 0.18, mat: muzzleMat },
        { key: 'fr', x: -0.16, z: 0.18, mat: muzzleMat },
        { key: 'bl', x: 0.16, z: -0.18, mat: furMat },
        { key: 'br', x: -0.16, z: -0.18, mat: furMat },
      ];
      const legs = {};
      legConfigs.forEach((c) => {
        const p = new THREE.Group();
        p.position.set(c.x, 0.32, c.z);
        const lMesh = new THREE.Mesh(legGeo, c.mat);
        lMesh.position.set(0, -0.12, 0);
        const paw = new THREE.Mesh(pawGeo, muzzleMat);
        paw.scale.set(1.15, 0.72, 1.25);
        paw.position.set(0, -0.24, 0.03);
        p.add(lMesh, paw);
        rig.add(p);
        legs[c.key] = p;
      });

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.80, 0.22);
      rig.add(headPivot);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), furMat);
      headPivot.add(head);

      if (id === 'marshall') {
        [
          [0.22, 0.10, 0.10, 0.065],
          [-0.22, 0.08, 0.12, 0.07],
          [0.12, 0.18, -0.16, 0.06],
          [-0.14, -0.06, 0.20, 0.055],
        ].forEach(([sx, sy, sz, sr]) => {
          const spot = new THREE.Mesh(new THREE.SphereGeometry(sr, 8, 8), darkMat);
          spot.position.set(sx, sy, sz);
          headPivot.add(spot);
        });
      }

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), muzzleMat);
      muzzle.scale.set(1.0, 0.85, 1.15);
      muzzle.position.set(0, -0.06, 0.20);
      headPivot.add(muzzle);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), darkMat);
      nose.scale.set(1.0, 0.75, 0.85);
      nose.position.set(0, -0.02, 0.34);
      headPivot.add(nose);

      [-0.11, 0.11].forEach((ex) => {
        const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), whiteMat);
        eyeW.position.set(ex, 0.06, 0.22);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
        pupil.position.set(ex, 0.06, 0.275);
        headPivot.add(eyeW, pupil);
      });

      if (cfg.earType === 'pointy') {
        [-0.18, 0.18].forEach((ex) => {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 8), furMat);
          ear.position.set(ex, 0.28, -0.04);
          ear.rotation.z = ex > 0 ? -0.22 : 0.22;
          headPivot.add(ear);
        });
      } else if (cfg.earType === 'curly') {
        [-0.24, 0.24].forEach((ex) => {
          [0.06, -0.04, -0.14].forEach((ey, i) => {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), furMat);
            puff.position.set(ex, ey, -0.04 + (i % 2) * 0.03);
            headPivot.add(puff);
          });
        });
      } else if (cfg.earType === 'mixed') {
        const earUp = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 8), furMat);
        earUp.position.set(0.18, 0.26, -0.04);
        earUp.rotation.z = -0.2;
        const earFlop = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 4, 8), furMat);
        earFlop.position.set(-0.25, -0.02, -0.04);
        earFlop.rotation.z = -0.25;
        headPivot.add(earUp, earFlop);
      } else {
        const earMat = id === 'marshall' ? darkMat : furMat;
        [-0.25, 0.25].forEach((ex) => {
          const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.20, 4, 8), earMat);
          ear.position.set(ex, -0.02, -0.04);
          ear.rotation.z = ex > 0 ? 0.25 : -0.25;
          headPivot.add(ear);
        });
      }

      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, 0.22, 0);
      headPivot.add(hatGroup);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
        gearMat
      );
      hatGroup.add(dome);

      if (cfg.hatType === 'police' || cfg.hatType === 'cap' || cfg.hatType === 'water') {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.22), gearDarkMat);
        visor.position.set(0, 0.01, 0.20);
        hatGroup.add(visor);
      } else if (cfg.hatType === 'fire' || cfg.hatType === 'builder') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.05, 14), gearMat);
        hatGroup.add(brim);
      } else if (cfg.hatType === 'pilot') {
        [-0.12, 0.12].forEach((gx) => {
          const goggle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), accentMat);
          goggle.rotation.x = Math.PI * 0.5;
          goggle.position.set(gx, 0.08, 0.22);
          hatGroup.add(goggle);
        });
      }

      const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), accentMat);
      emblem.position.set(0, 0.14, 0.22);
      hatGroup.add(emblem);

      baseHeight = 1.35;
      rigCtrl = {
        update(phase, isMoving, atkBump) {
          const s = isMoving ? Math.sin(phase) : 0;
          legs.fl.rotation.x = isMoving ? s * 0.65 : atkBump * -0.45;
          legs.br.rotation.x = isMoving ? s * 0.65 : 0;
          legs.fr.rotation.x = isMoving ? -s * 0.65 : atkBump * -0.45;
          legs.bl.rotation.x = isMoving ? -s * 0.65 : 0;
          tailPivot.rotation.y = Math.sin(phase * 1.4) * 0.45;
          headPivot.rotation.x = atkBump * 0.35 + (isMoving ? Math.sin(phase * 0.5) * 0.05 : 0);
        },
      };
    } else if (id === 'robo_dog') {
      const metalMat = makeMat('#94a3b8', 0.32, 0.65);
      const darkMetal = makeMat('#475569', 0.38, 0.55);
      const cyanGlow = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });

      const rig = new THREE.Group();
      pivot.add(rig);

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.46, 6, 12), metalMat);
      body.rotation.x = Math.PI * 0.5;
      body.position.set(0, 0.46, 0);
      rig.add(body);

      [-0.14, 0.14].forEach((x) => {
        const booster = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.28, 8), darkMetal);
        booster.rotation.x = Math.PI * 0.5;
        booster.position.set(x, 0.68, -0.12);
        const glowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 8), cyanGlow);
        glowRing.rotation.x = Math.PI * 0.5;
        glowRing.position.set(x, 0.68, -0.27);
        rig.add(booster, glowRing);
      });

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.52, -0.28);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.28, 6), darkMetal);
      ant.rotation.x = -0.65;
      ant.position.set(0, 0.12, -0.08);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), cyanGlow);
      tip.position.set(0, 0.24, -0.18);
      tailPivot.add(ant, tip);
      rig.add(tailPivot);

      const legGeo = new THREE.CapsuleGeometry(0.075, 0.24, 4, 8);
      const pawGeo = new THREE.BoxGeometry(0.12, 0.06, 0.16);
      const legs = {};
      [
        { key: 'fl', x: 0.16, z: 0.18 },
        { key: 'fr', x: -0.16, z: 0.18 },
        { key: 'bl', x: 0.16, z: -0.18 },
        { key: 'br', x: -0.16, z: -0.18 },
      ].forEach((c) => {
        const p = new THREE.Group();
        p.position.set(c.x, 0.30, c.z);
        const lm = new THREE.Mesh(legGeo, metalMat);
        lm.position.set(0, -0.11, 0);
        const pw = new THREE.Mesh(pawGeo, darkMetal);
        pw.position.set(0, -0.23, 0.02);
        p.add(lm, pw);
        rig.add(p);
        legs[c.key] = p;
      });

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.78, 0.22);
      rig.add(headPivot);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.38), metalMat);
      headPivot.add(head);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.06), cyanGlow);
      visor.position.set(0, 0.04, 0.20);
      headPivot.add(visor);

      [-0.16, 0.16].forEach((x) => {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.10), darkMetal);
        ear.position.set(x, 0.20, -0.06);
        ear.rotation.z = x > 0 ? -0.2 : 0.2;
        headPivot.add(ear);
      });

      baseHeight = 1.30;
      rigCtrl = {
        update(phase, isMoving, atkBump) {
          const s = isMoving ? Math.sin(phase) : 0;
          legs.fl.rotation.x = isMoving ? s * 0.62 : atkBump * -0.42;
          legs.br.rotation.x = isMoving ? s * 0.62 : 0;
          legs.fr.rotation.x = isMoving ? -s * 0.62 : atkBump * -0.42;
          legs.bl.rotation.x = isMoving ? -s * 0.62 : 0;
          tailPivot.rotation.y = Math.sin(phase * 1.6) * 0.5;
          headPivot.rotation.x = atkBump * 0.3;
        },
      };
    } else if (id === 'cali') {
      const furMat = makeMat('#c084fc', 0.68, 0.02);
      const innerEarMat = makeMat('#f472b6', 0.65, 0.02);
      const emeraldEyes = makeMat('#10b981', 0.3, 0.1);

      const rig = new THREE.Group();
      pivot.add(rig);

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.38, 6, 12), furMat);
      body.rotation.x = Math.PI * 0.5;
      body.position.set(0, 0.38, 0);
      rig.add(body);

      const bib = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), whiteMat);
      bib.scale.set(0.9, 1.1, 0.6);
      bib.position.set(0, 0.42, 0.16);
      rig.add(bib);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.44, -0.24);
      const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.32, 8), furMat);
      tailMesh.rotation.x = 0.5;
      tailMesh.position.set(0, 0.16, -0.06);
      tailPivot.add(tailMesh);
      rig.add(tailPivot);

      const legGeo = new THREE.CapsuleGeometry(0.065, 0.20, 4, 8);
      const pawGeo = new THREE.SphereGeometry(0.075, 8, 8);
      const legs = {};
      [
        { key: 'fl', x: 0.12, z: 0.15 },
        { key: 'fr', x: -0.12, z: 0.15 },
        { key: 'bl', x: 0.12, z: -0.15 },
        { key: 'br', x: -0.12, z: -0.15 },
      ].forEach((c) => {
        const p = new THREE.Group();
        p.position.set(c.x, 0.24, c.z);
        const lm = new THREE.Mesh(legGeo, furMat);
        lm.position.set(0, -0.09, 0);
        const pw = new THREE.Mesh(pawGeo, whiteMat);
        pw.position.set(0, -0.18, 0.02);
        p.add(lm, pw);
        rig.add(p);
        legs[c.key] = p;
      });

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.66, 0.18);
      rig.add(headPivot);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), furMat);
      headPivot.add(head);

      [-0.13, 0.13].forEach((x) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 6), furMat);
        ear.position.set(x, 0.20, 0);
        ear.rotation.z = x > 0 ? -0.25 : 0.25;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), innerEarMat);
        inner.position.set(x, 0.20, 0.02);
        inner.rotation.z = x > 0 ? -0.25 : 0.25;
        headPivot.add(ear, inner);
      });

      [-0.08, 0.08].forEach((x) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), emeraldEyes);
        eye.position.set(x, 0.04, 0.18);
        headPivot.add(eye);
      });
      const catNose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), innerEarMat);
      catNose.position.set(0, -0.02, 0.22);
      headPivot.add(catNose);

      baseHeight = 1.15;
      rigCtrl = {
        update(phase, isMoving, atkBump) {
          const s = isMoving ? Math.sin(phase) : 0;
          legs.fl.rotation.x = isMoving ? s * 0.65 : atkBump * -0.4;
          legs.br.rotation.x = isMoving ? s * 0.65 : 0;
          legs.fr.rotation.x = isMoving ? -s * 0.65 : atkBump * -0.4;
          legs.bl.rotation.x = isMoving ? -s * 0.65 : 0;
          tailPivot.rotation.y = Math.sin(phase * 1.5) * 0.5;
          headPivot.rotation.x = atkBump * 0.3;
        },
      };
    } else if (id === 'mandy') {
      const brownFur = makeMat('#b45309', 0.72, 0.02);
      const peachSkin = makeMat('#fed7aa', 0.65, 0.02);

      const rig = new THREE.Group();
      pivot.add(rig);

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.36, 6, 12), brownFur);
      body.rotation.x = 0.22;
      body.position.set(0, 0.45, 0);
      rig.add(body);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.36, -0.16);
      const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.38, 8), brownFur);
      tailMesh.rotation.x = -0.9;
      tailMesh.position.set(0, 0.14, -0.12);
      tailPivot.add(tailMesh);
      rig.add(tailPivot);

      const limbGeo = new THREE.CapsuleGeometry(0.06, 0.24, 4, 8);
      const limbs = {};
      [
        { key: 'fl', x: 0.16, y: 0.52, z: 0.10 },
        { key: 'fr', x: -0.16, y: 0.52, z: 0.10 },
        { key: 'bl', x: 0.14, y: 0.28, z: -0.10 },
        { key: 'br', x: -0.14, y: 0.28, z: -0.10 },
      ].forEach((c) => {
        const p = new THREE.Group();
        p.position.set(c.x, c.y, c.z);
        const lm = new THREE.Mesh(limbGeo, brownFur);
        lm.position.set(0, -0.12, 0);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), peachSkin);
        hand.position.set(0, -0.22, 0);
        p.add(lm, hand);
        rig.add(p);
        limbs[c.key] = p;
      });

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.74, 0.12);
      rig.add(headPivot);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), brownFur);
      headPivot.add(head);

      const face = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), peachSkin);
      face.scale.set(0.9, 0.85, 0.6);
      face.position.set(0, -0.02, 0.16);
      headPivot.add(face);

      [-0.22, 0.22].forEach((x) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), peachSkin);
        ear.scale.set(0.4, 1, 1);
        ear.position.set(x, 0.04, 0);
        headPivot.add(ear);
      });

      [-0.08, 0.08].forEach((x) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
        eye.position.set(x, 0.05, 0.21);
        headPivot.add(eye);
      });

      baseHeight = 1.25;
      rigCtrl = {
        update(phase, isMoving, atkBump) {
          const s = isMoving ? Math.sin(phase) : 0;
          limbs.fl.rotation.x = isMoving ? s * 0.65 : atkBump * -0.55;
          limbs.fr.rotation.x = isMoving ? -s * 0.65 : atkBump * -0.55;
          limbs.bl.rotation.x = isMoving ? -s * 0.55 : 0;
          limbs.br.rotation.x = isMoving ? s * 0.55 : 0;
          tailPivot.rotation.y = Math.sin(phase * 1.5) * 0.5;
          headPivot.rotation.x = atkBump * 0.3;
        },
      };
    } else {
      const skinMat = makeMat('#fcd34d', 0.62, 0.02);
      let shirtColor = spec.colorPrimary || '#ef4444';
      let pantsColor = '#1d4ed8';
      let hatColor = '#3b82f6';
      let hairColor = '#78350f';

      if (id === 'ryder') {
        shirtColor = '#ef4444';
        pantsColor = '#1d4ed8';
        hairColor = '#78350f';
      } else if (id === 'carlos') {
        shirtColor = '#16a34a';
        pantsColor = '#a16207';
        hatColor = '#d97706';
        hairColor = '#451a03';
      } else if (id === 'katie') {
        shirtColor = '#ec4899';
        pantsColor = '#38bdf8';
        hatColor = '#2dd4bf';
        hairColor = '#facc15';
      } else if (id === 'captain_turbot') {
        shirtColor = '#0284c7';
        pantsColor = '#0369a1';
        hatColor = '#f8fafc';
        hairColor = '#64748b';
      } else if (id === 'princess') {
        shirtColor = '#db2777';
        pantsColor = '#9333ea';
        hatColor = '#facc15';
        hairColor = '#d97706';
      } else if (id === 'humdinger') {
        shirtColor = '#7e22ce';
        pantsColor = '#581c87';
        hatColor = '#6b21a8';
        hairColor = '#f8fafc';
      }

      const shirtMat = makeMat(shirtColor, 0.5, 0.08);
      const pantsMat = makeMat(pantsColor, 0.55, 0.06);
      const hairMat = makeMat(hairColor, 0.7, 0.02);
      const hatMat = makeMat(hatColor, 0.45, 0.15);

      const rig = new THREE.Group();
      pivot.add(rig);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.28), shirtMat);
      torso.position.set(0, 0.88, 0);
      rig.add(torso);

      if (id === 'ryder') {
        const vestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.04), whiteMat);
        vestTrim.position.set(0, 0.88, 0.14);
        rig.add(vestTrim);
      }

      if (id === 'princess') {
        const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.65, 12), shirtMat);
        skirt.position.set(0, 0.45, 0);
        rig.add(skirt);
      }

      if (id === 'humdinger') {
        const coatTails = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.35, 0.08), pantsMat);
        coatTails.position.set(0, 0.60, -0.14);
        coatTails.rotation.x = -0.2;
        rig.add(coatTails);
      }

      const armGeo = new THREE.CapsuleGeometry(0.065, 0.32, 4, 8);
      const armL = new THREE.Group();
      armL.position.set(0.28, 1.05, 0);
      const armLMesh = new THREE.Mesh(armGeo, shirtMat);
      armLMesh.position.set(0, -0.18, 0);
      const handL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMat);
      handL.position.set(0, -0.34, 0);
      armL.add(armLMesh, handL);

      const armR = new THREE.Group();
      armR.position.set(-0.28, 1.05, 0);
      const armRMesh = new THREE.Mesh(armGeo, shirtMat);
      armRMesh.position.set(0, -0.18, 0);
      const handR = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMat);
      handR.position.set(0, -0.34, 0);
      armR.add(armRMesh, handR);

      if (id === 'ryder') {
        const pupPad = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.05, 0.14),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.6 })
        );
        pupPad.position.set(0, -0.28, 0.04);
        armL.add(pupPad);
      }

      rig.add(armL, armR);

      const legGeo = new THREE.CapsuleGeometry(0.08, 0.42, 4, 8);
      const shoeGeo = new THREE.BoxGeometry(0.14, 0.08, 0.22);
      const legL = new THREE.Group();
      legL.position.set(0.13, 0.58, 0);
      const legLMesh = new THREE.Mesh(legGeo, pantsMat);
      legLMesh.position.set(0, -0.20, 0);
      const shoeL = new THREE.Mesh(shoeGeo, darkMat);
      shoeL.position.set(0, -0.42, 0.04);
      legL.add(legLMesh, shoeL);

      const legR = new THREE.Group();
      legR.position.set(-0.13, 0.58, 0);
      const legRMesh = new THREE.Mesh(legGeo, pantsMat);
      legRMesh.position.set(0, -0.20, 0);
      const shoeR = new THREE.Mesh(shoeGeo, darkMat);
      shoeR.position.set(0, -0.42, 0.04);
      legR.add(legRMesh, shoeR);

      rig.add(legL, legR);

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 1.34, 0);
      rig.add(headPivot);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
      headPivot.add(head);

      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      hair.position.set(0, 0.04, 0);
      headPivot.add(hair);

      [-0.08, 0.08].forEach((x) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
        eye.position.set(x, 0.02, 0.22);
        headPivot.add(eye);
      });

      if (id === 'humdinger') {
        const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 14), hatMat);
        hatBrim.position.set(0, 0.22, 0);
        const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.38, 14), hatMat);
        hatCrown.position.set(0, 0.42, 0);
        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.07, 14), darkMat);
        ribbon.position.set(0, 0.26, 0);
        headPivot.add(hatBrim, hatCrown, ribbon);

        const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.20, 4, 8), whiteMat);
        stache.rotation.z = Math.PI * 0.5;
        stache.position.set(0, -0.08, 0.24);
        headPivot.add(stache);
      } else if (id === 'princess') {
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.16, 8, 1, true), hatMat);
        crown.position.set(0, 0.28, 0);
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), makeMat('#ef4444', 0.2, 0.3));
        gem.position.set(0, 0.34, 0.18);
        headPivot.add(crown, gem);
      } else if (id === 'captain_turbot') {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.12, 14), hatMat);
        cap.position.set(0, 0.25, 0);
        const anchor = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), makeMat('#facc15', 0.3, 0.4));
        anchor.position.set(0, 0.25, 0.24);
        headPivot.add(cap, anchor);
      } else if (id === 'carlos') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 14), hatMat);
        brim.position.set(0, 0.20, 0);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hatMat);
        crown.position.set(0, 0.20, 0);
        headPivot.add(brim, crown);
      }

      baseHeight = 1.62;
      rigCtrl = {
        update(phase, isMoving, atkBump) {
          const s = isMoving ? Math.sin(phase) : 0;
          armL.rotation.x = isMoving ? s * 0.52 : atkBump * -0.65;
          armR.rotation.x = isMoving ? -s * 0.52 : atkBump * -0.65;
          legL.rotation.x = isMoving ? -s * 0.55 : 0;
          legR.rotation.x = isMoving ? s * 0.55 : 0;
          headPivot.rotation.x = atkBump * 0.25;
        },
      };
    }

    const scale = spec.scale || 1.0;
    pivot.scale.setScalar(scale);
    return { pivot, height: baseHeight * scale, rigCtrl };
  }

  function createDefenderVisual(unitId, cacheKeyOverride = null, isMighty = false) {
    const baseSpec =
      unitId === 'ryder'
        ? { ...Rules.RYDER_KING_CONFIG, walkKind: 'humanoid' }
        : (Rules.getPlacementStatsPure && isMighty
            ? Rules.getPlacementStatsPure(unitId, true)
            : Rules.DEFENDER_MAP[unitId]) || Rules.DEFENDER_UNITS[0];
    const useMighty = Boolean(isMighty && baseSpec && baseSpec.tier === 'pup');
    const hasMightyModel = Boolean(useMighty && (baseSpec.mightyModelUrl || (baseSpec.mighty && baseSpec.mighty.modelUrl)));
    const cacheKey = cacheKeyOverride || (
      hasMightyModel
        ? `mighty:${baseSpec.id}`
        : unitId === 'ryder'
          ? 'king:ryder'
          : `def:${baseSpec.id}`
    );
    const entry = glbCache.get(cacheKey);

    const container = new THREE.Group();
    let pivot;
    let height = 1.4;
    let isGlb = false;
    let rigCtrl = null;

    if (entry && entry.scene && hasAnyMesh(entry.scene)) {
      isGlb = true;
      const norm = createNormalizedGlbPivot(entry, baseSpec.scale || 1.0, baseSpec.modelFacingYaw || 0, useMighty);
      pivot = norm.pivot;
      height = norm.height;
      rigCtrl =
        relaxHumanoidSkeleton(pivot, norm.clone, baseSpec) ||
        buildStaticHumanoidSkinDrop(pivot, norm.clone, height, baseSpec);
    } else {
      const fallback = buildProceduralDefenderMesh(baseSpec, useMighty);
      pivot = fallback.pivot;
      height = fallback.height;
      rigCtrl = fallback.rigCtrl;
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

  function buildProceduralScytherFallback() {
    const g = new THREE.Group();
    const greenMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.45 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#fefce8', roughness: 0.35 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#ecfccb', transparent: true, opacity: 0.72, roughness: 0.3, side: THREE.DoubleSide });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.55, 6, 10), greenMat);
    torso.position.y = 0.72;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 8), greenMat);
    head.rotation.x = Math.PI * 0.35;
    head.position.set(0, 1.24, 0.16);
    [-0.36, 0.36].forEach((sx) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.22), creamMat);
      blade.position.set(sx, 0.88, 0.34);
      blade.rotation.x = 0.75;
      blade.rotation.z = sx > 0 ? -0.25 : 0.25;
      g.add(blade);
    });
    [-0.22, 0.22].forEach((wx) => {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.7), wingMat);
      wing.position.set(wx, 1.05, -0.22);
      wing.rotation.y = wx > 0 ? 0.45 : -0.45;
      wing.rotation.x = -0.35;
      g.add(wing);
    });
    g.add(torso, head);
    return g;
  }

  function createCustomEnemyRigController(speciesId, pivot, clone) {
    if (!pivot || !clone) return null;
    const bones = [];
    clone.traverse((obj) => {
      if (obj && obj.isBone) bones.push(obj);
    });
    if (bones.length < 4) return null;

    const findBone = (re) => bones.find((b) => re.test(b.name || ''));
    pivot.updateMatrixWorld(true);

    const axisX = new THREE.Vector3(1, 0, 0);
    const axisY = new THREE.Vector3(0, 1, 0);
    const axisZ = new THREE.Vector3(0, 0, 1);

    const restMap = new Map();
    const reg = (b) => {
      if (b && !restMap.has(b)) restMap.set(b, b.quaternion.clone());
      return b || null;
    };

    if (speciesId === 'scyther') {
      const lArm = reg(findBone(/left_arm_01/i));
      const lFore = reg(findBone(/left_arm_02/i));
      const lHand = reg(findBone(/left_hand/i));
      const rArm = reg(findBone(/right_arm_01/i));
      const rFore = reg(findBone(/right_arm_02/i));
      const rHand = reg(findBone(/right_hand/i));
      const lLeg = reg(findBone(/left_leg_01/i));
      const rLeg = reg(findBone(/right_leg_01/i));
      const lWingA = reg(findBone(/left_wing_a/i));
      const lWingB = reg(findBone(/left_wing_b/i));
      const rWingA = reg(findBone(/right_wing_a/i));
      const rWingB = reg(findBone(/right_wing_b/i));

      return {
        update(time, enemyData) {
          const animSpd = (enemyData.slowAtkRemaining || 0) > 0 ? 0.65 : 1.0;
          const ph = time * animSpd * 8.5 + (enemyData.uid || 0) * 0.7;
          const swing = Math.sin(ph);
          const atkT = enemyData.attackAnimTimer || 0;
          const isAtk = atkT > 0;
          const atkU = isAtk ? 1 - Math.max(0, Math.min(1, atkT / 0.25)) : 0;
          const slashArc = isAtk ? Math.sin(atkU * Math.PI) : 0;
          const windup = isAtk ? Math.cos(atkU * Math.PI) : 0;

          pivot.updateMatrixWorld(true);

          if (lArm) {
            const yaw = isAtk ? -0.55 - slashArc * 0.72 : -0.35 - swing * 0.56;
            const raise = isAtk ? windup * 0.45 - slashArc * 0.62 : 0.12 + Math.cos(ph) * 0.22;
            applyBoneDualAxisInPivotSpace(pivot, lArm, restMap.get(lArm), axisY, yaw, axisZ, raise);
            lArm.updateMatrixWorld(true);
          }
          if (lFore) {
            const foreYaw = isAtk ? -0.45 - slashArc * 0.75 : -0.52 - Math.max(0, swing) * 0.36;
            applyBoneRotationInPivotSpace(pivot, lFore, restMap.get(lFore), axisY, foreYaw);
            lFore.updateMatrixWorld(true);
          }
          if (lHand) {
            applyBoneRotationInPivotSpace(pivot, lHand, restMap.get(lHand), axisZ, isAtk ? -slashArc * 0.55 : swing * 0.24);
          }

          if (rArm) {
            const yaw = isAtk ? 0.55 + slashArc * 0.72 : 0.35 - swing * 0.56;
            const raise = isAtk ? -windup * 0.45 + slashArc * 0.62 : -0.12 + Math.cos(ph) * 0.22;
            applyBoneDualAxisInPivotSpace(pivot, rArm, restMap.get(rArm), axisY, yaw, axisZ, raise);
            rArm.updateMatrixWorld(true);
          }
          if (rFore) {
            const foreYaw = isAtk ? 0.45 + slashArc * 0.75 : 0.52 - Math.min(0, swing) * 0.36;
            applyBoneRotationInPivotSpace(pivot, rFore, restMap.get(rFore), axisY, foreYaw);
            rFore.updateMatrixWorld(true);
          }
          if (rHand) {
            applyBoneRotationInPivotSpace(pivot, rHand, restMap.get(rHand), axisZ, isAtk ? slashArc * 0.55 : swing * 0.24);
          }

          if (lLeg) applyBoneRotationInPivotSpace(pivot, lLeg, restMap.get(lLeg), axisX, swing * 0.58);
          if (rLeg) applyBoneRotationInPivotSpace(pivot, rLeg, restMap.get(rLeg), axisX, -swing * 0.58);

          const flap = Math.sin(time * 26 + (enemyData.uid || 0)) * 0.36;
          if (lWingA) applyBoneRotationInPivotSpace(pivot, lWingA, restMap.get(lWingA), axisZ, flap);
          if (lWingB) applyBoneRotationInPivotSpace(pivot, lWingB, restMap.get(lWingB), axisZ, flap * 0.85);
          if (rWingA) applyBoneRotationInPivotSpace(pivot, rWingA, restMap.get(rWingA), axisZ, -flap);
          if (rWingB) applyBoneRotationInPivotSpace(pivot, rWingB, restMap.get(rWingB), axisZ, -flap * 0.85);
        },
      };
    }

    if (speciesId === 'tyranitar') {
      const lArm = reg(findBone(/^LArm_/i));
      const lFore = reg(findBone(/^LForeArm_/i));
      const lHand = reg(findBone(/^LHand_/i));
      const rArm = reg(findBone(/^RArm_/i));
      const rFore = reg(findBone(/^RForeArm_/i));
      const rHand = reg(findBone(/^RHand_/i));
      const lThigh = reg(findBone(/^LThigh_/i));
      const rThigh = reg(findBone(/^RThigh_/i));
      const tail1 = reg(findBone(/^Tail1_/i));
      const tail2 = reg(findBone(/^Tail2_/i));
      const jaw = reg(findBone(/^LowerJaw_/i));

      return {
        update(time, enemyData) {
          const animSpd = (enemyData.slowAtkRemaining || 0) > 0 ? 0.65 : 1.0;
          const ph = time * animSpd * 6.0 + (enemyData.uid || 0) * 0.7;
          const swing = Math.sin(ph);
          const atkT = enemyData.attackAnimTimer || 0;
          const isAtk = atkT > 0;
          const atkU = isAtk ? 1 - Math.max(0, Math.min(1, atkT / 0.25)) : 0;
          const smash = isAtk ? Math.sin(atkU * Math.PI) : 0;

          pivot.updateMatrixWorld(true);

          if (lArm) {
            const pitch = isAtk ? -0.45 - smash * 0.75 : -0.18 - swing * 0.44;
            const yaw = isAtk ? -0.35 - smash * 0.42 : -0.18 - swing * 0.34;
            applyBoneDualAxisInPivotSpace(pivot, lArm, restMap.get(lArm), axisX, pitch, axisY, yaw);
            lArm.updateMatrixWorld(true);
          }
          if (lFore) {
            const forePitch = isAtk ? -0.35 - smash * 0.55 : -0.32 - Math.abs(swing) * 0.16;
            applyBoneRotationInPivotSpace(pivot, lFore, restMap.get(lFore), axisX, forePitch);
            lFore.updateMatrixWorld(true);
          }
          if (lHand) {
            applyBoneRotationInPivotSpace(pivot, lHand, restMap.get(lHand), axisZ, isAtk ? -smash * 0.45 : swing * 0.18);
          }

          if (rArm) {
            const pitch = isAtk ? -0.45 - smash * 0.75 : -0.18 + swing * 0.44;
            const yaw = isAtk ? 0.35 + smash * 0.42 : 0.18 - swing * 0.34;
            applyBoneDualAxisInPivotSpace(pivot, rArm, restMap.get(rArm), axisX, pitch, axisY, yaw);
            rArm.updateMatrixWorld(true);
          }
          if (rFore) {
            const forePitch = isAtk ? -0.35 - smash * 0.55 : -0.32 - Math.abs(swing) * 0.16;
            applyBoneRotationInPivotSpace(pivot, rFore, restMap.get(rFore), axisX, forePitch);
            rFore.updateMatrixWorld(true);
          }
          if (rHand) {
            applyBoneRotationInPivotSpace(pivot, rHand, restMap.get(rHand), axisZ, isAtk ? smash * 0.45 : swing * 0.18);
          }

          if (lThigh) applyBoneRotationInPivotSpace(pivot, lThigh, restMap.get(lThigh), axisX, swing * 0.40);
          if (rThigh) applyBoneRotationInPivotSpace(pivot, rThigh, restMap.get(rThigh), axisX, -swing * 0.40);

          if (tail1) {
            applyBoneRotationInPivotSpace(pivot, tail1, restMap.get(tail1), axisY, Math.sin(ph * 0.5) * 0.22);
            tail1.updateMatrixWorld(true);
          }
          if (tail2) applyBoneRotationInPivotSpace(pivot, tail2, restMap.get(tail2), axisY, Math.sin(ph * 0.5 + 0.6) * 0.24);
          if (jaw) applyBoneRotationInPivotSpace(pivot, jaw, restMap.get(jaw), axisX, isAtk ? smash * 0.42 : Math.abs(Math.sin(ph * 0.5)) * 0.10);
        },
      };
    }

    if (speciesId === 'dragonite') {
      const lArm = reg(findBone(/^LArm_/i));
      const lFore = reg(findBone(/^LForeArm_/i));
      const rArm = reg(findBone(/^RArm_/i));
      const rFore = reg(findBone(/^RForeArm_/i));
      const lWing1 = reg(findBone(/^LFeelerA1_/i));
      const rWing1 = reg(findBone(/^RFeelerA1_/i));
      const lThigh = reg(findBone(/^LThigh_/i));
      const rThigh = reg(findBone(/^RThigh_/i));
      const tail1 = reg(findBone(/^Tail1_/i));
      const jaw = reg(findBone(/^Jaw_/i));

      return {
        update(time, enemyData) {
          const animSpd = (enemyData.slowAtkRemaining || 0) > 0 ? 0.65 : 1.0;
          const ph = time * animSpd * 7.2 + (enemyData.uid || 0) * 0.7;
          const swing = Math.sin(ph);
          const laserOn = Boolean(enemyData.laserActive);
          const atkT = enemyData.attackAnimTimer || 0;
          const isAtk = laserOn || atkT > 0;
          const slash = laserOn ? (0.45 + 0.18 * Math.sin(time * 14)) : (atkT > 0 ? Math.sin((1 - atkT / 0.25) * Math.PI) : 0);

          pivot.updateMatrixWorld(true);

          if (lArm) {
            applyBoneDualAxisInPivotSpace(pivot, lArm, restMap.get(lArm), axisX, isAtk ? -0.35 - slash * 0.45 : -swing * 0.36, axisY, isAtk ? -0.32 : -swing * 0.28);
            lArm.updateMatrixWorld(true);
          }
          if (lFore) applyBoneRotationInPivotSpace(pivot, lFore, restMap.get(lFore), axisX, -0.28 - slash * 0.32);

          if (rArm) {
            applyBoneDualAxisInPivotSpace(pivot, rArm, restMap.get(rArm), axisX, isAtk ? -0.35 - slash * 0.45 : swing * 0.36, axisY, isAtk ? 0.32 : -swing * 0.28);
            rArm.updateMatrixWorld(true);
          }
          if (rFore) applyBoneRotationInPivotSpace(pivot, rFore, restMap.get(rFore), axisX, -0.28 - slash * 0.32);

          const wingFlap = Math.sin(time * (isAtk ? 13 : 8.5)) * 0.34;
          if (lWing1) applyBoneRotationInPivotSpace(pivot, lWing1, restMap.get(lWing1), axisY, 0.12 + wingFlap);
          if (rWing1) applyBoneRotationInPivotSpace(pivot, rWing1, restMap.get(rWing1), axisY, -0.12 - wingFlap);
          if (lThigh) applyBoneRotationInPivotSpace(pivot, lThigh, restMap.get(lThigh), axisX, swing * 0.32);
          if (rThigh) applyBoneRotationInPivotSpace(pivot, rThigh, restMap.get(rThigh), axisX, -swing * 0.32);
          if (tail1) applyBoneRotationInPivotSpace(pivot, tail1, restMap.get(tail1), axisY, Math.sin(ph * 0.5) * 0.20);
          if (jaw) applyBoneRotationInPivotSpace(pivot, jaw, restMap.get(jaw), axisX, isAtk ? (0.36 + 0.08 * Math.sin(time * 22)) : 0.08);
        },
      };
    }

    return null;
  }

  function createEnemyVisual(enemySpec) {
    const sp = findSpeciesDef(enemySpec.speciesId);
    const isShiny = Boolean(enemySpec && enemySpec.isShiny);
    const group = new THREE.Group();
    const customUrl = POKEMON_CUSTOM_GLB_URLS[enemySpec.speciesId];
    const targetWorldHeight = enemySpec && enemySpec.targetWorldHeight > 0 ? enemySpec.targetWorldHeight : null;
    let visualRoot = null;
    let isCustomGlb = false;
    let customRigCtrl = null;
    let heightReadyCb = null;
    let baseEnemyRootScale = (enemySpec.scale || 1.0) * 0.68;

    const applyNormalizedTargetHeight = (targetObj) => {
      if (!targetWorldHeight || !targetObj) return null;
      targetObj.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(targetObj);
      const curH = b.max.y - b.min.y;
      if (curH > 0.05 && Number.isFinite(curH)) {
        const mult = targetWorldHeight / curH;
        baseEnemyRootScale *= mult;
        targetObj.scale.setScalar(baseEnemyRootScale);
        targetObj.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(targetObj);
        return b2.max.y;
      }
      return null;
    };

    if (customUrl) {
      const customTargetScale = targetWorldHeight
        ? targetWorldHeight / 1.45
        : (enemySpec.scale || 1.0) * 0.85;
      const attachLoadedCustom = (entry) => {
        const norm = createNormalizedGlbPivot(entry, customTargetScale, 0, true);
        const rig = createCustomEnemyRigController(enemySpec.speciesId, norm.pivot, norm.clone);
        return { norm, rig };
      };
      const entry = glbCache.get(`enemy:${enemySpec.speciesId}`);
      if (entry && entry.scene && hasAnyMesh(entry.scene)) {
        const built = attachLoadedCustom(entry);
        visualRoot = built.norm.pivot;
        customRigCtrl = built.rig;
        baseEnemyRootScale = 1.0;
        isCustomGlb = true;
      } else {
        visualRoot = buildProceduralScytherFallback();
        baseEnemyRootScale = targetWorldHeight
          ? targetWorldHeight / 1.45
          : (enemySpec.scale || 1.0) * 0.78;
        visualRoot.scale.setScalar(baseEnemyRootScale);
        loadSingleGlb(`enemy:${enemySpec.speciesId}`, customUrl).then((loadedEntry) => {
          if (!loadedEntry || !loadedEntry.scene || !hasAnyMesh(loadedEntry.scene) || group.userData.disposed) return;
          group.remove(visualRoot);
          disposeObject3DSafely(visualRoot);
          const built = attachLoadedCustom(loadedEntry);
          visualRoot = built.norm.pivot;
          customRigCtrl = built.rig;
          baseEnemyRootScale = 1.0;
          isCustomGlb = true;
          group.add(visualRoot);
          if (heightReadyCb) {
            visualRoot.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(visualRoot);
            heightReadyCb(b.max.y);
          }
        }).catch(() => null);
      }
      group.add(visualRoot);
    } else {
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

      visualRoot.scale.setScalar(baseEnemyRootScale);
      applyNormalizedTargetHeight(visualRoot);
      group.add(visualRoot);

      if (root.PokemonModelLoader && typeof root.PokemonModelLoader.upgradePokemonGroup === 'function') {
        root.PokemonModelLoader.upgradePokemonGroup(visualRoot, sp, isShiny, false, {
          scaleContext: 'overworld',
          onGlbReady: (outerGroup) => {
            if (!outerGroup || group.userData.disposed) return;
            const newTopY = applyNormalizedTargetHeight(outerGroup);
            if (heightReadyCb && newTopY !== null) {
              heightReadyCb(newTopY);
            } else if (heightReadyCb) {
              outerGroup.updateMatrixWorld(true);
              const b = new THREE.Box3().setFromObject(outerGroup);
              if (Number.isFinite(b.max.y)) heightReadyCb(b.max.y);
            }
          },
        });
      }
    }

    return {
      group,
      get visualRoot() {
        return visualRoot;
      },
      setOnHeightReady(cb) {
        heightReadyCb = typeof cb === 'function' ? cb : null;
      },
      animate(time, dt, enemyData, lodOpts = null) {
        const useLite = Boolean(lodOpts && (lodOpts.crowdLod || lodOpts.liteSkip));
        const animSpeed = (enemyData.slowAtkRemaining || 0) > 0 ? 0.65 : 1.0;
        const keepGrounded = enemyData.speciesId === 'lugia' || enemyData.speciesId === 'mega-blastoise';
        const ph = time * animSpeed * 5.2 + enemyData.uid * 0.67;

        // Always reset visualRoot baseline offsets so animations never accumulate drift frame-over-frame
        visualRoot.position.x = 0;
        visualRoot.position.y = (useLite || isCustomGlb) && !keepGrounded ? Math.abs(Math.sin(ph)) * 0.085 : 0;

        if (isCustomGlb && customRigCtrl) {
          customRigCtrl.update(time, enemyData);
          visualRoot.rotation.z = Math.sin(ph * 0.5) * 0.05;
        } else if (!isCustomGlb && !useLite && root.PokemonModelLoader && typeof root.PokemonModelLoader.animatePokemonGroup === 'function') {
          root.PokemonModelLoader.animatePokemonGroup(visualRoot, time * animSpeed, dt * animSpeed, {
            isMoving: true,
            phaseOffset: enemyData.uid * 0.53,
            disableHover: keepGrounded,
          });
        } else {
          // Ultra-lightweight hop & waddle for dense crowds / placeholders (skips skeletal matrix walks)
          visualRoot.rotation.z = Math.sin(ph * 0.5) * 0.06;
        }

        // If GLB clip exists on a grounded giant boss, pin root Y cleanly to the arena lane
        if (keepGrounded) {
          visualRoot.position.y = 0;
        }

        const eqTimer = enemyData.earthquakeAnimTimer || 0;
        if (enemyData.speciesId === 'mega-blastoise' && eqTimer > 0) {
          const u = 1 - Math.max(0, Math.min(1, eqTimer / 0.85));
          if (u < 0.18) {
            // Snappy crouch wind-up before seismic leap
            const chargeT = u / 0.18;
            const charge = Math.sin(chargeT * Math.PI * 0.5);
            visualRoot.position.y = -0.14 * charge;
            visualRoot.position.z = -charge * 0.22;
            visualRoot.rotation.x = -charge * 0.24;
            visualRoot.rotation.z = Math.sin(chargeT * Math.PI * 3) * 0.05;
            visualRoot.scale.set(
              baseEnemyRootScale * (1 + 0.14 * charge),
              baseEnemyRootScale * (1 - 0.18 * charge),
              baseEnemyRootScale * (1 + 0.14 * charge)
            );
          } else if (u < 0.48) {
            // High explosive upward leap
            const leapT = (u - 0.18) / 0.30;
            const lift = Math.sin(leapT * Math.PI * 0.5);
            visualRoot.position.y = lift * 1.85;
            visualRoot.position.z = -0.22 * (1 - leapT) + 0.12 * leapT;
            visualRoot.rotation.x = -0.24 * (1 - leapT) + 0.16 * leapT;
            visualRoot.rotation.z = Math.sin(leapT * Math.PI) * 0.08;
            visualRoot.scale.set(
              baseEnemyRootScale * (1 - 0.09 * lift),
              baseEnemyRootScale * (1 + 0.16 * lift),
              baseEnemyRootScale * (1 - 0.09 * lift)
            );
          } else if (u < 0.64) {
            // Fast heavy ground slam
            const slamT = (u - 0.48) / 0.16;
            const drop = Math.cos(slamT * Math.PI * 0.5);
            visualRoot.position.y = drop * 1.85;
            visualRoot.position.z = 0.12 + 0.20 * slamT;
            visualRoot.rotation.x = 0.16 + 0.36 * slamT;
            visualRoot.rotation.z = 0;
            visualRoot.scale.set(
              baseEnemyRootScale * (1 + 0.20 * slamT),
              baseEnemyRootScale * (1 - 0.18 * slamT),
              baseEnemyRootScale * (1 + 0.20 * slamT)
            );
          } else {
            // Heavy impact squash & seismic recoil tremor
            const settleT = (u - 0.64) / 0.36;
            const decay = 1 - settleT;
            const tremor = Math.sin(settleT * Math.PI * 7) * decay * 0.11;
            visualRoot.position.x = tremor;
            visualRoot.position.y = Math.max(0, Math.sin(settleT * Math.PI) * 0.14 * decay);
            visualRoot.position.z = 0.32 * decay;
            visualRoot.rotation.x = 0.45 * decay;
            visualRoot.rotation.z = tremor * 0.9;
            visualRoot.scale.set(
              baseEnemyRootScale * (1 + 0.24 * decay),
              baseEnemyRootScale * (1 - 0.20 * decay),
              baseEnemyRootScale * (1 + 0.24 * decay)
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
    hasLoadedDefender: (unitId, isMighty = false) => {
      const unit = Rules.DEFENDER_MAP[unitId];
      const useMighty = Boolean(isMighty && unit && unit.mighty && unit.mighty.modelUrl);
      const key = useMighty ? `mighty:${unitId}` : (unitId === 'ryder' ? 'king:ryder' : `def:${unitId}`);
      const entry = glbCache.get(key);
      return Boolean(entry && entry.scene && hasAnyMesh(entry.scene));
    },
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

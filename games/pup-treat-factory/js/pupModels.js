// Shared Direct GLB Pup Loader with Offline CacheStorage Persistence + Animated Chomping Rig
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.PupFactoryRules;

  if (!THREE || !Rules) return;

  const MODEL_CACHE_NAME = Rules.MODEL_CACHE_NAME || 'paw-treat-factory-models-v1';
  const glbModelsByPup = new Map();
  const inFlight = new Map();
  let allPromise = null;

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

  async function loadSinglePup(pupId, sharedCache) {
    const pup = Rules.getPupById(pupId);
    if (glbModelsByPup.has(pup.id)) return glbModelsByPup.get(pup.id);
    if (inFlight.has(pup.id)) return inFlight.get(pup.id);

    const job = (async () => {
      if (!GLTFLoader) return null;
      const loader = new GLTFLoader();
      const absUrl = new URL(pup.modelUrl, root.location.href).href;
      const baseDirUrl = absUrl.slice(0, absUrl.lastIndexOf('/') + 1);
      const cache = sharedCache !== undefined ? sharedCache : await openModelCache();

      try {
        let buffer = null;
        if (cache) {
          const cached = await cache.match(absUrl, { ignoreSearch: true });
          if (cached && cached.ok) buffer = await cached.arrayBuffer();
        }
        if (!buffer) {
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
        glbModelsByPup.set(pup.id, entry);
        return entry;
      } catch {
        return null;
      } finally {
        inFlight.delete(pup.id);
      }
    })();

    inFlight.set(pup.id, job);
    return job;
  }

  function ensurePupModelsLoaded(onEachLoaded) {
    if (allPromise) return allPromise;
    allPromise = (async () => {
      const cache = await openModelCache();
      const results = await Promise.allSettled(
        Rules.PUPS.map(async (pup) => {
          const entry = await loadSinglePup(pup.id, cache);
          if (entry && onEachLoaded) onEachLoaded(pup.id);
          return entry;
        })
      );
      return results.filter((r) => r.status === 'fulfilled' && r.value).length;
    })();
    return allPromise;
  }

  function makeMat(hex, roughness = 0.52, metalness = 0.08) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
  }

  function buildProceduralPupGroup(pup) {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    const furMat = makeMat(pup.furColor, 0.72, 0.04);
    const muzzleMat = makeMat(pup.muzzleColor, 0.68, 0.02);
    const gearMat = makeMat(pup.colorPrimary, 0.4, 0.14);
    const accentMat = makeMat(pup.colorAccent, 0.35, 0.3);
    const darkMat = makeMat('#1e293b', 0.4, 0.1);
    const whiteMat = makeMat('#ffffff', 0.25, 0.05);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.44, 6, 12), gearMat);
    body.rotation.x = Math.PI * 0.5;
    body.position.set(0, 0.5, 0);
    rig.add(body);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.88, 0.22);
    rig.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), furMat);
    headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), muzzleMat);
    muzzle.position.set(0, -0.06, 0.24);
    headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), darkMat);
    nose.position.set(0, -0.02, 0.39);
    headPivot.add(nose);

    [-0.12, 0.12].forEach((ex) => {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), whiteMat);
      ew.position.set(ex, 0.06, 0.24);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
      ep.position.set(ex, 0.06, 0.3);
      headPivot.add(ew, ep);
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      gearMat
    );
    dome.position.set(0, 0.22, 0);
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), accentMat);
    badge.position.set(0, 0.36, 0.22);
    headPivot.add(dome, badge);

    [-0.17, 0.17].forEach((lx) => {
      [-0.18, 0.18].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.26, 4, 8), muzzleMat);
        leg.position.set(lx, 0.2, lz);
        rig.add(leg);
      });
    });

    group.scale.setScalar(pup.scale);

    return {
      group,
      isGlb: false,
      animate(time, chompAmount, autoEatUnlocked) {
        const wag = Math.sin(time * (autoEatUnlocked ? 9 : 4.5));
        const idleHop = autoEatUnlocked ? Math.abs(Math.sin(time * 5)) * 0.05 : Math.sin(time * 3 + pup.stationPos.col) * 0.02;
        rig.position.y = idleHop + chompAmount * 0.16;
        rig.rotation.x = chompAmount * 0.32;
        headPivot.rotation.x = chompAmount * 0.42 + wag * 0.05;
        const sq = 1 + chompAmount * 0.16;
        group.scale.set(pup.scale * sq, pup.scale * (1 - chompAmount * 0.1), pup.scale * sq);
      },
    };
  }

  function createPupVisual(pupId) {
    const pup = Rules.getPupById(pupId);
    const entry = glbModelsByPup.get(pup.id);

    if (entry && entry.scene) {
      const container = new THREE.Group();
      const clone =
        SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(entry.scene) : entry.scene.clone();
      clone.position.set(0, 0, 0);
      clone.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(clone);
      const size = new THREE.Vector3();
      box.getSize(size);
      const normScale = Rules.computeGlbNormalizeScalePure(size, pup.scale);
      clone.scale.multiplyScalar(normScale);
      clone.updateMatrixWorld(true);

      const boxAfter = new THREE.Box3().setFromObject(clone);
      const centerAfter = new THREE.Vector3();
      boxAfter.getCenter(centerAfter);
      clone.position.x -= centerAfter.x;
      clone.position.z -= centerAfter.z;
      clone.position.y -= boxAfter.min.y;

      const pivot = new THREE.Group();
      pivot.add(clone);
      // Slight cheerful angle facing viewer & conveyor belt below
      pivot.rotation.y = 0.18;
      container.add(pivot);

      return {
        group: container,
        isGlb: true,
        animate(time, chompAmount, autoEatUnlocked) {
          const bounceSpeed = autoEatUnlocked ? 6 : 3;
          const idleY = Math.abs(Math.sin(time * bounceSpeed + pup.stationPos.col)) * (autoEatUnlocked ? 0.065 : 0.025);
          pivot.position.y = idleY + chompAmount * 0.18;
          // Lunge forward happily toward belt tray to chomp treats!
          pivot.rotation.x = chompAmount * 0.36;
          pivot.rotation.y = 0.18 + Math.sin(time * 3.5 + pup.stationPos.row) * 0.08;
          const wide = 1 + chompAmount * 0.14;
          pivot.scale.set(wide, 1 - chompAmount * 0.08, wide);
        },
      };
    }

    return buildProceduralPupGroup(pup);
  }

  root.PupFactoryModels = {
    ensurePupModelsLoaded,
    createPupVisual,
    hasLoadedGlb: (pupId) => glbModelsByPup.has(pupId),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

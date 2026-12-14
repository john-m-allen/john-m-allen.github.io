// Direct Three.js Pup Model Loader with Offline CacheStorage Persistence + Procedural Fallback
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.PawAdventureRules;

  if (!THREE || !Rules) {
    return;
  }

  const MODEL_CACHE_NAME = Rules.MODEL_CACHE_NAME || 'paw-adventure-models-v2';
  const glbModelsByPup = new Map();
  const inFlightPupLoads = new Map();
  let allModelsPromise = null;

  function createLoader() {
    if (!GLTFLoader) return null;
    return new GLTFLoader();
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

  function parseGlbBuffer(loader, buffer) {
    return new Promise((resolve, reject) => {
      loader.parse(buffer, './models/', resolve, reject);
    });
  }

  async function loadAndCacheSinglePup(pupId, sharedCache) {
    const pup = Rules.getPupById(pupId);
    if (glbModelsByPup.has(pup.id)) {
      return glbModelsByPup.get(pup.id);
    }
    if (inFlightPupLoads.has(pup.id)) {
      return inFlightPupLoads.get(pup.id);
    }

    const job = (async () => {
      const loader = createLoader();
      if (!loader) return null;

      const relUrl = Rules.getPupModelUrl(pup.id);
      const absUrl = new URL(relUrl, root.location.href).href;
      const cache = sharedCache !== undefined ? sharedCache : await openModelCache();

      try {
        let gltf = null;
        let busted = false;
        if (cache) {
          const cached = await cache.match(absUrl, { ignoreSearch: true });
          if (cached && cached.ok) {
            try {
              const cachedBuf = await cached.arrayBuffer();
              if (cachedBuf && cachedBuf.byteLength > 2048) {
                const parsed = await parseGlbBuffer(loader, cachedBuf);
                let okMesh = false;
                if (parsed && parsed.scene) {
                  parsed.scene.traverse((node) => {
                    if (node && node.isMesh && node.geometry && node.geometry.attributes && node.geometry.attributes.position && node.geometry.attributes.position.count > 0) {
                      okMesh = true;
                    }
                  });
                }
                if (okMesh) gltf = parsed;
              }
            } catch {}
            if (!gltf) {
              busted = true;
              await cache.delete(absUrl, { ignoreSearch: true }).catch(() => {});
            }
          }
        }

        if (!gltf) {
          const resp = await fetch(absUrl, { cache: busted ? 'reload' : 'default' });
          if (!resp || !resp.ok) {
            return null;
          }
          const buffer = await resp.arrayBuffer();
          if (!buffer || buffer.byteLength <= 2048) {
            return null;
          }
          const parsed = await parseGlbBuffer(loader, buffer);
          let hasMesh = false;
          if (parsed && parsed.scene) {
            parsed.scene.traverse((node) => {
              if (node && node.isMesh && node.geometry && node.geometry.attributes && node.geometry.attributes.position && node.geometry.attributes.position.count > 0) {
                hasMesh = true;
              }
            });
          }
          if (!hasMesh) {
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
        glbModelsByPup.set(pup.id, entry);
        return entry;
      } catch {
        return null;
      } finally {
        inFlightPupLoads.delete(pup.id);
      }
    })();

    inFlightPupLoads.set(pup.id, job);
    return job;
  }

  async function ensurePupModelsLoaded(priorityPupId, onEachLoaded) {
    if (allModelsPromise) {
      if (priorityPupId && !glbModelsByPup.has(priorityPupId)) {
        loadAndCacheSinglePup(priorityPupId).then((entry) => {
          if (entry && onEachLoaded) onEachLoaded(priorityPupId);
        });
      }
      return allModelsPromise;
    }

    allModelsPromise = (async () => {
      const cache = await openModelCache();
      const orderedPups = [...Rules.PUPS].sort((a, b) => {
        if (a.id === priorityPupId) return -1;
        if (b.id === priorityPupId) return 1;
        return 0;
      });

      const results = await Promise.allSettled(
        orderedPups.map(async (pup) => {
          const loaded = await loadAndCacheSinglePup(pup.id, cache);
          if (loaded && onEachLoaded) {
            onEachLoaded(pup.id);
          }
          return loaded;
        })
      );

      const loadedCount = results.filter((r) => r.status === 'fulfilled' && r.value).length;
      return {
        status: loadedCount > 0 ? 'loaded' : 'fallback',
        count: loadedCount,
      };
    })();

    return allModelsPromise;
  }

  function makeMat(hex, roughness = 0.55, metalness = 0.08) {
    return new THREE.MeshStandardMaterial({
      color: hex,
      roughness,
      metalness,
    });
  }

  function buildProceduralPupGroup(pup) {
    const group = new THREE.Group();
    group.name = `procedural-${pup.id}`;

    const rig = new THREE.Group();
    group.add(rig);

    const furMat = makeMat(pup.furColor, 0.72, 0.04);
    const muzzleMat = makeMat(pup.muzzleColor, 0.7, 0.02);
    const gearMat = makeMat(pup.colorPrimary, 0.42, 0.14);
    const gearDarkMat = makeMat(pup.colorSecondary, 0.45, 0.16);
    const accentMat = makeMat(pup.colorAccent, 0.35, 0.35);
    const darkMat = makeMat('#1e293b', 0.4, 0.1);
    const whiteMat = makeMat('#ffffff', 0.3, 0.05);

    const bodyWidth = pup.id === 'rubble' ? 0.54 : 0.46;
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(bodyWidth * 0.5, 0.44, 6, 12),
      gearMat
    );
    body.rotation.z = Math.PI * 0.5;
    body.position.set(0, 0.54, 0);
    rig.add(body);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), gearDarkMat);
    collar.rotation.z = -Math.PI * 0.28;
    collar.position.set(0.24, 0.67, 0);
    rig.add(collar);

    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.04, 10), accentMat);
    badge.rotation.z = Math.PI * 0.5;
    badge.position.set(0.32, 0.63, 0);
    rig.add(badge);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.38), gearMat);
    pack.position.set(-0.08, 0.8, 0);
    rig.add(pack);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.4), accentMat);
    packTrim.position.set(-0.08, 0.86, 0);
    rig.add(packTrim);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.38, 0.62, 0);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), furMat);
    tail.rotation.z = 0.65;
    tail.position.set(-0.1, 0.1, 0);
    tailPivot.add(tail);
    rig.add(tailPivot);

    const legGeo = new THREE.CapsuleGeometry(0.085, 0.26, 4, 8);
    const pawGeo = new THREE.SphereGeometry(0.095, 10, 8);
    const legConfigs = [
      { key: 'fl', x: 0.2, z: 0.16, mat: muzzleMat },
      { key: 'fr', x: 0.2, z: -0.16, mat: muzzleMat },
      { key: 'bl', x: -0.2, z: 0.16, mat: furMat },
      { key: 'br', x: -0.2, z: -0.16, mat: furMat },
    ];
    const legs = {};
    legConfigs.forEach((cfg) => {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.x, 0.36, cfg.z);
      const legMesh = new THREE.Mesh(legGeo, cfg.mat);
      legMesh.position.set(0, -0.14, 0);
      const paw = new THREE.Mesh(pawGeo, muzzleMat);
      paw.scale.set(1.25, 0.72, 1.0);
      paw.position.set(0.03, -0.3, 0);
      pivot.add(legMesh, paw);
      rig.add(pivot);
      legs[cfg.key] = pivot;
    });

    const headPivot = new THREE.Group();
    headPivot.position.set(0.28, 0.96, 0);
    rig.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), furMat);
    headPivot.add(head);

    if (pup.id === 'marshall') {
      [
        [0.06, 0.14, 0.28, 0.075],
        [-0.14, -0.05, 0.26, 0.06],
        [0.04, 0.12, -0.27, 0.07],
      ].forEach(([sx, sy, sz, sr]) => {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(sr, 8, 8), darkMat);
        spot.position.set(sx, sy, sz);
        headPivot.add(spot);
      });
    }

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), muzzleMat);
    muzzle.scale.set(1.15, 0.84, 1.0);
    muzzle.position.set(0.25, -0.07, 0);
    headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), darkMat);
    nose.scale.set(0.8, 0.72, 1.0);
    nose.position.set(0.42, -0.02, 0);
    headPivot.add(nose);

    [-0.13, 0.13].forEach((ez) => {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), whiteMat);
      eyeWhite.position.set(0.24, 0.07, ez);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), darkMat);
      pupil.position.set(0.295, 0.07, ez * 1.02);
      headPivot.add(eyeWhite, pupil);
    });

    if (pup.earType === 'pointy') {
      [-0.18, 0.18].forEach((ez) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.28, 8), furMat);
        ear.position.set(-0.06, 0.3, ez);
        ear.rotation.x = ez > 0 ? 0.22 : -0.22;
        headPivot.add(ear);
      });
    } else if (pup.earType === 'curly') {
      [-0.25, 0.25].forEach((ez) => {
        [0.08, -0.04, -0.14].forEach((ey, i) => {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 8), furMat);
          puff.position.set(-0.04 + (i % 2) * 0.03, ey, ez);
          headPivot.add(puff);
        });
      });
    } else if (pup.earType === 'mixed') {
      const earUp = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 8), furMat);
      earUp.position.set(-0.06, 0.28, 0.18);
      earUp.rotation.x = 0.2;
      const earFlop = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 4, 8), furMat);
      earFlop.position.set(-0.05, -0.02, -0.27);
      earFlop.rotation.x = -0.25;
      headPivot.add(earUp, earFlop);
    } else {
      const earMat = pup.id === 'marshall' ? darkMat : furMat;
      [-0.27, 0.27].forEach((ez) => {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.18, 4, 8), earMat);
        ear.position.set(-0.05, -0.02, ez);
        ear.rotation.x = ez > 0 ? 0.24 : -0.24;
        headPivot.add(ear);
      });
    }

    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.24, 0);
    headPivot.add(hatGroup);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
      gearMat
    );
    hatGroup.add(dome);

    if (pup.hatType === 'police' || pup.hatType === 'cap' || pup.hatType === 'water') {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.36), gearDarkMat);
      visor.position.set(0.2, 0.01, 0);
      hatGroup.add(visor);
    } else if (pup.hatType === 'fire' || pup.hatType === 'builder') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.05, 14), gearMat);
      hatGroup.add(brim);
    } else if (pup.hatType === 'pilot') {
      [-0.12, 0.12].forEach((gz) => {
        const goggle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 10), accentMat);
        goggle.rotation.z = Math.PI * 0.5;
        goggle.position.set(0.24, 0.08, gz);
        hatGroup.add(goggle);
      });
    }

    const hatEmblem = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), accentMat);
    hatEmblem.position.set(0.23, 0.15, 0);
    hatGroup.add(hatEmblem);

    group.scale.setScalar(pup.scale);

    return {
      group,
      isGlb: false,
      animate(time, walkPhase, onGround, vy, isPreview) {
        const stride = onGround ? Math.sin(walkPhase) : 0.45;
        const speedBob = onGround ? Math.abs(Math.sin(walkPhase)) * 0.06 : 0;
        rig.position.y = speedBob;
        rig.rotation.z = onGround ? 0.04 : Math.max(-0.28, Math.min(0.28, vy * 0.00045));
        legs.fl.rotation.z = stride * 0.65;
        legs.br.rotation.z = stride * 0.65;
        legs.fr.rotation.z = -stride * 0.65;
        legs.bl.rotation.z = -stride * 0.65;
        tailPivot.rotation.y = Math.sin(time * 12) * 0.45;
        headPivot.rotation.z = Math.sin(walkPhase * 0.5) * 0.04;
        if (isPreview) {
          group.rotation.y = time * 0.85;
        }
      },
    };
  }

  function prepareBodyLimbAnimator(clonedScene) {
    let bodyMesh = null;
    clonedScene.traverse((node) => {
      if (!bodyMesh && node.isMesh && /body/i.test(node.name)) {
        bodyMesh = node;
      }
    });
    if (!bodyMesh || !bodyMesh.geometry || !bodyMesh.geometry.attributes || !bodyMesh.geometry.attributes.position) {
      return null;
    }

    // Clone geometry so preview & gameplay instances animate independently
    bodyMesh.geometry = bodyMesh.geometry.clone();
    const posAttr = bodyMesh.geometry.attributes.position;
    const baseArr = new Float32Array(posAttr.array);
    const count = posAttr.count;

    let zMin = Infinity;
    let frontY = 0;
    let frontCount = 0;
    let backY = 0;
    let backCount = 0;
    let backTailMaxY = 0;

    for (let i = 0; i < count; i += 1) {
      const z = baseArr[i * 3 + 2];
      if (z < zMin) zMin = z;
    }
    const hipZ = zMin * 0.41;

    for (let i = 0; i < count; i += 1) {
      const y = baseArr[i * 3 + 1];
      const z = baseArr[i * 3 + 2];
      if (z > hipZ) {
        if (y >= 0) {
          frontY += y;
          frontCount += 1;
        } else {
          backY += y;
          backCount += 1;
        }
      }
      if (y < backTailMaxY) backTailMaxY = y;
    }

    const frontCenterY = frontCount > 0 ? frontY / frontCount : 0.1;
    const backCenterY = backCount > 0 ? backY / backCount : -0.1;
    const tailStartY = backCenterY * 1.45;
    const tailSpan = Math.max(0.03, Math.abs(backTailMaxY - tailStartY));

    // Per-vertex classification: 0=none, 1=FL, 2=FR, 3=BL, 4=BR, 5=tail
    const partType = new Uint8Array(count);
    const partWeight = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const x = baseArr[i * 3];
      const y = baseArr[i * 3 + 1];
      const z = baseArr[i * 3 + 2];

      if (z > hipZ && Math.abs(hipZ) > 0.005) {
        const rawT = Math.min(1, Math.max(0, (z - hipZ) / -hipZ));
        const smoothT = rawT * rawT * (3 - 2 * rawT);
        const bellyTaper = Math.min(1, Math.abs(y) / Math.max(0.02, Math.abs(frontCenterY) * 0.42));
        const w = smoothT * bellyTaper;
        if (w > 0.01) {
          if (y >= 0) {
            partType[i] = x < 0 ? 1 : 2;
          } else {
            partType[i] = x < 0 ? 3 : 4;
          }
          partWeight[i] = w;
        }
      } else if (y < tailStartY) {
        const tRaw = Math.min(1, Math.max(0, (tailStartY - y) / tailSpan));
        partType[i] = 5;
        partWeight[i] = tRaw * tRaw;
      }
    }

    const tailAmp = Math.max(0.018, Math.abs(zMin) * 0.09);

    return function updateLimbs(time, walkPhase, onGround, vy) {
      let angFL = 0;
      let angFR = 0;
      let angBL = 0;
      let angBR = 0;

      if (onGround) {
        const s = Math.sin(walkPhase);
        // Quadruped diagonal gallop/trot gait
        angFL = s * 0.56;
        angBR = s * 0.52;
        angFR = -s * 0.56;
        angBL = -s * 0.52;
      } else {
        // Superhero leap upward, then reach paws toward ground when descending
        const airBlend = Math.max(-1, Math.min(1, vy / 520));
        if (airBlend >= 0) {
          angFL = 0.64;
          angFR = 0.48;
          angBL = -0.66;
          angBR = -0.5;
        } else {
          const landT = -airBlend;
          angFL = 0.64 * (1 - landT) + 0.3 * landT;
          angFR = 0.48 * (1 - landT) + 0.42 * landT;
          angBL = -0.66 * (1 - landT) + 0.2 * landT;
          angBR = -0.5 * (1 - landT) + 0.08 * landT;
        }
      }

      const tailOffset = Math.sin(time * 14) * tailAmp;
      const arr = posAttr.array;

      for (let i = 0; i < count; i += 1) {
        const pt = partType[i];
        const i3 = i * 3;
        const x0 = baseArr[i3];
        const y0 = baseArr[i3 + 1];
        const z0 = baseArr[i3 + 2];

        if (pt === 0) {
          continue;
        }

        const w = partWeight[i];
        if (pt === 5) {
          arr[i3] = x0 + tailOffset * w;
          arr[i3 + 2] = z0 - Math.abs(tailOffset) * 0.3 * w;
          continue;
        }

        const isFront = pt <= 2;
        const py = isFront ? frontCenterY : backCenterY;
        const rawAng = pt === 1 ? angFL : pt === 2 ? angFR : pt === 3 ? angBL : angBR;
        const a = rawAng * w;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        const dy = y0 - py;
        const dz = z0 - hipZ;

        arr[i3 + 1] = py + dy * c + dz * sn;
        arr[i3 + 2] = hipZ - dy * sn + dz * c;
      }

      posAttr.needsUpdate = true;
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

      const updateLimbs = prepareBodyLimbAnimator(clone);

      // Facing +Z in source model -> rotate +PI/2 around Y so +X faces right in 2D side-scroll
      const pivot = new THREE.Group();
      pivot.add(clone);
      pivot.rotation.y = Math.PI * 0.5;
      container.add(pivot);

      let mixer = null;
      if (entry.animations.length > 0 && THREE.AnimationMixer) {
        mixer = new THREE.AnimationMixer(clone);
        const preferred =
          entry.animations.find((c) => /run|walk|idle/i.test(c.name)) || entry.animations[0];
        if (preferred) {
          mixer.clipAction(preferred).play();
        }
      }

      return {
        group: container,
        isGlb: true,
        animate(time, walkPhase, onGround, vy, isPreview, dt = 0.016) {
          if (mixer) {
            mixer.update(dt);
          }
          if (updateLimbs) {
            updateLimbs(time, walkPhase, onGround, vy);
          }
          if (onGround) {
            // Energetic puppy gallop bob, stride rock & shoulder sway
            pivot.position.y = Math.abs(Math.sin(walkPhase)) * 0.14;
            pivot.rotation.z = Math.sin(walkPhase * 2) * 0.08 - 0.04;
            pivot.rotation.x = Math.cos(walkPhase) * 0.07;
            pivot.rotation.y = Math.PI * 0.5 + Math.sin(walkPhase) * 0.09;
          } else {
            // Dynamic superhero leap pitch + joyful flutter
            pivot.position.y = 0;
            pivot.rotation.z = Math.max(-0.3, Math.min(0.42, vy * 0.00058));
            pivot.rotation.x = Math.sin(time * 16) * 0.06;
            pivot.rotation.y = Math.PI * 0.5 + Math.sin(time * 9) * 0.05;
          }
          if (isPreview) {
            container.rotation.y = time * 0.85;
          }
        },
      };
    }

    return buildProceduralPupGroup(pup);
  }

  function getLoadedModelCount() {
    return glbModelsByPup.size;
  }

  root.PawPupModels = {
    ensurePupModelsLoaded,
    createPupVisual,
    getLoadedModelCount,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

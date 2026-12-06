// Three.js GLB Pack Loader + Procedural 3D Rescue Pup Builder
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const DRACOLoader = root.DRACOLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.PawAdventureRules;

  if (!THREE || !Rules) {
    return;
  }

  let glbLoadPromise = null;
  let glbPackStatus = 'checking'; // 'checking' | 'loaded' | 'fallback'
  const glbSubtreesByPup = new Map();
  let glbAnimations = [];

  function initDracoLoader() {
    if (!GLTFLoader) return null;
    const loader = new GLTFLoader();
    if (DRACOLoader) {
      try {
        const draco = new DRACOLoader();
        draco.setDecoderPath(new URL('./vendor/draco/', root.location.href).href);
        draco.preload();
        loader.setDRACOLoader(draco);
      } catch {}
    }
    return loader;
  }

  function extractCandidateSubtrees(sceneRoot) {
    const found = new Map();
    if (!sceneRoot) return found;

    // First scan top-level children and grandchildren so whole pup groups stay intact
    const queue = [];
    for (let i = 0; i < sceneRoot.children.length; i += 1) {
      queue.push(sceneRoot.children[i]);
    }
    sceneRoot.traverse((node) => {
      const matchedId = Rules.matchGlbPupSubtreeNamePure(node.name);
      if (matchedId && !found.has(matchedId)) {
        // Ensure node actually contains mesh geometry under it
        let hasMesh = false;
        node.traverse((c) => {
          if (c.isMesh) hasMesh = true;
        });
        if (hasMesh) {
          found.set(matchedId, node);
        }
      }
    });

    // If pack has flat unnamed/numeric children, assign sequentially as best effort
    if (found.size === 0 && queue.length >= 2) {
      const meshContainers = queue.filter((child) => {
        let count = 0;
        child.traverse((c) => {
          if (c.isMesh) count += 1;
        });
        return count > 0;
      });
      meshContainers.slice(0, Rules.PUPS.length).forEach((node, idx) => {
        found.set(Rules.PUPS[idx].id, node);
      });
    }

    return found;
  }

  async function ensureGlbPackLoaded() {
    if (glbLoadPromise) return glbLoadPromise;
    glbLoadPromise = (async () => {
      const gltfLoader = initDracoLoader();
      if (!gltfLoader) {
        glbPackStatus = 'fallback';
        return { status: glbPackStatus, count: 0 };
      }
      try {
        const resp = await fetch(Rules.GLB_PACK_URL, { cache: 'default' });
        if (!resp || !resp.ok) {
          glbPackStatus = 'fallback';
          return { status: glbPackStatus, count: 0 };
        }
        const buffer = await resp.arrayBuffer();
        const gltf = await new Promise((resolve, reject) => {
          gltfLoader.parse(buffer, './models/', resolve, reject);
        });
        glbAnimations = Array.isArray(gltf.animations) ? gltf.animations : [];
        const extracted = extractCandidateSubtrees(gltf.scene);
        extracted.forEach((node, pupId) => {
          glbSubtreesByPup.set(pupId, node);
        });
        glbPackStatus = glbSubtreesByPup.size > 0 ? 'loaded' : 'fallback';
        return { status: glbPackStatus, count: glbSubtreesByPup.size };
      } catch {
        glbPackStatus = 'fallback';
        return { status: glbPackStatus, count: 0 };
      }
    })();
    return glbLoadPromise;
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

    // Body / rescue vest (slightly wider for sturdy Rubble!)
    const bodyWidth = pup.id === 'rubble' ? 0.54 : 0.46;
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(bodyWidth * 0.5, 0.44, 6, 12),
      gearMat
    );
    body.rotation.z = Math.PI * 0.5;
    body.position.set(0, 0.54, 0);
    rig.add(body);

    // Chest collar & glowing pup tag
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), gearDarkMat);
    collar.rotation.z = -Math.PI * 0.28;
    collar.position.set(0.24, 0.67, 0);
    rig.add(collar);

    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.04, 10), accentMat);
    badge.rotation.z = Math.PI * 0.5;
    badge.position.set(0.32, 0.63, 0);
    rig.add(badge);

    // Pup Pack on back!
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.38), gearMat);
    pack.position.set(-0.08, 0.8, 0);
    rig.add(pack);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.4), accentMat);
    packTrim.position.set(-0.08, 0.86, 0);
    rig.add(packTrim);

    // Wagging tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.38, 0.62, 0);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), furMat);
    tail.rotation.z = 0.65;
    tail.position.set(-0.1, 0.1, 0);
    tailPivot.add(tail);
    rig.add(tailPivot);

    // Four articulated legs (frontRight, frontLeft, backRight, backLeft)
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

    // Head group
    const headPivot = new THREE.Group();
    headPivot.position.set(0.28, 0.96, 0);
    rig.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), furMat);
    headPivot.add(head);

    // Dalmatian spots for Marshall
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

    // Snout / muzzle facing +X
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), muzzleMat);
    muzzle.scale.set(1.15, 0.84, 1.0);
    muzzle.position.set(0.25, -0.07, 0);
    headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), darkMat);
    nose.scale.set(0.8, 0.72, 1.0);
    nose.position.set(0.42, -0.02, 0);
    headPivot.add(nose);

    // Bright cartoon eyes
    [-0.13, 0.13].forEach((ez) => {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), whiteMat);
      eyeWhite.position.set(0.24, 0.07, ez);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), darkMat);
      pupil.position.set(0.295, 0.07, ez * 1.02);
      headPivot.add(eyeWhite, pupil);
    });

    // Signature Ears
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

    // Signature Hat / Helmet / Goggles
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

    // Apply exact character scale (Skye small, Rubble sturdy, etc.)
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

  function createPupVisual(pupId) {
    const pup = Rules.getPupById(pupId);
    const glbNode = glbSubtreesByPup.get(pup.id);

    if (glbNode) {
      const container = new THREE.Group();
      const clone = SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(glbNode) : glbNode.clone();
      clone.position.set(0, 0, 0);
      clone.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(clone);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const normScale = Rules.computeGlbNormalizeScalePure(size, pup.scale);
      clone.scale.multiplyScalar(normScale);
      clone.updateMatrixWorld(true);

      const boxAfter = new THREE.Box3().setFromObject(clone);
      const centerAfter = new THREE.Vector3();
      boxAfter.getCenter(centerAfter);
      clone.position.x -= centerAfter.x;
      clone.position.z -= centerAfter.z;
      clone.position.y -= boxAfter.min.y;

      // Most packs face +Z; rotate -PI/2 around Y so +X is facing right in 2D side-scroll
      const pivot = new THREE.Group();
      pivot.add(clone);
      pivot.rotation.y = Math.PI * 0.5;
      container.add(pivot);

      let mixer = null;
      if (glbAnimations.length > 0 && THREE.AnimationMixer) {
        mixer = new THREE.AnimationMixer(clone);
        const preferred =
          glbAnimations.find((c) => /run|walk|idle/i.test(c.name)) || glbAnimations[0];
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
          const bob = onGround ? Math.abs(Math.sin(walkPhase)) * 0.05 : 0;
          pivot.position.y = bob;
          pivot.rotation.z = onGround ? 0 : Math.max(-0.22, Math.min(0.22, vy * 0.0004));
          if (isPreview) {
            container.rotation.y = time * 0.85;
          }
        },
      };
    }

    return buildProceduralPupGroup(pup);
  }

  function getPackStatus() {
    return glbPackStatus;
  }

  root.PawPupModels = {
    ensureGlbPackLoaded,
    createPupVisual,
    getPackStatus,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

// Shared Direct GLB Loader (6 Pups + 9 Help Wanted Characters) with Offline CacheStorage Persistence
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.PupFactoryRules;

  if (!THREE || !Rules) return;

  const MODEL_CACHE_NAME = Rules.MODEL_CACHE_NAME || 'paw-treat-factory-models-v1';
  const glbModelsByKey = new Map();
  const inFlight = new Map();
  let allPupsPromise = null;
  let allHelpersPromise = null;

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
    if (glbModelsByKey.has(cacheKey)) return glbModelsByKey.get(cacheKey);
    if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

    const job = (async () => {
      if (!GLTFLoader) return null;
      const loader = new GLTFLoader();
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
        glbModelsByKey.set(cacheKey, entry);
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

  function ensurePupModelsLoaded(onEachLoaded) {
    if (allPupsPromise) return allPupsPromise;
    allPupsPromise = (async () => {
      const cache = await openModelCache();
      const results = await Promise.allSettled(
        Rules.PUPS.map(async (pup) => {
          const entry = await loadSingleGlb(`pup:${pup.id}`, pup.modelUrl, cache);
          if (entry && onEachLoaded) onEachLoaded(pup.id);
          return entry;
        })
      );
      return results.filter((r) => r.status === 'fulfilled' && r.value).length;
    })();
    return allPupsPromise;
  }

  function ensureHelperModelsLoaded(onEachLoaded) {
    if (allHelpersPromise) return allHelpersPromise;
    allHelpersPromise = (async () => {
      const cache = await openModelCache();
      const helpers = Rules.HELPERS || [];
      const results = await Promise.allSettled(
        helpers.map(async (h) => {
          const entry = await loadSingleGlb(`helper:${h.id}`, h.modelUrl, cache);
          if (entry && onEachLoaded) onEachLoaded(h.id);
          return entry;
        })
      );
      return results.filter((r) => r.status === 'fulfilled' && r.value).length;
    })();
    return allHelpersPromise;
  }

  async function ensureSingleHelperLoaded(helperId, onLoaded) {
    const h = Rules.getHelperById(helperId);
    const cache = await openModelCache();
    const entry = await loadSingleGlb(`helper:${h.id}`, h.modelUrl, cache);
    if (entry && onLoaded) onLoaded(h.id);
    return entry;
  }

  function makeMat(hex, roughness = 0.52, metalness = 0.08) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
  }

  function buildProceduralPupGroup(pup) {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    const furMat = makeMat(pup.furColor || '#d9a473', 0.72, 0.04);
    const muzzleMat = makeMat(pup.muzzleColor || '#f8dfc2', 0.68, 0.02);
    const gearMat = makeMat(pup.colorPrimary || '#38bdf8', 0.4, 0.14);
    const accentMat = makeMat(pup.colorAccent || '#facc15', 0.35, 0.3);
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
        const idleHop = autoEatUnlocked
          ? Math.abs(Math.sin(time * 5)) * 0.05
          : Math.sin(time * 3 + (pup.stationPos ? pup.stationPos.col : 0)) * 0.02;
        rig.position.y = idleHop + chompAmount * 0.16;
        rig.rotation.x = chompAmount * 0.32;
        headPivot.rotation.x = chompAmount * 0.42 + wag * 0.05;
        const sq = 1 + chompAmount * 0.16;
        group.scale.set(pup.scale * sq, pup.scale * (1 - chompAmount * 0.1), pup.scale * sq);
      },
    };
  }

  function createNormalizedGlbPivot(entry, targetScale, facingYawOffset = 0) {
    const clone =
      SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(entry.scene) : entry.scene.clone();
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, facingYawOffset, 0);
    clone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const normScale = Rules.computeGlbNormalizeScalePure(size, targetScale);
    clone.scale.multiplyScalar(normScale);
    clone.updateMatrixWorld(true);

    const boxAfter = new THREE.Box3().setFromObject(clone);
    const centerAfter = new THREE.Vector3();
    boxAfter.getCenter(centerAfter);
    clone.position.x -= centerAfter.x;
    clone.position.z -= centerAfter.z;
    clone.position.y -= boxAfter.min.y;
    clone.updateMatrixWorld(true);

    const height = Math.max(0.2, boxAfter.max.y - boxAfter.min.y);
    const pivot = new THREE.Group();
    pivot.add(clone);
    return { pivot, clone, height };
  }

  // Rotate a skeleton bone around a vector defined in `pivot` local space, without Euler axis guessing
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

  function buildRiggedBoneWalkController(pivot, clone, helper) {
    const bones = [];
    clone.traverse((obj) => {
      if (obj && obj.isBone) bones.push(obj);
    });
    if (bones.length < 4) return null;

    const pick = (re) => bones.find((b) => re.test(b.name));
    const latAxis = new THREE.Vector3(1, 0, 0);

    if (helper.walkKind === 'quadruped') {
      const fl = pick(/leg_FL/i);
      const fr = pick(/leg_FR/i);
      const rl = pick(/leg_RL/i);
      const rr = pick(/leg_RR/i);
      const head = pick(/Robobodog_head|(^|[:_])head/i);
      const tail = pick(/tail/i);
      if (!fl && !fr && !rl && !rr) return null;
      const rests = new Map(
        [fl, fr, rl, rr, head, tail].filter(Boolean).map((b) => [b, b.quaternion.clone()])
      );
      return {
        isLegRigged: true,
        update(phase, chompPop) {
          const swing = Math.sin(phase) * 0.56;
          if (fl) applyBoneRotationInPivotSpace(pivot, fl, rests.get(fl), latAxis, swing);
          if (rr) applyBoneRotationInPivotSpace(pivot, rr, rests.get(rr), latAxis, swing);
          if (fr) applyBoneRotationInPivotSpace(pivot, fr, rests.get(fr), latAxis, -swing);
          if (rl) applyBoneRotationInPivotSpace(pivot, rl, rests.get(rl), latAxis, -swing);
          if (head) applyBoneRotationInPivotSpace(pivot, head, rests.get(head), latAxis, chompPop * 0.35 + Math.sin(phase * 2) * 0.08);
          if (tail) applyBoneRotationInPivotSpace(pivot, tail, rests.get(tail), new THREE.Vector3(0, 1, 0), Math.sin(phase * 2) * 0.4);
        },
      };
    }

    // Rigged humanoids (Katie, Carlos, Humdinger, Ryder)
    const armL = pick(/(LeftArm|arm_l_1|Upperarm_L)/i);
    const armR = pick(/(RightArm|arm_r_1|Upperarm_R)/i);
    const foreL = pick(/(LeftForeArm|elbow_l_1|Elbow_L)/i);
    const foreR = pick(/(RightForeArm|elbow_r_1|Elbow_R)/i);
    const legL = pick(/(LeftUpLeg|leg_l_1|Upperleg_L)/i);
    const legR = pick(/(RightUpLeg|leg_r_1|Upperleg_R)/i);
    const kneeL = pick(/(^LeftLeg|knee_l_1|Knee_L)/i);
    const kneeR = pick(/(^RightLeg|knee_r_1|Knee_R)/i);
    const spine = pick(/(Spine1$|x_BN_spine_3|Jnt_Spine_1|Spine_)/i);
    const head = pick(/(^Head_|_head_|Jnt_Head_65)/i);

    if (!legL && !legR && !armL && !armR) return null;

    // Lower T-pose / A-pose arms naturally toward hips in pivot space without pinching shoulder sleeves/vests!
    pivot.updateMatrixWorld(true);
    const down = new THREE.Vector3(0, -1, 0);
    const pivotWorldInv = new THREE.Matrix4();
    pivotWorldInv.copy(pivot.matrixWorld).invert();
    const minFlare = helper.id === 'humdinger' ? 0.24 : helper.id === 'katie' ? 0.16 : 0.2;

    const dropArm = (armBone) => {
      if (!armBone) return;
      const child = findFirstChildBone(armBone);
      if (!child) return;
      // If armBone is a short twist chain (e.g. x_BN_arm_l_1 -> arm_l_2), walk to elbow for direction and split rotation!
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

    const controlled = [armL, armR, foreL, foreR, legL, legR, kneeL, kneeR, spine, head].filter(Boolean);
    const rests = new Map(controlled.map((b) => [b, b.quaternion.clone()]));
    const upAxis = new THREE.Vector3(0, 1, 0);

    return {
      isLegRigged: true,
      update(phase, chompPop) {
        const s = Math.sin(phase);
        const legSwingL = -s * 0.58; // negative X rotation swings leg forward (+Z)
        const legSwingR = s * 0.58;
        const kneeBendL = Math.max(0, -s) * 0.48 + 0.14;
        const kneeBendR = Math.max(0, s) * 0.48 + 0.14;
        const armSwingL = s * 0.42; // arms swing opposite legs cleanly without stretching shoulder sleeves
        const armSwingR = -s * 0.42;

        if (spine) applyBoneRotationInPivotSpace(pivot, spine, rests.get(spine), upAxis, s * 0.08);
        if (head) applyBoneRotationInPivotSpace(pivot, head, rests.get(head), latAxis, chompPop * 0.22 + Math.sin(phase * 2) * 0.04);

        if (armL) {
          applyBoneRotationInPivotSpace(pivot, armL, rests.get(armL), latAxis, armSwingL);
          armL.updateMatrixWorld(true);
        }
        if (foreL) applyBoneRotationInPivotSpace(pivot, foreL, rests.get(foreL), latAxis, -0.35 - Math.max(0, -armSwingL) * 0.35);

        if (armR) {
          applyBoneRotationInPivotSpace(pivot, armR, rests.get(armR), latAxis, armSwingR);
          armR.updateMatrixWorld(true);
        }
        if (foreR) applyBoneRotationInPivotSpace(pivot, foreR, rests.get(foreR), latAxis, -0.35 - Math.max(0, -armSwingR) * 0.35);

        if (legL) {
          applyBoneRotationInPivotSpace(pivot, legL, rests.get(legL), latAxis, legSwingL);
          legL.updateMatrixWorld(true);
        }
        if (kneeL) applyBoneRotationInPivotSpace(pivot, kneeL, rests.get(kneeL), latAxis, kneeBendL);

        if (legR) {
          applyBoneRotationInPivotSpace(pivot, legR, rests.get(legR), latAxis, legSwingR);
          legR.updateMatrixWorld(true);
        }
        if (kneeR) applyBoneRotationInPivotSpace(pivot, kneeR, rests.get(kneeR), latAxis, kneeBendR);
      },
    };
  }

  // Convert an unrigged static single-mesh GLB (e.g. Cap'n Turbot, Princess, Cali, Mandy) into a SkinnedMesh
  function buildProceduralSkinnedMeshController(pivot, clone, height, helper) {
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

      const rootBone = new THREE.Bone();
      let bones;
      let dropLeft = 0;
      let dropRight = 0;
      const isQuad = helper.walkKind === 'quadruped';

      if (isQuad) {
        const legFL = new THREE.Bone();
        legFL.position.set(0.08 * H, 0.32 * H, 0.12 * H);
        const legFR = new THREE.Bone();
        legFR.position.set(-0.08 * H, 0.32 * H, 0.12 * H);
        const legRL = new THREE.Bone();
        legRL.position.set(0.08 * H, 0.32 * H, -0.12 * H);
        const legRR = new THREE.Bone();
        legRR.position.set(-0.08 * H, 0.32 * H, -0.12 * H);
        rootBone.add(legFL, legFR, legRL, legRR);
        bones = [rootBone, legFL, legFR, legRL, legRR];
      } else {
        const isTurbot = helper.id === 'captain_turbot';
        const shY = isTurbot ? 0.65 * H : 0.56 * H;
        const shX = isTurbot ? 0.095 * H : 0.145 * H;
        const hipY = isTurbot ? 0.44 * H : 0.4 * H;
        const hipX = isTurbot ? 0.055 * H : 0.08 * H;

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
        bones = [rootBone, leftArm, rightArm, leftLeg, rightLeg, head];
        dropLeft = -(helper.armDropRad || 0.95);
        dropRight = helper.armDropRad || 0.95;
      }

      const skeleton = new THREE.Skeleton(bones);
      const armMinX = helper.id === 'captain_turbot' ? 0.088 * H : 0.145 * H;
      const armYMin = helper.id === 'captain_turbot' ? 0.55 * H : 0.46 * H;
      const armYMax = helper.id === 'captain_turbot' ? 0.73 * H : 0.64 * H;
      const hipCutoff = helper.id === 'captain_turbot' ? 0.45 * H : 0.4 * H;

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
          const vz = pos.getZ(i);
          let b0 = 0;
          let w0 = 1;
          let b1 = 0;
          let w1 = 0;

          if (isQuad) {
            // Only bind actual front/rear paws/legs below torso, strictly excluding rear tail vertices
            if (vy < 0.36 * H && Math.abs(vx) > 0.035 * H && vz > -0.22 * H && vz < 0.26 * H) {
              const legWeight = THREE.MathUtils.clamp((0.36 * H - vy) / (0.08 * H), 0, 1);
              const isFront = vz >= 0;
              const isLeft = vx >= 0;
              const legIdx = isFront ? (isLeft ? 1 : 2) : isLeft ? 3 : 4;
              b0 = legIdx;
              w0 = legWeight;
              b1 = 0;
              w1 = 1 - legWeight;
            }
          } else {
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
          }

          skinIndices[i * 4] = b0;
          skinIndices[i * 4 + 1] = b1;
          skinWeights[i * 4] = w0;
          skinWeights[i * 4 + 1] = w1;
        }

        geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

        const sm = new THREE.SkinnedMesh(geom, src.material);
        sm.castShadow = src.castShadow;
        sm.receiveShadow = src.receiveShadow;
        skinnedMeshes.push(sm);
      }

      // Attach rootBone & compute true world rest matrices + boneInverses BEFORE binding!
      pivot.remove(clone);
      pivot.add(rootBone);
      pivot.updateMatrixWorld(true);
      skeleton.calculateInverses();
      skinnedMeshes.forEach((sm) => {
        pivot.add(sm);
        sm.updateMatrixWorld(true);
        sm.bind(skeleton, sm.matrixWorld);
      });

      if (!isQuad) {
        bones[1].rotation.z = dropLeft;
        bones[2].rotation.z = dropRight;
      }

      return {
        isLegRigged: true,
        update(phase, chompPop) {
          const s = Math.sin(phase);
          if (isQuad) {
            const swing = s * 0.52;
            bones[1].rotation.x = swing;
            bones[4].rotation.x = swing;
            bones[2].rotation.x = -swing;
            bones[3].rotation.x = -swing;
            bones[0].position.y = Math.abs(s) * 0.03 * H;
          } else {
            // Humanoid walk: opposite arm & leg swing around X, with dropped arm angle kept in Z!
            const legAmp = helper.id === 'princess' ? 0.36 : 0.56;
            bones[1].rotation.z = dropLeft;
            bones[2].rotation.z = dropRight;
            bones[1].rotation.x = s * 0.5;
            bones[2].rotation.x = -s * 0.5;
            bones[3].rotation.x = -s * legAmp;
            bones[4].rotation.x = s * legAmp;
            bones[5].rotation.x = chompPop * 0.22 + Math.sin(phase * 2) * 0.04;
            bones[0].rotation.y = s * 0.08;
          }
        },
      };
    }

  function createPupVisual(pupId) {
    const pup = Rules.getPupById(pupId);
    const entry = glbModelsByKey.get(`pup:${pup.id}`);

    if (entry && entry.scene) {
      const container = new THREE.Group();
      const { pivot } = createNormalizedGlbPivot(entry, pup.scale, 0);
      pivot.rotation.y = 0.16;
      container.add(pivot);

      return {
        group: container,
        isGlb: true,
        animate(time, chompAmount, autoEatUnlocked) {
          const bounceSpeed = autoEatUnlocked ? 6 : 3;
          const idleY =
            Math.abs(Math.sin(time * bounceSpeed + pup.stationPos.col)) * (autoEatUnlocked ? 0.06 : 0.024);
          // Lift pivot higher when pitching forward so front toes stay cleanly above the pad!
          pivot.position.y = idleY + chompAmount * 0.3;
          pivot.rotation.x = chompAmount * 0.26;
          pivot.rotation.y = 0.16 + Math.sin(time * 3.5 + pup.stationPos.row) * 0.07;
          const wide = 1 + chompAmount * 0.12;
          pivot.scale.set(wide, 1 - chompAmount * 0.07, wide);
        },
      };
    }

    return buildProceduralPupGroup(pup);
  }

  function createHelperVisual(helperId, seedPhase = 0) {
    const h = Rules.getHelperById(helperId);
    const entry = glbModelsByKey.get(`helper:${h.id}`);

    const container = new THREE.Group();
    let pivot;
    let walkCtrl = null;
    let isGlb = false;

    if (entry && entry.scene) {
      isGlb = true;
      const norm = createNormalizedGlbPivot(entry, h.scale, h.modelFacingYaw || 0);
      pivot = norm.pivot;
      walkCtrl =
        buildRiggedBoneWalkController(pivot, norm.clone, h) ||
        buildProceduralSkinnedMeshController(pivot, norm.clone, norm.height, h);
    } else {
      pivot = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.28, 0.62, 6, 12),
        makeMat(h.colorPrimary || '#ef4444', 0.45, 0.15)
      );
      body.position.y = 0.6;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 12, 10),
        makeMat('#fed7aa', 0.6, 0.05)
      );
      head.position.y = 1.2;
      pivot.add(body, head);
    }

    container.add(pivot);

    return {
      group: container,
      isGlb,
      hasLimbWalk: Boolean(walkCtrl),
      animateScurry(time, dir, chompPop = 0) {
        const stridePhase = time * 11.5 + seedPhase;
        const stepBounce = Math.abs(Math.sin(stridePhase)) * (walkCtrl ? 0.14 : 0.3) + chompPop * 0.2;
        const waddleZ = Math.sin(stridePhase) * (walkCtrl ? 0.06 : 0.2);

        if (walkCtrl) walkCtrl.update(stridePhase, chompPop);

        pivot.position.y = stepBounce;
        pivot.rotation.y = dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        pivot.rotation.x = 0.08;
        pivot.rotation.z = waddleZ;
      },
    };
  }

  root.PupFactoryModels = {
    ensurePupModelsLoaded,
    ensureHelperModelsLoaded,
    ensureSingleHelperLoaded,
    createPupVisual,
    createHelperVisual,
    hasLoadedGlb: (pupId) => glbModelsByKey.has(`pup:${pupId}`),
    hasLoadedHelperGlb: (helperId) => glbModelsByKey.has(`helper:${helperId}`),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

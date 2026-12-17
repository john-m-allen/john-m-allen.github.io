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
      if (root.DRACOLoader) {
        const draco = new root.DRACOLoader();
        draco.setDecoderPath(new URL('./vendor/draco/', root.location.href).href);
        loader.setDRACOLoader(draco);
      }
      const absUrl = new URL(modelUrl, root.location.href).href;
      const baseDirUrl = absUrl.slice(0, absUrl.lastIndexOf('/') + 1);
      const cache = sharedCache !== undefined ? sharedCache : await openModelCache();

      try {
        let buffer = null;
        let fromCache = false;
        if (cache) {
          const cached = await cache.match(absUrl, { ignoreSearch: true });
          if (cached && cached.ok) {
            buffer = await cached.arrayBuffer();
            fromCache = true;
            if (!buffer || buffer.byteLength <= 2048) {
              buffer = null;
              fromCache = false;
              await cache.delete(absUrl, { ignoreSearch: true }).catch(() => {});
            }
          }
        }
        if (!buffer) {
          const resp = await fetch(absUrl, { cache: fromCache ? 'reload' : 'default' });
          if (!resp || !resp.ok) return null;
          buffer = await resp.arrayBuffer();
          if (!buffer || buffer.byteLength <= 2048) return null;
        }
        const gltf = await parseGlbBuffer(loader, buffer, baseDirUrl);
        let hasMesh = false;
        if (gltf && gltf.scene) {
          gltf.scene.traverse((node) => {
            if (node && node.isMesh && node.geometry && node.geometry.attributes && node.geometry.attributes.position && node.geometry.attributes.position.count > 0) {
              hasMesh = true;
            }
          });
        }
        if (!hasMesh) {
          if (cache && fromCache) {
            await cache.delete(absUrl, { ignoreSearch: true }).catch(() => {});
          }
          return null;
        }
        if (cache && !fromCache) {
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
          const entry1 = await loadSingleGlb(`pup:${pup.id}`, pup.modelUrl, cache);
          if (pup.mightyModelUrl) {
            await loadSingleGlb(`pup:mighty:${pup.id}`, pup.mightyModelUrl, cache);
          }
          if (entry1 && onEachLoaded) onEachLoaded(pup.id);
          return entry1;
        })
      );
      return results.filter((r) => r.status === 'fulfilled' && r.value).length;
    })();
    return allPupsPromise;
  }

  async function ensureSingleMightyPupLoaded(pupId, onLoaded) {
    const pup = Rules.getPupById(pupId);
    if (!pup || !pup.mightyModelUrl) return null;
    const cache = await openModelCache();
    const entry = await loadSingleGlb(`pup:mighty:${pup.id}`, pup.mightyModelUrl, cache);
    if (entry && onLoaded) onLoaded(pup.id);
    return entry;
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

  function buildProceduralPupGroup(pup, isMighty = false) {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    const furMat = makeMat(pup.furColor || '#d9a473', 0.72, 0.04);
    const muzzleMat = makeMat(pup.muzzleColor || '#f8dfc2', 0.68, 0.02);
    const gearMat = isMighty
      ? new THREE.MeshStandardMaterial({
          color: pup.colorPrimary || '#38bdf8',
          emissive: pup.colorPrimary || '#38bdf8',
          emissiveIntensity: 0.32,
          roughness: 0.25,
          metalness: 0.28,
        })
      : makeMat(pup.colorPrimary || '#38bdf8', 0.4, 0.14);
    const accentMat = isMighty
      ? new THREE.MeshStandardMaterial({
          color: '#fde047',
          emissive: '#facc15',
          emissiveIntensity: 0.55,
          roughness: 0.2,
          metalness: 0.35,
        })
      : makeMat(pup.colorAccent || '#facc15', 0.35, 0.3);
    const darkMat = makeMat('#1e293b', 0.4, 0.1);
    const whiteMat = makeMat('#ffffff', 0.25, 0.05);

    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.36, 0.06);
    torsoPivot.rotation.x = -0.32;
    rig.add(torsoPivot);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 6, 12), gearMat);
    body.position.set(0, 0.12, -0.04);
    torsoPivot.add(body);

    if (isMighty) {
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.44, 0.06),
        new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#f59e0b',
          emissiveIntensity: 0.35,
          roughness: 0.3,
        })
      );
      cape.position.set(0, 0.12, -0.25);
      cape.rotation.x = 0.22;
      torsoPivot.add(cape);

      const chestStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), accentMat);
      chestStar.position.set(0, 0.22, 0.22);
      torsoPivot.add(chestStar);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.02, -0.24);
    torsoPivot.add(tailPivot);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), furMat);
    tail.rotation.x = -0.75;
    tail.position.set(0, 0.1, -0.1);
    tailPivot.add(tail);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.48, 0.05);
    torsoPivot.add(headPivot);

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

    // Seated hind paws tucked forward beside hips + front paws planted neatly in front
    [-0.22, 0.22].forEach((lx) => {
      const hind = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 4, 8), muzzleMat);
      hind.rotation.x = Math.PI * 0.48;
      hind.position.set(lx, 0.09, -0.04);
      rig.add(hind);
    });

    const frontPaws = [-0.14, 0.14].map((lx) => {
      const fp = new THREE.Group();
      fp.position.set(lx, 0.08, 0.2);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 4, 8), muzzleMat);
      limb.position.y = 0.08;
      fp.add(limb);
      rig.add(fp);
      return fp;
    });

    group.scale.setScalar(pup.scale);
    const seed = (pup.stationPos ? pup.stationPos.col * 1.7 + pup.stationPos.row * 2.9 : 0);

    return {
      group,
      isGlb: false,
      animate(time, eatElapsed, autoEatUnlocked, idleReactionKind = null, idleReactionElapsed = -1) {
        const pose = Rules.evaluatePupAnimationPosePure({
          time,
          eatElapsed,
          autoEatUnlocked,
          seed,
          idleReactionKind,
          idleReactionElapsed,
        });
        rig.position.y = pose.torsoBounceY;
        torsoPivot.rotation.x = -0.32 + pose.torsoPitch;
        torsoPivot.scale.set(1 + pose.torsoSquash, 1 - pose.torsoSquash * 0.65, 1 + pose.torsoSquash);
        headPivot.rotation.x = 0.28 + pose.headPitch;
        headPivot.rotation.y = pose.headYaw;
        headPivot.rotation.z = pose.headTilt;
        tailPivot.rotation.y = pose.tailYaw;
        tailPivot.rotation.x = pose.tailPitch;
        frontPaws[0].position.y = 0.08 + pose.pawTapL * 0.06;
        frontPaws[0].rotation.x = -pose.pawTapL * 0.38;
        frontPaws[1].position.y = 0.08 + pose.pawTapR * 0.06;
        frontPaws[1].rotation.x = -pose.pawTapR * 0.38;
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

  function createNormalizedGlbPivot(entry, targetScale, facingYawOffset = 0, normOpts = {}) {
    const clone =
      SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(entry.scene) : entry.scene.clone();
    stripChainNodes(clone);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, facingYawOffset, 0);
    clone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const normScale = Rules.computeGlbNormalizeScalePure(size, targetScale, normOpts);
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

  function smoothstep(e0, e1, x) {
    const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function resolvePupPartSemanticName(mesh) {
    let cur = mesh;
    let out = '';
    while (cur && out.length < 120) {
      if (cur.name) out += ' ' + cur.name;
      cur = cur.parent;
    }
    return out;
  }

  function createMiniFlyingTreatMesh(kind = 'normal') {
    const color =
      kind === 'rainbow'
        ? '#c084fc'
        : kind === 'gold'
        ? '#facc15'
        : kind === 'red'
        ? '#ef4444'
        : '#f59e0b';
    const rim =
      kind === 'rainbow'
        ? '#f472b6'
        : kind === 'gold'
        ? '#fef08a'
        : kind === 'red'
        ? '#fca5a5'
        : '#fde68a';
    const g = new THREE.Group();
    const matMain = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.15 });
    const matRim = new THREE.MeshStandardMaterial({ color: rim, roughness: 0.35 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.13), matMain);
    g.add(bar);
    const knobGeo = new THREE.SphereGeometry(0.075, 8, 6);
    [
      [-0.14, -0.045],
      [-0.14, 0.045],
      [0.14, -0.045],
      [0.14, 0.045],
    ].forEach(([kx, kz]) => {
      const k = new THREE.Mesh(knobGeo, matRim);
      k.position.set(kx, 0, kz);
      g.add(k);
    });
    g.userData = { matMain, matRim };
    return g;
  }

  function buildSittingAnimatedPupController(pivot, clone, height, pup) {
    const rawMeshes = [];
    clone.traverse((obj) => {
      if (obj && obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
        rawMeshes.push(obj);
      }
    });
    if (rawMeshes.length === 0) return null;

    const H = Math.max(0.2, height);
    pivot.updateMatrixWorld(true);
    const pivotInv = new THREE.Matrix4().copy(pivot.matrixWorld).invert();

    // First pass: bake all meshes into pivot local space & measure anatomical bounds
    const bakedEntries = [];
    let bodyBox = null;
    let headBox = null;
    let collarBox = null;
    let tongueBox = null;
    let browBox = null;

    const tmpVert = new THREE.Vector3();
    clone.updateMatrixWorld(true);

    for (let mIdx = 0; mIdx < rawMeshes.length; mIdx += 1) {
      const src = rawMeshes[mIdx];
      src.updateMatrixWorld(true);
      const bakeMat = new THREE.Matrix4().multiplyMatrices(pivotInv, src.matrixWorld);
      const geom = src.geometry.clone();
      if (src.isSkinnedMesh && src.skeleton && typeof src.getVertexPosition === 'function') {
        src.skeleton.update();
        const posAttr = geom.attributes.position;
        for (let vi = 0; vi < posAttr.count; vi += 1) {
          src.getVertexPosition(vi, tmpVert);
          tmpVert.applyMatrix4(bakeMat);
          posAttr.setXYZ(vi, tmpVert.x, tmpVert.y, tmpVert.z);
        }
        posAttr.needsUpdate = true;
        geom.deleteAttribute('skinIndex');
        geom.deleteAttribute('skinWeight');
        geom.computeVertexNormals();
      } else {
        geom.applyMatrix4(bakeMat);
      }
      geom.computeBoundingBox();

      const fullName = resolvePupPartSemanticName(src);
      const isBody = /_Body_|body/i.test(fullName);
      const isBrow = /_Brow/i.test(fullName);
      const isTongue = /_Tongue/i.test(fullName);
      const isTeeth = /_Teeth|_Fangs/i.test(fullName);
      const isHeadMain = /_Head_/i.test(fullName);
      const isHeadPart =
        isBrow ||
        isTongue ||
        isTeeth ||
        isHeadMain ||
        /Eyes|Lash|Hat|Helmet|Goggles|HairTuft|TeamBadge/i.test(fullName);
      const isCollar = /_Collar(?!Badge)|_Collar_/i.test(fullName);

      if (isBody && geom.boundingBox) bodyBox = geom.boundingBox.clone();
      if (isHeadMain && geom.boundingBox) headBox = geom.boundingBox.clone();
      if (isCollar && geom.boundingBox) collarBox = geom.boundingBox.clone();
      if (isTongue && geom.boundingBox) tongueBox = geom.boundingBox.clone();
      if (isBrow && geom.boundingBox) {
        if (!browBox) browBox = geom.boundingBox.clone();
        else browBox.union(geom.boundingBox);
      }

      bakedEntries.push({
        src,
        geom,
        isBody,
        isBrow,
        isTongue,
        isTeeth,
        isHeadMain,
        isHeadPart,
      });
    }

    const bodyMinZ = bodyBox ? bodyBox.min.z : -0.35 * H;
    const bodyMaxZ = bodyBox ? bodyBox.max.z : 0.25 * H;
    const bodyCenterZ = (bodyMinZ + bodyMaxZ) * 0.5;
    const shY = 0.25 * H;
    const shZ = bodyCenterZ + 0.06 * H;
    const sitAngle = -0.32;

    const collarBottomOrigY = collarBox ? collarBox.min.y : 0.36 * H;
    const tongueMinY = tongueBox ? tongueBox.min.y : 0.52 * H;
    const tongueMaxY = tongueBox ? tongueBox.max.y : 0.60 * H;
    const tongueMinZ = tongueBox ? tongueBox.min.z : 0.16 * H;
    const tongueMaxZ = tongueBox ? tongueBox.max.z : 0.36 * H;

    function sitDeformPoint(vx, vy, vz, applyHindTuck) {
      const nx = vx / H;
      const ny = vy / H;
      const nz = (vz - bodyCenterZ) / H;

      const wFront = smoothstep(0.05, 0.23, ny);
      const wRearZone = smoothstep(0.02, -0.05, nz);
      const wTorso = Math.max(wFront, wRearZone * smoothstep(0.18, 0.28, ny));
      const ang = sitAngle * wTorso;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dy = vy - shY;
      const dz = vz - shZ;

      let x1 = vx;
      let y1 = shY + dy * ca - dz * sa;
      let z1 = shZ + dy * sa + dz * ca;

      let wHind = 0;
      if (applyHindTuck) {
        wHind = smoothstep(0.24, 0.03, ny) * smoothstep(0.01, -0.06, nz);
        if (wHind > 0.001) {
          x1 = vx * (1 + 0.34 * wHind);
          z1 = z1 + 0.16 * H * wHind;
          const seatedY = (0.012 + (ny / 0.24) * 0.085) * H;
          y1 = y1 * (1 - wHind) + seatedY * wHind;
        }
        if (nz < -0.22 && ny >= 0.22) {
          y1 = Math.max(0.06 * H, y1);
        }
      }

      return { x: x1, y: y1, z: z1, ang, wHind };
    }

    // Transform anchor pivots to post-sit coordinates cleanly!
    const rawNeckY = collarBox ? collarBox.max.y - 0.02 * H : headBox ? headBox.min.y + 0.05 * H : 0.42 * H;
    const rawNeckZ = collarBox ? (collarBox.min.z + collarBox.max.z) * 0.5 : shZ + 0.04 * H;
    const postNeck = sitDeformPoint(0, rawNeckY, rawNeckZ, false);
    const postMouth = sitDeformPoint(0, (tongueMinY + tongueMaxY) * 0.5, tongueMinZ, false);
    const postBrow = browBox
      ? sitDeformPoint(0, (browBox.min.y + browBox.max.y) * 0.5, (browBox.min.z + browBox.max.z) * 0.5, false)
      : sitDeformPoint(0, 0.80 * H, 0.28 * H, false);
    const postTail = sitDeformPoint(0, 0.30 * H, bodyMinZ + 0.14 * H, false);
    const frontPawZ = bodyMaxZ - 0.07 * H;

    // Build 8-Bone Puppy Animation Skeleton
    const rootBone = new THREE.Bone();
    const torsoBone = new THREE.Bone();
    torsoBone.position.set(0, shY, shZ);
    const headBone = new THREE.Bone();
    headBone.position.set(0, postNeck.y - shY, postNeck.z - shZ);
    const mouthBone = new THREE.Bone();
    mouthBone.position.set(0, postMouth.y - postNeck.y, postMouth.z - postNeck.z);
    const browBone = new THREE.Bone();
    browBone.position.set(0, postBrow.y - postNeck.y, postBrow.z - postNeck.z);
    const tailBone = new THREE.Bone();
    tailBone.position.set(0, postTail.y - shY, postTail.z - shZ);

    const pawX = 0.09 * H;
    const pawL = new THREE.Bone();
    pawL.position.set(pawX, 0.09 * H, frontPawZ);
    const pawR = new THREE.Bone();
    pawR.position.set(-pawX, 0.09 * H, frontPawZ);

    headBone.add(mouthBone, browBone);
    torsoBone.add(headBone, tailBone);
    rootBone.add(torsoBone, pawL, pawR);
    // Bone order: 0:root, 1:torso, 2:head, 3:mouth, 4:brows, 5:tail, 6:pawL, 7:pawR
    const bones = [rootBone, torsoBone, headBone, mouthBone, browBone, tailBone, pawL, pawR];
    const skeleton = new THREE.Skeleton(bones);

    const skinnedMeshes = [];
    for (let mIdx = 0; mIdx < bakedEntries.length; mIdx += 1) {
      const entry = bakedEntries[mIdx];
      const { src, geom, isBody, isBrow, isTongue, isTeeth, isHeadMain, isHeadPart } = entry;
      const posAttr = geom.attributes.position;
      const normAttr = geom.attributes.normal;
      const count = posAttr.count;
      const skinIndices = new Uint16Array(count * 4);
      const skinWeights = new Float32Array(count * 4);

      for (let i = 0; i < count; i += 1) {
        const ox = posAttr.getX(i);
        const oy = posAttr.getY(i);
        const oz = posAttr.getZ(i);

        const posed = sitDeformPoint(ox, oy, oz, isBody);
        posAttr.setXYZ(i, posed.x, posed.y, posed.z);

        // Rotate normals consistently for upper body / rigid parts
        if (normAttr && posed.ang !== 0) {
          const nrx = normAttr.getX(i);
          const nry = normAttr.getY(i);
          const nrz = normAttr.getZ(i);
          const ca = Math.cos(posed.ang);
          const sa = Math.sin(posed.ang);
          normAttr.setXYZ(i, nrx, nry * ca - nrz * sa, nry * sa + nrz * ca);
        }

        let b0 = 1;
        let w0 = 1;
        let b1 = 0;
        let w1 = 0;

        if (isBrow) {
          b0 = 4;
          w0 = 1;
        } else if (isTongue) {
          b0 = 3;
          w0 = 1;
        } else if (isTeeth) {
          const wMouth = smoothstep(tongueMaxY, tongueMinY, oy);
          b0 = 3;
          w0 = 0.35 + 0.65 * wMouth;
          b1 = 2;
          w1 = 1 - w0;
        } else if (isHeadMain) {
          // Soft lower-chin lip follow so jaw gently opens when chomping without tearing cheeks/nose
          const wChinY = smoothstep(tongueMaxY - 0.01 * H, tongueMinY - 0.05 * H, oy);
          const wChinZ = smoothstep(tongueMinZ - 0.02 * H, tongueMinZ + 0.04 * H, oz);
          const wChinX = smoothstep(0.11 * H, 0.03 * H, Math.abs(ox));
          const wChin = wChinY * wChinZ * wChinX * 0.72;
          if (wChin > 0.01) {
            b0 = 3;
            w0 = wChin;
            b1 = 2;
            w1 = 1 - wChin;
          } else {
            b0 = 2;
            w0 = 1;
          }
        } else if (isHeadPart) {
          if (oy > collarBottomOrigY - 0.03 * H) {
            b0 = 2;
            w0 = 1;
          } else {
            b0 = 1;
            w0 = 1;
          }
        } else if (isBody) {
          if (isBody && posed.wHind > 0.01) {
            // Hind legs stay seated nicely on the pad while blending into torso above the hip
            b0 = 0;
            w0 = posed.wHind;
            b1 = 1;
            w1 = 1 - posed.wHind;
          } else if (oz < bodyMinZ + 0.18 * H && oy >= 0.22 * H) {
            const wTail = smoothstep(bodyMinZ + 0.18 * H, bodyMinZ + 0.05 * H, oz);
            b0 = 5;
            w0 = wTail;
            b1 = 1;
            w1 = 1 - wTail;
          } else if (oz > shZ - 0.02 * H && oy < 0.20 * H) {
            // Front legs & paws blend smoothly from frontPaw ankle bone into torso chest
            const wPaw = smoothstep(0.20 * H, 0.08 * H, oy);
            b0 = ox >= 0 ? 6 : 7;
            w0 = wPaw;
            b1 = 1;
            w1 = 1 - wPaw;
          } else {
            b0 = 1;
            w0 = 1;
          }
        } else {
          // Vest, collar, backpack move cleanly with torso
          b0 = 1;
          w0 = 1;
        }

        skinIndices[i * 4] = b0;
        skinIndices[i * 4 + 1] = b1;
        skinWeights[i * 4] = w0;
        skinWeights[i * 4 + 1] = w1;
      }

      if (isBody) geom.computeVertexNormals();
      posAttr.needsUpdate = true;
      if (normAttr) normAttr.needsUpdate = true;

      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

      const sm = new THREE.SkinnedMesh(geom, src.material);
      sm.castShadow = src.castShadow;
      sm.receiveShadow = src.receiveShadow;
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

    // Base adorable chin-up head pose so sitting pups look right up at you!
    const baseHeadCounterX = 0.24;
    const baseMouthY = mouthBone.position.y;
    const baseMouthZ = mouthBone.position.z;
    const baseBrowY = browBone.position.y;
    const basePawY = 0.09 * H;

    return {
      height: H,
      mouthWorldY: postMouth.y,
      mouthWorldZ: (tongueMaxZ + 0.08 * H),
      update(pose) {
        rootBone.position.y = pose.torsoBounceY * 0.25 * H;

        torsoBone.rotation.x = pose.torsoPitch;
        torsoBone.position.y = shY + pose.torsoBounceY * 0.45 * H;
        torsoBone.scale.set(
          1 + pose.torsoSquash * 0.7,
          1 - pose.torsoSquash * 0.5,
          1 + pose.torsoSquash * 0.7
        );

        headBone.rotation.x = baseHeadCounterX + pose.headPitch;
        headBone.rotation.y = pose.headYaw;
        headBone.rotation.z = pose.headTilt;
        headBone.position.z = postNeck.z - shZ + Math.max(0, pose.headPitch) * 0.05 * H;
        headBone.scale.set(
          1 + pose.headSquash * 0.75,
          1 - pose.headSquash * 0.55,
          1 + pose.headSquash * 0.75
        );

        mouthBone.rotation.x = pose.jawOpen;
        mouthBone.position.y = baseMouthY - pose.jawOpen * 0.03 * H;
        mouthBone.position.z = baseMouthZ + pose.tonguePop * 1.1 * H;

        browBone.position.y = baseBrowY + pose.browLift * H;
        browBone.rotation.z = pose.headTilt * 0.35;

        tailBone.rotation.y = pose.tailYaw;
        tailBone.rotation.x = pose.tailPitch;

        pawL.position.y = basePawY + pose.pawTapL * 0.075 * H;
        pawL.rotation.x = -pose.pawTapL * 0.48;
        pawR.position.y = basePawY + pose.pawTapR * 0.075 * H;
        pawR.rotation.x = -pose.pawTapR * 0.48;
      },
    };
  }

  function createPupVisual(pupId, isMighty = false) {
    const pup = Rules.getPupById(pupId);
    const key = isMighty ? `pup:mighty:${pup.id}` : `pup:${pup.id}`;
    const entry = glbModelsByKey.get(key) || glbModelsByKey.get(`pup:${pup.id}`);

    if (entry && entry.scene) {
      const container = new THREE.Group();
      const normOpts = isMighty
        ? { useHeight: true }
        : {};
      const { pivot, clone, height } = createNormalizedGlbPivot(entry, pup.scale, 0, normOpts);
      pivot.rotation.y = 0.14;
      container.add(pivot);

      const rigCtrl = buildSittingAnimatedPupController(pivot, clone, height, pup);
      const flyingTreat = createMiniFlyingTreatMesh('normal');
      flyingTreat.visible = false;
      container.add(flyingTreat);

      const seed = (pup.stationPos ? pup.stationPos.col * 1.7 + pup.stationPos.row * 2.9 : 0);
      let activeTreatColor = '#f59e0b';
      let activeRimColor = '#fde68a';

      return {
        group: container,
        isGlb: true,
        setTreatKind(specialKind) {
          if (specialKind === 'rainbow') {
            activeTreatColor = '#c084fc';
            activeRimColor = '#f472b6';
          } else if (specialKind === 'gold') {
            activeTreatColor = '#facc15';
            activeRimColor = '#fef08a';
          } else if (specialKind === 'red') {
            activeTreatColor = '#ef4444';
            activeRimColor = '#fca5a5';
          } else {
            activeTreatColor = '#f59e0b';
            activeRimColor = '#fde68a';
          }
          flyingTreat.userData.matMain.color.set(activeTreatColor);
          flyingTreat.userData.matRim.color.set(activeRimColor);
        },
        animate(time, eatElapsed, autoEatUnlocked, idleReactionKind = null, idleReactionElapsed = -1) {
          const pose = Rules.evaluatePupAnimationPosePure({
            time,
            eatElapsed,
            autoEatUnlocked,
            seed,
            idleReactionKind,
            idleReactionElapsed,
          });
          if (rigCtrl) {
            rigCtrl.update(pose);
            if (pose.treatVisible) {
              const u = pose.treatArcFrac;
              const endY = rigCtrl.mouthWorldY;
              const endZ = rigCtrl.mouthWorldZ + 0.08;
              // Pop neatly from pup's front treat dish into its mouth!
              const startX = 0.58;
              const startY = 0.14;
              const startZ = 0.78;
              flyingTreat.position.set(
                THREE.MathUtils.lerp(startX, 0.03, u),
                THREE.MathUtils.lerp(startY, endY, u) + Math.sin(u * Math.PI) * 0.42,
                THREE.MathUtils.lerp(startZ, endZ, u)
              );
              flyingTreat.rotation.set(u * 3.5, time * 8, u * 2.2);
              const sc = u > 0.8 ? (1 - (u - 0.8) / 0.2) : Math.min(1, u * 4);
              flyingTreat.scale.setScalar(Math.max(0.05, sc * 0.92));
              flyingTreat.visible = true;
            } else {
              flyingTreat.visible = false;
            }
          } else {
            pivot.position.y = pose.torsoBounceY * 0.4;
            pivot.rotation.x = pose.torsoPitch;
          }
        },
      };
    }

    return buildProceduralPupGroup(pup, isMighty);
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

    const cadenceMult = 0.92 + ((Math.round(seedPhase * 10) % 5) * 0.04);
    return {
      group: container,
      isGlb,
      hasLimbWalk: Boolean(walkCtrl),
      animateScurry(time, dir, chompPop = 0) {
        const stridePhase = time * 11.5 * cadenceMult + seedPhase;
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
    ensureSingleMightyPupLoaded,
    createPupVisual,
    createHelperVisual,
    hasLoadedGlb: (pupId) => glbModelsByKey.has(`pup:${pupId}`),
    hasLoadedMightyGlb: (pupId) => glbModelsByKey.has(`pup:mighty:${pupId}`),
    hasLoadedHelperGlb: (helperId) => glbModelsByKey.has(`helper:${helperId}`),
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

// Sonic Gauntlet — 3D GLB Hero Loader, Universal Bone Rig Animator & Composite Badnik Builders
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.SonicGauntletRules;

  if (!THREE || !Rules) return;

  const MODEL_CACHE_NAME = 'sonic-gauntlet-models-v1';
  const glbCache = new Map();
  const inFlight = new Map();
  let sharedLoader = null;

  function getGltfLoader() {
    if (sharedLoader || !GLTFLoader) return sharedLoader;
    const loader = new GLTFLoader();
    if (root.DRACOLoader) {
      const draco = new root.DRACOLoader();
      draco.setDecoderPath(new URL('./vendor/draco/', root.location.href).href);
      loader.setDRACOLoader(draco);
    }
    sharedLoader = loader;
    return sharedLoader;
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

  // Convert legacy KHR_materials_pbrSpecularGlossiness GLBs (e.g. Rouge the Bat!)
  // to standard glTF 2.0 pbrMetallicRoughness in-memory before Three.js parses them.
  function upgradeGlbSpecularGlossiness(buffer) {
    try {
      if (!buffer || buffer.byteLength < 20) return buffer;
      const view = new DataView(buffer);
      const magic = view.getUint32(0, true);
      if (magic !== 0x46546c67) return buffer; // 'glTF'
      const jsonLen = view.getUint32(12, true);
      const jsonType = view.getUint32(16, true);
      if (jsonType !== 0x4e4f534a || 20 + jsonLen > buffer.byteLength) return buffer;

      const dec = new TextDecoder('utf-8');
      const jsonStr = dec.decode(new Uint8Array(buffer, 20, jsonLen));
      if (!jsonStr.includes('KHR_materials_pbrSpecularGlossiness')) return buffer;

      const gltfJson = JSON.parse(jsonStr);
      let changed = false;

      if (Array.isArray(gltfJson.materials)) {
        for (const mat of gltfJson.materials) {
          const sg = mat && mat.extensions && mat.extensions.KHR_materials_pbrSpecularGlossiness;
          if (!sg) continue;
          mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
          if (sg.diffuseFactor && !mat.pbrMetallicRoughness.baseColorFactor) {
            mat.pbrMetallicRoughness.baseColorFactor = sg.diffuseFactor;
          }
          if (sg.diffuseTexture && !mat.pbrMetallicRoughness.baseColorTexture) {
            mat.pbrMetallicRoughness.baseColorTexture = sg.diffuseTexture;
          }
          if (typeof sg.glossinessFactor === 'number') {
            mat.pbrMetallicRoughness.roughnessFactor = Math.max(0.25, Math.min(0.85, 1 - sg.glossinessFactor * 0.6));
          } else if (mat.pbrMetallicRoughness.roughnessFactor === undefined) {
            mat.pbrMetallicRoughness.roughnessFactor = 0.55;
          }
          if (mat.pbrMetallicRoughness.metallicFactor === undefined) {
            mat.pbrMetallicRoughness.metallicFactor = 0.08;
          }
          delete mat.extensions.KHR_materials_pbrSpecularGlossiness;
          if (Object.keys(mat.extensions).length === 0) delete mat.extensions;
          changed = true;
        }
      }

      if (Array.isArray(gltfJson.extensionsUsed)) {
        gltfJson.extensionsUsed = gltfJson.extensionsUsed.filter(
          (e) => e !== 'KHR_materials_pbrSpecularGlossiness'
        );
        if (gltfJson.extensionsUsed.length === 0) delete gltfJson.extensionsUsed;
      }
      if (Array.isArray(gltfJson.extensionsRequired)) {
        gltfJson.extensionsRequired = gltfJson.extensionsRequired.filter(
          (e) => e !== 'KHR_materials_pbrSpecularGlossiness'
        );
        if (gltfJson.extensionsRequired.length === 0) delete gltfJson.extensionsRequired;
      }

      if (!changed) return buffer;

      const enc = new TextEncoder();
      const rawJsonBytes = enc.encode(JSON.stringify(gltfJson));
      const pad = (4 - (rawJsonBytes.length % 4)) % 4;
      const paddedJsonLen = rawJsonBytes.length + pad;

      const binStart = 20 + jsonLen;
      const restBytes = new Uint8Array(buffer, binStart);
      const totalLen = 20 + paddedJsonLen + restBytes.length;
      const out = new Uint8Array(totalLen);
      const outView = new DataView(out.buffer);

      // Header
      outView.setUint32(0, 0x46546c67, true);
      outView.setUint32(4, view.getUint32(4, true), true);
      outView.setUint32(8, totalLen, true);
      // JSON chunk
      outView.setUint32(12, paddedJsonLen, true);
      outView.setUint32(16, 0x4e4f534a, true);
      out.set(rawJsonBytes, 20);
      for (let i = 0; i < pad; i++) out[20 + rawJsonBytes.length + i] = 0x20;
      // Remaining binary chunks
      out.set(restBytes, 20 + paddedJsonLen);
      return out.buffer;
    } catch (err) {
      console.warn('SpecGloss GLB conversion skipped:', err);
      return buffer;
    }
  }

  function parseGlb(loader, buffer, baseDir) {
    const cleanBuf = upgradeGlbSpecularGlossiness(buffer);
    return new Promise((resolve, reject) => {
      loader.parse(cleanBuf, baseDir, resolve, reject);
    });
  }

  async function loadGlbAsset(url) {
    if (glbCache.has(url)) return glbCache.get(url);
    if (inFlight.has(url)) return inFlight.get(url);

    const job = (async () => {
      const loader = getGltfLoader();
      if (!loader) return null;
      const absUrl = new URL(url, root.location.href).href;
      const baseDir = absUrl.slice(0, absUrl.lastIndexOf('/') + 1);
      const cache = await openModelCache();

      try {
        let gltf = null;
        if (cache) {
          const cached = await cache.match(absUrl, { ignoreSearch: true });
          if (cached && cached.ok) {
            try {
              const buf = await cached.arrayBuffer();
              if (buf && buf.byteLength > 512) {
                gltf = await parseGlb(loader, buf, baseDir);
              }
            } catch {}
          }
        }
        if (!gltf) {
          if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) {
            return null;
          }
          const resp = await fetch(absUrl);
          if (!resp || !resp.ok) return null;
          const buf = await resp.arrayBuffer();
          gltf = await parseGlb(loader, buf, baseDir);
          if (cache) {
            cache
              .put(absUrl, new Response(buf, { status: 200, headers: { 'Content-Type': 'model/gltf-binary' } }))
              .catch(() => {});
          }
        }

        if (gltf && gltf.scene) {
          // Normalize materials & ensure bright game-friendly PBR shading
          gltf.scene.traverse((obj) => {
            if (obj.isMesh) {
              obj.frustumCulled = false;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (!m) continue;
                if (typeof m.roughness === 'number') m.roughness = Math.max(0.35, Math.min(0.85, m.roughness));
                if (typeof m.metalness === 'number') m.metalness = Math.min(0.45, m.metalness);
                m.envMapIntensity = 0.85;
              }
            }
          });
          glbCache.set(url, gltf);
          return gltf;
        }
      } catch (err) {
        console.warn('GLB load failed:', url, err);
      } finally {
        inFlight.delete(url);
      }
      return null;
    })();

    inFlight.set(url, job);
    return job;
  }

  function cloneSceneNormalized(gltf, targetHeight) {
    const raw = SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
    const pivot = new THREE.Group();
    pivot.add(raw);

    raw.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const h = Math.max(0.01, size.y);
    const s = targetHeight / h;
    raw.scale.multiplyScalar(s);
    raw.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(raw);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    raw.position.x -= scaledCenter.x;
    raw.position.z -= scaledCenter.z;
    raw.position.y -= scaledBox.min.y;
    return pivot;
  }

  // Build Egg-Mobile hover pod with articulated mech arms, claws, rocket pods & thruster flames!
  function buildEggMobileAttachment() {
    const pod = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.58 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });

    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 18, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
      hullMat
    );
    bowl.position.y = 0.58;
    pod.add(bowl);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.085, 10, 24), trimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.62;
    pod.add(rim);

    // Flashing Eggman warning beacon on the back!
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.set(0, 1.05, -0.58);
    beacon.name = 'eggBeacon';
    pod.add(beacon);

    // Articulated Side Mech Arms + Chomping Claws + Rocket Pods!
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.72, 0.68, 0.05);
      shoulder.name = side < 0 ? 'eggArmR' : 'eggArmL';

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.55, 8), darkMat);
      upper.rotation.z = side * 1.1;
      upper.position.set(side * 0.22, -0.05, 0);
      shoulder.add(upper);

      const forearm = new THREE.Group();
      forearm.position.set(side * 0.46, -0.15, 0.05);
      forearm.name = side < 0 ? 'eggForeR' : 'eggForeL';

      const rocketBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.58), darkMat);
      rocketBox.position.set(0, 0, 0.22);
      forearm.add(rocketBox);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 10), trimMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0, 0.62);
      forearm.add(nose);

      // Articulated pincer claw blades
      for (const cSide of [-1, 1]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.34), hullMat);
        blade.position.set(cSide * 0.15, -0.18, 0.32);
        blade.name = cSide < 0 ? 'clawA' : 'clawB';
        forearm.add(blade);
      }

      shoulder.add(forearm);
      pod.add(shoulder);
    }

    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.22, 12), glowMat);
    thruster.position.y = 0.12;
    pod.add(thruster);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 10), flameMat);
    flame.rotation.x = Math.PI;
    flame.position.y = -0.16;
    flame.name = 'eggFlame';
    pod.add(flame);
    return pod;
  }

  // Oversized animated spiky red Knuckle punch glove for Knuckles!
  function buildKnucklesFist(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 0.72, 0.18);
    pivot.name = side < 0 ? 'knuckleFistR' : 'knuckleFistL';

    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.38,
      roughness: 0.28,
      metalness: 0.15,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.35,
      roughness: 0.22,
    });

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.16, 10), whiteMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.z = 0.12;
    pivot.add(cuff);

    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), gloveMat);
    fist.scale.set(1.05, 0.92, 1.25);
    fist.position.z = 0.34;
    pivot.add(fist);

    for (const sx of [-0.09, 0.09]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), spikeMat);
      spike.rotation.x = Math.PI / 2;
      spike.position.set(sx, 0.04, 0.56);
      pivot.add(spike);
    }
    return pivot;
  }

  // Build Amy's Piko Piko Hammer attachment
  function buildPikoHammer() {
    const grp = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45, metalness: 0.1 })
    );
    handle.position.y = 0.42;
    grp.add(handle);

    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.56, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.15 })
    );
    head.rotation.z = Math.PI / 2;
    head.position.y = 0.84;
    grp.add(head);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.255, 0.255, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.4 })
    );
    band.rotation.z = Math.PI / 2;
    band.position.y = 0.84;
    grp.add(band);
    return grp;
  }

  // Identify skeletal bones cleanly across diverse Sonic GLB naming & geometric hierarchies
  function bindCharacterRig(rootObj, heroOrBossId) {
    rootObj.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
    const box = new THREE.Box3().setFromObject(rootObj);
    const height = Math.max(0.5, box.max.y - box.min.y);

    const bones = [];
    const seen = new Set();
    rootObj.traverse((node) => {
      if ((node.isBone || /joint|bip|spine|hips|pelvis|arm|leg|thigh|calf|knee|foot|shoulder|tail|wing/i.test(node.name)) && !seen.has(node)) {
        seen.add(node);
        bones.push(node);
      }
      if (node.isSkinnedMesh && node.skeleton) {
        for (const b of node.skeleton.bones) {
          if (!seen.has(b)) {
            seen.add(b);
            bones.push(b);
          }
        }
      }
    });

    const rig = {
      rootObj,
      bones,
      restQuats: new Map(),
      modelAxes: new Map(),
      hips: null,
      spine: null,
      head: null,
      leftUpperArm: null,
      rightUpperArm: null,
      leftForeArm: null,
      rightForeArm: null,
      leftThigh: null,
      rightThigh: null,
      leftCalf: null,
      rightCalf: null,
      leftArmDropZ: 0,
      rightArmDropZ: 0,
      leftElbowBend: 0,
      rightElbowBend: 0,
      tails: [],
      wings: [],
      hammerPivot: null,
      eggPod: null,
      knuckleFistL: null,
      knuckleFistR: null,
      heroId: heroOrBossId,
    };

    const _wp = new THREE.Vector3();
    const _cp = new THREE.Vector3();
    const _wq = new THREE.Quaternion();
    const _rq = new THREE.Quaternion();
    rootObj.getWorldQuaternion(_rq);
    const _rqInv = _rq.clone().invert();

    const boneModelPos = new Map();
    for (const b of bones) {
      rig.restQuats.set(b, b.quaternion.clone());
      b.getWorldPosition(_wp).applyMatrix4(rootInv);
      boneModelPos.set(b, _wp.clone());

      // Convert model-space (+X, +Y, +Z) into this bone's rest-pose local space
      b.getWorldQuaternion(_wq);
      const relInv = _rqInv.clone().multiply(_wq).invert();
      rig.modelAxes.set(b, {
        x: new THREE.Vector3(1, 0, 0).applyQuaternion(relInv).normalize(),
        y: new THREE.Vector3(0, 1, 0).applyQuaternion(relInv).normalize(),
        z: new THREE.Vector3(0, 0, 1).applyQuaternion(relInv).normalize(),
      });
    }

    const isJunkBone = (nm) =>
      /finger|thumb|index|middle|pinky|ring|toe|dummy|shadow|end|nub|ik|bend|sock|eye|brow|lip|mouth|teeth|lid|hair|needle|whisker|ear|jaw/i.test(nm);

    for (const b of bones) {
      const nm = (b.name || '').toLowerCase();
      if (isJunkBone(nm)) continue;

      const bPos = boneModelPos.get(b);
      const isLeftName = /(_l\b|\.l\b|\bleft|\bl_|_l_|bip001 l|snc_bip l|shadow_bip l|^l_)/i.test(nm) || nm.includes('.l');
      const isRightName = /(_r\b|\.r\b|\bright|\br_|_r_|bip001 r|snc_bip r|shadow_bip r|^r_)/i.test(nm) || nm.includes('.r');
      const isLeft = isLeftName || (!isRightName && bPos && bPos.x > 0.04 * height);
      const isRight = isRightName || (!isLeftName && bPos && bPos.x < -0.04 * height);

      if (!rig.hips && /pelvis|hips/.test(nm) && !/translation/.test(nm)) rig.hips = b;
      if (!rig.spine && /spine1|spine_b|torso 2|spine/.test(nm)) rig.spine = b;
      if (!rig.head && /^.*head/.test(nm)) rig.head = b;

      if (/upperarm|arm_a|\bleft arm\b|\bright arm\b/.test(nm) && !/forearm|elbow|hand|wrist|arm_b/.test(nm)) {
        if (isLeft && !rig.leftUpperArm) rig.leftUpperArm = b;
        if (isRight && !rig.rightUpperArm) rig.rightUpperArm = b;
      }
      if (/forearm|elbow|arm_b/.test(nm)) {
        if (isLeft && !rig.leftForeArm) rig.leftForeArm = b;
        if (isRight && !rig.rightForeArm) rig.rightForeArm = b;
      }
      if (/thigh|\bleft leg\b|\bright leg\b/.test(nm) && !/knee|calf|foot/.test(nm)) {
        if (isLeft && !rig.leftThigh) rig.leftThigh = b;
        if (isRight && !rig.rightThigh) rig.rightThigh = b;
      }
      if (/calf|knee/.test(nm)) {
        if (isLeft && !rig.leftCalf) rig.leftCalf = b;
        if (isRight && !rig.rightCalf) rig.rightCalf = b;
      }
      if (/tail/.test(nm) && !/ponytail/.test(nm)) {
        rig.tails.push(b);
      }
      if (/wing/.test(nm)) {
        rig.wings.push(b);
      }
    }

    // Geometric fallback for rigs with non-ASCII / Japanese bone names (e.g., Knuckles, Rouge)
    const findChildBone = (parentBone) => {
      if (!parentBone || !parentBone.children) return null;
      for (const ch of parentBone.children) {
        if (bones.includes(ch) && !isJunkBone((ch.name || '').toLowerCase())) return ch;
      }
      return null;
    };

    const hasSubtreeMatch = (rootBone, rx, depth = 0) => {
      if (!rootBone || depth > 4) return false;
      if (rx.test(rootBone.name || '')) return true;
      for (const c of rootBone.children || []) {
        if (hasSubtreeMatch(c, rx, depth + 1)) return true;
      }
      return false;
    };

    if (!rig.leftUpperArm || !rig.rightUpperArm || !rig.leftThigh || !rig.rightThigh) {
      for (const b of bones) {
        const nm = (b.name || '').toLowerCase();
        if (isJunkBone(nm) || /wing|tail/.test(nm)) continue;
        const p = boneModelPos.get(b);
        const ch = findChildBone(b);
        if (!p || !ch) continue;
        const cp = boneModelPos.get(ch);
        if (!cp) continue;
        const dx = cp.x - p.x;
        const dy = cp.y - p.y;
        const len = p.distanceTo(cp);
        if (len < 0.03 * height) continue;

        const isL = nm.includes('.l') || p.x > 0.03 * height;
        const isR = nm.includes('.r') || p.x < -0.03 * height;

        // Arm chain (either leads to Elbow/Hand or sits in upper torso pointing outward)
        const leadsToElbow = hasSubtreeMatch(b, /elbow/i, 0);
        if ((leadsToElbow || (p.y > 0.43 * height && p.y < 0.72 * height && Math.abs(dx) > 0.04 * height)) && !/leg|thigh|calf|sock/.test(nm)) {
          const grandChild = findChildBone(ch);
          if (isL && !rig.leftUpperArm && grandChild && Math.abs(p.x) > 0.02 * height) {
            rig.leftUpperArm = b;
            rig.leftForeArm = rig.leftForeArm || ch;
          }
          if (isR && !rig.rightUpperArm && grandChild && Math.abs(p.x) > 0.02 * height) {
            rig.rightUpperArm = b;
            rig.rightForeArm = rig.rightForeArm || ch;
          }
        }

        // Leg chain (pelvis height pointing downward)
        if (p.y > 0.24 * height && p.y < 0.50 * height && dy < -0.04 * height && Math.abs(p.x) > 0.03 * height) {
          const grandChild = findChildBone(ch);
          if (isL && !rig.leftThigh && grandChild) {
            rig.leftThigh = b;
            rig.leftCalf = rig.leftCalf || ch;
          }
          if (isR && !rig.rightThigh && grandChild) {
            rig.rightThigh = b;
            rig.rightCalf = rig.rightCalf || ch;
          }
        }
      }
    }

    // Measure arm rest orientation: if arms stick out horizontally (T-pose), drop them naturally to sides!
    const measureArmDrop = (upperArm, foreArm) => {
      if (!upperArm) return { dropZ: 0, elbowBend: 0 };
      const target = foreArm || findChildBone(upperArm);
      if (!target) return { dropZ: 0, elbowBend: 0 };
      upperArm.getWorldPosition(_wp).applyMatrix4(rootInv);
      target.getWorldPosition(_cp).applyMatrix4(rootInv);
      const dir = _cp.sub(_wp);
      if (dir.lengthSq() < 1e-6) return { dropZ: 0, elbowBend: 0 };
      dir.normalize();
      // Horizontal T-pose if |dir.x| > 0.45 and not already hanging steeply downward (dir.y > -0.72)
      if (Math.abs(dir.x) > 0.45 && dir.y > -0.72) {
        const sign = dir.x > 0 ? -1 : 1; // +X arm rotates negative around +Z to drop; -X arm rotates positive
        return { dropZ: sign * 1.08, elbowBend: -0.38 };
      }
      return { dropZ: 0, elbowBend: -0.22 };
    };

    const lDrop = measureArmDrop(rig.leftUpperArm, rig.leftForeArm);
    const rDrop = measureArmDrop(rig.rightUpperArm, rig.rightForeArm);
    rig.leftArmDropZ = lDrop.dropZ;
    rig.rightArmDropZ = rDrop.dropZ;
    rig.leftElbowBend = lDrop.elbowBend;
    rig.rightElbowBend = rDrop.elbowBend;

    // Attach Eggman's articulated Egg-Mobile hover pod, Knuckles spiky punch gloves, or Amy/Rusty Rose's Piko Hammer!
    if (heroOrBossId === 'eggman' || heroOrBossId === 'boss_eggman') {
      const pod = buildEggMobileAttachment();
      rootObj.add(pod);
      rig.eggPod = pod;
      if (rootObj.children[0]) {
        rootObj.children[0].position.y += 0.36;
      }
    } else if (heroOrBossId === 'knuckles') {
      const fistL = buildKnucklesFist(1);
      const fistR = buildKnucklesFist(-1);
      fistL.visible = false;
      fistR.visible = false;
      rootObj.add(fistL, fistR);
      rig.knuckleFistL = fistL;
      rig.knuckleFistR = fistR;
    } else if (heroOrBossId === 'amy' || heroOrBossId === 'boss_rusty_rose') {
      const hammerPivot = new THREE.Group();
      hammerPivot.position.set(-0.42, 0.82, 0.22);
      const hammer = buildPikoHammer();
      hammer.scale.setScalar(0.85);
      hammerPivot.add(hammer);
      rootObj.add(hammerPivot);
      rig.hammerPivot = hammerPivot;
    }

    return rig;
  }

  const _qTmp = new THREE.Quaternion();
  const _qAcc = new THREE.Quaternion();

  function applyModelRot(rig, bone, rxModel, ryModel, rzModel) {
    if (!bone) return;
    const base = rig.restQuats.get(bone);
    const axes = rig.modelAxes.get(bone);
    if (!base || !axes) return;
    _qAcc.copy(base);
    if (Math.abs(rzModel) > 1e-4) {
      _qTmp.setFromAxisAngle(axes.z, rzModel);
      _qAcc.multiply(_qTmp);
    }
    if (Math.abs(ryModel) > 1e-4) {
      _qTmp.setFromAxisAngle(axes.y, ryModel);
      _qAcc.multiply(_qTmp);
    }
    if (Math.abs(rxModel) > 1e-4) {
      _qTmp.setFromAxisAngle(axes.x, rxModel);
      _qAcc.multiply(_qTmp);
    }
    bone.quaternion.copy(_qAcc);
  }

  // Distance-synced walk cycle + Attack windup/strike/recovery animation
  function animateCharacterRig(rig, opts) {
    if (!rig || !rig.rootObj) return;
    const {
      time = 0,
      walkDist = 0,
      isMoving = false,
      attackAnimTimer = 0,
      attackStyle = 'melee_spin',
      isFlying = false,
      isBoss = false,
    } = opts || {};

    // Restore rest poses cleanly on tracked bones
    const tracked = [
      rig.hips,
      rig.spine,
      rig.head,
      rig.leftUpperArm,
      rig.rightUpperArm,
      rig.leftForeArm,
      rig.rightForeArm,
      rig.leftThigh,
      rig.rightThigh,
      rig.leftCalf,
      rig.rightCalf,
    ];
    for (const b of tracked) {
      if (b && rig.restQuats.has(b)) {
        b.quaternion.copy(rig.restQuats.get(b));
      }
    }

    const stridePhase = walkDist * 2.85;
    const strideSin = isMoving ? Math.sin(stridePhase) : 0;
    const strideCos = isMoving ? Math.cos(stridePhase) : 0;
    const idleBob = Math.sin(time * 2.8) * 0.032;
    const walkBob = isMoving ? Math.abs(Math.sin(stridePhase)) * 0.135 : 0;

    // Attack progress 1 -> 0 over ~0.30s
    const atkProg = Math.max(0, Math.min(1, attackAnimTimer / 0.30));
    const strikeCurve = atkProg > 0 ? Math.sin(atkProg * Math.PI) : 0;
    const windupCurve = atkProg > 0.6 ? (atkProg - 0.6) / 0.4 : 0;

    let modelY = (isFlying ? 0.22 + Math.sin(time * 4.2) * 0.1 : idleBob) + walkBob;
    let modelLungeZ = 0;
    let modelTwistY = isMoving ? strideSin * 0.12 : 0;
    let modelLeanX = isMoving ? 0.22 : 0;
    let modelRollZ = isMoving ? strideCos * 0.075 : 0;

    if (atkProg > 0) {
      if (rig.heroId === 'sonic' || attackStyle === 'melee_spin') {
        // Realistic Sonic homing-dash lunge + twisting one-two punch/kick combo!
        modelLungeZ = strikeCurve * 0.68 - windupCurve * 0.18;
        modelTwistY = Math.sin(atkProg * Math.PI * 2) * 0.62;
        modelLeanX = 0.38 * strikeCurve;
        modelY += 0.16 * strikeCurve;
      } else if (attackStyle === 'melee_smash' || attackStyle === 'hammer_cleave') {
        modelLungeZ = strikeCurve * 0.48 - windupCurve * 0.22;
        modelLeanX = 0.34 * strikeCurve - windupCurve * 0.25;
        modelTwistY = Math.sin(atkProg * Math.PI) * 0.36;
        modelY += 0.14 * strikeCurve;
      } else if (attackStyle === 'psychic_wave' || attackStyle === 'light_orb') {
        // Floating telekinetic / mystic push!
        modelY += 0.24 * strikeCurve;
        modelLungeZ = strikeCurve * 0.26;
        modelLeanX = 0.16 * strikeCurve;
      } else if (attackStyle === 'chaos_spear' || attackStyle === 'twin_bolt') {
        modelLungeZ = strikeCurve * 0.32 - windupCurve * 0.14;
        modelTwistY = rig.heroId === 'shadow' ? -0.45 * strikeCurve : 0;
        modelLeanX = 0.20 * strikeCurve;
      } else {
        modelLungeZ = strikeCurve * 0.35;
        modelLeanX = 0.24 * strikeCurve;
      }
    }

    const innerModel = rig.rootObj.children[0];
    if (innerModel) {
      if (rig.eggPod) {
        rig.rootObj.position.y = 0.24 + Math.sin(time * 4.2) * 0.14;
        rig.rootObj.rotation.x = modelLeanX * 0.65 + (atkProg > 0 ? -0.18 * strikeCurve : 0);
        rig.rootObj.rotation.z = Math.sin(time * 2.1) * 0.08 + modelRollZ * 0.5;
        // Full articulated Egg-Mobile mech arms, claws, beacon & flame animation!
        const armL = rig.eggPod.getObjectByName('eggArmL');
        const armR = rig.eggPod.getObjectByName('eggArmR');
        const foreL = rig.eggPod.getObjectByName('eggForeL');
        const foreR = rig.eggPod.getObjectByName('eggForeR');
        const flame = rig.eggPod.getObjectByName('eggFlame');
        const beacon = rig.eggPod.getObjectByName('eggBeacon');
        const idleSwing = Math.sin(time * 4.5) * 0.32;
        if (armL && armR) {
          armL.rotation.x = idleSwing - strikeCurve * 1.35;
          armR.rotation.x = -idleSwing - strikeCurve * 1.35;
          armL.rotation.y = Math.cos(time * 3.0) * 0.22;
          armR.rotation.y = -Math.cos(time * 3.0) * 0.22;
        }
        if (foreL && foreR) {
          foreL.position.z = 0.05 + strikeCurve * 0.42;
          foreR.position.z = 0.05 + strikeCurve * 0.42;
          const chomp = 0.12 + Math.abs(Math.sin(time * 8.0)) * 0.24;
          for (const f of [foreL, foreR]) {
            const cA = f.getObjectByName('clawA');
            const cB = f.getObjectByName('clawB');
            if (cA && cB) {
              cA.rotation.y = chomp;
              cB.rotation.y = -chomp;
            }
          }
        }
        if (flame) {
          const fScale = 0.8 + Math.abs(Math.sin(time * 26)) * 0.55;
          flame.scale.set(1, fScale, 1);
        }
        if (beacon) {
          beacon.scale.setScalar(0.85 + Math.abs(Math.sin(time * 9)) * 0.55);
        }
      } else {
        innerModel.rotation.x = modelLeanX;
        innerModel.rotation.y = modelTwistY;
        innerModel.rotation.z = modelRollZ;
        innerModel.position.y = Math.max(0, modelY);
        innerModel.position.z = modelLungeZ;
        const stretch = 1 + strikeCurve * 0.11;
        if (!innerModel.userData.baseScaleY) innerModel.userData.baseScaleY = innerModel.scale.y;
        innerModel.scale.y = innerModel.userData.baseScaleY * stretch;
      }
    }

    // Leg Stride in model-space (energetic run cycle for every hero!)
    const legAmp = isMoving ? 0.88 : 0;
    const atkLegKick = atkProg > 0 && rig.heroId === 'sonic' ? strikeCurve * 0.95 : 0;
    applyModelRot(rig, rig.leftThigh, strideSin * legAmp - atkLegKick * 0.5, 0, 0);
    applyModelRot(rig, rig.rightThigh, -strideSin * legAmp + atkLegKick * 0.85, 0, 0);
    applyModelRot(rig, rig.leftCalf, Math.max(0, -strideSin) * 0.88, 0, 0);
    applyModelRot(rig, rig.rightCalf, Math.max(0, strideSin) * 0.88 + atkLegKick * 0.35, 0, 0);

    // Arm Pose + Stride Swing + Distinct Attack Reach/Punch/Cast per Hero!
    const armSwing = isMoving ? -strideSin * 0.78 : Math.sin(time * 2.8) * 0.10;
    let rArmX = armSwing - 0.14;
    let lArmX = -armSwing - 0.14;
    let rArmZ = rig.rightArmDropZ;
    let lArmZ = rig.leftArmDropZ;

    if (atkProg > 0) {
      if (rig.heroId === 'knuckles') {
        // Alternating explosive punch barrage for Knuckles!
        const alt = Math.sin(time * 18) >= 0;
        rArmX = alt ? -1.92 * strikeCurve : 0.45 * strikeCurve;
        lArmX = alt ? 0.45 * strikeCurve : -1.92 * strikeCurve;
      } else if (rig.heroId === 'sonic') {
        // One-two snappy fist strike + outstretched balance arm!
        const alt = Math.sin(atkProg * Math.PI * 2) >= 0;
        rArmX = alt ? -1.85 * strikeCurve : 0.52 * strikeCurve;
        lArmX = alt ? 0.42 * strikeCurve : -1.75 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.45;
        lArmZ = rig.leftArmDropZ * 0.45;
      } else if (rig.heroId === 'tails' || rig.heroId === 'silver') {
        // Dual outstretched palms firing bolts / psychic push!
        rArmX = -1.62 * strikeCurve;
        lArmX = -1.62 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.35;
        lArmZ = rig.leftArmDropZ * 0.35;
      } else if (rig.heroId === 'shadow') {
        // Dramatic single-arm Chaos Spear throw!
        rArmX = -1.85 * strikeCurve;
        lArmX = 0.55 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.28;
      } else if (rig.heroId === 'tikal') {
        // Graceful mystic blessing wave forward!
        rArmX = -1.45 * strikeCurve;
        lArmX = -0.95 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.25;
      } else if (attackStyle === 'melee_smash' || attackStyle === 'hammer_cleave' || isBoss) {
        rArmX = -1.75 * strikeCurve + 0.32;
        lArmX = -1.35 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.35;
      } else {
        rArmX = -1.55 * strikeCurve;
        lArmX = -1.15 * strikeCurve;
      }
    }
    applyModelRot(rig, rig.rightUpperArm, rArmX, 0, rArmZ);
    applyModelRot(rig, rig.leftUpperArm, lArmX, 0, lArmZ);
    applyModelRot(rig, rig.rightForeArm, rig.rightElbowBend - strikeCurve * 0.55, 0, 0);
    applyModelRot(rig, rig.leftForeArm, rig.leftElbowBend - strikeCurve * 0.45, 0, 0);
    applyModelRot(rig, rig.spine, modelLeanX * 0.48, modelTwistY * 0.5 + strikeCurve * 0.32, modelRollZ * 0.4);

    // Knuckles oversized animated spiky red fists punch forward!
    if (rig.knuckleFistL && rig.knuckleFistR) {
      const punchOn = atkProg > 0;
      rig.knuckleFistL.visible = punchOn;
      rig.knuckleFistR.visible = punchOn;
      if (punchOn) {
        const alt = Math.floor((time * 8) % 2) === 0;
        const thrustL = alt ? 0.25 + strikeCurve * 1.15 : 0.1 + strikeCurve * 0.4;
        const thrustR = !alt ? 0.25 + strikeCurve * 1.15 : 0.1 + strikeCurve * 0.4;
        rig.knuckleFistL.position.set(0.42, 0.72 + strikeCurve * 0.08, thrustL);
        rig.knuckleFistR.position.set(-0.42, 0.72 + strikeCurve * 0.08, thrustR);
        rig.knuckleFistL.scale.setScalar(1.0 + (alt ? strikeCurve * 0.55 : 0.15));
        rig.knuckleFistR.scale.setScalar(1.0 + (!alt ? strikeCurve * 0.55 : 0.15));
      }
    }

    // Hammer pivot swing for Amy Rose / Rusty Rose
    if (rig.hammerPivot) {
      if (atkProg > 0) {
        rig.hammerPivot.rotation.x = -0.4 + Math.sin(atkProg * Math.PI * 1.15) * 1.85;
        rig.hammerPivot.rotation.y = Math.cos(atkProg * Math.PI) * 0.9;
      } else {
        rig.hammerPivot.rotation.x = 0.25 + Math.sin(time * 3.0) * 0.08;
        rig.hammerPivot.rotation.y = 0;
      }
    }

    // Tails spinning twin tails / Rouge bat wings
    if (rig.tails.length > 0) {
      const spinSpeed = isMoving ? 18 : 10;
      rig.tails.forEach((tb, idx) => {
        applyModelRot(rig, tb, 0.22, Math.sin(time * spinSpeed + idx * Math.PI) * 0.8, Math.cos(time * spinSpeed + idx * Math.PI) * 0.3);
      });
    }
    if (rig.wings.length > 0) {
      const flap = Math.sin(time * (isMoving ? 14 : 8)) * 0.65;
      rig.wings.forEach((wb, idx) => {
        applyModelRot(rig, wb, 0, idx % 2 === 0 ? flap : -flap, 0);
      });
    }
  }

  // Fallback hero silhouette if GLB is still loading
  function buildHeroPlaceholder(hero) {
    const grp = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: hero.color, roughness: 0.45, metalness: 0.15 });
    const accentMat = new THREE.MeshStandardMaterial({ color: hero.accent, roughness: 0.35, metalness: 0.4 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.55, 6, 12), bodyMat);
    body.position.y = 0.65;
    grp.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), bodyMat);
    head.position.y = 1.2;
    grp.add(head);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 16), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    grp.add(ring);
    return grp;
  }

  // Composite 3-12 part procedural Sonic Badnik builders!
  function buildBadnikMesh(typeId, isElite = false) {
    const grp = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const shellColor = isElite
      ? 0xfacc15
      : typeId === 'motobug'
      ? 0xdc2626
      : typeId === 'buzzbomber'
      ? 0x2563eb
      : typeId === 'crabmeat'
      ? 0xea580c
      : typeId === 'eggpawn'
      ? 0xf97316
      : 0x7c3aed;

    const shellMat = new THREE.MeshStandardMaterial({
      color: shellColor,
      roughness: isElite ? 0.22 : 0.36,
      metalness: isElite ? 0.72 : 0.35,
    });

    if (typeId === 'motobug') {
      // Wheel
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14), darkMetal);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.36, 0);
      wheel.name = 'spinPart';
      grp.add(wheel);
      // Beetle dome shell
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), shellMat);
      dome.scale.set(0.95, 0.9, 1.2);
      dome.position.set(0, 0.4, -0.05);
      grp.add(dome);
      // Eyes & Antennae
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeGlow);
        eye.position.set(s * 0.2, 0.62, 0.5);
        grp.add(eye);
        const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.32, 6), chrome);
        horn.rotation.x = 0.55;
        horn.rotation.z = -s * 0.3;
        horn.position.set(s * 0.24, 0.92, 0.35);
        grp.add(horn);
      }
      // Muffler pipe
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.38, 8), chrome);
      pipe.rotation.x = -0.7;
      pipe.position.set(0, 0.72, -0.6);
      grp.add(pipe);
    } else if (typeId === 'buzzbomber') {
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 0.95;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);

      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), shellMat);
      hoverRoot.add(thorax);
      const abdomen = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.45 }));
      abdomen.rotation.x = -Math.PI * 0.58;
      abdomen.position.set(0, -0.08, -0.45);
      hoverRoot.add(abdomen);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), darkMetal);
      head.position.set(0, 0.08, 0.36);
      hoverRoot.add(head);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeGlow);
        eye.position.set(s * 0.14, 0.12, 0.52);
        hoverRoot.add(eye);
        const wing = new THREE.Mesh(
          new THREE.PlaneGeometry(0.7, 0.32),
          new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65, side: THREE.DoubleSide, roughness: 0.15 })
        );
        wing.position.set(s * 0.42, 0.3, -0.05);
        wing.rotation.z = s * 0.35;
        wing.name = s < 0 ? 'wingL' : 'wingR';
        hoverRoot.add(wing);
      }
    } else if (typeId === 'crabmeat') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.42, 14), shellMat);
      body.position.y = 0.55;
      grp.add(body);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeGlow);
        eye.position.set(s * 0.22, 0.78, 0.45);
        grp.add(eye);
        // Giant snapping claw (named for live animation!)
        const clawPivot = new THREE.Group();
        clawPivot.position.set(s * 0.66, 0.65, 0.28);
        clawPivot.name = s < 0 ? 'limbL' : 'limbR';
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.52), chrome);
        arm.position.set(0, 0, 0.14);
        clawPivot.add(arm);
        const claw = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), shellMat);
        claw.scale.set(0.9, 0.7, 1.3);
        claw.position.set(0, 0.06, 0.44);
        clawPivot.add(claw);
        grp.add(clawPivot);
        // 2 animated scuttling legs per side
        for (const [li, lz] of [[-0.25, 0], [0.25, 1]].entries()) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.52, 6), darkMetal);
          leg.rotation.z = s * 0.45;
          leg.position.set(s * 0.62, 0.25, lz[0]);
          leg.name = (s < 0 ? 'legL' : 'legR') + li;
          grp.add(leg);
        }
      }
    } else if (typeId === 'eggpawn') {
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), shellMat);
      torso.scale.set(1, 1.2, 0.95);
      torso.position.y = 0.95;
      grp.add(torso);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.2), eyeGlow);
      visor.position.set(0, 1.18, 0.4);
      grp.add(visor);
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12), chrome);
      chest.rotation.x = Math.PI / 2;
      chest.position.set(0, 0.85, 0.45);
      grp.add(chest);
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.55, 8), darkMetal);
        leg.position.set(s * 0.22, 0.28, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.55, 8), chrome);
        arm.rotation.z = s * 0.3;
        arm.position.set(s * 0.55, 0.92, 0.1);
        arm.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(arm);
      }
      // Energy Lance
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.05, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.25 }));
      lance.rotation.x = Math.PI / 2;
      lance.position.set(0.58, 0.85, 0.55);
      lance.name = 'lancePart';
      grp.add(lance);
    } else if (typeId === 'boss_gh_mototank') {
      const crimson = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.55 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.72 });
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 1.48), crimson);
      chassis.position.y = 0.56;
      grp.add(chassis);
      const wheelGrp = new THREE.Group();
      wheelGrp.position.y = 0.34;
      wheelGrp.name = 'spinPart';
      for (const s of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 14), darkMetal);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.x = s * 0.64;
        wheelGrp.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 8), gold);
        hub.rotation.z = Math.PI / 2;
        hub.position.x = s * 0.64;
        wheelGrp.add(hub);
      }
      grp.add(wheelGrp);
      const turret = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), crimson);
      turret.position.set(0, 0.78, -0.05);
      grp.add(turret);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.22), eyeGlow);
      visor.position.set(0, 0.94, 0.44);
      grp.add(visor);
      const plow = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 0.34), gold);
      plow.rotation.x = 0.45;
      plow.position.set(0, 0.36, 0.86);
      grp.add(plow);
      for (const s of [-1, 1]) {
        const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.92, 10), chrome);
        cannon.rotation.x = Math.PI / 2;
        cannon.position.set(s * 0.36, 0.96, 0.68);
        grp.add(cannon);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.56, 8), darkMetal);
        stack.rotation.x = -0.35;
        stack.position.set(s * 0.42, 1.15, -0.62);
        grp.add(stack);
      }
    } else if (typeId === 'boss_gh_buzzqueen') {
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 0.98;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);
      const royalBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.28, metalness: 0.58 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.7 });
      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), royalBlue);
      hoverRoot.add(thorax);
      const abd = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.18, 12), gold);
      abd.rotation.x = -Math.PI * 0.56;
      abd.position.set(0, -0.1, -0.68);
      hoverRoot.add(abd);
      const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.46, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2 }));
      stinger.rotation.x = -Math.PI * 0.56;
      stinger.position.set(0, -0.22, -1.24);
      hoverRoot.add(stinger);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), darkMetal);
      head.position.set(0, 0.16, 0.48);
      hoverRoot.add(head);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 5), gold);
      crown.position.set(0, 0.56, 0.42);
      hoverRoot.add(crown);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), eyeGlow);
        eye.position.set(s * 0.18, 0.2, 0.7);
        hoverRoot.add(eye);
        const wing = new THREE.Group();
        wing.position.set(s * 0.32, 0.42, -0.08);
        wing.name = s < 0 ? 'wingL' : 'wingR';
        const wMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.4, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
        const mainW = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.42), wMat);
        mainW.position.set(s * 0.58, 0.08, 0);
        wing.add(mainW);
        const subW = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.28), wMat);
        subW.position.set(s * 0.44, -0.14, -0.24);
        wing.add(subW);
        hoverRoot.add(wing);
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.56, 8), chrome);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(s * 0.48, -0.05, 0.36);
        pod.name = s < 0 ? 'limbL' : 'limbR';
        hoverRoot.add(pod);
      }
    } else if (typeId === 'boss_cp_crabtitan') {
      const cyan = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.28, metalness: 0.52 });
      const purple = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.32, metalness: 0.45 });
      const toxic = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.1 });
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.56, 16), purple);
      hull.position.y = 0.66;
      grp.add(hull);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), cyan);
      dome.position.set(0, 0.9, 0);
      grp.add(dome);
      for (const s of [-1, 1]) {
        const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.54, 10), darkMetal);
        mortar.rotation.x = -0.3;
        mortar.position.set(s * 0.42, 1.24, -0.18);
        grp.add(mortar);
        const glowRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 12), toxic);
        glowRim.rotation.x = Math.PI / 2 - 0.3;
        glowRim.position.set(s * 0.42, 1.48, -0.25);
        grp.add(glowRim);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.3 }));
        eye.position.set(s * 0.25, 0.96, 0.56);
        grp.add(eye);
        const clawPivot = new THREE.Group();
        clawPivot.position.set(s * 0.88, 0.72, 0.26);
        clawPivot.name = s < 0 ? 'limbL' : 'limbR';
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.68), chrome);
        arm.position.set(0, 0, 0.24);
        clawPivot.add(arm);
        const pincer = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8), cyan);
        pincer.scale.set(0.85, 0.75, 1.35);
        pincer.position.set(0, 0.08, 0.66);
        clawPivot.add(pincer);
        grp.add(clawPivot);
        for (const [li, lz] of [-0.36, 0.36].entries()) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.72, 8), darkMetal);
          leg.rotation.z = s * 0.48;
          leg.position.set(s * 0.82, 0.32, lz);
          if (li === 0) leg.name = s < 0 ? 'legL0' : 'legR0';
          grp.add(leg);
        }
      }
    } else if (typeId === 'boss_cp_eggbruiser') {
      const slate = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.6 });
      const neonPink = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.8 });
      const neonCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.1 });
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), slate);
      torso.scale.set(1.08, 1.25, 0.96);
      torso.position.y = 1.18;
      grp.add(torso);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.24), neonPink);
      visor.position.set(0, 1.48, 0.5);
      grp.add(visor);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 14), neonCyan);
      core.rotation.x = Math.PI / 2;
      core.position.set(0, 1.08, 0.58);
      grp.add(core);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), neonPink);
      beacon.position.set(0, 2.04, 0);
      grp.add(beacon);
      for (const s of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.52), neonPink);
        pauldron.position.set(s * 0.66, 1.46, 0);
        grp.add(pauldron);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.72, 10), darkMetal);
        leg.position.set(s * 0.3, 0.36, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.74, 10), chrome);
        arm.rotation.z = s * 0.28;
        arm.position.set(s * 0.72, 1.1, 0.12);
        arm.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(arm);
      }
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.38, 10), neonCyan);
      lance.rotation.x = Math.PI / 2;
      lance.position.set(0.76, 1.04, 0.72);
      lance.name = 'lancePart';
      grp.add(lance);
    } else if (typeId === 'boss_ss_galesentinel') {
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 1.06;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);
      const marble = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.24, metalness: 0.3 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.8 });
      const sapph = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.3 });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 1), marble);
      hoverRoot.add(core);
      const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), sapph);
      eye.position.set(0, 0.04, 0.48);
      hoverRoot.add(eye);
      const haloGrp = new THREE.Group();
      haloGrp.name = 'spinPart';
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.09, 10, 24), gold);
      haloGrp.add(ring);
      hoverRoot.add(haloGrp);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.36), gold);
        wing.position.set(s * 0.92, 0.22, -0.1);
        wing.rotation.z = s * 0.26;
        wing.name = s < 0 ? 'wingL' : 'wingR';
        hoverRoot.add(wing);
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 8), marble);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(s * 0.56, -0.26, 0.32);
        pod.name = s < 0 ? 'limbL' : 'limbR';
        hoverRoot.add(pod);
      }
    } else if (typeId === 'boss_ss_thunderbeetle') {
      const cobalt = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.28, metalness: 0.62 });
      const volt = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.25 });
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.74, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), cobalt);
      shell.scale.set(1.0, 0.96, 1.32);
      shell.position.set(0, 0.56, -0.05);
      grp.add(shell);
      const wheelGrp = new THREE.Group();
      wheelGrp.position.y = 0.36;
      wheelGrp.name = 'spinPart';
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), darkMetal);
        w.rotation.z = Math.PI / 2;
        w.position.x = s * 0.66;
        wheelGrp.add(w);
      }
      grp.add(wheelGrp);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.98, 8), volt);
      horn.rotation.x = 1.08;
      horn.position.set(0, 0.98, 0.95);
      horn.name = 'lancePart';
      grp.add(horn);
      for (const s of [-1, 1]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), volt);
        node.position.set(s * 0.36, 1.18, -0.2);
        grp.add(node);
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.66), chrome);
        claw.position.set(s * 0.64, 0.56, 0.66);
        claw.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(claw);
      }
    } else if (typeId === 'boss_ef_crusher') {
      const obsidian = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.72 });
      const lava = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.25 });
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 0.86), obsidian);
      chest.position.y = 1.26;
      grp.add(chest);
      const furnace = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), lava);
      furnace.position.set(0, 1.24, 0.44);
      grp.add(furnace);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.54), obsidian);
      head.position.set(0, 1.92, 0.04);
      grp.add(head);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.16), lava);
      visor.position.set(0, 1.94, 0.28);
      grp.add(visor);
      for (const s of [-1, 1]) {
        const vent = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 6), lava);
        vent.position.set(s * 0.58, 1.88, -0.14);
        grp.add(vent);
        const fistPivot = new THREE.Group();
        fistPivot.position.set(s * 0.82, 1.26, 0.08);
        fistPivot.name = s < 0 ? 'limbL' : 'limbR';
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.32), chrome);
        arm.position.set(0, -0.18, 0.14);
        fistPivot.add(arm);
        const fist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.52), obsidian);
        fist.position.set(0, -0.42, 0.38);
        fistPivot.add(fist);
        const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.12), lava);
        knuckle.position.set(0, -0.42, 0.64);
        fistPivot.add(knuckle);
        grp.add(fistPivot);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.78, 0.42), obsidian);
        leg.position.set(s * 0.36, 0.39, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
      }
    } else if (typeId === 'boss_ef_dreadwalker') {
      const iron = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.38, metalness: 0.7 });
      const magmaRed = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.32, metalness: 0.5 });
      const optic = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xef4444, emissiveIntensity: 1.5 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12), magmaRed);
      dome.scale.set(1.08, 0.78, 1.08);
      dome.position.y = 0.96;
      grp.add(dome);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), optic);
      eye.position.set(0, 1.0, 0.72);
      grp.add(eye);
      const dishGrp = new THREE.Group();
      dishGrp.position.y = 1.62;
      dishGrp.name = 'spinPart';
      const dish = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.24), chrome);
      dishGrp.add(dish);
      grp.add(dishGrp);
      for (const s of [-1, 1]) {
        const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.96, 10), iron);
        gun.rotation.x = Math.PI / 2;
        gun.position.set(s * 0.62, 1.12, 0.58);
        gun.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(gun);
        for (const [li, lz] of [-0.55, 0.55].entries()) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 1.08, 8), iron);
          leg.rotation.z = s * 0.52;
          leg.rotation.x = lz * 0.3;
          leg.position.set(s * 0.88, 0.44, lz);
          if (li === 0) leg.name = s < 0 ? 'legL0' : 'legR0';
          grp.add(leg);
        }
      }
    } else {
      // Spinner gyro drone
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 0.85;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), shellMat);
      hoverRoot.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.065, 8, 18), chrome);
      ring.rotation.x = Math.PI / 2;
      hoverRoot.add(ring);
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.16), eyeGlow);
      rotor.position.y = 0.48;
      rotor.name = 'spinPart';
      hoverRoot.add(rotor);
    }

    if (isElite) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.35, 5),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.2 })
      );
      crown.position.y = 1.68;
      grp.add(crown);
    }

    return grp;
  }

  function buildChestMesh(tier = 'gold') {
    const grp = new THREE.Group();
    const isGold = tier === 'gold';
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isGold ? 0xf59e0b : 0x38bdf8,
      roughness: 0.28,
      metalness: 0.65,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.22, metalness: 0.8 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.56, 0.74), bodyMat);
    base.position.y = 0.28;
    grp.add(base);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 1.05, 10, 1, false, 0, Math.PI), bodyMat);
    lid.rotation.z = Math.PI / 2;
    lid.position.y = 0.56;
    lid.name = 'chestLid';
    grp.add(lid);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.12), trimMat);
    clasp.position.set(0, 0.52, 0.39);
    grp.add(clasp);
    return grp;
  }

  function buildPickupMesh(kind) {
    const grp = new THREE.Group();
    if (kind === 'ring') {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        metalness: 0.82,
        roughness: 0.18,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.085, 10, 20), mat);
      ring.position.y = 0.48;
      grp.add(ring);
    } else if (kind === 'heart') {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), mat);
      orb.position.y = 0.5;
      grp.add(orb);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.11), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 }));
      crossH.position.set(0, 0.5, 0.24);
      grp.add(crossH);
    } else {
      // Frenzy or Power Potion flask
      const col = kind === 'potion_frenzy' ? 0x06b6d4 : 0xf97316;
      const glassMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.2,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), glassMat);
      bulb.position.y = 0.35;
      grp.add(bulb);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
      neck.position.y = 0.64;
      grp.add(neck);
    }
    return grp;
  }

  function buildEmeraldMesh(colorHex = '#22c55e') {
    const grp = new THREE.Group();
    const gemMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.95,
      roughness: 0.12,
      metalness: 0.35,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), gemMat);
    gem.scale.set(0.88, 1.32, 0.88);
    gem.position.y = 0.85;
    gem.name = 'gemCore';
    grp.add(gem);

    // Subtle vertical light beacon so young players can spot Chaos Emeralds across the wide arena!
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.42, 4.2, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beacon.position.y = 2.1;
    grp.add(beacon);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.72, 20),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    grp.add(halo);
    return grp;
  }

  function stripBakedGroundPlane(obj, targetHeight, stripPedestal = false) {
    const rawInner = obj.children[0];
    if (!rawInner) return obj;
    const boxTmp = new THREE.Box3();
    const szTmp = new THREE.Vector3();
    const fullBox = new THREE.Box3().setFromObject(rawInner);
    const baseY = fullBox.min.y;
    let strippedAny = false;
    rawInner.traverse((m) => {
      if (!m.isMesh) return;
      boxTmp.setFromObject(m);
      boxTmp.getSize(szTmp);
      const isHugeGround = szTmp.x > 3.5 && szTmp.z > 3.5 && szTmp.y < 0.8;
      const horizMax = Math.max(szTmp.x, szTmp.z);
      const isFlatPedestal =
        stripPedestal &&
        boxTmp.min.y <= baseY + targetHeight * 0.14 &&
        szTmp.y <= targetHeight * 0.22 &&
        horizMax >= targetHeight * 0.35 &&
        horizMax >= Math.max(0.01, szTmp.y) * 2.2;
      if (isHugeGround || isFlatPedestal) {
        m.visible = false;
        strippedAny = true;
      }
    });
    if (strippedAny) {
      const b = new THREE.Box3();
      const mb = new THREE.Box3();
      let hasVisible = false;
      rawInner.traverse((m) => {
        if (!m.isMesh || !m.visible) return;
        mb.setFromObject(m);
        if (!hasVisible) {
          b.copy(mb);
          hasVisible = true;
        } else {
          b.union(mb);
        }
      });
      if (hasVisible) {
        const sz = new THREE.Vector3();
        b.getSize(sz);
        const fixScale = targetHeight / Math.max(0.01, sz.y);
        rawInner.scale.multiplyScalar(fixScale);
        rawInner.updateMatrixWorld(true);
        const b2 = new THREE.Box3();
        let hv2 = false;
        rawInner.traverse((m) => {
          if (!m.isMesh || !m.visible) return;
          mb.setFromObject(m);
          if (!hv2) {
            b2.copy(mb);
            hv2 = true;
          } else {
            b2.union(mb);
          }
        });
        const c2 = new THREE.Vector3();
        b2.getCenter(c2);
        rawInner.position.x -= c2.x;
        rawInner.position.z -= c2.z;
        rawInner.position.y -= b2.min.y;
      }
    }
    return obj;
  }

  function buildCompanionPlaceholder(kind) {
    const grp = new THREE.Group();
    if (kind === 'chao') {
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.3 })
      );
      body.position.y = 0.8;
      grp.add(body);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      ball.position.y = 1.28;
      grp.add(ball);
    } else {
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.46, 0.72, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.45 })
      );
      body.position.y = 0.82;
      grp.add(body);
    }
    return grp;
  }

  root.SonicGauntletModels = {
    loadGlbAsset,
    cloneSceneNormalized,
    stripBakedGroundPlane,
    bindCharacterRig,
    animateCharacterRig,
    buildHeroPlaceholder,
    buildCompanionPlaceholder,
    buildBadnikMesh,
    buildChestMesh,
    buildPickupMesh,
    buildEmeraldMesh,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

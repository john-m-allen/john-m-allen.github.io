// Sonic Gauntlet — 3D GLB Hero Loader, Universal Bone Rig Animator & Composite Badnik Builders
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.SonicGauntletRules;

  if (!THREE || !Rules) return;

  const MODEL_CACHE_NAME = 'sonic-gauntlet-models-v2';
  const glbCache = new Map();
  const inFlight = new Map();
  let sharedLoader = null;

  function getGltfLoader() {
    if (sharedLoader || !GLTFLoader) return sharedLoader;
    const loader = new GLTFLoader();
    if (root.DRACOLoader) {
      try {
        const draco = new root.DRACOLoader();
        draco.setDecoderPath(new URL('./vendor/draco/', root.location.href).href);
        loader.setDRACOLoader(draco);
      } catch (err) {
        console.warn('DRACOLoader init skipped:', err);
      }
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
              } else {
                cache.delete(absUrl, { ignoreSearch: true }).catch(() => {});
              }
            } catch {
              // Evict corrupted cached binary so a fresh network copy can replace it
              cache.delete(absUrl, { ignoreSearch: true }).catch(() => {});
            }
          }
        }
        if (!gltf) {
          if (typeof root.navigator !== 'undefined' && root.navigator.onLine === false) {
            return null;
          }
          const resp = await fetch(absUrl);
          if (!resp || !resp.ok) return null;
          const buf = await resp.arrayBuffer();
          if (!buf || buf.byteLength < 512) return null;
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

  function cloneSceneNormalized(gltf, targetHeight, rotOffset = null) {
    const raw = SkeletonUtils && SkeletonUtils.clone ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
    const pivot = new THREE.Group();
    pivot.add(raw);

    if (rotOffset) {
      if (rotOffset.x) raw.rotation.x += rotOffset.x;
      if (rotOffset.y) raw.rotation.y += rotOffset.y;
      if (rotOffset.z) raw.rotation.z += rotOffset.z;
    }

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
      spine1: null,
      neck: null,
      head: null,
      leftShoulder: null,
      rightShoulder: null,
      leftUpperArm: null,
      rightUpperArm: null,
      leftForeArm: null,
      rightForeArm: null,
      leftHand: null,
      rightHand: null,
      leftThigh: null,
      rightThigh: null,
      leftCalf: null,
      rightCalf: null,
      leftFoot: null,
      rightFoot: null,
      leftArmDropZ: 0,
      rightArmDropZ: 0,
      leftElbowBend: 0,
      rightElbowBend: 0,
      tails: [],
      tailChainL: [],
      tailChainR: [],
      skirts: [],
      ponytails: [],
      wings: [],
      hammerPivot: null,
      eggPod: null,
      knuckleFistL: null,
      knuckleFistR: null,
      pistolL: null,
      pistolR: null,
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

    const isEmptyLeafElbowOrKnee = (b) => {
      const nm = (b.name || '').toLowerCase();
      return (/(elbow|knee)/.test(nm)) && (!b.children || b.children.length === 0);
    };

    const isJunkBone = (nm) =>
      /finger|thumb|index|middle|pinky|ring|toe|dummy|end|nub|ik|bend|sock|eye|brow|lip|mouth|teeth|lid|hair|needle|whisker|jaw|(\bear\b|ear_[lr]|_[lr]_ear|^ear)/i.test(
        nm.replace(/^(shadow_bip|bip001|snc_bip)[_\s]+/i, '')
      );

    // Explicit Knuckles mojibake suffix mapping (verified from knuckles_sonic_the_hedgehog.glb)
    if (heroOrBossId === 'knuckles') {
      const findBySuffix = (sfx) => bones.find((b) => (b.name || '').endsWith(sfx)) || null;
      rig.hips = findBySuffix('_40') || findBySuffix('_17');
      rig.spine = findBySuffix('_83');
      rig.spine1 = findBySuffix('_84') || findBySuffix('_45');
      rig.head = findBySuffix('_82');
      rig.leftShoulder = findBySuffix('_102');
      rig.rightShoulder = findBySuffix('_121');
      rig.leftUpperArm = findBySuffix('_101');
      rig.rightUpperArm = findBySuffix('_120');
      rig.leftForeArm = findBySuffix('_99');
      rig.rightForeArm = findBySuffix('_118');
      rig.leftHand = findBySuffix('_95');
      rig.rightHand = findBySuffix('_114');
      rig.leftThigh = findBySuffix('_26');
      rig.rightThigh = findBySuffix('_36');
      rig.leftCalf = findBySuffix('_23');
      rig.rightCalf = findBySuffix('_33');
      rig.leftFoot = findBySuffix('_20');
      rig.rightFoot = findBySuffix('_30');
      for (const sfx of ['_39', '_38', '_37']) {
        const tb = findBySuffix(sfx);
        if (tb) rig.tails.push(tb);
      }
    }

    for (const b of bones) {
      const rawNm = (b.name || '').toLowerCase();
      const nm = rawNm.replace(/^(shadow_bip|bip001|snc_bip)[_\s]+/i, '');
      if (isEmptyLeafElbowOrKnee(b)) continue;

      // Capture skirts/clothes & ponytails before junk filtering
      if (/skirt|clothes_/.test(nm)) {
        rig.skirts.push(b);
        continue;
      }
      if (/ponytail/.test(nm)) {
        rig.ponytails.push(b);
        continue;
      }
      if (isJunkBone(nm)) continue;

      const bPos = boneModelPos.get(b);
      const isLeftName = /(_l\b|_l_\d+|\.l\b|\bleft|\bl_|_l_|^l[\s_])/i.test(nm) || nm.includes('.l');
      const isRightName = /(_r\b|_r_\d+|\.r\b|\bright|\br_|_r_|^r[\s_])/i.test(nm) || nm.includes('.r');
      const isLeft = isLeftName || (!isRightName && bPos && bPos.x > 0.04 * height);
      const isRight = isRightName || (!isLeftName && bPos && bPos.x < -0.04 * height);

      if (!rig.hips && /pelvis|hips/.test(nm) && !/translation/.test(nm)) rig.hips = b;
      if (!rig.spine && (/^spine(_0\d+)?$|^spine_a/.test(nm) || (/spine/.test(nm) && !/spine1|spine_b|spine_c/.test(nm)))) rig.spine = b;
      if (!rig.spine1 && /spine1|spine_b|spine_c|torso 2/.test(nm)) rig.spine1 = b;
      if (!rig.neck && /neck/.test(nm)) rig.neck = b;
      if (!rig.head && /^.*head/.test(nm) && !/headband|headphone/.test(nm)) rig.head = b;

      if (/shoulder|clavicle/.test(nm)) {
        if (isLeft && !rig.leftShoulder) rig.leftShoulder = b;
        if (isRight && !rig.rightShoulder) rig.rightShoulder = b;
      }

      if (/upperarm|arm_a|\bleft arm\b|\bright arm\b/.test(nm) && !/forearm|elbow|hand|wrist|arm_b/.test(nm)) {
        if (isLeft && !rig.leftUpperArm) rig.leftUpperArm = b;
        if (isRight && !rig.rightUpperArm) rig.rightUpperArm = b;
      }
      if (/forearm|arm_b/.test(nm) || (/elbow/.test(nm) && b.children && b.children.length > 0)) {
        if (isLeft && !rig.leftForeArm) rig.leftForeArm = b;
        if (isRight && !rig.rightForeArm) rig.rightForeArm = b;
      }
      if (/(\bhand\b|hand_[lr]|_hand_|hand_\d+)/.test(nm) && !/handgun|handle|handband/.test(nm)) {
        if (isLeft && !rig.leftHand) rig.leftHand = b;
        if (isRight && !rig.rightHand) rig.rightHand = b;
      }
      if (/thigh|leg_a|\bleft leg\b|\bright leg\b/.test(nm) && !/knee|calf|foot|leg_b/.test(nm)) {
        if (isLeft && !rig.leftThigh) rig.leftThigh = b;
        if (isRight && !rig.rightThigh) rig.rightThigh = b;
      }
      if (/calf|leg_b/.test(nm) || (/knee/.test(nm) && b.children && b.children.length > 0)) {
        if (isLeft && !rig.leftCalf) rig.leftCalf = b;
        if (isRight && !rig.rightCalf) rig.rightCalf = b;
      }
      if (/foot/.test(nm) && !/toe/.test(nm)) {
        if (isLeft && !rig.leftFoot) rig.leftFoot = b;
        if (isRight && !rig.rightFoot) rig.rightFoot = b;
      }

      if (/tail/.test(nm) && !/ponytail/.test(nm)) {
        if (heroOrBossId === 'tails') {
          if (isLeftName) rig.tailChainL.push(b);
          else if (isRightName) rig.tailChainR.push(b);
          else rig.tails.push(b);
        } else {
          if (!rig.tails.includes(b)) rig.tails.push(b);
        }
      }
      if (/wing/.test(nm)) {
        rig.wings.push(b);
      }
    }

    // Sort Tails' twin tail chains cleanly 1->5
    const sortTailChain = (arr) => arr.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    sortTailChain(rig.tailChainL);
    sortTailChain(rig.tailChainR);
    rig.tails.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    // Geometric fallback for any remaining non-ASCII rigs (e.g. Rouge)
    const findChildBone = (parentBone) => {
      if (!parentBone || !parentBone.children) return null;
      for (const ch of parentBone.children) {
        if (bones.includes(ch) && !isJunkBone((ch.name || '').toLowerCase()) && !isEmptyLeafElbowOrKnee(ch)) return ch;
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

    // Measure exact arm angle from straight down so T-pose / A-pose arms drop cleanly to a natural relaxed stance
    // with ~16° clearance outside the hips/gloves (never squeezed together into the torso!).
    const measureArmDrop = (upperArm, foreArm) => {
      if (!upperArm) return { dropZ: 0, elbowBend: 0 };
      const target = foreArm || findChildBone(upperArm);
      if (!target) return { dropZ: 0, elbowBend: 0 };
      upperArm.getWorldPosition(_wp).applyMatrix4(rootInv);
      target.getWorldPosition(_cp).applyMatrix4(rootInv);
      const dir = _cp.sub(_wp);
      if (dir.lengthSq() < 1e-6) return { dropZ: 0, elbowBend: 0 };
      dir.normalize();
      const angleFromDown = Math.acos(Math.max(-1, Math.min(1, -dir.y)));
      const targetClearance = 0.28; // ~16 deg natural clearance
      if (Math.abs(dir.x) > 0.30 && angleFromDown > targetClearance + 0.10) {
        const sign = dir.x > 0 ? -1 : 1;
        return { dropZ: sign * (angleFromDown - targetClearance), elbowBend: -0.10 };
      }
      return { dropZ: 0, elbowBend: -0.06 };
    };

    const lDrop = measureArmDrop(rig.leftUpperArm, rig.leftForeArm);
    const rDrop = measureArmDrop(rig.rightUpperArm, rig.rightForeArm);
    rig.leftArmDropZ = lDrop.dropZ;
    rig.rightArmDropZ = rDrop.dropZ;
    rig.leftElbowBend = lDrop.elbowBend;
    rig.rightElbowBend = rDrop.elbowBend;

    // Auto-skin static GLB heroes that shipped with full skeletons but stripped JOINTS_0/WEIGHTS_0
    // (sonic-hd.glb and tails_sonic_the_hedgehog.glb) onto their REAL existing bones!
    let hasSkinned = false;
    rootObj.traverse((o) => {
      if (o.isSkinnedMesh) hasSkinned = true;
    });
    if (!hasSkinned && rig.hips && rig.leftUpperArm && rig.rightUpperArm && rig.leftThigh && rig.rightThigh) {
      autoSkinStaticHeroToRig(rootObj, rig, boneModelPos, height, rootInv);
    }

    // Attach Eggman's articulated Egg-Mobile hover pod, Knuckles spiky punch gloves, Amy's Piko Hammer, or Shadow's Dual Pistols!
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
    } else if (heroOrBossId === 'shadow') {
      const buildPistol = () => {
        const g = new THREE.Group();
        const dark = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3, metalness: 0.82 });
        const gunmetal = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.36, metalness: 0.72 });
        const red = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.95 });
        const slide = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.56), dark);
        slide.position.set(0, 0.11, 0.22);
        g.add(slide);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.46), gunmetal);
        frame.position.set(0, 0.03, 0.16);
        g.add(frame);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.034, 0.44), red);
        strip.position.set(0, 0.14, 0.24);
        g.add(strip);
        const muzzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.1, 8), gunmetal);
        muzzleTip.rotation.x = Math.PI / 2;
        muzzleTip.position.set(0, 0.10, 0.52);
        g.add(muzzleTip);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.24, 0.12), dark);
        grip.position.set(0, -0.06, -0.01);
        grip.rotation.x = 0.24;
        g.add(grip);
        const muzzle = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        muzzle.position.set(0, 0.10, 0.60);
        muzzle.name = 'muzzleFlash';
        muzzle.visible = false;
        g.add(muzzle);
        const muzzleCore = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.42, 6),
          new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 })
        );
        muzzleCore.rotation.x = Math.PI / 2;
        muzzleCore.position.set(0, 0.0, 0.22);
        muzzle.add(muzzleCore);
        return g;
      };

      const attachPistolToHand = (bone, sideSign) => {
        const pistol = buildPistol();
        if (!bone) {
          pistol.position.set(sideSign * 0.42, 0.88, 0.34);
          pistol.visible = true;
          rootObj.add(pistol);
          return pistol;
        }
        rootObj.updateMatrixWorld(true);
        const rootQ = new THREE.Quaternion();
        const rootS = new THREE.Vector3(1, 1, 1);
        rootObj.getWorldQuaternion(rootQ);
        rootObj.getWorldScale(rootS);

        const boneQ = new THREE.Quaternion();
        const boneS = new THREE.Vector3(1, 1, 1);
        bone.getWorldQuaternion(boneQ);
        bone.getWorldScale(boneS);

        // Anchor aligned to Shadow's model axes inside the hand bone so the gun stays locked inside his glove
        const anchor = new THREE.Group();
        anchor.name = sideSign > 0 ? 'shadowPistolAnchorL' : 'shadowPistolAnchorR';
        const invScale =
          (Math.abs(rootS.x) + Math.abs(rootS.y) + Math.abs(rootS.z)) /
          Math.max(1e-4, Math.abs(boneS.x) + Math.abs(boneS.y) + Math.abs(boneS.z));
        anchor.scale.setScalar(invScale * 0.82);
        const alignQ = boneQ.clone().invert().multiply(rootQ);
        anchor.quaternion.copy(alignQ);
        // Grip seated squarely in Shadow's palm facing forward (+Z)
        pistol.position.set(0, -0.08, 0.07);
        pistol.userData.basePos = pistol.position.clone();
        pistol.visible = true;
        anchor.add(pistol);
        bone.add(anchor);
        return pistol;
      };

      rig.pistolL = attachPistolToHand(rig.leftHand || rig.leftForeArm, 1);
      rig.pistolR = attachPistolToHand(rig.rightHand || rig.rightForeArm, -1);
      rig.pistolBaseQL = rig.pistolL.parent ? rig.pistolL.parent.quaternion.clone() : null;
      rig.pistolBaseQR = rig.pistolR.parent ? rig.pistolR.parent.quaternion.clone() : null;
    }

    return rig;
  }

  // Bind unskinned static meshes (Sonic HD, Tails) to their existing GLB skeleton bones via segment distance weights.
  function autoSkinStaticHeroToRig(rootObj, rig, boneModelPos, height, rootInv) {
    const getPos = (b) => (b ? boneModelPos.get(b) : null);
    const segs = [];
    const addSeg = (bone, childBone, zone, side, extraEnd = null) => {
      const a = getPos(bone);
      if (!bone || !a) return;
      let b = childBone ? getPos(childBone) : null;
      if (!b && extraEnd) b = a.clone().add(extraEnd);
      if (!b) b = a.clone();
      segs.push({ bone, a, b, zone, side });
    };

    addSeg(rig.hips, rig.spine, 'torso', 'C');
    addSeg(rig.spine, rig.spine1 || rig.head, 'torso', 'C');
    addSeg(rig.spine1, rig.head, 'torso', 'C');
    addSeg(rig.head, null, 'head', 'C', new THREE.Vector3(0, height * 0.24, 0));

    addSeg(rig.leftUpperArm, rig.leftForeArm, 'arm', 'L');
    addSeg(rig.leftForeArm, rig.leftHand, 'arm', 'L');
    addSeg(rig.leftHand, null, 'hand', 'L', new THREE.Vector3(height * 0.05, -height * 0.04, 0));

    addSeg(rig.rightUpperArm, rig.rightForeArm, 'arm', 'R');
    addSeg(rig.rightForeArm, rig.rightHand, 'arm', 'R');
    addSeg(rig.rightHand, null, 'hand', 'R', new THREE.Vector3(-height * 0.05, -height * 0.04, 0));

    addSeg(rig.leftThigh, rig.leftCalf, 'leg', 'L');
    addSeg(rig.leftCalf, rig.leftFoot, 'leg', 'L');
    addSeg(rig.leftFoot, null, 'foot', 'L', new THREE.Vector3(0, -height * 0.04, height * 0.14));

    addSeg(rig.rightThigh, rig.rightCalf, 'leg', 'R');
    addSeg(rig.rightCalf, rig.rightFoot, 'leg', 'R');
    addSeg(rig.rightFoot, null, 'foot', 'R', new THREE.Vector3(0, -height * 0.04, height * 0.14));

    const addChain = (chain, side) => {
      for (let i = 0; i < chain.length; i++) {
        addSeg(chain[i], chain[i + 1] || null, 'tail', side, i === chain.length - 1 ? new THREE.Vector3(0, 0, -height * 0.10) : null);
      }
    };
    addChain(rig.tailChainL, 'L');
    addChain(rig.tailChainR, 'R');
    if (rig.tailChainL.length === 0 && rig.tails.length > 0) {
      addChain(rig.tails.slice(0, 3), 'C');
    }

    if (segs.length < 6) return;
    const boneList = [];
    const boneIdxMap = new Map();
    for (const s of segs) {
      if (!boneIdxMap.has(s.bone)) {
        boneIdxMap.set(s.bone, boneList.length);
        boneList.push(s.bone);
      }
      s.boneIdx = boneIdxMap.get(s.bone);
    }

    const distToSegSq = (px, py, pz, a, b) => {
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
      const apx = px - a.x, apy = py - a.y, apz = pz - a.z;
      const abLenSq = abx * abx + aby * aby + abz * abz;
      const t = abLenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / abLenSq)) : 0;
      const cx = a.x + abx * t - px;
      const cy = a.y + aby * t - py;
      const cz = a.z + abz * t - pz;
      return cx * cx + cy * cy + cz * cz;
    };

    const headPos = getPos(rig.head) || new THREE.Vector3(0, height * 0.65, 0);
    const hipPos = getPos(rig.hips) || new THREE.Vector3(0, height * 0.38, 0);
    const shoulderY = Math.max(
      (getPos(rig.leftUpperArm) || hipPos).y,
      (getPos(rig.rightUpperArm) || hipPos).y
    );
    const headBaseY = (headPos.y + shoulderY) * 0.52;
    const hipCutY = hipPos.y + height * 0.035;
    const tailZThreshold = hipPos.z - height * 0.06;
    const torsoHalfX = Math.max(
      height * 0.055,
      Math.min(
        Math.abs((getPos(rig.leftUpperArm) || new THREE.Vector3(0.15 * height, 0, 0)).x),
        Math.abs((getPos(rig.rightUpperArm) || new THREE.Vector3(-0.15 * height, 0, 0)).x)
      ) * 0.78
    );

    const staticMeshes = [];
    rootObj.traverse((o) => {
      if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
        staticMeshes.push(o);
      }
    });

    rootObj.updateMatrixWorld(true);
    const headIdx = boneIdxMap.get(rig.head);
    const _v = new THREE.Vector3();
    const _toModel = new THREE.Matrix4();

    for (const mesh of staticMeshes) {
      const mName = (mesh.name || '').toLowerCase();
      const isEyeOrFace = /eye|lid|brow|mouth|teeth|nose/.test(mName);
      const isHandsCloth = /hand/.test(mName);
      const geo = mesh.geometry.clone();
      const posAttr = geo.attributes.position;
      const count = posAttr.count;
      const si = new Uint16Array(count * 4);
      const sw = new Float32Array(count * 4);

      _toModel.copy(rootInv).multiply(mesh.matrixWorld);

      for (let i = 0; i < count; i++) {
        if (isEyeOrFace && headIdx !== undefined) {
          si[i * 4] = headIdx;
          sw[i * 4] = 1.0;
          continue;
        }
        _v.fromBufferAttribute(posAttr, i).applyMatrix4(_toModel);
        const px = _v.x, py = _v.y, pz = _v.z;

        // Rigidly keep head, ears, muzzle, and quills together so faces never warp!
        if (!isHandsCloth && headIdx !== undefined && py >= headBaseY && pz >= tailZThreshold - height * 0.14) {
          si[i * 4] = headIdx;
          sw[i * 4] = 1.0;
          continue;
        }

        let b1 = 0, d1 = Infinity, b2 = 0, d2 = Infinity;
        for (const s of segs) {
          if (isHandsCloth && s.zone !== 'arm' && s.zone !== 'hand') continue;
          // Enforce clean left/right separation on limbs and twin tails
          if ((s.zone === 'arm' || s.zone === 'hand') && !isHandsCloth) {
            if (Math.abs(px) < torsoHalfX * 0.65 || py < hipCutY - height * 0.08 || py > headBaseY + height * 0.02) continue;
            if ((s.side === 'L' && px < 0) || (s.side === 'R' && px > 0)) continue;
          }
          if (s.zone === 'arm' || s.zone === 'hand') {
            if (isHandsCloth && ((s.side === 'L' && px < 0) || (s.side === 'R' && px > 0))) continue;
          }
          if (s.zone === 'leg' || s.zone === 'foot') {
            if (py > hipCutY + height * 0.04) continue;
            if ((s.side === 'L' && px < -height * 0.015) || (s.side === 'R' && px > height * 0.015)) continue;
          }
          if (s.zone === 'tail') {
            if (pz > tailZThreshold) continue;
            if (s.side === 'L' && px < -height * 0.03) continue;
            if (s.side === 'R' && px > height * 0.03) continue;
          }
          const dSq = distToSegSq(px, py, pz, s.a, s.b);
          if (dSq < d1) {
            if (s.boneIdx !== b1) { d2 = d1; b2 = b1; }
            d1 = dSq; b1 = s.boneIdx;
          } else if (dSq < d2 && s.boneIdx !== b1) {
            d2 = dSq; b2 = s.boneIdx;
          }
        }

        if (d1 === Infinity) {
          si[i * 4] = boneIdxMap.get(rig.hips) || 0;
          sw[i * 4] = 1.0;
        } else if (d2 === Infinity || Math.sqrt(d2) > Math.sqrt(d1) * 2.2 + 0.08 * height) {
          si[i * 4] = b1;
          sw[i * 4] = 1.0;
        } else {
          const w1Raw = 1.0 / Math.pow(Math.sqrt(d1) + 0.025 * height, 3.2);
          const w2Raw = 1.0 / Math.pow(Math.sqrt(d2) + 0.025 * height, 3.2);
          const sum = w1Raw + w2Raw;
          si[i * 4] = b1;
          si[i * 4 + 1] = b2;
          sw[i * 4] = w1Raw / sum;
          sw[i * 4 + 1] = w2Raw / sum;
        }
      }

      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));

      const skMesh = new THREE.SkinnedMesh(geo, mesh.material);
      skMesh.name = mesh.name;
      skMesh.position.copy(mesh.position);
      skMesh.quaternion.copy(mesh.quaternion);
      skMesh.scale.copy(mesh.scale);
      skMesh.castShadow = mesh.castShadow;
      skMesh.receiveShadow = mesh.receiveShadow;
      skMesh.frustumCulled = false;

      const parent = mesh.parent;
      if (parent) {
        parent.add(skMesh);
        parent.remove(mesh);
        rootObj.updateMatrixWorld(true);
        const boneInverses = boneList.map((b) => {
          b.updateMatrixWorld(true);
          return b.matrixWorld.clone().invert();
        });
        const skeleton = new THREE.Skeleton(boneList, boneInverses);
        skMesh.bind(skeleton, skMesh.matrixWorld.clone());
      }
    }
  }

  const _qTmp = new THREE.Quaternion();
  const _qAcc = new THREE.Quaternion();

  // Order: base * Rx * Ry * Rz
  // Applying Rz FIRST drops T-pose arms down to the sides; THEN Ry twists; THEN Rx swings cleanly forward/back!
  function applyModelRot(rig, bone, rxModel, ryModel, rzModel) {
    if (!bone) return;
    const base = rig.restQuats.get(bone);
    const axes = rig.modelAxes.get(bone);
    if (!base || !axes) return;
    _qAcc.copy(base);
    if (Math.abs(rxModel) > 1e-4) {
      _qTmp.setFromAxisAngle(axes.x, rxModel);
      _qAcc.multiply(_qTmp);
    }
    if (Math.abs(ryModel) > 1e-4) {
      _qTmp.setFromAxisAngle(axes.y, ryModel);
      _qAcc.multiply(_qTmp);
    }
    if (Math.abs(rzModel) > 1e-4) {
      _qTmp.setFromAxisAngle(axes.z, rzModel);
      _qAcc.multiply(_qTmp);
    }
    bone.quaternion.copy(_qAcc);
  }

  // High-fidelity independent full-limb Idle, Run, 6 Martial-Arts Attacks & 8 Unique Ultimate Poses
  function animateCharacterRig(rig, opts) {
    if (!rig || !rig.rootObj) return;
    const {
      time = 0,
      walkDist = 0,
      isMoving = false,
      attackAnimTimer = 0,
      attackHitCount = 0,
      attackStyle = 'melee_spin',
      isFlying = false,
      isBoss = false,
      ultimate = null,
      deathProgress = 0,
    } = opts || {};

    // Special upright hovering spinner animation for Spina Blade (Spinner.glb)
    if (rig.heroId === 'boss_gh_spina') {
      const atkP = Math.max(0, Math.min(1, attackAnimTimer / 0.30));
      rig.rootObj.position.y = 0.28 + Math.sin(time * 5.2) * 0.14;
      rig.rootObj.rotation.y += 0.14 + atkP * 0.28;
      return;
    }

    // Restore rest poses cleanly on ALL tracked bones
    const tracked = [
      rig.hips,
      rig.spine,
      rig.spine1,
      rig.neck,
      rig.head,
      rig.leftShoulder,
      rig.rightShoulder,
      rig.leftUpperArm,
      rig.rightUpperArm,
      rig.leftForeArm,
      rig.rightForeArm,
      rig.leftHand,
      rig.rightHand,
      rig.leftThigh,
      rig.rightThigh,
      rig.leftCalf,
      rig.rightCalf,
      rig.leftFoot,
      rig.rightFoot,
      ...rig.tails,
      ...rig.tailChainL,
      ...rig.tailChainR,
      ...rig.skirts,
      ...rig.ponytails,
    ];
    for (const b of tracked) {
      if (b && rig.restQuats.has(b)) {
        b.quaternion.copy(rig.restQuats.get(b));
      }
    }

    if (rig.pistolL && rig.pistolR) {
      // Shadow ALWAYS holds his dual pistols attached to his hands!
      rig.pistolL.visible = true;
      rig.pistolR.visible = true;
      if (rig.pistolL.userData.basePos) rig.pistolL.position.copy(rig.pistolL.userData.basePos);
      if (rig.pistolR.userData.basePos) rig.pistolR.position.copy(rig.pistolR.userData.basePos);
      rig.pistolL.rotation.set(0, 0, 0);
      rig.pistolR.rotation.set(0, 0, 0);
      const ml = rig.pistolL.getObjectByName('muzzleFlash');
      const mr = rig.pistolR.getObjectByName('muzzleFlash');
      if (ml) ml.visible = false;
      if (mr) mr.visible = false;
    }

    const ultActive = Boolean(ultimate && ultimate.timer > 0);
    const dying = deathProgress > 0;
    const stridePhase = walkDist * 2.85;
    const strideSin = isMoving ? Math.sin(stridePhase) : 0;
    const strideCos = isMoving ? Math.cos(stridePhase) : 0;
    const breath = Math.sin(time * 2.4);
    const idleBob = breath * 0.018;
    const walkBob = isMoving ? Math.abs(Math.sin(stridePhase)) * 0.095 : 0;

    // Attack progress 1 -> 0 over ~0.30s; smooth snappy strike curve
    const atkProg = !ultActive && !dying ? Math.max(0, Math.min(1, attackAnimTimer / 0.30)) : 0;
    const strikeCurve = atkProg > 0 ? Math.sin(atkProg * Math.PI) : 0;
    const snapCurve = atkProg > 0 ? Math.sin(Math.min(1, (1 - atkProg) * 1.45) * Math.PI) : 0;
    const windupCurve = atkProg > 0.65 ? (atkProg - 0.65) / 0.35 : 0;
    const maMove = isBoss ? 0 : Math.abs(Math.floor(attackHitCount)) % 6;

    let modelY = (isFlying ? 0.16 + Math.sin(time * 3.8) * 0.07 : idleBob) + walkBob;
    let modelLungeZ = 0;
    let modelTwistY = isMoving ? strideSin * 0.08 : Math.sin(time * 1.1) * 0.025;
    let modelLeanX = isMoving ? 0.10 : 0;
    let modelRollZ = isMoving ? strideCos * 0.032 : Math.sin(time * 1.3) * 0.012;

    // Natural upright human-like IDLE & WALK posture (no excessive hunch, no hyper-bent knees!)
    let hipsTwistY = isMoving ? -strideSin * 0.12 : Math.sin(time * 1.1) * 0.025;
    let hipsRollZ = isMoving ? strideCos * 0.045 : Math.sin(time * 1.3) * 0.022;
    let spineX = isMoving ? 0.06 : breath * 0.022;
    let spineY = isMoving ? strideSin * 0.16 : -Math.sin(time * 1.1) * 0.025;
    let spine1X = isMoving ? 0.03 : -breath * 0.016;
    let spine1Y = isMoving ? strideSin * 0.10 : 0;
    let neckX = isMoving ? -0.05 : -breath * 0.01;
    let headX = isMoving ? -0.06 + Math.abs(strideCos) * 0.03 : Math.sin(time * 1.6) * 0.03;
    let headY = isMoving ? -strideSin * 0.06 : Math.sin(time * 0.9) * 0.11;
    let headZ = isMoving ? -strideCos * 0.025 : Math.sin(time * 1.1) * 0.022;

    let lShoulderY = isMoving ? -strideSin * 0.08 : 0;
    let rShoulderY = isMoving ? strideSin * 0.08 : 0;
    let lShoulderZ = isMoving ? 0 : 0.02 * breath;
    let rShoulderZ = isMoving ? 0 : -0.02 * breath;

    // Correctly signed alternating legs: negative Rx swings thigh FORWARD (+Z); positive Rx bends calf BACKWARD (-Z)!
    let lThighX = isMoving ? -strideSin * 0.62 : -0.03 + Math.sin(time * 1.3) * 0.018;
    let rThighX = isMoving ? strideSin * 0.62 : 0.03 - Math.sin(time * 1.3) * 0.018;
    let lThighZ = isMoving ? 0.02 : 0.02;
    let rThighZ = isMoving ? -0.02 : -0.02;
    // Knee bends gently on lead leg (~0.18-0.30) and more during rear push-off/recovery (~0.45-0.78)
    let lCalfX = isMoving
      ? Math.max(0.08, 0.22 + Math.max(0, -strideSin) * 0.56 + Math.max(0, strideCos) * 0.16)
      : 0.08;
    let rCalfX = isMoving
      ? Math.max(0.08, 0.22 + Math.max(0, strideSin) * 0.56 + Math.max(0, -strideCos) * 0.16)
      : 0.08;
    let lFootX = isMoving ? strideSin * 0.22 : -0.02;
    let rFootX = isMoving ? -strideSin * 0.22 : -0.02;

    // Opposite arm swing matches real human walking/running (left arm back when left leg forward!)
    let lArmX = isMoving ? strideSin * 0.62 : Math.sin(time * 2.2) * 0.045;
    let rArmX = isMoving ? -strideSin * 0.62 : -Math.sin(time * 2.2) * 0.045;
    let lArmZ = rig.leftArmDropZ;
    let rArmZ = rig.rightArmDropZ;
    let lForeX = isMoving
      ? rig.leftElbowBend - (0.38 + Math.max(0, -strideSin) * 0.30)
      : rig.leftElbowBend - (0.08 + Math.max(0, breath) * 0.04);
    let rForeX = isMoving
      ? rig.rightElbowBend - (0.38 + Math.max(0, strideSin) * 0.30)
      : rig.rightElbowBend - (0.08 + Math.max(0, -breath) * 0.04);
    let lHandX = isMoving ? -0.10 * strideSin : 0.02;
    let rHandX = isMoving ? 0.10 * strideSin : 0.02;

    // Tails-specific charming light hover-jog lean & relaxed elbow opening (tails.glb has bent rest elbows!)
    if (rig.heroId === 'tails' && !ultActive && !dying) {
      if (isMoving) {
        modelLeanX = 0.14;
        modelY += 0.05 + Math.sin(time * 9) * 0.03;
        lArmX = strideSin * 0.45 + 0.18;
        rArmX = -strideSin * 0.45 + 0.18;
        lForeX = 0.35 + Math.max(0, -strideSin) * 0.18;
        rForeX = 0.35 + Math.max(0, strideSin) * 0.18;
      } else {
        lArmX = 0.22 + Math.sin(time * 2.2) * 0.04;
        rArmX = 0.22 - Math.sin(time * 2.2) * 0.04;
        lForeX = 0.45;
        rForeX = 0.45;
      }
    }
    if (rig.heroId === 'silver' && !ultActive && !dying && !isMoving) {
      lForeX = 0.22;
      rForeX = 0.22;
    }
    // Shadow cool ready-stance: arms naturally dropped at sides holding dual pistols pointed forward!
    if (rig.heroId === 'shadow' && !ultActive && !dying) {
      if (isMoving) {
        lArmX = -0.36 + strideSin * 0.24;
        rArmX = -0.36 - strideSin * 0.24;
        lArmZ = rig.leftArmDropZ * 0.90;
        rArmZ = rig.rightArmDropZ * 0.90;
        lForeX = -0.82;
        rForeX = -0.82;
      } else {
        lArmX = -0.28 + breath * 0.035;
        rArmX = -0.28 - breath * 0.035;
        lArmZ = rig.leftArmDropZ * 0.92;
        rArmZ = rig.rightArmDropZ * 0.92;
        lForeX = -1.12;
        rForeX = -1.12;
      }
    }

    // 6 Distinct Martial Arts Attacks (keep other 7 heroes intact; upgrade Sonic's own dynamic combo!)
    if (atkProg > 0) {
      if (rig.heroId === 'sonic') {
        if (maMove === 0) {
          // Sonic 0: Blazing Speed Jab
          modelLungeZ = snapCurve * 0.68;
          modelTwistY = -0.52 * snapCurve;
          modelLeanX = 0.24 * snapCurve;
          modelY += 0.08 * snapCurve;
          spineY = -0.42 * snapCurve;
          lArmX = -1.72 * snapCurve;
          lArmZ = rig.leftArmDropZ * 0.08;
          lForeX = -0.12;
          rArmX = 0.55 * snapCurve;
          rForeX = -1.15 * snapCurve;
          lThighX = -0.52 * snapCurve;
          rThighX = 0.65 * snapCurve;
          lCalfX = 0.20;
          rCalfX = 0.45 * snapCurve;
        } else if (maMove === 1) {
          // Sonic 1: Spring Uppercut
          modelLungeZ = strikeCurve * 0.48;
          modelTwistY = 0.55 * strikeCurve;
          modelLeanX = -0.16 * strikeCurve + windupCurve * 0.28;
          modelY += strikeCurve * 0.48;
          rArmX = -2.35 * strikeCurve + 0.5 * windupCurve;
          rArmZ = rig.rightArmDropZ * 0.08;
          rForeX = -0.95 * strikeCurve;
          lArmX = 0.62 * strikeCurve;
          rThighX = -0.82 * strikeCurve;
          rCalfX = 0.95 * strikeCurve;
          lThighX = 0.42 * strikeCurve;
        } else if (maMove === 2) {
          // Sonic 2: Axe Kick Slam
          modelLungeZ = strikeCurve * 0.60;
          modelLeanX = -0.25 * windupCurve + 0.36 * strikeCurve;
          modelY += 0.34 * strikeCurve;
          rThighX = -2.15 * windupCurve - 1.05 * strikeCurve;
          rCalfX = 0.14;
          lThighX = 0.35 * strikeCurve;
          lArmX = -0.95 * strikeCurve;
          rArmX = 0.72 * strikeCurve;
        } else if (maMove === 3) {
          // Sonic 3: Cyclone Elbow Dash
          modelLungeZ = strikeCurve * 0.64;
          modelTwistY = 0.92 * strikeCurve;
          modelLeanX = 0.28 * strikeCurve;
          spineY = 0.52 * strikeCurve;
          rArmX = -1.42 * strikeCurve;
          rArmZ = rig.rightArmDropZ * 0.06 + 0.55 * strikeCurve;
          rForeX = -1.55 * strikeCurve;
          lArmX = 0.68 * strikeCurve;
          lThighX = 0.48 * strikeCurve;
          rThighX = -0.58 * strikeCurve;
        } else if (maMove === 4) {
          // Sonic 4: High Flying Roundhouse Kick
          modelLungeZ = strikeCurve * 0.58;
          modelTwistY = 0.98 * strikeCurve;
          modelLeanX = -0.30 * strikeCurve;
          modelRollZ = 0.36 * strikeCurve;
          modelY += 0.38 * strikeCurve;
          rThighX = -1.78 * strikeCurve;
          rThighZ = -0.45 * strikeCurve;
          rCalfX = 0.10;
          lThighX = 0.28 * strikeCurve;
          lCalfX = 0.58 * strikeCurve;
          lArmX = -1.05 * strikeCurve;
          rArmX = 0.62 * strikeCurve;
        } else {
          // Sonic 5: Signature Homing Spin Kick (360° tucked flip-kick!)
          modelLungeZ = strikeCurve * 0.72;
          modelTwistY = (1 - atkProg) * Math.PI * 2;
          modelLeanX = 0.48 * strikeCurve;
          modelY += 0.42 * strikeCurve;
          lThighX = -1.45 * strikeCurve;
          lCalfX = 0.35 * strikeCurve;
          rThighX = -0.95 * strikeCurve;
          rCalfX = 1.15 * strikeCurve;
          lArmX = 0.55 * strikeCurve;
          rArmX = 0.55 * strikeCurve;
          lForeX = -1.1;
          rForeX = -1.1;
        }
      } else if (rig.heroId === 'shadow') {
        // Shadow Dual Pistol Auto-Attack: arms dropped naturally, elbows straight forward, alternating recoil shots!
        const shootLeft = Math.abs(Math.floor(attackHitCount)) % 2 === 0;
        const recoilKick = Math.pow(atkProg, 1.45);
        modelLungeZ = -0.14 * recoilKick;
        modelLeanX = 0.06;
        modelTwistY = shootLeft ? -0.16 * recoilKick : 0.16 * recoilKick;
        spineY = shootLeft ? -0.18 * recoilKick : 0.18 * recoilKick;
        lArmZ = rig.leftArmDropZ * 0.90;
        rArmZ = rig.rightArmDropZ * 0.90;
        lArmX = -1.42 - (shootLeft ? 0.28 * recoilKick : 0);
        rArmX = -1.42 - (!shootLeft ? 0.28 * recoilKick : 0);
        lForeX = -0.14 - (shootLeft ? 0.22 * recoilKick : 0);
        rForeX = -0.14 - (!shootLeft ? 0.22 * recoilKick : 0);
        lHandX = shootLeft ? -0.18 * recoilKick : 0;
        rHandX = !shootLeft ? -0.18 * recoilKick : 0;
        if (rig.pistolL && rig.pistolR) {
          const activeP = shootLeft ? rig.pistolL : rig.pistolR;
          const activeBase = activeP.userData.basePos;
          if (activeBase) {
            activeP.position.set(activeBase.x, activeBase.y + recoilKick * 0.03, activeBase.z - recoilKick * 0.09);
          }
          const ml = rig.pistolL.getObjectByName('muzzleFlash');
          const mr = rig.pistolR.getObjectByName('muzzleFlash');
          if (ml) ml.visible = shootLeft && atkProg > 0.56;
          if (mr) mr.visible = !shootLeft && atkProg > 0.56;
        }
      } else if (isBoss) {
        modelLungeZ = strikeCurve * 0.38 - windupCurve * 0.16;
        modelLeanX = 0.28 * strikeCurve;
        modelTwistY = strikeCurve * 0.34;
        modelY += 0.12 * strikeCurve;
        rArmX = -1.75 * strikeCurve + 0.32;
        lArmX = -1.35 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.35;
        lArmZ = rig.leftArmDropZ * 0.35;
      } else if (maMove === 0) {
        // 0: Crisp Jab (left straight punch, right guard, hip torque, head eyes target)
        modelLungeZ = snapCurve * 0.56 - windupCurve * 0.14;
        modelTwistY = -0.48 * snapCurve;
        modelLeanX = 0.28 * snapCurve;
        modelY += 0.06 * snapCurve;
        hipsTwistY = 0.35 * snapCurve;
        spineY = -0.52 * snapCurve;
        lShoulderY = 0.42 * snapCurve;
        lArmX = -1.78 * snapCurve;
        lArmZ = rig.leftArmDropZ * 0.12;
        lForeX = rig.leftElbowBend * 0.12;
        rArmX = -0.88 * snapCurve;
        rForeX = rig.rightElbowBend - 1.35 * snapCurve;
        lThighX = -0.48 * snapCurve;
        rThighX = 0.52 * snapCurve;
        lCalfX = 0.22 * snapCurve;
        rCalfX = 0.28 * snapCurve;
        headY = 0.32 * snapCurve;
      } else if (maMove === 1) {
        // 1: Rising Uppercut
        modelLungeZ = strikeCurve * 0.48;
        modelTwistY = 0.58 * strikeCurve;
        modelLeanX = -0.18 * strikeCurve + windupCurve * 0.32;
        modelY += strikeCurve * 0.34 - windupCurve * 0.12;
        rShoulderY = -0.45 * strikeCurve;
        rArmX = -2.35 * strikeCurve + 0.65 * windupCurve;
        rArmZ = rig.rightArmDropZ * 0.10;
        rForeX = rig.rightElbowBend - 1.25 * strikeCurve;
        lArmX = 0.48 * strikeCurve;
        lForeX = rig.leftElbowBend - 1.1;
        rThighX = -0.35 * strikeCurve;
        lThighX = 0.52 * strikeCurve;
        headX = -0.25 * strikeCurve;
      } else if (maMove === 2) {
        // 2: Overhead Karate Chop
        modelLungeZ = strikeCurve * 0.44;
        modelTwistY = -0.42 * strikeCurve;
        modelLeanX = 0.42 * strikeCurve - windupCurve * 0.26;
        modelY += 0.12 * windupCurve;
        rArmX = -2.65 * windupCurve - 1.05 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.25 + 0.48 * strikeCurve;
        rForeX = rig.rightElbowBend * 0.18;
        lArmX = 0.42 * strikeCurve;
        lForeX = rig.leftElbowBend - 0.85;
      } else if (maMove === 3) {
        // 3: Elbow Strike
        modelLungeZ = strikeCurve * 0.52;
        modelTwistY = 0.85 * strikeCurve;
        modelLeanX = 0.24 * strikeCurve;
        modelRollZ = -0.16 * strikeCurve;
        spineY = 0.65 * strikeCurve;
        rArmX = -1.48 * strikeCurve;
        rArmZ = rig.rightArmDropZ * 0.08 + 0.72 * strikeCurve;
        rForeX = rig.rightElbowBend - 1.65 * strikeCurve;
        lArmX = 0.55 * strikeCurve;
        lForeX = rig.leftElbowBend - 0.9;
      } else if (maMove === 4) {
        // 4: High Roundhouse Kick
        modelLungeZ = strikeCurve * 0.42;
        modelTwistY = 0.95 * strikeCurve;
        modelLeanX = -0.32 * strikeCurve;
        modelRollZ = 0.34 * strikeCurve;
        modelY += 0.22 * strikeCurve;
        rThighX = -1.68 * strikeCurve;
        rThighZ = -0.58 * strikeCurve;
        rCalfX = 0.12;
        rFootX = -0.4 * strikeCurve;
        lThighX = 0.25 * strikeCurve;
        lCalfX = 0.24 * strikeCurve;
        rArmX = -0.75 * strikeCurve;
        lArmX = -1.05 * strikeCurve;
        rForeX = rig.rightElbowBend - 1.2;
        lForeX = rig.leftElbowBend - 1.2;
      } else {
        // 5: Spinning Back Kick
        lThighX = -1.78 * strikeCurve;
        lThighZ = 0.28 * strikeCurve;
        lCalfX = 0.18 * windupCurve;
        lFootX = 0.45 * strikeCurve;
        rThighX = 0.32 * strikeCurve;
        rCalfX = 0.22 * strikeCurve;
        rArmX = 0.65 * strikeCurve;
        lArmX = -0.85 * strikeCurve;
        rForeX = rig.rightElbowBend - 0.95;
        lForeX = rig.leftElbowBend - 1.1;
        modelLungeZ = strikeCurve * 0.58;
        modelTwistY = (1 - atkProg) * Math.PI * 2;
        modelLeanX = -0.22 * strikeCurve;
        modelRollZ = -0.22 * strikeCurve;
        modelY += 0.24 * strikeCurve;
      }
      if (attackStyle === 'psychic_wave' || attackStyle === 'light_orb') {
        modelY += 0.14 * strikeCurve;
      }
    }

    // 8 Unique Signature Ultimate Poses!
    if (ultActive) {
      const ue = ultimate.elapsed || 0;
      if (rig.heroId === 'sonic') {
        // Curled tight spin ball whirling rapidly!
        modelY = 0.58 + Math.sin(ue * 18) * 0.12;
        modelLeanX = ue * 26.0;
        modelTwistY = 0;
        modelRollZ = 0.15 * Math.sin(ue * 14);
        lThighX = -1.45;
        rThighX = -1.45;
        lCalfX = 1.65;
        rCalfX = 1.65;
        lArmX = -1.2;
        rArmX = -1.2;
        lForeX = rig.leftElbowBend - 1.3;
        rForeX = rig.rightElbowBend - 1.3;
        spineX = 0.65;
        headX = 0.55;
      } else if (rig.heroId === 'shadow') {
        // Dual Pistols rapid alternating recoil stance!
        const recoilL = Math.max(0, Math.sin(ue * 28));
        const recoilR = Math.max(0, -Math.sin(ue * 28));
        modelLeanX = 0.08;
        modelTwistY = Math.sin(ue * 14) * 0.14;
        lArmZ = rig.leftArmDropZ * 0.90;
        rArmZ = rig.rightArmDropZ * 0.90;
        lArmX = -1.48 - recoilL * 0.24;
        rArmX = -1.48 - recoilR * 0.24;
        lForeX = -0.10 - recoilL * 0.20;
        rForeX = -0.10 - recoilR * 0.20;
        lThighX = -0.32;
        rThighX = 0.34;
        lCalfX = 0.22;
        rCalfX = 0.18;
        if (rig.pistolL && rig.pistolR) {
          rig.pistolL.visible = true;
          rig.pistolR.visible = true;
          const bl = rig.pistolL.userData.basePos;
          const br = rig.pistolR.userData.basePos;
          if (bl) rig.pistolL.position.set(bl.x, bl.y + recoilL * 0.04, bl.z - recoilL * 0.10);
          if (br) rig.pistolR.position.set(br.x, br.y + recoilR * 0.04, br.z - recoilR * 0.10);
          const ml = rig.pistolL.getObjectByName('muzzleFlash');
          const mr = rig.pistolR.getObjectByName('muzzleFlash');
          if (ml) ml.visible = recoilL > 0.66;
          if (mr) mr.visible = recoilR > 0.66;
        }
      } else if (rig.heroId === 'knuckles') {
        // Huge dramatic windup -> EXPLOSIVE mega-punch lunge!
        const fired = Boolean(ultimate.punchFired);
        if (!fired) {
          const charge = Math.min(1, ue / 1.55);
          modelTwistY = -0.95 * charge;
          modelLeanX = -0.22 * charge;
          modelY = Math.abs(Math.sin(ue * 18)) * 0.04;
          rArmX = 0.65 * charge;
          rArmZ = rig.rightArmDropZ * 0.2 - 0.35 * charge;
          rForeX = rig.rightElbowBend - 1.2 * charge;
          lArmX = -1.25 * charge;
          lForeX = rig.leftElbowBend - 0.85 * charge;
          lThighX = -0.45 * charge;
          rThighX = 0.55 * charge;
        } else {
          const slamT = Math.max(0, Math.min(1, (ue - 1.55) * 2.2));
          modelLungeZ = 0.95 * Math.sin(Math.min(1, slamT) * Math.PI * 0.5);
          modelTwistY = 0.75;
          modelLeanX = 0.42;
          rArmX = -1.78;
          rArmZ = rig.rightArmDropZ * 0.05;
          rForeX = 0;
          lArmX = 0.65;
        }
      } else if (rig.heroId === 'tails') {
        // Calling in the Tornado biplane!
        modelY = 0.35 + Math.sin(ue * 6) * 0.14;
        modelLeanX = -0.08;
        rArmX = -2.25 + Math.sin(ue * 8) * 0.15;
        rArmZ = rig.rightArmDropZ * 0.15;
        rForeX = -0.18;
        lArmX = -0.85;
        lForeX = rig.leftElbowBend - 0.9;
      } else if (rig.heroId === 'amy') {
        // 360° Hammer Spin vortex!
        modelTwistY = ue * 22.0;
        modelLeanX = 0.14;
        modelY = 0.14 + Math.sin(ue * 16) * 0.06;
        lArmX = -1.35;
        rArmX = -1.35;
        lArmZ = rig.leftArmDropZ * 0.1;
        rArmZ = rig.rightArmDropZ * 0.1;
        lForeX = -0.2;
        rForeX = -0.2;
      } else if (rig.heroId === 'silver') {
        // Levitating telekinetic storm stance!
        modelY = 0.58 + Math.sin(ue * 5) * 0.18;
        modelLeanX = -0.14;
        lArmX = -1.65 + Math.sin(ue * 10) * 0.2;
        rArmX = -1.65 + Math.cos(ue * 10) * 0.2;
        lArmZ = rig.leftArmDropZ * 0.25 + 0.35;
        rArmZ = rig.rightArmDropZ * 0.25 - 0.35;
        lForeX = -0.35;
        rForeX = -0.35;
        lThighX = 0.22;
        rThighX = -0.18;
        lCalfX = 0.45;
        rCalfX = 0.65;
      } else if (rig.heroId === 'mighty') {
        // Repeated seismic shellquake leaps!
        const hop = Math.abs(Math.sin(ue * 4.2));
        modelY = hop * 0.95;
        modelLeanX = hop > 0.5 ? -0.12 : 0.35;
        lArmX = hop > 0.5 ? -2.2 : -0.95;
        rArmX = hop > 0.5 ? -2.2 : -0.95;
        lThighX = hop > 0.5 ? -0.75 : -0.25;
        rThighX = hop > 0.5 ? -0.75 : 0.25;
        lCalfX = hop > 0.5 ? 1.1 : 0.4;
        rCalfX = hop > 0.5 ? 1.1 : 0.4;
      } else if (rig.heroId === 'tikal') {
        // Floating emerald spirit sanctuary!
        modelY = 0.62 + Math.sin(ue * 4.5) * 0.16;
        lArmX = -2.1 + Math.sin(ue * 4) * 0.16;
        rArmX = -2.1 + Math.sin(ue * 4) * 0.16;
        lArmZ = rig.leftArmDropZ * 0.3 + 0.35;
        rArmZ = rig.rightArmDropZ * 0.3 - 0.35;
        lForeX = -0.25;
        rForeX = -0.25;
        lThighX = 0.15;
        rThighX = -0.22;
        lCalfX = 0.55;
        rCalfX = 0.35;
      }
    }

    // 2-Second Dramatic Knockout / Death Animation for ALL 8 Playable Heroes!
    if (dying) {
      const p = Math.max(0, Math.min(1, deathProgress));
      if (p < 0.24) {
        // Phase 1: Recoil jolt — throw arms up, arch back, slight hop!
        const t1 = p / 0.24;
        const s1 = Math.sin(t1 * Math.PI * 0.5);
        modelY = Math.sin(t1 * Math.PI) * 0.42;
        modelLeanX = -0.45 * s1;
        modelTwistY = 0.22 * s1;
        headX = -0.38 * s1;
        lArmX = -1.65 * s1;
        rArmX = -1.85 * s1;
        lArmZ = rig.leftArmDropZ * 0.35 + 0.55 * s1;
        rArmZ = rig.rightArmDropZ * 0.35 - 0.55 * s1;
        lThighX = -0.35 * s1;
        rThighX = 0.22 * s1;
        lCalfX = 0.45 * s1;
        rCalfX = 0.35 * s1;
      } else {
        // Phase 2: Knees buckle, tip backward flat onto ground, subtle bounce settle!
        const t2 = Math.min(1, (p - 0.24) / 0.56);
        const ease = 1 - Math.pow(1 - t2, 3);
        const bounce = p > 0.80 ? Math.sin(((p - 0.80) / 0.20) * Math.PI) * 0.14 : 0;
        modelY = 0.18 + bounce;
        modelLeanX = -0.45 - 1.12 * ease;
        modelRollZ = 0.18 * ease;
        modelTwistY = 0.22 + 0.14 * ease;
        headX = -0.38 + 0.28 * ease;
        headY = 0.42 * ease;
        lArmX = -1.65 + 1.55 * ease;
        rArmX = -1.85 + 1.75 * ease;
        lArmZ = rig.leftArmDropZ * 0.25 + 0.72 * ease;
        rArmZ = rig.rightArmDropZ * 0.25 - 0.72 * ease;
        lForeX = -0.18;
        rForeX = -0.22;
        lThighX = -0.35 * (1 - ease * 0.65);
        rThighX = 0.22 * (1 - ease * 0.65);
        lCalfX = 0.45 * (1 - ease * 0.6);
        rCalfX = 0.35 * (1 - ease * 0.6);
      }
    }

    const innerModel = rig.rootObj.children[0];
    if (innerModel) {
      if (rig.eggPod) {
        rig.rootObj.position.y = 0.24 + Math.sin(time * 4.2) * 0.14;
        rig.rootObj.rotation.x = modelLeanX * 0.65 + (atkProg > 0 ? -0.18 * strikeCurve : 0);
        rig.rootObj.rotation.z = Math.sin(time * 2.1) * 0.08 + modelRollZ * 0.5;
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
        const stretch = 1 + strikeCurve * 0.09;
        if (!innerModel.userData.baseScaleY) innerModel.userData.baseScaleY = innerModel.scale.y;
        innerModel.scale.y = innerModel.userData.baseScaleY * stretch;
      }
    }

    // Apply all independent joint rotations!
    applyModelRot(rig, rig.hips, 0, hipsTwistY, hipsRollZ);
    applyModelRot(rig, rig.spine, spineX, spineY, modelRollZ * 0.32);
    applyModelRot(rig, rig.spine1, spine1X, spine1Y, 0);
    applyModelRot(rig, rig.neck, neckX, 0, 0);
    applyModelRot(rig, rig.head, headX, headY, headZ);

    applyModelRot(rig, rig.leftShoulder, 0, lShoulderY, lShoulderZ);
    applyModelRot(rig, rig.rightShoulder, 0, rShoulderY, rShoulderZ);

    applyModelRot(rig, rig.leftThigh, lThighX, 0, lThighZ);
    applyModelRot(rig, rig.rightThigh, rThighX, 0, rThighZ);
    applyModelRot(rig, rig.leftCalf, lCalfX, 0, 0);
    applyModelRot(rig, rig.rightCalf, rCalfX, 0, 0);
    applyModelRot(rig, rig.leftFoot, lFootX, 0, 0);
    applyModelRot(rig, rig.rightFoot, rFootX, 0, 0);

    applyModelRot(rig, rig.rightUpperArm, rArmX, 0, rArmZ);
    applyModelRot(rig, rig.leftUpperArm, lArmX, 0, lArmZ);
    applyModelRot(rig, rig.rightForeArm, rForeX, 0, 0);
    applyModelRot(rig, rig.leftForeArm, lForeX, 0, 0);
    applyModelRot(rig, rig.rightHand, rHandX, 0, 0);
    applyModelRot(rig, rig.leftHand, lHandX, 0, 0);

    // Keep Shadow's hand-attached pistols pointing naturally forward out of his palms in every pose!
    if (rig.heroId === 'shadow' && rig.pistolL && rig.pistolR && !dying) {
      const pitchL = -(lArmX + lForeX + lHandX);
      const pitchR = -(rArmX + rForeX + rHandX);
      // At idle/walk point forward with a crisp ~10deg action tilt; dead-level when firing!
      const idleBias = ultActive || atkProg > 0 ? 0.0 : -0.18;
      rig.pistolL.rotation.set(pitchL + idleBias, 0, -lArmZ);
      rig.pistolR.rotation.set(pitchR + idleBias, 0, -rArmZ);
    }

    // Knuckles oversized animated spiky red fists (active on normal punch OR Knuckles Punch ultimate!)
    if (rig.knuckleFistL && rig.knuckleFistR) {
      const ultKnux = ultActive && rig.heroId === 'knuckles';
      const punchOn = atkProg > 0 || ultKnux;
      rig.knuckleFistL.visible = punchOn && !ultKnux;
      rig.knuckleFistR.visible = punchOn;
      if (ultKnux) {
        const fired = Boolean(ultimate.punchFired);
        const charge = Math.min(1, (ultimate.elapsed || 0) / 1.55);
        rig.knuckleFistR.position.set(fired ? -0.1 : -0.65, fired ? 0.92 : 0.72 + charge * 0.25, fired ? 2.15 : -0.35 * charge);
        rig.knuckleFistR.scale.setScalar(fired ? 3.2 : 1.2 + charge * 1.4);
      } else if (punchOn) {
        const useLeft = maMove === 0 || maMove === 5;
        const thrustL = useLeft ? 0.28 + strikeCurve * 1.25 : 0.12 + strikeCurve * 0.42;
        const thrustR = !useLeft ? 0.28 + strikeCurve * 1.25 : 0.12 + strikeCurve * 0.42;
        const liftY = maMove === 1 ? strikeCurve * 0.65 : maMove === 2 ? -strikeCurve * 0.22 : 0.08 * strikeCurve;
        rig.knuckleFistL.position.set(0.42, 0.72 + (useLeft ? liftY : 0), thrustL);
        rig.knuckleFistR.position.set(-0.42, 0.72 + (!useLeft ? liftY : 0), thrustR);
        rig.knuckleFistL.scale.setScalar(1.0 + (useLeft ? strikeCurve * 0.58 : 0.15));
        rig.knuckleFistR.scale.setScalar(1.0 + (!useLeft ? strikeCurve * 0.58 : 0.15));
      }
    }

    // Hammer pivot swing for Amy Rose / Rusty Rose
    if (rig.hammerPivot) {
      if (dying) {
        const dp = Math.max(0, Math.min(1, deathProgress));
        rig.hammerPivot.position.set(-0.42 - dp * 0.65, 0.82 * (1 - dp * 0.80), 0.22 + dp * 0.35);
        rig.hammerPivot.rotation.x = 0.25 + dp * 1.32;
        rig.hammerPivot.rotation.y = dp * 0.65;
      } else if (ultActive && rig.heroId === 'amy') {
        rig.hammerPivot.position.set(-0.42, 0.88, 0.85);
        rig.hammerPivot.rotation.x = Math.PI * 0.45;
        rig.hammerPivot.rotation.y = (ultimate.elapsed || 0) * 22.0;
      } else if (atkProg > 0) {
        rig.hammerPivot.position.set(-0.42, 0.82, 0.22);
        rig.hammerPivot.rotation.x = -0.4 + Math.sin(atkProg * Math.PI * 1.15) * 1.85;
        rig.hammerPivot.rotation.y = Math.cos(atkProg * Math.PI) * 0.9;
      } else {
        rig.hammerPivot.position.set(-0.42, 0.82, 0.22);
        rig.hammerPivot.rotation.x = 0.25 + Math.sin(time * 3.0) * 0.08;
        rig.hammerPivot.rotation.y = 0;
      }
    }

    // Tails' twin 5-bone tail chains — silky smooth travelling S-wave!
    if (rig.tailChainL.length > 0 || rig.tailChainR.length > 0) {
      const freq = ultActive ? 14.0 : isMoving ? 9.2 : 3.0;
      const amp = ultActive ? 0.42 : isMoving ? 0.34 : 0.16;
      const animateChain = (chain, sideSign) => {
        chain.forEach((tb, idx) => {
          const wave = Math.sin(time * freq - idx * 0.72 + (sideSign > 0 ? 0 : Math.PI * 0.35));
          const pitch = idx === 0 ? (isMoving ? -0.24 : 0.06) : Math.cos(time * freq - idx * 0.65) * (amp * 0.32);
          const yaw = idx === 0 ? sideSign * 0.26 + wave * amp * 0.9 : wave * (amp * 0.48);
          const roll = idx === 0 ? sideSign * 0.12 : wave * 0.12;
          applyModelRot(rig, tb, pitch, yaw, roll);
        });
      };
      if (rig.tailChainL.length > 0) animateChain(rig.tailChainL, 1);
      if (rig.tailChainR.length > 0) animateChain(rig.tailChainR, -1);
    }

    // Smooth swaying single tails for all other characters
    if (rig.tails.length > 0) {
      const wagFreq = isMoving ? 9.5 : 3.2;
      const wagAmp = isMoving ? 0.42 : 0.20;
      rig.tails.forEach((tb, idx) => {
        const phase = idx * 0.55;
        applyModelRot(
          rig,
          tb,
          Math.sin(time * wagFreq * 0.5 + phase) * 0.12 + (isMoving ? -0.16 : 0),
          Math.sin(time * wagFreq + phase) * wagAmp,
          Math.cos(time * wagFreq + phase) * (wagAmp * 0.35)
        );
      });
    }

    // Dynamic flowing skirts / clothes (Amy, Tikal)
    if (rig.skirts.length > 0) {
      const swayFreq = isMoving ? 10.5 : 2.8;
      const swayAmp = isMoving ? 0.24 : 0.06;
      rig.skirts.forEach((sb, idx) => {
        applyModelRot(
          rig,
          sb,
          (isMoving ? 0.16 : 0.02) + Math.sin(time * swayFreq + idx * 0.9) * swayAmp,
          0,
          Math.cos(time * swayFreq + idx * 1.1) * (swayAmp * 0.45)
        );
      });
    }

    // Flowing quills / ponytails (Shadow)
    if (rig.ponytails.length > 0) {
      rig.ponytails.forEach((pb, idx) => {
        applyModelRot(
          rig,
          pb,
          Math.sin(time * (isMoving ? 10 : 3.2) + idx * 0.7) * (isMoving ? 0.18 : 0.06),
          Math.cos(time * (isMoving ? 7 : 2.4) + idx * 0.5) * 0.08,
          0
        );
      });
    }

    if (rig.wings.length > 0) {
      const flap = Math.sin(time * (isMoving ? 14 : 8)) * 0.65;
      rig.wings.forEach((wb, idx) => {
        applyModelRot(rig, wb, 0, idx % 2 === 0 ? flap : -flap, 0);
      });
    }
  }

  // Classic 3D Red "Tornado" Biplane for Tails' Ultimate Attack!
  function buildTornadoPlane() {
    const grp = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.18 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.75 });
    const blueStripe = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35 });

    // Fuselage pointing forward along +Z
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 3.85), redMat);
    fuselage.position.set(0, 0, 0);
    grp.add(fuselage);

    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.85, 12), whiteMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.02, 2.25);
    grp.add(nose);

    // Spinning propeller group
    const prop = new THREE.Group();
    prop.name = 'tornadoProp';
    prop.position.set(0, 0.02, 2.74);
    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 10), goldMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.14;
    prop.add(hub);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 0.06), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.15, 0.06), darkMat);
    prop.add(blade1, blade2);
    grp.add(prop);

    // Upper & Lower Biplane Wings
    const upperWing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.14, 1.32), redMat);
    upperWing.position.set(0, 0.95, 0.55);
    grp.add(upperWing);

    const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.14, 1.18), redMat);
    lowerWing.position.set(0, -0.32, 0.42);
    grp.add(lowerWing);

    // White wing stripes + roundels
    for (const s of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.34), whiteMat);
      stripe.position.set(s * 2.1, 0.95, 0.55);
      grp.add(stripe);
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 14), blueStripe);
      badge.position.set(s * 2.1, 0.95, 0.55);
      grp.add(badge);
      for (const sx of [1.25, 2.55]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.32, 6), darkMat);
        strut.position.set(s * sx, 0.32, 0.48);
        grp.add(strut);
      }
      // Landing gear wheels
      const strutLeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.14), darkMat);
      strutLeg.position.set(s * 0.68, -0.64, 0.95);
      grp.add(strutLeg);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(s * 0.68, -0.95, 0.95);
      grp.add(wheel);
    }

    // Cockpit windshield & pilot seat
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.44, 0.85), darkMat);
    cockpit.position.set(0, 0.42, -0.25);
    grp.add(cockpit);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.32, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72, roughness: 0.1 })
    );
    glass.position.set(0, 0.64, 0.14);
    glass.rotation.x = -0.35;
    grp.add(glass);

    // Tail fin & horizontal stabilizers
    const tailStab = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, 0.82), whiteMat);
    tailStab.position.set(0, 0.18, -1.78);
    grp.add(tailStab);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.92), redMat);
    tailFin.position.set(0, 0.68, -1.78);
    grp.add(tailFin);

    // Engine glow trail cone behind tail
    const glow = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1.6, 10),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55 })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0, -2.6);
    grp.add(glow);

    grp.scale.setScalar(0.95);
    return grp;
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
    } else if (typeId === 'cp_sludgebot') {
      // Chemical Plant Chaser: bio-hazard rolling wheel bot with bubbling neon-magenta glass vat!
      const neonMag = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0xe879f9, emissive: 0xc026d3, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.2 });
      const toxicCyan = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.65, roughness: 0.2 });
      const baseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.38, 12), darkMetal);
      baseWheel.rotation.z = Math.PI / 2;
      baseWheel.position.y = 0.42;
      baseWheel.name = 'spinPart';
      grp.add(baseWheel);
      const vat = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.66, 12), neonMag);
      vat.position.y = 0.84;
      grp.add(vat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.16, 12), chrome);
      cap.position.y = 1.22;
      grp.add(cap);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.16), toxicCyan);
      visor.position.set(0, 0.96, 0.38);
      grp.add(visor);
      for (const s of [-1, 1]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), chrome);
        pipe.position.set(s * 0.44, 1.05, -0.18);
        pipe.rotation.z = s * 0.22;
        grp.add(pipe);
      }
    } else if (typeId === 'cp_acidwasp') {
      // Chemical Plant Kiter: hovering industrial neon-cyan & purple bio-drone with twin syringe tanks & wings!
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 0.98;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);
      const bodyMat = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x7e22ce, roughness: 0.3, metalness: 0.55 });
      const glowCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 6, 10), bodyMat);
      body.rotation.x = Math.PI / 2;
      hoverRoot.add(body);
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.58, 10), glowCyan);
      vial.rotation.x = Math.PI / 2;
      vial.position.set(0, -0.18, -0.35);
      hoverRoot.add(vial);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf0abfc }));
      eye.position.set(0, 0.04, 0.42);
      hoverRoot.add(eye);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(
          new THREE.BoxGeometry(0.76, 0.05, 0.26),
          new THREE.MeshStandardMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72, emissive: 0x0891b2, emissiveIntensity: 0.5 })
        );
        wing.position.set(s * 0.48, 0.22, -0.05);
        wing.name = s < 0 ? 'wingL' : 'wingR';
        hoverRoot.add(wing);
        const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 6), chrome);
        stinger.rotation.x = Math.PI / 2;
        stinger.position.set(s * 0.22, -0.06, 0.46);
        hoverRoot.add(stinger);
      }
    } else if (typeId === 'cp_toxictank') {
      // Chemical Plant Turret: armored four-legged hazard walker with twin neon sludge cannons!
      const hullMat = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x0e7490, roughness: 0.36, metalness: 0.58 });
      const glowMag = new THREE.MeshStandardMaterial({ color: 0xf0abfc, emissive: 0xd946ef, emissiveIntensity: 0.85 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.54, 1.04), hullMat);
      hull.position.y = 0.68;
      grp.add(hull);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), glowMag);
      dome.scale.set(1, 0.72, 1);
      dome.position.set(0, 1.02, -0.05);
      grp.add(dome);
      for (const s of [-1, 1]) {
        const cannon = new THREE.Group();
        cannon.position.set(s * 0.66, 0.78, 0.2);
        cannon.name = s < 0 ? 'limbL' : 'limbR';
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 8), chrome);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0, 0.28);
        cannon.add(barrel);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12), glowMag);
        ring.position.set(0, 0, 0.58);
        cannon.add(ring);
        grp.add(cannon);
        for (const [li, lz] of [[-0.3, 0], [0.3, 1]].entries()) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), darkMetal);
          leg.position.set(s * 0.56, 0.27, lz[0]);
          leg.name = (s < 0 ? 'legL' : 'legR') + li;
          grp.add(leg);
        }
      }
    } else if (typeId === 'cp_pipelancer') {
      // Chemical Plant Charger: tall piped hazard knight with glowing cyan drill lance!
      const armor = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x334155, roughness: 0.32, metalness: 0.72 });
      const pipeMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.28, metalness: 0.45 });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.92, 10), armor);
      torso.position.y = 0.96;
      grp.add(torso);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.08, 8, 14), pipeMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.38;
      grp.add(collar);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.22), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      visor.position.set(0, 1.18, 0.38);
      grp.add(visor);
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.54, 8), darkMetal);
        leg.position.set(s * 0.24, 0.27, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.58, 8), pipeMat);
        arm.rotation.z = s * 0.26;
        arm.position.set(s * 0.54, 0.94, 0.12);
        arm.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(arm);
      }
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.22, 8), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.95 }));
      lance.rotation.x = Math.PI / 2;
      lance.position.set(0.58, 0.88, 0.66);
      lance.name = 'lancePart';
      grp.add(lance);
    } else if (typeId === 'ss_cloudskimmer') {
      // Sky Sanctuary Chaser: sleek white-marble & gold winged wheel orb!
      const marble = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0xf8fafc, roughness: 0.32, metalness: 0.12 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.78 });
      const ringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 8, 16), gold);
      ringWheel.position.y = 0.62;
      ringWheel.name = 'spinPart';
      grp.add(ringWheel);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), marble);
      core.position.y = 0.62;
      grp.add(core);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      eye.position.set(0, 0.64, 0.34);
      grp.add(eye);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.32), gold);
        wing.position.set(s * 0.56, 0.76, -0.06);
        wing.rotation.z = s * 0.35;
        wing.name = s < 0 ? 'wingL' : 'wingR';
        grp.add(wing);
      }
    } else if (typeId === 'ss_galehawk') {
      // Sky Sanctuary Kiter: royal sapphire & ivory winged sky falcon drone!
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 1.04;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);
      const marble = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0xeff6ff, roughness: 0.3, metalness: 0.15 });
      const sapphire = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.25, metalness: 0.55 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.8 });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.92, 6), marble);
      body.rotation.x = Math.PI / 2;
      hoverRoot.add(body);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 6), gold);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, -0.02, 0.58);
      hoverRoot.add(beak);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 6, 16), gold);
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 0.28, -0.1);
      hoverRoot.add(halo);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.36), sapphire);
        wing.position.set(s * 0.58, 0.08, -0.04);
        wing.name = s < 0 ? 'wingL' : 'wingR';
        hoverRoot.add(wing);
      }
    } else if (typeId === 'ss_pillarbot') {
      // Sky Sanctuary Turret: carved marble ruin sentinel with floating gold rings & twin sun orbs!
      const marble = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0xf1f5f9, roughness: 0.42, metalness: 0.08 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.26, metalness: 0.78 });
      const azure = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 1.12), marble);
      base.position.y = 0.22;
      grp.add(base);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.96, 8), marble);
      pillar.position.y = 0.78;
      grp.add(pillar);
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 6, 16), gold);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 1.24;
      grp.add(crown);
      const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), azure);
      eye.position.set(0, 0.96, 0.44);
      grp.add(eye);
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 0.68, 0.88, 0.14);
        arm.name = s < 0 ? 'limbL' : 'limbR';
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.56), gold);
        shield.position.z = 0.16;
        arm.add(shield);
        grp.add(arm);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), gold);
        leg.position.set(s * 0.34, 0.2, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
      }
    } else if (typeId === 'ss_skyknight') {
      // Sky Sanctuary Charger: regal golden-armored winged paladin automaton with sun lance!
      const marble = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0xf8fafc, roughness: 0.3, metalness: 0.25 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.85 });
      const royalBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.45 });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 0.96, 8), marble);
      torso.position.y = 0.98;
      grp.add(torso);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 6), gold);
      crest.position.set(0, 1.56, 0);
      grp.add(crest);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      visor.position.set(0, 1.24, 0.36);
      grp.add(visor);
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.56, 8), gold);
        leg.position.set(s * 0.22, 0.28, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.22), royalBlue);
        arm.position.set(s * 0.56, 0.96, 0.08);
        arm.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(arm);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.06), gold);
        wing.position.set(s * 0.62, 1.22, -0.34);
        wing.rotation.y = -s * 0.35;
        wing.name = s < 0 ? 'wingL' : 'wingR';
        grp.add(wing);
      }
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.32, 8), new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.85 }));
      lance.rotation.x = Math.PI / 2;
      lance.position.set(0.58, 0.92, 0.72);
      lance.name = 'lancePart';
      grp.add(lance);
    } else if (typeId === 'ef_sawdrone') {
      // Eggman Fortress Chaser: crimson-armored war drone with giant spinning buzzsaw blade!
      const steel = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x27272a, roughness: 0.34, metalness: 0.82 });
      const crimson = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.3, metalness: 0.55 });
      const redGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const saw = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 16), chrome);
      saw.rotation.z = Math.PI / 2;
      saw.position.set(0, 0.52, 0.16);
      saw.name = 'spinPart';
      grp.add(saw);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 0.96), crimson);
      hood.position.set(0, 0.68, -0.1);
      grp.add(hood);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.14), redGlow);
      visor.position.set(0, 0.76, 0.4);
      grp.add(visor);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.98), steel);
      stripe.position.set(0, 0.54, -0.1);
      grp.add(stripe);
    } else if (typeId === 'ef_laserturret') {
      // Eggman Fortress Kiter: hovering gunmetal saucer with crimson laser emitters!
      const hoverRoot = new THREE.Group();
      hoverRoot.position.y = 1.02;
      hoverRoot.name = 'hoverPart';
      grp.add(hoverRoot);
      const steel = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x18181b, roughness: 0.32, metalness: 0.85 });
      const crimson = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.5 });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.26, 12), steel);
      hoverRoot.add(disc);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), crimson);
      core.position.y = 0.2;
      hoverRoot.add(core);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      lens.position.set(0, 0.06, 0.48);
      hoverRoot.add(lens);
      for (const s of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.52), crimson);
        fin.position.set(s * 0.56, 0.06, -0.05);
        fin.name = s < 0 ? 'wingL' : 'wingR';
        hoverRoot.add(fin);
      }
    } else if (typeId === 'ef_ironjuggernaut') {
      // Eggman Fortress Turret: heavy riveted bunker walker with twin crimson missile pods!
      const iron = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x3f3f46, roughness: 0.38, metalness: 0.78 });
      const hazard = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.4 });
      const redGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.72, 1.08), iron);
      body.position.y = 0.78;
      grp.add(body);
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.14, 1.12), hazard);
      band.position.y = 0.62;
      grp.add(band);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.16), redGlow);
      slit.position.set(0, 0.94, 0.54);
      grp.add(slit);
      for (const s of [-1, 1]) {
        const pod = new THREE.Group();
        pod.position.set(s * 0.76, 0.96, 0.16);
        pod.name = s < 0 ? 'limbL' : 'limbR';
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.58), iron);
        box.position.z = 0.2;
        pod.add(box);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), redGlow);
        cap.position.z = 0.5;
        pod.add(cap);
        grp.add(pod);
        for (const [li, lz] of [[-0.28, 0], [0.28, 1]].entries()) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.24), darkMetal);
          leg.position.set(s * 0.56, 0.26, lz[0]);
          leg.name = (s < 0 ? 'legL' : 'legR') + li;
          grp.add(leg);
        }
      }
    } else if (typeId === 'ef_fortresspawn') {
      // Eggman Fortress Charger: heavy crimson-and-black shock trooper with flaming amber lance!
      const steel = new THREE.MeshStandardMaterial({ color: isElite ? 0xfacc15 : 0x18181b, roughness: 0.3, metalness: 0.85 });
      const crimson = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28, metalness: 0.55 });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.44, 0.98, 10), steel);
      torso.position.y = 0.98;
      grp.add(torso);
      const shoulderBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.26, 0.48), crimson);
      shoulderBar.position.y = 1.24;
      grp.add(shoulderBar);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      visor.position.set(0, 1.22, 0.44);
      grp.add(visor);
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.56, 8), darkMetal);
        leg.position.set(s * 0.24, 0.28, 0);
        leg.name = s < 0 ? 'legL0' : 'legR0';
        grp.add(leg);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.24), crimson);
        arm.position.set(s * 0.58, 0.96, 0.1);
        arm.name = s < 0 ? 'limbL' : 'limbR';
        grp.add(arm);
      }
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.28, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xef4444, emissiveIntensity: 0.95 }));
      lance.rotation.x = Math.PI / 2;
      lance.position.set(0.62, 0.92, 0.7);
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
      return grp;
    }

    // Fully Articulated 3D Big the Cat (animated walk, tail sway, floppy ears, fishing rod smash!)
    const purpleMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.46, metalness: 0.06 });
    const darkPurpleMat = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.52 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.42 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.35 });

    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'bigBody';
    grp.add(bodyPivot);

    // Chunky round torso + white tummy + belt
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), purpleMat);
    torso.scale.set(1.06, 1.12, 0.96);
    torso.position.y = 0.94;
    bodyPivot.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bellyMat);
    belly.scale.set(0.95, 1.0, 0.56);
    belly.position.set(0, 0.86, 0.34);
    bodyPivot.add(belly);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.065, 8, 20), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.66;
    bodyPivot.add(belt);

    // Big friendly cat head + ears + yellow eyes + nose + smile
    const headPivot = new THREE.Group();
    headPivot.name = 'bigHead';
    headPivot.position.set(0, 1.56, 0.05);
    bodyPivot.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), purpleMat);
    head.scale.set(1.08, 0.96, 1.02);
    headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bellyMat);
    muzzle.scale.set(1.25, 0.68, 0.8);
    muzzle.position.set(0, -0.1, 0.3);
    headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), darkPurpleMat);
    nose.position.set(0, -0.02, 0.45);
    headPivot.add(nose);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 6), purpleMat);
      ear.position.set(side * 0.3, 0.36, -0.04);
      ear.rotation.z = -side * 0.36;
      headPivot.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
      eye.position.set(side * 0.16, 0.08, 0.35);
      headPivot.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), pupilMat);
      pupil.position.set(side * 0.16, 0.08, 0.42);
      headPivot.add(pupil);
    }

    // Articulated Arms + White Gloves + Fishing Rod + Bobber Lure
    const armL = new THREE.Group();
    armL.name = 'bigArmL';
    armL.position.set(0.56, 1.18, 0);
    const armMeshL = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.42, 6, 8), purpleMat);
    armMeshL.position.y = -0.26;
    armL.add(armMeshL);
    const gloveL = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), gloveMat);
    gloveL.position.y = -0.54;
    armL.add(gloveL);
    bodyPivot.add(armL);

    const armR = new THREE.Group();
    armR.name = 'bigArmR';
    armR.position.set(-0.56, 1.18, 0);
    const armMeshR = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.42, 6, 8), purpleMat);
    armMeshR.position.y = -0.26;
    armR.add(armMeshR);
    const gloveR = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), gloveMat);
    gloveR.position.y = -0.54;
    armR.add(gloveR);

    // Fishing rod held in Big's right hand (swings overhead during smash!)
    const rodGroup = new THREE.Group();
    rodGroup.name = 'bigRod';
    rodGroup.position.set(0, -0.52, 0.14);
    rodGroup.rotation.x = 0.72;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.048, 1.65, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 })
    );
    pole.position.y = 0.75;
    rodGroup.add(pole);
    const bobber = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.35 })
    );
    bobber.position.set(0, 1.6, 0.18);
    rodGroup.add(bobber);
    const bobberStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.032, 6, 12),
      gloveMat
    );
    bobberStripe.position.set(0, 1.6, 0.18);
    bobberStripe.rotation.x = Math.PI / 2;
    rodGroup.add(bobberStripe);
    armR.add(rodGroup);
    bodyPivot.add(armR);

    // Articulated Legs + Sturdy Feet
    for (const [name, side] of [['bigLegL', 1], ['bigLegR', -1]]) {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(side * 0.25, 0.52, 0);
      const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.26, 6, 8), purpleMat);
      legMesh.position.y = -0.22;
      leg.add(legMesh);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.44), shoeMat);
      foot.position.set(0, -0.44, 0.08);
      leg.add(foot);
      grp.add(leg);
    }

    // Articulated Swaying Purple Cat Tail!
    const tail = new THREE.Group();
    tail.name = 'bigTail';
    tail.position.set(0, 0.64, -0.46);
    const tailSeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.68, 6, 8), darkPurpleMat);
    tailSeg.position.set(0, 0.22, -0.28);
    tailSeg.rotation.x = -0.95;
    tail.add(tailSeg);
    bodyPivot.add(tail);

    return grp;
  }

  function animateBigCompanion(grp, opts) {
    if (!grp) return;
    const { time = 0, attackAnimTimer = 0, isMoving = true, uid = 0 } = opts || {};
    const body = grp.getObjectByName('bigBody');
    const head = grp.getObjectByName('bigHead');
    const armL = grp.getObjectByName('bigArmL');
    const armR = grp.getObjectByName('bigArmR');
    const legL = grp.getObjectByName('bigLegL');
    const legR = grp.getObjectByName('bigLegR');
    const tail = grp.getObjectByName('bigTail');

    const atkProg = Math.max(0, Math.min(1, attackAnimTimer / 0.30));
    const strike = atkProg > 0 ? Math.sin(atkProg * Math.PI) : 0;
    const windup = atkProg > 0.65 ? (atkProg - 0.65) / 0.35 : 0;

    const phase = time * (isMoving ? 9.5 : 3.2) + uid * 0.7;
    const stride = isMoving ? Math.sin(phase) : 0;

    if (body) {
      body.position.y = (isMoving ? Math.abs(stride) * 0.14 : Math.sin(time * 2.5) * 0.03) + strike * 0.12;
      body.rotation.x = (isMoving ? 0.14 : 0) + strike * 0.32 - windup * 0.2;
      body.rotation.y = isMoving ? stride * 0.14 : 0;
      if (atkProg > 0) body.rotation.y += strike * 0.55;
    }
    if (head) {
      head.rotation.y = Math.sin(time * 2.2 + uid) * 0.12;
      head.rotation.x = -strike * 0.2;
    }
    if (legL && legR) {
      legL.rotation.x = stride * 0.78;
      legR.rotation.x = -stride * 0.78;
    }
    if (armL && armR) {
      if (atkProg > 0) {
        // Big overhead fishing-rod smash + offhand uppercut!
        armR.rotation.x = -2.45 * windup - 1.35 * strike;
        armL.rotation.x = -1.75 * strike;
      } else {
        armL.rotation.x = -stride * 0.72;
        armR.rotation.x = stride * 0.52 - 0.32;
      }
    }
    if (tail) {
      tail.rotation.y = Math.sin(time * (isMoving ? 10.5 : 4.0) + uid) * (isMoving ? 0.65 : 0.32);
      tail.rotation.x = Math.cos(time * 4.5 + uid) * 0.16;
    }
  }

  // Synthesize a full articulated skeleton (hips, spine, head, left/right arms, left/right legs, tail)
  // onto the single-bone Big the Cat statue GLB so every limb, ear/head, and tail animates organically!
  function buildBigGlbRig(modelRoot) {
    if (!modelRoot) return null;
    modelRoot.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(modelRoot.matrixWorld).invert();
    const origMeshes = [];
    modelRoot.traverse((obj) => {
      if (obj.isMesh && obj.visible && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
        origMeshes.push(obj);
      }
    });
    if (origMeshes.length === 0) return null;

    const bbox = new THREE.Box3();
    const tmpM = new THREE.Matrix4();
    const tmpV = new THREE.Vector3();
    for (const m of origMeshes) {
      tmpM.multiplyMatrices(rootInv, m.matrixWorld);
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        tmpV.fromBufferAttribute(pos, i).applyMatrix4(tmpM);
        bbox.expandByPoint(tmpV);
      }
    }
    if (bbox.isEmpty()) return null;

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bbox.getSize(size);
    bbox.getCenter(center);
    const w = Math.max(0.2, size.x);
    const h = Math.max(0.5, size.y);
    const d = Math.max(0.2, size.z);
    const minY = bbox.min.y;

    const mkBone = (name, x, y, z) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(x, y, z);
      return b;
    };

    const hips = mkBone('bigHips', center.x, minY + h * 0.40, center.z);
    const spine = mkBone('bigSpine', 0, h * 0.14, 0);
    const head = mkBone('bigHead', 0, h * 0.28, d * 0.02);
    const leftArm = mkBone('bigLeftArm', w * 0.27, h * 0.15, 0);
    const rightArm = mkBone('bigRightArm', -w * 0.27, h * 0.15, 0);
    const leftLeg = mkBone('bigLeftLeg', w * 0.14, -h * 0.04, 0);
    const rightLeg = mkBone('bigRightLeg', -w * 0.14, -h * 0.04, 0);
    const tail = mkBone('bigTail', 0, -h * 0.06, -d * 0.25);

    hips.add(spine);
    spine.add(head, leftArm, rightArm);
    hips.add(leftLeg, rightLeg, tail);

    const bones = [hips, spine, head, leftArm, rightArm, leftLeg, rightLeg, tail];
    // Bone indices: 0 hips, 1 spine, 2 head, 3 leftArm, 4 rightArm, 5 leftLeg, 6 rightLeg, 7 tail
    const smoothstep = (e0, e1, v) => {
      const t = Math.max(0, Math.min(1, (v - e0) / Math.max(1e-5, e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const skeleton = new THREE.Skeleton(bones);
    const skinnedContainer = new THREE.Group();
    skinnedContainer.name = 'bigSkinnedRigRoot';
    skinnedContainer.add(hips);
    modelRoot.add(skinnedContainer);
    skinnedContainer.updateMatrixWorld(true);

    const createdMeshes = [];
    for (const orig of origMeshes) {
      const geom = orig.geometry.clone();
      tmpM.multiplyMatrices(rootInv, orig.matrixWorld);
      geom.applyMatrix4(tmpM);
      geom.deleteAttribute('skinIndex');
      geom.deleteAttribute('skinWeight');

      const pos = geom.attributes.position;
      const count = pos.count;
      const skinIdx = new Uint16Array(count * 4);
      const skinWgt = new Float32Array(count * 4);

      for (let i = 0; i < count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const nx = (vx - center.x) / (w * 0.5);
        const ny = (vy - minY) / h;
        const nz = (vz - center.z) / (d * 0.5);

        const wArr = [0, 0, 0, 0, 0, 0, 0, 0];
        // Broad, smooth overlapping weights so Big's chunky silhouette bends naturally with zero tearing!
        const tailW = smoothstep(-0.32, -0.78, nz) * smoothstep(0.14, 0.28, ny) * (1 - smoothstep(0.42, 0.58, ny));
        const headW = smoothstep(0.60, 0.84, ny);
        const legZone = 1 - smoothstep(0.24, 0.44, ny);
        const leftSide = smoothstep(-0.22, 0.26, nx);
        const rightSide = 1 - leftSide;
        const armSide = smoothstep(0.42, 0.78, Math.abs(nx)) * smoothstep(0.30, 0.46, ny) * (1 - smoothstep(0.64, 0.82, ny));
        const spineW = smoothstep(0.34, 0.58, ny) * (1 - headW * 0.82);
        const hipW = Math.max(0.12, 1 - Math.max(headW, legZone, armSide, tailW) * 0.65);

        wArr[7] = tailW * 0.95;
        wArr[2] = headW * 1.15;
        wArr[5] = legZone * leftSide * 1.10;
        wArr[6] = legZone * rightSide * 1.10;
        wArr[3] = armSide * (nx >= 0 ? 1.05 : 0);
        wArr[4] = armSide * (nx < 0 ? 1.05 : 0);
        wArr[1] = spineW * (1 - armSide * 0.50);
        wArr[0] = hipW;

        // Pick top 4 bone weights and normalize
        const picks = [0, 1, 2, 3, 4, 5, 6, 7].sort((a, b) => wArr[b] - wArr[a]).slice(0, 4);
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += Math.max(0, wArr[picks[k]]);
        if (sum < 1e-5) {
          skinIdx[i * 4] = 0;
          skinWgt[i * 4] = 1;
        } else {
          for (let k = 0; k < 4; k++) {
            skinIdx[i * 4 + k] = picks[k];
            skinWgt[i * 4 + k] = Math.max(0, wArr[picks[k]]) / sum;
          }
        }
      }

      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWgt, 4));

      const mat = orig.material;
      if (mat && mat.isMeshStandardMaterial) {
        mat.skinning = true;
      }
      const sm = new THREE.SkinnedMesh(geom, mat);
      sm.castShadow = orig.castShadow;
      sm.receiveShadow = orig.receiveShadow;
      sm.frustumCulled = false;
      skinnedContainer.add(sm);
      sm.bind(skeleton);
      createdMeshes.push(sm);
      orig.visible = false;
    }

    // Hide original non-rigged meshes so only the articulated skinned Big renders!
    for (const orig of origMeshes) {
      if (orig.parent) orig.parent.remove(orig);
    }

    return {
      isBigGlbRig: true,
      root: modelRoot,
      hips,
      spine,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      tail,
      baseHipsY: hips.position.y,
      meshes: createdMeshes,
    };
  }

  function animateBigGlbRig(rig, opts) {
    if (!rig || !rig.hips) return;
    const {
      time = 0,
      isMoving = false,
      isDashing = false,
      dashProgress = 0,
      attackAnimTimer = 0,
      uid = 0,
    } = opts || {};

    const walkFreq = 9.0;
    const phase = time * walkFreq + uid * 0.9;
    const stride = isMoving ? Math.sin(phase) : 0;
    const breath = Math.sin(time * 2.8 + uid * 0.6);

    if (isDashing) {
      // Crisp, solid shoulder-barge dash tackle with forward lean, tucked arms & fast tail sway!
      const p = Math.max(0, Math.min(1, dashProgress));
      const lunge = Math.sin(Math.min(1, p * 1.15) * Math.PI);
      const windup = p < 0.20 ? Math.sin((p / 0.20) * Math.PI) : 0;
      const kick = Math.sin(time * 20.0 + uid) * 0.24;

      rig.hips.position.y = rig.baseHipsY + lunge * 0.14 - windup * 0.08;
      rig.hips.rotation.set(0.14 + lunge * 0.18 - windup * 0.08, Math.sin(time * 16) * 0.05, 0);
      rig.spine.rotation.set(0.16 + lunge * 0.20 - windup * 0.10, lunge * 0.14, 0);
      rig.head.rotation.set(-0.14 - lunge * 0.08, -lunge * 0.10, 0);
      rig.leftArm.rotation.set(-0.48 * lunge + 0.26 * windup, 0, 0.10);
      rig.rightArm.rotation.set(-0.56 * lunge + 0.28 * windup, 0, -0.10);
      rig.leftLeg.rotation.set(0.32 * lunge + kick, 0, 0);
      rig.rightLeg.rotation.set(-0.30 * lunge - kick, 0, 0);
      rig.tail.rotation.set(0.22 + lunge * 0.18, Math.sin(time * 22.0 + uid) * 0.42, 0);
      return;
    }

    const atkPop = attackAnimTimer > 0 ? Math.sin(Math.max(0, Math.min(1, attackAnimTimer / 0.42)) * Math.PI) : 0;
    const bounce = isMoving ? Math.abs(Math.cos(phase)) * 0.08 : breath * 0.02;
    rig.hips.position.y = rig.baseHipsY + bounce + atkPop * 0.06;
    rig.hips.rotation.set(isMoving ? 0.06 : 0, isMoving ? stride * 0.09 : Math.sin(time * 1.4 + uid) * 0.03, isMoving ? -stride * 0.05 : 0);
    rig.spine.rotation.set((isMoving ? 0.10 : 0.02) + breath * 0.025 + atkPop * 0.10, isMoving ? -stride * 0.10 : 0, 0);
    rig.head.rotation.set(-breath * 0.03 - atkPop * 0.08, Math.sin(time * 1.9 + uid) * 0.12, 0);
    rig.leftArm.rotation.set(isMoving ? -stride * 0.34 : breath * 0.04, 0, 0.05);
    rig.rightArm.rotation.set(isMoving ? stride * 0.34 : -breath * 0.04, 0, -0.05);
    rig.leftLeg.rotation.set(isMoving ? stride * 0.36 : 0, 0, 0);
    rig.rightLeg.rotation.set(isMoving ? -stride * 0.36 : 0, 0, 0);
    rig.tail.rotation.set(
      0.10 + Math.cos(time * 3.8 + uid) * 0.08,
      Math.sin(time * (isMoving ? 9.5 : 3.4) + uid) * (isMoving ? 0.38 : 0.22),
      0
    );
  }

  root.SonicGauntletModels = {
    loadGlbAsset,
    cloneSceneNormalized,
    stripBakedGroundPlane,
    bindCharacterRig,
    animateCharacterRig,
    animateBigCompanion,
    buildBigGlbRig,
    animateBigGlbRig,
    buildHeroPlaceholder,
    buildCompanionPlaceholder,
    buildBadnikMesh,
    buildChestMesh,
    buildPickupMesh,
    buildEmeraldMesh,
    buildTornadoPlane,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

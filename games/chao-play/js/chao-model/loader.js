/* Chao Play — GLB Loader, KHR SpecGloss Plugin (Rouge Fix), Split Limb Pivots, Facial Expressions, Real Bone Animation & Offscreen Snapshots */
(function (root) {
  'use strict';

  var Catalog = (typeof module !== 'undefined' && module.exports)
    ? require('../data/catalog.js')
    : root.ChaoPlayCatalog;
  var Attachments = root.ChaoPlayAttachments;

  var templatePromise = null;
  var templateData = null;
  var helperTemplatePromises = Object.create(null);
  var helperTemplateCache = Object.create(null);
  var recolorTexCache = Object.create(null);
  var faceTexCache = Object.create(null);
  var emotionPropTexCache = Object.create(null);
  var emotionPropMatCache = Object.create(null);
  var snapshotCache = Object.create(null);
  var snapshotOrder = [];
  var MAX_SNAPSHOT_CACHE = 30;

  var HAT_LAYOUT = {
    cardboard_box: { y: 0.44, z: 0.02, ballY: 1.56, coversEyes: true },
    bucket: { y: 0.48, z: -0.01, ballY: 1.58, coversEyes: true },
    golden_bucket: { y: 0.48, z: -0.01, ballY: 1.58, coversEyes: true },
    flower_pot: { y: 0.48, z: -0.01, ballY: 1.76, coversEyes: true },
    traffic_cone: { y: 0.44, z: 0.01, ballY: 1.76, coversEyes: true },
  };

  function getHatLayout(hatId) {
    if (!hatId) return { y: 1.07, z: 0.01, ballY: 1.44, coversEyes: false };
    return HAT_LAYOUT[hatId] || { y: 1.07, z: 0.01, ballY: 1.62, coversEyes: false };
  }

  // Dynamic 5-bone auto-skinning for static T-pose Dr. Eggman GLB so his arms drop naturally & limbs walk!
  function autoSkinEggman(modelClone) {
    try {
      modelClone.updateMatrixWorld(true);
      var srcMeshes = [];
      modelClone.traverse(function (c) {
        if (c.isMesh && c.geometry && c.geometry.attributes && c.geometry.attributes.position) {
          srcMeshes.push(c);
        }
      });
      if (!srcMeshes.length || !THREE.SkinnedMesh || !THREE.Skeleton || !THREE.Bone) return null;

      // Measure normalized Y-up actor bounds across all transformed vertices
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      var vTmp = new THREE.Vector3();
      for (var mi = 0; mi < srcMeshes.length; mi++) {
        var sm = srcMeshes[mi];
        var pa = sm.geometry.attributes.position;
        for (var vi = 0; vi < pa.count; vi++) {
          vTmp.set(pa.getX(vi), pa.getY(vi), pa.getZ(vi)).applyMatrix4(sm.matrixWorld);
          if (vTmp.x < minX) minX = vTmp.x;
          if (vTmp.x > maxX) maxX = vTmp.x;
          if (vTmp.y < minY) minY = vTmp.y;
          if (vTmp.y > maxY) maxY = vTmp.y;
          if (vTmp.z < minZ) minZ = vTmp.z;
          if (vTmp.z > maxZ) maxZ = vTmp.z;
        }
      }
      var H = maxY - minY;
      if (!isFinite(H) || H < 0.2) return null;
      var midX = (minX + maxX) * 0.5;
      var midZ = (minZ + maxZ) * 0.5;

      // Create 5-bone humanoid skeleton centered in normalized space
      var hips = new THREE.Bone(); hips.name = 'Egg_Hips'; hips.position.set(0, 0.44 * H, 0);
      var armL = new THREE.Bone(); armL.name = 'Egg_UpperArmL'; armL.position.set(0.18 * H, 0.30 * H, 0);
      var armR = new THREE.Bone(); armR.name = 'Egg_UpperArmR'; armR.position.set(-0.18 * H, 0.30 * H, 0);
      var legL = new THREE.Bone(); legL.name = 'Egg_ThighL'; legL.position.set(0.09 * H, -0.02 * H, 0);
      var legR = new THREE.Bone(); legR.name = 'Egg_ThighR'; legR.position.set(-0.09 * H, -0.02 * H, 0);
      hips.add(armL, armR, legL, legR);

      var bones = [hips, armL, armR, legL, legR];
      var skeleton = new THREE.Skeleton(bones);

      // Bake each static mesh into normalized actor space & assign smooth bone weights
      var skinnedMeshes = [];
      var nMat = new THREE.Matrix3();
      var nTmp = new THREE.Vector3();
      for (var i = 0; i < srcMeshes.length; i++) {
        var orig = srcMeshes[i];
        var geo = orig.geometry.clone();
        var pAttr = geo.attributes.position;
        var nAttr = geo.attributes.normal;
        nMat.getNormalMatrix(orig.matrixWorld);
        var vCount = pAttr.count;
        var skinIndices = new Uint16Array(vCount * 4);
        var skinWeights = new Float32Array(vCount * 4);

        for (var j = 0; j < vCount; j++) {
          vTmp.set(pAttr.getX(j), pAttr.getY(j), pAttr.getZ(j)).applyMatrix4(orig.matrixWorld);
          var vx = vTmp.x - midX;
          var vy = vTmp.y - minY;
          var vz = vTmp.z - midZ;
          pAttr.setXYZ(j, vx, vy, vz);
          if (nAttr) {
            nTmp.set(nAttr.getX(j), nAttr.getY(j), nAttr.getZ(j)).applyMatrix3(nMat).normalize();
            nAttr.setXYZ(j, nTmp.x, nTmp.y, nTmp.z);
          }

          var ax = Math.abs(vx);
          var bi = 0, w = 0;
          if (vy >= 0.58 * H && ax > 0.16 * H) {
            bi = vx >= 0 ? 1 : 2;
            w = Math.max(0, Math.min(1, (ax - 0.16 * H) / (0.10 * H)));
          } else if (vy < 0.39 * H && (ax > 0.024 * H || vy < 0.28 * H)) {
            bi = vx >= 0 ? 3 : 4;
            w = vy < 0.28 * H ? 1 : Math.max(0, Math.min(1, (0.39 * H - vy) / (0.08 * H)));
          }
          skinIndices[j * 4] = bi;
          skinIndices[j * 4 + 1] = 0;
          skinWeights[j * 4] = bi === 0 ? 1 : w;
          skinWeights[j * 4 + 1] = bi === 0 ? 0 : (1 - w);
        }
        pAttr.needsUpdate = true;
        if (nAttr) nAttr.needsUpdate = true;
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        geo.computeBoundingSphere();

        var mat = orig.material;
        var skMesh = new THREE.SkinnedMesh(geo, mat);
        skMesh.castShadow = true;
        skMesh.receiveShadow = false;
        skMesh.frustumCulled = false;
        skinnedMeshes.push(skMesh);
      }

      // Reset modelClone transform because vertices are now baked in normalized Y-up space
      while (modelClone.children.length > 0) modelClone.remove(modelClone.children[0]);
      modelClone.position.set(0, 0, 0);
      modelClone.rotation.set(0, 0, 0);
      modelClone.scale.set(1, 1, 1);
      modelClone.add(hips);
      for (var si = 0; si < skinnedMeshes.length; si++) {
        modelClone.add(skinnedMeshes[si]);
        skinnedMeshes[si].bind(skeleton, skinnedMeshes[si].matrixWorld);
      }
      modelClone.updateMatrixWorld(true);
      // Compute bind inverse matrices in T-pose FIRST, THEN lower arms naturally!
      skeleton.calculateInverses();

      armL.quaternion.setFromEuler(new THREE.Euler(0, 0, -1.06, 'XYZ'));
      armR.quaternion.setFromEuler(new THREE.Euler(0, 0, 1.06, 'XYZ'));

      var rest = Object.create(null);
      for (var ri = 0; ri < bones.length; ri++) rest[bones[ri].uuid] = bones[ri].quaternion.clone();
      console.info('[ChaoPlay Helper] eggman auto-rigged with 5 bones, meshes:', skinnedMeshes.length);
      return { hips: hips, upperArmL: armL, upperArmR: armR, thighL: legL, thighR: legR, rest: rest };
    } catch (err) {
      console.warn('[ChaoPlay Helper] eggman auto-skin fallback:', err);
      return null;
    }
  }

  // Distance from point p to line segment a-b (used for clean anatomical auto-skinning of unskinned GLBs like Sonic & Tails)
  function distToSegment(px, py, pz, ax, ay, az, bx, by, bz) {
    var abx = bx - ax, aby = by - ay, abz = bz - az;
    var lenSq = abx * abx + aby * aby + abz * abz;
    var t = lenSq > 1e-8 ? ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    var cx = ax + abx * t - px;
    var cy = ay + aby * t - py;
    var cz = az + abz * t - pz;
    return Math.sqrt(cx * cx + cy * cy + cz * cz);
  }

  // Auto-skin static-mesh helpers that ship real bone hierarchies WITHOUT SkinnedMeshes (e.g., sonic-hd.glb, tails)
  function autoSkinFromExistingBones(modelClone, srcRig, helperId) {
    try {
      modelClone.updateMatrixWorld(true);
      var srcMeshes = [];
      modelClone.traverse(function (c) {
        if (c.isMesh && c.geometry && c.geometry.attributes && c.geometry.attributes.position) {
          srcMeshes.push(c);
        }
      });
      if (!srcMeshes.length || !THREE.SkinnedMesh || !THREE.Skeleton || !THREE.Bone) return null;

      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      var vTmp = new THREE.Vector3();
      for (var mi = 0; mi < srcMeshes.length; mi++) {
        var pa = srcMeshes[mi].geometry.attributes.position;
        var mw = srcMeshes[mi].matrixWorld;
        for (var vi = 0; vi < pa.count; vi++) {
          vTmp.set(pa.getX(vi), pa.getY(vi), pa.getZ(vi)).applyMatrix4(mw);
          if (vTmp.x < minX) minX = vTmp.x;
          if (vTmp.x > maxX) maxX = vTmp.x;
          if (vTmp.y < minY) minY = vTmp.y;
          if (vTmp.y > maxY) maxY = vTmp.y;
          if (vTmp.z < minZ) minZ = vTmp.z;
          if (vTmp.z > maxZ) maxZ = vTmp.z;
        }
      }
      var H = maxY - minY;
      if (!isFinite(H) || H < 0.2) return null;
      var midX = (minX + maxX) * 0.5;
      var midZ = (minZ + maxZ) * 0.5;

      function bonePos(b, fx, fy, fz) {
        if (!b) return new THREE.Vector3(fx * H, fy * H, fz * H);
        var p = new THREE.Vector3();
        b.getWorldPosition(p);
        return new THREE.Vector3(p.x - midX, p.y - minY, p.z - midZ);
      }

      // Anchor hips/arms/legs at the EXACT real GLB bone world positions (centered in actor space)
      var pHips = bonePos(srcRig.hips, 0, 0.43, 0);
      var pArmL = bonePos(srcRig.upperArmL, 0.065, 0.58, 0);
      var pArmR = bonePos(srcRig.upperArmR, -0.065, 0.58, 0);
      var pFArmL = bonePos(srcRig.foreArmL, 0.10, 0.50, -0.04);
      var pFArmR = bonePos(srcRig.foreArmR, -0.10, 0.50, -0.04);
      var pHandL = bonePos(srcRig.handL, pFArmL.x / H + 0.045, pFArmL.y / H - 0.08, pFArmL.z / H + 0.05);
      var pHandR = bonePos(srcRig.handR, pFArmR.x / H - 0.045, pFArmR.y / H - 0.08, pFArmR.z / H + 0.05);
      var pThighL = bonePos(srcRig.thighL, 0.035, 0.43, 0);
      var pThighR = bonePos(srcRig.thighR, -0.035, 0.43, 0);
      var pKneeL = bonePos(srcRig.kneeL, 0.06, 0.30, 0);
      var pKneeR = bonePos(srcRig.kneeR, -0.06, 0.30, 0);
      var pFootL = bonePos(srcRig.footL, 0.10, 0.14, 0);
      var pFootR = bonePos(srcRig.footR, -0.10, 0.14, 0);
      // Extend hands & feet slightly for crisp distal coverage (gloves & shoes)
      var pHandTipL = pHandL.clone().addScaledVector(pHandL.clone().sub(pFArmL), 0.7);
      var pHandTipR = pHandR.clone().addScaledVector(pHandR.clone().sub(pFArmR), 0.7);
      var pToeL = new THREE.Vector3(pFootL.x, Math.max(0.02 * H, pFootL.y - 0.08 * H), pFootL.z + 0.14 * H);
      var pToeR = new THREE.Vector3(pFootR.x, Math.max(0.02 * H, pFootR.y - 0.08 * H), pFootR.z + 0.14 * H);
      var pTailBase = srcRig.tails && srcRig.tails.length
        ? bonePos(srcRig.tails[0], 0, 0.40, -0.08)
        : new THREE.Vector3(0, pHips.y - 0.02 * H, pHips.z - 0.08 * H);

      // Build clean hierarchical 10-bone skeleton with identity rest orientation in actor space!
      var hips = new THREE.Bone(); hips.name = 'Auto_Hips'; hips.position.copy(pHips);
      var armL = new THREE.Bone(); armL.name = 'Auto_UpperArmL'; armL.position.copy(pArmL).sub(pHips);
      var fArmL = new THREE.Bone(); fArmL.name = 'Auto_ForeArmL'; fArmL.position.copy(pFArmL).sub(pArmL);
      var armR = new THREE.Bone(); armR.name = 'Auto_UpperArmR'; armR.position.copy(pArmR).sub(pHips);
      var fArmR = new THREE.Bone(); fArmR.name = 'Auto_ForeArmR'; fArmR.position.copy(pFArmR).sub(pArmR);
      var legL = new THREE.Bone(); legL.name = 'Auto_ThighL'; legL.position.copy(pThighL).sub(pHips);
      var kneeL = new THREE.Bone(); kneeL.name = 'Auto_KneeL'; kneeL.position.copy(pKneeL).sub(pThighL);
      var legR = new THREE.Bone(); legR.name = 'Auto_ThighR'; legR.position.copy(pThighR).sub(pHips);
      var kneeR = new THREE.Bone(); kneeR.name = 'Auto_KneeR'; kneeR.position.copy(pKneeR).sub(pThighR);
      var tailB = new THREE.Bone(); tailB.name = 'Auto_Tail'; tailB.position.copy(pTailBase).sub(pHips);

      armL.add(fArmL);
      armR.add(fArmR);
      legL.add(kneeL);
      legR.add(kneeR);
      hips.add(armL, armR, legL, legR, tailB);

      // Bone indices: 0=hips, 1=armL, 2=fArmL, 3=armR, 4=fArmR, 5=legL, 6=kneeL, 7=legR, 8=kneeR, 9=tail
      var bones = [hips, armL, fArmL, armR, fArmR, legL, kneeL, legR, kneeR, tailB];
      var skeleton = new THREE.Skeleton(bones);

      // Reference Y/X/Z boundaries for clean separation of torso, head, quills, and tail
      var hipsY = Math.min(pThighL.y, pThighR.y);
      var shoulderY = Math.max(pArmL.y, pArmR.y);
      var minArmX = Math.min(Math.abs(pArmL.x), Math.abs(pArmR.x));
      var tailZCutoff = helperId === 'tails' ? (pHips.z - 0.085 * H) : (pHips.z - 0.14 * H);

      var skinnedMeshes = [];
      var nMat = new THREE.Matrix3();
      var nTmp = new THREE.Vector3();

      for (var i = 0; i < srcMeshes.length; i++) {
        var orig = srcMeshes[i];
        var meshName = orig.name || '';
        var pinToHead = /eye|mouth|nose|pupil|iris|brow|tooth|teeth|tongue|lash/i.test(meshName);
        var geo = orig.geometry.clone();
        var pAttr = geo.attributes.position;
        var nAttr = geo.attributes.normal;
        nMat.getNormalMatrix(orig.matrixWorld);
        var vCount = pAttr.count;
        var skinIndices = new Uint16Array(vCount * 4);
        var skinWeights = new Float32Array(vCount * 4);

        for (var j = 0; j < vCount; j++) {
          vTmp.set(pAttr.getX(j), pAttr.getY(j), pAttr.getZ(j)).applyMatrix4(orig.matrixWorld);
          var vx = vTmp.x - midX;
          var vy = vTmp.y - minY;
          var vz = vTmp.z - midZ;
          pAttr.setXYZ(j, vx, vy, vz);
          if (nAttr) {
            nTmp.set(nAttr.getX(j), nAttr.getY(j), nAttr.getZ(j)).applyMatrix3(nMat).normalize();
            nAttr.setXYZ(j, nTmp.x, nTmp.y, nTmp.z);
          }

          var b0 = 0, b1 = 0, w0 = 1, w1 = 0;
          if (!pinToHead) {
            var isTailRegion = (vz < tailZCutoff && vy < shoulderY + 0.02 * H);
            if (isTailRegion && (helperId === 'tails' || (vy < hipsY + 0.03 * H && Math.abs(vx) < 0.08 * H))) {
              // Keep Tails' iconic twin fluffy tails (and Sonic's small tail) on the wagging tail bone!
              b0 = 9;
              var tw = Math.max(0, Math.min(1, (tailZCutoff - vz) / (0.09 * H)));
              w0 = tw; b1 = 0; w1 = 1 - tw;
            } else if (vy <= shoulderY + 0.035 * H && vz > pHips.z - 0.16 * H) {
              // Check distance to left/right arm segments vs torso
              var dUArmL = distToSegment(vx, vy, vz, pArmL.x, pArmL.y, pArmL.z, pFArmL.x, pFArmL.y, pFArmL.z);
              var dFArmL = distToSegment(vx, vy, vz, pFArmL.x, pFArmL.y, pFArmL.z, pHandTipL.x, pHandTipL.y, pHandTipL.z);
              var dUArmR = distToSegment(vx, vy, vz, pArmR.x, pArmR.y, pArmR.z, pFArmR.x, pFArmR.y, pFArmR.z);
              var dFArmR = distToSegment(vx, vy, vz, pFArmR.x, pFArmR.y, pFArmR.z, pHandTipR.x, pHandTipR.y, pHandTipR.z);
              var dArmMinL = Math.min(dUArmL, dFArmL);
              var dArmMinR = Math.min(dUArmR, dFArmR);
              var dArmMin = Math.min(dArmMinL, dArmMinR);

              var dLegUL = distToSegment(vx, vy, vz, pThighL.x, pThighL.y, pThighL.z, pKneeL.x, pKneeL.y, pKneeL.z);
              var dLegLL = Math.min(
                distToSegment(vx, vy, vz, pKneeL.x, pKneeL.y, pKneeL.z, pFootL.x, pFootL.y, pFootL.z),
                distToSegment(vx, vy, vz, pFootL.x, pFootL.y, pFootL.z, pToeL.x, pToeL.y, pToeL.z)
              );
              var dLegUR = distToSegment(vx, vy, vz, pThighR.x, pThighR.y, pThighR.z, pKneeR.x, pKneeR.y, pKneeR.z);
              var dLegLR = Math.min(
                distToSegment(vx, vy, vz, pKneeR.x, pKneeR.y, pKneeR.z, pFootR.x, pFootR.y, pFootR.z),
                distToSegment(vx, vy, vz, pFootR.x, pFootR.y, pFootR.z, pToeR.x, pToeR.y, pToeR.z)
              );
              var dLegMinL = Math.min(dLegUL, dLegLL);
              var dLegMinR = Math.min(dLegUR, dLegLR);
              var dLegMin = Math.min(dLegMinL, dLegMinR);

              var armRadius = 0.115 * H;
              var inOuterHand = Math.abs(vx) > 0.088 * H && vy > 0.25 * H && vy < shoulderY + 0.02 * H && vz > -0.14 * H;
              var outsideTorso = Math.abs(vx) > minArmX * 0.85 || (vy < shoulderY - 0.02 * H && vy > hipsY - 0.22 * H && dArmMin < dLegMin * 0.95);
              if (inOuterHand || (dArmMin < armRadius && outsideTorso && vy > hipsY - 0.22 * H && dArmMin < dLegMin * 1.25)) {
                var isLeft = inOuterHand ? (vx >= 0) : (dArmMinL <= dArmMinR);
                var uIdx = isLeft ? 1 : 3;
                // Keep the whole arm + gloved hand/fingers solidly attached to its upperArm bone so zero ribbons stretch!
                var sBlend = vy < shoulderY - 0.03 * H ? 1.0 : Math.max(0.85, Math.min(1, (shoulderY + 0.015 * H - vy) / (0.045 * H)));
                b0 = uIdx;
                b1 = 0;
                w0 = sBlend;
                w1 = 1 - w0;
              } else if (vy < hipsY + 0.02 * H && (vz > tailZCutoff)) {
                var isLegL = vx >= (pThighL.x + pThighR.x) * 0.5;
                var thIdx = isLegL ? 5 : 7;
                var knIdx = isLegL ? 6 : 8;
                var kY = isLegL ? pKneeL.y : pKneeR.y;
                var hipBlend = Math.max(0, Math.min(1, (hipsY + 0.02 * H - vy) / (0.075 * H)));
                if (vy < kY + 0.025 * H) {
                  var kBlend = Math.max(0, Math.min(1, (kY + 0.025 * H - vy) / (0.06 * H)));
                  b0 = knIdx; b1 = thIdx; w0 = kBlend; w1 = 1 - kBlend;
                } else {
                  b0 = thIdx; b1 = 0; w0 = hipBlend; w1 = 1 - hipBlend;
                }
              }
            }
          }

          var sumW = w0 + w1;
          if (sumW > 1e-6) { w0 /= sumW; w1 /= sumW; } else { b0 = 0; w0 = 1; b1 = 0; w1 = 0; }
          skinIndices[j * 4] = b0;
          skinIndices[j * 4 + 1] = b1;
          skinWeights[j * 4] = w0;
          skinWeights[j * 4 + 1] = w1;
        }

        pAttr.needsUpdate = true;
        if (nAttr) nAttr.needsUpdate = true;
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        geo.computeBoundingSphere();

        var skMesh = new THREE.SkinnedMesh(geo, orig.material);
        skMesh.name = meshName;
        skMesh.castShadow = true;
        skMesh.receiveShadow = false;
        skMesh.frustumCulled = false;
        skinnedMeshes.push(skMesh);
      }

      while (modelClone.children.length > 0) modelClone.remove(modelClone.children[0]);
      modelClone.position.set(0, 0, 0);
      modelClone.rotation.set(0, 0, 0);
      modelClone.scale.set(1, 1, 1);
      modelClone.add(hips);
      for (var si = 0; si < skinnedMeshes.length; si++) {
        modelClone.add(skinnedMeshes[si]);
        skinnedMeshes[si].bind(skeleton, skinnedMeshes[si].matrixWorld);
      }
      modelClone.updateMatrixWorld(true);
      skeleton.calculateInverses();

      var rest = Object.create(null);
      for (var ri = 0; ri < bones.length; ri++) rest[bones[ri].uuid] = bones[ri].quaternion.clone();
      console.info('[ChaoPlay Helper]', helperId, 'auto-skinned from bone positions (10 bones, meshes:', skinnedMeshes.length + ')');
      return {
        hips: hips,
        upperArmL: armL, foreArmL: fArmL,
        upperArmR: armR, foreArmR: fArmR,
        thighL: legL, kneeL: kneeL,
        thighR: legR, kneeR: kneeR,
        tails: helperId === 'tails' || (srcRig.tails && srcRig.tails.length) ? [tailB] : [],
        rest: rest,
        isAutoRig: true,
      };
    } catch (err) {
      console.warn('[ChaoPlay Helper]', helperId, 'auto-skin-from-bones fallback:', err);
      return null;
    }
  }

  // Register KHR_materials_pbrSpecularGlossiness plugin on GLTFLoader so Rouge renders in full color!
  function attachSpecGlossPlugin(loader) {
    if (!loader || typeof loader.register !== 'function') return;
    loader.register(function (parser) {
      return {
        name: 'KHR_materials_pbrSpecularGlossiness',
        getMaterialType: function () {
          return THREE.MeshStandardMaterial;
        },
        extendMaterialParams: function (materialIndex, materialParams) {
          var matDef = parser.json && parser.json.materials && parser.json.materials[materialIndex];
          if (!matDef || !matDef.extensions || !matDef.extensions.KHR_materials_pbrSpecularGlossiness) {
            return Promise.resolve();
          }
          var ext = matDef.extensions.KHR_materials_pbrSpecularGlossiness;
          var pending = [];
          if (Array.isArray(ext.diffuseFactor)) {
            materialParams.color = new THREE.Color().fromArray(ext.diffuseFactor.slice(0, 3));
            if (ext.diffuseFactor.length >= 4 && ext.diffuseFactor[3] < 0.999) {
              materialParams.opacity = ext.diffuseFactor[3];
              materialParams.transparent = true;
            }
          } else {
            materialParams.color = new THREE.Color(0xffffff);
          }
          var gloss = typeof ext.glossinessFactor === 'number' ? ext.glossinessFactor : 0.35;
          materialParams.roughness = Math.max(0.18, Math.min(0.95, 1.0 - gloss));
          materialParams.metalness = /metal/i.test(matDef.name || '') ? 0.6 : 0.08;
          if (matDef.doubleSided) {
            materialParams.side = THREE.DoubleSide;
          }
          if (matDef.alphaMode === 'BLEND') {
            materialParams.transparent = true;
          }
          if (ext.diffuseTexture) {
            pending.push(
              parser.assignTexture(materialParams, 'map', ext.diffuseTexture, THREE.SRGBColorSpace)
                .catch(function () { return parser.assignTexture(materialParams, 'map', ext.diffuseTexture); })
            );
          }
          return Promise.all(pending);
        },
      };
    });
  }

  function hexToRgb01(hex) {
    var clean = String(hex || '#4dd0e1').replace('#', '');
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    var n = parseInt(clean, 16) || 0x4dd0e1;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function getRecoloredTexture(baseTex, matName, colorDef) {
    if (!colorDef) return baseTex;
    var isRainbowTieDye = Boolean(colorDef.isRainbow && colorDef.tieDyePattern);
    if (!baseTex || !baseTex.image) return isRainbowTieDye ? null : baseTex;
    var colorKey = colorDef.isRainbow
      ? ((Catalog.getTieDyeCacheKey && colorDef.tieDyePattern) ? Catalog.getTieDyeCacheKey(colorDef.tieDyePattern) : (colorDef.id || 'rainbow_static'))
      : (colorDef.id || colorDef.primary);
    var key = matName + '__' + colorKey;
    if (recolorTexCache[key]) return recolorTexCache[key];
    if (colorDef.id === 'classic' || (!colorDef.isRainbow && colorDef.primary === '#4dd0e1')) return baseTex;
    try {
      var img = baseTex.image;
      var w = Math.min(256, img.width || 128);
      var h = Math.min(256, img.height || 128);
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      var imgData = ctx.getImageData(0, 0, w, h);
      var d = imgData.data;
      var isRainbow = Boolean(colorDef.isRainbow);
      var isObsidian = Boolean(colorDef.isObsidian);
      var prim = hexToRgb01(colorDef.primary);
      var belly = hexToRgb01(colorDef.belly);
      var tip = hexToRgb01(colorDef.tip);

      for (var i = 0; i < d.length; i += 4) {
        var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        var lum = 0.299 * r + 0.587 * g + 0.114 * b;
        var isTip = (r > 0.65 && g > 0.55 && b < 0.45 && (r - b) > 0.28);
        var nr, ng, nb;
        if (isRainbow) {
          // Neutral white/grayscale shading-only map so vertexColors carry pure tie-dye hues
          var v = Math.min(1, lum * 0.45 + 0.65);
          nr = v; ng = v; nb = v;
        } else if (isTip) {
          var tv = Math.min(1.1, lum * 1.1);
          nr = tip[0] * tv; ng = tip[1] * tv; nb = tip[2] * tv;
        } else if (matName === 'chao_belly' && lum > 0.68) {
          nr = belly[0] * (0.7 + lum * 0.35);
          ng = belly[1] * (0.7 + lum * 0.35);
          nb = belly[2] * (0.7 + lum * 0.35);
        } else if (isObsidian) {
          var darkLum = 0.22 + lum * 0.52;
          nr = prim[0] * darkLum; ng = prim[1] * darkLum; nb = prim[2] * darkLum;
        } else {
          var shade = 0.42 + lum * 0.78;
          nr = prim[0] * shade; ng = prim[1] * shade; nb = prim[2] * shade;
        }
        d[i] = Math.min(255, Math.max(0, Math.round(nr * 255)));
        d[i + 1] = Math.min(255, Math.max(0, Math.round(ng * 255)));
        d[i + 2] = Math.min(255, Math.max(0, Math.round(nb * 255)));
      }
      ctx.putImageData(imgData, 0, 0);
      var tex = new THREE.CanvasTexture(canvas);
      tex.flipY = baseTex.flipY;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = baseTex.wrapS;
      tex.wrapT = baseTex.wrapT;
      tex.needsUpdate = true;
      recolorTexCache[key] = tex;
      return tex;
    } catch {
      return isRainbowTieDye ? null : baseTex;
    }
  }

  // Paints seamless static 4-color tie-dye across unified Chao body space using vertex colors
  var tieDyeGeoCache = Object.create(null);
  function applyTieDyeVertexColorsToMesh(mesh, baseOffset, tieDyePattern) {
    if (!mesh || !mesh.geometry || !tieDyePattern || !Catalog.sampleTieDyeColor) return;
    var origGeo = mesh.userData.__origGeo || mesh.geometry;
    mesh.userData.__origGeo = origGeo;
    var ox = (baseOffset && baseOffset.x) || 0;
    var oy = (baseOffset && baseOffset.y) || 0;
    var oz = (baseOffset && baseOffset.z) || 0;
    var tdKey = (Catalog.getTieDyeCacheKey ? Catalog.getTieDyeCacheKey(tieDyePattern) : String(tieDyePattern.patternSeed || 0));
    var gKey = origGeo.uuid + '|' + tdKey + '|' + ox.toFixed(3) + ',' + oy.toFixed(3) + ',' + oz.toFixed(3);
    if (tieDyeGeoCache[gKey]) {
      mesh.geometry = tieDyeGeoCache[gKey];
      return;
    }
    var g = origGeo.clone();
    var pos = g.attributes.position;
    var count = pos.count;
    var colors = new Float32Array(count * 3);
    var bodyCy = 0.56;
    for (var i = 0; i < count; i++) {
      var bx = pos.getX(i) + ox;
      var by = pos.getY(i) + oy;
      var bz = pos.getZ(i) + oz;
      var rgb = Catalog.sampleTieDyeColor(tieDyePattern, bx, (by - bodyCy) * 0.88, bz);
      colors[i * 3] = rgb[0] / 255;
      colors[i * 3 + 1] = rgb[1] / 255;
      colors[i * 3 + 2] = rgb[2] / 255;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tieDyeGeoCache[gKey] = g;
    mesh.geometry = g;
  }

  function restoreMeshOriginalGeo(mesh) {
    if (mesh && mesh.userData.__origGeo && mesh.geometry !== mesh.userData.__origGeo) {
      mesh.geometry = mesh.userData.__origGeo;
    }
  }

  // ---- High-DPI Crisp Procedural Face Renderer (8 Legacy + 5 Vector Eye Styles x 8 Vector Mouth Styles) ----
  var FACE_CANVAS_W = 512;
  var FACE_CANVAS_H = 384;

  function resolveFaceSpec(exprId, eyeId, mouthId) {
    var safeEye = (Catalog && Catalog.sanitizeEyeId) ? Catalog.sanitizeEyeId(eyeId) : null;
    var safeMouth = (Catalog && Catalog.sanitizeMouthId) ? Catalog.sanitizeMouthId(mouthId) : null;
    var expr = exprId || 'medium_smile';
    if (safeEye || safeMouth) {
      var key = 'vec:' + (safeEye || '') + ':' + (safeMouth || '') + ':' + (safeEye && safeMouth ? '' : expr);
      return { key: key, mode: 'vector', expression: expr, eyeId: safeEye, mouthId: safeMouth };
    }
    return { key: 'legacy:' + expr, mode: 'legacy', expression: expr, eyeId: null, mouthId: null };
  }

  function drawVectorEye(ctx, cx, cy, side, eyeId) {
    var dir = side === 'left' ? 1 : -1;
    var ink = '#0c0f15';
    var irisBlue = '#145b82';

    if (eyeId === 'normal_blue_oval') {
      // Thick black outer border, thin crisp white inner rim, solid dark cyan-blue vertical iris oval
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 30, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 22, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irisBlue;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1.5, 16.5, 26.5, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (eyeId === 'flat_lid_blue') {
      // Upright rounded oval: ~35% white top, flat black lid line, ~50% cyan-blue band, ~15% white bottom rim
      var rx = 27;
      var ry = 36;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4);
      var lidY = cy - ry * 0.28;
      var botY = cy + ry * 0.70;
      ctx.fillStyle = irisBlue;
      ctx.fillRect(cx - rx - 2, lidY, rx * 2 + 4, botY - lidY);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(cx - rx - 4, lidY);
      ctx.lineTo(cx + rx + 4, lidY);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (eyeId === 'slanted_double_lid') {
      // Pure white ovals tilted gently inward-down (\ left, / right) with two parallel dark lid lines
      var angle = dir * 0.22;
      var sRx = 27;
      var sRy = 33;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, sRx, sRy, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-sRx - 2, -sRy - 2, sRx * 2 + 4, sRy * 2 + 4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-sRx - 4, -8);
      ctx.lineTo(sRx + 4, -8);
      ctx.moveTo(-sRx - 4, 8);
      ctx.lineTo(sRx + 4, 8);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(0, 0, sRx, sRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (eyeId === 'sharp_wedge') {
      // Slanted white oval with two crisp black lines converging to a sharp inward point (> left, < right)
      var wAngle = dir * 0.24;
      var wRx = 27;
      var wRy = 32;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(wAngle);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, wRx, wRy, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-wRx - 2, -wRy - 2, wRx * 2 + 4, wRy * 2 + 4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-dir * (wRx + 2), -14);
      ctx.lineTo(dir * (wRx * 0.56), 0);
      ctx.lineTo(-dir * (wRx + 2), 14);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(0, 0, wRx, wRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (eyeId === 'spiral_dizzy') {
      // Rounded upright white oval with crisp concentric inward-spiraling black swirl
      var dRx = 27;
      var dRy = 34;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(cx, cy, dRx, dRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      var maxT = Math.PI * 5.2;
      var steps = 48;
      for (var si = 0; si <= steps; si++) {
        var frac = si / steps;
        var ang = frac * maxT;
        var radX = (1 - frac * 0.92) * (dRx - 7);
        var radY = (1 - frac * 0.92) * (dRy - 8);
        var px = cx + Math.cos(ang) * radX;
        var py = cy + Math.sin(ang) * radY;
        if (si === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function drawVectorMouth(ctx, mouthId) {
    var ink = '#0c0f15';
    var redFill = '#e8453c';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (mouthId === 'none') return;

    if (mouthId === 'smile_v') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(112, 134);
      ctx.lineTo(128, 149);
      ctx.lineTo(144, 134);
      ctx.stroke();
      return;
    }

    if (mouthId === 'frown_caret') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(112, 149);
      ctx.lineTo(128, 134);
      ctx.lineTo(144, 149);
      ctx.stroke();
      return;
    }

    if (mouthId === 'oval_red_o') {
      ctx.fillStyle = redFill;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(128, 142, 14.5, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (mouthId === 'wide_smile_red') {
      ctx.fillStyle = redFill;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(84, 126);
      ctx.quadraticCurveTo(128, 132, 172, 126);
      ctx.quadraticCurveTo(166, 174, 128, 174);
      ctx.quadraticCurveTo(90, 174, 84, 126);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (mouthId === 'wide_frown_red') {
      ctx.fillStyle = redFill;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(84, 164);
      ctx.quadraticCurveTo(90, 120, 128, 120);
      ctx.quadraticCurveTo(166, 120, 172, 164);
      ctx.quadraticCurveTo(128, 156, 84, 164);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (mouthId === 'sharp_teeth_grin') {
      function traceGrinPath() {
        ctx.beginPath();
        ctx.moveTo(76, 128);
        ctx.quadraticCurveTo(128, 138, 180, 128);
        ctx.quadraticCurveTo(170, 172, 128, 172);
        ctx.quadraticCurveTo(86, 172, 76, 128);
        ctx.closePath();
      }
      ctx.save();
      traceGrinPath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      var tx0 = 76;
      var tx1 = 180;
      var peaks = 11;
      for (var ti = 0; ti <= peaks; ti++) {
        var frac = ti / peaks;
        var px = tx0 + (tx1 - tx0) * frac;
        var py = (ti % 2 === 0 ? 140 : 160) - Math.pow((frac - 0.5) * 2, 2) * 5;
        if (ti === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      traceGrinPath();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (mouthId === 'wavy_squiggle') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      var wx0 = 84;
      var wx1 = 172;
      var wSteps = 32;
      for (var wi = 0; wi <= wSteps; wi++) {
        var wf = wi / wSteps;
        var wx = wx0 + (wx1 - wx0) * wf;
        var wy = 142 + Math.sin(wf * Math.PI * 4.5) * 7.5;
        if (wi === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
  }

  function drawFaceCanvas(ctx, w, h, spec) {
    var width = w || FACE_CANVAS_W;
    var height = h || FACE_CANVAS_H;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.scale(width / 256, height / 192);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var s = (spec && typeof spec === 'object')
      ? resolveFaceSpec(spec.expression, spec.eyeId, spec.mouthId)
      : resolveFaceSpec(spec, null, null);

    function drawRoundEye(cx, cy, rx, ry, lookY) {
      ctx.fillStyle = '#0e1726';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // White sparkle highlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.25, cy - ry * 0.3 + (lookY || 0), rx * 0.34, ry * 0.24, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + rx * 0.3, cy + ry * 0.25, rx * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawHappyArcEye(cx, cy, arcW, dir) {
      ctx.strokeStyle = '#0e1726';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (dir === 'up') ctx.arc(cx, cy + 8, arcW, Math.PI * 1.15, Math.PI * 1.85);
      else ctx.arc(cx, cy - 8, arcW, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // Rosy cheeks for cheerful faces
    function drawCheeks(alpha) {
      ctx.fillStyle = 'rgba(255, 118, 158, ' + alpha + ')';
      ctx.beginPath(); ctx.ellipse(42, 118, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(214, 118, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (s.mode === 'vector') {
      if (s.eyeId) {
        drawVectorEye(ctx, 74, 82, 'left', s.eyeId);
        drawVectorEye(ctx, 182, 82, 'right', s.eyeId);
      } else {
        drawRoundEye(74, 82, 23, 30);
        drawRoundEye(182, 82, 23, 30);
      }
      if (s.mouthId) {
        drawVectorMouth(ctx, s.mouthId);
      } else {
        ctx.strokeStyle = '#0c0f15';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(128, 118, 24, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
      }
      ctx.restore();
      return s;
    }

    var id = s.expression || 'medium_smile';
    if (id === 'big_smile') {
      drawCheeks(0.55);
      drawHappyArcEye(74, 80, 26, 'up');
      drawHappyArcEye(182, 80, 26, 'up');
      // Big open joyful mouth
      ctx.fillStyle = '#d84365';
      ctx.strokeStyle = '#2d1620';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(86, 118);
      ctx.quadraticCurveTo(128, 108, 170, 118);
      ctx.quadraticCurveTo(164, 172, 128, 172);
      ctx.quadraticCurveTo(92, 172, 86, 118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff80ab';
      ctx.beginPath();
      ctx.ellipse(128, 156, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'medium_smile') {
      drawCheeks(0.45);
      drawRoundEye(74, 80, 23, 30);
      drawRoundEye(182, 80, 23, 30);
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(128, 114, 34, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
    } else if (id === 'small_smile') {
      drawCheeks(0.32);
      drawRoundEye(76, 82, 20, 26);
      drawRoundEye(180, 82, 20, 26);
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(128, 124, 18, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    } else if (id === 'neutral') {
      drawRoundEye(74, 82, 21, 25);
      drawRoundEye(182, 82, 21, 25);
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(106, 134);
      ctx.lineTo(150, 134);
      ctx.stroke();
    } else if (id === 'sad') {
      drawRoundEye(74, 88, 21, 26, 4);
      drawRoundEye(182, 88, 21, 26, 4);
      // Slanted brows
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(52, 54); ctx.lineTo(94, 42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(204, 54); ctx.lineTo(162, 42); ctx.stroke();
      // Little frown
      ctx.beginPath();
      ctx.arc(128, 158, 26, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    } else if (id === 'surprised') {
      drawCheeks(0.38);
      drawRoundEye(72, 76, 26, 33);
      drawRoundEye(184, 76, 26, 33);
      // Raised brows
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(72, 40, 20, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(184, 40, 20, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      // Cute "O" mouth
      ctx.fillStyle = '#e55d75';
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(128, 138, 17, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'confused') {
      drawRoundEye(74, 82, 23, 28);
      drawRoundEye(182, 84, 17, 20);
      // Asymmetric brows
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(48, 44); ctx.quadraticCurveTo(72, 32, 98, 48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(158, 56); ctx.lineTo(206, 52); ctx.stroke();
      // Wavy squiggle mouth
      ctx.beginPath();
      ctx.moveTo(96, 136);
      ctx.quadraticCurveTo(112, 124, 128, 138);
      ctx.quadraticCurveTo(144, 150, 160, 132);
      ctx.stroke();
    } else if (id === 'wink') {
      drawCheeks(0.5);
      drawRoundEye(74, 80, 23, 30);
      drawHappyArcEye(182, 84, 24, 'up');
      ctx.strokeStyle = '#1b1e29';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(128, 114, 30, Math.PI * 0.16, Math.PI * 0.84);
      ctx.stroke();
    } else if (id === 'singing') {
      drawCheeks(0.55);
      drawHappyArcEye(74, 80, 24, 'up');
      drawHappyArcEye(182, 80, 24, 'up');
      ctx.fillStyle = '#d84365';
      ctx.strokeStyle = '#2d1620';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(128, 136, 22, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff80ab';
      ctx.beginPath();
      ctx.ellipse(128, 150, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return s;
  }

  function getFaceTexture(exprId, eyeId, mouthId) {
    var spec = resolveFaceSpec(exprId, eyeId, mouthId);
    if (faceTexCache[spec.key]) return faceTexCache[spec.key];

    var canvas = document.createElement('canvas');
    canvas.width = FACE_CANVAS_W;
    canvas.height = FACE_CANVAS_H;
    var ctx = canvas.getContext('2d');
    drawFaceCanvas(ctx, FACE_CANVAS_W, FACE_CANVAS_H, spec);

    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    faceTexCache[spec.key] = tex;
    return tex;
  }

  // ---- Shared Reusable Floating Emotion-Ball Props (Yellow Black-Outlined Vector Sprites, Zero Emojis!) ----
  function getEmotionPropTexture(kind) {
    if (!kind || kind === 'none') return null;
    if (emotionPropTexCache[kind]) return emotionPropTexCache[kind];
    if (typeof document === 'undefined') return null;

    var size = 192;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var fillCol = '#ffeb3b';
    var shineCol = '#fff9c4';
    var ink = '#10141c';

    if (kind === 'question') {
      ctx.font = '900 144px "Arial Black", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 22;
      ctx.strokeStyle = ink;
      ctx.strokeText('?', 96, 102);
      ctx.fillStyle = fillCol;
      ctx.fillText('?', 96, 102);
    } else if (kind === 'exclamation') {
      ctx.font = '900 148px "Arial Black", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 22;
      ctx.strokeStyle = ink;
      ctx.strokeText('!', 96, 102);
      ctx.fillStyle = fillCol;
      ctx.fillText('!', 96, 102);
    } else if (kind === 'heart') {
      ctx.beginPath();
      ctx.moveTo(96, 152);
      ctx.bezierCurveTo(34, 114, 24, 62, 58, 42);
      ctx.bezierCurveTo(78, 30, 92, 46, 96, 58);
      ctx.bezierCurveTo(100, 46, 114, 30, 134, 42);
      ctx.bezierCurveTo(168, 62, 158, 114, 96, 152);
      ctx.closePath();
      ctx.lineWidth = 18;
      ctx.strokeStyle = ink;
      ctx.stroke();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.fillStyle = shineCol;
      ctx.beginPath();
      ctx.ellipse(66, 66, 10, 14, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'swirl') {
      var drawSpiral = function () {
        ctx.beginPath();
        var turns = Math.PI * 5.2;
        var steps = 56;
        for (var i = 0; i <= steps; i++) {
          var f = i / steps;
          var ang = f * turns;
          var r = 10 + f * 58;
          var x = 96 + Math.cos(ang) * r;
          var y = 96 + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      };
      drawSpiral();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 24;
      ctx.stroke();
      drawSpiral();
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = 11;
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    emotionPropTexCache[kind] = tex;
    return tex;
  }

  function getEmotionPropMaterial(kind) {
    if (!kind || kind === 'none') return null;
    if (emotionPropMatCache[kind]) return emotionPropMatCache[kind];
    var tex = getEmotionPropTexture(kind);
    if (!tex) return null;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    emotionPropMatCache[kind] = mat;
    return mat;
  }



  // Split a BufferGeometry into Left (x < 0) and Right (x >= 0) triangles in actor-normalized space
  function splitGeometryLeftRight(mesh, rootInverseMatrix, normScale, yOffset) {
    var src = mesh.geometry;
    if (!src || !src.attributes || !src.attributes.position) return null;
    mesh.updateWorldMatrix(true, false);
    var mat = new THREE.Matrix4().multiplyMatrices(rootInverseMatrix, mesh.matrixWorld);
    var posAttr = src.attributes.position;
    var normAttr = src.attributes.normal;
    var uvAttr = src.attributes.uv;
    var idxAttr = src.index;
    var count = idxAttr ? idxAttr.count : posAttr.count;
    if (count < 3) return null;

    var leftPos = [], leftNorm = [], leftUv = [];
    var rightPos = [], rightNorm = [], rightUv = [];
    var vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    var nMat = new THREE.Matrix3().getNormalMatrix(mat);
    var nTmp = new THREE.Vector3();

    function pushVert(idx, targetPos, targetNorm, targetUv, vOut) {
      vOut.set(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx)).applyMatrix4(mat);
      vOut.multiplyScalar(normScale);
      vOut.y += yOffset;
      targetPos.push(vOut.x, vOut.y, vOut.z);
      if (normAttr) {
        nTmp.set(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx)).applyMatrix3(nMat).normalize();
        targetNorm.push(nTmp.x, nTmp.y, nTmp.z);
      }
      if (uvAttr) targetUv.push(uvAttr.getX(idx), uvAttr.getY(idx));
    }

    for (var i = 0; i < count; i += 3) {
      var ia = idxAttr ? idxAttr.getX(i) : i;
      var ib = idxAttr ? idxAttr.getX(i + 1) : i + 1;
      var ic = idxAttr ? idxAttr.getX(i + 2) : i + 2;
      vA.set(posAttr.getX(ia), posAttr.getY(ia), posAttr.getZ(ia)).applyMatrix4(mat);
      vB.set(posAttr.getX(ib), posAttr.getY(ib), posAttr.getZ(ib)).applyMatrix4(mat);
      vC.set(posAttr.getX(ic), posAttr.getY(ic), posAttr.getZ(ic)).applyMatrix4(mat);
      var cx = (vA.x + vB.x + vC.x) / 3;
      if (cx < 0) {
        pushVert(ia, leftPos, leftNorm, leftUv, vA);
        pushVert(ib, leftPos, leftNorm, leftUv, vB);
        pushVert(ic, leftPos, leftNorm, leftUv, vC);
      } else {
        pushVert(ia, rightPos, rightNorm, rightUv, vA);
        pushVert(ib, rightPos, rightNorm, rightUv, vB);
        pushVert(ic, rightPos, rightNorm, rightUv, vC);
      }
    }

    function makeGeo(pArr, nArr, uArr) {
      if (pArr.length === 0) return null;
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
      if (nArr.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nArr, 3));
      else g.computeVertexNormals();
      if (uArr.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uArr, 2));
      g.computeBoundingBox();
      return g;
    }

    var lg = makeGeo(leftPos, leftNorm, leftUv);
    var rg = makeGeo(rightPos, rightNorm, rightUv);
    if (!lg || !rg) return null;
    return { left: lg, right: rg };
  }

  function convertWholeMeshToNormGeo(mesh, rootInverseMatrix, normScale, yOffset) {
    var src = mesh.geometry;
    if (!src || !src.attributes || !src.attributes.position) return null;
    mesh.updateWorldMatrix(true, false);
    var mat = new THREE.Matrix4().multiplyMatrices(rootInverseMatrix, mesh.matrixWorld);
    var g = src.clone();
    g.applyMatrix4(mat);
    g.scale(normScale, normScale, normScale);
    g.translate(0, yOffset, 0);
    g.computeBoundingBox();
    return g;
  }

  function loadChaoTemplate(url) {
    if (templatePromise) return templatePromise;
    var modelUrl = url || Catalog.CHAO_MODEL_URL || '../../models/sonic-the-hedgehog/chao.glb';
    templatePromise = new Promise(function (resolve, reject) {
      if (!window.GLTFLoader) {
        reject(new Error('GLTFLoader missing'));
        return;
      }
      var loader = new window.GLTFLoader();
      attachSpecGlossPlugin(loader);
      loader.load(
        modelUrl,
        function (gltf) {
          var rootScene = gltf.scene;
          rootScene.updateMatrixWorld(true);
          var box = new THREE.Box3();
          rootScene.traverse(function (child) {
            if (!child.isMesh) return;
            var matName = (child.material && child.material.name) || '';
            if (matName === 'ground' || /^Plane_8/i.test(child.name) || (child.parent && /^Plane_8/i.test(child.parent.name))) {
              child.visible = false;
              return;
            }
            if (matName === 'chao_dot' || /^Cube\.002_7/i.test(child.name) || (child.parent && /^Cube\.002_7/i.test(child.parent.name))) {
              child.visible = false;
              return;
            }
            box.expandByObject(child);
          });
          var size = new THREE.Vector3();
          box.getSize(size);
          var height = size.y > 0.05 ? size.y : 0.9;
          var targetHeight = 1.15;
          var normScale = targetHeight / height;
          var yOffset = -box.min.y * normScale;
          var rootInv = rootScene.matrixWorld.clone().invert();

          // Extract articulated part geometries (split left/right feet, arms, wings!)
          var parts = {};
          rootScene.traverse(function (child) {
            if (!child.isMesh || !child.visible) return;
            var matName = (child.material && child.material.name) || '';
            if (matName === 'chao_eyes') return; // Replaced by expressive procedural face texture!
            if (matName === 'chao_feet' || matName === 'chao_arm.L' || matName === 'chao_wings') {
              var pair = splitGeometryLeftRight(child, rootInv, normScale, yOffset);
              if (pair) {
                parts[matName] = { split: true, left: pair.left, right: pair.right, material: child.material };
                return;
              }
            }
            var geo = convertWholeMeshToNormGeo(child, rootInv, normScale, yOffset);
            if (geo) {
              parts[matName || child.name] = { split: false, geo: geo, material: child.material };
            }
          });

          templateData = {
            scene: rootScene,
            parts: parts,
            animations: gltf.animations || [],
            normScale: normScale,
            minY: box.min.y,
            yOffset: yOffset,
            isRigged: true,
          };
          console.info('[ChaoPlay] chao.glb loaded & articulated:', Object.keys(parts));
          resolve(templateData);
        },
        undefined,
        reject
      );
    });
    return templatePromise;
  }

  // Create a pivoted mesh group at the exact joint anchor
  function createPivotedGeoMesh(geo, material, pivotX, pivotY, pivotZ) {
    var pivot = new THREE.Group();
    pivot.position.set(pivotX, pivotY, pivotZ);
    var g = geo.clone();
    g.translate(-pivotX, -pivotY, -pivotZ);
    var mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    pivot.add(mesh);
    return { pivot: pivot, mesh: mesh };
  }

  function createChaoActor(chaoData) {
    var actor = new THREE.Group();
    actor.name = 'chao_actor_' + chaoData.id;
    actor.userData = { kind: 'chao', chaoId: chaoData.id };

    var pivot = new THREE.Group();
    pivot.name = 'chao_visual_pivot';
    actor.add(pivot);

    var attachGroup = new THREE.Group();
    attachGroup.name = 'chao_attachments';
    pivot.add(attachGroup);

    var outfitMount = new THREE.Group();
    outfitMount.name = 'chao_cup_outfit';
    pivot.add(outfitMount);

    var trophyMount = new THREE.Group();
    trophyMount.name = 'chao_trophy_mount';
    pivot.add(trophyMount);
    var medalMount = new THREE.Group();
    medalMount.name = 'chao_medal_mount';
    trophyMount.add(medalMount);
    var beltMount = new THREE.Group();
    beltMount.name = 'chao_belt_mount';
    trophyMount.add(beltMount);

    var hatMount = new THREE.Group();
    hatMount.name = 'chao_hat_mount';
    hatMount.position.set(0, 1.07, 0.01);
    pivot.add(hatMount);

    var evoMount = new THREE.Group();
    evoMount.name = 'chao_evo_mount';
    pivot.add(evoMount);

    var ballMount = new THREE.Group();
    ballMount.name = 'chao_ball_mount';
    ballMount.position.set(0, 1.48, 0.01);
    pivot.add(ballMount);

    var idlePropMount = new THREE.Group();
    idlePropMount.name = 'chao_idle_prop_mount';
    idlePropMount.position.set(0, 1.56, 0.04);
    idlePropMount.visible = false;
    pivot.add(idlePropMount);

    var idlePropSprite = (typeof THREE !== 'undefined' && THREE.Sprite)
      ? new THREE.Sprite()
      : null;
    if (idlePropSprite) {
      idlePropSprite.scale.set(0.56, 0.56, 1);
      idlePropMount.add(idlePropSprite);
    }

    var idleFxMount = new THREE.Group();
    idleFxMount.name = 'chao_idle_fx_mount';
    idleFxMount.visible = false;
    pivot.add(idleFxMount);

    // Lightweight per-actor pooled FX objects (reused across all idle anims, disposed on actor.dispose())
    var idleFxPool = {
      chillRing: null,
      tears: [],
      sparkles: [],
      dust: [],
    };
    if (typeof THREE !== 'undefined' && THREE.Mesh) {
      var chillGeo = new THREE.TorusGeometry(0.46, 0.032, 8, 22);
      var chillMat = new THREE.MeshBasicMaterial({ color: 0x81d4fa, transparent: true, opacity: 0.65, depthWrite: false });
      var chillRing = new THREE.Mesh(chillGeo, chillMat);
      chillRing.rotation.x = Math.PI * 0.5;
      chillRing.position.set(0, 0.52, 0);
      chillRing.visible = false;
      idleFxMount.add(chillRing);
      idleFxPool.chillRing = chillRing;

      var tearGeo = new THREE.SphereGeometry(0.045, 7, 7);
      var tearMat = new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.9, depthWrite: false });
      for (var ti = 0; ti < 4; ti++) {
        var tm = new THREE.Mesh(tearGeo, tearMat);
        tm.visible = false;
        idleFxMount.add(tm);
        idleFxPool.tears.push(tm);
      }

      var spkGeo = new THREE.OctahedronGeometry(0.055, 0);
      var spkMat = new THREE.MeshBasicMaterial({ color: 0xfff176, transparent: true, opacity: 0.95, depthWrite: false });
      for (var si = 0; si < 4; si++) {
        var sm = new THREE.Mesh(spkGeo, spkMat);
        sm.visible = false;
        idleFxMount.add(sm);
        idleFxPool.sparkles.push(sm);
      }

      var dstGeo = new THREE.SphereGeometry(0.068, 6, 6);
      var dstMat = new THREE.MeshBasicMaterial({ color: 0xd7ccc8, transparent: true, opacity: 0.72, depthWrite: false });
      for (var di = 0; di < 4; di++) {
        var dm = new THREE.Mesh(dstGeo, dstMat);
        dm.visible = false;
        idleFxMount.add(dm);
        idleFxPool.dust.push(dm);
      }
    }

    var classPropMount = new THREE.Group();
    classPropMount.name = 'chao_class_prop_mount';
    pivot.add(classPropMount);

    var thoughtMount = new THREE.Group();
    thoughtMount.name = 'chao_thought_mount';
    thoughtMount.position.set(0, 1.24, 0.05);
    thoughtMount.visible = false;
    pivot.add(thoughtMount);

    var eatMount = new THREE.Group();
    eatMount.name = 'chao_eat_mount';
    eatMount.position.set(0, 0.34, 0.44);
    eatMount.visible = false;
    pivot.add(eatMount);

    var cocoonMount = new THREE.Group();
    cocoonMount.name = 'chao_cocoon_mount';
    cocoonMount.visible = false;
    actor.add(cocoonMount);

    var shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 18),
      new THREE.MeshBasicMaterial({ color: 0x1e3a2f, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI * 0.5;
    shadowDisc.position.y = 0.018;
    actor.add(shadowDisc);

    var hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 1.55, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = 0.78;
    hitbox.userData = { kind: 'chao', chaoId: chaoData.id };
    actor.add(hitbox);

    var auraMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.03, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x80deea, transparent: true, opacity: 0.0, depthWrite: false })
    );
    auraMesh.rotation.x = Math.PI * 0.5;
    auraMesh.position.y = 0.06;
    actor.add(auraMesh);

    var tintedMaterials = [];
    var lastMorphMat = null;
    var limbPivots = {
      armL: null, armR: null,
      footL: null, footR: null,
      wingL: null, wingR: null,
      head: null, tail: null,
      body: null,
    };
    var faceMesh = null;
    var faceMat = null;
    // Single pooled face canvas + CanvasTexture per actor (zero per-swap allocations or leaks)
    var faceCanvas = null;
    var faceCtx = null;
    var faceTex = null;
    var currentFaceKey = '';
    function setActorFace(exprOverride, sourceData) {
      if (!faceMat || !faceCtx || !faceTex) return;
      var src = sourceData || chaoData || {};
      var spec;
      if (exprOverride && typeof exprOverride === 'object') {
        spec = resolveFaceSpec(src.expression || 'medium_smile', exprOverride.eyeId || null, exprOverride.mouthId || null);
      } else if (exprOverride) {
        spec = resolveFaceSpec(exprOverride, null, null);
      } else {
        spec = resolveFaceSpec(src.expression || 'medium_smile', src.eyeId || null, src.mouthId || null);
      }
      if (spec.key === currentFaceKey) return;
      drawFaceCanvas(faceCtx, FACE_CANVAS_W, FACE_CANVAS_H, spec);
      currentFaceKey = spec.key;
      faceTex.needsUpdate = true;
    }
    var bodyMeshes = [];

    if (templateData && templateData.parts) {
      var P = templateData.parts;
      var headBoxCenter = null;

      if (P.chao_belly) {
        var bEntry = createPivotedGeoMesh(P.chao_belly.geo, P.chao_belly.material, 0, 0.35, 0);
        limbPivots.body = bEntry.pivot;
        bEntry.mesh.userData.__matName = 'chao_belly';
        bEntry.mesh.userData.__baseMat = P.chao_belly.material;
        pivot.add(bEntry.pivot);
        bodyMeshes.push(bEntry.mesh);
        // Reparent wearable trophies & cup outfits under torso pivot so they scale/move with body morphs & animations
        limbPivots.body.add(trophyMount);
        trophyMount.position.set(0, -0.35, 0);
        limbPivots.body.add(outfitMount);
        outfitMount.position.set(0, -0.35, 0);
      }
      if (P.chao_head) {
        var hBox = P.chao_head.geo.boundingBox;
        headBoxCenter = new THREE.Vector3();
        hBox.getCenter(headBoxCenter);
        var hEntry = createPivotedGeoMesh(P.chao_head.geo, P.chao_head.material, 0, hBox.min.y + 0.06, 0);
        limbPivots.head = hEntry.pivot;
        hEntry.mesh.userData.__matName = 'chao_head';
        hEntry.mesh.userData.__baseMat = P.chao_head.material;
        pivot.add(hEntry.pivot);
        bodyMeshes.push(hEntry.mesh);

        // Curved front face decal mounted ON head pivot so expressions tilt & turn with the head!
        var headRadius = (hBox.max.z - hBox.min.z) * 0.5;
        var fGeo = new THREE.PlaneGeometry(0.46, 0.34, 8, 2);
        var fp = fGeo.attributes.position;
        for (var vi = 0; vi < fp.count; vi++) {
          var fx = fp.getX(vi);
          var fz = -Math.pow(fx / 0.32, 2) * 0.095;
          fp.setZ(vi, fz);
        }
        fGeo.computeVertexNormals();
        faceCanvas = document.createElement('canvas');
        faceCanvas.width = FACE_CANVAS_W;
        faceCanvas.height = FACE_CANVAS_H;
        faceCtx = faceCanvas.getContext('2d');
        faceTex = new THREE.CanvasTexture(faceCanvas);
        faceTex.colorSpace = THREE.SRGBColorSpace;
        faceMat = new THREE.MeshBasicMaterial({
          map: faceTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        setActorFace(null, chaoData);
        faceMesh = new THREE.Mesh(fGeo, faceMat);
        // Position cleanly on front (+Z) surface of the Chao's head
        var faceY = (headBoxCenter.y - (hBox.min.y + 0.06)) - 0.04;
        faceMesh.position.set(0, faceY, headRadius + 0.008);
        hEntry.pivot.add(faceMesh);
      }
      if (P.chao_tail) {
        var tBox = P.chao_tail.geo.boundingBox;
        var tEntry = createPivotedGeoMesh(P.chao_tail.geo, P.chao_tail.material, 0, (tBox.min.y + tBox.max.y) * 0.5, tBox.max.z - 0.03);
        limbPivots.tail = tEntry.pivot;
        tEntry.mesh.userData.__matName = 'chao_tail';
        tEntry.mesh.userData.__baseMat = P.chao_tail.material;
        pivot.add(tEntry.pivot);
        bodyMeshes.push(tEntry.mesh);
      }
      if (P.chao_feet && P.chao_feet.split) {
        var fLBox = P.chao_feet.left.boundingBox;
        var fRBox = P.chao_feet.right.boundingBox;
        var fLEntry = createPivotedGeoMesh(P.chao_feet.left, P.chao_feet.material, (fLBox.min.x + fLBox.max.x) * 0.5, fLBox.max.y - 0.02, 0);
        var fREntry = createPivotedGeoMesh(P.chao_feet.right, P.chao_feet.material, (fRBox.min.x + fRBox.max.x) * 0.5, fRBox.max.y - 0.02, 0);
        limbPivots.footL = fLEntry.pivot;
        limbPivots.footR = fREntry.pivot;
        fLEntry.mesh.userData.__matName = 'chao_feet'; fLEntry.mesh.userData.__baseMat = P.chao_feet.material;
        fREntry.mesh.userData.__matName = 'chao_feet'; fREntry.mesh.userData.__baseMat = P.chao_feet.material;
        pivot.add(fLEntry.pivot, fREntry.pivot);
        bodyMeshes.push(fLEntry.mesh, fREntry.mesh);
      }
      if (P['chao_arm.L'] && P['chao_arm.L'].split) {
        var aLBox = P['chao_arm.L'].left.boundingBox;
        var aRBox = P['chao_arm.L'].right.boundingBox;
        var aLEntry = createPivotedGeoMesh(P['chao_arm.L'].left, P['chao_arm.L'].material, aLBox.max.x - 0.02, aLBox.max.y - 0.04, 0);
        var aREntry = createPivotedGeoMesh(P['chao_arm.L'].right, P['chao_arm.L'].material, aRBox.min.x + 0.02, aRBox.max.y - 0.04, 0);
        limbPivots.armL = aLEntry.pivot;
        limbPivots.armR = aREntry.pivot;
        aLEntry.mesh.userData.__matName = 'chao_arm.L'; aLEntry.mesh.userData.__baseMat = P['chao_arm.L'].material;
        aREntry.mesh.userData.__matName = 'chao_arm.L'; aREntry.mesh.userData.__baseMat = P['chao_arm.L'].material;
        pivot.add(aLEntry.pivot, aREntry.pivot);
        bodyMeshes.push(aLEntry.mesh, aREntry.mesh);
      }
      if (P.chao_wings && P.chao_wings.split) {
        var wLBox = P.chao_wings.left.boundingBox;
        var wRBox = P.chao_wings.right.boundingBox;
        var wLEntry = createPivotedGeoMesh(P.chao_wings.left, P.chao_wings.material, wLBox.max.x - 0.02, (wLBox.min.y + wLBox.max.y) * 0.5, wLBox.max.z - 0.03);
        var wREntry = createPivotedGeoMesh(P.chao_wings.right, P.chao_wings.material, wRBox.min.x + 0.02, (wRBox.min.y + wRBox.max.y) * 0.5, wRBox.max.z - 0.03);
        limbPivots.wingL = wLEntry.pivot;
        limbPivots.wingR = wREntry.pivot;
        wLEntry.mesh.userData.__matName = 'chao_wings'; wLEntry.mesh.userData.__baseMat = P.chao_wings.material;
        wREntry.mesh.userData.__matName = 'chao_wings'; wREntry.mesh.userData.__baseMat = P.chao_wings.material;
        pivot.add(wLEntry.pivot, wREntry.pivot);
        bodyMeshes.push(wLEntry.mesh, wREntry.mesh);
      }
    }

    var animalSecParts = [];
    var headCenterLocalY = 0.28;
    var headSocket = null;
    var bodySocket = null;
    var handSocketL = null;
    var handSocketR = null;
    var footSocketL = null;
    var footSocketR = null;
    var tailSocket = null;
    var helperMorphHeadMount = null;
    var helperMorphBodyMount = null;

    if (limbPivots.head) {
      if (templateData && templateData.parts && templateData.parts.chao_head) {
        var hhBox = templateData.parts.chao_head.geo.boundingBox;
        var hhCenter = new THREE.Vector3();
        hhBox.getCenter(hhCenter);
        headCenterLocalY = hhCenter.y - (hhBox.min.y + 0.06);
      }
      headSocket = new THREE.Group();
      headSocket.name = 'chao_head_socket';
      headSocket.position.set(0, headCenterLocalY, 0);
      limbPivots.head.add(headSocket);
      helperMorphHeadMount = new THREE.Group();
      helperMorphHeadMount.name = 'chao_helper_morph_head';
      headSocket.add(helperMorphHeadMount);
    }
    if (limbPivots.body) {
      bodySocket = new THREE.Group();
      bodySocket.name = 'chao_body_socket';
      limbPivots.body.add(bodySocket);
      helperMorphBodyMount = new THREE.Group();
      helperMorphBodyMount.name = 'chao_helper_morph_body';
      bodySocket.add(helperMorphBodyMount);
    }
    if (limbPivots.armL) {
      handSocketL = new THREE.Group();
      handSocketL.name = 'chao_hand_socket_L';
      limbPivots.armL.add(handSocketL);
    }
    if (limbPivots.armR) {
      handSocketR = new THREE.Group();
      handSocketR.name = 'chao_hand_socket_R';
      limbPivots.armR.add(handSocketR);
    }
    if (limbPivots.footL) {
      footSocketL = new THREE.Group();
      footSocketL.name = 'chao_foot_socket_L';
      limbPivots.footL.add(footSocketL);
    }
    if (limbPivots.footR) {
      footSocketR = new THREE.Group();
      footSocketR.name = 'chao_foot_socket_R';
      limbPivots.footR.add(footSocketR);
    }
    if (limbPivots.tail) {
      tailSocket = new THREE.Group();
      tailSocket.name = 'chao_tail_socket';
      limbPivots.tail.add(tailSocket);
    }

    function applyAppearance(data) {
      var colorDef = Catalog.resolveColorData ? Catalog.resolveColorData(data) : (Catalog.CHAO_COLORS[data.colorId] || Catalog.CHAO_COLORS.classic);
      var alignDef = Catalog.ALIGNMENTS[data.alignment] || Catalog.ALIGNMENTS.neutral;
      var isRainbow = Boolean(colorDef && colorDef.isRainbow);
      var tieDyePattern = isRainbow ? colorDef.tieDyePattern : null;
      var helperId = data.helperInfluenceId || null;
      var morphSpec = (Attachments.getHelperMorphSpec && helperId) ? Attachments.getHelperMorphSpec(helperId) : null;
      if (tintedMaterials.length > 0) {
        tintedMaterials.forEach(function (oldMat) {
          if (oldMat && typeof oldMat.dispose === 'function') oldMat.dispose();
        });
      }
      tintedMaterials = [];
      if (lastMorphMat && typeof lastMorphMat.dispose === 'function') {
        lastMorphMat.dispose();
      }
      lastMorphMat = null;
      var helperSkinMat = null;

      bodyMeshes.forEach(function (mesh) {
        var matName = mesh.userData.__matName || '';
        var baseOrig = mesh.userData.__baseMat || mesh.material;
        var cloned = baseOrig.clone();
        if (baseOrig.map) {
          cloned.map = getRecoloredTexture(baseOrig.map, matName, colorDef);
        }
        var pRef = mesh.parent;
        if (isRainbow && tieDyePattern) {
          // Static seamless 4-color tie-dye over crisp white base via vertex colors
          applyTieDyeVertexColorsToMesh(mesh, pRef ? pRef.position : null, tieDyePattern);
          cloned.vertexColors = true;
          cloned.color = new THREE.Color(0xffffff);
        } else {
          restoreMeshOriginalGeo(mesh);
          cloned.vertexColors = false;
          cloned.color = new THREE.Color(0xffffff);
        }

        var baseRough = colorDef.isObsidian ? 0.34 : 0.72;
        var baseMetal = colorDef.isObsidian ? 0.38 : 0.04;
        if (morphSpec && morphSpec.roughness !== null && morphSpec.roughness !== undefined && !colorDef.isObsidian) {
          baseRough = morphSpec.roughness;
        }
        if (morphSpec && morphSpec.metalness !== null && morphSpec.metalness !== undefined && !colorDef.isObsidian) {
          baseMetal = morphSpec.metalness;
        }
        cloned.roughness = baseRough;
        cloned.metalness = baseMetal;

        if (colorDef.isObsidian) {
          cloned.emissive = new THREE.Color(colorDef.accent || '#ff5252');
          cloned.emissiveIntensity = 0.22;
        } else if (morphSpec && morphSpec.emissive) {
          cloned.emissive = new THREE.Color(morphSpec.emissive);
          cloned.emissiveIntensity = morphSpec.emissiveIntensity || 0.14;
        } else if (data.evolved && data.alignment === 'hero') {
          cloned.emissive = new THREE.Color('#fff59d');
          cloned.emissiveIntensity = 0.14;
        } else if (data.evolved && data.alignment === 'dark') {
          cloned.emissive = new THREE.Color('#8e24aa');
          cloned.emissiveIntensity = 0.2;
        } else {
          cloned.emissive = new THREE.Color(0x000000);
          cloned.emissiveIntensity = 0;
        }
        mesh.material = cloned;
        mesh.userData.kind = 'chao';
        mesh.userData.chaoId = data.id;
        tintedMaterials.push(cloned);
        if (matName === 'chao_head' || (!helperSkinMat && matName === 'chao_belly')) {
          helperSkinMat = cloned;
        }
      });

      // Subtle helper-inspired torso/limb proportion morphs
      if (limbPivots.body) {
        var ts = (morphSpec && morphSpec.torsoScale) ? morphSpec.torsoScale : [1, 1, 1];
        limbPivots.body.scale.set(ts[0], ts[1], ts[2]);
      }
      var armSc = (morphSpec && morphSpec.armScale) ? morphSpec.armScale : 1;
      var legSc = (morphSpec && morphSpec.legScale) ? morphSpec.legScale : 1;
      if (limbPivots.armL) limbPivots.armL.scale.setScalar(armSc);
      if (limbPivots.armR) limbPivots.armR.scale.setScalar(armSc);
      if (limbPivots.footL) limbPivots.footL.scale.setScalar(legSc);
      if (limbPivots.footR) limbPivots.footR.scale.setScalar(legSc);

      // Subtle helper-inspired skin-matched morph contours (head & body)
      if (helperMorphHeadMount) {
        while (helperMorphHeadMount.children.length > 0) helperMorphHeadMount.remove(helperMorphHeadMount.children[0]);
      }
      if (helperMorphBodyMount) {
        while (helperMorphBodyMount.children.length > 0) helperMorphBodyMount.remove(helperMorphBodyMount.children[0]);
      }
      if (helperId && helperSkinMat && Attachments.buildHelperMorphGroup) {
        // Use a non-textured skin material match so curved Tube/Extrude helper morphs shade cleanly with vertex colors or primary color
        var morphMat = helperSkinMat.clone();
        lastMorphMat = morphMat;
        morphMat.map = null;
        if (isRainbow && tieDyePattern) {
          morphMat.vertexColors = true;
          morphMat.color = new THREE.Color(0xffffff);
        } else {
          morphMat.vertexColors = false;
          morphMat.color = new THREE.Color(colorDef.primary || '#4dd0e1').multiplyScalar(0.88);
        }
        morphMat.needsUpdate = true;

        var hmHead = Attachments.buildHelperMorphGroup(helperId, 'head', morphMat);
        if (hmHead && helperMorphHeadMount) {
          if (isRainbow && tieDyePattern) {
            hmHead.updateMatrixWorld(true);
            var hBase = limbPivots.head ? limbPivots.head.position : { x: 0, y: 0.62, z: 0 };
            hmHead.children.forEach(function (child) {
              if (!child.isMesh || !child.geometry) return;
              var origG = child.geometry.clone();
              var pos = origG.attributes.position;
              var cols = new Float32Array(pos.count * 3);
              var v = new THREE.Vector3();
              child.updateMatrix();
              for (var vi = 0; vi < pos.count; vi++) {
                v.fromBufferAttribute(pos, vi).applyMatrix4(child.matrix);
                var rgb = Catalog.sampleTieDyeColor(tieDyePattern, v.x + hBase.x, (v.y + headCenterLocalY + hBase.y - 0.56) * 0.88, v.z + hBase.z);
                cols[vi * 3] = rgb[0] / 255;
                cols[vi * 3 + 1] = rgb[1] / 255;
                cols[vi * 3 + 2] = rgb[2] / 255;
              }
              origG.setAttribute('color', new THREE.BufferAttribute(cols, 3));
              child.geometry = origG;
            });
          }
          helperMorphHeadMount.add(hmHead);
        }

        var hmBody = Attachments.buildHelperMorphGroup(helperId, 'body', morphMat);
        if (hmBody && helperMorphBodyMount) {
          if (isRainbow && tieDyePattern) {
            var bBase = limbPivots.body ? limbPivots.body.position : { x: 0, y: 0.35, z: 0 };
            hmBody.children.forEach(function (child) {
              if (!child.isMesh || !child.geometry) return;
              var origG = child.geometry.clone();
              var pos = origG.attributes.position;
              var cols = new Float32Array(pos.count * 3);
              var v = new THREE.Vector3();
              child.updateMatrix();
              for (var vi = 0; vi < pos.count; vi++) {
                v.fromBufferAttribute(pos, vi).applyMatrix4(child.matrix);
                var rgb = Catalog.sampleTieDyeColor(tieDyePattern, v.x + bBase.x, (v.y + bBase.y - 0.56) * 0.88, v.z + bBase.z);
                cols[vi * 3] = rgb[0] / 255;
                cols[vi * 3 + 1] = rgb[1] / 255;
                cols[vi * 3 + 2] = rgb[2] / 255;
              }
              origG.setAttribute('color', new THREE.BufferAttribute(cols, 3));
              child.geometry = origG;
            });
          }
          helperMorphBodyMount.add(hmBody);
        }
      }

      if (faceMat) {
        setActorFace(null, data);
      }

      if (data.evolved) {
        auraMesh.material.color.set(alignDef.aura);
        auraMesh.material.opacity = 0.55;
      } else {
        auraMesh.material.opacity = 0.0;
      }

      // 5 Rig-Parented Animal attachment slots (zero floating/gaps across all animations!)
      while (attachGroup.children.length > 0) attachGroup.remove(attachGroup.children[0]);
      [headSocket, bodySocket, handSocketL, handSocketR, footSocketL, footSocketR, tailSocket].forEach(function (sock) {
        if (!sock) return;
        for (var si = sock.children.length - 1; si >= 0; si--) {
          var ch = sock.children[si];
          if (ch !== helperMorphHeadMount && ch !== helperMorphBodyMount) {
            sock.remove(ch);
          }
        }
      });
      animalSecParts = [];

      function registerSec(part) {
        if (part && part.userData && Array.isArray(part.userData.secParts)) {
          part.userData.secParts.forEach(function (sp) { animalSecParts.push(sp); });
        }
      }

      var atts = data.attachments || {};
      if (atts.head) {
        var headPart = Attachments.buildAnimalSlotMesh('head', atts.head);
        if (headPart) {
          registerSec(headPart);
          if (headSocket) headSocket.add(headPart);
          else { headPart.position.set(0, 0.96, 0.01); attachGroup.add(headPart); }
        }
      }
      if (atts.body) {
        var bodyPart = Attachments.buildAnimalSlotMesh('body', atts.body);
        if (bodyPart) {
          registerSec(bodyPart);
          if (bodySocket) bodySocket.add(bodyPart);
          else { bodyPart.position.set(0, 0.50, -0.02); attachGroup.add(bodyPart); }
        }
      }
      if (atts.hands) {
        if (handSocketL && handSocketR) {
          var hL = Attachments.buildAnimalSlotMesh('hands', atts.hands, -1);
          var hR = Attachments.buildAnimalSlotMesh('hands', atts.hands, 1);
          if (hL) { registerSec(hL); handSocketL.add(hL); }
          if (hR) { registerSec(hR); handSocketR.add(hR); }
        } else {
          var hPair = Attachments.buildAnimalSlotMesh('hands', atts.hands);
          if (hPair) { hPair.position.set(0, 0.45, 0.04); attachGroup.add(hPair); }
        }
      }
      if (atts.feet) {
        if (footSocketL && footSocketR) {
          var fL = Attachments.buildAnimalSlotMesh('feet', atts.feet, -1);
          var fR = Attachments.buildAnimalSlotMesh('feet', atts.feet, 1);
          if (fL) { registerSec(fL); footSocketL.add(fL); }
          if (fR) { registerSec(fR); footSocketR.add(fR); }
        } else {
          var fPair = Attachments.buildAnimalSlotMesh('feet', atts.feet);
          if (fPair) { fPair.position.set(0, 0.06, 0.06); attachGroup.add(fPair); }
        }
      }
      if (atts.tail) {
        var tailPart = Attachments.buildAnimalSlotMesh('tail', atts.tail);
        if (tailPart) {
          registerSec(tailPart);
          if (tailSocket) tailSocket.add(tailPart);
          else { tailPart.position.set(0, 0.24, -0.22); attachGroup.add(tailPart); }
        }
      }

      // Cup uniform outfit (if requested)
      while (outfitMount.children.length > 0) outfitMount.remove(outfitMount.children[0]);
      if (data.cupOutfit && Attachments.buildCupOutfitMesh) {
        var om = Attachments.buildCupOutfitMesh(data.cupOutfit);
        if (om) outfitMount.add(om);
      }

      // Hat slot (all 5 SA2-style hats slip down over the Chao's eyes!)
      while (hatMount.children.length > 0) hatMount.remove(hatMount.children[0]);
      if (data.hatId) {
        var hat = Attachments.buildHatMesh(data.hatId);
        if (hat) hatMount.add(hat);
      }
      var hatLayout = getHatLayout(data.hatId);
      hatMount.position.set(0, hatLayout.y, hatLayout.z);

      // Hide face decal cleanly when wearing any over-eyes hat
      if (faceMesh) {
        faceMesh.visible = !hatLayout.coversEyes;
      }

      // Evolved wings / horns
      while (evoMount.children.length > 0) evoMount.remove(evoMount.children[0]);
      if (data.evolved && Attachments.buildEvolutionAccents) {
        var evoAcc = Attachments.buildEvolutionAccents(data.alignment || 'neutral', true);
        if (evoAcc) evoMount.add(evoAcc);
      }

      // Wearable Master Cup Olympic Gold Medal & Grand Master Championship Belt
      // Mounted outside bodyMeshes/tintedMaterials so Rainbow Chao & animal parts NEVER tint them!
      var tr = data.trophies || {};
      var tt = data.trophyToggles || {};
      var showMedal = Boolean(tr.medal && tt.medal !== false);
      var showBelt = Boolean(tr.belt && tt.belt !== false);
      if (showMedal && medalMount.children.length === 0 && Attachments.buildOlympicMedalMesh) {
        medalMount.add(Attachments.buildOlympicMedalMesh());
      }
      medalMount.visible = showMedal;
      medalMount.position.z = (data.cupOutfit === 'track' || data.cupOutfit === 'karate') ? 0.08 : 0;
      if (showBelt && beltMount.children.length === 0 && Attachments.buildChampionshipBeltMesh) {
        beltMount.add(Attachments.buildChampionshipBeltMesh());
      }
      beltMount.visible = showBelt;
      beltMount.position.z = data.cupOutfit === 'swim' ? 0.14 : (data.cupOutfit ? 0.08 : 0);

      // Alignment head topper: neutral=yellow sphere, hero=golden halo, dark=red spiky ball
      while (ballMount.children.length > 0) {
        var oldBall = ballMount.children[0];
        ballMount.remove(oldBall);
        if (oldBall && oldBall.traverse) {
          var disposedGeos = new Set();
          var disposedMats = new Set();
          oldBall.traverse(function (obj) {
            if (obj.geometry && !disposedGeos.has(obj.geometry) && typeof obj.geometry.dispose === 'function') {
              disposedGeos.add(obj.geometry);
              obj.geometry.dispose();
            }
            if (obj.material) {
              var mList = Array.isArray(obj.material) ? obj.material : [obj.material];
              mList.forEach(function (m) {
                if (m && !disposedMats.has(m) && typeof m.dispose === 'function') {
                  disposedMats.add(m);
                  m.dispose();
                }
              });
            }
          });
        }
      }
      ballMount.add(Attachments.buildEmotionBall(data.alignment || 'neutral', Boolean(data.evolved), data.helperInfluenceId || null));
      ballMount.position.y = hatLayout.ballY;
    }

    function updateAnimalSecondaryMotion(dt, mode, moveFactor) {
      if (!animalSecParts.length) return;
      var active = mode === 'walk' || mode === 'run' || mode === 'run_in_place' || mode === 'fly' || mode === 'swim' || mode === 'swim_paddle' || mode === 'happy_dance' || mode === 'big_cheer';
      var spdMul = mode === 'fly' ? 1.8 : (mode === 'run' || mode === 'run_in_place') ? 1.65 : (mode === 'happy_dance' || mode === 'big_cheer') ? 1.55 : active ? 1.25 : 0.72;
      var stepDt = (typeof dt === 'number' && isFinite(dt)) ? Math.max(0, Math.min(0.1, dt)) : 0.016;
      state.secPhase = (state.secPhase || 0) + stepDt * spdMul;
      var ampMul = Math.max(0.45, moveFactor !== undefined ? moveFactor : (active ? 1.25 : 0.55));
      for (var i = 0; i < animalSecParts.length; i++) {
        var sp = animalSecParts[i];
        var ph = state.secPhase * sp.speed + sp.phase + state.phase;
        var w = Math.sin(ph);
        var a = sp.amp * ampMul;
        if (sp.type === 'ear') {
          sp.obj.rotation.x = sp.baseRotX + w * a * 0.85;
          sp.obj.rotation.z = sp.baseRotZ + w * a * 0.45 * (sp.side || 1);
        } else if (sp.type === 'wing') {
          sp.obj.rotation.y = sp.baseRotY + w * a * 1.15 * (sp.side || 1);
          sp.obj.rotation.z = sp.baseRotZ + Math.abs(w) * a * 0.45 * (sp.side || 1);
        } else if (sp.type === 'tail') {
          sp.obj.rotation.y = sp.baseRotY + w * a * 1.25;
          sp.obj.rotation.x = sp.baseRotX + Math.sin(state.secPhase * sp.speed * 0.5 + sp.phase) * a * 0.35;
        } else if (sp.type === 'fin' || sp.type === 'crest') {
          sp.obj.rotation.x = sp.baseRotX + w * a * 0.7;
          sp.obj.rotation.z = sp.baseRotZ + w * a * 0.35;
        } else if (sp.type === 'antenna') {
          sp.obj.rotation.x = sp.baseRotX + w * a * 0.75;
          sp.obj.rotation.z = sp.baseRotZ + Math.cos(ph) * a * 0.5;
        }
      }
    }

    applyAppearance(chaoData);

    var initColorDef = Catalog.resolveColorData ? Catalog.resolveColorData(chaoData) : (Catalog.CHAO_COLORS[chaoData.colorId] || Catalog.CHAO_COLORS.classic);
    var state = {
      id: chaoData.id,
      colorId: chaoData.colorId,
      isRainbow: Boolean(initColorDef && initColorDef.isRainbow),
      phase: Math.random() * Math.PI * 2,
      secPhase: 0,
      targetX: chaoData.homePos ? chaoData.homePos.x : 0,
      targetZ: chaoData.homePos ? chaoData.homePos.z : 1,
      wanderTimer: 1.5 + Math.random() * 2.5,
      hopVel: 0,
      hopY: 0,
      squash: 0,
      spinTimer: 0,
      bonkTimer: 0,
      eatTimer: 0,
      eatRockY: 0,
      eatExprPhase: '',
      eating: null, // { fruitId, duration, elapsed, lastBite, onCrumb, onCelebrate, onConsume, sourceMeta, nextCrumbTimer }
      aiState: 'idle',
      selected: false,
      swimming: false,
      climbState: null, // null | 'to_base' | 'climbing' | 'mantling' | 'top_pause' | 'gliding'
      climbTimer: 0,
      climbCooldown: 14 + Math.random() * 16,
      hue: Math.random(),
      currentMode: 'idle',
      moving: false,
      smoothSpeed: 0,
      walkPhase: Math.random() * Math.PI * 2,
      gaitWeight: 0,
      prevX: chaoData.homePos ? chaoData.homePos.x : 0,
      prevZ: chaoData.homePos ? chaoData.homePos.z : 1,
      handoff: null, // { phase: 'face'|'dance', timer, totalTimeout, helperX, helperZ, isFruit, onCrumb, onCelebrate, itemId, sourceMeta, onConsume }
      classReaction: null, // { phase: 'dance'|'think'|'class', timer, classId }
      activeClassPropId: null,
      classFxCooldown: 0,
      singFaceActive: false,
      idleClassCooldown: 7 + Math.random() * 10,
      idleAnim: null, // { id, def, elapsed, duration }
      lastIdleId: null,
      idleRollCooldown: 2.2 + Math.random() * 2.8,
      activeDrag: false,
      stuckTimer: 0,
      stuckX: chaoData.homePos ? chaoData.homePos.x : 0,
      stuckZ: chaoData.homePos ? chaoData.homePos.z : 1,
    };
    actor.position.set(state.targetX, 0, state.targetZ);

    function setClassPropVisible(classId) {
      if (state.activeClassPropId === classId) return;
      while (classPropMount.children.length > 0) classPropMount.remove(classPropMount.children[0]);
      state.activeClassPropId = classId || null;
      if (classId && Attachments && Attachments.buildClassroomProp) {
        var prop = Attachments.buildClassroomProp(classId);
        if (prop) classPropMount.add(prop);
      }
      var wantsSing = classId === 'choir';
      if (faceMat && wantsSing !== state.singFaceActive) {
        state.singFaceActive = wantsSing;
        setActorFace(wantsSing ? 'singing' : null, chaoData);
      }
    }

    function setThoughtVisible(show, elapsed) {
      if (show) {
        if (thoughtMount.children.length === 0 && Attachments && Attachments.createThoughtBubble) {
          thoughtMount.add(Attachments.createThoughtBubble());
        }
        thoughtMount.visible = true;
        thoughtMount.position.y = 1.24 + Math.sin((elapsed || 0) * 5.2) * 0.04;
      } else {
        thoughtMount.visible = false;
      }
    }

    function applyClassPose(classId, t) {
      resetLimbs();
      var s = Math.sin(t);
      var c = Math.cos(t);
      if (classId === 'band') {
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -1.25; limbPivots.armL.rotation.z = 0.25; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.25; limbPivots.armR.rotation.z = -0.25; }
        if (limbPivots.head) { limbPivots.head.rotation.x = -0.14 + Math.sin(t * 2) * 0.06; limbPivots.head.rotation.z = s * 0.1; }
        if (limbPivots.footL) limbPivots.footL.rotation.x = Math.max(0, s) * 0.35;
        if (limbPivots.footR) limbPivots.footR.rotation.x = Math.max(0, -s) * 0.35;
      } else if (classId === 'archeology') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -0.95 + s * 0.72; limbPivots.armR.rotation.z = 0.15; }
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.35;
        if (limbPivots.head) limbPivots.head.rotation.x = 0.26 + Math.max(0, s) * 0.12;
      } else if (classId === 'choir') {
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -0.95; limbPivots.armL.rotation.z = 0.2; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -0.95; limbPivots.armR.rotation.z = -0.2; }
        if (limbPivots.head) { limbPivots.head.rotation.x = -0.18 + Math.sin(t * 1.4) * 0.08; limbPivots.head.rotation.z = s * 0.12; }
        if (limbPivots.tail) limbPivots.tail.rotation.y = s * 0.3;
      } else if (classId === 'pe') {
        var lift = (s + 1) * 0.5;
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -1.1 - lift * 0.45; limbPivots.armL.rotation.z = -0.25; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.1 - lift * 0.45; limbPivots.armR.rotation.z = 0.25; }
        if (limbPivots.footL) limbPivots.footL.rotation.z = -lift * 0.22;
        if (limbPivots.footR) limbPivots.footR.rotation.z = lift * 0.22;
      } else if (classId === 'drama') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.15; limbPivots.armR.rotation.z = 0.1 + s * 0.12; }
        if (limbPivots.armL) { limbPivots.armL.rotation.z = -1.25; limbPivots.armL.rotation.x = -0.2; }
        if (limbPivots.head) { limbPivots.head.rotation.x = Math.max(0, s) * 0.28; limbPivots.head.rotation.y = c * 0.16; }
      } else if (classId === 'history') {
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -1.05; limbPivots.armL.rotation.z = 0.18; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.15; limbPivots.armR.rotation.z = -0.05 + s * 0.18; }
        if (limbPivots.head) { limbPivots.head.rotation.x = 0.14; limbPivots.head.rotation.y = s * 0.18; }
      } else if (classId === 'science') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.15; limbPivots.armR.rotation.z = 0.1 + s * 0.18; }
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.4;
        if (limbPivots.head) limbPivots.head.rotation.z = -0.1 + s * 0.06;
      } else if (classId === 'smithing' || classId === 'woodcutting') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.35 + Math.max(0, s) * 1.1; }
        if (limbPivots.armL) { limbPivots.armL.rotation.z = -0.42; limbPivots.armL.rotation.x = -0.2; }
        if (limbPivots.head) limbPivots.head.rotation.x = 0.1 + Math.max(0, s) * 0.14;
      } else if (classId === 'farming') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.05; limbPivots.armR.rotation.z = 0.1 + s * 0.18; }
        if (limbPivots.head) limbPivots.head.rotation.x = 0.16;
      } else if (classId === 'baking') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.05 + s * 0.16; limbPivots.armR.rotation.z = c * 0.18; }
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -0.82; limbPivots.armL.rotation.z = 0.18; }
        if (limbPivots.head) limbPivots.head.rotation.x = 0.16;
      } else if (classId === 'fishing') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.05 + s * 0.14; }
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -0.6; }
        if (limbPivots.head) limbPivots.head.rotation.x = -0.05 + s * 0.08;
      } else if (classId === 'weaving') {
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -1.0; limbPivots.armL.rotation.z = 0.2 + s * 0.2; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.0; limbPivots.armR.rotation.z = -0.2 + s * 0.2; }
      } else if (classId === 'tailoring') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.1; limbPivots.armR.rotation.z = -0.05 + s * 0.12; }
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -1.05; limbPivots.armL.rotation.z = 0.22; }
      } else if (classId === 'jestering') {
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -0.9 + s * 0.4; limbPivots.armL.rotation.z = -0.35; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -0.9 - s * 0.4; limbPivots.armR.rotation.z = 0.35; }
        if (limbPivots.head) limbPivots.head.rotation.z = s * 0.12;
      } else if (classId === 'cooking') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.05 - Math.max(0, s) * 0.35; }
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.35;
        if (limbPivots.head) limbPivots.head.rotation.x = -0.08 + s * 0.1;
      } else if (classId === 'painting') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.1 + c * 0.12; limbPivots.armR.rotation.z = s * 0.2; }
        if (limbPivots.head) { limbPivots.head.rotation.y = 0.2; limbPivots.head.rotation.z = s * 0.08; }
      }
      if (classPropMount.children[0] && Attachments && Attachments.animateClassroomProp) {
        Attachments.animateClassroomProp(classPropMount.children[0], classId, t);
      }
    }

    function resetLimbs() {
      if (limbPivots.armL) limbPivots.armL.rotation.set(0, 0, 0);
      if (limbPivots.armR) limbPivots.armR.rotation.set(0, 0, 0);
      if (limbPivots.footL) limbPivots.footL.rotation.set(0, 0, 0);
      if (limbPivots.footR) limbPivots.footR.rotation.set(0, 0, 0);
      if (limbPivots.wingL) limbPivots.wingL.rotation.set(0, 0, 0);
      if (limbPivots.wingR) limbPivots.wingR.rotation.set(0, 0, 0);
      if (limbPivots.head) limbPivots.head.rotation.set(0, 0, 0);
      if (limbPivots.tail) limbPivots.tail.rotation.set(0, 0, 0);
    }

    // Apply rich articulated limb animation for any garden, cup, or clinic activity
    function applyLimbPose(mode, t, gaitW) {
      resetLimbs();
      var s = Math.sin(t);
      var c = Math.cos(t);
      var w = typeof gaitW === 'number' ? Math.max(0, Math.min(1, gaitW)) : 1;

      if (mode === 'walk' || mode === 'run' || mode === 'run_in_place') {
        var fast = mode === 'run' || mode === 'run_in_place';
        var amp = (fast ? 0.96 : 0.80) * w;
        var idleWave = Math.sin(t * 0.45) * 0.05 * (1 - w);
        if (limbPivots.footL) limbPivots.footL.rotation.x = s * amp;
        if (limbPivots.footR) limbPivots.footR.rotation.x = -s * amp;
        if (limbPivots.armL) {
          limbPivots.armL.rotation.x = -s * amp * 1.15;
          limbPivots.armL.rotation.z = -0.16 - 0.08 * w + idleWave;
        }
        if (limbPivots.armR) {
          limbPivots.armR.rotation.x = s * amp * 1.15;
          limbPivots.armR.rotation.z = 0.16 + 0.08 * w - idleWave;
        }
        if (limbPivots.wingL) limbPivots.wingL.rotation.y = Math.sin(t * 2) * (0.10 + 0.22 * w);
        if (limbPivots.wingR) limbPivots.wingR.rotation.y = -Math.sin(t * 2) * (0.10 + 0.22 * w);
        if (limbPivots.tail) limbPivots.tail.rotation.y = s * (0.16 + 0.24 * w);
        if (limbPivots.head) limbPivots.head.rotation.z = s * 0.08 * w;
      } else if (mode === 'happy_dance') {
        var dBeat = Math.sin(t * 1.65);
        var dPop = Math.abs(Math.sin(t * 1.65));
        if (limbPivots.armL) {
          limbPivots.armL.rotation.z = -1.65 - Math.max(0, dBeat) * 0.65;
          limbPivots.armL.rotation.x = -0.25 + dBeat * 0.28;
        }
        if (limbPivots.armR) {
          limbPivots.armR.rotation.z = 1.65 + Math.max(0, -dBeat) * 0.65;
          limbPivots.armR.rotation.x = -0.25 - dBeat * 0.28;
        }
        if (limbPivots.footL) limbPivots.footL.rotation.x = dBeat * 0.42;
        if (limbPivots.footR) limbPivots.footR.rotation.x = -dBeat * 0.42;
        if (limbPivots.wingL) limbPivots.wingL.rotation.z = -0.25 + dPop * 0.45;
        if (limbPivots.wingR) limbPivots.wingR.rotation.z = 0.25 - dPop * 0.45;
        if (limbPivots.head) {
          limbPivots.head.rotation.z = dBeat * 0.2;
          limbPivots.head.rotation.y = Math.sin(t * 0.85) * 0.18;
        }
        if (limbPivots.tail) limbPivots.tail.rotation.y = dBeat * 0.52;
      } else if (mode === 'eat_fruit') {
        var chew = Math.sin(t * 2.2);
        var lift = (Math.sin(t * 1.2) + 1) * 0.5;
        if (limbPivots.armL) {
          limbPivots.armL.rotation.x = -1.05 - lift * 0.48;
          limbPivots.armL.rotation.z = 0.24;
        }
        if (limbPivots.armR) {
          limbPivots.armR.rotation.x = -1.05 - (1 - lift * 0.35) * 0.48;
          limbPivots.armR.rotation.z = -0.24;
        }
        if (limbPivots.head) {
          limbPivots.head.rotation.x = 0.12 + chew * 0.18;
          limbPivots.head.rotation.z = Math.sin(t * 1.1) * 0.08;
        }
        if (limbPivots.footL) limbPivots.footL.rotation.x = Math.sin(t * 1.2) * 0.18;
        if (limbPivots.footR) limbPivots.footR.rotation.x = -Math.sin(t * 1.2) * 0.18;
        if (limbPivots.tail) limbPivots.tail.rotation.y = chew * 0.32;
      } else if (mode === 'swim' || mode === 'swim_paddle') {
        // Horizontal swimming stroke & alternating kicks!
        if (limbPivots.armL) { limbPivots.armL.rotation.x = s * 1.15 - 0.5; limbPivots.armL.rotation.z = -0.35 - Math.abs(c) * 0.3; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -s * 1.15 - 0.5; limbPivots.armR.rotation.z = 0.35 + Math.abs(c) * 0.3; }
        if (limbPivots.footL) limbPivots.footL.rotation.x = c * 0.65 + 0.35;
        if (limbPivots.footR) limbPivots.footR.rotation.x = -c * 0.65 + 0.35;
        if (limbPivots.wingL) limbPivots.wingL.rotation.y = s * 0.35;
        if (limbPivots.wingR) limbPivots.wingR.rotation.y = -s * 0.35;
        if (limbPivots.head) limbPivots.head.rotation.x = -0.35;
        if (limbPivots.tail) limbPivots.tail.rotation.y = Math.sin(t * 1.5) * 0.4;
      } else if (mode === 'fly') {
        var flap = Math.sin(t * 2.1);
        if (limbPivots.wingL) limbPivots.wingL.rotation.z = -0.35 + flap * 0.9;
        if (limbPivots.wingR) limbPivots.wingR.rotation.z = 0.35 - flap * 0.9;
        if (limbPivots.armL) { limbPivots.armL.rotation.z = -0.85 + flap * 0.35; limbPivots.armL.rotation.x = -0.2; }
        if (limbPivots.armR) { limbPivots.armR.rotation.z = 0.85 - flap * 0.35; limbPivots.armR.rotation.x = -0.2; }
        if (limbPivots.footL) limbPivots.footL.rotation.x = 0.45 + Math.sin(t) * 0.14;
        if (limbPivots.footR) limbPivots.footR.rotation.x = 0.45 - Math.sin(t) * 0.14;
        if (limbPivots.head) limbPivots.head.rotation.x = -0.18;
      } else if (mode === 'fight') {
        // Energetic karate punches & defensive stance!
        var punch = Math.max(0, Math.sin(t * 1.8));
        var punchR = Math.max(0, Math.sin(t * 1.8 + Math.PI));
        if (limbPivots.armL) { limbPivots.armL.rotation.x = -1.15 - punch * 0.85; limbPivots.armL.rotation.z = -0.15; }
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.15 - punchR * 0.85; limbPivots.armR.rotation.z = 0.15; }
        if (limbPivots.footL) limbPivots.footL.rotation.x = s * 0.5;
        if (limbPivots.footR) limbPivots.footR.rotation.x = -s * 0.5;
        if (limbPivots.head) limbPivots.head.rotation.y = s * 0.14;
      } else if (mode === 'climb') {
        if (limbPivots.armL) limbPivots.armL.rotation.x = -1.4 + s * 0.5;
        if (limbPivots.armR) limbPivots.armR.rotation.x = -1.4 - s * 0.5;
        if (limbPivots.footL) limbPivots.footL.rotation.x = -s * 0.55;
        if (limbPivots.footR) limbPivots.footR.rotation.x = s * 0.55;
      } else if (mode === 'look_around') {
        if (limbPivots.head) {
          limbPivots.head.rotation.y = Math.sin(t * 0.55) * 0.52;
          limbPivots.head.rotation.z = Math.sin(t * 0.8) * 0.1;
        }
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.22;
        if (limbPivots.armR) limbPivots.armR.rotation.z = 0.22;
        if (limbPivots.tail) limbPivots.tail.rotation.y = Math.sin(t) * 0.22;
      } else if (mode === 'think') {
        if (limbPivots.armR) { limbPivots.armR.rotation.x = -1.35; limbPivots.armR.rotation.z = -0.35; }
        if (limbPivots.head) { limbPivots.head.rotation.z = 0.22; limbPivots.head.rotation.x = -0.14; }
        if (limbPivots.tail) limbPivots.tail.rotation.y = Math.sin(t * 0.7) * 0.12;
      } else if (mode === 'stomp' || mode === 'grumpy_stomp') {
        var stp = Math.abs(Math.sin(t * 1.4));
        if (limbPivots.footL) limbPivots.footL.rotation.x = -stp * 0.65;
        if (limbPivots.footR) limbPivots.footR.rotation.x = (1 - stp) * -0.5;
        if (limbPivots.armL) { limbPivots.armL.rotation.z = -0.65; limbPivots.armL.rotation.x = -0.3; }
        if (limbPivots.armR) { limbPivots.armR.rotation.z = 0.65; limbPivots.armR.rotation.x = -0.3; }
        if (limbPivots.head) limbPivots.head.rotation.x = mode === 'grumpy_stomp' ? 0.18 : 0.05;
      } else if (mode === 'wave') {
        if (limbPivots.armR) { limbPivots.armR.rotation.z = 2.15 + Math.sin(t * 2.2) * 0.4; }
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.25;
        if (limbPivots.head) limbPivots.head.rotation.z = -0.12;
        if (limbPivots.tail) limbPivots.tail.rotation.y = Math.sin(t * 1.8) * 0.35;
      } else if (mode === 'big_cheer') {
        if (limbPivots.armL) limbPivots.armL.rotation.z = -2.25 - Math.abs(Math.sin(t * 1.6)) * 0.25;
        if (limbPivots.armR) limbPivots.armR.rotation.z = 2.25 + Math.abs(Math.sin(t * 1.6)) * 0.25;
        if (limbPivots.wingL) limbPivots.wingL.rotation.z = -0.4 + Math.sin(t * 2.5) * 0.4;
        if (limbPivots.wingR) limbPivots.wingR.rotation.z = 0.4 - Math.sin(t * 2.5) * 0.4;
        if (limbPivots.tail) limbPivots.tail.rotation.y = Math.sin(t * 2.4) * 0.45;
      } else if (mode === 'flex_pose') {
        if (limbPivots.armL) { limbPivots.armL.rotation.z = -1.65; limbPivots.armL.rotation.x = -0.5 + Math.sin(t) * 0.1; }
        if (limbPivots.armR) { limbPivots.armR.rotation.z = 1.65; limbPivots.armR.rotation.x = -0.5 + Math.sin(t) * 0.1; }
        if (limbPivots.head) limbPivots.head.rotation.y = Math.sin(t * 0.7) * 0.2;
      } else if (mode === 'victory_spin') {
        if (limbPivots.armL) limbPivots.armL.rotation.z = -1.8;
        if (limbPivots.armR) limbPivots.armR.rotation.z = 1.8;
        if (limbPivots.wingL) limbPivots.wingL.rotation.y = 0.35;
        if (limbPivots.wingR) limbPivots.wingR.rotation.y = -0.35;
      } else {
        // Gentle breathing idle
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.15 + Math.sin(t * 0.8) * 0.06;
        if (limbPivots.armR) limbPivots.armR.rotation.z = 0.15 - Math.sin(t * 0.8) * 0.06;
        if (limbPivots.tail) limbPivots.tail.rotation.y = Math.sin(t * 0.9) * 0.18;
        if (limbPivots.wingL) limbPivots.wingL.rotation.y = Math.sin(t * 0.8) * 0.1;
        if (limbPivots.wingR) limbPivots.wingR.rotation.y = -Math.sin(t * 0.8) * 0.1;
      }
    }

    function hideAllIdleFx() {
      idleFxMount.visible = false;
      if (idleFxPool.chillRing) idleFxPool.chillRing.visible = false;
      for (var i = 0; i < idleFxPool.tears.length; i++) idleFxPool.tears[i].visible = false;
      for (var j = 0; j < idleFxPool.sparkles.length; j++) idleFxPool.sparkles[j].visible = false;
      for (var k = 0; k < idleFxPool.dust.length; k++) idleFxPool.dust[k].visible = false;
    }

    function updateIdleFxVisuals(fxKind, t) {
      if (!fxKind || fxKind === 'none') {
        hideAllIdleFx();
        return;
      }
      idleFxMount.visible = true;
      if (idleFxPool.chillRing) {
        if (fxKind === 'water_chill') {
          idleFxPool.chillRing.visible = true;
          var pulse = 1 + Math.sin(t * Math.PI * 10) * 0.08;
          idleFxPool.chillRing.scale.set(pulse, pulse, 1);
          idleFxPool.chillRing.position.y = 0.48 + Math.sin(t * Math.PI * 6) * 0.03;
          idleFxPool.chillRing.material.opacity = 0.45 + Math.sin(t * Math.PI * 4) * 0.18;
        } else {
          idleFxPool.chillRing.visible = false;
        }
      }
      for (var i = 0; i < idleFxPool.tears.length; i++) {
        var tm = idleFxPool.tears[i];
        if (fxKind === 'teardrops') {
          tm.visible = true;
          var phase = (t * 2.6 + i * 0.25) % 1;
          var side = (i % 2 === 0) ? -1 : 1;
          tm.position.set(side * (0.20 + phase * 0.16), 0.86 - phase * 0.56, 0.24);
          tm.scale.setScalar(1 - phase * 0.45);
        } else {
          tm.visible = false;
        }
      }
      for (var j = 0; j < idleFxPool.sparkles.length; j++) {
        var sm = idleFxPool.sparkles[j];
        if (fxKind === 'sparkle') {
          sm.visible = true;
          var sPhase = (t * 1.9 + j * 0.25) % 1;
          var sAng = j * (Math.PI * 0.5) + t * 2.2;
          sm.position.set(Math.cos(sAng) * 0.56, 0.52 + sPhase * 0.92, Math.sin(sAng) * 0.42);
          sm.rotation.y = t * 5;
          sm.scale.setScalar(0.55 + Math.sin(sPhase * Math.PI) * 0.75);
        } else {
          sm.visible = false;
        }
      }
      for (var k = 0; k < idleFxPool.dust.length; k++) {
        var dm = idleFxPool.dust[k];
        if (fxKind === 'dust') {
          dm.visible = true;
          var dPhase = (t * 2.4 + k * 0.25) % 1;
          var dSide = (k % 2 === 0) ? -1 : 1;
          dm.position.set(dSide * (0.26 + dPhase * 0.34), 0.10 + dPhase * 0.28, (k < 2 ? 0.18 : -0.18));
          dm.scale.setScalar(0.5 + dPhase * 0.85);
        } else {
          dm.visible = false;
        }
      }
    }

    function cancelIdleAnim() {
      var hadIdle = Boolean(state.idleAnim);
      state.idleAnim = null;
      idlePropMount.visible = false;
      idlePropMount.position.set(0, getHatLayout(chaoData.hatId).ballY, 0.04);
      idlePropMount.rotation.set(0, 0, 0);
      ballMount.visible = true;
      hideAllIdleFx();
      if (hadIdle) {
        resetLimbs();
        pivot.position.set(0, state.hopY || 0, 0);
        pivot.rotation.set(0, 0, 0);
        if (faceMat && !state.eating) {
          setActorFace(state.singFaceActive ? 'singing' : null, chaoData);
        }
        if (state.aiState === 'idle_anim') state.aiState = 'idle';
      }
      return hadIdle;
    }

    function playIdleAnim(animId) {
      if (state.eating || state.climbState || state.handoff || state.swimming || state.activeDrag) return false;
      var def = Catalog && Catalog.CHAO_IDLE_ANIM_MAP ? Catalog.CHAO_IDLE_ANIM_MAP[animId] : null;
      if (!def) return false;
      cancelClassReaction();
      cancelIdleAnim();
      state.idleAnim = {
        id: def.id,
        def: def,
        elapsed: 0,
        duration: def.duration || 2.8,
      };
      state.lastIdleId = def.id;
      state.aiState = 'idle_anim';
      if (def.faceOverride && faceMat && (!faceMesh || faceMesh.visible)) {
        setActorFace(def.faceOverride, chaoData);
      }
      if (def.ballProp && def.ballProp !== 'none') {
        var propMat = getEmotionPropMaterial(def.ballProp);
        if (idlePropSprite && propMat) {
          idlePropSprite.material = propMat;
          idlePropMount.visible = true;
          ballMount.visible = false;
        }
      } else {
        idlePropMount.visible = false;
        ballMount.visible = true;
      }
      updateIdleFxVisuals(def.fx, 0);
      return true;
    }

    function cancelClassReaction() {
      if (state.classReaction) {
        state.classReaction = null;
        setClassPropVisible(null);
        setThoughtVisible(false);
        state.wanderTimer = 1.6;
      }
    }

    var CHAO_RADIUS = 0.44;
    var EAT_DURATION = 3.0;
    var EAT_BITE_SCALES = [1.0, 0.74, 0.48, 0.22];

    function disposeObjectTree(obj) {
      if (!obj) return;
      obj.traverse(function (child) {
        if (child.geometry && typeof child.geometry.dispose === 'function') {
          child.geometry.dispose();
        }
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach(function (m) { if (m && typeof m.dispose === 'function') m.dispose(); });
          } else if (typeof child.material.dispose === 'function') {
            child.material.dispose();
          }
        }
      });
    }

    function clearEatMount() {
      while (eatMount.children.length > 0) {
        var oldChild = eatMount.children[0];
        eatMount.remove(oldChild);
        disposeObjectTree(oldChild);
      }
      eatMount.visible = false;
      eatMount.scale.setScalar(1);
    }

    function attachEatingBerry(fruitId) {
      clearEatMount();
      var mesh = buildDeliveryItemMesh('fruit', fruitId || 'berry');
      mesh.scale.setScalar(0.62);
      eatMount.add(mesh);
      eatMount.visible = true;
      eatMount.scale.setScalar(1.0);
    }

    function restoreBaseFace() {
      state.eatExprPhase = '';
      if (faceMat) {
        setActorFace(state.singFaceActive ? 'singing' : null, chaoData);
      }
    }

    function beginEatingState(fruitId, onCrumb, onCelebrate, options) {
      var opts = options || {};
      // Cancel ground approach if heading to rock; if perched on rock top, stay perched while eating!
      if (state.climbState === 'to_base') {
        state.climbState = null;
        state.climbTimer = 0;
      }
      if (state.climbState === 'top_pause' || state.climbState === 'climbing' || state.climbState === 'mantling') {
        state.eatRockY = actor.position.y;
      } else {
        state.eatRockY = 0;
      }
      cancelClassReaction();
      cancelIdleAnim();
      state.handoff = null;
      state.bonkTimer = 0;
      state.spinTimer = 0;
      state.eatTimer = EAT_DURATION;
      state.aiState = 'eating';
      state.eatExprPhase = '';
      var fId = fruitId || opts.itemId || 'berry';
      state.eating = {
        fruitId: fId,
        duration: EAT_DURATION,
        elapsed: 0,
        lastBite: 0,
        onCrumb: typeof onCrumb === 'function' ? onCrumb : null,
        onCelebrate: typeof onCelebrate === 'function' ? onCelebrate : null,
        onConsume: typeof opts.onConsume === 'function' ? opts.onConsume : null,
        sourceMeta: opts.sourceMeta || null,
        nextCrumbTimer: 0.22,
      };
      attachEatingBerry(fId);
      if (!state.climbState && state.hopY <= 0.08) state.hopVel = 1.6;
      state.squash = 0.20;
    }

    function steerAroundObstacles(curX, curZ, tgtX, tgtZ, obstacles, bounds, bodyR) {
      var r = bodyR || CHAO_RADIUS;
      var sx = tgtX - curX;
      var sz = tgtZ - curZ;
      var segLen = Math.hypot(sx, sz);
      if (segLen < 0.001) return { x: tgtX, z: tgtZ, detoured: false };
      var dirX = sx / segLen;
      var dirZ = sz / segLen;
      var bestHit = null;
      var bestAlong = segLen;
      for (var i = 0; i < obstacles.length; i++) {
        var ob = obstacles[i];
        var clearR = ob.soft ? (ob.r + r * 0.85) : (ob.r + r + 0.12);
        var ox = ob.x - curX;
        var oz = ob.z - curZ;
        var proj = ox * dirX + oz * dirZ;
        if (proj <= -0.1 || proj >= segLen + clearR * 0.25) continue;
        var clamped = Math.max(0, Math.min(segLen, proj));
        var cx = curX + dirX * clamped;
        var cz = curZ + dirZ * clamped;
        var perpD = Math.hypot(cx - ob.x, cz - ob.z);
        if (perpD < clearR && clamped < bestAlong) {
          bestAlong = clamped;
          bestHit = { ob: ob, clearR: clearR };
        }
      }
      if (!bestHit) return { x: tgtX, z: tgtZ, detoured: false };
      var hitOb = bestHit.ob;
      var cR = bestHit.clearR + (hitOb.soft ? 0.06 : 0.18);
      var relX = curX - hitOb.x;
      var relZ = curZ - hitOb.z;
      var relD = Math.hypot(relX, relZ);
      if (relD < 0.001) { relX = -dirX; relZ = -dirZ; relD = 1; }
      var radX = relX / relD;
      var radZ = relZ / relD;
      // Pick the shorter tangent side (CW vs CCW) toward the target
      var tanAX = -radZ, tanAZ = radX;
      var tanBX = radZ, tanBZ = -radX;
      var dotA = tanAX * dirX + tanAZ * dirZ;
      var dotB = tanBX * dirX + tanBZ * dirZ;
      var useX = dotA >= dotB ? tanAX : tanBX;
      var useZ = dotA >= dotB ? tanAZ : tanBZ;
      var wpX = hitOb.x + radX * cR + useX * Math.max(0.85, cR * 0.55);
      var wpZ = hitOb.z + radZ * cR + useZ * Math.max(0.85, cR * 0.55);
      if (bounds) {
        // If that tangent goes out of bounds, flip to the opposite side!
        if (wpX < bounds.minX + 0.1 || wpX > bounds.maxX - 0.1 || wpZ < bounds.minZ + 0.1 || wpZ > bounds.maxZ - 0.1) {
          wpX = hitOb.x + radX * cR - useX * Math.max(0.85, cR * 0.55);
          wpZ = hitOb.z + radZ * cR - useZ * Math.max(0.85, cR * 0.55);
        }
        wpX = Math.max(bounds.minX, Math.min(bounds.maxX, wpX));
        wpZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, wpZ));
      }
      return { x: wpX, z: wpZ, detoured: true };
    }

    function cancelHandoff() {
      // Never cancel an active locked eating animation via taps or wander resets!
      if (state.eating) return;
      if (state.handoff) {
        state.handoff = null;
        state.eatTimer = 0;
        state.aiState = 'idle';
        state.wanderTimer = 1.4;
      }
      cancelClassReaction();
    }

    function triggerClassReaction(completedClasses) {
      if (state.eating) {
        state.squash = 0.14;
        return false;
      }
      var list = Array.isArray(completedClasses) && completedClasses.length > 0
        ? completedClasses
        : (Array.isArray(chaoData.completedClasses) ? chaoData.completedClasses : []);
      cancelHandoff();
      cancelIdleAnim();
      if (state.climbState) return false;
      if (!list.length) {
        triggerHop(3.2);
        return false;
      }
      var pick = list[Math.floor(Math.random() * list.length) % list.length];
      state.classReaction = { phase: 'dance', timer: 1.05, classId: pick };
      state.classFxCooldown = 0.25;
      state.bonkTimer = 0;
      state.spinTimer = 0;
      if (state.hopY <= 0.08) state.hopVel = 3.0;
      state.squash = 0.22;
      return true;
    }

    function startHandoffFace(helperX, helperZ, kind) {
      if (state.climbState || state.eating) return;
      cancelClassReaction();
      cancelIdleAnim();
      state.handoff = {
        phase: 'face',
        awaitingDelivery: true,
        timer: 1.6,
        totalTimeout: 10.5,
        helperX: typeof helperX === 'number' ? helperX : actor.position.x,
        helperZ: typeof helperZ === 'number' ? helperZ : actor.position.z + 1,
        isFruit: kind === 'fruit',
        onCrumb: null,
        onCelebrate: null,
        nextCrumbTimer: 0.16,
      };
      state.bonkTimer = 0;
      state.spinTimer = 0;
      state.eatTimer = 0;
    }

    // FIX: Prevent infinite click flying off the map & guard against handoff/eating lockups!
    function triggerHop(power) {
      if (state.eating) {
        state.squash = 0.14;
        return;
      }
      cancelHandoff();
      cancelIdleAnim();
      if (state.climbState) return;
      if (state.hopY > 0.08 || state.hopVel > 0.2) {
        // Gentle squish feedback instead of stacking infinite air velocity!
        state.squash = 0.18;
        return;
      }
      state.hopVel = Math.min(4.6, power || 3.4);
      state.squash = 0.24;
    }

    function triggerBonk() {
      if (state.eating) {
        state.squash = -0.14;
        return;
      }
      cancelHandoff();
      cancelIdleAnim();
      if (state.climbState) return;
      state.bonkTimer = 0.45;
      if (state.hopY <= 0.08) state.hopVel = 2.6;
      state.squash = -0.22;
    }

    function triggerCelebrate() {
      if (state.eating) return;
      cancelHandoff();
      cancelIdleAnim();
      if (!state.climbState && state.hopY <= 0.08) state.hopVel = 4.0;
      state.spinTimer = 0.7;
      state.squash = 0.24;
    }

    function triggerUseItem(kind, helperX, helperZ, onCrumb, onCelebrate, options) {
      var opts = options || {};
      var hasHelperPos = typeof helperX === 'number' && typeof helperZ === 'number';
      var isFruit = kind === 'fruit';
      if (isFruit) {
        if (state.eating) return false;
        beginEatingState(opts.itemId || 'berry', onCrumb, onCelebrate, opts);
        return true;
      }
      if (state.eating) return false;
      cancelClassReaction();
      cancelIdleAnim();
      state.bonkTimer = 0;
      state.spinTimer = 0;
      if (!state.climbState) {
        var alreadyFacing = state.handoff && state.handoff.phase === 'face';
        var startPhase = (!alreadyFacing && hasHelperPos) ? 'face' : 'dance';
        var startTimer = (!alreadyFacing && hasHelperPos) ? 0.35 : 1.15;
        state.handoff = {
          phase: startPhase,
          awaitingDelivery: false,
          timer: startTimer,
          totalTimeout: 10.5,
          helperX: hasHelperPos ? helperX : actor.position.x,
          helperZ: hasHelperPos ? helperZ : actor.position.z + 1,
          isFruit: false,
          onCrumb: null,
          onCelebrate: typeof onCelebrate === 'function' ? onCelebrate : null,
          onConsume: typeof opts.onConsume === 'function' ? opts.onConsume : null,
          nextCrumbTimer: 0.14,
        };
      } else if (typeof opts.onConsume === 'function') {
        opts.onConsume(opts.sourceMeta || null);
      }
      if (!state.climbState && state.hopY <= 0.08) state.hopVel = 3.2;
      state.squash = 0.22;
      state.eatTimer = 0;
      return true;
    }

    function update(dt, elapsed, isSelected, onSplash, env) {
      state.selected = isSelected;
      var obstacles = (env && env.obstacles) || [];
      var rock = env && env.rock; // { x, z, baseR, topY, glideLandX, glideLandZ }
      var bounds = (env && env.bounds) || { minX: -5.8, maxX: 5.8, minZ: -3.5, maxZ: 4.1 };
      var onClassFx = env && env.onClassFx;

      // Climbable rock autonomous adventure (paused during eating, helper handoff, class reaction, or idle anim)!
      if (rock && !state.climbState && !state.eating && !state.handoff && !state.classReaction && !state.idleAnim) {
        state.climbCooldown -= dt;
        if (state.climbCooldown <= 0 && state.hopY <= 0.05 && Math.random() < 0.35) {
          state.climbState = 'to_base';
          state.climbCooldown = 22 + Math.random() * 18;
        }
      }

      var moving = false;
      var activeMode = 'breathing';
      var rockY = 0;

      if (state.eating) {
        // Locked eating state: idle, wandering, movement, and taps cannot interrupt mid-berry!
        var eat = state.eating;
        eat.elapsed += dt;
        state.aiState = 'eating';
        state.eatTimer = Math.max(0, eat.duration - eat.elapsed);
        state.targetX = actor.position.x;
        state.targetZ = actor.position.z;
        state.stuckTimer = 0;
        state.stuckX = actor.position.x;
        state.stuckZ = actor.position.z;
        rockY = state.eatRockY || 0;
        activeMode = 'eat_fruit';

        var progEat = Math.min(1, eat.elapsed / eat.duration);
        var biteIdx = Math.min(3, Math.floor(progEat * 4));
        var targetScale = EAT_BITE_SCALES[biteIdx];
        eatMount.visible = true;
        // Bob berry rhythmically between hands and mouth without clipping the face
        var chompWave = (Math.sin(elapsed * 11.5) + 1) * 0.5;
        eatMount.position.set(0, 0.34 + chompWave * 0.08, 0.44 - chompWave * 0.06);
        eatMount.rotation.z = Math.sin(elapsed * 9.0) * 0.14;
        eatMount.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, dt * 16));

        // Expression swap while eating (when eyes/face are uncovered by hat)
        if (faceMat && (!faceMesh || faceMesh.visible)) {
          var wantExpr = chompWave > 0.62 ? 'surprised' : 'big_smile';
          if (state.eatExprPhase !== wantExpr) {
            state.eatExprPhase = wantExpr;
            setActorFace(wantExpr, chaoData);
          }
        }

        // Bite transition: spawn crumbs + squash chomp!
        if (biteIdx > eat.lastBite) {
          eat.lastBite = biteIdx;
          state.squash = -0.14;
          if (eat.onCrumb) {
            var bYaw = actor.rotation.y;
            eat.onCrumb(
              actor.position.x + Math.sin(bYaw) * 0.32,
              actor.position.y + rockY + 0.56,
              actor.position.z + Math.cos(bYaw) * 0.32
            );
          }
        }

        eat.nextCrumbTimer -= dt;
        if (eat.nextCrumbTimer <= 0 && eat.onCrumb) {
          eat.nextCrumbTimer = 0.42;
          var myaw = actor.rotation.y;
          eat.onCrumb(
            actor.position.x + Math.sin(myaw) * 0.30,
            actor.position.y + rockY + 0.56,
            actor.position.z + Math.cos(myaw) * 0.30
          );
        }

        if (eat.elapsed >= eat.duration) {
          var onDoneConsume = eat.onConsume;
          var onDoneEat = eat.onCelebrate;
          var doneSource = eat.sourceMeta;
          var finalYaw = actor.rotation.y;
          if (eat.onCrumb) {
            eat.onCrumb(
              actor.position.x + Math.sin(finalYaw) * 0.30,
              actor.position.y + rockY + 0.56,
              actor.position.z + Math.cos(finalYaw) * 0.30
            );
          }
          clearEatMount();
          restoreBaseFace();
          state.eating = null;
          state.handoff = null;
          state.eatTimer = 0;
          state.eatRockY = 0;
          state.aiState = 'idle';
          state.wanderTimer = 1.8;
          // Apply hunger/mood/XP/stat gain & celebrate on the final bite!
          if (onDoneConsume) onDoneConsume(doneSource);
          if (!state.climbState && state.hopY <= 0.08) state.hopVel = 4.0;
          state.spinTimer = 0.75;
          state.squash = 0.24;
          if (onDoneEat) onDoneEat();
        }
      } else if (state.classReaction) {
        var cr = state.classReaction;
        cr.timer -= dt;
        state.aiState = 'class';
        state.targetX = actor.position.x;
        state.targetZ = actor.position.z;
        state.stuckTimer = 0;
        if (cr.phase === 'dance') {
          activeMode = 'happy_dance';
          setClassPropVisible(null);
          setThoughtVisible(false);
          if (cr.timer <= 0) {
            cr.phase = 'think';
            cr.timer = 0.95;
          }
        } else if (cr.phase === 'think') {
          activeMode = 'think';
          setClassPropVisible(null);
          setThoughtVisible(true, elapsed);
          if (cr.timer <= 0) {
            cr.phase = 'class';
            cr.timer = 3.8;
            setThoughtVisible(false);
            setClassPropVisible(cr.classId);
          }
        } else if (cr.phase === 'class') {
          activeMode = 'class:' + cr.classId;
          setThoughtVisible(false);
          setClassPropVisible(cr.classId);
          state.classFxCooldown -= dt;
          if (state.classFxCooldown <= 0 && onClassFx) {
            state.classFxCooldown = 0.55;
            onClassFx(cr.classId, actor.position.x, actor.position.y + 0.55, actor.position.z);
          }
          if (cr.timer <= 0) {
            cancelClassReaction();
          }
        }
      } else if (state.idleAnim) {
        var ia = state.idleAnim;
        var pausedIdle = Boolean((env && env.paused) || (typeof document !== 'undefined' && document.hidden));
        if (!pausedIdle) {
          ia.elapsed += dt;
        }
        state.aiState = 'idle_anim';
        state.targetX = actor.position.x;
        state.targetZ = actor.position.z;
        state.stuckTimer = 0;
        activeMode = 'idle_anim';
        if (ia.elapsed >= ia.duration) {
          cancelIdleAnim();
          state.idleRollCooldown = 3.0 + Math.random() * 4.5;
          state.wanderTimer = 1.6 + Math.random() * 2.0;
        }
      } else if (state.handoff) {
        var hf = state.handoff;
        hf.totalTimeout -= dt;
        hf.timer -= dt;
        state.aiState = 'handoff';
        state.targetX = actor.position.x;
        state.targetZ = actor.position.z;
        state.stuckTimer = 0;
        state.stuckX = actor.position.x;
        state.stuckZ = actor.position.z;
        if (hf.totalTimeout <= 0) {
          state.handoff = null;
          state.eatTimer = 0;
          state.aiState = 'idle';
        } else if (hf.phase === 'face') {
          var hfdx = hf.helperX - actor.position.x;
          var hfdz = hf.helperZ - actor.position.z;
          if (Math.hypot(hfdx, hfdz) > 0.05) {
            var hfYaw = Math.atan2(hfdx, hfdz);
            var hfDiff = hfYaw - actor.rotation.y;
            while (hfDiff > Math.PI) hfDiff -= Math.PI * 2;
            while (hfDiff < -Math.PI) hfDiff += Math.PI * 2;
            actor.rotation.y += hfDiff * Math.min(1, dt * 9);
          }
          activeMode = 'wave';
          if (hf.timer <= 0) {
            if (hf.awaitingDelivery) {
              state.handoff = null;
              state.aiState = 'idle';
            } else {
              hf.phase = 'dance';
              hf.timer = 1.15;
            }
          }
        } else if (hf.phase === 'dance') {
          activeMode = 'happy_dance';
          if (hf.timer <= 0) {
            var onDoneDance = hf.onCelebrate;
            var onDanceConsume = hf.onConsume;
            state.handoff = null;
            state.aiState = 'idle';
            state.wanderTimer = 1.6;
            if (onDanceConsume) onDanceConsume(null);
            if (!state.climbState && state.hopY <= 0.08) state.hopVel = 3.6;
            state.spinTimer = 0.65;
            state.squash = 0.22;
            if (onDoneDance) onDoneDance();
          }
        }
      } else if (state.climbState && rock) {
        var eDirX = typeof rock.entryDirX === 'number' ? rock.entryDirX : 0.9701;
        var eDirZ = typeof rock.entryDirZ === 'number' ? rock.entryDirZ : 0.2425;
        var entryR = rock.baseR + CHAO_RADIUS + 0.08;
        var entryX = Math.max(bounds.minX, Math.min(bounds.maxX, rock.x + eDirX * entryR));
        var entryZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, rock.z + eDirZ * entryR));
        var topX = typeof rock.topX === 'number' ? rock.topX : rock.x;
        var topZ = typeof rock.topZ === 'number' ? rock.topZ : rock.z;
        var getSurfR = function (yVal) {
          var sr = typeof rock.surfaceRadiusAtY === 'function'
            ? rock.surfaceRadiusAtY(yVal)
            : (rock.baseR * (1 - 0.35 * Math.min(1, yVal / Math.max(0.1, rock.topY))));
          if (typeof rock.raycastOuterRadius === 'function') {
            var rr = rock.raycastOuterRadius(eDirX, eDirZ, yVal);
            if (rr > sr) sr = rr;
          }
          return sr;
        };

        state.aiState = state.climbState;
        if (state.climbState === 'to_base') {
          var rdx = entryX - actor.position.x;
          var rdz = entryZ - actor.position.z;
          var rdist = Math.hypot(rdx, rdz);
          if (rdist > 0.24) {
            var steer = steerAroundObstacles(actor.position.x, actor.position.z, entryX, entryZ, obstacles, bounds, CHAO_RADIUS);
            var sdx = steer.x - actor.position.x;
            var sdz = steer.z - actor.position.z;
            var sd = Math.hypot(sdx, sdz) || 1;
            actor.position.x += (sdx / sd) * 1.48 * dt;
            actor.position.z += (sdz / sd) * 1.48 * dt;
            // Enforce solid obstacle collision while approaching rock entry
            for (var coi = 0; coi < obstacles.length; coi++) {
              var cob = obstacles[coi];
              var codx = actor.position.x - cob.x;
              var codz = actor.position.z - cob.z;
              var cod = Math.hypot(codx, codz);
              var cMinR = cob.r + CHAO_RADIUS;
              if (cod < cMinR) {
                if (cod < 0.001) { codx = eDirX; codz = eDirZ; cod = 1; }
                actor.position.x = cob.x + (codx / cod) * cMinR;
                actor.position.z = cob.z + (codz / cod) * cMinR;
              }
            }
            actor.position.x = Math.max(bounds.minX, Math.min(bounds.maxX, actor.position.x));
            actor.position.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, actor.position.z));
            actor.rotation.y = Math.atan2(sdx, sdz);
            moving = true;
            activeMode = 'walk';
          } else {
            // Reached meadow-facing base strictly outside rock collider: turn to face rock wall
            actor.position.x = entryX;
            actor.position.z = entryZ;
            actor.rotation.y = Math.atan2(-eDirX, -eDirZ);
            state.climbState = 'climbing';
            state.climbTimer = 0;
          }
        } else if (state.climbState === 'climbing') {
          state.climbTimer += dt * 0.56;
          var p = Math.min(1, state.climbTimer);
          rockY = p * rock.topY;
          // Hug actual outer rock wall radius (plus Chao half-body clearance) — zero clipping!
          var wallR = getSurfR(rockY) + CHAO_RADIUS * 0.82;
          actor.position.x = rock.x + eDirX * wallR;
          actor.position.z = rock.z + eDirZ * wallR;
          actor.rotation.y = Math.atan2(-eDirX, -eDirZ);
          moving = true;
          activeMode = 'climb';
          if (p >= 1) {
            state.climbState = 'mantling';
            state.climbTimer = 0;
          }
        } else if (state.climbState === 'mantling') {
          state.climbTimer += dt / 0.42;
          var mp = Math.min(1, state.climbTimer);
          var startR = getSurfR(rock.topY) + CHAO_RADIUS * 0.82;
          var mStartX = rock.x + eDirX * startR;
          var mStartZ = rock.z + eDirZ * startR;
          actor.position.x = mStartX + (topX - mStartX) * mp;
          actor.position.z = mStartZ + (topZ - mStartZ) * mp;
          rockY = rock.topY + Math.sin(mp * Math.PI) * 0.44;
          actor.rotation.y = Math.atan2(topX - mStartX, topZ - mStartZ);
          moving = true;
          activeMode = 'hop';
          if (mp >= 1) {
            state.climbState = 'top_pause';
            state.climbTimer = 1.2;
          }
        } else if (state.climbState === 'top_pause') {
          state.climbTimer -= dt;
          rockY = rock.topY;
          actor.position.x = topX;
          actor.position.z = topZ;
          actor.rotation.y = Math.atan2(rock.glideLandX - topX, rock.glideLandZ - topZ);
          activeMode = 'big_cheer';
          if (state.climbTimer <= 0) {
            state.climbState = 'gliding';
            state.climbTimer = 0;
          }
        } else if (state.climbState === 'gliding') {
          state.climbTimer += dt * 0.42;
          var gp = Math.min(1, state.climbTimer);
          var fdx = rock.glideLandX - topX;
          var fdz = rock.glideLandZ - topZ;
          var fdist = Math.hypot(fdx, fdz) || 1;
          var fdirX = fdx / fdist;
          var fdirZ = fdz / fdist;
          var launchClearR = rock.baseR + CHAO_RADIUS + 0.36;
          var launchX = rock.x + fdirX * launchClearR;
          var launchZ = rock.z + fdirZ * launchClearR;
          var launchSplit = 0.32;
          var peakY = rock.topY + 1.15;
          if (gp <= launchSplit) {
            // Phase 3a: launch UPWARD and OUTWARD past rock shoulder
            var upP = gp / launchSplit;
            actor.position.x = topX + (launchX - topX) * upP;
            actor.position.z = topZ + (launchZ - topZ) * upP;
            rockY = rock.topY + Math.sin(upP * Math.PI * 0.5) * 1.15;
          } else {
            // Phase 3b: graceful glide & landing strictly outside rock footprint
            var dnP = (gp - launchSplit) / (1 - launchSplit);
            actor.position.x = launchX + (rock.glideLandX - launchX) * dnP;
            actor.position.z = launchZ + (rock.glideLandZ - launchZ) * dnP;
            rockY = peakY * Math.pow(1 - dnP, 1.35);
          }
          // Hard clearance invariant: never descend below rock.topY + 0.25 while horizontally inside rock margin
          var horizFromRock = Math.hypot(actor.position.x - rock.x, actor.position.z - rock.z);
          if (horizFromRock < rock.baseR + CHAO_RADIUS + 0.15) {
            rockY = Math.max(rockY, rock.topY + 0.25);
          }
          actor.rotation.y = Math.atan2(fdirX, fdirZ);
          moving = true;
          activeMode = 'fly';
          if (gp >= 1) {
            state.climbState = null;
            state.aiState = 'idle';
            state.targetX = rock.glideLandX;
            state.targetZ = rock.glideLandZ;
            state.wanderTimer = 2.8;
            state.squash = -0.2;
            rockY = 0;
          }
        }
      } else {
        // Seek tossed bush fruit before random wandering!
        if (state.seekFruit) {
          state.targetX = state.seekFruit.x;
          state.targetZ = state.seekFruit.z;
          state.wanderTimer = 2.0;
          var sfDx = state.seekFruit.x - actor.position.x;
          var sfDz = state.seekFruit.z - actor.position.z;
          if (Math.hypot(sfDx, sfDz) <= 0.58) {
            var arrived = state.seekFruit;
            state.seekFruit = null;
            if (typeof arrived.onArrive === 'function') arrived.onArrive();
          }
        } else {
          // Normal wandering inside grass clearing & pond
          state.wanderTimer -= dt;
          if (state.wanderTimer <= 0) {
            state.wanderTimer = 3.2 + Math.random() * 4.0;
            var ang = Math.random() * Math.PI * 2;
            var rad = 1.0 + Math.random() * 4.5;
            state.targetX = Math.max(bounds.minX, Math.min(bounds.maxX, Math.cos(ang) * rad));
            state.targetZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, Math.sin(ang) * rad));
          }
        }

        var dx = state.targetX - actor.position.x;
        var dz = state.targetZ - actor.position.z;
        var dist = Math.hypot(dx, dz);
        moving = dist > 0.18;
        state.aiState = state.seekFruit ? 'seek_fruit' : (moving ? 'walk' : 'idle');
        if (moving) {
          var wSteer = steerAroundObstacles(actor.position.x, actor.position.z, state.targetX, state.targetZ, obstacles, bounds, CHAO_RADIUS);
          var wdx = wSteer.x - actor.position.x;
          var wdz = wSteer.z - actor.position.z;
          var wdist = Math.hypot(wdx, wdz) || 1;
          var spd = state.swimming ? 1.05 : 1.38;
          actor.position.x += (wdx / wdist) * spd * dt;
          actor.position.z += (wdz / wdist) * spd * dt;
          var desiredYaw = Math.atan2(wdx, wdz);
          var diff = desiredYaw - actor.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          actor.rotation.y += diff * Math.min(1, dt * 6);
        }

        // Push outside solid building/rock obstacles (gentle push-out only for soft obstacles)
        for (var oi = 0; oi < obstacles.length; oi++) {
          var ob = obstacles[oi];
          var odx = actor.position.x - ob.x;
          var odz = actor.position.z - ob.z;
          var od = Math.hypot(odx, odz);
          var minR = ob.r + CHAO_RADIUS;
          if (od < minR) {
            if (od < 0.001) { odx = 1; odz = 0; od = 1; }
            if (ob.soft) {
              var softPush = Math.min(minR - od, Math.max(0.025, dt * 1.6)) * 0.55;
              actor.position.x += (odx / od) * softPush;
              actor.position.z += (odz / od) * softPush;
            } else {
              actor.position.x = ob.x + (odx / od) * minR;
              actor.position.z = ob.z + (odz / od) * minR;
              // Steer target along tangent away from rock/building so Chao smoothly rounds it
              var tgtToOb = Math.hypot(state.targetX - ob.x, state.targetZ - ob.z);
              if (tgtToOb < minR + 0.1) {
                state.targetX = ob.x + (odx / od) * (minR + 1.1);
                state.targetZ = ob.z + (odz / od) * (minR + 1.1);
              }
            }
          }
        }

        // Anti-stuck check: if trying to walk but displaced < 0.09 over 0.45s, nudge free and turn!
        if (moving) {
          state.stuckTimer += dt;
          if (state.stuckTimer >= 0.45) {
            var movedDist = Math.hypot(actor.position.x - state.stuckX, actor.position.z - state.stuckZ);
            state.stuckX = actor.position.x;
            state.stuckZ = actor.position.z;
            state.stuckTimer = 0;
            if (movedDist < 0.09) {
              var escAng = actor.rotation.y + Math.PI * (0.65 + Math.random() * 0.7);
              var toCx = -actor.position.x;
              var toCz = -actor.position.z;
              var toCd = Math.hypot(toCx, toCz) || 1;
              actor.position.x += (Math.sin(escAng) * 0.32 + (toCx / toCd) * 0.22);
              actor.position.z += (Math.cos(escAng) * 0.32 + (toCz / toCd) * 0.22);
              actor.rotation.y = escAng;
              state.targetX = Math.max(bounds.minX + 0.5, Math.min(bounds.maxX - 0.5, actor.position.x + Math.sin(escAng) * 2.8));
              state.targetZ = Math.max(bounds.minZ + 0.5, Math.min(bounds.maxZ - 0.5, actor.position.z + Math.cos(escAng) * 2.8));
              state.wanderTimer = 2.6;
            }
          }
        } else {
          state.stuckTimer = 0;
          state.stuckX = actor.position.x;
          state.stuckZ = actor.position.z;
        }

        // Strict world bounds clamp so Chao never leave the garden!
        actor.position.x = Math.max(bounds.minX, Math.min(bounds.maxX, actor.position.x));
        actor.position.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, actor.position.z));

        // Pond swim check
        var pond = (env && env.pond) || { x: -4.3, z: 3.05, swimR: 2.35 };
        var pd = Math.hypot(actor.position.x - pond.x, actor.position.z - pond.z);
        var inWater = pd < (pond.swimR || 2.35);
        if (inWater && !state.swimming && onSplash) {
          onSplash(actor.position.x, actor.position.z);
        }
        state.swimming = inWater;
        activeMode = inWater ? 'swim' : (moving ? 'walk' : 'breathing');

        // Autonomous idle roll: 1/2 tendency · 1/4 random across all 35 · 1/4 completed class activity
        // (When 0 completed classes: 2/3 tendency · 1/3 random across all 35). Paused when document.hidden or env.paused!
        var isIdlePaused = Boolean((env && env.paused) || (typeof document !== 'undefined' && document.hidden));
        if (!isIdlePaused && !inWater && !moving && !state.seekFruit && !state.activeDrag && Catalog && Catalog.selectIdleAction) {
          state.idleRollCooldown -= dt;
          if (state.idleRollCooldown <= 0) {
            state.idleRollCooldown = 4.5 + Math.random() * 5.0;
            var idleAction = Catalog.selectIdleAction(chaoData, { lastId: state.lastIdleId });
            if (idleAction && idleAction.type === 'class' && idleAction.classId) {
              state.lastIdleId = idleAction.classId;
              state.classReaction = { phase: 'class', timer: 3.4, classId: idleAction.classId };
              state.classFxCooldown = 0.35;
            } else if (idleAction && idleAction.type === 'expression' && idleAction.id) {
              playIdleAnim(idleAction.id);
            }
          }
        }
      }

      // Hop / physics bounce (clamped safely!)
      if (!state.climbState && (state.hopY > 0 || state.hopVel > 0)) {
        state.hopVel -= 11.5 * dt;
        state.hopY += state.hopVel * dt;
        if (state.hopY > 1.75) {
          state.hopY = 1.75;
          if (state.hopVel > 0) state.hopVel = 0;
        }
        if (state.hopY <= 0) {
          state.hopY = 0;
          state.hopVel = 0;
          state.squash = -0.14;
        }
      } else if (state.climbState) {
        state.hopY = 0;
        state.hopVel = 0;
      }
      state.squash += (0 - state.squash) * Math.min(1, dt * 10);
      state.moving = moving;
      state.currentMode = activeMode;

      // Speed-synced walk phase accumulator + smooth idle/gait blend (zero snappy starts/stops!)
      var instSpd = Math.hypot(actor.position.x - state.prevX, actor.position.z - state.prevZ) / Math.max(dt, 0.001);
      state.prevX = actor.position.x;
      state.prevZ = actor.position.z;
      state.smoothSpeed += (Math.min(instSpd, 4.0) - state.smoothSpeed) * Math.min(1, dt * 10);
      var isGait = (activeMode === 'walk' || activeMode === 'run') && moving;
      var targetGait = isGait ? Math.min(1, Math.max(0.25, state.smoothSpeed / 1.15)) : 0;
      state.gaitWeight += (targetGait - state.gaitWeight) * Math.min(1, dt * 9);
      state.walkPhase += dt * (isGait ? (3.0 + state.smoothSpeed * 4.2) : 2.6);

      var tRate = activeMode === 'swim' ? 6.5 : activeMode === 'fly' ? 8.5 : activeMode === 'climb' ? 7.5 : activeMode === 'happy_dance' ? 5.8 : activeMode === 'eat_fruit' ? 6.4 : 2.6;
      var t = isGait ? state.walkPhase : (elapsed * tRate + state.phase);
      var bob = activeMode === 'swim'
        ? Math.sin(t * 0.8) * 0.045
        : activeMode === 'fly'
          ? Math.sin(t * 0.9) * 0.08
          : activeMode === 'happy_dance'
            ? Math.abs(Math.sin(t * 1.65)) * 0.16
            : activeMode === 'eat_fruit'
              ? Math.abs(Math.sin(t * 2.2)) * 0.06
              : (Math.abs(Math.sin(state.walkPhase)) * 0.075 * state.gaitWeight) + (Math.sin(t) * 0.025 * (1 - state.gaitWeight));
      var waddle = activeMode === 'swim'
        ? Math.sin(t * 0.65) * 0.08
        : activeMode === 'happy_dance'
          ? Math.sin(t * 1.65) * 0.14
          : activeMode === 'eat_fruit'
            ? Math.sin(t * 1.1) * 0.06
            : (Math.sin(state.walkPhase) * 0.09 * state.gaitWeight) + (Math.sin(t * 0.6) * 0.022 * (1 - state.gaitWeight));
      var waterDrop = (!state.climbState && state.swimming) ? -0.22 : 0;

      if (state.spinTimer > 0) {
        state.spinTimer = Math.max(0, state.spinTimer - dt);
        actor.rotation.y += dt * 11;
      }
      if (state.bonkTimer > 0) {
        state.bonkTimer = Math.max(0, state.bonkTimer - dt);
        waddle += Math.sin(elapsed * 42) * 0.25;
      }
      if (state.eatTimer > 0 && activeMode !== 'eat_fruit') {
        state.eatTimer = Math.max(0, state.eatTimer - dt);
        bob += Math.abs(Math.sin(elapsed * 18)) * 0.085;
        waddle += Math.sin(elapsed * 14) * 0.07;
      }

      var baseBallY = getHatLayout(chaoData.hatId).ballY;
      var activeIdlePose = (activeMode === 'idle_anim' && state.idleAnim && Catalog && Catalog.evaluateIdlePose)
        ? Catalog.evaluateIdlePose(state.idleAnim.id, Math.min(1, state.idleAnim.elapsed / Math.max(0.01, state.idleAnim.duration)))
        : null;

      if (activeIdlePose) {
        actor.position.y = rockY;
        pivot.position.y = Math.max(0, state.hopY + activeIdlePose.body.posY);
        pivot.rotation.set(activeIdlePose.body.rotX, activeIdlePose.body.rotY, activeIdlePose.body.rotZ);
        resetLimbs();
        if (limbPivots.head) limbPivots.head.rotation.set(activeIdlePose.head.rotX, activeIdlePose.head.rotY, activeIdlePose.head.rotZ);
        if (limbPivots.armL) limbPivots.armL.rotation.set(activeIdlePose.armL.rotX, activeIdlePose.armL.rotY, activeIdlePose.armL.rotZ);
        if (limbPivots.armR) limbPivots.armR.rotation.set(activeIdlePose.armR.rotX, activeIdlePose.armR.rotY, activeIdlePose.armR.rotZ);
        if (limbPivots.footL) limbPivots.footL.rotation.set(activeIdlePose.legL.rotX, activeIdlePose.legL.rotY, activeIdlePose.legL.rotZ);
        if (limbPivots.footR) limbPivots.footR.rotation.set(activeIdlePose.legR.rotX, activeIdlePose.legR.rotY, activeIdlePose.legR.rotZ);
        if (limbPivots.wingL) limbPivots.wingL.rotation.set(activeIdlePose.wingL.rotX, activeIdlePose.wingL.rotY, activeIdlePose.wingL.rotZ);
        if (limbPivots.wingR) limbPivots.wingR.rotation.set(activeIdlePose.wingR.rotX, activeIdlePose.wingR.rotY, activeIdlePose.wingR.rotZ);
        if (limbPivots.tail) limbPivots.tail.rotation.set(activeIdlePose.tail.rotX, activeIdlePose.tail.rotY, activeIdlePose.tail.rotZ);

        ballMount.position.set(
          activeIdlePose.ball.offsetX,
          baseBallY + activeIdlePose.ball.offsetY + Math.sin(elapsed * 3.4 + state.phase) * 0.04,
          activeIdlePose.ball.offsetZ
        );
        ballMount.rotation.z = activeIdlePose.ball.rotZ;
        ballMount.rotation.y += dt * ((chaoData.alignment === 'dark' ? 2.8 : 1.3) + activeIdlePose.ball.spin);
        ballMount.scale.setScalar(activeIdlePose.ball.scale || 1);

        if (idlePropMount.visible) {
          idlePropMount.position.set(
            activeIdlePose.ball.offsetX,
            baseBallY + 0.14 + activeIdlePose.ball.offsetY + Math.sin(elapsed * 4.2 + state.phase) * 0.05,
            0.06
          );
          if (idlePropSprite && idlePropSprite.material) {
            idlePropSprite.material.rotation = activeIdlePose.ball.rotZ - (activeIdlePose.ball.spin > 0 ? elapsed * activeIdlePose.ball.spin : 0);
          }
        }
        updateIdleFxVisuals(state.idleAnim.def.fx, state.idleAnim.elapsed / Math.max(0.01, state.idleAnim.duration));
      } else {
        actor.position.y = rockY;
        pivot.position.y = state.hopY + bob + waterDrop;
        pivot.rotation.z = waddle;
        pivot.rotation.y = 0;
        pivot.rotation.x = activeMode === 'swim'
          ? 0.42
          : activeMode === 'fly'
            ? 0.32
            : activeMode === 'climb'
              ? 0.16
              : activeMode === 'eat_fruit'
                ? 0.10 + Math.sin(t * 2.2) * 0.11
                : (0.11 * state.gaitWeight) + (state.eatTimer > 0 ? Math.sin(elapsed * 18) * 0.14 : 0);

        var poseMode = (activeMode === 'breathing' && state.gaitWeight > 0.04) ? 'walk' : activeMode;
        if (poseMode.indexOf('class:') === 0) {
          var cid = poseMode.slice(6);
          setClassPropVisible(cid);
          applyClassPose(cid, elapsed * 4.8 + state.phase);
        } else {
          if (!state.classReaction && state.activeClassPropId) setClassPropVisible(null);
          applyLimbPose(poseMode, poseMode === 'walk' ? state.walkPhase : t, poseMode === 'walk' ? state.gaitWeight : 1);
        }

        ballMount.position.set(0, baseBallY + Math.sin(elapsed * 3.4 + state.phase) * 0.065, 0.01);
        ballMount.rotation.z = 0;
        ballMount.rotation.y += dt * (chaoData.alignment === 'dark' ? 2.8 : 1.3);
        ballMount.scale.setScalar(1);
        ballMount.visible = true;
        idlePropMount.visible = false;
        hideAllIdleFx();
      }

      var baseScale = chaoData.evolved ? 1.05 : 1.0;
      var sqY = baseScale * (1 + state.squash);
      var sqXZ = baseScale * (1 - state.squash * 0.48);
      pivot.scale.set(sqXZ, sqY, sqXZ);

      // Keep shadow under Chao on ground when gliding off rock
      shadowDisc.position.y = -rockY + 0.02;
      shadowDisc.scale.setScalar(Math.max(0.45, 1 - rockY * 0.18));

      updateAnimalSecondaryMotion(dt, poseMode, poseMode === 'walk' ? (0.65 + state.gaitWeight * 0.75) : (poseMode === 'breathing' ? 0.52 : 1.15));

      // Rainbow Chao uses static 4-color tie-dye vertex colors (zero frame-by-frame hue cycling!)

      if (isSelected && !chaoData.evolved) {
        auraMesh.material.color.set('#fff176');
        auraMesh.material.opacity = 0.48;
      } else if (chaoData.evolved) {
        auraMesh.material.opacity = isSelected ? 0.72 : 0.45;
      } else {
        auraMesh.material.opacity = 0.0;
      }
    }

    function setCocoon(active, alignment, elapsed, progress) {
      if (!active) {
        cocoonMount.visible = false;
        pivot.visible = true;
        return;
      }
      if (!cocoonMount.userData.cm) {
        while (cocoonMount.children.length > 0) cocoonMount.remove(cocoonMount.children[0]);
        var cm = Attachments.buildCocoonMesh();
        // Ensure cocoon taps always resolve to this Chao when pivot.visible = false
        cm.traverse(function (obj) {
          if (obj && obj.isMesh) {
            obj.userData = obj.userData || {};
            obj.userData.kind = 'chao';
            obj.userData.chaoId = chaoData.id;
          }
        });
        cocoonMount.add(cm);
        cocoonMount.userData.cm = cm;
      }
      cocoonMount.userData.kind = 'chao';
      cocoonMount.userData.chaoId = chaoData.id;
      cocoonMount.visible = true;
      pivot.visible = false;
      var p = Math.max(0, Math.min(1, progress || 0));
      var wobble = Math.sin((elapsed || 0) * (3.2 + p * 6)) * (0.045 + p * 0.06);
      var pulse = 1.0 + Math.sin((elapsed || 0) * 3.8) * (0.04 + p * 0.05);
      cocoonMount.rotation.z = wobble;
      cocoonMount.scale.setScalar(pulse * (0.98 + p * 0.06));
      var cmRef = cocoonMount.userData.cm;
      if (cmRef && cmRef.userData) {
        if (cmRef.userData.halo1) cmRef.userData.halo1.rotation.z = (elapsed || 0) * 1.4;
        if (cmRef.userData.halo2) cmRef.userData.halo2.rotation.x = (elapsed || 0) * 1.1;
      }
    }

    function setManualPose(x, y, z, yaw, bob, pitch, roll, dt, elapsed, mode) {
      actor.position.set(x, y || 0, z);
      actor.rotation.y = yaw || 0;
      pivot.position.y = bob || 0;
      pivot.rotation.x = pitch || 0;
      pivot.rotation.z = roll || 0;
      var actMode = mode || 'breathing';
      if (actMode.indexOf('class:') === 0) {
        var cid = actMode.slice(6);
        setClassPropVisible(cid);
        setThoughtVisible(false);
        applyClassPose(cid, (elapsed || 0) * 4.4 + state.phase);
      } else {
        setClassPropVisible(null);
        setThoughtVisible(actMode === 'think', elapsed);
        var rate = actMode === 'run' || actMode === 'run_in_place' ? 11.5
          : actMode === 'swim' || actMode === 'swim_paddle' ? 7.5
            : actMode === 'fly' ? 9.5
              : actMode === 'fight' ? 9.0
                : 4.5;
        applyLimbPose(actMode, (elapsed || 0) * rate + state.phase);
      }
      if (actMode === 'victory_spin') actor.rotation.y = (elapsed || 0) * 4.2;
      if (actMode === 'hop') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 6.5)) * 0.34;
      if (actMode === 'big_cheer') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 7.2)) * 0.22;
      if (actMode === 'stomp' || actMode === 'grumpy_stomp') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 8.0)) * 0.08;
      if (actMode === 'class:pe') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 4.4 + state.phase)) * 0.14;

      var baseBallY = getHatLayout(chaoData.hatId).ballY;
      ballMount.position.y = baseBallY + Math.sin((elapsed || 0) * 4.2 + state.phase) * 0.055;
      ballMount.rotation.y += (dt || 0.016) * (chaoData.alignment === 'dark' ? 3.2 : 1.4);
      updateAnimalSecondaryMotion(dt || 0.016, actMode, actMode === 'breathing' ? 0.55 : 1.2);
      // Rainbow Chao uses static 4-color tie-dye vertex colors (zero frame-by-frame hue cycling!)
      auraMesh.material.opacity = 0;
    }

    return {
      id: chaoData.id,
      group: actor,
      state: state,
      updateData: function (nextData) {
        chaoData = nextData;
        state.colorId = nextData.colorId;
        var nextColor = Catalog.resolveColorData ? Catalog.resolveColorData(nextData) : (Catalog.CHAO_COLORS[nextData.colorId] || Catalog.CHAO_COLORS.classic);
        state.isRainbow = Boolean(nextColor && nextColor.isRainbow);
        applyAppearance(nextData);
      },
      triggerHop: triggerHop,
      triggerBonk: triggerBonk,
      triggerCelebrate: triggerCelebrate,
      triggerClassReaction: triggerClassReaction,
      triggerUseItem: triggerUseItem,
      startHandoffFace: startHandoffFace,
      cancelHandoff: cancelHandoff,
      cancelClassReaction: cancelClassReaction,
      playIdleAnim: playIdleAnim,
      cancelIdleAnim: cancelIdleAnim,
      setCocoon: setCocoon,
      setManualPose: setManualPose,
      eatMount: eatMount,
      trophyMount: trophyMount,
      medalMount: medalMount,
      beltMount: beltMount,
      ballMount: ballMount,
      idlePropMount: idlePropMount,
      idleFxMount: idleFxMount,
      limbPivots: limbPivots,
      assignSeekFruit: function (x, z, fruitId, onArrive) {
        if (state.eating || state.climbState) return false;
        cancelIdleAnim();
        state.seekFruit = { x: x, z: z, fruitId: fruitId || 'berry', onArrive: onArrive || null };
        state.targetX = x;
        state.targetZ = z;
        return true;
      },
      clearSeekFruit: function () {
        state.seekFruit = null;
      },
      update: update,
      dispose: function () {
        cancelIdleAnim();
        cancelClassReaction();
        tintedMaterials.forEach(function (m) {
          if (m && typeof m.dispose === 'function') m.dispose();
        });
        tintedMaterials = [];
        if (lastMorphMat && typeof lastMorphMat.dispose === 'function') {
          lastMorphMat.dispose();
          lastMorphMat = null;
        }
        if (faceTex && typeof faceTex.dispose === 'function') {
          faceTex.dispose();
          faceTex = null;
        }
        if (faceMat && typeof faceMat.dispose === 'function') {
          faceMat.dispose();
          faceMat = null;
        }
        if (faceMesh && faceMesh.geometry && typeof faceMesh.geometry.dispose === 'function') {
          faceMesh.geometry.dispose();
        }
        faceCtx = null;
        faceCanvas = null;
        if (idleFxPool.chillRing) {
          if (idleFxPool.chillRing.geometry && idleFxPool.chillRing.geometry.dispose) idleFxPool.chillRing.geometry.dispose();
          if (idleFxPool.chillRing.material && idleFxPool.chillRing.material.dispose) idleFxPool.chillRing.material.dispose();
          idleFxPool.chillRing = null;
        }
        [idleFxPool.tears, idleFxPool.sparkles, idleFxPool.dust].forEach(function (list) {
          if (list.length > 0) {
            if (list[0].geometry && list[0].geometry.dispose) list[0].geometry.dispose();
            if (list[0].material && list[0].material.dispose) list[0].material.dispose();
          }
          list.length = 0;
        });
      },
    };
  }

  var snapshotRendererLost = false;
  var _snapPrevViewport = null;
  var _snapPrevClearColor = null;

  function disposeSnapshotRenderer() {
    var r = renderChaoSnapshotDataUrl._renderer;
    var a = renderChaoSnapshotDataUrl._actor;
    if (a && a.dispose) {
      try { a.dispose(); } catch {}
    }
    renderChaoSnapshotDataUrl._actor = null;
    renderChaoSnapshotDataUrl._scene = null;
    renderChaoSnapshotDataUrl._cam = null;
    if (r) {
      try {
        if (renderChaoSnapshotDataUrl._onLost) r.domElement.removeEventListener('webglcontextlost', renderChaoSnapshotDataUrl._onLost, false);
        if (renderChaoSnapshotDataUrl._onRestored) r.domElement.removeEventListener('webglcontextrestored', renderChaoSnapshotDataUrl._onRestored, false);
      } catch {}
      try { r.dispose(); } catch {}
      try { if (typeof r.forceContextLoss === 'function') r.forceContextLoss(); } catch {}
    }
    renderChaoSnapshotDataUrl._renderer = null;
    snapshotRendererLost = false;
  }

  function getSnapshotKey(chaoData) {
    if (!chaoData) return '';
    var snapColor = Catalog.resolveColorData ? Catalog.resolveColorData(chaoData) : (Catalog.CHAO_COLORS[chaoData.colorId] || Catalog.CHAO_COLORS.classic);
    return [
      chaoData.id, chaoData.colorId, snapColor.id || snapColor.primary, snapColor.isRainbow ? 1 : 0,
      chaoData.helperInfluenceId || '',
      chaoData.expression || '', chaoData.eyeId || '', chaoData.mouthId || '',
      chaoData.hatId || '',
      chaoData.alignment, chaoData.evolved ? 1 : 0,
      chaoData.attachments ? Object.values(chaoData.attachments).join(',') : '',
      chaoData.trophies && chaoData.trophies.medal && (!chaoData.trophyToggles || chaoData.trophyToggles.medal !== false) ? 1 : 0,
      chaoData.trophies && chaoData.trophies.belt && (!chaoData.trophyToggles || chaoData.trophyToggles.belt !== false) ? 1 : 0,
    ].join('|');
  }

  // ---- Offscreen WebGL Thumbnail Snapshot Generator (Clinic Switcher Icons!) ----
  function renderChaoSnapshotDataUrl(chaoData) {
    if (!chaoData || !templateData) return '';
    var key = getSnapshotKey(chaoData);
    if (snapshotCache[key]) {
      var hitIdx = snapshotOrder.indexOf(key);
      if (hitIdx >= 0) {
        snapshotOrder.splice(hitIdx, 1);
        snapshotOrder.push(key);
      }
      return snapshotCache[key];
    }

    var renderer = renderChaoSnapshotDataUrl._renderer;
    var prevTarget = null;
    var prevScissorTest = false;
    var prevPixelRatio = 1;
    var prevClearAlpha = 1;
    var savedState = false;
    try {
      var size = 256;
      if (renderer) {
        var existingGl = null;
        try { existingGl = renderer.getContext(); } catch {}
        if (snapshotRendererLost || (existingGl && typeof existingGl.isContextLost === 'function' && existingGl.isContextLost())) {
          return '';
        }
      }
      if (!renderer) {
        var canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, preserveDrawingBuffer: false });
        renderer.setSize(size, size, false);
        renderer.setPixelRatio(1);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderChaoSnapshotDataUrl._onLost = function (e) {
          if (e && e.preventDefault) e.preventDefault();
          snapshotRendererLost = true;
        };
        renderChaoSnapshotDataUrl._onRestored = function () {
          snapshotRendererLost = false;
        };
        renderer.domElement.addEventListener('webglcontextlost', renderChaoSnapshotDataUrl._onLost, false);
        renderer.domElement.addEventListener('webglcontextrestored', renderChaoSnapshotDataUrl._onRestored, false);
        renderChaoSnapshotDataUrl._renderer = renderer;
      }

      if (typeof renderer.getRenderTarget === 'function') prevTarget = renderer.getRenderTarget();
      if (typeof renderer.getScissorTest === 'function') prevScissorTest = renderer.getScissorTest();
      if (typeof renderer.getPixelRatio === 'function') prevPixelRatio = renderer.getPixelRatio();
      if (typeof renderer.getViewport === 'function') {
        _snapPrevViewport = _snapPrevViewport || new THREE.Vector4();
        renderer.getViewport(_snapPrevViewport);
      }
      if (typeof renderer.getClearColor === 'function' && typeof renderer.getClearAlpha === 'function') {
        _snapPrevClearColor = _snapPrevClearColor || new THREE.Color();
        renderer.getClearColor(_snapPrevClearColor);
        prevClearAlpha = renderer.getClearAlpha();
      }
      savedState = true;

      var scene = renderChaoSnapshotDataUrl._scene;
      var cam = renderChaoSnapshotDataUrl._cam;
      if (!scene) {
        scene = new THREE.Scene();
        cam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
        cam.position.set(0.28, 1.04, 3.35);
        cam.lookAt(0, 0.72, 0);
        scene.add(new THREE.HemisphereLight(0xfffdf5, 0x8bc34a, 1.4));
        var keyL = new THREE.DirectionalLight(0xfff5e0, 1.5);
        keyL.position.set(2.5, 4.0, 3.2);
        scene.add(keyL);
        var fillL = new THREE.DirectionalLight(0x90caf9, 0.6);
        fillL.position.set(-2.5, 2.0, -2.0);
        scene.add(fillL);
        renderChaoSnapshotDataUrl._scene = scene;
        renderChaoSnapshotDataUrl._cam = cam;
      }

      var actor = renderChaoSnapshotDataUrl._actor;
      if (!actor) {
        actor = createChaoActor(chaoData);
        scene.add(actor.group);
        renderChaoSnapshotDataUrl._actor = actor;
      } else {
        actor.updateData(chaoData);
      }
      actor.setManualPose(0, 0, 0, -0.14, 0, 0, 0, 0.016, 0.4, 'breathing');
      renderer.setRenderTarget(null);
      renderer.setScissorTest(false);
      renderer.setPixelRatio(1);
      renderer.setViewport(0, 0, size, size);
      renderer.setClearColor(0x000000, 0);
      renderer.render(scene, cam);
      var url = renderer.domElement.toDataURL('image/png');
      snapshotCache[key] = url;
      snapshotOrder.push(key);
      while (snapshotOrder.length > MAX_SNAPSHOT_CACHE) {
        var evictKey = snapshotOrder.shift();
        if (evictKey) delete snapshotCache[evictKey];
      }
      return url;
    } catch {
      return '';
    } finally {
      if (renderer && savedState) {
        try {
          if (typeof renderer.setRenderTarget === 'function') renderer.setRenderTarget(prevTarget);
          if (_snapPrevViewport && typeof renderer.setViewport === 'function') renderer.setViewport(_snapPrevViewport);
          if (typeof renderer.setScissorTest === 'function') renderer.setScissorTest(prevScissorTest);
          if (_snapPrevClearColor && typeof renderer.setClearColor === 'function') renderer.setClearColor(_snapPrevClearColor, prevClearAlpha);
          if (typeof renderer.setPixelRatio === 'function') renderer.setPixelRatio(prevPixelRatio);
        } catch {}
      }
    }
  }

  // ---- Verified Helper .glb Loader (WITH KHR_materials_pbrSpecularGlossiness FIX FOR ROUGE!) ----
  function loadHelperTemplate(modelUrl) {
    if (!modelUrl) return Promise.reject(new Error('No helper modelUrl'));
    if (helperTemplateCache[modelUrl]) return Promise.resolve(helperTemplateCache[modelUrl]);
    if (helperTemplatePromises[modelUrl]) return helperTemplatePromises[modelUrl];

    helperTemplatePromises[modelUrl] = new Promise(function (resolve, reject) {
      if (!window.GLTFLoader) {
        reject(new Error('GLTFLoader missing'));
        return;
      }
      var loader = new window.GLTFLoader();
      attachSpecGlossPlugin(loader);
      loader.load(
        modelUrl,
        function (gltf) {
          var rootScene = gltf.scene;
          var clipNames = (gltf.animations || []).map(function (c) { return c.name; });
          var bones = [];
          rootScene.traverse(function (c) {
            if (c.isBone) bones.push(c.name);
          });
          rootScene.updateMatrixWorld(true);
          var box = new THREE.Box3();
          rootScene.traverse(function (child) {
            if (child.isMesh && child.visible) box.expandByObject(child);
          });
          var size = new THREE.Vector3();
          box.getSize(size);
          var height = size.y > 0.001 ? size.y : 1.0;
          var normScale = 1.52 / height;
          var info = {
            scene: rootScene,
            animations: gltf.animations || [],
            normScale: normScale,
            minY: box.min.y,
            hasRig: bones.length > 0,
            clipNames: clipNames,
          };
          console.info('[ChaoPlay Helper]', modelUrl, 'clips:', clipNames.length, 'bones:', bones.length);
          helperTemplateCache[modelUrl] = info;
          resolve(info);
        },
        undefined,
        function (err) {
          delete helperTemplatePromises[modelUrl];
          reject(err);
        }
      );
    });
    return helperTemplatePromises[modelUrl];
  }

  function buildDeliveryItemMesh(kind, itemId) {
    var g = new THREE.Group();
    if (kind === 'hat' && Attachments && Attachments.buildHatMesh) {
      var hMesh = Attachments.buildHatMesh(itemId);
      if (hMesh) { hMesh.scale.setScalar(0.95); g.add(hMesh); return g; }
    }
    if (kind === 'animal') {
      if (Attachments && Attachments.buildStandaloneAnimalMesh) {
        var petMesh = Attachments.buildStandaloneAnimalMesh(itemId);
        petMesh.scale.setScalar(0.58);
        petMesh.position.y = -0.18;
        g.add(petMesh);
        return g;
      }
      var aDef = (Catalog.ANIMALS && Catalog.ANIMALS[itemId]) || { color: '#7e57c2', accent: '#ffd54f' };
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: aDef.color, roughness: 0.65 }));
      g.add(body);
      return g;
    }
    if (kind === 'drive') {
      var sDef = (Catalog.STAT_META && Catalog.STAT_META[itemId]) || { color: '#fbc02d' };
      var orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.21, 1),
        new THREE.MeshStandardMaterial({ color: sDef.color, roughness: 0.25, metalness: 0.4, emissive: new THREE.Color(sDef.color), emissiveIntensity: 0.35 })
      );
      g.add(orb);
      return g;
    }
    var fDef = (Catalog.FRUITS && Catalog.FRUITS[itemId])
      || (Catalog.BONUS_TREE_FRUITS && Catalog.BONUS_TREE_FRUITS[itemId])
      || { color: '#ec407a' };
    var leafMat = new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.68 });
    var stemMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.85 });
    if (itemId === 'orange') {
      var orangeMat = new THREE.MeshStandardMaterial({ color: '#ff8f00', roughness: 0.42, metalness: 0.04 });
      var citrus = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), orangeMat);
      citrus.scale.set(1.04, 0.96, 1.04);
      g.add(citrus);
      var oStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.08, 6), stemMat);
      oStem.position.set(0, 0.22, 0);
      var oLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), leafMat);
      oLeaf.scale.set(1.45, 0.4, 0.8); oLeaf.position.set(0.08, 0.23, 0); oLeaf.rotation.z = 0.42;
      g.add(oStem, oLeaf);
      return g;
    }
    if (itemId === 'peach') {
      var peachMat = new THREE.MeshStandardMaterial({ color: '#ff8a65', roughness: 0.48, metalness: 0.03 });
      var lobeL = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), peachMat);
      lobeL.scale.set(0.95, 1.08, 1.0); lobeL.position.set(-0.06, -0.01, 0);
      var lobeR = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), peachMat);
      lobeR.scale.set(0.95, 1.08, 1.0); lobeR.position.set(0.06, -0.01, 0);
      var blush = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 7),
        new THREE.MeshStandardMaterial({ color: '#f48fb1', roughness: 0.55, transparent: true, opacity: 0.65 })
      );
      blush.scale.set(0.9, 1.0, 0.55); blush.position.set(0.09, 0.01, 0.13);
      var pStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.085, 6), stemMat);
      pStem.position.set(0, 0.185, 0); pStem.rotation.z = -0.15;
      var pLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), leafMat);
      pLeaf.scale.set(1.5, 0.42, 0.8); pLeaf.position.set(0.085, 0.20, 0); pLeaf.rotation.z = 0.4;
      g.add(lobeL, lobeR, blush, pStem, pLeaf);
      return g;
    }
    if (itemId === 'heart_fruit') {
      var hShape = new THREE.Shape();
      hShape.moveTo(0, -0.19);
      hShape.bezierCurveTo(-0.05, -0.14, -0.22, -0.02, -0.22, 0.10);
      hShape.bezierCurveTo(-0.22, 0.21, -0.09, 0.24, 0, 0.14);
      hShape.bezierCurveTo(0.09, 0.24, 0.22, 0.21, 0.22, 0.10);
      hShape.bezierCurveTo(0.22, -0.02, 0.05, -0.14, 0, -0.19);
      var hGeo = new THREE.ExtrudeGeometry(hShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelSegments: 4,
        steps: 1,
        bevelSize: 0.038,
        bevelThickness: 0.042,
      });
      hGeo.center();
      var heartMat = new THREE.MeshStandardMaterial({ color: '#ec407a', roughness: 0.20, metalness: 0.08 });
      var heartMesh = new THREE.Mesh(hGeo, heartMat);
      var hStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.09, 6), stemMat);
      hStem.position.set(0, 0.19, 0); hStem.rotation.z = -0.12;
      var hLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 5), leafMat);
      hLeaf.scale.set(1.45, 0.38, 0.78); hLeaf.position.set(0.075, 0.21, 0); hLeaf.rotation.z = 0.42;
      g.add(heartMesh, hStem, hLeaf);
      return g;
    }
    var fruitMat = new THREE.MeshStandardMaterial({ color: fDef.color, roughness: 0.35, metalness: 0.05 });
    if (itemId === 'star_fruit') {
      var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), fruitMat);
      star.scale.set(1.1, 0.85, 1.1); g.add(star);
    } else {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), fruitMat));
    }
    var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), leafMat);
    leaf.scale.set(1.4, 0.45, 0.8); leaf.position.set(0.08, 0.22, 0); leaf.rotation.z = 0.45;
    g.add(leaf);
    return g;
  }

  function createHelperActor(helperDef, templateInfo) {
    var actor = new THREE.Group();
    actor.name = 'helper_actor_' + helperDef.id;
    actor.userData = { kind: 'helper', helperId: helperDef.id };

    var pivot = new THREE.Group();
    actor.add(pivot);

    var shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 18),
      new THREE.MeshBasicMaterial({ color: 0x1e3a2f, transparent: true, opacity: 0.3, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI * 0.5;
    shadowDisc.position.y = 0.02;
    actor.add(shadowDisc);

    var auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.04, 6, 22),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(helperDef.color || '#4dd0e1'), transparent: true, opacity: 0.45, depthWrite: false })
    );
    auraRing.rotation.x = Math.PI * 0.5;
    auraRing.position.y = 0.05;
    actor.add(auraRing);

    var modelClone = window.SkeletonUtils
      ? window.SkeletonUtils.clone(templateInfo.scene)
      : templateInfo.scene.clone(true);
    modelClone.scale.setScalar(templateInfo.normScale);
    modelClone.position.y = -templateInfo.minY * templateInfo.normScale;
    modelClone.traverse(function (c) {
      if (c.isMesh) { c.castShadow = true; c.receiveShadow = false; }
    });
    pivot.add(modelClone);

    var deliveryMount = new THREE.Group();
    deliveryMount.name = 'helper_delivery_mount';
    deliveryMount.position.set(0, 0.88, 0.55);
    pivot.add(deliveryMount);

    var carryMount = new THREE.Group();
    carryMount.name = 'helper_carry_mount';
    carryMount.position.set(0, 1.56, 0.22);
    pivot.add(carryMount);

    var exclSprite = null;
    var exclTex = null;
    if (typeof document !== 'undefined' && THREE.CanvasTexture && THREE.Sprite && THREE.SpriteMaterial) {
      var ec = document.createElement('canvas');
      ec.width = 128; ec.height = 128;
      var ex = ec.getContext('2d');
      if (ex) {
        ex.clearRect(0, 0, 128, 128);
        ex.fillStyle = '#fff8e1';
        ex.strokeStyle = '#d32f2f';
        ex.lineWidth = 10;
        ex.beginPath();
        ex.arc(64, 64, 48, 0, Math.PI * 2);
        ex.fill();
        ex.stroke();
        ex.fillStyle = '#d32f2f';
        ex.font = '900 78px sans-serif';
        ex.textAlign = 'center';
        ex.textBaseline = 'middle';
        ex.fillText('!', 64, 68);
        exclTex = new THREE.CanvasTexture(ec);
        var exclMat = new THREE.SpriteMaterial({ map: exclTex, transparent: true, depthTest: false, depthWrite: false });
        exclSprite = new THREE.Sprite(exclMat);
        exclSprite.name = 'helper_alert_sprite';
        exclSprite.position.set(0, 2.15, 0);
        exclSprite.scale.set(0.68, 0.68, 1);
        exclSprite.renderOrder = 20;
        exclSprite.visible = false;
        actor.add(exclSprite);
      }
    }

    var tapHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.72, 2.05, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    tapHitbox.position.y = 1.02;
    tapHitbox.userData = { kind: 'helper', helperId: helperDef.id };
    actor.add(tapHitbox);

    // Map real skeleton bones for realistic walking, foot tap, jump, and hand-to-head idle!
    var rig = {
      hips: null, spine: null, head: null,
      upperArmL: null, upperArmR: null,
      foreArmL: null, foreArmR: null,
      handL: null, handR: null,
      thighL: null, thighR: null,
      kneeL: null, kneeR: null,
      footL: null, footR: null,
      tails: [],
    };
    var boneRest = Object.create(null);
    var isAutoSkinned = false;

    if (helperDef.id === 'eggman') {
      // Dynamic 5-bone auto-skinning for static T-pose Dr. Eggman GLB so his arms drop out of T-pose and limbs walk!
      var eggRig = autoSkinEggman(modelClone);
      if (eggRig) {
        isAutoSkinned = true;
        rig.hips = eggRig.hips;
        rig.upperArmL = eggRig.upperArmL;
        rig.upperArmR = eggRig.upperArmR;
        rig.thighL = eggRig.thighL;
        rig.thighR = eggRig.thighR;
        Object.keys(eggRig.rest).forEach(function (u) {
          boneRest[u] = eggRig.rest[u];
        });
      }
    } else {
      var skinnedMeshCount = 0;
      modelClone.traverse(function (node) {
        if (node.isSkinnedMesh) skinnedMeshCount++;
        if (!node.isBone) return;
        var n = node.name || '';
        // Skip duplicate dummy/shadow/IK helper bones (without skipping Shadow himself!)
        if (/^_?dummy|_dummy_|_shadow_|shadow_dummy|footsteps|foot[\s_]*ik|toes?[\s_]*ik/i.test(n)) return;
        boneRest[node.uuid] = node.quaternion.clone();

        if (helperDef.id === 'rouge') {
          if (!rig.thighL && /_06$/.test(n)) rig.thighL = node;
          else if (!rig.kneeL && /_07$/.test(n)) rig.kneeL = node;
          else if (!rig.footL && /_08$/.test(n)) rig.footL = node;
          else if (!rig.thighR && /_010$/.test(n)) rig.thighR = node;
          else if (!rig.kneeR && /_011$/.test(n)) rig.kneeR = node;
          else if (!rig.footR && /_012$/.test(n)) rig.footR = node;
          else if (!rig.upperArmL && /_061$/.test(n)) rig.upperArmL = node;
          else if (!rig.foreArmL && /_062$/.test(n)) rig.foreArmL = node;
          else if (!rig.upperArmR && /_083$/.test(n)) rig.upperArmR = node;
          else if (!rig.foreArmR && /_084$/.test(n)) rig.foreArmR = node;
        }

        if (!rig.hips && /hips|pelvis/i.test(n)) rig.hips = node;
        else if (!rig.spine && /spine1|spine_b|upper.*spine|chest|torso\s*2/i.test(n)) rig.spine = node;
        else if (!rig.spine && /^spine|[\s_]spine/i.test(n)) rig.spine = node;
        else if (!rig.head && /^head|[\s_]head|_head/i.test(n)) rig.head = node;
        else if (!rig.upperArmL && /upper\s*arm.*_l|(?:^|_)l[\s_]*upper\s*arm|(?:^|_)left[\s_]*upper\s*arm|l_arm_a|(?:^|_)left[\s_]*arm(?=$|_|[^a-z])|(?:^|_)arm_?l(?=$|_|[^a-z])|left.*shoulder.*bend|_101$/i.test(n)) rig.upperArmL = node;
        else if (!rig.upperArmR && /upper\s*arm.*_r|(?:^|_)r[\s_]*upper\s*arm|(?:^|_)right[\s_]*upper\s*arm|r_arm_a|(?:^|_)right[\s_]*arm(?=$|_|[^a-z])|(?:^|_)arm_?r(?=$|_|[^a-z])|right.*shoulder.*bend|_120$/i.test(n)) rig.upperArmR = node;
        else if (!rig.foreArmL && /fore\s*arm.*_l|(?:^|_)l[\s_]*fore\s*arm|(?:^|_)left[\s_]*fore\s*arm|l_arm_b|elbow.*_l|(?:^|_)left[\s_]*elbow/i.test(n)) rig.foreArmL = node;
        else if (!rig.foreArmR && /fore\s*arm.*_r|(?:^|_)r[\s_]*fore\s*arm|(?:^|_)right[\s_]*fore\s*arm|r_arm_b|elbow.*_r|(?:^|_)right[\s_]*elbow/i.test(n)) rig.foreArmR = node;
        else if (!rig.handL && /(?:^|_)hand.*_l|(?:^|_)l[\s_]*hand|(?:^|_)left[\s_]*(?:hand|wrist)/i.test(n)) rig.handL = node;
        else if (!rig.handR && /(?:^|_)hand.*_r|(?:^|_)r[\s_]*hand|(?:^|_)right[\s_]*(?:hand|wrist)/i.test(n)) rig.handR = node;
        else if (!rig.thighL && /thigh.*_l|(?:^|_)l[\s_]*thigh|(?:^|_)left[\s_]*thigh|l_leg_a|(?:^|_)left[\s_]*leg(?=$|_|[^a-z])|upleg.*_l|_26$/i.test(n)) rig.thighL = node;
        else if (!rig.thighR && /thigh.*_r|(?:^|_)r[\s_]*thigh|(?:^|_)right[\s_]*thigh|r_leg_a|(?:^|_)right[\s_]*leg(?=$|_|[^a-z])|upleg.*_r|_36$/i.test(n)) rig.thighR = node;
        else if (!rig.kneeL && /knee.*_l|calf.*_l|(?:^|_)l[\s_]*calf|l_leg_b|(?:^|_)left[\s_]*knee|shin.*_l/i.test(n)) rig.kneeL = node;
        else if (!rig.kneeR && /knee.*_r|calf.*_r|(?:^|_)r[\s_]*calf|r_leg_b|(?:^|_)right[\s_]*knee|shin.*_r/i.test(n)) rig.kneeR = node;
        else if (!rig.footL && /foot.*_l|(?:^|_)l[\s_]*foot|l_foot_a|(?:^|_)left[\s_]*foot/i.test(n)) rig.footL = node;
        else if (!rig.footR && /foot.*_r|(?:^|_)r[\s_]*foot|r_foot_a|(?:^|_)right[\s_]*foot/i.test(n)) rig.footR = node;
        else if (/tail|ear|hair|ribbon|wing|ponytail/i.test(n)) rig.tails.push(node);
      });

      // Parent-chain fallback for garbled UTF-8 bone names (Knuckles / Rouge)
      if (!rig.upperArmL && rig.foreArmL && rig.foreArmL.parent && rig.foreArmL.parent.isBone) {
        rig.upperArmL = rig.foreArmL.parent;
        if (!boneRest[rig.upperArmL.uuid]) boneRest[rig.upperArmL.uuid] = rig.upperArmL.quaternion.clone();
      }
      if (!rig.upperArmR && rig.foreArmR && rig.foreArmR.parent && rig.foreArmR.parent.isBone) {
        rig.upperArmR = rig.foreArmR.parent;
        if (!boneRest[rig.upperArmR.uuid]) boneRest[rig.upperArmR.uuid] = rig.upperArmR.quaternion.clone();
      }
      if (!rig.thighL && rig.kneeL && rig.kneeL.parent && rig.kneeL.parent.isBone) {
        rig.thighL = rig.kneeL.parent;
        if (!boneRest[rig.thighL.uuid]) boneRest[rig.thighL.uuid] = rig.thighL.quaternion.clone();
      }
      if (!rig.thighR && rig.kneeR && rig.kneeR.parent && rig.kneeR.parent.isBone) {
        rig.thighR = rig.kneeR.parent;
        if (!boneRest[rig.thighR.uuid]) boneRest[rig.thighR.uuid] = rig.thighR.quaternion.clone();
      }

      // If a GLB ships real bone hierarchy with ZERO SkinnedMeshes (sonic-hd.glb, tails_sonic_the_hedgehog.glb),
      // auto-skin its static meshes directly onto a clean 10-bone skeleton anchored at the real GLB bone positions!
      if (skinnedMeshCount === 0 && (rig.upperArmL || rig.thighL)) {
        var segRig = autoSkinFromExistingBones(modelClone, rig, helperDef.id);
        if (segRig) {
          isAutoSkinned = true;
          rig = {
            hips: segRig.hips, spine: null, head: null,
            upperArmL: segRig.upperArmL, upperArmR: segRig.upperArmR,
            foreArmL: segRig.foreArmL, foreArmR: segRig.foreArmR,
            handL: null, handR: null,
            thighL: segRig.thighL, thighR: segRig.thighR,
            kneeL: segRig.kneeL, kneeR: segRig.kneeR,
            footL: null, footR: null,
            tails: segRig.tails || [],
          };
          boneRest = segRig.rest;
        }
      }
    }

    var mixer = null;
    if (!isAutoSkinned && templateInfo.animations && templateInfo.animations.length > 0 && THREE.AnimationMixer) {
      var clip = templateInfo.animations.find(function (c) { return /walk|run|idle/i.test(c.name); }) || templateInfo.animations[0];
      if (clip && clip.tracks && clip.tracks.length > 2) {
        mixer = new THREE.AnimationMixer(modelClone);
        mixer.clipAction(clip).play();
      }
    }

    // Compute actor-space bone metadata & exact world-space T-pose arm drop quaternions!
    modelClone.updateMatrixWorld(true);
    var boneMeta = Object.create(null);
    var _pPos = new THREE.Vector3();
    var _cPos = new THREE.Vector3();
    var _dirV = new THREE.Vector3();
    var _tgtV = new THREE.Vector3();

    function initBoneMeta(bone, isUpperArm, fallbackChild, sideHint) {
      if (!bone || !boneRest[bone.uuid] || boneMeta[bone.uuid]) return;
      var pWorldQ = new THREE.Quaternion();
      if (bone.parent) bone.parent.getWorldQuaternion(pWorldQ);
      var meta = {
        restLocalQ: boneRest[bone.uuid].clone(),
        parentWorldQ: pWorldQ,
        parentWorldQInv: pWorldQ.clone().invert(),
        armDropQ: null,
        armSide: sideHint || 1,
      };
      if (isUpperArm && !isAutoSkinned) {
        bone.getWorldPosition(_pPos);
        var childBone = fallbackChild || bone.children.find(function (c) { return c.isBone; }) || null;
        if (childBone) {
          childBone.getWorldPosition(_cPos);
          _dirV.subVectors(_cPos, _pPos);
        } else {
          _dirV.set(0, 0, 0);
        }
        if (_dirV.lengthSq() > 0.00001) {
          _dirV.normalize();
          var side = Math.abs(_dirV.x) > 0.05 ? (_dirV.x >= 0 ? 1 : -1) : (sideHint || 1);
          meta.armSide = side;
          // If arm sticks out horizontally (T-pose or wide A-pose), drop it naturally down at side!
          if (Math.abs(_dirV.y) < 0.72) {
            _tgtV.set(side * 0.20, -0.978, 0.04).normalize();
            meta.armDropQ = new THREE.Quaternion().setFromUnitVectors(_dirV, _tgtV);
          }
        } else {
          var fbSide = sideHint || (_pPos.x >= 0 ? 1 : -1);
          meta.armSide = fbSide;
          meta.armDropQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, fbSide > 0 ? -1.24 : 1.24, 'XYZ'));
        }
      }
      boneMeta[bone.uuid] = meta;
    }

    initBoneMeta(rig.hips, false);
    initBoneMeta(rig.spine, false);
    initBoneMeta(rig.head, false);
    initBoneMeta(rig.upperArmL, true, rig.foreArmL, 1);
    initBoneMeta(rig.upperArmR, true, rig.foreArmR, -1);
    initBoneMeta(rig.foreArmL, false);
    initBoneMeta(rig.foreArmR, false);
    initBoneMeta(rig.thighL, false);
    initBoneMeta(rig.thighR, false);
    initBoneMeta(rig.kneeL, false);
    initBoneMeta(rig.kneeR, false);
    initBoneMeta(rig.footL, false);
    initBoneMeta(rig.footR, false);
    rig.tails.forEach(function (tb) { initBoneMeta(tb, false); });

    var state = {
      petCooldown: 22.0, // Much slower petting so Chao stay Balanced for a long time!
      petGestureTimer: 0,
      wanderX: 2.2,
      wanderZ: -1.4,
      wanderTimer: 2.5,
      idleMode: null, // null | 'tap_foot' | 'jump_idle' | 'look_hand'
      idleTimer: 0,
      moving: false,
      smoothSpeed: 0,
      walkPhase: Math.random() * Math.PI * 2,
      gaitWeight: 0,
      prevX: 2.8,
      prevZ: -1.6,
      phase: Math.random() * Math.PI * 2,
      delivery: null, // { phase: 'to_bin'|'pickup'|'to_chao'|'handoff', chaoId, kind, itemId, pauseTimer, onDelivered, onHandoffStart }
      animalPickup: null, // { phase: 'to_animal'|'pickup'|'to_chao'|'handoff', animalId, ax, az, chaoId, pauseTimer, onDelivered, onAbort }
      wave: null, // { style: 'friendly'|'dismissive', elapsed, duration }
      popAnim: null, // { id, targetPos, elapsed, duration, popAt, popFired, onPopMoment, onDone, origX, origZ, origYaw }
      pendingPop: null,
      surprised: null, // { elapsed, duration }
      carriedAnimalId: null,
      stuckTimer: 0,
      stuckX: 2.8,
      stuckZ: -1.6,
    };
    actor.position.set(2.8, 0, -1.6);

    var tmpQ = new THREE.Quaternion();
    var tmpQ2 = new THREE.Quaternion();
    var tmpQ3 = new THREE.Quaternion();
    var tmpEuler = new THREE.Euler();

    function setBoneOffset(bone, rx, ry, rz) {
      if (!bone || !boneRest[bone.uuid]) return;
      tmpEuler.set(rx, ry, rz, 'XYZ');
      tmpQ.setFromEuler(tmpEuler);
      // Pre-multiply for Eggman's lowered arms so walk swings pitch cleanly forward/back around world X!
      if (helperDef.id === 'eggman' && (bone === rig.upperArmL || bone === rig.upperArmR)) {
        bone.quaternion.copy(tmpQ).multiply(boneRest[bone.uuid]);
      } else {
        bone.quaternion.copy(boneRest[bone.uuid]).multiply(tmpQ);
      }
    }

    // Actor-space bone rotation (consistent forward/back X pitch across ALL GLB bone conventions + arm-drop!)
    function setActorBone(bone, rx, ry, rz, useArmDrop) {
      if (!bone) return;
      var meta = boneMeta[bone.uuid];
      if (!meta) { setBoneOffset(bone, rx, ry, rz); return; }
      tmpEuler.set(rx, ry, rz, 'XYZ');
      tmpQ.setFromEuler(tmpEuler);
      if (useArmDrop && meta.armDropQ) {
        tmpQ.multiply(meta.armDropQ);
      } else if (!useArmDrop && bone.parent && boneMeta[bone.parent.uuid] && boneMeta[bone.parent.uuid].armDropQ) {
        // Conjugate elbow rotation into the parent upperArm's dropped frame so elbows bend cleanly forward!
        var pDrop = boneMeta[bone.parent.uuid].armDropQ;
        tmpQ3.copy(pDrop).invert().multiply(tmpQ).multiply(pDrop);
        tmpQ.copy(tmpQ3);
      }
      tmpQ2.copy(meta.parentWorldQInv).multiply(tmpQ).multiply(meta.parentWorldQ).multiply(meta.restLocalQ);
      bone.quaternion.copy(tmpQ2);
    }

    function resetRig() {
      Object.keys(rig).forEach(function (k) {
        var val = rig[k];
        if (Array.isArray(val)) {
          val.forEach(function (b) { if (boneRest[b.uuid]) b.quaternion.copy(boneRest[b.uuid]); });
        } else if (val && boneRest[val.uuid]) {
          val.quaternion.copy(boneRest[val.uuid]);
        }
      });
    }

    function clearDeliveryMount() {
      while (deliveryMount.children.length > 0) deliveryMount.remove(deliveryMount.children[0]);
    }

    function clearCarriedAnimal() {
      while (carryMount.children.length > 0) carryMount.remove(carryMount.children[0]);
      state.carriedAnimalId = null;
    }

    function setCarriedAnimal(animalId) {
      clearCarriedAnimal();
      if (!animalId) return null;
      var mesh = buildDeliveryItemMesh('animal', animalId);
      mesh.scale.setScalar(1.05);
      carryMount.add(mesh);
      state.carriedAnimalId = animalId;
      return mesh;
    }

    function triggerSurprised(duration) {
      var dur = Math.max(0.35, Number(duration) || 1.05);
      state.surprised = { elapsed: 0, duration: dur };
      state.idleMode = null;
      state.idleTimer = 0;
      if (exclSprite) exclSprite.visible = true;
      return state.surprised;
    }

    function getSurprisedState() {
      return state.surprised
        ? { active: true, elapsed: state.surprised.elapsed, duration: state.surprised.duration }
        : { active: false, elapsed: 0, duration: 0 };
    }

    function isDeliveryBusy() {
      return Boolean(state.delivery);
    }

    // Strict two-stage delivery from Storage Bin -> Chao! Returns false if already busy.
    function queueDeliveryFromBin(chaoId, kind, itemId, onDelivered, onHandoffStart, onAbort) {
      if (state.delivery) return false;
      clearDeliveryMount();
      state.delivery = {
        phase: 'to_bin',
        chaoId: chaoId,
        kind: kind,
        itemId: itemId,
        pauseTimer: 0,
        onDelivered: onDelivered,
        onHandoffStart: typeof onHandoffStart === 'function' ? onHandoffStart : null,
        onAbort: typeof onAbort === 'function' ? onAbort : null,
      };
      state.idleMode = null;
      state.idleTimer = 0;
      state.petGestureTimer = 0;
      return true;
    }

    function cancelDeliveryForChao(chaoId) {
      if (state.delivery && state.delivery.chaoId === chaoId) {
        var aborted = state.delivery;
        state.delivery = null;
        clearDeliveryMount();
        if (aborted.onAbort) aborted.onAbort('target_removed');
      }
    }

    function triggerWave(style) {
      var resolvedStyle = style === 'dismissive' ? 'dismissive' : 'friendly';
      state.wave = {
        style: resolvedStyle,
        elapsed: 0,
        duration: resolvedStyle === 'dismissive' ? 1.15 : 1.32,
      };
      state.idleMode = null;
      state.idleTimer = 0;
      return state.wave;
    }

    var POP_ANIM_META = {
      pistol_shot: { duration: 1.05, popAt: 0.42 },
      hover_drone: { duration: 1.35, popAt: 0.72 },
      rock_throw: { duration: 1.18, popAt: 0.60 },
      tail_propeller: { duration: 1.35, popAt: 0.66 },
      spin_ball_jump: { duration: 1.02, popAt: 0.50 },
      water_geyser: { duration: 1.25, popAt: 0.58 },
      hammer_rock_baseball: { duration: 1.32, popAt: 0.66 },
      heart_glide_pop: { duration: 1.24, popAt: 0.62 },
      shell_roll_bounce: { duration: 1.10, popAt: 0.54 },
      chao_light_orb: { duration: 1.22, popAt: 0.60 },
      psychic_burst: { duration: 1.18, popAt: 0.56 },
      lockon_laser: { duration: 1.16, popAt: 0.58 },
      shoulder_rocket: { duration: 1.26, popAt: 0.62 },
      fishing_bobber_cast: { duration: 1.30, popAt: 0.66 },
      cyber_hammer_toss: { duration: 1.22, popAt: 0.60 },
      jet_dash_arc: { duration: 1.06, popAt: 0.52 },
      golden_chaos_nova: { duration: 1.24, popAt: 0.60 },
      jump_pop: { duration: 0.98, popAt: 0.48 },
    };

    function startPopAnimNow(req) {
      var id = POP_ANIM_META[req.id] ? req.id : 'jump_pop';
      var meta = POP_ANIM_META[id];
      var tx = req.targetPos ? req.targetPos.x : actor.position.x;
      var tz = req.targetPos ? req.targetPos.z : actor.position.z;
      var ty = req.targetPos ? req.targetPos.y : 3.2;
      state.popAnim = {
        id: id,
        targetPos: { x: tx, y: ty, z: tz },
        elapsed: 0,
        duration: meta.duration,
        popAt: meta.popAt,
        popFired: false,
        onPopMoment: req.onPopMoment || null,
        onDone: req.onDone || null,
        origX: actor.position.x,
        origZ: actor.position.z,
        origYaw: actor.rotation.y,
      };
      state.idleMode = null;
      state.idleTimer = 0;
      state.wave = null;
      return true;
    }

    function triggerPopAnim(popAnimId, balloonWorldPos, onPopMoment, onDone) {
      var req = {
        id: popAnimId || (helperDef && helperDef.popAnim) || 'jump_pop',
        targetPos: balloonWorldPos ? { x: balloonWorldPos.x, y: balloonWorldPos.y, z: balloonWorldPos.z } : { x: actor.position.x, y: 3.2, z: actor.position.z },
        onPopMoment: typeof onPopMoment === 'function' ? onPopMoment : null,
        onDone: typeof onDone === 'function' ? onDone : null,
      };
      if (state.delivery || state.animalPickup) {
        state.pendingPop = req;
        return { queued: true, id: req.id };
      }
      startPopAnimNow(req);
      return { queued: false, id: POP_ANIM_META[req.id] ? req.id : 'jump_pop' };
    }

    function clearPopState() {
      state.pendingPop = null;
      if (state.popAnim) {
        var pa = state.popAnim;
        state.popAnim = null;
        actor.position.set(pa.origX, 0, pa.origZ);
        actor.rotation.y = pa.origYaw;
      }
      pivot.position.set(0, 0, 0);
      pivot.rotation.set(0, 0, 0);
      pivot.scale.set(1, 1, 1);
      resetRig();
    }

    function queueAnimalPickup(animalId, x, z, chaoId, onDelivered, onAbort) {
      if (state.animalPickup) {
        if (typeof onAbort === 'function') onAbort('pickup_busy');
        return false;
      }
      state.animalPickup = {
        phase: 'to_animal',
        animalId: animalId,
        ax: x,
        az: z,
        chaoId: chaoId || null,
        pauseTimer: 0,
        onDelivered: typeof onDelivered === 'function' ? onDelivered : null,
        onAbort: typeof onAbort === 'function' ? onAbort : null,
      };
      state.idleMode = null;
      state.idleTimer = 0;
      return true;
    }

    function getPopAnimState() {
      if (state.popAnim) {
        return { active: true, queued: false, id: state.popAnim.id, elapsed: state.popAnim.elapsed, duration: state.popAnim.duration };
      }
      if (state.pendingPop) {
        return { active: false, queued: true, id: state.pendingPop.id, elapsed: 0, duration: 0 };
      }
      return { active: false, queued: false, id: null, elapsed: 0, duration: 0 };
    }

    function getWaveState() {
      return state.wave ? { active: true, style: state.wave.style, elapsed: state.wave.elapsed, duration: state.wave.duration } : { active: false, style: null, elapsed: 0, duration: 0 };
    }

    function dispose() {
      clearPopState();
      clearDeliveryMount();
      clearCarriedAnimal();
      state.wave = null;
      state.surprised = null;
      state.delivery = null;
      state.animalPickup = null;
      if (exclSprite) {
        exclSprite.visible = false;
        if (exclSprite.material && typeof exclSprite.material.dispose === 'function') exclSprite.material.dispose();
        exclSprite = null;
      }
      if (exclTex && typeof exclTex.dispose === 'function') {
        exclTex.dispose();
        exclTex = null;
      }
      if (mixer) {
        try { mixer.stopAllAction(); } catch {}
        mixer = null;
      }
      actor.traverse(function (node) {
        if (!node.isMesh) return;
        if (node.geometry && typeof node.geometry.dispose === 'function' && (node === shadowDisc || node === auraRing || node === tapHitbox)) {
          node.geometry.dispose();
        }
        if (node.material && (node === shadowDisc || node === auraRing || node === tapHitbox)) {
          if (typeof node.material.dispose === 'function') node.material.dispose();
        }
      });
    }

    // Continuous multi-angle path evaluator: avoids ALL static buildings/obstacles AND other Chao every frame!
    var STEER_ANGLES = [0, 0.36, -0.36, 0.75, -0.75, 1.18, -1.18, 1.65, -1.65, 2.15, -2.15, 2.65, -2.65];

    function steerToward(goalX, goalZ, speed, dt, obstacles, avoidChao, ignoreChaoId, bounds, goalObName) {
      var dx = goalX - actor.position.x;
      var dz = goalZ - actor.position.z;
      var dist = Math.hypot(dx, dz);
      if (dist <= 0.01) return dist;
      var baseAng = Math.atan2(dx, dz);
      var b = bounds || { minX: -5.8, maxX: 5.8, minZ: -3.5, maxZ: 4.1 };
      var probes = [0.42, 0.88, 1.38];

      var bestAng = baseAng;
      var bestScore = -Infinity;

      for (var ai = 0; ai < STEER_ANGLES.length; ai++) {
        var rel = STEER_ANGLES[ai];
        var ang = baseAng + rel;
        var sx = Math.sin(ang);
        var sz = Math.cos(ang);
        var score = Math.cos(rel) * 3.8; // Prefer direct route toward goal

        // Smooth heading continuity so helper doesn't jitter side-to-side
        var hDiff = ang - actor.rotation.y;
        while (hDiff > Math.PI) hDiff -= Math.PI * 2;
        while (hDiff < -Math.PI) hDiff += Math.PI * 2;
        score += Math.cos(hDiff) * 0.38;

        for (var pi = 0; pi < probes.length; pi++) {
          var pd = Math.min(probes[pi], dist + 0.15);
          var px = actor.position.x + sx * pd;
          var pz = actor.position.z + sz * pd;
          var w = 1.0 - pi * 0.24;

          // Keep inside garden bounds
          if (px < b.minX + 0.32 || px > b.maxX - 0.32 || pz < b.minZ + 0.32 || pz > b.maxZ - 0.32) {
            score -= 10.0 * w;
          }
          // Steer cleanly around ALL buildings & props (allow close approach to goal & gentler steer for soft obstacles!)
          for (var oi = 0; oi < obstacles.length; oi++) {
            var ob = obstacles[oi];
            var isGoalOb = Boolean(goalObName && ob.name === goalObName);
            var clearR = ob.soft
              ? (ob.r + (isGoalOb ? 0.25 : 0.38))
              : (ob.r + (isGoalOb ? 0.32 : 0.56));
            var od = Math.hypot(px - ob.x, pz - ob.z);
            if (od < clearR) {
              if (ob.soft) {
                score -= (isGoalOb ? 2.5 : 4.5 + (clearR - od) * 3.5) * w;
              } else {
                score -= (isGoalOb ? 6.0 : 18.0 + (clearR - od) * 14.0) * w;
              }
            } else if (!isGoalOb && od < clearR + (ob.soft ? 0.22 : 0.38)) {
              score -= (clearR + (ob.soft ? 0.22 : 0.38) - od) * (ob.soft ? 1.4 : 3.8) * w;
            }
          }
          // Continuously steer around other Chao bystanders!
          if (avoidChao && avoidChao.length) {
            for (var ci = 0; ci < avoidChao.length; ci++) {
              var ch = avoidChao[ci];
              if (!ch || (ignoreChaoId && ch.id === ignoreChaoId)) continue;
              var cd = Math.hypot(px - ch.x, pz - ch.z);
              var chClear = 0.78;
              if (cd < chClear) {
                score -= (11.0 + (chClear - cd) * 10.0) * w;
              } else if (cd < chClear + 0.28) {
                score -= (chClear + 0.28 - cd) * 2.5 * w;
              }
            }
          }
        }

        if (score > bestScore) {
          bestScore = score;
          bestAng = ang;
        }
      }

      var nx = Math.sin(bestAng);
      var nz = Math.cos(bestAng);
      actor.position.x += nx * speed * dt;
      actor.position.z += nz * speed * dt;
      var diff = bestAng - actor.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.rotation.y += diff * Math.min(1, dt * 10);
      return dist;
    }

    function update(dt, elapsed, chaoList, onPet, env) {
      if (mixer) mixer.update(dt);
      var obstacles = (env && env.obstacles) || [];
      var binPos = (env && env.storagePos) || { x: 4.9, z: 2.3 };
      var bounds = (env && env.bounds) || { minX: -5.8, maxX: 5.8, minZ: -3.5, maxZ: 4.1 };

      if (state.wave) {
        state.wave.elapsed += dt;
        if (state.wave.elapsed >= state.wave.duration) {
          state.wave = null;
        }
      }

      if (state.surprised) {
        state.surprised.elapsed += dt;
        if (state.surprised.elapsed >= state.surprised.duration) {
          state.surprised = null;
          if (exclSprite) exclSprite.visible = false;
        }
      }

      if (!state.delivery && !state.popAnim && state.pendingPop) {
        var nextPop = state.pendingPop;
        state.pendingPop = null;
        startPopAnimNow(nextPop);
      }

      if (state.popAnim) {
        var pAct = state.popAnim;
        pAct.elapsed += dt;
        state.moving = false;
        var pp = Math.min(1, pAct.elapsed / Math.max(0.01, pAct.duration));
        var popPt = pAct.popAt / Math.max(0.01, pAct.duration);
        var toBx = pAct.targetPos.x - pAct.origX;
        var toBz = pAct.targetPos.z - pAct.origZ;
        var faceBalloonYaw = Math.atan2(toBx, toBz);

        if (!pAct.popFired && pAct.elapsed >= pAct.popAt) {
          pAct.popFired = true;
          if (pAct.onPopMoment) pAct.onPopMoment(pAct.id, actor.position.x, actor.position.y, actor.position.z);
        }

        // Update helper body kinematics for signature pop animations
        var hBob = 0;
        var hPitch = 0;
        var hRoll = 0;
        var hYaw = faceBalloonYaw;
        var hScaleX = 1, hScaleY = 1, hScaleZ = 1;
        var pArc = Math.sin(pp * Math.PI);

        if (pAct.id === 'spin_ball_jump' || pAct.id === 'shell_roll_bounce' || pAct.id === 'jet_dash_arc') {
          var travel = pAct.id === 'jet_dash_arc' ? 0.45 : 0.35;
          actor.position.x = pAct.origX + toBx * pArc * travel;
          actor.position.z = pAct.origZ + toBz * pArc * travel;
          hBob = pArc * (pAct.targetPos.y * 0.72);
          hPitch = pAct.id === 'jet_dash_arc' ? 0.55 : pp * Math.PI * 6;
          if (pAct.id === 'spin_ball_jump' || pAct.id === 'shell_roll_bounce') {
            hScaleX = 0.88; hScaleY = 0.76; hScaleZ = 0.88;
          }
        } else if (pAct.id === 'tail_propeller' || pAct.id === 'heart_glide_pop') {
          actor.position.x = pAct.origX + toBx * pArc * 0.4;
          actor.position.z = pAct.origZ + toBz * pArc * 0.4;
          hBob = pArc * (pAct.targetPos.y * 0.68);
          hPitch = 0.25 * pArc;
          hYaw = faceBalloonYaw + (pAct.id === 'tail_propeller' ? Math.sin(pp * Math.PI * 4) * 0.2 : 0);
        } else if (pAct.id === 'pistol_shot' || pAct.id === 'lockon_laser' || pAct.id === 'shoulder_rocket') {
          var recoil = (pp >= popPt && pp < popPt + 0.25) ? Math.sin(((pp - popPt) / 0.25) * Math.PI) : 0;
          hPitch = -recoil * 0.24;
          hBob = recoil * 0.06;
        } else if (pAct.id === 'rock_throw' || pAct.id === 'cyber_hammer_toss' || pAct.id === 'fishing_bobber_cast') {
          var windup = pp < popPt ? (pp / Math.max(0.01, popPt)) : 0;
          hPitch = pp < popPt ? -0.18 * windup : 0.24 * Math.sin(((pp - popPt) / Math.max(0.01, 1 - popPt)) * Math.PI);
          hBob = Math.sin(pp * Math.PI) * 0.2;
        } else if (pAct.id === 'hammer_rock_baseball') {
          var swingProg = Math.min(1, Math.max(0, (pp - 0.3) / 0.35));
          hYaw = faceBalloonYaw + (pp < 0.35 ? -0.85 : -0.85 + swingProg * 1.9);
          hBob = Math.sin(pp * Math.PI) * 0.16;
        } else if (pAct.id === 'hover_drone' || pAct.id === 'water_geyser' || pAct.id === 'chao_light_orb' || pAct.id === 'psychic_burst' || pAct.id === 'golden_chaos_nova') {
          hBob = Math.sin(pp * Math.PI) * (pAct.id === 'golden_chaos_nova' ? 0.55 : 0.22);
          hPitch = -0.16 * pArc;
        } else {
          // jump_pop fallback
          hBob = pArc * 1.65;
          hPitch = pArc * 0.2;
        }

        actor.rotation.y = hYaw;
        resetRig();
        var popArmR = -1.65;
        var popArmL = -0.35;
        if (pAct.id === 'pistol_shot') {
          popArmR = -1.85; popArmL = -1.0;
        } else if (pAct.id === 'hammer_rock_baseball' || pAct.id === 'cyber_hammer_toss') {
          popArmR = -2.2 + Math.sin(pp * Math.PI) * 1.4;
          popArmL = -2.0 + Math.sin(pp * Math.PI) * 1.3;
        } else if (pAct.id === 'rock_throw' || pAct.id === 'fishing_bobber_cast') {
          popArmR = pp < popPt ? -2.7 : -0.65;
          popArmL = -0.5;
        } else if (pAct.id === 'golden_chaos_nova' || pAct.id === 'psychic_burst' || pAct.id === 'water_geyser' || pAct.id === 'chao_light_orb') {
          popArmL = -2.35; popArmR = -2.35;
        } else if (pAct.id === 'hover_drone' || pAct.id === 'lockon_laser') {
          popArmR = -1.45; popArmL = -0.45;
        }
        setActorBone(rig.upperArmL, popArmL, 0, 0.14, true);
        setActorBone(rig.upperArmR, popArmR, 0, -0.14, true);
        setActorBone(rig.foreArmR, -0.25, 0, 0, false);
        setActorBone(rig.head, -0.35 * pArc, 0, 0, false);
        if (pAct.id === 'tail_propeller') {
          for (var ptb = 0; ptb < rig.tails.length; ptb++) {
            setActorBone(rig.tails[ptb], elapsed * 24, 0, elapsed * 18, false);
          }
        }
        pivot.position.y = hBob;
        pivot.rotation.x = hPitch;
        pivot.rotation.z = hRoll;
        pivot.scale.set(hScaleX, hScaleY, hScaleZ);
        auraRing.material.opacity = 0.9;

        if (pAct.elapsed >= pAct.duration) {
          var donePop = state.popAnim;
          state.popAnim = null;
          actor.position.set(donePop.origX, 0, donePop.origZ);
          actor.rotation.y = donePop.origYaw;
          pivot.position.set(0, 0, 0);
          pivot.rotation.set(0, 0, 0);
          pivot.scale.set(1, 1, 1);
          resetRig();
          if (donePop.onDone) donePop.onDone(donePop.id);
        }
        return;
      }

      if (state.delivery) {
        var del = state.delivery;
        var targetChao = (chaoList || []).find(function (c) { return c.id === del.chaoId; }) || (chaoList && chaoList[0]) || null;

        if (del.phase === 'to_bin') {
          var binOb = null;
          for (var boi = 0; boi < obstacles.length; boi++) {
            if (obstacles[boi].name === 'storage') { binOb = obstacles[boi]; break; }
          }
          var binSafeR = (binOb ? binOb.r : 0.82) + 0.52 + 0.26; // Outside obstacle pushback radius!
          var bOffX = binPos.x + binSafeR * 0.96;
          var bOffZ = binPos.z + binSafeR * 0.28;
          // If the storage bin pickup spot overlaps another obstacle, try opposite/south side
          var candidates = [
            { x: binPos.x + binSafeR * 0.96, z: binPos.z + binSafeR * 0.28 },
            { x: binPos.x, z: binPos.z + binSafeR },
            { x: binPos.x - binSafeR * 0.96, z: binPos.z + binSafeR * 0.28 },
            { x: binPos.x, z: binPos.z - binSafeR },
          ];
          var bestDist = Infinity;
          for (var bci = 0; bci < candidates.length; bci++) {
            var cand = candidates[bci];
            if (cand.x < bounds.minX + 0.3 || cand.x > bounds.maxX - 0.3 || cand.z < bounds.minZ + 0.3 || cand.z > bounds.maxZ - 0.3) continue;
            var blocked = false;
            for (var coi = 0; coi < obstacles.length; coi++) {
              var cob = obstacles[coi];
              if (cob.name === 'storage') continue;
              if (Math.hypot(cand.x - cob.x, cand.z - cob.z) < cob.r + 0.58) { blocked = true; break; }
            }
            if (blocked) continue;
            var cdToH = Math.hypot(cand.x - actor.position.x, cand.z - actor.position.z);
            if (cdToH < bestDist) { bestDist = cdToH; bOffX = cand.x; bOffZ = cand.z; }
          }
          var binGoalX = bOffX;
          var binGoalZ = bOffZ;
          var bDist = steerToward(binGoalX, binGoalZ, 3.25, dt, obstacles, chaoList, null, bounds, 'storage');
          var distToBinCenter = Math.hypot(actor.position.x - binPos.x, actor.position.z - binPos.z);
          state.moving = bDist > 0.35;
          if (bDist <= 0.62 || distToBinCenter <= binSafeR + 0.55) {
            state.moving = false;
            del.phase = 'pickup';
            del.pauseTimer = 0.55;
            actor.rotation.y = Math.atan2(binPos.x - actor.position.x, binPos.z - actor.position.z);
          }
        } else if (del.phase === 'pickup') {
          state.moving = false;
          del.pauseTimer -= dt;
          if (del.pauseTimer <= 0) {
            clearDeliveryMount();
            deliveryMount.add(buildDeliveryItemMesh(del.kind, del.itemId));
            del.phase = 'to_chao';
          }
        } else if (del.phase === 'to_chao' && targetChao) {
          var cgX = targetChao.x + 0.85;
          var cgZ = targetChao.z + 0.25;
          var cDist = steerToward(cgX, cgZ, 3.1, dt, obstacles, chaoList, targetChao.id, bounds);
          var distToChao = Math.hypot(actor.position.x - targetChao.x, actor.position.z - targetChao.z);
          state.moving = cDist > 0.38;
          deliveryMount.position.y = 0.92 + Math.abs(Math.sin(elapsed * 10)) * 0.08;
          deliveryMount.rotation.y += dt * 2.2;
          if (cDist <= 0.52 || distToChao <= 1.38) {
            state.moving = false;
            del.phase = 'handoff';
            del.pauseTimer = 0.72;
            actor.rotation.y = Math.atan2(targetChao.x - actor.position.x, targetChao.z - actor.position.z);
            if (del.onHandoffStart) {
              del.onHandoffStart(del.chaoId, actor.position.x, actor.position.z, del.kind, del.itemId);
            }
          }
        } else if (del.phase === 'handoff') {
          state.moving = false;
          del.pauseTimer -= dt;
          if (targetChao) {
            var hFaceYaw = Math.atan2(targetChao.x - actor.position.x, targetChao.z - actor.position.z);
            var hFaceDiff = hFaceYaw - actor.rotation.y;
            while (hFaceDiff > Math.PI) hFaceDiff -= Math.PI * 2;
            while (hFaceDiff < -Math.PI) hFaceDiff += Math.PI * 2;
            actor.rotation.y += hFaceDiff * Math.min(1, dt * 8);
          }
          deliveryMount.position.y = 0.9 + Math.sin(elapsed * 12) * 0.09;
          if (del.pauseTimer <= 0) {
            var finished = state.delivery;
            state.delivery = null;
            clearDeliveryMount();
            state.petCooldown = 22.0;
            if (finished.onDelivered && targetChao) {
              finished.onDelivered(finished.chaoId, finished.kind, finished.itemId, targetChao.x, targetChao.z, actor.position.x, actor.position.z);
            } else if (finished.onAbort) {
              finished.onAbort('target_missing');
            }
          }
        } else {
          var abortedDel = state.delivery;
          state.delivery = null;
          clearDeliveryMount();
          if (abortedDel && abortedDel.onAbort) abortedDel.onAbort('target_missing');
        }
      } else if (state.animalPickup) {
        var ap = state.animalPickup;
        var apTarget = (chaoList || []).find(function (c) { return c.id === ap.chaoId; }) || (chaoList && chaoList[0]) || null;
        if (ap.phase === 'to_animal') {
          var aDist = steerToward(ap.ax, ap.az, 3.35, dt, obstacles, chaoList, null, bounds);
          state.moving = aDist > 0.35;
          if (aDist <= 0.65) {
            state.moving = false;
            ap.phase = 'pickup';
            ap.pauseTimer = 0.38;
          }
        } else if (ap.phase === 'pickup') {
          state.moving = false;
          ap.pauseTimer -= dt;
          if (ap.pauseTimer <= 0) {
            clearDeliveryMount();
            deliveryMount.add(buildDeliveryItemMesh('animal', ap.animalId));
            ap.phase = 'to_chao';
          }
        } else if (ap.phase === 'to_chao' && apTarget) {
          var apCgX = apTarget.x + 0.85;
          var apCgZ = apTarget.z + 0.25;
          var apCDist = steerToward(apCgX, apCgZ, 3.15, dt, obstacles, chaoList, apTarget.id, bounds);
          var apDistToChao = Math.hypot(actor.position.x - apTarget.x, actor.position.z - apTarget.z);
          state.moving = apCDist > 0.38;
          deliveryMount.position.y = 0.92 + Math.abs(Math.sin(elapsed * 10)) * 0.08;
          deliveryMount.rotation.y += dt * 2.2;
          if (apCDist <= 0.55 || apDistToChao <= 1.38) {
            state.moving = false;
            ap.phase = 'handoff';
            ap.pauseTimer = 0.55;
            actor.rotation.y = Math.atan2(apTarget.x - actor.position.x, apTarget.z - actor.position.z);
          }
        } else if (ap.phase === 'handoff') {
          state.moving = false;
          ap.pauseTimer -= dt;
          deliveryMount.position.y = 0.9 + Math.sin(elapsed * 12) * 0.09;
          if (ap.pauseTimer <= 0) {
            var finAp = state.animalPickup;
            state.animalPickup = null;
            clearDeliveryMount();
            if (apTarget && finAp.onDelivered) finAp.onDelivered(apTarget.id, finAp.animalId);
            else if (finAp.onAbort) finAp.onAbort('target_missing');
          }
        } else {
          var abAp = state.animalPickup;
          state.animalPickup = null;
          clearDeliveryMount();
          if (abAp && abAp.onAbort) abAp.onAbort('target_missing');
        }
      } else {
        // INDEPENDENT roaming around the whole garden (NOT glued to Chao!)
        state.petCooldown -= dt;

        // Occasional friendly pet ONLY when near a Chao and cooldown elapsed
        var nearChao = null;
        if (chaoList && state.petCooldown <= 0 && !state.idleMode) {
          for (var ci = 0; ci < chaoList.length; ci++) {
            var cd = Math.hypot(chaoList[ci].x - actor.position.x, chaoList[ci].z - actor.position.z);
            if (cd < 1.85) { nearChao = chaoList[ci]; break; }
          }
        }

        if (state.petGestureTimer > 0) {
          state.petGestureTimer = Math.max(0, state.petGestureTimer - dt);
          state.moving = false;
        } else if (nearChao) {
          state.petCooldown = 22.0;
          state.petGestureTimer = 1.2;
          actor.rotation.y = Math.atan2(nearChao.x - actor.position.x, nearChao.z - actor.position.z);
          if (onPet) onPet(nearChao.id, helperDef, actor.position.x, actor.position.z);
        } else if (state.idleMode && state.idleTimer > 0) {
          state.idleTimer -= dt;
          state.moving = false;
          if (state.idleTimer <= 0) {
            state.idleMode = null;
            // Pick a fresh roaming point far from current spot
            var ang = Math.random() * Math.PI * 2;
            var rad = 2.0 + Math.random() * 3.8;
            state.wanderX = Math.max(bounds.minX + 0.5, Math.min(bounds.maxX - 0.5, Math.cos(ang) * rad));
            state.wanderZ = Math.max(bounds.minZ + 0.5, Math.min(bounds.maxZ - 0.5, Math.sin(ang) * rad));
          }
        } else {
          var wd = steerToward(state.wanderX, state.wanderZ, 1.95, dt, obstacles, chaoList, null, bounds);
          state.moving = wd > 0.36;
          if (wd <= 0.36) {
            // Perform one of the 3 signature Sonic/Helper idle animations!
            var modes = ['tap_foot', 'jump_idle', 'look_hand'];
            state.idleMode = modes[Math.floor(Math.random() * modes.length)];
            state.idleTimer = 2.8 + Math.random() * 2.2;
          }
        }
      }

      // Push helper outside all buildings/obstacles (gentle push-out only for soft obstacles)
      for (var oi = 0; oi < obstacles.length; oi++) {
        var ob = obstacles[oi];
        var odx = actor.position.x - ob.x;
        var odz = actor.position.z - ob.z;
        var od = Math.hypot(odx, odz);
        var minR = ob.r + 0.52;
        if (od < minR) {
          if (od < 0.001) { odx = 1; odz = 0; od = 1; }
          if (ob.soft) {
            var hSoftPush = Math.min(minR - od, Math.max(0.025, dt * 2.0)) * 0.55;
            actor.position.x += (odx / od) * hSoftPush;
            actor.position.z += (odz / od) * hSoftPush;
          } else {
            actor.position.x = ob.x + (odx / od) * minR;
            actor.position.z = ob.z + (odz / od) * minR;
            if (!state.delivery) {
              state.wanderX = Math.max(bounds.minX + 0.5, Math.min(bounds.maxX - 0.5, ob.x + (odx / od) * (minR + 1.8)));
              state.wanderZ = Math.max(bounds.minZ + 0.5, Math.min(bounds.maxZ - 0.5, ob.z + (odz / od) * (minR + 1.8)));
            }
          }
        }
      }

      // Gentle personal-space separation around bystander Chao during delivery & roaming
      if (chaoList && chaoList.length) {
        var ignoreId = (state.delivery && state.delivery.phase === 'to_chao') ? state.delivery.chaoId : null;
        for (var sci = 0; sci < chaoList.length; sci++) {
          var sc = chaoList[sci];
          if (!sc || (ignoreId && sc.id === ignoreId)) continue;
          var sdx = actor.position.x - sc.x;
          var sdz = actor.position.z - sc.z;
          var sd = Math.hypot(sdx, sdz);
          var minSep = 0.72;
          if (sd < minSep && sd > 0.001) {
            var push = (minSep - sd) * 0.42;
            actor.position.x += (sdx / sd) * push;
            actor.position.z += (sdz / sd) * push;
          }
        }
      }

      // Anti-stuck mechanism: if moving helper barely moves over 0.45s, nudge free & rotate direction!
      if (state.moving) {
        state.stuckTimer += dt;
        if (state.stuckTimer >= 0.45) {
          var hMoved = Math.hypot(actor.position.x - state.stuckX, actor.position.z - state.stuckZ);
          state.stuckX = actor.position.x;
          state.stuckZ = actor.position.z;
          state.stuckTimer = 0;
          if (hMoved < 0.09) {
            var hEscAng = actor.rotation.y + Math.PI * (0.65 + Math.random() * 0.7);
            var hToCx = -actor.position.x;
            var hToCz = -actor.position.z;
            var hToCd = Math.hypot(hToCx, hToCz) || 1;
            actor.position.x += (Math.sin(hEscAng) * 0.36 + (hToCx / hToCd) * 0.28);
            actor.position.z += (Math.cos(hEscAng) * 0.36 + (hToCz / hToCd) * 0.28);
            actor.rotation.y = hEscAng;
            if (!state.delivery) {
              state.wanderX = Math.max(bounds.minX + 0.5, Math.min(bounds.maxX - 0.5, actor.position.x + Math.sin(hEscAng) * 3.0));
              state.wanderZ = Math.max(bounds.minZ + 0.5, Math.min(bounds.maxZ - 0.5, actor.position.z + Math.cos(hEscAng) * 3.0));
            }
          }
        }
      } else {
        state.stuckTimer = 0;
        state.stuckX = actor.position.x;
        state.stuckZ = actor.position.z;
      }

      actor.position.x = Math.max(bounds.minX, Math.min(bounds.maxX, actor.position.x));
      actor.position.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, actor.position.z));

      // ---- Realistic Articulated Limb & Idle Bone Animations (NO T-Pose, Speed-Synced Gait Blending!) ----
      var hInstSpd = Math.hypot(actor.position.x - state.prevX, actor.position.z - state.prevZ) / Math.max(dt, 0.001);
      state.prevX = actor.position.x;
      state.prevZ = actor.position.z;
      state.smoothSpeed += (Math.min(hInstSpd, 4.5) - state.smoothSpeed) * Math.min(1, dt * 10);
      var targetGaitW = state.moving && state.smoothSpeed > 0.06 ? Math.min(1, Math.max(0.22, state.smoothSpeed / 1.55)) : 0;
      state.gaitWeight += (targetGaitW - state.gaitWeight) * Math.min(1, dt * 9);
      state.walkPhase += dt * (state.moving ? (3.4 + state.smoothSpeed * 3.1) : 2.2);

      resetRig();
      var carrying = Boolean(
        state.carriedAnimalId ||
        (state.delivery && (state.delivery.phase === 'to_chao' || state.delivery.phase === 'handoff')) ||
        (state.animalPickup && (state.animalPickup.phase === 'to_chao' || state.animalPickup.phase === 'handoff'))
      );
      var w = state.gaitWeight;
      var swing = Math.sin(state.walkPhase);
      var breath = Math.sin(elapsed * 2.4 + state.phase);
      var bob = 0, roll = 0, pitch = 0;

      // Base idle/walk blended pose (arms hang naturally down at sides with gentle breathing when idle!)
      var armLrx = breath * 0.035 * (1 - w) + swing * 0.62 * w;
      var armRrx = breath * 0.035 * (1 - w) - swing * 0.62 * w;
      var armLrz = (0.04 + breath * 0.025) * (1 - w) + 0.03 * w;
      var armRrz = -(0.04 + breath * 0.025) * (1 - w) - 0.03 * w;
      var fArmLrx = (-0.16 + breath * 0.025) * (1 - w) + (-0.22 - Math.max(0, -swing) * 0.36) * w;
      var fArmRrx = (-0.16 + breath * 0.025) * (1 - w) + (-0.22 - Math.max(0, swing) * 0.36) * w;
      var thighLrx = -swing * 0.72 * w;
      var thighRrx = swing * 0.72 * w;
      var kneeLrx = Math.max(0, swing) * 0.62 * w;
      var kneeRrx = Math.max(0, -swing) * 0.62 * w;
      var footLrx = swing * 0.22 * w;
      var footRrx = -swing * 0.22 * w;
      var spineRx = breath * 0.025 * (1 - w) + 0.09 * w;
      var spineRy = swing * 0.10 * w;

      bob = breath * 0.02 * (1 - w) + Math.abs(swing) * (state.delivery ? 0.11 : 0.09) * w;
      roll = swing * 0.055 * w;
      pitch = (state.delivery ? 0.12 : 0.08) * w;

      if (state.carriedAnimalId) {
        carryMount.position.y = 1.56 + Math.abs(Math.sin(elapsed * 9)) * 0.06;
        carryMount.rotation.y += dt * 1.4;
        armLrx = -2.45;
        armRrx = -2.45;
        armLrz = 0.16;
        armRrz = -0.16;
        fArmLrx = -0.35;
        fArmRrx = -0.35;
      } else if (carrying) {
        armLrx = -1.05 + Math.sin(elapsed * 8) * 0.05;
        armRrx = -1.05 + Math.sin(elapsed * 8) * 0.05;
        armLrz = -0.10;
        armRrz = 0.10;
        fArmLrx = -0.45;
        fArmRrx = -0.45;
      }

      if (state.surprised) {
        var spP = Math.min(1, state.surprised.elapsed / Math.max(0.01, state.surprised.duration));
        var spEnv = Math.sin(spP * Math.PI);
        var spHop = Math.max(0, Math.sin(Math.min(1, spP * 1.8) * Math.PI));
        bob += spHop * 0.36;
        pitch = -0.22 * spEnv;
        armLrx = -2.55 * spEnv;
        armRrx = -2.55 * spEnv;
        armLrz = 0.42 * spEnv;
        armRrz = -0.42 * spEnv;
        fArmLrx = -0.28 * spEnv;
        fArmRrx = -0.28 * spEnv;
        if (exclSprite) {
          exclSprite.visible = true;
          var popSc = 0.62 + 0.28 * Math.sin(Math.min(1, spP * 3.5) * Math.PI);
          exclSprite.scale.set(popSc, popSc, 1);
          exclSprite.position.y = 2.08 + bob * 0.75 + Math.sin(elapsed * 18) * 0.04;
        }
      } else if (exclSprite && exclSprite.visible) {
        exclSprite.visible = false;
      }

      if (w < 0.25 && !carrying) {
        if (state.wave) {
          var wp = state.wave.elapsed / Math.max(0.01, state.wave.duration);
          var wEnv = Math.sin(wp * Math.PI);
          if (state.wave.style === 'friendly') {
            // Turn warmly toward camera with upbeat bounce + raised high brisk wave!
            var camYawDiff = 0 - actor.rotation.y;
            while (camYawDiff > Math.PI) camYawDiff -= Math.PI * 2;
            while (camYawDiff < -Math.PI) camYawDiff += Math.PI * 2;
            actor.rotation.y += camYawDiff * Math.min(1, dt * 10);
            var brisk = Math.sin(state.wave.elapsed * 16);
            bob = Math.abs(Math.sin(state.wave.elapsed * 9.5)) * 0.14 * wEnv;
            roll = brisk * 0.08 * wEnv;
            pitch = -0.05 * wEnv;
            armRrx = -2.55 * wEnv;
            armRrz = (-0.38 + brisk * 0.34) * wEnv;
            fArmRrx = -0.45 * wEnv;
            armLrx = 0.06 * wEnv;
            armLrz = 0.18 * wEnv;
            setActorBone(rig.head, -0.08 * wEnv, brisk * 0.08 * wEnv, 0.12 * wEnv, false);
          } else {
            // Dismissive villain wave: angle slightly away, unimpressed head shake, low shoo/flick hand
            var awayYaw = 0.62;
            var aDiff = awayYaw - actor.rotation.y;
            while (aDiff > Math.PI) aDiff -= Math.PI * 2;
            while (aDiff < -Math.PI) aDiff += Math.PI * 2;
            actor.rotation.y += aDiff * Math.min(1, dt * 7);
            var flick = Math.sin(state.wave.elapsed * 8.5);
            bob = -0.02 * wEnv;
            roll = -0.04 * wEnv;
            pitch = 0.04 * wEnv;
            armRrx = -1.12 * wEnv;
            armRrz = (-0.18 + flick * 0.22) * wEnv;
            fArmRrx = (-0.52 + flick * 0.28) * wEnv;
            armLrx = 0.05 * wEnv;
            armLrz = 0.1 * wEnv;
            setActorBone(rig.head, 0.05 * wEnv, Math.sin(state.wave.elapsed * 10) * 0.28 * wEnv, -0.08 * wEnv, false);
          }
        } else if (state.petGestureTimer > 0) {
          bob = Math.abs(Math.sin(elapsed * 10)) * 0.08;
          pitch = 0.14;
          armRrx = -1.15 + Math.sin(elapsed * 14) * 0.25;
          fArmRrx = -0.35 + Math.sin(elapsed * 14) * 0.18;
          setActorBone(rig.head, 0.14, 0, 0, false);
        } else if (state.idleMode === 'tap_foot') {
          var tap = Math.abs(Math.sin(elapsed * 12.5));
          footRrx = -tap * 0.42;
          kneeRrx = -tap * 0.16;
          armLrx = -0.45; armLrz = -0.12;
          armRrx = -0.45; armRrz = 0.12;
          fArmLrx = -0.68; fArmRrx = -0.68;
          setActorBone(rig.head, 0.06, Math.sin(elapsed * 1.4) * 0.22, 0.08, false);
          bob = Math.sin(elapsed * 3.0) * 0.015;
        } else if (state.idleMode === 'jump_idle') {
          var jmp = Math.abs(Math.sin(elapsed * 6.5));
          bob = jmp * 0.52;
          armLrx = -jmp * 1.85; armLrz = jmp * 0.28;
          armRrx = -jmp * 1.85; armRrz = -jmp * 0.28;
          thighLrx = -jmp * 0.35;
          thighRrx = -jmp * 0.35;
          kneeLrx = jmp * 0.55;
          kneeRrx = jmp * 0.55;
        } else if (state.idleMode === 'look_hand') {
          var scan = Math.sin(elapsed * 2.2);
          armRrx = -2.10; armRrz = -0.16;
          fArmRrx = -0.92;
          armLrx = breath * 0.04; armLrz = 0.06;
          setActorBone(rig.head, -0.08, scan * 0.50, 0.04, false);
          spineRy = scan * 0.18;
          bob = Math.sin(elapsed * 2.4) * 0.018;
        }
      }

      setActorBone(rig.upperArmL, armLrx, 0, armLrz, true);
      setActorBone(rig.upperArmR, armRrx, 0, armRrz, true);
      setActorBone(rig.foreArmL, fArmLrx, 0, 0, false);
      setActorBone(rig.foreArmR, fArmRrx, 0, 0, false);
      setActorBone(rig.thighL, thighLrx, 0, 0, false);
      setActorBone(rig.thighR, thighRrx, 0, 0, false);
      setActorBone(rig.kneeL, kneeLrx, 0, 0, false);
      setActorBone(rig.kneeR, kneeRrx, 0, 0, false);
      setActorBone(rig.footL, footLrx, 0, 0, false);
      setActorBone(rig.footR, footRrx, 0, 0, false);
      setActorBone(rig.spine, spineRx, spineRy, 0, false);

      // Secondary wag for tails/ears/wings
      for (var tb = 0; tb < rig.tails.length; tb++) {
        setActorBone(rig.tails[tb], 0, Math.sin(elapsed * (3.0 + w * 5.0) - tb * 0.6) * (0.08 + w * 0.08), 0, false);
      }

      pivot.position.y = bob;
      pivot.rotation.z = roll;
      pivot.rotation.x = pitch;
      auraRing.material.opacity = (state.petGestureTimer > 0 || state.delivery) ? 0.85 : 0.35 + Math.sin(elapsed * 3) * 0.1;
    }

    return {
      id: helperDef.id,
      helperDef: helperDef,
      group: actor,
      state: state,
      isDeliveryBusy: isDeliveryBusy,
      queueDelivery: queueDeliveryFromBin,
      queueDeliveryFromBin: queueDeliveryFromBin,
      cancelDeliveryForChao: cancelDeliveryForChao,
      triggerWave: triggerWave,
      triggerSurprised: triggerSurprised,
      getSurprisedState: getSurprisedState,
      setCarriedAnimal: setCarriedAnimal,
      clearCarriedAnimal: clearCarriedAnimal,
      getCarryMount: function () { return carryMount; },
      triggerPopAnim: triggerPopAnim,
      queueAnimalPickup: queueAnimalPickup,
      clearPopState: clearPopState,
      getPopAnimState: getPopAnimState,
      getWaveState: getWaveState,
      dispose: dispose,
      update: update,
    };
  }

  function playChaoIdleAnim(actor, animId) {
    if (!actor || typeof actor.playIdleAnim !== 'function') return false;
    return actor.playIdleAnim(animId);
  }

  function cancelChaoIdleAnim(actor) {
    if (!actor) return false;
    var cancelled = false;
    if (typeof actor.cancelIdleAnim === 'function') cancelled = actor.cancelIdleAnim() || cancelled;
    if (typeof actor.cancelClassReaction === 'function') actor.cancelClassReaction();
    return cancelled;
  }

  var api = {
    loadChaoTemplate: loadChaoTemplate,
    createChaoActor: createChaoActor,
    renderChaoSnapshotDataUrl: renderChaoSnapshotDataUrl,
    getSnapshotKey: getSnapshotKey,
    disposeSnapshotRenderer: disposeSnapshotRenderer,
    getFaceTexture: getFaceTexture,
    drawFaceCanvas: drawFaceCanvas,
    resolveFaceSpec: resolveFaceSpec,
    getEmotionPropTexture: getEmotionPropTexture,
    playChaoIdleAnim: playChaoIdleAnim,
    cancelChaoIdleAnim: cancelChaoIdleAnim,
    evaluateIdlePose: function (animId, t) { return Catalog && Catalog.evaluateIdlePose ? Catalog.evaluateIdlePose(animId, t) : null; },
    getChaoFaceTendency: function (eyeId, mouthId, expr) { return Catalog && Catalog.getChaoFaceTendency ? Catalog.getChaoFaceTendency(eyeId, mouthId, expr) : null; },
    selectIdleAction: function (chao, opts) { return Catalog && Catalog.selectIdleAction ? Catalog.selectIdleAction(chao, opts) : null; },
    loadHelperTemplate: loadHelperTemplate,
    createHelperActor: createHelperActor,
    attachSpecGlossPlugin: attachSpecGlossPlugin,
    getTemplateInfo: function () { return templateData; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChaoPlayModelLoader = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* Chao Play — GLB Loader, KHR SpecGloss Plugin (Rouge Fix), Split Limb Pivots, Facial Expressions, Real Bone Animation & Offscreen Snapshots */
(function (root) {
  'use strict';

  var Catalog = root.ChaoPlayCatalog;
  var Attachments = root.ChaoPlayAttachments;

  var templatePromise = null;
  var templateData = null;
  var helperTemplatePromises = Object.create(null);
  var helperTemplateCache = Object.create(null);
  var recolorTexCache = Object.create(null);
  var faceTexCache = Object.create(null);
  var snapshotCache = Object.create(null);

  var HAT_LAYOUT = {
    cardboard_box: { y: 0.62, z: 0.05, ballY: 1.42, coversEyes: true },
    bucket: { y: 0.69, z: 0.02, ballY: 1.50, coversEyes: true },
    golden_bucket: { y: 0.69, z: 0.02, ballY: 1.50, coversEyes: true },
    flower_pot: { y: 0.69, z: 0.02, ballY: 1.72, coversEyes: true },
    traffic_cone: { y: 0.64, z: 0.02, ballY: 1.70, coversEyes: true },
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
          } else if (vy < 0.39 * H && ax > 0.024 * H) {
            bi = vx >= 0 ? 3 : 4;
            w = Math.max(0, Math.min(1, (0.39 * H - vy) / (0.08 * H)));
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
    if (!baseTex || !baseTex.image || !colorDef) return baseTex;
    var key = matName + '__' + colorDef.id;
    if (recolorTexCache[key]) return recolorTexCache[key];
    if (colorDef.id === 'classic') return baseTex;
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
          var v = Math.min(1, lum * 1.15 + 0.18);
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
      return baseTex;
    }
  }

  // ---- Crisp Procedural CanvasTexture Facial Expressions (8 Toddler-Recognizable Emotions) ----
  function getFaceTexture(exprId) {
    var id = exprId || 'medium_smile';
    if (faceTexCache[id]) return faceTexCache[id];

    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 192;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 192);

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

    function drawHappyArcEye(cx, cy, w, dir) {
      ctx.strokeStyle = '#0e1726';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (dir === 'up') ctx.arc(cx, cy + 8, w, Math.PI * 1.15, Math.PI * 1.85);
      else ctx.arc(cx, cy - 8, w, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // Rosy cheeks for cheerful faces
    function drawCheeks(alpha) {
      ctx.fillStyle = 'rgba(255, 118, 158, ' + alpha + ')';
      ctx.beginPath(); ctx.ellipse(42, 118, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(214, 118, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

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
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    faceTexCache[id] = tex;
    return tex;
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
    var limbPivots = {
      armL: null, armR: null,
      footL: null, footR: null,
      wingL: null, wingR: null,
      head: null, tail: null,
      body: null,
    };
    var faceMesh = null;
    var faceMat = null;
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
        faceMat = new THREE.MeshBasicMaterial({
          map: getFaceTexture(chaoData.expression || 'medium_smile'),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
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

    function applyAppearance(data) {
      var colorDef = Catalog.CHAO_COLORS[data.colorId] || Catalog.CHAO_COLORS.classic;
      var alignDef = Catalog.ALIGNMENTS[data.alignment] || Catalog.ALIGNMENTS.neutral;
      tintedMaterials = [];

      bodyMeshes.forEach(function (mesh) {
        var matName = mesh.userData.__matName || '';
        var baseOrig = mesh.userData.__baseMat || mesh.material;
        var cloned = baseOrig.clone();
        if (baseOrig.map) {
          cloned.map = getRecoloredTexture(baseOrig.map, matName, colorDef);
        }
        cloned.roughness = colorDef.isObsidian ? 0.34 : 0.72;
        cloned.metalness = colorDef.isObsidian ? 0.38 : 0.04;
        if (colorDef.isObsidian) {
          cloned.emissive = new THREE.Color(colorDef.accent || '#ff5252');
          cloned.emissiveIntensity = 0.22;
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
        cloned.color = new THREE.Color(0xffffff);
        mesh.material = cloned;
        mesh.userData.kind = 'chao';
        mesh.userData.chaoId = data.id;
        tintedMaterials.push(cloned);
      });

      if (faceMat) {
        faceMat.map = getFaceTexture(data.expression || 'medium_smile');
        faceMat.needsUpdate = true;
      }

      if (data.evolved) {
        auraMesh.material.color.set(alignDef.aura);
        auraMesh.material.opacity = 0.55;
      } else {
        auraMesh.material.opacity = 0.0;
      }

      // 5 Animal attachment slots (head, body, hands, feet, tail)
      while (attachGroup.children.length > 0) attachGroup.remove(attachGroup.children[0]);
      var slotOffsets = {
        head: [0, 0.96, 0.01],
        body: [0, 0.50, -0.14],
        hands: [0, 0.45, 0.04],
        feet: [0, 0.06, 0.06],
        tail: [0, 0.24, -0.22],
      };
      ['head', 'body', 'hands', 'feet', 'tail'].forEach(function (slot) {
        var animId = data.attachments && data.attachments[slot];
        if (!animId) return;
        var part = Attachments.buildAnimalSlotMesh(slot, animId);
        if (part) {
          var off = slotOffsets[slot];
          part.position.set(off[0], off[1], off[2]);
          attachGroup.add(part);
        }
      });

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

      // Emotion ball: HALO ONLY WHEN EVOLVED AND HERO (Kind)!
      while (ballMount.children.length > 0) ballMount.remove(ballMount.children[0]);
      ballMount.add(Attachments.buildEmotionBall(data.alignment || 'neutral', Boolean(data.evolved)));
      ballMount.position.y = hatLayout.ballY;
    }

    applyAppearance(chaoData);

    var state = {
      id: chaoData.id,
      colorId: chaoData.colorId,
      isRainbow: Boolean(Catalog.CHAO_COLORS[chaoData.colorId] && Catalog.CHAO_COLORS[chaoData.colorId].isRainbow),
      phase: Math.random() * Math.PI * 2,
      targetX: chaoData.homePos ? chaoData.homePos.x : 0,
      targetZ: chaoData.homePos ? chaoData.homePos.z : 1,
      wanderTimer: 1.5 + Math.random() * 2.5,
      hopVel: 0,
      hopY: 0,
      squash: 0,
      spinTimer: 0,
      bonkTimer: 0,
      eatTimer: 0,
      selected: false,
      swimming: false,
      climbState: null, // null | 'to_base' | 'climbing' | 'top_pause' | 'gliding'
      climbTimer: 0,
      climbCooldown: 14 + Math.random() * 16,
      hue: Math.random(),
      currentMode: 'idle',
      moving: false,
      stuckTimer: 0,
      stuckX: chaoData.homePos ? chaoData.homePos.x : 0,
      stuckZ: chaoData.homePos ? chaoData.homePos.z : 1,
    };
    actor.position.set(state.targetX, 0, state.targetZ);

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
    function applyLimbPose(mode, t) {
      resetLimbs();
      var s = Math.sin(t);
      var c = Math.cos(t);

      if (mode === 'walk' || mode === 'run' || mode === 'run_in_place') {
        var fast = mode === 'run' || mode === 'run_in_place';
        var amp = fast ? 0.96 : 0.78;
        if (limbPivots.footL) limbPivots.footL.rotation.x = s * amp;
        if (limbPivots.footR) limbPivots.footR.rotation.x = -s * amp;
        if (limbPivots.armL) limbPivots.armL.rotation.x = -s * amp * 1.15;
        if (limbPivots.armR) limbPivots.armR.rotation.x = s * amp * 1.15;
        if (limbPivots.armL) limbPivots.armL.rotation.z = -0.22;
        if (limbPivots.armR) limbPivots.armR.rotation.z = 0.22;
        if (limbPivots.wingL) limbPivots.wingL.rotation.y = Math.sin(t * 2) * 0.32;
        if (limbPivots.wingR) limbPivots.wingR.rotation.y = -Math.sin(t * 2) * 0.32;
        if (limbPivots.tail) limbPivots.tail.rotation.y = s * 0.38;
        if (limbPivots.head) limbPivots.head.rotation.z = s * 0.08;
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

    // FIX: Prevent infinite click flying off the map!
    function triggerHop(power) {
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
      if (state.climbState) return;
      state.bonkTimer = 0.45;
      if (state.hopY <= 0.08) state.hopVel = 2.6;
      state.squash = -0.22;
    }

    function triggerCelebrate() {
      if (!state.climbState && state.hopY <= 0.08) state.hopVel = 4.0;
      state.spinTimer = 0.7;
      state.squash = 0.24;
    }

    function triggerUseItem(kind) {
      if (kind === 'fruit') {
        if (!state.climbState && state.hopY <= 0.08) state.hopVel = 2.8;
        state.squash = 0.26;
        state.bonkTimer = 0;
        state.eatTimer = 1.05;
      } else {
        if (!state.climbState && state.hopY <= 0.08) state.hopVel = 3.8;
        state.spinTimer = 0.65;
        state.squash = 0.24;
      }
    }

    function update(dt, elapsed, isSelected, onSplash, env) {
      state.selected = isSelected;
      var obstacles = (env && env.obstacles) || [];
      var rock = env && env.rock; // { x, z, baseR, topY, glideLandX, glideLandZ }
      var bounds = (env && env.bounds) || { minX: -5.8, maxX: 5.8, minZ: -3.5, maxZ: 4.1 };

      // Climbable rock autonomous adventure!
      if (rock && !state.climbState) {
        state.climbCooldown -= dt;
        if (state.climbCooldown <= 0 && state.hopY <= 0.05 && Math.random() < 0.35) {
          state.climbState = 'to_base';
          state.climbCooldown = 22 + Math.random() * 18;
        }
      }

      var moving = false;
      var activeMode = 'breathing';
      var rockY = 0;

      if (state.climbState && rock) {
        if (state.climbState === 'to_base') {
          var bx = rock.x - rock.baseR * 0.85;
          var bz = rock.z + rock.baseR * 0.75;
          var rdx = bx - actor.position.x;
          var rdz = bz - actor.position.z;
          var rdist = Math.hypot(rdx, rdz);
          if (rdist > 0.35) {
            actor.position.x += (rdx / rdist) * 1.45 * dt;
            actor.position.z += (rdz / rdist) * 1.45 * dt;
            actor.rotation.y = Math.atan2(rdx, rdz);
            moving = true;
            activeMode = 'walk';
          } else {
            state.climbState = 'climbing';
            state.climbTimer = 0;
          }
        } else if (state.climbState === 'climbing') {
          state.climbTimer += dt * 0.55;
          var p = Math.min(1, state.climbTimer);
          var sx = rock.x - rock.baseR * 0.85;
          var sz = rock.z + rock.baseR * 0.75;
          actor.position.x = sx + (rock.x - sx) * p;
          actor.position.z = sz + (rock.z - sz) * p;
          rockY = p * rock.topY;
          actor.rotation.y = Math.atan2(rock.x - sx, rock.z - sz);
          moving = true;
          activeMode = 'climb';
          if (p >= 1) {
            state.climbState = 'top_pause';
            state.climbTimer = 1.25;
          }
        } else if (state.climbState === 'top_pause') {
          state.climbTimer -= dt;
          rockY = rock.topY;
          actor.position.x = rock.x;
          actor.position.z = rock.z;
          actor.rotation.y = Math.atan2(rock.glideLandX - rock.x, rock.glideLandZ - rock.z);
          activeMode = 'big_cheer';
          if (state.climbTimer <= 0) {
            state.climbState = 'gliding';
            state.climbTimer = 0;
          }
        } else if (state.climbState === 'gliding') {
          state.climbTimer += dt * 0.42;
          var gp = Math.min(1, state.climbTimer);
          actor.position.x = rock.x + (rock.glideLandX - rock.x) * gp;
          actor.position.z = rock.z + (rock.glideLandZ - rock.z) * gp;
          // Graceful soaring arc jumping off the cliff!
          rockY = rock.topY * (1 - gp) + Math.sin(gp * Math.PI) * 1.1;
          actor.rotation.y = Math.atan2(rock.glideLandX - rock.x, rock.glideLandZ - rock.z);
          moving = true;
          activeMode = 'fly';
          if (gp >= 1) {
            state.climbState = null;
            state.targetX = rock.glideLandX;
            state.targetZ = rock.glideLandZ;
            state.wanderTimer = 2.8;
            state.squash = -0.2;
            rockY = 0;
          }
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

        var dx = state.targetX - actor.position.x;
        var dz = state.targetZ - actor.position.z;
        var dist = Math.hypot(dx, dz);
        moving = dist > 0.18;
        if (moving) {
          var spd = state.swimming ? 1.05 : 1.38;
          actor.position.x += (dx / dist) * spd * dt;
          actor.position.z += (dz / dist) * spd * dt;
          var desiredYaw = Math.atan2(dx, dz);
          var diff = desiredYaw - actor.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          actor.rotation.y += diff * Math.min(1, dt * 6);
        }

        // Push outside solid building obstacles
        for (var oi = 0; oi < obstacles.length; oi++) {
          var ob = obstacles[oi];
          var odx = actor.position.x - ob.x;
          var odz = actor.position.z - ob.z;
          var od = Math.hypot(odx, odz);
          var minR = ob.r + 0.45;
          if (od < minR) {
            if (od < 0.001) { odx = 1; odz = 0; od = 1; }
            actor.position.x = ob.x + (odx / od) * minR;
            actor.position.z = ob.z + (odz / od) * minR;
            // Steer target away so Chao doesn't press against buildings forever
            state.targetX = ob.x + (odx / od) * (minR + 1.1);
            state.targetZ = ob.z + (odz / od) * (minR + 1.1);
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

      var tRate = activeMode === 'swim' ? 6.5 : activeMode === 'fly' ? 8.5 : activeMode === 'climb' ? 7.5 : moving ? 7.2 : 2.6;
      var t = elapsed * tRate + state.phase;
      var bob = activeMode === 'swim'
        ? Math.sin(t * 0.8) * 0.045
        : activeMode === 'fly'
          ? Math.sin(t * 0.9) * 0.08
          : moving
            ? Math.abs(Math.sin(t)) * 0.075
            : Math.sin(t) * 0.025;
      var waddle = activeMode === 'swim'
        ? Math.sin(t * 0.65) * 0.08
        : moving
          ? Math.sin(t) * 0.09
          : Math.sin(t * 0.6) * 0.022;
      var waterDrop = (!state.climbState && state.swimming) ? -0.22 : 0;

      if (state.spinTimer > 0) {
        state.spinTimer = Math.max(0, state.spinTimer - dt);
        actor.rotation.y += dt * 11;
      }
      if (state.bonkTimer > 0) {
        state.bonkTimer = Math.max(0, state.bonkTimer - dt);
        waddle += Math.sin(elapsed * 42) * 0.25;
      }
      if (state.eatTimer > 0) {
        state.eatTimer = Math.max(0, state.eatTimer - dt);
        bob += Math.abs(Math.sin(elapsed * 18)) * 0.085;
        waddle += Math.sin(elapsed * 14) * 0.07;
      }

      actor.position.y = rockY;
      pivot.position.y = state.hopY + bob + waterDrop;
      pivot.rotation.z = waddle;
      pivot.rotation.x = activeMode === 'swim'
        ? 0.42
        : activeMode === 'fly'
          ? 0.32
          : activeMode === 'climb'
            ? 0.16
            : moving
              ? 0.11
              : (state.eatTimer > 0 ? Math.sin(elapsed * 18) * 0.14 : 0);

      applyLimbPose(activeMode, t);

      var baseScale = chaoData.evolved ? 1.05 : 1.0;
      var sqY = baseScale * (1 + state.squash);
      var sqXZ = baseScale * (1 - state.squash * 0.48);
      pivot.scale.set(sqXZ, sqY, sqXZ);

      var baseBallY = getHatLayout(chaoData.hatId).ballY;
      ballMount.position.y = baseBallY + Math.sin(elapsed * 3.4 + state.phase) * 0.065;
      ballMount.rotation.y += dt * (chaoData.alignment === 'dark' ? 2.8 : 1.3);

      // Keep shadow under Chao on ground when gliding off rock
      shadowDisc.position.y = -rockY + 0.02;
      shadowDisc.scale.setScalar(Math.max(0.45, 1 - rockY * 0.18));

      if (state.isRainbow) {
        state.hue = (state.hue + dt * 0.22) % 1;
        var rc = new THREE.Color().setHSL(state.hue, 0.85, 0.68);
        for (var i = 0; i < tintedMaterials.length; i++) tintedMaterials[i].color.copy(rc);
      }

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
      if (!cocoonMount.userData.align || cocoonMount.userData.align !== alignment) {
        while (cocoonMount.children.length > 0) cocoonMount.remove(cocoonMount.children[0]);
        var cm = Attachments.buildCocoonMesh(alignment || 'neutral');
        cocoonMount.add(cm);
        cocoonMount.userData.align = alignment;
        cocoonMount.userData.cm = cm;
      }
      cocoonMount.visible = true;
      pivot.visible = false;
      var p = Math.max(0, Math.min(1, progress || 0));
      var wobble = Math.sin((elapsed || 0) * (9 + p * 18)) * (0.08 + p * 0.14);
      var pulse = 1.0 + Math.sin((elapsed || 0) * 10) * (0.06 + p * 0.1);
      cocoonMount.rotation.z = wobble;
      cocoonMount.scale.setScalar(pulse * (0.95 + p * 0.2));
      var cmRef = cocoonMount.userData.cm;
      if (cmRef && cmRef.userData) {
        if (cmRef.userData.halo1) cmRef.userData.halo1.rotation.z = (elapsed || 0) * 3.2;
        if (cmRef.userData.halo2) cmRef.userData.halo2.rotation.x = (elapsed || 0) * 2.5;
      }
    }

    function setManualPose(x, y, z, yaw, bob, pitch, roll, dt, elapsed, mode) {
      actor.position.set(x, y || 0, z);
      actor.rotation.y = yaw || 0;
      pivot.position.y = bob || 0;
      pivot.rotation.x = pitch || 0;
      pivot.rotation.z = roll || 0;
      var actMode = mode || 'breathing';
      var rate = actMode === 'run' || actMode === 'run_in_place' ? 11.5
        : actMode === 'swim' || actMode === 'swim_paddle' ? 7.5
          : actMode === 'fly' ? 9.5
            : actMode === 'fight' ? 9.0
              : 4.5;
      applyLimbPose(actMode, (elapsed || 0) * rate + state.phase);
      if (actMode === 'victory_spin') actor.rotation.y = (elapsed || 0) * 4.2;
      if (actMode === 'hop') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 6.5)) * 0.34;
      if (actMode === 'big_cheer') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 7.2)) * 0.22;
      if (actMode === 'stomp' || actMode === 'grumpy_stomp') pivot.position.y = Math.abs(Math.sin((elapsed || 0) * 8.0)) * 0.08;

      var baseBallY = getHatLayout(chaoData.hatId).ballY;
      ballMount.position.y = baseBallY + Math.sin((elapsed || 0) * 4.2 + state.phase) * 0.055;
      ballMount.rotation.y += (dt || 0.016) * (chaoData.alignment === 'dark' ? 3.2 : 1.4);
      if (state.isRainbow) {
        state.hue = (state.hue + (dt || 0.016) * 0.28) % 1;
        var rc = new THREE.Color().setHSL(state.hue, 0.85, 0.68);
        for (var i = 0; i < tintedMaterials.length; i++) tintedMaterials[i].color.copy(rc);
      }
      auraMesh.material.opacity = 0;
    }

    return {
      id: chaoData.id,
      group: actor,
      state: state,
      updateData: function (nextData) {
        chaoData = nextData;
        state.colorId = nextData.colorId;
        state.isRainbow = Boolean(Catalog.CHAO_COLORS[nextData.colorId] && Catalog.CHAO_COLORS[nextData.colorId].isRainbow);
        applyAppearance(nextData);
      },
      triggerHop: triggerHop,
      triggerBonk: triggerBonk,
      triggerCelebrate: triggerCelebrate,
      triggerUseItem: triggerUseItem,
      setCocoon: setCocoon,
      setManualPose: setManualPose,
      update: update,
    };
  }

  // ---- Offscreen WebGL Thumbnail Snapshot Generator (Clinic Switcher Icons!) ----
  function renderChaoSnapshotDataUrl(chaoData) {
    if (!chaoData || !templateData) return '';
    var key = [
      chaoData.id, chaoData.colorId, chaoData.expression, chaoData.hatId || '',
      chaoData.alignment, chaoData.evolved ? 1 : 0,
      chaoData.attachments ? Object.values(chaoData.attachments).join(',') : '',
    ].join('|');
    if (snapshotCache[key]) return snapshotCache[key];

    try {
      var size = 128;
      var renderer = renderChaoSnapshotDataUrl._renderer;
      if (!renderer) {
        var canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
        renderer.setSize(size, size, false);
        renderer.setPixelRatio(1);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderChaoSnapshotDataUrl._renderer = renderer;
      }
      var scene = new THREE.Scene();
      var cam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
      cam.position.set(0.25, 0.96, 2.55);
      cam.lookAt(0, 0.66, 0);
      scene.add(new THREE.HemisphereLight(0xfffdf5, 0x8bc34a, 1.4));
      var keyL = new THREE.DirectionalLight(0xfff5e0, 1.5);
      keyL.position.set(2.5, 4.0, 3.2);
      scene.add(keyL);
      var fillL = new THREE.DirectionalLight(0x90caf9, 0.6);
      fillL.position.set(-2.5, 2.0, -2.0);
      scene.add(fillL);

      var actor = createChaoActor(chaoData);
      actor.setManualPose(0, 0, 0, -0.14, 0, 0, 0, 0.016, 0.4, 'breathing');
      scene.add(actor.group);
      renderer.render(scene, cam);
      var url = renderer.domElement.toDataURL('image/png');
      snapshotCache[key] = url;
      return url;
    } catch {
      return '';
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
          var height = size.y > 0.05 ? size.y : 1.0;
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
    var fDef = (Catalog.FRUITS && Catalog.FRUITS[itemId]) || { color: '#ec407a' };
    var fruitMat = new THREE.MeshStandardMaterial({ color: fDef.color, roughness: 0.35, metalness: 0.05 });
    if (itemId === 'star_fruit') {
      var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), fruitMat);
      star.scale.set(1.1, 0.85, 1.1); g.add(star);
    } else if (itemId === 'heart_fruit') {
      var pear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), fruitMat);
      pear.scale.set(0.95, 1.25, 0.95); g.add(pear);
    } else {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), fruitMat));
    }
    var leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 5),
      new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.7 })
    );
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

    // Map real skeleton bones for realistic walking, foot tap, jump, and hand-to-head idle!
    var rig = {
      hips: null, spine: null, head: null,
      upperArmL: null, upperArmR: null,
      foreArmL: null, foreArmR: null,
      thighL: null, thighR: null,
      kneeL: null, kneeR: null,
      footL: null, footR: null,
      tails: [],
    };
    var boneRest = Object.create(null);

    if (helperDef.id === 'eggman') {
      // Dynamic 5-bone auto-skinning for static T-pose Dr. Eggman GLB so his arms drop out of T-pose and limbs walk!
      var eggRig = autoSkinEggman(modelClone);
      if (eggRig) {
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
      modelClone.traverse(function (node) {
        if (!node.isBone) return;
        var n = node.name || '';
        // Skip duplicate dummy/shadow helper bones (without skipping Shadow himself!)
        if (/^_?dummy|_dummy_|_shadow_|shadow_dummy|footsteps|foot\s*ik/i.test(n)) return;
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
        else if (!rig.upperArmL && /upper\s*arm.*_l|\bl[\s_]*upper\s*arm|\bleft[\s_]*upper\s*arm|l_arm_a|\bleft\s*arm\b|\barm_?l\b|left.*shoulder.*bend|_101$/i.test(n)) rig.upperArmL = node;
        else if (!rig.upperArmR && /upper\s*arm.*_r|\br[\s_]*upper\s*arm|\bright[\s_]*upper\s*arm|r_arm_a|\bright\s*arm\b|\barm_?r\b|right.*shoulder.*bend|_120$/i.test(n)) rig.upperArmR = node;
        else if (!rig.foreArmL && /fore\s*arm.*_l|\bl[\s_]*fore\s*arm|\bleft[\s_]*fore\s*arm|l_arm_b|elbow.*_l|left.*elbow/i.test(n)) rig.foreArmL = node;
        else if (!rig.foreArmR && /fore\s*arm.*_r|\br[\s_]*fore\s*arm|\bright[\s_]*fore\s*arm|r_arm_b|elbow.*_r|right.*elbow/i.test(n)) rig.foreArmR = node;
        else if (!rig.thighL && /thigh.*_l|\bl[\s_]*thigh|\bleft[\s_]*thigh|l_leg_a|\bleft\s*leg\b|upleg.*_l|_26$/i.test(n)) rig.thighL = node;
        else if (!rig.thighR && /thigh.*_r|\br[\s_]*thigh|\bright[\s_]*thigh|r_leg_a|\bright\s*leg\b|upleg.*_r|_36$/i.test(n)) rig.thighR = node;
        else if (!rig.kneeL && /knee.*_l|calf.*_l|\bl[\s_]*calf|l_leg_b|\bleft\s*knee|shin.*_l/i.test(n)) rig.kneeL = node;
        else if (!rig.kneeR && /knee.*_r|calf.*_r|\br[\s_]*calf|r_leg_b|\bright\s*knee|shin.*_r/i.test(n)) rig.kneeR = node;
        else if (!rig.footL && /foot.*_l|\bl[\s_]*foot|l_foot_a|\bleft\s*foot/i.test(n)) rig.footL = node;
        else if (!rig.footR && /foot.*_r|\br[\s_]*foot|r_foot_a|\bright\s*foot/i.test(n)) rig.footR = node;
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
    }

    var mixer = null;
    if (helperDef.id !== 'eggman' && templateInfo.animations && templateInfo.animations.length > 0 && THREE.AnimationMixer) {
      var clip = templateInfo.animations.find(function (c) { return /walk|run|idle/i.test(c.name); }) || templateInfo.animations[0];
      if (clip && clip.tracks && clip.tracks.length > 2) {
        mixer = new THREE.AnimationMixer(modelClone);
        mixer.clipAction(clip).play();
      }
    }

    var state = {
      petCooldown: 22.0, // Much slower petting so Chao stay Balanced for a long time!
      petGestureTimer: 0,
      wanderX: 2.2,
      wanderZ: -1.4,
      wanderTimer: 2.5,
      idleMode: null, // null | 'tap_foot' | 'jump_idle' | 'look_hand'
      idleTimer: 0,
      moving: false,
      phase: Math.random() * Math.PI * 2,
      delivery: null, // { phase: 'to_bin'|'pickup'|'to_chao'|'handoff', chaoId, kind, itemId, pauseTimer, onDelivered }
      stuckTimer: 0,
      stuckX: 2.8,
      stuckZ: -1.6,
    };
    actor.position.set(2.8, 0, -1.6);

    var tmpQ = new THREE.Quaternion();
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

    function isDeliveryBusy() {
      return Boolean(state.delivery);
    }

    // Strict two-stage delivery from Storage Bin -> Chao! Returns false if already busy.
    function queueDeliveryFromBin(chaoId, kind, itemId, onDelivered) {
      if (state.delivery) return false;
      clearDeliveryMount();
      state.delivery = {
        phase: 'to_bin',
        chaoId: chaoId,
        kind: kind,
        itemId: itemId,
        pauseTimer: 0,
        onDelivered: onDelivered,
      };
      state.idleMode = null;
      state.idleTimer = 0;
      state.petGestureTimer = 0;
      return true;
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
          // Steer cleanly around ALL buildings & props (allow close approach to the goal building itself!)
          for (var oi = 0; oi < obstacles.length; oi++) {
            var ob = obstacles[oi];
            var isGoalOb = Boolean(goalObName && ob.name === goalObName);
            var clearR = ob.r + (isGoalOb ? 0.32 : 0.56);
            var od = Math.hypot(px - ob.x, pz - ob.z);
            if (od < clearR) {
              score -= (isGoalOb ? 6.0 : 18.0 + (clearR - od) * 14.0) * w;
            } else if (!isGoalOb && od < clearR + 0.38) {
              score -= (clearR + 0.38 - od) * 3.8 * w;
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
            del.pauseTimer = 0.55;
            actor.rotation.y = Math.atan2(targetChao.x - actor.position.x, targetChao.z - actor.position.z);
          }
        } else if (del.phase === 'handoff') {
          state.moving = false;
          del.pauseTimer -= dt;
          deliveryMount.position.y = 0.9 + Math.sin(elapsed * 12) * 0.09;
          if (del.pauseTimer <= 0) {
            var finished = state.delivery;
            state.delivery = null;
            clearDeliveryMount();
            state.petCooldown = 22.0;
            if (finished.onDelivered && targetChao) {
              finished.onDelivered(finished.chaoId, finished.kind, finished.itemId, targetChao.x, targetChao.z);
            }
          }
        } else {
          state.delivery = null;
          clearDeliveryMount();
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

      // Push helper outside all buildings/obstacles
      for (var oi = 0; oi < obstacles.length; oi++) {
        var ob = obstacles[oi];
        var odx = actor.position.x - ob.x;
        var odz = actor.position.z - ob.z;
        var od = Math.hypot(odx, odz);
        var minR = ob.r + 0.52;
        if (od < minR) {
          if (od < 0.001) { odx = 1; odz = 0; od = 1; }
          actor.position.x = ob.x + (odx / od) * minR;
          actor.position.z = ob.z + (odz / od) * minR;
          if (!state.delivery) {
            state.wanderX = Math.max(bounds.minX + 0.5, Math.min(bounds.maxX - 0.5, ob.x + (odx / od) * (minR + 1.8)));
            state.wanderZ = Math.max(bounds.minZ + 0.5, Math.min(bounds.maxZ - 0.5, ob.z + (odz / od) * (minR + 1.8)));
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

      // ---- Realistic Articulated Limb & Idle Bone Animations ----
      resetRig();
      var carrying = Boolean(state.delivery && (state.delivery.phase === 'to_chao' || state.delivery.phase === 'handoff'));
      var bob = 0, roll = 0, pitch = 0;

      if (state.moving) {
        var wt = elapsed * (state.delivery ? 11.8 : 9.4) + state.phase;
        var swing = Math.sin(wt);
        bob = Math.abs(swing) * (state.delivery ? 0.13 : 0.11);
        roll = swing * 0.065;
        pitch = state.delivery ? 0.14 : 0.1;
        // Opposite-phase realistic walk/run stride (signed to match SonicRig conventions!)
        setBoneOffset(rig.thighL, -swing * 0.82, 0, 0);
        setBoneOffset(rig.thighR, swing * 0.82, 0, 0);
        setBoneOffset(rig.kneeL, Math.max(0, swing) * 0.85, 0, 0);
        setBoneOffset(rig.kneeR, Math.max(0, -swing) * 0.85, 0, 0);
        setBoneOffset(rig.footL, swing * 0.28, 0, 0);
        setBoneOffset(rig.footR, -swing * 0.28, 0, 0);
        if (carrying) {
          setBoneOffset(rig.upperArmL, -1.05, 0.22, -0.15);
          setBoneOffset(rig.upperArmR, -1.05, -0.22, 0.15);
          setBoneOffset(rig.foreArmL, -0.5, 0, 0);
          setBoneOffset(rig.foreArmR, -0.5, 0, 0);
        } else {
          setBoneOffset(rig.upperArmL, swing * 0.72, 0, -0.16);
          setBoneOffset(rig.upperArmR, -swing * 0.72, 0, 0.16);
          setBoneOffset(rig.foreArmL, -Math.max(0, swing) * 0.42 - 0.18, 0, 0);
          setBoneOffset(rig.foreArmR, -Math.max(0, -swing) * 0.42 - 0.18, 0, 0);
        }
        setBoneOffset(rig.spine, 0.1, swing * 0.12, 0);
      } else if (state.petGestureTimer > 0) {
        bob = Math.abs(Math.sin(elapsed * 10)) * 0.1;
        pitch = 0.18;
        setBoneOffset(rig.upperArmR, -0.95 + Math.sin(elapsed * 14) * 0.25, 0, 0.2);
        setBoneOffset(rig.foreArmR, -0.35 + Math.sin(elapsed * 14) * 0.2, 0, 0);
        setBoneOffset(rig.head, 0.14, 0, 0);
      } else if (state.idleMode === 'tap_foot') {
        // Impatient Sonic foot tap + crossed-ish arms!
        var tap = Math.abs(Math.sin(elapsed * 12.5));
        setBoneOffset(rig.footR, -tap * 0.45, 0, 0);
        setBoneOffset(rig.kneeR, -tap * 0.18, 0, 0);
        setBoneOffset(rig.upperArmL, -0.55, 0.45, -0.15);
        setBoneOffset(rig.upperArmR, -0.55, -0.45, 0.15);
        setBoneOffset(rig.head, 0.06, Math.sin(elapsed * 1.4) * 0.22, 0.08);
        bob = Math.sin(elapsed * 3.0) * 0.015;
      } else if (state.idleMode === 'jump_idle') {
        // Happy jumping up and down!
        var jmp = Math.abs(Math.sin(elapsed * 6.5));
        bob = jmp * 0.56;
        setBoneOffset(rig.upperArmL, -jmp * 1.15, 0, -0.55 - jmp * 0.5);
        setBoneOffset(rig.upperArmR, -jmp * 1.15, 0, 0.55 + jmp * 0.5);
        setBoneOffset(rig.thighL, -jmp * 0.35, 0, 0);
        setBoneOffset(rig.thighR, -jmp * 0.35, 0, 0);
        setBoneOffset(rig.kneeL, jmp * 0.55, 0, 0);
        setBoneOffset(rig.kneeR, jmp * 0.55, 0, 0);
      } else if (state.idleMode === 'look_hand') {
        // Hand raised to brow shielding eyes & looking left-right across the garden!
        var scan = Math.sin(elapsed * 2.2);
        setBoneOffset(rig.upperArmR, -1.65, -0.25, 0.38);
        setBoneOffset(rig.foreArmR, -1.25, 0.35, 0);
        setBoneOffset(rig.head, -0.08, scan * 0.52, 0.05);
        setBoneOffset(rig.spine, 0.04, scan * 0.2, 0);
        setBoneOffset(rig.upperArmL, 0.1, 0, -0.35);
        bob = Math.sin(elapsed * 2.4) * 0.02;
      } else {
        bob = Math.sin(elapsed * 2.8 + state.phase) * 0.025;
        setBoneOffset(rig.upperArmL, 0, 0, -0.15);
        setBoneOffset(rig.upperArmR, 0, 0, 0.15);
        if (carrying) {
          setBoneOffset(rig.upperArmL, -1.05, 0.22, -0.15);
          setBoneOffset(rig.upperArmR, -1.05, -0.22, 0.15);
        }
      }

      // Secondary wag for tails/ears/wings
      for (var tb = 0; tb < rig.tails.length; tb++) {
        setBoneOffset(rig.tails[tb], 0, 0, Math.sin(elapsed * (state.moving ? 7.5 : 3.0) - tb * 0.6) * 0.1);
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
      update: update,
    };
  }

  root.ChaoPlayModelLoader = {
    loadChaoTemplate: loadChaoTemplate,
    createChaoActor: createChaoActor,
    renderChaoSnapshotDataUrl: renderChaoSnapshotDataUrl,
    getFaceTexture: getFaceTexture,
    loadHelperTemplate: loadHelperTemplate,
    createHelperActor: createHelperActor,
    attachSpecGlossPlugin: attachSpecGlossPlugin,
    getTemplateInfo: function () { return templateData; },
  };
})(typeof window !== 'undefined' ? window : globalThis);

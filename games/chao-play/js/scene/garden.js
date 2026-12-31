/* Chao Play — Sonic Advance Top-Down 3D Chao Garden (Obstacles, Pond Swim, Climbable Rock, Storage Bin, Separation, Helper Delivery) */
(function (root) {
  'use strict';

  var Catalog = root.ChaoPlayCatalog;
  var Economy = root.ChaoPlayEconomy;
  var Attachments = root.ChaoPlayAttachments;
  var ModelLoader = root.ChaoPlayModelLoader;

  var _cachedGlProbe = null;
  function detectSoftwareGl() {
    if (_cachedGlProbe) return _cachedGlProbe;
    try {
      var probe = document.createElement('canvas');
      var gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) {
        _cachedGlProbe = { noWebgl: true, isSoftwareGl: true };
        return _cachedGlProbe;
      }
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      _cachedGlProbe = {
        noWebgl: false,
        isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
      };
      return _cachedGlProbe;
    } catch {
      _cachedGlProbe = { noWebgl: true, isSoftwareGl: true };
      return _cachedGlProbe;
    }
  }

  function makeMat(color, roughness, metalness, emissive, emissiveIntensity) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness !== undefined ? roughness : 0.85,
      metalness: metalness !== undefined ? metalness : 0.03,
      emissive: emissive !== undefined ? emissive : 0x000000,
      emissiveIntensity: emissiveIntensity || 0,
    });
  }

  function createCheckeredGrassTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#0ed122'; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#05ba18'; ctx.fillRect(0, 0, 64, 64); ctx.fillRect(64, 64, 64, 64);
    ctx.fillStyle = 'rgba(130, 255, 118, 0.22)';
    ctx.fillRect(10, 14, 8, 4); ctx.fillRect(80, 28, 10, 4);
    ctx.fillRect(28, 88, 8, 4); ctx.fillRect(96, 102, 10, 4);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createDirtTexture() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#9e7c0e'; ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#b48f16'; ctx.fillRect(0, 0, 32, 32); ctx.fillRect(32, 32, 32, 32);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4); tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createAwningTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    var ctx = c.getContext('2d');
    for (var i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ff705e' : '#fff5e1';
      ctx.fillRect(i * 16, 0, 16, 64);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildAdvanceTree(scale, tint) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.9, 8), makeMat(0x7c502c, 0.92));
    trunk.position.y = 0.45; trunk.castShadow = true;
    var leafDark = makeMat(tint || 0x0b7f4a, 0.85);
    var leafMid = makeMat(0x13a05d, 0.82);
    var leafHi = makeMat(0x28c174, 0.78);
    var c1 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), leafDark);
    c1.scale.set(1.15, 0.78, 1.05); c1.position.y = 1.15; c1.castShadow = true;
    var c2 = new THREE.Mesh(new THREE.SphereGeometry(0.7, 9, 7), leafMid);
    c2.position.set(-0.55, 1.28, 0.35);
    var c3 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 9, 7), leafMid);
    c3.position.set(0.58, 1.26, -0.25);
    var c4 = new THREE.Mesh(new THREE.SphereGeometry(0.58, 9, 7), leafHi);
    c4.position.set(0.05, 1.56, 0.12);
    g.add(trunk, c1, c2, c3, c4);
    g.scale.setScalar(scale || 1);
    return g;
  }

  function addTapHitbox(parent, kind, radius, height) {
    var hit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = height * 0.5;
    hit.userData = { kind: kind };
    parent.add(hit);
    return hit;
  }

  function buildTieDyeEggTexture(pattern) {
    if (!pattern || !Catalog.sampleTieDyeColor || typeof document === 'undefined') return null;
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(canvas.width, canvas.height);
    var d = img.data;
    for (var y = 0; y < canvas.height; y++) {
      var v = (y + 0.5) / canvas.height;
      var theta = v * Math.PI;
      var sinT = Math.sin(theta);
      var ny = Math.cos(theta);
      for (var x = 0; x < canvas.width; x++) {
        var u = (x + 0.5) / canvas.width;
        var phi = u * Math.PI * 2;
        var nx = sinT * Math.cos(phi);
        var nz = sinT * Math.sin(phi);
        var rgb = Catalog.sampleTieDyeColor(pattern, nx, ny, nz);
        var idx = (y * canvas.width + x) * 4;
        d[idx] = rgb[0];
        d[idx + 1] = rgb[1];
        d[idx + 2] = rgb[2];
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function buildEggMesh(eggData) {
    var colorDef = Catalog.resolveColorData ? Catalog.resolveColorData(eggData) : (Catalog.CHAO_COLORS[eggData.colorId] || Catalog.CHAO_COLORS.classic);
    var g = new THREE.Group();
    g.userData = { kind: 'egg', eggId: eggData.id, colorId: eggData.colorId, eggData: eggData };
    var rbTex = colorDef.isRainbow && colorDef.tieDyePattern ? buildTieDyeEggTexture(colorDef.tieDyePattern) : null;
    var shellMat = new THREE.MeshStandardMaterial({
      color: colorDef.isRainbow ? '#ffffff' : colorDef.primary,
      map: rbTex || null,
      roughness: colorDef.isObsidian ? 0.28 : 0.42,
      metalness: colorDef.isObsidian ? 0.38 : 0.05,
      emissive: colorDef.isObsidian ? new THREE.Color(colorDef.accent || '#ff5252') : new THREE.Color(0x000000),
      emissiveIntensity: colorDef.isObsidian ? 0.25 : 0,
    });
    var shell = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), shellMat);
    shell.scale.set(0.95, 1.24, 0.95);
    shell.position.y = 0.36; shell.castShadow = true;
    shell.userData = g.userData;
    g.add(shell);

    if (!colorDef.isRainbow) {
      var spotMat = makeMat(colorDef.eggSpot || '#ffffff', 0.45);
      [[0.18, 0.42, 0.16], [-0.17, 0.3, 0.17], [0, 0.54, -0.17]].forEach(function (sp) {
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), spotMat);
        dot.position.set(sp[0], sp[1], sp[2]);
        dot.userData = g.userData;
        g.add(dot);
      });
    }

    // Subtle glowing ring under egg once it is READY (>60s) to hatch!
    var readyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.036, 7, 22),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.0 })
    );
    readyRing.rotation.x = Math.PI * 0.5;
    readyRing.position.y = 0.06;
    g.add(readyRing);

    var hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.1, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.45;
    hit.userData = g.userData;
    g.add(hit);

    g.userData.shellMat = shellMat;
    g.userData.readyRing = readyRing;
    g.userData.isRainbow = Boolean(colorDef.isRainbow);
    return g;
  }

  function createGardenScene(canvasMount, callbacks) {
    var probe = detectSoftwareGl();
    if (probe.noWebgl || typeof THREE === 'undefined') {
      throw new Error('WebGL is not available on this device.');
    }
    var isSoftwareGl = probe.isSoftwareGl;

    var renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'default', alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    var isLowEndTablet = (function () {
      try {
        if (Number(navigator && navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 4) return true;
        var gl = renderer.getContext();
        var dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg && /mali-g52|mali-g31|mali-g51|powervr|adreno\s*[345]/i.test(String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''))) return true;
      } catch (_e) {}
      return false;
    })();
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isLowEndTablet ? 1.25 : 1.75));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    canvasMount.innerHTML = '';
    canvasMount.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color('#099a3e');

    var contextLost = false;
    var lastFrameErrorAt = 0;
    function isGlLost() {
      if (contextLost) return true;
      try {
        var gl = renderer.getContext();
        return Boolean(gl && typeof gl.isContextLost === 'function' && gl.isContextLost());
      } catch {
        return true;
      }
    }

    var CAMERA_FOV = 45;
    var DEFAULT_ZOOM = 21.5;
    var CAMERA_PITCH_DEG = 50;
    var CAMERA_PITCH_RAD = THREE.MathUtils.degToRad(CAMERA_PITCH_DEG);
    var MIN_ZOOM = 8;
    var MAX_ZOOM = 26;
    var ZOOM_STEP = 4.5; // 4 clean discrete increments: [8, 12.5, 17, 21.5, 26]
    var targetDistance = DEFAULT_ZOOM;
    var currentDistance = DEFAULT_ZOOM;
    var camTargetX = 0;
    var camTargetZ = -0.6;
    var panOffsetX = 0;
    var panOffsetZ = 0;
    var PAN_BOUNDS = { minX: -5.5, maxX: 5.5, minZ: -4.8, maxZ: 4.8 };
    var lastCamDist = NaN;
    var lastCamPanX = NaN;
    var lastCamPanZ = NaN;
    var lastViewW = -1;
    var lastViewH = -1;
    var camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 100);

    var hemi = new THREE.HemisphereLight(0xf6fff5, 0x3b8c2a, 1.25);
    hemi.position.set(0, 24, 0);
    scene.add(hemi);

    var keyLight = new THREE.DirectionalLight(0xfff8df, 1.28);
    keyLight.position.set(6, 22, 10);
    if (!isSoftwareGl) {
      var shadowRes = isLowEndTablet ? 512 : 1024;
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      keyLight.shadow.camera.left = -16; keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 16; keyLight.shadow.camera.bottom = -16;
      keyLight.shadow.camera.near = 2; keyLight.shadow.camera.far = 48;
      keyLight.shadow.bias = -0.0012; keyLight.shadow.normalBias = 0.04;
    }
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0xb3e5fc, 0.42);
    rimLight.position.set(-10, 12, -10);
    scene.add(rimLight);

    // ---- Sonic Advance Checkered Grass Ground ----
    var groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 56),
      new THREE.MeshStandardMaterial({ map: createCheckeredGrassTexture(), roughness: 0.96, metalness: 0.0 })
    );
    groundMesh.rotation.x = -Math.PI * 0.5;
    groundMesh.receiveShadow = true;
    groundMesh.userData = { kind: 'ground' };
    scene.add(groundMesh);

    var dirtMat = new THREE.MeshStandardMaterial({ map: createDirtTexture(), roughness: 0.98 });
    var dirtMain = new THREE.Mesh(new THREE.CircleGeometry(3.6, 16), dirtMat);
    dirtMain.rotation.x = -Math.PI * 0.5; dirtMain.scale.set(1.25, 0.88, 1); dirtMain.position.set(2.4, 0.012, -6.5);
    scene.add(dirtMain);
    var dirtSub = new THREE.Mesh(new THREE.CircleGeometry(2.1, 14), dirtMat);
    dirtSub.rotation.x = -Math.PI * 0.5; dirtSub.position.set(5.1, 0.018, -5.2);
    scene.add(dirtSub);

    // ---- Blue Swimming Pond (center: -4.3, 3.05) ----
    var pondGroup = new THREE.Group();
    pondGroup.position.set(-4.3, 0, 3.05);
    var pondSand = new THREE.Mesh(new THREE.CircleGeometry(3.35, 24), makeMat(0xa88514, 0.95));
    pondSand.rotation.x = -Math.PI * 0.5; pondSand.scale.set(1.18, 0.92, 1); pondSand.position.y = 0.014;
    var pondWater = new THREE.Mesh(
      new THREE.CircleGeometry(2.95, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e95d6, roughness: 0.2, metalness: 0.08 })
    );
    pondWater.rotation.x = -Math.PI * 0.5; pondWater.scale.set(1.16, 0.88, 1); pondWater.position.y = 0.025;
    pondGroup.add(pondSand, pondWater);
    [[-1.0, -0.5], [1.1, 0.4]].forEach(function (lp, i) {
      var pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12, 1, false, 0.25, Math.PI * 1.85), makeMat(0x52c44d, 0.72));
      pad.position.set(lp[0], 0.05, lp[1]); pad.rotation.y = i * 2.1;
      pondGroup.add(pad);
    });
    addTapHitbox(pondGroup, 'pond', 2.75, 0.35);
    scene.add(pondGroup);

    // Blossoms
    var petalW = makeMat(0xffffff, 0.7), petalY = makeMat(0xffd54f, 0.6), petalP = makeMat(0xf48fb1, 0.68);
    [[-1.4, 1.5], [2.4, 1.4], [-3.2, -0.4], [1.4, -1.5], [-0.4, 3.8]].forEach(function (fl, fi) {
      var fg = new THREE.Group();
      var pm = fi % 3 === 0 ? petalW : fi % 3 === 1 ? petalP : petalY;
      for (var p = 0; p < 5; p++) {
        var pa = (p / 5) * Math.PI * 2;
        var pet = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), pm);
        pet.scale.set(1.1, 0.45, 1.1); pet.position.set(Math.cos(pa) * 0.1, 0.06, Math.sin(pa) * 0.1);
        fg.add(pet);
      }
      var ctr = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), petalY);
      ctr.position.y = 0.075; fg.add(ctr);
      fg.position.set(fl[0], 0, fl[1]);
      scene.add(fg);
    });

    // ---- Solid Obstacle Collision Registry (Buildings + Trees + Storage Bin + Rock; Daycare Building Removed) ----
    var POND_CFG = { x: -4.3, z: 3.05, swimR: 2.35 };
    var NEST_POS = { x: -5.25, z: -1.65 }; // Far left under top-left trees/classroom, north of pond
    var STORAGE_POS = { x: -1.65, z: -2.05 }; // Open meadow with 360-degree walking space
    var ROCK_ENTRY_LEN = Math.hypot(1.0, 0.25);
    var ROCK_ENTRY_DIR_X = 1.0 / ROCK_ENTRY_LEN; // Meadow-facing outer wall (dry ground, inside WORLD_BOUNDS)
    var ROCK_ENTRY_DIR_Z = 0.25 / ROCK_ENTRY_LEN;
    var ROCK_CFG = {
      x: -6.85,
      z: 5.1,
      baseR: 1.38, // Exact ground radius of rBase CylinderGeometry(1.08, 1.38, 0.95, 9)
      topY: 1.90,  // Exact summit top of rTop (1.78 + 0.24 / 2)
      topX: -6.79, // Center of rTop ledge (-6.85 + 0.06)
      topZ: 5.04,  // Center of rTop ledge (5.1 - 0.06)
      entryDirX: ROCK_ENTRY_DIR_X,
      entryDirZ: ROCK_ENTRY_DIR_Z,
      glideLandX: -2.1,
      glideLandZ: 2.75,
      surfaceRadiusAtY: function (y) {
        var cy = Math.max(0, Math.min(1.90, y || 0));
        if (cy < 0.95) {
          return 1.38 + (1.08 - 1.38) * (cy / 0.95);
        }
        if (cy < 1.67) {
          // Account for rMid lateral offset (0.05, -0.05) -> ~0.07 radial shift
          return 1.08 + (0.84 - 1.08) * ((cy - 0.95) / 0.72) + 0.07;
        }
        // Account for rTop lateral offset (0.06, -0.06) -> ~0.085 radial shift
        return 0.86 + (0.76 - 0.86) * ((cy - 1.67) / 0.23) + 0.085;
      },
      raycastOuterRadius: null, // Populated once rock meshes exist
    }; // Bottom-left of pond
    var OBSTACLES = [
      { name: 'nest', x: NEST_POS.x, z: NEST_POS.z, r: 0.92 },
      { name: 'board', x: 0.2, z: -6.9, r: 1.15 },
      { name: 'gate', x: 3.55, z: -6.15, r: 1.28 },
      { name: 'shop', x: 4.15, z: 2.25, r: 1.2 },
      { name: 'doctor', x: 2.85, z: 4.85, r: 1.22 },
      { name: 'classroom', x: -5.2, z: -5.1, r: 1.25 },
      { name: 'storage', x: STORAGE_POS.x, z: STORAGE_POS.z, r: 0.82 },
      { name: 'rock', x: ROCK_CFG.x, z: ROCK_CFG.z, r: ROCK_CFG.baseR },
    ];
    var WORLD_BOUNDS = { minX: -7.5, maxX: 6.2, minZ: -6.4, maxZ: 6.3 };

    // Perimeter Trees (top-left framed cleanly around the Classroom Schoolhouse)
    [
      [-7.6, -7.2, 1.18, 0x0b7f4a], [-5.2, -7.9, 1.02, 0x109154],
      [-7.8, -4.6, 1.08, 0x0b7f4a], [-7.6, -2.1, 0x109154],
      [-3.1, -7.2, 0.96, 0x0b7f4a],
      [7.2, -7.2, 1.05, 0x0b7f4a], [7.6, -1.6, 0.95, 0x109154],
      [7.3, 1.8, 1.08, 0x0b7f4a], [6.4, 6.4, 1.0, 0x109154],
      [-0.8, 7.2, 0.95, 0x0b7f4a], [1.2, 7.3, 0.88, 0x109154],
      [-2.2, -8.2, 0.9, 0x109154],
    ].forEach(function (t) {
      var treeScale = typeof t[2] === 'number' && t[2] < 3 ? t[2] : 0.95;
      var treeTint = typeof t[3] === 'number' ? t[3] : t[2];
      var tree = buildAdvanceTree(treeScale, treeTint);
      tree.position.set(t[0], 0, t[1]);
      scene.add(tree);
      OBSTACLES.push({ name: 'tree', x: t[0], z: t[1], r: 0.85 * treeScale });
    });

    // ---- NEW: Sculpted Climbable Rock Cliff (Chao climb up, cheer, leap off & fly!) ----
    var rockGroup = new THREE.Group();
    rockGroup.position.set(ROCK_CFG.x, 0, ROCK_CFG.z);
    var rockBaseMat = makeMat(0x8a8279, 0.94);
    var rockMidMat = makeMat(0xa0988d, 0.92);
    var rockTopGrass = makeMat(0x36c749, 0.85);
    var rBase = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.38, 0.95, 9), rockBaseMat);
    rBase.position.y = 0.47; rBase.castShadow = true; rBase.receiveShadow = true;
    var rMid = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.08, 0.85, 8), rockMidMat);
    rMid.position.set(0.05, 1.25, -0.05); rMid.castShadow = true;
    var rTop = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.24, 9), rockTopGrass);
    rTop.position.set(0.06, 1.78, -0.06); rTop.receiveShadow = true;
    // Stone steps aligned cleanly with the accessible meadow-facing climb entry!
    var stepYaw = Math.atan2(ROCK_CFG.entryDirX, ROCK_CFG.entryDirZ);
    for (var st = 0; st < 4; st++) {
      var stY = 0.22 + st * 0.42;
      var stR = ROCK_CFG.surfaceRadiusAtY(stY) + 0.04;
      var step = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.34), rockMidMat);
      step.position.set(ROCK_CFG.entryDirX * stR, stY, ROCK_CFG.entryDirZ * stR);
      step.rotation.y = stepYaw;
      step.castShadow = true;
      step.receiveShadow = true;
      rockGroup.add(step);
    }
    rockGroup.add(rBase, rMid, rTop);
    var rockMeshes = [rBase, rMid, rTop];
    var rockRaycaster = new THREE.Raycaster();
    var rockRayOrigin = new THREE.Vector3();
    var rockRayDir = new THREE.Vector3();
    ROCK_CFG.raycastOuterRadius = function (dirX, dirZ, yVal) {
      var len = Math.hypot(dirX, dirZ) || 1;
      var nx = dirX / len;
      var nz = dirZ / len;
      var probeR = 3.2;
      var cy = Math.max(0.05, Math.min(ROCK_CFG.topY - 0.04, yVal || 0.05));
      rockRayOrigin.set(ROCK_CFG.x + nx * probeR, cy, ROCK_CFG.z + nz * probeR);
      rockRayDir.set(-nx, 0, -nz);
      rockRaycaster.set(rockRayOrigin, rockRayDir);
      rockRaycaster.near = 0;
      rockRaycaster.far = probeR + 0.2;
      var hits = rockRaycaster.intersectObjects(rockMeshes, false);
      if (hits && hits.length > 0) {
        return Math.max(0, probeR - hits[0].distance);
      }
      return 0;
    };
    addTapHitbox(rockGroup, 'rock', 1.42, 2.0);
    scene.add(rockGroup);

    // ---- 1. Egg Nest ----
    var nestGroup = new THREE.Group();
    nestGroup.position.set(NEST_POS.x, 0, NEST_POS.z);
    var nestRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 8, 18), makeMat(0xd7a86e, 0.92));
    nestRing.rotation.x = Math.PI * 0.5; nestRing.position.y = 0.14;
    var nestFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.16, 16), makeMat(0xfff3c4, 0.95));
    nestFloor.position.y = 0.08;
    nestGroup.add(nestRing, nestFloor);
    var eggContainer = new THREE.Group();
    nestGroup.add(eggContainer);
    addTapHitbox(nestGroup, 'nest', 1.15, 0.95);
    scene.add(nestGroup);

    // ---- 2. Help Wanted Noticeboard (moved 3 tiles up) ----
    var boardGroup = new THREE.Group();
    boardGroup.position.set(0.2, 0, -6.9);
    var postMat = makeMat(0x8d6e63, 0.88);
    var pL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.65, 8), postMat);
    pL.position.set(-0.78, 0.82, 0);
    var pR = pL.clone(); pR.position.x = 0.78;
    var frame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.15, 0.18), makeMat(0x6d4c41, 0.82));
    frame.position.set(0, 1.35, 0);
    var cork = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.88, 0.2), makeMat(0xdca974, 0.94));
    cork.position.set(0, 1.35, 0.02);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.72), makeMat(0xef5350, 0.65));
    roof.position.set(0, 1.98, 0.05);
    boardGroup.add(pL, pR, frame, cork, roof);
    [['#29b6f6', -0.45, 1.48], ['#ff7043', 0.44, 1.48], ['#66bb6a', -0.42, 1.12], ['#ab47bc', 0.45, 1.12]].forEach(function (card) {
      var cm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), makeMat(card[0], 0.55));
      cm.position.set(card[1], card[2], 0.13);
      boardGroup.add(cm);
    });
    var boardBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14),
      makeMat(0xffd54f, 0.25, 0.75, 0xffb300, 0.5)
    );
    boardBeacon.rotation.x = Math.PI * 0.5; boardBeacon.position.set(0, 2.55, 0.12); boardBeacon.visible = false;
    boardGroup.add(boardBeacon);
    addTapHitbox(boardGroup, 'board', 1.5, 2.4);
    scene.add(boardGroup);

    // ---- 3. Competition Gate (moved 3 tiles up) ----
    var gateGroup = new THREE.Group();
    gateGroup.position.set(3.55, 0, -6.15); gateGroup.rotation.y = -0.3;
    var pillarMat = makeMat(0xffffff, 0.55);
    var footMat = makeMat(0xcfd8dc, 0.72);
    var footL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.14, 12), footMat);
    footL.position.set(-0.98, 0.07, 0);
    var footR = footL.clone(); footR.position.x = 0.98;
    var gL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.85, 12), pillarMat);
    gL.position.set(-0.98, 0.925, 0);
    var gR = gL.clone(); gR.position.x = 0.98;
    var arch = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.18, 10, 22, Math.PI), makeMat(0x29b6f6, 0.45));
    arch.position.set(0, 1.85, 0);
    var trophyStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), makeMat(0xffca28, 0.35, 0.55));
    trophyStar.position.set(0, 3.28, 0);
    gateGroup.add(footL, footR, gL, gR, arch, trophyStar);
    addTapHitbox(gateGroup, 'gate', 1.45, 2.7);
    scene.add(gateGroup);

    // ---- 4. Shop Stall (moved 2 tiles down) ----
    var shopGroup = new THREE.Group();
    shopGroup.position.set(4.15, 0, 2.25); shopGroup.rotation.y = -0.4;
    var counter = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.8, 0.92), makeMat(0xdcb47e, 0.82));
    counter.position.y = 0.4;
    var counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.12, 1.02), makeMat(0xfff3e0, 0.72));
    counterTop.position.y = 0.84;
    var spL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.78, 8), postMat);
    spL.position.set(-0.86, 0.89, -0.34);
    var spR = spL.clone(); spR.position.x = 0.86;
    var awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.16, 1.4),
      new THREE.MeshStandardMaterial({ map: createAwningTexture(), roughness: 0.68 })
    );
    awning.position.set(0, 1.78, 0.04); awning.rotation.x = 0.2;
    shopGroup.add(counter, counterTop, spL, spR, awning);
    addTapHitbox(shopGroup, 'shop', 1.45, 2.2);
    scene.add(shopGroup);

    // ---- 5. Doctor Clinic (moved 2 tiles down) ----
    var docGroup = new THREE.Group();
    docGroup.position.set(2.85, 0, 4.85); docGroup.rotation.y = -0.2;
    var clinicBase = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.15, 1.38), makeMat(0xfffdf8, 0.75));
    clinicBase.position.y = 0.57; clinicBase.castShadow = true;
    var clinicRoof = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.28, 1.62), makeMat(0x4fc3f7, 0.58));
    clinicRoof.position.y = 1.24;
    var door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.06), makeMat(0x0288d1, 0.55));
    door.position.set(0, 0.34, 0.7);
    var crossMat = makeMat(0xef5350, 0.4);
    var crossH = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.24), crossMat);
    crossH.position.set(0, 1.48, 0);
    var crossV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.76), crossMat);
    crossV.position.set(0, 1.48, 0);
    docGroup.add(clinicBase, clinicRoof, door, crossH, crossV);
    addTapHitbox(docGroup, 'doctor', 1.45, 2.1);
    scene.add(docGroup);

    // ---- 6. Storage Bin (placed just above the nest; Daycare building removed & moved to dock menu!) ----
    var binGroup = new THREE.Group();
    binGroup.position.set(STORAGE_POS.x, 0, STORAGE_POS.z);
    var binBase = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.68, 0.92), makeMat(0xd99b52, 0.78));
    binBase.position.y = 0.34; binBase.castShadow = true;
    var binTrim = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 0.98), makeMat(0x6d4c41, 0.82));
    binTrim.position.y = 0.66;
    var binLid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.18, 0.96), makeMat(0x29b6f6, 0.48));
    binLid.position.y = 0.78; binLid.castShadow = true;
    var binLatch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.12), makeMat(0xffd54f, 0.3, 0.75));
    binLatch.position.set(0, 0.65, 0.48);
    var binStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), makeMat(0xffe066, 0.3, 0.6, 0xffca28, 0.35));
    binStar.position.set(0, 1.25, 0);
    binGroup.add(binBase, binTrim, binLid, binLatch, binStar);
    addTapHitbox(binGroup, 'storage', 1.15, 1.55);
    scene.add(binGroup);

    // ---- 7. Cozy Classroom Schoolhouse (tucked into the top-left trees!) ----
    var schoolGroup = new THREE.Group();
    schoolGroup.position.set(-5.2, 0, -5.1); schoolGroup.rotation.y = 0.34;
    var schoolWall = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.22, 1.48), makeMat(0xfff5db, 0.78));
    schoolWall.position.y = 0.61; schoolWall.castShadow = true; schoolWall.receiveShadow = true;
    var schoolRoofGeo = new THREE.ConeGeometry(1.58, 0.92, 4);
    var schoolRoof = new THREE.Mesh(schoolRoofGeo, makeMat(0xe56b55, 0.62));
    schoolRoof.rotation.y = Math.PI * 0.25; schoolRoof.scale.set(1.06, 1.0, 0.82);
    schoolRoof.position.y = 1.66; schoolRoof.castShadow = true;
    var cupola = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), makeMat(0xfff8e1, 0.74));
    cupola.position.y = 2.02;
    var cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 4), makeMat(0x3949ab, 0.56));
    cupolaCap.rotation.y = Math.PI * 0.25; cupolaCap.position.y = 2.36;
    var bell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), makeMat(0xffd54f, 0.28, 0.72));
    bell.position.set(0, 2.02, 0.22);
    var schoolDoor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.06), makeMat(0x5c6bc0, 0.58));
    schoolDoor.position.set(0, 0.36, 0.75);
    var schoolWinMat = makeMat(0x81d4fa, 0.32, 0.15, 0x4fc3f7, 0.18);
    var winL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.06), schoolWinMat);
    winL.position.set(-0.62, 0.68, 0.75);
    var winR = winL.clone(); winR.position.x = 0.62;
    var chalkSign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.08), makeMat(0x2e5b4f, 0.9));
    chalkSign.position.set(0, 0.9, 0.76);
    var chalkRim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.05), makeMat(0x8d6e63, 0.8));
    chalkRim.position.set(0, 0.9, 0.74);
    schoolGroup.add(schoolWall, schoolRoof, cupola, cupolaCap, bell, schoolDoor, winL, winR, chalkRim, chalkSign);
    addTapHitbox(schoolGroup, 'classroom', 1.48, 2.5);
    scene.add(schoolGroup);

    // ---- Particles & Ripples ----
    var particles = [];
    var ripples = [];
    var particleGeo = new THREE.SphereGeometry(0.095, 6, 5);
    var crumbGeo = new THREE.BoxGeometry(0.055, 0.046, 0.055);
    var rippleGeo = new THREE.RingGeometry(0.18, 0.28, 16);

    function spawnBurst(x, y, z, colorHex, count) {
      var n = Math.min(20, count || 10);
      for (var i = 0; i < n; i++) {
        var mat = new THREE.MeshBasicMaterial({ color: colorHex || '#fff176', transparent: true, opacity: 1 });
        var m = new THREE.Mesh(particleGeo, mat);
        var ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        var spd = 1.1 + Math.random() * 2.1;
        m.position.set(x, y, z);
        scene.add(m);
        particles.push({
          mesh: m, vx: Math.cos(ang) * spd, vy: 2.2 + Math.random() * 2.5, vz: Math.sin(ang) * spd,
          life: 0.65 + Math.random() * 0.28, maxLife: 0.92,
        });
      }
    }

    function spawnCrumbs(x, y, z, colorHex) {
      var n = 4;
      for (var i = 0; i < n; i++) {
        var mat = new THREE.MeshBasicMaterial({ color: colorHex || '#f7c96e', transparent: true, opacity: 1 });
        var m = new THREE.Mesh(crumbGeo, mat);
        var ang = Math.random() * Math.PI * 2;
        var spd = 0.35 + Math.random() * 0.65;
        m.position.set(x + (Math.random() - 0.5) * 0.14, y, z + (Math.random() - 0.5) * 0.14);
        m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        scene.add(m);
        particles.push({
          mesh: m, vx: Math.cos(ang) * spd, vy: 0.55 + Math.random() * 0.95, vz: Math.sin(ang) * spd,
          life: 0.42 + Math.random() * 0.24, maxLife: 0.66,
        });
      }
    }

    function spawnRipple(x, z) {
      var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
      var r = new THREE.Mesh(rippleGeo, mat);
      r.rotation.x = -Math.PI * 0.5; r.position.set(x, 0.04, z);
      scene.add(r);
      ripples.push({ mesh: r, life: 0.85, maxLife: 0.85 });
    }

    function spawnPondRipples(x, z) {
      var cx = typeof x === 'number' ? x : POND_CFG.x;
      var cz = typeof z === 'number' ? z : POND_CFG.z;
      for (var ri = 0; ri < 3; ri++) {
        (function (delay, ox, oz) {
          var mat = new THREE.MeshBasicMaterial({ color: ri === 0 ? 0xffffff : 0xb3e5fc, transparent: true, opacity: ri === 0 ? 0.85 : 0.65, side: THREE.DoubleSide, depthWrite: false });
          var mesh = new THREE.Mesh(rippleGeo, mat);
          mesh.rotation.x = -Math.PI * 0.5;
          mesh.position.set(ox, 0.045 + delay * 0.004, oz);
          mesh.visible = delay === 0;
          scene.add(mesh);
          ripples.push({ mesh: mesh, delay: delay, life: 1.05, maxLife: 1.05 });
        })(ri * 0.18, cx + (ri - 1) * 0.12, cz + (ri % 2 === 0 ? -0.06 : 0.08));
      }
      if (callbacks && callbacks.onSplash) callbacks.onSplash();
    }

    function spawnRockDust() {
      var cols = ['#d7ccc8', '#fff8e1', '#bcaaa4', '#ffe082'];
      for (var i = 0; i < 10; i++) {
        var col = cols[i % cols.length];
        var mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 });
        var m = new THREE.Mesh(i % 2 === 0 ? particleGeo : crumbGeo, mat);
        var ang = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
        var spd = 0.7 + Math.random() * 1.1;
        m.position.set(ROCK_CFG.x + Math.cos(ang) * 0.65, 1.45 + Math.random() * 0.45, ROCK_CFG.z + Math.sin(ang) * 0.65);
        scene.add(m);
        particles.push({
          mesh: m,
          vx: Math.cos(ang) * spd,
          vy: 1.1 + Math.random() * 1.4,
          vz: Math.sin(ang) * spd,
          life: 0.58 + Math.random() * 0.25,
          maxLife: 0.83,
        });
      }
    }

    function spawnSparkleBurst(x, y, z) {
      var sx = typeof x === 'number' ? x : 0;
      var sy = typeof y === 'number' ? y : 0.65;
      var sz = typeof z === 'number' ? z : 0;
      var cols = ['#fff59d', '#ffffff', '#4fc3f7', '#ffd54f'];
      // Bright multi-color rising twinkle particles (lighter gravity, crisp fade)
      for (var i = 0; i < 16; i++) {
        var col = cols[i % cols.length];
        var mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
        var m = new THREE.Mesh(i % 3 === 0 ? crumbGeo : particleGeo, mat);
        var ang = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
        var spd = 0.65 + Math.random() * 1.15;
        m.position.set(sx + Math.cos(ang) * 0.16, sy, sz + Math.sin(ang) * 0.16);
        m.scale.setScalar(i % 2 === 0 ? 1.25 : 0.9);
        scene.add(m);
        particles.push({
          mesh: m,
          vx: Math.cos(ang) * spd,
          vy: 1.85 + Math.random() * 1.75,
          vz: Math.sin(ang) * spd,
          gravity: 1.8,
          life: 0.72 + Math.random() * 0.28,
          maxLife: 1.0,
        });
      }
      // Expanding bright glow ring / pop flash
      for (var ri = 0; ri < 2; ri++) {
        var rMat = new THREE.MeshBasicMaterial({
          color: ri === 0 ? '#ffffff' : '#ffd54f',
          transparent: true,
          opacity: ri === 0 ? 0.95 : 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        var rm = new THREE.Mesh(rippleGeo, rMat);
        rm.rotation.x = -Math.PI * 0.5;
        rm.position.set(sx, Math.max(0.06, sy * 0.2 + ri * 0.03), sz);
        scene.add(rm);
        ripples.push({
          mesh: rm,
          delay: ri * 0.08,
          life: 0.55 + ri * 0.12,
          maxLife: 0.55 + ri * 0.12,
          maxScale: 2.3 + ri * 1.1,
          baseOpacity: ri === 0 ? 0.95 : 0.82,
        });
      }
    }

    function clampToWalkable(x, z, bodyR) {
      var r = bodyR || 0.45;
      var cx = Math.max(WORLD_BOUNDS.minX + r, Math.min(WORLD_BOUNDS.maxX - r, x));
      var cz = Math.max(WORLD_BOUNDS.minZ + r, Math.min(WORLD_BOUNDS.maxZ - r, z));
      for (var pass = 0; pass < 2; pass++) {
        for (var oi = 0; oi < OBSTACLES.length; oi++) {
          var ob = OBSTACLES[oi];
          var odx = cx - ob.x;
          var odz = cz - ob.z;
          var od = Math.hypot(odx, odz);
          var minR = ob.soft ? (ob.r * 0.65 + r) : (ob.r + r + 0.15);
          if (od < minR) {
            if (od < 0.001) { odx = 1; odz = 0; od = 1; }
            cx = ob.x + (odx / od) * minR;
            cz = ob.z + (odz / od) * minR;
          }
        }
        // Keep dry landings out of the pond center
        var pdx = cx - POND_CFG.x;
        var pdz = cz - POND_CFG.z;
        var pd = Math.hypot(pdx, pdz);
        if (pd < POND_CFG.swimR + 0.25) {
          if (pd < 0.001) { pdx = 1; pdz = 0; pd = 1; }
          cx = POND_CFG.x + (pdx / pd) * (POND_CFG.swimR + 0.35);
          cz = POND_CFG.z + (pdz / pd) * (POND_CFG.swimR + 0.35);
        }
        cx = Math.max(WORLD_BOUNDS.minX + r, Math.min(WORLD_BOUNDS.maxX - r, cx));
        cz = Math.max(WORLD_BOUNDS.minZ + r, Math.min(WORLD_BOUNDS.maxZ - r, cz));
      }
      return { x: cx, z: cz };
    }

    function disposeObjectTree(obj) {
      if (!obj) return;
      if (obj.parent) obj.parent.remove(obj);
      obj.traverse(function (node) {
        if (!node.isMesh && !node.isLine) return;
        if (node.geometry && typeof node.geometry.dispose === 'function') {
          node.geometry.dispose();
        }
        if (node.material) {
          var mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach(function (m) {
            if (m && typeof m.dispose === 'function') m.dispose();
          });
        }
      });
    }

    // ---- Walkable Accessible Fruit Bushes (1.5x berries; regrow up to 2 fruits every 3-5 minutes) ----
    var BUSH_FRUIT_SCALE = 1.5;
    var PALM_ORANGE_SCALE = 2.25;
    var BUSH_CONFIGS = [
      { x: 1.35, z: -3.25, r: 0.65, soft: true, fruitId: 'garden_fruit', fruitScale: BUSH_FRUIT_SCALE },
      { x: 0.85, z: 1.55, r: 0.65, soft: true, fruitId: 'berry', fruitScale: BUSH_FRUIT_SCALE },
    ];
    var PALM_TREE_CFG = { x: -2.5, z: -5.15, r: 0.56, soft: true, fruitId: 'orange', fruitScale: PALM_ORANGE_SCALE };
    var BUSH_REGROW_MIN = 180;
    var BUSH_REGROW_MAX = 300;
    var bushes = [];
    var droppedFruits = [];

    function nextBushTimer() {
      return BUSH_REGROW_MIN + Math.random() * (BUSH_REGROW_MAX - BUSH_REGROW_MIN);
    }

    function lookupFruitDef(fruitId) {
      return (Catalog.FRUITS && Catalog.FRUITS[fruitId]) ||
        (Catalog.BONUS_TREE_FRUITS && Catalog.BONUS_TREE_FRUITS[fruitId]) ||
        { color: '#ec407a' };
    }

    // Shared high-contrast floating "!" sprite for active/ready discovery spots (reused across all spots)
    var discoverySignTex = null;
    function drawDiscoveryExclamation(g2) {
      if (!g2) return;
      g2.clearRect(0, 0, 128, 128);
      // Bold yellow "!" ONLY with crisp dark outline for contrast (NO circle, NO badge, NO background)
      g2.lineJoin = 'round';
      g2.lineCap = 'round';
      g2.fillStyle = '#ffeb3b';
      g2.strokeStyle = '#3e2723';
      g2.lineWidth = 14;
      // Tapered exclamation bar
      g2.beginPath();
      g2.moveTo(46, 16);
      g2.lineTo(82, 16);
      g2.lineTo(74, 80);
      g2.lineTo(54, 80);
      g2.closePath();
      g2.stroke();
      g2.fill();
      // Exclamation dot (rounded square/pill path — zero background badge)
      g2.beginPath();
      g2.moveTo(52, 94);
      g2.lineTo(76, 94);
      g2.quadraticCurveTo(80, 94, 80, 98);
      g2.lineTo(80, 112);
      g2.quadraticCurveTo(80, 116, 76, 116);
      g2.lineTo(52, 116);
      g2.quadraticCurveTo(48, 116, 48, 112);
      g2.lineTo(48, 98);
      g2.quadraticCurveTo(48, 94, 52, 94);
      g2.closePath();
      g2.stroke();
      g2.fill();
    }

    var discoverySignMat = null;
    function getDiscoverySignMaterial() {
      if (discoverySignMat) return discoverySignMat;
      if (typeof document !== 'undefined' && THREE.CanvasTexture && THREE.SpriteMaterial) {
        var cvs = document.createElement('canvas');
        cvs.width = 128;
        cvs.height = 128;
        var g2 = cvs.getContext('2d');
        drawDiscoveryExclamation(g2);
        discoverySignTex = new THREE.CanvasTexture(cvs);
        if (THREE.SRGBColorSpace) discoverySignTex.colorSpace = THREE.SRGBColorSpace;
        discoverySignMat = new THREE.SpriteMaterial({ map: discoverySignTex, transparent: true, depthTest: false, depthWrite: false });
        return discoverySignMat;
      }
      return null;
    }

    function createDiscoverySign(baseY) {
      var mat = getDiscoverySignMaterial();
      if (mat && THREE.Sprite) {
        var sp = new THREE.Sprite(mat);
        sp.scale.set(0.92, 0.92, 1);
        sp.position.set(0, baseY, 0);
        sp.renderOrder = 10;
        sp.visible = false;
        sp.userData = { isDiscoverySign: true, baseY: baseY };
        return sp;
      }
      // Minimal headless fallback for non-canvas environments
      var grp = new THREE.Group();
      grp.position.set(0, baseY, 0);
      grp.visible = false;
      grp.userData = { isDiscoverySign: true, baseY: baseY };
      return grp;
    }

    function buildFruitPropMesh(fruitId, scaleMult) {
      var fDef = lookupFruitDef(fruitId);
      var isOrange = fruitId === 'orange';
      // Render top-bush garden_fruit berries bright pink so they pop cleanly against green foliage
      var visualColor = fruitId === 'garden_fruit' ? '#ff5fa2' : (fDef.color || '#ec407a');
      var g = new THREE.Group();
      var body = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 10),
        makeMat(visualColor, isOrange ? 0.44 : 0.36, isOrange ? 0.04 : 0.06)
      );
      body.castShadow = true;
      g.add(body);
      if (isOrange) {
        var stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.022, 0.06, 6),
          makeMat(0x5d4037, 0.88)
        );
        stem.position.set(0, 0.16, 0);
        g.add(stem);
      }
      var leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 4),
        makeMat(0x4caf50, 0.72)
      );
      leaf.scale.set(1.3, 0.45, 0.8);
      leaf.position.set(0.055, 0.175, 0);
      leaf.rotation.z = 0.4;
      g.add(leaf);
      var sc = (typeof scaleMult === 'number' && scaleMult > 0) ? scaleMult : 1.0;
      g.scale.setScalar(sc);
      g.userData.fruitScale = sc;
      return g;
    }

    BUSH_CONFIGS.forEach(function (bc, bIdx) {
      var bg = new THREE.Group();
      bg.position.set(bc.x, 0, bc.z);
      var leafDark = makeMat(0x2e7d32, 0.82);
      var leafBright = makeMat(0x43a047, 0.78);
      var base = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), leafDark);
      base.scale.set(1.18, 0.78, 1.08);
      base.position.y = 0.36;
      base.castShadow = true;
      base.receiveShadow = true;
      var puffL = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 7), leafBright);
      puffL.position.set(-0.32, 0.5, 0.18);
      puffL.castShadow = true;
      var puffR = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 7), leafBright);
      puffR.position.set(0.32, 0.48, -0.14);
      puffR.castShadow = true;
      var puffTop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 7), leafBright);
      puffTop.position.set(0.04, 0.68, 0.05);
      bg.add(base, puffL, puffR, puffTop);

      var slotMeshes = [];
      // Tuned offsets so 1.5x berries sit snugly on the leafy canopy without floating or deep clipping
      var slotOffsets = [[-0.36, 0.66, 0.42], [0.38, 0.68, 0.36]];
      for (var si = 0; si < 2; si++) {
        var fm = buildFruitPropMesh(bc.fruitId, bc.fruitScale);
        fm.position.set(slotOffsets[si][0], slotOffsets[si][1], slotOffsets[si][2]);
        bg.add(fm);
        slotMeshes.push(fm);
      }
      var bushSign = createDiscoverySign(1.65);
      bg.add(bushSign);
      var bushHit = addTapHitbox(bg, 'bush', 0.96, 1.42);
      bushHit.userData = { kind: 'bush', bushIndex: bIdx };
      scene.add(bg);
      OBSTACLES.push({ name: 'bush', x: bc.x, z: bc.z, r: bc.r || 0.65, soft: true });
      var bushRec = {
        index: bIdx,
        kind: 'bush',
        group: bg,
        sign: bushSign,
        signBaseY: 1.65,
        x: bc.x,
        z: bc.z,
        fruitId: bc.fruitId,
        fruitScale: bc.fruitScale,
        dropStartY: 0.92,
        fruits: 1, // Start with 1 ready fruit on boot for instant delight
        maxFruits: 2,
        regrowTimer: nextBushTimer(),
        hasAnimal: false,
        investigating: false,
        discoveryShakeTimer: 0,
        slotMeshes: slotMeshes,
        shakeTimer: 0,
        shakeDuration: 0.38,
      };
      slotMeshes[0].visible = true;
      slotMeshes[1].visible = false;
      bushes.push(bushRec);
    });

    // ---- Interactive Orange Palm Tree by the Schoolhouse (3x oranges; exact same mechanic as bushes!) ----
    function buildOrangePalmTree(cfg, bushIndex) {
      var pg = new THREE.Group();
      pg.position.set(cfg.x, 0, cfg.z);

      var barkA = makeMat(0x8b5a2b, 0.92);
      var barkB = makeMat(0xa06b39, 0.88);
      var rootMat = makeMat(0x6e4722, 0.95);
      var frondDark = makeMat(0x1b8e3e, 0.82);
      var frondMid = makeMat(0x2eb857, 0.74);
      var stemMat = makeMat(0x4e7c24, 0.85);

      // Flared sandy-brown root mound grounded cleanly at y=0
      var rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 0.28, 10), rootMat);
      rootBase.position.y = 0.14;
      rootBase.castShadow = true;
      rootBase.receiveShadow = true;
      pg.add(rootBase);

      // Gently curving segmented palm trunk
      var segCount = 7;
      var crownX = 0;
      var crownY = 0.22;
      var crownZ = 0;
      for (var si = 0; si < segCount; si++) {
        var frac = si / (segCount - 1);
        var rBot = 0.28 - frac * 0.11;
        var rTop = 0.25 - frac * 0.10;
        var segH = 0.44;
        var leanX = Math.sin(frac * Math.PI * 0.55) * 0.14;
        var leanZ = Math.sin(frac * Math.PI * 0.5) * 0.08;
        var seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 9), si % 2 === 0 ? barkA : barkB);
        seg.position.set(crownX, crownY + segH * 0.5, crownZ);
        seg.rotation.z = -leanX * 0.55;
        seg.rotation.x = leanZ * 0.55;
        seg.castShadow = true;
        seg.receiveShadow = true;
        pg.add(seg);
        crownX += leanX * 0.32;
        crownZ += leanZ * 0.22;
        crownY += segH * 0.86;
      }

      // Crown hub & 6 gracefully arching palm fronds
      var crownGroup = new THREE.Group();
      crownGroup.position.set(crownX, crownY, crownZ);
      var hub = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 7), stemMat);
      crownGroup.add(hub);

      var frondCount = 6;
      for (var fi = 0; fi < frondCount; fi++) {
        var fAng = (fi / frondCount) * Math.PI * 2 + 0.28;
        var fPivot = new THREE.Group();
        fPivot.rotation.y = fAng;
        // Inner arched blade
        var b1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.92), fi % 2 === 0 ? frondDark : frondMid);
        b1.position.set(0, 0.18, 0.46);
        b1.rotation.x = -0.34;
        b1.castShadow = true;
        // Mid drooping blade
        var b2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.98), fi % 2 === 0 ? frondMid : frondDark);
        b2.position.set(0, 0.22, 1.24);
        b2.rotation.x = 0.24;
        b2.castShadow = true;
        // Tapered drooping tip
        var b3 = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 4), frondMid);
        b3.rotation.x = Math.PI * 0.5 + 0.58;
        b3.scale.set(1.0, 1.0, 0.26);
        b3.position.set(0, -0.05, 1.88);
        fPivot.add(b1, b2, b3);
        crownGroup.add(fPivot);
      }
      pg.add(crownGroup);

      // 2 plump 2.25x Palm Oranges nestled cleanly beneath the frond canopy
      var slotMeshes = [];
      var orangeSlots = [
        [-0.44, -0.32, 0.34],
        [0.43, -0.29, 0.29],
      ];
      for (var oi = 0; oi < 2; oi++) {
        var om = buildFruitPropMesh(cfg.fruitId, cfg.fruitScale);
        om.position.set(orangeSlots[oi][0], orangeSlots[oi][1], orangeSlots[oi][2]);
        crownGroup.add(om);
        slotMeshes.push(om);
      }

      var palmSign = createDiscoverySign(crownY + 1.45);
      pg.add(palmSign);
      var palmHit = addTapHitbox(pg, 'bush', 1.15, 3.6);
      palmHit.userData = { kind: 'bush', bushIndex: bushIndex };
      scene.add(pg);
      OBSTACLES.push({ name: 'palm_tree', x: cfg.x, z: cfg.z, r: cfg.r || 0.56, soft: true });

      slotMeshes[0].visible = true;
      slotMeshes[1].visible = true;
      return {
        index: bushIndex,
        kind: 'palm_tree',
        group: pg,
        sign: palmSign,
        signBaseY: crownY + 1.45,
        x: cfg.x,
        z: cfg.z,
        fruitId: cfg.fruitId,
        fruitScale: cfg.fruitScale,
        dropStartY: crownY - 0.32,
        fruits: 2, // Start with both 2.25x oranges ready to admire & shake!
        maxFruits: 2,
        regrowTimer: nextBushTimer(),
        hasAnimal: false,
        investigating: false,
        discoveryShakeTimer: 0,
        slotMeshes: slotMeshes,
        shakeTimer: 0,
        shakeDuration: 0.38,
      };
    }

    bushes.push(buildOrangePalmTree(PALM_TREE_CFG, bushes.length));

    function syncBushVisuals(b) {
      for (var i = 0; i < b.slotMeshes.length; i++) {
        b.slotMeshes[i].visible = i < b.fruits;
      }
    }

    function assignDroppedFruitsToChao() {
      for (var i = 0; i < droppedFruits.length; i++) {
        var df = droppedFruits[i];
        if (!df.landed || df.consumed) continue;
        // Release stale claimedBy if the claiming Chao disappeared or entered eating/climbState without consuming
        if (df.claimedBy) {
          var claimActor = chaoActors.get(df.claimedBy);
          if (!claimActor || claimActor.state.eating || claimActor.state.climbState) {
            df.claimedBy = null;
          } else {
            continue;
          }
        }
        var bestActor = null;
        var bestDist = Infinity;
        chaoActors.forEach(function (actor, id) {
          if (pendingEvoIds.has(id) || actor.state.eating || actor.state.seekFruit || actor.state.climbState) return;
          // Prefer idle/non-eating Chao; slightly favor selected Chao
          var d = Math.hypot(actor.group.position.x - df.tx, actor.group.position.z - df.tz);
          if (id === selectedChaoId) d -= 1.2;
          if (d < bestDist) {
            bestDist = d;
            bestActor = actor;
          }
        });
        if (bestActor && bestActor.assignSeekFruit) {
          (function (dropRef, actorRef) {
            var chaoIdRef = null;
            chaoActors.forEach(function (val, key) { if (val === actorRef) chaoIdRef = key; });
            dropRef.claimedBy = chaoIdRef || 'claimed';
            actorRef.assignSeekFruit(dropRef.tx, dropRef.tz, dropRef.fruitId, function () {
              if (dropRef.consumed) return;
              if (actorRef.state.eating) {
                dropRef.claimedBy = null;
                return;
              }
              var crumbCol = getCrumbColor('fruit', dropRef.fruitId);
              var started = Boolean(actorRef.triggerUseItem(
                'fruit',
                null,
                null,
                function (mx, my, mz) { spawnCrumbs(mx, my, mz, crumbCol); },
                function () { spawnBurst(actorRef.group.position.x, 1.05, actorRef.group.position.z, '#ffd54f', 12); },
                {
                  itemId: dropRef.fruitId,
                  sourceMeta: { source: dropRef.sourceKind || 'bush', helperId: null },
                  onConsume: function () {
                    if (callbacks && callbacks.onBonusFruitEaten && chaoIdRef) {
                      callbacks.onBonusFruitEaten(chaoIdRef, dropRef.fruitId, dropRef.sourceKind || 'bush');
                    }
                  },
                }
              ));
              if (started) {
                dropRef.consumed = true;
                disposeObjectTree(dropRef.mesh);
                var rmIdx = droppedFruits.indexOf(dropRef);
                if (rmIdx >= 0) droppedFruits.splice(rmIdx, 1);
              } else {
                dropRef.consumed = false;
                dropRef.claimedBy = null;
              }
            });
          })(df, bestActor);
        }
      }
    }

    function tapBush(bushIndex) {
      var b = bushes[bushIndex];
      if (!b) return false;
      b.shakeTimer = 0.42;
      b.shakeDuration = 0.42;
      var critterStat = b.kind === 'palm_tree' ? 'fly' : 'run';
      var critterSource = b.kind === 'palm_tree' ? 'palm_tree' : 'bush';
      var triggeredCritter = false;
      if (b.hasAnimal && !b.investigating && canSpawnDiscoveryCritter()) {
        triggeredCritter = queueCritterInvestigation(b, critterStat, critterSource);
        if (triggeredCritter) {
          b.hasAnimal = false;
          b.investigating = true;
          b.discoveryShakeTimer = 0;
          if (b.sign) b.sign.visible = false;
        }
      }
      if (b.fruits <= 0) {
        spawnBurst(b.x, 0.72, b.z, b.kind === 'palm_tree' ? '#ffb74d' : '#81c784', 4);
        return triggeredCritter;
      }
      b.fruits -= 1;
      syncBushVisuals(b);
      if (b.fruits < b.maxFruits && b.regrowTimer <= 0) {
        b.regrowTimer = nextBushTimer();
      }
      // Toss fruit in a gentle arc ahead of the active/closest Chao
      var refChao = chaoActors.get(selectedChaoId) || null;
      if (!refChao) {
        chaoActors.forEach(function (a) { if (!refChao) refChao = a; });
      }
      var tx, tz;
      if (b.kind === 'palm_tree') {
        // Bias dropped 2.25x oranges into open south/east walkable arc clear of classroom & north wall
        var palmAng = Math.PI * (0.08 + Math.random() * 0.52);
        var palmRad = 1.25 + Math.random() * 0.95;
        var palmSpot = clampToWalkable(b.x + Math.cos(palmAng) * palmRad, b.z + Math.sin(palmAng) * palmRad, 0.45);
        tx = palmSpot.x;
        tz = palmSpot.z;
      } else if (refChao) {
        var fwdX = Math.sin(refChao.group.rotation.y);
        var fwdZ = Math.cos(refChao.group.rotation.y);
        var spread = (Math.random() - 0.5) * 0.9;
        var spot = clampToWalkable(refChao.group.position.x + fwdX * 1.15 + spread, refChao.group.position.z + fwdZ * 1.15 + spread * 0.6, 0.45);
        tx = spot.x;
        tz = spot.z;
      } else {
        var fallbackSpot = clampToWalkable(b.x + (Math.random() - 0.5) * 1.8, b.z + 1.2, 0.45);
        tx = fallbackSpot.x;
        tz = fallbackSpot.z;
      }
      var fScale = b.fruitScale || BUSH_FRUIT_SCALE;
      var startY = b.dropStartY || 0.92;
      var landY = 0.16 * fScale;
      var fm = buildFruitPropMesh(b.fruitId, fScale);
      fm.position.set(b.x, startY, b.z);
      scene.add(fm);
      droppedFruits.push({
        mesh: fm,
        fruitId: b.fruitId,
        sourceKind: b.kind === 'palm_tree' ? 'palm_tree' : 'bush',
        fruitScale: fScale,
        sx: b.x,
        sy: startY,
        sz: b.z,
        tx: tx,
        tz: tz,
        landY: landY,
        elapsed: 0,
        duration: b.kind === 'palm_tree' ? 0.82 : 0.68,
        landed: false,
        claimedBy: null,
        consumed: false,
      });
      spawnBurst(b.x, startY, b.z, b.kind === 'palm_tree' ? '#ffb74d' : '#a5d6a7', 7);
      if (callbacks && callbacks.onBushShake) callbacks.onBushShake(b.fruitId);
      return true;
    }

    // ---- Floating Balloon Animals, Critter Discovery Spots & Unified FIFO Pickup Queue ----
    var BALLOON_MIN_SPAWN = (Catalog.BALLOON_CONFIG && Catalog.BALLOON_CONFIG.minSpawnSec) || 45;
    var BALLOON_MAX_SPAWN = (Catalog.BALLOON_CONFIG && Catalog.BALLOON_CONFIG.maxSpawnSec) || 90;
    var BALLOON_CROSS_SEC = (Catalog.BALLOON_CONFIG && Catalog.BALLOON_CONFIG.crossingSec) || 30;
    var activeBalloon = null;
    var droppedAnimals = [];
    var pendingAnimalPickups = [];
    var activeAnimalPickup = null;
    var pickupSeq = 1;
    var critterInvestigations = [];
    var DISCOVERY_MIN_SEC = 30;
    var DISCOVERY_MAX_SEC = 60;
    var DISCOVERY_SHAKE_INTERVAL = 3.0;
    var MAX_PENDING_CRITTERS = 3;
    var activeDiscoverySpot = null;
    var globalDiscoveryTimer = DISCOVERY_MIN_SEC + Math.random() * (DISCOVERY_MAX_SEC - DISCOVERY_MIN_SEC);
    var binLidBounceTimer = 0;
    var latestSaveRef = null;
    var heartRings = new Map();
    var chaoMetaById = new Map();
    var pendingEvoIds = new Set();
    var prevBellyByChao = new Map();
    var moodSparkleTimers = new Map();
    var snackCueCooldowns = new Map();
    var superstarFlairTimers = new Map();
    var popVfxList = [];
    var balloonSpawnTimer = BALLOON_MIN_SPAWN + Math.random() * (BALLOON_MAX_SPAWN - BALLOON_MIN_SPAWN);

    function buildCarriedAnimalMesh(animalId) {
      if (Attachments && Attachments.buildStandaloneAnimalMesh) {
        var m = Attachments.buildStandaloneAnimalMesh(animalId);
        if (m) { m.scale.setScalar(0.62); return m; }
      }
      var aDef = (Catalog.ANIMALS && Catalog.ANIMALS[animalId]) || { color: '#7e57c2', accent: '#ffd54f' };
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), makeMat(aDef.color || '#7e57c2', 0.65));
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 7), makeMat(aDef.accent || '#ffd54f', 0.65));
      head.position.set(0, 0.22, 0.08);
      g.add(body, head);
      return g;
    }

    function clearBalloon(disposeAnimal) {
      if (!activeBalloon) return;
      if (disposeAnimal) {
        disposeObjectTree(activeBalloon.group);
      } else {
        if (activeBalloon.animalMesh && activeBalloon.animalMesh.parent) {
          activeBalloon.animalMesh.parent.remove(activeBalloon.animalMesh);
        }
        disposeObjectTree(activeBalloon.group);
      }
      activeBalloon = null;
    }

    function clearPopVfx() {
      for (var i = popVfxList.length - 1; i >= 0; i--) {
        disposeObjectTree(popVfxList[i].mesh);
      }
      popVfxList = [];
    }

    function resetBalloonTimer() {
      balloonSpawnTimer = BALLOON_MIN_SPAWN + Math.random() * (BALLOON_MAX_SPAWN - BALLOON_MIN_SPAWN);
    }

    function spawnBalloon(forcedAnimalId) {
      if (activeBalloon) return false;
      var animalId = forcedAnimalId || ((callbacks && callbacks.onGetBalloonAnimal) ? callbacks.onGetBalloonAnimal() : 'cheetah') || 'cheetah';
      var bColorInfo = Catalog.getBalloonColorForAnimal
        ? Catalog.getBalloonColorForAnimal(animalId)
        : { hex: '#ffd54f', multicolor: false, colors: ['#ffd54f'] };
      var balloonHex = bColorInfo.hex || bColorInfo.color || '#ffd54f';

      var group = new THREE.Group();
      var balloonBody = new THREE.Group();
      if (bColorInfo.multicolor) {
        var rColors = bColorInfo.colors || ['#ef5350', '#ffca28', '#66bb6a', '#42a5f5', '#ab47bc'];
        var core = new THREE.Mesh(
          new THREE.SphereGeometry(0.58, 16, 12),
          makeMat(rColors[0], 0.32, 0.08, rColors[1], 0.14)
        );
        core.scale.set(0.95, 1.18, 0.95);
        balloonBody.add(core);
        for (var bi = 0; bi < 4; bi++) {
          var band = new THREE.Mesh(
            new THREE.TorusGeometry(0.54 - Math.abs(bi - 1.5) * 0.08, 0.085, 8, 18),
            makeMat(rColors[(bi + 1) % rColors.length], 0.28, 0.1)
          );
          band.rotation.x = Math.PI * 0.5;
          band.position.y = (bi - 1.5) * 0.24;
          balloonBody.add(band);
        }
      } else {
        var sphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.58, 16, 12),
          makeMat(balloonHex, 0.3, 0.08, balloonHex, 0.12)
        );
        sphere.scale.set(0.95, 1.18, 0.95);
        balloonBody.add(sphere);
      }
      var knot = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 8), makeMat(balloonHex, 0.4));
      knot.position.y = -0.68;
      knot.rotation.x = Math.PI;
      var shine = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
      shine.scale.set(0.7, 1.3, 0.5);
      shine.position.set(-0.22, 0.26, 0.42);
      balloonBody.add(knot, shine);
      balloonBody.position.y = 0.85;
      group.add(balloonBody);

      // Visible swaying string hanging beneath balloon
      var stringPivot = new THREE.Group();
      stringPivot.position.y = 0.14;
      var stringMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 1.25, 6),
        makeMat(0xf5f5f5, 0.7)
      );
      stringMesh.position.y = -0.62;
      stringPivot.add(stringMesh);

      var animalMesh = buildCarriedAnimalMesh(animalId);
      animalMesh.position.set(0, -1.25, 0);
      stringPivot.add(animalMesh);
      group.add(stringPivot);

      var hit = addTapHitbox(group, 'balloon', 0.92, 2.35);
      hit.position.y = 0.1;
      hit.userData = { kind: 'balloon', animalId: animalId };

      var dir = Math.random() < 0.5 ? 1 : -1;
      var startX = dir > 0 ? -7.5 : 7.5;
      var endX = dir > 0 ? 7.5 : -7.5;
      var baseZ = -1.2 + Math.random() * 2.2;
      var baseY = 3.2;
      group.position.set(startX, baseY, baseZ);
      scene.add(group);

      activeBalloon = {
        group: group,
        balloonBody: balloonBody,
        stringPivot: stringPivot,
        animalMesh: animalMesh,
        animalId: animalId,
        colorHex: balloonHex,
        multicolor: Boolean(bColorInfo.multicolor),
        startX: startX,
        endX: endX,
        baseZ: baseZ,
        baseY: baseY,
        elapsed: 0,
        duration: BALLOON_CROSS_SEC,
        phase: Math.random() * Math.PI * 2,
        claimed: false,
      };
      return true;
    }

    function spawnPopVfx(popAnimId, startPos, targetPos) {
      var duration = 0.65;
      var sx = startPos.x, sy = startPos.y + 0.9, sz = startPos.z;
      var tx = targetPos.x, ty = targetPos.y + 0.85, tz = targetPos.z;

      function addVfx(mesh, dur, updateFn) {
        scene.add(mesh);
        popVfxList.push({ mesh: mesh, elapsed: 0, duration: dur || duration, update: updateFn });
      }

      if (popAnimId === 'pistol_shot' || popAnimId === 'lockon_laser') {
        var isLaser = popAnimId === 'lockon_laser';
        var dist = Math.max(0.2, Math.hypot(tx - sx, ty - sy, tz - sz));
        var beam = new THREE.Mesh(
          new THREE.CylinderGeometry(isLaser ? 0.06 : 0.045, isLaser ? 0.06 : 0.045, dist, 8),
          new THREE.MeshBasicMaterial({ color: isLaser ? 0xff1744 : 0xffd54f, transparent: true, opacity: 0.95 })
        );
        var mid = new THREE.Vector3((sx + tx) * 0.5, (sy + ty) * 0.5, (sz + tz) * 0.5);
        beam.position.copy(mid);
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tx - sx, ty - sy, tz - sz).normalize());
        addVfx(beam, 0.35, function (v, p) {
          v.mesh.material.opacity = 1 - p;
          v.mesh.scale.set(1 + p * 0.5, 1, 1 + p * 0.5);
        });
        var flash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: isLaser ? 0xff5252 : 0xfff59d, transparent: true, opacity: 1 }));
        flash.position.set(sx, sy, sz);
        addVfx(flash, 0.22, function (v, p) {
          v.mesh.scale.setScalar(1 + p * 1.4);
          v.mesh.material.opacity = 1 - p;
        });
      } else if (popAnimId === 'hover_drone') {
        var drone = new THREE.Group();
        var body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), makeMat(0xe53935, 0.35, 0.45));
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 14), makeMat(0x424242, 0.4, 0.6));
        ring.rotation.x = Math.PI * 0.5;
        var rotor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 0.1), makeMat(0xffca28, 0.3, 0.5));
        rotor.position.y = 0.26;
        drone.add(body, ring, rotor);
        drone.position.set(sx, sy + 0.5, sz);
        addVfx(drone, 1.15, function (v, p) {
          var arc = Math.sin(p * Math.PI);
          v.mesh.position.set(sx + (tx - sx) * arc, sy + 0.5 + (ty - sy - 0.5) * arc + Math.sin(p * 14) * 0.08, sz + (tz - sz) * arc);
          rotor.rotation.y += 0.6;
        });
      } else if (popAnimId === 'rock_throw' || popAnimId === 'hammer_rock_baseball' || popAnimId === 'cyber_hammer_toss') {
        var rockProj = new THREE.Mesh(
          new THREE.DodecahedronGeometry(popAnimId === 'cyber_hammer_toss' ? 0.24 : 0.2, 0),
          makeMat(popAnimId === 'cyber_hammer_toss' ? 0x90a4ae : 0x8d8279, 0.85)
        );
        rockProj.position.set(sx, sy, sz);
        addVfx(rockProj, 0.68, function (v, p) {
          v.mesh.position.set(sx + (tx - sx) * p, sy + (ty - sy) * p + Math.sin(p * Math.PI) * 1.1, sz + (tz - sz) * p);
          v.mesh.rotation.x += 0.25;
          v.mesh.rotation.z += 0.3;
        });
        if (popAnimId === 'hammer_rock_baseball') {
          var hammer = new THREE.Group();
          var hHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 10), makeMat(0xf06292, 0.4));
          hHead.rotation.z = Math.PI * 0.5; hHead.position.y = 0.62;
          var hShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8), makeMat(0xffd54f, 0.5));
          hShaft.position.y = 0.32;
          hammer.add(hHead, hShaft);
          hammer.position.set(sx, sy - 0.2, sz);
          addVfx(hammer, 0.65, function (v, p) {
            v.mesh.rotation.z = -1.4 + p * 3.1;
            v.mesh.rotation.y = Math.atan2(tx - sx, tz - sz);
          });
        }
      } else if (popAnimId === 'water_geyser') {
        var hgt = Math.max(2.4, ty + 0.6);
        var geyser = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.46, hgt, 12),
          new THREE.MeshBasicMaterial({ color: 0x29b6f6, transparent: true, opacity: 0.78 })
        );
        geyser.position.set(tx, 0, tz);
        addVfx(geyser, 0.78, function (v, p) {
          var env = Math.sin(p * Math.PI);
          v.mesh.scale.set(0.75 + env * 0.45, Math.max(0.08, env), 0.75 + env * 0.45);
          v.mesh.position.y = hgt * 0.5 * Math.max(0.08, env);
          v.mesh.material.opacity = 0.8 * env;
        });
      } else if (popAnimId === 'tail_propeller' || popAnimId === 'spin_ball_jump' || popAnimId === 'shell_roll_bounce' || popAnimId === 'jet_dash_arc') {
        var auraCol = popAnimId === 'tail_propeller' ? 0xffb74d : popAnimId === 'shell_roll_bounce' ? 0x5c6bc0 : 0x42a5f5;
        var aura = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.08, 8, 18),
          new THREE.MeshBasicMaterial({ color: auraCol, transparent: true, opacity: 0.9 })
        );
        aura.rotation.x = Math.PI * 0.5;
        aura.position.set(sx, sy, sz);
        addVfx(aura, 0.75, function (v, p) {
          var arc = Math.sin(p * Math.PI);
          v.mesh.position.set(sx + (tx - sx) * arc * 0.45, sy + (ty - sy) * arc * 0.78, sz + (tz - sz) * arc * 0.45);
          v.mesh.rotation.z += 0.45;
          v.mesh.material.opacity = 1 - p * 0.85;
        });
      } else if (popAnimId === 'shoulder_rocket') {
        var rocket = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.48, 8),
          makeMat(0xd32f2f, 0.4, 0.4)
        );
        rocket.position.set(sx, sy + 0.3, sz);
        addVfx(rocket, 0.62, function (v, p) {
          v.mesh.position.set(sx + (tx - sx) * p, sy + 0.3 + (ty - sy - 0.3) * p, sz + (tz - sz) * p);
          v.mesh.rotation.z = -0.35;
        });
      } else {
        // Distinct color-matched orb/burst VFX for heart_glide_pop, chao_light_orb, psychic_burst, fishing_bobber_cast, golden_chaos_nova, jump_pop
        var orbColors = {
          heart_glide_pop: 0xf06292,
          chao_light_orb: 0xffe082,
          psychic_burst: 0x00e5ff,
          fishing_bobber_cast: 0xef5350,
          golden_chaos_nova: 0xffd54f,
          jump_pop: 0xfff176,
        };
        var orb = new THREE.Mesh(
          new THREE.SphereGeometry(popAnimId === 'golden_chaos_nova' ? 0.42 : 0.22, 10, 8),
          new THREE.MeshBasicMaterial({ color: orbColors[popAnimId] || 0xfff176, transparent: true, opacity: 0.9 })
        );
        orb.position.set(sx, sy, sz);
        addVfx(orb, 0.66, function (v, p) {
          v.mesh.position.set(sx + (tx - sx) * p, sy + (ty - sy) * p + Math.sin(p * Math.PI) * 0.55, sz + (tz - sz) * p);
          v.mesh.scale.setScalar(1 + p * (popAnimId === 'golden_chaos_nova' ? 1.8 : 0.6));
          v.mesh.material.opacity = 1 - p * 0.8;
        });
      }
    }

    // ---- Interactive Dirt Mounds ('power') & Shimmering Pond Bubbles ('swim') ----
    var DIRT_MOUND_COORDS = [
      { x: 3.35, z: -1.55 },
      { x: -0.65, z: 4.15 },
    ];
    var dirtMounds = [];
    var pondBubbles = [];

    DIRT_MOUND_COORDS.forEach(function (mc, mi) {
      var mg = new THREE.Group();
      mg.position.set(mc.x, 0, mc.z);
      var mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        makeMat(0x8d6e63, 0.96, 0.02)
      );
      mound.scale.set(1.15, 0.62, 1.05);
      mound.position.y = 0.01;
      mound.receiveShadow = true;
      var rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.045, 7, 18),
        new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.45, depthWrite: false })
      );
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.045;
      var pebbleA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), makeMat(0xbcaaa4, 0.9));
      pebbleA.position.set(-0.22, 0.08, 0.18);
      var pebbleB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), makeMat(0xa1887f, 0.9));
      pebbleB.position.set(0.24, 0.07, -0.15);
      var mSign = createDiscoverySign(1.12);
      mg.add(mound, rim, pebbleA, pebbleB, mSign);
      var mHit = addTapHitbox(mg, 'dirt_mound', 0.78, 0.95);
      mHit.userData = { kind: 'dirt_mound', moundIndex: mi };
      // Start hidden until the shared 30-60s global discovery timer selects this mound
      mg.visible = false;
      mHit.visible = false;
      scene.add(mg);
      dirtMounds.push({
        index: mi,
        kind: 'dirt_mound',
        group: mg,
        hitbox: mHit,
        sign: mSign,
        signBaseY: 1.12,
        glowRing: rim,
        x: mc.x,
        z: mc.z,
        hasAnimal: false,
        investigating: false,
        discoveryShakeTimer: 0,
        shakeTimer: 0,
        shakeDuration: 0.46,
      });
    });

    (function buildPondBubbleCluster() {
      var bg = new THREE.Group();
      bg.position.set(POND_CFG.x + 0.45, 0.04, POND_CFG.z - 0.35);
      var bubbles = [];
      var bMatBase = new THREE.MeshStandardMaterial({
        color: 0xe1f5fe, roughness: 0.15, metalness: 0.1,
        emissive: 0x4fc3f7, emissiveIntensity: 0.45, transparent: true, opacity: 0.86,
      });
      var offsets = [[0, 0, 0.14], [-0.22, 0.16, 0.10], [0.24, -0.12, 0.11], [0.06, 0.25, 0.08]];
      for (var bi = 0; bi < offsets.length; bi++) {
        var bm = new THREE.Mesh(new THREE.SphereGeometry(offsets[bi][2], 10, 8), bMatBase.clone());
        bm.position.set(offsets[bi][0], 0.04 + bi * 0.05, offsets[bi][1]);
        bg.add(bm);
        bubbles.push({ mesh: bm, phase: bi * 1.45, baseX: offsets[bi][0], baseZ: offsets[bi][1], baseR: offsets[bi][2] });
      }
      var shimRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.032, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0x81d4fa, transparent: true, opacity: 0.6, depthWrite: false })
      );
      shimRing.rotation.x = Math.PI * 0.5;
      shimRing.position.y = 0.02;
      var bSign = createDiscoverySign(1.12);
      bg.add(shimRing, bSign);
      var bHit = addTapHitbox(bg, 'pond_bubble', 0.88, 1.0);
      bHit.userData = { kind: 'pond_bubble', bubbleIndex: 0 };
      // Start hidden until the shared 30-60s global discovery timer selects the pond bubble
      bg.visible = false;
      bHit.visible = false;
      scene.add(bg);
      pondBubbles.push({
        index: 0,
        kind: 'pond_bubble',
        group: bg,
        hitbox: bHit,
        sign: bSign,
        signBaseY: 1.12,
        ring: shimRing,
        bubbles: bubbles,
        x: bg.position.x,
        z: bg.position.z,
        active: false,
        hasAnimal: false,
        investigating: false,
        discoveryShakeTimer: 0,
        phase: 0,
      });
    })();

    function resetGlobalDiscoveryTimer() {
      globalDiscoveryTimer = DISCOVERY_MIN_SEC + Math.random() * (DISCOVERY_MAX_SEC - DISCOVERY_MIN_SEC);
      return globalDiscoveryTimer;
    }

    function isDiscoveryEventBusy() {
      if (activeDiscoverySpot) return true;
      if (critterInvestigations.length > 0 || pendingAnimalPickups.length > 0) return true;
      return false;
    }

    function activateDiscoverySpot(forcedType, forcedIndex) {
      if (activeDiscoverySpot) return null;
      var pools = {
        palm_tree: bushes.filter(function (b) { return b.kind === 'palm_tree'; }),
        pond_bubble: pondBubbles,
        dirt_mound: dirtMounds,
        bush: bushes.filter(function (b) { return b.kind !== 'palm_tree'; }),
      };
      var chosen = pickNextDiscoverySpot(pools, Math.random, forcedType, forcedIndex);
      if (!chosen) return null;
      // Clear any stray flags across all spots so only one spot is ever active
      bushes.forEach(function (b) {
        b.hasAnimal = false;
        b.investigating = false;
        b.discoveryShakeTimer = 0;
        if (b.sign) b.sign.visible = false;
      });
      dirtMounds.forEach(function (m) {
        m.hasAnimal = false;
        m.investigating = false;
        m.discoveryShakeTimer = 0;
        m.group.visible = false;
        if (m.hitbox) m.hitbox.visible = false;
        if (m.sign) m.sign.visible = false;
      });
      pondBubbles.forEach(function (pb) {
        pb.hasAnimal = false;
        pb.investigating = false;
        pb.active = false;
        pb.group.visible = false;
        if (pb.hitbox) pb.hitbox.visible = false;
        if (pb.sign) pb.sign.visible = false;
      });

      chosen.hasAnimal = true;
      chosen.investigating = false;
      chosen.discoveryShakeTimer = DISCOVERY_SHAKE_INTERVAL;
      if (chosen.kind === 'pond_bubble') {
        var angB = Math.random() * Math.PI * 2;
        var radB = 0.45 + Math.random() * (POND_CFG.swimR - 1.05);
        chosen.x = POND_CFG.x + Math.cos(angB) * radB;
        chosen.z = POND_CFG.z + Math.sin(angB) * radB;
        chosen.group.position.set(chosen.x, 0.04, chosen.z);
        chosen.active = true;
        chosen.group.visible = true;
        if (chosen.hitbox) chosen.hitbox.visible = true;
        spawnPondRipples(chosen.x, chosen.z);
      } else if (chosen.kind === 'dirt_mound') {
        chosen.group.visible = true;
        if (chosen.hitbox) chosen.hitbox.visible = true;
        chosen.shakeTimer = 0.46;
        chosen.shakeDuration = 0.46;
        spawnBurst(chosen.x, 0.28, chosen.z, '#bcaaa4', 6);
      } else {
        // bush or palm_tree: prompt shake on spawn + every 3.0s while waiting
        chosen.shakeTimer = 0.46;
        chosen.shakeDuration = 0.46;
        spawnBurst(chosen.x, chosen.kind === 'palm_tree' ? (chosen.dropStartY || 2.1) : 0.72, chosen.z, chosen.kind === 'palm_tree' ? '#ffb74d' : '#81c784', 4);
      }
      if (chosen.sign) chosen.sign.visible = true;
      activeDiscoverySpot = chosen;
      return chosen;
    }

    function canSpawnDiscoveryCritter() {
      return (pendingAnimalPickups.length + critterInvestigations.length) < MAX_PENDING_CRITTERS;
    }

    function pickAnimalIdForDiscovery(stat) {
      if (Economy && Economy.pickAnimalByStat) {
        return Economy.pickAnimalByStat(latestSaveRef || { chao: [], inventory: { animals: {} } }, stat);
      }
      var fallbackByStat = { swim: 'otter', fly: 'duck', run: 'cheetah', power: 'gopher' };
      return fallbackByStat[stat] || 'cheetah';
    }

    function enqueueAnimalPickup(animalId, sx, sy, sz, source, skipSurprise) {
      var land;
      if (source === 'palm_tree') {
        var paAng = Math.PI * (0.08 + Math.random() * 0.52);
        var paRad = 1.15 + Math.random() * 0.85;
        land = clampToWalkable(sx + Math.cos(paAng) * paRad, sz + Math.sin(paAng) * paRad, 0.48);
      } else {
        land = clampToWalkable(sx + (Math.random() - 0.5) * 0.7, sz + (Math.random() - 0.5) * 0.7, 0.48);
      }
      var aMesh = buildCarriedAnimalMesh(animalId);
      aMesh.position.set(sx, sy, sz);
      scene.add(aMesh);
      var rec = {
        id: 'pk-' + (pickupSeq++),
        animalId: animalId,
        source: source || 'discovery',
        skipSurprise: Boolean(skipSurprise),
        mesh: aMesh,
        sx: sx,
        sy: sy,
        sz: sz,
        tx: land.x,
        tz: land.z,
        elapsed: 0,
        duration: source === 'balloon' ? 0.72 : 0.62,
        landed: false,
        phase: 'arc',
        timer: 0,
        timeout: 0,
        deposited: false,
        directToBin: false,
      };
      pendingAnimalPickups.push(rec);
      return rec;
    }

    function depositAnimalRecord(rec, opts) {
      if (!rec || rec.deposited) return false;
      rec.deposited = true;
      if (rec.mesh) {
        disposeObjectTree(rec.mesh);
        rec.mesh = null;
      }
      if (activeDiscoverySpot && !activeDiscoverySpot.hasAnimal && !activeDiscoverySpot.investigating && critterInvestigations.length === 0 && pendingAnimalPickups.length === 0) {
        activeDiscoverySpot = null;
        resetGlobalDiscoveryTimer();
      }
      var silent = Boolean(opts && (opts.silent || opts.skipVisuals));
      if (callbacks && callbacks.onAnimalDeposited) {
        callbacks.onAnimalDeposited(rec.animalId, rec.source, silent ? { silent: true, skipVisuals: true } : undefined);
      } else if (!silent && rec.source === 'balloon' && callbacks && callbacks.onBalloonAnimalDelivered) {
        var targetId = selectedChaoId;
        if (!chaoActors.has(targetId)) {
          chaoActors.forEach(function (_, k) { if (!targetId) targetId = k; });
        }
        if (targetId) callbacks.onBalloonAnimalDelivered(targetId, rec.animalId);
      }
      return true;
    }

    function flushPendingAnimalDeposits(opts) {
      var flushed = 0;
      if (activeHelper && activeHelper.clearCarriedAnimal) {
        activeHelper.clearCarriedAnimal();
      }
      activeAnimalPickup = null;
      for (var i = 0; i < pendingAnimalPickups.length; i++) {
        var rec = pendingAnimalPickups[i];
        if (!rec.deposited) {
          if (depositAnimalRecord(rec, opts)) flushed += 1;
        } else if (rec.mesh) {
          disposeObjectTree(rec.mesh);
          rec.mesh = null;
        }
      }
      pendingAnimalPickups = [];
      for (var j = 0; j < droppedAnimals.length; j++) {
        var da = droppedAnimals[j];
        if (da && da.mesh) disposeObjectTree(da.mesh);
      }
      droppedAnimals = [];
      for (var c = 0; c < critterInvestigations.length; c++) {
        var ci = critterInvestigations[c];
        if (ci && ci.spot) {
          ci.spot.investigating = false;
          if (ci.spot.kind === 'dirt_mound') {
            ci.spot.group.visible = false;
            if (ci.spot.hitbox) ci.spot.hitbox.visible = false;
          } else if (ci.spot.kind === 'pond_bubble') {
            ci.spot.active = false;
            ci.spot.group.visible = false;
            if (ci.spot.hitbox) ci.spot.hitbox.visible = false;
          }
          if (ci.spot.sign) ci.spot.sign.visible = false;
        }
      }
      critterInvestigations = [];
      if (activeDiscoverySpot && !activeDiscoverySpot.hasAnimal && !activeDiscoverySpot.investigating && critterInvestigations.length === 0) {
        activeDiscoverySpot = null;
        resetGlobalDiscoveryTimer();
      }
      return flushed;
    }

    function spawnCritterFromSpot(spot, stat, source, originX, originY, originZ) {
      var animalId = pickAnimalIdForDiscovery(stat);
      var launchX = typeof originX === 'number' ? originX : spot.x;
      var launchY = typeof originY === 'number' ? originY : 0.72;
      var launchZ = typeof originZ === 'number' ? originZ : spot.z;
      enqueueAnimalPickup(animalId, launchX, launchY, launchZ, source, false);
      // Decouple activeDiscoverySpot once the discovery animal actually spawns (do not hold hostage on unrelated balloons)
      if (activeDiscoverySpot && source !== 'balloon' && activeDiscoverySpot === spot) {
        activeDiscoverySpot = null;
        resetGlobalDiscoveryTimer();
      }
      var burstColor = stat === 'swim' ? '#4fc3f7' : stat === 'fly' ? '#ffd54f' : stat === 'power' ? '#d7ccc8' : '#a5d6a7';
      spawnBurst(launchX, Math.max(0.5, launchY), launchZ, burstColor, 10);
      if (callbacks && callbacks.onAnimalDiscovered) callbacks.onAnimalDiscovered(animalId, stat, source);
      return animalId;
    }

    function queueCritterInvestigation(spot, stat, source) {
      if (!canSpawnDiscoveryCritter()) return false;
      var chosen = null;
      var chosenId = null;
      var bestScore = Infinity;
      // Pick closest available Chao (prefer not eating/climbing/racing; fallback nearest)
      chaoActors.forEach(function (actor, id) {
        if (pendingEvoIds.has(id)) return;
        var busy = Boolean(actor.state.eating || actor.state.climbState || actor.state.aiState === 'racing');
        var d = Math.hypot(actor.group.position.x - spot.x, actor.group.position.z - spot.z);
        var score = d + (busy ? 100 : 0);
        if (score < bestScore) {
          bestScore = score;
          chosen = actor;
          chosenId = id;
        }
      });
      if (!chosen) {
        if (spot) {
          spot.investigating = false;
          if (spot.kind === 'dirt_mound') {
            spot.group.visible = false;
            if (spot.hitbox) spot.hitbox.visible = false;
          } else if (spot.kind === 'pond_bubble') {
            spot.active = false;
            spot.group.visible = false;
            if (spot.hitbox) spot.hitbox.visible = false;
          }
        }
        spawnCritterFromSpot(spot, stat, source, spot.x, spot.dropStartY || 0.55, spot.z);
        return true;
      }
      var edge = clampToWalkable(
        spot.x + (chosen.group.position.x >= spot.x ? 0.85 : -0.85),
        spot.z + (chosen.group.position.z >= spot.z ? 0.55 : -0.55),
        0.46
      );
      if (!chosen.state.eating && !chosen.state.climbState) {
        chosen.state.targetX = edge.x;
        chosen.state.targetZ = edge.z;
        chosen.state.aiState = 'investigate';
        chosen.state.wanderTimer = 9.0;
      }
      critterInvestigations.push({
        chaoId: chosenId,
        spot: spot,
        stat: stat,
        source: source,
        tx: edge.x,
        tz: edge.z,
        phase: 'walking',
        elapsed: 0,
        timeout: 8.5,
        revealTimer: 0,
        revealDuration: 1.0,
        fxTimer: 0,
      });
      return true;
    }

    function tapDirtMound(moundIndex) {
      var m = dirtMounds[moundIndex || 0];
      if (!m || !m.hasAnimal || m.investigating) return false;
      if (!canSpawnDiscoveryCritter()) return false;
      spawnBurst(m.x, 0.3, m.z, '#bcaaa4', 8);
      var ok = queueCritterInvestigation(m, 'power', 'dirt_mound');
      if (ok) {
        m.hasAnimal = false;
        m.investigating = true;
        m.discoveryShakeTimer = 0;
        m.shakeTimer = 0.42;
        m.shakeDuration = 0.42;
        // Clear yellow ! and lock hitbox immediately; KEEP mound mesh visible until Chao arrives!
        if (m.sign) m.sign.visible = false;
        if (m.hitbox) m.hitbox.visible = false;
      }
      return ok;
    }

    function tapPondBubble(bubbleIndex) {
      var pb = pondBubbles[bubbleIndex || 0];
      if (!pb || !pb.active || !pb.hasAnimal || pb.investigating) {
        return false;
      }
      spawnPondRipples(pb.x, pb.z);
      if (!canSpawnDiscoveryCritter()) return false;
      var ok = queueCritterInvestigation(pb, 'swim', 'pond_bubble');
      if (ok) {
        pb.hasAnimal = false;
        pb.investigating = true;
        // Clear yellow ! and lock hitbox immediately; KEEP bubble mesh visible until Chao arrives!
        if (pb.sign) pb.sign.visible = false;
        if (pb.hitbox) pb.hitbox.visible = false;
      }
      return ok;
    }

    function dropBalloonAnimal(animalId, bx, by, bz) {
      enqueueAnimalPickup(animalId, bx, by, bz, 'balloon', true);
    }

    function popBalloon() {
      if (!activeBalloon || activeBalloon.claimed) return false;
      var bal = activeBalloon;
      bal.claimed = true;
      var bPos = {
        x: bal.group.position.x,
        y: bal.group.position.y + 0.85,
        z: bal.group.position.z,
      };
      var animalId = bal.animalId;
      var popColor = bal.colorHex;
      var animId = (activeHelper && Catalog.getHelperPopAnim) ? Catalog.getHelperPopAnim(activeHelper.id) : 'jump_pop';

      function executePopMoment() {
        spawnBurst(bPos.x, bPos.y, bPos.z, popColor, 18);
        if (callbacks && callbacks.onBalloonPop) callbacks.onBalloonPop(animalId, animId);
        if (activeBalloon === bal) {
          clearBalloon(true);
          dropBalloonAnimal(animalId, bPos.x, Math.max(1.2, bPos.y - 1.2), bPos.z);
          resetBalloonTimer();
        }
      }

      if (activeHelper && activeHelper.triggerPopAnim) {
        var hPos = { x: activeHelper.group.position.x, y: activeHelper.group.position.y, z: activeHelper.group.position.z };
        var res = activeHelper.triggerPopAnim(animId, bPos, function () {
          executePopMoment();
        }, function () {
          // Helper animation restored cleanly
        });
        if (!res || !res.queued) {
          spawnPopVfx(animId, hPos, bPos);
        } else {
          // Mid-delivery: pop cleanly without cancelling active berry delivery or reservation
          executePopMoment();
        }
      } else {
        executePopMoment();
      }
      return true;
    }

    function triggerHelperWave() {
      if (!activeHelper || !activeHelper.triggerWave) return false;
      var style = Catalog.getHelperWaveStyle ? Catalog.getHelperWaveStyle(activeHelper.id) : 'friendly';
      activeHelper.triggerWave(style);
      if (style === 'friendly') {
        spawnBurst(activeHelper.group.position.x, 1.45, activeHelper.group.position.z, '#fff176', 6);
      }
      if (callbacks && callbacks.onHelperWave) callbacks.onHelperWave(activeHelper.id, style);
      return { helperId: activeHelper.id, style: style };
    }

    function tapLandmark(kind, index) {
      if (kind === 'pond') { spawnPondRipples(POND_CFG.x, POND_CFG.z); return true; }
      if (kind === 'pond_bubble') { return tapPondBubble(index || 0); }
      if (kind === 'dirt_mound') { return tapDirtMound(index || 0); }
      if (kind === 'rock') { spawnRockDust(); return true; }
      if (kind === 'bush') { return tapBush(index || 0); }
      if (kind === 'helper') { return triggerHelperWave(); }
      if (kind === 'balloon') { return popBalloon(); }
      return false;
    }

    var GARDEN_CLASS_COLORS = {
      band: ['#ffd54f', '#ffb300'],
      archeology: ['#8d6e63', '#ffd54f'],
      choir: ['#ec407a', '#42a5f5', '#ffd54f'],
      pe: ['#66bb6a', '#fff176'],
      drama: ['#ab47bc', '#ffd54f'],
      history: ['#d7a86e', '#ffe082'],
      science: ['#00e5ff', '#76ff03'],
      smithing: ['#ffab00', '#ff6d00'],
      farming: ['#4fc3f7', '#e1f5fe'],
      baking: ['#ffffff', '#f8bbd0'],
      fishing: ['#4fc3f7', '#ffffff'],
      weaving: ['#f06292', '#ffd54f'],
      tailoring: ['#ce93d8', '#f48fb1'],
      jestering: ['#ef5350', '#ffd54f', '#42a5f5'],
      cooking: ['#ffffff', '#eceff1'],
      woodcutting: ['#d7a86e', '#8d6e63'],
      painting: ['#ef5350', '#42a5f5', '#ffca28'],
    };

    function spawnClassFx(classId, x, y, z) {
      var cols = GARDEN_CLASS_COLORS[classId] || ['#ffd54f'];
      var count = (classId === 'smithing' || classId === 'painting' || classId === 'jestering') ? 3 : 2;
      var useCrumb = (classId === 'archeology' || classId === 'woodcutting' || classId === 'smithing');
      var floaty = (classId === 'cooking' || classId === 'science' || classId === 'choir' || classId === 'baking');
      for (var i = 0; i < count; i++) {
        var col = cols[Math.floor(Math.random() * cols.length)];
        var mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
        var m = new THREE.Mesh(useCrumb ? crumbGeo : particleGeo, mat);
        var ang = Math.random() * Math.PI * 2;
        var spd = floaty ? 0.25 + Math.random() * 0.45 : 0.65 + Math.random() * 1.1;
        m.position.set(x + (Math.random() - 0.5) * 0.28, y, z + (Math.random() - 0.5) * 0.28);
        if (!floaty) m.scale.setScalar(0.8);
        scene.add(m);
        particles.push({
          mesh: m,
          vx: Math.cos(ang) * spd,
          vy: floaty ? (1.6 + Math.random() * 1.1) : (1.2 + Math.random() * 1.4),
          vz: Math.sin(ang) * spd,
          life: 0.55 + Math.random() * 0.25,
          maxLife: 0.8,
        });
      }
    }

    // ---- Actors, Eggs, Active Helper & Evolution Cocoon ----
    var chaoActors = new Map();
    var eggMeshes = [];
    var selectedChaoId = null;
    var activeHelper = null;
    var activeHelperId = null;
    var helperLoadToken = 0;
    var cocoonAnim = null;
    var hasBinItems = false;

    function syncEggs(eggs) {
      while (eggContainer.children.length > 0) eggContainer.remove(eggContainer.children[0]);
      eggMeshes = [];
      (eggs || []).slice(0, 6).forEach(function (egg, idx) {
        var m = buildEggMesh(egg);
        var a = (idx / Math.max(1, Math.min(6, eggs.length))) * Math.PI * 2 + 0.4;
        var r = eggs.length === 1 ? 0 : 0.42;
        m.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
        eggContainer.add(m);
        eggMeshes.push(m);
      });
    }

    function buildHeartFlowerRing() {
      var rg = new THREE.Group();
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.032, 6, 24),
        new THREE.MeshBasicMaterial({ color: 0xf48fb1, transparent: true, opacity: 0.72, depthWrite: false })
      );
      ring.rotation.x = Math.PI * 0.5;
      rg.add(ring);
      var petalColors = [0xec407a, 0xffd54f, 0xf48fb1, 0xff80ab, 0xfff59d];
      for (var i = 0; i < 5; i++) {
        var a = (i / 5) * Math.PI * 2;
        var p = new THREE.Mesh(
          new THREE.SphereGeometry(0.068, 7, 6),
          new THREE.MeshBasicMaterial({ color: petalColors[i], transparent: true, opacity: 0.92 })
        );
        p.position.set(Math.cos(a) * 0.56, 0.04, Math.sin(a) * 0.56);
        rg.add(p);
      }
      rg.position.y = 0.24;
      return rg;
    }

    function spawnHeartBurst(x, y, z) {
      var bx = typeof x === 'number' ? x : NEST_POS.x;
      var by = typeof y === 'number' ? y : 0.85;
      var bz = typeof z === 'number' ? z : NEST_POS.z;
      spawnBurst(bx, by, bz, '#ec407a', 12);
      spawnBurst(bx, by + 0.18, bz, '#ffd54f', 8);
      spawnRipple(bx, bz);
    }

    function triggerEggLaidVfx(x, z) {
      spawnHeartBurst(typeof x === 'number' ? x : NEST_POS.x, 0.72, typeof z === 'number' ? z : NEST_POS.z);
    }

    function triggerTummyFullVfx(chaoId) {
      var a = chaoActors.get(chaoId);
      if (!a) return false;
      if (a.triggerCelebrate) a.triggerCelebrate();
      spawnBurst(a.group.position.x, 1.05, a.group.position.z, '#ffd54f', 16);
      spawnRipple(a.group.position.x, a.group.position.z);
      return true;
    }

    function syncHelper(helperDef) {
      var nextId = helperDef ? helperDef.id : null;
      if (nextId === activeHelperId) return;
      activeHelperId = nextId;
      helperLoadToken += 1;
      var token = helperLoadToken;
      // Balloon helper-swap safety: release any claimed balloon BEFORE disposing previous helper
      if (activeBalloon && activeBalloon.claimed) {
        clearBalloon(true);
        resetBalloonTimer();
      }
      if (activeAnimalPickup) {
        var swapIdx = pendingAnimalPickups.indexOf(activeAnimalPickup);
        if (swapIdx >= 0) pendingAnimalPickups.splice(swapIdx, 1);
        depositAnimalRecord(activeAnimalPickup);
        activeAnimalPickup = null;
      }
      if (activeHelper) {
        clearPopVfx();
        if (activeHelper.clearCarriedAnimal) activeHelper.clearCarriedAnimal();
        if (activeHelper.clearPopState) activeHelper.clearPopState();
        if (activeHelper.dispose) activeHelper.dispose();
        scene.remove(activeHelper.group);
        activeHelper = null;
      }
      if (!helperDef || !helperDef.modelUrl) return;
      ModelLoader.loadHelperTemplate(helperDef.modelUrl)
        .then(function (info) {
          if (token !== helperLoadToken || !running) return;
          activeHelper = ModelLoader.createHelperActor(helperDef, info);
          scene.add(activeHelper.group);
        })
        .catch(function (err) {
          console.warn('Helper GLB load skipped:', helperDef.id, err);
        });
    }

    function syncChao(save) {
      latestSaveRef = save;
      selectedChaoId = save.selectedChaoId;
      var inv = save.inventory || { fruits: {}, animals: {}, drives: {} };
      var total = 0;
      Object.values(inv.fruits || {}).forEach(function (v) { total += v || 0; });
      Object.values(inv.animals || {}).forEach(function (v) { total += v || 0; });
      Object.values(inv.drives || {}).forEach(function (v) { total += v || 0; });
      total += (save.ownedHats || []).length;
      hasBinItems = total > 0;

      pendingEvoIds = new Set(Array.isArray(save.pendingEvolutionIds) ? save.pendingEvolutionIds : []);
      var keep = new Set();
      (save.chao || []).forEach(function (c) {
        keep.add(c.id);
        var prevBelly = prevBellyByChao.has(c.id) ? prevBellyByChao.get(c.id) : null;
        var curBelly = Number(c.belly || 0);
        prevBellyByChao.set(c.id, curBelly);
        chaoMetaById.set(c.id, {
          belly: curBelly,
          mood: Number(c.mood || 0),
          heartReady: c.heartReady === true,
        });

        var existing = chaoActors.get(c.id);
        if (existing) {
          existing.updateData(c);
        } else {
          var actor = ModelLoader.createChaoActor(c);
          scene.add(actor.group);
          chaoActors.set(c.id, actor);
          existing = actor;
        }
        // Heart-flower ring around any Chao with heartReady === true
        var hr = heartRings.get(c.id);
        if (c.heartReady === true) {
          if (!hr) {
            hr = buildHeartFlowerRing();
            scene.add(hr);
            heartRings.set(c.id, hr);
          }
          hr.visible = true;
          hr.position.set(existing.group.position.x, 0.24, existing.group.position.z);
        } else if (hr) {
          disposeObjectTree(hr);
          heartRings.delete(c.id);
        }
      });
      chaoActors.forEach(function (actor, id) {
        if (!keep.has(id)) {
          abortPendingDeliveryForChao(id, 'chao_removed');
          scene.remove(actor.group);
          if (actor && actor.dispose) actor.dispose();
          chaoActors.delete(id);
          chaoMetaById.delete(id);
          prevBellyByChao.delete(id);
          moodSparkleTimers.delete(id);
          snackCueCooldowns.delete(id);
          superstarFlairTimers.delete(id);
          var rmHr = heartRings.get(id);
          if (rmHr) { disposeObjectTree(rmHr); heartRings.delete(id); }
        }
      });
      syncEggs(save.eggs);

      var helperDef = save.activeHelperId
        ? (Catalog.HELPERS || []).find(function (h) { return h.id === save.activeHelperId; }) || null
        : null;
      syncHelper(helperDef);
    }

    function triggerEvolutionCocoon(chaoId, alignment, onComplete) {
      var actor = chaoActors.get(chaoId);
      if (!actor) { if (onComplete) onComplete(); return; }
      cocoonAnim = { chaoId: chaoId, alignment: alignment || 'neutral', elapsed: 0, duration: 2.8, onComplete: onComplete };
      spawnBurst(actor.group.position.x, 1.0, actor.group.position.z, '#fff59d', 16);
    }

    function celebrateChao(chaoId, colorHex) {
      var a = chaoActors.get(chaoId); if (!a) return;
      a.triggerCelebrate();
      spawnBurst(a.group.position.x, 1.0, a.group.position.z, colorHex || '#ffd54f', 14);
    }

    function hopChao(chaoId, colorHex) {
      var a = chaoActors.get(chaoId); if (!a) return;
      var meta = chaoMetaById.get(chaoId);
      var belly = (meta && typeof meta.belly === 'number') ? meta.belly : 80;
      a.triggerHop(belly >= 80 ? 3.8 : 3.2);
      spawnBurst(a.group.position.x, 1.05, a.group.position.z, colorHex || '#ff80ab', 8);
    }

    function bonkChao(chaoId) {
      var a = chaoActors.get(chaoId); if (!a) return;
      if (a.cancelIdleAnim) a.cancelIdleAnim();
      a.triggerBonk();
      spawnBurst(a.group.position.x, 0.95, a.group.position.z, '#e0e0e0', 10);
    }

    function reactChaoToTap(chaoId, completedClasses) {
      var a = chaoActors.get(chaoId); if (!a) return false;
      if (a.cancelIdleAnim) a.cancelIdleAnim();
      var meta = chaoMetaById.get(chaoId);
      var belly = (meta && typeof meta.belly === 'number') ? meta.belly : 80;
      if (a.triggerClassReaction && Array.isArray(completedClasses) && completedClasses.length > 0) {
        var started = a.triggerClassReaction(completedClasses);
        if (started) {
          spawnBurst(a.group.position.x, 1.05, a.group.position.z, '#ff80ab', 8);
          return true;
        }
      }
      a.triggerHop(belly >= 80 ? 3.8 : 3.2);
      spawnBurst(a.group.position.x, 1.05, a.group.position.z, '#ff80ab', 8);
      return false;
    }

    function isDeliveryBusy() {
      return Boolean(activeHelper && activeHelper.isDeliveryBusy && activeHelper.isDeliveryBusy());
    }

    function getCrumbColor(kind, itemId) {
      if (kind !== 'fruit') return '#ffd54f';
      var def = lookupFruitDef(itemId);
      return (def && def.color) || '#f7c96e';
    }

    var pendingDeliveryAborts = new Map();

    function abortPendingDeliveryForChao(chaoId, reason) {
      if (!chaoId) return;
      var cb = pendingDeliveryAborts.get(chaoId);
      if (cb) {
        pendingDeliveryAborts.delete(chaoId);
        cb(reason || 'aborted');
      }
      if (activeHelper && activeHelper.cancelDeliveryForChao) {
        activeHelper.cancelDeliveryForChao(chaoId);
      }
    }

    function queueHelperDelivery(chaoId, kind, itemId, onComplete, sourceMeta, onAbort) {
      var crumbCol = getCrumbColor(kind, itemId);
      var onCrumb = kind === 'fruit' ? function (mx, my, mz) { spawnCrumbs(mx, my, mz, crumbCol); } : null;
      var abortFn = typeof onAbort === 'function' ? onAbort : null;
      var fireAbort = function (reason) {
        if (pendingDeliveryAborts.get(chaoId) === fireAbort) {
          pendingDeliveryAborts.delete(chaoId);
        }
        if (abortFn) {
          var fn = abortFn;
          abortFn = null;
          fn(reason);
        }
      };
      var deliverOpts = {
        itemId: itemId,
        sourceMeta: sourceMeta || { source: activeHelper ? 'helper' : 'player', helperId: activeHelper ? (activeHelper.id || null) : null },
        onConsume: function (meta) {
          if (pendingDeliveryAborts.get(chaoId) === fireAbort) {
            pendingDeliveryAborts.delete(chaoId);
          }
          abortFn = null;
          if (onComplete) onComplete(meta);
        },
      };
      if (!activeHelper || !activeHelper.queueDeliveryFromBin) {
        var directOpts = {
          itemId: itemId,
          sourceMeta: { source: 'player', helperId: null },
          onConsume: deliverOpts.onConsume,
        };
        var directActor = chaoActors.get(chaoId);
        var directOnCelebrate = function () {
          if (directActor) spawnBurst(directActor.group.position.x, 1.05, directActor.group.position.z, '#ffd54f', 16);
        };
        if (directActor && directActor.triggerUseItem) {
          var startedDirect = Boolean(directActor.triggerUseItem(kind, null, null, onCrumb, directOnCelebrate, directOpts));
          if (!startedDirect) fireAbort('direct_rejected');
          return startedDirect;
        }
        if (!directActor) {
          fireAbort('target_missing');
          return false;
        }
        if (onComplete) onComplete(directOpts.sourceMeta);
        return true;
      }
      if (activeHelper.isDeliveryBusy()) {
        return false;
      }
      pendingDeliveryAborts.set(chaoId, fireAbort);
      var queued = activeHelper.queueDeliveryFromBin(
        chaoId,
        kind,
        itemId,
        function (targetId, dKind, dItemId, tx, tz, hx, hz) {
          var targetActor = chaoActors.get(targetId);
          var dCrumbCol = getCrumbColor(dKind, dItemId);
          var dOnCrumb = dKind === 'fruit' ? function (mx, my, mz) { spawnCrumbs(mx, my, mz, dCrumbCol); } : null;
          var dOnCelebrate = function () {
            var a = chaoActors.get(targetId);
            var bx = a ? a.group.position.x : tx;
            var bz = a ? a.group.position.z : tz;
            spawnBurst(bx, 1.05, bz, '#ffd54f', 18);
          };
          var dOpts = {
            itemId: dItemId,
            sourceMeta: sourceMeta || { source: 'helper', helperId: (activeHelper && activeHelper.id) || null },
            onConsume: deliverOpts.onConsume,
          };
          if (targetActor) {
            if (targetActor.triggerUseItem) {
              var accepted = Boolean(targetActor.triggerUseItem(dKind, hx, hz, dOnCrumb, dOnCelebrate, dOpts));
              if (!accepted) {
                fireAbort('target_rejected');
                return;
              }
            } else {
              deliverOpts.onConsume(dOpts.sourceMeta);
            }
            spawnBurst(targetActor.group.position.x, 1.05, targetActor.group.position.z, dKind === 'fruit' ? '#ff80ab' : '#ffd54f', 10);
          } else {
            fireAbort('target_missing');
          }
        },
        function (targetId, hx, hz, dKind) {
          var targetActor = chaoActors.get(targetId);
          if (targetActor && targetActor.startHandoffFace) {
            targetActor.startHandoffFace(hx, hz, dKind);
          }
        },
        function (reason) {
          fireAbort(reason || 'helper_aborted');
        }
      );
      if (!queued) {
        pendingDeliveryAborts.delete(chaoId);
      }
      return queued;
    }

    function getScaledPanBounds(dist) {
      var aspect = (camera && Number.isFinite(camera.aspect) && camera.aspect > 0.1) ? camera.aspect : 1.0;
      var pitch = (Number.isFinite(CAMERA_PITCH_RAD) && CAMERA_PITCH_RAD > 0.05 && CAMERA_PITCH_RAD < 1.55)
        ? CAMERA_PITCH_RAD
        : THREE.MathUtils.degToRad(CAMERA_PITCH_DEG);
      return computeScaledPanBounds(dist, aspect, pitch, camTargetX, camTargetZ);
    }

    function sanitizeCameraState() {
      if (!Number.isFinite(currentDistance)) currentDistance = DEFAULT_ZOOM;
      if (!Number.isFinite(targetDistance)) targetDistance = DEFAULT_ZOOM;
      currentDistance = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, currentDistance));
      targetDistance = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetDistance));
      if (!Number.isFinite(camTargetX)) camTargetX = 0;
      if (!Number.isFinite(camTargetZ)) camTargetZ = -0.6;
      if (!Number.isFinite(panOffsetX)) panOffsetX = 0;
      if (!Number.isFinite(panOffsetZ)) panOffsetZ = 0;
      var scaled = getScaledPanBounds(currentDistance);
      panOffsetX = Math.max(scaled.minX, Math.min(scaled.maxX, panOffsetX));
      panOffsetZ = Math.max(scaled.minZ, Math.min(scaled.maxZ, panOffsetZ));
      if (!Number.isFinite(CAMERA_PITCH_RAD) || CAMERA_PITCH_RAD <= 0.05 || CAMERA_PITCH_RAD >= 1.55) {
        CAMERA_PITCH_RAD = THREE.MathUtils.degToRad(50);
      }
      if (!Number.isFinite(camera.near) || camera.near <= 0) camera.near = 0.5;
      if (!Number.isFinite(camera.far) || camera.far <= camera.near) camera.far = 100;
      if (!Number.isFinite(camera.up.x) || !Number.isFinite(camera.up.y) || !Number.isFinite(camera.up.z) || camera.up.lengthSq() < 0.001) {
        camera.up.set(0, 1, 0);
      }
      scene.visible = true;
    }

    function applyCamera(force) {
      sanitizeCameraState();
      var vw = canvasMount.clientWidth || window.innerWidth || 0;
      var vh = canvasMount.clientHeight || window.innerHeight || 0;
      if (
        !force &&
        Math.abs(currentDistance - lastCamDist) < 1e-5 &&
        Math.abs(panOffsetX - lastCamPanX) < 1e-5 &&
        Math.abs(panOffsetZ - lastCamPanZ) < 1e-5 &&
        vw === lastViewW &&
        vh === lastViewH
      ) {
        return;
      }
      var tx = camTargetX + panOffsetX;
      var tz = camTargetZ + panOffsetZ;
      var cy = currentDistance * Math.sin(CAMERA_PITCH_RAD);
      var cz = tz + currentDistance * Math.cos(CAMERA_PITCH_RAD);
      if (!Number.isFinite(tx) || !Number.isFinite(tz) || !Number.isFinite(cy) || !Number.isFinite(cz)) {
        currentDistance = DEFAULT_ZOOM;
        targetDistance = DEFAULT_ZOOM;
        panOffsetX = 0;
        panOffsetZ = 0;
        tx = camTargetX;
        tz = camTargetZ;
        cy = currentDistance * Math.sin(CAMERA_PITCH_RAD);
        cz = tz + currentDistance * Math.cos(CAMERA_PITCH_RAD);
      }
      camera.position.set(tx, cy, cz);
      if (Math.hypot(camera.position.x - tx, camera.position.y, camera.position.z - tz) < 0.01) {
        camera.position.set(tx, 16, tz + 14);
      }
      camera.lookAt(tx, 0, tz);
      lastCamDist = currentDistance;
      lastCamPanX = panOffsetX;
      lastCamPanZ = panOffsetZ;
      lastViewW = vw;
      lastViewH = vh;
    }

    function getZoomState() {
      return {
        distance: currentDistance,
        targetDistance: targetDistance,
        min: MIN_ZOOM,
        max: MAX_ZOOM,
        step: ZOOM_STEP,
        atMin: targetDistance <= MIN_ZOOM + 0.001,
        atMax: targetDistance >= MAX_ZOOM - 0.001,
      };
    }

    function notifyZoomChange() {
      if (callbacks && callbacks.onZoomChange) callbacks.onZoomChange(getZoomState());
    }

    function zoomIn() {
      targetDistance = Math.max(MIN_ZOOM, Math.round((targetDistance - ZOOM_STEP) * 10) / 10);
      notifyZoomChange();
      return getZoomState();
    }

    function zoomOut() {
      targetDistance = Math.min(MAX_ZOOM, Math.round((targetDistance + ZOOM_STEP) * 10) / 10);
      notifyZoomChange();
      return getZoomState();
    }

    function resize() {
      var w = canvasMount.clientWidth || window.innerWidth || 0;
      var h = canvasMount.clientHeight || window.innerHeight || 0;
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;
      if (!isGlLost()) {
        renderer.setSize(w, h, false);
      }
      camera.aspect = w / h;
      camera.fov = CAMERA_FOV;
      camTargetX = w >= 720 ? (w < 960 ? 2.15 : 1.75) : 0;
      camTargetZ = w >= 720 ? -0.6 : -0.5;
      camera.updateProjectionMatrix();
      applyCamera(true);
      notifyZoomChange();
    }

    function ensureHealthy() {
      scene.visible = true;
      sanitizeCameraState();
      resize();
      applyCamera(true);
      checkHeartbeat();
    }

    function onGardenContextLost(e) {
      if (e && e.preventDefault) e.preventDefault();
      contextLost = true;
    }

    function onGardenContextRestored() {
      contextLost = false;
      try {
        scene.traverse(function (obj) {
          if (obj && obj.material) {
            var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(function (m) {
              if (!m) return;
              if (m.map) m.map.needsUpdate = true;
              m.needsUpdate = true;
            });
          }
        });
      } catch {}
      ensureHealthy();
    }

    renderer.domElement.addEventListener('webglcontextlost', onGardenContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onGardenContextRestored, false);

    var raycaster = new THREE.Raycaster();
    var pointerNdc = new THREE.Vector2();
    var activePointerId = null;
    var tapStartX = 0;
    var tapStartY = 0;

    function getHit(clientX, clientY) {
      var rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      var hits = raycaster.intersectObjects(scene.children, true);
      for (var i = 0; i < hits.length; i++) {
        var obj = hits[i].object;
        if (obj && obj.visible === false) continue;
        var hiddenAncestor = false;
        var scan = obj;
        while (scan) {
          if (scan.visible === false) { hiddenAncestor = true; break; }
          scan = scan.parent;
        }
        if (hiddenAncestor) continue;
        while (obj) {
          if (obj.userData && obj.userData.kind && obj.userData.kind !== 'ground') {
            return obj.userData;
          }
          obj = obj.parent;
        }
      }
      return null;
    }

    // Lock camera pitch (50 deg), yaw (0 deg), orbit, pinch-zoom & wheel zoom;
    // allow smooth bounded 1-finger swipe-to-pan across the garden & rock footprint.
    var isPanning = false;
    var lastPanX = 0;
    var lastPanY = 0;
    var TAP_SLOP_PX = 22;
    renderer.domElement.style.touchAction = 'none';

    function safeReleaseCapture(el, pointerId) {
      try {
        if (el && typeof el.releasePointerCapture === 'function') {
          el.releasePointerCapture(pointerId);
        }
      } catch {}
    }

    function onPointerDown(e) {
      if (activePointerId !== null) return; // Ignore extra fingers / palm rests
      activePointerId = e.pointerId;
      tapStartX = e.clientX;
      tapStartY = e.clientY;
      lastPanX = e.clientX;
      lastPanY = e.clientY;
      isPanning = false;
      try {
        if (renderer.domElement.setPointerCapture) {
          renderer.domElement.setPointerCapture(e.pointerId);
        }
      } catch {}
    }

    function onPointerMove(e) {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      var moved = Math.hypot(e.clientX - tapStartX, e.clientY - tapStartY);
      if (!isPanning && moved > TAP_SLOP_PX) {
        isPanning = true;
      }
      if (!isPanning) return;
      var dx = e.clientX - lastPanX;
      var dy = e.clientY - lastPanY;
      lastPanX = e.clientX;
      lastPanY = e.clientY;
      var rect = renderer.domElement.getBoundingClientRect();
      var viewH = Math.max(1, rect.height || window.innerHeight);
      var worldPerPx = (2 * currentDistance * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV * 0.5))) / viewH;
      var scaled = getScaledPanBounds(currentDistance);
      panOffsetX = Math.max(scaled.minX, Math.min(scaled.maxX, panOffsetX - dx * worldPerPx));
      panOffsetZ = Math.max(scaled.minZ, Math.min(scaled.maxZ, panOffsetZ - (dy * worldPerPx) / Math.sin(CAMERA_PITCH_RAD)));
      applyCamera();
    }

    function onPointerUp(e) {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      safeReleaseCapture(renderer.domElement, e.pointerId);
      var wasPanning = isPanning;
      activePointerId = null;
      isPanning = false;
      if (wasPanning || Math.hypot(e.clientX - tapStartX, e.clientY - tapStartY) > TAP_SLOP_PX) return;
      var hit = getHit(e.clientX, e.clientY);
      if (hit && callbacks && callbacks.onWorldTap) {
        callbacks.onWorldTap(hit, e.clientX, e.clientY);
      }
    }

    function onPointerCancel(e) {
      if (e.pointerId === activePointerId) {
        safeReleaseCapture(renderer.domElement, e.pointerId);
        activePointerId = null;
        isPanning = false;
      }
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);

    function blockZoomEvent(e) { e.preventDefault(); }
    function blockMultiTouch(e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }
    renderer.domElement.addEventListener('wheel', blockZoomEvent, { passive: false });
    renderer.domElement.addEventListener('touchstart', blockMultiTouch, { passive: false });
    renderer.domElement.addEventListener('touchmove', blockMultiTouch, { passive: false });
    renderer.domElement.addEventListener('gesturestart', blockZoomEvent, { passive: false });
    renderer.domElement.addEventListener('gesturechange', blockZoomEvent, { passive: false });
    renderer.domElement.addEventListener('gestureend', blockZoomEvent, { passive: false });

    var running = true;
    var rafId = 0;
    var activeSync = null;
    var activeSyncGl = null;
    var tickScheduled = false;
    var elapsed = 0;
    var lastMs = performance.now();
    var lastTickMs = performance.now();
    var boardBeaconReady = false;

    function deleteActiveSync() {
      if (activeSync && activeSyncGl) {
        try { activeSyncGl.deleteSync(activeSync); } catch {}
      }
      activeSync = null;
      activeSyncGl = null;
    }

    function afterDraw(cb) {
      try {
        var gl = renderer.getContext();
        if (!gl || !gl.fenceSync || isGlLost()) {
          rafId = window.setTimeout(cb, 80);
          return;
        }
        var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          rafId = window.setTimeout(cb, 80);
          return;
        }
        activeSync = sync;
        activeSyncGl = gl;
        gl.flush();
        var polls = 0;
        function poll() {
          if (!running) { deleteActiveSync(); return; }
          polls += 1;
          try {
            if (isGlLost()) {
              deleteActiveSync();
              rafId = window.setTimeout(cb, 80);
              return;
            }
            var st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED && polls < 20) {
              rafId = window.setTimeout(poll, 5);
              return;
            }
          } catch {}
          deleteActiveSync();
          rafId = window.setTimeout(cb, 80);
        }
        rafId = window.setTimeout(poll, 5);
      } catch {
        deleteActiveSync();
        rafId = window.setTimeout(cb, 80);
      }
    }

    function scheduleNextTick() {
      if (!running || tickScheduled) return;
      tickScheduled = true;
      if (isSoftwareGl) {
        afterDraw(function () {
          tickScheduled = false;
          tick();
        });
      } else {
        rafId = window.requestAnimationFrame(function () {
          tickScheduled = false;
          tick();
        });
      }
    }

    function checkHeartbeat() {
      if (!running) return false;
      var gap = performance.now() - lastTickMs;
      if (!Number.isFinite(gap) || gap > 1200) {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
        deleteActiveSync();
        tickScheduled = false;
        lastMs = performance.now();
        scheduleNextTick();
        return true;
      }
      return false;
    }

    function separateActors(actorList) {
      // Chao-Chao separation (skip airborne/climbing Chao)
      for (var i = 0; i < actorList.length; i++) {
        var a = actorList[i];
        if (a.state.climbState) continue;
        for (var j = i + 1; j < actorList.length; j++) {
          var b = actorList[j];
          if (b.state.climbState) continue;
          var dx = b.group.position.x - a.group.position.x;
          var dz = b.group.position.z - a.group.position.z;
          var d = Math.hypot(dx, dz);
          var minSep = 0.88;
          if (d > 0.001 && d < minSep) {
            var push = (minSep - d) * 0.5;
            a.group.position.x -= (dx / d) * push;
            a.group.position.z -= (dz / d) * push;
            b.group.position.x += (dx / d) * push;
            b.group.position.z += (dz / d) * push;
          }
        }
      }
      // Helper-Chao separation so Sonic/helper never passes through a Chao!
      if (activeHelper) {
        var hp = activeHelper.group.position;
        for (var k = 0; k < actorList.length; k++) {
          var c = actorList[k];
          if (c.state.climbState) continue;
          var hdx = c.group.position.x - hp.x;
          var hdz = c.group.position.z - hp.z;
          var hd = Math.hypot(hdx, hdz);
          var minH = 0.96;
          if (hd > 0.001 && hd < minH) {
            var hpush = (minH - hd) * 0.55;
            c.group.position.x += (hdx / hd) * hpush;
            c.group.position.z += (hdz / hd) * hpush;
            hp.x -= (hdx / hd) * (minH - hd - hpush);
            hp.z -= (hdz / hd) * (minH - hd - hpush);
          }
        }
      }
      for (var ci = 0; ci < actorList.length; ci++) {
        if (!actorList[ci].state.climbState) clampOutsideActor(actorList[ci].group.position, 0.44);
      }
      if (activeHelper) clampOutsideActor(activeHelper.group.position, 0.48);
    }

    function clampOutsideActor(pos, bodyR) {
      for (var oi = 0; oi < OBSTACLES.length; oi++) {
        var ob = OBSTACLES[oi];
        var odx = pos.x - ob.x;
        var odz = pos.z - ob.z;
        var od = Math.hypot(odx, odz);
        var minR = ob.r + bodyR;
        if (od < minR) {
          if (od < 0.001) { odx = 1; odz = 0; od = 1; }
          if (ob.soft) {
            var sPush = Math.min(0.06, (minR - od) * 0.14);
            pos.x += (odx / od) * sPush;
            pos.z += (odz / od) * sPush;
          } else {
            pos.x = ob.x + (odx / od) * minR;
            pos.z = ob.z + (odz / od) * minR;
          }
        }
      }
      pos.x = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, pos.x));
      pos.z = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, pos.z));
    }

    function reportFrameError(label, err, nowMs) {
      if (nowMs - lastFrameErrorAt > 2000) {
        lastFrameErrorAt = nowMs;
        console.warn('Garden frame recovered from transient error (' + label + '):', err);
      }
    }

    function tick() {
      if (!running) return;
      var nowMs = performance.now();
      lastTickMs = nowMs;
      var rawDt = (nowMs - lastMs) / 1000;
      if (!Number.isFinite(rawDt)) rawDt = 0.016;
      var dt = Math.min(0.05, Math.max(0.001, rawDt));
      lastMs = nowMs;
      if (!isGlLost()) {
        elapsed = Number.isFinite(elapsed + dt) ? (elapsed + dt) : 0;

        var isGardenVisible = typeof document === 'undefined' || !document.hidden;
        var env = {
          obstacles: OBSTACLES,
          rock: ROCK_CFG,
          storagePos: STORAGE_POS,
          bounds: WORLD_BOUNDS,
          pond: POND_CFG,
          paused: !isGardenVisible,
          onClassFx: spawnClassFx,
        };
        var chaoPositions = [];
        var actorList = [];

        chaoActors.forEach(function (actor, id) {
          actorList.push(actor);
          var preX = actor.group.position.x;
          var preZ = actor.group.position.z;
          var cData = chaoMetaById.get(id) || {};
          var cBelly = typeof cData.belly === 'number' ? cData.belly : 85;
          var cMood = typeof cData.mood === 'number' ? cData.mood : 85;
          try {
            if (cocoonAnim && cocoonAnim.chaoId === id) {
              cocoonAnim.elapsed += dt;
              var p = Math.min(1, cocoonAnim.elapsed / Math.max(0.01, cocoonAnim.duration));
              actor.setCocoon(true, 'neutral', elapsed, p);
              if (p >= 1) {
                var done = cocoonAnim;
                cocoonAnim = null;
                actor.setCocoon(false);
                spawnBurst(actor.group.position.x, 1.1, actor.group.position.z, Catalog.ALIGNMENTS[done.alignment].aura, 20);
                if (done.onComplete) done.onComplete();
              }
            } else if (pendingEvoIds.has(id)) {
              // Anchored spoiler-free interactive cocoon until player taps it
              actor.setCocoon(true, 'neutral', elapsed, 0.25);
            } else {
              if (actor.setCocoon) actor.setCocoon(false);
              // Snack-Seeking AI (belly < 55): bias autonomous wander toward nearest bush or palm tree
              if (cBelly < 55 && !actor.state.eating && !actor.state.climbState && !actor.state.seekFruit && actor.state.aiState !== 'investigate') {
                var nearestBush = null;
                var nearestDist = Infinity;
                for (var nbi = 0; nbi < bushes.length; nbi++) {
                  var nb = bushes[nbi];
                  var nd = Math.hypot(nb.x - actor.group.position.x, nb.z - actor.group.position.z);
                  if (nd < nearestDist) { nearestDist = nd; nearestBush = nb; }
                }
                if (nearestBush) {
                  var cueCd = (snackCueCooldowns.get(id) || 0) - dt;
                  if (nearestDist > 1.55) {
                    var bSpot = clampToWalkable(nearestBush.x, nearestBush.z + 0.9, 0.45);
                    actor.state.targetX = bSpot.x;
                    actor.state.targetZ = bSpot.z;
                  } else if (cueCd <= 0 && actor.triggerHop) {
                    actor.triggerHop(1.9);
                    cueCd = 4.2;
                  }
                  snackCueCooldowns.set(id, cueCd);
                }
              }

              actor.update(dt, elapsed, id === selectedChaoId, function (sx, sz) {
                spawnRipple(sx, sz);
                if (callbacks && callbacks.onSplash) callbacks.onSplash();
              }, env);

              // Zoomies (belly >= 80): +15% walk speed multiplier, strictly re-clamped inside WORLD_BOUNDS & outside solid colliders
              if (cBelly >= 80 && !actor.state.eating && !actor.state.climbState) {
                var ddx = actor.group.position.x - preX;
                var ddz = actor.group.position.z - preZ;
                if (Math.hypot(ddx, ddz) > 0.0005 && Math.hypot(ddx, ddz) < 0.35) {
                  actor.group.position.x += ddx * 0.15;
                  actor.group.position.z += ddz * 0.15;
                  clampOutsideActor(actor.group.position, 0.44);
                }
              }

              // Happy Mood (mood >= 80): occasional subtle heart/sparkle particles while wandering
              if (cMood >= 80 && !actor.state.climbState) {
                var spT = (moodSparkleTimers.get(id) || (1.8 + Math.random() * 1.6)) - dt;
                if (spT <= 0) {
                  spawnBurst(actor.group.position.x, actor.group.position.y + 1.1, actor.group.position.z, Math.random() < 0.5 ? '#ff80ab' : '#fff176', 2);
                  spT = 2.6 + Math.random() * 2.0;
                }
                moodSparkleTimers.set(id, spT);
              }

              // Superstar (mood >= 85 && belly >= 85): occasional celebratory spin/hop/jump idle flair (no halo!)
              if (cMood >= 85 && cBelly >= 85 && !actor.state.eating && !actor.state.climbState && actor.state.aiState === 'idle') {
                var flT = (superstarFlairTimers.get(id) || (5.0 + Math.random() * 4.0)) - dt;
                if (flT <= 0 && actor.triggerCelebrate) {
                  actor.triggerCelebrate();
                  spawnBurst(actor.group.position.x, actor.group.position.y + 1.25, actor.group.position.z, '#ffd54f', 5);
                  flT = 9.0 + Math.random() * 6.0;
                }
                superstarFlairTimers.set(id, flT);
              }
            }

            // Follow Chao with heartReady flower ring
            var hRing = heartRings.get(id);
            if (hRing) {
              hRing.position.set(actor.group.position.x, 0.24 + Math.sin(elapsed * 3.0) * 0.04, actor.group.position.z);
              hRing.rotation.y += dt * 1.1;
            }
          } catch (actorErr) {
            reportFrameError('chao', actorErr, nowMs);
          }
          chaoPositions.push({ id: id, x: actor.group.position.x, z: actor.group.position.z });
        });

        try {
          if (activeHelper && !cocoonAnim) {
            // Coordinate unified FIFO animal pickup steering when activeHelper has no fruit delivery
            if (activeAnimalPickup && !activeHelper.isDeliveryBusy()) {
              var pk = activeAnimalPickup;
              if (pk.phase === 'surprise') {
                pk.timer -= dt;
                activeHelper.state.idleMode = null;
                activeHelper.state.idleTimer = 0;
                activeHelper.state.wanderX = activeHelper.group.position.x;
                activeHelper.state.wanderZ = activeHelper.group.position.z;
                activeHelper.group.rotation.y = Math.atan2(pk.tx - activeHelper.group.position.x, pk.tz - activeHelper.group.position.z);
                if (pk.timer <= 0) {
                  pk.phase = 'to_animal';
                  pk.timeout = 6.5;
                }
              } else if (pk.phase === 'to_animal') {
                pk.timeout -= dt;
                activeHelper.state.idleMode = null;
                activeHelper.state.idleTimer = 0;
                activeHelper.state.petCooldown = 22.0;
                activeHelper.state.wanderX = pk.tx;
                activeHelper.state.wanderZ = pk.tz;
                var dToAn = Math.hypot(activeHelper.group.position.x - pk.tx, activeHelper.group.position.z - pk.tz);
                if (dToAn <= 1.05 || pk.timeout <= 0) {
                  if (pk.mesh) {
                    disposeObjectTree(pk.mesh);
                    pk.mesh = null;
                  }
                  if (activeHelper.setCarriedAnimal) activeHelper.setCarriedAnimal(pk.animalId);
                  pk.phase = 'to_bin';
                  pk.timeout = 7.0;
                }
              } else if (pk.phase === 'to_bin') {
                pk.timeout -= dt;
                activeHelper.state.idleMode = null;
                activeHelper.state.idleTimer = 0;
                activeHelper.state.petCooldown = 22.0;
                var binStandoff = clampToWalkable(STORAGE_POS.x + 0.95, STORAGE_POS.z + 0.3, 0.45);
                activeHelper.state.wanderX = binStandoff.x;
                activeHelper.state.wanderZ = binStandoff.z;
                var dToBin = Math.hypot(activeHelper.group.position.x - STORAGE_POS.x, activeHelper.group.position.z - STORAGE_POS.z);
                if (dToBin <= 1.55 || pk.timeout <= 0) {
                  if (activeHelper.clearCarriedAnimal) activeHelper.clearCarriedAnimal();
                  binLidBounceTimer = 0.58;
                  spawnBurst(STORAGE_POS.x, 1.15, STORAGE_POS.z, '#ffd54f', 16);
                  var doneIdx = pendingAnimalPickups.indexOf(pk);
                  if (doneIdx >= 0) pendingAnimalPickups.splice(doneIdx, 1);
                  activeAnimalPickup = null;
                  depositAnimalRecord(pk);
                }
              }
            }
            activeHelper.update(dt, elapsed, chaoPositions, function (chaoId, helperDef, hx, hz) {
              spawnBurst(hx, 1.0, hz, helperDef.color || '#ffd54f', 10);
              var targetActor = chaoActors.get(chaoId);
              if (targetActor) targetActor.triggerHop(2.5);
              if (callbacks && callbacks.onHelperPet) callbacks.onHelperPet(chaoId, helperDef);
            }, env);
          }
        } catch (helperErr) {
          reportFrameError('helper', helperErr, nowMs);
        }

        try {
          separateActors(actorList);
        } catch (sepErr) {
          reportFrameError('separate', sepErr, nowMs);
        }

        try {
          var realNow = Date.now();
          eggMeshes.forEach(function (m, i) {
            var ready = Economy && Economy.isEggReadyToHatch ? Economy.isEggReadyToHatch(m.userData.eggData, realNow) : true;
            m.rotation.z = Math.sin(elapsed * (ready ? 4.2 : 2.2) + i) * (ready ? 0.12 : 0.05);
            if (m.userData.readyRing) {
              m.userData.readyRing.material.opacity = ready ? (0.48 + Math.sin(elapsed * 4.5 + i) * 0.3) : 0;
            }
          });

          trophyStar.rotation.y += dt * 1.4;
          trophyStar.position.y = 3.28 + Math.sin(elapsed * 2.4) * 0.12;
          binStar.visible = hasBinItems;
          if (hasBinItems) {
            binStar.rotation.y += dt * 2.2;
            binStar.position.y = 1.25 + Math.sin(elapsed * 3.8) * 0.1;
          }
          if (binLidBounceTimer > 0) {
            binLidBounceTimer = Math.max(0, binLidBounceTimer - dt);
            var lidP = Math.sin((binLidBounceTimer / 0.58) * Math.PI);
            binLid.position.y = 0.78 + lidP * 0.24;
            binLid.rotation.x = -lidP * 0.42;
          } else {
            binLid.position.y = 0.78;
            binLid.rotation.x = 0;
          }
          boardBeacon.visible = boardBeaconReady;
          if (boardBeaconReady) {
            boardBeacon.rotation.z += dt * 3.2;
            boardBeacon.position.y = 2.55 + Math.sin(elapsed * 4.5) * 0.15;
          }
        } catch (propErr) {
          reportFrameError('props', propErr, nowMs);
        }

        try {
          // Interactive fruit bushes & palm tree: regrow up to 2 fruits every 3-5 minutes of active play time
          var isVisible = typeof document === 'undefined' || !document.hidden;

          // Single shared 30-60s global discovery event scheduler (zero active spots on boot; equal 25% type odds)
          if (isVisible && !isDiscoveryEventBusy() && canSpawnDiscoveryCritter()) {
            globalDiscoveryTimer -= dt;
            if (globalDiscoveryTimer <= 0) {
              activateDiscoverySpot();
            }
          }

          for (var bi = 0; bi < bushes.length; bi++) {
            var b = bushes[bi];
            if (isVisible && b.fruits < b.maxFruits) {
              b.regrowTimer -= dt;
              if (b.regrowTimer <= 0) {
                b.fruits = Math.min(b.maxFruits, b.fruits + 1);
                b.regrowTimer = nextBushTimer();
                syncBushVisuals(b);
              }
            }
            if (b.hasAnimal && !b.investigating) {
              b.discoveryShakeTimer -= dt;
              if (b.discoveryShakeTimer <= 0) {
                b.discoveryShakeTimer = DISCOVERY_SHAKE_INTERVAL;
                b.shakeTimer = 0.46;
                b.shakeDuration = 0.46;
                spawnBurst(b.x, b.kind === 'palm_tree' ? (b.dropStartY || 2.1) : 0.72, b.z, b.kind === 'palm_tree' ? '#ffb74d' : '#81c784', 4);
              }
            }
            if (b.shakeTimer > 0) {
              b.shakeTimer = Math.max(0, b.shakeTimer - dt);
              var sDur = b.shakeDuration || 0.42;
              var shakeAmp = b.kind === 'palm_tree' ? 0.095 : 0.15;
              b.group.rotation.z = Math.sin(elapsed * 42) * shakeAmp * (b.shakeTimer / sDur);
            } else {
              b.group.rotation.z = 0;
            }
            if (b.sign) {
              var bReady = Boolean(b.hasAnimal && !b.investigating);
              b.sign.visible = bReady;
              if (bReady) {
                var bPulse = 0.94 + Math.sin(elapsed * 4.5 + bi * 1.1) * 0.1;
                b.sign.position.y = (b.signBaseY || 1.65) + Math.sin(elapsed * 4.0 + bi * 1.3) * 0.14;
                b.sign.scale.set(0.92 * bPulse, 0.92 * bPulse, 1);
              }
            }
          }

          // Animate dirt mounds ('power') & shimmering pond bubbles ('swim') + floating yellow "!"
          for (var mi = 0; mi < dirtMounds.length; mi++) {
            var dm = dirtMounds[mi];
            var dmVisible = Boolean(dm.hasAnimal || dm.investigating);
            dm.group.visible = dmVisible;
            if (dm.hitbox) dm.hitbox.visible = Boolean(dm.hasAnimal && !dm.investigating);
            if (dm.sign) {
              var dmSignVis = Boolean(dm.hasAnimal && !dm.investigating);
              dm.sign.visible = dmSignVis;
              if (dmSignVis) {
                var mPulse = 0.94 + Math.sin(elapsed * 4.6 + mi) * 0.1;
                dm.sign.position.y = (dm.signBaseY || 1.12) + Math.sin(elapsed * 4.2 + mi * 1.5) * 0.14;
                dm.sign.scale.set(0.92 * mPulse, 0.92 * mPulse, 1);
              }
            }
            if (dm.hasAnimal && !dm.investigating) {
              dm.discoveryShakeTimer -= dt;
              if (dm.discoveryShakeTimer <= 0) {
                dm.discoveryShakeTimer = DISCOVERY_SHAKE_INTERVAL;
                dm.shakeTimer = 0.46;
                dm.shakeDuration = 0.46;
                spawnBurst(dm.x, 0.25, dm.z, '#bcaaa4', 4);
              }
            }
            if (dmVisible) {
              dm.glowRing.material.opacity = 0.34 + Math.sin(elapsed * 3.4 + mi * 1.5) * 0.18;
              if (dm.shakeTimer > 0) {
                dm.shakeTimer = Math.max(0, dm.shakeTimer - dt);
                var dmDur = dm.shakeDuration || 0.46;
                dm.group.scale.setScalar(1 + Math.sin(elapsed * 48) * 0.09 * (dm.shakeTimer / dmDur));
              } else {
                dm.group.scale.setScalar(1);
              }
            }
          }
          for (var pbi = 0; pbi < pondBubbles.length; pbi++) {
            var pb = pondBubbles[pbi];
            var pbVisible = Boolean(pb.active && (pb.hasAnimal || pb.investigating));
            pb.group.visible = pbVisible;
            if (pb.hitbox) pb.hitbox.visible = Boolean(pbVisible && pb.hasAnimal && !pb.investigating);
            if (pb.sign) {
              var pbSignVis = Boolean(pbVisible && pb.hasAnimal && !pb.investigating);
              pb.sign.visible = pbSignVis;
              if (pbSignVis) {
                var pPulse = 0.94 + Math.sin(elapsed * 4.4 + pbi) * 0.1;
                pb.sign.position.y = (pb.signBaseY || 1.12) + Math.sin(elapsed * 4.0 + pbi * 1.2) * 0.14;
                pb.sign.scale.set(0.92 * pPulse, 0.92 * pPulse, 1);
              }
            }
            if (pbVisible) {
              pb.ring.scale.setScalar(0.92 + Math.sin(elapsed * 3.2) * 0.12);
              pb.ring.material.opacity = 0.48 + Math.sin(elapsed * 3.8) * 0.22;
              for (var subB = 0; subB < pb.bubbles.length; subB++) {
                var sb = pb.bubbles[subB];
                var bCy = ((elapsed * 0.75 + sb.phase) % 1);
                sb.mesh.position.y = 0.04 + bCy * 0.38;
                sb.mesh.scale.setScalar(0.7 + Math.sin(bCy * Math.PI) * 0.55);
                sb.mesh.material.opacity = Math.sin(bCy * Math.PI) * 0.85;
              }
            }
          }

          // Closest-Chao two-stage investigation ('walking' -> 'acting' 1.0s delay -> sparkle pop-out)
          for (var cii = critterInvestigations.length - 1; cii >= 0; cii--) {
            var ciRec = critterInvestigations[cii];
            var ciSpot = ciRec.spot;
            var ciActor = chaoActors.get(ciRec.chaoId);
            if (ciRec.phase !== 'acting') {
              ciRec.elapsed += dt;
              var arrived = !ciActor || Math.hypot(ciActor.group.position.x - ciRec.tx, ciActor.group.position.z - ciRec.tz) <= 1.05;
              if (arrived || ciRec.elapsed >= ciRec.timeout) {
                ciRec.phase = 'acting';
                ciRec.revealTimer = 1.0;
                ciRec.revealDuration = 1.0;
                ciRec.fxTimer = 0.32;
                // Keep Chao anchored facing the spot during the 1.0s action
                if (ciActor && !ciActor.state.eating && !ciActor.state.climbState) {
                  ciActor.state.targetX = ciActor.group.position.x;
                  ciActor.state.targetZ = ciActor.group.position.z;
                  ciActor.state.aiState = 'investigate';
                  ciActor.state.wanderTimer = 1.5;
                  if (ciSpot) {
                    ciActor.group.rotation.y = Math.atan2(ciSpot.x - ciActor.group.position.x, ciSpot.z - ciActor.group.position.z);
                  }
                }
                if (ciSpot) {
                  if (ciSpot.kind === 'pond_bubble') {
                    if (ciActor && ciActor.triggerHop) ciActor.triggerHop(2.6);
                    spawnPondRipples(ciSpot.x, ciSpot.z);
                  } else if (ciSpot.kind === 'dirt_mound') {
                    ciSpot.shakeTimer = 1.0;
                    ciSpot.shakeDuration = 1.0;
                    if (ciActor && ciActor.triggerHop) ciActor.triggerHop(2.5);
                    spawnBurst(ciSpot.x, 0.28, ciSpot.z, '#bcaaa4', 8);
                  } else {
                    // bush or palm_tree
                    ciSpot.shakeTimer = 1.0;
                    ciSpot.shakeDuration = 1.0;
                    if (ciActor && ciActor.triggerHop) ciActor.triggerHop(2.6);
                    spawnBurst(ciSpot.x, ciSpot.kind === 'palm_tree' ? (ciSpot.dropStartY || 2.1) : 0.78, ciSpot.z, ciSpot.kind === 'palm_tree' ? '#ffb74d' : '#81c784', 7);
                  }
                }
              }
            } else {
              // Stage 2: 'acting' — hold spot visible & non-tappable while Chao interacts for 1.0s
              ciRec.revealTimer -= dt;
              ciRec.fxTimer -= dt;
              if (ciActor && !ciActor.state.eating && !ciActor.state.climbState) {
                ciActor.state.targetX = ciActor.group.position.x;
                ciActor.state.targetZ = ciActor.group.position.z;
                ciActor.state.wanderTimer = Math.max(ciActor.state.wanderTimer || 0, 0.8);
                if (ciSpot) {
                  ciActor.group.rotation.y = Math.atan2(ciSpot.x - ciActor.group.position.x, ciSpot.z - ciActor.group.position.z);
                }
              }
              if (ciSpot && ciRec.fxTimer <= 0 && ciRec.revealTimer > 0.12) {
                ciRec.fxTimer = 0.34;
                if (ciSpot.kind === 'pond_bubble') {
                  spawnPondRipples(ciSpot.x, ciSpot.z);
                } else if (ciSpot.kind === 'dirt_mound') {
                  spawnBurst(ciSpot.x, 0.26, ciSpot.z, '#bcaaa4', 4);
                } else {
                  spawnBurst(ciSpot.x, ciSpot.kind === 'palm_tree' ? (ciSpot.dropStartY || 2.1) : 0.78, ciSpot.z, ciSpot.kind === 'palm_tree' ? '#ffb74d' : '#81c784', 4);
                }
              }
              if (ciRec.revealTimer <= 0) {
                critterInvestigations.splice(cii, 1);
                if (ciSpot) {
                  ciSpot.investigating = false;
                  if (ciSpot.kind === 'dirt_mound') {
                    ciSpot.group.visible = false;
                    if (ciSpot.hitbox) ciSpot.hitbox.visible = false;
                    if (ciSpot.sign) ciSpot.sign.visible = false;
                  } else if (ciSpot.kind === 'pond_bubble') {
                    ciSpot.active = false;
                    ciSpot.group.visible = false;
                    if (ciSpot.hitbox) ciSpot.hitbox.visible = false;
                    if (ciSpot.sign) ciSpot.sign.visible = false;
                  }
                }
                if (ciActor && !ciActor.state.eating && !ciActor.state.climbState) {
                  ciActor.state.aiState = 'idle';
                  ciActor.state.wanderTimer = 1.2;
                }
                if (ciSpot) {
                  var sparkleY = ciSpot.kind === 'pond_bubble' ? 0.42 : (ciSpot.dropStartY || 0.58);
                  spawnSparkleBurst(ciSpot.x, sparkleY, ciSpot.z);
                  spawnCritterFromSpot(ciSpot, ciRec.stat, ciRec.source, ciSpot.x, ciSpot.dropStartY || 0.55, ciSpot.z);
                }
              }
            }
          }

          // Animate tossed bush/palm fruits in parabolic arc & assign to idle/non-eating Chao
          for (var dfi = droppedFruits.length - 1; dfi >= 0; dfi--) {
            var df = droppedFruits[dfi];
            if (df.consumed) {
              droppedFruits.splice(dfi, 1);
              continue;
            }
            var targetLandY = typeof df.landY === 'number' ? df.landY : 0.16;
            if (!df.landed) {
              df.elapsed += dt;
              var fp = Math.min(1, df.elapsed / Math.max(0.01, df.duration));
              df.mesh.position.set(
                df.sx + (df.tx - df.sx) * fp,
                df.sy * (1 - fp) + targetLandY * fp + Math.sin(fp * Math.PI) * 1.15,
                df.sz + (df.tz - df.sz) * fp
              );
              df.mesh.rotation.y += dt * 4.5;
              if (fp >= 1) {
                df.landed = true;
                df.mesh.position.set(df.tx, targetLandY, df.tz);
              }
            } else {
              df.mesh.position.y = targetLandY + Math.sin(elapsed * 4 + dfi) * 0.03;
            }
          }
          assignDroppedFruitsToChao();
        } catch (fruitErr) {
          reportFrameError('fruits', fruitErr, nowMs);
        }

        try {
          var isVisBalloon = typeof document === 'undefined' || !document.hidden;
          // Random floating balloon animal spawner (independent 45-90s active garden play timer)
          if (isVisBalloon && !activeBalloon) {
            balloonSpawnTimer -= dt;
            if (balloonSpawnTimer <= 0) {
              var spawned = spawnBalloon();
              if (!spawned) resetBalloonTimer();
            }
          }
          if (activeBalloon && !activeBalloon.claimed) {
            activeBalloon.elapsed += dt;
            var bp = activeBalloon.elapsed / Math.max(1, activeBalloon.duration);
            if (bp >= 1) {
              clearBalloon(true);
              resetBalloonTimer();
            } else {
              activeBalloon.group.position.x = activeBalloon.startX + (activeBalloon.endX - activeBalloon.startX) * bp;
              activeBalloon.group.position.y = activeBalloon.baseY + Math.sin(elapsed * 1.4 + activeBalloon.phase) * 0.32;
              activeBalloon.group.position.z = activeBalloon.baseZ + Math.sin(bp * Math.PI * 2 + activeBalloon.phase) * 0.9;
              activeBalloon.stringPivot.rotation.z = Math.sin(elapsed * 2.2 + activeBalloon.phase) * 0.18;
              activeBalloon.balloonBody.rotation.z = Math.sin(elapsed * 1.5 + activeBalloon.phase) * 0.07;
            }
          }

          // Unified FIFO animal pickup & deposit queue (landmarks + balloons)
          for (var pki = pendingAnimalPickups.length - 1; pki >= 0; pki--) {
            var pRec = pendingAnimalPickups[pki];
            if (pRec.phase === 'arc') {
              pRec.elapsed += dt;
              var ap = Math.min(1, pRec.elapsed / Math.max(0.01, pRec.duration));
              if (pRec.mesh) {
                pRec.mesh.position.set(
                  pRec.sx + (pRec.tx - pRec.sx) * ap,
                  pRec.sy * (1 - ap) + 0.18 * ap + Math.sin(ap * Math.PI) * 0.55,
                  pRec.sz + (pRec.tz - pRec.sz) * ap
                );
                pRec.mesh.rotation.y += dt * 3.0;
              }
              if (ap >= 1) {
                pRec.landed = true;
                if (pRec.mesh) pRec.mesh.position.set(pRec.tx, 0.18, pRec.tz);
                pRec.phase = 'waiting';
              }
            } else if (pRec.phase === 'waiting' && pRec.mesh) {
              pRec.mesh.position.y = 0.18 + Math.sin(elapsed * 4.5 + pki) * 0.03;
            } else if (pRec.phase === 'direct_bin') {
              pRec.elapsed += dt;
              var dp = Math.min(1, pRec.elapsed / Math.max(0.01, pRec.duration));
              if (pRec.mesh) {
                pRec.mesh.position.set(
                  pRec.sx + (STORAGE_POS.x - pRec.sx) * dp,
                  pRec.sy * (1 - dp) + 0.85 * dp + Math.sin(dp * Math.PI) * 1.15,
                  pRec.sz + (STORAGE_POS.z - pRec.sz) * dp
                );
                pRec.mesh.rotation.y += dt * 4.0;
              }
              if (dp >= 1) {
                binLidBounceTimer = 0.58;
                spawnBurst(STORAGE_POS.x, 1.15, STORAGE_POS.z, '#ffd54f', 14);
                pendingAnimalPickups.splice(pki, 1);
                depositAnimalRecord(pRec);
              }
            }
          }

          // Start head of FIFO queue when helper is free (or arc directly to bin if no helper is loaded)
          if (!activeAnimalPickup) {
            var nextWaiting = null;
            for (var wi = 0; wi < pendingAnimalPickups.length; wi++) {
              if (pendingAnimalPickups[wi].phase === 'waiting') {
                nextWaiting = pendingAnimalPickups[wi];
                break;
              }
            }
            if (nextWaiting) {
              if (activeHelper && !activeHelper.isDeliveryBusy()) {
                activeAnimalPickup = nextWaiting;
                if (nextWaiting.skipSurprise) {
                  nextWaiting.phase = 'to_animal';
                  nextWaiting.timeout = 6.5;
                } else {
                  nextWaiting.phase = 'surprise';
                  nextWaiting.timer = 0.75;
                  activeHelper.group.rotation.y = Math.atan2(
                    nextWaiting.tx - activeHelper.group.position.x,
                    nextWaiting.tz - activeHelper.group.position.z
                  );
                  if (activeHelper.triggerSurprised) activeHelper.triggerSurprised(0.75);
                }
              } else if (!activeHelper) {
                nextWaiting.phase = 'direct_bin';
                nextWaiting.sx = nextWaiting.tx;
                nextWaiting.sy = 0.25;
                nextWaiting.sz = nextWaiting.tz;
                nextWaiting.elapsed = 0;
                nextWaiting.duration = 0.82;
              }
            }
          }

          // Animate temporary helper pop VFX & dispose cleanly on finish
          for (var vi = popVfxList.length - 1; vi >= 0; vi--) {
            var vfx = popVfxList[vi];
            vfx.elapsed += dt;
            var vp = Math.min(1, vfx.elapsed / Math.max(0.01, vfx.duration));
            if (vfx.update) vfx.update(vfx, vp);
            if (vp >= 1) {
              disposeObjectTree(vfx.mesh);
              popVfxList.splice(vi, 1);
            }
          }
        } catch (balloonErr) {
          reportFrameError('balloon', balloonErr, nowMs);
        }

        try {
          for (var i = particles.length - 1; i >= 0; i--) {
            var p = particles[i];
            p.life -= dt;
            if (p.life <= 0) {
              scene.remove(p.mesh); p.mesh.material.dispose(); particles.splice(i, 1);
            } else {
              var pGrav = typeof p.gravity === 'number' ? p.gravity : 5.8;
              p.vy -= pGrav * dt;
              p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
              p.mesh.material.opacity = p.life / p.maxLife;
            }
          }
          for (var r = ripples.length - 1; r >= 0; r--) {
            var rp = ripples[r];
            if (rp.delay && rp.delay > 0) {
              rp.delay -= dt;
              if (rp.delay <= 0) rp.mesh.visible = true;
              continue;
            }
            rp.life -= dt;
            if (rp.life <= 0) {
              scene.remove(rp.mesh); rp.mesh.material.dispose(); ripples.splice(r, 1);
            } else {
              var prog = 1 - rp.life / rp.maxLife;
              rp.mesh.scale.setScalar(1 + prog * (rp.maxScale || 2.8));
              rp.mesh.material.opacity = (1 - prog) * (rp.baseOpacity || 0.65);
            }
          }
        } catch (fxErr) {
          reportFrameError('particles', fxErr, nowMs);
        }

        try {
          // Smoothly lerp camera zoom distance along the locked 50-degree pitch vector
          if (Math.abs(targetDistance - currentDistance) > 0.001) {
            currentDistance += (targetDistance - currentDistance) * Math.min(1, dt * 8.5);
            if (Math.abs(targetDistance - currentDistance) < 0.001) currentDistance = targetDistance;
          } else {
            currentDistance = targetDistance;
          }
          applyCamera();
          renderer.render(scene, camera);
        } catch (renderErr) {
          reportFrameError('render', renderErr, nowMs);
        }
      }
      scheduleNextTick();
    }

    resize();
    window.addEventListener('resize', resize);
    tick();

    return {
      isSoftwareGl: isSoftwareGl,
      resize: resize,
      ensureHealthy: ensureHealthy,
      checkHeartbeat: checkHeartbeat,
      isContextLost: isGlLost,
      syncChao: syncChao,
      celebrateChao: celebrateChao,
      hopChao: hopChao,
      bonkChao: bonkChao,
      reactChaoToTap: reactChaoToTap,
      isDeliveryBusy: isDeliveryBusy,
      queueHelperDelivery: queueHelperDelivery,
      abortPendingDeliveryForChao: abortPendingDeliveryForChao,
      triggerEvolutionCocoon: triggerEvolutionCocoon,
      zoomIn: zoomIn,
      zoomOut: zoomOut,
      getZoomState: getZoomState,
      getCameraState: function () {
        return {
          fov: camera.fov,
          pitchDeg: 50,
          yawDeg: 0,
          position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          target: { x: camTargetX + panOffsetX, y: 0, z: camTargetZ + panOffsetZ },
          pan: { x: panOffsetX, z: panOffsetZ },
          zoom: getZoomState(),
        };
      },
      getRockInfo: function () {
        return {
          x: ROCK_CFG.x,
          z: ROCK_CFG.z,
          baseR: ROCK_CFG.baseR,
          topY: ROCK_CFG.topY,
          topX: ROCK_CFG.topX,
          topZ: ROCK_CFG.topZ,
          entryDirX: ROCK_CFG.entryDirX,
          entryDirZ: ROCK_CFG.entryDirZ,
          glideLandX: ROCK_CFG.glideLandX,
          glideLandZ: ROCK_CFG.glideLandZ,
          surfaceRadiusAtY: ROCK_CFG.surfaceRadiusAtY,
          raycastOuterRadius: ROCK_CFG.raycastOuterRadius,
        };
      },
      getActorStates: function () {
        var out = [];
        chaoActors.forEach(function (a, id) {
          out.push({
            id: id,
            x: a.group.position.x,
            y: a.group.position.y,
            z: a.group.position.z,
            yaw: a.group.rotation.y,
            aiState: a.state.aiState,
            climbState: a.state.climbState,
            eating: a.state.eating ? {
              elapsed: a.state.eating.elapsed,
              duration: a.state.eating.duration,
              lastBite: a.state.eating.lastBite,
              fruitId: a.state.eating.fruitId,
              berryVisible: Boolean(a.eatMount && a.eatMount.visible),
              berryScale: a.eatMount ? a.eatMount.scale.x : 0,
            } : null,
            eatTimer: a.state.eatTimer,
            currentMode: a.state.currentMode,
            idleAnim: a.state.idleAnim ? {
              id: a.state.idleAnim.id,
              elapsed: a.state.idleAnim.elapsed,
              duration: a.state.idleAnim.duration,
            } : null,
          });
        });
        return out;
      },
      setBoardBeaconReady: function (ready) { boardBeaconReady = Boolean(ready); },
      spawnBalloon: spawnBalloon,
      popBalloon: popBalloon,
      triggerHelperWave: triggerHelperWave,
      tapLandmark: tapLandmark,
      getBalloonState: function () {
        if (!activeBalloon) return { active: false, spawnTimer: balloonSpawnTimer };
        return {
          active: true,
          claimed: activeBalloon.claimed,
          animalId: activeBalloon.animalId,
          colorHex: activeBalloon.colorHex,
          multicolor: activeBalloon.multicolor,
          x: activeBalloon.group.position.x,
          y: activeBalloon.group.position.y,
          z: activeBalloon.group.position.z,
          elapsed: activeBalloon.elapsed,
          duration: activeBalloon.duration,
        };
      },
      spawnHeartBurst: spawnHeartBurst,
      triggerEggLaidVfx: triggerEggLaidVfx,
      triggerTummyFullVfx: triggerTummyFullVfx,
      flushPendingAnimalDeposits: flushPendingAnimalDeposits,
      getScaledPanBounds: getScaledPanBounds,
      getPendingAnimalCount: function () { return pendingAnimalPickups.length; },
      getHeartReadyChaoIds: function () { return Array.from(heartRings.keys()); },
      getSuperstarChaoIds: function () {
        var ids = [];
        chaoMetaById.forEach(function (meta, cid) {
          if (meta && meta.mood >= 85 && meta.belly >= 85) ids.push(cid);
        });
        return ids;
      },
      activateDiscoverySpot: activateDiscoverySpot,
      getDiscoveryState: function () {
        return {
          globalTimer: globalDiscoveryTimer,
          activeSpot: activeDiscoverySpot ? {
            kind: activeDiscoverySpot.kind,
            index: activeDiscoverySpot.index,
            hasAnimal: Boolean(activeDiscoverySpot.hasAnimal),
            investigating: Boolean(activeDiscoverySpot.investigating),
          } : null,
          nestPos: { x: NEST_POS.x, z: NEST_POS.z },
          storagePos: { x: STORAGE_POS.x, z: STORAGE_POS.z },
          palmPos: { x: PALM_TREE_CFG.x, z: PALM_TREE_CFG.z },
          dirtMounds: dirtMounds.map(function (m) {
            return {
              index: m.index,
              x: m.x,
              z: m.z,
              hasAnimal: Boolean(m.hasAnimal),
              investigating: Boolean(m.investigating),
              visible: Boolean(m.group && m.group.visible),
              hitboxVisible: Boolean(m.hitbox && m.hitbox.visible),
              signVisible: Boolean(m.sign && m.sign.visible),
              shakeTimer: m.shakeTimer || 0,
            };
          }),
          pondBubbles: pondBubbles.map(function (pb) {
            return {
              index: pb.index,
              x: pb.x,
              z: pb.z,
              active: Boolean(pb.active),
              hasAnimal: Boolean(pb.hasAnimal),
              investigating: Boolean(pb.investigating),
              visible: Boolean(pb.group && pb.group.visible),
              hitboxVisible: Boolean(pb.hitbox && pb.hitbox.visible),
              signVisible: Boolean(pb.sign && pb.sign.visible),
            };
          }),
          investigations: critterInvestigations.length,
          investigationPhases: critterInvestigations.map(function (ci) {
            return {
              source: ci.source,
              phase: ci.phase || 'walking',
              revealTimer: ci.revealTimer || 0,
            };
          }),
          pendingPickups: pendingAnimalPickups.length,
        };
      },
      getBushStates: function () {
        return bushes.map(function (b) {
          return {
            index: b.index,
            kind: b.kind || 'bush',
            x: b.x,
            z: b.z,
            fruitId: b.fruitId,
            fruitScale: b.fruitScale || 1.0,
            fruits: b.fruits,
            maxFruits: b.maxFruits,
            regrowTimer: b.regrowTimer,
            hasAnimal: Boolean(b.hasAnimal),
            investigating: Boolean(b.investigating),
            signVisible: Boolean(b.sign && b.sign.visible),
            shakeTimer: b.shakeTimer || 0,
            discoveryShakeTimer: b.discoveryShakeTimer || 0,
          };
        });
      },
      getDroppedFruitCount: function () { return droppedFruits.length; },
      hitTest: getHit,
      dispose: function () {
        running = false;
        tickScheduled = false;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
        deleteActiveSync();
        window.removeEventListener('resize', resize);
        try {
          renderer.domElement.removeEventListener('webglcontextlost', onGardenContextLost, false);
          renderer.domElement.removeEventListener('webglcontextrestored', onGardenContextRestored, false);
        } catch {}
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
        renderer.domElement.removeEventListener('wheel', blockZoomEvent);
        renderer.domElement.removeEventListener('touchstart', blockMultiTouch);
        renderer.domElement.removeEventListener('touchmove', blockMultiTouch);
        renderer.domElement.removeEventListener('gesturestart', blockZoomEvent);
        renderer.domElement.removeEventListener('gesturechange', blockZoomEvent);
        renderer.domElement.removeEventListener('gestureend', blockZoomEvent);
        clearBalloon(true);
        clearPopVfx();
        flushPendingAnimalDeposits({ silent: true, skipVisuals: true });
        droppedFruits.forEach(function (df) { disposeObjectTree(df.mesh); });
        droppedFruits = [];
        dirtMounds.forEach(function (dm) { disposeObjectTree(dm.group); });
        dirtMounds = [];
        pondBubbles.forEach(function (pb) { disposeObjectTree(pb.group); });
        pondBubbles = [];
        if (discoverySignMat && discoverySignMat.dispose) { discoverySignMat.dispose(); discoverySignMat = null; }
        if (discoverySignTex && discoverySignTex.dispose) { discoverySignTex.dispose(); discoverySignTex = null; }
        heartRings.forEach(function (hr) { disposeObjectTree(hr); });
        heartRings.clear();
        if (activeHelper && activeHelper.dispose) activeHelper.dispose();
        chaoActors.forEach(function (a) { if (a && a.dispose) a.dispose(); });
        renderer.dispose();
      },
    };
  }

  function computeScaledPanBounds(dist, aspect, pitchRad, baseX, baseZ) {
    var minZoom = 8;
    var maxZoom = 26;
    var defaultZoom = 21.5;
    var fovDeg = 45;
    var d = Number.isFinite(dist) ? Math.max(minZoom, Math.min(maxZoom, dist)) : defaultZoom;
    var asp = (Number.isFinite(aspect) && aspect > 0.1) ? aspect : 1.0;
    var pitch = (Number.isFinite(pitchRad) && pitchRad > 0.05 && pitchRad < 1.55)
      ? pitchRad
      : (50 * Math.PI) / 180;
    var halfViewH = d * Math.tan((fovDeg * 0.5) * Math.PI / 180);
    var halfViewW = halfViewH * asp;
    var halfGroundZ = halfViewH / Math.sin(pitch);
    // Symmetric world target limits derived from garden footprint + rock margin so portrait & desktop
    // can ALWAYS pan smoothly to view and tap ROCK_CFG (x: -6.85 +/- 1.38, z: 5.1 +/- 1.38) with zero void
    var targetLimitX = Math.max(5.5, Math.min(9.5, 11.4 - halfViewW * 0.52));
    var targetLimitZ = Math.max(4.8, Math.min(8.5, 11.0 - halfGroundZ * 0.42));
    var bx = Number.isFinite(baseX) ? baseX : 0;
    var bz = Number.isFinite(baseZ) ? baseZ : -0.5;
    return {
      minX: -targetLimitX - bx,
      maxX: targetLimitX - bx,
      minZ: -targetLimitZ - bz,
      maxZ: targetLimitZ - bz,
      halfViewW: halfViewW,
      halfGroundZ: halfGroundZ,
      targetLimitX: targetLimitX,
      targetLimitZ: targetLimitZ,
    };
  }

  var DISCOVERY_TYPES = ['palm_tree', 'pond_bubble', 'dirt_mound', 'bush'];

  function pickNextDiscoverySpot(pools, rngFn, forcedType, forcedIndex) {
    var rng = typeof rngFn === 'function' ? rngFn : Math.random;
    var type = forcedType;
    if (!type || !pools || !Array.isArray(pools[type]) || pools[type].length === 0) {
      var validTypes = DISCOVERY_TYPES.filter(function (t) {
        return pools && Array.isArray(pools[t]) && pools[t].length > 0;
      });
      if (validTypes.length === 0) return null;
      type = validTypes[Math.floor(rng() * validTypes.length) % validTypes.length];
    }
    var list = pools[type];
    var idx = (typeof forcedIndex === 'number' && forcedIndex >= 0 && forcedIndex < list.length)
      ? forcedIndex
      : (Math.floor(rng() * list.length) % list.length);
    return list[idx] || null;
  }

  var gardenApi = {
    createGardenScene: createGardenScene,
    detectSoftwareGl: detectSoftwareGl,
    getScaledPanBounds: computeScaledPanBounds,
    computeScaledPanBounds: computeScaledPanBounds,
    DISCOVERY_TYPES: DISCOVERY_TYPES,
    pickNextDiscoverySpot: pickNextDiscoverySpot,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = gardenApi;
  root.ChaoPlayGarden = gardenApi;
})(typeof window !== 'undefined' ? window : globalThis);

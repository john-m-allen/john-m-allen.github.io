/* Chao Play — Mini 3D Scenes: Face-On Doctor Clinic (Animated!), Close-Up Welcome Hatch Preview & Live Job Dioramas */
(function (root) {
  'use strict';

  var ModelLoader = root.ChaoPlayModelLoader;
  var Garden = root.ChaoPlayGarden;

  function detectSoftware() {
    try {
      if (Garden && Garden.detectSoftwareGl) return Garden.detectSoftwareGl();
      var p = document.createElement('canvas');
      var gl = p.getContext('webgl2') || p.getContext('webgl');
      if (!gl) return { noWebgl: true, isSoftwareGl: true };
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return {
        noWebgl: false,
        isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
      };
    } catch {
      return { noWebgl: true, isSoftwareGl: true };
    }
  }

  function makeStd(color, roughness, metalness, emissive, emissiveIntensity) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness !== undefined ? roughness : 0.78,
      metalness: metalness !== undefined ? metalness : 0.06,
      emissive: emissive !== undefined ? emissive : 0x000000,
      emissiveIntensity: emissiveIntensity || 0,
    });
  }

  function disposeMiniRenderer(renderer) {
    if (!renderer) return;
    try { renderer.dispose(); } catch {}
    try {
      if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss();
    } catch {}
  }

  function createMiniRenderer(mountEl, isSoftwareGl, bgHex) {
    var renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'default', alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = false;
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    var state = { lost: false };
    var onLost = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      state.lost = true;
    };
    var onRestored = function () {
      state.lost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored, false);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(bgHex || '#e3f2fd');
    var hemi = new THREE.HemisphereLight(0xffffff, 0x8fa3ad, 1.35);
    hemi.position.set(0, 6, 0); scene.add(hemi);
    var key = new THREE.DirectionalLight(0xfff8e1, 1.3);
    key.position.set(2.5, 4.5, 4.2); scene.add(key);
    var rim = new THREE.DirectionalLight(0xb3e5fc, 0.55);
    rim.position.set(-3.0, 2.5, -2.5); scene.add(rim);
    return {
      renderer: renderer,
      scene: scene,
      isLost: function () {
        if (state.lost) return true;
        try {
          var gl = renderer.getContext();
          return Boolean(gl && typeof gl.isContextLost === 'function' && gl.isContextLost());
        } catch { return true; }
      },
      disposeRenderer: function () {
        try {
          renderer.domElement.removeEventListener('webglcontextlost', onLost, false);
          renderer.domElement.removeEventListener('webglcontextrestored', onRestored, false);
        } catch {}
        disposeMiniRenderer(renderer);
      },
    };
  }

  function attachPacedLoop(renderer, isSoftwareGl, onFrame, isLostFn) {
    var running = true;
    var rafId = 0;
    var activeSync = null;
    var activeGl = null;
    var lastMs = performance.now();
    var elapsed = 0;

    function deleteActiveSync() {
      if (activeSync && activeGl) {
        try { activeGl.deleteSync(activeSync); } catch {}
      }
      activeSync = null;
      activeGl = null;
    }

    function afterDraw(cb) {
      try {
        var gl = renderer.getContext();
        if (!gl || !gl.fenceSync || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
          rafId = window.setTimeout(cb, 90);
          return;
        }
        var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          rafId = window.setTimeout(cb, 90);
          return;
        }
        activeSync = sync;
        activeGl = gl;
        gl.flush();
        var polls = 0;
        function poll() {
          if (!running) { deleteActiveSync(); return; }
          polls += 1;
          try {
            if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
              deleteActiveSync();
              rafId = window.setTimeout(cb, 90);
              return;
            }
            var st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED && polls < 20) {
              rafId = window.setTimeout(poll, 6);
              return;
            }
          } catch {}
          deleteActiveSync();
          rafId = window.setTimeout(cb, 90);
        }
        rafId = window.setTimeout(poll, 6);
      } catch {
        deleteActiveSync();
        rafId = window.setTimeout(cb, 90);
      }
    }

    function step() {
      if (!running) return;
      var nowMs = performance.now();
      var dt = (nowMs - lastMs) / 1000;
      if (!Number.isFinite(dt)) dt = 0.016;
      dt = Math.min(0.05, Math.max(0.001, dt));
      lastMs = nowMs;
      if (!(isLostFn && isLostFn())) {
        elapsed = Number.isFinite(elapsed + dt) ? (elapsed + dt) : 0;
        try {
          onFrame(dt, elapsed);
        } catch (err) {
          console.warn('MiniScene frame error:', err);
        }
      }
      if (!running) return;
      if (isSoftwareGl) afterDraw(step);
      else rafId = window.requestAnimationFrame(step);
    }

    step();
    return function stop() {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      deleteActiveSync();
    };
  }

  // ---- 1. Doctor Clinic Live 3D Face-On Preview (Supports Interactive Idle Animations!) ----
  function createDoctorPreview(mountEl, chaoData, initialAnimMode) {
    if (!mountEl || !chaoData || typeof THREE === 'undefined' || !ModelLoader) return null;
    var probe = detectSoftware();
    if (probe.noWebgl) return null;

    var ctx = createMiniRenderer(mountEl, probe.isSoftwareGl, '#dff3ff');
    var renderer = ctx.renderer;
    var scene = ctx.scene;

    var pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.14, 24), makeStd(0xffffff, 0.55, 0.04));
    pedestal.position.y = -0.07; scene.add(pedestal);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.036, 8, 28), makeStd(0x64b5f6, 0.45, 0.1));
    ring.rotation.x = Math.PI * 0.5; ring.position.y = 0.01; scene.add(ring);

    var actor = ModelLoader.createChaoActor(chaoData);
    scene.add(actor.group);

    var camera = new THREE.PerspectiveCamera(34, 1, 0.2, 20);
    camera.position.set(0, 0.92, 2.55);
    camera.lookAt(0, 0.66, 0);

    var animMode = initialAnimMode || 'breathing';

    function resize() {
      var w = mountEl.clientWidth || 180;
      var h = mountEl.clientHeight || 180;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var stop = attachPacedLoop(renderer, probe.isSoftwareGl, function (dt, elapsed) {
      if (!document.body.contains(mountEl)) { dispose(); return; }
      var bob = Math.sin(elapsed * 2.8) * 0.028;
      var roll = Math.sin(elapsed * 1.9) * 0.035;
      var nod = Math.sin(elapsed * 1.4) * 0.025;
      var yaw = animMode === 'victory_spin' ? elapsed * 4.2 : Math.sin(elapsed * 0.9) * 0.08;
      actor.setManualPose(0, 0, 0, yaw, bob, nod, roll, dt, elapsed, animMode);
      renderer.render(scene, camera);
    }, ctx.isLost);

    function dispose() {
      stop();
      window.removeEventListener('resize', resize);
      if (actor && actor.dispose) actor.dispose();
      ctx.disposeRenderer();
    }

    return {
      updateChao: function (nextChao) { if (nextChao) actor.updateData(nextChao); },
      setAnimationMode: function (mode) { animMode = mode || 'breathing'; },
      dispose: dispose,
    };
  }

  // ---- 2. Close-Up Welcome Hatched 3D View (Shows exact color + random expression!) ----
  function createWelcomePreview(mountEl, chaoData) {
    if (!mountEl || !chaoData || typeof THREE === 'undefined' || !ModelLoader) return null;
    var probe = detectSoftware();
    if (probe.noWebgl) return null;

    var ctx = createMiniRenderer(mountEl, probe.isSoftwareGl, '#fff8e1');
    var renderer = ctx.renderer;
    var scene = ctx.scene;

    var podium = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.98, 0.16, 24), makeStd(0xffe082, 0.5, 0.1));
    podium.position.y = -0.08; scene.add(podium);

    var actor = ModelLoader.createChaoActor(chaoData);
    scene.add(actor.group);

    // Extra close-up framing so the toddler clearly sees the newborn Chao's face & expression!
    var camera = new THREE.PerspectiveCamera(34, 1, 0.2, 20);
    camera.position.set(0, 0.92, 2.15);
    camera.lookAt(0, 0.68, 0);

    function resize() {
      var w = mountEl.clientWidth || 180;
      var h = mountEl.clientHeight || 180;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var stop = attachPacedLoop(renderer, probe.isSoftwareGl, function (dt, elapsed) {
      if (!document.body.contains(mountEl)) { dispose(); return; }
      var hop = Math.abs(Math.sin(elapsed * 4.2)) * 0.08;
      actor.setManualPose(0, 0, 0, Math.sin(elapsed * 1.4) * 0.16, hop, 0, Math.sin(elapsed * 3.1) * 0.05, dt, elapsed, 'wave');
      renderer.render(scene, camera);
    }, ctx.isLost);

    function dispose() {
      stop();
      window.removeEventListener('resize', resize);
      if (actor && actor.dispose) actor.dispose();
      ctx.disposeRenderer();
    }

    return { dispose: dispose };
  }

  // ---- 3. Live 3D Activity Diorama (Shown Above Forced Random Job Game!) ----
  function buildPickaxe() {
    var g = new THREE.Group();
    var handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 8), makeStd(0x8d6e63, 0.88));
    handle.position.y = 0.24;
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.11), makeStd(0x90a4ae, 0.35, 0.75));
    head.position.y = 0.56;
    var tipL = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.2, 6), makeStd(0xcfd8dc, 0.3, 0.8));
    tipL.rotation.z = Math.PI * 0.5; tipL.position.set(-0.31, 0.54, 0);
    var tipR = tipL.clone(); tipR.rotation.z = -Math.PI * 0.5; tipR.position.x = 0.31;
    g.add(handle, head, tipL, tipR);
    return g;
  }

  function buildCrystalCluster(colorHex, emHex, scale) {
    var g = new THREE.Group();
    var mat = makeStd(colorHex, 0.25, 0.22, emHex, 0.38);
    [{ x: 0, z: 0, h: 0.95, r: 0.22, rz: 0.05 }, { x: -0.26, z: 0.1, h: 0.62, r: 0.16, rz: 0.32 }, { x: 0.25, z: -0.06, h: 0.56, r: 0.15, rz: -0.35 }].forEach(function (c) {
      var m = new THREE.Mesh(new THREE.OctahedronGeometry(c.r, 0), mat);
      m.scale.set(1, c.h / (c.r * 1.6), 1); m.position.set(c.x, c.h * 0.36, c.z); m.rotation.z = c.rz;
      g.add(m);
    });
    g.scale.setScalar(scale || 1);
    return g;
  }

  function buildCloudPuff(scale) {
    var g = new THREE.Group();
    var mat = makeStd(0xffffff, 0.92, 0.0);
    [[-0.38, 0, 0, 0.28], [0, 0.12, 0, 0.38], [0.38, -0.02, 0, 0.26], [0.14, 0.02, 0.2, 0.24]].forEach(function (p) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(p[3], 10, 8), mat);
      s.position.set(p[0], p[1], p[2]); g.add(s);
    });
    g.scale.setScalar(scale || 1);
    return g;
  }

  function createActivityScene(mountEl, chaoData, jobId) {
    if (!mountEl || !chaoData || typeof THREE === 'undefined' || !ModelLoader) return null;
    var probe = detectSoftware();
    if (probe.noWebgl) return null;

    var mode = jobId || 'meadow';
    var bgHex = mode === 'crystal_mining' ? '#2a2240' : mode === 'underwater_treasure' ? '#0d7fb5' : mode === 'berry_harvest' ? '#8ae68c' : mode === 'cloud_delivery' ? '#74c6ff' : '#9ae3ff';
    var ctx = createMiniRenderer(mountEl, probe.isSoftwareGl, bgHex);
    var renderer = ctx.renderer;
    var scene = ctx.scene;
    var actor = ModelLoader.createChaoActor(chaoData);
    scene.add(actor.group);

    var camera = new THREE.PerspectiveCamera(34, 1, 0.2, 30);
    camera.position.set(0.25, 1.55, 4.15);
    camera.lookAt(0.1, 0.65, 0);

    var props = { sparks: [], bubbles: [], clouds: [], berries: [] };
    var sparkGeo = new THREE.OctahedronGeometry(0.06, 0);
    var bubbleGeo = new THREE.SphereGeometry(0.075, 8, 6);

    function spawnSpark(x, y, z, col) {
      var m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 }));
      m.position.set(x, y, z); scene.add(m);
      props.sparks.push({ mesh: m, vx: (Math.random() - 0.5) * 1.9, vy: 1.0 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 1.4, life: 0.6, maxLife: 0.6 });
    }

    if (mode === 'crystal_mining') {
      scene.fog = new THREE.Fog('#2a2240', 5.5, 12);
      var caveFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0x4b425d, 0.94));
      caveFloor.position.y = -0.15; scene.add(caveFloor);
      for (var r = -3; r <= 3; r++) {
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + (r % 2) * 0.2, 0), makeStd(0x554969, 0.92));
        rock.position.set(r * 1.15, 0.55 + Math.abs(r) * 0.14, -2.1 - Math.abs(r) * 0.18);
        rock.scale.set(1.2, 1.35, 0.8); scene.add(rock);
      }
      var oreNode = buildCrystalCluster(0x26c6da, 0x00e5ff, 1.15);
      oreNode.position.set(0.95, 0, -0.05); scene.add(oreNode); props.oreNode = oreNode;
      var oreLeft = buildCrystalCluster(0xce93d8, 0xab47bc, 0.72); oreLeft.position.set(-1.35, 0, -0.75); scene.add(oreLeft);
      var oreBack = buildCrystalCluster(0xffd54f, 0xffa000, 0.58); oreBack.position.set(-0.25, 0, -1.25); scene.add(oreBack);
      var pick = buildPickaxe(); pick.position.set(0.32, 0.36, 0.24); actor.group.add(pick); props.pick = pick;
    } else if (mode === 'underwater_treasure') {
      scene.fog = new THREE.Fog('#0d7fb5', 5.0, 12);
      var sand = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0xe4c77b, 0.94));
      sand.position.y = -0.15; scene.add(sand);
      var chest = new THREE.Group();
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.52, 0.62), makeStd(0x8d5524, 0.7)); box.position.y = 0.26;
      var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.92, 10, 1, false, 0, Math.PI), makeStd(0xa1662f, 0.68));
      lid.rotation.z = Math.PI * 0.5; lid.position.y = 0.52;
      var goldPile = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.46), makeStd(0xffd54f, 0.25, 0.75, 0xffa000, 0.35));
      goldPile.position.y = 0.52; chest.add(box, lid, goldPile);
      chest.position.set(0.95, 0, -0.3); chest.rotation.y = -0.45; scene.add(chest);
      [[-1.3, -0.8], [-0.9, -1.1], [1.4, -1.1]].forEach(function (sw) {
        var stalk = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 1.0, 4, 6), makeStd(0x26a69a, 0.8));
        stalk.position.set(sw[0], 0.6, sw[1]); scene.add(stalk);
      });
      var bMat = new THREE.MeshBasicMaterial({ color: 0xe0f7fa, transparent: true, opacity: 0.72 });
      for (var b = 0; b < 8; b++) {
        var bub = new THREE.Mesh(bubbleGeo, bMat);
        bub.position.set((Math.random() - 0.5) * 3.0, Math.random() * 2.0, (Math.random() - 0.5) * 1.4 - 0.3);
        scene.add(bub); props.bubbles.push(bub);
      }
    } else if (mode === 'berry_harvest') {
      var grass = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0x3ad149, 0.92));
      grass.position.y = -0.15; scene.add(grass);
      [[-1.25, -0.55], [1.25, -0.45]].forEach(function (pos) {
        var bush = new THREE.Group();
        var fol = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), makeStd(0x1b8f42, 0.82));
        fol.scale.set(1.2, 0.9, 1.0); fol.position.y = 0.42; bush.add(fol);
        [[-0.25, 0.58, 0.42], [0.22, 0.46, 0.46], [0, 0.72, 0.28]].forEach(function (bp) {
          var berry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), makeStd(0xec407a, 0.4));
          berry.position.set(bp[0], bp[1], bp[2]); bush.add(berry); props.berries.push(berry);
        });
        bush.position.set(pos[0], 0, pos[1]); scene.add(bush);
      });
    } else if (mode === 'cloud_delivery') {
      var mainCloud = buildCloudPuff(1.45); mainCloud.position.set(0, -0.32, 0); scene.add(mainCloud);
      for (var c = 0; c < 4; c++) {
        var puff = buildCloudPuff(0.65 + Math.random() * 0.35);
        puff.position.set(-2.5 + c * 1.8, 0.2 + (c % 2) * 0.85, -1.6 - (c % 2) * 0.5);
        scene.add(puff); props.clouds.push(puff);
      }
      var satchel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.14), makeStd(0xffca28, 0.6));
      satchel.position.set(-0.34, 0.44, 0.16); actor.group.add(satchel);
    } else {
      var meadow = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0x2fd147, 0.92));
      meadow.position.y = -0.15; scene.add(meadow);
    }

    function resize() {
      var w = mountEl.clientWidth || 320;
      var h = mountEl.clientHeight || 160;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);
    var lastStrike = 0;

    var stop = attachPacedLoop(renderer, probe.isSoftwareGl, function (dt, elapsed) {
      if (!document.body.contains(mountEl)) { dispose(); return; }
      if (mode === 'crystal_mining') {
        var strike = Math.sin(elapsed * 4.4);
        actor.setManualPose(-0.22, 0, 0.1, 0.95, Math.max(0, strike) * 0.09, Math.max(0, -strike) * 0.18, strike * 0.08, dt, elapsed, 'fight');
        if (props.pick) { props.pick.rotation.z = -0.35 + strike * 0.85; props.pick.rotation.x = 0.25; }
        if (strike < -0.82 && elapsed - lastStrike > 0.45) {
          lastStrike = elapsed;
          for (var s = 0; s < 5; s++) spawnSpark(0.68, 0.56, 0.05, s % 2 === 0 ? '#00e5ff' : '#fff176');
        }
        if (props.oreNode) props.oreNode.scale.setScalar(1.15 * ((elapsed - lastStrike) < 0.14 ? 1.1 : 1.0));
      } else if (mode === 'underwater_treasure') {
        var sx = Math.sin(elapsed * 1.6) * 0.42 - 0.18;
        var sy = 0.22 + Math.sin(elapsed * 3.1) * 0.1;
        actor.setManualPose(sx, sy, 0.05, Math.cos(elapsed * 1.6) * 0.5 + 0.35, 0, 0.38, Math.sin(elapsed * 4.2) * 0.12, dt, elapsed, 'swim');
        props.bubbles.forEach(function (bub, bi) {
          bub.position.y += dt * (0.55 + (bi % 3) * 0.2);
          bub.position.x += Math.sin(elapsed * 2 + bi) * dt * 0.12;
          if (bub.position.y > 2.2) bub.position.y = 0.1;
        });
      } else if (mode === 'berry_harvest') {
        var bx = Math.sin(elapsed * 2.1) * 0.72;
        var dirYaw = Math.cos(elapsed * 2.1) >= 0 ? 1.05 : -1.05;
        actor.setManualPose(bx, 0, 0.12, dirYaw, Math.abs(Math.sin(elapsed * 8.4)) * 0.16, 0.12, 0, dt, elapsed, 'run');
      } else if (mode === 'cloud_delivery') {
        actor.setManualPose(0, 0.26 + Math.sin(elapsed * 3.2) * 0.14, 0.05, Math.sin(elapsed * 1.3) * 0.3, 0, 0.22, Math.sin(elapsed * 3.6) * 0.1, dt, elapsed, 'fly');
        props.clouds.forEach(function (cl, ci) {
          cl.position.x -= dt * (0.65 + ci * 0.14);
          if (cl.position.x < -3.2) cl.position.x = 3.2;
        });
      } else {
        actor.setManualPose(0, 0, 0.05, Math.sin(elapsed * 1.2) * 0.45, Math.abs(Math.sin(elapsed * 4.2)) * 0.12, 0, 0, dt, elapsed, 'hop');
      }

      for (var i = props.sparks.length - 1; i >= 0; i--) {
        var sp = props.sparks[i]; sp.life -= dt;
        if (sp.life <= 0) { scene.remove(sp.mesh); sp.mesh.material.dispose(); props.sparks.splice(i, 1); }
        else { sp.vy -= 4.2 * dt; sp.mesh.position.x += sp.vx * dt; sp.mesh.position.y += sp.vy * dt; sp.mesh.position.z += sp.vz * dt; sp.mesh.material.opacity = sp.life / sp.maxLife; }
      }
      renderer.render(scene, camera);
    }, ctx.isLost);

    function dispose() {
      stop();
      window.removeEventListener('resize', resize);
      if (actor && actor.dispose) actor.dispose();
      ctx.disposeRenderer();
    }
    return { dispose: dispose };
  }

  // ---- 4. Classroom 10-Second Head-On Close-Up Activity Scene ----
  var CLASS_FX_PALETTE = {
    band: ['#ffd54f', '#ffb300', '#fff59d'],
    archeology: ['#8d6e63', '#a1887f', '#ffd54f'],
    choir: ['#ec407a', '#42a5f5', '#ffd54f'],
    pe: ['#66bb6a', '#fff176', '#a5d6a7'],
    drama: ['#ab47bc', '#ce93d8', '#ffd54f'],
    history: ['#d7a86e', '#ffe082', '#bcaaa4'],
    science: ['#00e5ff', '#76ff03', '#e0f7fa'],
    smithing: ['#ffab00', '#ff6d00', '#fff176'],
    farming: ['#4fc3f7', '#81d4fa', '#e1f5fe'],
    baking: ['#ffffff', '#fff3e0', '#f8bbd0'],
    fishing: ['#4fc3f7', '#e0f7fa', '#ffffff'],
    weaving: ['#f06292', '#ffd54f', '#4fc3f7'],
    tailoring: ['#ce93d8', '#f48fb1', '#fff59d'],
    jestering: ['#ef5350', '#ffd54f', '#42a5f5'],
    cooking: ['#ffffff', '#eceff1', '#fff9c4'],
    woodcutting: ['#d7a86e', '#bcaaa4', '#8d6e63'],
    painting: ['#ef5350', '#42a5f5', '#ffca28'],
  };

  function createClassroomScene(mountEl, chaoData, classId, opts) {
    if (!mountEl || !chaoData || typeof THREE === 'undefined' || !ModelLoader) return null;
    opts = opts || {};
    var probe = detectSoftware();
    if (probe.noWebgl) return null;

    var Catalog = root.ChaoPlayCatalog;
    var Attachments = root.ChaoPlayAttachments;
    var meta = (Catalog && Catalog.CLASS_MAP && Catalog.CLASS_MAP[classId]) || { bg: '#fff3e0', color: '#ffb300' };
    var duration = Number(opts.duration) > 0 ? Number(opts.duration) : 10.0;

    var ctx = createMiniRenderer(mountEl, probe.isSoftwareGl, meta.bg || '#fff3e0');
    var renderer = ctx.renderer;
    var scene = ctx.scene;

    // Warm classroom floor stage + subtle back wall chalkboard hint
    var stage = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.24, 28), makeStd(0xdcb47e, 0.85));
    stage.position.y = -0.12;
    scene.add(stage);
    var rug = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.2, 0.04, 28), makeStd(meta.color || '#ffd54f', 0.86));
    rug.position.y = 0.01;
    scene.add(rug);
    var trimRing = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.04, 8, 32), makeStd(0xffffff, 0.65));
    trimRing.rotation.x = Math.PI * 0.5;
    trimRing.position.y = 0.03;
    scene.add(trimRing);

    var wall = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 5.0), makeStd(meta.bg || '#fff3e0', 0.96));
    wall.position.set(0, 2.2, -2.4);
    scene.add(wall);
    var chalkFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.65, 0.1), makeStd(0x8d6e63, 0.82));
    chalkFrame.position.set(0, 1.45, -2.32);
    scene.add(chalkFrame);
    var chalkBoard = new THREE.Mesh(new THREE.BoxGeometry(3.16, 1.42, 0.12), makeStd(0x2e5b4f, 0.94));
    chalkBoard.position.set(0, 1.45, -2.3);
    scene.add(chalkBoard);

    var actor = ModelLoader.createChaoActor(chaoData);
    scene.add(actor.group);

    var camera = new THREE.PerspectiveCamera(34, 1, 0.2, 24);
    camera.position.set(0, 0.96, 3.25);
    camera.lookAt(0, 0.64, 0.12);

    var fxList = [];
    var puffGeo = new THREE.SphereGeometry(0.068, 6, 5);
    var palette = CLASS_FX_PALETTE[classId] || ['#ffd54f', '#ffffff'];
    var noteSprites = [];

    function spawnFx() {
      var col = palette[Math.floor(Math.random() * palette.length)];
      if (classId === 'choir' && Attachments && Attachments.createNoteSprite) {
        var ns = Attachments.createNoteSprite(col, 0.22);
        ns.position.set((Math.random() - 0.5) * 0.72, 0.82 + Math.random() * 0.15, 0.35 + (Math.random() - 0.5) * 0.25);
        scene.add(ns);
        noteSprites.push({ sprite: ns, vx: (Math.random() - 0.5) * 0.38, vy: 0.75 + Math.random() * 0.4, life: 1.05, maxLife: 1.05 });
        return;
      }
      var m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 }));
      var up = (classId === 'cooking' || classId === 'science' || classId === 'baking');
      var down = (classId === 'farming' || classId === 'fishing');
      m.position.set((Math.random() - 0.5) * 0.75, up ? 0.56 : 0.72, 0.36 + (Math.random() - 0.5) * 0.28);
      scene.add(m);
      fxList.push({
        mesh: m,
        vx: (Math.random() - 0.5) * (classId === 'smithing' || classId === 'woodcutting' ? 1.85 : 0.95),
        vy: up ? (0.85 + Math.random() * 0.65) : down ? (0.35 + Math.random() * 0.4) : (1.1 + Math.random() * 1.1),
        vz: (Math.random() - 0.5) * 0.75,
        grav: up ? -0.35 : 3.6,
        life: 0.65 + Math.random() * 0.25,
        maxLife: 0.9,
      });
    }

    function resize() {
      var w = mountEl.clientWidth || 320;
      var h = mountEl.clientHeight || 220;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var done = false;
    var fxCooldown = 0.28;
    var curElapsed = 0;

    var stop = attachPacedLoop(renderer, probe.isSoftwareGl, function (dt, elapsed) {
      if (!document.body.contains(mountEl)) { dispose(); return; }
      curElapsed = elapsed;
      var tNorm = Math.min(1, elapsed / duration);

      // Gentle head-on close-up dolly with slight 3/4 angle so props read clearly
      var ease = tNorm * (2 - tNorm);
      camera.position.set(
        0.34 + Math.sin(elapsed * 0.65) * 0.14,
        0.98 - ease * 0.08,
        3.22 - ease * 0.72
      );
      camera.lookAt(0, 0.62, 0.12);

      var yaw = Math.sin(elapsed * 1.35) * 0.16;
      actor.setManualPose(0, 0, 0.08, yaw, 0, 0, 0, dt, elapsed, 'class:' + classId);

      fxCooldown -= dt;
      if (fxCooldown <= 0) {
        spawnFx();
        if (classId === 'smithing' || classId === 'painting' || classId === 'science' || classId === 'jestering') {
          spawnFx();
        }
        fxCooldown = 0.26 + Math.random() * 0.22;
      }

      for (var i = fxList.length - 1; i >= 0; i--) {
        var fp = fxList[i];
        fp.life -= dt;
        if (fp.life <= 0) {
          scene.remove(fp.mesh);
          fp.mesh.material.dispose();
          fxList.splice(i, 1);
        } else {
          fp.vy -= fp.grav * dt;
          fp.mesh.position.x += fp.vx * dt;
          fp.mesh.position.y += fp.vy * dt;
          fp.mesh.position.z += fp.vz * dt;
          fp.mesh.material.opacity = fp.life / fp.maxLife;
        }
      }
      for (var j = noteSprites.length - 1; j >= 0; j--) {
        var np = noteSprites[j];
        np.life -= dt;
        if (np.life <= 0) {
          scene.remove(np.sprite);
          if (np.sprite.material) np.sprite.material.dispose();
          noteSprites.splice(j, 1);
        } else {
          np.sprite.position.x += (np.vx + Math.sin(elapsed * 5 + j) * 0.18) * dt;
          np.sprite.position.y += np.vy * dt;
          np.sprite.material.opacity = np.life / np.maxLife;
        }
      }

      renderer.render(scene, camera);

      if (opts.onProgress) opts.onProgress(tNorm, elapsed);
      if (!done && elapsed >= duration) {
        done = true;
        if (opts.onComplete) opts.onComplete();
      }
    }, ctx.isLost);

    function dispose() {
      stop();
      window.removeEventListener('resize', resize);
      fxList.forEach(function (fp) { if (fp.mesh.material) fp.mesh.material.dispose(); });
      noteSprites.forEach(function (np) { if (np.sprite.material) np.sprite.material.dispose(); });
      if (actor && actor.dispose) actor.dispose();
      ctx.disposeRenderer();
    }
    return {
      getElapsed: function () { return curElapsed; },
      dispose: dispose,
    };
  }

  root.ChaoPlayMiniScene = {
    createDoctorPreview: createDoctorPreview,
    createWelcomePreview: createWelcomePreview,
    createActivityScene: createActivityScene,
    createClassroomScene: createClassroomScene,
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* Chao Play — Mini 3D Scenes: Face-On Doctor Preview & Live Job Activity Dioramas */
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

  function createMiniRenderer(mountEl, isSoftwareGl, bgHex) {
    var renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'default',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = false;
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(bgHex || '#e3f2fd');

    var hemi = new THREE.HemisphereLight(0xffffff, 0x8fa3ad, 1.35);
    hemi.position.set(0, 6, 0);
    scene.add(hemi);

    var key = new THREE.DirectionalLight(0xfff8e1, 1.3);
    key.position.set(2.5, 4.5, 4.2);
    scene.add(key);

    var rim = new THREE.DirectionalLight(0xb3e5fc, 0.55);
    rim.position.set(-3.0, 2.5, -2.5);
    scene.add(rim);

    return { renderer: renderer, scene: scene };
  }

  function attachPacedLoop(renderer, isSoftwareGl, onFrame) {
    var running = true;
    var rafId = 0;
    var lastMs = performance.now();
    var elapsed = 0;

    function afterDraw(cb) {
      var gl = renderer.getContext();
      if (!gl || !gl.fenceSync) { rafId = window.setTimeout(cb, 90); return; }
      var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      function poll() {
        if (!running) { gl.deleteSync(sync); return; }
        var st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) rafId = window.setTimeout(poll, 6);
        else { gl.deleteSync(sync); rafId = window.setTimeout(cb, 90); }
      }
      rafId = window.setTimeout(poll, 6);
    }

    function step() {
      if (!running) return;
      var nowMs = performance.now();
      var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      elapsed += dt;
      onFrame(dt, elapsed);
      if (isSoftwareGl) afterDraw(step);
      else rafId = window.requestAnimationFrame(step);
    }

    step();
    return function stop() {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
    };
  }

  // ---- 1. Doctor Clinic Live 3D Face-On Preview ----
  function createDoctorPreview(mountEl, chaoData) {
    if (!mountEl || !chaoData || typeof THREE === 'undefined' || !ModelLoader) return null;
    var probe = detectSoftware();
    if (probe.noWebgl) return null;

    var ctx = createMiniRenderer(mountEl, probe.isSoftwareGl, '#dff3ff');
    var renderer = ctx.renderer;
    var scene = ctx.scene;

    // Soft pastel clinic pedestal so the Chao stands neatly grounded
    var pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 0.14, 24),
      makeStd(0xffffff, 0.55, 0.04)
    );
    pedestal.position.y = -0.07;
    scene.add(pedestal);
    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.032, 8, 28),
      makeStd(0x64b5f6, 0.45, 0.1)
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.01;
    scene.add(ring);

    var actor = ModelLoader.createChaoActor(chaoData);
    // Face directly toward the camera (+Z)
    actor.setManualPose(0, 0, 0, 0, 0, 0, 0, 0, 0);
    scene.add(actor.group);

    var camera = new THREE.PerspectiveCamera(32, 1, 0.2, 20);
    camera.position.set(0, 0.88, 2.75);
    camera.lookAt(0, 0.68, 0);

    function resize() {
      var w = Math.max(1, mountEl.clientWidth || 120);
      var h = Math.max(1, mountEl.clientHeight || 120);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var stop = attachPacedLoop(renderer, probe.isSoftwareGl, function (dt, elapsed) {
      if (!document.body.contains(mountEl)) {
        dispose();
        return;
      }
      var bob = Math.sin(elapsed * 2.8) * 0.032;
      var roll = Math.sin(elapsed * 1.9) * 0.045;
      var nod = Math.sin(elapsed * 1.4) * 0.035;
      // Straight face-on orientation (yaw = 0) with gentle breathing bob!
      actor.setManualPose(0, 0, 0, Math.sin(elapsed * 0.9) * 0.06, bob, nod, roll, dt, elapsed);
      renderer.render(scene, camera);
    });

    function dispose() {
      stop();
      window.removeEventListener('resize', resize);
      renderer.dispose();
    }

    return {
      updateChao: function (nextChao) {
        if (nextChao) actor.updateData(nextChao);
      },
      dispose: dispose,
    };
  }

  // ---- 2. Live 3D Activity Diorama (Shown Above Forced Random Educational Game!) ----
  function buildPickaxe() {
    var g = new THREE.Group();
    var handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 8), makeStd(0x8d6e63, 0.88));
    handle.position.y = 0.24;
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.11), makeStd(0x90a4ae, 0.35, 0.75));
    head.position.y = 0.56;
    var tipL = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.2, 6), makeStd(0xcfd8dc, 0.3, 0.8));
    tipL.rotation.z = Math.PI * 0.5;
    tipL.position.set(-0.31, 0.54, 0);
    var tipR = tipL.clone();
    tipR.rotation.z = -Math.PI * 0.5;
    tipR.position.x = 0.31;
    g.add(handle, head, tipL, tipR);
    return g;
  }

  function buildCrystalCluster(colorHex, emHex, scale) {
    var g = new THREE.Group();
    var mat = makeStd(colorHex, 0.25, 0.22, emHex, 0.38);
    [
      { x: 0, z: 0, h: 0.95, r: 0.22, rz: 0.05 },
      { x: -0.26, z: 0.1, h: 0.62, r: 0.16, rz: 0.32 },
      { x: 0.25, z: -0.06, h: 0.56, r: 0.15, rz: -0.35 },
    ].forEach(function (c) {
      var m = new THREE.Mesh(new THREE.OctahedronGeometry(c.r, 0), mat);
      m.scale.set(1, c.h / (c.r * 1.6), 1);
      m.position.set(c.x, c.h * 0.36, c.z);
      m.rotation.z = c.rz;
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
      s.position.set(p[0], p[1], p[2]);
      g.add(s);
    });
    g.scale.setScalar(scale || 1);
    return g;
  }

  function createActivityScene(mountEl, chaoData, jobId) {
    if (!mountEl || !chaoData || typeof THREE === 'undefined' || !ModelLoader) return null;
    var probe = detectSoftware();
    if (probe.noWebgl) return null;

    var mode = jobId || 'meadow';
    var bgHex = '#9ae3ff';
    if (mode === 'crystal_mining') bgHex = '#2a2240';
    else if (mode === 'underwater_treasure') bgHex = '#0d7fb5';
    else if (mode === 'berry_harvest') bgHex = '#8ae68c';
    else if (mode === 'cloud_delivery') bgHex = '#74c6ff';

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
      var mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      var m = new THREE.Mesh(sparkGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      props.sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.9,
        vy: 1.0 + Math.random() * 1.6,
        vz: (Math.random() - 0.5) * 1.4,
        life: 0.6,
        maxLife: 0.6,
      });
    }

    if (mode === 'crystal_mining') {
      scene.fog = new THREE.Fog('#2a2240', 5.5, 12);
      var caveFloor = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0x4b425d, 0.94));
      caveFloor.position.y = -0.15;
      scene.add(caveFloor);

      // Rocky cavern wall behind
      for (var r = -3; r <= 3; r++) {
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + (r % 2) * 0.2, 0), makeStd(0x554969, 0.92));
        rock.position.set(r * 1.15, 0.55 + Math.abs(r) * 0.14, -2.1 - Math.abs(r) * 0.18);
        rock.scale.set(1.2, 1.35, 0.8);
        scene.add(rock);
      }

      // Glowing crystal ore node being mined right next to Chao!
      var oreNode = buildCrystalCluster(0x26c6da, 0x00e5ff, 1.15);
      oreNode.position.set(0.95, 0, -0.05);
      scene.add(oreNode);
      props.oreNode = oreNode;

      var oreLeft = buildCrystalCluster(0xce93d8, 0xab47bc, 0.72);
      oreLeft.position.set(-1.35, 0, -0.75);
      scene.add(oreLeft);
      var oreBack = buildCrystalCluster(0xffd54f, 0xffa000, 0.58);
      oreBack.position.set(-0.25, 0, -1.25);
      scene.add(oreBack);

      // Pickaxe prop mounted beside Chao so it visibly swings at the ore crystal!
      var pick = buildPickaxe();
      pick.position.set(0.32, 0.36, 0.24);
      actor.group.add(pick);
      props.pick = pick;
    } else if (mode === 'underwater_treasure') {
      scene.fog = new THREE.Fog('#0d7fb5', 5.0, 12);
      var sand = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0xe4c77b, 0.94));
      sand.position.y = -0.15;
      scene.add(sand);
      // Shiny treasure chest
      var chest = new THREE.Group();
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.52, 0.62), makeStd(0x8d5524, 0.7));
      box.position.y = 0.26;
      var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.92, 10, 1, false, 0, Math.PI), makeStd(0xa1662f, 0.68));
      lid.rotation.z = Math.PI * 0.5;
      lid.position.y = 0.52;
      var goldPile = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.46), makeStd(0xffd54f, 0.25, 0.75, 0xffa000, 0.35));
      goldPile.position.y = 0.52;
      chest.add(box, lid, goldPile);
      chest.position.set(0.95, 0, -0.3);
      chest.rotation.y = -0.45;
      scene.add(chest);
      props.chest = chest;

      // Seaweed stalks
      [[-1.3, -0.8], [-0.9, -1.1], [1.4, -1.1]].forEach(function (sw) {
        var stalk = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 1.0, 4, 6), makeStd(0x26a69a, 0.8));
        stalk.position.set(sw[0], 0.6, sw[1]);
        scene.add(stalk);
      });
      var bMat = new THREE.MeshBasicMaterial({ color: 0xe0f7fa, transparent: true, opacity: 0.72 });
      for (var b = 0; b < 8; b++) {
        var bub = new THREE.Mesh(bubbleGeo, bMat);
        bub.position.set((Math.random() - 0.5) * 3.0, Math.random() * 2.0, (Math.random() - 0.5) * 1.4 - 0.3);
        scene.add(bub);
        props.bubbles.push(bub);
      }
    } else if (mode === 'berry_harvest') {
      var grass = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0x3ad149, 0.92));
      grass.position.y = -0.15;
      scene.add(grass);
      [[-1.25, -0.55], [1.25, -0.45]].forEach(function (pos) {
        var bush = new THREE.Group();
        var fol = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), makeStd(0x1b8f42, 0.82));
        fol.scale.set(1.2, 0.9, 1.0);
        fol.position.y = 0.42;
        bush.add(fol);
        [[-0.25, 0.58, 0.42], [0.22, 0.46, 0.46], [0, 0.72, 0.28]].forEach(function (bp) {
          var berry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), makeStd(0xec407a, 0.4));
          berry.position.set(bp[0], bp[1], bp[2]);
          bush.add(berry);
          props.berries.push(berry);
        });
        bush.position.set(pos[0], 0, pos[1]);
        scene.add(bush);
      });
    } else if (mode === 'cloud_delivery') {
      var mainCloud = buildCloudPuff(1.45);
      mainCloud.position.set(0, -0.32, 0);
      scene.add(mainCloud);
      for (var c = 0; c < 4; c++) {
        var puff = buildCloudPuff(0.65 + Math.random() * 0.35);
        puff.position.set(-2.5 + c * 1.8, 0.2 + (c % 2) * 0.85, -1.6 - (c % 2) * 0.5);
        scene.add(puff);
        props.clouds.push(puff);
      }
      var satchel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.14), makeStd(0xffca28, 0.6));
      satchel.position.set(-0.34, 0.44, 0.16);
      actor.group.add(satchel);
    } else {
      // Default cheerful sunny meadow for standalone Learn button
      var meadow = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.3, 20), makeStd(0x2fd147, 0.92));
      meadow.position.y = -0.15;
      scene.add(meadow);
      [[-1.1, -0.65, 0xf48fb1], [1.05, -0.5, 0xffd54f], [0.0, -1.05, 0xffffff]].forEach(function (fl) {
        var g = new THREE.Group();
        var center = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), makeStd(0xffca28, 0.5));
        center.position.y = 0.08;
        g.add(center);
        for (var p = 0; p < 5; p++) {
          var a = (p / 5) * Math.PI * 2;
          var pet = new THREE.Mesh(new THREE.SphereGeometry(0.095, 6, 5), makeStd(fl[2], 0.65));
          pet.scale.set(1, 0.45, 1);
          pet.position.set(Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13);
          g.add(pet);
        }
        g.position.set(fl[0], 0, fl[1]);
        scene.add(g);
      });
    }

    function resize() {
      var w = Math.max(1, mountEl.clientWidth || 320);
      var h = Math.max(1, mountEl.clientHeight || 160);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var swingPhase = 0;
    var lastStrike = 0;

    var stop = attachPacedLoop(renderer, probe.isSoftwareGl, function (dt, elapsed) {
      if (!document.body.contains(mountEl)) {
        dispose();
        return;
      }

      if (mode === 'crystal_mining') {
        swingPhase = elapsed * 4.4;
        var strike = Math.sin(swingPhase);
        var bob = Math.max(0, strike) * 0.09;
        actor.setManualPose(-0.22, 0, 0.1, 0.95, bob, Math.max(0, -strike) * 0.18, Math.sin(swingPhase) * 0.08, dt, elapsed);
        if (props.pick) {
          props.pick.rotation.z = -0.35 + strike * 0.85;
          props.pick.rotation.x = 0.25;
        }
        if (strike < -0.82 && elapsed - lastStrike > 0.45) {
          lastStrike = elapsed;
          for (var s = 0; s < 5; s++) spawnSpark(0.68, 0.56, 0.05, s % 2 === 0 ? '#00e5ff' : '#fff176');
        }
        if (props.oreNode) {
          var hitPulse = (elapsed - lastStrike) < 0.14 ? 1.1 : 1.0;
          props.oreNode.scale.setScalar(1.15 * hitPulse);
        }
      } else if (mode === 'underwater_treasure') {
        var sx = Math.sin(elapsed * 1.6) * 0.42 - 0.18;
        var sy = 0.22 + Math.sin(elapsed * 3.1) * 0.1;
        actor.setManualPose(sx, sy, 0.05, Math.cos(elapsed * 1.6) * 0.5 + 0.35, 0, 0.18, Math.sin(elapsed * 4.2) * 0.12, dt, elapsed);
        props.bubbles.forEach(function (bub, bi) {
          bub.position.y += dt * (0.55 + (bi % 3) * 0.2);
          bub.position.x += Math.sin(elapsed * 2 + bi) * dt * 0.12;
          if (bub.position.y > 2.2) bub.position.y = 0.1;
        });
      } else if (mode === 'berry_harvest') {
        var bx = Math.sin(elapsed * 2.1) * 0.72;
        var dirYaw = Math.cos(elapsed * 2.1) >= 0 ? 1.05 : -1.05;
        var hop = Math.abs(Math.sin(elapsed * 8.4)) * 0.16;
        actor.setManualPose(bx, 0, 0.12, dirYaw, hop, 0.12, Math.sin(elapsed * 8.4) * 0.09, dt, elapsed);
      } else if (mode === 'cloud_delivery') {
        var fy = 0.26 + Math.sin(elapsed * 3.2) * 0.14;
        actor.setManualPose(0, fy, 0.05, Math.sin(elapsed * 1.3) * 0.3, 0, 0.08, Math.sin(elapsed * 3.6) * 0.1, dt, elapsed);
        props.clouds.forEach(function (cl, ci) {
          cl.position.x -= dt * (0.65 + ci * 0.14);
          if (cl.position.x < -3.2) cl.position.x = 3.2;
        });
      } else {
        var mbob = Math.abs(Math.sin(elapsed * 4.2)) * 0.12;
        actor.setManualPose(0, 0, 0.05, Math.sin(elapsed * 1.2) * 0.45, mbob, 0, Math.sin(elapsed * 4.2) * 0.08, dt, elapsed);
      }

      for (var i = props.sparks.length - 1; i >= 0; i--) {
        var sp = props.sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sp.mesh.material.dispose();
          props.sparks.splice(i, 1);
        } else {
          sp.vy -= 4.2 * dt;
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
          sp.mesh.material.opacity = sp.life / sp.maxLife;
        }
      }

      renderer.render(scene, camera);
    });

    function dispose() {
      stop();
      window.removeEventListener('resize', resize);
      renderer.dispose();
    }

    return { dispose: dispose };
  }

  root.ChaoPlayMiniScene = {
    createDoctorPreview: createDoctorPreview,
    createActivityScene: createActivityScene,
  };
})(typeof window !== 'undefined' ? window : globalThis);

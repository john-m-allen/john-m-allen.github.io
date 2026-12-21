/* Chao Play — Live Animated 3D Chao Race / Activity Arena (SA2 Style!) */
(function (root) {
  'use strict';

  var ModelLoader = root.ChaoPlayModelLoader;
  var Garden = root.ChaoPlayGarden;

  function makeMat(color, roughness, metalness, emissive, emissiveIntensity) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness !== undefined ? roughness : 0.8,
      metalness: metalness !== undefined ? metalness : 0.04,
      emissive: emissive !== undefined ? emissive : 0x000000,
      emissiveIntensity: emissiveIntensity || 0,
    });
  }

  function buildCheckerTex(c1, c2, repX, repY) {
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var ctx = c.getContext('2d');
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = c2;
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillRect(32, 32, 32, 32);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX || 12, repY || 3);
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildExclamationMark() {
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({
      color: 0x56f014,
      roughness: 0.25,
      metalness: 0.05,
      emissive: new THREE.Color(0x2eb800),
      emissiveIntensity: 0.45,
    });
    var bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.62, 10), mat);
    bar.position.y = 0.42;
    var dot = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mat);
    dot.position.y = -0.02;
    g.add(bar, dot);
    return g;
  }

  function buildMushroom(capColor, scale) {
    var g = new THREE.Group();
    var stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.72, 1.55, 12),
      makeMat(0xf4cde0, 0.78)
    );
    stem.position.y = 0.75;
    var cap = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      makeMat(capColor, 0.6)
    );
    cap.scale.set(1.05, 0.72, 1.05);
    cap.position.y = 1.38;
    var under = new THREE.Mesh(
      new THREE.CircleGeometry(1.48, 16),
      makeMat(0xd99bb8, 0.85)
    );
    under.rotation.x = Math.PI * 0.5;
    under.position.y = 1.38;
    g.add(stem, cap, under);
    // Cute pale spots on mushroom cap
    var spotMat = makeMat(0xfff0f5, 0.7);
    [[0.65, 1.95, 0.55], [-0.55, 2.02, 0.45], [0.1, 2.25, -0.45], [-0.75, 1.78, -0.55], [0.82, 1.76, -0.25]].forEach(function (sp) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), spotMat);
      s.scale.set(1, 0.35, 1);
      s.position.set(sp[0], sp[1], sp[2]);
      g.add(s);
    });
    g.scale.setScalar(scale || 1);
    return g;
  }

  function createRaceScene(mountEl, match) {
    var probe = Garden ? Garden.detectSoftwareGl() : { noWebgl: false, isSoftwareGl: false };
    if (probe.noWebgl || typeof THREE === 'undefined') return null;
    var isSoftwareGl = probe.isSoftwareGl;

    var renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    var theme = (match.cup && match.cup.trackTheme) || 'meadow';
    var isMushroom = theme === 'mushroom';
    var isPond = theme === 'pond';
    var isCloud = theme === 'cloud';
    var isArena = theme === 'arena';

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(
      isMushroom ? '#7d7888' : isPond ? '#9ce3ff' : isCloud ? '#bae6ff' : isArena ? '#ffe0b2' : '#9ee8ff'
    );
    scene.fog = new THREE.Fog(scene.background, 20, 48);

    var camera = new THREE.PerspectiveCamera(44, 1, 0.2, 80);

    // 3-point friendly lighting
    var hemi = new THREE.HemisphereLight(isMushroom ? 0xffdbe8 : 0xe6f8ff, isMushroom ? 0x6b2835 : 0x56a844, 1.15);
    scene.add(hemi);
    var key = new THREE.DirectionalLight(0xfff4d6, 1.35);
    key.position.set(10, 16, 12);
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xb3e5fc, 0.55);
    fill.position.set(-10, 7, -8);
    scene.add(fill);

    var trackLen = 28;
    var startX = -13;
    var endX = 13;

    // Ground plane outside track
    var groundColor = isMushroom ? 0xc2272d : isPond ? 0x26b6e8 : isCloud ? 0xe6f4ff : isArena ? 0x8ad65b : null;
    var groundMat = groundColor !== null
      ? makeMat(groundColor, isPond ? 0.25 : 0.92)
      : new THREE.MeshStandardMaterial({ map: buildCheckerTex('#17d42c', '#0eb821', 16, 8), roughness: 0.92 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 36), groundMat);
    ground.rotation.x = -Math.PI * 0.5;
    ground.position.y = -0.05;
    scene.add(ground);

    // Sandy/Water Race Course Ribbon
    var laneTex = isPond
      ? buildCheckerTex('#34c4ff', '#22ade8', 18, 4)
      : isCloud
        ? buildCheckerTex('#ffffff', '#e0f4ff', 14, 4)
        : isArena
          ? buildCheckerTex('#f5cf93', '#e8be7d', 12, 4)
          : buildCheckerTex('#d8be90', '#cbb082', 16, 3);
    var trackMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(trackLen + 28, 7.6),
      new THREE.MeshStandardMaterial({ map: laneTex, roughness: isPond ? 0.22 : 0.95 })
    );
    trackMesh.rotation.x = -Math.PI * 0.5;
    trackMesh.position.set(0, 0.04, 0);
    scene.add(trackMesh);

    // Subtle white lane divider lines
    for (var l = -1; l <= 1; l++) {
      var line = new THREE.Mesh(
        new THREE.PlaneGeometry(trackLen + 24, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
      );
      line.rotation.x = -Math.PI * 0.5;
      line.position.set(0, 0.06, l * 1.6);
      scene.add(line);
    }

    // Checkered Finish Gate
    var finishGate = new THREE.Group();
    finishGate.position.set(endX, 0, 0);
    var postMat = makeMat(0xffffff, 0.45);
    var pN = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.2, 10), postMat);
    pN.position.set(0, 2.1, -3.5);
    var pS = pN.clone();
    pS.position.z = 3.5;
    var banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.85, 7.2),
      new THREE.MeshStandardMaterial({ map: buildCheckerTex('#1a1a1a', '#ffffff', 8, 2), roughness: 0.5 })
    );
    banner.position.set(0, 3.85, 0);
    var finishLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 7.2),
      new THREE.MeshBasicMaterial({ map: buildCheckerTex('#1a1a1a', '#ffffff', 2, 10) })
    );
    finishLine.rotation.x = -Math.PI * 0.5;
    finishLine.position.y = 0.075;
    finishGate.add(pN, pS, banner, finishLine);
    scene.add(finishGate);

    // Themed Backdrop Props!
    if (isMushroom) {
      // SA2 Mushroom Forest!
      var mushSpecs = [
        [-11, -6.2, 0xf25b78, 1.35],
        [-5, -5.4, 0x9b6ed9, 0.95],
        [1, -5.6, 0xf25b78, 1.15],
        [6.5, -6.6, 0xec4c6f, 2.05],
        [13, -5.8, 0x9b6ed9, 1.2],
        [-2, 6.2, 0xf25b78, 0.8],
        [8, 6.0, 0x9b6ed9, 0.95],
      ];
      mushSpecs.forEach(function (ms) {
        var m = buildMushroom(ms[2], ms[3]);
        m.position.set(ms[0], 0, ms[1]);
        scene.add(m);
      });
      // Rocky canyon wall behind mushrooms
      var cliff = new THREE.Mesh(
        new THREE.BoxGeometry(62, 10, 2),
        makeMat(0x7c7482, 0.96)
      );
      cliff.position.set(0, 4.5, -12.5);
      scene.add(cliff);
    } else if (isPond) {
      // Lily pads & cheerful blue/gold buoys
      for (var bi = -12; bi <= 12; bi += 4) {
        var buoy = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), makeMat(bi % 8 === 0 ? 0xffca28 : 0xff7043, 0.4));
        buoy.position.set(bi, 0.16, -3.75);
        scene.add(buoy);
        var pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 12), makeMat(0x52c44d, 0.72));
        pad.position.set(bi + 1.4, 0.05, -5.4 - (Math.abs(bi) % 2));
        scene.add(pad);
      }
    } else if (isCloud) {
      // Fluffy clouds floating around the sky sprint
      var cMat = makeMat(0xffffff, 0.88);
      for (var ci = -12; ci <= 12; ci += 4.5) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), cMat);
        puff.scale.set(1.5, 0.65, 1.0);
        puff.position.set(ci, -0.25, -5.4 - (Math.abs(ci) % 2));
        scene.add(puff);
      }
    } else {
      // Rounded meadow trees & daisies (matching Sonic Advance style!)
      var trunkM = makeMat(0x8d5b34, 0.9);
      var leafA = makeMat(0x1da851, 0.8);
      var leafB = makeMat(0x28c460, 0.78);
      for (var ti = -12; ti <= 12; ti += 4.8) {
        var tr = new THREE.Group();
        var tk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.2, 8), trunkM);
        tk.position.y = 0.6;
        var cr = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), ti % 2 === 0 ? leafA : leafB);
        cr.position.y = 1.75;
        tr.add(tk, cr);
        tr.position.set(ti, 0, -5.5 - (Math.abs(ti) % 1.4));
        scene.add(tr);
      }
      if (isArena) {
        // Golden ring corner posts for Goofy Bop!
        [[-13, -3.7], [-13, 3.7], [13, -3.7], [13, 3.7]].forEach(function (cp) {
          var post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.2, 10), makeMat(0xffca28, 0.35, 0.6));
          post.position.set(cp[0], 1.1, cp[1]);
          scene.add(post);
        });
      }
    }

    // Create 4 actual Chao .glb actors (3 rivals + player in foreground lane!)
    var laneZ = [1.85, 0.65, -0.55, -1.75];
    var playerActor = ModelLoader.createChaoActor({
      id: match.chaoId,
      name: match.chaoName,
      colorId: match.chaoColorId,
      hatId: match.chaoHatId,
      alignment: match.chaoAlignment,
      evolved: match.chaoEvolved,
      attachments: match.chaoAttachments || {},
    });
    scene.add(playerActor.group);

    var exclMark = buildExclamationMark();
    exclMark.position.set(0, 2.1, 0);
    exclMark.visible = false;
    playerActor.group.add(exclMark);

    var rivalActors = (match.rivals || []).map(function (rv, idx) {
      var act = ModelLoader.createChaoActor({
        id: rv.id,
        name: rv.name,
        colorId: rv.colorId,
        hatId: rv.hatId,
        alignment: rv.alignment,
        evolved: false,
        attachments: {},
      });
      scene.add(act.group);
      return { actor: act, data: rv, z: laneZ[(idx + 1) % laneZ.length] };
    });

    function resize() {
      var w = Math.max(1, mountEl.clientWidth || 640);
      var h = Math.max(1, mountEl.clientHeight || 360);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    var running = true;
    var rafId = 0;
    var elapsed = 0;
    var lastMs = performance.now();

    function updateActors(dt) {
      var px = startX + (match.playerProg / 100) * (endX - startX);
      var py = isCloud ? 0.55 + Math.sin(elapsed * 4.5) * 0.22 : isPond ? -0.14 : 0;
      var moveRate = match.exhausted ? 3.2 : match.cheerTimer > 0 ? 15.0 : 9.0;
      var pBob = Math.abs(Math.sin(elapsed * moveRate)) * (match.exhausted ? 0.04 : match.cheerTimer > 0 ? 0.2 : 0.11);
      var pPitch = match.exhausted ? 0.05 : match.cheerTimer > 0 ? 0.24 : 0.12;
      var pRoll = Math.sin(elapsed * moveRate) * (match.exhausted ? 0.18 : 0.1);
      playerActor.setManualPose(px, py, laneZ[0], Math.PI * 0.5, pBob, pPitch, pRoll, dt, elapsed);

      // SA2 bright green "!" exclamation mark over Chao when cheered!
      exclMark.visible = match.cheerTimer > 0 && !match.exhausted;
      if (exclMark.visible) {
        var pop = 1 + Math.sin(elapsed * 22) * 0.12;
        exclMark.scale.setScalar(pop);
        exclMark.position.y = 2.0 + Math.sin(elapsed * 16) * 0.12;
        exclMark.rotation.y = -Math.PI * 0.4;
      }

      rivalActors.forEach(function (entry, i) {
        var rx = startX + (entry.data.prog / 100) * (endX - startX);
        var ry = isCloud ? 0.52 + Math.sin(elapsed * 4.1 + i) * 0.2 : isPond ? -0.14 : 0;
        var rt = elapsed * (8.4 + i * 0.4) + i * 1.3;
        entry.actor.setManualPose(rx, ry, entry.z, Math.PI * 0.5, Math.abs(Math.sin(rt)) * 0.1, 0.11, Math.sin(rt) * 0.09, dt, elapsed);
      });

      // Dynamic side-3/4 chase camera tracking the player & nearby pack!
      var camX = Math.max(-9.0, Math.min(9.5, px + 0.6));
      camera.position.set(camX + 2.0, 3.3, 6.8);
      camera.lookAt(camX + 0.2, 0.78, -0.35);
    }

    function afterDraw(cb) {
      var gl = renderer.getContext();
      if (!gl || !gl.fenceSync) { rafId = window.setTimeout(cb, 70); return; }
      var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      function poll() {
        if (!running) { gl.deleteSync(sync); return; }
        var st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) rafId = window.setTimeout(poll, 5);
        else { gl.deleteSync(sync); rafId = window.setTimeout(cb, 70); }
      }
      rafId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (!running) return;
      var nowMs = performance.now();
      var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      elapsed += dt;
      updateActors(dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else rafId = window.requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener('resize', resize);
    updateActors(0.016);
    renderer.render(scene, camera);
    tick();

    return {
      resize: resize,
      dispose: function () {
        running = false;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
        window.removeEventListener('resize', resize);
        renderer.dispose();
      },
    };
  }

  root.ChaoPlayRaceScene = {
    createRaceScene: createRaceScene,
  };
})(typeof window !== 'undefined' ? window : globalThis);

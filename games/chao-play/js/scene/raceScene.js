/* Chao Play — Live Animated 3D Cup Arenas (Run x8 Terrains, Swim x8 Terrains, Circular Karate Arena x8, Cliff Sky Flight x8) */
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
    c.width = 64; c.height = 64;
    var ctx = c.getContext('2d');
    ctx.fillStyle = c1; ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = c2; ctx.fillRect(0, 0, 32, 32); ctx.fillRect(32, 32, 32, 32);
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX || 12, repY || 3);
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildExclamationMark() {
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({
      color: 0x56f014, roughness: 0.25, metalness: 0.05,
      emissive: new THREE.Color(0x2eb800), emissiveIntensity: 0.45,
    });
    var bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.62, 10), mat);
    bar.position.y = 0.42;
    var dot = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mat);
    dot.position.y = -0.02;
    g.add(bar, dot);
    return g;
  }

  function buildArenaProp(kind, colorHex, x, z) {
    var g = new THREE.Group();
    if (kind === 'mushrooms') {
      var st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.9, 10), makeMat(0xf4cde0, 0.8));
      st.position.y = 0.45;
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), makeMat(0xf25b78, 0.65));
      cap.position.y = 0.85;
      g.add(st, cap);
    } else if (kind === 'crystals') {
      var cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), makeMat(0x80deea, 0.25, 0.25, 0x00bcd4, 0.35));
      cry.scale.set(0.8, 1.7, 0.8); cry.position.y = 0.9;
      g.add(cry);
    } else if (kind === 'palms' || kind === 'bamboo') {
      var tk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.2, 8), makeMat(kind === 'bamboo' ? 0x66bb6a : 0x9c6e44, 0.88));
      tk.position.y = 1.1;
      g.add(tk);
      var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), makeMat(kind === 'bamboo' ? 0x2e7d32 : 0x4caf50, 0.8));
      leaf.scale.set(1.3, 0.55, 1.0); leaf.position.y = 2.3;
      g.add(leaf);
    } else if (kind === 'flags' || kind === 'banners' || kind === 'lamps' || kind === 'torches') {
      var p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 8), makeMat(0x8d6e63, 0.78));
      p.position.y = 1.2;
      var top = new THREE.Mesh(
        kind === 'lamps' ? new THREE.SphereGeometry(0.28, 8, 8) : new THREE.BoxGeometry(0.7, 0.45, 0.08),
        makeMat(colorHex || 0xffca28, 0.35, 0.1, colorHex || 0xffa000, kind === 'lamps' || kind === 'torches' ? 0.5 : 0.1)
      );
      top.position.set(kind === 'lamps' ? 0 : 0.35, 2.25, 0);
      g.add(p, top);
    } else if (kind === 'pillars') {
      var pil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 2.2, 10), makeMat(0xd0d7de, 0.85));
      pil.position.y = 1.1; g.add(pil);
    } else if (kind === 'lilies' || kind === 'coral' || kind === 'reeds') {
      var pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 12), makeMat(kind === 'coral' ? 0xf06292 : 0x52c44d, 0.65));
      pad.position.y = 0.06; g.add(pad);
    } else {
      var tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.1, 8), makeMat(0x8d5b34, 0.9));
      tr.position.y = 0.55;
      var cr = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), makeMat(kind === 'autumn' ? 0xef6c00 : kind === 'tulips' ? 0xf48fb1 : 0x26b458, 0.8));
      cr.position.y = 1.65;
      g.add(tr, cr);
    }
    g.position.set(x, 0, z);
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

    var catId = (match.cup && match.cup.categoryId) || 'run';
    var eventType = (match.cup && match.cup.eventType) || 'race';
    var t = (match.cup && match.cup.terrain) || {};
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(t.skyBot || '#a8ecff');
    scene.fog = new THREE.Fog(t.fog || t.skyBot || '#c7ecff', 22, 65);

    var camera = new THREE.PerspectiveCamera(44, 1, 0.2, 120);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5c8c58, 1.25));
    var key = new THREE.DirectionalLight(0xfff4d6, 1.35);
    key.position.set(10, 18, 12);
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xb3e5fc, 0.55);
    fill.position.set(-10, 7, -8);
    scene.add(fill);

    // Outfit applied to contestants for visual clarity!
    var cupOutfit = catId === 'run' ? 'track' : catId === 'swim' ? 'swim' : catId === 'arena' ? 'karate' : null;

    var playerActor = ModelLoader.createChaoActor({
      id: match.chaoId, name: match.chaoName, colorId: match.chaoColorId,
      hatId: match.chaoHatId, alignment: match.chaoAlignment, evolved: match.chaoEvolved,
      expression: match.chaoExpression || 'big_smile',
      attachments: match.chaoAttachments || {},
      cupOutfit: cupOutfit,
    });
    scene.add(playerActor.group);

    var exclMark = buildExclamationMark();
    exclMark.position.set(0, 2.05, 0);
    exclMark.visible = false;
    playerActor.group.add(exclMark);

    var rivalActors = (match.rivals || []).map(function (rv, idx) {
      var act = ModelLoader.createChaoActor({
        id: rv.id, name: rv.name, colorId: rv.colorId,
        hatId: rv.hatId, alignment: rv.alignment, evolved: Boolean(rv.evolved),
        expression: rv.expression || 'medium_smile',
        attachments: rv.attachments || {},
        cupOutfit: cupOutfit,
      });
      var rExcl = buildExclamationMark();
      rExcl.position.set(0, 2.05, 0);
      rExcl.visible = false;
      act.group.add(rExcl);
      scene.add(act.group);
      return { actor: act, exclMark: rExcl, data: rv, idx: idx };
    });

    // Spark particles for arena hits & cheers
    var sparks = [];
    var sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    function spawnHitSpark(x, y, z, color) {
      for (var i = 0; i < 6; i++) {
        var m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: color || '#ffd54f', transparent: true, opacity: 1 }));
        m.position.set(x, y, z);
        scene.add(m);
        var a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        sparks.push({ mesh: m, vx: Math.cos(a) * 2.8, vy: 2.2 + Math.random() * 2, vz: Math.sin(a) * 2.8, life: 0.42 });
      }
    }

    var trackLen = 28;
    var startX = -13;
    var endX = 13;
    var laneZ = [1.85, 0.65, -0.55, -1.75];

    // ---- BUILD DISTINCT ARENA FOR EACH OF THE 4 CATEGORIES ----
    if (eventType === 'arena') {
      // CIRCULAR GLADIATOR KARATE ARENA!
      var R = match.arenaRadius || 3.9;
      var outer = new THREE.Mesh(new THREE.CylinderGeometry(R + 3.6, R + 4.0, 0.3, 32), makeMat(t.wall || '#8d6e63', 0.94));
      outer.position.y = -0.25; scene.add(outer);

      var sandFloor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.24, 36), makeMat(t.floor || '#e7c98f', 0.92));
      sandFloor.position.y = -0.1; scene.add(sandFloor);

      var innerCircle = new THREE.Mesh(new THREE.RingGeometry(0.35, R - 0.85, 36), new THREE.MeshBasicMaterial({ color: t.floorInner || '#f0d8a8' }));
      innerCircle.rotation.x = -Math.PI * 0.5; innerCircle.position.y = 0.03; scene.add(innerCircle);

      var ringBorder = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 10, 40), makeMat(t.ring || '#ff7043', 0.55));
      ringBorder.rotation.x = Math.PI * 0.5; ringBorder.position.y = 0.18; scene.add(ringBorder);

      // Stone wall pillars & banners around the coliseum rim
      for (var p = 0; p < 12; p++) {
        var ang = (p / 12) * Math.PI * 2;
        var px = Math.cos(ang) * (R + 0.58);
        var pz = Math.sin(ang) * (R + 0.58);
        var seg = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.45), makeMat(t.wall || '#8d6e63', 0.9));
        seg.position.set(px, 0.38, pz); seg.rotation.y = -ang + Math.PI * 0.5;
        scene.add(seg);
        if (p % 3 === 0) {
          scene.add(buildArenaProp(t.prop || 'flags', t.ring || '#ff7043', Math.cos(ang) * (R + 1.5), Math.sin(ang) * (R + 1.5)));
        }
      }
    } else if (eventType === 'fly_distance') {
      // HIGH CLIFF JUMP & LONG DISTANCE CLOUD FLIGHT!
      var cliffMat = makeMat(t.cliff || '#8d6e63', 0.92);
      var cliffTopMat = makeMat(t.cliffTop || '#66bb6a', 0.85);
      var cliffBlock = new THREE.Mesh(new THREE.BoxGeometry(10, 9.5, 10), cliffMat);
      cliffBlock.position.set(-14.5, 1.25, 0); scene.add(cliffBlock);
      var cliffCap = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.65, 10.4), cliffTopMat);
      cliffCap.position.set(-14.5, 6.2, 0); scene.add(cliffCap);

      // Long ground valley far below cliff with distance marker bands every 10m!
      var valley = new THREE.Mesh(new THREE.PlaneGeometry(160, 42), makeMat(t.cliffTop || '#5fb763', 0.95));
      valley.rotation.x = -Math.PI * 0.5; valley.position.set(45, -0.1, 0); scene.add(valley);
      for (var m = 10; m <= 120; m += 10) {
        var mx = -9 + m * 0.55;
        var stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(0.45, 9.5),
          new THREE.MeshBasicMaterial({ color: m % 20 === 0 ? 0xffd54f : 0xffffff, transparent: true, opacity: 0.72 })
        );
        stripe.rotation.x = -Math.PI * 0.5; stripe.position.set(mx, 0.02, 0); scene.add(stripe);
      }

      // Fluffy layered clouds along the flight path!
      var cMat = makeMat(t.cloud || '#ffffff', 0.88);
      for (var ci = 0; ci < 18; ci++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(1.1 + (ci % 3) * 0.35, 10, 8), cMat);
        puff.scale.set(1.6, 0.55, 1.1);
        puff.position.set(-4 + ci * 4.2, 2.2 + (ci % 4) * 1.4, (ci % 2 === 0 ? -5.8 : 5.4) + (ci % 3) * -0.9);
        scene.add(puff);
      }
    } else if (catId === 'swim') {
      // SWIMMING POOL / LAGOON (8 unique terrains!)
      var groundMat = makeMat(t.ground || '#5fb763', 0.94);
      var ground = new THREE.Mesh(new THREE.PlaneGeometry(78, 36), groundMat);
      ground.rotation.x = -Math.PI * 0.5; ground.position.y = -0.12; scene.add(ground);

      var poolTex = buildCheckerTex(t.water || '#2eb5ea', t.waterDeep || '#1d8ec2', 18, 4);
      var pool = new THREE.Mesh(
        new THREE.PlaneGeometry(trackLen + 26, 7.8),
        new THREE.MeshStandardMaterial({ map: poolTex, roughness: 0.18, metalness: 0.1 })
      );
      pool.rotation.x = -Math.PI * 0.5; pool.position.y = 0.04; scene.add(pool);

      var rimMat = makeMat(t.edge || '#d5be87', 0.82);
      [-4.1, 4.1].forEach(function (ez) {
        var edge = new THREE.Mesh(new THREE.BoxGeometry(trackLen + 26, 0.42, 0.55), rimMat);
        edge.position.set(0, 0.12, ez); scene.add(edge);
      });
      for (var l = -1; l <= 1; l++) {
        var laneRope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, trackLen + 20, 6), makeMat(0xffffff, 0.5));
        laneRope.rotation.z = Math.PI * 0.5; laneRope.position.set(0, 0.1, l * 1.6); scene.add(laneRope);
      }
      for (var bi = -12; bi <= 12; bi += 4.5) {
        scene.add(buildArenaProp(t.prop || 'lilies', '#ffca28', bi, -5.6 - (Math.abs(bi) % 2)));
      }
    } else {
      // RUNNING TRACK (8 unique terrains!)
      var gTex = buildCheckerTex(t.ground || '#66bb6a', t.groundAlt || '#57a85c', 16, 8);
      var gPlane = new THREE.Mesh(new THREE.PlaneGeometry(78, 36), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.92 }));
      gPlane.rotation.x = -Math.PI * 0.5; gPlane.position.y = -0.05; scene.add(gPlane);

      var trTex = buildCheckerTex(t.track || '#e7c98f', t.groundAlt || '#d6b67c', 16, 3);
      var track = new THREE.Mesh(new THREE.PlaneGeometry(trackLen + 26, 7.6), new THREE.MeshStandardMaterial({ map: trTex, roughness: 0.94 }));
      track.rotation.x = -Math.PI * 0.5; track.position.y = 0.04; scene.add(track);

      for (var rl = -1; rl <= 1; rl++) {
        var ln = new THREE.Mesh(new THREE.PlaneGeometry(trackLen + 24, 0.09), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
        ln.rotation.x = -Math.PI * 0.5; ln.position.set(0, 0.06, rl * 1.6); scene.add(ln);
      }
      for (var ti = -12; ti <= 12; ti += 4.5) {
        scene.add(buildArenaProp(t.prop || 'flowers', '#ffca28', ti, -5.6 - (Math.abs(ti) % 1.4)));
      }
    }

    // Checkered Finish Gate for Run & Swim races
    if (eventType === 'race') {
      var fg = new THREE.Group();
      fg.position.set(endX, 0, 0);
      var pMat = makeMat(0xffffff, 0.45);
      var pN = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.2, 10), pMat); pN.position.set(0, 2.1, -3.5);
      var pS = pN.clone(); pS.position.z = 3.5;
      var banner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 7.2), new THREE.MeshStandardMaterial({ map: buildCheckerTex('#1a1a1a', '#ffffff', 8, 2), roughness: 0.5 }));
      banner.position.set(0, 3.85, 0);
      var fLine = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 7.2), new THREE.MeshBasicMaterial({ map: buildCheckerTex('#1a1a1a', '#ffffff', 2, 10) }));
      fLine.rotation.x = -Math.PI * 0.5; fLine.position.y = 0.075;
      fg.add(pN, pS, banner, fLine);
      scene.add(fg);
    }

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

    function updateExcl(mark, active, phaseOffset) {
      if (!mark) return;
      mark.visible = Boolean(active);
      if (mark.visible) {
        mark.position.y = 2.02 + Math.sin(elapsed * 16 + (phaseOffset || 0)) * 0.12;
        mark.scale.setScalar(1 + Math.sin(elapsed * 22 + (phaseOffset || 0)) * 0.12);
      }
    }

    function updateActors(dt) {
      var isIntro = match.phase === 'intro';
      var introFrac = isIntro
        ? 1 - Math.max(0, Math.min(1, (match.introTimer || 0) / Math.max(0.1, match.introDuration || 2.0)))
        : 1;

      if (isIntro) {
        updateExcl(exclMark, false, 0);
        if (eventType === 'arena') {
          var pReadyBob = Math.abs(Math.sin(elapsed * 8)) * 0.12;
          playerActor.setManualPose(match.playerX, 0, match.playerZ, -Math.PI * 0.5, pReadyBob, 0.08, Math.sin(elapsed * 6) * 0.06, dt, elapsed, 'flex_pose');
          rivalActors.forEach(function (entry, i) {
            var rv = entry.data;
            updateExcl(entry.exclMark, false, i + 1);
            var rReadyBob = Math.abs(Math.sin(elapsed * 8 + 1.2 + i)) * 0.12;
            entry.actor.setManualPose(rv.x, 0, rv.z, Math.PI * 0.5, rReadyBob, 0.08, Math.sin(elapsed * 6 + 1) * 0.06, dt, elapsed, 'flex_pose');
          });
          var orbit = (1 - introFrac) * 0.7;
          camera.position.set(Math.sin(orbit) * 3.8, 5.2, 8.6);
          camera.lookAt(0, 0.65, 0);
        } else if (eventType === 'fly_distance') {
          var readyMode = 'hop';
          playerActor.setManualPose(-11.4, 6.55, laneZ[0], Math.PI * 0.5, Math.abs(Math.sin(elapsed * 9)) * 0.12, 0.05, 0, dt, elapsed, readyMode);
          rivalActors.forEach(function (entry, i) {
            updateExcl(entry.exclMark, false, i + 1);
            var modeR = i % 2 === 0 ? 'flex_pose' : 'look_around';
            entry.actor.setManualPose(-11.4, 6.55, laneZ[i + 1], Math.PI * 0.5, Math.abs(Math.sin(elapsed * 8 + i)) * 0.09, 0.05, 0, dt, elapsed, modeR);
          });
          camera.position.set(-6.2 - introFrac * 1.4, 8.8, 7.6 + introFrac * 1.4);
          camera.lookAt(-11.4, 7.2, 0);
        } else {
          var isSwimIntro = catId === 'swim';
          var pyIntro = isSwimIntro ? -0.22 : 0;
          var pBounce = isSwimIntro ? Math.sin(elapsed * 5.5) * 0.06 : Math.abs(Math.sin(elapsed * 9)) * 0.14;
          playerActor.setManualPose(startX, pyIntro, laneZ[0], Math.PI * 0.5, pBounce, isSwimIntro ? 0.25 : 0.06, 0, dt, elapsed, isSwimIntro ? 'swim' : 'hop');
          rivalActors.forEach(function (entry, i) {
            updateExcl(entry.exclMark, false, i + 1);
            var rBounce = isSwimIntro ? Math.sin(elapsed * 5.5 + i) * 0.06 : Math.abs(Math.sin(elapsed * 8.2 + i * 1.3)) * 0.12;
            var rMode = isSwimIntro ? 'swim' : (i === 0 ? 'flex_pose' : i === 1 ? 'look_around' : 'wave');
            entry.actor.setManualPose(startX, pyIntro, laneZ[i + 1], Math.PI * 0.5, rBounce, isSwimIntro ? 0.25 : 0.06, 0, dt, elapsed, rMode);
          });
          // Sweep camera from in front of the starting lineup to side-ready position!
          var startCamX = startX + 5.8 - introFrac * 3.4;
          var startCamZ = 4.6 + introFrac * 2.2;
          camera.position.set(startCamX, 2.55 + introFrac * 0.75, startCamZ);
          camera.lookAt(startX, 0.85, 0);
        }
      } else if (eventType === 'arena') {
        // Consume hit sparks from karate arena fight!
        while (match.arenaHits && match.arenaHits.length > 0) {
          var ev = match.arenaHits.pop();
          spawnHitSpark(ev.x, 0.72, ev.z, ev.type === 'cheer' ? '#56f014' : ev.fromPlayer ? '#ffca28' : '#ff5252');
        }
        var pBoostA = match.cheerTimer > 0 && !match.exhausted;
        var pRoll = match.playerHitFlash > 0 ? Math.sin(elapsed * 45) * 0.35 : (pBoostA ? Math.sin(elapsed * 24) * 0.14 : 0);
        var pMode = match.playerKo ? 'breathing' : 'fight';
        playerActor.setManualPose(match.playerX, match.playerKo ? -0.1 : 0, match.playerZ, match.playerFacing, match.playerKo ? 0 : (pBoostA ? Math.abs(Math.sin(elapsed * 20)) * 0.12 : 0.06), match.playerKo ? 1.2 : (pBoostA ? 0.24 : 0.1), pRoll, dt, pBoostA ? elapsed * 1.45 : elapsed, pMode);
        updateExcl(exclMark, pBoostA, 0);

        rivalActors.forEach(function (entry, i) {
          var rv = entry.data;
          var rBoostA = rv.cheerTimer > 0 && !rv.exhausted && !rv.ko;
          var rRoll = rv.hitFlash > 0 ? Math.sin(elapsed * 45) * 0.35 : (rBoostA ? Math.sin(elapsed * 24 + i) * 0.12 : 0);
          entry.actor.setManualPose(rv.x, rv.ko ? -0.1 : 0, rv.z, rv.facing, rv.ko ? 0 : (rBoostA ? Math.abs(Math.sin(elapsed * 20)) * 0.1 : 0.05), rv.ko ? 1.2 : (rBoostA ? 0.22 : 0.1), rRoll, dt, rBoostA ? elapsed * 1.4 : elapsed, rv.ko ? 'breathing' : 'fight');
          updateExcl(entry.exclMark, rBoostA, i + 1);
        });

        camera.position.set(0, 7.2, 8.8);
        camera.lookAt(0, 0.5, 0);
      } else if (eventType === 'fly_distance') {
        var cliffEdgeX = -9.5;
        var px = match.skyPhase === 'launch'
          ? (-11.4 + (match.elapsed / 0.85) * 1.9)
          : (cliffEdgeX + match.playerDistance * 0.55);
        var py = match.skyPhase === 'launch' ? 6.55 : (0.1 + (match.playerAltitude / 100) * 6.45);
        var pMode = match.skyPhase === 'launch' ? 'run' : (match.playerLanded ? 'breathing' : 'fly');
        var pFlyBoost = match.cheerTimer > 0 && !match.exhausted && !match.playerLanded;
        playerActor.setManualPose(px, py, laneZ[0], Math.PI * 0.5, pFlyBoost ? Math.abs(Math.sin(elapsed * 20)) * 0.08 : 0, match.playerLanded ? 0 : (pFlyBoost ? 0.4 : 0.25), Math.sin(elapsed * (pFlyBoost ? 18 : 6)) * (pFlyBoost ? 0.14 : 0.08), dt, pFlyBoost ? elapsed * 1.65 : elapsed, pMode);
        updateExcl(exclMark, pFlyBoost, 0);

        rivalActors.forEach(function (entry, i) {
          var rv = entry.data;
          var rx = match.skyPhase === 'launch'
            ? (-11.4 + (match.elapsed / 0.85) * 1.9)
            : (cliffEdgeX + rv.distance * 0.55);
          var ry = match.skyPhase === 'launch' ? 6.55 : (0.1 + (rv.altitude / 100) * 6.45);
          var rFlyBoost = rv.cheerTimer > 0 && !rv.exhausted && !rv.landed;
          entry.actor.setManualPose(rx, ry, laneZ[i + 1], Math.PI * 0.5, rFlyBoost ? Math.abs(Math.sin(elapsed * 19 + i)) * 0.07 : 0, rv.landed ? 0 : (rFlyBoost ? 0.36 : 0.22), Math.sin(elapsed * (rFlyBoost ? 17 : 5) + i) * (rFlyBoost ? 0.13 : 0.07), dt, rFlyBoost ? elapsed * 1.55 : elapsed, match.skyPhase === 'launch' ? 'run' : (rv.landed ? 'breathing' : 'fly'));
          updateExcl(entry.exclMark, rFlyBoost, i + 1);
        });

        camera.position.set(px - 1.5, Math.max(4.0, py + 2.8), 11.2);
        camera.lookAt(px + 2.2, Math.max(1.2, py - 0.5), 0);
      } else {
        var isSwim = catId === 'swim';
        var px2 = startX + (match.playerProg / 100) * (endX - startX);
        var py2 = isSwim ? -0.22 : 0;
        var mode2 = isSwim ? 'swim' : 'run';
        var pBoost2 = match.cheerTimer > 0 && !match.exhausted;
        var pBob2 = isSwim
          ? Math.sin(elapsed * (pBoost2 ? 16 : 6)) * (pBoost2 ? 0.08 : 0.05)
          : Math.abs(Math.sin(elapsed * (pBoost2 ? 22 : 9))) * (match.exhausted ? 0.04 : (pBoost2 ? 0.16 : 0.12));
        var pPitch2 = isSwim ? (pBoost2 ? 0.56 : 0.42) : (pBoost2 ? 0.38 : 0.14);
        var pRoll2 = pBoost2 ? Math.sin(elapsed * 26) * 0.15 : 0;
        var pAnimT = pBoost2 ? elapsed * 1.75 : (match.exhausted ? elapsed * 0.55 : elapsed);
        playerActor.setManualPose(px2, py2, laneZ[0], Math.PI * 0.5, pBob2, pPitch2, pRoll2, dt, pAnimT, mode2);
        updateExcl(exclMark, pBoost2, 0);

        rivalActors.forEach(function (entry, i) {
          var rv = entry.data;
          var rx2 = startX + (rv.prog / 100) * (endX - startX);
          var rBoost = rv.cheerTimer > 0 && !rv.exhausted;
          var rBob = isSwim
            ? Math.sin(elapsed * (rBoost ? 15 : 5.5) + i) * (rBoost ? 0.075 : 0.05)
            : Math.abs(Math.sin(elapsed * (rBoost ? 20 : 8.6) + i)) * (rv.exhausted ? 0.04 : (rBoost ? 0.15 : 0.11));
          var rPitch = isSwim ? (rBoost ? 0.54 : 0.42) : (rBoost ? 0.34 : 0.14);
          var rRoll = rBoost ? Math.sin(elapsed * 24 + i) * 0.13 : 0;
          var rAnimT = rBoost ? elapsed * 1.65 : (rv.exhausted ? elapsed * 0.55 : elapsed);
          entry.actor.setManualPose(rx2, py2, laneZ[i + 1], Math.PI * 0.5, rBob, rPitch, rRoll, dt, rAnimT, mode2);
          updateExcl(entry.exclMark, rBoost, i + 1);
        });

        var camX = Math.max(-9.0, Math.min(9.5, px2 + 0.6));
        camera.position.set(camX + 2.0, 3.3, 6.8);
        camera.lookAt(camX + 0.2, 0.78, -0.35);
      }

      for (var s = sparks.length - 1; s >= 0; s--) {
        var sp = sparks[s];
        sp.life -= dt;
        if (sp.life <= 0) {
          scene.remove(sp.mesh); sp.mesh.material.dispose(); sparks.splice(s, 1);
        } else {
          sp.vy -= 6.5 * dt;
          sp.mesh.position.x += sp.vx * dt; sp.mesh.position.y += sp.vy * dt; sp.mesh.position.z += sp.vz * dt;
          sp.mesh.material.opacity = sp.life / 0.42;
        }
      }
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

  function buildPlaceBadgeTex(num, bgHex, fgHex) {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 108, 108);
    ctx.fillStyle = fgHex;
    ctx.font = '900 72px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), 64, 68);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createPodiumScene(mountEl, standings, cupCategoryId) {
    var probe = Garden ? Garden.detectSoftwareGl() : { noWebgl: false, isSoftwareGl: false };
    if (probe.noWebgl || typeof THREE === 'undefined' || !mountEl) return null;
    var isSoftwareGl = probe.isSoftwareGl;

    var renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color('#c8f0ff');
    scene.fog = new THREE.Fog('#dff7ff', 14, 34);

    var camera = new THREE.PerspectiveCamera(40, 1, 0.2, 60);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6ea862, 1.25));
    var key = new THREE.DirectionalLight(0xfff4d6, 1.35);
    key.position.set(7, 13, 10);
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xb3e5fc, 0.55);
    fill.position.set(-8, 6, -6);
    scene.add(fill);

    // Sunny garden celebration floor
    var floor = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 24),
      new THREE.MeshStandardMaterial({ map: buildCheckerTex('#6ad06b', '#55b858', 12, 8), roughness: 0.92 })
    );
    floor.rotation.x = -Math.PI * 0.5;
    scene.add(floor);

    var backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 9.5, 0.22, 32),
      makeMat('#ffe082', 0.72)
    );
    backdrop.position.y = -0.08;
    scene.add(backdrop);

    var topList = (standings || []).slice(0, 3);
    var isDuel = topList.length === 2;
    var slots = isDuel
      ? [
          { place: 1, x: -1.15, h: 1.85, color: 0xffca28, trim: 0xffe082, badgeBg: '#f59e0b', anim: 'big_cheer' },
          { place: 2, x: 1.25, h: 1.15, color: 0xcfd8dc, trim: 0xecfffe, badgeBg: '#64748b', anim: 'wave' },
        ]
      : [
          { place: 1, x: 0, h: 1.9, color: 0xffca28, trim: 0xffe082, badgeBg: '#f59e0b', anim: 'big_cheer' },
          { place: 2, x: -2.15, h: 1.28, color: 0xcfd8dc, trim: 0xf1f5f9, badgeBg: '#64748b', anim: 'wave' },
          { place: 3, x: 2.15, h: 0.78, color: 0xd98b5f, trim: 0xf3c6a5, badgeBg: '#a16207', anim: 'hop' },
        ];

    var cupOutfit = cupCategoryId === 'run' ? 'track' : cupCategoryId === 'swim' ? 'swim' : cupCategoryId === 'arena' ? 'karate' : null;
    var actors = [];

    slots.forEach(function (sl) {
      // Stepped podium block
      var ped = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, sl.h, 1.55),
        makeMat(sl.color, 0.58, 0.14)
      );
      ped.position.set(sl.x, sl.h * 0.5, 0);
      scene.add(ped);

      var cap = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.16, 1.7),
        makeMat(sl.trim, 0.48, 0.18)
      );
      cap.position.set(sl.x, sl.h + 0.04, 0);
      scene.add(cap);

      var badge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.72, 0.72),
        new THREE.MeshBasicMaterial({ map: buildPlaceBadgeTex(sl.place, sl.badgeBg, '#ffffff') })
      );
      badge.position.set(sl.x, Math.max(0.42, sl.h * 0.52), 0.79);
      scene.add(badge);

      var entry = topList[sl.place - 1];
      if (entry) {
        var act = ModelLoader.createChaoActor({
          id: entry.id,
          name: entry.name,
          colorId: entry.colorId,
          hatId: entry.hatId || null,
          alignment: entry.alignment || 'neutral',
          evolved: Boolean(entry.evolved),
          expression: sl.place === 1 ? 'big_smile' : (entry.expression || 'medium_smile'),
          attachments: entry.attachments || {},
          cupOutfit: cupOutfit,
        });
        scene.add(act.group);
        actors.push({ actor: act, slot: sl, phase: sl.place * 0.9 });
      }
    });

    // Floating celebratory confetti specks
    var confetti = [];
    var cGeo = new THREE.BoxGeometry(0.12, 0.04, 0.12);
    var cColors = [0xffd54f, 0xec407a, 0x4fc3f7, 0x66bb6a, 0xab47bc, 0xff7043];
    for (var i = 0; i < 24; i++) {
      var cm = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: cColors[i % cColors.length] }));
      cm.position.set((Math.random() - 0.5) * 7.5, 1.5 + Math.random() * 4.5, (Math.random() - 0.5) * 3.5);
      scene.add(cm);
      confetti.push({ mesh: cm, speed: 0.55 + Math.random() * 0.55, sway: Math.random() * 6.28 });
    }

    function resize() {
      var w = Math.max(1, mountEl.clientWidth || 560);
      var h = Math.max(1, mountEl.clientHeight || 260);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    var running = true;
    var rafId = 0;
    var elapsed = 0;
    var lastMs = performance.now();

    function stepFrame(dt) {
      actors.forEach(function (item) {
        var sl = item.slot;
        var bounce = (sl.anim === 'big_cheer' || sl.anim === 'hop') ? 0 : Math.abs(Math.sin(elapsed * 3.8 + item.phase)) * 0.08;
        item.actor.setManualPose(sl.x, sl.h + 0.12 + bounce, 0, Math.sin(elapsed * 1.4 + item.phase) * 0.18, 0, 0, 0, dt, elapsed, sl.anim);
      });
      confetti.forEach(function (c) {
        c.mesh.position.y -= c.speed * dt;
        c.mesh.position.x += Math.sin(elapsed * 2 + c.sway) * 0.35 * dt;
        c.mesh.rotation.x += 2.2 * dt;
        c.mesh.rotation.y += 1.6 * dt;
        if (c.mesh.position.y < 0.2) {
          c.mesh.position.y = 5.4;
          c.mesh.position.x = (Math.random() - 0.5) * 7.5;
        }
      });
      camera.position.set(Math.sin(elapsed * 0.45) * 0.55, 3.3, 8.6);
      camera.lookAt(0, 1.85, 0);
    }

    function afterDraw(cb) {
      var gl = renderer.getContext();
      if (!gl || !gl.fenceSync) { rafId = window.setTimeout(cb, 80); return; }
      var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      function poll() {
        if (!running) { gl.deleteSync(sync); return; }
        var st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) rafId = window.setTimeout(poll, 5);
        else { gl.deleteSync(sync); rafId = window.setTimeout(cb, 80); }
      }
      rafId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (!running) return;
      var nowMs = performance.now();
      var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      elapsed += dt;
      stepFrame(dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else rafId = window.requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener('resize', resize);
    stepFrame(0.016);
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

  root.ChaoPlayRaceScene = { createRaceScene: createRaceScene, createPodiumScene: createPodiumScene };
})(typeof window !== 'undefined' ? window : globalThis);

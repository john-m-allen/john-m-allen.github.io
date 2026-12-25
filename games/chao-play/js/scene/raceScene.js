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

    var contextLost = false;
    function onRaceCtxLost(e) {
      if (e && e.preventDefault) e.preventDefault();
      contextLost = true;
    }
    function onRaceCtxRestored() {
      contextLost = false;
      resize();
    }
    renderer.domElement.addEventListener('webglcontextlost', onRaceCtxLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onRaceCtxRestored, false);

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

    // Outfit applied to contestants for visual clarity (no costume covering earned trophies on Master/Grand Master)
    var cupOutfit = catId === 'run' ? 'track' : catId === 'swim' ? 'swim' : catId === 'arena' ? 'karate' : null;
    var isQuad = eventType === 'quad_race';
    var isGrandMaster = Boolean((match.cup && match.cup.isGrandMaster) || catId === 'grand_master');

    var playerActor = ModelLoader.createChaoActor({
      id: match.chaoId, name: match.chaoName, colorId: match.chaoColorId,
      isRainbow: Boolean(match.chaoIsRainbow || match.chaoColorId === 'rainbow'),
      baseRgb: match.chaoBaseRgb || null,
      tieDyePattern: match.chaoTieDyePattern || null,
      helperInfluenceId: match.chaoHelperInfluenceId || null,
      hatId: match.chaoHatId, alignment: match.chaoAlignment, evolved: match.chaoEvolved,
      expression: match.chaoExpression || 'big_smile',
      eyeId: match.chaoEyeId || null,
      mouthId: match.chaoMouthId || null,
      attachments: match.chaoAttachments || {},
      trophies: match.chaoTrophies || { medal: false, belt: false },
      trophyToggles: match.chaoTrophyToggles || { medal: false, belt: false },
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
        isRainbow: Boolean(rv.isRainbow || rv.colorId === 'rainbow'),
        tieDyePattern: rv.tieDyePattern || null,
        helperInfluenceId: rv.helperInfluenceId || null,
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
    } else if (isQuad) {
      // 4-PHASE QUAD RACE: Run (-16..-4) -> Cliff Climb (x=-3.96, y=0..7.4) -> Top & Fly (5.2->13.0) -> Water Swim (13.0..24.0)
      var qGround = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 24),
        new THREE.MeshStandardMaterial({ map: buildCheckerTex(t.ground || '#59b97e', t.groundAlt || '#4aa56b', 10, 6), roughness: 0.92 })
      );
      qGround.rotation.x = -Math.PI * 0.5;
      qGround.position.set(-14, -0.05, 0);
      scene.add(qGround);

      // Leg 1: Running track straightaway (-18..-3.4)
      var qTrack = new THREE.Mesh(
        new THREE.PlaneGeometry(16.6, 7.6),
        new THREE.MeshStandardMaterial({ map: buildCheckerTex(t.track || '#e7c98f', isGrandMaster ? '#e6b84d' : '#c9ab72', 8, 3), roughness: 0.88 })
      );
      qTrack.rotation.x = -Math.PI * 0.5;
      qTrack.position.set(-11.7, 0.04, 0);
      scene.add(qTrack);

      // Starting gate banner (depth clears post diameter cleanly)
      var qStartP1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.8, 10), makeMat(isGrandMaster ? 0xffd54f : 0xffffff, 0.35, isGrandMaster ? 0.65 : 0.1));
      qStartP1.position.set(-16.0, 1.9, -3.5);
      var qStartP2 = qStartP1.clone(); qStartP2.position.z = 3.5;
      var qStartBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 7.2), makeMat(isGrandMaster ? 0x1e3a8a : 0xf59e0b, 0.45, 0.25));
      qStartBar.position.set(-16.0, 3.85, 0);
      scene.add(qStartP1, qStartP2, qStartBar);

      // Leg 2: Solid vertical cliff wall (west outer face strictly at x = -3.4, east edge at x = 0.8, top y = 7.4)
      var qCliffW = 4.2;
      var qCliffH = 7.4;
      var qCliff = new THREE.Mesh(new THREE.BoxGeometry(qCliffW, qCliffH, 9.6), makeMat(t.cliff || '#7c6252', 0.92));
      qCliff.position.set(-3.4 + qCliffW * 0.5, qCliffH * 0.5, 0);
      scene.add(qCliff);

      var qCliffCap = new THREE.Mesh(new THREE.BoxGeometry(qCliffW + 0.3, 0.36, 9.9), makeMat(t.cliffTop || (isGrandMaster ? '#f4c95d' : '#66bb6a'), 0.78));
      qCliffCap.position.set(-3.4 + qCliffW * 0.5, qCliffH - 0.08, 0);
      scene.add(qCliffCap);

      // Visible grip ledges along the outer climb face (x = -3.46, strictly outside block)
      for (var gi = 1; gi <= 7; gi++) {
        var ledge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 7.2), makeMat(isGrandMaster ? 0xffd54f : 0xa1887f, 0.75, isGrandMaster ? 0.5 : 0.05));
        ledge.position.set(-3.48, gi * 0.94, 0);
        scene.add(ledge);
      }

      // Cliff top jump-off trim marker
      var jumpEdge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 8.2), makeMat(isGrandMaster ? 0xffd700 : 0xffffff, 0.38, 0.35));
      jumpEdge.position.set(0.62, qCliffH + 0.08, 0);
      scene.add(jumpEdge);

      // Leg 3: Fluffy clouds spanning the sky glide gap (x = 1.6..13.0)
      var qCloudMat = makeMat(0xffffff, 0.9);
      for (var qci = 0; qci < 8; qci++) {
        var qPuff = new THREE.Mesh(new THREE.SphereGeometry(1.0 + (qci % 2) * 0.3, 10, 8), qCloudMat);
        qPuff.scale.set(1.5, 0.55, 1.0);
        qPuff.position.set(1.6 + qci * 1.45, 3.0 + (qci % 3) * 1.1, (qci % 2 === 0 ? -5.8 : 5.8));
        scene.add(qPuff);
      }

      // Leg 4: Water basin & swim lanes (x = 10..30)
      var qPool = new THREE.Mesh(
        new THREE.PlaneGeometry(21, 8.6),
        new THREE.MeshStandardMaterial({ map: buildCheckerTex(t.water || '#29b6f6', t.waterDeep || '#0288d1', 10, 4), roughness: 0.16, metalness: 0.12 })
      );
      qPool.rotation.x = -Math.PI * 0.5;
      qPool.position.set(20.5, 0.04, 0);
      scene.add(qPool);

      var qShore = new THREE.Mesh(new THREE.PlaneGeometry(36, 28), makeMat(t.ground || '#4aa56b', 0.94));
      qShore.rotation.x = -Math.PI * 0.5;
      qShore.position.set(22, -0.08, 0);
      scene.add(qShore);

      [-4.45, 4.45].forEach(function (ez) {
        var curb = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.42, 0.48), makeMat(isGrandMaster ? 0xffd54f : 0xd5be87, isGrandMaster ? 0.32 : 0.82, isGrandMaster ? 0.58 : 0.06));
        curb.position.set(20.5, 0.12, ez);
        scene.add(curb);
      });

      // Side championship banners along run & swim lanes
      var bannerCol = isGrandMaster ? 0xffd700 : 0xf59e0b;
      [-13, -8.5, 16, 20.5].forEach(function (bx) {
        scene.add(buildArenaProp('banners', bannerCol, bx, -5.2));
      });
      if (isGrandMaster) {
        // Extra grand gold championship banners along cliff summit & far side
        scene.add(buildArenaProp('banners', 0x1e3a8a, -1.2, -5.2));
        scene.add(buildArenaProp('banners', 0xffd700, 3.0, -5.2));
        var topFlagL = buildArenaProp('banners', 0xffd700, -2.2, -4.1);
        topFlagL.position.y = qCliffH;
        var topFlagR = buildArenaProp('banners', 0x1e3a8a, 0.15, -4.1);
        topFlagR.position.y = qCliffH;
        scene.add(topFlagL, topFlagR);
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

    // Checkered Finish Gate for Run, Swim, and 4-Phase Quad Races
    if (eventType === 'race' || isQuad) {
      var fg = new THREE.Group();
      fg.position.set(isQuad ? 24.0 : endX, 0, 0);
      var pMat = isGrandMaster
        ? makeMat(0xffd54f, 0.22, 0.85, 0x9a6700, 0.16)
        : makeMat(0xffffff, 0.45);
      var pN = new THREE.Mesh(new THREE.CylinderGeometry(isGrandMaster ? 0.24 : 0.16, isGrandMaster ? 0.28 : 0.2, isGrandMaster ? 5.1 : 4.2, 12), pMat);
      pN.position.set(0, isGrandMaster ? 2.55 : 2.1, -3.7);
      var pS = pN.clone(); pS.position.z = 3.7;
      var bannerTex = isGrandMaster
        ? buildCheckerTex('#ffd700', '#1e3a8a', 8, 2)
        : buildCheckerTex('#1a1a1a', '#ffffff', 8, 2);
      var banner = new THREE.Mesh(new THREE.BoxGeometry(isGrandMaster ? 0.58 : 0.44, isGrandMaster ? 1.1 : 0.85, 7.6), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.38, metalness: isGrandMaster ? 0.45 : 0.05 }));
      banner.position.set(0, isGrandMaster ? 4.45 : 3.85, 0);
      var fLine = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 7.4), new THREE.MeshBasicMaterial({ map: isGrandMaster ? buildCheckerTex('#ffd700', '#ffffff', 2, 10) : buildCheckerTex('#1a1a1a', '#ffffff', 2, 10), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      fLine.rotation.x = -Math.PI * 0.5; fLine.position.y = 0.09;
      fg.add(pN, pS, banner, fLine);
      if (isGrandMaster) {
        // Championship gold crown arch crest atop Grand Master finish gate
        var crownGold = makeMat(0xffea70, 0.16, 0.92, 0xb8860b, 0.22);
        var crownBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 2.2), crownGold);
        crownBase.position.set(0, 5.12, 0);
        fg.add(crownBase);
        [-0.85, 0, 0.85].forEach(function (cz, cidx) {
          var spike = new THREE.Mesh(new THREE.ConeGeometry(0.26, cidx === 1 ? 0.95 : 0.68, 6), crownGold);
          spike.position.set(0, cidx === 1 ? 5.65 : 5.52, cz);
          fg.add(spike);
        });
      }
      scene.add(fg);
    }

    function resize() {
      var w = mountEl.clientWidth || 0;
      var h = mountEl.clientHeight || 0;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    var running = true;
    var rafId = 0;
    var elapsed = 0;
    var lastMs = performance.now();
    var splashedActors = {};

    var finishPan = null;
    var finishConfetti = [];
    var finishConfGeo = new THREE.BoxGeometry(0.14, 0.05, 0.14);
    var finishConfCols = [0xffd54f, 0xec407a, 0x4fc3f7, 0x66bb6a, 0xab47bc, 0xff7043];

    function getSharedQuadLeg(p) {
      if (root.ChaoPlayCompetitions && root.ChaoPlayCompetitions.getQuadLegAtProg) {
        return root.ChaoPlayCompetitions.getQuadLegAtProg(p);
      }
      if (p < 25) return { id: 'run', leg: 'run', start: 0, end: 25 };
      if (p < 50) return { id: 'climb', leg: 'climb', start: 25, end: 50 };
      if (p < 58) return { id: 'run', leg: 'run', subId: 'cliff_run', start: 50, end: 58 };
      if (p < 77) return { id: 'fly', leg: 'fly', start: 58, end: 77 };
      return { id: 'swim', leg: 'swim', start: 77, end: 100 };
    }

    function getQuadPoseAtProg(prog, laneZVal, animTime, isBoost) {
      var p = Math.max(0, Math.min(100, prog || 0));
      var legObj = getSharedQuadLeg(p);
      var cliffFaceX = -3.4;
      var cliffClimbX = cliffFaceX - 0.56; // strictly outside solid cliff wall!
      var cliffEdgeX = 0.60;
      var cliffTopY = 7.4;
      if (legObj.start === 0) {
        var f1 = p / (legObj.end - legObj.start);
        return {
          leg: legObj.leg,
          x: -16.0 + f1 * (cliffClimbX - (-16.0)),
          y: 0,
          z: laneZVal,
          rotY: Math.PI * 0.5,
          bob: Math.abs(Math.sin(animTime * (isBoost ? 20 : 10))) * (isBoost ? 0.14 : 0.11),
          pitch: isBoost ? 0.28 : 0.16,
          roll: isBoost ? Math.sin(animTime * 22) * 0.1 : 0,
          mode: 'run',
        };
      }
      if (legObj.leg === 'climb') {
        var f2 = (p - legObj.start) / (legObj.end - legObj.start);
        return {
          leg: legObj.leg,
          x: cliffClimbX, // stays strictly on outer face, never clips inside!
          y: f2 * cliffTopY,
          z: laneZVal,
          rotY: Math.PI * 0.5,
          bob: Math.sin(animTime * 9) * 0.04,
          pitch: -0.18,
          roll: Math.sin(animTime * 8) * 0.06,
          mode: 'climb',
        };
      }
      if (legObj.leg === 'run') {
        var f2b = (p - legObj.start) / (legObj.end - legObj.start);
        return {
          leg: legObj.leg,
          x: cliffClimbX + f2b * (cliffEdgeX - cliffClimbX),
          y: cliffTopY + Math.sin(f2b * Math.PI) * 0.22,
          z: laneZVal,
          rotY: Math.PI * 0.5,
          bob: Math.abs(Math.sin(animTime * 11)) * 0.09,
          pitch: 0.18,
          roll: 0,
          mode: 'run',
        };
      }
      if (legObj.leg === 'fly') {
        var f3 = (p - legObj.start) / (legObj.end - legObj.start);
        // Graceful upward leap then downward glide onto water surface at x = 13.0, y = 0
        var arc = Math.sin(f3 * Math.PI) * 2.1;
        var baseDrop = cliffTopY * (1 - f3);
        return {
          leg: legObj.leg,
          x: cliffEdgeX + f3 * (13.0 - cliffEdgeX),
          y: Math.max(0.0, baseDrop + arc),
          z: laneZVal,
          rotY: Math.PI * 0.5,
          bob: Math.sin(animTime * 12) * 0.06,
          pitch: f3 < 0.28 ? -0.12 : 0.26,
          roll: Math.sin(animTime * 7) * 0.09,
          mode: 'fly',
        };
      }
      var f4 = (p - legObj.start) / Math.max(1, legObj.end - legObj.start);
      return {
        leg: legObj.leg,
        x: 13.0 + f4 * (24.0 - 13.0),
        y: -0.22,
        z: laneZVal,
        rotY: Math.PI * 0.5,
        bob: Math.sin(animTime * (isBoost ? 14 : 6.5)) * 0.06,
        pitch: isBoost ? 0.48 : 0.40,
        roll: isBoost ? Math.sin(animTime * 18) * 0.09 : 0,
        mode: 'swim',
      };
    }

    function startFinishPan(won) {
      if (finishPan) return;
      finishPan = { elapsed: 0, duration: 2.0, won: Boolean(won) };
      var fx = playerActor.group.position.x;
      var fy = playerActor.group.position.y;
      var fz = playerActor.group.position.z;
      for (var ci = 0; ci < 26; ci++) {
        var cMesh = new THREE.Mesh(
          finishConfGeo,
          new THREE.MeshBasicMaterial({ color: finishConfCols[ci % finishConfCols.length] })
        );
        cMesh.position.set(fx + (Math.random() - 0.5) * 4.5, fy + 1.2 + Math.random() * 2.8, fz + (Math.random() - 0.5) * 3.8);
        scene.add(cMesh);
        finishConfetti.push({
          mesh: cMesh,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 1.4 + Math.random() * 1.8,
          vz: (Math.random() - 0.5) * 1.4,
          spin: 2.0 + Math.random() * 3.0,
        });
      }
    }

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
        } else if (isQuad) {
          playerActor.setManualPose(-16.0, 0, laneZ[0], Math.PI * 0.5, Math.abs(Math.sin(elapsed * 9)) * 0.14, 0.06, 0, dt, elapsed, 'hop');
          rivalActors.forEach(function (entry, i) {
            updateExcl(entry.exclMark, false, i + 1);
            entry.actor.setManualPose(-16.0, 0, laneZ[i + 1], Math.PI * 0.5, Math.abs(Math.sin(elapsed * 8.2 + i)) * 0.12, 0.06, 0, dt, elapsed, i % 2 === 0 ? 'flex_pose' : 'wave');
          });
          camera.position.set(-10.2 - introFrac * 2.2, 3.2 + introFrac * 0.8, 7.6 + introFrac * 1.4);
          camera.lookAt(-14.0, 1.4, 0);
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
      } else if (isQuad) {
        var pqBoost = match.cheerTimer > 0 && !match.exhausted;
        var pqPose = getQuadPoseAtProg(match.playerProg, laneZ[0], elapsed * (pqBoost ? 1.55 : 1.0), pqBoost);
        playerActor.setManualPose(pqPose.x, pqPose.y, pqPose.z, pqPose.rotY, pqPose.bob, pqPose.pitch, pqPose.roll, dt, elapsed * (pqBoost ? 1.55 : 1.0), pqPose.mode);
        updateExcl(exclMark, pqBoost, 0);
        if (match.playerProg >= 77 && !splashedActors.player) {
          splashedActors.player = true;
          spawnHitSpark(pqPose.x, 0.25, pqPose.z, '#81d4fa');
          if (root.ChaoPlayAudio && root.ChaoPlayAudio.playSplash) root.ChaoPlayAudio.playSplash();
        }

        rivalActors.forEach(function (entry, i) {
          var rv = entry.data;
          var rqBoost = rv.cheerTimer > 0 && !rv.exhausted;
          var rqPose = getQuadPoseAtProg(rv.prog, laneZ[i + 1], (elapsed + i * 0.7) * (rqBoost ? 1.4 : 1.0), rqBoost);
          entry.actor.setManualPose(rqPose.x, rqPose.y, rqPose.z, rqPose.rotY, rqPose.bob, rqPose.pitch, rqPose.roll, dt, (elapsed + i * 0.7) * (rqBoost ? 1.4 : 1.0), rqPose.mode);
          updateExcl(entry.exclMark, rqBoost, i + 1);
          if (rv.prog >= 77 && !splashedActors[rv.id]) {
            splashedActors[rv.id] = true;
            spawnHitSpark(rqPose.x, 0.25, rqPose.z, '#b3e5fc');
          }
        });

        var qCamDist = pqPose.leg === 'climb' ? 11.4 : pqPose.leg === 'fly' ? 12.2 : 9.4;
        var qCamY = pqPose.leg === 'climb'
          ? Math.max(4.0, pqPose.y + 2.2)
          : pqPose.leg === 'fly'
            ? Math.max(5.0, pqPose.y + 2.4)
            : 3.8;
        camera.position.set(pqPose.x + (pqPose.leg === 'climb' ? -2.2 : 0.8), qCamY, qCamDist);
        camera.lookAt(pqPose.x + (pqPose.leg === 'climb' ? 0.6 : 0.8), pqPose.y + 0.9, -0.2);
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

    var activeRaceSync = null;
    var activeRaceGl = null;
    function deleteRaceSync() {
      if (activeRaceSync && activeRaceGl) {
        try { activeRaceGl.deleteSync(activeRaceSync); } catch {}
      }
      activeRaceSync = null;
      activeRaceGl = null;
    }

    function afterDraw(cb) {
      try {
        var gl = renderer.getContext();
        if (!gl || !gl.fenceSync || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
          rafId = window.setTimeout(cb, 70);
          return;
        }
        var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          rafId = window.setTimeout(cb, 70);
          return;
        }
        activeRaceSync = sync;
        activeRaceGl = gl;
        gl.flush();
        var polls = 0;
        function poll() {
          if (!running) { deleteRaceSync(); return; }
          polls += 1;
          try {
            if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
              deleteRaceSync();
              rafId = window.setTimeout(cb, 70);
              return;
            }
            var st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED && polls < 20) {
              rafId = window.setTimeout(poll, 5);
              return;
            }
          } catch {}
          deleteRaceSync();
          rafId = window.setTimeout(cb, 70);
        }
        rafId = window.setTimeout(poll, 5);
      } catch {
        deleteRaceSync();
        rafId = window.setTimeout(cb, 70);
      }
    }

    function tick() {
      if (!running) return;
      var nowMs = performance.now();
      var rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      try {
        var gl = renderer.getContext();
        var lost = contextLost || Boolean(gl && typeof gl.isContextLost === 'function' && gl.isContextLost());
        if (!lost) {
          if (finishPan) {
            finishPan.elapsed += rawDt;
            var slowDt = rawDt * 0.35;
            elapsed += slowDt;
            updateActors(slowDt);
            var fp = Math.min(1, finishPan.elapsed / finishPan.duration);
            var px = playerActor.group.position.x;
            var py = playerActor.group.position.y;
            var pz = playerActor.group.position.z;
            var ang = fp * 0.72 - 0.36;
            camera.position.set(px + Math.sin(ang) * 5.4, py + 2.6 + fp * 0.8, pz + Math.cos(ang) * 5.4);
            camera.lookAt(px, py + 0.8, pz);
            finishConfetti.forEach(function (cf) {
              cf.vy -= 2.4 * rawDt;
              cf.mesh.position.x += cf.vx * rawDt;
              cf.mesh.position.y += cf.vy * rawDt;
              cf.mesh.position.z += cf.vz * rawDt;
              cf.mesh.rotation.x += cf.spin * rawDt;
              cf.mesh.rotation.y += cf.spin * 0.7 * rawDt;
            });
          } else {
            elapsed += rawDt;
            updateActors(rawDt);
          }
          renderer.render(scene, camera);
        }
      } catch (err) {
        console.warn('RaceScene frame error:', err);
      }
      if (!running) return;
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
      startFinishPan: startFinishPan,
      dispose: function () {
        running = false;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
        deleteRaceSync();
        window.removeEventListener('resize', resize);
        try {
          renderer.domElement.removeEventListener('webglcontextlost', onRaceCtxLost, false);
          renderer.domElement.removeEventListener('webglcontextrestored', onRaceCtxRestored, false);
        } catch {}
        finishConfetti.forEach(function (cf) {
          scene.remove(cf.mesh);
          cf.mesh.material.dispose();
        });
        finishConfetti = [];
        if (playerActor && playerActor.dispose) playerActor.dispose();
        rivalActors.forEach(function (ra) { if (ra.actor && ra.actor.dispose) ra.actor.dispose(); });
        try { renderer.dispose(); } catch {}
        try { if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss(); } catch {}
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
    var podContextLost = false;
    function onPodCtxLost(e) {
      if (e && e.preventDefault) e.preventDefault();
      podContextLost = true;
    }
    function onPodCtxRestored() {
      podContextLost = false;
      resize();
    }
    renderer.domElement.addEventListener('webglcontextlost', onPodCtxLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onPodCtxRestored, false);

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
          isRainbow: Boolean(entry.isRainbow || entry.colorId === 'rainbow'),
          baseRgb: entry.baseRgb || null,
          tieDyePattern: entry.tieDyePattern || null,
          helperInfluenceId: entry.helperInfluenceId || null,
          hatId: entry.hatId || null,
          alignment: entry.alignment || 'neutral',
          evolved: Boolean(entry.evolved),
          expression: sl.place === 1 ? 'big_smile' : (entry.expression || 'medium_smile'),
          attachments: entry.attachments || {},
          trophies: entry.trophies || { medal: false, belt: false },
          trophyToggles: entry.trophyToggles || { medal: false, belt: false },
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
      var w = mountEl.clientWidth || 560;
      var h = mountEl.clientHeight || 260;
      if (w <= 0 || h <= 0) return;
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

    var activePodSync = null;
    var activePodGl = null;
    function deletePodSync() {
      if (activePodSync && activePodGl) {
        try { activePodGl.deleteSync(activePodSync); } catch {}
      }
      activePodSync = null;
      activePodGl = null;
    }

    function afterDraw(cb) {
      try {
        var gl = renderer.getContext();
        if (!gl || !gl.fenceSync || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
          rafId = window.setTimeout(cb, 80);
          return;
        }
        var sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          rafId = window.setTimeout(cb, 80);
          return;
        }
        activePodSync = sync;
        activePodGl = gl;
        gl.flush();
        var polls = 0;
        function poll() {
          if (!running) { deletePodSync(); return; }
          polls += 1;
          try {
            if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
              deletePodSync();
              rafId = window.setTimeout(cb, 80);
              return;
            }
            var st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED && polls < 20) {
              rafId = window.setTimeout(poll, 5);
              return;
            }
          } catch {}
          deletePodSync();
          rafId = window.setTimeout(cb, 80);
        }
        rafId = window.setTimeout(poll, 5);
      } catch {
        deletePodSync();
        rafId = window.setTimeout(cb, 80);
      }
    }

    function tick() {
      if (!running) return;
      var nowMs = performance.now();
      var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      try {
        var gl = renderer.getContext();
        var lost = podContextLost || Boolean(gl && typeof gl.isContextLost === 'function' && gl.isContextLost());
        if (!lost) {
          elapsed += dt;
          stepFrame(dt);
          renderer.render(scene, camera);
        }
      } catch (err) {
        console.warn('PodiumScene frame error:', err);
      }
      if (!running) return;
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
        deletePodSync();
        window.removeEventListener('resize', resize);
        try {
          renderer.domElement.removeEventListener('webglcontextlost', onPodCtxLost, false);
          renderer.domElement.removeEventListener('webglcontextrestored', onPodCtxRestored, false);
        } catch {}
        actors.forEach(function (a) { if (a.actor && a.actor.dispose) a.actor.dispose(); });
        try { renderer.dispose(); } catch {}
        try { if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss(); } catch {}
      },
    };
  }

  root.ChaoPlayRaceScene = { createRaceScene: createRaceScene, createPodiumScene: createPodiumScene };
})(typeof window !== 'undefined' ? window : globalThis);

// 3D Adventure Bay Airport vs Pokémon Battle Arena (Three.js + Crowd LOD + Touch Grid Picking)
(function (root) {
  const THREE = root.THREE;
  const Rules = root.PawPokeRules;
  const Models = root.PawPokeModels;

  if (!THREE || !Rules || !Models) return;

  function isSoftwareWebGLRenderer(renderer) {
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(str)) return true;
      }
      const fallback = String(gl.getParameter(gl.RENDERER) || '');
      return /swiftshader|llvmpipe|software/i.test(fallback);
    } catch {
      return false;
    }
  }

  function createRunwaySurfaceTexture(maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 1024;
    const ctx = cv.getContext('2d');

    // Charcoal tarmac base + subtle aggregate speckle
    ctx.fillStyle = '#3f4651';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect((i * 73) % 512, (i * 137) % 1024, 2, 2);
    }
    ctx.fillStyle = 'rgba(15,23,42,0.14)';
    for (let i = 0; i < 420; i++) {
      ctx.fillRect((i * 109) % 512, (i * 193) % 1024, 3, 3);
    }

    // Crisp white outer runway edge stripes
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(16, 18, 12, 988);
    ctx.fillRect(484, 18, 12, 988);

    // North Apron yellow semicircle arc (near top y ≈ 155)
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 70, 175, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.stroke();

    // Bright yellow runway chevron arrows pointing South (+Z toward Ryder)
    ctx.fillStyle = '#facc15';
    const chevYs = [245, 290, 335];
    for (const cy of chevYs) {
      ctx.beginPath();
      ctx.moveTo(192, cy - 16);
      ctx.lineTo(256, cy + 16);
      ctx.lineTo(320, cy - 16);
      ctx.lineTo(320, cy - 3);
      ctx.lineTo(256, cy + 29);
      ctx.lineTo(192, cy - 3);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp white dashed centerline along the battle lane
    ctx.fillStyle = '#f8fafc';
    for (let y = 395; y < 855; y += 58) {
      ctx.fillRect(249, y, 14, 34);
    }

    // South Zebra Threshold Bars (near Ryder runway entrance)
    for (let x = 52; x <= 440; x += 34) {
      ctx.fillRect(x, 916, 20, 74);
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, maxAniso || 1);
    return tex;
  }

  function createApronTexture(maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#3f4651';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 400; i++) {
      ctx.fillRect((i * 89) % 512, (i * 53) % 256, 2, 2);
    }
    // White perimeter taxiway line
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 22, 476, 212);

    // Yellow & Red Airport Tarmac Hazard Border along far north rim
    const stripeW = 28;
    for (let x = 0; x < 512; x += stripeW) {
      ctx.fillStyle = Math.floor(x / stripeW) % 2 === 0 ? '#ef4444' : '#facc15';
      ctx.fillRect(x, 0, stripeW, 18);
    }

    // Side circular taxiway turn-around lines on the wide north apron
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(105, 165, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(407, 165, 58, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, maxAniso || 1);
    return tex;
  }

  function createHelipadTexture(maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(128, 128, 90, 0, Math.PI * 2);
    ctx.stroke();

    // Bold white H on helipad
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(84, 72, 22, 112);
    ctx.fillRect(150, 72, 22, 112);
    ctx.fillRect(104, 117, 48, 22);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, maxAniso || 1);
    return tex;
  }

  function createShoulderHazardTexture(maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#facc15';
    for (let y = -256; y < 512; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + 110);
      ctx.lineTo(256, y + 136);
      ctx.lineTo(0, y + 26);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, maxAniso || 1);
    return tex;
  }

  function buildAdventureBayAirportHorizon(scene, maxAniso) {
    // Coastal Tropical Ocean Water surrounding the runway peninsula
    const oceanGeo = new THREE.PlaneGeometry(140, 140);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.28,
      metalness: 0.12,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.24;
    scene.add(ocean);

    // Subtle light cyan coastal wave shimmer rim bordering the peninsula
    const foamMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.42 });
    const foamSouthL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 26.8), foamMat);
    foamSouthL.position.set(-6.75, -0.2, -1.6);
    const foamSouthR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 26.8), foamMat);
    foamSouthR.position.set(6.75, -0.2, -1.6);
    scene.add(foamSouthL, foamSouthR);

    // Distant Golden Sandy Beach + Lush Emerald Rolling Hills across the Bay (North & Flanks)
    const sandMat = new THREE.MeshStandardMaterial({ color: '#e9c883', roughness: 0.92 });
    const hillMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.86 });
    const hillDeepMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.88 });

    const farBeach = new THREE.Mesh(new THREE.BoxGeometry(110, 0.5, 11), sandMat);
    farBeach.position.set(0, -0.15, -31.5);
    scene.add(farBeach);

    const farGrass = new THREE.Mesh(new THREE.BoxGeometry(116, 1.2, 24), hillMat);
    farGrass.position.set(0, 0.25, -44);
    scene.add(farGrass);

    // Gentle rounded green coastal hills & pine trees framing the backdrop
    [
      [-24, -42, 11, 5.2],
      [-8, -46, 13, 6.4],
      [11, -45, 12, 5.8],
      [27, -41, 10, 4.9],
      [-31, -24, 9, 4.2],
      [31, -24, 9, 4.4],
    ].forEach(([hx, hz, rx, ry], i) => {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(rx, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        i % 2 === 0 ? hillMat : hillDeepMat
      );
      hill.scale.set(1, ry / rx, 0.72);
      hill.position.set(hx, 0.1, hz);
      scene.add(hill);
    });

    // Distant Bay Bridge Arch Silhouette on North-West Shoreline (matching reference image!)
    const bridgeDeckMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.7 });
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(30, 0.45, 1.6), bridgeDeckMat);
    bridgeDeck.position.set(-22, 2.2, -31.5);
    bridgeDeck.rotation.y = 0.18;
    scene.add(bridgeDeck);
    for (let p = -34; p <= -10; p += 6) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.9), bridgeDeckMat);
      pier.position.set(p, 0.9, -31.5 + (p + 22) * 0.18);
      scene.add(pier);
    }

    // Lush Side Grass Banks flanking the tarmac apron with yellow safety shoulder stripes
    const grassBankMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.85 });
    const bankL = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.28, 7.6), grassBankMat);
    bankL.position.set(-12.2, -0.09, -6.9);
    const bankR = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.28, 7.6), grassBankMat);
    bankR.position.set(12.2, -0.09, -6.9);
    scene.add(bankL, bankR);

    const hazardTex = createShoulderHazardTexture(maxAniso);
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.75 });
    const shoulderL = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), hazardMat);
    shoulderL.rotation.x = -Math.PI / 2;
    shoulderL.position.set(-8.6, 0.06, -5.8);
    const shoulderR = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), hazardMat);
    shoulderR.rotation.x = -Math.PI / 2;
    shoulderR.position.set(8.6, 0.06, -5.8);
    scene.add(shoulderL, shoulderR);

    // Coastal pine trees on side banks & far north shore
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });
    const treeLeafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
    [
      [-10.4, -7.8, 0.95], [-12.6, -5.8, 1.1], [-14.2, -8.2, 1.0], [-15.8, -12.6, 1.15],
      [10.4, -7.8, 0.95], [12.6, -5.8, 1.1], [14.2, -8.2, 1.0], [15.8, -12.6, 1.15],
      [-14, -22, 1.3], [-9, -24, 1.15], [9, -24, 1.2], [14, -22, 1.3],
    ].forEach(([tx, tz, sc]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.34 * sc, 1.2 * sc, 7), treeTrunkMat);
      trunk.position.set(tx, 0.55 * sc, tz);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15 * sc, 2.5 * sc, 8), treeLeafMat);
      crown.position.set(tx, 1.95 * sc, tz);
      scene.add(trunk, crown);
    });

    // Main Dark Charcoal Asphalt Runway (Combat Grid Lane)
    const runwayTex = createRunwaySurfaceTexture(maxAniso);
    const runwayDeck = new THREE.Mesh(
      new THREE.BoxGeometry(12.6, 0.26, 26.8),
      new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.84 })
    );
    runwayDeck.position.set(0, -0.13, -1.6);
    scene.add(runwayDeck);

    const runwayOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(12.4, 26.5),
      new THREE.MeshStandardMaterial({
        map: runwayTex,
        roughness: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    runwayOverlay.rotation.x = -Math.PI / 2;
    runwayOverlay.position.set(0, 0.004, -1.6);
    scene.add(runwayOverlay);

    // Wide Horizontal North Airport Tarmac Apron behind the battle lane
    const apronTex = createApronTexture(maxAniso);
    const apronDeck = new THREE.Mesh(
      new THREE.BoxGeometry(35.0, 0.26, 10.6),
      new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.84 })
    );
    apronDeck.position.set(0, -0.132, -13.6);
    scene.add(apronDeck);

    const apronOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(34.6, 10.2),
      new THREE.MeshStandardMaterial({
        map: apronTex,
        roughness: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    apronOverlay.rotation.x = -Math.PI / 2;
    apronOverlay.position.set(0, 0.002, -13.6);
    scene.add(apronOverlay);

    // Red Glowing Runway Edge Beacon Lights lining both sides of the tarmac
    const beaconGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const baseCapMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    const baseCapGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.1, 8);
    for (let bz = -8.5; bz <= 10.5; bz += 3.15) {
      for (const bx of [-6.02, 6.02]) {
        const cap = new THREE.Mesh(baseCapGeo, baseCapMat);
        cap.position.set(bx, 0.04, bz);
        const bulb = new THREE.Mesh(beaconGeo, beaconMat);
        bulb.position.set(bx, 0.14, bz);
        scene.add(cap, bulb);
      }
    }

    // --- Adventure Bay Airport Landmark Skyline (Centered North Backdrop z = -16.8) ---
    const airportGroup = new THREE.Group();
    airportGroup.position.set(0, 0, -16.8);

    const towerSilverMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.15 });
    const pawBlueMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.42 });
    const pawRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38 });
    const pawGoldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.2,
    });

    // 1. Central PAW Patrol Airport Lookout Control Tower
    const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 5.2, 16), towerSilverMat);
    mainShaft.position.y = 2.6;
    const blueStripe = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.4, 2.38), pawBlueMat);
    blueStripe.position.y = 2.4;
    const obsDeckLower = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.35, 1.1, 18), pawBlueMat);
    obsDeckLower.position.y = 5.45;
    const obsGlass = new THREE.Mesh(new THREE.CylinderGeometry(2.32, 2.25, 0.95, 18), glassMat);
    obsGlass.position.y = 6.25;
    const obsRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.35, 18), pawRedMat);
    obsRoof.position.y = 7.32;
    const radarMount = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.5, 10), pawBlueMat);
    radarMount.position.y = 8.05;
    const radarScope = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.85, 12), pawGoldMat);
    radarScope.rotation.z = Math.PI * 0.42;
    radarScope.position.set(0.15, 8.42, 0);

    // Winged PAW Emblem on Tower Front
    const badgeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 16), pawRedMat);
    badgeRing.rotation.x = Math.PI / 2;
    badgeRing.position.set(0, 4.3, 1.25);
    const badgeWing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 0.14), pawGoldMat);
    badgeWing.position.set(0, 4.3, 1.2);
    const badgeCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14), towerSilverMat);
    badgeCenter.rotation.x = Math.PI / 2;
    badgeCenter.position.set(0, 4.3, 1.28);

    airportGroup.add(mainShaft, blueStripe, obsDeckLower, obsGlass, obsRoof, radarMount, radarScope, badgeRing, badgeWing, badgeCenter);

    // 2. West Side Helipad Tower + Archway + Skybridge
    const westPylon = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 3.2, 14), towerSilverMat);
    westPylon.position.set(-6.2, 1.6, 0.8);
    const helipadTex = createHelipadTexture(maxAniso);
    const westHeliDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.4, 0.38, 20),
      [
        pawBlueMat,
        new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.5 }),
        pawBlueMat,
      ]
    );
    westHeliDeck.position.set(-6.2, 3.35, 0.8);
    const westBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.2, 10), towerSilverMat);
    westBridge.rotation.z = Math.PI / 2;
    westBridge.rotation.y = -0.14;
    westBridge.position.set(-3.1, 2.85, 0.4);
    const archGate = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.22, 10, 20, Math.PI), pawRedMat);
    archGate.position.set(-3.1, 0.1, 0.55);
    airportGroup.add(westPylon, westHeliDeck, westBridge, archGate);

    // 3. East Red-Roofed Airport Hangar Garage + Control Silo + Skybridge
    const eastSilo = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 3.4, 14), pawBlueMat);
    eastSilo.position.set(3.4, 1.7, 0.2);
    const eastSiloCap = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.85, 0.45, 14), towerSilverMat);
    eastSiloCap.position.set(3.4, 3.5, 0.2);
    const eastBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 2.8, 10), towerSilverMat);
    eastBridge.rotation.z = Math.PI / 2;
    eastBridge.position.set(1.75, 2.8, 0.1);

    const hangarBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.65, 3.4), towerSilverMat);
    hangarBody.position.set(6.4, 0.82, 0.95);
    const hangarRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(1.72, 1.72, 3.45, 16, 1, false, 0, Math.PI),
      pawRedMat
    );
    hangarRoof.rotation.z = Math.PI / 2;
    hangarRoof.rotation.y = Math.PI / 2;
    hangarRoof.position.set(6.4, 1.65, 0.95);
    const hangarDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 1.35, 0.12),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.35 })
    );
    hangarDoor.position.set(6.4, 0.72, 2.68);
    const hangarSign = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 12), pawGoldMat);
    hangarSign.rotation.x = Math.PI / 2;
    hangarSign.position.set(6.4, 2.15, 2.66);

    airportGroup.add(eastSilo, eastSiloCap, eastBridge, hangarBody, hangarRoof, hangarDoor, hangarSign);
    scene.add(airportGroup);

    return { radarScope, helipadTex };
  }

  function createBattleScene(opts) {
    const canvas = opts.canvas;
    const getState = opts.getState;
    const onTapTile = opts.onTapTile;
    const onFrame = opts.onFrame;

    let renderer = null;
    let isSoftwareGl = false;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: false });
    }
    isSoftwareGl = isSoftwareWebGLRenderer(renderer);
    root.isSoftwareWebGL = isSoftwareGl;

    const maxDeviceDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    let currentPixelRatio = maxDeviceDpr;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(currentPixelRatio);
    if (Models && typeof Models.setSharedRenderer === 'function') {
      Models.setSharedRenderer(renderer);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 34, 88);

    if (root.RoomEnvironment) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new root.RoomEnvironment();
        scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        // Optional reflections
      }
    }

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 140);

    // Sunny Adventure Bay Coastal Sky Lighting
    scene.add(new THREE.HemisphereLight('#ffffff', '#0284c7', 0.96));
    const sun = new THREE.DirectionalLight('#fffbeb', 1.38);
    sun.position.set(11, 20, 14);
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#bae6fd', 0.48);
    rim.position.set(-10, 9, -16);
    scene.add(rim);

    // --- Shared Geometry & Material Pools ---
    const sharedGeo = {
      shadowDisc: new THREE.CircleGeometry(0.58, 16),
      ringDisc: new THREE.RingGeometry(0.46, 0.62, 20),
      hpBg: new THREE.PlaneGeometry(1.18, 0.14),
      hpFill: new THREE.PlaneGeometry(1.12, 0.09),
      projSphere: new THREE.SphereGeometry(0.22, 8, 6),
      slashTorus: new THREE.TorusGeometry(0.85, 0.09, 6, 16),
    };
    sharedGeo.hpFill.translate(0.56, 0, 0);

    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const hpBgMat = new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide });
    const hpGreenMat = new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide });
    const hpRedMat = new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide });
    const hpGoldMat = new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide });

    const classRingMats = {
      warrior: new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.82 }),
      ranger: new THREE.MeshBasicMaterial({ color: '#16a34a', side: THREE.DoubleSide, transparent: true, opacity: 0.82 }),
      mage: new THREE.MeshBasicMaterial({ color: '#8b5cf6', side: THREE.DoubleSide, transparent: true, opacity: 0.82 }),
    };

    const maxAniso = renderer.capabilities && renderer.capabilities.getMaxAnisotropy
      ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
      : 1;
    const airportRig = buildAdventureBayAirportHorizon(scene, maxAniso);

    // Zone Divider Banner (Front Tank Zone vs Back Ranged Zone across the asphalt runway)
    const zoneLine = new THREE.Mesh(
      new THREE.BoxGeometry(11.4, 0.025, 0.16),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.28 })
    );
    zoneLine.position.set(0, 0.015, -0.05);
    scene.add(zoneLine);

    // North Deployment Pad (compact ground vortex ring + low beacons at z = -12.6 so Airport Lookout Tower shines behind!)
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 0.02, Rules.SPAWN_PORTAL_Z);
    const portalRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.55, 28),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide })
    );
    portalRing.rotation.x = -Math.PI / 2;
    const portalVortexMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });
    const portalVortex = new THREE.Mesh(new THREE.CircleGeometry(2.15, 24), portalVortexMat);
    portalVortex.rotation.x = -Math.PI / 2;
    portalVortex.position.y = 0.01;
    const pylonGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.35, 10);
    const pylonMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
    const pylonL = new THREE.Mesh(pylonGeo, pylonMat);
    pylonL.position.set(-2.65, 0.65, 0);
    const pylonR = new THREE.Mesh(pylonGeo, pylonMat);
    pylonR.position.set(2.65, 0.65, 0);
    portalGroup.add(portalRing, portalVortex, pylonL, pylonR);
    scene.add(portalGroup);

    // South Ryder King Helipad Command Deck (z = +9.4)
    const kingKeepGroup = new THREE.Group();
    kingKeepGroup.position.set(0, 0, Rules.RYDER_Z);
    const kingBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.75, 3.05, 0.34, 24),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 })
    );
    kingBase.position.y = 0.14;
    const kingPadTop = new THREE.Mesh(
      new THREE.CylinderGeometry(2.38, 2.45, 0.08, 24),
      new THREE.MeshStandardMaterial({ map: airportRig.helipadTex, roughness: 0.42 })
    );
    kingPadTop.position.y = 0.34;
    kingKeepGroup.add(kingBase, kingPadTop);

    function createHpBillboard(width = 1.18, height = 0.14, fillMat = hpGreenMat) {
      const g = new THREE.Group();
      const bg = new THREE.Mesh(sharedGeo.hpBg, hpBgMat);
      bg.scale.set(width / 1.18, height / 0.14, 1);
      const fill = new THREE.Mesh(sharedGeo.hpFill, fillMat);
      fill.scale.set(width / 1.18, height / 0.14, 1);
      fill.position.set(-width * 0.47, 0, 0.01);
      g.add(bg, fill);
      return {
        group: g,
        setRatio(r) {
          const clamped = Math.max(0.001, Math.min(1, r));
          fill.scale.x = (width / 1.18) * clamped;
        },
      };
    }

    // Ryder King 3D Model + HP Bar
    let ryderVisual = Models.createDefenderVisual('ryder');
    ryderVisual.group.position.y = 0.38;
    ryderVisual.group.rotation.y = Math.PI;
    kingKeepGroup.add(ryderVisual.group);

    const ryderHpBar = createHpBillboard(2.1, 0.2, hpGoldMat);
    ryderHpBar.group.position.set(0, 2.95, 0);
    kingKeepGroup.add(ryderHpBar.group);
    scene.add(kingKeepGroup);

    // --- Interactive 5x6 Grid Tiles (visible ONLY during build phase) ---
    const gridTiles = [];
    const tileMeshes = [];
    const tileGeo = new THREE.BoxGeometry(1.88, 0.06, 1.62);
    const tileBorderGeo = new THREE.RingGeometry(0.62, 0.76, 4);

    for (let row = 0; row < Rules.GRID_ROWS; row++) {
      for (let col = 0; col < Rules.GRID_COLS; col++) {
        const pos = Rules.tileToWorldPosPure(col, row);
        const isFront = row <= 2;
        const baseColor = isFront ? '#fef3c7' : '#dbeafe';
        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          roughness: 0.55,
          transparent: true,
          opacity: 0.88,
          emissive: isFront ? '#f59e0b' : '#3b82f6',
          emissiveIntensity: 0.08,
        });
        const tile = new THREE.Mesh(tileGeo, mat);
        tile.position.set(pos.x, 0.03, pos.z);
        tile.userData = { col, row, baseColor, isFront };

        const border = new THREE.Mesh(
          tileBorderGeo,
          new THREE.MeshBasicMaterial({
            color: isFront ? '#f59e0b' : '#38bdf8',
            transparent: true,
            opacity: 0.52,
            side: THREE.DoubleSide,
          })
        );
        border.rotation.x = -Math.PI / 2;
        border.rotation.z = Math.PI / 4;
        border.position.y = 0.045;
        tile.add(border);

        scene.add(tile);
        tileMeshes.push(tile);
        gridTiles.push({ col, row, mesh: tile, mat, border, isFront, worldPos: pos });
      }
    }

    // Visual entity tracking maps
    const defenderMeshes = new Map();
    const enemyMeshes = new Map();
    const projectileMeshes = new Map();
    const slashEffects = [];

    function rebuildAllDefenderVisuals() {
      for (const [uid, rec] of defenderMeshes.entries()) {
        if (!rec.visual.isGlb && Models.hasLoadedDefender(rec.unitId)) {
          rec.wrapper.remove(rec.visual.group);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.visual.group);
          const fresh = Models.createDefenderVisual(rec.unitId);
          rec.wrapper.add(fresh.group);
          rec.visual = fresh;
          rec.hpBar.group.position.y = fresh.height + 0.35;
        }
      }
      if (!ryderVisual.isGlb && Models.hasLoadedDefender('ryder')) {
        kingKeepGroup.remove(ryderVisual.group);
        if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(ryderVisual.group);
        ryderVisual = Models.createDefenderVisual('ryder');
        ryderVisual.group.position.y = 0.38;
        ryderVisual.group.rotation.y = Math.PI;
        kingKeepGroup.add(ryderVisual.group);
      }
    }

    Models.ensureDefenderModelsLoaded(() => {
      rebuildAllDefenderVisuals();
    });

    function syncDefenderEntities(state, time) {
      const activeUids = new Set();
      for (const pl of state.placements) {
        activeUids.add(pl.uid);
        let rec = defenderMeshes.get(pl.uid);
        if (!rec) {
          const spec = Rules.DEFENDER_MAP[pl.unitId] || Rules.DEFENDER_UNITS[0];
          const wrapper = new THREE.Group();
          const shadow = new THREE.Mesh(sharedGeo.shadowDisc, shadowMat);
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.y = 0.07;
          wrapper.add(shadow);

          const ring = new THREE.Mesh(sharedGeo.ringDisc, classRingMats[spec.combatClass] || classRingMats.warrior);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.075;
          ring.scale.setScalar(1.1);
          wrapper.add(ring);

          const visual = Models.createDefenderVisual(pl.unitId);
          wrapper.add(visual.group);

          const hpBar = createHpBillboard(1.1, 0.13, hpGreenMat);
          hpBar.group.position.set(0, visual.height + 0.36, 0);
          wrapper.add(hpBar.group);

          scene.add(wrapper);
          rec = { wrapper, visual, hpBar, ring, unitId: pl.unitId };
          defenderMeshes.set(pl.uid, rec);
        }

        rec.wrapper.position.set(pl.x, 0.04, pl.z);
        rec.visual.group.rotation.y = pl.faceYaw;
        rec.visual.animate(time, pl.animState, pl.attackAnimTimer, pl.uid * 1.13);
        rec.hpBar.setRatio(pl.hp / Math.max(1, pl.maxHp));
        rec.hpBar.group.visible = state.phase === 'combat' || pl.hp < pl.maxHp;
        rec.hpBar.group.quaternion.copy(camera.quaternion);
        rec.ring.visible = pl.alive;
      }

      for (const [uid, rec] of defenderMeshes.entries()) {
        if (!activeUids.has(uid)) {
          scene.remove(rec.wrapper);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.visual.group);
          defenderMeshes.delete(uid);
        }
      }
    }

    let frameCounter = 0;
    let crowdLodActive = false;

    function syncEnemyEntities(state, time, dt) {
      const enemyCount = state.enemies.length;
      crowdLodActive = enemyCount >= 20;
      const moderateCrowd = enemyCount >= 12 && !crowdLodActive;

      // Dynamically drop DPR to 1.0 during 20+ enemy Endless swarms to save fragment fill-rate
      const targetDpr = crowdLodActive || isSoftwareGl ? 1 : maxDeviceDpr;
      if (Math.abs(targetDpr - currentPixelRatio) > 0.05) {
        currentPixelRatio = targetDpr;
        renderer.setPixelRatio(currentPixelRatio);
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          renderer.setSize(rect.width, rect.height, false);
        }
      }

      const activeUids = new Set();
      for (const e of state.enemies) {
        activeUids.add(e.uid);
        let rec = enemyMeshes.get(e.uid);
        if (!rec) {
          const wrapper = new THREE.Group();
          const shadow = new THREE.Mesh(sharedGeo.shadowDisc, shadowMat);
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.y = 0.07;
          shadow.scale.setScalar(0.85 * Math.sqrt(e.scale || 1));
          wrapper.add(shadow);

          const ring = new THREE.Mesh(sharedGeo.ringDisc, classRingMats[e.combatClass] || classRingMats.warrior);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.075;
          const ringScaleMult = e.isBoss ? 1.85 : e.isMiniBoss ? 1.42 : 1.0;
          ring.scale.setScalar(ringScaleMult * Math.sqrt(e.scale || 1));
          wrapper.add(ring);

          const visual = Models.createEnemyVisual(e);
          wrapper.add(visual.group);

          const eBox = new THREE.Box3().setFromObject(visual.visualRoot);
          const barY = Math.min(4.15, Math.max(1.35, (Number.isFinite(eBox.max.y) ? eBox.max.y : (e.scale || 1) * 1.15) + 0.34));

          const hpBar = createHpBillboard(
            e.isBoss ? 2.2 : e.isMiniBoss ? 1.65 : 1.15,
            e.isBoss ? 0.22 : e.isMiniBoss ? 0.18 : 0.14,
            hpRedMat
          );
          hpBar.group.position.set(0, barY, 0);
          wrapper.add(hpBar.group);

          scene.add(wrapper);
          rec = { wrapper, visual, hpBar, shadow };
          enemyMeshes.set(e.uid, rec);
        }

        if (crowdLodActive && !e.isBoss) {
          if (Models.simplifyEnemyForCrowdLod) {
            Models.simplifyEnemyForCrowdLod(rec.visual.visualRoot);
          }
          rec.shadow.visible = false;
        } else {
          rec.shadow.visible = true;
        }

        const liteSkip = crowdLodActive
          ? !e.isBoss
          : moderateCrowd
            ? ((e.uid + frameCounter) % 2 !== 0)
            : false;

        rec.wrapper.position.set(e.x, 0.04, e.z);
        rec.visual.group.rotation.y = e.faceYaw;
        rec.visual.animate(time, dt, e, { crowdLod: crowdLodActive && !e.isBoss, liteSkip });
        rec.hpBar.setRatio(e.hp / Math.max(1, e.maxHp));
        rec.hpBar.group.quaternion.copy(camera.quaternion);
      }

      for (const [uid, rec] of enemyMeshes.entries()) {
        if (!activeUids.has(uid)) {
          scene.remove(rec.wrapper);
          if (Models.disposeObject3DSafely) {
            Models.disposeObject3DSafely(rec.visual.group);
          }
          enemyMeshes.delete(uid);
        }
      }
    }

    function syncProjectiles(state) {
      const activeUids = new Set();
      for (const pr of state.projectiles) {
        activeUids.add(pr.uid);
        let rec = projectileMeshes.get(pr.uid);
        if (!rec) {
          const mat = new THREE.MeshStandardMaterial({
            color: pr.color || '#facc15',
            emissive: pr.color || '#facc15',
            emissiveIntensity: 0.9,
            roughness: 0.2,
          });
          const mesh = new THREE.Mesh(sharedGeo.projSphere, mat);
          mesh.scale.setScalar(pr.fromUnitId === 'marshall' || pr.fromUnitId === 'ryder' ? 1.55 : pr.fromSide === 'enemy' ? 1.05 : 1.28);
          scene.add(mesh);
          rec = { mesh, mat };
          projectileMeshes.set(pr.uid, rec);
        }
        rec.mesh.position.set(pr.x, pr.y || 0.95, pr.z);
      }

      for (const [uid, rec] of projectileMeshes.entries()) {
        if (!activeUids.has(uid)) {
          scene.remove(rec.mesh);
          rec.mat.dispose();
          projectileMeshes.delete(uid);
        }
      }
    }

    function spawnBurstEffect(x, z, color = '#facc15') {
      const maxRings = crowdLodActive ? 6 : 16;
      while (slashEffects.length >= maxRings) {
        const oldest = slashEffects.shift();
        if (oldest) {
          scene.remove(oldest.ring);
          oldest.mat.dispose();
        }
      }
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(sharedGeo.slashTorus, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.35, z);
      ring.scale.setScalar(0.35);
      scene.add(ring);
      slashEffects.push({ ring, mat, age: 0 });
    }

    function worldToScreen(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = canvas.getBoundingClientRect();
      return {
        x: (v.x * 0.5 + 0.5) * rect.width,
        y: (-v.y * 0.5 + 0.5) * rect.height,
      };
    }

    function updateResponsiveCamera() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const aspect = w / h;
      if (canvas.width !== Math.round(w * currentPixelRatio) ||
          canvas.height !== Math.round(h * currentPixelRatio)) {
        renderer.setSize(w, h, false);
      }
      camera.aspect = aspect;
      if (aspect < 0.78) {
        camera.fov = 49;
        camera.position.set(0, 18.8, 24.4);
        camera.lookAt(0, 0.3, -1.35);
      } else if (aspect < 1.15) {
        camera.fov = 45;
        camera.position.set(0, 16.5, 21.0);
        camera.lookAt(0, 0.4, -0.6);
      } else {
        camera.fov = 42;
        camera.position.set(0, 15.8, 20.6);
        camera.lookAt(0, 0.45, -0.65);
      }
      camera.updateProjectionMatrix();
    }

    // Raycast Grid Tile Picking (active ONLY during Build Phase)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = null;

    function pickTileFromClient(clientX, clientY) {
      const state = getState();
      if (!state || state.status !== 'playing' || state.phase !== 'build') return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(tileMeshes, false);
      if (hits.length > 0 && hits[0].object && hits[0].object.userData) {
        return {
          col: hits[0].object.userData.col,
          row: hits[0].object.userData.row,
        };
      }
      return null;
    }

    canvas.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 28) return;
      const picked = pickTileFromClient(e.clientX, e.clientY);
      if (picked && onTapTile) {
        onTapTile(picked.col, picked.row, e.clientX, e.clientY);
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    let disposed = false;
    let lastMs = performance.now();
    let elapsedTime = 0;

    function afterDraw(callback) {
      if (!isSoftwareGl) {
        requestAnimationFrame(callback);
        return;
      }
      const gl = renderer.getContext();
      if (gl && typeof gl.fenceSync === 'function' && gl.SYNC_GPU_COMMANDS_COMPLETE !== undefined) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.SIGNALED || status === undefined) {
            gl.deleteSync(sync);
            requestAnimationFrame(callback);
          } else {
            setTimeout(poll, 4);
          }
        };
        poll();
      } else {
        requestAnimationFrame(callback);
      }
    }

    function renderLoop(nowMs) {
      if (disposed) return;
      frameCounter += 1;
      const rawDt = Math.max(0, Math.min(0.05, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      elapsedTime += rawDt;

      updateResponsiveCamera();

      if (onFrame) {
        onFrame(rawDt, elapsedTime);
      }

      const state = getState();
      if (state) {
        // Show placement grid tiles ONLY during build phase (hidden during combat!)
        const tilesVisible = state.status === 'playing' && state.phase === 'build';
        const selectedUnit = Rules.DEFENDER_MAP[state.selectedUnitId];
        const showPlaceHints = tilesVisible && selectedUnit && state.gold >= selectedUnit.cost;
        for (const t of gridTiles) {
          t.mesh.visible = tilesVisible;
          if (!tilesVisible) continue;
          const occupied = Boolean(Rules.getPlacementAtTilePure(state, t.col, t.row));
          if (showPlaceHints && !occupied) {
            const recMatch = Rules.isTileRecommendedForClass(selectedUnit.combatClass, t.row);
            const pulse = 0.25 + 0.18 * Math.sin(elapsedTime * 5 + t.row * 0.4);
            t.mat.emissiveIntensity = recMatch ? pulse + 0.14 : 0.08;
            t.border.material.opacity = recMatch ? 0.92 : 0.48;
          } else {
            t.mat.emissiveIntensity = 0.06;
            t.border.material.opacity = occupied ? 0.18 : 0.35;
          }
        }

        // Airport beacon radar + spawn portal vortex spin
        if (airportRig && airportRig.radarScope) {
          airportRig.radarScope.rotation.y = elapsedTime * 1.1;
        }
        portalVortex.rotation.z = elapsedTime * 1.4;
        portalVortexMat.opacity = 0.48 + 0.16 * Math.sin(elapsedTime * 3.2);

        // Ryder King bar + subtle lookout bounce
        ryderVisual.animate(elapsedTime, state.ryderAtkCooldown > 0.55 ? 'attack' : 'idle', state.ryderAtkCooldown > 0.55 ? 0.2 : 0, 0);
        ryderHpBar.setRatio(state.ryderHp / Math.max(1, state.ryderMaxHp));
        ryderHpBar.group.quaternion.copy(camera.quaternion);

        syncDefenderEntities(state, elapsedTime);
        syncEnemyEntities(state, elapsedTime, rawDt * (state.speedMult || 1));
        syncProjectiles(state);
      }

      // Step slash / KO ring bursts
      for (let i = slashEffects.length - 1; i >= 0; i--) {
        const eff = slashEffects[i];
        eff.age += rawDt;
        if (eff.age >= 0.42) {
          scene.remove(eff.ring);
          eff.mat.dispose();
          slashEffects.splice(i, 1);
        } else {
          const u = eff.age / 0.42;
          eff.ring.scale.setScalar(0.35 + u * 1.25);
          eff.mat.opacity = 0.85 * (1 - u);
        }
      }

      renderer.render(scene, camera);
      afterDraw(renderLoop);
    }

    updateResponsiveCamera();
    renderer.render(scene, camera);
    afterDraw(renderLoop);

    return {
      spawnBurstEffect,
      worldToScreen,
      getTileScreenCenter(col, row) {
        const w = Rules.tileToWorldPosPure(col, row);
        return worldToScreen(w.x, 0.2, w.z);
      },
      getVisibleTileCount() {
        let n = 0;
        for (const t of tileMeshes) {
          if (t.visible) n += 1;
        }
        return n;
      },
      getPerfStats() {
        const s = getState();
        return {
          enemyCount: s && s.enemies ? s.enemies.length : 0,
          crowdLodActive,
          pixelRatio: currentPixelRatio,
        };
      },
      destroy() {
        disposed = true;
        renderer.dispose();
      },
    };
  }

  root.PawPokeScene = {
    createBattleScene,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

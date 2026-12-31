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

  function createRunwaySurfaceTexture(maxAniso, texScale = 1) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(512 * texScale);
    cv.height = Math.round(1024 * texScale);
    const ctx = cv.getContext('2d');
    if (texScale !== 1) ctx.scale(texScale, texScale);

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

  function createApronTexture(maxAniso, texScale = 1) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(512 * texScale);
    cv.height = Math.round(256 * texScale);
    const ctx = cv.getContext('2d');
    if (texScale !== 1) ctx.scale(texScale, texScale);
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

  function createHelipadTexture(maxAniso, texScale = 1) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(256 * texScale);
    cv.height = Math.round(256 * texScale);
    const ctx = cv.getContext('2d');
    if (texScale !== 1) ctx.scale(texScale, texScale);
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

  function createShoulderHazardTexture(maxAniso, texScale = 1) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(256 * texScale);
    cv.height = Math.round(256 * texScale);
    const ctx = cv.getContext('2d');
    if (texScale !== 1) ctx.scale(texScale, texScale);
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

  function buildAdventureBayAirportHorizon(scene, maxAniso, isLowEnd = false) {
    const texScale = isLowEnd ? 0.5 : 1;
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

    // Subtle light cyan coastal wave shimmer rim bordering the wider peninsula
    const foamMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.42 });
    const foamSouthL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 26.8), foamMat);
    foamSouthL.position.set(-8.05, -0.2, -1.6);
    const foamSouthR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 26.8), foamMat);
    foamSouthR.position.set(8.05, -0.2, -1.6);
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

    // Coastal tan rocky cliffs behind the sand beach + winding road up to bay hills
    const cliffMat = new THREE.MeshStandardMaterial({ color: '#c4b59d', roughness: 0.9 });
    for (let cx = -34; cx <= 34; cx += 11) {
      const cliff = new THREE.Mesh(
        new THREE.BoxGeometry(10.5, 2.2 + ((cx * cx) % 3) * 0.4, 3.6),
        cliffMat
      );
      cliff.position.set(cx, 0.9, -35.8);
      scene.add(cliff);
    }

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
    bankL.position.set(-13.5, -0.09, -6.9);
    const bankR = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.28, 7.6), grassBankMat);
    bankR.position.set(13.5, -0.09, -6.9);
    scene.add(bankL, bankR);

    const hazardTex = createShoulderHazardTexture(maxAniso, texScale);
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.75 });
    const shoulderL = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), hazardMat);
    shoulderL.rotation.x = -Math.PI / 2;
    shoulderL.position.set(-9.85, 0.06, -5.8);
    const shoulderR = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), hazardMat);
    shoulderR.rotation.x = -Math.PI / 2;
    shoulderR.position.set(9.85, 0.06, -5.8);
    scene.add(shoulderL, shoulderR);

    // Coastal pine trees on side banks & far north shore
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });
    const treeLeafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
    [
      [-11.8, -7.8, 0.95], [-13.9, -5.8, 1.1], [-15.4, -8.2, 1.0], [-16.6, -12.6, 1.15],
      [11.8, -7.8, 0.95], [13.9, -5.8, 1.1], [15.4, -8.2, 1.0], [16.6, -12.6, 1.15],
      [-14, -22, 1.3], [-9, -24, 1.15], [9, -24, 1.2], [14, -22, 1.3],
    ].forEach(([tx, tz, sc]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.34 * sc, 1.2 * sc, 7), treeTrunkMat);
      trunk.position.set(tx, 0.55 * sc, tz);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15 * sc, 2.5 * sc, 8), treeLeafMat);
      crown.position.set(tx, 1.95 * sc, tz);
      scene.add(trunk, crown);
    });

    // Main Dark Charcoal Asphalt Runway (Enlarged Combat Grid Lane)
    const runwayTex = createRunwaySurfaceTexture(maxAniso, texScale);
    const runwayDeck = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.26, 26.8),
      new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.84 })
    );
    runwayDeck.position.set(0, -0.13, -1.6);
    scene.add(runwayDeck);

    const runwayOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(15.0, 26.5),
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
    const apronTex = createApronTexture(maxAniso, texScale);
    const apronDeck = new THREE.Mesh(
      new THREE.BoxGeometry(38.0, 0.26, 10.6),
      new THREE.MeshStandardMaterial({ color: '#3b424c', roughness: 0.84 })
    );
    apronDeck.position.set(0, -0.132, -13.6);
    scene.add(apronDeck);

    const apronOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(37.6, 10.2),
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
      for (const bx of [-7.28, 7.28]) {
        const cap = new THREE.Mesh(baseCapGeo, baseCapMat);
        cap.position.set(bx, 0.04, bz);
        const bulb = new THREE.Mesh(beaconGeo, beaconMat);
        bulb.position.set(bx, 0.14, bz);
        scene.add(cap, bulb);
      }
    }

    // --- Detailed Adventure Bay Airport Landmark Skyline (Centered North Backdrop z = -16.8) ---
    const airportGroup = new THREE.Group();
    airportGroup.position.set(0, 0, -16.8);

    const towerSilverMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.14 });
    const towerConcreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.65, metalness: 0.08 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 });
    const pawBlueMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 });
    const pawNavyMat = new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.45 });
    const pawRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.36 });
    const pawDarkRedMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.45 });
    const pawGoldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.32 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.38,
      roughness: 0.14,
      metalness: 0.2,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });

    // Helper: 3D Winged PAW Patrol Crest Badge
    function buildPawCrest(scale = 1) {
      const g = new THREE.Group();
      const shieldOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.18, 18), pawRedMat);
      shieldOuter.rotation.x = Math.PI / 2;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.32, 0.11), pawGoldMat);
      wingL.position.set(-0.78, 0.04, -0.04);
      wingL.rotation.z = 0.14;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.32, 0.11), pawGoldMat);
      wingR.position.set(0.78, 0.04, -0.04);
      wingR.rotation.z = -0.14;
      const shieldInner = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.21, 16), pawBlueMat);
      shieldInner.rotation.x = Math.PI / 2;
      const pawPad = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.08, 12), whiteMat);
      pawPad.rotation.x = Math.PI / 2;
      pawPad.position.set(0, -0.09, 0.1);
      g.add(shieldOuter, wingL, wingR, shieldInner, pawPad);
      const toeGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.08, 8);
      [[-0.2, 0.04], [-0.075, 0.16], [0.075, 0.16], [0.2, 0.04]].forEach(([tx, ty]) => {
        const toe = new THREE.Mesh(toeGeo, whiteMat);
        toe.rotation.x = Math.PI / 2;
        toe.position.set(tx, ty, 0.1);
        g.add(toe);
      });
      g.scale.setScalar(scale);
      return g;
    }

    // 1. Central PAW Patrol Airport Lookout Control Tower (multi-part architecture)
    const towerBasePedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.78, 0.9, 18), towerSilverMat);
    towerBasePedestal.position.y = 0.45;
    const baseCollarBlue = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.52, 0.24, 18), pawBlueMat);
    baseCollarBlue.position.y = 0.95;
    // Recessed Double Hangar Entrance Door at Tower Base
    const baseDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 0.35), pawNavyMat);
    baseDoorFrame.position.set(0, 0.45, 1.48);
    const baseDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.7, 0.39), darkSteelMat);
    baseDoorGlass.position.set(0, 0.38, 1.51);
    const baseDoorBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.41), whiteMat);
    baseDoorBar.position.set(0, 0.38, 1.52);

    const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.38, 4.7, 18), towerSilverMat);
    mainShaft.position.y = 3.25;
    // Vertical structural shaft ribs
    for (const rx of [-1.08, 1.08]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.56), towerConcreteMat);
      fin.position.set(rx, 3.15, 0.2);
      airportGroup.add(fin);
    }
    // Front Elevator Window Strip + Floor Rung Dividers + Elevator Cab
    const elevTrack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 4.2, 2.42), pawBlueMat);
    elevTrack.position.y = 3.1;
    const elevGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.9, 2.46), glassMat);
    elevGlass.position.y = 3.1;
    airportGroup.add(elevTrack, elevGlass);
    for (let fy = 1.65; fy <= 4.65; fy += 0.75) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 2.5), whiteMat);
      rung.position.y = fy;
      airportGroup.add(rung);
    }

    // Tiered Blue Observation Deck + Underside Support Ribs
    const obsDeckLower = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 1.36, 1.12, 20), pawBlueMat);
    obsDeckLower.position.y = 5.65;
    const obsDeckRim = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.48, 0.22, 20), whiteMat);
    obsDeckRim.position.y = 6.18;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 0.45), pawNavyMat);
      rib.position.set(Math.sin(ang) * 1.78, 5.45, Math.cos(ang) * 1.78);
      rib.rotation.y = ang;
      rib.rotation.x = 0.52;
      airportGroup.add(rib);
    }

    // Wraparound Panoramic Control-Room Windows + Vertical Dark Window Mullions + Safety Railing Posts
    const obsGlass = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.28, 1.0, 20), glassMat);
    obsGlass.position.y = 6.72;
    for (let a = 0; a < 10; a++) {
      const ang = (a / 10) * Math.PI * 2;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.04, 0.14), darkSteelMat);
      mullion.position.set(Math.sin(ang) * 2.34, 6.72, Math.cos(ang) * 2.34);
      mullion.rotation.y = ang;
      airportGroup.add(mullion);
    }
    const railRing = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.055, 6, 24), whiteMat);
    railRing.rotation.x = Math.PI / 2;
    railRing.position.y = 6.5;
    airportGroup.add(railRing);

    // Conical Crimson Lookout Roof + Structural Roof Seam Ribs + Rotating Yellow Periscope
    const roofEave = new THREE.Mesh(new THREE.CylinderGeometry(2.96, 2.96, 0.18, 20), pawDarkRedMat);
    roofEave.position.y = 7.26;
    const obsRoof = new THREE.Mesh(new THREE.ConeGeometry(2.92, 1.48, 20), pawRedMat);
    obsRoof.position.y = 8.05;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.65, 0.12), pawDarkRedMat);
      seam.position.set(Math.sin(ang) * 1.45, 8.0, Math.cos(ang) * 1.45);
      seam.rotation.y = ang;
      seam.rotation.x = -0.96;
      airportGroup.add(seam);
    }
    const radarMount = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.48, 12), pawBlueMat);
    radarMount.position.y = 8.82;
    const radarScope = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.92, 12), pawGoldMat);
    radarScope.rotation.z = Math.PI * 0.42;
    radarScope.position.set(0.18, 9.18, 0);
    const radarLens = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), glassMat);
    radarLens.rotation.z = Math.PI * 0.42;
    radarLens.position.set(0.62, 9.3, 0);

    // Front Winged PAW Emblem below Control Deck
    const mainPawCrest = buildPawCrest(1.12);
    mainPawCrest.position.set(0, 4.78, 1.32);

    airportGroup.add(
      towerBasePedestal, baseCollarBlue, baseDoorFrame, baseDoorGlass, baseDoorBar,
      mainShaft, obsDeckLower, obsDeckRim, obsGlass, roofEave, obsRoof,
      radarMount, radarScope, radarLens, mainPawCrest
    );

    // 2. West Side Helipad Tower + Windowed Gallery + Entrance Archway + Skybridge
    const westPylonBase = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.22, 0.7, 16), towerConcreteMat);
    westPylonBase.position.set(-6.2, 0.35, 0.8);
    const westDoor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.35), darkSteelMat);
    westDoor.position.set(-6.2, 0.38, 1.85);
    const westPylon = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.02, 2.7, 16), towerSilverMat);
    westPylon.position.set(-6.2, 1.85, 0.8);
    const westWinCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.02, 0.62, 18), towerConcreteMat);
    westWinCollar.position.set(-6.2, 3.05, 0.8);
    const westWinBand = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.34, 18), darkSteelMat);
    westWinBand.position.set(-6.2, 3.08, 0.8);

    const helipadTex = createHelipadTexture(maxAniso, texScale);
    const westHeliDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.62, 1.44, 0.36, 22),
      [
        pawBlueMat,
        new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.45 }),
        pawBlueMat,
      ]
    );
    westHeliDeck.position.set(-6.2, 3.54, 0.8);
    // 4 perimeter helipad edge lights
    const heliBeaconGeo = new THREE.SphereGeometry(0.11, 8, 6);
    [[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1.4]].forEach(([ox, oz]) => {
      const hb = new THREE.Mesh(heliBeaconGeo, beaconMat);
      hb.position.set(-6.2 + ox, 3.74, 0.8 + oz);
      airportGroup.add(hb);
    });

    // Skybridge Tube with Window Portholes & Structural Rings
    const westBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 5.2, 12), towerSilverMat);
    westBridge.rotation.z = Math.PI / 2;
    westBridge.rotation.y = -0.14;
    westBridge.position.set(-3.1, 3.0, 0.4);
    for (const bx of [-4.6, -3.5, -2.4, -1.4]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.16, 12), pawBlueMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(bx, 3.0, 0.4 + (bx + 3.1) * -0.14);
      const port = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), glassMat);
      port.rotation.x = Math.PI / 2;
      port.position.set(bx + 0.5, 3.02, 0.72 + (bx + 3.1) * -0.14);
      airportGroup.add(collar, port);
    }

    // Airport Entrance Archway between West Tower and Central Tower + Gate Bollards
    const archGateOuter = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.24, 10, 22, Math.PI), towerConcreteMat);
    archGateOuter.position.set(-3.1, 0.1, 0.55);
    const archGateInner = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 8, 20, Math.PI), pawRedMat);
    archGateInner.position.set(-3.1, 0.1, 0.58);
    const bollardGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.78, 10);
    [-3.7, -2.5].forEach((gx) => {
      const boll = new THREE.Mesh(bollardGeo, pawGoldMat);
      boll.position.set(gx, 0.38, 0.65);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 10), pawRedMat);
      tip.position.set(gx, 0.72, 0.65);
      airportGroup.add(boll, tip);
    });
    airportGroup.add(westPylonBase, westDoor, westPylon, westWinCollar, westWinBand, westHeliDeck, westBridge, archGateOuter, archGateInner);

    // 3. East Control Silo + Windowed Skybridge + Detailed Curved Quonset Red Hangar Garage
    const eastSilo = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 3.5, 16), pawBlueMat);
    eastSilo.position.set(3.4, 1.75, 0.2);
    for (const sy of [1.2, 2.3]) {
      const siloBand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 16), towerSilverMat);
      siloBand.position.set(3.4, sy, 0.2);
      airportGroup.add(siloBand);
    }
    const eastSiloCap = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.88, 0.48, 16), towerSilverMat);
    eastSiloCap.position.set(3.4, 3.6, 0.2);
    const eastSiloDome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), pawNavyMat);
    eastSiloDome.position.set(3.4, 3.82, 0.2);
    const eastBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.8, 12), towerSilverMat);
    eastBridge.rotation.z = Math.PI / 2;
    eastBridge.position.set(1.75, 2.95, 0.1);
    const eastBridgeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 12), pawBlueMat);
    eastBridgeCollar.rotation.z = Math.PI / 2;
    eastBridgeCollar.position.set(1.75, 2.95, 0.1);

    // Quonset Red Hangar Body + Flanking Grey Side Berms + Ribbed Red Barrel Roof + Multi-Pane Door
    const hangarBody = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.68, 3.55), towerSilverMat);
    hangarBody.position.set(6.4, 0.84, 0.95);
    // Flanking angled side buttress berms
    const bermL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, 3.35), towerConcreteMat);
    bermL.position.set(4.52, 0.65, 0.95);
    bermL.rotation.z = 0.22;
    const bermR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, 3.35), towerConcreteMat);
    bermR.position.set(8.28, 0.65, 0.95);
    bermR.rotation.z = -0.22;

    const hangarRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(1.76, 1.76, 3.6, 18, 1, false, 0, Math.PI),
      pawRedMat
    );
    hangarRoof.rotation.z = Math.PI / 2;
    hangarRoof.rotation.y = Math.PI / 2;
    hangarRoof.position.set(6.4, 1.66, 0.95);
    // Raised silver structural roof ribs along Quonset roof
    for (let rz = -0.55; rz <= 2.45; rz += 0.75) {
      const roofRib = new THREE.Mesh(
        new THREE.TorusGeometry(1.78, 0.065, 6, 16, Math.PI),
        towerSilverMat
      );
      roofRib.position.set(6.4, 1.66, rz);
      airportGroup.add(roofRib);
    }
    // Hangar Multi-Pane Glass & Steel Roll-Up Door
    const hangarFrame = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.48, 0.16), pawDarkRedMat);
    hangarFrame.position.set(6.4, 0.76, 2.7);
    const hangarDoor = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.3, 0.19), darkSteelMat);
    hangarDoor.position.set(6.4, 0.68, 2.71);
    for (let dx = -0.68; dx <= 0.68; dx += 0.68) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.28, 0.22), towerSilverMat);
      vBar.position.set(6.4 + dx, 0.68, 2.72);
      airportGroup.add(vBar);
    }
    for (const dy of [0.46, 0.84, 1.18]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.06, 0.22), towerSilverMat);
      hBar.position.set(6.4, dy, 2.72);
      airportGroup.add(hBar);
    }
    // PAW Badge Crest mounted on front gable above hangar door + yellow doorway bollards
    const hangarCrest = buildPawCrest(0.62);
    hangarCrest.position.set(6.4, 2.38, 2.76);
    [-1.32, 1.32].forEach((bx) => {
      const b = new THREE.Mesh(bollardGeo, pawGoldMat);
      b.position.set(6.4 + bx, 0.36, 2.95);
      airportGroup.add(b);
    });

    // 4. Parked Rescue Mini-Jet Prop on West Apron & Airfield Windsock Mast (matching reference details)
    const jetFuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.2, 12), pawRedMat);
    jetFuselage.rotation.z = Math.PI / 2;
    jetFuselage.rotation.y = 0.25;
    jetFuselage.position.set(-13.8, 0.45, 2.6);
    const jetWing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 2.75), whiteMat);
    jetWing.rotation.y = 0.25;
    jetWing.position.set(-13.7, 0.42, 2.6);
    const jetTail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 0.1), pawRedMat);
    jetTail.position.set(-14.7, 0.78, 2.35);

    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.5, 8), towerSilverMat);
    mastPole.position.set(-9.4, 1.25, 3.2);
    const windSock = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.95, 10), pawGoldMat);
    windSock.rotation.z = -Math.PI * 0.46;
    windSock.position.set(-8.9, 2.35, 3.2);

    airportGroup.add(
      eastSilo, eastSiloCap, eastSiloDome, eastBridge, eastBridgeCollar,
      hangarBody, bermL, bermR, hangarRoof, hangarFrame, hangarDoor, hangarCrest,
      jetFuselage, jetWing, jetTail, mastPole, windSock
    );
    scene.add(airportGroup);

    return { radarScope, helipadTex };
  }

  function createBattleScene(opts) {
    const canvas = opts.canvas;
    const getState = opts.getState;
    const onTapTile = opts.onTapTile;
    const onFrame = opts.onFrame;

    const isLowPowerHardware = typeof navigator !== 'undefined' && (
      (Number(navigator.deviceMemory || 0) > 0 && Number(navigator.deviceMemory) <= 4) ||
      (Number(navigator.hardwareConcurrency || 0) > 0 && Number(navigator.hardwareConcurrency) <= 4)
    );

    let renderer = null;
    let isSoftwareGl = false;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isLowPowerHardware,
        powerPreference: isLowPowerHardware ? 'default' : 'high-performance',
      });
    } catch {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: false });
    }
    isSoftwareGl = isSoftwareWebGLRenderer(renderer);
    root.isSoftwareWebGL = isSoftwareGl;
    const isLowEndDevice = isSoftwareGl || isLowPowerHardware;

    const maxDeviceDpr = isSoftwareGl
      ? 1
      : isLowEndDevice
        ? Math.min(window.devicePixelRatio || 1, 1.15)
        : Math.min(window.devicePixelRatio || 1, 2);
    let currentPixelRatio = maxDeviceDpr;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(currentPixelRatio);
    let contextLost = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      contextLost = true;
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      contextLost = false;
    }, false);
    if (Models && typeof Models.setSharedRenderer === 'function') {
      Models.setSharedRenderer(renderer);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 34, 88);

    if (root.RoomEnvironment && !isLowEndDevice) {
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
    scene.add(new THREE.HemisphereLight('#ffffff', '#0284c7', isLowEndDevice ? 1.14 : 0.96));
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

    const markSharedMat = (mat) => {
      mat.userData._sharedAsset = true;
      return mat;
    };

    const shadowMat = markSharedMat(new THREE.MeshBasicMaterial({
      color: '#0f172a',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }));
    const hpBgMat = markSharedMat(new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide }));
    const hpGreenMat = markSharedMat(new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide }));
    const hpRedMat = markSharedMat(new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide }));
    const hpGoldMat = markSharedMat(new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }));

    const classRingMats = {
      warrior: markSharedMat(new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.82 })),
      ranger: markSharedMat(new THREE.MeshBasicMaterial({ color: '#16a34a', side: THREE.DoubleSide, transparent: true, opacity: 0.82 })),
      mage: markSharedMat(new THREE.MeshBasicMaterial({ color: '#8b5cf6', side: THREE.DoubleSide, transparent: true, opacity: 0.82 })),
    };

    const maxAniso = isLowEndDevice
      ? 1
      : (renderer.capabilities && renderer.capabilities.getMaxAnisotropy
          ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
          : 1);
    const airportRig = buildAdventureBayAirportHorizon(scene, maxAniso, isLowEndDevice);

    // Zone Divider Banner (Front Tank Zone vs Back Ranged Zone across the enlarged asphalt runway)
    const zoneLine = new THREE.Mesh(
      new THREE.BoxGeometry(14.0, 0.025, 0.16),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.28 })
    );
    zoneLine.position.set(0, 0.015, -0.025);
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

    const ryderHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.28, 1.85, 12),
      markSharedMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    );
    ryderHitbox.position.y = 0.92;
    ryderHitbox.userData = { isRyder: true };
    kingKeepGroup.add(ryderHitbox);

    const ryderUpgradeRingMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ryderUpgradeRing = new THREE.Mesh(new THREE.RingGeometry(2.42, 2.72, 28), ryderUpgradeRingMat);
    ryderUpgradeRing.rotation.x = -Math.PI / 2;
    ryderUpgradeRing.position.y = 0.39;
    ryderUpgradeRing.visible = false;
    kingKeepGroup.add(ryderUpgradeRing);

    scene.add(kingKeepGroup);

    // --- Interactive 5x6 Grid Tiles (visible ONLY during build phase) ---
    const gridTiles = [];
    const tileMeshes = [];
    const tileGeo = new THREE.BoxGeometry(2.38, 0.06, 1.92);
    const tileBorderGeo = new THREE.RingGeometry(0.80, 0.98, 4);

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
    const defenderHitboxes = [];
    const hitboxGeo = new THREE.BoxGeometry(1.94, 1.15, 1.50);
    const hitboxMat = markSharedMat(new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }));
    const enemyMeshes = new Map();
    const projectileMeshes = new Map();
    const acidPoolMeshes = new Map();
    const continuousLaserMeshes = new Map();
    const slashEffects = [];
    const customEffects = [];
    let earthquakeShakeTimer = 0;
    const _projVecA = new THREE.Vector3();
    const _projVecB = new THREE.Vector3();

    function rebuildAllDefenderVisuals() {
      for (const [uid, rec] of defenderMeshes.entries()) {
        const useMighty = Boolean(rec.isMighty);
        if (!rec.visual.isGlb && Models.hasLoadedDefender(rec.unitId, useMighty)) {
          rec.wrapper.remove(rec.visual.group);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.visual.group);
          const fresh = Models.createDefenderVisual(rec.unitId, null, useMighty);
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
      if (dragPreview && dragPreview.visual && !dragPreview.visual.isGlb && Models.hasLoadedDefender(dragPreview.unitId)) {
        dragPreview.wrapper.remove(dragPreview.visual.group);
        if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(dragPreview.visual.group);
        const freshDrag = Models.createDefenderVisual(dragPreview.unitId);
        freshDrag.group.rotation.y = Math.PI;
        dragPreview.wrapper.add(freshDrag.group);
        dragPreview.visual = freshDrag;
      }
    }

    Models.ensureDefenderModelsLoaded(
      () => {
        rebuildAllDefenderVisuals();
      },
      () => {
        const s = getState();
        return Boolean(s && s.status === 'playing' && s.phase === 'combat' && s.enemies && s.enemies.length >= 8);
      }
    );

    function createSpeedBoostAura(radScale = 1.0) {
      const g = new THREE.Group();
      const baseR = 0.78 * radScale;
      const discMat = new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(baseR, 24), discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.085;

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#4ade80',
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerRing = new THREE.Mesh(new THREE.RingGeometry(baseR * 0.82, baseR, 24), ringMat);
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.105;

      const haloMat = new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.84, baseR * 0.96, 1.35, 16, 1, true), haloMat);
      halo.position.y = 0.72;

      const sparks = [];
      const sparkGeo = new THREE.OctahedronGeometry(0.11 * Math.min(1.4, Math.sqrt(radScale)), 0);
      const sparkMat = new THREE.MeshBasicMaterial({ color: '#86efac', transparent: true, opacity: 0.92 });
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(sparkGeo, sparkMat);
        g.add(s);
        sparks.push({ mesh: s, ang: (i / 4) * Math.PI * 2, r: baseR * 0.92 });
      }
      g.add(disc, outerRing, halo);
      g.visible = false;
      g.userData = { discMat, ringMat, haloMat, outerRing, sparks };
      return g;
    }

    function animateSpeedBoostAura(aura, time, phase) {
      const ud = aura.userData;
      const pulse = 1.0 + 0.1 * Math.sin(time * 8 + phase);
      ud.outerRing.scale.setScalar(pulse);
      ud.ringMat.opacity = 0.72 + 0.2 * Math.sin(time * 8 + phase);
      ud.discMat.opacity = 0.2 + 0.08 * Math.sin(time * 6 + phase);
      ud.haloMat.opacity = 0.14 + 0.08 * Math.cos(time * 6 + phase);
      ud.sparks.forEach((sp, idx) => {
        const rise = (time * 1.45 + idx * 0.25 + phase * 0.1) % 1;
        const a = sp.ang + time * 3.4;
        sp.mesh.position.set(Math.cos(a) * sp.r, 0.22 + rise * 1.15, Math.sin(a) * sp.r);
        sp.mesh.rotation.y = time * 4;
      });
    }

    function createSlowRedAura(radScale = 1.0) {
      const g = new THREE.Group();
      const baseR = 0.82 * radScale;
      const discMat = new THREE.MeshBasicMaterial({
        color: '#b91c1c',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(baseR, 18), discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.09;

      // Angular jagged hexagon band + counter-tilted crimson snare rings (distinct from smooth green aura)
      const snareMat = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const hexRing = new THREE.Mesh(new THREE.RingGeometry(baseR * 0.78, baseR * 1.02, 6), snareMat);
      hexRing.rotation.x = -Math.PI / 2;
      hexRing.position.y = 0.115;

      const bandMat = new THREE.MeshBasicMaterial({
        color: '#f87171',
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const tiltRing = new THREE.Mesh(new THREE.TorusGeometry(baseR * 0.88, 0.055 * Math.min(1.6, radScale), 6, 12), bandMat);
      tiltRing.position.y = 0.52;
      tiltRing.rotation.x = Math.PI / 2.6;

      const weights = [];
      const wGeo = new THREE.TetrahedronGeometry(0.14 * Math.min(1.5, Math.sqrt(radScale)));
      const wMat = new THREE.MeshBasicMaterial({ color: '#dc2626', transparent: true, opacity: 0.9 });
      for (let i = 0; i < 4; i++) {
        const w = new THREE.Mesh(wGeo, wMat);
        g.add(w);
        weights.push({ mesh: w, ang: (i / 4) * Math.PI * 2, r: baseR * 0.96 });
      }
      g.add(disc, hexRing, tiltRing);
      g.visible = false;
      g.userData = { discMat, snareMat, bandMat, hexRing, tiltRing, weights };
      return g;
    }

    function animateSlowRedAura(aura, time, phase) {
      const ud = aura.userData;
      ud.hexRing.rotation.z = -time * 1.4 + phase;
      ud.tiltRing.rotation.z = time * 1.1;
      ud.snareMat.opacity = 0.68 + 0.22 * Math.sin(time * 4.5 + phase);
      ud.weights.forEach((wt, idx) => {
        const a = wt.ang - time * 1.35 + phase;
        const sink = 0.25 + 0.22 * Math.abs(Math.cos(time * 2.4 + idx));
        wt.mesh.position.set(Math.cos(a) * wt.r, sink, Math.sin(a) * wt.r);
        wt.mesh.rotation.x = time * 2.2;
      });
    }

    function createFearPurpleAura(radScale = 1.0) {
      const g = new THREE.Group();
      const baseR = 0.84 * radScale;
      const discMat = new THREE.MeshBasicMaterial({
        color: '#7e22ce',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(baseR, 24), discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.095;

      const haloMat = new THREE.MeshBasicMaterial({
        color: '#a855f7',
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.78, baseR * 0.94, 1.55, 16, 1, true), haloMat);
      pillar.position.y = 0.82;

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#c084fc',
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(baseR * 0.76, 0.05, 6, 18), ringMat);
      ringA.position.y = 0.78;
      ringA.rotation.x = Math.PI / 2.2;
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(baseR * 0.72, 0.045, 6, 18), ringMat);
      ringB.position.y = 1.05;
      ringB.rotation.y = Math.PI / 3;

      g.add(disc, pillar, ringA, ringB);
      g.visible = false;
      g.userData = { discMat, haloMat, ringMat, pillar, ringA, ringB };
      return g;
    }

    function animateFearPurpleAura(aura, time, phase) {
      const ud = aura.userData;
      const pulse = 0.94 + 0.08 * Math.sin(time * 7 + phase);
      ud.pillar.scale.set(pulse, 1, pulse);
      ud.ringA.rotation.z = time * 2.8 + phase;
      ud.ringB.rotation.x = Math.PI / 2.4 + Math.sin(time * 3.2 + phase) * 0.45;
      ud.ringB.rotation.z = -time * 2.4;
      ud.haloMat.opacity = 0.20 + 0.12 * Math.sin(time * 6 + phase);
      ud.discMat.opacity = 0.28 + 0.12 * Math.cos(time * 6 + phase);
    }

    function syncDefenderEntities(state, time) {
      const activeUids = new Set();
      for (const pl of state.placements) {
        if (!pl.alive) continue;
        activeUids.add(pl.uid);
        let rec = defenderMeshes.get(pl.uid);
        const wantMighty = Boolean(pl.isMighty);
        if (!rec) {
          if (!Models.hasLoadedDefender(pl.unitId, wantMighty) && typeof Models.loadDefenderGlbNow === 'function') {
            Models.loadDefenderGlbNow(pl.unitId, wantMighty);
          }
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

          const spdBoostAura = createSpeedBoostAura(1.02);
          wrapper.add(spdBoostAura);

          const slowRedAura = createSlowRedAura(1.0);
          wrapper.add(slowRedAura);

          const fearPurpleAura = createFearPurpleAura(1.02);
          wrapper.add(fearPurpleAura);

          const visual = Models.createDefenderVisual(pl.unitId, null, wantMighty);
          wrapper.add(visual.group);

          let skyeAura = null;
          if (pl.unitId === 'skye') {
            skyeAura = new THREE.Group();
            const healRad = Rules.SKYE_HEAL_RADIUS || 2.94;
            const discMat = new THREE.MeshBasicMaterial({
              color: '#f472b6',
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const disc = new THREE.Mesh(new THREE.CircleGeometry(healRad, 32), discMat);
            disc.rotation.x = -Math.PI / 2;
            disc.position.y = 0.085;

            const outerMat = new THREE.MeshBasicMaterial({
              color: '#ec4899',
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const outerRing = new THREE.Mesh(new THREE.RingGeometry(healRad * 0.93, healRad, 32), outerMat);
            outerRing.rotation.x = -Math.PI / 2;
            outerRing.position.y = 0.095;

            const innerMat = new THREE.MeshBasicMaterial({
              color: '#f9a8d4',
              transparent: true,
              opacity: 0.62,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const innerRing = new THREE.Mesh(new THREE.RingGeometry(healRad * 0.56, healRad * 0.63, 28), innerMat);
            innerRing.rotation.x = -Math.PI / 2;
            innerRing.position.y = 0.1;

            const sparkles = [];
            const sparkleGeo = new THREE.OctahedronGeometry(0.15, 0);
            const sparkleMat = new THREE.MeshBasicMaterial({
              color: '#fbcfe8',
              transparent: true,
              opacity: 0.88,
            });
            for (let sIdx = 0; sIdx < 6; sIdx++) {
              const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
              skyeAura.add(sp);
              sparkles.push({ mesh: sp, angle: (sIdx / 6) * Math.PI * 2, radius: healRad * (0.58 + (sIdx % 2) * 0.24) });
            }

            skyeAura.add(disc, outerRing, innerRing);
            wrapper.add(skyeAura);
            skyeAura.userData = { discMat, outerMat, innerMat, innerRing, outerRing, sparkles, sparkleMat };
            if (wantMighty && Rules.getPlacementStatsPure) {
              const st = Rules.getPlacementStatsPure(pl);
              skyeAura.scale.setScalar((st?.healRadius || healRad) / healRad);
            }
          }

          const hpBar = createHpBillboard(1.1, 0.13, hpGreenMat);
          hpBar.group.position.set(0, visual.height + 0.36, 0);
          wrapper.add(hpBar.group);

          const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
          hitbox.position.y = 0.58;
          hitbox.userData = { col: pl.col, row: pl.row, uid: pl.uid };
          wrapper.add(hitbox);
          defenderHitboxes.push(hitbox);

          scene.add(wrapper);
          rec = {
            wrapper,
            visual,
            hpBar,
            hitbox,
            ring,
            spdBoostAura,
            slowRedAura,
            fearPurpleAura,
            skyeAura,
            unitId: pl.unitId,
            isMighty: wantMighty,
          };
          defenderMeshes.set(pl.uid, rec);
        } else if (rec.isMighty !== wantMighty) {
          rec.isMighty = wantMighty;
          if (!Models.hasLoadedDefender(pl.unitId, wantMighty) && typeof Models.loadDefenderGlbNow === 'function') {
            Models.loadDefenderGlbNow(pl.unitId, wantMighty);
          }
          rec.wrapper.remove(rec.visual.group);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.visual.group);
          const fresh = Models.createDefenderVisual(pl.unitId, null, wantMighty);
          rec.wrapper.add(fresh.group);
          rec.visual = fresh;
          rec.hpBar.group.position.y = fresh.height + 0.36;
          if (rec.skyeAura && Rules.getPlacementStatsPure) {
            const st = Rules.getPlacementStatsPure(pl);
            const baseRad = Rules.SKYE_HEAL_RADIUS || 2.94;
            rec.skyeAura.scale.setScalar((st?.healRadius || baseRad) / baseRad);
          }
        }

        if (rec.hitbox) {
          rec.hitbox.userData.col = pl.col;
          rec.hitbox.userData.row = pl.row;
          rec.hitbox.visible = state.phase === 'build';
        }
        rec.wrapper.position.set(pl.x, 0.04, pl.z);
        rec.visual.group.rotation.y = pl.faceYaw;
        rec.visual.animate(time, pl.animState, pl.attackAnimTimer, pl.uid * 1.13);
        rec.hpBar.setRatio(pl.hp / Math.max(1, pl.maxHp));
        rec.hpBar.group.visible = state.phase === 'combat' || pl.hp < pl.maxHp;
        rec.hpBar.group.quaternion.copy(camera.quaternion);
        rec.ring.visible = true;
        if (rec.skyeAura) {
          const ud = rec.skyeAura.userData;
          const pulse = 0.96 + 0.045 * Math.sin(time * 3.8 + pl.uid);
          rec.skyeAura.visible = true;
          ud.outerRing.scale.setScalar(pulse);
          ud.innerRing.scale.setScalar(0.88 + 0.14 * Math.sin(time * 4.6 + pl.uid));
          ud.discMat.opacity = 0.14 + 0.06 * Math.sin(time * 3.4);
          ud.outerMat.opacity = 0.58 + 0.22 * Math.sin(time * 3.8);
          ud.innerMat.opacity = 0.45 + 0.22 * Math.cos(time * 4.6);
          ud.sparkles.forEach((sp, sIdx) => {
            const ang = sp.angle + time * 1.15;
            const rise = (time * 0.75 + sIdx * 0.22) % 1;
            sp.mesh.position.set(
              Math.cos(ang) * sp.radius,
              0.22 + rise * 0.85,
              Math.sin(ang) * sp.radius
            );
            sp.mesh.rotation.y = time * 2.5 + sIdx;
            sp.mesh.scale.setScalar(0.75 + 0.4 * Math.sin(rise * Math.PI));
          });
        }
        if (rec.spdBoostAura) {
          const isBoosted = (pl.inspiredRemaining || 0) > 0;
          rec.spdBoostAura.visible = isBoosted;
          if (isBoosted) animateSpeedBoostAura(rec.spdBoostAura, time, pl.uid * 0.7);
        }
        if (rec.slowRedAura) {
          const isSlowed = (pl.slowAtkRemaining || 0) > 0;
          rec.slowRedAura.visible = isSlowed;
          if (isSlowed) animateSlowRedAura(rec.slowRedAura, time, pl.uid * 0.9);
        }
        if (rec.fearPurpleAura) {
          const isAfraid = (pl.fearRemaining || 0) > 0;
          rec.fearPurpleAura.visible = isAfraid;
          if (isAfraid) animateFearPurpleAura(rec.fearPurpleAura, time, pl.uid * 1.1);
        }
      }

      for (const [uid, rec] of defenderMeshes.entries()) {
        if (!activeUids.has(uid)) {
          if (rec.hitbox) {
            const hbIdx = defenderHitboxes.indexOf(rec.hitbox);
            if (hbIdx >= 0) defenderHitboxes.splice(hbIdx, 1);
          }
          scene.remove(rec.wrapper);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.wrapper);
          defenderMeshes.delete(uid);
        }
      }
    }

    let frameCounter = 0;
    let crowdLodActive = false;

    function syncEnemyEntities(state, time, dt) {
      const enemyCount = state.enemies.length;
      const lodThreshold = isLowEndDevice ? 12 : 20;
      const modThreshold = isLowEndDevice ? 7 : 12;
      crowdLodActive = enemyCount >= lodThreshold;
      const moderateCrowd = enemyCount >= modThreshold && !crowdLodActive;

      // Dynamically drop DPR to 1.0 during dense swarms to save fragment fill-rate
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
        if (!e.alive) continue;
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
          const ringScale = (e.hitRadius && e.hitRadius > 0)
            ? Math.max(ringScaleMult * Math.sqrt(e.scale || 1), e.hitRadius / 0.58)
            : ringScaleMult * Math.sqrt(e.scale || 1);
          ring.scale.setScalar(ringScale);
          wrapper.add(ring);

          const slowRedAura = createSlowRedAura(Math.max(1.0, ringScale * 0.78));
          wrapper.add(slowRedAura);

          const visual = Models.createEnemyVisual(e);
          wrapper.add(visual.group);

          const computeBarY = (topY) => Math.min(6.85, Math.max(1.35, (Number.isFinite(topY) ? topY : (e.scale || 1) * 1.15) + 0.34));
          const eBox = new THREE.Box3().setFromObject(visual.visualRoot);
          const barY = computeBarY(eBox.max.y);

          const hpBar = createHpBillboard(
            e.isBoss ? 2.2 : e.isMiniBoss ? 1.65 : 1.15,
            e.isBoss ? 0.22 : e.isMiniBoss ? 0.18 : 0.14,
            hpRedMat
          );
          hpBar.group.position.set(0, barY, 0);
          wrapper.add(hpBar.group);

          scene.add(wrapper);
          rec = { wrapper, visual, hpBar, baseBarY: barY, shadow, slowRedAura, isBoss: e.isBoss, isMiniBoss: e.isMiniBoss, speciesId: e.speciesId, targetWorldHeight: e.targetWorldHeight || null };
          if (typeof visual.setOnHeightReady === 'function') {
            visual.setOnHeightReady((newTopY) => {
              const updatedY = computeBarY(newTopY);
              rec.baseBarY = updatedY;
              rec.hpBar.group.position.y = updatedY;
            });
          }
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
        if (rec.slowRedAura) {
          const isSlowed = (e.slowAtkRemaining || 0) > 0;
          rec.slowRedAura.visible = isSlowed;
          if (isSlowed) animateSlowRedAura(rec.slowRedAura, time, e.uid * 0.7);
        }
        rec.hpBar.setRatio(e.hp / Math.max(1, e.maxHp));
        rec.hpBar.group.quaternion.copy(camera.quaternion);

        // Keep Boss / Mini-Boss 3D HP bars clamped cleanly inside unobstructed viewport below HUD
        if (e.isBoss || e.isMiniBoss) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const safeTopPx = rect.width <= 640 ? 156 : 112;
            const safeBottomPx = rect.height - (rect.width <= 640 ? 176 : 128);
            const topNdc = 1 - (safeTopPx / rect.height) * 2;
            const bottomNdc = 1 - (safeBottomPx / rect.height) * 2;
            _projVecA.set(e.x, rec.baseBarY + 0.04, e.z).project(camera);
            const clampedX = Math.max(-0.82, Math.min(0.82, _projVecA.x));
            const clampedY = Math.max(bottomNdc, Math.min(topNdc, _projVecA.y));
            if (Math.abs(clampedX - _projVecA.x) > 0.002 || Math.abs(clampedY - _projVecA.y) > 0.002) {
              _projVecB.set(clampedX, clampedY, _projVecA.z).unproject(camera);
              rec.hpBar.group.position.set(_projVecB.x - e.x, Math.max(0.75, _projVecB.y - 0.04), _projVecB.z - e.z);
            } else {
              rec.hpBar.group.position.set(0, rec.baseBarY, 0);
            }
          }
        }
      }

      for (const [uid, rec] of enemyMeshes.entries()) {
        if (!activeUids.has(uid)) {
          scene.remove(rec.wrapper);
          if (Models.disposeObject3DSafely) {
            Models.disposeObject3DSafely(rec.wrapper);
          }
          enemyMeshes.delete(uid);
        }
      }
    }

    function syncProjectiles(state, time) {
      const activeUids = new Set();
      for (const pr of state.projectiles) {
        activeUids.add(pr.uid);
        let rec = projectileMeshes.get(pr.uid);
        if (!rec) {
          if (pr.kind === 'fire') {
            const g = new THREE.Group();
            const coreMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
            const auraMat = new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.72 });
            const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.85 });
            const core = new THREE.Mesh(sharedGeo.projSphere, coreMat);
            core.scale.setScalar(1.35);
            const aura = new THREE.Mesh(sharedGeo.projSphere, auraMat);
            aura.scale.setScalar(2.05);
            const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 8), tailMat);
            tail.rotation.x = -Math.PI / 2;
            tail.position.z = -0.36;
            g.add(aura, core, tail);
            scene.add(g);
            rec = { mesh: g, mat: coreMat, extraMats: [auraMat, tailMat], isFire: true, lastX: pr.x, lastZ: pr.z };
          } else {
            const mat = new THREE.MeshStandardMaterial({
              color: pr.color || '#facc15',
              emissive: pr.color || '#facc15',
              emissiveIntensity: 0.9,
              roughness: 0.2,
            });
            const mesh = new THREE.Mesh(sharedGeo.projSphere, mat);
            const projScale =
              pr.kind === 'lugiaWater'
                ? 1.75
                : pr.kind === 'chainLightning'
                  ? 1.48
                  : pr.fromUnitId === 'marshall' || pr.fromUnitId === 'ryder'
                    ? 1.55
                    : pr.fromSide === 'enemy'
                      ? 1.05
                      : 1.28;
            mesh.scale.setScalar(projScale);
            scene.add(mesh);
            rec = { mesh, mat, isFire: false, lastX: pr.x, lastZ: pr.z };
          }
          projectileMeshes.set(pr.uid, rec);
        }
        rec.mesh.position.set(pr.x, pr.y || 0.95, pr.z);
        rec.lastX = pr.x;
        rec.lastZ = pr.z;
        if (rec.isFire) {
          rec.mesh.lookAt(pr.targetX, pr.y || 0.95, pr.targetZ);
          const flicker = 0.92 + 0.16 * Math.sin((time || 0) * 28 + pr.uid);
          rec.mesh.scale.setScalar(flicker);
        }
      }

      for (const [uid, rec] of projectileMeshes.entries()) {
        if (!activeUids.has(uid)) {
          if (rec.isFire) {
            spawnBurstEffect(rec.lastX, rec.lastZ, '#f97316', 1.15);
          }
          scene.remove(rec.mesh);
          rec.mat.dispose();
          if (rec.extraMats) {
            for (const m of rec.extraMats) m.dispose();
          }
          projectileMeshes.delete(uid);
        }
      }
    }

    function syncContinuousLasers(state, time) {
      const activeIds = new Set();
      if (state.status === 'playing' && state.phase === 'combat' && Array.isArray(state.enemies)) {
        for (const e of state.enemies) {
          if (!e.alive || !e.laserActive) continue;
          activeIds.add(e.uid);
          let targetX = e.laserTargetX ?? 0;
          let targetZ = e.laserTargetZ ?? Rules.RYDER_Z;
          let targetY = 0.85;
          if (e.laserTargetKind === 'ryder') {
            targetX = 0;
            targetZ = Rules.RYDER_Z;
            targetY = 1.05;
          } else if (e.laserTargetUid) {
            const liveDef = state.placements.find((p) => p.uid === e.laserTargetUid && p.alive);
            if (liveDef) {
              targetX = liveDef.x;
              targetZ = liveDef.z;
              targetY = 0.78;
            }
          }

          let rec = continuousLaserMeshes.get(e.uid);
          if (!rec) {
            const g = new THREE.Group();
            const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.98, depthWrite: false });
            const glowMat = new THREE.MeshBasicMaterial({
              color: e.laserColor || '#fb923c',
              transparent: true,
              opacity: 0.78,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            const outerMat = new THREE.MeshBasicMaterial({
              color: '#f97316',
              transparent: true,
              opacity: 0.34,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 1, 12), coreMat);
            const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 1, 12), glowMat);
            const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 1, 12), outerMat);
            const muzzleMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.95, depthWrite: false });
            const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), muzzleMat);
            const impactMat = new THREE.MeshBasicMaterial({
              color: '#fb923c',
              transparent: true,
              opacity: 0.88,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            const impactOrb = new THREE.Mesh(new THREE.SphereGeometry(0.40, 10, 8), impactMat);
            const scorchMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
            const scorch = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.86, 20), scorchMat);
            scorch.rotation.x = -Math.PI / 2;

            const pulseRings = [];
            const pulseMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.92, depthWrite: false });
            const pulseGeo = new THREE.TorusGeometry(0.32, 0.075, 6, 14);
            for (let rIdx = 0; rIdx < 3; rIdx++) {
              const pr = new THREE.Mesh(pulseGeo, pulseMat);
              pr.rotation.x = Math.PI / 2;
              g.add(pr);
              pulseRings.push(pr);
            }

            g.add(outer, glow, core, muzzle, impactOrb, scorch);
            scene.add(g);
            rec = {
              group: g,
              core,
              glow,
              outer,
              muzzle,
              impactOrb,
              scorch,
              pulseRings,
              coreMat,
              glowMat,
              outerMat,
              muzzleMat,
              impactMat,
              scorchMat,
              pulseMat,
            };
            continuousLaserMeshes.set(e.uid, rec);
          }

          const originY = e.isMiniBoss ? 2.02 : 1.72;
          const rawA = new THREE.Vector3(e.x, originY, e.z);
          const b = new THREE.Vector3(targetX, targetY, targetZ);
          const dir = b.clone().sub(rawA).normalize();
          const a = rawA.clone().addScaledVector(dir, 0.42);
          const dist = Math.max(0.25, a.distanceTo(b));
          const mid = a.clone().lerp(b, 0.5);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          const pulse = 0.88 + 0.24 * Math.sin(time * 22 + e.uid);
          const glowPulse = 0.94 + 0.22 * Math.cos(time * 18 + e.uid);

          rec.core.position.copy(mid);
          rec.core.quaternion.copy(q);
          rec.core.scale.set(pulse, dist, pulse);

          rec.glow.position.copy(mid);
          rec.glow.quaternion.copy(q);
          rec.glow.scale.set(glowPulse, dist, glowPulse);

          rec.outer.position.copy(mid);
          rec.outer.quaternion.copy(q);
          rec.outer.scale.set(glowPulse, dist, glowPulse);

          rec.muzzle.position.copy(a);
          rec.muzzle.scale.setScalar(0.85 + 0.25 * Math.sin(time * 24));

          rec.impactOrb.position.copy(b);
          rec.impactOrb.scale.setScalar(0.85 + 0.30 * Math.abs(Math.sin(time * 20)));

          rec.scorch.position.set(targetX, 0.14, targetZ);
          rec.scorch.scale.setScalar(0.85 + 0.35 * Math.abs(Math.sin(time * 16)));

          for (let rIdx = 0; rIdx < rec.pulseRings.length; rIdx++) {
            const pr = rec.pulseRings[rIdx];
            const travel = (time * 2.2 + rIdx * 0.333) % 1;
            pr.position.copy(a).lerp(b, travel);
            pr.quaternion.copy(q);
            pr.scale.setScalar(0.85 + 0.35 * Math.sin(travel * Math.PI));
          }
        }
      }
      for (const [uid, rec] of continuousLaserMeshes.entries()) {
        if (!activeIds.has(uid)) {
          scene.remove(rec.group);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.group);
          continuousLaserMeshes.delete(uid);
        }
      }
    }

    function syncAcidPools(state, time) {
      const pools = Array.isArray(state.acidPools) ? state.acidPools : [];
      const activeIds = new Set();
      for (const p of pools) {
        activeIds.add(p.uid);
        let rec = acidPoolMeshes.get(p.uid);
        if (!rec) {
          const group = new THREE.Group();
          const discMat = new THREE.MeshBasicMaterial({
            color: '#84cc16',
            transparent: true,
            opacity: 0.44,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const disc = new THREE.Mesh(new THREE.CircleGeometry(p.radius || 2.35, 24), discMat);
          disc.rotation.x = -Math.PI / 2;
          const rimMat = new THREE.MeshBasicMaterial({
            color: '#bef264',
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const rim = new THREE.Mesh(new THREE.RingGeometry((p.radius || 2.35) * 0.86, p.radius || 2.35, 24), rimMat);
          rim.rotation.x = -Math.PI / 2;
          rim.position.y = 0.01;
          group.add(disc, rim);
          group.position.set(p.x, 0.055, p.z);
          scene.add(group);
          rec = { group, discMat, rimMat };
          acidPoolMeshes.set(p.uid, rec);
        }
        const fade = Math.min(1, Math.max(0.2, (p.remainingSec || 1) / 1.0));
        rec.group.position.set(p.x, 0.055, p.z);
        rec.group.scale.setScalar(0.95 + 0.05 * Math.sin(time * 5 + p.uid));
        rec.discMat.opacity = 0.42 * fade;
        rec.rimMat.opacity = 0.78 * fade;
      }
      for (const [uid, rec] of acidPoolMeshes.entries()) {
        if (!activeIds.has(uid)) {
          scene.remove(rec.group);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(rec.group);
          acidPoolMeshes.delete(uid);
        }
      }
    }

    function pushTempFx(rootObj, duration, updateFn) {
      scene.add(rootObj);
      customEffects.push({ rootObj, age: 0, duration, updateFn });
    }

    function spawnBurstEffect(x, z, color = '#facc15', radiusScale = 1.0) {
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
      ring.scale.setScalar(0.35 * radiusScale);
      scene.add(ring);
      slashEffects.push({ ring, mat, age: 0, radiusScale });
    }

    function spawnChainLightningEffect(points, color = '#facc15') {
      if (!Array.isArray(points) || points.length < 2) return;
      const g = new THREE.Group();
      const mats = [];
      for (let i = 0; i < points.length - 1; i++) {
        const a = new THREE.Vector3(points[i].x, points[i].y || 0.95, points[i].z);
        const b = new THREE.Vector3(points[i + 1].x, points[i + 1].y || 0.95, points[i + 1].z);
        const mid = a.clone().lerp(b, 0.5);
        mid.y += 0.42;
        mid.x += (i % 2 === 0 ? 0.25 : -0.25);
        for (const [p0, p1] of [[a, mid], [mid, b]]) {
          const dist = Math.max(0.05, p0.distanceTo(p1));
          const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, dist, 6), mat);
          cyl.position.copy(p0).lerp(p1, 0.5);
          cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
          g.add(cyl);
          mats.push(mat);
        }
      }
      pushTempFx(g, 0.34, (u) => {
        for (const m of mats) m.opacity = Math.max(0, 0.95 * (1 - u));
      });
    }

    function spawnEarthquakeEffect(x, z, radius = Rules.MEGA_BLASTOISE_EQ_RADIUS || 4.41) {
      earthquakeShakeTimer = 0.56;
      const g = new THREE.Group();
      g.position.set(x, 0.10, z);
      const visRadius = Math.max(radius * 1.18, 5.2);

      // Exact blast-perimeter impact zone ring so +50% radius is unmistakably clear
      const zoneMat = new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const zoneRing = new THREE.Mesh(new THREE.RingGeometry(radius * 0.90, radius * 1.02, 42), zoneMat);
      zoneRing.rotation.x = -Math.PI / 2;
      zoneRing.position.y = 0.02;
      g.add(zoneRing);

      // Scorched crater disc in center
      const craterMat = new THREE.MeshBasicMaterial({
        color: '#431407',
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const crater = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.62, 28), craterMat);
      crater.rotation.x = -Math.PI / 2;
      crater.position.y = 0.015;
      g.add(crater);

      const mats = [];
      const rings = [];
      ['#fde047', '#f97316', '#dc2626'].forEach((col, idx) => {
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 1.02, 32), mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04 + idx * 0.025;
        g.add(ring);
        mats.push(mat);
        rings.push({ ring, idx });
      });

      // Radiating ground fissure cracks extending across the full +50% Earthquake radius
      const fissures = [];
      const crackOuterMat = new THREE.MeshBasicMaterial({
        color: '#0f172a',
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const crackGlowMat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });
      const fissureCount = 12;
      for (let f = 0; f < fissureCount; f++) {
        const baseAng = (f / fissureCount) * Math.PI * 2 + (f % 2) * 0.11;
        const crackGroup = new THREE.Group();
        crackGroup.rotation.y = baseAng;
        const segCount = 3;
        let zCur = 1.15;
        let xCur = 0;
        for (let seg = 0; seg < segCount; seg++) {
          const segLen = (visRadius * 0.30) * (0.95 + (seg % 2) * 0.22);
          const zigzag = (seg % 2 === 0 ? 1 : -1) * (0.22 + (f % 3) * 0.08);
          const outer = new THREE.Mesh(new THREE.PlaneGeometry(0.56 - seg * 0.08, segLen), crackOuterMat);
          outer.rotation.x = -Math.PI / 2;
          outer.rotation.z = zigzag;
          outer.position.set(xCur + zigzag * 0.20, 0.055, zCur + segLen * 0.45);
          const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.26 - seg * 0.04, segLen * 0.92), crackGlowMat);
          inner.rotation.x = -Math.PI / 2;
          inner.rotation.z = zigzag;
          inner.position.set(xCur + zigzag * 0.20, 0.072, zCur + segLen * 0.45);
          crackGroup.add(outer, inner);
          zCur += segLen * 0.88;
          xCur += zigzag * 0.34;
        }
        crackGroup.scale.set(1, 1, 0.45);
        g.add(crackGroup);
        fissures.push(crackGroup);
      }

      // Jagged erupting tectonic rock spires thrusting up around the blast ring & sinking back
      const spires = [];
      const spireMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.78, emissive: '#9a3412', emissiveIntensity: 0.18, transparent: true, opacity: 0.96 });
      const spireGeo = new THREE.ConeGeometry(0.45, 1.85, 5);
      for (let s = 0; s < 10; s++) {
        const ang = (s / 10) * Math.PI * 2 + 0.25;
        const radDist = radius * (0.58 + (s % 3) * 0.17);
        const spire = new THREE.Mesh(spireGeo, spireMat);
        spire.position.set(Math.cos(ang) * radDist, -0.5, Math.sin(ang) * radDist);
        spire.rotation.z = Math.cos(ang) * 0.30;
        spire.rotation.x = -Math.sin(ang) * 0.30;
        spire.scale.setScalar(0.95 + (s % 3) * 0.22);
        g.add(spire);
        spires.push({ mesh: spire, maxH: 0.92 + (s % 3) * 0.34 });
      }

      // Flying seismic boulders & dust ring
      const chunks = [];
      const chunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85, transparent: true, opacity: 0.96 });
      const chunkGeo = new THREE.BoxGeometry(0.48, 0.38, 0.48);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + 0.15;
        const c = new THREE.Mesh(chunkGeo, chunkMat);
        c.position.set(Math.cos(ang) * 1.8, 0.28, Math.sin(ang) * 1.8);
        g.add(c);
        chunks.push({ mesh: c, ang, startR: 1.8 + (i % 2) * 0.6, travel: radius * 0.72 + (i % 3) * 0.65 });
      }

      pushTempFx(g, 1.4, (u) => {
        const fastUp = Math.min(1, u * 4.5);
        zoneRing.scale.setScalar(0.96 + 0.06 * Math.sin(u * Math.PI * 4));
        zoneMat.opacity = Math.max(0, 0.76 * (u < 0.55 ? 1 : (1 - u) / 0.45));
        craterMat.opacity = Math.max(0, 0.68 * (u < 0.6 ? 1 : (1 - u) / 0.4));

        rings.forEach(({ ring, idx }) => {
          const localU = Math.max(0, Math.min(1, u * 1.25 - idx * 0.1));
          ring.scale.setScalar(1.1 + localU * (visRadius - 0.9));
          mats[idx].opacity = Math.max(0, 0.96 * (1 - localU));
        });

        const crackGrow = Math.min(1, 0.45 + u * 3.0);
        const crackFade = u < 0.65 ? 1 : Math.max(0, 1 - (u - 0.65) / 0.35);
        fissures.forEach((fg) => {
          fg.scale.set(1, 1, crackGrow);
        });
        crackOuterMat.opacity = 0.98 * crackFade;
        crackGlowMat.opacity = 0.96 * crackFade;

        const spireEnvelope = u < 0.18 ? fastUp : Math.max(0, 1 - (u - 0.18) / 0.72);
        spires.forEach((sp) => {
          sp.mesh.position.y = -0.35 + spireEnvelope * sp.maxH * 1.3;
        });
        spireMat.opacity = Math.max(0, 0.96 * (u < 0.7 ? 1 : (1 - u) / 0.3));

        chunks.forEach((ch, i) => {
          const r = ch.startR + u * ch.travel;
          ch.mesh.position.set(
            Math.cos(ch.ang) * r,
            0.22 + Math.sin(Math.min(1, u * 1.1) * Math.PI) * (1.85 + (i % 3) * 0.42),
            Math.sin(ch.ang) * r
          );
          ch.mesh.rotation.x += 0.16;
          ch.mesh.rotation.z += 0.13;
        });
        chunkMat.opacity = Math.max(0, 0.96 * (1 - u * 0.88));
      });
    }

    function spawnHyperBeamEffect(fromX, fromZ, toX, toZ) {
      const g = new THREE.Group();
      const a = new THREE.Vector3(fromX, 2.2, fromZ);
      const b = new THREE.Vector3(toX, 0.7, toZ);
      const dist = Math.max(0.2, a.distanceTo(b));
      const coreMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.98 });
      const glowMat = new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.65 });
      const dir = b.clone().sub(a).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, dist, 10), coreMat);
      core.position.copy(a).lerp(b, 0.5);
      core.quaternion.copy(q);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.68, dist, 10), glowMat);
      glow.position.copy(a).lerp(b, 0.5);
      glow.quaternion.copy(q);

      const impactMat = new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const impact = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.1, 20), impactMat);
      impact.rotation.x = -Math.PI / 2;
      impact.position.set(toX, 0.14, toZ);

      g.add(glow, core, impact);
      pushTempFx(g, 0.72, (u) => {
        const fade = Math.max(0, 1 - u);
        core.scale.set(1 + u * 0.4, 1, 1 + u * 0.4);
        glow.scale.set(1 + u * 0.85, 1, 1 + u * 0.85);
        impact.scale.setScalar(0.8 + u * 2.2);
        coreMat.opacity = 0.98 * fade;
        glowMat.opacity = 0.65 * fade;
        impactMat.opacity = 0.9 * fade;
      });
    }

    function spawnWaterSplashEffect(x, z, fromX = x, fromZ = z - 2) {
      const g = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.92, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.88, 22), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.14, z);
      g.add(ring);

      // Hydro stream tracer from Lugia to target so attack direction is unmistakable
      const a = new THREE.Vector3(fromX, 1.55, fromZ);
      const b = new THREE.Vector3(x, 0.65, z);
      const dist = Math.max(0.2, a.distanceTo(b));
      const jetMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.72 });
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, dist, 8), jetMat);
      jet.position.copy(a).lerp(b, 0.5);
      jet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.add(jet);

      const drops = [];
      const dropMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.94 });
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const drop = new THREE.Mesh(sharedGeo.projSphere, dropMat);
        drop.scale.setScalar(0.58);
        drop.position.set(x, 0.45, z);
        g.add(drop);
        drops.push({ mesh: drop, vx: Math.cos(ang) * 2.2, vz: Math.sin(ang) * 2.2 });
      }

      pushTempFx(g, 0.52, (u, dt) => {
        ring.scale.setScalar(0.6 + u * 2.4);
        ringMat.opacity = Math.max(0, 0.92 * (1 - u));
        jetMat.opacity = Math.max(0, 0.72 * (1 - u * 1.6));
        dropMat.opacity = Math.max(0, 0.94 * (1 - u));
        drops.forEach((d) => {
          d.mesh.position.x += d.vx * dt;
          d.mesh.position.z += d.vz * dt;
          d.mesh.position.y = 0.45 + Math.sin(u * Math.PI) * 1.15;
        });
      });
    }

    function spawnLugiaWaveEffect() {
      const g = new THREE.Group();
      const waveWidth = 16.4;
      const wallMat = new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(waveWidth, 1.85, 1.45), wallMat);
      wall.position.set(0, 0.94, 0);

      const crestMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, waveWidth, 12), crestMat);
      crest.rotation.z = Math.PI / 2;
      crest.position.set(0, 1.82, 0.35);

      const wakeMat = new THREE.MeshBasicMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(waveWidth, 4.8), wakeMat);
      wake.rotation.x = -Math.PI / 2;
      wake.position.set(0, 0.14, -2.2);

      const foams = [];
      const foamMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.95, depthWrite: false });
      for (let i = 0; i < 13; i++) {
        const xOff = -7.2 + (i / 12) * 14.4;
        const foam = new THREE.Mesh(sharedGeo.projSphere, foamMat);
        foam.scale.setScalar(0.88 + (i % 3) * 0.24);
        foam.position.set(xOff, 1.95, 0.6);
        g.add(foam);
        foams.push({ mesh: foam, phase: i * 0.7 });
      }

      g.add(wake, wall, crest);
      g.position.set(0, 0, -14.5);
      pushTempFx(g, 1.55, (u) => {
        const fade = u < 0.82 ? 1 : Math.max(0, (1 - u) / 0.18);
        g.position.z = -14.5 + u * 27.0;
        const surge = 0.92 + Math.sin(u * Math.PI) * 0.36;
        wall.scale.y = surge;
        wall.position.y = 0.94 * surge;
        crest.position.y = 1.82 * surge;
        wallMat.opacity = 0.68 * fade;
        crestMat.opacity = 0.9 * fade;
        wakeMat.opacity = 0.48 * fade;
        foamMat.opacity = 0.95 * fade;
        foams.forEach((f) => {
          f.mesh.position.y = 1.9 * surge + Math.sin(u * 14 + f.phase) * 0.26;
        });
      });
    }

    function spawnHealAuraEffect(x, z, radius = Rules.SKYE_HEAL_RADIUS || 2.94, color = '#f472b6', baseOpacity = 0.55) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: baseOpacity, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.82, radius, 28), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.12, z);
      pushTempFx(ring, 0.54, (u) => {
        ring.scale.setScalar(0.75 + u * 0.34);
        mat.opacity = Math.max(0, baseOpacity * (1 - u));
      });
    }

    function spawnLaserEffect(fromX, fromZ, toX, toZ, color = '#38bdf8') {
      const g = new THREE.Group();
      const a = new THREE.Vector3(fromX, 1.05, fromZ);
      const b = new THREE.Vector3(toX, 0.85, toZ);
      const dist = Math.max(0.15, a.distanceTo(b));
      const dir = b.clone().sub(a).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      const coreMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.98 });
      const glowMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 });
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, dist, 8), coreMat);
      core.position.copy(a).lerp(b, 0.5);
      core.quaternion.copy(q);

      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, dist, 8), glowMat);
      glow.position.copy(a).lerp(b, 0.5);
      glow.quaternion.copy(q);

      const hitMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const hitRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.62, 16), hitMat);
      hitRing.rotation.x = -Math.PI / 2;
      hitRing.position.set(toX, 0.16, toZ);

      g.add(glow, core, hitRing);
      pushTempFx(g, 0.22, (u) => {
        const fade = Math.max(0, 1 - u);
        coreMat.opacity = 0.98 * fade;
        glowMat.opacity = 0.72 * fade;
        hitMat.opacity = 0.9 * fade;
        hitRing.scale.setScalar(0.8 + u * 1.3);
      });
    }

    function spawnInspireEffect(fromX, fromZ, toX, toZ) {
      spawnChainLightningEffect(
        [{ x: fromX, y: 1.0, z: fromZ }, { x: toX, y: 1.1, z: toZ }],
        '#22c55e'
      );
      spawnBurstEffect(toX, toZ, '#22c55e', 1.18);
    }

    function spawnPsychicGlareEffect(fromX, fromZ, targets = []) {
      const g = new THREE.Group();
      const mats = [];
      const fromV = new THREE.Vector3(fromX, 1.85, fromZ);
      for (const tgt of targets) {
        const toV = new THREE.Vector3(tgt.x, 0.95, tgt.z);
        const dist = Math.max(0.2, fromV.distanceTo(toV));
        const beamMat = new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.88 });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, dist, 8), beamMat);
        beam.position.copy(fromV).lerp(toV, 0.5);
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), toV.clone().sub(fromV).normalize());
        const ringMat = new THREE.MeshBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.9, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.95, 22), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(tgt.x, 0.14, tgt.z);
        g.add(beam, ring);
        mats.push({ beamMat, ringMat, ring });
      }
      if (mats.length === 0) return;
      pushTempFx(g, 0.65, (u) => {
        const fade = Math.max(0, 1 - u);
        for (const m of mats) {
          m.beamMat.opacity = 0.88 * fade;
          m.ringMat.opacity = 0.9 * fade;
          m.ring.scale.setScalar(0.8 + u * 1.4);
        }
      });
    }

    function spawnDazzlingGleamEffect(x, z, radius = 5.0, healedTargets = []) {
      const g = new THREE.Group();
      g.position.set(x, 0.16, z);
      const visRadius = Math.max(6.2, radius * 1.25);
      // Dark pink healing aura (distinctly deeper magenta/rose than Skye's light pink)
      const domeMat = new THREE.MeshBasicMaterial({
        color: '#9d174d',
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
      const ring1Mat = new THREE.MeshBasicMaterial({ color: '#be185d', transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false });
      const ring1 = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.0, 28), ring1Mat);
      ring1.rotation.x = -Math.PI / 2;
      const ring2Mat = new THREE.MeshBasicMaterial({ color: '#831843', transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false });
      const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.50, 0.78, 24), ring2Mat);
      ring2.rotation.x = -Math.PI / 2;
      ring2.position.y = 0.05;
      const sparkles = [];
      const sparkMat = new THREE.MeshBasicMaterial({ color: '#db2777', transparent: true, opacity: 0.96, depthWrite: false });
      const sparkGeo = new THREE.OctahedronGeometry(0.32, 0);
      for (let i = 0; i < 8; i++) {
        const sp = new THREE.Mesh(sparkGeo, sparkMat);
        g.add(sp);
        sparkles.push({ mesh: sp, ang: (i / 8) * Math.PI * 2 });
      }
      g.add(dome, ring1, ring2);
      pushTempFx(g, 0.95, (u) => {
        const fade = Math.max(0, 1 - u);
        dome.scale.setScalar(1.8 + u * (visRadius * 0.78));
        ring1.scale.setScalar(2.0 + u * (visRadius - 1.5));
        ring2.scale.setScalar(1.6 + u * (visRadius * 0.85 - 1.2));
        domeMat.opacity = 0.48 * fade;
        ring1Mat.opacity = 0.96 * fade;
        ring2Mat.opacity = 0.94 * fade;
        sparkMat.opacity = 0.96 * fade;
        sparkles.forEach((s) => {
          const r = 2.0 + u * (visRadius * 0.82);
          s.mesh.position.set(Math.cos(s.ang + u * 2.2) * r, 0.65 + Math.sin(u * Math.PI) * 1.8, Math.sin(s.ang + u * 2.2) * r);
          s.mesh.rotation.y += 0.2;
        });
      });

      // Spawn dark pink heal aura rings on every Pokémon ally healed by Mega Gardevoir
      if (Array.isArray(healedTargets)) {
        for (const ht of healedTargets) {
          spawnHealAuraEffect(ht.x, ht.z, ht.radius || 1.65, '#be185d', 0.82);
        }
      }
    }

    function spawnKnockbackEffect(fromX, fromZ, targets = []) {
      const g = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: '#d97706', transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.2, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(fromX, 0.14, fromZ);
      g.add(ring);

      const streaks = [];
      const fromV = new THREE.Vector3(fromX, 0.7, fromZ);
      for (const tgt of targets) {
        const toV = new THREE.Vector3(tgt.x, 0.7, tgt.z);
        const dist = Math.max(0.3, fromV.distanceTo(toV));
        const sMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.85 });
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, dist, 6), sMat);
        cyl.position.copy(fromV).lerp(toV, 0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), toV.clone().sub(fromV).normalize());
        g.add(cyl);
        streaks.push(sMat);
      }
      pushTempFx(g, 0.48, (u) => {
        const fade = Math.max(0, 1 - u);
        ring.scale.setScalar(0.8 + u * 2.8);
        ringMat.opacity = 0.9 * fade;
        for (const m of streaks) m.opacity = 0.85 * fade;
      });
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
        // Portrait phones (e.g. Pixel 10 412x915): frame the 15.2u runway to fill ~92.5% (90-95%) of device width!
        camera.position.set(0, 29.0, 27.5);
        camera.lookAt(0, 0.0, -0.35);
        const halfTan = 8.216 / (39.96 * Math.max(0.35, aspect));
        const dynFov = (2 * Math.atan(halfTan) * 180) / Math.PI;
        camera.fov = THREE.MathUtils.clamp(dynFov, 36, 62);
      } else if (aspect < 1.15) {
        camera.fov = 49;
        camera.position.set(0, 22.8, 30.8);
        camera.lookAt(0, 0.2, 0.3);
      } else {
        camera.fov = 46;
        camera.position.set(0, 22.5, 30.6);
        camera.lookAt(0, 0.2, 0.5);
      }
      camera.updateProjectionMatrix();
    }

    // Raycast Grid Tile Picking & Live 3D Model Drag Preview (active ONLY during Build Phase)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
    const dragGroundHit = new THREE.Vector3();
    let pointerDownPos = null;
    let dragHoverState = null;
    let dragPreview = null;

    function ensureDragPreviewRig(unitId) {
      if (dragPreview && dragPreview.unitId === unitId) {
        return dragPreview;
      }
      if (dragPreview) {
        scene.remove(dragPreview.wrapper);
        dragPreview.ringMat.dispose();
        if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(dragPreview.wrapper);
        dragPreview = null;
      }
      if (!Models.hasLoadedDefender(unitId) && typeof Models.loadDefenderGlbNow === 'function') {
        Models.loadDefenderGlbNow(unitId);
      }
      const wrapper = new THREE.Group();
      wrapper.visible = false;

      const shadow = new THREE.Mesh(sharedGeo.shadowDisc, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.06;
      wrapper.add(shadow);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#22c55e',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const ring = new THREE.Mesh(sharedGeo.ringDisc, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      ring.scale.setScalar(1.22);
      wrapper.add(ring);

      const visual = Models.createDefenderVisual(unitId);
      visual.group.rotation.y = Math.PI;
      wrapper.add(visual.group);

      scene.add(wrapper);
      dragPreview = {
        unitId,
        wrapper,
        visual,
        shadow,
        ring,
        ringMat,
        active: false,
        x: 0,
        y: 0.25,
        z: 0,
        col: null,
        row: null,
        canPlace: false,
      };
      return dragPreview;
    }

    function setDragHoverTile(tileOrNull, canPlace = true) {
      if (!tileOrNull) {
        dragHoverState = null;
        return;
      }
      dragHoverState = {
        col: tileOrNull.col,
        row: tileOrNull.row,
        canPlace: Boolean(canPlace),
      };
    }

    function updateDragPreview(unitId, clientX, clientY, pickedTile = null, canPlace = false, validTint = true) {
      const state = getState();
      if (!state || state.status !== 'playing' || state.phase !== 'build') {
        clearDragPreview();
        return;
      }
      const rig = ensureDragPreviewRig(unitId);
      setDragHoverTile(pickedTile, canPlace);

      let worldX = 0;
      let worldZ = 0;
      if (pickedTile) {
        const w = Rules.tileToWorldPosPure(pickedTile.col, pickedTile.row);
        worldX = w.x;
        worldZ = w.z;
      } else {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(dragGroundPlane, dragGroundHit)) {
            worldX = Math.max(-6.5, Math.min(6.5, dragGroundHit.x));
            worldZ = Math.max(-6.8, Math.min(6.8, dragGroundHit.z));
          }
        }
      }

      rig.active = true;
      rig.x = worldX;
      rig.z = worldZ;
      rig.y = pickedTile ? 0.22 : 0.34;
      rig.col = pickedTile ? pickedTile.col : null;
      rig.row = pickedTile ? pickedTile.row : null;
      rig.canPlace = Boolean(canPlace);
      rig.ringMat.color.set(validTint ? '#22c55e' : '#ef4444');
      rig.wrapper.position.set(worldX, 0.04, worldZ);
      rig.wrapper.visible = true;
    }

    function clearDragPreview() {
      dragHoverState = null;
      if (dragPreview) {
        dragPreview.active = false;
        dragPreview.col = null;
        dragPreview.row = null;
        dragPreview.canPlace = false;
        dragPreview.wrapper.visible = false;
      }
    }

    function pickTileFromClient(clientX, clientY, preferTiles = false) {
      const state = getState();
      if (!state || state.status !== 'playing' || state.phase !== 'build') return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const tileHits = raycaster.intersectObjects(tileMeshes, false);
      const hitTile = tileHits.length > 0 && tileHits[0].object ? tileHits[0].object.userData : null;
      const hitTileOccupied = Boolean(
        hitTile && Rules.getPlacementAtTilePure(state, hitTile.col, hitTile.row)
      );

      // Empty grid tiles take priority so nearby units or Ryder never steal placement taps
      if (hitTile && !hitTileOccupied) {
        return {
          col: hitTile.col,
          row: hitTile.row,
        };
      }

      // Occupied tile or contained unit hitbox opens that unit's upgrade menu
      if (hitTile && hitTileOccupied) {
        return {
          col: hitTile.col,
          row: hitTile.row,
        };
      }

      if (!preferTiles && defenderHitboxes.length > 0) {
        const defHits = raycaster.intersectObjects(defenderHitboxes, false);
        if (defHits.length > 0 && defHits[0].object && defHits[0].object.userData) {
          return {
            col: defHits[0].object.userData.col,
            row: defHits[0].object.userData.row,
          };
        }
      }

      // Ryder King helipad hitbox during Build Phase (only when tap did not hit any grid tile)
      if (!preferTiles && ryderHitbox && ryderHitbox.visible) {
        const ryderHits = raycaster.intersectObject(ryderHitbox, false);
        if (ryderHits.length > 0) {
          return { isRyder: true };
        }
      }

      // Fallback: ground-plane nearest tile for seam/edge taps (excluding Ryder's helipad zone)
      if (raycaster.ray.intersectPlane(dragGroundPlane, dragGroundHit)) {
        let bestTile = null;
        let bestDist = Infinity;
        for (const t of gridTiles) {
          const dx = Math.abs(dragGroundHit.x - t.worldPos.x);
          const dz = Math.abs(dragGroundHit.z - t.worldPos.z);
          if (dx <= 1.32 && dz <= 1.05) {
            const d = dx * dx + dz * dz;
            if (d < bestDist) {
              bestDist = d;
              bestTile = { col: t.col, row: t.row };
            }
          }
        }
        if (bestTile) return bestTile;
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
      if (dist > 36) return;
      const picked = pickTileFromClient(e.clientX, e.clientY, opts.isMovingMode ? opts.isMovingMode() : false);
      if (onTapTile) {
        onTapTile(picked ? picked.col : null, picked ? picked.row : null, e.clientX, e.clientY, picked || null);
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    let disposed = false;
    let lastMs = performance.now();
    let elapsedTime = 0;
    let frozenAnimTime = 0;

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
      if (earthquakeShakeTimer > 0) {
        earthquakeShakeTimer = Math.max(0, earthquakeShakeTimer - rawDt);
        const amp = (earthquakeShakeTimer / 0.56) * 0.28;
        camera.position.x += Math.sin(elapsedTime * 52) * amp;
        camera.position.y += Math.cos(elapsedTime * 68) * amp * 0.7;
      }

      if (onFrame) {
        onFrame(rawDt, elapsedTime);
      }

      const state = getState();
      if (state) {
        // Show placement grid tiles ONLY during build phase (hidden during combat!)
        const tilesVisible = state.status === 'playing' && state.phase === 'build';
        if (!tilesVisible) dragHoverState = null;
        const selectedUnit = Rules.DEFENDER_MAP[state.selectedUnitId];
        const showPlaceHints = tilesVisible && selectedUnit && state.gold >= selectedUnit.cost;
        for (const t of gridTiles) {
          t.mesh.visible = tilesVisible;
          if (!tilesVisible) continue;
          const occupied = Boolean(Rules.getPlacementAtTilePure(state, t.col, t.row));
          const isHovered = dragHoverState && dragHoverState.col === t.col && dragHoverState.row === t.row;
          if (isHovered) {
            t.mat.color.set(dragHoverState.canPlace ? '#bbf7d0' : '#fecaca');
            t.mat.emissive.set(dragHoverState.canPlace ? '#22c55e' : '#ef4444');
            t.mat.emissiveIntensity = dragHoverState.canPlace ? 0.55 : 0.48;
            t.border.material.color.set(dragHoverState.canPlace ? '#16a34a' : '#dc2626');
            t.border.material.opacity = 1.0;
          } else {
            t.mat.color.set(t.mesh.userData.baseColor);
            t.mat.emissive.set(t.isFront ? '#f59e0b' : '#3b82f6');
            t.border.material.color.set(t.isFront ? '#f59e0b' : '#38bdf8');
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
        }

        // Airport beacon radar + spawn portal vortex spin
        if (airportRig && airportRig.radarScope) {
          airportRig.radarScope.rotation.y = elapsedTime * 1.1;
        }
        portalVortex.rotation.z = elapsedTime * 1.4;
        portalVortexMat.opacity = 0.48 + 0.16 * Math.sin(elapsedTime * 3.2);

        const statePaused = Boolean(state.status === 'playing' && state.paused);
        const animTime = statePaused ? frozenAnimTime : elapsedTime;
        const simAnimDt = statePaused ? 0 : rawDt * (state.speedMult || 1);

        // Ryder King bar + faceYaw + subtle lookout bounce + upgrade halo + clickable hitbox
        ryderHitbox.visible = state.status === 'playing' && state.phase === 'build';
        const ryderUp = state.ryderUpgrades || {};
        const ryderTotalTier = (ryderUp.regenTier || 0) + (ryderUp.dmgTier || 0) + (ryderUp.killGoldTier || 0);
        ryderUpgradeRing.visible = ryderTotalTier > 0;
        if (ryderUpgradeRing.visible) {
          ryderUpgradeRing.scale.setScalar(1.0 + 0.05 * Math.sin(animTime * 4.2));
          ryderUpgradeRingMat.opacity = Math.min(0.95, 0.48 + ryderTotalTier * 0.08 + 0.14 * Math.sin(animTime * 4.2));
        }
        ryderVisual.group.rotation.y = state.ryderFaceYaw !== undefined ? state.ryderFaceYaw : Math.PI;
        ryderVisual.animate(animTime, state.ryderAtkCooldown > 0.55 ? 'attack' : 'idle', state.ryderAtkCooldown > 0.55 ? 0.2 : 0, 0);
        ryderHpBar.setRatio(state.ryderHp / Math.max(1, state.ryderMaxHp));
        ryderHpBar.group.quaternion.copy(camera.quaternion);

        syncDefenderEntities(state, animTime);
        syncEnemyEntities(state, animTime, simAnimDt);
        syncProjectiles(state, animTime);
        syncContinuousLasers(state, animTime);
        syncAcidPools(state, animTime);
        if (!statePaused) frozenAnimTime = elapsedTime;

        if (dragPreview && dragPreview.active) {
          if (!tilesVisible) {
            clearDragPreview();
          } else {
            const bobY = dragPreview.y + 0.06 * Math.sin(elapsedTime * 7.5);
            dragPreview.visual.group.position.y = bobY;
            dragPreview.shadow.scale.setScalar(Math.max(0.7, 1.05 - bobY * 0.28));
            dragPreview.ring.scale.setScalar(1.18 + 0.08 * Math.sin(elapsedTime * 8));
            dragPreview.visual.animate(elapsedTime, 'walk', 0, 99);
          }
        }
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
          eff.ring.scale.setScalar((0.35 + u * 1.25) * (eff.radiusScale || 1));
          eff.mat.opacity = 0.85 * (1 - u);
        }
      }

      // Step custom skill / boss VFX
      for (let i = customEffects.length - 1; i >= 0; i--) {
        const fx = customEffects[i];
        fx.age += rawDt;
        const u = Math.min(1, fx.age / Math.max(0.05, fx.duration));
        if (fx.updateFn) fx.updateFn(u, rawDt);
        if (fx.age >= fx.duration) {
          scene.remove(fx.rootObj);
          if (Models.disposeObject3DSafely) Models.disposeObject3DSafely(fx.rootObj);
          customEffects.splice(i, 1);
        }
      }

      if (!document.hidden && !contextLost) renderer.render(scene, camera);
      afterDraw(renderLoop);
    }

    updateResponsiveCamera();
    renderer.render(scene, camera);
    afterDraw(renderLoop);

    return {
      spawnBurstEffect,
      spawnChainLightningEffect,
      spawnEarthquakeEffect,
      spawnHyperBeamEffect,
      spawnWaterSplashEffect,
      spawnLugiaWaveEffect,
      spawnHealAuraEffect,
      spawnLaserEffect,
      spawnInspireEffect,
      spawnPsychicGlareEffect,
      spawnDazzlingGleamEffect,
      spawnKnockbackEffect,
      worldToScreen,
      getBossHpBarScreenRects() {
        const rect = canvas.getBoundingClientRect();
        const out = [];
        for (const [uid, rec] of enemyMeshes.entries()) {
          if (!rec.isBoss && !rec.isMiniBoss) continue;
          const wp = new THREE.Vector3();
          rec.hpBar.group.getWorldPosition(wp);
          const sc = worldToScreen(wp.x, wp.y, wp.z);
          out.push({ uid, x: sc.x, y: sc.y, width: rect.width, height: rect.height });
        }
        return out;
      },
      pickTileAtClient: pickTileFromClient,
      setDragHoverTile,
      updateDragPreview,
      clearDragPreview,
      getDragPreviewState() {
        if (!dragPreview || !dragPreview.active) {
          return { active: false };
        }
        return {
          active: true,
          unitId: dragPreview.unitId,
          x: dragPreview.x,
          y: dragPreview.y,
          z: dragPreview.z,
          col: dragPreview.col,
          row: dragPreview.row,
          canPlace: dragPreview.canPlace,
          isGlb: Boolean(dragPreview.visual && dragPreview.visual.isGlb),
        };
      },
      getTileScreenCenter(col, row) {
        const w = Rules.tileToWorldPosPure(col, row);
        return worldToScreen(w.x, 0.2, w.z);
      },
      getRyderScreenCenter() {
        return worldToScreen(0, 1.35, Rules.RYDER_Z);
      },
      getLaneScreenBounds() {
        const rect = canvas.getBoundingClientRect();
        const leftMid = worldToScreen(-7.6, 0, 0);
        const rightMid = worldToScreen(7.6, 0, 0);
        const leftFront = worldToScreen(-7.6, 0, 5.35);
        const rightFront = worldToScreen(7.6, 0, 5.35);
        const ryderTop = worldToScreen(0, 1.6, Rules.RYDER_Z);
        const tileTop = worldToScreen(0, 0, -5.4);
        const tileBottom = worldToScreen(0, 0, 5.35);
        return {
          viewportWidth: rect.width,
          viewportHeight: rect.height,
          runwayMidLeftX: +leftMid.x.toFixed(1),
          runwayMidRightX: +rightMid.x.toFixed(1),
          runwayMidWidthRatio: rect.width > 0 ? +((rightMid.x - leftMid.x) / rect.width).toFixed(4) : 0,
          runwayFrontWidthRatio: rect.width > 0 ? +((rightFront.x - leftFront.x) / rect.width).toFixed(4) : 0,
          ryderY: +ryderTop.y.toFixed(1),
          tileTopY: +tileTop.y.toFixed(1),
          tileBottomY: +tileBottom.y.toFixed(1),
        };
      },
      getEnemyVisualMetrics() {
        const out = [];
        for (const [uid, rec] of enemyMeshes.entries()) {
          rec.visual.visualRoot.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(rec.visual.visualRoot);
          const boneInfo = [];
          rec.visual.visualRoot.traverse((n) => {
            if (n && n.isBone && /(arm|forearm|hand|wing|shoulder)/i.test(n.name || '')) {
              boneInfo.push({
                name: n.name,
                q: [+n.quaternion.x.toFixed(4), +n.quaternion.y.toFixed(4), +n.quaternion.z.toFixed(4), +n.quaternion.w.toFixed(4)],
              });
            }
          });
          out.push({
            uid,
            speciesId: rec.speciesId,
            targetWorldHeight: rec.targetWorldHeight,
            boxHeight: Number.isFinite(b.max.y - b.min.y) ? +(b.max.y - b.min.y).toFixed(3) : null,
            boneSampleCount: boneInfo.length,
            bones: boneInfo.slice(0, 6),
          });
        }
        return out;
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
          activeEnemyMeshes: enemyMeshes.size,
          activeDefenderMeshes: defenderMeshes.size,
          crowdLodActive,
          pixelRatio: currentPixelRatio,
          isLowEndDevice,
        };
      },
      destroy() {
        disposed = true;
        clearDragPreview();
        renderer.dispose();
      },
    };
  }

  root.PawPokeScene = {
    createBattleScene,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

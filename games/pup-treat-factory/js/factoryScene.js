// Interactive 3D Lookout Treat Factory Stage (Three.js + Tap-Pup / Tap-Factory Raycasting + Lookout Backdrop)
(function (root) {
  const THREE = root.THREE;
  const Rules = root.PupFactoryRules;
  const PupModels = root.PupFactoryModels;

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

  function createLookoutSkyTexture() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Bright Adventure Bay sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 210);
    sky.addColorStop(0, '#0284c7');
    sky.addColorStop(0.55, '#38bdf8');
    sky.addColorStop(1, '#bae6fd');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 210);

    // Distant ocean horizon band
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 200, 512, 56);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(0, 198, 512, 5);

    // Fluffy PAW Patrol stylized clouds
    function drawCloud(cx, cy, s) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(cx, cy, 20 * s, 0, Math.PI * 2);
      ctx.arc(cx + 22 * s, cy - 6 * s, 24 * s, 0, Math.PI * 2);
      ctx.arc(cx + 46 * s, cy, 18 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    drawCloud(56, 74, 0.9);
    drawCloud(190, 52, 1.05);
    drawCloud(338, 82, 0.85);
    drawCloud(430, 54, 0.95);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createBoneTreatMesh(kind, sizeScale = 1) {
    const palette =
      kind === 'rainbow'
        ? { main: '#c084fc', rim: '#f472b6', emissive: '#a855f7', ei: 0.4 }
        : kind === 'gold'
        ? { main: '#facc15', rim: '#fef08a', emissive: '#eab308', ei: 0.35 }
        : kind === 'red'
        ? { main: '#ef4444', rim: '#fca5a5', emissive: '#dc2626', ei: 0.28 }
        : { main: '#f59e0b', rim: '#fde68a', emissive: '#000000', ei: 0 };

    const g = new THREE.Group();
    const matMain = new THREE.MeshStandardMaterial({
      color: palette.main,
      roughness: 0.35,
      metalness: kind === 'gold' || kind === 'rainbow' ? 0.35 : 0.08,
      emissive: palette.emissive,
      emissiveIntensity: palette.ei,
    });
    const matTrim = new THREE.MeshStandardMaterial({
      color: palette.rim,
      roughness: 0.4,
      metalness: 0.1,
    });

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.2), matMain);
    g.add(bar);
    const knobGeo = new THREE.SphereGeometry(0.115, 10, 8);
    [
      [-0.2, -0.07],
      [-0.2, 0.07],
      [0.2, -0.07],
      [0.2, 0.07],
    ].forEach(([kx, kz]) => {
      const k = new THREE.Mesh(knobGeo, matTrim);
      k.scale.set(1, 0.72, 1);
      k.position.set(kx, 0, kz);
      g.add(k);
    });

    const baseScale = kind === 'rainbow' ? 1.32 : kind === 'gold' ? 1.24 : kind === 'red' ? 1.18 : 1.0;
    g.scale.setScalar(baseScale * Math.min(1.6, sizeScale));
    return g;
  }

  function createFactoryScene({ canvas, getState, getActiveMenu, onTapPup, onSelectFactory, onFloatingPopup }) {
    if (!THREE || !Rules || !PupModels || !canvas) {
      return {
        resize() {},
        refreshPupModel() {},
        triggerPupChompEffect() {},
        triggerFactoryPulse() {},
        getScreenPoints() {
          return { pups: {}, factory: { x: 0, y: 0 } };
        },
        dispose() {},
      };
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return {
        resize() {},
        refreshPupModel() {},
        triggerPupChompEffect() {},
        triggerFactoryPulse() {},
        getScreenPoints() {
          return { pups: {}, factory: { x: 0, y: 0 } };
        },
        dispose() {},
      };
    }

    const softwareGl = isSoftwareWebGLRenderer(renderer);
    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 26, 56);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 90);

    // Bright daytime Lookout lighting
    const hemi = new THREE.HemisphereLight('#ffffff', '#fde047', 1.25);
    const dir = new THREE.DirectionalLight('#fffbeb', 1.32);
    dir.position.set(5, 13, 9);
    const rim = new THREE.DirectionalLight('#7dd3fc', 0.55);
    rim.position.set(-7, 7, -6);
    scene.add(hemi, dir, rim);

    const pupClickTargets = [];
    const factoryClickTargets = [];

    // =========================================================================
    // PAW PATROL LOOKOUT OBSERVATION DECK ENVIRONMENT (Reference: image_329cc117)
    // =========================================================================
    const lookoutGroup = new THREE.Group();

    // Sunny Lookout Yellow Floor + Radial Seams + Central Teal/White/Red Rings
    const floorBase = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 42),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.65, metalness: 0.03 })
    );
    floorBase.rotation.x = -Math.PI * 0.5;
    floorBase.position.y = -0.02;
    lookoutGroup.add(floorBase);
    factoryClickTargets.push(floorBase);

    // Central Observation Ring Platform (teal outer -> white ring -> red center ring)
    const centerRingGroup = new THREE.Group();
    centerRingGroup.position.set(0, -0.005, -0.4);
    const ringTeal = new THREE.Mesh(
      new THREE.RingGeometry(2.65, 3.35, 48),
      new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.5, side: THREE.DoubleSide })
    );
    ringTeal.rotation.x = -Math.PI * 0.5;
    const ringWhite = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.65, 48),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, side: THREE.DoubleSide })
    );
    ringWhite.rotation.x = -Math.PI * 0.5;
    const ringRed = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 2.1, 48),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.48, side: THREE.DoubleSide })
    );
    ringRed.rotation.x = -Math.PI * 0.5;
    const ringCore = new THREE.Mesh(
      new THREE.CircleGeometry(1.45, 40),
      new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.55 })
    );
    ringCore.rotation.x = -Math.PI * 0.5;
    centerRingGroup.add(ringTeal, ringWhite, ringRed, ringCore);

    // Subtle crisp white floor seam spokes radiating out from the center deck
    for (let a = 0; a < 6; a += 1) {
      const ang = (a / 6) * Math.PI * 2 + 0.35;
      const spoke = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, 14),
        new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.6 })
      );
      spoke.rotation.x = -Math.PI * 0.5;
      spoke.rotation.z = ang;
      spoke.position.set(Math.sin(ang) * 9.5, -0.008, Math.cos(ang) * 9.5);
      centerRingGroup.add(spoke);
    }
    lookoutGroup.add(centerRingGroup);

    // Panoramic Sky & Ocean Window Backdrop (Curved-style multi-bay windows)
    const skyTex = createLookoutSkyTexture();
    const skyWindowMat = new THREE.MeshBasicMaterial({
      map: skyTex || null,
      color: skyTex ? '#ffffff' : '#7dd3fc',
    });
    const backPanorama = new THREE.Mesh(new THREE.PlaneGeometry(34, 8.8), skyWindowMat);
    backPanorama.position.set(0, 4.9, -8.5);
    lookoutGroup.add(backPanorama);
    factoryClickTargets.push(backPanorama);

    // White Lookout Ceiling Header Ring/Beam above the panoramic windows
    const ceilingRim = new THREE.Mesh(
      new THREE.BoxGeometry(34, 1.1, 1.2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 })
    );
    ceilingRim.position.set(0, 8.8, -8.0);
    const tealCeilingTrim = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.36, 1.26),
      new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.4 })
    );
    tealCeilingTrim.position.set(0, 8.18, -7.95);
    lookoutGroup.add(ceilingRim, tealCeilingTrim);

    // Tall Teal Cylindrical Lookout Pillars dividing the panoramic windows
    [-11.2, -5.8, 0.2, 5.8, 11.2].forEach((px) => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.52, 9.2, 16),
        new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.38, metalness: 0.12 })
      );
      pillar.position.set(px, 4.5, -7.85);
      lookoutGroup.add(pillar);
      factoryClickTargets.push(pillar);
    });

    // Lower White & Teal Lookout Control Console Desk + Colorful Glowing Buttons
    const consoleBase = new THREE.Mesh(
      new THREE.BoxGeometry(34, 1.65, 1.35),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 })
    );
    consoleBase.position.set(0, 0.8, -7.85);
    const consoleTop = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.28, 1.55),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
    );
    consoleTop.position.set(0, 1.72, -7.78);
    const consoleSillTeal = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.24, 1.4),
      new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.45 })
    );
    consoleSillTeal.position.set(0, 1.98, -7.92);
    lookoutGroup.add(consoleBase, consoleTop, consoleSillTeal);
    factoryClickTargets.push(consoleBase, consoleTop);

    const btnColors = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#ef4444', '#22c55e', '#38bdf8'];
    for (let b = 0; b < 14; b += 1) {
      const bx = -8.6 + b * 1.32;
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.14, 0.34),
        new THREE.MeshStandardMaterial({
          color: btnColors[b % btnColors.length],
          emissive: btnColors[b % btnColors.length],
          emissiveIntensity: 0.28,
          roughness: 0.3,
        })
      );
      btn.position.set(bx, 1.92, -7.38);
      lookoutGroup.add(btn);
    }

    // Left-Side Iconic Curved Purple Arch + Gray Slide Tube + Yellow Swoosh Rail (from image_329cc117)
    const slideGroup = new THREE.Group();
    slideGroup.position.set(-7.6, 0, -5.8);
    const purpleArch = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.28, 12, 24, Math.PI),
      new THREE.MeshStandardMaterial({
        color: '#9333ea',
        roughness: 0.28,
        transparent: true,
        opacity: 0.88,
      })
    );
    purpleArch.position.set(0, 0.2, 0.9);
    purpleArch.rotation.y = 0.28;
    const tubeBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 3.8, 16),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.45, metalness: 0.18 })
    );
    tubeBody.rotation.z = 1.05;
    tubeBody.rotation.y = -0.35;
    tubeBody.position.set(1.4, 0.85, -0.1);
    const yellowRail = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.13, 8, 20, Math.PI * 0.75),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
    );
    yellowRail.position.set(0.3, 0.4, 1.25);
    yellowRail.rotation.y = 0.35;
    slideGroup.add(purpleArch, tubeBody, yellowRail);
    lookoutGroup.add(slideGroup);
    factoryClickTargets.push(purpleArch, tubeBody);

    // Right-Side Lookout Mission Screen + Red/White Shield Emblem (from image_329cc117)
    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(7.4, 3.35, -7.25);
    monitorGroup.rotation.y = -0.22;
    const monFrame = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.35, 0.28),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.25 })
    );
    const monScreen = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 1.9, 0.3),
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#38bdf8',
        emissiveIntensity: 0.38,
        roughness: 0.2,
      })
    );
    const shieldRed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.42, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
    );
    shieldRed.rotation.x = Math.PI * 0.5;
    shieldRed.position.set(0, 0, 0.14);
    const shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.08, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
    );
    shieldRing.position.set(0, 0, 0.21);
    monitorGroup.add(monFrame, monScreen, shieldRed, shieldRing);
    lookoutGroup.add(monitorGroup);
    factoryClickTargets.push(monFrame, monScreen);

    scene.add(lookoutGroup);

    // =========================================================================
    // 2 SPACED CONVEYOR LANES & TREAT DISPENSERS (5.9 units apart!)
    // Back lane: z = -3.35 (pups stand behind at z = -4.60)
    // Front lane: z = 2.55 (pups stand behind at z = 1.30)
    // =========================================================================
    const LANE_Z = [-3.35, 2.55];
    const BELT_LEN = 9.6;
    const beltSlatMeshes = [];
    const ovenGroups = [];
    const ovenRimMats = [];

    function beltFracToWorldX(frac) {
      return -BELT_LEN * 0.5 + frac * BELT_LEN;
    }

    LANE_Z.forEach((lz, rowIdx) => {
      const beltGroup = new THREE.Group();
      beltGroup.position.set(0.35, 0, lz);

      // Conveyor frame bed
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(BELT_LEN + 0.5, 0.38, 1.12),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 })
      );
      frame.position.y = 0.19;
      beltGroup.add(frame);
      factoryClickTargets.push(frame);

      const band = new THREE.Mesh(
        new THREE.BoxGeometry(BELT_LEN, 0.09, 0.88),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 })
      );
      band.position.y = 0.41;
      beltGroup.add(band);
      factoryClickTargets.push(band);

      // Moving yellow stripes along belt
      for (let s = 0; s < 14; s += 1) {
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.035, 0.8),
          new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.38 })
        );
        slat.position.set(-BELT_LEN * 0.5 + (s / 14) * BELT_LEN, 0.455, 0);
        beltGroup.add(slat);
        beltSlatMeshes.push({ mesh: slat, rowIdx, phase: s / 14 });
      }

      // Cute Treat Oven Dispenser at left end of each conveyor
      const oven = new THREE.Group();
      oven.position.set(-BELT_LEN * 0.5 - 0.38, 0, 0);

      const ovenBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 1.62, 1.38),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4, metalness: 0.12 })
      );
      ovenBody.position.y = 0.81;

      const ovenRoofMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        roughness: 0.35,
        emissive: '#f59e0b',
        emissiveIntensity: 0,
      });
      ovenRimMats.push(ovenRoofMat);

      const ovenRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.68, 4), ovenRoofMat);
      ovenRoof.rotation.y = Math.PI * 0.25;
      ovenRoof.position.y = 1.94;

      const ovenChimney = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.55, 10),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
      );
      ovenChimney.position.set(-0.22, 2.22, 0);

      const ovenGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.52, 0.76),
        new THREE.MeshStandardMaterial({
          color: '#fb923c',
          emissive: '#f97316',
          emissiveIntensity: 0.9,
        })
      );
      ovenGlow.position.set(0.55, 0.62, 0);

      oven.add(ovenBody, ovenRoof, ovenChimney, ovenGlow);
      beltGroup.add(oven);
      ovenGroups.push(oven);
      factoryClickTargets.push(ovenBody, ovenRoof, ovenChimney, ovenGlow);

      scene.add(beltGroup);
    });

    // =========================================================================
    // 6 PUP STATIONS WITH GENEROUS CLICK DOMES
    // =========================================================================
    const pupStations = new Map();

    Rules.PUPS.forEach((pup) => {
      const st = pup.stationPos;
      const sx = 0.35 + beltFracToWorldX(st.beltX);
      const sz = LANE_Z[st.row] - 1.25;

      const stationRoot = new THREE.Group();
      stationRoot.position.set(sx, 0, sz);
      scene.add(stationRoot);

      // Colored Pad + Rim + Feeding Bowl
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.88, 0.96, 0.16, 20),
        new THREE.MeshStandardMaterial({ color: pup.colorPrimary, roughness: 0.4 })
      );
      pad.position.y = 0.08;
      stationRoot.add(pad);

      const padRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.88, 0.07, 8, 22),
        new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.35 })
      );
      padRim.rotation.x = Math.PI * 0.5;
      padRim.position.y = 0.16;
      stationRoot.add(padRim);

      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.18, 16),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
      );
      bowl.position.set(0, 0.16, 0.72);
      stationRoot.add(bowl);

      // Generous invisible collider cylinder for easy 3yo tapping
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.08, 1.08, 2.4, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.15;
      hitMesh.userData.pupId = pup.id;
      stationRoot.add(hitMesh);
      pupClickTargets.push(hitMesh);

      const modelAnchor = new THREE.Group();
      modelAnchor.position.y = 0.16;
      stationRoot.add(modelAnchor);

      const visual = PupModels.createPupVisual(pup.id);
      modelAnchor.add(visual.group);

      pupStations.set(pup.id, {
        pup,
        stationRoot,
        modelAnchor,
        padRim,
        visual,
        chompAnim: 0,
      });
    });

    // Pool of active 3D Treat meshes & Crumb particles
    const beltMeshMap = new Map();
    const particleGroup = new THREE.Group();
    scene.add(particleGroup);
    const MAX_CRUMBS = 36;
    const crumbs = Array.from({ length: MAX_CRUMBS }, () => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 6, 6),
        new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.4 })
      );
      m.visible = false;
      particleGroup.add(m);
      return { mesh: m, active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 };
    });

    function spawnCrumbs(pupId, specialKind) {
      const st = pupStations.get(pupId);
      if (!st) return;
      const color =
        specialKind === 'rainbow'
          ? '#c084fc'
          : specialKind === 'gold'
          ? '#facc15'
          : specialKind === 'red'
          ? '#ef4444'
          : '#fbbf24';
      const basePos = st.stationRoot.position;
      let count = 0;
      for (let i = 0; i < MAX_CRUMBS && count < 7; i += 1) {
        const c = crumbs[i];
        if (c.active) continue;
        const ang = (Math.PI * 2 * count) / 7 + Math.random() * 0.4;
        c.active = true;
        c.life = 0.45 + Math.random() * 0.2;
        c.maxLife = c.life;
        c.vx = Math.cos(ang) * (1.2 + Math.random() * 1.3);
        c.vz = Math.sin(ang) * (1.2 + Math.random() * 1.3);
        c.vy = 2.6 + Math.random() * 1.8;
        c.mesh.material.color.set(color);
        c.mesh.position.set(basePos.x, 0.85, basePos.z + 0.55);
        c.mesh.scale.setScalar(1);
        c.mesh.visible = true;
        count += 1;
      }
    }

    function refreshPupModel(pupId) {
      const st = pupStations.get(pupId);
      if (!st) return;
      st.modelAnchor.remove(st.visual.group);
      st.visual = PupModels.createPupVisual(pupId);
      st.modelAnchor.add(st.visual.group);
    }

    const tempVec = new THREE.Vector3();
    function projectWorldToScreen(worldVec) {
      const rect = canvas.getBoundingClientRect();
      tempVec.copy(worldVec);
      tempVec.project(camera);
      return {
        x: rect.left + ((tempVec.x + 1) * 0.5) * rect.width,
        y: rect.top + ((1 - tempVec.y) * 0.5) * rect.height,
      };
    }

    function getPupScreenPosition(pupId) {
      const st = pupStations.get(pupId);
      if (!st) return null;
      return projectWorldToScreen(
        new THREE.Vector3(st.stationRoot.position.x, st.stationRoot.position.y + 1.45, st.stationRoot.position.z)
      );
    }

    function getScreenPoints() {
      const pups = {};
      for (const [pupId, st] of pupStations.entries()) {
        pups[pupId] = projectWorldToScreen(
          new THREE.Vector3(st.stationRoot.position.x, st.stationRoot.position.y + 0.95, st.stationRoot.position.z)
        );
      }
      // Front oven screen point for deterministic factory clicking
      const factory = projectWorldToScreen(
        new THREE.Vector3(0.35 - BELT_LEN * 0.5 - 0.38, 1.0, LANE_Z[1])
      );
      return { pups, factory };
    }

    let factoryPulseAnim = 0;

    function triggerFactoryPulse() {
      factoryPulseAnim = 1.0;
    }

    function triggerPupChompEffect(pupId, gainedText, specialKind) {
      const st = pupStations.get(pupId);
      if (!st) return;
      st.chompAnim = 1.0;
      spawnCrumbs(pupId, specialKind);
      if (onFloatingPopup) {
        const pt = getPupScreenPosition(pupId);
        if (pt) onFloatingPopup(pt.x, pt.y, gainedText, specialKind, pupId);
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || window.innerWidth));
      const h = Math.max(240, Math.round(rect.height || window.innerHeight));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;

      // Adapt framing cleanly for both portrait phones (390x844) and wide desktops (1440x900)
      if (w / h < 1.0) {
        camera.fov = 52;
        camera.position.set(0.0, 8.6, 15.2);
        camera.lookAt(0.0, 0.75, -1.1);
      } else {
        camera.fov = 42;
        camera.position.set(0.0, 7.6, 12.6);
        camera.lookAt(0.0, 0.85, -1.15);
      }
      camera.updateProjectionMatrix();
    }

    // Raycast tap/click: Pups take priority -> otherwise Factory (ovens/belts/Lookout)
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const pupHits = raycaster.intersectObjects(pupClickTargets, false);
      if (pupHits.length > 0 && pupHits[0].object && pupHits[0].object.userData.pupId) {
        if (onTapPup) onTapPup(pupHits[0].object.userData.pupId);
        return;
      }

      const facHits = raycaster.intersectObjects(factoryClickTargets, false);
      if (facHits.length > 0 || ndc.y > -0.98) {
        triggerFactoryPulse();
        if (onSelectFactory) onSelectFactory();
      }
    });

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let lastDrawMs = 0;

    function tick(now) {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const state = getState ? getState() : null;
      const activeMenu = getActiveMenu ? getActiveMenu() : 'pups';
      const tSec = now * 0.001;
      const mods = state ? Rules.getFactoryModifiersPure(state) : { speedMult: 1 };

      // Animate conveyor belt yellow slats
      for (let i = 0; i < beltSlatMeshes.length; i += 1) {
        const sl = beltSlatMeshes[i];
        const frac = (sl.phase + tSec * 0.24 * mods.speedMult) % 1;
        sl.mesh.position.x = beltFracToWorldX(frac);
      }

      // Animate oven bounce & golden highlight when Factory menu is active
      if (factoryPulseAnim > 0) factoryPulseAnim = Math.max(0, factoryPulseAnim - dt * 4.2);
      const ovenScale = 1 + Math.sin(factoryPulseAnim * Math.PI) * 0.1;
      for (let i = 0; i < ovenGroups.length; i += 1) {
        ovenGroups[i].scale.set(ovenScale, 1 + Math.sin(factoryPulseAnim * Math.PI) * 0.14, ovenScale);
      }
      for (let i = 0; i < ovenRimMats.length; i += 1) {
        ovenRimMats[i].emissiveIntensity =
          activeMenu === 'factory' ? 0.35 + Math.sin(tSec * 5) * 0.15 : 0.04;
      }

      // Sync active 3D treats on spaced conveyor lanes
      if (state && Array.isArray(state.beltItems)) {
        const activeIds = new Set();
        for (let i = 0; i < state.beltItems.length; i += 1) {
          const item = state.beltItems[i];
          activeIds.add(item.id);
          let entry = beltMeshMap.get(item.id);
          if (!entry) {
            const mesh = createBoneTreatMesh(item.kind, item.sizeScale || 1);
            scene.add(mesh);
            entry = { mesh, item };
            beltMeshMap.set(item.id, entry);
          }
          entry.mesh.position.set(
            0.35 + beltFracToWorldX(item.x),
            0.55 + Math.sin(tSec * 5 + item.id) * 0.035,
            LANE_Z[item.row]
          );
          entry.mesh.rotation.y = Math.sin(tSec * 2 + item.id) * 0.28;
        }
        for (const [id, entry] of beltMeshMap.entries()) {
          if (!activeIds.has(id)) {
            scene.remove(entry.mesh);
            beltMeshMap.delete(id);
          }
        }
      }

      // Animate 6 3D Pups & highlight selected pup pad rim when Pup menu is open
      for (const [pupId, st] of pupStations.entries()) {
        if (st.chompAnim > 0) st.chompAnim = Math.max(0, st.chompAnim - dt * 3.8);
        const stats = state ? Rules.getPupStatsPure(state, pupId) : { autoEatUnlocked: false };
        const isSelected = activeMenu === 'pups' && state && state.selectedPupId === pupId;
        st.padRim.material.color.set(isSelected ? '#fde047' : stats.autoEatUnlocked ? '#4ade80' : '#ffffff');
        st.padRim.scale.setScalar(isSelected ? 1.09 + Math.sin(tSec * 5) * 0.03 : 1);
        st.visual.animate(tSec, st.chompAnim, stats.autoEatUnlocked);
      }

      // Animate treat crumb bursts
      for (let i = 0; i < MAX_CRUMBS; i += 1) {
        const c = crumbs[i];
        if (!c.active) continue;
        c.life -= dt;
        if (c.life <= 0) {
          c.active = false;
          c.mesh.visible = false;
          continue;
        }
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.vy -= 9.5 * dt;
        c.mesh.scale.setScalar(Math.max(0.1, c.life / c.maxLife));
      }

      if (!softwareGl || now - lastDrawMs >= 85) {
        lastDrawMs = now;
        renderer.render(scene, camera);
      }

      rafId = requestAnimationFrame(tick);
    }

    resize();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);

    return {
      resize,
      refreshPupModel,
      triggerPupChompEffect,
      triggerFactoryPulse,
      getScreenPoints,
      dispose() {
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        renderer.dispose();
      },
    };
  }

  root.PupFactoryScene = {
    createFactoryScene,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

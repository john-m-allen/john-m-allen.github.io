// Interactive 3D Lookout Treat Factory Stage (16 Visual Upgrades + Help Wanted Sign + 9 Scurrying Helpers)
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

    const sky = ctx.createLinearGradient(0, 0, 0, 210);
    sky.addColorStop(0, '#0284c7');
    sky.addColorStop(0.55, '#38bdf8');
    sky.addColorStop(1, '#bae6fd');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 210);

    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 200, 512, 56);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(0, 198, 512, 5);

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

  function createHelpWantedSignTexture() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Bright cream signboard with red PAW frame
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(0, 0, 512, 320);

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 490, 298);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.strokeRect(22, 22, 468, 276);

    // Top Red Header Ribbon
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(36, 36, 440, 82);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HELP WANTED!', 256, 79);

    // Cute Paw Emblem in center + CTA bottom pill
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(256, 178, 30, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    [
      [216, 146],
      [242, 134],
      [270, 134],
      [296, 146],
    ].forEach(([tx, ty]) => {
      ctx.beginPath();
      ctx.arc(tx, ty, 11, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.roundRect(76, 222, 360, 58, 16);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.fillText('TAP TO HIRE HELP!', 256, 252);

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

  function createFactoryScene({
    canvas,
    getState,
    getActiveMenu,
    onTapPup,
    onSelectFactory,
    onSelectHelp,
    onFloatingPopup,
  }) {
    if (!THREE || !Rules || !PupModels || !canvas) {
      return {
        resize() {},
        refreshPupModel() {},
        refreshHelperModel() {},
        triggerPupChompEffect() {},
        triggerHelperChompEffect() {},
        triggerFactoryPulse() {},
        getScreenPoints() {
          return { pups: {}, factory: { x: 0, y: 0 }, helpSign: { x: 0, y: 0 } };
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
        refreshHelperModel() {},
        triggerPupChompEffect() {},
        triggerHelperChompEffect() {},
        triggerFactoryPulse() {},
        getScreenPoints() {
          return { pups: {}, factory: { x: 0, y: 0 }, helpSign: { x: 0, y: 0 } };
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

    const hemi = new THREE.HemisphereLight('#ffffff', '#fde047', 1.25);
    const dir = new THREE.DirectionalLight('#fffbeb', 1.32);
    dir.position.set(5, 13, 9);
    const rim = new THREE.DirectionalLight('#7dd3fc', 0.55);
    rim.position.set(-7, 7, -6);
    scene.add(hemi, dir, rim);

    const pupClickTargets = [];
    const helpSignClickTargets = [];
    const factoryClickTargets = [];

    // =========================================================================
    // PAW PATROL LOOKOUT OBSERVATION DECK ENVIRONMENT
    // =========================================================================
    const lookoutGroup = new THREE.Group();

    const floorMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.65, metalness: 0.03 });
    const floorBase = new THREE.Mesh(new THREE.PlaneGeometry(54, 42), floorMat);
    floorBase.rotation.x = -Math.PI * 0.5;
    floorBase.position.y = -0.02;
    lookoutGroup.add(floorBase);
    factoryClickTargets.push(floorBase);

    // Central Observation Ring Platform
    const centerRingGroup = new THREE.Group();
    centerRingGroup.position.set(0, -0.005, -0.4);
    const ringTealMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.5, side: THREE.DoubleSide });
    const ringTeal = new THREE.Mesh(new THREE.RingGeometry(2.65, 3.35, 48), ringTealMat);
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

    // Panoramic Sky & Ocean Window Backdrop
    const skyTex = createLookoutSkyTexture();
    const skyWindowMat = new THREE.MeshBasicMaterial({
      map: skyTex || null,
      color: skyTex ? '#ffffff' : '#7dd3fc',
    });
    const backPanorama = new THREE.Mesh(new THREE.PlaneGeometry(34, 8.8), skyWindowMat);
    backPanorama.position.set(0, 4.9, -8.85);
    lookoutGroup.add(backPanorama);
    factoryClickTargets.push(backPanorama);

    const ceilingRim = new THREE.Mesh(
      new THREE.BoxGeometry(34, 1.1, 1.2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 })
    );
    ceilingRim.position.set(0, 8.8, -8.35);
    const tealCeilingTrim = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.36, 1.26),
      new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.4 })
    );
    tealCeilingTrim.position.set(0, 8.18, -8.3);
    lookoutGroup.add(ceilingRim, tealCeilingTrim);

    // Tall Teal Cylindrical Lookout Pillars (change color on Royal Gold Press!)
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.38, metalness: 0.12 });
    [-11.2, -5.8, 0.2, 5.8, 11.2].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 9.2, 16), pillarMat);
      pillar.position.set(px, 4.5, -8.22);
      lookoutGroup.add(pillar);
      factoryClickTargets.push(pillar);
    });

    // Lower White & Teal Lookout Control Console Desk + Colorful Glowing Buttons
    const consoleBase = new THREE.Mesh(
      new THREE.BoxGeometry(34, 1.65, 1.35),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 })
    );
    consoleBase.position.set(0, 0.8, -8.22);
    const consoleTop = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.28, 1.55),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
    );
    consoleTop.position.set(0, 1.72, -8.15);
    const consoleSillTeal = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.24, 1.4),
      new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.45 })
    );
    consoleSillTeal.position.set(0, 1.98, -8.29);
    lookoutGroup.add(consoleBase, consoleTop, consoleSillTeal);
    factoryClickTargets.push(consoleBase, consoleTop);

    const btnColors = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#ef4444', '#22c55e', '#38bdf8'];
    for (let b = 0; b < 14; b += 1) {
      const bx = -8.6 + b * 1.32;
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.12, 0.28),
        new THREE.MeshStandardMaterial({
          color: btnColors[b % btnColors.length],
          emissive: btnColors[b % btnColors.length],
          emissiveIntensity: 0.28,
          roughness: 0.3,
        })
      );
      btn.position.set(bx, 1.92, -7.52);
      lookoutGroup.add(btn);
    }

    // =========================================================================
    // TOP-RIGHT "HELP WANTED!" SIGN BEHIND THE PUPS (Mounted cleanly atop console sill)
    // =========================================================================
    const helpSignGroup = new THREE.Group();
    helpSignGroup.position.set(3.15, 3.04, -7.88);
    helpSignGroup.rotation.y = -0.12;

    const signPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.65, 10),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.6 })
    );
    signPost.position.set(0, -0.98, -0.04);

    const signBackingMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.38,
      emissive: '#f59e0b',
      emissiveIntensity: 0,
    });
    const signBacking = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.94, 0.2), signBackingMat);

    const helpTex = createHelpWantedSignTexture();
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.95, 1.76),
      new THREE.MeshBasicMaterial({ map: helpTex || null, color: '#ffffff' })
    );
    signFace.position.z = 0.11;

    // Generous hitbox over Help Wanted sign so toddlers & mobile taps hit cleanly
    const helpHitBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 2.3, 1.0),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    helpSignGroup.add(signPost, signBacking, signFace, helpHitBox);
    lookoutGroup.add(helpSignGroup);
    helpSignClickTargets.push(signBacking, signFace, helpHitBox);

    scene.add(lookoutGroup);

    // =========================================================================
    // 2 FOREGROUND CONVEYOR LANES & TREAT DISPENSERS (Non-clipping pad/bowl/belt spacing)
    // =========================================================================
    const LANE_Z = [-0.82, 2.68];
    const BELT_LEN = 7.2;
    const BELT_CENTER_X = 0.4;
    const beltSlatMeshes = [];
    const beltSlatMats = [];
    const beltBandMats = [];
    const beltFrameMats = [];
    const ovenGroups = [];
    const ovenBodyMats = [];
    const ovenRimMats = [];

    function beltFracToWorldX(frac) {
      return -BELT_LEN * 0.5 + frac * BELT_LEN;
    }

    const railTrimGroup = new THREE.Group();
    const rocketClusterGroup = new THREE.Group();
    const turboRollerMeshes = [];
    const turboRollerGroup = new THREE.Group();
    const cutterStampers = [];
    const cutterGroup = new THREE.Group();
    const twinOvenGroup = new THREE.Group();
    const royalCrowns = [];
    const royalCrownGroup = new THREE.Group();
    const warmOvenExtrasGroup = new THREE.Group();
    const glazeArchGroup = new THREE.Group();

    LANE_Z.forEach((lz, rowIdx) => {
      const beltGroup = new THREE.Group();
      beltGroup.position.set(BELT_CENTER_X, 0, lz);

      const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 });
      beltFrameMats.push(frameMat);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN + 0.5, 0.38, 0.88), frameMat);
      frame.position.y = 0.19;
      beltGroup.add(frame);
      factoryClickTargets.push(frame);

      const bandMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 });
      beltBandMats.push(bandMat);
      const band = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN, 0.09, 0.7), bandMat);
      band.position.y = 0.41;
      beltGroup.add(band);
      factoryClickTargets.push(band);

      const slatMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.38 });
      beltSlatMats.push(slatMat);
      for (let s = 0; s < 14; s += 1) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.64), slatMat);
        slat.position.set(-BELT_LEN * 0.5 + (s / 14) * BELT_LEN, 0.455, 0);
        beltGroup.add(slat);
        beltSlatMeshes.push({ mesh: slat, rowIdx, phase: s / 14 });
      }

      // RedBerry side trim rails (#3 red-treat-hopper visual) flush along belt frame
      [-0.46, 0.46].forEach((rz) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(BELT_LEN + 0.4, 0.12, 0.07),
          new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
        );
        rail.position.set(BELT_CENTER_X, 0.42, lz + rz);
        railTrimGroup.add(rail);
      });

      // Peanut Glaze Arch (#5 peanut-glaze visual) positioned cleanly before first pup station
      const gArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.08, 8, 18, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.38 })
      );
      gArch.rotation.y = Math.PI * 0.5;
      gArch.position.set(BELT_CENTER_X - BELT_LEN * 0.36, 0.4, lz);
      glazeArchGroup.add(gArch);

      // Turbo Side Roller Wheels (#7 turbo-rollers visual) flush along front side of frame
      for (let w = 0; w < 5; w += 1) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.16, 0.09, 10),
          new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.3, emissive: '#facc15', emissiveIntensity: 0.25 })
        );
        wheel.rotation.x = Math.PI * 0.5;
        wheel.position.set(BELT_CENTER_X - BELT_LEN * 0.4 + w * (BELT_LEN * 0.2), 0.22, lz + 0.49);
        turboRollerGroup.add(wheel);
        turboRollerMeshes.push(wheel);
      }

      // Giant Paw Cookie Stamper Arch (#8 jumbo-cutters visual)
      const stamperArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.1, 8, 18, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#9333ea', roughness: 0.35 })
      );
      stamperArch.rotation.y = Math.PI * 0.5;
      stamperArch.position.set(BELT_CENTER_X + BELT_LEN * 0.16, 0.4, lz);
      const stamperHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: '#c084fc', roughness: 0.3 })
      );
      stamperHead.position.set(BELT_CENTER_X + BELT_LEN * 0.16, 0.88, lz);
      cutterGroup.add(stamperArch, stamperHead);
      cutterStampers.push(stamperHead);

      // Rocket Thruster Booster at right belt end (#14 rocket-belts visual)
      const rocketBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.3, 0.96, 12),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.32, metalness: 0.3 })
      );
      rocketBody.rotation.z = Math.PI * 0.5;
      rocketBody.position.set(BELT_CENTER_X + BELT_LEN * 0.5 + 0.42, 0.36, lz);
      const rocketFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.68, 10),
        new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f97316', emissiveIntensity: 0.95 })
      );
      rocketFlame.rotation.z = -Math.PI * 0.5;
      rocketFlame.position.set(BELT_CENTER_X + BELT_LEN * 0.5 + 1.12, 0.36, lz);
      rocketClusterGroup.add(rocketBody, rocketFlame);

      // Treat Oven Dispenser at left end
      const oven = new THREE.Group();
      oven.position.set(-BELT_LEN * 0.5 - 0.38, 0, 0);

      const ovenBodyMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4, metalness: 0.12 });
      ovenBodyMats.push(ovenBodyMat);
      const ovenBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.62, 1.24), ovenBodyMat);
      ovenBody.position.y = 0.81;

      const ovenRoofMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        roughness: 0.35,
        emissive: '#f59e0b',
        emissiveIntensity: 0,
      });
      ovenRimMats.push(ovenRoofMat);

      const ovenRoof = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.64, 4), ovenRoofMat);
      ovenRoof.rotation.y = Math.PI * 0.25;
      ovenRoof.position.y = 1.92;

      const ovenChimney = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.21, 0.5, 10),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
      );
      ovenChimney.position.set(-0.2, 2.2, 0);

      const ovenGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.5, 0.7),
        new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f97316', emissiveIntensity: 0.9 })
      );
      ovenGlow.position.set(0.54, 0.62, 0);

      oven.add(ovenBody, ovenRoof, ovenChimney, ovenGlow);
      beltGroup.add(oven);
      ovenGroups.push(oven);
      factoryClickTargets.push(ovenBody, ovenRoof, ovenChimney, ovenGlow);

      // Warm Oven Brass Trim & Amber Lamp mounted cleanly outside oven doorway (#1 warm-ovens visual)
      const warmLamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f97316', emissiveIntensity: 0.9 })
      );
      warmLamp.position.set(BELT_CENTER_X - BELT_LEN * 0.5 + 0.3, 1.28, lz);
      const brassPlate = new THREE.Mesh(
        new THREE.BoxGeometry(1.24, 0.16, 1.3),
        new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.45, roughness: 0.3 })
      );
      brassPlate.position.set(BELT_CENTER_X - BELT_LEN * 0.5 - 0.38, 1.62, lz);
      warmOvenExtrasGroup.add(warmLamp, brassPlate);

      // Twin Oven Second Story seated cleanly above lower roof (#10 twin-ovens visual)
      const upperOven = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.86, 0.96),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38 })
      );
      upperOven.position.set(BELT_CENTER_X - BELT_LEN * 0.5 - 0.38, 2.68, lz);
      const upperRoof = new THREE.Mesh(
        new THREE.ConeGeometry(0.72, 0.52, 4),
        new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.3 })
      );
      upperRoof.rotation.y = Math.PI * 0.25;
      upperRoof.position.set(BELT_CENTER_X - BELT_LEN * 0.5 - 0.38, 3.36, lz);
      twinOvenGroup.add(upperOven, upperRoof);

      // Royal Crown Finial cleanly atop active top roof (#13 royal-gold-press visual)
      const crownRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.55, roughness: 0.22, emissive: '#eab308', emissiveIntensity: 0.3 })
      );
      crownRing.position.set(BELT_CENTER_X - BELT_LEN * 0.5 - 0.38, 2.38, lz);
      royalCrownGroup.add(crownRing);
      royalCrowns.push(crownRing);

      scene.add(beltGroup);
    });

    // =========================================================================
    // 16 FACTORY UPGRADE VISUAL PROPS (Flush against console front edge z = -7.38!)
    // =========================================================================
    // #2 Butter Dough Mixer (flush against back console wall)
    const mixerGroup = new THREE.Group();
    mixerGroup.position.set(-3.35, 0, -7.02);
    mixerGroup.scale.setScalar(0.46);
    const mixerBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.52, 1.15, 16),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
    );
    mixerBowl.position.y = 0.58;
    const mixerDough = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.6 })
    );
    mixerDough.position.y = 1.05;
    const mixerPaddle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.75, 0.85),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3 })
    );
    mixerPaddle.position.y = 1.45;
    mixerGroup.add(mixerBowl, mixerDough, mixerPaddle);

    // #3 RedBerry Treat Vat (flush against back console wall)
    const berryVatGroup = new THREE.Group();
    berryVatGroup.position.set(-1.95, 0, -7.04);
    berryVatGroup.scale.setScalar(0.46);
    const vatBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 1.55, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
    );
    vatBody.position.y = 0.78;
    const vatCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.4 })
    );
    vatCap.position.y = 1.52;
    berryVatGroup.add(vatBody, vatCap);

    // #4 Lookout Treat Slide (far-left back corner cleanly visible to the left of the ovens)
    const slideUpgradeGroup = new THREE.Group();
    slideUpgradeGroup.position.set(-8.65, 0, -6.96);
    slideUpgradeGroup.scale.setScalar(0.4);
    const purpleArch = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.28, 12, 24, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#9333ea', roughness: 0.28, transparent: true, opacity: 0.88 })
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
    slideUpgradeGroup.add(purpleArch, tubeBody, yellowRail);

    // #6 Twin Cherry Berry Dipper Tanks (flush against back console wall)
    const berryDipperGroup = new THREE.Group();
    berryDipperGroup.position.set(1.95, 0, -7.14);
    berryDipperGroup.scale.setScalar(0.48);
    [-0.55, 0.55].forEach((dx) => {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 1.45, 14),
        new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.32 })
      );
      tank.position.set(dx, 0.72, 0);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: '#22c55e' })
      );
      stem.position.set(dx, 1.6, 0);
      berryDipperGroup.add(tank, stem);
    });

    // #9 Golden Bone Treasure Vault (flush against back console wall)
    const goldVaultGroup = new THREE.Group();
    goldVaultGroup.position.set(-4.72, 0, -7.1);
    goldVaultGroup.scale.setScalar(0.46);
    const vaultBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 1.5, 1.05),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.55, roughness: 0.25 })
    );
    vaultBox.position.y = 0.75;
    const vaultWheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.08, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.4, roughness: 0.3 })
    );
    vaultWheel.position.set(0, 0.78, 0.56);
    goldVaultGroup.add(vaultBox, vaultWheel);

    // #11 Super Red Neon Syrup Pipes flush against back window sill
    const syrupPipesGroup = new THREE.Group();
    const pipe1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 20, 12),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.6 })
    );
    pipe1.rotation.z = Math.PI * 0.5;
    pipe1.position.set(0, 2.15, -8.12);
    syrupPipesGroup.add(pipe1);

    // #12 Triple-Layer Frosting Tower Cake (flush against back console wall, clear of center pillar)
    const cakeTowerGroup = new THREE.Group();
    cakeTowerGroup.position.set(-0.8, 0, -6.94);
    cakeTowerGroup.scale.setScalar(0.42);
    const tier1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.7, 18),
      new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.4 })
    );
    tier1.position.y = 0.35;
    const tier2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.78, 0.65, 18),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.4 })
    );
    tier2.position.y = 1.0;
    const tier3 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 0.6, 18),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
    );
    tier3.position.y = 1.62;
    const cherryTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25 })
    );
    cherryTop.position.y = 2.08;
    cakeTowerGroup.add(tier1, tier2, tier3, cherryTop);

    // #15 Rainbow Arch directly against Lookout glass window
    const rainbowGroup = new THREE.Group();
    rainbowGroup.position.set(-0.6, 2.0, -8.35);
    rainbowGroup.scale.setScalar(0.76);
    [
      { r: 5.4, c: '#ef4444' },
      { r: 5.05, c: '#facc15' },
      { r: 4.7, c: '#22c55e' },
      { r: 4.35, c: '#38bdf8' },
      { r: 4.0, c: '#a855f7' },
    ].forEach((band) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(band.r, 0.16, 8, 36, Math.PI),
        new THREE.MeshStandardMaterial({ color: band.c, emissive: band.c, emissiveIntensity: 0.22, roughness: 0.35 })
      );
      rainbowGroup.add(arc);
    });

    // #16 Lookout Grand Bakery Golden Star Crest against upper glass window
    const grandStarGroup = new THREE.Group();
    grandStarGroup.position.set(0, 5.9, -8.35);
    grandStarGroup.scale.setScalar(0.72);
    const starCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.65, metalness: 0.4 })
    );
    grandStarGroup.add(starCore);

    const upgradeVisuals = {
      'warm-ovens': warmOvenExtrasGroup,
      'butter-mixer': mixerGroup,
      'red-treat-hopper': [berryVatGroup, railTrimGroup],
      'lookout-slide': slideUpgradeGroup,
      'peanut-glaze': glazeArchGroup,
      'berry-dipper': berryDipperGroup,
      'turbo-rollers': turboRollerGroup,
      'jumbo-cutters': cutterGroup,
      'golden-vault': goldVaultGroup,
      'twin-ovens': twinOvenGroup,
      'super-red-syrup': syrupPipesGroup,
      'triple-frosting': cakeTowerGroup,
      'royal-gold-press': royalCrownGroup,
      'rocket-belts': rocketClusterGroup,
      'rainbow-foundry': rainbowGroup,
      'lookout-bakery': grandStarGroup,
    };

    Object.values(upgradeVisuals).forEach((entry) => {
      const arr = Array.isArray(entry) ? entry : [entry];
      arr.forEach((grp) => {
        grp.visible = false;
        scene.add(grp);
      });
    });

    function syncFactoryVisualUpgrades(state) {
      const unlocked = (state && state.factoryUnlocked) || {};
      Object.entries(upgradeVisuals).forEach(([id, entry]) => {
        const show = Boolean(unlocked[id]);
        const arr = Array.isArray(entry) ? entry : [entry];
        arr.forEach((grp) => {
          grp.visible = show;
        });
      });

      // Keep royal crown cleanly perched atop twin oven if both are built
      const twinOn = Boolean(unlocked['twin-ovens']);
      for (let i = 0; i < royalCrowns.length; i += 1) {
        royalCrowns[i].position.y = twinOn ? 3.74 : 2.38;
      }

      // Dynamic material color upgrades tied to specific factory machines
      const turboOn = Boolean(unlocked['turbo-rollers']);
      beltBandMats.forEach((m) => m.color.set(turboOn ? '#06b6d4' : '#0284c7'));

      const berryOn = Boolean(unlocked['berry-dipper']);
      beltSlatMats.forEach((m) => m.color.set(berryOn ? '#fda4af' : '#fde047'));

      const syrupOn = Boolean(unlocked['super-red-syrup']);
      ovenBodyMats.forEach((m) => m.color.set(syrupOn ? '#991b1b' : '#ef4444'));

      const goldVaultOn = Boolean(unlocked['golden-vault']);
      ringTealMat.color.set(goldVaultOn ? '#eab308' : '#0d9488');

      const royalOn = Boolean(unlocked['royal-gold-press']);
      pillarMat.color.set(royalOn ? '#eab308' : '#0d9488');

      const grandOn = Boolean(unlocked['lookout-bakery']);
      floorMat.color.set(grandOn ? '#fef08a' : '#fde047');
    }

    // =========================================================================
    // 6 PUP STATIONS WITH CLEAN PAD / BOWL / BELT SEPARATION
    // =========================================================================
    const pupStations = new Map();

    Rules.PUPS.forEach((pup) => {
      const st = pup.stationPos;
      const sx = BELT_CENTER_X + beltFracToWorldX(st.beltX);
      const sz = LANE_Z[st.row] - 1.54;

      const stationRoot = new THREE.Group();
      stationRoot.position.set(sx, 0, sz);
      scene.add(stationRoot);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.74, 0.14, 20),
        new THREE.MeshStandardMaterial({ color: pup.colorPrimary, roughness: 0.4 })
      );
      pad.position.y = 0.07;
      stationRoot.add(pad);

      const padRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.06, 8, 22),
        new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.35 })
      );
      padRim.rotation.x = Math.PI * 0.5;
      padRim.position.y = 0.14;
      stationRoot.add(padRim);

      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.16, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
      );
      bowl.position.set(0.76, 0.08, 0.68);
      stationRoot.add(bowl);

      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.84, 2.2, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.1;
      hitMesh.userData.pupId = pup.id;
      stationRoot.add(hitMesh);
      pupClickTargets.push(hitMesh);

      const modelAnchor = new THREE.Group();
      modelAnchor.position.y = 0.14;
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

    // =========================================================================
    // 9 HELP WANTED CHARACTERS ON 9 DISTINCT Z LANES (-3.48 .. -6.32)
    // =========================================================================
    const HELPER_LANE_ORDER = [
      'cali',
      'princess',
      'robo_dog',
      'humdinger',
      'monkey',
      'captain_turbot',
      'katie',
      'carlos',
      'ryder',
    ];
    const helperActors = new Map();
    const helpersList = Rules.HELPERS || [];
    helpersList.forEach((h, idx) => {
      const orderIdx = HELPER_LANE_ORDER.indexOf(h.id);
      const laneIndex = orderIdx >= 0 ? orderIdx : idx;
      const laneZ = -3.48 - laneIndex * 0.355;

      const rootNode = new THREE.Group();
      rootNode.visible = false;
      rootNode.position.set(-8.5, 0, laneZ);
      scene.add(rootNode);

      const visual = PupModels.createHelperVisual(h.id, idx * 1.45);
      rootNode.add(visual.group);

      helperActors.set(h.id, {
        helper: h,
        rootNode,
        visual,
        chompPop: 0,
      });
    });

    function refreshHelperModel(helperId) {
      const actor = helperActors.get(helperId);
      if (!actor) return;
      actor.rootNode.remove(actor.visual.group);
      const idx = helpersList.findIndex((h) => h.id === helperId);
      actor.visual = PupModels.createHelperVisual(helperId, Math.max(0, idx) * 1.45);
      actor.rootNode.add(actor.visual.group);
    }

    // =========================================================================
    // ACTIVE 3D TREAT MESHES & CRUMB BURSTS
    // =========================================================================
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

    function spawnCrumbsAt(worldPos, specialKind) {
      const color =
        specialKind === 'rainbow'
          ? '#c084fc'
          : specialKind === 'gold'
          ? '#facc15'
          : specialKind === 'red'
          ? '#ef4444'
          : '#fbbf24';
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
        c.mesh.position.set(worldPos.x, 0.85, worldPos.z + 0.35);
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

    function getScreenPoints() {
      const pups = {};
      for (const [pupId, st] of pupStations.entries()) {
        pups[pupId] = projectWorldToScreen(
          new THREE.Vector3(st.stationRoot.position.x, st.stationRoot.position.y + 0.95, st.stationRoot.position.z)
        );
      }
      const factory = projectWorldToScreen(
        new THREE.Vector3(BELT_CENTER_X - BELT_LEN * 0.5 - 0.38, 1.0, LANE_Z[1])
      );
      const helpSign = projectWorldToScreen(
        new THREE.Vector3(helpSignGroup.position.x, helpSignGroup.position.y, helpSignGroup.position.z)
      );
      return { pups, factory, helpSign };
    }

    let factoryPulseAnim = 0;
    let helpSignPulseAnim = 0;

    function triggerFactoryPulse() {
      factoryPulseAnim = 1.0;
    }

    function triggerHelpSignPulse() {
      helpSignPulseAnim = 1.0;
    }

    function triggerPupChompEffect(pupId, gainedText, specialKind) {
      const st = pupStations.get(pupId);
      if (!st) return;
      st.chompAnim = 1.0;
      spawnCrumbsAt(st.stationRoot.position, specialKind);
      if (onFloatingPopup) {
        const pt = projectWorldToScreen(
          new THREE.Vector3(st.stationRoot.position.x, st.stationRoot.position.y + 1.45, st.stationRoot.position.z)
        );
        if (pt) onFloatingPopup(pt.x, pt.y, gainedText, specialKind);
      }
    }

    function triggerHelperChompEffect(helperId, gainedText, specialKind) {
      const actor = helperActors.get(helperId);
      if (!actor || !actor.rootNode.visible) return;
      actor.chompPop = 1.0;
      // Only show popup/crumbs when walking inside visible center window
      if (Math.abs(actor.rootNode.position.x) <= 6.2) {
        spawnCrumbsAt(actor.rootNode.position, specialKind);
        if (onFloatingPopup) {
          const pt = projectWorldToScreen(
            new THREE.Vector3(actor.rootNode.position.x, 1.65, actor.rootNode.position.z)
          );
          if (pt) onFloatingPopup(pt.x, pt.y, gainedText, specialKind);
        }
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || window.innerWidth));
      const h = Math.max(240, Math.round(rect.height || window.innerHeight));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;

      if (w / h < 1.0) {
        camera.fov = 45;
        camera.position.set(0.0, 5.85, 11.4);
        camera.lookAt(0.0, 1.15, -0.55);
      } else {
        camera.fov = 38;
        camera.position.set(0.0, 5.15, 9.2);
        camera.lookAt(0.0, 1.25, -0.7);
      }
      camera.updateProjectionMatrix();
    }

    // Raycast priority: 1) Pups -> 2) Help Wanted Sign -> 3) Factory (ovens/belts/floor)
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.cancelable) e.preventDefault();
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

        const helpHits = raycaster.intersectObjects(helpSignClickTargets, false);
        if (helpHits.length > 0) {
          triggerHelpSignPulse();
          if (onSelectHelp) onSelectHelp();
          return;
        }

        const facHits = raycaster.intersectObjects(factoryClickTargets, false);
        if (facHits.length > 0 || ndc.y > -0.98) {
          triggerFactoryPulse();
          if (onSelectFactory) onSelectFactory();
        }
      },
      { passive: false }
    );

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    function tick(now) {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const state = getState ? getState() : null;
      const activeMenu = getActiveMenu ? getActiveMenu() : 'pups';
      const tSec = now * 0.001;
      const mods = state ? Rules.getFactoryModifiersPure(state) : { speedMult: 1 };

      if (state) syncFactoryVisualUpgrades(state);

      // Animate conveyor belt yellow slats & optional upgrade props
      for (let i = 0; i < beltSlatMeshes.length; i += 1) {
        const sl = beltSlatMeshes[i];
        const frac = (sl.phase + tSec * 0.24 * mods.speedMult) % 1;
        sl.mesh.position.x = beltFracToWorldX(frac);
      }

      if (mixerGroup.visible) mixerPaddle.rotation.y = tSec * 4.5;
      if (turboRollerGroup.visible) {
        for (let i = 0; i < turboRollerMeshes.length; i += 1) {
          turboRollerMeshes[i].rotation.y = tSec * 7.5;
        }
      }
      if (cutterGroup.visible) {
        for (let i = 0; i < cutterStampers.length; i += 1) {
          cutterStampers[i].position.y = 0.78 + Math.abs(Math.sin(tSec * 4.2 + i)) * 0.2;
        }
      }
      if (grandStarGroup.visible) {
        starCore.rotation.y = tSec * 1.8;
        starCore.position.y = Math.sin(tSec * 2.5) * 0.16;
      }

      // Animate oven bounce & highlights
      if (factoryPulseAnim > 0) factoryPulseAnim = Math.max(0, factoryPulseAnim - dt * 4.2);
      const ovenScale = 1 + Math.sin(factoryPulseAnim * Math.PI) * 0.1;
      for (let i = 0; i < ovenGroups.length; i += 1) {
        ovenGroups[i].scale.set(ovenScale, 1 + Math.sin(factoryPulseAnim * Math.PI) * 0.14, ovenScale);
      }
      for (let i = 0; i < ovenRimMats.length; i += 1) {
        ovenRimMats[i].emissiveIntensity =
          activeMenu === 'factory' ? 0.38 + Math.sin(tSec * 5) * 0.15 : 0.04;
      }

      // Highlight Help Wanted Sign via glow ONLY (never scale/zoom when clicked!)
      if (helpSignPulseAnim > 0) helpSignPulseAnim = Math.max(0, helpSignPulseAnim - dt * 4.2);
      helpSignGroup.scale.setScalar(1);
      helpSignGroup.rotation.z = Math.sin(tSec * 2.2) * 0.015;
      signBackingMat.emissiveIntensity =
        Math.max(
          activeMenu === 'helpers' ? 0.45 + Math.sin(tSec * 5) * 0.2 : 0.04,
          helpSignPulseAnim * 0.85
        );

      // Sync active 3D treats on conveyor lanes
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
            BELT_CENTER_X + beltFracToWorldX(item.x),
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

      // Animate 6 3D Pups
      for (const [pupId, st] of pupStations.entries()) {
        if (st.chompAnim > 0) st.chompAnim = Math.max(0, st.chompAnim - dt * 3.8);
        const stats = state ? Rules.getPupStatsPure(state, pupId) : { autoEatUnlocked: false };
        const isSelected = activeMenu === 'pups' && state && state.selectedPupId === pupId;
        st.padRim.material.color.set(isSelected ? '#fde047' : stats.autoEatUnlocked ? '#4ade80' : '#ffffff');
        st.padRim.scale.setScalar(isSelected ? 1.07 + Math.sin(tSec * 5) * 0.025 : 1);
        st.visual.animate(tSec, st.chompAnim, stats.autoEatUnlocked);
      }

      // Animate unlocked Help Wanted characters scurrying cleanly along dedicated Z lanes behind pups
      const helpersUnlocked = (state && state.helpersUnlocked) || {};
      const helperTimers = (state && state.helperTimers) || {};
      for (const [helperId, actor] of helperActors.entries()) {
        const hired = Boolean(helpersUnlocked[helperId]);
        actor.rootNode.visible = hired;
        if (!hired) continue;
        if (actor.chompPop > 0) actor.chompPop = Math.max(0, actor.chompPop - dt * 4.5);
        const ht = helperTimers[helperId];
        if (ht) {
          actor.rootNode.position.x = ht.x;
          actor.visual.animateScurry(tSec, ht.dir, actor.chompPop);
        }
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

      if (!softwareGl) {
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(tick);
      } else {
        renderer.render(scene, camera);
        setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 200);
      }
    }

    resize();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);

    return {
      resize,
      refreshPupModel,
      refreshHelperModel,
      triggerPupChompEffect,
      triggerHelperChompEffect,
      triggerFactoryPulse,
      triggerHelpSignPulse,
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

// High-detail 3D PBR Animated Enemy & Hazard Critter Models matching the PAW Patrol Show / Pup GLB aesthetic
(function (root) {
  const THREE = root.THREE;
  if (!THREE) return;

  const matCache = new Map();
  function getMat(hex, roughness = 0.48, metalness = 0.1, emissive = '#000000', emissiveIntensity = 0) {
    const key = `${hex}|${roughness}|${metalness}|${emissive}|${emissiveIntensity}`;
    if (matCache.has(key)) return matCache.get(key);
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
    });
    matCache.set(key, mat);
    return mat;
  }

  function addGlossyEyes(headGroup, xOffset, y, z, radius = 0.095, irisHex = null) {
    const white = getMat('#ffffff', 0.18, 0.04);
    const dark = getMat('#0f172a', 0.14, 0.1);
    const iris = irisHex ? getMat(irisHex, 0.22, 0.08) : null;

    [-xOffset, xOffset].forEach((ex) => {
      const scl = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), white);
      scl.scale.set(0.95, 1.12, 0.85);
      scl.position.set(ex, y, z);
      headGroup.add(scl);

      if (iris) {
        const ir = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.68, 10, 8), iris);
        ir.position.set(ex, y, z + radius * 0.35);
        headGroup.add(ir);
      }

      const pup = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.45, 8, 8), dark);
      pup.position.set(ex, y, z + radius * 0.56);
      headGroup.add(pup);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.18, 6, 6), white);
      glint.position.set(ex + radius * 0.22, y + radius * 0.28, z + radius * 0.82);
      headGroup.add(glint);
    });
  }

  function buildRoboCat(group) {
    const chassis = getMat('#7c3aed', 0.36, 0.35);
    const trim = getMat('#4c1d95', 0.42, 0.28);
    const silver = getMat('#cbd5e1', 0.25, 0.65);
    const gold = getMat('#facc15', 0.28, 0.65);
    const earInner = getMat('#f472b6', 0.55, 0.05);
    const visor = getMat('#84cc16', 0.2, 0.2, '#84cc16', 0.45);
    const dark = getMat('#0f172a', 0.3, 0.2);

    const rig = new THREE.Group();
    group.add(rig);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.46, 6, 12), chassis);
    body.rotation.x = Math.PI * 0.5;
    body.position.set(0, 0.52, 0);
    rig.add(body);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.36), trim);
    saddle.position.set(0, 0.72, -0.04);
    rig.add(saddle);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 8, 16), gold);
    collar.rotation.x = Math.PI * 0.35;
    collar.position.set(0, 0.64, 0.22);
    rig.add(collar);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), gold);
    bell.position.set(0, 0.52, 0.4);
    rig.add(bell);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.92, 0.28);
    rig.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), chassis);
    head.scale.set(1.06, 0.95, 0.96);
    headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), silver);
    muzzle.scale.set(1.18, 0.78, 0.9);
    muzzle.position.set(0, -0.07, 0.22);
    headPivot.add(muzzle);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.06, 6), earInner);
    nose.rotation.x = Math.PI;
    nose.position.set(0, -0.03, 0.34);
    headPivot.add(nose);

    [-0.17, 0.17].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.25, 6), chassis);
      ear.position.set(ex, 0.27, 0.02);
      ear.rotation.z = ex > 0 ? -0.22 : 0.22;
      const inEar = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 6), earInner);
      inEar.position.set(ex, 0.25, 0.06);
      inEar.rotation.z = ex > 0 ? -0.22 : 0.22;
      headPivot.add(ear, inEar);
    });

    // Sleek robotic cat slanted visor eyes
    [-0.11, 0.11].forEach((vx) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.07), visor);
      eye.position.set(vx, 0.06, 0.24);
      eye.rotation.z = vx > 0 ? 0.22 : -0.22;
      headPivot.add(eye);
      [-1, 1].forEach((s, wi) => {
        const whisk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 5), silver);
        whisk.rotation.z = Math.PI * 0.5 + s * 0.15 * (wi === 0 ? 1 : -1);
        whisk.position.set(vx * 1.9, -0.06 + wi * 0.04, 0.24);
        headPivot.add(whisk);
      });
    });

    const legs = [];
    const legGeo = new THREE.CapsuleGeometry(0.075, 0.24, 4, 8);
    [
      [-0.15, 0.34, 0.19],
      [0.15, 0.34, 0.19],
      [-0.15, 0.34, -0.19],
      [0.15, 0.34, -0.19],
    ].forEach(([lx, ly, lz]) => {
      const p = new THREE.Group();
      p.position.set(lx, ly, lz);
      const m = new THREE.Mesh(legGeo, silver);
      m.position.y = -0.14;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), dark);
      paw.scale.set(1.0, 0.7, 1.2);
      paw.position.set(0, -0.29, 0.03);
      p.add(m, paw);
      rig.add(p);
      legs.push(p);
    });

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.58, -0.34);
    const tailShaft = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.42, 4, 8), silver);
    tailShaft.rotation.x = -0.75;
    tailShaft.position.set(0, 0.16, -0.16);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), visor);
    tailTip.position.set(0, 0.34, -0.33);
    tailPivot.add(tailShaft, tailTip);
    rig.add(tailPivot);

    return (time, walkPhase, dir) => {
      const stride = Math.sin(walkPhase);
      rig.position.y = Math.abs(stride) * 0.07;
      legs[0].rotation.x = stride * 0.65;
      legs[3].rotation.x = stride * 0.65;
      legs[1].rotation.x = -stride * 0.65;
      legs[2].rotation.x = -stride * 0.65;
      headPivot.rotation.z = Math.sin(walkPhase * 0.5) * 0.06;
      tailPivot.rotation.z = Math.sin(time * 9) * 0.38;
      group.rotation.y = dir > 0 ? Math.PI * 0.5 - 0.34 : -Math.PI * 0.5 + 0.34;
    };
  }

  function buildRoboDog(group) {
    const steel = getMat('#cbd5e1', 0.28, 0.62);
    const darkSteel = getMat('#475569', 0.35, 0.55);
    const azure = getMat('#0284c7', 0.34, 0.25);
    const optic = getMat('#38bdf8', 0.18, 0.15, '#38bdf8', 0.45);
    const yellow = getMat('#fde047', 0.3, 0.45);

    const rig = new THREE.Group();
    group.add(rig);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.48, 6, 12), steel);
    body.rotation.x = Math.PI * 0.5;
    body.position.set(0, 0.52, 0);
    rig.add(body);

    const jetpack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.34), azure);
    jetpack.position.set(0, 0.74, -0.02);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), yellow);
    badge.position.set(0, 0.6, 0.36);
    badge.rotation.x = Math.PI * 0.5;
    rig.add(jetpack, badge);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.9, 0.26);
    rig.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), steel);
    headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), darkSteel);
    muzzle.scale.set(1.1, 0.8, 1.0);
    muzzle.position.set(0, -0.06, 0.22);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), azure);
    nose.position.set(0, -0.02, 0.36);
    headPivot.add(muzzle, nose);

    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.16), darkSteel);
    visorBand.position.set(0, 0.07, 0.22);
    headPivot.add(visorBand);
    [-0.11, 0.11].forEach((ox) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), optic);
      eye.position.set(ox, 0.07, 0.29);
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 4, 8), azure);
      ear.position.set(ox * 2.2, 0.04, -0.02);
      ear.rotation.z = ox > 0 ? -0.25 : 0.25;
      headPivot.add(eye, ear);
    });

    const legs = [];
    const legGeo = new THREE.CapsuleGeometry(0.08, 0.24, 4, 8);
    [
      [-0.16, 0.34, 0.2],
      [0.16, 0.34, 0.2],
      [-0.16, 0.34, -0.2],
      [0.16, 0.34, -0.2],
    ].forEach(([lx, ly, lz]) => {
      const p = new THREE.Group();
      p.position.set(lx, ly, lz);
      const m = new THREE.Mesh(legGeo, darkSteel);
      m.position.y = -0.14;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), steel);
      paw.position.set(0, -0.28, 0.03);
      p.add(m, paw);
      rig.add(p);
      legs.push(p);
    });

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.28, 6), optic);
    tail.rotation.x = -0.6;
    tail.position.set(0, 0.72, -0.36);
    rig.add(tail);

    return (time, walkPhase, dir) => {
      const s = Math.sin(walkPhase);
      rig.position.y = Math.abs(s) * 0.08;
      legs[0].rotation.x = s * 0.65;
      legs[3].rotation.x = s * 0.65;
      legs[1].rotation.x = -s * 0.65;
      legs[2].rotation.x = -s * 0.65;
      tail.rotation.z = Math.sin(time * 14) * 0.35;
      group.rotation.y = dir > 0 ? Math.PI * 0.5 - 0.34 : -Math.PI * 0.5 + 0.34;
    };
  }

  function buildCrab(group, isPirate) {
    const shellMat = getMat(isPirate ? '#dc2626' : '#ef4444', 0.32, 0.14);
    const bellyMat = getMat('#fed7aa', 0.6, 0.04);
    const clawTipMat = getMat('#fb7185', 0.35, 0.12);
    const hatMat = getMat('#1e293b', 0.62, 0.08);
    const goldMat = getMat('#facc15', 0.28, 0.65);

    const rig = new THREE.Group();
    group.add(rig);

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), shellMat);
    shell.scale.set(1.22, 0.68, 1.0);
    shell.position.set(0, 0.36, 0);
    rig.add(shell);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), bellyMat);
    belly.scale.set(1.05, 0.45, 0.92);
    belly.position.set(0, 0.24, 0.04);
    rig.add(belly);

    // Eyestalks & big expressive eyes
    [-0.16, 0.16].forEach((ex) => {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.22, 8), shellMat);
      stalk.position.set(ex, 0.58, 0.2);
      rig.add(stalk);
    });
    addGlossyEyes(rig, 0.16, 0.72, 0.24, 0.095);

    if (isPirate) {
      const tricorn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 3), hatMat);
      tricorn.position.set(0, 0.66, -0.02);
      tricorn.rotation.y = Math.PI;
      const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 6, 12), goldMat);
      brimTrim.rotation.x = Math.PI * 0.5;
      brimTrim.position.set(0, 0.62, -0.02);
      rig.add(tricorn, brimTrim);
    }

    // 6 Scuttling Legs
    const sideLegs = [];
    for (let side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.36, 0.26, -0.14 + i * 0.14);
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 6), shellMat);
        seg.rotation.z = side * 0.55;
        seg.position.set(side * 0.12, -0.12, 0);
        legPivot.add(seg);
        rig.add(legPivot);
        sideLegs.push({ legPivot, side, phase: i * 1.3 + (side > 0 ? 0 : Math.PI) });
      }
    }

    // Twin Snapper Claws
    const claws = [];
    [-1, 1].forEach((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.42, 0.42, 0.24);
      const upper = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), clawTipMat);
      upper.scale.set(0.9, 0.7, 1.35);
      upper.position.set(side * 0.05, 0.1, 0.14);
      const lower = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), shellMat);
      lower.scale.set(0.8, 0.55, 1.25);
      lower.position.set(side * 0.05, 0.02, 0.14);
      arm.add(upper, lower);
      rig.add(arm);
      claws.push({ arm, upper, lower, side });
    });

    return (time, walkPhase, dir) => {
      rig.position.y = Math.abs(Math.sin(walkPhase * 1.4)) * 0.06;
      sideLegs.forEach((l) => {
        l.legPivot.rotation.x = Math.sin(walkPhase * 2 + l.phase) * 0.42;
      });
      claws.forEach((c) => {
        const snap = 0.04 + Math.abs(Math.sin(time * 7 + c.side)) * 0.08;
        c.upper.position.y = 0.08 + snap;
        c.arm.rotation.x = Math.sin(time * 5 + c.side) * 0.18;
      });
      group.rotation.y = dir > 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
    };
  }

  function buildDino(group, isRaptor) {
    const scaleMat = getMat(isRaptor ? '#059669' : '#22c55e', 0.56, 0.04);
    const bellyMat = getMat('#fef08a', 0.65, 0.02);
    const ridgeMat = getMat(isRaptor ? '#f97316' : '#fb923c', 0.48, 0.08);
    const whiteMat = getMat('#ffffff', 0.25, 0.02);

    const rig = new THREE.Group();
    group.add(rig);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.44, 6, 12), scaleMat);
    torso.rotation.x = Math.PI * 0.32;
    torso.position.set(0, 0.56, 0);
    rig.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), bellyMat);
    belly.scale.set(0.9, 1.15, 0.72);
    belly.position.set(0, 0.5, 0.12);
    rig.add(belly);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 10), scaleMat);
    tail.rotation.x = -Math.PI * 0.44;
    tail.position.set(0, 0.42, -0.45);
    rig.add(tail);

    // Dorsal ridge plates
    [0.82, 0.68, 0.54].forEach((py, idx) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 6), ridgeMat);
      sp.position.set(0, py, -0.08 - idx * 0.14);
      sp.rotation.x = -0.35;
      rig.add(sp);
    });

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.96, 0.24);
    rig.add(headPivot);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), scaleMat);
    headPivot.add(skull);

    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.2, 6, 10), scaleMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, -0.04, 0.24);
    headPivot.add(snout);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), ridgeMat);
    crest.rotation.x = -0.5;
    crest.position.set(0, 0.25, -0.02);
    headPivot.add(crest);

    // Cute dino grin teeth
    [-0.07, 0, 0.07].forEach((tx) => {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.05, 5), whiteMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(tx, -0.14, 0.34);
      headPivot.add(tooth);
    });
    addGlossyEyes(headPivot, 0.14, 0.08, 0.2, 0.085, '#facc15');

    // Tiny waving dino arms
    [-0.22, 0.22].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 6), scaleMat);
      arm.rotation.x = 0.85;
      arm.position.set(ax, 0.66, 0.26);
      rig.add(arm);
    });

    const legs = [];
    const legGeo = new THREE.CapsuleGeometry(0.095, 0.22, 4, 8);
    [-0.17, 0.17].forEach((lx) => {
      const p = new THREE.Group();
      p.position.set(lx, 0.34, 0.02);
      const leg = new THREE.Mesh(legGeo, scaleMat);
      leg.position.y = -0.12;
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), ridgeMat);
      foot.scale.set(1.0, 0.6, 1.35);
      foot.position.set(0, -0.26, 0.05);
      p.add(leg, foot);
      rig.add(p);
      legs.push(p);
    });

    return (time, walkPhase, dir) => {
      const s = Math.sin(walkPhase);
      rig.position.y = Math.abs(s) * 0.1;
      legs[0].rotation.x = s * 0.72;
      legs[1].rotation.x = -s * 0.72;
      headPivot.rotation.x = Math.sin(walkPhase * 2) * 0.07;
      tail.rotation.z = Math.sin(time * 8) * 0.16;
      group.rotation.y = dir > 0 ? Math.PI * 0.5 - 0.34 : -Math.PI * 0.5 + 0.34;
    };
  }

  function buildBirdOrFlyer(group, kind) {
    const isParrot = kind === 'parrot';
    const isPtero = kind === 'pterodactyl';
    const isPigeon = kind === 'pigeon';

    const bodyMat = getMat(
      isParrot ? '#ef4444' : isPtero ? '#f97316' : isPigeon ? '#64748b' : '#f8fafc',
      0.46,
      0.06
    );
    const wingMat = getMat(
      isParrot ? '#16a34a' : isPtero ? '#ea580c' : isPigeon ? '#475569' : '#cbd5e1',
      0.5,
      0.06
    );
    const chestMat = getMat(
      isParrot ? '#facc15' : isPtero ? '#fed7aa' : isPigeon ? '#7c3aed' : '#ffffff',
      0.48,
      0.06
    );
    const beakMat = getMat(isPtero ? '#fbbf24' : '#f59e0b', 0.34, 0.15);

    const rig = new THREE.Group();
    group.add(rig);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.36, 6, 12), bodyMat);
    torso.rotation.x = Math.PI * 0.45;
    torso.position.set(0, 0.48, 0);
    rig.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), chestMat);
    chest.position.set(0, 0.5, 0.14);
    rig.add(chest);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bodyMat);
    head.position.set(0, 0.72, 0.24);
    rig.add(head);

    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(isPtero ? 0.09 : 0.075, isPtero ? 0.42 : 0.26, 8),
      beakMat
    );
    beak.rotation.x = Math.PI * 0.52;
    beak.position.set(0, 0.68, isPtero ? 0.54 : 0.44);
    rig.add(beak);

    if (isPtero) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 8), wingMat);
      horn.rotation.x = -Math.PI * 0.35;
      horn.position.set(0, 0.86, 0.08);
      rig.add(horn);
    } else if (isParrot) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), chestMat);
      feather.position.set(0, 0.94, 0.2);
      rig.add(feather);
    }

    addGlossyEyes(rig, 0.11, 0.75, 0.36, 0.065);

    // Flapping Tail
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.34), wingMat);
    tail.position.set(0, 0.44, -0.34);
    tail.rotation.x = 0.24;
    rig.add(tail);

    // Twin Wide Articulated Wings
    const wings = [];
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.16, 0.58, 0.02);
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(isPtero ? 0.66 : 0.54, 0.055, isPtero ? 0.28 : 0.26),
        wingMat
      );
      wing.position.set(side * (isPtero ? 0.33 : 0.26), 0, -0.02);
      wing.rotation.y = side * -0.18;
      pivot.add(wing);
      rig.add(pivot);
      wings.push({ pivot, side });
    });

    return (time, _walkPhase, dir) => {
      rig.position.y = Math.sin(time * 6) * 0.12;
      const flap = Math.sin(time * 14) * 0.68;
      wings.forEach((w) => {
        w.pivot.rotation.z = w.side * flap;
      });
      group.rotation.y = dir > 0 ? Math.PI * 0.5 - 0.32 : -Math.PI * 0.5 + 0.32;
    };
  }

  function buildRollingProp(group, isCannonball) {
    const rig = new THREE.Group();
    group.add(rig);

    if (isCannonball) {
      const iron = getMat('#1e293b', 0.36, 0.72);
      const brass = getMat('#f59e0b', 0.28, 0.78);
      const fuseMat = getMat('#d97706', 0.85, 0.02);
      const sparkMat = getMat('#fef08a', 0.15, 0.1, '#f97316', 0.9);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), iron);
      orb.position.y = 0.4;
      rig.add(orb);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 18), brass);
      band.position.y = 0.4;
      rig.add(band);

      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.22, 6), fuseMat);
      fuse.position.set(0.18, 0.76, 0);
      fuse.rotation.z = -0.45;
      rig.add(fuse);

      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), sparkMat);
      spark.position.set(0.26, 0.86, 0);
      rig.add(spark);

      return (time, walkPhase, dir) => {
        orb.rotation.z = -dir * time * 5.2;
        band.rotation.z = orb.rotation.z;
        spark.scale.setScalar(0.85 + Math.sin(time * 28) * 0.3);
        spark.rotation.y = time * 12;
        group.rotation.y = -0.2;
      };
    }

    // Heavy Construction Tire with tread blocks & lug-nut chrome hubcap
    const rubber = getMat('#1e293b', 0.82, 0.06);
    const chrome = getMat('#cbd5e1', 0.22, 0.78);
    const hubAccent = getMat('#eab308', 0.35, 0.45);

    const wheel = new THREE.Group();
    wheel.position.y = 0.44;
    rig.add(wheel);

    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.14, 12, 20), rubber);
    wheel.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 14), chrome);
    rim.rotation.x = Math.PI * 0.5;
    wheel.add(rim);
    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.17, 10), hubAccent);
    centerCap.rotation.x = Math.PI * 0.5;
    wheel.add(centerCap);

    for (let i = 0; i < 8; i += 1) {
      const ang = (Math.PI * 2 * i) / 8;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.26), rubber);
      tread.position.set(Math.cos(ang) * 0.45, Math.sin(ang) * 0.45, 0);
      tread.rotation.z = ang + Math.PI * 0.5;
      wheel.add(tread);
    }

    return (time, _walkPhase, dir) => {
      wheel.rotation.z = -dir * time * 6.5;
      group.rotation.y = -0.22;
    };
  }

  function createEnemyVisual(kind) {
    const group = new THREE.Group();
    let animator;

    if (kind === 'robocat') {
      animator = buildRoboCat(group);
    } else if (kind === 'robodog') {
      animator = buildRoboDog(group);
    } else if (kind === 'crab' || kind === 'pirate-crab') {
      animator = buildCrab(group, kind === 'pirate-crab');
    } else if (kind === 'baby-dino' || kind === 'raptor') {
      animator = buildDino(group, kind === 'raptor');
    } else if (kind === 'seagull' || kind === 'pigeon' || kind === 'parrot' || kind === 'pterodactyl') {
      animator = buildBirdOrFlyer(group, kind);
    } else if (kind === 'tire' || kind === 'cannonball') {
      animator = buildRollingProp(group, kind === 'cannonball');
    } else {
      animator = buildCrab(group, false);
    }

    return {
      group,
      animate(time, walkPhase, dir, flying) {
        if (animator) animator(time, walkPhase, dir, flying);
      },
    };
  }

  root.PawEnemyModels = {
    createEnemyVisual,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

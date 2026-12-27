/* Cozy pastel cutaway 3D dollhouse architecture with procedural CanvasTextures and room hitboxes. */

function makeWoodFloorTexture(THREE, tintA = '#ecd1b5', tintB = '#e2c19f') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = tintA;
  ctx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let y = 0; y < 256; y += plankH) {
    ctx.fillStyle = (y / plankH) % 2 === 0 ? tintA : tintB;
    ctx.fillRect(0, y, 256, plankH);
    ctx.strokeStyle = 'rgba(138, 98, 66, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = ((y / plankH) % 2) * 64 + 64;
    ctx.beginPath();
    ctx.moveTo(offset, y);
    ctx.lineTo(offset, y + plankH);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return tex;
}

function makeStripeWallpaperTexture(THREE, bg, stripe) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripe;
  for (let x = 0; x < 128; x += 24) {
    ctx.fillRect(x, 0, 10, 128);
  }
  // Tiny subtle cream polka dots along alternating stripes
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let y = 16; y < 128; y += 32) {
    for (let x = 16; x < 128; x += 24) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function makeRugTexture(THREE, base, ring, heartColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();
  // Cute center heart motif
  ctx.fillStyle = heartColor;
  ctx.beginPath();
  ctx.moveTo(128, 166);
  ctx.bezierCurveTo(78, 134, 82, 88, 108, 88);
  ctx.bezierCurveTo(120, 88, 126, 98, 128, 106);
  ctx.bezierCurveTo(130, 98, 136, 88, 148, 88);
  ctx.bezierCurveTo(174, 88, 178, 134, 128, 166);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addMatteBox(parent, THREE, w, h, d, color, x, y, z, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.82,
    metalness: opts.metalness ?? 0.04,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  if (opts.name) mesh.name = opts.name;
  parent.add(mesh);
  return mesh;
}

function buildArchedWindow(THREE, w = 1.15, h = 1.25, glassColor = '#cfeaff') {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: glassColor,
    roughness: 0.25,
    metalness: 0.05,
    emissive: glassColor,
    emissiveIntensity: 0.2,
  });
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), glassMat);
  g.add(pane);
  // Frame bars
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + 0.06, 0.08), frameMat);
  g.add(barV);
  const barH = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.06, 0.08), frameMat);
  g.add(barH);
  // Outer trim
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.09, 0.14), frameMat);
  sill.position.y = -h / 2 - 0.03;
  g.add(sill);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.08, 0.12), frameMat);
  top.position.y = h / 2 + 0.02;
  g.add(top);
  return g;
}

function buildChair(THREE, color = '#ffc8dd', cushionColor = '#fff7fa') {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#fff5f8', roughness: 0.78 });
  const seatMat = new THREE.MeshStandardMaterial({ color, roughness: 0.84 });
  const cushMat = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.88 });
  // Seat
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.08, 16), seatMat);
  seat.position.y = 0.42;
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);
  const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.045, 14), cushMat);
  cush.position.y = 0.47;
  g.add(cush);
  // 4 Legs
  const legGeo = new THREE.CylinderGeometry(0.032, 0.026, 0.42, 8);
  [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, wood);
    leg.position.set(lx, 0.21, lz);
    leg.castShadow = true;
    g.add(leg);
  });
  // Scalloped rounded backrest
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), seatMat);
  back.scale.set(1.05, 0.95, 0.24);
  back.position.set(0, 0.72, -0.22);
  back.castShadow = true;
  g.add(back);
  return g;
}

export function buildDollhouse(scene, THREE) {
  const root = new THREE.Group();
  root.name = 'dollhouse_root';
  scene.add(root);

  const textures = [];
  const trackTex = (t) => {
    textures.push(t);
    return t;
  };

  // --- Garden lawn base & soft stone path ---
  const lawn = new THREE.Mesh(
    new THREE.CylinderGeometry(13.5, 14.2, 0.5, 36),
    new THREE.MeshStandardMaterial({ color: '#cbe9bd', roughness: 0.92, metalness: 0.0 })
  );
  lawn.position.set(0, -0.26, 0);
  lawn.receiveShadow = true;
  root.add(lawn);

  const foundation = addMatteBox(root, THREE, 11.4, 0.28, 4.4, '#f7e4ed', 0, 0.02, 0.0, {
    name: 'house_foundation',
    castShadow: false,
  });
  foundation.receiveShadow = true;

  // Cute garden hedges & pastel flowers outside sides
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#8fd097', roughness: 0.88 });
  const flowerColors = ['#ff85b3', '#ffe066', '#d8b4fe', '#ffffff'];
  [-6.8, -6.2, 6.2, 6.8].forEach((hx, i) => {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(i % 2 === 0 ? 0.78 : 0.62, 12, 10), hedgeMat);
    bush.scale.set(1.15, 0.82, 1.0);
    bush.position.set(hx, 0.42, i % 2 === 0 ? 0.9 : -0.4);
    bush.castShadow = true;
    root.add(bush);
    for (let f = 0; f < 3; f++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 8),
        new THREE.MeshStandardMaterial({ color: flowerColors[(i + f) % flowerColors.length], roughness: 0.75 })
      );
      fl.position.set(hx + (f - 1) * 0.28, 0.74 + (f % 2) * 0.14, (i % 2 === 0 ? 1.32 : 0.05));
      root.add(fl);
    }
  });

  // Stepping stones leading out front
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#f3e5ec', roughness: 0.88 });
  [-1.0, 0.0, 1.0].forEach((sz, idx) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.36 - idx * 0.04, 0.38 - idx * 0.04, 0.06, 12), stoneMat);
    st.position.set(idx % 2 === 0 ? -0.3 : 0.35, 0.02, 2.55 + sz * 0.95);
    st.receiveShadow = true;
    root.add(st);
  });

  // --- Shared Dollhouse Structural Shell (Open front cutaway) ---
  const trimColor = '#fff7fa';
  const floorWood1 = trackTex(makeWoodFloorTexture(THREE, '#f2d8bd', '#e7c6a4'));
  const floorWood2 = trackTex(makeWoodFloorTexture(THREE, '#edd2be', '#e0bfaa'));
  const floorMat1 = new THREE.MeshStandardMaterial({ map: floorWood1, roughness: 0.84, metalness: 0.02 });
  const floorMat2 = new THREE.MeshStandardMaterial({ map: floorWood2, roughness: 0.84, metalness: 0.02 });

  // Ground floor slab (y top = 0.16)
  const f0 = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 3.8), floorMat1);
  f0.position.set(0, 0.07, 0.0);
  f0.receiveShadow = true;
  root.add(f0);

  // Second floor slab (y top = 2.66)
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 3.8), floorMat2);
  f1.position.set(0, 2.57, 0.0);
  f1.castShadow = true;
  f1.receiveShadow = true;
  root.add(f1);

  // Attic floor slab (y top = 5.26)
  const f2 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.16, 3.5), floorMat1);
  f2.position.set(0, 5.18, 0.0);
  f2.castShadow = true;
  f2.receiveShadow = true;
  root.add(f2);

  // Outer side walls & center divider wall
  addMatteBox(root, THREE, 0.24, 5.2, 3.8, trimColor, -5.4, 2.66, 0);
  addMatteBox(root, THREE, 0.24, 5.2, 3.8, trimColor, 5.4, 2.66, 0);
  addMatteBox(root, THREE, 0.18, 5.05, 3.5, '#fff0f6', 0.25, 2.62, -0.05);

  // Front decorative pastel molding edges
  addMatteBox(root, THREE, 11.1, 0.16, 0.24, '#f8bbd0', 0, 2.58, 1.92);
  addMatteBox(root, THREE, 11.1, 0.2, 0.26, '#f48fb1', 0, 5.18, 1.92);
  addMatteBox(root, THREE, 0.24, 5.25, 0.22, '#f8bbd0', -5.44, 2.66, 1.92);
  addMatteBox(root, THREE, 0.24, 5.25, 0.22, '#f8bbd0', 5.44, 2.66, 1.92);

  // --- Back Wallpapers per room ---
  const wallSpecs = [
    { x: -2.6, y: 1.35, w: 5.5, h: 2.35, bg: '#fff4e6', stripe: '#ffe5cc' }, // Dining (lower left)
    { x: 2.85, y: 1.35, w: 5.0, h: 2.35, bg: '#eefaf0', stripe: '#d7f2dc' }, // Kitchen (lower right)
    { x: -2.6, y: 3.92, w: 5.5, h: 2.35, bg: '#ffeaf2', stripe: '#ffd7e8' }, // Bedroom (upper left)
    { x: 2.85, y: 3.92, w: 5.0, h: 2.35, bg: '#ebf5ff', stripe: '#d7ebff' }, // Classroom (upper right)
    { x: 0.0, y: 6.26, w: 6.4, h: 2.0, bg: '#f6edff', stripe: '#e7d6fa' },   // Attic TV Room
  ];
  wallSpecs.forEach((ws) => {
    const tex = trackTex(makeStripeWallpaperTexture(THREE, ws.bg, ws.stripe));
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(ws.w, ws.h),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })
    );
    wall.position.set(ws.x, ws.y, -1.84);
    wall.receiveShadow = true;
    root.add(wall);
  });

  // --- Scalloped Pastel Roof & Golden Finial Crown ---
  const roofMat = new THREE.MeshStandardMaterial({ color: '#f06e9c', roughness: 0.72, metalness: 0.05 });
  const roofTrimMat = new THREE.MeshStandardMaterial({ color: '#fff3f8', roughness: 0.78 });
  // Left & Right side wing pitched roofs flanking the attic TV room
  [-4.35, 4.35].forEach((rx, idx) => {
    const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.24, 4.25), roofMat);
    wingRoof.position.set(rx, 5.55, 0.05);
    wingRoof.rotation.z = idx === 0 ? 0.34 : -0.34;
    wingRoof.castShadow = true;
    root.add(wingRoof);
  });
  // Attic pitched gable roof slopes
  [-1.9, 1.9].forEach((rx, idx) => {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.24, 4.15), roofMat);
    slope.position.set(rx, 7.62, 0.05);
    slope.rotation.z = idx === 0 ? 0.56 : -0.56;
    slope.castShadow = true;
    root.add(slope);
  });
  // Attic side walls tucked cleanly beneath pitched roof slopes
  addMatteBox(root, THREE, 0.22, 1.38, 3.5, trimColor, -3.22, 5.95, 0);
  addMatteBox(root, THREE, 0.22, 1.38, 3.5, trimColor, 3.22, 5.95, 0);
  // Roof ridge bar & golden crown crest
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.25, 12), roofTrimMat);
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, 8.68, 0.05);
  root.add(ridge);
  const crownBase = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 0.55, 6),
    new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.32, metalness: 0.48 })
  );
  crownBase.position.set(0, 9.05, 1.65);
  root.add(crownBase);

  // =====================================================
  // ROOM 1: BEDROOM (Dress-Up) — Upper Left (floor y=2.66)
  // =====================================================
  const bedroomGroup = new THREE.Group();
  bedroomGroup.name = 'room_bedroom';
  bedroomGroup.position.set(-2.6, 2.66, 0);
  root.add(bedroomGroup);

  const bedWin = buildArchedWindow(THREE, 1.1, 1.15, '#d7efff');
  bedWin.position.set(-1.35, 1.38, -1.78);
  bedroomGroup.add(bedWin);

  // Heart vanity rug where princess stands
  const bedRugTex = trackTex(makeRugTexture(THREE, '#ffc4dd', '#fff5fa', '#ff6f9c'));
  const bedRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 28),
    new THREE.MeshStandardMaterial({ map: bedRugTex, transparent: true, roughness: 0.95 })
  );
  bedRug.rotation.x = -Math.PI / 2;
  bedRug.position.set(0.05, 0.015, 0.45);
  bedRug.receiveShadow = true;
  bedroomGroup.add(bedRug);

  // Canopy princess bed tucked left
  addMatteBox(bedroomGroup, THREE, 1.45, 0.42, 1.75, '#f8b2ce', -1.85, 0.25, -0.55);
  addMatteBox(bedroomGroup, THREE, 1.35, 0.22, 1.62, '#fff8fb', -1.85, 0.52, -0.55);
  addMatteBox(bedroomGroup, THREE, 1.36, 0.16, 0.85, '#ff99c2', -1.85, 0.64, -0.15);
  addMatteBox(bedroomGroup, THREE, 0.85, 0.16, 0.42, '#e6d1ff', -1.85, 0.68, -1.05);
  addMatteBox(bedroomGroup, THREE, 1.48, 1.05, 0.12, '#f48fb1', -1.85, 0.68, -1.42);
  // Pastel canopy posts + drape
  [[-2.5, -1.35], [-1.2, -1.35], [-2.5, 0.25], [-1.2, 0.25]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.05, 1.85, 8),
      new THREE.MeshStandardMaterial({ color: '#fff5f8', roughness: 0.72 })
    );
    post.position.set(px, 0.95, pz);
    bedroomGroup.add(post);
  });
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.18, 0.48, 4),
    new THREE.MeshStandardMaterial({ color: '#ffcae0', roughness: 0.82 })
  );
  canopy.rotation.y = Math.PI / 4;
  canopy.position.set(-1.85, 2.02, -0.55);
  bedroomGroup.add(canopy);

  // Vanity mirror & stool on right side
  addMatteBox(bedroomGroup, THREE, 0.95, 0.72, 0.45, '#fff5f9', 1.75, 0.36, -1.35);
  const mirrorFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.05, 10, 22),
    new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.34, metalness: 0.45 })
  );
  mirrorFrame.position.set(1.75, 1.15, -1.48);
  bedroomGroup.add(mirrorFrame);
  const mirrorGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.35, 20),
    new THREE.MeshStandardMaterial({ color: '#e2f4ff', roughness: 0.12, metalness: 0.55 })
  );
  mirrorGlass.position.set(1.75, 1.15, -1.47);
  bedroomGroup.add(mirrorGlass);

  // =====================================================
  // ROOM 2: DINING ROOM (Tea Party) — Lower Left (floor y=0.16)
  // =====================================================
  const diningGroup = new THREE.Group();
  diningGroup.name = 'room_dining';
  diningGroup.position.set(-2.6, 0.16, 0);
  root.add(diningGroup);

  const dinWin = buildArchedWindow(THREE, 1.25, 1.15, '#fff1c9');
  dinWin.position.set(0.0, 1.38, -1.78);
  diningGroup.add(dinWin);

  // Soft cream/mint rug under table
  const dinRugTex = trackTex(makeRugTexture(THREE, '#ffe3cb', '#fff8f2', '#f79ab8'));
  const dinRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 32),
    new THREE.MeshStandardMaterial({ map: dinRugTex, transparent: true, roughness: 0.95 })
  );
  dinRug.rotation.x = -Math.PI / 2;
  dinRug.position.set(0.0, 0.015, 0.2);
  dinRug.receiveShadow = true;
  diningGroup.add(dinRug);

  // Round pastel tea-party table (low & cozy so small cute guests shine clearly behind it)
  const tableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.86, 0.1, 28),
    new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.72 })
  );
  tableTop.position.set(0, 0.68, 0.34);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  diningGroup.add(tableTop);

  // Scalloped tablecloth drape
  const cloth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.99, 0.18, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.85, side: THREE.DoubleSide })
  );
  cloth.position.set(0, 0.61, 0.34);
  diningGroup.add(cloth);

  const tablePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.25, 0.64, 14),
    new THREE.MeshStandardMaterial({ color: '#fff0f6', roughness: 0.78 })
  );
  tablePedestal.position.set(0, 0.32, 0.34);
  tablePedestal.castShadow = true;
  diningGroup.add(tablePedestal);

  // Teapot centerpiece on the table
  const teapot = new THREE.Group();
  teapot.name = 'teapot_center';
  teapot.position.set(0, 0.73, 0.32);
  const potBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 12),
    new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.38, metalness: 0.08 })
  );
  potBody.scale.set(1.05, 0.86, 1.05);
  potBody.position.y = 0.12;
  potBody.castShadow = true;
  teapot.add(potBody);
  const potLid = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.32, metalness: 0.45 })
  );
  potLid.position.y = 0.26;
  teapot.add(potLid);
  const spout = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.038, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.4 })
  );
  spout.position.set(0.16, 0.15, 0);
  spout.rotation.z = -0.85;
  teapot.add(spout);
  diningGroup.add(teapot);

  // 4 cozy chairs fanned wide around the tea table so EVERY guest is clearly visible
  const chairColors = ['#ffb8d5', '#d8c2ff', '#a8e4f9', '#ffe0a3'];
  const chairLocalOffsets = [
    { x: -1.48, z: -0.05, rotY: Math.PI * 0.36 },
    { x: -0.66, z: -0.92, rotY: Math.PI * 0.1 },
    { x: 0.66, z: -0.92, rotY: -Math.PI * 0.1 },
    { x: 1.48, z: -0.05, rotY: -Math.PI * 0.36 },
  ];
  const teaSeats = chairLocalOffsets.map((off, idx) => {
    const chair = buildChair(THREE, chairColors[idx], '#fff9fc');
    chair.name = `tea_chair_${idx}`;
    chair.position.set(off.x, 0, off.z);
    chair.rotation.y = off.rotY;
    diningGroup.add(chair);
    return {
      index: idx,
      // Guest sits on chair cushion facing forward toward camera
      worldPos: {
        x: diningGroup.position.x + off.x,
        y: diningGroup.position.y + 0.48,
        z: diningGroup.position.z + off.z + 0.08,
      },
      // Plate spot on the table directly in front of each guest
      platePos: {
        x: diningGroup.position.x + off.x * 0.42,
        y: diningGroup.position.y + 0.74,
        z: diningGroup.position.z + 0.34 + (off.z - 0.34) * 0.42,
      },
      rotY: off.rotY * 0.3,
    };
  });

  // =====================================================
  // ROOM 3: KITCHEN (Meal-Maker & Tasting Mode) — Lower Right
  // =====================================================
  const kitchenGroup = new THREE.Group();
  kitchenGroup.name = 'room_kitchen';
  kitchenGroup.position.set(2.8, 0.16, 0);
  root.add(kitchenGroup);

  // Soft mint cottage rug
  const kitRugTex = trackTex(makeRugTexture(THREE, '#d5f2e0', '#fffaf5', '#ff96b8'));
  const kitRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 28),
    new THREE.MeshStandardMaterial({ map: kitRugTex, transparent: true, roughness: 0.95 })
  );
  kitRug.rotation.x = -Math.PI / 2;
  kitRug.position.set(-0.2, 0.015, 0.45);
  kitRug.receiveShadow = true;
  kitchenGroup.add(kitRug);

  // Back pastel mint cabinet & cream countertop
  addMatteBox(kitchenGroup, THREE, 3.3, 0.82, 0.72, '#bfead0', -0.45, 0.41, -1.35);
  addMatteBox(kitchenGroup, THREE, 3.44, 0.09, 0.8, '#fffaf2', -0.45, 0.85, -1.35);
  // Cute cabinet doors & brass knobs
  [-1.55, -0.75, 0.05].forEach((cx) => {
    addMatteBox(kitchenGroup, THREE, 0.62, 0.56, 0.04, '#a6dfc0', cx, 0.4, -0.98);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.32, metalness: 0.45 })
    );
    knob.position.set(cx + 0.18, 0.46, -0.94);
    kitchenGroup.add(knob);
  });

  // Pastel blush cottage oven with glowing warm window
  addMatteBox(kitchenGroup, THREE, 0.92, 0.78, 0.76, '#ffd6e7', 0.68, 0.41, -1.33);
  const ovenGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.36, 0.05),
    new THREE.MeshStandardMaterial({ color: '#ffe5a8', roughness: 0.25, emissive: '#ffcf70', emissiveIntensity: 0.35 })
  );
  ovenGlass.position.set(0.68, 0.38, -0.94);
  kitchenGroup.add(ovenGlass);
  const ovenHandle = addMatteBox(kitchenGroup, THREE, 0.64, 0.05, 0.06, '#fff8fb', 0.68, 0.63, -0.91);
  ovenHandle.castShadow = false;

  // Mini cream fridge on far right with pastel handles
  addMatteBox(kitchenGroup, THREE, 0.86, 1.78, 0.78, '#fff4ea', 1.72, 0.89, -1.25);
  addMatteBox(kitchenGroup, THREE, 0.82, 0.04, 0.05, '#f2c9d8', 1.72, 1.24, -0.85);
  addMatteBox(kitchenGroup, THREE, 0.05, 0.28, 0.06, '#ff9ec4', 1.44, 1.48, -0.82);
  addMatteBox(kitchenGroup, THREE, 0.05, 0.38, 0.06, '#ff9ec4', 1.44, 0.96, -0.82);

  // Cute two-tier cupcake stand on left counter
  const standBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.22, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: '#fff4f8', roughness: 0.45 })
  );
  standBase.position.set(-1.55, 0.92, -1.25);
  kitchenGroup.add(standBase);
  const standPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.04, 0.34, 10),
    new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.35, metalness: 0.35 })
  );
  standPost.position.set(-1.55, 1.1, -1.25);
  kitchenGroup.add(standPost);
  const standTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.16, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: '#ffd6e7', roughness: 0.42 })
  );
  standTop.position.set(-1.55, 1.27, -1.25);
  kitchenGroup.add(standTop);

  // Arched cottage window
  const kWin = buildArchedWindow(THREE, 1.18, 0.94, '#e1f8e8');
  kWin.position.set(-0.35, 1.5, -1.78);
  kitchenGroup.add(kWin);

  // Front cozy tasting island counter (where mixing bowl & baked treat sit)
  addMatteBox(kitchenGroup, THREE, 1.82, 0.64, 0.72, '#ffe8f2', -0.22, 0.32, 0.68);
  addMatteBox(kitchenGroup, THREE, 1.98, 0.08, 0.84, '#fffaf5', -0.22, 0.66, 0.68);

  // =====================================================
  // ROOM 4: CLASSROOM (Scissor PiP Mini-Puzzles) — Upper Right
  // =====================================================
  const classroomGroup = new THREE.Group();
  classroomGroup.name = 'room_classroom';
  classroomGroup.position.set(2.8, 2.66, 0);
  root.add(classroomGroup);

  // Soft sky-blue playroom rug
  const clsRugTex = trackTex(makeRugTexture(THREE, '#d6eeff', '#ffffff', '#ffd966'));
  const clsRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 28),
    new THREE.MeshStandardMaterial({ map: clsRugTex, transparent: true, roughness: 0.95 })
  );
  clsRug.rotation.x = -Math.PI / 2;
  clsRug.position.set(0.0, 0.015, 0.35);
  clsRug.receiveShadow = true;
  classroomGroup.add(clsRug);

  // Pastel chalkboard easel with warm wood frame & chalk tray
  addMatteBox(classroomGroup, THREE, 2.1, 1.18, 0.1, '#e7c196', -0.68, 1.38, -1.68);
  addMatteBox(classroomGroup, THREE, 1.9, 0.96, 0.05, '#6eaa8b', -0.68, 1.38, -1.62);
  addMatteBox(classroomGroup, THREE, 1.85, 0.07, 0.18, '#e7c196', -0.68, 0.79, -1.58);
  // Subtle pastel chalk strokes on board
  addMatteBox(classroomGroup, THREE, 0.62, 0.05, 0.02, '#ffe066', -1.1, 1.56, -1.58, { castShadow: false });
  addMatteBox(classroomGroup, THREE, 0.85, 0.05, 0.02, '#ffb8d5', -0.95, 1.38, -1.58, { castShadow: false });
  addMatteBox(classroomGroup, THREE, 0.55, 0.05, 0.02, '#9ce6ff', -1.1, 1.2, -1.58, { castShadow: false });

  // Cozy wooden play desk on right-back
  addMatteBox(classroomGroup, THREE, 1.18, 0.08, 0.62, '#fff0cc', -0.92, 0.58, -0.52);
  addMatteBox(classroomGroup, THREE, 0.08, 0.56, 0.52, '#90c7f0', -1.42, 0.28, -0.52);
  addMatteBox(classroomGroup, THREE, 0.08, 0.56, 0.52, '#90c7f0', -0.42, 0.28, -0.52);

  // Cute stacked pastel ABC blocks on floor beside desk
  const blockSpecs = [
    { x: -1.7, y: 0.16, z: 0.22, c: '#ff9ec4' },
    { x: -1.32, y: 0.16, z: 0.26, c: '#8fd5ff' },
    { x: -1.51, y: 0.44, z: 0.24, c: '#ffe074' },
  ];
  blockSpecs.forEach((b) => {
    addMatteBox(classroomGroup, THREE, 0.28, 0.28, 0.28, b.c, b.x, b.y, b.z);
  });

  // Mini classroom window
  const cWin = buildArchedWindow(THREE, 1.0, 0.96, '#d9efff');
  cWin.position.set(1.22, 1.48, -1.78);
  classroomGroup.add(cWin);

  // =====================================================
  // ROOM 5: LIVING ROOM TV THEATER — Attic (floor y=5.26)
  // =====================================================
  const livingGroup = new THREE.Group();
  livingGroup.name = 'room_living';
  livingGroup.position.set(0.0, 5.26, 0);
  root.add(livingGroup);

  // Plush lavender heart rug centered on the floor
  const livRugTex = trackTex(makeRugTexture(THREE, '#e2ccff', '#fffaff', '#ff9ec4'));
  const livRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 32),
    new THREE.MeshStandardMaterial({ map: livRugTex, transparent: true, roughness: 0.95 })
  );
  livRug.rotation.x = -Math.PI / 2;
  livRug.position.set(0, 0.015, 0.28);
  livRug.receiveShadow = true;
  livingGroup.add(livRug);

  // Rounded pastel TV console centered on back wall
  addMatteBox(livingGroup, THREE, 2.52, 0.42, 0.54, '#fff2fa', 0, 0.21, -1.48);
  addMatteBox(livingGroup, THREE, 2.62, 0.07, 0.6, '#f8c8dc', 0, 0.44, -1.48);
  [-0.78, 0.0, 0.78].forEach((dx) => {
    addMatteBox(livingGroup, THREE, 0.68, 0.28, 0.04, '#e7d6fa', dx, 0.21, -1.2);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ffd966', roughness: 0.3, metalness: 0.45 })
    );
    knob.position.set(dx, 0.23, -1.16);
    livingGroup.add(knob);
  });

  // Rounded pastel TV bezel frame + glowing 16:9 WebGLRenderTarget screen
  const tvBezel = new THREE.Group();
  tvBezel.name = 'living_tv_unit';
  tvBezel.position.set(0, 1.24, -1.56);
  const frameOuter = addMatteBox(tvBezel, THREE, 2.52, 1.48, 0.14, '#ffb8d5', 0, 0, 0);
  frameOuter.castShadow = true;
  // Soft cream inner trim border
  addMatteBox(tvBezel, THREE, 2.34, 1.34, 0.06, '#fff8fb', 0, 0, 0.06, { castShadow: false });
  // Glowing power star dot on lower bezel
  const tvGem = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#ffcf40', emissiveIntensity: 0.65, roughness: 0.25 })
  );
  tvGem.position.set(0, -0.695, 0.085);
  tvBezel.add(tvGem);

  // Live WebGLRenderTarget TV screen mesh (material replaced with MeshBasicMaterial map in livingRoom.js)
  const tvScreenGeo = new THREE.PlaneGeometry(2.24, 1.26);
  const tvScreenMat = new THREE.MeshBasicMaterial({ color: '#ffeaf4', toneMapped: false });
  const tvScreenMesh = new THREE.Mesh(tvScreenGeo, tvScreenMat);
  tvScreenMesh.name = 'living_tv_screen';
  tvScreenMesh.position.set(0, 0, 0.095);
  tvScreenMesh.userData = { interactKind: 'tv_screen' };
  tvBezel.add(tvScreenMesh);
  livingGroup.add(tvBezel);

  // Pastel fairy lights strung gently above the TV along the attic back wall
  const fairyColors = ['#ffe57f', '#ff9ec4', '#d7b5f7', '#a8f0c6', '#9ce6ff'];
  for (let i = 0; i < 11; i++) {
    const u = (i / 10) * 2 - 1; // -1..1
    const fx = u * 2.55;
    const fy = 2.04 - Math.pow(u, 2) * 0.22;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshStandardMaterial({
        color: fairyColors[i % fairyColors.length],
        emissive: fairyColors[i % fairyColors.length],
        emissiveIntensity: 0.55,
        roughness: 0.35,
      })
    );
    bulb.position.set(fx, fy, -1.68);
    livingGroup.add(bulb);
  }

  // Cozy plush sofa loveseat angled inward on foreground-left (princess watches TV & stays visible!)
  const sofa = new THREE.Group();
  sofa.name = 'living_plush_sofa';
  sofa.position.set(-1.92, 0, 0.22);
  sofa.rotation.y = 0.62;
  addMatteBox(sofa, THREE, 1.38, 0.28, 0.72, '#d7b5f7', 0, 0.14, 0);
  addMatteBox(sofa, THREE, 1.38, 0.56, 0.18, '#c299f0', 0, 0.42, -0.28);
  addMatteBox(sofa, THREE, 0.2, 0.42, 0.68, '#cba5f4', -0.62, 0.3, 0);
  addMatteBox(sofa, THREE, 0.2, 0.42, 0.68, '#cba5f4', 0.62, 0.3, 0);
  // Throw pillow on sofa
  const pillow = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#ff9ec4', roughness: 0.85 })
  );
  pillow.scale.set(1.05, 0.9, 0.52);
  pillow.position.set(0.36, 0.42, -0.14);
  sofa.add(pillow);
  livingGroup.add(sofa);

  // Cozy oversized pastel floor cushions / poufs on right side (buddy sits here clearly!)
  const buddyPouf = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.6, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: '#ffb8d5', roughness: 0.88 })
  );
  buddyPouf.position.set(1.86, 0.12, 0.32);
  buddyPouf.receiveShadow = true;
  buddyPouf.castShadow = true;
  livingGroup.add(buddyPouf);

  const mintCushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.38, 0.14, 20),
    new THREE.MeshStandardMaterial({ color: '#b8efd0', roughness: 0.88 })
  );
  mintCushion.position.set(1.05, 0.07, 0.96);
  mintCushion.receiveShadow = true;
  livingGroup.add(mintCushion);

  const butterCushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.14, 20),
    new THREE.MeshStandardMaterial({ color: '#ffe89e', roughness: 0.88 })
  );
  butterCushion.position.set(-0.92, 0.07, 1.02);
  butterCushion.receiveShadow = true;
  livingGroup.add(butterCushion);

  // --- Invisible Raycast Hitboxes for Clicking Rooms in Overview ---
  const roomHitboxes = [];
  const hitboxSpecs = [
    { roomId: 'bedroom', x: -2.6, y: 3.9, z: 0.4, w: 5.2, h: 2.35 },
    { roomId: 'dining', x: -2.6, y: 1.35, z: 0.4, w: 5.2, h: 2.3 },
    { roomId: 'kitchen', x: 2.8, y: 1.35, z: 0.4, w: 4.8, h: 2.3 },
    { roomId: 'classroom', x: 2.8, y: 3.9, z: 0.4, w: 4.8, h: 2.35 },
    { roomId: 'living', x: 0.0, y: 6.25, z: 0.4, w: 6.1, h: 1.95 },
  ];
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  hitboxSpecs.forEach((hb) => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(hb.w, hb.h), hitMat);
    plane.position.set(hb.x, hb.y, hb.z);
    plane.userData = { roomId: hb.roomId, isRoomHitbox: true };
    root.add(plane);
    roomHitboxes.push(plane);
  });

  // Anchors for actors & interactive stations in rooms
  const anchors = {
    bedroomPrincess: { x: -2.55, y: 2.66, z: 0.45 },
    bedroomBuddy: { x: -1.45, y: 2.66, z: 0.78 },
    teaSeats,
    kitchenPrincess: { x: 1.88, y: 0.16, z: 0.02 },
    kitchenBuddy: { x: 4.18, y: 0.16, z: 0.72 },
    kitchenBowl: { x: 2.24, y: 0.86, z: 0.68 },
    kitchenTreatSpot: { x: 2.96, y: 0.86, z: 0.68 },
    classroomPrincess: { x: 4.02, y: 2.66, z: 0.35 },
    livingPrincess: { x: -1.9, y: 5.54, z: 0.24 },
    livingBuddy: { x: 1.86, y: 5.5, z: 0.32 },
    livingSofaCenter: { x: 0.0, y: 6.15, z: 0.45 },
    tvScreenMesh,
  };

  return {
    root,
    anchors,
    roomHitboxes,
    groups: {
      bedroom: bedroomGroup,
      dining: diningGroup,
      kitchen: kitchenGroup,
      classroom: classroomGroup,
      living: livingGroup,
    },
    dispose() {
      textures.forEach((t) => t.dispose());
      hitMat.dispose();
      tvScreenGeo.dispose();
      tvScreenMat.dispose();
      scene.remove(root);
    },
  };
}

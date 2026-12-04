// High-Detail Pokédex-Fidelity 3D Pokémon & Poké Ball Builder (pure vanilla JS, Three.js global)
(function (root) {
  const THREE = root.THREE;
  if (!THREE || !root.ParkTextures || !root.PokemonFeatures || !root.ParkRules) {
    return;
  }
  const {
    getAppleSkinTexture,
    getBlobShadowTexture,
    getCarapaceTexture,
    getEeveeTailTexture,
    getEggShellPatternTexture,
    getFuecocoBodyTexture,
    getPikachuBodyTexture,
    getPiplupBodyTexture,
    getPokeballTexture,
    getPokemonFaceTexture,
    getRafflesiaPetalTexture,
    getScaleBellyTexture,
    getSerpentBodyTexture,
    getShellPlastronTexture,
    getSnorlaxBodyTexture,
    getSpottedDinoTexture,
    getTigerStripeTexture,
  } = root.ParkTextures;
  const {
    addOrganicLimb,
    build3DEyesGroup,
    build3DMouthGroup,
    createRigContainer,
    createTaperedTube,
    getGlossEyeMat,
  } = root.PokemonFeatures;
  const {
    NATURES,
    BERRY_CONFIG,
    getSpeciesOverworldScale,
    getSpeciesShowcaseScale,
  } = root.ParkRules;

  let geoCache = null;
  const matCache = new Map();
  const darkMatCache = new Map();
  const lightMatCache = new Map();
  const _tmpRgb = { r: 0, g: 0, b: 0 };

  function getDarkMaterial(origMat, eyeRole) {
    if (!origMat || !origMat.color) return origMat;
    const role = eyeRole || '';
    const key = `${origMat.uuid}|${role}`;
    if (darkMatCache.has(key)) return darkMatCache.get(key);
    const cloned = origMat.clone();
    if (role === 'pupil') {
      cloned.color.set('#05050a');
      if (cloned.emissive) {
        cloned.emissive.set('#1e1b4b');
        cloned.emissiveIntensity = 0.08;
      }
      darkMatCache.set(key, cloned);
      return cloned;
    }
    const mult = role === 'iris' ? 0.82 : role === 'sclera' ? 0.78 : 0.7;
    cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
    cloned.color.setRGB(_tmpRgb.r * mult, _tmpRgb.g * mult, _tmpRgb.b * mult, THREE.SRGBColorSpace);
    if (role === 'iris' || role === 'sclera') {
      if (cloned.emissive) {
        if (cloned.emissive.r > 0 || cloned.emissive.g > 0 || cloned.emissive.b > 0) {
          cloned.emissive.getRGB(_tmpRgb, THREE.SRGBColorSpace);
          cloned.emissive.setRGB(_tmpRgb.r * 0.85, _tmpRgb.g * 0.78, _tmpRgb.b * 0.92, THREE.SRGBColorSpace);
        } else {
          cloned.emissive.set(role === 'iris' ? '#581c87' : '#311042');
          cloned.emissiveIntensity = role === 'iris' ? 0.22 : 0.14;
        }
      }
    } else if (
      cloned.emissive &&
      (cloned.emissive.r > 0 || cloned.emissive.g > 0 || cloned.emissive.b > 0)
    ) {
      cloned.emissive.getRGB(_tmpRgb, THREE.SRGBColorSpace);
      cloned.emissive.setRGB(_tmpRgb.r * 0.7, _tmpRgb.g * 0.7, _tmpRgb.b * 0.7, THREE.SRGBColorSpace);
    }
    darkMatCache.set(key, cloned);
    return cloned;
  }

  function getLightMaterial(origMat, eyeRole) {
    if (!origMat || !origMat.color) return origMat;
    const role = eyeRole || '';
    const key = `${origMat.uuid}|${role}`;
    if (lightMatCache.has(key)) return lightMatCache.get(key);
    const cloned = origMat.clone();
    if (role === 'pupil') {
      // Keep pupils crisp obsidian ink so Light Pokémon eyes remain expressive instead of milky/washed
      cloned.color.set('#090d16');
      if (cloned.emissive) {
        cloned.emissive.setRGB(0, 0, 0);
        cloned.emissiveIntensity = 0;
      }
      lightMatCache.set(key, cloned);
      return cloned;
    }
    cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
    if (role === 'sclera' || role === 'iris') {
      cloned.color.setRGB(
        Math.min(1, _tmpRgb.r * 1.08 + 0.06),
        Math.min(1, _tmpRgb.g * 1.07 + 0.05),
        Math.min(1, _tmpRgb.b * 1.04 + 0.02),
        THREE.SRGBColorSpace
      );
      if (cloned.emissive) {
        cloned.emissive.set('#fef3c7');
        cloned.emissiveIntensity = role === 'iris' ? 0.18 : 0.24;
      }
      lightMatCache.set(key, cloned);
      return cloned;
    }
    if (role === 'rim') {
      cloned.color.setRGB(
        Math.min(1, _tmpRgb.r * 1.05 + 0.04),
        Math.min(1, _tmpRgb.g * 1.05 + 0.04),
        Math.min(1, _tmpRgb.b * 1.04 + 0.02),
        THREE.SRGBColorSpace
      );
      if (cloned.emissive) {
        cloned.emissive.set('#fde68a');
        cloned.emissiveIntensity = 0.08;
      }
      lightMatCache.set(key, cloned);
      return cloned;
    }
    cloned.color.setRGB(
      Math.min(1, _tmpRgb.r * 1.15 + 0.14),
      Math.min(1, _tmpRgb.g * 1.15 + 0.13),
      Math.min(1, _tmpRgb.b * 1.12 + 0.08),
      THREE.SRGBColorSpace
    );
    if (cloned.emissive) {
      cloned.emissive.set('#fef3c7');
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity || 0, 0.22);
    }
    lightMatCache.set(key, cloned);
    return cloned;
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function applySoftPokemonRimShader(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 viewDirRim = normalize(vViewPosition);
        float rimFactor = pow(1.0 - clamp(dot(normalize(normal), viewDirRim), 0.0, 1.0), 2.4);
        gl_FragColor.rgb += gl_FragColor.rgb * rimFactor * 0.16 + vec3(0.024, 0.022, 0.016) * rimFactor;
        #include <dithering_fragment>
        `
      );
    };
    mat.customProgramCacheKey = () => 'pokemon_soft_rim_v4';
  }

  // Sculpted continuous head variants preserving +Z equirectangular face UV mapping (u=0.5 front)
  function createSculptedHeadVariant(type) {
    const geo = new THREE.SphereGeometry(1, 64, 48);
    geo.rotateY(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      if (type === 'squirtle') {
        // Round cranium, soft full cheeks, smooth chin contour so smile & nostrils read clearly
        const cheek = smoothstep(0.1, 0.7, z) * smoothstep(-0.6, 0.05, y) * smoothstep(0.35, -0.1, y);
        x *= 1 + cheek * 0.06;
        if (y < -0.25 && z > 0.2) {
          z *= 1.08;
        }
        if (y > 0.35) x *= 0.94;
      } else if (type === 'pikachu') {
        // Plump lower cheeks, slight pointed muzzle bridge, rounded forehead
        const cheek = smoothstep(0.0, 0.7, z) * smoothstep(-0.7, -0.05, y) * smoothstep(0.28, -0.18, y);
        x *= 1.02 + cheek * 0.1;
        const noseBridge = smoothstep(0.45, 0.98, z) * smoothstep(0.2, -0.06, y) * smoothstep(-0.45, -0.06, y);
        z += noseBridge * 0.14;
        y *= 0.94;
      } else if (type === 'dragon') {
        // Continuous extruded dragon/reptile snout (no floating snout capsule!)
        if (y > 0.18) x *= 0.82;
        if (z < -0.15) z *= 1.12;
        const snoutMask = smoothstep(0.18, 0.92, z) * smoothstep(0.22, -0.25, y);
        z += snoutMask * 0.48;
        x *= 1 - snoutMask * 0.24;
        if (y < -0.22 && z > 0.3) y *= 0.88;
        y *= 0.9;
      } else if (type === 'croc') {
        // Broad continuous rounded-box crocodile snout (Fuecoco / Totodile)
        x *= 1.06;
        const snoutMask = smoothstep(0.15, 0.88, z) * smoothstep(0.18, -0.22, y);
        z += snoutMask * 0.44;
        x *= 1 - snoutMask * 0.08;
        if (y < -0.18) y *= 0.86;
        y *= 0.88;
      } else if (type === 'canine') {
        // Continuous fox/jackal/feline muzzle (Eevee, Espeon, Lucario, Arcanine, Absol, Alakazam, Mewtwo, Mew)
        x *= 0.88;
        const snoutMask = smoothstep(0.24, 0.94, z) * smoothstep(0.16, -0.24, y);
        z += snoutMask * 0.36;
        x *= 1 - snoutMask * 0.34;
        if (y < -0.22) {
          x *= 0.82;
          y *= 0.92;
        }
      } else if (type === 'shrew') {
        // Continuous pointed upturned snout (Cyndaquil, Treecko)
        x *= 0.9;
        const snoutMask = smoothstep(0.2, 0.94, z) * smoothstep(0.2, -0.22, y);
        z += snoutMask * 0.5;
        x *= 1 - snoutMask * 0.42;
        y += snoutMask * 0.06;
      } else if (type === 'frog') {
        // Wide flat angular frog/toad skull (Venusaur, Greninja, Mudkip)
        x *= 1.15;
        y *= 0.79;
        const snoutMask = smoothstep(0.18, 0.9, z) * smoothstep(0.16, -0.25, y);
        z += snoutMask * 0.24;
      } else if (type === 'avian') {
        // Aerodynamic narrow bird skull swept back
        x *= 0.82;
        if (z < 0 && y > 0) {
          z *= 1.14;
          y *= 0.94;
        }
        if (z > 0.25) {
          x *= 0.85;
          y *= 0.94;
        }
      } else if (type === 'human') {
        // Slender oval anime/knight face with tapered chin
        x *= 0.82;
        if (z > 0.62) z = 0.62 + (z - 0.62) * 0.68;
        if (y < -0.14) {
          x *= 0.74;
          z *= 0.88;
        }
      } else if (type === 'heroic') {
        // Broad-jawed wrestler cranium (Machamp — smooth continuous jaw!)
        x *= 0.92;
        if (y < 0 && z > 0.1) {
          x *= 1.06;
          z += smoothstep(0.1, 0.85, z) * 0.18;
        }
        if (y > 0.22) {
          x *= 0.84;
        }
      } else if (type === 'flatWide') {
        // Broad horizontal-oval face (Snorlax, Meowth, Mimikyu, Metagross)
        x *= 1.14;
        y *= 0.84;
        const lowerMask = smoothstep(0.18, -0.45, y) * smoothstep(0.0, 0.72, z);
        z += lowerMask * 0.07;
      } else {
        // Smooth round head
        if (y < 0.05 && z > 0) {
          const cheekFactor = Math.max(0, 1 - Math.abs(y + 0.15) * 1.4);
          x *= 1 + cheekFactor * 0.06;
          z *= 1 + cheekFactor * 0.035;
        }
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Soft pear torso rotated so u=0.5 faces +Z front
  function createPearTorsoGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -1.0),
      new THREE.Vector2(0.46, -0.96),
      new THREE.Vector2(0.78, -0.78),
      new THREE.Vector2(0.96, -0.48),
      new THREE.Vector2(1.0, -0.16),
      new THREE.Vector2(0.92, 0.16),
      new THREE.Vector2(0.8, 0.48),
      new THREE.Vector2(0.64, 0.76),
      new THREE.Vector2(0.4, 0.94),
      new THREE.Vector2(0.001, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateY(Math.PI);
    geo.scale(1.0, 1.0, 0.9);
    geo.computeVertexNormals();
    return geo;
  }

  function createAthleticTorsoGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -1.0),
      new THREE.Vector2(0.56, -0.92),
      new THREE.Vector2(0.74, -0.68),
      new THREE.Vector2(0.52, -0.28),
      new THREE.Vector2(0.49, 0.0),
      new THREE.Vector2(0.74, 0.42),
      new THREE.Vector2(0.82, 0.68),
      new THREE.Vector2(0.52, 0.88),
      new THREE.Vector2(0.28, 0.98),
      new THREE.Vector2(0.001, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateY(Math.PI);
    geo.scale(1.0, 1.0, 0.78);
    geo.computeVertexNormals();
    return geo;
  }

  function createHeroicTorsoGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -1.0),
      new THREE.Vector2(0.58, -0.92),
      new THREE.Vector2(0.62, -0.58),
      new THREE.Vector2(0.52, -0.22),
      new THREE.Vector2(0.84, 0.18),
      new THREE.Vector2(1.08, 0.54),
      new THREE.Vector2(0.88, 0.82),
      new THREE.Vector2(0.4, 0.98),
      new THREE.Vector2(0.001, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateY(Math.PI);
    geo.scale(1.04, 1.0, 0.74);
    geo.computeVertexNormals();
    return geo;
  }

  function createDragonTorsoGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -1.0),
      new THREE.Vector2(0.58, -0.92),
      new THREE.Vector2(0.92, -0.62),
      new THREE.Vector2(0.95, -0.24),
      new THREE.Vector2(0.76, 0.18),
      new THREE.Vector2(0.54, 0.58),
      new THREE.Vector2(0.36, 0.88),
      new THREE.Vector2(0.001, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateY(Math.PI);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setZ(i, pos.getZ(i) * 0.86 - y * 0.14);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createAvianTorsoGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -1.0),
      new THREE.Vector2(0.28, -0.84),
      new THREE.Vector2(0.56, -0.48),
      new THREE.Vector2(0.82, 0.05),
      new THREE.Vector2(0.78, 0.45),
      new THREE.Vector2(0.52, 0.78),
      new THREE.Vector2(0.28, 0.96),
      new THREE.Vector2(0.001, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateY(Math.PI);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * 0.84;
      const y = pos.getY(i);
      let z = pos.getZ(i);
      if (z > 0) z += Math.max(0, Math.cos(y * 1.3)) * 0.14;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createQuadrupedTorsoGeometry() {
    const geo = new THREE.SphereGeometry(1, 48, 32);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) * 0.62;
      let y = pos.getY(i) * 0.56;
      let z = pos.getZ(i) * 1.05;
      if (z > 0.18) {
        y *= 1.12;
        x *= 1.08;
      } else if (z > -0.35 && z <= 0.18) {
        y *= 0.88;
        x *= 0.88;
      } else {
        y *= 1.04;
        x *= 1.02;
      }
      if (y > 0.25) y = 0.25 + (y - 0.25) * 0.78;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Smooth continuous wavy melted-blob body for Ditto (preserves +Z face UV)
  function createDittoBlobGeometry() {
    const geo = new THREE.SphereGeometry(1, 64, 48);
    geo.rotateY(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const angle = Math.atan2(z, x);
      const bottomSpread = smoothstep(0.3, -0.95, y);
      const radialWave = 1 + 0.16 * Math.sin(angle * 5 + 0.4) + 0.08 * Math.cos(angle * 3);
      x *= 0.82 + bottomSpread * 0.34 * radialWave;
      z *= 0.68 + bottomSpread * 0.28 * radialWave;

      // Top gentle two-lump silhouette
      if (y > 0.15) {
        const crown = smoothstep(0.15, 0.9, y);
        y += crown * (0.08 * Math.cos(x * 3.2) - 0.05);
      }
      if (y < -0.55) {
        y = -0.55 + (y + 0.55) * 0.22;
      }
      y = (y + 0.55) * 0.68;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Smooth continuous flared dress gown for Gardevoir
  function createGardevoirGownGeometry() {
    const pts = [
      new THREE.Vector2(0.68, 0.0),
      new THREE.Vector2(0.58, 0.14),
      new THREE.Vector2(0.46, 0.36),
      new THREE.Vector2(0.34, 0.62),
      new THREE.Vector2(0.22, 0.88),
      new THREE.Vector2(0.18, 1.0),
      new THREE.Vector2(0.001, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 44);
    geo.rotateY(Math.PI);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const hemFactor = smoothstep(0.45, 0.0, y);
      y += hemFactor * Math.sin(ang * 6) * 0.04;
      pos.setXYZ(i, x, y, z * 0.88);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createCurvedMustacheGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.22, -0.06, 0.04),
      new THREE.Vector3(0.42, -0.22, -0.02),
      new THREE.Vector3(0.54, -0.44, -0.06),
    ]);
    const geo = new THREE.TubeGeometry(curve, 24, 0.068, 14, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.max(0, pos.getX(i));
      const t = Math.min(1, x / 0.54);
      const taper = 1 - t * 0.72;
      pos.setY(i, pos.getY(i) * (0.7 + taper * 0.3));
      pos.setZ(i, pos.getZ(i) * (0.7 + taper * 0.3));
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createRibbonTailGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.56, -0.3),
      new THREE.Vector3(-0.16, 0.34, -0.66),
      new THREE.Vector3(0.18, 0.16, -0.98),
      new THREE.Vector3(-0.08, 0.24, -1.32),
      new THREE.Vector3(0.1, 0.42, -1.56),
    ]);
    const geo = new THREE.TubeGeometry(curve, 48, 0.085, 16, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, pos.getY(i) * 0.42 + 0.2);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createLimbLatheGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -0.5),
      new THREE.Vector2(0.14, -0.48),
      new THREE.Vector2(0.24, -0.42),
      new THREE.Vector2(0.27, -0.28),
      new THREE.Vector2(0.28, -0.14),
      new THREE.Vector2(0.26, 0.02),
      new THREE.Vector2(0.23, 0.18),
      new THREE.Vector2(0.2, 0.32),
      new THREE.Vector2(0.15, 0.43),
      new THREE.Vector2(0.08, 0.48),
      new THREE.Vector2(0.001, 0.5),
    ];
    return new THREE.LatheGeometry(pts, 32);
  }

  function createPlastronCapGeometry() {
    return new THREE.SphereGeometry(
      1,
      56,
      44,
      Math.PI * 0.04,
      Math.PI * 0.92,
      0.12,
      Math.PI - 0.24
    );
  }

  function createAppleBodyGeometry() {
    const geo = new THREE.SphereGeometry(1, 48, 36);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const rXZ = Math.hypot(x, z);
      if (Math.abs(y) > 0.45 && rXZ < 0.55) {
        const dimple = Math.pow(1 - rXZ / 0.55, 2) * 0.34;
        y -= Math.sign(y) * dimple;
      }
      if (y < -0.2) {
        x *= 0.92;
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createSquirtleTailGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.32, -0.34),
      new THREE.Vector3(0, 0.4, -0.68),
      new THREE.Vector3(0, 0.68, -0.84),
      new THREE.Vector3(0, 0.94, -0.63),
      new THREE.Vector3(0, 0.8, -0.44),
      new THREE.Vector3(0, 0.68, -0.54),
    ]);
    const geo = new THREE.TubeGeometry(curve, 48, 0.155, 24, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const y = pos.getY(i);
      if (z > -0.45 && y < 0.5) {
        pos.setX(i, pos.getX(i) * 0.62);
      } else if (y > 0.7) {
        pos.setX(i, pos.getX(i) * 1.42);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createMewTailGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.52, -0.32),
      new THREE.Vector3(-0.18, 0.72, -0.68),
      new THREE.Vector3(0.22, 1.08, -0.82),
      new THREE.Vector3(0.08, 1.38, -0.62),
      new THREE.Vector3(-0.08, 1.46, -0.48),
    ]);
    return new THREE.TubeGeometry(curve, 52, 0.044, 20, false);
  }

  function createMewtwoTubeGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.24, -0.34),
      new THREE.Vector3(0, 1.18, -0.48),
      new THREE.Vector3(0, 1.0, -0.42),
      new THREE.Vector3(0, 0.88, -0.26),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.062, 18, false);
  }

  function createMewtwoTailGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.34, -0.28),
      new THREE.Vector3(0, 0.24, -0.68),
      new THREE.Vector3(0.16, 0.44, -1.04),
      new THREE.Vector3(0.28, 0.88, -1.02),
      new THREE.Vector3(0.18, 1.26, -0.78),
    ]);
    return new THREE.TubeGeometry(curve, 48, 0.1, 22, false);
  }

  function createTaperedSerpentGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.32, 0.08),
      new THREE.Vector3(-0.14, 0.92, -0.14),
      new THREE.Vector3(-0.42, 0.4, -0.1),
      new THREE.Vector3(0.0, 0.22, 0.14),
      new THREE.Vector3(0.46, 0.26, -0.16),
      new THREE.Vector3(0.28, 0.48, -0.62),
      new THREE.Vector3(-0.2, 0.74, -0.84),
    ]);
    const tubularSegs = 72;
    const radialSegs = 28;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const vertex = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const prevRight = new THREE.Vector3(1, 0, 0);

    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      const P = curve.getPointAt(u);
      const T = curve.getTangentAt(u).normalize();

      // Twist-free world-stabilized frame so v=0.5 consistently stays on ventral/front side
      let frontHint = new THREE.Vector3(0, 0, 1);
      if (Math.abs(T.dot(frontHint)) > 0.85) {
        frontHint.set(0, 1, 0);
      }
      const right = new THREE.Vector3().crossVectors(frontHint, T);
      if (right.lengthSq() < 1e-4) {
        right.copy(prevRight);
      } else {
        right.normalize();
        if (right.dot(prevRight) < 0) right.negate();
        prevRight.copy(right);
      }
      const front = new THREE.Vector3().crossVectors(T, right).normalize();
      const rad = 0.24 * (1 - u * 0.64) + Math.sin(u * Math.PI) * 0.028;

      for (let j = 0; j <= radialSegs; j++) {
        const vFrac = j / radialSegs;
        const theta = (vFrac - 0.5) * Math.PI * 2; // theta=0 -> vFrac=0.5 -> +front
        const c = Math.cos(theta);
        const s = Math.sin(theta);

        normal.x = c * front.x + s * right.x;
        normal.y = c * front.y + s * right.y;
        normal.z = c * front.z + s * right.z;
        normal.normalize();
        normals.push(normal.x, normal.y, normal.z);

        vertex.x = P.x + rad * normal.x;
        vertex.y = P.y + rad * normal.y;
        vertex.z = P.z + rad * normal.z;
        positions.push(vertex.x, vertex.y, vertex.z);
        uvs.push(u, vFrac);
      }
    }

    for (let j = 1; j <= tubularSegs; j++) {
      for (let i = 1; i <= radialSegs; i++) {
        const a = (radialSegs + 1) * (j - 1) + (i - 1);
        const b = (radialSegs + 1) * j + (i - 1);
        const c = (radialSegs + 1) * j + i;
        const d = (radialSegs + 1) * (j - 1) + i;
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return geo;
  }

  function createMeowthTailGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.42, -0.32),
      new THREE.Vector3(0, 0.62, -0.64),
      new THREE.Vector3(0, 0.96, -0.68),
      new THREE.Vector3(0, 1.14, -0.48),
      new THREE.Vector3(0, 1.0, -0.36),
    ]);
    return new THREE.TubeGeometry(curve, 40, 0.052, 18, false);
  }

  function createEeveeTailGeometry() {
    const pts = [
      new THREE.Vector2(0.001, -0.5),
      new THREE.Vector2(0.12, -0.42),
      new THREE.Vector2(0.28, -0.2),
      new THREE.Vector2(0.35, 0.06),
      new THREE.Vector2(0.32, 0.28),
      new THREE.Vector2(0.18, 0.44),
      new THREE.Vector2(0.001, 0.56),
    ];
    const geo = new THREE.LatheGeometry(pts, 32);
    geo.rotateY(Math.PI);
    return geo;
  }

  function createCurvedHornGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.04, 0.26, -0.08),
      new THREE.Vector3(0.02, 0.54, -0.22),
      new THREE.Vector3(-0.04, 0.76, -0.36),
    ]);
    const geo = new THREE.TubeGeometry(curve, 28, 0.075, 18, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, y / 0.76));
      const taper = 1 - t * 0.78;
      pos.setX(i, pos.getX(i) * taper);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createLightningTailGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.24, 0.12);
    shape.lineTo(0.14, 0.32);
    shape.lineTo(0.42, 0.48);
    shape.lineTo(0.26, 0.72);
    shape.lineTo(0.62, 0.92);
    shape.lineTo(0.36, 1.08);
    shape.lineTo(0.06, 0.78);
    shape.lineTo(0.18, 0.55);
    shape.lineTo(-0.05, 0.34);
    shape.lineTo(0.06, 0.14);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      curveSegments: 16,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.026,
      bevelSegments: 4,
    });
    geo.center();
    return geo;
  }

  function createDragonWingGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.42, 0.44, 0.96, 0.55);
    shape.quadraticCurveTo(0.75, 0.14, 0.9, -0.2);
    shape.quadraticCurveTo(0.55, -0.05, 0.42, -0.26);
    shape.quadraticCurveTo(0.2, -0.08, 0, -0.15);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 4,
    });
  }

  function createWingArmStrutGeometry() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.02),
      new THREE.Vector3(0.42, 0.38, 0.02),
      new THREE.Vector3(0.96, 0.55, 0.02),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.048, 12, false);
  }

  function createBirdWingGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.45, 0.38, 1.04, 0.24);
    shape.lineTo(0.76, 0.07);
    shape.lineTo(0.94, -0.11);
    shape.lineTo(0.58, -0.15);
    shape.lineTo(0.72, -0.3);
    shape.lineTo(0.38, -0.22);
    shape.quadraticCurveTo(0.18, -0.18, 0, -0.18);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 4,
    });
  }

  function createLugiaWingGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.45, 0.45, 1.05, 0.36);
    shape.lineTo(0.84, 0.14);
    shape.lineTo(1.06, 0.02);
    shape.lineTo(0.82, -0.08);
    shape.lineTo(0.96, -0.24);
    shape.lineTo(0.66, -0.22);
    shape.lineTo(0.72, -0.38);
    shape.quadraticCurveTo(0.3, -0.26, 0, -0.16);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.016,
      bevelSegments: 4,
    });
  }

  function createCrescentWingGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.06);
    shape.quadraticCurveTo(0.45, 0.48, 1.08, 0.44);
    shape.quadraticCurveTo(0.85, 0.02, 0.96, -0.32);
    shape.quadraticCurveTo(0.48, -0.14, 0, -0.22);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.048,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 4,
    });
  }

  function createLeafBladeGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.3, 0.18, 0.72, 0.08);
    shape.quadraticCurveTo(0.92, 0.02, 1.0, 0);
    shape.quadraticCurveTo(0.92, -0.02, 0.72, -0.08);
    shape.quadraticCurveTo(0.3, -0.18, 0, 0);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.03,
      curveSegments: 20,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 3,
    });
  }

  function createScytheBladeGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.38, 0.36, 0.62, 0.72);
    shape.quadraticCurveTo(0.28, 0.42, -0.08, 0.14);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.042,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.013,
      bevelSize: 0.013,
      bevelSegments: 4,
    });
  }

  function createFinBladeGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.08, 0.42, 0.42, 0.56);
    shape.quadraticCurveTo(0.32, 0.18, 0.38, -0.1);
    shape.lineTo(0, -0.06);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.038,
      curveSegments: 20,
      bevelEnabled: true,
      bevelThickness: 0.013,
      bevelSize: 0.013,
      bevelSegments: 4,
    });
  }

  function createMasterMGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(-0.078, -0.056);
    shape.lineTo(-0.078, 0.068);
    shape.lineTo(-0.05, 0.068);
    shape.lineTo(0.0, 0.01);
    shape.lineTo(0.05, 0.068);
    shape.lineTo(0.078, 0.068);
    shape.lineTo(0.078, -0.056);
    shape.lineTo(0.052, -0.056);
    shape.lineTo(0.052, 0.022);
    shape.lineTo(0.0, -0.032);
    shape.lineTo(-0.052, 0.022);
    shape.lineTo(-0.052, -0.056);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    // Gently curve the M onto the 0.464 sphere surface
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const bend = (px * px + py * py) * 1.15;
      pos.setZ(i, pz - bend);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Curved spherical-shell fin for Great Ball (hugs R=0.46..0.473 cleanly with zero protruding corners)
  function createGreatBallFinGeometry() {
    const geo = new THREE.BoxGeometry(1, 1, 1, 8, 16, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5;
      const v = pos.getY(i) + 0.5;
      const w = pos.getZ(i) + 0.5;
      const lat = 0.09 + v * 0.84;
      const halfWidth = 0.07 + v * 0.045;
      const lon = 0.36 + v * 0.36 + (u - 0.5) * 2 * halfWidth;
      const r = 0.457 + w * 0.015;
      const x = r * Math.cos(lat) * Math.sin(lon);
      const y = r * Math.sin(lat);
      const z = r * Math.cos(lat) * Math.cos(lon);
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Curved spherical-shell leg for Ultra Ball H-arch (hugs R=0.46..0.471 cleanly)
  function createUltraArchLegGeometry() {
    const geo = new THREE.BoxGeometry(1, 1, 1, 6, 18, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5;
      const v = pos.getY(i) + 0.5;
      const w = pos.getZ(i) + 0.5;
      const lat = 0.08 + v * 1.04;
      const lon = 0.54 + (u - 0.5) * 0.17;
      const r = 0.457 + w * 0.013;
      const x = r * Math.cos(lat) * Math.sin(lon);
      const y = r * Math.sin(lat);
      const z = r * Math.cos(lat) * Math.cos(lon);
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Curved spherical-shell top crown bar for Ultra Ball H-arch
  function createUltraArchTopGeometry() {
    const geo = new THREE.BoxGeometry(1, 1, 1, 18, 6, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5;
      const v = pos.getY(i) + 0.5;
      const w = pos.getZ(i) + 0.5;
      const lon = -0.625 + u * 1.25;
      const lat = 1.02 + v * 0.19;
      const r = 0.457 + w * 0.013;
      const x = r * Math.cos(lat) * Math.sin(lon);
      const y = r * Math.sin(lat);
      const z = r * Math.cos(lat) * Math.cos(lon);
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createChevronVGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(-0.26, 0.22);
    shape.lineTo(-0.14, 0.22);
    shape.lineTo(0, -0.06);
    shape.lineTo(0.14, 0.22);
    shape.lineTo(0.26, 0.22);
    shape.lineTo(0, -0.24);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
    });
    geo.center();
    return geo;
  }

  function createChestStar4Geometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.22);
    shape.lineTo(0.055, 0.055);
    shape.lineTo(0.2, 0);
    shape.lineTo(0.055, -0.055);
    shape.lineTo(0, -0.22);
    shape.lineTo(-0.055, -0.055);
    shape.lineTo(-0.2, 0);
    shape.lineTo(-0.055, 0.055);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }

  function createDiamondShieldGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.36);
    shape.lineTo(0.24, 0.04);
    shape.lineTo(0, -0.38);
    shape.lineTo(-0.24, 0.04);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 3,
    });
    geo.center();
    return geo;
  }

  function createMetagrossXGeometry() {
    const shape = new THREE.Shape();
    const armL = 0.44;
    const armT = 0.068;
    const c = 0.095;
    shape.moveTo(-armL + armT, armL);
    shape.lineTo(0, c);
    shape.lineTo(armL - armT, armL);
    shape.lineTo(armL, armL - armT);
    shape.lineTo(c, 0);
    shape.lineTo(armL, -armL + armT);
    shape.lineTo(armL - armT, -armL);
    shape.lineTo(0, -c);
    shape.lineTo(-armL + armT, -armL);
    shape.lineTo(-armL, -armL + armT);
    shape.lineTo(-c, 0);
    shape.lineTo(-armL, armL - armT);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 3,
    });
    geo.center();
    // Curve gently back so the steel X hugs Metagross's curved saucer face cleanly
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      pos.setZ(i, pz - (px * px + py * py * 1.4) * 0.55);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function getSharedGeo() {
    if (geoCache) return geoCache;
    geoCache = {
      sphere: new THREE.SphereGeometry(1, 48, 36),
      sphereLow: new THREE.SphereGeometry(1, 28, 20),
      headSphere: createSculptedHeadVariant('round'),
      headSquirtle: createSculptedHeadVariant('squirtle'),
      headPikachu: createSculptedHeadVariant('pikachu'),
      headDragon: createSculptedHeadVariant('dragon'),
      headCroc: createSculptedHeadVariant('croc'),
      headCanine: createSculptedHeadVariant('canine'),
      headShrew: createSculptedHeadVariant('shrew'),
      headFrog: createSculptedHeadVariant('frog'),
      headAvian: createSculptedHeadVariant('avian'),
      headHuman: createSculptedHeadVariant('human'),
      headHeroic: createSculptedHeadVariant('heroic'),
      headFlatWide: createSculptedHeadVariant('flatWide'),
      // Aliases kept clean
      headReptile: createSculptedHeadVariant('dragon'),
      headFeline: createSculptedHeadVariant('canine'),
      hemi: new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hemiBot: new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      box: new THREE.BoxGeometry(1, 1, 1, 2, 2, 2),
      cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 32, 4),
      cone: new THREE.ConeGeometry(0.5, 1, 28, 4),
      torus: new THREE.TorusGeometry(0.5, 0.16, 24, 48),
      torusThin: new THREE.TorusGeometry(0.5, 0.075, 20, 48),
      torusHalf: new THREE.TorusGeometry(0.5, 0.15, 20, 36, Math.PI),
      pokeballSeam: new THREE.TorusGeometry(0.456, 0.011, 16, 64),
      pokeballBtnRing: new THREE.TorusGeometry(0.044, 0.0045, 12, 36),
      greatBallFin: createGreatBallFinGeometry(),
      ultraArchLeg: createUltraArchLegGeometry(),
      ultraArchTop: createUltraArchTopGeometry(),
      ring: new THREE.RingGeometry(0.68, 1.0, 56),
      disc: new THREE.CircleGeometry(1, 64),
      octa: new THREE.OctahedronGeometry(1, 1),
      dodeca: new THREE.DodecahedronGeometry(1, 1),
      capsule: new THREE.CapsuleGeometry(0.5, 0.9, 16, 32),
      pearTorso: createPearTorsoGeometry(),
      torsoAthletic: createAthleticTorsoGeometry(),
      torsoHeroic: createHeroicTorsoGeometry(),
      torsoDragon: createDragonTorsoGeometry(),
      torsoAvian: createAvianTorsoGeometry(),
      torsoQuadruped: createQuadrupedTorsoGeometry(),
      dittoBlob: createDittoBlobGeometry(),
      gardevoirGown: createGardevoirGownGeometry(),
      curvedMustache: createCurvedMustacheGeometry(),
      ribbonTail: createRibbonTailGeometry(),
      limbLathe: createLimbLatheGeometry(),
      plastronCap: createPlastronCapGeometry(),
      appleBody: createAppleBodyGeometry(),
      squirtleTail: createSquirtleTailGeometry(),
      mewTail: createMewTailGeometry(),
      mewtwoTube: createMewtwoTubeGeometry(),
      mewtwoTail: createMewtwoTailGeometry(),
      serpentCoil: createTaperedSerpentGeometry(),
      meowthTail: createMeowthTailGeometry(),
      eeveeTail: createEeveeTailGeometry(),
      curvedHorn: createCurvedHornGeometry(),
      lightningTail: createLightningTailGeometry(),
      dragonWing: createDragonWingGeometry(),
      wingArmStrut: createWingArmStrutGeometry(),
      birdWing: createBirdWingGeometry(),
      lugiaWing: createLugiaWingGeometry(),
      crescentWing: createCrescentWingGeometry(),
      leafBlade: createLeafBladeGeometry(),
      scytheBlade: createScytheBladeGeometry(),
      finBlade: createFinBladeGeometry(),
      masterM: createMasterMGeometry(),
      chevronV: createChevronVGeometry(),
      chestStar4: createChestStar4Geometry(),
      diamondShield: createDiamondShieldGeometry(),
      metagrossX: createMetagrossXGeometry(),
      pikachuTailStem: createTaperedTube([[0, 0.34, -0.3], [0.03, 0.44, -0.44], [0.06, 0.56, -0.54]], [0.068, 0.06, 0.052], 12, 10),
      espeonTailStem: createTaperedTube([[0, 0.6, -0.44], [0, 0.76, -0.68], [0, 0.94, -0.84]], [0.056, 0.044, 0.036], 14, 10),
      espeonForkLeft: createTaperedTube([[0, 0.94, -0.84], [0.09, 1.08, -0.96], [0.16, 1.24, -1.04]], [0.036, 0.026, 0.012], 12, 8),
      espeonForkRight: createTaperedTube([[0, 0.94, -0.84], [-0.09, 1.08, -0.96], [-0.16, 1.24, -1.04]], [0.036, 0.026, 0.012], 12, 8),
      dragonSNeck: createTaperedTube([[0, 0.96, -0.02], [0, 1.18, 0.08], [0, 1.42, 0.12]], [0.22, 0.16, 0.14], 14, 14),
      laprasSNeck: createTaperedTube([[0, 0.58, 0.24], [0, 0.92, 0.36], [0, 1.26, 0.42], [0, 1.44, 0.44]], [0.2, 0.15, 0.135, 0.125], 16, 14),
      greninjaScarfTail: createTaperedTube([[0.06, 1.02, -0.18], [0.18, 0.92, -0.36], [0.26, 0.72, -0.54], [0.24, 0.52, -0.7]], [0.11, 0.14, 0.11, 0.04], 16, 12),
    };
    return geoCache;
  }

  function getStdMat(color, roughness, metalness, emissive, emissiveIntensity, envMapIntensity) {
    const r = roughness === undefined ? 0.56 : roughness;
    const m = metalness === undefined ? 0.02 : metalness;
    const e = emissive === undefined ? 0x000000 : emissive;
    const ei = emissiveIntensity === undefined ? 0 : emissiveIntensity;
    const emi = envMapIntensity === undefined ? 0.36 : envMapIntensity;

    const key = `std3|${color}|${r}|${m}|${e}|${ei}|${emi}`;
    if (matCache.has(key)) return matCache.get(key);

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: r,
      metalness: m,
      emissive: e,
      emissiveIntensity: ei,
      envMapIntensity: emi,
    });
    applySoftPokemonRimShader(mat);
    matCache.set(key, mat);
    return mat;
  }

  function getTexturedMat(map, cacheKey, roughness, envMapIntensity) {
    if (matCache.has(cacheKey)) return matCache.get(cacheKey);
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: 0xffffff,
      roughness: roughness === undefined ? 0.54 : roughness,
      metalness: 0.02,
      envMapIntensity: envMapIntensity === undefined ? 0.36 : envMapIntensity,
    });
    applySoftPokemonRimShader(mat);
    matCache.set(cacheKey, mat);
    return mat;
  }

  function getBasicMat(color, opacity, side) {
    const op = opacity === undefined ? 1 : opacity;
    const sd = side === undefined ? THREE.FrontSide : side;
    const key = `bas|${color}|${op}|${sd}`;
    if (matCache.has(key)) return matCache.get(key);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: op < 1,
      opacity: op,
      side: sd,
    });
    matCache.set(key, mat);
    return mat;
  }

  function makeBlobShadow(radius) {
    const geo = getSharedGeo();
    const key = 'blobShadowMat';
    let mat = matCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: getBlobShadowTexture(),
        transparent: true,
        depthWrite: false,
      });
      matCache.set(key, mat);
    }
    const m = new THREE.Mesh(geo.disc, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.015;
    m.scale.setScalar(radius === undefined ? 0.72 : radius);
    return m;
  }

  function addPart(parent, geo, mat, pos, rot, scl) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    parent.add(m);
    return m;
  }

  function addSculptedArm(parent, side, mat, clawMat, pos, rot, scale, withFingers) {
    const geo = getSharedGeo();
    const scl = scale || [0.58, 0.56, 0.58];
    const fingers = withFingers === undefined ? true : withFingers;
    const arm = new THREE.Group();
    arm.name = side > 0 ? 'armLeft' : 'armRight';
    arm.position.set(pos[0], pos[1], pos[2]);
    arm.rotation.set(rot[0], rot[1], rot[2]);

    addPart(arm, geo.sphereLow, mat, [0, -0.15 * scl[1], 0], [0, 0, 0], [0.22 * scl[0], 0.22 * scl[1], 0.22 * scl[2]]);
    addPart(arm, geo.limbLathe, mat, [0, 0, 0], [0, 0, 0], scl);
    if (fingers) {
      for (const f of [-1, 0, 1]) {
        addPart(
          arm,
          geo.cone,
          clawMat,
          [f * 0.068 * scl[0] * 2, 0.44 * scl[1], 0.04 * f],
          [0.12 * f, 0, -f * 0.28],
          [0.044, 0.11, 0.044]
        );
      }
    }
    arm.userData.side = side;
    parent.add(arm);
    return arm;
  }

  function addSculptedFoot(parent, side, mat, clawMat, pos, scale, withToes) {
    const geo = getSharedGeo();
    const scl = scale || [0.65, 0.52, 0.65];
    const toes = withToes === undefined ? true : withToes;
    const leg = new THREE.Group();
    leg.name = side > 0 ? 'legLeft' : 'legRight';
    leg.position.set(pos[0], pos[1], pos[2]);
    addPart(leg, geo.limbLathe, mat, [0, 0.16, -0.02], [Math.PI, 0, 0], [scl[0] * 0.88, scl[1] * 0.85, scl[2] * 0.88]);
    addPart(leg, geo.sphereLow, mat, [0, 0.03, 0.08], [0, 0, 0], [0.185 * scl[0] * 1.4, 0.1 * scl[1] * 1.4, 0.22 * scl[2] * 1.4]);
    if (toes) {
      for (const t of [-1, 0, 1]) {
        addPart(
          leg,
          geo.cone,
          clawMat,
          [t * 0.075, 0.04, 0.26],
          [Math.PI * 0.46, 0, -t * 0.15],
          [0.04, 0.1, 0.04]
        );
      }
    }
    leg.userData.side = side;
    parent.add(leg);
    return leg;
  }

  function addBentArm(parent, side, upperMat, handMat, clawMat, shoulderPos, elbowPos, handPos, r, withClaws, customName) {
    const arm = new THREE.Group();
    arm.name = customName || (side > 0 ? 'armLeft' : 'armRight');
    arm.userData.side = side;
    arm.position.set(shoulderPos[0], shoulderPos[1], shoulderPos[2]);

    const p0 = [0, 0, 0];
    const p1 = [elbowPos[0] - shoulderPos[0], elbowPos[1] - shoulderPos[1], elbowPos[2] - shoulderPos[2]];
    const p2 = [handPos[0] - shoulderPos[0], handPos[1] - shoulderPos[1], handPos[2] - shoulderPos[2]];

    if (upperMat === handMat) {
      addOrganicLimb(arm, side, upperMat, handMat, clawMat, [p0, p1, p2], [r * 1.08, r * 0.92, r * 0.88], {
        withClaws,
      });
    } else {
      addOrganicLimb(arm, side, upperMat, upperMat, clawMat, [p0, p1], [r * 1.08, r * 0.94], { withClaws: false });
      addOrganicLimb(arm, side, handMat, handMat, clawMat, [p1, p2], [r * 0.92, r * 0.88], { withClaws });
    }
    parent.add(arm);
    return arm;
  }

  function addMuscularLeg(parent, side, thighMat, shinMat, footMat, clawMat, hipPos, kneePos, footPos, r, withClaws) {
    const geo = getSharedGeo();
    const leg = new THREE.Group();
    leg.name = side > 0 ? 'legLeft' : 'legRight';
    leg.userData.side = side;
    leg.position.set(hipPos[0], hipPos[1], hipPos[2]);

    const p0 = [0, 0, 0];
    const p1 = [kneePos[0] - hipPos[0], kneePos[1] - hipPos[1], kneePos[2] - hipPos[2]];
    const p2 = [footPos[0] - hipPos[0], footPos[1] - hipPos[1], footPos[2] - hipPos[2]];

    if (thighMat === shinMat) {
      addOrganicLimb(leg, side, thighMat, null, clawMat, [p0, p1, p2], [r * 1.38, r * 1.06, r * 0.82], {
        withClaws: false,
      });
    } else {
      addOrganicLimb(leg, side, thighMat, null, clawMat, [p0, p1], [r * 1.38, r * 1.08], { withClaws: false });
      addOrganicLimb(leg, side, shinMat, null, clawMat, [p1, p2], [r * 1.02, r * 0.82], { withClaws: false });
    }

    addPart(leg, geo.sphereLow, footMat, [p2[0], p2[1], p2[2] + r * 0.55], [0, 0, 0], [r * 1.18, r * 0.72, r * 1.68]);
    if (withClaws) {
      for (const t of [-1, 0, 1]) {
        addPart(
          leg,
          geo.cone,
          clawMat,
          [p2[0] + t * r * 0.48, p2[1], p2[2] + r * 2.05],
          [Math.PI * 0.48, 0, 0],
          [r * 0.42, r * 1.1, r * 0.42]
        );
      }
    }
    parent.add(leg);
    return leg;
  }

  function addQuadrupedStance(parent, mat, pawMat, clawMat, spreadX, frontZ, backZ, legH, legR, withClaws) {
    const geo = getSharedGeo();
    const coords = [
      [-spreadX, frontZ, -1, 1],
      [spreadX, frontZ, 1, 1],
      [-spreadX * 1.05, backZ, -1, -1],
      [spreadX * 1.05, backZ, 1, -1],
    ];
    for (const [lx, lz, side, isFront] of coords) {
      const leg = new THREE.Group();
      leg.name = (isFront === 1 ? 'legFront' : 'legBack') + (side > 0 ? 'Left' : 'Right');
      leg.position.set(lx, legH * 0.84, lz);
      const pts = [
        [0, 0, isFront === 1 ? -0.02 : 0.02],
        [0, -legH * 0.34, isFront === 1 ? 0.03 : -0.05],
        [0, -legH * 0.76, 0.03],
      ];
      addOrganicLimb(leg, side, mat, null, clawMat, pts, [legR * 1.24, legR * 0.86, legR * 0.74], {
        withClaws: false,
      });
      addPart(leg, geo.sphereLow, pawMat, [0, -legH * 0.78, 0.08], [0, 0, 0], [legR * 1.22, legR * 0.72, legR * 1.48]);
      if (withClaws) {
        for (const t of [-1, 0, 1]) {
          addPart(leg, geo.cone, clawMat, [t * legR * 0.45, -legH * 0.8, 0.08 + legR * 1.38], [Math.PI * 0.48, 0, 0], [0.032, 0.08, 0.032]);
        }
      }
      leg.userData.side = side;
      parent.add(leg);
    }
  }

  function addBirdTalons(parent, talonMat, spreadX, yPos) {
    const geo = getSharedGeo();
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.name = s > 0 ? 'legLeft' : 'legRight';
      leg.position.set(s * spreadX, yPos + 0.34, 0.04);
      addPart(leg, geo.cyl, talonMat, [0, -0.16, 0.02], [0.1, 0, 0], [0.055, 0.34, 0.055]);
      for (const t of [-1, 0, 1]) {
        addPart(
          leg,
          geo.cone,
          talonMat,
          [t * 0.055, -0.31, 0.12],
          [Math.PI * 0.48, t * 0.25, 0],
          [0.038, 0.15, 0.038]
        );
      }
      addPart(leg, geo.cone, talonMat, [0, -0.31, -0.06], [-Math.PI * 0.48, 0, 0], [0.035, 0.11, 0.035]);
      parent.add(leg);
    }
  }

  function buildPokemon3D(species, isShiny, nature, isDark, options) {
    const geo = getSharedGeo();
    const rig = createRigContainer(species.id);
    const group = rig.root;
    group.name = 'proceduralBody';
    const nat = nature || NATURES[0];
    const shiny = Boolean(isShiny);

    const bodyHex = shiny ? species.shinyBody : species.body;
    const accentHex = shiny ? species.shinyAccent : species.accent;
    const bellyHex = shiny ? species.shinyBelly : species.belly;
    const detailHex = shiny ? species.shinyDetail : species.detail;

    // PBR roughness tiers matching canon surface finish (matte skin/fur vs satin armor/scales vs low-metalness metals)
    const isSatinBody = ['scizor', 'metagross', 'lapras', 'gyarados', 'rayquaza', 'applin', 'ceruledge'].includes(species.id);
    const bodyRough = isSatinBody ? 0.38 : 0.72;
    const accentRough = ['scizor', 'tyranitar', 'ceruledge', 'metagross'].includes(species.id) ? 0.36 : 0.64;

    const bodyMat = getStdMat(bodyHex, bodyRough, isSatinBody ? 0.08 : 0.02);
    const accentMat = getStdMat(accentHex, accentRough, 0.04);
    const bellyMat = getStdMat(bellyHex, 0.72, 0.02);
    const detailMat = getStdMat(detailHex, 0.54, 0.04);
    const clawMat = getStdMat('#ffffff', 0.34, 0.05);
    const darkMat = getStdMat('#1e293b', 0.44, 0.04);
    const whiteMat = getStdMat('#ffffff', 0.62, 0.02);
    const goldMat = getStdMat('#facc15', 0.24, 0.24, '#000000', 0, 0.78);
    const silverMat = getStdMat('#cbd5e1', 0.22, 0.24, '#000000', 0, 0.8);
    const flameMat = getStdMat('#fb923c', 0.28, 0, '#ea580c', 0.56);
    const flameCoreMat = getStdMat('#fef08a', 0.2, 0, '#facc15', 0.74);

    const faceTex = getPokemonFaceTexture(species, shiny, nat.name, { onlyBaseMasks: true });
    const headMat = getTexturedMat(faceTex, `head_v9_${species.id}_${shiny ? 's' : 'n'}_${nat.name}`, isSatinBody ? 0.38 : 0.68);

    let headOrigin = [0, 0, 0];
    const toHeadLocal = (worldPos) => [
      worldPos[0] - headOrigin[0],
      worldPos[1] - headOrigin[1],
      worldPos[2] - headOrigin[2],
    ];
    const mountHead = (pos, scl, rot, customGeo, originY) => {
      const hGeo = customGeo || geo.headSphere;
      headOrigin = pos || [0, 0, 0];
      rig.head.position.set(headOrigin[0], headOrigin[1], headOrigin[2]);
      if (rot) rig.head.rotation.set(rot[0], rot[1], rot[2]);
      const skull = addPart(rig.head, hGeo, headMat, [0, 0, 0], [0, 0, 0], scl);
      skull.name = 'headMesh';

      rig.eyes = build3DEyesGroup(species, shiny, nat.name, hGeo, scl, originY);
      rig.mouth = build3DMouthGroup(species, shiny, nat.name, hGeo, scl, originY);
      rig.head.add(rig.eyes, rig.mouth);
      return skull;
    };
    const makeWingGroup = (side) => {
      const wg = new THREE.Group();
      wg.name = side > 0 ? 'wingLeft' : 'wingRight';
      rig.wings.add(wg);
      return wg;
    };

    switch (species.id) {
      case 'squirtle': {
        const caraTex = getCarapaceTexture(accentHex);
        const caraMat = getTexturedMat(caraTex, `cara_${accentHex}`, 0.44);
        addPart(rig.torso, geo.sphere, caraMat, [0, 0.66, -0.16], [-0.08, 0, 0], [0.54, 0.55, 0.35]);
        addPart(rig.torso, geo.torus, detailMat, [0, 0.66, -0.02], [0.05, 0, 0], [0.54, 0.57, 0.44]);

        const plastronTex = getShellPlastronTexture(bellyHex, detailHex);
        const plastronMat = getTexturedMat(plastronTex, `plas_v2_${bellyHex}_${detailHex}`, 0.48);
        addPart(rig.torso, geo.plastronCap, plastronMat, [0, 0.66, 0.04], [0, 0, 0], [0.53, 0.55, 0.43]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.07, 0.07], [0, 0, 0], [0.27, 0.22, 0.27]);

        mountHead([0, 1.38, 0.12], [0.46, 0.45, 0.45], [0, 0, 0], geo.headSquirtle);

        for (const s of [-1, 1]) {
          addSculptedArm(rig.arms, s, bodyMat, bodyMat, [s * 0.52, 0.88, 0.12], [0.22, 0, -s * 0.94], [0.52, 0.56, 0.52], true);
          addSculptedFoot(rig.legs, s, bodyMat, clawMat, [s * 0.27, 0.16, 0.06], [0.62, 0.55, 0.62], true);
        }
        addPart(rig.tail, geo.squirtleTail, bodyMat, [0, 0.14, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.sphereLow, bodyMat, [0, 0.85, -0.58], [0, 0, 0], [0.22, 0.22, 0.22]);
        break;
      }

      case 'pikachu': {
        const pikaTex = getPikachuBodyTexture(bodyHex, detailHex);
        const pikaBodyMat = getTexturedMat(pikaTex, `pika_body_${bodyHex}_${detailHex}`, 0.72);
        const cheekMat = getStdMat(accentHex, 0.36, 0.02);
        addPart(rig.torso, geo.pearTorso, pikaBodyMat, [0, 0.58, 0], [-0.06, 0, 0], [0.46, 0.46, 0.44]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 0.98, 0.04], [0.05, 0, 0], [0.27, 0.16, 0.25]);
        mountHead([0, 1.24, 0.07], [0.44, 0.41, 0.42], [0, 0, 0], geo.headPikachu);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.capsule, bodyMat, toHeadLocal([s * 0.26, 1.7, 0.04]), [0, 0, -s * 0.52], [0.13, 0.36, 0.12]);
          addPart(rig.ears, geo.cone, darkMat, toHeadLocal([s * 0.41, 1.94, 0.04]), [0, 0, -s * 0.52], [0.13, 0.24, 0.12]);
          // Tactile 3D electric cheek pouches hugging the rounded cheek contour
          addPart(rig.head, geo.sphereLow, cheekMat, [s * 0.27, -0.09, 0.34], [0.14, s * 0.58, 0], [0.092, 0.092, 0.025]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.35, 0.84, 0.08], [s * 0.46, 0.72, 0.22], [s * 0.36, 0.64, 0.34], 0.078, false);
          const leg = new THREE.Group();
          leg.name = s > 0 ? 'legLeft' : 'legRight';
          addPart(leg, geo.sphereLow, bodyMat, [s * 0.25, 0.32, 0.0], [0.2, 0, 0], [0.16, 0.18, 0.18]);
          addPart(leg, geo.capsule, bodyMat, [s * 0.25, 0.09, 0.14], [Math.PI * 0.5, 0, 0], [0.13, 0.26, 0.095]);
          rig.legs.add(leg);
        }
        // Smooth organic curved tail base transitioning into lightning bolt
        addPart(rig.tail, geo.pikachuTailStem, detailMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.lightningTail, bodyMat, [0.14, 0.82, -0.64], [-0.25, 0.22, -0.1], [0.88, 0.88, 0.88]);
        break;
      }

      case 'eevee': {
        const eeveeTailTex = getEeveeTailTexture(bodyHex, accentHex);
        const eeveeTailMat = getTexturedMat(eeveeTailTex, `eevee_tail_${bodyHex}_${accentHex}`, 0.76);
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.58, -0.06], [-0.08, 0, 0], [0.62, 0.54, 0.5]);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          addPart(rig.torso, geo.sphereLow, accentMat, [Math.cos(a) * 0.26, 0.86 + Math.abs(Math.cos(a)) * 0.06, 0.18 + Math.sin(a) * 0.23], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3], [0.17, 0.22, 0.16]);
        }
        addPart(rig.torso, geo.sphereLow, accentMat, [0, 0.72, 0.36], [0.3, 0, 0], [0.22, 0.22, 0.18]);
        mountHead([0, 1.22, 0.24], [0.4, 0.38, 0.4], [0, 0, 0], geo.headCanine);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.capsule, bodyMat, toHeadLocal([s * 0.29, 1.65, 0.16]), [0, 0, -s * 0.52], [0.21, 0.44, 0.1]);
          addPart(rig.ears, geo.capsule, detailMat, toHeadLocal([s * 0.28, 1.63, 0.21]), [0, 0, -s * 0.52], [0.13, 0.3, 0.06]);
        }
        addQuadrupedStance(rig.legs, bodyMat, bodyMat, darkMat, 0.21, 0.24, -0.34, 0.48, 0.095, false);
        addPart(rig.tail, geo.eeveeTail, eeveeTailMat, [0, 0.76, -0.62], [-0.48, 0, 0], [1.0, 1.05, 1.0]);
        break;
      }

      case 'espeon': {
        const gemMat = getGlossEyeMat(accentHex, 0.05, accentHex, 0.22);
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.58, -0.08], [-0.06, 0, 0], [0.5, 0.48, 0.56]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 0.94, 0.22], [0.28, 0, 0], [0.2, 0.42, 0.2]);
        mountHead([0, 1.24, 0.3], [0.38, 0.38, 0.39], [0, 0, 0], geo.headCanine);
        // Glossy crimson forehead gem
        addPart(rig.head, geo.sphereLow, gemMat, [0, 0.16, 0.36], [0, 0, 0], [0.056, 0.062, 0.036]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.28, 1.7, 0.22]), [0, 0, -s * 0.42], [0.2, 0.56, 0.12]);
          addPart(rig.ears, geo.cone, detailMat, toHeadLocal([s * 0.27, 1.67, 0.28]), [0, 0, -s * 0.42], [0.12, 0.38, 0.07]);
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.34, 1.15, 0.34]), [0, 0, -s * 1.25], [0.068, 0.2, 0.068]);
        }
        // Smooth tapered Y-forked Espeon tail
        addPart(rig.tail, geo.espeonTailStem, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.espeonForkLeft, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.espeonForkRight, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addQuadrupedStance(rig.legs, bodyMat, bodyMat, bodyMat, 0.18, 0.26, -0.36, 0.52, 0.072, false);
        break;
      }

      case 'mew': {
        addPart(rig.torso, geo.pearTorso, bodyMat, [0, 0.74, 0], [-0.14, 0, 0], [0.28, 0.36, 0.26]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.06, 0.05], [0.1, 0, 0], [0.14, 0.18, 0.14]);
        mountHead([0, 1.32, 0.08], [0.41, 0.36, 0.39], [0, 0, 0], geo.headPikachu);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.26, 1.66, 0.06]), [0, 0, -s * 0.48], [0.15, 0.3, 0.12]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.22, 0.94, 0.08], [s * 0.3, 0.82, 0.2], [s * 0.18, 0.76, 0.3], 0.048, false);
          const leg = new THREE.Group();
          leg.name = s > 0 ? 'legLeft' : 'legRight';
          addPart(leg, geo.sphereLow, bodyMat, [s * 0.19, 0.38, 0.1], [0.34, 0, 0], [0.12, 0.25, 0.18]);
          addPart(leg, geo.sphereLow, accentMat, [s * 0.19, 0.32, 0.25], [0.34, 0, 0], [0.065, 0.1, 0.036]);
          rig.legs.add(leg);
        }
        addPart(rig.tail, geo.mewTail, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.sphereLow, accentMat, [-0.08, 1.46, -0.48], [0, 0, 0], [0.11, 0.15, 0.11]);
        break;
      }

      case 'gengar': {
        // #094 Gengar: round wide-eared shadow ghost mounted cleanly in rig.head + torso
        mountHead([0, 0.84, 0], [0.72, 0.78, 0.68], [0, 0, 0], geo.headFlatWide);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.56, 1.46, 0.02]), [-0.06, 0, -s * 0.66], [0.42, 0.72, 0.32]);
          addPart(rig.horns, geo.cone, detailMat, toHeadLocal([s * 0.28, 1.46, -0.26]), [-0.45, 0, -s * 0.25], [0.15, 0.36, 0.15]);
          addPart(rig.horns, geo.cone, detailMat, toHeadLocal([s * 0.38, 1.08, -0.52]), [-0.85, 0, -s * 0.22], [0.15, 0.34, 0.15]);
          addSculptedArm(rig.arms, s, bodyMat, bodyMat, [s * 0.72, 0.82, 0.14], [0.22, 0, -s * 0.92], [0.54, 0.58, 0.54], true);
          addSculptedFoot(rig.legs, s, bodyMat, bodyMat, [s * 0.36, 0.14, 0.14], [0.68, 0.48, 0.7], true);
        }
        addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([0, 1.54, 0.02]), [0.05, 0, 0], [0.16, 0.36, 0.16]);
        for (let i = 0; i < 4; i++) {
          addPart(rig.torso, geo.cone, detailMat, [0, 1.48 - i * 0.24, -0.22 - i * 0.18], [-0.35 - i * 0.28, 0, 0], [0.17, 0.42, 0.17]);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.34, -0.7], [-1.15, 0, 0], [0.24, 0.46, 0.24]);
        break;
      }

      case 'blastoise': {
        const caraTex = getCarapaceTexture(accentHex);
        const caraMat = getTexturedMat(caraTex, `cara_${accentHex}`, 0.44);
        const plastronTex = getShellPlastronTexture(bellyHex, '#f8fafc');
        const plastronMat = getTexturedMat(plastronTex, `plas_v2_${bellyHex}_w`, 0.48);

        addPart(rig.torso, geo.sphere, caraMat, [0, 0.78, -0.22], [-0.1, 0, 0], [0.68, 0.68, 0.45]);
        addPart(rig.torso, geo.torus, whiteMat, [0, 0.78, -0.02], [0.1, 0, 0], [0.62, 0.62, 0.42]);
        addPart(rig.torso, geo.plastronCap, plastronMat, [0, 0.76, 0.06], [0, 0, 0], [0.64, 0.62, 0.48]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.24, 0.1], [0.12, 0, 0], [0.36, 0.22, 0.34]);
        mountHead([0, 1.46, 0.16], [0.43, 0.4, 0.42], [0, 0, 0], geo.headDragon);
        addPart(rig.mouth, geo.sphereLow, detailMat, toHeadLocal([0, 1.29, 0.36]), [0, 0, 0], [0.36, 0.16, 0.26]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.26, 1.84, 0.12]), [0, 0, -s * 0.3], [0.12, 0.3, 0.12]);
          addPart(rig.torso, geo.sphereLow, whiteMat, [s * 0.4, 1.25, -0.14], [0, 0, 0], [0.18, 0.16, 0.2]);
          addPart(rig.torso, geo.cyl, silverMat, [s * 0.46, 1.42, 0.0], [-0.56, 0, -s * 0.14], [0.22, 0.56, 0.22]);
          addPart(rig.torso, geo.torus, darkMat, [s * 0.5, 1.66, 0.16], [Math.PI * 0.3, 0, -s * 0.14], [0.23, 0.23, 0.13]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.56, 1.04, 0.06], [s * 0.78, 0.86, 0.16], [s * 0.7, 0.68, 0.38], 0.145, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, clawMat, [s * 0.34, 0.42, 0.04], [s * 0.38, 0.24, 0.12], [s * 0.36, 0.08, 0.08], 0.155, true);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.4, -0.76], [-1.1, 0, 0], [0.22, 0.48, 0.22]);
        break;
      }

      case 'applin': {
        const appleTex = getAppleSkinTexture(bodyHex, bellyHex);
        const appleMat = getTexturedMat(appleTex, `apple_${bodyHex}_${bellyHex}`, 0.34);
        addPart(rig.torso, geo.appleBody, appleMat, [0, 0.68, 0], [0, 0, 0], [0.72, 0.68, 0.72]);
        addPart(rig.torso, geo.disc, bellyMat, [0, 1.15, 0], [-Math.PI * 0.5, 0, 0], [0.24, 0.24, 0.24]);
        addPart(rig.torso, geo.cyl, detailMat, [0, 1.38, 0], [0, 0, 0.18], [0.075, 0.34, 0.075]);
        addPart(rig.torso, geo.leafBlade, accentMat, [0.06, 1.46, 0], [0.25, 0, 0.2], [0.58, 0.58, 0.58]);
        const wyrmTex = getPokemonFaceTexture(
          Object.assign({}, species, { body: bellyHex, shinyBody: bellyHex }),
          false,
          nat.name,
          { onlyBaseMasks: true }
        );
        const wyrmMat = getTexturedMat(wyrmTex, `wyrm_v9_${species.id}_${bellyHex}_${nat.name}`, 0.58);
        addPart(rig.torso, geo.cyl, bellyMat, [0, 0.88, 0.4], [0.52, 0, 0], [0.16, 0.28, 0.16]);
        headOrigin = [0, 1.06, 0.56];
        rig.head.position.set(0, 1.06, 0.56);
        const wyrmHead = addPart(rig.head, geo.headDragon, wyrmMat, [0, 0, 0], [0, 0, 0], [0.3, 0.28, 0.3]);
        wyrmHead.name = 'headMesh';
        rig.eyes = new THREE.Group();
        rig.eyes.name = 'eyes';
        rig.mouth = build3DMouthGroup(species, shiny, nat.name, geo.headDragon, [0.3, 0.28, 0.3]);
        rig.head.add(rig.eyes, rig.mouth);
        const eyeBlackMat = getGlossEyeMat('#111827', 0.05);
        const eyeCatchMat = getGlossEyeMat('#ffffff', 0.02, '#ffffff', 0.25);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.cyl, bellyMat, toHeadLocal([s * 0.12, 1.38, 0.54]), [0, 0, -s * 0.18], [0.036, 0.26, 0.036]);
          const stalkEye = new THREE.Group();
          stalkEye.name = s > 0 ? 'eyeLeft' : 'eyeRight';
          stalkEye.position.set(s * 0.15, 1.51 - 1.06, 0.0);
          const stalkPupil = addPart(stalkEye, geo.sphereLow, eyeBlackMat, [0, 0, 0], [0, 0, 0], [0.054, 0.054, 0.054]);
          stalkPupil.userData.eyeRole = 'pupil';
          const catchM = addPart(stalkEye, geo.sphereLow, eyeCatchMat, [-0.016, 0.018, 0.044], [0, 0, 0], [0.016, 0.016, 0.01]);
          catchM.userData.isEyeCatchlight = true;
          rig.eyes.add(stalkEye);
        }
        addPart(rig.tail, geo.cone, bellyMat, [0, 0.44, -0.74], [-1.0, 0, 0], [0.14, 0.38, 0.14]);
        break;
      }

      case 'zapdos': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.72, -0.02], [0.2, 0, 0], [0.46, 0.48, 0.44]);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          addPart(rig.torso, geo.cone, i % 2 === 0 ? bodyMat : accentMat, [Math.cos(a) * 0.34, 1.06, Math.sin(a) * 0.3], [Math.sin(a) * 0.78, 0, -Math.cos(a) * 0.78], [0.15, 0.56, 0.15]);
        }
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.18, 0.06], [0.14, 0, 0], [0.22, 0.24, 0.22]);
        mountHead([0, 1.4, 0.1], [0.37, 0.36, 0.4], [0, 0, 0], geo.headAvian);
        addPart(rig.mouth, geo.cone, detailMat, toHeadLocal([0, 1.3, 0.62]), [Math.PI * 0.52, 0, 0], [0.095, 0.6, 0.095]);
        for (let i = -2; i <= 2; i++) {
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([i * 0.14, 1.8, 0.0]), [-0.22, 0, -i * 0.3], [0.12, 0.62, 0.12]);
        }
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.birdWing, bodyMat, [s * 0.3, 1.08, -0.08], [0.18, s === -1 ? Math.PI - 0.08 : 0.08, 0.22 * s], [1.22, 1.14, 1.14]);
          addPart(wg, geo.birdWing, accentMat, [s * 0.3, 0.96, -0.18], [0.2, s === -1 ? Math.PI - 0.08 : 0.08, 0.08 * s], [1.08, 0.96, 0.96]);
        }
        for (let i = -2; i <= 2; i++) {
          addPart(rig.tail, geo.cone, i % 2 === 0 ? bodyMat : accentMat, [i * 0.14, 0.52, -0.58], [-1.15, i * 0.24, 0], [0.14, 0.64, 0.14]);
        }
        addBirdTalons(rig.legs, detailMat, 0.22, 0.04);
        break;
      }

      case 'fuecoco': {
        const fueTex = getFuecocoBodyTexture(bodyHex, bellyHex);
        const fueMat = getTexturedMat(fueTex, `fue_v2_${bodyHex}_${bellyHex}`, 0.7);
        addPart(rig.torso, geo.torsoDragon, fueMat, [0, 0.6, -0.02], [0, 0, 0], [0.52, 0.48, 0.5]);
        mountHead([0, 1.2, 0.06], [0.44, 0.41, 0.45], [0, 0, 0], geo.headCroc);
        addPart(rig.mouth, geo.capsule, detailMat, toHeadLocal([0, 0.96, 0.4]), [Math.PI * 0.5, 0, 0], [0.34, 0.2, 0.095]);
        for (const s of [-1, 1]) {
          addPart(rig.mouth, geo.sphereLow, darkMat, toHeadLocal([s * 0.07, 1.11, 0.6]), [0, 0, 0], [0.024, 0.022, 0.02]);
          addPart(rig.mouth, geo.cone, clawMat, toHeadLocal([s * 0.13, 0.99, 0.58]), [Math.PI, 0, 0], [0.042, 0.085, 0.042]);
          addPart(rig.horns, geo.cone, accentMat, toHeadLocal([s * 0.09, 1.74, 0.04]), [-0.1, 0, -s * 0.26], [0.09, 0.34, 0.09]);
          addSculptedArm(rig.arms, s, bodyMat, bodyMat, [s * 0.46, 0.76, 0.12], [0.2, 0, -s * 0.65], [0.44, 0.46, 0.44], true);
          addSculptedFoot(rig.legs, s, bodyMat, clawMat, [s * 0.24, 0.14, 0.08], [0.54, 0.44, 0.58], true);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.4, -0.64], [-1.05, 0, 0], [0.24, 0.52, 0.24]);
        break;
      }

      case 'charizard': {
        const bellyTex = getScaleBellyTexture(bellyHex, '#d97706');
        const scaleBellyMat = getTexturedMat(bellyTex, `scalebelly_${bellyHex}`, 0.64);
        addPart(rig.torso, geo.torsoDragon, bodyMat, [0, 0.68, -0.04], [0, 0, 0], [0.52, 0.54, 0.54]);
        addPart(rig.torso, geo.sphere, scaleBellyMat, [0, 0.58, 0.28], [-0.15, 0, 0], [0.38, 0.44, 0.24]);
        addPart(rig.torso, geo.dragonSNeck, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.torso, geo.sphere, scaleBellyMat, [0, 1.16, 0.19], [0.18, 0, 0], [0.135, 0.26, 0.095]);
        mountHead([0, 1.54, 0.14], [0.38, 0.37, 0.42], [0, 0, 0], geo.headDragon);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([s * 0.19, 1.92, -0.04]), [-0.45, 0, -s * 0.22], [0.11, 0.48, 0.11]);
          const wg = makeWingGroup(s);
          addPart(wg, geo.dragonWing, accentMat, [s * 0.24, 1.14, -0.22], [0.14, s === -1 ? Math.PI - 0.32 : 0.32, 0.12], [1.18, 1.18, 1.18]);
          addPart(wg, geo.wingArmStrut, bodyMat, [s * 0.24, 1.14, -0.22], [0.14, s === -1 ? Math.PI - 0.32 : 0.32, 0.12], [1.18, 1.18, 1.18]);
          addPart(wg, geo.cone, clawMat, [s * 1.23, 1.98, -0.43], [-0.1, 0, -s * 0.35], [0.065, 0.16, 0.065]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.34, 1.02, 0.1], [s * 0.54, 0.88, 0.2], [s * 0.46, 0.72, 0.38], 0.085, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, clawMat, [s * 0.32, 0.44, 0.02], [s * 0.36, 0.26, 0.12], [s * 0.32, 0.08, 0.08], 0.135, true);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.52, -0.72], [-0.88, 0, 0], [0.24, 0.84, 0.24]);
        addPart(rig.tail, geo.cone, flameMat, [0, 0.96, -1.08], [0, 0, 0], [0.28, 0.44, 0.28]);
        addPart(rig.tail, geo.sphereLow, flameCoreMat, [0, 0.88, -1.08], [0, 0, 0], [0.12, 0.18, 0.12]);
        break;
      }

      case 'venusaur': {
        const dinoTex = getSpottedDinoTexture(bodyHex, bellyHex);
        const dinoMat = getTexturedMat(dinoTex, `dino_${bodyHex}_${bellyHex}`, 0.68);
        const petalTex = getRafflesiaPetalTexture(accentHex);
        const petalMat = getTexturedMat(petalTex, `rafflesia_${accentHex}`, 0.64);
        const trunkMat = getStdMat('#78350f', 0.78, 0.02);

        addPart(rig.torso, geo.torsoQuadruped, dinoMat, [0, 0.56, -0.06], [-0.08, 0, 0], [1.02, 0.72, 0.74]);
        mountHead([0, 0.98, 0.5], [0.46, 0.4, 0.44], [0, 0, 0], geo.headFrog);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.34, 1.32, 0.46]), [0, 0, -s * 0.4], [0.14, 0.26, 0.14]);
          addPart(rig.ears, geo.cone, accentMat, toHeadLocal([s * 0.33, 1.3, 0.52]), [0, 0, -s * 0.4], [0.075, 0.16, 0.075]);
        }
        addPart(rig.torso, geo.cyl, trunkMat, [0, 1.24, -0.24], [0, 0, 0], [0.32, 0.58, 0.32]);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          addPart(rig.torso, geo.leafBlade, detailMat, [Math.cos(a) * 0.14, 1.34, -0.24 + Math.sin(a) * 0.14], [0.2, -a, 0], [0.96, 0.96, 0.96]);
          addPart(rig.torso, geo.sphereLow, petalMat, [Math.cos(a) * 0.42, 1.54, -0.24 + Math.sin(a) * 0.42], [0, -a, 0.14], [0.38, 0.14, 0.28]);
        }
        addPart(rig.torso, geo.cyl, goldMat, [0, 1.66, -0.24], [0, 0, 0], [0.24, 0.24, 0.24]);
        addPart(rig.torso, geo.sphereLow, goldMat, [0, 1.76, -0.24], [0, 0, 0], [0.17, 0.09, 0.17]);
        addQuadrupedStance(rig.legs, dinoMat, bodyMat, clawMat, 0.48, 0.34, -0.34, 0.42, 0.19, true);
        break;
      }

      case 'snorlax': {
        const snorTex = getSnorlaxBodyTexture(bodyHex, bellyHex);
        const snorMat = getTexturedMat(snorTex, `snor_body_${bodyHex}_${bellyHex}`, 0.74);
        const padMat = getStdMat('#78350f', 0.72, 0.02);
        addPart(rig.torso, geo.torsoDragon, snorMat, [0, 0.86, -0.04], [0, 0, 0], [0.92, 0.8, 0.84]);
        mountHead([0, 1.56, 0.08], [0.47, 0.44, 0.44], [0, 0, 0], geo.headFlatWide);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.29, 1.96, 0.06]), [0, 0, -s * 0.32], [0.15, 0.34, 0.15]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.74, 1.08, 0.08], [s * 0.94, 0.88, 0.18], [s * 0.86, 0.64, 0.28], 0.17, true);
          const leg = addSculptedFoot(rig.legs, s, bellyMat, clawMat, [s * 0.42, 0.18, 0.18], [0.82, 0.56, 0.84], true);
          addPart(leg, geo.sphereLow, padMat, [0, -0.02, 0.18], [0, 0, 0], [0.14, 0.1, 0.05]);
        }
        break;
      }

      case 'lucario': {
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.82, 0], [0, 0, 0], [0.36, 0.36, 0.34]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.84, 0.16], [0, 0, 0], [0.26, 0.32, 0.2]);
        addPart(rig.torso, geo.cone, silverMat, [0, 0.9, 0.36], [Math.PI * 0.45, 0, 0], [0.08, 0.24, 0.08]);
        addPart(rig.torso, geo.cyl, accentMat, [0, 1.18, 0.04], [0.06, 0, 0], [0.16, 0.16, 0.16]);
        mountHead([0, 1.38, 0.06], [0.37, 0.38, 0.4], [0, 0, 0], geo.headCanine);
        addPart(rig.mouth, geo.sphereLow, darkMat, toHeadLocal([0, 1.33, 0.56]), [0, 0, 0], [0.042, 0.036, 0.042]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.2, 1.88, 0.04]), [0, 0, -s * 0.16], [0.11, 0.56, 0.11]);
          addPart(rig.horns, geo.capsule, accentMat, toHeadLocal([s * 0.22, 1.38, -0.32]), [-0.48, 0, -s * 0.22], [0.11, 0.32, 0.11]);
          addPart(rig.horns, geo.capsule, accentMat, toHeadLocal([s * 0.11, 1.3, -0.38]), [-0.62, 0, -s * 0.1], [0.095, 0.28, 0.095]);
          const arm = addBentArm(rig.arms, s, bodyMat, accentMat, accentMat, [s * 0.3, 1.0, 0.04], [s * 0.46, 0.82, 0.12], [s * 0.52, 0.66, 0.26], 0.085, false);
          addPart(arm, geo.cone, silverMat, [s * 0.22, -0.26, 0.25], [0.28, 0, -s * 0.22], [0.055, 0.16, 0.055]);
          addPart(rig.torso, geo.pearTorso, bodyMat, [s * 0.18, 0.48, 0.02], [0, 0, s * 0.08], [0.18, 0.2, 0.18]);
          addMuscularLeg(rig.legs, s, bodyMat, accentMat, accentMat, accentMat, [s * 0.19, 0.46, 0.02], [s * 0.22, 0.28, 0.1], [s * 0.22, 0.08, 0.06], 0.09, false);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.52, -0.48], [-0.92, 0, 0], [0.15, 0.54, 0.15]);
        break;
      }

      case 'greninja': {
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.74, 0], [0.22, 0, 0], [0.36, 0.4, 0.32]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.72, 0.22], [0.15, 0, 0], [0.22, 0.28, 0.14]);
        addPart(rig.torso, geo.torus, accentMat, [0, 1.06, 0.08], [Math.PI * 0.48, 0, 0], [0.38, 0.38, 0.5]);
        addPart(rig.tail, geo.greninjaScarfTail, accentMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        mountHead([0, 1.32, 0.12], [0.41, 0.37, 0.42], [0, 0, 0], geo.headFrog);
        addPart(rig.horns, geo.finBlade, detailMat, toHeadLocal([0, 1.64, 0.08]), [0, Math.PI * 0.5, 0], [0.52, 0.72, 0.52]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.finBlade, bodyMat, toHeadLocal([s * 0.34, 1.44, 0.08]), [0, s === -1 ? Math.PI : 0, -s * 0.25], [0.64, 0.52, 0.64]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.3, 0.96, 0.08], [s * 0.48, 0.8, 0.18], [s * 0.4, 0.66, 0.36], 0.072, true);
          const leg = addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.24, 0.44, 0.0], [s * 0.34, 0.28, 0.22], [s * 0.24, 0.08, 0.06], 0.1, true);
          addPart(leg, geo.octa, whiteMat, [s * 0.1, 0.0, 0.08], [0, 0, 0], [0.14, 0.14, 0.06]);
        }
        break;
      }

      case 'dragonite': {
        const bellyTex = getScaleBellyTexture(bellyHex, '#d97706');
        const scaleBellyMat = getTexturedMat(bellyTex, `scalebelly_${bellyHex}`, 0.64);
        addPart(rig.torso, geo.torsoDragon, bodyMat, [0, 0.68, -0.02], [0, 0, 0], [0.6, 0.56, 0.6]);
        addPart(rig.torso, geo.sphere, scaleBellyMat, [0, 0.6, 0.34], [-0.12, 0, 0], [0.41, 0.47, 0.24]);
        addPart(rig.torso, geo.dragonSNeck, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        mountHead([0, 1.38, 0.08], [0.42, 0.4, 0.42], [0, 0, 0], geo.headSquirtle);
        addPart(rig.horns, geo.cone, detailMat, toHeadLocal([0, 1.82, 0.06]), [0.1, 0, 0], [0.068, 0.22, 0.068]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.curvedHorn, detailMat, toHeadLocal([s * 0.19, 1.72, 0.08]), [0.28, 0, -s * 0.34], [0.18, 0.52, 0.18]);
          const wg = makeWingGroup(s);
          addPart(wg, geo.dragonWing, accentMat, [s * 0.26, 1.06, -0.24], [0.16, s === -1 ? Math.PI + 0.24 : -0.24, s * 0.1], [0.78, 0.78, 0.78]);
          addPart(wg, geo.wingArmStrut, bodyMat, [s * 0.26, 1.06, -0.24], [0.16, s === -1 ? Math.PI + 0.24 : -0.24, s * 0.1], [0.78, 0.78, 0.78]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.44, 0.94, 0.08], [s * 0.62, 0.82, 0.2], [s * 0.52, 0.66, 0.34], 0.1, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, clawMat, [s * 0.31, 0.4, 0.02], [s * 0.34, 0.22, 0.12], [s * 0.3, 0.08, 0.06], 0.135, true);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.46, -0.74], [-0.95, 0, 0], [0.26, 0.78, 0.26]);
        break;
      }

      case 'gyarados': {
        const gyaraTex = getSerpentBodyTexture('gyarados', bodyHex, bellyHex, accentHex, detailHex);
        const gyaraMat = getTexturedMat(gyaraTex, `gyara_v2_${bodyHex}_${bellyHex}`, 0.42);
        addPart(rig.torso, geo.serpentCoil, gyaraMat, [0, 0.18, 0], [0, 0, 0], [1.14, 1.08, 1.14]);
        for (let i = 0; i < 4; i++) {
          addPart(rig.torso, geo.finBlade, whiteMat, [0, 1.24 - i * 0.26, -0.22 - i * 0.12], [-0.4, Math.PI * 0.5, 0], [0.42, 0.46, 0.42]);
        }
        mountHead([0, 1.54, 0.14], [0.44, 0.39, 0.46], [0, 0, 0], geo.headDragon);
        addPart(rig.mouth, geo.capsule, detailMat, toHeadLocal([0, 1.32, 0.4]), [Math.PI * 0.56, 0, 0], [0.2, 0.22, 0.08]);
        addPart(rig.mouth, geo.capsule, bodyMat, toHeadLocal([0, 1.25, 0.42]), [Math.PI * 0.62, 0, 0], [0.24, 0.26, 0.12]);
        for (const s of [-1, 1]) {
          addPart(rig.mouth, geo.cone, clawMat, toHeadLocal([s * 0.15, 1.35, 0.6]), [0, 0, 0], [0.048, 0.13, 0.048]);
          addPart(rig.mouth, geo.cone, clawMat, toHeadLocal([s * 0.13, 1.33, 0.6]), [Math.PI, 0, 0], [0.044, 0.1, 0.044]);
          addPart(rig.horns, geo.finBlade, bodyMat, toHeadLocal([s * 0.28, 1.88, 0.04]), [0, s === -1 ? Math.PI : 0, -s * 0.35], [0.58, 0.66, 0.58]);
          addPart(rig.head, geo.curvedHorn, bellyMat, toHeadLocal([s * 0.36, 1.32, 0.36]), [0.55, s * 0.7, -s * 1.1], [0.16, 0.55, 0.16]);
        }
        addPart(rig.horns, geo.finBlade, bodyMat, toHeadLocal([0, 1.96, 0.06]), [0, Math.PI * 0.5, 0], [0.6, 0.74, 0.6]);
        addPart(rig.tail, geo.finBlade, whiteMat, [-0.22, 0.84, -0.84], [-0.4, 0.2, 0.4], [0.7, 0.7, 0.7]);
        break;
      }

      case 'rayquaza': {
        const rayTex = getSerpentBodyTexture('rayquaza', bodyHex, bellyHex, accentHex, detailHex);
        const rayMat = getTexturedMat(rayTex, `ray_v2_${bodyHex}_${accentHex}_${detailHex}`, 0.38);
        addPart(rig.torso, geo.serpentCoil, rayMat, [0, 0.2, 0], [0, 0, 0], [1.12, 1.12, 1.12]);
        mountHead([0, 1.56, 0.14], [0.4, 0.32, 0.5], [0, 0, 0], geo.headDragon);
        addPart(rig.mouth, geo.capsule, bodyMat, toHeadLocal([0, 1.36, 0.48]), [Math.PI * 0.54, 0, 0], [0.22, 0.28, 0.11]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.finBlade, bodyMat, toHeadLocal([s * 0.24, 1.8, -0.1]), [-0.65, s === -1 ? Math.PI : 0, -s * 0.28], [0.85, 0.58, 0.58]);
          addPart(rig.horns, geo.finBlade, bodyMat, toHeadLocal([s * 0.3, 1.46, -0.06]), [-0.4, s === -1 ? Math.PI : 0, -s * 0.75], [0.68, 0.42, 0.48]);
          addPart(rig.torso, geo.finBlade, bodyMat, [s * 0.3, 1.06, -0.06], [0.1, s === -1 ? Math.PI : 0, -s * 0.6], [0.68, 0.52, 0.52]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.22, 1.1, 0.1], [s * 0.36, 1.0, 0.26], [s * 0.3, 0.9, 0.38], 0.056, true);
        }
        addPart(rig.tail, geo.finBlade, detailMat, [-0.22, 0.82, -0.86], [-0.35, 0.2, 0.3], [0.74, 0.74, 0.74]);
        break;
      }

      case 'gardevoir': {
        addPart(rig.torso, geo.gardevoirGown, whiteMat, [0, 0.0, 0], [0, 0, 0], [0.95, 1.02, 0.95]);
        addPart(rig.torso, geo.gardevoirGown, accentMat, [0, 0.0, 0.04], [0, 0, 0], [0.72, 0.76, 0.72]);
        addPart(rig.torso, geo.torsoAthletic, whiteMat, [0, 0.98, 0], [0, 0, 0], [0.24, 0.26, 0.2]);
        addPart(rig.torso, geo.finBlade, detailMat, [0, 0.96, 0.22], [0.4, Math.PI * 0.5, 0], [0.44, 0.52, 0.44]);
        addPart(rig.torso, geo.finBlade, detailMat, [0, 1.0, -0.22], [-0.4, -Math.PI * 0.5, 0], [0.38, 0.46, 0.38]);
        addPart(rig.torso, geo.cyl, whiteMat, [0, 1.24, 0.02], [0.04, 0, 0], [0.11, 0.2, 0.11]);
        mountHead([0, 1.44, 0.05], [0.31, 0.37, 0.33], [0, 0, 0], geo.headHuman);
        addPart(rig.horns, geo.hemi, accentMat, toHeadLocal([0, 1.48, -0.01]), [-0.26, 0, 0], [0.33, 0.34, 0.35]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.curvedHorn, accentMat, toHeadLocal([s * 0.22, 1.4, 0.08]), [0.28, 0, s * 0.32], [0.28, 0.66, 0.28]);
          addPart(rig.horns, geo.cone, whiteMat, toHeadLocal([s * 0.22, 1.24, 0.14]), [0.15, 0, -s * 0.36], [0.09, 0.22, 0.09]);
          addBentArm(rig.arms, s, accentMat, whiteMat, whiteMat, [s * 0.22, 1.12, 0.02], [s * 0.38, 0.92, 0.08], [s * 0.32, 0.72, 0.26], 0.044, false);
        }
        break;
      }

      case 'mimikyu': {
        addPart(rig.torso, geo.cone, bodyMat, [0, 0.56, 0], [0, 0, 0], [0.76, 0.92, 0.76]);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          addPart(rig.torso, geo.cone, bodyMat, [Math.cos(a) * 0.34, 0.16, Math.sin(a) * 0.34], [Math.sin(a) * 0.26, 0, -Math.cos(a) * 0.26], [0.26, 0.28, 0.26]);
        }
        addPart(rig.torso, geo.sphereLow, darkMat, [0, 0.08, 0], [0, 0, 0], [0.22, 0.07, 0.22]);
        for (const s of [-1, 1]) {
          const peepEye = addPart(rig.torso, geo.sphereLow, getGlossEyeMat('#ffffff', 0.08, '#fef08a', 0.35), [s * 0.07, 0.13, 0.27], [0, 0, 0], [0.026, 0.032, 0.018]);
          peepEye.userData.eyeRole = 'iris';
        }
        mountHead([0.05, 1.2, 0.06], [0.42, 0.44, 0.42], [0, 0, -0.24], geo.headFlatWide);
        addPart(rig.ears, geo.capsule, bodyMat, [-0.22, 0.56, 0], [0, 0, 0.35], [0.18, 0.38, 0.18]);
        addPart(rig.ears, geo.cone, accentMat, [-0.34, 0.82, 0], [0, 0, 0.35], [0.14, 0.22, 0.14]);
        addPart(rig.ears, geo.capsule, bodyMat, [0.34, 0.34, 0], [0, 0, -1.1], [0.18, 0.36, 0.18]);
        addPart(rig.ears, geo.cone, accentMat, [0.54, 0.26, 0], [0, 0, -1.1], [0.14, 0.22, 0.14]);
        addPart(rig.tail, geo.lightningTail, detailMat, [-0.46, 0.58, -0.34], [-0.25, -0.45, 0.45], [0.74, 0.74, 0.74]);
        break;
      }

      case 'arcanine': {
        const tigerTex = getTigerStripeTexture(bodyHex, accentHex);
        const tigerMat = getTexturedMat(tigerTex, `tiger_${bodyHex}_${accentHex}`, 0.72);

        addPart(rig.torso, geo.torsoQuadruped, tigerMat, [0, 0.66, -0.1], [-0.08, 0, 0], [0.74, 0.68, 0.66]);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          addPart(rig.torso, geo.sphereLow, bellyMat, [Math.cos(a) * 0.38, 1.06 + Math.abs(Math.sin(a)) * 0.08, 0.22 + Math.sin(a) * 0.32], [0, 0, 0], [0.22, 0.25, 0.22]);
        }
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.78, 0.38], [0, 0, 0], [0.38, 0.38, 0.26]);
        mountHead([0, 1.34, 0.3], [0.4, 0.39, 0.44], [0, 0, 0], geo.headCanine);
        addPart(rig.horns, geo.sphereLow, bellyMat, toHeadLocal([0, 1.64, 0.34]), [0.2, 0, 0], [0.24, 0.18, 0.2]);
        addPart(rig.mouth, geo.sphereLow, darkMat, toHeadLocal([0, 1.28, 0.82]), [0, 0, 0], [0.05, 0.042, 0.042]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.capsule, bodyMat, toHeadLocal([s * 0.26, 1.72, 0.22]), [0, 0, -s * 0.42], [0.2, 0.32, 0.11]);
          addPart(rig.ears, geo.capsule, bellyMat, toHeadLocal([s * 0.26, 1.7, 0.26]), [0, 0, -s * 0.42], [0.12, 0.22, 0.07]);
        }
        addQuadrupedStance(rig.legs, tigerMat, bodyMat, clawMat, 0.25, 0.24, -0.44, 0.54, 0.12, true);
        for (const s of [-1, 1]) {
          addPart(rig.legs, geo.sphereLow, bellyMat, [s * 0.25, 0.38, 0.16], [0, 0, 0], [0.15, 0.13, 0.17]);
          addPart(rig.legs, geo.sphereLow, bellyMat, [s * 0.26, 0.38, -0.52], [0, 0, 0], [0.15, 0.13, 0.17]);
        }
        addPart(rig.tail, geo.eeveeTail, bellyMat, [0, 0.94, -0.78], [-0.5, 0, 0], [1.05, 1.05, 1.05]);
        break;
      }

      case 'tyranitar': {
        const slatePlateMat = getStdMat('#334155', 0.52, 0.08);
        addPart(rig.torso, geo.torsoDragon, bodyMat, [0, 0.7, -0.04], [0, 0, 0], [0.64, 0.62, 0.62]);
        // Sculpted beveled diamond belly shield
        addPart(rig.torso, geo.diamondShield, accentMat, [0, 0.68, 0.46], [-0.14, 0, 0], [1.14, 1.14, 1.14]);
        addPart(rig.torso, geo.diamondShield, slatePlateMat, [0, 0.68, 0.43], [-0.14, 0, 0], [1.34, 1.32, 1.0]);
        for (const s of [-1, 1]) {
          addPart(rig.torso, geo.sphereLow, detailMat, [s * 0.24, 0.96, 0.38], [0, 0, 0], [0.09, 0.11, 0.06]);
        }
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.2, 0.04], [0.14, 0, 0], [0.34, 0.28, 0.32]);
        mountHead([0, 1.44, 0.12], [0.42, 0.41, 0.45], [0, 0, 0], geo.headDragon);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([s * 0.2, 1.86, 0.02]), [-0.25, 0, -s * 0.25], [0.14, 0.42, 0.14]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.46, 0.98, 0.08], [s * 0.64, 0.84, 0.18], [s * 0.56, 0.7, 0.36], 0.11, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, clawMat, [s * 0.34, 0.44, 0.0], [s * 0.38, 0.24, 0.12], [s * 0.34, 0.08, 0.08], 0.15, true);
        }
        for (let i = 0; i < 4; i++) {
          addPart(rig.torso, geo.cone, detailMat, [0, 1.86 - i * 0.34, -0.06 - i * 0.24], [-0.45, 0, 0], [0.16, 0.4, 0.16]);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.44, -0.78], [-1.02, 0, 0], [0.28, 0.82, 0.28]);
        break;
      }

      case 'metagross': {
        mountHead([0, 0.86, 0.02], [0.88, 0.46, 0.82], [0, 0, 0], geo.headFlatWide);
        // Contoured bevelled steel X-cross sitting proudly flush on the saucer face
        addPart(rig.head, geo.metagrossX, silverMat, [0, 0.01, 0.875], [-0.12, 0, 0], [1.06, 0.74, 0.92]);
        for (const [lx, lz, name] of [
          [-0.68, 0.46, 'legFrontRight'],
          [0.68, 0.46, 'legFrontLeft'],
          [-0.68, -0.46, 'legBackRight'],
          [0.68, -0.46, 'legBackLeft'],
        ]) {
          const sx = Math.sign(lx);
          const leg = new THREE.Group();
          leg.name = name;
          addPart(leg, geo.sphereLow, silverMat, [lx * 0.82, 0.64, lz * 0.82], [0, 0, 0], [0.21, 0.21, 0.21]);
          addPart(leg, geo.cyl, bodyMat, [lx * 1.02, 0.34, lz * 0.98], [0, 0, sx * -0.22], [0.3, 0.6, 0.3]);
          addPart(leg, geo.cyl, silverMat, [lx * 1.12, 0.1, lz * 1.06], [0, 0, 0], [0.33, 0.18, 0.33]);
          for (const c of [-1, 0, 1]) {
            addPart(leg, geo.cone, silverMat, [lx * 1.12 + c * 0.08, 0.04, lz * 1.06 + 0.18], [Math.PI * 0.45, 0, 0], [0.058, 0.14, 0.058]);
          }
          rig.legs.add(leg);
        }
        break;
      }

      case 'salamence': {
        const bellyTex = getScaleBellyTexture(bellyHex, '#64748b');
        const scaleBellyMat = getTexturedMat(bellyTex, `scalebelly_${bellyHex}`, 0.56);
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.62, -0.08], [-0.08, 0, 0], [0.7, 0.6, 0.58]);
        addPart(rig.torso, geo.sphere, scaleBellyMat, [0, 0.44, 0.04], [0, 0, 0], [0.46, 0.26, 0.52]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.0, 0.32], [0.36, 0, 0], [0.25, 0.48, 0.25]);
        mountHead([0, 1.32, 0.42], [0.43, 0.38, 0.47], [0, 0, 0], geo.headDragon);
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.crescentWing, accentMat, [s * 0.32, 0.96, -0.16], [0.28, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.18], [1.28, 1.22, 1.18]);
          for (let h = 0; h < 3; h++) {
            addPart(rig.ears, geo.finBlade, accentMat, toHeadLocal([s * 0.36, 1.4 - h * 0.09, 0.3 - h * 0.06]), [0.1, s === -1 ? Math.PI : 0, -s * (0.2 + h * 0.14)], [0.58, 0.34, 0.42]);
          }
        }
        addQuadrupedStance(rig.legs, bodyMat, bodyMat, clawMat, 0.28, 0.22, -0.36, 0.48, 0.13, true);
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.52, -0.78], [-1.05, 0, 0], [0.24, 0.76, 0.24]);
        break;
      }

      case 'garchomp': {
        addPart(rig.torso, geo.torsoDragon, bodyMat, [0, 0.7, -0.02], [0.06, 0, 0], [0.46, 0.54, 0.46]);
        // Sculpted crimson chest plate + bevelled 4-point star emblem
        addPart(rig.torso, geo.sphere, accentMat, [0, 0.74, 0.22], [-0.08, 0, 0], [0.24, 0.34, 0.24]);
        addPart(rig.torso, geo.chestStar4, bellyMat, [0, 0.84, 0.43], [0, 0, 0], [0.95, 0.95, 0.95]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.2, 0.06], [0.12, 0, 0], [0.24, 0.24, 0.24]);
        mountHead([0, 1.4, 0.14], [0.4, 0.36, 0.46], [0, 0, 0], geo.headDragon);
        addPart(rig.mouth, geo.sphereLow, accentMat, toHeadLocal([0, 1.24, 0.5]), [0, 0, 0], [0.19, 0.1, 0.23]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.cyl, bodyMat, toHeadLocal([s * 0.44, 1.44, 0.08]), [0, 0, s * Math.PI * 0.44], [0.18, 0.52, 0.18]);
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([s * 0.72, 1.49, 0.08]), [0, 0, -s * Math.PI * 0.44], [0.18, 0.26, 0.18]);
          addPart(rig.horns, geo.torus, bellyMat, toHeadLocal([s * 0.56, 1.46, 0.08]), [0, Math.PI * 0.5, 0], [0.18, 0.18, 0.09]);
          const arm = addBentArm(rig.arms, s, bodyMat, bodyMat, clawMat, [s * 0.34, 0.98, 0.08], [s * 0.54, 0.84, 0.16], [s * 0.62, 0.7, 0.32], 0.095, true);
          addPart(arm, geo.finBlade, bodyMat, [s * 0.22, -0.16, 0.0], [0, s === -1 ? Math.PI : 0, -s * 0.6], [0.68, 0.48, 0.5]);
          addPart(arm, geo.cone, clawMat, [s * 0.38, -0.1, 0.1], [0, 0, -s * 0.9], [0.055, 0.18, 0.055]);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, clawMat, [s * 0.26, 0.44, 0.0], [s * 0.3, 0.26, 0.12], [s * 0.26, 0.08, 0.08], 0.12, true);
        }
        addPart(rig.torso, geo.finBlade, bodyMat, [0, 1.08, -0.4], [-0.45, Math.PI * 0.5, 0], [0.68, 0.78, 0.68]);
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.46, -0.66], [-0.95, 0, 0], [0.22, 0.68, 0.22]);
        addPart(rig.tail, geo.finBlade, bodyMat, [0, 0.64, -0.94], [-0.3, Math.PI * 0.5, 0], [0.54, 0.6, 0.54]);
        break;
      }

      case 'togepi': {
        const eggTex = getEggShellPatternTexture(accentHex, bellyHex, detailHex);
        const eggMat = getTexturedMat(eggTex, `eggshell_${accentHex}_${bellyHex}_${detailHex}`, 0.48);
        addPart(rig.torso, geo.sphere, eggMat, [0, 0.54, 0], [0, 0, 0], [0.56, 0.52, 0.56]);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          addPart(rig.torso, geo.cone, accentMat, [Math.cos(a) * 0.46, 0.76, Math.sin(a) * 0.46], [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25], [0.16, 0.24, 0.16]);
        }
        mountHead([0, 1.16, 0.06], [0.43, 0.42, 0.42], [0, 0, 0], geo.headHuman);
        for (let i = -2; i <= 2; i++) {
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([i * 0.13, 1.62, 0.04]), [0, 0, -i * 0.24], [0.11, 0.3, 0.11]);
        }
        for (const s of [-1, 1]) {
          addSculptedArm(rig.arms, s, bodyMat, bodyMat, [s * 0.5, 0.72, 0.1], [0.2, 0, -s * 0.68], [0.4, 0.42, 0.4], false);
          addSculptedFoot(rig.legs, s, bodyMat, bodyMat, [s * 0.24, 0.1, 0.08], [0.46, 0.36, 0.5], false);
        }
        break;
      }

      case 'jigglypuff': {
        mountHead([0, 0.82, 0], [0.78, 0.75, 0.76], [0, 0, 0], geo.headSphere);
        addPart(rig.horns, geo.torusHalf, accentMat, toHeadLocal([0, 1.52, 0.36]), [0.22, 0, 0.35], [0.22, 0.22, 0.4]);
        addPart(rig.horns, geo.sphereLow, accentMat, toHeadLocal([0.06, 1.52, 0.44]), [0, 0, 0], [0.13, 0.13, 0.13]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.5, 1.44, 0.04]), [0, 0, -s * 0.65], [0.34, 0.46, 0.26]);
          addPart(rig.ears, geo.cone, darkMat, toHeadLocal([s * 0.48, 1.42, 0.14]), [0, 0, -s * 0.65], [0.19, 0.3, 0.12]);
          addSculptedArm(rig.arms, s, bodyMat, bodyMat, [s * 0.72, 0.8, 0.16], [0.3, 0, -s * 0.85], [0.38, 0.4, 0.38], false);
          addSculptedFoot(rig.legs, s, bodyMat, bodyMat, [s * 0.3, 0.1, 0.12], [0.48, 0.35, 0.56], false);
        }
        break;
      }

      case 'psyduck': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.6, 0], [0.08, 0, 0], [0.58, 0.5, 0.56]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.02, 0.04], [0, 0, 0], [0.28, 0.16, 0.26]);
        mountHead([0, 1.28, 0.06], [0.44, 0.42, 0.44], [0, 0, 0], geo.headAvian);
        addPart(rig.mouth, geo.sphereLow, accentMat, toHeadLocal([0, 1.14, 0.54]), [0, 0, 0], [0.38, 0.11, 0.34]);
        for (const s of [-1, 1]) {
          addPart(rig.mouth, geo.sphereLow, darkMat, toHeadLocal([s * 0.08, 1.22, 0.74]), [0, 0, 0], [0.025, 0.02, 0.03]);
        }
        for (let i = -1; i <= 1; i++) {
          addPart(rig.horns, geo.cyl, detailMat, toHeadLocal([i * 0.08, 1.76, 0.04]), [0, 0, -i * 0.25], [0.026, 0.28, 0.026]);
        }
        for (const s of [-1, 1]) {
          addSculptedArm(rig.arms, s, bodyMat, bodyMat, [s * 0.48, 0.88, 0.14], [0.35, 0, -s * 0.42], [0.44, 0.48, 0.44], true);
          addSculptedFoot(rig.legs, s, accentMat, accentMat, [s * 0.26, 0.12, 0.08], [0.58, 0.4, 0.68], true);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.38, -0.62], [-1.05, 0, 0], [0.16, 0.38, 0.16]);
        break;
      }

      case 'meowth': {
        addPart(rig.torso, geo.pearTorso, bodyMat, [0, 0.64, 0], [0, 0, 0], [0.34, 0.36, 0.32]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 0.98, 0.04], [0, 0, 0], [0.18, 0.16, 0.18]);
        mountHead([0, 1.24, 0.08], [0.46, 0.39, 0.4], [0, 0, 0], geo.headFlatWide);
        addPart(rig.horns, geo.cyl, goldMat, toHeadLocal([0, 1.44, 0.41]), [Math.PI * 0.42, 0, 0], [0.13, 0.036, 0.17]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, detailMat, toHeadLocal([s * 0.38, 1.58, 0.06]), [0, 0, -s * 0.56], [0.22, 0.4, 0.18]);
          for (let w = -1; w <= 1; w++) {
            addPart(rig.head, geo.cyl, detailMat, toHeadLocal([s * 0.48, 1.2 + w * 0.045, 0.24]), [0, 0, Math.PI * 0.5 - s * (w * 0.18)], [0.014, 0.16, 0.014]);
          }
          addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.28, 0.84, 0.04], [s * 0.42, 0.72, 0.12], [s * 0.36, 0.58, 0.24], 0.072, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, detailMat, bodyMat, [s * 0.18, 0.38, 0.02], [s * 0.22, 0.22, 0.08], [s * 0.2, 0.08, 0.06], 0.085, true);
        }
        addPart(rig.tail, geo.meowthTail, detailMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.sphereLow, detailMat, [0, 0.98, -0.35], [0, 0, 0], [0.09, 0.09, 0.09]);
        break;
      }

      case 'machamp': {
        addPart(rig.torso, geo.torsoHeroic, bodyMat, [0, 0.82, 0], [0, 0, 0], [0.56, 0.48, 0.48]);
        addPart(rig.torso, geo.cyl, detailMat, [0, 0.44, 0], [0, 0, 0], [0.66, 0.18, 0.46]);
        addPart(rig.torso, geo.torus, goldMat, [0, 0.52, 0], [Math.PI * 0.5, 0, 0], [0.68, 0.44, 0.24]);
        addPart(rig.torso, geo.cyl, goldMat, [0, 0.52, 0.27], [Math.PI * 0.5, 0, 0], [0.18, 0.065, 0.15]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.24, 0.04], [0, 0, 0], [0.24, 0.18, 0.24]);
        mountHead([0, 1.44, 0.08], [0.39, 0.41, 0.39], [0, 0, 0], geo.headHeroic);
        for (let i = -1; i <= 1; i++) {
          addPart(rig.horns, geo.finBlade, bellyMat, toHeadLocal([i * 0.11, 1.76, -0.02]), [-0.15, Math.PI * 0.5, -i * 0.16], [0.54, 0.48, 0.42]);
        }
        for (const s of [-1, 1]) {
          const upperArm = addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.48, 1.12, 0.04], [s * 0.78, 1.28, 0.08], [s * 0.74, 1.54, 0.22], 0.115, false, s > 0 ? 'armUpperLeft' : 'armUpperRight');
          addPart(upperArm, geo.sphereLow, bodyMat, [s * 0.26, 0.42, 0.18], [0, 0, 0], [0.125, 0.125, 0.125]);
          const lowerArm = addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.44, 0.88, 0.06], [s * 0.72, 0.74, 0.16], [s * 0.64, 0.58, 0.36], 0.11, false, s > 0 ? 'armLowerLeft' : 'armLowerRight');
          addPart(lowerArm, geo.sphereLow, bodyMat, [s * 0.2, -0.3, 0.3], [0, 0, 0], [0.12, 0.12, 0.12]);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.24, 0.42, 0.0], [s * 0.3, 0.24, 0.1], [s * 0.28, 0.08, 0.06], 0.13, false);
        }
        break;
      }

      case 'alakazam': {
        const starGemMat = getGlossEyeMat('#dc2626', 0.06, '#ef4444', 0.22);
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.72, 0], [0, 0, 0], [0.36, 0.4, 0.34]);
        addPart(rig.torso, geo.sphere, accentMat, [0, 0.9, 0.06], [0, 0, 0], [0.42, 0.24, 0.34]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.14, 0.04], [0, 0, 0], [0.16, 0.18, 0.16]);
        mountHead([0, 1.36, 0.08], [0.38, 0.37, 0.42], [0, 0, 0], geo.headCanine);
        addPart(rig.head, geo.octa, starGemMat, toHeadLocal([0, 1.5, 0.42]), [0, 0, 0], [0.08, 0.08, 0.04]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.22, 1.82, 0.06]), [0, 0, -s * 0.24], [0.11, 0.5, 0.11]);
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.34, 1.3, 0.16]), [0.1, 0, -s * 1.1], [0.09, 0.24, 0.09]);
          addPart(rig.mouth, geo.curvedMustache, bellyMat, toHeadLocal([s * 0.05, 1.24, 0.5]), [0.22, s === -1 ? Math.PI - 0.15 : 0.15, -s * 0.25], [0.72, 0.72, s * 0.72]);
          const arm = addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.32, 0.96, 0.04], [s * 0.52, 0.8, 0.14], [s * 0.62, 0.72, 0.28], 0.075, true);
          addPart(arm, geo.cyl, accentMat, [s * 0.25, -0.2, 0.17], [0.4, 0, -s * 0.6], [0.14, 0.2, 0.14]);
          addPart(arm, geo.cyl, silverMat, [s * 0.32, -0.04, 0.28], [0, 0, 0], [0.025, 0.48, 0.025]);
          addPart(arm, geo.sphereLow, silverMat, [s * 0.32, 0.23, 0.28], [0, 0, 0], [0.09, 0.14, 0.048]);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.2, 0.42, 0.02], [s * 0.26, 0.24, 0.1], [s * 0.22, 0.08, 0.06], 0.09, true);
        }
        break;
      }

      case 'lapras': {
        const caraTex = getCarapaceTexture(accentHex);
        const caraMat = getTexturedMat(caraTex, `cara_${accentHex}`, 0.44);
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.44, -0.06], [0, 0, 0], [0.92, 0.64, 0.74]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.4, 0.28], [0, 0, 0], [0.5, 0.32, 0.52]);
        addPart(rig.torso, geo.sphere, caraMat, [0, 0.68, -0.14], [0, 0, 0], [0.58, 0.46, 0.64]);
        for (const [kx, ky, kz] of [[0, 1.12, -0.14], [-0.3, 0.94, 0.08], [0.3, 0.94, 0.08], [-0.32, 0.94, -0.34], [0.32, 0.94, -0.34], [0, 0.92, -0.58]]) {
          addPart(rig.torso, geo.sphereLow, accentMat, [kx, ky, kz], [0, 0, 0], [0.14, 0.14, 0.14]);
        }
        addPart(rig.torso, geo.laprasSNeck, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.96, 0.48], [0.22, 0, 0], [0.135, 0.34, 0.09]);
        mountHead([0, 1.44, 0.44], [0.36, 0.34, 0.4], [0, 0, 0], geo.headDragon);
        addPart(rig.horns, geo.cone, detailMat, toHeadLocal([0, 1.78, 0.5]), [0, 0, 0], [0.09, 0.26, 0.09]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.torus, bodyMat, toHeadLocal([s * 0.32, 1.46, 0.4]), [0, Math.PI * 0.5, 0], [0.12, 0.12, 0.22]);
          const fFlp = new THREE.Group();
          fFlp.name = s > 0 ? 'legFrontLeft' : 'legFrontRight';
          addPart(fFlp, geo.leafBlade, bodyMat, [s * 0.48, 0.16, 0.34], [0.1, s === -1 ? Math.PI - 0.3 : 0.3, -0.12], [0.76, 0.76, 0.76]);
          const bFlp = new THREE.Group();
          bFlp.name = s > 0 ? 'legBackLeft' : 'legBackRight';
          addPart(bFlp, geo.leafBlade, bodyMat, [s * 0.46, 0.14, -0.34], [0.1, s === -1 ? Math.PI + 0.35 : -0.35, -0.1], [0.54, 0.54, 0.54]);
          rig.legs.add(fFlp, bFlp);
        }
        break;
      }

      case 'ditto': {
        mountHead([0, 0.02, 0], [0.94, 0.94, 0.94], [0, 0, 0], geo.dittoBlob, 0.374);
        for (const s of [-1, 1]) {
          const arm = new THREE.Group();
          arm.name = s > 0 ? 'armLeft' : 'armRight';
          addPart(arm, geo.sphereLow, bodyMat, [s * 0.76, 0.62, 0.06], [0, 0, -s * 0.42], [0.26, 0.16, 0.18]);
          rig.arms.add(arm);
        }
        break;
      }

      case 'aerodactyl': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.72, 0], [0.2, 0, 0], [0.42, 0.48, 0.42]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.14, 0.1], [0.24, 0, 0], [0.18, 0.24, 0.18]);
        mountHead([0, 1.34, 0.16], [0.36, 0.33, 0.46], [0, 0, 0], geo.headDragon);
        for (const s of [-1, 1]) {
          for (let t = 0; t < 2; t++) {
            addPart(rig.mouth, geo.cone, whiteMat, toHeadLocal([s * 0.11, 1.2, 0.52 + t * 0.16]), [Math.PI, 0, 0], [0.035, 0.09, 0.035]);
          }
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([s * 0.15, 1.72, -0.12]), [-0.65, 0, -s * 0.2], [0.11, 0.52, 0.11]);
          const wg = makeWingGroup(s);
          addPart(wg, geo.dragonWing, accentMat, [s * 0.26, 1.04, -0.14], [0.16, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.12], [1.2, 1.2, 1.2]);
          addPart(wg, geo.wingArmStrut, bodyMat, [s * 0.26, 1.04, -0.14], [0.16, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.12], [1.2, 1.2, 1.2]);
          addPart(wg, geo.cone, whiteMat, [s * 1.18, 1.56, -0.22], [0, 0, -s * 0.35], [0.06, 0.18, 0.06]);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.44, -0.68], [-1.05, 0, 0], [0.14, 0.68, 0.14]);
        addPart(rig.tail, geo.octa, bodyMat, [0, 0.72, -1.04], [0.3, 0, 0], [0.24, 0.08, 0.28]);
        addBirdTalons(rig.legs, bodyMat, 0.22, 0.04);
        break;
      }

      case 'articuno': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.72, 0], [0.16, 0, 0], [0.44, 0.48, 0.42]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.78, 0.23], [0, 0, 0], [0.34, 0.38, 0.22]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.16, 0.04], [0.14, 0, 0], [0.18, 0.28, 0.18]);
        mountHead([0, 1.4, 0.08], [0.42, 0.4, 0.45], [0, 0, 0], geo.headAvian);
        addPart(rig.mouth, geo.cone, getStdMat('#475569', 0.48), toHeadLocal([0, 1.32, 0.52]), [Math.PI * 0.54, 0, 0], [0.11, 0.3, 0.11]);
        for (let i = -1; i <= 1; i++) {
          addPart(rig.horns, geo.finBlade, accentMat, toHeadLocal([i * 0.11, 1.82, 0.0]), [-0.25, Math.PI * 0.5, -i * 0.25], [0.64, 0.84, 0.56]);
        }
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.birdWing, bodyMat, [s * 0.28, 1.04, -0.1], [0.16, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.18], [1.28, 1.22, 1.18]);
        }
        addPart(rig.tail, geo.ribbonTail, accentMat, [0, 0.3, -0.14], [-0.14, 0.38, 0], [1.16, 1.16, 1.16]);
        addBirdTalons(rig.legs, getStdMat('#64748b', 0.5), 0.2, 0.04);
        break;
      }

      case 'moltres': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.72, 0], [0.16, 0, 0], [0.42, 0.48, 0.42]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.74, 0.23], [0, 0, 0], [0.3, 0.34, 0.2]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.16, 0.04], [0.16, 0, 0], [0.17, 0.3, 0.17]);
        mountHead([0, 1.42, 0.08], [0.35, 0.35, 0.39], [0, 0, 0], geo.headAvian);
        addPart(rig.mouth, geo.cone, goldMat, toHeadLocal([0, 1.34, 0.52]), [Math.PI * 0.52, 0, 0], [0.095, 0.38, 0.095]);
        for (let i = -1; i <= 1; i++) {
          addPart(rig.horns, geo.cone, flameMat, toHeadLocal([i * 0.1, 1.78, -0.1]), [-0.62, 0, -i * 0.24], [0.14, 0.62, 0.14]);
          addPart(rig.horns, geo.cone, flameCoreMat, toHeadLocal([i * 0.08, 1.72, -0.06]), [-0.62, 0, -i * 0.24], [0.08, 0.42, 0.08]);
        }
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.birdWing, flameMat, [s * 0.28, 1.04, -0.1], [0.16, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.18], [1.24, 1.18, 1.16]);
          addPart(wg, geo.birdWing, flameCoreMat, [s * 0.26, 0.98, -0.06], [0.16, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.18], [0.84, 0.8, 0.78]);
        }
        for (let i = -1; i <= 1; i++) {
          addPart(rig.tail, geo.cone, flameMat, [i * 0.16, 0.54, -0.66], [-1.1, i * 0.18, 0], [0.18, 0.74, 0.18]);
          addPart(rig.tail, geo.cone, flameCoreMat, [i * 0.13, 0.52, -0.6], [-1.1, i * 0.18, 0], [0.1, 0.5, 0.1]);
        }
        addBirdTalons(rig.legs, detailMat, 0.22, 0.04);
        break;
      }

      case 'lugia': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.7, -0.02], [0.12, 0, 0], [0.54, 0.56, 0.52]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.68, 0.28], [0, 0, 0], [0.36, 0.42, 0.24]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.22, 0.08], [0.16, 0, 0], [0.19, 0.54, 0.19]);
        mountHead([0, 1.56, 0.16], [0.35, 0.36, 0.48], [0, 0, 0], geo.headDragon);
        addPart(rig.horns, geo.finBlade, bodyMat, toHeadLocal([0, 1.84, -0.06]), [-0.4, Math.PI * 0.5, 0], [0.56, 0.52, 0.52]);
        for (let i = 0; i < 4; i++) {
          addPart(rig.torso, geo.finBlade, accentMat, [0, 1.14 - i * 0.2, -0.26 - i * 0.06], [-0.4, Math.PI * 0.5, 0], [0.42, 0.36, 0.34]);
        }
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.lugiaWing, bodyMat, [s * 0.3, 1.06, -0.12], [0.12, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.14], [1.36, 1.32, 1.26]);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.26, 0.42, 0.0], [s * 0.3, 0.24, 0.1], [s * 0.26, 0.08, 0.08], 0.12, true);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.42, -0.74], [-1.05, 0, 0], [0.22, 0.76, 0.22]);
        for (const s of [-1, 1]) {
          addPart(rig.tail, geo.cone, accentMat, [s * 0.1, 0.72, -1.04], [-0.7, 0, -s * 0.4], [0.11, 0.4, 0.11]);
        }
        break;
      }

      case 'ho-oh': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.72, 0], [0.15, 0, 0], [0.5, 0.5, 0.48]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.62, 0.28], [0, 0, 0], [0.34, 0.36, 0.22]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.14, 0.04], [0.12, 0, 0], [0.22, 0.24, 0.22]);
        addPart(rig.torso, geo.torus, accentMat, [0, 1.1, 0.04], [Math.PI * 0.5, 0, 0], [0.34, 0.34, 0.26]);
        mountHead([0, 1.38, 0.08], [0.38, 0.38, 0.41], [0, 0, 0], geo.headAvian);
        addPart(rig.mouth, geo.cone, goldMat, toHeadLocal([0, 1.3, 0.5]), [Math.PI * 0.52, 0, 0], [0.11, 0.36, 0.11]);
        for (let i = -1; i <= 1; i++) {
          addPart(rig.horns, geo.finBlade, goldMat, toHeadLocal([i * 0.1, 1.78, -0.02]), [-0.2, Math.PI * 0.5, -i * 0.22], [0.48, 0.62, 0.48]);
        }
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.birdWing, bodyMat, [s * 0.32, 1.06, -0.14], [0.14, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.14], [1.16, 1.16, 1.16]);
          addPart(wg, geo.birdWing, accentMat, [s * 0.34, 0.94, -0.16], [0.14, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.1], [0.95, 0.85, 0.95]);
          addPart(wg, geo.birdWing, whiteMat, [s * 0.34, 0.82, -0.18], [0.14, s === -1 ? Math.PI + 0.12 : -0.12, s * 0.06], [0.76, 0.68, 0.76]);
        }
        for (let i = -2; i <= 2; i++) {
          addPart(rig.tail, geo.finBlade, goldMat, [i * 0.15, 0.54, -0.66], [-0.85, Math.PI * 0.5 + i * 0.15, 0], [0.68, 0.68, 0.68]);
        }
        addBirdTalons(rig.legs, goldMat, 0.22, 0.04);
        break;
      }

      case 'mewtwo': {
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.84, 0], [0, 0, 0], [0.3, 0.36, 0.28]);
        addPart(rig.torso, geo.sphere, bodyMat, [0, 1.0, 0.06], [0, 0, 0], [0.28, 0.2, 0.25]);
        addPart(rig.torso, geo.sphere, accentMat, [0, 0.52, 0], [0, 0, 0], [0.32, 0.26, 0.3]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.2, 0.04], [0.06, 0, 0], [0.15, 0.16, 0.15]);
        mountHead([0, 1.4, 0.08], [0.36, 0.38, 0.38], [0, 0, 0], geo.headCanine);
        addPart(rig.torso, geo.mewtwoTube, bodyMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        for (const s of [-1, 1]) {
          addPart(rig.ears, geo.cone, bodyMat, toHeadLocal([s * 0.21, 1.78, -0.02]), [-0.28, 0, -s * 0.26], [0.12, 0.34, 0.12]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.26, 1.04, 0.04], [s * 0.44, 0.86, 0.12], [s * 0.38, 0.7, 0.32], 0.068, true);
          addPart(rig.legs, geo.sphereLow, bodyMat, [s * 0.21, 0.42, 0.04], [0, 0, 0], [0.17, 0.22, 0.17]);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.21, 0.44, 0.04], [s * 0.24, 0.26, 0.1], [s * 0.22, 0.08, 0.08], 0.088, true);
        }
        addPart(rig.tail, geo.mewtwoTail, accentMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
        addPart(rig.tail, geo.sphereLow, accentMat, [0.18, 1.26, -0.78], [0, 0, 0], [0.12, 0.12, 0.12]);
        break;
      }

      case 'cyndaquil': {
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.56, -0.06], [-0.14, 0, 0], [0.64, 0.58, 0.54]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.46, 0.06], [0, 0, 0], [0.42, 0.3, 0.48]);
        // Continuous neck/collar bridge into shrew head (prevents floating head gap)
        addPart(rig.torso, geo.cyl, bodyMat, [0, 0.84, 0.14], [0.34, 0, 0], [0.36, 0.34, 0.36]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.8, 0.28], [0.22, 0, 0], [0.25, 0.22, 0.2]);
        mountHead([0, 1.08, 0.24], [0.41, 0.39, 0.44], [0, 0, 0], geo.headShrew);
        for (let i = -2; i <= 2; i++) {
          const h = 0.78 - Math.abs(i) * 0.12;
          addPart(rig.torso, geo.cone, flameMat, [i * 0.2, 1.22, -0.26], [-0.45, 0, -i * 0.36], [0.22, h, 0.22]);
          addPart(rig.torso, geo.cone, flameCoreMat, [i * 0.16, 1.14, -0.22], [-0.45, 0, -i * 0.36], [0.12, h * 0.65, 0.12]);
        }
        addQuadrupedStance(rig.legs, bodyMat, bellyMat, bellyMat, 0.23, 0.22, -0.3, 0.42, 0.105, false);
        break;
      }

      case 'totodile': {
        addPart(rig.torso, geo.torsoDragon, bodyMat, [0, 0.6, 0], [0, 0, 0], [0.5, 0.46, 0.48]);
        addPart(rig.torso, geo.chevronV, bellyMat, [0, 0.62, 0.43], [-0.08, 0, 0], [0.85, 0.85, 0.85]);
        mountHead([0, 1.24, 0.06], [0.39, 0.38, 0.54], [0, 0, 0], geo.headCroc);
        addPart(rig.mouth, geo.capsule, bodyMat, toHeadLocal([0, 1.13, 0.37]), [Math.PI * 0.5, 0, 0], [0.35, 0.36, 0.16]);
        addPart(rig.mouth, geo.capsule, bodyMat, toHeadLocal([0, 1.01, 0.38]), [Math.PI * 0.5, 0, 0], [0.33, 0.34, 0.12]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.sphereLow, accentMat, toHeadLocal([s * 0.16, 1.44, 0.24]), [0, 0, -s * 0.18], [0.095, 0.075, 0.11]);
          addPart(rig.mouth, geo.sphereLow, darkMat, toHeadLocal([s * 0.08, 1.21, 0.65]), [0, 0, 0], [0.024, 0.022, 0.02]);
          addPart(rig.mouth, geo.cone, whiteMat, toHeadLocal([s * 0.14, 1.09, 0.62]), [0.12, 0, 0], [0.044, 0.1, 0.044]);
          addPart(rig.mouth, geo.cone, whiteMat, toHeadLocal([s * 0.21, 1.09, 0.48]), [0.12, 0, 0], [0.04, 0.09, 0.04]);
          addBentArm(rig.arms, s, bodyMat, bodyMat, whiteMat, [s * 0.36, 0.84, 0.08], [s * 0.52, 0.72, 0.18], [s * 0.44, 0.6, 0.34], 0.08, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, whiteMat, [s * 0.24, 0.36, 0.02], [s * 0.26, 0.2, 0.08], [s * 0.25, 0.08, 0.06], 0.11, true);
        }
        addPart(rig.horns, geo.finBlade, accentMat, toHeadLocal([0, 1.5, -0.06]), [-0.25, Math.PI * 0.5, 0], [0.42, 0.44, 0.36]);
        for (let i = 0; i < 3; i++) {
          addPart(rig.torso, geo.finBlade, accentMat, [0, 1.06 - i * 0.24, -0.26 - i * 0.12], [-0.65, Math.PI * 0.5, 0], [0.44, 0.48, 0.38]);
        }
        addPart(rig.tail, geo.cone, bodyMat, [0, 0.42, -0.66], [-1.05, 0, 0], [0.22, 0.54, 0.22]);
        break;
      }

      case 'mudkip': {
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.5, -0.08], [-0.06, 0, 0], [0.6, 0.5, 0.54]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.44, 0.04], [0, 0, 0], [0.38, 0.28, 0.42]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 0.78, 0.14], [0.32, 0, 0], [0.32, 0.28, 0.32]);
        mountHead([0, 1.08, 0.28], [0.46, 0.42, 0.44], [0, 0, 0], geo.headFrog);
        addPart(rig.horns, geo.finBlade, bodyMat, toHeadLocal([0, 1.48, 0.26]), [0, Math.PI * 0.5, 0], [0.52, 0.62, 0.52]);
        for (const s of [-1, 1]) {
          for (const ang of [-0.45, 0, 0.45]) {
            addPart(rig.ears, geo.cone, accentMat, toHeadLocal([s * 0.54, 1.02 + ang * 0.22, 0.3]), [0, 0, -s * (Math.PI * 0.5 - ang)], [0.09, 0.32, 0.09]);
          }
          addPart(rig.ears, geo.sphereLow, accentMat, toHeadLocal([s * 0.42, 1.02, 0.3]), [0, 0, 0], [0.11, 0.12, 0.11]);
        }
        addQuadrupedStance(rig.legs, bodyMat, bodyMat, bodyMat, 0.23, 0.2, -0.32, 0.4, 0.105, false);
        addPart(rig.tail, geo.finBlade, bellyMat, [0, 0.64, -0.62], [-0.4, Math.PI * 0.5, 0], [0.78, 0.78, 0.78]);
        break;
      }

      case 'torchic': {
        addPart(rig.torso, geo.torsoAvian, bodyMat, [0, 0.54, 0], [0.08, 0, 0], [0.46, 0.4, 0.46]);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          addPart(rig.torso, geo.sphereLow, accentMat, [Math.cos(a) * 0.28, 0.86, Math.sin(a) * 0.26], [0, 0, 0], [0.15, 0.14, 0.15]);
        }
        mountHead([0, 1.22, 0.08], [0.46, 0.45, 0.45], [0, 0, 0], geo.headSphere);
        addPart(rig.mouth, geo.cone, goldMat, toHeadLocal([0, 1.14, 0.54]), [Math.PI * 0.52, 0, 0], [0.12, 0.2, 0.12]);
        for (let i = -1; i <= 1; i++) {
          addPart(rig.horns, geo.cone, accentMat, toHeadLocal([i * 0.09, 1.72, 0.06]), [0, 0, -i * 0.28], [0.11, 0.34, 0.11]);
        }
        for (const s of [-1, 1]) {
          const wg = makeWingGroup(s);
          addPart(wg, geo.sphereLow, bodyMat, [s * 0.42, 0.64, 0], [0, 0, -s * 0.3], [0.11, 0.18, 0.14]);
        }
        addBirdTalons(rig.legs, accentMat, 0.2, 0.04);
        break;
      }

      case 'treecko': {
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.68, 0], [0.06, 0, 0], [0.34, 0.4, 0.34]);
        addPart(rig.torso, geo.sphere, accentMat, [0, 0.64, 0.2], [0, 0, 0], [0.23, 0.29, 0.15]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.04, 0.04], [0.08, 0, 0], [0.17, 0.18, 0.17]);
        mountHead([0, 1.28, 0.08], [0.42, 0.38, 0.46], [0, 0, 0], geo.headShrew);
        addPart(rig.horns, geo.finBlade, detailMat, toHeadLocal([0, 1.58, 0.02]), [-0.2, Math.PI * 0.5, 0], [0.38, 0.38, 0.38]);
        for (const s of [-1, 1]) {
          addBentArm(rig.arms, s, bodyMat, bodyMat, bodyMat, [s * 0.26, 0.9, 0.04], [s * 0.42, 0.76, 0.14], [s * 0.36, 0.62, 0.28], 0.065, true);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.18, 0.4, 0.0], [s * 0.24, 0.24, 0.1], [s * 0.22, 0.08, 0.06], 0.085, true);
          addPart(rig.tail, geo.leafBlade, detailMat, [s * 0.18, 0.48, -0.34], [-0.24, Math.PI * 0.5 + s * 0.55, -s * 0.25], [1.26, 1.15, 1.15]);
        }
        break;
      }

      case 'piplup': {
        const pipTex = getPiplupBodyTexture(bodyHex, accentHex);
        const pipBodyMat = getTexturedMat(pipTex, `pip_body_${bodyHex}_${accentHex}`, 0.54);
        addPart(rig.torso, geo.torsoAvian, pipBodyMat, [0, 0.58, 0], [0.08, 0, 0], [0.46, 0.46, 0.46]);
        mountHead([0, 1.24, 0.08], [0.43, 0.42, 0.43], [0, 0, 0], geo.headAvian);
        addPart(rig.horns, geo.sphereLow, accentMat, toHeadLocal([0, 1.66, 0.08]), [0, 0, 0], [0.14, 0.12, 0.14]);
        addPart(rig.mouth, geo.cone, detailMat, toHeadLocal([0, 1.14, 0.54]), [Math.PI * 0.52, 0, 0], [0.12, 0.26, 0.1]);
        for (const s of [-1, 1]) {
          const arm = new THREE.Group();
          arm.name = s > 0 ? 'armLeft' : 'armRight';
          addPart(arm, geo.capsule, bodyMat, [s * 0.46, 0.66, 0.04], [0.1, 0, -s * 0.55], [0.17, 0.34, 0.11]);
          rig.arms.add(arm);
          addSculptedFoot(rig.legs, s, detailMat, detailMat, [s * 0.22, 0.1, 0.1], [0.54, 0.36, 0.62], false);
        }
        break;
      }

      case 'rowlet': {
        mountHead([0, 0.86, 0], [0.66, 0.64, 0.64], [0, 0, 0], geo.headSphere);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.58, 0.33], [0, 0, 0], [0.46, 0.4, 0.32]);
        addPart(rig.mouth, geo.cone, detailMat, toHeadLocal([0, 0.84, 0.64]), [Math.PI * 0.6, 0, 0], [0.1, 0.16, 0.1]);
        addPart(rig.mouth, geo.sphereLow, bellyMat, toHeadLocal([0, 0.9, 0.62]), [0, 0, 0], [0.065, 0.055, 0.06]);
        addPart(rig.torso, geo.sphereLow, accentMat, [0, 0.62, 0.66], [0, 0, 0], [0.056, 0.056, 0.036]);
        for (const s of [-1, 1]) {
          addPart(rig.torso, geo.leafBlade, accentMat, [s * 0.025, 0.62, 0.665], [0.05, s === -1 ? Math.PI + 0.16 : -0.16, s * 0.08], [0.25, 0.36, 0.25]);
          const wg = makeWingGroup(s);
          addPart(wg, geo.sphereLow, bodyMat, [s * 0.61, 0.82, -0.02], [0, 0, -s * 0.22], [0.14, 0.36, 0.34]);
        }
        addPart(rig.tail, geo.leafBlade, accentMat, [0, 0.54, -0.64], [-0.4, Math.PI * 0.5, 0], [0.4, 0.4, 0.4]);
        addBirdTalons(rig.legs, detailMat, 0.22, 0.04);
        break;
      }

      case 'tinkaton': {
        const dressMat = getStdMat('#be185d', 0.56);
        const hammerDarkMat = getStdMat(detailHex, 0.34, 0.22, '#000000', 0, 0.72);
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.62, 0], [0, 0, 0], [0.34, 0.34, 0.32]);
        addPart(rig.torso, geo.cone, dressMat, [0, 0.36, 0], [0, 0, 0], [0.52, 0.44, 0.48]);
        addPart(rig.torso, geo.cyl, bodyMat, [0, 0.96, 0.04], [0, 0, 0], [0.15, 0.14, 0.15]);
        mountHead([0, 1.2, 0.08], [0.42, 0.4, 0.39], [0, 0, 0], geo.headSphere);
        addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([0, 1.56, 0.32]), [0.42, 0, 0], [0.14, 0.22, 0.1]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([s * 0.13, 1.53, 0.29]), [0.38, 0, -s * 0.28], [0.12, 0.2, 0.09]);
          addPart(rig.ears, geo.sphere, bodyMat, toHeadLocal([s * 0.46, 1.4, -0.06]), [0, 0, -s * 0.35], [0.25, 0.3, 0.24]);
          addPart(rig.ears, geo.sphereLow, bodyMat, toHeadLocal([s * 0.62, 1.24, -0.08]), [0, 0, 0], [0.16, 0.2, 0.16]);
          if (s === 1) {
            const rightArm = addBentArm(rig.arms, s, bellyMat, bellyMat, bellyMat, [0.28, 0.84, 0.04], [0.48, 0.94, 0.12], [0.56, 1.04, 0.2], 0.068, false);
            addPart(rightArm, geo.cyl, hammerDarkMat, [0.297, 0.278, 0.16], [0, 0, -0.22], [0.065, 1.12, 0.065]);
            addPart(rightArm, geo.cyl, silverMat, [0.415, 0.805, 0.16], [0, 0, Math.PI * 0.5 - 0.22], [0.42, 0.82, 0.42]);
            for (const endS of [-1, 1]) {
              addPart(rightArm, geo.torus, hammerDarkMat, [0.415 + endS * 0.37, 0.805 - endS * 0.083, 0.16], [0, Math.PI * 0.5, -0.22], [0.44, 0.44, 0.26]);
            }
          } else {
            addBentArm(rig.arms, s, bellyMat, bellyMat, bellyMat, [-0.28, 0.84, 0.04], [-0.44, 0.68, 0.1], [-0.36, 0.52, 0.2], 0.068, false);
          }
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.18, 0.36, 0.02], [s * 0.2, 0.2, 0.06], [s * 0.2, 0.08, 0.06], 0.08, false);
        }
        break;
      }

      case 'ceruledge': {
        const bladeGlowMat = getStdMat(detailHex, 0.28, 0.12, accentHex, 0.42, 0.55);
        const pauldronMat = getStdMat('#93c5fd', 0.42, 0.18, '#000000', 0, 0.72);
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.78, 0], [0, 0, 0], [0.34, 0.42, 0.32]);
        addPart(rig.torso, geo.sphere, bellyMat, [0, 0.92, 0.06], [0, 0, 0], [0.36, 0.28, 0.32]);
        addPart(rig.torso, geo.cyl, accentMat, [0, 0.74, 0.2], [0, 0, 0], [0.13, 0.28, 0.16]);
        for (const s of [-1, 1]) {
          addPart(rig.torso, geo.sphereLow, pauldronMat, [s * 0.36, 1.1, 0], [0, 0, -s * 0.3], [0.22, 0.18, 0.22]);
        }
        addPart(rig.torso, geo.cyl, bodyMat, [0, 1.24, 0.04], [0, 0, 0], [0.14, 0.16, 0.14]);
        mountHead([0, 1.46, 0.08], [0.4, 0.46, 0.41], [0, 0, 0], geo.headHuman);
        addPart(rig.horns, geo.finBlade, accentMat, toHeadLocal([0, 1.98, -0.08]), [-0.42, Math.PI * 0.5, 0], [1.05, 1.38, 0.9]);
        addPart(rig.horns, geo.finBlade, bladeGlowMat, toHeadLocal([0, 1.9, -0.02]), [-0.42, Math.PI * 0.5, 0], [0.72, 0.94, 0.64]);
        for (const s of [-1, 1]) {
          addPart(rig.head, geo.finBlade, bodyMat, toHeadLocal([s * 0.26, 1.34, 0.14]), [0.22, s === -1 ? Math.PI + 0.18 : -0.18, s * 0.32], [0.36, 0.44, 0.32]);
          const arm = addBentArm(rig.arms, s, bodyMat, bellyMat, bellyMat, [s * 0.34, 1.06, 0.02], [s * 0.46, 0.88, 0.08], [s * 0.54, 0.8, 0.24], 0.082, false);
          addPart(arm, geo.finBlade, bladeGlowMat, [s * 0.24, -0.28, 0.3], [0.78, Math.PI * 0.5, -s * 0.16], [1.34, 1.14, 0.68]);
          addPart(arm, geo.finBlade, accentMat, [s * 0.24, -0.28, 0.27], [0.78, Math.PI * 0.5, -s * 0.16], [1.4, 0.72, 0.54]);
          addMuscularLeg(rig.legs, s, bodyMat, bodyMat, bodyMat, bodyMat, [s * 0.18, 0.44, 0.0], [s * 0.22, 0.25, 0.08], [s * 0.2, 0.08, 0.06], 0.092, false);
        }
        break;
      }

      case 'scizor': {
        const wingMat = getStdMat('#e2e8f0', 0.22, 0.12, '#000000', 0, 0.65);
        addPart(rig.torso, geo.torsoAthletic, bodyMat, [0, 0.82, 0.04], [0.1, 0, 0], [0.3, 0.38, 0.28]);
        addPart(rig.torso, geo.sphere, bodyMat, [0, 0.56, -0.26], [-0.4, 0, 0], [0.34, 0.42, 0.4]);
        addPart(rig.torso, geo.torus, accentMat, [0, 0.54, -0.28], [Math.PI * 0.45, 0, 0], [0.33, 0.33, 0.17]);
        addPart(rig.torso, geo.torus, detailMat, [0, 0.46, -0.32], [Math.PI * 0.45, 0, 0], [0.28, 0.28, 0.14]);
        addPart(rig.torso, geo.cyl, detailMat, [0, 1.18, 0.06], [0.06, 0, 0], [0.12, 0.16, 0.12]);
        mountHead([0, 1.38, 0.08], [0.36, 0.37, 0.41], [0, 0, 0], geo.headDragon);
        addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([0, 1.76, 0.04]), [-0.15, 0, 0], [0.09, 0.32, 0.09]);
        for (const s of [-1, 1]) {
          addPart(rig.horns, geo.cone, bodyMat, toHeadLocal([s * 0.21, 1.76, 0.06]), [0, 0, -s * 0.28], [0.09, 0.38, 0.09]);
          const arm = addBentArm(rig.arms, s, detailMat, detailMat, detailMat, [s * 0.28, 1.04, 0.06], [s * 0.48, 0.92, 0.14], [s * 0.62, 0.84, 0.24], 0.064, false);
          addPart(arm, geo.sphere, bodyMat, [s * 0.44, -0.24, 0.26], [0.1, 0, -s * 0.15], [0.21, 0.16, 0.34]);
          addPart(arm, geo.sphereLow, detailMat, [s * 0.46, -0.18, 0.48], [0, 0, 0], [0.095, 0.095, 0.06]);
          addPart(arm, geo.sphereLow, accentMat, [s * 0.46, -0.18, 0.5], [0, 0, 0], [0.05, 0.05, 0.05]);
          const wg = makeWingGroup(s);
          addPart(wg, geo.dragonWing, wingMat, [s * 0.22, 1.1, -0.24], [0.22, s === -1 ? Math.PI + 0.15 : -0.15, 0.1 * s], [0.84, 0.84, 0.84]);
          addPart(wg, geo.dragonWing, wingMat, [s * 0.2, 0.96, -0.26], [0.18, s === -1 ? Math.PI + 0.2 : -0.2, -0.12 * s], [0.58, 0.58, 0.58]);
          addMuscularLeg(rig.legs, s, bodyMat, detailMat, bodyMat, silverMat, [s * 0.2, 0.44, 0.02], [s * 0.26, 0.26, 0.12], [s * 0.24, 0.08, 0.06], 0.09, true);
        }
        break;
      }

      case 'absol':
      default: {
        addPart(rig.torso, geo.torsoQuadruped, bodyMat, [0, 0.6, -0.08], [-0.08, 0, 0], [0.62, 0.54, 0.54]);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          addPart(rig.torso, geo.sphereLow, bellyMat, [Math.cos(a) * 0.27, 0.9, 0.22 + Math.sin(a) * 0.23], [0, 0, 0], [0.17, 0.21, 0.17]);
        }
        mountHead([0, 1.26, 0.26], [0.38, 0.38, 0.41], [0, 0, 0], geo.headCanine);
        addPart(rig.ears, geo.sphereLow, bellyMat, toHeadLocal([-0.14, 1.48, 0.3]), [0.18, 0, 0.35], [0.24, 0.18, 0.26]);
        addPart(rig.ears, geo.sphereLow, bellyMat, toHeadLocal([-0.26, 1.38, 0.22]), [0, 0, 0.42], [0.16, 0.22, 0.22]);
        addPart(rig.horns, geo.scytheBlade, accentMat, toHeadLocal([0.24, 1.36, 0.18]), [-0.42, Math.PI * 0.5, -0.22], [0.88, 0.88, 0.88]);
        addQuadrupedStance(rig.legs, bodyMat, bodyMat, accentMat, 0.22, 0.22, -0.34, 0.5, 0.105, true);
        addPart(rig.tail, geo.scytheBlade, accentMat, [0, 0.72, -0.62], [-0.45, Math.PI * 0.5, 0], [0.92, 0.92, 0.92]);
        break;
      }
    }

    const isLight = Boolean(options && options.isLight);
    if (isDark) {
      group.traverse((child) => {
        if (child.isMesh && child.material && !child.material.isShaderMaterial) {
          if (child.userData && child.userData.isEyeCatchlight) return;
          child.material = getDarkMaterial(child.material, child.userData && child.userData.eyeRole);
        }
      });
    } else if (isLight) {
      group.traverse((child) => {
        if (child.isMesh && child.material && !child.material.isShaderMaterial) {
          if (child.userData && child.userData.isEyeCatchlight) return;
          child.material = getLightMaterial(child.material, child.userData && child.userData.eyeRole);
        }
      });
    }

    const scaleContext = (options && options.scaleContext) || 'overworld';
    const isShowcaseCtx =
      scaleContext === 'showcase' ||
      scaleContext === 'catch' ||
      scaleContext === 'battle' ||
      scaleContext === 'box' ||
      scaleContext === 'reveal';
    const procScale = isShowcaseCtx
      ? (typeof getSpeciesShowcaseScale === 'function' ? getSpeciesShowcaseScale(species) : (species.scale || 1.0))
      : (typeof getSpeciesOverworldScale === 'function' ? getSpeciesOverworldScale(species) : (species.scale || 1.0));
    group.scale.setScalar(procScale);
    const outerGroup = new THREE.Group();
    outerGroup.name = `pokemon_${species.id}`;
    outerGroup.userData.speciesId = species.id;
    outerGroup.userData.species = species;
    outerGroup.userData.scaleContext = scaleContext;
    outerGroup.add(group);

    if (!(options && options.skipGlb) && root.PokemonModelLoader) {
      root.PokemonModelLoader.upgradePokemonGroup(outerGroup, species, shiny, Boolean(isDark), options);
    }
    return outerGroup;
  }

  function buildPokeball3D(type) {
    const geo = getSharedGeo();
    const g = new THREE.Group();

    const tex = getPokeballTexture(type);
    const shellGeo = geo.sphere.clone();
    shellGeo.rotateY(-Math.PI / 2);

    const shellMat = getTexturedMat(tex, `pokeball_mat_v3_${type}`, 0.22, 0.74);
    const seamMat = getStdMat('#0f172a', 0.34, 0.16);
    const collarMat = getStdMat('#f1f5f9', 0.16, 0.32);
    const btnMat = getStdMat('#ffffff', 0.1, 0.16);

    // Main dual-tone sphere (radius 0.46)
    addPart(g, shellGeo, shellMat, [0, 0, 0], [0, 0, 0], [0.46, 0.46, 0.46]);

    // Precision slim 3D equatorial groove seam (zero spare-tire bulge!)
    addPart(g, geo.pokeballSeam, seamMat, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1]);

    // Multi-tier front center push button sitting proud of the equatorial seam
    addPart(g, geo.cyl, seamMat, [0, 0, 0.452], [Math.PI / 2, 0, 0], [0.196, 0.036, 0.196]);
    addPart(g, geo.cyl, collarMat, [0, 0, 0.456], [Math.PI / 2, 0, 0], [0.14, 0.038, 0.14]);
    addPart(g, geo.pokeballBtnRing, seamMat, [0, 0, 0.474], [0, 0, 0], [1, 1, 1]);
    addPart(g, geo.sphereLow, btnMat, [0, 0, 0.472], [0, 0, 0], [0.042, 0.042, 0.02]);

    // Ball-specific 3D flush curved reliefs
    if (type === 'great') {
      const flapMat = getStdMat('#ef4444', 0.22, 0.1);
      addPart(g, geo.greatBallFin, flapMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
      addPart(g, geo.greatBallFin, flapMat, [0, 0, 0], [0, 0, 0], [-1, 1, 1]);
    } else if (type === 'ultra') {
      const goldBandMat = getStdMat('#facc15', 0.22, 0.28);
      addPart(g, geo.ultraArchLeg, goldBandMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
      addPart(g, geo.ultraArchLeg, goldBandMat, [0, 0, 0], [0, 0, 0], [-1, 1, 1]);
      addPart(g, geo.ultraArchTop, goldBandMat, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
    } else if (type === 'master') {
      const padMat = getStdMat('#ec4899', 0.24, 0.08);
      const crestMat = getStdMat('#ffffff', 0.2, 0.12);
      for (const s of [-1, 1]) {
        // Contoured pink shoulder pads hugging the upper dome
        addPart(g, geo.sphereLow, padMat, [s * 0.26, 0.23, 0.27], [-0.48, s * 0.52, -s * 0.34], [0.095, 0.07, 0.034]);
      }
      // Crisp curved white 'M' emblem hugging the front dome above button
      addPart(g, geo.masterM, crestMat, [0, 0.235, 0.395], [-0.54, 0, 0], [1.12, 1.12, 1.12]);
    }

    return g;
  }

  function buildBerry3D(berryKey) {
    const geo = getSharedGeo();
    const cfg = (BERRY_CONFIG && BERRY_CONFIG[berryKey]) || { color: '#38bdf8' };
    const g = new THREE.Group();

    const bodyMat = getStdMat(
      cfg.color,
      berryKey === 'golden' ? 0.16 : 0.30,
      berryKey === 'golden' ? 0.42 : 0.06,
      cfg.color,
      berryKey === 'golden' ? 0.24 : 0.12
    );
    const leafMat = getStdMat(berryKey === 'golden' ? '#fef08a' : '#22c55e', 0.42, 0.05);
    const stemMat = getStdMat('#78350f', 0.72, 0.02);

    if (berryKey === 'pinap') {
      // Pinap Berry: Tall oval pineapple body with staggered scaly spikes + towering spiky leaf crown
      const scaleMat = getStdMat('#eab308', 0.38, 0.05, '#ca8a04', 0.08);
      addPart(g, geo.sphere, bodyMat, [0, 0.04, 0], [0, 0, 0], [0.25, 0.36, 0.25]);
      for (let row = 0; row < 3; row++) {
        const y = -0.11 + row * 0.14;
        const r = row === 1 ? 0.24 : 0.19;
        const count = 6;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + row * 0.52;
          addPart(
            g,
            geo.cone,
            scaleMat,
            [Math.cos(ang) * r, y, Math.sin(ang) * r],
            [0.35 * Math.sin(ang), 0, -0.35 * Math.cos(ang)],
            [0.095, 0.09, 0.095]
          );
        }
      }
      // Tall 5-frond spiky pineapple crown
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        addPart(
          g,
          geo.leafBlade,
          leafMat,
          [Math.cos(ang) * 0.04, 0.40, Math.sin(ang) * 0.04],
          [0, -ang, 1.08],
          [0.44, 0.26, 0.28]
        );
      }
      addPart(g, geo.cone, leafMat, [0, 0.52, 0], [0, 0, 0], [0.11, 0.34, 0.11]);
    } else if (berryKey === 'razz') {
      // Razz Berry: Tapered conical raspberry drupelet cluster + ruffled 4-leaf calyx collar
      const accentMat = getStdMat('#fda4af', 0.24, 0.04, '#fb7185', 0.10);
      addPart(g, geo.sphereLow, bodyMat, [0, 0.05, 0], [0, 0, 0], [0.22, 0.25, 0.22]);
      const rings = [
        { y: 0.17, r: 0.16, n: 6, s: 0.125 },
        { y: 0.01, r: 0.175, n: 6, s: 0.12 },
        { y: -0.14, r: 0.11, n: 5, s: 0.105 },
      ];
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri];
        for (let i = 0; i < ring.n; i++) {
          const ang = (i / ring.n) * Math.PI * 2 + ri * 0.48;
          addPart(
            g,
            geo.sphereLow,
            (i + ri) % 3 === 0 ? accentMat : bodyMat,
            [Math.cos(ang) * ring.r, ring.y, Math.sin(ang) * ring.r],
            [0, 0, 0],
            [ring.s, ring.s * 0.96, ring.s]
          );
        }
      }
      addPart(g, geo.sphereLow, bodyMat, [0, -0.23, 0], [0, 0, 0], [0.11, 0.11, 0.11]);
      addPart(g, geo.cyl, stemMat, [0, 0.33, 0], [0, 0, 0.08], [0.048, 0.14, 0.048]);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        addPart(
          g,
          geo.leafBlade,
          leafMat,
          [Math.cos(ang) * 0.04, 0.29, Math.sin(ang) * 0.04],
          [0, -ang, -0.28],
          [0.36, 0.30, 0.28]
        );
      }
    } else if (berryKey === 'golden') {
      // Golden Razz Berry: Jeweled fluted teardrop/goblet cluster + upturned golden fronds + star sparkles
      const shimmerMat = getStdMat('#fde047', 0.12, 0.55, '#facc15', 0.35);
      const sheenMat = getBasicMat('#fef9c3', 0.92);
      addPart(g, geo.sphere, bodyMat, [0, -0.05, 0], [0, 0, 0], [0.24, 0.22, 0.24]);
      addPart(g, geo.cyl, bodyMat, [0, 0.11, 0], [0, 0, 0], [0.28, 0.24, 0.28]);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addPart(
          g,
          geo.octa,
          i % 2 === 0 ? shimmerMat : bodyMat,
          [Math.cos(ang) * 0.19, 0.0, Math.sin(ang) * 0.19],
          [0, -ang, 0.25],
          [0.11, 0.16, 0.11]
        );
        addPart(
          g,
          geo.sphereLow,
          shimmerMat,
          [Math.cos(ang) * 0.15, 0.20, Math.sin(ang) * 0.15],
          [0, 0, 0],
          [0.09, 0.09, 0.09]
        );
      }
      addPart(g, geo.cyl, stemMat, [0, 0.32, 0], [0, 0, 0], [0.05, 0.16, 0.05]);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        addPart(
          g,
          geo.leafBlade,
          leafMat,
          [Math.cos(ang) * 0.04, 0.31, Math.sin(ang) * 0.04],
          [0, -ang, 0.55],
          [0.36, 0.32, 0.30]
        );
      }
      addPart(g, geo.chestStar4, sheenMat, [0.26, 0.22, 0.20], [0, 0.3, 0.2], [0.42, 0.42, 0.42]);
      addPart(g, geo.chestStar4, sheenMat, [-0.24, -0.08, 0.24], [0, -0.3, -0.2], [0.34, 0.34, 0.34]);
    } else {
      // Oran Berry: Classic plump round bumpy blue citrus with pale cyan dimples & twin neat leaves
      const bumpMat = getStdMat('#0ea5e9', 0.28, 0.06, '#38bdf8', 0.12);
      const bellyMat = getStdMat('#bae6fd', 0.25, 0.04, '#7dd3fc', 0.16);
      addPart(g, geo.sphere, bodyMat, [0, 0, 0], [0, 0, 0], [0.35, 0.29, 0.35]);
      addPart(g, geo.sphereLow, bellyMat, [0, 0.0, 0.25], [0, 0, 0], [0.13, 0.11, 0.11]);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.65;
        addPart(
          g,
          geo.sphereLow,
          bumpMat,
          [Math.cos(ang) * 0.24, -0.04 + (i % 2) * 0.07, Math.sin(ang) * 0.24],
          [0, 0, 0],
          [0.12, 0.11, 0.12]
        );
      }
      addPart(g, geo.cyl, stemMat, [0, 0.31, 0], [0, 0, 0.12], [0.05, 0.15, 0.05]);
      addPart(g, geo.leafBlade, leafMat, [0.06, 0.33, 0], [0.22, 0, -0.28], [0.34, 0.34, 0.34]);
      addPart(g, geo.leafBlade, leafMat, [-0.06, 0.32, 0.02], [-0.20, Math.PI, 0.28], [0.30, 0.30, 0.30]);
    }

    return g;
  }

  function getRocketBalloonTexture(typeColor) {
    const col = typeColor || '#dc2626';
    const key = `rocketBalloonTex_v2_${col}`;
    if (matCache.has(key)) return matCache.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Type-colored gores alternating with deep Team Rocket charcoal so the type color stands out clearly
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? col : '#1e293b';
      ctx.fillRect((i * 512) / 12, 0, 512 / 12 + 1, 256);
    }
    // High-contrast dark belly band with type-colored trim & Team Rocket "R" emblem
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 94, 512, 62);
    ctx.fillStyle = col;
    ctx.fillRect(0, 90, 512, 6);
    ctx.fillRect(0, 154, 512, 6);

    for (const cx of [128, 384]) {
      ctx.beginPath();
      ctx.arc(cx, 125, 38, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('R', cx, 128);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = getTexturedMat(tex, key, 0.42, 0.35);
    return mat;
  }

  function buildRocketBalloon3D(typeColor) {
    const geo = getSharedGeo();
    const g = new THREE.Group();
    const col = typeColor || '#dc2626';

    const envelopeMat = getRocketBalloonTexture(col);
    const typeMat = getStdMat(col, 0.36, 0.08);
    const darkMat = getStdMat('#0f172a', 0.45, 0.12);
    const basketMat = getStdMat('#78350f', 0.82, 0.02);
    const goldTrimMat = getStdMat('#facc15', 0.3, 0.3);
    const ropeMat = getStdMat('#cbd5e1', 0.65, 0.05);
    const flameMat = getStdMat('#fb923c', 0.25, 0, '#f97316', 0.85);

    // Envelope (teardrop-like balloon upper dome + lower collar in Pokémon type color)
    addPart(g, geo.sphere, envelopeMat, [0, 3.25, 0], [0, -Math.PI * 0.5, 0], [1.75, 1.98, 1.75]);
    addPart(g, geo.cyl, typeMat, [0, 1.55, 0], [0, 0, 0], [0.85, 0.48, 0.85]);
    addPart(g, geo.torus, darkMat, [0, 1.4, 0], [Math.PI / 2, 0, 0], [0.58, 0.58, 0.32]);

    // Top crown fin
    addPart(g, geo.cone, typeMat, [0, 5.25, 0], [0, 0, 0], [0.35, 0.42, 0.35]);

    // Burner glow between envelope & basket
    addPart(g, geo.sphereLow, flameMat, [0, 1.02, 0], [0, 0, 0], [0.22, 0.3, 0.22]);

    // 4 Suspension ropes
    for (const [rx, rz] of [
      [-0.45, -0.45],
      [0.45, -0.45],
      [-0.45, 0.45],
      [0.45, 0.45],
    ]) {
      addPart(g, geo.cyl, ropeMat, [rx, 0.82, rz], [rz * 0.35, 0, -rx * 0.35], [0.04, 1.15, 0.04]);
    }

    // Wicker gondola basket + type-colored Rocket rail
    addPart(g, geo.box, basketMat, [0, 0.15, 0], [0, 0, 0], [1.05, 0.62, 0.92]);
    addPart(g, geo.box, typeMat, [0, 0.46, 0], [0, 0, 0], [1.14, 0.14, 1.0]);
    addPart(g, geo.box, goldTrimMat, [0, 0.15, 0.47], [0, 0, 0], [0.36, 0.36, 0.04]);

    // Oversized invisible tap hitbox so clicking while moving across screen is effortless
    const hitbox = new THREE.Mesh(geo.sphereLow, new THREE.MeshBasicMaterial({ visible: false }));
    hitbox.position.set(0, 2.5, 0);
    hitbox.scale.setScalar(3.2);
    g.add(hitbox);

    g.userData.isRocketBalloon = true;
    return g;
  }

  function getFourStarAuraShaderMat(layer) {
    const key = `fourStarSkinAura_${layer}_v2`;
    if (matCache.has(key)) return matCache.get(key);
    const isOuter = layer === 'outer';
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uThickness: { value: isOuter ? 0.095 : 0.042 },
        uWaveAmp: { value: isOuter ? 0.052 : 0.016 },
        uInnerColor: { value: new THREE.Color(isOuter ? '#fde047' : '#fef9c3') },
        uOuterColor: { value: new THREE.Color(isOuter ? '#f59e0b' : '#facc15') },
        uOpacity: { value: isOuter ? 0.68 : 0.94 },
        uFeather: { value: isOuter ? 0.42 : 0.34 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uThickness;
        uniform float uWaveAmp;
        varying float vDot;
        varying float vFlame;
        varying float vWave;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vec3 n = normalMatrix * normal;
          vec3 vNorm = length(n) > 0.0001 ? normalize(n) : vec3(0.0, 1.0, 0.0);
          float w1 = sin(worldPos.y * 9.0 - uTime * 5.6 + worldPos.x * 6.0);
          float w2 = cos(worldPos.z * 8.0 - uTime * 4.2 + worldPos.y * 5.5);
          float wave = (w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5;
          vWave = wave;
          float extrude = uThickness + uWaveAmp * wave;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          mvPos.xyz += vNorm * extrude;
          vec3 viewDir = normalize(-mvPos.xyz);
          vDot = abs(dot(viewDir, vNorm));
          vFlame = sin(worldPos.x * 11.0 + worldPos.z * 9.0 + uTime * 3.8) * 0.5 + 0.5;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uInnerColor;
        uniform vec3 uOuterColor;
        uniform float uOpacity;
        uniform float uFeather;
        varying float vDot;
        varying float vFlame;
        varying float vWave;
        void main() {
          float edge = smoothstep(0.0, uFeather, vDot);
          float streak = mix(0.68, 1.0, vFlame * vWave);
          vec3 col = mix(uOuterColor, uInnerColor, clamp(edge * 1.15, 0.0, 1.0));
          float alpha = edge * uOpacity * streak;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    matCache.set(key, mat);
    return mat;
  }

  function attachEdgeOnlyFourStarAura(targetGroup, species, isShiny, nature) {
    const geo = getSharedGeo();
    const auraContainer = new THREE.Group();
    auraContainer.name = 'fourStarSkinAura';

    const innerMat = getFourStarAuraShaderMat('inner');
    const outerMat = getFourStarAuraShaderMat('outer');

    const innerShell = buildPokemon3D(species, isShiny, nature, false, { skipGlb: true });
    innerShell.traverse((child) => {
      if (child.isMesh) {
        if (child.userData && child.userData.isEyeCatchlight) {
          child.visible = false;
        } else {
          child.material = innerMat;
          child.renderOrder = 2;
        }
      }
    });
    auraContainer.add(innerShell);

    const outerShell = buildPokemon3D(species, isShiny, nature, false, { skipGlb: true });
    outerShell.traverse((child) => {
      if (child.isMesh) {
        if (child.userData && child.userData.isEyeCatchlight) {
          child.visible = false;
        } else {
          child.material = outerMat;
          child.renderOrder = 1;
        }
      }
    });
    auraContainer.add(outerShell);

    const goldRingMat = getBasicMat('#fde047', 0.65, THREE.DoubleSide);
    const goldRing = new THREE.Mesh(geo.ring, goldRingMat);
    goldRing.rotation.x = -Math.PI / 2;
    goldRing.position.y = 0.03;
    goldRing.scale.setScalar(0.88 * ((species && species.scale) || 1));
    goldRing.visible = false;
    auraContainer.add(goldRing);

    // Subtle rising golden energy motes drifting upward close to the body silhouette
    const motes = [];
    const moteMat = getBasicMat('#fde047', 0.88);
    for (let i = 0; i < 10; i++) {
      const mote = new THREE.Mesh(geo.octa, moteMat);
      const angle = (i / 10) * Math.PI * 2;
      const rad = 0.58 + (i % 3) * 0.1;
      mote.position.set(Math.cos(angle) * rad, 0.25 + (i / 10) * 1.35, Math.sin(angle) * rad * 0.45);
      mote.scale.setScalar(0.056);
      auraContainer.add(mote);
      motes.push({ mesh: mote, angle, rad, phase: i * 0.78 });
    }

    const _goldTint = new THREE.Color('#facc15');
    targetGroup.add(auraContainer);
    return {
      update(t) {
        let activeGlbHolder = targetGroup.userData && targetGroup.userData.isGlb ? targetGroup : null;
        if (!activeGlbHolder) {
          for (const ch of targetGroup.children) {
            if (ch.userData && ch.userData.isGlb) {
              activeGlbHolder = ch;
              break;
            }
          }
        }
        const usingGlb = Boolean(activeGlbHolder);
        innerShell.visible = !usingGlb;
        outerShell.visible = !usingGlb;
        goldRing.visible = usingGlb;

        if (!usingGlb) {
          innerMat.uniforms.uTime.value = t;
          outerMat.uniforms.uTime.value = t;
        } else {
          const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
          goldRing.scale.setScalar((0.86 + pulse * 0.1) * ((species && species.scale) || 1));
          const mats = activeGlbHolder.userData.glbMaterials;
          if (mats) {
            for (const m of mats) {
              if (m && m.emissive && !m.emissiveMap) {
                m.emissive.copy(_goldTint);
                m.emissiveIntensity = 0.08 + pulse * 0.14;
              }
            }
          }
        }
        for (const m of motes) {
          m.mesh.position.y = 0.22 + ((t * 0.65 + m.phase) % 1.65);
          m.mesh.rotation.y = t * 3 + m.phase;
        }
      },
    };
  }

  function attachShinySparkleAura(targetGroup, opts) {
    const geo = getSharedGeo();
    const radiusScale = opts && typeof opts.radiusScale === 'number' ? opts.radiusScale : 1.0;
    const auraGroup = new THREE.Group();
    auraGroup.name = 'shinySparkleAura';

    const colors = ['#facc15', '#38bdf8', '#ec4899', '#a855f7', '#fde047'];
    const sparkles = [];
    const total = 26;

    for (let i = 0; i < total; i++) {
      const color = colors[i % colors.length];
      const mat = getBasicMat(color);
      const isStarCross = i % 3 === 0;
      let node;
      if (isStarCross) {
        node = new THREE.Group();
        const vert = new THREE.Mesh(geo.octa, mat);
        vert.scale.set(0.32, 1.45, 0.32);
        const horiz = new THREE.Mesh(geo.octa, mat);
        horiz.scale.set(1.45, 0.32, 0.32);
        const depth = new THREE.Mesh(geo.octa, mat);
        depth.scale.set(0.32, 0.32, 1.45);
        node.add(vert, horiz, depth);
      } else {
        node = new THREE.Mesh(geo.octa, mat);
        node.scale.set(0.82, 1.35, 0.82);
      }

      const angle = (i / total) * Math.PI * 2 + (i % 5) * 0.24;
      const radius = (0.58 + (i % 4) * 0.14) * radiusScale;
      const baseY = ((i * 0.39) % 1.55);
      const baseScale = isStarCross ? 0.112 : 0.078 + (i % 3) * 0.015;
      const speed = (i % 2 === 0 ? 1 : -1) * (0.65 + (i % 5) * 0.18);
      const riseSpeed = 0.42 + (i % 4) * 0.14;
      const twinkleSpeed = 3.2 + (i % 5) * 0.7;
      const phase = i * 0.83;

      node.position.set(Math.cos(angle) * radius, 0.14 + baseY, Math.sin(angle) * radius);
      node.scale.setScalar(baseScale);
      auraGroup.add(node);

      sparkles.push({
        node,
        isStarCross,
        angle,
        radius,
        baseY,
        baseScale,
        speed,
        riseSpeed,
        twinkleSpeed,
        phase,
      });
    }

    targetGroup.add(auraGroup);

    const update = (t) => {
      for (const s of sparkles) {
        const ang = s.angle + t * s.speed;
        const yCycle = (s.baseY + t * s.riseSpeed) % 1.68;
        const yNorm = yCycle / 1.68;
        const envelopeFade = Math.sin(yNorm * Math.PI);
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.phase), 2.2);
        const sc = s.baseScale * (0.25 + 1.05 * pulse) * Math.max(0.15, envelopeFade);
        s.node.position.set(
          Math.cos(ang) * s.radius,
          0.14 + yCycle,
          Math.sin(ang) * s.radius
        );
        if (s.isStarCross) {
          s.node.scale.setScalar(sc);
        } else {
          s.node.scale.set(sc * 0.82, sc * 1.35, sc * 0.82);
        }
        s.node.rotation.y = t * 2.4 + s.phase;
        s.node.rotation.z = Math.sin(t * 1.8 + s.phase) * 0.35;
      }
    };

    update(0.35);
    return { update };
  }

  function attachSupremeLightningAura(targetGroup, opts) {
    const auraGroup = new THREE.Group();
    auraGroup.name = 'supremeLightningAura';

    const baseScale = opts && typeof opts.scale === 'number' ? Math.max(0.75, opts.scale) : 1.0;
    const radiusBase = Math.min(2.6, 0.72 * Math.pow(baseScale, 0.55));
    const heightSpan = Math.min(4.8, 1.45 * Math.pow(baseScale, 0.65));

    const palette = ['#67e8f9', '#c084fc', '#fef08a'];
    const segCount = 6;
    const boltData = [];

    for (let i = 0; i < 4; i++) {
      const positions = new Float32Array((segCount + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0.72,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      auraGroup.add(line);
      boltData.push({
        line,
        geo,
        mat,
        positions,
        baseAngle: (i / 4) * Math.PI * 2 + 0.35,
        phase: i * 1.47,
      });
    }

    targetGroup.add(auraGroup);

    let lastStep = -1;
    const regenerate = (t) => {
      for (let i = 0; i < boltData.length; i++) {
        const b = boltData[i];
        const flicker = Math.sin(t * 9.5 + b.phase);
        b.line.visible = flicker > -0.35;
        b.mat.opacity = 0.38 + Math.max(0, flicker) * 0.45;
        if (!b.line.visible) continue;

        const ang = b.baseAngle + Math.sin(t * 1.9 + b.phase) * 0.45;
        const r = radiusBase * (0.85 + 0.3 * Math.abs(Math.cos(t * 2.7 + b.phase)));
        const yBottom = Math.max(0.08, heightSpan * (0.06 + (i % 2) * 0.14));
        const yTop = heightSpan * (0.72 + ((i + 1) % 2) * 0.24);
        const cx = Math.cos(ang) * r;
        const cz = Math.sin(ang) * r;

        for (let s = 0; s <= segCount; s++) {
          const frac = s / segCount;
          const jitterAmp = s === 0 || s === segCount ? 0.02 : 0.16 * Math.min(1.6, Math.sqrt(baseScale));
          const jx = Math.sin(t * 31 + s * 4.7 + b.phase) * jitterAmp;
          const jy = Math.cos(t * 23 + s * 3.1 + b.phase) * jitterAmp * 0.4;
          const jz = Math.cos(t * 29 + s * 5.3 + b.phase) * jitterAmp;
          const idx3 = s * 3;
          b.positions[idx3] = cx + jx;
          b.positions[idx3 + 1] = yBottom + (yTop - yBottom) * frac + jy;
          b.positions[idx3 + 2] = cz + jz;
        }
        b.geo.attributes.position.needsUpdate = true;
      }
    };

    const update = (t) => {
      const step = Math.floor(t * 12);
      if (step !== lastStep) {
        lastStep = step;
        regenerate(t);
      }
      auraGroup.rotation.y = Math.sin(t * 0.7) * 0.15;
    };

    regenerate(0.4);
    return { update };
  }

  function attachLightHaloAura(targetGroup, opts) {
    const geo = getSharedGeo();
    const scale = opts && typeof opts.scale === 'number' ? Math.max(0.75, opts.scale) : 1.0;
    const auraGroup = new THREE.Group();
    auraGroup.name = 'lightHaloAura';

    const ring = new THREE.Mesh(
      geo.torus,
      new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.62 })
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.scale.setScalar(0.68 * Math.pow(scale, 0.52));
    ring.position.y = 0.08;
    auraGroup.add(ring);

    const motes = [];
    const moteMat = getBasicMat('#fef9c3', 0.85);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo.octa, moteMat);
      m.scale.setScalar(0.055 * Math.pow(scale, 0.4));
      auraGroup.add(m);
      motes.push({
        mesh: m,
        angle: (i / 12) * Math.PI * 2,
        phase: i * 0.62,
        radius: (0.55 + (i % 3) * 0.14) * Math.pow(scale, 0.55),
      });
    }

    targetGroup.add(auraGroup);

    const update = (t) => {
      ring.rotation.z = t * 0.8;
      ring.material.opacity = 0.42 + 0.25 * Math.sin(t * 2.8);
      for (const m of motes) {
        const a = m.angle + t * 0.9;
        const yCycle = (t * 0.55 + m.phase) % 1.45;
        m.mesh.position.set(Math.cos(a) * m.radius, 0.14 + yCycle, Math.sin(a) * m.radius);
        m.mesh.rotation.y = t * 2.5;
      }
    };
    update(0.3);
    return { update };
  }

  root.PokemonBuilder = {
    getSharedGeo,
    getStdMat,
    getTexturedMat,
    getBasicMat,
    makeBlobShadow,
    addPart,
    buildPokemon3D,
    buildPokeball3D,
    buildBerry3D,
    buildRocketBalloon3D,
    attachEdgeOnlyFourStarAura,
    attachShinySparkleAura,
    attachSupremeLightningAura,
    attachLightHaloAura,
  };
})(window);

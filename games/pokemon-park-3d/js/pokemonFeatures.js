// 3D Sculpted Rig Helpers, Organic Tapered Limbs, Glossy Eyes & Sculpted Mouths (pure vanilla JS)
(function (root) {
  const THREE = root.THREE;
  const { getFaceProfile } = root.ParkTextures;

  const featureGeoCache = new Map();
  const featureMatCache = new Map();
  const surfaceRayMeshCache = new WeakMap();
  const raycaster = new THREE.Raycaster();
  const _tmpV1 = new THREE.Vector3();
  const _tmpV2 = new THREE.Vector3();
  const _tmpUp = new THREE.Vector3();
  const _tmpRight = new THREE.Vector3();
  const _tmpMat4 = new THREE.Matrix4();

  function getCachedGeo(key, factory) {
    if (featureGeoCache.has(key)) return featureGeoCache.get(key);
    const g = factory();
    featureGeoCache.set(key, g);
    return g;
  }

  function applySoftRim(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 viewDirRim = normalize(vViewPosition);
        float rimFactor = pow(1.0 - clamp(dot(normalize(normal), viewDirRim), 0.0, 1.0), 2.4);
        gl_FragColor.rgb += gl_FragColor.rgb * rimFactor * 0.14 + vec3(0.022, 0.020, 0.015) * rimFactor;
        #include <dithering_fragment>
        `
      );
    };
    mat.customProgramCacheKey = () => 'pokemon_soft_rim_v4';
  }

  function getGlossEyeMat(color, roughness, emissive, emissiveIntensity) {
    const r = roughness === undefined ? 0.07 : roughness;
    const e = emissive === undefined ? 0x000000 : emissive;
    const ei = emissiveIntensity === undefined ? 0 : emissiveIntensity;
    const key = `eyeGloss|${color}|${r}|${e}|${ei}`;
    if (featureMatCache.has(key)) return featureMatCache.get(key);

    const mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: r,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      envMapIntensity: 0.95,
      emissive: e,
      emissiveIntensity: ei,
    });
    featureMatCache.set(key, mat);
    return mat;
  }

  function getFeatureStdMat(color, roughness, metalness, emissive, emissiveIntensity, envMapIntensity) {
    const r = roughness === undefined ? 0.45 : roughness;
    const m = metalness === undefined ? 0.02 : metalness;
    const e = emissive === undefined ? 0x000000 : emissive;
    const ei = emissiveIntensity === undefined ? 0 : emissiveIntensity;
    const emi = envMapIntensity === undefined ? 0.4 : envMapIntensity;
    const key = `fStd|${color}|${r}|${m}|${e}|${ei}|${emi}`;
    if (featureMatCache.has(key)) return featureMatCache.get(key);

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: r,
      metalness: m,
      emissive: e,
      emissiveIntensity: ei,
      envMapIntensity: emi,
    });
    applySoftRim(mat);
    featureMatCache.set(key, mat);
    return mat;
  }

  // Smooth watertight tapered loft along CatmullRomCurve3 (zero disconnected cylinder seams!)
  function createTaperedTube(points, radii, tubularSegs, radialSegs, opts) {
    const segsT = tubularSegs || 18;
    const segsR = radialSegs || 14;
    const capStart = !opts || opts.capStart !== false;
    const capEnd = !opts || opts.capEnd !== false;
    const vectors = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
    const curve = new THREE.CatmullRomCurve3(vectors);

    const sampleRadius = (u) => {
      if (typeof radii === 'number') return radii;
      if (!Array.isArray(radii) || radii.length === 0) return 0.1;
      if (radii.length === 1) return radii[0];
      const scaled = u * (radii.length - 1);
      const idx = Math.min(radii.length - 2, Math.floor(scaled));
      const frac = scaled - idx;
      const smoothFrac = frac * frac * (3 - 2 * frac);
      return radii[idx] * (1 - smoothFrac) + radii[idx + 1] * smoothFrac;
    };

    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const frames = curve.computeFrenetFrames(segsT, false);
    const P = new THREE.Vector3();
    const N = new THREE.Vector3();
    const B = new THREE.Vector3();
    const vtx = new THREE.Vector3();
    const norm = new THREE.Vector3();

    for (let i = 0; i <= segsT; i++) {
      const u = i / segsT;
      curve.getPointAt(u, P);
      N.copy(frames.normals[i]);
      B.copy(frames.binormals[i]);
      const rad = Math.max(0.002, sampleRadius(u));

      for (let j = 0; j <= segsR; j++) {
        const vFrac = j / segsR;
        const theta = vFrac * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);

        norm.x = cos * N.x + sin * B.x;
        norm.y = cos * N.y + sin * B.y;
        norm.z = cos * N.z + sin * B.z;
        norm.normalize();

        vtx.copy(P).addScaledVector(norm, rad);
        positions.push(vtx.x, vtx.y, vtx.z);
        normals.push(norm.x, norm.y, norm.z);
        uvs.push(u, vFrac);
      }
    }

    const row = segsR + 1;
    for (let i = 0; i < segsT; i++) {
      for (let j = 0; j < segsR; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const addCap = (uPos, tangentFlip) => {
      const idxBase = positions.length / 3;
      const pEnd = curve.getPointAt(uPos);
      const tan = curve.getTangentAt(uPos).normalize();
      if (tangentFlip) tan.negate();
      const rad = Math.max(0.002, sampleRadius(uPos));
      const frameIdx = uPos === 0 ? 0 : segsT;
      N.copy(frames.normals[frameIdx]);
      B.copy(frames.binormals[frameIdx]);

      // Rounded hemispherical end dome (2 rings) so caps look sculpted, never flat-cut
      const tipPos = new THREE.Vector3().copy(pEnd).addScaledVector(tan, rad * 0.72);
      const midRingOff = rad * 0.42;
      const midRingRad = rad * 0.72;

      for (let j = 0; j <= segsR; j++) {
        const theta = (j / segsR) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        norm.set(cos * N.x + sin * B.x, cos * N.y + sin * B.y, cos * N.z + sin * B.z).normalize();
        // Base ring
        vtx.copy(pEnd).addScaledVector(norm, rad);
        positions.push(vtx.x, vtx.y, vtx.z);
        normals.push(norm.x, norm.y, norm.z);
        uvs.push(uPos, j / segsR);
        // Mid dome ring
        vtx.copy(pEnd).addScaledVector(norm, midRingRad).addScaledVector(tan, midRingOff);
        const midN = new THREE.Vector3().copy(norm).multiplyScalar(0.65).addScaledVector(tan, 0.76).normalize();
        positions.push(vtx.x, vtx.y, vtx.z);
        normals.push(midN.x, midN.y, midN.z);
        uvs.push(uPos, j / segsR);
      }
      const tipIdx = positions.length / 3;
      positions.push(tipPos.x, tipPos.y, tipPos.z);
      normals.push(tan.x, tan.y, tan.z);
      uvs.push(uPos, 0.5);

      for (let j = 0; j < segsR; j++) {
        const b0 = idxBase + j * 2;
        const m0 = b0 + 1;
        const b1 = idxBase + (j + 1) * 2;
        const m1 = b1 + 1;
        if (tangentFlip) {
          indices.push(b0, b1, m0, m0, b1, m1, m0, m1, tipIdx);
        } else {
          indices.push(b0, m0, b1, m0, m1, b1, m0, tipIdx, m1);
        }
      }
    };

    if (capStart) addCap(0, true);
    if (capEnd) addCap(1, false);

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return geo;
  }

  // Smooth organic bent arm/leg built with tapered continuous tube + sculpted hand/foot & claws
  function addOrganicLimb(parent, side, upperMat, handMat, clawMat, points, radii, opts) {
    const config = opts || {};
    const limbGeo = createTaperedTube(points, radii, config.tubularSegs || 16, config.radialSegs || 12);
    const limbMesh = new THREE.Mesh(limbGeo, upperMat);
    parent.add(limbMesh);

    const endPt = points[points.length - 1];
    const prevPt = points[points.length - 2];
    const h = endPt.isVector3 ? endPt.clone() : new THREE.Vector3(endPt[0], endPt[1], endPt[2]);
    const p = prevPt.isVector3 ? prevPt.clone() : new THREE.Vector3(prevPt[0], prevPt[1], prevPt[2]);
    const dir = new THREE.Vector3().subVectors(h, p).normalize();
    const rEnd = Array.isArray(radii) ? radii[radii.length - 1] : radii;

    if (handMat && handMat !== upperMat) {
      const palm = new THREE.Mesh(
        getCachedGeo('limbPalmSphere', () => new THREE.SphereGeometry(1, 16, 12)),
        handMat
      );
      palm.position.copy(h);
      palm.scale.set(rEnd * 1.25, rEnd * 1.12, rEnd * 1.25);
      parent.add(palm);
    }

    if (config.withClaws) {
      const clawGeo = getCachedGeo('limbClawCone', () => new THREE.ConeGeometry(0.5, 1, 14, 2));
      const fwd = config.clawDir
        ? new THREE.Vector3(config.clawDir[0], config.clawDir[1], config.clawDir[2]).normalize()
        : dir;
      const upRef = Math.abs(fwd.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      const lat = new THREE.Vector3().crossVectors(upRef, fwd).normalize();
      for (const f of [-1, 0, 1]) {
        const claw = new THREE.Mesh(clawGeo, clawMat);
        claw.position
          .copy(h)
          .addScaledVector(fwd, rEnd * 1.2)
          .addScaledVector(lat, f * rEnd * 0.58 * (side || 1));
        claw.scale.set(rEnd * 0.65, rEnd * 1.65, rEnd * 0.65);
        claw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fwd);
        parent.add(claw);
      }
    }
    return limbMesh;
  }

  // Curved disc/plate geometry gently bent backward along -Z so eyes & patches hug skull surfaces cleanly
  function createCurvedDiscGeo(rx, ry, headCurve) {
    const k = `curvedDisc2|${rx.toFixed(4)}|${ry.toFixed(4)}|${headCurve.toFixed(4)}`;
    return getCachedGeo(k, () => {
      const geo = new THREE.SphereGeometry(1, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
      geo.rotateX(Math.PI * 0.5);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * rx;
        const y = pos.getY(i) * ry;
        const domeZ = pos.getZ(i) * 0.004;
        const curveDrop = (x * x + y * y) * headCurve;
        pos.setXYZ(i, x, y, domeZ - curveDrop);
      }
      geo.computeVertexNormals();
      return geo;
    });
  }

  // Curved almond/fierce/crescent plate built from a 2D shape with surface curvature
  function createCurvedShapeGeo(shape, key, depth, headCurve) {
    return getCachedGeo(key, () => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: depth || 0.004,
        curveSegments: 16,
        bevelEnabled: true,
        bevelThickness: 0.0015,
        bevelSize: 0.0015,
        bevelSegments: 2,
      });
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        pos.setZ(i, z - (x * x + y * y) * (headCurve || 1.1));
      }
      geo.computeVertexNormals();
      return geo;
    });
  }

  function getRayMesh(headGeo) {
    let m = surfaceRayMeshCache.get(headGeo);
    if (!m) {
      m = new THREE.Mesh(headGeo);
      m.updateMatrixWorld(true);
      surfaceRayMeshCache.set(headGeo, m);
    }
    return m;
  }

  // Sample exact surface point & outward normal in local headGroup space for canvas coords (ex, ey)
  function sampleHeadSurface(headGeo, headScale, ex, ey, originY) {
    const sx = headScale[0];
    const sy = headScale[1];
    const sz = headScale[2];
    const theta = ((ex - 256) / 512) * Math.PI * 2;
    const phi = ((128 - ey) / 256) * Math.PI;
    const dirX = Math.sin(theta) * Math.cos(phi);
    const dirY = Math.sin(phi);
    const dirZ = Math.cos(theta) * Math.cos(phi);

    const oY = originY || 0;
    const rayMesh = getRayMesh(headGeo);
    const outside = _tmpV1.set(dirX * 3.2, oY + dirY * 3.2, dirZ * 3.2);
    const inward = _tmpV2.set(-dirX, -dirY, -dirZ).normalize();
    raycaster.set(outside, inward);
    const hits = raycaster.intersectObject(rayMesh, false);

    if (hits && hits.length > 0) {
      const hp = hits[0].point;
      const fn = hits[0].face ? hits[0].face.normal : new THREE.Vector3(dirX, dirY, dirZ);
      const pos = new THREE.Vector3(hp.x * sx, hp.y * sy, hp.z * sz);
      const norm = new THREE.Vector3(fn.x / sx, fn.y / sy, fn.z / sz).normalize();
      return { pos, norm };
    }

    const pos = new THREE.Vector3(dirX * sx, (oY + dirY) * sy, dirZ * sz);
    const norm = new THREE.Vector3(dirX / sx, dirY / sy, dirZ / sz).normalize();
    return { pos, norm };
  }

  function orientToSurfaceNormal(obj, norm) {
    const n = norm.clone().normalize();
    _tmpUp.set(0, 1, 0).addScaledVector(n, -n.y);
    if (_tmpUp.lengthSq() < 1e-4) _tmpUp.set(0, 0, -1).addScaledVector(n, n.z);
    _tmpUp.normalize();
    _tmpRight.crossVectors(_tmpUp, n).normalize();
    _tmpMat4.makeBasis(_tmpRight, _tmpUp, n);
    obj.quaternion.setFromRotationMatrix(_tmpMat4);
  }

  function build3DEyesGroup(species, shiny, natureName, headGeo, headScale, originY) {
    const eyesGroup = new THREE.Group();
    eyesGroup.name = 'eyes';
    const prof = getFaceProfile(species.id);
    const cx = 256;
    const cy = 256 * 0.52; // 133.12
    const irisHex = shiny && species.shinyIris ? species.shinyIris : species.iris;
    const avgRad = (headScale[0] + headScale[1] + headScale[2]) / 3;

    // Convert 512x256 angular sizes into world units around head
    const rxW = (prof.rx / 512) * Math.PI * 2 * headScale[0] * 0.94;
    const ryW = (prof.ry / 256) * Math.PI * headScale[1] * 0.94;
    const headCurve = 0.52 / Math.max(0.24, avgRad);
    const bendAmt = Math.min(rxW, ryW) * 0.36;

    const scleraMat = getGlossEyeMat('#ffffff', 0.12);
    const irisMat = getGlossEyeMat(irisHex, 0.07);
    const pupilMat = getGlossEyeMat('#060910', 0.05);
    const rimMat = getFeatureStdMat('#141e2e', 0.36, 0.04);
    const catchMat = getGlossEyeMat('#ffffff', 0.02, '#ffffff', 0.22);

    const addCatchlight = (parent, x, y, z, r) => {
      const m = new THREE.Mesh(
        getCachedGeo('eyeCatchSphere', () => new THREE.SphereGeometry(1, 10, 8)),
        catchMat
      );
      m.position.set(x, y, z - (x * x + y * y) * headCurve * 0.85);
      m.scale.set(r, r, r * 0.4);
      m.userData.isEyeCatchlight = true;
      parent.add(m);
    };

    const skinColorHex = (() => {
      if (species.id === 'absol') return shiny ? species.shinyAccent : species.accent;
      if (species.id === 'ceruledge') return '#2e2a6b';
      if (species.id === 'piplup') return '#ffffff';
      if (species.id === 'fuecoco') return shiny ? species.shinyDetail : species.detail;
      if (species.id === 'rowlet' || species.id === 'gardevoir') return '#ffffff';
      return shiny ? species.shinyBody : species.body;
    })();
    const lidMat = getFeatureStdMat(skinColorHex, 0.68, 0.0);

    for (const s of [-1, 1]) {
      const sideName = s === -1 ? 'eyeRight' : 'eyeLeft';
      const eyeHolder = new THREE.Group();
      eyeHolder.name = sideName;

      const ex = cx + s * prof.spread;
      const ey = cy + prof.eyeY;
      const surf = sampleHeadSurface(headGeo, headScale, ex, ey, originY);
      eyeHolder.position.copy(surf.pos).addScaledVector(surf.norm, 0.0045);
      orientToSurfaceNormal(eyeHolder, surf.norm);

      const style = prof.style || 'anime';

      if (style === 'dot') {
        // Ditto: crisp protruding glossy dark spheres
        const dotR = Math.max(0.015, avgRad * 0.048);
        const dot = new THREE.Mesh(
          getCachedGeo('dittoDotGeo', () => new THREE.SphereGeometry(1, 14, 12)),
          pupilMat
        );
        dot.scale.set(dotR, dotR, dotR * 0.72);
        dot.position.z = dotR * 0.22;
        dot.userData.eyeRole = 'pupil';
        eyeHolder.add(dot);
        addCatchlight(eyeHolder, -dotR * 0.3, dotR * 0.3, dotR * 0.62, dotR * 0.26);
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'closedLine' || style === 'closedArc') {
        // Snorlax / Cyndaquil: sculpted curved 3D eyelash tube hugging face
        const spanX = rxW * 0.95;
        const arcPts =
          style === 'closedArc'
            ? [
                new THREE.Vector3(-spanX, -ryW * 0.25, -bendAmt * 0.45),
                new THREE.Vector3(0, ryW * 0.48, 0.008),
                new THREE.Vector3(spanX, -ryW * 0.25, -bendAmt * 0.45),
              ]
            : [
                new THREE.Vector3(-spanX, 0.002, -bendAmt * 0.45),
                new THREE.Vector3(0, -ryW * 0.22, 0.008),
                new THREE.Vector3(spanX, 0.002, -bendAmt * 0.45),
              ];
        const arcGeo = createTaperedTube(arcPts, avgRad * 0.018, 12, 8);
        const arcMesh = new THREE.Mesh(arcGeo, rimMat);
        arcMesh.userData.eyeRole = 'rim';
        eyeHolder.add(arcMesh);
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'saucer') {
        // Psyduck: iconic protruding bulging glossy white eye orbs + tiny pinpoint black pupils
        const orbR = Math.max(rxW, ryW) * 0.92;
        const rimRing = new THREE.Mesh(createCurvedDiscGeo(orbR * 1.1, orbR * 1.06, headCurve), rimMat);
        rimRing.position.z = -0.002;
        rimRing.userData.eyeRole = 'rim';
        eyeHolder.add(rimRing);

        const whiteOrb = new THREE.Mesh(
          getCachedGeo('psyOrbGeo', () => new THREE.SphereGeometry(1, 20, 16)),
          scleraMat
        );
        whiteOrb.scale.set(orbR, orbR * 0.94, orbR * 0.64);
        whiteOrb.position.z = orbR * 0.26;
        whiteOrb.userData.eyeRole = 'sclera';
        eyeHolder.add(whiteOrb);

        const dotP = new THREE.Mesh(
          getCachedGeo('psyPupilGeo', () => new THREE.SphereGeometry(1, 12, 10)),
          pupilMat
        );
        dotP.scale.set(orbR * 0.22, orbR * 0.22, orbR * 0.18);
        dotP.position.set(-s * orbR * 0.08, 0, orbR * 0.84);
        dotP.userData.eyeRole = 'pupil';
        eyeHolder.add(dotP);
        addCatchlight(eyeHolder, -orbR * 0.22, orbR * 0.28, orbR * 0.86, orbR * 0.14);
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'scribble') {
        // Mimikyu: crooked dark crayon-scribble oval plates
        eyeHolder.rotateZ(s * -0.14);
        const scribbleMesh = new THREE.Mesh(createCurvedDiscGeo(rxW * 0.94, ryW * 0.94, headCurve), pupilMat);
        scribbleMesh.position.z = 0.003;
        scribbleMesh.userData.eyeRole = 'pupil';
        eyeHolder.add(scribbleMesh);
        for (let k = -1; k <= 1; k++) {
          const barPts = [
            new THREE.Vector3(-rxW * 0.72, k * ryW * 0.38, 0.006),
            new THREE.Vector3(rxW * 0.72, k * ryW * 0.34, 0.006),
          ];
          const bar = new THREE.Mesh(createTaperedTube(barPts, rxW * 0.12, 6, 6), rimMat);
          bar.userData.eyeRole = 'rim';
          eyeHolder.add(bar);
        }
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'visor') {
        // Ceruledge: sleek angular slanted fiery knight visor slits
        eyeHolder.rotateZ(s * 0.22);
        const w = rxW * 1.1;
        const h = ryW * 0.85;
        const visorShape = new THREE.Shape();
        visorShape.moveTo(-w * s, -h * 0.18);
        visorShape.quadraticCurveTo(0, h * 0.56, w * s, h * 0.62);
        visorShape.quadraticCurveTo(w * s * 0.62, -h * 0.34, -w * s * 0.3, -h * 0.52);
        visorShape.closePath();

        const innerShape = new THREE.Shape();
        innerShape.moveTo(-w * 0.68 * s, -h * 0.08);
        innerShape.quadraticCurveTo(0, h * 0.32, w * 0.68 * s, h * 0.36);
        innerShape.quadraticCurveTo(w * 0.42 * s, -h * 0.18, -w * 0.22 * s, -h * 0.28);
        innerShape.closePath();

        const visorCoreMat = getGlossEyeMat('#a5f3fc', 0.04, irisHex, 0.85);
        const visorHaloMat = getGlossEyeMat(irisHex, 0.08, irisHex, 0.58);
        const outer = new THREE.Mesh(
          createCurvedShapeGeo(visorShape, `visorOuter2|${s}|${w.toFixed(3)}|${h.toFixed(3)}|${headCurve.toFixed(2)}`, 0.004, headCurve),
          visorHaloMat
        );
        outer.position.z = 0.004;
        outer.userData.eyeRole = 'iris';
        eyeHolder.add(outer);
        const inner = new THREE.Mesh(
          createCurvedShapeGeo(innerShape, `visorInner2|${s}|${w.toFixed(3)}|${h.toFixed(3)}|${headCurve.toFixed(2)}`, 0.005, headCurve),
          visorCoreMat
        );
        inner.position.z = 0.009;
        inner.userData.eyeRole = 'iris';
        eyeHolder.add(inner);
        addCatchlight(eyeHolder, -s * w * 0.1, h * 0.12, 0.015, w * 0.16);
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'robotLens') {
        // Metagross: recessed dark steel socket + glowing emissive ruby lens
        eyeHolder.rotateZ(s * -0.12);
        const bezel = new THREE.Mesh(createCurvedDiscGeo(rxW * 1.06, ryW * 0.96, headCurve), rimMat);
        bezel.position.z = 0.002;
        bezel.userData.eyeRole = 'rim';
        eyeHolder.add(bezel);
        const rubyMat = getGlossEyeMat('#ef4444', 0.05, '#dc2626', 0.65);
        const lens = new THREE.Mesh(createCurvedDiscGeo(rxW * 0.84, ryW * 0.72, headCurve), rubyMat);
        lens.position.z = 0.007;
        lens.userData.eyeRole = 'iris';
        eyeHolder.add(lens);
        addCatchlight(eyeHolder, -rxW * 0.28, ryW * 0.24, 0.014, rxW * 0.22);
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'gengar') {
        // Gengar: iconic slanted upward-tilted glowing crimson crescent eyes + dark slit pupils
        eyeHolder.rotateZ(s * 0.16);
        const w = rxW * 1.18;
        const h = ryW * 1.05;
        const shape = new THREE.Shape();
        shape.moveTo(-w * s, -h * 0.06);
        shape.lineTo(w * s, h * 0.56);
        shape.quadraticCurveTo(0, -h * 1.04, -w * s, -h * 0.06);
        const rimMesh = new THREE.Mesh(
          createCurvedShapeGeo(shape, `gengarRim3|${s}|${w.toFixed(3)}|${h.toFixed(3)}|${headCurve.toFixed(2)}`, 0.004, headCurve),
          rimMat
        );
        rimMesh.scale.setScalar(1.07);
        rimMesh.position.z = 0.001;
        rimMesh.userData.eyeRole = 'rim';
        eyeHolder.add(rimMesh);

        const gengarEyeMat = getGlossEyeMat(irisHex, 0.07, irisHex, 0.38);
        const sclera = new THREE.Mesh(
          createCurvedShapeGeo(shape, `gengarSclera3|${s}|${w.toFixed(3)}|${h.toFixed(3)}|${headCurve.toFixed(2)}`, 0.005, headCurve),
          gengarEyeMat
        );
        sclera.position.z = 0.005;
        sclera.userData.eyeRole = 'iris';
        eyeHolder.add(sclera);

        const slit = new THREE.Mesh(createCurvedDiscGeo(w * 0.15, h * 0.44, headCurve), pupilMat);
        slit.position.set(0, -h * 0.02, 0.013);
        slit.userData.eyeRole = 'pupil';
        eyeHolder.add(slit);
        addCatchlight(eyeHolder, -w * 0.16, h * 0.16, 0.018, w * 0.13);
        eyesGroup.add(eyeHolder);
        continue;
      }

      if (style === 'button') {
        // Glossy dark button eye (Pikachu, Fuecoco, Mudkip, Rowlet)
        const btn = new THREE.Mesh(createCurvedDiscGeo(rxW * 0.96, ryW * 0.96, headCurve), pupilMat);
        btn.position.z = 0.004;
        btn.userData.eyeRole = 'pupil';
        eyeHolder.add(btn);

        if (species.id === 'fuecoco') {
          const fIris = new THREE.Mesh(createCurvedDiscGeo(rxW * 0.64, ryW * 0.56, headCurve), irisMat);
          fIris.position.set(0, -ryW * 0.08, 0.009);
          fIris.userData.eyeRole = 'iris';
          eyeHolder.add(fIris);
          const fPupil = new THREE.Mesh(createCurvedDiscGeo(rxW * 0.36, ryW * 0.36, headCurve), pupilMat);
          fPupil.position.set(0, -ryW * 0.04, 0.013);
          fPupil.userData.eyeRole = 'pupil';
          eyeHolder.add(fPupil);
        }

        addCatchlight(eyeHolder, -rxW * 0.28, ryW * 0.32, 0.016, rxW * 0.31);
        if (species.id === 'rowlet') {
          addCatchlight(eyeHolder, rxW * 0.26, -ryW * 0.14, 0.015, rxW * 0.15);
        }

        if (natureName === 'Sleepy') {
          const lid = new THREE.Mesh(createCurvedDiscGeo(rxW * 1.05, ryW * 0.52, headCurve), lidMat);
          lid.position.set(0, ryW * 0.42, 0.018);
          eyeHolder.add(lid);
        }
        eyesGroup.add(eyeHolder);
        continue;
      }

      // Standard sculpted 3D Anime / Almond / Fierce eyes with curved sclera, glossy iris, pupil & catchlights
      const isFierce = style === 'fierce';
      const isAlmond = style === 'almond';

      if (isFierce || isAlmond) {
        const shape = new THREE.Shape();
        if (isFierce) {
          shape.moveTo(-rxW * s, ryW * 0.42);
          shape.quadraticCurveTo(0, ryW * 0.72, rxW * s, ryW * 0.9);
          shape.quadraticCurveTo(rxW * s * 1.02, -ryW * 0.54, 0, -ryW * 0.88);
          shape.quadraticCurveTo(-rxW * s * 0.86, -ryW * 0.65, -rxW * s, ryW * 0.42);
        } else {
          shape.moveTo(-rxW * s, ryW * 0.08);
          shape.quadraticCurveTo(0, ryW * 0.96, rxW * s, ryW * 0.32);
          shape.quadraticCurveTo(0, -ryW * 0.94, -rxW * s, ryW * 0.08);
        }
        const rimShapeMesh = new THREE.Mesh(
          createCurvedShapeGeo(shape, `eyeRim2|${style}|${s}|${rxW.toFixed(3)}|${ryW.toFixed(3)}|${headCurve.toFixed(2)}`, 0.003, headCurve),
          rimMat
        );
        rimShapeMesh.scale.setScalar(1.07);
        rimShapeMesh.position.z = 0.001;
        rimShapeMesh.userData.eyeRole = 'rim';
        eyeHolder.add(rimShapeMesh);

        const scleraShapeMesh = new THREE.Mesh(
          createCurvedShapeGeo(shape, `eyeSclera2|${style}|${s}|${rxW.toFixed(3)}|${ryW.toFixed(3)}|${headCurve.toFixed(2)}`, 0.004, headCurve),
          scleraMat
        );
        scleraShapeMesh.position.z = 0.005;
        scleraShapeMesh.userData.eyeRole = 'sclera';
        eyeHolder.add(scleraShapeMesh);
      } else {
        const rimEll = new THREE.Mesh(createCurvedDiscGeo(rxW * 1.07, ryW * 1.07, headCurve), rimMat);
        rimEll.position.z = 0.001;
        rimEll.userData.eyeRole = 'rim';
        eyeHolder.add(rimEll);

        const scleraEll = new THREE.Mesh(createCurvedDiscGeo(rxW, ryW, headCurve), scleraMat);
        scleraEll.position.z = 0.006;
        scleraEll.userData.eyeRole = 'sclera';
        eyeHolder.add(scleraEll);
      }

      const isMeowth = species.id === 'meowth';
      const irisOffX = isMeowth ? -s * rxW * 0.04 : -s * rxW * 0.08 + (natureName === 'Sassy' ? rxW * 0.1 : 0);
      const irisOffY = natureName === 'Sleepy' ? -ryW * 0.12 : -ryW * 0.02;
      const irisRx = rxW * (isMeowth ? 0.46 : isFierce ? 0.62 : 0.72);
      const irisRy = ryW * (isMeowth ? 0.66 : isFierce ? 0.8 : 0.82);

      const irisMesh = new THREE.Mesh(createCurvedDiscGeo(irisRx, irisRy, headCurve), irisMat);
      irisMesh.position.set(irisOffX, irisOffY, 0.011);
      irisMesh.userData.eyeRole = 'iris';
      eyeHolder.add(irisMesh);

      const pupilRx = prof.slit ? irisRx * 0.28 : irisRx * 0.5;
      const pupilRy = prof.slit ? irisRy * 0.8 : irisRy * 0.48;
      const pupilMesh = new THREE.Mesh(createCurvedDiscGeo(pupilRx, pupilRy, headCurve), pupilMat);
      pupilMesh.position.set(irisOffX, irisOffY + (prof.slit ? 0 : ryW * 0.04), 0.015);
      pupilMesh.userData.eyeRole = 'pupil';
      eyeHolder.add(pupilMesh);

      // Dual glossy specular eye highlights
      addCatchlight(eyeHolder, irisOffX - irisRx * 0.28, irisOffY + irisRy * 0.34, 0.02, irisRx * 0.32);
      addCatchlight(eyeHolder, irisOffX + irisRx * 0.28, irisOffY - irisRy * 0.22, 0.019, irisRx * 0.13);

      // Expressive nature/species eyelids & brows
      if (natureName === 'Sleepy' || (natureName === 'Sassy' && s === 1 && !isFierce)) {
        const lidH = natureName === 'Sleepy' ? ryW * 0.52 : ryW * 0.36;
        const lid = new THREE.Mesh(createCurvedDiscGeo(rxW * 1.06, lidH, headCurve), lidMat);
        lid.position.set(0, ryW * 0.56, 0.02);
        eyeHolder.add(lid);
      }

      if (isFierce || natureName === 'Fierce') {
        const browPts = [
          new THREE.Vector3(-rxW * 0.75 * s, ryW * 0.58, 0.019),
          new THREE.Vector3(rxW * 0.78 * s, ryW * 1.02, 0.016),
        ];
        const brow = new THREE.Mesh(createTaperedTube(browPts, avgRad * 0.015, 6, 6), rimMat);
        brow.userData.eyeRole = 'rim';
        eyeHolder.add(brow);
      }

      eyesGroup.add(eyeHolder);
    }

    return eyesGroup;
  }

  function build3DMouthGroup(species, shiny, natureName, headGeo, headScale, originY) {
    const mouthGroup = new THREE.Group();
    mouthGroup.name = 'mouth';
    const prof = getFaceProfile(species.id);
    const mouthType = prof.mouth || 'gentleSmile';
    const avgRad = (headScale[0] + headScale[1] + headScale[2]) / 3;

    // Special 3D nose accents on select mammals (Pikachu, Eevee, Espeon, Absol)
    if (prof.nose === 'triangle' && species.id !== 'arcanine' && species.id !== 'lucario') {
      const noseSurf = sampleHeadSurface(headGeo, headScale, 256, 256 * 0.52 + 7.5, originY);
      const noseHolder = new THREE.Group();
      noseHolder.name = 'nose';
      noseHolder.position.copy(noseSurf.pos).addScaledVector(noseSurf.norm, 0.005);
      orientToSurfaceNormal(noseHolder, noseSurf.norm);
      const noseMesh = new THREE.Mesh(
        getCachedGeo('triNoseGeo', () => new THREE.SphereGeometry(1, 12, 10)),
        getFeatureStdMat('#1e1b18', 0.25, 0.05)
      );
      noseMesh.scale.set(avgRad * 0.042, avgRad * 0.03, avgRad * 0.03);
      noseHolder.add(noseMesh);
      mouthGroup.add(noseHolder);
    }

    if (mouthType === 'none' || mouthType === 'toothJaw') {
      // Beaks / roaring jaws are mounted directly into mouthGroup by species builders
      return mouthGroup;
    }

    const cy = 256 * 0.52;
    const headCurve = 0.52 / Math.max(0.24, avgRad);
    const mouthEy = cy + (species.id === 'gengar' ? 14 : species.id === 'ditto' ? 12 : 23);
    const surf = sampleHeadSurface(headGeo, headScale, 256, mouthEy, originY);
    const anchor = new THREE.Group();
    anchor.position.copy(surf.pos).addScaledVector(surf.norm, 0.005);
    orientToSurfaceNormal(anchor, surf.norm);

    const lipMat = getFeatureStdMat('#1e293b', 0.42, 0.02);
    const cavityMat = getFeatureStdMat('#881337', 0.56, 0.02);
    const tongueMat = getFeatureStdMat('#fb7185', 0.36, 0.02);
    const toothMat = getFeatureStdMat('#ffffff', 0.3, 0.04);

    const tubeR = Math.max(0.0055, avgRad * 0.0155);
    const span = avgRad * 0.16;

    if (mouthType === 'catSmile') {
      const pts = [
        new THREE.Vector3(-span, 0.004, -span * 0.14),
        new THREE.Vector3(-span * 0.5, -span * 0.34, 0.005),
        new THREE.Vector3(0, 0.003, 0.008),
        new THREE.Vector3(span * 0.5, -span * 0.34, 0.005),
        new THREE.Vector3(span, 0.004, -span * 0.14),
      ];
      anchor.add(new THREE.Mesh(createTaperedTube(pts, tubeR, 18, 8), lipMat));
      if (natureName === 'Jolly' || natureName === 'Brave') {
        const tongue = new THREE.Mesh(createCurvedDiscGeo(span * 0.46, span * 0.42, span * 0.16), tongueMat);
        tongue.position.set(0, -span * 0.46, 0.004);
        anchor.add(tongue);
      }
    } else if (mouthType === 'smallSmile' || mouthType === 'gentleSmile' || mouthType === 'serious') {
      const w = mouthType === 'smallSmile' ? span * 0.85 : span * 1.35;
      const dip = mouthType === 'serious' ? span * 0.22 : -span * 0.36;
      const pts = [
        new THREE.Vector3(-w, 0, -w * 0.22),
        new THREE.Vector3(0, dip, 0.007),
        new THREE.Vector3(w, 0, -w * 0.22),
      ];
      anchor.add(new THREE.Mesh(createTaperedTube(pts, tubeR, 14, 8), lipMat));
    } else if (mouthType === 'snorlax') {
      const w = span * 1.25;
      const pts = [
        new THREE.Vector3(-w, 0, -w * 0.2),
        new THREE.Vector3(0, -span * 0.22, 0.006),
        new THREE.Vector3(w, 0, -w * 0.2),
      ];
      anchor.add(new THREE.Mesh(createTaperedTube(pts, tubeR * 1.15, 14, 8), lipMat));
      const fangGeo = getCachedGeo('snorlaxFangGeo', () => new THREE.ConeGeometry(0.5, 1, 10, 2));
      for (const s of [-1, 1]) {
        const fang = new THREE.Mesh(fangGeo, toothMat);
        fang.position.set(s * w * 0.56, span * 0.26, 0.005);
        fang.scale.set(tubeR * 3.0, span * 0.44, tubeR * 2.5);
        anchor.add(fang);
      }
    } else if (mouthType === 'wideSmile' || mouthType === 'happyOpen') {
      const halfW = mouthType === 'wideSmile' ? span * 1.72 : span * 1.15;
      const openH = span * 0.96;
      const shape = new THREE.Shape();
      shape.moveTo(-halfW, openH * 0.1);
      shape.quadraticCurveTo(0, -openH * 0.14, halfW, openH * 0.1);
      shape.quadraticCurveTo(halfW * 0.72, -openH * 0.92, 0, -openH * 0.92);
      shape.quadraticCurveTo(-halfW * 0.72, -openH * 0.92, -halfW, openH * 0.1);
      const cav = new THREE.Mesh(
        createCurvedShapeGeo(shape, `openMouth|${halfW.toFixed(3)}|${openH.toFixed(3)}`, 0.008, 1.3),
        cavityMat
      );
      cav.position.z = 0.001;
      anchor.add(cav);

      const tongue = new THREE.Mesh(createCurvedDiscGeo(halfW * 0.54, openH * 0.36, 0.008), tongueMat);
      tongue.position.set(0, -openH * 0.46, 0.009);
      anchor.add(tongue);

      if (prof.fangs) {
        const fangGeo = getCachedGeo('mouthFangCone', () => new THREE.ConeGeometry(0.5, 1, 10, 2));
        for (const s of [-1, 1]) {
          const fang = new THREE.Mesh(fangGeo, toothMat);
          fang.position.set(s * halfW * 0.56, -openH * 0.12, 0.011);
          fang.rotation.z = Math.PI;
          fang.scale.set(tubeR * 3.0, openH * 0.48, tubeR * 2.4);
          anchor.add(fang);
        }
      }
    } else if (mouthType === 'gengarGrin') {
      const halfW = avgRad * 0.48;
      const depthH = avgRad * 0.26;
      const shape = new THREE.Shape();
      shape.moveTo(-halfW, depthH * 0.36);
      shape.quadraticCurveTo(0, -depthH * 1.18, halfW, depthH * 0.36);
      shape.quadraticCurveTo(0, -depthH * 0.14, -halfW, depthH * 0.36);
      const rim = new THREE.Mesh(
        createCurvedShapeGeo(shape, `gengarGrinRim2|${halfW.toFixed(3)}|${headCurve.toFixed(2)}`, 0.008, headCurve),
        lipMat
      );
      rim.scale.setScalar(1.06);
      rim.position.z = 0.002;
      anchor.add(rim);
      const teeth = new THREE.Mesh(
        createCurvedShapeGeo(shape, `gengarGrinTeeth2|${halfW.toFixed(3)}|${headCurve.toFixed(2)}`, 0.011, headCurve),
        toothMat
      );
      teeth.position.z = 0.005;
      anchor.add(teeth);
      for (let i = -2; i <= 2; i++) {
        const x = i * halfW * 0.31;
        const pts = [
          new THREE.Vector3(x, depthH * 0.1, 0.016 - x * x * headCurve),
          new THREE.Vector3(x, -depthH * 0.46, 0.016 - x * x * headCurve),
        ];
        anchor.add(new THREE.Mesh(createTaperedTube(pts, tubeR * 0.72, 4, 6), lipMat));
      }
    } else if (mouthType === 'zigzag') {
      const w = span * 1.4;
      const h = span * 0.32;
      const pts = [
        new THREE.Vector3(-w, 0, -w * 0.2),
        new THREE.Vector3(-w * 0.5, -h, 0.004),
        new THREE.Vector3(0, h * 0.4, 0.008),
        new THREE.Vector3(w * 0.5, -h, 0.004),
        new THREE.Vector3(w, 0, -w * 0.2),
      ];
      anchor.add(new THREE.Mesh(createTaperedTube(pts, tubeR * 1.1, 16, 8), lipMat));
    }

    mouthGroup.add(anchor);
    return mouthGroup;
  }

  // Ensures every returned Pokémon model has clean named rig containers + userData.rig
  function createRigContainer(speciesId) {
    const rootGroup = new THREE.Group();
    rootGroup.name = `pokemon_${speciesId}`;

    const torso = new THREE.Group();
    torso.name = 'torso';
    const head = new THREE.Group();
    head.name = 'head';
    const arms = new THREE.Group();
    arms.name = 'arms';
    const legs = new THREE.Group();
    legs.name = 'legs';
    const wings = new THREE.Group();
    wings.name = 'wings';
    const tail = new THREE.Group();
    tail.name = 'tail';
    const ears = new THREE.Group();
    ears.name = 'ears';
    const horns = new THREE.Group();
    horns.name = 'horns';

    head.add(ears, horns);
    rootGroup.add(torso, head, arms, legs, wings, tail);

    const rig = {
      root: rootGroup,
      torso,
      head,
      ears,
      horns,
      eyes: null,
      mouth: null,
      arms,
      legs,
      wings,
      tail,
    };
    rootGroup.userData.rig = rig;
    return rig;
  }

  root.PokemonFeatures = {
    getGlossEyeMat,
    getFeatureStdMat,
    createTaperedTube,
    addOrganicLimb,
    sampleHeadSurface,
    build3DEyesGroup,
    build3DMouthGroup,
    createRigContainer,
  };
})(window);

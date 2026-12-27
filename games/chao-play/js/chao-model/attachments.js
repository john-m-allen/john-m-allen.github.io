/* Chao Play — Procedural SA2-Style Animal Parts (16 Animals x 5 Slots), Standalone 3D Animals, Silly Hats, Cup Outfits & Evolution Emotion Ball */
(function (root) {
  'use strict';

  function stdMat(color, roughness, metalness, emissive, emissiveIntensity) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness !== undefined ? roughness : 0.72,
      metalness: metalness !== undefined ? metalness : 0.05,
      emissive: emissive !== undefined ? emissive : 0x000000,
      emissiveIntensity: emissiveIntensity || 0,
    });
  }

  function addEyes(parent, xOff, y, z, radius, spacingColor) {
    var dark = stdMat(spacingColor || 0x161b26, 0.25, 0.05);
    var shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-1, 1].forEach(function (side) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), dark);
      eye.position.set(side * xOff, y, z);
      var sp = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.36, 6, 6), shine);
      sp.position.set(side * xOff - side * radius * 0.2, y + radius * 0.28, z + radius * 0.78);
      parent.add(eye, sp);
    });
  }

  function makeWingPair(color, edgeColor, scale, yOff, zOff, pointed) {
    var g = new THREE.Group();
    var wm = stdMat(color, 0.62, 0.06);
    var em = stdMat(edgeColor, 0.52, 0.12);
    [-1, 1].forEach(function (side) {
      var wg = new THREE.Group();
      wg.position.set(side * 0.18, yOff || 0.06, zOff || -0.06);
      wg.rotation.y = side * -0.36;
      var s = scale || 1;
      var m1 = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.14 * s, 0.036), wm);
      m1.position.set(side * 0.15 * s, 0.06 * s, 0);
      m1.rotation.z = side * 0.35;
      var m2 = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.11 * s, 0.032), em);
      m2.position.set(side * 0.12 * s, -0.04 * s, 0.005);
      m2.rotation.z = side * 0.12;
      wg.add(m1, m2);
      if (pointed) {
        var sp = new THREE.Mesh(new THREE.ConeGeometry(0.034 * s, 0.14 * s, 5), em);
        sp.position.set(side * 0.29 * s, 0.12 * s, 0);
        sp.rotation.z = side * -0.65;
        wg.add(sp);
      }
      g.add(wg);
    });
    return g;
  }

  function makeEars(outerCol, innerCol, shape, scale) {
    var g = new THREE.Group();
    var om = stdMat(outerCol, 0.78);
    var im = stdMat(innerCol, 0.72);
    var s = scale || 1;
    [-1, 1].forEach(function (side) {
      var eg = new THREE.Group();
      if (shape === 'pointed') {
        eg.position.set(side * 0.19, 0.08, 0.0);
        eg.rotation.z = side * -0.28;
        var o = new THREE.Mesh(new THREE.ConeGeometry(0.085 * s, 0.22 * s, 8), om);
        o.position.y = 0.09 * s;
        var inn = new THREE.Mesh(new THREE.ConeGeometry(0.048 * s, 0.14 * s, 6), im);
        inn.position.set(0, 0.08 * s, 0.042 * s);
        eg.add(o, inn);
      } else if (shape === 'floppy') {
        eg.position.set(side * 0.22, 0.06, -0.01);
        eg.rotation.z = side * -0.45;
        var fo = new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * s, 0.16 * s, 6, 8), om);
        fo.position.y = 0.06 * s;
        var fi = new THREE.Mesh(new THREE.CapsuleGeometry(0.03 * s, 0.11 * s, 4, 6), im);
        fi.position.set(0, 0.06 * s, 0.038 * s);
        eg.add(fo, fi);
      } else {
        // round bear/otter/gopher ears
        eg.position.set(side * 0.21, 0.06, 0.0);
        var ro = new THREE.Mesh(new THREE.SphereGeometry(0.085 * s, 9, 8), om);
        ro.scale.set(1, 1, 0.58);
        var ri = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 7, 6), im);
        ri.position.set(0, 0, 0.032 * s);
        eg.add(ro, ri);
      }
      g.add(eg);
    });
    return g;
  }

  function makeRainbowHorn(len) {
    var g = new THREE.Group();
    var cols = [0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff, 0xe040fb];
    var h = len || 0.34;
    for (var i = 0; i < cols.length; i++) {
      var seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055 * (1 - (i + 1) / (cols.length + 0.5)), 0.055 * (1 - i / (cols.length + 0.5)), h / cols.length, 8),
        stdMat(cols[i], 0.28, 0.15, cols[i], 0.25)
      );
      seg.position.y = (i + 0.5) * (h / cols.length);
      g.add(seg);
    }
    return g;
  }

  // ---- Shared Material & Geometry Caches (mobile PWA smoothness) ----
  var _matCache = Object.create(null);
  var _geoCache = Object.create(null);

  function cMat(color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity) {
    var r = roughness !== undefined ? roughness : 0.72;
    var m = metalness !== undefined ? metalness : 0.05;
    var e = emissive !== undefined ? emissive : 0x000000;
    var ei = emissiveIntensity || 0;
    var tr = transparent ? 1 : 0;
    var op = opacity !== undefined ? opacity : 1;
    var k = color + '|' + r.toFixed(2) + '|' + m.toFixed(2) + '|' + e + '|' + ei.toFixed(2) + '|' + tr + '|' + op.toFixed(2);
    if (_matCache[k]) return _matCache[k];
    var mat = new THREE.MeshStandardMaterial({
      color: color,
      roughness: r,
      metalness: m,
      emissive: e,
      emissiveIntensity: ei,
      transparent: Boolean(transparent),
      opacity: op,
    });
    _matCache[k] = mat;
    return mat;
  }

  function cGeo(key, builder) {
    if (_geoCache[key]) return _geoCache[key];
    var g = builder();
    _geoCache[key] = g;
    return g;
  }

  function tagSec(g, obj, type, side, amp, speed, phase) {
    if (!g.userData.secParts) g.userData.secParts = [];
    g.userData.secParts.push({
      obj: obj,
      type: type,
      side: side || 0,
      baseRotX: obj.rotation.x,
      baseRotY: obj.rotation.y,
      baseRotZ: obj.rotation.z,
      amp: amp !== undefined ? amp : 0.14,
      speed: speed !== undefined ? speed : 3.6,
      phase: phase || 0,
    });
  }

  // ---- Composite Geometry Helpers ----
  function makeCurvedTubeGeo(key, pts, rStart, rEnd, tubularSegs, radialSegs) {
    return cGeo(key, function () {
      var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }));
      var segs = tubularSegs || 14;
      var rSegs = radialSegs || 8;
      var geo = new THREE.TubeGeometry(curve, segs, 1, rSegs, false);
      var pos = geo.attributes.position;
      var frames = curve.computeFrenetFrames(segs, false);
      var tmp = new THREE.Vector3();
      var ctr = new THREE.Vector3();
      for (var i = 0; i <= segs; i++) {
        var t = i / segs;
        var rad = rStart + (rEnd - rStart) * t;
        curve.getPointAt(t, ctr);
        for (var j = 0; j <= rSegs; j++) {
          var idx = i * (rSegs + 1) + j;
          tmp.set(pos.getX(idx) - ctr.x, pos.getY(idx) - ctr.y, pos.getZ(idx) - ctr.z);
          // Clamp radial scaling around curve center
          var curLen = tmp.length();
          if (curLen > 1e-5) {
            tmp.multiplyScalar(rad / curLen);
          } else {
            tmp.copy(frames.normals[i]).multiplyScalar(rad);
          }
          pos.setXYZ(idx, ctr.x + tmp.x, ctr.y + tmp.y, ctr.z + tmp.z);
        }
      }
      geo.computeVertexNormals();
      return geo;
    });
  }

  function makeExtrudeGeo(key, pts2d, depth, bevel) {
    return cGeo(key, function () {
      var shape = new THREE.Shape();
      shape.moveTo(pts2d[0][0], pts2d[0][1]);
      for (var i = 1; i < pts2d.length; i++) {
        shape.lineTo(pts2d[i][0], pts2d[i][1]);
      }
      shape.closePath();
      var b = bevel !== undefined ? bevel : 0.012;
      var g = new THREE.ExtrudeGeometry(shape, {
        depth: depth || 0.032,
        bevelEnabled: b > 0,
        bevelThickness: b,
        bevelSize: b * 0.85,
        bevelSegments: 2,
      });
      g.translate(0, 0, -(depth || 0.032) * 0.5);
      g.computeVertexNormals();
      return g;
    });
  }

  function makeLatheFinGeo(key, pts, segs) {
    return cGeo(key, function () {
      var v2 = pts.map(function (p) { return new THREE.Vector2(Math.max(0.002, p[0]), p[1]); });
      var g = new THREE.LatheGeometry(v2, segs || 12);
      g.computeVertexNormals();
      return g;
    });
  }

  function makeSeamCuff(color, radius, tube, roughness, metalness) {
    var mat = cMat(color, roughness !== undefined ? roughness : 0.86, metalness !== undefined ? metalness : 0.02);
    var geo = cGeo('cuff_' + radius.toFixed(3) + '_' + tube.toFixed(3), function () {
      return new THREE.TorusGeometry(radius, tube, 7, 14);
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI * 0.5;
    return mesh;
  }

  function makeRichEarPair(rootGroup, outerCol, innerCol, seamCol, shape, scale) {
    var s = scale || 1;
    var outerMat = cMat(outerCol, 0.86, 0.02);
    var innerMat = cMat(innerCol, 0.78, 0.02);
    var seamMat = cMat(seamCol || outerCol, 0.90, 0.02);

    [-1, 1].forEach(function (side) {
      var eg = new THREE.Group();
      // Shifted UP and BACK on cranium so eyes and hats/eye-holes stay clear!
      if (shape === 'pointed') {
        eg.position.set(side * 0.21, 0.14, -0.06);
        eg.rotation.set(-0.22, side * -0.18, side * -0.34);
        var oGeo = makeExtrudeGeo('ear_pt_out', [[-0.085, -0.04], [0.085, -0.04], [0.062, 0.13], [0.0, 0.29], [-0.062, 0.13]], 0.042, 0.018);
        var iGeo = makeExtrudeGeo('ear_pt_in', [[-0.05, 0.0], [0.05, 0.0], [0.032, 0.11], [0.0, 0.22], [-0.032, 0.11]], 0.028, 0.008);
        var outer = new THREE.Mesh(oGeo, outerMat);
        outer.scale.setScalar(s);
        var inner = new THREE.Mesh(iGeo, innerMat);
        inner.scale.setScalar(s);
        inner.position.set(0, 0.01 * s, 0.026 * s);
        var tuftGeo = cGeo('ear_tuft_sm', function () { return new THREE.SphereGeometry(0.052, 8, 6); });
        var tuft = new THREE.Mesh(tuftGeo, seamMat);
        tuft.scale.set(1.25 * s, 0.72 * s, 0.9 * s);
        tuft.position.set(0, -0.02 * s, 0.01 * s);
        eg.add(outer, inner, tuft);
      } else if (shape === 'unicorn') {
        eg.position.set(side * 0.20, 0.14, -0.07);
        eg.rotation.set(-0.18, side * -0.22, side * -0.30);
        var uOut = new THREE.Mesh(
          makeExtrudeGeo('ear_uni_out', [[-0.075, -0.04], [0.075, -0.04], [0.055, 0.15], [0, 0.30], [-0.055, 0.15]], 0.04, 0.016),
          outerMat
        );
        var uIn = new THREE.Mesh(
          makeExtrudeGeo('ear_uni_in', [[-0.042, 0.01], [0.042, 0.01], [0.026, 0.12], [0, 0.22], [-0.026, 0.12]], 0.025, 0.008),
          innerMat
        );
        uIn.position.set(0, 0, 0.025 * s);
        uOut.scale.setScalar(s); uIn.scale.setScalar(s);
        var baseRing = makeSeamCuff(seamCol || 0xffe082, 0.055 * s, 0.018 * s, 0.85, 0.04);
        baseRing.position.y = -0.02 * s;
        eg.add(uOut, uIn, baseRing);
      } else {
        // Chunky sculpted round/cupped ear (otter, gopher, cheetah)
        eg.position.set(side * 0.22, 0.12, -0.06);
        eg.rotation.set(-0.16, side * -0.22, side * -0.36);
        var rGeo = cGeo('ear_round_shell', function () { return new THREE.SphereGeometry(0.115, 12, 10); });
        var rimGeo = cGeo('ear_round_rim', function () { return new THREE.TorusGeometry(0.088, 0.026, 7, 14); });
        var cupGeo = cGeo('ear_round_cup', function () { return new THREE.SphereGeometry(0.078, 10, 8); });
        var outerR = new THREE.Mesh(rGeo, outerMat);
        outerR.scale.set(1.0 * s, 0.96 * s, 0.56 * s);
        var rim = new THREE.Mesh(rimGeo, outerMat);
        rim.scale.set(s, s, 0.7 * s);
        rim.position.set(0, 0, 0.036 * s);
        var innerR = new THREE.Mesh(cupGeo, innerMat);
        innerR.scale.set(0.95 * s, 0.90 * s, 0.34 * s);
        innerR.position.set(0, 0.0, 0.042 * s);
        var baseR = new THREE.Mesh(cGeo('ear_base_puff', function () { return new THREE.SphereGeometry(0.06, 8, 6); }), seamMat);
        baseR.scale.set(1.1 * s, 0.8 * s, 0.9 * s);
        baseR.position.set(side * -0.03 * s, -0.055 * s, -0.005);
        eg.add(outerR, rim, innerR, baseR);
      }
      rootGroup.add(eg);
      tagSec(rootGroup, eg, 'ear', side, 0.12, 4.2, side > 0 ? 0.6 : 0.0);
    });
  }

  function makeCompositeWingPair(rootGroup, primaryCol, edgeCol, accentCol, style, scale, yOff, zOff) {
    var s = scale || 1;
    var pMat = cMat(primaryCol, style === 'dragon' ? 0.38 : 0.62, style === 'dragon' ? 0.18 : 0.06);
    var eMat = cMat(edgeCol, style === 'phoenix' ? 0.30 : 0.50, style === 'phoenix' ? 0.14 : 0.08, style === 'phoenix' ? edgeCol : 0x000000, style === 'phoenix' ? 0.28 : 0);
    var aMat = cMat(accentCol || edgeCol, style === 'dragon' ? 0.24 : 0.68, style === 'dragon' ? 0.32 : 0.06);

    [-1, 1].forEach(function (side) {
      var wg = new THREE.Group();
      wg.position.set(side * 0.14, yOff !== undefined ? yOff : 0.06, zOff !== undefined ? zOff : -0.14);
      wg.rotation.y = side * -0.44;
      // Chunky mounting socket embedded into torso back
      var cuff = new THREE.Mesh(cGeo('wing_mount_cuff', function () { return new THREE.SphereGeometry(0.078, 9, 8); }), aMat);
      cuff.scale.set(0.95 * s, 1.05 * s, 0.85 * s);
      wg.add(cuff);

      if (style === 'dragon') {
        // Scalloped bat-like membrane + curved leading bone spar & thumb claw
        var sparGeo = makeCurvedTubeGeo('w_drag_spar', [[0, 0, 0], [0.14, 0.14, 0], [0.34, 0.22, -0.02], [0.46, 0.12, -0.03]], 0.038, 0.016, 12, 7);
        var spar = new THREE.Mesh(sparGeo, aMat);
        spar.scale.set(side * s, s, s);
        var memGeo = makeExtrudeGeo('w_drag_mem', [[0, -0.02], [0.13, 0.14], [0.33, 0.21], [0.45, 0.10], [0.34, -0.04], [0.28, -0.14], [0.19, -0.06], [0.12, -0.15], [0.02, -0.08]], 0.022, 0.008);
        var mem = new THREE.Mesh(memGeo, pMat);
        mem.scale.set(side * s, s, s);
        var rib1 = new THREE.Mesh(makeCurvedTubeGeo('w_drag_rib1', [[0.14, 0.14, 0], [0.20, 0.04, 0], [0.19, -0.06, 0]], 0.014, 0.008, 6, 5), aMat);
        var rib2 = new THREE.Mesh(makeCurvedTubeGeo('w_drag_rib2', [[0.32, 0.20, -0.01], [0.33, 0.06, -0.01], [0.28, -0.14, -0.01]], 0.013, 0.007, 6, 5), aMat);
        rib1.scale.set(side * s, s, s); rib2.scale.set(side * s, s, s);
        var thumb = new THREE.Mesh(cGeo('w_drag_claw', function () { return new THREE.ConeGeometry(0.028, 0.11, 6); }), eMat);
        thumb.position.set(side * 0.16 * s, 0.20 * s, 0.01);
        thumb.rotation.z = side * -0.45;
        wg.add(mem, spar, rib1, rib2, thumb);
      } else {
        // Layered fan of 4 sculpted beveled feathers (eagle, cardinal, duck, unicorn, phoenix)
        var featherCount = style === 'duck' ? 3 : 4;
        var fGeo = makeExtrudeGeo(
          style === 'phoenix' ? 'w_feather_flame' : 'w_feather_round',
          style === 'phoenix'
            ? [[0, -0.03], [0.18, 0.05], [0.36, 0.03], [0.46, 0.0], [0.34, -0.04], [0.16, -0.055]]
            : [[0, -0.035], [0.18, 0.048], [0.34, 0.042], [0.41, 0.0], [0.33, -0.048], [0.15, -0.052]],
          0.024,
          0.009
        );
        for (var fi = 0; fi < featherCount; fi++) {
          var fMesh = new THREE.Mesh(fGeo, fi % 2 === 0 ? pMat : eMat);
          var fScale = (1.08 - fi * 0.16) * s;
          fMesh.scale.set(side * fScale, fScale * 0.92, s);
          fMesh.rotation.z = side * (0.48 - fi * 0.30);
          fMesh.position.set(side * 0.02 * s, (0.04 - fi * 0.035) * s, -fi * 0.014);
          wg.add(fMesh);
        }
        // Shoulder covert cap feather
        var covert = new THREE.Mesh(cGeo('w_covert', function () { return new THREE.SphereGeometry(0.11, 9, 7); }), aMat);
        covert.scale.set(1.25 * s, 0.72 * s, 0.55 * s);
        covert.position.set(side * 0.11 * s, 0.05 * s, 0.02);
        covert.rotation.z = side * 0.32;
        wg.add(covert);
      }
      rootGroup.add(wg);
      tagSec(rootGroup, wg, 'wing', side, 0.24, 5.2, side > 0 ? 0.0 : 0.0);
    });
  }

  function makeRainbowHornMesh(len) {
    var g = new THREE.Group();
    var cols = [0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff, 0xe040fb];
    var h = len || 0.38;
    // Gold spiral base socket
    var collar = new THREE.Mesh(cGeo('uni_horn_collar', function () { return new THREE.TorusGeometry(0.068, 0.022, 8, 16); }), cMat(0xffd54f, 0.25, 0.65, 0xffb300, 0.2));
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = -0.01;
    g.add(collar);
    for (var i = 0; i < cols.length; i++) {
      var rBot = 0.066 * (1 - i / (cols.length + 0.6));
      var rTop = 0.066 * (1 - (i + 1) / (cols.length + 0.6));
      var seg = new THREE.Mesh(
        cGeo('rh_seg_' + i, function () { return new THREE.CylinderGeometry(rTop, rBot, h / cols.length + 0.008, 10); }),
        cMat(cols[i], 0.24, 0.22, cols[i], 0.26)
      );
      seg.position.y = (i + 0.5) * (h / cols.length);
      var ridge = new THREE.Mesh(
        cGeo('rh_ridge_' + i, function () { return new THREE.TorusGeometry(rTop + 0.005, 0.009, 5, 12); }),
        cMat(0xffffff, 0.2, 0.35, cols[i], 0.2)
      );
      ridge.rotation.x = Math.PI * 0.5;
      ridge.rotation.y = 0.28;
      ridge.position.y = (i + 1) * (h / cols.length) - 0.006;
      g.add(seg, ridge);
    }
    var tipStar = new THREE.Mesh(cGeo('rh_tip_star', function () { return new THREE.OctahedronGeometry(0.026, 0); }), cMat(0xffffff, 0.18, 0.4, 0xffea00, 0.5));
    tipStar.position.y = h + 0.012;
    g.add(tipStar);
    return g;
  }

  // Builds single-limb hand mesh at arm pivot local origin (arm extends downward along -Y and outward along side*X)
  function buildSingleHandMesh(animalId, side) {
    var hand = new THREE.Group();
    hand.name = 'animal_hand_' + animalId + '_' + (side < 0 ? 'L' : 'R');
    // Embedded around the lower forearm / wrist of the Chao arm
    var anchor = new THREE.Group();
    anchor.position.set(side * 0.095, -0.155, 0.015);
    hand.add(anchor);

    var armPalette = {
      dolphin: [0x29b6f7, 0xe1f5fe, 0x0288d1],
      otter: [0x8d6e63, 0xefebe9, 0x4e342e],
      frog: [0x43a047, 0xc8e6c9, 0x1b5e20],
      mermaid: [0x26c6da, 0xf48fb1, 0xffd54f],
      mole: [0x5d4037, 0xf8bbd0, 0xfff3e0],
      beetle: [0x283593, 0xffca28, 0x1a237e],
      gopher: [0x8d6e63, 0xfff8e1, 0x5d4037],
      dragon: [0x7e57c2, 0xffd54f, 0x4a148c],
      cheetah: [0xffb74d, 0x4e342e, 0xffe0b2],
      pony: [0xf48fb1, 0xffd54f, 0xad1457],
      husky: [0x607d8b, 0xf5f5f5, 0x263238],
      rainbow_unicorn: [0xff80ab, 0x64ffda, 0xffd54f],
      eagle: [0x5d4037, 0xffd54f, 0x3e2723],
      duck: [0xffee58, 0xff8f00, 0xfbc02d],
      cardinal: [0xe53935, 0x212121, 0xb71c1c],
      phoenix: [0xff6d00, 0xffea00, 0xd50000],
      penguin: [0x263238, 0xfff8e1, 0xffb300],
      seal: [0x90a4ae, 0xeceff1, 0x546e7a],
      bear: [0x6d4c41, 0xd7ccc8, 0x3e2723],
      bunny: [0xf8bbd0, 0xffffff, 0xf48fb1],
    };
    var pal = armPalette[animalId] || [0x90a4ae, 0xffffff, 0x546e7a];
    var isWebbed = animalId === 'dolphin' || animalId === 'frog' || animalId === 'mermaid' || animalId === 'duck' || animalId === 'penguin' || animalId === 'seal';
    var isClaw = animalId === 'mole' || animalId === 'dragon' || animalId === 'gopher' || animalId === 'beetle';
    var isHoof = animalId === 'pony' || animalId === 'rainbow_unicorn';
    var isBird = animalId === 'eagle' || animalId === 'cardinal' || animalId === 'phoenix';

    // Chunky wrist cuff seam
    var cuff = makeSeamCuff(pal[1], 0.088, 0.024, animalId === 'beetle' ? 0.28 : 0.80, animalId === 'beetle' ? 0.38 : 0.06);
    cuff.position.set(0, 0.055, 0);
    anchor.add(cuff);

    if (isWebbed) {
      var finGeo = makeExtrudeGeo(
        'hand_web_fin',
        [[-0.06, 0.04], [0.06, 0.04], [0.13, -0.05], [0.08, -0.14], [0.02, -0.11], [-0.02, -0.15], [-0.08, -0.11], [-0.12, -0.05]],
        0.036, 0.012
      );
      var fin = new THREE.Mesh(finGeo, cMat(pal[0], 0.38, 0.10));
      fin.rotation.z = side * 0.28;
      fin.rotation.x = -0.35;
      fin.position.set(side * 0.035, -0.02, 0.02);
      anchor.add(fin);
      if (animalId === 'frog') {
        [-0.07, 0, 0.07].forEach(function (tx) {
          var toeBulb = new THREE.Mesh(cGeo('frog_tip', function () { return new THREE.SphereGeometry(0.032, 7, 6); }), cMat(pal[1], 0.35, 0.08));
          toeBulb.position.set(side * 0.04 + tx, -0.13, 0.06);
          anchor.add(toeBulb);
        });
      }
      if (animalId === 'mermaid') {
        var jewel = new THREE.Mesh(cGeo('mer_wrist_gem', function () { return new THREE.OctahedronGeometry(0.032, 0); }), cMat(pal[2], 0.2, 0.65, pal[2], 0.25));
        jewel.position.set(side * 0.06, 0.055, 0.06);
        anchor.add(jewel);
      }
    } else if (isClaw) {
      var palm = new THREE.Mesh(cGeo('hand_claw_palm', function () { return new THREE.SphereGeometry(0.105, 10, 8); }), cMat(pal[0], animalId === 'beetle' ? 0.26 : 0.78, animalId === 'beetle' ? 0.42 : 0.04));
      palm.scale.set(1.12, 0.92, 1.12);
      palm.position.set(side * 0.025, -0.01, 0.01);
      anchor.add(palm);
      var clawGeo = makeCurvedTubeGeo('hand_claw_tube', [[0, 0, 0], [0, 0.015, 0.055], [0, -0.028, 0.11]], 0.026, 0.006, 7, 6);
      var clawMat = cMat(pal[2], 0.22, 0.28);
      [-1, 0, 1].forEach(function (ti) {
        var cl = new THREE.Mesh(clawGeo, clawMat);
        cl.position.set(side * 0.025 + ti * 0.044, -0.015, 0.05);
        cl.rotation.y = ti * 0.18;
        anchor.add(cl);
      });
    } else if (isHoof) {
      var fetlock = new THREE.Mesh(cGeo('hand_fetlock', function () { return new THREE.CylinderGeometry(0.088, 0.095, 0.08, 10); }), cMat(pal[1], 0.85, 0.02));
      fetlock.position.set(side * 0.02, 0.025, 0);
      var hoofGeo = makeLatheFinGeo('hand_hoof', [[0.001, -0.09], [0.102, -0.09], [0.098, -0.05], [0.082, 0.01], [0.001, 0.01]], 10);
      var hoof = new THREE.Mesh(hoofGeo, cMat(pal[2], 0.28, 0.28));
      hoof.position.set(side * 0.02, -0.01, 0.01);
      anchor.add(fetlock, hoof);
    } else if (isBird) {
      var bracer = new THREE.Mesh(cGeo('hand_bracer', function () { return new THREE.SphereGeometry(0.095, 9, 7); }), cMat(pal[0], 0.65, 0.06));
      bracer.scale.set(1.1, 0.9, 1.0);
      anchor.add(bracer);
      var fGeo = makeExtrudeGeo('hand_wing_tip', [[0, -0.025], [0.09, 0.025], [0.17, 0.0], [0.09, -0.032]], 0.022, 0.007);
      for (var bi = 0; bi < 3; bi++) {
        var bf = new THREE.Mesh(fGeo, cMat(bi === 1 ? pal[1] : pal[0], 0.55, 0.06, animalId === 'phoenix' ? pal[1] : 0x000000, animalId === 'phoenix' ? 0.22 : 0));
        bf.scale.set(side * 1.05, 1.0, 1.0);
        bf.rotation.z = side * (0.28 - bi * 0.36);
        bf.position.set(side * 0.04, -0.01 - bi * 0.02, 0.01 - bi * 0.015);
        anchor.add(bf);
      }
    } else {
      // Chunky padded paw with toe beans (otter, cheetah, husky)
      var paw = new THREE.Mesh(cGeo('hand_paw_base', function () { return new THREE.SphereGeometry(0.105, 10, 8); }), cMat(pal[0], 0.86, 0.02));
      paw.scale.set(1.06, 0.88, 1.15);
      paw.position.set(side * 0.025, -0.01, 0.02);
      var pad = new THREE.Mesh(cGeo('hand_paw_pad', function () { return new THREE.SphereGeometry(0.055, 8, 6); }), cMat(pal[2], 0.58, 0.04));
      pad.scale.set(1.1, 0.9, 0.45);
      pad.position.set(side * 0.025, -0.045, 0.095);
      anchor.add(paw, pad);
      [-0.05, 0, 0.05].forEach(function (ox, idx) {
        var toe = new THREE.Mesh(cGeo('hand_paw_toe', function () { return new THREE.SphereGeometry(0.036, 7, 6); }), cMat(idx === 1 ? pal[1] : pal[0], 0.82, 0.02));
        toe.position.set(side * 0.025 + ox, -0.005, 0.115);
        anchor.add(toe);
      });
    }
    return hand;
  }

  // Builds single-foot mesh at foot pivot local origin (foot extends downward to ~-0.13 and forward to +Z)
  function buildSingleFootMesh(animalId, side) {
    var foot = new THREE.Group();
    foot.name = 'animal_foot_' + animalId + '_' + (side < 0 ? 'L' : 'R');
    var anchor = new THREE.Group();
    anchor.position.set(0, -0.085, 0.055);
    foot.add(anchor);

    var footPalette = {
      dolphin: [0x29b6f7, 0xe1f5fe],
      otter: [0x6d4c41, 0xd7ccc8],
      frog: [0x43a047, 0xc8e6c9],
      mermaid: [0x26c6da, 0xf48fb1],
      mole: [0x5d4037, 0xf8bbd0],
      beetle: [0x283593, 0xffca28],
      gopher: [0x8d6e63, 0xfff8e1],
      dragon: [0x7e57c2, 0xffd54f],
      cheetah: [0xffb74d, 0x4e342e],
      pony: [0xec407a, 0xffd54f],
      husky: [0x546e7a, 0xffffff],
      rainbow_unicorn: [0x64ffda, 0xff80ab],
      eagle: [0xffb300, 0x3e2723],
      duck: [0xff8f00, 0xffee58],
      cardinal: [0xff7043, 0x212121],
      phoenix: [0xffea00, 0xff3d00],
      penguin: [0xffb300, 0xfff8e1],
      bear: [0x6d4c41, 0xd7ccc8],
      bunny: [0xf8bbd0, 0xffffff],
      peacock: [0xffd54f, 0x00897b],
      boar: [0x5d4037, 0xffe0b2],
    };
    var pal = footPalette[animalId] || [0xffb74d, 0xffffff];
    var webbed = animalId === 'dolphin' || animalId === 'duck' || animalId === 'frog' || animalId === 'mermaid' || animalId === 'penguin';
    var hoof = animalId === 'pony' || animalId === 'rainbow_unicorn' || animalId === 'boar';
    var talon = animalId === 'eagle' || animalId === 'cardinal' || animalId === 'phoenix' || animalId === 'peacock';

    // Ankle cuff embedding cleanly into Chao leg
    var cuff = makeSeamCuff(pal[1], 0.092, 0.022, animalId === 'beetle' ? 0.28 : 0.80, animalId === 'beetle' ? 0.35 : 0.05);
    cuff.position.set(0, 0.055, -0.02);
    anchor.add(cuff);

    if (webbed) {
      var wGeo = makeExtrudeGeo('foot_web_pad', [[-0.08, -0.07], [0.08, -0.07], [0.13, 0.09], [0.07, 0.16], [0.02, 0.12], [0, 0.17], [-0.03, 0.12], [-0.08, 0.155], [-0.13, 0.09]], 0.046, 0.014);
      var wm = new THREE.Mesh(wGeo, cMat(pal[0], 0.42, 0.08));
      wm.rotation.x = Math.PI * 0.5;
      wm.rotation.z = side * -0.18;
      wm.position.set(side * 0.01, -0.02, 0.06);
      anchor.add(wm);
      // Web ridges
      [-0.04, 0, 0.04].forEach(function (rx) {
        var ridge = new THREE.Mesh(cGeo('foot_ridge', function () { return new THREE.CapsuleGeometry(0.016, 0.16, 4, 6); }), cMat(pal[1], 0.36, 0.1));
        ridge.rotation.x = Math.PI * 0.5;
        ridge.rotation.z = -rx * 3.0;
        ridge.position.set(rx * 1.4, 0.004, 0.085);
        anchor.add(ridge);
      });
    } else if (hoof) {
      var sock = new THREE.Mesh(cGeo('foot_hoof_sock', function () { return new THREE.CylinderGeometry(0.092, 0.105, 0.07, 10); }), cMat(pal[1], 0.86, 0.02));
      sock.position.set(0, 0.02, 0);
      var hf = new THREE.Mesh(makeLatheFinGeo('foot_hoof_body', [[0.001, -0.06], [0.118, -0.06], [0.112, -0.01], [0.095, 0.035], [0.001, 0.035]], 12), cMat(pal[0], 0.24, 0.32));
      hf.scale.set(1.02, 1.0, 1.18);
      hf.position.set(0, -0.005, 0.02);
      anchor.add(sock, hf);
    } else if (talon) {
      var base = new THREE.Mesh(cGeo('foot_talon_base', function () { return new THREE.SphereGeometry(0.085, 8, 6); }), cMat(pal[0], 0.52, 0.08));
      base.scale.set(1.0, 0.65, 1.15);
      base.position.set(0, -0.015, 0);
      anchor.add(base);
      var tGeo = makeCurvedTubeGeo('foot_talon_toe', [[0, 0, 0], [0, 0.01, 0.10], [0, -0.025, 0.18]], 0.028, 0.009, 7, 6);
      [-0.4, 0, 0.4].forEach(function (ry) {
        var toe = new THREE.Mesh(tGeo, cMat(pal[0], 0.48, 0.08));
        toe.rotation.y = ry;
        toe.position.set(ry * 0.06, -0.018, 0.03);
        var tip = new THREE.Mesh(cGeo('foot_talon_claw', function () { return new THREE.ConeGeometry(0.018, 0.055, 6); }), cMat(pal[1], 0.22, 0.30));
        tip.rotation.x = Math.PI * 0.65;
        tip.position.set(Math.sin(ry) * 0.19, -0.04, 0.21 * Math.cos(ry));
        anchor.add(toe, tip);
      });
    } else {
      // Chunky oversized paw + sculpted toes + optional claws
      var pMat = cMat(pal[0], animalId === 'beetle' ? 0.28 : 0.80, animalId === 'beetle' ? 0.40 : 0.04);
      var baseP = new THREE.Mesh(cGeo('foot_paw_main', function () { return new THREE.SphereGeometry(0.115, 10, 8); }), pMat);
      baseP.scale.set(1.05, 0.68, 1.38);
      baseP.position.set(0, -0.01, 0.03);
      anchor.add(baseP);
      var hasClaw = animalId === 'mole' || animalId === 'dragon' || animalId === 'gopher' || animalId === 'beetle';
      [-0.062, 0, 0.062].forEach(function (tx) {
        var toeP = new THREE.Mesh(cGeo('foot_paw_toe', function () { return new THREE.SphereGeometry(0.046, 8, 6); }), cMat(pal[0], 0.78, 0.04));
        toeP.scale.set(0.95, 0.82, 1.15);
        toeP.position.set(tx, -0.025, 0.155);
        anchor.add(toeP);
        if (hasClaw) {
          var cl = new THREE.Mesh(cGeo('foot_paw_claw', function () { return new THREE.ConeGeometry(0.018, 0.068, 5); }), cMat(pal[1], 0.22, 0.32));
          cl.rotation.x = Math.PI * 0.56;
          cl.position.set(tx, -0.032, 0.215);
          anchor.add(cl);
        }
      });
    }
    return foot;
  }

  // ---- 5 Rig-Parented Anchor Slot Animal Attachments (16 Animals x 5 Slots) ----
  // When `side` is -1 or 1 on `hands`/`feet`, returns single limb-local group anchored at the rig pivot!
  function buildAnimalSlotMesh(slot, animalId, side) {
    if (!animalId) return null;
    var g = new THREE.Group();
    g.name = 'animal_' + slot + '_' + animalId + (side ? (side < 0 ? '_L' : '_R') : '');

    if (slot === 'head') {
      // Mounted to `headSocket` near center of Chao cranium (relative to head pivot!)
      if (animalId === 'dolphin') {
        var dGeo = makeExtrudeGeo('hd_dolphin_fin', [[-0.08, -0.06], [0.06, -0.06], [0.02, 0.12], [-0.12, 0.30], [-0.18, 0.22], [-0.12, 0.06]], 0.055, 0.02);
        var fin = new THREE.Mesh(dGeo, cMat(0x29b6f7, 0.28, 0.14));
        fin.rotation.y = Math.PI * 0.5;
        fin.position.set(0, 0.14, -0.06);
        var base = makeSeamCuff(0xe1f5fe, 0.075, 0.02, 0.36, 0.1);
        base.scale.set(0.65, 1.35, 0.8);
        base.position.set(0, 0.10, -0.06);
        g.add(fin, base);
        tagSec(g, fin, 'fin', 0, 0.10, 3.8, 0);
      } else if (animalId === 'otter') {
        makeRichEarPair(g, 0x8d6e63, 0xefebe9, 0x6d4c41, 'round', 1.15);
      } else if (animalId === 'frog') {
        var fm = cMat(0x43a047, 0.36, 0.10);
        var wm = cMat(0xffffff, 0.22, 0.05);
        var bm = cMat(0x161b26, 0.15, 0.10);
        [-1, 1].forEach(function (s) {
          var bg = new THREE.Group();
          // Seated UP on crown-back corners so they never cover Chao's eyes or hat eye-holes
          bg.position.set(s * 0.17, 0.18, -0.03);
          var stalk = new THREE.Mesh(cGeo('frog_stalk', function () { return new THREE.SphereGeometry(0.115, 12, 10); }), fm);
          var ring = makeSeamCuff(0x81c784, 0.095, 0.022, 0.45, 0.05);
          ring.position.y = -0.06;
          var ey = new THREE.Mesh(cGeo('frog_eye_w', function () { return new THREE.SphereGeometry(0.078, 10, 8); }), wm);
          ey.position.set(0, 0.02, 0.072);
          var pu = new THREE.Mesh(cGeo('frog_pupil', function () { return new THREE.SphereGeometry(0.042, 8, 8); }), bm);
          pu.position.set(0, 0.025, 0.128);
          var gl = new THREE.Mesh(cGeo('frog_glint', function () { return new THREE.SphereGeometry(0.015, 6, 6); }), cMat(0xffffff, 0.1, 0.0, 0xffffff, 0.8));
          gl.position.set(s * -0.015, 0.048, 0.16);
          bg.add(stalk, ring, ey, pu, gl);
          g.add(bg);
          tagSec(g, bg, 'crest', s, 0.09, 3.2, s > 0 ? 0.5 : 0);
        });
      } else if (animalId === 'mermaid') {
        var crownM = cMat(0xffd54f, 0.20, 0.78, 0xffb300, 0.22);
        var shellM = cMat(0xf48fb1, 0.36, 0.14);
        var finM = cMat(0x26c6da, 0.30, 0.18, 0x00acc1, 0.14);
        var band = new THREE.Mesh(cGeo('mer_band', function () { return new THREE.TorusGeometry(0.285, 0.028, 8, 22); }), crownM);
        band.rotation.x = Math.PI * 0.5;
        band.position.set(0, 0.08, -0.01);
        var star = new THREE.Mesh(makeExtrudeGeo('mer_star', [[0, 0.09], [0.026, 0.028], [0.088, 0.026], [0.036, -0.018], [0.056, -0.08], [0, -0.04], [-0.056, -0.08], [-0.036, -0.018], [-0.088, 0.026], [-0.026, 0.028]], 0.024, 0.008), shellM);
        star.position.set(0, 0.145, 0.245);
        g.add(band, star);
        var mFinGeo = makeExtrudeGeo('mer_ear_fin', [[0, -0.04], [0.16, 0.09], [0.22, 0.02], [0.16, -0.05], [0.19, -0.10], [0.02, -0.08]], 0.024, 0.008);
        [-1, 1].forEach(function (s) {
          var mf = new THREE.Mesh(mFinGeo, finM);
          mf.scale.set(s, 1, 1);
          mf.position.set(s * 0.25, 0.06, -0.06);
          mf.rotation.y = s * -0.35;
          g.add(mf);
          tagSec(g, mf, 'ear', s, 0.16, 3.8, s > 0 ? 0.5 : 0);
        });
      } else if (animalId === 'mole') {
        // Miner hard-hat band + glowing headlamp perched cleanly high on crown + cute pink snout star below eyes
        var bandM = cMat(0x5d4037, 0.85, 0.06);
        var helm = new THREE.Mesh(cGeo('mole_helm', function () { return new THREE.CylinderGeometry(0.285, 0.325, 0.10, 18); }), bandM);
        helm.position.set(0, 0.185, -0.01);
        var dome = new THREE.Mesh(cGeo('mole_dome', function () { return new THREE.SphereGeometry(0.285, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55); }), cMat(0x8d6e63, 0.72, 0.08));
        dome.position.set(0, 0.195, -0.01);
        var strap = new THREE.Mesh(cGeo('mole_lamp_ring', function () { return new THREE.TorusGeometry(0.064, 0.016, 7, 14); }), cMat(0xffd54f, 0.28, 0.6));
        strap.position.set(0, 0.235, 0.265);
        var lamp = new THREE.Mesh(cGeo('mole_lamp', function () { return new THREE.SphereGeometry(0.056, 10, 8); }), cMat(0xfff59d, 0.15, 0.1, 0xffeb3b, 0.75));
        lamp.position.set(0, 0.235, 0.282);
        g.add(helm, dome, strap, lamp);
        // Sculpted star-nosed pink whisker cluster sitting below Chao's eye band
        var snout = new THREE.Group();
        snout.position.set(0, -0.145, 0.285);
        var nCore = new THREE.Mesh(cGeo('mole_nose', function () { return new THREE.SphereGeometry(0.062, 10, 8); }), cMat(0xf48fb1, 0.42, 0.04));
        nCore.scale.set(1.15, 0.85, 0.95);
        snout.add(nCore);
        for (var mi = 0; mi < 6; mi++) {
          var ang = (mi / 6) * Math.PI * 2;
          var ray = new THREE.Mesh(cGeo('mole_ray', function () { return new THREE.ConeGeometry(0.016, 0.056, 5); }), cMat(0xf06292, 0.48, 0.02));
          ray.position.set(Math.cos(ang) * 0.052, Math.sin(ang) * 0.038, 0.025);
          ray.rotation.z = ang - Math.PI * 0.5;
          snout.add(ray);
        }
        g.add(snout);
      } else if (animalId === 'beetle') {
        var bMat = cMat(0x283593, 0.20, 0.52);
        var trimM = cMat(0xffca28, 0.26, 0.48);
        var hornGroup = new THREE.Group();
        hornGroup.position.set(0, 0.15, 0.02);
        var baseRing = makeSeamCuff(0xffca28, 0.088, 0.024, 0.28, 0.48);
        hornGroup.add(baseRing);
        var mainGeo = makeCurvedTubeGeo('beetle_horn_main', [[0, -0.02, 0], [0, 0.12, 0.06], [0, 0.26, 0.18], [0, 0.34, 0.28]], 0.068, 0.032, 14, 9);
        var mainH = new THREE.Mesh(mainGeo, bMat);
        hornGroup.add(mainH);
        [-1, 1].forEach(function (s) {
          var prong = new THREE.Mesh(makeCurvedTubeGeo('beetle_prong', [[0, 0, 0], [0.075, 0.055, 0.06], [0.11, 0.12, 0.08]], 0.032, 0.010, 8, 6), trimM);
          prong.scale.set(s, 1, 1);
          prong.position.set(0, 0.28, 0.22);
          hornGroup.add(prong);
        });
        g.add(hornGroup);
        tagSec(g, hornGroup, 'crest', 0, 0.07, 3.0, 0);
      } else if (animalId === 'gopher') {
        makeRichEarPair(g, 0xa1887f, 0xfff8e1, 0x6d4c41, 'round', 1.05);
        var tuftG = new THREE.Group();
        tuftG.position.set(0, 0.19, -0.02);
        [-0.25, 0, 0.25].forEach(function (rz, idx) {
          var t = new THREE.Mesh(cGeo('goph_tuft_' + idx, function () { return new THREE.ConeGeometry(0.055, idx === 1 ? 0.19 : 0.14, 7); }), cMat(idx === 1 ? 0x8d6e63 : 0xa1887f, 0.90, 0.02));
          t.rotation.z = rz; t.rotation.x = -0.18;
          t.position.set(-rz * 0.12, idx === 1 ? 0.07 : 0.04, 0);
          tuftG.add(t);
        });
        g.add(tuftG);
        tagSec(g, tuftG, 'crest', 0, 0.10, 4.0, 0.2);
      } else if (animalId === 'dragon') {
        var dh = cMat(0xffd54f, 0.22, 0.42, 0xffb300, 0.16);
        var dBase = cMat(0x512da8, 0.42, 0.22);
        [-1, 1].forEach(function (s) {
          var hg = new THREE.Group();
          hg.position.set(s * 0.17, 0.14, -0.08);
          var cuff = makeSeamCuff(0x512da8, 0.075, 0.024, 0.42, 0.20);
          cuff.rotation.set(0.35, 0, s * -0.35);
          hg.add(cuff);
          var hGeo = makeCurvedTubeGeo('dragon_horn_c', [[0, -0.04, 0], [0.06, 0.10, -0.06], [0.11, 0.25, -0.14], [0.08, 0.37, -0.08]], 0.072, 0.012, 14, 9);
          var horn = new THREE.Mesh(hGeo, dh);
          horn.scale.set(s, 1, 1);
          hg.add(horn);
          // Scale rings along horn
          [0.08, 0.17, 0.26].forEach(function (hy, idx) {
            var r = new THREE.Mesh(cGeo('dh_ring_' + idx, function () { return new THREE.TorusGeometry(0.056 - idx * 0.012, 0.012, 6, 12); }), dBase);
            r.position.set(s * (0.04 + idx * 0.03), hy, -0.04 - idx * 0.04);
            r.rotation.set(0.95, 0, s * -0.25);
            hg.add(r);
          });
          g.add(hg);
          tagSec(g, hg, 'crest', s, 0.05, 2.8, s > 0 ? 0.4 : 0);
        });
      } else if (animalId === 'cheetah') {
        makeRichEarPair(g, 0xffb74d, 0x4e342e, 0xe65100, 'round', 1.12);
        // Spot crest tuft on crown-back
        var spM = cMat(0x4e342e, 0.88, 0.02);
        [[-0.08, 0.19, -0.06], [0.08, 0.19, -0.06], [0, 0.21, -0.11]].forEach(function (p) {
          var spot = new THREE.Mesh(cGeo('cheetah_spot_hd', function () { return new THREE.SphereGeometry(0.042, 7, 6); }), spM);
          spot.scale.set(1, 0.45, 1.1);
          spot.position.set(p[0], p[1], p[2]);
          g.add(spot);
        });
      } else if (animalId === 'pony') {
        makeRichEarPair(g, 0xf48fb1, 0xfff8e1, 0xec407a, 'unicorn', 1.05);
        // Sculpted curved golden mane wave sweeping up and back
        var maneG = new THREE.Group();
        maneG.position.set(0, 0.14, -0.03);
        var mGeo = makeCurvedTubeGeo('pony_mane', [[0, -0.02, 0.08], [0, 0.13, 0.02], [0, 0.16, -0.14], [0, 0.02, -0.25]], 0.082, 0.042, 12, 8);
        var mane = new THREE.Mesh(mGeo, cMat(0xffd54f, 0.65, 0.05));
        mane.scale.set(1.15, 1.0, 1.0);
        var streak = new THREE.Mesh(mGeo, cMat(0xf48fb1, 0.62, 0.04));
        streak.scale.set(0.65, 1.05, 0.96);
        streak.position.set(0.045, 0.015, -0.01);
        maneG.add(mane, streak);
        g.add(maneG);
        tagSec(g, maneG, 'crest', 0, 0.08, 3.6, 0);
      } else if (animalId === 'husky') {
        makeRichEarPair(g, 0x607d8b, 0xf5f5f5, 0x37474f, 'pointed', 1.24);
      } else if (animalId === 'rainbow_unicorn') {
        makeRichEarPair(g, 0xffffff, 0xff80ab, 0x64ffda, 'unicorn', 1.12);
        var rh = makeRainbowHornMesh(0.40);
        rh.position.set(0, 0.15, 0.10);
        rh.rotation.x = 0.44;
        g.add(rh);
        tagSec(g, rh, 'antenna', 0, 0.07, 3.2, 0);
      } else if (animalId === 'eagle') {
        var crestG = new THREE.Group();
        crestG.position.set(0, 0.15, -0.06);
        var cfGeo = makeExtrudeGeo('eagle_crest_f', [[0, -0.04], [0.06, 0.08], [0.02, 0.24], [-0.04, 0.20], [-0.06, 0.04]], 0.032, 0.01);
        [-0.35, 0, 0.35].forEach(function (rz, idx) {
          var cf = new THREE.Mesh(cfGeo, cMat(idx === 1 ? 0xffffff : 0xefebe9, 0.72, 0.04));
          cf.rotation.set(-0.52, 0, rz);
          cf.position.set(-rz * 0.12, idx === 1 ? 0.02 : -0.01, -Math.abs(rz) * 0.04);
          crestG.add(cf);
        });
        g.add(crestG);
        var beakGeo = makeCurvedTubeGeo('eagle_beak', [[0, 0, -0.02], [0, -0.01, 0.08], [0, -0.055, 0.15]], 0.072, 0.012, 10, 8);
        var beak = new THREE.Mesh(beakGeo, cMat(0xffb300, 0.28, 0.20));
        beak.position.set(0, -0.105, 0.24);
        g.add(beak);
        tagSec(g, crestG, 'crest', 0, 0.09, 3.8, 0);
      } else if (animalId === 'duck') {
        var billGeo = makeExtrudeGeo('duck_bill', [[-0.10, -0.02], [0.10, -0.02], [0.12, 0.08], [0.06, 0.14], [-0.06, 0.14], [-0.12, 0.08]], 0.056, 0.018);
        var bill = new THREE.Mesh(billGeo, cMat(0xff8f00, 0.34, 0.08));
        bill.rotation.x = Math.PI * 0.52;
        bill.position.set(0, -0.145, 0.28);
        g.add(bill);
        var tuftD = new THREE.Group();
        tuftD.position.set(0, 0.19, -0.02);
        [[-0.03, 0.04, 0.35], [0.02, 0.07, -0.18], [0.06, 0.03, -0.52]].forEach(function (tp, idx) {
          var tf = new THREE.Mesh(cGeo('duck_tuft_' + idx, function () { return new THREE.ConeGeometry(0.052, 0.19 - idx * 0.02, 7); }), cMat(0xffee58, 0.65, 0.04));
          tf.position.set(tp[0], tp[1], 0);
          tf.rotation.z = tp[2];
          tuftD.add(tf);
        });
        g.add(tuftD);
        tagSec(g, tuftD, 'crest', 0, 0.14, 4.8, 0);
      } else if (animalId === 'cardinal') {
        var ccG = new THREE.Group();
        ccG.position.set(0, 0.16, -0.05);
        var cGeoF = makeExtrudeGeo('card_crest', [[0, -0.04], [0.065, 0.08], [0.0, 0.32], [-0.065, 0.10]], 0.042, 0.012);
        var cMain = new THREE.Mesh(cGeoF, cMat(0xe53935, 0.62, 0.05));
        cMain.rotation.x = -0.38;
        var cBack = new THREE.Mesh(cGeoF, cMat(0x212121, 0.68, 0.06));
        cBack.scale.set(0.75, 0.78, 0.85);
        cBack.position.set(0, -0.03, -0.05);
        cBack.rotation.x = -0.62;
        ccG.add(cMain, cBack);
        g.add(ccG);
        var cBeak = new THREE.Mesh(cGeo('card_beak', function () { return new THREE.ConeGeometry(0.072, 0.15, 7); }), cMat(0xff7043, 0.32, 0.10));
        cBeak.rotation.x = Math.PI * 0.52;
        cBeak.position.set(0, -0.115, 0.285);
        g.add(cBeak);
        tagSec(g, ccG, 'crest', 0, 0.11, 4.2, 0);
      } else if (animalId === 'phoenix') {
        var phG = new THREE.Group();
        phG.position.set(0, 0.16, -0.04);
        var flameGeo = makeExtrudeGeo('phx_flame', [[0, -0.04], [0.06, 0.08], [0.015, 0.24], [0.05, 0.36], [-0.02, 0.30], [-0.06, 0.12]], 0.036, 0.012);
        var pCols = [0xffea00, 0xff6d00, 0xff3d00];
        [-0.36, 0, 0.36].forEach(function (rz, idx) {
          var fl = new THREE.Mesh(flameGeo, cMat(pCols[idx], 0.26, 0.14, pCols[idx], 0.38));
          fl.scale.setScalar(idx === 1 ? 1.15 : 0.90);
          fl.rotation.set(-0.28, 0, rz);
          fl.position.set(-rz * 0.18, idx === 1 ? 0.03 : 0.0, -Math.abs(rz) * 0.06);
          phG.add(fl);
        });
        g.add(phG);
        tagSec(g, phG, 'crest', 0, 0.13, 5.2, 0);
      } else if (animalId === 'penguin') {
        var pgCap = new THREE.Mesh(cGeo('pg_head_cap', function () { return new THREE.SphereGeometry(0.285, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56); }), cMat(0x263238, 0.55, 0.08));
        pgCap.position.set(0, 0.055, -0.02);
        pgCap.rotation.x = -0.14;
        var pgBeak = new THREE.Mesh(cGeo('pg_beak', function () { return new THREE.ConeGeometry(0.068, 0.15, 7); }), cMat(0xffb300, 0.34, 0.10));
        pgBeak.rotation.x = Math.PI * 0.52;
        pgBeak.position.set(0, -0.125, 0.285);
        var pgTuft = new THREE.Mesh(cGeo('pg_tuft', function () { return new THREE.ConeGeometry(0.045, 0.14, 6); }), cMat(0xfff8e1, 0.72, 0.04));
        pgTuft.position.set(0, 0.28, -0.06);
        pgTuft.rotation.x = -0.45;
        g.add(pgCap, pgBeak, pgTuft);
        tagSec(g, pgTuft, 'crest', 0, 0.08, 3.8, 0);
      } else if (animalId === 'seal') {
        var slCap = new THREE.Mesh(cGeo('sl_cap', function () { return new THREE.SphereGeometry(0.275, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.45); }), cMat(0x90a4ae, 0.42, 0.08));
        slCap.position.set(0, 0.09, -0.02);
        var slMuz = new THREE.Mesh(cGeo('sl_muzzle', function () { return new THREE.SphereGeometry(0.095, 9, 7); }), cMat(0xeceff1, 0.65, 0.04));
        slMuz.scale.set(1.25, 0.68, 0.65);
        slMuz.position.set(0, -0.135, 0.265);
        var slNose = new THREE.Mesh(cGeo('sl_nose', function () { return new THREE.SphereGeometry(0.036, 7, 6); }), cMat(0x263238, 0.25, 0.16));
        slNose.position.set(0, -0.115, 0.325);
        var wMat = cMat(0xffffff, 0.55, 0.04);
        [-1, 1].forEach(function (s) {
          [-0.14, 0.08].forEach(function (rz) {
            var wh = new THREE.Mesh(cGeo('sl_whisk', function () { return new THREE.CylinderGeometry(0.006, 0.005, 0.13, 5); }), wMat);
            wh.rotation.z = Math.PI * 0.5 + s * rz;
            wh.position.set(s * 0.13, -0.14 + rz * 0.12, 0.275);
            g.add(wh);
          });
        });
        g.add(slCap, slMuz, slNose);
      } else if (animalId === 'bear') {
        makeRichEarPair(g, 0x6d4c41, 0xd7ccc8, 0x3e2723, 'round', 1.28);
        var brMuz = new THREE.Mesh(cGeo('br_muzzle', function () { return new THREE.SphereGeometry(0.098, 10, 8); }), cMat(0xd7ccc8, 0.86, 0.02));
        brMuz.scale.set(1.18, 0.78, 0.72);
        brMuz.position.set(0, -0.13, 0.262);
        var brNose = new THREE.Mesh(cGeo('br_nose', function () { return new THREE.SphereGeometry(0.038, 8, 6); }), cMat(0x3e2723, 0.32, 0.12));
        brNose.position.set(0, -0.105, 0.326);
        g.add(brMuz, brNose);
      } else if (animalId === 'bunny') {
        var bEarGeo = makeExtrudeGeo('bunny_ear_out', [[-0.055, -0.02], [0.055, -0.02], [0.078, 0.22], [0.045, 0.42], [0, 0.48], [-0.045, 0.42], [-0.078, 0.22]], 0.038, 0.015);
        var bInGeo = makeExtrudeGeo('bunny_ear_in', [[-0.032, 0.04], [0.032, 0.04], [0.044, 0.24], [0, 0.39], [-0.044, 0.24]], 0.018, 0.008);
        [-1, 1].forEach(function (s) {
          var eg = new THREE.Group();
          eg.position.set(s * 0.145, 0.19, -0.02);
          eg.rotation.set(s > 0 ? 0.08 : -0.06, 0, s * -0.18);
          var outer = new THREE.Mesh(bEarGeo, cMat(0xf8bbd0, 0.82, 0.02));
          var inner = new THREE.Mesh(bInGeo, cMat(0xffffff, 0.88, 0.02));
          inner.position.set(0, 0.01, 0.024);
          var cuffB = makeSeamCuff(0xffffff, 0.068, 0.020, 0.86, 0.02);
          eg.add(cuffB, outer, inner);
          g.add(eg);
          tagSec(g, eg, 'ear', s, 0.16, 4.2, s > 0 ? 0.45 : 0);
        });
      } else if (animalId === 'peacock') {
        var pkG = new THREE.Group();
        pkG.position.set(0, 0.18, -0.02);
        var pkStemM = cMat(0x00695c, 0.48, 0.12);
        var pkGoldM = cMat(0xffd54f, 0.24, 0.45);
        var pkAquaM = cMat(0x4dd0e1, 0.22, 0.35);
        [-0.40, 0, 0.40].forEach(function (rz, idx) {
          var st = new THREE.Mesh(cGeo('pk_stem', function () { return new THREE.CylinderGeometry(0.012, 0.010, 0.24, 6); }), pkStemM);
          st.position.set(-rz * 0.22, 0.11, -0.02);
          st.rotation.z = rz;
          var dot = new THREE.Mesh(cGeo('pk_tip', function () { return new THREE.SphereGeometry(0.044, 8, 7); }), idx === 1 ? pkAquaM : pkGoldM);
          dot.position.set(-rz * 0.46, 0.23, -0.02);
          pkG.add(st, dot);
        });
        g.add(pkG);
        var pkBeak = new THREE.Mesh(cGeo('pk_beak', function () { return new THREE.ConeGeometry(0.056, 0.13, 7); }), pkGoldM);
        pkBeak.rotation.x = Math.PI * 0.52;
        pkBeak.position.set(0, -0.115, 0.28);
        g.add(pkBeak);
        tagSec(g, pkG, 'crest', 0, 0.12, 4.4, 0);
      } else if (animalId === 'boar') {
        makeRichEarPair(g, 0x5d4037, 0xffe0b2, 0x3e2723, 'pointed', 0.92);
        var brSnout = new THREE.Mesh(cGeo('boar_snout', function () { return new THREE.CylinderGeometry(0.072, 0.082, 0.065, 10); }), cMat(0xd7a88e, 0.65, 0.06));
        brSnout.rotation.x = Math.PI * 0.5;
        brSnout.position.set(0, -0.13, 0.295);
        g.add(brSnout);
        var tuskGeo = makeCurvedTubeGeo('boar_tusk', [[0, 0, 0], [0.04, 0.015, 0.05], [0.065, 0.09, 0.06]], 0.024, 0.007, 8, 6);
        var tuskM = cMat(0xffe0b2, 0.28, 0.18);
        [-1, 1].forEach(function (s) {
          var tk = new THREE.Mesh(tuskGeo, tuskM);
          tk.scale.set(s, 1, 1);
          tk.position.set(s * 0.075, -0.16, 0.255);
          g.add(tk);
        });
      }
    } else if (slot === 'body') {
      // Mounted to `limbPivots.body` at torso center (0, 0.35, 0)
      if (animalId === 'dolphin') {
        var dFinGeo = makeExtrudeGeo('body_dol_fin', [[-0.08, -0.06], [0.07, -0.06], [0.01, 0.14], [-0.14, 0.32], [-0.19, 0.24], [-0.11, 0.05]], 0.052, 0.018);
        var df = new THREE.Mesh(dFinGeo, cMat(0x29b6f7, 0.28, 0.14));
        df.rotation.y = Math.PI * 0.5;
        df.rotation.x = -0.35;
        df.position.set(0, 0.04, -0.17);
        var cuff = makeSeamCuff(0xe1f5fe, 0.078, 0.022, 0.35, 0.08);
        cuff.scale.set(0.65, 1.35, 0.85);
        cuff.position.set(0, -0.02, -0.16);
        g.add(df, cuff);
        tagSec(g, df, 'fin', 0, 0.10, 3.6, 0);
      } else if (animalId === 'otter') {
        var vest = new THREE.Mesh(cGeo('body_otter_vest', function () { return new THREE.CylinderGeometry(0.245, 0.295, 0.26, 14); }), cMat(0x8d6e63, 0.88, 0.02));
        vest.position.set(0, -0.02, 0.0);
        var patch = new THREE.Mesh(cGeo('body_otter_patch', function () { return new THREE.SphereGeometry(0.20, 12, 10); }), cMat(0xefebe9, 0.85, 0.02));
        patch.scale.set(0.95, 0.92, 0.65);
        patch.position.set(0, -0.02, 0.16);
        var collar = makeSeamCuff(0xefebe9, 0.245, 0.045, 0.90, 0.02);
        collar.position.set(0, 0.11, 0.0);
        g.add(vest, patch, collar);
      } else if (animalId === 'frog') {
        var belly = new THREE.Mesh(cGeo('body_frog_belly', function () { return new THREE.SphereGeometry(0.23, 12, 10); }), cMat(0xdcedc8, 0.45, 0.06));
        belly.scale.set(1.06, 0.92, 0.62);
        belly.position.set(0, -0.03, 0.16);
        // Glossy dorsal bumps along back
        [-0.08, 0, 0.08].forEach(function (bx, idx) {
          var b = new THREE.Mesh(cGeo('frog_back_bump', function () { return new THREE.SphereGeometry(0.055, 8, 6); }), cMat(0x2e7d32, 0.35, 0.08));
          b.position.set(bx, idx === 1 ? 0.04 : -0.04, -0.20);
          g.add(b);
        });
        g.add(belly);
      } else if (animalId === 'mermaid') {
        var scaleM = cMat(0x26c6da, 0.24, 0.42, 0x00acc1, 0.16);
        var shellM = cMat(0xf48fb1, 0.36, 0.14);
        var goldM = cMat(0xffd54f, 0.22, 0.72);
        var waist = new THREE.Mesh(cGeo('mer_waist', function () { return new THREE.TorusGeometry(0.265, 0.046, 8, 20); }), scaleM);
        waist.rotation.x = Math.PI * 0.5;
        waist.position.set(0, -0.06, 0.0);
        var pearl = new THREE.Mesh(cGeo('mer_pearl', function () { return new THREE.SphereGeometry(0.042, 8, 8); }), cMat(0xffffff, 0.15, 0.2));
        pearl.position.set(0, -0.05, 0.29);
        g.add(waist, pearl);
        var shGeo = makeExtrudeGeo('mer_shell_cup', [[-0.075, -0.045], [0.075, -0.045], [0.09, 0.035], [0.04, 0.075], [0, 0.055], [-0.04, 0.075], [-0.09, 0.035]], 0.028, 0.01);
        [-0.095, 0.095].forEach(function (sx) {
          var s = new THREE.Mesh(shGeo, shellM);
          s.position.set(sx, 0.055, 0.235);
          s.rotation.y = sx > 0 ? 0.35 : -0.35;
          g.add(s);
        });
        var clasp = new THREE.Mesh(cGeo('mer_clasp', function () { return new THREE.OctahedronGeometry(0.036, 0); }), goldM);
        clasp.position.set(0, 0.055, 0.255);
        g.add(clasp);
      } else if (animalId === 'mole') {
        // Miner leather harness + brass buckle (gives mole all 5 slots cleanly!)
        var strapM = cMat(0x5d4037, 0.85, 0.08);
        var brassM = cMat(0xffd54f, 0.28, 0.65);
        var belt = new THREE.Mesh(cGeo('mole_belt', function () { return new THREE.TorusGeometry(0.262, 0.034, 7, 18); }), strapM);
        belt.rotation.x = Math.PI * 0.5;
        belt.position.set(0, -0.03, 0);
        var buckle = new THREE.Mesh(cGeo('mole_buckle', function () { return new THREE.BoxGeometry(0.085, 0.072, 0.035); }), brassM);
        buckle.position.set(0, -0.03, 0.27);
        g.add(belt, buckle);
      } else if (animalId === 'beetle') {
        var elyGeo = makeExtrudeGeo('beetle_elytra', [[-0.02, 0.16], [0.16, 0.12], [0.22, -0.08], [0.13, -0.22], [0.01, -0.18]], 0.085, 0.035);
        var bMat = cMat(0x283593, 0.18, 0.58);
        var goldTrim = cMat(0xffca28, 0.26, 0.52);
        [-1, 1].forEach(function (s) {
          var shell = new THREE.Mesh(elyGeo, bMat);
          shell.scale.set(s, 1, 1);
          shell.position.set(s * 0.02, 0.03, -0.16);
          shell.rotation.y = s * 0.22;
          g.add(shell);
          tagSec(g, shell, 'wing', s, 0.12, 3.0, 0);
        });
        var spine = new THREE.Mesh(cGeo('beetle_spine', function () { return new THREE.CapsuleGeometry(0.028, 0.28, 6, 8); }), goldTrim);
        spine.position.set(0, 0.0, -0.22);
        g.add(spine);
      } else if (animalId === 'gopher') {
        var ruffG = new THREE.Group();
        var furMat = cMat(0xa1887f, 0.92, 0.02);
        for (var gi = 0; gi < 8; gi++) {
          var ga = (gi / 8) * Math.PI * 2;
          var puff = new THREE.Mesh(cGeo('goph_puff', function () { return new THREE.SphereGeometry(0.072, 8, 6); }), furMat);
          puff.position.set(Math.cos(ga) * 0.23, 0.105, Math.sin(ga) * 0.20);
          puff.scale.set(1.15, 0.85, 1.0);
          ruffG.add(puff);
        }
        g.add(ruffG);
      } else if (animalId === 'dragon') {
        makeCompositeWingPair(g, 0x7e57c2, 0xffd54f, 0x4a148c, 'dragon', 1.18, 0.06, -0.16);
      } else if (animalId === 'cheetah') {
        var coat = new THREE.Mesh(cGeo('cheetah_coat', function () { return new THREE.CylinderGeometry(0.245, 0.295, 0.26, 14); }), cMat(0xffb74d, 0.84, 0.02));
        coat.position.set(0, -0.02, 0.0);
        var sm = cMat(0x4e342e, 0.88, 0.02);
        [[-0.14, 0.02, -0.22], [0.14, -0.05, -0.22], [0, 0.05, -0.25], [-0.18, -0.06, 0.12], [0.18, 0.03, 0.12]].forEach(function (p) {
          var sp = new THREE.Mesh(cGeo('cheetah_spot_b', function () { return new THREE.SphereGeometry(0.048, 7, 6); }), sm);
          sp.scale.set(1.0, 0.9, 0.52);
          sp.position.set(p[0], p[1], p[2]);
          g.add(sp);
        });
        g.add(coat);
      } else if (animalId === 'pony') {
        var sadGeo = makeExtrudeGeo('pony_saddle', [[-0.22, -0.09], [0.22, -0.09], [0.24, 0.09], [-0.24, 0.09]], 0.14, 0.024);
        var saddle = new THREE.Mesh(sadGeo, cMat(0xf48fb1, 0.68, 0.06));
        saddle.rotation.x = Math.PI * 0.5;
        saddle.position.set(0, 0.0, -0.02);
        var trim = makeSeamCuff(0xffd54f, 0.255, 0.022, 0.42, 0.25);
        trim.position.set(0, -0.04, 0);
        var starP = new THREE.Mesh(makeExtrudeGeo('pony_star', [[0, 0.06], [0.018, 0.02], [0.058, 0.018], [0.024, -0.012], [0.038, -0.055], [0, -0.028], [-0.038, -0.055], [-0.024, -0.012], [-0.058, 0.018], [-0.018, 0.02]], 0.018, 0.006), cMat(0xffd54f, 0.28, 0.45));
        starP.position.set(0, 0.02, -0.245);
        starP.rotation.y = Math.PI;
        g.add(saddle, trim, starP);
      } else if (animalId === 'husky') {
        var hRuff = new THREE.Group();
        var hm = cMat(0xeceff1, 0.90, 0.02);
        for (var hi = 0; hi < 10; hi++) {
          var ha = (hi / 10) * Math.PI * 2;
          var hp = new THREE.Mesh(cGeo('husky_puff', function () { return new THREE.SphereGeometry(0.082, 9, 7); }), hm);
          hp.position.set(Math.cos(ha) * 0.245, 0.11, Math.sin(ha) * 0.215);
          hp.scale.set(1.15, 0.92, 1.0);
          hRuff.add(hp);
        }
        g.add(hRuff);
      } else if (animalId === 'rainbow_unicorn') {
        makeCompositeWingPair(g, 0xffffff, 0xff80ab, 0x64ffda, 'feather', 1.10, 0.07, -0.15);
      } else if (animalId === 'eagle') {
        makeCompositeWingPair(g, 0x6d4c41, 0xd7ccc8, 0x3e2723, 'feather', 1.24, 0.07, -0.15);
      } else if (animalId === 'duck') {
        makeCompositeWingPair(g, 0xffee58, 0xffca28, 0xff8f00, 'duck', 0.95, 0.03, -0.14);
      } else if (animalId === 'cardinal') {
        makeCompositeWingPair(g, 0xe53935, 0x212121, 0xb71c1c, 'feather', 1.06, 0.05, -0.15);
      } else if (animalId === 'phoenix') {
        makeCompositeWingPair(g, 0xff6d00, 0xffea00, 0xd50000, 'phoenix', 1.32, 0.08, -0.16);
      } else if (animalId === 'penguin') {
        var pgCoat = new THREE.Mesh(cGeo('body_pg_coat', function () { return new THREE.CylinderGeometry(0.245, 0.298, 0.28, 14); }), cMat(0x263238, 0.58, 0.08));
        pgCoat.position.set(0, -0.02, -0.01);
        var pgBelly = new THREE.Mesh(cGeo('body_pg_belly', function () { return new THREE.SphereGeometry(0.215, 12, 10); }), cMat(0xfff8e1, 0.72, 0.02));
        pgBelly.scale.set(0.96, 1.0, 0.62);
        pgBelly.position.set(0, -0.02, 0.165);
        g.add(pgCoat, pgBelly);
      } else if (animalId === 'seal') {
        var slCoat = new THREE.Mesh(cGeo('body_sl_coat', function () { return new THREE.CylinderGeometry(0.248, 0.305, 0.27, 14); }), cMat(0x90a4ae, 0.42, 0.10));
        slCoat.position.set(0, -0.02, 0);
        var slPatch = new THREE.Mesh(cGeo('body_sl_patch', function () { return new THREE.SphereGeometry(0.205, 12, 10); }), cMat(0xeceff1, 0.52, 0.06));
        slPatch.scale.set(0.98, 0.96, 0.62);
        slPatch.position.set(0, -0.02, 0.165);
        var slRing = makeSeamCuff(0xeceff1, 0.246, 0.036, 0.60, 0.04);
        slRing.position.set(0, 0.105, 0);
        g.add(slCoat, slPatch, slRing);
      } else if (animalId === 'bear') {
        var brCoat = new THREE.Mesh(cGeo('body_br_coat', function () { return new THREE.CylinderGeometry(0.26, 0.312, 0.27, 14); }), cMat(0x6d4c41, 0.90, 0.02));
        brCoat.position.set(0, -0.02, 0);
        var brBelly = new THREE.Mesh(cGeo('body_br_belly', function () { return new THREE.SphereGeometry(0.20, 12, 10); }), cMat(0xd7ccc8, 0.90, 0.02));
        brBelly.scale.set(0.96, 0.94, 0.62);
        brBelly.position.set(0, -0.02, 0.175);
        var brCollar = makeSeamCuff(0xd7ccc8, 0.256, 0.042, 0.90, 0.02);
        brCollar.position.set(0, 0.11, 0);
        g.add(brCoat, brBelly, brCollar);
      } else if (animalId === 'peacock') {
        var pkVest = new THREE.Mesh(cGeo('body_pk_vest', function () { return new THREE.CylinderGeometry(0.242, 0.292, 0.25, 14); }), cMat(0x00897b, 0.38, 0.18));
        pkVest.position.set(0, -0.02, 0);
        var pkNeck = makeSeamCuff(0xffd54f, 0.246, 0.028, 0.28, 0.45);
        pkNeck.position.set(0, 0.10, 0);
        makeCompositeWingPair(g, 0x00897b, 0xffd54f, 0x00695c, 'feather', 0.96, 0.05, -0.15);
        g.add(pkVest, pkNeck);
      } else if (animalId === 'boar') {
        var boCoat = new THREE.Mesh(cGeo('body_bo_coat', function () { return new THREE.CylinderGeometry(0.255, 0.308, 0.27, 14); }), cMat(0x5d4037, 0.90, 0.02));
        boCoat.position.set(0, -0.02, 0);
        var boManeG = new THREE.Group();
        [0.09, 0.0, -0.09].forEach(function (by, idx) {
          var bristle = new THREE.Mesh(cGeo('bo_bristle', function () { return new THREE.ConeGeometry(0.05, 0.15, 6); }), cMat(idx === 1 ? 0x3e2723 : 0x4e342e, 0.92, 0.02));
          bristle.position.set(0, by, -0.255);
          bristle.rotation.x = -Math.PI * 0.42;
          boManeG.add(bristle);
        });
        g.add(boCoat, boManeG);
      } else if (animalId === 'bunny') {
        var bnVest = new THREE.Mesh(cGeo('body_bn_vest', function () { return new THREE.CylinderGeometry(0.242, 0.294, 0.25, 14); }), cMat(0xf8bbd0, 0.86, 0.02));
        bnVest.position.set(0, -0.02, 0);
        var bnFluff = new THREE.Mesh(cGeo('body_bn_fluff', function () { return new THREE.SphereGeometry(0.185, 12, 10); }), cMat(0xffffff, 0.92, 0.02));
        bnFluff.scale.set(0.95, 0.88, 0.58);
        bnFluff.position.set(0, 0.01, 0.175);
        var bnCollar = makeSeamCuff(0xffffff, 0.246, 0.040, 0.92, 0.02);
        bnCollar.position.set(0, 0.105, 0);
        g.add(bnVest, bnFluff, bnCollar);
      }
    } else if (slot === 'hands') {
      if (side === -1 || side === 1) {
        return buildSingleHandMesh(animalId, side);
      }
      // Fallback pair mode (non-rigged standalone callers)
      var hL = buildSingleHandMesh(animalId, -1);
      hL.position.set(-0.27, 0.15, 0);
      var hR = buildSingleHandMesh(animalId, 1);
      hR.position.set(0.27, 0.15, 0);
      g.add(hL, hR);
    } else if (slot === 'feet') {
      if (side === -1 || side === 1) {
        return buildSingleFootMesh(animalId, side);
      }
      var fL = buildSingleFootMesh(animalId, -1);
      fL.position.set(-0.14, 0.08, 0);
      var fR = buildSingleFootMesh(animalId, 1);
      fR.position.set(0.14, 0.08, 0);
      g.add(fL, fR);
    } else if (slot === 'tail') {
      // Mounted to `limbPivots.tail` (extends toward -Z from root embedded at z = 0)
      var rootSeam = null;
      if (animalId === 'dolphin' || animalId === 'mermaid') {
        var tc = animalId === 'mermaid' ? 0x26c6da : 0x29b6f7;
        var fc = animalId === 'mermaid' ? 0xf48fb1 : 0xe1f5fe;
        rootSeam = makeSeamCuff(tc, 0.085, 0.025, 0.30, 0.16);
        rootSeam.rotation.x = 0;
        var stemGeo = makeCurvedTubeGeo('tail_dol_stem', [[0, 0, 0.04], [0, -0.02, -0.14], [0, 0.02, -0.32]], 0.088, 0.044, 12, 9);
        var stem = new THREE.Mesh(stemGeo, cMat(tc, 0.28, 0.18));
        var flukeGeo = makeExtrudeGeo('tail_dol_fluke', [[0, -0.04], [0.22, -0.12], [0.30, -0.04], [0.20, 0.09], [0, 0.05], [-0.20, 0.09], [-0.30, -0.04], [-0.22, -0.12]], 0.032, 0.012);
        var fluke = new THREE.Mesh(flukeGeo, cMat(fc, 0.26, 0.22));
        fluke.rotation.x = -Math.PI * 0.42;
        fluke.position.set(0, 0.03, -0.32);
        g.add(rootSeam, stem, fluke);
        tagSec(g, stem, 'tail', 0, 0.18, 4.6, 0);
        tagSec(g, fluke, 'tail', 0, 0.24, 4.6, 0.4);
      } else if (animalId === 'otter' || animalId === 'gopher') {
        var oCol = animalId === 'otter' ? 0x6d4c41 : 0x8d6e63;
        var oGeo = makeCurvedTubeGeo('tail_otter', [[0, 0, 0.04], [0, -0.03, -0.16], [0, 0.01, -0.34], [0, 0.06, -0.44]], 0.092, 0.036, 12, 9);
        var ot = new THREE.Mesh(oGeo, cMat(oCol, 0.88, 0.02));
        ot.scale.set(animalId === 'gopher' ? 1.35 : 1.0, animalId === 'gopher' ? 0.58 : 0.85, 1.0);
        rootSeam = makeSeamCuff(0xefebe9, 0.088, 0.024, 0.90, 0.02);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, ot);
        tagSec(g, ot, 'tail', 0, 0.22, 4.8, 0);
      } else if (animalId === 'mole') {
        var mGeo = makeCurvedTubeGeo('tail_mole', [[0, 0, 0.03], [0, -0.01, -0.10], [0, 0.04, -0.20]], 0.058, 0.018, 10, 8);
        var mt = new THREE.Mesh(mGeo, cMat(0xf48fb1, 0.52, 0.04));
        rootSeam = makeSeamCuff(0x6d4c41, 0.065, 0.022, 0.88, 0.02);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, mt);
        tagSec(g, mt, 'tail', 0, 0.26, 6.2, 0);
      } else if (animalId === 'frog') {
        // Tiny sculpted stub tail bulb for completeness
        var stub = new THREE.Mesh(cGeo('tail_frog_stub', function () { return new THREE.SphereGeometry(0.065, 8, 6); }), cMat(0x43a047, 0.42, 0.08));
        stub.position.set(0, 0.01, -0.06);
        g.add(stub);
      } else if (animalId === 'beetle') {
        // Glossy upturned tail horn/abdomen tip
        var bTail = new THREE.Mesh(makeCurvedTubeGeo('tail_beetle', [[0, 0, 0.04], [0, -0.02, -0.14], [0, 0.08, -0.22]], 0.082, 0.026, 10, 8), cMat(0x283593, 0.20, 0.55));
        g.add(bTail);
        tagSec(g, bTail, 'tail', 0, 0.14, 3.8, 0);
      } else if (animalId === 'dragon') {
        var dMat = cMat(0x7e57c2, 0.42, 0.18);
        var dGold = cMat(0xffd54f, 0.24, 0.48, 0xffb300, 0.18);
        var dGeo = makeCurvedTubeGeo('tail_dragon', [[0, 0, 0.04], [0, -0.02, -0.18], [0, 0.06, -0.36], [0, 0.16, -0.46]], 0.092, 0.024, 14, 9);
        var dt = new THREE.Mesh(dGeo, dMat);
        var spadeGeo = makeExtrudeGeo('tail_drag_spade', [[0, 0.12], [0.09, 0.01], [0.025, -0.08], [0, -0.06], [-0.025, -0.08], [-0.09, 0.01]], 0.028, 0.01);
        var spade = new THREE.Mesh(spadeGeo, dGold);
        spade.position.set(0, 0.19, -0.48);
        spade.rotation.x = -0.95;
        // Dorsal spikes along dragon tail
        [[-0.12, 0.05], [-0.24, 0.07], [-0.36, 0.11]].forEach(function (sp) {
          var spike = new THREE.Mesh(cGeo('drag_tail_spike', function () { return new THREE.ConeGeometry(0.032, 0.085, 5); }), dGold);
          spike.position.set(0, sp[1], sp[0]);
          spike.rotation.x = -0.35;
          g.add(spike);
        });
        rootSeam = makeSeamCuff(0x4a148c, 0.095, 0.025, 0.40, 0.2);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, dt, spade);
        tagSec(g, dt, 'tail', 0, 0.20, 4.2, 0);
      } else if (animalId === 'cheetah') {
        var cGeoT = makeCurvedTubeGeo('tail_cheetah', [[0, 0, 0.04], [0, 0.04, -0.20], [0, 0.14, -0.38], [0, 0.24, -0.46]], 0.056, 0.042, 14, 8);
        var ct = new THREE.Mesh(cGeoT, cMat(0xffb74d, 0.84, 0.02));
        var ringMat = cMat(0x4e342e, 0.88, 0.02);
        [-0.14, -0.28, -0.40].forEach(function (rz, idx) {
          var band = new THREE.Mesh(cGeo('ch_band_' + idx, function () { return new THREE.TorusGeometry(0.052 - idx * 0.004, 0.015, 6, 12); }), ringMat);
          band.position.set(0, 0.04 + idx * 0.08, rz);
          band.rotation.x = 0.52;
          g.add(band);
        });
        var tipC = new THREE.Mesh(cGeo('ch_tip', function () { return new THREE.SphereGeometry(0.062, 8, 7); }), ringMat);
        tipC.position.set(0, 0.25, -0.47);
        g.add(ct, tipC);
        tagSec(g, ct, 'tail', 0, 0.24, 4.6, 0);
      } else if (animalId === 'pony' || animalId === 'rainbow_unicorn') {
        var cols = animalId === 'rainbow_unicorn'
          ? [0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff, 0xe040fb]
          : [0xffd54f, 0xf48fb1, 0xfff176];
        rootSeam = makeSeamCuff(cols[0], 0.072, 0.022, 0.55, 0.08);
        rootSeam.rotation.x = 0;
        g.add(rootSeam);
        var sGeo = makeCurvedTubeGeo('tail_pony_strand', [[0, 0, 0.04], [0, 0.14, -0.16], [0, 0.06, -0.34], [0, -0.10, -0.44]], 0.062, 0.020, 14, 8);
        cols.forEach(function (c, i) {
          var st = new THREE.Mesh(sGeo, cMat(c, 0.48, 0.06));
          var xOff = (i - (cols.length - 1) / 2) * 0.032;
          st.position.set(xOff, 0.03 + Math.abs(xOff) * -0.25, -0.02 - i * 0.008);
          st.rotation.y = -xOff * 3.8;
          g.add(st);
          tagSec(g, st, 'tail', i % 2 === 0 ? 1 : -1, 0.16, 4.0, i * 0.45);
        });
      } else if (animalId === 'husky') {
        var hGeoT = makeCurvedTubeGeo('tail_husky', [[0, 0, 0.04], [0, 0.08, -0.16], [0, 0.28, -0.20], [0, 0.40, -0.06]], 0.088, 0.058, 14, 9);
        var ht = new THREE.Mesh(hGeoT, cMat(0x607d8b, 0.90, 0.02));
        var hTip = new THREE.Mesh(cGeo('husky_tip', function () { return new THREE.SphereGeometry(0.088, 9, 8); }), cMat(0xffffff, 0.90, 0.02));
        hTip.position.set(0, 0.40, -0.05);
        rootSeam = makeSeamCuff(0xeceff1, 0.088, 0.024, 0.92, 0.02);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, ht, hTip);
        tagSec(g, ht, 'tail', 0, 0.26, 5.4, 0);
      } else if (animalId === 'duck') {
        var dktG = new THREE.Group();
        [-0.25, 0, 0.25].forEach(function (rz, idx) {
          var f = new THREE.Mesh(makeExtrudeGeo('tail_duck_f', [[-0.04, 0], [0.04, 0], [0.055, 0.14], [0, 0.22], [-0.055, 0.14]], 0.028, 0.009), cMat(idx === 1 ? 0xffee58 : 0xffca28, 0.60, 0.04));
          f.position.set(-rz * 0.14, 0.03, -0.06);
          f.rotation.set(-0.95, 0, rz);
          dktG.add(f);
        });
        g.add(dktG);
        tagSec(g, dktG, 'tail', 0, 0.22, 6.0, 0);
      } else if (animalId === 'eagle' || animalId === 'cardinal' || animalId === 'phoenix') {
        var fanCols = animalId === 'phoenix'
          ? [0xff3d00, 0xff6d00, 0xffea00, 0xff6d00, 0xff3d00]
          : animalId === 'cardinal'
            ? [0x212121, 0xc62828, 0xe53935, 0xc62828, 0x212121]
            : [0x5d4037, 0x795548, 0xffffff, 0x795548, 0x5d4037];
        var tfGeo = makeExtrudeGeo(
          animalId === 'phoenix' ? 'tail_phx_f' : 'tail_bird_f',
          animalId === 'phoenix'
            ? [[-0.045, 0], [0.045, 0], [0.065, 0.22], [0.02, 0.42], [0, 0.50], [-0.02, 0.42], [-0.065, 0.22]]
            : [[-0.048, 0], [0.048, 0], [0.062, 0.26], [0, 0.36], [-0.062, 0.26]],
          0.024, 0.008
        );
        var fanG = new THREE.Group();
        fanCols.forEach(function (fc, idx) {
          var off = idx - 2;
          var fm = new THREE.Mesh(tfGeo, cMat(fc, animalId === 'phoenix' ? 0.28 : 0.55, 0.08, animalId === 'phoenix' ? fc : 0x000000, animalId === 'phoenix' ? 0.34 : 0));
          fm.scale.setScalar(1.0 - Math.abs(off) * 0.12);
          fm.rotation.set(-0.85, 0, -off * 0.26);
          fm.position.set(off * 0.055, 0.02, -0.06 - (2 - Math.abs(off)) * 0.015);
          fanG.add(fm);
        });
        rootSeam = makeSeamCuff(fanCols[2], 0.072, 0.024, 0.72, 0.04);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, fanG);
        tagSec(g, fanG, 'tail', 0, 0.20, 4.4, 0);
      } else if (animalId === 'penguin') {
        var pgTailGeo = makeExtrudeGeo('tail_pg_stub', [[-0.085, 0], [0.085, 0], [0.048, -0.15], [0, -0.20], [-0.048, -0.15]], 0.046, 0.014);
        var pgTail = new THREE.Mesh(pgTailGeo, cMat(0x263238, 0.58, 0.08));
        pgTail.rotation.x = Math.PI * 0.42;
        pgTail.position.set(0, 0.01, -0.04);
        var pgTailTrim = new THREE.Mesh(cGeo('tail_pg_trim', function () { return new THREE.SphereGeometry(0.048, 8, 6); }), cMat(0xfff8e1, 0.72, 0.02));
        pgTailTrim.scale.set(1.25, 0.55, 0.85);
        pgTailTrim.position.set(0, -0.025, -0.175);
        rootSeam = makeSeamCuff(0xfff8e1, 0.080, 0.020, 0.72, 0.02);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, pgTail, pgTailTrim);
        tagSec(g, pgTail, 'tail', 0, 0.16, 4.8, 0);
      } else if (animalId === 'seal') {
        var slTGeo = makeCurvedTubeGeo('tail_seal', [[0, 0, 0.04], [0, -0.02, -0.15], [0, -0.01, -0.30]], 0.095, 0.048, 10, 8);
        var slT = new THREE.Mesh(slTGeo, cMat(0x90a4ae, 0.40, 0.10));
        var slFluke = makeExtrudeGeo('tail_seal_fluke', [[0, -0.03], [0.18, -0.12], [0.22, -0.04], [0.12, 0.05], [0, 0.01], [-0.12, 0.05], [-0.22, -0.04], [-0.18, -0.12]], 0.030, 0.010);
        var slF = new THREE.Mesh(slFluke, cMat(0x607d8b, 0.42, 0.08));
        slF.rotation.x = -Math.PI * 0.45;
        slF.position.set(0, -0.01, -0.30);
        rootSeam = makeSeamCuff(0xeceff1, 0.088, 0.022, 0.56, 0.04);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, slT, slF);
        tagSec(g, slT, 'tail', 0, 0.18, 4.4, 0);
        tagSec(g, slF, 'tail', 0, 0.22, 4.4, 0.35);
      } else if (animalId === 'bear') {
        var brTail = new THREE.Mesh(cGeo('tail_bear_puff', function () { return new THREE.SphereGeometry(0.105, 10, 8); }), cMat(0x6d4c41, 0.92, 0.02));
        brTail.position.set(0, 0.02, -0.075);
        g.add(brTail);
        tagSec(g, brTail, 'tail', 0, 0.14, 5.2, 0);
      } else if (animalId === 'bunny') {
        var bnTail = new THREE.Mesh(cGeo('tail_bunny_puff', function () { return new THREE.SphereGeometry(0.115, 10, 8); }), cMat(0xffffff, 0.94, 0.02));
        bnTail.position.set(0, 0.02, -0.085);
        var bnRing = makeSeamCuff(0xf8bbd0, 0.082, 0.020, 0.88, 0.02);
        bnRing.rotation.x = 0;
        g.add(bnRing, bnTail);
        tagSec(g, bnTail, 'tail', 0, 0.18, 6.2, 0);
      } else if (animalId === 'peacock') {
        var pkFanG = new THREE.Group();
        var pkFGeo = makeExtrudeGeo('tail_pk_fan_f', [[-0.045, 0], [0.045, 0], [0.085, 0.30], [0.04, 0.46], [0, 0.49], [-0.04, 0.46], [-0.085, 0.30]], 0.022, 0.008);
        var pkMatMain = cMat(0x00897b, 0.36, 0.22);
        var pkEyeOuter = cMat(0xffd54f, 0.24, 0.48);
        var pkEyeInner = cMat(0x26c6da, 0.22, 0.36);
        [-2, -1, 0, 1, 2].forEach(function (off) {
          var fg = new THREE.Group();
          fg.scale.setScalar(1.0 - Math.abs(off) * 0.10);
          fg.rotation.set(-0.62, 0, -off * 0.36);
          fg.position.set(off * 0.055, 0.04, -0.08 - (2 - Math.abs(off)) * 0.012);
          var fm = new THREE.Mesh(pkFGeo, pkMatMain);
          var eyeO = new THREE.Mesh(cGeo('pk_eye_o', function () { return new THREE.SphereGeometry(0.052, 8, 7); }), pkEyeOuter);
          eyeO.scale.set(1.0, 1.15, 0.42);
          eyeO.position.set(0, 0.36, 0.018);
          var eyeI = new THREE.Mesh(cGeo('pk_eye_i', function () { return new THREE.SphereGeometry(0.028, 7, 6); }), pkEyeInner);
          eyeI.scale.set(1.0, 1.15, 0.48);
          eyeI.position.set(0, 0.36, 0.032);
          fg.add(fm, eyeO, eyeI);
          pkFanG.add(fg);
        });
        rootSeam = makeSeamCuff(0xffd54f, 0.080, 0.024, 0.36, 0.32);
        rootSeam.rotation.x = 0;
        g.add(rootSeam, pkFanG);
        tagSec(g, pkFanG, 'tail', 0, 0.16, 3.6, 0);
      } else if (animalId === 'boar') {
        var boGeo = makeCurvedTubeGeo('tail_boar', [[0, 0, 0.03], [0, 0.04, -0.10], [0.04, 0.10, -0.16], [0, 0.16, -0.14]], 0.036, 0.016, 10, 7);
        var boT = new THREE.Mesh(boGeo, cMat(0x5d4037, 0.86, 0.02));
        var boTip = new THREE.Mesh(cGeo('boar_tail_tip', function () { return new THREE.ConeGeometry(0.044, 0.11, 6); }), cMat(0x3e2723, 0.90, 0.02));
        boTip.position.set(0, 0.18, -0.14);
        g.add(boT, boTip);
        tagSec(g, boT, 'tail', 0, 0.24, 5.8, 0);
      }
    }

    return g.children.length > 0 ? g : null;
  }

  // ---- 17 Subtle Helper-Inspired Base Morphs (Uses Chao's OWN skin / tie-dye material!) ----
  var HELPER_MORPH_SPECS = {
    sonic:       { kind: 'sonic',       torsoScale: [1.0, 1.0, 1.0], armScale: 1.0,  legScale: 1.0,  roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    knuckles:    { kind: 'knuckles',    torsoScale: [1.04, 1.0, 1.02], armScale: 1.07, legScale: 1.0, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    tails:       { kind: 'tails',       torsoScale: [0.98, 0.99, 0.99], armScale: 1.0, legScale: 1.0, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    chaos:       { kind: 'chaos',       torsoScale: [1.0, 1.01, 1.0], armScale: 1.0,  legScale: 1.0,  roughness: 0.22, metalness: 0.14, emissive: null, emissiveIntensity: 0 },
    shadow:      { kind: 'shadow',      torsoScale: [1.0, 1.01, 1.0], armScale: 1.0,  legScale: 1.02, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    amy:         { kind: 'amy',         torsoScale: [0.99, 1.0, 1.0], armScale: 0.98, legScale: 1.0,  roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    eggman:      { kind: 'eggman',      torsoScale: [1.08, 0.98, 1.07], armScale: 1.0, legScale: 0.97, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    rouge:       { kind: 'rouge',       torsoScale: [0.96, 1.02, 0.97], armScale: 0.98, legScale: 1.02, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    mighty:      { kind: 'mighty',      torsoScale: [1.05, 1.0, 1.04], armScale: 1.05, legScale: 1.02, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    tikal:       { kind: 'tikal',       torsoScale: [0.98, 1.0, 0.99], armScale: 0.98, legScale: 1.0,  roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    silver:      { kind: 'silver',      torsoScale: [0.99, 1.01, 0.99], armScale: 1.0, legScale: 1.0,  roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    gamma:       { kind: 'gamma',       torsoScale: [1.04, 1.03, 1.04], armScale: 1.04, legScale: 1.03, roughness: 0.42, metalness: 0.16, emissive: null, emissiveIntensity: 0 },
    omega:       { kind: 'omega',       torsoScale: [1.08, 1.02, 1.06], armScale: 1.11, legScale: 1.04, roughness: 0.40, metalness: 0.18, emissive: null, emissiveIntensity: 0 },
    big:         { kind: 'big',         torsoScale: [1.09, 1.02, 1.09], armScale: 1.04, legScale: 1.02, roughness: null, metalness: null, emissive: null, emissiveIntensity: 0 },
    rusty_rose:  { kind: 'rusty_rose',  torsoScale: [0.99, 1.0, 0.99], armScale: 1.0,  legScale: 1.0,  roughness: 0.30, metalness: 0.24, emissive: null, emissiveIntensity: 0 },
    metal_sonic: { kind: 'metal_sonic', torsoScale: [1.0, 1.02, 0.99], armScale: 1.0,  legScale: 1.02, roughness: 0.28, metalness: 0.26, emissive: null, emissiveIntensity: 0 },
    super_sonic: { kind: 'super_sonic', torsoScale: [1.01, 1.02, 1.0], armScale: 1.02, legScale: 1.02, roughness: 0.48, metalness: 0.12, emissive: '#fff176', emissiveIntensity: 0.14 },
  };

  function getHelperMorphSpec(helperId) {
    if (!helperId) return null;
    return HELPER_MORPH_SPECS[helperId] || null;
  }

  // Builds subtle Chao-skin-matched contour ridges on head/body (NEVER blocks eyes, hats/eye holes, medals, belts, or animal parts!)
  function buildHelperMorphGroup(helperId, slot, skinMat) {
    var spec = getHelperMorphSpec(helperId);
    if (!spec || !skinMat) return null;
    var g = new THREE.Group();
    g.name = 'helper_morph_' + helperId + '_' + slot;
    var k = spec.kind;

    function addContour(geo, x, y, z, rx, ry, rz, sx, sy, sz) {
      var m = new THREE.Mesh(geo, skinMat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      if (sx !== undefined) m.scale.set(sx, sy !== undefined ? sy : sx, sz !== undefined ? sz : sx);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.isHelperMorph = true;
      g.add(m);
      return m;
    }

    if (slot === 'head') {
      // Positioned relative to `headSocket` (center of cranium, back is -Z, top is +Y)
      if (k === 'sonic') {
        // Soft swept-back quill contour along back/top of head
        var qGeo = makeCurvedTubeGeo('hm_sonic_q', [[0, 0, 0.04], [0, 0.04, -0.18], [0, -0.04, -0.44]], 0.118, 0.024, 12, 9);
        addContour(qGeo, 0, 0.08, -0.14, -0.16, 0, 0, 1.0, 0.94, 1.08);
        addContour(qGeo, -0.11, 0.01, -0.15, -0.22, -0.28, 0.12, 0.80, 0.74, 0.95);
        addContour(qGeo, 0.11, 0.01, -0.15, -0.22, 0.28, -0.12, 0.80, 0.74, 0.95);
      } else if (k === 'shadow' || k === 'super_sonic') {
        // Subtle upturned swept-back side/rear fin ridges
        var sqGeo = makeCurvedTubeGeo('hm_upturn_q', [[0, 0, 0.04], [0, 0.09, -0.19], [0, 0.18, -0.42]], 0.106, 0.022, 12, 9);
        addContour(sqGeo, 0, 0.10, -0.14, 0.08, 0, 0, 0.96, 0.96, 1.05);
        addContour(sqGeo, -0.13, 0.03, -0.15, 0.10, -0.34, 0.18, 0.80, 0.74, 0.94);
        addContour(sqGeo, 0.13, 0.03, -0.15, 0.10, 0.34, -0.18, 0.80, 0.74, 0.94);
      } else if (k === 'knuckles') {
        // Rounded downward-swept side/back ridge lobes tucked neatly inside hat clearance
        var knGeo = makeCurvedTubeGeo('hm_knux_lobe', [[0, 0.02, 0.02], [0.035, -0.02, -0.09], [0.055, -0.14, -0.11]], 0.064, 0.032, 10, 8);
        [-1, 1].forEach(function (s) {
          addContour(knGeo, s * 0.145, 0.02, -0.04, 0, 0, 0, s, 1, 0.92);
          addContour(knGeo, s * 0.085, 0.0, -0.11, 0.08, s * -0.26, 0, s * 0.82, 0.88, 0.82);
        });
      } else if (k === 'tails') {
        // Gentle brow/tuft flares & slight pointed cheek-side head taper
        var tTuft = makeExtrudeGeo('hm_tails_tuft', [[-0.04, -0.03], [0.04, -0.03], [0.02, 0.11], [-0.02, 0.13]], 0.036, 0.014);
        [-1, 1].forEach(function (s) {
          addContour(tTuft, s * 0.22, -0.06, 0.02, 0.05, s * -0.25, s * -1.18, 0.92, 0.88, 0.9);
          addContour(tTuft, s * 0.18, 0.01, -0.02, 0, s * -0.2, s * -1.02, 0.72, 0.75, 0.85);
        });
        addContour(tTuft, 0, 0.18, 0.04, 0.28, 0, 0.12, 0.82, 0.76, 0.85);
      } else if (k === 'chaos') {
        // Smooth bulbous swept water-crest wave ridge across crown
        var cWave = makeCurvedTubeGeo('hm_chaos_wave', [[0, 0.0, 0.04], [0, 0.11, -0.10], [0, 0.07, -0.26], [0, -0.04, -0.38]], 0.104, 0.036, 12, 10);
        addContour(cWave, 0, 0.08, -0.09, 0, 0, 0, 0.92, 0.96, 1.0);
        var sideRipple = cGeo('hm_chaos_side', function () { return new THREE.SphereGeometry(0.082, 10, 8); });
        addContour(sideRipple, -0.13, 0.06, -0.12, 0, 0, 0, 0.85, 0.65, 1.15);
        addContour(sideRipple, 0.13, 0.06, -0.12, 0, 0, 0, 0.85, 0.65, 1.15);
      } else if (k === 'amy' || k === 'rusty_rose') {
        // Subtle rounded downward bob-like side cheek contours on lower back of head
        var bobGeo = cGeo('hm_amy_bob', function () { return new THREE.SphereGeometry(0.115, 10, 8); });
        [-1, 1].forEach(function (s) {
          addContour(bobGeo, s * 0.18, -0.06, -0.10, 0.2, s * 0.25, s * 0.22, 0.85, 1.18, 0.88);
        });
        addContour(bobGeo, 0, -0.04, -0.18, 0.25, 0, 0, 1.25, 0.92, 0.82);
      } else if (k === 'eggman') {
        // Subtle plush cheek puffs tucked low on lower face sides (never blocking eyes)
        var chk = cGeo('hm_egg_cheek', function () { return new THREE.SphereGeometry(0.085, 9, 7); });
        [-1, 1].forEach(function (s) {
          addContour(chk, s * 0.21, -0.10, 0.06, 0, 0, 0, 1.12, 0.72, 0.92);
        });
      } else if (k === 'rouge') {
        // Subtle tapered upward-angled ear-crest ridges on crown-back
        var rgGeo = makeExtrudeGeo('hm_rouge_crest', [[-0.06, -0.03], [0.06, -0.03], [0, 0.16]], 0.038, 0.015);
        [-1, 1].forEach(function (s) {
          addContour(rgGeo, s * 0.15, 0.16, -0.10, -0.25, s * -0.25, s * -0.35, 1.0, 1.0, 1.0);
        });
      } else if (k === 'tikal') {
        // Delicate swept-back braided side-head lobes tucked behind crown
        var tkGeo = makeCurvedTubeGeo('hm_tikal_lobe', [[0, 0.02, 0.0], [0.04, -0.03, -0.12], [0.05, -0.15, -0.18]], 0.056, 0.028, 9, 7);
        [-1, 1].forEach(function (s) {
          addContour(tkGeo, s * 0.15, 0.04, -0.10, 0, 0, 0, s, 1, 1);
        });
      } else if (k === 'silver') {
        // Subtle gentle forward-swept crown petal flare (high back, clears hats)
        var svGeo = makeExtrudeGeo('hm_silver_petal', [[-0.055, -0.04], [0.055, -0.04], [0.035, 0.15], [0, 0.21], [-0.035, 0.15]], 0.038, 0.015);
        [-0.36, 0, 0.36].forEach(function (rz, idx) {
          addContour(svGeo, -rz * 0.24, 0.14, -0.08, 0.28, 0, rz, idx === 1 ? 1.0 : 0.85, idx === 1 ? 1.0 : 0.88, 0.9);
        });
      } else if (k === 'metal_sonic') {
        // Sharp swept-back aerodynamic crown ridge
        var msGeo = makeExtrudeGeo('hm_metal_fin', [[-0.04, -0.02], [0.04, -0.02], [0.018, 0.16], [0, 0.26], [-0.018, 0.16]], 0.044, 0.012);
        addContour(msGeo, 0, 0.13, -0.10, -0.82, 0, 0, 1.0, 1.0, 1.0);
        addContour(msGeo, -0.12, 0.05, -0.14, -0.95, -0.25, 0.2, 0.8, 0.85, 0.85);
        addContour(msGeo, 0.12, 0.05, -0.14, -0.95, 0.25, -0.2, 0.8, 0.85, 0.85);
      } else if (k === 'big') {
        // Tiny rounded crown-back ear bumps
        var bgGeo = cGeo('hm_big_ear', function () { return new THREE.SphereGeometry(0.072, 8, 7); });
        [-1, 1].forEach(function (s) {
          addContour(bgGeo, s * 0.17, 0.15, -0.09, 0, 0, 0, 1.0, 0.88, 0.72);
        });
      }
    } else if (slot === 'body') {
      if (k === 'mighty') {
        // Smooth rounded armored back ridge bump (shell hint in Chao skin)
        var sh = cGeo('hm_mighty_shell', function () { return new THREE.SphereGeometry(0.18, 12, 10); });
        addContour(sh, 0, 0.02, -0.14, 0.18, 0, 0, 0.96, 1.04, 0.56);
      } else if (k === 'gamma' || k === 'omega') {
        // Subtle squared-off back/shoulder bevel ridge
        var bk = makeExtrudeGeo('hm_bot_ridge', [[-0.14, -0.07], [0.14, -0.07], [0.11, 0.09], [-0.11, 0.09]], 0.075, 0.022);
        addContour(bk, 0, 0.05, -0.16, 0, 0, 0, k === 'omega' ? 1.12 : 0.96, 0.95, 0.85);
      }
    }

    return g.children.length > 0 ? g : null;
  }

  // ---- 16 Standalone Cute 3D Animal Figures (NO Chao! Used for PNG portraits & helper delivery) ----
  function buildStandaloneAnimalMesh(animalId) {
    var g = new THREE.Group();
    g.name = 'standalone_animal_' + animalId;

    if (animalId === 'dolphin') {
      var bodyM = stdMat(0x29b6f7, 0.32, 0.08);
      var bellyM = stdMat(0xe1f5fe, 0.42);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.48, 8, 14), bodyM);
      body.rotation.x = Math.PI * 0.38; body.position.set(0, 0.38, 0.02);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bellyM);
      belly.scale.set(0.9, 1.35, 0.65); belly.position.set(0, 0.32, 0.13);
      var snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), bodyM);
      snout.rotation.x = Math.PI * 0.54; snout.position.set(0, 0.34, 0.46);
      var dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 6), stdMat(0x0288d1, 0.38));
      dorsal.scale.set(0.35, 1, 1.2); dorsal.position.set(0, 0.62, -0.05); dorsal.rotation.x = -0.55;
      [-1, 1].forEach(function (s) {
        var fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.14), bodyM);
        fin.position.set(s * 0.28, 0.26, 0.1); fin.rotation.z = s * -0.45; fin.rotation.y = s * -0.3;
        var fluke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.15), stdMat(0x4fc3f7, 0.38));
        fluke.position.set(s * 0.12, 0.18, -0.46); fluke.rotation.y = s * 0.45;
        g.add(fin, fluke);
      });
      // Side-facing glossy eyes clearly outside head curve!
      [-1, 1].forEach(function (s) {
        var ey = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), stdMat(0x161b26, 0.2));
        ey.position.set(s * 0.225, 0.48, 0.26);
        var sp = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        sp.position.set(s * 0.258, 0.5, 0.28);
        g.add(ey, sp);
      });
      g.add(body, belly, snout, dorsal);
    } else if (animalId === 'otter') {
      var br = stdMat(0x8d6e63, 0.8);
      var cr = stdMat(0xefebe9, 0.8);
      var noseM = stdMat(0x3e2723, 0.4);
      var torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 8, 12), br);
      torso.position.set(0, 0.34, 0);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), cr);
      belly.scale.set(1, 1.22, 0.62); belly.position.set(0, 0.32, 0.15);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), br);
      head.scale.set(1.12, 0.92, 0.95); head.position.set(0, 0.64, 0.06);
      var muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), cr);
      muzzle.scale.set(1.2, 0.78, 0.78); muzzle.position.set(0, 0.59, 0.23);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), noseM);
      nose.position.set(0, 0.61, 0.31);
      var ears = makeEars(0x6d4c41, 0xefebe9, 'round', 0.75);
      ears.position.set(0, 0.72, 0.04);
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 6, 8), stdMat(0x6d4c41, 0.84));
      tail.rotation.x = 1.15; tail.position.set(0, 0.16, -0.28);
      [-1, 1].forEach(function (s) {
        var arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 6, 8), br);
        arm.position.set(s * 0.2, 0.4, 0.12); arm.rotation.z = s * 0.45; arm.rotation.x = -0.5;
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), stdMat(0x6d4c41, 0.8));
        ft.scale.set(1, 0.55, 1.35); ft.position.set(s * 0.12, 0.06, 0.1);
        g.add(arm, ft);
      });
      // Tiny clam held on tummy!
      var clam = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), stdMat(0xf48fb1, 0.5));
      clam.scale.set(1.15, 0.65, 0.6); clam.position.set(0, 0.35, 0.24);
      addEyes(g, 0.095, 0.67, 0.22, 0.034);
      g.add(torso, belly, head, muzzle, nose, ears, tail, clam);
    } else if (animalId === 'frog') {
      var fg = stdMat(0x66bb6a, 0.45);
      var fb = stdMat(0xdcedc8, 0.55);
      var fd = stdMat(0x388e3c, 0.52);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), fg);
      body.scale.set(1.18, 0.82, 1.0); body.position.set(0, 0.28, 0);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fb);
      belly.scale.set(1.05, 0.72, 0.72); belly.position.set(0, 0.24, 0.16);
      [-1, 1].forEach(function (s) {
        var dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), fg);
        dome.position.set(s * 0.14, 0.52, 0.1);
        var white = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 8), stdMat(0xffffff, 0.25));
        white.position.set(s * 0.14, 0.53, 0.17);
        var pup = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 7), stdMat(0x1b1e29, 0.2));
        pup.position.set(s * 0.14, 0.53, 0.23);
        var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 6), stdMat(0xf48fb1, 0.6));
        cheek.scale.set(1, 0.6, 0.45); cheek.position.set(s * 0.21, 0.36, 0.23);
        var leg = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 7), fd);
        leg.scale.set(0.85, 0.72, 1.35); leg.position.set(s * 0.27, 0.1, 0.04);
        var arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 5, 7), fg);
        arm.position.set(s * 0.23, 0.2, 0.2); arm.rotation.x = 0.6;
        g.add(dome, white, pup, cheek, leg, arm);
      });
      var smile = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 6, 14, Math.PI), stdMat(0x1b5e20, 0.6));
      smile.position.set(0, 0.36, 0.27); smile.rotation.z = Math.PI;
      g.add(body, belly, smile);
    } else if (animalId === 'mermaid') {
      var skin = stdMat(0xffe0bd, 0.65);
      var aqua = stdMat(0x26c6da, 0.32, 0.22, 0x00acc1, 0.14);
      var pink = stdMat(0xf48fb1, 0.48);
      var gold = stdMat(0xffd54f, 0.25, 0.65);
      var hairM = stdMat(0x7e57c2, 0.52);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skin);
      head.position.set(0, 0.7, 0.02);
      var hair = new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 12), hairM);
      hair.scale.set(1.06, 0.98, 1.06); hair.position.set(0, 0.77, -0.055);
      var hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.24, 6, 8), hairM);
      hairBack.position.set(0, 0.5, -0.14);
      var tiara = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 7, 16), gold);
      tiara.rotation.x = Math.PI * 0.46; tiara.position.set(0, 0.87, 0.04);
      var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.052), pink);
      star.position.set(0, 0.9, 0.185);
      var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 12), skin);
      torso.position.set(0, 0.42, 0);
      [-0.07, 0.07].forEach(function (sx) {
        var sh = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), pink);
        sh.position.set(sx, 0.46, 0.11); g.add(sh);
      });
      var tailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.07, 0.34, 12), aqua);
      tailBase.position.set(0, 0.2, -0.04); tailBase.rotation.x = 0.26;
      [-1, 1].forEach(function (s) {
        var arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 6, 8), skin);
        arm.position.set(s * 0.19, 0.43, 0.02); arm.rotation.z = s * 0.45;
        var fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.22), pink);
        fin.position.set(s * 0.12, 0.08, -0.2); fin.rotation.y = s * 0.45; fin.rotation.x = 0.4;
        g.add(arm, fin);
      });
      var mSmile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI), stdMat(0xd84365, 0.5));
      mSmile.position.set(0, 0.64, 0.205); mSmile.rotation.z = Math.PI;
      addEyes(g, 0.085, 0.71, 0.205, 0.032);
      g.add(head, hair, hairBack, tiara, star, torso, tailBase, mSmile);
    } else if (animalId === 'mole') {
      var fur = stdMat(0x5d4037, 0.9);
      var pink = stdMat(0xf48fb1, 0.6);
      var claw = stdMat(0xfff3e0, 0.5);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), fur);
      body.scale.set(1.06, 0.95, 1.0); body.position.set(0, 0.32, 0);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), fur);
      head.position.set(0, 0.56, 0.06);
      var snout = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 9), stdMat(0x8d6e63, 0.85));
      snout.rotation.x = Math.PI * 0.5; snout.position.set(0, 0.52, 0.28);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), pink);
      nose.position.set(0, 0.52, 0.39);
      var helm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.1, 12), stdMat(0xffca28, 0.42));
      helm.position.set(0, 0.73, 0.04);
      var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), stdMat(0xfff59d, 0.2, 0.2, 0xffeb3b, 0.65));
      lamp.position.set(0, 0.75, 0.22);
      [-1, 1].forEach(function (s) {
        var hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), pink);
        hand.scale.set(1.15, 0.72, 1.2); hand.position.set(s * 0.28, 0.28, 0.18);
        for (var c = -1; c <= 1; c++) {
          var cl = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 5), claw);
          cl.position.set(s * 0.28 + c * 0.032, 0.28, 0.29); cl.rotation.x = Math.PI * 0.5;
          g.add(cl);
        }
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), pink);
        ft.scale.set(1, 0.55, 1.3); ft.position.set(s * 0.14, 0.06, 0.08);
        g.add(hand, ft);
      });
      addEyes(g, 0.095, 0.59, 0.22, 0.026);
      g.add(body, head, snout, nose, helm, lamp);
    } else if (animalId === 'beetle') {
      var blue = stdMat(0x3949ab, 0.26, 0.48);
      var dark = stdMat(0x1a237e, 0.32, 0.45);
      var gold = stdMat(0xffca28, 0.35, 0.38);
      var shell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), blue);
      shell.scale.set(0.96, 1.1, 1.15); shell.position.set(0, 0.34, -0.02);
      var seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.56, 0.18), dark);
      seam.position.set(0, 0.38, -0.2);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 9), dark);
      head.position.set(0, 0.58, 0.14);
      var horn = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.058, 0.34, 8), gold);
      horn.position.set(0, 0.78, 0.24); horn.rotation.x = 0.42;
      var tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.05), gold);
      tip.position.set(0, 0.92, 0.31);
      [-1, 1].forEach(function (s) {
        for (var li = 0; li < 3; li++) {
          var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.2, 6), dark);
          leg.position.set(s * 0.29, 0.2 - li * 0.03, 0.12 - li * 0.14);
          leg.rotation.z = s * 0.85;
          g.add(leg);
        }
      });
      addEyes(g, 0.095, 0.58, 0.29, 0.034, 0xffd54f);
      g.add(shell, seam, head, horn, tip);
    } else if (animalId === 'gopher') {
      var tan = stdMat(0xa1887f, 0.86);
      var cream = stdMat(0xfff8e1, 0.82);
      var br = stdMat(0x6d4c41, 0.85);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.24, 8, 12), tan);
      body.position.set(0, 0.34, 0);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), cream);
      belly.scale.set(1, 1.15, 0.65); belly.position.set(0, 0.31, 0.17);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), tan);
      head.position.set(0, 0.64, 0.05);
      [-0.08, 0.08].forEach(function (cx) {
        var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 7), cream);
        cheek.position.set(cx, 0.58, 0.21); g.add(cheek);
      });
      [-0.026, 0.026].forEach(function (tx) {
        var tooth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.068, 0.025), stdMat(0xffffff, 0.35));
        tooth.position.set(tx, 0.53, 0.28); g.add(tooth);
      });
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), br);
      nose.position.set(0, 0.61, 0.29);
      var ears = makeEars(0xa1887f, 0xd7ccc8, 'round', 0.72);
      ears.position.set(0, 0.76, 0.02);
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 6, 8), br);
      tail.rotation.x = 1.2; tail.position.set(0, 0.18, -0.26);
      [-1, 1].forEach(function (s) {
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), br);
        ft.scale.set(1, 0.55, 1.35); ft.position.set(s * 0.13, 0.06, 0.1);
        g.add(ft);
      });
      addEyes(g, 0.095, 0.69, 0.22, 0.034);
      g.add(body, belly, head, nose, ears, tail);
    } else if (animalId === 'dragon') {
      var pur = stdMat(0x7e57c2, 0.48, 0.12, 0x311b92, 0.14);
      var gold = stdMat(0xffd54f, 0.32, 0.35);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), gold);
      belly.scale.set(0.95, 1.18, 0.62); belly.position.set(0, 0.32, 0.16);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.26, 8, 12), pur);
      body.position.set(0, 0.34, 0);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), pur);
      head.position.set(0, 0.66, 0.08);
      var snout = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), pur);
      snout.scale.set(1.05, 0.72, 1.35); snout.position.set(0, 0.61, 0.24);
      [-0.04, 0.04].forEach(function (nx) {
        var nost = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), stdMat(0x311b92, 0.5));
        nost.position.set(nx, 0.64, 0.37); g.add(nost);
      });
      [-1, 1].forEach(function (s) {
        var horn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 7), gold);
        horn.position.set(s * 0.13, 0.84, -0.02); horn.rotation.z = s * -0.35; horn.rotation.x = -0.3;
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), pur);
        ft.scale.set(1, 0.58, 1.35); ft.position.set(s * 0.13, 0.06, 0.09);
        g.add(horn, ft);
      });
      var wings = makeWingPair(0x9575cd, 0xffd54f, 1.05, 0.44, -0.14, true);
      var tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 7), pur);
      tail.rotation.x = -1.2; tail.position.set(0, 0.22, -0.3);
      var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068), gold);
      gem.position.set(0, 0.28, -0.5);
      addEyes(g, 0.095, 0.71, 0.255, 0.036, 0x161b26);
      g.add(body, belly, head, snout, wings, tail, gem);
    } else if (animalId === 'cheetah') {
      var yel = stdMat(0xffb74d, 0.74);
      var spot = stdMat(0x4e342e, 0.85);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 8, 12), yel);
      body.rotation.x = Math.PI * 0.42; body.position.set(0, 0.34, -0.04);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), yel);
      head.position.set(0, 0.58, 0.24);
      var muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), stdMat(0xfff3e0, 0.78));
      muzzle.scale.set(1.15, 0.8, 0.8); muzzle.position.set(0, 0.53, 0.39);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), spot);
      nose.position.set(0, 0.56, 0.46);
      var ears = makeEars(0xffb74d, 0x4e342e, 'round', 0.68);
      ears.position.set(0, 0.68, 0.2);
      [[-0.12, 0.44, -0.06], [0.12, 0.42, -0.14], [0, 0.48, -0.2], [-0.15, 0.32, 0.06], [0.14, 0.3, 0.08]].forEach(function (p) {
        var sp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), spot);
        sp.position.set(p[0], p[1], p[2]); g.add(sp);
      });
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.36, 6, 8), yel);
      tail.rotation.x = 0.75; tail.position.set(0, 0.44, -0.36);
      var tTip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 6), spot);
      tTip.position.set(0, 0.56, -0.49);
      [-1, 1].forEach(function (s) {
        var fl = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.24, 8), yel);
        fl.position.set(s * 0.12, 0.13, 0.14);
        var bl = fl.clone(); bl.position.z = -0.18;
        g.add(fl, bl);
      });
      addEyes(g, 0.085, 0.62, 0.39, 0.034);
      g.add(body, head, muzzle, nose, ears, tail, tTip);
    } else if (animalId === 'pony') {
      var pink = stdMat(0xf48fb1, 0.66);
      var gold = stdMat(0xffd54f, 0.56);
      var hoof = stdMat(0xc2185b, 0.52);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.32, 8, 12), pink);
      body.rotation.x = Math.PI * 0.44; body.position.set(0, 0.36, -0.02);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.28, 10), pink);
      neck.position.set(0, 0.54, 0.18); neck.rotation.x = 0.26;
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), pink);
      head.scale.set(0.95, 0.92, 1.2); head.position.set(0, 0.68, 0.26);
      var mane = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.26, 6, 8), gold);
      mane.position.set(0, 0.66, 0.06); mane.rotation.x = 0.45;
      var forelock = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 7), gold);
      forelock.position.set(0, 0.82, 0.3); forelock.rotation.x = 0.65;
      var ears = makeEars(0xf48fb1, 0xfff8e1, 'pointed', 0.65);
      ears.position.set(0, 0.71, 0.21);
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 6, 8), gold);
      tail.position.set(0, 0.38, -0.34); tail.rotation.x = 0.48;
      [-1, 1].forEach(function (s) {
        [0.14, -0.18].forEach(function (z) {
          var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.24, 8), pink);
          leg.position.set(s * 0.12, 0.14, z);
          var hf = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.062, 0.06, 8), hoof);
          hf.position.set(s * 0.12, 0.03, z);
          g.add(leg, hf);
        });
      });
      addEyes(g, 0.1, 0.71, 0.38, 0.032);
      g.add(body, neck, head, mane, forelock, ears, tail);
    } else if (animalId === 'husky') {
      var slate = stdMat(0x607d8b, 0.82);
      var white = stdMat(0xf5f7fa, 0.82);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 8, 12), slate);
      body.position.set(0, 0.34, 0);
      var chest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), white);
      chest.scale.set(1.05, 1.15, 0.68); chest.position.set(0, 0.34, 0.16);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), slate);
      head.position.set(0, 0.64, 0.06);
      var mask = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 9), white);
      mask.scale.set(1.05, 0.86, 0.78); mask.position.set(0, 0.59, 0.18);
      var snout = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 7), white);
      snout.scale.set(1.1, 0.8, 1.2); snout.position.set(0, 0.57, 0.28);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), stdMat(0x212121, 0.35));
      nose.position.set(0, 0.59, 0.37);
      var ears = makeEars(0x455a64, 0xf5f7fa, 'pointed', 0.85);
      ears.position.set(0, 0.69, 0.04);
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 6, 8), slate);
      tail.rotation.x = -0.35; tail.position.set(0, 0.38, -0.26);
      var tTip = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), white);
      tTip.position.set(0, 0.52, -0.32);
      [-1, 1].forEach(function (s) {
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.088, 7, 6), white);
        ft.scale.set(1, 0.58, 1.35); ft.position.set(s * 0.12, 0.06, 0.09);
        g.add(ft);
      });
      addEyes(g, 0.09, 0.67, 0.23, 0.034, 0x0288d1);
      g.add(body, chest, head, mask, snout, nose, ears, tail, tTip);
    } else if (animalId === 'rainbow_unicorn') {
      var pearl = stdMat(0xffffff, 0.42, 0.12);
      var hoof = stdMat(0xffd54f, 0.3, 0.55);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.32, 8, 12), pearl);
      body.rotation.x = Math.PI * 0.44; body.position.set(0, 0.36, -0.02);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.28, 10), pearl);
      neck.position.set(0, 0.54, 0.18); neck.rotation.x = 0.26;
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), pearl);
      head.scale.set(0.95, 0.92, 1.2); head.position.set(0, 0.68, 0.26);
      var horn = makeRainbowHorn(0.32);
      horn.position.set(0, 0.8, 0.32); horn.rotation.x = 0.4;
      var ears = makeEars(0xffffff, 0xff80ab, 'pointed', 0.68);
      ears.position.set(0, 0.72, 0.21);
      var rCols = [0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff, 0xe040fb];
      rCols.forEach(function (c, i) {
        var tuft = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), stdMat(c, 0.35, 0.1, c, 0.18));
        tuft.position.set((i - 2) * 0.032, 0.78 - i * 0.075, 0.05 - i * 0.015);
        g.add(tuft);
        var tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.24, 5, 6), stdMat(c, 0.35, 0.1, c, 0.18));
        tl.position.set((i - 2) * 0.042, 0.35, -0.34); tl.rotation.x = 0.55;
        g.add(tl);
      });
      var wings = makeWingPair(0xffffff, 0x64ffda, 0.85, 0.46, -0.04, false);
      [-1, 1].forEach(function (s) {
        [0.14, -0.18].forEach(function (z) {
          var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.24, 8), pearl);
          leg.position.set(s * 0.12, 0.14, z);
          var hf = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.06, 8), hoof);
          hf.position.set(s * 0.12, 0.03, z);
          g.add(leg, hf);
        });
      });
      addEyes(g, 0.1, 0.71, 0.38, 0.034, 0xab47bc);
      g.add(body, neck, head, horn, ears, wings);
    } else if (animalId === 'eagle') {
      var br = stdMat(0x6d4c41, 0.78);
      var white = stdMat(0xfafafa, 0.74);
      var gold = stdMat(0xffb300, 0.42);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.26, 8, 12), br);
      body.position.set(0, 0.36, 0);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), white);
      head.position.set(0, 0.68, 0.04);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 7), gold);
      beak.rotation.x = Math.PI * 0.56; beak.position.set(0, 0.64, 0.25);
      var wings = makeWingPair(0x5d4037, 0xd7ccc8, 1.05, 0.44, -0.02, false);
      var tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.24), white);
      tail.position.set(0, 0.22, -0.26); tail.rotation.x = -0.35;
      [-1, 1].forEach(function (s) {
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.078, 7, 6), gold);
        ft.scale.set(1.05, 0.5, 1.45); ft.position.set(s * 0.12, 0.05, 0.09);
        g.add(ft);
      });
      addEyes(g, 0.095, 0.71, 0.19, 0.032);
      g.add(body, head, beak, wings, tail);
    } else if (animalId === 'duck') {
      var yel = stdMat(0xffee58, 0.48);
      var org = stdMat(0xff8f00, 0.45);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), yel);
      body.scale.set(0.96, 0.86, 1.24); body.position.set(0, 0.3, -0.02);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), yel);
      head.position.set(0, 0.62, 0.14);
      var bill = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.06, 0.18), org);
      bill.position.set(0, 0.57, 0.33);
      var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 6), yel);
      tuft.position.set(0, 0.82, 0.14); tuft.rotation.z = 0.28;
      var tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 6), yel);
      tail.rotation.x = -0.82; tail.position.set(0, 0.4, -0.34);
      [-1, 1].forEach(function (s) {
        var wg = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), stdMat(0xffca28, 0.52));
        wg.scale.set(0.35, 0.75, 1.15); wg.position.set(s * 0.26, 0.32, 0.0);
        var ft = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.2), org);
        ft.position.set(s * 0.12, 0.04, 0.08); ft.rotation.y = s * 0.2;
        g.add(wg, ft);
      });
      addEyes(g, 0.09, 0.65, 0.29, 0.032);
      g.add(body, head, bill, tuft, tail);
    } else if (animalId === 'cardinal') {
      var red = stdMat(0xe53935, 0.62);
      var blk = stdMat(0x212121, 0.65);
      var org = stdMat(0xff7043, 0.46);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), red);
      body.scale.set(0.95, 1.05, 1.12); body.position.set(0, 0.34, 0);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), red);
      head.position.set(0, 0.64, 0.06);
      var mask = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), blk);
      mask.scale.set(1.2, 0.85, 0.65); mask.position.set(0, 0.62, 0.19);
      var crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 7), red);
      crest.position.set(0, 0.86, 0.02); crest.rotation.x = -0.35;
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 6), org);
      beak.rotation.x = Math.PI * 0.5; beak.position.set(0, 0.6, 0.29);
      var wings = makeWingPair(0xc62828, 0x212121, 0.85, 0.38, -0.02, false);
      var tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.28), red);
      tail.position.set(0, 0.24, -0.28); tail.rotation.x = -0.25;
      [-1, 1].forEach(function (s) {
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), org);
        ft.scale.set(1, 0.5, 1.35); ft.position.set(s * 0.1, 0.05, 0.08);
        g.add(ft);
      });
      addEyes(g, 0.08, 0.66, 0.21, 0.028, 0xfff59d);
      g.add(body, head, mask, crest, beak, wings, tail);
    } else if (animalId === 'phoenix') {
      var fire = stdMat(0xff6d00, 0.38, 0.12, 0xff3d00, 0.26);
      var gold = stdMat(0xffea00, 0.32, 0.2, 0xffc400, 0.32);
      var crimson = stdMat(0xd50000, 0.42, 0.1, 0xff1744, 0.22);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.28, 8, 12), fire);
      body.position.set(0, 0.38, 0);
      var chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), gold);
      chest.scale.set(0.95, 1.15, 0.6); chest.position.set(0, 0.38, 0.14);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), fire);
      head.position.set(0, 0.7, 0.06);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 6), gold);
      beak.rotation.x = Math.PI * 0.52; beak.position.set(0, 0.66, 0.26);
      var c1 = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), gold);
      c1.position.set(0, 0.94, 0.0); c1.rotation.x = -0.25;
      var c2 = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), crimson);
      c2.position.set(-0.08, 0.88, -0.02); c2.rotation.z = 0.38;
      var c3 = c2.clone(); c3.position.x = 0.08; c3.rotation.z = -0.38;
      var wings = makeWingPair(0xff6d00, 0xffea00, 1.15, 0.48, -0.04, true);
      [-0.28, 0, 0.28].forEach(function (rz, i) {
        var f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42 + (i === 1 ? 0.1 : 0), 0.032), i === 1 ? gold : crimson);
        f.position.set(rz * 0.26, 0.22, -0.28); f.rotation.x = -0.7; f.rotation.z = -rz;
        g.add(f);
      });
      [-1, 1].forEach(function (s) {
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), gold);
        ft.scale.set(1, 0.5, 1.4); ft.position.set(s * 0.11, 0.05, 0.09);
        g.add(ft);
      });
      addEyes(g, 0.088, 0.72, 0.215, 0.035, 0x161b26);
      g.add(body, chest, head, beak, c1, c2, c3, wings);
    } else if (animalId === 'penguin') {
      var pgDark = stdMat(0x263238, 0.56, 0.08);
      var pgCream = stdMat(0xfff8e1, 0.72);
      var pgBeakM = stdMat(0xffb300, 0.36);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.28, 8, 12), pgDark);
      body.position.set(0, 0.36, 0);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 9), pgCream);
      belly.scale.set(0.96, 1.15, 0.65); belly.position.set(0, 0.34, 0.16);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), pgDark);
      head.position.set(0, 0.68, 0.04);
      var faceP = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), pgCream);
      faceP.scale.set(1.06, 0.90, 0.68); faceP.position.set(0, 0.65, 0.14);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 7), pgBeakM);
      beak.rotation.x = Math.PI * 0.52; beak.position.set(0, 0.63, 0.28);
      [-1, 1].forEach(function (s) {
        var flp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), pgDark);
        flp.scale.set(0.35, 1.1, 0.68); flp.position.set(s * 0.26, 0.34, 0.02); flp.rotation.z = s * -0.25;
        var ft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.20), pgBeakM);
        ft.position.set(s * 0.12, 0.04, 0.08); ft.rotation.y = s * 0.18;
        g.add(flp, ft);
      });
      addEyes(g, 0.085, 0.68, 0.22, 0.032);
      g.add(body, belly, head, faceP, beak);
    } else if (animalId === 'seal') {
      var slGrey = stdMat(0x90a4ae, 0.44, 0.08);
      var slLt = stdMat(0xeceff1, 0.62);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.36, 8, 12), slGrey);
      body.rotation.x = Math.PI * 0.42; body.position.set(0, 0.28, -0.02);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), slLt);
      belly.scale.set(0.95, 1.15, 0.62); belly.position.set(0, 0.25, 0.12);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), slGrey);
      head.position.set(0, 0.56, 0.20);
      var muz = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), slLt);
      muz.scale.set(1.25, 0.72, 0.75); muz.position.set(0, 0.52, 0.36);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 6), stdMat(0x263238, 0.28));
      nose.position.set(0, 0.54, 0.43);
      [-1, 1].forEach(function (s) {
        var fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.14), slGrey);
        fin.position.set(s * 0.27, 0.18, 0.10); fin.rotation.z = s * -0.32; fin.rotation.y = s * -0.25;
        var fluke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.16), stdMat(0x607d8b, 0.46));
        fluke.position.set(s * 0.10, 0.12, -0.38); fluke.rotation.y = s * 0.42;
        g.add(fin, fluke);
      });
      addEyes(g, 0.09, 0.59, 0.36, 0.034);
      g.add(body, belly, head, muz, nose);
    } else if (animalId === 'bear') {
      var brFur = stdMat(0x6d4c41, 0.88);
      var brCr = stdMat(0xd7ccc8, 0.86);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.24, 8, 12), brFur);
      body.position.set(0, 0.34, 0);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), brCr);
      belly.scale.set(0.95, 1.08, 0.65); belly.position.set(0, 0.32, 0.18);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), brFur);
      head.position.set(0, 0.68, 0.05);
      var muz = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 7), brCr);
      muz.scale.set(1.15, 0.82, 0.78); muz.position.set(0, 0.62, 0.23);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 6), stdMat(0x3e2723, 0.34));
      nose.position.set(0, 0.65, 0.31);
      var ears = makeEars(0x6d4c41, 0xd7ccc8, 'round', 0.88);
      ears.position.set(0, 0.80, 0.02);
      var tail = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 7), brFur);
      tail.position.set(0, 0.19, -0.27);
      [-1, 1].forEach(function (s) {
        var arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.15, 6, 8), brFur);
        arm.position.set(s * 0.26, 0.38, 0.08); arm.rotation.z = s * 0.42;
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), stdMat(0x5d4037, 0.88));
        ft.scale.set(1, 0.58, 1.32); ft.position.set(s * 0.13, 0.06, 0.09);
        g.add(arm, ft);
      });
      addEyes(g, 0.095, 0.70, 0.24, 0.034);
      g.add(body, belly, head, muz, nose, ears, tail);
    } else if (animalId === 'bunny') {
      var bnPink = stdMat(0xf8bbd0, 0.82);
      var bnWht = stdMat(0xffffff, 0.90);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.24, 8, 12), bnPink);
      body.position.set(0, 0.32, 0);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), bnWht);
      belly.scale.set(0.95, 1.1, 0.65); belly.position.set(0, 0.30, 0.15);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), bnPink);
      head.position.set(0, 0.62, 0.04);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.30, 6, 8), bnPink);
        ear.position.set(s * 0.10, 0.90, 0.0); ear.rotation.z = s * -0.14;
        var inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.22, 5, 7), bnWht);
        inner.position.set(s * 0.10, 0.89, 0.042); inner.rotation.z = s * -0.14;
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.088, 7, 6), bnWht);
        ft.scale.set(0.95, 0.55, 1.52); ft.position.set(s * 0.12, 0.06, 0.12);
        g.add(ear, inner, ft);
      });
      var tail = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), bnWht);
      tail.position.set(0, 0.19, -0.24);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), stdMat(0xf06292, 0.52));
      nose.position.set(0, 0.59, 0.245);
      addEyes(g, 0.09, 0.65, 0.215, 0.032);
      g.add(body, belly, head, tail, nose);
    } else if (animalId === 'peacock') {
      var pkTeal = stdMat(0x00897b, 0.38, 0.18);
      var pkGold = stdMat(0xffd54f, 0.28, 0.42);
      var pkCyan = stdMat(0x4dd0e1, 0.26, 0.32);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.26, 8, 12), pkTeal);
      body.position.set(0, 0.36, 0);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), pkTeal);
      head.position.set(0, 0.68, 0.08);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), pkGold);
      beak.rotation.x = Math.PI * 0.52; beak.position.set(0, 0.64, 0.26);
      [-0.36, 0, 0.36].forEach(function (rz, idx) {
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 6), idx === 1 ? pkCyan : pkGold);
        dot.position.set(-rz * 0.25, 0.90, 0.06);
        g.add(dot);
      });
      [-2, -1, 0, 1, 2].forEach(function (off) {
        var plume = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.03), pkTeal);
        plume.position.set(off * 0.11, 0.44 - Math.abs(off) * 0.04, -0.24);
        plume.rotation.z = -off * 0.30; plume.rotation.x = -0.35;
        var spot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), pkGold);
        spot.position.set(off * 0.16, 0.58 - Math.abs(off) * 0.05, -0.28);
        g.add(plume, spot);
      });
      [-1, 1].forEach(function (s) {
        var ft = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), pkGold);
        ft.scale.set(1, 0.5, 1.4); ft.position.set(s * 0.11, 0.05, 0.09);
        g.add(ft);
      });
      addEyes(g, 0.082, 0.70, 0.22, 0.030);
      g.add(body, head, beak);
    } else if (animalId === 'boar') {
      var boBr = stdMat(0x5d4037, 0.88);
      var boDk = stdMat(0x3e2723, 0.90);
      var boIv = stdMat(0xffe0b2, 0.36);
      var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.28, 8, 12), boBr);
      body.rotation.x = Math.PI * 0.44; body.position.set(0, 0.32, -0.02);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), boBr);
      head.position.set(0, 0.48, 0.22);
      var snout = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.08, 10), stdMat(0xd7a88e, 0.68));
      snout.rotation.x = Math.PI * 0.5; snout.position.set(0, 0.44, 0.42);
      var ears = makeEars(0x5d4037, 0xffe0b2, 'pointed', 0.62);
      ears.position.set(0, 0.59, 0.18);
      [-1, 1].forEach(function (s) {
        var tusk = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 6), boIv);
        tusk.position.set(s * 0.095, 0.46, 0.39); tusk.rotation.z = s * -0.45; tusk.rotation.x = 0.25;
        [0.14, -0.18].forEach(function (z) {
          var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.20, 8), boDk);
          leg.position.set(s * 0.13, 0.11, z);
          g.add(leg);
        });
        g.add(tusk);
      });
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.16, 5, 7), boDk);
      tail.position.set(0, 0.36, -0.32); tail.rotation.x = 0.65;
      addEyes(g, 0.095, 0.52, 0.38, 0.032);
      g.add(body, head, snout, ears, tail);
    } else {
      // Safe fallback creature
      var orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), stdMat(0x7e57c2, 0.6));
      orb.position.y = 0.32;
      g.add(orb);
    }

    return g;
  }

  // ---- 8 Procedural Silly Headgear Meshes (5 slip DOWN over Chao's eyes like SA2!) ----
  function buildHatMesh(hatId) {
    if (!hatId) return null;
    var g = new THREE.Group();
    g.name = 'hat_' + hatId;

    if (hatId === 'bucket' || hatId === 'golden_bucket') {
      var isGold = hatId === 'golden_bucket';
      var bodyMat = stdMat(isGold ? 0xffd700 : 0x90a4ae, isGold ? 0.22 : 0.55, isGold ? 0.85 : 0.35, isGold ? 0x664d00 : 0x000000, isGold ? 0.18 : 0);
      var rimMat = stdMat(isGold ? 0xfff3b0 : 0x546e7a, isGold ? 0.25 : 0.5, isGold ? 0.85 : 0.4);
      var cutMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
      // Full face-covering bucket slipped down past eyes and mouth with black eye cutouts
      var bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.46, 0.69, 28, 1, false), bodyMat);
      bucket.position.y = 0.345;
      bucket.castShadow = true;
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.032, 10, 28), rimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.01;
      var handle = new THREE.Mesh(new THREE.TorusGeometry(0.475, 0.02, 6, 20, Math.PI), rimMat);
      handle.position.set(0, 0.2, -0.02);
      handle.rotation.z = Math.PI * 0.92;
      handle.rotation.x = 0.68;
      // Black eye-hole cutouts flush outside heightened (0.69) tapered cylinder face
      [-0.125, 0.125].forEach(function (ex) {
        var ez = 0.422;
        var eyeCut = new THREE.Mesh(new THREE.CircleGeometry(0.068, 18), cutMat);
        eyeCut.position.set(ex, 0.27, ez);
        eyeCut.rotation.y = Math.atan2(ex, ez);
        eyeCut.rotation.x = -0.13;
        var eRim = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.01, 6, 18), rimMat);
        eRim.position.copy(eyeCut.position);
        eRim.rotation.copy(eyeCut.rotation);
        g.add(eyeCut, eRim);
      });
      g.add(bucket, rim, handle);
      if (isGold) {
        var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068), stdMat(0xffffff, 0.15, 0.2, 0xfff59d, 0.55));
        gem.position.set(0, 0.49, 0.404);
        g.add(gem);
      }
    } else if (hatId === 'cardboard_box') {
      var boxMat = stdMat(0xb88f54, 0.94, 0.02);
      var boxDarkMat = stdMat(0x8e6b3a, 0.96, 0.01);
      var seamMat = stdMat(0xcbb086, 0.85, 0.01);
      var eyeRimMat = stdMat(0x7c5a2c, 0.92, 0.01);
      var boxBlackMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
      // Full face-covering cardboard box with pure black eye-hole cutouts (hides eyes & mouth completely)
      var bw = 0.86, bh = 0.72, bd = 0.88, bt = 0.026;
      var hw = bw * 0.5, hh = bh * 0.5, hd = bd * 0.5;
      var cy = 0.34, cz = 0.0;
      var eyeY = 0.30, eyeX = 0.125, eyeR = 0.075;

      var frontShape = new THREE.Shape();
      frontShape.moveTo(-hw, cy - hh);
      frontShape.lineTo(hw, cy - hh);
      frontShape.lineTo(hw, cy + hh);
      frontShape.lineTo(-hw, cy + hh);
      frontShape.closePath();

      [-eyeX, eyeX].forEach(function (ex) {
        var holePath = new THREE.Path();
        holePath.absarc(ex, eyeY, eyeR, 0, Math.PI * 2, true);
        frontShape.holes.push(holePath);
      });

      var frontWall = new THREE.Mesh(
        new THREE.ExtrudeGeometry(frontShape, { depth: bt, bevelEnabled: false, curveSegments: 22 }),
        boxMat
      );
      frontWall.position.set(0, 0, cz + hd - bt);
      frontWall.castShadow = true;

      // Pure black recessed backing inside the eye cutouts so no Chao eyes peek through
      var blackBacking = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), boxBlackMat);
      blackBacking.position.set(0, eyeY, cz + hd - bt - 0.008);

      var backWall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bt), boxMat);
      backWall.position.set(0, cy, cz - hd + bt * 0.5);
      backWall.castShadow = true;

      var sideGeo = new THREE.BoxGeometry(bt, bh, bd - bt * 2);
      var leftWall = new THREE.Mesh(sideGeo, boxMat);
      leftWall.position.set(-hw + bt * 0.5, cy, cz);
      leftWall.castShadow = true;
      var rightWall = new THREE.Mesh(sideGeo, boxMat);
      rightWall.position.set(hw - bt * 0.5, cy, cz);
      rightWall.castShadow = true;

      var topWall = new THREE.Mesh(new THREE.BoxGeometry(bw, bt, bd), boxMat);
      topWall.position.set(0, cy + hh + bt * 0.5, cz);
      topWall.castShadow = true;

      var topLip = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.008, 0.016, 0.048), seamMat);
      topLip.position.set(0, cy + hh + bt + 0.008, cz);

      var flapGeo = new THREE.BoxGeometry(0.18, 0.24, 0.022);
      var flapL = new THREE.Mesh(flapGeo, boxMat);
      flapL.position.set(-(hw + 0.085), cy - 0.2, cz);
      flapL.rotation.z = 0.28;
      flapL.rotation.y = 0.16;
      var flapR = new THREE.Mesh(flapGeo, boxMat);
      flapR.position.set(hw + 0.085, cy - 0.2, cz);
      flapR.rotation.z = -0.28;
      flapR.rotation.y = -0.16;

      [-eyeX, eyeX].forEach(function (ex) {
        var erim = new THREE.Mesh(new THREE.TorusGeometry(eyeR + 0.003, 0.012, 8, 22), eyeRimMat);
        erim.position.set(ex, eyeY, cz + hd + 0.003);
        g.add(erim);
      });
      [-0.29, 0.29].forEach(function (cx) {
        var crease = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.42, 0.008), boxDarkMat);
        crease.position.set(cx, cy + 0.02, cz + hd + 0.005);
        g.add(crease);
      });
      g.add(frontWall, blackBacking, backWall, leftWall, rightWall, topWall, topLip, flapL, flapR);
    } else if (hatId === 'bush_branch') {
      var wood = stdMat(0x6d4c41, 0.9);
      var leafA = stdMat(0x66bb6a, 0.72);
      var leafB = stdMat(0x81c784, 0.72);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 0.32, 7), wood);
      stem.position.set(0, 0.14, 0);
      stem.rotation.z = 0.16;
      var twig = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.18, 6), wood);
      twig.position.set(0.07, 0.2, 0);
      twig.rotation.z = -0.75;
      var l1 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), leafA);
      l1.scale.set(1.4, 0.45, 0.9);
      l1.position.set(-0.1, 0.27, 0.02);
      l1.rotation.z = 0.4;
      var l2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 6), leafB);
      l2.scale.set(1.4, 0.45, 0.9);
      l2.position.set(0.14, 0.25, -0.02);
      l2.rotation.z = -0.45;
      var l3 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), leafA);
      l3.scale.set(1.2, 0.45, 0.8);
      l3.position.set(0.01, 0.33, 0);
      g.add(stem, twig, l1, l2, l3);
    } else if (hatId === 'traffic_cone') {
      var orange = stdMat(0xff6f00, 0.55);
      var white = stdMat(0xffffff, 0.45);
      var coneCutMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
      var coneRimMat = stdMat(0xd84315, 0.55);
      // Full face-covering chunky traffic cone using wide Lathe profile so Chao head never pokes out
      var bs = 0.53;
      var baseShape = new THREE.Shape();
      baseShape.moveTo(-bs, -bs);
      baseShape.lineTo(bs, -bs);
      baseShape.lineTo(bs, bs);
      baseShape.lineTo(-bs, bs);
      baseShape.closePath();
      var baseHole = new THREE.Path();
      baseHole.absarc(0, 0, 0.45, 0, Math.PI * 2, true);
      baseShape.holes.push(baseHole);
      var base = new THREE.Mesh(
        new THREE.ExtrudeGeometry(baseShape, { depth: 0.055, bevelEnabled: false, curveSegments: 24 }),
        orange
      );
      base.rotation.x = -Math.PI * 0.5;
      base.position.y = 0.0;
      base.castShadow = true;
      var conePts = [
        new THREE.Vector2(0.49, 0.0),
        new THREE.Vector2(0.48, 0.08),
        new THREE.Vector2(0.465, 0.24),
        new THREE.Vector2(0.445, 0.40),
        new THREE.Vector2(0.39, 0.58),
        new THREE.Vector2(0.28, 0.78),
        new THREE.Vector2(0.15, 1.00),
        new THREE.Vector2(0.06, 1.16),
        new THREE.Vector2(0.0, 1.17),
      ];
      var cone = new THREE.Mesh(new THREE.LatheGeometry(conePts, 28), orange);
      cone.castShadow = true;
      // Reflective stripe wrapped cleanly outside the upper cone taper
      var stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.242, 0.335, 0.16, 28, 1, true), white);
      stripe.position.y = 0.78;
      // Pure black eye cutouts sitting cleanly outside the front slope (y=0.28 -> radius ≈ 0.46)
      var slopeAngle = 0.11;
      [-0.135, 0.135].forEach(function (ex) {
        var rAtEye = 0.463;
        var ez = Math.sqrt(Math.max(0.01, rAtEye * rAtEye - ex * ex)) + 0.012;
        var eyeCut = new THREE.Mesh(new THREE.CircleGeometry(0.072, 18), coneCutMat);
        eyeCut.position.set(ex, 0.28, ez);
        eyeCut.rotation.y = Math.atan2(ex, ez);
        eyeCut.rotation.x = -slopeAngle;
        var eRim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 6, 18), coneRimMat);
        eRim.position.copy(eyeCut.position);
        eRim.rotation.copy(eyeCut.rotation);
        g.add(eyeCut, eRim);
      });
      g.add(base, cone, stripe);
    } else if (hatId === 'rubber_ducky') {
      var yellow = stdMat(0xffeb3b, 0.38);
      var beak = stdMat(0xff7043, 0.5);
      var eye = stdMat(0x212121, 0.3);
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), yellow);
      body.scale.set(1, 0.82, 1.25);
      body.position.set(0, 0.12, -0.02);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), yellow);
      head.position.set(0, 0.26, 0.11);
      var bill = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 6), beak);
      bill.rotation.x = Math.PI * 0.5;
      bill.position.set(0, 0.24, 0.23);
      var eL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eye);
      eL.position.set(-0.05, 0.29, 0.2);
      var eR = eL.clone();
      eR.position.x = 0.05;
      var tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 6), yellow);
      tail.rotation.x = -0.8;
      tail.position.set(0, 0.17, -0.2);
      g.add(body, head, bill, eL, eR, tail);
    } else if (hatId === 'flower_pot') {
      var clay = stdMat(0xd8704a, 0.85);
      var clayDark = stdMat(0xa84e2e, 0.88);
      var soil = stdMat(0x5d4037, 0.95);
      var stemM = stdMat(0x66bb6a, 0.72);
      var petalM = stdMat(0xf06292, 0.65);
      var centerM = stdMat(0xffd54f, 0.5);
      var potCutMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
      // Full face-covering flower pot slipped down past eyes & mouth with black eye cutouts
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.46, 0.64, 26), clay);
      pot.position.y = 0.32;
      pot.castShadow = true;
      var rimP = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.038, 10, 26), clay);
      rimP.rotation.x = Math.PI * 0.5;
      rimP.position.y = 0.01;
      var dirt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.042, 18), soil);
      dirt.position.y = 0.64;
      var st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 6), stemM);
      st.position.y = 0.77;
      for (var p = 0; p < 5; p++) {
        var ang = (p / 5) * Math.PI * 2;
        var pet = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), petalM);
        pet.position.set(Math.cos(ang) * 0.095, 0.92, Math.sin(ang) * 0.095);
        pet.scale.set(1, 0.55, 1);
        g.add(pet);
      }
      var ctr = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), centerM);
      ctr.position.y = 0.93;
      [-0.125, 0.125].forEach(function (ex) {
        var ez = 0.408;
        var eyeCut = new THREE.Mesh(new THREE.CircleGeometry(0.068, 18), potCutMat);
        eyeCut.position.set(ex, 0.27, ez);
        eyeCut.rotation.y = Math.atan2(ex, ez);
        eyeCut.rotation.x = -0.14;
        var eRim = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.01, 6, 18), clayDark);
        eRim.position.copy(eyeCut.position);
        eRim.rotation.copy(eyeCut.rotation);
        g.add(eyeCut, eRim);
      });
      g.add(pot, rimP, dirt, st, ctr);
    } else if (hatId === 'tiny_crown') {
      var gold = stdMat(0xffd54f, 0.25, 0.85, 0x553c00, 0.15);
      var ruby = stdMat(0xe91e63, 0.2, 0.25, 0x880e4f, 0.25);
      var band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.12, 12), gold);
      band.position.y = 0.07;
      for (var i = 0; i < 5; i++) {
        var a = (i / 5) * Math.PI * 2;
        var pt = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 6), gold);
        pt.position.set(Math.cos(a) * 0.15, 0.17, Math.sin(a) * 0.15);
        g.add(pt);
      }
      var j1 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), ruby);
      j1.position.set(0, 0.08, 0.18);
      g.add(band, j1);
    }

    return g.children.length > 0 ? g : null;
  }

  // ---- Cup Outfits (Track Uniform, Swim Goggles, Karate Gi) ----
  function buildCupOutfitMesh(kind) {
    if (!kind) return null;
    var g = new THREE.Group();
    g.name = 'cup_outfit_' + kind;

    if (kind === 'track') {
      var red = stdMat(0xe53935, 0.65);
      var white = stdMat(0xffffff, 0.6);
      var gold = stdMat(0xffca28, 0.45);
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.036, 8, 24), red);
      band.rotation.x = Math.PI * 0.5;
      band.position.set(0, 0.88, 0.01);
      g.add(band);
      [-0.06, 0.06].forEach(function (sx) {
        var tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.02), red);
        tail.position.set(sx, 0.84, -0.34);
        tail.rotation.x = 0.55;
        tail.rotation.z = sx * 2.5;
        g.add(tail);
      });
      var jersey = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.275, 0.30, 16, 1, true), red);
      jersey.position.set(0, 0.33, 0.0);
      var stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.258, 0.075, 16, 1, true), white);
      stripe.position.set(0, 0.34, 0.0);
      var badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.02), gold);
      badge.position.set(0, 0.35, 0.255);
      g.add(jersey, stripe, badge);
    } else if (kind === 'swim') {
      var gogBand = stdMat(0x0288d1, 0.45);
      var rim = stdMat(0xffd54f, 0.35);
      var lens = stdMat(0xb3e5fc, 0.12, 0.2, 0x4fc3f7, 0.22);
      lens.transparent = true;
      lens.opacity = 0.38;
      lens.depthWrite = false;
      var strap = new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.024, 8, 22), gogBand);
      strap.rotation.x = Math.PI * 0.5;
      strap.position.set(0, 0.86, 0.01);
      g.add(strap);
      [-0.11, 0.11].forEach(function (ex) {
        var r = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.019, 8, 18), rim);
        r.position.set(ex, 0.86, 0.305);
        var l = new THREE.Mesh(new THREE.CircleGeometry(0.079, 16), lens);
        l.position.set(ex, 0.86, 0.312);
        g.add(r, l);
      });
      var floatRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.07, 10, 22), stdMat(0xff7043, 0.42));
      floatRing.rotation.x = Math.PI * 0.5;
      floatRing.position.set(0, 0.25, 0);
      var floatStripe = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.072, 10, 12, Math.PI * 0.5), stdMat(0xffffff, 0.45));
      floatStripe.rotation.x = Math.PI * 0.5;
      floatStripe.position.set(0, 0.25, 0);
      g.add(floatRing, floatStripe);
    } else if (kind === 'karate') {
      var giMat = stdMat(0xf8f9fa, 0.85);
      var beltMat = stdMat(0x212121, 0.65);
      var bandRed = stdMat(0xd32f2f, 0.72);
      var tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.305, 0.36, 16), giMat);
      tunic.position.set(0, 0.32, 0);
      var lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.05), giMat);
      lapelL.position.set(-0.075, 0.39, 0.228);
      lapelL.rotation.z = -0.38;
      var lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.05), giMat);
      lapelR.position.set(0.075, 0.39, 0.228);
      lapelR.rotation.z = 0.38;
      var belt = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.036, 8, 20), beltMat);
      belt.rotation.x = Math.PI * 0.5;
      belt.position.set(0, 0.27, 0);
      var knot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.05), beltMat);
      knot.position.set(0, 0.27, 0.285);
      var bTailL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.025), beltMat);
      bTailL.position.set(-0.045, 0.18, 0.29);
      bTailL.rotation.z = 0.22;
      var bTailR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.025), beltMat);
      bTailR.position.set(0.045, 0.18, 0.29);
      bTailR.rotation.z = -0.22;
      var hband = new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.034, 8, 24), bandRed);
      hband.rotation.x = Math.PI * 0.5;
      hband.position.set(0, 0.88, 0.01);
      g.add(tunic, lapelL, lapelR, belt, knot, bTailL, bTailR, hband);
    }

    return g.children.length > 0 ? g : null;
  }

  // ---- Alignment Head Topper (Adult-only halo/spiky/helper-tint; babies always show smooth yellow ball) ----
  function buildEmotionBall(alignment, evolved, helperInfluenceId) {
    var isEvo = Boolean(evolved);
    var align = (alignment === 'hero' || alignment === 'dark') ? alignment : 'neutral';
    var g = new THREE.Group();
    g.name = 'emotion_ball_' + (isEvo ? align + '_evo' : 'baby');

    if (isEvo && align === 'hero') {
      // Light Adult: golden halo ring only (no sphere inside)
      var haloMat = stdMat(0xffd54f, 0.22, 0.72, 0xffca28, 0.55);
      var halo = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.036, 8, 22), haloMat);
      halo.rotation.x = Math.PI * 0.5;
      g.add(halo);
    } else if (isEvo && align === 'dark') {
      // Dark Adult: red spiky ball only (core orb + outward cone spikes; no smooth ball, no halo)
      var spikeMat = stdMat(0xff1744, 0.28, 0.32, 0xd50000, 0.52);
      var core = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), spikeMat);
      g.add(core);
      var spikeGeo = new THREE.ConeGeometry(0.040, 0.115, 6);
      var dirs = [
        [0, 1, 0], [0, -1, 0],
        [1, 0, 0], [-1, 0, 0],
        [0, 0, 1], [0, 0, -1],
        [0.7, 0.7, 0], [-0.7, 0.7, 0],
        [0, 0.7, 0.7], [0, 0.7, -0.7],
        [0.7, -0.7, 0], [-0.7, -0.7, 0],
      ];
      var upVec = new THREE.Vector3(0, 1, 0);
      dirs.forEach(function (d) {
        var dir = new THREE.Vector3(d[0], d[1], d[2]).normalize();
        var sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.copy(dir).multiplyScalar(0.118);
        sp.quaternion.setFromUnitVectors(upVec, dir);
        g.add(sp);
      });
    } else {
      // Baby (unevolved) OR Neutral Adult: smooth floating sphere only
      // Neutral Adult tinted by locked helperInfluenceId color if valid
      var ballHex = 0xffeb3b;
      var emissiveHex = 0xfdd835;
      if (isEvo && align === 'neutral' && helperInfluenceId) {
        var gScope = typeof window !== 'undefined' ? window : globalThis;
        var catRef = gScope.ChaoPlayCatalog;
        if (!catRef && typeof module !== 'undefined' && module.exports && typeof require === 'function') {
          try { catRef = require('../data/catalog.js'); } catch {}
        }
        var helpersList = (catRef && Array.isArray(catRef.HELPERS)) ? catRef.HELPERS : [];
        var hMatch = null;
        for (var hi = 0; hi < helpersList.length; hi++) {
          if (helpersList[hi] && helpersList[hi].id === helperInfluenceId) {
            hMatch = helpersList[hi];
            break;
          }
        }
        if (hMatch && typeof hMatch.color === 'string' && hMatch.color.charAt(0) === '#') {
          var parsed = parseInt(hMatch.color.slice(1), 16);
          if (isFinite(parsed)) {
            ballHex = parsed;
            emissiveHex = parsed;
            g.name = 'emotion_ball_neutral_evo_' + helperInfluenceId;
          }
        }
      }
      var dotMat = stdMat(ballHex, 0.32, 0.12, emissiveHex, 0.34);
      var sphere = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), dotMat);
      g.add(sphere);
    }
    return g;
  }

  function buildEvolutionAccents(alignment, evolved) {
    if (!evolved) return null;
    var g = new THREE.Group();
    g.name = 'evo_accents_' + alignment;

    if (alignment === 'hero') {
      var feather = stdMat(0xfffde7, 0.48, 0.08, 0xffe082, 0.28);
      var featherTip = stdMat(0xffecb3, 0.45, 0.1, 0xffd54f, 0.35);
      [-1, 1].forEach(function (side) {
        var wing = new THREE.Group();
        wing.position.set(side * 0.2, 0.56, -0.18);
        wing.rotation.y = side * -0.45;
        var f1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.035), feather);
        f1.position.set(side * 0.16, 0.1, 0); f1.rotation.z = side * 0.42;
        var f2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.032), featherTip);
        f2.position.set(side * 0.12, 0.0, 0); f2.rotation.z = side * 0.22;
        var f3 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.03), feather);
        f3.position.set(side * 0.09, -0.09, 0); f3.rotation.z = side * 0.04;
        wing.add(f1, f2, f3);
        g.add(wing);
      });
    } else if (alignment === 'dark') {
      var hornMat = stdMat(0x2d1437, 0.42, 0.35, 0xaa00ff, 0.38);
      var batMat = stdMat(0x3a1c4f, 0.55, 0.15, 0xd500f9, 0.32);
      var edgeMat = stdMat(0xff1744, 0.35, 0.25, 0xff1744, 0.45);
      [-1, 1].forEach(function (side) {
        var horn = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.22, 6), hornMat);
        horn.position.set(side * 0.16, 1.07, 0.04);
        horn.rotation.z = side * -0.42; horn.rotation.x = 0.2;
        g.add(horn);
        var wing = new THREE.Group();
        wing.position.set(side * 0.2, 0.56, -0.18);
        wing.rotation.y = side * -0.42;
        var mem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.03), batMat);
        mem.position.set(side * 0.15, 0.04, 0); mem.rotation.z = side * 0.35;
        var sp = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 5), edgeMat);
        sp.position.set(side * 0.28, 0.12, 0); sp.rotation.z = side * -0.5;
        wing.add(mem, sp);
        g.add(wing);
      });
    } else {
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.025, 6, 18),
        stdMat(0x4dd0e1, 0.3, 0.35, 0x80deea, 0.4)
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 0.42;
      g.add(ring);
    }

    return g.children.length > 0 ? g : null;
  }

  // Spoiler-free evolution cocoon: identical pearl-white / soft iridescent cyan shell for ALL alignments
  function buildCocoonMesh() {
    var g = new THREE.Group();
    g.name = 'evo_cocoon';
    var mainCol = 0xf4fdff;
    var emCol = 0xe0f7fa;
    var ringCol = 0xb2ebf2;

    var shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 16, 14),
      new THREE.MeshStandardMaterial({
        color: mainCol,
        roughness: 0.24,
        metalness: 0.16,
        emissive: new THREE.Color(emCol),
        emissiveIntensity: 0.62,
        transparent: true,
        opacity: 0.95,
      })
    );
    shell.scale.set(0.92, 1.24, 0.92);
    shell.position.y = 0.78;
    g.add(shell);

    var halo1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.85 })
    );
    halo1.position.y = 0.78; halo1.rotation.x = Math.PI * 0.42;
    var halo2 = halo1.clone();
    halo2.rotation.y = Math.PI * 0.5; halo2.rotation.x = Math.PI * 0.35;
    g.add(halo1, halo2);

    g.userData = { shell: shell, halo1: halo1, halo2: halo2 };
    return g;
  }

  // ---- Crisp Canvas-Drawn Musical Note Sprite (Zero Emojis / Text Glyphs!) ----
  var _noteTexCache = Object.create(null);
  function getNoteTexture(colorHex) {
    var col = colorHex || '#ec407a';
    if (_noteTexCache[col]) return _noteTexCache[col];
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = col;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // White outline backing for readability
    ctx.beginPath();
    ctx.ellipse(22, 46, 11, 8, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
    ctx.fillRect(29, 14, 6.5, 32);
    ctx.beginPath();
    ctx.moveTo(31, 14);
    ctx.quadraticCurveTo(50, 16, 48, 30);
    ctx.quadraticCurveTo(42, 24, 34, 24);
    ctx.closePath();
    ctx.fill();
    // Tiny highlight dot
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(19, 44, 3.5, 2.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    _noteTexCache[col] = tex;
    return tex;
  }

  function createNoteSprite(colorHex, size) {
    var mat = new THREE.SpriteMaterial({
      map: getNoteTexture(colorHex || '#ec407a'),
      transparent: true,
      depthWrite: false,
    });
    var sp = new THREE.Sprite(mat);
    var s = size || 0.28;
    sp.scale.set(s, s, 1);
    return sp;
  }

  function createThoughtBubble() {
    var g = new THREE.Group();
    g.name = 'chao_thought_bubble';
    var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
    var dot1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), mat);
    dot1.position.set(0.18, 0.0, 0.02);
    var dot2 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), mat);
    dot2.position.set(0.28, 0.14, 0.02);
    var cloud = new THREE.Group();
    cloud.position.set(0.36, 0.36, 0.02);
    [[-0.14, 0, 0.12], [0.14, -0.01, 0.12], [0, 0.07, 0.15], [0, -0.04, 0.13]].forEach(function (p) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(p[2], 9, 7), mat);
      s.position.set(p[0], p[1], 0);
      cloud.add(s);
    });
    var dotA = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), new THREE.MeshBasicMaterial({ color: 0x29b6f6 }));
    dotA.position.set(-0.08, 0.01, 0.14);
    var dotB = dotA.clone(); dotB.position.x = 0;
    var dotC = dotA.clone(); dotC.position.x = 0.08;
    cloud.add(dotA, dotB, dotC);
    g.add(dot1, dot2, cloud);
    g.userData = { cloud: cloud, dots: [dotA, dotB, dotC] };
    return g;
  }

  // ---- All 17 Lightweight Procedural Classroom Props (Aligned to Chao Hands, Zero Head/Body Clipping!) ----
  function buildClassroomProp(classId) {
    var g = new THREE.Group();
    g.name = 'class_prop_' + classId;
    g.userData = { classId: classId };

    if (classId === 'band') {
      // Golden trumpet held forward with mouthpiece near mouth & valves between both hands
      var brass = stdMat(0xffc107, 0.24, 0.78, 0xf59e0b, 0.12);
      var darkBrass = stdMat(0xd97706, 0.3, 0.75);
      var horn = new THREE.Group();
      horn.position.set(0, 0.50, 0.40);
      var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.40, 10), brass);
      tube.rotation.x = Math.PI * 0.5;
      tube.position.z = 0.16;
      var bell = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.18, 14, 1, true), brass);
      bell.rotation.x = -Math.PI * 0.5;
      bell.position.z = 0.38;
      bell.material.side = THREE.DoubleSide;
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 6, 16), darkBrass);
      rim.position.z = 0.46;
      var mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.024, 0.07, 8), darkBrass);
      mouth.rotation.x = Math.PI * 0.5;
      mouth.position.z = -0.05;
      horn.add(tube, bell, rim, mouth);
      for (var vi = -1; vi <= 1; vi++) {
        var val = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.08, 6), darkBrass);
        val.position.set(0, 0.045, 0.13 + vi * 0.045);
        horn.add(val);
      }
      g.add(horn);
      g.userData.horn = horn;
    } else if (classId === 'archeology') {
      // Trowel handle gripped in right hand + dirt mound with shiny gem clear of feet
      var trowel = new THREE.Group();
      trowel.position.set(0.32, 0.38, 0.34);
      var tHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.18, 8), stdMat(0x8d6e63, 0.85));
      tHandle.position.y = 0.02;
      var tBlade = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), stdMat(0xb0bec5, 0.32, 0.72));
      tBlade.rotation.x = Math.PI;
      tBlade.scale.set(1.0, 1.0, 0.28);
      tBlade.position.y = -0.15;
      trowel.add(tHandle, tBlade);
      var mound = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), stdMat(0x795548, 0.95));
      mound.scale.set(1.2, 0.42, 1.05);
      mound.position.set(0.14, 0.07, 0.68);
      var relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), stdMat(0xffd54f, 0.26, 0.65, 0xffa000, 0.22));
      relic.position.set(0.14, 0.17, 0.68);
      g.add(trowel, mound, relic);
      g.userData.trowel = trowel;
      g.userData.relic = relic;
    } else if (classId === 'choir') {
      // Open songbook cradled cleanly between both outstretched hands + floating music notes
      var book = new THREE.Group();
      book.position.set(0, 0.37, 0.43);
      var cover = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.23, 0.028), stdMat(0xec407a, 0.62));
      var pageL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.19, 0.024), stdMat(0xfffdf5, 0.9));
      pageL.position.set(-0.09, 0, 0.02); pageL.rotation.y = 0.18;
      var pageR = pageL.clone(); pageR.position.x = 0.09; pageR.rotation.y = -0.18;
      book.add(cover, pageL, pageR);
      var notes = [
        createNoteSprite('#ec407a', 0.25),
        createNoteSprite('#ffca28', 0.21),
        createNoteSprite('#29b6f6', 0.23),
      ];
      notes.forEach(function (n, ni) {
        n.position.set(-0.28 + ni * 0.28, 1.05 + ni * 0.15, 0.38);
        g.add(n);
      });
      g.add(book);
      g.userData.book = book;
      g.userData.notes = notes;
    } else if (classId === 'pe') {
      // Front-press mini barbell gripped right across both hands (zero floating overhead gap!)
      var bar = new THREE.Group();
      bar.position.set(0, 0.40, 0.44);
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.04, 8), stdMat(0xcfd8dc, 0.28, 0.82));
      rod.rotation.z = Math.PI * 0.5;
      bar.add(rod);
      [-0.46, 0.46].forEach(function (px) {
        var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.075, 12), stdMat(0xef5350, 0.45, 0.2));
        plate.rotation.z = Math.PI * 0.5; plate.position.x = px;
        var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.095, 10), stdMat(0xffd54f, 0.4, 0.5));
        cap.rotation.z = Math.PI * 0.5; cap.position.x = px;
        bar.add(plate, cap);
      });
      g.add(bar);
      g.userData.bar = bar;
    } else if (classId === 'drama') {
      // Flowing velvet cape clearly behind shoulders + comedy mask stick gripped in right hand
      var cape = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.40, 0.036), stdMat(0x8e24aa, 0.78));
      cape.position.set(0, 0.30, -0.34);
      cape.rotation.x = 0.42;
      var maskGrp = new THREE.Group();
      maskGrp.position.set(0.32, 0.39, 0.37);
      var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.28, 6), stdMat(0xffd54f, 0.3, 0.7));
      stick.position.y = 0.06;
      var faceShape = new THREE.Shape();
      faceShape.absellipse(0, 0, 0.125, 0.155, 0, Math.PI * 2, false, 0);
      [-0.044, 0.044].forEach(function (ex) {
        var hole = new THREE.Path();
        hole.absellipse(ex, 0.038, 0.025, 0.03, 0, Math.PI * 2, true, 0);
        faceShape.holes.push(hole);
      });
      var mGeo = new THREE.ExtrudeGeometry(faceShape, { depth: 0.026, bevelEnabled: false });
      var maskMesh = new THREE.Mesh(mGeo, stdMat(0xfffdf5, 0.45));
      maskMesh.position.set(0, 0.24, -0.013);
      var smile = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 5, 10, Math.PI), stdMat(0x8e24aa, 0.5));
      smile.position.set(0, 0.20, 0.02); smile.rotation.z = Math.PI;
      maskGrp.add(stick, maskMesh, smile);
      g.add(cape, maskGrp);
      g.userData.cape = cape;
      g.userData.mask = maskGrp;
    } else if (classId === 'history') {
      // Parchment scroll in LEFT hand + brass magnifying glass held in RIGHT hand (no overlap!)
      var scroll = new THREE.Group();
      scroll.position.set(-0.29, 0.39, 0.45);
      var sheet = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.022), stdMat(0xfef3c7, 0.9));
      var topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.32, 10), stdMat(0xd9a05b, 0.8));
      topRoll.rotation.z = Math.PI * 0.5; topRoll.position.y = 0.12;
      var botRoll = topRoll.clone(); botRoll.position.y = -0.12;
      scroll.add(sheet, topRoll, botRoll);
      var mag = new THREE.Group();
      mag.position.set(0.30, 0.38, 0.42);
      var mHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.20, 8), stdMat(0x6d4c41, 0.82));
      mHandle.position.set(0, 0.06, 0);
      var mRim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.017, 7, 16), stdMat(0xffc107, 0.28, 0.78));
      mRim.position.set(-0.02, 0.22, 0.01);
      var mLens = new THREE.Mesh(new THREE.CircleGeometry(0.081, 14), new THREE.MeshStandardMaterial({ color: 0xb3e5fc, transparent: true, opacity: 0.42, roughness: 0.1, side: THREE.DoubleSide }));
      mLens.position.copy(mRim.position);
      mag.add(mHandle, mRim, mLens);
      g.add(scroll, mag);
      g.userData.scroll = scroll;
      g.userData.mag = mag;
    } else if (classId === 'science') {
      // Conical beaker gripped comfortably in right hand clear of head + fizzy bubbles
      var flask = new THREE.Group();
      flask.position.set(0.34, 0.38, 0.42);
      var glass = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0xe1f5fe, transparent: true, opacity: 0.5, roughness: 0.12 }));
      glass.position.y = 0.02;
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.13, 10), new THREE.MeshStandardMaterial({ color: 0xe1f5fe, transparent: true, opacity: 0.52, roughness: 0.12 }));
      neck.position.y = 0.16;
      var liquid = new THREE.Mesh(new THREE.ConeGeometry(0.112, 0.135, 12), stdMat(0x26c6da, 0.2, 0.1, 0x00e5ff, 0.45));
      liquid.position.y = -0.02;
      flask.add(glass, neck, liquid);
      var bubs = [];
      for (var bi = 0; bi < 3; bi++) {
        var b = new THREE.Mesh(new THREE.SphereGeometry(0.036 + bi * 0.009, 7, 6), stdMat(bi === 1 ? 0x69f0ae : 0x40c4ff, 0.2, 0.1, 0x00e5ff, 0.35));
        b.position.set((bi - 1) * 0.045, 0.28 + bi * 0.11, 0);
        flask.add(b);
        bubs.push(b);
      }
      g.add(flask);
      g.userData.flask = flask;
      g.userData.bubs = bubs;
    } else if (classId === 'smithing') {
      // Anvil clear in front + hammer handle pivoted straight through right hand
      var anvilGrp = new THREE.Group();
      anvilGrp.position.set(0.06, 0, 0.72);
      var stump = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.26, 10), stdMat(0x795548, 0.92));
      stump.position.y = 0.13;
      var iron = stdMat(0x546e7a, 0.35, 0.78);
      var aBase = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.20), iron);
      aBase.position.y = 0.30;
      var aTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.19), iron);
      aTop.position.y = 0.40;
      var aHorn = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.18, 8), iron);
      aHorn.rotation.z = -Math.PI * 0.5; aHorn.position.set(0.28, 0.40, 0);
      anvilGrp.add(stump, aBase, aTop, aHorn);
      var hammer = new THREE.Group();
      hammer.position.set(0.33, 0.39, 0.34);
      var hStick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.36, 7), stdMat(0x8d6e63, 0.88));
      hStick.position.y = 0.15;
      var hHead = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.11, 0.11), stdMat(0x37474f, 0.32, 0.85));
      hHead.position.y = 0.33;
      hammer.add(hStick, hHead);
      g.add(anvilGrp, hammer);
      g.userData.hammer = hammer;
    } else if (classId === 'farming') {
      // Watering can handle gripped in right hand, spout pouring over pot clear in front
      var can = new THREE.Group();
      can.position.set(0.34, 0.40, 0.42);
      var cBody = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.19, 10), stdMat(0x43a047, 0.45));
      cBody.position.set(-0.08, -0.02, 0.04);
      var spout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.034, 0.22, 8), stdMat(0x66bb6a, 0.45));
      spout.rotation.z = 0.92; spout.position.set(-0.22, 0.04, 0.04);
      var cHandle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.017, 6, 12, Math.PI * 1.4), stdMat(0x2e7d32, 0.5));
      cHandle.position.set(0.01, 0.0, 0.04); cHandle.rotation.z = -1.2;
      can.add(cBody, spout, cHandle);
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, 0.19, 10), stdMat(0xd8704a, 0.8));
      pot.position.set(-0.18, 0.095, 0.68);
      var sprout = new THREE.Group();
      sprout.position.set(-0.18, 0.19, 0.68);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.25, 6), stdMat(0x66bb6a, 0.72));
      stem.position.y = 0.125;
      var lL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 5), stdMat(0x81c784, 0.7));
      lL.scale.set(1.25, 0.38, 0.8); lL.position.set(-0.095, 0.23, 0); lL.rotation.z = 0.4;
      var lR = lL.clone(); lR.position.x = 0.095; lR.rotation.z = -0.4;
      var bud = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), stdMat(0xffd54f, 0.5));
      bud.position.y = 0.28;
      sprout.add(stem, lL, lR, bud);
      g.add(can, pot, sprout);
      g.userData.can = can;
      g.userData.sprout = sprout;
    } else if (classId === 'baking') {
      // Mixing bowl + spoon angled directly from right hand into bowl + pink cupcake clear left
      var bowl = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), stdMat(0xfff3e0, 0.45));
      bowl.position.set(0.0, 0.24, 0.58);
      bowl.material.side = THREE.DoubleSide;
      var spoon = new THREE.Group();
      spoon.position.set(0.24, 0.38, 0.38);
      var sStick = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.36, 7), stdMat(0xc8a165, 0.85));
      sStick.position.set(-0.08, -0.04, 0.08);
      sStick.rotation.x = -0.78;
      sStick.rotation.z = -0.68;
      var sHead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 6), stdMat(0xc8a165, 0.85));
      sHead.scale.set(1, 0.45, 1.3);
      sHead.position.set(-0.18, -0.14, 0.19);
      spoon.add(sStick, sHead);
      var cupcake = new THREE.Group();
      cupcake.position.set(-0.36, 0.20, 0.58);
      var wrapper = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.075, 0.13, 10), stdMat(0xffcc80, 0.85));
      var frosting = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.13, 10), stdMat(0xf48fb1, 0.55));
      frosting.position.y = 0.12;
      var cherry = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 6), stdMat(0xe53935, 0.3));
      cherry.position.y = 0.195;
      cupcake.add(wrapper, frosting, cherry);
      g.add(bowl, spoon, cupcake);
      g.userData.spoon = spoon;
      g.userData.cupcake = cupcake;
    } else if (classId === 'fishing') {
      // Fishing rod gripped tightly in right hand, angled clear of face
      var rod = new THREE.Group();
      rod.position.set(0.30, 0.37, 0.20);
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.96, 7), stdMat(0x8d6e63, 0.82));
      pole.rotation.x = 0.96; pole.position.set(0.02, 0.24, 0.38);
      var line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.52, 4), new THREE.MeshBasicMaterial({ color: 0xe0f7fa }));
      line.position.set(0.02, 0.26, 0.77);
      var bobber = new THREE.Group();
      bobber.position.set(0.02, 0.02, 0.77);
      var bTop = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), stdMat(0xef5350, 0.35));
      var bBot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), stdMat(0xffffff, 0.4));
      bobber.add(bTop, bBot);
      rod.add(pole, line, bobber);
      g.add(rod);
      g.userData.rod = rod;
      g.userData.line = line;
      g.userData.bobber = bobber;
    } else if (classId === 'weaving') {
      // Embroidery hoop framed cleanly between both hands + gliding shuttle
      var frame = new THREE.Group();
      frame.position.set(0, 0.37, 0.48);
      var hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 7, 16), stdMat(0x8d6e63, 0.82));
      var yarn1 = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 14), stdMat(0xec407a, 0.8));
      var yarn2 = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 12), stdMat(0xffd54f, 0.8));
      frame.add(hoop, yarn1, yarn2);
      var shuttle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.045), stdMat(0x29b6f6, 0.5));
      shuttle.position.set(0, 0.37, 0.51);
      g.add(frame, shuttle);
      g.userData.shuttle = shuttle;
      g.userData.yarn1 = yarn1;
    } else if (classId === 'tailoring') {
      // Scissors rings gripped cleanly in RIGHT hand snipping ribbon held by LEFT hand
      var scis = new THREE.Group();
      scis.position.set(0.26, 0.38, 0.38);
      var sMat = stdMat(0xcfd8dc, 0.25, 0.85);
      var hMat = stdMat(0x7e57c2, 0.45);
      var b1 = new THREE.Group();
      var bl1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.016), sMat);
      bl1.position.x = -0.14;
      var rg1 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.013, 6, 10), hMat);
      rg1.position.set(0.02, 0.028, 0);
      b1.add(bl1, rg1);
      var b2 = new THREE.Group();
      var bl2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.016), sMat);
      bl2.position.x = -0.14;
      var rg2 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.013, 6, 10), hMat);
      rg2.position.set(0.02, -0.028, 0);
      b2.add(bl2, rg2);
      scis.add(b1, b2);
      var ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.02), stdMat(0xff6f91, 0.55));
      ribbon.position.set(-0.18, 0.37, 0.44);
      g.add(scis, ribbon);
      g.userData.b1 = b1;
      g.userData.b2 = b2;
      g.userData.ribbon = ribbon;
    } else if (classId === 'jestering') {
      // 3 bright juggling balls orbiting clear IN FRONT of the face & above the hands
      var cols = [0xef5350, 0xffd54f, 0x29b6f6];
      var balls = cols.map(function (c) {
        var bm = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), stdMat(c, 0.35, 0.1));
        g.add(bm);
        return bm;
      });
      g.userData.balls = balls;
    } else if (classId === 'cooking') {
      // Frying pan handle angled straight back into RIGHT hand + flipping golden pancake
      var pan = new THREE.Group();
      pan.position.set(0.28, 0.38, 0.25);
      var pMat = stdMat(0x37474f, 0.35, 0.72);
      var pHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.36, 7), stdMat(0x6d4c41, 0.8));
      pHandle.rotation.x = Math.PI * 0.5;
      pHandle.rotation.z = 0.38;
      pHandle.position.set(-0.07, 0.0, 0.14);
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.058, 14), pMat);
      base.position.set(-0.16, -0.01, 0.33);
      var cake = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.034, 12), stdMat(0xffb74d, 0.72));
      cake.position.set(-0.16, 0.06, 0.33);
      pan.add(base, pHandle, cake);
      g.add(pan);
      g.userData.pan = pan;
      g.userData.cake = cake;
    } else if (classId === 'woodcutting') {
      // Wooden log clear in front + chopping axe gripped right in RIGHT hand
      var log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.34, 10), stdMat(0x6d4c41, 0.94));
      log.position.set(-0.04, 0.17, 0.70);
      var logTop = new THREE.Mesh(new THREE.CircleGeometry(0.165, 10), stdMat(0xdca974, 0.9));
      logTop.rotation.x = -Math.PI * 0.5; logTop.position.set(-0.04, 0.342, 0.70);
      var axe = new THREE.Group();
      axe.position.set(0.32, 0.39, 0.34);
      var aStick = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.027, 0.40, 7), stdMat(0x8d6e63, 0.88));
      aStick.position.y = 0.16;
      var aBlade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.19), stdMat(0xb0bec5, 0.3, 0.82));
      aBlade.position.set(0, 0.32, 0.08);
      axe.add(aStick, aBlade);
      g.add(log, logTop, axe);
      g.userData.axe = axe;
    } else if (classId === 'painting') {
      // Mini easel clear left-front + paintbrush handle gripped cleanly in RIGHT hand pointing to canvas
      var easel = new THREE.Group();
      easel.position.set(-0.24, 0, 0.64);
      easel.rotation.y = 0.34;
      var wood = stdMat(0x8d6e63, 0.85);
      var legL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.82, 6), wood);
      legL.position.set(-0.18, 0.40, 0); legL.rotation.z = -0.14;
      var legR = legL.clone(); legR.position.x = 0.18; legR.rotation.z = 0.14;
      var legB = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.78, 6), wood);
      legB.position.set(0, 0.37, -0.2); legB.rotation.x = 0.32;
      var canvasM = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.34, 0.03), stdMat(0xfffdf5, 0.85));
      canvasM.position.set(0, 0.54, 0.04); canvasM.rotation.x = -0.12;
      var blob1 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), stdMat(0xef5350, 0.5));
      blob1.scale.set(1.3, 0.7, 0.2); blob1.position.set(-0.08, 0.60, 0.06);
      var blob2 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), stdMat(0x29b6f6, 0.5));
      blob2.scale.set(1.2, 0.8, 0.2); blob2.position.set(0.08, 0.51, 0.06);
      var blob3 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 6), stdMat(0xffd54f, 0.5));
      blob3.scale.set(1.1, 0.9, 0.2); blob3.position.set(0.0, 0.46, 0.06);
      easel.add(legL, legR, legB, canvasM, blob1, blob2, blob3);
      var brush = new THREE.Group();
      brush.position.set(0.28, 0.39, 0.35);
      var bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.021, 0.34, 6), stdMat(0x5d4037, 0.85));
      bHandle.rotation.x = 1.05;
      bHandle.rotation.z = 0.72;
      bHandle.position.set(-0.08, 0.06, 0.11);
      var bTip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.085, 6), stdMat(0x29b6f6, 0.4));
      bTip.rotation.x = 1.05;
      bTip.rotation.z = 0.72;
      bTip.position.set(-0.19, 0.12, 0.24);
      brush.add(bHandle, bTip);
      g.add(easel, brush);
      g.userData.brush = brush;
      g.userData.blob = blob2;
    }

    return g;
  }

  function animateClassroomProp(prop, classId, t) {
    if (!prop || !prop.userData) return;
    var u = prop.userData;
    var s = Math.sin(t);
    var c = Math.cos(t);

    if (classId === 'band' && u.horn) {
      u.horn.rotation.x = Math.sin(t * 2) * 0.1 - 0.08;
      u.horn.position.y = 0.49 + Math.abs(Math.sin(t * 1.5)) * 0.04;
      u.horn.scale.setScalar(1 + Math.max(0, Math.sin(t * 3.0)) * 0.06);
    } else if (classId === 'archeology' && u.trowel) {
      u.trowel.rotation.x = -0.35 + s * 0.55;
      if (u.relic) u.relic.rotation.y = t * 1.8;
    } else if (classId === 'choir' && u.notes) {
      if (u.book) u.book.rotation.x = Math.sin(t * 1.4) * 0.07;
      u.notes.forEach(function (n, ni) {
        var cyc = ((t * 0.36 + ni * 0.33) % 1);
        n.position.y = 0.90 + cyc * 0.90;
        n.position.x = -0.3 + ni * 0.3 + Math.sin(t * 1.6 + ni * 2.1) * 0.12;
        n.material.opacity = Math.sin(cyc * Math.PI);
      });
    } else if (classId === 'pe' && u.bar) {
      u.bar.position.y = 0.34 + ((s + 1) * 0.5) * 0.22;
      u.bar.rotation.z = Math.sin(t * 0.5) * 0.04;
    } else if (classId === 'drama' && u.mask) {
      u.mask.rotation.z = Math.sin(t * 0.9) * 0.16;
      u.mask.rotation.x = s * 0.1;
      if (u.cape) u.cape.rotation.x = 0.42 + Math.abs(s) * 0.24;
    } else if (classId === 'history' && u.mag) {
      u.mag.rotation.z = Math.sin(t * 0.9) * 0.18;
      u.mag.rotation.y = c * 0.12;
      if (u.scroll) u.scroll.rotation.z = Math.sin(t * 0.6) * 0.06;
    } else if (classId === 'science' && u.flask) {
      u.flask.rotation.z = Math.sin(t * 2.1) * 0.18;
      if (u.bubs) {
        u.bubs.forEach(function (b, bi) {
          var cyc = (t * 0.5 + bi * 0.33) % 1;
          b.position.y = 0.24 + cyc * 0.5;
          b.scale.setScalar(0.65 + (1 - cyc) * 0.55);
        });
      }
    } else if (classId === 'smithing' && u.hammer) {
      u.hammer.rotation.x = -0.35 + Math.pow(Math.abs(s), 0.7) * 1.15;
    } else if (classId === 'farming' && u.can) {
      u.can.rotation.z = 0.1 + ((s + 1) * 0.5) * 0.45;
      if (u.sprout) {
        var grow = 0.65 + ((Math.sin(t * 0.45) + 1) * 0.5) * 0.6;
        u.sprout.scale.setScalar(grow);
      }
    } else if (classId === 'baking' && u.spoon) {
      u.spoon.rotation.y = Math.sin(t * 1.8) * 0.28;
      u.spoon.rotation.x = Math.cos(t * 1.8) * 0.12;
      if (u.cupcake) u.cupcake.rotation.y = t * 1.2;
    } else if (classId === 'fishing' && u.rod) {
      u.rod.rotation.x = Math.sin(t * 1.2) * 0.12;
      if (u.bobber) u.bobber.position.y = 0.01 + Math.abs(Math.sin(t * 2.8)) * 0.05;
    } else if (classId === 'weaving' && u.shuttle) {
      u.shuttle.position.x = Math.sin(t * 1.9) * 0.22;
      u.shuttle.position.y = 0.37 + Math.sin(t * 3.8) * 0.035;
      if (u.yarn1) u.yarn1.rotation.z = t * 0.8;
    } else if (classId === 'tailoring' && u.b1 && u.b2) {
      var snip = Math.abs(Math.sin(t * 2.8)) * 0.38;
      u.b1.rotation.z = snip;
      u.b2.rotation.z = -snip;
      if (u.ribbon) u.ribbon.rotation.z = Math.sin(t * 1.6) * 0.12;
    } else if (classId === 'jestering' && u.balls) {
      u.balls.forEach(function (bm, bi) {
        var ph = t * 1.9 + (bi * Math.PI * 2) / 3;
        bm.position.set(Math.cos(ph) * 0.48, 0.94 + Math.sin(ph) * 0.34, 0.50 + Math.sin(ph * 2) * 0.06);
      });
    } else if (classId === 'cooking' && u.pan && u.cake) {
      var flip = Math.max(0, Math.sin(t * 1.8));
      u.pan.rotation.x = -flip * 0.24;
      u.cake.position.y = 0.06 + flip * 0.50;
      u.cake.rotation.x = flip * Math.PI * 2;
    } else if (classId === 'woodcutting' && u.axe) {
      u.axe.rotation.x = -0.3 + Math.max(0, s) * 1.1;
    } else if (classId === 'painting' && u.brush) {
      u.brush.rotation.z = Math.sin(t * 2.2) * 0.18;
      u.brush.rotation.y = Math.cos(t * 3.1) * 0.14;
      if (u.blob) u.blob.scale.set(1.2 + s * 0.15, 0.8 + c * 0.15, 0.2);
    }
  }

  function buildOlympicMedalMesh() {
    var g = new THREE.Group();
    g.name = 'trophy_olympic_medal';

    var goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      roughness: 0.20,
      metalness: 0.88,
      emissive: new THREE.Color(0x9a6700),
      emissiveIntensity: 0.16,
    });
    var goldRimMat = new THREE.MeshStandardMaterial({
      color: 0xffea70,
      roughness: 0.16,
      metalness: 0.92,
      emissive: new THREE.Color(0xb8860b),
      emissiveIntensity: 0.18,
    });
    var redMat = new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.58, metalness: 0.05 });
    var whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62, metalness: 0.04 });
    var blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58, metalness: 0.05 });

    // Striped neck collar ribbon sitting snugly around the Chao's upper chest/neck
    var collar = new THREE.Group();
    collar.position.set(0, 0.555, 0.005);
    collar.rotation.x = 0.22;

    var cRed = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.024, 10, 28), redMat);
    cRed.rotation.x = Math.PI * 0.5;
    cRed.position.y = 0.022;
    var cWhite = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 10, 28), whiteMat);
    cWhite.rotation.x = Math.PI * 0.5;
    cWhite.position.y = 0.0;
    var cBlue = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.024, 10, 28), blueMat);
    cBlue.rotation.x = Math.PI * 0.5;
    cBlue.position.y = -0.022;
    collar.add(cRed, cWhite, cBlue);
    g.add(collar);

    // Bold V-ribbon straps draping down from collar sides to the front medallion
    [-1, 1].forEach(function (side) {
      var strap = new THREE.Group();
      strap.position.set(side * 0.072, 0.495, 0.232);
      strap.rotation.z = side * 0.46;
      strap.rotation.x = -0.34;
      var sRed = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.17, 0.018), redMat);
      sRed.position.x = -side * 0.022;
      var sWhite = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.17, 0.018), whiteMat);
      var sBlue = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.17, 0.018), blueMat);
      sBlue.position.x = side * 0.022;
      strap.add(sRed, sWhite, sBlue);
      g.add(strap);
    });

    // Chunky glossy gold medallion + bail ring hanging on upper chest (above belt!)
    var medalWrap = new THREE.Group();
    medalWrap.position.set(0, 0.425, 0.285);
    medalWrap.rotation.x = -0.22; // tilts slightly upward to read clearly from 50-deg camera

    var bail = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 8, 16), goldRimMat);
    bail.position.set(0, 0.118, 0);
    medalWrap.add(bail);

    var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.042, 24), goldMat);
    disc.rotation.x = Math.PI * 0.5;
    medalWrap.add(disc);

    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.019, 10, 28), goldRimMat);
    rim.position.z = 0.016;
    medalWrap.add(rim);

    // Colorful embossed Olympic-style emblem rings on front face
    var ringColors = [0x1d4ed8, 0xe53935, 0x16a34a];
    var ringCoords = [[-0.038, 0.015], [0.038, 0.015], [0, -0.025]];
    ringCoords.forEach(function (rc, ri) {
      var rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.028, 0.0085, 8, 16),
        new THREE.MeshStandardMaterial({ color: ringColors[ri], roughness: 0.35, metalness: 0.25 })
      );
      rMesh.position.set(rc[0], rc[1], 0.026);
      medalWrap.add(rMesh);
    });

    // Center raised star emblem stud
    var starStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), goldRimMat);
    starStud.position.set(0, 0.056, 0.028);
    medalWrap.add(starStud);

    g.add(medalWrap);
    return g;
  }

  function buildChampionshipBeltMesh() {
    var g = new THREE.Group();
    g.name = 'trophy_championship_belt';

    var leatherMat = new THREE.MeshStandardMaterial({
      color: 0x1e1e24,
      roughness: 0.62,
      metalness: 0.10,
    });
    var goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      roughness: 0.18,
      metalness: 0.90,
      emissive: new THREE.Color(0x9a6700),
      emissiveIntensity: 0.18,
    });
    var brightGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffec80,
      roughness: 0.14,
      metalness: 0.94,
      emissive: new THREE.Color(0xc28a00),
      emissiveIntensity: 0.22,
    });
    var rubyMat = new THREE.MeshStandardMaterial({
      color: 0xe53935,
      roughness: 0.16,
      metalness: 0.35,
      emissive: new THREE.Color(0x9b1c1c),
      emissiveIntensity: 0.35,
    });
    var pearlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.25,
      emissive: new THREE.Color(0xf8fafc),
      emissiveIntensity: 0.18,
    });

    // Thick black leather waist strap hugging the Chao's lower torso/waist
    var strapGroup = new THREE.Group();
    strapGroup.position.set(0, 0.235, 0.0);

    var strap = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.056, 12, 32), leatherMat);
    strap.rotation.x = Math.PI * 0.5;
    strap.scale.set(1.06, 1.02, 1.38);
    strapGroup.add(strap);

    // Metallic gold trim rivets along the side strap
    for (var ri = 0; ri < 12; ri++) {
      var ang = (ri / 12) * Math.PI * 2;
      if (Math.cos(ang - Math.PI * 0.5) > 0.45) continue; // front covered by center plate
      var rx = Math.sin(ang) * 0.295;
      var rz = Math.cos(ang) * 0.285;
      var stud = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), brightGoldMat);
      stud.position.set(rx, 0.0, rz);
      strapGroup.add(stud);
    }

    // Giant WWE-style beveled gold center plate tilted upward for 50-deg garden view clarity
    var centerPlate = new THREE.Group();
    centerPlate.position.set(0, 0.025, 0.295);
    centerPlate.rotation.x = -0.20;

    var mainBacking = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.205, 0.044), goldMat);
    centerPlate.add(mainBacking);

    var topArch = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.044, 20), goldMat);
    topArch.rotation.x = Math.PI * 0.5;
    topArch.scale.set(1.06, 1.0, 0.55);
    topArch.position.set(0, 0.075, 0);
    centerPlate.add(topArch);

    var innerBevel = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.145, 0.056), leatherMat);
    innerBevel.position.set(0, 0, 0.008);
    centerPlate.add(innerBevel);

    // Raised gold relief crest inside center plate
    var crestRing = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.016, 8, 20), brightGoldMat);
    crestRing.position.set(0, 0.0, 0.042);
    centerPlate.add(crestRing);

    var crestDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), brightGoldMat);
    crestDiamond.scale.set(0.95, 1.15, 0.45);
    crestDiamond.position.set(0, 0.0, 0.048);
    centerPlate.add(crestDiamond);

    var centerRuby = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), rubyMat);
    centerRuby.scale.set(1.0, 1.0, 0.65);
    centerRuby.position.set(0, 0.0, 0.064);
    centerPlate.add(centerRuby);

    // Red & white gem studs around the championship plate frame
    [-0.125, -0.065, 0.065, 0.125].forEach(function (gx, gi) {
      var gemTop = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), gi % 2 === 0 ? rubyMat : pearlMat);
      gemTop.position.set(gx, 0.088, 0.029);
      var gemBot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), gi % 2 === 0 ? pearlMat : rubyMat);
      gemBot.position.set(gx, -0.088, 0.029);
      centerPlate.add(gemTop, gemBot);
    });

    strapGroup.add(centerPlate);

    // Two smaller gold side plates flanking the center plate
    [-1, 1].forEach(function (side) {
      var sidePlate = new THREE.Group();
      sidePlate.position.set(side * 0.245, 0.01, 0.195);
      sidePlate.rotation.y = side * 0.88;
      sidePlate.rotation.x = -0.14;

      var sBase = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.13, 0.036), goldMat);
      var sTrim = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), brightGoldMat);
      sTrim.scale.set(1.0, 1.1, 0.4);
      sTrim.position.set(0, 0, 0.026);
      var sGem = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), rubyMat);
      sGem.position.set(0, 0, 0.036);
      sidePlate.add(sBase, sTrim, sGem);
      strapGroup.add(sidePlate);
    });

    g.add(strapGroup);
    return g;
  }

  root.ChaoPlayAttachments = {
    buildAnimalSlotMesh: buildAnimalSlotMesh,
    buildStandaloneAnimalMesh: buildStandaloneAnimalMesh,
    buildHelperMorphGroup: buildHelperMorphGroup,
    getHelperMorphSpec: getHelperMorphSpec,
    HELPER_MORPH_SPECS: HELPER_MORPH_SPECS,
    buildHatMesh: buildHatMesh,
    buildCupOutfitMesh: buildCupOutfitMesh,
    buildEmotionBall: buildEmotionBall,
    buildEvolutionAccents: buildEvolutionAccents,
    buildCocoonMesh: buildCocoonMesh,
    buildOlympicMedalMesh: buildOlympicMedalMesh,
    buildChampionshipBeltMesh: buildChampionshipBeltMesh,
    createNoteSprite: createNoteSprite,
    createThoughtBubble: createThoughtBubble,
    buildClassroomProp: buildClassroomProp,
    animateClassroomProp: animateClassroomProp,
  };
})(typeof window !== 'undefined' ? window : globalThis);

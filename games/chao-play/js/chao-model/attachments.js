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

  // ---- 5 Anchor Slot Animal Attachments (head, body, hands, feet, tail) for ALL 16 Animals ----
  function buildAnimalSlotMesh(slot, animalId) {
    if (!animalId) return null;
    var g = new THREE.Group();
    g.name = 'animal_' + slot + '_' + animalId;

    if (slot === 'head') {
      if (animalId === 'dolphin') {
        var fin = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 6), stdMat(0x4fc3f7, 0.5));
        fin.position.set(0, 0.1, -0.05);
        fin.rotation.x = -0.58;
        fin.scale.set(0.45, 1, 1.2);
        g.add(fin);
      } else if (animalId === 'otter') {
        g.add(makeEars(0x8d6e63, 0xefebe9, 'round', 0.92));
      } else if (animalId === 'frog') {
        var fm = stdMat(0x66bb6a, 0.58);
        var wm = stdMat(0xffffff, 0.35);
        var bm = stdMat(0x1b1e29, 0.25);
        [-1, 1].forEach(function (side) {
          var bump = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), fm);
          bump.position.set(side * 0.14, 0.07, 0.06);
          var ey = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), wm);
          ey.position.set(side * 0.14, 0.08, 0.125);
          var pu = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), bm);
          pu.position.set(side * 0.14, 0.08, 0.17);
          g.add(bump, ey, pu);
        });
      } else if (animalId === 'mermaid') {
        var crown = stdMat(0xffd54f, 0.25, 0.72, 0xffca28, 0.22);
        var shell = stdMat(0xf48fb1, 0.45);
        var band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 7, 20), crown);
        band.rotation.x = Math.PI * 0.5;
        band.position.y = -0.02;
        var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), shell);
        star.position.set(0, 0.07, 0.22);
        var finL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 5), stdMat(0x26c6da, 0.4));
        finL.position.set(-0.24, 0.02, 0.0); finL.rotation.z = 1.0;
        var finR = finL.clone(); finR.position.x = 0.24; finR.rotation.z = -1.0;
        g.add(band, star, finL, finR);
      } else if (animalId === 'mole') {
        var nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), stdMat(0xf48fb1, 0.6));
        nose.position.set(0, -0.14, 0.27);
        var helm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 12), stdMat(0x6d4c41, 0.85));
        helm.position.y = 0.02;
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), stdMat(0xfff176, 0.2, 0.2, 0xffeb3b, 0.7));
        lamp.position.set(0, 0.05, 0.22);
        g.add(nose, helm, lamp);
      } else if (animalId === 'beetle') {
        var hm = stdMat(0x283593, 0.35, 0.38);
        var mainH = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.055, 0.28, 7), hm);
        mainH.position.set(0, 0.12, 0.12);
        mainH.rotation.x = 0.58;
        var tipL = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 5), hm);
        tipL.position.set(-0.04, 0.24, 0.2); tipL.rotation.z = 0.6;
        var tipR = tipL.clone(); tipR.position.x = 0.04; tipR.rotation.z = -0.6;
        g.add(mainH, tipL, tipR);
      } else if (animalId === 'gopher') {
        g.add(makeEars(0xa1887f, 0xfff8e1, 'round', 0.82));
        var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 6), stdMat(0x8d6e63, 0.88));
        tuft.position.set(0, 0.12, 0.05); tuft.rotation.x = 0.3;
        g.add(tuft);
      } else if (animalId === 'dragon') {
        var dh = stdMat(0xffd54f, 0.32, 0.35, 0xffb300, 0.15);
        [-1, 1].forEach(function (side) {
          var horn = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.28, 8), dh);
          horn.position.set(side * 0.16, 0.12, -0.04);
          horn.rotation.z = side * -0.36;
          horn.rotation.x = -0.28;
          g.add(horn);
        });
      } else if (animalId === 'cheetah') {
        g.add(makeEars(0xffb74d, 0x4e342e, 'round', 0.92));
      } else if (animalId === 'pony') {
        g.add(makeEars(0xf48fb1, 0xfff8e1, 'pointed', 0.88));
        var mane = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.18, 6, 8), stdMat(0xffd54f, 0.7));
        mane.position.set(0, 0.12, 0.06); mane.rotation.x = 0.65;
        g.add(mane);
      } else if (animalId === 'husky') {
        g.add(makeEars(0x607d8b, 0xf5f5f5, 'pointed', 1.1));
      } else if (animalId === 'rainbow_unicorn') {
        g.add(makeEars(0xffffff, 0xff80ab, 'pointed', 0.92));
        var rh = makeRainbowHorn(0.32);
        rh.position.set(0, 0.08, 0.14);
        rh.rotation.x = 0.38;
        g.add(rh);
      } else if (animalId === 'eagle') {
        var crest = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 7), stdMat(0xffffff, 0.75));
        crest.position.set(0, 0.09, -0.04); crest.rotation.x = -0.4;
        var beak = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 6), stdMat(0xffb300, 0.45));
        beak.position.set(0, -0.1, 0.28); beak.rotation.x = Math.PI * 0.54;
        g.add(crest, beak);
      } else if (animalId === 'duck') {
        var bill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.16), stdMat(0xff8f00, 0.48));
        bill.position.set(0, -0.13, 0.27);
        var tuftD = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 6), stdMat(0xffee58, 0.68));
        tuftD.position.set(0, 0.12, 0.01); tuftD.rotation.z = 0.25;
        g.add(bill, tuftD);
      } else if (animalId === 'cardinal') {
        var cc = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 7), stdMat(0xe53935, 0.68));
        cc.position.set(0, 0.15, -0.04); cc.rotation.x = -0.35;
        var cBeak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 6), stdMat(0xff7043, 0.48));
        cBeak.position.set(0, -0.1, 0.27); cBeak.rotation.x = Math.PI * 0.5;
        g.add(cc, cBeak);
      } else if (animalId === 'phoenix') {
        var f1 = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 6), stdMat(0xff6d00, 0.42, 0.1, 0xff3d00, 0.3));
        f1.position.set(0, 0.16, -0.02); f1.rotation.x = -0.25;
        var f2 = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.2, 6), stdMat(0xffea00, 0.35, 0.1, 0xffc400, 0.35));
        f2.position.set(-0.08, 0.13, -0.05); f2.rotation.z = 0.38;
        var f3 = f2.clone(); f3.position.x = 0.08; f3.rotation.z = -0.38;
        g.add(f1, f2, f3);
      }
    } else if (slot === 'body') {
      if (animalId === 'dolphin') {
        var df = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), stdMat(0x29b6f6, 0.48));
        df.scale.set(0.42, 1, 1.15); df.position.set(0, 0.04, -0.14); df.rotation.x = -0.8;
        g.add(df);
      } else if (animalId === 'otter') {
        var vest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12), stdMat(0x8d6e63, 0.85));
        vest.position.set(0, -0.04, 0.12);
        var patch = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 8), stdMat(0xefebe9, 0.82));
        patch.scale.set(1, 0.9, 0.55); patch.position.set(0, -0.04, 0.26);
        g.add(vest, patch);
      } else if (animalId === 'frog') {
        var belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), stdMat(0xdcedc8, 0.72));
        belly.scale.set(1.05, 0.9, 0.55); belly.position.set(0, -0.06, 0.25);
        g.add(belly);
      } else if (animalId === 'mermaid') {
        var scaleM = stdMat(0x26c6da, 0.35, 0.25, 0x00acc1, 0.15);
        var shellM = stdMat(0xf48fb1, 0.45);
        var waist = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.042, 8, 18), scaleM);
        waist.rotation.x = Math.PI * 0.5; waist.position.set(0, -0.08, 0.12);
        [-0.09, 0.09].forEach(function (sx) {
          var s = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), shellM);
          s.scale.set(1, 1, 0.55); s.position.set(sx, 0.03, 0.29);
          g.add(s);
        });
        g.add(waist);
      } else if (animalId === 'beetle') {
        var shL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), stdMat(0x3949ab, 0.28, 0.42));
        shL.scale.set(0.75, 1.15, 0.65); shL.position.set(-0.12, 0.0, -0.11); shL.rotation.z = 0.2;
        var shR = shL.clone(); shR.position.x = 0.12; shR.rotation.z = -0.2;
        g.add(shL, shR);
      } else if (animalId === 'gopher') {
        var fur = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 8, 16), stdMat(0xa1887f, 0.92));
        fur.rotation.x = Math.PI * 0.5; fur.position.set(0, 0.08, 0.12);
        g.add(fur);
      } else if (animalId === 'dragon') {
        g.add(makeWingPair(0x7e57c2, 0xffd54f, 1.12, 0.06, -0.06, true));
      } else if (animalId === 'cheetah') {
        var sm = stdMat(0x4e342e, 0.85);
        var coat = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, 0.24, 12), stdMat(0xffb74d, 0.82));
        coat.position.set(0, -0.04, 0.12);
        [[-0.1, 0.02, -0.12], [0.1, -0.04, -0.12], [0, 0.04, -0.15]].forEach(function (p) {
          var sp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), sm);
          sp.position.set(p[0], p[1], p[2]); g.add(sp);
        });
        g.add(coat);
      } else if (animalId === 'pony') {
        var saddle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.26), stdMat(0xf48fb1, 0.72));
        saddle.position.set(0, -0.04, -0.02);
        var starP = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), stdMat(0xffd54f, 0.35, 0.2));
        starP.position.set(0, -0.02, -0.16);
        g.add(saddle, starP);
      } else if (animalId === 'husky') {
        var ruff = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.068, 8, 16), stdMat(0xeceff1, 0.88));
        ruff.rotation.x = Math.PI * 0.5; ruff.position.set(0, 0.08, 0.12);
        g.add(ruff);
      } else if (animalId === 'rainbow_unicorn') {
        g.add(makeWingPair(0xffffff, 0xff80ab, 1.0, 0.06, -0.06, false));
      } else if (animalId === 'eagle') {
        g.add(makeWingPair(0x6d4c41, 0xd7ccc8, 1.15, 0.06, -0.05, false));
      } else if (animalId === 'duck') {
        g.add(makeWingPair(0xffee58, 0xffca28, 0.82, 0.02, -0.04, false));
      } else if (animalId === 'cardinal') {
        g.add(makeWingPair(0xe53935, 0x212121, 0.92, 0.04, -0.05, false));
      } else if (animalId === 'phoenix') {
        g.add(makeWingPair(0xff6d00, 0xffea00, 1.24, 0.08, -0.06, true));
      }
    } else if (slot === 'hands') {
      var armCols = {
        otter: [0x8d6e63, 0xefebe9],
        frog: [0x43a047, 0xa5d6a7],
        mermaid: [0x26c6da, 0xf48fb1],
        mole: [0x5d4037, 0xd7ccc8],
        beetle: [0x283593, 0xffca28],
        gopher: [0x8d6e63, 0xfff8e1],
        dragon: [0x7e57c2, 0xffd54f],
        cheetah: [0xffb74d, 0x4e342e],
        pony: [0xf48fb1, 0xffd54f],
        husky: [0x78909c, 0xffffff],
        rainbow_unicorn: [0xff80ab, 0x64ffda],
        eagle: [0x5d4037, 0xffd54f],
        duck: [0xffee58, 0xff8f00],
        cardinal: [0xe53935, 0x212121],
        phoenix: [0xff6d00, 0xffea00],
      };
      var pair = armCols[animalId] || [0x90a4ae, 0xffffff];
      var isClaw = animalId === 'mole' || animalId === 'dragon' || animalId === 'gopher' || animalId === 'beetle';
      var isFlipper = animalId === 'frog' || animalId === 'mermaid' || animalId === 'duck';
      [-1, 1].forEach(function (side) {
        var hand = new THREE.Group();
        hand.position.set(side * 0.27, 0, 0);
        if (isFlipper) {
          var fl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.14), stdMat(pair[0], 0.58));
          fl.rotation.z = side * -0.25;
          var tr = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.07), stdMat(pair[1], 0.6));
          tr.position.y = -0.02; tr.rotation.z = side * -0.25;
          hand.add(fl, tr);
        } else if (isClaw) {
          var cuff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), stdMat(pair[0], 0.72));
          hand.add(cuff);
          for (var c = -1; c <= 1; c++) {
            var cl = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.1, 5), stdMat(pair[1], 0.4));
            cl.position.set(side * 0.06, -0.02, c * 0.036 + 0.04);
            cl.rotation.x = Math.PI * 0.5;
            hand.add(cl);
          }
        } else {
          var mitt = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), stdMat(pair[0], 0.72));
          var accent = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 6, 12), stdMat(pair[1], 0.6));
          accent.rotation.x = Math.PI * 0.5; accent.position.y = 0.04;
          hand.add(mitt, accent);
        }
        g.add(hand);
      });
    } else if (slot === 'feet') {
      var footCols = {
        dolphin: 0x4fc3f7, otter: 0x6d4c41, frog: 0x43a047, mermaid: 0x26c6da,
        mole: 0x5d4037, beetle: 0x283593, gopher: 0x8d6e63, dragon: 0x7e57c2,
        cheetah: 0xffb74d, pony: 0xec407a, husky: 0x546e7a, rainbow_unicorn: 0x64ffda,
        eagle: 0xffb300, duck: 0xff8f00, cardinal: 0xff7043, phoenix: 0xffea00,
      };
      var fCol = footCols[animalId] || 0xffb74d;
      var webbed = animalId === 'dolphin' || animalId === 'duck' || animalId === 'frog' || animalId === 'mermaid';
      var hoof = animalId === 'pony' || animalId === 'rainbow_unicorn';
      [-1, 1].forEach(function (side) {
        var foot;
        if (webbed) {
          foot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.27), stdMat(fCol, 0.55));
          foot.rotation.y = side * 0.2;
        } else if (hoof) {
          foot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.1, 10), stdMat(fCol, 0.42, 0.18));
        } else {
          foot = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), stdMat(fCol, 0.72));
          foot.scale.set(1, 0.62, 1.32);
        }
        foot.position.set(side * 0.14, 0.02, 0.08);
        g.add(foot);
      });
    } else if (slot === 'tail') {
      if (animalId === 'dolphin' || animalId === 'mermaid') {
        var tc = animalId === 'mermaid' ? 0x26c6da : 0x4fc3f7;
        var flukes = new THREE.Group();
        var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.26, 8), stdMat(tc, 0.42));
        stem.rotation.x = Math.PI * 0.45; stem.position.z = -0.1;
        var fL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.14), stdMat(animalId === 'mermaid' ? 0xf48fb1 : 0xe1f5fe, 0.42));
        fL.position.set(-0.11, -0.02, -0.24); fL.rotation.y = 0.45;
        var fR = fL.clone(); fR.position.x = 0.11; fR.rotation.y = -0.45;
        flukes.add(stem, fL, fR);
        g.add(flukes);
      } else if (animalId === 'otter' || animalId === 'gopher') {
        var bt = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.22, 6, 8), stdMat(animalId === 'otter' ? 0x6d4c41 : 0x8d6e63, 0.85));
        bt.rotation.x = 1.25; bt.position.set(0, 0.02, -0.14);
        g.add(bt);
      } else if (animalId === 'mole') {
        var mt = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), stdMat(0xf48fb1, 0.72));
        mt.rotation.x = -1.2; mt.position.set(0, 0.02, -0.08);
        g.add(mt);
      } else if (animalId === 'dragon') {
        var dt = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.36, 7), stdMat(0x7e57c2, 0.55));
        dt.rotation.x = -1.28; dt.position.set(0, 0.04, -0.16);
        var tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), stdMat(0xffd54f, 0.32, 0.25));
        tip.position.set(0, 0.09, -0.34);
        g.add(dt, tip);
      } else if (animalId === 'cheetah') {
        var ct = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.34, 6, 8), stdMat(0xffb74d, 0.78));
        ct.rotation.x = 1.05; ct.position.set(0, 0.1, -0.15);
        var spotT = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), stdMat(0x4e342e, 0.85));
        spotT.position.set(0, 0.2, -0.3);
        g.add(ct, spotT);
      } else if (animalId === 'pony' || animalId === 'rainbow_unicorn') {
        var cols = animalId === 'rainbow_unicorn' ? [0xff5252, 0xffd740, 0x69f0ae, 0x40c4ff] : [0xffd54f, 0xf48fb1];
        cols.forEach(function (c, i) {
          var strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.24, 5, 7), stdMat(c, 0.55));
          strand.position.set((i - (cols.length - 1) / 2) * 0.045, 0.04, -0.14 - i * 0.01);
          strand.rotation.x = 0.65;
          g.add(strand);
        });
      } else if (animalId === 'husky') {
        var ht = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 6, 8), stdMat(0x78909c, 0.85));
        ht.rotation.x = -0.38; ht.position.set(0, 0.18, -0.14);
        var hTip = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), stdMat(0xffffff, 0.88));
        hTip.position.set(0, 0.32, -0.19);
        g.add(ht, hTip);
      } else if (animalId === 'duck') {
        var dkt = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), stdMat(0xffee58, 0.68));
        dkt.rotation.x = -0.85; dkt.position.set(0, 0.08, -0.09);
        g.add(dkt);
      } else if (animalId === 'eagle' || animalId === 'cardinal' || animalId === 'phoenix') {
        var fanCols = animalId === 'phoenix' ? [0xff6d00, 0xffea00, 0xff3d00] : animalId === 'cardinal' ? [0xe53935, 0xc62828, 0x212121] : [0x6d4c41, 0xffffff, 0x6d4c41];
        [-0.32, 0, 0.32].forEach(function (rz, idx) {
          var feather = new THREE.Mesh(
            new THREE.BoxGeometry(0.09, 0.34 + (idx === 1 ? 0.08 : 0), 0.03),
            stdMat(fanCols[idx], 0.55, 0.08, animalId === 'phoenix' ? 0xff6d00 : 0x000000, animalId === 'phoenix' ? 0.35 : 0)
          );
          feather.position.set(rz * 0.24, 0.12, -0.14);
          feather.rotation.x = -0.58;
          feather.rotation.z = -rz;
          g.add(feather);
        });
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
      var bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.43, 0.64, 28, 1, false), bodyMat);
      bucket.position.y = 0.32;
      bucket.castShadow = true;
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.032, 10, 28), rimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.01;
      var handle = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.02, 6, 20, Math.PI), rimMat);
      handle.position.set(0, 0.2, -0.02);
      handle.rotation.z = Math.PI * 0.92;
      handle.rotation.x = 0.68;
      // Black eye-hole cutouts flush outside tapered cylinder face
      [-0.125, 0.125].forEach(function (ex) {
        var eyeCut = new THREE.Mesh(new THREE.CircleGeometry(0.068, 18), cutMat);
        eyeCut.position.set(ex, 0.27, 0.382);
        eyeCut.rotation.y = ex * 0.9;
        eyeCut.rotation.x = -0.125;
        var eRim = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.01, 6, 18), rimMat);
        eRim.position.copy(eyeCut.position);
        eRim.rotation.copy(eyeCut.rotation);
        g.add(eyeCut, eRim);
      });
      g.add(bucket, rim, handle);
      if (isGold) {
        var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068), stdMat(0xffffff, 0.15, 0.2, 0xfff59d, 0.55));
        gem.position.set(0, 0.49, 0.378);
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
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.43, 0.64, 26), clay);
      pot.position.y = 0.32;
      pot.castShadow = true;
      var rimP = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.038, 10, 26), clay);
      rimP.rotation.x = Math.PI * 0.5;
      rimP.position.y = 0.01;
      var dirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.042, 18), soil);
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
        var eyeCut = new THREE.Mesh(new THREE.CircleGeometry(0.068, 18), potCutMat);
        eyeCut.position.set(ex, 0.27, 0.382);
        eyeCut.rotation.y = ex * 0.9;
        eyeCut.rotation.x = -0.125;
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

  // ---- Evolution Emotion Ball (Halo ONLY on evolved Kind Chao!) ----
  function buildEmotionBall(alignment, evolved) {
    var g = new THREE.Group();
    g.name = 'emotion_ball_' + alignment + (evolved ? '_evo' : '');

    if (evolved && alignment === 'hero') {
      var haloMat = stdMat(0xffe066, 0.22, 0.72, 0xffca28, 0.65);
      var halo = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.036, 8, 22), haloMat);
      halo.rotation.x = Math.PI * 0.5;
      var inner = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), stdMat(0xffffff, 0.2, 0.1, 0xfff59d, 0.8));
      g.add(halo, inner);
    } else if (evolved && alignment === 'dark') {
      var darkMat = stdMat(0xff1744, 0.28, 0.38, 0xd500f9, 0.65);
      var spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), darkMat);
      spike.scale.set(0.82, 1.48, 0.82);
      g.add(spike);
      var mini = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 4), stdMat(0xe040fb, 0.3, 0.45, 0xaa00ff, 0.5));
      mini.rotation.x = Math.PI * 0.45;
      g.add(mini);
    } else {
      var dotMat = stdMat(0xffeb3b, 0.32, 0.12, 0xfdd835, 0.34);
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

  function buildCocoonMesh(alignment) {
    var g = new THREE.Group();
    g.name = 'evo_cocoon_' + alignment;
    var mainCol = alignment === 'hero' ? 0xfffde7 : alignment === 'dark' ? 0x4a148c : 0x4dd0e1;
    var emCol = alignment === 'hero' ? 0xffd54f : alignment === 'dark' ? 0xff1744 : 0x00e5ff;
    var ringCol = alignment === 'hero' ? 0xffca28 : alignment === 'dark' ? 0xe040fb : 0x80deea;

    var shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 16, 14),
      new THREE.MeshStandardMaterial({
        color: mainCol,
        roughness: 0.25,
        metalness: 0.18,
        emissive: new THREE.Color(emCol),
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.94,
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

  root.ChaoPlayAttachments = {
    buildAnimalSlotMesh: buildAnimalSlotMesh,
    buildStandaloneAnimalMesh: buildStandaloneAnimalMesh,
    buildHatMesh: buildHatMesh,
    buildCupOutfitMesh: buildCupOutfitMesh,
    buildEmotionBall: buildEmotionBall,
    buildEvolutionAccents: buildEvolutionAccents,
    buildCocoonMesh: buildCocoonMesh,
    createNoteSprite: createNoteSprite,
    createThoughtBubble: createThoughtBubble,
    buildClassroomProp: buildClassroomProp,
    animateClassroomProp: animateClassroomProp,
  };
})(typeof window !== 'undefined' ? window : globalThis);

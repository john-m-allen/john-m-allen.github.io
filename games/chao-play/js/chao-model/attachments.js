/* Chao Play — Procedural SA2-Style Animal Parts, Silly Hats, Cup Outfits & Evolution Emotion Ball */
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

  // ---- 5 Anchor Slot Animal Attachments ----
  function buildAnimalSlotMesh(slot, animalId) {
    if (!animalId) return null;
    var g = new THREE.Group();
    g.name = 'animal_' + slot + '_' + animalId;

    if (slot === 'ears') {
      if (animalId === 'bunny') {
        var white = stdMat(0xf7f7f7, 0.8);
        var pink = stdMat(0xf48fb1, 0.75);
        [-1, 1].forEach(function (side) {
          var ear = new THREE.Group();
          ear.position.set(side * 0.14, 0.06, -0.02);
          ear.rotation.z = side * -0.18;
          var outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 6, 8), white);
          outer.position.y = 0.16;
          var inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.2, 4, 6), pink);
          inner.position.set(0, 0.16, 0.035);
          ear.add(outer, inner);
          g.add(ear);
        });
      } else if (animalId === 'bear') {
        var brown = stdMat(0x8d6e63, 0.85);
        var tan = stdMat(0xd7ccc8, 0.8);
        [-1, 1].forEach(function (side) {
          var ear = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), brown);
          ear.scale.set(1, 1, 0.55);
          ear.position.set(side * 0.21, 0.06, 0);
          var inner = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), tan);
          inner.position.set(side * 0.21, 0.06, 0.035);
          g.add(ear, inner);
        });
      } else if (animalId === 'dragon') {
        var hornMat = stdMat(0xffd54f, 0.35, 0.25);
        [-1, 1].forEach(function (side) {
          var horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 8), hornMat);
          horn.position.set(side * 0.15, 0.08, -0.02);
          horn.rotation.z = side * -0.35;
          horn.rotation.x = -0.25;
          g.add(horn);
        });
      }
    } else if (slot === 'forehead') {
      if (animalId === 'penguin') {
        var beakMat = stdMat(0xffb300, 0.55);
        var beak = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 6), beakMat);
        beak.rotation.x = Math.PI * 0.5;
        beak.position.set(0, -0.07, 0.13);
        g.add(beak);
      } else if (animalId === 'boar') {
        var tuft = stdMat(0x6d4c41, 0.9);
        var tusk = stdMat(0xfff8e1, 0.5);
        var crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.19, 6), tuft);
        crest.position.set(0, 0.13, 0.04);
        crest.rotation.x = 0.25;
        g.add(crest);
        [-1, 1].forEach(function (side) {
          var tk = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 6), tusk);
          tk.position.set(side * 0.09, -0.1, 0.12);
          tk.rotation.x = -0.7;
          tk.rotation.z = side * -0.45;
          g.add(tk);
        });
      }
    } else if (slot === 'arms') {
      if (animalId === 'penguin') {
        var dark = stdMat(0x37474f, 0.72);
        var belly = stdMat(0xeceff1, 0.75);
        [-1, 1].forEach(function (side) {
          var flip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.11), dark);
          flip.position.set(side * 0.26, 0, 0);
          flip.rotation.z = side * -0.4;
          var trim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.06), belly);
          trim.position.set(side * 0.25, -0.02, 0.03);
          trim.rotation.z = side * -0.4;
          g.add(flip, trim);
        });
      }
    } else if (slot === 'feet') {
      if (animalId === 'seal') {
        var finMat = stdMat(0x78909c, 0.65);
        [-1, 1].forEach(function (side) {
          var fin = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.28), finMat);
          fin.position.set(side * 0.14, 0, 0.09);
          fin.rotation.y = side * 0.22;
          g.add(fin);
        });
      } else if (animalId === 'cheetah') {
        var pawMat = stdMat(0xffb74d, 0.8);
        var spotMat = stdMat(0x4e342e, 0.85);
        [-1, 1].forEach(function (side) {
          var paw = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), pawMat);
          paw.scale.set(1, 0.65, 1.35);
          paw.position.set(side * 0.13, 0.02, 0.08);
          var spot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), spotMat);
          spot.position.set(side * 0.13, 0.065, 0.07);
          g.add(paw, spot);
        });
      }
    } else if (slot === 'back') {
      if (animalId === 'dragon') {
        var wingMat = stdMat(0x7e57c2, 0.65, 0.1, 0x311b92, 0.15);
        var edgeMat = stdMat(0xffd54f, 0.5);
        [-1, 1].forEach(function (side) {
          var wg = new THREE.Group();
          wg.position.set(side * 0.16, 0.08, -0.1);
          wg.rotation.y = side * -0.4;
          var membrane = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.035), wingMat);
          membrane.position.set(side * 0.15, 0.04, 0);
          membrane.rotation.z = side * 0.28;
          var ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.34, 6), edgeMat);
          ridge.rotation.z = Math.PI * 0.5 - side * 0.28;
          ridge.position.set(side * 0.15, 0.13, 0);
          wg.add(membrane, ridge);
          g.add(wg);
        });
      } else if (animalId === 'peacock') {
        var teal = stdMat(0x26a69a, 0.62);
        var eyeGold = stdMat(0xffca28, 0.38, 0.3);
        var eyeBlue = stdMat(0x1e88e5, 0.42);
        var fan = new THREE.Group();
        fan.position.set(0, 0.02, -0.30);
        fan.rotation.x = -0.26;
        for (var i = -2; i <= 2; i++) {
          var ang = -i * 0.38;
          var feather = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.032), teal);
          feather.position.set(i * 0.145, 0.27 - Math.abs(i) * 0.045, 0);
          feather.rotation.z = ang;
          var orb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), i % 2 === 0 ? eyeGold : eyeBlue);
          orb.position.set(i * 0.22, 0.46 - Math.abs(i) * 0.072, -0.02);
          var dot = new THREE.Mesh(new THREE.SphereGeometry(0.027, 6, 6), i % 2 === 0 ? eyeBlue : eyeGold);
          dot.position.set(i * 0.22, 0.46 - Math.abs(i) * 0.072, -0.068);
          fan.add(feather, orb, dot);
        }
        g.add(fan);
      }
    }

    return g.children.length > 0 ? g : null;
  }

  // ---- 8 Procedural Silly Headgear Meshes (1 Active Hat Slot) ----
  function buildHatMesh(hatId) {
    if (!hatId) return null;
    var g = new THREE.Group();
    g.name = 'hat_' + hatId;

    if (hatId === 'bucket' || hatId === 'golden_bucket') {
      var isGold = hatId === 'golden_bucket';
      var bodyMat = stdMat(isGold ? 0xffd700 : 0x90a4ae, isGold ? 0.22 : 0.55, isGold ? 0.85 : 0.35, isGold ? 0x664d00 : 0x000000, isGold ? 0.18 : 0);
      var rimMat = stdMat(isGold ? 0xfff3b0 : 0x546e7a, isGold ? 0.25 : 0.5, isGold ? 0.85 : 0.4);
      var bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.28, 12), bodyMat);
      bucket.position.y = 0.14;
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 16), rimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.02;
      var handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 6, 14, Math.PI), rimMat);
      handle.position.y = 0.08;
      handle.rotation.z = Math.PI * 0.92;
      handle.rotation.x = 0.45;
      g.add(bucket, rim, handle);
      if (isGold) {
        var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), stdMat(0xffffff, 0.15, 0.2, 0xfff59d, 0.5));
        gem.position.set(0, 0.14, 0.22);
        g.add(gem);
      }
    } else if (hatId === 'cardboard_box') {
      var boxMat = stdMat(0xb88f54, 0.94, 0.02);
      var boxDarkMat = stdMat(0x8e6b3a, 0.96, 0.01);
      var seamMat = stdMat(0xcbb086, 0.85, 0.01);
      var holeMat = new THREE.MeshBasicMaterial({ color: 0x0b0a08 });
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.74), boxMat);
      box.position.set(0, 0.06, 0.04);
      box.castShadow = true;
      var topLip = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.028, 0.05), seamMat);
      topLip.position.set(0, 0.425, 0.04);
      var flapGeo = new THREE.BoxGeometry(0.20, 0.30, 0.028);
      var flapL = new THREE.Mesh(flapGeo, boxMat);
      flapL.position.set(-0.44, -0.01, 0.04);
      flapL.rotation.z = 0.26;
      flapL.rotation.y = 0.22;
      var flapR = new THREE.Mesh(flapGeo, boxMat);
      flapR.position.set(0.44, -0.01, 0.04);
      flapR.rotation.z = -0.26;
      flapR.rotation.y = -0.22;
      var rimUnder = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.022, 0.70), boxDarkMat);
      rimUnder.position.set(0, -0.30, 0.04);
      var eyeRimMat = stdMat(0x7c5a2c, 0.92, 0.01);
      [-0.165, 0.165].forEach(function (ex) {
        var rim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.015, 7, 18), eyeRimMat);
        rim.position.set(ex, -0.06, 0.412);
        var hole = new THREE.Mesh(new THREE.CircleGeometry(0.095, 18), holeMat);
        hole.position.set(ex, -0.06, 0.416);
        g.add(rim, hole);
      });
      [-0.31, 0.31].forEach(function (cx) {
        var crease = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.015), boxDarkMat);
        crease.position.set(cx, 0.02, 0.318);
        g.add(crease);
      });
      g.add(box, topLip, flapL, flapR, rimUnder);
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
      var base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.46), orange);
      base.position.y = 0.025;
      var cone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.46, 12), orange);
      cone.position.y = 0.27;
      var stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.135, 0.095, 12), white);
      stripe.position.y = 0.24;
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
      var soil = stdMat(0x5d4037, 0.95);
      var stemM = stdMat(0x66bb6a, 0.72);
      var petalM = stdMat(0xf06292, 0.65);
      var centerM = stdMat(0xffd54f, 0.5);
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 12), clay);
      pot.position.y = 0.11;
      var rimP = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), clay);
      rimP.position.y = 0.03;
      var dirt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 10), soil);
      dirt.position.y = 0.22;
      var st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.22, 6), stemM);
      st.position.y = 0.32;
      for (var p = 0; p < 5; p++) {
        var ang = (p / 5) * Math.PI * 2;
        var pet = new THREE.Mesh(new THREE.SphereGeometry(0.058, 7, 6), petalM);
        pet.position.set(Math.cos(ang) * 0.075, 0.43, Math.sin(ang) * 0.075);
        pet.scale.set(1, 0.55, 1);
        g.add(pet);
      }
      var ctr = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 6), centerM);
      ctr.position.y = 0.44;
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
      // Track headband around forehead
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.036, 8, 24), red);
      band.rotation.x = Math.PI * 0.5;
      band.position.set(0, 0.88, 0.01);
      g.add(band);
      // Little flowing headband tails at back
      [-0.06, 0.06].forEach(function (sx) {
        var tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.02), red);
        tail.position.set(sx, 0.84, -0.34);
        tail.rotation.x = 0.55;
        tail.rotation.z = sx * 2.5;
        g.add(tail);
      });
      // Track jersey wrap on torso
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
      var lens = stdMat(0xb3e5fc, 0.12, 0.2, 0x4fc3f7, 0.35);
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
      // Cute floaty swim ring around waist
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
      // Crisp white karate gi tunic wrapped around torso
      var tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.305, 0.36, 16), giMat);
      tunic.position.set(0, 0.32, 0);
      // V-collar lapels on front
      var lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.05), giMat);
      lapelL.position.set(-0.075, 0.39, 0.228);
      lapelL.rotation.z = -0.38;
      var lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.05), giMat);
      lapelR.position.set(0.075, 0.39, 0.228);
      lapelR.rotation.z = 0.38;
      // Black belt & front knot tails!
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
      // Martial arts headband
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
      // Plain yellow sphere bobble for ALL unevolved Chao & Neutral evolved Chao
      var dotMat = stdMat(0xffeb3b, 0.32, 0.12, 0xfdd835, 0.34);
      var sphere = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), dotMat);
      g.add(sphere);
    }
    return g;
  }

  // ---- Evolved Visual Transformation (Angelic feathered wings / Demon horns & bat wings) ----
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
        f1.position.set(side * 0.16, 0.1, 0);
        f1.rotation.z = side * 0.42;
        var f2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.032), featherTip);
        f2.position.set(side * 0.12, 0.0, 0);
        f2.rotation.z = side * 0.22;
        var f3 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.03), feather);
        f3.position.set(side * 0.09, -0.09, 0);
        f3.rotation.z = side * 0.04;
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
        horn.rotation.z = side * -0.42;
        horn.rotation.x = 0.2;
        g.add(horn);

        var wing = new THREE.Group();
        wing.position.set(side * 0.2, 0.56, -0.18);
        wing.rotation.y = side * -0.42;
        var mem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.03), batMat);
        mem.position.set(side * 0.15, 0.04, 0);
        mem.rotation.z = side * 0.35;
        var sp = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 5), edgeMat);
        sp.position.set(side * 0.28, 0.12, 0);
        sp.rotation.z = side * -0.5;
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
    halo1.position.y = 0.78;
    halo1.rotation.x = Math.PI * 0.42;
    var halo2 = halo1.clone();
    halo2.rotation.y = Math.PI * 0.5;
    halo2.rotation.x = Math.PI * 0.35;
    g.add(halo1, halo2);

    g.userData = { shell: shell, halo1: halo1, halo2: halo2 };
    return g;
  }

  root.ChaoPlayAttachments = {
    buildAnimalSlotMesh: buildAnimalSlotMesh,
    buildHatMesh: buildHatMesh,
    buildCupOutfitMesh: buildCupOutfitMesh,
    buildEmotionBall: buildEmotionBall,
    buildEvolutionAccents: buildEvolutionAccents,
    buildCocoonMesh: buildCocoonMesh,
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* Chao Play — Chao .glb Loader, Luminance-Preserving Recolor, Attachments & Procedural Animation */
(function (root) {
  'use strict';

  var Catalog = root.ChaoPlayCatalog;
  var Attachments = root.ChaoPlayAttachments;

  var templatePromise = null;
  var templateData = null; // { scene, animations, normScale, minY }
  var helperTemplatePromises = Object.create(null);
  var helperTemplateCache = Object.create(null);
  var recolorTexCache = Object.create(null);

  // Convert hex color string to [r, g, b] 0..1
  function hexToRgb01(hex) {
    var clean = String(hex || '#4dd0e1').replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16) || 0x4dd0e1;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // Safely build a luminance-shifted CanvasTexture once per (matName, colorId)
  // Keeps shading, belly gradients, and wing/paw tips crisp on EVERY tablet GPU (no custom shader risk!)
  function getRecoloredTexture(baseTex, matName, colorDef) {
    if (!baseTex || !baseTex.image || !colorDef) return baseTex;
    var key = matName + '__' + colorDef.id;
    if (recolorTexCache[key]) return recolorTexCache[key];
    // For classic teal keep original baked texture untouched!
    if (colorDef.id === 'classic') return baseTex;

    try {
      var img = baseTex.image;
      var w = Math.min(256, img.width || 128);
      var h = Math.min(256, img.height || 128);
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      var imgData = ctx.getImageData(0, 0, w, h);
      var d = imgData.data;

      // Rainbow uses neutral grayscale luminance so runtime HSL color shimmer pops vividly
      var isRainbow = Boolean(colorDef.isRainbow);
      var isObsidian = Boolean(colorDef.isObsidian);
      var prim = hexToRgb01(colorDef.primary);
      var belly = hexToRgb01(colorDef.belly);
      var tip = hexToRgb01(colorDef.tip);

      for (var i = 0; i < d.length; i += 4) {
        var r = d[i] / 255;
        var g = d[i + 1] / 255;
        var b = d[i + 2] / 255;
        var lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Detect original yellow/cream tip pixels on feet/arms/tail (high R+G, lower B)
        var isTip = (r > 0.65 && g > 0.55 && b < 0.45 && (r - b) > 0.28);
        var nr, ng, nb;
        if (isRainbow) {
          var v = Math.min(1, lum * 1.15 + 0.18);
          nr = v; ng = v; nb = v;
        } else if (isTip) {
          var tv = Math.min(1.1, lum * 1.1);
          nr = tip[0] * tv; ng = tip[1] * tv; nb = tip[2] * tv;
        } else if (matName === 'chao_belly' && lum > 0.68) {
          nr = belly[0] * (0.7 + lum * 0.35);
          ng = belly[1] * (0.7 + lum * 0.35);
          nb = belly[2] * (0.7 + lum * 0.35);
        } else if (isObsidian) {
          var darkLum = 0.22 + lum * 0.52;
          nr = prim[0] * darkLum;
          ng = prim[1] * darkLum;
          nb = prim[2] * darkLum;
        } else {
          var shade = 0.42 + lum * 0.78;
          nr = prim[0] * shade;
          ng = prim[1] * shade;
          nb = prim[2] * shade;
        }
        d[i] = Math.min(255, Math.max(0, Math.round(nr * 255)));
        d[i + 1] = Math.min(255, Math.max(0, Math.round(ng * 255)));
        d[i + 2] = Math.min(255, Math.max(0, Math.round(nb * 255)));
      }
      ctx.putImageData(imgData, 0, 0);
      var tex = new THREE.CanvasTexture(canvas);
      tex.flipY = baseTex.flipY;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = baseTex.wrapS;
      tex.wrapT = baseTex.wrapT;
      tex.needsUpdate = true;
      recolorTexCache[key] = tex;
      return tex;
    } catch {
      return baseTex;
    }
  }

  function loadChaoTemplate(url) {
    if (templatePromise) return templatePromise;
    var modelUrl = url || Catalog.CHAO_MODEL_URL || '../../models/sonic-the-hedgehog/chao.glb';

    templatePromise = new Promise(function (resolve, reject) {
      if (!window.GLTFLoader) {
        reject(new Error('GLTFLoader missing'));
        return;
      }
      var loader = new window.GLTFLoader();
      loader.load(
        modelUrl,
        function (gltf) {
          var rootScene = gltf.scene;
          // Audit & hide the baked 33.7x ground plane inside chao.glb!
          var hiddenCount = 0;
          rootScene.traverse(function (child) {
            if (!child.isMesh) return;
            var matName = (child.material && child.material.name) || '';
            if (matName === 'ground' || /^Plane_8/i.test(child.name) || (child.parent && /^Plane_8/i.test(child.parent.name))) {
              child.visible = false;
              hiddenCount += 1;
            }
            if (matName === 'chao_dot' || /^Cube\.002_7/i.test(child.name) || (child.parent && /^Cube\.002_7/i.test(child.parent.name))) {
              // Replaced by custom Neutral/Hero/Dark emotion ball
              child.visible = false;
            }
          });

          // Measure visible bounding box so Chao stands flush at y = 0
          rootScene.updateMatrixWorld(true);
          var box = new THREE.Box3();
          rootScene.traverse(function (child) {
            if (child.isMesh && child.visible) {
              box.expandByObject(child);
            }
          });
          var size = new THREE.Vector3();
          box.getSize(size);
          var height = size.y > 0.05 ? size.y : 0.9;
          var targetHeight = 1.15;
          var normScale = targetHeight / height;
          templateData = {
            scene: rootScene,
            animations: gltf.animations || [],
            normScale: normScale,
            minY: box.min.y,
            hiddenGroundMeshes: hiddenCount,
            isRigged: false,
          };
          rootScene.traverse(function (c) {
            if (c.isSkinnedMesh || c.isBone) templateData.isRigged = true;
          });
          resolve(templateData);
        },
        undefined,
        function (err) {
          reject(err);
        }
      );
    });
    return templatePromise;
  }

  // Fallback sculpted Chao group ONLY if GLB somehow fails to load (never silently replaces real GLB!)
  function createFallbackChaoMesh() {
    var g = new THREE.Group();
    var body = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x4dd0e1, roughness: 0.65 })
    );
    body.scale.set(1, 1.05, 0.95);
    body.position.y = 0.42;
    var head = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x4dd0e1, roughness: 0.65 })
    );
    head.position.y = 0.85;
    g.add(body, head);
    return g;
  }

  function createChaoActor(chaoData) {
    var actor = new THREE.Group();
    actor.name = 'chao_actor_' + chaoData.id;
    actor.userData = { kind: 'chao', chaoId: chaoData.id };

    var pivot = new THREE.Group();
    pivot.name = 'chao_visual_pivot';
    actor.add(pivot);

    var attachGroup = new THREE.Group();
    attachGroup.name = 'chao_attachments';
    pivot.add(attachGroup);

    var hatMount = new THREE.Group();
    hatMount.name = 'chao_hat_mount';
    hatMount.position.set(0, 1.07, 0.01);
    pivot.add(hatMount);

    var evoMount = new THREE.Group();
    evoMount.name = 'chao_evo_mount';
    pivot.add(evoMount);

    var ballMount = new THREE.Group();
    ballMount.name = 'chao_ball_mount';
    ballMount.position.set(0, 1.48, 0.01);
    pivot.add(ballMount);

    var cocoonMount = new THREE.Group();
    cocoonMount.name = 'chao_cocoon_mount';
    cocoonMount.visible = false;
    actor.add(cocoonMount);

    // Subtle soft contact shadow beneath every Chao (zero floating feel)
    var shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 18),
      new THREE.MeshBasicMaterial({ color: 0x1e3a2f, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI * 0.5;
    shadowDisc.position.y = 0.018;
    actor.add(shadowDisc);

    // Invisible forgiving tap hitbox for easy toddler taps on tablets
    var hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 1.55, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = 0.78;
    hitbox.userData = { kind: 'chao', chaoId: chaoData.id };
    actor.add(hitbox);

    var auraMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.03, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x80deea, transparent: true, opacity: 0.0, depthWrite: false })
    );
    auraMesh.rotation.x = Math.PI * 0.5;
    auraMesh.position.y = 0.06;
    actor.add(auraMesh);

    var tintedMaterials = [];
    var modelClone = null;
    var mixer = null;

    if (templateData && templateData.scene) {
      modelClone = window.SkeletonUtils
        ? window.SkeletonUtils.clone(templateData.scene)
        : templateData.scene.clone(true);
      modelClone.scale.setScalar(templateData.normScale);
      modelClone.position.y = -templateData.minY * templateData.normScale;
      pivot.add(modelClone);

      if (templateData.animations && templateData.animations.length > 0 && THREE.AnimationMixer) {
        mixer = new THREE.AnimationMixer(modelClone);
        var act = mixer.clipAction(templateData.animations[0]);
        act.play();
      }
    } else {
      modelClone = createFallbackChaoMesh();
      pivot.add(modelClone);
    }

    function applyAppearance(data) {
      var colorDef = Catalog.CHAO_COLORS[data.colorId] || Catalog.CHAO_COLORS.classic;
      var alignDef = Catalog.ALIGNMENTS[data.alignment] || Catalog.ALIGNMENTS.neutral;
      tintedMaterials = [];

      if (modelClone) {
        modelClone.traverse(function (child) {
          if (!child.isMesh) return;
          var origMat = child.material;
          if (!origMat) return;
          var matName = origMat.name || '';
          if (matName === 'ground' || matName === 'chao_dot') {
            child.visible = false;
            return;
          }
          child.userData = { kind: 'chao', chaoId: data.id };
          child.castShadow = true;
          child.receiveShadow = false;

          // Keep eyes 100% clean, readable & untinted!
          if (matName === 'chao_eyes') return;

          // Clone material per Chao instance so recoloring never leaks between Chao
          var baseOrig = child.userData.__baseMat || origMat;
          child.userData.__baseMat = baseOrig;
          var cloned = baseOrig.clone();
          if (baseOrig.map) {
            cloned.map = getRecoloredTexture(baseOrig.map, matName, colorDef);
          }
          cloned.roughness = colorDef.isObsidian ? 0.34 : 0.68;
          cloned.metalness = colorDef.isObsidian ? 0.38 : 0.04;
          if (colorDef.isObsidian) {
            cloned.emissive = new THREE.Color(colorDef.accent || '#ff5252');
            cloned.emissiveIntensity = 0.22;
          } else if (data.evolved && data.alignment === 'hero') {
            cloned.emissive = new THREE.Color('#fff59d');
            cloned.emissiveIntensity = 0.14;
          } else if (data.evolved && data.alignment === 'dark') {
            cloned.emissive = new THREE.Color('#8e24aa');
            cloned.emissiveIntensity = 0.2;
          } else {
            cloned.emissive = new THREE.Color(0x000000);
            cloned.emissiveIntensity = 0;
          }
          cloned.color = new THREE.Color(0xffffff);
          child.material = cloned;
          tintedMaterials.push(cloned);
        });
      }

      // Evolution subtle stat-lean scale morph (no extra GLB required!)
      var sx = 1.0, sy = 1.0, sz = 1.0;
      if (data.evolved) {
        if (data.statLean === 'power') { sx = 1.12; sy = 1.04; sz = 1.12; }
        else if (data.statLean === 'run') { sx = 0.94; sy = 1.08; sz = 0.96; }
        else if (data.statLean === 'swim') { sx = 1.04; sy = 1.04; sz = 1.06; }
        else if (data.statLean === 'fly') { sx = 0.96; sy = 1.1; sz = 0.96; }
        else { sx = 1.04; sy = 1.06; sz = 1.04; }
        auraMesh.material.color.set(alignDef.aura);
        auraMesh.material.opacity = 0.55;
      } else {
        auraMesh.material.opacity = 0.0;
      }
      pivot.scale.set(sx, sy, sz);

      // Rebuild 5-slot procedural SA2-style animal attachments
      while (attachGroup.children.length > 0) attachGroup.remove(attachGroup.children[0]);
      var slotOffsets = {
        ears: [0, 1.02, -0.02],
        forehead: [0, 0.84, 0.22],
        arms: [0, 0.48, 0.05],
        feet: [0, 0.06, 0.06],
        back: [0, 0.52, -0.14],
      };
      ['ears', 'forehead', 'arms', 'feet', 'back'].forEach(function (slot) {
        var animId = data.attachments && data.attachments[slot];
        if (!animId) return;
        var part = Attachments.buildAnimalSlotMesh(slot, animId);
        if (part) {
          var off = slotOffsets[slot];
          part.position.set(off[0], off[1], off[2]);
          attachGroup.add(part);
        }
      });

      // Rebuild silly headgear (1 active hat slot) — cardboard_box slips DOWN over eyes like SA2!
      while (hatMount.children.length > 0) hatMount.remove(hatMount.children[0]);
      if (data.hatId) {
        var hat = Attachments.buildHatMesh(data.hatId);
        if (hat) hatMount.add(hat);
      }
      if (data.hatId === 'cardboard_box') {
        hatMount.position.set(0, 0.62, 0.05);
      } else {
        hatMount.position.set(0, 1.07, 0.01);
      }

      // Rebuild evolved Angelic / Demon / Neutral visual accents
      while (evoMount.children.length > 0) evoMount.remove(evoMount.children[0]);
      if (data.evolved && Attachments.buildEvolutionAccents) {
        var evoAcc = Attachments.buildEvolutionAccents(data.alignment || 'neutral', true);
        if (evoAcc) evoMount.add(evoAcc);
      }

      // Rebuild floating emotion ball (Neutral sphere / Angelic golden Halo / Demon spiky diamond)
      while (ballMount.children.length > 0) ballMount.remove(ballMount.children[0]);
      ballMount.add(Attachments.buildEmotionBall(data.alignment || 'neutral'));
      // Shift emotion ball slightly higher when wearing a hat so they never collide!
      ballMount.position.y = data.hatId === 'cardboard_box' ? 1.42 : data.hatId ? 1.62 : 1.44;
    }

    applyAppearance(chaoData);

    // Runtime AI & Animation state
    var state = {
      id: chaoData.id,
      colorId: chaoData.colorId,
      isRainbow: Boolean(Catalog.CHAO_COLORS[chaoData.colorId] && Catalog.CHAO_COLORS[chaoData.colorId].isRainbow),
      phase: Math.random() * Math.PI * 2,
      targetX: chaoData.homePos ? chaoData.homePos.x : 0,
      targetZ: chaoData.homePos ? chaoData.homePos.z : 1,
      wanderTimer: 1.5 + Math.random() * 2.5,
      hopVel: 0,
      hopY: 0,
      squash: 0,
      spinTimer: 0,
      bonkTimer: 0,
      selected: false,
      swimming: false,
      hue: Math.random(),
    };

    actor.position.set(state.targetX, 0, state.targetZ);

    function triggerHop(power) {
      state.hopVel = Math.max(state.hopVel, power || 3.4);
      state.squash = 0.24;
    }

    function triggerBonk() {
      state.bonkTimer = 0.45;
      state.hopVel = 2.6;
      state.squash = -0.22;
    }

    function triggerCelebrate() {
      state.hopVel = 4.2;
      state.spinTimer = 0.7;
      state.squash = 0.26;
    }

    function triggerUseItem(kind) {
      if (kind === 'fruit') {
        state.hopVel = 2.9;
        state.squash = 0.28;
        state.bonkTimer = 0;
        state.eatTimer = 1.05;
      } else {
        state.hopVel = 4.0;
        state.spinTimer = 0.65;
        state.squash = 0.24;
      }
    }

    function update(dt, elapsed, isSelected, onSplash) {
      state.selected = isSelected;
      if (mixer) mixer.update(dt);

      // Gentle wandering inside the sunny grass clearing + shallow pond
      state.wanderTimer -= dt;
      if (state.wanderTimer <= 0) {
        state.wanderTimer = 3.2 + Math.random() * 4.0;
        var ang = Math.random() * Math.PI * 2;
        var rad = 1.2 + Math.random() * 4.4;
        state.targetX = Math.max(-5.8, Math.min(5.8, Math.cos(ang) * rad));
        state.targetZ = Math.max(-3.6, Math.min(4.2, Math.sin(ang) * rad));
      }

      var dx = state.targetX - actor.position.x;
      var dz = state.targetZ - actor.position.z;
      var dist = Math.hypot(dx, dz);
      var moving = dist > 0.18;
      if (moving) {
        var spd = state.swimming ? 1.05 : 1.35;
        actor.position.x += (dx / dist) * spd * dt;
        actor.position.z += (dz / dist) * spd * dt;
        var desiredYaw = Math.atan2(dx, dz);
        var diff = desiredYaw - actor.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        actor.rotation.y += diff * Math.min(1, dt * 6);
      }

      // Shallow swimming pond detection (centered around x=-4.4, z=-2.2, r=2.3)
      var pd = Math.hypot(actor.position.x + 4.4, actor.position.z + 2.2);
      var inWater = pd < 2.2;
      if (inWater && !state.swimming && onSplash) {
        onSplash(actor.position.x, actor.position.z);
      }
      state.swimming = inWater;

      // Hop / physics bounce
      if (state.hopY > 0 || state.hopVel > 0) {
        state.hopVel -= 11.5 * dt;
        state.hopY += state.hopVel * dt;
        if (state.hopY <= 0) {
          state.hopY = 0;
          state.hopVel = 0;
          state.squash = -0.14;
        }
      }
      state.squash += (0 - state.squash) * Math.min(1, dt * 10);

      // Cute procedural waddle/bob/ear-tilt animations
      var t = elapsed * (moving ? 6.2 : 2.5) + state.phase;
      var bob = moving ? Math.abs(Math.sin(t)) * 0.08 : Math.sin(t) * 0.03;
      var waddle = moving ? Math.sin(t) * 0.1 : Math.sin(t * 0.6) * 0.025;
      var waterDrop = state.swimming ? -0.14 : 0;

      if (state.spinTimer > 0) {
        state.spinTimer = Math.max(0, state.spinTimer - dt);
        actor.rotation.y += dt * 11;
      }
      if (state.bonkTimer > 0) {
        state.bonkTimer = Math.max(0, state.bonkTimer - dt);
        waddle += Math.sin(elapsed * 42) * 0.25;
      }
      if (state.eatTimer > 0) {
        state.eatTimer = Math.max(0, state.eatTimer - dt);
        // Happy chomp-chomp bounce while eating delivered fruit!
        bob += Math.abs(Math.sin(elapsed * 18)) * 0.09;
        waddle += Math.sin(elapsed * 14) * 0.08;
      }

      pivot.position.y = state.hopY + bob + waterDrop;
      pivot.rotation.z = waddle;
      pivot.rotation.x = moving ? 0.07 : (state.eatTimer > 0 ? Math.sin(elapsed * 18) * 0.14 : 0);

      var baseScale = chaoData.evolved ? 1.05 : 1.0;
      var sqY = baseScale * (1 + state.squash);
      var sqXZ = baseScale * (1 - state.squash * 0.48);
      pivot.scale.set(sqXZ, sqY, sqXZ);

      // Floating emotion ball bob & spin
      var baseBallY = chaoData.hatId === 'cardboard_box' ? 1.42 : chaoData.hatId ? 1.62 : 1.44;
      ballMount.position.y = baseBallY + Math.sin(elapsed * 3.4 + state.phase) * 0.065;
      ballMount.rotation.y += dt * (chaoData.alignment === 'dark' ? 2.8 : 1.3);

      // Animated Rainbow HSL shimmer!
      if (state.isRainbow) {
        state.hue = (state.hue + dt * 0.22) % 1;
        var rc = new THREE.Color().setHSL(state.hue, 0.85, 0.68);
        for (var i = 0; i < tintedMaterials.length; i++) {
          tintedMaterials[i].color.copy(rc);
        }
      }

      // Highlight ring when selected
      if (isSelected && !chaoData.evolved) {
        auraMesh.material.color.set('#fff176');
        auraMesh.material.opacity = 0.48;
      } else if (chaoData.evolved) {
        auraMesh.material.opacity = isSelected ? 0.72 : 0.45;
      } else {
        auraMesh.material.opacity = 0.0;
      }
    }

    function setCocoon(active, alignment, elapsed, progress) {
      if (!active) {
        cocoonMount.visible = false;
        pivot.visible = true;
        return;
      }
      if (!cocoonMount.userData.align || cocoonMount.userData.align !== alignment) {
        while (cocoonMount.children.length > 0) cocoonMount.remove(cocoonMount.children[0]);
        var cm = Attachments.buildCocoonMesh(alignment || 'neutral');
        cocoonMount.add(cm);
        cocoonMount.userData.align = alignment;
        cocoonMount.userData.cm = cm;
      }
      cocoonMount.visible = true;
      pivot.visible = false;
      var p = Math.max(0, Math.min(1, progress || 0));
      var wobble = Math.sin((elapsed || 0) * (9 + p * 18)) * (0.08 + p * 0.14);
      var pulse = 1.0 + Math.sin((elapsed || 0) * 10) * (0.06 + p * 0.1);
      cocoonMount.rotation.z = wobble;
      cocoonMount.scale.setScalar(pulse * (0.95 + p * 0.2));
      var cmRef = cocoonMount.userData.cm;
      if (cmRef && cmRef.userData) {
        if (cmRef.userData.halo1) cmRef.userData.halo1.rotation.z = (elapsed || 0) * 3.2;
        if (cmRef.userData.halo2) cmRef.userData.halo2.rotation.x = (elapsed || 0) * 2.5;
      }
    }

    function setManualPose(x, y, z, yaw, bob, pitch, roll, dt, elapsed) {
      actor.position.set(x, y || 0, z);
      actor.rotation.y = yaw || 0;
      pivot.position.y = bob || 0;
      pivot.rotation.x = pitch || 0;
      pivot.rotation.z = roll || 0;
      if (mixer && dt) mixer.update(dt);
      var baseBallY = chaoData.hatId === 'cardboard_box' ? 1.42 : chaoData.hatId ? 1.62 : 1.44;
      ballMount.position.y = baseBallY + Math.sin((elapsed || 0) * 4.2 + state.phase) * 0.055;
      ballMount.rotation.y += (dt || 0.016) * (chaoData.alignment === 'dark' ? 3.2 : 1.4);
      if (state.isRainbow) {
        state.hue = (state.hue + (dt || 0.016) * 0.28) % 1;
        var rc = new THREE.Color().setHSL(state.hue, 0.85, 0.68);
        for (var i = 0; i < tintedMaterials.length; i++) {
          tintedMaterials[i].color.copy(rc);
        }
      }
      auraMesh.material.opacity = 0;
    }

    return {
      id: chaoData.id,
      group: actor,
      state: state,
      updateData: function (nextData) {
        chaoData = nextData;
        state.colorId = nextData.colorId;
        state.isRainbow = Boolean(Catalog.CHAO_COLORS[nextData.colorId] && Catalog.CHAO_COLORS[nextData.colorId].isRainbow);
        applyAppearance(nextData);
      },
      triggerHop: triggerHop,
      triggerBonk: triggerBonk,
      triggerCelebrate: triggerCelebrate,
      triggerUseItem: triggerUseItem,
      setCocoon: setCocoon,
      setManualPose: setManualPose,
      update: update,
    };
  }

  // ---- Verified Helper .glb Loader (Sonic, Tails, Eggman, Shadow, etc.) ----
  function loadHelperTemplate(modelUrl) {
    if (!modelUrl) return Promise.reject(new Error('No helper modelUrl'));
    if (helperTemplateCache[modelUrl]) return Promise.resolve(helperTemplateCache[modelUrl]);
    if (helperTemplatePromises[modelUrl]) return helperTemplatePromises[modelUrl];

    helperTemplatePromises[modelUrl] = new Promise(function (resolve, reject) {
      if (!window.GLTFLoader) {
        reject(new Error('GLTFLoader missing'));
        return;
      }
      var loader = new window.GLTFLoader();
      loader.load(
        modelUrl,
        function (gltf) {
          var rootScene = gltf.scene;
          var clipNames = (gltf.animations || []).map(function (c) { return c.name; });
          var bones = [];
          var limbNames = [];
          rootScene.traverse(function (c) {
            if (c.isBone) bones.push(c.name);
            if (/arm|hand|leg|foot|tail|wing|ear|head|neck|spine/i.test(c.name || '')) {
              limbNames.push(c.name);
            }
          });
          console.info('[ChaoPlay Helper]', modelUrl, 'clips:', clipNames.length, 'bones:', bones.length, 'limbs:', limbNames.slice(0, 6));

          rootScene.updateMatrixWorld(true);
          var box = new THREE.Box3();
          rootScene.traverse(function (child) {
            if (child.isMesh && child.visible) {
              box.expandByObject(child);
            }
          });
          var size = new THREE.Vector3();
          box.getSize(size);
          var height = size.y > 0.05 ? size.y : 1.0;
          var normScale = 1.52 / height;
          var info = {
            scene: rootScene,
            animations: gltf.animations || [],
            normScale: normScale,
            minY: box.min.y,
            hasRig: bones.length > 0,
          };
          helperTemplateCache[modelUrl] = info;
          resolve(info);
        },
        undefined,
        function (err) {
          delete helperTemplatePromises[modelUrl];
          reject(err);
        }
      );
    });
    return helperTemplatePromises[modelUrl];
  }

  function createHelperActor(helperDef, templateInfo) {
    var actor = new THREE.Group();
    actor.name = 'helper_actor_' + helperDef.id;
    actor.userData = { kind: 'helper', helperId: helperDef.id };

    var pivot = new THREE.Group();
    actor.add(pivot);

    var shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 18),
      new THREE.MeshBasicMaterial({ color: 0x1e3a2f, transparent: true, opacity: 0.3, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI * 0.5;
    shadowDisc.position.y = 0.02;
    actor.add(shadowDisc);

    // Neutral cheerful ring under helper (no alignment hint leakage!)
    var auraColor = new THREE.Color(helperDef.color || '#4dd0e1');
    var auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.04, 6, 22),
      new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.5, depthWrite: false })
    );
    auraRing.rotation.x = Math.PI * 0.5;
    auraRing.position.y = 0.05;
    actor.add(auraRing);

    var modelClone = window.SkeletonUtils
      ? window.SkeletonUtils.clone(templateInfo.scene)
      : templateInfo.scene.clone(true);
    modelClone.scale.setScalar(templateInfo.normScale);
    modelClone.position.y = -templateInfo.minY * templateInfo.normScale;
    modelClone.traverse(function (c) {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = false;
      }
    });
    pivot.add(modelClone);

    // Mount point right in front of the helper for live 3D item delivery!
    var deliveryMount = new THREE.Group();
    deliveryMount.name = 'helper_delivery_mount';
    deliveryMount.position.set(0, 0.88, 0.52);
    pivot.add(deliveryMount);

    function buildDeliveryItemMesh(kind, itemId) {
      var g = new THREE.Group();
      if (kind === 'hat' && Attachments && Attachments.buildHatMesh) {
        var hMesh = Attachments.buildHatMesh(itemId);
        if (hMesh) {
          hMesh.scale.setScalar(0.95);
          g.add(hMesh);
          return g;
        }
      }
      var fDef = (Catalog.FRUITS && Catalog.FRUITS[itemId]) || { color: '#ec407a' };
      var fruitMat = new THREE.MeshStandardMaterial({ color: fDef.color, roughness: 0.35, metalness: 0.05 });
      if (itemId === 'star_fruit') {
        var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), fruitMat);
        star.scale.set(1.1, 0.85, 1.1);
        g.add(star);
      } else if (itemId === 'heart_fruit') {
        var pear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), fruitMat);
        pear.scale.set(0.95, 1.25, 0.95);
        g.add(pear);
      } else {
        var berry = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), fruitMat);
        g.add(berry);
      }
      var leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.7 })
      );
      leaf.scale.set(1.4, 0.45, 0.8);
      leaf.position.set(0.08, 0.22, 0);
      leaf.rotation.z = 0.45;
      g.add(leaf);
      return g;
    }

    // Capture rest pose for secondary procedural limb/tail sway
    var swayBones = [];
    modelClone.traverse(function (node) {
      if (node.isBone && /tail|ear|wing|hair|ribbon|arm|head|spine/i.test(node.name || '')) {
        swayBones.push({ node: node, restQuat: node.quaternion.clone(), name: node.name });
      }
    });

    var mixer = null;
    if (templateInfo.animations && templateInfo.animations.length > 0 && THREE.AnimationMixer) {
      mixer = new THREE.AnimationMixer(modelClone);
      var clip = templateInfo.animations.find(function (c) { return /walk|run|idle/i.test(c.name); }) || templateInfo.animations[0];
      var action = mixer.clipAction(clip);
      action.play();
    }

    var state = {
      petCooldown: 5.5,
      petGestureTimer: 0,
      targetChaoId: null,
      wanderX: 2.2,
      wanderZ: -1.4,
      moving: false,
      phase: Math.random() * Math.PI * 2,
      delivery: null, // { chaoId, kind, itemId, pauseTimer, onDelivered }
    };
    actor.position.set(2.8, 0, -1.6);

    function clearDeliveryMount() {
      while (deliveryMount.children.length > 0) deliveryMount.remove(deliveryMount.children[0]);
    }

    function queueDelivery(chaoId, kind, itemId, onDelivered) {
      // If a previous delivery was in flight, settle it first cleanly
      if (state.delivery && state.delivery.onDelivered) {
        var prev = state.delivery.onDelivered;
        state.delivery = null;
        clearDeliveryMount();
        prev();
      }
      clearDeliveryMount();
      deliveryMount.add(buildDeliveryItemMesh(kind, itemId));
      state.delivery = {
        chaoId: chaoId,
        kind: kind,
        itemId: itemId,
        pauseTimer: 0,
        onDelivered: onDelivered,
      };
      state.petGestureTimer = 0;
    }

    var tmpQ = new THREE.Quaternion();
    var tmpEuler = new THREE.Euler();

    function update(dt, elapsed, chaoList, onPet) {
      if (mixer) mixer.update(dt);

      var target = null;
      if (state.delivery && chaoList) {
        target = chaoList.find(function (c) { return c.id === state.delivery.chaoId; }) || chaoList[0] || null;
      } else if (chaoList && chaoList.length > 0) {
        target = chaoList[0];
        var bestD = Infinity;
        for (var i = 0; i < chaoList.length; i++) {
          var d = Math.hypot(chaoList[i].x - actor.position.x, chaoList[i].z - actor.position.z);
          if (d < bestD) { bestD = d; target = chaoList[i]; }
        }
      }

      if (state.delivery && target) {
        var dgX = target.x + 0.72;
        var dgZ = target.z + 0.25;
        var ddx = dgX - actor.position.x;
        var ddz = dgZ - actor.position.z;
        var ddist = Math.hypot(ddx, ddz);

        if (state.delivery.pauseTimer > 0) {
          state.delivery.pauseTimer -= dt;
          state.moving = false;
          var faceYaw = Math.atan2(target.x - actor.position.x, target.z - actor.position.z);
          actor.rotation.y += (faceYaw - actor.rotation.y) * Math.min(1, dt * 10);
          deliveryMount.position.y = 0.88 + Math.sin(elapsed * 12) * 0.08;
          if (state.delivery.pauseTimer <= 0) {
            var doneDel = state.delivery;
            state.delivery = null;
            clearDeliveryMount();
            state.petCooldown = 6.5;
            if (doneDel.onDelivered) doneDel.onDelivered(doneDel.chaoId, doneDel.kind, doneDel.itemId, target.x, target.z);
          }
        } else if (ddist > 0.34) {
          state.moving = true;
          var dSpd = 3.15;
          actor.position.x += (ddx / ddist) * dSpd * dt;
          actor.position.z += (ddz / ddist) * dSpd * dt;
          var dyaw = Math.atan2(ddx, ddz);
          var ddiff = dyaw - actor.rotation.y;
          while (ddiff > Math.PI) ddiff -= Math.PI * 2;
          while (ddiff < -Math.PI) ddiff += Math.PI * 2;
          actor.rotation.y += ddiff * Math.min(1, dt * 9);
          deliveryMount.position.y = 0.92 + Math.abs(Math.sin(elapsed * 10)) * 0.08;
          deliveryMount.rotation.y += dt * 2.2;
        } else {
          state.moving = false;
          state.delivery.pauseTimer = 0.45;
        }
      } else {
        state.petCooldown -= dt;
        var goalX = target ? target.x + 0.85 : state.wanderX;
        var goalZ = target ? target.z + 0.25 : state.wanderZ;
        var dx = goalX - actor.position.x;
        var dz = goalZ - actor.position.z;
        var dist = Math.hypot(dx, dz);

        if (state.petGestureTimer > 0) {
          state.petGestureTimer = Math.max(0, state.petGestureTimer - dt);
          state.moving = false;
          if (target) {
            var lookYaw = Math.atan2(target.x - actor.position.x, target.z - actor.position.z);
            actor.rotation.y += (lookYaw - actor.rotation.y) * Math.min(1, dt * 8);
          }
        } else if (dist > 0.35) {
          state.moving = true;
          var spd = 1.65;
          actor.position.x += (dx / dist) * spd * dt;
          actor.position.z += (dz / dist) * spd * dt;
          var desiredYaw = Math.atan2(dx, dz);
          var diff = desiredYaw - actor.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          actor.rotation.y += diff * Math.min(1, dt * 7);
        } else {
          state.moving = false;
          if (target && state.petCooldown <= 0) {
            state.petCooldown = 9.0;
            state.petGestureTimer = 1.1;
            if (onPet) onPet(target.id, helperDef, actor.position.x, actor.position.z);
          }
        }
      }

      // Procedural bob, waddle, turn lean, and petting bounce (works on both rigged & statue GLBs!)
      var t = elapsed * (state.moving ? (state.delivery ? 10.5 : 7.5) : state.petGestureTimer > 0 ? 11.0 : 2.8) + state.phase;
      var bob = state.moving ? Math.abs(Math.sin(t)) * (state.delivery ? 0.14 : 0.11) : state.petGestureTimer > 0 ? Math.abs(Math.sin(t)) * 0.16 : Math.sin(t) * 0.03;
      var roll = state.moving ? Math.sin(t) * 0.09 : state.petGestureTimer > 0 ? Math.sin(t) * 0.12 : Math.sin(t * 0.5) * 0.025;
      var pitch = state.petGestureTimer > 0 ? 0.22 : state.moving ? (state.delivery ? 0.14 : 0.08) : 0;
      pivot.position.y = bob;
      pivot.rotation.z = roll;
      pivot.rotation.x = pitch;

      // Secondary bone sway after mixer.update() relative to captured rest pose
      for (var b = 0; b < swayBones.length; b++) {
        var sb = swayBones[b];
        var amp = /tail|ear|wing|ribbon|hair/i.test(sb.name) ? 0.12 : 0.05;
        var freq = state.moving ? 6.5 : 2.4;
        tmpEuler.set(0, 0, Math.sin(elapsed * freq - b * 0.65) * amp);
        tmpQ.setFromEuler(tmpEuler);
        sb.node.quaternion.copy(sb.restQuat).multiply(tmpQ);
      }

      auraRing.material.opacity = (state.petGestureTimer > 0 || state.delivery) ? 0.85 : 0.4 + Math.sin(elapsed * 3) * 0.1;
    }

    return {
      id: helperDef.id,
      helperDef: helperDef,
      group: actor,
      queueDelivery: queueDelivery,
      update: update,
    };
  }

  root.ChaoPlayModelLoader = {
    loadChaoTemplate: loadChaoTemplate,
    createChaoActor: createChaoActor,
    loadHelperTemplate: loadHelperTemplate,
    createHelperActor: createHelperActor,
    getTemplateInfo: function () { return templateData; },
  };
})(typeof window !== 'undefined' ? window : globalThis);

// Synchronized 2D Show-Art World Renderer + Three.js 3D Hero Pup, High-Detail 3D Enemies & Picker Preview
(function (root) {
  const THREE = root.THREE;
  const Rules = root.PawAdventureRules;
  const Audio = root.PawAdventureAudio;
  const PupModels = root.PawPupModels;
  const EnemyModels = root.PawEnemyModels;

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

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function createPickerPreviewRenderer(canvas) {
    if (!THREE || !PupModels || !canvas) {
      return {
        setPup() {},
        setActive() {},
        refreshModel() {},
        dispose() {},
      };
    }

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return {
        setPup() {},
        setActive() {},
        refreshModel() {},
        dispose() {},
      };
    }

    const softwareGl = isSoftwareWebGLRenderer(renderer);
    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 1.05, 3.3);
    camera.lookAt(0, 0.72, 0);

    const hemi = new THREE.HemisphereLight('#ffffff', '#bae6fd', 1.3);
    const dir = new THREE.DirectionalLight('#fffbeb', 1.35);
    dir.position.set(2.5, 4, 3);
    scene.add(hemi, dir);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.92, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.4 })
    );
    pedestal.position.y = -0.07;
    scene.add(pedestal);

    let currentVisual = null;
    let currentPupId = 'chase';
    let active = true;
    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let lastDrawMs = 0;

    function syncSize() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(120, Math.round(rect.width || 220));
      const h = Math.max(120, Math.round(rect.height || 200));
      if (canvas.width !== w || canvas.height !== h) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
    }

    function setPup(pupId) {
      currentPupId = pupId || 'chase';
      if (currentVisual) {
        scene.remove(currentVisual.group);
      }
      currentVisual = PupModels.createPupVisual(currentPupId);
      currentVisual.group.position.set(0, 0, 0);
      scene.add(currentVisual.group);
    }

    function setActive(next) {
      active = Boolean(next);
      if (active && !rafId && !disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick(now) {
      if (disposed || !active) {
        rafId = 0;
        return;
      }
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (softwareGl && now - lastDrawMs < 55) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastDrawMs = now;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      syncSize();
      if (currentVisual) {
        currentVisual.animate(now / 1000, (now / 1000) * 5, true, 0, true, dt);
      }
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    }

    setPup('chase');
    syncSize();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);

    return {
      setPup,
      setActive,
      refreshModel() {
        setPup(currentPupId);
      },
      dispose() {
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
        renderer.dispose();
      },
    };
  }

  function createGameEngine({ worldCanvas, heroCanvas, onHudUpdate, onFinish, onToast }) {
    const ctx = worldCanvas.getContext('2d');

    let renderer = null;
    let softwareGl = false;
    let heroScene = null;
    let heroCamera = null;
    let heroVisual = null;
    let heroAnchor = null;
    let enemyLayer = null;
    const enemyVisualPool = new Map();

    if (THREE && PupModels && heroCanvas) {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas: heroCanvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        });
        softwareGl = isSoftwareWebGLRenderer(renderer);
        const isLowEndTablet = (() => {
          try {
            if (Number(navigator?.deviceMemory || 0) > 0 && Number(navigator.deviceMemory) <= 4) return true;
            const gl = renderer.getContext();
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            if (dbg && /mali-g52|mali-g31|mali-g51|powervr|adreno\s*[345]/i.test(String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''))) return true;
          } catch {}
          return false;
        })();
        heroCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
        renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isLowEndTablet ? 1.25 : 1.5));
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        heroScene = new THREE.Scene();
        heroCamera = new THREE.OrthographicCamera(0, 800, 600, 0, -500, 500);
        const hemi = new THREE.HemisphereLight('#ffffff', '#bae6fd', 1.38);
        const dir = new THREE.DirectionalLight('#fffbeb', 1.3);
        dir.position.set(180, 320, 280);
        const rim = new THREE.DirectionalLight('#e0f2fe', 0.45);
        rim.position.set(-160, 120, -180);
        heroScene.add(hemi, dir, rim);

        enemyLayer = new THREE.Group();
        heroScene.add(enemyLayer);

        heroAnchor = new THREE.Group();
        heroScene.add(heroAnchor);
      } catch {
        renderer = null;
      }
    }

    let sim = null;
    let running = false;
    let paused = false;
    let viewW = 960;
    let viewH = 600;
    let worldZoom = Rules.computeCameraZoomPure(960, 600);
    let jumpHeld = false;
    let jumpQueued = false;
    let cameraX = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let lastWebglDraw = 0;
    let hudAccumulator = 0;
    let walkDustTimer = 0;

    const MAX_PARTICLES = 75;
    const particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 6,
      color: '#fde047',
    }));

    function spawnBurst(worldX, worldY, color, count = 10, sizeScale = 1) {
      let spawned = 0;
      for (let i = 0; i < MAX_PARTICLES && spawned < count; i += 1) {
        const pt = particles[i];
        if (pt.active) continue;
        const ang = (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.5;
        const spd = (70 + Math.random() * 140) * sizeScale;
        pt.active = true;
        pt.x = worldX;
        pt.y = worldY;
        pt.vx = Math.cos(ang) * spd;
        pt.vy = Math.sin(ang) * spd + 90 * sizeScale;
        pt.life = 0.48 + Math.random() * 0.24;
        pt.maxLife = pt.life;
        pt.size = (8 + Math.random() * 6) * sizeScale;
        pt.color = color;
        spawned += 1;
      }
    }

    function clearParticles() {
      for (let i = 0; i < MAX_PARTICLES; i += 1) {
        particles[i].active = false;
      }
    }

    function clearEnemyPool() {
      if (enemyLayer) {
        while (enemyLayer.children.length > 0) {
          enemyLayer.remove(enemyLayer.children[0]);
        }
      }
      enemyVisualPool.clear();
    }

    function getOrCreateEnemyActor(key, kind) {
      if (!enemyLayer || !EnemyModels) return null;
      if (enemyVisualPool.has(key)) {
        return enemyVisualPool.get(key);
      }
      const visual = EnemyModels.createEnemyVisual(kind);
      const anchor = new THREE.Group();
      anchor.add(visual.group);
      enemyLayer.add(anchor);
      const entry = { visual, anchor };
      enemyVisualPool.set(key, entry);
      return entry;
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(320, window.innerWidth || 960);
      viewH = Math.max(320, window.innerHeight || 600);
      worldZoom = Rules.computeCameraZoomPure(viewW, viewH);

      worldCanvas.width = Math.floor(viewW * dpr);
      worldCanvas.height = Math.floor(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (renderer && heroCamera) {
        renderer.setSize(viewW, viewH, false);
        heroCamera.left = 0;
        heroCamera.right = viewW;
        heroCamera.top = viewH;
        heroCamera.bottom = 0;
        heroCamera.updateProjectionMatrix();
      }
    }

    function mountHeroModel(pupId) {
      if (!heroAnchor || !PupModels) return;
      if (heroVisual) {
        heroAnchor.remove(heroVisual.group);
      }
      heroVisual = PupModels.createPupVisual(pupId);
      heroVisual.group.rotation.y = -0.34;
      heroAnchor.add(heroVisual.group);
    }

    function startLevel(pupId, levelId) {
      sim = Rules.createSimulationState(pupId, levelId);
      cameraX = 0;
      jumpHeld = false;
      jumpQueued = false;
      paused = false;
      running = true;
      walkDustTimer = 0;
      clearParticles();
      clearEnemyPool();
      resize();
      mountHeroModel(sim.pupId);
      if (onHudUpdate) onHudUpdate(sim, true);
      lastTime = performance.now();
      if (!rafId) {
        rafId = requestAnimationFrame(loop);
      }
    }

    function setPaused(next) {
      paused = Boolean(next);
      if (!paused) {
        lastTime = performance.now();
      }
    }

    function stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function triggerJump(isDown) {
      if (!running || paused || !sim || sim.finished) return;
      if (isDown) {
        jumpHeld = true;
        jumpQueued = true;
      } else {
        jumpHeld = false;
      }
    }

    function getGroundScreenY() {
      return Math.round(viewH * 0.74);
    }

    function worldToScreen(wx, wy) {
      return {
        x: (wx - cameraX) * worldZoom,
        y: getGroundScreenY() - wy * worldZoom,
      };
    }

    // PAW Patrol Show-Style Painterly Clouds
    function drawShowCloud(cx, cy, sc) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(219, 234, 254, 0.75)';
      ctx.beginPath();
      ctx.ellipse(26, 12, 34, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 4, 18, 0, Math.PI * 2);
      ctx.arc(20, -6, 24, 0, Math.PI * 2);
      ctx.arc(44, -2, 20, 0, Math.PI * 2);
      ctx.arc(58, 7, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // PAW Patrol Lookout Tower (Midground Show Landmark)
    function drawLookoutTowerLandmark(tx, gy, s = 1) {
      ctx.save();
      ctx.translate(tx, gy);
      ctx.scale(s, s);
      // Blue base deck
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -38, -28, 76, 28, 6);
      ctx.fill();
      ctx.stroke();

      // Tapered white fiberglass shaft with blue band
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-24, -28);
      ctx.lineTo(-17, -148);
      ctx.lineTo(17, -148);
      ctx.lineTo(24, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Wraparound yellow/silver slide tube
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(16, -118);
      ctx.bezierCurveTo(46, -104, 48, -56, 28, -20);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Observation red cupola deck & glass window rim
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.fillStyle = '#ef4444';
      roundRect(ctx, -36, -172, 72, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(-26, -166, 52, 12);

      // PAW Shield emblem on spire
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(0, -102, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Iconic conical blue roof + periscope tip
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(-40, -172);
      ctx.quadraticCurveTo(0, -222, 40, -172);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.fillRect(-3, -214, 6, 16);
      ctx.beginPath();
      ctx.arc(0, -216, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBackground(level, time) {
      const groundScreenY = getGroundScreenY();

      // Rich PAW Patrol multi-stop sunny gradient sky
      const sky = ctx.createLinearGradient(0, 0, 0, groundScreenY + 30);
      sky.addColorStop(0, level.skyTop);
      sky.addColorStop(0.7, level.skyBottom);
      sky.addColorStop(1, '#ffffff');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

      // Soft warm sunbeams & sun disc
      const sunX = viewW * 0.85;
      const sunY = viewH * 0.14;
      const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 90);
      glow.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
      glow.addColorStop(0.45, 'rgba(254, 240, 138, 0.36)');
      glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26 + Math.sin(time * 1.8) * 1.5, 0, Math.PI * 2);
      ctx.fill();

      const pCam = cameraX * Math.max(0.28, worldZoom);
      const cloudSpan = Math.max(1200, viewW + 420);
      for (let i = 0; i < 6; i += 1) {
        const raw = i * 280 - pCam * 0.14 + time * 7;
        const cx = (((raw % cloudSpan) + cloudSpan) % cloudSpan) - 140;
        const cy = 54 + (i % 3) * 34;
        drawShowCloud(cx, cy, 0.72 + (i % 2) * 0.25);
      }

      if (level.theme === 'bay') {
        // Far coastal headlands
        ctx.fillStyle = '#93c5fd';
        ctx.beginPath();
        ctx.moveTo(0, groundScreenY);
        for (let x = 0; x <= viewW + 140; x += 140) {
          const h = 42 + Math.sin((x + pCam * 0.1) * 0.006) * 28;
          ctx.lineTo(x, groundScreenY - h);
        }
        ctx.lineTo(viewW + 140, viewH);
        ctx.lineTo(0, viewH);
        ctx.closePath();
        ctx.fill();

        // Sparkling Adventure Bay sea band behind the hills
        const seaGrad = ctx.createLinearGradient(0, groundScreenY - 26, 0, groundScreenY + 26);
        seaGrad.addColorStop(0, '#38bdf8');
        seaGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = seaGrad;
        ctx.fillRect(0, groundScreenY - 18, viewW, viewH - groundScreenY + 18);

        // White sails gliding across the bay
        const boatSpan = 1600;
        for (let b = 0; b < 3; b += 1) {
          const rawB = 220 + b * 540 - pCam * 0.18 + Math.sin(time + b) * 12;
          const bx = (((rawB % boatSpan) + boatSpan) % boatSpan) - 120;
          if (bx < -80 || bx > viewW + 80) continue;
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(bx - 22, groundScreenY - 12);
          ctx.lineTo(bx + 22, groundScreenY - 12);
          ctx.lineTo(bx + 15, groundScreenY - 2);
          ctx.lineTo(bx - 15, groundScreenY - 2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(bx, groundScreenY - 46);
          ctx.lineTo(bx + 18, groundScreenY - 14);
          ctx.lineTo(bx, groundScreenY - 14);
          ctx.closePath();
          ctx.fill();
        }

        // Rolling layered storybook green meadows
        const hillStep = 260;
        const hillSpan = hillStep * 9;
        for (let i = 0; i < 9; i += 1) {
          const raw = i * hillStep - pCam * 0.25;
          const hx = (((raw % hillSpan) + hillSpan) % hillSpan) - hillStep;
          const hillH = 88 + (i % 3) * 24;
          const hillGrad = ctx.createLinearGradient(0, groundScreenY - hillH, 0, groundScreenY + 10);
          hillGrad.addColorStop(0, '#86efac');
          hillGrad.addColorStop(1, '#22c55e');
          ctx.fillStyle = hillGrad;
          ctx.beginPath();
          ctx.moveTo(hx - 40, groundScreenY + 10);
          ctx.quadraticCurveTo(hx + hillStep * 0.5, groundScreenY - hillH * 1.45, hx + hillStep + 40, groundScreenY + 10);
          ctx.closePath();
          ctx.fill();
        }

        // Stylized Adventure Bay pine & leafy trees + Coastal Lookout Tower
        const towerSpan = 1650;
        for (let i = 0; i < 2; i += 1) {
          const rawT = 320 + i * 825 - pCam * 0.3;
          const tx = (((rawT % towerSpan) + towerSpan) % towerSpan) - 180;
          if (tx > -140 && tx < viewW + 140) {
            drawLookoutTowerLandmark(tx, groundScreenY, 0.84);
          }
          // Coastal pine cluster nearby
          const treeX = tx + 160;
          if (treeX > -80 && treeX < viewW + 80) {
            ctx.fillStyle = '#92400e';
            ctx.fillRect(treeX - 5, groundScreenY - 34, 10, 34);
            ctx.fillStyle = '#15803d';
            ctx.beginPath();
            ctx.arc(treeX, groundScreenY - 52, 26, 0, Math.PI * 2);
            ctx.arc(treeX - 18, groundScreenY - 40, 18, 0, Math.PI * 2);
            ctx.arc(treeX + 18, groundScreenY - 40, 18, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Under-horizon neutral sandy earth trough so each pit trap displays its own hazard theme
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(0, groundScreenY + 12, viewW, viewH - groundScreenY);
      } else if (level.theme === 'city') {
        // Far skyscraper silhouettes + glowing Adventure City Ferris wheel
        const wheelRaw = 640 - pCam * 0.14;
        const wx = (((wheelRaw % 1800) + 1800) % 1800) - 200;
        if (wx > -180 && wx < viewW + 180) {
          ctx.save();
          ctx.translate(wx, groundScreenY - 125);
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, 74, 0, Math.PI * 2);
          ctx.stroke();
          for (let s = 0; s < 10; s += 1) {
            const a = time * 0.35 + (Math.PI * 2 * s) / 10;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * 74, Math.sin(a) * 74);
            ctx.stroke();
            ctx.fillStyle = s % 2 === 0 ? '#f43f5e' : '#facc15';
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 74, Math.sin(a) * 74, 7, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        const bPalette = [
          ['#60a5fa', '#3b82f6'],
          ['#a78bfa', '#7c3aed'],
          ['#f472b6', '#db2777'],
          ['#38bdf8', '#0284c7'],
          ['#94a3b8', '#475569'],
        ];
        const cityStep = 108;
        const citySpan = cityStep * 18;
        for (let i = 0; i < 18; i += 1) {
          const raw = i * cityStep - pCam * 0.25;
          const bx = (((raw % citySpan) + citySpan) % citySpan) - cityStep;
          if (bx < -120 || bx > viewW + 120) continue;
          const bh = 95 + ((i * 53) % 118);
          const [topC, botC] = bPalette[i % bPalette.length];
          const bGrad = ctx.createLinearGradient(0, groundScreenY - bh, 0, groundScreenY);
          bGrad.addColorStop(0, topC);
          bGrad.addColorStop(1, botC);
          ctx.fillStyle = bGrad;
          roundRect(ctx, bx, groundScreenY - bh, 74, bh + 10, 6);
          ctx.fill();
          if (i % 3 === 0) {
            // Sloped spire penthouse
            ctx.fillStyle = '#fde047';
            ctx.fillRect(bx + 34, groundScreenY - bh - 22, 6, 22);
          }
          ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
          for (let wy = groundScreenY - bh + 14; wy < groundScreenY - 22; wy += 16) {
            ctx.fillRect(bx + 11, wy, 14, 9);
            ctx.fillRect(bx + 44, wy, 14, 9);
          }
        }
        // Elevated Monorail beam + gliding express train
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, groundScreenY - 56, viewW, 10);
        const trainX = ((((time * 95 - pCam * 0.35) % (viewW + 460)) + viewW + 460) % (viewW + 460)) - 260;
        ctx.fillStyle = '#38bdf8';
        roundRect(ctx, trainX, groundScreenY - 78, 150, 24, 12);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        for (let tx = 14; tx < 130; tx += 28) {
          ctx.fillRect(trainX + tx, groundScreenY - 72, 18, 10);
        }

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, groundScreenY + 12, viewW, viewH - groundScreenY);
      } else if (level.theme === 'dino') {
        // Misty prehistoric volcano peaks + smoking crater glow
        const volcSpan = 1650;
        for (let v = 0; v < 2; v += 1) {
          const rawV = 360 + v * 840 - pCam * 0.14;
          const vx = (((rawV % volcSpan) + volcSpan) % volcSpan) - 220;
          if (vx < -220 || vx > viewW + 220) continue;
          const vGrad = ctx.createLinearGradient(vx, groundScreenY - 170, vx, groundScreenY);
          vGrad.addColorStop(0, '#57534e');
          vGrad.addColorStop(1, '#292524');
          ctx.fillStyle = vGrad;
          ctx.beginPath();
          ctx.moveTo(vx - 135, groundScreenY + 10);
          ctx.lineTo(vx - 28, groundScreenY - 152);
          ctx.lineTo(vx + 28, groundScreenY - 152);
          ctx.lineTo(vx + 135, groundScreenY + 10);
          ctx.closePath();
          ctx.fill();

          // Glowing amber crater + drifting steam rings
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.ellipse(vx, groundScreenY - 152, 24, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          for (let s = 0; s < 3; s += 1) {
            const sy = groundScreenY - 174 - s * 22 - ((time * 18 + s * 16) % 24);
            ctx.beginPath();
            ctx.arc(vx + Math.sin(time * 2 + s) * 10, sy, 12 + s * 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Crystal canyon waterfalls between lush jungle cliffs
        const fallSpan = 1320;
        for (let f = 0; f < 2; f += 1) {
          const rawF = 580 + f * 660 - pCam * 0.22;
          const fx = (((rawF % fallSpan) + fallSpan) % fallSpan) - 180;
          if (fx < -120 || fx > viewW + 120) continue;
          ctx.fillStyle = '#15803d';
          roundRect(ctx, fx - 64, groundScreenY - 116, 128, 122, 16);
          ctx.fill();
          const wfGrad = ctx.createLinearGradient(fx, groundScreenY - 108, fx, groundScreenY + 8);
          wfGrad.addColorStop(0, '#67e8f9');
          wfGrad.addColorStop(1, '#22d3ee');
          ctx.fillStyle = wfGrad;
          ctx.fillRect(fx - 22, groundScreenY - 108, 44, 118);
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.ellipse(fx, groundScreenY + 2, 34 + Math.sin(time * 8) * 4, 9, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Layered jungle canopy palms & prehistoric fern fans
        const palmStep = 165;
        const palmSpan = palmStep * 13;
        for (let i = 0; i < 13; i += 1) {
          const raw = i * palmStep - pCam * 0.32;
          const px = (((raw % palmSpan) + palmSpan) % palmSpan) - palmStep;
          if (px < -90 || px > viewW + 90) continue;
          const treeH = 78 + (i % 3) * 18;
          ctx.fillStyle = '#92400e';
          ctx.beginPath();
          ctx.moveTo(px - 7, groundScreenY + 6);
          ctx.quadraticCurveTo(px + 6, groundScreenY - treeH * 0.5, px - 3, groundScreenY - treeH);
          ctx.lineTo(px + 5, groundScreenY - treeH);
          ctx.quadraticCurveTo(px + 14, groundScreenY - treeH * 0.5, px + 7, groundScreenY + 6);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
          [-0.6, -0.2, 0.25, 0.65].forEach((ang, li) => {
            ctx.beginPath();
            ctx.ellipse(
              px + (li - 1.5) * 14,
              groundScreenY - treeH - Math.abs(li - 1.5) * -3,
              24,
              8,
              ang,
              0,
              Math.PI * 2
            );
            ctx.fill();
          });
        }
        ctx.fillStyle = '#292524';
        ctx.fillRect(0, groundScreenY + 12, viewW, viewH - groundScreenY);
      } else {
        // Pirate Ship High Seas: Distant Tropical Treasure Isles + Tall Masts + Sparkling Sea Swells
        const isleSpan = 1750;
        const rawIsle = 450 - pCam * 0.14;
        const ix = (((rawIsle % isleSpan) + isleSpan) % isleSpan) - 220;
        if (ix > -180 && ix < viewW + 180) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(ix, groundScreenY + 6, 86, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = '#15803d';
          ctx.fillRect(ix - 4, groundScreenY - 122, 8, 46);
          ctx.beginPath();
          ctx.ellipse(ix - 16, groundScreenY - 124, 20, 7, -0.3, 0, Math.PI * 2);
          ctx.ellipse(ix + 16, groundScreenY - 124, 20, 7, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tall Pirate Galleon Masts, Rigging & Sails
        const mastStep = 560;
        const mastSpan = mastStep * 5;
        for (let i = 0; i < 5; i += 1) {
          const rawM = 280 + i * mastStep - pCam * 0.36;
          const mx = (((rawM % mastSpan) + mastSpan) % mastSpan) - 220;
          if (mx < -160 || mx > viewW + 160) continue;

          // Rope rigging triangles
          ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(mx, groundScreenY - 210);
          ctx.lineTo(mx - 74, groundScreenY);
          ctx.moveTo(mx, groundScreenY - 210);
          ctx.lineTo(mx + 74, groundScreenY);
          ctx.stroke();

          ctx.fillStyle = '#78350f';
          ctx.fillRect(mx - 8, groundScreenY - 218, 16, 224);
          // Crow's nest + Crimson Jolly Flag
          ctx.fillStyle = '#92400e';
          roundRect(ctx, mx - 20, groundScreenY - 188, 40, 12, 4);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(mx + 6, groundScreenY - 216);
          ctx.lineTo(mx + 48, groundScreenY - 206 + Math.sin(time * 6 + i) * 5);
          ctx.lineTo(mx + 6, groundScreenY - 196);
          ctx.closePath();
          ctx.fill();

          // Billowing cream sail with emblem stripe
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(mx - 64, groundScreenY - 166);
          ctx.quadraticCurveTo(mx + 14, groundScreenY - 112, mx - 58, groundScreenY - 56);
          ctx.lineTo(mx + 58, groundScreenY - 56);
          ctx.quadraticCurveTo(mx + 82, groundScreenY - 112, mx + 64, groundScreenY - 166);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ef4444';
          ctx.fillRect(mx - 36, groundScreenY - 122, 72, 16);
        }

        // Deep ocean horizon rim; individual pits draw coral spikes, shark swells, whirlpools, or wrecks
        ctx.fillStyle = '#082f49';
        ctx.fillRect(0, groundScreenY + 8, viewW, viewH - groundScreenY);
      }
    }

    function drawPitTraps(level, time, visLeft, visRight) {
      if (!Array.isArray(level.pits)) return;
      const depth = Math.max(460, (viewH - getGroundScreenY()) / worldZoom + 140);

      level.pits.forEach((pit) => {
        if (pit.x + pit.width < visLeft - 40 || pit.x > visRight + 40) return;
        const x = pit.x;
        const w = pit.width;
        const cx = x + w * 0.5;
        const kind = pit.trapType || 'bay-water';

        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 4, -8, w + 8, depth);
        ctx.clip();

        if (kind === 'bubbling-lava') {
          const lavaGrad = ctx.createLinearGradient(0, 12, 0, 220);
          lavaGrad.addColorStop(0, '#fde047');
          lavaGrad.addColorStop(0.28, '#f97316');
          lavaGrad.addColorStop(0.75, '#dc2626');
          lavaGrad.addColorStop(1, '#7f1d1d');
          ctx.fillStyle = '#292524';
          ctx.fillRect(x - 4, 0, w + 8, depth);
          ctx.fillStyle = lavaGrad;
          ctx.beginPath();
          ctx.moveTo(x - 4, 24);
          for (let lx = x - 4; lx <= x + w + 8; lx += 16) {
            ctx.lineTo(lx, 20 + Math.sin(time * 5 + lx * 0.1) * 4);
          }
          ctx.lineTo(x + w + 8, depth);
          ctx.lineTo(x - 4, depth);
          ctx.closePath();
          ctx.fill();
          // Glowing lava bubbles & floating sparks
          for (let b = 0; b < 4; b += 1) {
            const bx = x + 20 + ((b * 33) % Math.max(24, w - 36));
            const phase = (time * 1.4 + b * 0.45) % 1;
            const by = 42 - phase * 24;
            const br = 6 + Math.sin(phase * Math.PI) * 7;
            ctx.fillStyle = b % 2 === 0 ? '#fef08a' : '#fb923c';
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#9a3412';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        } else if (kind === 'tar-pit') {
          ctx.fillStyle = '#44403c';
          ctx.fillRect(x - 4, 0, w + 8, depth);
          const tarGrad = ctx.createLinearGradient(0, 16, 0, 200);
          tarGrad.addColorStop(0, '#3f3f46');
          tarGrad.addColorStop(0.5, '#18181b');
          tarGrad.addColorStop(1, '#09090b');
          ctx.fillStyle = tarGrad;
          ctx.beginPath();
          ctx.moveTo(x - 4, 22);
          for (let tx = x - 4; tx <= x + w + 8; tx += 18) {
            ctx.lineTo(tx, 20 + Math.cos(time * 2.5 + tx * 0.08) * 3.5);
          }
          ctx.lineTo(x + w + 8, depth);
          ctx.lineTo(x - 4, depth);
          ctx.closePath();
          ctx.fill();
          // Sticky glossy tar bubbles + dinosaur rib bone detail
          for (let b = 0; b < 3; b += 1) {
            const bx = x + 28 + b * 36;
            const pop = Math.abs(Math.sin(time * 2.4 + b * 1.5));
            ctx.fillStyle = '#52525b';
            ctx.beginPath();
            ctx.arc(bx, 24 - pop * 6, 7 + pop * 6, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.beginPath();
            ctx.arc(bx - 3, 21 - pop * 6, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (kind === 'canyon-gorge') {
          const canyonGrad = ctx.createLinearGradient(0, 0, 0, 220);
          canyonGrad.addColorStop(0, '#78350f');
          canyonGrad.addColorStop(0.5, '#9a3412');
          canyonGrad.addColorStop(1, '#431407');
          ctx.fillStyle = canyonGrad;
          ctx.fillRect(x - 4, 0, w + 8, depth);
          // Pointed rocky canyon stalagmites inside pit
          for (let s = 0; s < 4; s += 1) {
            const sx = x + 18 + s * ((w - 24) / 3.5);
            const sh = 52 + (s % 2) * 24;
            ctx.fillStyle = s % 2 === 0 ? '#a8a29e' : '#78716c';
            ctx.strokeStyle = '#1c1917';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(sx - 16, 130);
            ctx.lineTo(sx, 118 - sh);
            ctx.lineTo(sx + 16, 130);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(254, 243, 199, 0.25)';
          ctx.fillRect(x - 4, 88, w + 8, 22);
        } else if (kind === 'coral-spikes') {
          // Shallow bright reef water + colorful spiky coral spires protruding upward!
          const reefGrad = ctx.createLinearGradient(0, 26, 0, 220);
          reefGrad.addColorStop(0, '#0ea5e9');
          reefGrad.addColorStop(1, '#082f49');
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x - 4, 18, w + 8, depth);
          ctx.fillStyle = reefGrad;
          ctx.fillRect(x - 4, 42, w + 8, depth);

          const coralColors = ['#fb7185', '#f472b6', '#c084fc', '#fb923c'];
          for (let c = 0; c < 4; c += 1) {
            const spX = x + 18 + c * ((w - 30) / 3);
            const spH = 44 + (c % 2) * 16;
            const sway = Math.sin(time * 3 + c) * 2;
            ctx.fillStyle = coralColors[c % coralColors.length];
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(spX - 15, 58);
            ctx.lineTo(spX - 7 + sway, 14);
            ctx.lineTo(spX + 2, 34);
            ctx.lineTo(spX + 8 + sway, 10 - (c % 2) * 6);
            ctx.lineTo(spX + 16, 58);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        } else if (kind === 'shark-waters') {
          const seaGrad = ctx.createLinearGradient(0, 14, 0, 220);
          seaGrad.addColorStop(0, '#0284c7');
          seaGrad.addColorStop(1, '#0c4a6e');
          ctx.fillStyle = seaGrad;
          ctx.fillRect(x - 4, 14, w + 8, depth);
          // Cruising dorsal shark fin slicing across the waves
          const finX = cx + Math.sin(time * 2.4) * (w * 0.24);
          const finDir = Math.cos(time * 2.4) >= 0 ? 1 : -1;
          ctx.fillStyle = '#475569';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(finX - 18 * finDir, 24);
          ctx.quadraticCurveTo(finX - 4 * finDir, -10, finX + 14 * finDir, 24);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // White surf crest
          ctx.fillStyle = '#e0f2fe';
          for (let wx = x; wx <= x + w; wx += 26) {
            ctx.beginPath();
            ctx.arc(wx, 18 + Math.sin(time * 5 + wx * 0.08) * 3, 14, Math.PI, 0);
            ctx.fill();
          }
        } else if (kind === 'whirlpool-swirl') {
          ctx.fillStyle = '#0369a1';
          ctx.fillRect(x - 4, 14, w + 8, depth);
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 4;
          for (let r = 0; r < 3; r += 1) {
            const rad = 18 + r * 16;
            const rot = time * (4.5 - r * 0.9) + r;
            ctx.beginPath();
            ctx.ellipse(cx, 38 + r * 14, rad, rad * 0.38, 0, rot, rot + Math.PI * 1.35);
            ctx.stroke();
          }
        } else if (kind === 'sunken-wreck') {
          ctx.fillStyle = '#0e7490';
          ctx.fillRect(x - 4, 16, w + 8, depth);
          // Broken timber deck beams & barnacle hull shards jutting up
          ctx.fillStyle = '#92400e';
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 3;
          [-0.25, 0.05, 0.28].forEach((offset, idx) => {
            ctx.save();
            ctx.translate(cx + offset * w, 46);
            ctx.rotate((idx - 1) * 0.28);
            roundRect(ctx, -10, -40, 20, 56, 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          });
        } else if (kind === 'roadwork-trench') {
          ctx.fillStyle = '#3f3f46';
          ctx.fillRect(x - 4, 6, w + 8, depth);
          // Caution yellow/black hazard rim + orange cones down in trench
          for (let sx = x - 8; sx < x + w + 8; sx += 24) {
            ctx.fillStyle = (Math.floor(sx / 24) % 2) === 0 ? '#facc15' : '#18181b';
            ctx.fillRect(sx, 8, 24, 12);
          }
          ctx.fillStyle = '#78716c';
          ctx.fillRect(x, 68, w, 40);
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(cx - 16, 68);
          ctx.lineTo(cx, 30);
          ctx.lineTo(cx + 16, 68);
          ctx.closePath();
          ctx.fill();
        } else if (kind === 'subway-chasm') {
          ctx.fillStyle = '#09090b';
          ctx.fillRect(x - 4, 0, w + 8, depth);
          // Brick vault arch + gleaming steel subway rails
          ctx.fillStyle = '#334155';
          ctx.fillRect(x, 62, w, 12);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(x, 58, w, 5);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(x, 76, w, 4);
        } else if (kind === 'wet-cement') {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(x - 4, 14, w + 8, depth);
          ctx.fillStyle = '#cbd5e1';
          for (let i = 0; i < 3; i += 1) {
            const rx = x + 28 + i * 38;
            ctx.beginPath();
            ctx.ellipse(rx, 24 + Math.sin(time * 3 + i) * 3, 18, 6, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (kind === 'rocky-cove' || kind === 'starfish-tidepool') {
          const poolGrad = ctx.createLinearGradient(0, 14, 0, 200);
          poolGrad.addColorStop(0, kind === 'starfish-tidepool' ? '#22d3ee' : '#0284c7');
          poolGrad.addColorStop(1, '#075985');
          ctx.fillStyle = poolGrad;
          ctx.fillRect(x - 4, 14, w + 8, depth);
          if (kind === 'rocky-cove') {
            ctx.fillStyle = '#78716c';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 3;
            [-28, 0, 28].forEach((rx, ri) => {
              ctx.beginPath();
              ctx.moveTo(cx + rx - 18, 66);
              ctx.lineTo(cx + rx, 16 - (ri % 2) * 10);
              ctx.lineTo(cx + rx + 18, 66);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            });
          } else {
            // Sandy rim + bright coral starfishes bobbing on tide rocks
            ctx.fillStyle = '#fde047';
            ctx.fillRect(x, 48, w, 24);
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            ctx.arc(cx - 20, 44, 10, 0, Math.PI * 2);
            ctx.arc(cx + 22, 46, 9, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (kind === 'kelp-trench') {
          ctx.fillStyle = '#0369a1';
          ctx.fillRect(x - 4, 14, w + 8, depth);
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          for (let k = 0; k < 4; k += 1) {
            const kx = x + 22 + k * 28;
            const sway = Math.sin(time * 3.5 + k) * 9;
            ctx.beginPath();
            ctx.moveTo(kx, 88);
            ctx.quadraticCurveTo(kx + sway, 46, kx - sway * 0.5, 10);
            ctx.stroke();
          }
        } else {
          // bay-water / jungle-lagoon / storm-drain sparkling swells
          const waterGrad = ctx.createLinearGradient(0, 12, 0, 200);
          waterGrad.addColorStop(0, kind === 'jungle-lagoon' ? '#2dd4bf' : kind === 'storm-drain' ? '#334155' : '#38bdf8');
          waterGrad.addColorStop(1, kind === 'jungle-lagoon' ? '#0f766e' : kind === 'storm-drain' ? '#0f172a' : '#0284c7');
          ctx.fillStyle = waterGrad;
          ctx.fillRect(x - 4, 14, w + 8, depth);
          ctx.fillStyle = kind === 'jungle-lagoon' ? '#99f6e4' : '#e0f2fe';
          for (let wx = x; wx <= x + w; wx += 26) {
            ctx.beginPath();
            ctx.arc(wx, 18 + Math.sin(time * 4 + wx * 0.08) * 3, 14, Math.PI, 0);
            ctx.fill();
          }
          if (kind === 'jungle-lagoon') {
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ctx.ellipse(cx - 22, 22, 16, 6, 0, 0, Math.PI * 2);
            ctx.ellipse(cx + 24, 24, 14, 5, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      });
    }

    // Renders custom walkable contoured theme landmarks matching Rules.getPlatformSurfaceY(plat, x)!
    function drawWalkableLandmark(plat, time) {
      const startX = plat.x;
      const endX = plat.x + plat.width;
      const midX = startX + plat.width * 0.5;
      const midY = -Rules.getPlatformSurfaceY(plat, midX);
      const step = 18;

      if (plat.contour === 'bronto') {
        // Giant Friendly Smiling Brontosaurus spanning tail -> spotted back -> neck -> leafy head!
        ctx.save();
        // Huge sturdy Bronto Pillar Legs grounded underneath the deck
        ctx.fillStyle = '#0d9488';
        ctx.strokeStyle = '#134e4a';
        ctx.lineWidth = 4;
        [0.34, 0.64].forEach((lf) => {
          const lx = startX + plat.width * lf;
          const legTop = -Rules.getPlatformSurfaceY(plat, lx) + 34;
          roundRect(ctx, lx - 32, legTop, 64, 150, 18);
          ctx.fill();
          ctx.stroke();
          // Cream toenails
          ctx.fillStyle = '#fef08a';
          [-16, 0, 16].forEach((nx) => {
            ctx.beginPath();
            ctx.arc(lx + nx, 2, 7, Math.PI, 0);
            ctx.fill();
          });
          ctx.fillStyle = '#0d9488';
        });

        // Rising Long Friendly Neck & Smiling Head (drawn behind main body for seamless chest join)
        const headBob = Math.sin(time * 2.4) * 5;
        const headX = endX + 58;
        const headY = -74 + headBob;

        ctx.fillStyle = '#14b8a6';
        ctx.strokeStyle = '#134e4a';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(endX - 68, -6);
        ctx.quadraticCurveTo(endX - 10, -64, headX - 12, headY + 10);
        ctx.lineTo(headX + 18, headY + 30);
        ctx.quadraticCurveTo(endX + 10, -2, endX - 12, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Friendly Rounded Bronto Head
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.ellipse(headX + 16, headY, 34, 24, 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glossy Cartoon Eye + Cheek + Green Fern Sprig
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(headX + 20, headY - 6, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(headX + 23, headY - 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.ellipse(headX + 52, headY + 6, 14, 6, -0.35, 0, Math.PI * 2);
        ctx.fill();

        // Curved Brontosaurus Body & Walkable Spine
        const brontoGrad = ctx.createLinearGradient(0, -plat.peakY, 0, 40);
        brontoGrad.addColorStop(0, '#2dd4bf');
        brontoGrad.addColorStop(0.55, '#14b8a6');
        brontoGrad.addColorStop(1, '#0f766e');
        ctx.fillStyle = brontoGrad;
        ctx.strokeStyle = '#134e4a';
        ctx.lineWidth = 4.5;

        ctx.beginPath();
        ctx.moveTo(startX, 14);
        for (let sx = startX; sx <= endX; sx += step) {
          ctx.lineTo(sx, -Rules.getPlatformSurfaceY(plat, sx));
        }
        ctx.lineTo(endX, 14);
        ctx.quadraticCurveTo(midX, 32, startX, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Warm Buttercream Belly Curve
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(midX, -22, plat.width * 0.22, 26, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cute Turquoise Dorsal Spots along the Walkable Arch
        ctx.fillStyle = '#0f766e';
        [0.35, 0.46, 0.56, 0.66].forEach((sf, idx) => {
          const sx = startX + plat.width * sf;
          const sy = -Rules.getPlatformSurfaceY(plat, sx) + 28;
          ctx.beginPath();
          ctx.arc(sx, sy, 14 + (idx % 2) * 5, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        return;
      }

      if (plat.landmarkKind === 'whale-back') {
        // Friendly Ocean Whale rising smoothly above Pirate Deck with Tail Fluke & Animated Mist Spout!
        ctx.save();
        // Playful Curved Whale Tail Fluke at left edge
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(startX + 18, 4);
        ctx.quadraticCurveTo(startX - 24, -46, startX - 54, -36);
        ctx.quadraticCurveTo(startX - 28, -12, startX - 44, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const whaleGrad = ctx.createLinearGradient(0, -plat.peakY, 0, 20);
        whaleGrad.addColorStop(0, '#38bdf8');
        whaleGrad.addColorStop(0.55, '#0284c7');
        whaleGrad.addColorStop(1, '#0369a1');
        ctx.fillStyle = whaleGrad;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4.5;

        ctx.beginPath();
        ctx.moveTo(startX, 14);
        for (let sx = startX; sx <= endX; sx += step) {
          ctx.lineTo(sx, -Rules.getPlatformSurfaceY(plat, sx));
        }
        ctx.quadraticCurveTo(endX + 26, -8, endX + 8, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pleated Cream Whale Belly
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.ellipse(midX + 30, -14, plat.width * 0.25, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cute Glossy Eye & Happy Smile near right brow
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(endX - 72, -26, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(endX - 69, -26, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Playful Mist Spout at Peak!
        const spY = -plat.peakY;
        const spoutH = 68 + Math.sin(time * 5) * 10;
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.8)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(midX, spY);
        ctx.quadraticCurveTo(midX - 4, spY - spoutH * 0.5, midX, spY - spoutH);
        ctx.stroke();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
        ctx.beginPath();
        ctx.arc(midX - 20, spY - spoutH, 15, 0, Math.PI * 2);
        ctx.arc(midX + 20, spY - spoutH, 15, 0, Math.PI * 2);
        ctx.arc(midX, spY - spoutH - 9, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // Built-up Architectural Landmark Bridge / Lookout Pier / City Suspension Bridge / Forecastle!
      ctx.save();
      const fillTop =
        plat.style === 'steel'
          ? '#64748b'
          : plat.style === 'log'
          ? '#92400e'
          : '#b45309';
      const trimTop =
        plat.style === 'steel'
          ? '#38bdf8'
          : plat.style === 'log'
          ? '#22c55e'
          : '#fbbf24';

      // Support Pillars under high center section
      ctx.fillStyle = plat.style === 'steel' ? '#475569' : '#78350f';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3.5;
      [0.32, 0.68].forEach((pf) => {
        const px = startX + plat.width * pf;
        const py = -Rules.getPlatformSurfaceY(plat, px);
        ctx.fillRect(px - 12, py + 10, 24, -py + 10);
        ctx.strokeRect(px - 12, py + 10, 24, -py + 10);
      });

      // Suspension Bridge Pylons grounded cleanly to deck & Steel Cables OR Lookout Cupola Railings OR Ship Wheel
      if (plat.landmarkKind === 'suspension-bridge') {
        const leftAnchorX = startX + plat.width * 0.26;
        const rightAnchorX = startX + plat.width * 0.74;
        const towerTopY = midY - 122;

        // Vertical golden suspender cables from main cable down to curved roadway
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2.5;
        for (let cf = 0.32; cf <= 0.68; cf += 0.09) {
          const cx = startX + plat.width * cf;
          const u = (cx - leftAnchorX) / (rightAnchorX - leftAnchorX);
          const cableY = towerTopY + 6 + 4 * u * (1 - u) * 92;
          const deckY = -Rules.getPlatformSurfaceY(plat, cx);
          ctx.beginPath();
          ctx.moveTo(cx, cableY);
          ctx.lineTo(cx, deckY);
          ctx.stroke();
        }

        [leftAnchorX, rightAnchorX].forEach((px) => {
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 3;
          ctx.fillRect(px - 11, towerTopY, 22, -towerTopY + 12);
          ctx.strokeRect(px - 11, towerTopY, 22, -towerTopY + 12);
        });
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(leftAnchorX, towerTopY + 6);
        ctx.quadraticCurveTo(midX, towerTopY + 98, rightAnchorX, towerTopY + 6);
        ctx.stroke();
      } else if (plat.landmarkKind === 'lookout-pier') {
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.fillRect(startX + plat.width * 0.3, -plat.peakY - 26, plat.width * 0.4, 8);
        ctx.strokeRect(startX + plat.width * 0.3, -plat.peakY - 26, plat.width * 0.4, 8);
      } else if (plat.landmarkKind === 'quarterdeck') {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(midX, -plat.peakY - 24, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(midX + 30, -plat.peakY - 58, 34, 20);
      }

      // Main Curved Walkable Bridge Deck Surface
      ctx.fillStyle = fillTop;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(startX, 10);
      for (let sx = startX; sx <= endX; sx += step) {
        ctx.lineTo(sx, -Rules.getPlatformSurfaceY(plat, sx));
      }
      ctx.lineTo(endX, 10);
      for (let sx = endX; sx >= startX; sx -= step) {
        ctx.lineTo(sx, -Rules.getPlatformSurfaceY(plat, sx) + 22);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Highlighted Top Walking Trim
      ctx.strokeStyle = trimTop;
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let sx = startX + 8; sx <= endX - 8; sx += step) {
        const sy = -Rules.getPlatformSurfaceY(plat, sx) + 4;
        if (sx === startX + 8) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawPlatforms(level, visLeft, visRight, time) {
      const bottomDepth = Math.max(480, (viewH - getGroundScreenY()) / worldZoom + 140);

      // Draw Base Flat Ground Platforms First
      level.platforms.forEach((plat) => {
        if (plat.contour) return;
        if (plat.x + plat.width < visLeft || plat.x > visRight) return;
        const x = plat.x;
        const y = -plat.topY;
        const h = plat.topY > 10 ? 28 : bottomDepth;

        ctx.save();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 4;

        if (plat.style === 'boardwalk' || plat.style === 'deck' || plat.style === 'shipdeck' || plat.style === 'plank') {
          ctx.fillStyle = plat.style === 'shipdeck' ? '#92400e' : '#b45309';
          roundRect(ctx, x, y, plat.width, h, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(x + 4, y, plat.width - 8, 13);

          // Pirate ship brass portholes OR boardwalk pilings
          if (plat.style === 'shipdeck' && h > 100) {
            for (let px = x + 90; px < x + plat.width - 80; px += 220) {
              ctx.fillStyle = '#facc15';
              ctx.beginPath();
              ctx.arc(px, y + 62, 16, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#0284c7';
              ctx.beginPath();
              ctx.arc(px, y + 62, 10, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (plat.style === 'road' || plat.style === 'steel') {
          ctx.fillStyle = plat.style === 'steel' ? '#475569' : '#334155';
          roundRect(ctx, x, y, plat.width, h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(x + 2, y, plat.width - 4, 15);
          if (plat.style === 'road') {
            ctx.fillStyle = '#fde047';
            for (let dx = x + 44; dx < x + plat.width - 54; dx += 96) {
              ctx.fillRect(dx, y + 26, 40, 8);
            }
          }
        } else {
          ctx.fillStyle = level.groundBody;
          roundRect(ctx, x, y, plat.width, h, 10);
          ctx.fill();
          ctx.stroke();

          // Warm subterranean pebble accents for richer PAW Patrol terrain depth
          ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
          for (let px = x + 65; px < x + plat.width - 65; px += 190) {
            ctx.beginPath();
            ctx.ellipse(px, y + 66, 22, 10, 0.1, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = level.groundTop;
          roundRect(ctx, x, y, plat.width, 22, 8);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });

      // Draw Signature Walkable Contoured Landmarks (Brontosaurus, Lookout Pier, Suspension Bridge, Whale)
      level.platforms.forEach((plat) => {
        if (!plat.contour) return;
        if (plat.x + plat.width < visLeft - 140 || plat.x > visRight + 140) return;
        drawWalkableLandmark(plat, time);
      });
    }

    function drawObstaclesAndShadows(level, time, visLeft, visRight) {
      level.obstacles.forEach((obs) => {
        if (obs.x < visLeft || obs.x > visRight) return;
        const ox = obs.x;
        const oy = -obs.y;

        ctx.save();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3.8;

        if (obs.isWater) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.ellipse(ox, oy - 4, obs.width * 0.5, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.ellipse(ox - 10, oy - 5, 16, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'cone') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(ox - 20, oy);
          ctx.lineTo(ox - 6, oy - obs.height);
          ctx.lineTo(ox + 6, oy - obs.height);
          ctx.lineTo(ox + 20, oy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ox - 11, oy - 29, 22, 9);
        } else if (obs.kind === 'hydrant') {
          ctx.fillStyle = '#ef4444';
          roundRect(ctx, ox - 15, oy - obs.height + 10, 30, obs.height - 10, 6);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ox, oy - obs.height + 10, 15, Math.PI, 0);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'taxi') {
          ctx.fillStyle = '#facc15';
          roundRect(ctx, ox - 38, oy - 36, 76, 26, 8);
          ctx.fill();
          ctx.stroke();
          roundRect(ctx, ox - 21, oy - 52, 42, 18, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(ox - 20, oy - 8, 9, 0, Math.PI * 2);
          ctx.arc(ox + 20, oy - 8, 9, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'steam' || obs.kind === 'geyser') {
          const puff = 6 + Math.sin(time * 9) * 4;
          const isGeyser = obs.kind === 'geyser';
          ctx.fillStyle = isGeyser ? '#38bdf8' : '#e2e8f0';
          roundRect(ctx, ox - 13, oy - obs.height, 26, obs.height - 10, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isGeyser ? '#78716c' : '#475569';
          roundRect(ctx, ox - 22, oy - 14, 44, 14, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isGeyser ? '#bae6fd' : '#ffffff';
          ctx.beginPath();
          ctx.arc(ox - 7, oy - obs.height - 2, puff + 5, 0, Math.PI * 2);
          ctx.arc(ox + 7, oy - obs.height - 4, puff + 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'lava-vent') {
          const pulse = 3 + Math.sin(time * 8) * 3;
          ctx.fillStyle = '#57534e';
          ctx.beginPath();
          ctx.moveTo(ox - 32, oy);
          ctx.lineTo(ox - 18, oy - 24);
          ctx.lineTo(ox + 18, oy - 24);
          ctx.lineTo(ox + 32, oy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.ellipse(ox, oy - 25, 18, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(ox - 6, oy - 34 - pulse, 8, 0, Math.PI * 2);
          ctx.arc(ox + 6, oy - 37 + pulse * 0.5, 9, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'tar-gloop') {
          ctx.fillStyle = '#27272a';
          ctx.beginPath();
          ctx.ellipse(ox, oy - 4, obs.width * 0.5, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const bPop = Math.abs(Math.sin(time * 4 + ox)) * 6;
          ctx.fillStyle = '#52525b';
          ctx.beginPath();
          ctx.arc(ox - 12, oy - 12 - bPop * 0.5, 8 + bPop * 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'coral-cluster') {
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.moveTo(ox - 24, oy);
          ctx.lineTo(ox - 14, oy - 42);
          ctx.lineTo(ox - 2, oy - 20);
          ctx.lineTo(ox + 8, oy - 46);
          ctx.lineTo(ox + 24, oy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'manhole') {
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.ellipse(ox, oy - 4, 34, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#64748b';
          ctx.beginPath();
          ctx.ellipse(ox + 26, oy - 16, 16, 6, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'starfish-rock') {
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.arc(ox, oy - 16, 26, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.arc(ox, oy - 30, 9, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'boulder') {
          ctx.fillStyle = '#78716c';
          ctx.beginPath();
          ctx.arc(ox, oy - 27, 29, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'cannon') {
          ctx.fillStyle = '#334155';
          roundRect(ctx, ox - 28, oy - 42, 52, 24, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#92400e';
          ctx.beginPath();
          ctx.arc(ox + 4, oy - 14, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = obs.kind === 'barrier' ? '#f97316' : obs.kind === 'anchor' ? '#64748b' : '#d97706';
          roundRect(ctx, ox - obs.width * 0.5, oy - obs.height, obs.width, obs.height, 8);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.moveTo(ox - obs.width * 0.35, oy - obs.height + 8);
          ctx.lineTo(ox + obs.width * 0.35, oy - 8);
          ctx.stroke();
        }

        // Only draw 2D fallback attached critter when Three.js EnemyModels isn't active
        if (obs.attachedTop && (!renderer || !EnemyModels)) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(ox, oy - obs.height - 14, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });

      // Soft Contact Shadows for Ground & Flying Enemies
      sim.enemies.forEach((en) => {
        if (en.x < visLeft || en.x > visRight) return;
        const surfY = en.flying ? findShadowSurfaceY(level, en.x, en.y) : en.y;
        if (surfY === null) return;
        const hRatio = en.flying ? Math.max(0.35, 1 - Math.max(0, en.y - surfY) / 240) : 1;
        ctx.fillStyle = `rgba(15, 23, 42, ${0.24 * hRatio})`;
        ctx.beginPath();
        ctx.ellipse(en.x, -surfY + 3, en.width * 0.55 * hRatio, 8 * hRatio, 0, 0, Math.PI * 2);
        ctx.fill();

        if (!renderer || !EnemyModels) {
          ctx.fillStyle = '#7c3aed';
          roundRect(ctx, en.x - en.width * 0.45, -en.y - en.height, en.width * 0.9, en.height, 10);
          ctx.fill();
        }
      });
    }

    function drawTreatsAndFinish(level, time, visLeft, visRight) {
      level.treats.forEach((tr) => {
        if (sim.collectedTreatIds[tr.id]) return;
        if (tr.x < visLeft || tr.x > visRight) return;
        const bob = Math.sin(time * 5 + tr.x * 0.02) * 5;

        ctx.save();
        ctx.translate(tr.x, -tr.y + bob);
        ctx.rotate(Math.sin(time * 3 + tr.x) * 0.14);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 3.2;
        roundRect(ctx, -16, -7, 32, 14, 5);
        ctx.fill();
        ctx.stroke();
        [
          [-16, -7],
          [-16, 7],
          [16, -7],
          [16, 7],
        ].forEach(([kx, ky]) => {
          ctx.beginPath();
          ctx.arc(kx, ky, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        ctx.restore();
      });

      if (level.finishX >= visLeft - 240 && level.finishX <= visRight + 240) {
        const fx = level.finishX;
        ctx.save();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 5;
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, fx - 74, -220, 24, 220, 8);
        roundRect(ctx, fx + 50, -220, 24, 220, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        roundRect(ctx, fx - 110, -278, 220, 72, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '800 28px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('FINISH! 🏆', fx, -242);
        ctx.restore();
      }
    }

    function findShadowSurfaceY(level, x, pupY) {
      let bestTop = null;
      for (let i = 0; i < level.platforms.length; i += 1) {
        const p = level.platforms[i];
        if (x >= p.x && x <= p.x + p.width) {
          const sy = Rules.getPlatformSurfaceY(p, x);
          if (sy <= pupY + 12 && (bestTop === null || sy > bestTop)) {
            bestTop = sy;
          }
        }
      }
      return bestTop;
    }

    function drawPupShadowAndParticles(level, dt) {
      const pup = Rules.getPupById(sim.pupId);
      const surfaceY = findShadowSurfaceY(level, sim.x, sim.y);
      if (surfaceY !== null) {
        const heightRatio = Math.max(0.32, 1 - Math.max(0, sim.y - surfaceY) / 260);
        ctx.fillStyle = `rgba(15, 23, 42, ${0.26 * heightRatio})`;
        ctx.beginPath();
        ctx.ellipse(sim.x, -surfaceY + 4, 34 * pup.scale * heightRatio, 10 * heightRatio, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!renderer || !heroVisual) {
        ctx.save();
        ctx.translate(sim.x, -sim.y);
        ctx.scale(pup.scale * sim.squashX, pup.scale * sim.squashY);
        ctx.fillStyle = pup.colorPrimary;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 4;
        roundRect(ctx, -22, -52, 44, 46, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pup.furColor;
        ctx.beginPath();
        ctx.arc(8, -56, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < MAX_PARTICLES; i += 1) {
        const pt = particles[i];
        if (!pt.active) continue;
        pt.life -= dt;
        if (pt.life <= 0) {
          pt.active = false;
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy -= 360 * dt;
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, -pt.y, pt.size * alpha, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawScreenSpaceOverlays() {
      if (!sim || sim.respawnFlashTimer <= 0) return;
      const pos = worldToScreen(sim.x, sim.y);
      ctx.save();
      roundRect(ctx, pos.x - 58, pos.y - 76, 116, 28, 12);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Safe Landing! ✨', pos.x, pos.y - 62);
      ctx.restore();
    }

    function renderWebGLScene(now, dt, level, visLeft, visRight) {
      if (!renderer || !heroScene || !heroCamera || !heroAnchor || !heroVisual || !sim) return;
      if (softwareGl && now - lastWebglDraw < 32) return;
      lastWebglDraw = now;

      // Sync high-detail 3D animated enemies + obstacle-attached critters
      if (enemyLayer && EnemyModels) {
        for (const entry of enemyVisualPool.values()) {
          entry.anchor.visible = false;
        }

        const enemyUnitPx = Math.max(15, Math.min(70, worldZoom * 54));
        for (let i = 0; i < sim.enemies.length; i += 1) {
          const en = sim.enemies[i];
          if (en.x < visLeft || en.x > visRight) continue;
          const entry = getOrCreateEnemyActor(en.id, en.kind);
          if (!entry) continue;
          const bob = en.flying ? Math.sin(sim.time * 5 + en.baseX * 0.01) * 8 : 0;
          const pos = worldToScreen(en.x, en.y + bob);
          const scaleMult = Math.max(0.85, (en.width || 44) / 44);
          entry.anchor.visible = true;
          entry.anchor.position.set(pos.x, viewH - pos.y, 0);
          entry.anchor.scale.setScalar(enemyUnitPx * scaleMult);
          entry.visual.animate(sim.time, sim.time * (en.speed * 0.14), en.dir, Boolean(en.flying));
        }

        const critterUnitPx = Math.max(12, Math.min(50, worldZoom * 38));
        for (let i = 0; i < level.obstacles.length; i += 1) {
          const obs = level.obstacles[i];
          if (!obs.attachedTop || obs.x < visLeft || obs.x > visRight) continue;
          const entry = getOrCreateEnemyActor(`${obs.id}-att`, obs.attachedTop);
          if (!entry) continue;
          const pos = worldToScreen(obs.x, obs.y + obs.height + 2);
          entry.anchor.visible = true;
          entry.anchor.position.set(pos.x, viewH - pos.y, 0);
          entry.anchor.scale.setScalar(critterUnitPx);
          entry.visual.animate(sim.time, sim.time * 7, -1, true);
        }
      }

      // Hero 3D GLB Pup
      const pup = Rules.getPupById(sim.pupId);
      const heroPos = worldToScreen(sim.x, sim.y);
      const unitPx = Math.max(20, Math.min(92, worldZoom * 72));
      const invulnPulse = sim.invulnTimer > 0 ? 1 + Math.sin(sim.time * 24) * 0.06 : 1;

      heroAnchor.position.set(heroPos.x, viewH - heroPos.y, 0);
      heroAnchor.scale.set(
        unitPx * sim.squashX * invulnPulse,
        unitPx * sim.squashY * invulnPulse,
        unitPx * invulnPulse
      );
      heroAnchor.visible = true;

      const walkPhase = sim.time * (pup.walkSpeed * 0.046);
      heroVisual.animate(sim.time, walkPhase, sim.onGround, sim.vy, false, dt);

      renderer.render(heroScene, heroCamera);
    }

    function loop(now) {
      if (!running || !sim) {
        rafId = 0;
        return;
      }

      const dt = paused ? 0 : Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const level = Rules.getLevelById(sim.levelId);
      const anchorFrac = Rules.CAMERA_ANCHOR_X_FRAC;
      const maxCamX = Math.max(0, level.finishX + 340 - viewW / worldZoom);
      let snappedCamera = false;

      if (!paused) {
        const res = Rules.stepSimulation(sim, dt, {
          jumpPressed: jumpQueued,
          jumpHeld,
        });
        jumpQueued = false;

        if (sim.onGround && sim.vx > 60 && !sim.finished) {
          walkDustTimer -= dt;
          if (walkDustTimer <= 0) {
            walkDustTimer = 0.2;
            spawnBurst(sim.x - 18, sim.y + 4, 'rgba(255,255,255,0.75)', 2, 0.7);
          }
        }

        res.events.forEach((ev) => {
          if (ev.type === 'jump') {
            Audio && Audio.playJump(sim.pupId);
            spawnBurst(ev.x, ev.y + 8, '#ffffff', 8, 1.15);
          } else if (ev.type === 'land') {
            spawnBurst(ev.x, ev.y + 4, '#e2e8f0', 6, 0.9);
          } else if (ev.type === 'treat') {
            Audio && Audio.playTreat();
            spawnBurst(ev.x, ev.y, '#fde047', 10, 1.1);
          } else if (ev.type === 'bounce') {
            Audio && Audio.playBounce();
            spawnBurst(ev.x, ev.y, '#38bdf8', 9, 1.1);
          } else if (ev.type === 'bump') {
            const isTough = sim.pupId === 'rubble';
            Audio && Audio.playBump(isTough);
            spawnBurst(ev.x, ev.y + 24, isTough ? '#fde047' : '#fb7185', 8, 1.1);
            if (isTough && onToast) onToast('Rubble shrugs it off! 💪');
          } else if (ev.type === 'respawn') {
            Audio && Audio.playRespawn();
            cameraX = Math.max(0, Math.min(maxCamX, ev.x - (viewW * anchorFrac) / worldZoom));
            snappedCamera = true;
            spawnBurst(ev.x, ev.y + 18, '#67e8f9', 14, 1.25);
            if (onToast) onToast('Back on safe ground! Keep going! 🌟');
          } else if (ev.type === 'finish') {
            Audio && Audio.playFinish();
            spawnBurst(ev.x, ev.y + 90, '#fde047', 18, 1.4);
            spawnBurst(ev.x, ev.y + 120, '#ef4444', 18, 1.4);
            if (onFinish) onFinish(sim);
          }
        });

        hudAccumulator += dt;
        if (hudAccumulator >= 0.1) {
          hudAccumulator = 0;
          if (onHudUpdate) onHudUpdate(sim, false);
        }
      }

      if (!snappedCamera) {
        const targetCamX = Math.max(0, Math.min(maxCamX, sim.x - (viewW * anchorFrac) / worldZoom));
        cameraX += (targetCamX - cameraX) * Math.min(1, (dt || 0.016) * 8);
      }

      const groundScreenY = getGroundScreenY();
      const visLeft = cameraX - 240;
      const visRight = cameraX + viewW / worldZoom + 240;

      drawBackground(level, sim.time);

      ctx.save();
      ctx.translate(-cameraX * worldZoom, groundScreenY);
      ctx.scale(worldZoom, worldZoom);
      drawPitTraps(level, sim.time, visLeft, visRight);
      drawPlatforms(level, visLeft, visRight, sim.time);
      drawObstaclesAndShadows(level, sim.time, visLeft, visRight);
      drawTreatsAndFinish(level, sim.time, visLeft, visRight);
      drawPupShadowAndParticles(level, dt);
      ctx.restore();

      drawScreenSpaceOverlays();
      renderWebGLScene(now, dt, level, visLeft, visRight);

      rafId = requestAnimationFrame(loop);
    }

    return {
      resize,
      startLevel,
      setPaused,
      stop,
      triggerJump,
      getSim: () => sim,
      getZoom: () => worldZoom,
      refreshHeroModel() {
        if (sim) mountHeroModel(sim.pupId);
      },
    };
  }

  root.PawAdventureEngine = {
    createPickerPreviewRenderer,
    createGameEngine,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

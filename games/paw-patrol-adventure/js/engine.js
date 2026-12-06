// Synchronized 2D Auto-Scrolling World Renderer + Three.js 3D Hero Pup & Picker Preview
(function (root) {
  const THREE = root.THREE;
  const Rules = root.PawAdventureRules;
  const Audio = root.PawAdventureAudio;
  const PupModels = root.PawPupModels;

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

    const hemi = new THREE.HemisphereLight('#ffffff', '#bae6fd', 1.25);
    const dir = new THREE.DirectionalLight('#fffbeb', 1.3);
    dir.position.set(2.5, 4, 3);
    scene.add(hemi, dir);

    // Pedestal ring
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

    if (THREE && PupModels && heroCanvas) {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas: heroCanvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        });
        softwareGl = isSoftwareWebGLRenderer(renderer);
        renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        heroScene = new THREE.Scene();
        heroCamera = new THREE.OrthographicCamera(0, 800, 600, 0, -500, 500);
        const hemi = new THREE.HemisphereLight('#ffffff', '#e0f2fe', 1.35);
        const dir = new THREE.DirectionalLight('#fffbeb', 1.25);
        dir.position.set(160, 280, 260);
        heroScene.add(hemi, dir);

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
    let jumpHeld = false;
    let jumpQueued = false;
    let cameraX = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let lastWebglDraw = 0;
    let hudAccumulator = 0;

    // Pooled particle array
    const MAX_PARTICLES = 70;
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

    function spawnBurst(worldX, worldY, color, count = 10) {
      let spawned = 0;
      for (let i = 0; i < MAX_PARTICLES && spawned < count; i += 1) {
        const pt = particles[i];
        if (pt.active) continue;
        const ang = (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.5;
        const spd = 70 + Math.random() * 140;
        pt.active = true;
        pt.x = worldX;
        pt.y = worldY;
        pt.vx = Math.cos(ang) * spd;
        pt.vy = Math.sin(ang) * spd + 90;
        pt.life = 0.55 + Math.random() * 0.25;
        pt.maxLife = pt.life;
        pt.size = 5 + Math.random() * 5;
        pt.color = color;
        spawned += 1;
      }
    }

    function clearParticles() {
      for (let i = 0; i < MAX_PARTICLES; i += 1) {
        particles[i].active = false;
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = Math.max(320, window.innerWidth || 960);
      viewH = Math.max(360, window.innerHeight || 600);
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
      // 3/4 side profile facing right (+X) so face, goggles/hat, legs & pup pack are super clear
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
      clearParticles();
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

    // World Y -> Canvas Screen Y (ground = 78% down screen)
    function worldToScreen(wx, wy) {
      const groundScreenY = Math.round(viewH * 0.78);
      return {
        x: wx - cameraX,
        y: groundScreenY - wy,
      };
    }

    function drawBackground(level, time) {
      const sky = ctx.createLinearGradient(0, 0, 0, viewH * 0.82);
      sky.addColorStop(0, level.skyTop);
      sky.addColorStop(1, level.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

      // Sun
      const sunX = viewW * 0.84;
      const sunY = viewH * 0.16;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 56 + Math.sin(time * 2) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
      ctx.fill();

      // Soft drifting clouds (positive modulo wrap avoids negative overlap)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      const cloudSpan = viewW + 300;
      for (let i = 0; i < 5; i += 1) {
        const raw = i * 320 - cameraX * 0.14 + time * 10;
        const cx = (((raw % cloudSpan) + cloudSpan) % cloudSpan) - 150;
        const cy = 62 + (i % 3) * 44;
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.arc(cx + 22, cy - 8, 28, 0, Math.PI * 2);
        ctx.arc(cx + 46, cy, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      const groundScreenY = Math.round(viewH * 0.78);

      // Theme-specific parallax backdrop silhouettes
      if (level.theme === 'bay') {
        ctx.fillStyle = '#86efac';
        const hillSpan = 360 * 6;
        for (let i = 0; i < 6; i += 1) {
          const raw = i * 360 - cameraX * 0.25;
          const hx = (((raw % hillSpan) + hillSpan) % hillSpan) - 360;
          ctx.beginPath();
          ctx.arc(hx + 160, groundScreenY + 20, 170, Math.PI, 0);
          ctx.fill();
        }
        // Lookout Tower near start parallax
        const towerX = 320 - cameraX * 0.3;
        if (towerX > -120 && towerX < viewW + 120) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(towerX - 18, groundScreenY - 175, 36, 175);
          ctx.fillStyle = '#ef4444';
          roundRect(ctx, towerX - 38, groundScreenY - 210, 76, 36, 10);
          ctx.fill();
          ctx.fillStyle = '#2563eb';
          ctx.beginPath();
          ctx.arc(towerX, groundScreenY - 215, 28, Math.PI, 0);
          ctx.fill();
        }
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(0, groundScreenY + 24, viewW, viewH - groundScreenY);
      } else if (level.theme === 'city') {
        const bColors = ['#93c5fd', '#818cf8', '#a5b4fc', '#64748b'];
        const citySpan = 150 * 12;
        for (let i = 0; i < 12; i += 1) {
          const raw = i * 150 - cameraX * 0.28;
          const bx = (((raw % citySpan) + citySpan) % citySpan) - 150;
          const bh = 110 + ((i * 53) % 130);
          ctx.fillStyle = bColors[i % bColors.length];
          ctx.fillRect(bx, groundScreenY - bh, 96, bh);
          ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
          for (let wy = groundScreenY - bh + 16; wy < groundScreenY - 24; wy += 24) {
            ctx.fillRect(bx + 14, wy, 18, 12);
            ctx.fillRect(bx + 54, wy, 18, 12);
          }
        }
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, groundScreenY + 24, viewW, viewH - groundScreenY);
      } else if (level.theme === 'dino') {
        const vx = 540 - cameraX * 0.18;
        ctx.fillStyle = '#57534e';
        ctx.beginPath();
        ctx.moveTo(vx - 150, groundScreenY);
        ctx.lineTo(vx - 32, groundScreenY - 195);
        ctx.lineTo(vx + 32, groundScreenY - 195);
        ctx.lineTo(vx + 150, groundScreenY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(vx, groundScreenY - 198, 22 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
        ctx.fill();

        const palmSpan = 240 * 8;
        for (let i = 0; i < 8; i += 1) {
          const raw = i * 240 - cameraX * 0.34;
          const px = (((raw % palmSpan) + palmSpan) % palmSpan) - 240;
          if (px < -100 || px > viewW + 100) continue;
          ctx.fillStyle = '#92400e';
          ctx.fillRect(px - 7, groundScreenY - 120, 14, 120);
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.ellipse(px - 26, groundScreenY - 122, 30, 10, -0.35, 0, Math.PI * 2);
          ctx.ellipse(px + 26, groundScreenY - 122, 30, 10, 0.35, 0, Math.PI * 2);
          ctx.ellipse(px, groundScreenY - 134, 24, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(0, groundScreenY + 24, viewW, viewH - groundScreenY);
      } else {
        // Pirate Ship ocean waves & masts
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(0, groundScreenY + 12, viewW, viewH - groundScreenY);
        ctx.fillStyle = '#38bdf8';
        for (let wx = -40; wx < viewW + 60; wx += 48) {
          const wy = groundScreenY + 18 + Math.sin(time * 3 + wx * 0.05) * 5;
          ctx.beginPath();
          ctx.arc(wx, wy, 26, Math.PI, 0);
          ctx.fill();
        }
        // Wooden masts & billowed sails
        for (let i = 0; i < 4; i += 1) {
          const mx = 360 + i * 1150 - cameraX * 0.65;
          if (mx < -180 || mx > viewW + 180) continue;
          ctx.fillStyle = '#78350f';
          ctx.fillRect(mx - 10, groundScreenY - 250, 20, 250);
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(mx - 88, groundScreenY - 210);
          ctx.quadraticCurveTo(mx + 20, groundScreenY - 140, mx - 82, groundScreenY - 70);
          ctx.lineTo(mx + 82, groundScreenY - 70);
          ctx.quadraticCurveTo(mx + 110, groundScreenY - 140, mx + 88, groundScreenY - 210);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    function drawPlatforms(level) {
      level.platforms.forEach((plat) => {
        const tl = worldToScreen(plat.x, plat.topY);
        if (tl.x + plat.width < -60 || tl.x > viewW + 60) return;
        const h = plat.topY > 10 ? 28 : Math.max(180, viewH - tl.y + 40);

        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        if (plat.style === 'boardwalk' || plat.style === 'deck' || plat.style === 'shipdeck' || plat.style === 'plank') {
          ctx.fillStyle = plat.style === 'shipdeck' ? '#92400e' : '#b45309';
          roundRect(ctx, tl.x, tl.y, plat.width, h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(tl.x + 4, tl.y, plat.width - 8, 12);
        } else if (plat.style === 'road' || plat.style === 'steel') {
          ctx.fillStyle = plat.style === 'steel' ? '#475569' : '#334155';
          roundRect(ctx, tl.x, tl.y, plat.width, h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(tl.x + 2, tl.y, plat.width - 4, 14);
          if (plat.style === 'road') {
            ctx.fillStyle = '#fde047';
            for (let dx = tl.x + 24; dx < tl.x + plat.width - 36; dx += 68) {
              ctx.fillRect(dx, tl.y + 22, 32, 6);
            }
          }
        } else {
          ctx.fillStyle = level.groundBody;
          roundRect(ctx, tl.x, tl.y, plat.width, h, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = level.groundTop;
          roundRect(ctx, tl.x, tl.y, plat.width, 20, 8);
          ctx.fill();
          ctx.stroke();
        }
      });
    }

    function drawAttachedCritter(kind, cx, cy, time) {
      ctx.save();
      ctx.translate(cx, cy + Math.sin(time * 6) * 2.5);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      if (kind === 'seagull' || kind === 'pigeon' || kind === 'parrot' || kind === 'pterodactyl') {
        const color =
          kind === 'parrot' ? '#ef4444' : kind === 'pterodactyl' ? '#fb923c' : kind === 'pigeon' ? '#94a3b8' : '#ffffff';
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-12, -2);
        ctx.lineTo(-22, 2);
        ctx.lineTo(-12, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Crab / robo-cat / baby dino perched on top!
        ctx.fillStyle = kind === 'robocat' ? '#7c3aed' : kind === 'baby-dino' ? '#22c55e' : '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-4, -3, 3, 0, Math.PI * 2);
        ctx.arc(4, -3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawObstaclesAndEnemies(level, time) {
      level.obstacles.forEach((obs) => {
        const pos = worldToScreen(obs.x, obs.y);
        if (pos.x < -120 || pos.x > viewW + 120) return;

        ctx.save();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.8;

        if (obs.isWater) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y - 4, obs.width * 0.5, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.ellipse(pos.x - 10, pos.y - 5, 14, 4, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'cone') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(pos.x - 18, pos.y);
          ctx.lineTo(pos.x - 5, pos.y - obs.height);
          ctx.lineTo(pos.x + 5, pos.y - obs.height);
          ctx.lineTo(pos.x + 18, pos.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(pos.x - 10, pos.y - 28, 20, 8);
        } else if (obs.kind === 'hydrant') {
          ctx.fillStyle = '#ef4444';
          roundRect(ctx, pos.x - 14, pos.y - obs.height + 10, 28, obs.height - 10, 6);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pos.x, pos.y - obs.height + 10, 14, Math.PI, 0);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'taxi') {
          ctx.fillStyle = '#facc15';
          roundRect(ctx, pos.x - 36, pos.y - 36, 72, 26, 8);
          ctx.fill();
          ctx.stroke();
          roundRect(ctx, pos.x - 20, pos.y - 52, 40, 18, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(pos.x - 20, pos.y - 8, 9, 0, Math.PI * 2);
          ctx.arc(pos.x + 20, pos.y - 8, 9, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.kind === 'steam' || obs.kind === 'geyser') {
          const puff = 6 + Math.sin(time * 9) * 4;
          const isGeyser = obs.kind === 'geyser';
          // Water jet / steam plume
          ctx.fillStyle = isGeyser ? '#38bdf8' : '#e2e8f0';
          roundRect(ctx, pos.x - 13, pos.y - obs.height, 26, obs.height - 10, 12);
          ctx.fill();
          ctx.stroke();
          // Rocky vent / manhole collar at base
          ctx.fillStyle = isGeyser ? '#78716c' : '#475569';
          roundRect(ctx, pos.x - 22, pos.y - 14, 44, 14, 6);
          ctx.fill();
          ctx.stroke();
          // Bubbly foam top
          ctx.fillStyle = isGeyser ? '#bae6fd' : '#ffffff';
          ctx.beginPath();
          ctx.arc(pos.x - 7, pos.y - obs.height - 2, puff + 5, 0, Math.PI * 2);
          ctx.arc(pos.x + 7, pos.y - obs.height - 4, puff + 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'boulder') {
          ctx.fillStyle = '#78716c';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y - 26, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (obs.kind === 'cannon') {
          ctx.fillStyle = '#334155';
          roundRect(ctx, pos.x - 28, pos.y - 42, 52, 24, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#92400e';
          ctx.beginPath();
          ctx.arc(pos.x + 4, pos.y - 14, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // Crate, barrier, barrel, totem, anchor
          ctx.fillStyle = obs.kind === 'barrier' ? '#f97316' : obs.kind === 'anchor' ? '#64748b' : '#d97706';
          roundRect(ctx, pos.x - obs.width * 0.5, pos.y - obs.height, obs.width, obs.height, 8);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.moveTo(pos.x - obs.width * 0.35, pos.y - obs.height + 8);
          ctx.lineTo(pos.x + obs.width * 0.35, pos.y - 8);
          ctx.stroke();
        }

        if (obs.attachedTop) {
          drawAttachedCritter(obs.attachedTop, pos.x, pos.y - obs.height - 14, time);
        }
        ctx.restore();
      });

      // Patrolling & flying enemies
      sim.enemies.forEach((en) => {
        const pos = worldToScreen(en.x, en.y);
        if (pos.x < -80 || pos.x > viewW + 80) return;

        ctx.save();
        const bob = en.flying ? Math.sin(time * 5 + en.baseX * 0.01) * 10 : Math.abs(Math.sin(time * 8)) * 3;
        ctx.translate(pos.x, pos.y - en.height * 0.5 - bob);
        if (en.dir > 0) ctx.scale(-1, 1);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.6;

        if (en.kind === 'tire' || en.kind === 'cannonball') {
          ctx.rotate(time * -5 * en.dir);
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(0, 0, en.width * 0.48, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fill();
        } else if (en.flying) {
          ctx.fillStyle = en.kind === 'parrot' ? '#ef4444' : en.kind === 'pterodactyl' ? '#f97316' : '#f8fafc';
          ctx.beginPath();
          ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Flapping wing
          ctx.fillStyle = en.kind === 'parrot' ? '#22c55e' : '#cbd5e1';
          ctx.beginPath();
          ctx.ellipse(2, -8 + Math.sin(time * 16) * 8, 12, 7, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Eyes
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(-10, -2, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const bodyColor =
            en.kind === 'robocat'
              ? '#7c3aed'
              : en.kind === 'robodog'
              ? '#64748b'
              : en.kind === 'baby-dino' || en.kind === 'raptor'
              ? '#16a34a'
              : '#dc2626';
          ctx.fillStyle = bodyColor;
          roundRect(ctx, -en.width * 0.45, -en.height * 0.45, en.width * 0.9, en.height * 0.85, 12);
          ctx.fill();
          ctx.stroke();
          // Friendly googly eyes
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-8, -4, 5.5, 0, Math.PI * 2);
          ctx.arc(4, -4, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-9, -4, 2.8, 0, Math.PI * 2);
          ctx.arc(3, -4, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    function drawTreatsAndFinish(level, time) {
      // Dog-bone Pup Treats
      level.treats.forEach((tr) => {
        if (sim.collectedTreatIds[tr.id]) return;
        const pos = worldToScreen(tr.x, tr.y);
        if (pos.x < -40 || pos.x > viewW + 40) return;
        const bob = Math.sin(time * 5 + tr.x * 0.02) * 5;

        ctx.save();
        ctx.translate(pos.x, pos.y + bob);
        ctx.rotate(Math.sin(time * 3 + tr.x) * 0.14);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2.4;
        roundRect(ctx, -14, -6, 28, 12, 5);
        ctx.fill();
        ctx.stroke();
        [
          [-14, -6],
          [-14, 6],
          [14, -6],
          [14, 6],
        ].forEach(([kx, ky]) => {
          ctx.beginPath();
          ctx.arc(kx, ky, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        ctx.restore();
      });

      // Celebratory Finish Archway!
      const fin = worldToScreen(level.finishX, 0);
      if (fin.x > -160 && fin.x < viewW + 180) {
        ctx.save();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3.5;
        // Pillars
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, fin.x - 56, fin.y - 165, 18, 165, 6);
        roundRect(ctx, fin.x + 38, fin.y - 165, 18, 165, 6);
        ctx.fill();
        ctx.stroke();
        // Top banner
        ctx.fillStyle = '#ef4444';
        roundRect(ctx, fin.x - 74, fin.y - 208, 148, 52, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '800 19px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('FINISH! 🏆', fin.x, fin.y - 182);
        ctx.restore();
      }
    }

    function drawPupShadowAndParticles(time, dt) {
      const pup = Rules.getPupById(sim.pupId);
      const pos = worldToScreen(sim.x, sim.y);
      // Drop shadow on ground below
      const groundPos = worldToScreen(sim.x, Math.max(0, sim.safeY));
      const heightRatio = Math.max(0.35, 1 - Math.max(0, sim.y) / 280);
      ctx.fillStyle = `rgba(15, 23, 42, ${0.22 * heightRatio})`;
      ctx.beginPath();
      ctx.ellipse(pos.x, groundPos.y + 4, 28 * pup.scale * heightRatio, 8 * heightRatio, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2D fallback silhouette if WebGL failed completely
      if (!renderer || !heroVisual) {
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(pup.scale * sim.squashX, pup.scale * sim.squashY);
        ctx.fillStyle = pup.colorPrimary;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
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

      // Friendly speech bubble on respawn ("Try again!")
      if (sim.respawnFlashTimer > 0) {
        ctx.save();
        roundRect(ctx, pos.x - 56, pos.y - 122, 112, 30, 14);
        ctx.fillStyle = '#fef08a';
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Safe Landing! ✨', pos.x, pos.y - 107);
        ctx.restore();
      }

      // Update & draw particles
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
        const pScreen = worldToScreen(pt.x, pt.y);
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pScreen.x, pScreen.y, pt.size * alpha, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function renderHeroWebGL(now, dt) {
      if (!renderer || !heroScene || !heroCamera || !heroAnchor || !heroVisual || !sim) return;
      if (softwareGl && now - lastWebglDraw < 32) return;
      lastWebglDraw = now;

      const pup = Rules.getPupById(sim.pupId);
      const pos = worldToScreen(sim.x, sim.y);
      const unitPx = Math.max(54, Math.min(72, viewH * 0.11));

      heroAnchor.position.set(pos.x, viewH - pos.y, 0);
      heroAnchor.scale.set(unitPx * sim.squashX, unitPx * sim.squashY, unitPx);

      // Gentle invulnerability blink after bump or pit respawn
      const blinkHide = sim.invulnTimer > 0 && Math.floor(sim.time * 16) % 2 === 1;
      heroAnchor.visible = !blinkHide;

      const walkPhase = sim.time * (pup.walkSpeed * 0.042);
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

      if (!paused) {
        const res = Rules.stepSimulation(sim, dt, {
          jumpPressed: jumpQueued,
          jumpHeld,
        });
        jumpQueued = false;

        res.events.forEach((ev) => {
          if (ev.type === 'jump') {
            Audio && Audio.playJump(sim.pupId);
            spawnBurst(ev.x, ev.y + 8, '#ffffff', 6);
          } else if (ev.type === 'treat') {
            Audio && Audio.playTreat();
            spawnBurst(ev.x, ev.y, '#fde047', 10);
          } else if (ev.type === 'bounce') {
            Audio && Audio.playBounce();
            spawnBurst(ev.x, ev.y, '#38bdf8', 9);
          } else if (ev.type === 'bump') {
            const isTough = sim.pupId === 'rubble';
            Audio && Audio.playBump(isTough);
            spawnBurst(ev.x, ev.y + 24, isTough ? '#fde047' : '#fb7185', 8);
            if (isTough && onToast) onToast('Rubble shrugs it off! 💪');
          } else if (ev.type === 'respawn') {
            Audio && Audio.playRespawn();
            spawnBurst(ev.x, ev.y + 18, '#67e8f9', 14);
            if (onToast) onToast('Back on safe ground! Keep going! 🌟');
          } else if (ev.type === 'finish') {
            Audio && Audio.playFinish();
            spawnBurst(ev.x, ev.y + 80, '#fde047', 18);
            spawnBurst(ev.x, ev.y + 100, '#ef4444', 18);
            if (onFinish) onFinish(sim);
          }
        });

        hudAccumulator += dt;
        if (hudAccumulator >= 0.1) {
          hudAccumulator = 0;
          if (onHudUpdate) onHudUpdate(sim, false);
        }
      }

      const level = Rules.getLevelById(sim.levelId);
      const lookaheadAnchor = viewW < 640 ? viewW * 0.21 : viewW * 0.28;
      const targetCamX = Math.max(0, Math.min(level.finishX - viewW * 0.55, sim.x - lookaheadAnchor));
      cameraX += (targetCamX - cameraX) * Math.min(1, (dt || 0.016) * 8);

      drawBackground(level, sim.time);
      drawPlatforms(level);
      drawObstaclesAndEnemies(level, sim.time);
      drawTreatsAndFinish(level, sim.time);
      drawPupShadowAndParticles(sim.time, dt);
      renderHeroWebGL(now, dt);

      rafId = requestAnimationFrame(loop);
    }

    return {
      resize,
      startLevel,
      setPaused,
      stop,
      triggerJump,
      getSim: () => sim,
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

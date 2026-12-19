// Sonic Gauntlet — Three.js 3D Gauntlet Dungeon & Title Hero Showcase Renderer
(function (root) {
  const THREE = root.THREE;
  const Rules = root.SonicGauntletRules;
  const Models = root.SonicGauntletModels;

  if (!THREE || !Rules || !Models) return;

  function detectSoftwareWebGL() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  // Cohesive Warcraft-3-style painted single world map (2048x2048 crisp canvas mapped 1:1 across 120x120m!)
  function createZoneFloorTexture(zone, maxAniso) {
    const S = 1024;
    const SCALE = 2;
    const cv = document.createElement('canvas');
    cv.width = S * SCALE;
    cv.height = S * SCALE;
    const ctx = cv.getContext('2d');
    ctx.scale(SCALE, SCALE);

    // Deterministic pseudo-random painter for crisp repeatable biomes
    let seed = zone.id === 'green_hill' ? 101 : zone.id === 'chemical_plant' ? 202 : zone.id === 'sky_sanctuary' ? 303 : 404;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Draw helper that wraps across all 4 edges so the ±60m toroidal boundary blends organically!
    const drawWrapped = (x, y, fn) => {
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          if (x + ox < -260 || x + ox > S + 260 || y + oy < -260 || y + oy > S + 260) continue;
          ctx.save();
          ctx.translate(x + ox, y + oy);
          fn();
          ctx.restore();
        }
      }
    };

    const drawBlobPatch = (x, y, rx, ry, color, alpha = 1) => {
      drawWrapped(x, y, () => {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    if (zone.id === 'green_hill') {
      // Lush sunlit emerald base meadow
      ctx.fillStyle = '#2da84e';
      ctx.fillRect(0, 0, S, S);
      // Organic rolling hill contours & sunlit clearings (no checkerboard!)
      for (let i = 0; i < 48; i++) {
        drawBlobPatch(rand() * S, rand() * S, 65 + rand() * 140, 50 + rand() * 110, i % 3 === 0 ? '#42c962' : i % 3 === 1 ? '#238c40' : '#57d972', 0.48);
      }
      // Fine painterly grass tufts across the valley
      ctx.strokeStyle = 'rgba(20, 83, 45, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 420; i++) {
        const gx = rand() * S;
        const gy = rand() * S;
        drawWrapped(gx, gy, () => {
          ctx.beginPath();
          ctx.moveTo(-4, 2); ctx.lineTo(-7, -5);
          ctx.moveTo(0, 3); ctx.lineTo(1, -6);
          ctx.moveTo(4, 2); ctx.lineTo(7, -4);
          ctx.stroke();
        });
      }
      // Winding turquoise river curving organically through the valley
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawRiver = (w, col, dash) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.setLineDash(dash || []);
        ctx.beginPath();
        ctx.moveTo(0, 220);
        ctx.bezierCurveTo(280, 110, 390, 440, 600, 390);
        ctx.bezierCurveTo(790, 340, 860, 150, S, 220);
        ctx.stroke();
      };
      drawRiver(98, '#8d6e43'); // shoreline shadow
      drawRiver(88, '#c8a96e'); // sandy bank
      drawRiver(68, '#1382a3'); // deep bank edge
      drawRiver(58, '#19a7c7'); // shallow river
      drawRiver(34, '#38d2f2'); // shimmering water current
      drawRiver(4, 'rgba(224,242,254,0.65)', [18, 22]); // crisp water foam ripples
      ctx.restore();

      // Winding dirt trail connecting 4 corner clearings to the central stone ruin plaza
      const drawPath = (w, col, dash) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.setLineDash(dash || []);
        ctx.beginPath();
        ctx.moveTo(512, 0);
        ctx.quadraticCurveTo(465, 250, 512, 512);
        ctx.quadraticCurveTo(560, 780, 512, S);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 512);
        ctx.quadraticCurveTo(260, 560, 512, 512);
        ctx.quadraticCurveTo(780, 465, S, 512);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawPath(60, '#785a2f');
      drawPath(52, '#b0894f');
      drawPath(40, '#d8b679');
      drawPath(20, '#ebd3a7');
      // Subtle pebbles along dirt roads
      for (let i = 0; i < 120; i++) {
        const px = i % 2 === 0 ? 512 + (rand() - 0.5) * 44 : rand() * S;
        const py = i % 2 === 0 ? rand() * S : 512 + (rand() - 0.5) * 44;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(120,90,47,0.55)' : 'rgba(255,248,230,0.45)';
        ctx.beginPath(); ctx.ellipse(px, py, 2.2, 1.5, rand() * 3, 0, Math.PI * 2); ctx.fill();
      }

      // Detailed wooden plank bridge crossing the river with crisp side rails & iron nails
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(466, 260, 96, 122);
      ctx.fillStyle = '#5c3412';
      ctx.fillRect(468, 256, 88, 120);
      for (let py = 261; py < 372; py += 12) {
        ctx.fillStyle = py % 24 === 1 ? '#b87638' : '#a4642c';
        ctx.fillRect(472, py, 80, 9.5);
        ctx.fillStyle = '#d49a5d';
        ctx.fillRect(474, py + 1, 76, 2);
        ctx.fillStyle = '#3f2209';
        ctx.beginPath();
        ctx.arc(478, py + 4.8, 1.3, 0, Math.PI * 2);
        ctx.arc(546, py + 4.8, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Side bridge railings
      ctx.fillStyle = '#6f3e15';
      ctx.fillRect(464, 252, 8, 128);
      ctx.fillRect(552, 252, 8, 128);
      ctx.fillStyle = '#925420';
      for (let ry = 256; ry <= 368; ry += 28) {
        ctx.fillRect(462, ry, 12, 10);
        ctx.fillRect(550, ry, 12, 10);
      }

      // Central ancient stone ruin courtyard with crisp radial masonry seams!
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath(); ctx.arc(516, 517, 114, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath(); ctx.arc(512, 512, 110, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.arc(512, 512, 102, 0, Math.PI * 2); ctx.fill();
      // Alternating sunlit & cool stone wedges
      for (let i = 0; i < 16; i++) {
        const a0 = (i / 16) * Math.PI * 2;
        const a1 = ((i + 1) / 16) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#d8e0e8' : '#bcc8d6';
        ctx.beginPath();
        ctx.moveTo(512 + Math.cos(a0) * 66, 512 + Math.sin(a0) * 66);
        ctx.arc(512, 512, 100, a0, a1);
        ctx.arc(512, 512, 66, a1, a0, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      // Golden carved inner ring & compass ticks
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(512, 512, 66, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(512, 512, 66, 0, Math.PI * 2); ctx.stroke();
      // Inner mosaic emerald sanctuary stone
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(512, 512, 60, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(512 + Math.cos(a) * 28, 512 + Math.sin(a) * 28);
        ctx.lineTo(512 + Math.cos(a) * 60, 512 + Math.sin(a) * 60);
        ctx.stroke();
      }
      ctx.fillStyle = '#059669';
      ctx.beginPath(); ctx.arc(512, 512, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath(); ctx.arc(512, 512, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(512, 512, 16, 0, Math.PI * 2); ctx.stroke();

      // Painted leafy tree clusters with layered scalloped foliage
      for (let i = 0; i < 65; i++) {
        const tx = rand() * S;
        const ty = rand() * S;
        if (Math.hypot(tx - 512, ty - 512) < 138) continue;
        const rad = 18 + rand() * 8;
        drawWrapped(tx, ty, () => {
          ctx.fillStyle = 'rgba(15,40,20,0.34)';
          ctx.beginPath(); ctx.arc(6, 8, rad, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#14532d';
          for (let l = 0; l < 6; l++) {
            const la = (l / 6) * Math.PI * 2;
            ctx.beginPath(); ctx.arc(Math.cos(la) * rad * 0.42, Math.sin(la) * rad * 0.42, rad * 0.62, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#16a34a';
          for (let l = 0; l < 5; l++) {
            const la = (l / 5) * Math.PI * 2 + 0.3;
            ctx.beginPath(); ctx.arc(Math.cos(la) * rad * 0.28 - 2, Math.sin(la) * rad * 0.28 - 3, rad * 0.46, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#4ade80';
          ctx.beginPath(); ctx.arc(-rad * 0.25, -rad * 0.28, rad * 0.34, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#bbf7d0';
          ctx.beginPath(); ctx.arc(-rad * 0.34, -rad * 0.36, rad * 0.14, 0, Math.PI * 2); ctx.fill();
        });
      }
      // Crisp wildflowers with tiny stems & centers
      for (let i = 0; i < 110; i++) {
        const fx = rand() * S;
        const fy = rand() * S;
        const fc = ['#facc15', '#ffffff', '#f472b6', '#fb923c'][i % 4];
        drawWrapped(fx, fy, () => {
          ctx.fillStyle = fc;
          ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#78350f';
          ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, Math.PI * 2); ctx.fill();
        });
      }
    } else if (zone.id === 'chemical_plant') {
      ctx.fillStyle = '#1b1d3d';
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 36; i++) {
        drawBlobPatch(rand() * S, rand() * S, 80 + rand() * 140, 60 + rand() * 110, i % 2 === 0 ? '#272959' : '#142d4c', 0.58);
      }
      // Glowing cyan & magenta chemical canal network
      const drawCanal = (w, col, dash) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.setLineDash(dash || []);
        ctx.beginPath();
        ctx.moveTo(0, 740);
        ctx.bezierCurveTo(260, 620, 410, 820, 710, 700);
        ctx.bezierCurveTo(880, 630, 940, 790, S, 740);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(220, 0);
        ctx.bezierCurveTo(150, 260, 320, 440, 220, S);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawCanal(68, '#020617');
      drawCanal(54, '#0f172a');
      drawCanal(42, '#0891b2');
      drawCanal(20, '#22d3ee');
      drawCanal(4, 'rgba(224,242,254,0.7)', [14, 24]);
      // Industrial steel catwalk roads with panel joints & rivets
      const drawRoad = (w, col) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(512, 0); ctx.lineTo(512, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 512); ctx.lineTo(S, 512); ctx.stroke();
      };
      drawRoad(72, '#0f172a');
      drawRoad(64, '#334155');
      drawRoad(48, '#475569');
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      for (let p = 0; p < S; p += 32) {
        ctx.beginPath(); ctx.moveTo(480, p); ctx.lineTo(544, p); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p, 480); ctx.lineTo(p, 544); ctx.stroke();
      }
      drawRoad(6, '#ec4899');
      // Central reactor plaza with radial metal panels
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath(); ctx.arc(512, 512, 134, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#312e81';
      ctx.beginPath(); ctx.arc(512, 512, 122, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(512 + Math.cos(a) * 34, 512 + Math.sin(a) * 34);
        ctx.lineTo(512 + Math.cos(a) * 120, 512 + Math.sin(a) * 120);
        ctx.stroke();
      }
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(512, 512, 114, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(512, 512, 74, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath(); ctx.arc(512, 512, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fbcfe8';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(512, 512, 22, 0, Math.PI * 2); ctx.stroke();
      // Scattered glowing chemical vats/pipes painted organically
      for (let i = 0; i < 24; i++) {
        const vx = rand() * S;
        const vy = rand() * S;
        if (Math.hypot(vx - 512, vy - 512) < 160) continue;
        drawWrapped(vx, vy, () => {
          ctx.fillStyle = '#0f172a';
          ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = i % 2 === 0 ? '#06b6d4' : '#ec4899';
          ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath(); ctx.arc(-5, -5, 5.5, 0, Math.PI * 2); ctx.fill();
        });
      }
    } else if (zone.id === 'sky_sanctuary') {
      ctx.fillStyle = '#7bd3ea';
      ctx.fillRect(0, 0, S, S);
      // Giant sunlit grassy cloud-island plateaus
      for (let i = 0; i < 28; i++) {
        drawBlobPatch(rand() * S, rand() * S, 90 + rand() * 150, 75 + rand() * 130, i % 3 === 0 ? '#f8fafc' : i % 3 === 1 ? '#e2f4ea' : '#dbeafe', 0.85);
      }
      // Golden marble sanctuary roads with paving joints
      const drawRoad = (w, col) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 512); ctx.lineTo(S, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(512, 0); ctx.lineTo(512, S); ctx.stroke();
        ctx.beginPath(); ctx.arc(512, 512, 260, 0, Math.PI * 2); ctx.stroke();
      };
      drawRoad(62, '#b45309');
      drawRoad(52, '#f59e0b');
      drawRoad(40, '#fef3c7');
      drawRoad(28, '#f8fafc');
      // Central sky compass sanctuary
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath(); ctx.arc(512, 512, 128, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(512, 512, 122, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.save();
        ctx.translate(512, 512);
        ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(88, 0); ctx.lineTo(0, 18); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(512, 512, 26, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Mossy garden shrubs & reflecting pools
      for (let i = 0; i < 24; i++) {
        const px = rand() * S;
        const py = rand() * S;
        if (Math.hypot(px - 512, py - 512) < 160) continue;
        drawWrapped(px, py, () => {
          ctx.fillStyle = i % 3 === 0 ? '#0ea5e9' : '#34d399';
          ctx.beginPath(); ctx.ellipse(0, 0, 26, 18, 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 4;
          ctx.stroke();
        });
      }
    } else {
      // Eggman Fortress: volcanic obsidian wasteland + molten lava trenches + central Eggman emblem plaza!
      ctx.fillStyle = '#241c1c';
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 38; i++) {
        drawBlobPatch(rand() * S, rand() * S, 85 + rand() * 145, 70 + rand() * 120, i % 3 === 0 ? '#362323' : i % 3 === 1 ? '#1e1b1e' : '#4a1d1d', 0.65);
      }
      // Winding molten lava river with glowing crust veins
      const drawLava = (w, col, dash) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.setLineDash(dash || []);
        ctx.beginPath();
        ctx.moveTo(0, 260);
        ctx.bezierCurveTo(280, 380, 420, 120, 660, 240);
        ctx.bezierCurveTo(840, 330, 910, 180, S, 260);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(760, 0);
        ctx.bezierCurveTo(640, 310, 880, 720, 760, S);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      drawLava(72, '#450a0a');
      drawLava(56, '#991b1b');
      drawLava(38, '#ea580c');
      drawLava(16, '#fde047');
      drawLava(4, '#fef9c3', [12, 18]);
      // Armored fortress causeways with heavy plate seams
      const drawRoad = (w, col) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(0, 512); ctx.lineTo(S, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(512, 0); ctx.lineTo(512, S); ctx.stroke();
      };
      drawRoad(80, '#18181b');
      drawRoad(70, '#3f3f46');
      drawRoad(54, '#52525b');
      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 2;
      for (let p = 0; p < S; p += 32) {
        ctx.beginPath(); ctx.moveTo(476, p); ctx.lineTo(548, p); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p, 476); ctx.lineTo(p, 548); ctx.stroke();
      }
      drawRoad(7, '#f59e0b');
      // Central Eggman Boss Arena courtyard
      ctx.fillStyle = '#270a0a';
      ctx.beginPath(); ctx.arc(512, 512, 142, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#451212';
      ctx.beginPath(); ctx.arc(512, 512, 130, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(512, 512, 126, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath(); ctx.arc(512, 512, 86, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.moveTo(432, 512); ctx.lineTo(512, 466); ctx.lineTo(592, 512); ctx.lineTo(512, 558); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3; ctx.stroke();
      // Scorched crater pads
      for (let i = 0; i < 20; i++) {
        const cx = rand() * S;
        const cy = rand() * S;
        if (Math.hypot(cx - 512, cy - 512) < 170) continue;
        drawWrapped(cx, cy, () => {
          ctx.fillStyle = 'rgba(10,5,5,0.6)';
          ctx.beginPath(); ctx.arc(0, 0, 22 + rand() * 14, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(234,88,12,0.55)';
          ctx.lineWidth = 3.5;
          ctx.stroke();
        });
      }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.max(1, maxAniso || 1);
    return tex;
  }

  function createZoneWallTexture(zone, maxAniso) {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = zone.wallColor;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 56, 128, 8);
    ctx.fillRect(0, 118, 128, 10);
    ctx.fillRect(60, 0, 8, 56);
    ctx.fillRect(20, 64, 8, 56);
    ctx.fillStyle = zone.wallTrim;
    ctx.fillRect(0, 0, 128, 14);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, maxAniso || 1);
    return tex;
  }

  function createContactShadowTex() {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 64;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(15,23,42,0.58)');
    g.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  }

  const _v3 = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _col = new THREE.Color();

  // =========================================================================
  // 1. Title Screen Hero Showcase Stage
  // =========================================================================
  function createHeroShowcase(canvasEl) {
    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    if (THREE.RoomEnvironment) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 1.55, 3.85);
    camera.lookAt(0, 0.78, 0);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e3a8a, 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfffbeb, 1.85);
    key.position.set(2.5, 4.5, 3.2);
    scene.add(key);

    // Emerald & Gold Sonic Pedestal
    const pedGroup = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 1.15, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45, metalness: 0.15 })
    );
    base.position.y = -0.12;
    pedGroup.add(base);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.06, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.75 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    pedGroup.add(ring);
    scene.add(pedGroup);

    const heroHolder = new THREE.Group();
    scene.add(heroHolder);

    let activeHeroId = null;
    let activeRig = null;
    let reqVersion = 0;
    let animId = 0;
    let running = true;
    let elapsed = 0;
    let lastTs = performance.now();

    function resize() {
      const rect = canvasEl.getBoundingClientRect();
      const w = Math.max(120, Math.round(rect.width || 320));
      const h = Math.max(120, Math.round(rect.height || 320));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    async function setHero(heroId) {
      if (heroId === activeHeroId && activeRig) return;
      activeHeroId = heroId;
      const version = ++reqVersion;
      const hero = Rules.getHeroById(heroId);

      // Show instant placeholder while GLB loads
      heroHolder.clear();
      heroHolder.add(Models.buildHeroPlaceholder(hero));
      activeRig = null;

      const gltf = await Models.loadGlbAsset(hero.modelUrl);
      if (version !== reqVersion || !gltf) return;

      heroHolder.clear();
      const targetH = heroId === 'eggman' ? 1.55 : 1.48;
      const modelRoot = Models.cloneSceneNormalized(gltf, targetH);
      const rig = Models.bindCharacterRig(modelRoot, heroId);
      heroHolder.add(modelRoot);
      activeRig = rig;
    }

    function afterDraw(cb) {
      const gl = renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        animId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!running) {
          gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          animId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          animId = window.setTimeout(cb, 80);
        }
      };
      animId = window.setTimeout(poll, 6);
    }

    function tick(now) {
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0.004, ((now || performance.now()) - lastTs) / 1000));
      lastTs = now || performance.now();
      elapsed += dt;

      heroHolder.rotation.y = Math.sin(elapsed * 0.85) * 0.55;
      if (activeRig) {
        const hero = Rules.getHeroById(activeHeroId);
        Models.animateCharacterRig(activeRig, {
          time: elapsed,
          walkDist: 0,
          isMoving: false,
          attackAnimTimer: (elapsed % 3.2) < 0.28 ? 0.28 - (elapsed % 3.2) : 0,
          attackStyle: hero.attackStyle,
          isFlying: activeHeroId === 'tails' || activeHeroId === 'super_sonic' || activeHeroId === 'eggman',
        });
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(() => tick(performance.now()));
      else animId = requestAnimationFrame(tick);
    }

    resize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(resize);
      ro.observe(canvasEl);
    }
    tick(performance.now());

    return {
      setHero,
      setVisible: (vis) => {
        running = Boolean(vis);
        window.clearTimeout(animId);
        cancelAnimationFrame(animId);
        if (running) {
          lastTs = performance.now();
          tick(lastTs);
        }
      },
      resize,
    };
  }

  // =========================================================================
  // 2. Full 3D Gauntlet Dungeon Battlefield Scene
  // =========================================================================
  function createDungeonScene(canvasEl, popupLayerEl) {
    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x60a5fa);
    scene.fog = new THREE.FogExp2(0x93c5fd, 0.012);

    if (THREE.RoomEnvironment) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.5, 360);
    camera.position.set(0, 27.6, 22.4);

    const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x1e293b, 1.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(16, 36, 20);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -36;
    keyLight.shadow.camera.right = 36;
    keyLight.shadow.camera.top = 36;
    keyLight.shadow.camera.bottom = -36;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const contactTex = createContactShadowTex();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.44,
    });
    const shadowGeo = new THREE.PlaneGeometry(1.4, 1.4);

    // Layer Groups
    const envGroup = new THREE.Group();
    const actorsGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(envGroup, actorsGroup, fxGroup);
    let lastEnemyArrow = { visible: false, angleRad: 0, dist: 0 };
    let lastPortalArrow = { visible: false, angleRad: 0, dist: 0 };

    // Pre-allocated Particle Ring Buffer (bigger colorful explosions & confetti for kids!)
    const PARTICLE_CAP = 260;
    const pGeo = new THREE.SphereGeometry(0.22, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_CAP);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);

    const particles = Array.from({ length: PARTICLE_CAP }, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      scale: 1,
    }));
    let pCursor = 0;

    function spawnParticles(x, y, z, colorHex, count = 10, spread = 4.2) {
      _col.set(colorHex);
      for (let i = 0; i < count; i++) {
        const p = particles[pCursor];
        pCursor = (pCursor + 1) % PARTICLE_CAP;
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.6;
        const spd = spread * (0.45 + Math.random() * 0.65);
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = Math.cos(ang) * spd;
        p.vy = 2.5 + Math.random() * 3.8;
        p.vz = Math.sin(ang) * spd;
        p.life = 0.45 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.scale = 0.8 + Math.random() * 0.7;
        particleMesh.setColorAt(pCursor === 0 ? PARTICLE_CAP - 1 : pCursor - 1, _col);
      }
      if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    }

    // Floating Damage & Ring Popups
    const popups = [];
    function spawnPopup(x, y, z, text, color = '#ffffff', big = false) {
      if (!popupLayerEl) return;
      const el = document.createElement('div');
      el.className = 'world-popup' + (big ? ' is-big' : '');
      el.textContent = text;
      el.style.color = color;
      popupLayerEl.appendChild(el);
      popups.push({ el, x, y, z, life: 0.85, maxLife: 0.85 });
    }

    // Entity Visual Tracking Maps
    let playerVisual = null;
    let currentPlayerVisualKey = null;
    const enemyVisuals = new Map();
    const companionVisuals = new Map();
    const pickupVisuals = new Map();
    const emeraldVisuals = new Map();
    const scatteredRingPool = [];
    const projVisuals = new Map();
    const eProjVisuals = new Map();
    const aoeVisuals = [];
    const arcVisuals = [];
    const explosions = [];
    let portalVisual = null;
    let builtFloorKey = null;

    function spawnExplosionFx(x, z, isBoss = false, isElite = false) {
      const puffColors = isBoss
        ? [0xfef08a, 0xf97316, 0xef4444, 0x38bdf8, 0xec4899]
        : [0xfef08a, 0xf97316, 0xef4444, 0xffffff];
      const count = isBoss ? 48 : isElite ? 28 : 18;
      puffColors.forEach((col, ci) => {
        spawnParticles(x, 0.9, z, col, Math.ceil(count / puffColors.length), isBoss ? 11.5 : 7.2 + ci * 0.4);
      });
      const ringCount = isBoss ? 3 : 1;
      for (let r = 0; r < ringCount; r++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.95, 28),
          new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xfef08a : r === 1 ? 0xf97316 : 0x38bdf8,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.14 + r * 0.08, z);
        fxGroup.add(ring);

        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(isBoss ? 1.4 : 0.75, 12, 10),
          new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xffffff : 0xfacc15,
            transparent: true,
            opacity: 0.85,
          })
        );
        puff.position.set(x, 0.9, z);
        fxGroup.add(puff);

        explosions.push({
          ring,
          puff,
          x,
          z,
          maxScale: isBoss ? 8.5 + r * 2.2 : isElite ? 4.2 : 2.9,
          life: 0.52 + r * 0.14,
          maxLife: 0.52 + r * 0.14,
        });
      }
    }

    // Pre-allocate 24 spinning bouncing gold rings for the funny 1s ring-scatter animation!
    const scatterRingGeo = new THREE.TorusGeometry(0.32, 0.085, 8, 16);
    const scatterRingMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      metalness: 0.85,
      roughness: 0.16,
    });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(scatterRingGeo, scatterRingMat);
      m.visible = false;
      fxGroup.add(m);
      scatteredRingPool.push(m);
    }

    function addContactShadow(parent, scale = 1.0) {
      const m = new THREE.Mesh(shadowGeo, shadowMat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.025;
      m.scale.setScalar(scale);
      parent.add(m);
      return m;
    }

    async function ensurePlayerVisual(heroId, isSuperSonic = false) {
      const visualKey = `${heroId}:${isSuperSonic ? 'super' : 'base'}`;
      if (playerVisual && currentPlayerVisualKey === visualKey) return;
      if (playerVisual) {
        actorsGroup.remove(playerVisual.group);
      }
      currentPlayerVisualKey = visualKey;
      const hero = Rules.getHeroById(heroId);
      const modelUrl =
        isSuperSonic && heroId === 'sonic'
          ? '/models/sonic-the-hedgehog/super_sonic_the_hedgehog.glb'
          : hero.modelUrl;

      const group = new THREE.Group();
      addContactShadow(group, isSuperSonic ? 1.45 : 1.15);

      // Glowing hero ground ring (pulses gold in Super Sonic!)
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(isSuperSonic ? 0.8 : 0.62, isSuperSonic ? 1.15 : 0.78, 28),
        new THREE.MeshBasicMaterial({
          color: isSuperSonic ? '#fde047' : hero.accent,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: isSuperSonic ? 0.9 : 0.65,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.035;
      ring.name = 'heroAuraRing';
      group.add(ring);

      const placeholder = Models.buildHeroPlaceholder(
        isSuperSonic ? { color: '#facc15', accent: '#fef08a' } : hero
      );
      group.add(placeholder);
      actorsGroup.add(group);

      const rec = { group, holder: placeholder, rig: null, heroId, isSuperSonic, auraRing: ring };
      playerVisual = rec;

      const gltf = await Models.loadGlbAsset(modelUrl);
      if (!gltf || currentPlayerVisualKey !== visualKey) return;
      group.remove(rec.holder);
      const modelRoot = Models.cloneSceneNormalized(gltf, isSuperSonic ? 1.56 : 1.48);
      const rig = Models.bindCharacterRig(modelRoot, isSuperSonic ? 'super_sonic' : heroId);
      group.add(modelRoot);
      rec.holder = modelRoot;
      rec.rig = rig;
    }

    async function createEnemyVisual(enemy) {
      const group = new THREE.Group();
      const shadowMesh = addContactShadow(group, enemy.isBoss ? 2.25 : 1.05 * (enemy.scale || 1));

      // Body sub-group lifts cleanly during Hard Mode boss jumps while aura/shadow stay pinned on the ground!
      const bodyGroup = new THREE.Group();
      group.add(bodyGroup);

      let hardAuraRing = null;
      let hardAuraShell = null;
      let shieldBubble = null;
      const eScale = enemy.scale || 1;
      if (enemy.isBoss || enemy.isElite) {
        const auraColor = enemy.isHardMode ? 0xdc2626 : enemy.isBoss ? 0xef4444 : 0xfacc15;
        const aura = new THREE.Mesh(
          new THREE.RingGeometry(0.68 * eScale, (enemy.isHardMode ? 1.24 : 0.96) * eScale, 28),
          new THREE.MeshBasicMaterial({
            color: auraColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: enemy.isHardMode ? 0.94 : 0.78,
            depthWrite: false,
          })
        );
        aura.rotation.x = -Math.PI / 2;
        aura.position.y = 0.04;
        group.add(aura);
        if (enemy.isHardMode) {
          hardAuraRing = aura;
          hardAuraShell = new THREE.Mesh(
            new THREE.CylinderGeometry(enemy.radius * 1.18, enemy.radius * 1.54, 3.8, 20, 1, true),
            new THREE.MeshBasicMaterial({
              color: 0xdc2626,
              transparent: true,
              opacity: 0.36,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          hardAuraShell.position.y = 1.9;
          group.add(hardAuraShell);
        }
      }

      if (enemy.isBoss) {
        shieldBubble = new THREE.Mesh(
          new THREE.IcosahedronGeometry(Math.max(1.8, enemy.radius * 1.55), 1),
          new THREE.MeshBasicMaterial({
            color: 0xe879f9,
            transparent: true,
            opacity: 0.34,
            wireframe: false,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        const wireRim = new THREE.Mesh(
          new THREE.IcosahedronGeometry(Math.max(1.84, enemy.radius * 1.58), 1),
          new THREE.MeshBasicMaterial({
            color: 0xf0abfc,
            transparent: true,
            opacity: 0.72,
            wireframe: true,
            depthWrite: false,
          })
        );
        shieldBubble.add(wireRim);
        shieldBubble.position.y = 1.45;
        shieldBubble.visible = false;
        bodyGroup.add(shieldBubble);
      }

      // Telegraph danger indicator (shown only when enemy telegraphs or boss is airborne!)
      const teleRing = new THREE.Mesh(
        new THREE.RingGeometry(0.3, 1.0, 28),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.52,
        })
      );
      teleRing.rotation.x = -Math.PI / 2;
      teleRing.position.y = 0.04;
      teleRing.visible = false;
      fxGroup.add(teleRing);

      // Dash lane telegraph bar for Hard Mode boss dashes
      const dashLine = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 8.5),
        new THREE.MeshBasicMaterial({
          color: 0xdc2626,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      dashLine.rotation.x = -Math.PI / 2;
      dashLine.position.y = 0.06;
      dashLine.visible = false;
      fxGroup.add(dashLine);

      const mesh = Models.buildBadnikMesh(enemy.typeId, enemy.isElite);
      mesh.scale.setScalar(enemy.scale || 1);
      bodyGroup.add(mesh);
      actorsGroup.add(group);

      const rec = { group, bodyGroup, shadowMesh, mesh, rig: null, teleRing, dashLine, hardAuraRing, hardAuraShell, shieldBubble };
      enemyVisuals.set(enemy.uid, rec);

      const def = Rules.ENEMY_TYPES[enemy.typeId];
      if (def && def.modelUrl) {
        const gltf = await Models.loadGlbAsset(def.modelUrl);
        if (gltf && enemyVisuals.has(enemy.uid)) {
          bodyGroup.remove(rec.mesh);
          const targetH = 1.55 * (enemy.scale || 1);
          const bossRoot = Models.cloneSceneNormalized(gltf, targetH);
          if (def.stripGround) {
            Models.stripBakedGroundPlane(bossRoot, targetH, true);
          }
          const rig = Models.bindCharacterRig(bossRoot, enemy.typeId);
          bodyGroup.add(bossRoot);
          rec.mesh = bossRoot;
          rec.rig = rig;
        }
      }
      return rec;
    }

    function createCompanionVisual(comp) {
      const group = new THREE.Group();
      const isChao = comp.kind === 'chao';
      addContactShadow(group, isChao ? 0.75 : 1.3);
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(isChao ? 0.42 : 0.72, isChao ? 0.58 : 0.96, 20),
        new THREE.MeshBasicMaterial({
          color: isChao ? 0x38bdf8 : 0xa855f7,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.7,
        })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.04;
      group.add(aura);

      const placeholder = Models.buildCompanionPlaceholder(comp.kind);
      group.add(placeholder);
      actorsGroup.add(group);
      const rec = { group, holder: placeholder, kind: comp.kind };
      companionVisuals.set(comp.uid, rec);

      const url = isChao
        ? '/models/sonic-the-hedgehog/chao.glb'
        : '/models/sonic-the-hedgehog/sonic_generations_-_big_the_cat_statue.glb';
      const targetH = isChao ? 1.15 : 1.85;
      Models.loadGlbAsset(url).then((gltf) => {
        if (!gltf || !companionVisuals.has(comp.uid)) return;
        group.remove(rec.holder);
        const modelRoot = Models.cloneSceneNormalized(gltf, targetH);
        Models.stripBakedGroundPlane(modelRoot, targetH);
        group.add(modelRoot);
        rec.holder = modelRoot;
      });
      return rec;
    }

    function rebuildFloorScene(layout, _expectedKey) {
      envGroup.clear();
      // Clear transient visual maps on floor transition
      for (const rec of enemyVisuals.values()) {
        actorsGroup.remove(rec.group);
        if (rec.teleRing) fxGroup.remove(rec.teleRing);
        if (rec.dashLine) fxGroup.remove(rec.dashLine);
      }
      enemyVisuals.clear();
      for (const rec of companionVisuals.values()) actorsGroup.remove(rec.group);
      companionVisuals.clear();
      for (const m of pickupVisuals.values()) actorsGroup.remove(m);
      pickupVisuals.clear();
      for (const m of emeraldVisuals.values()) actorsGroup.remove(m);
      emeraldVisuals.clear();
      for (const m of scatteredRingPool) m.visible = false;
      for (const m of projVisuals.values()) fxGroup.remove(m);
      projVisuals.clear();
      for (const rec of eProjVisuals.values()) {
        if (rec.grp) fxGroup.remove(rec.grp);
        else fxGroup.remove(rec);
        if (rec.trailLine) fxGroup.remove(rec.trailLine);
      }
      eProjVisuals.clear();
      while (explosions.length > 0) {
        const ex = explosions.pop();
        fxGroup.remove(ex.ring);
        fxGroup.remove(ex.puff);
      }

      const zone = layout.zone;
      scene.background = new THREE.Color(zone.skyColor);
      scene.fog = new THREE.FogExp2(zone.fogColor, 0.0038);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const half = layout.arenaHalfSize || Rules.ARENA_HALF_SIZE || 60;
      const arenaSpan = half * 2;
      const floorTex = createZoneFloorTexture(zone, maxAniso);
      // Single cohesive Warcraft-3-style world per 120x120m span, mirrored seamlessly into 3x3 wrap horizon!
      floorTex.repeat.set(3, 3);

      const deck = new THREE.Mesh(
        new THREE.PlaneGeometry(arenaSpan * 3, arenaSpan * 3),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: floorTex,
          roughness: 0.78,
          metalness: 0.04,
        })
      );
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(0, 0, 0);
      deck.receiveShadow = !isSoftwareGl;
      envGroup.add(deck);

      // Exit Goal Ring Portal (hidden until Zone Boss is defeated!)
      const portalGrp = new THREE.Group();
      portalGrp.position.set(layout.portalPos.x, 0, layout.portalPos.z);
      portalGrp.visible = Boolean(layout.portalUnlocked);
      const portalRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.28, 12, 28),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.95,
          metalness: 0.85,
          roughness: 0.18,
        })
      );
      portalRing.position.y = 2.1;
      portalGrp.add(portalRing);
      const portalDisc = new THREE.Mesh(
        new THREE.CircleGeometry(1.85, 24),
        new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
      );
      portalDisc.position.y = 2.1;
      portalGrp.add(portalDisc);
      envGroup.add(portalGrp);
      portalVisual = { grp: portalGrp, ring: portalRing, disc: portalDisc };
    }

    function sync(state, dtRender) {
      if (!state || !state.layout) return;
      const layout = state.layout;
      const floorKey = `${state.globalZoneNum}-${state.floorInZone}-${state.seed}`;
      if (builtFloorKey !== floorKey) {
        builtFloorKey = floorKey;
        rebuildFloorScene(layout, floorKey);
      }

      const half = layout.arenaHalfSize || Rules.ARENA_HALF_SIZE || 120;
      const toRelX = (wx) => state.player.x + Rules.wrapDelta(wx, state.player.x, half);
      const toRelZ = (wz) => state.player.z + Rules.wrapDelta(wz, state.player.z, half);

      // Snap camera seamlessly if player wrapped across the ±half toroidal edge!
      if (state.events) {
        for (const ev of state.events) {
          if (ev.type === 'playerWrapped') {
            camera.position.x += ev.dx;
            camera.position.z += ev.dz;
          }
        }
      }

      // Update Player (with live Sonic <-> Super Sonic swap & funny 1s Ring-Scatter tumble!)
      const isSuper = Boolean(state.superSonicTimer > 0 && state.heroId === 'sonic');
      ensurePlayerVisual(state.heroId, isSuper);
      if (playerVisual) {
        const scattering = (state.ringScatterTimer || 0) > 0;
        const spinTumble = scattering ? state.ringScatterTimer * Math.PI * 12 : 0;
        const wobbleZ = scattering ? Math.sin(state.ringScatterTimer * 44) * 0.42 : 0;
        const blinkHide = scattering && Math.floor(state.ringScatterTimer * 18) % 2 === 1;
        playerVisual.group.position.set(
          state.player.x,
          scattering ? Math.abs(Math.sin(state.ringScatterTimer * 18)) * 0.55 : 0,
          state.player.z
        );
        playerVisual.group.rotation.set(0, state.player.faceYaw + spinTumble, wobbleZ);
        if (playerVisual.holder) playerVisual.holder.visible = !blinkHide;
        if (playerVisual.auraRing) {
          const isSlowed = (state.player.slowTimer || 0) > 0;
          const pulse = isSuper ? 1.0 + Math.sin(state.elapsedSec * 14) * 0.2 : 1.0;
          playerVisual.auraRing.scale.setScalar(pulse);
          const heroCol = Rules.getHeroById(state.heroId).accent;
          playerVisual.auraRing.material.color.set(isSuper ? '#fde047' : isSlowed ? '#38bdf8' : heroCol);
        }
        if (playerVisual.rig) {
          const hero = Rules.getHeroById(state.heroId);
          Models.animateCharacterRig(playerVisual.rig, {
            time: state.elapsedSec,
            walkDist: state.player.walkDistance,
            isMoving: state.player.isMoving,
            attackAnimTimer: state.player.attackAnimTimer,
            attackStyle: hero.attackStyle,
            isFlying: state.heroId === 'tails' || isSuper,
          });
        }
      }

      // Update Live Companion Followers (Chao Guardian & Big the Cat with walk + swing animations!)
      const activeCompUids = new Set();
      for (const comp of state.companions || []) {
        activeCompUids.add(comp.uid);
        let rec = companionVisuals.get(comp.uid);
        if (!rec) rec = createCompanionVisual(comp);
        const atkProg = Math.max(0, Math.min(1, (comp.attackAnimTimer || 0) / 0.30));
        const strike = atkProg > 0 ? Math.sin(atkProg * Math.PI) : 0;
        const bob = comp.kind === 'chao'
          ? 0.48 + Math.sin(state.elapsedSec * 5.8 + comp.uid) * 0.20 + strike * 0.28
          : Math.abs(Math.sin(state.elapsedSec * 5.2 + comp.uid)) * 0.22 + strike * 0.24;
        const atkScale = comp.attackAnimTimer > 0 ? 1.24 : 1.0;
        const walkTilt = Math.sin(state.elapsedSec * (comp.kind === 'chao' ? 6.5 : 5.2) + comp.uid) * 0.14;
        rec.group.position.set(toRelX(comp.x), bob, toRelZ(comp.z));
        rec.group.rotation.y = (comp.faceYaw || 0) + (comp.kind === 'big' ? strike * 0.55 : 0);
        rec.group.rotation.x = strike * 0.45 + 0.08;
        rec.group.rotation.z = walkTilt;
        rec.group.scale.setScalar(atkScale);
      }
      for (const [uid, rec] of companionVisuals.entries()) {
        if (!activeCompUids.has(uid)) {
          actorsGroup.remove(rec.group);
          companionVisuals.delete(uid);
        }
      }

      // Update Enemies (wrapped seamlessly + lively limb animations!)
      const activeEnemyUids = new Set();
      for (const e of layout.enemies) {
        activeEnemyUids.add(e.uid);
        let rec = enemyVisuals.get(e.uid);
        if (!rec) {
          rec = { pending: true };
          enemyVisuals.set(e.uid, rec);
          createEnemyVisual(e);
          continue;
        }
        if (rec.pending) continue;

        rec.group.position.set(toRelX(e.x), 0, toRelZ(e.z));
        rec.group.rotation.y = e.faceYaw;
        const jumpY = e.jumpY || 0;
        if (rec.bodyGroup) {
          rec.bodyGroup.position.y = jumpY;
        }
        if (rec.shadowMesh) {
          const baseSh = e.isBoss ? 2.25 : 1.05 * (e.scale || 1);
          rec.shadowMesh.scale.setScalar(baseSh * Math.max(0.45, 1 - jumpY * 0.08));
        }

        if (rec.hardAuraRing) {
          const p = 1.0 + Math.sin(state.elapsedSec * 9.5 + e.uid) * 0.14;
          rec.hardAuraRing.scale.setScalar(p);
          rec.hardAuraRing.material.opacity = 0.72 + Math.sin(state.elapsedSec * 12) * 0.2;
        }
        if (rec.hardAuraShell) {
          rec.hardAuraShell.rotation.y += dtRender * 2.2;
          rec.hardAuraShell.material.opacity = 0.18 + Math.sin(state.elapsedSec * 10 + e.uid) * 0.09;
        }
        if (rec.shieldBubble) {
          const shOn = (e.shieldTimer || 0) > 0;
          rec.shieldBubble.visible = shOn;
          if (shOn) {
            rec.shieldBubble.rotation.y += dtRender * 2.4;
            rec.shieldBubble.scale.setScalar(1.0 + Math.sin(state.elapsedSec * 14) * 0.05);
          }
        }

        if (!e.alive) {
          const koRatio = Math.max(0, e.koTimer / 0.35);
          rec.group.scale.set(1 + (1 - koRatio) * 0.85, Math.max(0.05, koRatio * 1.15), 1 + (1 - koRatio) * 0.85);
          rec.teleRing.visible = false;
          if (rec.dashLine) rec.dashLine.visible = false;
          continue;
        }

        rec.group.scale.setScalar(e.hitFlashTimer > 0 ? 1.14 : 1.0);
        if (rec.rig) {
          Models.animateCharacterRig(rec.rig, {
            time: state.elapsedSec + e.uid,
            walkDist: state.elapsedSec * (Math.hypot(e.vx, e.vz) > 0.2 ? 3.8 : 0),
            isMoving: Math.hypot(e.vx, e.vz) > 0.2,
            attackAnimTimer: e.attackAnimTimer,
            attackStyle: e.typeId === 'boss_rusty_rose' ? 'hammer_cleave' : 'egg_rocket',
            isBoss: true,
          });
        } else if (rec.mesh) {
          const spinPart = rec.mesh.getObjectByName('spinPart');
          if (spinPart) {
            if (e.typeId === 'boss_ss_galesentinel' || e.typeId === 'boss_ef_dreadwalker') spinPart.rotation.y += dtRender * 6;
            else spinPart.rotation.x += dtRender * 12;
          }
          const hoverPart = rec.mesh.getObjectByName('hoverPart');
          if (hoverPart) hoverPart.position.y = 0.92 + Math.sin(state.elapsedSec * 5.2 + e.uid) * 0.14;
          const wL = rec.mesh.getObjectByName('wingL');
          const wR = rec.mesh.getObjectByName('wingR');
          if (wL && wR) {
            const fl = Math.sin(state.elapsedSec * 28 + e.uid) * 0.45;
            wL.rotation.z = 0.3 + fl;
            wR.rotation.z = -0.3 - fl;
          }
          // Full Badnik & custom mini-boss limb animation (claws, piston fists, legs, lance!)
          const limbL = rec.mesh.getObjectByName('limbL');
          const limbR = rec.mesh.getObjectByName('limbR');
          if (limbL && limbR) {
            const atkSwing = e.attackAnimTimer > 0 ? Math.sin(e.attackAnimTimer * 18) * 0.65 : 0;
            const sw = Math.sin(state.elapsedSec * 8.5 + e.uid) * 0.38;
            limbL.rotation.x = sw + atkSwing;
            limbR.rotation.x = -sw - atkSwing;
          }
          const legL0 = rec.mesh.getObjectByName('legL0');
          const legR0 = rec.mesh.getObjectByName('legR0');
          if (legL0 && legR0) {
            const stride = Math.sin(state.elapsedSec * 10 + e.uid) * 0.5;
            legL0.rotation.x = stride;
            legR0.rotation.x = -stride;
          }
          const lance = rec.mesh.getObjectByName('lancePart');
          if (lance) {
            lance.position.z = 0.58 + (e.attackAnimTimer > 0 ? 0.38 : Math.sin(state.elapsedSec * 6 + e.uid) * 0.08);
          }
        }

        // High-contrast pulsing telegraph danger ring & dash lane
        if (rec.dashLine) {
          if (e.telegraphTimer > 0 && e.telegraphKind === 'boss_dash') {
            rec.dashLine.visible = true;
            rec.dashLine.position.set(toRelX(e.x) + e.dashDirX * 4.2, 0.06, toRelZ(e.z) + e.dashDirZ * 4.2);
            rec.dashLine.rotation.z = -Math.atan2(e.dashDirX, e.dashDirZ) + Math.PI;
            rec.dashLine.material.opacity = 0.35 + Math.sin(state.elapsedSec * 28) * 0.2;
          } else {
            rec.dashLine.visible = false;
          }
        }
        if ((e.jumpTimer || 0) > 0) {
          const def = Rules.ENEMY_TYPES[e.typeId] || {};
          const rad = (def.slamRadius || 4.2) + 0.85;
          rec.teleRing.visible = true;
          rec.teleRing.position.set(toRelX(e.jumpTargetX), 0.08, toRelZ(e.jumpTargetZ));
          const progress = 1 - e.jumpTimer / (e.jumpDuration || 0.72);
          rec.teleRing.scale.setScalar(rad * (0.55 + progress * 0.45));
          rec.teleRing.material.color.set('#dc2626');
        } else if (e.telegraphTimer > 0 && (e.telegraphKind === 'boss_slam' || e.telegraphKind === 'boss_jump')) {
          const def = Rules.ENEMY_TYPES[e.typeId] || {};
          const rad = (def.slamRadius || 4.0) + (e.telegraphKind === 'boss_jump' ? 0.85 : 0);
          rec.teleRing.visible = true;
          rec.teleRing.position.set(toRelX(e.telegraphTargetX), 0.08, toRelZ(e.telegraphTargetZ));
          const pulse = 0.92 + Math.sin(state.elapsedSec * 24) * 0.1;
          rec.teleRing.scale.setScalar(rad * pulse);
          rec.teleRing.material.color.set(e.telegraphKind === 'boss_jump' ? '#dc2626' : '#ef4444');
        } else if (e.telegraphTimer > 0 && e.telegraphKind === 'charge') {
          rec.teleRing.visible = true;
          rec.teleRing.position.set(toRelX(e.x) + e.chargeDirX * 2.4, 0.08, toRelZ(e.z) + e.chargeDirZ * 2.4);
          rec.teleRing.scale.setScalar(1.5);
          rec.teleRing.material.color.set('#ef4444');
        } else if (e.telegraphTimer > 0 && e.telegraphKind === 'boss_shield') {
          rec.teleRing.visible = true;
          rec.teleRing.position.set(toRelX(e.x), 0.08, toRelZ(e.z));
          rec.teleRing.scale.setScalar(e.radius * 1.9);
          rec.teleRing.material.color.set('#e879f9');
        } else if (e.telegraphTimer > 0 && (e.telegraphKind === 'boss_barrage' || e.telegraphKind === 'ranged_shot')) {
          rec.teleRing.visible = true;
          rec.teleRing.position.set(toRelX(e.x), 0.08, toRelZ(e.z));
          rec.teleRing.scale.setScalar(e.isBoss ? 2.6 : 1.35);
          rec.teleRing.material.color.set('#ef4444');
        } else {
          rec.teleRing.visible = false;
        }
      }
      for (const [uid, rec] of enemyVisuals.entries()) {
        if (!activeEnemyUids.has(uid)) {
          if (rec.group) actorsGroup.remove(rec.group);
          if (rec.teleRing) fxGroup.remove(rec.teleRing);
          if (rec.dashLine) fxGroup.remove(rec.dashLine);
          enemyVisuals.delete(uid);
        }
      }

      // Pickups (wrapped relative to player!)
      const activePickups = new Set();
      for (const pk of layout.pickups) {
        activePickups.add(pk.uid);
        let mesh = pickupVisuals.get(pk.uid);
        if (!mesh) {
          mesh = Models.buildPickupMesh(pk.kind);
          actorsGroup.add(mesh);
          pickupVisuals.set(pk.uid, mesh);
        }
        mesh.position.set(toRelX(pk.x), Math.sin(state.elapsedSec * 4.5 + pk.uid) * 0.12, toRelZ(pk.z));
        mesh.rotation.y += dtRender * 3.4;
      }
      for (const [uid, mesh] of pickupVisuals.entries()) {
        if (!activePickups.has(uid)) {
          actorsGroup.remove(mesh);
          pickupVisuals.delete(uid);
        }
      }

      // 7 Chaos Emeralds (Sonic ONLY!)
      const activeEmeralds = new Set();
      if (state.chaosEmeraldPickups && state.chaosEmeraldPickups.length > 0) {
        for (const em of state.chaosEmeraldPickups) {
          activeEmeralds.add(em.uid);
          let mesh = emeraldVisuals.get(em.uid);
          if (!mesh) {
            mesh = Models.buildEmeraldMesh(em.colorHex);
            actorsGroup.add(mesh);
            emeraldVisuals.set(em.uid, mesh);
          }
          mesh.position.set(toRelX(em.x), 0, toRelZ(em.z));
          const gemCore = mesh.getObjectByName('gemCore');
          if (gemCore) {
            gemCore.position.y = 0.92 + Math.sin(state.elapsedSec * 4.5 + em.uid) * 0.24;
            gemCore.rotation.y += dtRender * 2.8;
          }
        }
      }
      for (const [uid, mesh] of emeraldVisuals.entries()) {
        if (!activeEmeralds.has(uid)) {
          actorsGroup.remove(mesh);
          emeraldVisuals.delete(uid);
        }
      }

      // Funny 1s bouncing scattered gold rings pool
      const sRings = state.scatteredRings || [];
      for (let i = 0; i < scatteredRingPool.length; i++) {
        const m = scatteredRingPool[i];
        if (i < sRings.length) {
          const sr = sRings[i];
          m.visible = true;
          m.position.set(toRelX(sr.x), sr.y, toRelZ(sr.z));
          m.rotation.y += dtRender * 12;
          m.rotation.x += dtRender * 7;
        } else {
          m.visible = false;
        }
      }

      // Player Projectiles (color-matched to each hero, immediately removed if leaving screen!)
      const activeProj = new Set();
      for (const pr of state.projectiles) {
        const px = toRelX(pr.x);
        const pz = toRelZ(pr.z);
        _v3.set(px, 0.9, pz).project(camera);
        if (pr.exitedScreen || _v3.z < -1 || _v3.z > 1 || Math.abs(_v3.x) > 1.05 || Math.abs(_v3.y) > 1.05) {
          pr.exitedScreen = true;
          continue;
        }
        activeProj.add(pr.uid);
        let mesh = projVisuals.get(pr.uid);
        if (!mesh) {
          const isRocket = pr.style === 'egg_rocket';
          const col = pr.color || '#38bdf8';
          const grp = new THREE.Group();
          const outer = new THREE.Mesh(
            isRocket ? new THREE.ConeGeometry(0.28, 0.85, 8) : new THREE.SphereGeometry(0.32, 10, 8),
            new THREE.MeshBasicMaterial({ color: col })
          );
          if (isRocket) outer.rotation.x = Math.PI / 2;
          grp.add(outer);
          const inner = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 8, 6),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
          );
          grp.add(inner);
          mesh = grp;
          fxGroup.add(mesh);
          projVisuals.set(pr.uid, mesh);
        }
        mesh.position.set(px, 0.9, pz);
        mesh.rotation.y = Math.atan2(pr.vx, pr.vz);
      }
      for (const [uid, mesh] of projVisuals.entries()) {
        if (!activeProj.has(uid)) {
          fxGroup.remove(mesh);
          projVisuals.delete(uid);
        }
      }

      // Diverse Animated Bullet-Hell Enemy Projectiles (culled permanently once off-screen!)
      const activeEProj = new Set();
      for (const ep of state.enemyProjectiles) {
        const erx = toRelX(ep.x);
        const erz = toRelZ(ep.z);
        _v3.set(erx, 0.88, erz).project(camera);
        if (ep.exitedScreen || _v3.z < -1 || _v3.z > 1 || Math.abs(_v3.x) > 1.05 || Math.abs(_v3.y) > 1.05) {
          ep.exitedScreen = true;
          continue;
        }
        activeEProj.add(ep.uid);
        let rec = eProjVisuals.get(ep.uid);
        if (!rec) {
          const st = ep.style || 'orb';
          const r = ep.radius || 0.36;
          const grp = new THREE.Group();
          const col = ep.color || '#f43f5e';
          const rim = new THREE.Mesh(
            new THREE.RingGeometry(r * 0.92, r * 1.48, 16),
            new THREE.MeshBasicMaterial({ color: st === 'frost' ? 0x0c4a6e : 0x0f172a, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
          );
          rim.rotation.x = -Math.PI / 2;
          rim.position.y = -0.35;
          grp.add(rim);

          let outerGeo;
          if (st === 'rocket' || st === 'missile') {
            outerGeo = new THREE.ConeGeometry(r * 0.85, r * 2.7, 8);
          } else if (st === 'laser') {
            outerGeo = new THREE.CylinderGeometry(r * 0.36, r * 0.36, r * 4.4, 8);
          } else if (st === 'frost') {
            outerGeo = new THREE.OctahedronGeometry(r * 1.25, 0);
          } else if (st === 'heart_blade') {
            outerGeo = new THREE.TorusGeometry(r * 0.9, r * 0.28, 6, 12);
          } else {
            outerGeo = new THREE.SphereGeometry(r * 1.12, 10, 8);
          }
          const outer = new THREE.Mesh(outerGeo, new THREE.MeshBasicMaterial({ color: col }));
          if (st === 'rocket' || st === 'missile' || st === 'laser') outer.rotation.x = Math.PI / 2;
          if (st === 'heart_blade') outer.rotation.x = Math.PI / 2;
          grp.add(outer);

          if (st === 'rocket' || st === 'missile') {
            const flame = new THREE.Mesh(
              new THREE.ConeGeometry(r * 0.55, r * 1.35, 6),
              new THREE.MeshBasicMaterial({ color: 0xfde047 })
            );
            flame.rotation.x = -Math.PI / 2;
            flame.position.z = -r * 1.7;
            grp.add(flame);
          } else if (st !== 'laser') {
            const core = new THREE.Mesh(
              new THREE.SphereGeometry(r * 0.58, 8, 6),
              new THREE.MeshBasicMaterial({ color: 0xffffff })
            );
            grp.add(core);
          }

          let trailLine = null;
          if (ep.hasTrail) {
            const maxPts = 8;
            const tGeo = new THREE.BufferGeometry();
            tGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPts * 3), 3));
            tGeo.setDrawRange(0, 0);
            trailLine = new THREE.Line(
              tGeo,
              new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.72 })
            );
            fxGroup.add(trailLine);
          }
          fxGroup.add(grp);
          rec = { grp, outer, trailLine, style: st };
          eProjVisuals.set(ep.uid, rec);
        }
        const rx = toRelX(ep.x);
        const rz = toRelZ(ep.z);
        rec.grp.position.set(rx, 0.88, rz);
        if (rec.style === 'rocket' || rec.style === 'missile' || rec.style === 'laser') {
          rec.grp.rotation.y = Math.atan2(ep.vx, ep.vz);
        } else if (rec.style === 'frost' || rec.style === 'heart_blade') {
          rec.outer.rotation.y += dtRender * 8.5;
          rec.outer.rotation.z += dtRender * 5.2;
        }
        if (rec.trailLine && Array.isArray(ep.trail) && ep.trail.length > 0) {
          const arr = rec.trailLine.geometry.attributes.position.array;
          let count = 0;
          for (let k = 0; k < Math.min(7, ep.trail.length); k++) {
            const pt = ep.trail[k];
            const trX = rx + Rules.wrapDelta(pt.x, ep.x, half);
            const trZ = rz + Rules.wrapDelta(pt.z, ep.z, half);
            arr[count * 3] = trX;
            arr[count * 3 + 1] = 0.88;
            arr[count * 3 + 2] = trZ;
            count++;
          }
          arr[count * 3] = rx;
          arr[count * 3 + 1] = 0.88;
          arr[count * 3 + 2] = rz;
          count++;
          rec.trailLine.geometry.attributes.position.needsUpdate = true;
          rec.trailLine.geometry.setDrawRange(0, count);
        }
      }
      for (const [uid, rec] of eProjVisuals.entries()) {
        if (!activeEProj.has(uid)) {
          if (rec.grp) fxGroup.remove(rec.grp);
          else fxGroup.remove(rec);
          if (rec.trailLine) fxGroup.remove(rec.trailLine);
          eProjVisuals.delete(uid);
        }
      }

      // Update Portal glow & position when unlocked
      if (portalVisual) {
        portalVisual.grp.visible = Boolean(layout.portalUnlocked);
        portalVisual.grp.position.set(toRelX(layout.portalPos.x), 0, toRelZ(layout.portalPos.z));
        if (layout.portalUnlocked) {
          portalVisual.ring.rotation.z += dtRender * 2.8;
        }
      }

      // Process Simulation Events for Juice (Explosions + Particles + Minimal Icon/Number Popups for little kids!)
      if (state.events && state.events.length > 0) {
        for (const ev of state.events) {
          if (ev.type === 'damageEnemy') {
            const rx = toRelX(ev.x);
            const rz = toRelZ(ev.z);
            spawnParticles(rx, 0.85, rz, ev.isSuperKo ? 0xfde047 : ev.isChain ? 0x22d3ee : 0xfacc15, ev.isBoss ? 14 : 6, 4.2);
            spawnPopup(
              rx,
              1.5,
              rz,
              ev.isSuperKo ? '★!' : `-${ev.dmg}`,
              ev.isSuperKo ? '#fde047' : ev.isChain ? '#38bdf8' : '#fef08a',
              ev.isBoss || ev.isSuperKo
            );
          } else if (ev.type === 'enemyKo') {
            const rx = toRelX(ev.x);
            const rz = toRelZ(ev.z);
            spawnExplosionFx(rx, rz, ev.isBoss, ev.isElite);
            spawnPopup(rx, ev.isBoss ? 2.5 : 1.85, rz, ev.isBoss ? '👑!' : '💥', ev.isBoss ? '#fde047' : '#fb923c', true);
          } else if (ev.type === 'heal') {
            const rx = toRelX(ev.x);
            const rz = toRelZ(ev.z);
            spawnParticles(rx, 0.8, rz, 0x4ade80, 14, 3.6);
            spawnPopup(rx, 1.7, rz, `❤️+${ev.amount}`, '#4ade80', true);
          } else if (ev.type === 'levelUp') {
            const rx = toRelX(ev.x);
            const rz = toRelZ(ev.z);
            spawnExplosionFx(rx, rz, false, true);
            spawnPopup(rx, 2.3, rz, `⭐${ev.level}`, '#facc15', true);
          } else if (ev.type === 'pickupRing') {
            spawnPopup(toRelX(ev.x), 1.3, toRelZ(ev.z), '🪙+1', '#facc15', false);
          } else if (ev.type === 'ringScatter') {
            const rx = toRelX(ev.x);
            const rz = toRelZ(ev.z);
            spawnParticles(rx, 1.1, rz, 0xfacc15, 24, 7.5);
            spawnPopup(rx, 2.2, rz, `-${ev.lostCount}`, '#fde047', true);
          } else if (ev.type === 'emeraldPickup') {
            const rx = toRelX(ev.x);
            const rz = toRelZ(ev.z);
            spawnExplosionFx(rx, rz, false, true);
            spawnPopup(rx, 2.1, rz, `💎${ev.count}/7`, ev.colorHex, true);
          } else if (ev.type === 'superSonicStart') {
            spawnExplosionFx(toRelX(ev.x), toRelZ(ev.z), true, true);
            spawnPopup(toRelX(ev.x), 2.6, toRelZ(ev.z), '⚡★!', '#fde047', true);
          } else if (ev.type === 'bossSpawned') {
            spawnExplosionFx(toRelX(ev.x), toRelZ(ev.z), true, true);
            spawnPopup(toRelX(ev.x), 2.7, toRelZ(ev.z), `👑 ${ev.orderIndex || 1}/${ev.total || 5}`, '#f87171', true);
          } else if (ev.type === 'bossShield') {
            spawnPopup(toRelX(ev.x), 2.6, toRelZ(ev.z), '🛡️', '#e879f9', true);
          } else if (ev.type === 'bossShieldBlock') {
            spawnPopup(toRelX(ev.x), 2.2, toRelZ(ev.z), '🛡️', '#f0abfc', false);
          } else if (ev.type === 'projectileReflected') {
            spawnPopup(toRelX(ev.x), 2.0, toRelZ(ev.z), '↩️', '#e879f9', true);
          } else if (ev.type === 'bossJump') {
            spawnPopup(toRelX(ev.x), 2.6, toRelZ(ev.z), '⬆️!', '#ef4444', true);
          } else if (ev.type === 'bossDash') {
            spawnPopup(toRelX(ev.x), 2.5, toRelZ(ev.z), '💨!', '#f87171', true);
          } else if (ev.type === 'pickupHeart') {
            spawnPopup(toRelX(ev.x), 1.3, toRelZ(ev.z), `❤️+${ev.value}`, '#fb7185', false);
          } else if (ev.type === 'pickupPotion') {
            spawnPopup(toRelX(ev.x), 1.6, toRelZ(ev.z), ev.kind === 'frenzy' ? '⚡!' : '🔥!', '#38bdf8', true);
          } else if (ev.type === 'enrageTick') {
            spawnPopup(state.player.x, 2.7, state.player.z, `😡+${ev.multPct}%`, '#ef4444', true);
          } else if (ev.type === 'playerSlowed') {
            spawnPopup(state.player.x, 2.1, state.player.z, '❄️', '#38bdf8', true);
          }
        }
      }

      // Update Cartoon Explosion Rings & Puff Swells
      for (let i = explosions.length - 1; i >= 0; i--) {
        const ex = explosions[i];
        ex.life -= dtRender;
        if (ex.life <= 0) {
          fxGroup.remove(ex.ring);
          fxGroup.remove(ex.puff);
          explosions.splice(i, 1);
          continue;
        }
        const prog = 1 - ex.life / ex.maxLife;
        const sc = 0.4 + prog * ex.maxScale;
        ex.ring.scale.setScalar(sc);
        ex.ring.material.opacity = Math.max(0, (1 - prog) * 0.92);
        ex.puff.scale.setScalar(0.6 + prog * (ex.maxScale * 0.36));
        ex.puff.material.opacity = Math.max(0, (1 - prog * 1.15) * 0.85);
      }

      // Update Particles
      for (let i = 0; i < PARTICLE_CAP; i++) {
        const p = particles[i];
        if (!p.active) {
          _v3.set(0, -100, 0);
          _s.set(0.001, 0.001, 0.001);
          _q.identity();
          _m4.compose(_v3, _q, _s);
          particleMesh.setMatrixAt(i, _m4);
          continue;
        }
        p.life -= dtRender;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy -= 12.5 * dtRender;
        p.x += p.vx * dtRender;
        p.y = Math.max(0.05, p.y + p.vy * dtRender);
        p.z += p.vz * dtRender;
        const sc = p.scale * (p.life / p.maxLife);
        _v3.set(p.x, p.y, p.z);
        _s.set(sc, sc, sc);
        _q.identity();
        _m4.compose(_v3, _q, _s);
        particleMesh.setMatrixAt(i, _m4);
      }
      particleMesh.instanceMatrix.needsUpdate = true;

      // Update Lightning Arcs visuals
      while (arcVisuals.length > state.lightningArcs.length) {
        const line = arcVisuals.pop();
        fxGroup.remove(line);
      }
      state.lightningArcs.forEach((arc, idx) => {
        let line = arcVisuals[idx];
        const x1 = toRelX(arc.x1);
        const z1 = toRelZ(arc.z1);
        const x2 = x1 + (arc.x2 - arc.x1);
        const z2 = z1 + (arc.z2 - arc.z1);
        if (!line) {
          const geo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(x1, 0.9, z1),
            new THREE.Vector3((x1 + x2) * 0.5, 1.5, (z1 + z2) * 0.5),
            new THREE.Vector3(x2, 0.9, z2),
          ]);
          line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
          fxGroup.add(line);
          arcVisuals.push(line);
        } else {
          const pos = line.geometry.attributes.position;
          pos.setXYZ(0, x1, 0.9, z1);
          pos.setXYZ(1, (x1 + x2) * 0.5, 1.4 + Math.random() * 0.4, (z1 + z2) * 0.5);
          pos.setXYZ(2, x2, 0.9, z2);
          pos.needsUpdate = true;
        }
      });

      // Exact Attack Hitbox Visuals: directional cone wedge ONLY for melee attacks (NO full 360° circle!)
      while (aoeVisuals.length > state.aoeEffects.length) {
        const grp = aoeVisuals.pop();
        fxGroup.remove(grp);
      }
      state.aoeEffects.forEach((fx, idx) => {
        let grp = aoeVisuals[idx];
        if (!grp) {
          grp = new THREE.Group();
          const disc = new THREE.Mesh(
            new THREE.RingGeometry(0.42, 1.0, 28),
            new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false })
          );
          disc.rotation.x = -Math.PI / 2;
          disc.name = 'waveRing';
          grp.add(disc);

          // Exact directional sector group oriented around local +Z
          const sectorGrp = new THREE.Group();
          sectorGrp.name = 'sectorGrp';
          const fillGeo = new THREE.CircleGeometry(1, 24, -0.95, 1.9);
          const wedgeFill = new THREE.Mesh(
            fillGeo,
            new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.36, depthWrite: false })
          );
          wedgeFill.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
          wedgeFill.position.y = 0.03;
          wedgeFill.name = 'wedgeFill';
          sectorGrp.add(wedgeFill);

          const rimGeo = new THREE.RingGeometry(0.84, 1.0, 24, 1, -0.95, 1.9);
          const wedgeRim = new THREE.Mesh(
            rimGeo,
            new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.94, depthWrite: false })
          );
          wedgeRim.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
          wedgeRim.position.y = 0.06;
          wedgeRim.name = 'wedgeRim';
          sectorGrp.add(wedgeRim);

          grp.add(sectorGrp);
          grp.userData.halfAngleKey = 95;
          fxGroup.add(grp);
          aoeVisuals.push(grp);
        }
        const waveRing = grp.getObjectByName('waveRing');
        const sectorGrp = grp.getObjectByName('sectorGrp');
        const wedgeFill = grp.getObjectByName('wedgeFill');
        const wedgeRim = grp.getObjectByName('wedgeRim');
        const maxT = fx.maxTimer || 0.28;
        const prog = 1 - Math.max(0, fx.timer / maxT);
        const rx = toRelX(fx.x);
        const rz = toRelZ(fx.z);
        grp.position.set(rx, 0.14, rz);
        const isCone =
          fx.kind === 'melee_cone' ||
          fx.kind === 'punch_wave' ||
          fx.kind === 'attack_wave' ||
          fx.kind === 'enemy_melee';

        if (isCone) {
          const ha = Math.max(0.25, Math.min(Math.PI, fx.halfAngle || 0.95));
          const haKey = Math.round(ha * 100);
          if (grp.userData.halfAngleKey !== haKey && wedgeFill && wedgeRim) {
            wedgeFill.geometry.dispose();
            wedgeRim.geometry.dispose();
            wedgeFill.geometry = new THREE.CircleGeometry(1, 24, -ha, ha * 2);
            wedgeRim.geometry = new THREE.RingGeometry(0.84, 1.0, 24, 1, -ha, ha * 2);
            grp.userData.halfAngleKey = haKey;
          }
          // Scale precisely to exact physical hit radius (slight snap-out pop without exceeding real reach)
          const scaleNow = fx.radius * (0.76 + Math.min(1, prog * 2.2) * 0.24);
          grp.scale.setScalar(scaleNow);
          if (waveRing) waveRing.visible = false;
          if (sectorGrp) {
            sectorGrp.visible = true;
            sectorGrp.rotation.y = fx.angle || 0;
          }
          if (wedgeFill) {
            wedgeFill.material.color.set(fx.color || '#facc15');
            wedgeFill.material.opacity = Math.max(0, (1 - prog) * 0.42);
          }
          if (wedgeRim) {
            wedgeRim.material.color.set(fx.color || '#facc15');
            wedgeRim.material.opacity = Math.max(0, (1 - prog) * 0.96);
          }
        } else {
          // True 360° AoE (boss_slam, big_slam, explosion)
          const scaleNow = fx.radius * (0.62 + prog * 0.48);
          grp.scale.setScalar(scaleNow);
          if (sectorGrp) sectorGrp.visible = false;
          if (waveRing) {
            waveRing.visible = true;
            waveRing.material.color.set(fx.color || '#facc15');
            waveRing.material.opacity = Math.max(0, (1 - prog) * 0.8);
          }
        }
      });

      // 100% Zoomed-Out Follow Camera + Trauma Shake (huge sightline for bullet-hell dodging!)
      const dampFactor = 1 - Math.exp(-8.5 * dtRender);
      const shake = (state.cameraTrauma || 0) * (state.cameraTrauma || 0) * 0.55;
      const sx = shake > 0.005 ? (Math.random() - 0.5) * shake : 0;
      const sz = shake > 0.005 ? (Math.random() - 0.5) * shake : 0;

      const targetCamX = state.player.x + sx;
      const targetCamZ = state.player.z + 22.4 + sz;
      const targetCamY = 27.6;
      camera.position.x += (targetCamX - camera.position.x) * dampFactor;
      camera.position.y += (targetCamY - camera.position.y) * dampFactor;
      camera.position.z += (targetCamZ - camera.position.z) * dampFactor;
      camera.lookAt(state.player.x * 0.78 + camera.position.x * 0.22, 0.4, state.player.z - 1.5);
      camera.updateMatrixWorld();

      // Determine whether any living enemy is visible inside camera viewport; if none, point arrow to nearest
      let anyVisible = false;
      let nearestDist = Infinity;
      let nearestDx = 0;
      let nearestDz = 0;
      let hasLivingEnemy = false;
      for (const e of layout.enemies) {
        if (!e.alive) continue;
        hasLivingEnemy = true;
        const dx = Rules.wrapDelta(e.x, state.player.x, half);
        const dz = Rules.wrapDelta(e.z, state.player.z, half);
        const dist = Math.hypot(dx, dz);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestDx = dx;
          nearestDz = dz;
        }
        _v3.set(state.player.x + dx, 0.9, state.player.z + dz).project(camera);
        if (_v3.z >= -1 && _v3.z <= 1 && Math.abs(_v3.x) <= 0.96 && Math.abs(_v3.y) <= 0.96) {
          anyVisible = true;
        }
      }
      if (hasLivingEnemy && !anyVisible) {
        // Compute screen-space angle by projecting a short offset toward nearest enemy so perspective matches
        _v3.set(state.player.x + nearestDx * 0.1, 0.9, state.player.z + nearestDz * 0.1).project(camera);
        const pCenter = new THREE.Vector3(state.player.x, 0.9, state.player.z).project(camera);
        const sdx = _v3.x - pCenter.x;
        const sdy = -( _v3.y - pCenter.y );
        lastEnemyArrow = {
          visible: true,
          angleRad: Math.hypot(sdx, sdy) > 1e-4 ? Math.atan2(sdy, sdx) : Math.atan2(nearestDz, nearestDx),
          dist: Math.round(nearestDist),
        };
      } else {
        lastEnemyArrow = { visible: false, angleRad: 0, dist: 0 };
      }

      // Compute Exit Goal Ring off-screen directional arrow when unlocked and NOT visible in camera viewport!
      if (layout.portalUnlocked && layout.portalPos) {
        const pdx = Rules.wrapDelta(layout.portalPos.x, state.player.x, half);
        const pdz = Rules.wrapDelta(layout.portalPos.z, state.player.z, half);
        const pDist = Math.hypot(pdx, pdz);
        _v3.set(state.player.x + pdx, 2.0, state.player.z + pdz).project(camera);
        const portalVisible =
          _v3.z >= -1 && _v3.z <= 1 && Math.abs(_v3.x) <= 0.94 && Math.abs(_v3.y) <= 0.94;
        if (!portalVisible) {
          _v3.set(state.player.x + pdx * 0.1, 1.5, state.player.z + pdz * 0.1).project(camera);
          const pCenter = new THREE.Vector3(state.player.x, 1.5, state.player.z).project(camera);
          const sdx = _v3.x - pCenter.x;
          const sdy = -(_v3.y - pCenter.y);
          lastPortalArrow = {
            visible: true,
            angleRad: Math.hypot(sdx, sdy) > 1e-4 ? Math.atan2(sdy, sdx) : Math.atan2(pdz, pdx),
            dist: Math.round(pDist),
          };
        } else {
          lastPortalArrow = { visible: false, angleRad: 0, dist: 0 };
        }
      } else {
        lastPortalArrow = { visible: false, angleRad: 0, dist: 0 };
      }

      // Keep directional keyLight centered on player for crisp shadows everywhere in the 120x120 world
      keyLight.position.set(state.player.x + 16, 36, state.player.z + 20);
      keyLight.target.position.set(state.player.x, 0, state.player.z);
      keyLight.target.updateMatrixWorld();

      // Update projected screen-space popups
      const rect = canvasEl.getBoundingClientRect();
      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.life -= dtRender;
        pop.y += dtRender * 1.45;
        if (pop.life <= 0) {
          pop.el.remove();
          popups.splice(i, 1);
          continue;
        }
        _v3.set(pop.x, pop.y, pop.z).project(camera);
        if (_v3.z < -1 || _v3.z > 1) {
          pop.el.style.opacity = '0';
          continue;
        }
        const px = (_v3.x * 0.5 + 0.5) * rect.width;
        const py = (-_v3.y * 0.5 + 0.5) * rect.height;
        pop.el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
        pop.el.style.opacity = Math.min(1, pop.life / (pop.maxLife * 0.35)).toFixed(2);
      }
    }

    function resize() {
      const rect = canvasEl.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width || window.innerWidth));
      const h = Math.max(240, Math.round(rect.height || window.innerHeight));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function renderFrame() {
      renderer.render(scene, camera);
    }

    function scheduleNext(cb) {
      if (!isSoftwareGl) {
        return requestAnimationFrame(cb);
      }
      const gl = renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        return window.setTimeout(cb, 80);
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          window.setTimeout(cb, 80);
        }
      };
      return window.setTimeout(poll, 6);
    }

    resize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(resize);
      ro.observe(canvasEl);
    }

    function getProjectileCullBounds(playerX, playerZ) {
      const planeY = 0.88;
      let minDx = Infinity;
      let maxDx = -Infinity;
      let minDz = Infinity;
      let maxDz = -Infinity;
      const ndcCorners = [
        [-1.05, -1.05],
        [1.05, -1.05],
        [-1.05, 1.05],
        [1.05, 1.05],
      ];
      const rayDir = new THREE.Vector3();
      for (const [nx, ny] of ndcCorners) {
        rayDir.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
        if (Math.abs(rayDir.y) > 1e-4) {
          const t = (planeY - camera.position.y) / rayDir.y;
          if (t > 0 && t < 160) {
            const hx = camera.position.x + rayDir.x * t - playerX;
            const hz = camera.position.z + rayDir.z * t - playerZ;
            if (hx < minDx) minDx = hx;
            if (hx > maxDx) maxDx = hx;
            if (hz < minDz) minDz = hz;
            if (hz > maxDz) maxDz = hz;
          }
        }
      }
      if (!Number.isFinite(minDx) || !Number.isFinite(maxDx)) {
        return { minDx: -20, maxDx: 20, minDz: -16, maxDz: 13 };
      }
      return {
        minDx: Math.max(-42, minDx),
        maxDx: Math.min(42, maxDx),
        minDz: Math.max(-42, minDz),
        maxDz: Math.min(42, maxDz),
      };
    }

    return {
      isSoftwareGl,
      sync,
      renderFrame,
      scheduleNext,
      resize,
      getProjectileCullBounds,
      getEnemyArrow: () => lastEnemyArrow,
      getPortalArrow: () => lastPortalArrow,
    };
  }

  root.SonicGauntletScene = {
    createHeroShowcase,
    createDungeonScene,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

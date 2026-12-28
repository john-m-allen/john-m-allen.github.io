/* Chao Play — Interactive UI Overlays (Cups 4x8, Storage Bin Delivery, Doctor Clinic w/ Anim Unlocks & 3D Thumbnails, Welcome 3D Close-Up, Forced Learning Games) */
(function (root) {
  'use strict';

  var Catalog = root.ChaoPlayCatalog;
  var Economy = root.ChaoPlayEconomy;
  var Addition = root.ChaoPlayAddition;
  var TraceLetter = root.ChaoPlayTraceLetter;
  var Puzzles = root.ChaoPlayPuzzles;
  var Competitions = root.ChaoPlayCompetitions;
  var Shop = root.ChaoPlayShop;
  var ModelLoader = root.ChaoPlayModelLoader;
  var RaceScene = root.ChaoPlayRaceScene;
  var MiniScene = root.ChaoPlayMiniScene;
  var Icons = root.ChaoPlayIcons;
  var Audio = root.ChaoPlayAudio;

  function renderConfetti(host) {
    var box = document.createElement('div');
    box.className = 'cp-confetti-layer';
    var colors = ['#ffd54f', '#ec407a', '#4fc3f7', '#66bb6a', '#ab47bc', '#ff7043'];
    for (var i = 0; i < 24; i++) {
      var piece = document.createElement('span');
      piece.className = 'cp-confetti-bit';
      piece.style.left = (8 + Math.random() * 84) + '%';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.25) + 's';
      piece.style.transform = 'rotate(' + Math.floor(Math.random() * 360) + 'deg)';
      box.appendChild(piece);
    }
    host.appendChild(box);
    window.setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1400);
  }

  function getActiveChao(save) {
    return save.chao.find(function (c) { return c.id === save.selectedChaoId; }) || save.chao[0];
  }

  function getActiveHelperName(save) {
    var h = save.activeHelperId
      ? (Catalog.HELPERS || []).find(function (x) { return x.id === save.activeHelperId; })
      : null;
    return h ? h.name : 'Helper';
  }

  function chaoThumbHtml(chao, size) {
    var sz = size || 32;
    var url = (ModelLoader && ModelLoader.renderChaoSnapshotDataUrl)
      ? ModelLoader.renderChaoSnapshotDataUrl(chao)
      : '';
    if (url) {
      return '<img class="cp-chao-thumb" src="' + url + '" alt="' + chao.name + '" width="' + sz + '" height="' + sz + '" draggable="false" />';
    }
    var cd = Catalog.resolveColorData ? Catalog.resolveColorData(chao) : (Catalog.CHAO_COLORS[chao.colorId] || Catalog.CHAO_COLORS.classic);
    return Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, sz, cd.tieDyePattern);
  }

  function getJobBadgeLabel(jobId) {
    if (!jobId) return 'Play Time!';
    var job = Catalog.JOBS.find(function (j) { return j.id === jobId; });
    return job ? job.name : 'Play Time!';
  }

  function getStorageItemLabel(kind, itemId) {
    if (kind === 'fruit' && (Catalog.FRUITS[itemId] || (Catalog.BONUS_TREE_FRUITS && Catalog.BONUS_TREE_FRUITS[itemId]))) {
      return (Catalog.FRUITS[itemId] || Catalog.BONUS_TREE_FRUITS[itemId]).name;
    }
    if (kind === 'animal' && Catalog.ANIMALS[itemId]) return Catalog.ANIMALS[itemId].name;
    if (kind === 'drive' && Catalog.STAT_META[itemId]) return Catalog.STAT_META[itemId].label + ' Drive';
    if (kind === 'hat' && Catalog.HATS[itemId]) return Catalog.HATS[itemId].name;
    return 'Item';
  }

  var KNOWN_ANIMAL_PNGS = {
    dolphin: true, otter: true, frog: true, mermaid: true,
    mole: true, beetle: true, gopher: true, dragon: true,
    cheetah: true, pony: true, husky: true, rainbow_unicorn: true,
    eagle: true, duck: true, cardinal: true, phoenix: true,
    penguin: true, seal: true, bear: true, bunny: true, peacock: true, boar: true,
  };

  function getClassPhotoHtml(classId, sz, clsName) {
    var def = (Catalog.CLASS_MAP && Catalog.CLASS_MAP[classId]) || { id: classId, name: classId };
    var s = sz || 68;
    return '<img class="' + (clsName || 'cp-class-photo') + '" src="./public/classes/' + classId + '.png" alt="' + (def.name || classId) + '" width="' + s + '" height="' + s + '" draggable="false" />';
  }

  function getStorageItemIcon(kind, itemId, sz) {
    var s = sz || 42;
    if (kind === 'animal') {
      if (!KNOWN_ANIMAL_PNGS[itemId]) {
        return Icons.animal(itemId, s);
      }
      var labelA = getStorageItemLabel(kind, itemId);
      var fbUrl = Icons.animalDataUrl ? Icons.animalDataUrl(itemId, s) : '';
      return '<img class="cp-bin-item-img" src="./public/items/animal_' + itemId + '.png" data-fallback="' + fbUrl + '" onerror="this.onerror=null;if(this.dataset.fallback)this.src=this.dataset.fallback;" alt="' + labelA + '" width="' + s + '" height="' + s + '" draggable="false" />';
    }
    if (kind === 'fruit') {
      var labelF = getStorageItemLabel(kind, itemId);
      if (itemId === 'peach' || itemId === 'orange' || itemId === 'heart_fruit') {
        return Icons.fruit(itemId, s);
      }
      var fruitFb = (Icons.svgToDataUrl && Icons.fruit) ? Icons.svgToDataUrl(Icons.fruit(itemId, s)) : '';
      return '<img class="cp-bin-item-img" src="./public/items/fruit_' + itemId + '.png" data-fallback="' + fruitFb + '" onerror="this.onerror=null;if(this.dataset.fallback)this.src=this.dataset.fallback;" alt="' + labelF + '" width="' + s + '" height="' + s + '" draggable="false" />';
    }
    if (kind === 'drive' || kind === 'hat') {
      var label = getStorageItemLabel(kind, itemId);
      return '<img class="cp-bin-item-img" src="./public/items/' + kind + '_' + itemId + '.png" alt="' + label + '" width="' + s + '" height="' + s + '" draggable="false" />';
    }
    return Icons.ui('star', s);
  }

  // ---- 1. Forced Random Learning Mini-Game w/ Live 3D Activity Window Above ----
  function renderLearningModal(body, mode, ctx, jobId) {
    var save = ctx.save;
    var activeChao = getActiveChao(save);
    var activeTab = mode || 'addition';

    body.innerHTML =
      '<div class="cp-learn-split">' +
      '<div class="cp-activity-wrap">' +
      '<div class="cp-activity-stage" id="cp-activity-stage" data-testid="activity-stage"></div>' +
      '<div class="cp-activity-badge">' + (activeChao ? activeChao.name : 'Chao') + ' - ' + getJobBadgeLabel(jobId) + '</div>' +
      '</div>' +
      '<div id="cp-learn-stage" class="cp-learn-stage" data-testid="learn-stage"></div>' +
      '</div>';

    var actMount = body.querySelector('#cp-activity-stage');
    var activity3d = null;
    try {
      if (MiniScene && MiniScene.createActivityScene && activeChao) {
        activity3d = MiniScene.createActivityScene(actMount, activeChao, jobId || null);
      }
    } catch (err) {
      console.warn('Activity 3D scene fallback:', err);
    }
    ctx.setCleanup(function () {
      if (activity3d) {
        activity3d.dispose();
        activity3d = null;
      }
    });

    var stage = body.querySelector('#cp-learn-stage');

    if (activeTab === 'addition') {
      var prob = Addition.generateAdditionProblem();
      var showHint = false;

      function paintAdd() {
        var hintHtml = '';
        if (showHint) {
          hintHtml = '<div class="cp-add-hint">';
          hintHtml += '<div class="cp-hint-group">';
          for (var i = 0; i < prob.a; i++) hintHtml += Icons.fruit(prob.hintFruit, 28);
          hintHtml += '</div><span class="cp-hint-plus">+</span><div class="cp-hint-group">';
          for (var j = 0; j < prob.b; j++) hintHtml += Icons.fruit(prob.hintFruit, 28);
          hintHtml += '</div></div>';
        }
        stage.innerHTML =
          '<div class="cp-eq-row">' +
          '<span class="cp-eq-num">' + prob.a + '</span>' +
          '<span class="cp-eq-op">+</span>' +
          '<span class="cp-eq-num">' + prob.b + '</span>' +
          '<span class="cp-eq-op">=</span>' +
          '<span class="cp-eq-box">?</span>' +
          '</div>' +
          '<button type="button" class="cp-btn cp-btn-soft cp-hint-btn" id="cp-toggle-hint">' +
          Icons.fruit(prob.hintFruit, 22) + '<span>' + (showHint ? 'Hide Hint' : 'Show Hint') + '</span></button>' +
          hintHtml +
          '<div class="cp-choice-row">' +
          prob.choices.map(function (c) {
            return '<button type="button" class="cp-choice-btn" data-val="' + c + '">' + c + '</button>';
          }).join('') +
          '</div>';

        stage.querySelector('#cp-toggle-hint').addEventListener('click', function () {
          Audio.playTap();
          showHint = !showHint;
          paintAdd();
        });

        stage.querySelectorAll('.cp-choice-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var val = Number(btn.getAttribute('data-val'));
            if (Addition.checkAdditionAnswer(prob, val)) {
              btn.classList.add('is-right');
              Audio.playChime();
              renderConfetti(body);
              window.setTimeout(function () { ctx.onExerciseComplete('addition', jobId || null); }, 650);
            } else {
              btn.classList.add('is-try');
              Audio.playGentleTry();
              showHint = true;
              window.setTimeout(paintAdd, 450);
            }
          });
        });
      }
      paintAdd();
      return;
    }

    if (activeTab === 'trace') {
      var letter = TraceLetter.pickNextLetter(save.learning.recentLetters);
      var session = TraceLetter.createTraceSession(letter);

      stage.innerHTML =
        '<div class="cp-trace-head">' +
        '<span class="cp-trace-letter-pill">' + letter + '</span>' +
        '<span class="cp-trace-prompt">Trace ' + letter + '</span>' +
        '<span class="cp-trace-step" id="cp-trace-step">1 / ' + session.strokes.length + '</span>' +
        '</div>' +
        '<div class="cp-trace-wrap" id="cp-trace-wrap">' +
        '<svg id="cp-trace-svg" class="cp-trace-svg" viewBox="0 0 100 100" aria-hidden="true"></svg>' +
        '<canvas id="cp-trace-canvas" class="cp-trace-canvas" width="320" height="320"></canvas>' +
        '</div>';

      var svg = stage.querySelector('#cp-trace-svg');
      var canvas = stage.querySelector('#cp-trace-canvas');
      var cctx = canvas.getContext('2d');
      var stepEl = stage.querySelector('#cp-trace-step');
      var drawing = false;
      var lastPt = null;

      function ptsToPath(pts) {
        return pts.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p[0] + ' ' + p[1]; }).join(' ');
      }

      function paintTraceGuide() {
        var out = '';
        session.strokes.forEach(function (st) {
          out += '<path d="' + ptsToPath(st.points) + '" fill="none" stroke="' + (st.done ? '#66bb6a' : '#cfd8dc') + '" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>';
        });
        var cur = session.strokes[session.currentStrokeIndex];
        if (cur) {
          out += '<path d="' + ptsToPath(cur.points) + '" fill="none" stroke="#0288d1" stroke-width="3.2" stroke-dasharray="4.5 4.5" stroke-linecap="round" stroke-linejoin="round"/>';
          var p0 = cur.points[0];
          var p1 = cur.points[Math.min(1, cur.points.length - 1)];
          var ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
          var ax = p0[0] + Math.cos(ang) * 14;
          var ay = p0[1] + Math.sin(ang) * 14;
          var arrowRot = ang * 180 / Math.PI;
          out += '<polygon points="4,0 -3,-3 -3,3" fill="#ff7043" transform="translate(' + ax + ',' + ay + ') rotate(' + arrowRot + ')"/>';
          out += '<circle cx="' + p0[0] + '" cy="' + p0[1] + '" r="6.2" fill="#ff7043" stroke="#ffffff" stroke-width="1.8"/>';
          out += '<text x="' + p0[0] + '" y="' + (p0[1] + 2.5) + '" text-anchor="middle" font-size="6.8" font-weight="900" fill="#ffffff">' + (session.currentStrokeIndex + 1) + '</text>';
        }
        svg.innerHTML = out;
        stepEl.textContent = session.completed
          ? 'Done!'
          : (session.currentStrokeIndex + 1) + ' / ' + session.strokes.length;
      }

      function toLocalNorm(e) {
        var rect = canvas.getBoundingClientRect();
        return {
          nx: ((e.clientX - rect.left) / rect.width) * 100,
          ny: ((e.clientY - rect.top) / rect.height) * 100,
          cx: ((e.clientX - rect.left) / rect.width) * canvas.width,
          cy: ((e.clientY - rect.top) / rect.height) * canvas.height,
        };
      }

      function handleTraceInput(e) {
        if (!drawing || session.completed) return;
        e.preventDefault();
        var pt = toLocalNorm(e);
        if (lastPt) {
          cctx.strokeStyle = '#ff6f91';
          cctx.lineWidth = 22;
          cctx.lineCap = 'round';
          cctx.lineJoin = 'round';
          cctx.beginPath();
          cctx.moveTo(lastPt.cx, lastPt.cy);
          cctx.lineTo(pt.cx, pt.cy);
          cctx.stroke();
        }
        lastPt = pt;
        var res = TraceLetter.advanceTracePoint(session, pt.nx, pt.ny);
        if (res.strokeDone) {
          Audio.playSnap();
          cctx.clearRect(0, 0, canvas.width, canvas.height);
          lastPt = null;
          paintTraceGuide();
        }
        if (res.letterDone) {
          drawing = false;
          TraceLetter.recordCompletedLetter(save, letter);
          Audio.playChime();
          renderConfetti(body);
          window.setTimeout(function () { ctx.onExerciseComplete('trace', jobId || null); }, 750);
        }
      }

      canvas.addEventListener('pointerdown', function (e) {
        drawing = true;
        lastPt = null;
        if (canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch {}
        }
        handleTraceInput(e);
      });
      canvas.addEventListener('pointermove', handleTraceInput);
      canvas.addEventListener('pointerup', function () { drawing = false; lastPt = null; });
      canvas.addEventListener('pointercancel', function () { drawing = false; lastPt = null; });

      paintTraceGuide();
      return;
    }

    // ---- Puzzle Game (Drag or Tap to Match Unique Silhouettes) ----
    var puzzle = Puzzles.generatePuzzle();
    var selectedPieceId = null;

    function paintPuzzle() {
      var targetsHtml = puzzle.targets.map(function (t) {
        var done = puzzle.placedIds.indexOf(t.id) >= 0;
        return '<button type="button" class="cp-pz-slot ' + (done ? 'is-done' : '') + '" data-target="' + t.id + '" aria-label="' + t.label + ' slot">' +
          '<div class="cp-pz-art ' + (done ? '' : 'is-shadow') + '">' + Icons.puzzleShape(t.shape, 46) + '</div>' +
          '</button>';
      }).join('');

      var trayHtml = puzzle.tray.map(function (p) {
        var done = puzzle.placedIds.indexOf(p.id) >= 0;
        if (done) return '<div class="cp-pz-piece is-used"></div>';
        return '<button type="button" class="cp-pz-piece ' + (selectedPieceId === p.id ? 'is-selected' : '') + '" data-piece="' + p.id + '" aria-label="' + p.label + '">' +
          Icons.puzzleShape(p.shape, 46) +
          '</button>';
      }).join('');

      stage.innerHTML =
        '<div class="cp-pz-title">' + puzzle.title + '</div>' +
        '<div class="cp-pz-board">' + targetsHtml + '</div>' +
        '<div class="cp-pz-tray">' + trayHtml + '</div>';

      var tryMatch = function (pieceId, targetId) {
        var res = Puzzles.trySnapPiece(puzzle, pieceId, targetId);
        if (res.ok) {
          selectedPieceId = null;
          Audio.playSnap();
          paintPuzzle();
          if (res.complete) {
            Audio.playChime();
            renderConfetti(body);
            window.setTimeout(function () { ctx.onExerciseComplete('puzzle', jobId || null); }, 700);
          }
        } else {
          Audio.playGentleTry();
        }
      };

      stage.querySelectorAll('[data-target]').forEach(function (slot) {
        slot.addEventListener('click', function () {
          if (!selectedPieceId) return;
          tryMatch(selectedPieceId, slot.getAttribute('data-target'));
        });
      });

      stage.querySelectorAll('[data-piece]').forEach(function (pieceBtn) {
        var pid = pieceBtn.getAttribute('data-piece');
        pieceBtn.addEventListener('click', function () {
          Audio.playTap();
          selectedPieceId = selectedPieceId === pid ? null : pid;
          paintPuzzle();
        });
        pieceBtn.addEventListener('pointerdown', function (e) {
          var startX = e.clientX, startY = e.clientY;
          var ghost = null;
          var moved = false;
          function onMove(ev) {
            if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 12) return;
            moved = true;
            if (!ghost) {
              ghost = pieceBtn.cloneNode(true);
              ghost.className = 'cp-drag-ghost';
              document.body.appendChild(ghost);
            }
            ghost.style.left = ev.clientX + 'px';
            ghost.style.top = ev.clientY + 'px';
          }
          function onUp(ev) {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
            if (moved) {
              var under = document.elementFromPoint(ev.clientX, ev.clientY);
              var slot = under && under.closest ? under.closest('[data-target]') : null;
              if (slot) {
                tryMatch(pid, slot.getAttribute('data-target'));
              }
            }
          }
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      });
    }
    paintPuzzle();
  }

  // ---- 2. Prize Capsule Modal (EXACTLY 1 Item + Gold Coins -> Saved to Storage Bin!) ----
  function renderCapsuleModal(body, capsule, ctx) {
    var opened = false;
    function paint() {
      if (!opened) {
        body.innerHTML =
          '<div class="cp-capsule-stage">' +
          '<button type="button" class="cp-capsule-tap" id="cp-cap-btn" data-testid="capsule-open-btn">' + Icons.ui('chest', 136) + '</button>' +
          '<div class="cp-big-label">Tap to Open!</div>' +
          (ctx.jobReward && ctx.jobReward.ok
            ? '<div class="cp-pill-note">' + Icons.coin(22) + '<span>+' + ctx.jobReward.goldEarned + ' Gold</span></div>'
            : '') +
          '</div>';
        body.querySelector('#cp-cap-btn').addEventListener('click', function () {
          opened = true;
          Audio.playCapsuleBurst();
          renderConfetti(body);
          Economy.addCapsuleToInventory(ctx.save, capsule);
          ctx.onPersist();
          paint();
        });
      } else {
        var lootKind = capsule.kind || (capsule.fruitId ? 'fruit' : capsule.animalId ? 'animal' : 'drive');
        var lootId = capsule.itemId || capsule.fruitId || capsule.animalId || capsule.driveStat || (capsule.drives && capsule.drives[0]);
        var rewardHtml = '<div class="cp-loot-item" data-testid="capsule-single-item">' +
          getStorageItemIcon(lootKind, lootId, 60) +
          '<strong>' + getStorageItemLabel(lootKind, lootId) + '</strong>' +
          '<span class="cp-loot-sub">Sent to Storage Bin</span>' +
          '</div>';
        var jobNote = ctx.jobReward && ctx.jobReward.ok
          ? '<div class="cp-pill-note">' + Icons.coin(22) + '<span>+' + ctx.jobReward.goldEarned + ' Gold</span></div>'
          : '';
        body.innerHTML =
          '<div class="cp-capsule-stage">' +
          '<div class="cp-loot-row">' + rewardHtml + '</div>' +
          jobNote +
          '<div class="cp-action-row">' +
          '<button type="button" class="cp-btn cp-btn-primary" id="cp-cap-bin">' + Icons.ui('storage', 24) + '<span>Open Bin</span></button>' +
          '<button type="button" class="cp-btn cp-btn-soft" id="cp-cap-ok">Done</button>' +
          '</div></div>';
        body.querySelector('#cp-cap-bin').addEventListener('click', function () {
          if (ctx.onOpenStorage) ctx.onOpenStorage();
          else ctx.onClose();
        });
        body.querySelector('#cp-cap-ok').addEventListener('click', ctx.onClose);
      }
    }
    paint();
  }

  // ---- 3. Help Wanted Board Modal (Chao Selector + Activity Photos + Stat/Grade-Adjusted Gold) ----
  function renderHelpWantedModal(body, ctx) {
    var save = ctx.save;
    var activeChao = getActiveChao(save);

    var chaoSwitcher = save.chao.map(function (c) {
      return '<button type="button" class="cp-chao-chip ' + (c.id === activeChao.id ? 'is-active' : '') + '" data-job-chao="' + c.id + '">' +
        chaoThumbHtml(c, 30) + '<span>' + c.name + '</span></button>';
    }).join('');

    var jobsHtml = Catalog.JOBS.map(function (j) {
      var stLv = (activeChao.stats[j.stat] && activeChao.stats[j.stat].level) || 1;
      var stGrade = (activeChao.grades && activeChao.grades[j.stat]) || 'C';
      var gold = Economy.computeJobGold(stLv, stGrade);
      var jobFb = (Icons.svgToDataUrl && Icons.stat) ? Icons.svgToDataUrl(Icons.stat(j.stat, 64)) : '';
      var artHtml = j.imageUrl
        ? '<div class="cp-job-img-wrap"><img class="cp-job-img" src="' + j.imageUrl + '" data-fallback="' + jobFb + '" onerror="this.onerror=null;if(this.dataset.fallback)this.src=this.dataset.fallback;" alt="' + j.name + '" width="240" height="150" draggable="false" /></div>'
        : Icons.stat(j.stat, 48);
      return '<button type="button" class="cp-job-card" data-job="' + j.id + '" style="border-color:' + j.color + '">' +
        artHtml +
        '<strong>' + j.name + '</strong>' +
        '<span class="cp-job-reward">' + Icons.coin(20) + gold + ' Gold + 1 Item</span>' +
        '</button>';
    }).join('');

    body.innerHTML =
      '<div class="cp-chao-switcher" data-testid="jobs-switcher">' + chaoSwitcher + '</div>' +
      '<div class="cp-sub-label">Pick a job for <strong>' + activeChao.name + '</strong>!</div>' +
      '<div class="cp-job-grid">' + jobsHtml + '</div>';

    body.querySelectorAll('[data-job-chao]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        save.selectedChaoId = btn.getAttribute('data-job-chao');
        Audio.playTap();
        ctx.onPersist();
        ctx.onSyncGarden();
        renderHelpWantedModal(body, ctx);
      });
    });

    body.querySelectorAll('[data-job]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var jid = btn.getAttribute('data-job');
        save.selectedChaoId = activeChao.id;
        Audio.playTap();
        if (ctx.onStartJobGame) ctx.onStartJobGame(jid);
      });
    });
  }

  // ---- 4. Chao Cups Redesign (Step 1: Select Chao -> Step 2: Select Cup -> Step 3: Select Cup Level -> Live 3D Events) ----
  function renderCompetitionsModal(body, ctx, selectedCategoryId, stepOrChaoId) {
    var save = ctx.save;
    var activeChao = getActiveChao(save);
    var flowStep = 'chao';
    var chosenChaoId = activeChao.id;
    var chosenCatId = selectedCategoryId || null;

    if (stepOrChaoId && typeof stepOrChaoId === 'object') {
      flowStep = stepOrChaoId.step || (chosenCatId ? 'level' : 'cup');
      chosenChaoId = stepOrChaoId.chaoId || activeChao.id;
      if (stepOrChaoId.categoryId !== undefined) chosenCatId = stepOrChaoId.categoryId;
    } else if (chosenCatId) {
      flowStep = 'level';
    }

    var pendingSet = new Set(Array.isArray(save.pendingEvolutionIds) ? save.pendingEvolutionIds : []);
    var racer = save.chao.find(function (c) { return c.id === chosenChaoId; }) || activeChao;
    if (racer && pendingSet.has(racer.id)) {
      racer = save.chao.find(function (c) { return !pendingSet.has(c.id); }) || null;
    }

    // Step 1 — Select Chao FIRST (zero mention or hints of unearned hidden cups or trophies!)
    if (flowStep === 'chao') {
      var chaoCardsHtml = save.chao.map(function (c) {
        var isCocooned = pendingSet.has(c.id);
        var trophies = c.trophies || {};
        var badgeRow = '';
        if (!isCocooned && (trophies.medal || trophies.belt)) {
          badgeRow = '<div class="cp-cup-trophy-row">' +
            (trophies.medal ? '<span class="cp-cup-trophy-mini" title="Gold Medal">' + Icons.ui('medal', 20) + '</span>' : '') +
            (trophies.belt ? '<span class="cp-cup-trophy-mini" title="Championship Belt">' + Icons.ui('belt', 22) + '</span>' : '') +
            '</div>';
        }
        return '<button type="button" class="cp-cup-chao-card ' + (racer && c.id === racer.id && !isCocooned ? 'is-selected' : '') + '" data-race-chao="' + c.id + '" data-testid="race-chao-' + c.id + '"' + (isCocooned ? ' disabled aria-disabled="true"' : '') + '>' +
          '<div class="cp-cup-chao-top">' +
          chaoThumbHtml(c, 128) +
          badgeRow +
          '</div>' +
          '<strong class="cp-cup-chao-name">' + c.name + '</strong>' +
          '<span class="cp-cup-lv-tag">' + (isCocooned ? 'Cocooned' : 'Race!') + '</span>' +
          '</button>';
      }).join('');

      body.innerHTML =
        '<div class="cp-cup-step-head" data-testid="cup-step-chao">' +
        '<div class="cp-cup-lv-title"><strong>Choose Your Chao</strong><span>Step 1 of 3</span></div>' +
        '</div>' +
        '<div class="cp-cup-chao-grid is-count-' + save.chao.length + '" data-testid="cup-chao-grid">' + chaoCardsHtml + '</div>';

      body.querySelectorAll('[data-race-chao]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var cid = btn.getAttribute('data-race-chao');
          if (pendingSet.has(cid)) {
            Audio.playGentleTry();
            return;
          }
          save.selectedChaoId = cid;
          Audio.playTap();
          ctx.onPersist();
          ctx.onSyncGarden();
          renderCompetitionsModal(body, ctx, null, { step: 'cup', chaoId: cid });
        });
      });
      return;
    }

    if (!racer) {
      renderCompetitionsModal(body, ctx, null, { step: 'chao', chaoId: null });
      return;
    }

    // Step 2 — Select Cup (ONLY unlocked cups! Zero spoilers, balanced grid for 4, 5, or 6 cups!)
    if (flowStep === 'cup' || !chosenCatId) {
      var cats = Competitions.getVisibleCupCategories
        ? Competitions.getVisibleCupCategories(save)
        : (Catalog.CUP_CATEGORIES || []);
      var gridCountCls = 'is-count-' + cats.length;
      var cardsHtml = cats.map(function (cat) {
        var levelCups = Competitions.getCupsByCategory(cat.id);
        var cleared = levelCups.filter(function (c) { return save.wonCups.indexOf(c.id) >= 0; }).length;
        var hasAnyFirstClear = levelCups.some(function (c) {
          return Competitions.isFirstClearEligible ? Competitions.isFirstClearEligible(save, racer, c) : false;
        });
        var isSecretSingle = Boolean(cat.singleRace);
        var singleCup = isSecretSingle ? levelCups[0] : null;
        var singleReward = singleCup && Competitions.getFirstClearRewardInfo
          ? Competitions.getFirstClearRewardInfo(save, racer, singleCup)
          : null;
        var cardCls = 'cp-cup-cat-card' +
          (cat.id === 'master' ? ' is-master' : '') +
          (cat.id === 'grand_master' ? ' is-grand-master' : '');
        var artHtml = cat.id === 'master'
          ? '<div class="cp-cup-cat-emblem">' + Icons.ui('medal', 76) + '</div>'
          : cat.id === 'grand_master'
            ? '<div class="cp-cup-cat-emblem">' + Icons.ui('belt', 86) + '</div>'
            : '<img class="cp-cup-cat-img" src="' + cat.imageUrl + '" alt="' + cat.name + '" draggable="false" />';
        var progHtml = isSecretSingle && singleReward
          ? ('<span class="cp-cup-cat-prog">' + Icons.coin(16) + ' ' + singleReward.amount + '</span>')
          : ('<span class="cp-cup-cat-prog">' + Icons.ui('trophy', 16) + cleared + ' / ' + levelCups.length + '</span>');
        var bonusBadge = (isSecretSingle && hasAnyFirstClear)
          ? '<span class="cp-first-clear-badge" data-testid="cat-5x-' + cat.id + '">5x First Clear</span>'
          : '';
        return '<button type="button" class="' + cardCls + '" data-cup-cat="' + cat.id + '" data-testid="cup-cat-' + cat.id + '" style="border-color:' + cat.color + ';background:' + cat.accent + '">' +
          bonusBadge +
          '<div class="cp-cup-cat-img-wrap">' + artHtml + '</div>' +
          '<strong class="cp-cup-cat-name">' + cat.name + '</strong>' +
          '<span class="cp-cup-cat-sub">' + cat.subtitle + '</span>' +
          progHtml +
          '</button>';
      }).join('');

      body.innerHTML =
        '<div class="cp-cup-lv-head" data-testid="cup-step-cup">' +
        '<button type="button" class="cp-btn cp-btn-soft cp-cup-back" id="cp-cup-back-chao" data-testid="cup-back-chao">' + Icons.ui('close', 20) + '<span>Chao</span></button>' +
        '<div class="cp-cup-lv-title"><strong>Choose Cup</strong><span>' + chaoThumbHtml(racer, 24) + ' ' + racer.name + '</span></div>' +
        '</div>' +
        '<div class="cp-cup-cat-grid ' + gridCountCls + '" data-testid="cup-cat-grid">' + cardsHtml + '</div>';

      body.querySelector('#cp-cup-back-chao').addEventListener('click', function () {
        Audio.playTap();
        renderCompetitionsModal(body, ctx, null, { step: 'chao', chaoId: racer.id });
      });
      body.querySelectorAll('[data-cup-cat]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          Audio.playTap();
          renderCompetitionsModal(body, ctx, btn.getAttribute('data-cup-cat'), { step: 'level', chaoId: racer.id });
        });
      });
      return;
    }

    // Step 3 — Select Cup Level (with accurate payout & 5x First-Clear badge for selected Chao!)
    var cat = Competitions.getCategoryById
      ? Competitions.getCategoryById(chosenCatId)
      : (Catalog.CUP_CATEGORIES || []).find(function (c) { return c.id === chosenCatId; });
    if (!cat || (cat.secret && !Competitions.isCupLevelUnlocked(save, cat.id + '_1'))) {
      renderCompetitionsModal(body, ctx, null, { step: 'cup', chaoId: racer.id });
      return;
    }

    var cups = Competitions.getCupsByCategory(chosenCatId);
    var levelsHtml = cups.map(function (cup) {
      var won = save.wonCups.indexOf(cup.id) >= 0;
      var unlocked = Competitions.isCupLevelUnlocked(save, cup.id);
      var reward = Competitions.getFirstClearRewardInfo
        ? Competitions.getFirstClearRewardInfo(save, racer, cup)
        : { baseGold: cup.goldReward, isFirstClear: false, multiplier: 1, amount: cup.goldReward };
      var isSingleSecret = Boolean(cup.secret);
      var bonusTag = (unlocked && reward.isFirstClear)
        ? '<span class="cp-first-clear-badge" data-testid="lv-5x-' + cup.id + '">5x First Clear</span>'
        : '';
      var topIcon = cup.id === 'master_1'
        ? Icons.ui('medal', 26)
        : cup.id === 'grand_master_1'
          ? Icons.ui('belt', 28)
          : (won ? Icons.ui('trophy', 22) : (!unlocked ? Icons.ui('lock', 20) : Icons.stat(cup.stat, 22)));
      var lvLabel = isSingleSecret ? (cup.isGrandMaster ? 'Championship' : '4-Stage Cup') : ('Lv. ' + cup.level);
      var wonForRacer = cup.id === 'master_1'
        ? Boolean(racer.trophies && racer.trophies.medal)
        : cup.id === 'grand_master_1'
          ? Boolean(racer.trophies && racer.trophies.belt)
          : won;
      return '<button type="button" class="cp-cup-lv-card ' + (wonForRacer ? 'is-won' : '') + ' ' + (isSingleSecret ? 'is-secret-launch' : '') + ' ' + (cup.isGrandMaster ? 'is-grand-master' : '') + ' ' + (!unlocked ? 'is-locked' : '') + '" data-cup="' + cup.id + '" data-testid="cup-lv-' + cup.id + '"' + (!unlocked ? ' disabled' : '') + ' style="border-color:' + (unlocked ? cup.color : '#cbd5e1') + '">' +
        bonusTag +
        '<div class="cp-cup-lv-top">' +
        '<span class="cp-cup-lv-num">' + lvLabel + '</span>' +
        topIcon +
        '</div>' +
        '<strong class="cp-cup-lv-name">' + (cup.terrain && cup.terrain.name ? cup.terrain.name : cup.name) + '</strong>' +
        '<span class="cp-cup-lv-gold">' + Icons.coin(18) + ' ' + reward.amount + ' Gold</span>' +
        (reward.isFirstClear ? '<span class="cp-cup-lv-sub">Base ' + reward.baseGold + ' x5</span>' : '') +
        (isSingleSecret ? '<span class="cp-cup-lv-sub">Run · Climb · Fly · Swim</span>' : '') +
        '<span class="cp-cup-lv-tag">' + (wonForRacer ? 'Won!' : unlocked ? 'Play' : 'Win Lv.' + (cup.level - 1)) + '</span>' +
        '</button>';
    }).join('');

    body.innerHTML =
      '<div class="cp-cup-lv-head" data-testid="cup-step-level">' +
      '<button type="button" class="cp-btn cp-btn-soft cp-cup-back" id="cp-cup-back">' + Icons.ui('close', 20) + '<span>Cups</span></button>' +
      '<div class="cp-cup-lv-title"><strong>' + cat.name + ' Cup</strong><span>' + chaoThumbHtml(racer, 24) + ' ' + racer.name + '</span></div>' +
      '</div>' +
      '<div class="cp-cup-lv-grid' + (cat.singleRace ? ' is-single' : '') + '" data-testid="cup-lv-grid">' + levelsHtml + '</div>';

    body.querySelector('#cp-cup-back').addEventListener('click', function () {
      Audio.playTap();
      renderCompetitionsModal(body, ctx, null, { step: 'cup', chaoId: racer.id });
    });

    body.querySelectorAll('[data-cup]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!racer || pendingSet.has(racer.id)) {
          Audio.playGentleTry();
          if (ctx.onToast) ctx.onToast('Tap the glowing cocoon first!', '#80deea');
          return;
        }
        var cupId = btn.getAttribute('data-cup');
        if (ctx.onFlushPendingAnimals) ctx.onFlushPendingAnimals();
        var match = Competitions.createMatch(racer, cupId, { save: save });
        if (!match) return;
        Audio.playTap();
        // Start single looping chaorace.mp3 synchronously inside the user gesture!
        if (Audio.playRaceMusic) Audio.playRaceMusic();
        runLiveMatch(body, match, ctx);
      });
    });
  }

  function formatPlace(p) {
    if (p === 1) return '1st';
    if (p === 2) return '2nd';
    if (p === 3) return '3rd';
    return '4th';
  }

  function runLiveMatch(body, match, ctx) {
    var eventType = match.cup.eventType || 'race';
    var isArena = eventType === 'arena';
    var isSky = eventType === 'fly_distance';
    var isQuad = eventType === 'quad_race';
    var actionLabel = isArena ? 'BOP!' : isSky ? 'FLAP!' : 'CHEER!';

    var extraHudHtml = '';
    if (isArena) {
      extraHudHtml =
        '<div class="cp-arena-hp-strip' + (match.rivals.length === 1 ? ' is-1v1' : '') + '" id="cp-arena-hp">' +
        '<div class="cp-hp-chip is-player"><span>' + match.chaoName + '</span><div class="cp-hp-bar"><div class="cp-hp-fill" id="cp-hp-p" style="width:100%"></div></div></div>' +
        match.rivals.map(function (rv, idx) {
          return '<div class="cp-hp-chip"><span>' + rv.name + '</span><div class="cp-hp-bar"><div class="cp-hp-fill is-rival" id="cp-hp-r' + idx + '" style="width:100%"></div></div></div>';
        }).join('') +
        '</div>';
    } else if (isSky) {
      extraHudHtml =
        '<div class="cp-sky-hud">' +
        '<div class="cp-sky-stat"><span>Distance</span><strong id="cp-sky-dist">0 m</strong></div>' +
        '<div class="cp-sky-alt-wrap"><span>Height</span><div class="cp-hp-bar"><div class="cp-hp-fill is-sky" id="cp-sky-alt" style="width:100%"></div></div></div>' +
        '</div>';
    } else if (isQuad) {
      extraHudHtml =
        '<div class="cp-quad-leg-strip" id="cp-quad-legs">' +
        '<span class="cp-quad-leg is-active" data-qleg="run">Run</span>' +
        '<span class="cp-quad-leg" data-qleg="climb">Climb</span>' +
        '<span class="cp-quad-leg" data-qleg="fly">Fly</span>' +
        '<span class="cp-quad-leg" data-qleg="swim">Swim</span>' +
        '</div>';
    }

    body.innerHTML =
      '<div class="cp-race-stage' + (match.cup.isGrandMaster ? ' is-grand-master' : '') + '" data-event="' + eventType + '">' +
      '<div class="cp-race-hud">' +
      '<div class="cp-sa2-stamina-wrap">' +
      '<div class="cp-sa2-stamina-label"><span>' + (match.cup.terrain && match.cup.terrain.name ? match.cup.terrain.name : match.cup.name) + '</span><strong>' + (isArena ? 'ENERGY' : 'STAMINA') + '</strong></div>' +
      '<div class="cp-sa2-stamina-bar"><div class="cp-sa2-stamina-fill" id="cp-stam-fill" style="width:100%"></div><div class="cp-sa2-stamina-low" style="width:20%"></div></div>' +
      '</div>' +
      '<div class="cp-place-badge" id="cp-place-badge">' + (isArena ? '90s' : '1st') + '</div>' +
      '</div>' +
      extraHudHtml +
      '<div class="cp-race-canvas-wrap">' +
      '<div class="cp-race-canvas" id="cp-race-canvas"></div>' +
      '<div class="cp-race-countdown hidden" id="cp-race-countdown" data-testid="race-countdown"></div>' +
      '</div>' +
      '<div class="cp-race-controls">' +
      '<button type="button" class="cp-btn cp-btn-cheer" id="cp-cheer-btn" data-testid="btn-cheer">' + Icons.ui(isArena ? 'bonk' : isSky ? 'cloud' : 'alert', 34) + '<span id="cp-cheer-label">' + actionLabel + '</span></button>' +
      '</div>' +
      '</div>';

    var raceMount = body.querySelector('#cp-race-canvas');
    var countdownEl = body.querySelector('#cp-race-countdown');
    var stamFill = body.querySelector('#cp-stam-fill');
    var placeBadge = body.querySelector('#cp-place-badge');
    var cheerBtn = body.querySelector('#cp-cheer-btn');
    var cheerLabel = body.querySelector('#cp-cheer-label');
    var skyDistEl = body.querySelector('#cp-sky-dist');
    var skyAltEl = body.querySelector('#cp-sky-alt');
    var hpPlayerEl = body.querySelector('#cp-hp-p');

    var race3d = null;
    try {
      if (RaceScene && RaceScene.createRaceScene) {
        race3d = RaceScene.createRaceScene(raceMount, match);
      }
    } catch (err) {
      console.warn('3D race scene fallback:', err);
    }

    var timerId = 0;

    var goFlashTimer = 0;

    function refreshRaceUi() {
      var isIntro = match.phase === 'intro';
      var pct = Math.max(0, Math.min(100, (match.stamina / match.maxStamina) * 100));
      if (stamFill) {
        stamFill.style.width = pct + '%';
        stamFill.classList.toggle('is-exhausted', Boolean(match.exhausted));
      }
      if (cheerBtn) {
        cheerBtn.classList.toggle('is-tired', Boolean(match.exhausted || isIntro));
        cheerBtn.disabled = isIntro;
      }
      if (cheerLabel) {
        cheerLabel.textContent = isIntro ? 'Get Ready!' : (match.exhausted ? 'Tired...' : actionLabel);
      }
      if (countdownEl) {
        if (isIntro) {
          var num = Math.max(1, Math.ceil((match.introTimer || 0) * (3 / Math.max(0.1, match.introDuration || 2.4))));
          countdownEl.textContent = String(num);
          countdownEl.classList.remove('hidden', 'is-go');
        } else if (goFlashTimer > 0) {
          countdownEl.textContent = match.readyCheerActive ? 'Ready Cheer!' : 'GO!';
          countdownEl.classList.remove('hidden');
          countdownEl.classList.add('is-go');
        } else {
          countdownEl.classList.add('hidden');
          countdownEl.classList.remove('is-go');
        }
      }

      if (isArena) {
        var leftSec = Math.max(0, Math.ceil((match.arenaTimeLimit || 90) - match.elapsed));
        if (placeBadge) placeBadge.textContent = leftSec + 's';
        if (hpPlayerEl) hpPlayerEl.style.width = Math.max(0, Math.round((match.playerHp / match.playerMaxHp) * 100)) + '%';
        match.rivals.forEach(function (rv, idx) {
          var elR = body.querySelector('#cp-hp-r' + idx);
          if (elR) elR.style.width = Math.max(0, Math.round((rv.hp / rv.maxHp) * 100)) + '%';
        });
      } else if (isSky) {
        if (skyDistEl) skyDistEl.textContent = Math.round(match.playerDistance) + ' m';
        if (skyAltEl) skyAltEl.style.width = Math.max(0, Math.min(100, match.playerAltitude)) + '%';
        var better = 0;
        for (var j = 0; j < match.rivals.length; j++) {
          if (match.rivals[j].distance > match.playerDistance) better += 1;
        }
        if (placeBadge) placeBadge.textContent = formatPlace(better + 1);
      } else {
        if (isQuad) {
          var qLeg = match.playerQuadLeg || 'run';
          body.querySelectorAll('[data-qleg]').forEach(function (tag) {
            tag.classList.toggle('is-active', tag.getAttribute('data-qleg') === qLeg);
          });
        }
        var ahead = 0;
        for (var i = 0; i < (match.rivals || []).length; i++) {
          if (match.rivals[i].prog > match.playerProg) ahead += 1;
        }
        if (placeBadge) placeBadge.textContent = formatPlace(ahead + 1);
      }
    }

    cheerBtn.addEventListener('click', function () {
      var ok = Competitions.triggerCheerBoost(match);
      if (ok) {
        Audio.playTap();
        cheerBtn.classList.remove('is-pop');
        void cheerBtn.offsetWidth;
        cheerBtn.classList.add('is-pop');
      } else {
        Audio.playGentleTry();
      }
      refreshRaceUi();
    });

    var finishPanTimer = 0;
    var finishTransitionStarted = false;

    function cleanupRace() {
      window.clearTimeout(timerId);
      window.clearTimeout(finishPanTimer);
      finishPanTimer = 0;
      if (Audio.stopRaceMusic) Audio.stopRaceMusic();
      if (race3d) {
        race3d.dispose();
        race3d = null;
      }
    }
    ctx.setCleanup(cleanupRace);

    function showPodiumResult() {
      if (!document.body.contains(body)) { cleanupRace(); return; }
      cleanupRace();
      var res = Competitions.finalizeMatchResult(ctx.save, match);
      var superstarBonus = ctx.onRaceComplete ? ctx.onRaceComplete(match.chaoId) : null;
      if (superstarBonus) res.superstarBonus = superstarBonus;
      ctx.onPersist();
      if (res.won) {
        renderConfetti(body);
        Audio.playCheer();
        ctx.onCelebrate(match.chaoId, '#ffd54f');
      } else {
        Audio.playGentleTry();
      }
      paintPodiumHtml(res);
    }

    function tickMatch() {
      if (!document.body.contains(cheerBtn)) { cleanupRace(); return; }
      var wasIntro = match.phase === 'intro';
      Competitions.stepMatch(match, 0.05);
      if (wasIntro && match.phase === 'running') {
        goFlashTimer = 0.65;
        Audio.playChime();
      } else if (goFlashTimer > 0) {
        goFlashTimer = Math.max(0, goFlashTimer - 0.05);
      }
      refreshRaceUi();
      if (match.finished) {
        if (!finishTransitionStarted) {
          finishTransitionStarted = true;
          cheerBtn.disabled = true;
          if (race3d && typeof race3d.startFinishPan === 'function') {
            race3d.startFinishPan(match.won);
            finishPanTimer = window.setTimeout(showPodiumResult, 2000);
            return;
          }
          showPodiumResult();
        }
        return;
      }
      timerId = window.setTimeout(tickMatch, 50);
    }

    function paintPodiumHtml(res) {
        var bonusNote = res.firstClearBonusAwarded
          ? '<div class="cp-pill-note cp-first-clear-pill" data-testid="result-5x-bonus">' + Icons.ui('star', 20) + '<span>5x First-Clear Bonus!</span></div>'
          : '';
        var trophyNote = res.awardedTrophy === 'medal'
          ? '<div class="cp-pill-note cp-trophy-pill" data-testid="awarded-medal">' + Icons.ui('medal', 24) + '<span>Olympic Gold Medal!</span></div>'
          : res.awardedTrophy === 'belt'
            ? '<div class="cp-pill-note cp-trophy-pill" data-testid="awarded-belt">' + Icons.ui('belt', 26) + '<span>Championship Belt!</span></div>'
            : '';
        var secretBanner = '';
        if (res.newlyUnlockedMasterCup) {
          secretBanner = '<div class="cp-secret-unlock-banner" data-testid="secret-unlock-master">' +
            Icons.ui('medal', 34) +
            '<div><strong>New Cup Unlocked!</strong><span>Master Cup is now open!</span></div>' +
            '</div>';
        } else if (res.newlyUnlockedGrandMasterCup) {
          secretBanner = '<div class="cp-secret-unlock-banner is-grand-master" data-testid="secret-unlock-grand-master">' +
            Icons.ui('belt', 38) +
            '<div><strong>New Cup Unlocked!</strong><span>Grand Master Cup is now open!</span></div>' +
            '</div>';
        }
        var unlockNote = res.newlyUnlocked.length
          ? '<div class="cp-pill-note">' + Icons.ui('star', 22) + '<span>New in Shop: ' + res.newlyUnlocked.join(', ') + '</span></div>'
          : '';
        var classUnlockNote = (res.newlyUnlockedClasses && res.newlyUnlockedClasses.length)
          ? '<div class="cp-pill-note cp-new-class-pill" data-testid="new-class-unlock">' + Icons.ui('classroom', 22) + '<span>New Class!</span></div>'
          : '';
        var distNote = res.distanceMeters !== null
          ? '<div class="cp-pill-note">' + Icons.stat('fly', 22) + '<span>Flew ' + res.distanceMeters + ' m!</span></div>'
          : '';
        var topStandings = (res.standings || []).slice(0, 3);
        var podiumLabelsHtml = topStandings.map(function (st) {
          var cls = st.place === 1 ? 'is-first' : st.place === 2 ? 'is-second' : 'is-third';
          return '<div class="cp-podium-chip ' + cls + (st.isPlayer ? ' is-me' : '') + '">' +
            '<strong>' + formatPlace(st.place) + '</strong>' +
            '<span>' + st.name + '</span>' +
            '</div>';
        }).join('');

        body.innerHTML =
          '<div class="cp-podium-stage" data-testid="podium-stage">' +
          secretBanner +
          '<div class="cp-podium-head">' +
          '<div class="cp-big-label">' + (res.won ? '1st Place!' : formatPlace(res.place) + ' Place') + '</div>' +
          '<div class="cp-podium-notes">' +
          distNote +
          '<div class="cp-pill-note">' + Icons.coin(22) + '<span>+' + res.goldEarned + ' Gold</span></div>' +
          bonusNote +
          trophyNote +
          (res.won ? (unlockNote + classUnlockNote) : '<div class="cp-pill-note">' + Icons.stat(res.recStat, 22) + '<span>Boost ' + Catalog.STAT_META[res.recStat].label + '</span></div>') +
          '</div></div>' +
          '<div class="cp-podium-canvas" id="cp-podium-canvas"></div>' +
          '<div class="cp-podium-labels">' + podiumLabelsHtml + '</div>' +
          '<div class="cp-action-row">' +
          '<button type="button" class="cp-btn cp-btn-primary" id="cp-match-back">Levels</button>' +
          '<button type="button" class="cp-btn cp-btn-soft" id="cp-match-cats">Cups</button>' +
          '</div></div>';

        var podMount = body.querySelector('#cp-podium-canvas');
        var podScene = null;
        try {
          if (RaceScene && RaceScene.createPodiumScene) {
            podScene = RaceScene.createPodiumScene(podMount, topStandings, match.cup.categoryId);
          }
        } catch (err) {
          console.warn('3D podium scene fallback:', err);
        }
        ctx.setCleanup(function () {
          if (Audio.stopRaceMusic) Audio.stopRaceMusic();
          if (podScene) { podScene.dispose(); podScene = null; }
        });

        body.querySelector('#cp-match-back').addEventListener('click', function () {
          if (Audio.stopRaceMusic) Audio.stopRaceMusic();
          if (podScene) { podScene.dispose(); podScene = null; }
          renderCompetitionsModal(body, ctx, match.cup.categoryId, { step: 'level', chaoId: match.chaoId });
        });
        body.querySelector('#cp-match-cats').addEventListener('click', function () {
          if (Audio.stopRaceMusic) Audio.stopRaceMusic();
          if (podScene) { podScene.dispose(); podScene = null; }
          renderCompetitionsModal(body, ctx, null, { step: 'cup', chaoId: match.chaoId });
        });
    }
    refreshRaceUi();
    timerId = window.setTimeout(tickMatch, 50);
  }

  // ---- 5. Sonic Advance Left-Docked Shop Panel (Purchases Go To Storage Bin!) ----
  function renderShopPanel(panelEl, ctx, initialTab, initialItemId) {
    var save = ctx.save;
    var cat = Shop.getShopCatalog(save);
    var tab = initialTab || 'fruits';
    var list = tab === 'fruits' ? cat.fruits : tab === 'special' ? (cat.special || []) : tab === 'hats' ? cat.hats : tab === 'eggs' ? cat.eggs : cat.helpers;
    var selId = initialItemId && list.some(function (it) { return it.id === initialItemId; }) ? initialItemId : (list[0] ? list[0].id : null);
    var selItem = list.find(function (it) { return it.id === selId; }) || list[0];

    function itemIcon(it, sz) {
      if (it.kind === 'fruit') return Icons.fruit(it.id, sz);
      if (it.kind === 'hat') return Icons.hat(it.id, sz);
      if (it.kind === 'egg') {
        var cDef = Catalog.CHAO_COLORS[it.id] || Catalog.CHAO_COLORS.classic;
        return Icons.egg(cDef.isRainbow ? 'rainbow' : cDef.primary, cDef.eggSpot, sz);
      }
      if (it.portraitUrl) {
        return '<img class="cp-helper-portrait" src="' + it.portraitUrl + '" alt="' + it.name + '" width="' + sz + '" height="' + sz + '" draggable="false" />';
      }
      return Icons.ui('helper', sz, it.color);
    }

    function fmtDelta(v) {
      if (!v) return '---';
      return (v > 0 ? '+' : '') + v;
    }

    var rowsHtml = list.map(function (it) {
      var isSel = selItem && selItem.id === it.id;
      var priceStr = !it.unlocked
        ? Icons.ui('lock', 14) + ' ' + it.unlockLabel
        : it.kind === 'helper' && it.owned
          ? (it.active ? 'ON' : 'Pick')
          : it.kind === 'hat' && it.owned
            ? 'In Bin'
            : String(it.price);
      return '<button type="button" class="cp-adv-row ' + (isSel ? 'is-selected' : '') + ' ' + (!it.unlocked ? 'is-locked' : '') + '" data-item="' + it.id + '">' +
        '<span class="cp-adv-row-icon ' + (!it.unlocked ? 'is-silhouette' : '') + '">' + itemIcon(it, 40) + '</span>' +
        '<span class="cp-adv-row-price tabular-nums">' + priceStr + '</span>' +
        (isSel ? '<span class="cp-adv-cursor">' + Icons.ui('pointer', 22) + '</span>' : '') +
        '</button>';
    }).join('');

    var btnLabel = 'Buy';
    var btnClass = 'cp-adv-buy-btn';
    var btnDisabled = false;
    var showOpenBin = false;
    if (selItem) {
      if (!selItem.unlocked) {
        btnLabel = selItem.unlockLabel;
        btnDisabled = true;
      } else if (selItem.kind === 'hat' && selItem.owned) {
        btnLabel = 'Open Bin';
        btnClass += ' is-owned';
        showOpenBin = true;
      } else if (selItem.kind === 'helper' && selItem.owned) {
        btnLabel = selItem.active ? 'Active' : 'Use Helper';
        btnClass += ' is-owned';
        if (selItem.active) btnDisabled = true;
      } else if (save.gold < selItem.price) {
        btnLabel = selItem.price + ' Gold';
        btnDisabled = true;
      } else {
        btnLabel = 'Buy (' + selItem.price + ')';
      }
    }

    var previewHtml = selItem
      ? '<div class="cp-adv-preview">' +
        '<div class="cp-adv-preview-top">' +
        (selItem.kind === 'helper' && selItem.portraitUrl
          ? '<div class="cp-adv-helper-hero"><img class="cp-helper-portrait-lg" src="' + selItem.portraitUrl + '" alt="' + selItem.name + '" draggable="false" /></div>'
          : selItem.kind === 'fruit' && selItem.isSpecial
            ? '<div class="cp-adv-helper-hero">' + Icons.fruit(selItem.id, 52) + '</div>'
            : '<div class="cp-adv-stat-grid">' +
            '<div><span>Md</span><b>' + fmtDelta(selItem.moodBoost) + '</b></div>' +
            '<div><span>Bl</span><b>' + fmtDelta(selItem.bellyBoost) + '</b></div>' +
            '<div><span>St</span><b>' + fmtDelta(selItem.staminaBoost) + '</b></div>' +
            '<div><span>Bin</span><b>' + (selItem.kind === 'fruit' ? (save.inventory.fruits[selItem.id] || 0) : selItem.kind === 'hat' ? (selItem.owned ? '1' : '0') : '-') + '</b></div>' +
            '</div>') +
        '</div>' +
        '<div class="cp-adv-desc">' +
        '<strong>' + selItem.name + '</strong>' +
        '<p>' + (selItem.desc || (selItem.kind === 'hat' || selItem.kind === 'fruit' ? 'Saves to Storage Bin!' : '')) + '</p>' +
        '</div>' +
        '<button type="button" class="' + btnClass + '" id="cp-adv-action" ' + (btnDisabled ? 'disabled' : '') + '>' + btnLabel + '</button>' +
        '</div>'
      : '';

    panelEl.innerHTML =
      '<div class="cp-adv-shop-head">' +
      '<div class="cp-adv-tabs">' +
      '<button type="button" class="' + (tab === 'fruits' ? 'is-active' : '') + '" data-shoptab="fruits">Fruit</button>' +
      '<button type="button" class="' + (tab === 'special' ? 'is-active' : '') + '" data-shoptab="special">Special</button>' +
      '<button type="button" class="' + (tab === 'hats' ? 'is-active' : '') + '" data-shoptab="hats">Hats</button>' +
      '<button type="button" class="' + (tab === 'eggs' ? 'is-active' : '') + '" data-shoptab="eggs">Eggs</button>' +
      '<button type="button" class="' + (tab === 'helpers' ? 'is-active' : '') + '" data-shoptab="helpers">Helpers</button>' +
      '</div>' +
      '<button type="button" class="cp-adv-close" id="cp-adv-close" aria-label="Close Shop">' + Icons.ui('close', 22) + '</button>' +
      '</div>' +
      '<div class="cp-adv-gold-bar">' + Icons.coin(20) + '<strong class="tabular-nums">x ' + save.gold + '</strong>' +
      '<button type="button" class="cp-adv-bin-jump" id="cp-adv-bin-btn">' + Icons.ui('storage', 18) + '<span>Bin</span></button></div>' +
      '<div class="cp-adv-shop-body">' +
      '<div class="cp-adv-list">' + rowsHtml + '</div>' +
      previewHtml +
      '</div>';

    panelEl.querySelector('#cp-adv-close').addEventListener('click', function () {
      Audio.playTap();
      if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
    });
    panelEl.querySelector('#cp-adv-bin-btn').addEventListener('click', function () {
      Audio.playTap();
      if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
      if (ctx.onOpenStorage) ctx.onOpenStorage();
    });
    panelEl.querySelectorAll('[data-shoptab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Audio.playTap();
        renderShopPanel(panelEl, ctx, btn.getAttribute('data-shoptab'), null);
      });
    });
    panelEl.querySelectorAll('[data-item]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Audio.playTap();
        renderShopPanel(panelEl, ctx, tab, btn.getAttribute('data-item'));
      });
    });

    var actBtn = panelEl.querySelector('#cp-adv-action');
    if (actBtn && selItem) {
      actBtn.addEventListener('click', function () {
        if (showOpenBin) {
          Audio.playTap();
          if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
          if (ctx.onOpenStorage) ctx.onOpenStorage();
          return;
        }
        if (selItem.kind === 'fruit') {
          var rf = Shop.buyFruit(save, selItem.id);
          if (rf.ok) {
            Audio.playCoin();
            ctx.onPersist();
            if (ctx.onToast) ctx.onToast(selItem.name + ' sent to Storage Bin!', '#ffca28');
          } else {
            Audio.playGentleTry();
          }
        } else if (selItem.kind === 'hat') {
          var rh = Shop.buyHat(save, selItem.id);
          if (rh.ok) {
            Audio.playCoin();
            ctx.onPersist();
            if (ctx.onToast) ctx.onToast(selItem.name + ' sent to Storage Bin!', '#ffca28');
          } else {
            Audio.playGentleTry();
          }
        } else if (selItem.kind === 'egg') {
          var re = Shop.buyEgg(save, selItem.id);
          if (re.ok) {
            Audio.playCoin();
            ctx.onPersist();
            ctx.onSyncGarden();
            if (ctx.onToast) ctx.onToast('New egg in the nest!', '#4dd0e1');
          } else Audio.playGentleTry();
        } else if (selItem.kind === 'helper') {
          if (selItem.owned) {
            if (!selItem.active) {
              Shop.setActiveHelper(save, selItem.id);
              Audio.playTap();
              ctx.onPersist();
              ctx.onSyncGarden();
            }
          } else {
            var rhp = Shop.buyHelper(save, selItem.id);
            if (rhp.ok) {
              Audio.playCoin();
              ctx.onPersist();
              ctx.onSyncGarden();
              if (ctx.onToast) ctx.onToast(selItem.name + ' joined the garden!', selItem.color);
            } else Audio.playGentleTry();
          }
        }
        renderShopPanel(panelEl, ctx, tab, selItem.id);
      });
    }
  }

  function renderShopModal(body, ctx) {
    renderShopPanel(body, ctx, 'fruits', null);
  }

  // ---- 6. Storage Bin Modal (All Fruits, Animals, Drives & Hats -> Helper Walks From Bin & Delivers!) ----
  function renderStorageModal(body, ctx, initialFilter) {
    var save = ctx.save;
    var filter = initialFilter || 'all';
    var activeChao = getActiveChao(save);
    var targetChaoId = activeChao ? activeChao.id : null;
    var selectedItem = null; // { kind, id }

    function collectEntries() {
      var list = [];
      if (filter === 'all' || filter === 'fruits') {
        Object.keys(save.inventory.fruits || {}).forEach(function (fid) {
          var q = save.inventory.fruits[fid];
          if (q > 0) list.push({ kind: 'fruit', id: fid, qty: q, name: getStorageItemLabel('fruit', fid) });
        });
      }
      if (filter === 'all' || filter === 'animals') {
        Object.keys(save.inventory.animals || {}).forEach(function (aid) {
          var q = save.inventory.animals[aid];
          if (q > 0) list.push({ kind: 'animal', id: aid, qty: q, name: getStorageItemLabel('animal', aid) });
        });
      }
      if (filter === 'all' || filter === 'drives') {
        Object.keys(save.inventory.drives || {}).forEach(function (st) {
          var q = save.inventory.drives[st];
          if (q > 0) list.push({ kind: 'drive', id: st, qty: q, name: getStorageItemLabel('drive', st) });
        });
      }
      if (filter === 'all' || filter === 'hats') {
        (save.ownedHats || []).forEach(function (hid) {
          list.push({ kind: 'hat', id: hid, qty: 1, name: getStorageItemLabel('hat', hid) });
        });
      }
      return list;
    }

    function paint() {
      var entries = collectEntries();
      var busy = ctx.isDeliveryBusy ? ctx.isDeliveryBusy() : false;
      var helperName = getActiveHelperName(save);
      var targetChao = save.chao.find(function (c) { return c.id === targetChaoId; }) || getActiveChao(save);
      if (selectedItem && !entries.some(function (e) { return e.kind === selectedItem.kind && e.id === selectedItem.id; })) {
        selectedItem = null;
      }
      if (!selectedItem && entries.length > 0) selectedItem = { kind: entries[0].kind, id: entries[0].id };

      var tabsHtml = ['all', 'fruits', 'animals', 'drives', 'hats'].map(function (t) {
        var label = t === 'all' ? 'All' : t === 'fruits' ? 'Fruit' : t === 'animals' ? 'Pets' : t === 'drives' ? 'Drives' : 'Hats';
        return '<button type="button" class="cp-bin-tab ' + (filter === t ? 'is-active' : '') + '" data-bin-tab="' + t + '">' + label + '</button>';
      }).join('');

      var gridHtml = entries.length === 0
        ? '<div class="cp-empty-note" style="text-align:center;padding:18px 0">Storage Bin is empty! Buy snacks or finish a job.</div>'
        : '<div class="cp-bin-grid">' + entries.map(function (it) {
            var isSel = selectedItem && selectedItem.kind === it.kind && selectedItem.id === it.id;
            var wearing = it.kind === 'hat' && targetChao && targetChao.hatId === it.id;
            return '<button type="button" class="cp-bin-item ' + (isSel ? 'is-selected' : '') + ' ' + (wearing ? 'is-wearing' : '') + '" data-bin-item="' + it.kind + ':' + it.id + '">' +
              getStorageItemIcon(it.kind, it.id, 42) +
              '<span class="cp-bin-name">' + it.name + '</span>' +
              (it.kind !== 'hat' ? '<span class="cp-inv-qty">' + it.qty + '</span>' : (wearing ? '<span class="cp-bin-on">ON</span>' : '')) +
              '</button>';
          }).join('') + '</div>';

      var pendingBinSet = new Set(Array.isArray(save.pendingEvolutionIds) ? save.pendingEvolutionIds : []);
      if (targetChao && pendingBinSet.has(targetChao.id)) {
        targetChao = save.chao.find(function (c) { return !pendingBinSet.has(c.id); }) || null;
        targetChaoId = targetChao ? targetChao.id : null;
      }
      var chaoPickHtml = '<div class="cp-chao-switcher">' + save.chao.map(function (c) {
        var cCoc = pendingBinSet.has(c.id);
        return '<button type="button" class="cp-chao-chip ' + (targetChao && c.id === targetChao.id ? 'is-active' : '') + '" data-bin-chao="' + c.id + '"' + (cCoc ? ' disabled aria-disabled="true"' : '') + '>' +
          chaoThumbHtml(c, 28) + '<span>' + (cCoc ? c.name + ' (Cocoon)' : c.name) + '</span></button>';
      }).join('') + '</div>';

      var actionHtml = '';
      if (selectedItem && targetChao) {
        var isAlreadyWorn = selectedItem.kind === 'hat' && targetChao.hatId === selectedItem.id;
        if (isAlreadyWorn) {
          actionHtml = '<button type="button" class="cp-btn cp-btn-soft" id="cp-bin-send" data-testid="btn-bin-send">Take Off Hat</button>';
        } else {
          actionHtml = '<button type="button" class="cp-btn cp-btn-primary" id="cp-bin-send" data-testid="btn-bin-send"' + (busy ? ' disabled' : '') + '>' +
            Icons.ui('storage', 22) + '<span>' + (busy ? helperName + ' is Busy!' : 'Send ' + helperName + ' to ' + targetChao.name) + '</span></button>';
        }
      }

      body.classList.add('is-storage-bin');
      body.innerHTML =
        '<div class="cp-bin-shell">' +
        '<div class="cp-bin-scroll">' +
        (busy ? '<div class="cp-pill-note" style="align-self:center">' + helperName + ' is carrying an item right now!</div>' : '') +
        '<div class="cp-bin-tabs">' + tabsHtml + '</div>' +
        gridHtml +
        '<div class="cp-sec-title">Give To</div>' +
        chaoPickHtml +
        '</div>' +
        '<div class="cp-bin-footer cp-action-row">' + actionHtml + '</div>' +
        '</div>';

      body.querySelectorAll('[data-bin-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          Audio.playTap();
          filter = btn.getAttribute('data-bin-tab');
          paint();
        });
      });
      body.querySelectorAll('[data-bin-item]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.getAttribute('data-bin-item').split(':');
          selectedItem = { kind: parts[0], id: parts[1] };
          Audio.playTap();
          paint();
        });
      });
      body.querySelectorAll('[data-bin-chao]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var cid = btn.getAttribute('data-bin-chao');
          if (pendingBinSet.has(cid)) {
            Audio.playGentleTry();
            if (ctx.onToast) ctx.onToast('Tap the glowing cocoon first!', '#80deea');
            return;
          }
          targetChaoId = cid;
          Audio.playTap();
          paint();
        });
      });
      var sendBtn = body.querySelector('#cp-bin-send');
      if (sendBtn && selectedItem && targetChao) {
        sendBtn.addEventListener('click', function () {
          if (selectedItem.kind === 'hat' && targetChao.hatId === selectedItem.id) {
            Shop.toggleEquipHat(save, targetChao.id, selectedItem.id);
            Audio.playTap();
            ctx.onPersist();
            ctx.onSyncGarden();
            paint();
            return;
          }
          if (ctx.isDeliveryBusy && ctx.isDeliveryBusy()) {
            Audio.playGentleTry();
            paint();
            return;
          }
          Audio.playTap();
          ctx.onClose();
          if (ctx.onDeliverItem) {
            ctx.onDeliverItem(targetChao.id, selectedItem.kind, selectedItem.id);
          }
        });
      }
    }
    paint();
  }

  // ---- 7. Chao Care Modal (3D Model Thumbnails, Short Labeled Buttons, Slow Fierce-Kind Shifts) ----
  function renderCareModal(body, ctx) {
    var save = ctx.save;
    var chao = getActiveChao(save);
    var pendingCareSet = new Set(Array.isArray(save.pendingEvolutionIds) ? save.pendingEvolutionIds : []);
    var isCocooned = pendingCareSet.has(chao.id);
    var daycareCount = Array.isArray(save.daycare) ? save.daycare.length : 0;
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;

    var chaoSwitcher = save.chao.map(function (c) {
      var cCoc = pendingCareSet.has(c.id);
      return '<button type="button" class="cp-chao-chip ' + (c.id === chao.id ? 'is-active' : '') + '" data-chao="' + c.id + '">' +
        chaoThumbHtml(c, 28) + '<span>' + (cCoc ? c.name + ' (Cocoon)' : c.name) + '</span></button>';
    }).join('');

    var statsHtml = Catalog.STATS.map(function (k) {
      var st = chao.stats[k];
      var maxLv = Catalog.MAX_LEVEL || 20;
      var xpNeed = Economy.getXpForLevel ? Economy.getXpForLevel(st.level) : (Catalog.XP_PER_LEVEL || 40);
      var pct = st.level >= maxLv ? 100 : Math.max(0, Math.min(100, Math.round((st.xp / Math.max(1, xpNeed)) * 100)));
      return '<div class="cp-stat-row">' +
        Icons.stat(k, 30) +
        '<div class="cp-stat-meta"><div class="cp-stat-line"><strong>' + Catalog.STAT_META[k].label + '</strong><span>Lv. ' + st.level + '</span></div>' +
        '<div class="cp-stat-bar"><div class="cp-stat-fill" style="width:' + pct + '%;background:' + Catalog.STAT_META[k].color + '"></div></div></div></div>';
    }).join('');

    var tr = chao.trophies || {};
    var tt = chao.trophyToggles || {};
    var trophyButtons = [];
    if (tr.medal) {
      var medalOn = tt.medal !== false;
      trophyButtons.push(
        '<button type="button" class="cp-trophy-toggle ' + (medalOn ? 'is-on' : '') + '" data-trophy-toggle="medal" data-testid="toggle-trophy-medal" aria-pressed="' + (medalOn ? 'true' : 'false') + '">' +
        Icons.ui('medal', 30) +
        '<span>Gold Medal</span>' +
        '<strong>' + (medalOn ? 'ON' : 'OFF') + '</strong>' +
        '</button>'
      );
    }
    if (tr.belt) {
      var beltOn = tt.belt !== false;
      trophyButtons.push(
        '<button type="button" class="cp-trophy-toggle ' + (beltOn ? 'is-on' : '') + '" data-trophy-toggle="belt" data-testid="toggle-trophy-belt" aria-pressed="' + (beltOn ? 'true' : 'false') + '">' +
        Icons.ui('belt', 34) +
        '<span>Championship Belt</span>' +
        '<strong>' + (beltOn ? 'ON' : 'OFF') + '</strong>' +
        '</button>'
      );
    }
    var trophiesSectionHtml = trophyButtons.length
      ? '<div class="cp-trophy-toggles" data-testid="care-trophy-toggles">' + trophyButtons.join('') + '</div>'
      : '';

    body.innerHTML =
      '<div class="cp-chao-switcher">' + chaoSwitcher + '</div>' +
      '<div class="cp-care-head">' +
      '<div class="cp-care-portrait">' + chaoThumbHtml(chao, 48) + '</div>' +
      '<div><strong>' + chao.name + '</strong><div class="cp-care-align">Garden ' + save.chao.length + '/' + (Catalog.MAX_ACTIVE_CHAO || 5) + '</div></div>' +
      '<div class="cp-care-btns">' +
      '<button type="button" class="cp-mini-act is-pet" id="cp-act-pet" aria-label="Pet Chao"' + (isCocooned ? ' aria-disabled="true"' : '') + '>' + Icons.ui('heart', 24) + '<span>Pet</span></button>' +
      '<button type="button" class="cp-mini-act is-bonk" id="cp-act-bonk" aria-label="Bonk Chao"' + (isCocooned ? ' aria-disabled="true"' : '') + '>' + Icons.ui('bonk', 24) + '<span>Bonk</span></button>' +
      '</div></div>' +
      (isCocooned ? '<div class="cp-empty-note" data-testid="care-cocooned-note">Tap the glowing cocoon first!</div>' : '') +
      trophiesSectionHtml +
      '<div class="cp-stats-list">' + statsHtml + '</div>' +
      '<div class="cp-action-row" style="margin-top:4px">' +
      '<button type="button" class="cp-btn cp-btn-primary" id="cp-care-bin">' + Icons.ui('storage', 22) + '<span>Storage Bin</span></button>' +
      '<button type="button" class="cp-btn cp-btn-soft" id="cp-open-daycare" data-testid="btn-open-daycare">' + Icons.ui('heart', 22) + '<span>Daycare (' + daycareCount + '/' + maxDaycare + ')</span></button>' +
      '</div>' +
      '<div class="cp-legal-links"><a href="../../privacy.html" target="_blank" rel="noopener">Privacy</a><a href="../../terms.html" target="_blank" rel="noopener">Terms</a></div>';

    body.querySelectorAll('[data-trophy-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-trophy-toggle');
        if (!chao.trophies || !chao.trophies[key]) return;
        chao.trophyToggles = chao.trophyToggles || { medal: Boolean(chao.trophies.medal), belt: Boolean(chao.trophies.belt) };
        chao.trophyToggles[key] = !(chao.trophyToggles[key] !== false);
        Audio.playTap();
        ctx.onPersist();
        ctx.onSyncGarden();
        renderCareModal(body, ctx);
      });
    });

    body.querySelector('#cp-care-bin').addEventListener('click', function () {
      Audio.playTap();
      if (ctx.onOpenStorage) ctx.onOpenStorage();
    });
    body.querySelector('#cp-open-daycare').addEventListener('click', function () {
      Audio.playTap();
      renderDaycareModal(body, ctx);
    });
    body.querySelectorAll('[data-chao]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        save.selectedChaoId = btn.getAttribute('data-chao');
        Audio.playTap();
        ctx.onPersist();
        ctx.onSyncGarden();
        renderCareModal(body, ctx);
      });
    });
    body.querySelector('#cp-act-pet').addEventListener('click', function () {
      if (isCocooned) {
        Audio.playGentleTry();
        if (ctx.onToast) ctx.onToast('Tap the glowing cocoon first!', '#80deea');
        return;
      }
      Economy.adjustAlignment(chao, 2);
      chao.mood = Math.min(100, chao.mood + 4);
      Audio.playPet();
      ctx.onPersist();
      ctx.onHop(chao.id, '#ff80ab');
      ctx.onSyncGarden();
      renderCareModal(body, ctx);
    });
    body.querySelector('#cp-act-bonk').addEventListener('click', function () {
      if (isCocooned) {
        Audio.playGentleTry();
        if (ctx.onToast) ctx.onToast('Tap the glowing cocoon first!', '#80deea');
        return;
      }
      Economy.adjustAlignment(chao, -2);
      Audio.playBonk();
      ctx.onPersist();
      ctx.onBonk(chao.id);
      ctx.onSyncGarden();
      renderCareModal(body, ctx);
    });
  }

  // ---- 8. Daycare Storage Manager (Up to 20 Chao, 3D Model Thumbnails) ----
  function renderDaycareModal(body, ctx) {
    var save = ctx.save;
    if (!Array.isArray(save.daycare)) save.daycare = [];
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;
    var maxActive = Catalog.MAX_ACTIVE_CHAO || 5;
    var pendingSwapId = null;
    var pendingReleaseId = null;

    function paint() {
      if (pendingSwapId) {
        var target = save.daycare.find(function (c) { return c.id === pendingSwapId; });
        var gardenChoices = save.chao.map(function (c) {
          return '<button type="button" class="cp-daycare-card" data-swap-out="' + c.id + '">' +
            chaoThumbHtml(c, 48) +
            '<strong>' + c.name + '</strong>' +
            '<span>Move to Daycare</span></button>';
        }).join('');
        body.innerHTML =
          '<div class="cp-big-label" style="text-align:center">Garden Full (' + maxActive + '/' + maxActive + ')</div>' +
          '<div class="cp-sub-label">Swap a Chao so <strong>' + (target ? target.name : '') + '</strong> can play!</div>' +
          '<div class="cp-daycare-grid">' + gardenChoices + '</div>' +
          '<div class="cp-action-row"><button type="button" class="cp-btn cp-btn-soft" id="cp-dc-cancel">Back</button></div>';
        body.querySelector('#cp-dc-cancel').addEventListener('click', function () { pendingSwapId = null; paint(); });
        body.querySelectorAll('[data-swap-out]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var res = Economy.bringChaoFromDaycare(save, pendingSwapId, btn.getAttribute('data-swap-out'));
            if (res.ok) {
              Audio.playChime();
              ctx.onPersist();
              ctx.onSyncGarden();
            }
            pendingSwapId = null;
            paint();
          });
        });
        return;
      }

      var cardsHtml = save.daycare.map(function (c) {
        var isConfirm = pendingReleaseId === c.id;
        return '<div class="cp-daycare-card">' +
          chaoThumbHtml(c, 48) +
          '<strong>' + c.name + '</strong>' +
          '<div class="cp-dc-actions">' +
          '<button type="button" class="cp-dc-btn is-bring" data-bring="' + c.id + '">Bring</button>' +
          '<button type="button" class="cp-dc-btn is-rel ' + (isConfirm ? 'is-confirm' : '') + '" data-rel="' + c.id + '">' + (isConfirm ? 'Sure?' : 'Release') + '</button>' +
          '</div></div>';
      }).join('');

      body.innerHTML =
        '<div class="cp-sub-label">Daycare: <strong>' + save.daycare.length + ' / ' + maxDaycare + '</strong> - Garden: <strong>' + save.chao.length + ' / ' + maxActive + '</strong></div>' +
        (save.daycare.length === 0
          ? '<div class="cp-center-col"><div class="cp-empty-note">Daycare is empty!</div></div>'
          : '<div class="cp-daycare-grid">' + cardsHtml + '</div>') +
        '<div class="cp-action-row"><button type="button" class="cp-btn cp-btn-soft" id="cp-dc-back">My Chao</button></div>';

      body.querySelector('#cp-dc-back').addEventListener('click', function () {
        Audio.playTap();
        renderCareModal(body, ctx);
      });
      body.querySelectorAll('[data-bring]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-bring');
          var res = Economy.bringChaoFromDaycare(save, id);
          if (res.ok) {
            Audio.playChime();
            ctx.onPersist();
            ctx.onSyncGarden();
            paint();
          } else if (res.reason === 'garden_full') {
            pendingSwapId = id;
            Audio.playTap();
            paint();
          }
        });
      });
      body.querySelectorAll('[data-rel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-rel');
          if (pendingReleaseId !== id) {
            pendingReleaseId = id;
            Audio.playTap();
            paint();
            return;
          }
          var res = Economy.releaseChao(save, id);
          if (res.ok) {
            Audio.playGentleTry();
            ctx.onPersist();
          }
          pendingReleaseId = null;
          paint();
        });
      });
    }
    paint();
  }

  // ---- 9. Doctor Clinic Modal (~25% Height 3D Preview, 3D Model Switcher Thumbnails, Stat Grades, Hidden Evolution & Idle Moves) ----
  function renderDoctorModal(body, ctx) {
    var save = ctx.save;
    var chao = getActiveChao(save);
    var pendingDocSet = new Set(Array.isArray(save.pendingEvolutionIds) ? save.pendingEvolutionIds : []);
    var isDocCocooned = pendingDocSet.has(chao.id);
    var alignPct = Math.round(((chao.alignmentScore || 0) + 100) / 2);

    var chaoSwitcher = save.chao.map(function (c) {
      var cCoc = pendingDocSet.has(c.id);
      return '<button type="button" class="cp-chao-chip ' + (c.id === chao.id ? 'is-active' : '') + '" data-doc-chao="' + c.id + '">' +
        chaoThumbHtml(c, 30) + '<span>' + (cCoc ? c.name + ' (Cocoon)' : c.name) + '</span></button>';
    }).join('');

    // Hidden grade boost mechanic: show ONLY the letter grade (E..S) — ZERO % numbers!
    var gradeRows = Catalog.STATS.map(function (k) {
      var gId = (chao.grades && chao.grades[k]) || 'C';
      var gm = Catalog.GRADE_META[gId] || Catalog.GRADE_META.C;
      return '<div class="cp-doc-grade-row">' +
        Icons.stat(k, 26) +
        '<span class="cp-doc-stat-name">' + Catalog.STAT_META[k].label + '</span>' +
        '<span class="cp-doc-lv">Lv.' + chao.stats[k].level + '</span>' +
        '<span class="cp-grade-badge" style="color:' + gm.color + ';background:' + gm.bg + ';border-color:' + gm.color + '">' + gId + '</span>' +
        '</div>';
    }).join('');

    // Breeding requires Heart Fruit + two evolved Chao (ZERO evolution spoilers!)
    var heartCount = (save.inventory && save.inventory.fruits && save.inventory.fruits.heart_fruit) || 0;
    var hasOtherEvolved = chao.evolved === true && save.chao.some(function (c) { return c && c.id !== chao.id && c.evolved === true; });
    var eligibleMates = Economy.getEligibleBreedPartners ? Economy.getEligibleBreedPartners(save, chao.id) : [];
    var nestFull = save.eggs.length >= 6;
    var breedHtml = '';
    if (isDocCocooned) {
      breedHtml = '<div class="cp-empty-note" data-testid="doctor-cocooned-note">Tap the glowing cocoon first!</div>';
    } else if (chao.evolved === true && nestFull) {
      breedHtml = '<div class="cp-empty-note" data-testid="breed-locked-note">Egg nest is full (6/6).</div>';
    } else if (hasOtherEvolved) {
      var heartBtnHtml = !chao.heartReady
        ? '<div class="cp-inv-row">' +
            '<button type="button" class="cp-btn cp-btn-soft" data-heart-fruit="' + chao.id + '" data-testid="give-heart-fruit-btn"' + (heartCount < 1 ? ' disabled' : '') + '>' +
            Icons.fruit('heart_fruit', 26) +
            '<span>' + (heartCount >= 1 ? 'Give Heart Fruit (' + heartCount + ')' : 'Need Heart Fruit (0)') + '</span>' +
            '</button>' +
          '</div>'
        : '<div class="cp-empty-note" data-testid="heart-ready-note">Heart ready! Choose a partner.</div>';
      var filteredMates = eligibleMates.filter(function (m) { return !pendingDocSet.has(m.id); });
      var partnersHtml = filteredMates.length > 0
        ? '<div class="cp-sec-title">Breed With</div>' +
          '<div class="cp-inv-row">' +
          filteredMates.map(function (m) {
            return '<button type="button" class="cp-btn cp-btn-soft" data-breed="' + m.id + '">' +
              chaoThumbHtml(m, 28) + '<span>' + chao.name + ' + ' + m.name + '</span></button>';
          }).join('') +
          '</div>'
        : '';
      breedHtml = '<div class="cp-doc-heart-box" data-testid="doctor-heart-breed-box">' +
        heartBtnHtml +
        partnersHtml +
        '</div>';
    }

    var docDescriptor = (chao.evolved === true && Economy.getAdultDescriptor)
      ? Economy.getAdultDescriptor(chao)
      : null;
    var docDescriptorHtml = docDescriptor
      ? '<div class="cp-doc-descriptor" data-testid="doctor-adult-descriptor">' + docDescriptor + '</div>'
      : '';

    body.innerHTML =
      '<div class="cp-chao-switcher" data-testid="doctor-switcher">' + chaoSwitcher + '</div>' +
      '<div class="cp-doc-stage-card">' +
      '<div class="cp-doc-preview-lg" id="cp-doc-preview" data-testid="doctor-chao-preview" aria-label="' + chao.name + ' 3D preview"></div>' +
      '<div class="cp-doc-vitals-col">' +
      '<strong>' + chao.name + '</strong>' +
      docDescriptorHtml +
      '<div class="cp-doc-vitals">' +
      '<div><span>Mood</span><strong>' + Math.round(chao.mood || 85) + '%</strong></div>' +
      '<div><span>Belly</span><strong>' + Math.round(chao.belly || 85) + '%</strong></div>' +
      '<div><span>Stamina</span><strong>' + Math.round(chao.stamina || 100) + '%</strong></div>' +
      '</div></div></div>' +
      '<div class="cp-doc-align-bar"><span class="is-dark">Fierce</span><div class="cp-align-track"><div class="cp-align-pin" style="left:' + alignPct + '%"></div></div><span class="is-hero">Kind</span></div>' +
      '<div class="cp-sec-title">Stat Grades</div>' +
      '<div class="cp-doc-grades">' + gradeRows + '</div>' +
      breedHtml;

    var previewMount = body.querySelector('#cp-doc-preview');
    var docPreview = null;
    try {
      if (MiniScene && MiniScene.createDoctorPreview) {
        docPreview = MiniScene.createDoctorPreview(previewMount, chao, 'breathing');
      }
    } catch (err) {
      console.warn('Doctor 3D preview fallback:', err);
    }
    var cleanupDoc = function () {
      if (docPreview) {
        docPreview.dispose();
        docPreview = null;
      }
    };
    ctx.setCleanup(cleanupDoc);

    body.querySelectorAll('[data-doc-chao]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        cleanupDoc();
        save.selectedChaoId = btn.getAttribute('data-doc-chao');
        Audio.playTap();
        ctx.onPersist();
        ctx.onSyncGarden();
        renderDoctorModal(body, ctx);
      });
    });

    body.querySelectorAll('[data-heart-fruit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cid = btn.getAttribute('data-heart-fruit');
        if (pendingDocSet.has(cid)) {
          Audio.playGentleTry();
          if (ctx.onToast) ctx.onToast('Tap the glowing cocoon first!', '#80deea');
          return;
        }
        var res = Economy.applyHeartFruit ? Economy.applyHeartFruit(save, cid) : { ok: false };
        if (res.ok) {
          Audio.playLevelUp();
          ctx.onPersist();
          ctx.onSyncGarden();
          cleanupDoc();
          renderDoctorModal(body, ctx);
        } else {
          Audio.playGentleTry();
        }
      });
    });

    body.querySelectorAll('[data-breed]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mateId = btn.getAttribute('data-breed');
        if (pendingDocSet.has(chao.id) || pendingDocSet.has(mateId)) {
          Audio.playGentleTry();
          if (ctx.onToast) ctx.onToast('Tap the glowing cocoon first!', '#80deea');
          return;
        }
        var res = Economy.breedChao(save, chao.id, mateId);
        if (res.ok) {
          Audio.playLevelUp();
          renderConfetti(body);
          if (ctx.onEggLaid) ctx.onEggLaid(-5.25, -1.65);
          ctx.onPersist();
          ctx.onSyncGarden();
          cleanupDoc();
          renderDoctorModal(body, ctx);
        } else {
          Audio.playGentleTry();
        }
      });
    });
  }

  function mountWelcomeStage(body, titleText, subText, chao, ctx, previewTestId) {
    renderConfetti(body);
    body.innerHTML =
      '<div class="cp-welcome-stage">' +
      '<div class="cp-welcome-preview" id="cp-welcome-preview" data-testid="' + previewTestId + '"></div>' +
      '<div class="cp-big-label">' + titleText + '</div>' +
      '<div class="cp-sub-label">' + subText + '</div>' +
      '<button type="button" class="cp-btn cp-btn-primary" id="cp-hatch-done">Play!</button>' +
      '</div>';

    var mount = body.querySelector('#cp-welcome-preview');
    var welcome3d = null;
    try {
      if (MiniScene && MiniScene.createWelcomePreview) {
        welcome3d = MiniScene.createWelcomePreview(mount, chao);
      } else if (MiniScene && MiniScene.createDoctorPreview) {
        welcome3d = MiniScene.createDoctorPreview(mount, chao, 'big_cheer');
      }
    } catch (err) {
      console.warn('Welcome 3D preview fallback:', err);
    }
    ctx.setCleanup(function () {
      if (welcome3d) {
        welcome3d.dispose();
        welcome3d = null;
      }
    });
    body.querySelector('#cp-hatch-done').addEventListener('click', ctx.onClose);
  }

  // ---- 10. Welcome Hatched Modal (Live Close-Up 3D Model View Replacing Egg SVG!) ----
  function renderWelcomeHatchedModal(body, chao, sentToDaycare, ctx) {
    var note = sentToDaycare
      ? (sentToDaycare.id === chao.id
        ? chao.name + ' moved to Daycare!'
        : sentToDaycare.name + ' moved to Daycare to make room!')
      : 'Say hello to ' + chao.name + '!';
    mountWelcomeStage(body, 'Welcome ' + chao.name + '!', note, chao, ctx, 'welcome-chao-preview');
  }

  // ---- 10b. Evolution Reveal Modal (Reuses Welcome Hatched Stage + Adult Descriptor!) ----
  function renderEvolutionRevealModal(body, chao, ctx) {
    var descriptor = (Economy.getAdultDescriptor && Economy.getAdultDescriptor(chao)) || 'Adult Chao';
    mountWelcomeStage(body, chao.name + '!', descriptor, chao, ctx, 'evolution-chao-preview');
  }

  // ---- 11. Daycare / Release Picker When Hatching an Egg Into a Full Garden ----
  function renderDaycareChoiceModal(body, eggId, needRelease, ctx) {
    var save = ctx.save;
    var maxActive = Catalog.MAX_ACTIVE_CHAO || 5;
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;

    function finishHatch(res) {
      if (!res || !res.ok) {
        Audio.playGentleTry();
        return;
      }
      Audio.playHatchPop();
      ctx.onPersist();
      ctx.onSyncGarden();
      if (!res.sentToDaycare || res.sentToDaycare.id !== res.chao.id) {
        ctx.onCelebrate(res.chao.id, '#ff80ab');
      }
      renderWelcomeHatchedModal(body, res.chao, res.sentToDaycare, ctx);
    }

    function showDaycarePicker(releaseDaycareId) {
      var cards = save.chao.map(function (c) {
        return '<button type="button" class="cp-daycare-card" data-dc-pick="' + c.id + '">' +
          chaoThumbHtml(c, 48) +
          '<strong>' + c.name + '</strong>' +
          '<span>Move to Daycare</span></button>';
      }).join('');
      cards += '<button type="button" class="cp-daycare-card is-newborn" data-dc-pick="__NEW__">' +
        Icons.ui('star', 44, '#ff7043') +
        '<strong>New Baby</strong>' +
        '<span>Move to Daycare</span></button>';

      body.innerHTML =
        '<div class="cp-big-label" style="text-align:center">Garden Full (' + maxActive + '/' + maxActive + ')</div>' +
        '<div class="cp-sub-label">Pick which Chao moves to Daycare!</div>' +
        '<div class="cp-daycare-grid">' + cards + '</div>' +
        '<div class="cp-action-row"><button type="button" class="cp-btn cp-btn-soft" id="cp-hatch-cancel">Cancel</button></div>';

      body.querySelector('#cp-hatch-cancel').addEventListener('click', ctx.onClose);
      body.querySelectorAll('[data-dc-pick]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var pickId = btn.getAttribute('data-dc-pick');
          finishHatch(Economy.hatchEggWithDaycareChoice(save, eggId, pickId, releaseDaycareId));
        });
      });
    }

    if (needRelease) {
      var confirmId = null;
      function paintRel() {
        var cards = save.daycare.map(function (c) {
          var isC = confirmId === c.id;
          return '<button type="button" class="cp-daycare-card ' + (isC ? 'is-release-confirm' : '') + '" data-rel-pick="' + c.id + '">' +
            chaoThumbHtml(c, 44) +
            '<strong>' + c.name + '</strong>' +
            '<span class="cp-release-label">' + (isC ? 'Tap Again' : 'Release') + '</span></button>';
        }).join('');
        body.innerHTML =
          '<div class="cp-big-label" style="text-align:center">Daycare Full (' + maxDaycare + '/' + maxDaycare + ')</div>' +
          '<div class="cp-sub-label">Pick 1 Chao to release and make room.</div>' +
          '<div class="cp-daycare-grid">' + cards + '</div>' +
          '<div class="cp-action-row"><button type="button" class="cp-btn cp-btn-soft" id="cp-rel-cancel">Cancel</button></div>';
        body.querySelector('#cp-rel-cancel').addEventListener('click', ctx.onClose);
        body.querySelectorAll('[data-rel-pick]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var rid = btn.getAttribute('data-rel-pick');
            if (confirmId !== rid) {
              confirmId = rid;
              Audio.playTap();
              paintRel();
              return;
            }
            Audio.playTap();
            showDaycarePicker(rid);
          });
        });
      }
      paintRel();
      return;
    }

    showDaycarePicker(null);
  }

  // Legacy wrapper for any direct call
  function renderHatchModal(body, ctx) {
    var save = ctx.save;
    if (!save.eggs || !save.eggs.length) {
      body.innerHTML =
        '<div class="cp-center-col">' +
        Icons.ui('shop', 64) +
        '<div class="cp-big-label">Nest is Empty</div>' +
        '<button type="button" class="cp-btn cp-btn-primary" id="cp-hatch-shop">Visit Shop</button>' +
        '</div>';
      body.querySelector('#cp-hatch-shop').addEventListener('click', ctx.onOpenShop);
      return;
    }
    var egg = save.eggs[0];
    var res = Economy.hatchEgg(save, egg.id);
    if (res.ok) {
      Audio.playHatchPop();
      ctx.onPersist();
      ctx.onSyncGarden();
      ctx.onCelebrate(res.chao.id, '#ff80ab');
      renderWelcomeHatchedModal(body, res.chao, null, ctx);
    } else if (res.reason === 'daycare_full') {
      renderDaycareChoiceModal(body, egg.id, true, ctx);
    } else if (res.reason === 'garden_full') {
      renderDaycareChoiceModal(body, egg.id, false, ctx);
    }
  }

  // ---- 12. Classroom Menu (Doctor-style Chao Switcher + Only Available Classes + 10s Close-Up!) ----
  function renderClassroomModal(body, ctx, selectedChaoId, activeClassId) {
    var save = ctx.save;
    var chaoList = save.chao || [];
    if (!chaoList.length) {
      body.innerHTML = '<div class="cp-empty-note">Hatch a Chao to visit the Classroom!</div>';
      return;
    }
    var pickId = selectedChaoId || save.selectedChaoId || chaoList[0].id;
    var chao = chaoList.find(function (c) { return c.id === pickId; }) || chaoList[0];
    save.selectedChaoId = chao.id;

    // Active 10-second head-on close-up animation view
    if (activeClassId) {
      var clsDef = (Catalog.CLASS_MAP && Catalog.CLASS_MAP[activeClassId]) || { id: activeClassId, name: activeClassId, desc: '', color: '#ffb300', bg: '#fff3e0' };
      var completedOnce = false;
      var skipRequested = false;
      var skipTimer = 0;
      var classScene = null;
      var fallbackTimer = 0;
      var startMs = performance.now();

      body.innerHTML =
        '<div class="cp-class-stage" data-testid="classroom-stage">' +
        '<div class="cp-class-stage-head">' +
        '<div class="cp-class-stage-title">' + getClassPhotoHtml(clsDef.id, 38, 'cp-class-photo-sm') + '<span>' + chao.name + ' &mdash; ' + clsDef.name + '</span></div>' +
        '</div>' +
        '<div class="cp-class-canvas-wrap">' +
        '<div class="cp-class-canvas" id="cp-class-canvas" data-testid="classroom-canvas" style="background:' + clsDef.bg + '"></div>' +
        '<button type="button" class="cp-class-skip-btn" id="cp-class-skip" data-testid="classroom-skip">Skip</button>' +
        '</div>' +
        '<div class="cp-class-progress" aria-label="Class progress"><div class="cp-class-progress-fill" id="cp-class-progress-fill" style="background:' + clsDef.color + '"></div></div>' +
        '<div class="cp-sub-label" id="cp-class-status">' + (clsDef.desc || 'Practicing!') + '</div>' +
        '</div>';

      var progFill = body.querySelector('#cp-class-progress-fill');
      var skipBtn = body.querySelector('#cp-class-skip');
      var statusEl = body.querySelector('#cp-class-status');

      function getElapsedSec() {
        if (classScene && classScene.getElapsed) return classScene.getElapsed();
        return (performance.now() - startMs) / 1000;
      }

      function markComplete() {
        if (completedOnce) return;
        completedOnce = true;
        if (Economy.completeClass) Economy.completeClass(chao, clsDef.id);
        if (ctx.onClassComplete) ctx.onClassComplete(chao.id, clsDef.id);
        ctx.onPersist();
        ctx.onSyncGarden();
      }

      function showFinishedCard() {
        disposeScene();
        markComplete();
        Audio.playLevelUp();
        renderConfetti(body);
        body.innerHTML =
          '<div class="cp-class-done-card" data-testid="classroom-done">' +
          '<div class="cp-class-done-icon">' + getClassPhotoHtml(clsDef.id, 96, 'cp-class-photo-done') + '</div>' +
          '<div class="cp-big-label">' + chao.name + ' learned ' + clsDef.name + '!</div>' +
          '<div class="cp-sub-label">Tap ' + chao.name + ' in the garden to see it!</div>' +
          '<div class="cp-action-row">' +
          '<button type="button" class="cp-btn cp-btn-primary" id="cp-class-more" data-testid="classroom-back">Classes</button>' +
          '<button type="button" class="cp-btn cp-btn-soft" id="cp-class-close">Done</button>' +
          '</div></div>';
        body.querySelector('#cp-class-more').addEventListener('click', function () {
          Audio.playTap();
          renderClassroomModal(body, ctx, chao.id, null);
        });
        body.querySelector('#cp-class-close').addEventListener('click', function () {
          Audio.playTap();
          ctx.onClose();
        });
      }

      function disposeScene() {
        window.clearTimeout(skipTimer);
        window.clearInterval(fallbackTimer);
        skipTimer = 0;
        fallbackTimer = 0;
        if (classScene) {
          classScene.dispose();
          classScene = null;
        }
      }

      ctx.setCleanup(function () {
        var elSec = getElapsedSec();
        disposeScene();
        if (!completedOnce && (elSec >= 2.0 || skipRequested)) {
          markComplete();
        }
      });

      var mount = body.querySelector('#cp-class-canvas');
      try {
        if (MiniScene && MiniScene.createClassroomScene) {
          classScene = MiniScene.createClassroomScene(mount, chao, clsDef.id, {
            duration: 10.0,
            onProgress: function (pct) {
              if (progFill) progFill.style.width = Math.round(Math.min(1, pct) * 100) + '%';
            },
            onComplete: function () {
              showFinishedCard();
            },
          });
        }
      } catch (err) {
        console.warn('Classroom 3D scene fallback:', err);
      }

      if (!classScene) {
        fallbackTimer = window.setInterval(function () {
          var elSec = getElapsedSec();
          if (progFill) progFill.style.width = Math.round(Math.min(1, elSec / 10.0) * 100) + '%';
          if (elSec >= 10.0) showFinishedCard();
        }, 100);
      }

      skipBtn.addEventListener('click', function () {
        if (completedOnce) return;
        skipRequested = true;
        Audio.playTap();
        var elSec = getElapsedSec();
        if (elSec >= 2.0) {
          showFinishedCard();
        } else {
          skipBtn.disabled = true;
          skipBtn.textContent = 'Finishing...';
          if (statusEl) statusEl.textContent = 'Almost done!';
          var waitMs = Math.max(80, Math.round((2.0 - elSec) * 1000));
          window.clearTimeout(skipTimer);
          skipTimer = window.setTimeout(function () {
            showFinishedCard();
          }, waitMs);
        }
      });
      return;
    }

    // Selector view (matches Doctor layout: 5 Chao switcher + live preview + available class cards ONLY)
    var chaoSwitcher = chaoList.map(function (c) {
      var active = c.id === chao.id;
      var hasNew = Array.isArray(c.unseenClasses) && c.unseenClasses.length > 0;
      return '<button type="button" class="cp-switch-btn ' + (active ? 'is-active' : '') + '" data-cls-chao="' + c.id + '">' +
        chaoThumbHtml(c, 30) +
        '<span>' + c.name + '</span>' +
        (hasNew ? '<em class="cp-new-dot" aria-label="New Class"></em>' : '') +
        '</button>';
    }).join('');

    var available = Economy.getAvailableClasses ? Economy.getAvailableClasses(chao) : [];
    var unseenSet = new Set(Array.isArray(chao.unseenClasses) ? chao.unseenClasses : []);
    var doneCount = Array.isArray(chao.completedClasses) ? chao.completedClasses.length : 0;

    var totalClasses = Array.isArray(Catalog.CLASSES) ? Catalog.CLASSES.length : 17;
    var emptyMsg = doneCount >= totalClasses
      ? (chao.name + ' completed every class! All classes complete!')
      : (chao.name + ' finished every open class! Try playing jobs or cups to discover more.');

    var isChaoCocooned = Array.isArray(save.pendingEvolutionIds) && save.pendingEvolutionIds.indexOf(chao.id) >= 0;
    var cardsHtml = isChaoCocooned
      ? '<div class="cp-empty-note" data-testid="classroom-cocooned">' + chao.name + ' is resting in a glowing cocoon! Tap it in the garden first.</div>'
      : available.length
        ? '<div class="cp-class-grid" data-testid="classroom-list">' + available.map(function (cid) {
            var def = (Catalog.CLASS_MAP && Catalog.CLASS_MAP[cid]) || { id: cid, name: cid, desc: '', color: '#ffb300', bg: '#fff3e0' };
            var isNew = unseenSet.has(cid);
            return '<button type="button" class="cp-class-card" data-class-pick="' + cid + '" data-testid="class-card-' + cid + '" style="background:' + def.bg + ';border-color:' + def.color + '">' +
              (isNew ? '<span class="cp-new-class-badge">New Class!</span>' : '') +
              '<div class="cp-class-icon">' + getClassPhotoHtml(cid, 88, 'cp-class-photo') + '</div>' +
              '<strong>' + def.name + '</strong>' +
              '<span>' + (def.desc || '') + '</span>' +
              '</button>';
          }).join('') + '</div>'
        : '<div class="cp-empty-note" data-testid="classroom-empty">' + emptyMsg + '</div>';

    body.innerHTML =
      '<div class="cp-chao-switcher" data-testid="classroom-switcher">' + chaoSwitcher + '</div>' +
      '<div class="cp-doc-stage-card cp-class-hero">' +
      '<div class="cp-doc-preview-lg" id="cp-class-preview" data-testid="classroom-chao-preview" aria-label="' + chao.name + ' 3D preview"></div>' +
      '<div class="cp-doc-vitals-col">' +
      '<strong>' + chao.name + '</strong>' +
      '<div class="cp-class-stat-chip">' + Icons.ui('classroom', 20) + '<span>' + doneCount + ' learned</span></div>' +
      '</div></div>' +
      '<div class="cp-sec-title">Classes</div>' +
      cardsHtml;

    var previewMount = body.querySelector('#cp-class-preview');
    var clsPreview = null;
    try {
      if (MiniScene && MiniScene.createDoctorPreview) {
        clsPreview = MiniScene.createDoctorPreview(previewMount, chao, 'breathing');
      }
    } catch (err) {
      console.warn('Classroom preview fallback:', err);
    }

    var sawUnseen = unseenSet.size > 0;
    function cleanupPicker() {
      if (clsPreview) {
        clsPreview.dispose();
        clsPreview = null;
      }
      if (sawUnseen && Economy.markClassesSeen) {
        sawUnseen = false;
        Economy.markClassesSeen(chao);
        ctx.onPersist();
      }
    }
    ctx.setCleanup(cleanupPicker);

    body.querySelectorAll('[data-cls-chao]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        cleanupPicker();
        var nextId = btn.getAttribute('data-cls-chao');
        save.selectedChaoId = nextId;
        Audio.playTap();
        ctx.onPersist();
        ctx.onSyncGarden();
        renderClassroomModal(body, ctx, nextId, null);
      });
    });

    body.querySelectorAll('[data-class-pick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cid = btn.getAttribute('data-class-pick');
        cleanupPicker();
        Audio.playTap();
        renderClassroomModal(body, ctx, chao.id, cid);
      });
    });
  }

  root.ChaoPlayOverlays = {
    renderLearningModal: renderLearningModal,
    renderCapsuleModal: renderCapsuleModal,
    renderHelpWantedModal: renderHelpWantedModal,
    renderCompetitionsModal: renderCompetitionsModal,
    renderShopPanel: renderShopPanel,
    renderShopModal: renderShopModal,
    renderStorageModal: renderStorageModal,
    renderCareModal: renderCareModal,
    renderDaycareModal: renderDaycareModal,
    renderDoctorModal: renderDoctorModal,
    renderClassroomModal: renderClassroomModal,
    renderShrineModal: renderDaycareModal,
    renderWelcomeHatchedModal: renderWelcomeHatchedModal,
    renderEvolutionRevealModal: renderEvolutionRevealModal,
    renderDaycareChoiceModal: renderDaycareChoiceModal,
    renderHatchModal: renderHatchModal,
  };
})(typeof window !== 'undefined' ? window : globalThis);

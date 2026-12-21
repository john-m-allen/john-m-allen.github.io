/* Chao Play — Interactive UI Overlays (Forced Random Games + 3D Activity Stage, Capsule, Jobs, Competitions, Shop, Care, Daycare, Doctor, Hatch) */
(function (root) {
  'use strict';

  var Catalog = root.ChaoPlayCatalog;
  var Economy = root.ChaoPlayEconomy;
  var Addition = root.ChaoPlayAddition;
  var TraceLetter = root.ChaoPlayTraceLetter;
  var Puzzles = root.ChaoPlayPuzzles;
  var Competitions = root.ChaoPlayCompetitions;
  var Shop = root.ChaoPlayShop;
  var RaceScene = root.ChaoPlayRaceScene;
  var MiniScene = root.ChaoPlayMiniScene;
  var Icons = root.ChaoPlayIcons;
  var Audio = root.ChaoPlayAudio;
  var Voice = root.ChaoPlayVoice;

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

  function getJobBadgeLabel(jobId) {
    if (!jobId) return 'Play Time!';
    var job = Catalog.JOBS.find(function (j) { return j.id === jobId; });
    return job ? job.name : 'Play Time!';
  }

  // ---- 1. Forced Random Learning Mini-Game w/ Live 3D Activity Window Above! ----
  function renderLearningModal(body, mode, ctx, jobId) {
    var save = ctx.save;
    var activeChao = getActiveChao(save);
    var activeTab = mode || 'addition';

    // NO tab switcher! Forced single random game per attempt, live 3D Chao activity diorama above!
    body.innerHTML =
      '<div class="cp-learn-split">' +
      '<div class="cp-activity-wrap">' +
      '<div class="cp-activity-stage" id="cp-activity-stage" data-testid="activity-stage"></div>' +
      '<div class="cp-activity-badge">' + (activeChao ? activeChao.name : 'Chao') + ' · ' + getJobBadgeLabel(jobId) + '</div>' +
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
      Voice.speak(prob.promptText);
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
          Icons.fruit(prob.hintFruit, 22) + '<span>' + (showHint ? 'Hide Hint' : 'Peek Hint') + '</span></button>' +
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
              Voice.speak('Yes! ' + prob.a + ' plus ' + prob.b + ' is ' + prob.answer + '!');
              renderConfetti(body);
              window.setTimeout(function () { ctx.onExerciseComplete('addition', jobId || null); }, 650);
            } else {
              btn.classList.add('is-try');
              Audio.playGentleTry();
              Voice.speak('Try again! Peek at the fruits if you want.');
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
      Voice.speak('Trace the letter ' + letter + '! ' + session.sound + '.');

      stage.innerHTML =
        '<div class="cp-trace-head">' +
        '<span class="cp-trace-letter-pill">' + letter + '</span>' +
        '<button type="button" class="cp-btn cp-btn-soft cp-icon-mini" id="cp-trace-speak" aria-label="Say letter">' + Icons.ui('voice', 24) + '</button>' +
        '<span class="cp-trace-step" id="cp-trace-step">1 / ' + session.strokes.length + '</span>' +
        '</div>' +
        '<div class="cp-trace-wrap" id="cp-trace-wrap">' +
        '<svg id="cp-trace-svg" class="cp-trace-svg" viewBox="0 0 100 100" aria-hidden="true"></svg>' +
        '<canvas id="cp-trace-canvas" class="cp-trace-canvas" width="320" height="320"></canvas>' +
        '</div>';

      stage.querySelector('#cp-trace-speak').addEventListener('click', function () {
        Voice.speak('Trace the letter ' + letter + '! ' + session.sound + '.');
      });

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
          Voice.speak('Great job! You traced ' + letter + '!');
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

    // ---- Puzzle Game (4-6 Piece Drag-and-Drop / Tap-to-Snap!) ----
    var puzzle = Puzzles.generatePuzzle();
    var selectedPieceId = null;
    Voice.speak(puzzle.voice);

    function paintPuzzle() {
      var targetsHtml = puzzle.targets.map(function (t) {
        var done = puzzle.placedIds.indexOf(t.id) >= 0;
        return '<button type="button" class="cp-pz-slot ' + (done ? 'is-done' : '') + '" data-target="' + t.id + '">' +
          '<div class="cp-pz-art ' + (done ? '' : 'is-shadow') + '">' + Icons.puzzleShape(t.shape, 46) + '</div>' +
          '</button>';
      }).join('');

      var trayHtml = puzzle.tray.map(function (p) {
        var done = puzzle.placedIds.indexOf(p.id) >= 0;
        if (done) return '<div class="cp-pz-piece is-used"></div>';
        return '<button type="button" class="cp-pz-piece ' + (selectedPieceId === p.id ? 'is-selected' : '') + '" data-piece="' + p.id + '">' +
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
            Voice.speak('Puzzle complete! Awesome job!');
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

  // ---- 2. Prize Capsule Burst Modal (Shows Instant Job Reward Automatically!) ----
  function renderCapsuleModal(body, capsule, ctx) {
    var opened = false;
    function paint() {
      if (!opened) {
        body.innerHTML =
          '<div class="cp-capsule-stage">' +
          '<button type="button" class="cp-capsule-tap" id="cp-cap-btn">' + Icons.ui('capsule', 124) + '</button>' +
          '<div class="cp-big-label">Tap to Open!</div>' +
          (ctx.jobReward && ctx.jobReward.ok
            ? '<div class="cp-pill-note">' + Icons.coin(22) + '<span>+' + ctx.jobReward.goldEarned + ' Gold · +' + ctx.jobReward.xpEarned + ' XP!</span></div>'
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
        var fDef = Catalog.FRUITS[capsule.fruitId];
        var rewardsHtml = '<div class="cp-loot-item">' + Icons.fruit(capsule.fruitId, 52) + '<span>' + fDef.name + '</span></div>';
        if (capsule.animalId) {
          var aDef = Catalog.ANIMALS[capsule.animalId];
          rewardsHtml += '<div class="cp-loot-item">' + Icons.animal(capsule.animalId, 52) + '<span>' + aDef.name + '</span></div>';
        } else {
          capsule.drives.forEach(function (st) {
            rewardsHtml += '<div class="cp-loot-item">' + Icons.ui('drive', 52, Catalog.STAT_META[st].color) + '<span>' + Catalog.STAT_META[st].label + ' +10</span></div>';
          });
        }
        var jobNote = ctx.jobReward && ctx.jobReward.ok
          ? '<div class="cp-pill-note">' + Icons.coin(22) + '<span>+' + ctx.jobReward.goldEarned + ' Gold · ' + ctx.jobReward.job.name + ' Done!</span></div>'
          : '';
        body.innerHTML =
          '<div class="cp-capsule-stage">' +
          '<div class="cp-loot-row">' + rewardsHtml + '</div>' +
          jobNote +
          '<div class="cp-action-row">' +
          '<button type="button" class="cp-btn cp-btn-primary" id="cp-cap-give">' + Icons.ui('bag', 24) + '<span>Give to Chao</span></button>' +
          '<button type="button" class="cp-btn cp-btn-soft" id="cp-cap-ok">Done</button>' +
          '</div></div>';
        body.querySelector('#cp-cap-give').addEventListener('click', ctx.onOpenCare);
        body.querySelector('#cp-cap-ok').addEventListener('click', ctx.onClose);
      }
    }
    paint();
  }

  // ---- 3. Help Wanted Board Modal (Instant No-Timer Jobs -> Random Activity Game!) ----
  function renderHelpWantedModal(body, ctx) {
    var save = ctx.save;
    var activeChao = getActiveChao(save);

    var jobsHtml = Catalog.JOBS.map(function (j) {
      var stLv = (activeChao.stats[j.stat] && activeChao.stats[j.stat].level) || 1;
      var gold = Economy.computeJobGold(stLv);
      return '<button type="button" class="cp-job-card" data-job="' + j.id + '" style="border-color:' + j.color + '">' +
        Icons.stat(j.stat, 48) +
        '<strong>' + j.name + '</strong>' +
        '<span class="cp-job-reward">' + Icons.coin(20) + gold + ' · +5 XP</span>' +
        '</button>';
    }).join('');

    body.innerHTML =
      '<div class="cp-sub-label">Pick a job for <strong>' + activeChao.name + '</strong> — play a game to earn gold right away!</div>' +
      '<div class="cp-job-grid">' + jobsHtml + '</div>';

    body.querySelectorAll('[data-job]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var jid = btn.getAttribute('data-job');
        Audio.playTap();
        if (ctx.onStartJobGame) {
          ctx.onStartJobGame(jid);
        } else if (ctx.onOpenLearn) {
          ctx.onOpenLearn(jid);
        }
      });
    });
  }

  // ---- 4. Competitions Modal (Cups Lv 1..15 & Live Animated 3D Race using Chao .glb!) ----
  function renderCompetitionsModal(body, ctx) {
    var save = ctx.save;
    var activeChao = getActiveChao(save);
    var cupsHtml = Catalog.CUPS.map(function (cup) {
      var won = save.wonCups.indexOf(cup.id) >= 0;
      var themeLabel = cup.trackTheme === 'mushroom' ? 'Mushroom' : cup.trackTheme === 'pond' ? 'Pond' : cup.trackTheme === 'cloud' ? 'Sky' : cup.trackTheme === 'arena' ? 'Arena' : 'Meadow';
      return '<button type="button" class="cp-cup-card ' + (won ? 'is-won' : '') + '" data-cup="' + cup.id + '" style="border-color:' + cup.color + '">' +
        '<div class="cp-cup-top">' + Icons.ui('trophy', 28) + (cup.stat === 'all' ? Icons.ui('star', 22) : Icons.stat(cup.stat, 22)) + '</div>' +
        '<strong>' + cup.name + '</strong>' +
        '<span class="cp-cup-meta">' + (won ? 'Won! · ' : '') + 'Lv.' + cup.recLevel + ' · ' + themeLabel + '</span>' +
        '<span class="cp-cup-reward">' + cup.rewardText + '</span>' +
        '</button>';
    }).join('');
    body.innerHTML =
      '<div class="cp-sub-label">Racing with <strong>' + activeChao.name + '</strong> · Max Stat Lv.20 · Cups Lv.1–15</div>' +
      '<div class="cp-cup-grid">' + cupsHtml + '</div>';

    body.querySelectorAll('[data-cup]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cupId = btn.getAttribute('data-cup');
        var match = Competitions.createMatch(activeChao, cupId);
        if (!match) return;
        Audio.playTap();
        Voice.speak(match.cup.name + '! Tap Cheer to boost ' + activeChao.name + '!');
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
    var isBop = match.cup.eventType === 'bop';
    body.innerHTML =
      '<div class="cp-race-stage">' +
      '<div class="cp-race-hud">' +
      '<div class="cp-sa2-stamina-wrap">' +
      '<div class="cp-sa2-stamina-label"><span>' + match.cup.name + '</span><strong>STAMINA</strong></div>' +
      '<div class="cp-sa2-stamina-bar"><div class="cp-sa2-stamina-fill" id="cp-stam-fill" style="width:100%"></div><div class="cp-sa2-stamina-low" id="cp-stam-low" style="width:20%"></div></div>' +
      '</div>' +
      '<div class="cp-place-badge" id="cp-place-badge">1st</div>' +
      '</div>' +
      '<div class="cp-race-canvas" id="cp-race-canvas"></div>' +
      '<div class="cp-race-controls">' +
      '<button type="button" class="cp-btn cp-btn-cheer" id="cp-cheer-btn">' + Icons.ui(isBop ? 'bonk' : 'alert', 34) + '<span id="cp-cheer-label">' + (isBop ? 'BOP!' : 'CHEER!') + '</span></button>' +
      '</div>' +
      '</div>';

    var raceMount = body.querySelector('#cp-race-canvas');
    var stamFill = body.querySelector('#cp-stam-fill');
    var placeBadge = body.querySelector('#cp-place-badge');
    var cheerBtn = body.querySelector('#cp-cheer-btn');
    var cheerLabel = body.querySelector('#cp-cheer-label');

    var race3d = null;
    try {
      if (RaceScene && RaceScene.createRaceScene) {
        race3d = RaceScene.createRaceScene(raceMount, match);
      }
    } catch (err) {
      console.warn('3D race scene fallback:', err);
    }

    var timerId = 0;

    function refreshRaceUi() {
      var pct = Math.max(0, Math.min(100, (match.stamina / match.maxStamina) * 100));
      if (stamFill) {
        stamFill.style.width = pct + '%';
        stamFill.classList.toggle('is-exhausted', Boolean(match.exhausted));
      }
      if (cheerBtn) {
        cheerBtn.classList.toggle('is-tired', Boolean(match.exhausted));
      }
      if (cheerLabel) {
        cheerLabel.textContent = match.exhausted ? 'Tired...' : (isBop ? 'BOP!' : 'CHEER!');
      }
      var ahead = 0;
      for (var i = 0; i < (match.rivals || []).length; i++) {
        if (match.rivals[i].prog > match.playerProg) ahead += 1;
      }
      if (placeBadge) placeBadge.textContent = formatPlace(ahead + 1);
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

    function cleanupRace() {
      window.clearTimeout(timerId);
      if (race3d) {
        race3d.dispose();
        race3d = null;
      }
    }
    ctx.setCleanup(cleanupRace);

    function tickMatch() {
      if (!document.body.contains(cheerBtn)) { cleanupRace(); return; }
      Competitions.stepMatch(match, 0.05);
      refreshRaceUi();
      if (match.finished) {
        cleanupRace();
        var res = Competitions.finalizeMatchResult(ctx.save, match);
        ctx.onPersist();
        if (res.won) {
          renderConfetti(body);
          Audio.playCheer();
          Voice.speak(match.chaoName + ' won the ' + match.cup.name + '!');
          ctx.onCelebrate(match.chaoId, '#ffd54f');
        } else {
          Audio.playGentleTry();
          Voice.speak('Good try! Placed ' + formatPlace(res.place) + '. Train ' + Catalog.STAT_META[res.recStat].label + ' and play again!');
        }
        var unlockNote = res.newlyUnlocked.length
          ? '<div class="cp-pill-note">' + Icons.ui('star', 22) + '<span>Unlocked: ' + res.newlyUnlocked.join(', ') + '</span></div>'
          : '';
        body.innerHTML =
          '<div class="cp-center-col">' +
          Icons.ui(res.won ? 'trophy' : 'star', 74) +
          '<div class="cp-big-label">' + (res.won ? 'First Place!' : formatPlace(res.place) + ' Place') + '</div>' +
          (res.won ? unlockNote : '<div class="cp-pill-note">' + Icons.stat(res.recStat, 24) + '<span>Boost ' + Catalog.STAT_META[res.recStat].label + ' or Stamina!</span></div>') +
          '<div class="cp-action-row">' +
          '<button type="button" class="cp-btn cp-btn-primary" id="cp-match-back">Cups</button>' +
          (!res.won ? '<button type="button" class="cp-btn cp-btn-soft" id="cp-match-train">' + Icons.ui('pencil', 22) + '<span>Train</span></button>' : '') +
          '</div></div>';
        body.querySelector('#cp-match-back').addEventListener('click', function () { renderCompetitionsModal(body, ctx); });
        var tr = body.querySelector('#cp-match-train');
        if (tr) tr.addEventListener('click', function () { ctx.onOpenLearn(); });
        return;
      }
      timerId = window.setTimeout(tickMatch, 50);
    }
    refreshRaceUi();
    timerId = window.setTimeout(tickMatch, 50);
  }

  // ---- 5. Sonic Advance Left-Docked Shop Panel (Real Helper Face Portraits + Live Delivery!) ----
  function renderShopPanel(panelEl, ctx, initialTab, initialItemId) {
    var save = ctx.save;
    var cat = Shop.getShopCatalog(save);
    var activeChao = getActiveChao(save);
    var tab = initialTab || 'fruits';
    var list = tab === 'fruits' ? cat.fruits : tab === 'hats' ? cat.hats : tab === 'eggs' ? cat.eggs : cat.helpers;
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
          ? (it.active ? 'ON' : 'Use')
          : it.kind === 'hat' && it.owned
            ? (activeChao.hatId === it.id ? 'ON' : 'Wear')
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
    if (selItem) {
      if (!selItem.unlocked) {
        btnLabel = 'Need ' + selItem.unlockLabel;
        btnDisabled = true;
      } else if (selItem.kind === 'hat' && selItem.owned) {
        btnLabel = activeChao.hatId === selItem.id ? 'Take Off' : 'Wear Hat';
        btnClass += ' is-owned';
      } else if (selItem.kind === 'helper' && selItem.owned) {
        btnLabel = selItem.active ? 'Active' : 'Set Active';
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
          : '<div class="cp-adv-stat-grid">' +
            '<div><span>Md</span><b>' + fmtDelta(selItem.moodBoost) + '</b></div>' +
            '<div><span>Bl</span><b>' + fmtDelta(selItem.bellyBoost) + '</b></div>' +
            '<div><span>Sw</span><b>---</b></div>' +
            '<div><span>Fl</span><b>---</b></div>' +
            '<div><span>Ru</span><b>---</b></div>' +
            '<div><span>Po</span><b>---</b></div>' +
            '<div><span>St</span><b>' + fmtDelta(selItem.staminaBoost) + '</b></div>' +
            '</div>') +
        '</div>' +
        '<div class="cp-adv-desc">' +
        '<strong>' + selItem.name + '</strong>' +
        '<p>' + (selItem.desc || '') + '</p>' +
        '</div>' +
        '<button type="button" class="' + btnClass + '" id="cp-adv-action" ' + (btnDisabled ? 'disabled' : '') + '>' + btnLabel + '</button>' +
        '</div>'
      : '';

    panelEl.innerHTML =
      '<div class="cp-adv-shop-head">' +
      '<div class="cp-adv-tabs">' +
      '<button type="button" class="' + (tab === 'fruits' ? 'is-active' : '') + '" data-shoptab="fruits">Fruit</button>' +
      '<button type="button" class="' + (tab === 'hats' ? 'is-active' : '') + '" data-shoptab="hats">Hats</button>' +
      '<button type="button" class="' + (tab === 'eggs' ? 'is-active' : '') + '" data-shoptab="eggs">Eggs</button>' +
      '<button type="button" class="' + (tab === 'helpers' ? 'is-active' : '') + '" data-shoptab="helpers">Helpers</button>' +
      '</div>' +
      '<button type="button" class="cp-adv-close" id="cp-adv-close" aria-label="Close Shop">' + Icons.ui('close', 22) + '</button>' +
      '</div>' +
      '<div class="cp-adv-gold-bar">' + Icons.coin(20) + '<strong class="tabular-nums">x ' + save.gold + '</strong></div>' +
      '<div class="cp-adv-shop-body">' +
      '<div class="cp-adv-list">' + rowsHtml + '</div>' +
      previewHtml +
      '</div>';

    panelEl.querySelector('#cp-adv-close').addEventListener('click', function () {
      Audio.playTap();
      if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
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
        if (selItem.kind === 'fruit') {
          var rf = Shop.buyFruit(save, selItem.id);
          if (rf.ok) {
            Audio.playCoin();
            ctx.onPersist();
            // Close shop & watch the active helper walk over holding the fruit and deliver it live!
            if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
            if (ctx.onDeliverItem) {
              ctx.onDeliverItem(activeChao.id, 'fruit', selItem.id);
              return;
            }
          } else {
            Audio.playGentleTry();
          }
        } else if (selItem.kind === 'hat') {
          if (selItem.owned) {
            var wasOn = activeChao.hatId === selItem.id;
            if (wasOn) {
              Shop.toggleEquipHat(save, activeChao.id, selItem.id);
              Audio.playTap();
              ctx.onPersist();
              ctx.onSyncGarden();
            } else {
              Audio.playTap();
              if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
              if (ctx.onDeliverItem) {
                ctx.onDeliverItem(activeChao.id, 'hat', selItem.id);
                return;
              }
            }
          } else {
            var rh = Shop.buyHat(save, selItem.id);
            if (rh.ok) {
              Audio.playCoin();
              ctx.onPersist();
              if (ctx.onCloseShopPanel) ctx.onCloseShopPanel();
              if (ctx.onDeliverItem) {
                ctx.onDeliverItem(activeChao.id, 'hat', selItem.id);
                return;
              }
            } else {
              Audio.playGentleTry();
            }
          }
        } else if (selItem.kind === 'egg') {
          var re = Shop.buyEgg(save, selItem.id);
          if (re.ok) {
            Audio.playCoin();
            Voice.speak('A new egg is in the nest!');
            ctx.onPersist();
            ctx.onSyncGarden();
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
              Voice.speak(selItem.name + ' joined the garden!');
              ctx.onPersist();
              ctx.onSyncGarden();
              ctx.onCelebrate(activeChao.id, selItem.color);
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

  // ---- 6. Chao Care, Stats, Pet/Bonk, Inventory Feeding & Daycare Button ----
  function renderCareModal(body, ctx) {
    var save = ctx.save;
    var chao = getActiveChao(save);
    var cDef = Catalog.CHAO_COLORS[chao.colorId] || Catalog.CHAO_COLORS.classic;
    var daycareCount = Array.isArray(save.daycare) ? save.daycare.length : 0;
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;

    var chaoSwitcher = save.chao.map(function (c) {
      var cd = Catalog.CHAO_COLORS[c.colorId] || Catalog.CHAO_COLORS.classic;
      return '<button type="button" class="cp-chao-chip ' + (c.id === chao.id ? 'is-active' : '') + '" data-chao="' + c.id + '">' +
        Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 24) + '<span>' + c.name + '</span></button>';
    }).join('');

    var statsHtml = Catalog.STATS.map(function (k) {
      var st = chao.stats[k];
      var pct = Math.min(100, Math.round((st.xp / Catalog.XP_PER_LEVEL) * 100));
      return '<div class="cp-stat-row">' +
        Icons.stat(k, 30) +
        '<div class="cp-stat-meta"><div class="cp-stat-line"><strong>' + Catalog.STAT_META[k].label + '</strong><span>Lv. ' + st.level + '</span></div>' +
        '<div class="cp-stat-bar"><div class="cp-stat-fill" style="width:' + pct + '%;background:' + Catalog.STAT_META[k].color + '"></div></div></div></div>';
    }).join('');

    var itemsHtml = '';
    Object.keys(save.inventory.fruits).forEach(function (fid) {
      var qty = save.inventory.fruits[fid];
      if (qty > 0) {
        itemsHtml += '<button type="button" class="cp-inv-btn" data-give="fruit:' + fid + '">' + Icons.fruit(fid, 38) + '<span class="cp-inv-qty">' + qty + '</span></button>';
      }
    });
    Object.keys(save.inventory.animals).forEach(function (aid) {
      var qty = save.inventory.animals[aid];
      if (qty > 0) {
        itemsHtml += '<button type="button" class="cp-inv-btn" data-give="animal:' + aid + '">' + Icons.animal(aid, 38) + '<span class="cp-inv-qty">' + qty + '</span></button>';
      }
    });
    Object.keys(save.inventory.drives).forEach(function (st) {
      var qty = save.inventory.drives[st];
      if (qty > 0) {
        itemsHtml += '<button type="button" class="cp-inv-btn" data-give="drive:' + st + '">' + Icons.ui('drive', 38, Catalog.STAT_META[st].color) + '<span class="cp-inv-qty">' + qty + '</span></button>';
      }
    });
    if (!itemsHtml) {
      itemsHtml = '<div class="cp-empty-note">Play a Learning Game for prizes!</div>';
    }

    var hatsHtml = '';
    if (save.ownedHats.length > 0) {
      hatsHtml = '<div class="cp-sec-title">Hats</div><div class="cp-inv-row">' +
        save.ownedHats.map(function (hid) {
          var on = chao.hatId === hid;
          return '<button type="button" class="cp-inv-btn ' + (on ? 'is-equipped' : '') + '" data-wear="' + hid + '">' + Icons.hat(hid, 38) + '</button>';
        }).join('') + '</div>';
    }

    body.innerHTML =
      '<div class="cp-chao-switcher">' + chaoSwitcher + '</div>' +
      '<div class="cp-care-head">' +
      Icons.egg(cDef.isRainbow ? 'rainbow' : cDef.primary, cDef.eggSpot, 42) +
      '<div><strong>' + chao.name + '</strong><div class="cp-care-align">Garden ' + save.chao.length + '/' + (Catalog.MAX_ACTIVE_CHAO || 5) + '</div></div>' +
      '<div class="cp-care-btns">' +
      '<button type="button" class="cp-mini-act is-pet" id="cp-act-pet" aria-label="Pet Chao">' + Icons.ui('heart', 28) + '</button>' +
      '<button type="button" class="cp-mini-act is-bonk" id="cp-act-bonk" aria-label="Goofy Bonk">' + Icons.ui('bonk', 28) + '</button>' +
      '</div></div>' +
      '<div class="cp-stats-list">' + statsHtml + '</div>' +
      '<div class="cp-sec-title">Tap to Give</div><div class="cp-inv-row">' + itemsHtml + '</div>' +
      hatsHtml +
      '<div class="cp-action-row" style="margin-top:4px">' +
      '<button type="button" class="cp-btn cp-btn-soft" id="cp-open-daycare" data-testid="btn-open-daycare">' + Icons.ui('heart', 22) + '<span>Daycare (' + daycareCount + '/' + maxDaycare + ')</span></button>' +
      '</div>';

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
      Economy.adjustAlignment(chao, 8);
      chao.mood = Math.min(100, chao.mood + 4);
      Audio.playPet();
      ctx.onPersist();
      ctx.onHop(chao.id, '#ff80ab');
      ctx.onSyncGarden();
      renderCareModal(body, ctx);
    });
    body.querySelector('#cp-act-bonk').addEventListener('click', function () {
      Economy.adjustAlignment(chao, -8);
      Audio.playBonk();
      ctx.onPersist();
      ctx.onBonk(chao.id);
      ctx.onSyncGarden();
      renderCareModal(body, ctx);
    });
    body.querySelectorAll('[data-give]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-give').split(':');
        var res = null;
        if (parts[0] === 'fruit') res = Economy.applyFruitToChao(save, chao.id, parts[1]);
        else if (parts[0] === 'animal') res = Economy.applyAnimalToChao(save, chao.id, parts[1]);
        else if (parts[0] === 'drive') res = Economy.applyDriveToChao(save, chao.id, parts[1]);
        if (res && res.ok) {
          if (res.levelUp || res.levelUps > 0) Audio.playLevelUp();
          else Audio.playChime();
          ctx.onPersist();
          ctx.onSyncGarden();
          ctx.onCelebrate(chao.id, parts[0] === 'drive' ? Catalog.STAT_META[parts[1]].color : '#ffd54f');
          if (res.readyToEvolve && ctx.onTriggerEvolution) {
            ctx.onClose();
            ctx.onTriggerEvolution(chao.id);
            return;
          }
          renderCareModal(body, ctx);
        }
      });
    });
    body.querySelectorAll('[data-wear]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Shop.toggleEquipHat(save, chao.id, btn.getAttribute('data-wear'));
        Audio.playTap();
        ctx.onPersist();
        ctx.onSyncGarden();
        renderCareModal(body, ctx);
      });
    });
  }

  // ---- 7. Daycare Storage Manager (Up to 20 Chao, Swap w/ Garden & Release) ----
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
          var cd = Catalog.CHAO_COLORS[c.colorId] || Catalog.CHAO_COLORS.classic;
          return '<button type="button" class="cp-daycare-card" data-swap-out="' + c.id + '">' +
            Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 44) +
            '<strong>' + c.name + '</strong>' +
            '<span>Send to Daycare</span></button>';
        }).join('');
        body.innerHTML =
          '<div class="cp-big-label" style="text-align:center">Garden is Full (' + maxActive + '/' + maxActive + ')</div>' +
          '<div class="cp-sub-label">Pick which Chao moves to Daycare so <strong>' + (target ? target.name : '') + '</strong> can play!</div>' +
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
        var cd = Catalog.CHAO_COLORS[c.colorId] || Catalog.CHAO_COLORS.classic;
        var isConfirm = pendingReleaseId === c.id;
        return '<div class="cp-daycare-card">' +
          Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 42) +
          '<strong>' + c.name + '</strong>' +
          '<div class="cp-dc-actions">' +
          '<button type="button" class="cp-dc-btn is-bring" data-bring="' + c.id + '">Bring</button>' +
          '<button type="button" class="cp-dc-btn is-rel ' + (isConfirm ? 'is-confirm' : '') + '" data-rel="' + c.id + '">' + (isConfirm ? 'Confirm?' : 'Release') + '</button>' +
          '</div></div>';
      }).join('');

      body.innerHTML =
        '<div class="cp-sub-label">Daycare: <strong>' + save.daycare.length + ' / ' + maxDaycare + '</strong> · Garden: <strong>' + save.chao.length + ' / ' + maxActive + '</strong></div>' +
        (save.daycare.length === 0
          ? '<div class="cp-center-col"><div class="cp-empty-note">Daycare is empty! When your garden has 5 Chao and you hatch another, extra friends stay cozy here.</div></div>'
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

  // ---- 8. Doctor Health Chart Modal (Face-On Live 3D Chao Preview, Fierce/Kind, Letter Grades ONLY — NO %!) ----
  function renderDoctorModal(body, ctx) {
    var save = ctx.save;
    var chao = getActiveChao(save);
    var alignPct = Math.round(((chao.alignmentScore || 0) + 100) / 2);

    var chaoSwitcher = save.chao.map(function (c) {
      var cd = Catalog.CHAO_COLORS[c.colorId] || Catalog.CHAO_COLORS.classic;
      return '<button type="button" class="cp-chao-chip ' + (c.id === chao.id ? 'is-active' : '') + '" data-doc-chao="' + c.id + '">' +
        Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 22) + '<span>' + c.name + '</span></button>';
    }).join('');

    // Hidden grade boost mechanic: show ONLY the letter grade (E, D, C, B, A, S) — ZERO % numbers!
    var gradeRows = Catalog.STATS.map(function (k) {
      var gId = (chao.grades && chao.grades[k]) || 'C';
      var gm = Catalog.GRADE_META[gId] || Catalog.GRADE_META.C;
      return '<div class="cp-doc-grade-row">' +
        Icons.stat(k, 28) +
        '<span class="cp-doc-stat-name">' + Catalog.STAT_META[k].label + '</span>' +
        '<span class="cp-doc-lv">Lv.' + chao.stats[k].level + '</span>' +
        '<span class="cp-grade-badge" style="color:' + gm.color + ';background:' + gm.bg + ';border-color:' + gm.color + '">' + gId + '</span>' +
        '</div>';
    }).join('');

    var canBreed = save.chao.length >= 2 && save.eggs.length < 6;
    var mateOptions = save.chao.filter(function (c) { return c.id !== chao.id; });
    var breedHtml = canBreed
      ? '<div class="cp-doc-breed-box">' +
        '<div class="cp-sec-title">Breed With</div>' +
        '<div class="cp-inv-row">' +
        mateOptions.map(function (m) {
          var md = Catalog.CHAO_COLORS[m.colorId] || Catalog.CHAO_COLORS.classic;
          return '<button type="button" class="cp-btn cp-btn-soft" data-breed="' + m.id + '">' +
            Icons.egg(md.isRainbow ? 'rainbow' : md.primary, md.eggSpot, 26) + '<span>' + chao.name + ' + ' + m.name + '</span></button>';
        }).join('') +
        '</div></div>'
      : '<div class="cp-empty-note">' + (save.eggs.length >= 6 ? 'Egg nest is full (6/6).' : 'Hatch a second Chao to breed together!') + '</div>';

    body.innerHTML =
      '<div class="cp-chao-switcher">' + chaoSwitcher + '</div>' +
      '<div class="cp-doc-header">' +
      '<div class="cp-doc-preview" id="cp-doc-preview" data-testid="doctor-chao-preview" aria-label="' + chao.name + ' 3D preview"></div>' +
      '<div><strong>' + chao.name + ' Health Chart</strong>' +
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
        docPreview = MiniScene.createDoctorPreview(previewMount, chao);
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

    body.querySelectorAll('[data-breed]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mateId = btn.getAttribute('data-breed');
        var res = Economy.breedChao(save, chao.id, mateId);
        if (res.ok) {
          Audio.playLevelUp();
          Voice.speak('A new baby egg is in the nest!');
          renderConfetti(body);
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

  // ---- 9. Egg Hatch Modal (5-Chao Garden Cap -> Daycare Picker -> Release Picker at 20!) ----
  function renderHatchModal(body, ctx) {
    var save = ctx.save;
    if (!Array.isArray(save.daycare)) save.daycare = [];
    var maxActive = Catalog.MAX_ACTIVE_CHAO || 5;
    var maxDaycare = Catalog.MAX_DAYCARE_CHAO || 20;

    if (!save.eggs || save.eggs.length === 0) {
      body.innerHTML =
        '<div class="cp-center-col">' +
        Icons.ui('shop', 64) +
        '<div class="cp-big-label">Nest is Empty</div>' +
        '<button type="button" class="cp-btn cp-btn-primary" id="cp-hatch-shop">Visit Shop</button>' +
        '</div>';
      body.querySelector('#cp-hatch-shop').addEventListener('click', ctx.onOpenShop);
      return;
    }

    function showHatchedSuccess(chao, sentToDaycare) {
      Audio.playHatchPop();
      Voice.speak('Hello ' + chao.name + '!');
      renderConfetti(body);
      ctx.onPersist();
      ctx.onSyncGarden();
      if (!sentToDaycare || sentToDaycare.id !== chao.id) {
        ctx.onCelebrate(chao.id, '#ff80ab');
      }
      var note = sentToDaycare
        ? (sentToDaycare.id === chao.id
          ? chao.name + ' is resting cozily in Daycare!'
          : sentToDaycare.name + ' moved to Daycare to make room for ' + chao.name + '!')
        : 'Visit the Doctor Clinic to check ' + chao.name + '!';
      body.innerHTML =
        '<div class="cp-center-col">' +
        Icons.egg((Catalog.CHAO_COLORS[chao.colorId] || Catalog.CHAO_COLORS.classic).primary, '#fff', 82) +
        '<div class="cp-big-label">Welcome ' + chao.name + '!</div>' +
        '<div class="cp-sub-label">' + note + '</div>' +
        '<button type="button" class="cp-btn cp-btn-primary" id="cp-hatch-done">Play!</button>' +
        '</div>';
      body.querySelector('#cp-hatch-done').addEventListener('click', ctx.onClose);
    }

    function showDaycarePicker(eggId, releaseDaycareId) {
      var cards = save.chao.map(function (c) {
        var cd = Catalog.CHAO_COLORS[c.colorId] || Catalog.CHAO_COLORS.classic;
        return '<button type="button" class="cp-daycare-card" data-dc-pick="' + c.id + '">' +
          Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 44) +
          '<strong>' + c.name + '</strong>' +
          '<span>Send to Daycare</span></button>';
      }).join('');
      cards += '<button type="button" class="cp-daycare-card is-newborn" data-dc-pick="__NEW__">' +
        Icons.ui('star', 44, '#ff7043') +
        '<strong>New Baby</strong>' +
        '<span>Send to Daycare</span></button>';

      body.innerHTML =
        '<div class="cp-big-label" style="text-align:center">Garden Full (' + maxActive + '/' + maxActive + ')</div>' +
        '<div class="cp-sub-label">Pick which Chao goes to Daycare to make room!</div>' +
        '<div class="cp-daycare-grid">' + cards + '</div>' +
        '<div class="cp-action-row"><button type="button" class="cp-btn cp-btn-soft" id="cp-hatch-cancel">Cancel</button></div>';

      body.querySelector('#cp-hatch-cancel').addEventListener('click', function () { renderHatchModal(body, ctx); });
      body.querySelectorAll('[data-dc-pick]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var pickId = btn.getAttribute('data-dc-pick');
          var res = Economy.hatchEggWithDaycareChoice(save, eggId, pickId, releaseDaycareId);
          if (res.ok) {
            showHatchedSuccess(res.chao, res.sentToDaycare);
          } else {
            Audio.playGentleTry();
          }
        });
      });
    }

    function showReleasePicker(eggId) {
      var confirmId = null;
      function paintRel() {
        var cards = save.daycare.map(function (c) {
          var cd = Catalog.CHAO_COLORS[c.colorId] || Catalog.CHAO_COLORS.classic;
          var isC = confirmId === c.id;
          return '<button type="button" class="cp-daycare-card ' + (isC ? 'is-release-confirm' : '') + '" data-rel-pick="' + c.id + '">' +
            Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 40) +
            '<strong>' + c.name + '</strong>' +
            '<span class="cp-release-label">' + (isC ? 'Tap to Release' : 'Release') + '</span></button>';
        }).join('');
        body.innerHTML =
          '<div class="cp-big-label" style="text-align:center">Daycare Full (' + maxDaycare + '/' + maxDaycare + ')</div>' +
          '<div class="cp-sub-label">Pick 1 Chao from Daycare to release and make room.</div>' +
          '<div class="cp-daycare-grid">' + cards + '</div>' +
          '<div class="cp-action-row"><button type="button" class="cp-btn cp-btn-soft" id="cp-rel-cancel">Cancel</button></div>';
        body.querySelector('#cp-rel-cancel').addEventListener('click', function () { renderHatchModal(body, ctx); });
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
            showDaycarePicker(eggId, rid);
          });
        });
      }
      paintRel();
    }

    var eggsHtml = save.eggs.map(function (e) {
      var cDef = Catalog.CHAO_COLORS[e.colorId] || Catalog.CHAO_COLORS.classic;
      return '<button type="button" class="cp-egg-tap" data-hatch="' + e.id + '">' +
        Icons.egg(cDef.isRainbow ? 'rainbow' : cDef.primary, cDef.eggSpot, 78) +
        '<span>' + (e.inheritedGrades ? 'Baby Egg!' : 'Tap to Hatch!') + '</span></button>';
    }).join('');
    body.innerHTML = '<div class="cp-egg-grid">' + eggsHtml + '</div>';
    body.querySelectorAll('[data-hatch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var eid = btn.getAttribute('data-hatch');
        var res = Economy.hatchEgg(save, eid);
        if (res.ok) {
          showHatchedSuccess(res.chao, null);
        } else if (res.reason === 'daycare_full') {
          Audio.playTap();
          showReleasePicker(eid);
        } else if (res.reason === 'garden_full') {
          Audio.playTap();
          showDaycarePicker(eid, null);
        }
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
    renderCareModal: renderCareModal,
    renderDaycareModal: renderDaycareModal,
    renderDoctorModal: renderDoctorModal,
    renderShrineModal: renderDaycareModal,
    renderHatchModal: renderHatchModal,
  };
})(typeof window !== 'undefined' ? window : globalThis);

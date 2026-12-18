// Paw Patrol vs Pokémon - App Controller, Hand-Drawn Art HUD, Dock Interaction, & PWA Shell
(function (root) {
  const Rules = root.PawPokeRules;
  const Art = root.PawPokeArt;
  const Audio = root.PawPokeAudio;
  const SceneApi = root.PawPokeScene;
  const Models = root.PawPokeModels;

  if (!Rules || !SceneApi) return;

  const el = {
    body: document.body,
    canvas: document.getElementById('battle-canvas'),
    popupLayer: document.getElementById('popup-layer'),
    offlineBanner: document.getElementById('offline-banner'),
    hudTop: document.getElementById('hud-top'),
    hudWaveNum: document.getElementById('hud-wave-num'),
    hudWaveClass: document.getElementById('hud-wave-class'),
    hudWaveTitle: document.getElementById('hud-wave-title'),
    hudEndlessCounter: document.getElementById('hud-endless-counter'),
    endlessFlameSlot: document.getElementById('endless-flame-slot'),
    endlessKillsVal: document.getElementById('endless-kills-val'),
    endlessBestVal: document.getElementById('endless-best-val'),
    ryderHpText: document.getElementById('ryder-hp-text'),
    ryderHpClipRect: document.getElementById('ryder-hp-clip-rect'),
    ryderHpCrayonFill: document.getElementById('ryder-hp-crayon-fill'),
    ryderHpKnob: document.getElementById('ryder-hp-knob'),
    btnStartWave: document.getElementById('btn-start-wave'),
    startWaveArt: document.getElementById('start-wave-art'),
    buildTimerVal: document.getElementById('build-timer-val'),
    goldCoinSlot: document.getElementById('gold-coin-slot'),
    goldVal: document.getElementById('gold-val'),
    btnSpeed: document.getElementById('btn-speed'),
    btnPause: document.getElementById('btn-pause'),
    btnMute: document.getElementById('btn-mute'),
    btnInstall: document.getElementById('btn-install'),
    pauseOverlay: document.getElementById('pause-overlay'),
    btnResume: document.getElementById('btn-resume'),
    resumeArtSlot: document.getElementById('resume-art-slot'),
    btnPauseRestart: document.getElementById('btn-pause-restart'),
    bossHudBar: document.getElementById('boss-hud-bar'),
    bossHudName: document.getElementById('boss-hud-name'),
    bossHudHpText: document.getElementById('boss-hud-hp-text'),
    bossHudFill: document.getElementById('boss-hud-fill'),
    bossAlertBanner: document.getElementById('boss-alert-banner'),
    waveBanner: document.getElementById('wave-banner'),
    roundSummaryModal: document.getElementById('round-summary-modal'),
    roundSummaryTitle: document.getElementById('round-summary-title'),
    roundSummaryTimer: document.getElementById('round-summary-timer'),
    btnCloseRoundSummary: document.getElementById('btn-close-round-summary'),
    roundDmgKickerIcon: document.getElementById('round-dmg-kicker-icon'),
    roundDmgPortrait: document.getElementById('round-dmg-portrait'),
    roundDmgName: document.getElementById('round-dmg-name'),
    roundDmgVal: document.getElementById('round-dmg-val'),
    roundBlkKickerIcon: document.getElementById('round-blk-kicker-icon'),
    roundBlkPortrait: document.getElementById('round-blk-portrait'),
    roundBlkName: document.getElementById('round-blk-name'),
    roundBlkVal: document.getElementById('round-blk-val'),
    roundSummaryProgress: document.getElementById('round-summary-progress'),
    tilePopover: document.getElementById('tile-popover'),
    tilePopName: document.getElementById('tile-pop-name'),
    tilePopSkill: document.getElementById('tile-pop-skill'),
    tileTargetRow: document.getElementById('tile-target-row'),
    btnTileTarget: document.getElementById('btn-tile-target'),
    tilePopActions: document.getElementById('tile-pop-actions'),
    btnTileMighty: document.getElementById('btn-tile-mighty'),
    btnTileMove: document.getElementById('btn-tile-move'),
    btnTileSell: document.getElementById('btn-tile-sell'),
    btnTileCancel: document.getElementById('btn-tile-cancel'),
    tileSellConfirm: document.getElementById('tile-sell-confirm'),
    tileSellConfirmText: document.getElementById('tile-sell-confirm-text'),
    btnTileSellConfirm: document.getElementById('btn-tile-sell-confirm'),
    btnTileSellBack: document.getElementById('btn-tile-sell-back'),
    tileRyderUpgrades: document.getElementById('tile-ryder-upgrades'),
    btnRyderRegen: document.getElementById('btn-ryder-regen'),
    btnRyderDmg: document.getElementById('btn-ryder-dmg'),
    btnRyderKillGold: document.getElementById('btn-ryder-killgold'),
    btnRyderClose: document.getElementById('btn-ryder-close'),
    hudTriangleWidget: document.getElementById('hud-triangle-widget'),
    unitDockWrap: document.getElementById('unit-dock-wrap'),
    unitTooltip: document.getElementById('unit-tooltip'),
    unitTooltipTitle: document.getElementById('unit-tooltip-title'),
    unitTooltipBody: document.getElementById('unit-tooltip-body'),
    btnCloseTooltip: document.getElementById('btn-close-tooltip'),
    unitDock: document.getElementById('unit-dock'),
    dockHint: document.getElementById('dock-hint'),
    titleOverlay: document.getElementById('title-overlay'),
    titleTriangleSlot: document.getElementById('title-triangle-slot'),
    titleBestRow: document.getElementById('title-best-row'),
    btnPlay: document.getElementById('btn-play'),
    playArtSlot: document.getElementById('play-art-slot'),
    gameoverModal: document.getElementById('gameover-modal'),
    gameoverBadge: document.getElementById('gameover-badge'),
    gameoverTitle: document.getElementById('gameover-title'),
    gameoverSub: document.getElementById('gameover-sub'),
    sumWave: document.getElementById('sum-wave'),
    sumKills: document.getElementById('sum-kills'),
    sumEndless: document.getElementById('sum-endless'),
    sumBestEndless: document.getElementById('sum-best-endless'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    replayArtSlot: document.getElementById('replay-art-slot'),
    iosInstallModal: document.getElementById('ios-install-modal'),
    btnCloseIosInstall: document.getElementById('btn-close-ios-install'),
  };

  function iconHtml(name, sizeClass = 'art-icon-sm') {
    return Art && typeof Art.getIconSvg === 'function' ? Art.getIconSvg(name, sizeClass) : '';
  }

  function hydrateStaticArt() {
    if (el.endlessFlameSlot) el.endlessFlameSlot.innerHTML = iconHtml('flame', 'art-icon-xs');
    if (el.startWaveArt) el.startWaveArt.innerHTML = iconHtml('battle', 'art-icon-sm');
    if (el.goldCoinSlot) el.goldCoinSlot.innerHTML = iconHtml('coin', 'art-icon-sm');
    if (el.btnPause) el.btnPause.innerHTML = iconHtml(state && state.paused ? 'play' : 'pause', 'art-icon-sm');
    if (el.btnMute) el.btnMute.innerHTML = iconHtml(Audio && Audio.isMuted() ? 'soundOff' : 'soundOn', 'art-icon-sm');
    if (el.btnInstall) el.btnInstall.innerHTML = iconHtml('install', 'art-icon-sm');
    if (el.btnTileCancel) el.btnTileCancel.innerHTML = iconHtml('close', 'art-icon-xs');
    if (el.btnCloseTooltip) el.btnCloseTooltip.innerHTML = iconHtml('close', 'art-icon-xs');
    if (el.btnCloseRoundSummary) el.btnCloseRoundSummary.innerHTML = iconHtml('close', 'art-icon-xs');
    if (el.playArtSlot) el.playArtSlot.innerHTML = iconHtml('play', 'art-icon-md');
    if (el.resumeArtSlot) el.resumeArtSlot.innerHTML = iconHtml('play', 'art-icon-md');
    if (el.replayArtSlot) el.replayArtSlot.innerHTML = iconHtml('replay', 'art-icon-md');
    if (el.gameoverBadge) el.gameoverBadge.innerHTML = iconHtml('crest', 'art-icon-crest');
    if (el.roundDmgKickerIcon) el.roundDmgKickerIcon.innerHTML = iconHtml('battle', 'art-icon-xs');
    if (el.roundBlkKickerIcon) el.roundBlkKickerIcon.innerHTML = iconHtml('crest', 'art-icon-xs');
    if (Art && typeof Art.renderCombatTriangleSvg === 'function') {
      if (el.hudTriangleWidget) {
        el.hudTriangleWidget.innerHTML = Art.renderCombatTriangleSvg({ compact: true });
      }
      if (el.titleTriangleSlot && !el.titleTriangleSlot.querySelector('svg')) {
        el.titleTriangleSlot.innerHTML = Art.renderCombatTriangleSvg({ compact: false });
      }
    }
  }

  function loadStoredHighScores() {
    try {
      return Rules.loadHighScoresPure(localStorage.getItem(Rules.SAVE_KEY));
    } catch {
      return Rules.loadHighScoresPure(null);
    }
  }

  function saveStoredHighScores(s) {
    try {
      localStorage.setItem(Rules.SAVE_KEY, Rules.serializeHighScoresPure(s));
    } catch {}
  }

  let state = Rules.createInitialGameStatePure(loadStoredHighScores());
  state.status = 'title';

  let movingPlacementUid = null;
  let inspectedPlacementUid = null;
  let inspectedRyder = false;
  let pendingSellConfirm = false;
  let popoverOpenedAt = 0;
  let tooltipSource = null; // 'dock' | 'map' | null
  let waveBannerTimer = 0;
  let bossAlertTimer = 0;
  const ROUND_SUMMARY_DURATION = 6.0;
  let roundSummaryTimer = 0;
  let roundSummaryLastMs = 0;
  let roundSummaryIntervalId = null;

  function formatUnitSkillText(unit) {
    if (!unit) return 'No special ability (basic attacks only).';
    if (unit.skillDesc) return unit.isMighty ? unit.skillDesc : `Special Ability: ${unit.skillDesc}`;
    return 'No special ability (basic attacks only).';
  }

  function showUnitTooltip(unitId, source = 'dock', placement = null) {
    if (!el.unitTooltip || !el.unitTooltipTitle || !el.unitTooltipBody) return;
    if (source === 'map' && state.phase !== 'build') return;
    const unit = placement && Rules.getPlacementStatsPure
      ? Rules.getPlacementStatsPure(placement)
      : Rules.DEFENDER_MAP[unitId];
    if (!unit) return;
    tooltipSource = source;
    const tri = Rules.TRIANGLE[unit.combatClass];
    el.unitTooltipTitle.innerHTML = `${iconHtml(unit.combatClass, 'art-icon-xs')}<span>${unit.name} (${tri ? tri.label : unit.combatClass})</span>`;
    el.unitTooltipBody.textContent = formatUnitSkillText(unit);
    el.unitTooltipBody.classList.toggle('has-special', Boolean(unit.skillDesc));
    el.unitTooltip.classList.remove('hidden');
    document.body.classList.add('has-unit-tooltip');
  }

  function hideUnitTooltip() {
    tooltipSource = null;
    if (el.unitTooltip) el.unitTooltip.classList.add('hidden');
    document.body.classList.remove('has-unit-tooltip');
  }

  function showWaveBanner(msg, dur = 3.0, iconName = '') {
    if (!el.waveBanner) return;
    el.waveBanner.innerHTML = '';
    if (iconName) {
      const sp = document.createElement('span');
      sp.className = 'inline-art-slot';
      sp.innerHTML = iconHtml(iconName, 'art-icon-sm');
      el.waveBanner.appendChild(sp);
    }
    const txt = document.createElement('span');
    txt.textContent = msg;
    el.waveBanner.appendChild(txt);
    el.waveBanner.classList.remove('hidden');
    waveBannerTimer = dur;
  }

  function showBossAlertBanner(msg, dur = 3.0, iconName = 'flame', variant = '') {
    if (!el.bossAlertBanner) return;
    el.bossAlertBanner.innerHTML = '';
    el.bossAlertBanner.classList.toggle('is-heal-modal', variant === 'heal');
    if (iconName) {
      const sp = document.createElement('span');
      sp.className = 'inline-art-slot';
      sp.innerHTML = iconHtml(iconName, 'art-icon-sm');
      el.bossAlertBanner.appendChild(sp);
    }
    const txt = document.createElement('span');
    txt.textContent = msg;
    el.bossAlertBanner.appendChild(txt);
    el.bossAlertBanner.classList.remove('hidden');
    bossAlertTimer = dur;
  }

  function hideBossAlertBanner() {
    bossAlertTimer = 0;
    if (el.bossAlertBanner) {
      el.bossAlertBanner.classList.remove('is-heal-modal');
      el.bossAlertBanner.classList.add('hidden');
    }
  }

  function hideRoundSummaryModal() {
    roundSummaryTimer = 0;
    roundSummaryLastMs = 0;
    if (roundSummaryIntervalId !== null) {
      clearInterval(roundSummaryIntervalId);
      roundSummaryIntervalId = null;
    }
    if (el.roundSummaryModal) el.roundSummaryModal.classList.add('hidden');
  }

  function updateRoundSummaryClock() {
    if (roundSummaryTimer <= 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = roundSummaryLastMs || now;
    roundSummaryLastMs = now;
    if (state.status === 'playing' && state.paused) return;
    const wallDt = Math.max(0, (now - prev) / 1000);
    roundSummaryTimer = Math.max(0, roundSummaryTimer - wallDt);
    if (el.roundSummaryTimer) el.roundSummaryTimer.textContent = `${roundSummaryTimer.toFixed(1)}s`;
    if (el.roundSummaryProgress) {
      el.roundSummaryProgress.style.width = `${Math.max(0, Math.min(100, (roundSummaryTimer / ROUND_SUMMARY_DURATION) * 100)).toFixed(1)}%`;
    }
    if (roundSummaryTimer <= 0) {
      hideRoundSummaryModal();
    }
  }

  function showRoundSummaryModal(summary) {
    if (!el.roundSummaryModal || !summary) return;
    const waveNum = summary.wave || state.wave;
    if (el.roundSummaryTitle) {
      el.roundSummaryTitle.textContent = waveNum >= Rules.MAX_STORY_WAVES
        ? `Wave ${waveNum} Story Finale Recap!`
        : `Round ${waveNum} Recap`;
    }
    const applyMvpCard = (entry, portraitEl, nameEl, valEl, unitSuffix, emptyLabel) => {
      if (entry && entry.unitId && entry.value > 0) {
        if (nameEl) nameEl.textContent = entry.name || entry.unitId;
        if (valEl) valEl.textContent = `${Math.round(entry.value).toLocaleString()} ${unitSuffix}`;
        if (portraitEl) {
          const runtimeUrl = Models && Models.getDefenderPortrait ? Models.getDefenderPortrait(entry.unitId) : null;
          portraitEl.src = runtimeUrl || `./assets/portraits/${entry.unitId}.png?v=25`;
          portraitEl.classList.remove('hidden');
        }
      } else {
        if (nameEl) nameEl.textContent = 'None';
        if (valEl) valEl.textContent = emptyLabel;
        if (portraitEl) portraitEl.classList.add('hidden');
      }
    };
    applyMvpCard(summary.topDamager, el.roundDmgPortrait, el.roundDmgName, el.roundDmgVal, 'DMG', '0 DMG');
    applyMvpCard(summary.topBlocker, el.roundBlkPortrait, el.roundBlkName, el.roundBlkVal, 'Blocked', '0 Blocked');
    roundSummaryTimer = ROUND_SUMMARY_DURATION;
    roundSummaryLastMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (roundSummaryIntervalId !== null) {
      clearInterval(roundSummaryIntervalId);
    }
    roundSummaryIntervalId = window.setInterval(updateRoundSummaryClock, 80);
    if (el.roundSummaryTimer) el.roundSummaryTimer.textContent = `${ROUND_SUMMARY_DURATION.toFixed(1)}s`;
    if (el.roundSummaryProgress) el.roundSummaryProgress.style.width = '100%';
    el.roundSummaryModal.classList.remove('hidden');
  }

  function spawnPopup(worldX, worldY, worldZ, text, extraClass = '', iconName = '') {
    if (!el.popupLayer || !battleScene) return;
    const isCrowd = state.enemies && state.enemies.length >= 20;
    const maxPopups = isCrowd ? 5 : 14;
    if (isCrowd && iconName === 'coin' && el.popupLayer.children.length >= maxPopups) {
      return;
    }
    while (el.popupLayer.children.length >= maxPopups) {
      el.popupLayer.removeChild(el.popupLayer.firstChild);
    }
    const screen = battleScene.worldToScreen(worldX, worldY, worldZ);
    const pop = document.createElement('div');
    pop.className = `float-popup${extraClass ? ` ${extraClass}` : ''}`;
    pop.style.left = `${Math.round(screen.x)}px`;
    pop.style.top = `${Math.round(screen.y)}px`;
    if (iconName) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'inline-art-slot';
      iconWrap.innerHTML = iconHtml(iconName, 'art-icon-xs');
      pop.appendChild(iconWrap);
    }
    const label = document.createElement('span');
    label.textContent = text;
    pop.appendChild(label);
    el.popupLayer.appendChild(pop);
    setTimeout(() => {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 820);
  }

  function syncTileTargetButton(placement) {
    if (!el.tileTargetRow || !el.btnTileTarget) return;
    if (!placement) {
      el.tileTargetRow.classList.add('hidden');
      return;
    }
    const mode = Rules.TARGETING_MODES && Rules.TARGETING_MODES.includes(placement.targetingMode)
      ? placement.targetingMode
      : 'nearest';
    const label = (Rules.TARGETING_MODE_LABELS && Rules.TARGETING_MODE_LABELS[mode]) || 'Nearest';
    el.btnTileTarget.textContent = `Target: ${label}`;
    el.btnTileTarget.dataset.targetMode = mode;
    el.btnTileTarget.classList.remove('mode-nearest', 'mode-first', 'mode-strongest', 'mode-weakest');
    el.btnTileTarget.classList.add(`mode-${mode}`);
    el.tileTargetRow.classList.remove('hidden');
  }

  function setSellConfirmMode(showConfirm, specName = 'hero', refund = 0) {
    pendingSellConfirm = Boolean(showConfirm);
    if (el.tilePopActions) el.tilePopActions.classList.toggle('hidden', pendingSellConfirm);
    if (el.tileTargetRow && pendingSellConfirm) el.tileTargetRow.classList.add('hidden');
    if (el.tileSellConfirm) el.tileSellConfirm.classList.toggle('hidden', !pendingSellConfirm);
    if (pendingSellConfirm && el.tileSellConfirmText) {
      el.tileSellConfirmText.textContent = `Sell ${specName} for +${refund} Gold?`;
    }
  }

  function closeTilePopover() {
    inspectedPlacementUid = null;
    inspectedRyder = false;
    setSellConfirmMode(false);
    if (el.tileTargetRow) el.tileTargetRow.classList.add('hidden');
    if (el.tileRyderUpgrades) el.tileRyderUpgrades.classList.add('hidden');
    if (el.tilePopover) el.tilePopover.classList.add('hidden');
    if (tooltipSource === 'map') {
      hideUnitTooltip();
    }
  }

  function applyCardPortrait(previewEl, unit) {
    if (!previewEl || !unit) return;
    const runtimeUrl = Models && Models.getDefenderPortrait ? Models.getDefenderPortrait(unit.id) : null;
    const portraitUrl = runtimeUrl || `./assets/portraits/${unit.id}.png?v=22`;
    let img = previewEl.querySelector('.unit-card-portrait');
    if (!img) {
      previewEl.innerHTML = '';
      img = document.createElement('img');
      img.className = 'unit-card-portrait';
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      img.addEventListener('error', () => {
        const liveUrl = Models && Models.getDefenderPortrait ? Models.getDefenderPortrait(unit.id) : null;
        if (liveUrl && img.src !== liveUrl) {
          img.src = liveUrl;
          return;
        }
        if (!previewEl.querySelector('.art-svg')) {
          previewEl.innerHTML = iconHtml(unit.combatClass, 'art-icon-md');
        }
      });
      previewEl.appendChild(img);
    }
    if (!img.dataset.portraitSet) {
      img.src = portraitUrl;
      img.dataset.portraitSet = '1';
    }
  }

  let dragState = null;
  let suppressCardClickUntil = 0;

  function getDragPickY(clientY, pointerType) {
    return pointerType === 'touch' ? clientY - 26 : clientY;
  }

  function cancelActiveDrag() {
    if (dragState && dragState.active && battleScene.clearDragPreview) {
      battleScene.clearDragPreview();
    } else if (battleScene.setDragHoverTile) {
      battleScene.setDragHoverTile(null);
    }
    dragState = null;
  }

  window.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    if (state.status !== 'playing' || state.phase !== 'build' || state.paused) {
      cancelActiveDrag();
      return;
    }

    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const dist = Math.hypot(dx, dy);

    if (!dragState.active) {
      if (dragState.pointerType === 'touch') {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          cancelActiveDrag();
          return;
        }
        if (!(dy < -9 && Math.abs(dy) >= Math.abs(dx) * 0.75)) {
          return;
        }
      } else if (dist < 7) {
        return;
      }

      dragState.active = true;
      if (Audio) Audio.unlockFromGesture();
      movingPlacementUid = null;
      closeTilePopover();
      if (state.selectedUnitId !== dragState.unit.id) {
        state.selectedUnitId = dragState.unit.id;
        updateUi();
      }
      if (Models && !Models.hasLoadedDefender(dragState.unit.id) && typeof Models.loadDefenderGlbNow === 'function') {
        Models.loadDefenderGlbNow(dragState.unit.id);
      }
    }

    if (e.cancelable) e.preventDefault();
    const pickY = getDragPickY(e.clientY, dragState.pointerType);
    const picked = battleScene.pickTileAtClient ? battleScene.pickTileAtClient(e.clientX, pickY, true) : null;
    const affordable = state.gold >= dragState.unit.cost;
    const unoccupied = Boolean(picked && !Rules.getPlacementAtTilePure(state, picked.col, picked.row));
    const canPlace = Boolean(picked && affordable && unoccupied);
    const validTint = affordable && (!picked || unoccupied);
    if (battleScene.updateDragPreview) {
      battleScene.updateDragPreview(dragState.unit.id, e.clientX, pickY, picked, canPlace, validTint);
    } else if (battleScene.setDragHoverTile) {
      battleScene.setDragHoverTile(picked, canPlace);
    }
  }, { passive: false });

  function finishDragPointer(e, canceled = false) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const wasActive = dragState.active;
    const unit = dragState.unit;
    const pointerType = dragState.pointerType;
    dragState = null;
    if (battleScene.clearDragPreview) {
      battleScene.clearDragPreview();
    } else if (battleScene.setDragHoverTile) {
      battleScene.setDragHoverTile(null);
    }
    if (!wasActive || canceled) return;

    suppressCardClickUntil = performance.now() + 260;
    if (state.status !== 'playing' || state.phase !== 'build') return;

    const pickY = getDragPickY(e.clientY, pointerType);
    const picked = battleScene.pickTileAtClient ? battleScene.pickTileAtClient(e.clientX, pickY, true) : null;
    if (!picked) return;

    const res = Rules.placeUnitOnGridPure(state, unit.id, picked.col, picked.row);
    if (res.ok) {
      if (Audio) Audio.playPlace();
      battleScene.spawnBurstEffect(res.placement.x, res.placement.z, '#facc15');
      updateUi();
    } else if (res.reason === 'insufficient-gold') {
      showWaveBanner('Not enough Gold yet!', 1.4, 'coin');
    } else if (res.reason === 'tile-occupied') {
      showWaveBanner('That pad already has a hero!', 1.4);
    }
  }

  window.addEventListener('pointerup', (e) => finishDragPointer(e, false));
  window.addEventListener('pointercancel', (e) => finishDragPointer(e, true));

  function renderDock() {
    if (!el.unitDock) return;
    el.unitDock.innerHTML = '';
    for (const unit of Rules.DEFENDER_UNITS) {
      const tri = Rules.TRIANGLE[unit.combatClass];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `unit-card tier-${unit.tier}`;
      card.dataset.unitId = unit.id;
      card.setAttribute('data-testid', `unit-card-${unit.id}`);
      card.setAttribute('aria-label', `${unit.name} ${tri.label} ${unit.cost} gold`);

      if (state.selectedUnitId === unit.id) card.classList.add('selected');
      if (state.gold < unit.cost) card.classList.add('unaffordable');

      const previewEl = document.createElement('span');
      previewEl.className = `unit-card-preview ${unit.combatClass}`;
      applyCardPortrait(previewEl, unit);

      const nameEl = document.createElement('span');
      nameEl.className = 'unit-card-name';
      nameEl.textContent = unit.shortName;

      const clsEl = document.createElement('span');
      clsEl.className = `unit-card-class ${unit.combatClass}`;
      clsEl.innerHTML = `${iconHtml(unit.combatClass, 'art-icon-xs')}<span>${tri.label}</span>`;

      const costEl = document.createElement('span');
      costEl.className = 'unit-card-cost tabular-nums';
      costEl.innerHTML = `${iconHtml('coin', 'art-icon-xs')}<span>${unit.cost}</span>`;

      card.append(previewEl, nameEl, clsEl, costEl);
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        if (state.status !== 'playing' || state.phase !== 'build') return;
        dragState = {
          unit,
          pointerId: e.pointerId,
          pointerType: e.pointerType || 'mouse',
          startX: e.clientX,
          startY: e.clientY,
          active: false,
        };
      });
      card.addEventListener('click', () => {
        if (performance.now() < suppressCardClickUntil) return;
        if (Audio) Audio.unlockFromGesture();
        movingPlacementUid = null;
        closeTilePopover();
        state.selectedUnitId = unit.id;
        showUnitTooltip(unit.id, 'dock');
        if (Models && !Models.hasLoadedDefender(unit.id) && typeof Models.loadDefenderGlbNow === 'function') {
          Models.loadDefenderGlbNow(unit.id);
        }
        updateUi();
      });
      el.unitDock.appendChild(card);
    }
  }

  function updateDockHighlights() {
    if (!el.unitDock) return;
    const cards = el.unitDock.querySelectorAll('.unit-card');
    cards.forEach((card) => {
      const u = Rules.DEFENDER_MAP[card.dataset.unitId];
      if (!u) return;
      card.classList.toggle('selected', state.selectedUnitId === u.id);
      card.classList.toggle('unaffordable', state.gold < u.cost);
    });
  }

  if (Models && typeof Models.onDefenderModelLoaded === 'function') {
    Models.onDefenderModelLoaded((unitId) => {
      if (!el.unitDock || unitId === 'ryder') return;
      const card = el.unitDock.querySelector(`.unit-card[data-unit-id="${unitId}"]`);
      const unit = Rules.DEFENDER_MAP[unitId];
      if (card && unit) {
        applyCardPortrait(card.querySelector('.unit-card-preview'), unit);
      }
    });
  }

  let lastUiStatus = '';
  let lastUiWave = -1;
  let lastUiPhase = '';
  let lastUiGold = -1;
  let lastUiTimer = -1;
  let lastDockGold = -1;
  let lastDockPhase = '';
  let lastDockSelected = '';
  let lastRyderHpKey = '';
  let lastDockHint = '';
  let lastEndlessKills = -1;
  let lastBestEndless = -1;
  let lastEndlessCycle = -1;
  let lastPreloadedWave = -1;
  let lastSavedKey = '';

  function triggerWaveModelPreload(waveNum) {
    if (lastPreloadedWave === waveNum) return;
    lastPreloadedWave = waveNum;
    if (Models && typeof Models.preloadUpcomingWaveModels === 'function') {
      Models.preloadUpcomingWaveModels(waveNum, () => (
        state.status === 'playing' && state.phase === 'combat' && state.enemies && state.enemies.length >= 8
      ));
    }
  }

  let lastUiPause = null;

  function syncPauseUi() {
    const isPlayingAndPaused = Boolean(state.status === 'playing' && state.paused);
    if (lastUiPause === isPlayingAndPaused) return;
    lastUiPause = isPlayingAndPaused;
    if (el.pauseOverlay) el.pauseOverlay.classList.toggle('hidden', !isPlayingAndPaused);
    if (el.btnPause) {
      el.btnPause.innerHTML = iconHtml(isPlayingAndPaused ? 'play' : 'pause', 'art-icon-sm');
      el.btnPause.classList.toggle('active-pause', isPlayingAndPaused);
      el.btnPause.setAttribute('aria-label', isPlayingAndPaused ? 'Resume game' : 'Pause game');
    }
    if (isPlayingAndPaused) {
      cancelActiveDrag();
      closeTilePopover();
    }
  }

  function updateUi() {
    if (lastUiStatus !== state.status) {
      el.body.dataset.state = state.status;
      const isPlaying = state.status === 'playing';
      const isGameOver = state.status === 'gameover';

      if (el.titleOverlay) el.titleOverlay.classList.toggle('hidden', state.status !== 'title');
      if (el.hudTop) el.hudTop.classList.toggle('hidden', !isPlaying);
      if (el.hudTriangleWidget) el.hudTriangleWidget.classList.toggle('hidden', !isPlaying);
      if (el.unitDockWrap) el.unitDockWrap.classList.toggle('hidden', !isPlaying);
      if (el.gameoverModal) el.gameoverModal.classList.toggle('hidden', !isGameOver);
      if (!isPlaying) {
        state.paused = false;
        if (el.hudTop) el.hudTop.classList.remove('boss-hud-translucent');
        if (el.unitDockWrap) el.unitDockWrap.classList.remove('boss-hud-translucent');
        if (el.hudTriangleWidget) el.hudTriangleWidget.classList.remove('boss-hud-translucent');
        if (el.unitTooltip) el.unitTooltip.classList.remove('boss-hud-translucent');
        if (el.bossAlertBanner) el.bossAlertBanner.classList.remove('boss-hud-translucent');
        if (el.waveBanner) el.waveBanner.classList.remove('boss-hud-translucent');
        if (el.bossHudBar) {
          el.bossHudBar.classList.remove('boss-hud-translucent');
          el.bossHudBar.classList.add('hidden');
        }
        hideBossAlertBanner();
      }
      lastUiStatus = state.status;
    }
    syncPauseUi();

    if (state.status === 'title' && el.titleBestRow) {
      if (state.bestEndlessKills > 0 || state.bestWave > 1) {
        el.titleBestRow.textContent = `Best Wave: ${Math.min(Rules.MAX_STORY_WAVES, state.bestWave)}/${Rules.MAX_STORY_WAVES} · Best Finale: ${state.bestEndlessKills}`;
        el.titleBestRow.classList.remove('hidden');
      } else {
        el.titleBestRow.classList.add('hidden');
      }
    }

    if (state.status === 'playing') {
      const waveDef = Rules.getWaveDefinitionPure(state.wave);
      const isCombatHudTranslucent = state.phase === 'combat';
      if (el.hudTop) el.hudTop.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (el.bossHudBar) el.bossHudBar.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (el.bossAlertBanner) el.bossAlertBanner.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (el.waveBanner) el.waveBanner.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (el.unitDockWrap) el.unitDockWrap.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (el.hudTriangleWidget) el.hudTriangleWidget.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (el.unitTooltip) el.unitTooltip.classList.toggle('boss-hud-translucent', isCombatHudTranslucent);
      if (lastUiWave !== state.wave) {
        lastUiWave = state.wave;
        triggerWaveModelPreload(state.wave);
        if (waveDef.isEndless) {
          el.hudWaveNum.innerHTML = `${iconHtml('flame', 'art-icon-xs')}<span>GHOLDENGO FINALE</span>`;
          const tri = Rules.TRIANGLE[waveDef.combatClass];
          el.hudWaveClass.innerHTML = tri
            ? `${iconHtml(waveDef.combatClass, 'art-icon-xs')}<span>${tri.label}</span>`
            : 'Ranger';
          el.hudWaveClass.className = `wave-class-tag ${waveDef.combatClass || 'ranger'}`;
          lastEndlessCycle = -1;
          el.hudEndlessCounter.classList.remove('hidden');
        } else {
          el.hudWaveNum.textContent = `Wave ${state.wave}/${Rules.MAX_STORY_WAVES}`;
          const tri = Rules.TRIANGLE[waveDef.combatClass];
          el.hudWaveClass.innerHTML = tri
            ? `${iconHtml(waveDef.combatClass, 'art-icon-xs')}<span>${tri.label}</span>`
            : 'Mixed';
          el.hudWaveClass.className = `wave-class-tag ${waveDef.combatClass || ''}`;
          el.hudWaveTitle.textContent = waveDef.title;
          el.hudEndlessCounter.classList.add('hidden');
        }
      }

      if (waveDef.isEndless) {
        const curCycle = Math.max(1, state.endlessCycle || 1);
        if (lastEndlessCycle !== curCycle) {
          lastEndlessCycle = curCycle;
          const pct = Math.round(Math.pow(1.3, curCycle - 1) * 100);
          el.hudWaveTitle.textContent = `Cycle ${curCycle} · ${curCycle}x Gholdengo (${pct}%)`;
        }
        if (lastEndlessKills !== state.endlessKills) {
          lastEndlessKills = state.endlessKills;
          el.endlessKillsVal.textContent = String(state.endlessKills);
        }
        if (lastBestEndless !== state.bestEndlessKills) {
          lastBestEndless = state.bestEndlessKills;
          el.endlessBestVal.textContent = String(state.bestEndlessKills);
        }
      }

      if (lastUiGold !== state.gold) {
        el.goldVal.textContent = String(state.gold);
        lastUiGold = state.gold;
      }

      const ryderCeil = Math.ceil(state.ryderHp);
      const hpKey = `${ryderCeil}/${state.ryderMaxHp}`;
      if (lastRyderHpKey !== hpKey) {
        lastRyderHpKey = hpKey;
        el.ryderHpText.textContent = `${ryderCeil} / ${state.ryderMaxHp}`;
        const hpRatio = Math.max(0, Math.min(1, state.ryderHp / Math.max(1, state.ryderMaxHp)));
        const fillWidth = Math.max(0, 204 * hpRatio);
        if (el.ryderHpClipRect) el.ryderHpClipRect.setAttribute('width', fillWidth.toFixed(1));
        if (el.ryderHpCrayonFill) {
          const fillCol = hpRatio > 0.55 ? '#5cb88a' : hpRatio > 0.25 ? '#f4cb54' : '#e86552';
          el.ryderHpCrayonFill.setAttribute('fill', fillCol);
        }
        if (el.ryderHpKnob) {
          const knobX = Math.max(14, Math.min(208, 8 + fillWidth));
          el.ryderHpKnob.setAttribute('transform', `translate(${knobX.toFixed(1)}, 13)`);
        }
      }

      if (el.btnStartWave) {
        if (lastUiPhase !== state.phase) {
          el.btnStartWave.classList.toggle('hidden', state.phase !== 'build');
          if (state.phase !== 'build') {
            cancelActiveDrag();
            closeTilePopover();
            if (tooltipSource === 'map') hideUnitTooltip();
          }
        }
        const secCeil = Math.ceil(state.buildTimerSec);
        if (lastUiTimer !== secCeil) {
          lastUiTimer = secCeil;
          el.buildTimerVal.textContent = String(secCeil);
        }
      }

      if (el.dockHint) {
        let nextHint = '';
        if (state.phase === 'combat') {
          nextHint = 'Battle in progress! Defend Ryder!';
        } else if (movingPlacementUid) {
          nextHint = 'Tap an open glowing pad to move unit!';
        } else {
          const sel = Rules.DEFENDER_MAP[state.selectedUnitId];
          if (sel) {
            const zoneMsg = sel.combatClass === 'warrior' ? 'front row' : 'back row';
            nextHint = `Drag ${sel.shortName} to a ${zoneMsg} pad (or tap)!`;
          }
        }
        if (nextHint && nextHint !== lastDockHint) {
          lastDockHint = nextHint;
          el.dockHint.textContent = nextHint;
        }
      }

      if (lastDockPhase !== state.phase || lastDockGold !== state.gold || lastDockSelected !== state.selectedUnitId) {
        updateDockHighlights();
        lastDockPhase = state.phase;
        lastDockGold = state.gold;
        lastDockSelected = state.selectedUnitId;
      }

      if (el.bossHudBar) {
        let activeBoss = null;
        if (state.phase === 'combat' && Array.isArray(state.enemies)) {
          for (const e of state.enemies) {
            if (!e.alive || (!e.isBoss && !e.isMiniBoss)) continue;
            if (!activeBoss || (e.isBoss && !activeBoss.isBoss) || e.maxHp > activeBoss.maxHp) {
              activeBoss = e;
            }
          }
        }
        if (activeBoss) {
          const bossCeil = Math.max(0, Math.ceil(activeBoss.hp));
          const bossMax = Math.max(1, Math.ceil(activeBoss.maxHp));
          const bossPct = Math.max(0, Math.min(100, (bossCeil / bossMax) * 100));
          const badgePrefix = activeBoss.isBoss ? 'BOSS' : 'MINI-BOSS';
          const spName = String(activeBoss.speciesId || 'boss').replace(/-/g, ' ').toUpperCase();
          if (el.bossHudName) el.bossHudName.textContent = `${badgePrefix}: ${spName}`;
          if (el.bossHudHpText) el.bossHudHpText.textContent = `${bossCeil.toLocaleString()} / ${bossMax.toLocaleString()}`;
          if (el.bossHudFill) el.bossHudFill.style.width = `${bossPct.toFixed(1)}%`;
          el.bossHudBar.classList.toggle('is-mini-boss', !activeBoss.isBoss);
          el.bossHudBar.classList.remove('hidden');
        } else {
          el.bossHudBar.classList.add('hidden');
          if (state.phase !== 'combat') hideBossAlertBanner();
        }
      }
      lastUiPhase = state.phase;
    }

    if (state.status === 'gameover') {
      cancelActiveDrag();
      const clearedWaves = state.beatStoryMode ? Rules.MAX_STORY_WAVES : Math.max(0, state.wave - 1);
      if (el.gameoverBadge) {
        el.gameoverBadge.innerHTML = iconHtml(state.beatStoryMode ? 'flame' : 'crest', 'art-icon-crest');
      }
      el.gameoverTitle.textContent = state.beatStoryMode ? 'Gholdengo Champion!' : 'Ryder Needs Rest!';
      el.gameoverSub.textContent = state.beatStoryMode
        ? `You beat all ${Rules.MAX_STORY_WAVES} waves and defeated ${state.endlessKills} Gholdengo (Cycle ${Math.max(1, state.endlessCycle || 1)})!`
        : `You defended Adventure Bay to Wave ${state.wave}! Try Warriors in front and match counters!`;
      el.sumWave.textContent = `${clearedWaves} / ${Rules.MAX_STORY_WAVES}`;
      el.sumKills.textContent = String(state.totalKills);
      el.sumEndless.textContent = String(state.endlessKills);
      el.sumBestEndless.textContent = String(state.bestEndlessKills);
    }

    const saveKey = `${state.bestWave}:${state.bestEndlessKills}`;
    if (saveKey !== lastSavedKey) {
      lastSavedKey = saveKey;
      saveStoredHighScores(state);
    }
  }

  function startNewRun() {
    if (Audio) Audio.unlockFromGesture();
    cancelActiveDrag();
    const hs = loadStoredHighScores();
    state = Rules.createInitialGameStatePure(hs);
    state.status = 'playing';
    lastUiStatus = '';
    lastUiWave = -1;
    lastUiGold = -1;
    lastUiPhase = '';
    lastUiTimer = -1;
    lastDockGold = -1;
    lastDockPhase = '';
    lastDockSelected = '';
    lastRyderHpKey = '';
    lastDockHint = '';
    lastEndlessKills = -1;
    lastBestEndless = -1;
    lastEndlessCycle = -1;
    lastPreloadedWave = -1;
    lastSavedKey = '';
    lastUiPause = null;
    movingPlacementUid = null;
    hideBossAlertBanner();
    hideRoundSummaryModal();
    closeTilePopover();
    hideUnitTooltip();
    renderDock();
    updateUi();
    showWaveBanner(`Drag or tap Pups onto pads · ${Rules.BUILD_DURATION_SEC}s to Wave 1!`, 2.6, 'paw');
  }

  function renderRyderPopoverContent() {
    if (!el.tilePopover || !el.tileRyderUpgrades) return;
    const regenRate = Rules.getRyderRegenRatePure ? Rules.getRyderRegenRatePure(state) : 0;
    const dmgMult = Rules.getTeamDamageMultPure ? Rules.getTeamDamageMultPure(state) : 1;
    const killBonus = Rules.getRyderKillGoldBonusPure ? Rules.getRyderKillGoldBonusPure(state) : 0;

    if (el.tilePopName) {
      el.tilePopName.innerHTML = `${iconHtml('crest', 'art-icon-sm')}<span>Ryder King Upgrades</span>`;
    }
    if (el.tilePopSkill) {
      const dmgPct = Math.round((dmgMult - 1) * 100);
      el.tilePopSkill.textContent = `Active: Regen ${Math.round(regenRate * 100)}%/s · Team DMG +${dmgPct}% · Ryder KO +${killBonus}g (Ryder only)`;
      el.tilePopSkill.classList.add('has-special');
    }

    const bindTrackBtn = (btnEl, trackKey) => {
      if (!btnEl || !Rules.RYDER_UPGRADES || !Rules.getRyderUpgradeNextPure) return;
      const track = Rules.RYDER_UPGRADES[trackKey];
      const next = Rules.getRyderUpgradeNextPure(state, trackKey);
      const trackName = track ? (track.name || track.title || trackKey) : trackKey;
      const tiersTotal = track ? track.tiers.length : 2;
      if (!next || next.maxed) {
        const activeLabel = next && next.currentLabel ? `${next.currentLabel} · MAX` : 'Maximum Tier Active';
        btnEl.innerHTML = `<span class="ryder-up-main"><span class="ryder-up-title">${trackName} (${tiersTotal}/${tiersTotal})</span><span class="ryder-up-desc">${activeLabel}</span></span><span class="ryder-up-cost">MAX</span>`;
        btnEl.disabled = true;
        btnEl.classList.add('is-maxed');
        btnEl.classList.remove('unaffordable');
      } else {
        const canAfford = state.gold >= next.cost;
        const nextTierNum = (next.currentTier || 0) + 1;
        btnEl.innerHTML = `<span class="ryder-up-main"><span class="ryder-up-title">${trackName} (${nextTierNum}/${tiersTotal})</span><span class="ryder-up-desc">${next.nextLabel}</span></span><span class="ryder-up-cost">${next.cost}${iconHtml('coin', 'art-icon-xs')}</span>`;
        btnEl.disabled = false;
        btnEl.classList.remove('is-maxed');
        btnEl.classList.toggle('unaffordable', !canAfford);
      }
    };

    bindTrackBtn(el.btnRyderRegen, 'regen');
    bindTrackBtn(el.btnRyderDmg, 'dmg');
    bindTrackBtn(el.btnRyderKillGold, 'killGold');

    if (el.tileTargetRow) el.tileTargetRow.classList.add('hidden');
    if (el.tilePopActions) el.tilePopActions.classList.add('hidden');
    if (el.tileSellConfirm) el.tileSellConfirm.classList.add('hidden');
    el.tileRyderUpgrades.classList.remove('hidden');
    el.tilePopover.classList.remove('hidden');
  }

  function openRyderUpgradePopover() {
    if (state.status !== 'playing' || state.phase !== 'build' || state.paused) return;
    movingPlacementUid = null;
    inspectedPlacementUid = null;
    inspectedRyder = true;
    pendingSellConfirm = false;
    popoverOpenedAt = performance.now();
    hideUnitTooltip();
    renderRyderPopoverContent();
  }

  function handleTileTap(col, row, clientX, clientY, picked) {
    if (Audio) Audio.unlockFromGesture();
    if (state.status !== 'playing' || state.paused) return;

    if (state.phase !== 'build') {
      return;
    }

    if (picked && picked.isRyder) {
      openRyderUpgradePopover();
      return;
    }

    if (col === null || row === null || col === undefined || row === undefined) {
      movingPlacementUid = null;
      closeTilePopover();
      return;
    }

    if (movingPlacementUid) {
      const moved = Rules.movePlacementPure(state, movingPlacementUid, col, row);
      if (moved.ok) {
        movingPlacementUid = null;
        if (Audio) Audio.playPlace();
        battleScene.spawnBurstEffect(moved.placement.x, moved.placement.z, '#38bdf8');
        updateUi();
      } else {
        showWaveBanner('Pick an empty pad to move there!', 1.4);
      }
      return;
    }

    const existing = Rules.getPlacementAtTilePure(state, col, row);
    if (existing) {
      inspectedRyder = false;
      inspectedPlacementUid = existing.uid;
      popoverOpenedAt = performance.now();
      if (el.tileRyderUpgrades) el.tileRyderUpgrades.classList.add('hidden');
      setSellConfirmMode(false);
      const spec = Rules.getPlacementStatsPure
        ? Rules.getPlacementStatsPure(existing)
        : Rules.DEFENDER_MAP[existing.unitId];
      if (spec) {
        el.tilePopName.innerHTML = `${iconHtml(spec.combatClass, 'art-icon-sm')}<span>${spec.name}</span>`;
      } else {
        el.tilePopName.textContent = 'Unit';
      }
      if (el.tilePopSkill) {
        el.tilePopSkill.textContent = formatUnitSkillText(spec);
        el.tilePopSkill.classList.toggle('has-special', Boolean(spec && spec.skillDesc));
      }
      syncTileTargetButton(existing);
      if (el.btnTileMighty) {
        const baseSpec = Rules.DEFENDER_MAP[existing.unitId];
        if (baseSpec && baseSpec.tier === 'pup' && baseSpec.mighty) {
          el.btnTileMighty.classList.remove('hidden');
          if (existing.isMighty) {
            el.btnTileMighty.innerHTML = '<span>⚡ Mighty Active</span>';
            el.btnTileMighty.disabled = true;
            el.btnTileMighty.classList.add('is-active');
            el.btnTileMighty.classList.remove('unaffordable');
          } else {
            const mCost = Rules.getMightyUpgradeCostPure ? Rules.getMightyUpgradeCostPure(existing.unitId) : 0;
            const canAfford = state.gold >= mCost;
            el.btnTileMighty.innerHTML = `<span>⚡ Mighty (${mCost}</span>${iconHtml('coin', 'art-icon-xs')}<span>)</span>`;
            el.btnTileMighty.disabled = !canAfford;
            el.btnTileMighty.classList.remove('is-active');
            el.btnTileMighty.classList.toggle('unaffordable', !canAfford);
          }
        } else {
          el.btnTileMighty.classList.add('hidden');
        }
      }
      const invested = existing.investedCost || (spec ? spec.cost : 0);
      const refund = invested ? Math.round(invested * 0.8) : 0;
      el.btnTileSell.innerHTML = `<span>Sell (+${refund}</span>${iconHtml('coin', 'art-icon-xs')}<span>)</span>`;
      el.tilePopover.classList.remove('hidden');
      if (spec) showUnitTooltip(spec.id, 'map', existing);
      return;
    }

    closeTilePopover();
    const res = Rules.placeUnitOnGridPure(state, state.selectedUnitId, col, row);
    if (res.ok) {
      if (Audio) Audio.playPlace();
      battleScene.spawnBurstEffect(res.placement.x, res.placement.z, '#facc15');
      updateUi();
    } else if (res.reason === 'insufficient-gold') {
      showWaveBanner('Not enough Gold yet!', 1.4, 'coin');
    }
  }

  function processSimulationEvents() {
    if (!state.events || state.events.length === 0) return;
    while (state.events.length > 0) {
      const ev = state.events.shift();
      if (ev.type === 'kill') {
        if (Audio) Audio.playCoin();
        battleScene.spawnBurstEffect(ev.x, ev.z, '#fde047');
        spawnPopup(ev.x, 1.3, ev.z, `+${ev.gold}`, '', 'coin');
      } else if (ev.type === 'defenderKo') {
        battleScene.spawnBurstEffect(ev.x, ev.z, '#cbd5e1');
      } else if (ev.type === 'ryderHit') {
        spawnPopup(0, 2.2, Rules.RYDER_Z, `-${ev.dmg} HP`, 'ryder-hit');
      } else if (ev.type === 'boss') {
        if (Audio) Audio.playBossWarning();
        showWaveBanner(`${ev.title}!`, 3.4, ev.isMiniBoss ? 'flame' : 'battle');
      } else if (ev.type === 'bossAlert') {
        if (Audio) Audio.playBossWarning();
        showBossAlertBanner(ev.text, ev.duration || 2.5, ev.icon || 'flame', ev.variant || '');
      } else if (ev.type === 'chainLightning') {
        if (battleScene.spawnChainLightningEffect) {
          battleScene.spawnChainLightningEffect(ev.points, ev.color || '#facc15');
        }
      } else if (ev.type === 'reflect') {
        if (battleScene.spawnChainLightningEffect) {
          battleScene.spawnChainLightningEffect(
            [{ x: ev.fromX, y: 0.9, z: ev.fromZ }, { x: ev.toX, y: 0.9, z: ev.toZ }],
            '#38bdf8'
          );
        }
        spawnPopup(ev.fromX, 1.5, ev.fromZ, 'Reflect');
      } else if (ev.type === 'dodge') {
        battleScene.spawnBurstEffect(ev.x, ev.z, '#93c5fd', 0.85);
        spawnPopup(ev.x, 1.4, ev.z, 'Dodge!');
      } else if (ev.type === 'healAura') {
        if (battleScene.spawnHealAuraEffect) {
          battleScene.spawnHealAuraEffect(ev.x, ev.z, ev.radius || Rules.SKYE_HEAL_RADIUS || 2.94);
        }
      } else if (ev.type === 'inspire') {
        if (battleScene.spawnInspireEffect) {
          battleScene.spawnInspireEffect(ev.fromX, ev.fromZ, ev.toX, ev.toZ);
        }
      } else if (ev.type === 'psychicGlare') {
        if (battleScene.spawnPsychicGlareEffect) {
          battleScene.spawnPsychicGlareEffect(ev.fromX, ev.fromZ, ev.targets || []);
        }
      } else if (ev.type === 'earthquake') {
        if (battleScene.spawnEarthquakeEffect) {
          battleScene.spawnEarthquakeEffect(ev.x, ev.z, ev.radius || Rules.MEGA_BLASTOISE_EQ_RADIUS || 4.41);
        }
        showWaveBanner('Mega Blastoise Earthquake!', 1.6, 'battle');
      } else if (ev.type === 'dazzlingGleam') {
        if (battleScene.spawnDazzlingGleamEffect) {
          battleScene.spawnDazzlingGleamEffect(ev.x, ev.z, ev.radius || 5.0, ev.healedTargets || []);
        }
      } else if (ev.type === 'lugiaWave') {
        if (battleScene.spawnLugiaWaveEffect) {
          battleScene.spawnLugiaWaveEffect();
        }
      } else if (ev.type === 'tyranitarKnockback') {
        if (battleScene.spawnKnockbackEffect) {
          battleScene.spawnKnockbackEffect(ev.fromX, ev.fromZ, ev.targets || []);
        }
        showWaveBanner('Tyranitar Knockback!', 1.4, 'battle');
      } else if (ev.type === 'hyperBeam') {
        if (Audio) Audio.playBossWarning();
        if (battleScene.spawnHyperBeamEffect) {
          battleScene.spawnHyperBeamEffect(ev.fromX, ev.fromZ, ev.toX, ev.toZ);
        }
      } else if (ev.type === 'waterSplash') {
        if (battleScene.spawnWaterSplashEffect) {
          battleScene.spawnWaterSplashEffect(ev.x, ev.z, ev.fromX, ev.fromZ);
        }
      } else if (ev.type === 'megaBlastoiseMelee') {
        battleScene.spawnBurstEffect(ev.x, ev.z, '#38bdf8', 1.35);
      } else if (ev.type === 'laser') {
        if (battleScene.spawnLaserEffect) {
          battleScene.spawnLaserEffect(ev.fromX, ev.fromZ, ev.toX, ev.toZ, ev.color || '#38bdf8');
        }
      } else if (ev.type === 'marshallBlast') {
        battleScene.spawnBurstEffect(ev.x, ev.z, '#ef4444', (ev.radius || 2.85) / 1.5);
      } else if (ev.type === 'clear') {
        if (Audio) Audio.playWaveClear();
        const parts = [`+${ev.clearBonus} gold`];
        if (ev.interestBonus > 0) parts.push(`+${ev.interestBonus} interest`);
        if (ev.speedBonus > 0) parts.push(`+${ev.speedBonus} fast`);
        showWaveBanner(`Wave ${ev.wave} Clear! ${parts.join(' · ')}`, 3.1, 'coin');
        if (ev.roundSummary) showRoundSummaryModal(ev.roundSummary);
      } else if (ev.type === 'endlessUnlock') {
        if (Audio) Audio.playWaveClear();
        showWaveBanner(`${Rules.MAX_STORY_WAVES} Waves Beat! Gholdengo Finale Unlocked!`, 4.0, 'crest');
        if (ev.roundSummary) showRoundSummaryModal(ev.roundSummary);
      } else if (ev.type === 'finaleCycle') {
        if (Audio) Audio.playWaveStart();
        showWaveBanner(`Cycle ${ev.cycle}: ${ev.count}x Gholdengo (${Math.round(ev.strengthMult * 100)}%)!`, 2.4, 'flame');
      } else if (ev.type === 'gameover') {
        if (Audio) Audio.playGameOver();
        hideRoundSummaryModal();
      }
    }
  }

  let lastRenderedStatus = state.status;

  const battleScene = SceneApi.createBattleScene({
    canvas: el.canvas,
    getState: () => state,
    isMovingMode: () => Boolean(movingPlacementUid),
    onTapTile: handleTileTap,
    onFrame(rawDt) {
      if (state.status === 'playing' && state.paused) {
        updateRoundSummaryClock();
        updateUi();
        lastRenderedStatus = state.status;
        return;
      }
      if (waveBannerTimer > 0) {
        waveBannerTimer -= rawDt;
        if (waveBannerTimer <= 0 && el.waveBanner) {
          el.waveBanner.classList.add('hidden');
        }
      }
      if (bossAlertTimer > 0) {
        bossAlertTimer -= rawDt;
        if (bossAlertTimer <= 0 && el.bossAlertBanner) {
          el.bossAlertBanner.classList.add('hidden');
        }
      }
      updateRoundSummaryClock();
      if (state.status === 'playing') {
        const prevPhase = state.phase;
        const simDt = rawDt * (state.speedMult || 1);
        Rules.stepBattlePure(state, simDt);
        if (prevPhase === 'build' && state.phase === 'combat') {
          if (Audio) Audio.playWaveStart();
          closeTilePopover();
          movingPlacementUid = null;
        }
        processSimulationEvents();
        updateUi();
        lastRenderedStatus = state.status;
      } else if (state.status !== lastRenderedStatus) {
        updateUi();
        lastRenderedStatus = state.status;
      }
    },
  });

  function setPaused(nextPaused) {
    if (state.status !== 'playing') return;
    state.paused = Boolean(nextPaused);
    syncPauseUi();
  }

  // UI Button Bindings
  document.addEventListener('pointerdown', () => {
    if (Audio) Audio.unlockFromGesture();
  }, { capture: true, passive: true });

  el.btnPlay.addEventListener('click', startNewRun);
  el.btnPlayAgain.addEventListener('click', startNewRun);

  el.btnStartWave.addEventListener('click', () => {
    if (Audio) Audio.unlockFromGesture();
    if (state.status === 'playing' && state.phase === 'build' && !state.paused) {
      closeTilePopover();
      movingPlacementUid = null;
      Rules.startWaveCombatPure(state);
      if (Audio) Audio.playWaveStart();
      processSimulationEvents();
      updateUi();
    }
  });

  el.btnSpeed.addEventListener('click', () => {
    state.speedMult = state.speedMult === 1 ? 2 : 1;
    el.btnSpeed.textContent = `${state.speedMult}x`;
    el.btnSpeed.classList.toggle('active-fast', state.speedMult > 1);
  });

  if (el.btnPause) {
    el.btnPause.addEventListener('click', () => {
      setPaused(!state.paused);
    });
  }
  if (el.btnResume) {
    el.btnResume.addEventListener('click', () => {
      setPaused(false);
    });
  }
  if (el.btnPauseRestart) {
    el.btnPauseRestart.addEventListener('click', startNewRun);
  }
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && state.status === 'playing') {
      setPaused(!state.paused);
    }
  });

  el.btnMute.addEventListener('click', () => {
    if (!Audio) return;
    Audio.unlockFromGesture();
    const next = !Audio.isMuted();
    Audio.setMuted(next);
    el.btnMute.innerHTML = iconHtml(next ? 'soundOff' : 'soundOn', 'art-icon-sm');
  });

  function isPopoverFreshClick() {
    return performance.now() - popoverOpenedAt < 320;
  }

  if (el.btnTileMighty) {
    el.btnTileMighty.addEventListener('click', () => {
      if (isPopoverFreshClick() || !inspectedPlacementUid || !Rules.upgradePlacementToMightyPure) return;
      const res = Rules.upgradePlacementToMightyPure(state, inspectedPlacementUid);
      if (res.ok) {
        if (Audio) Audio.playWaveClear();
        battleScene.spawnBurstEffect(res.placement.x, res.placement.z, '#facc15', 1.45);
        spawnPopup(res.placement.x, 1.55, res.placement.z, 'MIGHTY!');
        closeTilePopover();
        updateUi();
      } else if (res.reason === 'insufficient-gold') {
        showWaveBanner(`Need ${res.cost} Gold for Mighty Pup!`, 1.6, 'coin');
      }
    });
  }

  el.btnTileMove.addEventListener('click', () => {
    if (isPopoverFreshClick()) return;
    if (inspectedPlacementUid) {
      movingPlacementUid = inspectedPlacementUid;
      closeTilePopover();
      updateUi();
    }
  });

  el.btnTileSell.addEventListener('click', () => {
    if (isPopoverFreshClick() || !inspectedPlacementUid) return;
    const pl = state.placements.find((p) => p.uid === inspectedPlacementUid);
    const spec = pl && Rules.getPlacementStatsPure ? Rules.getPlacementStatsPure(pl) : null;
    const invested = pl ? (pl.investedCost || (spec ? spec.cost : 0)) : 0;
    const refund = invested ? Math.round(invested * 0.8) : 0;
    setSellConfirmMode(true, spec ? spec.name : 'Hero', refund);
  });

  if (el.btnTileSellConfirm) {
    el.btnTileSellConfirm.addEventListener('click', () => {
      if (isPopoverFreshClick() || !inspectedPlacementUid || !pendingSellConfirm) return;
      Rules.sellPlacementPure(state, inspectedPlacementUid);
      closeTilePopover();
      if (Audio) Audio.playCoin();
      updateUi();
    });
  }

  if (el.btnTileTarget) {
    el.btnTileTarget.addEventListener('click', () => {
      if (isPopoverFreshClick() || !inspectedPlacementUid || !Rules.cyclePlacementTargetingModePure) return;
      const res = Rules.cyclePlacementTargetingModePure(state, inspectedPlacementUid);
      if (res.ok && res.placement) {
        if (Audio) Audio.playPlace();
        syncTileTargetButton(res.placement);
        updateUi();
      }
    });
  }

  if (el.btnTileSellBack) {
    el.btnTileSellBack.addEventListener('click', () => {
      if (isPopoverFreshClick()) return;
      setSellConfirmMode(false);
      if (inspectedPlacementUid) {
        const pl = state.placements.find((p) => p.uid === inspectedPlacementUid);
        if (pl) syncTileTargetButton(pl);
      }
    });
  }

  el.btnTileCancel.addEventListener('click', closeTilePopover);
  if (el.btnRyderClose) {
    el.btnRyderClose.addEventListener('click', closeTilePopover);
  }
  const bindRyderPurchase = (btnEl, trackKey) => {
    if (!btnEl) return;
    btnEl.addEventListener('click', () => {
      if (isPopoverFreshClick() || !inspectedRyder || !Rules.upgradeRyderPure) return;
      const res = Rules.upgradeRyderPure(state, trackKey);
      if (res.ok) {
        if (Audio) Audio.playWaveClear();
        battleScene.spawnBurstEffect(0, Rules.RYDER_Z, '#facc15', 1.45);
        spawnPopup(0, 2.1, Rules.RYDER_Z, res.label || 'Upgraded!');
        renderRyderPopoverContent();
        updateUi();
      } else if (res.reason === 'insufficient-gold') {
        showWaveBanner(`Need ${res.cost} Gold for upgrade!`, 1.5, 'coin');
      }
    });
  };
  bindRyderPurchase(el.btnRyderRegen, 'regen');
  bindRyderPurchase(el.btnRyderDmg, 'dmg');
  bindRyderPurchase(el.btnRyderKillGold, 'killGold');
  if (el.btnCloseTooltip) {
    el.btnCloseTooltip.addEventListener('click', hideUnitTooltip);
  }
  if (el.btnCloseRoundSummary) {
    el.btnCloseRoundSummary.addEventListener('click', hideRoundSummaryModal);
  }

  // PWA Install & Offline Service Worker
  let deferredInstallPrompt = null;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '') && !window.MSStream;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    navigator.standalone === true;

  if (isIos && !isStandalone && el.btnInstall) {
    el.btnInstall.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (!isStandalone && el.btnInstall) {
      el.btnInstall.classList.remove('hidden');
    }
  });

  if (el.btnInstall) {
    el.btnInstall.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        el.btnInstall.classList.add('hidden');
      } else if (isIos && el.iosInstallModal) {
        el.iosInstallModal.classList.remove('hidden');
      }
    });
  }

  if (el.btnCloseIosInstall) {
    el.btnCloseIosInstall.addEventListener('click', () => {
      el.iosInstallModal.classList.add('hidden');
    });
  }

  function syncOfflineBanner() {
    if (!el.offlineBanner) return;
    el.offlineBanner.classList.toggle('hidden', navigator.onLine !== false);
  }
  window.addEventListener('online', syncOfflineBanner);
  window.addEventListener('offline', syncOfflineBanner);
  syncOfflineBanner();

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register('./sw.js?v=28', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        if (reg && typeof reg.update === 'function') {
          reg.update().catch(() => {});
        }
      })
      .catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const freshOnWave1 = state.status === 'playing' && state.wave === 1 && state.placements.length === 0 && state.phase === 'build';
      if (hadController && (state.status === 'title' || freshOnWave1)) {
        try {
          if (!sessionStorage.getItem('paw_sw_reloaded_v28')) {
            sessionStorage.setItem('paw_sw_reloaded_v28', '1');
            window.location.reload();
          }
        } catch {}
      }
    });
  }

  // Expose inspection hooks for deterministic verification / autostart
  root.__pawVsPoke = {
    getState: () => state,
    startNewRun,
    scene: battleScene,
    getPerfStats: () => (battleScene.getPerfStats ? battleScene.getPerfStats() : null),
    getVisibleTileCount: () => (battleScene.getVisibleTileCount ? battleScene.getVisibleTileCount() : 0),
    getBossHpBarScreenRects: () => (battleScene.getBossHpBarScreenRects ? battleScene.getBossHpBarScreenRects() : []),
  };

  hydrateStaticArt();
  renderDock();
  updateUi();

  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    startNewRun();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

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
    ryderHpFill: document.getElementById('ryder-hp-fill'),
    btnStartWave: document.getElementById('btn-start-wave'),
    startWaveArt: document.getElementById('start-wave-art'),
    buildTimerVal: document.getElementById('build-timer-val'),
    goldCoinSlot: document.getElementById('gold-coin-slot'),
    goldVal: document.getElementById('gold-val'),
    btnSpeed: document.getElementById('btn-speed'),
    btnMute: document.getElementById('btn-mute'),
    btnInstall: document.getElementById('btn-install'),
    waveBanner: document.getElementById('wave-banner'),
    tilePopover: document.getElementById('tile-popover'),
    tilePopName: document.getElementById('tile-pop-name'),
    btnTileMove: document.getElementById('btn-tile-move'),
    btnTileSell: document.getElementById('btn-tile-sell'),
    btnTileCancel: document.getElementById('btn-tile-cancel'),
    hudTriangleWidget: document.getElementById('hud-triangle-widget'),
    unitDockWrap: document.getElementById('unit-dock-wrap'),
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
    if (el.btnMute) el.btnMute.innerHTML = iconHtml(Audio && Audio.isMuted() ? 'soundOff' : 'soundOn', 'art-icon-sm');
    if (el.btnInstall) el.btnInstall.innerHTML = iconHtml('install', 'art-icon-sm');
    if (el.btnTileCancel) el.btnTileCancel.innerHTML = iconHtml('close', 'art-icon-xs');
    if (el.playArtSlot) el.playArtSlot.innerHTML = iconHtml('play', 'art-icon-md');
    if (el.replayArtSlot) el.replayArtSlot.innerHTML = iconHtml('replay', 'art-icon-md');
    if (el.gameoverBadge) el.gameoverBadge.innerHTML = iconHtml('crest', 'art-icon-crest');
    if (Art && typeof Art.renderCombatTriangleSvg === 'function') {
      if (el.hudTriangleWidget) {
        el.hudTriangleWidget.innerHTML = Art.renderCombatTriangleSvg({ compact: true });
      }
      if (el.titleTriangleSlot) {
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
  let waveBannerTimer = 0;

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

  function closeTilePopover() {
    inspectedPlacementUid = null;
    if (el.tilePopover) el.tilePopover.classList.add('hidden');
  }

  function applyCardPortrait(previewEl, unit) {
    if (!previewEl || !unit) return;
    const runtimeUrl = Models && Models.getDefenderPortrait ? Models.getDefenderPortrait(unit.id) : null;
    const portraitUrl = runtimeUrl || `./assets/portraits/${unit.id}.png?v=9`;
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
      card.addEventListener('click', () => {
        if (Audio) Audio.unlockFromGesture();
        movingPlacementUid = null;
        closeTilePopover();
        state.selectedUnitId = unit.id;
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

  let lastUiWave = -1;
  let lastUiPhase = '';
  let lastUiGold = -1;

  function updateUi() {
    el.body.dataset.state = state.status;
    const isPlaying = state.status === 'playing';
    const isGameOver = state.status === 'gameover';

    if (el.titleOverlay) el.titleOverlay.classList.toggle('hidden', state.status !== 'title');
    if (el.hudTop) el.hudTop.classList.toggle('hidden', !isPlaying);
    if (el.hudTriangleWidget) el.hudTriangleWidget.classList.toggle('hidden', !isPlaying);
    if (el.unitDockWrap) el.unitDockWrap.classList.toggle('hidden', !isPlaying);
    if (el.gameoverModal) el.gameoverModal.classList.toggle('hidden', !isGameOver);

    if (state.status === 'title' && el.titleBestRow) {
      if (state.bestEndlessKills > 0 || state.bestWave > 1) {
        el.titleBestRow.textContent = `Best Wave: ${Math.min(Rules.MAX_STORY_WAVES, state.bestWave)}/30 · Best Endless: ${state.bestEndlessKills}`;
        el.titleBestRow.classList.remove('hidden');
      } else {
        el.titleBestRow.classList.add('hidden');
      }
    }

    if (isPlaying) {
      const waveDef = Rules.getWaveDefinitionPure(state.wave);
      if (waveDef.isEndless) {
        if (lastUiWave !== state.wave) {
          el.hudWaveNum.innerHTML = `${iconHtml('flame', 'art-icon-xs')}<span>FINAL ENDLESS</span>`;
          el.hudWaveClass.textContent = 'Endless Stream';
          el.hudWaveClass.className = 'wave-class-tag mage';
          el.hudWaveTitle.textContent = 'Survive as long as possible!';
        }
        el.hudEndlessCounter.classList.remove('hidden');
        el.endlessKillsVal.textContent = String(state.endlessKills);
        el.endlessBestVal.textContent = String(state.bestEndlessKills);
      } else {
        if (lastUiWave !== state.wave) {
          el.hudWaveNum.textContent = `Wave ${state.wave}/${Rules.MAX_STORY_WAVES}`;
          const tri = Rules.TRIANGLE[waveDef.combatClass];
          el.hudWaveClass.innerHTML = tri
            ? `${iconHtml(waveDef.combatClass, 'art-icon-xs')}<span>${tri.label}</span>`
            : 'Mixed';
          el.hudWaveClass.className = `wave-class-tag ${waveDef.combatClass || ''}`;
          el.hudWaveTitle.textContent = waveDef.title;
        }
        el.hudEndlessCounter.classList.add('hidden');
      }
      lastUiWave = state.wave;

      if (lastUiGold !== state.gold) {
        el.goldVal.textContent = String(state.gold);
        lastUiGold = state.gold;
      }

      el.ryderHpText.textContent = `${Math.ceil(state.ryderHp)} / ${state.ryderMaxHp}`;
      const hpPct = Math.max(0, Math.min(100, (state.ryderHp / Math.max(1, state.ryderMaxHp)) * 100));
      el.ryderHpFill.style.width = `${hpPct}%`;

      if (el.btnStartWave) {
        el.btnStartWave.classList.toggle('hidden', state.phase !== 'build');
        el.buildTimerVal.textContent = String(Math.ceil(state.buildTimerSec));
      }

      if (el.dockHint) {
        if (state.phase === 'combat') {
          el.dockHint.textContent = 'Battle in progress! Defend Ryder!';
        } else if (movingPlacementUid) {
          el.dockHint.textContent = 'Tap an open glowing pad to move unit!';
        } else {
          const sel = Rules.DEFENDER_MAP[state.selectedUnitId];
          if (sel) {
            const zoneMsg = sel.combatClass === 'warrior' ? 'front row' : 'back row';
            el.dockHint.textContent = `Tap a ${zoneMsg} pad to place ${sel.shortName}!`;
          }
        }
      }

      if (lastUiPhase !== state.phase || lastUiGold === state.gold) {
        updateDockHighlights();
      }
      lastUiPhase = state.phase;
    }

    if (isGameOver) {
      saveStoredHighScores(state);
      const clearedWaves = state.beatStoryMode ? 30 : Math.max(0, state.wave - 1);
      if (el.gameoverBadge) {
        el.gameoverBadge.innerHTML = iconHtml(state.beatStoryMode ? 'flame' : 'crest', 'art-icon-crest');
      }
      el.gameoverTitle.textContent = state.beatStoryMode ? 'Endless Champion!' : 'Ryder Needs Rest!';
      el.gameoverSub.textContent = state.beatStoryMode
        ? `You beat all 30 waves and defeated ${state.endlessKills} Endless Pokémon!`
        : `You defended Adventure Bay to Wave ${state.wave}! Try Warriors in front and match counters!`;
      el.sumWave.textContent = `${clearedWaves} / 30`;
      el.sumKills.textContent = String(state.totalKills);
      el.sumEndless.textContent = String(state.endlessKills);
      el.sumBestEndless.textContent = String(state.bestEndlessKills);
    }
  }

  function startNewRun() {
    if (Audio) Audio.unlockFromGesture();
    const hs = loadStoredHighScores();
    state = Rules.createInitialGameStatePure(hs);
    state.status = 'playing';
    lastUiWave = -1;
    lastUiGold = -1;
    lastUiPhase = '';
    movingPlacementUid = null;
    closeTilePopover();
    renderDock();
    updateUi();
    showWaveBanner('Place your Pup Squad · 30s to Wave 1!', 2.6, 'paw');
  }

  function handleTileTap(col, row) {
    if (Audio) Audio.unlockFromGesture();
    if (state.status !== 'playing') return;

    if (state.phase !== 'build') {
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
      inspectedPlacementUid = existing.uid;
      const spec = Rules.DEFENDER_MAP[existing.unitId];
      if (spec) {
        el.tilePopName.innerHTML = `${iconHtml(spec.combatClass, 'art-icon-sm')}<span>${spec.name}</span>`;
      } else {
        el.tilePopName.textContent = 'Unit';
      }
      const refund = spec ? Math.round(spec.cost * 0.8) : 0;
      el.btnTileSell.innerHTML = `<span>Sell (+${refund}</span>${iconHtml('coin', 'art-icon-xs')}<span>)</span>`;
      el.tilePopover.classList.remove('hidden');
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
      } else if (ev.type === 'ryderHit') {
        spawnPopup(0, 2.2, Rules.RYDER_Z, `-${ev.dmg} HP`, 'ryder-hit');
      } else if (ev.type === 'boss') {
        if (Audio) Audio.playBossWarning();
        showWaveBanner(`${ev.title}!`, 3.4, ev.isMiniBoss ? 'flame' : 'battle');
      } else if (ev.type === 'clear') {
        if (Audio) Audio.playWaveClear();
        const parts = [`+${ev.clearBonus} gold`];
        if (ev.interestBonus > 0) parts.push(`+${ev.interestBonus} interest`);
        if (ev.speedBonus > 0) parts.push(`+${ev.speedBonus} fast`);
        showWaveBanner(`Wave ${ev.wave} Clear! ${parts.join(' · ')}`, 3.1, 'coin');
      } else if (ev.type === 'endlessUnlock') {
        if (Audio) Audio.playWaveClear();
        showWaveBanner('30 Waves Beat! Final Endless Rush Unlocked!', 4.0, 'crest');
      } else if (ev.type === 'gameover') {
        if (Audio) Audio.playGameOver();
      }
    }
  }

  let lastRenderedStatus = state.status;

  const battleScene = SceneApi.createBattleScene({
    canvas: el.canvas,
    getState: () => state,
    onTapTile: handleTileTap,
    onFrame(rawDt) {
      if (waveBannerTimer > 0) {
        waveBannerTimer -= rawDt;
        if (waveBannerTimer <= 0 && el.waveBanner) {
          el.waveBanner.classList.add('hidden');
        }
      }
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
        saveStoredHighScores(state);
        updateUi();
        lastRenderedStatus = state.status;
      } else if (state.status !== lastRenderedStatus) {
        updateUi();
        lastRenderedStatus = state.status;
      }
    },
  });

  // UI Button Bindings
  document.addEventListener('pointerdown', () => {
    if (Audio) Audio.unlockFromGesture();
  }, { capture: true, passive: true });

  el.btnPlay.addEventListener('click', startNewRun);
  el.btnPlayAgain.addEventListener('click', startNewRun);

  el.btnStartWave.addEventListener('click', () => {
    if (Audio) Audio.unlockFromGesture();
    if (state.status === 'playing' && state.phase === 'build') {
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

  el.btnMute.addEventListener('click', () => {
    if (!Audio) return;
    Audio.unlockFromGesture();
    const next = !Audio.isMuted();
    Audio.setMuted(next);
    el.btnMute.innerHTML = iconHtml(next ? 'soundOff' : 'soundOn', 'art-icon-sm');
  });

  el.btnTileMove.addEventListener('click', () => {
    if (inspectedPlacementUid) {
      movingPlacementUid = inspectedPlacementUid;
      closeTilePopover();
      updateUi();
    }
  });

  el.btnTileSell.addEventListener('click', () => {
    if (inspectedPlacementUid) {
      Rules.sellPlacementPure(state, inspectedPlacementUid);
      closeTilePopover();
      if (Audio) Audio.playCoin();
      updateUi();
    }
  });

  el.btnTileCancel.addEventListener('click', closeTilePopover);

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
      .register('./sw.js?v=9', { scope: './', updateViaCache: 'none' })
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
          if (!sessionStorage.getItem('paw_sw_reloaded_v9')) {
            sessionStorage.setItem('paw_sw_reloaded_v9', '1');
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
  };

  hydrateStaticArt();
  renderDock();
  updateUi();

  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    startNewRun();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

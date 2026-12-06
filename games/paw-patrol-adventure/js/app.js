// Paw Patrol Adventure - App Shell, Picker, Input & Offline PWA Controls
(function (root) {
  const Rules = root.PawAdventureRules;
  const Audio = root.PawAdventureAudio;
  const PupModels = root.PawPupModels;
  const EngineFactory = root.PawAdventureEngine;

  if (!Rules || !EngineFactory) return;

  const el = {
    body: document.body,
    playStage: document.getElementById('play-stage'),
    worldCanvas: document.getElementById('world-canvas'),
    heroCanvas: document.getElementById('hero-canvas'),
    previewCanvas: document.getElementById('preview-canvas'),
    titleScreen: document.getElementById('title-screen'),
    gameHud: document.getElementById('game-hud'),
    jumpHint: document.getElementById('jump-hint'),
    offlineBanner: document.getElementById('offline-banner'),
    toastBanner: document.getElementById('toast-banner'),
    hudPupName: document.getElementById('hud-pup-name'),
    hudLevelName: document.getElementById('hud-level-name'),
    hudTreats: document.getElementById('hud-treats'),
    hudProgressFill: document.getElementById('hud-progress-fill'),
    pupGrid: document.getElementById('pup-grid'),
    levelGrid: document.getElementById('level-grid'),
    selectedPupName: document.getElementById('selected-pup-name'),
    selectedPupRole: document.getElementById('selected-pup-role'),
    selectedPupPerk: document.getElementById('selected-pup-perk'),
    statSpeed: document.getElementById('stat-speed'),
    statJump: document.getElementById('stat-jump'),
    statTough: document.getElementById('stat-tough'),
    btnStartGame: document.getElementById('btn-start-game'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause'),
    pauseModal: document.getElementById('pause-modal'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartLevel: document.getElementById('btn-restart-level'),
    btnChangePup: document.getElementById('btn-change-pup'),
    victoryModal: document.getElementById('victory-modal'),
    victorySummary: document.getElementById('victory-summary'),
    victoryTreats: document.getElementById('victory-treats'),
    victoryWorld: document.getElementById('victory-world'),
    btnNextLevel: document.getElementById('btn-next-level'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnVictoryPicker: document.getElementById('btn-victory-picker'),
    btnInstallHud: document.getElementById('btn-install-hud'),
    btnInstallTitle: document.getElementById('btn-install-title'),
    installModal: document.getElementById('install-modal'),
    btnCloseInstall: document.getElementById('btn-close-install'),
  };

  let selectedPupId = Rules.PUPS[0].id;
  let selectedLevelId = Rules.LEVELS[0].id;
  let appState = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
  let toastTimeout = 0;

  function showToast(msg, durationMs = 2000) {
    if (!el.toastBanner) return;
    el.toastBanner.textContent = msg;
    el.toastBanner.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toastBanner.classList.add('hidden');
    }, durationMs);
  }

  function setAppState(nextState) {
    appState = nextState;
    el.body.dataset.state = nextState;
    el.titleScreen.classList.toggle('hidden', nextState !== 'title');
    el.gameHud.classList.toggle('hidden', nextState === 'title');
    el.jumpHint.classList.toggle('hidden', nextState !== 'playing');
    el.pauseModal.classList.toggle('hidden', nextState !== 'paused');
    el.victoryModal.classList.toggle('hidden', nextState !== 'gameover');
    if (previewRenderer) {
      previewRenderer.setActive(nextState === 'title');
    }
  }

  const previewRenderer = EngineFactory.createPickerPreviewRenderer(el.previewCanvas);

  const engine = EngineFactory.createGameEngine({
    worldCanvas: el.worldCanvas,
    heroCanvas: el.heroCanvas,
    onToast: (msg) => showToast(msg, 1800),
    onHudUpdate: (sim, force) => {
      const pup = Rules.getPupById(sim.pupId);
      const level = Rules.getLevelById(sim.levelId);
      if (force) {
        el.hudPupName.textContent = pup.name;
        el.hudLevelName.textContent = level.name;
      }
      el.hudTreats.textContent = `🦴 ${sim.treatsCollected}/${sim.totalTreats}`;
      const pct = Math.max(0, Math.min(100, Math.round((sim.x / level.finishX) * 100)));
      el.hudProgressFill.style.width = `${pct}%`;
    },
    onFinish: (sim) => {
      const pup = Rules.getPupById(sim.pupId);
      const level = Rules.getLevelById(sim.levelId);
      el.victorySummary.textContent = `${pup.name} rescued ${level.name} and saved the day!`;
      el.victoryTreats.textContent = `${sim.treatsCollected} / ${sim.totalTreats}`;
      el.victoryWorld.textContent = level.name;
      setAppState('gameover');
    },
  });

  function updateSpotlightCard() {
    const pup = Rules.getPupById(selectedPupId);
    el.selectedPupName.textContent = pup.name;
    el.selectedPupRole.textContent = pup.role;
    el.selectedPupPerk.textContent = pup.perkDetail;

    const speedPct = Math.round(((pup.walkSpeed - 210) / 130) * 100);
    const jumpPct = Math.round(((pup.jumpVel - 560) / 250) * 100);
    const toughPct = Math.round((1 - pup.hitDuration / 0.65) * 100);
    el.statSpeed.style.width = `${Math.max(25, Math.min(100, speedPct))}%`;
    el.statJump.style.width = `${Math.max(25, Math.min(100, jumpPct))}%`;
    el.statTough.style.width = `${Math.max(25, Math.min(100, toughPct))}%`;

    previewRenderer.setPup(pup.id);

    const cards = el.pupGrid.querySelectorAll('.pup-card');
    cards.forEach((btn) => {
      const isSel = btn.dataset.pupId === selectedPupId;
      btn.classList.toggle('selected', isSel);
      btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
    });
  }

  function updateLevelSelection() {
    const cards = el.levelGrid.querySelectorAll('.level-card');
    cards.forEach((btn) => {
      const isSel = btn.dataset.levelId === selectedLevelId;
      btn.classList.toggle('selected', isSel);
      btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
    });
  }

  function renderPickers() {
    el.pupGrid.innerHTML = '';
    Rules.PUPS.forEach((pup) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pup-card';
      btn.dataset.pupId = pup.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `${pup.name} - ${pup.perkShort}`);
      btn.innerHTML = `
        <div class="pup-card-top">
          <span class="pup-swatch" style="background:${pup.colorPrimary}"></span>
          <strong>${pup.name}</strong>
        </div>
        <span>${pup.perkShort}</span>
      `;
      btn.addEventListener('click', () => {
        selectedPupId = pup.id;
        updateSpotlightCard();
      });
      el.pupGrid.appendChild(btn);
    });

    el.levelGrid.innerHTML = '';
    Rules.LEVELS.forEach((lvl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'level-card';
      btn.dataset.levelId = lvl.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `${lvl.name} - ${lvl.subtitle}`);
      btn.innerHTML = `
        <span class="level-emoji" aria-hidden="true">${lvl.badgeIcon}</span>
        <div>
          <strong>${lvl.name}</strong>
          <span>${lvl.subtitle}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        selectedLevelId = lvl.id;
        updateLevelSelection();
      });
      el.levelGrid.appendChild(btn);
    });

    updateSpotlightCard();
    updateLevelSelection();
  }

  function startSelectedLevel() {
    setAppState('playing');
    engine.startLevel(selectedPupId, selectedLevelId);
  }

  function syncMuteBtn() {
    if (!Audio || !el.btnMute) return;
    const muted = Audio.isMuted();
    el.btnMute.textContent = muted ? '🔇' : '🔊';
    el.btnMute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  }

  el.btnStartGame.addEventListener('click', startSelectedLevel);
  el.btnMute.addEventListener('click', () => {
    if (!Audio) return;
    Audio.setMuted(!Audio.isMuted());
    syncMuteBtn();
  });

  el.btnPause.addEventListener('click', () => {
    if (appState !== 'playing') return;
    engine.setPaused(true);
    setAppState('paused');
  });

  el.btnResume.addEventListener('click', () => {
    if (appState !== 'paused') return;
    engine.setPaused(false);
    setAppState('playing');
  });

  el.btnRestartLevel.addEventListener('click', () => {
    startSelectedLevel();
  });

  el.btnChangePup.addEventListener('click', () => {
    engine.stop();
    setAppState('title');
  });

  el.btnPlayAgain.addEventListener('click', () => {
    startSelectedLevel();
  });

  el.btnNextLevel.addEventListener('click', () => {
    const idx = Rules.LEVELS.findIndex((l) => l.id === selectedLevelId);
    const nextIdx = (idx + 1) % Rules.LEVELS.length;
    selectedLevelId = Rules.LEVELS[nextIdx].id;
    updateLevelSelection();
    startSelectedLevel();
  });

  el.btnVictoryPicker.addEventListener('click', () => {
    engine.stop();
    setAppState('title');
  });

  // Tap/Touch/Mouse anywhere on play stage jumps!
  el.playStage.addEventListener('pointerdown', (e) => {
    if (appState !== 'playing') return;
    e.preventDefault();
    engine.triggerJump(true);
  });
  window.addEventListener('pointerup', () => {
    engine.triggerJump(false);
  });
  window.addEventListener('pointercancel', () => {
    engine.triggerJump(false);
  });

  // Keyboard bindings (Space/Up/W jump, P/Escape pause, R restart, M mute)
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (appState === 'playing') {
        e.preventDefault();
        engine.triggerJump(true);
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (appState === 'playing') {
        engine.setPaused(true);
        setAppState('paused');
      } else if (appState === 'paused') {
        engine.setPaused(false);
        setAppState('playing');
      }
    } else if (e.code === 'KeyR') {
      if (appState === 'playing' || appState === 'paused' || appState === 'gameover') {
        startSelectedLevel();
      }
    } else if (e.code === 'KeyM') {
      if (Audio) {
        Audio.setMuted(!Audio.isMuted());
        syncMuteBtn();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      engine.triggerJump(false);
    }
  });

  window.addEventListener('resize', () => {
    engine.resize();
  });

  // PWA Install, Offline State & Android Immersive Fullscreen
  let deferredInstallPrompt = null;
  const standaloneMedia = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
  const fullscreenMedia = window.matchMedia ? window.matchMedia('(display-mode: fullscreen)') : null;

  function isAppStandalone() {
    return (
      Boolean(standaloneMedia && standaloneMedia.matches) ||
      Boolean(fullscreenMedia && fullscreenMedia.matches) ||
      window.navigator.standalone === true
    );
  }

  function isIOSDevice() {
    const ua = ((window.navigator && window.navigator.userAgent) || '').toLowerCase();
    return /iphone|ipad|ipod/.test(ua);
  }

  function isAndroidDevice() {
    const ua = ((window.navigator && window.navigator.userAgent) || '').toLowerCase();
    return /android/.test(ua);
  }

  function isPwaLaunchContext() {
    return (
      isAppStandalone() ||
      Boolean(window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) ||
      (typeof document.referrer === 'string' && document.referrer.startsWith('android-app://'))
    );
  }

  function syncPwaUi() {
    const ui = Rules.resolvePwaInstallUiState({
      isStandalone: isAppStandalone(),
      hasDeferredPrompt: Boolean(deferredInstallPrompt),
      isIOS: isIOSDevice(),
    });
    [el.btnInstallHud, el.btnInstallTitle].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('hidden', !ui.visible);
      const lbl = btn.querySelector('.btn-install-label');
      if (lbl && ui.label) lbl.textContent = ui.label;
    });
  }

  function syncOfflineBanner() {
    if (!el.offlineBanner) return;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    el.offlineBanner.classList.toggle('hidden', !offline);
  }

  async function onInstallClick() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try {
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') deferredInstallPrompt = null;
      } catch {
        deferredInstallPrompt = null;
      }
      syncPwaUi();
      return;
    }
    el.installModal.classList.remove('hidden');
  }

  if (el.btnInstallHud) el.btnInstallHud.addEventListener('click', onInstallClick);
  if (el.btnInstallTitle) el.btnInstallTitle.addEventListener('click', onInstallClick);
  if (el.btnCloseInstall) {
    el.btnCloseInstall.addEventListener('click', () => el.installModal.classList.add('hidden'));
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncPwaUi();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    el.installModal.classList.add('hidden');
    syncPwaUi();
  });

  window.addEventListener('online', syncOfflineBanner);
  window.addEventListener('offline', syncOfflineBanner);

  // Android Immersive Fullscreen handler
  let lastFsAttempt = 0;
  function tryEnterImmersiveFullscreen() {
    const target = document.documentElement;
    if (!target) return;
    const allowed = Rules.shouldRequestAndroidImmersiveFullscreenPure({
      isAndroid: isAndroidDevice(),
      isPwaSession: isPwaLaunchContext(),
      isFullscreenActive: Boolean(document.fullscreenElement || document.webkitFullscreenElement),
      hasFullscreenApi:
        typeof target.requestFullscreen === 'function' ||
        typeof target.webkitRequestFullscreen === 'function',
      userActivationActive:
        window.navigator && window.navigator.userActivation
          ? window.navigator.userActivation.isActive
          : true,
    });
    if (!allowed) return;
    const now = Date.now();
    if (now - lastFsAttempt < 500) return;
    lastFsAttempt = now;

    if (typeof target.requestFullscreen === 'function') {
      try {
        const p = target.requestFullscreen({ navigationUI: 'hide' });
        if (p && p.catch) {
          p.catch(() => {
            try {
              target.requestFullscreen().catch(() => {
                lastFsAttempt = 0;
              });
            } catch {
              lastFsAttempt = 0;
            }
          });
        }
      } catch {
        lastFsAttempt = 0;
      }
    } else if (typeof target.webkitRequestFullscreen === 'function') {
      try {
        target.webkitRequestFullscreen();
      } catch {}
    }
  }

  document.addEventListener('pointerup', tryEnterImmersiveFullscreen, { capture: true, passive: true });
  document.addEventListener('touchend', tryEnterImmersiveFullscreen, { capture: true, passive: true });
  document.addEventListener('click', tryEnterImmersiveFullscreen, { capture: true, passive: true });
  document.addEventListener('fullscreenchange', () => {
    engine.resize();
    syncPwaUi();
  });

  // Service Worker registration
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !reloaded) {
          reloaded = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    });
  }

  // Init UI & Preload + Cache All Direct Pup Models
  renderPickers();
  syncMuteBtn();
  syncPwaUi();
  syncOfflineBanner();

  // ?autostart=1 support for direct testing
  const params = new URLSearchParams(window.location.search);
  const paramPup = params.get('pup');
  const paramLevel = params.get('level');
  if (paramPup) selectedPupId = Rules.getPupById(paramPup).id;
  if (paramLevel) selectedLevelId = Rules.getLevelById(paramLevel).id;
  updateSpotlightCard();
  updateLevelSelection();

  if (PupModels) {
    PupModels.ensurePupModelsLoaded(selectedPupId, (loadedPupId) => {
      if (loadedPupId === selectedPupId) {
        previewRenderer.refreshModel();
      }
      const activeSim = engine.getSim && engine.getSim();
      if (activeSim && activeSim.pupId === loadedPupId) {
        engine.refreshHeroModel();
      }
    });
  }

  if (params.get('autostart') === '1') {
    startSelectedLevel();
  } else {
    setAppState('title');
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

// Pup Treat Factory - Idle + Clicker + Conveyor App Shell & Direct 3D Menu Selection (Pups, Factory, Help Wanted)
(function (root) {
  const Rules = root.PupFactoryRules;
  const Icons = root.PupFactoryIcons;
  const Audio = root.PupFactoryAudio;
  const PupModels = root.PupFactoryModels;
  const SceneFactory = root.PupFactoryScene;

  if (!Rules || !SceneFactory) return;

  const el = {
    canvas: document.getElementById('factory-canvas'),
    popupLayer: document.getElementById('popup-layer'),
    offlineBanner: document.getElementById('offline-banner'),
    hudTreats: document.getElementById('hud-treats'),
    hudRate: document.getElementById('hud-rate'),
    partyMeterWrap: document.getElementById('party-meter-wrap'),
    partyFill: document.getElementById('party-fill'),
    partyLabel: document.getElementById('party-label'),
    btnMute: document.getElementById('btn-mute'),
    btnInstall: document.getElementById('btn-install'),
    dockBadge: document.getElementById('dock-badge'),
    dockTitle: document.getElementById('dock-title'),
    dockHint: document.getElementById('dock-hint'),
    dockStats: document.getElementById('dock-stats'),
    panelPups: document.getElementById('panel-pups'),
    panelFactory: document.getElementById('panel-factory'),
    panelHelpers: document.getElementById('panel-helpers'),
    pupUpgradesGrid: document.getElementById('pup-upgrades-grid'),
    factoryUpgradesGrid: document.getElementById('factory-upgrades-grid'),
    helpersGrid: document.getElementById('helpers-grid'),
    welcomeModal: document.getElementById('welcome-modal'),
    welcomeDesc: document.getElementById('welcome-desc'),
    welcomeAmount: document.getElementById('welcome-amount'),
    btnClaimOffline: document.getElementById('btn-claim-offline'),
    installModal: document.getElementById('install-modal'),
    btnCloseInstall: document.getElementById('btn-close-install'),
  };

  function loadInitialState() {
    let raw = null;
    try {
      raw = localStorage.getItem(Rules.SAVE_KEY);
    } catch {}
    const state = Rules.deserializeStatePure(raw, Date.now());
    const offlineCalc = raw ? Rules.applyOfflineEarningsPure(state, Date.now()) : { earned: 0 };
    return { state, offlineCalc };
  }

  const { state, offlineCalc } = loadInitialState();
  // Menu mode ('pups' | 'factory' | 'helpers') is controlled by clicking Pups, Factory, or Help Wanted sign in 3D!
  let activeMenu = 'pups';

  function saveState() {
    try {
      localStorage.setItem(Rules.SAVE_KEY, Rules.serializeStatePure(state, Date.now()));
    } catch {}
  }

  function spawnDomPopup(screenX, screenY, text, specialKind) {
    if (!el.popupLayer) return;
    if (el.popupLayer.children.length > 18) {
      el.popupLayer.removeChild(el.popupLayer.firstChild);
    }
    const pop = document.createElement('div');
    pop.className = `float-popup${specialKind && specialKind !== 'normal' ? ` ${specialKind}` : ''}`;
    pop.style.left = `${Math.round(screenX)}px`;
    pop.style.top = `${Math.round(screenY)}px`;
    pop.textContent = text;
    el.popupLayer.appendChild(pop);
    setTimeout(() => {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 750);
  }

  const holdState = Rules.createHoldFeedStatePure();
  const idleReactionState = Rules.createIdleReactionStatePure();
  let lastManualInteractionMs = performance.now();

  function noteUserInteraction() {
    lastManualInteractionMs = performance.now();
    if (Audio && typeof Audio.unlockFromGesture === 'function') {
      Audio.unlockFromGesture();
    }
  }

  document.addEventListener('pointerdown', noteUserInteraction, { capture: true, passive: true });
  document.addEventListener('keydown', noteUserInteraction, { capture: true, passive: true });

  const scene = SceneFactory.createFactoryScene({
    canvas: el.canvas,
    getState: () => state,
    getActiveMenu: () => activeMenu,
    onTapPup: (pupId) => handleTapPup(pupId, { isHoldRepeat: false }),
    onHoldPupStart: (pupId, pointerId) => {
      noteUserInteraction();
      Rules.startHoldFeedPure(holdState, pupId, pointerId);
      scene.setHeldPup(pupId);
      if (el.canvas) el.canvas.dataset.holdingPup = pupId || '';
    },
    onHoldPupMove: (pupId, pointerId) => {
      noteUserInteraction();
      if (holdState.activePupId !== pupId) {
        Rules.startHoldFeedPure(holdState, pupId, pointerId);
        scene.setHeldPup(pupId);
        if (el.canvas) el.canvas.dataset.holdingPup = pupId || '';
      }
    },
    onHoldPupEnd: (pointerId) => {
      if (Rules.stopHoldFeedPure(holdState, pointerId)) {
        scene.setHeldPup(null);
        if (el.canvas) el.canvas.dataset.holdingPup = '';
      }
    },
    onTapHelper: (helperId) => handleTapHelper(helperId),
    onTapConsoleButton: (btnIdx, pt) => handleTapConsoleButton(btnIdx, pt),
    onTapBalloon: () => handleTapBalloon(),
    onSelectFactory: () => selectFactoryMenu(),
    onSelectHelp: () => selectHelpMenu(),
    onFloatingPopup: (sx, sy, txt, kind) => spawnDomPopup(sx, sy, txt, kind),
  });

  function syncMenuVisibility() {
    if (el.canvas) {
      el.canvas.dataset.activeMenu = activeMenu;
      el.canvas.dataset.selectedPup = state.selectedPupId;
    }
    el.panelPups.classList.toggle('hidden', activeMenu !== 'pups');
    el.panelFactory.classList.toggle('hidden', activeMenu !== 'factory');
    if (el.panelHelpers) el.panelHelpers.classList.toggle('hidden', activeMenu !== 'helpers');
  }

  function selectFactoryMenu() {
    noteUserInteraction();
    activeMenu = 'factory';
    syncMenuVisibility();
    if (Audio) Audio.playChomp('normal', 1.15);
    renderHudAndCards();
  }

  function selectHelpMenu() {
    noteUserInteraction();
    activeMenu = 'helpers';
    syncMenuVisibility();
    if (Audio) Audio.playChomp('normal', 1.25);
    renderHudAndCards();
  }

  function handleTapPup(pupId, opts = {}) {
    noteUserInteraction();
    const isHoldRepeat = Boolean(opts && opts.isHoldRepeat);
    const wasSelected = activeMenu === 'pups' && state.selectedPupId === pupId;
    state.selectedPupId = pupId;
    activeMenu = 'pups';
    syncMenuVisibility();
    const res = Rules.tapPupPure(state, pupId);
    const label = `+${Rules.formatTreatCountPure(res.gained)} ${
      res.specialKind === 'rainbow' ? '🌈' : res.specialKind === 'gold' ? '✨' : res.specialKind === 'red' ? '🍓' : '🦴'
    }`;
    scene.triggerPupChompEffect(pupId, label, res.specialKind);
    if (wasSelected && !isHoldRepeat) {
      scene.triggerPupTrick(pupId);
    }
    if (Audio) Audio.playPupVoice(pupId, res.specialKind, 0.94 + Math.random() * 0.14);
    if (res.partyTriggered) {
      if (Audio) Audio.playPartyStart();
      scene.triggerCelebrationBurst('party');
      const rect = el.canvas ? el.canvas.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight, left: 0, top: 0 };
      spawnDomPopup(rect.left + rect.width * 0.5, rect.top + rect.height * 0.28, '🎉 SNACK PARTY! 2x 🌈', 'rainbow');
    }
    renderHudAndCards();
  }

  function handleTapHelper(helperId) {
    const res = Rules.tapHelperPure(state, helperId);
    if (!res.ok) return;
    scene.triggerHelperTrick(helperId, '', res.specialKind);
    if (Audio) Audio.playHelperSillySound(helperId);
  }

  function handleTapConsoleButton(btnIdx) {
    const res = Rules.tapConsoleButtonPure(state, btnIdx);
    if (!res.ok) return;
    if (Audio) Audio.playConsoleNote(btnIdx);
  }

  function handleTapBalloon() {
    const res = Rules.tapBalloonPure(state);
    if (!res.ok) return;
    const label = res.popped
      ? res.gained > 0
        ? `+${Rules.formatTreatCountPure(res.gained)} 🎉`
        : '🎉 POP!'
      : '';
    scene.triggerBalloonHit(res.popped, res.hits, label, res.specialKind);
    if (Audio) Audio.playBalloonTap(res.popped, res.hits);
    if (res.popped) renderHudAndCards();
  }

  let renderedUpgradePupId = null;
  const pupCardCache = new Map();
  let factoryCardsBuilt = false;
  const factoryCardCache = new Map();
  let helperCardsBuilt = false;
  const helperCardCache = new Map();

  function getIconHtml(iconId) {
    if (Icons && typeof Icons.getUpgradeIconSvg === 'function') {
      return Icons.getUpgradeIconSvg(iconId);
    }
    return '';
  }

  function renderPupUpgrades() {
    const pup = Rules.getPupById(state.selectedPupId);
    const stats = Rules.getPupStatsPure(state, pup.id);

    if (activeMenu === 'pups') {
      el.dockBadge.textContent = stats.mightyUnlocked ? '⚡' : pup.icon;
      el.dockBadge.style.background = pup.colorPrimary;
      el.dockTitle.textContent = stats.mightyUnlocked ? `⚡ Mighty ${pup.name}'s Upgrades` : `${pup.name}'s Upgrades`;
      el.dockHint.textContent = 'Tap a pup, Help Sign, or factory!';
      el.dockStats.textContent = `${stats.bitesPerEat} treat${stats.bitesPerEat > 1 ? 's' : ''}/bite · ${stats.eatIntervalSec.toFixed(1)}s${stats.autoEatUnlocked ? ' · 🤖 Auto' : ''}${stats.mightyUnlocked ? ' · ⚡ 2x' : ''}`;
    }

    el.pupUpgradesGrid.classList.toggle('has-mighty', Boolean(stats.autoEatUnlocked));

    const order = ['autoEat', 'fasterEat', 'multiBite', 'treatPower', 'mighty'];
    if (renderedUpgradePupId !== pup.id) {
      renderedUpgradePupId = pup.id;
      pupCardCache.clear();
      el.pupUpgradesGrid.innerHTML = '';

      order.forEach((key) => {
        const spec = pup.upgrades[key];
        if (!spec) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'up-card is-locked';
        btn.dataset.testid = `pup-up-${pup.id}-${key}`;
        btn.innerHTML = `
          <div class="up-medallion-wrap">
            <div class="up-medallion" aria-hidden="true">${getIconHtml(`${pup.id}-${key}`)}</div>
            <span class="up-lv-chip tabular-nums"></span>
          </div>
          <span class="up-title">${spec.name}</span>
          <p class="up-desc">${spec.desc}</p>
          <div class="up-cost tabular-nums">
            <div class="up-progress-fill"></div>
            <span class="up-cost-val"></span>
          </div>
        `;
        btn.addEventListener('click', () => {
          const res = Rules.buyPupUpgradePure(state, pup.id, key);
          if (res.ok) {
            if (Audio) Audio.playUpgrade();
            if (key === 'mighty') {
              scene.refreshPupModel(pup.id, true);
              if (PupModels && typeof PupModels.ensureSingleMightyPupLoaded === 'function') {
                PupModels.ensureSingleMightyPupLoaded(pup.id, (loadedId) => {
                  scene.refreshPupModel(loadedId, true);
                });
              }
            }
            scene.triggerCelebrationBurst('pup', pup.id);
            saveState();
            renderHudAndCards();
          }
        });
        el.pupUpgradesGrid.appendChild(btn);
        pupCardCache.set(key, {
          btn,
          lvChipEl: btn.querySelector('.up-lv-chip'),
          fillEl: btn.querySelector('.up-progress-fill'),
          costValEl: btn.querySelector('.up-cost-val'),
        });
      });
    }

    order.forEach((key) => {
      const spec = pup.upgrades[key];
      const refs = pupCardCache.get(key);
      if (!spec || !refs) return;
      const isMightyCard = key === 'mighty';
      const hideMighty = isMightyCard && !stats.autoEatUnlocked;
      const lv = stats.levels[key] || 0;
      const unlocked = lv >= 1;
      const maxed = lv >= spec.maxLevel;
      const cost = Rules.getPupUpgradeCostPure(pup.id, key, lv);
      const canAfford = !hideMighty && !maxed && state.treats >= cost;
      const nextClass = `up-card ${unlocked ? 'is-unlocked' : 'is-locked'}${isMightyCard ? ' is-mighty-card' : ''}${maxed ? ' owned' : canAfford ? ' affordable' : ''}${hideMighty ? ' hidden' : ''}`;
      if (refs.btn.className !== nextClass) refs.btn.className = nextClass;
      const shouldDisable = hideMighty || maxed || !canAfford;
      if (refs.btn.disabled !== shouldDisable) refs.btn.disabled = shouldDisable;

      if (refs.fillEl) {
        const pct = Math.round(Rules.getUpgradeProgressFracPure(state.treats, cost) * 100);
        const w = `${maxed ? 100 : pct}%`;
        if (refs.fillEl.style.width !== w) refs.fillEl.style.width = w;
      }

      const nextLvText = maxed ? 'MAX' : `${lv}/${spec.maxLevel}`;
      if (refs.lvChipEl.textContent !== nextLvText) refs.lvChipEl.textContent = nextLvText;
      const nextVal = maxed ? '✅ Unlocked!' : `🦴 ${Rules.formatTreatCountPure(cost)}`;
      if (refs.costValEl.textContent !== nextVal) refs.costValEl.textContent = nextVal;
    });
  }

  function renderFactoryUpgrades() {
    const mods = Rules.getFactoryModifiersPure(state);
    if (activeMenu === 'factory') {
      el.dockBadge.textContent = '🏭';
      el.dockBadge.style.background = '#0284c7';
      el.dockTitle.textContent = `Treat Factory (${mods.unlockedCount}/16)`;
      el.dockHint.textContent = 'Tap a pup or Help Sign above!';
      const redPct = Math.round(mods.redChance * 100);
      el.dockStats.textContent = `Speed ${mods.speedMult.toFixed(1)}x · Base ${Rules.formatTreatCountPure(mods.baseValue)}🦴${redPct > 0 ? ` · ${redPct}% Red` : ''}`;
    }

    if (!factoryCardsBuilt) {
      factoryCardsBuilt = true;
      factoryCardCache.clear();
      el.factoryUpgradesGrid.innerHTML = '';

      Rules.FACTORY_UPGRADES.forEach((up, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'up-card is-locked';
        btn.dataset.testid = `factory-up-${up.id}`;
        btn.innerHTML = `
          <div class="up-medallion-wrap">
            <div class="up-medallion" aria-hidden="true">${getIconHtml(up.id)}</div>
            <span class="up-lv-chip tabular-nums">#${idx + 1}</span>
          </div>
          <span class="up-title">${up.name}</span>
          <p class="up-desc">${up.desc}</p>
          <div class="up-cost tabular-nums">
            <div class="up-progress-fill"></div>
            <span class="up-cost-val"></span>
          </div>
        `;
        btn.addEventListener('click', () => {
          const res = Rules.buyFactoryUpgradePure(state, up.id);
          if (res.ok) {
            if (Audio) Audio.playUpgrade();
            scene.triggerFactoryPulse();
            scene.triggerCelebrationBurst('factory', up.id);
            saveState();
            renderHudAndCards();
          }
        });
        el.factoryUpgradesGrid.appendChild(btn);
        factoryCardCache.set(up.id, {
          btn,
          fillEl: btn.querySelector('.up-progress-fill'),
          costValEl: btn.querySelector('.up-cost-val'),
        });
      });
    }

    Rules.FACTORY_UPGRADES.forEach((up) => {
      const refs = factoryCardCache.get(up.id);
      if (!refs) return;
      const owned = Boolean(state.factoryUnlocked[up.id]);
      const canAfford = !owned && state.treats >= up.cost;
      const nextClass = `up-card ${owned ? 'is-unlocked owned' : 'is-locked'}${canAfford ? ' affordable' : ''}`;
      if (refs.btn.className !== nextClass) refs.btn.className = nextClass;
      const shouldDisable = owned || !canAfford;
      if (refs.btn.disabled !== shouldDisable) refs.btn.disabled = shouldDisable;
      if (refs.fillEl) {
        const pct = Math.round(Rules.getUpgradeProgressFracPure(state.treats, up.cost) * 100);
        const w = `${owned ? 100 : pct}%`;
        if (refs.fillEl.style.width !== w) refs.fillEl.style.width = w;
      }
      const nextVal = owned ? '✅ Built!' : `🦴 ${Rules.formatTreatCountPure(up.cost)}`;
      if (refs.costValEl.textContent !== nextVal) refs.costValEl.textContent = nextVal;
    });
  }

  function renderHelpers() {
    if (!el.helpersGrid) return;
    const helpersList = Rules.HELPERS || [];
    const hiredCount = helpersList.filter((h) => Boolean(state.helpersUnlocked && state.helpersUnlocked[h.id])).length;
    const mods = Rules.getFactoryModifiersPure(state);

    if (activeMenu === 'helpers') {
      el.dockBadge.textContent = '📋';
      el.dockBadge.style.background = '#ef4444';
      el.dockTitle.textContent = `Help Wanted (${hiredCount}/${helpersList.length})`;
      el.dockHint.textContent = 'Hired friends scurry & eat treats!';
      const tpsInfo = Rules.computeTotalAutoTreatsPerSecPure(state);
      el.dockStats.textContent = `+${Rules.formatTreatCountPure(tpsInfo.helperTps || 0)} / sec from Help`;
    }

    if (!helperCardsBuilt) {
      helperCardsBuilt = true;
      helperCardCache.clear();
      el.helpersGrid.innerHTML = '';

      helpersList.forEach((h, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'up-card is-locked';
        btn.dataset.testid = `helper-up-${h.id}`;
        btn.innerHTML = `
          <div class="up-medallion-wrap">
            <div class="up-medallion" aria-hidden="true">${getIconHtml(`helper-${h.id}`)}</div>
            <span class="up-lv-chip tabular-nums">#${idx + 1}</span>
          </div>
          <span class="up-title">${h.name}</span>
          <p class="up-desc">${h.desc} (+${Rules.formatTreatCountPure(h.baseTreatsPerSec)}/s)</p>
          <div class="up-cost tabular-nums">
            <div class="up-progress-fill"></div>
            <span class="up-cost-val"></span>
          </div>
        `;
        btn.addEventListener('click', () => {
          const res = Rules.buyHelperPure(state, h.id);
          if (res.ok) {
            if (Audio) Audio.playUpgrade();
            scene.triggerHelpSignPulse();
            scene.triggerCelebrationBurst('helper', h.id);
            if (PupModels && typeof PupModels.ensureSingleHelperLoaded === 'function') {
              PupModels.ensureSingleHelperLoaded(h.id, (loadedId) => scene.refreshHelperModel(loadedId));
            }
            saveState();
            renderHudAndCards();
          }
        });
        el.helpersGrid.appendChild(btn);
        helperCardCache.set(h.id, {
          btn,
          fillEl: btn.querySelector('.up-progress-fill'),
          costValEl: btn.querySelector('.up-cost-val'),
        });
      });
    }

    helpersList.forEach((h) => {
      const refs = helperCardCache.get(h.id);
      if (!refs) return;
      const owned = Boolean(state.helpersUnlocked && state.helpersUnlocked[h.id]);
      const canAfford = !owned && state.treats >= h.cost;
      const nextClass = `up-card ${owned ? 'is-unlocked owned' : 'is-locked'}${canAfford ? ' affordable' : ''}`;
      if (refs.btn.className !== nextClass) refs.btn.className = nextClass;
      const shouldDisable = owned || !canAfford;
      if (refs.btn.disabled !== shouldDisable) refs.btn.disabled = shouldDisable;
      if (refs.fillEl) {
        const pct = Math.round(Rules.getUpgradeProgressFracPure(state.treats, h.cost) * 100);
        const w = `${owned ? 100 : pct}%`;
        if (refs.fillEl.style.width !== w) refs.fillEl.style.width = w;
      }
      const nextVal = owned ? '✅ Hired!' : `🦴 ${Rules.formatTreatCountPure(h.cost)}`;
      if (refs.costValEl.textContent !== nextVal) refs.costValEl.textContent = nextVal;
    });
  }

  function renderPartyMeter() {
    if (!el.partyMeterWrap || !el.partyFill || !el.partyLabel) return;
    const partyLeft = Number(state.partyTimerSec) || 0;
    const active = partyLeft > 0;
    el.partyMeterWrap.classList.toggle('party-active', active);
    if (active) {
      el.partyFill.style.width = '100%';
      el.partyLabel.textContent = `🎉 SNACK PARTY! ${Math.ceil(partyLeft)}s (2x)`;
    } else {
      const target = Rules.PARTY_TAP_TARGET || 18;
      const charge = Math.min(target, Number(state.partyCharge) || 0);
      const pct = Math.round((charge / target) * 100);
      el.partyFill.style.width = `${pct}%`;
      el.partyLabel.textContent = `🎉 Snack Party ${charge}/${target}`;
    }
  }

  function renderHudAndCards() {
    el.hudTreats.textContent = `🦴 ${Rules.formatTreatCountPure(state.treats)}`;
    const { tps, activeAutoPups, hiredHelpersCount } = Rules.computeTotalAutoTreatsPerSecPure(state);
    const rateLabel = tps > 0 && tps < 10 ? tps.toFixed(1) : Rules.formatTreatCountPure(tps);
    const parts = [];
    if (activeAutoPups > 0) parts.push(`${activeAutoPups} Auto`);
    if (hiredHelpersCount > 0) parts.push(`${hiredHelpersCount} Help`);
    el.hudRate.textContent = parts.length > 0 ? `+${rateLabel} / sec · ${parts.join(' · ')}` : 'Tap any pup to eat!';

    renderPartyMeter();

    if (activeMenu === 'pups') {
      renderPupUpgrades();
    } else if (activeMenu === 'factory') {
      renderFactoryUpgrades();
    } else {
      renderHelpers();
    }
  }

  function renderAll() {
    syncMenuVisibility();
    renderPupUpgrades();
    renderFactoryUpgrades();
    renderHelpers();
    renderHudAndCards();
  }

  function syncMuteBtn() {
    if (!Audio || !el.btnMute) return;
    const muted = Audio.isMuted();
    el.btnMute.textContent = muted ? '🔇' : '🔊';
    el.btnMute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  }

  el.btnMute.addEventListener('click', () => {
    if (!Audio) return;
    Audio.setMuted(!Audio.isMuted());
    syncMuteBtn();
  });

  if (el.btnClaimOffline) {
    el.btnClaimOffline.addEventListener('click', () => {
      el.welcomeModal.classList.add('hidden');
      if (Audio) Audio.playUpgrade();
    });
  }

  // PWA Install & Offline Readiness
  let deferredPrompt = null;
  const standaloneMq = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
  const fullscreenMq = window.matchMedia ? window.matchMedia('(display-mode: fullscreen)') : null;

  function isAppStandalone() {
    return (
      Boolean(standaloneMq && standaloneMq.matches) ||
      Boolean(fullscreenMq && fullscreenMq.matches) ||
      window.navigator.standalone === true
    );
  }

  function isIOSDevice() {
    return /iphone|ipad|ipod/.test(((window.navigator && window.navigator.userAgent) || '').toLowerCase());
  }

  function isAndroidDevice() {
    return /android/.test(((window.navigator && window.navigator.userAgent) || '').toLowerCase());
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
      hasDeferredPrompt: Boolean(deferredPrompt),
      isIOS: isIOSDevice(),
    });
    if (el.btnInstall) {
      el.btnInstall.classList.toggle('hidden', !ui.visible);
      const lbl = el.btnInstall.querySelector('.btn-install-label');
      if (lbl && ui.label) lbl.textContent = ui.label;
    }
  }

  function syncOfflineBanner() {
    if (!el.offlineBanner) return;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    el.offlineBanner.classList.toggle('hidden', !offline);
  }

  if (el.btnInstall) {
    el.btnInstall.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          const choice = await deferredPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') deferredPrompt = null;
        } catch {
          deferredPrompt = null;
        }
        syncPwaUi();
        return;
      }
      el.installModal.classList.remove('hidden');
    });
  }

  if (el.btnCloseInstall) {
    el.btnCloseInstall.addEventListener('click', () => el.installModal.classList.add('hidden'));
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    syncPwaUi();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    el.installModal.classList.add('hidden');
    syncPwaUi();
  });

  window.addEventListener('online', syncOfflineBanner);
  window.addEventListener('offline', syncOfflineBanner);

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
        target.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
          lastFsAttempt = 0;
        });
      } catch {
        lastFsAttempt = 0;
      }
    }
  }

  document.addEventListener('pointerup', tryEnterImmersiveFullscreen, { capture: true, passive: true });
  window.addEventListener('resize', () => scene.resize());

  // Keep renderer/camera aspect in sync with .stage-wrap without unnecessary jitter
  const stageWrapEl = el.canvas ? el.canvas.parentElement : null;
  if (stageWrapEl && typeof ResizeObserver === 'function') {
    let lastStageW = 0;
    let lastStageH = 0;
    const ro = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i += 1) {
        const cr = entries[i].contentRect;
        if (Math.abs(cr.width - lastStageW) > 1 || Math.abs(cr.height - lastStageH) > 1) {
          lastStageW = cr.width;
          lastStageH = cr.height;
          scene.resize();
        }
      }
    });
    ro.observe(stageWrapEl);
  }

  // Strictly prevent any pinch-zoom, iOS gesture zoom, double-tap zoom, or Ctrl+wheel zoom anywhere
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
  });
  document.addEventListener('touchstart', (e) => {
    noteUserInteraction();
    if (el.canvas && e.target === el.canvas && e.cancelable) {
      e.preventDefault();
      return;
    }
    if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (el.canvas && e.target === el.canvas && e.cancelable) {
      e.preventDefault();
      return;
    }
    if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('contextmenu', (e) => {
    if (el.canvas && e.target === el.canvas && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', (e) => {
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  window.addEventListener('wheel', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.cancelable) e.preventDefault();
  }, { passive: false });

  function registerOfflineServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }

  if (document.readyState === 'complete') {
    registerOfflineServiceWorker();
  } else {
    window.addEventListener('load', registerOfflineServiceWorker, { once: true });
  }

  // Main Simulation Tick Loop + Periodic Save
  let lastSimMs = performance.now();
  let uiRefreshTimer = 0;
  let saveTimer = 0;

  function formatChompLabel(gained, specialKind) {
    const emoji =
      specialKind === 'rainbow' ? '🌈' : specialKind === 'gold' ? '✨' : specialKind === 'red' ? '🍓' : '🦴';
    return gained > 0 ? `+${Rules.formatTreatCountPure(gained)} ${emoji}` : emoji;
  }

  function simLoop(now) {
    const rawDt = Math.max(0, (now - lastSimMs) / 1000);
    lastSimMs = now;

    if (rawDt > 1.0) {
      // Throttled tab/window catch-up uses exact 1:1 idle progression so zero time is lost
      const catchup = Rules.computeOfflineEarningsPure(state, rawDt);
      if (catchup.earned > 0) {
        state.treats += catchup.earned;
        state.lifetimeTreats += catchup.earned;
      }
      state.treatFraction = catchup.nextTreatFraction;
      state.partyTimerSec = catchup.nextPartyTimerSec;
      state.lastSavedAt = Date.now();
      Rules.stepFactorySimulationPure(state, 0.1);
      renderHudAndCards();
    } else {
      let rem = rawDt;
      while (rem > 1e-6) {
        const chunk = Math.min(0.1, rem);
        rem -= chunk;
        const stepRes = Rules.stepFactorySimulationPure(state, chunk);
        if (stepRes.events.length > 0) {
          stepRes.events.forEach((ev) => {
            const lbl = formatChompLabel(ev.gained, ev.specialKind);
            if (ev.type === 'helper-chomp') {
              scene.triggerHelperChompEffect(ev.helperId, lbl, ev.specialKind);
            } else {
              scene.triggerPupChompEffect(ev.pupId, lbl, ev.specialKind);
            }
          });
          renderHudAndCards();
        }
      }
    }

    const actionDt = Math.min(0.25, rawDt);
    const holdStep = Rules.stepHoldFeedPure(holdState, actionDt);
    if (holdStep.triggers > 0 && holdStep.activePupId) {
      for (let i = 0; i < holdStep.triggers; i += 1) {
        handleTapPup(holdStep.activePupId, { isHoldRepeat: true });
      }
    }

    const hasModalOpen =
      (el.welcomeModal && !el.welcomeModal.classList.contains('hidden')) ||
      (el.installModal && !el.installModal.classList.contains('hidden'));
    const isIdleBlocked =
      hasModalOpen ||
      document.visibilityState === 'hidden' ||
      Boolean(holdState.activePupId);
    const idleSinceLastTapSec = Math.max(0, (now - lastManualInteractionMs) * 0.001);
    const idleEv = Rules.stepIdleReactionSchedulerPure(
      idleReactionState,
      actionDt,
      idleSinceLastTapSec,
      isIdleBlocked
    );
    if (idleEv) {
      scene.triggerPupIdleReaction(idleEv.pupId, idleEv.kind, idleEv.emoji);
      if (Audio && typeof Audio.playPupIdleReaction === 'function') {
        Audio.playPupIdleReaction(idleEv.pupId, idleEv.kind);
      }
    }

    const stepUiDt = Math.min(0.5, rawDt);
    uiRefreshTimer += stepUiDt;
    if (uiRefreshTimer >= 0.35) {
      uiRefreshTimer = 0;
      renderHudAndCards();
    }

    saveTimer += stepUiDt;
    if (saveTimer >= 2.0) {
      saveTimer = 0;
      saveState();
    }

    requestAnimationFrame(simLoop);
  }

  window.addEventListener('pagehide', () => {
    Rules.stopHoldFeedPure(holdState, null);
    scene.setHeldPup(null);
    saveState();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      Rules.stopHoldFeedPure(holdState, null);
      scene.setHeldPup(null);
      saveState();
    } else if (document.visibilityState === 'visible') {
      lastSimMs = performance.now();
      const offline = Rules.applyOfflineEarningsPure(state, Date.now());
      if (offline.earned > 0) {
        saveState();
        renderHudAndCards();
        if (offline.elapsedSec >= 3 && el.welcomeModal) {
          el.welcomeAmount.textContent = `+${Rules.formatTreatCountPure(offline.earned)} 🦴`;
          el.welcomeModal.classList.remove('hidden');
          if (Audio) Audio.playWelcomeBack();
        }
      }
    }
  });

  root.PupFactoryApp = {
    getSceneClickTargets: () => scene.getScreenPoints(),
    triggerTestIdleReaction: (pupId = 'chase', kind = 'yawn') => {
      const emoji = (Rules.IDLE_REACTION_EMOJIS && Rules.IDLE_REACTION_EMOJIS[kind]) || '🥱';
      scene.triggerPupIdleReaction(pupId, kind, emoji);
      if (Audio && typeof Audio.playPupIdleReaction === 'function') {
        Audio.playPupIdleReaction(pupId, kind);
      }
      return { pupId, kind, emoji, treats: state.treats };
    },
  };

  renderAll();
  syncMuteBtn();
  syncPwaUi();
  syncOfflineBanner();

  for (let i = 0; i < 6; i += 1) {
    Rules.stepFactorySimulationPure(state, 0.35);
  }

  if (offlineCalc && offlineCalc.earned > 0) {
    saveState();
    renderHudAndCards();
    if (el.welcomeModal) {
      el.welcomeAmount.textContent = `+${Rules.formatTreatCountPure(offlineCalc.earned)} 🦴`;
      el.welcomeModal.classList.remove('hidden');
      if (Audio) Audio.playWelcomeBack();
    }
  }

  if (PupModels) {
    const hiredIds = Object.keys(state.helpersUnlocked || {}).filter((id) => state.helpersUnlocked[id]);
    hiredIds.forEach((helperId) => {
      if (typeof PupModels.ensureSingleHelperLoaded === 'function') {
        PupModels.ensureSingleHelperLoaded(helperId, (loadedHelperId) => {
          scene.refreshHelperModel(loadedHelperId);
        });
      }
    });
    PupModels.ensurePupModelsLoaded((loadedPupId) => {
      scene.refreshPupModel(loadedPupId);
    }).then(() => {
      if (typeof PupModels.ensureHelperModelsLoaded === 'function') {
        PupModels.ensureHelperModelsLoaded((loadedHelperId) => {
          scene.refreshHelperModel(loadedHelperId);
        });
      }
    });
  }

  requestAnimationFrame(simLoop);
})(typeof globalThis !== 'undefined' ? globalThis : window);

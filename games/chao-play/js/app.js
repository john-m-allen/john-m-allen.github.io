/* Chao Play — Main App Controller (Sound On/Off, Storage Bin Delivery, Direct Egg Hatch, 4x8 Cups, Doctor Clinic, Zero Settings/Voice Chrome) */
(function () {
  'use strict';

  var Catalog = window.ChaoPlayCatalog;
  var Storage = window.ChaoPlayStorage;
  var Economy = window.ChaoPlayEconomy;
  var HelpWanted = window.ChaoPlayHelpWanted;
  var Garden = window.ChaoPlayGarden;
  var ModelLoader = window.ChaoPlayModelLoader;
  var Icons = window.ChaoPlayIcons;
  var Audio = window.ChaoPlayAudio;
  var Overlays = window.ChaoPlayOverlays;
  var Shop = window.ChaoPlayShop;

  var errorBox = document.getElementById('cp-error-overlay');
  var errorMsg = document.getElementById('cp-error-msg');
  function showStartupError(err) {
    if (!errorBox) return;
    errorBox.classList.remove('hidden');
    if (errorMsg) errorMsg.textContent = String((err && err.message) || err || 'Unknown error');
  }
  window.addEventListener('error', function (e) {
    if (e && e.message && !/Script error/i.test(e.message)) {
      console.error('Chao Play runtime error:', e.message);
    }
  });

  var save = Storage.loadSave();
  Audio.setMuted(Boolean(save.settings && save.settings.soundMuted));

  var modalCleanup = null;
  var wakeLockSentinel = null;
  var gardenScene = null;
  var toastTimer = 0;

  var el = {
    canvasMount: document.getElementById('cp-canvas-mount'),
    statSidebar: document.getElementById('cp-stat-sidebar'),
    shopPanel: document.getElementById('cp-shop-panel'),
    toast: document.getElementById('cp-toast'),
    quickFeedChip: document.getElementById('cp-quick-feed-chip'),
    hudJobPill: document.getElementById('cp-hud-job-pill'),
    hudHelperPill: document.getElementById('cp-hud-helper-pill'),
    btnSound: document.getElementById('cp-btn-sound'),
    btnZoomIn: document.getElementById('cp-zoom-in'),
    btnZoomOut: document.getElementById('cp-zoom-out'),
    btnJobs: document.getElementById('cp-dock-jobs'),
    btnCups: document.getElementById('cp-dock-cups'),
    btnClassroom: document.getElementById('cp-dock-classroom'),
    btnShop: document.getElementById('cp-dock-shop'),
    btnDaycare: document.getElementById('cp-dock-daycare'),
    btnDoctor: document.getElementById('cp-dock-doctor'),
    btnCare: document.getElementById('cp-dock-care'),
    modal: document.getElementById('cp-modal'),
    modalCard: document.getElementById('cp-modal-card'),
    modalTitle: document.getElementById('cp-modal-title'),
    modalBody: document.getElementById('cp-modal-body'),
    modalClose: document.getElementById('cp-modal-close'),
    offlineBanner: document.getElementById('cp-offline-banner'),
    loadingOverlay: document.getElementById('cp-loading'),
  };

  function renderSoundButton() {
    if (!el.btnSound) return;
    var muted = Boolean(save.settings && save.settings.soundMuted);
    el.btnSound.classList.toggle('is-muted', muted);
    el.btnSound.setAttribute('aria-label', muted ? 'Sound Off' : 'Sound On');
    el.btnSound.innerHTML = Icons.ui(muted ? 'sound_off' : 'sound_on', 22) +
      '<span>' + (muted ? 'Sound Off' : 'Sound On') + '</span>';
  }

  function renderClassroomButton() {
    if (!el.btnClassroom) return;
    var unseenCount = Economy.getTotalUnseenClasses ? Economy.getTotalUnseenClasses(save) : 0;
    el.btnClassroom.innerHTML = Icons.ui('classroom', 24) + '<span>Class</span>' +
      (unseenCount > 0 ? '<em class="cp-dock-new-badge" aria-label="New Class"></em>' : '');
  }

  // Inject crisp inline SVG icons + clear short labels (ZERO emojis!)
  renderSoundButton();
  renderClassroomButton();
  if (el.btnZoomIn) el.btnZoomIn.innerHTML = Icons.ui('zoom_in', 34);
  if (el.btnZoomOut) el.btnZoomOut.innerHTML = Icons.ui('zoom_out', 34);
  el.modalClose.innerHTML = Icons.ui('close', 24);
  el.btnJobs.innerHTML = Icons.ui('board', 24) + '<span>Jobs</span>';
  el.btnCups.innerHTML = Icons.ui('trophy', 24) + '<span>Cups</span>';
  el.btnShop.innerHTML = Icons.ui('shop', 24) + '<span>Shop</span>';
  el.btnDaycare.innerHTML = Icons.ui('daycare', 24) + '<span>Daycare</span>';
  el.btnDoctor.innerHTML = Icons.ui('doctor', 24) + '<span>Doctor</span>';
  el.btnCare.innerHTML = Icons.ui('heart', 24) + '<span>Chao</span>';

  function syncZoomButtons(z) {
    if (!z) return;
    if (el.btnZoomIn) {
      el.btnZoomIn.disabled = Boolean(z.atMin);
      el.btnZoomIn.classList.toggle('is-disabled', Boolean(z.atMin));
    }
    if (el.btnZoomOut) {
      el.btnZoomOut.disabled = Boolean(z.atMax);
      el.btnZoomOut.classList.toggle('is-disabled', Boolean(z.atMax));
    }
  }

  function showToast(text, colorHex) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.style.borderColor = colorHex || '#ffd54f';
    el.toast.classList.remove('hidden');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.toast.classList.add('hidden');
    }, 2800);
  }

  function renderBeads(filledCount, colorHex) {
    var filled = Math.max(0, Math.min(10, Math.round(filledCount)));
    var html = '<div class="cp-bead-row">';
    for (var i = 0; i < 10; i++) {
      html += '<span class="cp-bead ' + (i < filled ? 'is-on' : '') + '"' + (i < filled && colorHex ? ' style="background:' + colorHex + '"' : '') + '></span>';
    }
    return html + '</div>';
  }

  var quickFeedTimer = 0;

  function getAvailableFruitCount(itemId) {
    if (!itemId) return 0;
    var owned = (save.inventory && save.inventory.fruits && save.inventory.fruits[itemId]) || 0;
    var inFlight = inFlightFruitCounts[itemId] || 0;
    return Math.max(0, owned - inFlight);
  }

  function pickQuickFeedFruitId() {
    var order = ['berry', 'garden_fruit', 'star_fruit', 'peach'];
    for (var i = 0; i < order.length; i++) {
      if (getAvailableFruitCount(order[i]) > 0) return order[i];
    }
    var fruits = (save.inventory && save.inventory.fruits) || {};
    var keys = Object.keys(fruits);
    for (var j = 0; j < keys.length; j++) {
      var k = keys[j];
      if (k === 'heart_fruit') continue;
      if (Catalog.FRUITS && Catalog.FRUITS[k] && Catalog.FRUITS[k].isSpecial) continue;
      if (getAvailableFruitCount(k) > 0) return k;
    }
    return null;
  }

  function hideQuickFeedChip() {
    if (quickFeedTimer) {
      window.clearTimeout(quickFeedTimer);
      quickFeedTimer = 0;
    }
    if (el.quickFeedChip) el.quickFeedChip.classList.add('hidden');
  }

  function showQuickFeedChip(chaoId, itemId) {
    if (!el.quickFeedChip) return;
    var remaining = getAvailableFruitCount(itemId);
    if (remaining <= 0) {
      hideQuickFeedChip();
      return;
    }
    var fDef = (Catalog.FRUITS && Catalog.FRUITS[itemId]) || { name: 'Fruit' };
    var iconHtml = (Icons && Icons.fruit) ? Icons.fruit(itemId, 28) : '';
    el.quickFeedChip.innerHTML =
      '<button type="button" class="cp-quick-feed-btn" data-testid="quick-feed-chip-btn">' +
      iconHtml +
      '<span class="cp-quick-feed-label">Feed 1 More</span>' +
      '<strong class="cp-quick-feed-count tabular-nums">x' + remaining + '</strong>' +
      '</button>';
    el.quickFeedChip.classList.remove('hidden');
    var btn = el.quickFeedChip.querySelector('button');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        Audio.unlock();
        hideQuickFeedChip();
        deliverItemLive(chaoId, 'fruit', itemId);
      });
    }
    if (quickFeedTimer) window.clearTimeout(quickFeedTimer);
    quickFeedTimer = window.setTimeout(hideQuickFeedChip, 7000);
  }

  function renderStatSidebar() {
    if (!el.statSidebar) return;
    var active = save.chao.find(function (c) { return c.id === save.selectedChaoId; }) || save.chao[0];
    if (!active) return;

    var moodBeads = Math.round(((active.mood || 85) / 100) * 10);
    var bellyBeads = Math.round(((active.belly || 85) / 100) * 10);

    var statRows = Catalog.STATS.map(function (k) {
      var st = active.stats[k] || { level: 1, xp: 0 };
      var meta = Catalog.STAT_META[k];
      var xpNeed = (Economy.getXpForLevel && Economy.getXpForLevel(st.level)) || Catalog.XP_PER_LEVEL || 40;
      var beads = st.level >= Catalog.MAX_LEVEL ? 10 : Math.round((st.xp / Math.max(1, xpNeed)) * 10);
      return '<div class="cp-sb-row">' +
        '<div class="cp-sb-label"><span>' + meta.label + '</span><strong class="cp-sb-lv tabular-nums">LV ' + st.level + '</strong></div>' +
        renderBeads(beads, meta.color) +
        '</div>';
    }).join('');

    var chaoPhotoUrl = (ModelLoader && ModelLoader.renderChaoSnapshotDataUrl)
      ? ModelLoader.renderChaoSnapshotDataUrl(active)
      : '';
    var cd = Catalog.resolveColorData ? Catalog.resolveColorData(active) : (Catalog.CHAO_COLORS[active.colorId] || Catalog.CHAO_COLORS.classic);
    var photoHtml = chaoPhotoUrl
      ? '<img class="cp-sb-photo" src="' + chaoPhotoUrl + '" alt="' + active.name + '" draggable="false" />'
      : Icons.egg(cd.isRainbow ? 'rainbow' : cd.primary, cd.eggSpot, 48, cd.tieDyePattern);

    var qfFruitId = pickQuickFeedFruitId();
    var qfCount = qfFruitId ? getAvailableFruitCount(qfFruitId) : 0;
    var qfBtnHtml = qfFruitId
      ? '<button type="button" class="cp-quick-feed-sidebar-btn" id="cp-quick-feed-sidebar-btn" data-testid="quick-feed-sidebar-btn" aria-label="Quick Feed">' +
        ((Icons && Icons.fruit) ? Icons.fruit(qfFruitId, 22) : '') +
        '<span>Feed</span><strong class="tabular-nums">x' + qfCount + '</strong>' +
        '</button>'
      : '';

    el.statSidebar.innerHTML =
      '<div class="cp-sb-left">' +
      '<div class="cp-sb-name-wrap">' +
      '<button type="button" class="cp-sb-name" id="cp-sb-switch" data-testid="hud-chao-name">' + active.name + '</button>' +
      '</div>' +
      '<div class="cp-sb-photo-wrap" data-testid="hud-chao-photo">' + photoHtml + '</div>' +
      '<div class="cp-sb-gold" data-testid="hud-gold">' + Icons.coin(22) + '<strong class="tabular-nums">x ' + Math.round(save.gold || 0) + '</strong></div>' +
      qfBtnHtml +
      '</div>' +
      '<div class="cp-sb-row cp-sb-vital"><div class="cp-sb-label"><span>Mood</span></div>' + renderBeads(moodBeads, '#f06292') + '</div>' +
      '<div class="cp-sb-row cp-sb-vital"><div class="cp-sb-label"><span>Belly</span></div>' + renderBeads(bellyBeads, '#ffa726') + '</div>' +
      '<div class="cp-sb-stats">' + statRows + '</div>';

    var qfBtn = el.statSidebar.querySelector('#cp-quick-feed-sidebar-btn');
    if (qfBtn && qfFruitId) {
      qfBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        Audio.unlock();
        deliverItemLive(active.id, 'fruit', qfFruitId);
      });
    }

    var swBtn = el.statSidebar.querySelector('#cp-sb-switch');
    if (swBtn) {
      swBtn.addEventListener('click', function () {
        if (save.chao.length <= 1) {
          Audio.playTap();
          openCareModal();
          return;
        }
        var idx = save.chao.findIndex(function (c) { return c.id === save.selectedChaoId; });
        var next = save.chao[(idx + 1) % save.chao.length];
        save.selectedChaoId = next.id;
        Audio.playTap();
        persist();
        if (gardenScene) gardenScene.syncChao(save);
      });
    }
  }

  var lastHudSig = '';

  function computeHudSignature() {
    var active = save.chao.find(function (c) { return c.id === save.selectedChaoId; }) || save.chao[0];
    var muted = Boolean(save.settings && save.settings.soundMuted) ? '1' : '0';
    var unseen = Economy.getTotalUnseenClasses ? Economy.getTotalUnseenClasses(save) : 0;
    var helperId = save.activeHelperId || '';
    var fruits = (save.inventory && save.inventory.fruits) ? save.inventory.fruits : {};
    var fruitKeys = Object.keys(fruits).sort();
    var fruitPart = fruitKeys.map(function (k) { return k + ':' + fruits[k]; }).join(',');
    if (!active) {
      return 'none|' + Math.round(save.gold || 0) + '|' + muted + '|' + unseen + '|' + helperId + '|' + fruitPart;
    }
    var statPart = Catalog.STATS.map(function (k) {
      var st = (active.stats && active.stats[k]) || { level: 1, xp: 0 };
      return k + ':' + st.level + '.' + Math.round(st.xp || 0);
    }).join(',');
    var portraitKey = (ModelLoader && ModelLoader.getSnapshotKey)
      ? ModelLoader.getSnapshotKey(active)
      : [
          active.colorId || '',
          active.stage || '',
          active.alignment || 0,
          active.expression || '',
          active.eyeId || '',
          active.mouthId || '',
          active.hatId || '',
          active.helperInfluenceId || '',
          active.wornTrophyIds ? active.wornTrophyIds.join('.') : '',
          active.animalParts ? JSON.stringify(active.animalParts) : '',
          active.tieDyePattern ? JSON.stringify(active.tieDyePattern) : '',
        ].join('~');
    return [
      active.id,
      active.name,
      Math.round(save.gold || 0),
      Math.round(active.mood || 85),
      Math.round(active.belly || 85),
      statPart,
      unseen,
      helperId,
      portraitKey,
      fruitPart,
      muted,
      save.chao.length,
    ].join('|');
  }

  function persist() {
    Storage.persistSave(save);
    updateHud(true);
  }

  function updateHud(force) {
    var sig = computeHudSignature();
    if (!force && sig === lastHudSig) return;
    lastHudSig = sig;
    renderStatSidebar();
    renderSoundButton();
    renderClassroomButton();
    if (el.hudJobPill) el.hudJobPill.classList.add('hidden');
    if (gardenScene) gardenScene.setBoardBeaconReady(false);

    var helperDef = save.activeHelperId
      ? (Catalog.HELPERS || []).find(function (h) { return h.id === save.activeHelperId; })
      : null;
    if (helperDef) {
      el.hudHelperPill.classList.remove('hidden');
      var imgHtml = helperDef.portraitUrl
        ? '<img class="cp-helper-pill-img" src="' + helperDef.portraitUrl + '" alt="' + helperDef.name + '" draggable="false" />'
        : Icons.ui('helper', 20, helperDef.color);
      el.hudHelperPill.innerHTML = imgHtml + '<span>' + helperDef.name + '</span>';
    } else {
      el.hudHelperPill.classList.add('hidden');
    }
  }

  function flushGardenAnimalDeposits() {
    if (gardenScene && gardenScene.flushPendingAnimalDeposits) {
      gardenScene.flushPendingAnimalDeposits();
    }
  }

  function isActiveGardenPlay() {
    if (document.hidden || document.visibilityState !== 'visible') return false;
    if (el.modal && !el.modal.classList.contains('hidden')) return false;
    if (el.shopPanel && !el.shopPanel.classList.contains('hidden')) return false;
    return true;
  }

  var DRIFT_BELLY_SEC = 45;
  var DRIFT_MOOD_SEC = 90;
  var DRIFT_FLOOR = 20;
  var driftBellyAccum = 0;
  var driftMoodAccum = 0;
  var lastDriftTickMs = Date.now();

  function applyPassiveDriftTick(nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var dtSec = Math.max(0, Math.min(5, (now - lastDriftTickMs) / 1000));
    lastDriftTickMs = now;
    if (!isActiveGardenPlay()) return false;
    if (!save.chao || !save.chao.length) return false;
    driftBellyAccum += dtSec;
    driftMoodAccum += dtSec;
    var bellyDrop = 0;
    var moodDrop = 0;
    if (driftBellyAccum >= DRIFT_BELLY_SEC) {
      bellyDrop = Math.floor(driftBellyAccum / DRIFT_BELLY_SEC);
      driftBellyAccum -= bellyDrop * DRIFT_BELLY_SEC;
    }
    if (driftMoodAccum >= DRIFT_MOOD_SEC) {
      moodDrop = Math.floor(driftMoodAccum / DRIFT_MOOD_SEC);
      driftMoodAccum -= moodDrop * DRIFT_MOOD_SEC;
    }
    if (!bellyDrop && !moodDrop) return false;
    var changed = false;
    for (var i = 0; i < save.chao.length; i++) {
      var c = save.chao[i];
      if (!c) continue;
      if (bellyDrop > 0) {
        var curB = typeof c.belly === 'number' ? c.belly : 85;
        var nextB = Math.max(DRIFT_FLOOR, curB - bellyDrop);
        if (nextB !== curB) { c.belly = nextB; changed = true; }
      }
      if (moodDrop > 0) {
        var curM = typeof c.mood === 'number' ? c.mood : 85;
        var nextM = Math.max(DRIFT_FLOOR, curM - moodDrop);
        if (nextM !== curM) { c.mood = nextM; changed = true; }
      }
    }
    if (changed) {
      persist();
      if (gardenScene) gardenScene.syncChao(save);
    }
    return changed;
  }

  function getZoomiesXpMultiplier(chao) {
    return (chao && (typeof chao.belly === 'number' ? chao.belly : 85) >= 80) ? 1.25 : 1.0;
  }

  function checkAndTriggerTummyFull(chao, prevBelly) {
    if (!chao) return false;
    if ((chao.belly || 0) >= 100) {
      chao.raceStaminaShield = true;
      if (prevBelly < 100 && gardenScene && gardenScene.triggerTummyFullVfx) {
        gardenScene.triggerTummyFullVfx(chao.id);
      }
      return true;
    }
    return false;
  }

  function grantSuperstarBonus(chao) {
    if (!chao) return null;
    var m = typeof chao.mood === 'number' ? chao.mood : 85;
    var b = typeof chao.belly === 'number' ? chao.belly : 85;
    if (m < 85 || b < 85) return null;
    if (Math.random() < 0.5) {
      save.gold = (save.gold || 0) + 10;
      return { kind: 'gold', amount: 10, label: 'Superstar Bonus! +10 Gold' };
    }
    var pool = ['berry', 'garden_fruit', 'star_fruit'];
    var fId = pool[Math.floor(Math.random() * pool.length) % pool.length];
    save.inventory = save.inventory || { fruits: {}, animals: {}, drives: {} };
    save.inventory.fruits = save.inventory.fruits || {};
    save.inventory.fruits[fId] = (save.inventory.fruits[fId] || 0) + 1;
    var fName = (Catalog.FRUITS && Catalog.FRUITS[fId] && Catalog.FRUITS[fId].name) || 'Fruit';
    return { kind: 'fruit', fruitId: fId, label: 'Superstar Bonus! +1 ' + fName };
  }

  function ensureGardenHealthy() {
    if (gardenScene && gardenScene.ensureHealthy) {
      gardenScene.ensureHealthy();
    } else if (gardenScene && gardenScene.resize) {
      gardenScene.resize();
    }
    if (gardenScene && gardenScene.checkHeartbeat) {
      gardenScene.checkHeartbeat();
    }
  }

  function closeShopPanel() {
    if (el.shopPanel) el.shopPanel.classList.add('hidden');
    ensureGardenHealthy();
  }

  function renderModalErrorFallback(container, err, onCloseFn) {
    console.error('Chao Play modal render error:', err);
    if (!container) return;
    container.innerHTML =
      '<div class="cp-center-col" style="padding:16px;text-align:center">' +
      '<div class="cp-empty-note" data-testid="modal-error-fallback">Oops! Could not open this menu.</div>' +
      '<div class="cp-action-row" style="margin-top:12px">' +
      '<button type="button" class="cp-btn cp-btn-soft" id="cp-err-fallback-close">Close</button>' +
      '</div></div>';
    var btn = container.querySelector('#cp-err-fallback-close');
    if (btn && typeof onCloseFn === 'function') {
      btn.addEventListener('click', function () {
        Audio.playTap();
        onCloseFn();
      });
    }
  }

  function openShopPanel(tab) {
    flushGardenAnimalDeposits();
    closeModal();
    if (!el.shopPanel) return;
    el.shopPanel.classList.remove('hidden');
    try {
      Overlays.renderShopPanel(el.shopPanel, makeCtx(), tab || 'fruits', null);
    } catch (err) {
      renderModalErrorFallback(el.shopPanel, err, closeShopPanel);
    }
  }

  function closeModal() {
    if (typeof modalCleanup === 'function') {
      modalCleanup();
      modalCleanup = null;
    }
    el.modal.classList.add('hidden');
    el.modalCard.classList.remove('is-wide');
    el.modalBody.classList.remove('is-storage-bin');
    el.modalBody.innerHTML = '';
    ensureGardenHealthy();
  }

  function openModal(title, renderFn, wide) {
    flushGardenAnimalDeposits();
    closeShopPanel();
    closeModal();
    el.modalTitle.textContent = title;
    el.modalCard.classList.toggle('is-wide', Boolean(wide));
    el.modal.classList.remove('hidden');
    try {
      renderFn(el.modalBody);
    } catch (err) {
      renderModalErrorFallback(el.modalBody, err, closeModal);
    }
  }

  function isDeliveryBusy() {
    return Boolean(gardenScene && gardenScene.isDeliveryBusy && gardenScene.isDeliveryBusy());
  }

  // Interactive spoiler-free evolution: ready Chao enter a glowing cocoon until the player taps them.
  function revealPendingEvolution(chaoId) {
    var pending = Array.isArray(save.pendingEvolutionIds) ? save.pendingEvolutionIds : [];
    if (pending.indexOf(chaoId) < 0) return false;
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!chao || chao.evolved) return false;
    save.selectedChaoId = chaoId;
    var res = Economy.evolveChao(save, chaoId);
    if (!res || !res.ok) return false;
    if (Audio.playHatchPop) Audio.playHatchPop();
    else Audio.playLevelUp();
    persist();
    if (gardenScene) {
      gardenScene.syncChao(save);
      gardenScene.celebrateChao(chaoId, '#ffd54f');
    }
    openModal(chao.name + ' Evolved!', function (body) {
      if (Overlays.renderEvolutionRevealModal) {
        Overlays.renderEvolutionRevealModal(body, chao, makeCtx());
      } else {
        Overlays.renderWelcomeHatchedModal(body, chao, null, makeCtx());
      }
    });
    return true;
  }

  function checkAutoEvolution() {
    var newly = Economy.queueReadyEvolutions(save);
    if (newly.length > 0) {
      persist();
      if (gardenScene) gardenScene.syncChao(save);
    }
  }

  // Live animated helper delivery FROM Storage Bin TO Chao (single-delivery lock!)
  var inFlightFruitCounts = Object.create(null);
  var activeFruitReservations = [];
  var RESERVATION_TTL_MS = 12000;

  function releaseFruitReservation(itemId) {
    if (!itemId) return;
    if ((inFlightFruitCounts[itemId] || 0) > 1) {
      inFlightFruitCounts[itemId] -= 1;
    } else {
      delete inFlightFruitCounts[itemId];
    }
  }

  function abortReservationsForChao(chaoId) {
    if (!chaoId) return;
    if (gardenScene && gardenScene.abortPendingDeliveryForChao) {
      gardenScene.abortPendingDeliveryForChao(chaoId);
    }
    var copy = activeFruitReservations.slice();
    for (var i = 0; i < copy.length; i++) {
      if (copy[i].chaoId === chaoId) {
        copy[i].release();
      }
    }
  }

  function sweepMissingChaoReservations() {
    if (!activeFruitReservations.length) return;
    var present = Object.create(null);
    for (var i = 0; i < save.chao.length; i++) present[save.chao[i].id] = true;
    var copy = activeFruitReservations.slice();
    for (var j = 0; j < copy.length; j++) {
      if (!present[copy[j].chaoId]) {
        abortReservationsForChao(copy[j].chaoId);
      }
    }
  }

  function deliverItemLive(chaoId, kind, itemId) {
    if (isDeliveryBusy()) {
      showToast('Helper is busy right now!', '#ffb74d');
      Audio.playGentleTry();
      return;
    }
    var chao = save.chao.find(function (c) { return c.id === chaoId; }) || save.chao[0];
    if (!chao) return;
    if (Array.isArray(save.pendingEvolutionIds) && save.pendingEvolutionIds.indexOf(chao.id) >= 0) {
      showToast('Tap the glowing cocoon first!', '#80deea');
      Audio.playGentleTry();
      return;
    }

    // Route Heart Fruit strictly through Economy.applyHeartFruit -> heart-flower ring + partner picker!
    if (kind === 'fruit' && itemId === 'heart_fruit') {
      var hr = Economy.applyHeartFruit ? Economy.applyHeartFruit(save, chao.id) : { ok: false };
      if (hr && hr.ok) {
        save.selectedChaoId = chao.id;
        Audio.playLevelUp();
        persist();
        if (gardenScene) gardenScene.syncChao(save);
        showToast('Heart ready! Choose a partner.', '#ec407a');
        openDoctorModal();
      } else {
        Audio.playGentleTry();
        var msg = hr && hr.reason === 'not_evolved'
          ? (chao.name + ' is not grown up yet!')
          : hr && hr.reason === 'nest_full'
            ? 'Egg nest is full (6/6).'
            : hr && hr.reason === 'no_partner'
              ? 'Need another grown-up Chao!'
              : 'Need a Heart Fruit first!';
        showToast(msg, '#ffb74d');
      }
      return;
    }

    var reservedFruit = false;
    var reservationReleased = false;
    var reservationTimer = 0;
    var reservationEntry = null;
    if (kind === 'fruit') {
      var owned = (save.inventory && save.inventory.fruits && save.inventory.fruits[itemId]) || 0;
      var inFlight = inFlightFruitCounts[itemId] || 0;
      if (owned - inFlight <= 0) {
        showToast('No more left!', '#ffb74d');
        Audio.playGentleTry();
        return;
      }
      inFlightFruitCounts[itemId] = inFlight + 1;
      reservedFruit = true;
    }

    var releaseReservationOnce = function () {
      if (reservationTimer) {
        window.clearTimeout(reservationTimer);
        reservationTimer = 0;
      }
      if (reservationEntry) {
        var rIdx = activeFruitReservations.indexOf(reservationEntry);
        if (rIdx >= 0) activeFruitReservations.splice(rIdx, 1);
        reservationEntry = null;
      }
      if (!reservedFruit || reservationReleased) return;
      reservationReleased = true;
      reservedFruit = false;
      releaseFruitReservation(itemId);
    };

    if (reservedFruit) {
      reservationEntry = { chaoId: chao.id, itemId: itemId, release: releaseReservationOnce };
      activeFruitReservations.push(reservationEntry);
      reservationTimer = window.setTimeout(releaseReservationOnce, RESERVATION_TTL_MS);
    }

    var helperDef = (Catalog.HELPERS || []).find(function (h) { return h.id === save.activeHelperId; }) || { name: 'Helper', color: '#ffd54f' };
    var itemLabel = kind === 'fruit'
      ? ((Catalog.FRUITS[itemId] && Catalog.FRUITS[itemId].name) || 'snack')
      : kind === 'animal'
        ? ((Catalog.ANIMALS[itemId] && Catalog.ANIMALS[itemId].name) || 'pet')
        : kind === 'drive'
          ? ((Catalog.STAT_META[itemId] && Catalog.STAT_META[itemId].label + ' Drive') || 'drive')
          : ((Catalog.HATS[itemId] && Catalog.HATS[itemId].name) || 'hat');

    var hasActiveHelper = Boolean(save.activeHelperId);
    var sourceMeta = { source: hasActiveHelper ? 'helper' : 'player', helperId: hasActiveHelper ? save.activeHelperId : null };
    showToast(hasActiveHelper ? (helperDef.name + ' is fetching ' + itemLabel + '!') : (chao.name + ' is eating ' + itemLabel + '!'), helperDef.color);

    var consumedOnce = false;
    var applyDeliveredItem = function (finalSourceMeta) {
      if (consumedOnce || reservationReleased) return;
      consumedOnce = true;
      releaseReservationOnce();
      var target = save.chao.find(function (c) { return c.id === chao.id; });
      if (!target) return;
      var unlockedClassMsg = false;
      if (kind === 'fruit') {
        var preBelly = typeof target.belly === 'number' ? target.belly : 85;
        var fr = Economy.applyFruitToChao(save, chao.id, itemId, finalSourceMeta || sourceMeta);
        if (fr && fr.ok) {
          // Zoomies (belly >= 80): 1.25x XP multiplier on helper-delivered fruits
          if ((finalSourceMeta || sourceMeta || {}).source === 'helper' && preBelly >= 80 && fr.fruit && fr.fruit.staminaXp > 0) {
            var zBonus = Math.max(1, Math.round(fr.fruit.staminaXp * 0.25));
            var zRes = Economy.addStatXp(target, 'stamina', zBonus);
            if (zRes.levelsGained > 0) fr.levelUp = true;
            if (zRes.newlyUnlockedClasses && zRes.newlyUnlockedClasses.length) {
              fr.newlyUnlockedClasses = (fr.newlyUnlockedClasses || []).concat(zRes.newlyUnlockedClasses);
            }
          }
          checkAndTriggerTummyFull(target, preBelly);
          if (fr.levelUp) Audio.playLevelUp();
          else Audio.playChime();
          unlockedClassMsg = Boolean(fr.newlyUnlockedClasses && fr.newlyUnlockedClasses.length);
          showToast(unlockedClassMsg ? 'New Class!' : (target.name + ' ate ' + itemLabel + '!'), unlockedClassMsg ? '#5c6bc0' : '#66bb6a');
          if (getAvailableFruitCount(itemId) > 0) {
            showQuickFeedChip(target.id, itemId);
          } else {
            hideQuickFeedChip();
          }
        }
      } else if (kind === 'animal') {
        var ar = Economy.applyAnimalToChao(save, chao.id, itemId);
        if (ar && ar.ok) {
          if (ar.levelUps > 0) Audio.playLevelUp();
          else Audio.playChime();
          unlockedClassMsg = Boolean(ar.newlyUnlockedClasses && ar.newlyUnlockedClasses.length);
          var slotMsg = ar.changedSlot ? (' (' + ar.changedSlot + ' changed!)') : '';
          showToast(unlockedClassMsg ? 'New Class!' : (target.name + ' met ' + itemLabel + '!' + slotMsg), unlockedClassMsg ? '#5c6bc0' : '#66bb6a');
        }
      } else if (kind === 'drive') {
        var dr = Economy.applyDriveToChao(save, chao.id, itemId);
        if (dr && dr.ok) {
          if (dr.levelUp) Audio.playLevelUp();
          else Audio.playChime();
          unlockedClassMsg = Boolean(dr.newlyUnlockedClasses && dr.newlyUnlockedClasses.length);
          showToast(unlockedClassMsg ? 'New Class!' : (target.name + ' powered up!'), unlockedClassMsg ? '#5c6bc0' : '#4fc3f7');
        }
      } else if (kind === 'hat') {
        if (target.hatId !== itemId) {
          Shop.toggleEquipHat(save, chao.id, itemId);
        }
        Audio.playChime();
        showToast(target.name + ' wore ' + itemLabel + '!', '#ffd54f');
      }
      persist();
      var usingHandoff = Boolean(gardenScene && gardenScene.queueHelperDelivery);
      if (gardenScene) {
        gardenScene.syncChao(save);
        if (!usingHandoff) {
          gardenScene.celebrateChao(chao.id, '#ffd54f');
        }
      }
      checkAutoEvolution();
    };

    var handleAbort = function () {
      releaseReservationOnce();
    };

    if (gardenScene && gardenScene.queueHelperDelivery) {
      var accepted = gardenScene.queueHelperDelivery(chao.id, kind, itemId, applyDeliveredItem, sourceMeta, handleAbort);
      if (!accepted) {
        releaseReservationOnce();
        showToast('Helper is busy right now!', '#ffb74d');
      }
    } else {
      applyDeliveredItem(sourceMeta);
    }
  }

  function makeCtx() {
    return {
      save: save,
      onPersist: persist,
      onToast: showToast,
      isDeliveryBusy: isDeliveryBusy,
      onAbortChaoDelivery: abortReservationsForChao,
      onSyncGarden: function () {
        sweepMissingChaoReservations();
        if (gardenScene) gardenScene.syncChao(save);
      },
      onCelebrate: function (id, col) { if (gardenScene) gardenScene.celebrateChao(id, col); },
      onHop: function (id, col) { if (gardenScene) gardenScene.hopChao(id, col); },
      onBonk: function (id) { if (gardenScene) gardenScene.bonkChao(id); },
      onDeliverItem: deliverItemLive,
      onClose: closeModal,
      onCloseShopPanel: closeShopPanel,
      onTriggerEvolution: revealPendingEvolution,
      setCleanup: function (fn) { modalCleanup = fn; },
      onOpenLearn: function (jobId) { openLearnModal(jobId); },
      onStartJobGame: function (jobId) { openLearnModal(jobId); },
      onOpenCare: function () { openCareModal(); },
      onOpenShop: function () { openShopPanel('fruits'); },
      onOpenStorage: function () { openStorageModal(); },
      onOpenCups: function () { openCupsModal(); },
      onOpenClassroom: function () { openClassroomModal(); },
      onOpenDoctor: function () { openDoctorModal(); },
      onFlushPendingAnimals: flushGardenAnimalDeposits,
      onEggLaid: function (x, z) {
        if (gardenScene && gardenScene.triggerEggLaidVfx) {
          gardenScene.triggerEggLaidVfx(x, z);
        }
      },
      onClassComplete: function (chaoId) {
        var ch = save.chao.find(function (c) { return c.id === chaoId; });
        if (!ch) return null;
        var mult = getZoomiesXpMultiplier(ch);
        var baseXp = 8;
        var statId = Economy.getLowestStat ? Economy.getLowestStat(ch) : 'stamina';
        Economy.addStatXp(ch, statId, Math.round(baseXp * mult));
        var bonus = grantSuperstarBonus(ch);
        if (bonus) showToast(bonus.label, '#ffd54f');
        return bonus;
      },
      onRaceComplete: function (chaoId) {
        var ch = save.chao.find(function (c) { return c.id === chaoId; });
        if (!ch) return null;
        var bonus = grantSuperstarBonus(ch);
        if (bonus) showToast(bonus.label, '#ffd54f');
        return bonus;
      },
      onExerciseComplete: function (_mode, jobId) {
        var active = save.chao.find(function (c) { return c.id === save.selectedChaoId; }) || save.chao[0];
        var beforeClasses = (active && Array.isArray(active.unlockedClasses)) ? active.unlockedClasses.length : 0;
        var jobReward = null;
        if (jobId && active) {
          jobReward = HelpWanted.completeJobWithExercise(save, jobId, active.id);
          if (jobReward && jobReward.ok) {
            Audio.playCoin();
          }
        } else if (save.activeJob) {
          jobReward = HelpWanted.completeJobWithExercise(save);
        }
        var superstarBonus = active ? grantSuperstarBonus(active) : null;
        var afterClasses = (active && Array.isArray(active.unlockedClasses)) ? active.unlockedClasses.length : 0;
        save.learning.exercisesCompleted = (save.learning.exercisesCompleted || 0) + 1;
        var earnedJobId = jobId || (jobReward && jobReward.job && jobReward.job.id) || null;
        var earnedGold = (jobReward && jobReward.ok) ? jobReward.goldEarned : 0;
        var capsule = Economy.rollPrizeCapsule(active, undefined, earnedJobId, earnedGold);
        persist();
        if (gardenScene) {
          gardenScene.syncChao(save);
          if (active && jobReward && jobReward.ok) gardenScene.celebrateChao(active.id, '#ffd54f');
        }
        if (superstarBonus) {
          showToast(superstarBonus.label, '#ffd54f');
        } else if (afterClasses > beforeClasses) {
          showToast('New Class!', '#5c6bc0');
        }
        openModal('Treasure Chest!', function (body) {
          var capCtx = makeCtx();
          capCtx.jobReward = jobReward;
          capCtx.superstarBonus = superstarBonus;
          Overlays.renderCapsuleModal(body, capsule, capCtx);
        });
      },
    };
  }

  function pickRandomLearnMode() {
    var modes = ['addition', 'trace', 'puzzle'];
    return modes[Math.floor(Math.random() * modes.length) % modes.length];
  }

  function openLearnModal(jobId) {
    var mode = pickRandomLearnMode();
    var title = 'Play & Earn';
    if (jobId) {
      var job = Catalog.JOBS.find(function (j) { return j.id === jobId; });
      if (job) title = job.name;
    }
    openModal(title, function (body) {
      Overlays.renderLearningModal(body, mode, makeCtx(), jobId || null);
    });
  }

  function openJobsModal() {
    openModal('Help Wanted', function (body) {
      Overlays.renderHelpWantedModal(body, makeCtx());
    });
  }

  function openCupsModal() {
    openModal('Chao Cups', function (body) {
      Overlays.renderCompetitionsModal(body, makeCtx(), null, { step: 'chao', chaoId: save.selectedChaoId });
    }, true);
  }

  function openClassroomModal() {
    openModal('Classroom', function (body) {
      Overlays.renderClassroomModal(body, makeCtx(), save.selectedChaoId, null);
    }, true);
  }

  function openStorageModal() {
    openModal('Storage Bin', function (body) {
      Overlays.renderStorageModal(body, makeCtx(), 'all');
    });
  }

  function openDoctorModal() {
    openModal('Doctor Clinic', function (body) {
      Overlays.renderDoctorModal(body, makeCtx());
    });
  }

  function openCareModal() {
    openModal('My Chao', function (body) {
      Overlays.renderCareModal(body, makeCtx());
    });
  }

  function openDaycareModal() {
    openModal('Chao Daycare', function (body) {
      Overlays.renderDaycareModal(body, makeCtx());
    });
  }

  function openWelcomeHatchedModal(chao, sentToDaycare) {
    openModal('New Chao!', function (body) {
      Overlays.renderWelcomeHatchedModal(body, chao, sentToDaycare, makeCtx());
    });
  }

  // Direct Egg Tap: >=60s hatches immediately to Welcome 3D view (Daycare picker only if 5 Chao already!)
  function handleDirectEggTap(eggId) {
    if (!save.eggs || save.eggs.length === 0) {
      showToast('Nest is empty! Buy an egg in Shop.', '#4dd0e1');
      return;
    }
    var egg = (eggId && save.eggs.find(function (e) { return e.id === eggId; })) || save.eggs[0];
    if (!egg) return;
    var now = Date.now();
    if (Economy.isEggReadyToHatch && !Economy.isEggReadyToHatch(egg, now)) {
      var secs = Economy.getEggRemainingSec ? Economy.getEggRemainingSec(egg, now) : 60;
      Audio.playGentleTry();
      showToast('Warming up! ' + secs + 's left', '#ffb74d');
      return;
    }
    var res = Economy.hatchEgg(save, egg.id);
    if (res.ok) {
      Audio.playHatchPop();
      persist();
      if (gardenScene) {
        gardenScene.syncChao(save);
        gardenScene.celebrateChao(res.chao.id, '#ff80ab');
      }
      openWelcomeHatchedModal(res.chao, null);
    } else if (res.reason === 'daycare_full') {
      Audio.playTap();
      openModal('Daycare Full', function (body) {
        Overlays.renderDaycareChoiceModal(body, egg.id, true, makeCtx());
      });
    } else if (res.reason === 'garden_full') {
      Audio.playTap();
      openModal('Garden Full', function (body) {
        Overlays.renderDaycareChoiceModal(body, egg.id, false, makeCtx());
      });
    }
  }

  function requestWakeLock() {
    if (!navigator.wakeLock || !navigator.wakeLock.request) return;
    navigator.wakeLock.request('screen').then(function (sent) {
      wakeLockSentinel = sent;
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (Audio && Audio.handleVisibilityChange) {
      Audio.handleVisibilityChange(document.hidden);
    }
    if (document.visibilityState === 'visible') {
      requestWakeLock();
      ensureGardenHealthy();
    }
  });
  window.addEventListener('pageshow', function () {
    ensureGardenHealthy();
  });
  if (window.visualViewport && window.visualViewport.addEventListener) {
    window.visualViewport.addEventListener('resize', function () {
      ensureGardenHealthy();
    });
  }

  document.addEventListener('pointerdown', function () {
    Audio.unlock();
    if (Audio && Audio.playOverworldMusic && Audio.getBgmMode && Audio.getBgmMode() === 'overworld') {
      Audio.playOverworldMusic();
    }
    if (!wakeLockSentinel) requestWakeLock();
  }, { once: true });

  el.btnSound.addEventListener('click', function () {
    save.settings = save.settings || {};
    save.settings.soundMuted = !save.settings.soundMuted;
    Audio.setMuted(save.settings.soundMuted);
    if (!save.settings.soundMuted) Audio.playTap();
    persist();
  });
  el.modalClose.addEventListener('click', function () {
    Audio.playTap();
    if (Audio.stopRaceMusic) Audio.stopRaceMusic();
    closeModal();
  });
  el.hudJobPill.addEventListener('click', function () { Audio.playTap(); openJobsModal(); });
  el.hudHelperPill.addEventListener('click', function () { Audio.playTap(); openShopPanel('helpers'); });
  el.btnJobs.addEventListener('click', function () { Audio.playTap(); openJobsModal(); });
  el.btnCups.addEventListener('click', function () { Audio.playTap(); openCupsModal(); });
  if (el.btnClassroom) el.btnClassroom.addEventListener('click', function () { Audio.playTap(); openClassroomModal(); });
  el.btnShop.addEventListener('click', function () {
    Audio.playTap();
    if (el.shopPanel && !el.shopPanel.classList.contains('hidden')) closeShopPanel();
    else openShopPanel('fruits');
  });
  el.btnDaycare.addEventListener('click', function () { Audio.playTap(); openDaycareModal(); });
  el.btnDoctor.addEventListener('click', function () { Audio.playTap(); openDoctorModal(); });
  el.btnCare.addEventListener('click', function () { Audio.playTap(); openCareModal(); });

  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });

  function syncOnline() {
    if (el.offlineBanner) el.offlineBanner.classList.toggle('hidden', navigator.onLine !== false);
  }
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  window.addEventListener('pagehide', function () {
    flushGardenAnimalDeposits();
  });
  window.addEventListener('beforeunload', function () {
    flushGardenAnimalDeposits();
  });

  window.setInterval(function () {
    applyPassiveDriftTick();
    updateHud();
    checkAutoEvolution();
  }, 1500);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }

  function bindZoomButton(btn, fn) {
    if (!btn) return;
    ['pointerdown', 'pointerup', 'touchstart'].forEach(function (evName) {
      btn.addEventListener(evName, function (e) { e.stopPropagation(); }, { passive: false });
    });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      e.preventDefault();
      Audio.unlock();
      if (!gardenScene) return;
      var z = fn();
      if (z) {
        Audio.playTap();
        syncZoomButtons(z);
      }
    });
  }
  bindZoomButton(el.btnZoomIn, function () { return gardenScene.zoomIn ? gardenScene.zoomIn() : null; });
  bindZoomButton(el.btnZoomOut, function () { return gardenScene.zoomOut ? gardenScene.zoomOut() : null; });

  function boot() {
    try {
      gardenScene = Garden.createGardenScene(el.canvasMount, {
        onSplash: function () { Audio.playSplash(); },
        onZoomChange: syncZoomButtons,
        onGetBalloonAnimal: function () {
          var bStats = ['swim', 'fly', 'run', 'power'];
          var bStat = bStats[Math.floor(Math.random() * bStats.length) % bStats.length];
          return (Economy && Economy.pickAnimalByStat)
            ? Economy.pickAnimalByStat(save, bStat)
            : ((Economy && Economy.pickBalloonAnimal) ? Economy.pickBalloonAnimal(save) : 'cheetah');
        },
        onBushShake: function () {
          Audio.playTap();
        },
        onBonusFruitEaten: function (chaoId, fruitId, sourceKind) {
          var target = save.chao.find(function (c) { return c.id === chaoId; });
          if (!target) return;
          var preBelly = typeof target.belly === 'number' ? target.belly : 85;
          var srcMeta = { source: sourceKind || (fruitId === 'orange' ? 'palm_tree' : 'bush'), helperId: null };
          var br = (Economy && Economy.applyBonusFruitToChao)
            ? Economy.applyBonusFruitToChao(save, chaoId, fruitId, srcMeta)
            : null;
          if (br && br.ok) {
            checkAndTriggerTummyFull(target, preBelly);
            if (br.levelUp) Audio.playLevelUp();
            else Audio.playChime();
            var fDef = (Catalog.FRUITS && Catalog.FRUITS[fruitId]) ||
              (Catalog.BONUS_TREE_FRUITS && Catalog.BONUS_TREE_FRUITS[fruitId]) ||
              null;
            var fName = (fDef && fDef.name) || 'snack';
            showToast(target.name + ' found a ' + fName + '!', '#66bb6a');
            persist();
            if (gardenScene) gardenScene.syncChao(save);
            checkAutoEvolution();
          }
        },
        onBalloonPop: function () {
          Audio.playTap();
        },
        onAnimalDeposited: function (animalId, source, opts) {
          var res = (Economy && Economy.addAnimalToInventory)
            ? Economy.addAnimalToInventory(save, animalId, 1)
            : null;
          if (!res || !res.ok) return;
          var isSilent = Boolean(opts && (opts.silent || opts.skipVisuals));
          persist();
          if (isSilent) return;
          Audio.playChime();
          var aName = (Catalog.ANIMALS && Catalog.ANIMALS[animalId] && Catalog.ANIMALS[animalId].name) || 'friend';
          showToast('Stored a ' + aName + '!', '#4fc3f7');
          if (el.modal && !el.modal.classList.contains('hidden') && el.modalBody && el.modalBody.classList.contains('is-storage-bin')) {
            var activeTabBtn = el.modalBody.querySelector('.cp-bin-tab.is-active');
            var activeFilter = (activeTabBtn && activeTabBtn.getAttribute('data-bin-tab')) || 'all';
            Overlays.renderStorageModal(el.modalBody, makeCtx(), activeFilter);
          }
        },
        onBalloonAnimalDelivered: function (_chaoId, animalId) {
          var res = (Economy && Economy.addAnimalToInventory)
            ? Economy.addAnimalToInventory(save, animalId, 1)
            : null;
          if (!res || !res.ok) return;
          persist();
          Audio.playChime();
          var aName = (Catalog.ANIMALS && Catalog.ANIMALS[animalId] && Catalog.ANIMALS[animalId].name) || 'friend';
          showToast('Stored a ' + aName + '!', '#4fc3f7');
          if (el.modal && !el.modal.classList.contains('hidden') && el.modalBody && el.modalBody.classList.contains('is-storage-bin')) {
            var activeTabBtn = el.modalBody.querySelector('.cp-bin-tab.is-active');
            var activeFilter = (activeTabBtn && activeTabBtn.getAttribute('data-bin-tab')) || 'all';
            Overlays.renderStorageModal(el.modalBody, makeCtx(), activeFilter);
          }
        },
        onHelperPet: function (chaoId, helperDef) {
          var ch = save.chao.find(function (c) { return c.id === chaoId; });
          if (!ch) return;
          if (helperDef.shiftDelta) Economy.adjustAlignment(ch, helperDef.shiftDelta);
          ch.mood = Math.min(100, (ch.mood || 85) + 3);
          var petXp = Math.round(2 * getZoomiesXpMultiplier(ch));
          if (Economy.addStatXp) Economy.addStatXp(ch, 'stamina', petXp);
          persist();
          if (gardenScene) gardenScene.syncChao(save);
          showToast(helperDef.name + ' petted ' + ch.name + '!', helperDef.color);
        },
        onWorldTap: function (hit) {
          Audio.unlock();
          if (hit.kind === 'egg' || hit.kind === 'nest') {
            handleDirectEggTap(hit.eggId || null);
          } else if (hit.kind === 'balloon') {
            if (gardenScene && gardenScene.popBalloon) gardenScene.popBalloon();
          } else if (hit.kind === 'helper') {
            Audio.playTap();
            if (gardenScene && gardenScene.triggerHelperWave) gardenScene.triggerHelperWave();
          } else if (hit.kind === 'bush') {
            if (gardenScene && gardenScene.tapLandmark) gardenScene.tapLandmark('bush', hit.bushIndex || 0);
          } else if (hit.kind === 'dirt_mound') {
            if (gardenScene && gardenScene.tapLandmark) gardenScene.tapLandmark('dirt_mound', hit.moundIndex || 0);
          } else if (hit.kind === 'pond_bubble') {
            if (gardenScene && gardenScene.tapLandmark) gardenScene.tapLandmark('pond_bubble', hit.bubbleIndex || 0);
          } else if (hit.kind === 'pond') {
            if (gardenScene && gardenScene.tapLandmark) gardenScene.tapLandmark('pond');
          } else if (hit.kind === 'rock') {
            Audio.playTap();
            if (gardenScene && gardenScene.tapLandmark) gardenScene.tapLandmark('rock');
          } else if (hit.kind === 'board') {
            Audio.playTap();
            openJobsModal();
          } else if (hit.kind === 'shop') {
            Audio.playTap();
            openShopPanel('fruits');
          } else if (hit.kind === 'storage') {
            Audio.playTap();
            openStorageModal();
          } else if (hit.kind === 'gate') {
            Audio.playTap();
            openCupsModal();
          } else if (hit.kind === 'classroom') {
            Audio.playTap();
            openClassroomModal();
          } else if (hit.kind === 'doctor') {
            Audio.playTap();
            openDoctorModal();
          } else if (hit.kind === 'daycare' || hit.kind === 'shrine') {
            Audio.playTap();
            openDaycareModal();
          } else if (hit.kind === 'chao') {
            if (Array.isArray(save.pendingEvolutionIds) && save.pendingEvolutionIds.indexOf(hit.chaoId) >= 0) {
              revealPendingEvolution(hit.chaoId);
              return;
            }
            save.selectedChaoId = hit.chaoId;
            var ch = save.chao.find(function (c) { return c.id === hit.chaoId; });
            if (ch) {
              // Much slower Fierce-Kind progression!
              Economy.adjustAlignment(ch, 0.35);
              ch.mood = Math.min(100, (ch.mood || 85) + 2);
            }
            Audio.playPet();
            if (ch && Array.isArray(ch.completedClasses) && ch.completedClasses.length > 0 && gardenScene.reactChaoToTap) {
              gardenScene.reactChaoToTap(hit.chaoId, ch.completedClasses);
            } else {
              gardenScene.hopChao(hit.chaoId, '#ff80ab');
            }
            persist();
            gardenScene.syncChao(save);
          }
        },
      });
      if (Audio && Audio.playOverworldMusic) Audio.playOverworldMusic();
      ModelLoader.loadChaoTemplate()
        .then(function () {
          gardenScene.syncChao(save);
          updateHud(true);
          if (el.loadingOverlay) el.loadingOverlay.classList.add('hidden');
        })
        .catch(function (err) {
          console.warn('Chao GLB load warning:', err);
          gardenScene.syncChao(save);
          updateHud(true);
          if (el.loadingOverlay) el.loadingOverlay.classList.add('hidden');
        });
      updateHud(true);
    } catch (err) {
      if (el.loadingOverlay) el.loadingOverlay.classList.add('hidden');
      showStartupError(err);
    }
  }

  boot();
})();

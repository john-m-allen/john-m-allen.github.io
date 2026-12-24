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

  function renderStatSidebar() {
    if (!el.statSidebar) return;
    var active = save.chao.find(function (c) { return c.id === save.selectedChaoId; }) || save.chao[0];
    if (!active) return;

    var moodBeads = Math.round(((active.mood || 85) / 100) * 10);
    var bellyBeads = Math.round(((active.belly || 85) / 100) * 10);

    var statRows = Catalog.STATS.map(function (k) {
      var st = active.stats[k] || { level: 1, xp: 0 };
      var meta = Catalog.STAT_META[k];
      var beads = st.level >= Catalog.MAX_LEVEL ? 10 : Math.round((st.xp / Catalog.XP_PER_LEVEL) * 10);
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

    el.statSidebar.innerHTML =
      '<div class="cp-sb-left">' +
      '<div class="cp-sb-name-wrap">' +
      '<button type="button" class="cp-sb-name" id="cp-sb-switch" data-testid="hud-chao-name">' + active.name + '</button>' +
      '</div>' +
      '<div class="cp-sb-photo-wrap" data-testid="hud-chao-photo">' + photoHtml + '</div>' +
      '<div class="cp-sb-gold" data-testid="hud-gold">' + Icons.coin(22) + '<strong class="tabular-nums">x ' + Math.round(save.gold || 0) + '</strong></div>' +
      '</div>' +
      '<div class="cp-sb-row cp-sb-vital"><div class="cp-sb-label"><span>Mood</span></div>' + renderBeads(moodBeads, '#f06292') + '</div>' +
      '<div class="cp-sb-row cp-sb-vital"><div class="cp-sb-label"><span>Belly</span></div>' + renderBeads(bellyBeads, '#ffa726') + '</div>' +
      '<div class="cp-sb-stats">' + statRows + '</div>';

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

  function persist() {
    Storage.persistSave(save);
    updateHud();
  }

  function updateHud() {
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

  function closeShopPanel() {
    if (el.shopPanel) el.shopPanel.classList.add('hidden');
  }

  function openShopPanel(tab) {
    closeModal();
    if (!el.shopPanel) return;
    el.shopPanel.classList.remove('hidden');
    Overlays.renderShopPanel(el.shopPanel, makeCtx(), tab || 'fruits', null);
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
  }

  function openModal(title, renderFn, wide) {
    closeShopPanel();
    closeModal();
    el.modalTitle.textContent = title;
    el.modalCard.classList.toggle('is-wide', Boolean(wide));
    el.modal.classList.remove('hidden');
    renderFn(el.modalBody);
  }

  function isDeliveryBusy() {
    return Boolean(gardenScene && gardenScene.isDeliveryBusy && gardenScene.isDeliveryBusy());
  }

  // Hidden automatic evolution — cheerful silent cocoon glow with ZERO spoilers!
  function triggerEvolution(chaoId, forcedAlignment) {
    var chao = save.chao.find(function (c) { return c.id === chaoId; });
    if (!chao) return;
    var targetAlign = forcedAlignment || Economy.getPendingEvolutionAlignment(chao);
    showToast(chao.name + ' is glowing!', '#ffd54f');
    Audio.playCapsuleBurst();

    var finishEvo = function () {
      Economy.evolveChao(save, chaoId, targetAlign);
      persist();
      if (gardenScene) {
        gardenScene.syncChao(save);
        gardenScene.celebrateChao(chaoId, '#ffd54f');
      }
      Audio.playLevelUp();
      showToast('Look at ' + chao.name + '!', '#ffd54f');
    };

    if (gardenScene && gardenScene.triggerEvolutionCocoon) {
      gardenScene.triggerEvolutionCocoon(chaoId, targetAlign, finishEvo);
    } else {
      finishEvo();
    }
  }

  function checkAutoEvolution() {
    var newly = Economy.queueReadyEvolutions(save);
    if (newly.length > 0 && el.modal.classList.contains('hidden')) {
      triggerEvolution(newly[0]);
    }
  }

  // Live animated helper delivery FROM Storage Bin TO Chao (single-delivery lock!)
  var inFlightFruitCounts = Object.create(null);

  function releaseFruitReservation(itemId) {
    if (!itemId) return;
    if ((inFlightFruitCounts[itemId] || 0) > 1) {
      inFlightFruitCounts[itemId] -= 1;
    } else {
      delete inFlightFruitCounts[itemId];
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

    var reservedFruit = false;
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
      if (consumedOnce) return;
      consumedOnce = true;
      if (reservedFruit) {
        releaseFruitReservation(itemId);
        reservedFruit = false;
      }
      var target = save.chao.find(function (c) { return c.id === chaoId; });
      if (!target) return;
      var unlockedClassMsg = false;
      if (kind === 'fruit') {
        var fr = Economy.applyFruitToChao(save, chaoId, itemId, finalSourceMeta || sourceMeta);
        if (fr && fr.ok) {
          if (fr.levelUp) Audio.playLevelUp();
          else Audio.playChime();
          unlockedClassMsg = Boolean(fr.newlyUnlockedClasses && fr.newlyUnlockedClasses.length);
          if (fr.helperInfluenceChanged && fr.helperInfluenceId) {
            var infHelper = (Catalog.HELPERS || []).find(function (h) { return h.id === fr.helperInfluenceId; }) || { name: fr.helperInfluenceId, color: '#66bb6a' };
            showToast(target.name + ' looks a bit like ' + infHelper.name + '!', infHelper.color || '#66bb6a');
          } else {
            showToast(unlockedClassMsg ? 'New Class!' : (target.name + ' ate ' + itemLabel + '!'), unlockedClassMsg ? '#5c6bc0' : '#66bb6a');
          }
        }
      } else if (kind === 'animal') {
        var ar = Economy.applyAnimalToChao(save, chaoId, itemId);
        if (ar && ar.ok) {
          if (ar.levelUps > 0) Audio.playLevelUp();
          else Audio.playChime();
          unlockedClassMsg = Boolean(ar.newlyUnlockedClasses && ar.newlyUnlockedClasses.length);
          var slotMsg = ar.changedSlot ? (' (' + ar.changedSlot + ' changed!)') : '';
          showToast(unlockedClassMsg ? 'New Class!' : (target.name + ' met ' + itemLabel + '!' + slotMsg), unlockedClassMsg ? '#5c6bc0' : '#66bb6a');
        }
      } else if (kind === 'drive') {
        var dr = Economy.applyDriveToChao(save, chaoId, itemId);
        if (dr && dr.ok) {
          if (dr.levelUp) Audio.playLevelUp();
          else Audio.playChime();
          unlockedClassMsg = Boolean(dr.newlyUnlockedClasses && dr.newlyUnlockedClasses.length);
          showToast(unlockedClassMsg ? 'New Class!' : (target.name + ' powered up!'), unlockedClassMsg ? '#5c6bc0' : '#4fc3f7');
        }
      } else if (kind === 'hat') {
        if (target.hatId !== itemId) {
          Shop.toggleEquipHat(save, chaoId, itemId);
        }
        Audio.playChime();
        showToast(target.name + ' wore ' + itemLabel + '!', '#ffd54f');
      }
      persist();
      var usingHandoff = Boolean(gardenScene && gardenScene.queueHelperDelivery);
      if (gardenScene) {
        gardenScene.syncChao(save);
        if (!usingHandoff) {
          gardenScene.celebrateChao(chaoId, '#ffd54f');
        }
      }
      checkAutoEvolution();
    };

    if (gardenScene && gardenScene.queueHelperDelivery) {
      var accepted = gardenScene.queueHelperDelivery(chaoId, kind, itemId, applyDeliveredItem, sourceMeta);
      if (!accepted) {
        if (reservedFruit) {
          releaseFruitReservation(itemId);
          reservedFruit = false;
        }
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
      onSyncGarden: function () { if (gardenScene) gardenScene.syncChao(save); },
      onCelebrate: function (id, col) { if (gardenScene) gardenScene.celebrateChao(id, col); },
      onHop: function (id, col) { if (gardenScene) gardenScene.hopChao(id, col); },
      onBonk: function (id) { if (gardenScene) gardenScene.bonkChao(id); },
      onDeliverItem: deliverItemLive,
      onClose: closeModal,
      onCloseShopPanel: closeShopPanel,
      onTriggerEvolution: triggerEvolution,
      setCleanup: function (fn) { modalCleanup = fn; },
      onOpenLearn: function (jobId) { openLearnModal(jobId); },
      onStartJobGame: function (jobId) { openLearnModal(jobId); },
      onOpenCare: function () { openCareModal(); },
      onOpenShop: function () { openShopPanel('fruits'); },
      onOpenStorage: function () { openStorageModal(); },
      onOpenCups: function () { openCupsModal(); },
      onOpenClassroom: function () { openClassroomModal(); },
      onOpenDoctor: function () { openDoctorModal(); },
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
        if (afterClasses > beforeClasses) {
          showToast('New Class!', '#5c6bc0');
        }
        openModal('Treasure Chest!', function (body) {
          var capCtx = makeCtx();
          capCtx.jobReward = jobReward;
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
    if (document.visibilityState === 'visible') requestWakeLock();
  });

  document.addEventListener('pointerdown', function () {
    Audio.unlock();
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

  window.setInterval(function () {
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
        onHelperPet: function (chaoId, helperDef) {
          var ch = save.chao.find(function (c) { return c.id === chaoId; });
          if (!ch) return;
          if (helperDef.shiftDelta) Economy.adjustAlignment(ch, helperDef.shiftDelta);
          ch.mood = Math.min(100, (ch.mood || 85) + 3);
          persist();
          if (gardenScene) gardenScene.syncChao(save);
          showToast(helperDef.name + ' petted ' + ch.name + '!', helperDef.color);
        },
        onWorldTap: function (hit) {
          Audio.unlock();
          if (hit.kind === 'egg' || hit.kind === 'nest') {
            handleDirectEggTap(hit.eggId || null);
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
      ModelLoader.loadChaoTemplate()
        .then(function () {
          gardenScene.syncChao(save);
          updateHud();
          if (el.loadingOverlay) el.loadingOverlay.classList.add('hidden');
        })
        .catch(function (err) {
          console.warn('Chao GLB load warning:', err);
          gardenScene.syncChao(save);
          updateHud();
          if (el.loadingOverlay) el.loadingOverlay.classList.add('hidden');
        });
      updateHud();
    } catch (err) {
      if (el.loadingOverlay) el.loadingOverlay.classList.add('hidden');
      showStartupError(err);
    }
  }

  boot();
})();

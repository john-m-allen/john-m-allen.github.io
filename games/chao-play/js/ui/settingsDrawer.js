/* Chao Play — Open Settings Gear Drawer (NO Parent Gate, NO Difficulty Controls!) */
(function (root) {
  'use strict';

  var Icons = root.ChaoPlayIcons;

  function renderSettingsContent(container, state, handlers) {
    var soundMuted = Boolean(state.soundMuted);
    var voiceEnabled = state.voiceEnabled !== false;
    var isStandalone = Boolean(state.isStandalone);
    var canInstall = Boolean(state.canInstall);
    var confirmReset = Boolean(state.confirmReset);

    var html = '<div class="cp-settings-grid">';

    // Sound Mute toggle
    html += '<button type="button" class="cp-set-btn ' + (soundMuted ? 'is-off' : 'is-on') + '" data-action="toggle-sound">' +
      Icons.ui(soundMuted ? 'sound_off' : 'sound_on', 32) +
      '<span>' + (soundMuted ? 'Sound Off' : 'Sound On') + '</span></button>';

    // Voice Toggle
    html += '<button type="button" class="cp-set-btn ' + (voiceEnabled ? 'is-on' : 'is-off') + '" data-action="toggle-voice">' +
      Icons.ui('voice', 32) +
      '<span>' + (voiceEnabled ? 'Voice On' : 'Voice Off') + '</span></button>';

    // Fullscreen toggle
    html += '<button type="button" class="cp-set-btn" data-action="toggle-fullscreen">' +
      Icons.ui('fullscreen', 32) +
      '<span>Fullscreen</span></button>';

    // Install PWA button (hidden when already standalone!)
    if (!isStandalone && canInstall) {
      html += '<button type="button" class="cp-set-btn is-accent" data-action="install-app">' +
        Icons.ui('download', 32) +
        '<span>Install App</span></button>';
    }

    // Back to Home button ONLY when NOT running in standalone PWA mode!
    if (!isStandalone) {
      html += '<a class="cp-set-btn" href="../../" data-action="exit-home">' +
        Icons.ui('home', 32) +
        '<span>Exit to Games</span></a>';
    }

    // Reset Save (simple two-tap confirmation — NO math lock or hold timer!)
    if (!confirmReset) {
      html += '<button type="button" class="cp-set-btn is-warn" data-action="reset-step1">' +
        Icons.ui('trash', 32) +
        '<span>Reset Save</span></button>';
    } else {
      html += '<div class="cp-reset-confirm">' +
        '<p>Reset all Chao and coins?</p>' +
        '<div class="cp-reset-row">' +
        '<button type="button" class="cp-btn cp-btn-danger" data-action="reset-confirm">Yes, Reset</button>' +
        '<button type="button" class="cp-btn cp-btn-soft" data-action="reset-cancel">Keep</button>' +
        '</div></div>';
    }

    html += '</div>';
    container.innerHTML = html;

    var bind = function (sel, fn) {
      var el = container.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };
    bind('[data-action="toggle-sound"]', handlers.onToggleSound);
    bind('[data-action="toggle-voice"]', handlers.onToggleVoice);
    bind('[data-action="toggle-fullscreen"]', handlers.onToggleFullscreen);
    bind('[data-action="install-app"]', handlers.onInstallApp);
    bind('[data-action="reset-step1"]', handlers.onResetStep1);
    bind('[data-action="reset-confirm"]', handlers.onResetConfirm);
    bind('[data-action="reset-cancel"]', handlers.onResetCancel);
  }

  root.ChaoPlaySettingsDrawer = {
    renderSettingsContent: renderSettingsContent,
  };
})(typeof window !== 'undefined' ? window : globalThis);

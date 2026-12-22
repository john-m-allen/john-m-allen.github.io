/* Chao Play — Voice Prompts Disabled (Preserves cheerful Web Audio SFX only) */
(function (root) {
  'use strict';

  var noopVoice = {
    isSupported: function () { return false; },
    isEnabled: function () { return false; },
    setEnabled: function () {},
    speak: function () {},
    stop: function () {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    },
  };

  root.ChaoPlayVoice = noopVoice;
})(typeof window !== 'undefined' ? window : globalThis);

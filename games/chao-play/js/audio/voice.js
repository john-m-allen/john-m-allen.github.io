/* Chao Play — Optional Web Speech API Voice Prompts (Graceful Fallback) */
(function (root) {
  'use strict';

  function createVoiceHelper() {
    var enabled = true;
    var supported = typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.SpeechSynthesisUtterance !== 'undefined';

    function speak(text) {
      if (!enabled || !supported || !text) return;
      try {
        window.speechSynthesis.cancel();
        var utter = new window.SpeechSynthesisUtterance(String(text));
        utter.lang = 'en-US';
        utter.rate = 0.96;
        utter.pitch = 1.18;
        utter.volume = 0.9;
        window.speechSynthesis.speak(utter);
      } catch {
        // Older Android tablets may reject speechSynthesis silently
      }
    }

    function stop() {
      if (!supported) return;
      try { window.speechSynthesis.cancel(); } catch {}
    }

    return {
      isSupported: function () { return supported; },
      isEnabled: function () { return enabled; },
      setEnabled: function (next) {
        enabled = Boolean(next);
        if (!enabled) stop();
      },
      speak: speak,
      stop: stop,
    };
  }

  root.ChaoPlayVoice = createVoiceHelper();
})(typeof window !== 'undefined' ? window : globalThis);

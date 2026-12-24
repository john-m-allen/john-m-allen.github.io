/* Chao Play — Procedural Web Audio Synthesizer + Cached Offline Race BGM */
(function (root) {
  'use strict';

  var RACE_BGM_REL = '../../audio/chaorace.mp3';
  var RACE_BGM_URL = (typeof window !== 'undefined' && window.location && window.location.href)
    ? new URL(RACE_BGM_REL, window.location.href).href
    : RACE_BGM_REL;

  function createAudioSynth() {
    var ctx = null;
    var muted = false;
    var raceBgm = null;
    var raceBgmActive = false;
    var raceBgmBlobUrl = null;
    var raceBgmFallbackBusy = false;

    function tryOfflineBlobFallback(audioEl) {
      if (raceBgmFallbackBusy || !audioEl) return;
      if (typeof caches === 'undefined' || !caches.match) return;
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
      if (raceBgmBlobUrl && audioEl.src === raceBgmBlobUrl) return;
      raceBgmFallbackBusy = true;
      var startPlayFromBlob = function (blobUrl) {
        raceBgmFallbackBusy = false;
        if (!raceBgmActive || !blobUrl) return;
        try {
          if (audioEl.src !== blobUrl) {
            audioEl.src = blobUrl;
          }
          audioEl.loop = true;
          audioEl.volume = 0.38;
          audioEl.muted = muted;
          audioEl.currentTime = 0;
          var p2 = audioEl.play();
          if (p2 && typeof p2.catch === 'function') p2.catch(function () {});
        } catch {}
      };
      if (raceBgmBlobUrl) {
        startPlayFromBlob(raceBgmBlobUrl);
        return;
      }
      caches.match(RACE_BGM_URL)
        .then(function (res) {
          if (!res) return caches.match(RACE_BGM_URL, { ignoreSearch: true });
          return res;
        })
        .then(function (res) {
          if (!res || !res.ok) { raceBgmFallbackBusy = false; return null; }
          return res.blob();
        })
        .then(function (blob) {
          if (!blob) { raceBgmFallbackBusy = false; return; }
          raceBgmBlobUrl = URL.createObjectURL(blob);
          startPlayFromBlob(raceBgmBlobUrl);
        })
        .catch(function () {
          raceBgmFallbackBusy = false;
        });
    }

    function ensureRaceBgm() {
      if (typeof window === 'undefined' || typeof window.Audio !== 'function') return null;
      if (!raceBgm) {
        raceBgm = new window.Audio(RACE_BGM_URL);
        raceBgm.loop = true;
        raceBgm.volume = 0.38;
        raceBgm.preload = 'auto';
        raceBgm.muted = muted;
        if (typeof raceBgm.addEventListener === 'function') {
          raceBgm.addEventListener('error', function () {
            if (raceBgmActive) tryOfflineBlobFallback(raceBgm);
          });
        }
      }
      return raceBgm;
    }

    function playRaceMusic() {
      raceBgmActive = true;
      var a = ensureRaceBgm();
      if (!a) return;
      try {
        a.pause();
        a.currentTime = 0;
        a.loop = true;
        a.muted = muted;
        a.volume = 0.38;
        var p = a.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            if (raceBgmActive) tryOfflineBlobFallback(a);
          });
        }
      } catch {
        if (raceBgmActive) tryOfflineBlobFallback(a);
      }
    }

    function stopRaceMusic() {
      raceBgmActive = false;
      if (!raceBgm) return;
      try {
        raceBgm.pause();
        raceBgm.currentTime = 0;
      } catch {}
    }

    function ensureContext() {
      if (muted) return null;
      if (typeof window === 'undefined') return null;
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) {
        try { ctx = new AudioCtx(); } catch { return null; }
      }
      if (ctx.state === 'suspended') {
        try { ctx.resume().catch(function () {}); } catch {}
      }
      return ctx;
    }

    function playTone(freq, endFreq, duration, type, volume, delay) {
      var c = ensureContext();
      if (!c) return;
      var now = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume || 0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    return {
      RACE_BGM_URL: RACE_BGM_URL,
      unlock: function () { ensureContext(); },
      setMuted: function (next) {
        muted = Boolean(next);
        if (raceBgm) {
          raceBgm.muted = muted;
          if (!muted && raceBgmActive && raceBgm.paused) {
            try {
              var p = raceBgm.play();
              if (p && typeof p.catch === 'function') p.catch(function () {});
            } catch {}
          }
        }
      },
      isMuted: function () { return muted; },
      playRaceMusic: playRaceMusic,
      stopRaceMusic: stopRaceMusic,
      isRaceMusicActive: function () { return raceBgmActive; },

      playTap: function () {
        playTone(540, 720, 0.08, 'triangle', 0.11, 0);
      },
      playChime: function () {
        playTone(660, 660, 0.16, 'sine', 0.13, 0);
        playTone(880, 880, 0.22, 'sine', 0.13, 0.09);
        playTone(1174, 1174, 0.34, 'triangle', 0.12, 0.18);
      },
      playCoin: function () {
        playTone(988, 988, 0.09, 'sine', 0.13, 0);
        playTone(1319, 1319, 0.22, 'sine', 0.13, 0.07);
      },
      playSnap: function () {
        playTone(420, 680, 0.09, 'triangle', 0.12, 0);
        playTone(840, 960, 0.1, 'sine', 0.09, 0.04);
      },
      playGentleTry: function () {
        playTone(392, 349, 0.14, 'triangle', 0.09, 0);
        playTone(349, 392, 0.16, 'triangle', 0.09, 0.11);
      },
      playHatchPop: function () {
        playTone(180, 620, 0.12, 'triangle', 0.16, 0);
        playTone(523, 784, 0.14, 'sine', 0.13, 0.1);
        playTone(1046, 1046, 0.28, 'triangle', 0.12, 0.2);
      },
      playCapsuleBurst: function () {
        playTone(260, 760, 0.14, 'sine', 0.15, 0);
        playTone(587, 587, 0.12, 'triangle', 0.13, 0.11);
        playTone(784, 784, 0.14, 'triangle', 0.13, 0.19);
        playTone(1175, 1175, 0.32, 'sine', 0.14, 0.27);
      },
      playSplash: function () {
        var c = ensureContext();
        if (!c) return;
        var now = c.currentTime;
        var bufSize = Math.floor(c.sampleRate * 0.22);
        var buf = c.createBuffer(1, bufSize, c.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
        }
        var src = c.createBufferSource();
        src.buffer = buf;
        var filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(600, now);
        filter.frequency.exponentialRampToValueAtTime(1800, now + 0.18);
        var gain = c.createGain();
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(c.destination);
        src.start(now);
      },
      playBonk: function () {
        playTone(240, 110, 0.12, 'square', 0.08, 0);
        playTone(380, 160, 0.11, 'triangle', 0.11, 0.02);
      },
      playPet: function () {
        playTone(523, 659, 0.16, 'sine', 0.11, 0);
        playTone(659, 784, 0.2, 'sine', 0.11, 0.11);
      },
      playCheer: function () {
        playTone(523, 523, 0.12, 'triangle', 0.13, 0);
        playTone(659, 659, 0.12, 'triangle', 0.13, 0.1);
        playTone(784, 784, 0.12, 'triangle', 0.13, 0.2);
        playTone(1046, 1046, 0.42, 'sine', 0.16, 0.3);
      },
      playLevelUp: function () {
        playTone(523, 523, 0.1, 'triangle', 0.13, 0);
        playTone(659, 659, 0.1, 'triangle', 0.13, 0.08);
        playTone(784, 784, 0.1, 'triangle', 0.13, 0.16);
        playTone(1046, 1046, 0.18, 'triangle', 0.14, 0.24);
        playTone(1319, 1319, 0.34, 'sine', 0.15, 0.34);
      },
    };
  }

  root.ChaoPlayAudio = createAudioSynth();
})(typeof window !== 'undefined' ? window : globalThis);

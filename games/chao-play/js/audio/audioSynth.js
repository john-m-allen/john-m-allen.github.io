/* Chao Play — Procedural Web Audio Synthesizer + Cached Offline Race BGM */
(function (root) {
  'use strict';

  var RACE_BGM_REL = '../../audio/chaorace.mp3';
  var RACE_BGM_URL = (typeof window !== 'undefined' && window.location && window.location.href)
    ? new URL(RACE_BGM_REL, window.location.href).href
    : RACE_BGM_REL;
  var OVERWORLD_BGM_REL = '../../audio/chao_garden_overworld.mp3';
  var OVERWORLD_BGM_URL = (typeof window !== 'undefined' && window.location && window.location.href)
    ? new URL(OVERWORLD_BGM_REL, window.location.href).href
    : OVERWORLD_BGM_REL;

  var OVERWORLD_VOLUME = 0.26;
  var RACE_VOLUME = 0.36;

  function createAudioSynth() {
    var ctx = null;
    var muted = false;
    var unlocked = false;
    var pageHidden = false;
    var bgmMode = 'overworld'; // 'overworld' | 'race' | 'none'

    var raceBgm = null;
    var raceBgmActive = false;
    var raceBgmBlobUrl = null;
    var raceBgmFallbackBusy = false;

    var overworldBgm = null;
    var overworldBgmBlobUrl = null;
    var overworldBgmFallbackBusy = false;
    var pendingAutoplayTrack = null;

    function postReleaseAudioCache(targetUrl) {
      try {
        if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller) {
          var payload = { type: 'RELEASE_AUDIO_CACHE' };
          if (targetUrl) payload.url = targetUrl;
          navigator.serviceWorker.controller.postMessage(payload);
        }
      } catch {}
    }

    function getTrackState(trackKey) {
      if (trackKey === 'overworld') {
        return {
          url: OVERWORLD_BGM_URL,
          vol: OVERWORLD_VOLUME,
          getBlobUrl: function () { return overworldBgmBlobUrl; },
          setBlobUrl: function (u) { overworldBgmBlobUrl = u; },
          isBusy: function () { return overworldBgmFallbackBusy; },
          setBusy: function (b) { overworldBgmFallbackBusy = b; },
          isActive: function () { return bgmMode === 'overworld' && !muted && !pageHidden; },
        };
      }
      return {
        url: RACE_BGM_URL,
        vol: RACE_VOLUME,
        getBlobUrl: function () { return raceBgmBlobUrl; },
        setBlobUrl: function (u) { raceBgmBlobUrl = u; },
        isBusy: function () { return raceBgmFallbackBusy; },
        setBusy: function (b) { raceBgmFallbackBusy = b; },
        isActive: function () { return raceBgmActive && bgmMode === 'race' && !muted && !pageHidden; },
      };
    }

    function tryOfflineBlobFallback(trackKey, audioEl, err) {
      if (err && err.name === 'NotAllowedError') {
        pendingAutoplayTrack = trackKey;
        return;
      }
      var st = getTrackState(trackKey);
      if (st.isBusy() || !audioEl) return;
      if (typeof caches === 'undefined' || !caches.match) return;
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
      var existingBlob = st.getBlobUrl();
      if (existingBlob && audioEl.src === existingBlob) return;
      st.setBusy(true);
      var startPlayFromBlob = function (blobUrl) {
        st.setBusy(false);
        if (!st.isActive() || !blobUrl) return;
        try {
          if (audioEl.src !== blobUrl) audioEl.src = blobUrl;
          audioEl.loop = true;
          audioEl.volume = st.vol;
          audioEl.muted = muted;
          if (audioEl.currentTime > 0 && audioEl.ended) {
            audioEl.currentTime = 0;
          }
          var p2 = audioEl.play();
          if (p2 && typeof p2.catch === 'function') {
            p2.catch(function (e2) {
              if (e2 && e2.name === 'NotAllowedError') pendingAutoplayTrack = trackKey;
            });
          }
        } catch {}
      };
      if (existingBlob) {
        startPlayFromBlob(existingBlob);
        return;
      }
      caches.match(st.url)
        .then(function (res) {
          if (!res) return caches.match(st.url, { ignoreSearch: true });
          return res;
        })
        .then(function (res) {
          if (!res || !res.ok) { st.setBusy(false); return null; }
          return res.blob();
        })
        .then(function (blob) {
          if (!blob) { st.setBusy(false); return; }
          var newBlobUrl = URL.createObjectURL(blob);
          st.setBlobUrl(newBlobUrl);
          startPlayFromBlob(newBlobUrl);
        })
        .catch(function () {
          st.setBusy(false);
        });
    }

    function ensureOverworldBgm() {
      if (typeof window === 'undefined' || typeof window.Audio !== 'function') return null;
      if (!overworldBgm) {
        overworldBgm = new window.Audio(OVERWORLD_BGM_URL);
        overworldBgm.loop = true;
        overworldBgm.volume = OVERWORLD_VOLUME;
        overworldBgm.preload = 'auto';
        overworldBgm.muted = muted;
        if (typeof overworldBgm.addEventListener === 'function') {
          overworldBgm.addEventListener('error', function () {
            if (bgmMode === 'overworld') tryOfflineBlobFallback('overworld', overworldBgm, null);
          });
        }
      }
      return overworldBgm;
    }

    function ensureRaceBgm() {
      if (typeof window === 'undefined' || typeof window.Audio !== 'function') return null;
      if (!raceBgm) {
        raceBgm = new window.Audio(RACE_BGM_URL);
        raceBgm.loop = true;
        raceBgm.volume = RACE_VOLUME;
        raceBgm.preload = 'auto';
        raceBgm.muted = muted;
        if (typeof raceBgm.addEventListener === 'function') {
          raceBgm.addEventListener('error', function () {
            if (raceBgmActive) tryOfflineBlobFallback('race', raceBgm, null);
          });
        }
      }
      return raceBgm;
    }

    function pauseOverworldMusic() {
      if (!overworldBgm) return;
      try {
        overworldBgm.pause();
      } catch {}
    }

    function startOverworldPlayback() {
      if (bgmMode !== 'overworld' || muted || pageHidden) return;
      var a = ensureOverworldBgm();
      if (!a) return;
      try {
        a.loop = true;
        a.muted = muted;
        a.volume = OVERWORLD_VOLUME;
        if (!a.paused) return;
        var p = a.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function (err) {
            if (err && err.name === 'NotAllowedError') {
              pendingAutoplayTrack = 'overworld';
              return;
            }
            if (bgmMode === 'overworld') tryOfflineBlobFallback('overworld', a, err);
          });
        }
      } catch (err) {
        if (err && err.name === 'NotAllowedError') {
          pendingAutoplayTrack = 'overworld';
          return;
        }
        if (bgmMode === 'overworld') tryOfflineBlobFallback('overworld', a, err);
      }
    }

    function playOverworldMusic() {
      bgmMode = 'overworld';
      raceBgmActive = false;
      if (raceBgm) {
        try { raceBgm.pause(); } catch {}
      }
      startOverworldPlayback();
    }

    function playRaceMusic() {
      bgmMode = 'race';
      raceBgmActive = true;
      pauseOverworldMusic();
      if (muted || pageHidden) return;
      var a = ensureRaceBgm();
      if (!a) return;
      try {
        a.pause();
        if (a.currentTime !== 0) a.currentTime = 0;
        a.loop = true;
        a.muted = muted;
        a.volume = RACE_VOLUME;
        var p = a.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function (err) {
            if (err && err.name === 'NotAllowedError') {
              pendingAutoplayTrack = 'race';
              return;
            }
            if (raceBgmActive) tryOfflineBlobFallback('race', a, err);
          });
        }
      } catch (err) {
        if (err && err.name === 'NotAllowedError') {
          pendingAutoplayTrack = 'race';
          return;
        }
        if (raceBgmActive) tryOfflineBlobFallback('race', a, err);
      }
    }

    function stopRaceMusic() {
      var wasRace = raceBgmActive || bgmMode === 'race';
      raceBgmActive = false;
      postReleaseAudioCache(RACE_BGM_URL);
      if (raceBgm) {
        try {
          raceBgm.pause();
          if (raceBgm.currentTime !== 0) raceBgm.currentTime = 0;
        } catch {}
      }
      if (wasRace) {
        bgmMode = 'overworld';
        if (!muted && !pageHidden) {
          startOverworldPlayback();
        }
      }
    }

    function setBgmMode(nextMode) {
      var mode = nextMode === 'race' ? 'race' : nextMode === 'none' ? 'none' : 'overworld';
      if (mode === 'race') {
        playRaceMusic();
        return;
      }
      if (mode === 'none') {
        bgmMode = 'none';
        raceBgmActive = false;
        pauseOverworldMusic();
        if (raceBgm) {
          try { raceBgm.pause(); } catch {}
        }
        return;
      }
      // Overworld
      if (raceBgmActive) {
        stopRaceMusic();
      } else {
        playOverworldMusic();
      }
    }

    function handleVisibilityChange(hidden) {
      pageHidden = Boolean(hidden);
      if (pageHidden) {
        pauseOverworldMusic();
        if (raceBgm) {
          try { raceBgm.pause(); } catch {}
        }
        return;
      }
      if (muted || !unlocked) return;
      if (bgmMode === 'race' && raceBgmActive) {
        var r = ensureRaceBgm();
        if (r && r.paused) {
          try {
            var pr = r.play();
            if (pr && typeof pr.catch === 'function') pr.catch(function () {});
          } catch {}
        }
      } else if (bgmMode === 'overworld') {
        startOverworldPlayback();
      }
    }

    function dispose() {
      bgmMode = 'none';
      raceBgmActive = false;
      pendingAutoplayTrack = null;
      pauseOverworldMusic();
      if (raceBgm) {
        try { raceBgm.pause(); if (raceBgm.currentTime !== 0) raceBgm.currentTime = 0; } catch {}
      }
      postReleaseAudioCache();
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        if (raceBgmBlobUrl) {
          try { URL.revokeObjectURL(raceBgmBlobUrl); } catch {}
        }
        if (overworldBgmBlobUrl) {
          try { URL.revokeObjectURL(overworldBgmBlobUrl); } catch {}
        }
      }
      raceBgmBlobUrl = null;
      overworldBgmBlobUrl = null;
      raceBgmFallbackBusy = false;
      overworldBgmFallbackBusy = false;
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
      OVERWORLD_BGM_URL: OVERWORLD_BGM_URL,
      OVERWORLD_BGM_REL: OVERWORLD_BGM_REL,
      RACE_BGM_REL: RACE_BGM_REL,
      unlock: function () {
        unlocked = true;
        ensureContext();
        if (muted || pageHidden) return;
        var resumeTrack = pendingAutoplayTrack || bgmMode;
        pendingAutoplayTrack = null;
        if (resumeTrack === 'race' && bgmMode === 'race') {
          var r = ensureRaceBgm();
          if (r && r.paused) {
            try {
              var pr = r.play();
              if (pr && typeof pr.catch === 'function') pr.catch(function () {});
            } catch {}
          }
        } else if (bgmMode === 'overworld') {
          startOverworldPlayback();
        }
      },
      setMuted: function (next) {
        muted = Boolean(next);
        if (raceBgm) raceBgm.muted = muted;
        if (overworldBgm) overworldBgm.muted = muted;
        if (muted) {
          pauseOverworldMusic();
          if (raceBgm) {
            try { raceBgm.pause(); } catch {}
          }
          return;
        }
        if (pageHidden) return;
        if (bgmMode === 'race' && raceBgmActive) {
          var r = ensureRaceBgm();
          if (r && r.paused) {
            try {
              var pr = r.play();
              if (pr && typeof pr.catch === 'function') pr.catch(function () {});
            } catch {}
          }
        } else if (bgmMode === 'overworld') {
          startOverworldPlayback();
        }
      },
      isMuted: function () { return muted; },
      getBgmMode: function () { return bgmMode; },
      setBgmMode: setBgmMode,
      playOverworldMusic: playOverworldMusic,
      pauseOverworldMusic: pauseOverworldMusic,
      playRaceMusic: playRaceMusic,
      stopRaceMusic: stopRaceMusic,
      handleVisibilityChange: handleVisibilityChange,
      dispose: dispose,
      isRaceMusicActive: function () { return raceBgmActive; },
      isOverworldMusicActive: function () { return bgmMode === 'overworld' && !muted && !pageHidden; },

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

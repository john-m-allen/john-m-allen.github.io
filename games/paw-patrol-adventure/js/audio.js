// Cheerful synthesized Web Audio sound effects (100% offline, zero external files)
(function (root) {
  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem('paw_adventure_muted') === '1';
  } catch {}

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setMuted(next) {
    muted = Boolean(next);
    try {
      localStorage.setItem('paw_adventure_muted', muted ? '1' : '0');
    } catch {}
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function playTone(freqStart, freqEnd, duration, type = 'triangle', volume = 0.16, delay = 0) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playJump(pupId) {
    const base = pupId === 'skye' ? 410 : pupId === 'marshall' ? 370 : 330;
    playTone(base, base * 1.9, 0.17, 'triangle', 0.17);
  }

  function playTreat() {
    playTone(660, 880, 0.1, 'sine', 0.15, 0);
    playTone(880, 1175, 0.14, 'triangle', 0.16, 0.07);
  }

  function playBounce() {
    playTone(300, 720, 0.15, 'sine', 0.18);
  }

  function playBump(isTough) {
    if (isTough) {
      playTone(190, 150, 0.12, 'triangle', 0.12);
    } else {
      playTone(230, 120, 0.22, 'sawtooth', 0.1);
    }
  }

  function playRespawn() {
    playTone(392, 523.25, 0.12, 'sine', 0.14, 0);
    playTone(523.25, 783.99, 0.18, 'triangle', 0.15, 0.09);
  }

  function playFinish() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, n * 1.02, idx === 3 ? 0.42 : 0.16, 'triangle', 0.17, idx * 0.1);
    });
  }

  root.PawAdventureAudio = {
    isMuted,
    setMuted,
    playJump,
    playTreat,
    playBounce,
    playBump,
    playRespawn,
    playFinish,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

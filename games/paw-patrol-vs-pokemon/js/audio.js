// Cheerful toddler-friendly Web Audio synthesizer (safely unlocked only on user gesture)
(function (root) {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlockFromGesture() {
    const c = ensureContext();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
  }

  function tone(freq, dur, type = 'triangle', vol = 0.08, delay = 0, slideTo = null) {
    if (muted || !ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Ignore transient audio scheduling issues
    }
  }

  function playPlace() {
    tone(440, 0.09, 'sine', 0.09, 0, 587);
    tone(587, 0.12, 'triangle', 0.08, 0.06, 784);
  }

  function playHit(combatClass) {
    if (combatClass === 'warrior') tone(175, 0.07, 'square', 0.04, 0, 110);
    else if (combatClass === 'ranger') tone(640, 0.06, 'triangle', 0.035, 0, 460);
    else tone(520, 0.09, 'sine', 0.045, 0, 740);
  }

  function playCoin() {
    tone(880, 0.08, 'sine', 0.06, 0);
    tone(1174, 0.11, 'sine', 0.06, 0.05);
  }

  function playWaveStart() {
    tone(392, 0.14, 'triangle', 0.08, 0);
    tone(523, 0.16, 'triangle', 0.08, 0.1);
    tone(659, 0.22, 'triangle', 0.09, 0.2);
  }

  function playWaveClear() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      tone(f, 0.16, 'triangle', 0.08, idx * 0.08);
    });
  }

  function playBossWarning() {
    tone(196, 0.22, 'sawtooth', 0.07, 0, 146);
    tone(196, 0.24, 'sawtooth', 0.07, 0.25, 130);
  }

  function playGameOver() {
    [440, 392, 349, 261].forEach((f, idx) => {
      tone(f, 0.24, 'triangle', 0.08, idx * 0.16);
    });
  }

  root.PawPokeAudio = {
    unlockFromGesture,
    playPlace,
    playHit,
    playCoin,
    playWaveStart,
    playWaveClear,
    playBossWarning,
    playGameOver,
    isMuted: () => muted,
    setMuted: (v) => {
      muted = Boolean(v);
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

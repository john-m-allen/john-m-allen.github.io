// Cheerful synthesized Web Audio crunch & factory upgrade chimes (100% offline)
(function (root) {
  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem('pup_treat_factory_muted') === '1';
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
      localStorage.setItem('pup_treat_factory_muted', muted ? '1' : '0');
    } catch {}
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function tone(freqStart, freqEnd, dur, type = 'triangle', vol = 0.14, delay = 0) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playChomp(specialKind, pitchJitter = 1) {
    const base = (specialKind === 'rainbow' ? 580 : specialKind === 'gold' ? 520 : specialKind === 'red' ? 460 : 340) * pitchJitter;
    tone(base, base * 1.45, 0.09, 'triangle', 0.14, 0);
    tone(base * 1.35, base * 1.8, 0.09, 'sine', 0.12, 0.05);
  }

  function playUpgrade() {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((n, idx) => {
      tone(n, n * 1.03, 0.14, 'triangle', 0.16, idx * 0.065);
    });
  }

  function playWelcomeBack() {
    [440, 554.37, 659.25, 880].forEach((n, i) => {
      tone(n, n * 1.02, 0.18, 'sine', 0.15, i * 0.08);
    });
  }

  root.PupFactoryAudio = {
    isMuted,
    setMuted,
    playChomp,
    playUpgrade,
    playWelcomeBack,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

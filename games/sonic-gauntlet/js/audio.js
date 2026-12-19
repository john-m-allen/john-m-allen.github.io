// Sonic Gauntlet — Procedural Web Audio Synthesizer (Zero External Audio Files)
(function (root) {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && (root.AudioContext || root.webkitAudioContext)) {
      const ua = root.navigator && root.navigator.userActivation;
      if (ua && !ua.isActive && !ua.hasBeenActive) {
        return null;
      }
      try {
        const AC = root.AudioContext || root.webkitAudioContext;
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, endFreq, dur, type = 'sine', vol = 0.14, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    const jitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(Math.max(40, freq * jitter), t0);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq * jitter), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.015, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playRing() {
    tone(987.77, 987.77, 0.08, 'triangle', 0.12, 0);
    tone(1318.51, 1318.51, 0.16, 'sine', 0.11, 0.065);
  }

  function playAttack(style) {
    if (style === 'egg_rocket') {
      tone(220, 95, 0.16, 'sawtooth', 0.10, 0);
    } else if (style === 'melee_smash' || style === 'hammer_cleave') {
      tone(190, 72, 0.12, 'triangle', 0.13, 0);
    } else if (style === 'chaos_spear' || style === 'psychic_wave' || style === 'light_orb') {
      tone(660, 320, 0.11, 'sine', 0.09, 0);
    } else {
      tone(420, 210, 0.09, 'triangle', 0.09, 0);
    }
  }

  function playHit(isHeavy = false) {
    if (isHeavy) {
      tone(150, 55, 0.14, 'sawtooth', 0.12, 0);
    } else {
      tone(240, 105, 0.08, 'square', 0.07, 0);
    }
  }

  function playLightning() {
    tone(920, 360, 0.09, 'sawtooth', 0.07, 0);
    tone(1280, 520, 0.08, 'square', 0.05, 0.04);
  }

  function playHeal() {
    tone(523.25, 523.25, 0.12, 'sine', 0.12, 0);
    tone(659.25, 659.25, 0.12, 'sine', 0.12, 0.08);
    tone(783.99, 783.99, 0.14, 'sine', 0.12, 0.16);
    tone(1046.5, 1046.5, 0.24, 'triangle', 0.13, 0.24);
  }

  function playChestOpen() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => tone(n, n, 0.15, 'triangle', 0.13, idx * 0.07));
  }

  function playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => tone(n, n, 0.18, 'triangle', 0.13, idx * 0.075));
  }

  function playBossAlert() {
    tone(185, 120, 0.28, 'sawtooth', 0.13, 0);
    tone(146.83, 98, 0.34, 'sawtooth', 0.13, 0.22);
  }

  function playHurt() {
    tone(210, 95, 0.15, 'sawtooth', 0.11, 0);
  }

  function playRingScatter() {
    // Funny tumbling cascade of shimmering gold rings!
    for (let i = 0; i < 6; i++) {
      const f = 1480 - i * 110 + (i % 2 === 0 ? 180 : 0);
      tone(f, f * 0.72, 0.11, 'triangle', 0.10, i * 0.055);
    }
    tone(320, 120, 0.22, 'sine', 0.12, 0.02);
  }

  function playEmerald() {
    tone(659.25, 659.25, 0.10, 'triangle', 0.12, 0);
    tone(880.0, 880.0, 0.12, 'sine', 0.12, 0.07);
    tone(1174.66, 1318.51, 0.22, 'triangle', 0.13, 0.14);
  }

  function playSuperSonic() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, idx) => tone(n, n * 1.03, 0.24, 'sawtooth', 0.09, idx * 0.065));
  }

  function playUltimate(heroId) {
    // Crisp time-stop whoosh + dramatic power chord
    tone(140, 52, 0.34, 'sawtooth', 0.14, 0);
    tone(880, 220, 0.28, 'sine', 0.11, 0.02);
    const notes = heroId === 'shadow' ? [293.66, 369.99, 440, 587.33]
      : heroId === 'tails' ? [392, 493.88, 587.33, 783.99]
      : heroId === 'knuckles' ? [196, 246.94, 293.66, 392]
      : heroId === 'amy' ? [523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => tone(n, n * 1.04, 0.22, 'triangle', 0.11, 0.05 + idx * 0.05));
  }

  function playUltimateExplosion() {
    tone(125, 38, 0.42, 'sawtooth', 0.16, 0);
    tone(220, 62, 0.30, 'triangle', 0.12, 0.04);
  }

  function setMuted(next) {
    muted = Boolean(next);
  }

  function isMuted() {
    return muted;
  }

  root.SonicGauntletAudio = {
    resume: ensureCtx,
    setMuted,
    isMuted,
    playRing,
    playRingScatter,
    playEmerald,
    playSuperSonic,
    playUltimate,
    playUltimateExplosion,
    playAttack,
    playHit,
    playLightning,
    playHeal,
    playChestOpen,
    playLevelUp,
    playBossAlert,
    playHurt,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

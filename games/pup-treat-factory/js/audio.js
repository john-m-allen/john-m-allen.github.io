// Cheerful synthesized Web Audio crunch & factory upgrade chimes (100% offline)
(function (root) {
  let ctx = null;
  let muted = false;
  let unlocked = false;

  try {
    muted = localStorage.getItem('pup_treat_factory_muted') === '1';
  } catch {}

  function ensureCtx() {
    if (muted) return null;
    const hasActivation =
      unlocked ||
      (typeof navigator !== 'undefined' &&
        navigator.userActivation &&
        navigator.userActivation.isActive);
    if (!hasActivation) return null;
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlockFromGesture() {
    unlocked = true;
    return ensureCtx();
  }

  function isUnlocked() {
    return unlocked;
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

  const PUP_VOICES = {
    chase: { pitch: 540, rise: 1.48, double: true },
    marshall: { pitch: 440, rise: 1.55, double: true },
    skye: { pitch: 690, rise: 1.62, double: false },
    rubble: { pitch: 310, rise: 1.32, double: true },
    rocky: { pitch: 510, rise: 1.45, double: false },
    zuma: { pitch: 380, rise: 1.38, double: true },
  };

  function playPupVoice(pupId, specialKind, pitchJitter = 1) {
    playChomp(specialKind, pitchJitter);
    const v = PUP_VOICES[pupId] || PUP_VOICES.chase;
    const p = v.pitch * pitchJitter;
    tone(p, p * v.rise, 0.085, 'triangle', 0.14, 0.02);
    if (v.double) {
      tone(p * 1.12, p * v.rise * 1.12, 0.09, 'sine', 0.12, 0.11);
    }
  }

  function playPupIdleReaction(pupId, kind) {
    if (muted || !unlocked) return;
    const v = PUP_VOICES[pupId] || PUP_VOICES.chase;
    if (kind === 'yawn') {
      tone(v.pitch * 0.85, v.pitch * 1.05, 0.24, 'sine', 0.075, 0);
      tone(v.pitch * 1.05, v.pitch * 0.62, 0.42, 'sine', 0.085, 0.22);
    } else if (kind === 'giggle') {
      [0, 0.11, 0.22].forEach((delay, idx) => {
        const f = v.pitch * (1.05 + idx * 0.1);
        tone(f, f * 1.24, 0.085, 'triangle', 0.095, delay);
      });
    } else {
      [1.0, 1.125, 1.25].forEach((mult, idx) => {
        const f = v.pitch * 0.78 * mult;
        tone(f, f * 1.025, 0.16, 'sine', 0.08, idx * 0.15);
      });
    }
  }

  const HELPER_SOUNDS = {
    cali: () => {
      tone(760, 1080, 0.11, 'sine', 0.15, 0);
      tone(980, 720, 0.14, 'sine', 0.14, 0.09);
    },
    monkey: () => {
      [560, 720, 620, 840].forEach((n, i) => tone(n, n * 1.18, 0.07, 'triangle', 0.14, i * 0.055));
    },
    robo_dog: () => {
      tone(660, 1120, 0.07, 'square', 0.07, 0);
      tone(920, 1340, 0.09, 'triangle', 0.12, 0.07);
    },
    captain_turbot: () => {
      tone(240, 320, 0.16, 'triangle', 0.16, 0);
      tone(320, 420, 0.14, 'sine', 0.13, 0.1);
    },
    katie: () => {
      [659, 880, 1046].forEach((n, i) => tone(n, n * 1.04, 0.11, 'sine', 0.13, i * 0.05));
    },
    carlos: () => {
      [440, 587, 740].forEach((n, i) => tone(n, n * 1.1, 0.09, 'triangle', 0.14, i * 0.05));
    },
    princess: () => {
      [784, 988, 1175, 1568].forEach((n, i) => tone(n, n, 0.12, 'sine', 0.12, i * 0.045));
    },
    humdinger: () => {
      tone(320, 680, 0.11, 'sawtooth', 0.065, 0);
      tone(680, 260, 0.16, 'triangle', 0.13, 0.09);
    },
    ryder: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(n, n * 1.03, 0.1, 'triangle', 0.14, i * 0.05));
    },
  };

  function playHelperSillySound(helperId) {
    const fn = HELPER_SOUNDS[helperId];
    if (fn) fn();
    else playChomp('gold', 1.15);
  }

  const CONSOLE_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
  function playConsoleNote(btnIdx = 0) {
    const freq = CONSOLE_SCALE[Math.abs(Math.floor(btnIdx)) % CONSOLE_SCALE.length];
    tone(freq, freq * 1.015, 0.18, 'sine', 0.16, 0);
    tone(freq * 2, freq * 2, 0.1, 'triangle', 0.06, 0.01);
  }

  function playBalloonTap(popped = false, hits = 1) {
    if (popped) {
      tone(420, 980, 0.12, 'triangle', 0.18, 0);
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) =>
        tone(n, n * 1.04, 0.15, 'sine', 0.14, 0.06 + i * 0.045)
      );
    } else {
      const f = 360 + hits * 110;
      tone(f, f * 1.45, 0.12, 'sine', 0.17, 0);
    }
  }

  function playPartyStart() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((n, i) => {
      tone(n, n * 1.02, 0.18, 'triangle', 0.16, i * 0.06);
    });
  }

  function playUpgrade() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      tone(n, n * 1.03, 0.14, 'triangle', 0.16, idx * 0.06);
    });
  }

  function playWelcomeBack() {
    if (!unlocked) return;
    [440, 554.37, 659.25, 880].forEach((n, i) => {
      tone(n, n * 1.02, 0.18, 'sine', 0.15, i * 0.08);
    });
  }

  root.PupFactoryAudio = {
    isMuted,
    setMuted,
    unlockFromGesture,
    isUnlocked,
    playChomp,
    playPupVoice,
    playPupIdleReaction,
    playHelperSillySound,
    playConsoleNote,
    playBalloonTap,
    playPartyStart,
    playUpgrade,
    playWelcomeBack,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

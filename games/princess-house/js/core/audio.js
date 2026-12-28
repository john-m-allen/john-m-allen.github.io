/* Gentle Web Audio procedural music-box chimes & toddler-safe SFX (no voiceover, zero external MP3s). */
import { loadMuted, persistMuted } from './saveSystem.js';

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
const TV_CHANNEL_MELODIES = {
  pokemon: { notes: [523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33], stepMs: 680, type: 'sine', vol: 0.024 },
  paw_patrol: { notes: [587.33, 587.33, 739.99, 880.0, 783.99, 739.99, 659.25, 587.33], stepMs: 560, type: 'triangle', vol: 0.022 },
  animals: { notes: [493.88, 587.33, 659.25, 739.99, 659.25, 587.33, 523.25, 659.25], stepMs: 740, type: 'sine', vol: 0.024 },
  royal_dance: { notes: [659.25, 783.99, 987.77, 1046.5, 987.77, 783.99, 880.0, 1174.66], stepMs: 520, type: 'triangle', vol: 0.02 },
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = loadMuted();
    this.unlocked = false;
    this._musicTimer = null;
    this._noteIdx = 0;
    this._channelTimer = null;
    this._channelId = null;
    this._chNoteIdx = 0;
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    persistMuted(this.muted);
    if (this.muted) {
      this.stopAmbient();
      this.stopChannelMusic();
    } else if (this.unlocked) {
      if (this._channelId) {
        this.startChannelMusic(this._channelId);
      } else {
        this.startAmbient();
      }
    }
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _tone(freq, startOffset, duration, volume = 0.08, type = 'sine', endFreq = null) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  playTap() {
    this._tone(659.25, 0, 0.14, 0.075, 'triangle', 783.99);
  }

  playRoomChime() {
    this._tone(523.25, 0, 0.25, 0.06, 'sine');
    this._tone(659.25, 0.07, 0.28, 0.06, 'sine');
    this._tone(783.99, 0.14, 0.35, 0.065, 'triangle');
  }

  playSparkleTwirl() {
    const notes = [587.33, 739.99, 880.0, 1174.66, 1318.5];
    notes.forEach((f, i) => {
      this._tone(f, i * 0.055, 0.36, 0.055, 'sine');
    });
  }

  playAccessoryPop(equipped = true) {
    if (equipped) {
      this._tone(698.46, 0, 0.14, 0.07, 'triangle', 1046.5);
      this._tone(1046.5, 0.08, 0.22, 0.06, 'sine');
    } else {
      this._tone(659.25, 0, 0.15, 0.055, 'sine', 493.88);
    }
  }

  playTeaSip() {
    // Gentle soft bubbling sip
    this._tone(420, 0, 0.09, 0.055, 'sine', 640);
    this._tone(520, 0.11, 0.09, 0.055, 'sine', 780);
    this._tone(880, 0.24, 0.25, 0.06, 'triangle');
  }

  playMunch() {
    this._tone(340, 0, 0.07, 0.06, 'triangle', 460);
    this._tone(390, 0.1, 0.07, 0.06, 'triangle', 520);
    this._tone(783.99, 0.2, 0.24, 0.055, 'sine');
  }

  playWave() {
    this._tone(587.33, 0, 0.15, 0.06, 'sine', 783.99);
    this._tone(783.99, 0.11, 0.2, 0.06, 'sine', 987.77);
  }

  playLoveHeart() {
    this._tone(783.99, 0, 0.18, 0.06, 'sine');
    this._tone(1046.5, 0.07, 0.26, 0.065, 'triangle');
  }

  playCelebration() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    chord.forEach((f, i) => {
      this._tone(f, i * 0.065, 0.55, 0.065, i % 2 === 0 ? 'triangle' : 'sine');
    });
  }

  playIngredientSplash() {
    this._tone(360, 0, 0.08, 0.06, 'sine', 620);
    this._tone(540, 0.06, 0.14, 0.055, 'triangle', 840);
  }

  playOvenBake() {
    const rise = [440, 554.37, 659.25, 880, 1108.73];
    rise.forEach((f, i) => this._tone(f, i * 0.075, 0.34, 0.058, 'triangle'));
    this._tone(1318.5, 0.42, 0.48, 0.068, 'sine');
  }

  playSweetEasterEgg() {
    const sparkles = [783.99, 987.77, 1174.66, 1318.5, 1567.98, 1760];
    sparkles.forEach((f, i) => this._tone(f, i * 0.045, 0.42, 0.055, 'sine'));
  }

  playStickerFanfare() {
    this._tone(587.33, 0, 0.18, 0.065, 'triangle');
    this._tone(783.99, 0.08, 0.22, 0.065, 'triangle');
    this._tone(1046.5, 0.16, 0.42, 0.07, 'sine');
  }

  playGentleWiggle() {
    // Soft wooden marimba wobble — never harsh or buzzer-like for a 2-year-old
    this._tone(392, 0, 0.12, 0.045, 'sine', 349.23);
    this._tone(349.23, 0.1, 0.14, 0.04, 'sine', 392);
  }

  playChannelClick() {
    this._tone(587.33, 0, 0.09, 0.06, 'triangle', 880);
    this._tone(880, 0.06, 0.14, 0.055, 'sine');
  }

  playApplause() {
    const sparkle = [659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98];
    sparkle.forEach((f, i) => this._tone(f, i * 0.05, 0.38, 0.058, i % 2 === 0 ? 'triangle' : 'sine'));
  }

  playShinyChime() {
    const shimmer = [1046.5, 1318.5, 1567.98, 2093.0];
    shimmer.forEach((f, i) => this._tone(f, i * 0.06, 0.45, 0.052, 'sine'));
  }

  playWaterDrop() {
    this._tone(420, 0, 0.08, 0.055, 'sine', 780);
    this._tone(540, 0.06, 0.09, 0.05, 'sine', 960);
    this._tone(680, 0.13, 0.1, 0.045, 'triangle', 1080);
  }

  playBloomChime() {
    const chord = [587.33, 739.99, 880.0, 1174.66];
    chord.forEach((f, i) => this._tone(f, i * 0.055, 0.4, 0.055, 'sine'));
  }

  playBallBounce() {
    this._tone(240, 0, 0.12, 0.068, 'sine', 380);
    this._tone(310, 0.14, 0.09, 0.042, 'sine', 420);
  }

  playBubblePop() {
    this._tone(680, 0, 0.055, 0.06, 'sine', 1240);
    this._tone(980, 0.025, 0.045, 0.04, 'triangle', 1480);
  }

  playBrushStroke() {
    this._tone(523.25 + Math.random() * 140, 0, 0.06, 0.028, 'sine', 660);
  }

  playHangArt() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone(f, i * 0.065, 0.36, 0.06, 'triangle'));
  }

  startChannelMusic(channelId) {
    this._channelId = channelId;
    this.stopAmbient();
    if (this._channelTimer) {
      window.clearInterval(this._channelTimer);
      this._channelTimer = null;
    }
    if (this.muted || !this.ctx) return;
    const cfg = TV_CHANNEL_MELODIES[channelId] || TV_CHANNEL_MELODIES.pokemon;
    this._chNoteIdx = 0;
    this._channelTimer = window.setInterval(() => {
      if (this.muted || document.hidden || !this.ctx || this.ctx.state !== 'running') return;
      const freq = cfg.notes[this._chNoteIdx % cfg.notes.length];
      this._chNoteIdx += 1;
      this._tone(freq, 0, cfg.stepMs / 1000 * 0.92, cfg.vol, cfg.type);
    }, cfg.stepMs);
  }

  stopChannelMusic({ resumeAmbient = false } = {}) {
    if (this._channelTimer) {
      window.clearInterval(this._channelTimer);
      this._channelTimer = null;
    }
    if (!resumeAmbient) return;
    this._channelId = null;
    if (!this.muted && this.unlocked) this.startAmbient();
  }

  startAmbient() {
    if (this.muted || this._musicTimer || !this.ctx) return;
    // Ultra-gentle music-box arpeggio every 1.4s
    const pattern = [0, 2, 4, 3, 1, 2, 5, 4];
    this._musicTimer = window.setInterval(() => {
      if (this.muted || document.hidden || !this.ctx || this.ctx.state !== 'running') return;
      const idx = pattern[this._noteIdx % pattern.length];
      this._noteIdx += 1;
      const freq = PENTATONIC[idx % PENTATONIC.length];
      this._tone(freq, 0, 0.9, 0.022, 'sine');
    }, 1450);
  }

  stopAmbient() {
    if (this._musicTimer) {
      window.clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
  }

  dispose() {
    this.stopAmbient();
    this.stopChannelMusic();
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}

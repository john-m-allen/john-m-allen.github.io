// Sonic Gauntlet — Main Application Controller, Touch Joystick, Persistent Meta & PWA Shell
(function (root) {
  const Rules = root.SonicGauntletRules;
  const Audio = root.SonicGauntletAudio;
  const SceneApi = root.SonicGauntletScene;
  if (!Rules || !SceneApi) return;

  const el = {
    body: document.body,
    playStage: document.getElementById('play-stage'),
    dungeonCanvas: document.getElementById('dungeon-canvas'),
    popupLayer: document.getElementById('popup-layer'),
    joystickRing: document.getElementById('joystick-ring'),
    joystickKnob: document.getElementById('joystick-knob'),
    offlineBanner: document.getElementById('offline-banner'),
    gameHud: document.getElementById('game-hud'),
    hudHeroName: document.getElementById('hud-hero-name'),
    hudHeroLevel: document.getElementById('hud-hero-level'),
    hudHpGhost: document.getElementById('hud-hp-ghost'),
    hudHpFill: document.getElementById('hud-hp-fill'),
    hudHpText: document.getElementById('hud-hp-text'),
    hudXpFill: document.getElementById('hud-xp-fill'),
    hudStatsStrip: document.getElementById('hud-stats-strip'),
    hudZoneName: document.getElementById('hud-zone-name'),
    hudFloorLabel: document.getElementById('hud-floor-label'),
    bossHud: document.getElementById('boss-hud'),
    bossHudName: document.getElementById('boss-hud-name'),
    bossHudHp: document.getElementById('boss-hud-hp'),
    bossBarFill: document.getElementById('boss-bar-fill'),
    portalHint: document.getElementById('portal-hint'),
    enrageBadge: document.getElementById('enrage-badge'),
    slowBadge: document.getElementById('slow-badge'),
    enemyArrow: document.getElementById('enemy-arrow'),
    enemyArrowDist: document.getElementById('enemy-arrow-dist'),
    portalArrow: document.getElementById('portal-arrow'),
    portalArrowDist: document.getElementById('portal-arrow-dist'),
    emeraldArrowsLayer: document.getElementById('emerald-arrows-layer'),
    emeraldRadarModal: document.getElementById('emerald-radar-modal'),
    chaoHelpModal: document.getElementById('chao-help-modal'),
    hudRingsVal: document.getElementById('hud-rings-val'),
    hudRingDmg: document.getElementById('hud-ring-dmg'),
    hudEmeraldStrip: document.getElementById('hud-emerald-strip'),
    hudEmeraldPips: document.getElementById('hud-emerald-pips'),
    hudSuperBadge: document.getElementById('hud-super-badge'),
    hudBuffs: document.getElementById('hud-buffs'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause'),
    btnInstallHud: document.getElementById('btn-install-hud'),
    btnUltimate: document.getElementById('btn-ultimate'),
    ultBtnLabel: document.getElementById('ult-btn-label'),
    ultBanner: document.getElementById('ult-banner'),
    ultBannerText: document.getElementById('ult-banner-text'),
    levelUpFlash: document.getElementById('level-up-flash'),
    levelUpBanner: document.getElementById('level-up-banner'),
    levelUpNum: document.getElementById('level-up-num'),
    titleScreen: document.getElementById('title-screen'),
    previewCanvas: document.getElementById('preview-canvas'),
    showcaseLevel: document.getElementById('showcase-level'),
    showcaseName: document.getElementById('showcase-name'),
    showcaseRole: document.getElementById('showcase-role'),
    showcasePerk: document.getElementById('showcase-perk'),
    showcaseNumStats: document.getElementById('showcase-num-stats'),
    statSpeed: document.getElementById('stat-speed'),
    statPower: document.getElementById('stat-power'),
    statRange: document.getElementById('stat-range'),
    statTough: document.getElementById('stat-tough'),
    heroGrid: document.getElementById('hero-grid'),
    zoneGrid: document.getElementById('zone-grid'),
    btnStart: document.getElementById('btn-start'),
    btnInstallTitle: document.getElementById('btn-install-title'),
    upgradeModal: document.getElementById('upgrade-modal'),
    upgradeCards: document.getElementById('upgrade-cards'),
    pauseModal: document.getElementById('pause-modal'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnToMenu: document.getElementById('btn-to-menu'),
    gameoverModal: document.getElementById('gameover-modal'),
    gameoverTitle: document.getElementById('gameover-title'),
    sumFloor: document.getElementById('sum-floor'),
    sumRings: document.getElementById('sum-rings'),
    sumLevel: document.getElementById('sum-level'),
    sumEndlessStats: document.getElementById('sum-endless-stats'),
    sumEnemies: document.getElementById('sum-enemies'),
    sumBosses: document.getElementById('sum-bosses'),
    sumDamage: document.getElementById('sum-damage'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnGameoverMenu: document.getElementById('btn-gameover-menu'),
    installModal: document.getElementById('install-modal'),
    btnCloseInstall: document.getElementById('btn-close-install'),
  };

  let metaSave = Rules.loadMetaSavePure();
  let selectedHeroId = metaSave.selectedHeroId || 'sonic';
  let selectedStartZone = 1;
  let runState = null;
  let screenState = 'title'; // 'title' | 'playing' | 'dying' | 'upgrade' | 'paused' | 'gameover'

  let webglFallback = false;
  const noopShowcase = { setHero: () => {}, setVisible: () => {}, resize: () => {} };
  const noopDungeon = {
    isSoftwareGl: false,
    sync: () => {},
    renderFrame: () => {},
    scheduleNext: (cb) => requestAnimationFrame(cb),
    resize: () => {},
    getProjectileCullBounds: () => ({ minDx: -20, maxDx: 20, minDz: -16, maxDz: 13 }),
    getEnemyArrow: () => ({ visible: false, angleRad: 0, dist: 0 }),
    getPortalArrow: () => ({ visible: false, angleRad: 0, dist: 0 }),
    getEmeraldArrows: () => [],
    getChaoHelpScreen: () => ({ visible: false, x: 0, y: 0 }),
    getCameraPos: () => ({ x: 0, y: 27, z: 22 }),
  };

  let showcase = noopShowcase;
  try {
    showcase = SceneApi.createHeroShowcase(el.previewCanvas);
  } catch (err) {
    webglFallback = true;
    console.warn('Hero showcase WebGL init failed:', err);
  }

  let dungeonScene = noopDungeon;
  try {
    dungeonScene = SceneApi.createDungeonScene(el.dungeonCanvas, el.popupLayer);
  } catch (err) {
    webglFallback = true;
    console.warn('Dungeon WebGL init failed:', err);
  }

  // Unified Input State (WASD / Arrow Keys + Touch/Pointer Anywhere Drag Joystick)
  const keysHeld = new Set();
  const dragStick = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dz: 0,
  };

  function getUpgradeIconSvg(iconId, size) {
    const s = size || 56;
    switch (iconId) {
      case 'fire':
        // Chaotic flaming red glove with golden/orange tongues of fire & embers
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <defs>
            <linearGradient id="sg-fire-outer" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stop-color="#dc2626"/>
              <stop offset="55%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#fef08a"/>
            </linearGradient>
            <linearGradient id="sg-glove-red" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#ef4444"/>
              <stop offset="65%" stop-color="#b91c1c"/>
              <stop offset="100%" stop-color="#7f1d1d"/>
            </linearGradient>
          </defs>
          <path fill="url(#sg-fire-outer)" stroke="#7c2d12" stroke-width="2" stroke-linejoin="round" d="M32 3c4 7 11 9 9 18 5-3 8-8 9-11 6 10 8 20 2 30-4 7-11 12-20 12S14 48 11 39C7 29 10 18 17 11c0 5 2 8 5 9-1-8 3-13 10-17z"/>
          <path fill="#fde047" d="M31 12c3 5 6 8 5 14 3-2 5-5 6-8 4 7 4 14 0 21-3 5-7 7-12 7s-10-3-11-9c-1-6 1-12 5-16 0 3 2 5 4 5 0-5 1-10 3-14z"/>
          <path fill="url(#sg-glove-red)" stroke="#450a0a" stroke-width="2.2" stroke-linejoin="round" d="M22 41c-4-2-6-6-5-11 1-4 4-6 8-6 1-3 4-4 7-3 2-2 6-2 8 1 4 0 7 3 6 8l-2 10-4 4H25l-3-3z"/>
          <path fill="#f8fafc" stroke="#334155" stroke-width="2" d="M22 43h21l2 9c-5 4-19 4-25 0l2-9z"/>
          <path fill="#fb923c" d="M22 31l19-1" stroke="#fecaca" stroke-width="2" stroke-linecap="round"/>
          <circle cx="13" cy="14" r="2.4" fill="#fde047"/>
          <circle cx="52" cy="17" r="2.8" fill="#fb923c"/>
          <circle cx="48" cy="7" r="1.9" fill="#fef08a"/>
        </svg>`;
      case 'lightning':
        // Crackling electric coil orb with jagged cyan & white lightning bolts
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <defs>
            <radialGradient id="sg-volt-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#f0f9ff"/>
              <stop offset="45%" stop-color="#38bdf8"/>
              <stop offset="100%" stop-color="#0369a1"/>
            </radialGradient>
          </defs>
          <path fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M8 20l10-6 4 9 8-4M56 18l-11-5-3 9-8-3M9 46l11 4 4-9 8 3M55 47l-10 5-5-9-7 4"/>
          <path fill="none" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M8 20l10-6 4 9 8-4M56 18l-11-5-3 9-8-3M9 46l11 4 4-9 8 3M55 47l-10 5-5-9-7 4"/>
          <circle cx="32" cy="32" r="17" fill="url(#sg-volt-core)" stroke="#082f49" stroke-width="2.6"/>
          <ellipse cx="32" cy="32" rx="16" ry="7" fill="none" stroke="#bae6fd" stroke-width="2" transform="rotate(-28 32 32)"/>
          <polygon fill="#fef08a" stroke="#0c4a6e" stroke-width="2" stroke-linejoin="round" points="35,12 20,34 30,34 27,52 44,29 34,29"/>
          <circle cx="14" cy="32" r="2.5" fill="#7dd3fc"/>
          <circle cx="51" cy="32" r="2.5" fill="#7dd3fc"/>
        </svg>`;
      case 'boots':
        // Winged Sonic-style red speed boot with golden buckle & speed lines
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <path fill="none" stroke="#60a5fa" stroke-width="3.5" stroke-linecap="round" d="M5 24h13M3 34h16M7 44h12"/>
          <path fill="#f8fafc" stroke="#1e3a8a" stroke-width="2.2" stroke-linejoin="round" d="M26 24L13 11c5 1 11 2 16 6l-5-10c6 3 11 8 14 14l-12 3z"/>
          <path fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5" d="M18 16l9 6M28 11l6 9"/>
          <path fill="#dc2626" stroke="#450a0a" stroke-width="2.6" stroke-linejoin="round" d="M23 25h17l3 13 13 4c4 1 5 6 2 8H19l4-25z"/>
          <rect x="20" y="45" width="38" height="7" rx="3" fill="#e2e8f0" stroke="#334155" stroke-width="2.2"/>
          <path fill="#f8fafc" stroke="#7f1d1d" stroke-width="1.8" d="M28 36l17 2-2 6-16-2z"/>
          <rect x="33" y="34" width="8" height="9" rx="1.5" fill="#facc15" stroke="#713f12" stroke-width="1.8"/>
          <rect x="22" y="21" width="20" height="7" rx="3" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>
        </svg>`;
      case 'power':
        // Radiant crimson Chaos Emerald with star flares
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <defs>
            <linearGradient id="sg-em-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fca5a5"/>
              <stop offset="45%" stop-color="#ef4444"/>
              <stop offset="100%" stop-color="#7f1d1d"/>
            </linearGradient>
          </defs>
          <path fill="#fef08a" d="M32 2l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z"/>
          <path fill="#fb923c" d="M52 16l1.8 4.5 4.5 1.8-4.5 1.8-1.8 4.5-1.8-4.5-4.5-1.8 4.5-1.8z"/>
          <polygon fill="url(#sg-em-body)" stroke="#450a0a" stroke-width="2.6" stroke-linejoin="round" points="21,17 43,17 55,31 32,57 9,31"/>
          <polygon fill="#fecaca" opacity="0.82" points="21,17 32,17 25,31 9,31"/>
          <polygon fill="#f87171" points="32,17 43,17 55,31 39,31"/>
          <polygon fill="#b91c1c" points="25,31 39,31 32,57"/>
          <polygon fill="#fee2e2" points="25,31 32,19 39,31"/>
          <path fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" d="M23 22l-7 7"/>
        </svg>`;
      case 'heal':
        // Glowing green winged heart with crisp white cross & sparkles
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <path fill="#ecfdf5" stroke="#065f46" stroke-width="2" stroke-linejoin="round" d="M18 33L5 22c6-1 11 1 15 4L10 15c7 1 12 5 15 10zM46 33l13-11c-6-1-11 1-15 4l10-11c-7 1-12 5-15 10z"/>
          <path fill="#22c55e" stroke="#052e16" stroke-width="2.6" stroke-linejoin="round" d="M32 54C19 44 12 36 12 27c0-6.5 5-11 11-11 4 0 7.2 2.2 9 5.5C33.8 18.2 37 16 41 16c6 0 11 4.5 11 11 0 9-7 17-20 27z"/>
          <path fill="#86efac" opacity="0.6" d="M17 26c0-4 3-7 6-7 2 0 3 .8 4 2-4 1-6 4-6 8-2-1-4-2-4-3z"/>
          <path fill="#ffffff" stroke="#065f46" stroke-width="1.6" d="M28 24h8v7h7v8h-7v7h-8v-7h-7v-8h7z"/>
          <circle cx="15" cy="46" r="2.6" fill="#fef08a"/>
          <circle cx="50" cy="45" r="2.2" fill="#86efac"/>
        </svg>`;
      case 'shield':
        // Armored golden ring shield with glowing energy core
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <defs>
            <linearGradient id="sg-sh-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="50%" stop-color="#eab308"/>
              <stop offset="100%" stop-color="#a16207"/>
            </linearGradient>
          </defs>
          <path fill="url(#sg-sh-gold)" stroke="#422006" stroke-width="2.8" stroke-linejoin="round" d="M32 6L10 14v18c0 14 10 23 22 27 12-4 22-13 22-27V14L32 6z"/>
          <path fill="#1e293b" stroke="#fef9c3" stroke-width="2" d="M32 13L17 19v13c0 10 6.5 16.5 15 20 8.5-3.5 15-10 15-20V19L32 13z"/>
          <circle cx="32" cy="31" r="10.5" fill="none" stroke="#facc15" stroke-width="4.5"/>
          <circle cx="32" cy="31" r="4.5" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.5"/>
          <path fill="none" stroke="#fef9c3" stroke-width="2" stroke-linecap="round" d="M22 20l4 2M42 20l-4 2"/>
        </svg>`;
      case 'luck':
        // Golden horseshoe magnet pulling sparkling mini gold rings
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <path fill="none" stroke="#c084fc" stroke-width="2.5" stroke-dasharray="4 4" d="M16 40l16 14 16-14"/>
          <path fill="#eab308" stroke="#422006" stroke-width="2.6" stroke-linejoin="round" d="M14 12h11v20c0 5 3 8 7 8s7-3 7-8V12h11v20c0 12-7.5 20-18 20S14 44 14 32V12z"/>
          <rect x="13" y="10" width="13" height="8" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="2.2"/>
          <rect x="38" y="10" width="13" height="8" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="2.2"/>
          <circle cx="24" cy="24" r="5" fill="none" stroke="#facc15" stroke-width="3"/>
          <circle cx="40" cy="24" r="5" fill="none" stroke="#facc15" stroke-width="3"/>
          <circle cx="32" cy="14" r="6" fill="none" stroke="#fef08a" stroke-width="3.2"/>
          <path fill="#e879f9" d="M32 45l1.8 4 4 1.8-4 1.8-1.8 4-1.8-4-4-1.8 4-1.8z"/>
        </svg>`;
      case 'heart':
        // Ruby-pink heart wrapped inside a glowing golden ring with pulse waves
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="none" stroke="#facc15" stroke-width="5"/>
          <circle cx="32" cy="32" r="24" fill="none" stroke="#fef9c3" stroke-width="1.8" stroke-dasharray="14 22"/>
          <path fill="#ec4899" stroke="#500724" stroke-width="2.5" stroke-linejoin="round" d="M32 49C21 41 15 34 15 26.5c0-5.2 4-9 8.8-9 3.4 0 6.2 1.8 8.2 4.6 2-2.8 4.8-4.6 8.2-4.6 4.8 0 8.8 3.8 8.8 9C49 34 43 41 32 49z"/>
          <path fill="#fbcfe8" opacity="0.85" d="M21 25c0-2.8 2-4.8 4.5-4.8 1.2 0 2.3.5 3 1.3-2.5.8-4.3 2.5-4.8 5.2-1.5-.3-2.7-1-2.7-1.7z"/>
          <path fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M19 32h7l3-7 5 13 3-6h8"/>
        </svg>`;
      case 'chao':
        // Cute floating blue Chao buddy with golden floating emotion ball & tiny wings
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <circle cx="32" cy="11" r="6" fill="#fde047" stroke="#854d0e" stroke-width="2.2"/>
          <circle cx="30" cy="9.5" r="2" fill="#fef9c3"/>
          <path fill="#e0f2fe" stroke="#0369a1" stroke-width="2" d="M17 36c-6-3-9 2-7 8 4 0 7-2 9-4zM47 36c6-3 9 2 7 8-4 0-7-2-9-4z"/>
          <ellipse cx="32" cy="44" rx="11" ry="12" fill="#38bdf8" stroke="#0c4a6e" stroke-width="2.4"/>
          <ellipse cx="32" cy="45" rx="6.5" ry="7.5" fill="#e0f2fe"/>
          <circle cx="32" cy="30" r="14.5" fill="#38bdf8" stroke="#0c4a6e" stroke-width="2.6"/>
          <ellipse cx="26.5" cy="29.5" rx="2.8" ry="3.8" fill="#0f172a"/>
          <ellipse cx="37.5" cy="29.5" rx="2.8" ry="3.8" fill="#0f172a"/>
          <circle cx="25.8" cy="28" r="1.2" fill="#ffffff"/>
          <circle cx="36.8" cy="28" r="1.2" fill="#ffffff"/>
          <ellipse cx="22.5" cy="33.5" rx="2.2" ry="1.2" fill="#f472b6" opacity="0.75"/>
          <ellipse cx="41.5" cy="33.5" rx="2.2" ry="1.2" fill="#f472b6" opacity="0.75"/>
          <path fill="none" stroke="#0c4a6e" stroke-width="2.2" stroke-linecap="round" d="M29 34.5q3 2.5 6 0"/>
          <ellipse cx="24" cy="54" rx="4.5" ry="2.8" fill="#facc15" stroke="#854d0e" stroke-width="1.8"/>
          <ellipse cx="40" cy="54" rx="4.5" ry="2.8" fill="#facc15" stroke="#854d0e" stroke-width="1.8"/>
        </svg>`;
      case 'big':
        // Big the Cat friendly purple giant with yellow eyes, belt & fishing lure
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <polygon fill="#7e22ce" stroke="#3b0764" stroke-width="2.4" stroke-linejoin="round" points="14,26 11,8 26,18"/>
          <polygon fill="#7e22ce" stroke="#3b0764" stroke-width="2.4" stroke-linejoin="round" points="50,26 53,8 38,18"/>
          <polygon fill="#d8b4fe" points="15,22 14,12 23,18"/>
          <polygon fill="#d8b4fe" points="49,22 50,12 41,18"/>
          <ellipse cx="32" cy="35" rx="22" ry="20" fill="#9333ea" stroke="#3b0764" stroke-width="2.8"/>
          <path fill="#a855f7" d="M18 39c0-5 6-8 14-8s14 3 14 8c0 8-6 14-14 14s-14-6-14-14z"/>
          <path fill="#f8fafc" stroke="#3b0764" stroke-width="1.8" d="M18 34c2-1 5 0 6 3-3 1-5 0-6-3zM46 34c-2-1-5 0-6 3 3 1 5 0 6-3z"/>
          <ellipse cx="24" cy="28" rx="4.5" ry="5" fill="#fde047" stroke="#3b0764" stroke-width="2"/>
          <ellipse cx="40" cy="28" rx="4.5" ry="5" fill="#fde047" stroke="#3b0764" stroke-width="2"/>
          <circle cx="24" cy="29" r="2" fill="#0f172a"/>
          <circle cx="40" cy="29" r="2" fill="#0f172a"/>
          <polygon fill="#4c1d95" points="29,34 35,34 32,38"/>
          <path fill="none" stroke="#3b0764" stroke-width="2.4" stroke-linecap="round" d="M23 41q9 6 18 0"/>
          <line x1="54" y1="12" x2="57" y2="44" stroke="#78350f" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="57" cy="48" r="5" fill="#ef4444" stroke="#450a0a" stroke-width="1.8"/>
          <path fill="#f8fafc" d="M52 48h10a5 5 0 01-10 0z"/>
        </svg>`;
      case 'frenzy':
        // Cyan speed swirl potion bottle
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <rect x="25" y="9" width="14" height="9" rx="2" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.4"/>
          <path fill="#06b6d4" stroke="#083344" stroke-width="2.6" d="M26 18h12v10l12 19a7 7 0 01-6 10H20a7 7 0 01-6-10l12-19V18z"/>
          <polygon fill="#fef08a" points="35,29 25,43 32,43 30,53 41,38 33,38"/>
        </svg>`;
      case 'power_potion':
        // Orange chaos power potion bottle
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">
          <rect x="25" y="9" width="14" height="9" rx="2" fill="#fef08a" stroke="#7c2d12" stroke-width="2.4"/>
          <path fill="#f97316" stroke="#431407" stroke-width="2.6" d="M26 18h12v10l12 19a7 7 0 01-6 10H20a7 7 0 01-6-10l12-19V18z"/>
          <polygon fill="#fef08a" stroke="#7c2d12" stroke-width="1.6" points="32,30 39,38 36,50 28,50 25,38"/>
        </svg>`;
      default:
        return `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true"><polygon fill="#facc15" stroke="#713f12" stroke-width="2.6" points="32,6 56,24 47,56 17,56 8,24"/></svg>`;
    }
  }

  function getUiIconSvg(name, size = 14) {
    switch (name) {
      case 'star':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><polygon points="12,2 15,9 22,9 16,14 18,21 12,17 6,21 8,14 2,9 9,9" fill="#facc15"/></svg>`;
      case 'crown':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><path d="M3 18l-1-9 5.5 4L12 5l4.5 8L22 9l-1 9H3z" fill="#facc15" stroke="#92400e" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
      case 'lock':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="#94a3b8"/><path d="M8 10V7a4 4 0 018 0v3" fill="none" stroke="#cbd5e1" stroke-width="2.2"/></svg>`;
      case 'flame':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><path d="M12 2c2 4 6 6 6 11a6 6 0 11-12 0c0-3 2-5 3-7 0 2 1 3 2 3-1-2 0-5 1-7z" fill="#f97316"/><path d="M12 10c1 2 3 3 3 5.5a3 3 0 11-6 0c0-1.5 1-2.5 3-5.5z" fill="#fde047"/></svg>`;
      case 'ring':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#facc15" stroke-width="3.6"/></svg>`;
      case 'snow':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22" stroke="#38bdf8" stroke-width="2.2"/><line x1="2" y1="12" x2="22" y2="12" stroke="#38bdf8" stroke-width="2.2"/><line x1="5" y1="5" x2="19" y2="19" stroke="#bae6fd" stroke-width="1.8"/><line x1="19" y1="5" x2="5" y2="19" stroke="#bae6fd" stroke-width="1.8"/></svg>`;
      case 'infinity':
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="ui-svg-inline" aria-hidden="true"><path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z" fill="none" stroke="#facc15" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      default:
        return '';
    }
  }

  function clearInputs() {
    keysHeld.clear();
    dragStick.active = false;
    dragStick.pointerId = null;
    dragStick.dx = 0;
    dragStick.dz = 0;
    if (el.joystickRing) el.joystickRing.classList.add('hidden');
  }

  function renderTitleRoster() {
    metaSave = Rules.loadMetaSavePure();
    if (!Rules.HEROES.some((h) => h.id === selectedHeroId)) selectedHeroId = 'sonic';
    const endlessZoneNum = Rules.ENDLESS_ZONE_NUM || 9;
    const maxZone = Rules.getMaxUnlockedStartZonePure(metaSave);
    if (selectedStartZone !== endlessZoneNum && selectedStartZone > maxZone) {
      selectedStartZone = maxZone;
    }
    const isEndlessSelected = selectedStartZone === endlessZoneNum;

    // Hero Grid
    el.heroGrid.innerHTML = '';
    for (const h of Rules.HEROES) {
      const saved = metaSave.heroes[h.id] || { level: 1 };
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hero-tile' + (h.id === selectedHeroId ? ' is-selected' : '');
      btn.setAttribute('data-hero-id', h.id);
      btn.setAttribute('data-testid', `hero-card-${h.id}`);
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(h.id === selectedHeroId));
      btn.innerHTML = `
        <div class="hero-tile-top">
          <span class="hero-swatch" style="background:${h.color}"></span>
          <span class="hero-tile-lv tabular-nums">Lv. ${saved.level}</span>
        </div>
        <span class="hero-tile-name">${h.name}</span>
      `;
      btn.addEventListener('click', () => {
        selectedHeroId = h.id;
        metaSave.selectedHeroId = h.id;
        Rules.saveMetaSavePure(metaSave);
        renderTitleRoster();
      });
      el.heroGrid.appendChild(btn);
    }

    // Selected Hero Showcase Meta + Live Numeric Stats (Lv. 1 Base Stats when Endless Mode selected!)
    const hero = Rules.getHeroById(selectedHeroId);
    const heroMeta = metaSave.heroes[hero.id] || { level: 1 };
    const displayLv = isEndlessSelected ? 1 : heroMeta.level;
    const heroStats = Rules.getHeroEffectiveStatsPure(hero.id, displayLv, null);
    el.showcaseName.textContent = hero.name;
    if (isEndlessSelected) {
      el.showcaseRole.textContent = 'BASE STATS';
      el.showcaseRole.className = 'showcase-base-tag';
      el.showcaseLevel.innerHTML = `${getUiIconSvg('infinity', 14)} <span>Lv. 1</span>`;
    } else {
      el.showcaseRole.textContent = '';
      el.showcaseRole.className = 'showcase-role hidden';
      el.showcaseLevel.innerHTML = `${getUiIconSvg('star', 14)} <span>Lv. ${heroMeta.level}</span>`;
    }
    el.showcasePerk.textContent = '';
    el.statSpeed.style.width = `${hero.speedRating * 20}%`;
    el.statPower.style.width = `${hero.powerRating * 20}%`;
    el.statRange.style.width = `${hero.rangeRating * 20}%`;
    el.statTough.style.width = `${hero.toughRating * 20}%`;
    if (el.showcaseNumStats) {
      el.showcaseNumStats.classList.toggle('is-base-mode', isEndlessSelected);
      const armPct = Math.round((heroStats.damageReduction || 0) * 100);
      el.showcaseNumStats.innerHTML = `
        <div class="showcase-stat-cell is-hp"><span class="showcase-stat-k">HP</span><span class="showcase-stat-v">${Math.round(heroStats.maxHp)}</span></div>
        <div class="showcase-stat-cell is-dmg"><span class="showcase-stat-k">DMG</span><span class="showcase-stat-v">${Math.round(heroStats.atkDmg)}</span></div>
        <div class="showcase-stat-cell is-spd"><span class="showcase-stat-k">SPD</span><span class="showcase-stat-v">${heroStats.walkSpeed.toFixed(1)}</span></div>
        <div class="showcase-stat-cell is-rng"><span class="showcase-stat-k">RNG</span><span class="showcase-stat-v">${heroStats.attackRange.toFixed(1)}</span></div>
        <div class="showcase-stat-cell is-arm"><span class="showcase-stat-k">ARM</span><span class="showcase-stat-v">${armPct}%</span></div>
      `;
    }
    showcase.setHero(hero.id);

    // Starting Zone Checkpoint Picker with Level Names, Custom SVGs & Endless Mode
    el.zoneGrid.innerHTML = '';
    const displayCount = Math.max(4, Math.min(8, maxZone + 1));
    for (let zNum = 1; zNum <= displayCount; zNum++) {
      const info = Rules.getZoneAndTierForStartIndex(zNum);
      const locked = zNum > maxZone;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-btn' + (zNum === selectedStartZone ? ' is-selected' : '') + (info.chaosTier > 0 ? ' is-hard' : '');
      btn.disabled = locked;
      btn.setAttribute('data-zone-num', String(zNum));
      btn.setAttribute('data-testid', `zone-btn-${zNum}`);
      const zoneName = (info.zone && info.zone.name) || `Zone ${zNum}`;
      const hardTag = info.chaosTier > 0 ? `<span class="zone-hard-badge">${getUiIconSvg('flame', 11)} HARD</span>` : '';
      const recLv = info.recommendedLevel || 1;
      btn.innerHTML = `
        <div class="zone-btn-top">
          <strong>${zNum}. ${zoneName}</strong>
          ${hardTag}
        </div>
        <span class="zone-btn-meta">${locked ? `${getUiIconSvg('lock', 12)} Rec Lv. ${recLv}` : `Rec Lv. ${recLv} | ${getUiIconSvg('crown', 12)} 5 Bosses`}</span>
      `;
      btn.addEventListener('click', () => {
        if (!locked) {
          selectedStartZone = zNum;
          renderTitleRoster();
        }
      });
      el.zoneGrid.appendChild(btn);
    }

    // Always-unlocked Endless Mode Card
    const endlessBtn = document.createElement('button');
    endlessBtn.type = 'button';
    endlessBtn.className = 'zone-btn is-endless' + (isEndlessSelected ? ' is-selected' : '');
    endlessBtn.setAttribute('data-zone-num', String(endlessZoneNum));
    endlessBtn.setAttribute('data-testid', 'zone-btn-endless');
    endlessBtn.innerHTML = `
      <div class="zone-btn-top">
        <strong>${getUiIconSvg('infinity', 13)} Endless Mode</strong>
        <span class="zone-endless-badge">BASE LV 1</span>
      </div>
      <span class="zone-btn-meta">Rotating Waves | ${getUiIconSvg('crown', 12)} All Bosses</span>
    `;
    endlessBtn.addEventListener('click', () => {
      selectedStartZone = endlessZoneNum;
      renderTitleRoster();
    });
    el.zoneGrid.appendChild(endlessBtn);
  }

  function syncBodyState(next) {
    screenState = next;
    el.body.dataset.state = next;
    el.titleScreen.classList.toggle('hidden', next !== 'title');
    el.gameHud.classList.toggle('hidden', next === 'title');
    el.upgradeModal.classList.toggle('hidden', next !== 'upgrade');
    el.pauseModal.classList.toggle('hidden', next !== 'paused');
    el.gameoverModal.classList.toggle('hidden', next !== 'gameover');
    showcase.setVisible(next === 'title');
  }

  function startRun(heroIdOverride, zoneOverride) {
    if (Audio) Audio.resume();
    clearInputs();
    if (document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
    const hId = heroIdOverride || selectedHeroId;
    const zNum = zoneOverride || selectedStartZone;
    metaSave = Rules.loadMetaSavePure();
    runState = Rules.createRunStatePure(metaSave, hId, zNum, Date.now());
    syncBodyState('playing');
    updateHud();
  }

  function renderUpgradeModal() {
    if (!runState || !runState.pendingUpgradeChoices) return;
    el.upgradeCards.innerHTML = '';
    for (const ch of runState.pendingUpgradeChoices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upgrade-card-btn';
      btn.style.borderColor = ch.rarityColor;
      btn.style.setProperty('--card-glow', ch.rarityColor);
      btn.style.animationDelay = `${runState.pendingUpgradeChoices.indexOf(ch) * 90}ms`;
      btn.setAttribute('data-testid', `upgrade-card-${ch.upgradeId}`);
      btn.innerHTML = `
        <div class="upgrade-icon-wrap" style="background:${ch.color}28;border-color:${ch.color}">${getUpgradeIconSvg(ch.icon, 68)}</div>
        <div class="upgrade-card-copy">
          <div class="upgrade-rarity" style="color:${ch.rarityColor}">${ch.rarityLabel || 'Upgrade'} · Rank ${ch.currentStacks + 1}</div>
          <strong>${ch.name}</strong>
          <p class="upgrade-desc">${ch.desc || ''}</p>
        </div>
      `;
      btn.addEventListener('click', () => {
        if (!runState || runState.status !== 'upgrade') return;
        Rules.applyUpgradeChoicePure(runState, ch);
        if (Audio) Audio.playRing();
        syncBodyState('playing');
        updateHud();
      });
      el.upgradeCards.appendChild(btn);
    }
  }

  function updateHud() {
    if (!runState) return;
    const hero = Rules.getHeroById(runState.heroId);
    el.hudHeroName.textContent = hero.name;
    el.hudHeroLevel.textContent = `Lv. ${runState.heroLevel}`;

    const hpPct = Math.max(0, Math.min(100, (runState.player.hp / runState.player.maxHp) * 100));
    el.hudHpFill.style.width = `${hpPct.toFixed(1)}%`;
    el.hudHpGhost.style.width = `${hpPct.toFixed(1)}%`;
    el.hudHpText.textContent = `${Math.round(runState.player.hp)}/${Math.round(runState.player.maxHp)}`;

    const xpPct = Math.max(0, Math.min(100, (runState.heroXp / Math.max(1, runState.heroXpToNext)) * 100));
    el.hudXpFill.style.width = `${xpPct.toFixed(1)}%`;

    // Live Character Stats Strip (HP / DMG / SPD / RNG / ARM)
    if (el.hudStatsStrip) {
      const liveStats = Rules.getHeroEffectiveStatsPure(runState.heroId, runState.heroLevel, runState);
      const armPct = Math.round((liveStats.damageReduction || 0) * 100);
      el.hudStatsStrip.innerHTML = `
        <div class="hud-stat-cell is-hp"><span class="hud-stat-k">HP</span><span class="hud-stat-v">${Math.round(liveStats.maxHp)}</span></div>
        <div class="hud-stat-cell is-dmg"><span class="hud-stat-k">DMG</span><span class="hud-stat-v">${Math.round(liveStats.atkDmg)}</span></div>
        <div class="hud-stat-cell is-spd"><span class="hud-stat-k">SPD</span><span class="hud-stat-v">${liveStats.walkSpeed.toFixed(1)}</span></div>
        <div class="hud-stat-cell is-rng"><span class="hud-stat-k">RNG</span><span class="hud-stat-v">${liveStats.attackRange.toFixed(1)}</span></div>
        <div class="hud-stat-cell is-arm"><span class="hud-stat-k">ARM</span><span class="hud-stat-v">${armPct}%</span></div>
      `;
    }

    const livingBosses = runState.layout.enemies.filter((e) => e.alive && e.isBoss);
    const activeBoss = livingBosses[0] || null;
    if (runState.isEndless) {
      const themeZone = Rules.getEndlessEnemyZone ? Rules.getEndlessEnemyZone(runState.elapsedSec || 0) : runState.layout.zone;
      const tier = (runState.endlessScaling && runState.endlessScaling.tier) || Math.floor((runState.killsCount || 0) / 25);
      el.hudZoneName.innerHTML = `${getUiIconSvg('infinity', 13)} Endless · ${themeZone ? themeZone.name : 'Green Hill'}`;
      const nextKills = runState.endlessNextBossKills || 25;
      const rem = Math.max(0, nextKills - (runState.killsCount || 0));
      if (livingBosses.length > 0) {
        el.hudFloorLabel.innerHTML = `${getUiIconSvg('crown', 13)} ${livingBosses.length} Boss${livingBosses.length > 1 ? 'es' : ''} · ${rem} left · T${tier}`;
      } else {
        el.hudFloorLabel.innerHTML = `${getUiIconSvg('crown', 13)} Next Boss: ${rem} left · T${tier}`;
      }
    } else {
      const zoneName = (runState.layout.zone && runState.layout.zone.name) || `Level ${runState.globalZoneNum || 1}`;
      const tierSuffix = runState.layout.chaosTier > 0 ? ' (HARD)' : '';
      el.hudZoneName.textContent = `${runState.globalZoneNum || 1}. ${zoneName}${tierSuffix}`;

      const bossesTotal = runState.bossesPerZone || 5;
      const bossesDefeated = runState.zoneBossesDefeated || 0;
      if (runState.layout.portalUnlocked) {
        el.hudFloorLabel.innerHTML = `${getUiIconSvg('ring', 13)} Portal Open`;
      } else if ((runState.portalSpawnTimer || 0) > 0.05) {
        el.hudFloorLabel.innerHTML = `${getUiIconSvg('ring', 13)} Exit in ${Math.ceil(runState.portalSpawnTimer)}s`;
      } else if (activeBoss) {
        el.hudFloorLabel.innerHTML = `${getUiIconSvg('crown', 13)} Boss ${Math.min(bossesTotal, bossesDefeated + 1)}/${bossesTotal}`;
      } else {
        const targetKills = runState.nextBossKillThreshold || runState.layout.bossKillsTarget || 25;
        const rem = Math.max(0, targetKills - (runState.zoneKills || 0));
        el.hudFloorLabel.innerHTML = `${getUiIconSvg('crown', 13)} Boss ${Math.min(bossesTotal, bossesDefeated + 1)}/${bossesTotal} · ${rem} left`;
      }
    }

    const held = Math.max(0, Math.floor(runState.ringsHeld || 0));
    el.hudRingsVal.textContent = String(held);
    if (el.hudRingDmg) {
      el.hudRingDmg.textContent = `+${held}%`;
    }

    // Sonic-only 7 Chaos Emerald pips + Super Sonic timer (exact collected emerald IDs!)
    if (el.hudEmeraldStrip && el.hudEmeraldPips) {
      const isSonic = runState.heroId === 'sonic';
      el.hudEmeraldStrip.classList.toggle('hidden', !isSonic);
      if (isSonic) {
        const superActive = (runState.superSonicTimer || 0) > 0;
        if (superActive) {
          el.hudEmeraldPips.classList.add('hidden');
          el.hudSuperBadge.classList.remove('hidden');
          el.hudSuperBadge.textContent = `SUPER ${Math.ceil(runState.superSonicTimer)}s`;
        } else {
          el.hudEmeraldPips.classList.remove('hidden');
          el.hudSuperBadge.classList.add('hidden');
          const collectedIds = Array.isArray(runState.collectedEmeraldIds) ? runState.collectedEmeraldIds : null;
          const collectedCount = runState.chaosEmeraldsCollected || 0;
          el.hudEmeraldPips.innerHTML = Rules.CHAOS_EMERALD_COLORS.map((em, idx) => {
            const on = collectedIds ? collectedIds.includes(em.id) : idx < collectedCount;
            return `<span class="emerald-pip${on ? ' is-collected' : ''}" style="${on ? `background:${em.hex};color:${em.hex}` : ''}" title="${em.name}"></span>`;
          }).join('');
        }
      }
    }

    // Boss HP Bar
    if (activeBoss) {
      el.bossHud.classList.remove('hidden');
      el.bossHudName.textContent = activeBoss.name;
      el.bossHudHp.textContent = `${Math.round(activeBoss.hp)} / ${Math.round(activeBoss.maxHp)}`;
      el.bossBarFill.style.width = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100).toFixed(1)}%`;
    } else {
      el.bossHud.classList.add('hidden');
    }

    el.portalHint.classList.toggle('hidden', !runState.layout.portalUnlocked);

    if (el.enrageBadge) {
      const stacks = runState.enrageStacks || 0;
      el.enrageBadge.classList.toggle('hidden', stacks <= 0);
      if (stacks > 0) {
        const bonusPct = Math.round(((runState.enrageMult || 1) - 1) * 100);
        el.enrageBadge.innerHTML = `${getUiIconSvg('flame', 12)} ENRAGED +${bonusPct}%`;
      }
    }

    if (el.slowBadge) {
      const slowT = runState.player.slowTimer || 0;
      el.slowBadge.classList.toggle('hidden', slowT <= 0.05);
      if (slowT > 0.05) {
        el.slowBadge.innerHTML = `${getUiIconSvg('snow', 12)} SLOW ${Math.ceil(slowT)}s`;
      }
    }

    updateEnemyArrow();
    updatePortalArrow();

    // Ultimate Attack Button Cooldown & Active Banner
    const ultActive = Boolean(runState.ultimate && runState.ultimate.timer > 0);
    if (el.ultBanner && el.ultBannerText) {
      el.ultBanner.classList.toggle('hidden', !ultActive);
      if (ultActive) {
        el.ultBannerText.textContent = `Ultimate Attack: ${runState.ultimate.name}!`;
      }
    }
    if (el.btnUltimate && el.ultBtnLabel) {
      if (ultActive) {
        el.btnUltimate.classList.remove('is-cooldown');
        el.btnUltimate.classList.add('is-active');
        el.ultBtnLabel.textContent = `${Math.ceil(runState.ultimate.timer)}s`;
      } else {
        el.btnUltimate.classList.remove('is-active');
        const cd = runState.ultCooldownRemaining || 0;
        if (cd > 0.05) {
          el.btnUltimate.classList.add('is-cooldown');
          el.ultBtnLabel.textContent = `${Math.ceil(cd)}s`;
        } else {
          el.btnUltimate.classList.remove('is-cooldown');
          el.ultBtnLabel.textContent = 'ULT';
        }
      }
    }

    // Active Upgrades Strip (Icons ONLY with compact stack/timer badges)
    const buffEntries = Object.entries(runState.upgrades || {});
    let buffsHtml = '';
    for (const [id, count] of buffEntries) {
      const def = Rules.UPGRADES.find((u) => u.id === id);
      if (def) {
        buffsHtml += `<div class="buff-item" style="border-color:${def.color}" title="${def.name} (x${count})" aria-label="${def.name} rank ${count}">${getUpgradeIconSvg(def.icon, 32)}<strong class="buff-count tabular-nums">x${count}</strong></div>`;
      }
    }
    if (runState.frenzyTimer > 0) {
      const s = Math.ceil(runState.frenzyTimer);
      buffsHtml += `<div class="buff-item buff-timed" style="border-color:#06b6d4" title="Hyper Speed (${s}s)" aria-label="Hyper Speed ${s} seconds">${getUpgradeIconSvg('frenzy', 32)}<strong class="buff-count tabular-nums">${s}s</strong></div>`;
    }
    if (runState.powerPotionTimer > 0) {
      const s = Math.ceil(runState.powerPotionTimer);
      buffsHtml += `<div class="buff-item buff-timed" style="border-color:#f97316" title="Chaos Power (${s}s)" aria-label="Chaos Power ${s} seconds">${getUpgradeIconSvg('power_potion', 32)}<strong class="buff-count tabular-nums">${s}s</strong></div>`;
    }
    el.hudBuffs.innerHTML = buffsHtml;
  }

  function handleRunEvents() {
    if (!runState || !runState.events) return;
    let shouldSaveMeta = false;
    for (const ev of runState.events) {
      if (ev.type === 'playerAttack' && Audio) Audio.playAttack(ev.style);
      else if (ev.type === 'damageEnemy' && Audio) Audio.playHit(ev.isBoss);
      else if (ev.type === 'enemyKo') {
        shouldSaveMeta = true;
        if (ev.isBoss && Audio) Audio.playLevelUp();
      } else if (ev.type === 'pickupRing') {
        shouldSaveMeta = true;
        if (Audio) Audio.playRing();
      } else if (ev.type === 'ringScatter') {
        if (Audio && Audio.playRingScatter) Audio.playRingScatter();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate([80, 40, 120]); } catch {}
        }
      } else if (ev.type === 'emeraldPickup' && Audio && Audio.playEmerald) {
        Audio.playEmerald();
      } else if (ev.type === 'superSonicStart' && Audio && Audio.playSuperSonic) {
        Audio.playSuperSonic();
      } else if (ev.type === 'bossSpawned' && Audio) {
        Audio.playBossAlert();
      } else if (ev.type === 'ultimateStart' && Audio && Audio.playUltimate) {
        Audio.playUltimate(ev.heroId);
      } else if (ev.type === 'ultimateExplosion' && Audio && Audio.playUltimateExplosion) {
        Audio.playUltimateExplosion();
      } else if (ev.type === 'ultimateWave' && Audio && Audio.playHit) {
        Audio.playHit(true);
      } else if (ev.type === 'portalCountdown' && Audio) {
        Audio.playLevelUp();
      } else if (ev.type === 'heal' && Audio) Audio.playHeal();
      else if (ev.type === 'levelUp') {
        shouldSaveMeta = true;
        if (Audio) Audio.playLevelUp();
        triggerLevelUpBanner(ev.level);
      } else if (ev.type === 'bossUpgradeReady') {
        if (Audio) Audio.playChestOpen();
        renderUpgradeModal();
        syncBodyState('upgrade');
      } else if (ev.type === 'playerHurt') {
        if (Audio) Audio.playHurt();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate(90); } catch {}
        }
      } else if (ev.type === 'bossTelegraph' && Audio) Audio.playBossAlert();
      else if (ev.type === 'bossShield' && Audio) Audio.playBossAlert();
      else if (ev.type === 'projectileReflected' && Audio) Audio.playHit(true);
      else if (ev.type === 'bossJump' && Audio) Audio.playBossAlert();
      else if (ev.type === 'bossDash' && Audio) Audio.playBossAlert();
      else if (ev.type === 'upgradesReset' && Audio) Audio.playHeal();
      else if (ev.type === 'enrageTick' && Audio) Audio.playBossAlert();
      else if (ev.type === 'endlessThemeShift' && Audio) Audio.playBossAlert();
      else if (ev.type === 'ultimateFissure' && Audio && Audio.playUltimateExplosion) Audio.playUltimateExplosion();
      else if (ev.type === 'weaknessApplied' && Audio && Audio.playHit) Audio.playHit(false);
      else if (ev.type === 'chaoGuardianSummoned' && Audio && Audio.playHeal) Audio.playHeal();
      else if (ev.type === 'chaoGuardianLost' && Audio && Audio.playHurt) Audio.playHurt();
      else if (ev.type === 'chaoHelp' && Audio && Audio.playRing) Audio.playRing();
      else if (ev.type === 'emeraldRadarEnabled' && Audio && Audio.playEmerald) Audio.playEmerald();
      else if (ev.type === 'playerDying') {
        clearInputs();
        if (Audio) Audio.playHurt();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate([120, 60, 180]); } catch {}
        }
        syncBodyState('dying');
      } else if (ev.type === 'gameover') {
        shouldSaveMeta = true;
        const isEndlessRun = Boolean(runState.isEndless);
        if (el.gameoverTitle) {
          el.gameoverTitle.textContent = isEndlessRun ? 'Endless Summary' : 'Round Summary';
        }
        el.sumFloor.textContent = String(runState.floorTotal);
        el.sumRings.textContent = String(Math.round(runState.ringsCollected));
        el.sumLevel.textContent = String(runState.heroLevel);
        if (el.sumEndlessStats) {
          el.sumEndlessStats.classList.toggle('hidden', !isEndlessRun);
        }
        if (el.sumEnemies) {
          el.sumEnemies.textContent = Math.round(runState.killsCount || 0).toLocaleString();
        }
        if (el.sumBosses) {
          el.sumBosses.textContent = Math.round(runState.bossesDefeatedRun || 0).toLocaleString();
        }
        if (el.sumDamage) {
          el.sumDamage.textContent = Math.round(runState.totalDamageDealt || 0).toLocaleString();
        }
        syncBodyState('gameover');
      }
    }
    if (shouldSaveMeta) {
      metaSave = Rules.saveMetaSavePure(runState.meta);
    }
  }

  // Main Simulation + 3D Render Loop
  let lastFrameTime = performance.now();
  let lastHudSyncTime = 0;

  function computeInputVector() {
    let moveX = 0;
    let moveZ = 0;
    if (keysHeld.has('KeyA') || keysHeld.has('ArrowLeft')) moveX -= 1;
    if (keysHeld.has('KeyD') || keysHeld.has('ArrowRight')) moveX += 1;
    if (keysHeld.has('KeyW') || keysHeld.has('ArrowUp')) moveZ -= 1;
    if (keysHeld.has('KeyS') || keysHeld.has('ArrowDown')) moveZ += 1;

    if (dragStick.active) {
      moveX += dragStick.dx;
      moveZ += dragStick.dz;
    }
    return { moveX, moveZ };
  }

  function updateEnemyArrow() {
    if (!el.enemyArrow || !el.enemyArrowDist || !dungeonScene.getEnemyArrow) return;
    if (screenState !== 'playing') {
      el.enemyArrow.classList.add('hidden');
      return;
    }
    const arrow = dungeonScene.getEnemyArrow();
    if (!arrow || !arrow.visible) {
      el.enemyArrow.classList.add('hidden');
      return;
    }
    el.enemyArrow.classList.remove('hidden');
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const rx = Math.max(96, vw * 0.36);
    const ry = Math.max(96, vh * 0.33);
    const ox = Math.cos(arrow.angleRad) * rx;
    const oy = Math.sin(arrow.angleRad) * ry;
    const deg = (arrow.angleRad * 180) / Math.PI;
    el.enemyArrow.style.transform = `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`;
    const svg = el.enemyArrow.querySelector('svg');
    if (svg) svg.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    el.enemyArrowDist.textContent = `${arrow.dist}m`;
  }

  function updatePortalArrow() {
    if (!el.portalArrow || !el.portalArrowDist || !dungeonScene.getPortalArrow) return;
    if (screenState !== 'playing') {
      el.portalArrow.classList.add('hidden');
      return;
    }
    const arrow = dungeonScene.getPortalArrow();
    if (!arrow || !arrow.visible) {
      el.portalArrow.classList.add('hidden');
      return;
    }
    el.portalArrow.classList.remove('hidden');
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const rx = Math.max(100, vw * 0.37);
    const ry = Math.max(100, vh * 0.34);
    const ox = Math.cos(arrow.angleRad) * rx;
    const oy = Math.sin(arrow.angleRad) * ry;
    const deg = (arrow.angleRad * 180) / Math.PI;
    el.portalArrow.style.transform = `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`;
    const svg = el.portalArrow.querySelector('svg');
    if (svg) svg.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    el.portalArrowDist.innerHTML = `${getUiIconSvg('ring', 12)} EXIT ${arrow.dist}m`;
  }

  function updateChaoHelpModal() {
    if (!el.chaoHelpModal || !dungeonScene.getChaoHelpScreen) return;
    if (screenState !== 'playing') {
      el.chaoHelpModal.classList.add('hidden');
      return;
    }
    const pos = dungeonScene.getChaoHelpScreen();
    if (!pos || !pos.visible) {
      el.chaoHelpModal.classList.add('hidden');
      return;
    }
    el.chaoHelpModal.classList.remove('hidden');
    el.chaoHelpModal.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, 0)`;
  }

  let levelUpHideTimer = null;
  function triggerLevelUpBanner(level) {
    if (el.levelUpNum) el.levelUpNum.textContent = `LV ${level}`;
    if (el.levelUpFlash) {
      el.levelUpFlash.classList.add('hidden');
      void el.levelUpFlash.offsetWidth;
      el.levelUpFlash.classList.remove('hidden');
    }
    if (el.levelUpBanner) {
      el.levelUpBanner.classList.add('hidden');
      void el.levelUpBanner.offsetWidth;
      el.levelUpBanner.classList.remove('hidden');
    }
    if (el.hudStatsStrip) {
      el.hudStatsStrip.classList.remove('is-level-flash');
      void el.hudStatsStrip.offsetWidth;
      el.hudStatsStrip.classList.add('is-level-flash');
    }
    if (levelUpHideTimer) clearTimeout(levelUpHideTimer);
    levelUpHideTimer = setTimeout(() => {
      if (el.levelUpFlash) el.levelUpFlash.classList.add('hidden');
      if (el.levelUpBanner) el.levelUpBanner.classList.add('hidden');
      if (el.hudStatsStrip) el.hudStatsStrip.classList.remove('is-level-flash');
      levelUpHideTimer = null;
    }, 2350);
  }

  function updateEmeraldArrowsAndModal() {
    if (el.emeraldRadarModal) {
      const showModal =
        screenState === 'playing' &&
        runState &&
        runState.heroId === 'sonic' &&
        (runState.emeraldRadarModalTimer || 0) > 0;
      el.emeraldRadarModal.classList.toggle('hidden', !showModal);
    }
    if (!el.emeraldArrowsLayer) return;
    if (screenState !== 'playing' || !runState || runState.heroId !== 'sonic' || !runState.emeraldRadarActive || (runState.superSonicTimer || 0) > 0) {
      if (el.emeraldArrowsLayer.childElementCount > 0) el.emeraldArrowsLayer.innerHTML = '';
      return;
    }
    const arrows = dungeonScene.getEmeraldArrows ? dungeonScene.getEmeraldArrows() : [];
    if (!arrows || arrows.length === 0) {
      if (el.emeraldArrowsLayer.childElementCount > 0) el.emeraldArrowsLayer.innerHTML = '';
      return;
    }
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const rx = Math.max(92, vw * 0.34);
    const ry = Math.max(92, vh * 0.31);
    let html = '';
    for (const a of arrows) {
      if (!a || !a.visible) continue;
      const ox = Math.cos(a.angleRad) * rx;
      const oy = Math.sin(a.angleRad) * ry;
      const deg = (a.angleRad * 180) / Math.PI;
      const col = a.colorHex || '#10b981';
      html += `<div class="emerald-arrow" style="transform:translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))"><svg viewBox="0 0 36 36" class="emerald-arrow-svg" style="transform:rotate(${deg.toFixed(1)}deg)"><polygon points="33,18 6,5 12,18 6,31" fill="${col}" stroke="#0f172a" stroke-width="2.6" stroke-linejoin="round"/></svg><span class="emerald-arrow-dist tabular-nums" style="border-color:${col}">${a.dist}m</span></div>`;
    }
    el.emeraldArrowsLayer.innerHTML = html;
  }

  function mainTick(now) {
    const t = now || performance.now();
    const rawDt = Math.min(0.05, Math.max(0.004, (t - lastFrameTime) / 1000));
    lastFrameTime = t;

    if (runState && (screenState === 'playing' || screenState === 'dying')) {
      const inputVec = screenState === 'playing' ? computeInputVector() : { moveX: 0, moveZ: 0 };
      if (dungeonScene.getProjectileCullBounds) {
        inputVec.projBounds = dungeonScene.getProjectileCullBounds(runState.player.x, runState.player.z);
      }
      Rules.stepGauntletPure(runState, rawDt, inputVec);
      handleRunEvents();
      dungeonScene.sync(runState, rawDt);
      dungeonScene.renderFrame();
      updateEnemyArrow();
      updatePortalArrow();
      updateEmeraldArrowsAndModal();
      updateChaoHelpModal();
      if (t - lastHudSyncTime > 95) {
        lastHudSyncTime = t;
        updateHud();
      }
    } else if (runState && (screenState === 'upgrade' || screenState === 'paused' || screenState === 'gameover')) {
      dungeonScene.sync(runState, 0.001);
      dungeonScene.renderFrame();
      if (el.enemyArrow) el.enemyArrow.classList.add('hidden');
      if (el.portalArrow) el.portalArrow.classList.add('hidden');
      if (el.emeraldRadarModal) el.emeraldRadarModal.classList.add('hidden');
      if (el.levelUpFlash) el.levelUpFlash.classList.add('hidden');
      if (el.levelUpBanner) el.levelUpBanner.classList.add('hidden');
      if (el.emeraldArrowsLayer) el.emeraldArrowsLayer.innerHTML = '';
      if (el.chaoHelpModal) el.chaoHelpModal.classList.add('hidden');
    }

    dungeonScene.scheduleNext(() => mainTick(performance.now()));
  }
  mainTick(performance.now());

  // Touch / Pointer Drag Anywhere Virtual Joystick
  const MAX_STICK_PX = 54;
  el.playStage.addEventListener('pointerdown', (e) => {
    if (screenState !== 'playing') return;
    if (Audio) Audio.resume();
    dragStick.active = true;
    dragStick.pointerId = e.pointerId;
    dragStick.originX = e.clientX;
    dragStick.originY = e.clientY;
    dragStick.dx = 0;
    dragStick.dz = 0;
    el.joystickRing.style.left = `${e.clientX}px`;
    el.joystickRing.style.top = `${e.clientY}px`;
    el.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    el.joystickRing.classList.remove('hidden');
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragStick.active || e.pointerId !== dragStick.pointerId) return;
    const vx = e.clientX - dragStick.originX;
    const vy = e.clientY - dragStick.originY;
    const dist = Math.hypot(vx, vy);
    const clamped = Math.min(MAX_STICK_PX, dist);
    const ang = Math.atan2(vy, vx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    dragStick.dx = dist > 6 ? kx / MAX_STICK_PX : 0;
    dragStick.dz = dist > 6 ? ky / MAX_STICK_PX : 0;
    el.joystickKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
  });

  function endStickPointer(e) {
    if (dragStick.active && (e.pointerId === undefined || e.pointerId === dragStick.pointerId)) {
      dragStick.active = false;
      dragStick.pointerId = null;
      dragStick.dx = 0;
      dragStick.dz = 0;
      el.joystickRing.classList.add('hidden');
    }
  }
  window.addEventListener('pointerup', endStickPointer);
  window.addEventListener('pointercancel', endStickPointer);

  // Keyboard Controls (WASD / Arrows + Space Heal + Esc/P Pause + Enter/Space Title Start)
  window.addEventListener('keydown', (e) => {
    if (screenState === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      startRun();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screenState === 'playing') {
        clearInputs();
        runState.status = 'paused';
        syncBodyState('paused');
        return;
      } else if (screenState === 'paused') {
        runState.status = 'playing';
        syncBodyState('playing');
        return;
      }
    }
    if (screenState === 'playing' && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'KeyQ')) {
      e.preventDefault();
      const res = Rules.triggerUltimatePure(runState);
      if (res.ok) {
        handleRunEvents();
        updateHud();
      }
      return;
    }
    keysHeld.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keysHeld.delete(e.code);
  });

  window.addEventListener('blur', clearInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInputs();
  });

  // Button Handlers
  el.btnStart.addEventListener('click', () => startRun());
  el.btnPlayAgain.addEventListener('click', () => startRun());
  if (el.btnUltimate) {
    el.btnUltimate.addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (runState && screenState === 'playing') {
        const res = Rules.triggerUltimatePure(runState);
        if (res.ok) {
          handleRunEvents();
          updateHud();
        }
      }
    });
  }
  el.btnMute.addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (Audio) {
      Audio.setMuted(!Audio.isMuted());
      el.btnMute.style.opacity = Audio.isMuted() ? '0.5' : '1';
    }
  });
  el.btnPause.addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (runState && screenState === 'playing') {
      clearInputs();
      runState.status = 'paused';
      syncBodyState('paused');
    }
  });
  el.btnResume.addEventListener('click', () => {
    if (runState) {
      runState.status = 'playing';
      syncBodyState('playing');
    }
  });
  el.btnRestart.addEventListener('click', () => startRun());
  el.btnToMenu.addEventListener('click', () => {
    if (runState) Rules.saveMetaSavePure(runState.meta);
    runState = null;
    renderTitleRoster();
    syncBodyState('title');
  });
  el.btnGameoverMenu.addEventListener('click', () => {
    if (runState) Rules.saveMetaSavePure(runState.meta);
    runState = null;
    renderTitleRoster();
    syncBodyState('title');
  });

  // PWA Install, Offline Detection, Android Immersive Fullscreen & Service Worker
  let deferredInstallPrompt = null;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '') && !window.MSStream;
  const isAndroid = /android/i.test(navigator.userAgent || '');
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    navigator.standalone === true;

  function syncInstallButtons() {
    const show = !isStandalone && (Boolean(deferredInstallPrompt) || isIos);
    [el.btnInstallTitle, el.btnInstallHud].forEach((b) => {
      if (b) b.classList.toggle('hidden', !show);
    });
  }
  syncInstallButtons();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButtons();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    el.installModal.classList.add('hidden');
    syncInstallButtons();
  });

  async function onInstallClick() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      syncInstallButtons();
    } else if (isIos) {
      el.installModal.classList.remove('hidden');
    }
  }
  if (el.btnInstallTitle) el.btnInstallTitle.addEventListener('click', onInstallClick);
  if (el.btnInstallHud) el.btnInstallHud.addEventListener('click', onInstallClick);
  if (el.btnCloseInstall) {
    el.btnCloseInstall.addEventListener('click', () => el.installModal.classList.add('hidden'));
  }

  function syncOffline() {
    el.offlineBanner.classList.toggle('hidden', navigator.onLine !== false);
  }
  window.addEventListener('online', syncOffline);
  window.addEventListener('offline', syncOffline);
  syncOffline();

  // Android Immersive Fullscreen when running as installed PWA / mobile tap
  let lastFsTry = 0;
  function tryAndroidFullscreen() {
    if (!isAndroid || !isStandalone) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const now = Date.now();
    if (now - lastFsTry < 600) return;
    lastFsTry = now;
    const t = document.documentElement;
    if (t && typeof t.requestFullscreen === 'function') {
      t.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
  }
  document.addEventListener('pointerup', tryAndroidFullscreen, { capture: true, passive: true });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js?v=18', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
      })
      .catch(() => {});
  }

  // Deterministic inspection hooks & ?autostart=1 support
  root.__sonicGauntlet = {
    getState: () => runState,
    getMeta: () => metaSave,
    getSnapshot: () => {
      if (!runState) return { status: screenState, selectedHeroId, selectedStartZone };
      const boss = runState.layout.enemies.find((e) => e.isBoss && e.alive);
      return {
        status: runState.status,
        screenState,
        heroId: runState.heroId,
        heroLevel: runState.heroLevel,
        heroXp: runState.heroXp,
        hp: Math.round(runState.player.hp),
        maxHp: Math.round(runState.player.maxHp),
        x: Number(runState.player.x.toFixed(2)),
        z: Number(runState.player.z.toFixed(2)),
        zoneId: runState.layout.zone.id,
        floorInZone: runState.floorInZone,
        floorTotal: runState.floorTotal,
        ringsHeld: runState.ringsHeld || 0,
        ringDmgBonusPct: runState.ringsHeld || 0,
        ringScatterTimer: Number((runState.ringScatterTimer || 0).toFixed(2)),
        ringsCollected: runState.ringsCollected,
        chaosEmeraldsCollected: runState.chaosEmeraldsCollected || 0,
        superSonicTimer: Number((runState.superSonicTimer || 0).toFixed(2)),
        zoneKills: runState.zoneKills || 0,
        zoneBossesDefeated: runState.zoneBossesDefeated || 0,
        bossesPerZone: runState.bossesPerZone || 5,
        nextBossKillThreshold: runState.nextBossKillThreshold || runState.layout.bossKillsTarget || 25,
        bossKillsTarget: runState.layout.bossKillsTarget || 25,
        bossSpawned: Boolean(runState.bossSpawned),
        killsCount: runState.killsCount,
        enemiesAlive: runState.layout.enemies.filter((e) => e.alive).length,
        chestsUnopened: runState.layout.chests ? runState.layout.chests.filter((c) => !c.opened).length : 0,
        companionsCount: runState.companions ? runState.companions.length : 0,
        enemyProjectilesCount: runState.enemyProjectiles ? runState.enemyProjectiles.length : 0,
        arenaHalfSize: Rules.ARENA_HALF_SIZE || 60,
        recommendedLevel: runState.layout.recommendedLevel || 1,
        enrageStacks: runState.enrageStacks || 0,
        enrageMult: Number((runState.enrageMult || 1).toFixed(3)),
        slowTimer: Number((runState.player.slowTimer || 0).toFixed(2)),
        enemyArrowVisible: Boolean(dungeonScene.getEnemyArrow && dungeonScene.getEnemyArrow().visible),
        portalArrowVisible: Boolean(dungeonScene.getPortalArrow && dungeonScene.getPortalArrow().visible),
        emeraldRadarActive: Boolean(runState.emeraldRadarActive),
        emeraldRadarModalVisible: Boolean(el.emeraldRadarModal && !el.emeraldRadarModal.classList.contains('hidden')),
        levelUpBannerVisible: Boolean(el.levelUpBanner && !el.levelUpBanner.classList.contains('hidden')),
        emeraldArrowsVisibleCount: dungeonScene.getEmeraldArrows ? dungeonScene.getEmeraldArrows().length : 0,
        emptyScreenTimer: Number((runState.emptyScreenTimer || 0).toFixed(2)),
        bigCompanionsCount: (runState.companions || []).filter((c) => c.kind === 'big').length,
        bigDashing: Boolean((runState.companions || []).some((c) => c.kind === 'big' && c.isDashing)),
        hasBackMenuLink: Boolean(document.querySelector('.btn-back-menu')),
        webglFallback,
        bossAlive: Boolean(boss),
        bossName: boss ? boss.name : null,
        bossTypeId: boss ? boss.typeId : null,
        bossHp: boss ? Math.round(boss.hp) : 0,
        isHardModeBoss: Boolean(boss && boss.isHardMode),
        bossShieldActive: Boolean(boss && boss.shieldTimer > 0),
        bossJumping: Boolean(boss && boss.jumpTimer > 0),
        portalUnlocked: runState.layout.portalUnlocked,
        portalSpawnTimer: Number((runState.portalSpawnTimer || 0).toFixed(2)),
        portalPos: runState.layout.portalPos ? { x: Number(runState.layout.portalPos.x.toFixed(2)), z: Number(runState.layout.portalPos.z.toFixed(2)) } : null,
        ultCooldown: Number((runState.ultCooldownRemaining || 0).toFixed(2)),
        ultimateActive: Boolean(runState.ultimate && runState.ultimate.timer > 0),
        ultimateName: runState.ultimate ? runState.ultimate.name : null,
        deathTimer: Number((runState.deathTimer || 0).toFixed(2)),
        hasChaoGuardian: Boolean(runState.tikalChaoGuardian && runState.tikalChaoGuardian.active),
        chaoHelpPopupTimer: Number(((runState.tikalChaoGuardian && runState.tikalChaoGuardian.popupTimer) || 0).toFixed(2)),
        weakEnemiesCount: runState.layout.enemies.filter((e) => e.alive && e.weaknessDebuff).length,
        cameraPos: dungeonScene.getCameraPos ? dungeonScene.getCameraPos() : null,
        healCooldown: Number((runState.ultCooldownRemaining || 0).toFixed(2)),
        upgrades: Object.assign({}, runState.upgrades),
        isEndless: Boolean(runState.isEndless),
        endlessThemeIndex: runState.endlessThemeIndex || 0,
        endlessTier: (runState.endlessScaling && runState.endlessScaling.tier) || 0,
        bossesAliveCount: runState.layout.enemies.filter((e) => e.alive && e.isBoss).length,
        collectedEmeraldIds: Array.isArray(runState.collectedEmeraldIds) ? runState.collectedEmeraldIds.slice() : [],
        highestZoneCleared: runState.meta ? runState.meta.highestZoneCleared : 0,
      };
    },
    startRun,
    syncHud: updateHud,
  };

  renderTitleRoster();
  syncBodyState('title');

  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    startRun();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

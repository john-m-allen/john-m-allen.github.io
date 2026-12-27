/* Princess House main ES module entry point. */
import {
  PRINCESSES,
  ANIMALS,
  HEADLINER_POKEMON,
  POKEMON_CUTE_MANIFEST,
  PAW_PATROL,
  ACCESSORIES,
  DRESS_ACCENTS,
  TEA_PARTY_ITEMS,
  KITCHEN_INGREDIENTS,
  TV_CHANNELS,
  getPrincessById,
  getPokemonByDex,
} from './core/assetManifest.js';
import { defaultRoomRegistry } from './core/roomRegistry.js';
import {
  createDefaultSave,
  loadSave,
  persistSave,
  addLove,
  getLoveProgressPercent,
  getOutfitForPrincess,
  getCloudSyncInfo,
} from './core/saveSystem.js';
import { SoundEngine } from './core/audio.js';
import {
  installLockdown,
  enterFullscreenAndLock,
  attachParentHold,
} from './core/lockdown.js';
import { getIconSvg, getPrincessBadgeSvg, getBuddyBadgeSvg } from './core/icons.js';
import { setupLighting, detectSoftwareWebGL } from './scene/lighting.js';
import { ParticleSystem } from './scene/particles.js';
import { ModelLoaderService } from './scene/modelNormalizer.js';
import { buildDollhouse } from './scene/dollhouse.js';
import { BedroomRoomController } from './rooms/bedroomRoom.js';
import { DiningRoomController } from './rooms/diningRoom.js';
import { KitchenRoomController } from './rooms/kitchenRoom.js';
import { ClassroomRoomController } from './rooms/classroomRoom.js';
import { LivingRoomController } from './rooms/livingRoom.js';
import { registerUpcomingRooms } from './rooms/stubRooms.js';

const THREE = window.THREE;

class PrincessHouseApp {
  constructor() {
    this.canvas = document.getElementById('scene-canvas');
    this.save = loadSave();
    this.sound = new SoundEngine();
    this.roomRegistry = defaultRoomRegistry;
    registerUpcomingRooms(this.roomRegistry);

    this.activeRoomId = 'overview';
    this.started = false;
    this.pickerMode = null; // { target: 'princess' | 'buddy' | 'seat', seatIndex?: number }
    this.pickerTab = 'princess';
    this.selectedTeaSeat = -1; // -1 serves all 4 friends
    this.deferredInstallPrompt = null;
    this.rafId = 0;
    this.lastTime = performance.now();
    this.elapsed = 0;
    this.isSoftwareGl = false;
    this._celebTimer = 0;

    // Camera smooth damping targets
    const initCam = this.roomRegistry.getRoom('overview').camera;
    this.camPosGoal = new THREE.Vector3(...initCam.pos);
    this.camTargetGoal = new THREE.Vector3(...initCam.target);
    this.camTargetCurrent = new THREE.Vector3(...initCam.target);

    this._initDomIcons();
    this._initScene();
    this._bindEvents();
    this._registerServiceWorker();
    this._boot();
  }

  _initDomIcons() {
    document.getElementById('start-crest').innerHTML = getIconSvg('house');
    document.getElementById('icon-play-crown').innerHTML = getIconSvg('crown');
    document.getElementById('icon-home').innerHTML = getIconSvg('back');
    document.getElementById('icon-love-heart').innerHTML = getIconSvg('heart');
    document.getElementById('icon-parent-lock').innerHTML = getIconSvg('lock');
    document.getElementById('icon-close-picker').innerHTML = getIconSvg('close');
    document.getElementById('icon-close-parent').innerHTML = getIconSvg('close');
    document.getElementById('icon-stub-home').innerHTML = getIconSvg('house');
    document.getElementById('icon-install-app').innerHTML = getIconSvg('download');
    document.getElementById('icon-cloud-sync').innerHTML = getIconSvg('cloud');
    document.getElementById('icon-celeb-crown').innerHTML = getIconSvg('crown');
    document.getElementById('icon-sticker-star').innerHTML = getIconSvg('sticker_star');
    document.getElementById('tv-shiny-badge').innerHTML = getIconSvg('sparkle');
    this._refreshSoundUI();
    this._refreshLoveUI();
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = detectSoftwareWebGL(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 140);
    this.camera.position.copy(this.camPosGoal);
    this.camera.lookAt(this.camTargetCurrent);

    this.lighting = setupLighting(this.scene, this.renderer, THREE, { isSoftwareGl: this.isSoftwareGl });
    this.particles = new ParticleSystem(this.scene, THREE, 72);
    this.loader = new ModelLoaderService(THREE);
    this.dollhouse = buildDollhouse(this.scene, THREE);

    const commonDeps = {
      scene: this.scene,
      THREE,
      loader: this.loader,
      anchors: this.dollhouse.anchors,
      particles: this.particles,
      sound: this.sound,
      getSave: () => this.save,
      persist: () => {
        this.save = persistSave(this.save);
      },
      onLove: (charKey, amount) => this._awardLove(charKey, amount),
    };

    this.bedroom = new BedroomRoomController(commonDeps);
    this.dining = new DiningRoomController(commonDeps);
    this.kitchen = new KitchenRoomController({
      ...commonDeps,
      onStateChange: () => {
        if (this.activeRoomId === 'kitchen') {
          this._refreshKitchenPill();
          this._renderDock();
        }
      },
    });
    this.classroom = new ClassroomRoomController({
      ...commonDeps,
      onPuzzleUpdate: (puzzle) => this._onClassroomPuzzleUpdate(puzzle),
    });
    this.classroom.setPipFrameElement(document.getElementById('classroom-pip-viewport'));
    this.living = new LivingRoomController({
      ...commonDeps,
      onChannelChange: (info) => this._onTvChannelChange(info),
    });

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
  }

  async _boot() {
    const fill = document.getElementById('loading-bar-fill');
    if (fill) fill.style.width = '38%';

    // Eagerly mount active princess, buddy, and starter tea-party guests (Puppy eager; Kitten/Bunny lazy + bouncing silhouette)
    await Promise.all([
      this.bedroom.syncFromSave().then(() => {
        if (fill) fill.style.width = '64%';
      }),
      this.dining.syncFromSave().then(() => {
        if (fill) fill.style.width = '78%';
      }),
      this.kitchen.syncFromSave().then(() => {
        if (fill) fill.style.width = '88%';
      }),
      this.classroom.syncFromSave().then(() => {
        if (fill) fill.style.width = '88%';
      }),
      this.living.syncFromSave().then(() => {
        if (fill) fill.style.width = '96%';
      }),
    ]);

    if (fill) fill.style.width = '100%';
    document.getElementById('loading-bar-wrap').classList.add('hidden');
    document.getElementById('btn-play').classList.remove('hidden');

    this._renderDock();
    this._startLoop();

    // Support ?autostart=1 for instant play / verification
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this._startGame({ skipFullscreen: true });
    }
  }

  _startGame({ skipFullscreen = false } = {}) {
    if (this.started) return;
    this.started = true;
    this.sound.unlock();
    this.sound.playCelebration();
    this.sound.startAmbient();
    if (!skipFullscreen) {
      enterFullscreenAndLock();
    }
    document.getElementById('start-overlay').classList.add('hidden');
    document.body.dataset.state = 'playing';
    this.goToRoom('overview', { silent: true });
    this._refreshSyncInfo();
  }

  _bindEvents() {
    installLockdown({
      onBackPress: () => {
        if (this.pickerMode) this._closePicker();
        else if (!document.getElementById('parent-modal').classList.contains('hidden')) {
          this._closeParentModal();
        } else if (this.activeRoomId !== 'overview') {
          this.goToRoom('overview');
        }
      },
    });

    window.addEventListener('resize', () => this._handleResize());

    document.getElementById('btn-play').addEventListener('click', () => {
      this._startGame();
    });

    document.getElementById('btn-home').addEventListener('click', () => {
      this.sound.unlock();
      this.goToRoom('overview');
    });
    document.getElementById('btn-stub-home').addEventListener('click', () => {
      this.sound.unlock();
      this.goToRoom('overview');
    });

    document.getElementById('btn-close-picker').addEventListener('click', () => this._closePicker());
    document.getElementById('btn-close-parent').addEventListener('click', () => this._closeParentModal());

    // Parent Gate (3s press-and-hold radial SVG ring)
    attachParentHold(document.getElementById('btn-parent-gate'), {
      holdMs: 3000,
      ringCircleEl: document.getElementById('parent-ring-fill'),
      onUnlock: () => {
        this.sound.unlock();
        this.sound.playTap();
        this._openParentModal();
      },
    });

    document.getElementById('btn-toggle-sound').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.toggleMuted();
      this._refreshSoundUI();
    });

    document.getElementById('btn-hud-mute').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.toggleMuted();
      this._refreshSoundUI();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.sound.stopChannelMusic({ resumeAmbient: false });
      } else if (this.activeRoomId === 'living' && this.started && !this.sound.muted) {
        this.sound.startChannelMusic(this.living.activeChannelId);
      }
    });

    document.getElementById('btn-install-app').addEventListener('click', async () => {
      if (!this.deferredInstallPrompt) return;
      this.deferredInstallPrompt.prompt();
      await this.deferredInstallPrompt.userChoice.catch(() => {});
      this.deferredInstallPrompt = null;
      document.getElementById('btn-install-app').classList.add('hidden');
    });

    document.getElementById('btn-reset-save').addEventListener('click', () => {
      this.save = persistSave(createDefaultSave());
      this.bedroom.syncFromSave();
      this.dining.syncFromSave();
      this.kitchen.syncFromSave();
      this.classroom.syncFromSave();
      this.living.syncFromSave();
      this._refreshLoveUI();
      this._refreshKitchenPill();
      const stickerEl = document.getElementById('classroom-sticker-count');
      if (stickerEl) stickerEl.textContent = String(this.save.classroom?.stickers || 0);
      this._renderDock();
      this._closeParentModal();
      this.sound.playTap();
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches;
      if (!standalone) {
        this.deferredInstallPrompt = e;
        document.getElementById('btn-install-app').classList.remove('hidden');
      }
    });

    // 3D canvas tap raycasting (single pointer)
    this.canvas.addEventListener('pointerup', (e) => this._onCanvasTap(e));
  }

  _handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this._applyCameraFramingForRoom(this.activeRoomId);
  }

  _applyCameraFramingForRoom(roomId) {
    const room = this.roomRegistry.getRoom(roomId) || this.roomRegistry.getRoom('overview');
    const [px, py, pz] = room.camera.pos;
    const [tx, ty, tz] = room.camera.target;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    // Pull back on tall portrait phones so full dollhouse / TV room fits comfortably
    const maxZoom = roomId === 'living' ? 2.65 : 2.15;
    const zoomFactor = aspect < 1 ? Math.min(maxZoom, (roomId === 'living' ? 1.24 : 1.15) / aspect) : 1.0;
    const dz = (pz - tz) * zoomFactor;
    this.camPosGoal.set(px, py + (aspect < 1 ? 0.35 : 0), tz + dz);
    this.camTargetGoal.set(tx, ty, tz);
  }

  goToRoom(roomId, { silent = false } = {}) {
    const room = this.roomRegistry.getRoom(roomId);
    if (!room) return;
    this.activeRoomId = roomId;
    document.body.dataset.room = roomId;
    this.save.activeRoom = roomId;
    this.save = persistSave(this.save);
    this._applyCameraFramingForRoom(roomId);

    const homeBtn = document.getElementById('btn-home');
    const titleBadge = document.getElementById('room-title-badge');
    const stubCard = document.getElementById('stub-card');
    const pipWrap = document.getElementById('classroom-pip-wrap');
    const bowlPill = document.getElementById('kitchen-bowl-pill');
    const tvPill = document.getElementById('tv-now-playing');
    const hudMuteBtn = document.getElementById('btn-hud-mute');

    if (pipWrap) pipWrap.classList.toggle('hidden', roomId !== 'classroom');
    if (bowlPill) bowlPill.classList.toggle('hidden', roomId !== 'kitchen');
    if (tvPill) tvPill.classList.toggle('hidden', roomId !== 'living');
    if (hudMuteBtn) hudMuteBtn.classList.toggle('hidden', roomId !== 'living');

    if (roomId === 'living') {
      if (this.started) this.sound.startChannelMusic(this.living.activeChannelId);
      this._onTvChannelChange({
        channel: TV_CHANNELS.find((c) => c.id === this.living.activeChannelId) || TV_CHANNELS[0],
        vignette: this.living.activeVignette,
        hasShiny: this.living.hasShinyCameo,
      });
    } else if (this.started) {
      this.sound.stopChannelMusic({ resumeAmbient: true });
    }

    if (roomId === 'overview') {
      homeBtn.classList.add('hidden');
      titleBadge.classList.add('hidden');
      stubCard.classList.add('hidden');
    } else {
      homeBtn.classList.remove('hidden');
      titleBadge.textContent = room.name;
      titleBadge.classList.remove('hidden');
      if (room.status === 'stub') {
        document.getElementById('stub-icon').innerHTML = getIconSvg(room.icon);
        document.getElementById('stub-title').textContent = `${room.name} (${room.plannedIn || 'Soon'})`;
        stubCard.classList.remove('hidden');
      } else {
        stubCard.classList.add('hidden');
      }
    }

    if (roomId === 'kitchen') {
      this._refreshKitchenPill();
    } else if (roomId === 'classroom') {
      const stickerEl = document.getElementById('classroom-sticker-count');
      if (stickerEl) stickerEl.textContent = String(this.save.classroom?.stickers || 0);
      if (!this.classroom.puzzle) {
        this.classroom.startPuzzle(this.classroom.puzzleType);
      } else {
        const promptEl = document.getElementById('classroom-prompt');
        if (promptEl) promptEl.textContent = this.classroom.puzzle.prompt;
      }
    }

    if (!silent) this.sound.playRoomChime();
    this._renderDock();
  }

  _onCanvasTap(e) {
    if (!this.started || this.pickerMode) return;
    if (!document.getElementById('parent-modal').classList.contains('hidden')) return;

    this.sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.activeRoomId === 'overview') {
      const hits = this.raycaster.intersectObjects(this.dollhouse.roomHitboxes, false);
      if (hits.length > 0 && hits[0].object.userData.roomId) {
        this.goToRoom(hits[0].object.userData.roomId);
      }
      return;
    }

    if (this.activeRoomId === 'bedroom') {
      const hits = this.raycaster.intersectObjects(this.bedroom.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.interactKind) obj = obj.parent;
        if (obj?.userData?.interactKind === 'bedroom_buddy') {
          this.bedroom.tapBuddy();
        } else {
          this.bedroom.tapPrincess();
        }
      }
      return;
    }

    if (this.activeRoomId === 'dining') {
      const hits = this.raycaster.intersectObjects(this.dining.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && typeof obj.userData?.seatIndex !== 'number') obj = obj.parent;
        if (typeof obj?.userData?.seatIndex === 'number') {
          this.dining.tapSeat(obj.userData.seatIndex);
        }
      }
      return;
    }

    if (this.activeRoomId === 'kitchen') {
      const hits = this.raycaster.intersectObjects(this.kitchen.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.interactKind) obj = obj.parent;
        const kind = obj?.userData?.interactKind;
        if (kind === 'kitchen_treat' || kind === 'kitchen_princess' || kind === 'kitchen_buddy') {
          this.kitchen.serveTreat();
        } else if (kind === 'kitchen_bowl') {
          this.kitchen.bakeTreat();
        }
      }
      return;
    }

    if (this.activeRoomId === 'classroom') {
      const hits = this.raycaster.intersectObjects(this.classroom.getInteractiveObjects(), true);
      if (hits.length > 0) {
        this.classroom.tapPrincess();
      }
      return;
    }

    if (this.activeRoomId === 'living') {
      const hits = this.raycaster.intersectObjects(this.living.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.interactKind) obj = obj.parent;
        const kind = obj?.userData?.interactKind;
        if (kind === 'living_princess') this.living.tapPrincess();
        else if (kind === 'living_buddy') this.living.tapBuddy();
        else if (kind === 'tv_screen') this.living.nextVignette();
      }
    }
  }

  _awardLove(charKey, amount) {
    const res = addLove(this.save, charKey, amount);
    this.save = persistSave(this.save);
    this._refreshLoveUI();
    if (res.milestoneHit) {
      this._triggerMilestoneCelebration(res.milestoneHit);
    }
  }

  _refreshLoveUI() {
    const total = this.save.totalLove || 0;
    const pct = getLoveProgressPercent(total);
    document.getElementById('love-fill').style.width = `${Math.max(8, pct)}%`;
    document.getElementById('love-count').textContent = String(total);
    document.getElementById('love-progressbar').setAttribute('aria-valuenow', String(total % 50));
  }

  _triggerMilestoneCelebration(milestone) {
    this.sound.playCelebration();
    const banner = document.getElementById('celebration-banner');
    document.getElementById('celebration-text').textContent = `${milestone} Hearts!`;
    banner.classList.remove('hidden');
    window.clearTimeout(this._celebTimer);
    this._celebTimer = window.setTimeout(() => banner.classList.add('hidden'), 2400);

    const target =
      this.activeRoomId === 'bedroom'
        ? { x: -2.6, y: 4.1, z: 0.9 }
        : this.activeRoomId === 'dining'
          ? { x: -2.6, y: 1.8, z: 0.9 }
          : this.activeRoomId === 'kitchen'
            ? { x: 2.8, y: 1.5, z: 0.9 }
            : this.activeRoomId === 'classroom'
              ? { x: 2.8, y: 3.9, z: 0.9 }
              : this.activeRoomId === 'living'
                ? { x: 0.0, y: 6.4, z: 0.6 }
                : { x: 0, y: 3.4, z: 1.2 };
    this.particles.burst(target, { count: 32, kind: 'confetti', spread: 2.0, lift: 3.2 });
  }

  _renderDock() {
    const dock = document.getElementById('bottom-dock');
    dock.innerHTML = '';

    if (this.activeRoomId === 'overview' || this.roomRegistry.getRoom(this.activeRoomId)?.status === 'stub') {
      const row = document.createElement('div');
      row.className = 'dock-row';
      row.dataset.scrollStrip = 'true';
      const rooms = this.roomRegistry.listRooms().filter((r) => r.id !== 'overview');
      rooms.forEach((room) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${this.activeRoomId === room.id ? 'is-active' : ''} ${room.status === 'stub' ? 'is-stub' : ''}`;
        btn.setAttribute('aria-label', `Open ${room.name}`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(room.icon)}</span><span class="dock-label">${room.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.goToRoom(room.id);
        });
        row.appendChild(btn);
      });
      dock.appendChild(row);
      return;
    }

    if (this.activeRoomId === 'bedroom') {
      const outfit = getOutfitForPrincess(this.save, this.save.activePrincess);

      // Row 1: Princess Switcher + Buddy Switcher + Accessories
      const row = document.createElement('div');
      row.className = 'dock-row';
      row.dataset.scrollStrip = 'true';

      const activePrincess = getPrincessById(this.save.activePrincess);
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.tabIndex = -1;
      pBtn.className = 'dock-btn';
      pBtn.setAttribute('aria-label', 'Switch Princess');
      pBtn.innerHTML = `<span class="btn-svg">${getPrincessBadgeSvg(activePrincess)}</span><span class="dock-label">Princess</span>`;
      pBtn.addEventListener('click', () => this._openPicker({ target: 'princess' }, 'princess'));
      row.appendChild(pBtn);

      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.tabIndex = -1;
      bBtn.className = 'dock-btn';
      bBtn.setAttribute('aria-label', 'Choose Buddy');
      bBtn.innerHTML = `<span class="btn-svg">${getIconSvg('friends')}</span><span class="dock-label">Buddy</span>`;
      bBtn.addEventListener('click', () => this._openPicker({ target: 'buddy' }, 'animals'));
      row.appendChild(bBtn);

      ACCESSORIES.forEach((acc) => {
        const active = outfit.accessories.includes(acc.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${active ? 'is-active' : ''}`;
        btn.setAttribute('aria-label', `Toggle ${acc.name}`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(acc.id)}</span><span class="dock-label">${acc.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.bedroom.onToggleAccessory(acc.id);
          this._renderDock();
        });
        row.appendChild(btn);
      });
      dock.appendChild(row);

      // Row 2: Pastel Dress Accent Swatches
      const swatchRow = document.createElement('div');
      swatchRow.className = 'dock-row';
      swatchRow.dataset.scrollStrip = 'true';
      DRESS_ACCENTS.forEach((sw) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${outfit.dressAccent === sw.id ? 'is-active' : ''}`;
        btn.style.minWidth = '64px';
        btn.style.minHeight = '64px';
        btn.setAttribute('aria-label', `${sw.name} Dress Accent`);
        btn.innerHTML = `<span class="swatch-dot" style="background:${sw.color}"></span><span class="dock-label">${sw.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.bedroom.onSelectDressAccent(sw.id);
          this._renderDock();
        });
        swatchRow.appendChild(btn);
      });
      dock.appendChild(swatchRow);
      return;
    }

    if (this.activeRoomId === 'dining') {
      // Row 1: Oversized food & drink buttons (tea cup clears after drinking!)
      const foodRow = document.createElement('div');
      foodRow.className = 'dock-row';
      foodRow.dataset.scrollStrip = 'true';

      TEA_PARTY_ITEMS.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = 'dock-btn';
        btn.setAttribute('aria-label', `Serve ${item.name}`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(item.id)}</span><span class="dock-label">${item.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.dining.serveItem(item.id, this.selectedTeaSeat);
        });
        foodRow.appendChild(btn);
      });

      const guestBtn = document.createElement('button');
      guestBtn.type = 'button';
      guestBtn.tabIndex = -1;
      guestBtn.className = 'dock-btn';
      guestBtn.setAttribute('aria-label', 'Change Tea Party Guest');
      guestBtn.innerHTML = `<span class="btn-svg">${getIconSvg('friends')}</span><span class="dock-label">Guests</span>`;
      guestBtn.addEventListener('click', () =>
        this._openPicker({ target: 'seat', seatIndex: Math.max(0, this.selectedTeaSeat) }, 'pokemon')
      );
      foodRow.appendChild(guestBtn);

      dock.appendChild(foodRow);

      // Row 2: Quick Seat Picker (Seat 1..4 tap changes guest or selects all)
      const seatRow = document.createElement('div');
      seatRow.className = 'dock-row';
      seatRow.dataset.scrollStrip = 'true';
      for (let i = 0; i < 4; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = 'dock-btn';
        btn.style.minHeight = '54px';
        btn.setAttribute('aria-label', `Seat ${i + 1} Guest`);
        btn.innerHTML = `<span class="dock-label">Seat ${i + 1}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this._openPicker({ target: 'seat', seatIndex: i }, 'princess');
        });
        seatRow.appendChild(btn);
      }
      dock.appendChild(seatRow);
      return;
    }

    if (this.activeRoomId === 'kitchen') {
      // Row 1: 7 oversized single-tap ingredients
      const ingRow = document.createElement('div');
      ingRow.className = 'dock-row';
      ingRow.dataset.scrollStrip = 'true';
      KITCHEN_INGREDIENTS.forEach((ing) => {
        const selected = this.kitchen.selectedIngredients.includes(ing.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${selected ? 'is-active' : ''}`;
        btn.setAttribute('aria-label', `Add ${ing.name}`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(ing.id)}</span><span class="dock-label">${ing.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.kitchen.addIngredient(ing.id);
        });
        ingRow.appendChild(btn);
      });
      dock.appendChild(ingRow);

      // Row 2: Glowing Bake/Mix button + Serve button (when treat ready) + Buddy switcher
      const actRow = document.createElement('div');
      actRow.className = 'dock-row';
      actRow.dataset.scrollStrip = 'true';

      const bakeBtn = document.createElement('button');
      bakeBtn.type = 'button';
      bakeBtn.tabIndex = -1;
      bakeBtn.className = 'dock-btn bake-btn-glow';
      bakeBtn.setAttribute('aria-label', 'Bake and Mix Treat');
      bakeBtn.innerHTML = `<span class="btn-svg">${getIconSvg('bake_mix')}</span><span class="dock-label">Bake!</span>`;
      bakeBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.kitchen.bakeTreat();
      });
      actRow.appendChild(bakeBtn);

      if (this.kitchen.readyTreat) {
        const serveBtn = document.createElement('button');
        serveBtn.type = 'button';
        serveBtn.tabIndex = -1;
        serveBtn.className = 'dock-btn serve-btn-glow';
        serveBtn.setAttribute('aria-label', `Serve ${this.kitchen.readyTreat.name}`);
        serveBtn.innerHTML = `<span class="btn-svg">${getIconSvg(this.kitchen.readyTreat.id)}</span><span class="dock-label">Serve!</span>`;
        serveBtn.addEventListener('click', () => {
          this.sound.unlock();
          this.kitchen.serveTreat();
        });
        actRow.appendChild(serveBtn);
      }

      const buddyBtn = document.createElement('button');
      buddyBtn.type = 'button';
      buddyBtn.tabIndex = -1;
      buddyBtn.className = 'dock-btn';
      buddyBtn.setAttribute('aria-label', 'Choose Kitchen Buddy');
      buddyBtn.innerHTML = `<span class="btn-svg">${getIconSvg('friends')}</span><span class="dock-label">Buddy</span>`;
      buddyBtn.addEventListener('click', () => {
        this.sound.unlock();
        this._openPicker({ target: 'kitchen_buddy' }, 'headliners');
      });
      actRow.appendChild(buddyBtn);

      dock.appendChild(actRow);
      return;
    }

    if (this.activeRoomId === 'classroom') {
      const puzzle = this.classroom.puzzle;
      if (puzzle) {
        const ansRow = document.createElement('div');
        ansRow.className = 'dock-row';
        ansRow.dataset.scrollStrip = 'true';

        puzzle.choices.forEach((choice) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.tabIndex = -1;
          btn.setAttribute('aria-label', String(choice.label));

          if (puzzle.type === 'find_friend') {
            const pData = getPokemonByDex(choice.dex);
            btn.className = 'dock-btn';
            btn.style.minWidth = '84px';
            btn.innerHTML = `<span class="btn-svg">${pData ? getBuddyBadgeSvg({ ...pData, kind: 'pokemon' }) : getIconSvg('friends')}</span><span class="dock-label">${choice.label}</span>`;
          } else if (puzzle.type === 'how_many') {
            btn.className = 'dock-btn number-btn';
            btn.textContent = String(choice.label);
          } else {
            btn.className = 'dock-btn';
            btn.style.minWidth = '84px';
            btn.innerHTML = `<span class="paint-splat-dot" style="background:${choice.color}; border-color:#ffffff;"></span><span class="dock-label">${choice.label}</span>`;
          }

          btn.addEventListener('click', () => {
            this.sound.unlock();
            const res = this.classroom.answer(choice.value);
            if (!res.correct) {
              btn.classList.remove('wiggle-soft');
              void btn.offsetWidth;
              btn.classList.add('wiggle-soft');
              window.setTimeout(() => btn.classList.remove('wiggle-soft'), 460);
            } else {
              const stickerEl = document.getElementById('classroom-sticker-count');
              if (stickerEl) {
                stickerEl.textContent = String(res.stickers ?? this.save.classroom?.stickers ?? 0);
              }
            }
          });
          ansRow.appendChild(btn);
        });
        dock.appendChild(ansRow);
      }

      // Row 2: Puzzle Type Switcher
      const modeRow = document.createElement('div');
      modeRow.className = 'dock-row';
      modeRow.dataset.scrollStrip = 'true';
      [
        { id: 'find_friend', label: 'Find', icon: 'puzzle_eye' },
        { id: 'how_many', label: 'Count', icon: 'blocks_123' },
        { id: 'color_match', label: 'Color', icon: 'palette' },
      ].forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${this.classroom.puzzleType === m.id ? 'is-active' : ''}`;
        btn.style.minHeight = '58px';
        btn.setAttribute('aria-label', `${m.label} Puzzle`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(m.icon)}</span><span class="dock-label">${m.label}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.classroom.startPuzzle(m.id);
        });
        modeRow.appendChild(btn);
      });
      dock.appendChild(modeRow);
      return;
    }

    if (this.activeRoomId === 'living') {
      // Row 1: 4 oversized TV remote channel pills
      const chRow = document.createElement('div');
      chRow.className = 'dock-row';
      chRow.dataset.scrollStrip = 'true';
      TV_CHANNELS.forEach((ch) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${this.living.activeChannelId === ch.id ? 'is-active' : ''}`;
        btn.setAttribute('aria-label', `Watch ${ch.name}`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(ch.icon)}</span><span class="dock-label">${ch.shortName}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.living.selectChannel(ch.id);
          this._renderDock();
        });
        chRow.appendChild(btn);
      });
      dock.appendChild(chRow);

      // Row 2: Next Show + Sparkle Applause + Sofa Buddy switcher
      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'dock-row';
      ctrlRow.dataset.scrollStrip = 'true';

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.tabIndex = -1;
      nextBtn.className = 'dock-btn';
      nextBtn.setAttribute('aria-label', 'Next TV Show');
      nextBtn.innerHTML = `<span class="btn-svg">${getIconSvg('next_show')}</span><span class="dock-label">Next</span>`;
      nextBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.living.nextVignette();
      });
      ctrlRow.appendChild(nextBtn);

      const appBtn = document.createElement('button');
      appBtn.type = 'button';
      appBtn.tabIndex = -1;
      appBtn.className = 'dock-btn applause-btn-glow';
      appBtn.setAttribute('aria-label', 'Sparkle Applause');
      appBtn.innerHTML = `<span class="btn-svg">${getIconSvg('applause')}</span><span class="dock-label">Applause!</span>`;
      appBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.living.triggerApplause();
      });
      ctrlRow.appendChild(appBtn);

      const buddyBtn = document.createElement('button');
      buddyBtn.type = 'button';
      buddyBtn.tabIndex = -1;
      buddyBtn.className = 'dock-btn';
      buddyBtn.setAttribute('aria-label', 'Choose Sofa Buddy');
      buddyBtn.innerHTML = `<span class="btn-svg">${getIconSvg('friends')}</span><span class="dock-label">Buddy</span>`;
      buddyBtn.addEventListener('click', () => {
        this.sound.unlock();
        this._openPicker({ target: 'buddy' }, 'headliners');
      });
      ctrlRow.appendChild(buddyBtn);

      dock.appendChild(ctrlRow);
    }
  }

  _openPicker(mode, initialTab) {
    this.pickerMode = mode;
    this.pickerTab = initialTab;
    const title =
      mode.target === 'princess'
        ? 'Choose Princess'
        : mode.target === 'seat'
          ? `Seat ${(mode.seatIndex ?? 0) + 1} Guest`
          : mode.target === 'kitchen_buddy'
            ? 'Kitchen Buddy'
            : 'Choose Buddy';
    document.getElementById('picker-title').textContent = title;
    document.getElementById('picker-overlay').classList.remove('hidden');
    this._renderPicker();
  }

  _closePicker() {
    this.pickerMode = null;
    document.getElementById('picker-overlay').classList.add('hidden');
  }

  _renderPicker() {
    const tabsEl = document.getElementById('picker-tabs');
    const gridEl = document.getElementById('picker-grid');
    tabsEl.innerHTML = '';
    gridEl.innerHTML = '';

    const tabs =
      this.pickerMode?.target === 'princess'
        ? [{ id: 'princess', label: 'Princesses (15)' }]
        : this.pickerMode?.target === 'buddy'
          ? [
              { id: 'animals', label: 'Pets (3)' },
              { id: 'headliners', label: 'Cute Stars (12)' },
              { id: 'pokemon', label: 'All Cute (42)' },
              { id: 'paw', label: 'Friends (20)' },
            ]
          : this.pickerMode?.target === 'kitchen_buddy'
            ? [
                { id: 'animals', label: 'Pets (3)' },
                { id: 'headliners', label: 'Cute Stars (12)' },
                { id: 'pokemon', label: 'All Cute (42)' },
              ]
            : [
                { id: 'princess', label: 'Princesses (15)' },
                { id: 'animals', label: 'Pets (3)' },
                { id: 'pokemon', label: 'Cute Pokemon (42)' },
                { id: 'paw', label: 'Friends (20)' },
              ];

    tabs.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.className = `tab-btn ${this.pickerTab === t.id ? 'is-active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.pickerTab = t.id;
        this._renderPicker();
      });
      tabsEl.appendChild(btn);
    });

    let items = [];
    if (this.pickerTab === 'princess') {
      items = PRINCESSES.map((p) => ({
        ref: { kind: 'princess', id: p.id },
        name: p.name,
        svg: getPrincessBadgeSvg(p),
      }));
    } else if (this.pickerTab === 'animals') {
      items = ANIMALS.map((a) => ({
        ref: { kind: 'animal', id: a.id },
        name: a.name,
        svg: getBuddyBadgeSvg({ ...a, kind: 'animal' }),
      }));
    } else if (this.pickerTab === 'headliners') {
      items = HEADLINER_POKEMON.map((p) => ({
        ref: { kind: 'pokemon', id: String(p.dex) },
        name: p.name,
        svg: getBuddyBadgeSvg({ ...p, kind: 'pokemon' }),
      }));
    } else if (this.pickerTab === 'pokemon') {
      items = POKEMON_CUTE_MANIFEST.map((p) => ({
        ref: { kind: 'pokemon', id: String(p.dex) },
        name: p.name,
        svg: getBuddyBadgeSvg({ ...p, kind: 'pokemon' }),
      }));
    } else if (this.pickerTab === 'paw') {
      items = PAW_PATROL.map((f) => ({
        ref: { kind: 'paw_patrol', id: f.id },
        name: f.name,
        svg: getBuddyBadgeSvg({ ...f, kind: 'paw_patrol' }),
      }));
    }

    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.className = 'picker-item';
      btn.setAttribute('aria-label', item.name);
      btn.innerHTML = `<span class="picker-item-svg">${item.svg}</span><span class="picker-item-name">${item.name}</span>`;
      btn.addEventListener('click', () => {
        this.sound.unlock();
        if (this.pickerMode?.target === 'princess') {
          this.save.activePrincess = item.ref.id;
          this.save.favoritePrincess = item.ref.id;
          this.save = persistSave(this.save);
          this.bedroom.setPrincess(item.ref.id);
          this.kitchen.setPrincess(item.ref.id);
          this.classroom.setPrincess(item.ref.id);
          this.living.setPrincess(item.ref.id);
        } else if (this.pickerMode?.target === 'buddy') {
          this.save.activeBuddy = item.ref;
          this.save = persistSave(this.save);
          this.bedroom.setBuddy(item.ref);
          this.living.setBuddy(item.ref);
        } else if (this.pickerMode?.target === 'kitchen_buddy') {
          this.kitchen.setBuddy(item.ref);
        } else if (this.pickerMode?.target === 'seat') {
          this.dining.setSeatGuest(this.pickerMode.seatIndex ?? 0, item.ref);
        }
        this._closePicker();
        this._renderDock();
      });
      gridEl.appendChild(btn);
    });
  }

  _openParentModal() {
    this._refreshSoundUI();
    this._refreshSyncInfo();
    document.getElementById('parent-modal').classList.remove('hidden');
  }

  _closeParentModal() {
    document.getElementById('parent-modal').classList.add('hidden');
  }

  _refreshSoundUI() {
    const muted = this.sound.muted;
    const svg = getIconSvg(muted ? 'sound_off' : 'sound_on');
    document.getElementById('icon-sound-state').innerHTML = svg;
    const hudMute = document.getElementById('icon-hud-mute');
    if (hudMute) hudMute.innerHTML = svg;
    document.getElementById('label-sound-state').textContent = muted ? 'Sound Off' : 'Sound On';
  }

  _refreshSyncInfo() {
    const info = getCloudSyncInfo();
    const el = document.getElementById('sync-status-text');
    el.textContent = info.trackerReady ? 'Ready for Cloud Backup' : 'Saved on device';
  }

  _refreshKitchenPill() {
    const slotsEl = document.getElementById('kitchen-slots');
    const labelEl = document.getElementById('kitchen-treat-label');
    if (!slotsEl || !labelEl) return;
    slotsEl.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const ingId = this.kitchen.selectedIngredients[i];
      const dot = document.createElement('span');
      dot.className = `ing-slot-dot ${ingId ? 'is-filled' : ''}`;
      if (ingId) dot.innerHTML = getIconSvg(ingId);
      slotsEl.appendChild(dot);
    }
    if (this.kitchen.readyTreat) {
      labelEl.textContent = this.kitchen.readyTreat.name;
    } else if (this.kitchen.selectedIngredients.length > 0) {
      labelEl.textContent = 'Ready to Bake!';
    } else {
      const baked = this.save.kitchen?.totalBaked || 0;
      labelEl.textContent = baked > 0 ? `${baked} Baked` : 'Pick 1-3!';
    }
  }

  _onClassroomPuzzleUpdate(puzzle) {
    const promptEl = document.getElementById('classroom-prompt');
    if (promptEl && puzzle?.prompt) promptEl.textContent = puzzle.prompt;
    const stickerEl = document.getElementById('classroom-sticker-count');
    if (stickerEl) stickerEl.textContent = String(this.save.classroom?.stickers || 0);
    if (this.activeRoomId === 'classroom') {
      this._renderDock();
    }
  }

  _onTvChannelChange({ channel, vignette, hasShiny }) {
    const chEl = document.getElementById('tv-channel-label');
    const vigEl = document.getElementById('tv-vignette-label');
    const shEl = document.getElementById('tv-shiny-badge');
    if (chEl && channel) {
      chEl.textContent = channel.shortName;
      chEl.style.background = channel.color;
    }
    if (vigEl && vignette) vigEl.textContent = vignette.title;
    if (shEl) shEl.classList.toggle('hidden', !hasShiny);
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
  }

  _startLoop() {
    const tick = (now) => {
      if (document.hidden) {
        this.lastTime = now;
        this.rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;

      // Smooth damped camera transition
      const lerpFactor = Math.min(1, dt * 6.5);
      this.camera.position.lerp(this.camPosGoal, lerpFactor);
      this.camTargetCurrent.lerp(this.camTargetGoal, lerpFactor);
      this.camera.lookAt(this.camTargetCurrent);

      this.bedroom.update(dt, this.elapsed);
      this.dining.update(dt, this.elapsed);
      this.kitchen.update(dt, this.elapsed);
      this.classroom.update(dt, this.elapsed);
      this.living.update(dt, this.elapsed, this.activeRoomId);
      this.particles.update(dt);

      // Update offscreen WebGLRenderTarget TV screen (~30 fps, paused outside Living Room / background)
      this.living.renderTV(this.renderer, this.activeRoomId, dt);

      this.renderer.render(this.scene, this.camera);
      this.classroom.renderPiP(this.renderer, this.activeRoomId);

      // Gentle throttle on software WebGL so headless screenshots stay responsive
      if (this.isSoftwareGl) {
        window.setTimeout(() => {
          this.rafId = requestAnimationFrame(tick);
        }, 40);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__princessHouseApp = new PrincessHouseApp();
});

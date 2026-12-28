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
  getCharacterByRef,
} from './core/assetManifest.js';
import { defaultRoomRegistry } from './core/roomRegistry.js';
import {
  loadSave,
  persistSave,
  addLove,
  getLoveProgressPercent,
  getOutfitForPrincess,
  getPrincessForRoom,
  setPrincessForRoom,
  GREENHOUSE_SEEDS,
} from './core/saveSystem.js';
import { SoundEngine } from './core/audio.js';
import {
  installLockdown,
  enterFullscreenAndLock,
} from './core/lockdown.js';
import { getIconSvg, getPrincessBadgeSvg, getBuddyBadgeSvg } from './core/icons.js';
import { PortraitService } from './core/portraits.js';
import { setupLighting, detectSoftwareWebGL } from './scene/lighting.js';
import { ParticleSystem } from './scene/particles.js';
import { ModelLoaderService } from './scene/modelNormalizer.js';
import { buildDollhouse } from './scene/dollhouse.js';
import { BedroomRoomController } from './rooms/bedroomRoom.js';
import { DiningRoomController } from './rooms/diningRoom.js';
import { KitchenRoomController } from './rooms/kitchenRoom.js';
import { ClassroomRoomController } from './rooms/classroomRoom.js';
import { LivingRoomController } from './rooms/livingRoom.js';
import { GreenhouseRoomController } from './rooms/greenhouseRoom.js';
import { PetPatioRoomController } from './rooms/petPatioRoom.js';
import { ArtRoomController, ART_SWATCHES, ART_BRUSHES } from './rooms/artRoom.js';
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
    this.pickerMode = null; // { target: 'princess' | 'buddy' | 'seat' | 'kitchen_buddy' | 'patio_visitor', roomId?: string, seatIndex?: number }
    this.pickerTab = 'princess';
    this.selectedTeaSeat = -1; // -1 serves all 4 friends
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
    document.getElementById('icon-close-picker').innerHTML = getIconSvg('close');
    document.getElementById('icon-stub-home').innerHTML = getIconSvg('house');
    document.getElementById('icon-celeb-crown').innerHTML = getIconSvg('crown');
    document.getElementById('icon-sticker-star').innerHTML = getIconSvg('sticker_star');
    document.getElementById('tv-shiny-badge').innerHTML = getIconSvg('sparkle');
    document.getElementById('icon-gh-bloom').innerHTML = getIconSvg('greenhouse');
    document.getElementById('icon-easel-focus').innerHTML = getIconSvg('easel_focus');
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
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 360);
    this.camera.position.copy(this.camPosGoal);
    this.camera.lookAt(this.camTargetCurrent);

    this.lighting = setupLighting(this.scene, this.renderer, THREE, { isSoftwareGl: this.isSoftwareGl });
    this.particles = new ParticleSystem(this.scene, THREE, 72);
    this.loader = new ModelLoaderService(THREE);
    this.portraits = new PortraitService({
      renderer: this.renderer,
      loader: this.loader,
      THREE,
    });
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
    this.greenhouse = new GreenhouseRoomController({
      ...commonDeps,
      onStateChange: () => {
        if (this.activeRoomId === 'greenhouse') {
          this._refreshGreenhousePill();
          this._renderDock();
        }
      },
    });
    this.petPatio = new PetPatioRoomController({
      ...commonDeps,
      onStateChange: () => {
        if (this.activeRoomId === 'pet_patio') {
          this._renderDock();
        }
      },
    });
    this.artRoom = new ArtRoomController({
      ...commonDeps,
      onStateChange: () => {
        if (this.activeRoomId === 'art_room') {
          this._refreshArtRoomUI();
          this._applyCameraFramingForRoom('art_room');
          this._renderDock();
        }
      },
    });

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this._paintingPointerId = null;
  }

  async _boot() {
    const fill = document.getElementById('loading-bar-fill');
    if (fill) fill.style.width = '30%';

    // Eagerly mount active princess, buddy, and rooms (Puppy eager; Kitten/Bunny lazy + bouncing silhouette)
    await Promise.all([
      this.bedroom.syncFromSave().then(() => {
        if (fill) fill.style.width = '48%';
      }),
      this.dining.syncFromSave().then(() => {
        if (fill) fill.style.width = '60%';
      }),
      this.kitchen.syncFromSave().then(() => {
        if (fill) fill.style.width = '70%';
      }),
      this.classroom.syncFromSave().then(() => {
        if (fill) fill.style.width = '76%';
      }),
      this.living.syncFromSave().then(() => {
        if (fill) fill.style.width = '82%';
      }),
      this.greenhouse.syncFromSave().then(() => {
        if (fill) fill.style.width = '88%';
      }),
      this.petPatio.syncFromSave().then(() => {
        if (fill) fill.style.width = '94%';
      }),
      this.artRoom.syncFromSave().then(() => {
        if (fill) fill.style.width = '98%';
      }),
    ]);

    if (fill) fill.style.width = '100%';
    document.getElementById('loading-bar-wrap').classList.add('hidden');
    document.getElementById('btn-play').classList.remove('hidden');

    // Warm up priority portraits for initial room princess & active Buddy (respects strict_lazy for Bunny)
    const warmPrincessIds = new Set(
      ['bedroom', 'dining', 'kitchen', 'classroom', 'living', 'greenhouse', 'pet_patio', 'art_room']
        .map((rid) => getPrincessForRoom(this.save, rid))
    );
    warmPrincessIds.forEach((pid) => {
      this.portraits.requestPortrait({ kind: 'princess', id: pid }, { priority: true });
    });
    this.portraits.requestPortrait(this.save.activeBuddy, { priority: true });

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
  }

  _bindEvents() {
    installLockdown({
      onBackPress: () => {
        if (this.pickerMode) this._closePicker();
        else if (this.activeRoomId !== 'overview') {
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

    document.getElementById('btn-sound-toggle').addEventListener('click', () => {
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

    const easelFocusBtn = document.getElementById('btn-easel-focus');
    if (easelFocusBtn) {
      easelFocusBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.artRoom.toggleEaselFocus();
      });
    }

    // 3D canvas pointer handlers (supports UV finger-painting in Art Room + taps in all rooms)
    this.canvas.addEventListener('pointerdown', (e) => this._onCanvasPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this._onCanvasPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this._onCanvasPointerUp(e));
    this.canvas.addEventListener('pointercancel', () => {
      this._paintingPointerId = null;
      this.artRoom.endStroke();
    });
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
    const useEaselCam = roomId === 'art_room' && this.artRoom?.easelFocused && room.easelCamera;
    const camCfg = useEaselCam ? room.easelCamera : room.camera;
    const [px, py, pz] = camCfg.pos;
    const [tx, ty, tz] = camCfg.target;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    // Pull back on tall portrait phones so full 8-room dollhouse / focused rooms fit comfortably
    const maxZoom = roomId === 'living' ? 2.65 : roomId === 'overview' ? 3.55 : 2.15;
    const baseFactor = roomId === 'living' ? 1.24 : roomId === 'overview' ? 1.56 : 1.15;
    const zoomFactor = aspect < 1 ? Math.min(maxZoom, baseFactor / aspect) : 1.0;
    const dz = (pz - tz) * zoomFactor;
    this.camPosGoal.set(px, py + (aspect < 1 && !useEaselCam ? 0.35 : 0), tz + dz);
    this.camTargetGoal.set(tx, ty, tz);
  }

  goToRoom(roomId, { silent = false } = {}) {
    const room = this.roomRegistry.getRoom(roomId);
    if (!room) return;
    this._closePicker();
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
    const ghPill = document.getElementById('greenhouse-pill');
    const easelBtn = document.getElementById('btn-easel-focus');

    if (pipWrap) pipWrap.classList.toggle('hidden', roomId !== 'classroom');
    if (bowlPill) bowlPill.classList.toggle('hidden', roomId !== 'kitchen');
    if (tvPill) tvPill.classList.toggle('hidden', roomId !== 'living');
    if (ghPill) ghPill.classList.toggle('hidden', roomId !== 'greenhouse');
    if (easelBtn) easelBtn.classList.toggle('hidden', roomId !== 'art_room');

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
      stubCard.classList.add('hidden');
    }

    if (roomId === 'dining') {
      // Automatically present any baked treat transferred from the Kitchen!
      this.dining.presentPendingTeaTreat();
    } else if (roomId === 'kitchen') {
      this._refreshKitchenPill();
    } else if (roomId === 'greenhouse') {
      this._refreshGreenhousePill();
    } else if (roomId === 'art_room') {
      this._refreshArtRoomUI();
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

  _updatePointerRay(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
  }

  _onCanvasPointerDown(e) {
    if (!this.started || this.pickerMode) return;
    if (!document.getElementById('parent-modal').classList.contains('hidden')) return;
    if (this.activeRoomId !== 'art_room') return;

    this.sound.unlock();
    this._updatePointerRay(e);
    const hits = this.raycaster.intersectObject(this.artRoom.getEaselObject(), false);
    if (hits.length > 0 && hits[0].uv) {
      this._paintingPointerId = e.pointerId;
      this.artRoom.paintAtUv(hits[0].uv, { isDown: true });
    }
  }

  _onCanvasPointerMove(e) {
    if (this.activeRoomId !== 'art_room' || this._paintingPointerId !== e.pointerId) return;
    this._updatePointerRay(e);
    const hits = this.raycaster.intersectObject(this.artRoom.getEaselObject(), false);
    if (hits.length > 0 && hits[0].uv) {
      this.artRoom.paintAtUv(hits[0].uv, { isDown: false });
    }
  }

  _onCanvasPointerUp(e) {
    if (this._paintingPointerId === e.pointerId) {
      this._paintingPointerId = null;
      this.artRoom.endStroke();
      return;
    }
    this._onCanvasTap(e);
  }

  _onCanvasTap(e) {
    if (!this.started || this.pickerMode) return;
    if (!document.getElementById('parent-modal').classList.contains('hidden')) return;

    this.sound.unlock();
    this._updatePointerRay(e);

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
      return;
    }

    if (this.activeRoomId === 'greenhouse') {
      const hits = this.raycaster.intersectObjects(this.greenhouse.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.interactKind) obj = obj.parent;
        const kind = obj?.userData?.interactKind;
        if (kind === 'greenhouse_pot' && typeof obj.userData.potIndex === 'number') {
          this.greenhouse.interactPot(obj.userData.potIndex);
        } else if (kind === 'greenhouse_can') {
          this.greenhouse.waterAll();
        } else if (kind === 'greenhouse_princess' && this.greenhouse.princessAnimator) {
          this.greenhouse.princessAnimator.triggerWave(1.0);
          this.sound.playWave();
        } else if (kind === 'greenhouse_buddy' && this.greenhouse.buddyAnimator) {
          this.greenhouse.buddyAnimator.triggerBounce(0.7);
          this.sound.playLoveHeart();
        }
      }
      return;
    }

    if (this.activeRoomId === 'pet_patio') {
      const hits = this.raycaster.intersectObjects(this.petPatio.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.interactKind) obj = obj.parent;
        const kind = obj?.userData?.interactKind;
        if (kind === 'patio_bubble') {
          this.petPatio.popBubble(obj);
        } else if (kind === 'patio_ball') {
          this.petPatio.tossBall();
        } else if (kind === 'patio_buddy' || kind === 'patio_visitor') {
          this.petPatio.brushFriends();
        } else if (kind === 'patio_princess' && this.petPatio.princessAnimator) {
          this.petPatio.princessAnimator.triggerWave(1.0);
          this.sound.playWave();
        }
      }
      return;
    }

    if (this.activeRoomId === 'art_room') {
      const hits = this.raycaster.intersectObjects(this.artRoom.getInteractiveObjects(), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData?.interactKind) obj = obj.parent;
        const kind = obj?.userData?.interactKind;
        if (kind === 'art_princess' && this.artRoom.princessAnimator) {
          this.artRoom.princessAnimator.triggerWave(1.0);
          this.sound.playWave();
        } else if (kind === 'art_buddy' && this.artRoom.buddyAnimator) {
          this.artRoom.buddyAnimator.triggerBounce(0.7);
          this.sound.playLoveHeart();
        }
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
      const bedroomPid = getPrincessForRoom(this.save, 'bedroom');
      const outfit = getOutfitForPrincess(this.save, bedroomPid);

      // Row 1: Princess Switcher + Buddy Switcher + Accessories
      const row = document.createElement('div');
      row.className = 'dock-row';
      row.dataset.scrollStrip = 'true';

      row.appendChild(this._createPrincessSwitchButton('bedroom'));

      const buddyData = getCharacterByRef(this.save.activeBuddy);
      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.tabIndex = -1;
      bBtn.className = 'dock-btn';
      bBtn.setAttribute('aria-label', 'Choose Buddy');
      bBtn.innerHTML = `<span class="btn-svg"></span><span class="dock-label">Buddy</span>`;
      this.portraits.applyPortraitToContainer(
        bBtn.querySelector('.btn-svg'),
        this.save.activeBuddy,
        buddyData ? getBuddyBadgeSvg(buddyData) : getIconSvg('friends'),
        { priority: true, alt: buddyData?.name || 'Buddy' }
      );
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
          this._refreshAllOutfits();
          this._renderDock();
        });
        row.appendChild(btn);
      });
      dock.appendChild(row);

      // Row 2: Real Dress Color Swatches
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
        btn.setAttribute('aria-label', `${sw.name} Dress Color`);
        const dotStyle = sw.isOriginal
          ? 'background:linear-gradient(135deg,#ffffff 0%,#f5e9f3 50%,#e2f2ff 100%);border:2px solid #c9a7c7'
          : `background:${sw.color}`;
        btn.innerHTML = `<span class="swatch-dot" style="${dotStyle}"></span><span class="dock-label">${sw.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.bedroom.onSelectDressAccent(sw.id);
          this._refreshAllOutfits();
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
      seatRow.appendChild(this._createPrincessSwitchButton('dining'));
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

        const teaBtn = document.createElement('button');
        teaBtn.type = 'button';
        teaBtn.tabIndex = -1;
        teaBtn.className = 'dock-btn tea-transfer-glow';
        teaBtn.setAttribute('aria-label', `Bring ${this.kitchen.readyTreat.name} to Tea Party`);
        teaBtn.innerHTML = `<span class="btn-svg">${getIconSvg('tea_transfer')}</span><span class="dock-label">Tea Party!</span>`;
        teaBtn.addEventListener('click', () => {
          this.sound.unlock();
          const moved = this.kitchen.transferToTeaParty();
          if (moved) this.goToRoom('dining');
        });
        actRow.appendChild(teaBtn);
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

      actRow.appendChild(this._createPrincessSwitchButton('kitchen'));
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
            btn.innerHTML = `<span class="btn-svg"></span><span class="dock-label">${choice.label}</span>`;
            if (pData) {
              this.portraits.applyPortraitToContainer(
                btn.querySelector('.btn-svg'),
                { kind: 'pokemon', id: String(pData.dex) },
                getBuddyBadgeSvg({ ...pData, kind: 'pokemon' }),
                { priority: true, alt: pData.name }
              );
            } else {
              btn.querySelector('.btn-svg').innerHTML = getIconSvg('friends');
            }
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
      modeRow.appendChild(this._createPrincessSwitchButton('classroom'));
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

      ctrlRow.appendChild(this._createPrincessSwitchButton('living'));
      dock.appendChild(ctrlRow);
      return;
    }

    if (this.activeRoomId === 'greenhouse') {
      // Row 1: 5 seed chips
      const seedRow = document.createElement('div');
      seedRow.className = 'dock-row';
      seedRow.dataset.scrollStrip = 'true';
      GREENHOUSE_SEEDS.forEach((seed) => {
        const active = this.greenhouse.selectedSeedId === seed.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${active ? 'is-active' : ''}`;
        btn.setAttribute('aria-label', `Select ${seed.name} Seed`);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(seed.icon)}</span><span class="dock-label">${seed.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.greenhouse.selectSeed(seed.id);
        });
        seedRow.appendChild(btn);
      });
      dock.appendChild(seedRow);

      // Row 2: Water All + Harvest + Buddy
      const actRow = document.createElement('div');
      actRow.className = 'dock-row';
      actRow.dataset.scrollStrip = 'true';

      const waterBtn = document.createElement('button');
      waterBtn.type = 'button';
      waterBtn.tabIndex = -1;
      waterBtn.className = 'dock-btn water-btn-glow';
      waterBtn.setAttribute('aria-label', 'Water Plants');
      waterBtn.innerHTML = `<span class="btn-svg">${getIconSvg('watering_can')}</span><span class="dock-label">Water!</span>`;
      waterBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.greenhouse.waterAll();
      });
      actRow.appendChild(waterBtn);

      const harvBtn = document.createElement('button');
      harvBtn.type = 'button';
      harvBtn.tabIndex = -1;
      harvBtn.className = 'dock-btn bake-btn-glow';
      harvBtn.setAttribute('aria-label', 'Harvest Blooms');
      harvBtn.innerHTML = `<span class="btn-svg">${getIconSvg('harvest_basket')}</span><span class="dock-label">Pick!</span>`;
      harvBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.greenhouse.harvestAll();
      });
      actRow.appendChild(harvBtn);

      actRow.appendChild(this._createPrincessSwitchButton('greenhouse'));
      dock.appendChild(actRow);
      return;
    }

    if (this.activeRoomId === 'pet_patio') {
      const row = document.createElement('div');
      row.className = 'dock-row';
      row.dataset.scrollStrip = 'true';

      [
        { label: 'Ball', icon: 'fetch_ball', fn: () => this.petPatio.tossBall() },
        { label: 'Bubbles', icon: 'bubble_wand', fn: () => this.petPatio.blowBubbles() },
        { label: 'Brush', icon: 'brush_pet', fn: () => this.petPatio.brushFriends() },
        { label: 'Rest', icon: 'rest_bed', fn: () => this.petPatio.cozyRest() },
      ].forEach((act) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = 'dock-btn';
        btn.setAttribute('aria-label', act.label);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(act.icon)}</span><span class="dock-label">${act.label}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          act.fn();
        });
        row.appendChild(btn);
      });

      const visitorRef = this.save.petPatio?.visitingFriend || { kind: 'pokemon', id: '133' };
      const visitorData = getCharacterByRef(visitorRef);
      const visBtn = document.createElement('button');
      visBtn.type = 'button';
      visBtn.tabIndex = -1;
      visBtn.className = 'dock-btn';
      visBtn.setAttribute('aria-label', 'Choose Visiting Friend');
      visBtn.innerHTML = `<span class="btn-svg"></span><span class="dock-label">Friend</span>`;
      this.portraits.applyPortraitToContainer(
        visBtn.querySelector('.btn-svg'),
        visitorRef,
        visitorData ? getBuddyBadgeSvg(visitorData) : getIconSvg('friends'),
        { priority: true, alt: visitorData?.name || 'Friend' }
      );
      visBtn.addEventListener('click', () => {
        this.sound.unlock();
        this._openPicker({ target: 'patio_visitor' }, 'animals');
      });
      row.appendChild(visBtn);

      row.appendChild(this._createPrincessSwitchButton('pet_patio'));
      dock.appendChild(row);
      return;
    }

    if (this.activeRoomId === 'art_room') {
      // Row 1: 6 pastel color swatches
      const swRow = document.createElement('div');
      swRow.className = 'dock-row';
      swRow.dataset.scrollStrip = 'true';
      ART_SWATCHES.forEach((sw) => {
        const active = this.artRoom.brushColor === sw.color && this.artRoom.brushMode !== 'rainbow';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${active ? 'is-active' : ''}`;
        btn.style.minWidth = '58px';
        btn.style.minHeight = '58px';
        btn.setAttribute('aria-label', `${sw.name} Paint`);
        btn.innerHTML = `<span class="art-swatch-dot" style="background:${sw.color}"></span><span class="dock-label">${sw.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.artRoom.setBrushColor(sw.color);
        });
        swRow.appendChild(btn);
      });
      dock.appendChild(swRow);

      // Row 2: Brush / Rainbow / 3 Stamps + Hang! + Clear
      const toolRow = document.createElement('div');
      toolRow.className = 'dock-row';
      toolRow.dataset.scrollStrip = 'true';
      ART_BRUSHES.forEach((br) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = `dock-btn ${this.artRoom.brushMode === br.id ? 'is-active' : ''}`;
        btn.setAttribute('aria-label', br.name);
        btn.innerHTML = `<span class="btn-svg">${getIconSvg(br.icon)}</span><span class="dock-label">${br.name}</span>`;
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this.artRoom.setBrushMode(br.id);
        });
        toolRow.appendChild(btn);
      });

      const hangBtn = document.createElement('button');
      hangBtn.type = 'button';
      hangBtn.tabIndex = -1;
      hangBtn.className = 'dock-btn hang-btn-glow';
      hangBtn.setAttribute('aria-label', 'Hang Painting on Wall');
      hangBtn.innerHTML = `<span class="btn-svg">${getIconSvg('hang_art')}</span><span class="dock-label">Hang!</span>`;
      hangBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.artRoom.hangArt();
      });
      toolRow.appendChild(hangBtn);

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.tabIndex = -1;
      clearBtn.className = 'dock-btn';
      clearBtn.setAttribute('aria-label', 'Clear Easel');
      clearBtn.innerHTML = `<span class="btn-svg">${getIconSvg('clear_canvas')}</span><span class="dock-label">Clear</span>`;
      clearBtn.addEventListener('click', () => {
        this.sound.unlock();
        this.artRoom.clearCanvas();
      });
      toolRow.appendChild(clearBtn);

      toolRow.appendChild(this._createPrincessSwitchButton('art_room'));
      dock.appendChild(toolRow);
    }
  }

  _createPrincessSwitchButton(roomId) {
    const pid = getPrincessForRoom(this.save, roomId);
    const princessData = getPrincessById(pid);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = 'dock-btn';
    btn.setAttribute('aria-label', `Switch Princess in ${roomId}`);
    btn.innerHTML = `<span class="btn-svg"></span><span class="dock-label">Princess</span>`;
    this.portraits.applyPortraitToContainer(
      btn.querySelector('.btn-svg'),
      { kind: 'princess', id: princessData.id },
      getPrincessBadgeSvg(princessData),
      { priority: true, alt: princessData.name }
    );
    btn.addEventListener('click', () => {
      this.sound.unlock();
      this._openPicker({ target: 'princess', roomId }, 'princess');
    });
    return btn;
  }

  _refreshAllOutfits() {
    this.dining.refreshOutfitVisuals();
    this.kitchen.refreshOutfitVisuals();
    this.classroom.refreshOutfitVisuals();
    this.living.refreshOutfitVisuals();
    this.greenhouse.refreshOutfitVisuals();
    this.petPatio.refreshOutfitVisuals();
    this.artRoom.refreshOutfitVisuals();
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
            : mode.target === 'patio_visitor'
              ? 'Visiting Friend'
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
      btn.innerHTML = `<span class="picker-item-svg"></span><span class="picker-item-name">${item.name}</span>`;
      this.portraits.applyPortraitToContainer(
        btn.querySelector('.picker-item-svg'),
        item.ref,
        item.svg,
        { allowStrictLazy: false, alt: item.name }
      );
      btn.addEventListener('click', () => {
        this.sound.unlock();
        if (this.pickerMode?.target === 'princess') {
          const targetRoom = this.pickerMode.roomId || this.activeRoomId;
          setPrincessForRoom(this.save, targetRoom, item.ref.id);
          this.save = persistSave(this.save);
          this._setRoomPrincess(targetRoom, item.ref.id);
        } else if (this.pickerMode?.target === 'buddy') {
          this.save.activeBuddy = item.ref;
          this.save = persistSave(this.save);
          this.bedroom.setBuddy(item.ref);
          this.living.setBuddy(item.ref);
          this.greenhouse.setBuddy(item.ref);
          this.petPatio.setBuddy(item.ref);
          this.artRoom.setBuddy(item.ref);
        } else if (this.pickerMode?.target === 'kitchen_buddy') {
          this.kitchen.setBuddy(item.ref);
        } else if (this.pickerMode?.target === 'patio_visitor') {
          this.petPatio.setVisitor(item.ref);
        } else if (this.pickerMode?.target === 'seat') {
          this.dining.setSeatGuest(this.pickerMode.seatIndex ?? 0, item.ref);
        }
        this._closePicker();
        this._renderDock();
      });
      gridEl.appendChild(btn);
    });
  }

  _setRoomPrincess(roomId, princessId) {
    if (roomId === 'bedroom') this.bedroom.setPrincess(princessId);
    else if (roomId === 'dining') this.dining.setSeatGuest(0, { kind: 'princess', id: princessId });
    else if (roomId === 'kitchen') this.kitchen.setPrincess(princessId);
    else if (roomId === 'classroom') this.classroom.setPrincess(princessId);
    else if (roomId === 'living') this.living.setPrincess(princessId);
    else if (roomId === 'greenhouse') this.greenhouse.setPrincess(princessId);
    else if (roomId === 'pet_patio') this.petPatio.setPrincess(princessId);
    else if (roomId === 'art_room') this.artRoom.setPrincess(princessId);
  }

  _refreshSoundUI() {
    const muted = this.sound.muted;
    const svg = getIconSvg(muted ? 'sound_off' : 'sound_on');
    const btn = document.getElementById('btn-sound-toggle');
    const icon = document.getElementById('icon-sound-toggle');
    if (icon) icon.innerHTML = svg;
    if (btn) {
      btn.setAttribute('aria-label', muted ? 'Unmute Sound' : 'Mute Sound');
      btn.setAttribute('aria-pressed', String(muted));
      btn.classList.toggle('is-muted', muted);
    }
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

  _refreshGreenhousePill() {
    const labelEl = document.getElementById('greenhouse-count-label');
    if (!labelEl) return;
    const total = this.save.greenhouse?.harvestCount || 0;
    labelEl.textContent = total > 0 ? `${total} Grown` : 'Tap a Pot!';
  }

  _refreshArtRoomUI() {
    const btn = document.getElementById('btn-easel-focus');
    const lbl = document.getElementById('label-easel-focus');
    if (!btn || !lbl) return;
    const focused = Boolean(this.artRoom?.easelFocused);
    btn.classList.toggle('is-active', focused);
    lbl.textContent = focused ? 'Step Back' : 'Zoom In';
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
      this.greenhouse.update(dt, this.elapsed);
      this.petPatio.update(dt, this.elapsed);
      this.artRoom.update(dt, this.elapsed);
      this.particles.update(dt);

      // Process up to 2 background real GLB face portraits per frame (shared WebGLRenderer)
      this.portraits.pumpQueue(2);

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

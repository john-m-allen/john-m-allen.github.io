/* Princess House main ES module entry point. */
import {
  PRINCESSES,
  ANIMALS,
  HEADLINER_POKEMON,
  POKEMON_CUTE_MANIFEST,
  PAW_PATROL,
  TV_CHANNELS,
  getPrincessById,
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
} from './core/saveSystem.js';
import { SoundEngine } from './core/audio.js';
import {
  installLockdown,
  enterFullscreenAndLock,
} from './core/lockdown.js';
import { getIconSvg, getPrincessBadgeSvg, getBuddyBadgeSvg } from './core/icons.js';
import { PortraitService } from './core/portraits.js';
import { setupLighting, detectSoftwareWebGL, detectLowEndMobile } from './scene/lighting.js';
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
import { ArtRoomController } from './rooms/artRoom.js';
import { BallroomRoomController } from './rooms/ballroomRoom.js';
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
    this._tapDown = null;
    this._pickerLockedUntil = 0;
    this._pickerRevealTimer = 0;
    this._draggingBrushPointerId = null;
    this._brushDragStart = null;
    this._brushGroomedThisDrag = false;
    this._brushPlane =
      typeof THREE.Plane === 'function'
        ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.78)
        : null;
    this._brushHitPt = new THREE.Vector3();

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
    const brIcon = document.getElementById('icon-ballroom-sparkle');
    if (brIcon) brIcon.innerHTML = getIconSvg('sparkle');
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
    this.isLowEndMobile = detectLowEndMobile(this.renderer);
    const maxDpr = this.isSoftwareGl ? 1 : (this.isLowEndMobile ? 1.25 : 2);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    // Recover gracefully if Fire OS / Android WebView reclaims the GPU context in background
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._contextLost = true;
    }, false);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
      this._handleResize();
    }, false);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 360);
    this.camera.position.copy(this.camPosGoal);
    this.camera.lookAt(this.camTargetCurrent);

    this.lighting = setupLighting(this.scene, this.renderer, THREE, {
      isSoftwareGl: this.isSoftwareGl,
      isLowEndMobile: this.isLowEndMobile,
    });
    this.particles = new ParticleSystem(this.scene, THREE, this.isLowEndMobile ? 48 : 72);
    this.loader = new ModelLoaderService(THREE);
    if (this.isLowEndMobile) {
      this.loader.maxCacheEntries = 14;
    }
    this.portraits = new PortraitService({
      renderer: this.renderer,
      loader: this.loader,
      THREE,
    });
    this.dollhouse = buildDollhouse(this.scene, THREE);
    if (this.isLowEndMobile && this.dollhouse?.root) {
      // Keep hero character shadows crisp while skipping shadow pass on static dollhouse wall/prop meshes
      this.dollhouse.root.traverse((o) => {
        if (o.isMesh && o.castShadow) o.castShadow = false;
      });
    }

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
          this._applyCameraFramingForRoom('art_room');
          this._renderDock();
        }
      },
    });
    this.ballroom = new BallroomRoomController({
      ...commonDeps,
      onStateChange: () => {
        if (this.activeRoomId === 'ballroom') {
          this._refreshBallroomPill();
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
      ['bedroom', 'kitchen', 'classroom', 'living', 'greenhouse', 'pet_patio', 'art_room']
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

    document.getElementById('btn-close-picker').addEventListener('click', () => {
      if (performance.now() < this._pickerLockedUntil) return;
      this._closePicker();
    });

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

    // 3D canvas pointer handlers (supports UV finger-painting in Art Room + taps in all rooms)
    this.canvas.addEventListener('pointerdown', (e) => this._onCanvasPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this._onCanvasPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this._onCanvasPointerUp(e));
    this.canvas.addEventListener('pointercancel', () => {
      this._tapDown = null;
      this._paintingPointerId = null;
      this.artRoom.endStroke();
      if (this._draggingBrushPointerId !== null) {
        this._draggingBrushPointerId = null;
        this._brushDragStart = null;
        this._brushGroomedThisDrag = false;
        this.petPatio.endBrushDrag();
      }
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
    // Pull back on tall portrait phones so full dollhouse / focused rooms fit comfortably
    const maxZoom = roomId === 'living' ? 2.65 : roomId === 'overview' ? 3.55 : roomId === 'ballroom' ? 2.35 : 2.15;
    const baseFactor = roomId === 'living' ? 1.24 : roomId === 'overview' ? 1.56 : roomId === 'ballroom' ? 1.48 : 1.15;
    const zoomFactor = aspect < 1 ? Math.min(maxZoom, baseFactor / aspect) : 1.0;
    const dz = (pz - tz) * zoomFactor;
    this.camPosGoal.set(px, py + (aspect < 1 && !useEaselCam ? 0.35 : 0), tz + dz);
    this.camTargetGoal.set(tx, ty, tz);
  }

  goToRoom(roomId, { silent = false } = {}) {
    const room = this.roomRegistry.getRoom(roomId);
    if (!room) return;
    this._closePicker();
    const prevRoomId = this.activeRoomId;
    this.activeRoomId = roomId;
    document.body.dataset.room = roomId;
    this.save.activeRoom = roomId;
    this.save = persistSave(this.save);
    this._applyCameraFramingForRoom(roomId);

    this.dollhouse.root.visible = roomId !== 'ballroom';
    if (roomId === 'ballroom' && prevRoomId !== 'ballroom') {
      this.ballroom.enter();
    } else if (prevRoomId === 'ballroom' && roomId !== 'ballroom') {
      this.ballroom.leave();
    }

    const homeBtn = document.getElementById('btn-home');
    const titleBadge = document.getElementById('room-title-badge');
    const stubCard = document.getElementById('stub-card');
    const pipWrap = document.getElementById('classroom-pip-wrap');
    const bowlPill = document.getElementById('kitchen-bowl-pill');
    const tvPill = document.getElementById('tv-now-playing');
    const ghPill = document.getElementById('greenhouse-pill');
    const brPill = document.getElementById('ballroom-pill');

    if (pipWrap) pipWrap.classList.toggle('hidden', roomId !== 'classroom');
    if (bowlPill) bowlPill.classList.toggle('hidden', roomId !== 'kitchen');
    if (tvPill) tvPill.classList.toggle('hidden', roomId !== 'living');
    if (ghPill) ghPill.classList.toggle('hidden', roomId !== 'greenhouse');
    if (brPill) brPill.classList.toggle('hidden', roomId !== 'ballroom');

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
    } else if (roomId === 'ballroom') {
      this._refreshBallroomPill();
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

  _resolveHitActionNode(hits) {
    if (!hits || hits.length === 0) return null;
    const baseDist = hits[0].distance;
    let firstActionNode = null;
    for (let i = 0; i < hits.length; i++) {
      let obj = hits[i].object;
      while (obj && !obj.userData?.action && !obj.userData?.interactKind) obj = obj.parent;
      if (!obj) continue;
      if (!firstActionNode) firstActionNode = obj;
      const action = obj.userData?.action || '';
      if (action && !action.includes('_react_') && hits[i].distance <= baseDist + 0.35) {
        return obj;
      }
    }
    return firstActionNode;
  }

  _onCanvasPointerDown(e) {
    if (!this.started || this.pickerMode) return;
    this._tapDown = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };

    if (this.activeRoomId === 'pet_patio') {
      this.sound.unlock();
      this._updatePointerRay(e);
      const brushObj = this.petPatio.getBrushObject?.();
      if (brushObj) {
        const brushHits = this.raycaster.intersectObject(brushObj, true);
        if (brushHits.length > 0) {
          this._draggingBrushPointerId = e.pointerId;
          this._brushDragStart = { x: e.clientX, y: e.clientY };
          this._brushGroomedThisDrag = false;
          this.canvas.setPointerCapture?.(e.pointerId);
          this.petPatio.startBrushDrag?.();
          if (this._brushPlane && this.raycaster.ray.intersectPlane(this._brushPlane, this._brushHitPt)) {
            this.petPatio.moveBrushTo?.(this._brushHitPt);
          }
          return;
        }
      }
      return;
    }

    if (this.activeRoomId !== 'art_room') return;

    this.sound.unlock();
    this._updatePointerRay(e);
    const easelObj = this.artRoom.getEaselObject();
    const easelHits = easelObj ? this.raycaster.intersectObject(easelObj, false) : [];
    const propHits = this.raycaster.intersectObjects(this.artRoom.getNonEaselInteractiveObjects(), true);
    const easelIsClosest =
      easelHits.length > 0 &&
      easelHits[0].uv &&
      (!propHits.length || easelHits[0].distance <= propHits[0].distance);
    if (easelIsClosest) {
      this._paintingPointerId = e.pointerId;
      this.artRoom.paintAtUv(easelHits[0].uv, { isDown: true });
    }
  }

  _onCanvasPointerMove(e) {
    if (this.activeRoomId === 'pet_patio' && this._draggingBrushPointerId === e.pointerId) {
      this._updatePointerRay(e);
      if (this._brushPlane && this.raycaster.ray.intersectPlane(this._brushPlane, this._brushHitPt)) {
        const groomed = this.petPatio.moveBrushTo?.(this._brushHitPt);
        if (groomed) this._brushGroomedThisDrag = true;
      }
      return;
    }
    if (this.activeRoomId !== 'art_room' || this._paintingPointerId !== e.pointerId) return;
    this._updatePointerRay(e);
    const hits = this.raycaster.intersectObject(this.artRoom.getEaselObject(), false);
    if (hits.length > 0 && hits[0].uv) {
      this.artRoom.paintAtUv(hits[0].uv, { isDown: false });
    }
  }

  _onCanvasPointerUp(e) {
    const start = this._tapDown && this._tapDown.pointerId === e.pointerId ? this._tapDown : null;
    this._tapDown = null;
    if (this._draggingBrushPointerId === e.pointerId) {
      const dragStart = this._brushDragStart;
      const hadGroom = this._brushGroomedThisDrag;
      this._draggingBrushPointerId = null;
      this._brushDragStart = null;
      this._brushGroomedThisDrag = false;
      this.canvas.releasePointerCapture?.(e.pointerId);
      this.petPatio.endBrushDrag?.();
      if (dragStart && !hadGroom && Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) < 12) {
        this.petPatio.brushFriends();
      }
      return;
    }
    if (this._paintingPointerId === e.pointerId) {
      this._paintingPointerId = null;
      this.artRoom.endStroke();
      return;
    }
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) {
      return;
    }
    const wasPickerOpen = Boolean(this.pickerMode);
    this._onCanvasTap(e);
    if (!wasPickerOpen && this.pickerMode) {
      // Stop synthetic trailing click from immediately picking an item underneath the finger
      e.preventDefault?.();
      e.stopPropagation?.();
    }
  }

  _onCanvasTap(e) {
    if (!this.started || this.pickerMode) return;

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
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        if (action === 'bedroom_swap_princess') {
          this._openPicker({ target: 'princess', roomId: 'bedroom' }, 'princess');
        } else if (action === 'bedroom_swap_buddy') {
          this._openPicker({ target: 'buddy' }, 'animals');
        } else if (action === 'bedroom_toggle_accessory' && obj.userData.accessoryId) {
          this.bedroom.onToggleAccessory(obj.userData.accessoryId);
          this._refreshAllOutfits();
        } else if (action === 'bedroom_select_dress_accent' && obj.userData.accentId) {
          this.bedroom.onSelectDressAccent(obj.userData.accentId);
          this._refreshAllOutfits();
        } else if (action === 'bedroom_react_buddy' || obj.userData?.interactKind === 'bedroom_buddy') {
          this.bedroom.tapBuddy();
        } else if (action === 'bedroom_react_princess' || obj.userData?.interactKind === 'bedroom_princess') {
          this.bedroom.tapPrincess();
        }
      }
      return;
    }

    if (this.activeRoomId === 'dining') {
      const hits = this.raycaster.intersectObjects(this.dining.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        if (action === 'dining_swap_seat' && typeof obj.userData.seatIndex === 'number') {
          this._openPicker({ target: 'seat', seatIndex: obj.userData.seatIndex }, 'princess');
        } else if (action === 'dining_serve_item' && obj.userData.itemId) {
          this.dining.serveItem(obj.userData.itemId, this.selectedTeaSeat);
        } else if (action === 'dining_serve_kitchen_treat') {
          this.dining.serveKitchenTreat();
        } else if (action === 'dining_react_guest' || typeof obj.userData?.seatIndex === 'number') {
          this.dining.tapSeat(obj.userData.seatIndex);
        }
      }
      return;
    }

    if (this.activeRoomId === 'kitchen') {
      const hits = this.raycaster.intersectObjects(this.kitchen.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        if (action === 'kitchen_add_ingredient' && obj.userData.ingredientId) {
          this.kitchen.addIngredient(obj.userData.ingredientId);
        } else if (action === 'kitchen_bake') {
          this.kitchen.bakeTreat();
        } else if (action === 'kitchen_tea_transfer') {
          const moved = this.kitchen.transferToTeaParty();
          if (moved) this.goToRoom('dining');
        } else if (action === 'kitchen_serve_treat') {
          this.kitchen.serveTreat();
        } else if (action === 'kitchen_react_princess') {
          this.kitchen.tapPrincess();
        } else if (action === 'kitchen_react_buddy') {
          this.kitchen.tapBuddy();
        }
      }
      return;
    }

    if (this.activeRoomId === 'classroom') {
      const hits = this.raycaster.intersectObjects(this.classroom.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        if (action === 'classroom_select_puzzle' && obj.userData.puzzleType) {
          this.classroom.startPuzzle(obj.userData.puzzleType);
        } else if (action === 'classroom_refresh_puzzle') {
          this.classroom.refreshPuzzle();
        } else if (action === 'classroom_answer' && obj.userData.value !== undefined) {
          const res = this.classroom.answer(obj.userData.value, obj.userData.choiceIndex ?? -1);
          if (res.correct) {
            const stickerEl = document.getElementById('classroom-sticker-count');
            if (stickerEl) {
              stickerEl.textContent = String(res.stickers ?? this.save.classroom?.stickers ?? 0);
            }
          }
        } else if (action === 'classroom_swap_princess') {
          this._openPicker({ target: 'princess', roomId: 'classroom' }, 'princess');
        } else if (action === 'classroom_react_princess' || obj.userData?.interactKind === 'classroom_princess') {
          this.classroom.tapPrincess();
        }
      }
      return;
    }

    if (this.activeRoomId === 'living') {
      const hits = this.raycaster.intersectObjects(this.living.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        const kind = obj.userData?.interactKind;
        if (action === 'living_select_channel' && obj.userData.channelId) {
          this.living.selectChannel(obj.userData.channelId);
        } else if (action === 'living_next_vignette' || kind === 'tv_screen') {
          this.living.nextVignette();
        } else if (action === 'living_applause') {
          this.living.triggerApplause();
        } else if (action === 'living_swap_princess') {
          this._openPicker({ target: 'princess', roomId: 'living' }, 'princess');
        } else if (action === 'living_swap_buddy') {
          this._openPicker({ target: 'buddy' }, 'headliners');
        } else if (action === 'living_react_princess' || kind === 'living_princess') {
          this.living.tapPrincess();
        } else if (action === 'living_react_buddy' || kind === 'living_buddy') {
          this.living.tapBuddy();
        }
      }
      return;
    }

    if (this.activeRoomId === 'greenhouse') {
      const hits = this.raycaster.intersectObjects(this.greenhouse.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        const kind = obj.userData?.interactKind;
        if (action === 'greenhouse_select_seed' && obj.userData.seedId) {
          this.greenhouse.selectSeed(obj.userData.seedId);
        } else if (action === 'greenhouse_water_all' || kind === 'greenhouse_can') {
          this.greenhouse.waterAll();
        } else if ((action === 'greenhouse_interact_pot' || kind === 'greenhouse_pot') && typeof obj.userData.potIndex === 'number') {
          this.greenhouse.interactPot(obj.userData.potIndex);
        } else if ((action === 'greenhouse_react_princess' || kind === 'greenhouse_princess') && this.greenhouse.princessAnimator) {
          this.greenhouse.princessAnimator.triggerWave(1.0);
          this.sound.playWave();
        } else if ((action === 'greenhouse_react_buddy' || kind === 'greenhouse_buddy') && this.greenhouse.buddyAnimator) {
          this.greenhouse.buddyAnimator.triggerBounce(0.7);
          this.sound.playLoveHeart();
        }
      }
      return;
    }

    if (this.activeRoomId === 'pet_patio') {
      const hits = this.raycaster.intersectObjects(this.petPatio.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        const kind = obj.userData?.interactKind;
        if (action === 'pet_patio_pop_bubble' || kind === 'patio_bubble') {
          this.petPatio.popBubble(obj);
        } else if (action === 'pet_patio_select_ball_color' && obj.userData.color) {
          this.petPatio.selectBallColor(obj.userData.color);
        } else if (action === 'pet_patio_toss_ball' || kind === 'patio_ball') {
          this.petPatio.tossBall();
        } else if (action === 'pet_patio_blow_bubbles') {
          this.petPatio.blowBubbles();
        } else if (action === 'pet_patio_brush_friends') {
          this.petPatio.brushFriends();
        } else if (action === 'pet_patio_rest') {
          this.petPatio.cozyRest();
        } else if (action === 'pet_patio_swap_buddy') {
          this._openPicker({ target: 'buddy' }, 'animals');
        } else if (action === 'pet_patio_swap_visitor') {
          this._openPicker({ target: 'patio_visitor' }, 'animals');
        } else if (action === 'pet_patio_react_princess' || kind === 'patio_princess') {
          this.petPatio.tapPrincess();
        } else if (action === 'pet_patio_react_buddy' || kind === 'patio_buddy') {
          this.petPatio.tapBuddy();
        } else if (action === 'pet_patio_react_visitor' || kind === 'patio_visitor') {
          this.petPatio.tapVisitor();
        }
      }
      return;
    }

    if (this.activeRoomId === 'art_room') {
      const hits = this.raycaster.intersectObjects(this.artRoom.getNonEaselInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        const action = obj.userData?.action;
        const kind = obj.userData?.interactKind;
        if (action === 'art_select_color' && obj.userData.color) {
          this.artRoom.setBrushColor(obj.userData.color);
        } else if (action === 'art_select_brush' && obj.userData.brushMode) {
          this.artRoom.setBrushMode(obj.userData.brushMode);
        } else if (action === 'art_clear_canvas') {
          this.artRoom.clearCanvas();
        } else if (action === 'art_hang_gallery') {
          this.artRoom.hangArt(obj.userData.slotIndex ?? 0);
        } else if (action === 'art_toggle_zoom') {
          this.artRoom.toggleEaselFocus();
        } else if (action === 'art_swap_princess') {
          this._openPicker({ target: 'princess', roomId: 'art_room' }, 'princess');
        } else if (action === 'art_swap_buddy') {
          this._openPicker({ target: 'buddy' }, 'animals');
        } else if ((action === 'art_react_princess' || kind === 'art_princess') && this.artRoom.princessAnimator) {
          this.artRoom.princessAnimator.triggerWave(1.0);
          this.sound.playWave();
        } else if ((action === 'art_react_buddy' || kind === 'art_buddy') && this.artRoom.buddyAnimator) {
          this.artRoom.buddyAnimator.triggerBounce(0.7);
          this.sound.playLoveHeart();
        }
      }
      return;
    }

    if (this.activeRoomId === 'ballroom') {
      const hits = this.raycaster.intersectObjects(this.ballroom.getInteractiveObjects(), true);
      const obj = this._resolveHitActionNode(hits);
      if (obj) {
        this.ballroom.tapActor(obj);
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
      // Navigation happens directly by tapping rooms in the 3D dollhouse overview.
      dock.classList.add('hidden');
      return;
    }

    if (this.activeRoomId === 'bedroom') {
      // All Bedroom controls are now physical 3D props inside the room.
      dock.classList.add('hidden');
      return;
    }

    if (this.activeRoomId === 'dining') {
      // Friendly 4-portrait seat switcher bar so toddlers just tap a friend's face to swap seats!
      const seatColors = ['#ffb8d5', '#d8c2ff', '#a8e4f9', '#ffe0a3'];
      const seatRow = document.createElement('div');
      seatRow.className = 'dock-row seat-portrait-row';
      seatRow.dataset.scrollStrip = 'true';
      const seats = Array.isArray(this.save.teaPartySeats) ? this.save.teaPartySeats : [];
      for (let i = 0; i < 4; i++) {
        const ref = seats[i] || { kind: 'pokemon', id: '25' };
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = 'dock-btn seat-portrait-btn';
        btn.style.borderColor = seatColors[i];
        btn.setAttribute('aria-label', `Change Seat ${i + 1} Friend`);
        btn.innerHTML = `<span class="btn-svg seat-portrait-avatar"></span><span class="seat-color-dot" style="background:${seatColors[i]}"></span>`;
        this.portraits.applyPortraitToContainer(
          btn.querySelector('.btn-svg'),
          ref,
          this._getFallbackSvgForRef(ref),
          { priority: true, alt: `Seat ${i + 1}` }
        );
        btn.addEventListener('click', () => {
          this.sound.unlock();
          this._openPicker({ target: 'seat', seatIndex: i }, 'princess');
        });
        seatRow.appendChild(btn);
      }
      dock.appendChild(seatRow);
      dock.classList.remove('hidden');
      return;
    }

    if (this.activeRoomId === 'kitchen') {
      // Ingredient jars, mixing bowl, buddy tasting plate, and tea-party cake dome are clickable 3D props.
      const actRow = document.createElement('div');
      actRow.className = 'dock-row';
      actRow.dataset.scrollStrip = 'true';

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
      dock.classList.remove('hidden');
      return;
    }

    if (this.activeRoomId === 'classroom') {
      // Puzzle storybooks, refresh star, and answer tiles are clickable 3D props inside the room.
      const modeRow = document.createElement('div');
      modeRow.className = 'dock-row';
      modeRow.dataset.scrollStrip = 'true';
      modeRow.appendChild(this._createPrincessSwitchButton('classroom'));
      dock.appendChild(modeRow);
      dock.classList.remove('hidden');
      return;
    }

    if (this.activeRoomId === 'living') {
      // All Living Room controls are now physical 3D props inside the room.
      dock.classList.add('hidden');
      return;
    }

    if (this.activeRoomId === 'greenhouse') {
      // Seed bins, watering can, and planter pots (plant/water/harvest) are clickable 3D props.
      const actRow = document.createElement('div');
      actRow.className = 'dock-row';
      actRow.dataset.scrollStrip = 'true';
      actRow.appendChild(this._createBuddySwitchButton('greenhouse'));
      actRow.appendChild(this._createPrincessSwitchButton('greenhouse'));
      dock.appendChild(actRow);
      dock.classList.remove('hidden');
      return;
    }

    if (this.activeRoomId === 'pet_patio') {
      // Ball basket, fetch ball, bubble bottle, fence brush, rest bed, and cushions are clickable 3D props.
      const row = document.createElement('div');
      row.className = 'dock-row';
      row.dataset.scrollStrip = 'true';
      row.appendChild(this._createBuddySwitchButton('pet_patio', 'Pet 1'));
      row.appendChild(this._createPatioVisitorSwitchButton());
      row.appendChild(this._createPrincessSwitchButton('pet_patio'));
      dock.appendChild(row);
      dock.classList.remove('hidden');
      return;
    }

    if (this.activeRoomId === 'art_room') {
      // Paint swatches, brushes, stamps, eraser, gallery frames, and zoom are 3D props; switchers stay handy even when zoomed.
      const toolRow = document.createElement('div');
      toolRow.className = 'dock-row';
      toolRow.dataset.scrollStrip = 'true';
      toolRow.appendChild(this._createBuddySwitchButton('art_room'));
      toolRow.appendChild(this._createPrincessSwitchButton('art_room'));
      dock.appendChild(toolRow);
      dock.classList.remove('hidden');
      return;
    }

    if (this.activeRoomId === 'ballroom') {
      // Autonomous grand ballroom — tap any princess to make her twirl!
      dock.classList.add('hidden');
      return;
    }

    dock.classList.toggle('hidden', dock.children.length === 0);
  }

  _getFallbackSvgForRef(ref) {
    if (!ref) return getIconSvg('friends');
    if (ref.kind === 'princess') {
      const p = getPrincessById(ref.id);
      return p ? getPrincessBadgeSvg(p) : getIconSvg('crown');
    }
    if (ref.kind === 'animal') {
      const a = ANIMALS.find((x) => x.id === ref.id) || ANIMALS[0];
      return getBuddyBadgeSvg({ ...a, kind: 'animal' });
    }
    if (ref.kind === 'pokemon') {
      const pk = POKEMON_CUTE_MANIFEST.find((x) => String(x.dex) === String(ref.id)) || HEADLINER_POKEMON[0];
      return getBuddyBadgeSvg({ ...pk, kind: 'pokemon' });
    }
    if (ref.kind === 'paw_patrol') {
      const f = PAW_PATROL.find((x) => x.id === ref.id) || PAW_PATROL[0];
      return getBuddyBadgeSvg({ ...f, kind: 'paw_patrol' });
    }
    return getIconSvg('friends');
  }

  _createBuddySwitchButton(roomId, label = 'Buddy') {
    const ref = this.save.activeBuddy || { kind: 'animal', id: 'puppy' };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = 'dock-btn';
    btn.setAttribute('aria-label', `Switch ${label} in ${roomId}`);
    btn.innerHTML = `<span class="btn-svg"></span><span class="dock-label">${label}</span>`;
    this.portraits.applyPortraitToContainer(
      btn.querySelector('.btn-svg'),
      ref,
      this._getFallbackSvgForRef(ref),
      { priority: true, alt: label }
    );
    btn.addEventListener('click', () => {
      this.sound.unlock();
      this._openPicker({ target: 'buddy' }, 'animals');
    });
    return btn;
  }

  _createPatioVisitorSwitchButton() {
    const ref = this.save.petPatio?.visitingFriend || { kind: 'pokemon', id: '133' };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = 'dock-btn';
    btn.setAttribute('aria-label', 'Switch Pet 2 Visiting Friend');
    btn.innerHTML = `<span class="btn-svg"></span><span class="dock-label">Pet 2</span>`;
    this.portraits.applyPortraitToContainer(
      btn.querySelector('.btn-svg'),
      ref,
      this._getFallbackSvgForRef(ref),
      { priority: true, alt: 'Pet 2' }
    );
    btn.addEventListener('click', () => {
      this.sound.unlock();
      this._openPicker({ target: 'patio_visitor' }, 'animals');
    });
    return btn;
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
    this.ballroom.refreshOutfitVisuals();
  }

  _openPicker(mode, initialTab) {
    window.clearTimeout(this._pickerRevealTimer);
    this.pickerMode = mode;
    this.pickerTab = initialTab;
    // Prevent accidental double-click / synthetic trailing click from immediately choosing a friend
    this._pickerLockedUntil = performance.now() + 1200;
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
    this._renderPicker();
    const overlay = document.getElementById('picker-overlay');
    overlay.classList.add('is-opening');
    overlay.classList.add('hidden');
    this._pickerRevealTimer = window.setTimeout(() => {
      if (this.pickerMode) {
        overlay.classList.remove('hidden');
        overlay.classList.remove('is-opening');
      }
    }, 60);
  }

  _closePicker() {
    window.clearTimeout(this._pickerRevealTimer);
    this.pickerMode = null;
    this._pickerLockedUntil = 0;
    const overlay = document.getElementById('picker-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('is-opening');
    }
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
              { id: 'animals', label: `Pets (${ANIMALS.length})` },
              { id: 'headliners', label: 'Cute Stars (12)' },
              { id: 'pokemon', label: 'All Cute (42)' },
              { id: 'paw', label: 'Friends (20)' },
            ]
          : this.pickerMode?.target === 'kitchen_buddy'
            ? [
                { id: 'animals', label: `Pets (${ANIMALS.length})` },
                { id: 'headliners', label: 'Cute Stars (12)' },
                { id: 'pokemon', label: 'All Cute (42)' },
              ]
            : [
                { id: 'princess', label: 'Princesses (15)' },
                { id: 'animals', label: `Pets (${ANIMALS.length})` },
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
        if (performance.now() < this._pickerLockedUntil) return;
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
        if (performance.now() < this._pickerLockedUntil) return;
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
    } else if (this.kitchen.selectedIngredients.length >= 3) {
      labelEl.textContent = '3/3 — Mix!';
    } else if (this.kitchen.selectedIngredients.length > 0) {
      labelEl.textContent = `${this.kitchen.selectedIngredients.length}/3 in Bowl`;
    } else {
      const baked = this.save.kitchen?.totalBaked || 0;
      labelEl.textContent = baked > 0 ? `${baked} Baked` : 'Pick 3!';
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

  _refreshBallroomPill() {
    const labelEl = document.getElementById('ballroom-count-label');
    if (!labelEl) return;
    const count = this.ballroom.getActiveCount();
    labelEl.textContent = `${count} Dancing`;
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
  }

  _startLoop() {
    const tick = (now) => {
      if (document.hidden || this._contextLost) {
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
      this.ballroom.update(dt, this.elapsed, this.activeRoomId);
      this.particles.update(dt);

      // Process up to 2 background real GLB face portraits per frame (1 on low-end tablets)
      this.portraits.pumpQueue(this.isLowEndMobile ? 1 : 2);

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

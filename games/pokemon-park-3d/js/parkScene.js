// 3D Park Engine (Overworld, Catch Mini-Game, Wild AI, Single Buddy Follower) - Pure Vanilla JS
(function (root) {
  const THREE = root.THREE;
  const RoomEnvironment = root.RoomEnvironment;
  const POKEMON_SPECIES = root.POKEMON_SPECIES;
  if (
    !THREE ||
    !POKEMON_SPECIES ||
    !root.ParkRules ||
    !root.PokemonBuilder ||
    !root.ParkTextures
  ) {
    return;
  }
  const {
    AUTO_SPAWN_SEC,
    BALL_CONFIG,
    BALL_REST_COORDS,
    BALLOON_CLICK_WINDOW_SEC,
    BALLOON_INTERVAL_SEC,
    BATTLE_DURATION_SEC,
    BERRY_AUTO_SPAWN_SEC,
    BERRY_CONFIG,
    BERRY_DESPAWN_SEC,
    MAX_BERRIES_ON_MAP,
    MAX_WILD_ON_MAP,
    NATURES,
    PARK_RADIUS,
    PLAYER_RADIUS,
    POKEMON_HIT_COORDS,
    RAID_INTERVAL_SEC,
    RAID_SPAWN_WINDOW_SEC,
    WILD_DESPAWN_SEC,
    computeBattleFramingPure,
    computeBuddyFollowStep,
    computeEffectiveCatchRate,
    computeSwipeThrowParamsPure,
    getTypeColor,
    isPointOpenInPark,
    lerpAngle,
    resolveActiveBallSelection,
    rollNature,
    rollRandomBerryKey,
    rollStarRating,
    shouldShowFourStarAura,
    tickBallRespawnsPure,
    pickWeightedWildSpecies,
    rollMegaEncounter,
    getBuddyScaleMultiplierPure,
    getSpeciesOverworldScale,
    getSpeciesShowcaseScale,
    isSupremePokemon,
    selectBattleMovePure,
    computeCatchCameraFramingPure,
    computeOverworldRaidBossScaleSpecPure,
    classifyBattleVfxVariantPure,
  } = root.ParkRules;
  const {
    addPart,
    attachEdgeOnlyFourStarAura,
    attachLightHaloAura,
    attachShinySparkleAura,
    attachSupremeLightningAura,
    buildBerry3D,
    buildPokeball3D,
    buildPokemon3D,
    buildRocketBalloon3D,
    getBasicMat,
    getSharedGeo,
    getStdMat,
    getTexturedMat,
    makeBlobShadow,
  } = root.PokemonBuilder;
  const { getMeadowGrassTexture } = root.ParkTextures;
  const SFX = root.ParkSFX;

  const isSoftwareWebGL = (() => {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      const loseExt = gl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  })();

  const CAM_OFFSET = new THREE.Vector3(0, 12.2, 13.8);
  const CAM_LOOK_OFFSET = new THREE.Vector3(0, 0.65, 0);
  const PLAYER_SPEED = 5.4;

  const CANDIDATE_STEER_ANGLES = [
    0, 0.436, -0.436, 0.873, -0.873, 1.396, -1.396, 2.007, -2.007, 2.618, -2.618,
  ];

  const BALL_REST_VEC = new THREE.Vector3(
    BALL_REST_COORDS.x,
    BALL_REST_COORDS.y,
    BALL_REST_COORDS.z
  );
  const POKEMON_STAGE_VEC = new THREE.Vector3(0, 1.45, -1.65);
  const POKEMON_HIT_VEC = new THREE.Vector3(0, 2.12, -1.65);

  class ParkEngine {
    constructor(container, initialBalls, initialBerries, initialWorldState, callbacks) {
      this.container = container;
      this.callbacks = callbacks;
      this.ballState = {
        selected: initialBalls.selected,
        counts: Object.assign({}, initialBalls.counts),
        timers: Object.assign({}, initialBalls.timers),
      };
      this.berryState = {
        counts: Object.assign({}, initialBerries.counts),
      };
      this.renderedBallType = null;
      this.renderedThrowVisualKey = null;
      this.throwItem = { kind: 'ball', key: resolveActiveBallSelection(this.ballState) || 'poke' };

      this.parkObstacles = [];
      this.wildSpawns = [];
      this.berrySpawns = [];
      this.buddy = null;
      this.ripples = [];
      this.clouds = [];
      this.buddyHearts = [];
      this.rocketBalloon = null;
      this.raidBossSpawn = null;
      this.battleCtrl = null;
      this.battleRaidHolders = [];
      this.battleRaidSlotPositions = [];

      this.gameMode = 'overworld';
      this.activeEncounter = null;
      this.autoSpawnTimer = initialWorldState ? initialWorldState.autoSpawnTimer || 0 : 0;
      this.berrySpawnTimer = initialWorldState ? initialWorldState.berrySpawnTimer || 0 : 0;
      this.balloonTimer = initialWorldState ? initialWorldState.balloonTimer || 0 : 0;
      this.raidTimer = initialWorldState ? initialWorldState.raidTimer || 0 : 0;
      this.walkAnimPhase = 0;
      this.stepSoundTimer = 0;
      this.hudSyncTimer = 0;
      this.worldSaveTimer = 0;
      this.playerTargetPos = null;
      this.playerHeading = 0;

      this.catchShinyUpdater = null;
      this.catchSupremeUpdater = null;
      this.catchLightUpdater = null;
      this.catchBallRestVec = BALL_REST_VEC.clone();
      this.catchStageVec = POKEMON_STAGE_VEC.clone();
      this.catchHitVec = POKEMON_HIT_VEC.clone();
      this.berryPopParticles = [];
      this.trajectoryDots = [];

      this.keysPressed = new Set();
      this.raycaster = new THREE.Raycaster();
      this.pointerNDC = new THREE.Vector2();
      this.scratchDelta = new THREE.Vector3();

      this.throwCtrl = {
        dragging: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        curveAccumX: 0,
        samples: [],
        phase: 'idle',
        phaseTime: 0,
        flightDuration: 0.62,
        startPos: new THREE.Vector3(),
        endPos: new THREE.Vector3(),
        bendCurveX: 0,
        arcPeak: 1.45,
        willHit: false,
        willCatch: false,
        lastShakeSoundIndex: -1,
        throwKind: 'ball',
        throwKey: 'poke',
      };

      this.frameId = 0;
      this.lastFrameMs = performance.now();
      this.lastClockMs = Date.now();
      this.destroyed = false;

      this.onPointerDown = this.onPointerDown.bind(this);
      this.onPointerMove = this.onPointerMove.bind(this);
      this.onPointerUp = this.onPointerUp.bind(this);
      this.onKeyDown = this.onKeyDown.bind(this);
      this.onKeyUp = this.onKeyUp.bind(this);
      this.clearInputs = this.clearInputs.bind(this);
      this.onVisibilityResume = this.onVisibilityResume.bind(this);
      this.onResize = this.onResize.bind(this);
      this.tick = this.tick.bind(this);

      this.onContextLost = (e) => {
        e.preventDefault();
      };
      this.onContextRestored = () => {
        this.onResize();
      };

      this.initRenderer();
      this.setupOverworldScene();
      this.setupCatchScene();
      this.setupBattleScene();
      this.bindEvents();

      if (initialWorldState && initialWorldState.hasPersistedState) {
        const list = initialWorldState.wildSpawns || [];
        for (const saved of list) {
          const sp = POKEMON_SPECIES.find((s) => s.id === saved.speciesId);
          if (!sp) continue;
          const nat = NATURES.find((n) => n.name === saved.natureName) || NATURES[0];
          this.spawnWildPokemon(false, null, Object.assign({}, saved, { species: sp, nature: nat }));
        }
        const berryList = initialWorldState.berrySpawns || [];
        for (const savedB of berryList) {
          this.spawnMapBerry(false, savedB.berryKey, savedB);
        }
        if (initialWorldState.balloonDue) {
          this.spawnRocketBalloon();
        }
        if (initialWorldState.raidDue) {
          this.spawnRaidBoss();
        }
      } else {
        // Brand-new park: seed 8 initial Pokémon & 5 random berries across the park
        this.spawnWildPokemon(false, POKEMON_SPECIES[0]);
        for (let i = 1; i < 8; i++) {
          this.spawnWildPokemon(false);
        }
        for (let i = 0; i < 5; i++) {
          this.spawnMapBerry(i < 2);
        }
      }

      this.renderer.render(this.scene, this.camera);
      this.emitHudTick();
      this.scheduleNextFrame();
    }

    cloneBallState() {
      return {
        selected: this.ballState.selected,
        counts: Object.assign({}, this.ballState.counts),
        timers: Object.assign({}, this.ballState.timers),
      };
    }

    cloneBerryState() {
      return {
        counts: Object.assign({}, this.berryState.counts),
      };
    }

    getHudMeta() {
      const balloonActive = Boolean(this.rocketBalloon);
      const raidActive = Boolean(this.raidBossSpawn);
      return {
        balloonActive,
        balloonCountdownSec: balloonActive
          ? Math.max(0, this.rocketBalloon.duration - this.rocketBalloon.elapsed)
          : Math.max(0, BALLOON_INTERVAL_SEC - this.balloonTimer),
        balloonType: balloonActive ? this.rocketBalloon.primaryType : null,
        balloonTypeColor: balloonActive ? this.rocketBalloon.typeColor : null,
        raidActive,
        raidCountdownSec: raidActive
          ? Math.max(0, this.raidBossSpawn.duration - this.raidBossSpawn.elapsed)
          : Math.max(0, RAID_INTERVAL_SEC - this.raidTimer),
        raidBossName: raidActive ? this.raidBossSpawn.bossCandidate.species.name : null,
        mapBerryCount: this.berrySpawns.length,
      };
    }

    emitHudTick() {
      this.callbacks.onHudTick(
        this.wildSpawns.length,
        Math.max(0, AUTO_SPAWN_SEC - this.autoSpawnTimer),
        this.cloneBallState(),
        this.cloneBerryState(),
        this.getHudMeta()
      );
    }

    getWorldSnapshot() {
      return {
        savedAt: Date.now(),
        autoSpawnTimer: this.autoSpawnTimer,
        berrySpawnTimer: this.berrySpawnTimer,
        balloonTimer: this.balloonTimer,
        raidTimer: this.raidTimer,
        wildSpawns: this.wildSpawns.map((w) => ({
          id: w.id,
          speciesId: w.species.id,
          isShiny: Boolean(w.isShiny),
          isDark: Boolean(w.isDark),
          natureName: w.nature.name,
          stars: w.stars,
          maxAttempts: w.maxAttempts,
          attemptsUsed: w.attemptsUsed,
          ageSec: w.ageSec,
          x: w.group.position.x,
          z: w.group.position.z,
          heading: w.heading,
        })),
        berrySpawns: this.berrySpawns.map((b) => ({
          id: b.id,
          berryKey: b.berryKey,
          ageSec: b.ageSec,
          x: b.group.position.x,
          z: b.group.position.z,
        })),
      };
    }

    initRenderer() {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth || 390);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight || 640);

      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareWebGL,
          powerPreference: 'high-performance',
        });
      } catch {
        this.renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      }
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.96;
      this.renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h);
      this.renderer.shadowMap.enabled = false;

      const canvas = this.renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.touchAction = 'none';
      canvas.setAttribute('data-testid', 'park-canvas');
      canvas.addEventListener('webglcontextlost', this.onContextLost);
      canvas.addEventListener('webglcontextrestored', this.onContextRestored);
      this.container.appendChild(canvas);
    }

    setupStudioEnvironment(targetScene) {
      if (isSoftwareWebGL || typeof RoomEnvironment !== 'function') return;
      try {
        if (!this.studioEnvTexture) {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          const envScene = new RoomEnvironment();
          this.studioEnvTexture = pmrem.fromScene(envScene, 0.04).texture;
          if (typeof envScene.dispose === 'function') envScene.dispose();
          pmrem.dispose();
        }
        targetScene.environment = this.studioEnvTexture;
      } catch {
        // Fallback to direct hemisphere + directional lighting if PMREM fails
      }
    }

    setupOverworldScene() {
      const geo = getSharedGeo();
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#87d8fa');
      this.scene.fog = new THREE.Fog('#bae6fd', 26, 56);
      this.setupStudioEnvironment(this.scene);

      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 130);
      this.camera.position.copy(CAM_OFFSET);
      this.camera.lookAt(CAM_LOOK_OFFSET);

      const hemi = new THREE.HemisphereLight('#ffffff', '#34a853', 0.85);
      hemi.position.set(0, 28, 0);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight('#fffbeb', 0.98);
      sun.position.set(14, 24, 12);
      this.scene.add(sun);

      const rimLight = new THREE.DirectionalLight('#e0f2fe', 0.36);
      rimLight.position.set(-10, 10, -14);
      this.scene.add(rimLight);

      const grassTex = getMeadowGrassTexture();
      grassTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const groundMat = getTexturedMat(grassTex, 'meadow_ground_mat_v3', 0.92, 0.18);
      this.groundMesh = new THREE.Mesh(geo.disc, groundMat);
      this.groundMesh.rotation.x = -Math.PI / 2;
      this.groundMesh.scale.setScalar(30);
      this.scene.add(this.groundMesh);

      const clearing = new THREE.Mesh(geo.ring, getStdMat('#eab308', 0.9, 0, 0, 0, 0.2));
      clearing.rotation.x = -Math.PI / 2;
      clearing.position.y = 0.014;
      clearing.scale.setScalar(6.2);
      this.scene.add(clearing);

      const stoneMat = getStdMat('#cbd5e1', 0.85, 0.04, 0, 0, 0.25);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        addPart(
          this.scene,
          geo.cyl,
          stoneMat,
          [Math.cos(a) * 5.5, 0.022, Math.sin(a) * 5.5],
          [0, 0, 0],
          [0.46, 0.05, 0.46]
        );
      }

      const pondX = -8.2;
      const pondZ = -7.2;
      const pondR = 3.5;
      const pond = new THREE.Mesh(geo.disc, getStdMat('#0ea5e9', 0.18, 0.12, 0, 0, 0.55));
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(pondX, 0.024, pondZ);
      pond.scale.setScalar(pondR);
      this.scene.add(pond);
      this.parkObstacles.push({ x: pondX, z: pondZ, r: pondR + 0.35 });

      const lilyMat = getStdMat('#16a34a', 0.65, 0, 0, 0, 0.25);
      for (const [lx, lz] of [[-7.2, -6.5], [-9.0, -7.8], [-8.0, -8.4]]) {
        const lily = new THREE.Mesh(geo.disc, lilyMat);
        lily.rotation.x = -Math.PI / 2;
        lily.position.set(lx, 0.036, lz);
        lily.scale.setScalar(0.42);
        this.scene.add(lily);
      }

      const trunkMat = getStdMat('#92400e', 0.85, 0, 0, 0, 0.2);
      const leafMats = [
        getStdMat('#16a34a', 0.72, 0, 0, 0, 0.22),
        getStdMat('#22c55e', 0.72, 0, 0, 0, 0.22),
      ];
      const treeSpots = [
        [-12.5, -10.5],
        [0, -13.5],
        [11.8, -10.5],
        [14.2, 3.8],
        [10.8, 12.2],
        [-11.5, 11.8],
        [-14.2, 1.2],
        [6.2, -14.0],
      ];
      treeSpots.forEach(([tx, tz], idx) => {
        const tree = new THREE.Group();
        tree.add(makeBlobShadow(1.65));
        addPart(tree, geo.cyl, trunkMat, [0, 0.9, 0], [0, 0, 0], [0.35, 1.8, 0.35]);
        addPart(tree, geo.dodeca, leafMats[idx % 2], [0, 2.3, 0], [0, 0, 0], [1.4, 1.4, 1.4]);
        addPart(tree, geo.dodeca, leafMats[(idx + 1) % 2], [0.55, 2.9, 0.25], [0, 0, 0], [1.0, 1.0, 1.0]);
        tree.position.set(tx, 0, tz);
        this.scene.add(tree);
        this.parkObstacles.push({ x: tx, z: tz, r: 0.85 });
      });

      const rockMat = getStdMat('#94a3b8', 0.88, 0, 0, 0, 0.22);
      const woodMat = getStdMat('#b45309', 0.78, 0, 0, 0, 0.22);
      const darkMat = getStdMat('#1e293b', 0.55, 0, 0, 0, 0.25);

      for (const [rx, rz] of [[8.6, -5.2], [-4.5, 9.8], [9.5, 6.2]]) {
        const rg = new THREE.Group();
        rg.add(makeBlobShadow(1.1));
        addPart(rg, geo.dodeca, rockMat, [0, 0.42, 0], [0.2, 0.6, 0.1], [0.92, 0.58, 0.78]);
        rg.position.set(rx, 0, rz);
        this.scene.add(rg);
        this.parkObstacles.push({ x: rx, z: rz, r: 0.95 });
      }

      for (const [bx, bz] of [[-9.8, 4.2], [4.6, -9.2], [7.8, 1.5]]) {
        const bush = new THREE.Group();
        bush.add(makeBlobShadow(1.15));
        addPart(bush, geo.dodeca, leafMats[1], [0, 0.55, 0], [0, 0, 0], [0.72, 0.72, 0.72]);
        addPart(bush, geo.dodeca, leafMats[0], [0.42, 0.44, 0.18], [0, 0, 0], [0.52, 0.52, 0.52]);
        bush.position.set(bx, 0, bz);
        this.scene.add(bush);
        this.parkObstacles.push({ x: bx, z: bz, r: 0.95 });
      }

      const bench = new THREE.Group();
      bench.add(makeBlobShadow(1.2));
      addPart(bench, geo.box, woodMat, [0, 0.48, 0], [0, 0, 0], [1.8, 0.12, 0.65]);
      addPart(bench, geo.box, woodMat, [0, 0.78, -0.26], [-0.15, 0, 0], [1.8, 0.48, 0.12]);
      for (const lx of [-0.72, 0.72]) {
        addPart(bench, geo.box, darkMat, [lx, 0.24, 0], [0, 0, 0], [0.14, 0.48, 0.56]);
      }
      bench.position.set(0, 0, -7.8);
      this.scene.add(bench);
      this.parkObstacles.push({ x: 0, z: -7.8, r: 1.05 });

      const flowerColors = ['#f43f5e', '#facc15', '#c084fc', '#fb923c', '#ffffff'];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const r = 3.2 + ((i * 5) % 13);
        const fx = Math.cos(a) * r;
        const fz = Math.sin(a) * r;
        if (Math.hypot(fx - pondX, fz - pondZ) < pondR + 0.6) continue;
        addPart(
          this.scene,
          geo.sphereLow,
          getBasicMat(flowerColors[i % flowerColors.length]),
          [fx, 0.1, fz],
          [0, 0, 0],
          [0.16, 0.16, 0.16]
        );
      }

      const cloudMat = getBasicMat('#ffffff', 0.86);
      for (let i = 0; i < 6; i++) {
        const cg = new THREE.Group();
        addPart(cg, geo.sphereLow, cloudMat, [0, 0, 0], [0, 0, 0], [1.4, 1.1, 1.2]);
        addPart(cg, geo.sphereLow, cloudMat, [1.2, -0.15, 0.2], [0, 0, 0], [1.05, 0.85, 0.95]);
        addPart(cg, geo.sphereLow, cloudMat, [-1.15, -0.1, -0.1], [0, 0, 0], [1.1, 0.9, 1.0]);
        cg.position.set(-18 + i * 7.5, 13 + (i % 2) * 1.5, -14 - (i % 3) * 4);
        this.scene.add(cg);
        this.clouds.push(cg);
      }

      this.buildExplorerTrainer();
      this.playerGroup.position.set(0, 0, 3.6);
      this.scene.add(this.playerGroup);
    }

    buildExplorerTrainer() {
      const geo = getSharedGeo();
      const g = new THREE.Group();
      const skinMat = getStdMat('#fed7aa', 0.5);
      const vestMat = getStdMat('#2563eb', 0.48);
      const shirtMat = getStdMat('#ffffff', 0.52);
      const shortsMat = getStdMat('#334155', 0.62);
      const capMat = getStdMat('#ef4444', 0.42);
      const packMat = getStdMat('#f59e0b', 0.52);
      const eyeMat = getBasicMat('#0f172a');

      g.add(makeBlobShadow(0.62));

      this.playerLeftLeg = addPart(g, geo.sphereLow, shortsMat, [-0.16, 0.26, 0], [0, 0, 0], [0.11, 0.24, 0.11]);
      this.playerRightLeg = addPart(g, geo.sphereLow, shortsMat, [0.16, 0.26, 0], [0, 0, 0], [0.11, 0.24, 0.11]);

      addPart(g, geo.sphere, vestMat, [0, 0.72, 0], [0, 0, 0], [0.33, 0.36, 0.29]);
      addPart(g, geo.box, shirtMat, [0, 0.72, 0.25], [0, 0, 0], [0.24, 0.36, 0.12]);
      addPart(g, geo.box, packMat, [0, 0.76, -0.32], [0, 0, 0], [0.42, 0.44, 0.24]);

      this.playerLeftArm = addPart(g, geo.sphereLow, skinMat, [-0.42, 0.74, 0], [0, 0, 0.25], [0.095, 0.22, 0.095]);
      this.playerRightArm = addPart(g, geo.sphereLow, skinMat, [0.42, 0.74, 0], [0, 0, -0.25], [0.095, 0.22, 0.095]);

      addPart(g, geo.sphere, skinMat, [0, 1.32, 0], [0, 0, 0], [0.36, 0.36, 0.36]);
      addPart(g, geo.hemi, capMat, [0, 1.36, 0], [0, 0, 0], [0.38, 0.38, 0.38]);
      addPart(g, geo.cyl, capMat, [0, 1.38, 0.22], [0, 0, 0], [0.34, 0.05, 0.26]);

      addPart(g, geo.sphereLow, eyeMat, [-0.12, 1.3, 0.34], [0, 0, 0], [0.042, 0.042, 0.042]);
      addPart(g, geo.sphereLow, eyeMat, [0.12, 1.3, 0.34], [0, 0, 0], [0.042, 0.042, 0.042]);

      this.playerGroup = g;
    }

    setupCatchScene() {
      const geo = getSharedGeo();
      this.catchScene = new THREE.Scene();
      this.catchScene.background = new THREE.Color('#a7e2fc');
      this.setupStudioEnvironment(this.catchScene);

      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.catchCamera = new THREE.PerspectiveCamera(44, w / h, 0.1, 120);
      this.catchCamera.position.set(0, 2.75, 9.5);
      this.catchCamera.lookAt(0, 1.82, 0);

      this.catchScene.add(new THREE.HemisphereLight('#ffffff', '#34a853', 0.88));
      const dir = new THREE.DirectionalLight('#fffbeb', 0.86);
      dir.position.set(5, 10, 7);
      this.catchScene.add(dir);

      const frontFill = new THREE.DirectionalLight('#ffffff', 0.42);
      frontFill.position.set(0, 2.2, 8);
      this.catchScene.add(frontFill);

      const rim = new THREE.DirectionalLight('#e0f2fe', 0.38);
      rim.position.set(-5, 6, -8);
      this.catchScene.add(rim);

      const grassTex = getMeadowGrassTexture();
      const floorMat = getTexturedMat(grassTex, 'catch_meadow_mat_v3', 0.92, 0.18);
      const meadowFloor = new THREE.Mesh(geo.disc, floorMat);
      meadowFloor.rotation.x = -Math.PI / 2;
      meadowFloor.position.set(0, 0.35, -2);
      meadowFloor.scale.setScalar(16);
      this.catchScene.add(meadowFloor);

      const pedestal = new THREE.Mesh(geo.cyl, getStdMat('#3ea81e', 0.86, 0, 0, 0, 0.2));
      pedestal.position.set(0, 1.32, -1.65);
      pedestal.scale.set(2.4, 0.25, 2.4);
      this.catchScene.add(pedestal);

      const aimRing = new THREE.Mesh(
        geo.ring,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
        })
      );
      aimRing.rotation.x = -Math.PI / 2;
      aimRing.position.set(0, 1.46, -1.65);
      aimRing.scale.setScalar(1.65);
      this.catchScene.add(aimRing);

      this.catchTargetHolder = new THREE.Group();
      this.catchTargetHolder.position.copy(POKEMON_STAGE_VEC);
      this.catchScene.add(this.catchTargetHolder);

      this.catchBallGroup = null;
      this.syncSelectedBallAndVisual();

      this.trajectoryDotMatHit = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
      });
      this.trajectoryDotMatMiss = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.62,
      });
      for (let i = 0; i < 10; i++) {
        const dot = new THREE.Mesh(geo.sphereLow, this.trajectoryDotMatHit);
        dot.scale.setScalar(0.068 * (1 - i * 0.045));
        dot.visible = false;
        this.catchScene.add(dot);
        this.trajectoryDots.push(dot);
      }

      this.catchFlashSphere = new THREE.Mesh(
        geo.sphereLow,
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0 })
      );
      this.catchFlashSphere.position.copy(POKEMON_HIT_VEC);
      this.catchFlashSphere.scale.setScalar(0.95);
      this.catchScene.add(this.catchFlashSphere);
    }

    setupBattleScene() {
      const geo = getSharedGeo();
      this.battleScene = new THREE.Scene();
      this.battleScene.background = new THREE.Color('#7dd3fc');
      this.setupStudioEnvironment(this.battleScene);

      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const framing = computeBattleFramingPure(w, h);
      this.battleFighterOffsetX = framing.fighterOffsetX;
      this.battlePlayerBaseScale = framing.baseScale;
      this.battleEnemyBaseScale = framing.baseScale;
      this.battleCamera = new THREE.PerspectiveCamera(framing.fov, framing.aspect, 0.1, 70);
      this.battleCamera.position.set(0, framing.camY, framing.camZ);
      this.battleCamera.lookAt(0, framing.lookAtY, 0);

      this.battleScene.add(new THREE.HemisphereLight('#ffffff', '#34a853', 0.9));
      const dir = new THREE.DirectionalLight('#fffbeb', 1.05);
      dir.position.set(5, 11, 7);
      this.battleScene.add(dir);

      const grassTex = getMeadowGrassTexture();
      const floorMat = getTexturedMat(grassTex, 'battle_meadow_mat_v1', 0.92, 0.18);
      const floor = new THREE.Mesh(geo.disc, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, -1);
      floor.scale.setScalar(18);
      this.battleScene.add(floor);

      const arenaRing = new THREE.Mesh(
        geo.ring,
        new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
      );
      arenaRing.rotation.x = -Math.PI / 2;
      arenaRing.position.set(0, 0.02, 0);
      arenaRing.scale.setScalar(4.2);
      this.battleScene.add(arenaRing);
      this.battleArenaRing = arenaRing;

      const bgBalloon = buildRocketBalloon3D();
      bgBalloon.position.set(0, 3.6, -9.5);
      bgBalloon.scale.setScalar(0.75);
      this.battleScene.add(bgBalloon);
      this.battleBgBalloon = bgBalloon;

      this.battlePlayerHolder = new THREE.Group();
      this.battleScene.add(this.battlePlayerHolder);

      this.battleRaidHolders = [0, 1, 2].map(() => {
        const g = new THREE.Group();
        g.visible = false;
        this.battleScene.add(g);
        return g;
      });

      this.battleRaidBossRing = new THREE.Mesh(
        geo.ring,
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      this.battleRaidBossRing.rotation.x = -Math.PI / 2;
      this.battleRaidBossRing.position.set(2.2, 0.03, 0);
      this.battleRaidBossRing.scale.setScalar(1.85);
      this.battleRaidBossRing.visible = false;
      this.battleScene.add(this.battleRaidBossRing);

      this.battleEnemyHolder = new THREE.Group();
      this.battleScene.add(this.battleEnemyHolder);

      // Pooled 3D Signature Move VFX rigs (3 independent pools so all 3 Raid allies can attack simultaneously)
      const buildVfxRig = () => {
        const grp = new THREE.Group();
        this.battleScene.add(grp);
        const mkPoolMesh = (geom) => {
          const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
          });
          const m = new THREE.Mesh(geom, mat);
          m.visible = false;
          grp.add(m);
          return m;
        };
        const pool = {
          orbs: Array.from({ length: 10 }, () => mkPoolMesh(geo.sphereLow)),
          beams: Array.from({ length: 8 }, () => mkPoolMesh(geo.cyl)),
          rings: Array.from({ length: 6 }, () => mkPoolMesh(geo.torus)),
          thinRings: Array.from({ length: 6 }, () => mkPoolMesh(geo.torusThin || geo.torus)),
          discs: Array.from({ length: 3 }, () => mkPoolMesh(geo.disc)),
          blades: Array.from({ length: 6 }, () => mkPoolMesh(geo.octa)),
          scythes: Array.from({ length: 6 }, () => mkPoolMesh(geo.scytheBlade || geo.octa)),
          leaves: Array.from({ length: 6 }, () => mkPoolMesh(geo.leafBlade || geo.octa)),
          stars: Array.from({ length: 8 }, () => mkPoolMesh(geo.chestStar4 || geo.octa)),
          bolts: Array.from({ length: 4 }, () => mkPoolMesh(geo.lightningTail || geo.cone)),
          rocks: Array.from({ length: 8 }, () => mkPoolMesh(geo.dodeca || geo.box)),
          shards: Array.from({ length: 8 }, () => mkPoolMesh(geo.cone)),
          cubes: Array.from({ length: 8 }, () => mkPoolMesh(geo.box)),
        };
        const burst = new THREE.Mesh(
          geo.sphereLow,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
        );
        burst.scale.setScalar(0.8);
        this.battleScene.add(burst);
        return { group: grp, pool, burst };
      };

      this.battleVfxRigs = [buildVfxRig(), buildVfxRig(), buildVfxRig()];
      this.battleVfxGroup = this.battleVfxRigs[0].group;
      this.battleVfxPool = this.battleVfxRigs[0].pool;
      this.battleBurst = this.battleVfxRigs[0].burst;
    }

    hideBattleVfxPool(poolIdx) {
      const rigs =
        typeof poolIdx === 'number'
          ? [this.battleVfxRigs && this.battleVfxRigs[poolIdx]].filter(Boolean)
          : this.battleVfxRigs || (this.battleVfxPool ? [{ pool: this.battleVfxPool, burst: this.battleBurst }] : []);
      for (const rig of rigs) {
        if (!rig || !rig.pool) continue;
        for (const list of Object.values(rig.pool)) {
          for (const m of list) {
            m.visible = false;
            m.rotation.set(0, 0, 0);
            m.scale.setScalar(1);
          }
        }
        if (typeof poolIdx !== 'number' && rig.burst && rig.burst.material) {
          rig.burst.material.opacity = 0;
        }
      }
    }

    renderSignatureMoveVfx(moveOrVfx, fromX, toX, orbP, hitP, isPlayerAttacking, t, sizeMult, poolIdx) {
      const idx = typeof poolIdx === 'number' ? poolIdx : 0;
      this.hideBattleVfxPool(idx);
      const rig = this.battleVfxRigs && this.battleVfxRigs[idx];
      const pool = (rig && rig.pool) || this.battleVfxPool;
      if (!pool) return;

      const moveObj = typeof moveOrVfx === 'string' ? { vfx: moveOrVfx, name: '' } : moveOrVfx || { vfx: 'beam', name: '' };
      const variant = classifyBattleVfxVariantPure
        ? classifyBattleVfxVariantPure(moveObj)
        : (moveObj.vfx || 'beam');

      const dirSign = toX >= fromX ? 1 : -1;
      const span = toX - fromX;
      const sc = sizeMult || 1.0;
      const isProjPhase = orbP !== null;
      const p = isProjPhase ? orbP : hitP;

      // 1. FLAMETHROWER: Expanding roaring fire jet + swirling flame vortex rings
      if (variant === 'flamethrower') {
        if (isProjPhase) {
          for (let i = 0; i < 8; i++) {
            const frac = Math.max(0, Math.min(1, p * 1.35 - i * 0.065));
            if (frac <= 0) continue;
            const m = pool.orbs[i];
            m.visible = true;
            m.position.set(
              fromX + span * frac,
              0.98 + Math.sin(frac * Math.PI) * 0.2 + Math.sin(t * 24 + i * 1.4) * (0.08 + frac * 0.14) * sc,
              Math.cos(t * 21 + i * 1.7) * (0.08 + frac * 0.16) * sc
            );
            m.scale.setScalar((0.15 + frac * 0.34 - i * 0.012) * sc);
            m.material.color.set(i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f97316' : '#ef4444');
            m.material.opacity = 0.92;
          }
          for (let i = 0; i < 3; i++) {
            const r = pool.thinRings[i];
            const rp = Math.max(0, Math.min(1, p * 1.25 - i * 0.16));
            r.visible = rp > 0.04;
            r.position.set(fromX + span * rp, 1.0, 0);
            r.rotation.set(0, Math.PI * 0.5, t * 8 + i);
            r.scale.setScalar((0.22 + rp * 0.48) * sc);
            r.material.color.set(i % 2 === 0 ? '#fb923c' : '#fde047');
            r.material.opacity = 0.78 * (1 - rp * 0.3);
          }
        } else {
          for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2 + t * 5.2;
            const c = pool.shards[i];
            c.visible = true;
            c.position.set(
              toX + Math.cos(ang) * (0.22 + p * 0.68) * sc,
              0.55 + p * 1.3 * sc,
              Math.sin(ang) * (0.22 + p * 0.58) * sc
            );
            c.rotation.set(0.15, ang, -0.35);
            c.scale.set(0.24 * sc, (0.55 - p * 0.3) * sc, 0.24 * sc);
            c.material.color.set(i % 2 === 0 ? '#f97316' : '#fde047');
            c.material.opacity = Math.max(0, 1 - p);
          }
          const scorch = pool.discs[0];
          scorch.visible = true;
          scorch.position.set(toX, 0.05, 0);
          scorch.rotation.set(-Math.PI * 0.5, 0, 0);
          scorch.scale.setScalar((0.45 + p * 0.85) * sc);
          scorch.material.color.set('#ef4444');
          scorch.material.opacity = Math.max(0, 0.55 * (1 - p));
        }
        return;
      }

      // 2. FIRE BLAST / SACRED FIRE: Blazing 5-point "Dai" fire star + twin ember helix
      if (variant === 'fire_blast') {
        if (isProjPhase) {
          const star = pool.stars[0];
          star.visible = true;
          star.position.set(fromX + span * p, 1.05 + Math.sin(p * Math.PI) * 0.25, 0.15);
          star.rotation.set(0.18, 0, t * 7 * dirSign);
          star.scale.set((1.85 + p * 0.65) * sc, (1.85 + p * 0.65) * sc, 2.2 * sc);
          star.material.color.set('#fde047');
          star.material.opacity = 0.98;

          const halo = pool.rings[0];
          halo.visible = true;
          halo.position.copy(star.position);
          halo.rotation.set(0.15, 0.25, t * 5);
          halo.scale.setScalar((0.72 + Math.sin(t * 18) * 0.08) * sc);
          halo.material.color.set('#f97316');
          halo.material.opacity = 0.85;

          for (let i = 0; i < 6; i++) {
            const m = pool.orbs[i];
            const tp = Math.max(0, p - i * 0.06);
            const spiral = t * 14 + i * 1.1;
            m.visible = true;
            m.position.set(
              fromX + span * tp,
              1.05 + Math.sin(spiral) * 0.38 * sc,
              Math.cos(spiral) * 0.35 * sc
            );
            m.scale.setScalar((0.2 - i * 0.015) * sc);
            m.material.color.set(i % 2 === 0 ? '#ef4444' : '#fb923c');
            m.material.opacity = 0.88;
          }
        } else {
          for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2 - Math.PI * 0.5;
            const beam = pool.beams[i];
            beam.visible = true;
            beam.position.set(
              toX + Math.cos(ang) * 0.58 * (0.4 + p) * sc,
              1.05 + Math.sin(ang) * 0.58 * (0.4 + p) * sc,
              0.25
            );
            beam.rotation.set(0, 0, ang - Math.PI * 0.5);
            beam.scale.set(0.2 * (1 - p * 0.4) * sc, 1.25 * (0.5 + p * 0.65) * sc, 0.2 * sc);
            beam.material.color.set(i % 2 === 0 ? '#ef4444' : '#fde047');
            beam.material.opacity = Math.max(0, 1 - p * 0.85);
          }
          const coreStar = pool.stars[0];
          coreStar.visible = true;
          coreStar.position.set(toX, 1.05, 0.3);
          coreStar.rotation.set(0, 0, p * 4);
          coreStar.scale.set(2.4 * (1 - p * 0.35) * sc, 2.4 * (1 - p * 0.35) * sc, 2.2 * sc);
          coreStar.material.color.set('#fef08a');
          coreStar.material.opacity = Math.max(0, 1 - p);
        }
        return;
      }

      // 3. HYDRO PUMP: Pressurized dual-layer spiral water cannon + tall geyser burst
      if (variant === 'hydropump') {
        if (isProjPhase) {
          const beamLen = Math.max(0.25, Math.abs(span) * Math.min(1, p * 1.25));
          const beam = pool.beams[0];
          beam.visible = true;
          beam.position.set(fromX + dirSign * beamLen * 0.5, 1.0, 0);
          beam.rotation.set(0, 0, Math.PI * 0.5);
          beam.scale.set(0.36 * sc, beamLen, 0.36 * sc);
          beam.material.color.set('#0284c7');
          beam.material.opacity = 0.86;

          const core = pool.beams[1];
          core.visible = true;
          core.position.copy(beam.position);
          core.rotation.set(0, 0, Math.PI * 0.5);
          core.scale.set(0.16 * sc, beamLen, 0.16 * sc);
          core.material.color.set('#e0f2fe');
          core.material.opacity = 0.96;

          for (let i = 0; i < 4; i++) {
            const ring = pool.rings[i];
            const rp = (p * 1.5 - i * 0.2 + 1) % 1;
            ring.visible = true;
            ring.position.set(fromX + dirSign * beamLen * rp, 1.0, 0);
            ring.rotation.set(0, Math.PI * 0.5, t * 9 + i);
            ring.scale.setScalar((0.3 + Math.sin(t * 22 + i) * 0.08) * sc);
            ring.material.color.set('#bae6fd');
            ring.material.opacity = 0.88;
          }
        } else {
          const geyser = pool.beams[0];
          geyser.visible = true;
          const gh = Math.sin(p * Math.PI) * 2.2 * sc;
          geyser.position.set(toX, gh * 0.5, 0);
          geyser.scale.set(0.55 * (1 - p * 0.45) * sc, Math.max(0.2, gh), 0.55 * (1 - p * 0.45) * sc);
          geyser.material.color.set('#38bdf8');
          geyser.material.opacity = Math.max(0, 0.85 * (1 - p));

          const puddle = pool.discs[0];
          puddle.visible = true;
          puddle.position.set(toX, 0.05, 0);
          puddle.rotation.set(-Math.PI * 0.5, 0, 0);
          puddle.scale.setScalar((0.4 + p * 1.15) * sc);
          puddle.material.color.set('#7dd3fc');
          puddle.material.opacity = Math.max(0, 0.65 * (1 - p));

          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + t * 3.5;
            const m = pool.orbs[i];
            m.visible = true;
            m.position.set(
              toX + Math.cos(ang) * p * 1.05 * sc,
              0.5 + Math.sin(p * Math.PI) * 1.35 * sc,
              Math.sin(ang) * p * 0.9 * sc
            );
            m.scale.setScalar((0.2 * (1 - p * 0.55)) * sc);
            m.material.color.set(i % 2 === 0 ? '#0ea5e9' : '#ffffff');
            m.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 4. WATER SHURIKEN: Rapid spinning 4-point aqua throwing stars streaking in formation
      if (variant === 'water_shuriken') {
        if (isProjPhase) {
          for (let i = 0; i < 3; i++) {
            const frac = Math.max(0, Math.min(1, p * 1.3 - i * 0.16));
            if (frac <= 0) continue;
            const sh = pool.stars[i];
            sh.visible = true;
            sh.position.set(
              fromX + span * frac,
              1.05 + (i - 1) * 0.28 * sc,
              0.25 + (i - 1) * 0.18 * sc
            );
            sh.rotation.set(0.32, Math.sin(t * 6 + i) * 0.35, t * 22 * dirSign);
            sh.scale.set(1.85 * sc, 1.85 * sc, 2.4 * sc);
            sh.material.color.set(i === 0 ? '#e0f2fe' : '#0284c7');
            sh.material.opacity = 0.98;

            const ring = pool.thinRings[i];
            ring.visible = true;
            ring.position.copy(sh.position);
            ring.rotation.set(0.32, Math.sin(t * 6 + i) * 0.35, t * 15);
            ring.scale.setScalar(0.68 * sc);
            ring.material.color.set('#38bdf8');
            ring.material.opacity = 0.86;
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2 + p * 4;
            const st = pool.stars[i];
            st.visible = true;
            st.position.set(
              toX + Math.cos(ang) * p * 1.05 * sc,
              1.0 + Math.sin(ang) * p * 0.9 * sc,
              0.3
            );
            st.rotation.set(0.2, 0, t * 16 + i);
            st.scale.set(1.25 * (1 - p * 0.4) * sc, 1.25 * (1 - p * 0.4) * sc, 2.0 * sc);
            st.material.color.set(i % 2 === 0 ? '#38bdf8' : '#e0f2fe');
            st.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 5. SURF / MUDDY WATER: Sweeping ocean wave crescent + foam spray
      if (variant === 'water_surf') {
        if (isProjPhase) {
          const waveX = fromX + span * p;
          for (let i = 0; i < 4; i++) {
            const scy = pool.scythes[i];
            scy.visible = true;
            scy.position.set(waveX - dirSign * (0.25 + i * 0.14) * sc, 0.38 + i * 0.14 * sc, (i - 1.5) * 0.3 * sc);
            scy.rotation.set(0.18, dirSign > 0 ? -0.25 : Math.PI + 0.25, -0.35 + i * 0.08);
            scy.scale.set(1.35 * sc, 1.65 * sc, 4.2 * sc);
            scy.material.color.set(i % 2 === 0 ? '#0284c7' : '#38bdf8');
            scy.material.opacity = 0.92;
          }
          for (let i = 0; i < 5; i++) {
            const foam = pool.orbs[i];
            foam.visible = true;
            foam.position.set(
              waveX + dirSign * 0.18 * sc,
              0.92 + Math.sin(t * 18 + i) * 0.22 * sc,
              (i - 2) * 0.28 * sc
            );
            foam.scale.setScalar(0.24 * sc);
            foam.material.color.set('#e0f2fe');
            foam.material.opacity = 0.94;
          }
        } else {
          const ring = pool.discs[0];
          ring.visible = true;
          ring.position.set(toX, 0.05, 0);
          ring.rotation.set(-Math.PI * 0.5, 0, 0);
          ring.scale.setScalar((0.6 + p * 1.3) * sc);
          ring.material.color.set('#0ea5e9');
          ring.material.opacity = Math.max(0, 0.72 * (1 - p));
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const sp = pool.orbs[i];
            sp.visible = true;
            sp.position.set(toX + Math.cos(ang) * p * 1.15 * sc, 0.3 + Math.sin(p * Math.PI) * 0.9 * sc, Math.sin(ang) * p * 0.9 * sc);
            sp.scale.setScalar(0.22 * (1 - p * 0.5) * sc);
            sp.material.color.set('#ffffff');
            sp.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 6. VINE WHIP: Twin segmented undulating green vines snapping forward with leaf tips
      if (variant === 'vinewhip') {
        if (isProjPhase) {
          const curSpan = Math.abs(span) * Math.min(1, p * 1.25);
          for (let v = 0; v < 2; v++) {
            const baseZ = v === 0 ? 0.22 : -0.22;
            const segs = 3;
            const segLen = Math.max(0.1, curSpan / segs);
            for (let s = 0; s < segs; s++) {
              const idx = v * segs + s;
              const vine = pool.beams[idx];
              const wave = Math.sin(p * Math.PI * 2.5 - s * 1.1 + v * Math.PI) * 0.28 * sc;
              const segX = fromX + dirSign * (s + 0.5) * segLen;
              const segY = 0.96 + wave + (v === 0 ? 0.1 : -0.05);
              vine.visible = true;
              vine.position.set(segX, segY, baseZ + Math.cos(t * 10 + s + v) * 0.12);
              vine.rotation.set(0, 0, Math.PI * 0.5 + Math.cos(p * Math.PI * 2.5 - s * 1.1 + v) * 0.35);
              vine.scale.set(0.095 * sc, segLen * 1.08, 0.095 * sc);
              vine.material.color.set(v === 0 ? '#16a34a' : '#22c55e');
              vine.material.opacity = 0.96;
            }
            const leaf = pool.leaves[v];
            leaf.visible = true;
            leaf.position.set(
              fromX + dirSign * curSpan,
              0.96 + Math.sin(p * Math.PI * 2.5 - 2.2 + v * Math.PI) * 0.32 * sc,
              baseZ + 0.1
            );
            leaf.rotation.set(0.28, dirSign > 0 ? 0.18 : Math.PI - 0.18, Math.sin(t * 10 + v) * 0.35);
            leaf.scale.set(0.75 * sc, 1.15 * sc, 2.2 * sc);
            leaf.material.color.set('#4ade80');
            leaf.material.opacity = 0.98;
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const leaf = pool.leaves[i];
            const ang = (i / 6) * Math.PI * 2 + t * 6.5;
            leaf.visible = true;
            leaf.position.set(toX + Math.cos(ang) * p * 0.95 * sc, 0.95 + Math.sin(p * Math.PI) * 0.55 * sc, Math.sin(ang) * p * 0.8 * sc + 0.2);
            leaf.rotation.set(0.35, Math.sin(t * 6 + i) * 0.45, ang + t * 8);
            leaf.scale.set(0.72 * (1 - p * 0.35) * sc, 1.15 * (1 - p * 0.35) * sc, 2.2 * sc);
            leaf.material.color.set(i % 2 === 0 ? '#22c55e' : '#86efac');
            leaf.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 7. RAZOR LEAF: Swirling barrage of razor-sharp spinning leaf blades
      if (variant === 'razor_leaf') {
        if (isProjPhase) {
          for (let i = 0; i < 6; i++) {
            const frac = Math.max(0, Math.min(1, p * 1.35 - i * 0.09));
            if (frac <= 0) continue;
            const leaf = pool.leaves[i];
            leaf.visible = true;
            leaf.position.set(
              fromX + span * frac,
              0.92 + Math.sin(frac * Math.PI * 2 + i) * 0.38 * sc,
              0.22 + (i - 2.5) * 0.18 * sc
            );
            leaf.rotation.set(0.28, Math.sin(t * 8 + i) * 0.38, t * 14 * dirSign + i * 0.9);
            leaf.scale.set(0.76 * sc, 1.35 * sc, 2.4 * sc);
            leaf.material.color.set(i % 2 === 0 ? '#4ade80' : '#16a34a');
            leaf.material.opacity = 0.98;
          }
        } else {
          for (let i = 0; i < 4; i++) {
            const scy = pool.scythes[i];
            scy.visible = true;
            scy.position.set(toX - 0.2 * dirSign, 0.92 + (i - 1.5) * 0.2, 0.28);
            scy.rotation.set(0.2, dirSign > 0 ? -0.2 : Math.PI + 0.2, (i % 2 === 0 ? 0.55 : -0.55) + p * 0.6);
            scy.scale.set(1.15 * sc, 1.15 * sc, 2.4 * sc);
            scy.material.color.set('#4ade80');
            scy.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 8. BLIZZARD: Swirling winter cyclone + rising jagged crystal ice-spike cage
      if (variant === 'blizzard') {
        if (isProjPhase) {
          for (let i = 0; i < 3; i++) {
            const r = pool.thinRings[i];
            const frac = Math.max(0, Math.min(1, p * 1.2 - i * 0.14));
            r.visible = true;
            r.position.set(fromX + span * frac, 1.05 + Math.sin(t * 14 + i) * 0.2 * sc, 0);
            r.rotation.set(0.35, Math.PI * 0.5 + 0.3, t * 12 + i);
            r.scale.setScalar((0.35 + i * 0.24) * sc);
            r.material.color.set('#bae6fd');
            r.material.opacity = 0.72;
          }
          for (let i = 0; i < 6; i++) {
            const sh = pool.blades[i];
            sh.visible = true;
            const frac = Math.max(0, Math.min(1, p * 1.25 - i * 0.08));
            sh.position.set(
              fromX + span * frac,
              1.0 + Math.sin(t * 16 + i * 1.4) * 0.5 * sc,
              Math.cos(t * 16 + i * 1.4) * 0.45 * sc
            );
            sh.rotation.set(t * 9, t * 7 + i, 0);
            sh.scale.set(0.18 * sc, 0.36 * sc, 0.18 * sc);
            sh.material.color.set(i % 2 === 0 ? '#67e8f9' : '#ffffff');
            sh.material.opacity = 0.94;
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const c = pool.shards[i];
            const ang = (i / 6) * Math.PI * 2;
            c.visible = true;
            c.position.set(toX + Math.cos(ang) * 0.72 * sc, 0.42 + p * 0.45 * sc, Math.sin(ang) * 0.72 * sc);
            c.rotation.set(Math.sin(ang) * -0.25, ang, Math.cos(ang) * 0.25);
            c.scale.set(0.24 * sc, (0.95 * Math.sin(p * Math.PI) + 0.15) * sc, 0.24 * sc);
            c.material.color.set(i % 2 === 0 ? '#67e8f9' : '#e0f2fe');
            c.material.opacity = Math.max(0, 1 - p * 0.85);
          }
          const frost = pool.discs[0];
          frost.visible = true;
          frost.position.set(toX, 0.05, 0);
          frost.rotation.set(-Math.PI * 0.5, 0, 0);
          frost.scale.setScalar((0.5 + p * 0.9) * sc);
          frost.material.color.set('#cffafe');
          frost.material.opacity = Math.max(0, 0.65 * (1 - p));
        }
        return;
      }

      // 9. ICE BEAM: Jagged frozen-cyan laser beam with diamond frost shards along beam
      if (variant === 'ice_beam') {
        if (isProjPhase) {
          const beamLen = Math.max(0.2, Math.abs(span) * Math.min(1, p * 1.25));
          const beam = pool.beams[0];
          beam.visible = true;
          beam.position.set(fromX + dirSign * beamLen * 0.5, 1.05, 0);
          beam.rotation.set(0, 0, Math.PI * 0.5);
          beam.scale.set(0.24 * sc, beamLen, 0.24 * sc);
          beam.material.color.set('#22d3ee');
          beam.material.opacity = 0.88;
          for (let i = 0; i < 6; i++) {
            const cr = pool.blades[i];
            const cp = (i + 0.5) / 6;
            cr.visible = cp <= p * 1.2;
            cr.position.set(fromX + dirSign * beamLen * cp, 1.05 + Math.sin(i * 2.3) * 0.22 * sc, Math.cos(i * 2.3) * 0.22 * sc);
            cr.rotation.set(i, t * 8, i * 0.7);
            cr.scale.set(0.16 * sc, 0.34 * sc, 0.16 * sc);
            cr.material.color.set('#e0f2fe');
            cr.material.opacity = 0.94;
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const sh = pool.shards[i];
            const ang = (i / 6) * Math.PI * 2;
            sh.visible = true;
            sh.position.set(toX + Math.cos(ang) * 0.58 * sc, 0.55 + p * 0.5 * sc, Math.sin(ang) * 0.58 * sc);
            sh.rotation.set(0, ang, -0.3);
            sh.scale.set(0.22 * sc, 0.85 * Math.sin(p * Math.PI) * sc, 0.22 * sc);
            sh.material.color.set('#67e8f9');
            sh.material.opacity = Math.max(0, 1 - p * 0.85);
          }
        }
        return;
      }

      // 10. WING ATTACK & AEROBLAST: Giant crescent air-scythes / swirling windstorm vortex
      if (variant === 'wingattack' || variant === 'aeroblast') {
        const isAero = variant === 'aeroblast';
        if (isProjPhase) {
          for (let i = 0; i < 3; i++) {
            const scy = pool.scythes[i];
            const frac = Math.max(0, Math.min(1, p * 1.3 - i * 0.12));
            if (frac <= 0) continue;
            scy.visible = true;
            scy.position.set(fromX + span * frac - dirSign * 0.35 * sc, 0.85 + (i - 1) * 0.28 * sc, 0.22 + (i - 1) * 0.16 * sc);
            scy.rotation.set(0.18 * (i - 1), dirSign > 0 ? -0.22 : Math.PI + 0.22, -0.35);
            const ss = (isAero ? 1.35 : 1.15) * sc;
            scy.scale.set(ss, ss, 2.8 * sc);
            scy.material.color.set(isAero ? (i === 0 ? '#ffffff' : '#38bdf8') : (i === 0 ? '#ffffff' : '#bae6fd'));
            scy.material.opacity = 0.95;
          }
          if (isAero) {
            for (let i = 0; i < 3; i++) {
              const r = pool.thinRings[i];
              r.visible = true;
              r.position.set(fromX + span * p, 1.05, 0);
              r.rotation.set(0.25, Math.PI * 0.5 + 0.2, t * 14 + i);
              r.scale.setScalar((0.46 + i * 0.24) * sc);
              r.material.color.set('#e0f2fe');
              r.material.opacity = 0.84;
            }
          }
        } else {
          for (let i = 0; i < 3; i++) {
            const ring = pool.thinRings[i];
            ring.visible = true;
            ring.position.set(toX, 0.45 + i * 0.42 * sc + p * 0.35 * sc, 0);
            ring.rotation.set(Math.PI * 0.5 + 0.18 * Math.sin(t * 8 + i), 0, t * 14 + i);
            ring.scale.setScalar((0.45 + p * 0.75 + i * 0.15) * sc);
            ring.material.color.set(i % 2 === 0 ? '#ffffff' : '#7dd3fc');
            ring.material.opacity = Math.max(0, 1 - p);
          }
          for (let i = 0; i < 2; i++) {
            const scy = pool.scythes[i];
            scy.visible = true;
            scy.position.set(toX - dirSign * 0.25, 0.95, 0.28);
            scy.rotation.set(0.15, dirSign > 0 ? -0.18 : Math.PI + 0.18, i === 0 ? 0.65 : -0.65);
            scy.scale.set(1.45 * (1 + p * 0.25) * sc, 1.45 * (1 + p * 0.25) * sc, 2.8 * sc);
            scy.material.color.set('#e0f2fe');
            scy.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 11. X-SCISSOR / SLASH: Twin lime/emerald scythes + huge cross-slash X impact
      if (variant === 'slash') {
        if (isProjPhase) {
          for (let i = 0; i < 2; i++) {
            const scy = pool.scythes[i];
            scy.visible = true;
            scy.position.set(fromX + span * p - dirSign * 0.25, 0.85 + (i === 0 ? 0.2 : -0.15), 0.25);
            scy.rotation.set(i === 0 ? 0.25 : -0.25, dirSign > 0 ? -0.2 : Math.PI + 0.2, -0.35);
            scy.scale.set(1.3 * sc, 1.3 * sc, 2.6 * sc);
            scy.material.color.set(i === 0 ? '#4ade80' : '#bef264');
            scy.material.opacity = 0.96;
          }
        } else {
          for (let i = 0; i < 2; i++) {
            const beam = pool.beams[i];
            beam.visible = true;
            beam.position.set(toX, 1.08, 0.28);
            beam.rotation.set(0, 0, i === 0 ? 0.785 : -0.785);
            beam.scale.set(0.14 * (1 - p * 0.4) * sc, 1.95 * (0.65 + p * 0.5) * sc, 0.14 * sc);
            beam.material.color.set(i === 0 ? '#84cc16' : '#ecfccb');
            beam.material.opacity = Math.max(0, 1 - p);
          }
          for (let i = 0; i < 4; i++) {
            const st = pool.stars[i];
            const ang = (i / 4) * Math.PI * 2 + 0.4;
            st.visible = true;
            st.position.set(toX + Math.cos(ang) * p * 0.9 * sc, 1.08 + Math.sin(ang) * p * 0.9 * sc, 0.34);
            st.scale.set(1.05 * (1 - p * 0.4) * sc, 1.05 * (1 - p * 0.4) * sc, 2.0 * sc);
            st.material.color.set('#bef264');
            st.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 12. THUNDERBOLT / VOLT TACKLE: Crisp multi-forked sky-to-ground lightning bolts + crackling ground rings
      if (variant === 'thunderbolt') {
        const targetX = isProjPhase ? fromX + span * Math.min(1, p * 1.12) : toX;
        const cloud = pool.orbs[0];
        cloud.visible = true;
        cloud.position.set(targetX, 2.45 * sc, 0);
        cloud.scale.set(0.58 * sc, 0.22 * sc, 0.42 * sc);
        cloud.material.color.set('#334155');
        cloud.material.opacity = isProjPhase ? 0.88 : Math.max(0, 0.88 * (1 - p));

        const cloudFlash = pool.orbs[1];
        cloudFlash.visible = true;
        cloudFlash.position.set(targetX, 2.38 * sc, 0.08);
        cloudFlash.scale.set(0.34 * sc, 0.14 * sc, 0.28 * sc);
        cloudFlash.material.color.set('#fef08a');
        cloudFlash.material.opacity = isProjPhase ? 0.92 : Math.max(0, 1 - p);

        for (let i = 0; i < 4; i++) {
          const bolt = pool.bolts[i];
          bolt.visible = true;
          const jx = (i - 1.5) * 0.16 * sc + Math.sin(t * 48 + i * 2.7) * 0.12 * sc;
          bolt.position.set(targetX + jx, 1.32 * sc, 0.15 + (i % 2 - 0.5) * 0.18 * sc);
          bolt.rotation.set(Math.PI, i * 0.75 + Math.sin(t * 36) * 0.2, (i - 1.5) * 0.14 + Math.sin(t * 40 + i) * 0.15);
          bolt.scale.set((i === 0 ? 0.48 : 0.36) * sc, 2.15 * sc, (i === 0 ? 0.48 : 0.36) * sc);
          bolt.material.color.set(i % 2 === 0 ? '#ffffff' : '#fde047');
          bolt.material.opacity = isProjPhase ? 0.96 : Math.max(0, 1 - p);
        }
        for (let i = 0; i < 4; i++) {
          const spark = pool.stars[i];
          const ang = (i / 4) * Math.PI * 2 + t * 9;
          spark.visible = true;
          spark.position.set(targetX + Math.cos(ang) * 0.48 * sc, 0.55 + Math.sin(ang) * 0.35 * sc, 0.32);
          spark.rotation.set(0, 0, t * 18 + i);
          spark.scale.set(1.05 * sc, 1.05 * sc, 2.0 * sc);
          spark.material.color.set(i % 2 === 0 ? '#e0f2fe' : '#fef08a');
          spark.material.opacity = isProjPhase ? 0.92 : Math.max(0, 1 - p);
        }
        for (let i = 0; i < 2; i++) {
          const shock = pool.thinRings[i];
          shock.visible = true;
          shock.position.set(targetX, 0.14 + i * 0.22, 0);
          shock.rotation.set(Math.PI * 0.5, 0, t * 14);
          shock.scale.setScalar((0.35 + p * (0.7 + i * 0.35)) * sc);
          shock.material.color.set('#fef08a');
          shock.material.opacity = isProjPhase ? 0.85 : Math.max(0, 1 - p);
        }
        return;
      }

      // 13. ROCK (Stone Edge / Rock Slide): Tumbling faceted boulders -> erupting towering stone pillars
      if (variant === 'rock') {
        if (isProjPhase) {
          for (let i = 0; i < 6; i++) {
            const rk = pool.rocks[i];
            rk.visible = true;
            const frac = Math.max(0, Math.min(1, p * 1.28 - i * 0.08));
            rk.position.set(
              fromX + span * frac,
              0.65 + Math.sin(frac * Math.PI) * (1.25 + i * 0.12) * sc,
              (i - 2.5) * 0.22 * sc
            );
            rk.rotation.set(t * 6 + i, t * 5 + i, i * 0.8);
            rk.scale.setScalar((0.24 + (i % 3) * 0.06) * sc);
            rk.material.color.set(i % 2 === 0 ? '#78716c' : '#a8a29e');
            rk.material.opacity = 0.96;
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const spire = pool.shards[i];
            const ang = (i / 6) * Math.PI * 2;
            spire.visible = true;
            spire.position.set(toX + Math.cos(ang) * 0.78 * sc, 0.45 + Math.sin(p * Math.PI) * 0.45 * sc, Math.sin(ang) * 0.78 * sc);
            spire.rotation.set(Math.sin(ang) * -0.18, ang, Math.cos(ang) * 0.18);
            spire.scale.set(0.28 * sc, (1.15 * Math.sin(p * Math.PI) + 0.15) * sc, 0.28 * sc);
            spire.material.color.set(i % 2 === 0 ? '#78716c' : '#d6d3d1');
            spire.material.opacity = Math.max(0, 1 - p * 0.8);
          }
        }
        return;
      }

      // 14. EARTH (Earthquake / Earth Power): Concentric seismic shockwaves + magma geyser + dirt clods
      if (variant === 'earth') {
        if (isProjPhase) {
          for (let i = 0; i < 4; i++) {
            const ring = pool.rings[i];
            const rp = Math.max(0, Math.min(1, p * 1.25 - i * 0.14));
            ring.visible = rp > 0.02;
            ring.position.set(fromX + span * rp, 0.08, 0);
            ring.rotation.set(Math.PI * 0.5, 0, 0);
            ring.scale.setScalar((0.45 + rp * 0.85) * sc);
            ring.material.color.set(i % 2 === 0 ? '#b45309' : '#f59e0b');
            ring.material.opacity = 0.88;
          }
          for (let i = 0; i < 6; i++) {
            const clod = pool.cubes[i];
            const cx = fromX + span * Math.max(0, Math.min(1, p * 1.15 - i * 0.08));
            clod.visible = true;
            clod.position.set(cx, 0.22 + Math.abs(Math.sin(t * 14 + i)) * 0.55 * sc, (i - 2.5) * 0.28 * sc);
            clod.rotation.set(t * 7 + i, t * 5, i);
            clod.scale.setScalar(0.22 * sc);
            clod.material.color.set(i % 2 === 0 ? '#92400e' : '#d97706');
            clod.material.opacity = 0.94;
          }
        } else {
          const magma = pool.beams[0];
          magma.visible = true;
          const mh = Math.sin(p * Math.PI) * 2.1 * sc;
          magma.position.set(toX, mh * 0.5, 0);
          magma.scale.set(0.65 * (1 - p * 0.4) * sc, Math.max(0.2, mh), 0.65 * (1 - p * 0.4) * sc);
          magma.material.color.set('#f59e0b');
          magma.material.opacity = Math.max(0, 0.9 * (1 - p));

          for (let i = 0; i < 3; i++) {
            const f = pool.rings[i];
            f.visible = true;
            f.position.set(toX, 0.08 + i * 0.04, 0);
            f.rotation.set(Math.PI * 0.5, 0, 0);
            f.scale.setScalar((0.5 + p * (1.2 + i * 0.5)) * sc);
            f.material.color.set(i === 0 ? '#fef08a' : '#b45309');
            f.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 15. PSYCHIC (Psystrike / Psychic): Concentric magenta psi-rings + orbiting telekinetic crystals
      if (variant === 'psychic') {
        if (isProjPhase) {
          for (let i = 0; i < 4; i++) {
            const rp = Math.max(0, Math.min(1, p * 1.25 - i * 0.14));
            const r = pool.thinRings[i];
            r.visible = rp > 0.02;
            r.position.set(fromX + span * rp, 1.1, 0);
            r.rotation.set(0.2 * Math.sin(t * 6 + i), Math.PI * 0.5, t * 7 + i);
            r.scale.setScalar((0.35 + Math.sin(rp * Math.PI) * 0.45) * sc);
            r.material.color.set(i % 2 === 0 ? '#ec4899' : '#f472b6');
            r.material.opacity = 0.9;
          }
          for (let i = 0; i < 5; i++) {
            const bl = pool.blades[i];
            const ang = (i / 5) * Math.PI * 2 + t * 8;
            bl.visible = true;
            bl.position.set(fromX + span * p + Math.cos(ang) * 0.48 * sc, 1.1 + Math.sin(ang) * 0.48 * sc, Math.sin(ang * 2) * 0.25 * sc);
            bl.rotation.set(t * 8, ang, t * 6);
            bl.scale.set(0.16 * sc, 0.34 * sc, 0.16 * sc);
            bl.material.color.set('#fbcfe8');
            bl.material.opacity = 0.92;
          }
        } else {
          for (let i = 0; i < 4; i++) {
            const r = pool.thinRings[i];
            r.visible = true;
            r.position.set(toX, 1.2, 0);
            r.rotation.set(i * 0.6 + t * 5, t * 4, i * 0.9);
            r.scale.setScalar((0.55 + (1 - Math.sin(p * Math.PI)) * 0.55 + i * 0.16) * sc);
            r.material.color.set(i % 2 === 0 ? '#ec4899' : '#fdf2f8');
            r.material.opacity = Math.max(0, 1 - p);
          }
          for (let i = 0; i < 5; i++) {
            const bl = pool.blades[i];
            const ang = (i / 5) * Math.PI * 2 + t * 10;
            bl.visible = true;
            bl.position.set(toX + Math.cos(ang) * (0.65 + p * 0.5) * sc, 1.2 + Math.sin(ang) * 0.55 * sc, Math.sin(ang) * 0.4 * sc);
            bl.scale.set(0.18 * (1 - p * 0.4) * sc, 0.38 * sc, 0.18 * sc);
            bl.material.color.set('#f472b6');
            bl.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 16. FAIRY (Moonblast / Play Rough): Luminous overhead crescent moon + twinkling 4-point starfall
      if (variant === 'fairy') {
        const moon = pool.orbs[0];
        moon.visible = true;
        moon.position.set(isProjPhase ? (fromX + toX) * 0.5 : toX, 2.35 * sc, -0.35);
        moon.scale.setScalar((isProjPhase ? 0.52 + Math.sin(p * Math.PI) * 0.14 : 0.58 * (1 - p * 0.4)) * sc);
        moon.material.color.set('#fdf2f8');
        moon.material.opacity = isProjPhase ? 0.94 : Math.max(0, 1 - p);

        if (isProjPhase) {
          for (let i = 0; i < 6; i++) {
            const frac = Math.max(0, Math.min(1, p * 1.3 - i * 0.09));
            if (frac <= 0) continue;
            const st = pool.stars[i];
            st.visible = true;
            st.position.set(
              fromX + span * frac,
              1.1 + Math.sin(frac * Math.PI) * 0.95 * sc + (i % 2 === 0 ? 0.18 : -0.18),
              0.25 + (i - 2.5) * 0.16 * sc
            );
            st.rotation.set(0.18, 0, t * 9 + i);
            st.scale.set(1.45 * sc, 1.45 * sc, 2.2 * sc);
            st.material.color.set(i % 2 === 0 ? '#f472b6' : '#fef08a');
            st.material.opacity = 0.98;
          }
        } else {
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + t * 4;
            const st = pool.stars[i];
            st.visible = true;
            st.position.set(toX + Math.cos(ang) * p * 1.1 * sc, 1.05 + Math.sin(ang) * p * 0.9 * sc, 0.3);
            st.rotation.set(0.18, 0, t * 12 + i);
            st.scale.set(1.35 * (1 - p * 0.4) * sc, 1.35 * (1 - p * 0.4) * sc, 2.2 * sc);
            st.material.color.set(i % 2 === 0 ? '#fef08a' : '#f472b6');
            st.material.opacity = Math.max(0, 1 - p);
          }
          const halo = pool.thinRings[0];
          halo.visible = true;
          halo.position.set(toX, 1.05, 0);
          halo.rotation.set(Math.PI * 0.5, 0, t * 6);
          halo.scale.setScalar((0.5 + p * 0.95) * sc);
          halo.material.color.set('#fbcfe8');
          halo.material.opacity = Math.max(0, 1 - p);
        }
        return;
      }

      // 17. AURA SPHERE & AURA RUSH (Fighting): Cobalt Mach-cone sphere OR close-range multi-punch impact flurry
      if (variant === 'aura_rush' || variant === 'aura_sphere') {
        if (variant === 'aura_rush') {
          if (isProjPhase) {
            for (let i = 0; i < 4; i++) {
              const r = pool.thinRings[i];
              const rp = Math.max(0, Math.min(1, p * 1.3 - i * 0.14));
              r.visible = rp > 0.02;
              r.position.set(fromX + span * rp, 1.0 + Math.sin(i * 2) * 0.2, 0);
              r.rotation.set(0, Math.PI * 0.5, 0);
              r.scale.setScalar((0.3 + i * 0.14) * sc);
              r.material.color.set(i % 2 === 0 ? '#f97316' : '#fef08a');
              r.material.opacity = 0.85;
            }
          } else {
            for (let i = 0; i < 6; i++) {
              const fist = pool.orbs[i];
              const pulse = Math.sin(t * 28 + i * 1.8);
              fist.visible = true;
              fist.position.set(
                toX - dirSign * (0.25 + pulse * 0.35) * sc,
                0.75 + (i % 3) * 0.32 * sc,
                ((i % 2) - 0.5) * 0.55 * sc
              );
              fist.scale.setScalar(0.24 * (1 - p * 0.45) * sc);
              fist.material.color.set(i % 2 === 0 ? '#ef4444' : '#facc15');
              fist.material.opacity = Math.max(0, 1 - p * 0.85);
            }
            for (let i = 0; i < 3; i++) {
              const r = pool.rings[i];
              r.visible = true;
              r.position.set(toX, 1.05, 0.2);
              r.rotation.set(0.3 * i, Math.PI * 0.5, i);
              r.scale.setScalar((0.35 + p * (0.85 + i * 0.25)) * sc);
              r.material.color.set('#fde047');
              r.material.opacity = Math.max(0, 1 - p);
            }
          }
          return;
        }
        // Aura Sphere
        if (isProjPhase) {
          const core = pool.orbs[0];
          core.visible = true;
          core.position.set(fromX + span * p, 1.02, 0);
          core.scale.setScalar((0.38 + Math.sin(t * 22) * 0.05) * sc);
          core.material.color.set('#0284c7');
          core.material.opacity = 0.96;

          const glow = pool.orbs[1];
          glow.visible = true;
          glow.position.copy(core.position);
          glow.scale.setScalar(0.52 * sc);
          glow.material.color.set('#bae6fd');
          glow.material.opacity = 0.42;

          for (let i = 0; i < 3; i++) {
            const r = pool.thinRings[i];
            r.visible = true;
            r.position.set(fromX + span * Math.max(0, p - i * 0.12), 1.02, 0);
            r.rotation.set(0, Math.PI * 0.5, t * 10 + i);
            r.scale.setScalar((0.46 + i * 0.18) * sc);
            r.material.color.set('#38bdf8');
            r.material.opacity = 0.82;
          }
        } else {
          for (let i = 0; i < 4; i++) {
            const r = pool.rings[i];
            r.visible = true;
            r.position.set(toX, 1.02, 0);
            r.rotation.set(i * 0.7, t * 6, i * 0.5);
            r.scale.setScalar((0.4 + p * (0.8 + i * 0.25)) * sc);
            r.material.color.set(i % 2 === 0 ? '#0284c7' : '#bae6fd');
            r.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 18. SLUDGE BOMB (Poison): Lobbed toxic glob arc + acid puddle & bubbling poison gas
      if (variant === 'sludge') {
        if (isProjPhase) {
          for (let i = 0; i < 6; i++) {
            const frac = Math.max(0, Math.min(1, p * 1.15 - i * 0.06));
            const blob = pool.orbs[i];
            blob.visible = true;
            blob.position.set(
              fromX + span * frac,
              0.7 + Math.sin(frac * Math.PI) * 1.55 * sc + Math.sin(t * 14 + i) * 0.1,
              Math.cos(t * 12 + i) * 0.12 * sc
            );
            const wobble = 1 + Math.sin(t * 20 + i) * 0.15;
            blob.scale.set((0.34 - i * 0.04) * wobble * sc, (0.34 - i * 0.04) / wobble * sc, (0.34 - i * 0.04) * sc);
            blob.material.color.set(i % 2 === 0 ? '#9333ea' : '#a3e635');
            blob.material.opacity = 0.92;
          }
        } else {
          const puddle = pool.discs[0];
          puddle.visible = true;
          puddle.position.set(toX, 0.05, 0);
          puddle.rotation.set(-Math.PI * 0.5, 0, 0);
          puddle.scale.setScalar((0.55 + p * 0.95) * sc);
          puddle.material.color.set('#7e22ce');
          puddle.material.opacity = Math.max(0, 0.82 * (1 - p));
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const bub = pool.orbs[i];
            bub.visible = true;
            bub.position.set(
              toX + Math.cos(ang) * 0.55 * sc,
              0.2 + p * (0.7 + (i % 3) * 0.35) * sc,
              Math.sin(ang) * 0.55 * sc
            );
            bub.scale.setScalar((0.16 + Math.sin(t * 16 + i) * 0.05) * (1 - p * 0.4) * sc);
            bub.material.color.set(i % 2 === 0 ? '#c084fc' : '#84cc16');
            bub.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 19. SHADOW BALL (Ghost): Pitch-indigo phantom core + orbiting ghostly wisps + spectral vortex
      if (variant === 'shadow') {
        if (isProjPhase) {
          const core = pool.orbs[0];
          core.visible = true;
          core.position.set(fromX + span * p, 1.05 + Math.sin(p * Math.PI * 2) * 0.25 * sc, 0);
          core.scale.setScalar(0.38 * sc);
          core.material.color.set('#1e1b4b');
          core.material.opacity = 0.96;

          for (let i = 1; i <= 5; i++) {
            const wisp = pool.orbs[i];
            const ang = t * 11 + (i / 5) * Math.PI * 2;
            wisp.visible = true;
            wisp.position.set(
              core.position.x + Math.cos(ang) * 0.45 * sc,
              core.position.y + Math.sin(ang) * 0.45 * sc,
              Math.sin(ang * 2) * 0.35 * sc
            );
            wisp.scale.setScalar(0.15 * sc);
            wisp.material.color.set(i % 2 === 0 ? '#a855f7' : '#38bdf8');
            wisp.material.opacity = 0.88;
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const wisp = pool.orbs[i];
            const ang = (i / 6) * Math.PI * 2 + t * 7;
            wisp.visible = true;
            wisp.position.set(toX + Math.cos(ang) * 0.72 * sc, 0.35 + p * 1.15 * sc, Math.sin(ang) * 0.72 * sc);
            wisp.scale.setScalar(0.22 * (1 - p * 0.45) * sc);
            wisp.material.color.set(i % 2 === 0 ? '#6b21a8' : '#c084fc');
            wisp.material.opacity = Math.max(0, 1 - p);
          }
          const vortex = pool.rings[0];
          vortex.visible = true;
          vortex.position.set(toX, 0.12, 0);
          vortex.rotation.set(Math.PI * 0.5, 0, t * 10);
          vortex.scale.setScalar((0.5 + p * 0.9) * sc);
          vortex.material.color.set('#4c1d95');
          vortex.material.opacity = Math.max(0, 1 - p);
        }
        return;
      }

      // 20. DARK PULSE / NIGHT SLASH (Dark): Expanding vertical shadow pulse waves + void-rift implosion
      if (variant === 'dark') {
        if (isProjPhase) {
          for (let i = 0; i < 5; i++) {
            const rp = Math.max(0, Math.min(1, p * 1.3 - i * 0.12));
            if (rp <= 0.02) continue;
            const ring = pool.rings[i];
            ring.visible = true;
            ring.position.set(fromX + span * rp, 1.05, 0);
            ring.rotation.set(0, Math.PI * 0.5, t * 7 + i);
            ring.scale.setScalar((0.28 + rp * 0.72) * sc);
            ring.material.color.set(i % 2 === 0 ? '#111827' : '#7c3aed');
            ring.material.opacity = 0.9;
          }
        } else {
          const voidCore = pool.orbs[0];
          voidCore.visible = true;
          voidCore.position.set(toX, 1.05, 0);
          voidCore.scale.setScalar((0.75 * (1 - p * 0.55)) * sc);
          voidCore.material.color.set('#0f172a');
          voidCore.material.opacity = Math.max(0, 0.95 * (1 - p));

          for (let i = 0; i < 6; i++) {
            const sh = pool.shards[i];
            const ang = (i / 6) * Math.PI * 2 + t * 5;
            sh.visible = true;
            sh.position.set(toX + Math.cos(ang) * p * 1.1 * sc, 1.05 + Math.sin(ang) * p * 0.9 * sc, 0.25);
            sh.rotation.set(0, 0, ang - Math.PI * 0.5);
            sh.scale.set(0.16 * sc, 0.55 * (1 - p * 0.4) * sc, 0.16 * sc);
            sh.material.color.set('#9333ea');
            sh.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 21. STEEL VARIANTS: Flash Cannon (silver laser), Meteor Mash (spinning steel comet/blocks), Make It Rain (gold coin ingots)
      if (variant === 'steel_rain' || variant === 'steel_meteor' || variant === 'steel_beam') {
        if (variant === 'steel_rain') {
          for (let i = 0; i < 8; i++) {
            const ingot = pool.cubes[i];
            const frac = isProjPhase ? Math.max(0, Math.min(1, p * 1.3 - i * 0.08)) : p;
            ingot.visible = true;
            if (isProjPhase) {
              ingot.position.set(fromX + span * frac, 1.1 + Math.sin(frac * Math.PI) * 0.85 * sc, (i - 3.5) * 0.18 * sc);
            } else {
              const ang = (i / 8) * Math.PI * 2;
              ingot.position.set(toX + Math.cos(ang) * p * 1.0 * sc, 1.8 - p * 1.5 * sc, Math.sin(ang) * p * 0.8 * sc);
            }
            ingot.rotation.set(t * 9 + i, t * 11, i);
            ingot.scale.set(0.28 * sc, 0.16 * sc, 0.18 * sc);
            ingot.material.color.set(i % 2 === 0 ? '#facc15' : '#fef08a');
            ingot.material.opacity = isProjPhase ? 0.96 : Math.max(0, 1 - p);
          }
          return;
        }
        if (variant === 'steel_meteor') {
          if (isProjPhase) {
            const comet = pool.rocks[0];
            comet.visible = true;
            comet.position.set(fromX + span * p, 1.15 + Math.sin(p * Math.PI) * 0.5 * sc, 0.15);
            comet.rotation.set(t * 14, t * 12, t * 10);
            comet.scale.setScalar(0.48 * sc);
            comet.material.color.set('#cbd5e1');
            comet.material.opacity = 0.98;
            for (let i = 0; i < 5; i++) {
              const trail = pool.stars[i];
              const tp = Math.max(0, p - i * 0.08);
              trail.visible = true;
              trail.position.set(fromX + span * tp, 1.15 + Math.sin(tp * Math.PI) * 0.5 * sc, 0.2 + (i - 2) * 0.12 * sc);
              trail.rotation.set(0.15, 0, t * 12 + i);
              trail.scale.set((1.15 - i * 0.14) * sc, (1.15 - i * 0.14) * sc, 2.0 * sc);
              trail.material.color.set('#f8fafc');
              trail.material.opacity = 0.92;
            }
          } else {
            for (let i = 0; i < 8; i++) {
              const ang = (i / 8) * Math.PI * 2;
              const spark = pool.stars[i];
              spark.visible = true;
              spark.position.set(toX + Math.cos(ang) * p * 1.2 * sc, 1.05 + Math.sin(ang) * p * 1.0 * sc, 0.25);
              spark.rotation.set(0.15, 0, t * 15 + i);
              spark.scale.set(1.4 * (1 - p * 0.4) * sc, 1.4 * (1 - p * 0.4) * sc, 2.2 * sc);
              spark.material.color.set(i % 2 === 0 ? '#ffffff' : '#94a3b8');
              spark.material.opacity = Math.max(0, 1 - p);
            }
          }
          return;
        }
        // Flash Cannon steel beam
        if (isProjPhase) {
          const beamLen = Math.max(0.2, Math.abs(span) * Math.min(1, p * 1.3));
          const beam = pool.beams[0];
          beam.visible = true;
          beam.position.set(fromX + dirSign * beamLen * 0.5, 1.05, 0);
          beam.rotation.set(0, 0, Math.PI * 0.5);
          beam.scale.set(0.26 * sc, beamLen, 0.26 * sc);
          beam.material.color.set('#e2e8f0');
          beam.material.opacity = 0.94;
          const reticle = pool.thinRings[0];
          reticle.visible = true;
          reticle.position.set(toX, 1.05, 0.2);
          reticle.rotation.set(0, 0, t * 8);
          reticle.scale.setScalar((0.85 - p * 0.35) * sc);
          reticle.material.color.set('#38bdf8');
          reticle.material.opacity = 0.85;
        } else {
          for (let i = 0; i < 6; i++) {
            const spark = pool.stars[i];
            const ang = (i / 6) * Math.PI * 2;
            spark.visible = true;
            spark.position.set(toX + Math.cos(ang) * p * 1.15 * sc, 1.05 + Math.sin(ang) * p * 1.15 * sc, 0.25);
            spark.scale.set(1.3 * (1 - p * 0.35) * sc, 1.3 * (1 - p * 0.35) * sc, 2.0 * sc);
            spark.material.color.set('#f8fafc');
            spark.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 22. DRAGON VARIANTS: Draco Meteor (sky meteors), Dragon Claw (crimson-indigo twin claw slash), Dragon Pulse (helix wave)
      if (variant === 'dragon_meteor' || variant === 'dragon_claw' || variant === 'dragon_pulse') {
        if (variant === 'dragon_meteor') {
          if (isProjPhase) {
            for (let i = 0; i < 3; i++) {
              const frac = Math.max(0, Math.min(1, p * 1.25 - i * 0.16));
              const orb = pool.orbs[i];
              orb.visible = frac > 0.01;
              orb.position.set(
                toX - dirSign * (1 - frac) * 2.2 * sc + (i - 1) * 0.45 * sc,
                0.7 + (1 - frac) * 2.8 * sc,
                (i - 1) * 0.3 * sc
              );
              orb.scale.setScalar(0.36 * sc);
              orb.material.color.set(i === 0 ? '#f97316' : '#6366f1');
              orb.material.opacity = 0.96;
              const tail = pool.shards[i];
              tail.visible = orb.visible;
              tail.position.set(orb.position.x - dirSign * 0.25 * sc, orb.position.y + 0.35 * sc, orb.position.z);
              tail.rotation.set(0, 0, dirSign * 0.65);
              tail.scale.set(0.24 * sc, 0.65 * sc, 0.24 * sc);
              tail.material.color.set('#f43f5e');
              tail.material.opacity = 0.85;
            }
          } else {
            for (let i = 0; i < 6; i++) {
              const ang = (i / 6) * Math.PI * 2;
              const sh = pool.shards[i];
              sh.visible = true;
              sh.position.set(toX + Math.cos(ang) * p * 1.15 * sc, 0.85 + Math.sin(p * Math.PI) * 0.9 * sc, Math.sin(ang) * p * 0.95 * sc);
              sh.rotation.set(0.3, ang, -0.4);
              sh.scale.set(0.24 * sc, 0.65 * (1 - p * 0.4) * sc, 0.24 * sc);
              sh.material.color.set(i % 2 === 0 ? '#6366f1' : '#f97316');
              sh.material.opacity = Math.max(0, 1 - p);
            }
          }
          return;
        }
        if (variant === 'dragon_claw') {
          if (isProjPhase) {
            for (let i = 0; i < 3; i++) {
              const scy = pool.scythes[i];
              scy.visible = true;
              scy.position.set(fromX + span * p - dirSign * 0.3, 0.88 + (i - 1) * 0.24 * sc, 0.24 + (i - 1) * 0.14 * sc);
              scy.rotation.set(0.18 * (i - 1), dirSign > 0 ? -0.2 : Math.PI + 0.2, -0.35);
              scy.scale.set(1.25 * sc, 1.25 * sc, 2.6 * sc);
              scy.material.color.set(i % 2 === 0 ? '#4f46e5' : '#06b6d4');
              scy.material.opacity = 0.96;
            }
          } else {
            for (let i = 0; i < 3; i++) {
              const beam = pool.beams[i];
              beam.visible = true;
              beam.position.set(toX, 1.05 + (i - 1) * 0.22 * sc, 0.28);
              beam.rotation.set(0, 0, dirSign * 0.65);
              beam.scale.set(0.14 * sc, 1.8 * (0.6 + p * 0.45) * sc, 0.14 * sc);
              beam.material.color.set(i === 1 ? '#22d3ee' : '#6366f1');
              beam.material.opacity = Math.max(0, 1 - p);
            }
          }
          return;
        }
        // Dragon Pulse double-helix wave
        if (isProjPhase) {
          for (let i = 0; i < 8; i++) {
            const frac = Math.max(0, Math.min(1, p * 1.25 - Math.floor(i / 2) * 0.1));
            const sSign = i % 2 === 0 ? 1 : -1;
            const orb = pool.orbs[i];
            orb.visible = frac > 0;
            orb.position.set(
              fromX + span * frac,
              1.02 + Math.sin(t * 14 + frac * 8) * 0.35 * sSign * sc,
              Math.cos(t * 14 + frac * 8) * 0.35 * sSign * sc
            );
            orb.scale.setScalar((0.24 - Math.floor(i / 2) * 0.025) * sc);
            orb.material.color.set(i % 2 === 0 ? '#6366f1' : '#ec4899');
            orb.material.opacity = 0.92;
          }
        } else {
          for (let i = 0; i < 3; i++) {
            const ring = pool.rings[i];
            ring.visible = true;
            ring.position.set(toX, 1.02, 0);
            ring.rotation.set(i * 0.5 + t * 5, t * 4, 0);
            ring.scale.setScalar((0.45 + p * (0.85 + i * 0.28)) * sc);
            ring.material.color.set(i % 2 === 0 ? '#6366f1' : '#a855f7');
            ring.material.opacity = Math.max(0, 1 - p);
          }
        }
        return;
      }

      // 23. HYPER BEAM / SWIFT / BODY SLAM (Normal): Massive golden-white beam + expanding Mach rings + star burst
      if (isProjPhase) {
        const beamLen = Math.max(0.2, Math.abs(span) * Math.min(1, p * 1.25));
        const beam = pool.beams[0];
        beam.visible = true;
        beam.position.set(fromX + dirSign * beamLen * 0.5, 1.05, 0);
        beam.rotation.set(0, 0, Math.PI * 0.5);
        beam.scale.set(0.32 * sc, beamLen, 0.32 * sc);
        beam.material.color.set('#f59e0b');
        beam.material.opacity = 0.85;

        const core = pool.beams[1];
        core.visible = true;
        core.position.copy(beam.position);
        core.rotation.set(0, 0, Math.PI * 0.5);
        core.scale.set(0.15 * sc, beamLen, 0.15 * sc);
        core.material.color.set('#fef9c3');
        core.material.opacity = 0.96;

        for (let i = 0; i < 4; i++) {
          const r = pool.thinRings[i];
          const rp = (p * 1.4 - i * 0.2 + 1) % 1;
          r.visible = true;
          r.position.set(fromX + dirSign * beamLen * rp, 1.05, 0);
          r.rotation.set(0, Math.PI * 0.5, t * 8 + i);
          r.scale.setScalar((0.35 + i * 0.08) * sc);
          r.material.color.set('#fde047');
          r.material.opacity = 0.86;
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const st = pool.stars[i];
          const ang = (i / 6) * Math.PI * 2;
          st.visible = true;
          st.position.set(toX + Math.cos(ang) * p * 1.1 * sc, 1.05 + Math.sin(ang) * p * 1.0 * sc, 0.3);
          st.rotation.set(0.15, 0, t * 10 + i);
          st.scale.set(1.35 * (1 - p * 0.35) * sc, 1.35 * (1 - p * 0.35) * sc, 2.0 * sc);
          st.material.color.set(i % 2 === 0 ? '#fef08a' : '#f59e0b');
          st.material.opacity = Math.max(0, 1 - p);
        }
      }
    }

    setBuddyFollower(record) {
      if (this.buddy) {
        if (this.buddy.model) this.buddy.model.userData.disposed = true;
        this.scene.remove(this.buddy.group);
        this.buddy = null;
      }
      if (!record) return;

      const geo = getSharedGeo();
      const ovScale = getSpeciesOverworldScale(record.species);
      const largeMult = getBuddyScaleMultiplierPure(record);
      const buddyScale = ovScale * largeMult;
      const holder = new THREE.Group();
      holder.add(makeBlobShadow(0.76 * buddyScale));

      const buddyRing = new THREE.Mesh(geo.ring, getBasicMat('#fde047', 0.55, THREE.DoubleSide));
      buddyRing.rotation.x = -Math.PI / 2;
      buddyRing.position.y = 0.025;
      buddyRing.scale.setScalar(0.75 * buddyScale);
      holder.add(buddyRing);

      const model = buildPokemon3D(record.species, record.isShiny, record.nature, record.isDark, {
        scaleContext: 'overworld',
        isLight: Boolean(record.isLight),
      });
      model.scale.setScalar(largeMult);
      holder.add(model);

      let auraUpdater = null;
      if (shouldShowFourStarAura(record.stars, 'buddy')) {
        auraUpdater = attachEdgeOnlyFourStarAura(model, record.species, record.isShiny, record.nature);
      }
      const shinyUpdater = record.isShiny
        ? attachShinySparkleAura(model, { radiusScale: 0.95 * Math.pow(ovScale, 0.52) })
        : null;
      const lightUpdater =
        record.isLight && typeof attachLightHaloAura === 'function'
          ? attachLightHaloAura(model, { scale: ovScale })
          : null;
      const supremeUpdater = isSupremePokemon(record)
        ? attachSupremeLightningAura(model, { scale: ovScale })
        : null;

      const hitbox = new THREE.Mesh(geo.sphereLow, new THREE.MeshBasicMaterial({ visible: false }));
      hitbox.position.y = Math.max(0.95, buddyScale * 0.72);
      hitbox.scale.setScalar(Math.max(1.2, buddyScale * 0.95));
      holder.add(hitbox);

      const px = this.playerGroup.position.x;
      const pz = this.playerGroup.position.z;
      const followDist = 1.45 * (largeMult > 1 ? 1.32 : 1);
      const followSide = 0.95 * (largeMult > 1 ? 1.25 : 1);
      const spawnX = px - Math.sin(this.playerHeading) * followDist + Math.cos(this.playerHeading) * followSide;
      const spawnZ = pz - Math.cos(this.playerHeading) * followDist - Math.sin(this.playerHeading) * followSide;
      holder.position.set(spawnX, 0, spawnZ);
      holder.rotation.y = this.playerHeading;
      holder.userData.isBuddy = true;
      this.scene.add(holder);

      this.buddy = {
        record,
        group: holder,
        model,
        largeMult,
        auraUpdater,
        shinyUpdater,
        lightUpdater,
        supremeUpdater,
        heading: this.playerHeading,
        hopPhase: 0,
        cheerTimer: 0.9,
      };
      this.spawnBuddyHearts(spawnX, spawnZ, largeMult);
    }

    spawnBuddyHearts(x, z, largeMult = 1.0) {
      const geo = getSharedGeo();
      const heartMat = getBasicMat('#fb7185');
      const heartYBase = 1.3 * Math.max(1, largeMult * 0.92);
      for (let i = 0; i < 4; i++) {
        const mesh = new THREE.Mesh(geo.octa, heartMat);
        mesh.position.set(
          x + (Math.random() - 0.5) * 0.6 * largeMult,
          heartYBase + Math.random() * 0.3,
          z + (Math.random() - 0.5) * 0.6 * largeMult
        );
        mesh.scale.setScalar(0.11);
        this.scene.add(mesh);
        this.buddyHearts.push({
          mesh,
          age: 0,
          vy: 1.4 + Math.random() * 0.6,
          vx: (Math.random() - 0.5) * 0.5,
        });
      }
    }

    syncSelectedBallAndVisual() {
      if (
        this.throwItem &&
        this.throwItem.kind === 'berry' &&
        this.berryState.counts[this.throwItem.key] > 0 &&
        this.activeEncounter &&
        !this.activeEncounter.activeBerryKey
      ) {
        const bKey = this.throwItem.key;
        const visKey = `berry:${bKey}`;
        if (!this.catchBallGroup || this.renderedThrowVisualKey !== visKey) {
          this.updateEncounterThrowVisual('berry', bKey);
        }
        if (this.catchBallGroup) {
          this.catchBallGroup.visible = true;
          if (this.throwCtrl.phase === 'idle' && !this.throwCtrl.dragging) {
            this.catchBallGroup.position.copy(this.catchBallRestVec || BALL_REST_VEC);
            this.catchBallGroup.rotation.set(0, 0, 0);
            this.catchBallGroup.scale.setScalar(1.08);
          }
        }
        return visKey;
      }

      const nextKey = resolveActiveBallSelection(this.ballState);
      if (!nextKey) {
        this.throwItem = { kind: 'ball', key: null };
        if (this.catchBallGroup) {
          this.catchBallGroup.visible = false;
        }
        return null;
      }
      this.throwItem = { kind: 'ball', key: nextKey };
      if (this.ballState.selected !== nextKey) {
        this.ballState.selected = nextKey;
      }
      const visKey = `ball:${nextKey}`;
      if (!this.catchBallGroup || this.renderedThrowVisualKey !== visKey) {
        this.updateEncounterThrowVisual('ball', nextKey);
      }
      if (this.catchBallGroup) {
        this.catchBallGroup.visible = true;
        if (this.throwCtrl.phase === 'idle' && !this.throwCtrl.dragging) {
          this.catchBallGroup.position.copy(this.catchBallRestVec || BALL_REST_VEC);
          this.catchBallGroup.rotation.set(0, 0, 0);
          this.catchBallGroup.scale.setScalar(0.72);
        }
      }
      return nextKey;
    }

    selectBall(type) {
      if (this.throwCtrl.phase !== 'idle') return;
      if (!this.ballState.counts || !(this.ballState.counts[type] > 0)) {
        this.callbacks.onToast('Out of that Poké Ball! Recharging...', 1400);
        this.throwItem = { kind: 'ball', key: resolveActiveBallSelection(this.ballState) };
        this.syncSelectedBallAndVisual();
      } else {
        this.ballState.selected = type;
        this.throwItem = { kind: 'ball', key: type };
        this.syncSelectedBallAndVisual();
      }
      this.callbacks.onEncounterUpdate?.({ selectedBerryKey: null });
      this.emitHudTick();
    }

    selectBerry(berryKey) {
      if (this.gameMode !== 'catch' || !this.activeEncounter) return false;
      if (this.throwCtrl.phase !== 'idle') return false;
      const cfg = BERRY_CONFIG[berryKey];
      if (!cfg) return false;
      if (this.activeEncounter.activeBerryKey) {
        this.callbacks.onToast('A berry is already active for this throw!', 1400);
        return false;
      }
      if (!this.berryState.counts || !(this.berryState.counts[berryKey] > 0)) {
        this.callbacks.onToast(`Out of ${cfg.label} Berries! Search the park to find more!`, 1600);
        return false;
      }
      if (this.throwItem.kind === 'berry' && this.throwItem.key === berryKey) {
        this.throwItem = { kind: 'ball', key: resolveActiveBallSelection(this.ballState) };
        this.syncSelectedBallAndVisual();
        this.callbacks.onEncounterUpdate?.({ selectedBerryKey: null });
      } else {
        this.throwItem = { kind: 'berry', key: berryKey };
        this.syncSelectedBallAndVisual();
        this.callbacks.onEncounterUpdate?.({ selectedBerryKey: berryKey });
        this.callbacks.onToast(`Swipe upward to throw ${cfg.label} Berry!`, 1400);
      }
      this.emitHudTick();
      return true;
    }

    getBallState() {
      return this.cloneBallState();
    }

    getBerryState() {
      return this.cloneBerryState();
    }

    exitCatchToOverworld() {
      this.returnToOverworld();
    }

    pickOpenWaypoint(fromX, fromZ, awayBiasX, awayBiasZ) {
      const abx = awayBiasX || 0;
      const abz = awayBiasZ || 0;
      let bestX = 0;
      let bestZ = 0;
      let bestScore = -Infinity;

      for (let attempt = 0; attempt < 28; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const r = 1.8 + Math.random() * (PARK_RADIUS - 2.6);
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r;
        if (!isPointOpenInPark(cx, cz, this.parkObstacles, this.playerGroup && this.playerGroup.position, 1.15)) {
          continue;
        }

        let minClearance = 99;
        for (const obs of this.parkObstacles) {
          const d = Math.hypot(cx - obs.x, cz - obs.z) - obs.r;
          if (d < minClearance) minClearance = d;
        }
        for (const other of this.wildSpawns) {
          const d = Math.hypot(cx - other.group.position.x, cz - other.group.position.z);
          if (d < minClearance) minClearance = d;
        }

        const dirX = cx - fromX;
        const dirZ = cz - fromZ;
        const dist = Math.hypot(dirX, dirZ);
        if (dist < 2.2) continue;

        const awayAlign = abx !== 0 || abz !== 0 ? (dirX * abx + dirZ * abz) / Math.max(0.01, dist) : 0;
        const score = minClearance * 1.4 + awayAlign * 2.5 + Math.min(dist, 8) * 0.25;
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
        }
      }
      return new THREE.Vector3(bestX, 0, bestZ);
    }

    findClearSpawnSpot(nearPlayer) {
      for (let attempt = 0; attempt < 35; attempt++) {
        let x;
        let z;
        if (nearPlayer && this.playerGroup) {
          const a = Math.random() * Math.PI * 2;
          const r = 2.6 + Math.random() * 4.4;
          x = this.playerGroup.position.x + Math.cos(a) * r;
          z = this.playerGroup.position.z + Math.sin(a) * r;
        } else {
          const a = Math.random() * Math.PI * 2;
          const r = 2.0 + Math.random() * (PARK_RADIUS - 2.8);
          x = Math.cos(a) * r;
          z = Math.sin(a) * r;
        }
        if (!isPointOpenInPark(x, z, this.parkObstacles, this.playerGroup && this.playerGroup.position, 1.35)) {
          continue;
        }
        const tooClose = this.wildSpawns.some(
          (w) => Math.hypot(w.group.position.x - x, w.group.position.z - z) < 2.4
        );
        if (!tooClose) return { x, z };
      }
      const wp = this.pickOpenWaypoint(0, 0);
      return { x: wp.x, z: wp.z };
    }

    removeWildPokemonById(id) {
      const idx = this.wildSpawns.findIndex((w) => w.id === id);
      if (idx === -1) return;
      const entry = this.wildSpawns[idx];
      if (entry.model) entry.model.userData.disposed = true;
      this.scene.remove(entry.group);
      this.wildSpawns.splice(idx, 1);
      this.callbacks.onWorldDirty?.(this.getWorldSnapshot());
    }

    spawnWildPokemon(nearPlayer, forcedSpecies, persistedData) {
      while (this.wildSpawns.length >= MAX_WILD_ON_MAP) {
        const oldest = this.wildSpawns[0];
        if (!oldest) break;
        this.removeWildPokemonById(oldest.id);
      }

      const geo = getSharedGeo();
      const species =
        (persistedData && persistedData.species) ||
        forcedSpecies ||
        (typeof this.callbacks.onConsumeWildSpecies === 'function'
          ? this.callbacks.onConsumeWildSpecies()
          : pickWeightedWildSpecies(POKEMON_SPECIES));
      const isShiny = persistedData
        ? Boolean(persistedData.isShiny)
        : forcedSpecies
          ? false
          : Math.random() < 0.05;
      const isDark = persistedData ? Boolean(persistedData.isDark) : false;
      const isLight = persistedData ? Boolean(persistedData.isLight) : false;
      const nature =
        (persistedData && persistedData.nature) || (forcedSpecies ? NATURES[0] : rollNature());
      const stars =
        persistedData && typeof persistedData.stars === 'number'
          ? persistedData.stars
          : rollStarRating();
      const maxAttempts =
        persistedData && typeof persistedData.maxAttempts === 'number'
          ? persistedData.maxAttempts
          : 2 + Math.floor(Math.random() * 4);
      const attemptsUsed =
        persistedData && typeof persistedData.attemptsUsed === 'number'
          ? persistedData.attemptsUsed
          : 0;
      const ageSec =
        persistedData && typeof persistedData.ageSec === 'number' ? persistedData.ageSec : 0;

      const ovScale = getSpeciesOverworldScale(species);
      const holder = new THREE.Group();
      holder.add(makeBlobShadow(0.75 * ovScale));

      // Wild uncaught shiny Pokémon intentionally render as non-shiny on the overworld until caught/engaged
      const model = buildPokemon3D(species, false, nature, isDark, {
        scaleContext: 'overworld',
        isLight,
      });
      const shinyUpdater = null;
      holder.add(model);

      const tapHitbox = new THREE.Mesh(geo.sphereLow, new THREE.MeshBasicMaterial({ visible: false }));
      tapHitbox.position.y = Math.max(0.95, ovScale * 0.72);
      tapHitbox.scale.setScalar(Math.max(1.25, ovScale * 0.95));
      holder.add(tapHitbox);

      let spot = null;
      if (
        persistedData &&
        typeof persistedData.x === 'number' &&
        typeof persistedData.z === 'number'
      ) {
        spot = { x: persistedData.x, z: persistedData.z };
      } else if (forcedSpecies) {
        spot = { x: 2.1, z: 1.5 };
      } else {
        spot = this.findClearSpawnSpot(nearPlayer);
      }
      holder.position.set(spot.x, 0, spot.z);
      const id =
        (persistedData && persistedData.id) ||
        `${species.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      holder.userData.wildId = id;
      this.scene.add(holder);

      const wp = this.pickOpenWaypoint(spot.x, spot.z);
      const initHeading =
        persistedData && typeof persistedData.heading === 'number'
          ? persistedData.heading
          : forcedSpecies
            ? 0
            : Math.atan2(wp.x - spot.x, wp.z - spot.z);
      holder.rotation.y = initHeading;

      const entry = {
        id,
        species,
        isShiny,
        isDark,
        nature,
        stars,
        maxAttempts,
        attemptsUsed,
        ageSec,
        group: holder,
        model,
        shinyUpdater,
        radius: Math.max(0.68, (species.radius || 0.78) * Math.max(0.85, Math.min(1.55, ovScale * 0.8))),
        speed: 1.5 + Math.random() * 0.65,
        heading: initHeading,
        vx: Math.sin(initHeading) * 1.55,
        vz: Math.cos(initHeading) * 1.55,
        waypoint: wp,
        hopPhase: Math.random() * Math.PI * 2,
        watchdogTimer: 0,
        watchdogAnchor: new THREE.Vector3(spot.x, 0, spot.z),
      };
      this.wildSpawns.push(entry);
      if (!persistedData) {
        this.callbacks.onWorldDirty?.(this.getWorldSnapshot());
      }
      return entry;
    }

    removeMapBerryById(id) {
      const idx = this.berrySpawns.findIndex((b) => b.id === id);
      if (idx === -1) return;
      const entry = this.berrySpawns[idx];
      this.scene.remove(entry.group);
      this.berrySpawns.splice(idx, 1);
      this.callbacks.onWorldDirty?.(this.getWorldSnapshot());
    }

    spawnMapBerry(nearPlayer, forcedKey, persistedData) {
      while (this.berrySpawns.length >= MAX_BERRIES_ON_MAP) {
        const oldest = this.berrySpawns[0];
        if (!oldest) break;
        this.removeMapBerryById(oldest.id);
      }

      const geo = getSharedGeo();
      const berryKey =
        (persistedData && BERRY_CONFIG[persistedData.berryKey] && persistedData.berryKey) ||
        (forcedKey && BERRY_CONFIG[forcedKey] && forcedKey) ||
        rollRandomBerryKey();
      const cfg = BERRY_CONFIG[berryKey];
      const ageSec =
        persistedData && typeof persistedData.ageSec === 'number' ? persistedData.ageSec : 0;

      const holder = new THREE.Group();
      holder.add(makeBlobShadow(0.45));

      const ring = new THREE.Mesh(
        geo.ring,
        getBasicMat(cfg.color, 0.55, THREE.DoubleSide)
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      ring.scale.setScalar(0.55);
      holder.add(ring);

      const model = buildBerry3D(berryKey);
      model.position.y = 0.34;
      model.scale.setScalar(1.05);
      holder.add(model);

      const tapHitbox = new THREE.Mesh(geo.sphereLow, new THREE.MeshBasicMaterial({ visible: false }));
      tapHitbox.position.y = 0.45;
      tapHitbox.scale.setScalar(1.05);
      holder.add(tapHitbox);

      let spot = null;
      if (
        persistedData &&
        typeof persistedData.x === 'number' &&
        typeof persistedData.z === 'number'
      ) {
        spot = { x: persistedData.x, z: persistedData.z };
      } else {
        spot = this.findClearSpawnSpot(nearPlayer);
      }
      holder.position.set(spot.x, 0, spot.z);

      const id =
        (persistedData && persistedData.id) ||
        `berry_${berryKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      holder.userData.berryId = id;
      this.scene.add(holder);

      const entry = {
        id,
        berryKey,
        ageSec,
        group: holder,
        model,
        phase: Math.random() * Math.PI * 2,
      };
      this.berrySpawns.push(entry);
      if (!persistedData) {
        this.callbacks.onWorldDirty?.(this.getWorldSnapshot());
      }
      return entry;
    }

    collectMapBerry(entry) {
      if (!entry) return false;
      const cfg = BERRY_CONFIG[entry.berryKey];
      if (!cfg) return false;
      const cur = this.berryState.counts[entry.berryKey] || 0;
      this.berryState.counts[entry.berryKey] = cur + 1;
      this.spawnGroundRipple(entry.group.position.x, entry.group.position.z);
      this.removeMapBerryById(entry.id);
      SFX.buddyCheer();
      this.callbacks.onToast(
        `Picked up ${cfg.label} Berry! (+${Math.round(cfg.bonus * 100)}% Catch)`,
        1800
      );
      this.emitHudTick();
      return true;
    }

    spawnRocketBalloon() {
      if (this.rocketBalloon) return;
      const enemySpecies = pickWeightedWildSpecies(POKEMON_SPECIES);
      const enemyCandidate = {
        species: enemySpecies,
        isShiny: Math.random() < 0.05,
        isDark: true,
        nature: rollNature(),
        stars: rollStarRating(),
      };
      const primaryType =
        (enemySpecies.types && enemySpecies.types[0]) || 'normal';
      const typeColor = getTypeColor(primaryType);

      const group = buildRocketBalloon3D(typeColor);
      const px = this.playerGroup ? this.playerGroup.position.x : 0;
      const pz = this.playerGroup ? this.playerGroup.position.z : 0;
      const laneZ = Math.max(-5.0, Math.min(5.5, pz + 1.2));
      const startX = Math.max(-15, Math.min(2, px - 7.5));
      const endX = Math.min(15, Math.max(-2, px + 7.5));
      group.position.set(startX, 2.65, laneZ);
      this.scene.add(group);

      const shadow = makeBlobShadow(2.4);
      shadow.position.set(startX, 0.03, laneZ);
      this.scene.add(shadow);

      this.rocketBalloon = {
        group,
        shadow,
        elapsed: 0,
        duration: BALLOON_CLICK_WINDOW_SEC,
        startX,
        endX,
        laneZ,
        enemyCandidate,
        primaryType,
        typeColor,
      };
      SFX.shiny();
      this.callbacks.onBalloonChange?.({
        visible: true,
        remainingSec: BALLOON_CLICK_WINDOW_SEC,
        type: primaryType,
        typeColor,
      });
      this.emitHudTick();
      this.callbacks.onToast(
        `🎈 Team Rocket (${primaryType.toUpperCase()}) Balloon spotted! 30s to tap & battle!`,
        3200
      );
    }

    removeRocketBalloon() {
      if (!this.rocketBalloon) return;
      this.scene.remove(this.rocketBalloon.group);
      this.scene.remove(this.rocketBalloon.shadow);
      this.rocketBalloon = null;
      this.callbacks.onBalloonChange?.({
        visible: false,
        remainingSec: 0,
        type: null,
        typeColor: null,
      });
      this.emitHudTick();
    }

    getActiveRocketEnemyCandidate() {
      return this.rocketBalloon ? this.rocketBalloon.enemyCandidate : null;
    }

    spawnRaidBoss(forcedSpecies) {
      if (this.raidBossSpawn) return this.raidBossSpawn;
      const geo = getSharedGeo();
      const bossSpecies = forcedSpecies || pickWeightedWildSpecies(POKEMON_SPECIES);
      const bossCandidate = {
        species: bossSpecies,
        isShiny: Math.random() < 0.08,
        isDark: false,
        isLarge: true,
        nature: rollNature(),
        stars: 4,
      };
      const ovScale = getSpeciesOverworldScale(bossSpecies);
      const raidOverSpec = computeOverworldRaidBossScaleSpecPure(ovScale);
      const targetRaidHeight = raidOverSpec.targetHeight;

      const holder = new THREE.Group();
      const shadowMesh = makeBlobShadow(Math.max(3.6, targetRaidHeight * 0.72));
      holder.add(shadowMesh);

      const ring = new THREE.Mesh(
        geo.ring,
        getBasicMat('#ef4444', 0.78, THREE.DoubleSide)
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.032;
      ring.scale.setScalar(Math.max(4.2, targetRaidHeight * 0.84));
      holder.add(ring);

      const tapHitbox = new THREE.Mesh(geo.sphereLow, new THREE.MeshBasicMaterial({ visible: false }));
      tapHitbox.position.y = targetRaidHeight * 0.52;
      tapHitbox.scale.setScalar(Math.max(4.6, targetRaidHeight * 0.92));

      let model = null;
      const syncRaidModelScale = () => {
        if (!model) return;
        model.scale.setScalar(1);
        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        let rawH = ovScale * 1.42;
        if (!rawBox.isEmpty()) {
          const sz = new THREE.Vector3();
          rawBox.getSize(sz);
          if (sz.y > 0.25) rawH = sz.y;
        }
        const fitScale = Math.max(
          raidOverSpec.minFitScale,
          Math.min(raidOverSpec.maxFitScale, targetRaidHeight / Math.max(0.45, rawH))
        );
        model.scale.setScalar(fitScale);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        if (!scaledBox.isEmpty()) {
          const sSize = new THREE.Vector3();
          scaledBox.getSize(sSize);
          const horiz = Math.max(sSize.x, sSize.z);
          ring.scale.setScalar(Math.max(4.2, Math.min(7.6, horiz * 0.85)));
          shadowMesh.scale.setScalar(Math.max(3.6, Math.min(7.2, horiz * 0.78)));
          tapHitbox.position.y = Math.max(2.4, sSize.y * 0.52);
          tapHitbox.scale.setScalar(Math.max(4.4, Math.max(sSize.y, horiz) * 0.72));
          if (this.raidBossSpawn) {
            this.raidBossSpawn.radius = Math.max(1.8, Math.min(3.2, horiz * 0.42));
          }
        }
      };

      model = buildPokemon3D(bossSpecies, false, bossCandidate.nature, false, {
        scaleContext: 'overworld',
        onGlbReady: () => {
          syncRaidModelScale();
        },
      });
      syncRaidModelScale();
      holder.add(model);
      holder.add(tapHitbox);

      // Prefer a clear camera-visible spot slightly to the side/front of the player so the giant head isn't under the top HUD
      let spot = null;
      if (this.playerGroup) {
        const px = this.playerGroup.position.x;
        const pz = this.playerGroup.position.z;
        for (let attempt = 0; attempt < 28; attempt++) {
          const side = attempt % 2 === 0 ? 1 : -1;
          const x = px + side * (3.5 + Math.random() * 2.9);
          const z = pz + (-0.6 + Math.random() * 3.8);
          if (isPointOpenInPark(x, z, this.parkObstacles, this.playerGroup.position, 2.4)) {
            spot = { x, z };
            break;
          }
        }
      }
      if (!spot) {
        spot = this.findClearSpawnSpot(true);
      }
      holder.position.set(spot.x, 0, spot.z);
      holder.userData.raidBossId = 'active_raid_boss';
      this.scene.add(holder);

      const wp = this.pickOpenWaypoint(spot.x, spot.z);
      const initHeading = Math.atan2(wp.x - spot.x, wp.z - spot.z);
      holder.rotation.y = initHeading;

      this.raidBossSpawn = {
        id: 'active_raid_boss',
        elapsed: 0,
        duration: RAID_SPAWN_WINDOW_SEC,
        bossCandidate,
        group: holder,
        model,
        ring,
        radius: Math.max(1.8, Math.min(3.2, (bossSpecies.radius || 0.78) * Math.min(3.0, targetRaidHeight * 0.48))),
        speed: 1.35,
        heading: initHeading,
        vx: Math.sin(initHeading) * 1.35,
        vz: Math.cos(initHeading) * 1.35,
        waypoint: wp,
        hopPhase: 0,
        watchdogTimer: 0,
        watchdogAnchor: new THREE.Vector3(spot.x, 0, spot.z),
      };
      syncRaidModelScale();

      SFX.shiny();
      this.callbacks.onRaidChange?.({
        visible: true,
        remainingSec: RAID_SPAWN_WINDOW_SEC,
        bossCandidate,
      });
      this.emitHudTick();
      this.callbacks.onToast(
        `🔥 Giant Raid Boss ${bossSpecies.name} appeared! 1:00 to tap & challenge!`,
        3400
      );
      return this.raidBossSpawn;
    }

    removeRaidBoss() {
      if (!this.raidBossSpawn) return;
      if (this.raidBossSpawn.model && this.raidBossSpawn.model.userData) {
        this.raidBossSpawn.model.userData.disposed = true;
      }
      this.scene.remove(this.raidBossSpawn.group);
      this.raidBossSpawn = null;
      this.callbacks.onRaidChange?.({
        visible: false,
        remainingSec: 0,
        bossCandidate: null,
      });
      this.emitHudTick();
    }

    getActiveRaidBossCandidate() {
      return this.raidBossSpawn ? this.raidBossSpawn.bossCandidate : null;
    }

    computeSharedBattleArenaScale(holders, framing) {
      let maxHorizExtent = 0.8;
      let maxHeightExtent = 0.8;
      for (const h of holders) {
        if (!h || h.children.length === 0) continue;
        h.scale.setScalar(1);
        h.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(h);
        if (!box.isEmpty()) {
          const size = new THREE.Vector3();
          box.getSize(size);
          maxHorizExtent = Math.max(maxHorizExtent, size.x, size.z);
          maxHeightExtent = Math.max(maxHeightExtent, size.y);
        }
      }
      // Keep relative true-scale ratios between both fighters while ensuring even 5x XL fighters stay unclipped
      const sideAllowance = framing.isPortrait
        ? Math.max(1.8, (framing.halfHorizontalSpan - framing.fighterOffsetX * 0.45) * 1.45)
        : Math.max(2.6, framing.targetSpanLimit * 1.45);
      const heightAllowance = framing.isPortrait
        ? Math.max(2.6, framing.targetSpanLimit * 1.9)
        : Math.max(3.4, framing.targetSpanLimit * 1.65);
      const fitW = sideAllowance / maxHorizExtent;
      const fitH = heightAllowance / maxHeightExtent;
      return Math.max(0.28, Math.min(framing.baseScale, fitW, fitH));
    }

    updateBattleFraming() {
      if (!this.battleCamera) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const isRaid = Boolean(this.battleCtrl && this.battleCtrl.mode === 'raid');

      if (isRaid) {
        const fighters = this.battleCtrl.raidFighters || [];
        const maxPlayerScale = Math.max(1.0, ...fighters.map((f) => getSpeciesShowcaseScale(f.record.species)));
        const eScale = getSpeciesShowcaseScale(this.battleCtrl.enemyCandidate.species) * 3.0;
        const framing = computeBattleFramingPure(w, h, Math.max(maxPlayerScale, eScale, 2.8));
        const raidCamZ = framing.camZ * (framing.isPortrait ? 1.98 : 1.85);
        const raidCamY = framing.camY * (framing.isPortrait ? 1.92 : 1.85);
        const raidLookAtY = framing.lookAtY + (framing.isPortrait ? 0.68 : 0.78);
        const raidOffsetX = framing.fighterOffsetX * (framing.isPortrait ? 1.56 : 1.62);

        this.battleCamera.fov = framing.fov;
        this.battleCamera.aspect = w / h;
        this.battleCameraBasePos = { x: 0, y: raidCamY, z: raidCamZ };
        this.battleCamera.position.set(0, raidCamY, raidCamZ);
        this.battleCamera.lookAt(0, raidLookAtY, 0);
        this.battleCamera.updateProjectionMatrix();

        this.battleFighterOffsetX = raidOffsetX;

        const playerArenaScale = this.computeSharedBattleArenaScale(this.battleRaidHolders, framing) * 0.88;
        this.battlePlayerBaseScale = playerArenaScale;

        let maxPlayerRenderH = 1.1;
        for (let i = 0; i < this.battleRaidHolders.length; i++) {
          const hldr = this.battleRaidHolders[i];
          const f = fighters[i];
          const largeMult = f && f.record && f.record.isLarge ? 1.5 : 1.0;
          const fighterScale = playerArenaScale * largeMult;
          if (f) f.baseScale = fighterScale;
          if (!hldr || hldr.children.length === 0) continue;
          hldr.scale.setScalar(fighterScale);
          hldr.updateMatrixWorld(true);
          const pBox = new THREE.Box3().setFromObject(hldr);
          if (!pBox.isEmpty()) {
            const pSize = new THREE.Vector3();
            pBox.getSize(pSize);
            maxPlayerRenderH = Math.max(maxPlayerRenderH, pSize.y);
          }
        }

        // Massive 3x larger Raid Boss scale towering over all 3 player Pokémon while staying clear below top HUD
        let bossScale = playerArenaScale * 5.0;
        let bossFootprint = 2.8;
        if (this.battleEnemyHolder && this.battleEnemyHolder.children.length > 0) {
          const bossStandaloneScale = this.computeSharedBattleArenaScale([this.battleEnemyHolder], framing);
          this.battleEnemyHolder.scale.setScalar(1);
          this.battleEnemyHolder.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(this.battleEnemyHolder);
          if (!box.isEmpty()) {
            const size = new THREE.Vector3();
            box.getSize(size);
            const horizLim = Math.max(6.8, framing.targetSpanLimit * 4.1);
            const heightLim = Math.max(7.9, framing.targetSpanLimit * 4.65);
            const fitBoss = Math.min(horizLim / Math.max(0.7, size.x, size.z), heightLim / Math.max(0.7, size.y));
            const heightDriven = (maxPlayerRenderH * 3.85) / Math.max(0.65, size.y);
            const desiredBoss = Math.max(bossStandaloneScale * 5.0, heightDriven, playerArenaScale * 5.0);
            bossScale = Math.max(0.9, Math.min(fitBoss, desiredBoss));
            bossFootprint = Math.max(size.x, size.z) * bossScale;
          }
        }
        this.battleEnemyBaseScale = bossScale;

        // Spread the 3 player Pokémon vertically across top, middle, and front-bottom tiers
        const zSpread = framing.isPortrait ? 2.55 : 3.1;
        const slotCoords = [
          { x: -raidOffsetX * 1.15, y: 2.35, z: -zSpread },
          { x: -raidOffsetX * 0.66, y: 1.1, z: 0.1 },
          { x: -raidOffsetX * 1.12, y: 0.0, z: zSpread },
        ];
        this.battleRaidSlotPositions = slotCoords;
        for (let i = 0; i < this.battleRaidHolders.length; i++) {
          const holder = this.battleRaidHolders[i];
          const pos = slotCoords[i] || { x: -raidOffsetX, y: 0, z: 0 };
          const f = fighters[i];
          const fighterScale = (f && f.baseScale) || playerArenaScale;
          if (holder) {
            holder.position.set(pos.x, pos.y || 0, pos.z);
            holder.rotation.set(0, 0, 0);
            holder.scale.setScalar(fighterScale);
          }
        }
        if (this.battleEnemyHolder) {
          this.battleEnemyHolder.position.set(raidOffsetX * 0.98, 0, 0);
          this.battleEnemyHolder.rotation.set(0, 0, 0);
          this.battleEnemyHolder.scale.setScalar(bossScale);
        }
        if (this.battleRaidBossRing) {
          this.battleRaidBossRing.position.set(raidOffsetX * 0.98, 0.03, 0);
          this.battleRaidBossRing.scale.setScalar(Math.max(2.4, Math.min(5.2, bossFootprint * 0.85)));
        }
        return;
      }

      const isPlayerLarge = Boolean(
        this.battleCtrl && this.battleCtrl.playerRecord && this.battleCtrl.playerRecord.isLarge
      );
      const pLargeMult = isPlayerLarge ? 1.5 : 1.0;
      const pScale =
        this.battleCtrl && this.battleCtrl.playerRecord
          ? getSpeciesShowcaseScale(this.battleCtrl.playerRecord.species) * pLargeMult
          : 1.0;
      const eScale = this.battleCtrl ? getSpeciesShowcaseScale(this.battleCtrl.enemyCandidate.species) : 1.0;
      const framing = computeBattleFramingPure(w, h, Math.max(pScale, eScale));
      const camZoom = isPlayerLarge ? 1.14 : 1.0;

      this.battleCamera.fov = framing.fov;
      this.battleCamera.aspect = w / h;
      this.battleCameraBasePos = { x: 0, y: framing.camY * camZoom, z: framing.camZ * camZoom };
      this.battleCamera.position.set(0, framing.camY * camZoom, framing.camZ * camZoom);
      this.battleCamera.lookAt(0, framing.lookAtY, 0);
      this.battleCamera.updateProjectionMatrix();

      this.battleFighterOffsetX = framing.fighterOffsetX;

      if (this.battleBgBalloon) {
        this.battleBgBalloon.position.set(0, (framing.isPortrait ? 4.1 : 3.6) * framing.sizeRelief, -11.0 * framing.sizeRelief);
        this.battleBgBalloon.scale.setScalar((framing.isPortrait ? 0.58 : 0.75) * Math.min(1.5, framing.sizeRelief));
      }

      const arenaScale = this.computeSharedBattleArenaScale(
        [this.battlePlayerHolder, this.battleEnemyHolder],
        framing
      );

      if (this.battlePlayerHolder) {
        this.battlePlayerHolder.position.set(-framing.fighterOffsetX, 0, 0.2);
        this.battlePlayerBaseScale = arenaScale * pLargeMult;
        this.battlePlayerHolder.scale.setScalar(this.battlePlayerBaseScale);
      }

      if (this.battleEnemyHolder) {
        this.battleEnemyHolder.position.set(framing.fighterOffsetX, 0, -0.2);
        this.battleEnemyBaseScale = arenaScale;
        this.battleEnemyHolder.scale.setScalar(arenaScale);
      }
    }

    clearBattleHolders() {
      while (this.battlePlayerHolder.children.length > 0) {
        const ch = this.battlePlayerHolder.children[0];
        if (ch.userData) ch.userData.disposed = true;
        this.battlePlayerHolder.remove(ch);
      }
      while (this.battleEnemyHolder.children.length > 0) {
        const ch = this.battleEnemyHolder.children[0];
        if (ch.userData) ch.userData.disposed = true;
        this.battleEnemyHolder.remove(ch);
      }
      if (Array.isArray(this.battleRaidHolders)) {
        for (const holder of this.battleRaidHolders) {
          while (holder.children.length > 0) {
            const ch = holder.children[0];
            if (ch.userData) ch.userData.disposed = true;
            holder.remove(ch);
          }
          holder.visible = false;
          holder.rotation.set(0, 0, 0);
        }
      }
      if (Array.isArray(this.battleVfxRigs)) {
        for (const rig of this.battleVfxRigs) {
          if (rig.group) rig.group.position.set(0, 0, 0);
          if (rig.burst && rig.burst.material) rig.burst.material.opacity = 0;
        }
      } else if (this.battleVfxGroup) {
        this.battleVfxGroup.position.set(0, 0, 0);
      }
    }

    enterRocketBattle(battleConfig) {
      const mode = (battleConfig && battleConfig.mode) || 'rocket';
      if (this.gameMode !== 'overworld' && mode !== 'elite4') return;
      if (mode === 'rocket') {
        this.removeRocketBalloon();
      } else if (mode === 'raid') {
        this.removeRaidBoss();
      }
      this.gameMode = 'battle';
      this.playerTargetPos = null;
      this.clearInputs();

      const enemyType =
        (battleConfig.enemyCandidate.species.types && battleConfig.enemyCandidate.species.types[0]) ||
        'normal';
      const typeColor = getTypeColor(enemyType);
      if (this.battleBgBalloon) {
        this.battleScene.remove(this.battleBgBalloon);
        this.battleBgBalloon = null;
      }
      if (mode === 'rocket') {
        this.battleBgBalloon = buildRocketBalloon3D(typeColor);
        this.battleScene.add(this.battleBgBalloon);
      }
      if (this.battleArenaRing && this.battleArenaRing.material) {
        this.battleArenaRing.material.color.set(mode === 'elite4' ? 0xfacc15 : 0xef4444);
      }
      if (this.battleRaidBossRing) {
        this.battleRaidBossRing.visible = mode === 'raid';
      }

      this.clearBattleHolders();

      const onBattleModelReady = () => {
        if (this.gameMode === 'battle') {
          this.updateBattleFraming();
          this.renderer.render(this.battleScene, this.battleCamera);
        }
      };

      const eScale = getSpeciesShowcaseScale(battleConfig.enemyCandidate.species);
      const enemyIsDark =
        mode === 'rocket'
          ? battleConfig.enemyCandidate.isDark !== false
          : Boolean(battleConfig.enemyCandidate.isDark);
      const eModel = buildPokemon3D(
        battleConfig.enemyCandidate.species,
        battleConfig.enemyCandidate.isShiny,
        battleConfig.enemyCandidate.nature,
        enemyIsDark,
        {
          scaleContext: 'showcase',
          isLight: Boolean(battleConfig.enemyCandidate.isLight),
          onGlbReady: onBattleModelReady,
        }
      );
      const enemyShinyUpdater = battleConfig.enemyCandidate.isShiny
        ? attachShinySparkleAura(eModel, { radiusScale: 0.95 * Math.pow(eScale, 0.55) })
        : null;
      const enemyLightUpdater =
        battleConfig.enemyCandidate.isLight && typeof attachLightHaloAura === 'function'
          ? attachLightHaloAura(eModel, { scale: eScale })
          : null;
      const enemySupremeUpdater = isSupremePokemon(
        Object.assign({}, battleConfig.enemyCandidate, { isDark: enemyIsDark })
      )
        ? attachSupremeLightningAura(eModel, { scale: eScale })
        : null;
      eModel.rotation.y = -Math.PI * 0.45;
      this.battleEnemyHolder.rotation.set(0, 0, 0);
      this.battleEnemyHolder.add(eModel);

      if (mode === 'raid') {
        this.battlePlayerHolder.visible = false;
        const team = Array.isArray(battleConfig.playerTeam) ? battleConfig.playerTeam.slice(0, 3) : [];
        const raidFighters = team.map((rec, idx) => {
          const fScale = getSpeciesShowcaseScale(rec.species);
          const fModel = buildPokemon3D(
            rec.species,
            rec.isShiny,
            rec.nature,
            rec.isDark,
            {
              scaleContext: 'showcase',
              isLight: Boolean(rec.isLight),
              onGlbReady: onBattleModelReady,
            }
          );
          const shinyUpdater = rec.isShiny
            ? attachShinySparkleAura(fModel, { radiusScale: 0.95 * Math.pow(fScale, 0.55) })
            : null;
          const lightUpdater =
            rec.isLight && typeof attachLightHaloAura === 'function'
              ? attachLightHaloAura(fModel, { scale: fScale })
              : null;
          const supremeUpdater = isSupremePokemon(rec)
            ? attachSupremeLightningAura(fModel, { scale: fScale })
            : null;
          fModel.rotation.y = Math.PI * 0.42;
          const holder = this.battleRaidHolders[idx];
          if (holder) {
            holder.visible = true;
            holder.rotation.set(0, 0, 0);
            holder.add(fModel);
          }
          return {
            record: rec,
            baseScale: fScale,
            model: fModel,
            holder,
            shinyUpdater,
            lightUpdater,
            supremeUpdater,
            move: selectBattleMovePure(rec.species, battleConfig.enemyCandidate.species.types),
          };
        });

        const enemyMove = selectBattleMovePure(
          battleConfig.enemyCandidate.species,
          team[0] ? team[0].species.types : ['normal']
        );

        this.hideBattleVfxPool();
        this.battleBurst.material.opacity = 0;

        this.battleCtrl = {
          mode: 'raid',
          enemyIsDark: false,
          elapsed: 0,
          duration: battleConfig.duration || BATTLE_DURATION_SEC * 2,
          playerTeam: team,
          raidFighters,
          enemyCandidate: battleConfig.enemyCandidate,
          outcome: battleConfig.outcome,
          enemyMove,
          lastStepIdx: -1,
          faintTriggered: raidFighters.map(() => false),
          enemyShinyUpdater,
          enemyLightUpdater,
          enemySupremeUpdater,
          eModel,
        };

        this.updateBattleFraming();
        SFX.tapPokemon();
        this.renderer.render(this.battleScene, this.battleCamera);
        this.callbacks.onBattleStart?.(
          Object.assign({}, battleConfig, { mode: 'raid', enemyMove, enemyIsDark: false })
        );
        this.callbacks.onModeChange('battle', null);
        return;
      }

      this.battlePlayerHolder.visible = true;
      const pScale = getSpeciesShowcaseScale(battleConfig.playerRecord.species);
      const pModel = buildPokemon3D(
        battleConfig.playerRecord.species,
        battleConfig.playerRecord.isShiny,
        battleConfig.playerRecord.nature,
        battleConfig.playerRecord.isDark,
        {
          scaleContext: 'showcase',
          isLight: Boolean(battleConfig.playerRecord.isLight),
          onGlbReady: onBattleModelReady,
        }
      );
      const playerShinyUpdater = battleConfig.playerRecord.isShiny
        ? attachShinySparkleAura(pModel, { radiusScale: 0.95 * Math.pow(pScale, 0.55) })
        : null;
      const playerLightUpdater =
        battleConfig.playerRecord.isLight && typeof attachLightHaloAura === 'function'
          ? attachLightHaloAura(pModel, { scale: pScale })
          : null;
      const playerSupremeUpdater = isSupremePokemon(battleConfig.playerRecord)
        ? attachSupremeLightningAura(pModel, { scale: pScale })
        : null;
      pModel.rotation.y = Math.PI * 0.45;
      this.battlePlayerHolder.rotation.set(0, 0, 0);
      this.battlePlayerHolder.add(pModel);

      this.hideBattleVfxPool();
      this.battleBurst.material.opacity = 0;

      const playerMove = selectBattleMovePure(
        battleConfig.playerRecord.species,
        battleConfig.enemyCandidate.species.types
      );
      const enemyMove = selectBattleMovePure(
        battleConfig.enemyCandidate.species,
        battleConfig.playerRecord.species.types
      );

      this.battleCtrl = {
        mode,
        roundIndex: battleConfig.roundIndex || 0,
        totalRounds: battleConfig.totalRounds || 1,
        enemyIsDark,
        elapsed: 0,
        duration: battleConfig.duration || BATTLE_DURATION_SEC,
        playerRecord: battleConfig.playerRecord,
        enemyCandidate: battleConfig.enemyCandidate,
        outcome: battleConfig.outcome,
        playerMove,
        enemyMove,
        lastStepIdx: -1,
        playerShinyUpdater,
        enemyShinyUpdater,
        playerLightUpdater,
        enemyLightUpdater,
        playerSupremeUpdater,
        enemySupremeUpdater,
        pModel,
        eModel,
      };

      this.updateBattleFraming();

      SFX.tapPokemon();
      this.renderer.render(this.battleScene, this.battleCamera);
      this.callbacks.onBattleStart?.(
        Object.assign({}, battleConfig, { mode, playerMove, enemyMove, enemyIsDark })
      );
      this.callbacks.onModeChange('battle', null);
    }

    spawnGroundRipple(x, z) {
      const geo = getSharedGeo();
      const ring = new THREE.Mesh(
        geo.ring,
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.038, z);
      ring.scale.setScalar(0.36);
      this.scene.add(ring);
      this.ripples.push({ mesh: ring, age: 0 });
    }

    computePredictiveSteering(me, dt) {
      const pos = me.group.position;
      const wpDist = Math.hypot(me.waypoint.x - pos.x, me.waypoint.z - pos.z);
      if (wpDist < 0.85) {
        me.waypoint = this.pickOpenWaypoint(pos.x, pos.z);
      }

      const desiredHeading = Math.atan2(me.waypoint.x - pos.x, me.waypoint.z - pos.z);
      const lookaheadSec = 1.65;
      const safetyMargin = 0.42;

      const hazards = [];
      for (const obs of this.parkObstacles) {
        hazards.push({ x: obs.x, z: obs.z, vx: 0, vz: 0, r: obs.r });
      }
      hazards.push({
        x: this.playerGroup.position.x,
        z: this.playerGroup.position.z,
        vx: 0,
        vz: 0,
        r: PLAYER_RADIUS + 0.15,
      });
      if (this.buddy) {
        hazards.push({
          x: this.buddy.group.position.x,
          z: this.buddy.group.position.z,
          vx: 0,
          vz: 0,
          r: (this.buddy.record.species.radius || 0.72) * getBuddyScaleMultiplierPure(this.buddy.record) + 0.1,
        });
      }
      for (const other of this.wildSpawns) {
        if (other.id === me.id) continue;
        hazards.push({
          x: other.group.position.x,
          z: other.group.position.z,
          vx: other.vx,
          vz: other.vz,
          r: other.radius,
        });
      }

      const evalHeading = (candHeading) => {
        const cvx = Math.sin(candHeading) * me.speed;
        const cvz = Math.cos(candHeading) * me.speed;
        let minMargin = 99;
        let collisionRisk = 0;

        const endX = pos.x + cvx * lookaheadSec;
        const endZ = pos.z + cvz * lookaheadSec;
        const boundaryMargin = PARK_RADIUS - me.radius - Math.hypot(endX, endZ);
        if (boundaryMargin < minMargin) minMargin = boundaryMargin;
        if (boundaryMargin < 0.35) {
          collisionRisk += (0.35 - boundaryMargin) * 14;
        }

        for (const h of hazards) {
          const dpx = h.x - pos.x;
          const dpz = h.z - pos.z;
          const rvx = h.vx - cvx;
          const rvz = h.vz - cvz;
          const rvSq = rvx * rvx + rvz * rvz;

          let tca = 0;
          if (rvSq > 0.0001) {
            tca = Math.max(0, Math.min(lookaheadSec, -(dpx * rvx + dpz * rvz) / rvSq));
          }

          const cax = dpx + rvx * tca;
          const caz = dpz + rvz * tca;
          const distCA = Math.hypot(cax, caz);
          const reqDist = me.radius + h.r + safetyMargin;
          const margin = distCA - reqDist;

          if (margin < minMargin) minMargin = margin;
          if (margin < 0) {
            const urgency = 1 + (lookaheadSec - tca) / lookaheadSec;
            collisionRisk += -margin * 16 * urgency;
          }
        }

        const angleDiff = Math.abs(((candHeading - desiredHeading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        const turnSmoothness = Math.abs(((candHeading - me.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        return -collisionRisk - angleDiff * 1.4 - turnSmoothness * 0.35 + Math.min(minMargin, 2.0) * 0.5;
      };

      let bestHeading = desiredHeading;
      let bestScore = -Infinity;

      for (const offset of CANDIDATE_STEER_ANGLES) {
        const cand = desiredHeading + offset;
        const sc = evalHeading(cand);
        if (sc > bestScore) {
          bestScore = sc;
          bestHeading = cand;
        }
      }

      me.heading = lerpAngle(me.heading, bestHeading, dt * 5.2);
      me.vx = Math.sin(me.heading) * me.speed;
      me.vz = Math.cos(me.heading) * me.speed;

      pos.x += me.vx * dt;
      pos.z += me.vz * dt;

      for (const h of hazards) {
        const dx = pos.x - h.x;
        const dz = pos.z - h.z;
        const dist = Math.hypot(dx, dz);
        const minSep = me.radius + h.r + 0.12;
        if (dist > 0.0001 && dist < minSep) {
          const push = (minSep - dist) * 0.55;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        }
      }

      const radial = Math.hypot(pos.x, pos.z);
      if (radial > PARK_RADIUS - me.radius) {
        const scaleBack = (PARK_RADIUS - me.radius) / radial;
        pos.x *= scaleBack;
        pos.z *= scaleBack;
        me.waypoint = this.pickOpenWaypoint(pos.x, pos.z, -pos.x, -pos.z);
      }

      me.group.rotation.y = me.heading;
    }

    updateCatchFraming(species) {
      if (!this.catchCamera) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const aspect = Math.max(0.35, w / h);
      const sScale = getSpeciesShowcaseScale(species);

      let sizeX = 1.65 * sScale;
      let sizeY = 1.65 * sScale;
      let sizeZ = 1.45 * sScale;
      let centerY = POKEMON_STAGE_VEC.y + sizeY * 0.5;

      if (this.catchTargetHolder && this.catchActiveModel) {
        const prevScale = this.catchTargetHolder.scale.x;
        const prevY = this.catchTargetHolder.position.y;
        this.catchTargetHolder.scale.setScalar(1);
        this.catchTargetHolder.position.copy(POKEMON_STAGE_VEC);
        this.catchTargetHolder.updateMatrixWorld(true);

        const box = new THREE.Box3();
        this.catchActiveModel.traverse((child) => {
          if (!child.isMesh || child.visible === false || child.userData.ignoreBounds) return;
          // Exclude decorative floating aura/sparkle rings when measuring physical Pokémon bounds
          let cur = child.parent;
          while (cur && cur !== this.catchActiveModel) {
            if (
              cur.name === 'shinySparkleAura' ||
              cur.name === 'supremeLightningAura' ||
              cur.name === 'lightHaloAura'
            ) {
              return;
            }
            cur = cur.parent;
          }
          box.expandByObject(child);
        });

        this.catchTargetHolder.scale.setScalar(prevScale);
        this.catchTargetHolder.position.y = prevY;
        this.catchTargetHolder.updateMatrixWorld(true);

        if (!box.isEmpty() && Number.isFinite(box.min.y) && Number.isFinite(box.max.y)) {
          const bSize = new THREE.Vector3();
          const bCenter = new THREE.Vector3();
          box.getSize(bSize);
          box.getCenter(bCenter);
          sizeX = Math.max(0.9, bSize.x);
          sizeY = Math.max(0.9, bSize.y);
          sizeZ = Math.max(0.9, bSize.z);
          centerY = bCenter.y;
        }
      }

      const framing = computeCatchCameraFramingPure({
        species,
        sizeX,
        sizeY,
        sizeZ,
        centerY,
        stageZ: POKEMON_STAGE_VEC.z,
        width: w,
        height: h,
      });

      this.catchCamera.fov = framing.fov;
      this.catchCamera.aspect = framing.aspect;
      this.catchCamera.position.set(0, framing.camY, framing.camZ);
      this.catchCamera.lookAt(0, framing.lookY, POKEMON_STAGE_VEC.z);
      this.catchCamera.updateProjectionMatrix();

      const camPos = this.catchCamera.position;
      const lookTarget = new THREE.Vector3(0, framing.lookY, POKEMON_STAGE_VEC.z);
      const camForward = lookTarget.sub(camPos).normalize();
      const camUp = new THREE.Vector3(0, -camForward.z, camForward.y).normalize();

      this.catchStageVec.set(POKEMON_STAGE_VEC.x, POKEMON_STAGE_VEC.y, POKEMON_STAGE_VEC.z);
      this.catchHitVec.set(
        POKEMON_HIT_COORDS.x,
        framing.hitY,
        POKEMON_HIT_COORDS.z
      );
      this.catchBallRestVec
        .copy(camPos)
        .addScaledVector(camForward, framing.ballDist)
        .addScaledVector(camUp, framing.ndcBallY * framing.halfHAtBall);

      if (this.catchFlashSphere) {
        this.catchFlashSphere.position.copy(this.catchHitVec);
      }
      if (this.catchBallGroup && this.throwCtrl.phase === 'idle' && !this.throwCtrl.dragging) {
        this.catchBallGroup.position.copy(this.catchBallRestVec);
      }
    }

    confirmMegaEncounter(megaEntry) {
      if (!megaEntry) return;
      this.enterCatchMiniGame(megaEntry);
    }

    enterCatchMiniGame(wildEntry) {
      this.gameMode = 'catch';
      this.activeEncounter = wildEntry;
      this.throwCtrl.phase = 'idle';
      this.throwCtrl.dragging = false;
      this.throwItem = { kind: 'ball', key: resolveActiveBallSelection(this.ballState) || 'poke' };
      this.hideTrajectoryGuide();

      while (this.catchTargetHolder.children.length > 0) {
        const ch = this.catchTargetHolder.children[0];
        if (ch.userData) ch.userData.disposed = true;
        this.catchTargetHolder.remove(ch);
      }

      const showScale = getSpeciesShowcaseScale(wildEntry.species);
      const model = buildPokemon3D(
        wildEntry.species,
        wildEntry.isShiny,
        wildEntry.nature,
        wildEntry.isDark,
        {
          scaleContext: 'showcase',
          isLight: Boolean(wildEntry.isLight),
          onGlbReady: () => {
            if (this.gameMode === 'catch') {
              this.updateCatchFraming(wildEntry.species);
              this.renderer.render(this.catchScene, this.catchCamera);
            }
          },
        }
      );
      this.catchActiveModel = model;
      if (shouldShowFourStarAura(wildEntry.stars, 'catch')) {
        attachEdgeOnlyFourStarAura(model, wildEntry.species, wildEntry.isShiny, wildEntry.nature);
      }
      this.catchTargetHolder.add(model);
      this.catchTargetHolder.visible = true;
      this.catchTargetHolder.scale.setScalar(1);

      this.clearCatchSparkles();
      if (wildEntry.isShiny) {
        this.catchShinyUpdater = attachShinySparkleAura(model, {
          radiusScale: 1.05 * Math.pow(showScale, 0.58),
        });
        SFX.shiny();
        this.callbacks.onToast(
          `✨ A Shiny ${wildEntry.isDark ? 'Dark ' : wildEntry.isLight ? 'Light ' : ''}${wildEntry.species.name} appeared!`,
          2400
        );
      } else if (wildEntry.isDark) {
        SFX.tapPokemon();
        this.callbacks.onToast(`Catch Dark ${wildEntry.species.name}!`, 2000);
      } else if (wildEntry.isEliteFourReward) {
        SFX.shiny();
        this.callbacks.onToast(`🏆 Champion Reward: 4★ ${wildEntry.species.name}!`, 2600);
      } else if (wildEntry.isRaidReward) {
        SFX.shiny();
        this.callbacks.onToast(`⚔️ Raid Boss Encounter: ${wildEntry.species.name}!`, 2600);
      } else {
        SFX.tapPokemon();
      }

      if (wildEntry.isLight && typeof attachLightHaloAura === 'function') {
        this.catchLightUpdater = attachLightHaloAura(model, { scale: showScale });
      }
      if (isSupremePokemon(wildEntry)) {
        this.catchSupremeUpdater = attachSupremeLightningAura(model, { scale: showScale });
      }

      this.updateCatchFraming(wildEntry.species);
      this.catchTargetHolder.position.copy(this.catchStageVec);

      this.throwCtrl.dragging = false;
      this.throwCtrl.samples = [];
      this.throwCtrl.curveAccumX = 0;
      this.resetBallToRest();
      this.updateCatchMiniGame(0.016);
      this.renderer.render(this.catchScene, this.catchCamera);
      this.callbacks.onModeChange('catch', {
        id: wildEntry.id,
        species: wildEntry.species,
        isShiny: wildEntry.isShiny,
        isDark: Boolean(wildEntry.isDark),
        isLarge: Boolean(wildEntry.isLarge),
        isLight: Boolean(wildEntry.isLight),
        isBalloonReward: Boolean(wildEntry.isBalloonReward),
        isMegaEncounter: Boolean(wildEntry.isMegaEncounter),
        isEliteFourReward: Boolean(wildEntry.isEliteFourReward),
        isRaidReward: Boolean(wildEntry.isRaidReward),
        nature: wildEntry.nature,
        stars: wildEntry.stars,
        attemptsUsed: wildEntry.attemptsUsed,
        maxAttempts: wildEntry.maxAttempts,
        activeBerryKey: wildEntry.activeBerryKey || null,
        activeBerryBonus: wildEntry.activeBerryBonus || 0,
        selectedBerryKey: null,
      });
    }

    returnToOverworld() {
      this.gameMode = 'overworld';
      this.activeEncounter = null;
      this.battleCtrl = null;
      this.clearBattleHolders();
      if (this.battleRaidBossRing) this.battleRaidBossRing.visible = false;
      this.throwCtrl.phase = 'idle';
      this.throwCtrl.dragging = false;
      this.throwCtrl.samples = [];
      this.throwCtrl.curveAccumX = 0;
      this.throwItem = { kind: 'ball', key: resolveActiveBallSelection(this.ballState) || 'poke' };
      this.catchBallRestVec.copy(BALL_REST_VEC);
      this.catchStageVec.copy(POKEMON_STAGE_VEC);
      this.catchHitVec.copy(POKEMON_HIT_VEC);
      this.hideTrajectoryGuide();
      this.clearCatchSparkles();
      this.resetBallToRest();
      this.renderer.render(this.scene, this.camera);
      this.callbacks.onModeChange('overworld', null);
    }

    updateEncounterThrowVisual(kind, key) {
      if (this.catchBallGroup) this.catchScene.remove(this.catchBallGroup);
      if (kind === 'berry') {
        this.renderedThrowVisualKey = `berry:${key}`;
        this.catchBallGroup = buildBerry3D(key);
        this.catchBallGroup.scale.setScalar(1.08);
      } else {
        this.renderedBallType = key;
        this.renderedThrowVisualKey = `ball:${key}`;
        this.catchBallGroup = buildPokeball3D(key);
        this.catchBallGroup.scale.setScalar(0.72);
      }
      this.catchBallGroup.position.copy(this.catchBallRestVec || BALL_REST_VEC);
      this.catchScene.add(this.catchBallGroup);
    }

    hideTrajectoryGuide() {
      for (const d of this.trajectoryDots) d.visible = false;
    }

    clearCatchSparkles() {
      this.catchShinyUpdater = null;
      this.catchLightUpdater = null;
      this.catchSupremeUpdater = null;
      for (const p of this.berryPopParticles) this.catchScene.remove(p.mesh);
      this.berryPopParticles = [];
    }

    spawnBerryHitSplash(berryColor) {
      const geo = getSharedGeo();
      const tint = berryColor || '#fb7185';
      const hitPos = this.catchHitVec || POKEMON_HIT_VEC;
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.35;
        const speed = 1.6 + Math.random() * 1.4;
        const mesh = new THREE.Mesh(
          geo.sphere,
          getBasicMat(i % 2 === 0 ? tint : '#bbf7d0')
        );
        mesh.position.set(
          hitPos.x + Math.cos(angle) * 0.25,
          hitPos.y + 0.05,
          hitPos.z + 0.15
        );
        mesh.scale.setScalar(0.085);
        this.catchScene.add(mesh);
        this.berryPopParticles.push({
          mesh,
          vx: Math.cos(angle) * speed,
          vy: 1.5 + Math.random() * 1.4,
          vz: Math.sin(angle) * speed * 0.35,
          age: 0,
        });
      }
    }

    resetBallToRest() {
      this.throwCtrl.phase = 'idle';
      this.throwCtrl.phaseTime = 0;
      this.hideTrajectoryGuide();
      this.syncSelectedBallAndVisual();
      if (this.catchBallGroup) {
        this.catchBallGroup.position.copy(this.catchBallRestVec || BALL_REST_VEC);
        this.catchBallGroup.rotation.set(0, 0, 0);
        this.catchBallGroup.scale.setScalar(this.throwItem.kind === 'berry' ? 1.08 : 0.72);
      }
      this.catchFlashSphere.material.opacity = 0;
    }

    triggerPokemonFlee() {
      if (!this.activeEncounter) return;
      const fledName = this.activeEncounter.species.name;
      const fledId = this.activeEncounter.id;
      const isSpecialReward =
        Boolean(this.activeEncounter.isBalloonReward) ||
        Boolean(this.activeEncounter.isEliteFourReward) ||
        Boolean(this.activeEncounter.isRaidReward);
      SFX.flee();
      this.callbacks.onToast(`💨 Oh no! ${this.activeEncounter.isDark ? 'Dark ' : ''}${fledName} ran away!`, 2300);
      if (!isSpecialReward) {
        this.removeWildPokemonById(fledId);
      }
      this.returnToOverworld();
    }

    updateOverworldTap(clientX, clientY) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);

      if (this.rocketBalloon) {
        const balloonHits = this.raycaster.intersectObject(this.rocketBalloon.group, true);
        if (balloonHits.length > 0) {
          this.callbacks.onBalloonTap?.(this.rocketBalloon.enemyCandidate);
          return;
        }
      }

      if (this.raidBossSpawn) {
        const raidHits = this.raycaster.intersectObject(this.raidBossSpawn.group, true);
        if (raidHits.length > 0) {
          this.callbacks.onRaidBossTap?.(this.raidBossSpawn.bossCandidate);
          return;
        }
      }

      if (this.buddy) {
        const buddyHits = this.raycaster.intersectObject(this.buddy.group, true);
        if (buddyHits.length > 0) {
          this.buddy.cheerTimer = 0.85;
          this.spawnBuddyHearts(this.buddy.group.position.x, this.buddy.group.position.z);
          SFX.buddyCheer();
          this.callbacks.onToast(`❤️ ${this.buddy.record.species.name} is happy to walk with you!`, 1600);
          return;
        }
      }

      if (this.berrySpawns.length > 0) {
        const berryGroups = this.berrySpawns.map((b) => b.group);
        const berryHits = this.raycaster.intersectObjects(berryGroups, true);
        if (berryHits.length > 0) {
          let obj = berryHits[0].object;
          while (obj && !obj.userData.berryId && obj.parent) {
            obj = obj.parent;
          }
          const matchedBerry = this.berrySpawns.find(
            (b) => b.id === (obj && obj.userData && obj.userData.berryId)
          );
          if (matchedBerry) {
            this.collectMapBerry(matchedBerry, false);
            return;
          }
        }
      }

      const wildGroups = this.wildSpawns.map((w) => w.group);
      const hits = this.raycaster.intersectObjects(wildGroups, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData.wildId && obj.parent) {
          obj = obj.parent;
        }
        const matched = this.wildSpawns.find((w) => w.id === (obj && obj.userData && obj.userData.wildId));
        if (matched) {
          const megaRoll = rollMegaEncounter(matched.species, POKEMON_SPECIES);
          if (megaRoll.isMegaEncounter && megaRoll.megaSpecies && this.callbacks.onMegaEncounter) {
            this.playerTargetPos = null;
            SFX.shiny();
            this.callbacks.onMegaEncounter({
              id: matched.id,
              species: megaRoll.megaSpecies,
              baseSpecies: matched.species,
              isShiny: megaRoll.isShiny,
              isDark: Boolean(matched.isDark),
              isMegaEncounter: true,
              nature: matched.nature,
              stars: matched.stars,
              attemptsUsed: 0,
              maxAttempts: Math.max(4, matched.maxAttempts),
            });
            return;
          }
          this.enterCatchMiniGame(matched);
          return;
        }
      }

      const gHits = this.raycaster.intersectObject(this.groundMesh, false);
      if (gHits.length > 0) {
        const p = gHits[0].point;
        const clampedR = Math.min(PARK_RADIUS - 0.5, Math.hypot(p.x, p.z));
        const angle = Math.atan2(p.z, p.x);
        this.playerTargetPos = new THREE.Vector3(Math.cos(angle) * clampedR, 0, Math.sin(angle) * clampedR);
        this.spawnGroundRipple(this.playerTargetPos.x, this.playerTargetPos.z);
      }
    }

    onPointerDown(e) {
      if (this.gameMode === 'overworld') {
        this.updateOverworldTap(e.clientX, e.clientY);
      } else if (this.gameMode === 'catch') {
        if (this.throwCtrl.phase !== 'idle' || !this.activeEncounter) return;
        const activeKey = this.syncSelectedBallAndVisual();
        if (!activeKey) {
          this.callbacks.onToast('Out of Poké Balls! Waiting for recharge...', 1800);
          return;
        }
        this.throwCtrl.dragging = true;
        this.throwCtrl.startX = e.clientX;
        this.throwCtrl.startY = e.clientY;
        this.throwCtrl.lastX = e.clientX;
        this.throwCtrl.curveAccumX = 0;
        this.throwCtrl.samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      }
    }

    onPointerMove(e) {
      if (this.gameMode !== 'catch' || !this.throwCtrl.dragging) return;
      const stepDx = e.clientX - this.throwCtrl.lastX;
      const dx = e.clientX - this.throwCtrl.startX;
      const dy = e.clientY - this.throwCtrl.startY;

      const rect = this.renderer.domElement.getBoundingClientRect();
      const viewH = Math.max(540, rect.height);
      const upwardProgress = Math.max(0, (this.throwCtrl.startY - e.clientY) / (viewH * 0.16));
      if (upwardProgress > 0.18 && upwardProgress < 0.92) {
        this.throwCtrl.curveAccumX += stepDx;
      }
      this.throwCtrl.lastX = e.clientX;
      this.throwCtrl.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (this.throwCtrl.samples.length > 20) this.throwCtrl.samples.shift();

      const restVec = this.catchBallRestVec || BALL_REST_VEC;
      const dragScale = 5.8 / viewH;
      const centerDx = e.clientX - (rect.left + rect.width * 0.5);
      const blendedDx = dx * 0.45 + centerDx * 0.55;
      const clampedWorldX = Math.max(-2.1, Math.min(2.1, blendedDx * dragScale));
      const clampedUpWorld = Math.max(-0.35, Math.min(1.45, -dy * dragScale * 0.65));
      this.catchBallGroup.position.x = restVec.x + clampedWorldX;
      this.catchBallGroup.position.y = restVec.y + clampedUpWorld;
      this.catchBallGroup.position.z = restVec.z - Math.max(0, clampedUpWorld) * 0.72;
      this.catchBallGroup.rotation.z = Math.max(-0.6, Math.min(0.6, -stepDx * 0.015));
      this.catchBallGroup.rotation.x -= Math.max(0, -dy) * 0.0005;

      const effectiveBallKey =
        this.throwItem.kind === 'berry' ? 'poke' : this.ballState.selected;
      const previewParams = computeSwipeThrowParamsPure({
        startX: this.throwCtrl.startX,
        startY: this.throwCtrl.startY,
        endX: e.clientX,
        endY: e.clientY,
        curveAccumX: this.throwCtrl.curveAccumX,
        samples: this.throwCtrl.samples,
        viewportWidth: rect.width,
        viewportHeight: rect.height,
        ballKey: effectiveBallKey,
      });

      const isMasterThrow = effectiveBallKey === 'master' && previewParams.willHit;
      if (previewParams.upwardFlick <= 18 && !isMasterThrow) {
        this.hideTrajectoryGuide();
      } else {
        const hitYOffset = (this.catchHitVec ? this.catchHitVec.y : POKEMON_HIT_COORDS.y) - POKEMON_HIT_COORDS.y;
        const endP = new THREE.Vector3(previewParams.landingX, previewParams.landingY + hitYOffset, previewParams.landingZ);
        const dotMat = previewParams.willHit ? this.trajectoryDotMatHit : this.trajectoryDotMatMiss;
        for (let i = 0; i < this.trajectoryDots.length; i++) {
          const p = (i + 1) / (this.trajectoryDots.length + 1);
          const dot = this.trajectoryDots[i];
          dot.material = dotMat;
          dot.position.lerpVectors(this.catchBallGroup.position, endP, p);
          dot.position.x += Math.sin(p * Math.PI) * previewParams.bendCurveX;
          dot.position.y += Math.sin(p * Math.PI) * previewParams.arcPeak;
          dot.visible = true;
        }
      }
    }

    onPointerUp(e) {
      if (this.gameMode !== 'catch' || !this.throwCtrl.dragging) return;
      this.throwCtrl.dragging = false;
      this.hideTrajectoryGuide();

      const rect = this.renderer.domElement.getBoundingClientRect();
      const throwKind = this.throwItem.kind;
      const throwKey = throwKind === 'berry' ? this.throwItem.key : this.ballState.selected;
      const effectiveBallKey = throwKind === 'berry' ? 'poke' : throwKey;
      const params = computeSwipeThrowParamsPure({
        startX: this.throwCtrl.startX,
        startY: this.throwCtrl.startY,
        endX: e.clientX,
        endY: e.clientY,
        curveAccumX: this.throwCtrl.curveAccumX,
        samples: this.throwCtrl.samples,
        viewportWidth: rect.width,
        viewportHeight: rect.height,
        ballKey: effectiveBallKey,
      });

      if (params.upwardFlick > 20 || (effectiveBallKey === 'master' && params.willHit)) {
        const hitYOffset = (this.catchHitVec ? this.catchHitVec.y : POKEMON_HIT_COORDS.y) - POKEMON_HIT_COORDS.y;
        this.throwCtrl.phase = 'flying';
        this.throwCtrl.phaseTime = 0;
        this.throwCtrl.flightDuration = Math.max(0.42, Math.min(0.68, 0.62 - params.upwardFlick * 0.00055));
        this.throwCtrl.startPos.copy(this.catchBallGroup.position);
        this.throwCtrl.endPos.set(params.landingX, params.landingY + hitYOffset, params.landingZ);
        this.throwCtrl.bendCurveX = params.bendCurveX;
        this.throwCtrl.arcPeak = params.arcPeak;
        this.throwCtrl.willHit = params.willHit;
        this.throwCtrl.throwKind = throwKind;
        this.throwCtrl.throwKey = throwKey;
        SFX.throwBall();
      } else {
        this.resetBallToRest();
      }
    }

    onKeyDown(e) {
      this.keysPressed.add(e.code);
    }

    onKeyUp(e) {
      this.keysPressed.delete(e.code);
    }

    clearInputs() {
      this.keysPressed.clear();
    }

    onVisibilityResume() {
      this.clearInputs();
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const nowClock = Date.now();
        const elapsed = Math.max(0, (nowClock - this.lastClockMs) / 1000);
        this.lastClockMs = nowClock;
        if (elapsed > 0.05) {
          this.advanceWorldTimers(elapsed);
          this.emitHudTick();
        }
      }
    }

    onResize() {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.activeEncounter && this.gameMode === 'catch') {
        this.updateCatchFraming(this.activeEncounter.species);
      } else {
        this.catchCamera.aspect = w / h;
        this.catchCamera.updateProjectionMatrix();
      }
      this.updateBattleFraming();
      this.renderer.setSize(w, h);
      // Immediately render resized frame so buffer never flashes blank
      if (this.gameMode === 'overworld') {
        this.renderer.render(this.scene, this.camera);
      } else if (this.gameMode === 'battle') {
        this.renderer.render(this.battleScene, this.battleCamera);
      } else {
        this.renderer.render(this.catchScene, this.catchCamera);
      }
    }

    bindEvents() {
      const canvas = this.renderer.domElement;
      canvas.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerUp);

      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.clearInputs);
      document.addEventListener('visibilitychange', this.onVisibilityResume);
      window.addEventListener('resize', this.onResize);
    }

    updateOverworld(dt, nowSec, timerDt) {
      const stepSec = timerDt === undefined ? dt : timerDt;
      for (const c of this.clouds) {
        c.position.x += dt * 0.45;
        if (c.position.x > 26) c.position.x = -26;
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.age += dt;
        const p = r.age / 0.55;
        if (p >= 1) {
          this.scene.remove(r.mesh);
          this.ripples.splice(i, 1);
        } else {
          r.mesh.scale.setScalar(0.36 * (1 + p * 2.6));
          r.mesh.material.opacity = (1 - p) * 0.9;
        }
      }

      for (let i = this.buddyHearts.length - 1; i >= 0; i--) {
        const h = this.buddyHearts[i];
        h.age += dt;
        if (h.age >= 0.85) {
          this.scene.remove(h.mesh);
          this.buddyHearts.splice(i, 1);
        } else {
          h.mesh.position.y += h.vy * dt;
          h.mesh.position.x += h.vx * dt;
          h.mesh.rotation.y += dt * 4;
          h.mesh.scale.setScalar(0.11 * (1 - h.age / 0.85));
        }
      }

      let kbX = 0;
      let kbZ = 0;
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) kbZ -= 1;
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) kbZ += 1;
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) kbX -= 1;
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) kbX += 1;

      let playerMoved = false;
      if (kbX !== 0 || kbZ !== 0) {
        this.playerTargetPos = null;
        const len = Math.hypot(kbX, kbZ);
        this.scratchDelta.set(kbX / len, 0, kbZ / len);
        this.playerGroup.position.addScaledVector(this.scratchDelta, PLAYER_SPEED * dt);
        this.playerHeading = Math.atan2(this.scratchDelta.x, this.scratchDelta.z);
        this.playerGroup.rotation.y = this.playerHeading;
        playerMoved = true;
      } else if (this.playerTargetPos) {
        this.scratchDelta.subVectors(this.playerTargetPos, this.playerGroup.position);
        this.scratchDelta.y = 0;
        const dist = this.scratchDelta.length();
        if (dist > 0.14) {
          this.scratchDelta.normalize();
          this.playerGroup.position.addScaledVector(this.scratchDelta, Math.min(dist, PLAYER_SPEED * dt));
          this.playerHeading = Math.atan2(this.scratchDelta.x, this.scratchDelta.z);
          this.playerGroup.rotation.y = this.playerHeading;
          playerMoved = true;
        } else {
          this.playerTargetPos = null;
        }
      }

      if (playerMoved) {
        for (const obs of this.parkObstacles) {
          const dx = this.playerGroup.position.x - obs.x;
          const dz = this.playerGroup.position.z - obs.z;
          const d = Math.hypot(dx, dz);
          const minD = obs.r + PLAYER_RADIUS;
          if (d > 0.001 && d < minD) {
            this.playerGroup.position.x = obs.x + (dx / d) * minD;
            this.playerGroup.position.z = obs.z + (dz / d) * minD;
          }
        }
        const rad = Math.hypot(this.playerGroup.position.x, this.playerGroup.position.z);
        if (rad > PARK_RADIUS - PLAYER_RADIUS) {
          const k = (PARK_RADIUS - PLAYER_RADIUS) / rad;
          this.playerGroup.position.x *= k;
          this.playerGroup.position.z *= k;
        }

        this.walkAnimPhase += dt * 14;
        this.playerLeftLeg.rotation.x = Math.sin(this.walkAnimPhase) * 0.55;
        this.playerRightLeg.rotation.x = -Math.sin(this.walkAnimPhase) * 0.55;
        this.playerLeftArm.rotation.x = -Math.sin(this.walkAnimPhase) * 0.45;
        this.playerRightArm.rotation.x = Math.sin(this.walkAnimPhase) * 0.45;
        this.stepSoundTimer += dt;
        if (this.stepSoundTimer >= 0.28) {
          this.stepSoundTimer = 0;
          SFX.step();
        }
      } else {
        this.playerLeftLeg.rotation.x = 0;
        this.playerRightLeg.rotation.x = 0;
        this.playerLeftArm.rotation.x = 0;
        this.playerRightArm.rotation.x = 0;
      }

      if (this.buddy) {
        const b = this.buddy;
        const step = computeBuddyFollowStep({
          buddyX: b.group.position.x,
          buddyZ: b.group.position.z,
          buddyHeading: b.heading,
          buddyRadius: (b.record.species.radius || 0.72) * getBuddyScaleMultiplierPure(b.record),
          playerX: this.playerGroup.position.x,
          playerZ: this.playerGroup.position.z,
          playerHeading: this.playerHeading,
          obstacles: this.parkObstacles,
          dt,
        });

        b.group.position.x = step.x;
        b.group.position.z = step.z;
        b.heading = step.heading;
        b.group.rotation.y = step.heading;

        if (b.cheerTimer > 0) {
          b.cheerTimer = Math.max(0, b.cheerTimer - dt);
          b.model.position.y = Math.abs(Math.sin(b.cheerTimer * Math.PI * 3)) * 0.36;
          b.model.rotation.z = Math.sin(b.cheerTimer * Math.PI * 4) * 0.08;
        } else if (step.isMoving) {
          b.hopPhase += dt * (6.2 + step.speed * 1.4);
          b.model.position.y = Math.abs(Math.sin(b.hopPhase)) * 0.2;
          b.model.rotation.z = Math.sin(b.hopPhase * 0.5) * 0.07;
        } else {
          b.hopPhase += dt * 3.0;
          b.model.position.y = Math.abs(Math.sin(b.hopPhase)) * 0.05;
          b.model.rotation.z = 0;
        }

        if (
          window.PokemonModelLoader &&
          typeof window.PokemonModelLoader.animatePokemonGroup === 'function'
        ) {
          window.PokemonModelLoader.animatePokemonGroup(b.model, nowSec, dt, {
            isMoving: step.isMoving,
            phaseOffset: 0.4,
          });
        } else if (b.model.userData && b.model.userData.glbMixer) {
          b.model.userData.glbMixer.update(dt);
        }
        if (b.auraUpdater) {
          b.auraUpdater.update(nowSec);
        }
        if (b.shinyUpdater) {
          b.shinyUpdater.update(nowSec);
        }
        if (b.lightUpdater) {
          b.lightUpdater.update(nowSec);
        }
        if (b.supremeUpdater) {
          b.supremeUpdater.update(nowSec);
        }
      }

      const targetCamX = this.playerGroup.position.x + CAM_OFFSET.x;
      const targetCamZ = this.playerGroup.position.z + CAM_OFFSET.z;
      const dampAlpha = 1 - Math.exp(-8 * dt);
      this.camera.position.x += (targetCamX - this.camera.position.x) * dampAlpha;
      this.camera.position.y = CAM_OFFSET.y;
      this.camera.position.z += (targetCamZ - this.camera.position.z) * dampAlpha;
      this.camera.lookAt(
        this.playerGroup.position.x + CAM_LOOK_OFFSET.x,
        CAM_LOOK_OFFSET.y,
        this.playerGroup.position.z + CAM_LOOK_OFFSET.z
      );

      for (let i = this.berrySpawns.length - 1; i >= 0; i--) {
        const b = this.berrySpawns[i];
        b.model.position.y = 0.34 + Math.sin(nowSec * 3.1 + b.phase) * 0.08;
        b.model.rotation.y += dt * 1.4;
        if (
          Math.hypot(
            this.playerGroup.position.x - b.group.position.x,
            this.playerGroup.position.z - b.group.position.z
          ) < 1.25
        ) {
          this.collectMapBerry(b, true);
        }
      }

      if (this.rocketBalloon) {
        const rb = this.rocketBalloon;
        const p = Math.min(1, rb.elapsed / rb.duration);
        const x = rb.startX + (rb.endX - rb.startX) * p;
        const y = 2.65 + Math.sin(p * Math.PI) * 0.45 + Math.sin(nowSec * 2.2) * 0.18;
        rb.group.position.set(x, y, rb.laneZ);
        rb.group.rotation.y = Math.sin(nowSec * 0.9) * 0.18;
        rb.group.rotation.z = Math.sin(nowSec * 1.4) * 0.06;
        rb.shadow.position.set(x, 0.03, rb.laneZ);
      }

      if (this.raidBossSpawn) {
        const rbs = this.raidBossSpawn;
        this.computePredictiveSteering(rbs, dt);
        rbs.watchdogTimer += dt;
        if (rbs.watchdogTimer >= 3.0) {
          const moved = rbs.group.position.distanceTo(rbs.watchdogAnchor);
          if (moved < 0.25) {
            rbs.waypoint = this.pickOpenWaypoint(rbs.group.position.x, rbs.group.position.z);
            rbs.heading = Math.atan2(
              rbs.waypoint.x - rbs.group.position.x,
              rbs.waypoint.z - rbs.group.position.z
            );
          }
          rbs.watchdogAnchor.copy(rbs.group.position);
          rbs.watchdogTimer = 0;
        }
        rbs.hopPhase += dt * (4.2 + rbs.speed * 1.1);
        rbs.model.position.y = Math.abs(Math.sin(rbs.hopPhase)) * 0.22;
        rbs.model.rotation.z = Math.sin(rbs.hopPhase * 0.5) * 0.045;
        if (
          window.PokemonModelLoader &&
          typeof window.PokemonModelLoader.animatePokemonGroup === 'function'
        ) {
          window.PokemonModelLoader.animatePokemonGroup(rbs.model, nowSec, dt, {
            isMoving: (rbs.speed || 0) > 0.05,
            phaseOffset: 1.1,
          });
        } else if (rbs.model.userData && rbs.model.userData.glbMixer) {
          rbs.model.userData.glbMixer.update(dt);
        }
        if (rbs.ring && rbs.ring.material) {
          rbs.ring.material.opacity = 0.56 + Math.sin(nowSec * 5.2) * 0.24;
        }
      }

      for (let i = this.wildSpawns.length - 1; i >= 0; i--) {
        const w = this.wildSpawns[i];
        this.computePredictiveSteering(w, dt);
        w.watchdogTimer += dt;
        if (w.watchdogTimer >= 3.0) {
          const moved = w.group.position.distanceTo(w.watchdogAnchor);
          if (moved < 0.25) {
            let awayX = 0;
            let awayZ = 0;
            for (const obs of this.parkObstacles) {
              const dx = w.group.position.x - obs.x;
              const dz = w.group.position.z - obs.z;
              const d = Math.max(0.2, Math.hypot(dx, dz));
              if (d < 4.5) {
                awayX += dx / d;
                awayZ += dz / d;
              }
            }
            w.waypoint = this.pickOpenWaypoint(w.group.position.x, w.group.position.z, awayX, awayZ);
            w.heading = Math.atan2(w.waypoint.x - w.group.position.x, w.waypoint.z - w.group.position.z);
          }
          w.watchdogAnchor.copy(w.group.position);
          w.watchdogTimer = 0;
        }

        w.hopPhase += dt * (5.2 + w.speed * 1.4);
        w.model.position.y = Math.abs(Math.sin(w.hopPhase)) * 0.16;
        w.model.rotation.z = Math.sin(w.hopPhase * 0.5) * 0.065;
        if (
          window.PokemonModelLoader &&
          typeof window.PokemonModelLoader.animatePokemonGroup === 'function'
        ) {
          window.PokemonModelLoader.animatePokemonGroup(w.model, nowSec, dt, {
            isMoving: (w.speed || 0) > 0.05,
            phaseOffset: (w.hopPhase || 0) * 0.1,
          });
        } else if (w.model.userData && w.model.userData.glbMixer) {
          w.model.userData.glbMixer.update(dt);
        }
        if (w.shinyUpdater) {
          w.shinyUpdater.update(nowSec);
        }
      }
    }

    advanceWorldTimers(stepSec) {
      if (!(stepSec > 0)) return false;
      const ballRespawned = tickBallRespawnsPure(this.ballState, stepSec);
      if (ballRespawned && this.gameMode === 'catch' && this.throwCtrl.phase === 'idle') {
        this.syncSelectedBallAndVisual();
      }

      const activeId = this.gameMode === 'catch' && this.activeEncounter ? this.activeEncounter.id : null;

      // Age & despawn wild Pokémon (keep current encounter target intact if actively catching)
      for (let i = this.wildSpawns.length - 1; i >= 0; i--) {
        const w = this.wildSpawns[i];
        w.ageSec += stepSec;
        if (w.ageSec >= WILD_DESPAWN_SEC && w.id !== activeId) {
          this.removeWildPokemonById(w.id);
        }
      }

      for (let i = this.berrySpawns.length - 1; i >= 0; i--) {
        const b = this.berrySpawns[i];
        b.ageSec += stepSec;
        if (b.ageSec >= BERRY_DESPAWN_SEC) {
          this.removeMapBerryById(b.id);
        }
      }

      if (stepSec >= MAX_WILD_ON_MAP * AUTO_SPAWN_SEC) {
        // Extended out-of-app or background sleep: fill park cleanly to 10 Pokémon, 8 berries & balloon
        let idx = 0;
        while (this.wildSpawns.length < MAX_WILD_ON_MAP) {
          const spawned = this.spawnWildPokemon(false);
          if (!spawned) break;
          spawned.ageSec = (idx * 7) % 60;
          idx += 1;
        }
        this.autoSpawnTimer = (this.autoSpawnTimer + stepSec) % AUTO_SPAWN_SEC;

        let bIdx = 0;
        while (this.berrySpawns.length < MAX_BERRIES_ON_MAP) {
          const b = this.spawnMapBerry(false);
          if (!b) break;
          b.ageSec = (bIdx * 8) % 55;
          bIdx += 1;
        }
        this.berrySpawnTimer = (this.berrySpawnTimer + stepSec) % BERRY_AUTO_SPAWN_SEC;
      } else {
        this.autoSpawnTimer += stepSec;
        while (this.autoSpawnTimer >= AUTO_SPAWN_SEC) {
          this.autoSpawnTimer -= AUTO_SPAWN_SEC;
          this.spawnWildPokemon(false);
        }

        this.berrySpawnTimer += stepSec;
        while (this.berrySpawnTimer >= BERRY_AUTO_SPAWN_SEC) {
          this.berrySpawnTimer -= BERRY_AUTO_SPAWN_SEC;
          this.spawnMapBerry(false);
        }
      }

      if (this.gameMode !== 'battle') {
        if (!this.rocketBalloon) {
          this.balloonTimer += stepSec;
          if (this.balloonTimer >= BALLOON_INTERVAL_SEC) {
            this.balloonTimer = 0;
            this.spawnRocketBalloon();
          }
        } else {
          this.rocketBalloon.elapsed += stepSec;
          if (this.rocketBalloon.elapsed >= this.rocketBalloon.duration) {
            this.removeRocketBalloon();
          }
        }

        if (!this.raidBossSpawn) {
          this.raidTimer += stepSec;
          if (this.raidTimer >= RAID_INTERVAL_SEC) {
            this.raidTimer = 0;
            this.spawnRaidBoss();
          }
        } else {
          this.raidBossSpawn.elapsed += stepSec;
          if (this.raidBossSpawn.elapsed >= this.raidBossSpawn.duration) {
            this.removeRaidBoss();
          }
        }
      }

      return ballRespawned;
    }

    updateBattleScene(dt) {
      if (this.gameMode !== 'battle' || !this.battleCtrl) return;
      const b = this.battleCtrl;
      b.elapsed += dt;
      const t = b.elapsed;
      const p = Math.min(1, t / b.duration);

      if (b.mode === 'raid') {
        const fighters = b.raidFighters || [];
        const hasAnimHelper =
          window.PokemonModelLoader && typeof window.PokemonModelLoader.animatePokemonGroup === 'function';
        fighters.forEach((f, idx) => {
          if (f.model) {
            if (hasAnimHelper) {
              window.PokemonModelLoader.animatePokemonGroup(f.model, t, dt, { phaseOffset: idx * 0.7 });
            } else if (f.model.userData && f.model.userData.glbMixer) {
              f.model.userData.glbMixer.update(dt);
            }
          }
          if (f.shinyUpdater) f.shinyUpdater.update(t);
          if (f.lightUpdater) f.lightUpdater.update(t);
          if (f.supremeUpdater) f.supremeUpdater.update(t);
        });
        if (b.eModel) {
          if (hasAnimHelper) {
            window.PokemonModelLoader.animatePokemonGroup(b.eModel, t, dt, { phaseOffset: 2.1 });
          } else if (b.eModel.userData && b.eModel.userData.glbMixer) {
            b.eModel.userData.glbMixer.update(dt);
          }
        }
        if (b.enemyShinyUpdater) b.enemyShinyUpdater.update(t);
        if (b.enemyLightUpdater) b.enemyLightUpdater.update(t);
        if (b.enemySupremeUpdater) b.enemySupremeUpdater.update(t);

        const bossName = b.enemyCandidate.species.name;
        const offsetX = this.battleFighterOffsetX || 2.8;
        const slots = this.battleRaidSlotPositions && this.battleRaidSlotPositions.length >= 3
          ? this.battleRaidSlotPositions
          : [
              { x: -offsetX * 1.15, y: 2.35, z: -2.6 },
              { x: -offsetX * 0.66, y: 1.1, z: 0.1 },
              { x: -offsetX * 1.12, y: 0.0, z: 2.6 },
            ];
        const bossPos = { x: offsetX * 0.98, y: 0, z: 0 };
        const bossImpactY = 1.45;
        if (this.battleRaidBossRing) {
          this.battleRaidBossRing.material.opacity = 0.55 + Math.sin(t * 6) * 0.2;
        }

        const standingFlags = Array.isArray(b.outcome.standingFlags)
          ? b.outcome.standingFlags
          : fighters.map(() => b.outcome.playerWon);
        const faintFractions = Array.isArray(b.outcome.faintFractions)
          ? b.outcome.faintFractions
          : standingFlags.map((st) => (st ? null : 0.85));
        const earlyEndFrac = typeof b.outcome.earlyEndFrac === 'number' ? b.outcome.earlyEndFrac : null;

        const liveStanding = fighters.map((_, idx) => {
          if (standingFlags[idx]) return true;
          const fFrac = faintFractions[idx];
          return typeof fFrac === 'number' ? p < fFrac : p < 0.85;
        });
        if (!b.faintTriggered) b.faintTriggered = fighters.map(() => false);
        fighters.forEach((_, idx) => {
          if (!liveStanding[idx] && !b.faintTriggered[idx]) {
            b.faintTriggered[idx] = true;
            SFX.flee();
          }
        });

        const livingIndices = [];
        for (let i = 0; i < fighters.length; i++) {
          if (liveStanding[i]) livingIndices.push(i);
        }

        const cycleDur = b.duration >= 15 ? 2.0 : 1.5;
        const stepIdx = Math.floor(t / cycleDur);
        if (stepIdx !== b.lastStepIdx) {
          b.lastStepIdx = stepIdx;
          if (stepIdx % 2 === 0) SFX.throwBall();
          else SFX.bounce();
        }
        const cycle = t % cycleDur;
        const isPlayerAttacking = stepIdx % 2 === 0;
        const combatEndFrac = earlyEndFrac !== null ? earlyEndFrac : 0.85;
        const earlyFinishFrac = earlyEndFrac !== null ? Math.min(1, earlyEndFrac + 0.055) : 1.0;

        const pBaseScale = this.battlePlayerBaseScale || 0.8;
        const eBaseScale = this.battleEnemyBaseScale || 2.8;
        const vfxScale = Math.max(0.85, Math.min(1.65, offsetX / 2.2));

        let playerHp = 100;
        let enemyHp = 100;
        let banner = `3v1 Raid vs Giant ${bossName}!`;

        if (p < combatEndFrac && livingIndices.length > 0) {
          const dmgP = p / Math.max(0.25, combatEndFrac);
          if (b.outcome.playerWon) {
            playerHp = Math.max(20, Math.round((livingIndices.length / Math.max(1, fighters.length)) * (100 - dmgP * 40)));
            enemyHp = Math.round(100 - dmgP * 84);
          } else {
            playerHp = Math.max(5, Math.round((livingIndices.length / Math.max(1, fighters.length)) * (100 - dmgP * 75)));
            enemyHp = Math.round(100 - dmgP * 48);
          }

          const projEnd = cycleDur * 0.56;
          const lungeSigns = [0, 0, 0];
          const liftOffsets = [0, 0, 0];
          let eLungeX = 0;
          let eLiftY = 0;
          let quakeX = 0;
          let quakeY = 0;

          if (isPlayerAttacking) {
            const orbP = cycle < projEnd ? cycle / projEnd : null;
            const hitP = cycle >= projEnd ? (cycle - projEnd) / (cycleDur - projEnd) : null;
            let superHit = false;
            const attackingNames = [];

            for (let idx = 0; idx < fighters.length; idx++) {
              const f = fighters[idx];
              const rig = this.battleVfxRigs && this.battleVfxRigs[idx];
              if (!liveStanding[idx]) {
                this.hideBattleVfxPool(idx);
                if (rig && rig.burst && rig.burst.material) rig.burst.material.opacity = 0;
                continue;
              }
              attackingNames.push(f.record.species.name);
              const fSlot = slots[idx] || slots[0];
              const fMove = f.move;
              const fVariant = classifyBattleVfxVariantPure ? classifyBattleVfxVariantPure(fMove) : ((fMove && fMove.vfx) || 'beam');
              const isDash =
                fVariant === 'aura_rush' ||
                fVariant === 'slash' ||
                fVariant === 'dragon_claw' ||
                fVariant === 'steel_meteor';
              const isSky = fVariant === 'wingattack' || fVariant === 'aeroblast' || fVariant === 'dragon_meteor';
              const isFloat = fVariant === 'psychic' || fVariant === 'shadow' || fVariant === 'fairy';

              if (orbP !== null) {
                const startY = fSlot.y || 0;
                if (rig && rig.group) {
                  rig.group.position.set(
                    0,
                    startY * (1 - orbP) + bossImpactY * orbP,
                    fSlot.z + (bossPos.z - fSlot.z) * orbP
                  );
                }
                this.renderSignatureMoveVfx(fMove, fSlot.x, bossPos.x, orbP, 0, true, t, vfxScale * 0.85, idx);
                if (rig && rig.burst && rig.burst.material) rig.burst.material.opacity = 0;
                lungeSigns[idx] = isDash ? Math.sin(orbP * Math.PI) * 1.15 : Math.sin(orbP * Math.PI) * 0.36;
                liftOffsets[idx] = isSky ? Math.sin(orbP * Math.PI) * 0.45 : isFloat ? Math.sin(orbP * Math.PI) * 0.25 : 0;
                if (fVariant === 'earth') {
                  quakeX = Math.sin(t * 48) * 0.08 * orbP;
                  quakeY = Math.cos(t * 54) * 0.06 * orbP;
                }
              } else {
                if (rig && rig.group) {
                  rig.group.position.set(0, bossImpactY + (1 - idx) * 0.35, bossPos.z);
                }
                this.renderSignatureMoveVfx(fMove, fSlot.x, bossPos.x, null, hitP, true, t, vfxScale * 0.85, idx);
                if (rig && rig.burst && rig.burst.material) {
                  rig.burst.position.set(bossPos.x, bossImpactY + (1 - idx) * 0.45, bossPos.z);
                  rig.burst.material.color.set(getTypeColor(fMove && fMove.type));
                  rig.burst.material.opacity = Math.sin(hitP * Math.PI) * 0.55;
                  rig.burst.scale.setScalar((0.55 + hitP * 0.8) * Math.min(1.3, offsetX / 2.0));
                }
                if (fMove && fMove.effectiveness > 1) superHit = true;
                if (fVariant === 'earth' || fVariant === 'rock') {
                  const amp = (1 - hitP) * (fVariant === 'earth' ? 0.16 : 0.09);
                  quakeX = Math.sin(t * 55) * amp;
                  quakeY = Math.cos(t * 62) * amp * 0.8;
                }
              }
            }
            if (hitP !== null) {
              eLungeX = Math.sin(hitP * Math.PI * 3) * 0.2 * (1 - hitP);
              banner = superHit
                ? `${attackingNames.join(' & ')} land super-effective hits!`
                : `${attackingNames.join(', ')} strike Giant ${bossName}!`;
            } else {
              banner =
                attackingNames.length > 1
                  ? `${attackingNames.join(', ')} launch a coordinated Raid assault!`
                  : `${attackingNames[0]} attacks Giant ${bossName}!`;
            }
          } else {
            this.hideBattleVfxPool(1);
            this.hideBattleVfxPool(2);
            for (const pIdx of [1, 2]) {
              const r = this.battleVfxRigs && this.battleVfxRigs[pIdx];
              if (r && r.burst && r.burst.material) r.burst.material.opacity = 0;
            }
            const targetIdx = livingIndices[Math.floor(stepIdx / 2) % livingIndices.length];
            const targetSlot = slots[targetIdx] || slots[0];
            const targetFighter = fighters[targetIdx] || fighters[0];
            const targetName = targetFighter ? targetFighter.record.species.name : 'Teammate';
            const bossMove = b.enemyMove;
            const bossMoveName = (bossMove && bossMove.name) || 'Boss Attack';
            const rig0 = this.battleVfxRigs && this.battleVfxRigs[0];
            const bossVar = classifyBattleVfxVariantPure ? classifyBattleVfxVariantPure(bossMove) : ((bossMove && bossMove.vfx) || 'beam');
            const isDash =
              bossVar === 'aura_rush' ||
              bossVar === 'slash' ||
              bossVar === 'dragon_claw' ||
              bossVar === 'steel_meteor';
            const isSky = bossVar === 'wingattack' || bossVar === 'aeroblast' || bossVar === 'dragon_meteor';

            if (cycle < projEnd) {
              const orbP = cycle / projEnd;
              if (rig0 && rig0.group) {
                rig0.group.position.set(
                  0,
                  bossImpactY * (1 - orbP) + (targetSlot.y || 0) * orbP,
                  bossPos.z + (targetSlot.z - bossPos.z) * orbP
                );
              }
              this.renderSignatureMoveVfx(bossMove, bossPos.x, targetSlot.x, orbP, 0, false, t, vfxScale * 1.2, 0);
              if (rig0 && rig0.burst && rig0.burst.material) rig0.burst.material.opacity = 0;
              eLungeX = -(isDash ? Math.sin(orbP * Math.PI) * 1.25 : Math.sin(orbP * Math.PI) * 0.42);
              eLiftY = isSky ? Math.sin(orbP * Math.PI) * 0.48 : 0;
              banner = `Giant ${bossName} uses ${bossMoveName} on ${targetName}!`;
            } else {
              const hitP = (cycle - projEnd) / (cycleDur - projEnd);
              if (rig0 && rig0.group) {
                rig0.group.position.set(0, targetSlot.y || 0, targetSlot.z);
              }
              this.renderSignatureMoveVfx(bossMove, bossPos.x, targetSlot.x, null, hitP, false, t, vfxScale * 1.2, 0);
              if (rig0 && rig0.burst && rig0.burst.material) {
                rig0.burst.position.set(targetSlot.x, (targetSlot.y || 0) + 0.9, targetSlot.z);
                rig0.burst.material.color.set(getTypeColor(bossMove && bossMove.type));
                rig0.burst.material.opacity = Math.sin(hitP * Math.PI) * 0.6;
                rig0.burst.scale.setScalar((0.6 + hitP * 0.85) * Math.min(1.25, offsetX / 2.0));
              }
              lungeSigns[targetIdx] = -Math.sin(hitP * Math.PI * 3) * 0.2 * (1 - hitP);
              banner =
                bossMove && bossMove.effectiveness > 1
                  ? `${bossMoveName} — Super effective on ${targetName}!`
                  : `Giant ${bossName}'s ${bossMoveName} hits ${targetName}!`;
            }
          }

          if (this.battleCamera && this.battleCameraBasePos) {
            this.battleCamera.position.set(
              this.battleCameraBasePos.x + quakeX,
              this.battleCameraBasePos.y + quakeY,
              this.battleCameraBasePos.z
            );
          }

          fighters.forEach((f, idx) => {
            if (!f.holder) return;
            const s = slots[idx] || slots[0];
            const fBaseScale = f.baseScale || pBaseScale;
            if (liveStanding[idx]) {
              f.holder.position.set(
                s.x + (lungeSigns[idx] || 0),
                (s.y || 0) + Math.abs(Math.sin(t * 4.5 + idx * 0.9)) * 0.13 + (liftOffsets[idx] || 0),
                s.z
              );
              f.holder.scale.setScalar(fBaseScale);
              f.holder.rotation.z = 0;
            } else {
              const fFrac = typeof faintFractions[idx] === 'number' ? faintFractions[idx] : 0.85;
              const fallAnim = Math.min(1, Math.max(0, (p - fFrac) / 0.06));
              f.holder.position.set(s.x, (s.y || 0) * (1 - fallAnim * 0.45), s.z);
              f.holder.scale.setScalar(fBaseScale * Math.max(0.24, 1 - fallAnim * 0.72));
              f.holder.rotation.z = -fallAnim * 0.9;
            }
          });
          this.battleEnemyHolder.position.set(
            bossPos.x + eLungeX,
            Math.abs(Math.sin(t * 3.8 + 1.1)) * 0.16 + eLiftY,
            bossPos.z
          );
          this.battleEnemyHolder.scale.setScalar(eBaseScale);
          this.battleEnemyHolder.rotation.z = 0;
        } else {
          this.hideBattleVfxPool();
          if (this.battleVfxGroup) this.battleVfxGroup.position.set(0, 0, 0);
          if (this.battleCamera && this.battleCameraBasePos) {
            this.battleCamera.position.set(
              this.battleCameraBasePos.x,
              this.battleCameraBasePos.y,
              this.battleCameraBasePos.z
            );
          }
          const finDenom = Math.max(0.05, earlyFinishFrac - combatEndFrac);
          const finP = Math.min(1, Math.max(0, (p - combatEndFrac) / finDenom));

          fighters.forEach((f, idx) => {
            if (!f.holder) return;
            const s = slots[idx] || slots[0];
            const fBaseScale = f.baseScale || pBaseScale;
            const staysStanding = Boolean(standingFlags[idx]);
            if (staysStanding) {
              f.holder.position.set(
                s.x,
                (s.y || 0) + (b.outcome.playerWon ? Math.abs(Math.sin(t * 8 + idx)) * 0.28 : 0),
                s.z
              );
              f.holder.scale.setScalar(fBaseScale);
              f.holder.rotation.z = 0;
            } else {
              const fFrac = typeof faintFractions[idx] === 'number' ? faintFractions[idx] : combatEndFrac;
              const fallAnim = Math.min(1, Math.max(0, (p - fFrac) / 0.06));
              f.holder.position.set(s.x, (s.y || 0) * (1 - fallAnim * 0.45), s.z);
              f.holder.scale.setScalar(fBaseScale * Math.max(0.24, 1 - fallAnim * 0.72));
              f.holder.rotation.z = -fallAnim * 0.9;
            }
          });

          if (b.outcome.playerWon) {
            playerHp = Math.max(15, Math.round((standingFlags.filter(Boolean).length / 3) * 60));
            enemyHp = Math.max(0, Math.round(16 * (1 - finP)));
            this.battleEnemyHolder.position.set(bossPos.x, 0, bossPos.z);
            this.battleEnemyHolder.scale.setScalar(eBaseScale * Math.max(0.22, 1 - finP * 0.65));
            this.battleEnemyHolder.rotation.z = finP * 0.65;
            const survivors = fighters
              .filter((_, idx) => standingFlags[idx])
              .map((f) => f.record.species.name);
            banner = `Raid Victory! Still standing: ${survivors.join(', ')}!`;
          } else {
            playerHp = Math.max(0, Math.round(16 * (1 - finP)));
            enemyHp = 52;
            this.battleEnemyHolder.position.set(bossPos.x, Math.abs(Math.sin(t * 8)) * 0.3, bossPos.z);
            this.battleEnemyHolder.scale.setScalar(eBaseScale);
            this.battleEnemyHolder.rotation.z = 0;
            banner = `Giant ${bossName} knocked out all 3 Pokémon!`;
          }
        }

        this.callbacks.onBattleTick?.({
          remainingSec: Math.max(0, Math.ceil(b.duration - t)),
          playerHp,
          enemyHp,
          banner,
          standingFlags: liveStanding,
        });

        if (t >= b.duration || p >= earlyFinishFrac) {
          const won = b.outcome.playerWon;
          const cand = b.enemyCandidate;
          const playerTeam = b.playerTeam;
          const outcome = b.outcome;
          this.hideBattleVfxPool();
          if (this.battleVfxGroup) this.battleVfxGroup.position.set(0, 0, 0);
          this.battleCtrl = null;
          if (won) SFX.catchFanfare(4);
          else SFX.flee();
          if (typeof this.callbacks.onBattleComplete === 'function') {
            this.callbacks.onBattleComplete({
              won,
              mode: 'raid',
              enemyCandidate: cand,
              playerTeam,
              outcome,
            });
          } else {
            this.returnToOverworld();
          }
        }
        return;
      }

      if (
        window.PokemonModelLoader &&
        typeof window.PokemonModelLoader.animatePokemonGroup === 'function'
      ) {
        if (b.pModel) {
          window.PokemonModelLoader.animatePokemonGroup(b.pModel, t, dt, { phaseOffset: 0.1 });
        }
        if (b.eModel) {
          window.PokemonModelLoader.animatePokemonGroup(b.eModel, t, dt, { phaseOffset: 1.7 });
        }
      } else {
        if (b.pModel && b.pModel.userData && b.pModel.userData.glbMixer) {
          b.pModel.userData.glbMixer.update(dt);
        }
        if (b.eModel && b.eModel.userData && b.eModel.userData.glbMixer) {
          b.eModel.userData.glbMixer.update(dt);
        }
      }
      if (b.playerShinyUpdater) b.playerShinyUpdater.update(t);
      if (b.enemyShinyUpdater) b.enemyShinyUpdater.update(t);
      if (b.playerLightUpdater) b.playerLightUpdater.update(t);
      if (b.enemyLightUpdater) b.enemyLightUpdater.update(t);
      if (b.playerSupremeUpdater) b.playerSupremeUpdater.update(t);
      if (b.enemySupremeUpdater) b.enemySupremeUpdater.update(t);

      if (this.battleBgBalloon) {
        this.battleBgBalloon.position.y = 3.6 + Math.sin(t * 1.8) * 0.22;
        this.battleBgBalloon.rotation.y = Math.sin(t * 0.7) * 0.15;
      }

      const cycleDur = b.duration >= 6 ? 2.0 : 1.05;
      const stepIdx = Math.floor(t / cycleDur);
      if (stepIdx !== b.lastStepIdx) {
        b.lastStepIdx = stepIdx;
        if (stepIdx % 2 === 0) SFX.throwBall();
        else SFX.bounce();
      }

      const cycle = t % cycleDur;
      const isPlayerAttacking = stepIdx % 2 === 0;
      const playerName = b.playerRecord.species.name;
      const enemyName = `${b.enemyIsDark ? 'Dark ' : ''}${b.enemyCandidate.species.name}`;
      const activeMove = isPlayerAttacking ? b.playerMove : b.enemyMove;
      const moveName = (activeMove && activeMove.name) || 'Attack';
      const moveVfx = (activeMove && activeMove.vfx) || 'beam';
      const moveEff = (activeMove && activeMove.effectiveness) || 1;

      let playerHp = 100;
      let enemyHp = 100;
      let banner = `${playerName} vs ${enemyName}!`;

      const offsetX = this.battleFighterOffsetX || 2.05;
      const pBaseScale = this.battlePlayerBaseScale || 1;
      const eBaseScale = this.battleEnemyBaseScale || 1;
      const spanX = offsetX * 0.85;
      const vfxScale = Math.max(0.75, Math.min(1.45, offsetX / 1.9));

      const moveVariant = classifyBattleVfxVariantPure ? classifyBattleVfxVariantPure(activeMove) : moveVfx;

      if (p < 0.85) {
        const dmgProgress = p / 0.85;
        if (b.outcome.playerWon) {
          playerHp = Math.round(100 - dmgProgress * 55);
          enemyHp = Math.round(100 - dmgProgress * 82);
        } else {
          playerHp = Math.round(100 - dmgProgress * 82);
          enemyHp = Math.round(100 - dmgProgress * 55);
        }

        const projEnd = cycleDur * 0.56;
        const fromX = isPlayerAttacking ? -spanX : spanX;
        const toX = isPlayerAttacking ? offsetX * 0.92 : -offsetX * 0.92;
        let pLungeX = 0;
        let eLungeX = 0;
        let pLiftY = 0;
        let eLiftY = 0;
        let quakeX = 0;
        let quakeY = 0;

        const isDashMove =
          moveVariant === 'aura_rush' ||
          moveVariant === 'slash' ||
          moveVariant === 'dragon_claw' ||
          moveVariant === 'steel_meteor';
        const isSkyMove = moveVariant === 'wingattack' || moveVariant === 'aeroblast' || moveVariant === 'dragon_meteor';
        const isFloatMove = moveVariant === 'psychic' || moveVariant === 'shadow' || moveVariant === 'fairy';

        if (cycle < projEnd) {
          const orbP = cycle / projEnd;
          this.renderSignatureMoveVfx(activeMove || moveVfx, fromX, toX, orbP, 0, isPlayerAttacking, t, vfxScale);
          this.battleBurst.material.opacity = 0;
          const lungeDist = isDashMove ? Math.sin(orbP * Math.PI) * Math.min(1.35, offsetX * 0.72) : Math.sin(orbP * Math.PI) * 0.34;
          const hop = isSkyMove ? Math.sin(orbP * Math.PI) * 0.48 : isFloatMove ? Math.sin(orbP * Math.PI) * 0.25 : 0;
          if (isPlayerAttacking) {
            pLungeX = lungeDist;
            pLiftY = hop;
          } else {
            eLungeX = -lungeDist;
            eLiftY = hop;
          }
          if (moveVariant === 'earth') {
            quakeX = Math.sin(t * 48) * 0.08 * orbP;
            quakeY = Math.cos(t * 54) * 0.06 * orbP;
          }
          banner = `${isPlayerAttacking ? playerName : enemyName} uses ${moveName}!`;
        } else {
          const hitP = (cycle - projEnd) / (cycleDur - projEnd);
          this.renderSignatureMoveVfx(activeMove || moveVfx, fromX, toX, null, hitP, isPlayerAttacking, t, vfxScale);
          this.battleBurst.position.set(isPlayerAttacking ? offsetX : -offsetX, 1.0, 0);
          this.battleBurst.material.color.set(getTypeColor(activeMove && activeMove.type));
          this.battleBurst.material.opacity = Math.sin(hitP * Math.PI) * 0.55;
          this.battleBurst.scale.setScalar((0.55 + hitP * 0.75) * Math.min(1.15, offsetX / 1.8));
          const recoil = Math.sin(hitP * Math.PI * 3) * 0.16 * (1 - hitP);
          const defFloat = moveVariant === 'psychic' ? Math.sin(hitP * Math.PI) * 0.55 : 0;
          if (isPlayerAttacking) {
            eLungeX = recoil;
            eLiftY = defFloat;
          } else {
            pLungeX = -recoil;
            pLiftY = defFloat;
          }
          if (moveVariant === 'earth' || moveVariant === 'rock') {
            const amp = (1 - hitP) * (moveVariant === 'earth' ? 0.16 : 0.09);
            quakeX = Math.sin(t * 55) * amp;
            quakeY = Math.cos(t * 62) * amp * 0.8;
          }
          banner =
            moveEff > 1
              ? `${moveName} — It's super effective!`
              : isPlayerAttacking
                ? `${playerName}'s ${moveName} hits ${enemyName}!`
                : `${enemyName}'s ${moveName} hits ${playerName}!`;
        }

        if (this.battleCamera && this.battleCameraBasePos) {
          this.battleCamera.position.set(
            this.battleCameraBasePos.x + quakeX,
            this.battleCameraBasePos.y + quakeY,
            this.battleCameraBasePos.z
          );
        }
        if (this.battleArenaRing) {
          this.battleArenaRing.position.set(quakeX * 0.6, 0.02, quakeY * 0.4);
        }

        this.battlePlayerHolder.position.set(-offsetX + pLungeX, Math.abs(Math.sin(t * 4.5)) * 0.14 + pLiftY, 0.2);
        this.battleEnemyHolder.position.set(offsetX + eLungeX, Math.abs(Math.sin(t * 4.5 + 1.2)) * 0.14 + eLiftY, -0.2);
      } else {
        this.hideBattleVfxPool();
        this.battleBurst.material.opacity = 0;
        if (this.battleCamera && this.battleCameraBasePos) {
          this.battleCamera.position.set(
            this.battleCameraBasePos.x,
            this.battleCameraBasePos.y,
            this.battleCameraBasePos.z
          );
        }
        if (this.battleArenaRing) {
          this.battleArenaRing.position.set(0, 0.02, 0);
        }
        const finP = (p - 0.85) / 0.15;
        if (b.outcome.playerWon) {
          playerHp = 45;
          enemyHp = Math.max(0, Math.round(18 * (1 - finP)));
          this.battlePlayerHolder.position.set(-offsetX, Math.abs(Math.sin(t * 9)) * 0.3, 0.2);
          this.battleEnemyHolder.position.set(offsetX, 0, -0.2);
          this.battleEnemyHolder.scale.setScalar(eBaseScale * Math.max(0.2, 1 - finP * 0.65));
          this.battleEnemyHolder.rotation.z = finP * 0.6;
          banner = `${playerName} defeated ${enemyName}!`;
        } else {
          playerHp = Math.max(0, Math.round(18 * (1 - finP)));
          enemyHp = 45;
          this.battleEnemyHolder.position.set(offsetX, Math.abs(Math.sin(t * 9)) * 0.3, -0.2);
          this.battlePlayerHolder.position.set(-offsetX, 0, 0.2);
          this.battlePlayerHolder.scale.setScalar(pBaseScale * Math.max(0.2, 1 - finP * 0.65));
          this.battlePlayerHolder.rotation.z = -finP * 0.6;
          banner = `${enemyName} overwhelmed ${playerName}!`;
        }
      }

      this.callbacks.onBattleTick?.({
        remainingSec: Math.max(0, Math.ceil(b.duration - t)),
        playerHp,
        enemyHp,
        banner,
      });

      if (t >= b.duration) {
        const won = b.outcome.playerWon;
        const cand = b.enemyCandidate;
        const playerRec = b.playerRecord;
        const mode = b.mode || 'rocket';
        const roundIndex = b.roundIndex || 0;
        const totalRounds = b.totalRounds || 1;
        this.hideBattleVfxPool();
        this.battleCtrl = null;

        if (mode === 'elite4') {
          if (won) SFX.buddyCheer();
          else SFX.flee();
          if (typeof this.callbacks.onBattleComplete === 'function') {
            this.callbacks.onBattleComplete({
              won,
              playerRecord: playerRec,
              enemyCandidate: cand,
              mode,
              roundIndex,
              totalRounds,
            });
          } else {
            this.returnToOverworld();
          }
          return;
        }

        if (won) {
          SFX.catchFanfare(cand.stars);
          this.callbacks.onBattleWin?.(playerRec);
          this.enterCatchMiniGame({
            id: `dark_${cand.species.id}_${Date.now()}`,
            species: cand.species,
            isShiny: cand.isShiny,
            isDark: true,
            isBalloonReward: true,
            nature: cand.nature,
            stars: cand.stars,
            attemptsUsed: 0,
            maxAttempts: 5,
          });
        } else {
          SFX.flee();
          this.callbacks.onToast(`Team Rocket won and escaped with Dark ${cand.species.name}!`, 2600);
          this.returnToOverworld();
        }
      }
    }

    updateCatchMiniGame(dt) {
      if (this.gameMode !== 'catch' || !this.activeEncounter) return;

      const catchNowSec = performance.now() * 0.001;
      if (
        this.catchActiveModel &&
        window.PokemonModelLoader &&
        typeof window.PokemonModelLoader.animatePokemonGroup === 'function'
      ) {
        window.PokemonModelLoader.animatePokemonGroup(this.catchActiveModel, catchNowSec, dt, {
          phaseOffset: 0.3,
        });
      } else if (
        this.catchActiveModel &&
        this.catchActiveModel.userData &&
        this.catchActiveModel.userData.glbMixer
      ) {
        this.catchActiveModel.userData.glbMixer.update(dt);
      }
      if (this.catchShinyUpdater) {
        this.catchShinyUpdater.update(catchNowSec);
      }
      if (this.catchLightUpdater) {
        this.catchLightUpdater.update(catchNowSec);
      }
      if (this.catchSupremeUpdater) {
        this.catchSupremeUpdater.update(catchNowSec);
      }

      for (let i = this.berryPopParticles.length - 1; i >= 0; i--) {
        const bp = this.berryPopParticles[i];
        bp.age += dt;
        const life = bp.age / 0.55;
        if (life >= 1) {
          this.catchScene.remove(bp.mesh);
          this.berryPopParticles.splice(i, 1);
        } else {
          bp.vy -= 5.2 * dt;
          bp.mesh.position.x += bp.vx * dt;
          bp.mesh.position.y += bp.vy * dt;
          bp.mesh.position.z += bp.vz * dt;
          bp.mesh.scale.setScalar(0.085 * (1 - life));
        }
      }

      if (this.catchTargetHolder.visible && this.throwCtrl.phase === 'idle') {
        const t = performance.now() * 0.0042;
        this.catchTargetHolder.position.y =
          (this.catchStageVec ? this.catchStageVec.y : POKEMON_STAGE_VEC.y) +
          Math.abs(Math.sin(t)) * 0.14;
      }

      if (this.throwCtrl.phase === 'flying') {
        this.throwCtrl.phaseTime += dt;
        const p = Math.min(1, this.throwCtrl.phaseTime / this.throwCtrl.flightDuration);

        this.catchBallGroup.position.lerpVectors(this.throwCtrl.startPos, this.throwCtrl.endPos, p);
        this.catchBallGroup.position.x += Math.sin(p * Math.PI) * this.throwCtrl.bendCurveX;
        this.catchBallGroup.position.y += Math.sin(p * Math.PI) * this.throwCtrl.arcPeak;
        this.catchBallGroup.rotation.x -= 12 * dt;
        this.catchBallGroup.rotation.z -= this.throwCtrl.bendCurveX * 4.5 * dt;

        if (p >= 1) {
          if (this.throwCtrl.throwKind === 'berry') {
            const berryKey = this.throwCtrl.throwKey;
            const bCfg = BERRY_CONFIG[berryKey];
            if (this.berryState.counts[berryKey] > 0) {
              this.berryState.counts[berryKey] -= 1;
            }
            if (this.throwCtrl.willHit && bCfg) {
              this.activeEncounter.activeBerryKey = berryKey;
              this.activeEncounter.activeBerryBonus = bCfg.bonus;
              this.throwItem = {
                kind: 'ball',
                key: resolveActiveBallSelection(this.ballState) || 'poke',
              };
              this.spawnBerryHitSplash(bCfg.color);
              SFX.buddyCheer();
              this.callbacks.onToast(
                `${bCfg.label} Berry hit! Catch rate +${Math.round(bCfg.bonus * 100)}%`,
                1600
              );
              this.callbacks.onEncounterUpdate?.({
                activeBerryKey: this.activeEncounter.activeBerryKey,
                activeBerryBonus: this.activeEncounter.activeBerryBonus,
                selectedBerryKey: null,
              });
              this.emitHudTick();
              this.resetBallToRest();
            } else {
              if ((this.berryState.counts[berryKey] || 0) <= 0) {
                this.throwItem = {
                  kind: 'ball',
                  key: resolveActiveBallSelection(this.ballState) || 'poke',
                };
                this.callbacks.onEncounterUpdate?.({ selectedBerryKey: null });
              }
              this.emitHudTick();
              this.throwCtrl.phase = 'bounceMiss';
              this.throwCtrl.phaseTime = 0;
              SFX.bounce();
              this.callbacks.onToast('Berry missed! Swipe toward the Pokémon.', 1400);
            }
          } else {
            const bKey = this.ballState.selected;
            const cfg = BALL_CONFIG[bKey];
            if (this.ballState.counts[bKey] > 0) {
              this.ballState.counts[bKey] -= 1;
            }
            this.activeEncounter.attemptsUsed += 1;
            this.emitHudTick();

            if (this.throwCtrl.willHit) {
              this.throwCtrl.phase = 'absorb';
              this.throwCtrl.phaseTime = 0;
              const effectiveRate = computeEffectiveCatchRate(
                cfg.catchRate,
                this.activeEncounter.activeBerryBonus || 0
              );
              this.throwCtrl.willCatch = Math.random() < effectiveRate;
              this.catchBallGroup.position.copy(this.catchHitVec || POKEMON_HIT_VEC);
              this.catchBallGroup.rotation.set(0, 0, 0);
              SFX.absorb();
            } else {
              this.throwCtrl.phase = 'bounceMiss';
              this.throwCtrl.phaseTime = 0;
              SFX.bounce();
              this.callbacks.onToast('Missed! Swipe toward the Pokémon.', 1400);
            }
          }
        }
      } else if (this.throwCtrl.phase === 'bounceMiss') {
        this.throwCtrl.phaseTime += dt;
        const p = Math.min(1, this.throwCtrl.phaseTime / 0.45);
        this.catchBallGroup.position.y = Math.max(
          1.48,
          this.throwCtrl.endPos.y + Math.sin(p * Math.PI) * 0.55 - p * 0.5
        );
        this.catchBallGroup.position.x += this.throwCtrl.bendCurveX * 0.45 * dt;
        if (p >= 1) {
          if (
            this.throwCtrl.throwKind === 'ball' &&
            this.activeEncounter.attemptsUsed >= this.activeEncounter.maxAttempts
          ) {
            this.triggerPokemonFlee();
          } else {
            this.resetBallToRest();
          }
        }
      } else if (this.throwCtrl.phase === 'absorb') {
        this.throwCtrl.phaseTime += dt;
        const p = Math.min(1, this.throwCtrl.phaseTime / 0.36);
        this.catchFlashSphere.material.opacity = Math.sin(p * Math.PI) * 0.85;
        this.catchFlashSphere.scale.setScalar(0.7 + p * 0.8);
        this.catchTargetHolder.scale.setScalar(Math.max(0.01, 1 - p));
        const baseY = this.catchStageVec ? this.catchStageVec.y : POKEMON_STAGE_VEC.y;
        this.catchTargetHolder.position.y = baseY + p * 0.65;

        if (p >= 1) {
          this.catchTargetHolder.visible = false;
          this.catchFlashSphere.material.opacity = 0;
          this.throwCtrl.phase = 'wobble';
          this.throwCtrl.phaseTime = 0;
          this.throwCtrl.lastShakeSoundIndex = -1;
          this.catchBallGroup.position.set(0, 1.62, -1.65);
        }
      } else if (this.throwCtrl.phase === 'wobble') {
        this.throwCtrl.phaseTime += dt;
        const totalWobbleSec = 1.65;
        const shakeIdx = Math.floor(this.throwCtrl.phaseTime / 0.55);
        if (shakeIdx < 3 && shakeIdx !== this.throwCtrl.lastShakeSoundIndex) {
          this.throwCtrl.lastShakeSoundIndex = shakeIdx;
          SFX.shake();
        }
        const localCycle = (this.throwCtrl.phaseTime % 0.55) / 0.55;
        const wobbleAngle = localCycle < 0.65 ? Math.sin(localCycle * Math.PI * 3.07) * 0.36 : 0;
        this.catchBallGroup.rotation.z = wobbleAngle;

        if (this.throwCtrl.phaseTime >= totalWobbleSec) {
          this.catchBallGroup.rotation.z = 0;
          if (this.throwCtrl.willCatch) {
            const caught = this.activeEncounter;
            if (!caught.isBalloonReward && !caught.isEliteFourReward && !caught.isRaidReward) {
              this.removeWildPokemonById(caught.id);
            }
            const record = {
              uid: `caught_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              species: caught.species,
              isShiny: caught.isShiny,
              isDark: Boolean(caught.isDark),
              isLarge: Boolean(caught.isLarge),
              isLight: Boolean(caught.isLight),
              isChampion: false,
              isFavorite: false,
              nature: caught.nature,
              stars: caught.stars,
              level: 1,
              caughtTs: Date.now(),
              caughtAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            SFX.catchFanfare(record.stars);
            this.returnToOverworld();
            this.callbacks.onCatchSuccess(record);
          } else {
            SFX.breakFree();
            this.activeEncounter.activeBerryKey = null;
            this.activeEncounter.activeBerryBonus = 0;
            this.callbacks.onEncounterUpdate?.({
              activeBerryKey: null,
              activeBerryBonus: 0,
            });
            this.catchTargetHolder.visible = true;
            this.catchTargetHolder.scale.setScalar(1);
            this.catchTargetHolder.position.copy(this.catchStageVec || POKEMON_STAGE_VEC);
            if (this.activeEncounter.attemptsUsed >= this.activeEncounter.maxAttempts) {
              this.triggerPokemonFlee();
            } else {
              this.callbacks.onToast(`${this.activeEncounter.species.name} popped out! Try again!`, 1400);
              this.resetBallToRest();
            }
          }
        }
      }
    }

    afterDraw(cb) {
      const gl = this.renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    }

    scheduleNextFrame() {
      if (this.destroyed) return;
      if (isSoftwareWebGL) {
        this.afterDraw(this.tick);
      } else {
        this.frameId = requestAnimationFrame(this.tick);
      }
    }

    tick() {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
      const dt = Math.min(isSoftwareWebGL ? 0.085 : 0.05, rawDt);
      const catchDt = Math.min(isSoftwareWebGL ? 0.22 : 0.05, rawDt);
      this.lastFrameMs = now;
      const nowSec = now * 0.001;

      const nowClock = Date.now();
      const realElapsedSec = Math.max(0.001, (nowClock - this.lastClockMs) / 1000);
      this.lastClockMs = nowClock;
      const ballRespawned = this.advanceWorldTimers(realElapsedSec);

      if (this.gameMode === 'overworld') {
        this.updateOverworld(dt, nowSec, realElapsedSec);
      } else if (this.gameMode === 'battle') {
        this.updateBattleScene(catchDt);
      } else {
        this.updateCatchMiniGame(catchDt);
      }

      if (this.gameMode === 'overworld') {
        this.renderer.render(this.scene, this.camera);
      } else if (this.gameMode === 'battle') {
        this.renderer.render(this.battleScene, this.battleCamera);
      } else {
        this.renderer.render(this.catchScene, this.catchCamera);
      }

      this.hudSyncTimer += realElapsedSec;
      if (ballRespawned || this.hudSyncTimer >= 0.45) {
        this.hudSyncTimer = 0;
        this.emitHudTick();
      }

      this.worldSaveTimer += realElapsedSec;
      if (this.worldSaveTimer >= 2.0) {
        this.worldSaveTimer = 0;
        this.callbacks.onWorldDirty?.(this.getWorldSnapshot());
      }

      this.scheduleNextFrame();
    }

    destroy() {
      this.destroyed = true;
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);

      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.onContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerUp);

      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.clearInputs);
      document.removeEventListener('visibilitychange', this.onVisibilityResume);
      window.removeEventListener('resize', this.onResize);

      if (this.studioEnvTexture) {
        this.studioEnvTexture.dispose();
        this.studioEnvTexture = null;
      }
      this.renderer.dispose();
      if (canvas.parentElement === this.container) {
        this.container.removeChild(canvas);
      }
    }
  }

  root.isSoftwareWebGL = isSoftwareWebGL;
  root.ParkEngine = ParkEngine;
})(window);

// Reusable Interactive 3D Stage Turntable for Reveal, Mega & Poké Box modals (pure vanilla JS)
(function (root) {
  const THREE = root.THREE;
  if (!THREE || !root.PokemonBuilder || !root.ParkRules) return;

  const {
    attachEdgeOnlyFourStarAura,
    attachLightHaloAura,
    attachShinySparkleAura,
    attachSupremeLightningAura,
    buildPokemon3D,
    getSharedGeo,
    getStdMat,
  } = root.PokemonBuilder;
  const {
    shouldShowFourStarAura,
    getSpeciesShowcaseScale,
    isSupremePokemon,
  } = root.ParkRules;

  class Stage3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.isSoftware = Boolean(root.isSoftwareWebGL);
      this.destroyed = false;
      this.dragging = false;
      this.lastX = 0;
      this.userYaw = 0.22;
      this.auraUpdater = null;
      this.shinyUpdater = null;
      this.supremeUpdater = null;
      this.lightUpdater = null;
      this.evolutionSpin = false;
      this.activeModel = null;
      this.activeSpecies = null;
      this.lastTickMs = performance.now();
      this.frameId = 0;
      this.renderer = null;
      this.envTexture = null;

      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: !this.isSoftware,
          powerPreference: 'default',
        });
      } catch {
        try {
          this.renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: false,
            failIfMajorPerformanceCaveat: false,
            powerPreference: 'default',
          });
        } catch {
          this.renderer = null;
        }
      }

      if (!this.renderer) {
        return;
      }

      const geo = getSharedGeo();
      this.scene = new THREE.Scene();
      if (root.RoomEnvironment) {
        try {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          const roomEnv = new root.RoomEnvironment();
          this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
          this.scene.environment = this.envTexture;
          roomEnv.dispose();
          pmrem.dispose();
        } catch {
          // Optional studio reflections
        }
      }
      this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
      this.camera.position.set(0, 1.38, 3.85);
      this.camera.lookAt(0, 1.0, 0);

      this.scene.add(new THREE.HemisphereLight('#ffffff', '#34a853', 0.92));
      const dLight = new THREE.DirectionalLight('#fffbeb', 1.02);
      dLight.position.set(3, 6, 5);
      this.scene.add(dLight);
      const rim = new THREE.DirectionalLight('#e0f2fe', 0.36);
      rim.position.set(-4, 4, -5);
      this.scene.add(rim);

      const pedestal = new THREE.Mesh(geo.cyl, getStdMat('#86efac', 0.78, 0, 0, 0, 0.2));
      pedestal.position.y = -0.06;
      pedestal.scale.set(1.22, 0.12, 1.22);
      this.scene.add(pedestal);

      this.holder = new THREE.Group();
      this.scene.add(this.holder);

      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.98;
      this.renderer.setPixelRatio(this.isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2));

      this.onContextLost = (e) => {
        e.preventDefault();
      };
      this.onPointerDown = (e) => {
        this.dragging = true;
        this.lastX = e.clientX;
      };
      this.onPointerMove = (e) => {
        if (!this.dragging) return;
        this.userYaw += (e.clientX - this.lastX) * 0.015;
        this.lastX = e.clientX;
      };
      this.onPointerUp = () => {
        this.dragging = false;
      };

      canvas.addEventListener('webglcontextlost', this.onContextLost, false);
      canvas.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);

      this.renderTick = this.renderTick.bind(this);
      this.renderTick();
    }

    updateShowcaseFraming(species) {
      if (!this.camera) return;
      const sScale = getSpeciesShowcaseScale(species);
      let fitExtent = Math.max(2.6, sScale * 1.75);
      let centerY = Math.max(0.72, sScale * 0.72);

      if (this.activeModel) {
        this.activeModel.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(this.activeModel);
        if (!box.isEmpty() && Number.isFinite(box.min.y) && Number.isFinite(box.max.y)) {
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const horiz = Math.max(size.x, size.z);
          fitExtent = Math.max(2.6, size.y * 1.25, horiz * 1.26);
          centerY = Math.max(0.55, center.y);
        }
      }

      const camZ = Math.max(3.85, fitExtent * 1.5);
      const camY = centerY + Math.max(0.45, camZ * 0.16);
      this.camera.position.set(0, camY, camZ);
      this.camera.lookAt(0, centerY * 0.92, 0);
      this.camera.updateProjectionMatrix();
    }

    setEvolutionSpin(active) {
      this.evolutionSpin = Boolean(active);
    }

    setRecord(record) {
      if (!this.holder) return;
      if (this.activeModel) {
        this.activeModel.userData.disposed = true;
        this.activeModel = null;
      }
      while (this.holder.children.length > 0) {
        this.holder.remove(this.holder.children[0]);
      }
      this.auraUpdater = null;
      this.shinyUpdater = null;
      this.supremeUpdater = null;
      this.lightUpdater = null;
      this.activeSpecies = record ? record.species : null;
      this.userYaw = 0.22;

      if (!record) return;
      const showcaseScale = getSpeciesShowcaseScale(record.species);
      const model = buildPokemon3D(record.species, record.isShiny, record.nature, record.isDark, {
        scaleContext: 'showcase',
        isLight: Boolean(record.isLight),
        onGlbReady: () => {
          this.updateShowcaseFraming(record.species);
          this.renderOnce();
        },
      });
      this.activeModel = model;
      this.holder.add(model);

      if (record.isShiny) {
        this.shinyUpdater = attachShinySparkleAura(model, {
          radiusScale: 0.96 * Math.pow(showcaseScale, 0.58),
        });
      }
      if (record.isLight && typeof attachLightHaloAura === 'function') {
        this.lightUpdater = attachLightHaloAura(model, { scale: showcaseScale });
      }
      if (shouldShowFourStarAura(record.stars, 'box')) {
        this.auraUpdater = attachEdgeOnlyFourStarAura(
          this.holder,
          record.species,
          record.isShiny,
          record.nature
        );
      }
      if (isSupremePokemon(record) && typeof attachSupremeLightningAura === 'function') {
        this.supremeUpdater = attachSupremeLightningAura(model, { scale: showcaseScale });
      }
      this.updateShowcaseFraming(record.species);
      this.renderOnce();
    }

    renderOnce() {
      if (this.destroyed || !this.renderer) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width >= 10 && rect.height >= 10) {
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        if (this.canvas.width !== w || this.canvas.height !== h) {
          this.renderer.setSize(w, h, false);
          this.camera.aspect = w / h;
          this.camera.updateProjectionMatrix();
        }
        this.holder.rotation.y = this.userYaw;
        this.renderer.render(this.scene, this.camera);
      }
    }

    renderTick() {
      if (this.destroyed || !this.renderer) return;
      const nowMs = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastTickMs) * 0.001));
      this.lastTickMs = nowMs;

      const rect = this.canvas.getBoundingClientRect();
      if (rect.width >= 10 && rect.height >= 10) {
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        if (this.canvas.width !== w || this.canvas.height !== h) {
          this.renderer.setSize(w, h, false);
          this.camera.aspect = w / h;
          this.camera.updateProjectionMatrix();
        }
        if (!this.dragging) {
          const spinStep = this.evolutionSpin
            ? (this.isSoftware ? 0.34 : 0.14)
            : (this.isSoftware ? 0.03 : 0.012);
          this.userYaw += spinStep;
        }
        this.holder.rotation.y = this.userYaw;
        const nowSec = nowMs * 0.001;
        if (this.activeModel) {
          if (
            root.PokemonModelLoader &&
            typeof root.PokemonModelLoader.animatePokemonGroup === 'function'
          ) {
            root.PokemonModelLoader.animatePokemonGroup(this.activeModel, nowSec, dt, {
              phaseOffset: 0.25,
            });
          } else if (this.activeModel.userData && this.activeModel.userData.glbMixer) {
            this.activeModel.userData.glbMixer.update(dt);
          }
        }
        if (this.auraUpdater) {
          this.auraUpdater.update(nowSec);
        }
        if (this.shinyUpdater) {
          this.shinyUpdater.update(nowSec);
        }
        if (this.lightUpdater) {
          this.lightUpdater.update(nowSec);
        }
        if (this.supremeUpdater) {
          this.supremeUpdater.update(nowSec);
        }
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftware) {
        this.frameId = window.setTimeout(this.renderTick, 120);
      } else {
        this.frameId = requestAnimationFrame(this.renderTick);
      }
    }

    destroy() {
      this.destroyed = true;
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      if (this.activeModel) {
        this.activeModel.userData.disposed = true;
        this.activeModel = null;
      }
      if (this.envTexture) {
        this.envTexture.dispose();
        this.envTexture = null;
      }
      if (this.onContextLost) {
        this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
      }
      if (this.onPointerDown) {
        this.canvas.removeEventListener('pointerdown', this.onPointerDown);
      }
      if (this.onPointerMove) {
        window.removeEventListener('pointermove', this.onPointerMove);
      }
      if (this.onPointerUp) {
        window.removeEventListener('pointerup', this.onPointerUp);
      }
      if (this.renderer) {
        this.renderer.dispose();
        this.renderer = null;
      }
    }
  }

  root.Stage3D = Stage3D;
})(window);

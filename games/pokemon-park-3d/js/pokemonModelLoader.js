// Asynchronous Draco-GLB Model Loader & Normalizer for Pokémon Park 3D
// Streams official 3D .glb assets from Pokemon-3D-api/assets with instant procedural placeholders.
(function (root) {
  const THREE = root.THREE;
  const GLTFLoader = root.GLTFLoader;
  const DRACOLoader = root.DRACOLoader;
  const SkeletonUtils = root.SkeletonUtils;
  const Rules = root.ParkRules;

  if (!THREE || !GLTFLoader || !DRACOLoader || !SkeletonUtils || !Rules) {
    return;
  }

  const { getPokemonGlbSpec, computeGlbFitTransformPure, pickBestGlbAnimationClipName } = Rules;

  const dracoLoader = new DRACOLoader();
  const dracoBaseUrl = new URL('./vendor/draco/', root.location.href).href;
  dracoLoader.setDecoderPath(dracoBaseUrl);
  dracoLoader.preload();

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setCrossOrigin('anonymous');

  const pendingCache = new Map();
  const resolvedCache = new Map();
  const _tmpRgb = { r: 0, g: 0, b: 0 };
  const _tmpColor = new THREE.Color();

  function loadGlbTemplate(url) {
    if (resolvedCache.has(url)) {
      return Promise.resolve(resolvedCache.get(url));
    }
    if (pendingCache.has(url)) {
      return pendingCache.get(url);
    }
    const promise = new Promise((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          resolvedCache.set(url, gltf);
          pendingCache.delete(url);
          resolve(gltf);
        },
        undefined,
        (err) => {
          pendingCache.delete(url);
          reject(err);
        }
      );
    });
    pendingCache.set(url, promise);
    return promise;
  }

  function cloneAndStyleMaterial(mat, species, isDark, needsShinyTint) {
    if (!mat || typeof mat.clone !== 'function') return mat;
    const cloned = mat.clone();

    if (needsShinyTint && cloned.color) {
      cloned.color.offsetHSL(0.18, 0.1, 0.04);
      if (species && species.shinyBody) {
        _tmpColor.set(species.shinyBody);
        cloned.color.lerp(_tmpColor, 0.25);
      }
    }

    if (isDark && cloned.color) {
      cloned.color.getRGB(_tmpRgb, THREE.SRGBColorSpace);
      cloned.color.setRGB(_tmpRgb.r * 0.7, _tmpRgb.g * 0.7, _tmpRgb.b * 0.7, THREE.SRGBColorSpace);
      if (cloned.emissive) {
        cloned.emissive.set('#3b0764');
        cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity || 0, 0.22);
      }
    }

    if (typeof cloned.envMapIntensity === 'number') {
      cloned.envMapIntensity = Math.max(cloned.envMapIntensity, 0.65);
    }
    cloned.needsUpdate = true;
    return cloned;
  }

  function updateSkinnedBounds(obj) {
    obj.updateMatrixWorld(true);
    obj.traverse((child) => {
      if (child.isSkinnedMesh && child.skeleton) {
        for (const bone of child.skeleton.bones) {
          bone.updateMatrixWorld(true);
        }
        child.skeleton.update();
        if (typeof child.computeBoundingBox === 'function') {
          child.computeBoundingBox();
        }
      }
    });
    obj.updateMatrixWorld(true);
  }

  function instantiateNormalizedGlb(gltf, species, spec, isDark) {
    const clonedScene = SkeletonUtils.clone(gltf.scene);
    const glbMaterials = [];

    clonedScene.traverse((child) => {
      if (child.isMesh) {
        child.frustumCulled = false;
        child.castShadow = true;
        child.receiveShadow = true;

        if (Array.isArray(child.material)) {
          child.material = child.material.map((m) => {
            const styled = cloneAndStyleMaterial(m, species, isDark, spec.needsShinyTint);
            if (styled && !glbMaterials.includes(styled)) glbMaterials.push(styled);
            return styled;
          });
        } else if (child.material) {
          const styled = cloneAndStyleMaterial(child.material, species, isDark, spec.needsShinyTint);
          child.material = styled;
          if (styled) glbMaterials.push(styled);
        }
      }
    });

    let mixer = null;
    const animations = gltf.animations || [];
    if (animations.length > 0) {
      const clipName = pickBestGlbAnimationClipName(animations.map((c) => c.name));
      if (clipName) {
        const clip = THREE.AnimationClip.findByName(animations, clipName);
        if (clip) {
          mixer = new THREE.AnimationMixer(clonedScene);
          const action = mixer.clipAction(clip);
          action.play();
          mixer.update(0.016);
        }
      }
    }

    const normRoot = new THREE.Group();
    normRoot.name = 'glbBody';
    normRoot.add(clonedScene);

    updateSkinnedBounds(normRoot);
    const box = new THREE.Box3().setFromObject(normRoot);
    if (!box.isEmpty() && Number.isFinite(box.min.y) && Number.isFinite(box.max.y)) {
      const speciesScale = (species && species.scale) || 1.0;
      const targetHeight = 1.48 * speciesScale;
      const maxHorizSpan = 1.88 * speciesScale;
      const fit = computeGlbFitTransformPure(box.min, box.max, targetHeight, maxHorizSpan);
      normRoot.scale.setScalar(fit.scale);
      normRoot.position.set(fit.offsetX, fit.offsetY, fit.offsetZ);
    }

    normRoot.userData.glbMaterials = glbMaterials;
    return { normRoot, mixer };
  }

  function applyGlbToOuterGroup(outerGroup, gltf, species, spec, isDark, options) {
    if (!outerGroup || outerGroup.userData.disposed) return;
    const { normRoot, mixer } = instantiateNormalizedGlb(gltf, species, spec, isDark);

    const existingProc = outerGroup.getObjectByName('proceduralBody');
    if (existingProc) {
      outerGroup.remove(existingProc);
    }
    const existingGlb = outerGroup.getObjectByName('glbBody');
    if (existingGlb) {
      outerGroup.remove(existingGlb);
    }

    outerGroup.add(normRoot);
    outerGroup.userData.isGlb = true;
    outerGroup.userData.glbMixer = mixer;
    outerGroup.userData.glbMaterials = normRoot.userData.glbMaterials;
    outerGroup.userData.glbFacingCheck = true;

    if (options && typeof options.onGlbReady === 'function') {
      options.onGlbReady(outerGroup);
    }
  }

  function upgradePokemonGroup(outerGroup, species, isShiny, isDark, options) {
    if (!outerGroup || !species) return;
    const spec = getPokemonGlbSpec(species.id, Boolean(isShiny));
    if (!spec) return;

    if (resolvedCache.has(spec.url)) {
      applyGlbToOuterGroup(
        outerGroup,
        resolvedCache.get(spec.url),
        species,
        spec,
        Boolean(isDark),
        options
      );
      return;
    }

    loadGlbTemplate(spec.url)
      .then((gltf) => {
        applyGlbToOuterGroup(outerGroup, gltf, species, spec, Boolean(isDark), options);
      })
      .catch(() => {
        // Keep seamless procedural placeholder if offline or request fails
      });
  }

  root.PokemonModelLoader = {
    upgradePokemonGroup,
    preloadSpecies: (speciesId, isShiny) => {
      const spec = getPokemonGlbSpec(speciesId, Boolean(isShiny));
      if (!spec) return Promise.resolve(null);
      return loadGlbTemplate(spec.url).catch(() => null);
    },
  };
})(window);

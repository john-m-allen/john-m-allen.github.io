/* 3-point pastel daylight lighting rig, gradient sky dome, fog, and software-WebGL detection. */

export function detectSoftwareWebGL(renderer) {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const info = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|angle.*swiftshader/i.test(info);
  } catch (_err) {
    return false;
  }
}

export function detectLowEndMobile(renderer) {
  try {
    const devMem = Number(navigator?.deviceMemory || 0);
    if (devMem > 0 && devMem <= 4) return true;
    const gl = renderer?.getContext?.();
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const info = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/mali-g52|mali-g31|mali-g51|mali-t|powervr|adreno\s*[345]/i.test(info)) return true;
    }
  } catch (_err) {
    // ignore
  }
  return false;
}

export function createSkyDome(THREE) {
  const geo = new THREE.SphereGeometry(180, 24, 16);
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#b7defd');   // Soft pastel morning sky
  grad.addColorStop(0.42, '#ffe6f2');  // Blush cloud band
  grad.addColorStop(0.58, '#fff5e9');  // Warm cream horizon
  grad.addColorStop(1.0, '#d8f0cf');   // Soft meadow bounce below
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.name = 'sky_dome';
  return { dome, tex, geo, mat };
}

export function setupLighting(scene, renderer, THREE, { isSoftwareGl = false, isLowEndMobile = false } = {}) {
  // Tone mapping & warm cozy fog
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (!isSoftwareGl) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  } else {
    renderer.shadowMap.enabled = false;
  }

  scene.background = new THREE.Color('#ffeef6');
  scene.fog = null;

  // 1. Hemisphere bounce (sky blush-blue / warm meadow cream)
  const hemi = new THREE.HemisphereLight('#fff5fa', '#e5d4c8', 1.15);
  hemi.position.set(0, 14, 0);
  scene.add(hemi);

  // 2. Warm shadow-casting key DirectionalLight
  const key = new THREE.DirectionalLight('#fff2e0', 1.35);
  key.position.set(7.5, 11.5, 9.5);
  if (!isSoftwareGl) {
    const mapRes = isLowEndMobile ? 512 : 1024;
    key.castShadow = true;
    key.shadow.mapSize.set(mapRes, mapRes);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 32;
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.03;
  }
  scene.add(key);

  // 3. Cool low-intensity fill light (opposite side)
  const fill = new THREE.DirectionalLight('#cde6ff', 0.55);
  fill.position.set(-8, 5.5, 5.5);
  scene.add(fill);

  // 4. Soft rim/back light for crisp silhouette separation
  const rim = new THREE.DirectionalLight('#ffd6ef', 0.52);
  rim.position.set(0, 7.5, -8.5);
  scene.add(rim);

  const sky = createSkyDome(THREE);
  scene.add(sky.dome);

  return {
    hemi,
    key,
    fill,
    rim,
    sky,
    dispose() {
      sky.geo.dispose();
      sky.mat.dispose();
      sky.tex.dispose();
    },
  };
}

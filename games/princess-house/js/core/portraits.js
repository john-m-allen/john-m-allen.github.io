/* Real GLB face-portrait capture & quota-safe cache reusing the shared WebGLRenderer (zero extra WebGL contexts). */
import { ANIMALS, getCharacterByRef, getCharacterKey } from './assetManifest.js';

export const PORTRAIT_CACHE_PREFIX = 'ph_portrait_v1:';
export const PORTRAIT_SIZE = 128;
const MAX_LOCALSTORAGE_ENTRIES = 96;
const MAX_PORTRAIT_DATA_URL_LEN = 36000;

export function getPortraitCacheKey(ref) {
  if (!ref || typeof ref !== 'object') return 'princess:cinderella:v1';
  const kind = String(ref.kind || 'princess');
  const id = String(ref.kind === 'pokemon' ? Number(ref.id) : ref.id || 'cinderella');
  const charData = getCharacterByRef({ kind, id });
  const ver = Number(charData?.portraitVersion) || 1;
  return `${kind}:${id}:v${ver}`;
}

export function isStrictLazyAnimal(ref) {
  if (!ref || ref.kind !== 'animal') return false;
  const meta = ANIMALS.find((a) => a.id === ref.id);
  return Boolean(meta && meta.loadPolicy === 'strict_lazy');
}

function getBgHexForChar(charData) {
  const c = charData?.dressColor || charData?.color || '#ffd6e7';
  return c;
}

export class PortraitService {
  constructor({ renderer, loader, THREE, storage = typeof localStorage !== 'undefined' ? localStorage : null }) {
    this.renderer = renderer;
    this.loader = loader;
    this.THREE = THREE;
    this.storage = storage;

    this.memCache = new Map(); // cacheKey -> dataUrl
    this.queue = []; // { ref, key, allowStrictLazy, resolvers }
    this.queuedKeys = new Set();
    this.inFlightCapture = null;
    this.failedKeys = new Set();

    // Shared offscreen render target + tiny portrait stage (reuses main WebGLRenderer)
    this.rt = null;
    this.pScene = null;
    this.pCamera = null;
    this.pixelBuf = new Uint8Array(PORTRAIT_SIZE * PORTRAIT_SIZE * 4);
    this.canvas2d = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.canvas2d) {
      this.canvas2d.width = PORTRAIT_SIZE;
      this.canvas2d.height = PORTRAIT_SIZE;
      this.ctx2d = this.canvas2d.getContext('2d');
    } else {
      this.ctx2d = null;
    }

    this._initStage();
    this._hydrateFromStorage();
  }

  _initStage() {
    const THREE = this.THREE;
    if (!THREE || !this.renderer) return;

    this.rt = new THREE.WebGLRenderTarget(PORTRAIT_SIZE, PORTRAIT_SIZE, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.pScene = new THREE.Scene();
    this.pCamera = new THREE.PerspectiveCamera(28, 1, 0.05, 30);

    // Clean soft 3-point portrait lighting
    const hemi = new THREE.HemisphereLight('#fff8fc', '#f3d9e6', 1.35);
    this.pScene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff4e4', 1.45);
    keyLight.position.set(1.6, 2.2, 2.8);
    this.pScene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#d7ecff', 0.65);
    fillLight.position.set(-1.8, 0.9, 1.5);
    this.pScene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ffe4f0', 0.55);
    rimLight.position.set(0.2, 1.6, -2.2);
    this.pScene.add(rimLight);
  }

  _hydrateFromStorage() {
    if (!this.storage) return;
    try {
      for (let i = 0; i < this.storage.length; i++) {
        const k = this.storage.key(i);
        if (!k || !k.startsWith(PORTRAIT_CACHE_PREFIX)) continue;
        const shortKey = k.slice(PORTRAIT_CACHE_PREFIX.length);
        const val = this.storage.getItem(k);
        if (val && val.startsWith('data:image/')) {
          this.memCache.set(shortKey, val);
        }
      }
    } catch (_err) {
      // Ignore storage access errors
    }
  }

  _saveToStorage(key, dataUrl) {
    if (!this.storage || !dataUrl || dataUrl.length > MAX_PORTRAIT_DATA_URL_LEN) return;
    try {
      // Keep localStorage bounded by pruning oldest cached portrait keys if needed
      const keys = [];
      for (let i = 0; i < this.storage.length; i++) {
        const k = this.storage.key(i);
        if (k && k.startsWith(PORTRAIT_CACHE_PREFIX)) keys.push(k);
      }
      if (keys.length >= MAX_LOCALSTORAGE_ENTRIES) {
        const dropCount = keys.length - MAX_LOCALSTORAGE_ENTRIES + 4;
        for (let i = 0; i < dropCount; i++) {
          this.storage.removeItem(keys[i]);
        }
      }
      this.storage.setItem(PORTRAIT_CACHE_PREFIX + key, dataUrl);
    } catch (_err) {
      // Quota guard: fail silently, keep in memory cache
    }
  }

  getCached(ref) {
    const key = getPortraitCacheKey(ref);
    return this.memCache.get(key) || null;
  }

  requestPortrait(ref, { allowStrictLazy = false, priority = false } = {}) {
    if (!ref || typeof ref !== 'object') return Promise.resolve(null);
    const key = getPortraitCacheKey(ref);
    if (this.memCache.has(key)) return Promise.resolve(this.memCache.get(key));
    if (this.failedKeys.has(key)) return Promise.resolve(null);

    // Respect strict_lazy policy for 12MB Mrs. Bunny unless explicitly requested or already cached
    if (isStrictLazyAnimal(ref) && !allowStrictLazy) {
      const loaderCacheKey = `${getCharacterKey(ref)}:reg`;
      if (!this.loader?.cache?.has(loaderCacheKey)) {
        return Promise.resolve(null);
      }
    }

    const existing = this.queue.find((q) => q.key === key);
    if (existing) {
      return new Promise((resolve) => existing.resolvers.push(resolve));
    }

    return new Promise((resolve) => {
      const job = { ref, key, allowStrictLazy, resolvers: [resolve] };
      if (priority) this.queue.unshift(job);
      else this.queue.push(job);
      this.queuedKeys.add(key);
    });
  }

  _computeHeadFocusBox(holder, charData) {
    const THREE = this.THREE;
    holder.updateMatrixWorld(true);

    // 1. Prefer real rigged headBone world position when available
    let headBone = null;
    holder.traverse((node) => {
      if (headBone || !node.isBone || !node.name) return;
      if (/head/i.test(node.name) && !/hair|face|eye|jaw|neck|lid|brow|lip|tooth|tongue|ear|end|nub|top/i.test(node.name)) {
        headBone = node;
      }
    });

    const isHumanoid = charData.kind === 'princess' || (charData.targetHeight || 0.5) >= 1.15;
    const fullBox = new THREE.Box3();
    const v = new THREE.Vector3();
    const pts = [];

    holder.traverse((child) => {
      if (!child.isMesh || !child.geometry?.attributes?.position) return;
      const pos = child.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 500));
      const canBone = Boolean(
        child.isSkinnedMesh && child.skeleton && typeof child.applyBoneTransform === 'function'
      );
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i);
        if (canBone) {
          try {
            child.applyBoneTransform(i, v);
          } catch (_e) {
            // keep rest vertex
          }
        }
        v.applyMatrix4(child.matrixWorld);
        if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
          fullBox.expandByPoint(v);
          pts.push(v.x, v.y, v.z);
        }
      }
    });

    if (fullBox.isEmpty()) {
      fullBox.setFromObject(holder);
    }

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    fullBox.getSize(size);
    fullBox.getCenter(center);

    const H = Math.max(0.15, size.y);
    const minY = fullBox.min.y;
    const maxY = fullBox.max.y;

    const headBox = new THREE.Box3();
    if (isHumanoid) {
      // Upper 18% narrow core slice so T-posed arms/shoulders never widen the headshot crop
      const cutY = maxY - H * 0.18;
      for (let i = 0; i < pts.length; i += 3) {
        const px = pts[i];
        const py = pts[i + 1];
        const pz = pts[i + 2];
        if (py >= cutY && Math.abs(px - center.x) < H * 0.125) {
          headBox.expandByPoint(v.set(px, py, pz));
        }
      }
      if (headBone) {
        const bp = new THREE.Vector3();
        headBone.getWorldPosition(bp);
        headBox.expandByPoint(bp);
        headBox.max.y = Math.max(headBox.max.y, maxY * 0.99);
        headBox.min.y = Math.min(headBox.min.y, bp.y - H * 0.06);
      }
    } else {
      // Front-upper face region for puppies / kittens / bunnies / cute Pokemon
      const cutY = minY + H * 0.36;
      const cutZ = center.z - size.z * 0.04;
      for (let i = 0; i < pts.length; i += 3) {
        const px = pts[i];
        const py = pts[i + 1];
        const pz = pts[i + 2];
        if (py >= cutY && pz >= cutZ) {
          headBox.expandByPoint(v.set(px, py, pz));
        }
      }
      if (headBox.isEmpty()) {
        headBox.copy(fullBox);
      }
    }

    if (headBox.isEmpty()) {
      headBox.copy(fullBox);
    }

    const hc = new THREE.Vector3();
    const hs = new THREE.Vector3();
    headBox.getCenter(hc);
    headBox.getSize(hs);
    const radius = isHumanoid
      ? Math.max(hs.y, Math.min(hs.x, hs.y * 1.15), H * 0.12) * 0.56
      : Math.max(hs.x * 0.9, hs.y * 0.92, hs.z * 0.55, H * 0.16) * 0.54;
    return { center: hc, radius, isHumanoid };
  }

  _renderPortraitDataUrl(loaded, charData) {
    const THREE = this.THREE;
    if (!this.renderer || !this.rt || !this.pScene || !this.ctx2d) return null;

    const holder = loaded.group;
    this.pScene.add(holder);

    // Ensure upright neutral rest pose facing +Z (forwardYaw already applied by loader)
    const { center, radius, isHumanoid } = this._computeHeadFocusBox(holder, charData);
    const fovRad = THREE.MathUtils.degToRad(this.pCamera.fov);
    const dist = (radius / Math.tan(fovRad * 0.5)) * (isHumanoid ? 1.32 : 1.48);

    const camY = isHumanoid ? center.y + radius * 0.04 : center.y - radius * 0.06;
    const lookY = isHumanoid ? center.y + radius * 0.01 : center.y - radius * 0.02;
    this.pCamera.position.set(center.x, camY, center.z + dist);
    this.pCamera.lookAt(center.x, lookY, center.z);
    this.pCamera.updateMatrixWorld(true);

    // Render into dedicated 128x128 WebGLRenderTarget with transparent background
    const prevRT = this.renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    this.renderer.getClearColor(prevClearColor);
    const prevClearAlpha = this.renderer.getClearAlpha();
    const prevTone = this.renderer.toneMapping;
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;

    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, true);
    this.renderer.render(this.pScene, this.pCamera);
    this.renderer.readRenderTargetPixels(this.rt, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE, this.pixelBuf);

    // Restore main renderer state cleanly
    this.renderer.setRenderTarget(prevRT);
    this.renderer.setClearColor(prevClearColor, prevClearAlpha);
    this.renderer.toneMapping = prevTone;
    this.renderer.shadowMap.autoUpdate = prevShadowAuto;

    this.pScene.remove(holder);

    // Compose onto soft pastel rounded canvas (flipping Y from WebGL buffer)
    const ctx = this.ctx2d;
    ctx.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

    const bgHex = getBgHexForChar(charData);
    const grad = ctx.createRadialGradient(
      PORTRAIT_SIZE * 0.5,
      PORTRAIT_SIZE * 0.38,
      PORTRAIT_SIZE * 0.1,
      PORTRAIT_SIZE * 0.5,
      PORTRAIT_SIZE * 0.5,
      PORTRAIT_SIZE * 0.62
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#fff4fa');
    grad.addColorStop(1, bgHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

    const imgCanvas = document.createElement('canvas');
    imgCanvas.width = PORTRAIT_SIZE;
    imgCanvas.height = PORTRAIT_SIZE;
    const imgCtx = imgCanvas.getContext('2d');
    const imgData = imgCtx.createImageData(PORTRAIT_SIZE, PORTRAIT_SIZE);
    const rowBytes = PORTRAIT_SIZE * 4;
    for (let y = 0; y < PORTRAIT_SIZE; y++) {
      const srcRow = (PORTRAIT_SIZE - 1 - y) * rowBytes;
      const dstRow = y * rowBytes;
      imgData.data.set(this.pixelBuf.subarray(srcRow, srcRow + rowBytes), dstRow);
    }
    imgCtx.putImageData(imgData, 0, 0);
    ctx.drawImage(imgCanvas, 0, 0);

    // Try compact WebP first, fall back to PNG
    let dataUrl = null;
    try {
      dataUrl = this.canvas2d.toDataURL('image/webp', 0.86);
      if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
        dataUrl = this.canvas2d.toDataURL('image/png');
      }
    } catch (_e) {
      dataUrl = this.canvas2d.toDataURL('image/png');
    }
    return dataUrl;
  }

  /* Called from main loop: processes at most 2 cached/ready portrait captures per frame so gameplay stays silky smooth. */
  pumpQueue(maxPerFrame = 2) {
    if (!this.renderer || !this.rt || this.queue.length === 0) return;
    let doneThisFrame = 0;

    for (let i = 0; i < this.queue.length && doneThisFrame < maxPerFrame; ) {
      const job = this.queue[i];
      if (this.memCache.has(job.key)) {
        this.queue.splice(i, 1);
        this.queuedKeys.delete(job.key);
        const url = this.memCache.get(job.key);
        job.resolvers.forEach((r) => r(url));
        continue;
      }

      const loaderKey = `${getCharacterKey(job.ref)}:reg`;
      const isAlreadyCached = Boolean(this.loader?.cache?.has(loaderKey));
      if (!isAlreadyCached) {
        // Trigger background load once without blocking the frame
        if (!job.loadStarted) {
          job.loadStarted = true;
          this.loader
            .loadCharacter(job.ref)
            .then((loaded) => {
              job.loadedResult = loaded;
            })
            .catch(() => {
              job.loadFailed = true;
            });
        }
        if (job.loadFailed) {
          this.queue.splice(i, 1);
          this.queuedKeys.delete(job.key);
          this.failedKeys.add(job.key);
          job.resolvers.forEach((r) => r(null));
          continue;
        }
        if (!job.loadedResult) {
          i += 1;
          continue;
        }
      }

      // Ready to render immediately!
      this.queue.splice(i, 1);
      this.queuedKeys.delete(job.key);
      doneThisFrame += 1;

      const charData = getCharacterByRef(job.ref);
      const finalize = (loaded) => {
        if (!loaded || loaded.isFallback || !charData) {
          this.failedKeys.add(job.key);
          job.resolvers.forEach((r) => r(null));
          return;
        }
        try {
          const dataUrl = this._renderPortraitDataUrl(loaded, charData);
          if (dataUrl) {
            this.memCache.set(job.key, dataUrl);
            this._saveToStorage(job.key, dataUrl);
            job.resolvers.forEach((r) => r(dataUrl));
          } else {
            job.resolvers.forEach((r) => r(null));
          }
        } catch (_err) {
          job.resolvers.forEach((r) => r(null));
        }
      };

      if (job.loadedResult) {
        finalize(job.loadedResult);
      } else {
        // Cached in loader -> clone synchronously-ish via Promise.resolve
        this.loader.loadCharacter(job.ref).then(finalize).catch(() => job.resolvers.forEach((r) => r(null)));
      }
    }
  }

  /* Mount SVG placeholder immediately, then smoothly swap to the real GLB portrait <img> when ready. */
  applyPortraitToContainer(el, ref, fallbackSvg, { allowStrictLazy = false, priority = false, alt = '' } = {}) {
    if (!el) return;
    const key = getPortraitCacheKey(ref);
    el.dataset.portraitKey = key;

    const cached = this.getCached(ref);
    if (cached) {
      el.innerHTML = `<img class="portrait-img" src="${cached}" alt="${String(alt).replace(/"/g, '')}" draggable="false" />`;
      return;
    }

    el.innerHTML = fallbackSvg;
    this.requestPortrait(ref, { allowStrictLazy, priority }).then((dataUrl) => {
      if (!dataUrl || !el.isConnected || el.dataset.portraitKey !== key) return;
      el.innerHTML = `<img class="portrait-img is-portrait-ready" src="${dataUrl}" alt="${String(alt).replace(/"/g, '')}" draggable="false" />`;
    });
  }

  dispose() {
    if (this.rt) {
      this.rt.dispose();
      this.rt = null;
    }
    this.queue = [];
    this.queuedKeys.clear();
  }
}

/* Actor animation controller: rest-pose safe procedural motion, gravity-pull hair solver, upright clip filtering, and true seated poses. */

const BATTLE_OR_NON_IDLE_RE =
  /impactrueno|thunder|attack|battle|fight|hit|hurt|faint|die|roar|bite|slash|strike|kick|punch|shoot|blast|beam|angry|furious|sleep|nap|crawl|quadruped|prone|lie|lay|down/i;

const HAIR_BONE_RE = /hair|bang|ponytail|braid|strand|lock|pigtail|tress|curl/i;
const EAR_BONE_RE = /(?:^|[_:\s.\-])(?:[lr]_?)?ear\d*|\bleft_?ear|\bright_?ear/i;
const TAIL_BONE_RE = /tail|ribbon|feeler/i;
const HIP_BONE_RE = /pelvis|(?:^|[_:\s.\-])hips?(?:$|[_:\s.\d\-])/i;
const THIGH_BONE_RE = /upleg|upper.?leg|thigh|(?:^|[_:\s.\-])hip_[lr](?:$|[_:\s.\d\-])/i;
const KNEE_BONE_RE = /lower.?leg|calf|shin|knee|(?:^|[_:\s.\-])[lr]_?leg\d*(?:$|[_:\s.\-])/i;
const FOOT_BONE_RE = /foot|ankle/i;
const EXCLUDE_JOINT_RE = /_rootjoint|rootnode|gltf_created|twist|toe|end_?\d*$/i;

function normalizeAngleRad(a) {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/* Compute world yaw so actor at fromPos faces toPos, gently blended toward camPos for readability. */
export function computeFacingYaw(fromPos, toPos, camPos = null, { camBlend = 0.35 } = {}) {
  if (!fromPos || !toPos) return 0;
  const targetYaw = Math.atan2((toPos.x || 0) - (fromPos.x || 0), (toPos.z || 0) - (fromPos.z || 0));
  if (!camPos || camBlend <= 0) return normalizeAngleRad(targetYaw);
  const camYaw = Math.atan2((camPos.x || 0) - (fromPos.x || 0), (camPos.z || 0) - (fromPos.z || 0));
  const delta = normalizeAngleRad(camYaw - targetYaw);
  const blend = Math.max(0, Math.min(1, camBlend));
  return normalizeAngleRad(targetYaw + delta * blend);
}

/* Select the safest gentle standing/idle animation clip, honoring preferredClips and rejecting battle/crawl clips. */
export function selectIdleClip(clips = [], preferredClips = []) {
  if (!Array.isArray(clips) || clips.length === 0) return null;
  const gentleClips = clips.filter((c) => c && !BATTLE_OR_NON_IDLE_RE.test(c.name || ''));
  if (gentleClips.length === 0) return null;
  if (Array.isArray(preferredClips) && preferredClips.length > 0) {
    for (const pat of preferredClips) {
      const lower = String(pat).toLowerCase();
      const hit = gentleClips.find((c) => (c.name || '').toLowerCase().includes(lower));
      if (hit) return hit;
    }
  }
  return (
    gentleClips.find((c) => /idle|stand|breath|wait|happy|calm|relax/i.test(c.name || '')) ||
    gentleClips[0] ||
    null
  );
}

function getNodeDepth(node) {
  let d = 0;
  let cur = node;
  while (cur && cur.parent) {
    d += 1;
    cur = cur.parent;
  }
  return d;
}

export class ActorAnimator {
  constructor(rootGroup, meta = {}, THREE = window.THREE) {
    this.root = rootGroup;
    this.THREE = THREE;
    this.meta = meta;
    this.mixer = null;
    this.clips = meta.animations || [];
    this.activeAction = null;
    this.pose = 'standing';

    this.hairBones = [];
    this.earBones = [];
    this.tailBones = [];
    this.wingBones = [];
    this.armBones = [];

    this.hipBone = null;
    this.thighBones = [];
    this.kneeBones = [];
    this.footBones = [];
    this.skirtFrontBones = [];
    this.skirtSideBones = [];
    this.skirtBackBones = [];
    this.skirtAllBones = [];
    this.skirtBoneSet = new Set();

    this.restQuats = new Map();
    this.restPositions = new Map();
    this.hairSettledQuats = new Map();

    // Scratch vectors/quats to avoid GC spikes during 60fps updates
    this._tmpV1 = THREE ? new THREE.Vector3() : null;
    this._tmpV2 = THREE ? new THREE.Vector3() : null;
    this._tmpV3 = THREE ? new THREE.Vector3() : null;
    this._tmpV4 = THREE ? new THREE.Vector3() : null;
    this._tmpQ1 = THREE ? new THREE.Quaternion() : null;
    this._tmpQ2 = THREE ? new THREE.Quaternion() : null;
    this._tmpQ3 = THREE ? new THREE.Quaternion() : null;
    this._tmpQ4 = THREE ? new THREE.Quaternion() : null;
    this._worldDown = THREE ? new THREE.Vector3(0, -1, 0) : null;
    this._eulerScratch = THREE ? new THREE.Euler(0, 0, 0, 'XYZ') : null;

    this.baseScale = rootGroup.scale.clone();
    this.baseY = rootGroup.position.y;
    this.baseZ = rootGroup.position.z;
    this.floating = Boolean(meta.floating);
    this.floatHeight = this.floating ? 0.58 : 0;

    // Measured leg length / seat drop cached after rig setup
    this.isRiggedForSeating = false;
    this.seatDropY = 0;
    this.hasUpperArms = false;

    // One-shot celebration / juice states
    this.phase = Math.random() * Math.PI * 2;
    this.twirlTimer = 0;
    this.bounceTimer = 0;
    this.waveTimer = 0;
    this.eatTimer = 0;
    this.danceTimer = 0;
    this.squash = 0;
    this.baseRotY = rootGroup.rotation.y;
    this.holdingWand = false;

    this._setupRig(meta.modelRoot || rootGroup);
    this._computeSeatMetrics();
  }

  setHoldingWand(holding) {
    this.holdingWand = Boolean(holding);
  }

  _captureRest(node) {
    if (!this.restQuats.has(node)) {
      this.restQuats.set(node, node.quaternion.clone());
    }
    if (!this.restPositions.has(node)) {
      this.restPositions.set(node, node.position.clone());
    }
  }

  _setupRig(target) {
    if (!target || !this.THREE) return;
    if (this.clips.length > 0 && this.THREE.AnimationMixer) {
      this.mixer = new this.THREE.AnimationMixer(target);
      const idleClip = selectIdleClip(this.clips, this.meta.preferredClips);
      if (idleClip) {
        this.activeAction = this.mixer.clipAction(idleClip);
        this.activeAction.play();
      }
    }

    target.traverse((node) => {
      if (!node || !node.name) return;
      const n = node.name.toLowerCase();
      const skip = EXCLUDE_JOINT_RE.test(n);

      if (node.isBone || HAIR_BONE_RE.test(n) || TAIL_BONE_RE.test(n) || EAR_BONE_RE.test(n) || /wing|fin|arm|hand/.test(n)) {
        this._captureRest(node);
      }

      // Separate true hair chains FIRST so Ponytail never lands in tailBones
      if (HAIR_BONE_RE.test(n) && node.isBone && !/end_?\d*$/i.test(n)) {
        this.hairBones.push(node);
      } else if (EAR_BONE_RE.test(n) && node.isBone && !/heart|wear|bear|gear|rear/i.test(n)) {
        this.earBones.push(node);
      } else if (TAIL_BONE_RE.test(n) && (node.isBone || node.isObject3D)) {
        this.tailBones.push(node);
      } else if (/wing|fin/.test(n) && (node.isBone || node.isObject3D)) {
        this.wingBones.push(node);
      } else if (
        /(right|left|_l\b|_r\b|[lr](?:upper)?arm).*(arm|hand)|^(?:l|r)arm/i.test(n) &&
        !/clavic|collar/i.test(n) &&
        node.isBone
      ) {
        this.armBones.push(node);
      }

      // Seated-pose rig joints
      if (node.isBone && !skip) {
        if (THIGH_BONE_RE.test(n) && !/twist/i.test(n)) {
          this.thighBones.push(node);
        } else if (KNEE_BONE_RE.test(n) && !THIGH_BONE_RE.test(n) && !/twist/i.test(n)) {
          this.kneeBones.push(node);
        } else if (FOOT_BONE_RE.test(n)) {
          this.footBones.push(node);
        } else if (!this.hipBone && HIP_BONE_RE.test(n) && !/hip_[lr]/i.test(n)) {
          this.hipBone = node;
        }
      }

      // Skirt/dress panel chains so seated dresses drape over bent thighs & knees
      if (node.isBone && /skirt/i.test(n)) {
        this._captureRest(node);
        this.skirtAllBones.push(node);
        this.skirtBoneSet.add(node);
        if (/front/i.test(n)) {
          this.skirtFrontBones.push(node);
        } else if (/back/i.test(n)) {
          this.skirtBackBones.push(node);
        } else {
          this.skirtSideBones.push(node);
        }
      }
    });

    // Sort hair and skirt bones top-down (parent before child) so world-space solvers drape smoothly
    this.hairBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));
    this.skirtFrontBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));
    this.skirtSideBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));
    this.skirtBackBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));

    // Identify upper arm bones for poised arms-down pose on static T-pose princesses
    this.hasUpperArms = this.armBones.some((b) => {
      const n = b.name.toLowerCase();
      return /upperarm|shoulder|arm(?!.*fore|.*lower)/.test(n) && !/forearm|lower|hand|finger|wrist/.test(n);
    });

    this.isRiggedForSeating = this.thighBones.length >= 2 && this.kneeBones.length >= 2;
  }

  _computeSeatMetrics() {
    const THREE = this.THREE;
    if (!THREE) return;
    this.root.updateMatrixWorld(true);
    const height =
      (this.meta.measuredHeight || (this.meta.kind === 'princess' ? 1.55 : 0.55)) *
      (this.baseScale?.y || 1);

    if (this.isRiggedForSeating) {
      let sumThighRelY = 0;
      let countThigh = 0;
      const pThigh = new THREE.Vector3();
      const rootWorldY = this.root.position.y;
      this.thighBones.forEach((thigh) => {
        thigh.getWorldPosition(pThigh);
        sumThighRelY += pThigh.y - rootWorldY;
        countThigh += 1;
      });
      const avgThighRelY = countThigh > 0 ? sumThighRelY / countThigh : height * 0.52;
      // Drop root so thighs rest squarely on the chair/sofa cushion top (never floating on top!)
      this.seatDropY = Math.max(0, Math.min(height * 0.44, avgThighRelY - 0.08 * (this.baseScale?.y || 1)));
    } else if (this.meta.kind === 'princess') {
      // Unrigged princess GLBs tuck cleanly down so their skirt rests softly behind the chair/sofa rim
      this.seatDropY = height * 0.16;
    } else {
      this.seatDropY = 0;
    }
  }

  setPose(pose = 'standing') {
    const next = pose === 'seated' ? 'seated' : 'standing';
    if (this.pose === next) return;
    this.pose = next;
    // Restore rest transforms immediately when switching back to standing
    if (next === 'standing') {
      this.thighBones.forEach((b) => {
        const rest = this.restQuats.get(b);
        if (rest) b.quaternion.copy(rest);
      });
      this.kneeBones.forEach((b) => {
        const rest = this.restQuats.get(b);
        if (rest) b.quaternion.copy(rest);
      });
      this.skirtAllBones.forEach((b) => {
        const rest = this.restQuats.get(b);
        if (rest) b.quaternion.copy(rest);
      });
      if (this.hipBone && this.restPositions.has(this.hipBone)) {
        this.hipBone.position.copy(this.restPositions.get(this.hipBone));
      }
    }
  }

  setBasePosition(x, y, z) {
    this.root.position.set(x, y, z);
    this.baseY = y;
    this.baseZ = z;
  }

  setBaseRotationY(rad) {
    this.baseRotY = rad;
    if (this.twirlTimer <= 0) this.root.rotation.y = rad;
  }

  triggerTwirl(duration = 0.85) {
    // Keep seated characters cozy (gentle cheer bounce instead of spinning into backrest)
    if (this.pose === 'seated') {
      this.triggerBounce(0.55);
      this.triggerWave(0.8);
      return;
    }
    this.twirlTimer = Math.max(this.twirlTimer, duration);
    this.bounceTimer = Math.max(this.bounceTimer, 0.55);
    this.squash = 0.14;
  }

  triggerBounce(duration = 0.52) {
    this.bounceTimer = Math.max(this.bounceTimer, duration);
    this.squash = 0.12;
  }

  triggerWave(duration = 1.15) {
    this.waveTimer = Math.max(this.waveTimer, duration);
    this.bounceTimer = Math.max(this.bounceTimer, 0.48);
    const waveClip = this.clips.find((c) => /wave|greet|hello|happy|cheer|joy/i.test(c.name || '') && !BATTLE_OR_NON_IDLE_RE.test(c.name || ''));
    if (waveClip && this.mixer) {
      this._playClipTemp(waveClip, duration);
    }
  }

  triggerEat(duration = 1.05) {
    this.eatTimer = Math.max(this.eatTimer, duration);
    this.bounceTimer = Math.max(this.bounceTimer, 0.85);
    this.squash = 0.11;
  }

  triggerDance(duration = 1.65) {
    this.danceTimer = Math.max(this.danceTimer, duration);
  }

  _playClipTemp(clip, duration) {
    if (!this.mixer) return;
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.fadeIn(0.18).play();
    if (this.activeAction && this.activeAction !== next) {
      this.activeAction.crossFadeTo(next, 0.2, false);
    }
    const prev = this.activeAction;
    this.activeAction = next;
    window.setTimeout(() => {
      if (prev && prev !== next && this.mixer) {
        prev.reset().fadeIn(0.25).play();
        next.crossFadeTo(prev, 0.25, false);
        this.activeAction = prev;
      }
    }, Math.max(400, duration * 1000));
  }

  _applyWorldAxisRotation(bone, axisWorld, angleRad) {
    const THREE = this.THREE;
    if (!bone.parent || !THREE || Math.abs(angleRad) < 1e-4) return;
    bone.updateMatrixWorld(true);
    const parentWQ = this._tmpQ1;
    const boneWQ = this._tmpQ2;
    const deltaWQ = this._tmpQ3;
    bone.parent.getWorldQuaternion(parentWQ);
    bone.getWorldQuaternion(boneWQ);
    deltaWQ.setFromAxisAngle(axisWorld, angleRad);
    // New world quat = deltaWQ * boneWQ; convert back to bone's parent-local space
    parentWQ.invert().multiply(deltaWQ).multiply(boneWQ);
    bone.quaternion.copy(parentWQ);
    bone.updateMatrixWorld(true);
  }

  _applySeatedLegPose(hasActiveClip) {
    if (!this.isRiggedForSeating || !this.THREE) return;
    // Reset leg bones to rest pose first so angles never accumulate
    this.thighBones.forEach((b) => {
      const rest = this.restQuats.get(b);
      if (rest && !hasActiveClip) b.quaternion.copy(rest);
      else if (rest && hasActiveClip) b.quaternion.copy(rest);
    });
    this.kneeBones.forEach((b) => {
      const rest = this.restQuats.get(b);
      if (rest) b.quaternion.copy(rest);
    });
    this.skirtAllBones.forEach((b) => {
      const rest = this.restQuats.get(b);
      if (rest) b.quaternion.copy(rest);
    });

    this.root.updateMatrixWorld(true);

    // Character local +Z in world space (guaranteed to be character's true forward direction!)
    const actorFwd = this._tmpV1.set(0, 0, 1);
    const rootWQ = this._tmpQ4;
    this.root.getWorldQuaternion(rootWQ);
    actorFwd.applyQuaternion(rootWQ);
    actorFwd.y = 0;
    if (actorFwd.lengthSq() < 1e-5) actorFwd.set(0, 0, 1);
    actorFwd.normalize();

    const pBone = this._tmpV2;
    const pChild = this._tmpV3;
    const limbDir = this._tmpV4;

    // 1. Pitch thighs FORWARD ~78° toward actorFwd using world-space child vector
    const thighAngle = (78 * Math.PI) / 180;
    this.thighBones.forEach((thigh) => {
      thigh.getWorldPosition(pBone);
      const child =
        thigh.children.find((c) => this.kneeBones.includes(c)) ||
        thigh.children.find((c) => c.isBone) ||
        null;
      if (child) {
        child.getWorldPosition(pChild);
        limbDir.subVectors(pChild, pBone).normalize();
      } else {
        limbDir.set(0, -1, 0);
      }
      // axis = limbDir x actorFwd  =>  positive rotation pitches down (-Y) toward forward (+Z)!
      const axis = new this.THREE.Vector3().crossVectors(limbDir, actorFwd);
      if (axis.lengthSq() < 1e-5) {
        axis.crossVectors(new this.THREE.Vector3(0, -1, 0), actorFwd);
      }
      axis.normalize();
      this._applyWorldAxisRotation(thigh, axis, thighAngle);
    });

    // 2. Bend knees DOWNWARD toward world-down (0, -1, 0) so shins hang straight down — NEVER backward!
    this.kneeBones.forEach((knee) => {
      knee.getWorldPosition(pBone);
      const child =
        knee.children.find((c) => this.footBones.includes(c)) ||
        knee.children.find((c) => c.isBone) ||
        null;
      if (child) {
        child.getWorldPosition(pChild);
        limbDir.subVectors(pChild, pBone).normalize();
      } else {
        limbDir.copy(actorFwd);
      }
      // Desired lower leg direction is world down (slightly forward for natural relaxed knees)
      const desiredDown = new this.THREE.Vector3(actorFwd.x * 0.1, -1, actorFwd.z * 0.1).normalize();
      const dot = Math.max(-1, Math.min(1, limbDir.dot(desiredDown)));
      const angle = Math.acos(dot);
      if (angle > 0.08) {
        const axis = new this.THREE.Vector3().crossVectors(limbDir, desiredDown);
        if (axis.lengthSq() > 1e-5) {
          axis.normalize();
          // Clamp bend <= 105° so knee joints stay natural
          this._applyWorldAxisRotation(knee, axis, Math.min(angle, (105 * Math.PI) / 180));
        }
      }
    });

    // 3. Drape rigged skirt panels over bent thighs & knees (zero floating boots through rigid skirts!)
    const drapeSkirtChain = (bones, rootPitchDeg, childForwardBias) => {
      const rootPitch = (rootPitchDeg * Math.PI) / 180;
      bones.forEach((bone) => {
        const isRoot = !this.skirtBoneSet.has(bone.parent);
        bone.getWorldPosition(pBone);
        const child = bone.children.find((c) => c.isBone) || null;
        if (child) {
          child.getWorldPosition(pChild);
          limbDir.subVectors(pChild, pBone);
          if (limbDir.lengthSq() > 1e-6) limbDir.normalize();
          else limbDir.set(0, -1, 0);
        } else {
          limbDir.set(0, -1, 0);
        }

        if (isRoot) {
          const axis = new this.THREE.Vector3().crossVectors(limbDir, actorFwd);
          if (axis.lengthSq() < 1e-5) {
            axis.crossVectors(new this.THREE.Vector3(0, -1, 0), actorFwd);
          }
          axis.normalize();
          this._applyWorldAxisRotation(bone, axis, rootPitch);
        } else {
          // Bend lower skirt segments back toward world-down so hem drapes over the knees
          const desiredDown = new this.THREE.Vector3(
            actorFwd.x * childForwardBias,
            -1,
            actorFwd.z * childForwardBias
          ).normalize();
          const dot = Math.max(-1, Math.min(1, limbDir.dot(desiredDown)));
          const angle = Math.acos(dot);
          if (angle > 0.06) {
            const axis = new this.THREE.Vector3().crossVectors(limbDir, desiredDown);
            if (axis.lengthSq() > 1e-5) {
              axis.normalize();
              this._applyWorldAxisRotation(bone, axis, Math.min(angle, (98 * Math.PI) / 180));
            }
          }
        }
      });
    };

    if (this.skirtFrontBones.length > 0) drapeSkirtChain(this.skirtFrontBones, 76, 0.16);
    if (this.skirtSideBones.length > 0) drapeSkirtChain(this.skirtSideBones, 52, 0.12);
  }

  _applyHairGravity(dt, t, energy) {
    if (this.hairBones.length === 0 || !this.THREE) return;
    const damp = 1 - Math.exp(-Math.max(0.001, dt) * 8);
    const down = this._worldDown;
    const pBone = this._tmpV1;
    const pChild = this._tmpV2;
    const curDir = this._tmpV3;
    const desiredDir = this._tmpV4;

    this.root.updateMatrixWorld(true);

    this.hairBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      // Restore rest pose first so ZERO drift accumulates across frames
      bone.quaternion.copy(rest);
      bone.updateMatrixWorld(true);

      const child = bone.children.find((c) => c.isBone) || bone.children[0] || null;
      if (!child) return;

      bone.getWorldPosition(pBone);
      child.getWorldPosition(pChild);
      curDir.subVectors(pChild, pBone);
      if (curDir.lengthSq() < 1e-6) return;
      curDir.normalize();

      // How strongly hair flares sideways or upward vs already hanging down
      const downness = curDir.dot(down); // +1 = already straight down, -1 = pointing up
      if (downness < 0.92) {
        // Blend softly toward world-down so hair drapes over shoulders/back instead of flaring sideways
        const pullWeight = downness < 0 ? 0.72 : 0.52 * (1 - downness);
        desiredDir.copy(curDir).lerp(down, pullWeight).normalize();

        const parentWQ = this._tmpQ1;
        const boneWQ = this._tmpQ2;
        const deltaWQ = this._tmpQ3;
        bone.parent.getWorldQuaternion(parentWQ);
        bone.getWorldQuaternion(boneWQ);
        deltaWQ.setFromUnitVectors(curDir, desiredDir);

        // Compute target local quaternion from world gravity delta
        const targetLQ = parentWQ.invert().multiply(deltaWQ).multiply(boneWQ);
        let settled = this.hairSettledQuats.get(bone);
        if (!settled) {
          settled = rest.clone();
          this.hairSettledQuats.set(bone, settled);
        }
        settled.slerp(targetLQ, damp);
        bone.quaternion.copy(settled);
      } else {
        // Already hanging straight down — keep settled at rest
        this.hairSettledQuats.set(bone, rest.clone());
      }

      // Tiny bounded secondary sway (±0.03–0.05 rad) around the gravity-settled pose
      const swayAmp = Math.min(0.05, 0.032 * energy);
      const swayZ = Math.sin(t * 2.2 - idx * 0.55) * swayAmp;
      const swayX = Math.cos(t * 1.65 - idx * 0.45) * (swayAmp * 0.55);
      this._eulerScratch.set(swayX, 0, swayZ);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
      bone.updateMatrixWorld(true);
    });
  }

  update(dt, elapsed) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const t = elapsed + this.phase;
    const hasActiveClip = Boolean(this.mixer && this.activeAction);
    if (this.mixer) {
      this.mixer.update(safeDt);
    }

    // Damped squash-and-stretch recovery
    this.squash *= Math.max(0, 1 - safeDt * 9);

    const seated = this.pose === 'seated';
    let yOffset = this.floating && !seated ? Math.sin(t * 2.4) * 0.085 : 0;
    if (seated) yOffset -= this.seatDropY;

    let rotY = this.baseRotY;
    let rotZ = Math.sin(t * 1.45) * (this.meta.isLoadingPlaceholder ? 0.07 : seated ? 0.012 : 0.018);
    let rotX = 0;

    // Gentle idle breathing scale
    let sx = 1 + Math.sin(t * 2.1) * 0.018 + this.squash * 0.7;
    let sy = 1 - Math.sin(t * 2.1) * 0.015 - this.squash;
    let sz = sx;

    // Twirl (Dress-Up spin)
    if (this.twirlTimer > 0) {
      this.twirlTimer = Math.max(0, this.twirlTimer - safeDt);
      const p = 1 - this.twirlTimer / 0.85;
      const eased = 1 - Math.pow(1 - Math.min(1, p), 3);
      rotY = this.baseRotY + eased * Math.PI * 2;
      yOffset += Math.sin(Math.min(1, p) * Math.PI) * 0.16;
    }

    // Happy bounce (smaller hop while seated so character stays grounded on cushion)
    if (this.bounceTimer > 0) {
      this.bounceTimer = Math.max(0, this.bounceTimer - safeDt);
      const bp = this.bounceTimer * 6.5;
      yOffset += Math.abs(Math.sin(bp)) * (seated ? 0.055 : 0.18) * Math.min(1, this.bounceTimer * 2);
    }

    // Tea-party eating/sipping nod
    if (this.eatTimer > 0) {
      this.eatTimer = Math.max(0, this.eatTimer - safeDt);
      rotX = Math.sin(this.eatTimer * 18) * (seated ? 0.1 : 0.14);
      yOffset += Math.abs(Math.sin(this.eatTimer * 12)) * (seated ? 0.035 : 0.08);
    }

    // Happy group dance wiggle
    if (this.danceTimer > 0) {
      this.danceTimer = Math.max(0, this.danceTimer - safeDt);
      const fade = Math.min(1, this.danceTimer * 1.4);
      rotZ += Math.sin(t * 10.5) * (seated ? 0.075 : 0.12) * fade;
      yOffset += Math.abs(Math.sin(t * 9.0)) * (seated ? 0.045 : 0.14) * fade;
    }

    // Wave sway
    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - safeDt);
      rotZ += Math.sin(t * 9.5) * (seated ? 0.045 : 0.08);
    }

    // Apply transform BEFORE world-space bone solvers (arms, hair gravity, seated legs)
    this.root.position.y = this.baseY + (seated ? 0 : this.floatHeight) + yOffset;
    this.root.rotation.set(rotX, rotY, rotZ);
    this.root.scale.set(this.baseScale.x * sx, this.baseScale.y * sy, this.baseScale.z * sz);
    this.root.updateMatrixWorld(true);

    // Lower T-pose / wide arms gracefully in world space (works identically on A-pose & T-pose rigs!)
    if (this.armBones.length > 0 && !hasActiveClip) {
      this._applyWorldArmPose(t, seated);
    }

    // True seated pose solver (hips/thighs forward, knees straight down)
    if (seated) {
      this._applySeatedLegPose(hasActiveClip);
    }

    // Procedural secondary bone motion (ALWAYS restored from restQuats first — ZERO drift!)
    const energy = this.danceTimer > 0 || this.bounceTimer > 0 ? 1.5 : 1.0;

    // 1. Hair chains: damped gravity-pull solver + tiny bounded sway (±0.03–0.05 rad)
    this._applyHairGravity(safeDt, t, energy);

    // 2. Ears: bounded tilt around restQuats
    this.earBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      if (!hasActiveClip) bone.quaternion.copy(rest);
      const sway = Math.sin(t * 3.1 - idx * 0.5) * 0.065 * energy;
      this._eulerScratch.set(0, 0, sway);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
    });

    // 3. Tails / ribbons / skirt panels: bounded sway around restQuats (never accumulates!)
    this.tailBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      if (!hasActiveClip) bone.quaternion.copy(rest);
      const isDressPanel = /elsa_rig:tail|tail\d_joint/i.test(bone.name || '');
      const amp = isDressPanel ? 0.015 : 0.14;
      const sway = Math.sin(t * (isDressPanel ? 1.6 : 4.2) * energy - idx * 0.6) * amp * energy;
      this._eulerScratch.set(0, sway, 0);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
    });

    // 4. Wings / fins: bounded flap around restQuats
    this.wingBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      if (!hasActiveClip) bone.quaternion.copy(rest);
      const flap = Math.sin(t * 6.8 * energy - idx * 0.4) * 0.14;
      this._eulerScratch.set(0, 0, flap);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
    });

    // 5. Equipped fairy-wing accessory pivots: gentle iridescent flutter around rest angle
    if (Array.isArray(this.meta._wingPivots) && this.meta._wingPivots.length > 0) {
      const wingFlap = Math.sin(t * 5.0 * energy) * 0.14 * energy;
      this.meta._wingPivots.forEach((wp) => {
        if (wp?.node) {
          wp.node.rotation.y = wp.restY + wp.side * wingFlap;
        }
      });
    }
  }

  _applyWorldArmPose(t, seated) {
    const THREE = this.THREE;
    if (!THREE) return;
    const pRoot = this._tmpV1;
    const pBone = this._tmpV2;
    const pChild = this._tmpV3;
    const curDir = this._tmpV4;
    this.root.getWorldPosition(pRoot);

    this.armBones.forEach((bone) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      // Always reset from rest pose first (zero accumulation!)
      bone.quaternion.copy(rest);
      const n = bone.name.toLowerCase();
      const isUpper =
        /upperarm|arm(?!.*fore|.*lower)/.test(n) &&
        !/forearm|lower|hand|finger|wrist|clavic|collar|shoulder/.test(n);
      if (!isUpper) return;

      bone.updateMatrixWorld(true);
      const child =
        bone.children.find((c) => /forearm|lowerarm|elbow/i.test(c.name || '')) ||
        bone.children.find((c) => c.isBone && !/twist/i.test(c.name || '')) ||
        null;
      if (!child) return;

      bone.getWorldPosition(pBone);
      child.getWorldPosition(pChild);
      curDir.subVectors(pChild, pBone);
      if (curDir.lengthSq() < 1e-6) return;
      curDir.normalize();

      // Outward radial direction from character centerline so left & right arms always drift OUTWARD, never inward!
      const outX = pBone.x - pRoot.x;
      const outZ = pBone.z - pRoot.z;
      const outVec = new THREE.Vector3(outX, 0, outZ);
      if (outVec.lengthSq() < 1e-5) outVec.set(1, 0, 0);
      outVec.normalize();

      const isRight = /right|_r\b|\.r\b|^rarm/.test(n);
      const waving = isRight && this.waveTimer > 0;
      const holdingRightWand = isRight && this.holdingWand && !waving;
      const actorFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(
        this.root.getWorldQuaternion(this._tmpQ4)
      );
      actorFwd.y = 0;
      if (actorFwd.lengthSq() < 1e-5) actorFwd.set(0, 0, 1);
      actorFwd.normalize();

      const targetDir = waving
        ? new THREE.Vector3(outVec.x * 0.72, 0.58 + Math.sin(t * 13) * 0.22, outVec.z * 0.72).normalize()
        : holdingRightWand
          ? new THREE.Vector3(
              outVec.x * 0.58 + actorFwd.x * 0.52,
              -0.38,
              outVec.z * 0.58 + actorFwd.z * 0.52
            ).normalize()
          : new THREE.Vector3(outVec.x * (seated ? 0.34 : 0.38), -0.92, outVec.z * (seated ? 0.34 : 0.38)).normalize();

      const dot = Math.max(-1, Math.min(1, curDir.dot(targetDir)));
      // Only adjust arms that are lifted out (T-pose / wide A-pose), waving, or holding the wand
      if (waving || holdingRightWand || dot < 0.96) {
        const deltaWQ = this._tmpQ3.setFromUnitVectors(curDir, targetDir);
        const parentWQ = this._tmpQ1;
        const boneWQ = this._tmpQ2;
        bone.parent.getWorldQuaternion(parentWQ);
        bone.getWorldQuaternion(boneWQ);
        parentWQ.invert().multiply(deltaWQ).multiply(boneWQ);
        bone.quaternion.copy(parentWQ);

        // Gentle breathing sway
        const breathZ = Math.sin(t * 1.9 + (isRight ? 0.4 : 0)) * 0.03;
        this._eulerScratch.set(0, 0, breathZ);
        this._tmpQ4.setFromEuler(this._eulerScratch);
        bone.quaternion.multiply(this._tmpQ4);
        bone.updateMatrixWorld(true);
      }
    });
  }

  dispose() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.root);
    }
    this.restQuats.clear();
    this.restPositions.clear();
    this.hairSettledQuats.clear();
  }
}

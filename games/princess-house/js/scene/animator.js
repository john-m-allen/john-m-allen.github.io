/* Actor animation controller: T-pose elimination, geometric auto-rigging, choreographed princess & cute animal idle actions, gravity-pulled hair, and true seated poses. */

const BATTLE_OR_NON_IDLE_RE =
  /impactrueno|thunder|attack|battle|fight|hit|hurt|faint|die|roar|bite|slash|strike|kick|punch|shoot|blast|beam|angry|furious|sleep|nap|crawl|quadruped|prone|lie|lay|down/i;

const HAIR_BONE_RE = /hair|bang|ponytail|braid|strand|lock|pigtail|tress|curl/i;
const EAR_BONE_RE = /(?:^|[_:\s.\-])(?:[lr]_?)?ear\d*|\bleft_?ear|\bright_?ear/i;
const TAIL_BONE_RE = /tail|ribbon|feeler/i;
const HEAD_BONE_RE = /(?:^|[_:\s.\-])head(?:$|[_:\s.\d\-])|head1_head/i;
const NECK_BONE_RE = /(?:^|[_:\s.\-])neck(?:$|[_:\s.\d\-])|head1_neck/i;
const JAW_BONE_RE = /(?:^|[_:\s.\-])jaw(?:$|[_:\s.\d\-])/i;
const SPINE_BONE_RE = /(?:^|[_:\s.\-])(chest|upper.?body|spine[123]?|torso)(?:$|[_:\s.\d\-])/i;
const UPPER_ARM_RE =
  /(?:upper.?arm|(?<!fore|lower)(?:left|right|_l_|_r_|[lr]_|\b[lr])arm\d*)(?!.*(?:fore|lower|hand|finger|wrist|clavic|collar|twist))/i;
const FOREARM_RE = /(?:fore.?arm|lower.?arm|elbow)(?!.*(?:twist|hand|finger|wrist))/i;
const HAND_RE = /(?:^|[_:\s.\-])(?:[lr]_?|left|right)?(?:hand|wrist)(?:$|[_:\s.\d\-])/i;
const HIP_BONE_RE = /pelvis|(?:^|[_:\s.\-])hips?(?:$|[_:\s.\d\-])/i;
const THIGH_BONE_RE = /upleg|upper.?leg|thigh|(?:^|[_:\s.\-])hip_[lr](?:$|[_:\s.\d\-])/i;
const KNEE_BONE_RE = /lower.?leg|calf|shin|knee|(?:^|[_:\s.\-])[lr]_?leg\d*(?:$|[_:\s.\-])/i;
const FOOT_BONE_RE = /foot|ankle/i;
const EXCLUDE_JOINT_RE = /_rootjoint|rootnode|gltf_created|twist|toe|end_?\d*$|finger|thumb|index|middle|ring|pinky/i;

const WIDE_GOWN_IDS = new Set(['elsa', 'aurora', 'sofia', 'alice', 'cinderella', 'peach', 'tiana']);

export const PRINCESS_IDLE_ACTIONS = [
  { id: 'look_around', dur: 3.1, weight: 1.3 },
  { id: 'smile', dur: 2.3, weight: 1.2 },
  { id: 'laugh', dur: 2.1, weight: 1.1 },
  { id: 'hair_twirl', dur: 3.2, weight: 1.4 },
  { id: 'wave', dur: 2.4, weight: 1.2 },
  { id: 'point', dur: 2.4, weight: 1.2 },
  { id: 'hip_rest', dur: 2.8, weight: 1.0 },
  { id: 'curtsy_bow', dur: 2.1, weight: 0.9 },
  { id: 'heart_hands', dur: 2.3, weight: 1.0 },
  { id: 'dress_sway', dur: 2.6, weight: 1.0 },
];

export const ANIMAL_IDLE_ACTIONS = [
  { id: 'stretch', dur: 2.8, weight: 1.3 },
  { id: 'meow', dur: 2.0, weight: 1.3 },
  { id: 'dig', dur: 2.4, weight: 1.3 },
  { id: 'sniff', dur: 2.2, weight: 1.1 },
  { id: 'groom', dur: 2.3, weight: 1.0 },
  { id: 'tail_chase', dur: 2.2, weight: 1.0 },
  { id: 'head_tilt', dur: 2.0, weight: 1.2 },
  { id: 'shake_off', dur: 1.5, weight: 0.9 },
  { id: 'play_bow', dur: 2.1, weight: 1.0 },
  { id: 'happy_hop', dur: 1.4, weight: 1.1 },
];

function smoothstep01(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function actionEnvelope(progress, fadeIn = 0.2, fadeOut = 0.2) {
  if (progress <= 0 || progress >= 1) return 0;
  const enter = smoothstep01(progress / Math.max(0.01, fadeIn));
  const exit = smoothstep01((1 - progress) / Math.max(0.01, fadeOut));
  return Math.min(enter, exit);
}

function pickWeightedAction(pool, lastId) {
  const candidates = pool.filter((a) => a.id !== lastId);
  const total = candidates.reduce((s, a) => s + a.weight, 0);
  let r = Math.random() * total;
  for (const a of candidates) {
    r -= a.weight;
    if (r <= 0) return a;
  }
  return candidates[0];
}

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
    this.forearmBones = [];
    this.handBones = [];

    this.leftUpperArm = null;
    this.rightUpperArm = null;
    this.leftForearm = null;
    this.rightForearm = null;
    this.leftHand = null;
    this.rightHand = null;

    this.headBone = null;
    this.neckBone = null;
    this.spineBone = null;
    this.jawBone = null;
    this.clipAnimatedNames = new Set();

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
    this.boneSideMap = new Map(); // bone -> +1 (character left) or -1 (character right)

    // Scratch vectors/quats to avoid GC spikes during 60fps updates
    this._tmpV1 = THREE ? new THREE.Vector3() : null;
    this._tmpV2 = THREE ? new THREE.Vector3() : null;
    this._tmpV3 = THREE ? new THREE.Vector3() : null;
    this._tmpV4 = THREE ? new THREE.Vector3() : null;
    this._tmpV5 = THREE ? new THREE.Vector3() : null;
    this._tmpV6 = THREE ? new THREE.Vector3() : null;
    this._tmpQ1 = THREE ? new THREE.Quaternion() : null;
    this._tmpQ2 = THREE ? new THREE.Quaternion() : null;
    this._tmpQ3 = THREE ? new THREE.Quaternion() : null;
    this._tmpQ4 = THREE ? new THREE.Quaternion() : null;
    this._idQuat = THREE ? new THREE.Quaternion() : null;
    this._worldUp = THREE ? new THREE.Vector3(0, 1, 0) : null;
    this._worldDown = THREE ? new THREE.Vector3(0, -1, 0) : null;
    this._eulerScratch = THREE ? new THREE.Euler(0, 0, 0, 'XYZ') : null;

    this.baseScale = rootGroup.scale.clone();
    this.baseY = rootGroup.position.y;
    this.baseZ = rootGroup.position.z;
    this.floating = Boolean(meta.floating);
    this.floatHeight = this.floating ? 0.58 : 0;

    this.isRiggedForSeating = false;
    this.seatDropY = 0;
    this.hasUpperArms = false;
    this.isWideGown = WIDE_GOWN_IDS.has(String(meta.id || '').toLowerCase());

    // One-shot celebration / juice states & warm personality idle cadence
    this.phase = Math.random() * Math.PI * 2;
    this.idleTempo = 0.88 + Math.random() * 0.28;
    this.twirlTimer = 0;
    this.twirlDur = 0.85;
    this.ballroomDance = null;
    this.bounceTimer = 0;
    this.waveTimer = 0;
    this.eatTimer = 0;
    this.danceTimer = 0;
    this.groomTimer = 0;
    this.sleepTimer = 0;
    this.sleepBlend = 0;
    this.isSleeping = false;
    this.squash = 0;
    this.baseRotY = rootGroup.rotation.y;
    this.holdingWand = false;

    // Choreographed idle action state machine (princess vs animal repertoires)
    this.activeIdleAction = null;
    this.lastIdleAction = null;
    this.idleActionTimer = 0;
    this.idleActionDur = 0;
    this.idleActionSide = Math.random() < 0.5 ? -1 : 1;
    // Start first lively action quickly so characters feel alive right away!
    this.idleCooldown = 0.4 + Math.random() * 1.8;

    this._setupRig(meta.modelRoot || rootGroup);
    this._autoMapUnnamedSkeleton(meta.modelRoot || rootGroup);
    this._classifyArmSides(meta.modelRoot || rootGroup);
    this._collectUpperArmHelpers();
    this._pruneArmBonesFromHair();
    if (this.meta && typeof this.meta === 'object') {
      this.meta._resolvedBones = {
        head: this.headBone || null,
        chest: this.spineBone || this.neckBone || null,
        hand: this.rightHand || this.leftHand || this.rightForearm || this.leftForearm || null,
      };
    }
    this._computeSeatMetrics();
  }

  setHoldingWand(holding) {
    this.holdingWand = Boolean(holding);
  }

  setBallroomDance(personality) {
    this.ballroomDance = personality ? { ...personality } : null;
  }

  triggerIdleAction(actionId, durationOverride = null) {
    const pool = this.meta.kind === 'princess' ? PRINCESS_IDLE_ACTIONS : ANIMAL_IDLE_ACTIONS;
    const def = pool.find((a) => a.id === actionId);
    if (!def) return false;
    this.activeIdleAction = def.id;
    this.lastIdleAction = def.id;
    this.idleActionDur = durationOverride || def.dur;
    this.idleActionTimer = this.idleActionDur;
    this.idleActionSide = Math.random() < 0.5 ? -1 : 1;
    return true;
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
        if (Array.isArray(idleClip.tracks)) {
          idleClip.tracks.forEach((tr) => {
            const name = String(tr?.name || '').split('.')[0];
            if (name) this.clipAnimatedNames.add(name);
          });
        }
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
        node.isBone &&
        !skip &&
        !/clavic|collar|shoulder/i.test(n) &&
        (UPPER_ARM_RE.test(n) || FOREARM_RE.test(n) || HAND_RE.test(n))
      ) {
        if (FOREARM_RE.test(n)) {
          this.forearmBones.push(node);
        } else if (HAND_RE.test(n)) {
          this.handBones.push(node);
        } else if (UPPER_ARM_RE.test(n)) {
          this.armBones.push(node);
        }
      }

      // Head / neck / spine / jaw & seated-pose leg joints
      if (node.isBone && !skip) {
        if (!this.headBone && HEAD_BONE_RE.test(n) && !/headband|headset|hair|top|end/i.test(n)) {
          this.headBone = node;
        } else if (!this.neckBone && NECK_BONE_RE.test(n) && !/necklace|end/i.test(n)) {
          this.neckBone = node;
        } else if (!this.jawBone && JAW_BONE_RE.test(n)) {
          this.jawBone = node;
        } else if (!this.spineBone && SPINE_BONE_RE.test(n) && !/pelvis|hip|end/i.test(n)) {
          this.spineBone = node;
        }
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
        if (/front/i.test(n)) this.skirtFrontBones.push(node);
        else if (/back/i.test(n)) this.skirtBackBones.push(node);
        else this.skirtSideBones.push(node);
      }
    });

    // Sort hair & skirt chains top-down (parent before child) so world-space solvers drape smoothly
    this.hairBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));
    this.skirtFrontBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));
    this.skirtSideBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));
    this.skirtBackBones.sort((a, b) => getNodeDepth(a) - getNodeDepth(b));

    this.hasUpperArms = this.armBones.length > 0;
    this.isRiggedForSeating = this.thighBones.length >= 2 && this.kneeBones.length >= 2;
  }

  /* Geometric fallback for full humanoid skeletons with unnamed joints (e.g. Alice, Jasmine, Snow White jointNNN). */
  _autoMapUnnamedSkeleton(target) {
    if (!target || !this.THREE) return;
    const needArms = this.armBones.length < 2;
    const needHead = !this.headBone;
    const needLegs = !this.isRiggedForSeating && this.meta.kind === 'princess';
    if (!needArms && !needHead && !needLegs) return;

    const allBones = [];
    target.traverse((node) => {
      if (node && node.isBone && !EXCLUDE_JOINT_RE.test(node.name || '')) {
        this._captureRest(node);
        allBones.push(node);
      }
    });
    if (allBones.length < 10) return;

    this.root.updateMatrixWorld(true);
    const THREE = this.THREE;
    const rootPos = new THREE.Vector3();
    this.root.getWorldPosition(rootPos);
    const rootWQ = new THREE.Quaternion();
    this.root.getWorldQuaternion(rootWQ);
    const actorFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rootWQ);
    actorFwd.y = 0;
    if (actorFwd.lengthSq() < 1e-5) actorFwd.set(0, 0, 1);
    actorFwd.normalize();
    const charLeft = new THREE.Vector3().crossVectors(this._worldUp, actorFwd).normalize();

    const p = new THREE.Vector3();
    let minY = Infinity;
    let maxY = -Infinity;
    const boneData = allBones.map((b) => {
      b.getWorldPosition(p);
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      return { bone: b, pos: p.clone() };
    });
    const H = maxY - minY;
    if (H < 0.25) return;

    // Center X/Z from lower/mid bones near torso
    const midBones = boneData.filter((d) => {
      const yRel = (d.pos.y - minY) / H;
      return yRel >= 0.45 && yRel <= 0.85;
    });
    let sumX = 0;
    let sumZ = 0;
    midBones.forEach((d) => { sumX += d.pos.x; sumZ += d.pos.z; });
    const center = new THREE.Vector3(
      midBones.length ? sumX / midBones.length : rootPos.x,
      minY,
      midBones.length ? sumZ / midBones.length : rootPos.z
    );

    const posMap = new Map(boneData.map((d) => [d.bone, d.pos]));
    const latOf = (pos) => (pos.x - center.x) * charLeft.x + (pos.z - center.z) * charLeft.z;

    // 1. Head, neck, spine along centerline
    if (needHead || !this.spineBone) {
      const centerBones = boneData
        .map((d) => ({ ...d, yRel: (d.pos.y - minY) / H, absLat: Math.abs(latOf(d.pos)) }))
        .filter((d) => d.absLat < H * 0.085);

      if (needHead) {
        const headCands = centerBones.filter((d) => d.yRel >= 0.77 && d.yRel <= 0.94);
        headCands.sort((a, b) => a.yRel - b.yRel);
        // Pick the base of the head chain (lowest bone above 0.78 with child reaching up, or top neck child)
        const pickedHead =
          headCands.find((d) => d.bone.children.some((c) => c.isBone && posMap.has(c) && (posMap.get(c).y - minY) / H > d.yRel + 0.03)) ||
          headCands[0];
        if (pickedHead) {
          this.headBone = pickedHead.bone;
          if (!this.neckBone && pickedHead.bone.parent && pickedHead.bone.parent.isBone && posMap.has(pickedHead.bone.parent)) {
            const ny = (posMap.get(pickedHead.bone.parent).y - minY) / H;
            if (ny >= 0.70 && ny <= 0.88) this.neckBone = pickedHead.bone.parent;
          }
        }
      }

      if (!this.spineBone) {
        const spineCands = centerBones.filter((d) => d.yRel >= 0.56 && d.yRel <= 0.74);
        spineCands.sort((a, b) => Math.abs(a.yRel - 0.64) - Math.abs(b.yRel - 0.64));
        if (spineCands[0]) this.spineBone = spineCands[0].bone;
      }
    }

    // 2. Left & Right UpperArm -> Forearm -> Hand chains (horizontal lateral bones in chest band)
    if (needArms) {
      const subtreeCache = new Map();
      const countBoneSubtree = (node) => {
        if (subtreeCache.has(node)) return subtreeCache.get(node);
        let total = 1;
        for (const c of node.children || []) {
          if (c && c.isBone && !EXCLUDE_JOINT_RE.test(c.name || '')) {
            total += countBoneSubtree(c);
          }
        }
        subtreeCache.set(node, total);
        return total;
      };

      const findArmChain = (sideSign) => {
        const cands = [];
        for (const d of boneData) {
          const yRel = (d.pos.y - minY) / H;
          if (yRel < 0.62 || yRel > 0.88) continue;
          const lat = latOf(d.pos);
          if (lat * sideSign < H * 0.04 || lat * sideSign > H * 0.28) continue;
          // Prefer the true forearm branch (longest horizontal bone AND deep hand/finger subtree),
          // avoiding 2-bone roll/twist helpers sitting at the same origin (Jasmine, Snow White)!
          const bestChild = d.bone.children
            .filter((c) => c.isBone && posMap.has(c))
            .map((c) => {
              const cp = posMap.get(c);
              const dLat = (latOf(cp) - lat) * sideSign;
              const dY = Math.abs(cp.y - d.pos.y);
              const desc = countBoneSubtree(c);
              return { node: c, dLat, dY, desc };
            })
            .filter((c) => c.dLat > H * 0.045 && c.dY < c.dLat * 1.35)
            .sort((a, b) => {
              const aHasHand = a.desc >= 8 ? 1 : 0;
              const bHasHand = b.desc >= 8 ? 1 : 0;
              if (aHasHand !== bHasHand) return bHasHand - aHasHand;
              if (Math.abs(b.desc - a.desc) >= 6) return b.desc - a.desc;
              return b.dLat - a.dLat;
            })[0];
          if (bestChild) {
            cands.push({
              upper: d.bone,
              forearm: bestChild.node,
              absLat: Math.abs(lat),
              yRel,
              desc: bestChild.desc,
              dLat: bestChild.dLat,
            });
          }
        }
        // Prefer chains with real hand/finger subtrees, then innermost shoulder socket
        cands.sort((a, b) => {
          const aHasHand = a.desc >= 8 ? 1 : 0;
          const bHasHand = b.desc >= 8 ? 1 : 0;
          if (aHasHand !== bHasHand) return bHasHand - aHasHand;
          return a.absLat - b.absLat;
        });
        return cands[0] || null;
      };

      const pickHandChild = (forearm) => {
        if (!forearm) return null;
        return forearm.children
          .filter((c) => c.isBone && posMap.has(c))
          .sort((a, b) => countBoneSubtree(b) - countBoneSubtree(a))[0] || null;
      };

      const leftChain = findArmChain(1);
      const rightChain = findArmChain(-1);
      if (leftChain && !this.armBones.includes(leftChain.upper)) {
        this.armBones.push(leftChain.upper);
        this.boneSideMap.set(leftChain.upper, 1);
        if (!this.forearmBones.includes(leftChain.forearm)) {
          this.forearmBones.push(leftChain.forearm);
          this.boneSideMap.set(leftChain.forearm, 1);
        }
        const hand = pickHandChild(leftChain.forearm);
        if (hand && !this.handBones.includes(hand)) {
          this.handBones.push(hand);
          this.boneSideMap.set(hand, 1);
        }
      }
      if (rightChain && !this.armBones.includes(rightChain.upper)) {
        this.armBones.push(rightChain.upper);
        this.boneSideMap.set(rightChain.upper, -1);
        if (!this.forearmBones.includes(rightChain.forearm)) {
          this.forearmBones.push(rightChain.forearm);
          this.boneSideMap.set(rightChain.forearm, -1);
        }
        const hand = pickHandChild(rightChain.forearm);
        if (hand && !this.handBones.includes(hand)) {
          this.handBones.push(hand);
          this.boneSideMap.set(hand, -1);
        }
      }
    }

    // 3. Legs for seated poses on unnamed princess skeletons
    if (needLegs) {
      const findLeg = (sideSign) => {
        const cands = [];
        for (const d of boneData) {
          const yRel = (d.pos.y - minY) / H;
          if (yRel < 0.36 || yRel > 0.56) continue;
          const lat = latOf(d.pos);
          if (lat * sideSign < H * 0.02 || lat * sideSign > H * 0.16) continue;
          const kneeChild = d.bone.children
            .filter((c) => c.isBone && posMap.has(c))
            .map((c) => {
              const cp = posMap.get(c);
              return { node: c, dy: d.pos.y - cp.y, dLat: Math.abs(latOf(cp) - lat) };
            })
            .filter((c) => c.dy > H * 0.08 && c.dLat < H * 0.08)
            .sort((a, b) => b.dy - a.dy)[0];
          if (kneeChild) cands.push({ thigh: d.bone, knee: kneeChild.node, dy: kneeChild.dy });
        }
        cands.sort((a, b) => b.dy - a.dy);
        return cands[0] || null;
      };
      const ll = findLeg(1);
      const rl = findLeg(-1);
      if (ll && rl) {
        this.thighBones = [ll.thigh, rl.thigh];
        this.kneeBones = [ll.knee, rl.knee];
      }
    }

    // 4. Horizontal side-hair lock chains on unnamed princess skeletons (e.g., Aurora joint155/joint163)
    if (this.hairBones.length === 0 && this.headBone && this.meta.kind === 'princess') {
      const skipSet = new Set([...this.armBones, ...this.forearmBones, ...this.handBones]);
      const addSubtree = (rootBone) => {
        if (!rootBone || skipSet.has(rootBone)) return;
        skipSet.add(rootBone);
        for (const c of rootBone.children || []) {
          if (c && c.isBone) addSubtree(c);
        }
      };
      // Exclude arm ancestors (clavicles/shoulders/chest), arm subtrees, and co-located bicep helpers.
      for (const arm of this.armBones) {
        let pNode = arm.parent;
        while (pNode && pNode.isBone) {
          if (pNode !== this.headBone) skipSet.add(pNode);
          pNode = pNode.parent;
        }
        addSubtree(arm);
        if (arm.parent) {
          for (const sib of arm.parent.children || []) {
            if (!sib || sib === arm || !sib.isBone) continue;
            if (/leg|thigh|hip|spine|head|neck|skirt|dress/i.test(sib.name || '')) continue;
            if (sib.position.distanceTo(arm.position) <= 0.08) addSubtree(sib);
          }
        }
      }
      const pParent = new THREE.Vector3();
      const pChild = new THREE.Vector3();
      const dir = new THREE.Vector3();
      const collectChain = (node, out = []) => {
        if (!node || !node.isBone || skipSet.has(node)) return out;
        out.push(node);
        const kids = (node.children || []).filter((c) => c.isBone && !skipSet.has(c) && !EXCLUDE_JOINT_RE.test(c.name || ''));
        if (kids.length === 1) collectChain(kids[0], out);
        return out;
      };
      const walkHead = (node, isStart = false) => {
        if (!node || !node.isBone || (!isStart && skipSet.has(node))) return;
        const kids = (node.children || []).filter((c) => c.isBone && !skipSet.has(c) && !EXCLUDE_JOINT_RE.test(c.name || ''));
        for (const kid of kids) {
          if (!posMap.has(kid)) continue;
          const yRel = (posMap.get(kid).y - minY) / H;
          const absLat = Math.abs(latOf(posMap.get(kid)));
          const grandKid = (kid.children || []).find((c) => c.isBone && !skipSet.has(c) && posMap.has(c));
          if (grandKid && yRel >= 0.78 && absLat < H * 0.25) {
            kid.getWorldPosition(pParent);
            grandKid.getWorldPosition(pChild);
            dir.subVectors(pChild, pParent);
            if (dir.lengthSq() > 1e-6) {
              dir.normalize();
              const downness = dir.dot(this._worldDown);
              const chain = collectChain(kid, []);
              // Any multi-bone chain sticking straight out sideways from the head (not hanging down)
              if (chain.length >= 3 && downness < 0.35) {
                chain.forEach((b) => {
                  this._captureRest(b);
                  if (!this.hairBones.includes(b)) this.hairBones.push(b);
                });
                continue;
              }
            }
          }
          walkHead(kid);
        }
      };
      walkHead(this.headBone, true);
    }

    this.hasUpperArms = this.armBones.length > 0;
    this.isRiggedForSeating = this.thighBones.length >= 2 && this.kneeBones.length >= 2;
  }

  _classifyArmSides(target) {
    if (!target || !this.THREE || this.armBones.length === 0) return;
    this.root.updateMatrixWorld(true);
    const rootPos = new this.THREE.Vector3();
    this.root.getWorldPosition(rootPos);
    const rootWQ = new this.THREE.Quaternion();
    this.root.getWorldQuaternion(rootWQ);
    const actorFwd = new this.THREE.Vector3(0, 0, 1).applyQuaternion(rootWQ);
    actorFwd.y = 0;
    if (actorFwd.lengthSq() < 1e-5) actorFwd.set(0, 0, 1);
    actorFwd.normalize();
    const charLeft = new this.THREE.Vector3().crossVectors(this._worldUp, actorFwd).normalize();

    const p = new this.THREE.Vector3();
    const getSide = (bone) => {
      if (this.boneSideMap.has(bone)) return this.boneSideMap.get(bone);
      const n = (bone.name || '').toLowerCase();
      if (/left|_l_|_l\b|\.l\b|^l(?:upper|fore)?arm/.test(n)) return 1;
      if (/right|_r_|_r\b|\.r\b|^r(?:upper|fore)?arm/.test(n)) return -1;
      bone.getWorldPosition(p);
      const lat = (p.x - rootPos.x) * charLeft.x + (p.z - rootPos.z) * charLeft.z;
      return lat >= 0 ? 1 : -1;
    };

    this.armBones.forEach((b) => {
      const side = getSide(b);
      this.boneSideMap.set(b, side);
      if (side > 0 && !this.leftUpperArm) this.leftUpperArm = b;
      else if (side < 0 && !this.rightUpperArm) this.rightUpperArm = b;
    });

    this.forearmBones.forEach((b) => {
      const side = getSide(b);
      this.boneSideMap.set(b, side);
      if (side > 0 && !this.leftForearm) this.leftForearm = b;
      else if (side < 0 && !this.rightForearm) this.rightForearm = b;
    });

    this.handBones.forEach((b) => {
      const side = getSide(b);
      this.boneSideMap.set(b, side);
      if (side > 0 && !this.leftHand) this.leftHand = b;
      else if (side < 0 && !this.rightHand) this.rightHand = b;
    });

    // If upperArm matched but forearm was named oddly, derive forearm from child bone
    const ensureForearm = (upper, key) => {
      if (!upper || this[key]) return;
      const child =
        upper.children.find((c) => FOREARM_RE.test(c.name || '')) ||
        upper.children.find((c) => c.isBone && !/twist/i.test(c.name || '')) ||
        null;
      if (child) {
        this._captureRest(child);
        this[key] = child;
        if (!this.forearmBones.includes(child)) this.forearmBones.push(child);
        this.boneSideMap.set(child, this.boneSideMap.get(upper) || 1);
      }
    };
    ensureForearm(this.leftUpperArm, 'leftForearm');
    ensureForearm(this.rightUpperArm, 'rightForearm');
    this.hasUpperArms = Boolean(this.leftUpperArm || this.rightUpperArm);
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
      this.seatDropY = Math.max(0, Math.min(height * 0.44, avgThighRelY - 0.08 * (this.baseScale?.y || 1)));
    } else if (this.meta.kind === 'princess') {
      this.seatDropY = height * 0.16;
    } else {
      this.seatDropY = 0;
    }
  }

  setPose(pose = 'standing') {
    const next = pose === 'seated' ? 'seated' : 'standing';
    if (this.pose === next) return;
    this.pose = next;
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
    if (this.pose === 'seated') {
      this.triggerBounce(0.55);
      this.triggerWave(0.8);
      return;
    }
    this.twirlDur = Math.max(0.2, duration);
    this.twirlTimer = Math.max(this.twirlTimer, duration);
    this.bounceTimer = Math.max(this.bounceTimer, 0.55);
    this.squash = 0.14;
  }

  triggerBounce(duration = 0.52) {
    this.wakeUp();
    this.bounceTimer = Math.max(this.bounceTimer, duration);
    this.squash = 0.12;
  }

  triggerWave(duration = 1.15) {
    this.waveTimer = Math.max(this.waveTimer, duration);
    this.bounceTimer = Math.max(this.bounceTimer, 0.48);
    if (this.meta.kind === 'princess') {
      this.triggerIdleAction('wave', Math.max(1.3, duration));
    }
    const waveClip = this.clips.find(
      (c) => /wave|greet|hello|happy|cheer|joy/i.test(c.name || '') && !BATTLE_OR_NON_IDLE_RE.test(c.name || '')
    );
    if (waveClip && this.mixer) {
      this._playClipTemp(waveClip, duration);
    }
  }

  triggerEat(duration = 1.05) {
    this.wakeUp();
    this.eatTimer = Math.max(this.eatTimer, duration);
    this.bounceTimer = Math.max(this.bounceTimer, 0.85);
    this.squash = 0.11;
  }

  triggerDance(duration = 1.65) {
    this.wakeUp();
    this.danceTimer = Math.max(this.danceTimer, duration);
  }

  triggerGroom(duration = 0.72) {
    this.wakeUp();
    this.groomTimer = Math.max(this.groomTimer, duration);
    this.squash = Math.max(this.squash, 0.08);
  }

  setSleeping(sleeping, duration = 0) {
    const next = Boolean(sleeping);
    this.isSleeping = next;
    this.sleepTimer = next && duration > 0 ? duration : 0;
    if (next) {
      this.activeIdleAction = null;
      this.idleActionTimer = 0;
      this.bounceTimer = 0;
      this.danceTimer = 0;
      this.eatTimer = 0;
      this.groomTimer = 0;
    }
  }

  wakeUp() {
    if (!this.isSleeping && this.sleepTimer <= 0) return;
    this.isSleeping = false;
    this.sleepTimer = 0;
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
    parentWQ.invert().multiply(deltaWQ).multiply(boneWQ);
    bone.quaternion.copy(parentWQ);
    bone.updateMatrixWorld(true);
  }

  _aimBoneToward(bone, child, desiredWorldDir, blend = 1) {
    const THREE = this.THREE;
    if (!bone || !bone.parent || !child || !THREE || blend <= 0.001) return;
    bone.updateMatrixWorld(true);
    const pBone = this._tmpV2;
    const pChild = this._tmpV3;
    const curDir = this._tmpV4;
    bone.getWorldPosition(pBone);
    child.getWorldPosition(pChild);
    curDir.subVectors(pChild, pBone);
    if (curDir.lengthSq() < 1e-6) return;
    curDir.normalize();
    const targetDir = this._tmpV5.copy(desiredWorldDir);
    if (targetDir.lengthSq() < 1e-6) return;
    targetDir.normalize();

    const deltaWQ = this._tmpQ3.setFromUnitVectors(curDir, targetDir);
    if (blend < 0.999) {
      deltaWQ.slerp(this._idQuat, 1 - blend);
    }
    const parentWQ = this._tmpQ1;
    const boneWQ = this._tmpQ2;
    bone.parent.getWorldQuaternion(parentWQ);
    bone.getWorldQuaternion(boneWQ);
    parentWQ.invert().multiply(deltaWQ).multiply(boneWQ);
    bone.quaternion.copy(parentWQ);
    bone.updateMatrixWorld(true);
  }

  _applySeatedLegPose() {
    if (!this.isRiggedForSeating || !this.THREE) return;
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

    this.root.updateMatrixWorld(true);

    const actorFwd = this._tmpV1.set(0, 0, 1).applyQuaternion(
      this.root.getWorldQuaternion(this._tmpQ4)
    );
    actorFwd.y = 0;
    if (actorFwd.lengthSq() < 1e-5) actorFwd.set(0, 0, 1);
    actorFwd.normalize();

    const pBone = this._tmpV2;
    const pChild = this._tmpV3;
    const limbDir = this._tmpV4;

    // 1. Pitch thighs forward ~78°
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
      const axis = new this.THREE.Vector3().crossVectors(limbDir, actorFwd);
      if (axis.lengthSq() < 1e-5) {
        axis.crossVectors(new this.THREE.Vector3(0, -1, 0), actorFwd);
      }
      axis.normalize();
      this._applyWorldAxisRotation(thigh, axis, thighAngle);
    });

    // 2. Bend knees straight downward toward world-down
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
      const desiredDown = new this.THREE.Vector3(actorFwd.x * 0.1, -1, actorFwd.z * 0.1).normalize();
      const dot = Math.max(-1, Math.min(1, limbDir.dot(desiredDown)));
      const angle = Math.acos(dot);
      if (angle > 0.08) {
        const axis = new this.THREE.Vector3().crossVectors(limbDir, desiredDown);
        if (axis.lengthSq() > 1e-5) {
          axis.normalize();
          this._applyWorldAxisRotation(knee, axis, Math.min(angle, (105 * Math.PI) / 180));
        }
      }
    });

    // 3. Drape rigged skirt panels over bent thighs & knees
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
      bone.quaternion.copy(rest);
      bone.updateMatrixWorld(true);

      const child = bone.children.find((c) => c.isBone) || bone.children[0] || null;
      if (!child) return;

      bone.getWorldPosition(pBone);
      child.getWorldPosition(pChild);
      curDir.subVectors(pChild, pBone);
      if (curDir.lengthSq() < 1e-6) return;
      curDir.normalize();

      const downness = curDir.dot(down);
      if (downness < 0.92) {
        const pullWeight = downness < 0.35 ? 0.92 : downness < 0 ? 0.72 : 0.52 * (1 - downness);
        desiredDir.copy(curDir).lerp(down, pullWeight).normalize();

        const parentWQ = this._tmpQ1;
        const boneWQ = this._tmpQ2;
        const deltaWQ = this._tmpQ3;
        bone.parent.getWorldQuaternion(parentWQ);
        bone.getWorldQuaternion(boneWQ);
        deltaWQ.setFromUnitVectors(curDir, desiredDir);

        const targetLQ = parentWQ.invert().multiply(deltaWQ).multiply(boneWQ);
        let settled = this.hairSettledQuats.get(bone);
        if (!settled) {
          settled = targetLQ.clone();
          this.hairSettledQuats.set(bone, settled);
        } else {
          settled.slerp(targetLQ, damp);
        }
        bone.quaternion.copy(settled);
      } else {
        this.hairSettledQuats.set(bone, rest.clone());
      }

      // Slightly livelier hair sway when twirling hair!
      const twirlBoost = this.activeIdleAction === 'hair_twirl' ? 1.55 : 1.0;
      const swayAmp = Math.min(0.065, 0.032 * energy * twirlBoost);
      const swayZ = Math.sin(t * 2.3 * twirlBoost - idx * 0.55) * swayAmp;
      const swayX = Math.cos(t * 1.75 - idx * 0.45) * (swayAmp * 0.55);
      this._eulerScratch.set(swayX, 0, swayZ);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
      bone.updateMatrixWorld(true);
    });
  }

  _tickIdleAction(safeDt) {
    if (this.isSleeping || this.sleepBlend > 0.15) {
      this.activeIdleAction = null;
      return;
    }
    const busy = this.twirlTimer > 0 || this.eatTimer > 0 || this.danceTimer > 0 || this.groomTimer > 0;
    if (this.activeIdleAction) {
      this.idleActionTimer = Math.max(0, this.idleActionTimer - safeDt);
      if (this.idleActionTimer <= 0) {
        this.activeIdleAction = null;
        this.idleCooldown =
          this.meta.kind === 'princess' ? 1.4 + Math.random() * 2.4 : 1.2 + Math.random() * 2.2;
      }
      return;
    }
    if (busy) return;
    this.idleCooldown -= safeDt;
    if (this.idleCooldown <= 0) {
      const pool = this.meta.kind === 'princess' ? PRINCESS_IDLE_ACTIONS : ANIMAL_IDLE_ACTIONS;
      const pick = pickWeightedAction(pool, this.lastIdleAction);
      this.triggerIdleAction(pick.id, pick.dur);
    }
  }

  _getIdleState() {
    const act = this.activeIdleAction;
    if (!act || this.idleActionDur <= 0) return { act: null, p: 0, env: 0, side: 1 };
    const p = 1 - this.idleActionTimer / this.idleActionDur;
    const env = actionEnvelope(p, 0.18, 0.2);
    return { act, p, env, side: this.idleActionSide };
  }

  update(dt, elapsed) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const t = (elapsed + this.phase) * this.idleTempo;
    const hasActiveClip = Boolean(this.mixer && this.activeAction);
    if (this.mixer) {
      this.mixer.update(safeDt);
    }

    if (this.sleepTimer > 0) {
      this.sleepTimer = Math.max(0, this.sleepTimer - safeDt);
      if (this.sleepTimer === 0) this.isSleeping = false;
    }
    const targetSleep = this.isSleeping ? 1 : 0;
    this.sleepBlend += (targetSleep - this.sleepBlend) * Math.min(1, safeDt * 3.8);

    this._tickIdleAction(safeDt);
    const idle = this._getIdleState();

    this.squash *= Math.max(0, 1 - safeDt * 8.5);

    const seated = this.pose === 'seated';
    const isPrincess = this.meta.kind === 'princess';
    const isStaticActor = !hasActiveClip && !this.headBone && !this.hasUpperArms;

    let yOffset = this.floating && !seated ? Math.sin(t * 2.4) * 0.085 : 0;
    if (seated) yOffset -= this.seatDropY;

    let rotY = this.baseRotY;
    let rotZ = Math.sin(t * 1.38) * (this.meta.isLoadingPlaceholder ? 0.07 : isStaticActor ? (seated ? 0.025 : 0.04) : (seated ? 0.016 : 0.024));
    let rotX = 0;

    // Gentle warm breathing scale
    const breathAmp = isStaticActor ? 0.026 : 0.02;
    let sx = 1 + Math.sin(t * 2.15) * breathAmp + this.squash * 0.7;
    let sy = 1 - Math.sin(t * 2.15) * (breathAmp * 0.82) - this.squash;
    let sz = sx;

    // Whole-body choreography for idle actions (gives life to static meshes AND adds body follow-through to rigged ones!)
    if (isPrincess) {
      if (idle.act === 'look_around') {
        const scan = Math.sin(idle.p * Math.PI * 2) * idle.env;
        rotY += scan * (isStaticActor ? 0.28 : 0.09);
        rotZ += scan * 0.02;
      } else if (idle.act === 'smile') {
        rotZ += idle.side * idle.env * (isStaticActor ? 0.055 : 0.028);
        if (!seated) yOffset += idle.env * 0.02;
        sy += idle.env * 0.015;
      } else if (idle.act === 'laugh') {
        const giggle = Math.abs(Math.sin(idle.p * Math.PI * 7)) * idle.env;
        yOffset += giggle * (seated ? 0.028 : 0.048);
        rotX -= idle.env * (isStaticActor ? 0.08 : 0.045) + giggle * 0.03;
        sx += giggle * 0.018;
        sy -= giggle * 0.014;
        sz = sx;
      } else if (idle.act === 'hair_twirl') {
        rotZ += idle.env * 0.055;
        rotY += idle.env * 0.06;
      } else if (idle.act === 'wave') {
        rotZ += Math.sin(idle.p * Math.PI * 6) * idle.env * (isStaticActor ? 0.06 : 0.032);
        if (!seated) yOffset += idle.env * 0.018;
      } else if (idle.act === 'point') {
        rotY += idle.side * idle.env * (isStaticActor ? 0.16 : 0.08);
        rotX += idle.env * 0.03;
      } else if (idle.act === 'hip_rest') {
        rotZ -= idle.env * 0.045;
        rotY += idle.env * 0.07;
      } else if (idle.act === 'curtsy_bow') {
        if (!seated) yOffset -= idle.env * 0.085;
        rotX += idle.env * (isStaticActor ? 0.14 : 0.09);
        rotZ += idle.side * idle.env * 0.035;
        sy -= idle.env * 0.045;
        sx += idle.env * 0.035;
        sz = sx;
      } else if (idle.act === 'heart_hands') {
        const pulse = Math.abs(Math.sin(idle.p * Math.PI * 4)) * idle.env;
        yOffset += pulse * (seated ? 0.022 : 0.042);
        rotZ += Math.sin(idle.p * Math.PI * 3) * idle.env * 0.03;
      } else if (idle.act === 'dress_sway') {
        const sway = Math.sin(idle.p * Math.PI * 4) * idle.env;
        rotZ += sway * (seated ? 0.04 : 0.072);
        rotY += sway * 0.14;
        if (!seated) yOffset += Math.abs(sway) * 0.035;
      } else if (isStaticActor && !seated) {
        rotY += Math.sin(t * 0.78) * 0.06;
        yOffset += Math.max(0, Math.sin(t * 2.15)) * 0.016;
      }
    } else {
      // Cute Animal & Pokemon Idle Actions
      if (idle.act === 'stretch') {
        // Playful cat/dog forward stretch dip & elongation
        rotX += idle.env * (seated ? 0.14 : 0.28);
        sy -= idle.env * 0.09;
        sz += idle.env * 0.13;
        sx += idle.env * 0.04;
        if (!seated) yOffset -= idle.env * 0.025;
      } else if (idle.act === 'meow') {
        // Chin lifted upward calling out warmly + 2 cute happy chest bobs
        const call = Math.sin(idle.p * Math.PI * 2);
        rotX -= idle.env * (seated ? 0.16 : 0.24) + Math.max(0, call) * 0.06 * idle.env;
        yOffset += Math.max(0, Math.sin(idle.p * Math.PI * 3)) * idle.env * (seated ? 0.024 : 0.052);
        sy += idle.env * 0.05;
        sx += idle.env * 0.03;
        sz = sx;
      } else if (idle.act === 'dig') {
        // Forward crouch + brisk rhythmic paw-digging bounce
        const digCycle = Math.sin(idle.p * Math.PI * 10) * idle.env;
        rotX += idle.env * (seated ? 0.14 : 0.22) + digCycle * 0.045;
        rotZ += Math.cos(idle.p * Math.PI * 10) * idle.env * 0.05;
        if (!seated) yOffset += Math.abs(digCycle) * 0.028 - idle.env * 0.02;
      } else if (idle.act === 'sniff') {
        // Nose down + rapid cute side-to-side sniff sweeps
        rotX += idle.env * (seated ? 0.12 : 0.22);
        rotY += Math.sin(idle.p * Math.PI * 9) * idle.env * 0.16;
        rotZ += Math.sin(idle.p * Math.PI * 9) * idle.env * 0.04;
      } else if (idle.act === 'groom') {
        rotZ += idle.side * idle.env * 0.1;
        rotX += idle.env * 0.12 + Math.sin(idle.p * Math.PI * 7) * idle.env * 0.04;
      } else if (idle.act === 'tail_chase') {
        if (!seated) {
          rotY += Math.sin(idle.p * Math.PI * 2) * 1.1 * idle.env + Math.sin(idle.p * Math.PI * 6) * 0.18 * idle.env;
          yOffset += Math.abs(Math.sin(idle.p * Math.PI * 8)) * 0.04 * idle.env;
        } else {
          rotZ += Math.sin(idle.p * Math.PI * 8) * 0.08 * idle.env;
        }
      } else if (idle.act === 'head_tilt') {
        rotZ += idle.side * idle.env * (seated ? 0.12 : 0.19);
        rotY += idle.side * idle.env * 0.12;
      } else if (idle.act === 'shake_off') {
        const shake = Math.sin(idle.p * Math.PI * 14) * idle.env;
        rotZ += shake * 0.16;
        rotY += shake * 0.08;
        sx += Math.abs(shake) * 0.06;
        sy -= Math.abs(shake) * 0.03;
        sz = sx;
      } else if (idle.act === 'play_bow') {
        const bounce = Math.abs(Math.sin(idle.p * Math.PI * 3));
        rotX += idle.env * 0.24;
        if (!seated) yOffset += (idle.p > 0.72 ? Math.sin(((idle.p - 0.72) / 0.28) * Math.PI) * 0.12 : bounce * 0.025);
        sy -= idle.env * 0.05;
        sz += idle.env * 0.07;
      } else if (idle.act === 'happy_hop') {
        const hops = Math.abs(Math.sin(idle.p * Math.PI * 2));
        yOffset += hops * (seated ? 0.05 : 0.12) * idle.env;
        sy += (hops - 0.3) * 0.08 * idle.env;
        sx -= (hops - 0.3) * 0.05 * idle.env;
        sz = sx;
      }
    }

    // Explicit interactive celebration overrides
    if (this.twirlTimer > 0) {
      this.twirlTimer = Math.max(0, this.twirlTimer - safeDt);
      const p = 1 - this.twirlTimer / (this.twirlDur || 0.85);
      const eased = 1 - Math.pow(1 - Math.min(1, p), 3);
      rotY = this.baseRotY + eased * Math.PI * 2;
      yOffset += Math.sin(Math.min(1, p) * Math.PI) * 0.16;
    }
    if (this.bounceTimer > 0) {
      this.bounceTimer = Math.max(0, this.bounceTimer - safeDt);
      const bp = this.bounceTimer * 6.5;
      yOffset += Math.abs(Math.sin(bp)) * (seated ? 0.055 : 0.18) * Math.min(1, this.bounceTimer * 2);
    }
    if (this.eatTimer > 0) {
      this.eatTimer = Math.max(0, this.eatTimer - safeDt);
      rotX += Math.sin(this.eatTimer * 18) * (seated ? 0.1 : 0.14);
      yOffset += Math.abs(Math.sin(this.eatTimer * 12)) * (seated ? 0.035 : 0.08);
    }
    if (this.danceTimer > 0) {
      this.danceTimer = Math.max(0, this.danceTimer - safeDt);
      const fade = Math.min(1, this.danceTimer * 1.4);
      rotZ += Math.sin(t * 10.5) * (seated ? 0.075 : 0.12) * fade;
      yOffset += Math.abs(Math.sin(t * 9.0)) * (seated ? 0.045 : 0.14) * fade;
    }
    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - safeDt);
      rotZ += Math.sin(t * 9.5) * (seated ? 0.04 : 0.068);
    }
    if (this.groomTimer > 0) {
      this.groomTimer = Math.max(0, this.groomTimer - safeDt);
      const gf = Math.min(1, this.groomTimer * 2.6);
      // Soft happy purr/wiggle when brushed (distinct from big bounce/dance!)
      rotZ += Math.sin(t * 14.5) * 0.14 * gf;
      rotY += Math.cos(t * 7.5) * 0.12 * gf;
      sx += 0.055 * gf;
      sy -= 0.04 * gf;
      sz = sx;
    }
    if (this.sleepBlend > 0.005) {
      const sb = this.sleepBlend;
      const slowBreath = Math.sin(elapsed * 1.65 + this.phase);
      // Cozy curled nap posture: lowered low onto bed/ground, tilted sweetly on side, slow deep breathing
      yOffset -= (this.floating ? this.floatHeight * 0.85 : 0.16) * sb;
      rotZ += (0.28 + slowBreath * 0.03) * sb;
      rotX += (0.34 + slowBreath * 0.035) * sb;
      rotY += Math.sin(elapsed * 0.55 + this.phase) * 0.04 * sb;
      sy *= 1 - (0.34 - slowBreath * 0.055) * sb;
      sx *= 1 + (0.14 + slowBreath * 0.035) * sb;
      sz *= 1 + (0.12 + slowBreath * 0.025) * sb;
    }

    this.root.position.y = this.baseY + (seated ? 0 : this.floatHeight) + yOffset;
    this.root.rotation.set(rotX, rotY, rotZ);
    this.root.scale.set(this.baseScale.x * sx, this.baseScale.y * sy, this.baseScale.z * sz);
    this.root.updateMatrixWorld(true);

    // 1. Always eliminate T-pose & drive rich arm/elbow/hand choreography on rigged actors!
    if (this.hasUpperArms && !hasActiveClip) {
      this._applyNaturalArmsAndGestures(t, seated, idle);
    }

    // 2. True seated leg pose solver (hips/thighs forward, knees straight down)
    if (seated) {
      this._applySeatedLegPose();
    }

    const energy =
      this.danceTimer > 0 || this.bounceTimer > 0 || idle.act === 'tail_chase' || idle.act === 'dig'
        ? 1.65
        : idle.act === 'happy_hop' || idle.act === 'play_bow'
          ? 1.35
          : 1.0;

    // 3. Spine / neck / head / jaw warm acting
    this._applyUpperBodyWarmth(t, seated, hasActiveClip, idle, energy);

    // 4. Gravity-pulled hair chains with gentle sway
    this._applyHairGravity(safeDt, t, energy);

    // 5. Ears: lively sway + perk/flick on meow, head_tilt, sniff
    const earTwitch =
      idle.act === 'head_tilt' || idle.act === 'sniff' || idle.act === 'shake_off'
        ? Math.sin(t * 24) * 0.18 * idle.env
        : idle.act === 'meow'
          ? -0.14 * idle.env
          : 0;
    this.earBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      if (!(hasActiveClip && this.clipAnimatedNames.has(bone.name))) bone.quaternion.copy(rest);
      const sway = Math.sin(t * 3.1 - idx * 0.5) * 0.08 * energy + earTwitch * (idx % 2 === 0 ? 1 : -0.85);
      this._eulerScratch.set(0, 0, sway);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
    });

    // 6. Tails / ribbons / skirt panels (never drifts!)
    const tailLift = idle.act === 'stretch' || idle.act === 'play_bow' ? -0.35 * idle.env : 0;
    this.tailBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      if (!(hasActiveClip && this.clipAnimatedNames.has(bone.name))) bone.quaternion.copy(rest);
      const isDressPanel = /elsa_rig:tail|tail\d_joint/i.test(bone.name || '');
      const amp = isDressPanel ? 0.024 : 0.22;
      const freq = isDressPanel ? 1.65 : idle.act === 'tail_chase' ? 11.5 : 5.2;
      const sway = Math.sin(t * freq * energy - idx * 0.55) * amp * energy;
      this._eulerScratch.set(isDressPanel ? 0 : tailLift, sway, 0);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
    });

    // 7. Wings / fins
    this.wingBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      if (!(hasActiveClip && this.clipAnimatedNames.has(bone.name))) bone.quaternion.copy(rest);
      const shimmer = 1 + Math.max(0, Math.sin(t * 0.9)) * 0.35;
      const flap = Math.sin(t * 6.8 * energy - idx * 0.4) * 0.16 * shimmer;
      this._eulerScratch.set(0, 0, flap);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      bone.quaternion.multiply(this._tmpQ4);
    });

    // 8. Equipped fairy-wing accessory pivots
    if (Array.isArray(this.meta._wingPivots) && this.meta._wingPivots.length > 0) {
      const wingFlap = Math.sin(t * 5.2 * energy) * 0.16 * energy;
      this.meta._wingPivots.forEach((wp) => {
        if (wp?.node) {
          wp.node.rotation.y = wp.restY + wp.side * wingFlap;
        }
      });
    }
  }

  _applyUpperBodyWarmth(t, seated, hasActiveClip, idle, energy) {
    if (!this.THREE) return;
    const isPrincess = this.meta.kind === 'princess';

    let spX = Math.sin(t * 2.05) * (seated ? 0.022 : 0.03);
    let spY = Math.sin(t * 0.8) * 0.022;
    let spZ = Math.sin(t * 1.15 + 0.6) * (seated ? 0.016 : 0.024);

    let hdX = Math.sin(t * 1.9 + 0.2) * 0.028;
    let hdY = Math.sin(t * 0.78 + 0.9) * 0.07;
    let hdZ = Math.sin(t * 1.1 + 1.5) * 0.045;
    let jawOpen = 0;

    if (isPrincess) {
      if (idle.act === 'look_around') {
        hdY += Math.sin(idle.p * Math.PI * 2) * 0.36 * idle.env;
        spY += Math.sin(idle.p * Math.PI * 2) * 0.11 * idle.env;
        hdZ += Math.sin(idle.p * Math.PI * 2) * 0.06 * idle.env;
      } else if (idle.act === 'smile') {
        hdZ += idle.side * 0.14 * idle.env;
        hdX -= 0.04 * idle.env;
        spX -= 0.035 * idle.env;
        jawOpen = 0.06 * idle.env;
      } else if (idle.act === 'laugh') {
        const g = Math.abs(Math.sin(idle.p * Math.PI * 7)) * idle.env;
        hdX -= 0.14 * idle.env + g * 0.08;
        spX -= 0.05 * idle.env + g * 0.04;
        hdZ += Math.sin(idle.p * Math.PI * 5) * 0.08 * idle.env;
        jawOpen = 0.18 * g;
      } else if (idle.act === 'hair_twirl') {
        hdZ -= 0.18 * idle.env; // lean head sweetly toward right hand twirling hair
        hdY -= 0.12 * idle.env;
        hdX += 0.05 * idle.env;
      } else if (idle.act === 'wave') {
        hdZ += 0.11 * idle.env;
        hdX -= 0.04 * idle.env;
        jawOpen = 0.07 * idle.env;
      } else if (idle.act === 'point') {
        hdY -= 0.24 * idle.env; // look toward pointing right arm!
        spY -= 0.1 * idle.env;
        hdX -= 0.06 * idle.env;
      } else if (idle.act === 'hip_rest') {
        spZ -= 0.06 * idle.env;
        hdZ += 0.12 * idle.env;
        hdY += 0.12 * idle.env;
      } else if (idle.act === 'curtsy_bow') {
        spX += 0.12 * idle.env;
        hdX += 0.1 * idle.env;
      } else if (idle.act === 'heart_hands') {
        hdZ += Math.sin(idle.p * Math.PI * 3) * 0.1 * idle.env;
        jawOpen = 0.06 * idle.env;
      } else if (idle.act === 'dress_sway') {
        spZ += Math.sin(idle.p * Math.PI * 4) * 0.06 * idle.env;
        hdZ -= Math.sin(idle.p * Math.PI * 4) * 0.08 * idle.env;
      }
    } else {
      // Animal head/jaw cues
      if (idle.act === 'meow') {
        hdX -= 0.28 * idle.env;
        jawOpen = Math.max(0, Math.sin(idle.p * Math.PI * 2.5)) * 0.24 * idle.env;
      } else if (idle.act === 'stretch') {
        spX += 0.22 * idle.env;
        hdX -= 0.12 * idle.env;
      } else if (idle.act === 'sniff') {
        hdX += 0.22 * idle.env;
        hdY += Math.sin(idle.p * Math.PI * 10) * 0.22 * idle.env;
      } else if (idle.act === 'head_tilt') {
        hdZ += idle.side * 0.28 * idle.env;
      } else if (idle.act === 'dig') {
        hdX += 0.18 * idle.env;
        spX += 0.12 * idle.env;
      }
    }

    if (this.eatTimer > 0) {
      hdX += Math.sin(t * 14) * 0.08;
      jawOpen = Math.max(jawOpen, Math.abs(Math.sin(t * 12)) * 0.16);
    }
    if (this.sleepBlend > 0.01) {
      const sb = this.sleepBlend;
      spX += 0.24 * sb;
      hdX += (0.42 + Math.sin(t * 1.1) * 0.05) * sb;
      hdZ += 0.22 * sb;
      jawOpen *= 1 - sb;
    }

    if (this.spineBone) {
      const driven = hasActiveClip && this.clipAnimatedNames.has(this.spineBone.name);
      const rest = this.restQuats.get(this.spineBone);
      if (rest && !driven) this.spineBone.quaternion.copy(rest);
      const sc = driven ? 0.5 : 1.0;
      this._eulerScratch.set(spX * sc, spY * sc, spZ * sc);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      this.spineBone.quaternion.multiply(this._tmpQ4);
    }
    if (this.neckBone) {
      const driven = hasActiveClip && this.clipAnimatedNames.has(this.neckBone.name);
      const rest = this.restQuats.get(this.neckBone);
      if (rest && !driven) this.neckBone.quaternion.copy(rest);
      const sc = driven ? 0.45 : 0.42;
      this._eulerScratch.set(hdX * sc, hdY * sc, hdZ * sc);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      this.neckBone.quaternion.multiply(this._tmpQ4);
    }
    if (this.headBone) {
      const driven = hasActiveClip && this.clipAnimatedNames.has(this.headBone.name);
      const rest = this.restQuats.get(this.headBone);
      if (rest && !driven) this.headBone.quaternion.copy(rest);
      const sc = driven ? 0.55 : 0.88;
      this._eulerScratch.set(hdX * sc, hdY * sc * Math.min(1.2, energy), hdZ * sc);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      this.headBone.quaternion.multiply(this._tmpQ4);
    }
    if (this.jawBone && jawOpen > 0.001) {
      const driven = hasActiveClip && this.clipAnimatedNames.has(this.jawBone.name);
      const rest = this.restQuats.get(this.jawBone);
      if (rest && !driven) this.jawBone.quaternion.copy(rest);
      this._eulerScratch.set(jawOpen, 0, 0);
      this._tmpQ4.setFromEuler(this._eulerScratch);
      this.jawBone.quaternion.multiply(this._tmpQ4);
    }
  }

  /* World-space arm + forearm pose engine: guarantees natural arms near sides (NO T-pose!) and lifelike gestures. */
  _applyNaturalArmsAndGestures(t, seated, idle) {
    const THREE = this.THREE;
    if (!THREE) return;
    this.root.updateMatrixWorld(true);

    const rootWQ = this._tmpQ4;
    this.root.getWorldQuaternion(rootWQ);
    const actorFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rootWQ);
    actorFwd.y = 0;
    if (actorFwd.lengthSq() < 1e-5) actorFwd.set(0, 0, 1);
    actorFwd.normalize();
    const charLeft = new THREE.Vector3().crossVectors(this._worldUp, actorFwd).normalize();

    const breathZ = Math.sin(t * 1.95) * 0.025;
    const breathFwd = Math.sin(t * 1.45) * 0.02;
    const isTiana = String(this.meta.id || '').toLowerCase() === 'tiana';
    const sideBaseOut = isTiana
      ? (seated ? 0.32 : 0.38)
      : this.isWideGown
        ? (seated ? 0.28 : 0.31)
        : (seated ? 0.19 : 0.14);

    const composeDir = (sideSign, outAmt, upAmt, fwdAmt) =>
      this._tmpV6
        .set(0, 0, 0)
        .addScaledVector(charLeft, sideSign * outAmt)
        .addScaledVector(this._worldUp, upAmt)
        .addScaledVector(actorFwd, fwdAmt)
        .normalize()
        .clone();

    const poseArm = (upper, forearm, sideSign) => {
      if (!upper) return;
      const uRest = this.restQuats.get(upper);
      if (uRest) upper.quaternion.copy(uRest);
      if (forearm && this.restQuats.has(forearm)) {
        forearm.quaternion.copy(this.restQuats.get(forearm));
      }

      const upperChild =
        forearm ||
        upper.children.find((c) => FOREARM_RE.test(c.name || '')) ||
        upper.children.find((c) => c.isBone && !/twist/i.test(c.name || '')) ||
        null;
      if (!upperChild) return;

      const isRight = sideSign < 0;
      const isLeft = sideSign > 0;
      const isPrincess = this.meta.kind === 'princess';

      // Default natural relaxed posture: arms closely near sides with soft curved elbow forward!
      let uDir = composeDir(
        sideSign,
        sideBaseOut + (isRight ? breathZ : -breathZ),
        -0.96,
        (seated ? 0.14 : 0.08) + breathFwd * sideSign
      );
      let fDir = composeDir(
        sideSign,
        (isTiana ? 0.24 : this.isWideGown ? 0.16 : 0.05) + (isRight ? breathZ * 0.5 : -breathZ * 0.5),
        seated ? -0.66 : -0.84,
        seated ? 0.72 : 0.42
      );

      // Blend choreographed princess idle gestures smoothly with cosine envelope!
      const env = idle.env;
      if (this.twirlTimer > 0 && isPrincess && !seated) {
        // Graceful raised ballerina arms during a ballroom/interactive twirl
        uDir = composeDir(sideSign, 0.42, 0.86, 0.24);
        fDir = composeDir(sideSign, -0.22, 0.96, 0.18);
      } else if (this.waveTimer > 0 && isRight) {
        uDir = composeDir(sideSign, 0.78, 0.42, 0.25);
        fDir = composeDir(sideSign, 0.28 + Math.sin(t * 12) * 0.28, 0.92, 0.28);
      } else if (this.holdingWand && isRight) {
        uDir = composeDir(sideSign, 0.42, -0.52, 0.58);
        fDir = composeDir(sideSign, 0.16, 0.28, 0.92);
      } else if (this.ballroomDance && !seated) {
        const style = this.ballroomDance.style;
        if (style === 'disco_bounce') {
          const pump = Math.sin(t * 6.8 + (isRight ? Math.PI : 0));
          uDir = composeDir(sideSign, 0.62 + pump * 0.18, 0.12 + pump * 0.68, 0.34);
          fDir = composeDir(sideSign, 0.25 + pump * 0.14, 0.45 + pump * 0.52, 0.45);
        } else if (style === 'royal_waltz') {
          const waltz = Math.sin(t * 2.5);
          if (isLeft) {
            uDir = composeDir(sideSign, 0.72, -0.1 + waltz * 0.08, 0.46);
            fDir = composeDir(sideSign, 0.18, 0.38, 0.82);
          } else {
            uDir = composeDir(sideSign, 0.62, -0.25 - waltz * 0.06, 0.56);
            fDir = composeDir(sideSign, -0.22, 0.16, 0.86);
          }
        } else if (style === 'quirky_shuffle') {
          const wiggle = Math.sin(t * 8.4 + (isRight ? 1.4 : 0));
          uDir = composeDir(sideSign, 0.86, -0.22 + wiggle * 0.28, 0.28);
          fDir = composeDir(sideSign, -0.45 + wiggle * 0.22, 0.2 + wiggle * 0.42, 0.72);
        } else {
          // slow_sway: gentle relaxed sway close to sides
          const sway = Math.sin(t * 1.9 + (isRight ? 0.5 : 0));
          uDir = composeDir(sideSign, sideBaseOut + 0.08, -0.88 + sway * 0.06, 0.16);
          fDir = composeDir(sideSign, 0.18 + sway * 0.08, -0.58, 0.62);
        }
      } else if (isPrincess && idle.act && env > 0.01) {
        if (idle.act === 'wave' && isRight) {
          const wU = composeDir(sideSign, 0.76, 0.46, 0.24);
          const wF = composeDir(sideSign, 0.25 + Math.sin(idle.p * Math.PI * 10) * 0.34, 0.92, 0.26);
          uDir.lerp(wU, env).normalize();
          fDir.lerp(wF, env).normalize();
        } else if (idle.act === 'hair_twirl' && isRight) {
          // Right hand tucked beside right ear/cheek/hair strand (never crossing in front of face!)
          const twirlX = Math.cos(idle.p * Math.PI * 8) * 0.09;
          const twirlZ = Math.sin(idle.p * Math.PI * 8) * 0.09;
          const hU = composeDir(sideSign, 0.58, 0.16, 0.42);
          const hF = composeDir(sideSign, -0.44 + twirlX, 0.72 + twirlZ * 0.25, 0.08 + twirlZ);
          uDir.lerp(hU, env).normalize();
          fDir.lerp(hF, env).normalize();
        } else if (idle.act === 'point' && isRight) {
          // Point cheerfully forward & slightly outward/up
          const pU = composeDir(sideSign, 0.38, 0.18, 0.88);
          const pF = composeDir(sideSign, 0.26, 0.32, 0.92);
          uDir.lerp(pU, env).normalize();
          fDir.lerp(pF, env).normalize();
        } else if (idle.act === 'laugh') {
          const g = Math.abs(Math.sin(idle.p * Math.PI * 7));
          const lU = composeDir(sideSign, 0.36, -0.78, 0.46);
          const lF = composeDir(sideSign, -0.52, 0.48 + g * 0.18, 0.68);
          uDir.lerp(lU, env).normalize();
          fDir.lerp(lF, env).normalize();
        } else if (idle.act === 'heart_hands') {
          const cU = composeDir(sideSign, 0.34, -0.55, 0.66);
          const cF = composeDir(sideSign, -0.68, 0.52, 0.52);
          uDir.lerp(cU, env).normalize();
          fDir.lerp(cF, env).normalize();
        } else if (idle.act === 'hip_rest' && isLeft) {
          const rU = composeDir(sideSign, 0.68, -0.66, 0.1);
          const rF = composeDir(sideSign, -0.72, -0.38, 0.52);
          uDir.lerp(rU, env).normalize();
          fDir.lerp(rF, env).normalize();
        } else if (idle.act === 'curtsy_bow') {
          const dU = composeDir(sideSign, 0.58, -0.72, 0.18);
          const dF = composeDir(sideSign, 0.28, -0.62, 0.62);
          uDir.lerp(dU, env).normalize();
          fDir.lerp(dF, env).normalize();
        } else if (idle.act === 'dress_sway') {
          const sw = Math.sin(idle.p * Math.PI * 4);
          const sU = composeDir(sideSign, 0.44 + sw * sideSign * 0.08, -0.82, 0.18);
          const sF = composeDir(sideSign, 0.28, -0.55, 0.68);
          uDir.lerp(sU, env).normalize();
          fDir.lerp(sF, env).normalize();
        }
      } else if (!isPrincess && idle.act && env > 0.01) {
        // Cute animal/Pokemon front-paw gestures (digging, grooming, stretching!)
        if (idle.act === 'dig') {
          const phase = idle.p * Math.PI * 10 + (isRight ? Math.PI : 0);
          const dU = composeDir(sideSign, 0.28, -0.62 + Math.sin(phase) * 0.28, 0.65);
          const dF = composeDir(sideSign, 0.12, -0.82 + Math.cos(phase) * 0.25, 0.52);
          uDir.lerp(dU, env).normalize();
          fDir.lerp(dF, env).normalize();
        } else if (idle.act === 'groom' && isRight) {
          const swipe = Math.sin(idle.p * Math.PI * 6) * 0.2;
          const gU = composeDir(sideSign, 0.48, 0.12, 0.72);
          const gF = composeDir(sideSign, -0.45, 0.76 + swipe, 0.4);
          uDir.lerp(gU, env).normalize();
          fDir.lerp(gF, env).normalize();
        } else if (idle.act === 'stretch') {
          const sU = composeDir(sideSign, 0.22, -0.34, 0.9);
          uDir.lerp(sU, env).normalize();
        }
      }

      const restUpperWQ = this._tmpQ1.clone();
      upper.getWorldQuaternion(restUpperWQ);

      this._aimBoneToward(upper, upperChild, uDir, 1);

      // Rotate any co-located sibling bicep skin bones (e.g. Tiana's b_003F_086 / b_003D_062)
      // by the exact same world delta so upper-arm mesh stays cleanly attached!
      const helpers = isLeft ? this.leftUpperArmHelpers : this.rightUpperArmHelpers;
      if (helpers && helpers.length > 0) {
        const curUpperWQ = new THREE.Quaternion();
        upper.getWorldQuaternion(curUpperWQ);
        const deltaWQ = curUpperWQ.multiply(restUpperWQ.invert());
        const parentWQ = new THREE.Quaternion();
        const helperRestWQ = new THREE.Quaternion();
        for (const h of helpers) {
          const hRest = this.restQuats.get(h);
          if (!hRest || !h.parent) continue;
          h.quaternion.copy(hRest);
          h.updateMatrixWorld(true);
          h.parent.getWorldQuaternion(parentWQ);
          h.getWorldQuaternion(helperRestWQ);
          h.quaternion.copy(parentWQ).invert().multiply(deltaWQ).multiply(helperRestWQ);
          h.updateMatrixWorld(true);
        }
      }

      if (forearm) {
        const handChild =
          (isLeft ? this.leftHand : this.rightHand) ||
          forearm.children.find((c) => HAND_RE.test(c.name || '')) ||
          forearm.children.find((c) => c.isBone && !/twist/i.test(c.name || '')) ||
          null;
        if (handChild) {
          this._aimBoneToward(forearm, handChild, fDir, 1);
        }
      }
    };

    poseArm(this.leftUpperArm, this.leftForearm, 1);
    poseArm(this.rightUpperArm, this.rightForearm, -1);
  }

  /* Discover co-located sibling bicep/twist skin bones sharing the upper arm pivot (e.g., Tiana). */
  _collectUpperArmHelpers() {
    this.leftUpperArmHelpers = [];
    this.rightUpperArmHelpers = [];
    const findSiblings = (upper) => {
      if (!upper || !upper.parent) return [];
      const res = [];
      for (const sib of upper.parent.children) {
        if (!sib || sib === upper || !sib.isBone) continue;
        if (/leg|thigh|hip|clav|spine|head|neck|skirt|dress/i.test(sib.name || '')) continue;
        if (sib.position.distanceTo(upper.position) <= 0.08) {
          if (!this.restQuats.has(sib)) this.restQuats.set(sib, sib.quaternion.clone());
          res.push(sib);
        }
      }
      return res;
    };
    this.leftUpperArmHelpers = findSiblings(this.leftUpperArm);
    this.rightUpperArmHelpers = findSiblings(this.rightUpperArm);
  }

  /* Guarantee no clavicle, arm ancestor, upper-arm helper, or arm descendant is ever pulled by hair gravity. */
  _pruneArmBonesFromHair() {
    if (!this.hairBones || this.hairBones.length === 0) return;
    const forbidden = new Set([
      ...this.armBones,
      ...this.forearmBones,
      ...this.handBones,
      ...(this.leftUpperArmHelpers || []),
      ...(this.rightUpperArmHelpers || []),
    ]);
    const markSubtree = (node) => {
      if (!node || !node.isBone) return;
      forbidden.add(node);
      for (const c of node.children || []) {
        if (c && c.isBone) markSubtree(c);
      }
    };
    const armRoots = [
      ...this.armBones,
      ...(this.leftUpperArmHelpers || []),
      ...(this.rightUpperArmHelpers || []),
    ];
    for (const arm of armRoots) {
      markSubtree(arm);
      let pNode = arm.parent;
      while (pNode && pNode.isBone) {
        forbidden.add(pNode);
        pNode = pNode.parent;
      }
    }
    this.hairBones = this.hairBones.filter((b) => !forbidden.has(b));
  }

  dispose() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.root);
    }
    this.restQuats.clear();
    this.restPositions.clear();
    this.hairSettledQuats.clear();
    this.clipAnimatedNames.clear();
    this.boneSideMap.clear();
  }
}

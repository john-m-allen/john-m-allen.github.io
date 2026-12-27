/* Actor animation controller: AnimationMixer clips + rest-pose safe procedural secondary motion. */

export class ActorAnimator {
  constructor(rootGroup, meta = {}, THREE = window.THREE) {
    this.root = rootGroup;
    this.THREE = THREE;
    this.meta = meta;
    this.mixer = null;
    this.clips = meta.animations || [];
    this.activeAction = null;
    this.tailBones = [];
    this.earBones = [];
    this.wingBones = [];
    this.armBones = [];
    this.restQuats = new Map();
    this.baseScale = rootGroup.scale.clone();
    this.baseY = rootGroup.position.y;
    this.floating = Boolean(meta.floating);
    this.floatHeight = this.floating ? 0.58 : 0;

    // One-shot celebration / juice states
    this.phase = Math.random() * Math.PI * 2;
    this.twirlTimer = 0;
    this.bounceTimer = 0;
    this.waveTimer = 0;
    this.eatTimer = 0;
    this.danceTimer = 0;
    this.squash = 0;
    this.baseRotY = rootGroup.rotation.y;

    this._setupRig(meta.modelRoot || rootGroup);
  }

  _setupRig(target) {
    if (!target || !this.THREE) return;
    if (this.clips.length > 0 && this.THREE.AnimationMixer) {
      this.mixer = new this.THREE.AnimationMixer(target);
      const isBattleClip = (name = '') =>
        /impactrueno|thunder|attack|battle|fight|hit|hurt|faint|die|roar|bite|slash|strike|kick|punch|shoot|blast|beam|angry|furious/i.test(name);
      const gentleClips = this.clips.filter((c) => !isBattleClip(c.name));
      const idleClip =
        gentleClips.find((c) => /idle|stand|breath|wait|happy|calm|relax/i.test(c.name)) ||
        gentleClips[0] ||
        null;
      if (idleClip) {
        this.activeAction = this.mixer.clipAction(idleClip);
        this.activeAction.play();
      }
    }

    target.traverse((node) => {
      if (!node || !node.name) return;
      const n = node.name.toLowerCase();
      if (node.isBone || /tail|ear|wing|arm|hand/.test(n)) {
        if (!this.restQuats.has(node)) {
          this.restQuats.set(node, node.quaternion.clone());
        }
      }
      if (/tail|ribbon/.test(n) && (node.isBone || node.isObject3D)) {
        this.tailBones.push(node);
      } else if (/ear|hair/.test(n) && node.isBone) {
        this.earBones.push(node);
      } else if (/wing|fin/.test(n) && (node.isBone || node.isObject3D)) {
        this.wingBones.push(node);
      } else if (/(right|left).*(arm|hand)/i.test(n) && node.isBone) {
        this.armBones.push(node);
      }
    });
  }

  setBasePosition(x, y, z) {
    this.root.position.set(x, y, z);
    this.baseY = y;
  }

  setBaseRotationY(rad) {
    this.baseRotY = rad;
    if (this.twirlTimer <= 0) this.root.rotation.y = rad;
  }

  triggerTwirl(duration = 0.85) {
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
    const waveClip = this.clips.find((c) => /wave|greet|hello|happy|cheer|joy/i.test(c.name));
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

  update(dt, elapsed) {
    const t = elapsed + this.phase;
    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Damped squash-and-stretch recovery
    this.squash *= Math.max(0, 1 - dt * 9);

    let yOffset = this.floating ? Math.sin(t * 2.4) * 0.085 : 0;
    let rotY = this.baseRotY;
    let rotZ = Math.sin(t * 1.45) * (this.meta.isLoadingPlaceholder ? 0.07 : 0.018);
    let rotX = 0;

    // Gentle idle breathing scale
    let sx = 1 + Math.sin(t * 2.1) * 0.018 + this.squash * 0.7;
    let sy = 1 - Math.sin(t * 2.1) * 0.015 - this.squash;
    let sz = sx;

    // Twirl (Dress-Up spin)
    if (this.twirlTimer > 0) {
      this.twirlTimer = Math.max(0, this.twirlTimer - dt);
      const p = 1 - this.twirlTimer / 0.85;
      const eased = 1 - Math.pow(1 - Math.min(1, p), 3);
      rotY = this.baseRotY + eased * Math.PI * 2;
      yOffset += Math.sin(Math.min(1, p) * Math.PI) * 0.16;
    }

    // Happy bounce
    if (this.bounceTimer > 0) {
      this.bounceTimer = Math.max(0, this.bounceTimer - dt);
      const bp = this.bounceTimer * 6.5;
      yOffset += Math.abs(Math.sin(bp)) * 0.18 * Math.min(1, this.bounceTimer * 2);
    }

    // Tea-party eating/sipping nod
    if (this.eatTimer > 0) {
      this.eatTimer = Math.max(0, this.eatTimer - dt);
      rotX = Math.sin(this.eatTimer * 18) * 0.14;
      yOffset += Math.abs(Math.sin(this.eatTimer * 12)) * 0.08;
    }

    // Happy group dance wiggle
    if (this.danceTimer > 0) {
      this.danceTimer = Math.max(0, this.danceTimer - dt);
      const fade = Math.min(1, this.danceTimer * 1.4);
      rotZ += Math.sin(t * 10.5) * 0.12 * fade;
      yOffset += Math.abs(Math.sin(t * 9.0)) * 0.14 * fade;
    }

    // Wave sway
    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - dt);
      rotZ += Math.sin(t * 9.5) * 0.08;
    }

    // Reset upper arm bones relative to rest pose so static T-pose princesses look poised & graceful
    const hasArmClip = this.clips.length > 0;
    if (this.armBones.length > 0) {
      this.armBones.forEach((bone) => {
        const rest = this.restQuats.get(bone);
        if (!rest) return;
        const n = bone.name.toLowerCase();
        const isUpper = /upperarm|shoulder|arm(?!.*fore|.*lower)/.test(n) && !/forearm|lower|hand|finger|wrist/.test(n);
        if (!hasArmClip) {
          bone.quaternion.copy(rest);
        }
        if (isUpper && !hasArmClip) {
          const isLeft = /left|_l\b|\.l\b/.test(n);
          const isRight = /right|_r\b|\.r\b/.test(n);
          if (isLeft || isRight) {
            const sign = isLeft ? -1 : 1;
            if (isRight && this.waveTimer > 0) {
              bone.rotation.z += sign * (-0.95 + Math.sin(t * 14) * 0.28);
            } else {
              bone.rotation.z += sign * 1.05 + Math.sin(t * 1.9 + (isLeft ? 0 : 0.4)) * 0.04;
            }
          }
        }
      });
    }

    // Procedural secondary bone motion (applied AFTER mixer.update)
    const energy = this.danceTimer > 0 || this.bounceTimer > 0 ? 1.8 : 1.0;
    this.tailBones.forEach((bone, idx) => {
      const rest = this.restQuats.get(bone);
      if (!rest) return;
      const sway = Math.sin(t * 4.5 * energy - idx * 0.65) * 0.14 * energy;
      bone.rotation.y += sway * 0.12;
    });
    this.earBones.forEach((bone, idx) => {
      const sway = Math.sin(t * 3.6 - idx * 0.5) * 0.08 * energy;
      bone.rotation.z += sway * 0.12;
    });
    this.wingBones.forEach((bone, idx) => {
      const flap = Math.sin(t * 7.2 * energy - idx * 0.4) * 0.15;
      bone.rotation.z += flap * 0.16;
    });

    this.root.position.y = this.baseY + this.floatHeight + yOffset;
    this.root.rotation.set(rotX, rotY, rotZ);
    this.root.scale.set(this.baseScale.x * sx, this.baseScale.y * sy, this.baseScale.z * sz);
  }

  dispose() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.root);
    }
    this.restQuats.clear();
  }
}

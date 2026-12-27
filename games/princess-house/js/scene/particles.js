/* Pooled lightweight sparkle, star & heart confetti particles (zero GC allocations during render). */

function createHeartGeometry(THREE) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.06);
  s.bezierCurveTo(0.08, -0.01, 0.1, 0.06, 0.045, 0.085);
  s.bezierCurveTo(0.015, 0.098, 0, 0.072, 0, 0.055);
  s.bezierCurveTo(0, 0.072, -0.015, 0.098, -0.045, 0.085);
  s.bezierCurveTo(-0.1, 0.06, -0.08, -0.01, 0, -0.06);
  return new THREE.ShapeGeometry(s, 6);
}

export class ParticleSystem {
  constructor(scene, THREE, maxParticles = 72) {
    this.THREE = THREE;
    this.scene = scene;
    this.pool = [];
    this.group = new THREE.Group();
    this.group.name = 'particles_pool';
    scene.add(this.group);

    this.starGeo = new THREE.OctahedronGeometry(0.065, 0);
    this.heartGeo = createHeartGeometry(THREE);
    this.colors = ['#ff85b3', '#ffe066', '#9ce6ff', '#d4a6ff', '#9be8b0', '#ffba82'];
    this.materials = this.colors.map(
      (c) =>
        new THREE.MeshBasicMaterial({
          color: c,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
    );

    for (let i = 0; i < maxParticles; i++) {
      const isHeart = i % 3 === 0;
      const mat = this.materials[i % this.materials.length].clone();
      const mesh = new THREE.Mesh(isHeart ? this.heartGeo : this.starGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
        gravity: 1.5,
        baseScale: 1,
      });
    }
  }

  burst(origin, { count = 14, kind = 'sparkle', spread = 1.4, lift = 2.4 } = {}) {
    let spawned = 0;
    for (let i = 0; i < this.pool.length && spawned < count; i++) {
      const p = this.pool[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = kind === 'confetti' ? 1.5 + Math.random() * 0.6 : 0.75 + Math.random() * 0.45;
      p.gravity = kind === 'heart' ? -0.35 : kind === 'confetti' ? 2.1 : 1.05;
      p.baseScale = kind === 'heart' ? 1.1 + Math.random() * 0.55 : 0.75 + Math.random() * 0.65;
      const angle = (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.5;
      const radius = 0.25 + Math.random() * spread;
      p.vx = Math.cos(angle) * radius;
      p.vz = Math.sin(angle) * radius * 0.7;
      p.vy = lift * (0.65 + Math.random() * 0.6);
      p.spin = (Math.random() - 0.5) * 7.5;
      p.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.22,
        origin.y + (Math.random() - 0.5) * 0.16,
        origin.z + (Math.random() - 0.5) * 0.18
      );
      p.mesh.visible = true;
      p.mesh.scale.setScalar(p.baseScale);
      p.mat.opacity = 1;
      spawned += 1;
    }
  }

  update(dt) {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.z += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.6 * dt;
      const scale = p.baseScale * (t < 0.18 ? 0.5 + (t / 0.18) * 0.7 : 1.2 - (t - 0.18) * 0.95);
      p.mesh.scale.setScalar(Math.max(0.05, scale));
      p.mat.opacity = Math.max(0, 1 - t * t);
    }
  }

  dispose() {
    this.starGeo.dispose();
    this.heartGeo.dispose();
    this.materials.forEach((m) => m.dispose());
    this.pool.forEach((p) => p.mat.dispose());
    this.scene.remove(this.group);
  }
}

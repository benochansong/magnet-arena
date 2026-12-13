import * as T from 'three';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Cue } from '../CollisionSystem.ts';
import type { MetalObject } from '../MetalObject.ts';
import { weight } from './Impact.ts';
import { contact } from './Foundry.ts';
import type { Pipeline } from './Pipeline.ts';
export class Flux {
  density = 1;
  sparks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    900
  );
  dust = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: contact(),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    160
  );
  spin = new T.InstancedMesh(
    new T.RingGeometry(0.975, 1, 72).rotateX(-Math.PI / 2),
    this.sparks.material,
    40
  );
  pool = Array.from({ length: 460 }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    t: 0,
    life: 1,
    size: 0,
    color: 0,
    dust: false,
  }));
  cursor = 0;
  color = new T.Color();
  d = new T.Object3D();
  history = new WeakMap<MetalObject, T.Vector3>();
  constructor(p: Pipeline) {
    this.pipe = p;
    for (const m of [this.sparks, this.dust, this.spin]) {
      m.frustumCulled = false;
      m.count = 0;
      p.view.scene.add(m);
    }
  }
  pipe: Pipeline;
  reset() {
    for (const p of this.pool) p.t = 0;
    this.history = new WeakMap();
    this.cursor = 0;
  }
  cue(e: Cue) {
    if (
      ![
        'impact',
        'critical',
        'break',
        'destroy',
        'overdrive',
        'structure',
        'shot',
        'block',
        'perfect',
        'core',
        'counter',
        'pulse',
        'titan',
        'cascade',
        'cone',
        'full',
        'land',
        'hit',
      ].includes(e.type)
    )
      return;
    const w = weight(e),
      shatter =
        e.type === 'structure' || e.type === 'destroy' || e.type === 'break',
      cold =
        e.type === 'block' ||
        e.type === 'full' ||
        e.type === 'pulse' ||
        e.label === 'arc' ||
        e.type === 'titan';
    const c =
      e.type === 'perfect'
        ? 0xffdc56
        : cold
          ? 0x47eeff
          : e.type === 'core'
            ? 0xca65ff
            : 0xff7828;
    if (w >= 2 || e.type === 'shot') {
      const p = this.pipe;
      if (p.intensity <= 20 + w * 12) {
        p.intensity = 20 + w * 12;
        p.flash.position.set(e.x, e.y + 1, e.z);
        p.flash.color.setHex(c);
      }
    }
    const n = Math.round((3 + 4 * w + (shatter ? 9 : 0)) * this.density);
    for (let j = 0; j < n; j++) {
      const a = this.pool[this.cursor++ % this.pool.length],
        k = this.cursor * 2.39996,
        r = (1 + w) * (0.54 + Math.abs(Math.sin(k * 16)) * 1.76);
      a.p.set(e.x, e.y, e.z);
      a.v.set(
        (e.dx ?? 0) * 2 + Math.sin(k) * r,
        1 + Math.abs(Math.cos(k * 4)) * (w + 2),
        (e.dz ?? 0) * 2 + Math.cos(k) * r
      );
      a.dust = shatter && j % 3 === 0;
      a.life = a.t = a.dust ? 0.82 : 0.17 + (j % 8) * 0.043;
      a.color = a.dust ? 0xcbaf94 : j % 4 ? c : 0xfffddd;
      a.size = a.dust ? 0.9 : 0.026 + 0.009 * w;
    }
  }
  put(m: T.InstancedMesh, c: number, k: number) {
    if (m.count >= m.instanceMatrix.count) return;
    this.d.updateMatrix();
    m.setMatrixAt(m.count, this.d.matrix);
    m.setColorAt(m.count++, this.color.setHex(c).multiplyScalar(k));
  }
  draw(s: TrainingSession, dt: number) {
    const { d, sparks, dust, spin } = this,
      cam = this.pipe.view.camera.camera,
      t = s.time,
      p = s.player.body.position;
    sparks.count = dust.count = spin.count = 0;
    for (const a of this.pool) {
      if (a.t <= 0) continue;
      a.t = Math.max(0, a.t - dt);
      const u = a.t / a.life;
      a.v.y -= dt * (a.dust ? 4 : 14);
      a.p.addScaledVector(a.v, dt);
      d.position.copy(a.p);
      if (a.dust) {
        d.quaternion.copy(cam.quaternion);
        d.scale.setScalar(a.size * (1.55 - u));
        this.put(dust, a.color, u);
      } else {
        d.rotation.set(Math.atan2(a.v.z, a.v.y), 0, -Math.atan2(a.v.x, a.v.y));
        d.scale.set(a.size * u, a.size * (3 + 4 * u), a.size * u);
        this.put(sparks, a.color, u * 2);
      }
    }
    const circle = (
      x: number,
      y: number,
      z: number,
      r: number,
      c: number,
      power = 1
    ) => {
      d.rotation.set(0, 0, 0);
      d.position.set(x, y, z);
      d.scale.setScalar(r);
      this.put(spin, c, power);
    };
    for (const m of s.arena.metals) {
      const v = m.body.position;
      if (
        (m.lastAttacker && m.speed > 5) ||
        m.assembly ||
        m.state === 'ORBITING'
      ) {
        let prev = this.history.get(m);
        if (!prev) {
          prev = new T.Vector3().copy(v);
          this.history.set(m, prev);
        }
        const dx = v.x - prev.x,
          dy = v.y - prev.y,
          dz = v.z - prev.z,
          len = Math.hypot(dx, dy, dz);
        if (len > 0.008 && len < 4 && this.density) {
          d.position.set(v.x - dx * 0.5, v.y - dy * 0.5, v.z - dz * 0.5);
          d.rotation.set(-Math.asin(dy / len), Math.atan2(dx, dz), 0, 'YXZ');
          const width = 0.021 + Math.min(0.12, m.mass * 0.0028);
          d.scale.set(width, width, len * 1.7);
          this.put(
            sparks,
            m.assembly
              ? 0x63f9ff
              : m.state === 'ORBITING'
                ? s.shield.spec.color
                : 0xff6313,
            1.9
          );
        }
        prev.copy(v);
      } else this.history.delete(m);
    }
    const b = s.burst,
      f = s.field,
      a = s.titan;
    if (b.charging || (a.active && !a.online) || f.chargingHeavy || f.pulling) {
      const q = b.charging ? b.level : a.active ? a.progress : f.charge,
        c =
          b.charging && q === 1
            ? 0xff8036
            : a.active
              ? 0xffd568
              : f.chargingHeavy
                ? 0xff752e
                : 0x24deff;
      for (let j = 0; j < (f.pullMode === 1 ? 1 : 3); j++) {
        const k = (t * 1.5 + j / 3) % 1;
        circle(
          p.x,
          p.y - 0.43 + k * 0.45,
          p.z,
          (f.pulling ? 1 - k : k) * (0.96 + q * 2),
          c,
          0.8
        );
      }
      for (let i = 0; i < 42 * this.density; i++) {
        const k = (t * 1.2 + i * 0.63) % 1,
          r = (1 - k) * (2 + q * 2),
          theta = t * 2 + 2.4 * i;
        d.position.set(
          p.x + Math.sin(theta) * r,
          p.y + 0.65 + Math.sin(i) * r * 0.23,
          p.z + Math.cos(theta) * r
        );
        d.rotation.set(0, theta, 0);
        d.scale.set(0.033, 0.033, 0.12 + q * 0.07);
        this.put(sparks, c, k * 2);
      }
    }
    if (s.shield.engaged)
      for (const m of s.shield.formation.ordered)
        if (s.shield.protects(m)) {
          const v = m.body.position;
          circle(
            v.x,
            v.y,
            v.z,
            m.body.boundingRadius * 1.07,
            s.shield.ready ? 0xffcf51 : s.shield.spec.color,
            1.35
          );
        }
    for (const w of b.waves)
      if (w.mode !== 1 && w.radius > 0.1)
        circle(
          w.origin.x,
          0.17,
          w.origin.z,
          w.radius,
          w.mode === 4 ? 0xff8c49 : 0x42dae1,
          1.27
        );
    if (a.active)
      for (const m of a.parts) {
        const v = m.body.position;
        circle(
          v.x,
          v.y,
          v.z,
          m.body.boundingRadius * 0.92,
          a.index === 7 ? 0xffcc44 : 0x3fbfff,
          0.67
        );
      }
    for (const m of [dust, sparks, spin])
      if (m.count) {
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor!.needsUpdate = true;
      }
  }
}

import * as T from 'three';
import type { Cue } from './CollisionSystem.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { ArenaManager } from './ArenaManager.ts';
import type { PlayerController } from './PlayerController.ts';
import { config } from './GameConfig.ts';
const cyan = 0x63ffcf,
  amber = 0xffa254;
function ring(scene: T.Scene, color: number) {
  const mesh = new T.Mesh(
    new T.RingGeometry(0.984, 1, 96),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: T.DoubleSide,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  scene.add(mesh);
  return mesh;
}
export class EffectsManager {
  range;
  reticle;
  bursts;
  links;
  points;
  outlines;
  coords = new Float32Array(6 * 768);
  dots = new Float32Array(3 * 240);
  sparks = Array.from({ length: 90 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    electric: false,
  }));
  nextSpark = 0;
  colors = new Float32Array(3 * 240);
  reset() {
    for (const s of this.sparks) s.life = 0;
    for (const b of this.bursts) b.age = 2;
  }
  constructor(scene: T.Scene) {
    this.range = ring(scene, cyan);
    this.reticle = ring(scene, 0xffffff);
    this.bursts = Array.from({ length: 10 }, () => ({
      mesh: ring(scene, amber),
      age: 2,
      size: 3,
    }));
    this.links = new T.LineSegments(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({ color: cyan, transparent: true, opacity: 0.65 })
    );
    this.links.geometry.setAttribute(
      'position',
      new T.BufferAttribute(this.coords, 3)
    );
    this.links.frustumCulled = false;
    scene.add(this.links);
    this.points = new T.Points(
      new T.BufferGeometry(),
      new T.PointsMaterial({ size: 0.12, vertexColors: true })
    );
    this.points.geometry.setAttribute(
      'color',
      new T.BufferAttribute(this.colors, 3)
    );
    this.points.geometry.setAttribute(
      'position',
      new T.BufferAttribute(this.dots, 3)
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.outlines = Array.from({ length: 16 }, () => {
      const b = new T.Box3Helper(new T.Box3(), new T.Color(cyan));
      scene.add(b);
      return b;
    });
  }
  arc(x: number, y: number, z: number) {
    for (let i = 0; i < 3; i++) {
      const s = this.sparks[this.nextSpark];
      this.nextSpark = (this.nextSpark + 1) % this.sparks.length;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = (Math.random() - 0.5) * 7;
      s.vy = Math.random() * 3;
      s.vz = (Math.random() - 0.5) * 7;
      s.life = 0.16;
      s.electric = true;
    }
  }
  cue(e: Cue) {
    if (
      [
        'burstCharge',
        'invalid',
        'full',
        'fuse',
        'empty',
        'overheat',
        'denied',
        'ready',
        'step',
        'scout',
        'drone',
        'stomp',
        'combo',
        'win',
        'loss',
        'warning',
        'charge',
      ].includes(e.type)
    )
      return;
    const movement = [
      'jump',
      'land',
      'boost',
      'tether',
      'bump',
      'run',
    ].includes(e.type);
    const b = this.bursts.find((b) => b.age >= 0.4);
    if (b) {
      b.age = e.type === 'run' ? 0.38 : 0;
      b.mesh.material.color.setHex(
        e.label === 'METAL TEARING' || e.type === 'tether' || e.type === 'jump'
          ? cyan
          : amber
      );
      b.size =
        (e.type === 'shot' ? 2.3 : 1) +
        Math.min(3, (e.mass ?? 0) * 0.04) * (e.strength ?? 1);
      b.mesh.position.set(
        e.x,
        movement ? Math.max(0.08, e.y - 0.45) : 0.08,
        e.z
      );
    }
    for (let i = 0; i < 4 + Math.min(18, (e.mass ?? 2) * 0.3); i++) {
      const s = this.sparks[this.nextSpark];
      this.nextSpark = (this.nextSpark + 1) % this.sparks.length;
      s.x = e.x;
      s.y = e.y;
      s.z = e.z;
      s.vx = (Math.random() - 0.5) * 6;
      s.vy = Math.random() * (e.type === 'jump' ? -3 : 4);
      s.vz = (Math.random() - 0.5) * 6;
      s.life = 0.32;
      s.electric =
        e.type === 'critical' ||
        e.type === 'break' ||
        e.type === 'core' ||
        e.type === 'overdrive' ||
        e.type === 'pulse';
    }
  }
  draw(
    a: ArenaManager,
    p: PlayerController,
    m: MagnetSystem,
    aim: T.Vector3,
    dt: number,
    time: number
  ) {
    const origin = p.body.position;
    this.range.visible = m.pulling || m.chargingHeavy;
    this.range.position.set(origin.x, 0.045, origin.z);
    this.range.scale.setScalar(m.chargingHeavy ? 2 + m.charge * 2 : m.range);
    this.range.material.opacity = Math.min(
      0.95,
      0.4 * m.mods.force + 0.35 * m.charge
    );
    this.range.material.color.setHex(m.chargingHeavy ? amber : cyan);
    this.reticle.position.set(aim.x, 0.06, aim.z);
    this.reticle.scale.setScalar(0.42);
    let n = 0,
      d = 0;
    if (p.route) {
      const end = p.route.anchor.point;
      for (let i = 0; i < 8; i++) {
        const k = (time * 1.7 + i / 8) % 1;
        this.colors.set([0.2, 1, 0.87], d);
        this.dots.set(
          [
            origin.x + (end.x - origin.x) * k,
            origin.y + 0.7 + (end.y - origin.y - 0.7) * k,
            origin.z + (end.z - origin.z) * k,
          ],
          d
        );
        d += 3;
      }
    }
    this.outlines.forEach((b, i) => {
      const item = m.held[i];
      b.visible = !!item && !m.shield?.engaged && m.pullMode === 1;
      if (item) {
        b.box.setFromObject(item.model!);
        (b.material as T.LineBasicMaterial).color.setHex(
          item.state === 'ATTRACTING' ? 0x60baff : cyan
        );
      }
    });
    for (const item of a.metals) {
      const v = item.body.position;
      if (
        item.slot >= 0 &&
        !item.assembly &&
        !m.shield?.engaged &&
        d < this.dots.length
      ) {
        if (item.snagTime > 0 || m.blocked(item, p, a)) continue;
        const height = m.pullMode === 1 ? 0.12 : m.pullMode === 2 ? 1.15 : 0.62;
        for (let j = 0; j < (item.mass >= 20 ? 3 : 1); j++) {
          for (let h = 0; h < 10; h++)
            for (let o = 0; o < 2; o++) {
              const k = (h + o) / 10,
                q = Math.sin(Math.PI * k);
              this.coords[n++] =
                origin.x +
                (v.x - origin.x) * k +
                q * (j * 0.066 + Math.cos(time * 3 + item.id) * height * 0.38);
              this.coords[n++] =
                origin.y +
                0.7 +
                (v.y - origin.y - 0.7) * k +
                q * (height + j * 0.042);
              this.coords[n++] = origin.z + (v.z - origin.z) * k;
            }
        }
        this.links.material.color.setHex(
          [0x24f2ef, 0x4fa4ff, 0xa981ff][m.pullMode]
        );
        const k = (time * (item.mass >= 20 ? 0.88 : 1.72) + item.id * 0.13) % 1;
        this.colors.set([0.2 * m.mods.force, 1, 0.78], d);
        this.dots.set(
          [
            v.x +
              (origin.x - v.x) * k +
              Math.sin(k * Math.PI) *
                Math.cos(time * 3 + item.id) *
                height *
                0.38,
            v.y + (origin.y + 0.7 - v.y) * k + Math.sin(k * Math.PI) * height,
            v.z + (origin.z - v.z) * k,
          ],
          d
        );
        d += 3;
      } else if (
        item.lastAttacker &&
        item.speed > 4 &&
        d < this.dots.length - 12
      ) {
        for (let j = 1; j <= 3; j++) {
          const q = item.body.velocity;
          this.colors.set([1, 0.24, 0.05], d);
          this.dots.set(
            [
              v.x - q.x * 0.013 * j,
              v.y - q.y * 0.013 * j,
              v.z - q.z * 0.013 * j,
            ],
            d
          );
          d += 3;
        }
      }
    }
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= dt * 12;
      if (d < this.dots.length) {
        this.colors.set(s.electric ? [0.42, 0.92, 1] : [1, 0.66, 0.22], d);
        this.dots.set([s.x, s.y, s.z], d);
        d += 3;
      }
    }
    this.points.geometry.attributes.color.needsUpdate = true;
    this.links.geometry.setDrawRange(0, n / 3);
    this.links.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.setDrawRange(0, d / 3);
    this.points.geometry.attributes.position.needsUpdate = true;
    for (const b of this.bursts) {
      b.age += dt;
      b.mesh.visible = b.age < 0.4;
      b.mesh.scale.setScalar(0.3 + b.age * b.size * 2.5);
      b.mesh.material.opacity = Math.max(0, 1 - b.age / 0.4);
    }
  }
}

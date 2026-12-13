import { Vec3 } from 'cannon-es';
import { config } from '../GameConfig.ts';
import type { Credit } from '../combat/Enemy.ts';
import type { MetalObject } from '../MetalObject.ts';
import type { BurstManager } from './BurstManager.ts';
import { blocked } from './Shockwave.ts';
export class Vortex {
  origin: Vec3;
  credit: Credit;
  end: number;
  parts: MetalObject[] = [];
  radius: number;
  next = 0;
  constructor(m: BurstManager, origin: Vec3, credit: Credit, radius: number) {
    this.origin = origin;
    this.credit = credit;
    this.end = m.s.time + m.rules.vortexTime;
    this.radius = radius;
  }
  tick(m: BurstManager, dt: number) {
    const { s } = m,
      o = this.origin;
    if (s.time >= this.end) {
      const spec = m.profile(2, 0);
      m.emit(
        o,
        this.radius,
        spec.damage,
        spec.force,
        spec.limit,
        this.credit,
        2
      ).captured = new Set(this.parts);
      m.cue('implode', o);
      m.vortex = undefined;
      return;
    }
    const limit = m.profile(2, 0).limit;
    if (s.time >= this.next && this.parts.length < limit) {
      this.next = s.time + 0.12;
      const dist = (a: MetalObject) => a.body.position.distanceSquared(o);
      const candidates = s.arena.metals.filter(
        (a) =>
          a.magnetic &&
          a.slot < 0 &&
          !this.parts.includes(a) &&
          dist(a) < this.radius ** 2
      );
      candidates.sort((a, b) => dist(a) - dist(b));
      for (const a of candidates) {
        if (this.parts.length >= limit) break;
        if (!blocked(m, o, a.body.position)) this.parts.push(a);
      }
    }
    for (const a of this.parts) {
      const b = a.body,
        p = b.position;
      if (
        a.slot >= 0 ||
        !a.magnetic ||
        (a.state === 'LAUNCHED' && a.root !== this.credit.root) ||
        !b.world ||
        blocked(m, o, p)
      )
        continue;
      const dx = o.x - p.x,
        dz = o.z - p.z,
        d = Math.max(0.05, Math.hypot(dx, dz));
      if (d > this.radius + 0.6) continue;
      const target = 0.85 + b.boundingRadius + (a.id % 3) * 0.53;
      const pull = Math.min(11, (d - target) * 4),
        spin = Math.min(7, d * 3.2);
      const force = new Vec3(
        (dx * pull - dz * spin) / d,
        (o.y + 0.33 * (a.id % 4) - p.y) * 4,
        (dz * pull + dx * spin) / d
      );
      force.vsub(b.velocity, force);
      force.scale(
        (9 * s.field.mods.vortex) / Math.max(1, Math.sqrt(a.mass / 10)),
        force
      );
      force.y -= config.gravity;
      force.scale(a.mass, force);
      b.wakeUp();
      b.applyForce(force);
      if (a.root !== this.credit.root) {
        a.fallingUntil = 0;
        a.root = this.credit.root;
        a.depth = 0;
        a.power = 0.7;
        a.mode = this.credit.mode;
        a.lastAttacker = 'player';
        a.creditUntil = this.credit.until;
        a.airShot = this.credit.air;
        a.movingShot = this.credit.fast;
        a.counter = this.credit.counter;
        a.enhanced = false;
      }
    }
    if (s.combat)
      for (const e of s.combat.enemies) {
        const d = o.distanceTo(e.pos);
        if (!e.alive || d > this.radius || d < 0.1 || blocked(m, o, e.pos))
          continue;
        const dir = o.vsub(e.pos);
        dir.y = 0;
        dir.normalize();
        const k =
          (1 - e.spec.resistance) * Math.min(1, (this.radius - d) * 0.7);
        const pull =
          dt * 95 * s.field.mods.vortex * k * Math.min(1, (d - 1.35) * 0.7);
        const v = e.body.velocity;
        v.x += dir.x * pull - (dir.z * 18 + v.x * 3.5) * dt * k;
        v.z += dir.z * pull + (dir.x * 18 - v.z * 3.5) * dt * k;
      }
  }
}

import { Ray, RaycastResult, Vec3, Quaternion } from 'cannon-es';
import type { ShieldManager } from './ShieldManager.ts';
import type { Enemy } from '../combat/Enemy.ts';
import type { MetalObject } from '../MetalObject.ts';

export class ShieldCollision {
  guard: ShieldManager;
  ray = new Ray();
  result = new RaycastResult();
  local = new Vec3();
  inv = new Quaternion();
  hits = new Map<number, number>();
  constructor(guard: ShieldManager) {
    this.guard = guard;
    this.ray.mode = Ray.CLOSEST;
  }

  // Translate both ends into the current frame of each compound body. A moving
  // plate can cross the shot even when neither endpoint is inside the plate.
  trace(from: Vec3, to: Vec3, sweep: boolean, limit = 1) {
    const h = this.guard;
    if (!h.formed) return;
    let nearest: MetalObject | undefined;
    for (const m of h.session.field.held) {
      if (!h.protects(m)) continue;
      const b = m.body;
      if (sweep) {
        if (
          from.distanceSquared(b.position) >
          (b.boundingRadius + from.distanceTo(to) + 0.6) ** 2
        )
          continue;
        from.vsub(b.previousPosition, this.local);
        b.previousQuaternion.conjugate(this.inv);
        this.inv.vmult(this.local, this.local);
        b.quaternion.vmult(this.local, this.ray.from);
        this.ray.from.vadd(b.position, this.ray.from);
      } else this.ray.from.copy(from);
      this.ray.to.copy(to);
      this.result.reset();
      this.ray.hasHit = false;
      this.ray.intersectBody(b, this.result);
      if (this.result.hasHit) {
        const t =
          this.result.distance / Math.max(1e-7, this.ray.from.distanceTo(to));
        if (t <= limit) {
          nearest = m;
          limit = t;
        }
      }
    }
    return nearest;
  }
  projectile(from: Vec3, to: Vec3, power: number, limit: number) {
    const m = this.trace(from, to, true, limit);
    if (!m) return false;
    const h = this.guard,
      perfect = h.session.time < h.perfectUntil;
    h.projectiles++;
    h.reward(8, perfect, m);
    h.wear(m, (power * (perfect ? 0.45 : 1)) / h.spec.armor);
    return true;
  }
  melee(e: Enemy) {
    const h = this.guard;
    if (e.slam || !h.formed) return e.spec.damage;
    const end = h.session.player.body.position.clone();
    end.y += 0.4;
    const m = this.trace(e.origin, end, false);
    if (!m) return e.spec.damage;
    const heavy = e.kind === 'titan';
    const capacity = (m.mass * 0.52 + m.durability * 0.24 + 5) * h.spec.armor;
    const blocked = Math.min(e.spec.damage, Math.round(capacity));
    const perfect =
      blocked === e.spec.damage && h.session.time < h.perfectUntil;
    if (blocked === e.spec.damage) h.reward(heavy ? 35 : 15, perfect, m);
    h.wear(
      m,
      (e.spec.damage * (heavy ? 2 : 1.3) * (perfect ? 0.45 : 1)) / h.spec.armor,
      heavy && blocked < e.spec.damage
    );
    return e.spec.damage - blocked;
  }
  charge(e: Enemy, m: MetalObject) {
    const h = this.guard;
    if (
      !h.protects(m) ||
      e.state !== 'ATTACK' ||
      e.kind !== 'striker' ||
      e.chargeScale < 1
    )
      return;
    const direction = m.body.position.vsub(e.pos);
    direction.normalize();
    const incidence = e.facing.dot(direction);
    if (incidence < 0.12) return;
    const force =
      e.spec.mass *
      Math.max(6, e.body.velocity.dot(e.facing)) *
      (0.6 + 0.4 * incidence);
    const strength = h.spec.armor * (m.mass * 8 + m.durability * 0.95);
    const stopped = strength >= force;
    const perfect = stopped && h.session.time < h.perfectUntil;
    if (stopped) {
      h.reward(30, perfect, m);
      e.enter('STAGGER', 1.1);
      e.body.velocity.setZero();
    } else e.chargeScale = Math.max(0.25, 1 - strength / force);
    h.wear(m, (force * 0.16 * (perfect ? 0.45 : 1)) / h.spec.armor, !stopped);
  }
  contact(e: Enemy, m: MetalObject, speed: number) {
    const h = this.guard,
      s = h.session;
    if (!h.protects(m) || !e.alive) return;
    if (e.kind === 'striker' && e.state === 'ATTACK') {
      this.charge(e, m);
      return;
    }
    const blade = h.mode === 2;
    if (
      h.mode === 3 ||
      speed < (blade ? 3 : 7) ||
      s.time < (this.hits.get(e.id) ?? 0)
    )
      return;
    const dir = e.pos.vsub(m.body.position);
    dir.y = 0;
    dir.normalize();
    this.hits.set(e.id, s.time + (blade ? h.rules.bladeInterval : 0.85));
    const raw =
      Math.sqrt(m.mass) *
      speed *
      (1 + s.field.mods.cyclone) *
      (blade ? 0.68 * h.rules.bladeDamage : 0.14);
    s.combat!.damage.hit(
      e,
      Math.min(blade ? h.rules.bladeLimit : 10, raw),
      dir,
      {
        until: s.time + 0.55,
        depth: 0,
        mode: 5 + h.mode,
        fast: s.player.fast,
        air: !s.player.grounded,
        counter: false,
      },
      Math.min(15, m.mass),
      blade ? h.rules.bladeLimit : 10
    );
    h.wear(m, blade ? 1.5 : 2);
  }
  // Cannon handles normal contacts. Sweep the robot's centre in the moving
  // metal frame as a secondary check for fast crossings between substeps.
  after() {
    const h = this.guard,
      s = h.session;
    if (!h.formed || !s.combat) return;
    for (const e of s.combat.enemies) {
      if (!e.alive) continue;
      const m = this.trace(e.body.previousPosition, e.pos, true);
      if (m) this.contact(e, m, m.body.velocity.distanceTo(e.body.velocity));
    }
  }
}

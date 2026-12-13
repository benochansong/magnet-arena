import { Vec3, Quaternion } from 'cannon-es';
import type { MetalObject } from '../MetalObject.ts';
import { config } from '../GameConfig.ts';
import type { ShieldManager } from './ShieldManager.ts';

const tau = 2 * Math.PI;
const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
const clamp = (x: number, n: number) => Math.max(-n, Math.min(n, x));
const bearing = (m: MetalObject, o: Vec3) =>
  Math.atan2(m.body.position.x - o.x, m.body.position.z - o.z);

export function preference(m: MetalObject, mode: number) {
  const r = m.body.boundingRadius;
  if (mode === 1) return -Math.min(42, m.mass) - 0.15 * m.durability;
  if (mode === 2) return 0.7 * m.mass + 2 * r;
  if (mode === 3) return -4 * r + 0.08 * m.mass;
  return 0.26 * Math.abs(m.mass - 10) - 2 * r;
}
export class ShieldFormation {
  angle = 0;
  focusTarget = 0;
  turnPending = false;
  turnCooldown = 0;
  ordered: MetalObject[] = [];
  private target = new Quaternion();
  private offset = new Quaternion();
  private inverse = new Quaternion();
  private force = new Vec3();
  private rot = new Quaternion();
  reset(h: ShieldManager) {
    const p = h.session.player;
    this.angle = this.focusTarget = Math.atan2(p.facing.x, p.facing.z);
    this.turnPending = false;
    this.turnCooldown = 0;
    this.ordered = [];
  }
  drive(h: ShieldManager, dt: number) {
    const { player: p, field: f, arena, time } = h.session,
      o = p.body.position;
    const focus = h.mode === 3;
    let spin = ((h.spec.rpmDeg * Math.PI) / 180) * h.rules.speed;
    if (focus) {
      const aim = Math.atan2(p.facing.x, p.facing.z),
        diff = wrap(aim - this.angle);
      if (Math.abs(diff) > 0.78 && time >= this.turnCooldown)
        this.turnPending = true;
      this.focusTarget = aim;
      spin = clamp(diff / dt, 5.2);
      if (this.turnPending && Math.abs(diff) < 0.06) {
        this.turnPending = false;
        this.turnCooldown = time + 0.7;
        h.focusSettling = true;
      }
    }
    this.angle = wrap(this.angle + spin * dt);
    if (
      this.ordered.length !== f.held.length ||
      this.ordered.some((m) => m.slot < 0)
    ) {
      const byAngle = (m: MetalObject) => wrap(bearing(m, o) - this.angle);
      this.ordered = [...f.held].sort((a, b) => byAngle(a) - byAngle(b));
    }
    const n = this.ordered.length;
    let aligned = 0;
    for (let i = 0; i < n; i++) {
      const m = this.ordered[i],
        b = m.body,
        v = b.velocity,
        r = b.boundingRadius;
      const fraction = n === 1 ? 0 : i / (n - 1) - 0.5;
      const angle =
        this.angle +
        (focus
          ? (fraction * h.rules.arc * Math.PI) / 180
          : ((i - (n - 1) * 0.5) * tau) / n);
      const transition = Math.max(
        0,
        Math.min(1, (h.changeUntil - time) / h.rules.change)
      );
      const radius =
        h.spec.radius * (1 - transition) +
        h.previousRadius * transition +
        Math.max(0, r - 0.67) * 0.58 +
        (focus && n > 4 && i % 2 ? 1.05 : 0);
      const height =
        (h.mode === 2 ? 0.88 : 0.38) +
        Math.min(0.27, m.mass * 0.006) +
        (focus && n > 4 && i % 2 ? 0.16 : 0);
      const dx = b.position.x - o.x,
        dz = b.position.z - o.z,
        dist = Math.hypot(dx, dz),
        dy = o.y + height - b.position.y;
      const current = Math.atan2(dx, dz),
        error = wrap(angle - current);
      // Limit the angular lead. Even a 180-degree change follows the outside of the player.
      const theta = current + clamp(error, 0.72),
        sx = Math.sin(theta),
        cz = Math.cos(theta);
      const k =
          ((p.fast ? 490 : 275) *
            h.rules.stability *
            (p.fast ? h.session.field.mods.stability : 1)) /
          (1 + 0.006 * m.mass),
        d = 2 * Math.sqrt(k);
      const orbit = spin * radius;
      this.force.set(
        (radius * sx - dx) * k +
          (p.body.velocity.x + cz * orbit - v.x) * d -
          sx * orbit * spin,
        dy * k + (p.body.velocity.y - v.y) * d - config.gravity,
        (radius * cz - dz) * k +
          (p.body.velocity.z - sx * orbit - v.z) * d -
          cz * orbit * spin
      );
      const max =
        (p.fast ? 570 : 330) *
        h.rules.stability *
        (p.fast ? h.session.field.mods.stability : 1);
      if (this.force.length() > max)
        this.force.scale(max / this.force.length(), this.force);
      // Constrain only the closing component. Leave tangential motion and wall
      // resolution to the solver; never push the operator with an orbiting part.
      const safety = 0.66 + Math.min(r, 1.35);
      if (dist < safety + 0.55 && dist > 0.001) {
        const nx = dx / dist,
          nz = dz / dist;
        const inward =
          (v.x - p.body.velocity.x + dt * this.force.x) * nx +
          (v.z - p.body.velocity.z + dt * this.force.z) * nz;
        const required = Math.min(8, (safety - dist) / dt);
        if (inward < required) {
          v.x += nx * (required - inward);
          v.z += nz * (required - inward);
        }
      }
      this.force.scale(m.mass, this.force);
      b.applyForce(this.force);
      // Orient plates vertically, with their broad side facing the incoming attack.
      const flat =
        m.spec.parts[0].size[1] < 0.38 && m.spec.parts[0].size[2] > 0.4;
      this.target.setFromEuler(0, current, 0);
      this.offset.setFromEuler(flat ? Math.PI / 2 : 0, 0, 0);
      this.target.mult(this.offset, this.target);
      b.quaternion.conjugate(this.inverse);
      this.target.mult(this.inverse, this.rot);
      const a = this.rot.w < 0 ? -20 : 20;
      b.angularVelocity.set(
        this.rot.x * a,
        this.rot.y * a + spin,
        this.rot.z * a
      );
      if (b.angularVelocity.length() > 10)
        b.angularVelocity.scale(
          10 / b.angularVelocity.length(),
          b.angularVelocity
        );
      const close =
        Math.abs(error) < 0.36 &&
        Math.abs(dist - radius) < 0.65 &&
        Math.abs(dy) < 0.55;
      if (close) aligned++;
      if (close && time >= m.arriveAt && m.state === 'DEPLOYING') {
        m.state = 'ORBITING';
        h.cue('place', m);
      }
      // Lost control behind cover or while travelling. Never warp a body through a wall.
      const obstructed =
        dist > radius + 1.6 ||
        dist < Math.max(0.96, r * 0.8) ||
        Math.abs(dy) > 2 ||
        f.blocked(m, p, arena);
      m.snagTime = obstructed ? m.snagTime + dt : 0;
      if (
        m.snagTime >
          0.42 *
            h.rules.stability *
            (p.fast ? h.session.field.mods.stability : 1) ||
        dist > 18 ||
        (dist < 0.85 && m.state === 'ORBITING') ||
        (!close && m.state === 'DEPLOYING' && time > m.arriveAt + 1.35)
      )
        h.drop(m);
    }
    if (
      h.focusSettling &&
      focus &&
      aligned >= Math.min(2, n) &&
      !this.turnPending &&
      Math.abs(wrap(this.angle - this.focusTarget)) < 0.1
    ) {
      h.perfectUntil = time + h.rules.perfect;
      h.focusSettling = false;
    }
  }
}

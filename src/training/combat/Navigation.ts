import { Vec3, type Body } from 'cannon-es';
import { structures, crosses } from '../Course.ts';
import type { ArenaManager } from '../ArenaManager.ts';
import type { Enemy } from './Enemy.ts';

export function clearPoint(x: number, z: number, r: number) {
  return (
    Math.max(Math.abs(x), Math.abs(z)) + r < 30 &&
    !structures.some(
      (s) =>
        s.y - s.h / 2 < 2 &&
        Math.abs(x - s.x) < s.w / 2 + r &&
        Math.abs(z - s.z) < s.d / 2 + r
    )
  );
}
// Reverse breadth-first search gives every robot a cached path to the player.
export class Navigation {
  obstacles;
  arena: ArenaManager;
  costs = new Int16Array(3600);
  open = new Uint8Array(3600);
  queue = new Int16Array(3600);
  next = 0;
  changed = new Set<number>();
  extra = new Map<Body, string>();
  cells = new Map<Body, number[]>();
  mark(b: Body, add: boolean) {
    for (const i of this.cells.get(b) ?? []) this.changed.add(i);
    this.cells.delete(b);
    this.extra.delete(b);
    if (!add) {
      const i = this.obstacles.indexOf(b);
      if (i >= 0) this.obstacles.splice(i, 1);
      return;
    }
    if (!this.obstacles.includes(b)) this.obstacles.push(b);
    b.updateAABB();
    const { lowerBound: l, upperBound: u } = b.aabb,
      ids: number[] = [];
    for (
      let x = Math.max(0, Math.floor(l.x + 28));
      x <= Math.min(59, u.x + 32);
      x++
    )
      for (
        let z = Math.max(0, Math.floor(l.z + 28));
        z <= Math.min(59, u.z + 32);
        z++
      ) {
        const i = x + 60 * z;
        ids.push(i);
        this.changed.add(i);
      }
    this.cells.set(b, ids);
    this.extra.set(b, this.key(b));
  }
  key(b: Body) {
    const p = b.position;
    return [p.x, p.y, p.z, b.quaternion.w]
      .map((v) => Math.round(v * 4))
      .join('/');
  }
  free(x: number, z: number, r: number) {
    if (!clearPoint(x, z, r)) return false;
    for (const b of this.extra.keys()) {
      if (b.aabbNeedsUpdate) b.updateAABB();
      const { lowerBound: l, upperBound: u } = b.aabb;
      if (
        l.y < 1.8 &&
        u.y > 0.32 &&
        x > l.x - r &&
        x < u.x + r &&
        z > l.z - r &&
        z < u.z + r
      )
        return false;
    }
    return true;
  }
  refresh() {
    if (!this.arena.sites.length) return;
    for (const m of this.arena.metals) {
      if (m.sourceId === undefined || m.mass < 36) continue;
      const b = m.body,
        active =
          m.slot < 0 && m.speed < 1.1 && b.angularVelocity.length() < 1.2;
      if (active && this.extra.get(b) !== this.key(b)) this.mark(b, true);
      if (!active && this.extra.has(b)) this.mark(b, false);
    }
    for (const i of this.changed)
      this.open[i] = Number(
        this.free((i % 60) - 29.5, Math.floor(i / 60) - 29.5, 0.83)
      );
    this.changed.clear();
  }
  constructor(arena: ArenaManager) {
    this.arena = arena;
    this.obstacles = arena.physics.world.bodies.filter(
      (b) => b.collisionFilterGroup === 4
    );
    for (const b of arena.fixedParts) this.mark(b, true);
    for (let i = 0; i < 3600; i++)
      this.open[i] = Number(
        clearPoint((i % 60) - 29.5, Math.floor(i / 60) - 29.5, 0.83)
      );
    this.refresh();
  }
  index(x: number, z: number) {
    return Math.floor(x + 30) + 60 * Math.floor(z + 30);
  }
  visible(a: Vec3, b: Vec3, r = 0.05) {
    return !this.obstacles.some((o) => crosses(a, b, o, r));
  }
  update(p: Vec3, time: number) {
    if (time < this.next) return;
    this.next = time + 0.28;
    this.refresh();
    this.costs.fill(32767);
    let tail = 0;
    const goal = this.index(p.x, p.z);
    let nearest = goal,
      distance = Infinity;
    if (!this.open[goal])
      for (let i = 0; i < 3600; i++) {
        if (!this.open[i]) continue;
        const d =
          ((i % 60) - 29.5 - p.x) ** 2 + (Math.floor(i / 60) - 29.5 - p.z) ** 2;
        if (d < distance) {
          distance = d;
          nearest = i;
        }
      }
    this.costs[nearest] = 0;
    this.queue[tail++] = nearest;
    for (let h = 0; h < tail; h++) {
      const i = this.queue[h];
      for (const j of [i - 1, i + 1, i - 60, i + 60])
        if (this.open[j] && this.costs[j] === 32767) {
          this.costs[j] = this.costs[i] + 1;
          this.queue[tail++] = j;
        }
    }
  }
  steer(e: Enemy, all: Enemy[], target: Vec3, side: number, forward: number) {
    const pos = e.pos,
      v = e.intent,
      r = e.spec.radius;
    const dx = target.x - pos.x,
      dz = target.z - pos.z,
      len = Math.max(0.01, Math.hypot(dx, dz));
    v.set(
      (dx * forward - dz * side) / len,
      0,
      (dz * forward + dx * side) / len
    );
    if (
      !this.visible(pos, target, r * 0.92) ||
      !this.free(pos.x + v.x * 1.5, pos.z + v.z * 1.5, r)
    ) {
      const i = this.index(pos.x, pos.z);
      let best = Infinity;
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++) {
          const j = i + x + 60 * z,
            tx = (j % 60) - 29.5,
            tz = Math.floor(j / 60) - 29.5;
          if (!this.open[j] || !this.free(tx, tz, r * 0.96)) continue;
          const score = this.costs[j] + 0.25 * Math.hypot(x, z);
          if (score < best) {
            best = score;
            v.set(tx - pos.x, 0, tz - pos.z);
          }
        }
    }
    this.arena.zone?.steer(e, v);
    v.normalize();
    for (const other of all) {
      if (e === other || !other.alive) continue;
      const d = pos.distanceTo(other.pos),
        gap = r + other.spec.radius + 0.85;
      if (d < gap && d > 0.001)
        v.addScaledVector((gap - d) / d, pos.vsub(other.pos), v);
    }
    for (const m of this.arena.metals) {
      if (m.mass < (e.kind === 'titan' ? 36 : 15) || m.slot >= 0) continue;
      const b = m.body,
        d = pos.distanceTo(b.position);
      if (d < r + b.boundingRadius + 1 && d > 0.01) {
        const delta = pos.vsub(b.position);
        v.x += (delta.x + delta.z * 0.9) / d;
        v.z += (delta.z - delta.x * 0.9) / d;
      }
    }
    if (pos.distanceSquared(e.lastPosition) < 0.015) e.blocked++;
    else e.blocked = 0;
    e.lastPosition.copy(pos);
    if (e.blocked >= 3) {
      v.set(-dz, 0, dx);
      if (e.id % 2) v.negate(v);
    }
    v.y = 0;
    v.normalize();
    v.scale(e.spec.speed * Math.min(1, Math.hypot(side, forward)), v);
  }
}

import { Body, Vec3 } from 'cannon-es';
import { config, posts } from './GameConfig.ts';
import type { ArenaManager } from './ArenaManager.ts';

function structure(
  kind: string,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  y = h / 2,
  slope = 0
) {
  return { kind, x, z, w, h, d, y, slope };
}
const fixtures = [
  ...posts.map(([x, z]) => structure('철제 기둥', x, z, 1.6, 4, 1.6)),
  structure('전용 앵커', -10, -3, 1.2, 2.5, 1.2),
  structure('전용 앵커', 10, -3, 1.2, 2.5, 1.2),
  structure('크레인', -25, -21, 1.9, 5, 1.9),
  structure('철골 프레임', -9, -22, 1.5, 3.7, 1.5),
  structure('고정 컨테이너', 9, -23, 4, 2.7, 2.5),
  structure('철골 프레임', 25, -9, 1.5, 3.7, 1.5),
  structure('기계 설비', 25, 13, 2.6, 3, 2.6),
  structure('전용 앵커', 21, 25, 1.4, 2.5, 1.4),
  structure('금속 플랫폼', 0, 23, 5, 1.75, 5),
  structure('바리케이드', -14, 23, 3, 1.2, 0.7),
  structure('기계 설비', -25, 15, 2.6, 3, 2.6),
  structure('고정 컨테이너', -26, -2, 2.5, 2.7, 4),
];
export const structures = [
  ...fixtures,
  structure('크레인 암', -22, -21, 7, 0.48, 0.82, 4.7),
  structure('보', -6, -22, 6, 0.4, 1.5, 3.1),
  structure('지지대', -3, -22, 0.7, 3, 1.5),
  structure('통로', -21, 20, 8, 2, 0.55),
  structure('통로', -22, 23, 6, 2, 0.55),
  structure('회전벽', -17, 25, 0.55, 2, 4),
  structure('상자', -7, 20, 1.8, 1, 1.8),
  structure('상자', -4, 22, 1.8, 1.25, 1.8),
  structure('경사로', 0, 18, 4, 0.24, 5.4, 0.78, -Math.atan(0.33)),
  structure('턱', 0, 15.9, 4, 0.12, 0.9),
  structure('회피벽', 20, -4, 0.55, 1.45, 4),
  structure('회피벽', 23, 2, 0.55, 1.45, 4),
];
export type Anchor = {
  id: number;
  kind: string;
  point: Vec3;
  active: boolean;
  magnetic: boolean;
  destructible: boolean;
  maxRange: number;
  approach: Vec3 | null;
  stop: number;
};
export type Route = { anchor: Anchor; distance: number; end: Vec3 };

// Intersect the horizontal segment with each obstacle expanded by the body radius.
export function crosses(start: Vec3, end: Vec3, b: Body, radius: number) {
  if (b.aabbNeedsUpdate) b.updateAABB();
  const { lowerBound: lo, upperBound: hi } = b.aabb;
  if (
    hi.y <= Math.min(start.y, end.y) - 0.4 ||
    lo.y > Math.max(start.y, end.y) + 1.22
  )
    return false;
  let enter = 0,
    exit = 1;
  for (const axis of ['x', 'z'] as const) {
    const delta = end[axis] - start[axis],
      min = lo[axis] - radius - start[axis],
      max = hi[axis] + radius - start[axis];
    if (Math.abs(delta) < 1e-7) {
      if (min > 0 || max < 0) return false;
      continue;
    }
    enter = Math.max(enter, Math.min(min / delta, max / delta));
    exit = Math.min(exit, Math.max(min / delta, max / delta));
    if (enter > exit) return false;
  }
  return exit > 0.001;
}
export class Course {
  anchors: Anchor[] = fixtures.map((s, id) => ({
    id,
    kind: s.kind,
    point: new Vec3(s.x, s.h, s.z),
    active: true,
    magnetic: true,
    destructible: false,
    maxRange: config.grapple.range,
    approach: null,
    stop: Math.max(config.grapple.stop, Math.hypot(s.w, s.d) / 2 + 0.72),
  }));
  // Four corners, clockwise from the north-west pylon.
  order = [0, 1, 3, 2];
  gate = 0;
  start = 0;
  elapsed = 0;
  best = 0;
  update(pos: Vec3, time: number) {
    if (this.gate) this.elapsed = time - this.start;
    const goal = this.anchors[this.order[this.gate]].point;
    if (Math.hypot(pos.x - goal.x, pos.z - goal.z) > 3.3) return;
    if (this.gate === 0) {
      this.start = time;
      this.elapsed = 0;
    }
    if (++this.gate === this.order.length) {
      this.best = this.best ? Math.min(this.best, this.elapsed) : this.elapsed;
      this.gate = 0;
    }
  }
  route(a: ArenaManager, start: Vec3, anchor: Anchor): Route | undefined {
    if (!anchor.active || !anchor.magnetic) return;
    const dx = anchor.point.x - start.x,
      dz = anchor.point.z - start.z,
      distance = Math.hypot(dx, dz);
    if (distance > anchor.maxRange || distance <= anchor.stop + 0.15) return;
    if (anchor.approach && dx * anchor.approach.x + dz * anchor.approach.z >= 0)
      return;
    const end = new Vec3(
      anchor.point.x - (dx / distance) * anchor.stop,
      Math.min(start.y, 0.56),
      anchor.point.z - (dz / distance) * anchor.stop
    );
    for (const b of a.physics.world.bodies) {
      if (b.collisionFilterGroup !== 4 || !b.collisionFilterMask) continue;
      if (crosses(start, end, b, 0.53)) return;
    }
    return { anchor, distance, end };
  }
  select(
    a: ArenaManager,
    start: Vec3,
    aim: { x: number; z: number },
    direct?: number
  ) {
    const x = aim.x - start.x,
      z = aim.z - start.z,
      length = Math.hypot(x, z);
    if (direct !== undefined) {
      const target = this.anchors[direct];
      return target ? this.route(a, start, target) : undefined;
    }
    if (length < 0.15) return;
    let best: Route | undefined,
      score = Infinity;
    for (const anchor of this.anchors) {
      const dx = anchor.point.x - start.x,
        dz = anchor.point.z - start.z,
        d = Math.hypot(dx, dz);
      const alignment = (dx * x + dz * z) / (length * d);
      if (!(alignment > 0.953)) continue;
      const rank =
        (1 - alignment) * 90 + Math.abs(length - d) * 0.17 + d * 0.04;
      if (rank >= score) continue;
      const route = this.route(a, start, anchor);
      if (route) {
        best = route;
        score = rank;
      }
    }
    return best;
  }
}

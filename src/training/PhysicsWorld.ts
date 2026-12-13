import {
  Body,
  Box,
  GSSolver,
  Material,
  Plane,
  SAPBroadphase,
  Vec3,
  World,
} from 'cannon-es';
import { config } from './GameConfig.ts';
import { structures } from './Course.ts';
// Cannon sorts by AABB minimum. Stop before testing masks or radii for disjoint intervals.
class FoundryBroadphase extends SAPBroadphase {
  collisionPairs(_world: World, first: Body[], second: Body[]) {
    if (this.dirty) {
      this.sortList();
      this.dirty = false;
    }
    const list = this.axisList;
    for (let i = 0; i < list.length; i++) {
      const a = list[i],
        box = a.aabb;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.aabb.lowerBound.x > box.upperBound.x) break;
        if (box.overlaps(b.aabb) && this.needBroadphaseCollision(a, b)) {
          first.push(a);
          second.push(b);
        }
      }
    }
  }
}
export class PhysicsWorld {
  world = new World({
    gravity: new Vec3(0, config.gravity, 0),
    allowSleep: true,
  });
  surface = new Material({ friction: 0.6, restitution: 0.85 });
  constructor(dense = false, foundry = false) {
    const w = this.world;
    w.broadphase = foundry ? new FoundryBroadphase(w) : new SAPBroadphase(w);
    (w.solver as GSSolver).iterations = 12;
    w.defaultContactMaterial.friction = 0.36;
    w.defaultContactMaterial.restitution = 0.16;
    const s = config.halfSize;
    if (dense) {
      // Plane/convex contacts avoid repeated box SAT on every resting part.
      const floor = new Body({
        material: this.surface,
        shape: new Plane(),
        collisionFilterGroup: 4,
      });
      floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      floor.aabbNeedsUpdate = true;
      w.addBody(floor);
    } else this.block(0, -0.6, 0, 2 * s + 2, 1.2, 2 * s + 2);
    for (const sign of [-1, 1]) {
      this.block(sign * (s + 0.5), 4, 0, 1, 8, s * 2 + 2);
      this.block(0, 4, sign * (s + 0.5), s * 2 + 2, 8, 1);
    }
    for (const s of structures) {
      const b = this.block(s.x, s.y, s.z, s.w, s.h, s.d);
      if (s.slope) b.quaternion.setFromEuler(s.slope, 0, 0);
    }
  }
  block(x: number, y: number, z: number, w: number, h: number, d: number) {
    const body = new Body({
      material: this.surface,
      shape: new Box(new Vec3(w / 2, h / 2, d / 2)),
      position: new Vec3(x, y, z),
    });
    body.collisionFilterGroup = 4;
    this.world.addBody(body);
    return body;
  }
  dispose() {
    for (const b of [...this.world.bodies]) this.world.removeBody(b);
  }
}

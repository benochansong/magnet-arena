import { Body, Vec3 } from 'cannon-es';
import { MetalObject } from '../MetalObject.ts';
import type { Anchor } from '../Course.ts';
import type { Credit } from '../combat/Enemy.ts';
import { limits, type Site, grade } from './DestructionConfig.ts';

export type Stage =
  | 'INTACT'
  | 'DAMAGED'
  | 'CRITICAL'
  | 'COLLAPSING'
  | 'DESTROYED';
export type Part = {
  id: number;
  metal: MetalObject;
  owner: DestructibleObject;
  index: number;
  grade: string;
  parents: number[];
  attached: boolean;
  due: number;
  strength: number;
  credit?: Credit;
  dir: Vec3;
};
export class DestructibleObject {
  id: number;
  site: Site;
  center: Vec3;
  durability: number;
  remaining: number;
  stage: Stage = 'INTACT';
  destructible = true;
  parts: Part[] = [];
  anchor?: Anchor;
  warnedAt = -1;
  lastHit = -10;
  hits = new Map<number, number>();
  constructor(site: Site, id: number, offset: number) {
    this.id = id;
    this.site = site;
    this.durability = site.design.hp;
    this.remaining = site.design.mass;
    this.center = new Vec3(site.x, 1, site.z);
    // Reserve one body per joint. It lives in either the fixed set or the metal registry.
    for (const [i, p] of site.design.parts.entries()) {
      const m = new MetalObject(
        20000 + offset + i,
        {
          name: p.name,
          mass: p.mass,
          damage: p.mass >= 36 ? 1.32 : 1,
          parts: [p.shape],
          bounce: 0.1,
          spin: 0.5,
        },
        site.x + p.x,
        site.z + p.z
      );
      m.sourceId = id;
      const b = m.body;
      b.position.y = p.y;
      b.previousPosition.copy(b.position);
      b.mass = 0;
      b.type = Body.STATIC;
      b.collisionFilterGroup = 4;
      b.updateMassProperties();
      b.aabbNeedsUpdate = true;
      this.parts.push({
        id: m.id,
        metal: m,
        owner: this,
        index: i,
        parents: p.parents,
        grade: grade(p.mass),
        attached: true,
        due: Infinity,
        dir: new Vec3(),
        strength: site.design.strength * (18 + Math.sqrt(p.mass) * 6),
      });
    }
  }
  get warning() {
    return this.parts.some((p) => p.attached && Number.isFinite(p.due));
  }
  get ratio() {
    return this.durability / this.site.design.hp;
  }
  update() {
    this.stage = !this.remaining
      ? 'DESTROYED'
      : this.durability <= 0
        ? 'COLLAPSING'
        : this.ratio <= limits.critical
          ? 'CRITICAL'
          : this.ratio <= limits.damaged
            ? 'DAMAGED'
            : 'INTACT';
  }
  snapshot() {
    return {
      id: this.id,
      kind: this.site.kind,
      stage: this.stage,
      hp: this.durability,
      mass: this.remaining,
      anchor: this.anchor?.active,
      parts: this.parts.map((p) => ({
        id: p.id,
        parents: p.parents,
        attached: p.attached,
        due: Number.isFinite(p.due) ? p.due : null,
        strength: p.strength,
        position: p.metal.body.position.toArray(),
        rotation: p.metal.body.quaternion.toArray(),
      })),
    };
  }
}

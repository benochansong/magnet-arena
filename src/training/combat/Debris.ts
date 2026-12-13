import {
  box,
  catalog,
  iron,
  steel,
  orange,
  type MetalSpec,
} from '../GameConfig.ts';
import { MetalObject } from '../MetalObject.ts';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Enemy, Credit } from './Enemy.ts';
import { combatRules } from './EnemyConfig.ts';
const shield: MetalSpec = {
  name: '방패 잔해',
  mass: 24,
  damage: 1.12,
  parts: [box(1.8, 0.2, 1.45, steel), box(0.38, 0.3, 1.5, orange)],
};
const scrap: MetalSpec[] = [
  catalog[3],
  catalog[2],
  catalog[5],
  catalog[8],
  {
    name: '로봇 팔',
    mass: 11,
    damage: 1,
    parts: [
      box(0.35, 0.35, 1.25, iron),
      box(0.5, 0.5, 0.46, steel, 0, 0, 0.46),
    ],
  },
  {
    name: '로봇 다리',
    mass: 14,
    damage: 1,
    parts: [
      box(0.42, 0.48, 1.18, steel),
      box(0.65, 0.53, 0.42, iron, 0, 0, -0.51),
    ],
  },
  {
    name: '코어 케이스',
    mass: 6,
    damage: 1,
    parts: [box(0.6, 0.46, 0.52, orange), box(0.65, 0.17, 0.58, steel)],
  },
  {
    name: '금속 장갑',
    mass: 20,
    damage: 1.1,
    parts: [box(1.25, 0.36, 0.87, iron)],
  },
];
export class Debris {
  version = 0;
  readonly retired: MetalObject[] = [];
  private count = 0;
  nextId = 10000;
  pending: { e: Enemy; credit?: Credit; shield: boolean }[] = [];
  queue(e: Enemy, credit?: Credit, isShield = false) {
    this.pending.push({ e, credit, shield: isShield });
  }
  flush(s: TrainingSession) {
    if (!this.pending.length) return;
    const a = s.arena;
    for (const { e, credit, shield: isShield } of this.pending) {
      if (!e.alive && e.body.world) a.physics.world.removeBody(e.body);
      const count = isShield ? 1 : e.spec.parts;
      for (let j = 0; j < count; j++) {
        if (this.count >= combatRules.metalCap) {
          const i = a.metals.findIndex(
            (m) =>
              m.debris &&
              m.slot < 0 &&
              !m.lastAttacker &&
              (m.state === 'IDLE' || m.state === 'SLEEPING')
          );
          if (i < 0) break;
          const [old] = a.metals.splice(i, 1);
          a.physics.world.removeBody(old.body);
          s.collisions.metals.delete(old.body);
          this.count--;
          if (
            this.retired.length < 24 &&
            !this.retired.some((m) => m.spec === old.spec)
          )
            this.retired.push(old);
          for (const enemy of s.combat!.enemies) enemy.lastHits.delete(old.id);
        }
        const spec = isShield
          ? shield
          : e.kind === 'titan' && j === 0
            ? catalog[12]
            : scrap[(e.kind === 'drone' ? j : j + e.id) % scrap.length];
        const angle = j * 2.399 + e.id,
          r = isShield ? 1.55 : 0.48 + 0.14 * j;
        const dx = isShield ? e.facing.x : Math.sin(angle),
          dz = isShield ? e.facing.z : Math.cos(angle);
        const limit = (n: number) => Math.min(27.9, Math.max(-27.9, n));
        const x = limit(e.pos.x + dx * r),
          z = limit(e.pos.z + dz * r);
        const reusable = this.retired.findIndex((item) => item.spec === spec);
        const m =
          reusable < 0
            ? new MetalObject(this.nextId++, spec, x, z)
            : this.retired.splice(reusable, 1)[0];
        if (reusable >= 0) {
          // Same compound shape and listeners, new part identity and ownership.
          m.id = this.nextId++;
          m.spawn.set(x, 1.5, z);
          m.body.position.copy(m.spawn);
          m.body.quaternion.set(0, 0, 0, 1);
          m.body.aabbNeedsUpdate = true;
          m.body.wakeUp();
          m.root = undefined;
          m.chargedUntil = 0;
          m.compressed = false;
          m.tempered = false;
          m.lastAttacker = null;
          m.magnetic = true;
          m.enhanced = false;
          m.durability = m.maxDurability;
          m.creditUntil = 0;
          m.depth = 0;
          m.power = 1;
          m.airShot = m.movingShot = m.counter = false;
          m.mode = -1;
        }
        m.body.position.y = Math.max(0.85, e.pos.y) + 0.32 * (j % 3);
        m.body.previousPosition.copy(m.body.position);
        m.body.velocity.set(dx * 4, 2 + (j % 3), dz * 4);
        m.body.angularVelocity.set(1 + (j % 2), 2, 1);
        m.debris = true;
        if (
          credit &&
          credit.depth < (credit.root?.rules.depth ?? 3) &&
          credit.until > s.time
        ) {
          m.root = credit.root;
          m.lastAttacker = 'player';
          m.depth = credit.depth + 1;
          m.creditUntil = credit.until;
          m.mode = credit.mode;
          m.movingShot = credit.fast;
          m.airShot = credit.air;
          m.counter = credit.counter;
        }
        m.state = 'RECOVERING';
        m.safeUntil = s.time + 0.22;
        a.add(m);
        this.count++;
        if (reusable < 0) s.collisions.register(m);
        else s.collisions.metals.set(m.body, m);
      }
    }
    this.pending = [];
    this.version++;
  }
}

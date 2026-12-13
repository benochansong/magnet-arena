import { Body, Vec3 } from 'cannon-es';
import { box, catalog, config, targets } from './GameConfig.ts';
import { PhysicsWorld } from './PhysicsWorld.ts';
import { MetalObject } from './MetalObject.ts';
import { Course } from './Course.ts';
export interface Target {
  name: string;
  body: Body;
  hp: number;
  maxHp: number;
  armor: number;
  x: number;
  z: number;
  kick: Vec3;
}
export class ArenaManager {
  physics = new PhysicsWorld();
  course = new Course();
  metals: MetalObject[] = [];
  targets: Target[] = [];
  constructor(count = 48, combat = false) {
    for (let i = 0; i < count; i++) {
      const index = i % catalog.length,
        row = Math.floor(i / catalog.length),
        spec = catalog[index];
      let x: number, z: number;
      if (row === 0 && index < 12) {
        const angle = index * 2.39996,
          r = 4 + (index % 4);
        x = Math.cos(angle) * r;
        z = 3 + Math.sin(angle) * r;
      } else {
        const zone =
          spec.mass <= 5 ? 0 : spec.mass <= 25 ? 1 : spec.mass <= 60 ? 2 : 3;
        const starts = [
          [-22, -18],
          [-22, 4],
          [8, 17],
          [18, -23],
        ];
        const j = index - [0, 5, 10, 13][zone];
        x = starts[zone][0] + (row % 3) * 3.6;
        z = starts[zone][1] + j * 2.8 + Math.floor(row / 3) * 1.3;
      }
      if (row === 0 && [3, 7, 9].includes(index)) {
        x = 11 + (index === 3 ? 0 : index === 7 ? 2 : 4);
        z = 4;
      }
      this.add(new MetalObject(i, spec, x, z));
    }
    for (const [x, z] of [
      [-8, 2],
      [11, 6],
      [18, -6],
    ]) {
      this.add(
        new MetalObject(
          this.metals.length,
          {
            name: '절연 블록',
            mass: 14,
            damage: 0,
            parts: [box(1.3, 0.65, 0.9, 0x8a7860)],
          },
          x,
          z,
          false
        )
      );
    }
    if (combat) return;
    for (const t of targets) {
      const body = this.physics.block(t.x, 1, t.z, 1.9, 2, 1.15);
      body.type = Body.KINEMATIC;
      this.targets.push({ ...t, body, maxHp: t.hp, kick: new Vec3() });
    }
  }
  add(m: MetalObject) {
    this.metals.push(m);
    this.physics.world.addBody(m.body);
  }
  moveTargets(time: number, dt: number) {
    for (const t of this.targets) {
      const x = t.x + (t.name === '이동 표적' ? 4 * Math.sin(time * 1.1) : 0);
      t.body.velocity.set(
        (x - t.body.position.x) * 4 + t.kick.x,
        0,
        (t.z - t.body.position.z) * 4 + t.kick.z
      );
      t.kick.scale(Math.exp(-6 * dt), t.kick);
    }
  }
  constrain() {
    for (const m of this.metals) {
      const b = m.body,
        p = b.position;
      if (
        p.y < -3 ||
        Math.max(Math.abs(p.x), Math.abs(p.z)) > config.halfSize + 1
      ) {
        p.copy(m.spawn);
        b.velocity.setZero();
        b.angularVelocity.setZero();
        b.wakeUp();
      }
      if (m.speed > config.topSpeed)
        b.velocity.scale(config.topSpeed / m.speed, b.velocity);
    }
  }
}

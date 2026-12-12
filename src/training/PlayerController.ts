import { Body, Material, Sphere, Vec3 } from 'cannon-es';
import { config } from './GameConfig.ts';
export interface Command {
  mx: number;
  mz: number;
  pull: boolean;
  repel?: boolean;
  aim: { x: number; z: number };
  right?: boolean;
  released?: boolean;
  cycle?: boolean;
  attack?: number;
  selected?: number;
}
export class PlayerController {
  body = new Body({
    mass: 75,
    material: new Material({ friction: 0 }),
    shape: new Sphere(0.55),
    position: new Vec3(0, 0.56, 3),
    fixedRotation: true,
    allowSleep: false,
    collisionFilterGroup: 2,
  });
  hp = config.hp;
  facing = { x: 0, z: -1 };
  move(input: Command, dt: number) {
    const length = Math.max(1, Math.hypot(input.mx, input.mz));
    const blend = 1 - Math.exp(-config.acceleration * dt);
    const v = this.body.velocity;
    v.x += ((input.mx / length) * config.moveSpeed - v.x) * blend;
    v.z += ((input.mz / length) * config.moveSpeed - v.z) * blend;
    const p = this.body.position,
      dx = input.aim.x - p.x,
      dz = input.aim.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > 0.08) this.facing = { x: dx / d, z: dz / d };
  }
}

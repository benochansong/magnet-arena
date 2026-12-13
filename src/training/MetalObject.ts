import { Body, Box, Cylinder, Material, Sphere, Vec3 } from 'cannon-es';
import type { MetalSpec } from './GameConfig.ts';
import type { Group } from 'three';
import { durability } from './shield/ShieldConfig.ts';
import type { AttackRoot } from './burst/BurstConfig.ts';
export class MetalObject {
  assembly?: 'weapon' | 'golem' | 'armor' | 'reserve' | 'rolling';
  bossOwner?: 'BOSS_HELD' | 'BOSS_SHIELD' | 'BOSS_ASSEMBLY';
  chargedUntil = 0;
  compressed = false;
  displayScale = 1;
  sourceId?: number;
  fallingUntil = 0;
  get material() {
    const shield = this.state === 'ORBITING' || this.state === 'DEPLOYING';
    const fired = this.state === 'LAUNCHED' || this.state === 'IMPACTED';
    const owner =
      this.bossOwner ??
      this.assembly ??
      (shield
        ? 'shield'
        : this.slot >= 0
          ? 'field'
          : fired
            ? 'projectile'
            : 'arena');
    return {
      id: this.id,
      mass: this.mass,
      shape: this.spec.parts.map((p) => p.shape),
      size: this.spec.parts.map((p) => p.size),
      durability: this.durability,
      state: this.state,
      owner,
      shield,
      fired,
      large: this.mass >= 36,
      eligible:
        owner === 'arena' &&
        this.magnetic &&
        this.durability > 0 &&
        (this.state === 'IDLE' || this.state === 'SLEEPING'),
    };
  }
  root?: AttackRoot;
  maxDurability: number;
  durability: number;
  tempered = false;
  arriveAt = 0;
  enhanced = false;
  id: number;
  spec: MetalSpec;
  magnetic: boolean;
  body: Body;
  model?: Group;
  spawn: Vec3;
  state:
    | 'ASSEMBLED'
    | 'IDLE'
    | 'ATTRACTING'
    | 'HELD'
    | 'ORBITING'
    | 'DEPLOYING'
    | 'LAUNCHED'
    | 'IMPACTED'
    | 'RECOVERING'
    | 'SLEEPING' = 'IDLE';
  movingShot = false;
  mode = -1;
  airShot = false;
  counter = false;
  debris = false;
  inherit(source: MetalObject) {
    this.movingShot = source.movingShot;
    this.airShot = source.airShot;
    this.mode = source.mode;
    this.root = source.root;
    this.enhanced = false;
    this.counter = source.counter;
  }
  snagTime = 0;
  power = 1;
  depth = 0;
  creditUntil = 0;
  impactUntil = 0;
  slot = -1;
  lastAttacker: 'player' | null = null;
  safeUntil = 0;
  get mass() {
    return this.body.mass;
  }
  get speed() {
    return this.body.velocity.length();
  }
  constructor(
    id: number,
    spec: MetalSpec,
    x: number,
    z: number,
    magnetic = true
  ) {
    this.maxDurability = this.durability = durability(spec.name, spec.mass);
    this.id = id;
    this.spec = spec;
    this.magnetic = magnetic;
    this.spawn = new Vec3(x, 1.5, z);
    this.body = new Body({
      mass: spec.mass,
      position: this.spawn.clone(),
      linearDamping: 0.09,
      angularDamping: 0.27,
      sleepSpeedLimit: 0.25,
      sleepTimeLimit: 0.55,
    });
    this.body.material = new Material({
      friction: 0.35,
      restitution: spec.bounce ?? 0.16,
    });
    this.body.angularDamping = spec.spin ?? 0.25;
    for (const part of spec.parts) {
      const [w, h, d] = part.size;
      const shape =
        part.shape === 'box'
          ? new Box(new Vec3(w / 2, h / 2, d / 2))
          : part.shape === 'sphere'
            ? new Sphere(w / 2)
            : new Cylinder(w / 2, w / 2, h, 12);
      this.body.addShape(shape, new Vec3(...part.at));
    }
    if (spec.name === '쇠파이프')
      this.body.quaternion.setFromEuler(0, 0.3, Math.PI / 2);
  }
}

import { Body, Material, Sphere, Vec3 } from 'cannon-es';
import { units, combatRules, type Kind } from './EnemyConfig.ts';
export type EnemyState =
  | 'SPAWN'
  | 'IDLE'
  | 'DETECT'
  | 'CHASE'
  | 'APPROACH'
  | 'STRAFE'
  | 'SURROUND'
  | 'TELEGRAPH'
  | 'ATTACK'
  | 'RECOVER'
  | 'RETREAT'
  | 'STAGGER'
  | 'KNOCKBACK'
  | 'DISABLED'
  | 'DEAD';
import type { AttackRoot } from '../burst/BurstConfig.ts';
export type Credit = {
  derived?: string;
  root?: AttackRoot;
  source?: 'metal' | 'knockback' | 'wave' | 'core';
  until: number;
  depth: number;
  mode: number;
  air: boolean;
  fast: boolean;
  counter: boolean;
  enhanced?: boolean;
};
import type { Trait } from '../progression/Campaign.ts';
import type { Boss } from '../boss/Boss.ts';
export class Enemy {
  ai?: Boss;
  traits: Trait[] = [];
  boss = false;
  mark = false;
  coreAttacker = false;
  lastDamage = -10;
  lastAttack = -10;
  regen = 0;
  commanded = false;
  checkpoint = new Vec3();
  stuck = 0;
  get swift() {
    return this.traits.includes('SWIFT');
  }
  id: number;
  kind: Kind;
  spec: (typeof units)[Kind];
  body: Body;
  hp: number;
  armor = 0;
  shield = 0;
  state: EnemyState = 'SPAWN';
  timer = 0;
  cooldown = 0;
  think = 0;
  flash = 0;
  stability = 0;
  facing = new Vec3(0, 0, 1);
  intent = new Vec3();
  origin = new Vec3();
  aimY = 0;
  slam = false;
  nextSlam = 0;
  burst = 0;
  chargeScale = 1;
  volatileCore = false;
  range = 0;
  duration = 0;
  credit?: Credit;
  lastHits = new Map<number, number>();
  lastPosition = new Vec3();
  blocked = 0;
  constructor(kind: Kind, id: number, pos: Vec3) {
    this.kind = kind;
    this.id = id;
    this.spec = { ...units[kind] };
    this.hp = this.spec.hp;
    this.body = new Body({
      mass: this.spec.mass,
      shape: new Sphere(this.spec.radius),
      position: pos,
      fixedRotation: true,
      material: new Material({ friction: 0, restitution: 0 }),
      collisionFilterGroup: 8,
      allowSleep: false,
      linearDamping: 0.17,
    });
    this.timer = 0.5 + (id % 6) * 0.12;
    this.cooldown = 0.9 + (id % 5) * 0.2;
    this.think = (id % 9) * 0.013;
    if (kind === 'guard') this.shield = combatRules.shield;
    if (kind === 'titan') this.armor = combatRules.armor;
  }
  get pos() {
    return this.body.position;
  }
  get alive() {
    return this.hp > 0;
  }
  get committed() {
    return this.state === 'TELEGRAPH' || this.state === 'ATTACK';
  }
  enter(state: EnemyState, time = 0) {
    this.state = state;
    this.timer = time;
    this.duration = time;
  }
}

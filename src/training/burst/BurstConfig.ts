import type { Vec3 } from 'cannon-es';
import type { MetalObject } from '../MetalObject.ts';
export const profiles = [
  {
    name: 'MAGNETIC BURST',
    radius: 8,
    damage: 20,
    cost: 26,
    heat: 20,
    cd: 5,
    force: 27,
    limit: 24,
    color: 0x4dffed,
  },
  {
    name: 'FOCUS BURST',
    radius: 14,
    damage: 35,
    cost: 22,
    heat: 25,
    cd: 4.5,
    force: 38,
    limit: 24,
    color: 0xff773d,
  },
  {
    name: 'MAGNETIC VORTEX',
    radius: 7,
    damage: 28,
    cost: 32,
    heat: 35,
    cd: 8,
    force: 34,
    limit: 16,
    color: 0x9e94ff,
  },
  {
    name: 'SHIELD EXPLOSION',
    radius: 6,
    damage: 15,
    cost: 24,
    heat: 30,
    cd: 6,
    force: 34,
    limit: 8,
    color: 0x60baff,
  },
  {
    name: 'OVERDRIVE BURST',
    radius: 14,
    damage: 65,
    cost: 48,
    heat: 60,
    cd: 12,
    force: 46,
    limit: 32,
    color: 0xffdf75,
  },
];
export const tuning = {
  propagation: 35,
  falloff: 0.68,
  maxSpeed: 36,
  maxImpulse: 1100,
  enemySpeed: 19,
  focusAngle: 70,
  vortexRange: 15,
  vortexTime: 1.8,
  chargeTime: 1.6,
  window: 4,
  depth: 6,
  decay: 0.75,
  impulseDecay: 0.8,
  cores: 12,
  coreDelay: 0.55,
  corePerStep: 2,
  playerFraction: 0.25,
  radiusScale: 1,
  focusScale: 1,
  damageScale: 1,
  shieldScale: 1,
  coreScale: 1,
  costScale: 1,
  heatScale: 1,
  cooldownScale: 1,
  perfectDamage: 1.35,
  perfectForce: 1.25,
  perfectArmor: 1.2,
  perfectScore: 1.5,
  visual: 1,
  volume: 1,
};
export type BurstRules = typeof tuning;
export const cores = {
  scout: [2, 12],
  striker: [3, 22],
  gunner: [3, 25],
  guard: [3.5, 30],
  titan: [5, 55],
  drone: [1.5, 8],
};
export const chainTitles = [
  '',
  '',
  'DOUBLE IMPACT',
  'MAGNETIC LINK',
  'CASCADE STRIKE',
  'IRON CATASTROPHE',
  'TOTAL ANNIHILATION',
];
export type AttackRoot = {
  id: number;
  owner: 'player';
  until: number;
  perfect: boolean;
  full: boolean;
  cores: number;
  rules: BurstRules;
};
export type BurstCue =
  | 'pulse'
  | 'cone'
  | 'vortex'
  | 'implode'
  | 'overdrive'
  | 'burstCharge'
  | 'full'
  | 'core'
  | 'fuse'
  | 'cascade'
  | 'discharge'
  | 'perfectBurst'
  | 'scatter'
  | 'invalid';
export const burstLabels: Partial<Record<BurstCue, string>> = {
  pulse: 'MAGNETIC BURST',
  cone: 'FOCUS BURST',
  vortex: 'VORTEX ACTIVE',
  implode: 'VORTEX COLLAPSE',
  overdrive: 'OVERDRIVE BURST',
  full: 'OVERDRIVE READY',
  core: 'CORE DETONATION',
  cascade: 'CHAIN REACTION',
  discharge: 'SHIELD EXPLOSION',
  perfectBurst: 'PERFECT BURST',
  invalid: '방어막 금속 2개 필요',
};
export interface StructurePort {
  parts(): Iterable<{
    id: number;
    center: Vec3;
    durability: number;
    destructible: boolean;
  }>;
  impact(event: {
    id: number;
    root: number;
    impulse: number;
    damage: number;
    direction: Vec3;
    origin?: Vec3;
    credit?: import('../combat/Enemy.ts').Credit;
  }): void;
  registerScrap(m: MetalObject): void;
  disableAnchor(id: number): void;
  invalidateRoutes(): void;
}

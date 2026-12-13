import { config } from '../GameConfig.ts';

export const modes = [
  {
    name: 'IRON SHIELD',
    radius: 2.4,
    rpmDeg: 120,
    start: 10,
    drain: 4,
    heat: 1.4,
    armor: 1,
    color: 0x55ffd9,
  },
  {
    name: 'FORTRESS SHIELD',
    radius: 2.8,
    rpmDeg: 65,
    start: 15,
    drain: 7,
    heat: 1.8,
    armor: 1.75,
    color: 0x4194ff,
  },
  {
    name: 'BLADE ORBIT',
    radius: 3.2,
    rpmDeg: 240,
    start: 12,
    drain: 8,
    heat: 7,
    armor: 0.68,
    color: 0xff823f,
  },
  {
    name: 'FOCUS SHIELD',
    radius: 2.5,
    rpmDeg: 0,
    start: 8,
    drain: 3,
    heat: 0.9,
    armor: 1.12,
    color: 0xb3ffff,
  },
] as const;
export const defaults = {
  slots: config.slots,
  capacity: config.capacity,
  speed: 1,
  upkeep: 1,
  form: 0.6,
  change: 0.45,
  cooldown: 1,
  durability: 1,
  perfect: 0.25,
  counterDamage: 1.35,
  counterThreshold: 60,
  counterWindow: 5,
  refill: 0.48,
  stability: 1,
  arc: 100,
  bladeDamage: 1,
  bladeLimit: 26,
  bladeInterval: 0.45,
  minParts: 2,
};
export type ShieldUpgrades = Partial<typeof defaults>;
const health: Record<string, number> = {
  '볼트 묶음': 10,
  베어링: 10,
  기어: 20,
  '금속 파편': 25,
  쇠파이프: 35,
  철판: 60,
  '철제 의자': 45,
  '금속 상자': 90,
  '소형 모터': 80,
  드럼통: 100,
  '철제 바리케이드': 140,
  '철골 빔': 180,
  '대형 기계 부품': 220,
  '자동차 엔진': 240,
  '자동차 잔해': 310,
  '철제 컨테이너': 400,
  '방패 잔해': 105,
  '로봇 팔': 65,
  '로봇 다리': 78,
  '코어 케이스': 40,
  '금속 장갑': 96,
};
export function durability(name: string, mass: number) {
  return health[name] ?? Math.ceil(12 + mass * 3);
}
export type GuardState =
  | 'INACTIVE'
  | 'FORMING'
  | 'ACTIVE'
  | 'RECONFIGURING'
  | 'DAMAGED'
  | 'COUNTER_READY'
  | 'RELEASING'
  | 'COLLAPSED'
  | 'COOLDOWN';
export type GuardCue =
  | 'form'
  | 'place'
  | 'block'
  | 'brace'
  | 'damage'
  | 'shatter'
  | 'collapse'
  | 'rebuild'
  | 'perfect'
  | 'primed'
  | 'counter'
  | 'disengage'
  | 'shortage';
export const guardMessages: Record<GuardCue, string> = {
  form: 'SHIELD ACTIVATED',
  place: '',
  block: 'BLOCK',
  brace: 'BLOCK',
  damage: 'SHIELD DAMAGED',
  shatter: 'SHIELD BREAK',
  collapse: 'SHIELD BREAK',
  rebuild: 'SHIELD REBUILD',
  perfect: 'PERFECT GUARD',
  primed: 'COUNTER READY',
  counter: 'MAGNET COUNTER',
  disengage: '',
  shortage: '금속 2개 이상 필요',
};

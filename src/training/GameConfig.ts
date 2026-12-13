export const config = {
  halfSize: 30,
  step: 1 / 120,
  gravity: -14,
  topSpeed: 36,
  moveSpeed: 6.5,
  sprintSpeed: 10,
  acceleration: 30,
  braking: 35,
  airControl: 0.55,
  grapple: {
    cost: 18,
    heat: 10,
    cd: 1.4,
    range: 24,
    speed: 22,
    acceleration: 88,
    stop: 2,
    duration: 1.8,
  },
  dash: {
    cost: 10,
    heat: 7,
    cd: 0.9,
    speed: 24,
    duration: 0.28,
    charges: 2,
    refill: 2.5,
  },
  vault: { cost: 15, heat: 9, cd: 1.8, vertical: 8, horizontal: 12 },
  shotCarry: 0.18,
  hp: 100,
  energy: 100,
  regen: 10,
  regenDelay: 0.65,
  pullCost: 8,
  repelCost: 12,
  cooldown: 0.35,
  range: 12,
  slots: 8,
  maxMass: 60,
  capacity: 120,
  grace: 1.5,
  spring: 90,
  maxForce: 3800,
  minShot: 20,
  maxShot: 35,
  damage: 0.18,
  impactThreshold: 3.5,
  chargeStart: 0.8,
  chargeMax: 1.8,
  maxOutput: 1.8,
  chargedRange: 16,
  chargedMass: 120,
  chargedCapacity: 180,
  graceCost: 0.5,
  recovery: 0.7,
  heatMax: 100,
  heatWarning: 80,
  heatLock: 2,
  heatCool: 11,
  pullHeat: 6,
  massHeat: 16,
  spread: 35,
};
export type Piece = {
  shape: 'box' | 'cylinder' | 'sphere';
  size: [number, number, number];
  at: [number, number, number];
  color: number;
};
export const box = (
  w: number,
  h: number,
  d: number,
  color: number,
  x = 0,
  y = 0,
  z = 0
): Piece => ({ shape: 'box', size: [w, h, d], at: [x, y, z], color });
export const cylinder = (
  diam: number,
  h: number,
  color: number,
  x = 0,
  y = 0,
  z = 0
): Piece => ({
  shape: 'cylinder',
  size: [diam, h, diam],
  at: [x, y, z],
  color,
});
export const steel = 0x7e969c,
  light = 0xb4c1b9,
  iron = 0x36464b,
  orange = 0xb96b37;
export type MetalSpec = {
  name: string;
  mass: number;
  damage: number;
  parts: Piece[];
  bounce?: number;
  spin?: number;
};
export const pullModes = ['자동', '정밀', '집중'] as const;
export const attacks = [
  { name: '정밀 단발', icon: 'Ⅰ', cost: 6, cd: 0.25, heat: 4, factor: 1 },
  { name: '고속 연사', icon: '≋', cost: 3, cd: 0.12, heat: 5, factor: 0.9 },
  { name: '산탄', icon: '⋔', cost: 14, cd: 0.7, heat: 12, factor: 0.94 },
  { name: '중량 발사', icon: '◆', cost: 22, cd: 1.2, heat: 23, factor: 1.25 },
  { name: '일제 발사', icon: '⋙', cost: 28, cd: 1.5, heat: 30, factor: 1 },
] as const;
export const catalog: MetalSpec[] = [
  {
    name: '볼트 묶음',
    mass: 0.5,
    damage: 0.8,
    spin: 0.4,
    parts: [
      cylinder(0.16, 0.45, steel, -0.11),
      cylinder(0.16, 0.45, light, 0.11),
      box(0.47, 0.12, 0.22, iron),
    ],
  },
  {
    name: '베어링',
    mass: 1,
    damage: 0.85,
    bounce: 0.78,
    spin: 0.05,
    parts: [
      {
        shape: 'sphere',
        size: [0.42, 0.42, 0.42],
        at: [0, 0, 0],
        color: light,
      },
    ],
  },
  {
    name: '기어',
    mass: 2,
    damage: 1,
    spin: 0.12,
    parts: [
      cylinder(0.59, 0.18, iron),
      box(0.79, 0.18, 0.18, steel),
      box(0.18, 0.18, 0.79, steel),
      cylinder(0.22, 0.34, light),
    ],
  },
  {
    name: '금속 파편',
    mass: 3,
    damage: 0.88,
    spin: 0.6,
    parts: [
      box(0.62, 0.1, 0.24, light),
      box(0.24, 0.14, 0.46, steel, 0.16, 0.02, 0.1),
    ],
  },
  {
    name: '쇠파이프',
    mass: 5,
    damage: 1.15,
    parts: [cylinder(0.28, 1.65, steel)],
  },
  {
    name: '철판',
    mass: 8,
    damage: 0.95,
    parts: [box(1.65, 0.17, 1.05, steel)],
  },
  {
    name: '철제 의자',
    mass: 10,
    damage: 0.92,
    parts: [
      box(0.75, 0.12, 0.74, steel),
      box(0.75, 0.67, 0.12, iron, 0, 0.34, -0.32),
      ...[-0.29, 0.29].flatMap((x) =>
        [-0.28, 0.28].map((z) => box(0.09, 0.66, 0.09, steel, x, -0.35, z))
      ),
    ],
  },
  {
    name: '금속 상자',
    mass: 15,
    damage: 1,
    parts: [box(1.1, 0.95, 1.1, iron), box(1.13, 0.1, 1.13, light, 0, 0.32)],
  },
  {
    name: '소형 모터',
    mass: 20,
    damage: 1.05,
    parts: [
      cylinder(0.83, 0.72, steel),
      box(1, 0.2, 0.84, iron, 0, -0.38),
      cylinder(0.24, 0.43, light, 0, 0.47),
    ],
  },
  {
    name: '드럼통',
    mass: 25,
    damage: 0.95,
    parts: [
      cylinder(0.88, 1.3, orange),
      cylinder(0.92, 0.09, iron, 0, 0.37),
      cylinder(0.92, 0.09, iron, 0, -0.37),
    ],
  },
  {
    name: '철제 바리케이드',
    mass: 35,
    damage: 0.94,
    parts: [
      box(2.25, 0.72, 0.28, orange),
      ...[-0.8, 0.8].map((x) => box(0.32, 0.24, 1, iron, x, -0.43)),
    ],
  },
  {
    name: '철골 빔',
    mass: 45,
    damage: 1.05,
    parts: [
      box(3.2, 0.48, 0.12, steel),
      box(3.2, 0.12, 0.58, iron, 0, 0.27),
      box(3.2, 0.12, 0.58, iron, 0, -0.27),
    ],
  },
  {
    name: '대형 기계 부품',
    mass: 60,
    damage: 1.2,
    parts: [
      box(1.6, 0.95, 1.12, iron),
      cylinder(0.8, 0.72, steel, 0.45, 0.5),
      box(0.52, 0.4, 1.48, orange, -0.58, 0.35),
    ],
  },
  {
    name: '자동차 엔진',
    mass: 80,
    damage: 1.24,
    parts: [
      box(1.3, 0.85, 1.15, iron),
      ...[-0.45, 0, 0.45].map((x) => cylinder(0.34, 0.77, steel, x, 0.47)),
      box(1.72, 0.22, 0.31, orange, 0, 0, 0.65),
    ],
  },
  {
    name: '자동차 잔해',
    mass: 120,
    damage: 1.28,
    parts: [
      box(2, 0.72, 3.6, steel),
      box(1.6, 0.61, 1.8, iron, 0, 0.6, -0.2),
      box(1.84, 0.23, 0.94, orange, 0, 0.37, 1.28),
    ],
  },
  {
    name: '철제 컨테이너',
    mass: 200,
    damage: 1.32,
    parts: [
      box(2.4, 2.2, 4.3, iron),
      ...[-1.5, -0.5, 0.5, 1.5].map((z) =>
        box(2.47, 2.24, 0.12, steel, 0, 0, z)
      ),
    ],
  },
];
export const posts = [
  [-12, -12],
  [12, -12],
  [-12, 12],
  [12, 12],
];
export const targets = [
  { name: '경량', x: 0, z: -7, hp: 75, armor: 0.9 },
  { name: '중량', x: -7, z: -9, hp: 160, armor: 1.25 },
  { name: '강화 장갑', x: 8, z: -10, hp: 300, armor: 1.6 },
  { name: '원거리', x: 0, z: -23, hp: 140, armor: 1 },
  { name: '이동 표적', x: 0, z: 15, hp: 120, armor: 1 },
  { name: '군집 A', x: -4, z: -10, hp: 65, armor: 1 },
  { name: '군집 B', x: -2, z: -11, hp: 65, armor: 1 },
  { name: '연쇄 표적', x: 19, z: 4, hp: 180, armor: 1.15 },
];

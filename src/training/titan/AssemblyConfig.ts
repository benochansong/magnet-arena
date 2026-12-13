import type { MetalObject } from '../MetalObject.ts';
export const tuning = {
  capacity: 120,
  slots: 8,
  power: 1,
  durability: 1,
  assemblyTime: 1,
  cost: 1,
  lifetime: 1,
  interval: 1,
  shock: 4,
  roll: 1,
  blade: 1,
  combo: 1,
  charge: 0.9,
  golemHP: 1,
  golemTime: 1,
  tornado: 5,
  defense: 0.4,
};
export type TitanRules = typeof tuning;
function plan(
  name: string,
  icon: string,
  mass: number,
  count: number,
  build: number,
  cost: number,
  cd: number,
  life: number,
  damage: number,
  range: number,
  interval: number,
  attack: number,
  drain: number,
  heat: number,
  armor: number,
  match: RegExp,
  sound: number
) {
  return {
    name,
    icon,
    mass,
    count,
    build,
    cost,
    cd,
    life,
    damage,
    range,
    interval,
    attack,
    drain,
    heat,
    armor,
    match,
    sound,
  };
}
export const plans = [
  plan(
    'TITAN HAMMER',
    '⚒',
    40,
    3,
    1.1,
    25,
    5,
    15,
    95,
    5,
    1.8,
    8,
    0,
    10,
    1.2,
    /상자|드럼|철골|기계/,
    78
  ),
  plan(
    'IRON SPHERE',
    '◉',
    35,
    4,
    0.9,
    20,
    4,
    15,
    75,
    24,
    1,
    10,
    0,
    8,
    1.3,
    /드럼|파편|베어링/,
    123
  ),
  plan(
    'MAGNETIC BLADE',
    '◩',
    25,
    3,
    0.8,
    20,
    4,
    18,
    65,
    5.5,
    0.85,
    5,
    0,
    5,
    0.9,
    /철판|철골|파이프|배관/,
    594
  ),
  plan(
    'TITAN FIST',
    '✊',
    30,
    3,
    0.7,
    18,
    4,
    15,
    45,
    7,
    0.55,
    4,
    0,
    4,
    1,
    /상자|기계|장갑/,
    143
  ),
  plan(
    'RAIL CANNON',
    '◎',
    55,
    4,
    1.3,
    30,
    6,
    20,
    110,
    35,
    1.5,
    12,
    0,
    14,
    1,
    /모터|파이프|배관|철골/,
    935
  ),
  plan(
    'IRON GOLEM',
    '♜',
    75,
    5,
    1.5,
    40,
    10,
    25,
    30,
    2.5,
    1.2,
    0,
    2,
    1,
    1.4,
    /모터|장갑|기어|볼트|기계/,
    93
  ),
  plan(
    'METAL TORNADO',
    '≋',
    45,
    6,
    1,
    30,
    8,
    7,
    15,
    5,
    0.5,
    0,
    5,
    1,
    0.85,
    /기어|볼트|파편/,
    375
  ),
  plan(
    'TITAN ARMOR',
    '⬢',
    60,
    5,
    1.4,
    35,
    10,
    20,
    62,
    4,
    0.78,
    6,
    3,
    6,
    1.25,
    /철판|장갑|기계|패널/,
    104
  ),
];
export const combos = [
  'TITAN CRUSH',
  'IRON RAMPAGE',
  'BLADE DANCER',
  'TITAN BOXER',
  'MAGNETIC MARKSMAN',
  'GOLEM COMMANDER',
  'METAL CATASTROPHE',
  'TITAN DOMINATION',
];
export const clamp = (v: number, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, v));
export const massOf = (list: MetalObject[]) =>
  list.reduce((t, m) => t + m.mass, 0);
export function select(list: MetalObject[], index: number) {
  const plan = plans[index],
    ammo: MetalObject[] = [];
  const parts = [...list].sort(
    (a, b) =>
      Number(plan.match.test(b.spec.name)) -
        Number(plan.match.test(a.spec.name)) || b.mass - a.mass
  );
  if (index === 4)
    for (const m of [...parts].sort((a, b) => a.mass - b.mass)) {
      if (
        parts.length <= plan.count ||
        m.mass > 35 ||
        massOf(parts) - m.mass < plan.mass
      )
        break;
      parts.splice(parts.indexOf(m), 1);
      ammo.push(m);
    }
  return { parts, ammo };
}
export function profile(list: MetalObject[], index: number, rules: TitanRules) {
  const plan = plans[index],
    mass = massOf(list),
    n = Math.max(1, list.length);
  const affinity = list.filter((m) => plan.match.test(m.spec.name)).length / n;
  const plates =
    list.filter((m) => /판|장갑|패널/.test(m.spec.name)).length / n;
  const long =
    list.filter((m) => /철골|파이프|배관/.test(m.spec.name)).length / n;
  const load = clamp((mass - plan.mass) / 80, -0.5, 1);
  const size = clamp(0.96 + load * 0.15 + plates * 0.16, 0.8, 1.22);
  const damage =
    plan.damage *
    rules.power *
    clamp(0.95 + 0.23 * load + 0.15 * affinity, 0.6, 1.4);
  const range =
    plan.range *
    (index === 2 ? rules.blade : 1) *
    (index === 4 || index === 1
      ? 1
      : clamp(1 + long * 0.15 + load * 0.04, 0.95, 1.18));
  const durability =
    plan.armor *
    rules.durability *
    (1 + 0.15 * affinity) *
    (index === 5 ? rules.golemHP : 1);
  const hp = list.reduce((v, m) => v + m.durability, 0) * durability;
  return {
    mass,
    affinity,
    plates,
    size,
    damage,
    range,
    durability,
    hp,
    interval: plan.interval * rules.interval * (1 + 0.14 * load),
    cost: plan.attack * (1 + 0.12 * load),
  };
}

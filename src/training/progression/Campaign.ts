import type { Kind } from '../combat/EnemyConfig.ts';
export type Mode = 'campaign' | 'endless';
export const levels = {
  easy: {
    hp: 0.8,
    damage: 0.7,
    speed: 0.9,
    interval: 1.2,
    elite: 0.6,
    prep: 15,
    score: 0.8,
    cap: 18,
    supply: 10,
  },
  normal: {
    hp: 1,
    damage: 1,
    speed: 1,
    interval: 1,
    elite: 1,
    prep: 12,
    score: 1,
    cap: 18,
    supply: 8,
  },
  hard: {
    hp: 1.15,
    damage: 1.2,
    speed: 1.05,
    interval: 0.9,
    elite: 1.35,
    prep: 10,
    score: 1.3,
    cap: 25,
    supply: 7,
  },
  nightmare: {
    hp: 1.3,
    damage: 1.4,
    speed: 1.1,
    interval: 0.8,
    elite: 1.7,
    prep: 8,
    score: 1.6,
    cap: 25,
    supply: 6,
  },
};
export type Level = keyof typeof levels;
export type Settings = {
  mode: Mode;
  level: Level;
  cinematic?: boolean;
  officialBoss?: boolean;
  lesson?: number;
  unit?: number;
  blue?: number;
  test?: number;
  start?: number;
  mission?: number;
  arena?: number;
  practice?: boolean;
  challenge?: boolean;
  bossPhase?: number;
  build?: number;
};
import { quotas, trials as worlds, hints, names } from '../world/Worlds.ts';
export const stages = [
  ['ABANDONED FACTORY', 19, 'IRON_GUARDIAN', '기본 자력 · 추격전', 60],
  ['SCRAP CITY', 23, 'SCRAP_BEHEMOTH', '방패 · 중장갑 돌파', 64],
  ['MAGNET LAB', 20, 'NULL_FIELD', '자력 저항 · 원거리전', 68],
  ['THUNDER REACTOR', 21, 'THUNDER_COLOSSUS', '연쇄 폭발 · 다방향 방어', 72],
  ['THE CORE', 24, 'MAGNET_OVERLORD', '복합 엘리트 · 전면전', 76],
].map(([name, layout, boss, hint, count], i) => ({
  id: i + 1,
  name: names[i],
  arena: names[i].replaceAll(' ', '_'),
  layout: Number(layout),
  hint: hints[i],
  count: quotas[i].reduce((a, b) => a + b, 0),
  boss: {
    id: String(boss),
    kind: 'titan' as Kind,
    temporary: false,
    clear: 'boss-and-support',
    points: [2000, 3000, 4000, 5000, 10000][i],
  },
}));
export const traits = [
  'OVERCHARGED',
  'REINFORCED',
  'SWIFT',
  'MAGNET RESISTANT',
  'VOLATILE CORE',
  'REGENERATOR',
  'COMMANDER',
  'DISRUPTOR',
] as const;
export type Trait = (typeof traits)[number];
export const missions = [
  'EXTERMINATION',
  'SURVIVE',
  'CORE DEFENSE',
  'ELITE HUNT',
  'TIME ATTACK',
  'MAGNETIC HARVEST',
];
const groups: Record<string, Kind[]> = {
  S: ['scout'],
  X: ['scout', 'gunner'],
  A: ['scout', 'striker', 'scout'],
  R: ['gunner', 'drone', 'drone'],
  C: ['guard', 'gunner'],
  D: ['titan', 'striker', 'striker', 'scout'],
  E: ['scout', 'drone', 'drone'],
  F: ['scout', 'gunner', 'striker', 'drone', 'guard', 'titan', 'drone'],
  B: ['scout', 'drone', 'gunner', 'striker', 'guard'],
};
const rows: [string, number, string, number, string][] = [
  ['FIRST CONTACT', 4, 'S', 0, ''],
  ['IRON HUNT', 6, 'A', 0, ''],
  ['CROSS FIRE', 8, 'X', 4, 'ENERGY SURGE'],
  ['FACTORY ASSAULT', 10, 'F', 3, 'ELITE ALERT'],
  ['IRON GUARDIAN', 5, 'B', 0, ''],
  ['SCRAP INVASION', 10, 'A', 5, 'METAL RAIN'],
  ['SHIELD WALL', 12, 'C', 0, 'EMERGENCY REINFORCEMENT'],
  ['HEAVY IMPACT', 12, 'D', 4, 'ENERGY SURGE'],
  ['SCRAP STORM', 15, 'F', 1, 'ELITE ALERT'],
  ['SCRAP BEHEMOTH', 7, 'B', 0, ''],
  ['LAB BREACH', 14, 'R', 0, 'EMERGENCY REINFORCEMENT'],
  ['MAGNETIC RESISTANCE', 16, 'F', 3, 'ELITE ALERT'],
  ['CONTAINMENT FAILURE', 18, 'F', 5, 'STRUCTURE FAILURE'],
  ['EXPERIMENT X', 20, 'F', 2, 'ENERGY SURGE'],
  ['NULL FIELD', 9, 'B', 0, ''],
  ['REACTOR ASSAULT', 18, 'D', 0, 'STRUCTURE FAILURE'],
  ['THUNDER SWARM', 22, 'E', 1, 'METAL RAIN'],
  ['CHAIN CATASTROPHE', 24, 'F', 5, 'STRUCTURE FAILURE'],
  ['CRITICAL OVERLOAD', 26, 'F', 3, 'ELITE ALERT'],
  ['THUNDER COLOSSUS', 10, 'B', 0, 'ENERGY SURGE'],
  ['CORE INVASION', 24, 'F', 2, 'METAL RAIN'],
  ['METAL APOCALYPSE', 28, 'D', 4, 'EMERGENCY REINFORCEMENT'],
  ['MAGNETIC WAR', 30, 'E', 1, 'ENERGY SURGE'],
  ['TOTAL ANNIHILATION', 35, 'F', 3, 'ELITE ALERT'],
  ['MAGNET OVERLORD', 12, 'B', 0, 'ENERGY SURGE'],
];
export type Order = {
  kind: Kind;
  traits: Trait[];
  boss: boolean;
  mark: boolean;
};
export function wavePlan(n: number, settings: Settings) {
  const stage =
      stages[
        settings.mode === 'endless' && settings.arena
          ? settings.arena - 1
          : Math.floor((n - 1) / 5) % 5
      ],
    level = levels[settings.level],
    boss = n % 5 === 0;
  const row = n <= 25 ? n - 1 : boss ? 24 : 20 + ((n + Math.floor(n / 5)) % 4);
  const [name, budget, key, type, event] = rows[row];
  const mission =
    settings.test === 37
      ? (settings.mission ?? type)
      : n > 25 && !boss
        ? (n + Math.floor(n / 5)) % 6
        : type;
  const total =
    n <= 25
      ? budget
      : boss
        ? 16
        : Math.min(42, 28 + Math.floor((n - 25) / 2) + row - 20);
  const growth = Math.min(n - 1, settings.mode === 'endless' ? 30 : 24);
  const roster: Order[] = [];
  const eliteCount =
    settings.test === 36
      ? 8
      : n < 4
        ? 0
        : Math.max(
            Number(boss || mission === 3 || event === 'ELITE ALERT'),
            Math.floor(total * (0.045 + growth * 0.005) * level.elite)
          );
  const kinds = groups[key];
  for (let i = 0; i < total; i++) {
    const chief = boss && i === 0;
    let kind = chief
      ? stage.boss.kind
      : kinds[(boss ? i - 1 : i) % kinds.length];
    const elite =
      Math.floor((i * eliteCount) / total) <
        Math.floor(((i + 1) * eliteCount) / total) || i === 0;
    const powers: Trait[] = [];
    if (eliteCount && elite && i !== total - 1) {
      const index =
        settings.test === 36
          ? Math.floor(((i + 1) * eliteCount) / total)
          : n === 12 && i === 0
            ? 3
            : (n + i + stage.id) % 8;
      powers.push(traits[index]);
      if (n >= 16 && (i % 2 === 0 || growth >= 24))
        powers.push(traits[(index + 4) % 8]);
    }
    if (mission === 2 && !chief && i % 3 === 0)
      kind = i % 2 ? 'guard' : 'scout';
    roster.push({
      kind,
      traits: powers,
      boss: chief,
      mark: mission === 3 && i === 0,
    });
  }
  return {
    n,
    name: boss ? stage.boss.id.replaceAll('_', ' ') : name,
    stage,
    boss,
    total,
    roster,
    mission,
    event,
    final: n >= 11,
    limit:
      mission === 1
        ? Math.min(60, 18 + total * 1.3)
        : mission === 4
          ? total * 3 + 10
          : 0,
    hp: level.hp * (1 + 0.02 * growth),
    damage: level.damage * (1 + 0.008 * growth),
    speed: level.speed,
    interval: level.interval * (1 - 0.005 * growth),
    cap: Math.min(level.cap, 5 + Math.floor(n * (level.cap === 25 ? 1 : 0.65))),
    prep: Math.max(
      6,
      level.prep -
        (settings.mode === 'endless' ? Math.min(5, Math.floor(n / 6)) : 0)
    ),
    supply: level.supply,
  };
}
export type Plan = ReturnType<typeof wavePlan>;
import { trials } from '../evolution/Database.ts';
import { tests as bossTests } from '../boss/Patterns.ts';
export const scenarios = [
  'WAVE FLOW',
  'DIFFICULTY SCALE',
  'ELITE WAR',
  'SPECIAL MISSION',
  'SUPPLY CHECK',
  'STAGE TRANSITION',
  'BOSS INTERFACE',
  'ENDLESS SURVIVAL',
  'FULL CAMPAIGN',
  ...trials,
  ...worlds,
  ...bossTests,
  'CHARACTER REMASTER',
  'METAL MATERIAL',
  'WORLD LIGHTING',
  'MAGNETIC EFFECTS',
  'SHIELD REMASTER',
  'BURST OVERDRIVE',
  'TITAN ASSEMBLY FX',
  'IMPACT MASTER',
  'DESTRUCTION FX',
  'AUDIO OVERHAUL',
  'BOSS CINEMATIC',
  'FINAL OVERDRIVE',
  'GRAPHICS QUALITY',
  'VISUAL STRESS TEST',
  'FULL REMASTER CAMPAIGN',
];
export const starts = [
  1, 1, 19, 14, 1, 5, 10, 31, 1, 1, 20, 6, 17, 7, 6, 16, 16, 11, 18, 19, 1, 31,
  1, 6, 11, 16, 21, 23, 5, 31, 1, 5, 10, 15, 20, 25, 5, 25, 25, 20, 25, 1, 25,
  1, 6, 11, 1, 7, 16, 6, 12, 6, 16, 5, 25, 1, 25, 1,
];

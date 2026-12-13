import { levels, type Settings } from './Campaign.ts';
export class Stats {
  weaponDamage = Array<number>(8).fill(0);
  golemKills = 0;
  different = 0;
  heavy = 0;
  units = Array<number>(6).fill(0);
  weaponKills = Array<number>(8).fill(0);
  assembled = Array<number>(8).fill(0);
  stageScores = Array<number>(5).fill(0);
  bossWins = Array<number>(5).fill(0);
  shieldDamage = 0;
  counterDamage = 0;
  blocks = 0;
  time = 0;
  cleared = 0;
  kills = 0;
  elites = 0;
  bosses = 0;
  dealt = 0;
  taken = 0;
  combo = 0;
  chain = 0;
  perfect = 0;
  bursts = 0;
  collections = 0;
  unique = 0;
  mass = 0;
  uniqueMass = 0;
  structures = 0;
  assemblies = 0;
  missions = 0;
  moves = 0;
  shieldTime = 0;
  raw = 0;
  weapons = Array<number>(8).fill(0);
  attacks = Array<number>(5).fill(0);
  get style() {
    const styles: [string, number][] = [
      [
        'MAGNET MASTER',
        this.attacks.filter((n) => n > 0).length * 2 +
          Math.min(4, this.unique / 4),
      ],
      [
        'TITAN DESTROYER',
        this.assemblies * 4 +
          this.attacks[3] +
          this.weapons.reduce((a, b) => a + b, 0) / 4,
      ],
      ['IRON GUARDIAN', this.perfect * 3 + this.shieldTime / 4],
      ['SPEED DEMON', this.moves],
      ['CHAIN OVERLORD', this.chain * 2 + this.bursts],
      ['ARENA BREAKER', this.structures * 3 + this.uniqueMass / 70],
    ];
    return styles.sort((a, b) => b[1] - a[1])[0][0];
  }
}
export const grades: [number, string][] = [
  [95, 'SSS'],
  [85, 'SS'],
  [72, 'S'],
  [55, 'A'],
  [35, 'B'],
  [0, 'C'],
];
export function rating(s: Stats, settings: Settings, won: boolean) {
  const points = Math.floor(
    (won || (settings.mode === 'endless' && s.cleared >= 25) ? 20 : 0) +
      Math.min(25, s.cleared) +
      Math.min(25, s.raw / 4000) +
      Math.min(15, s.missions * 1.5) +
      Math.min(10, s.dealt / (s.taken + 100) / 4) +
      levels[settings.level].score * 6
  );
  return { points, grade: grades.find(([min]) => points >= min)![1] };
}
export type Hook =
  | 'onWaveClear'
  | 'onStageClear'
  | 'onEliteDefeated'
  | 'onBossDefeated'
  | 'onRewardGranted'
  | 'onUpgradeOpportunity';
export type RunEvent = { hook: Hook; id: string; wave: number; points: number };
export class Rewards {
  stats = new Stats();
  listeners = new Set<(e: RunEvent) => void>();
  seen = new Set<string>();
  wave = 0;
  prefix = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  start(n: number) {
    this.wave = n;
    this.seen.clear();
  }
  emit(hook: Hook, reason: string, points = 0) {
    const id = [this.prefix, this.wave, hook, reason].join('/');
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    if (hook === 'onRewardGranted') this.stats.raw += points;
    for (const fn of this.listeners) fn({ hook, id, wave: this.wave, points });
    return true;
  }
  grant(reason: string, points: number) {
    return this.emit('onRewardGranted', reason, points);
  }
}

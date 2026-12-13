import { bosses } from '../boss/Patterns.ts';
import { cards, combos } from '../evolution/Database.ts';
import { plans } from '../titan/AssemblyConfig.ts';
import { units } from '../combat/EnemyConfig.ts';
import type { Records } from '../progression/Records.ts';
import type { SurvivalRun } from '../progression/SurvivalRun.ts';
import { grades, rating } from '../progression/Stats.ts';
export const profileKey = 'magnet-arena:command';
export const visualKey = 'magnet-arena:visual';
export function read(key: string) {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(key) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
export function save(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
const num = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0;
export const awards = [
  ['FIRST CONTACT', 'normal', 1, '일반 기체 처치', 'Defeat a standard unit'],
  [
    'MAGNET APPRENTICE',
    'lessons',
    2,
    '교육 02·03 완료',
    'Complete lessons 02 and 03',
  ],
  [
    'METAL COLLECTOR',
    'collect',
    100,
    '서로 다른 금속 수집',
    'Capture unique metals',
  ],
  [
    'HEAVY IMPACT',
    'heavy',
    50,
    '25kg 이상 공격으로 처치',
    'Defeat units with 25kg+ hits',
  ],
  ['PERFECT GUARDIAN', 'perfect', 50, '완벽 방어', 'Perfect guards'],
  ['SHIELD MASTER', 'blocks', 100, '방어막 차단', 'Block attacks'],
  ['CHAIN REACTION', 'chain', 4, '최대 연쇄', 'Best chain'],
  ['CHAIN APOCALYPSE', 'chain', 6, '최대 연쇄', 'Best chain'],
  ['ARENA BREAKER', 'destroyed', 100, '구조물 파괴', 'Break structures'],
  ['RECYCLING MASTER', 'reuse', 1000, '고유 잔해 회수 kg', 'Unique salvage kg'],
  ['TITAN ENGINEER', 'built', 8, '다른 설계도 조립', 'Distinct assemblies'],
  ['HAMMER MASTER', 'hammer', 100, '망치로 처치', 'Hammer kills'],
  ['GOLEM COMMANDER', 'golem', 100, '골렘으로 처치', 'Golem kills'],
  ['TITAN ASCENSION', 'armor', 30, '장갑 상태 처치', 'Armored kills'],
  ...bosses.map(
    (b, i) =>
      [b + ' DEFEATED', 'boss' + i, 1, '보스 격파', 'Defeat boss'] as const
  ),
  ['EVOLUTION MASTER', 'legend', 1, '전설 능력 획득', 'Find a legendary'],
  ['SYNERGY MASTER', 'links', 12, '시너지 발견', 'Discover synergies'],
  [
    'SURVIVAL 25',
    'survived',
    25,
    '무한 생존 완료 웨이브',
    'Endless waves cleared',
  ],
  [
    'SURVIVAL 50',
    'survived',
    50,
    '무한 생존 완료 웨이브',
    'Endless waves cleared',
  ],
  [
    'MASTER OF MAGNETISM',
    'nightmare',
    1,
    '악몽 캠페인 승리',
    'Win Nightmare campaign',
  ],
] as const;
export class Profile {
  version = 1;
  lessons: number[] = [];
  done: string[] = [];
  n: Record<string, number> = Object.create(null);
  writable = true;
  constructor(v = read(profileKey)) {
    this.writable = !(num(v.version) > this.version);
    if (!this.writable) return;
    this.lessons = Array.from({ length: 12 }, (_, i) => i + 1).filter(
      (x) => Array.isArray(v.lessons) && v.lessons.includes(x)
    );
    this.done = awards
      .map((a) => a[0])
      .filter((x) => Array.isArray(v.done) && v.done.includes(x));
    for (const [k, val] of Object.entries(v.n ?? {}))
      if (/^[\w .:/-]{1,80}$/.test(k)) this.n[k] = num(val);
  }
  get(k: string) {
    return this.n[k] ?? 0;
  }
  add(k: string, num = 1) {
    this.n[k] = this.get(k) + num;
  }
  best(k: string, v: number) {
    this.n[k] = Math.max(v, this.get(k));
  }
  commit() {
    return this.writable && save(profileKey, this);
  }
  totals(rec: Records) {
    const m = rec.meta;
    return {
      ...this.n,
      lessons: this.lessons.filter((x) => x === 2 || x === 3).length,
      perfect: m.perfect,
      destroyed: m.destroyed,
      chain: m.chain,
      golem: m.golem,
      legend: m.legend,
      links: m.links.length,
      built: plans.filter((_, i) => this.get('built' + i)).length,
    } as Record<string, number>;
  }
  unlock(rec: Records) {
    const totals = this.totals(rec),
      fresh = awards
        .filter(
          ([id, key, n]) => !this.done.includes(id) && (totals[key] ?? 0) >= n
        )
        .map((a) => a[0]);
    this.done.push(...fresh);
    this.commit();
    return fresh;
  }
  finish(r: SurvivalRun, rec: Records, qa: boolean) {
    if (
      qa ||
      !r.over ||
      saved.has(r) ||
      r.settings.practice ||
      (r.settings.test && !r.settings.officialBoss)
    )
      return [];
    saved.add(r);
    const t = r.stats,
      l = r.settings.level;
    if (r.settings.officialBoss) {
      const b = r.reports[0];
      if (!b?.won || r.phase !== 'VICTORY') return [];
      const id = 'duel' + bosses.indexOf(b.name) + l;
      this.add(id);
      this.best(id + 'points', r.score);
      this.n[id + 'time'] = Math.min(this.get(id + 'time') || Infinity, b.time);
      this.n[id + 'taken'] =
        this.get(id) > 1 ? Math.min(this.get(id + 'taken'), b.taken) : b.taken;
      this.commit();
      return [];
    }
    for (const [k, v] of Object.entries({
      time: t.time,
      normal: t.kills - t.bosses,
      kills: t.kills,
      bosses: t.bosses,
      blocks: t.blocks,
      reuse: t.uniqueMass,
      collect: t.different,
      heavy: t.heavy,
      hammer: t.weaponKills[0],
      armor: t.weaponKills[7],
      assemblies: t.assemblies,
    }))
      this.add(k, v);
    for (const [i, v] of t.assembled.entries()) if (v) this.add('built' + i);
    for (const [i, k] of Object.keys(units).entries()) this.add(k, t.units[i]);
    for (let i = 0; i < 5; i++) {
      this.add('boss' + i, t.bossWins[i]);
      if (r.settings.mode === 'campaign' && t.cleared >= 5 * (i + 1))
        this.best('stage' + i, t.stageScores[i]);
    }
    if (r.settings.mode === 'endless') {
      this.best('survived', t.cleared);
      this.best('end' + l, t.time);
    } else {
      this.best(
        'rating' + l,
        grades.length -
          grades.findIndex(
            (g) => g[1] === rating(t, r.settings, r.phase === 'VICTORY').grade
          )
      );
      if (l === 'nightmare' && r.phase === 'VICTORY') this.best('nightmare', 1);
    }
    for (const c of cards)
      if (r.growth.levels[c.id]) this.add('pick' + c.id, r.growth.mods.l[c.id]);
    return this.unlock(rec);
  }
}
const saved = new WeakSet<SurvivalRun>();

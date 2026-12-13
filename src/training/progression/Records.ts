import { levels, type Level, type Mode } from './Campaign.ts';
import type { SurvivalRun } from './SurvivalRun.ts';

export const key = 'magnet-arena:survival';
const number = (v: unknown, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
const bool = (v: unknown, fallback = false) =>
  typeof v === 'boolean' ? v : fallback;
const record = (v: any = {}) => ({
  score: number(v?.score),
  wave: number(v?.wave),
  combo: number(v?.combo),
  chain: number(v?.chain),
  plays: number(v?.plays),
  cleared: bool(v?.cleared),
  fastest: number(v?.fastest),
});
import { cards, combos, unlocks, type Id } from '../evolution/Database.ts';
function meta(v: any = {}) {
  const list = (value: unknown, ids: string[]) =>
    ids.filter((id) => Array.isArray(value) && value.includes(id));
  const vector = (a: unknown) =>
    Array.from({ length: 8 }, (_, i) => number(Array.isArray(a) ? a[i] : 0));
  return {
    unlocked: list(v?.unlocked, Object.keys(unlocks)),
    found: list(
      v?.found,
      cards.map((c) => c.id)
    ),
    links: list(
      v?.links,
      combos.map((c) => c.id)
    ),
    achievements: list(v?.achievements, [
      'FIRST BLOOD',
      'CAMPAIGN COMPLETE',
      'WAVE 50',
      'GRAND MASTER',
    ]),
    golem: number(v?.golem),
    perfect: number(v?.perfect),
    destroyed: number(v?.destroyed),
    chain: number(v?.chain),
    legend: number(v?.legend),
    plays: number(v?.plays),
    family: vector(v?.family),
    damage: vector(v?.damage),
    usage: vector(v?.usage),
  };
}
export class Records {
  meta = meta();
  newUnlocks: Id[] = [];
  update(r: SurvivalRun) {
    const m = this.meta,
      t = r.stats,
      g = r.growth;
    const add = (a: string[], id: string) => {
      if (!a.includes(id)) a.push(id);
    };
    m.plays++;
    m.golem += t.golemKills;
    m.perfect += t.perfect;
    m.destroyed += t.structures;
    m.chain = Math.max(m.chain, t.chain);
    if (t.kills) add(m.achievements, 'FIRST BLOOD');
    if (r.phase === 'VICTORY') add(m.achievements, 'CAMPAIGN COMPLETE');
    if (t.cleared >= 50) add(m.achievements, 'WAVE 50');
    if (g.mods.focus.includes(3)) add(m.achievements, 'GRAND MASTER');
    for (const c of cards)
      if (g.levels[c.id]) {
        add(m.found, c.id);
        if (c.tier === 3) m.legend++;
      }
    for (const l of g.mods.links) add(m.links, l.id);
    for (let i = 0; i < 8; i++) {
      m.family[i] = Math.max(
        m.family[i],
        cards.reduce((n, c) => n + (c.family === i ? g.mods.l[c.id] : 0), 0)
      );
      m.damage[i] += t.weaponDamage[i];
      m.usage[i] += t.weapons[i];
    }
    this.newUnlocks = [];
    const unlock = (id: Id, ok: boolean) => {
      if (ok && !m.unlocked.includes(id)) {
        m.unlocked.push(id);
        this.newUnlocks.push(id);
      }
    };
    unlock('giant', m.golem >= 100);
    unlock('apocalypse', m.chain >= 6);
    unlock('dominion', m.destroyed >= 100);
    unlock('fortress', m.perfect >= 50);
  }
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  data: Record<string, ReturnType<typeof record>> = {};
  last: Level = 'normal';
  prefs = {
    muted: false,
    volume: 32,
    shake: true,
    flash: true,
    aim: true,
    fps: false,
  };
  saved = new WeakSet<SurvivalRun>();
  constructor(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.storage = storage ?? globalThis.localStorage;
      const v = JSON.parse(this.storage?.getItem(key) ?? '{}') ?? {};
      if (number(v.version) > 3) {
        this.storage = undefined;
        return;
      }
      if (typeof v.last === 'string' && Object.hasOwn(levels, v.last))
        this.last = v.last;
      this.meta = meta(v.meta);
      const p = v.prefs ?? v;
      this.prefs = {
        muted: bool(p.muted),
        volume: Math.min(100, number(p.volume, 32)),
        flash: bool(p.flash, true),
        shake: bool(p.shake, true),
        aim: bool(p.aim, true),
        fps: bool(p.fps),
      };
      for (const mode of ['campaign', 'endless'])
        for (const level of Object.keys(levels)) {
          const id = mode + '/' + level;
          this.data[id] = record(v.data?.[id] ?? v[mode]?.[level]);
          if (mode === 'endless')
            for (let i = 1; i <= 5; i++)
              this.data[id + '/' + i] = record(v.data?.[id + '/' + i]);
        }
      if (!v.meta) {
        const prior = Object.values(this.data);
        this.meta.plays = prior.reduce((n, b) => n + b.plays, 0);
        this.meta.chain = Math.max(0, ...prior.map((b) => b.chain));
        if (this.meta.chain >= 6) this.meta.unlocked.push('apocalypse');
      }
    } catch {
      /* corrupt or disabled storage starts with defaults */
    }
  }
  best(mode: Mode, level: Level, arena?: number) {
    return (this.data[
      mode + '/' + level + (arena && mode === 'endless' ? '/' + arena : '')
    ] ??= record());
  }
  write() {
    if (!this.storage) return false;
    try {
      this.storage.setItem(
        key,
        JSON.stringify({
          version: 3,
          meta: this.meta,
          last: this.last,
          prefs: this.prefs,
          data: this.data,
        })
      );
      return true;
    } catch {
      return false;
    }
  }
  finish(r: SurvivalRun, qa = false) {
    if (r.settings.test || qa || !r.over || this.saved.has(r))
      return '연습 기록 · 저장 제외';
    this.saved.add(r);
    this.update(r);
    const b = this.best(r.settings.mode, r.settings.level),
      t = r.stats,
      won = r.phase === 'VICTORY';
    const better =
      r.score > b.score ||
      r.plan.n > b.wave ||
      t.combo > b.combo ||
      t.chain > b.chain ||
      (won && (!b.fastest || t.time < b.fastest));
    if (r.settings.mode === 'endless') {
      const a = this.best('endless', r.settings.level, r.plan.stage.id);
      a.plays++;
      a.score = Math.max(a.score, r.score);
      a.wave = Math.max(a.wave, r.plan.n);
      a.combo = Math.max(a.combo, t.combo);
      a.chain = Math.max(a.chain, t.chain);
    }
    b.plays++;
    b.wave = Math.max(b.wave, r.plan.n);
    b.score = Math.max(b.score, r.score);
    b.combo = Math.max(b.combo, t.combo);
    b.chain = Math.max(b.chain, t.chain);
    if (won) {
      b.cleared = true;
      b.fastest = Math.min(b.fastest || Infinity, t.time);
    }
    return this.write()
      ? better
        ? 'NEW RECORD · 최고 기록 갱신'
        : '기록 저장 완료'
      : '브라우저 저장 불가';
  }
}

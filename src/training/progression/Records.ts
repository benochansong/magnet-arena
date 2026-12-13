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
export class Records {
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
      if (number(v.version) > 2) {
        this.storage = undefined;
        return;
      }
      if (typeof v.last === 'string' && Object.hasOwn(levels, v.last))
        this.last = v.last;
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
        }
    } catch {
      /* corrupt or disabled storage starts with defaults */
    }
  }
  best(mode: Mode, level: Level) {
    return (this.data[mode + '/' + level] ??= record());
  }
  write() {
    if (!this.storage) return false;
    try {
      this.storage.setItem(
        key,
        JSON.stringify({
          version: 2,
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
    const b = this.best(r.settings.mode, r.settings.level),
      t = r.stats,
      won = r.phase === 'VICTORY';
    const better =
      r.score > b.score ||
      r.plan.n > b.wave ||
      t.combo > b.combo ||
      t.chain > b.chain ||
      (won && (!b.fastest || t.time < b.fastest));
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

import {
  cards,
  lookup,
  weights,
  extras,
  type Choice,
  type Id,
  type Levels,
  type Card,
} from './Database.ts';
import { calculate, base } from './Registry.ts';

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export class Evolution {
  levels: Levels = {};
  mods = base;
  tokens = 2;
  count = 0;
  wave = 0;
  revision = 0;
  offers: Choice[] = [];
  repeated = false;
  unlocks = new Set<string>();
  rng: () => number;
  constructor(rng = Math.random) {
    this.rng = rng;
  }
  eligible(c: Card) {
    if (
      (this.levels[c.id] ?? 0) >= c.max ||
      c.conflicts.some((id) => this.levels[id])
    )
      return false;
    return (
      c.tier !== 3 ||
      ((!c.unlock || this.unlocks.has(c.id)) &&
        this.mods.distinct[c.family] >= 3 &&
        cards.some(
          (o) =>
            o.family === c.family &&
            (o.tier === 1 || o.tier === 2) &&
            this.levels[o.id]
        ))
    );
  }
  pool() {
    return cards.filter((c) => this.eligible(c));
  }
  draw(old: Choice[] = []): Choice[] {
    const pool = this.pool(),
      result: Card[] = [];
    if (!pool.length) return [...extras];
    const pick = <T>(items: T[], weight: (v: T) => number) => {
      let val = this.rng() * items.reduce((a, c) => a + weight(c), 0);
      for (const c of items) {
        val -= weight(c);
        if (val < 0) return c;
      }
      return items[items.length - 1];
    };
    const odds = weights[Math.min(4, Math.floor((this.wave - 1) / 5))];
    for (let i = 0; i < 3; i++) {
      let choices = pool.filter((c) => !result.includes(c));
      if (!choices.length) break;
      const prefer = (condition: (c: Card) => boolean) => {
        const next = choices.filter(condition);
        if (next.length) choices = next;
      };
      if (!i && this.wave % 5 === 0) prefer((c) => c.tier > 0);
      if (i === 2 && result[0].family === result[1].family)
        prefer((c) => c.family !== result[0].family);
      prefer((c) => !old.includes(c.id));
      const tier = pick(
        [...new Set(choices.map((c) => c.tier))],
        (t) => odds[t]
      );
      result.push(
        pick(
          choices.filter((c) => c.tier === tier),
          (c) => 1 + Math.min(0.65, 0.16 * this.mods.distinct[c.family])
        )
      );
    }
    return result.map((c) => c.id);
  }
  open(wave: number) {
    if (this.offers.length || wave <= this.wave) return false;
    this.wave = wave;
    if (wave % 5 === 0) this.tokens = Math.min(3, this.tokens + 1);
    this.offers = this.draw();
    this.repeated = false;
    this.revision++;
    return true;
  }
  reroll(revision: number) {
    if (!this.tokens || !this.offers.length || revision !== this.revision)
      return false;
    const next = this.draw(this.offers);
    if (!next.some((id) => !this.offers.includes(id))) return false;
    this.repeated = next.some((id) => this.offers.includes(id));
    this.offers = next;
    this.tokens--;
    this.revision++;
    return true;
  }
  grant(id: Id) {
    const c = lookup[id];
    if (!c || (this.levels[id] ?? 0) >= c.max) return false;
    this.levels[id] = (this.levels[id] ?? 0) + 1;
    this.count++;
    this.mods = calculate(this.levels);
    return true;
  }
  choose(id: Choice, revision: number) {
    if (!this.offers.includes(id) || revision !== this.revision) return false;
    if (
      id !== 'points' &&
      id !== 'restore' &&
      (!this.eligible(lookup[id]) || !this.grant(id))
    )
      return false;
    this.offers = [];
    this.revision++;
    return true;
  }
  preset(test: number) {
    for (const c of cards)
      if (
        test === 53 ||
        test === 55 ||
        test === 45 + c.family ||
        (test === 44 && c.tier < 3) ||
        (test === 50 && c.id === 'capacity')
      ) {
        this.levels[c.id] = test === 44 ? 1 : c.max;
        this.count += this.levels[c.id]!;
      }
    this.mods = calculate(this.levels);
  }
}

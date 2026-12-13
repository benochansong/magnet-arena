import type { TitanAssembly } from './TitanAssembly.ts';
import type { Enemy } from '../combat/Enemy.ts';
import { combos } from './AssemblyConfig.ts';
// Bonuses require a real hit. Input, forming and breaking never award points.
export class TitanCombos {
  t: TitanAssembly;
  scored = new Set<string>();
  victims = new Set<number>();

  previous = -1;
  lastVictim = -1;
  lastHit = -100;
  heavy = false;
  dash = false;
  fist = false;
  commanded = false;
  pulled = false;
  burstAt = 0;
  cores = 0;
  rubble = 0;
  hits = 0;
  constructor(t: TitanAssembly) {
    this.t = t;
  }
  begin() {
    const s = this.t.s;
    this.victims.clear();
    this.scored.clear();
    this.heavy = this.dash = this.fist = this.commanded = this.pulled = false;
    this.hits = 0;
    this.burstAt = s.burst.casts;
    this.cores = s.burst.chain.detonations;
    this.rubble = s.environment?.stats.destroyed ?? 0;
  }
  award(label: string) {
    if (this.scored.has(label) || !this.hits) return;
    this.scored.add(label);
    this.t.s.collisions.score += 60;
    this.t.say(label);
  }
  hit(e: Enemy) {
    const t = this.t,
      s = t.s;
    this.victims.add(e.id);
    this.hits++;
    if (
      this.previous !== -1 &&
      this.previous !== t.index &&
      this.lastVictim !== e.id &&
      s.time - this.lastHit <= 20
    )
      this.award('WEAPON REBIRTH');
    this.previous = t.index;
    this.lastVictim = e.id;
    this.lastHit = s.time;
    this.heavy ||= e.kind === 'titan';
    this.commanded ||= t.weapon.golem?.mark === e;
    if (t.index === 7) {
      if (s.player.dashing) this.dash = true;
      else this.fist = true;
    }
    if (t.index === 2 && this.hits >= 2 && this.pulled) this.award(combos[2]);
    if ((t.index === 3 || t.index === 4) && (!e.alive || this.hits > 1))
      this.award(combos[t.index]);
  }
  recycle(mass: number) {
    if (
      this.previous === 1 &&
      this.victims.size >= 2 &&
      mass > 0 &&
      this.t.s.time - this.lastHit < 10 &&
      (this.t.s.environment?.stats.destroyed ?? 0) > this.rubble
    )
      this.award(combos[1]);
  }
  tick() {
    const t = this.t,
      s = t.s,
      b = s.burst;
    if (s.player.route) this.pulled = true;
    if (!this.hits) return;
    if (
      t.index === 6 &&
      b.chain.detonations > this.cores &&
      (s.environment?.stats.destroyed ?? 0) > this.rubble
    )
      this.award(combos[6]);
    if (this.burstAt === b.casts) return;
    this.burstAt = b.casts;
    if (t.index === 0 && this.heavy) this.award(combos[0]);
    if (t.index === 5 && this.commanded && b.lastMode === 1)
      this.award(combos[5]);
    if (t.index === 7 && this.dash && this.fist && b.lastMode === 4)
      this.award(combos[7]);
  }
}

import { Vec3 } from 'cannon-es';
import type { Enemy, Credit } from '../combat/Enemy.ts';
import { cores, chainTitles, type AttackRoot } from './BurstConfig.ts';
import type { BurstManager } from './BurstManager.ts';

export type Fuse = {
  pos: Vec3;
  due: number;
  radius: number;
  damage: number;
  credit: Credit;
};
export class ChainReaction {
  manager: BurstManager;
  pending: Fuse[] = [];
  used = new Set<number>();
  serial = 0;
  stage = 0;
  best = 0;
  expires = 0;
  detonations = 0;
  constructor(manager: BurstManager) {
    this.manager = manager;
  }
  root(perfect = false, full = false): AttackRoot {
    const { rules, s } = this.manager;
    return {
      id: ++this.serial,
      owner: 'player',
      until: s.time + rules.window,
      perfect,
      full,
      cores: 0,
      rules,
    };
  }
  impact(credit: Credit, pos: Vec3) {
    const { s } = this.manager;
    if (!credit.root || credit.until <= s.time || !credit.depth) return;
    if (credit.depth > this.stage && credit.depth >= 2)
      this.manager.cue(
        'cascade',
        pos,
        credit.depth,
        'CHAIN ' +
          credit.depth +
          ' · ' +
          (chainTitles[credit.depth] ?? 'CHAIN REACTION')
      );
    this.stage = Math.max(this.stage, credit.depth);
    this.best = Math.max(this.stage, this.best);
    this.expires = credit.until;
  }
  onKill(
    e: Enemy,
    credit: Credit | undefined,
    raw: number,
    exposed: boolean,
    mass: number
  ) {
    const { s, rules } = this.manager;
    const volatile = e.traits.includes('VOLATILE CORE');
    if (volatile && (!credit?.root || credit.until <= s.time)) {
      const root = this.root();
      credit = {
        root,
        until: root.until,
        depth: 0,
        mode: 5,
        air: false,
        counter: false,
        fast: false,
      };
    }
    if (this.used.has(e.id) || !credit || credit.until <= s.time) return;
    const root = credit.root;
    if (
      !root ||
      credit.depth >= rules.depth ||
      root.cores >= rules.cores ||
      s.time + rules.coreDelay >= root.until
    )
      return;
    if (
      !(
        e.volatileCore ||
        root.full ||
        (exposed && mass >= 25 && raw >= 35) ||
        (credit.depth > 0 && raw * rules.decay ** credit.depth >= 12)
      )
    )
      return;
    this.used.add(e.id);
    root.cores++;
    const [radius, power] = cores[e.kind];
    const pos = e.pos.clone();
    this.pending.push({
      pos,
      radius: radius * (volatile ? 1.35 : 1),
      damage: power * rules.coreScale * (volatile ? 1.6 : 1),
      due: s.time + rules.coreDelay,
      credit: { ...credit, depth: credit.depth + 1, source: 'core' },
    });
    this.manager.cue('fuse', pos);
  }
  tick() {
    const { s, rules } = this.manager;
    if (s.time >= this.expires) this.stage = 0;
    for (
      let i = 0;
      i < rules.corePerStep &&
      this.pending.length &&
      this.pending[0].due <= s.time;
      i++
    ) {
      const f = this.pending.shift()!;
      if (f.credit.until <= s.time) continue;
      this.detonations++;
      this.manager.emit(f.pos, f.radius, f.damage, 17, 12, f.credit, 5);
      this.manager.cue('core', f.pos, f.credit.depth);
    }
  }
}

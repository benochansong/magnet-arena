import type { TrainingSession } from '../TrainingSession.ts';
import type { Credit } from '../combat/Enemy.ts';
import type { Vec3 } from 'cannon-es';
export class EvolutionEffects {
  timers = new Map<string, number>();
  gains: { at: number; amount: number; id: string }[] = [];
  structures = new Set<number>();
  attraction = 0;
  pending?: {
    at: number;
    origin: Vec3;
    credit: Credit;
    radius: number;
    damage: number;
  };
  ready(s: TrainingSession, id: string, cd: number) {
    if ((this.timers.get(id) ?? 0) > s.time) return false;
    this.timers.set(id, s.time + cd);
    return true;
  }
  gain(s: TrainingSession, id: string, amount: number) {
    const f = s.field;
    if (!f.mods.infinite) return;
    this.gains = this.gains.filter((g) => s.time - g.at < 1);
    if (this.gains.some((g) => g.id === id)) return;
    amount = Math.min(
      amount,
      10 - this.gains.reduce((a, g) => a + g.amount, 0)
    );
    if (amount <= 0) return;
    this.gains.push({ at: s.time, id, amount });
    f.energy = Math.min(f.mods.energy, f.energy + amount);
  }
  pulse(
    s: TrainingSession,
    name: string,
    origin: Vec3,
    radius: number,
    damage: number,
    source?: Credit
  ) {
    const b = s.burst;
    if (b.waves.length >= 16 || source?.derived) return;
    const root = source?.root ?? b.chain.root();
    if (root.until <= s.time) return;
    const credit: Credit = {
      root,
      until: root.until,
      mode: source?.mode ?? 9,
      counter: false,
      depth: source?.depth ?? 0,
      fast: source?.fast ?? false,
      air: source?.air ?? false,
      source: 'wave',
      derived: name,
    };
    const wave = b.emit(
      origin,
      Math.min(18, radius),
      Math.min(80, damage),
      19,
      12,
      credit,
      6
    );
    if (name === 'LIGHTNING MAGNET')
      wave.captured = new Set(s.arena.metals.filter((m) => m.mass <= 12));
    b.cue('pulse', origin, 1, name);
    if (s.run) s.run.notify(name, name === 'TITAN GOLEM' ? 'giant' : 'awaken');
  }
  fortress(s: TrainingSession) {
    if (!this.ready(s, 'fortress', 35)) return false;
    this.pulse(s, 'ABSOLUTE FORTRESS', s.player.body.position, 6, 18);
    return true;
  }
  collapse(s: TrainingSession, id: number) {
    if (!s.field.mods.dominion || this.structures.has(id)) return;
    this.structures.add(id);
    if (this.ready(s, 'dominion', 6)) {
      this.attraction = s.time + 1.5;
      s.run?.notify('ARENA DOMINATOR', 'awaken');
    }
  }
  step(s: TrainingSession) {
    const f = s.field,
      m = f.mods,
      p = s.player;
    if (
      !s.run &&
      !m.l.dominion &&
      !m.l.emergency &&
      !m.l.lightning &&
      !this.pending
    )
      return;
    if (this.pending && s.time >= this.pending.at) {
      const a = this.pending;
      this.pending = undefined;
      this.pulse(
        s,
        'MAGNETIC APOCALYPSE',
        a.origin,
        a.radius,
        a.damage,
        a.credit
      );
    }
    if (m.lightning && p.arrived && this.ready(s, 'lightning', 4))
      this.pulse(s, 'LIGHTNING MAGNET', p.body.position, 5, 30);
    if (
      m.emergency &&
      p.hp > 0 &&
      p.hp <= m.hp * 0.25 &&
      this.ready(s, 'emergency', 45)
    ) {
      p.hp = Math.min(m.hp, p.hp + m.emergency);
      s.run?.notify('EMERGENCY RECOVERY · HP +' + m.emergency, 'missionClear');
    }
    if (
      s.time < this.attraction &&
      !s.titan.active &&
      !s.shield.engaged &&
      this.ready(s, 'scrap', 0.12)
    ) {
      for (const a of s.arena.metals) {
        if (f.held.length >= m.slots) break;
        if (
          a.sourceId !== undefined &&
          a.magnetic &&
          a.durability &&
          a.slot < 0 &&
          !a.lastAttacker &&
          a.mass <= f.limit &&
          a.mass + f.mass <= f.capacity &&
          a.body.position.distanceTo(p.body.position) <= f.range &&
          !f.blocked(a, p, s.arena)
        ) {
          f.take(a);
          f.grace = m.grace;
          s.environment?.cue('scrapDrop', a.body.position);
        }
      }
    }
  }
}

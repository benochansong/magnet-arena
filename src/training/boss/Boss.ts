import { Vec3 } from 'cannon-es';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Enemy, Credit } from '../combat/Enemy.ts';
import { MetalControl } from './MetalControl.ts';
import {
  bosses,
  patterns,
  hp,
  palette,
  phases,
  scaling,
  zoneTargets,
  linear,
  device,
  parts,
  type Pattern,
} from './Patterns.ts';

type State =
  | 'SPAWN'
  | 'INTRO'
  | 'IDLE'
  | 'TRACKING'
  | 'POSITIONING'
  | 'TELEGRAPH'
  | 'ATTACKING'
  | 'RECOVERING'
  | 'DEFENDING'
  | 'STAGGERED'
  | 'VULNERABLE'
  | 'PHASE_TRANSITION'
  | 'ENRAGED'
  | 'DYING'
  | 'DEAD';
export type BossReport = {
  name: string;
  time: number;
  taken: number;
  parts: number;
  combo: number;
  weapon: number;
  won: boolean;
};
export class Boss {
  s: TrainingSession;
  e: Enemy;
  i: number;
  phase = 1;
  state: State = 'SPAWN';
  timer = 0;
  duration = 0;
  armor: number[];
  energy = 150;
  stability = 100;
  healed = 0;
  staggerUntil = 0;
  metals: MetalControl;
  target = new Vec3();
  cast: Pattern;
  hits = 0;
  sequence = 0;
  repeat = 0;
  mods: number[];
  last = '';
  cooldown = new Map<string, number>();
  history: string[] = [];
  jam = 0;
  jamOrigin = new Vec3();
  moving = false;
  gravity = 0;
  gravityOrigin = new Vec3();
  start: number;
  taken: number;
  combo = 0;
  usage: number[];
  feeds = 3;
  breaks = 0;
  cue = 0;
  lastPart = '';
  partUntil = 0;
  deathAt = 0;
  nextWeak = 0;
  nextSupply = 0;
  constructor(s: TrainingSession, e: Enemy) {
    this.s = s;
    this.e = e;
    const r = s.run!,
      i = (this.i = r.plan.stage.id - 1);
    this.mods = scaling[r.settings.level];
    this.start = s.time;
    this.taken = r.stats.taken;
    this.usage = [...r.stats.weapons];
    this.metals = new MetalControl(this);
    this.cast = patterns[i][0][0];
    const max = Math.round(
      hp[i] *
        this.mods[0] *
        (r.settings.mode === 'endless'
          ? Math.min(1.5, 1 + 0.015 * Math.max(0, r.plan.n - 25))
          : 1)
    );
    e.boss = true;
    e.traits = [];
    e.volatileCore = false;
    e.regen = 0;
    e.armor = 0;
    e.hp = max;
    Object.assign(e.spec, {
      hp: max,
      color: palette[i],
      name: bosses[i],
      parts: 1,
      mass: 252,
      resistance: 0.95,
    });
    e.body.mass = 252;
    e.body.updateMassProperties();
    this.armor = [0.085, 0.16, 0.09, 0.1, 0.1, 0.1, 0.12, 0.2].map((n) =>
      Math.round(max * n)
    );
    const start = r.settings.bossPhase ?? 1;
    if (start > 1 && r.settings.test) {
      this.phase = Math.min(phases[i].length, start);
      e.hp = Math.round(
        max *
          (i === 4 ? [1, 0.74, 0.49, 0.24] : [1, 0.69, 0.34])[this.phase - 1]
      );
      this.world.phase(this.phase);
    }
    this.enter('SPAWN', 0.2);
  }
  get world() {
    return this.s.arena.zone!;
  }
  get name() {
    return phases[this.i][this.phase - 1];
  }
  get weak() {
    return this.state === 'VULNERABLE' || this.s.time < this.nextWeak;
  }
  get radius() {
    return (
      this.cast.r * (this.cast.shape === 'null' && this.broken(6) ? 0.65 : 1)
    );
  }
  get width() {
    return this.cast.shape === 'dash' ? 1.95 : 1.15;
  }
  get aiming() {
    return this.state === 'TELEGRAPH' || this.state === 'ATTACKING';
  }
  get center() {
    return zoneTargets.includes(this.cast.shape) ? this.target : this.e.origin;
  }
  get intro() {
    return this.state === 'INTRO' || this.state === 'SPAWN';
  }
  broken = (n: number) => this.armor[n] === 0;
  enter(state: State, t: number) {
    this.state = state;
    this.duration = this.timer = t;
    const e = this.e;
    e.enter(
      state === 'TELEGRAPH'
        ? 'TELEGRAPH'
        : state === 'ATTACKING'
          ? 'ATTACK'
          : state === 'STAGGERED'
            ? 'DISABLED'
            : state === 'VULNERABLE'
              ? 'RECOVER'
              : state === 'DYING' || state === 'DEAD'
                ? 'DEAD'
                : 'IDLE',
      t
    );
    if (
      state === 'TELEGRAPH' ||
      state === 'PHASE_TRANSITION' ||
      state === 'VULNERABLE' ||
      state === 'DYING'
    )
      this.cue++;
  }
  notify(msg: string) {
    this.s.run!.notify(msg, 'elite');
  }
  nextPhase() {
    const ratio = this.e.hp / this.e.spec.hp;
    return (
      (this.i === 4 ? [0.75, 0.5, 0.25] : [0.7, 0.35]).filter((v) => ratio <= v)
        .length + 1
    );
  }
  impact(raw: number, dir: Vec3, mass: number, c?: Credit) {
    const e = this.e,
      f = -dir.dot(e.facing),
      side = dir.x * e.facing.z - dir.z * e.facing.x;
    const weak = this.weak || (f < -0.55 && this.i === 0);
    const j = weak
      ? 7
      : f < -0.55
        ? 2
        : dir.y < -0.45
          ? 0
          : dir.y > 0.45
            ? 5
            : Math.abs(side) > 0.6
              ? side > 0
                ? 3
                : 4
              : !this.broken(6) &&
                  (mass >= 25 || this.state === 'DEFENDING' || c?.mode === 10)
                ? 6
                : 1;
    const value = this.armor[j];
    if (value > 0) {
      this.armor[j] = Math.max(
        0,
        value - Math.max(1, Math.round(raw * (mass >= 25 ? 1.35 : 1)))
      );
      if (this.broken(j)) {
        this.breaks++;
        this.s.combat!.damage.debris.queue(e, undefined, true);
        this.lastPart = j === 6 ? device[this.i] : parts[j];
        this.partUntil = this.s.time + 1.5;
        this.notify('ARMOR BREAK · ' + this.lastPart);
        if (j === 6 || j === 1 || j === 7) this.stability = 0;
      }
    }
    if (this.metals.weapon) {
      this.metals.durability -= raw * 0.55;
      if (this.metals.durability <= 0) {
        this.metals.release();
        this.stability = 0;
      }
    }
    const special =
      c?.enhanced || c?.root?.full || c?.mode === 20 || c?.mode === 10;
    const interrupt =
      this.aiming &&
      ['heal', 'steal'].includes(this.cast.shape) &&
      (special || mass >= 35);
    if (
      !this.weak &&
      !this.intro &&
      this.state !== 'PHASE_TRANSITION' &&
      this.state !== 'STAGGERED' &&
      (this.s.time >= this.staggerUntil || interrupt)
    ) {
      this.stability = Math.max(
        0,
        this.stability -
          Math.min(56, raw * 0.12 + (special ? 38 : mass >= 25 ? 19 : 3))
      );
      if (!this.stability || interrupt) {
        this.expose();
        this.notify('BOSS STAGGERED');
      }
    }
    if (weak) return [1.6, 1.7, 1.8, 1.8, 2][this.i];
    const reduction =
      this.i === 0
        ? f > 0.5 && !this.broken(6)
          ? 0.65
          : f < -0.5
            ? 0
            : 0.25
        : [0, 0.3, 0, 0.35, 0.25][this.i];
    const guard = this.metals.shield > 0 ? 0.25 : 0;
    return Math.max(0.25, 1 - reduction * (value ? 1 : 0.35) - guard);
  }
  expose() {
    this.metals.release();
    this.enter('STAGGERED', 0.4);
    this.staggerUntil = this.s.time + 8;
  }
  report(): BossReport {
    const stats = this.s.run!.stats,
      used = stats.weapons.map((t, j) => t - this.usage[j]);
    return {
      name: bosses[this.i],
      time: this.s.time - this.start,
      taken: stats.taken - this.taken,
      parts: this.breaks,
      combo: Math.max(this.combo, this.s.combat!.damage.combo),
      weapon: used.some(Boolean) ? used.indexOf(Math.max(...used)) : -1,
      won: !this.e.alive,
    };
  }
  die() {
    if (this.state === 'DYING' || this.state === 'DEAD') return;
    const r = this.s.run!;
    this.metals.release();
    this.jam = this.gravity = 0;
    this.world.stop();
    // Release the remaining plates once. Previously detached plates already belong to the arena.
    for (const durability of this.armor)
      if (durability > 0)
        this.s.combat!.damage.debris.queue(this.e, undefined, true);
    r.director.queue.length = 0;
    r.director.warnings = r.director.warnings.filter((w) => w.recover);
    this.enter('DYING', 1.1);
    this.deathAt = this.s.time;
    for (const shot of this.s.combat!.shots.pool) if (shot.boss) shot.life = 0;
    r.reports.push(this.report());
    if (r.reports.length > 20) r.reports.shift();
    this.notify('BOSS DEFEATED · ' + bosses[this.i]);
  }
  choose() {
    const list = patterns[this.i][this.phase - 1],
      distance = this.e.pos.distanceTo(this.s.player.body.position);
    const free = this.metals.available.length + this.metals.held.length;
    const score = (p: Pattern) => {
      const recent = this.history.lastIndexOf(p.name);
      if (
        p.cost > this.energy ||
        this.s.time < (this.cooldown.get(p.name) ?? 0)
      )
        return -100;
      if (
        (p.shape === 'steal' && (!this.s.field.held.length || distance > 14)) ||
        (p.shape === 'heal' && (this.healed >= 0.15 || !free))
      )
        return -99;
      if (
        ((this.i === 4 && this.phase === 3) || p.shape === 'throw') &&
        free < 3
      )
        return -98;
      if (
        p.shape === 'ultimate' &&
        (this.world.danger(this.s.player.body.position) ||
          this.world.zones.some((z) => z.damage && z.state === 'WARNING'))
      )
        return -95;
      let weight = recent < 0 ? 6 : this.history.length - recent;
      if (distance > p.r + 1 && !zoneTargets.includes(p.shape)) weight -= 6;
      if (p.shape === 'heal' || p.shape === 'steal') weight += 2;
      if (p.shape === 'shield' && this.broken(1)) weight++;
      if (p.name === this.last) weight -= 10;
      if (p.shape === 'ultimate' && this.sequence === 0) weight += 15;
      return weight;
    };
    return [...list]
      .sort((a, b) => score(b) - score(a))
      .find((p) => score(p) > -50);
  }
  startCast(p: Pattern) {
    const e = this.e,
      s = this.s;
    this.cast = p;
    this.last = p.name;
    this.history.push(p.name);
    if (this.history.length > 6) this.history.shift();
    this.sequence++;
    this.hits = 0;
    this.repeat = 0;
    this.energy = Math.max(0, this.energy - p.cost);
    this.cooldown.set(
      p.name,
      s.time + (p.shape === 'ultimate' ? 14 : p.shape === 'heal' ? 10 : 4)
    );
    e.origin.copy(e.pos);
    this.target.copy(s.player.body.position);
    this.target.y = 1;
    e.facing.copy(this.target.vsub(e.pos));
    e.facing.y = 0;
    if (!e.facing.normalize()) e.facing.set(0, 0, 1);
    if (p.shape === 'steal') {
      this.metals.mark();
      this.notify('METAL THEFT · 발사 또는 이탈');
    }
    if (this.i === 4 && this.phase === 3 && !this.metals.forge(p.name)) {
      this.metals.release();
      this.enter('RECOVERING', 0.4);
      return;
    }
    if (p.shape === 'ultimate' || p.shape === 'throw' || p.shape === 'shield')
      this.metals.gather(p.shape === 'ultimate' ? 12 : 5);
    if (p.shape === 'ultimate') this.notify('OVERDRIVE INCOMING');
    this.enter(
      'TELEGRAPH',
      Math.max(0.8, p.warn * (p.shape === 'ultimate' ? 1 : this.mods[2]))
    );
  }
  inside(pos: Vec3) {
    const v = pos.vsub(this.center);
    v.y = 0;
    const along = v.dot(this.e.facing);
    if (linear.includes(this.cast.shape))
      return (
        along >= 0 &&
        along <= this.radius &&
        Math.abs(v.x * this.e.facing.z - v.z * this.e.facing.x) <= this.width
      );
    return (
      v.length() <= this.radius &&
      (this.cast.shape !== 'arc' || along >= v.length() * 0.45)
    );
  }
  field() {
    const s = this.s,
      p = s.player.body,
      dist = p.position.distanceTo(this.jamOrigin);
    if (s.time < this.jam) {
      if (this.moving)
        this.jamOrigin.addScaledVector(
          0.005,
          p.position.vsub(this.jamOrigin),
          this.jamOrigin
        );
      if (dist < this.jamRadius)
        s.field.zoneForce = Math.max(0.65, s.field.zoneForce * 0.65);
    }
    if (s.time < this.gravity && p.position.distanceTo(this.gravityOrigin) < 5)
      p.force.y -= s.arena.physics.world.gravity.y * p.mass * 0.55;
  }
  jamRadius = 0;
  strike() {
    const e = this.e,
      s = this.s,
      p = this.cast,
      a = p.shape,
      player = s.player.body;
    e.lastAttack = s.time;
    const feed = this.i === 3 ? 0.7 + 0.1 * this.feeds : 1;
    const strength =
      (this.broken(3) || this.broken(4) ? 0.83 : 1) *
      (this.broken(6) ? 0.88 : 1);
    e.spec.damage = Math.round(
      (p.damage * this.mods[1] * feed * strength) / s.run!.plan.damage
    );
    if (a === 'steal') {
      this.metals.steal();
      return;
    }
    if (a === 'heal') {
      this.metals.gather();
      const n =
        Math.min(0.05, 0.15 - this.healed, this.metals.mass / 1400) *
        (this.broken(6) ? 0.35 : 1);
      if (n > 0) {
        this.healed += n;
        e.hp = Math.min(e.spec.hp, e.hp + Math.floor(n * e.spec.hp));
        if (!this.broken(1))
          this.armor[1] = Math.min(
            Math.round(e.spec.hp * 0.16),
            this.armor[1] + Math.round(this.metals.mass)
          );
      }
      return;
    }
    if (a === 'shield') {
      this.metals.shield = 3.4;
      for (const m of this.metals.held) m.bossOwner = 'BOSS_SHIELD';
    }
    if (a === 'throw') {
      if (this.i === 3)
        for (const m of this.metals.held) m.chargedUntil = s.time + 8;
      this.metals.release('throw');
    }
    if (a === 'shift') {
      const x = this.target.x - 2 * e.facing.x,
        z = this.target.z - 2 * e.facing.z;
      if (s.combat!.nav.free(x, z, 1.5)) {
        e.pos.set(x, 1.5, z);
        e.body.aabbNeedsUpdate = true;
      }
    }
    if (a === 'null') {
      this.jam = s.time + 4;
      this.jamOrigin.copy(this.target);
      this.jamRadius = this.radius;
      this.moving = p.name === 'MOVING NULL';
    }
    if (p.name === 'LOW GRAVITY') {
      this.gravity = s.time + 5;
      this.gravityOrigin.copy(this.target);
    }
    if (a === 'pull' || a === 'disc' || a === 'ultimate') {
      for (const m of s.arena.metals) {
        if (
          m.slot >= 0 ||
          !m.material.eligible ||
          !this.inside(m.body.position)
        )
          continue;
        const v = m.body.position.vsub(this.center);
        v.y = 0.5;
        v.normalize();
        m.body.wakeUp();
        m.body.velocity.addScaledVector(
          a === 'pull' ? -6 : 5,
          v,
          m.body.velocity
        );
      }
    }
    if (
      ['CRANE DROP', 'AVALANCHE'].includes(p.name) ||
      (a === 'ultimate' && this.repeat === p.repeats - 1)
    ) {
      const o = s.environment!.structures.find(
        (o) => o.durability && o.parts.some((q) => q.attached)
      );
      if (o)
        s.environment!.strike({
          p: o.parts.find((q) => q.attached)!,
          dir: e.facing,
          damage: 900,
          cause: 'boss',
        });
    }
    if (a === 'ultimate' && !this.repeat) this.metals.release('scatter');
    if (a === 'line') {
      e.aimY =
        (this.target.y - e.origin.y) /
        Math.max(1, this.target.distanceTo(e.origin));
      s.combat!.shots.fire(e);
      return;
    }
    if (
      !this.inside(player.position) ||
      player.position.y > 3.2 ||
      (a === 'dash' && e.pos.distanceTo(player.position) > 3)
    )
      return;
    e.slam = ['disc', 'target', 'ultimate'].includes(a);
    const damage = s.shield.collision.melee(e);
    if (damage > 0)
      s.combat!.damage.hurt(damage, this.center, a === 'pull' ? -6 : 5);
  }
  tick(dt: number) {
    const s = this.s,
      e = this.e,
      v = e.body.velocity,
      p = s.player.body.position;
    this.combo = Math.max(this.combo, s.combat!.damage.combo);
    e.flash = Math.max(0, e.flash - dt);
    this.timer = Math.max(0, this.timer - dt);
    e.timer = this.timer;
    v.x *= 0.84;
    v.z *= 0.84;
    this.energy = Math.min(
      150,
      this.energy + dt * (this.i === 3 ? 3 + this.feeds * 2 : 9)
    );
    const m = this.metals;
    if (m.shield > 0 && (m.shield -= dt) <= 0) m.release();
    m.orbit(dt);
    if (this.nextPhase() > this.phase && this.state !== 'PHASE_TRANSITION') {
      this.phase++;
      this.sequence = 0;
      this.history = [];
      m.release();
      this.jam = 0;
      this.world.phase(this.phase);
      this.stability = 100;
      this.notify('PHASE ' + this.phase + ' · ' + this.name);
      this.enter('PHASE_TRANSITION', 1.45);
      return;
    }
    if (this.i === 3 && this.phase >= 2) {
      const feeds = [0, 2, 3].filter(
        (j) => s.environment!.structures[j].durability > 0
      ).length;
      if (feeds < this.feeds) {
        this.feeds = feeds;
        this.expose();
        return;
      }
    }
    if (
      this.state === 'TELEGRAPH' &&
      this.cast.shape === 'heal' &&
      m.held.length < 5
    )
      m.gather(5);
    if (
      this.state === 'TELEGRAPH' &&
      this.cast.shape === 'ultimate' &&
      this.i === 4
    ) {
      for (const metal of s.arena.metals) {
        if (
          metal.slot >= 0 ||
          metal.lastAttacker ||
          !metal.magnetic ||
          !metal.durability ||
          metal.body.position.distanceSquared(e.pos) > 18 ** 2
        )
          continue;
        const d = e.pos.vsub(metal.body.position);
        d.normalize();
        metal.body.wakeUp();
        metal.body.velocity.addScaledVector(7 * dt, d, metal.body.velocity);
      }
    }
    if (this.state === 'ATTACKING') {
      const a = this.cast.shape;
      if (a === 'dash') {
        v.x = e.facing.x * 17;
        v.z = e.facing.z * 17;
        if (!this.hits && e.pos.distanceTo(p) < 3) {
          this.strike();
          this.hits++;
        }
      } else if (a === 'golem') {
        if (!this.hits && m.golem.distanceTo(this.target) < 2) {
          this.strike();
          this.hits++;
        }
      } else if (
        this.duration - this.timer >= this.repeat * 0.52 &&
        this.repeat < this.cast.repeats
      ) {
        this.strike();
        this.repeat++;
      }
    }
    if (this.state === 'POSITIONING' || this.state === 'TRACKING') {
      s.combat!.nav.steer(e, s.combat!.enemies, p, 0, 1);
      const speed = (this.broken(5) ? 2.2 : 4.4) * (this.phase >= 3 ? 1.22 : 1);
      if (e.pos.distanceTo(p) > 3.8) {
        v.x = e.intent.x * speed;
        v.z = e.intent.z * speed;
      }
      e.facing.copy(p.vsub(e.pos));
      e.facing.y = 0;
      e.facing.normalize();
    }
    if (this.timer > 0) return;
    switch (this.state) {
      case 'SPAWN':
        this.enter(
          'INTRO',
          s.run!.settings.test &&
            s.run!.settings.test <= 76 &&
            !s.run!.settings.cinematic
            ? 0.65
            : 3.6
        );
        break;
      case 'INTRO':
      case 'RECOVERING':
      case 'DEFENDING':
      case 'VULNERABLE':
        this.stability = 100;
        this.enter('IDLE', 0.2);
        break;
      case 'PHASE_TRANSITION':
        this.enter('ENRAGED', 0.3);
        break;
      case 'ENRAGED':
      case 'IDLE':
        this.enter('TRACKING', 0.28);
        break;
      case 'TRACKING':
        this.enter('POSITIONING', Math.min(1.35, e.pos.distanceTo(p) * 0.045));
        break;
      case 'POSITIONING': {
        const a = this.choose();
        if (a) this.startCast(a);
        else {
          if (
            this.i === 4 &&
            this.phase === 3 &&
            m.available.length < 3 &&
            s.time >= this.nextSupply
          ) {
            s.run!.director.supply(4);
            this.nextSupply = s.time + 10;
          }
          this.enter('IDLE', 0.6);
        }
        break;
      }
      case 'TELEGRAPH':
        this.enter(
          'ATTACKING',
          this.cast.shape === 'dash'
            ? this.radius / 17
            : this.cast.shape === 'golem'
              ? 3
              : 0.35 + 0.52 * (this.cast.repeats - 1)
        );
        break;
      case 'ATTACKING':
        if (!m.shield && this.cast.shape !== 'steal') m.release();
        if (this.cast.shape === 'ultimate') this.expose();
        else
          this.enter(
            m.shield ? 'DEFENDING' : 'RECOVERING',
            m.shield ? 2.6 : 1.2 * this.mods[2]
          );
        break;
      case 'STAGGERED':
        this.enter('VULNERABLE', 2.7 * this.mods[2]);
        this.notify('CORE EXPOSED');
        break;
    }
  }
}

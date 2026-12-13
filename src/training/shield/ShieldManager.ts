import type { TrainingSession } from '../TrainingSession.ts';
import type { MetalObject } from '../MetalObject.ts';
import type { Command } from '../PlayerController.ts';
import { config } from '../GameConfig.ts';
import {
  modes,
  defaults,
  guardMessages,
  type ShieldUpgrades,
  type GuardState,
  type GuardCue,
} from './ShieldConfig.ts';
import { ShieldFormation, preference } from './ShieldFormation.ts';
import { ShieldCollision } from './ShieldCollision.ts';

export class ShieldManager {
  session: TrainingSession;
  rules: typeof defaults;
  mode = 0;
  previousRadius: number = modes[0].radius;
  engaged = false;
  formed = false;
  auto = true;
  charge = 0;
  counterUntil = 0;
  perfectUntil = -1;
  focusSettling = false;
  nextUse = 0;
  changeUntil = 0;
  nextFill = 0;
  closing: GuardState = 'RELEASING';
  projectiles = 0;
  blocks = 0;
  perfects = 0;
  perfectCharge = false;
  counters = 0;
  formation = new ShieldFormation();
  collision: ShieldCollision;
  constructor(session: TrainingSession, upgrades: ShieldUpgrades = {}) {
    this.session = session;
    this.rules = { ...defaults, ...upgrades };
    this.collision = new ShieldCollision(this);
  }
  get spec() {
    return modes[this.mode];
  }
  get ready() {
    return (
      this.engaged &&
      this.charge >= this.rules.counterThreshold &&
      this.counterUntil > this.session.time
    );
  }
  get cost() {
    return this.spec.drain * this.rules.upkeep;
  }
  get cooldown() {
    return Math.max(0, this.nextUse - this.session.time);
  }
  get count() {
    return this.engaged ? this.session.field.held.length : 0;
  }
  get state(): GuardState {
    if (!this.engaged)
      return this.cooldown > this.rules.cooldown - 0.16
        ? this.closing
        : this.cooldown > 0
          ? 'COOLDOWN'
          : 'INACTIVE';
    if (!this.formed) return 'FORMING';
    if (this.session.time < this.changeUntil) return 'RECONFIGURING';
    if (this.ready) return 'COUNTER_READY';
    return this.session.field.held.some(
      (m) => m.durability < m.maxDurability || m.state === 'DEPLOYING'
    ) || this.count < 2
      ? 'DAMAGED'
      : 'ACTIVE';
  }
  cue(type: GuardCue, m?: MetalObject) {
    const { x, y, z } = m ? m.body.position : this.session.player.body.position;
    this.session.collisions.events.push({
      type,
      x,
      y,
      z,
      mass: m?.mass,
      label: guardMessages[type],
    });
  }
  candidates() {
    const { field: f, player: p, arena: a } = this.session;
    const dist = (m: MetalObject) =>
      m.body.position.distanceTo(p.body.position);
    const rank = (m: MetalObject) => preference(m, this.mode) + 0.35 * dist(m);
    return a.metals
      .filter(
        (m) =>
          m.magnetic &&
          m.slot < 0 &&
          m.mass <= f.mods.sovereign &&
          (m.state === 'IDLE' || m.state === 'SLEEPING') &&
          dist(m) <= f.range
      )
      .sort((a, b) => rank(a) - rank(b));
  }
  recruit(list: MetalObject[], initial: boolean) {
    const { field: f, time } = this.session;
    for (const m of list) {
      f.take(m);
      this.deploy(m);
    }
    if (!initial && list.length) this.cue('rebuild', list[0]);
    this.nextFill = time + this.rules.refill;
  }
  deploy(m: MetalObject) {
    m.state = 'DEPLOYING';
    m.arriveAt = this.session.time + this.rules.form;
    m.body.collisionFilterGroup = 16;
    m.body.collisionFilterMask = ~(16 | 2);
    m.body.wakeUp();
    m.snagTime = 0;
    if (!m.tempered) {
      m.durability = Math.round(m.durability * this.rules.durability);
      m.maxDurability = Math.round(m.maxDurability * this.rules.durability);
      m.tempered = true;
    }
  }
  choose(initial: boolean) {
    const { field: f, player: p, arena: a } = this.session;
    let mass = f.mass;
    const list: MetalObject[] = [];
    for (const m of this.candidates()) {
      if (f.held.length + list.length >= this.rules.slots) break;
      if (mass + m.mass > this.rules.capacity || f.blocked(m, p, a)) continue;
      if (
        initial &&
        f.held.length + list.length === 0 &&
        m.mass > this.rules.capacity - 0.5
      )
        continue;
      list.push(m);
      mass += m.mass;
      if (!initial) break;
    }
    return list;
  }
  start() {
    const { field: f, time, player: p, collisions: fx } = this.session;
    if (this.cooldown > 0 || f.lock > 0 || f.heat >= config.heatMax) return;
    if (
      f.mass > this.rules.capacity ||
      f.held.some((m) => m.mass > f.mods.sovereign) ||
      f.held.length > this.rules.slots
    ) {
      this.cue('shortage');
      fx.events[fx.events.length - 1].label = '제어 한도 초과';
      return;
    }
    const add = this.choose(true);
    if (f.held.length + add.length < this.rules.minParts) {
      this.cue('shortage');
      return;
    }
    if (
      !f.spend(
        this.spec.start + add.length * config.pullCost * 0.09,
        add.length * 0.55
      )
    ) {
      f.warn(p, fx);
      return;
    }
    f.cancel();
    f.grace = 0;
    this.engaged = true;
    this.formed = false;
    this.changeUntil = 0;
    this.focusSettling = false;
    this.formation.reset(this);
    for (const m of f.held) this.deploy(m);
    this.recruit(add, true);
    this.cue('form');
  }
  stop(collapse = false) {
    if (!this.engaged) return;
    const { time, field: f, player: p } = this.session;
    this.engaged = false;
    this.formed = false;
    this.charge = this.counterUntil = 0;
    this.perfectCharge = false;
    this.perfectUntil = -1;
    this.nextUse = time + this.rules.cooldown;
    this.closing = collapse ? 'COLLAPSED' : 'RELEASING';
    if (collapse) {
      for (const m of f.held) {
        const dir = m.body.position.vsub(p.body.position);
        dir.normalize();
        m.body.velocity.addScaledVector(2.5, dir, m.body.velocity);
      }
      this.cue('collapse');
    } else this.cue('disengage');
    this.formation.ordered = [];
    this.collision.hits.clear();
    f.release(time);
    f.cancel();
  }
  drop(m: MetalObject) {
    const f = this.session.field,
      i = f.held.indexOf(m);
    if (i < 0) return;
    f.held.splice(i, 1);
    m.slot = -1;
    m.safeUntil = this.session.time + config.recovery;
    m.state = 'RECOVERING';
    m.body.collisionFilterGroup = 1;
    m.body.collisionFilterMask = -1;
    if (m.durability <= 0) {
      m.magnetic = false;
      this.cue('shatter', m);
    } else this.cue('disengage', m);
    if (!f.held.length) this.stop(true);
  }
  wear(m: MetalObject, loss: number, eject = false) {
    const mods = this.session.field.mods;
    const wear = Math.max(
      1,
      Math.round(
        (loss * (m.debris || m.sourceId !== undefined ? mods.recycle : 1)) /
          mods.armor
      )
    );
    if (
      mods.fortress &&
      this.count === 1 &&
      m.durability > 0 &&
      wear >= m.durability &&
      this.session.evolution.fortress(this.session)
    ) {
      m.durability = 1;
      return;
    }
    m.durability = Math.max(0, m.durability - wear);
    if (!m.durability || eject) this.drop(m);
    else this.cue('damage', m);
  }
  reward(points: number, perfect: boolean, m: MetalObject) {
    this.blocks++;
    if (perfect) {
      this.perfects++;
      this.session.evolution.gain(this.session, 'guard-' + this.perfects, 3);
      this.perfectCharge = true;
    }
    this.session.collisions.score += perfect ? 75 : 15;
    this.cue(perfect ? 'perfect' : points >= 30 ? 'brace' : 'block', m);
    const was = this.ready;
    this.charge = Math.min(
      100,
      this.charge +
        (points + (perfect ? 18 : 0)) * this.session.field.mods.counter
    );
    if (!was && this.charge >= this.rules.counterThreshold) {
      this.counterUntil = this.session.time + this.rules.counterWindow;
      this.cue('primed');
    }
  }
  consume() {
    if (!this.ready) return false;
    this.counters++;
    this.perfectCharge = false;
    this.charge = this.counterUntil = 0;
    this.cue('counter');
    return true;
  }
  input(input: Command, dt: number) {
    const { field: f, time, player: p, collisions: fx } = this.session;
    if (input.shieldMode || input.pickGuard !== undefined) {
      this.previousRadius = this.spec.radius;
      this.mode = input.pickGuard ?? (this.mode + 1) % modes.length;
      this.formation.ordered = [];
      this.formation.turnPending = this.focusSettling = false;
      if (this.engaged) this.changeUntil = time + this.rules.change;
    }
    if (input.shield) {
      if (this.engaged) {
        this.stop();
        return;
      }
      this.start();
    }
    if (!this.engaged) return;
    if (this.counterUntil && time >= this.counterUntil) {
      this.counterUntil = this.charge = 0;
      this.perfectCharge = false;
    }
    if (
      !f.spend(this.cost * dt, (this.spec.heat + f.mass * 0.014) * dt) ||
      f.energy <= 0
    ) {
      f.energy = 0;
      this.stop(true);
      f.warn(p, fx);
      return;
    }
    if (
      time >= this.nextFill &&
      (input.pull || this.auto) &&
      this.count < this.rules.slots &&
      !input.repel &&
      !f.chargingHeavy
    ) {
      this.nextFill = time + (input.pull ? 0.13 : this.rules.refill);
      const list = this.choose(false);
      if (list.length && f.spend(config.pullCost * 0.09, 0.55)) {
        this.recruit(list, false);
        if (input.pull) this.nextFill = time + 0.13;
      }
    }
  }
  drive(dt: number) {
    if (!this.engaged) return;
    if (!this.count || this.session.field.energy <= 0) {
      this.stop(this.count > 0);
      return;
    }
    this.formation.drive(this, dt);
    if (!this.formed && this.engaged) {
      const arrived = this.session.field.held.filter(
        (m) => m.state === 'ORBITING'
      ).length;
      if (arrived >= this.rules.minParts) {
        this.formed = true;
        this.perfectUntil = this.session.time + this.rules.perfect;
      } else if (
        this.count < this.rules.minParts &&
        !this.session.field.held.some((m) => m.state === 'DEPLOYING')
      )
        this.stop(true);
    }
  }
  protects(m: MetalObject) {
    return (
      this.formed && m.state === 'ORBITING' && m.slot >= 0 && m.durability > 0
    );
  }
}

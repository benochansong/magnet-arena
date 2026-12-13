import { Vec3 } from 'cannon-es';
import { Enemy } from '../combat/Enemy.ts';
import { units } from '../combat/EnemyConfig.ts';
import { catalog } from '../GameConfig.ts';
import { MetalObject } from '../MetalObject.ts';
import type { SurvivalRun } from './SurvivalRun.ts';
import type { Order } from './Campaign.ts';

type Warning = { order: Order; pos: Vec3; due: number; recover?: Enemy };
import { Boss } from '../boss/Boss.ts';
export class WaveDirector {
  run: SurvivalRun;
  queue: Order[];
  warnings: Warning[] = [];
  next = 0;
  scan = 0;
  lastAttack = -10;
  cursor = 0;
  retries = 0;
  rescues = 0;
  intensity = 'BUILDUP';
  snapshot = {
    active: 0,
    queued: 0,
    hp: 100,
    energy: 100,
    titan: -1,
    metal: 0,
    silence: 0,
    time: 0,
    x: 0,
    z: 0,
    elites: 0,
  };
  constructor(run: SurvivalRun) {
    this.run = run;
    this.queue = [...run.plan.roster];
  }
  get pending() {
    return this.queue.length + this.warnings.filter((w) => !w.recover).length;
  }
  usable() {
    const { arena, combat } = this.run.session;
    return arena.metals.filter(
      (m) =>
        m.magnetic &&
        m.durability > 0 &&
        m.mass <= 35 &&
        (m.slot >= 0 ||
          (Math.abs(m.body.position.x) < 29.8 &&
            Math.abs(m.body.position.z) < 29.8 &&
            m.body.position.y < 6 &&
            m.body.position.y >= 0 &&
            combat!.nav.costs[
              combat!.nav.index(m.body.position.x, m.body.position.z)
            ] < 32767))
    ).length;
  }
  valid(p: Vec3, r: number, min: number) {
    const s = this.run.session,
      c = s.combat!,
      nav = c.nav;
    const distance = (q: Vec3) => Math.hypot(q.x - p.x, q.z - p.z);
    return (
      distance(s.player.body.position) >= min &&
      nav.free(p.x, p.z, r + 0.15) &&
      nav.costs[nav.index(p.x, p.z)] < 32767 &&
      !s.environment?.danger(p) &&
      !c.enemies.some(
        (e) => e.alive && distance(e.pos) < r + e.spec.radius + 0.5
      ) &&
      !this.warnings.some(
        (w) =>
          w.pos !== p && distance(w.pos) < r + units[w.order.kind].radius + 0.6
      ) &&
      !s.arena.metals.some(
        (m) => distance(m.body.position) < r + m.body.boundingRadius + 0.15
      ) &&
      !nav.obstacles.some((b) => {
        if (b.aabbNeedsUpdate) b.updateAABB();
        const { lowerBound: l, upperBound: u } = b.aabb;
        return (
          l.y < p.y + r &&
          u.y > 0.25 &&
          p.x > l.x - r &&
          p.x < u.x + r &&
          p.z > l.z - r &&
          p.z < u.z + r
        );
      })
    );
  }
  locate(radius: number, min: number, y: number) {
    const s = this.run.session,
      player = s.player.body.position;
    const zone = s.arena.zone;
    if (zone)
      for (let i = 0; i < zone.gates.length; i++) {
        const [x, z] = zone.gates[++this.cursor % zone.gates.length],
          p = new Vec3(x, y, z);
        if (!zone.danger(p) && this.valid(p, radius, min)) return p;
      }
    // A rotating grid covers the floor even when the usual approaches collapse.
    for (let i = 0; i < 600; i++) {
      const k = (++this.cursor * 317 + this.run.plan.n * 43) % 3025;
      const p = new Vec3((k % 55) - 27, y, Math.floor(k / 55) - 27);
      if (
        i < 32 &&
        p.distanceTo(player) > (this.intensity === 'RELIEF' ? 40 : 24)
      )
        continue;
      if (!zone?.danger(p) && this.valid(p, radius, min)) return p;
    }
  }
  supply(count: number, rain = false) {
    const r = this.run,
      s = r.session;
    let added = 0;
    for (let i = 0; i < count && r.stock.length < 64; i++) {
      const m = new MetalObject(
        800000 + r.stock.length,
        catalog[[2, 4, 6, 8][i % 4]],
        0,
        0
      );
      const p = this.locate(m.body.boundingRadius, 5, rain ? 7 : 1.5);
      if (!p) break;
      m.body.position.copy(p);
      m.body.previousPosition.copy(p);
      m.spawn.copy(p);
      s.arena.add(m);
      s.collisions.register(m);
      r.stock.push({ wave: r.plan.n, id: m.id, mass: m.mass, rain });
      added++;
    }
    if (added) s.combat!.damage.debris.version++;
    return added;
  }
  warn(order: Order, recover?: Enemy) {
    const radius = units[order.kind].radius;
    const pos = this.locate(
      radius,
      radius >= 1 ? 16 : 12,
      order.kind === 'drone' ? 2 : radius + 0.02
    );
    if (!pos) return false;
    const run = this.run;
    this.warnings.push({
      pos,
      order,
      due: run.elapsed + (order.boss ? 1.5 : order.traits.length ? 1.25 : 1),
      recover,
    });
    if (!recover && order.traits.length)
      run.notify(
        (order.boss ? 'BOSS INCOMING' : 'ELITE ENEMY DETECTED') +
          ' · ' +
          units[order.kind].name +
          ' ' +
          order.traits.join(' / '),
        'elite'
      );
    return true;
  }
  materialize(w: Warning) {
    const { order: o, recover: e, pos } = w,
      r = this.run,
      c = r.session.combat!,
      plan = r.plan;
    if (e && !e.alive) return;
    const radius = units[o.kind].radius;
    if (
      !this.valid(pos, radius, radius >= 1 ? 16 : 12) ||
      (!e && c.living >= plan.cap)
    ) {
      if (!e) {
        this.queue.unshift(o);
        this.retries++;
        this.next = r.elapsed + 0.2;
      }
      return;
    }
    if (e) {
      e.pos.copy(pos);
      e.body.previousPosition.copy(pos);
      e.body.aabbNeedsUpdate = true;
      e.body.velocity.setZero();
      e.intent.setZero();
      e.enter('SPAWN', 0.5);
      e.stuck = 0;
      this.rescues++;
      return;
    }
    const bot = new Enemy(o.kind, c.enemies.length, pos),
      spec = bot.spec;
    bot.traits = o.traits;
    bot.boss = o.boss;
    bot.mark = o.mark;
    bot.coreAttacker =
      (plan.mission === 2 || r.defend) &&
      (bot.kind === 'scout' || bot.kind === 'guard');
    if (r.settings.test === 38) spec.parts = 1;
    const has = (t: (typeof o.traits)[number]) => o.traits.includes(t);
    spec.hp = bot.hp = Math.round(
      spec.hp *
        plan.hp *
        (o.boss ? 2 + plan.stage.id * 0.28 : o.traits.length ? 1.35 : 1)
    );
    spec.speed *= plan.speed * (bot.swift ? 1.24 : 1);
    spec.interval *= plan.interval * (has('OVERCHARGED') ? 0.72 : 1);
    if (has('OVERCHARGED')) spec.damage *= 1.22;
    if (has('REINFORCED')) bot.armor += 90;
    if (has('MAGNET RESISTANT'))
      spec.resistance = Math.max(0.92, spec.resistance);
    bot.volatileCore = has('VOLATILE CORE');
    if (has('REGENERATOR')) bot.regen = Math.ceil(bot.hp * 0.3);
    bot.checkpoint.copy(pos);
    if (o.boss) r.chief = bot.ai = new Boss(r.session, bot);
    c.add(bot);
    this.retries = 0;
  }
  inspect() {
    const r = this.run,
      s = r.session,
      c = s.combat!,
      p = s.player.body.position;
    const leaders = c.enemies.filter(
      (e) => e.alive && e.traits.includes('COMMANDER')
    );
    for (const e of c.enemies) {
      if (!e.alive) continue;
      e.commanded = leaders.some(
        (l) => l !== e && l.pos.distanceTo(e.pos) < 10
      );
      const invalid =
        Math.max(Math.abs(e.pos.x), Math.abs(e.pos.z)) > 30 ||
        e.pos.y < -0.5 ||
        e.pos.y > 6;
      if (
        e.pos.distanceTo(e.checkpoint) > 1.5 ||
        e.committed ||
        s.time - e.lastAttack < 1
      ) {
        e.checkpoint.copy(e.pos);
        e.stuck = 0;
      } else e.stuck += 0.5;
      if (
        (invalid || e.stuck >= 7) &&
        !this.warnings.some((w) => w.recover === e)
      )
        this.warn(e, e);
    }
    const active = c.living,
      queued = this.pending,
      time = r.elapsed,
      hp = s.player.hp,
      energy = s.field.energy;
    const elites = c.enemies.filter((e) => e.alive && e.traits.length).length;
    const silence = s.time - this.lastAttack,
      metal = this.usable();
    this.snapshot = {
      active,
      queued,
      hp,
      energy,
      titan: s.titan.online ? s.titan.index : -1,
      metal,
      silence,
      time,
      x: p.x,
      z: p.z,
      elites,
    };
    this.intensity =
      time < 4
        ? 'BUILDUP'
        : queued <= 2
          ? 'FINAL PUSH'
          : time % 19 > 15 ||
              ((hp < 30 || energy < 10 || metal < 6) &&
                active >= 3 &&
                silence < 3)
            ? 'RELIEF'
            : time % 19 > 10 || s.titan.online
              ? 'PEAK'
              : 'ASSAULT';
  }
  tick() {
    const r = this.run,
      t = r.elapsed,
      p = r.plan,
      c = r.session.combat!;
    if (t >= this.scan) {
      this.scan = t + 0.5;
      this.inspect();
    }
    if (p.mission === 1 && t >= p.limit) {
      this.queue.length = 0;
      this.warnings = this.warnings.filter((w) => w.recover);
    }
    for (let i = this.warnings.length - 1; i >= 0; i--)
      if (t >= this.warnings[i].due)
        this.materialize(this.warnings.splice(i, 1)[0]);
    if (t < this.next || !this.queue.length) return;
    if (
      r.chief &&
      (r.chief.intro ||
        (r.chief.aiming && r.chief.cast.shape === 'ultimate') ||
        r.chief.state === 'PHASE_TRANSITION')
    )
      return;
    if (this.retries >= 24) {
      r.fail('생성 경로 복구 실패 · 재도전해 주세요');
      return;
    }
    let slots = p.cap - c.living - this.warnings.length;
    if (slots <= 0) return;
    const relief = this.intensity === 'RELIEF',
      peak = this.intensity === 'PEAK';
    let batch = Math.min(
      slots,
      this.queue.length,
      relief ? 1 : peak ? 4 : 2 + (p.n >= 9 ? 1 : 0)
    );
    if (p.mission === 1 || (p.boss && this.queue[0]?.boss)) batch = 1;
    if (
      p.event === 'EMERGENCY REINFORCEMENT' &&
      r.eventDone &&
      this.queue.length >= 3
    )
      batch = Math.min(slots, 4);
    if (
      p.final &&
      !r.final &&
      this.queue.length <= batch &&
      t - r.eventAt > 2
    ) {
      r.final = true;
      r.notify('FINAL ASSAULT · 최종 증원', 'reinforce');
    }
    for (let i = 0; i < batch && this.queue.length; i++) {
      if (!this.warn(this.queue[0])) {
        this.retries++;
        this.next = t + 0.5;
        return;
      }
      this.queue.shift();
    }
    const pace = relief
      ? 5.8
      : peak
        ? 2
        : this.snapshot.silence > 5
          ? 2.6
          : 3.5 + Math.min(2, this.snapshot.active * 0.2);
    this.next =
      t + (p.mission === 1 ? (p.limit - 2) / p.total : pace * p.interval);
  }
}

import { Vec3 } from 'cannon-es';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Cue } from '../CollisionSystem.ts';
import { Enemy } from './Enemy.ts';
import {
  difficulty,
  units,
  scenarios,
  combatRules as rules,
  type Difficulty,
  type Kind,
} from './EnemyConfig.ts';
import { Navigation } from './Navigation.ts';
import { DamageSystem } from './DamageSystem.ts';
import { Projectiles } from './Projectiles.ts';
export type BattleOptions = {
  scenario: number;
  level: Difficulty;
  stress?: boolean;
  progression?: boolean;
  arenaIndex?: number;
};
export class CombatManager {
  s: TrainingSession;
  options: BattleOptions;
  enemies: Enemy[] = [];
  nav: Navigation;
  damage: DamageSystem;
  shots = new Projectiles();
  result?: 'win' | 'loss';
  nextSound = 0;
  nextDrone = 0;
  constructor(s: TrainingSession, options: BattleOptions) {
    this.s = s;
    this.options = options;
    this.nav = new Navigation(s.arena);
    this.shots.intercept = (from, to, power, limit) =>
      s.titan.weapon.golem?.intercept(from, to, power, limit) ||
      s.shield.collision.projectile(from, to, power, limit);
    this.damage = new DamageSystem(s, options.level);
    if (options.progression) return;
    const counts = scenarios[options.scenario].counts;
    const roster = Object.entries(counts).flatMap(([k, n]) =>
      Array<Kind>(n).fill(k as Kind)
    );
    if (options.stress) roster.push(...roster);
    for (const kind of roster.slice(0, rules.maxBots)) this.spawn(kind);
  }
  add(e: Enemy) {
    this.enemies.push(e);
    this.damage.bind(e);
    this.s.arena.physics.world.addBody(e.body);
  }
  spawn(kind: Kind) {
    const spec = units[kind],
      id = this.enemies.length;
    for (let i = 0; i < 420; i++) {
      const angle = (id + i) * 2.39996,
        r = 10 + ((id * 7 + i * 11) % 15);
      const pos = new Vec3(
        Math.sin(angle) * r,
        kind === 'drone' ? 2 : spec.radius + 0.02,
        3 - Math.cos(angle) * r
      );
      if (
        !this.nav.free(pos.x, pos.z, spec.radius + 0.3) ||
        this.enemies.some(
          (e) => e.pos.distanceTo(pos) < spec.radius + e.spec.radius + 1
        )
      )
        continue;
      if (
        this.s.arena.metals.some(
          (m) =>
            Math.hypot(m.body.position.x - pos.x, m.body.position.z - pos.z) <
            spec.radius + m.body.boundingRadius + 0.3
        )
      )
        continue;
      const e = new Enemy(kind, id, pos);
      if (this.options.scenario === 10) e.cooldown = 1.6 + id * 0.95;
      e.volatileCore =
        [16, 22].includes(this.options.scenario) ||
        (this.options.scenario === 18 && id % 3 === 1);
      this.add(e);
      return;
    }
    throw Error('No free spawn location for ' + kind);
  }
  emit(e: Enemy, type: Cue['type']) {
    const { x, y, z } = e.pos;
    this.s.collisions.events.push({ type, x, y, z });
  }
  get living() {
    return this.enemies.length - this.damage.kills;
  }
  get level() {
    const base = difficulty[this.options.level];
    return this.s.run ? { ...base, interval: 1 } : base;
  }
  canAttack(e: Enemy) {
    const boss = this.s.run?.chief;
    if (boss?.aiming && boss.cast.shape === 'ultimate') return false;
    let active = 0;
    for (const other of this.enemies)
      if (other.committed) {
        active++;
        if (
          (e.kind === 'striker' || e.kind === 'titan') &&
          (other.kind === 'striker' || other.kind === 'titan')
        )
          return false;
      }
    return active < this.level.slots;
  }
  decide(e: Enemy) {
    const w = this.s.titan.weapon;
    const target =
        this.s.run?.target(e) ??
        (e.kind === 'gunner' &&
        (e.id % 2 === 0 ||
          (this.s.field.mods.guardian > 1 && e.id % 3 !== 0)) &&
        w.golem &&
        this.s.titan.online
          ? w.center
          : this.s.player.body.position),
      delta = target.vsub(e.pos);
    delta.y = 0;
    const d = Math.max(0.01, delta.length());
    delta.scale(1 / d, e.facing);
    const clear = this.nav.visible(e.pos, target);
    e.slam =
      e.kind === 'titan' && e.nextSlam <= this.s.time && d < rules.slamRadius;
    const reach = e.slam ? rules.slamRadius : e.spec.range;
    const titan = this.s.titan;
    if (titan.online) {
      if (
        e.kind === 'scout' &&
        titan.index === 0 &&
        w.attackTime > 0 &&
        d < 6 &&
        (this.options.level === 'hard' ||
          (e.id % 3 !== 0 && this.options.level !== 'easy'))
      ) {
        e.enter('RETREAT');
        this.nav.steer(e, this.enemies, target, e.id % 2 ? 1 : -1, -0.65);
        return;
      }
      if (e.kind === 'striker' && titan.state === 'RECOVERING')
        e.cooldown -= 0.12;
      if (
        e.kind === 'gunner' &&
        d < 8 &&
        clear &&
        this.options.level !== 'easy'
      ) {
        e.enter('RETREAT');
        this.nav.steer(e, this.enemies, target, 0.32, -1);
        return;
      }
    }
    if (clear && d <= reach && e.cooldown <= 0 && this.canAttack(e)) {
      e.origin.copy(e.pos);
      e.aimY = (target.y + 0.36 - e.pos.y) / d;
      e.range =
        e.kind === 'striker'
          ? rules.chargeRange
          : e.kind === 'gunner'
            ? rules.shotSpeed * 1.7
            : reach;
      e.enter('TELEGRAPH', (e.slam ? 1.2 : e.spec.tell) * this.level.warning);
      e.intent.setZero();
      e.body.velocity.setZero();
      this.emit(e, e.kind === 'gunner' ? 'charge' : 'warning');
      return;
    }
    const sign = e.id % 2 ? 1 : -1;
    let forward = 1,
      side = 0;
    e.enter(d > 10 ? 'CHASE' : 'APPROACH');
    if (e.kind === 'gunner' && clear && d <= 20) {
      forward = d < 12 ? -0.9 : 0;
      side = sign * 0.65;
      e.enter(forward ? 'RETREAT' : 'STRAFE');
    } else if (e.kind === 'drone' && d < 8) {
      forward = d > 4 ? 0.6 : -0.12;
      side = 0.87;
      e.enter('SURROUND');
    } else if (e.kind === 'scout' && d < 14) {
      side = sign * (d > 4 ? 0.57 : 0.18) * this.level.flank;
      forward = e.cooldown > 0.7 && d < 3 ? -0.72 : 0.84;
      e.enter(forward < 0 ? 'RETREAT' : 'SURROUND');
    } else if (e.kind === 'guard') {
      const gun = this.enemies.find(
        (g) => g.kind === 'gunner' && g.alive && g.pos.distanceTo(e.pos) < 9
      );
      if (gun && d > 5)
        side =
          Math.sign(
            (gun.pos.z - e.pos.z) * delta.x - (gun.pos.x - e.pos.x) * delta.z
          ) * 0.35;
    } else if (d < e.spec.radius + 1) forward = 0;
    if (e.swift && d < 12) {
      side += sign * 0.45;
      if (this.s.time - e.lastAttack < 1) forward = -0.85;
    }
    this.nav.steer(e, this.enemies, target, side, forward);
  }
  attack(e: Enemy, dt: number) {
    const core = this.s.run?.target(e),
      p = core ?? this.s.player.body.position,
      delta = p.vsub(e.origin),
      dist = Math.hypot(delta.x, delta.z);
    if (e.kind === 'drone') {
      if (!e.burst) {
        this.shots.fire(e);
        this.emit(e, 'bolt');
        e.burst++;
      }
    } else if (e.kind === 'gunner') {
      if (e.burst < 3 && e.duration - e.timer >= e.burst * 0.14) {
        this.shots.fire(e);
        this.emit(e, 'bolt');
        e.burst++;
      }
    } else if (e.kind === 'striker') {
      e.body.velocity.x = e.facing.x * rules.chargeSpeed;
      e.body.velocity.z = e.facing.z * rules.chargeSpeed;
      if (e.pos.distanceTo(e.origin) >= rules.chargeRange) e.timer = 0;
    } else if (e.burst === 0) {
      e.burst++;
      const aligned = e.slam || delta.dot(e.facing) >= dist * 0.45;
      if (
        dist <= e.range &&
        aligned &&
        this.nav.visible(e.origin, p) &&
        Math.abs(delta.y) < (e.slam ? 0.99 : 1.65)
      ) {
        if (core) this.s.run!.damageCore(e.spec.damage);
        else {
          const damage = e.slam
            ? rules.slamDamage
            : this.s.shield.collision.melee(e);
          if (damage > 0)
            this.damage.hurt(
              damage,
              e.origin,
              e.kind === 'guard' || e.kind === 'titan' ? 8 : 2
            );
        }
      }
      if (e.slam) {
        this.emit(e, 'slam');
        e.nextSlam = this.s.time + 5;
      }
    }
    if (e.timer <= dt) {
      e.enter(
        'RECOVER',
        e.kind === 'striker' ? 1.5 : e.kind === 'titan' ? 1.25 : 0.27
      );
      e.body.velocity.x = 0;
      e.body.velocity.z = 0;
      e.intent.setZero();
    }
  }
  update(e: Enemy, dt: number) {
    const s = this.s,
      v = e.body.velocity;
    if (e.credit && e.credit.until < s.time) e.credit = undefined;
    e.timer = Math.max(0, e.timer - dt);
    e.cooldown -= dt * (e.commanded ? 1.25 : 1);
    if (e.regen > 0 && e.hp < e.spec.hp && s.time - e.lastDamage > 4) {
      e.hp++;
      e.regen--;
      e.lastDamage = s.time - 3.8;
    }
    e.stability -= dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.kind === 'drone') {
      const h =
        (s.environment?.danger(e.pos) ? 4 : 1.85) +
        0.31 * Math.sin(s.time * 2.4 + e.id);
      v.y = Math.min(4, Math.max(-4, (h - e.pos.y) * 5));
    }
    if (e.state === 'ATTACK') {
      this.attack(e, dt);
      return;
    }
    if (e.state === 'TELEGRAPH') {
      // A displaced attacker cannot strike from the warning left at its old position.
      if (e.pos.distanceTo(e.origin) > 1.1) {
        e.enter('RECOVER', 0.35);
        return;
      }
      v.x = v.z = 0;
      if (e.timer <= 0) {
        e.enter(
          'ATTACK',
          e.kind === 'striker'
            ? rules.chargeRange / rules.chargeSpeed
            : e.kind === 'gunner'
              ? 0.4
              : 0.09
        );
        e.cooldown =
          this.options.scenario === 10
            ? 4.75
            : e.spec.interval * this.level.interval;
        e.burst = 0;
        e.chargeScale = 1;
        e.lastAttack = s.time;
        s.run?.attacked(e);
        if (e.kind === 'striker') this.emit(e, 'rush');
        this.attack(e, dt);
      }
      return;
    }
    if (e.timer > 0) {
      const drag = e.state === 'KNOCKBACK' ? 0.98 : 0.8;
      v.x *= drag;
      v.z *= drag;
      return;
    }
    if (e.state === 'SPAWN') {
      this.emit(e, 'spawn');
      e.enter('IDLE', 0.12);
      return;
    }
    if (e.state === 'IDLE') {
      e.enter('DETECT', 0.15);
      return;
    }
    e.think -= dt;
    if (e.think <= 0) {
      e.think = 0.105 + 0.006 * (e.id % 6);
      this.decide(e);
    }
    const blend = 1 - Math.exp(-dt * 10);
    v.x += (e.intent.x - v.x) * blend;
    v.z += (e.intent.z - v.z) * blend;
    if (e.kind === 'drone' && this.nextDrone < s.time) {
      this.emit(e, 'drone');
      this.nextDrone = s.time + 0.82;
    }
    if ((e.kind === 'titan' || e.kind === 'scout') && this.nextSound < s.time) {
      this.emit(e, e.kind === 'scout' ? 'scout' : 'stomp');
      this.nextSound = s.time + 0.46;
    }
  }
  before(dt: number) {
    const s = this.s,
      origin = s.player.body.position;
    this.nav.update(origin, s.time);

    if (s.time > this.damage.expires) this.damage.combo = 0;
    const repel = s.field.firedAt === s.time;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.ai) e.ai.tick(dt);
      else this.update(e, dt);
      const d = e.pos.distanceTo(origin);
      if (
        (s.field.pulling || repel) &&
        d <= s.field.range &&
        d > 0.1 &&
        this.nav.visible(e.pos, origin)
      ) {
        const factor = (1 - e.spec.resistance) * (repel ? -11 : dt * 12);
        const v = e.body.velocity;
        v.x += ((origin.x - e.pos.x) / d) * factor;
        v.z += ((origin.z - e.pos.z) / d) * factor;
        if (repel && d < 6 && e.spec.resistance < 0.4) {
          e.enter('KNOCKBACK', 0.2);
          e.credit = undefined;
        }
      }
    }
    this.shots.step(dt, this.damage);
  }

  after() {
    this.damage.debris.flush(this.s);
    for (const e of this.enemies)
      if (e.alive) {
        const v = e.body.velocity;
        if (v.length() > 19) v.scale(19 / v.length(), v);
      }
    if (this.options.progression) return;
    const settling =
      this.s.burst.chain.pending.length ||
      this.s.burst.waves.some((w) => w.mode === 5);
    if (this.s.player.hp <= 0 || (!this.living && !settling)) {
      this.result = this.s.player.hp <= 0 ? 'loss' : 'win';
      const { x, y, z } = this.s.player.body.position;
      this.s.collisions.events.push({ type: this.result, x, y, z });
    }
  }
}

import { Vec3, type Body, type ContactEquation } from 'cannon-es';
import type { TrainingSession } from '../TrainingSession.ts';
import { config } from '../GameConfig.ts';
import type { MetalObject } from '../MetalObject.ts';
import {
  combatRules as rules,
  difficulty,
  ranks,
  type Difficulty,
} from './EnemyConfig.ts';
import type { Enemy, Credit } from './Enemy.ts';
import { Debris } from './Debris.ts';
export class DamageSystem {
  session: TrainingSession;
  level: Difficulty;
  debris = new Debris();
  combo = 0;
  peak = 0;
  expires = 0;
  lastMode = -1;
  kills = 0;
  chainHits = 0;
  lastHurt = -10;
  direction = 0;
  bots = new Map<Body, Enemy>();
  constructor(s: TrainingSession, level: Difficulty) {
    this.session = s;
    this.level = level;
  }
  bind(e: Enemy) {
    this.bots.set(e.body, e);
    e.body.addEventListener(
      'collide',
      (event: { body: Body; contact: ContactEquation }) => {
        if (!e.alive) return;
        const s = this.session,
          b = event.body,
          speed = Math.abs(event.contact.getImpactVelocityAlongNormal());
        const guardMetal = s.collisions.metals.get(b);
        if (
          guardMetal?.state === 'ORBITING' ||
          guardMetal?.state === 'DEPLOYING'
        ) {
          s.shield.collision.contact(e, guardMetal, speed);
          return;
        }
        if (e.kind === 'striker' && e.state === 'ATTACK' && speed > 4) {
          if (b === s.player.body) {
            this.hurt(e.spec.damage * e.chargeScale, e.pos, 7 * e.chargeScale);
            e.enter('RECOVER', 1.5);
          } else if (b.collisionFilterGroup === 4 || b.mass >= 35) {
            e.enter('STAGGER', 1.5);
            e.body.velocity.setZero();
          }
        }
        if (speed < 3.5) return;
        const m = s.collisions.metals.get(b);
        if (m && m.magnetic && m.slot < 0) {
          const relay = e.credit;
          if (
            e.state === 'KNOCKBACK' &&
            relay?.root &&
            relay.until > s.time &&
            relay.depth < relay.root.rules.depth &&
            !m.lastAttacker &&
            e.body.velocity.dot(m.body.position.vsub(e.pos)) > 0
          ) {
            m.root = relay.root;
            m.lastAttacker = 'player';
            m.creditUntil = relay.until;
            m.mode = relay.mode;
            m.depth = relay.depth + 1;
            m.power = 1;
            m.enhanced = false;
            m.movingShot = relay.fast;
            m.airShot = relay.air;
            m.counter = relay.counter;
            m.safeUntil = s.time + config.recovery;
            m.state = 'RECOVERING';
            e.credit = undefined;
            return;
          }
          const dir = m.body.velocity.vsub(e.body.velocity);
          dir.y = 0;
          dir.normalize();
          this.metal(e, m, speed, dir);
        }
        const other = this.bots.get(b);
        if (
          e.credit &&
          e.credit.until > s.time &&
          e.credit.depth < (e.credit.root?.rules.depth ?? 3) &&
          other?.alive &&
          speed > 5 &&
          e.state === 'KNOCKBACK'
        ) {
          const credit: Credit = {
            ...e.credit,
            depth: e.credit.depth + 1,
            source: 'knockback',
          };
          const dir = other.pos.vsub(e.pos);
          dir.normalize();
          this.hit(
            other,
            Math.min(55, speed * Math.sqrt(e.spec.mass) * 0.65),
            dir,
            credit,
            e.spec.mass
          );
          e.credit = undefined;
        }
        if (
          b === s.player.body &&
          e.state === 'KNOCKBACK' &&
          !e.credit &&
          speed > 7
        )
          this.hurt(5, e.pos, 3);
      }
    );
  }
  hurt(raw: number, source: Vec3, force: number) {
    const s = this.session,
      p = s.player;
    if (p.hp <= 0 || p.invulnerableFor > 0 || (s.run && !s.run.active))
      return false;
    raw = s.titan.weapon.protect(raw, source);
    const amount = Math.max(
      1,
      Math.round(
        raw * (s.run?.plan.damage ?? difficulty[this.level].damage) -
          rules.defense
      )
    );
    if (s.run) s.run.stats.taken += Math.min(p.hp, amount);
    p.hp = Math.max(0, p.hp - amount);
    p.invulnerableFor = rules.immune;
    const v = p.body.position.vsub(source);
    v.y = 0;
    v.normalize();
    if (force >= 4 && s.time - this.lastHurt > 0.65) {
      p.stop(true);
      p.remaining = Math.min(0.14, force * 0.016);
    }
    p.body.velocity.addScaledVector(force, v, p.body.velocity);
    this.direction = Math.atan2(-v.x, v.z);
    this.lastHurt = s.time;
    const { x, y, z } = p.body.position;
    s.collisions.events.push({ type: 'wound', x, y, z, amount });
    return true;
  }
  metal(e: Enemy, m: MetalObject, speed: number, dir: Vec3) {
    const time = this.session.time;
    const blockedUntil = e.lastHits.get(m.id) ?? 0;
    if (
      !e.alive ||
      speed < 3.5 ||
      (time < blockedUntil &&
        (!m.lastAttacker || m.creditUntil <= blockedUntil))
    )
      return;
    const credit: Credit | undefined =
      m.lastAttacker === 'player' && m.creditUntil > time
        ? {
            root: m.root,
            source: 'metal',
            until: m.creditUntil,
            depth: m.depth,
            mode: m.mode,
            fast: m.movingShot,
            air: m.airShot,
            counter: m.counter,
            enhanced: m.enhanced,
          }
        : undefined;
    if (!credit && m.speed < 5) return;
    // One damage award per launch and robot, even after a rebound.
    e.lastHits.set(m.id, credit ? credit.until : time + 0.35);
    const base =
      Math.sqrt(m.mass) *
      speed *
      0.4 *
      m.spec.damage *
      (credit ? m.power : 0.32);
    this.hit(
      e,
      base *
        (credit && m.chargedUntil > time ? 1.2 : 1) *
        (m.fallingUntil > time ? this.session.field.mods.collapse : 1),
      dir,
      credit,
      m.mass,
      180,
      speed
    );
    if (credit) m.chargedUntil = 0;
    if (credit && m.sourceId !== undefined)
      this.session.environment?.reward(m, e, credit);
  }
  hit(
    e: Enemy,
    raw: number,
    dir: Vec3,
    credit: Credit | undefined,
    mass: number,
    limit = 180,
    speed = 0
  ) {
    if (!e.alive) return;
    const s = this.session,
      fx = s.collisions,
      front = -dir.dot(e.facing),
      pos = e.pos;
    const rear = front < -0.52,
      side = Math.abs(front) <= 0.52;
    let factor = rear ? 1.5 : 1,
      label = '',
      broken = false;
    const root = credit?.root,
      depth = credit?.depth ?? 0;
    const wave = credit?.source === 'wave' || credit?.source === 'core';
    const decay = (root?.rules.decay ?? 0.72) ** depth;
    const armorHit =
      raw *
      decay *
      (credit?.source === 'wave' && root?.perfect
        ? root.rules.perfectArmor
        : 1);
    const exposed =
      rear || (e.kind === 'titan' && (e.armor === 0 || e.state === 'RECOVER'));
    if (e.kind === 'guard' && e.shield > 0 && e.state !== 'DISABLED') {
      if (front > 0.52) {
        factor = 0.2;
        e.shield = Math.max(0, e.shield - Math.round(armorHit));
        label = 'BLOCK';
        if (!e.shield) {
          this.debris.queue(e, undefined, true);
          broken = true;
        } else if (armorHit >= 55 || (credit?.mode === 10 && armorHit >= 22))
          e.enter('DISABLED', 0.72);
      } else if (side) factor = 0.75;
    }
    if (e.ai) factor = e.ai.impact(armorHit, dir, mass, credit);
    else if (e.kind === 'titan') {
      if (e.armor > 0) {
        e.armor = Math.max(
          0,
          e.armor - Math.round(armorHit * (mass >= 25 ? 1 : 0.35))
        );
        broken = e.armor === 0;
        factor *= 0.65;
      } else factor *= 1.3;
      if (e.state === 'RECOVER') factor *= 1.5;
      if (mass >= 35 || credit?.depth) factor *= 1.2;
    }
    if (e.traits.includes('REINFORCED')) {
      if (e.kind !== 'titan')
        e.armor = Math.max(0, e.armor - Math.round(armorHit));
      if (rear || e.state === 'RECOVER') factor *= 1.3;
      else if (e.armor) factor *= mass >= 25 ? 0.55 : 0.75;
    }
    if (e.kind === 'scout' && mass < 5) factor *= 1.25;
    if (e.kind === 'striker' && side && e.state === 'ATTACK') factor *= 1.3;
    if (credit && (credit.air || credit.fast)) factor *= s.field.mods.aerial;
    const amount = Math.min(
      e.hp,
      limit,
      Math.max(1, Math.round(raw * Math.min(2, factor) * decay))
    );
    e.hp -= amount;
    e.lastDamage = s.time;
    if (s.run && credit) {
      const t = s.run.stats;
      t.dealt += amount;
      if (credit.mode >= 20 && credit.mode < 28) {
        t.weaponDamage[credit.mode - 20] += amount;
        if (!e.alive && credit.mode === 25) t.golemKills++;
      }
      if (credit.mode >= 5 && credit.mode <= 8) t.shieldDamage += amount;
      if (credit.enhanced) t.counterDamage += amount;
      if (credit.depth)
        s.evolution.gain(
          s,
          'link-' + credit.root?.id + '-' + e.body.id + '-' + credit.depth,
          1
        );
    }
    e.flash = 0.2;
    const heavy = mass >= 25 || raw > 60 || credit?.enhanced === true;
    const stagger =
      broken ||
      (!wave &&
        (e.kind !== 'titan' || heavy) &&
        e.stability <= 0 &&
        (heavy || e.spec.resistance < 0.4 || amount > 22));
    if (!e.ai && stagger && e.alive && e.state !== 'DISABLED') {
      e.enter(
        broken ? 'DISABLED' : heavy ? 'KNOCKBACK' : 'STAGGER',
        broken ? 0.85 : heavy ? 0.36 : 0.17
      );
      e.stability = e.kind === 'titan' ? 1.8 : 0.68;
      e.credit = credit;
      e.body.velocity.addScaledVector(
        Math.min(
          14,
          (amount * 0.28 + mass * 0.14) * (credit?.enhanced ? 1.3 : 1)
        ) *
          (root ? root.rules.impulseDecay ** depth : 1) *
          (1 - 0.45 * e.spec.resistance),
        dir,
        e.body.velocity
      );
    }
    if (credit) {
      s.field.energy = Math.min(
        s.field.mods.energy,
        s.field.energy +
          (credit.mode >= 5 ? 0 : rules.impactRefund) +
          (e.hp === 0 && credit.mode < 9 ? rules.killRefund : 0)
      );
      if (s.time > this.expires) {
        this.combo = 0;
        this.lastMode = -1;
      }
      this.combo++;
      if (this.combo % 5 === 0 && s.run)
        s.run.rewards.grant('combo-' + s.time, Math.min(150, this.combo * 5));
      this.peak = Math.max(this.peak, this.combo);
      this.expires = s.time + rules.comboWindow;
      const varied = this.lastMode >= 0 && this.lastMode !== credit.mode;
      this.lastMode = credit.mode;
      const bonus =
        Number(varied) * 10 +
        Number(credit.air) * 15 +
        Number(credit.fast) * 10 +
        Number(credit.counter) * 15 +
        Number(!!credit.enhanced) * 35 +
        depth * 15;
      fx.score += Math.round(
        (amount + bonus + (e.hp === 0 ? 100 : 0)) *
          (1 + Math.min(1, this.combo * 0.025)) *
          (depth && root?.perfect ? root.rules.perfectScore : 1)
      );
      if (depth) {
        this.chainHits++;
        s.burst.chain.impact(credit, pos);
      }
      const rank = ranks.get(this.combo);
      if (rank)
        fx.events.push({
          type: 'combo',
          x: pos.x,
          y: pos.y,
          z: pos.z,
          label: rank,
        });
    }
    if (!e.alive) {
      this.kills++;
      if (credit)
        s.evolution.gain(s, 'enemy-' + e.body.id, e.traits.length ? 5 : 2);
      e.ai?.die();
      s.run?.defeated(e, credit, mass);
      e.enter('DEAD');
      e.body.collisionFilterMask = 0;
      e.body.velocity.setZero();
      s.burst.chain.onKill(e, credit, raw, exposed, mass);
      this.debris.queue(e, credit);
      fx.events.push({
        type: 'destroy',
        x: pos.x,
        y: pos.y,
        z: pos.z,
        label: 'ENEMY DESTROYED',
        boss: !!e.ai,
        mass: e.spec.mass,
      });
    }
    label = broken
      ? 'ARMOR BREAK'
      : depth
        ? 'CHAIN HIT'
        : factor > 1
          ? 'CRITICAL'
          : label || (stagger ? 'STAGGER' : '');
    fx.events.push({
      type: broken
        ? 'break'
        : factor > 1
          ? 'critical'
          : label === 'BLOCK'
            ? 'shield'
            : 'hit',
      amount,
      speed,
      dx: dir.x,
      dz: dir.z,
      radius: e.spec.radius,
      boss: !!e.ai,
      lethal: !e.alive,
      sourceMode: credit?.mode,
      weapon: (credit?.mode ?? 0) >= 20,
      label,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      mass,
    });
  }
}

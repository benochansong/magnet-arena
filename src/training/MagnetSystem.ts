import { Body, RaycastResult, Vec3 } from 'cannon-es';
import type { ArenaManager } from './ArenaManager.ts';
import type { CollisionSystem } from './CollisionSystem.ts';
import { attacks, config } from './GameConfig.ts';
import type { MetalObject } from './MetalObject.ts';
import type { PlayerController, Command } from './PlayerController.ts';
const clamp = (n: number) => Math.max(0, Math.min(1, n));
import type { ShieldManager } from './shield/ShieldManager.ts';
import { base as baseMods, type Modifiers } from './evolution/Registry.ts';
export class MagnetSystem {
  mods: Modifiers = baseMods;
  zoneForce = 1;
  zoneLaunch = 1;
  zoneHeat = 1;
  cooling = 1;
  recovery = 1;
  get force() {
    return Math.min(3, this.mods.force * this.zoneForce);
  }
  shield?: ShieldManager;
  held: MetalObject[] = [];
  energy = config.energy;
  cooldown = 0;
  grace = 0;
  delay = 0;
  pulling = false;
  pullMode = 0;
  attack = 4;
  chargeTime = 0;
  heavyTime = 0;
  chargingHeavy = false;
  rapid = false;
  heat = 0;
  lock = 0;
  lastWarning = -2;
  nextScan = 0;
  firedAt = -1;
  ray = new RaycastResult();
  get mass() {
    return this.held.reduce((sum, m) => sum + m.mass, 0);
  }
  get boost() {
    return this.chargeTime < config.chargeStart
      ? 0
      : clamp(this.chargeTime / config.chargeMax);
  }
  get limit() {
    return Math.min(
      180,
      this.mods.sovereign + (config.chargedMass - config.maxMass) * this.boost
    );
  }
  get capacity() {
    return Math.min(
      360,
      this.mods.capacity +
        (config.chargedCapacity - config.capacity) * this.boost
    );
  }
  get range() {
    return (
      (this.mods.range + (config.chargedRange - config.range) * this.boost) *
      (this.shield?.session.run?.jammed ? 0.8 : 1)
    );
  }
  get charge() {
    return Math.max(this.heavyTime, this.chargeTime) / config.chargeMax;
  }
  cancel() {
    this.chargeTime = 0;
    this.heavyTime = 0;
    this.chargingHeavy = false;
    this.rapid = false;
    this.pulling = false;
  }
  release(time: number) {
    for (const m of this.held) {
      m.state = 'RECOVERING';
      m.safeUntil = time + 0.15;
      m.slot = -1;
      m.body.collisionFilterMask = -1;
      m.body.collisionFilterGroup = 1;
    }
    this.held = [];
    this.grace = 0;
  }
  spend(cost: number, heat: number) {
    if (this.energy + 1e-9 < cost) return false;
    this.energy = Math.max(0, this.energy - cost);
    this.heat = Math.min(
      config.heatMax,
      this.heat + heat * this.mods.heat * this.zoneHeat
    );
    this.delay = config.regenDelay;
    return true;
  }
  blocked(m: MetalObject, p: PlayerController, a: ArenaManager) {
    this.ray.reset();
    const from = p.body.position.vadd(new Vec3(0, 0.35, 0));
    return a.physics.world.raycastClosest(
      from,
      m.body.position,
      { collisionFilterMask: 4, skipBackfaces: true },
      this.ray
    );
  }
  reason(m: MetalObject, p: PlayerController, a: ArenaManager) {
    if (!m.durability) return '파손';
    if (!m.magnetic) return '비금속';
    if (this.held.includes(m)) return '제어 중';
    if (this.lock > 0) return '과부하';
    if (m.mass > this.limit) return '출력 부족';
    if (!['SLEEPING', 'IDLE'].includes(m.state)) return '재포획 대기';
    if (m.body.position.distanceTo(p.body.position) > this.range)
      return '범위 밖';
    if (
      this.held.length >= this.mods.slots ||
      this.mass + m.mass > this.capacity
    )
      return '용량 부족';
    if (this.blocked(m, p, a)) return '장애물';
    return '포획 가능';
  }
  collect(input: Command, p: PlayerController, a: ArenaManager) {
    const origin = p.body.position;
    const candidates = a.metals.filter(
      (m) =>
        m.magnetic &&
        (m.state === 'IDLE' || m.state === 'SLEEPING') &&
        m.mass <= this.limit &&
        m.body.position.distanceSquared(origin) <= this.range ** 2
    );
    const rank = (m: MetalObject) => {
      const v = m.body.position.vsub(origin),
        length = v.length();
      return (
        length +
        0.018 * m.mass -
        (1.8 * (v.x * p.facing.x + v.z * p.facing.z)) / Math.max(0.1, length)
      );
    };
    const titan = this.shield?.session.titan;
    if (titan?.recommend && this.pullMode === 0) {
      const fit = (m: MetalObject) =>
        Math.abs(m.mass - 16) * 1.1 +
        rank(m) -
        (titan.plan.match.test(m.spec.name) ? 1.2 : 0);
      candidates.sort((a, b) => fit(a) - fit(b));
    } else candidates.sort((l, r) => rank(l) - rank(r));
    for (const m of candidates) {
      if (this.held.length >= this.mods.slots) break;
      if (this.pullMode === 1 && m.id !== input.selected) continue;
      if (this.mass + m.mass > this.capacity || this.blocked(m, p, a)) continue;
      this.take(m);
    }
  }
  take(m: MetalObject) {
    if (m.slot >= 0 || !m.magnetic || !m.durability) return;
    m.fallingUntil = 0;
    this.shield?.session.environment?.recycle(m);
    this.shield?.session.run?.collect(m);
    if (this.shield?.session.titan?.recommend)
      this.shield.session.titan.cue('salvage', m.body.position);
    m.enhanced = false;
    m.root = undefined;
    const occupied = new Set(this.held.map((x) => x.slot));
    let slot = 0;
    while (occupied.has(slot)) slot++;
    m.slot = slot;
    m.state = 'ATTRACTING';
    m.snagTime = 0;
    m.lastAttacker = null;
    m.power = 1;
    m.depth = 0;
    m.body.collisionFilterMask = ~2;
    m.body.wakeUp();
    this.held.push(m);
  }
  hover(p: PlayerController, a?: ArenaManager, time = 0) {
    const origin = p.body.position,
      yaw = Math.atan2(p.facing.x, p.facing.z);
    const load = 1 - 0.14 * Math.min(1, this.mass / this.capacity);
    const drift = clamp((p.speed - 7) / 10),
      velocity = p.body.velocity;
    const heading = Math.atan2(velocity.x, velocity.z);
    for (let i = this.held.length - 1; i >= 0; i--) {
      const m = this.held[i];
      if (
        a &&
        m.body.position.distanceSquared(origin) > 25 &&
        this.blocked(m, p, a)
      )
        m.snagTime += config.step;
      else m.snagTime = 0;
      if (
        m.snagTime > 0.2 ||
        m.body.position.distanceSquared(origin) > 20 ** 2
      ) {
        this.held.splice(i, 1);
        m.slot = -1;
        m.body.collisionFilterMask = -1;
        m.state = 'RECOVERING';
        m.safeUntil = time + config.recovery;
        continue;
      }
      const angle = yaw + (m.slot * Math.PI * 2) / this.mods.slots,
        r =
          2.05 +
          0.16 * (this.mods.slots - 8) +
          Math.min(2.4, 0.22 * Math.sqrt(m.mass));
      const goal = new Vec3(
        origin.x + Math.sin(angle) * r,
        origin.y + 1 + 0.04 * Math.sqrt(m.mass),
        origin.z + Math.cos(angle) * r
      );
      if (drift > 0) {
        const trail = heading + Math.PI + ((m.slot % 4) - 1.5) * 0.62;
        const radius = r + Math.floor(m.slot / 4) * 1.65;
        goal.x += drift * (origin.x + Math.sin(trail) * radius - goal.x);
        goal.z += drift * (origin.z + Math.cos(trail) * radius - goal.z);
        goal.y += drift * (m.slot % 2) * 0.55;
      }
      const delta = goal.vsub(m.body.position),
        k =
          (config.spring *
            Math.min(
              3,
              this.force *
                (m.debris || m.sourceId !== undefined ? this.mods.scrap : 1)
            ) *
            load *
            (1 + 0.8 * this.boost + drift * 1.6)) /
          Math.sqrt(Math.max(1, m.mass));
      if (delta.length() < 0.8) m.state = 'HELD';
      const accel = delta.scale(k);
      accel.vsub(
        m.body.velocity.vsub(p.body.velocity).scale(2 * Math.sqrt(k)),
        accel
      );
      accel.y -= config.gravity;
      const force = accel.scale(m.mass),
        max =
          config.maxForce * this.force * (1 + 0.8 * this.boost + drift * 1.3);
      if (force.length() > max) force.scale(max / force.length(), force);
      m.body.applyForce(force);
    }
  }
  ammunition() {
    const list = [...this.held];
    if (this.shield?.engaged && this.attack === 0) {
      const p = this.shield.session.player;
      const forward = (m: MetalObject) =>
        m.body.position.x * p.facing.x + m.body.position.z * p.facing.z;
      list.sort((a, b) => forward(b) - forward(a));
    }
    if (this.attack === 3)
      return list.sort((a, b) => b.mass - a.mass).slice(0, 1);
    if (this.attack === 1 || this.attack === 2)
      list.sort((a, b) => a.mass - b.mass);
    if (this.attack === 2) return list.slice(0, 5);
    return this.attack === 4 ? list : list.slice(0, 1);
  }
  velocity(
    m: MetalObject,
    aim: { x: number; z: number; y?: number },
    angle: number,
    charge: number,
    playerVelocity?: Vec3
  ) {
    const b = m.body,
      dx = aim.x - b.position.x,
      dz = aim.z - b.position.z,
      dist = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz) + angle;
    const base =
      config.maxShot -
      (config.maxShot - config.minShot) *
        Math.min(1, Math.sqrt(m.mass / config.maxMass));
    const speed = Math.min(
      config.topSpeed - 1,
      base *
        Math.min(2, this.mods.launch * this.zoneLaunch) *
        (this.attack === 3 ? 1 + (config.maxOutput - 1) * charge : 1)
    );
    const flight = Math.min(1.15, dist / speed);
    const vy = Math.min(
      8,
      Math.max(
        -8,
        ((aim.y || 1) - b.position.y) / Math.max(0.12, flight) -
          (config.gravity * flight) / 2
      )
    );
    const v = new Vec3(Math.sin(yaw) * speed, vy, Math.cos(yaw) * speed);
    if (playerVelocity) v.addScaledVector(config.shotCarry, playerVelocity, v);
    if (v.length() > config.topSpeed) v.scale(config.topSpeed / v.length(), v);
    return v;
  }
  fire(
    input: Command,
    p: PlayerController,
    a: ArenaManager,
    fx: CollisionSystem,
    charge = 0
  ) {
    const fallback = this.held.length === 0,
      mode = attacks[this.attack];
    const shots = fallback
      ? a.metals.filter((m) => {
          const d = m.body.position.vsub(p.body.position),
            len = d.length();
          return (
            m.magnetic &&
            m.mass <= this.limit &&
            (m.state === 'IDLE' || m.state === 'SLEEPING') &&
            len < 6 &&
            d.x * p.facing.x + d.z * p.facing.z > 0.6 * len &&
            !this.blocked(m, p, a)
          );
        })
      : this.ammunition();
    const cost = fallback
      ? config.repelCost
      : mode.cost * (this.attack === 3 ? 1 + 0.2 * charge : 1);
    if (
      !this.spend(
        cost * (this.attack === 3 ? this.mods.chargeCost : 1),
        fallback ? 8 : mode.heat
      )
    ) {
      this.warn(p, fx);
      this.rapid = false;
      return;
    }
    const boosted = !!(shots.length && this.shield?.consume());
    const root = this.shield?.session.burst.chain.root();
    this.firedAt = fx.time;
    this.cooldown = fallback ? config.cooldown : mode.cd;
    this.held = this.held.filter((m) => !shots.includes(m));
    shots.forEach((m, i) => {
      const fraction = shots.length > 1 ? i / (shots.length - 1) - 0.5 : 0;
      const angle = fallback
        ? 0
        : this.attack === 2
          ? (fraction * config.spread * Math.PI) / 180
          : this.attack === 4
            ? fraction * 0.045
            : 0;
      const b = m.body;
      const destination = fallback
        ? { x: b.position.x + p.facing.x * 6, z: b.position.z + p.facing.z * 6 }
        : input.aim;
      const v = this.velocity(m, destination, angle, charge, p.body.velocity);
      m.fallingUntil = 0;
      m.movingShot = p.fast || !p.grounded || p.speed > config.moveSpeed;
      m.mode = this.attack;
      m.airShot = !p.grounded;
      m.counter = boosted || fx.time - p.lastDodge < 0.85;
      m.enhanced = boosted;
      if (boosted)
        v.scale(Math.min(1.14, config.topSpeed / Math.max(1, v.length())), v);
      b.collisionFilterGroup = 1;
      b.wakeUp();
      b.collisionFilterMask = -1;
      b.applyImpulse(v.vsub(b.velocity).scale(m.mass), new Vec3(0, 0.024, 0));
      m.state = 'LAUNCHED';
      m.slot = -1;
      m.safeUntil = fx.time + config.recovery;
      m.root = root;
      m.creditUntil = root?.until ?? fx.time + 2.5;
      m.lastAttacker = 'player';
      m.depth = 0;
      m.power = fallback
        ? 1
        : mode.factor *
          (1 + charge * 0.55) *
          (boosted ? this.shield!.rules.counterDamage : 1) *
          (this.attack === 4 && this.mods.sovereign > config.maxMass
            ? 1 + Math.min(0.35, m.mass / 180)
            : 1) *
          (m.mass >= 25 ? 1 + this.mods.artillery : 1);
    });
    const { x, y, z } = p.body.position;
    fx.events.push({
      type: 'shot',
      salvo: shots.length,
      guardShot: !!this.shield?.engaged,
      sourceMode: this.attack,
      x,
      y,
      z,
      mass: shots.reduce((s, m) => s + m.mass, 0),
      strength: 1 + charge + (boosted ? 0.6 : 0),
    });
  }
  update(
    input: Command,
    p: PlayerController,
    a: ArenaManager,
    fx: CollisionSystem,
    dt: number
  ) {
    const time = fx.time;
    const env = this.shield?.session.environment;
    env?.resetAim(input);
    for (const m of a.metals) {
      if (m.lastAttacker && time >= m.creditUntil) {
        m.lastAttacker = null;
        m.root = undefined;
        m.power = 1;
        m.depth = 0;
      }
      if (m.slot >= 0) continue;
      if (m.state === 'IMPACTED' && time >= m.impactUntil)
        m.state = 'RECOVERING';
      if (
        (m.state === 'LAUNCHED' || m.state === 'RECOVERING') &&
        time >= m.safeUntil
      )
        m.state = 'IDLE';
      if (m.state === 'IDLE' || m.state === 'SLEEPING')
        m.state = m.body.sleepState === Body.SLEEPING ? 'SLEEPING' : 'IDLE';
    }
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.delay = Math.max(0, this.delay - dt);
    this.pulling = false;
    if (input.cycle || input.pickPull !== undefined) {
      this.pullMode = input.pickPull ?? (this.pullMode + 1) % 3;
      this.chargeTime = 0;
      this.nextScan = 0;
    }
    if (
      input.attack !== undefined &&
      attacks[input.attack] &&
      this.attack !== input.attack
    ) {
      this.attack = input.attack;
      this.heavyTime = 0;
      this.chargingHeavy = false;
      this.rapid = false;
    }
    if (this.lock > 0) {
      this.lock = Math.max(0, this.lock - dt);
      this.heat = Math.max(0, this.heat - 32 * dt);
      this.recover(dt);
      return;
    }
    if (this.heat >= config.heatMax) {
      this.trip(p, fx);
      return;
    }
    this.shield?.input(input, dt);
    if (this.heat >= config.heatMax) {
      this.trip(p, fx);
      return;
    }
    const before = this.energy;
    if (
      !this.shield?.engaged &&
      input.pull &&
      this.pullMode !== 2 &&
      (this.mass > this.mods.capacity ||
        this.held.some((m) => m.mass > this.mods.sovereign))
    )
      this.release(time);
    if (input.repel && this.attack === 1) this.rapid = true;
    if (
      this.attack === 3 &&
      input.repel &&
      this.cooldown === 0 &&
      this.held.length
    ) {
      this.chargingHeavy =
        this.energy >= attacks[3].cost * this.mods.chargeCost;
      if (!this.chargingHeavy) this.warn(p, fx);
    }
    const wasHeavy = this.chargingHeavy;
    if (wasHeavy) {
      this.heavyTime = Math.min(config.chargeMax, this.heavyTime + dt);
      if (
        this.energy <
        attacks[3].cost *
          this.mods.chargeCost *
          (1 + (0.2 * this.heavyTime) / config.chargeMax)
      ) {
        this.cancel();
        if (!this.shield?.engaged) this.release(time);
        this.warn(p, fx);
      } else if (input.released) {
        if (this.heavyTime >= config.chargeStart)
          this.fire(input, p, a, fx, this.heavyTime / config.chargeMax);
        this.chargingHeavy = false;
        this.heavyTime = 0;
      }
    } else if (
      this.cooldown === 0 &&
      (this.attack !== 3 || !this.held.length) &&
      (input.repel || (this.rapid && input.right && this.held.length))
    ) {
      this.fire(input, p, a, fx);
    }
    if (input.released || !this.held.length) this.rapid = false;
    if (this.shield?.engaged) {
      if (this.heat >= config.heatMax) this.trip(p, fx);
      else this.shield.drive(dt);
      return;
    }
    if (!input.pull) this.chargeTime = 0;
    if (
      input.pull &&
      !wasHeavy &&
      !input.repel &&
      before === this.energy &&
      env?.tear(input, dt)
    ) {
      this.grace = this.mods.grace;
    } else if (
      input.pull &&
      !wasHeavy &&
      !input.repel &&
      before === this.energy
    ) {
      if (this.pullMode === 2)
        this.chargeTime = Math.min(config.chargeMax, this.chargeTime + dt);
      const cost =
        config.pullCost * (this.pullMode === 2 ? 1.4 + this.boost : 1);
      if (
        this.spend(
          cost * dt,
          (this.pullMode === 2 ? config.massHeat : config.pullHeat) * dt
        )
      ) {
        this.grace = this.mods.grace;
        this.pulling = true;
        if (time >= this.nextScan) {
          this.collect(input, p, a);
          this.nextScan = time + 0.09;
        }
      } else {
        this.release(time);
        this.cancel();
        this.warn(p, fx);
      }
    } else if (this.held.length) {
      if (!wasHeavy) this.grace = Math.max(0, this.grace - dt);
      if (!this.grace || !this.spend(config.graceCost * dt, 0))
        this.release(time);
    }
    if (this.energy === before && !input.pull && !wasHeavy) {
      this.recover(dt);
      this.heat = Math.max(0, this.heat - config.heatCool * this.cooling * dt);
    }
    if (this.heat >= config.heatMax) {
      this.trip(p, fx);
      return;
    }
    this.hover(p, a, time);
  }
  trip(p: PlayerController, fx: CollisionSystem) {
    this.shield?.stop(true);
    this.lock = config.heatLock;
    this.release(fx.time);
    this.cancel();
    const { x, y, z } = p.body.position;
    fx.events.push({ type: 'overheat', x, y, z });
  }
  recover(dt: number) {
    if (!this.delay)
      this.energy = Math.min(
        this.mods.energy,
        this.energy + Math.min(30, this.mods.regen * this.recovery) * dt
      );
  }
  warn(p: PlayerController, fx: CollisionSystem) {
    if (fx.time - this.lastWarning < 0.6) return;
    this.lastWarning = fx.time;
    const { x, y, z } = p.body.position;
    fx.events.push({ type: 'empty', x, y, z });
  }
}

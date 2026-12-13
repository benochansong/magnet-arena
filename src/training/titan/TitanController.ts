import { IronGolem } from './IronGolem.ts';
import {
  Material,
  Sphere,
  Body,
  Vec3,
  RaycastResult,
  type ContactEquation,
} from 'cannon-es';
import type { TitanAssembly } from './TitanAssembly.ts';
import type { Command } from '../PlayerController.ts';
import type { MetalObject } from '../MetalObject.ts';
import type { Credit, Enemy } from '../combat/Enemy.ts';
import type { Part } from '../destruction/DestructibleObject.ts';
import { clamp } from './AssemblyConfig.ts';
import { config } from '../GameConfig.ts';
export function distance(p: Vec3, a: Vec3, b: Vec3) {
  const delta = b.vsub(a);
  const u = clamp(p.vsub(a).dot(delta) / (delta.lengthSquared() || 1));
  return p.distanceTo(a.addScaledVector(u, delta));
}
export class TitanController {
  t: TitanAssembly;
  golem?: IronGolem;
  ball?: Body;
  dir = new Vec3();
  center = new Vec3();
  target = new Vec3();
  credit?: Credit;
  next = 0;
  attackTime = 0;
  duration = 0;
  power = 0;
  serial = 0;
  hitsInRow = 0;
  lastContact = -10;
  awakenedAt = -1;
  awaken(name: string, pos: Vec3, radius: number, power = 0.38) {
    const s = this.s;
    if (
      !s.field.mods.awakening ||
      this.awakenedAt > s.time ||
      !this.credit ||
      !this.t.parts.length
    )
      return;
    this.awakenedAt = s.time + 0.45;
    s.evolution.pulse(s, name, pos, radius, this.strength * power, this.credit);
  }
  sign = 1;
  hit = new Map<Body, number>();
  walls = new Map<number, number>();
  counter = false;

  count = 0;

  lastCue = 0;
  get s() {
    return this.t.s;
  }
  get origin() {
    return this.s.player.body.position;
  }
  get yaw() {
    return Math.atan2(this.dir.x, this.dir.z);
  }
  constructor(t: TitanAssembly) {
    this.t = t;
  }
  reset(counter: boolean) {
    this.golem = this.t.index === 5 ? new IronGolem(this) : undefined;
    this.hitsInRow = 0;
    this.awakenedAt = -1;
    this.lastContact = -10;
    this.counter = counter;
    this.next = this.attackTime = this.serial = this.power = 0;
    this.lastCue = this.beamUntil = 0;
    this.dash = false;
    this.sign = 1;
    this.center.copy(this.origin);
    this.target.copy(this.origin);
    this.hit.clear();
    this.walls.clear();
    this.credit = undefined;
    this.face();
  }
  face() {
    const f = this.s.player.facing;
    this.dir.set(f.x, 0, f.z);
  }

  dispose() {
    if (this.armored) this.resize(false);
    if (this.golem) {
      this.golem.state = 'DISASSEMBLE';
      this.golem = undefined;
    }
    if (this.ball) {
      this.ball.removeEventListener('collide', this.onRoll);
      this.s.arena.physics.world.removeBody(this.ball);
      this.ball = undefined;
    }
    this.contacts.length = 0;
  }
  after() {
    const b = this.ball;
    if (!b) return;
    const t = this.t,
      s = this.s;
    if (b.velocity.length() > 24)
      b.velocity.scale(24 / b.velocity.length(), b.velocity);
    for (const hit of this.contacts) {
      const e = s.combat?.damage.bots.get(hit.body),
        part = s.environment?.byBody.get(hit.body);
      const k = clamp(hit.speed / 15, 0.28, 1.45) * t.rules.roll;
      if (e) this.strike(e, b.position, k);
      if (part?.attached) this.wall(part, 2.45 * k);
      const m = s.collisions.metals.get(hit.body);
      if (m && m.slot < 0 && m.magnetic && this.credit) {
        m.root = this.credit.root;
        m.lastAttacker = 'player';
        m.creditUntil = this.credit.until;
        m.depth = 1;
        m.mode = 21;
      }
      if (hit.speed > 8 && (e || part || m))
        this.awaken('IRON SCATTER', b.position, 4, 0.26);
      if (hit.speed > 5) {
        t.wear(hit.speed * 0.45);
        if (!this.ball) break;
        if (b.mass !== t.data.mass) {
          b.mass = t.data.mass;
          const shape = b.shapes[0] as Sphere;
          shape.radius = this.radius;
          shape.updateBoundingSphereRadius();
          b.updateBoundingRadius();
          b.updateMassProperties();
          b.aabbNeedsUpdate = true;
        }
        b.velocity.scale(0.94, b.velocity);
      }
    }
    this.contacts.length = 0;
    if (this.ball) {
      this.sphere();
      if (
        s.time >= this.until ||
        b.position.y < -1 ||
        Math.max(Math.abs(b.position.x), Math.abs(b.position.z)) > 30
      )
        t.end();
    }
  }
  root() {
    const p = this.s.player,
      root = this.s.burst.chain.root(this.counter);
    this.credit = {
      root,
      mode: 20 + this.t.index,
      until: root.until,
      depth: 0,
      fast: p.fast,
      air: !p.grounded,
      counter: this.counter,
      enhanced: this.counter,
      source: 'metal',
    };
    this.hit.clear();
    this.walls.clear();
    this.count = 0;
  }
  get strength() {
    const t = this.t,
      d = t.data;
    return (
      d.damage *
      (1 + this.power * 0.62) *
      (0.45 + (0.55 * d.mass) / t.maxMass) *
      (this.credit?.enhanced ? 1.28 : 1)
    );
  }
  strike(e: Enemy, point: Vec3, scale = 1, interval = 10) {
    const s = this.s,
      t = this.t,
      c = this.credit;
    if (!c || !e.alive || !t.online || (this.hit.get(e.body) ?? 0) > s.time)
      return;
    this.hit.set(e.body, s.time + interval);
    const dir = e.pos.vsub(point);
    dir.y = 0;
    if (!dir.normalize()) dir.copy(this.dir);
    const light = e.kind === 'drone' || e.kind === 'scout';
    const factor =
      light && (t.index === 2 || t.index === 6)
        ? 1.25
        : e.kind === 'titan' && t.index === 2
          ? 0.64
          : 1;
    s.combat!.damage.hit(
      e,
      this.strength * scale * factor,
      dir,
      c,
      t.data.mass
    );
    if (
      e.alive &&
      e.kind === 'guard' &&
      [0, 3, 7].includes(t.index) &&
      this.power > 0.4
    )
      e.enter('DISABLED', 0.68);
    if (
      e.alive &&
      e.kind === 'striker' &&
      e.state === 'ATTACK' &&
      t.data.mass > 45
    )
      e.enter('STAGGER', 0.4);
    this.count++;
    if (t.index === 3 || t.index === 5) {
      if (t.index === 3 && s.time - this.lastContact > 2) this.hitsInRow = 0;
      this.lastContact = s.time;
      this.hitsInRow++;
      if (this.hitsInRow % 3 === 0)
        this.awaken(
          t.index === 3 ? 'TITAN COMBO' : 'GOLEM CRUSH',
          e.pos,
          4,
          0.68
        );
      if (t.index === 5 && t.giant && this.hitsInRow % 2 === 0)
        s.evolution.pulse(s, 'TITAN GOLEM', e.pos, 4, this.strength * 0.32, c);
    }
    t.combos.hit(e);
    t.cue('titanHit', e.pos);
  }
  wall(p: Part, scale = 1) {
    if ((this.walls.get(p.owner.id) ?? 0) > this.s.time || !p.attached) return;
    this.walls.set(p.owner.id, this.s.time + (this.t.index === 6 ? 0.5 : 10));
    this.s.environment!.pending.push({
      p,
      credit: this.credit,
      cause: this.t.plan.name,
      damage: this.strength * scale,
      dir: this.dir.clone(),
    });
    this.t.cue('titanHit', p.metal.body.position);
  }
  // Clip the control path against the same fixed bodies used by the arena.
  clip(from: Vec3, to: Vec3, pad: number, damage = 0) {
    const r = new RaycastResult();
    if (
      this.s.arena.physics.world.raycastClosest(
        from,
        to,
        { collisionFilterMask: 4 },
        r
      )
    ) {
      const p = r.body && this.s.environment?.byBody.get(r.body);
      if (p && damage) this.wall(p, damage);
      const d = to.vsub(from);
      d.normalize();
      return from.addScaledVector(Math.max(0, r.distance - pad), d);
    }
    return to;
  }
  local(x: number, y: number, z: number, base = this.center, yaw = this.yaw) {
    const a = Math.sin(yaw),
      b = Math.cos(yaw);
    return new Vec3(base.x + x * b + z * a, base.y + y, base.z + z * b - x * a);
  }
  pose(m: MetalObject, v: Vec3, size: number, yaw = this.yaw, spin = 0) {
    const t = this.t,
      b = m.body,
      p = t.progress;
    if (p < 1) {
      const u = clamp(
        (p - (0.24 * t.parts.indexOf(m)) / t.parts.length) / 0.76
      );
      const start = t.starts.get(m)!;
      start.lerp(v, u * u * (3 - 2 * u), v);
      spin += (1 - u) * Math.PI * 2;
    }
    v.x = clamp(v.x, -29.2, 29.2);
    v.z = clamp(v.z, -29.2, 29.2);
    v.y = Math.max(0.22, v.y);
    b.position.copy(v);
    b.quaternion.setFromEuler(spin, yaw, 0, 'YXZ');
    b.aabbNeedsUpdate = true;
    m.displayScale =
      1 + p * (clamp(size / Math.max(0.1, b.boundingRadius), 0.3, 2.6) - 1);
  }
  sweep(a: Vec3, b: Vec3, r: number, scale = 1, interval = 10) {
    const s = this.s;
    for (const e of s.combat?.enemies ?? []) {
      if (this.t.index === 6 && this.count >= 48) break;
      if (
        !e.alive ||
        distance(e.pos, a, b) > r + e.spec.radius ||
        !s.combat!.nav.visible(b, e.pos, 0)
      )
        continue;
      this.strike(e, this.t.index === 6 ? b : this.origin, scale, interval);
    }
    for (const m of s.arena.metals) {
      if (
        m.slot >= 0 ||
        !m.magnetic ||
        distance(m.body.position, a, b) > r + m.body.boundingRadius ||
        (this.hit.get(m.body) ?? 0) > s.time
      )
        continue;
      this.hit.set(m.body, s.time + interval);
      const dir = m.body.position.vsub(b);
      dir.normalize();
      dir.y = 0.3;
      m.body.wakeUp();
      m.body.applyImpulse(dir.scale(Math.min(220, m.mass * 9)));
      if (this.credit) {
        m.root = this.credit.root;
        m.lastAttacker = 'player';
        m.creditUntil = this.credit.until;
        m.depth = 1;
        m.mode = this.credit.mode;
        m.power = 0.85;
      }
    }
    for (const target of s.arena.targets)
      if (
        distance(target.body.position, a, b) < r + 1 &&
        !this.hit.has(target.body)
      ) {
        this.hit.set(target.body, Infinity);
        const amount = Math.min(
          target.hp,
          Math.round(this.strength / target.armor)
        );
        target.hp -= amount;
        s.collisions.score += amount;
        if (!target.hp) target.body.collisionFilterMask = 0;
      }
  }
  wave(origin: Vec3, size: number) {
    if (!this.credit) return;
    const w = this.s.burst.emit(
      origin,
      size,
      this.strength * 0.27,
      22,
      14,
      { ...this.credit, source: 'wave' },
      6
    );
    for (const body of this.hit.keys()) w.hit.add(body);
    for (const id of this.walls.keys()) w.structures.add(id);
    this.t.cue('slamWave', origin);
  }
  attack(input: Command) {
    const t = this.t,
      s = this.s,
      d = t.data;
    if (t.index === 4 && (!t.ammo.length || t.charge < 0.98)) {
      t.say(t.ammo.length ? '0.9초 충전 필요' : '예비 금속 없음');
      return;
    }
    if (t.index === 1 && !this.canRoll()) {
      t.say('철구 공간 부족');
      return;
    }
    if (!s.field.spend(d.cost, t.plan.heat)) {
      t.say('에너지 부족');
      t.charge = 0;
      return;
    }
    this.root();
    if (t.index === 2 && s.time > this.next + 1.6) this.serial = 0;
    this.serial++;
    this.sign = this.serial % 2 ? 1 : -1;
    this.power = t.charge;
    t.charge = 0;
    this.counter = false;
    t.cue(t.plan.name);
    if (t.index === 4) {
      this.shoot();
      return;
    }
    if (t.index === 1) {
      this.sphere();
      this.roll();
      return;
    }
    this.duration =
      t.index === 3
        ? 0.29 + 0.1 * this.power
        : t.index === 2
          ? 0.35 + 0.12 * this.power
          : 0.4 + 0.18 * this.power;
    this.attackTime = this.duration;
    this.next = s.time + d.interval;
    t.state = 'ATTACKING';
  }
  step(input: Command, dt: number) {
    const t = this.t,
      s = this.s,
      i = t.index;
    if (this.ball) return;
    if (i === 6) {
      this.tornado(input, dt);
      return;
    }
    if (this.golem) {
      this.golem.update(input, dt);
      return;
    }
    if (!this.attackTime) this.face();
    if (t.online) {
      if (input.repel && s.time >= this.next) {
        t.state = 'CHARGING';
        t.cue('windUp');
      }
      if (t.state === 'CHARGING') {
        t.charge = clamp(t.charge + dt / t.rules.charge);
        if (input.released || !input.right) {
          t.state = 'ACTIVE';
          this.attack(input);
          t.charge = 0;
        }
      }
    }
    const attack = this.attackTime > 0,
      u = attack ? clamp(1 - this.attackTime / this.duration) : 0;
    if (i === 0) this.hammer(u, attack);
    if (i === 1) this.sphere();
    if (i === 2) this.blade(u, attack);
    if (i === 3) this.fist(u, attack);
    if (i === 4) this.rail();
    if (i === 7) this.armor(u, attack);
    if (attack) {
      this.attackTime = Math.max(0, this.attackTime - dt);
      if (!this.attackTime && t.online) t.state = 'RECOVERING';
    } else if (t.state === 'RECOVERING' && s.time >= this.next)
      t.state = t.damaged ? 'DAMAGED' : 'ACTIVE';
  }
  hammer(u: number, attack: boolean) {
    const t = this.t,
      d = t.data,
      base = this.origin.clone();
    base.y += 1;
    const swing = Math.sin(Math.PI * 0.5 * clamp((u - 0.18) / 0.7));
    const range = 2 + (d.range - 2) * swing;
    const goal = this.local(
      0,
      1.4 + 1.1 * Math.sin(Math.PI * u) - 2.35 * swing,
      range,
      base
    );
    const old = this.center.clone();
    this.center = this.clip(base, goal, 0.42, attack && u > 0.2 ? 1.9 : 0);
    t.parts.forEach((m, i) => {
      const head = i < Math.ceil(t.parts.length * 0.6);
      const v = head
        ? this.local(
            (i - (Math.ceil(t.parts.length * 0.6) - 1) / 2) * 0.56,
            0,
            0
          )
        : this.local(0, -0.28, -0.65 * (t.parts.length - i));
      this.pose(m, v, head ? 0.86 : 0.5, this.yaw, swing * 1.5);
    });
    if (attack && u > 0.14) {
      this.clip(
        base,
        this.center.addScaledVector(1.2 * d.size, this.dir),
        0,
        1.9
      );
      this.sweep(old, this.center, 1.23 * d.size);
    }
    if (attack && this.attackTime <= config.step) {
      this.wave(this.center, t.rules.shock);
      this.awaken('HAMMER AFTERSHOCK', this.center, 6);
      t.wear(10 + this.power * 24);
    }
  }

  until = 0;
  contacts: { body: Body; speed: number }[] = [];
  onRoll = (e: { body: Body; contact: ContactEquation }) => {
    const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (speed >= 3) this.contacts.push({ body: e.body, speed });
  };
  get radius() {
    return clamp(1.2 + (this.t.data.mass - 35) * 0.006, 1.2, 2);
  }
  sphere() {
    const t = this.t,
      b = this.ball,
      r = this.radius;
    if (b) {
      this.center.copy(b.position);
      if (this.s.time > this.lastCue) {
        t.cue('rolling', this.center);
        this.lastCue = this.s.time + 0.38;
      }
    } else {
      const p = this.origin.clone();
      p.y += r - 0.48;
      this.center = this.clip(p, this.local(0, 0, 2.45, p), r);
    }
    t.parts.forEach((m, i) => {
      const y = ((i + 0.5) * 2) / t.parts.length - 1,
        d = Math.sqrt(1 - y * y);
      const offset = new Vec3(
        Math.sin(i * 2.4) * d,
        y,
        Math.cos(i * 2.4) * d
      ).scale(r * 0.62);
      if (b) b.quaternion.vmult(offset, offset);
      this.pose(m, this.center.vadd(offset), r * 0.67);
      if (b) m.body.quaternion.copy(b.quaternion);
    });
  }
  canRoll() {
    const v = this.origin.clone();
    v.y += this.radius - 0.48;
    const f = this.s.player.facing;
    const goal = new Vec3(v.x + f.x * 2.45, v.y, v.z + f.z * 2.45);
    return (
      this.clip(v, goal, this.radius).distanceTo(v) > this.radius &&
      (!this.s.combat || this.s.combat.nav.free(goal.x, goal.z, this.radius))
    );
  }
  roll() {
    const t = this.t,
      r = this.radius,
      v = 16 + this.power * 8;
    const b = (this.ball = new Body({
      mass: t.data.mass,
      position: this.center.clone(),
      shape: new Sphere(r),
      collisionFilterGroup: 64,
      collisionFilterMask: ~2,
      material: new Material({ friction: 0.48, restitution: 0.44 }),
      linearDamping: 0.21,
      angularDamping: 0.24,
    }));
    b.velocity.copy(this.dir.scale(v));
    b.angularVelocity.set((this.dir.z * v) / r, 0, (-this.dir.x * v) / r);
    b.addEventListener('collide', this.onRoll);
    this.s.arena.physics.world.addBody(b);
    for (const m of t.parts) m.assembly = 'rolling';
    this.until = this.s.time + 3.4;
    t.state = 'ATTACKING';
  }

  blade(u: number, attack: boolean) {
    const t = this.t,
      d = t.data,
      cleave = this.power >= 0.6,
      spin = this.credit?.fast && !cleave;
    const angle =
      this.yaw +
      (attack
        ? cleave
          ? 0
          : spin
            ? u * 2 * Math.PI
            : (this.sign * (2 * u - 1) * Math.PI) / 3
        : (this.sign * -Math.PI) / 3);
    const start = this.origin.clone();
    start.y += 0.62;
    const h = attack && cleave ? 3.6 - 4.2 * u : 0.15;
    const end = this.local(0, h, d.range, start, angle);
    this.center = this.clip(start, end, 0.14, attack ? 1.05 : 0);
    const len = this.center.distanceTo(start);
    t.parts.forEach((m, i) => {
      const p = start.clone();
      start.lerp(this.center, 0.18 + (0.82 * (i + 0.5)) / t.parts.length, p);
      this.pose(
        m,
        p,
        clamp((len / t.parts.length) * 0.92, 0.42, 0.88),
        angle,
        Math.PI / 2
      );
    });
    if (attack) {
      this.sweep(start, this.center, 0.59 * d.size);
      if (this.attackTime <= config.step && this.serial % 3 === 0)
        this.awaken('BLADE FINISH', this.origin, 5.8, 0.55);
      if (this.attackTime <= config.step) t.wear(6 + this.power * 10);
    }
  }

  fist(u: number, attack: boolean, armor = false) {
    const t = this.t,
      d = t.data;
    const base = this.local(this.sign * 0.76, 0.66, 0.48, this.origin);
    const extend = attack ? Math.sin(Math.PI * u) : 0;
    const distance = 1 + (d.range - 1.5) * extend;
    const old = this.center.clone();
    this.center = this.clip(
      base,
      this.local(0, 0, distance, base),
      0.62,
      attack ? 1.25 : 0
    );
    if (!armor)
      t.parts.forEach((m, i) => {
        const v =
          i < 4
            ? this.local((i - 1.5) * 0.4, 0.14, 0.18)
            : this.local((i - 5.5) * 0.42, -0.31, -0.24);
        this.pose(m, v, 0.52 * d.size, this.yaw, Math.PI / 2);
      });
    if (attack) {
      if (u <= 0.54) this.sweep(old, this.center, 0.98 * d.size, t.rules.combo);
      if (this.attackTime <= config.step) t.wear(5 + this.power * 9);
    }
  }

  beamEnd = new Vec3();
  beamUntil = 0;
  rail() {
    const t = this.t,
      start = this.origin.clone();
    start.y += 0.7;
    this.center = this.clip(start, this.local(0, 0, 2.4, start), 0.4);
    t.parts.forEach((m, i) =>
      this.pose(
        m,
        this.local(
          (i % 2 ? 1 : -1) * 0.43,
          0,
          (Math.floor(i / 2) - 0.6) * 0.86
        ),
        0.7,
        this.yaw,
        Math.PI / 2
      )
    );
    t.ammo.forEach((m, i) =>
      this.pose(m, this.local(0, 0.48, -0.7 - i * 0.46), 0.34)
    );
  }
  shoot() {
    const t = this.t,
      s = this.s,
      m = t.ammo.shift()!;
    const from = this.origin.clone();
    from.y += 0.7;
    const to = from.addScaledVector(t.plan.range, this.dir),
      hits: { b: Body; d: number; p: Vec3 }[] = [];
    s.arena.physics.world.raycastAll(
      from,
      to,
      { collisionFilterMask: 4 | 8, skipBackfaces: true },
      (r) => {
        if (r.body)
          hits.push({ b: r.body, d: r.distance, p: r.hitPointWorld.clone() });
      }
    );
    this.beamEnd.copy(to);
    for (const h of hits.sort((a, b) => a.d - b.d)) {
      const e = s.combat?.damage.bots.get(h.b);
      if (e) {
        if (this.hit.has(h.b)) continue;
        this.strike(e, from, 0.62 ** this.count);
        if (this.count === 1) this.awaken('RAIL IMPACT', h.p, 3.2, 0.28);
        if (this.count < 3) continue;
      } else {
        const p = s.environment?.byBody.get(h.b);
        if (p) this.wall(p, 1.7 * 0.62 ** this.count);
        const target = s.collisions.targets.get(h.b);
        if (target) {
          const amount = Math.min(target.hp, this.strength);
          target.hp -= amount;
          s.collisions.score += amount;
        }
      }
      this.beamEnd.copy(h.p);
      break;
    }
    this.beamUntil = s.time + 0.22;
    t.restore(m);
    const d = Math.max(
      0,
      from.distanceTo(this.beamEnd) - m.body.boundingRadius - 0.08
    );
    m.body.position.copy(from.addScaledVector(d, this.dir));
    m.body.previousPosition.copy(m.body.position);
    m.body.velocity.copy(this.dir.scale(-2));
    m.body.aabbNeedsUpdate = true;
    t.cue('railImpact', this.beamEnd);
    this.next = s.time + t.data.interval;
    t.state = 'RECOVERING';
    t.wear(15);
  }

  sweepLoose(pos: Vec3, r: number) {
    for (const m of this.s.arena.metals) {
      if (
        m.slot >= 0 ||
        m.mass > 35 ||
        pos.distanceTo(m.body.position) > r + m.body.boundingRadius
      )
        continue;
      const v = m.body.position.vsub(pos);
      v.y = 0;
      v.normalize();
      m.body.wakeUp();
      m.body.velocity.addScaledVector(0.32, v, m.body.velocity);
    }
  }

  tornado(input: Command, dt: number) {
    const t = this.t,
      s = this.s,
      base = this.origin;
    if (!t.online) {
      this.center.copy(base);
      this.target.copy(base);
      this.center.y = 1.2;
    } else {
      if (input.repel) {
        const v = new Vec3(input.aim.x - base.x, 0, input.aim.z - base.z);
        const len = v.normalize();
        this.target = base.addScaledVector(Math.min(12, len), v);
      }
      const travel = this.target.vsub(this.center);
      travel.y = 0;
      const d = travel.normalize();
      this.center = this.clip(
        this.center,
        this.center.addScaledVector(Math.min(d, dt * 7), travel),
        0.25
      );
      if (!this.credit || s.time >= this.credit.until) this.root();
      if (s.time > this.lastCue) {
        t.cue(t.plan.name, this.center);
        this.lastCue = s.time + 0.54;
        t.wear(4);
      }
    }
    const n = t.parts.length;
    t.parts.forEach((m, i) => {
      const y = 0.56 + (3.28 * i) / n,
        r =
          t.rules.tornado *
          (0.38 + (0.62 * ((i * 3) % n)) / Math.max(1, n - 1));
      const angle = i * 2.4 + s.time * 4.8;
      const start = this.center.clone();
      start.y = y;
      const v = this.clip(
        start,
        this.local(0, 0, r, start, angle),
        0.33,
        t.online ? 0.92 : 0
      );
      const old = m.body.position.clone();
      this.pose(m, v, 0.65, angle, s.time * 6);
      if (t.online && this.count < 48) this.sweep(old, v, 0.68, 1, 0.5);
    });
  }

  armored = false;
  dash = false;
  ground = true;
  room() {
    const p = this.origin;
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 28.8) return false;
    for (const b of this.s.arena.physics.world.bodies) {
      if (b.collisionFilterGroup !== 4) continue;
      if (b.aabbNeedsUpdate) b.updateAABB();
      const { lowerBound: l, upperBound: h } = b.aabb;
      if (h.y <= p.y - 0.42 || l.y >= p.y + 2.5) continue;
      if (p.x > l.x - 1 && p.x < h.x + 1 && p.z > l.z - 1 && p.z < h.z + 1)
        return false;
    }
    return true;
  }
  resize(on: boolean) {
    const p = this.s.player,
      b = p.body,
      shape = b.shapes[1] as Sphere;
    this.armored = on;
    p.armorScale = on ? 1.5 : 1;
    shape.radius = on ? 0.81 : 0.43;
    b.shapeOffsets[1].y = on ? 1.51 : 0.86;
    shape.updateBoundingSphereRadius();
    b.updateBoundingRadius();
    b.aabbNeedsUpdate = true;
  }
  protect(raw: number, from: Vec3) {
    if (!this.armored || !this.t.online) return raw;
    const t = this.t,
      v = from.vsub(this.origin);
    v.normalize();
    const face = this.dir.dot(v);
    const factor = clamp(
      ((t.rules.defense + face * 0.087 + t.data.plates * 0.12) * t.data.mass) /
        t.maxMass,
      0.08,
      0.65
    );
    const slot = face < -0.5 ? 5 : face > 0.6 ? 0 : 2;
    t.wear(raw * 0.94, t.parts[slot % t.parts.length]);
    return raw * (1 - factor);
  }
  armor(u: number, attack: boolean) {
    const t = this.t,
      s = this.s,
      p = s.player;
    if (t.online && !this.armored) {
      if (!this.room()) {
        t.say('변신 공간 부족');
        t.end();
        return;
      }
      this.resize(true);
      this.ground = p.grounded;
    }
    if (t.online && p.dashing && !attack) {
      if (!this.dash) {
        this.root();
        this.dash = true;
      }
      this.sweep(
        this.origin,
        this.local(0, 0.3, 1.65, this.origin),
        1.12,
        0.85
      );
      this.clip(this.origin, this.local(0, 0, 1.75, this.origin), 0, 1.55);
    } else this.dash = false;
    this.fist(u, attack, true);
    const walk = Math.sin(s.time * 11) * clamp(p.speed / 7) * 0.42;
    const joints = [
      [0, 0.97, 0.48],
      [0, 1.92, 0],
      [-0.94, 1.25, 0],
      [0.94, 1.25, 0],
      [-0.5, 0.05, walk],
      [0, 1, -0.55],
      [0.5, 0.05, -walk],
      [0, 0.35, 0.33],
    ];
    t.parts.forEach((m, i) => {
      const [x, y, z] = joints[i % 8];
      this.pose(
        m,
        attack && i === (this.sign > 0 ? 3 : 2)
          ? this.center
          : this.local(x, y, z, this.origin),
        i === 0 ? 0.89 : 0.58
      );
    });
  }
  landed() {
    if (!this.armored) return;
    const p = this.s.player;
    if (!this.ground && p.grounded && p.before.y < -3) {
      this.root();
      this.wave(this.origin, 3.7);
      this.awaken('TITAN LANDING', this.origin, 6.4, 0.62);
      this.t.wear(5);
    }
    this.ground = p.grounded;
  }
}

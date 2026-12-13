import { Body, Material, Sphere, Vec3 } from 'cannon-es';
import { config } from './GameConfig.ts';
import type { Route } from './Course.ts';
import type { ArenaManager } from './ArenaManager.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { CollisionSystem, Cue } from './CollisionSystem.ts';
export interface Command {
  mx: number;
  mz: number;
  pull: boolean;
  repel?: boolean;
  aim: { x: number; z: number; y?: number };
  right?: boolean;
  released?: boolean;
  cycle?: boolean;
  pickGuard?: number;
  pickPull?: number;
  pickBurst?: number;
  burstStart?: boolean;
  burstEnd?: boolean;
  burstMode?: boolean;
  shield?: boolean;
  shieldMode?: boolean;
  attack?: number;
  selected?: number;
  part?: number;
  assemble?: boolean;
  blueprint?: boolean;
  choose?: number;
  sprint?: boolean;
  dash?: boolean;
  grapple?: boolean;
  vault?: boolean;
  anchor?: number;
}
export const stateLabels = {
  IDLE: '대기',
  WALK: '이동',
  SPRINT: '전력 질주',
  DODGE: '회피',
  GRAPPLE: '견인',
  REPEL_DASH: '반발 추진',
  VAULT: '도약',
  AIRBORNE: '공중',
  LANDING: '착지',
  STAGGER: '경직',
};
type State = keyof typeof stateLabels;
type Skill = 'dash' | 'grapple' | 'vault';
import { base, type Modifiers } from './evolution/Registry.ts';
export class PlayerController {
  mods: Modifiers = base;
  arrived = false;
  body = new Body({
    mass: 75,
    material: new Material({ friction: 0, restitution: 0 }),
    shape: new Sphere(0.55),
    position: new Vec3(0, 0.56, 3),
    fixedRotation: true,
    allowSleep: false,
    collisionFilterGroup: 2,
  });
  armorScale = 1;
  hp = config.hp;
  facing = { x: 0, z: -1 };
  state: State = 'IDLE';
  grounded = true;
  route?: Route;
  dashDirection = new Vec3();
  airDash = false;
  dashSpeed = 0;
  cooldown = { dash: 0, grapple: 0, vault: 0 };
  charges = this.mods.dash;
  refill = 0;
  remaining = 0;
  invulnerableFor = 0;
  lastDodge = -10;
  footstep = 0;
  before = new Vec3();
  constructor() {
    this.body.addShape(new Sphere(0.43), new Vec3(0, 0.86, 0));
  }
  get speed() {
    return Math.hypot(this.body.velocity.x, this.body.velocity.z);
  }
  get dashing() {
    return this.state === 'DODGE' || this.state === 'REPEL_DASH';
  }
  get fast() {
    return this.dashing || this.state === 'GRAPPLE';
  }
  get canDodge() {
    return this.charges > 0 && (this.grounded || !this.airDash);
  }
  cue(fx: CollisionSystem, type: Cue['type']) {
    const { x, y, z } = this.body.position;
    fx.events.push({ type, x, y, z, strength: this.speed });
  }
  stop(stagger = false) {
    this.route = undefined;
    this.remaining = stagger ? 0.13 : 0;
    this.state = stagger ? 'STAGGER' : this.grounded ? 'IDLE' : 'AIRBORNE';
    const v = this.body.velocity,
      k = Math.min(
        1,
        (stagger ? 1 : config.moveSpeed) / Math.max(0.01, this.speed)
      );
    v.x *= k;
    v.z *= k;
  }
  timers(dt: number, fx: CollisionSystem) {
    for (const key of ['dash', 'grapple', 'vault'] as const) {
      if (this.cooldown[key] <= 0) continue;
      this.cooldown[key] = Math.max(0, this.cooldown[key] - dt);
      if (this.cooldown[key] < 1e-8) {
        this.cooldown[key] = 0;
        if (key !== 'dash' || this.charges) this.cue(fx, 'ready');
      }
    }
    if (this.charges < this.mods.dash) {
      this.refill -= dt;
      if (this.refill <= 1e-8) {
        this.charges++;
        this.refill = this.charges === this.mods.dash ? 0 : config.dash.refill;
        this.cue(fx, 'ready');
      }
    }
    this.invulnerableFor = Math.max(0, this.invulnerableFor - dt);
    this.remaining = Math.max(0, this.remaining - dt);
    if (
      !this.remaining &&
      (this.fast || this.state === 'STAGGER' || this.state === 'LANDING')
    )
      this.stop();
  }
  available(key: Skill, f: MagnetSystem) {
    if (
      this.fast ||
      this.state === 'STAGGER' ||
      this.cooldown[key] > 0 ||
      f.lock > 0 ||
      f.energy < config[key].cost
    )
      return false;
    if (key === 'dash') return this.canDodge;
    return key !== 'vault' || this.grounded;
  }
  activate(
    input: Command,
    a: ArenaManager,
    f: MagnetSystem,
    fx: CollisionSystem,
    x: number,
    z: number
  ) {
    if (input.dash && this.route) {
      this.stop();
      return;
    }
    const key = input.dash
      ? 'dash'
      : input.grapple
        ? 'grapple'
        : input.vault
          ? 'vault'
          : null;
    if (!key) return;
    const spec = config[key],
      origin = this.body.position;
    if (!this.available(key, f)) {
      if (f.energy < spec.cost) f.warn(this, fx);
      else this.cue(fx, 'denied');
      return;
    }
    const route =
      key === 'grapple'
        ? a.course.select(a, origin, input.aim, input.anchor)
        : undefined;
    if (key === 'grapple' && !route) {
      this.cue(fx, 'denied');
      return;
    }
    if (!f.spend(spec.cost, spec.heat)) return;
    this.cooldown[key] = spec.cd;
    if (route) {
      this.route = route;
      this.state = 'GRAPPLE';
      this.remaining = config.grapple.duration;
      this.cue(fx, 'tether');
    } else if (key === 'dash') {
      if (!x && !z) {
        x = -this.facing.x;
        z = -this.facing.z;
      }
      this.dashDirection.set(x, 0, z);
      const near = a.course.anchors.some(
        (s) =>
          s.active &&
          s.magnetic &&
          Math.hypot(origin.x - s.point.x, origin.z - s.point.z) < 5
      );
      this.dashSpeed =
        config.dash.speed * (near ? 1 : 0.9) * (this.grounded ? 1 : 0.85);
      if (!this.grounded) this.airDash = true;
      if (this.charges === this.mods.dash) this.refill = config.dash.refill;
      this.charges--;
      this.invulnerableFor = Math.max(this.invulnerableFor, 0.1);
      this.lastDodge = fx.time;
      this.remaining = config.dash.duration;
      this.state = 'REPEL_DASH';
      this.cue(fx, 'boost');
    } else {
      this.grounded = false;
      this.state = 'VAULT';
      this.remaining = 0.18;
      this.body.velocity.set(
        x * config.vault.horizontal * this.mods.speed,
        config.vault.vertical,
        z * config.vault.horizontal * this.mods.speed
      );
      this.cue(fx, 'jump');
    }
  }
  steer(x: number, z: number, amount: number) {
    const v = this.body.velocity,
      dx = x - v.x,
      dz = z - v.z;
    const blend = Math.min(1, amount / Math.max(0.0001, Math.hypot(dx, dz)));
    v.x += dx * blend;
    v.z += dz * blend;
  }
  move(
    input: Command,
    dt: number,
    a: ArenaManager,
    f: MagnetSystem,
    fx: CollisionSystem
  ) {
    const length = Math.max(1, Math.hypot(input.mx, input.mz)),
      x = input.mx / length,
      z = input.mz / length;
    const pos = this.body.position,
      v = this.body.velocity;
    const dx = input.aim.x - pos.x,
      dz = input.aim.z - pos.z,
      d = Math.hypot(dx, dz);
    if (d > 0.08) {
      this.facing.x = dx / d;
      this.facing.z = dz / d;
    }
    this.timers(dt, fx);
    this.activate(input, a, f, fx, x, z);
    this.arrived = false;
    if (this.route) {
      const { end, anchor } = this.route,
        rx = end.x - pos.x,
        rz = end.z - pos.z,
        left = Math.hypot(rx, rz);
      if (left < 0.12 || !anchor.active || !anchor.magnetic) {
        this.arrived = left < 0.12 && anchor.active && anchor.magnetic;
        this.stop();
        v.x = 0;
        v.z = 0;
      } else {
        const speed = Math.min(
          Math.min(config.dash.speed, config.grapple.speed * this.mods.speed),
          Math.sqrt(2 * 65 * left)
        );
        this.steer(
          (rx / left) * speed,
          (rz / left) * speed,
          config.grapple.acceleration * this.mods.accel * dt
        );
      }
    } else if (this.dashing) {
      this.state = this.remaining > 0.19 ? 'REPEL_DASH' : 'DODGE';
      this.steer(
        this.dashDirection.x * this.dashSpeed,
        this.dashDirection.z * this.dashSpeed,
        dt * 400
      );
    } else if (this.state === 'STAGGER') {
      this.steer(0, 0, config.braking * dt);
    } else if (this.grounded) {
      const sprint = input.sprint && !!(x || z),
        speed =
          (sprint ? config.sprintSpeed : config.moveSpeed) *
          this.mods.speed *
          (this.armorScale > 1 ? 0.8 : 1);
      const acceleration =
        config.acceleration *
        this.mods.accel *
        (f.shield?.engaged && f.shield.mode === 1 ? 0.87 : 1) *
        (sprint ? 1 - 0.1 * Math.min(1, f.mass / config.capacity) : 1);
      this.steer(
        x * speed,
        z * speed,
        dt * (x || z ? acceleration : config.braking)
      );
      if (this.state !== 'LANDING')
        this.state = sprint ? 'SPRINT' : this.speed > 0.15 ? 'WALK' : 'IDLE';
      this.footstep -= dt;
      if (this.speed > 2 && this.footstep <= 0) {
        this.footstep = sprint ? 0.23 : 0.33;
        this.cue(fx, sprint ? 'run' : 'step');
      }
    } else {
      if (this.state !== 'VAULT' || !this.remaining) this.state = 'AIRBORNE';
      if (x || z)
        this.steer(
          x * config.vault.horizontal * this.mods.speed,
          z * config.vault.horizontal * this.mods.speed,
          config.airControl * config.acceleration * this.mods.accel * dt
        );
    }
    this.before.copy(v);
  }
  afterStep(a: ArenaManager, fx: CollisionSystem) {
    const v = this.body.velocity;
    let supported = false,
      blocked = false;
    for (const c of a.physics.world.contacts) {
      if (c.bi !== this.body && c.bj !== this.body) continue;
      const sign = c.bi === this.body ? -1 : 1,
        ny = c.ni.y * sign;
      if (ny > 0.62 && v.y < 4) supported = true;
      if (Math.abs(ny) < 0.6 && this.before.dot(c.ni) * sign < -3)
        blocked = true;
    }
    if (blocked) this.arrived = false;
    if (this.fast && blocked) {
      this.stop(true);
      this.cue(fx, 'bump');
    }
    if (supported) {
      this.airDash = false;
      if (!this.grounded && this.before.y < -2) {
        this.cue(fx, 'land');
        if (!this.fast && this.state !== 'STAGGER') {
          this.state = 'LANDING';
          this.remaining = 0.105;
          v.x *= 0.8;
          v.z *= 0.8;
        }
      }
    }
    this.grounded = supported;
    if (this.speed > config.dash.speed) {
      const k = config.dash.speed / this.speed;
      v.x *= k;
      v.z *= k;
    }
    v.y = Math.max(-18, Math.min(config.vault.vertical, v.y));
  }
}

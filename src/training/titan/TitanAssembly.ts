import { Body, Vec3 } from 'cannon-es';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Command } from '../PlayerController.ts';
import type { MetalObject } from '../MetalObject.ts';
import { config } from '../GameConfig.ts';
import {
  clamp,
  plans,
  select,
  profile,
  tuning,
  type TitanRules,
} from './AssemblyConfig.ts';
import { TitanController } from './TitanController.ts';
import { TitanCombos } from './TitanCombos.ts';

type State =
  | 'INACTIVE'
  | 'MATERIAL_READY'
  | 'ASSEMBLING'
  | 'ACTIVE'
  | 'CHARGING'
  | 'ATTACKING'
  | 'RECOVERING'
  | 'DAMAGED'
  | 'DISASSEMBLING'
  | 'DESTROYED'
  | 'COOLDOWN';
export class TitanAssembly {
  combos = new TitanCombos(this);
  s: TrainingSession;
  rules: TitanRules;
  weapon: TitanController;
  state: State = 'INACTIVE';
  index: number;
  recommend: boolean;
  parts: MetalObject[] = [];
  ammo: MetalObject[] = [];
  starts = new Map<MetalObject, Vec3>();
  elapsed = 0;
  timeLeft = 0;
  charge = 0;
  cooldown = 0;
  maxHp = 0;
  maxMass = 0;
  message = '';
  until = 0;
  scatter = false;
  manual = false;
  reason = '';
  damaged = false;
  constructor(
    s: TrainingSession,
    index: number,
    upgrades?: Partial<TitanRules>
  ) {
    this.s = s;
    this.index = Math.max(0, index - 25);
    this.recommend = index >= 25;
    this.rules = { ...tuning, ...upgrades };
    this.weapon = new TitanController(this);
  }
  get plan() {
    return plans[this.index];
  }
  get active() {
    return this.parts.length + this.ammo.length > 0;
  }
  get online() {
    return (
      this.active &&
      !['ASSEMBLING', 'DISASSEMBLING', 'DESTROYED'].includes(this.state)
    );
  }
  get build() {
    return this.plan.build * this.rules.assemblyTime;
  }
  get progress() {
    return this.state === 'ASSEMBLING'
      ? clamp(this.elapsed / this.build)
      : this.active
        ? 1
        : 0;
  }
  giant = false;
  get data() {
    const m = this.s.field.mods,
      bot = this.index === 5;
    const d = profile(
      this.active ? this.parts : select(this.s.field.held, this.index).parts,
      this.index,
      this.rules
    );
    d.damage *= bot ? m.golem * (this.giant ? 1.35 : 1) : m.titan;
    if (bot) {
      d.interval /= m.agility;
      if (this.giant) {
        d.size *= 1.32;
        d.range *= 1.32;
        d.durability *= 1.4;
        d.hp *= 1.4;
      }
    }
    return d;
  }
  get cost() {
    return this.plan.cost * this.rules.cost;
  }
  get ready() {
    const { field: f, shield, player } = this.s;
    if (this.cooldown > 0) return '재조립 ' + this.cooldown.toFixed(1) + ' s';
    if (f.lock || f.heat >= config.heatMax) return '과부하';
    if (player.state === 'STAGGER') return '경직 중';
    if (f.energy < this.cost) return '에너지 부족';
    if (f.held.length < this.plan.count) return '금속 개수 부족';
    if (f.mass < this.plan.mass) return '질량 부족';
    if (
      f.mass > this.rules.capacity ||
      f.held.length > this.rules.slots ||
      f.held.some(
        (m) =>
          m.mass > f.mods.sovereign ||
          !m.magnetic ||
          m.assembly ||
          !m.durability
      )
    )
      return '제어 한도 초과';
    if (shield.engaged && !shield.formed) return '방어막 전개 중';
    if (this.index === 7 && !this.weapon.room()) return '변신 공간 부족';
    if (this.index === 1 && !this.weapon.canRoll()) return '철구 공간 부족';
    return '';
  }
  cue(label: string, point = this.s.player.body.position, strength = 1) {
    this.s.collisions.events.push({
      type: 'titan',
      label,
      mass: this.maxMass,
      strength,
      x: point.x,
      y: point.y,
      z: point.z,
    });
  }
  say(label: string) {
    this.message = label;
    this.until = this.s.time + 1.05;
  }
  begin() {
    const why = this.ready;
    if (this.active || why) {
      if (why) this.say(why);
      return;
    }
    const { field: f, shield } = this.s,
      items = select(f.held, this.index);
    if (!f.spend(this.cost, 5)) return;
    this.combos.begin();
    const counter = shield.ready && shield.consume();
    if (shield.engaged) shield.stop();
    f.held = [];
    f.cancel();
    f.grace = 0;
    this.parts = items.parts;
    this.ammo = items.ammo;
    this.giant =
      !!f.mods.giant &&
      this.index === 5 &&
      this.parts.length >= 7 &&
      this.parts.reduce((n, m) => n + m.mass, 0) >= 100;
    if (this.giant) this.s.run?.notify('TITAN GOLEM', 'giant');
    this.maxMass = this.data.mass;
    this.maxHp = this.data.hp;
    this.elapsed = this.charge = 0;
    this.manual = this.damaged = false;
    this.state = 'ASSEMBLING';
    this.timeLeft =
      this.plan.life *
      this.rules.lifetime *
      (this.index === 5 ? this.rules.golemTime : 1);
    for (const m of [...this.parts, ...this.ammo]) {
      const b = m.body;
      this.starts.set(m, b.position.clone());
      m.assembly = this.ammo.includes(m)
        ? 'reserve'
        : this.index === 5
          ? 'golem'
          : this.index === 7
            ? 'armor'
            : 'weapon';
      m.state = 'ASSEMBLED';
      m.slot = 100 + this.starts.size;
      m.lastAttacker = null;
      m.root = undefined;
      m.fallingUntil = 0;
      b.type = Body.KINEMATIC;
      b.collisionFilterMask = 0;
      b.collisionFilterGroup = 32;
      b.velocity.setZero();
      b.angularVelocity.setZero();
      b.force.setZero();
      b.torque.setZero();
      b.wakeUp();
    }
    this.weapon.reset(counter);
    this.say('ASSEMBLING');
    this.cue('assemble');
  }
  restore(m: MetalObject, hold = false) {
    const { field: f, player, arena, time } = this.s,
      b = m.body;
    this.starts.delete(m);
    m.assembly = undefined;
    m.slot = -1;
    m.displayScale = 1;
    b.type = Body.DYNAMIC;
    b.collisionFilterGroup = 1;
    b.collisionFilterMask = -1;
    b.aabbNeedsUpdate = true;
    b.velocity.setZero();
    b.angularVelocity.setZero();
    b.wakeUp();
    m.state = 'RECOVERING';
    m.safeUntil = time + config.recovery;
    if (m.durability <= 0) m.magnetic = false;
    if (
      hold &&
      m.magnetic &&
      f.energy > 1 &&
      !f.lock &&
      f.mass + m.mass <= f.mods.capacity &&
      f.held.length < f.mods.slots &&
      b.position.distanceTo(player.body.position) <= f.range * f.mods.rebirth &&
      !f.blocked(m, player, arena)
    ) {
      f.take(m);
      f.grace = f.mods.grace * f.mods.rebirth;
    } else {
      const v = b.position.vsub(player.body.position);
      v.y = 0;
      v.normalize();
      const speed = this.scatter ? 16 : 2.4;
      b.velocity.set(v.x * speed, 1.2, v.z * speed);
      if (this.scatter && this.weapon.credit) {
        const c = this.weapon.credit;
        m.lastAttacker = 'player';
        m.mode = 26;
        m.root = c.root;
        m.creditUntil = c.until;
        m.depth = 1;
        m.power = 0.7;
      }
    }
  }
  finish() {
    this.weapon.dispose();
    for (const m of [...this.parts, ...this.ammo]) this.restore(m, this.manual);
    this.scatter = false;
    this.giant = false;
    this.parts = [];
    this.ammo = [];
    this.starts.clear();
    this.state = 'COOLDOWN';
    this.cooldown = this.plan.cd;
    this.charge = 0;
    if (this.manual && this.s.field.held.length) this.say('MATERIAL RECOVERED');
  }
  clear() {
    if (this.active) {
      this.manual = false;
      this.finish();
    }
  }
  end(manual = false, broken = false) {
    if (
      !this.active ||
      this.state === 'DISASSEMBLING' ||
      this.state === 'DESTROYED'
    )
      return;
    if (
      this.online &&
      this.index === 6 &&
      !broken &&
      this.s.field.mods.awakening &&
      this.parts.length
    ) {
      this.weapon.root();
      this.s.evolution.pulse(
        this.s,
        'TORNADO RELEASE',
        this.weapon.center,
        6,
        42,
        this.weapon.credit
      );
      manual = false;
      this.scatter = true;
    }
    this.manual = manual && !this.weapon.ball;
    this.state = broken ? 'DESTROYED' : 'DISASSEMBLING';
    this.elapsed = 0;
    this.charge = 0;
    this.weapon.dispose();
    this.say(broken ? 'WEAPON BREAK' : 'DISASSEMBLING');
    this.cue(broken ? 'armorBreak' : 'dismantle');
  }
  wear(loss: number, part = this.parts.at(-1)) {
    if (!this.online || !part) return;
    const d = this.data;
    part.durability = Math.max(
      0,
      part.durability -
        (loss *
          (part.sourceId !== undefined || part.debris
            ? this.s.field.mods.recycle
            : 1)) /
          d.durability
    );
    if (part.durability === 0) {
      this.parts.splice(this.parts.indexOf(part), 1);
      this.restore(part);
      this.damaged = true;
      this.say('WEAPON DAMAGED');
      this.cue('armorBreak', part.body.position);
    }
    if (this.parts.length < 2 || this.data.hp < this.maxHp * 0.22)
      this.end(false, true);
  }
  pause() {
    if (this.state === 'CHARGING') {
      this.charge = 0;
      this.state = 'ACTIVE';
    }
  }
  step(input: Command, dt: number) {
    const s = this.s,
      f = s.field;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.active) {
      if (input.blueprint || input.choose !== undefined) {
        this.index = input.choose ?? (this.index + 1) % plans.length;
        this.recommend = true;
        this.until = 0;
      }
      this.state = this.cooldown
        ? 'COOLDOWN'
        : this.ready
          ? 'INACTIVE'
          : 'MATERIAL_READY';
      if (!input.assemble) return input;
      this.begin();
    } else if (input.assemble) this.end(true);
    if (input.shield && this.active) this.say('R로 먼저 분해');
    if (this.active) {
      this.elapsed += dt;
      if (
        this.state === 'ASSEMBLING' &&
        Math.floor(this.progress * 5) !==
          Math.floor(((this.elapsed - dt) * 5) / this.build)
      )
        this.cue('bind');
      if (f.energy <= 0 || f.lock || f.heat >= config.heatMax) this.end();
      if (this.state === 'ASSEMBLING') {
        if ((s.combat?.damage.lastHurt ?? -1) > s.time - this.elapsed)
          this.end();
        else if (this.progress >= 1) {
          this.state = 'ACTIVE';
          this.elapsed = 0;
          this.say(
            this.index === 5
              ? 'IRON GOLEM ACTIVE'
              : this.index === 6
                ? 'METAL TORNADO'
                : this.index === 7
                  ? 'TITAN TRANSFORMATION'
                  : 'TITAN WEAPON ONLINE'
          );
          this.cue('online');
        }
      }
      if (this.online) {
        this.timeLeft -= dt;
        if (
          this.timeLeft <= 0 ||
          (this.plan.drain &&
            !f.spend(
              this.plan.drain *
                dt *
                (this.index === 5 ? f.mods.drain : 1 - f.mods.sustain),
              0
            ))
        )
          this.end();
      }
      if (this.state === 'DISASSEMBLING' || this.state === 'DESTROYED') {
        for (const [i, m] of [...this.parts, ...this.ammo].entries()) {
          const b = m.body,
            v = new Vec3(Math.cos(i * 2.4), 0.4, Math.sin(i * 2.4));
          const end = b.position.addScaledVector(4 * dt, v);
          b.position.copy(this.weapon.clip(b.position, end, 0.1));
          b.aabbNeedsUpdate = true;
          m.displayScale += (1 - m.displayScale) * 0.15;
        }
        if (this.elapsed > 0.16) this.finish();
      } else this.weapon.step(input, dt);
    }
    return {
      ...input,
      pull: false,
      repel: false,
      right: false,
      released: false,
      shield: false,
      shieldMode: false,
      attack: undefined,
      cycle: false,
    };
  }
  after() {
    if (this.online) {
      this.weapon.after();
      this.combos.tick();
    }
  }
}

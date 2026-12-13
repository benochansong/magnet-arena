import { Body, Vec3 } from 'cannon-es';
import type { MetalObject } from '../MetalObject.ts';
import type { Boss } from './Boss.ts';
export class MetalControl {
  boss: Boss;
  held: MetalObject[] = [];
  marked: MetalObject[] = [];
  weapon = '';
  durability = 0;
  hand = new Vec3();
  golem = new Vec3();
  duelAt = 0;
  duels = 0;
  shield = 0;
  constructor(boss: Boss) {
    this.boss = boss;
  }
  get mass() {
    return this.held.reduce((a, m) => a + m.mass, 0);
  }
  get cap() {
    return this.boss.i === 4 ? 180 : 120;
  }
  get available() {
    const b = this.boss;
    return b.s.arena.metals.filter(
      (m) =>
        m.material.eligible &&
        !m.lastAttacker &&
        m.mass <= this.cap &&
        m.body.position.distanceTo(b.e.pos) < 18
    );
  }
  mark() {
    const { s, e, broken } = this.boss;
    this.marked = s.field.held
      .filter(
        (m) =>
          m.state === 'HELD' &&
          !m.assembly &&
          m.body.position.distanceTo(e.pos) < 14
      )
      .slice(0, broken(6) ? 1 : 3);
  }
  steal() {
    const { s, e } = this.boss;
    for (const m of this.marked) {
      const j = s.field.held.indexOf(m);
      if (
        j < 0 ||
        m.state !== 'HELD' ||
        s.shield.engaged ||
        m.assembly ||
        m.body.position.distanceTo(e.pos) > 14 ||
        m.mass + this.mass > this.cap ||
        this.held.length >= 12
      )
        continue;
      s.field.held.splice(j, 1);
      this.bind(m);
    }
    this.marked = [];
  }
  private bind(m: MetalObject) {
    const b = m.body;
    m.slot = 200 + this.held.length;
    m.bossOwner = 'BOSS_HELD';
    m.state = 'ASSEMBLED';
    m.lastAttacker = null;
    m.root = undefined;
    m.creditUntil = 0;
    m.power = 1;
    m.displayScale = 0.68;
    b.wakeUp();
    b.type = Body.KINEMATIC;
    b.collisionFilterMask = 0;
    b.velocity.setZero();
    b.angularVelocity.setZero();
    this.held.push(m);
  }
  gather(n = 6) {
    const b = this.boss;
    for (const m of this.available.sort(
      (a, c) =>
        a.body.position.distanceSquared(b.e.pos) -
        c.body.position.distanceSquared(b.e.pos)
    )) {
      if (this.held.length >= Math.min(12, n)) break;
      if (m.mass + this.mass <= this.cap) this.bind(m);
    }
  }
  forge(name: string) {
    if (this.weapon) return false;
    this.gather(8);
    if (this.held.length < 3 || this.weapon) return false;
    this.weapon = name;
    this.durability = Math.min(200, this.mass + 45);
    this.golem.copy(this.boss.e.pos);
    for (const m of this.held) m.bossOwner = 'BOSS_ASSEMBLY';
    return true;
  }
  orbit(dt: number) {
    const b = this.boss,
      s = b.s,
      e = b.e,
      pos = e.pos;
    const hit = b.state === 'ATTACKING',
      golem = this.weapon === 'OVERLORD GOLEM';
    if (golem && hit) {
      const rival =
        s.titan.online && s.titan.weapon.golem
          ? s.titan.weapon.center
          : undefined;
      const chase =
        rival && rival.distanceTo(this.golem) < 6 ? rival : b.target;
      if (
        rival &&
        rival.distanceTo(this.golem) < 2.8 &&
        s.time >= this.duelAt
      ) {
        this.duelAt = s.time + 0.68;
        this.duels++;
        this.durability -= s.titan.data.damage * 0.53;
        s.titan.wear(14);
        s.titan.cue('titanHit', this.golem);
        if (this.durability <= 0) {
          b.expose();
          return;
        }
      }
      const delta = chase.vsub(this.golem);
      delta.y = 0;
      this.golem.addScaledVector(
        Math.min(1, (dt * 10) / Math.max(0.1, delta.length())),
        delta,
        this.golem
      );
    }
    this.held.forEach((m, j) => {
      const a = s.time * 2 + (Math.PI * 2 * j) / this.held.length;
      const next = this.hand;
      if (golem)
        next.set(
          this.golem.x + Math.sin(a) * 0.95,
          1 + (j % 3),
          this.golem.z + Math.cos(a) * 0.95
        );
      else if (this.weapon) {
        const length = this.weapon.endsWith('BLADE') ? j * 0.75 : Math.sin(a);
        const reach = hit ? 3 + length : 1.5 + length;
        next.set(
          pos.x + e.facing.x * reach + e.facing.z * (1 + Math.cos(a)),
          pos.y + (hit ? 0.2 : 2.5) + Math.sin(a),
          pos.z + e.facing.z * reach - e.facing.x * (1 + Math.cos(a))
        );
      } else
        next.set(
          pos.x + Math.sin(a) * 3,
          pos.y + 1 + 0.75 * Math.sin(2 * a),
          pos.z + Math.cos(a) * 3
        );
      const p = m.body.position,
        d = next.vsub(p);
      p.addScaledVector(
        Math.min(1, (dt * 23) / Math.max(0.1, d.length())),
        d,
        p
      );
      p.x = Math.max(-28, Math.min(28, p.x));
      p.z = Math.max(-28, Math.min(28, p.z));
      m.body.aabbNeedsUpdate = true;
    });
  }
  release(mode: 'drop' | 'throw' | 'scatter' = 'drop') {
    const { s, e } = this.boss;
    this.held.forEach((m, j) => {
      const v = m.body;
      m.bossOwner = undefined;
      m.displayScale = 1;
      m.slot = -1;
      m.safeUntil = s.time + 0.42;
      m.state = mode === 'drop' ? 'RECOVERING' : 'LAUNCHED';
      v.type = Body.DYNAMIC;
      v.collisionFilterMask = -1;
      v.collisionFilterGroup = 1;
      v.position.x = Math.min(28, Math.max(-28, v.position.x));
      v.position.z = Math.min(28, Math.max(-28, v.position.z));
      v.wakeUp();
      v.aabbNeedsUpdate = true;
      const a = j * 2.4,
        k = mode === 'scatter' ? 15 : 3;
      if (mode === 'throw') v.velocity.set(e.facing.x * 19, 1, e.facing.z * 19);
      else v.velocity.set(k * Math.sin(a), 2, k * Math.cos(a));
    });
    this.weapon = '';
    this.durability = this.shield = 0;
    this.held.length = this.marked.length = 0;
  }
}

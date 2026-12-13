import { Body, Vec3 } from 'cannon-es';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Enemy } from '../combat/Enemy.ts';
import type { MetalObject } from '../MetalObject.ts';
import { config } from '../GameConfig.ts';
import { gates, missions } from './Worlds.ts';

type Phase =
  | 'INACTIVE'
  | 'IDLE'
  | 'WARNING'
  | 'ACTIVE'
  | 'RECOVERING'
  | 'DISABLED';
export class Zone {
  id: string;
  center: Vec3;
  radius: number;
  period: number;
  duration: number;
  warn: number;
  state: Phase = 'IDLE';
  timer: number;
  cycle = 0;
  hits = new Set<number>();
  damage: number;
  constructor(
    id: string,
    x: number,
    z: number,
    r: number,
    period = 0,
    active = 1,
    warning = 1.5,
    damage = 0
  ) {
    this.id = id;
    this.center = new Vec3(x, 0, z);
    this.radius = r;
    this.period = period;
    this.duration = active;
    this.warn = warning;
    this.damage = damage;
    this.timer = period ? 3 : 0;
    this.state = period ? 'IDLE' : 'ACTIVE';
  }
  has(p: Vec3, extra = 0) {
    return (
      (p.x - this.center.x) ** 2 + (p.z - this.center.z) ** 2 <=
      (this.radius + extra) ** 2
    );
  }
  get sign() {
    return this.id === '코어 파동'
      ? ['인력', '척력', '교란'][this.cycle % 3]
      : this.id === '극성 전환'
        ? this.cycle % 2
          ? '척력'
          : '인력'
        : '';
  }
  get label() {
    return this.id + ' ' + this.sign;
  }
}
const layouts = [
  () => [
    new Zone('운송 벨트', -6, -6, 4),
    new Zone('크레인 낙하', 2.38, -10, 2.4, -1),
    new Zone('설비 붕괴', -6, 1, 3, -1),
  ],
  () => [
    new Zone('압축기', 0, -6, 3.7, 13, 1, 2, 20),
    new Zone('자석 크레인', -14, 2, 4.5, 10, 3),
    new Zone('고철 눈사태', -6, -6, 3.5, -1),
  ],
  () => [
    new Zone('증폭', -6, 1, 3.8),
    new Zone('극성 전환', 0, -10, 7, 9, 4),
    new Zone('저중력', 6, 1, 4.8),
    new Zone('간섭', 0, 10, 3.5),
  ],
  () => [
    new Zone('방전', 5, -3, 4.8, 14, 1, 1.5, 15),
    new Zone('과부하', -6, -5, 6, -1, 1, 2, 20),
    new Zone('냉각', -6, 7, 3.2),
    new Zone('방전', -12, 8, 4, 17, 1, 1.5, 15),
  ],
  () => [
    new Zone('회전 발판', 0, 0, 5.2),
    new Zone('이동 장벽', 0, -9, 4, 14, 5, 2),
    new Zone('코어 파동', 0, 0, 13, 16, 1.7, 2),
  ],
];
export class World {
  i: number;
  s: TrainingSession;
  zones: Zone[];
  gates: number[][];
  wall?: Body;
  platform?: Body;
  rotation = 0;
  ambient = 0;
  bonus = 0;
  hit = false;
  shutdown = false;
  rate = 1;
  bossPhase = 0;
  constructor(s: TrainingSession, i: number) {
    this.s = s;
    this.i = i;
    this.zones = layouts[i]();
    this.gates = gates(i);
    for (const [j, z] of this.zones.entries()) {
      if (z.period < 0) z.state = 'INACTIVE';
      else if (z.period) z.timer += j * 2;
    }
    const a = s.arena,
      nav = s.combat!.nav;
    for (const [j, [x, z]] of this.gates.entries()) {
      if (j % 3 !== 0) continue;
      a.course.anchors.push({
        id: a.course.anchors.length,
        kind: '자력 레일',
        active: true,
        magnetic: true,
        point: new Vec3(x, 2.4, z),
        maxRange: config.grapple.range,
        approach: null,
        stop: 1.2,
        destructible: false,
      });
    }
    if (i === 4) {
      const b = (this.platform = a.physics.block(
        0,
        -0.17,
        0,
        7.35,
        0.56,
        7.35
      ));
      b.type = Body.KINEMATIC;
      b.angularVelocity.set(0, 0.35, 0);
      this.wall = a.physics.block(0, -2, -9, 7, 3, 0.65);
      this.wall.type = Body.KINEMATIC;
      a.course.anchors.push({
        id: a.course.anchors.length,
        kind: '이동 장벽',
        active: false,
        magnetic: true,
        point: new Vec3(0, 3, -9),
        maxRange: config.grapple.range,
        approach: null,
        stop: 3.8,
        destructible: false,
      });
      nav.mark(this.wall, false);
    }
  }
  get r() {
    return this.s.run!;
  }
  active(name: string, p: Vec3) {
    return this.zones.some(
      (z) => z.id === name && z.state === 'ACTIVE' && z.has(p)
    );
  }
  danger(p: Vec3) {
    return this.zones.some(
      (z) =>
        (z.damage || z.id === '이동 장벽' || z.period < 0) &&
        (z.state === 'ACTIVE' || z.state === 'WARNING') &&
        z.has(p, 1)
    );
  }
  steer(e: Enemy, v: Vec3) {
    for (const z of this.zones) {
      if (
        (z.state !== 'WARNING' && z.state !== 'ACTIVE') ||
        (!z.damage && z.id !== '이동 장벽' && z.period >= 0) ||
        !z.has(e.pos, 2)
      )
        continue;
      const dx = e.pos.x - z.center.x,
        dz = e.pos.z - z.center.z;
      const k =
        (e.kind === 'striker' ? 2.4 : 1.6) / Math.max(0.1, Math.hypot(dx, dz));
      v.x += dx * k;
      v.z += dz * k;
    }
  }
  toggle(z: Zone, on: boolean) {
    z.state = !on ? 'DISABLED' : z.period ? 'IDLE' : 'ACTIVE';
    z.timer = 1;
    z.hits.clear();
    if (!on && z.id === '이동 장벽') this.door(false);
  }
  trigger(z: Zone, warning = z.warn) {
    if (
      this.shutdown ||
      z.state === 'DISABLED' ||
      z.state === 'WARNING' ||
      z.state === 'ACTIVE'
    )
      return false;
    z.state = 'WARNING';
    z.timer = warning;
    this.r.notify('⚠ ' + z.label, 'timer');
    return true;
  }
  phase(n: number) {
    this.bossPhase = n;
    this.rate = Math.min(1.35, 1 + 0.08 * n);
    const z = this.zones.find((z) => z.period > 0 && z.state === 'IDLE');
    if (z) this.trigger(z);
  }
  stop() {
    this.shutdown = true;
    this.platform?.angularVelocity.setZero();
    this.door(false);
    for (const z of this.zones) z.state = 'DISABLED';
    this.reset();
  }
  reset() {
    const f = this.s.field;
    f.zoneForce = f.zoneLaunch = f.zoneHeat = f.cooling = f.recovery = 1;
  }
  door(close: boolean) {
    const b = this.wall;
    if (!b || close === b.position.y > 0) return;
    const s = this.s;
    if (
      close &&
      [
        s.player.body,
        ...s.combat!.enemies.filter((e) => e.alive).map((e) => e.body),
        ...s.arena.metals.map((m) => m.body),
      ].some(
        (o) =>
          Math.abs(o.position.z + 9) < 0.4 + o.boundingRadius &&
          Math.abs(o.position.x) < 3.55 + o.boundingRadius
      )
    )
      return;
    b.position.y = close ? 1.5 : -2;
    b.aabbNeedsUpdate = true;
    s.arena.physics.world.broadphase.dirty = true;
    s.combat!.nav.mark(b, close);
    s.combat!.nav.next = 0;
    s.arena.course.anchors.at(-1)!.active = close;
  }
  get objective() {
    const r = this.r,
      p = r.plan;
    if (r.settings.practice || p.boss) return '';
    if (this.i === 0 || this.i === 3)
      return r.defend || p.mission === 2
        ? missions[this.i] +
            ' · 코어 75% 이상' +
            (this.i === 3 ? ' / 방전 회피' : '')
        : '';
    if (this.i === 1)
      return missions[1] + ' · 고유 금속 ' + Math.min(6, r.harvest.size) + '/6';
    if (this.i === 2)
      return (
        missions[2] + ' · 증폭·저중력 중 처치 ' + Math.min(2, this.bonus) + '/2'
      );
    return (
      missions[4] + ' · 생존 ' + Math.min(18, Math.floor(r.elapsed)) + '/18초'
    );
  }
  success() {
    return (
      !!this.objective &&
      [
        this.r.coreHp >= 225,
        this.r.harvest.size >= 6,
        this.bonus >= 2,
        this.r.coreHp >= 225 && !this.hit,
        this.r.elapsed >= 18,
      ][this.i]
    );
  }
  update(dt: number) {
    const s = this.s,
      r = s.run,
      p = s.player.body.position;
    this.reset();
    if (!r?.active || this.shutdown) return;
    const pace = Math.min(
      1.4,
      this.rate *
        (this.i === 4 && r.plan.n >= 23 ? 1.15 : 1) *
        (r.plan.n > 30 ? 1.1 : 1)
    );
    for (const z of this.zones) {
      if (z.state === 'DISABLED') continue;
      if (z.state === 'INACTIVE') {
        const link = s.environment!.structures[z.id === '설비 붕괴' ? 1 : 0];
        if (
          z.id === '과부하'
            ? link.ratio < 0.6
            : link.warning || !link.durability
        )
          this.trigger(z, z.id === '크레인 낙하' ? 0.8 : z.warn);
        continue;
      }
      if (z.period) {
        z.timer -= dt;
        if (z.timer <= 0) {
          if (z.state === 'IDLE') {
            if (r.chief?.aiming && r.chief.cast.shape === 'ultimate')
              z.timer = 2;
            else this.trigger(z);
          } else if (z.state === 'WARNING') {
            z.state = 'ACTIVE';
            z.timer = z.duration;
            z.hits.clear();
            r.sounds.push('elite');
          } else if (z.state === 'ACTIVE') {
            z.state = 'RECOVERING';
            z.timer = 1;
            if (z.id === '이동 장벽') this.door(false);
          } else {
            z.cycle++;
            z.state = z.period < 0 ? 'DISABLED' : 'IDLE';
            z.timer = Math.max(2, z.period / pace - z.duration - z.warn - 1);
          }
        }
      }
      if (z.state !== 'ACTIVE') continue;
      if (z.id === '이동 장벽') this.door(true);
      if (z.has(p)) {
        const f = s.field;
        if (z.id === '증폭') {
          f.zoneForce = 1.25;
          f.zoneLaunch = 1.15;
          f.zoneHeat = 1.1;
        }
        if (z.id === '간섭' || z.sign === '교란') f.zoneForce = 0.72;
        if (z.id === '냉각') {
          f.recovery = 1.1;
          f.cooling = 1.4;
        }
        if (
          z.damage &&
          p.y < 2.1 &&
          !z.hits.has(-1) &&
          s.combat!.damage.hurt(z.damage, z.center, 3)
        ) {
          z.hits.add(-1);
          this.hit = true;
        }
      }
      if (z.damage)
        for (const e of s.combat!.enemies)
          if (e.alive && z.has(e.pos) && e.pos.y < 2.5 && !z.hits.has(e.id)) {
            z.hits.add(e.id);
            const d = e.pos.vsub(z.center);
            d.normalize();
            s.combat!.damage.hit(e, z.damage * 3, d, undefined, 30);
          }
    }
  }
  forces(dt: number) {
    if (!this.s.run?.active || this.shutdown) return;
    const s = this.s;
    for (const z of this.zones) {
      if (z.state !== 'ACTIVE') continue;
      this.affect(z, s.player.body, dt);
      for (const e of s.combat!.enemies)
        if (e.alive && e.kind !== 'drone') this.affect(z, e.body, dt);
      for (const m of s.arena.metals) {
        if (
          m.slot >= 0 ||
          m.assembly ||
          !m.magnetic ||
          !m.durability ||
          m.state === 'LAUNCHED'
        )
          continue;
        this.affect(z, m.body, dt, m);
      }
    }
  }
  affect(z: Zone, b: Body, dt: number, m?: MetalObject) {
    const p = b.position,
      v = b.velocity;
    if (!z.has(p)) return;
    const dx = p.x - z.center.x,
      dz = p.z - z.center.z;
    const push = (x: number, y: number, w: number, k = 6) => {
      if (b.sleepState === Body.SLEEPING) b.wakeUp();
      const f = Math.min(1, k * dt);
      v.x += (x - v.x) * f;
      v.z += (w - v.z) * f;
      if (y) v.y += (y - v.y) * f;
    };
    switch (z.id) {
      case '운송 벨트':
        if (p.y < 2) push(m ? 5 : 3, 0, 0, m ? 10 : 4);
        break;
      case '자석 크레인':
        if (m) push(-dx + 2, Math.min(4, 5 - p.y), -dz);
        break;
      case '압축기':
        if (m && p.y < 2) {
          m.compressed = true;
          push(-dx, 0, -dz);
        }
        break;
      case '방전':
        if (m && !z.hits.has(100000 + m.id)) {
          z.hits.add(100000 + m.id);
          m.chargedUntil = this.s.time + 8;
        }
        break;
      case '저중력':
        b.force.y -= config.gravity * b.mass * 0.55;
        break;
      case '회전 발판':
        if (p.y < 1.6) push(0.35 * dz, 0, -0.35 * dx);
        break;
      case '극성 전환':
        if (!m) break;
      case '코어 파동': {
        if (z.sign === '교란') break;
        const k =
          ((z.sign === '인력' ? -1 : 1) * (m ? 12 : 5)) /
          (Math.max(1, Math.hypot(dx, dz)) * (1 + b.mass / 100));
        push(k * dx, 0, k * dz, m ? 5 : 2);
        break;
      }
    }
  }
}

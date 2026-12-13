import * as T from 'three';
import type { Vec3 } from 'cannon-es';
import type { BurstManager } from './BurstManager.ts';
import { profiles, burstLabels } from './BurstConfig.ts';
import type { Cue } from '../CollisionSystem.ts';
import { el, set } from '../UIManager.ts';

const tau = Math.PI * 2;
const palette = [
  ...profiles.map((p) => new T.Color(p.color)),
  new T.Color(0xff4535),
  new T.Color(0x83ffe0), // Assembly impact and armored landing
];
export class BurstView {
  system!: BurstManager;
  until = 0;
  next = 0;
  priority = 0;
  slow = 0;
  freeze = 0;
  lock = 0;
  lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  );
  points = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      size: 0.13,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  );
  coords = new T.BufferAttribute(new Float32Array(3 * 24000), 3);
  tint = new T.BufferAttribute(new Float32Array(3 * 24000), 3);
  particles = new T.BufferAttribute(new Float32Array(3 * 1300), 3);
  colors = new T.BufferAttribute(new Float32Array(3 * 1300), 3);
  n = 0;
  j = 0;
  constructor(scene: T.Scene) {
    this.lines.geometry
      .setAttribute('position', this.coords)
      .setAttribute('color', this.tint);
    this.points.geometry
      .setAttribute('position', this.particles)
      .setAttribute('color', this.colors);
    this.lines.frustumCulled = this.points.frustumCulled = false;
    scene.add(this.lines, this.points);
    el('game').insertAdjacentHTML(
      'beforeend',
      '<aside id="burst-hud"><div><b id="burst-name"></b><span id="burst-status"></span></div><small id="burst-desc"></small><div id="burst-meter"><i></i></div><small id="chain-info"></small></aside><b id="burst-message"></b>'
    );
    el('settings')
      .querySelector('.actions')!
      .insertAdjacentHTML(
        'beforebegin',
        '<label><input type="checkbox" id="burst-fx" checked> 폭발 입자와 섬광</label><label><input type="checkbox" id="impact-time" checked> 강타 순간 정지 · 슬로 모션</label>'
      );
    el<HTMLInputElement>('burst-fx').checked = el<HTMLInputElement>(
      'impact-time'
    ).checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  bind(b: BurstManager) {
    this.system = b;
    this.until =
      this.priority =
      this.next =
      this.freeze =
      this.slow =
      this.lock =
        0;
    set('burst-message', '');
  }
  get rich() {
    return (
      el<HTMLInputElement>('burst-fx').checked &&
      (!el('flash') || el<HTMLInputElement>('flash').checked)
    );
  }
  delta(dt: number) {
    if (!el<HTMLInputElement>('impact-time').checked) {
      this.freeze = this.slow = 0;
      return dt;
    }
    const stop = Math.min(dt, this.freeze);
    this.freeze -= stop;
    dt -= stop;
    const slow = Math.min(dt, this.slow);
    this.slow -= slow;
    return dt - slow * 0.66;
  }
  cue(e: Cue) {
    const t = this.system.s.time;
    if (this.lock < t && el<HTMLInputElement>('impact-time').checked) {
      if (
        (e.type === 'destroy' && (e.mass ?? 0) >= 120) ||
        (e.type === 'cascade' && (e.strength ?? 0) >= 4)
      ) {
        this.slow = 0.16;
        this.lock = t + 1.4;
      } else if (
        (e.type === 'hit' || e.type === 'critical' || e.type === 'break') &&
        (e.amount ?? 0) > 34 &&
        (e.mass ?? 0) >= 25
      ) {
        this.freeze = 0.05;
        this.lock = t + 0.85;
      }
    }
    if (!(e.type in burstLabels) || !e.label) return;
    const rank =
      e.type === 'perfectBurst'
        ? 4
        : e.type === 'overdrive' || e.type === 'cascade'
          ? 3
          : e.type === 'core'
            ? 1
            : 2;
    if (t < this.until && this.priority > rank) return;
    this.priority = rank;
    this.until = t + 0.8;
    set('burst-message', e.label);
  }
  hud() {
    const b = this.system,
      s = b.s,
      t = s.time;
    if (t > this.until) set('burst-message', '');
    if (t < this.next) return;
    this.next = t + 0.05;
    const spec = b.profile();
    const status = b.cooldown
      ? b.cooldown.toFixed(1) + 's'
      : s.field.lock
        ? '냉각'
        : b.mode === 3 && !b.eligible
          ? '금속 필요'
          : spec.cost > s.field.energy
            ? '에너지 부족'
            : b.level === 1
              ? 'MAX'
              : b.charging
                ? Math.floor(b.level * 100) + '%'
                : '준비';
    el('burst-hud').style.setProperty(
      '--wave',
      '#' + palette[b.level === 1 ? 4 : b.mode].getHexString()
    );
    set('burst-name', spec.name);
    set('burst-status', status);
    set(
      'burst-desc',
      'Q 방출 · B 전환　' +
        spec.radius.toFixed(1) +
        ' m / −' +
        Math.ceil(spec.cost)
    );
    set(
      'chain-info',
      'CHAIN ' +
        b.chain.stage +
        ' · 최고 ' +
        b.chain.best +
        '　' +
        (b.perfect
          ? 'PERFECT BURST'
          : b.eligible
            ? '방어막 폭발 가능'
            : b.mode === 0
              ? 'Q 유지 충전'
              : '')
    );
    el('burst-meter').firstElementChild!.setAttribute(
      'style',
      'width:' +
        100 * (b.charging && !b.mode ? b.level : b.cooldown ? 0 : 1) +
        '%'
    );
  }
  vertex(x: number, y: number, z: number, c: T.Color, k: number, dot = false) {
    if (dot) {
      if (this.j >= this.particles.count) return;
      this.particles.setXYZ(this.j, x, y, z);
      this.colors.setXYZ(this.j++, c.r * k, c.g * k, c.b * k);
    } else if (this.n < this.coords.count) {
      this.coords.setXYZ(this.n, x, y, z);
      this.tint.setXYZ(this.n++, c.r * k, c.g * k, c.b * k);
    }
  }
  ring(
    o: Vec3,
    r: number,
    y: number,
    c: T.Color,
    k: number,
    yaw = 0,
    arc = tau,
    dashed = false
  ) {
    const count = arc === tau ? 96 : 40;
    for (let i = 0; i < count; i++) {
      if (dashed && i % 2) continue;
      for (let j = 0; j <= 1; j++) {
        const q = yaw + arc * ((i + j) / count - 0.5);
        this.vertex(o.x + r * Math.sin(q), y, o.z + r * Math.cos(q), c, k);
      }
    }
    if (arc < tau) {
      for (const a of [yaw - arc / 2, yaw + arc / 2]) {
        this.vertex(o.x, y, o.z, c, k * 0.24);
        this.vertex(o.x + r * Math.sin(a), y, o.z + r * Math.cos(a), c, k);
      }
    }
  }
  draw() {
    this.hud();
    this.n = this.j = 0;
    const b = this.system,
      s = b.s,
      t = s.time,
      o = s.player.body.position;
    const fx = this.rich,
      arc = (b.rules.focusAngle * Math.PI) / 180;
    if (!b.cooldown && (b.charging || b.mode === 1 || b.mode === 2)) {
      const spec = b.profile(),
        c = palette[b.level === 1 ? 4 : b.mode];
      const center = b.mode === 2 ? b.target : o;
      this.ring(
        center,
        spec.radius,
        0.105,
        c,
        b.charging ? 0.92 : 0.5,
        Math.atan2(s.player.facing.x, s.player.facing.z),
        b.mode === 1 ? arc : tau,
        true
      );
      if (b.mode === 2) this.ring(center, 0.35, 0.12, c, 1);
      if (b.charging && !b.mode && fx) {
        for (let i = 0; i < 3; i++)
          this.ring(
            o,
            1 + ((t * 2 + i) % 3),
            o.y + i * 0.29,
            c,
            0.42 + b.level * 0.55
          );
        for (let i = 0; i < 92; i++) {
          const a = i * 2.4 + t,
            r = 0.7 + ((((i * 0.237 - t * 1.25) % 1) + 1) % 1) * 5;
          this.vertex(
            o.x + r * Math.sin(a),
            o.y + (6 - r) * 0.22,
            o.z + r * Math.cos(a),
            c,
            1,
            true
          );
        }
      }
    }
    if (b.vortex) {
      const v = b.vortex,
        c = palette[2],
        k = 1 - (v.end - t) / b.rules.vortexTime;
      this.ring(v.origin, v.radius, 0.12, c, 0.65);
      for (let i = 0; i < (fx ? 260 : 60); i++) {
        const q = (i * 0.213 + t * 0.86) % 1,
          a = ((i % 4) * Math.PI) / 2 + q * 4 + t * 2.8,
          r = (1 - q) * v.radius;
        this.vertex(
          v.origin.x + r * Math.sin(a),
          0.2 + q * q * 2.8,
          v.origin.z + r * Math.cos(a),
          c,
          0.7 + k,
          true
        );
      }
    }
    for (const f of b.chain.pending) {
      const k = Math.min(1, Math.max(0, (f.due - t) / b.rules.coreDelay));
      this.ring(f.pos, f.radius, 0.14, palette[5], 0.9, 0, tau, true);
      this.ring(f.pos, f.radius * k, 0.15, palette[5], 1);
      this.ring(f.pos, 0.25, f.pos.y, palette[4], 1);
    }
    for (const w of b.waves) {
      const c = palette[w.mode],
        r = w.radius,
        a = Math.atan2(w.direction.x, w.direction.z),
        span = w.mode === 1 ? arc : tau;
      const k = (fx ? b.rules.visual : 0.55) * (1 - (0.32 * r) / w.max);
      this.ring(w.origin, r, 0.13, c, k * 1.4, a, span);
      this.ring(w.origin, r, w.origin.y, c, k, a, span);
      if (!fx) continue;
      const count =
        w.mode === 4 ? 150 : w.mode === 5 ? 28 + w.credit.depth * 6 : 75;
      for (let i = 0; i < count; i++) {
        const theta = a + span * (i / count - 0.5),
          x = Math.sin(theta),
          z = Math.cos(theta);
        const h = 0.12 + 0.7 * Math.sin(i * 27) ** 2;
        const tail = r * (0.66 + 0.28 * Math.cos(i * 17) ** 2);
        this.vertex(w.origin.x + r * x, h, w.origin.z + r * z, c, k);
        this.vertex(
          w.origin.x + tail * x,
          h * 0.7,
          w.origin.z + tail * z,
          c,
          0.07
        );
        this.vertex(
          w.origin.x + tail * x,
          h * 1.45,
          w.origin.z + tail * z,
          c,
          k,
          true
        );
      }
      if (w.mode === 4) this.ring(w.origin, r * 0.86, w.origin.y + 0.4, c, k);
    }
    this.lines.visible = this.n > 0;
    this.points.visible = this.j > 0;
    this.lines.geometry.setDrawRange(0, this.n);
    this.points.geometry.setDrawRange(0, this.j);
    if (this.n) this.coords.needsUpdate = this.tint.needsUpdate = true;
    if (this.j) this.particles.needsUpdate = this.colors.needsUpdate = true;
  }
}

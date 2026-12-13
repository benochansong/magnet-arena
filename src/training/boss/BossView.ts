import { alloy, bevel } from '../visual/Foundry.ts';
import * as T from 'three';
import { linear, palette, device } from './Patterns.ts';
import type { Boss } from './Boss.ts';
import type { AudioManager } from '../AudioManager.ts';
import { el, set } from '../UIManager.ts';
const floor = (geometry: T.BufferGeometry) => geometry.rotateX(-Math.PI / 2);
const warning = new T.MeshBasicMaterial({
  color: 0xff3821,
  transparent: true,
  opacity: 0.36,
  depthWrite: false,
  side: T.DoubleSide,
});
const disc = floor(new T.CircleGeometry(1, 64));
const cone = floor(
  new T.CircleGeometry(
    1,
    48,
    -Math.PI / 2 - Math.acos(0.45),
    2 * Math.acos(0.45)
  )
);
const lane = floor(new T.PlaneGeometry()).translate(0, 0, 0.5);
const shell = alloy(0xffffff, 0.72, 0.35);
const neon = new T.MeshBasicMaterial();
const dark = 0x182330,
  silver = 0x8a98a6;
function batch(geometry: T.BufferGeometry, mat: T.Material) {
  const m = new T.InstancedMesh(geometry, mat, 120);
  m.frustumCulled = false;
  m.count = 0;
  return m;
}
export class BossView {
  cubes = batch(bevel, shell);
  lights = batch(new T.BoxGeometry(), neon);
  joints = batch(new T.CylinderGeometry(0.5, 0.5, 1, 12), shell);
  rings = batch(floor(new T.TorusGeometry(1, 0.016, 6, 64)), neon);
  balls = batch(new T.IcosahedronGeometry(0.5, 2), neon);
  warn = new T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>(disc, warning);
  all = [this.cubes, this.lights, this.joints, this.rings, this.balls];
  parent = new T.Object3D();
  d = new T.Object3D();
  color = new T.Color();
  last?: Boss;
  cue = -1;
  next = 0;
  constructor(scene: T.Scene) {
    this.cubes.castShadow =
      this.cubes.receiveShadow =
      this.joints.castShadow =
        true;
    scene.add(...this.all, this.warn);
    this.warn.visible = false;
    el('leader').insertAdjacentHTML(
      'afterend',
      '<div id="boss-readout" hidden></div>'
    );
  }
  draw(b: Boss | undefined, audio: AudioManager) {
    for (const m of this.all) m.count = 0;
    this.warn.visible = false;
    const hud = el('boss-readout');
    hud.hidden = !b || !b.e.alive;
    if (!b || b.state === 'DEAD') {
      this.last = undefined;
      return;
    }
    const s = b.s,
      e = b.e,
      t = s.time + (b.intro ? b.duration - b.timer : 0),
      i = b.i,
      c = palette[i],
      death = b.state === 'DYING' ? Math.min(1, t - b.deathAt) : 0;
    const t0 = b.duration ? 1 - b.timer / b.duration : 0;

    if (this.last !== b) {
      this.cue = -1;
      this.last = b;
      this.next = 0;
    }
    if (this.cue !== b.cue) {
      this.cue = b.cue;
      if (!b.e.alive) audio.clear('boss');
      const hz = [98, 73, 330, 196, 110][i] * (1 + 0.1 * b.phase);
      audio.note(
        hz,
        0.45,
        0.105,
        0,
        'boss',
        Math.max(-1, Math.min(1, (e.pos.x - s.player.body.position.x) / 16))
      );
      audio.note(hz * (b.weak ? 2 : 1.5), 0.28, 0.075, 0.16, 'boss');
      if (b.cast.shape === 'ultimate' && b.aiming)
        for (let j = 0; j < 4; j++)
          audio.note(hz * (2 + j * 0.4), 0.22, 0.09, 0.45 * j, 'boss');
    }
    if (t >= this.next || this.next - t > 0.08) {
      this.next = t + 0.065;
      const state = b.weak
        ? 'CORE EXPOSED'
        : b.aiming
          ? b.cast.name + ' ' + Math.ceil(t0 * 100) + '%'
          : b.state;
      const special =
        b.metals.weapon ||
        (b.i === 3
          ? '송전 ' + b.feeds + '/3'
          : b.i === 1
            ? '복구 ' + Math.round(b.healed * 100) + '%'
            : b.i === 2 && b.jam > t
              ? '출력 저하'
              : b.metals.mass + ' kg');
      set(
        'boss-readout',
        'P' +
          b.phase +
          ' · ' +
          b.name +
          '　/　' +
          state +
          '\n' +
          (b.partUntil > t
            ? b.lastPart + ' 파괴'
            : device[i] + ' ' + b.armor[6]) +
          ' · 장갑 ' +
          (8 - b.breaks) +
          '/8 · 안정 ' +
          Math.ceil(b.stability) +
          ' · EN ' +
          Math.floor(b.energy) +
          ' · ' +
          special
      );
    }
    const root = this.parent,
      accent = e.flash > 0.1 ? 0xffffff : c;
    root.position.copy(e.pos);
    root.position.y = Math.max(0, e.pos.y - 1.36);
    root.rotation.y = Math.atan2(e.facing.x, e.facing.z);
    const scale =
      [1, 1.25, 0.93, 1.32, 1.08][i] * (i === 4 && b.phase === 4 ? 1.42 : 1);
    root.scale.setScalar(scale * Math.max(0.1, 1 - death));
    if (b.intro) {
      root.position.y += (i === 2 ? 1.6 : 4) * (1 - Math.min(1, t0 * 3)) ** 2;
      root.rotation.y += 0.3 * (1 - t0);
    }
    root.rotation.x = e.flash > 0 ? -0.095 : death * 0.55;
    root.updateMatrix();
    const add = (
      m: T.InstancedMesh,
      col: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rx = 0,
      ry = 0,
      rz = 0,
      global = false
    ) => {
      const k = m.count;
      if (k >= 120) return;
      const a = this.d;
      a.position.set(x, y, z);
      a.scale.set(w, h, d);
      a.rotation.set(rx, ry, rz);
      a.updateMatrix();
      if (!global) a.matrix.premultiply(root.matrix);
      m.setMatrixAt(k, a.matrix);
      m.setColorAt(
        k,
        this.color
          .setHex(col)
          .multiplyScalar(
            m.material === neon
              ? m === this.rings
                ? 1.12
                : 1.95 + 0.18 * b.phase
              : 1
          )
      );
      m.count++;
    };
    const box = this.cubes,
      light = this.lights,
      orb = this.balls,
      rod = this.joints,
      ring = this.rings;
    const plate = [0xb87130, 0x9c5140, 0xc8ceff, 0x355575, 0x481c37][i];
    const moving = e.body.velocity.length() > 1,
      lean = b.state === 'STAGGERED' ? 0.55 : 0;
    const lift =
      b.state === 'TELEGRAPH' ? t0 : b.state === 'ATTACKING' ? 1 - t0 : 0;
    const y =
      2.65 +
      0.085 * Math.sin(t * 3) -
      lean +
      (i === 2 ? 0.45 + 0.14 * Math.sin(t * 4) : 0);
    add(rod, dark, 0, y, 0, 2.6, 2.1, 2.1);
    if (!b.broken(1)) add(box, plate, 0, y + 0.2, 0.4, 2.48, 1.7, 1.56);
    if (!b.broken(2)) add(box, silver, 0, y, -1, 1.75, 1.5, 0.44);
    if (!b.broken(0)) {
      add(box, dark, 0, y + 1.43, 0.15, 1.22, 1, 1.2);
      add(light, accent, 0, y + 1.55, 0.79, 1.12, 0.2, 0.1);
    }
    const f = b.weak ? 1.42 : 1;
    add(orb, b.weak ? 0xf4ffff : accent, 0, y + 0.2, 1.19, f, f, f);
    add(orb, accent, 0, y, -1.26, 0.85, 0.85, 0.55);
    for (const q of [-1, 1]) {
      const gait = moving ? 0.33 * q * Math.sin(t * 7) : 0;
      if (i !== 2) {
        add(rod, dark, q * 0.7, 1, 0, 0.79, 1.9, 0.79, gait);
        add(
          box,
          b.broken(5) ? dark : plate,
          q * 0.72,
          0.48,
          0.26 - gait,
          1.07,
          0.95,
          1.38
        );
        add(light, c, q * 0.72, 0.59, 0.99 - gait, 0.72, 0.095, 0.06);
      }
      const arm = b.broken(q < 0 ? 3 : 4);
      const shoulder = 1.72 + (i === 4 && b.phase === 4 ? 0.5 : 0);
      add(
        box,
        plate,
        q * shoulder,
        y + 0.42,
        0,
        1.3,
        1.04,
        1.55,
        0,
        0,
        q * 0.17
      );
      if (!arm) {
        add(
          rod,
          silver,
          q * shoulder,
          y - 0.34 + lift,
          0.4 + lift,
          0.77,
          2,
          0.77,
          -lift * 1.45
        );
        add(
          box,
          dark,
          q * shoulder,
          y - 1 + 1.65 * lift,
          0.72 + lift * 1.37,
          1.24,
          1.26,
          1.4
        );
        add(
          light,
          accent,
          q * shoulder,
          y - 1 + 1.65 * lift,
          1.46 + lift * 1.37,
          1,
          0.24,
          0.1
        );
      }
      if (i === 1)
        for (let j = 0; j < 5; j++)
          add(
            box,
            j % 2 ? plate : silver,
            q * (1.1 + j * 0.22),
            y + j * 0.28,
            -0.72,
            0.92,
            0.35,
            1.76,
            0.2 * j,
            q * j,
            -q * 0.5
          );
      if (i === 3 && !b.broken(6))
        for (let j = 0; j < 6; j++)
          add(
            rod,
            j % 2 ? 0xffc73a : dark,
            q * 1.65,
            y + 1 + j * 0.23,
            -0.48,
            1,
            0.19,
            1
          );
      if (i === 4)
        for (let j = 0; j < 3; j++)
          add(
            box,
            plate,
            q * (1.2 + j * 0.41),
            y + 1.15 + j * 0.28,
            -0.8,
            0.43,
            1.55,
            0.62,
            -0.18,
            0,
            -q * 0.52
          );
    }
    if (i === 0 && !b.broken(6)) {
      add(box, dark, -1.3, y - 0.31, 2.05, 2.65, 3.68, 0.43);
      for (let j = -2; j <= 2; j++)
        add(
          box,
          j === 0 ? silver : plate,
          -1.3 + j * 0.5,
          y - 0.31,
          2.32,
          0.4,
          3.26,
          0.18
        );
      add(light, c, -1.3, y - 0.17, 2.47, 2.45, 0.19, 0.08);
    }
    if ((i === 2 || i === 4) && !b.broken(6)) {
      for (let k = 0; k < b.phase + 1; k++)
        add(
          ring,
          c,
          0,
          y + 0.12 * k,
          0,
          2.8,
          2.8,
          2.8,
          0.47 * Math.sin(t + k),
          t + k,
          0.4 * k
        );
      for (let j = 0; j < 5; j++)
        add(
          orb,
          c,
          Math.sin(t + j * 1.257) * 3,
          y,
          Math.cos(t + j * 1.257) * 3,
          0.52,
          0.52,
          0.52
        );
    }
    // Collar, pistons, heat sinks and detachable hardpoints.
    const windup = lift * 0.36,
      hot = b.weak ? 0xffefcc : accent;
    for (const q of [-1, 1]) {
      if (!b.broken(0)) {
        add(
          rod,
          silver,
          q * 0.61,
          y + 1.47,
          0.07,
          0.51,
          0.22,
          0.51,
          0,
          0,
          1.57
        );
        add(
          box,
          plate,
          q * 0.39,
          y + 1.9,
          -0.04,
          0.4,
          0.21,
          1.01,
          -0.1,
          0,
          q * 0.21
        );
        add(light, c, q * 0.42, y + 1.99, 0, 0.1, 0.04, 0.81);
      }
      if (!b.broken(1))
        for (let j = 0; j < 3; j++) {
          add(
            box,
            j === 0 ? silver : plate,
            q * (0.74 + 0.078 * j),
            y + 0.72 - j * 0.4,
            1.14,
            0.74,
            0.33,
            0.31,
            0.2,
            0,
            q * 0.29
          );
          add(
            light,
            hot,
            q * (0.76 + 0.078 * j),
            y + 0.63 - j * 0.4,
            1.315,
            0.42,
            0.045,
            0.035,
            0,
            0,
            q * 0.29
          );
        }
      if (!b.broken(q < 0 ? 3 : 4)) {
        const x = q * (1.72 + (i === 4 && b.phase === 4 ? 0.5 : 0));
        add(
          rod,
          dark,
          x + q * 0.62,
          y + 0.45,
          0,
          1.11,
          0.36,
          1.11,
          0,
          0,
          1.571
        );
        add(
          rod,
          silver,
          x + q * 0.81,
          y + 0.45,
          0,
          0.67,
          0.11,
          0.67,
          0,
          0,
          1.571
        );
        for (let j = -1; j <= 1; j++) {
          add(box, dark, x + j * 0.29, y + 1.01, 0, 0.16, 0.12, 1.16, -0.1);
          add(
            box,
            silver,
            x + j * 0.35,
            y - 1.34 + 1.65 * lift,
            1.39 + lift * 1.37,
            0.29,
            0.46,
            0.31
          );
        }
      }
      if (i === 0 && !b.broken(6))
        for (let j = 0; j < 4; j++)
          add(
            light,
            0xffbb46,
            -1.3 + q * 0.91,
            y - 1.65 + j * 0.83,
            2.485,
            0.32,
            0.16,
            0.065,
            0,
            0,
            -q * 0.39
          );
      if (i === 1 && !b.broken(1)) {
        const w = 1.1 + b.metals.mass / 150;
        add(
          box,
          q === 1 ? 0xc66336 : 0x8e9791,
          q * 1.94,
          y + w,
          -0.64,
          1.2,
          0.67,
          2.91,
          0.19,
          0,
          q * 0.34
        );
        for (const h of [-1, 1])
          add(
            rod,
            dark,
            q * 2.53,
            y + w - 0.18,
            h - 0.67,
            0.76,
            0.32,
            0.76,
            0,
            0,
            1.57
          );
      }
      if (i === 2 && !b.broken(6))
        for (let j = 0; j < 5; j++) {
          const a = j * 1.257 + t * q;
          add(
            box,
            silver,
            Math.sin(a) * 2.84,
            y + q * 0.98,
            Math.cos(a) * 2.84,
            0.29,
            0.73,
            0.36,
            q * 0.47,
            a
          );
        }
      if (i === 3 && !b.broken(6))
        for (let j = 0; j < 4; j++)
          add(
            ring,
            0x59ceff,
            q * 1.65,
            y + 1.1 + j * 0.34,
            -0.48,
            0.57 + windup,
            0.54,
            0.57 + windup
          );
      if (i === 4 && !b.broken(6))
        for (let j = 0; j < b.phase + 2; j++) {
          const a = q * (t * 0.69 + j * 1.13);
          add(
            box,
            plate,
            3.22 * Math.sin(a),
            y + 0.36 * j,
            3.22 * Math.cos(a),
            0.49,
            1.1,
            0.3,
            0.4,
            a,
            0.33 * q
          );
          add(
            light,
            0xff1355,
            3.22 * Math.sin(a),
            y + 0.36 * j + 0.59,
            3.22 * Math.cos(a),
            0.36,
            0.1,
            0.18,
            0.4,
            a
          );
        }
    }
    for (let j = 0; j < 3; j++)
      add(
        ring,
        hot,
        0,
        y + 0.2,
        1.27 + j * 0.08,
        0.69 - j * 0.048,
        0.69 - j * 0.048,
        0.69 - j * 0.048,
        1.57
      );
    const radial = (x: number, z: number, r: number, col: number, h = 0.15) =>
      add(ring, col, x, h, z, r, 0.65, r, 0, 0, 0, true);
    if (death) {
      radial(e.pos.x, e.pos.z, death * 11, c);
      const hero = s.player.body.position;
      radial(hero.x, hero.z, death * 5, 0x6affda);
    }
    if (b.metals.weapon === 'OVERLORD GOLEM') {
      const p = b.metals.golem;
      add(orb, accent, p.x, 2.2, p.z, 0.86, 0.86, 0.86, 0, 0, 0, true);
      radial(p.x, p.z, 1.65, accent);
    }
    if (b.i === 3 && b.phase >= 2) {
      for (const j of [0, 2, 3]) {
        const o = s.environment!.structures[j];
        if (o.durability > 0) radial(o.center.x, o.center.z, 2.45, 0xffef5c);
      }
    }
    if (b.jam > t) radial(b.jamOrigin.x, b.jamOrigin.z, b.jamRadius, 0xb272ff);
    if (b.gravity > t)
      radial(b.gravityOrigin.x, b.gravityOrigin.z, 5, 0x64edff);
    if (b.aiming) {
      const a = b.cast.shape,
        l = linear.includes(a);
      this.warn.visible = true;
      this.warn.geometry = l ? lane : a === 'arc' ? cone : disc;
      this.warn.position.set(b.center.x, 0.18, b.center.z);
      this.warn.rotation.y = root.rotation.y;
      this.warn.scale.set(l ? b.width * 2 : b.radius, 1, b.radius);
      this.warn.material.opacity = 0.17 + 0.31 * t0;
      if (!l && a !== 'arc')
        radial(b.center.x, b.center.z, b.radius, 0xff4939, 0.22);
      if (a === 'ultimate') {
        radial(b.center.x, b.center.z, b.radius + 1, 0x56ffbd);
        radial(b.center.x, b.center.z, b.radius * t0, 0xffd582);
        for (let j = 0; j < 4; j++)
          radial(
            e.pos.x,
            e.pos.z,
            1.5 + ((t * 2 + j) % 4) * (1 + t0),
            j % 2 ? 0xa440fc : c,
            1 + j * 0.86
          );
        const dist = Math.hypot(e.pos.x, e.pos.z);
        add(
          light,
          c,
          e.pos.x / 2,
          2,
          e.pos.z / 2,
          0.06 + t0 * 0.2,
          0.06 + t0 * 0.2,
          dist,
          0,
          Math.atan2(e.pos.x, e.pos.z),
          0,
          true
        );
      }
      for (const m of b.metals.marked) {
        const p = m.body.position;
        radial(p.x, p.z, 1, 0xff3860);
        const n = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
        add(
          light,
          0xff315c,
          (p.x + e.pos.x) / 2,
          1.55,
          (p.z + e.pos.z) / 2,
          0.075,
          0.075,
          n,
          0,
          Math.atan2(p.x - e.pos.x, p.z - e.pos.z),
          0,
          true
        );
      }
    }
    for (const m of this.all) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

import { bevel, alloy } from '../visual/Foundry.ts';
import * as T from 'three';
import { Vec3 } from 'cannon-es';
import type { TitanAssembly } from './TitanAssembly.ts';
import type { InputManager } from '../InputManager.ts';
import { el, set } from '../UIManager.ts';
import { plans, massOf, clamp } from './AssemblyConfig.ts';
const mint = 0x61ffdc,
  white = 0xd9ffff,
  gold = 0xffbe53;
function batch(geo: T.BufferGeometry, material: T.Material, count = 64) {
  const m = new T.InstancedMesh(geo, material, count);
  m.frustumCulled = false;
  m.count = 0;
  return m;
}
export class TitanView {
  shell = batch(bevel, alloy(0xffffff, 0.74, 0.36), 98);
  beams = batch(new T.BoxGeometry(), new T.MeshBasicMaterial());
  ghosts = batch(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.23,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    128
  );
  core = batch(
    new T.IcosahedronGeometry(0.5, 1),
    new T.MeshBasicMaterial(),
    16
  );
  dummy = new T.Object3D();
  color = new T.Color();
  axis = new T.Vector3(0, 1, 0);
  history: Vec3[][] = [];
  last = -1;
  owner?: TitanAssembly;
  constructor(scene: T.Scene) {
    this.shell.castShadow = true;
    scene.add(this.shell, this.beams, this.ghosts, this.core);
    el('game').insertAdjacentHTML(
      'beforeend',
      '<section id="titan"><small>08　 /　 TITAN ASSEMBLY</small><b id="blueprint"></b><div id="recipe"></div><div id="titan-meter"><i></i></div><div id="titan-rating"></div><strong id="titan-mode"></strong><div id="titan-keys"></div></section><div id="wheel" hidden></div>'
    );
    for (const [i, p] of plans.entries()) {
      const node = document.createElement('span');
      node.textContent = p.icon + ' ' + p.name;
      node.style.left = 50 + 39 * Math.sin((i * Math.PI) / 4) + '%';
      node.style.top = 50 - 39 * Math.cos((i * Math.PI) / 4) + '%';
      el('wheel').append(node);
    }
  }
  put(
    mesh: typeof this.beams,
    p: Vec3,
    x: number,
    y: number,
    z: number,
    color: number,
    yaw = 0,
    dir?: Vec3
  ) {
    const d = this.dummy;
    d.position.copy(p);
    d.scale.set(x, y, z);
    if (dir)
      d.quaternion.setFromUnitVectors(
        this.axis,
        new T.Vector3().copy(dir).normalize()
      );
    else d.rotation.set(0, yaw, 0);
    d.updateMatrix();
    mesh.setMatrixAt(mesh.count, d.matrix);
    mesh.setColorAt(
      mesh.count++,
      this.color.setHex(color).multiplyScalar(mesh === this.beams ? 1.8 : 1)
    );
  }
  link(a: Vec3, b: Vec3, r = 0.035, c = mint, mesh = this.beams) {
    const v = b.vsub(a),
      d = v.length();
    if (d < 0.001 || mesh.count >= mesh.instanceMatrix.count) return;
    this.put(mesh, a.addScaledVector(0.5, v), r, d, r, c, 0, v);
  }
  hud(t: TitanAssembly, input: InputManager) {
    const p = t.plan,
      d = t.data,
      active = t.active,
      f = t.s.field,
      w = t.weapon;
    const n = active ? t.parts.length : f.held.length;
    set('blueprint', p.icon + '  ' + (t.giant ? 'TITAN GOLEM' : p.name));
    set(
      'recipe',
      active
        ? d.mass + ' kg · ' + n + '개  /  ' + t.timeLeft.toFixed(1) + ' s'
        : f.mass + ' / ' + p.mass + ' kg   ·   ' + n + ' / ' + p.count + '개'
    );
    const status =
      t.state === 'ASSEMBLING'
        ? 'ASSEMBLING  ' + Math.floor(t.progress * 100) + '%'
        : t.state === 'CHARGING'
          ? 'CHARGING  ' + Math.floor(t.charge * 100) + '%'
          : t.until > t.s.time
            ? t.message
            : !active
              ? t.ready || 'ASSEMBLY READY'
              : w.golem
                ? w.golem.state + ' · ' + (w.golem.focus?.spec.name ?? '호위')
                : t.index === 4
                  ? '예비 금속 ' + t.ammo.length + '개'
                  : t.state;
    set('titan-mode', status);
    set(
      'titan-rating',
      '위력 ' +
        Math.round(d.damage) +
        ' · 내구 ' +
        Math.ceil(d.hp) +
        (active
          ? ' / ' + Math.ceil(t.maxHp)
          : ' · ' + (p.life * t.rules.lifetime).toFixed(1) + ' s')
    );
    set(
      'titan-keys',
      active
        ? w.ball
          ? '자유 회전'
          : t.index === 5 || t.index === 6
            ? '우클릭 지정  ·  R 분해'
            : t.index === 4
              ? '우클릭 0.9초 충전 · R 분해'
              : '우클릭 공격 / 충전  ·  R 분해'
        : 'T 설계도  ·  R 조립  −' + t.cost
    );
    const k = active
      ? t.charge || (t.online ? d.hp / t.maxHp : t.progress)
      : Math.min(f.mass / p.mass, n / p.count);
    el('titan-meter').firstElementChild!.setAttribute(
      'style',
      'width:' + 100 * clamp(k) + '%'
    );
    el('titan').classList.toggle('armed', active || !t.ready);
    el('wheel').hidden = !input.wheel || input.ring !== 'KeyT' || active;
    if (input.wheel)
      Array.from(el('wheel').children).forEach((node, i) =>
        node.classList.toggle('picked', i === (input.selection ?? t.index))
      );
    if (active) {
      set('count', n + t.ammo.length + ' / ' + t.rules.slots);
      set('mass', d.mass + massOf(t.ammo) + ' / ' + t.rules.capacity);
      set('action', w.ball ? '발사됨' : '조립 제어');
    }
  }
  draw(t: TitanAssembly, input: InputManager, rich: boolean) {
    this.hud(t, input);
    const meshes = [this.shell, this.core, this.beams, this.ghosts];
    for (const m of meshes) m.count = 0;
    if (!t.active || this.owner !== t) {
      this.history.length = 0;
      this.last = -1;
      this.owner = t;
    }
    if (!t.active) return;
    const w = t.weapon,
      parts = t.parts,
      first = parts[0]?.body.position;
    if (!first) return;
    const origin = w.origin.clone();
    origin.y += 0.8;
    const angle = w.yaw,
      time = t.s.time,
      forming = t.state === 'ASSEMBLING',
      fade = t.state === 'DISASSEMBLING' || t.state === 'DESTROYED';
    const tint = t.damaged ? gold : mint;
    const node = (i: number) => parts[i % parts.length].body.position;
    for (const [i, m] of parts.entries()) {
      const p = m.body.position;
      if (forming || fade) this.link(origin, p, fade ? 0.012 : 0.026, tint);
      if (!fade && t.index !== 6) this.link(p, node(i + 1), 0.047, tint);
      if (t.index !== 1) this.put(this.core, p, 0.21, 0.21, 0.21, tint);
    }
    const box = (
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      c: number,
      color: number,
      base = w.center,
      light = false
    ) => {
      this.put(
        light ? this.beams : this.shell,
        w.local(x, y, z, base),
        a,
        b,
        c,
        color,
        angle
      );
    };
    if (!forming && !fade) {
      const center = w.center;
      switch (t.index) {
        case 0: {
          const span = Math.ceil(parts.length * 0.6) * 0.55;
          box(0, -0.36, 0, span, 0.16, 0.82, 0x25394c);
          box(0, 0.52, 0, span, 0.12, 0.8, 0x344f62);
          box(0, 0.6, 0, span * 0.74, 0.046, 0.14, tint, center, true);
          for (const sign of [-1, 1]) {
            box((sign * span) / 2, 0, 0, 0.23, 1.24, 1.16, 0xe48a30);
            box(
              (sign * span) / 2,
              0.63,
              0,
              0.24,
              0.05,
              1.13,
              tint,
              center,
              true
            );
          }
          const handle = node(Math.ceil(parts.length * 0.6));
          this.link(handle, center, 0.28, 0x405268, this.shell);
          this.link(origin, handle, 0.057);
          break;
        }
        case 1: {
          const q = w.ball?.quaternion;
          for (let j = 0; j < 3; j++) {
            const v = new Vec3();
            for (let i = 0; i <= 16; i++) {
              const a = (i * Math.PI) / 8,
                x = Math.sin(a) * w.radius,
                z = Math.cos(a) * w.radius;
              const b = new Vec3(
                j === 0 ? 0 : x,
                j === 1 ? 0 : j === 0 ? x : z,
                j === 2 ? 0 : z
              );
              if (q) q.vmult(b, b);
              b.vadd(center, b);
              if (i) this.link(v, b, 0.045, j === 1 ? gold : tint);
              v.copy(b);
            }
          }
          break;
        }
        case 2: {
          this.link(origin, center, 0.19, 0x3c5c6e, this.shell);
          this.link(first, w.local(0, 0.33, 0, center), 0.09, white);
          const guard = node(1).vsub(first);
          guard.y = 0;
          guard.normalize();
          const v = new Vec3(-guard.z, 0, guard.x);
          this.link(
            first.addScaledVector(0.65, v),
            first.addScaledVector(-0.65, v),
            0.19,
            gold,
            this.shell
          );
          break;
        }
        case 3:
          for (let i = 0; i < 4; i++) {
            box((i - 1.5) * 0.43, 0, 0.47, 0.34, 0.75, 0.35, 0x668295);
            box(
              (i - 1.5) * 0.43,
              0.39,
              0.47,
              0.34,
              0.04,
              0.32,
              tint,
              center,
              true
            );
          }
          this.link(origin, center, 0.1, tint);
          break;
        case 4:
          for (const sign of [-1, 1]) {
            box(sign * 0.54, 0, 0, 0.18, 0.26, 2.84, 0x233d54);
            box(sign * 0.54, 0.15, 0, 0.073, 0.053, 2.85, tint, center, true);
          }
          this.put(
            this.core,
            w.local(0, 0, 1.35),
            0.28 + t.charge,
            0.28 + t.charge,
            0.28 + t.charge,
            white
          );
          if (w.beamUntil > time) this.link(center, w.beamEnd, 0.15, white);
          break;
        case 5:
        case 7: {
          const torso = first,
            head = node(1);
          for (let i = 1; i < Math.min(6, parts.length); i++)
            this.link(torso, node(i), 0.34, 0x253441, this.shell);
          if (t.giant) {
            for (const side of [-1, 1])
              box(side * 1.18, 0.28, 0, 0.73, 1.14, 1.25, 0xd99a50, torso);
            box(0, 0, 0.94, 0.74, 0.74, 0.44, gold, torso, true);
          }
          box(0, 0.05, 0, 0.91, 0.74, 0.82, 0x263a50, head);
          box(0, 0.44, 0, 0.81, 0.08, 0.68, 0x668594, head);
          box(0, 0, 0.42, 0.68, 0.13, 0.14, gold, head, true);
          box(0, 0.47, -0.58, 1.24, 0.15, 0.23, tint, torso, true);
          for (const sign of [-1, 1]) {
            const step = t.index === 5 ? 0.29 * sign * Math.sin(time * 8) : 0;
            box(
              0.48 * sign,
              -1.34,
              step * 0.65,
              0.46,
              0.96,
              0.51,
              0x344a63,
              torso
            );
            box(
              0.48 * sign,
              -1.81 + Math.max(0, step * 0.41),
              0.08 + step,
              0.64,
              0.28,
              0.8,
              0x182c42,
              torso
            );
            for (let j = 0; j < 3; j++) {
              box(
                sign * (0.91 + j * 0.11),
                0.52 - j * 0.22,
                0,
                0.65,
                0.19,
                1.15,
                j === 1 ? 0x182836 : 0x8198aa,
                torso
              );
              box(
                sign * (0.91 + j * 0.11),
                0.54 - j * 0.22,
                -0.59,
                0.51,
                0.05,
                0.07,
                tint,
                torso,
                true
              );
            }
            box(sign * 0.45, 0.18, -0.47, 0.18, 1.12, 0.32, 0x153342, torso);
            if (parts.length > (sign === 1 ? 3 : 2))
              box(1.03 * sign, 0.38, 0, 0.73, 0.23, 0.96, 0xf0a34b, torso);
          }
          this.put(
            this.core,
            w.local(0, 0, -0.56, torso),
            0.72,
            0.72,
            0.72,
            tint
          );
          break;
        }
        case 6:
          for (const m of parts)
            this.link(center, m.body.position, 0.018, mint);
          break;
      }
    }
    if (rich && t.online) {
      if (time - this.last > 0.024) {
        this.last = time;
        this.history.unshift(parts.map((m) => m.body.position.clone()));
        this.history.length = Math.min(this.history.length, 10);
      }
      if (t.state === 'ATTACKING' || t.index === 6)
        for (let i = 1; i < this.history.length; i++) {
          const a = this.history[i - 1],
            b = this.history[i];
          for (let j = 0; j < Math.min(a.length, b.length); j++)
            this.link(a[j], b[j], 0.25 * (1 - i / 11), tint, this.ghosts);
        }
    }
    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

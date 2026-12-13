import * as T from 'three';
import type { World } from './World.ts';
import type { SurvivalRun } from '../progression/SurvivalRun.ts';
import type { AudioManager } from '../AudioManager.ts';
import { accents, backgrounds, tones, names, icons } from './Worlds.ts';
import { el, set } from '../UIManager.ts';

// Keep one set of render resources for the whole run, including restarts.
export class WorldView {
  scene: T.Scene;
  world?: World;
  d = new T.Object3D();
  color = new T.Color();
  beams = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ metalness: 0.45, roughness: 0.58 }),
    320
  );
  glow = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    256
  );
  rings = new T.InstancedMesh(
    new T.RingGeometry(0.953, 1, 64).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    144
  );
  pads = new T.InstancedMesh(
    new T.CircleGeometry(1, 64).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.21,
      depthWrite: false,
    }),
    10
  );
  staticCounts = [0, 0, 0];
  last = -1;
  constructor(scene: T.Scene) {
    this.scene = scene;
    this.beams.castShadow = this.beams.receiveShadow = true;
    for (const m of [this.beams, this.glow, this.rings, this.pads]) {
      m.frustumCulled = false;
      scene.add(m);
      m.count = 0;
    }
    el('wave-hud').insertAdjacentHTML(
      'beforeend',
      '<div id="world-alert"></div>'
    );
    el('game').insertAdjacentHTML(
      'beforeend',
      '<aside id="switches" hidden></aside>'
    );
  }
  put(
    mesh: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    c: number,
    a = 0
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const d = this.d;
    d.position.set(x, y, z);
    d.scale.set(w, h, l);
    d.rotation.set(0, a, 0);
    d.updateMatrix();
    mesh.setMatrixAt(mesh.count, d.matrix);
    mesh.setColorAt(mesh.count++, this.color.setHex(c));
  }
  bind(w: World) {
    this.world = w;
    this.last = -1;
    const i = w.i,
      c = accents[i],
      b = this.beams,
      g = this.glow,
      r = this.rings;
    b.count = g.count = r.count = 0;
    this.scene.background = new T.Color(backgrounds[i]);
    for (const light of this.scene.children)
      if (light instanceof T.HemisphereLight) {
        light.color.setHex(
          [0xe5fff6, 0xffeaca, 0xcdeaff, 0xdce6ff, 0xf8ddea][i]
        );
        light.groundColor.setHex(tones[i]);
      }
    if (this.scene.fog) this.scene.fog.color.setHex(backgrounds[i]);
    const panel = el('switches');
    panel.hidden = !w.r.settings.practice;
    panel.replaceChildren();
    if (!panel.hidden)
      for (const z of w.zones) {
        const btn = document.createElement('button');
        btn.className = 'chip';
        btn.textContent = z.id;
        btn.onclick = () => {
          w.toggle(z, z.state === 'DISABLED');
          btn.style.opacity = z.state === 'DISABLED' ? '.5' : '1';
          el('arena').focus();
        };
        panel.appendChild(btn);
      }
    for (let k = 0; k < 16; k++) {
      const [x, z] = w.gates[k],
        a = Math.atan2(x, z);
      this.put(g, x, 0.04, z, 1.5, 0.04, 0.08, c, a);
      if (k % 3 === 0) {
        this.put(b, x, 1.15, z, 0.12, 2.3, 0.12, tones[i]);
        this.put(g, x, 2.32, z, 0.35, 0.22, 0.35, c, a);
      }
    }
    for (let k = 0; k < 20; k++) {
      const x = -28 + 3 * k;
      for (const m of [-1, 1]) {
        const height =
          i === 1
            ? 3 + ((k * 7) % 5)
            : i === 3
              ? 5 + (k % 2) * 3
              : 4 + Math.cos(k);
        this.put(b, x, height / 2, 32 * m, 2.8, height, 3, tones[i]);
        this.put(
          g,
          x,
          height - 0.3,
          30.45 * m,
          i === 3 ? 0.28 : 2,
          0.17,
          0.22,
          c
        );
        if (i === 1)
          this.put(
            b,
            x,
            height + 0.5,
            32 * m,
            2.6,
            1.1,
            2.1,
            k % 2 ? 0x80452a : 0x9c8047,
            0.2 * Math.sin(k)
          );
        if (i === 3)
          this.put(
            g,
            x,
            height / 2,
            30.45 * m,
            0.1,
            height * 0.86,
            0.16,
            0x77cbff
          );
      }
    }
    if (i === 0 || i === 1)
      for (const sign of [-1, 1]) {
        this.put(b, sign * 14, 0.012, 0, 0.72, 0.016, 52, tones[i]);
        for (let k = 0; k < 24; k++)
          this.put(g, sign * 14, 0.025, k * 2 - 23, 0.4, 0.018, 0.12, c, -0.6);
      }
    if (i >= 2) {
      for (const rad of [8, 18, 27])
        this.put(r, 0, 0.035, 0, rad, 1, rad, i === 2 ? 0x306e92 : tones[i]);
      for (let j = 0; j < 32; j++) {
        const a = (Math.PI * j) / 16,
          x = Math.sin(a),
          z = Math.cos(a);
        this.put(g, x * 9, 0.045, z * 9, 0.14, 0.04, j % 4 ? 0.36 : 1.35, c, a);
        if (i === 4)
          this.put(b, x * 27, 0.25, z * 27, 3, 0.55, 0.48, tones[i], a);
      }
    }
    for (const q of [-1, 1])
      for (const sign of [-1, 1]) {
        const x = sign * 9,
          z = q * 8;
        for (let j = -2; j <= 2; j++) {
          this.put(
            b,
            x + j * 0.43,
            0.055,
            z,
            0.31,
            0.035,
            1.82,
            tones[i],
            0.33 * q
          );
          this.put(g, x + j * 0.43, 0.08, z, 0.16, 0.026, 0.43, c, 0.33 * q);
        }
      }
    this.staticCounts = [b.count, g.count, r.count];
  }
  draw(run: SurvivalRun, audio: AudioManager) {
    const w = run.session.arena.zone!;
    if (w !== this.world) this.bind(w);
    const s = run.session,
      i = w.i,
      c = accents[i],
      b = this.beams,
      g = this.glow,
      r = this.rings,
      t = s.time;
    [b.count, g.count, r.count] = this.staticCounts;
    this.pads.count = 0;
    const info: string[] = [];
    for (let k = 0; k < 32; k++) {
      const a = k * 2.39 + t * 0.1;
      const rad = 11 + Math.sin(k * 3.1) * 8;
      this.put(
        g,
        Math.cos(a) * rad,
        ((t * 0.55 + k * 0.31) % 5) + 0.12,
        Math.sin(a) * rad,
        0.026,
        i === 3 ? 0.16 : 0.038,
        0.026,
        c
      );
    }
    if (run.active && t > w.ambient && !run.paused) {
      w.ambient = t + 2.5;
      audio.ambience(
        i,
        Math.max(
          -1,
          Math.min(
            1,
            ((w.zones[0]?.center.x ?? 0) - s.player.body.position.x) / 16
          )
        )
      );
    }
    for (const z of w.zones) {
      if (z.state === 'DISABLED') continue;
      const { x, z: y } = z.center,
        rad = z.radius,
        active = z.state === 'ACTIVE',
        warning = z.state === 'WARNING';
      const color = warning
        ? 0xffae42
        : active
          ? z.damage || z.period < 0 || z.id === '이동 장벽'
            ? 0xff3948
            : z.sign === '척력'
              ? 0xf064ff
              : z.id === '냉각' || z.id === '저중력'
                ? 0x54dfff
                : c
          : 0x4c6170;
      this.put(r, x, 0.09, y, rad, 1, rad, color);
      if (active || warning)
        this.put(this.pads, x, 0.065, y, rad, 1, rad, color);
      if (warning) {
        const q = Math.min(1, z.timer / z.warn) * rad;
        this.put(r, x, 0.12, y, q, 1, q, 0xff6036);
        info.push('⚠ ' + z.label + ' ' + z.timer.toFixed(1) + 's');
      } else if (
        active &&
        (z.has(s.player.body.position) || z.damage || z.sign)
      )
        info.push(z.label);
      if (z.id === '운송 벨트') {
        for (let j = 0; j < 8; j++)
          this.put(
            b,
            x - 3.5 + ((j + t * 2) % 8),
            0.05,
            y,
            0.75,
            0.06,
            3.6,
            0x40545a
          );
      } else if (z.id === '압축기') {
        for (const a of [-1, 1])
          this.put(
            b,
            x + a * (active ? 1 : 4),
            0.65,
            y,
            0.48,
            1.35,
            4,
            0xff7946
          );
      } else if (z.id === '자석 크레인') {
        this.put(g, x, active ? 6 : 7, y, 2, 0.25, 2, active ? 0x46fff6 : c);
      } else if (z.id === '회전 발판') {
        this.put(b, 0, 0.04, 0, 7.35, 0.15, 7.35, 0x38384e, t * 0.35);
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + t * 0.35;
          this.put(
            g,
            Math.sin(a) * 3,
            0.137,
            Math.cos(a) * 3,
            0.28,
            0.04,
            1,
            c,
            a
          );
        }
      } else if (z.id === '방전' && active) {
        for (let k = 0; k < 6; k++)
          this.put(
            g,
            x + 2 * Math.sin(k + t * 8),
            2,
            y + 2 * Math.cos(k + t * 8),
            0.07,
            4,
            0.07,
            0x90efff
          );
      }
    }
    if (i === 2 || i === 3 || i === 4) {
      const dormant = i === 4 && run.chief?.e.alive === false;
      for (let j = 0; j < 3; j++) {
        const rad = i === 4 ? 3.56 + j * 0.28 : 11 + j * 0.23;
        this.put(
          r,
          0,
          0.169 + 0.025 * j,
          0,
          rad,
          1,
          rad,
          dormant ? 0x313642 : j === 1 ? c : tones[i]
        );
        for (let k = 0; k < 12; k++) {
          const a = k * 0.5236 + t * (j === 1 ? -0.56 : 0.29);
          this.put(
            g,
            Math.sin(a) * rad,
            0.22,
            Math.cos(a) * rad,
            0.56,
            0.055,
            0.13,
            dormant ? 0x233044 : c,
            a
          );
        }
      }
    }
    if (w.wall && w.wall.position.y > 0) this.put(b, 0, 1.5, -9, 7, 3, 0.65, c);
    let count = 0;
    for (const m of s.arena.metals)
      if (m.chargedUntil > t) {
        const p = m.body.position;
        count++;
        const radius = m.body.boundingRadius + 0.18;
        this.put(r, p.x, p.y, p.z, radius, 1, radius, 0xffed43);
      }
    if (count) info.push('ϟ 충전 ' + count);
    for (const m of [b, g, r, this.pads]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (t - this.last > 0.08 || this.last < 0) {
      this.last = t;
      const msg =
        info.join('　') ||
        w.objective + (run.defend ? ' ' + run.coreHp + '/300' : '') ||
        '구조물 파괴 ' + Math.floor(s.environment!.percent) + '%';
      set(
        'world-alert',
        msg
          ? icons[i] + ' ' + msg
          : run.settings.practice
            ? names[i] + ' · 자유 훈련'
            : ''
      );
    }
  }
}

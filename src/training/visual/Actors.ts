import * as T from 'three';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Enemy } from '../combat/Enemy.ts';
import { alloy, bevel } from './Foundry.ts';
const dark = 0x182332,
  silver = 0x96adbe,
  ceramic = 0xedf7fa,
  blue = 0x137e98,
  brass = 0xffaf3a,
  red = 0xff2922;
// Joint-local transforms are written directly into shared instance buffers.
export class Parts {
  shell = alloy(0xffffff, 0.63, 0.42);
  neon = new T.MeshBasicMaterial({ toneMapped: false });
  plate = new T.InstancedMesh(bevel, this.shell, 750);
  hub = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.5, 1, 12),
    this.shell,
    440
  );
  lamp = new T.InstancedMesh(new T.BoxGeometry(), this.neon, 510);
  loop = new T.InstancedMesh(
    new T.TorusGeometry(1, 0.075, 5, 28),
    this.neon,
    144
  );
  all = [this.plate, this.hub, this.lamp, this.loop];
  root = new T.Object3D();
  d = new T.Object3D();
  color = new T.Color();
  constructor(scene: T.Scene) {
    for (const m of this.all) {
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.castShadow = m.material === this.shell;
      m.receiveShadow = m.castShadow;
      scene.add(m);
    }
  }
  begin() {
    for (const m of this.all) m.count = 0;
  }
  end() {
    for (const m of this.all) {
      m.visible = !!m.count;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
    }
  }
  base(
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale = 1,
    pitch = 0,
    roll = 0
  ) {
    const r = this.root;
    r.position.set(x, y, z);
    r.scale.setScalar(scale);
    r.rotation.set(pitch, yaw, roll, 'YXZ');
    r.updateMatrix();
  }
  put(
    m: T.InstancedMesh,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    rx = 0,
    ry = 0,
    rz = 0,
    power = 1
  ) {
    if (m.count >= m.instanceMatrix.count) return;
    const a = this.d;
    a.position.set(x, y, z);
    a.scale.set(w, h, l);
    a.rotation.set(rx, ry, rz);
    a.updateMatrix();
    a.matrix.premultiply(this.root.matrix);
    m.setMatrixAt(m.count, a.matrix);
    m.setColorAt(m.count++, this.color.setHex(c).multiplyScalar(power));
  }
}
export class Actors extends Parts {
  cycle = 0;
  reach = 0;
  bend = 0;
  last = -1;
  draw(s: TrainingSession, dt: number, tier: number, reduced: boolean) {
    const { player: p, field: f, titan: a, shield, burst } = s,
      t = s.time,
      v = p.body.velocity,
      u = p.body.position,
      angle = Math.atan2(p.facing.x, p.facing.z);
    this.begin();
    if (t < this.last) {
      this.cycle = this.reach = this.bend = 0;
    }
    this.last = t;
    const win = s.run?.phase === 'VICTORY' || s.run?.phase === 'STAGE_CLEAR',
      lost = p.hp <= 0,
      flight = !p.grounded,
      heavy = f.chargingHeavy || burst.charging,
      attack = t - f.firedAt < 0.21 || a.charge > 0,
      assemble = a.active && !a.online,
      suit = p.armorScale > 1,
      active = f.pulling || shield.engaged || assemble,
      hurt =
        t - (s.combat?.damage.lastHurt ?? -1) < 0.17 || p.state === 'STAGGER',
      tone =
        f.lock > 0 || p.hp < 25
          ? 0xff552f
          : shield.ready || suit
            ? 0xffcf51
            : shield.engaged
              ? 0x58bcff
              : heavy
                ? 0xff702c
                : 0x29faff,
      power =
        (0.95 + f.energy / 90 + (active ? 1 : 0) + burst.level * 1.3) *
        (reduced ? 0.72 : 1),
      speed = Math.min(1, p.speed / 8),
      run = p.state === 'SPRINT',
      bounce = lost
        ? -0.38
        : p.state === 'LANDING'
          ? -0.19
          : hurt
            ? -0.1
            : 0.021 * Math.sin(t * 3.5);
    this.cycle += dt * Math.min(p.speed, 10) * 1.93;
    const stride = flight
      ? 0.58
      : Math.sin(this.cycle) * speed * (run ? 0.84 : 0.68);
    const turn = p.speed > 0.2 ? Math.atan2(v.x, v.z) : angle,
      back = Math.cos(turn - angle) < -0.36;
    const leg = turn + (back ? Math.PI : 0);
    this.bend = T.MathUtils.damp(
      this.bend,
      lost ? 0.62 : hurt ? -0.29 : p.fast ? 0.31 : heavy ? 0.2 : speed * 0.14,
      12,
      dt
    );
    this.reach = T.MathUtils.damp(
      this.reach,
      win
        ? 2.55
        : attack
          ? 1.58
          : heavy
            ? 0.84
            : active || p.route
              ? 1.18
              : flight
                ? 0.68
                : 0.13,
      17,
      dt
    );
    const { plate: B, hub: H, lamp: L, loop: R } = this,
      add = this.put.bind(this);
    this.base(u.x, u.y - 0.55, u.z, leg, p.armorScale);
    for (const side of [-1, 1]) {
      const x = side * 0.176,
        swing = side * stride * (back ? -1 : 1),
        lift = Math.max(0, Math.cos(this.cycle) * side) * speed * 0.15;
      add(
        B,
        dark,
        x,
        0.6 + bounce * 0.4,
        -swing * 0.16,
        0.28,
        0.37,
        0.3,
        swing
      );
      add(
        H,
        silver,
        x,
        0.417 + lift,
        -swing * 0.32,
        0.24,
        0.3,
        0.24,
        0,
        0,
        1.57
      );
      add(
        B,
        blue,
        x,
        0.29 + lift,
        -swing * 0.43,
        0.245,
        0.36,
        0.29,
        swing - 0.18
      );
      add(
        B,
        ceramic,
        x,
        0.353 + lift,
        0.122 - swing * 0.43,
        0.18,
        0.24,
        0.106,
        swing - 0.18
      );
      add(B, dark, x, 0.095 + lift, 0.054 - swing * 0.5, 0.285, 0.18, 0.435);
      add(
        L,
        tone,
        x,
        0.142 + lift,
        -0.17 - swing * 0.5,
        0.17,
        0.04,
        0.038,
        0,
        0,
        0,
        power
      );
    }
    this.base(
      u.x,
      u.y - 0.55 + (1 + bounce) * p.armorScale,
      u.z,
      angle,
      p.armorScale,
      this.bend
    );
    add(H, dark, 0, -0.112, 0, 0.49, 0.39, 0.49);
    add(B, dark, 0, 0.16, 0, 0.695, 0.48, 0.47);
    add(B, ceramic, 0, 0.65, -0.032, 0.478, 0.437, 0.491, -0.09);
    add(B, dark, 0, 0.64, 0.136, 0.505, 0.23, 0.27, -0.16);
    add(B, blue, 0, 0.85, -0.025, 0.18, 0.086, 0.39);
    add(H, dark, 0, 0.202, 0.25, 0.385, 0.128, 0.385, 1.57);
    add(R, tone, 0, 0.202, 0.324, 0.144, 0.144, 0.144, 0, 0, 0, power);
    add(L, 0xecffff, 0, 0.202, 0.33, 0.14, 0.14, 0.035, 0, 0, 0.79, power);
    add(B, dark, 0, 0.165, -0.31, 0.475, 0.575, 0.265);
    add(R, tone, 0, 0.2, -0.46, 0.149, 0.149, 0.149, 0, 0, 0, power);
    add(L, tone, 0, 0.2, -0.47, 0.113, 0.113, 0.044, 0, 0, -0.79, power);
    for (const q of [-1, 1]) {
      add(
        B,
        ceramic,
        q * 0.218,
        0.27,
        0.171,
        0.32,
        0.285,
        0.245,
        0.19,
        0,
        q * 0.28
      );
      add(
        L,
        tone,
        q * 0.102,
        0.661,
        0.278,
        0.202,
        0.055,
        0.036,
        0,
        0,
        q * 0.16,
        power
      );
      add(H, dark, q * 0.235, 0.64, -0.027, 0.215, 0.086, 0.215, 0, 0, 1.57);
      add(B, blue, q * 0.3, 0.186, -0.29, 0.17, 0.57, 0.235, -0.18);
      add(
        L,
        tone,
        q * 0.3,
        -0.093,
        -0.268,
        0.116,
        0.06 + speed * 0.202,
        0.13,
        -0.18,
        0,
        0,
        power
      );
      const aim = this.reach + q * stride * 0.62 * Math.max(0, 1 - this.reach),
        spread = shield.engaged ? 0.54 : assemble ? 0.83 : flight ? 0.31 : 0.08;
      const y = 0.27 - 0.398 * Math.cos(aim),
        z = 0.4 * Math.sin(aim),
        x = q * (0.493 + spread * 0.37);
      add(
        B,
        dark,
        q * 0.472,
        0.26 - 0.19 * Math.cos(aim),
        z * 0.5,
        0.214,
        0.4,
        0.24,
        -aim,
        0,
        q * spread
      );
      add(
        B,
        ceramic,
        q * 0.499,
        0.327,
        0,
        0.36,
        0.285,
        0.477,
        0,
        0,
        -q * 0.215
      );
      add(B, blue, q * 0.602, 0.33, 0, 0.18, 0.321, 0.365, 0, 0, -q * 0.215);
      add(H, silver, x, y, z, 0.193, 0.24, 0.193, 0, 0, 1.57);
      const fore = aim + (heavy ? 0.84 : 0.39),
        dy = -Math.cos(fore),
        dz = Math.sin(fore);
      add(B, blue, x, y + dy * 0.18, z + dz * 0.18, 0.257, 0.34, 0.27, -fore);
      add(B, dark, x, y + dy * 0.4, z + dz * 0.4, 0.219, 0.204, 0.206, -fore);
      add(
        R,
        tone,
        x,
        y + dy * 0.282,
        z + dz * 0.282,
        0.17,
        0.17,
        0.17,
        1.571 - fore,
        0,
        0,
        power
      );
      if (active || heavy)
        add(
          R,
          tone,
          x,
          y + dy * 0.45,
          z + dz * 0.45,
          0.214,
          0.214,
          0.214,
          1.571 - fore,
          0,
          0,
          power
        );
    }
    for (const e of s.combat?.enemies ?? [])
      if (e.alive && !e.ai) this.unit(e, t, tier, e.pos.distanceTo(u), reduced);
    this.end();
  }
  unit(e: Enemy, t: number, tier: number, distance: number, reduced: boolean) {
    const { plate: B, hub: H, lamp: L, loop: R } = this,
      add = this.put.bind(this),
      p = e.pos,
      r = e.spec.radius,
      k = e.kind,
      bulk = k === 'titan',
      guard = k === 'guard',
      scout = k === 'scout',
      rush = k === 'striker',
      drone = k === 'drone',
      turret = k === 'gunner',
      elite = !!e.traits.length,
      tell = e.state === 'TELEGRAPH',
      wind = tell ? 1 - e.timer / e.duration : 0,
      c = elite ? 0xffad37 : drone ? 0xff5a85 : red,
      coat = elite
        ? 0x975237
        : rush
          ? 0xcd4630
          : guard
            ? 0x546d84
            : bulk
              ? 0x956843
              : scout
                ? 0xbcb9b3
                : 0x677d9a,
      gait =
        Math.sin(t * (scout ? 19 : 9) + e.id) *
        Math.min(0.46, e.body.velocity.length() * 0.09),
      yaw = Math.atan2(e.facing.x, e.facing.z),
      detail = distance < (tier ? 19 : 12);
    this.base(
      p.x,
      p.y +
        (drone ? 0.1 * Math.sin(t * 4 + e.id) : 0) -
        r * (rush ? 0.25 * wind : 0),
      p.z,
      yaw,
      r,
      e.flash > 0 ? -0.24 : rush ? 0.5 * wind : 0,
      drone ? gait * 0.25 : 0
    );
    add(
      B,
      dark,
      0,
      0,
      0,
      scout ? 1.1 : 1.46,
      drone ? 0.58 : 1.18,
      scout ? 1.7 : 1.32
    );
    add(
      B,
      coat,
      0,
      drone ? 0.23 : 0.49,
      0,
      scout ? 0.82 : 1.34,
      0.35,
      1.17,
      scout ? 0.19 : 0
    );
    add(
      L,
      e.flash > 0 && !reduced ? 0xffffff : c,
      0,
      0.24,
      scout ? 0.88 : 0.69,
      drone ? 0.39 : 0.89,
      0.17,
      0.113,
      0,
      0,
      0,
      2 + wind
    );
    if (!detail) {
      if (guard && e.shield > 0) add(B, coat, 0, 0, 0.96, 2, 2, 0.36);
      return;
    }
    if (elite) {
      add(R, brass, 0, 0.98, 0, 0.69, 0.69, 0.69, 1.57);
      add(B, brass, 0, 0.71, 0, 0.31, 0.38, 0.7);
    }
    if (bulk && !e.armor)
      add(R, 0xffb32c, 0, 0, 0.73, 0.52, 0.52, 0.52, 0, 0, 0, 3);
    for (const q of [-1, 1]) {
      const step = gait * q;
      if (drone) {
        add(H, dark, q, 0, 0, 0.93, 0.33, 0.93);
        add(R, c, q, 0.19, 0, 0.39, 0.39, 0.39, 1.57);
        add(B, silver, q, 0.236, 0, 0.72, 0.069, 0.17, 0, t * 21 * q);
        add(L, c, q, -0.25, 0, 0.37, 0.32, 0.37);
        continue;
      }
      add(B, dark, q * 0.52, -0.59, step * 0.39, 0.39, 0.72, 0.53, -step);
      add(
        B,
        coat,
        q * 0.52,
        -0.81 + Math.max(0, step * 0.22),
        0.12 + step * 0.76,
        0.54,
        0.36,
        0.83
      );
      if (guard && e.shield > 0) {
        add(B, coat, q * 0.556, 0, 0.99, 1.1, 2, 0.37, 0, q * 0.18);
        for (let j = 0; j < 3; j++)
          add(
            B,
            e.shield < 40 ? 0x7c4531 : silver,
            q * 0.53,
            j * 0.6 - 0.6,
            1.2,
            0.92,
            0.48,
            0.11,
            0,
            q * 0.18
          );
        add(L, c, q * 0.52, 0.31, 1.32, 0.89, 0.078, 0.1);
      } else if (bulk) {
        if (e.armor > 0)
          add(B, coat, q * 0.36, 0.02, 0.73, 0.7, 1.43, 0.32, 0, 0, q * 0.16);
        add(H, silver, q, 0.28, 0, 0.74, 0.94, 0.74, 0, 0, 1.57);
        add(
          B,
          coat,
          q * 1.18,
          -0.21 + wind * 0.83,
          0.38 + wind,
          0.87,
          1.47,
          1,
          -wind * 1.31
        );
        add(L, c, q * 1.18, 0.21 + wind * 0.83, 0.92 + wind, 0.64, 0.11, 0.08);
      } else if (turret) {
        const aim = tell ? 0 : Math.sin(t * 2) * 0.22;
        add(H, dark, q * 0.89, 0.19, 0.48, 0.51, 1.79, 0.51, 1.57, aim);
        add(
          R,
          c,
          q * 0.89 + aim * 0.92,
          0.19,
          1.39,
          0.215,
          0.215,
          0.215,
          0,
          aim,
          0,
          1.5 + wind * 3
        );
      } else if (rush) {
        add(B, coat, q * 0.59, 0.02, 0.6, 0.71, 1.22, 0.72, 0, 0, q * 0.32);
        add(H, silver, q * 0.74, 0.43, -0.56, 0.56, 0.99, 0.56, 1.57);
        add(L, c, q * 0.74, 0.43, -1.12, 0.34, 0.34, 0.32 + wind);
      } else add(B, coat, q * 0.74, 0.1, -0.23, 0.24, 0.58, 1.35, 0, -q * 0.38);
      if (elite)
        add(
          B,
          silver,
          q * 0.84,
          0.69,
          -0.22,
          0.25,
          0.84,
          0.4,
          -0.4,
          0,
          -0.36 * q
        );
    }
  }
}

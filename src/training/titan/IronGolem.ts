import { Vec3 } from 'cannon-es';
import type { Enemy } from '../combat/Enemy.ts';
import type { Command } from '../PlayerController.ts';
import { distance, type TitanController } from './TitanController.ts';
type State =
  | 'FOLLOW'
  | 'SEARCH'
  | 'CHASE'
  | 'ATTACK'
  | 'DEFEND'
  | 'RETURN'
  | 'STAGGER'
  | 'DISASSEMBLE';
export class IronGolem {
  state: State = 'FOLLOW';
  focus?: Enemy;
  mark?: Enemy;
  next = 0;
  stumble = 0;
  walk = 0;
  foot = 0;
  w: TitanController;
  constructor(w: TitanController) {
    this.w = w;
  }
  intercept(from: Vec3, to: Vec3, power: number, limit: number) {
    const w = this.w;
    if (
      !w.t.online ||
      w.t.index !== 5 ||
      distance(w.center, from, from.addScaledVector(limit, to.vsub(from))) >
        1.07 * w.s.field.mods.guardian * (w.t.giant ? 1.32 : 1)
    )
      return false;
    w.t.wear(power * 1.25);
    this.stumble = w.s.time + 0.16;
    return true;
  }
  update(input: Command, dt: number) {
    const w = this.w,
      t = w.t,
      s = w.s,
      c = s.combat,
      pos = w.center,
      home = w.origin;
    const scale = t.giant ? 1.32 : 1,
      agility = s.field.mods.agility;
    if (t.state === 'ASSEMBLING') {
      pos.copy(w.clip(home, w.local(0, 0, 2.1, home), 0.9));
      pos.y = 1.26 * scale;
    } else {
      if (input.repel && c) {
        const point = new Vec3(input.aim.x, 1, input.aim.z);
        this.mark = c.enemies
          .filter((e) => e.alive && point.distanceTo(e.pos) < 3)
          .sort((a, b) => point.distanceTo(a.pos) - point.distanceTo(b.pos))[0];
        this.next = 0;
      }
      if (s.time >= this.next) {
        this.state = 'SEARCH';
        this.next = s.time + 0.18 / agility / scale;
        const score = (e: Enemy) =>
          pos.distanceTo(e.pos) - (e.kind === 'gunner' ? 2 : 0);
        this.focus = this.mark?.alive
          ? this.mark
          : c?.enemies
              .filter((e) => e.alive && score(e) < 13 * scale)
              .sort((a, b) => score(a) - score(b))[0];
      }
      const far = pos.distanceTo(home) > 14 * scale,
        enemy = !far && this.focus?.alive ? this.focus : undefined;
      const goal = enemy?.pos ?? home,
        delta = goal.vsub(pos);
      delta.y = 0;
      const d = delta.normalize();
      if (d > 0.1) w.dir.copy(delta);
      const near =
        enemy &&
        d < 2.5 * scale + enemy.spec.radius &&
        c!.nav.visible(pos, enemy.pos);
      this.state =
        this.stumble > s.time
          ? 'STAGGER'
          : far
            ? 'RETURN'
            : near
              ? 'ATTACK'
              : enemy
                ? enemy.pos.distanceTo(home) < 4
                  ? 'DEFEND'
                  : 'CHASE'
                : d < 2.6
                  ? 'DEFEND'
                  : 'FOLLOW';
      if (this.state === 'ATTACK' && s.time >= w.next && enemy) {
        w.root();
        w.strike(enemy, pos);
        w.next = s.time + t.data.interval;
        t.cue(t.plan.name, pos);
        t.wear(3);
      } else if (this.state !== 'STAGGER' && !near && d > (enemy ? 1 : 2.35)) {
        for (const offset of [0, 0.76, -0.76, 1.48, -1.48]) {
          const dest = w.local(
            0,
            0,
            4 * agility * scale * dt,
            pos,
            w.yaw + offset
          );
          if (c && !c.nav.free(dest.x, dest.z, 0.78 * scale)) continue;
          pos.copy(dest);
          this.walk += dt * 8;
          if (this.foot < s.time) {
            t.cue('footfall', pos);
            this.foot = s.time + 0.48;
          }
          break;
        }
        w.sweepLoose(pos, 1.2);
        if (
          s.time >= w.next &&
          enemy &&
          !c!.nav.visible(pos, enemy.pos) &&
          d < 4
        ) {
          w.root();
          w.clip(pos, w.local(0, 0, 2.5, pos), 0, 1.6);
          w.next = s.time + 1.2;
        }
      }
    }
    const stride = Math.sin(this.walk) * 0.36,
      punch =
        this.state === 'ATTACK'
          ? Math.max(0, 1 - (s.time - (w.next - t.data.interval)) * 3)
          : 0;
    const nodes = [
      [0, 0.72, 0, 0.89],
      [0, 1.71, 0, 0.56],
      [-0.93, 0.74, stride + punch * 1.4, 0.62],
      [0.93, 0.74, -stride, 0.62],
      [-0.43, -0.54, -stride, 0.69],
      [0.43, -0.54, stride, 0.69],
      [0, 0.63, -0.52, 0.6],
      [0, 0.71, 0.58, 0.59],
    ];
    t.parts.forEach((m, i) => {
      const [x, y, z, r] = nodes[i % 8];
      const layer = Math.floor(i / 8);
      w.pose(
        m,
        w.local(x * scale, y * scale, z * scale - layer * 0.8),
        r * scale
      );
    });
  }
}

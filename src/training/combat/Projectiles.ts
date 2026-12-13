import { RaycastResult, Vec3 } from 'cannon-es';
import { combatRules } from './EnemyConfig.ts';
import type { Enemy } from './Enemy.ts';
import type { DamageSystem } from './DamageSystem.ts';
export class Projectiles {
  pool = Array.from({ length: combatRules.projectiles }, () => ({
    life: 0,
    boss: false,
    pos: new Vec3(),
    v: new Vec3(),
    damage: 0,
  }));
  result = new RaycastResult();
  end = new Vec3();
  intercept?: (from: Vec3, to: Vec3, power: number, limit: number) => boolean;
  fire(e: Enemy) {
    const shot = this.pool.find((b) => b.life <= 0);
    if (!shot) return;
    shot.pos.copy(e.origin);
    shot.boss = e.boss;
    shot.v.copy(e.facing);
    shot.v.y = e.aimY;
    shot.v.normalize();
    shot.v.scale(combatRules.shotSpeed, shot.v);
    shot.damage = e.spec.damage;
    shot.life = e.kind === 'drone' ? e.spec.range / combatRules.shotSpeed : 1.7;
  }
  step(dt: number, damage: DamageSystem) {
    const s = damage.session;
    for (const b of this.pool) {
      if (b.life <= 0) continue;
      b.pos.addScaledVector(dt, b.v, this.end);
      this.result.reset();
      const hit = s.arena.physics.world.raycastClosest(
        b.pos,
        this.end,
        { collisionFilterMask: 7 },
        this.result
      );
      const limit = hit
        ? this.result.distance / Math.max(1e-7, b.pos.distanceTo(this.end))
        : 1;
      if (this.intercept?.(b.pos, this.end, b.damage, limit)) {
        b.life = 0;
        continue;
      }
      if (hit) {
        if (this.result.body === s.player.body)
          damage.hurt(b.damage, b.pos, 1.8);
        b.life = 0;
      } else {
        b.pos.copy(this.end);
        b.life -= dt;
      }
    }
  }
}

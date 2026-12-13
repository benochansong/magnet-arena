import { Vec3, RaycastResult, type Body } from 'cannon-es';
import { config } from '../GameConfig.ts';
import type { MetalObject } from '../MetalObject.ts';
import type { Credit, Enemy } from '../combat/Enemy.ts';
import type { BurstManager } from './BurstManager.ts';

export type Wave = {
  origin: Vec3;
  direction: Vec3;
  mode: number;
  radius: number;
  max: number;
  power: number;
  damage: number;
  limit: number;
  metals: number;
  credit: Credit;
  hit: Set<Body>;
  structures: Set<number>;
  captured?: Set<MetalObject>;
};
const ray = new RaycastResult();
export function blocked(manager: BurstManager, origin: Vec3, to: Vec3) {
  ray.reset();
  return manager.s.arena.physics.world.raycastClosest(
    origin,
    to,
    { collisionFilterMask: 4 },
    ray
  );
}
export function launch(
  manager: BurstManager,
  m: MetalObject,
  dir: Vec3,
  force: number,
  credit: Credit,
  scale = 1
) {
  const { s, rules } = manager;
  const b = m.body;
  const dv = Math.min(
    rules.maxImpulse / m.mass,
    force / (0.72 + Math.sqrt(m.mass) * 0.16)
  );
  const impulse = dir.scale(dv * m.mass);
  impulse.y += m.mass * Math.min(4, dv * 0.14);
  if (impulse.length() > rules.maxImpulse)
    impulse.scale(rules.maxImpulse / impulse.length(), impulse);
  b.wakeUp();
  b.applyImpulse(impulse);
  const cap = Math.min(config.topSpeed, rules.maxSpeed);
  if (b.velocity.length() > cap)
    b.velocity.scale(cap / b.velocity.length(), b.velocity);
  m.mode = credit.mode;
  m.airShot = credit.air;
  m.movingShot = credit.fast;
  m.counter = credit.counter;
  m.lastAttacker = 'player';
  m.enhanced = false;
  m.fallingUntil = 0;
  m.depth = credit.depth;
  m.root = credit.root;
  m.state = 'LAUNCHED';
  m.safeUntil = s.time + config.recovery;
  m.creditUntil = credit.until;
  m.power = scale;
}
function enemyImpulse(
  manager: BurstManager,
  w: Wave,
  e: Enemy,
  dir: Vec3,
  k: number
) {
  const { s, rules } = manager;
  const attenuation =
    (1 - e.spec.resistance * 0.87) / Math.max(1, Math.sqrt(e.spec.mass / 12));
  const speed = Math.min(rules.enemySpeed, w.power * k * attenuation * 0.83);
  const titan = e.kind === 'titan';
  const disrupt = titan
    ? w.credit.root?.full && speed > 0.95
    : speed >= (e.kind === 'striker' ? 5 : 3);
  const vulnerable = e.kind === 'drone' ? 1.45 : e.kind === 'scout' ? 1.15 : 1;
  const raw = w.damage * k * vulnerable;
  const brace = e.stability;
  const mass = w.mode === 4 ? 32 : w.mode === 1 ? 20 : 8;
  s.combat!.damage.hit(e, raw, dir, w.credit, mass);
  if (!e.alive) return;
  if (disrupt && brace <= 0 && e.state !== 'DISABLED') {
    e.enter('KNOCKBACK', titan ? 0.2 : 0.34);
    e.stability = titan ? 2 : 0.68;
    e.credit = w.credit;
  }
  e.body.applyImpulse(dir.scale(speed * e.spec.mass));
  const v = e.body.velocity;
  if (v.length() > rules.enemySpeed) v.scale(rules.enemySpeed / v.length(), v);
}
export function advanceWave(manager: BurstManager, w: Wave, dt: number) {
  const { s, rules } = manager,
    prev = w.radius;
  w.radius = Math.min(w.max, prev + dt * rules.propagation);
  const center = w.origin;
  const cone = Math.cos((rules.focusAngle * Math.PI) / 360);
  const dir = new Vec3();
  // Test crossings in both directions, using the moving centre of each body.
  function cross(b: Body) {
    if (w.hit.has(b)) return 0;
    const p = b.position,
      q = b.previousPosition;
    const dx = p.x - center.x,
      dz = p.z - center.z;
    if (Math.abs(dx) > w.radius + 0.5 || Math.abs(dz) > w.radius + 0.5)
      return 0;
    const d = Math.hypot(dx, dz),
      before = Math.hypot(q.x - center.x, q.z - center.z);
    if (
      (before > prev && d > w.radius) ||
      (prev > 0 && before < prev && d < w.radius)
    )
      return 0;
    w.hit.add(b);
    const u = Math.max(
      0,
      Math.min(1, (before - prev) / (before - prev - d + w.radius || 1))
    );
    const x = q.x + u * (p.x - q.x) - center.x,
      z = q.z + u * (p.z - q.z) - center.z;
    const distance = Math.hypot(x, z);
    if (distance > w.max + 1e-5) return 0;
    if (distance < 0.001) dir.copy(w.direction);
    else dir.set(x / distance, 0, z / distance);
    if (w.mode === 1) {
      if (dir.dot(w.direction) < cone) return 0;
      dir.copy(w.direction);
    }
    if (blocked(manager, center, p)) return 0;
    return 1 - (rules.falloff * distance) / w.max;
  }
  if (w.metals < w.limit)
    for (const m of s.arena.metals) {
      if (
        !m.magnetic ||
        m.slot >= 0 ||
        w.metals >= w.limit ||
        (w.captured && !w.captured.has(m))
      )
        continue;
      const k = cross(m.body);
      if (!k) continue;
      w.metals++;
      manager.moved++;
      if (w.metals === 1) manager.cue('scatter', center);
      launch(manager, m, dir, w.power * k, w.credit);
    }
  if (s.combat)
    for (const e of s.combat.enemies) {
      if (!e.alive) continue;
      const k = cross(e.body);
      if (k) enemyImpulse(manager, w, e, dir, k);
    }
  if (w.mode === 5 && s.combat) {
    const k = cross(s.player.body);
    if (k)
      s.combat.damage.hurt(
        w.damage * k * rules.playerFraction * rules.decay ** w.credit.depth,
        center,
        3
      );
  }
  if (manager.environment)
    for (const part of manager.environment.parts()) {
      if (
        !part.destructible ||
        part.durability <= 0 ||
        w.structures.has(part.id)
      )
        continue;
      const delta = part.center.vsub(center);
      delta.y = 0;
      const d = delta.normalize();
      if (d > w.radius || (w.mode === 1 && delta.dot(w.direction) < cone))
        continue;
      w.structures.add(part.id);
      const k = 1 - (rules.falloff * d) / w.max;
      manager.environment.impact({
        id: part.id,
        root: w.credit.root!.id,
        impulse: w.power * k,
        damage: w.damage * k,
        direction: delta,
        origin: center,
        credit: w.credit,
      });
    }
}

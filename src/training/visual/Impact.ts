import type { Cue } from '../CollisionSystem.ts';
export function weight(e: Cue) {
  if (
    e.type === 'break' ||
    e.type === 'perfect' ||
    e.type === 'overdrive' ||
    (e.type === 'titan' && ['slamWave', 'railImpact'].includes(e.label ?? ''))
  )
    return 3;
  if (
    e.type === 'structure' &&
    ['girderDrop', 'ARENA BREAKER', 'machineBreak'].includes(e.label ?? '')
  )
    return 3;
  const energy =
    Math.sqrt(e.mass ?? 1) * Math.min(42, e.speed ?? 0) +
    (e.amount ?? 0) * 0.85 +
    (e.type === 'critical' ? 29 : 0) +
    (e.radius ?? 0) * 6;
  return energy >= 135 ? 3 : energy >= 64 ? 2 : energy >= 21 ? 1 : 0;
}
export class ImpactClock {
  slow = 0;
  freeze = 0;
  slowLock = 0;
  stopLock = 0;
  strength = 1;
  motion = true;
  delta(dt: number, enabled = true) {
    this.slowLock = Math.max(0, this.slowLock - dt);
    this.stopLock = Math.max(0, this.stopLock - dt);
    if (!enabled) {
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
  reset() {
    this.slow = this.freeze = this.stopLock = this.slowLock = 0;
  }
  hit(e: Cue, armor = false) {
    const level = weight(e);
    if (
      !this.stopLock &&
      level >= 2 &&
      ['hit', 'critical', 'perfect', 'break', 'titan'].includes(e.type)
    ) {
      this.freeze =
        this.strength *
        (e.type === 'break' && e.boss
          ? 0.095
          : e.weapon
            ? 0.07
            : level === 3 || e.type === 'critical'
              ? 0.05
              : 0.03);
      this.stopLock = 0.43;
    }
    if (
      this.motion &&
      !this.slowLock &&
      ((e.type === 'destroy' && (e.mass ?? 0) >= 120) ||
        (e.boss && ['break', 'destroy'].includes(e.type)) ||
        (e.type === 'cascade' && (e.strength ?? 0) >= 4) ||
        (e.type === 'critical' && e.weapon) ||
        (e.type === 'titan' && armor && e.label === 'online') ||
        e.type === 'overdrive')
    ) {
      this.slow = e.type === 'destroy' && !e.boss ? 0.2 : 0.29;
      this.slowLock = 8.3;
    }
  }
}

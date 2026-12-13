import type { Body, ContactEquation } from 'cannon-es';
import type { ArenaManager, Target } from './ArenaManager.ts';
import { config } from './GameConfig.ts';
import type { MetalObject } from './MetalObject.ts';
import type { GuardCue } from './shield/ShieldConfig.ts';
import type { BurstCue } from './burst/BurstConfig.ts';
export interface Cue {
  type:
    | 'titan'
    | 'structure'
    | BurstCue
    | GuardCue
    | 'pull'
    | 'shot'
    | 'impact'
    | 'hit'
    | 'empty'
    | 'overheat'
    | 'tether'
    | 'boost'
    | 'jump'
    | 'land'
    | 'bump'
    | 'denied'
    | 'ready'
    | 'step'
    | 'run'
    | 'spawn'
    | 'charge'
    | 'rush'
    | 'bolt'
    | 'shield'
    | 'stomp'
    | 'slam'
    | 'drone'
    | 'scout'
    | 'wound'
    | 'break'
    | 'critical'
    | 'destroy'
    | 'combo'
    | 'win'
    | 'loss'
    | 'warning';
  x: number;
  y: number;
  z: number;
  speed?: number;
  dx?: number;
  dz?: number;
  radius?: number;
  boss?: boolean;
  weapon?: boolean;
  sourceMode?: number;
  lethal?: boolean;
  salvo?: number;
  guardShot?: boolean;
  amount?: number;
  label?: string;
  mass?: number;
  strength?: number;
}
export class CollisionSystem {
  score = 0;

  movingKills = 0;
  time = 0;
  events: Cue[] = [];
  last = new Map<string, number>();
  stats = { last: 0, total: 0, peak: 0, hits: 0, chains: 0 };
  metals = new Map<Body, MetalObject>();
  targets = new Map<Body, Target>();
  constructor(arena: ArenaManager) {
    for (const t of arena.targets) this.targets.set(t.body, t);
    for (const m of arena.metals) this.register(m);
  }
  register(m: MetalObject) {
    const { metals, targets } = this;
    metals.set(m.body, m);
    m.body.addEventListener(
      'collide',
      (e: { body: Body; contact: ContactEquation }) => {
        const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (speed < config.impactThreshold) return;
        const target = targets.get(e.body),
          other = metals.get(e.body);
        if (other && m.id > other.id) return;
        if (other) {
          const active = [m, other]
            .filter((x) => x.lastAttacker && x.creditUntil > this.time)
            .sort((a, b) => a.depth - b.depth);
          const source = active[0],
            dest = source === m ? other : m;
          if (
            source &&
            dest.magnetic &&
            dest.slot < 0 &&
            source.depth < (source.root?.rules.depth ?? 3) &&
            (!dest.lastAttacker || dest.depth > source.depth + 1)
          ) {
            dest.depth = source.depth + 1;
            dest.inherit(source);
            dest.power = source.power;
            dest.lastAttacker = 'player';
            dest.creditUntil = source.creditUntil;
            dest.safeUntil = this.time + config.recovery;
            dest.state = 'IMPACTED';
            dest.impactUntil = this.time + 0.09;
            this.stats.chains++;
          }
        }
        for (const item of other ? [m, other] : [m])
          if (item.state === 'LAUNCHED') {
            item.state = 'IMPACTED';
            item.impactUntil = this.time + 0.09;
          }
        if (
          target &&
          m.magnetic &&
          m.state !== 'DEPLOYING' &&
          m.state !== 'ORBITING'
        )
          this.hit(m, target, speed);
        else if (this.events.length < 24) {
          const p = m.body.position,
            c = e.contact,
            r = c.bi === m.body ? c.ri : c.rj,
            sign = c.bi === m.body ? 1 : -1;
          this.events.push({
            type: 'impact',
            x: p.x + r.x,
            y: p.y + r.y,
            z: p.z + r.z,
            dx: c.ni.x * sign,
            dz: c.ni.z * sign,
            speed,
            mass: m.mass,
          });
        }
      }
    );
  }
  hit(m: MetalObject, t: Target, speed: number) {
    const key = m.id + '-' + t.body.id;
    if (t.hp <= 0 || this.time - (this.last.get(key) ?? -10) < 0.28) return;
    this.last.set(key, this.time);
    const credited = m.lastAttacker && m.creditUntil > this.time;
    const gain = credited
      ? m.power * Math.pow(m.root?.rules.decay ?? 0.72, m.depth)
      : 1;
    const damage = Math.min(
      t.hp,
      180,
      Math.max(
        1,
        Math.round(
          (Math.sqrt(m.mass) * speed * config.damage * m.spec.damage * gain) /
            t.armor
        )
      )
    );
    t.hp -= damage;
    if (credited) {
      this.score += damage + (t.hp === 0 ? 100 : 0);
      if (t.hp === 0 && m.movingShot) {
        this.score += 50;
        this.movingKills++;
      }
      this.stats.last = damage;
      this.stats.total += damage;
      this.stats.peak = Math.max(damage, this.stats.peak);
      this.stats.hits++;
    }
    t.kick.copy(m.body.velocity);
    t.kick.y = 0;
    t.kick.scale(Math.min(0.4, m.mass / 180) / t.armor, t.kick);
    const p = t.body.position;
    this.events.push({
      type: 'hit',
      x: p.x,
      y: 2,
      z: p.z,
      amount: damage,
      mass: m.mass,
    });
    if (t.hp === 0) t.body.collisionFilterMask = 0;
  }
}

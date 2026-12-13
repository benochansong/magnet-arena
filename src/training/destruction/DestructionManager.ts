import { Body, RaycastResult, Vec3, type ContactEquation } from 'cannon-es';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Command } from '../PlayerController.ts';
import type { MetalObject } from '../MetalObject.ts';
import { config } from '../GameConfig.ts';
import type { StructurePort } from '../burst/BurstConfig.ts';
import type { Credit, Enemy } from '../combat/Enemy.ts';
import { DestructibleObject, type Part } from './DestructibleObject.ts';
import { limits as L, type Site } from './DestructionConfig.ts';

type Impact = {
  p: Part;
  damage: number;
  dir: Vec3;
  credit?: Credit;
  cause: string;
};
export class DestructionManager implements StructurePort {
  s: TrainingSession;
  structures: DestructibleObject[] = [];
  byBody = new Map<Body, Part>();
  pool = new Map<number, Part>();
  pending: Impact[] = [];
  recycled = new Set<number>();
  progress = 0;
  target?: Part;
  recent?: DestructibleObject;
  initial = 0;
  nextCheck = 0;
  stuck = 0;
  checkpoint = new Vec3();
  stats = {
    total: 0,
    destroyed: 0,
    collapsed: 0,
    torn: 0,
    generated: 0,
    recycledMass: 0,
    kills: 0,
    best: 0,
    hits: 0,
  };
  journal: {
    root?: number;
    owner: string;
    until: number;
    depth: number;
    cause: string;
    structure: number;
    destroyed: boolean;
  }[] = [];
  constructor(s: TrainingSession, sites: Site[]) {
    this.s = s;
    for (const site of sites) {
      const o = new DestructibleObject(
        site,
        this.structures.length,
        this.pool.size
      );
      this.structures.push(o);
      this.initial += o.remaining;
      for (const p of o.parts) {
        if (this.pool.size >= L.pool) throw Error('Structure pool exceeded');
        this.pool.set(p.id, p);
        const b = p.metal.body;
        this.byBody.set(b, p);
        s.arena.fixedParts.add(b);
        s.arena.physics.world.addBody(b);
        b.addEventListener('collide', this.contact);
      }
      if (site.design.anchor) {
        const a = s.arena.course.anchors;
        const y = Math.max(
          ...site.design.parts.map((p) => p.y + p.shape.size[1] / 2)
        );
        o.anchor = {
          id: a.length,
          kind: site.design.name,
          point: new Vec3(site.x, y, site.z),
          active: true,
          magnetic: true,
          destructible: true,
          maxRange: config.grapple.range,
          approach: null,
          stop: Math.max(
            2,
            Math.hypot(site.design.width, site.design.depth) / 2 + 0.8
          ),
        };
        a.push(o.anchor);
      }
    }
    this.stats.total = sites.length;
  }
  dispose() {
    for (const b of this.byBody.keys())
      b.removeEventListener('collide', this.contact);
    this.pending.length = 0;
  }
  parts() {
    return this.structures;
  }
  get percent() {
    return Math.min(
      100,
      (100 *
        (this.initial - this.structures.reduce((n, o) => n + o.remaining, 0))) /
        this.initial
    );
  }
  danger(pos: Vec3) {
    return this.structures.find(
      (o) =>
        o.warning &&
        Math.abs(o.center.x - pos.x) < o.site.design.width / 2 + 1.4 &&
        Math.abs(o.center.z - pos.z) < o.site.design.depth / 2 + 1.7
    );
  }
  cue(label: string, pos: Vec3, mass = 1, strength = 1) {
    if (this.s.collisions.events.length > 60 && mass < 20) return;
    const { x, y, z } = pos;
    this.s.collisions.events.push({
      type: 'structure',
      label,
      x,
      y,
      z,
      mass,
      strength,
    });
  }
  disableAnchor(id: number) {
    const a = this.s.arena.course.anchors[id];
    if (!a?.destructible) return;
    a.active = false;
    if (this.s.player.route?.anchor === a) this.s.player.stop();
  }
  invalidateRoutes() {
    const nav = this.s.combat?.nav;
    if (nav) nav.next = Math.min(nav.next, this.s.time + 0.1);
  }
  ray(from: Vec3, to: Vec3) {
    const r = new RaycastResult();
    this.s.arena.physics.world.raycastClosest(
      from,
      to,
      { collisionFilterMask: 4 },
      r
    );
    return r.body;
  }
  impact(e: Parameters<StructurePort['impact']>[0]) {
    const o = this.structures[e.id];
    if (!o?.durability) return;
    const hit = e.origin && this.ray(e.origin, o.center);
    const p = hit ? this.byBody.get(hit) : o.parts.find((p) => p.attached);
    if (!p || p.owner !== o) return;
    const damage =
      e.damage * (e.credit?.root?.full ? 3.7 : 2.15) + e.impulse * 0.65;
    this.pending.push({
      p,
      damage,
      dir: e.direction,
      credit: e.credit,
      cause: e.credit?.source ?? 'wave',
    });
  }
  contact = (e: { target: Body; body: Body; contact: ContactEquation }) => {
    const p = this.byBody.get(e.target)!,
      b = e.body,
      s = this.s;
    const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (speed < L.minSpeed) return;
    if (!p.attached) {
      const m = p.metal;
      if (m.slot >= 0) return;
      if (
        b === s.player.body &&
        m.fallingUntil > s.time &&
        m.body.velocity.y < -2 &&
        m.mass >= 5
      )
        s.combat?.damage.hurt(
          Math.min(26, Math.sqrt(m.mass) * speed * L.fallDamage),
          m.body.position,
          4
        );
      if (b.collisionFilterGroup === 4 && s.collisions.events.length < 26)
        this.cue(
          p.owner.site.kind === 'container'
            ? 'containerHit'
            : m.mass > 35
              ? 'girderDrop'
              : 'scrapDrop',
          m.body.position,
          m.mass,
          speed / 10
        );
      return;
    }
    const o = p.owner,
      m = s.collisions.metals.get(b),
      bot = s.combat?.damage.bots.get(b);
    if (
      !o.durability ||
      (!bot && (!m?.magnetic || m.slot >= 0)) ||
      (!m && bot?.state !== 'KNOCKBACK' && bot?.kind !== 'striker')
    )
      return;
    if (m?.sourceId === o.id && m.fallingUntil > s.time) return;
    const credit: Credit | undefined =
      m?.lastAttacker && m.creditUntil > s.time
        ? {
            root: m.root,
            source: 'metal',
            depth: m.depth,
            mode: m.mode,
            until: m.creditUntil,
            fast: m.movingShot,
            air: m.airShot,
            counter: m.counter,
          }
        : bot?.credit;
    if ((o.hits.get(b.id) ?? 0) > s.time) return;
    o.hits.set(b.id, s.time + 0.24);
    const dir = b.velocity.clone();
    dir.normalize();
    const damage =
      L.impact *
      Math.sqrt(b.mass) *
      speed *
      (credit ? (m?.power ?? 1) : 0.64) *
      (m?.spec.damage ?? 1);
    this.pending.push({
      p,
      damage,
      dir,
      credit,
      cause: bot ? 'knockback' : m?.sourceId !== undefined ? 'scrap' : 'metal',
    });
  };
  strike({ p, damage, credit, dir, cause }: Impact) {
    const o = p.owner,
      d = o.site.design,
      s = this.s,
      root = credit?.root,
      depth = credit?.depth ?? 0;
    if (
      !o.durability ||
      !p.attached ||
      (root && (root.until <= s.time || depth > root.rules.depth))
    )
      return;
    const loss =
      damage *
      d.resistance *
      (credit
        ? s.field.mods.structure *
          (credit.depth ? s.field.mods.chain : 1) *
          (credit.mode >= 20 ? s.field.mods.rampage : 1)
        : 1) *
      (o.stage === 'CRITICAL' ? 1.35 : 1) *
      (root?.rules.decay ?? 1) ** depth;
    o.durability = Math.max(0, o.durability - loss);
    p.strength -= loss;
    o.lastHit = s.time;
    this.recent = o;
    o.update();
    this.cue(
      d.material === 'electric' ? 'arc' : 'dent',
      p.metal.body.position,
      p.metal.spec.mass,
      Math.min(2, loss / 60)
    );
    this.journal.push({
      root: root?.id,
      owner: root?.owner ?? 'environment',
      until: credit?.until ?? s.time,
      depth,
      cause,
      structure: o.id,
      destroyed: !o.durability,
    });
    if (this.journal.length > 128) this.journal.shift();
    if (!o.durability) {
      if (credit && d.mass >= 36) s.evolution.collapse(s, o.id);
      for (const q of o.parts) this.schedule(q, credit, dir);
      if (credit && root) {
        this.stats.best = Math.max(this.stats.best, depth);
        s.burst.chain.impact(credit, o.center);
      }
      this.cue(
        depth ? 'CHAIN DESTRUCTION' : 'STRUCTURE BREAK',
        o.center,
        d.mass
      );
    } else if (p.strength <= 0 && (d.kind === 'D' || o.ratio <= L.damaged)) {
      this.schedule(p, credit, dir);
      this.supports(o, credit, dir);
    }
  }
  schedule(p: Part, credit: Credit | undefined, dir: Vec3) {
    if (!p.attached || Number.isFinite(p.due)) return;
    const o = p.owner,
      d = o.site.design;
    if (o.anchor) this.disableAnchor(o.anchor.id);
    if (d.warning && !o.warning) {
      o.warnedAt = this.s.time;
      this.cue('collapseWarning', o.center, d.mass);
    }
    p.due = this.s.time + d.warning + (d.warning ? L.stepDelay * p.index : 0);
    p.credit = credit;
    p.dir.copy(dir);
  }
  supports(o: DestructibleObject, credit: Credit | undefined, dir: Vec3) {
    // Definitions are topologically ordered. Each listed joint is load-bearing.
    for (const p of o.parts)
      if (
        p.parents.some(
          (i) => !o.parts[i].attached || Number.isFinite(o.parts[i].due)
        )
      )
        this.schedule(p, credit, dir);
    if (o.parts.every((p) => !p.attached || Number.isFinite(p.due)))
      o.durability = 0;
    o.update();
  }
  registerScrap(m: MetalObject) {
    const s = this.s;
    s.arena.metals.push(m);
    s.collisions.register(m);
    s.combat!.damage.debris.version++;
  }
  release(p: Part, torn = false) {
    if (!p.attached) return;
    const s = this.s,
      m = p.metal,
      b = m.body,
      o = p.owner,
      d = o.site.design;
    p.attached = false;
    if (this.target === p) {
      this.target = undefined;
      this.progress = 0;
    }
    if (o.anchor) this.disableAnchor(o.anchor.id);
    s.arena.fixedParts.delete(b);
    s.combat!.nav.mark(b, false);
    this.invalidateRoutes();
    b.type = Body.DYNAMIC;
    b.mass = m.spec.mass;
    b.collisionFilterGroup = 1;
    b.updateMassProperties();
    b.aabbNeedsUpdate = true;
    b.wakeUp();
    o.remaining -= m.mass;
    o.durability = Math.min(o.durability, (d.hp * o.remaining) / d.mass);
    this.registerScrap(m);
    this.stats.generated++;
    if (torn) {
      this.stats.torn++;
      s.field.take(m);
      this.cue('METAL TEARING', b.position, m.mass);
      this.supports(o, undefined, new Vec3());
    } else {
      m.state = 'RECOVERING';
      m.safeUntil = s.time + config.recovery;
      m.fallingUntil = s.time + 2;
      const c = p.credit;
      if (c?.root && c.until > s.time && c.depth < c.root.rules.depth) {
        m.lastAttacker = 'player';
        m.root = c.root;
        m.creditUntil = c.until;
        m.depth = c.depth + 1;
        m.mode = c.mode;
      }
      const sign = p.index % 2 ? 1 : -1;
      const push =
        (d.warning ? 1.3 : 5) *
        (c?.root?.rules.impulseDecay ?? 1) ** (c?.depth ?? 0);
      b.velocity.set(
        p.dir.x * push + sign * 0.42,
        d.warning ? 0 : 1.8,
        p.dir.z * push + sign * 0.65
      );
      b.angularVelocity.set(sign * 1.4, 0.32, sign * 0.7);
      const spec = d.parts[p.index];
      if (d.warning && !p.parents.length) {
        // Kick a failed support out from under the load before the cross-beam drops.
        b.velocity.x = spec.x === 0 ? sign * 2.6 : Math.sign(spec.x) * 4;
        b.angularVelocity.z = -Math.sign(b.velocity.x) * 2.1;
      }
      if (d.warning && p.parents.length) b.velocity.z *= 0.3;
      this.cue(
        d.kind === 'D'
          ? 'joint'
          : o.site.kind === 'door'
            ? 'doorBreak'
            : d.material === 'electric'
              ? 'machineBreak'
              : 'fracture',
        b.position,
        m.mass
      );
    }
    o.update();
    if (!o.remaining) {
      this.stats.destroyed++;
      if (d.warning) this.stats.collapsed++;
      this.cue(
        this.stats.destroyed === this.stats.total
          ? 'TOTAL DESTRUCTION'
          : d.warning
            ? 'ARENA BREAKER'
            : 'fracture',
        o.center,
        d.mass
      );
    }
    if (import.meta.env?.DEV && !this.audit())
      console.warn('Environment mass or identity mismatch', o.id);
  }
  audit() {
    const metals = this.s.arena.metals;
    return (
      new Set(metals.map((m) => m.id)).size === metals.length &&
      this.structures.every((o) => {
        const sum = o.parts.reduce(
          (n, p) => n + (p.attached ? 0 : p.metal.mass),
          0
        );
        return (
          o.remaining >= 0 &&
          o.remaining + sum === o.site.design.mass &&
          o.parts.every(
            (p) =>
              p.attached === this.s.arena.fixedParts.has(p.metal.body) &&
              p.attached !== metals.includes(p.metal)
          )
        );
      })
    );
  }
  recycle(m: MetalObject) {
    if (m.sourceId === undefined || this.recycled.has(m.id)) return;
    this.recycled.add(m.id);
    this.stats.recycledMass += m.mass;
    this.s.titan.combos.recycle(m.mass);
  }
  reward(m: MetalObject, e: Enemy, c: Credit) {
    const s = this.s,
      fall = m.fallingUntil > s.time;
    this.stats.hits++;
    if (!e.alive) this.stats.kills++;
    this.stats.best = Math.max(this.stats.best, c.depth);
    s.collisions.score += (fall ? 35 : 15) + (e.alive ? 0 : 50);
    this.cue(
      fall
        ? 'COLLAPSE STRIKE'
        : this.recycled.has(m.id)
          ? 'DEBRIS ATTACK'
          : 'ENVIRONMENTAL HIT',
      e.pos,
      m.mass
    );
  }
  reason(p: Part) {
    const o = p.owner,
      m = p.metal,
      s = this.s,
      f = s.field,
      j = o.site.design.parts[p.index].joint;
    if (!p.attached || Number.isFinite(p.due)) return '분리 중';
    if (j === 'fixed') return '고정 결합';
    if (j === 'damaged' && o.stage === 'INTACT') return '손상 필요';
    if (s.shield.engaged) return '방어막 사용 중';
    if (f.pullMode !== 1) return 'G · 정밀 필요';
    if (f.lock > 0) return '과부하';
    if (m.spec.mass > f.limit) return '출력 부족';
    if (f.held.length >= f.mods.slots || m.spec.mass + f.mass > f.capacity)
      return '용량 부족';
    if (f.energy < L.tearCost * f.mods.tear * config.step) return '에너지 부족';
    const a = s.player.body.position;
    if (a.distanceTo(m.body.position) > L.tearRange) return '10 m 밖';
    const b = this.ray(a.vadd(new Vec3(0, 0.55, 0)), m.body.position);
    if (b && b !== m.body) return '장애물';
    return '';
  }
  resetAim(input: Command) {
    if (
      this.target?.id !== input.part ||
      !input.pull ||
      input.cycle ||
      input.shield ||
      input.right ||
      this.s.field.lock ||
      this.s.shield.engaged
    ) {
      this.progress = 0;
      this.target = undefined;
    }
  }
  tear(input: Command, dt: number) {
    const p = this.pool.get(input.part ?? -1),
      s = this.s,
      f = s.field;
    if (!p || !p.attached || f.pullMode !== 1 || s.shield.engaged) return false;
    if (this.reason(p) || !f.spend(L.tearCost * f.mods.tear * dt, 2 * dt)) {
      this.progress = 0;
      return true;
    }
    const m = p.metal,
      d = m.body.position.distanceTo(s.player.body.position);
    this.target = p;
    const duration =
      (m.spec.mass >= 36 ? L.heavyTime : L.tearTime) *
      p.owner.site.design.strength *
      f.mods.tear *
      (0.65 + 0.35 * p.owner.ratio) *
      (0.88 + d * 0.02) *
      (0.94 + (0.16 * m.spec.mass) / f.limit);
    if (
      !this.progress ||
      Math.floor(this.progress * 4) !==
        Math.floor((this.progress + dt / duration) * 4)
    )
      this.cue('grind', m.body.position, m.spec.mass, this.progress + 0.4);
    this.progress += dt / duration;
    if (this.progress >= 1) {
      this.release(p, true);
      f.spend(0, L.heat);
      this.target = undefined;
      this.progress = 0;
    }
    return true;
  }
  step(input: Command) {
    const s = this.s;
    if (this.pending.length)
      for (const impact of this.pending.splice(0, L.hits)) this.strike(impact);
    let left = L.releases;
    for (const p of this.pool.values())
      if (p.attached && p.due <= s.time) {
        this.release(p);
        if (!--left) break;
      }
    if (s.time >= this.nextCheck) {
      this.nextCheck = s.time + 0.25;
      const pos = s.player.body.position;
      if (
        (input.mx || input.mz) &&
        pos.distanceTo(this.checkpoint) < 0.08 &&
        s.arena.metals.some(
          (m) =>
            m.sourceId !== undefined &&
            m.slot < 0 &&
            m.body.position.distanceTo(pos) < m.body.boundingRadius + 1
        )
      )
        this.stuck++;
      else this.stuck = 0;
      if (this.stuck >= 6) {
        for (let i = 0; i < 48; i++) {
          const r = 1.6 + 0.08 * i,
            x = pos.x + Math.sin(i * 2.4) * r,
            z = pos.z + Math.cos(i * 2.4) * r;
          if (
            !s.combat!.nav.free(x, z, 0.78) ||
            s.arena.metals.some(
              (m) =>
                Math.hypot(x - m.body.position.x, z - m.body.position.z) <
                m.body.boundingRadius + 0.65
            )
          )
            continue;
          if (this.ray(pos, new Vec3(x, 0.65, z))) continue;
          pos.set(x, 0.65, z);
          s.player.stop();
          s.player.body.aabbNeedsUpdate = true;
          break;
        }
        this.stuck = 0;
      }
      this.checkpoint.copy(pos);
      if (s.arena.metals.length > L.active)
        for (const m of s.arena.metals)
          if (
            m.sourceId !== undefined &&
            m.slot < 0 &&
            !m.lastAttacker &&
            m.mass <= 10 &&
            m.state === 'IDLE' &&
            m.speed < L.sleepSpeed &&
            m.body.position.y < 0.4 &&
            m.body.angularVelocity.length() < 0.45
          )
            m.body.sleep();
    }
  }
}

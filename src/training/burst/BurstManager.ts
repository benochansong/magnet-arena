import { Vec3 } from 'cannon-es';
import type { Command } from '../PlayerController.ts';
import type { TrainingSession } from '../TrainingSession.ts';
import type { Credit } from '../combat/Enemy.ts';
import { config } from '../GameConfig.ts';
import {
  tuning,
  profiles,
  burstLabels,
  type BurstRules,
  type BurstCue,
  type StructurePort,
} from './BurstConfig.ts';
import { Vortex } from './Vortex.ts';
import { advanceWave, launch, type Wave } from './Shockwave.ts';
import { ChainReaction } from './ChainReaction.ts';
export class BurstManager {
  s: TrainingSession;
  rules: BurstRules;
  chain: ChainReaction;
  environment?: StructurePort;
  mode = 0;
  cooldown = 0;
  charging = false;
  elapsed = 0;
  level = 0;
  casts = 0;
  moved = 0;
  lastMode = -1;
  lastPerfect = false;
  waves: Wave[] = [];
  vortex?: Vortex;
  target = new Vec3();
  constructor(s: TrainingSession, upgrades?: Partial<BurstRules>) {
    this.s = s;
    this.rules = { ...tuning, ...upgrades };
    this.chain = new ChainReaction(this);
  }
  get eligible() {
    const h = this.s.shield;
    return (
      h.formed && this.s.field.held.filter((m) => h.protects(m)).length >= 2
    );
  }
  get perfect() {
    return this.s.shield.ready && this.s.shield.perfectCharge;
  }
  profile(mode = this.mode, q = this.level) {
    const a = profiles[mode],
      b = profiles[4],
      r = this.rules;
    const k = mode === 0 ? q : 0;
    const mix = (x: number, y: number) => x + (y - x) * k;
    return {
      name: k === 1 ? b.name : a.name,
      radius:
        mix(a.radius, b.radius) * (mode === 1 ? r.focusScale : r.radiusScale),
      damage:
        mix(a.damage, b.damage) *
        r.damageScale *
        (this.s.player.grounded ? 1 : 1 + this.s.field.mods.airBurst) *
        (mode === 3 ? r.shieldScale : 1),
      force: mix(a.force, b.force),
      cost: mix(a.cost, b.cost) * r.costScale,
      heat: mix(a.heat, b.heat) * r.heatScale,
      cd: mix(a.cd, b.cd) * r.cooldownScale,
      limit: Math.round(mix(a.limit, b.limit)),
    };
  }
  cue(type: BurstCue, p: Vec3, strength = 1, label = burstLabels[type]) {
    this.s.collisions.events.push({
      type,
      x: p.x,
      y: p.y,
      z: p.z,
      strength,
      label,
    });
  }
  cancel() {
    this.charging = false;
    this.elapsed = this.level = 0;
  }
  clear() {
    this.cancel();
    this.waves = [];
    this.chain.pending = [];
    this.vortex = undefined;
  }
  emit(
    origin: Vec3,
    max: number,
    damage: number,
    power: number,
    limit: number,
    credit: Credit,
    mode: number
  ) {
    const p = this.s.player,
      perfect = mode !== 5 && credit.root?.perfect;
    const w: Wave = {
      origin: origin.clone(),
      direction: new Vec3(p.facing.x, 0, p.facing.z),
      mode,
      max,
      radius: 0,
      power:
        power *
        (perfect ? this.rules.perfectForce : 1) *
        this.rules.impulseDecay ** credit.depth,
      damage: damage * (perfect ? this.rules.perfectDamage : 1),
      limit,
      metals: 0,
      credit,
      hit: new Set(),
      structures: new Set(),
    };
    this.waves.push(w);
    return w;
  }
  discharge(w: Wave) {
    const { field: f, shield: h } = this.s;
    const parts = f.held.filter((m) => h.protects(m));
    h.stop();
    for (const m of parts) {
      const dir = m.body.position.vsub(w.origin);
      dir.y = 0;
      dir.normalize();
      if (h.mode === 2) dir.set(dir.x + dir.z * 0.94, 0, dir.z - dir.x * 0.94);
      if (h.mode === 3) dir.vadd(w.direction, dir);
      dir.normalize();
      launch(
        this,
        m,
        dir,
        w.power * (h.mode === 2 ? 1.35 : 1),
        w.credit,
        h.mode === 1 ? 1.55 : h.mode === 3 ? 1.3 : 1.1
      );
      w.hit.add(m.body);
      w.metals++;
      this.moved++;
    }
    w.limit = w.metals;
  }
  cast() {
    const { s, mode, rules } = this,
      { field: f, player: p, shield: h } = s,
      spec = this.profile();
    const origin = p.body.position.clone();
    if (
      this.cooldown > 0 ||
      f.lock > 0 ||
      p.hp <= 0 ||
      f.heat >= config.heatMax
    )
      return;
    if (mode === 3 && !this.eligible) {
      this.cue('invalid', origin);
      return;
    }
    if (!f.spend(spec.cost, spec.heat)) {
      f.warn(p, s.collisions);
      return;
    }
    const full = this.level >= 1,
      perfect = this.perfect && h.consume();
    const root = this.chain.root(perfect, full);
    this.lastMode = full ? 4 : mode;
    this.lastPerfect = perfect;
    const credit: Credit = {
      root,
      until: root.until,
      depth: 0,
      mode: 9 + this.lastMode,
      counter: perfect,
      fast: p.fast,
      air: !p.grounded,
      source: 'wave',
    };
    if (full && s.field.mods.apocalypse)
      s.evolution.pending = {
        at: s.time + 0.42,
        origin: origin.clone(),
        credit,
        radius: spec.radius * 0.85,
        damage: spec.damage * 0.45,
      };
    this.cooldown = spec.cd;
    this.casts++;
    if (mode === 2)
      this.vortex = new Vortex(this, this.target.clone(), credit, spec.radius);
    else {
      const w = this.emit(
        origin,
        spec.radius,
        spec.damage,
        spec.force,
        spec.limit,
        credit,
        this.lastMode
      );
      if (mode === 3) this.discharge(w);
    }
    const cue = (
      ['pulse', 'cone', 'vortex', 'discharge', 'overdrive'] as const
    )[this.lastMode];
    this.cue(cue, mode === 2 ? this.target : origin, 1 + this.level);
    if (perfect) this.cue('perfectBurst', origin);
    if (f.heat >= config.heatMax) f.trip(p, s.collisions);
  }
  input(input: Command, dt: number) {
    const { s, rules: r } = this,
      { field: f, player: p } = s;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.cooldown < 1e-7) this.cooldown = 0;
    if ((input.burstMode || input.pickBurst !== undefined) && !this.charging)
      this.mode = input.pickBurst ?? (this.mode + 1) % 4;
    const origin = p.body.position;
    if (this.mode === 2) {
      const dx = input.aim.x - origin.x,
        dz = input.aim.z - origin.z;
      const k = Math.min(1, r.vortexRange / Math.max(0.01, Math.hypot(dx, dz)));
      const bound = (n: number) => Math.max(-29, Math.min(29, n));
      this.target.set(bound(origin.x + k * dx), 1, bound(origin.z + k * dz));
    }
    if (p.hp <= 0 || p.state === 'STAGGER' || f.lock > 0 || this.cooldown > 0) {
      this.cancel();
      return;
    }
    if (input.burstStart && !this.charging) {
      this.charging = true;
      if (!this.mode) this.cue('burstCharge', origin);
    }
    if (!this.charging) return;
    if (!this.mode) {
      this.elapsed = Math.min(r.chargeTime, this.elapsed + dt);
      const max = Math.max(
        0,
        Math.min(
          1,
          (f.energy / r.costScale - profiles[0].cost) /
            (profiles[4].cost - profiles[0].cost)
        )
      );
      const previous = this.level;
      this.level = Math.min(
        max,
        Math.max(0, (this.elapsed - 0.18) / Math.max(0.01, r.chargeTime - 0.18))
      );
      if (this.level > 0.999999) this.level = 1;
      if (this.level === 1 && previous < 1) this.cue('full', origin);
    }
    if (input.burstEnd) {
      this.cast();
      this.cancel();
    }
  }
  step(input: Command, dt: number) {
    this.input(input, dt);
    this.chain.tick();
    this.vortex?.tick(this, dt);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      advanceWave(this, w, dt);
      if (w.radius >= w.max) this.waves.splice(i, 1);
    }
  }
}

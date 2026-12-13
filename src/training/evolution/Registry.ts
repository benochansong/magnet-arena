import { cards, combos, families, type Levels } from './Database.ts';
import { config } from '../GameConfig.ts';
import { defaults } from '../shield/ShieldConfig.ts';
import { tuning as burst } from '../burst/BurstConfig.ts';
import type { TrainingSession } from '../TrainingSession.ts';

export function calculate(levels: Levels) {
  const l = Object.fromEntries(
    cards.map((c) => [
      c.id,
      Math.min(c.max, Math.max(0, Math.trunc(levels[c.id] || 0))),
    ])
  ) as Required<Levels>;
  const distinct = families.map(
    (_, i) => cards.filter((c) => i === c.family && l[c.id]).length
  );
  const focus = distinct.map((n) => Math.floor(n / 2));
  const bonus = focus.map((n) => n * 0.04);
  const links = combos.filter((c) => c.needs.every((id) => l[id]));
  const syn = (name: string) => (links.some((c) => c.id === name) ? 0.15 : 0);
  const sustain = syn('MAGNETIC SUSTAIN'),
    command = syn('TITAN COMMAND');
  return Object.freeze({
    l,
    distinct,
    focus,
    links,
    force: Math.min(3, 1 + l.force * 0.15 + bonus[0]),
    range: config.range * (1 + l.range * 0.1),
    capacity: Math.min(360, config.capacity * (1 + l.capacity * 0.2)),
    launch: Math.min(2, 1 + l.launch * 0.15),
    slots: Math.min(16, config.slots + l.slots * 2),
    sovereign: l.sovereign ? 150 : config.maxMass,
    grace: config.grace * (1 + bonus[0]),
    artillery: syn('MAGNETIC ARTILLERY'),
    burst: 1 + l.burst * 0.15 + bonus[1],
    radius: Math.min(2, 1 + l.radius * 0.1),
    charge: burst.chargeTime * Math.max(0.35, 1 - l.charge * 0.2),
    vortex: 1 + l.vortex * 0.2,
    depth: Math.min(10, burst.depth + l.depth * 2),
    apocalypse: l.apocalypse,
    storm: syn('PERFECT STORM'),
    airBurst: syn('AERIAL DESTRUCTION'),
    chargeCost: 1 - syn('CORE OVERDRIVE'),
    armor: 1 + l.armor * 0.15 + bonus[2],
    upkeep: Math.max(0.4, 1 - l.upkeep * 0.1 - sustain),
    form: defaults.form * (1 - l.form * 0.2),
    perfect: defaults.perfect + l.perfect * 0.08,
    counter: 1 + l.counter * 0.2,
    fortress: l.fortress,
    cyclone: syn('IRON CYCLONE'),
    stability: 1 + syn('MOBILE FORTRESS'),
    speed: Math.min(1.6, 1 + l.speed * 0.08 + bonus[3]),
    accel: 1 + l.accel * 0.15,
    grapple: config.grapple.range * (1 + l.grapple * 0.2),
    dash: config.dash.charges + l.dash,
    aerial: 1 + l.aerial * 0.2,
    lightning: l.lightning,
    titan: 1 + l.titan * 0.12 + bonus[4],
    durability: 1 + l.durability * 0.15,
    build: Math.max(0.35, 1 - l.build * 0.25),
    lifetime: 1 + l.lifetime * 0.25,
    rebirth: 1 + l.rebirth * 0.2 + syn('TITAN REBIRTH'),
    awakening: l.awakening,
    golem: 1 + l.golem * 0.15 + bonus[5] + command,
    golemHP: 1 + l.golemHP * 0.2 + command,
    agility: 1 + l.agility * 0.15,
    drain: Math.max(0.4, (1 - l.drain * 0.2) * (1 - sustain)),
    guardian: 1 + l.guardian * 0.15 + syn('GUARDIAN FORCE'),
    giant: l.giant,
    sustain,
    energy: config.energy + l.energy * 15,
    hp: config.hp + l.hp * 10,
    regen: config.regen * Math.min(3, 1 + l.regen * 0.2 + bonus[6]),
    heat: Math.max(0.25, 1 - l.heat * 0.15),
    emergency: l.emergency * 15,
    infinite: l.infinite,
    structure: 1 + l.structure * 0.2 + bonus[7],
    tear: 1 - l.tear * 0.15,
    scrap: 1 + l.scrap * 0.2,
    collapse: 1 + l.collapse * 0.2,
    recycle: 1 - l.recycle * 0.2,
    dominion: l.dominion,
    chain: 1 + syn('CHAIN DISASTER'),
    rampage: 1 + syn('METAL RAMPAGE'),
  });
}
export type Modifiers = ReturnType<typeof calculate>;
export const base = calculate({});
export function apply(s: TrainingSession, m: Modifiers) {
  const old = s.field.mods;
  if (s.titan.active)
    s.titan.maxHp *=
      (m.durability / old.durability) *
      (s.titan.index === 5 ? m.golemHP / old.golemHP : 1);
  s.player.hp = Math.min(m.hp, s.player.hp + Math.max(0, m.hp - old.hp));
  s.player.charges = Math.min(
    m.dash,
    s.player.charges + Math.max(0, m.dash - old.dash)
  );
  s.field.energy = Math.min(
    m.energy,
    s.field.energy + Math.max(0, m.energy - old.energy)
  );
  s.player.mods = s.field.mods = m;
  for (const a of s.arena.course.anchors) a.maxRange = m.grapple;
  Object.assign(s.shield.rules, {
    slots: m.slots,
    capacity: m.capacity,
    upkeep: m.upkeep,
    form: m.form,
    refill: (defaults.refill * m.form) / defaults.form,
    perfect: m.perfect,
    counterDamage: defaults.counterDamage * m.counter,
  });
  Object.assign(s.burst.rules, {
    radiusScale: m.radius,
    focusScale: m.radius,
    damageScale: m.burst,
    chargeTime: m.charge,
    vortexTime: burst.vortexTime * m.vortex,
    depth: m.depth,
    perfectDamage: burst.perfectDamage * (1 + m.storm),
    costScale: m.chargeCost,
    coreScale: m.chain,
  });
  Object.assign(s.titan.rules, {
    slots: m.slots,
    capacity: m.capacity,
    assemblyTime: m.build,
    durability: m.durability,
    lifetime: m.lifetime,
    golemHP: m.golemHP,
    interval: Math.max(0.35, 1 - m.focus[4] * 0.035),
  });
}

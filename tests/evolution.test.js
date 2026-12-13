import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { Evolution, seeded } from '../src/training/evolution/Evolution.ts';
import {
  cards,
  combos,
  lookup,
  families,
  weights,
} from '../src/training/evolution/Database.ts';
import { base, apply, calculate } from '../src/training/evolution/Registry.ts';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
import { Records } from '../src/training/progression/Records.ts';
import { TrainingSession } from '../src/training/TrainingSession.ts';
const idle = { mx: 0, mz: 0, pull: false, aim: { x: 0, y: 1, z: -8 } };
function tick(s, n = 1, cmd = {}) {
  for (let i = 0; i < n; i++) s.step({ ...idle, ...cmd });
}
function fresh(test = 53) {
  return new SurvivalRun({ level: 'normal', mode: 'campaign', test, start: 1 });
}
function unlock(g) {
  g.unlocks = new Set(cards.map((c) => c.id));
}
test('48 unique cards, rarity, family gating, level cap and all 12 pair conditions', () => {
  assert.equal(cards.length, 48);
  assert.equal(new Set(cards.map((c) => c.id)).size, 48);
  assert.equal(families.length, 8);
  assert.equal(combos.length, 12);
  assert.deepEqual(
    weights.map((row) => row.reduce((a, b) => a + b, 0)),
    [100, 100, 100, 100, 100]
  );
  for (let i = 0; i < 8; i++) {
    const list = cards.filter((c) => c.family === i);
    assert.deepEqual(
      list.map((c) => c.tier),
      [0, 0, 1, 1, 2, 3]
    );
    const g = new Evolution(seeded(i));
    for (const c of list.slice(0, 2)) {
      for (let j = 0; j < c.max; j++) assert.ok(g.grant(c.id));
      assert.equal(g.eligible(c), false);
      assert.equal(g.grant(c.id), false);
    }
    assert.equal(g.mods.focus[i], 1);
    assert.equal(g.eligible(list[5]), false);
    g.grant(list[2].id);
    assert.equal(g.eligible(list[5]), !list[5].unlock);
    unlock(g);
    assert.ok(g.eligible(list[5]));
    g.grant(list[5].id);
    assert.equal(g.mods.focus[i], 2);
    assert.equal(g.eligible(list[5]), false);
  }
  for (const combo of combos) {
    const [a, b] = combo.needs,
      g = new Evolution();
    g.grant(a);
    assert.equal(g.mods.links.length, 0);
    g.grant(b);
    g.grant(a);
    assert.deepEqual(g.mods.links, [combo]);
  }
  for (const c of cards)
    assert.notEqual(calculate({ [c.id]: 1 })[c.id], base[c.id], c.id);
});
test('1,000 seeded campaigns, 72k offers, eligible tiers renormalized and guaranteed boss rare', () => {
  const counts = Array(48).fill(0),
    byTier = Array(4).fill(0),
    family = Array(8).fill(0),
    bins = weights.map(() => Array(4).fill(0));
  let legends = 0,
    cap = 0,
    withLegend = 0,
    grand = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const rng = seeded(seed),
      g = new Evolution(rng);
    unlock(g);
    let got = false;
    for (let w = 1; w <= 24; w++) {
      assert.ok(g.open(w));
      const a = g.offers.map((id) => lookup[id]);
      assert.equal(new Set(a).size, 3);
      assert.ok(new Set(a.map((c) => c.family)).size >= 2);
      if (w % 5 === 0) assert.ok(a.some((c) => c.tier > 0));
      for (const c of a) {
        assert.ok(g.eligible(c));
        counts[cards.indexOf(c)]++;
        family[c.family]++;
        byTier[c.tier]++;
        bins[Math.floor((w - 1) / 5)][c.tier]++;
      }
      const c =
        a.find((c) => c.tier === 3) ??
        a.find((c) => c.family === seed % 8) ??
        a[Math.floor(rng() * 3)];
      assert.ok(g.choose(c.id, g.revision));
      if (c.tier === 3) {
        legends++;
        got = true;
      }
    }
    if (got) withLegend++;
    if (g.mods.focus.includes(3)) grand++;
    if (
      g.mods.depth === 10 ||
      g.mods.heat === 0.25 ||
      g.mods.drain === 0.4 ||
      g.mods.upkeep === 0.4
    )
      cap++;
  }
  console.log(
    'evolution-simulation',
    JSON.stringify({
      counts,
      byTier,
      bins,
      family,
      legends,
      withLegend,
      grand,
      cap,
    })
  );
  assert.ok(counts.every((n) => n > 0));
  assert.ok(legends > 0 && legends < 2000);
});
test('seed replay, transaction revisions, spent rerolls and exhaustion alternatives', () => {
  const a = new Evolution(seeded(40)),
    b = new Evolution(seeded(40));
  a.open(5);
  b.open(5);
  assert.deepEqual(a.offers, b.offers);
  const old = a.offers,
    rev = a.revision;
  assert.equal(a.tokens, 3);
  assert.ok(a.reroll(rev));
  assert.ok(!a.offers.some((id) => old.includes(id)));
  assert.equal(a.reroll(rev), false);
  assert.equal(a.tokens, 2);
  assert.equal(a.choose(old[0], rev), false);
  assert.ok(a.choose(a.offers[0], a.revision));
  assert.equal(a.open(5), false);
  const g = new Evolution();
  g.preset(55);
  g.open(100);
  assert.deepEqual(g.offers, ['restore', 'points']);
  assert.equal(g.reroll(g.revision), false);
  assert.equal(g.tokens, 3);
  const max = g.mods;
  assert.ok(
    max.depth === 10 &&
      max.slots <= 16 &&
      max.force <= 3 &&
      max.capacity <= 360 &&
      max.sovereign <= 180 &&
      max.launch <= 2 &&
      max.speed <= 1.6 &&
      max.radius <= 2 &&
      max.regen <= 30 &&
      max.drain >= 0.4 &&
      max.upkeep >= 0.4 &&
      max.charge > 0
  );
});
test('real choice freeze, stage persistence, no duplicate and fresh run reset', () => {
  const r = fresh(43),
    s = r.session;
  r.prepare();
  r.phase = 'WAVE_CLEAR';
  r.timer = 0;
  r.step(idle);
  assert.ok(r.selecting);
  const g = r.growth,
    at = JSON.stringify([
      s.time,
      r.stats.time,
      r.timer,
      s.field.energy,
      s.burst.cooldown,
      s.player.body.position,
    ]);
  tick(r, 1200, { mx: 1, pull: true, repel: true });
  assert.equal(
    at,
    JSON.stringify([
      s.time,
      r.stats.time,
      r.timer,
      s.field.energy,
      s.burst.cooldown,
      s.player.body.position,
    ])
  );
  const pick = g.offers[0],
    v = g.revision;
  assert.ok(r.choose(pick, v));
  assert.equal(r.choose(pick, v), false);
  assert.equal(r.timer, 12);
  assert.equal(g.count, 1);
  const after = g.mods;
  apply(s, after);
  apply(s, after);
  s.evolution.ready(s, 'fortress', 35);
  tick(s, 12);
  const next = r.createStage(s);
  assert.ok(
    Math.abs(next.evolution.timers.get('fortress') - next.time - 34.9) < 1e-6
  );
  assert.equal(next.field.mods, after);
  assert.equal(next.burst.rules.damageScale, after.burst);
  assert.equal(fresh(43).growth.count, 0);
});
test('max capture, physical slots, speed bounds, repeated shield deployment and durability', () => {
  const s = fresh().session,
    f = s.field;
  const mass = () => s.arena.metals.reduce((n, m) => n + m.mass, 0),
    start = mass();
  tick(s, 100, { pull: true });
  assert.ok(f.held.length > 8);
  assert.equal(new Set(f.held.map((m) => m.slot)).size, f.held.length);
  assert.ok(f.mass <= f.capacity);
  for (const m of f.held)
    assert.ok(f.velocity(m, idle.aim, 0, 1).length() <= 36.001);
  const m = f.held[0];
  m.durability = 4;
  s.shield.deploy(m);
  s.shield.deploy(m);
  assert.equal(m.durability, 4);
  assert.equal(mass(), start);
  assert.equal(
    new Set(s.arena.metals.map((m) => m.id)).size,
    s.arena.metals.length
  );
});
test('legendary aftershock uses one attack root and terminates, emergency recovery and capped refund', () => {
  const s = fresh().session,
    b = s.burst;
  b.level = 1;
  b.cast();
  assert.ok(s.evolution.pending);
  const root = s.evolution.pending.credit.root;
  tick(s, 54);
  assert.ok(!s.evolution.pending);
  assert.ok(b.waves.some((w) => w.credit.root === root && w.credit.derived));
  tick(s, 240);
  assert.equal(b.casts, 1);
  assert.equal(b.waves.length, 0);
  s.player.hp = 10;
  tick(s);
  assert.equal(s.player.hp, 40);
  s.player.hp = 10;
  tick(s);
  assert.equal(s.player.hp, 10);
  s.field.energy = 0;
  for (let i = 0; i < 20; i++)
    s.evolution.gain(s, 'kill' + Math.floor(i / 2), 2);
  assert.equal(s.field.energy, 10);
});
test('giant golem threshold and ordinary fallback, awakened weapons retain mass and stable profile', () => {
  for (let index = 0; index < 8; index++) {
    const s = new TrainingSession(64, {
        scenario: 25 + index,
        level: 'normal',
      }),
      g = new Evolution();
    g.preset(53);
    apply(s, g.mods);
    const t = s.titan,
      f = s.field,
      all = s.arena.metals;
    const mass = all.reduce((n, m) => n + m.mass, 0);
    tick(s, 48, { pull: true });
    assert.equal(t.ready, '', t.plan.name);
    tick(s, 1, { assemble: true });
    tick(s, Math.ceil(t.build * 120) + 2);
    assert.ok(t.online, t.plan.name);
    if (index === 5) assert.ok(t.giant && t.data.mass >= 100);
    const before = t.data.damage;
    apply(s, g.mods);
    assert.equal(t.data.damage, before);
    const w = t.weapon;
    w.root();
    const enemy = (pos) => {
      const e = new Enemy('scout', 1000 + s.combat.enemies.length, pos);
      s.combat.add(e);
      return e;
    };
    if (index === 0) w.hammer(1, true);
    if (index === 1) {
      w.sphere();
      w.roll();
      w.contacts.push({ body: enemy(w.center.clone()).body, speed: 12 });
      w.after();
    }
    if (index === 2) {
      w.serial = 3;
      w.blade(1, true);
    }
    if (index === 3 || index === 5) {
      for (let i = 0; i < 3; i++)
        w.strike(enemy(w.origin.vadd(new Vec3(1, 0, 0))), w.origin);
    }
    if (index === 4) {
      const pos = w.origin.addScaledVector(4, w.dir);
      pos.y += 0.7;
      enemy(pos);
      w.shoot();
    }
    if (index === 6) t.end(true);
    if (index === 7) {
      w.ground = false;
      s.player.grounded = true;
      s.player.before.y = -6;
      w.landed();
    }
    const expected = [
      'HAMMER AFTERSHOCK',
      'IRON SCATTER',
      'BLADE FINISH',
      'TITAN COMBO',
      'RAIL IMPACT',
      'GOLEM CRUSH',
      'TORNADO RELEASE',
      'TITAN LANDING',
    ][index];
    assert.ok(
      s.burst.waves.some((a) => a.credit.derived === expected),
      expected
    );
    t.clear();
    assert.equal(t.parts.length, 0);
    assert.ok(all.every((m) => !m.assembly));
    assert.equal(
      all.reduce((n, m) => n + m.mass, 0),
      mass
    );
  }
  const s = fresh(50).session,
    t = s.titan;
  for (const m of s.arena.metals
    .filter((m) => m.magnetic && m.mass >= 10)
    .sort((a, b) => Math.abs(16 - a.mass) - Math.abs(16 - b.mass))
    .slice(0, 5))
    s.field.take(m);
  assert.equal(t.ready, '');
  t.begin();
  assert.ok(t.active && !t.giant);
});
test('v2 migration, official unlocks once, dev and damaged entries isolated', () => {
  let value = JSON.stringify({
    version: 2,
    last: 'hard',
    prefs: { volume: 16, shake: false },
    data: { 'campaign/hard': { score: 700, plays: 3 } },
  });
  const store = { getItem: () => value, setItem: (_, v) => (value = v) };
  const a = new Records(store),
    r = new SurvivalRun({ level: 'normal', mode: 'endless' });
  Object.assign(r.stats, {
    golemKills: 100,
    perfect: 50,
    structures: 100,
    chain: 6,
  });
  r.growth.grant('capacity');
  r.growth.grant('launch');
  r.fail('test');
  a.finish(r);
  a.finish(r);
  const b = new Records(store);
  assert.equal(b.meta.unlocked.length, 4);
  assert.equal(b.meta.golem, 100);
  assert.equal(b.meta.links.length, 1);
  assert.equal(b.meta.plays, 4);
  assert.equal(b.prefs.shake, false);
  assert.equal(b.prefs.volume, 16);
  assert.equal(b.best('campaign', 'hard').score, 700);
  const dev = fresh();
  dev.fail('training');
  b.finish(dev);
  assert.equal(b.meta.plays, 4);
  value = JSON.stringify({
    version: 3,
    meta: { family: [-4, 'a'], unlocked: ['unknown', 'giant'], damage: null },
  });
  const m = new Records(store).meta;
  assert.deepEqual(m.unlocked, ['giant']);
  assert.equal(m.family[0], 0);
});

import { Enemy } from '../src/training/combat/Enemy.ts';
test('last shield protection and grapple pulse require correct trigger and respect cooldowns', () => {
  const s = fresh().session,
    h = s.shield,
    p = s.player,
    m = s.arena.metals[0];
  s.field.take(m);
  h.engaged = h.formed = true;
  h.deploy(m);
  h.wear(m, 999);
  assert.equal(m.durability, 1);
  h.wear(m, 999);
  assert.equal(m.durability, 0);
  const pulses = (name) =>
    s.burst.waves.filter((a) => a.credit.derived === name).length;
  assert.equal(pulses('ABSOLUTE FORTRESS'), 1);
  for (const active of [false, true, true]) {
    p.route = {
      end: p.body.position.clone(),
      anchor: { active, magnetic: true },
      distance: 4,
    };
    p.state = 'GRAPPLE';
    p.remaining = 1;
    tick(s);
    assert.equal(pulses('LIGHTNING MAGNET'), Number(active));
  }
});
test('depth ten terminates and one destroyed structure triggers one scrap attraction', () => {
  const s = fresh().session,
    b = s.burst,
    root = b.chain.root(),
    dir = new Vec3(0, 0, -1);
  const credit = {
    root,
    until: root.until,
    mode: 9,
    depth: 10,
    air: false,
    fast: false,
    counter: false,
  };
  const e = new Enemy('scout', 1000, new Vec3(1, 1, 2));
  e.hp = 1;
  s.combat.add(e);
  s.combat.damage.hit(e, 500, dir, credit, 40);
  assert.equal(e.alive, false);
  assert.equal(b.chain.best, 10);
  assert.equal(b.chain.pending.length, 0);
  const o = s.environment.structures.find((o) => o.site.design.mass >= 36);
  const hit = {
    p: o.parts[0],
    damage: 100000,
    dir,
    credit: { ...credit, depth: 0 },
    cause: 'metal',
  };
  s.environment.strike(hit);
  s.environment.strike(hit);
  assert.equal(s.evolution.structures.size, 1);
  assert.equal(s.evolution.attraction, s.time + 1.5);
});

import { config, catalog } from '../src/training/GameConfig.ts';
import { MetalObject } from '../src/training/MetalObject.ts';
test('campaign heavy stock, full charged capacity and oversize rejection', () => {
  const s = fresh(45).session,
    f = s.field,
    p = s.player,
    a = s.arena;
  const wreck = a.metals.find((m) => m.mass === 120);
  assert.ok(wreck && a.metals.some((m) => m.mass === 80));
  const candidates = [
    wreck,
    ...[120, 12, 1, 200].map((mass, i) => {
      const m = new MetalObject(500 + i, { ...catalog[2], mass }, 3, 3);
      a.add(m);
      return m;
    }),
  ];
  f.pullMode = 1;
  for (const [i, m] of candidates.entries()) {
    m.body.position.copy(p.body.position.vadd(new Vec3(0, 0, -4)));
    if (i === 1) f.chargeTime = config.chargeMax;
    f.collect({ ...idle, selected: m.id }, p, a);
    assert.equal(f.held.includes(m), i < 3);
  }
  assert.equal(f.mass, 252);
  assert.equal(f.mass, f.capacity);
  assert.equal(f.limit, 180);
  assert.ok(
    f.held.every((m) => f.velocity(m, idle.aim, 0, 1).length() <= 36.001)
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { profiles } from '../src/training/burst/BurstConfig.ts';
const game = (scenario = 13, n = 0) =>
  new TrainingSession(n, { scenario, level: 'normal' });
function tick(s, command = {}) {
  s.step({ mx: 0, mz: 0, aim: { x: 0, z: -10 }, pull: false, ...command });
}
function advance(s, n, cmd = {}) {
  for (let i = 0; i < n; i++) tick(s, cmd);
}
const tap = { burstStart: true, burstEnd: true };
function place(obj, x, z, y = 0.65) {
  const b = obj.body;
  b.position.set(x, y, z);
  b.previousPosition.copy(b.position);
  b.velocity.setZero();
  b.angularVelocity.setZero();
  b.aabbNeedsUpdate = true;
  b.wakeUp();
  if (obj.enter) {
    obj.enter('IDLE', 6);
    obj.facing.set(0, 0, 1);
  }
}
function isolate(s) {
  s.combat.enemies.forEach((e, i) =>
    place(e, 15 + (i % 5), 17 + Math.floor(i / 5) * 3)
  );
}
test('travelling pulse crosses each body once, falloff and actual obstruction', () => {
  const s = game(),
    b = s.burst;
  isolate(s);
  const [near, far, cover, escape] = s.combat.enemies;
  place(near, 0, 1);
  place(far, 0, -4);
  place(cover, 5, 3);
  place(escape, -9, 3);
  s.arena.physics.block(2, 1, 3, 0.8, 2, 2);
  tick(s, tap);
  assert.equal(near.hp, 45);
  assert.ok(Math.abs(b.waves[0].radius - 35 / 120) < 1e-6);
  advance(s, 8);
  assert.ok(near.hp < 45 && near.body.velocity.z < 0);
  assert.equal(far.hp, 45);
  const hp = near.hp;
  advance(s, 24);
  assert.ok(far.hp > hp && far.hp < 45);
  assert.equal(near.hp, hp);
  assert.equal(cover.hp, 45);
  assert.equal(escape.hp, 45);
  assert.equal(b.waves.length, 0);
  assert.equal(s.player.hp, 100);
  assert.equal(s.field.energy, 74);
  assert.equal(b.casts, 1);
});
test('focus cone rejects behind and flank, interrupts rush, damages shield and armor', () => {
  const s = game(14);
  isolate(s);
  const [guard, left, back, rush, , , titan] = s.combat.enemies;
  place(guard, 0, -1, 0.95);
  place(left, 5, 3);
  place(back, 0, 8);
  place(rush, 2, -5, 0.85);
  place(titan, -2, -7, 1.36);
  rush.enter('TELEGRAPH', 0.65);
  rush.origin.copy(rush.pos);
  tick(s, { burstMode: true, ...tap });
  advance(s, 54);
  assert.ok(guard.shield < 100);
  assert.equal(left.shield, 100);
  assert.equal(back.shield, 100);
  assert.ok(titan.armor < 95);
  assert.ok(titan.body.velocity.length() < 5);
  assert.ok(!rush.committed && rush.hp < 90);
  assert.equal(s.field.energy, 78);
});
test('direct impulse depends on mass and ignores nonmetals, hooks see one structure hit', () => {
  const s = game(13, 13);
  isolate(s);
  const light = s.arena.metals[1],
    heavy = s.arena.metals[12],
    wood = s.arena.metals[13];
  s.arena.metals.forEach((m, i) => place(m, -25 + i * 3, -15));
  place(light, -3, 3);
  place(heavy, 3, 3, 1);
  place(wood, 0, -1);
  let calls = 0;
  s.burst.environment = {
    parts: () => [
      { id: 8, center: new Vec3(0, 1, 6), durability: 40, destructible: true },
    ],
    impact: (ev) => {
      assert.ok(ev.impulse > 0);
      calls++;
    },
  };
  tick(s, tap);
  advance(s, 18);
  assert.ok(light.speed > heavy.speed && heavy.speed > 2);
  assert.equal(wood.lastAttacker, null);
  assert.equal(calls, 1);
  assert.equal(light.root.id, heavy.root.id);
});
test('shared cooldown, locked charge, overdrive, exhausted partial charge, cancellation', () => {
  const s = new TrainingSession(0),
    b = s.burst;
  tick(s, { burstStart: true });
  advance(s, 205, { burstMode: true, burstStart: true });
  assert.equal(b.mode, 0);
  assert.equal(b.casts, 0);
  assert.equal(b.level, 1);
  tick(s, { burstEnd: true });
  assert.equal(b.waves[0].max, 14);
  assert.equal(b.cooldown, 12);
  assert.equal(s.field.energy, 52);
  assert.equal(s.field.heat, 60);
  tick(s, { ...tap, burstMode: true });
  assert.equal(b.mode, 1);
  assert.equal(b.casts, 1);
  const p = new TrainingSession(0);
  p.field.energy = 37;
  p.field.delay = 5;
  tick(p, { burstStart: true });
  advance(p, 230);
  tick(p, { burstEnd: true });
  assert.equal(p.burst.waves[0].max, 11);
  assert.equal(p.field.energy, 0);
  const fail = game();
  fail.field.energy = 1;
  tick(fail, tap);
  assert.equal(fail.burst.casts, 0);
  assert.equal(fail.burst.cooldown, 0);
  fail.field.energy = 100;
  fail.burst.mode = 3;
  tick(fail, tap);
  assert.equal(fail.field.energy, 100);
  fail.burst.mode = 0;
  tick(fail, { burstStart: true });
  fail.player.stop(true);
  tick(fail, { burstEnd: true });
  assert.equal(fail.burst.charging, false);
  advance(fail, 24);
  tick(fail, { burstStart: true });
  fail.player.hp = 0;
  tick(fail);
  assert.equal(fail.burst.charging, false);
  const hot = new TrainingSession(0);
  hot.field.heat = 90;
  tick(hot, tap);
  assert.ok(hot.field.lock > 0 && hot.burst.cooldown > 0);
});
test('vortex target clamp, real inward and tangential velocity, cover, delayed collapse', () => {
  const s = game(15, 24);
  isolate(s);
  const b = s.burst;
  b.mode = 2;
  tick(s, { aim: { x: 100, z: 3 } });
  assert.equal(b.target.x, 15);
  const m = s.arena.metals[1],
    covered = s.arena.metals[2];
  s.arena.metals.forEach((m, i) =>
    place(m, -24 + (i % 12) * 4, -20 + Math.floor(i / 12) * 4)
  );
  place(m, 5, 0, 1);
  place(covered, -6, 0, 1);
  s.arena.physics.block(-4, 1, 0, 1, 2, 2);
  tick(s, { ...tap, aim: { x: 0, z: 0 } });
  advance(s, 34);
  assert.ok(b.vortex.parts.includes(m) && !b.vortex.parts.includes(covered));
  assert.ok(m.body.position.x < 5 && Math.abs(m.body.velocity.z) > 1);
  assert.equal(b.waves.length, 0);
  assert.equal(s.field.energy, 68);
  advance(s, 184);
  assert.equal(b.vortex, undefined);
  assert.equal(b.waves[0].mode, 2);
  assert.equal(b.casts, 1);
  advance(s, 24);
  assert.ok(b.moved > 0);
  assert.equal(b.cooldown < 8, true);
});
test('all shield configurations discharge real metal, perfect uses one shared resource', () => {
  for (let mode = 0; mode < 4; mode++) {
    const s = game(17, 48);
    isolate(s);
    const h = s.shield,
      b = s.burst;
    h.mode = mode;
    b.mode = 3;
    tick(s, { shield: true });
    advance(s, 87);
    const list = s.field.held.filter((m) => h.protects(m)),
      n = s.arena.metals.length;
    assert.ok(list.length >= 2);
    const m = list[0];
    h.reward(35, true, m);
    h.reward(8, false, m);
    assert.ok(h.ready && b.perfect);
    const available = s.field.energy;
    tick(s, tap);
    assert.equal(h.engaged, false);
    assert.equal(h.charge, 0);
    assert.equal(h.counters, 1);
    assert.equal(s.field.held.length, 0);
    assert.equal(b.lastPerfect, true);
    assert.ok(
      available - s.field.energy >= 24 && available - s.field.energy < 24.1
    );
    assert.equal(b.waves[0].damage, 15 * 1.35);
    assert.equal(b.waves[0].power, 34 * 1.25);
    assert.ok(
      list.every((m) => m.state === 'LAUNCHED' || m.state === 'IMPACTED')
    );
    assert.equal(s.arena.metals.length, n);
    assert.equal(new Set(list.map((m) => m.root.id)).size, 1);
    assert.ok(
      list.every((m) => m.slot < 0 && m.body.collisionFilterGroup === 1)
    );
    assert.equal(h.consume(), false);
  }
});
test('airborne and grapple origin is fixed at release, ordinary held pieces stay owned', () => {
  for (const cmd of [{ vault: true }, { grapple: true, anchor: 5 }]) {
    const s = new TrainingSession(48);
    tick(s, { ...cmd, pull: true });
    advance(s, 16, { pull: true });
    const before = s.player.body.position.clone(),
      held = [...s.field.held];
    tick(s, tap);
    const w = s.burst.waves[0];
    assert.ok(w.origin.distanceTo(before) < 0.001);
    assert.ok(w.credit.fast || w.credit.air);
    assert.ok(held.length);
    advance(s, 12);
    assert.ok(w.origin.distanceTo(before) < 0.001);
    assert.ok(held.every((m) => m.slot >= 0));
  }
});
test('one warned core per enemy, reduced player damage, real core propagation and no duplicate debris', () => {
  const s = game(16);
  isolate(s);
  const c = s.combat,
    b = s.burst,
    [a, d] = c.enemies;
  place(a, 0, 1.6);
  place(d, 0, 0);
  d.hp = 1;
  const root = b.chain.root(),
    credit = {
      root,
      depth: 0,
      mode: 9,
      fast: false,
      air: false,
      counter: false,
      until: root.until,
    };
  c.damage.hit(a, 90, new Vec3(0, 0, -1), credit, 8);
  c.damage.hit(a, 90, new Vec3(0, 0, -1), credit, 8);
  assert.equal(b.chain.pending.length, 1);
  assert.equal(c.damage.kills, 1);
  advance(s, 42);
  assert.equal(s.player.hp, 100);
  assert.equal(b.chain.detonations, 0);
  advance(s, 36);
  assert.ok(s.player.hp < 100 && s.player.hp >= 97);
  assert.equal(d.alive, false);
  assert.equal(root.cores, 2);
  advance(s, 80);
  assert.equal(b.chain.detonations, 2);
  assert.equal(c.damage.kills, 2);
  assert.equal(s.arena.metals.filter((m) => m.debris).length, 8);
});
test('six stages, decay, 12-core budget and four-second attribution cutoff', () => {
  const s = game(16),
    b = s.burst,
    c = s.combat,
    root = b.chain.root();
  const data = {
    root,
    until: root.until,
    mode: 9,
    fast: false,
    air: false,
    counter: false,
    depth: 0,
  };
  const e = c.enemies[0],
    dir = new Vec3(0, 0, -1);
  for (let depth = 0; depth <= 6; depth++) {
    const hp = e.hp;
    c.damage.hit(e, 8, dir, { ...data, depth }, 8);
    assert.equal(hp - e.hp, Math.round(8 * 0.75 ** depth));
  }
  assert.equal(b.chain.best, 6);
  b.chain.onKill(e, { ...data, depth: 6 }, 100, true, 35);
  assert.equal(root.cores, 0);
  for (const enemy of c.enemies) c.damage.hit(enemy, 2000, dir, data, 80);
  assert.equal(root.cores, 12);
  advance(s, 100);
  assert.equal(b.chain.detonations, 12);
  const y = game(16);
  y.time = 5;
  y.burst.chain.onKill(y.combat.enemies[0], data, 100, true, 35);
  assert.equal(y.burst.chain.pending.length, 0);
});
test('new mission rosters and cold start under 160-metal stress', (t) => {
  for (let scenario = 13; scenario <= 19; scenario++) {
    const s = new TrainingSession(undefined, {
      scenario: Math.min(18, scenario),
      level: 'normal',
      stress: scenario === 19,
    });
    assert.equal(s.combat.living, [12, 7, 18, 15, 10, 25, 36][scenario - 13]);
    assert.equal(
      s.arena.metals.filter((m) => m.magnetic).length,
      [40, 60, 50, 60, 60, 80, 160][scenario - 13]
    );
    if (scenario !== 19) continue;
    tick(s, { burstStart: true });
    advance(s, 232);
    tick(s, { burstEnd: true });
    assert.equal(s.burst.lastMode, 4);
    const w = s.burst.waves[0];
    advance(s, 230);
    assert.ok(w.metals > 0 && w.metals <= 32);
    assert.ok(s.burst.chain.detonations > 0);
    assert.ok(
      s.arena.physics.world.bodies.every((b) =>
        Number.isFinite(b.position.length() + b.velocity.length())
      )
    );
    t.diagnostic(
      JSON.stringify({
        metals: w.metals,
        cores: s.burst.chain.detonations,
        chain: s.burst.chain.best,
        kills: s.combat.damage.kills,
      })
    );
  }
});
test('one initiating hit propagates through seven vulnerable robots to physical stage six', () => {
  const s = game(16),
    b = s.burst,
    c = s.combat;
  isolate(s);
  const actors = [7, 8, 9, 4, 5, 6, 0].map((i) => c.enemies[i]);
  actors.forEach((e, i) => {
    place(e, -7.95 + i * 2.65, -3, e.spec.radius);
    e.hp = 1;
  });
  const root = b.chain.root(),
    credit = {
      root,
      until: root.until,
      mode: 9,
      fast: false,
      air: false,
      counter: false,
      depth: 0,
    };
  c.damage.hit(actors[0], 90, new Vec3(0, 0, -1), credit, 8);
  for (let i = 0; i < 485; i++) {
    tick(s);
    s.collisions.events.length = 0;
  }
  assert.equal(c.damage.kills, 7);
  assert.equal(b.chain.best, 6);
  assert.equal(root.cores, 6);
  assert.equal(b.chain.detonations, 6);
});

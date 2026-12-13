import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { plans, massOf } from '../src/training/titan/AssemblyConfig.ts';
import { Vec3, Body } from 'cannon-es';
const game = (i = 0, stress = false) =>
  new TrainingSession(undefined, { scenario: 25 + i, level: 'normal', stress });
function run(s, n, input = {}) {
  for (let i = 0; i < n; i++)
    s.step({ mx: 0, mz: 0, pull: false, aim: { x: 0, y: 1, z: -4 }, ...input });
}
function build(s) {
  const t = s.titan;
  run(s, 60, { pull: true });
  assert.equal(
    t.ready,
    '',
    t.plan.name + ' ' + s.field.mass + ' ' + s.field.held.length
  );
  run(s, 1, { assemble: true });
  run(s, Math.ceil(t.build * 120));
  assert.ok(t.online, t.plan.name + ' ' + t.state);
  return t;
}
test('blueprints, empty rejection, real metal ownership and common cooldown', () => {
  for (const [i, plan] of plans.entries()) {
    const s = game(i),
      t = s.titan,
      all = s.arena.metals,
      mass = massOf(all);
    run(s, 1, { assemble: true });
    assert.equal(s.field.energy, 100);
    assert.ok(!t.active);
    build(s);
    assert.ok(t.data.mass >= plan.mass && t.parts.length >= plan.count);
    assert.equal(s.field.held.length, 0);
    assert.ok(
      t.parts.every((m) => m.assembly && m.body.collisionFilterMask === 0)
    );
    assert.equal(new Set([...t.parts, ...t.ammo]).size, t.starts.size);
    run(s, 1, { shield: true, blueprint: true, pull: true });
    assert.equal(t.index, i);
    assert.ok(!s.shield.engaged);
    run(s, 1, { assemble: true });
    run(s, 24);
    assert.ok(!t.active && t.cooldown > 0);
    run(s, 1, { blueprint: true, assemble: true });
    assert.ok(!t.active);
    assert.ok(all.every((m) => !m.assembly && m.body.type === Body.DYNAMIC));
    assert.equal(massOf(all), mass);
    assert.ok(s.environment.audit());
  }
});

test('hammer follows slam, breaks cover and spends durability', () => {
  for (const charged of [false, true]) {
    const s = game(),
      t = build(s),
      o = s.environment.structures[0],
      hp = t.data.hp;
    run(s, 1, { repel: true, right: charged });
    if (charged) {
      run(s, 106, { right: true });
      run(s, 1, { released: true });
    }
    run(s, 93);
    assert.ok(t.data.hp < hp);
    assert.ok(o.durability < 120);
    if (charged) assert.equal(o.stage, 'DESTROYED');
  }
});

test('rolling sphere has one finite rigid body, hits cover and expires without teleport', () => {
  const s = game(1),
    t = build(s),
    bodies = s.arena.physics.world.bodies.length;
  run(s, 1, { repel: true });
  assert.ok(t.weapon.ball?.mass === t.data.mass);
  run(s, 40);
  assert.ok(s.environment.structures[0].durability < 180);
  run(s, 410);
  assert.ok(!t.active && !t.weapon.ball && !s.field.held.length);
  assert.equal(s.arena.physics.world.bodies.length, bodies);
  assert.ok(s.environment.audit());
});

test('blade sweep and reverse each hit once and spin during dash', () => {
  const s = game(2),
    t = build(s),
    e = s.combat.enemies[0];
  e.pos.set(0, 0.62, 0);
  e.enter('RECOVER', 3);
  e.hp = 500;
  run(s, 1, { repel: true });
  run(s, 60);
  assert.ok(e.hp < 500 && e.hp > 350);
  run(s, 55);
  run(s, 1, { repel: true, dash: true, mx: 1 });
  assert.equal(t.weapon.sign, -1);
  assert.ok(t.weapon.credit.fast);
});

test('fist extends toward machine then returns and alternates hands', () => {
  const s = game(3),
    t = build(s),
    w = t.weapon;
  run(s, 1, { repel: true });
  run(s, 17);
  assert.ok(w.center.distanceTo(s.player.body.position) > 3);
  assert.ok(s.environment.structures[0].durability < 350);
  run(s, 60);
  assert.ok(w.center.distanceTo(s.player.body.position) < 2.2);
  run(s, 1, { repel: true });
  assert.equal(w.sign, -1);
});

test('rail reserve is finite and separate, charged line stops at wall', () => {
  const s = game(4),
    t = build(s),
    before = t.ammo.length;
  assert.ok(before > 0);
  const m = t.ammo[0];
  assert.ok(!t.parts.includes(m));
  run(s, 1, { repel: true, right: true });
  run(s, 112, { right: true });
  run(s, 1, { released: true });
  assert.equal(t.ammo.length, before - 1);
  assert.ok(!m.assembly);
  assert.ok(t.weapon.beamEnd.z > -3.1);
  assert.ok(s.environment.structures[0].durability < 120);
  for (const a of t.ammo.splice(0)) t.restore(a);
  t.weapon.next = 0;
  t.charge = 1;
  const energy = s.field.energy;
  t.weapon.attack({});
  assert.equal(s.field.energy, energy);
});

test('golem obeys target, strikes, intercepts and shuts down', () => {
  const s = game(5),
    t = build(s),
    w = t.weapon,
    e = s.combat.enemies[0];
  e.pos.copy(w.center);
  e.pos.x += 3.6;
  e.enter('RECOVER', 3);
  const x = w.center.x;
  run(s, 1, { repel: true, aim: e.pos });
  run(s, 42);
  assert.equal(w.golem?.mark?.id, e.id);
  assert.ok(w.center.x > x);
  assert.ok(e.hp < e.spec.hp);
  const hp = t.data.hp;
  assert.ok(w.golem.intercept(w.center, w.center, 20, 1));
  assert.ok(t.data.hp < hp);
  t.end();
  assert.ok(!w.golem);
});

test('moving tornado strikes via traveling parts with half-second immunity then times out', () => {
  const s = game(6),
    t = build(s),
    w = t.weapon,
    e = s.combat.enemies[0];
  s.player.invulnerableFor = 10;
  e.pos.copy(t.parts[0].body.position);
  e.enter('RECOVER', 4);
  e.hp = 1000;
  run(s, 1);
  const hp = e.hp;
  assert.ok(hp < 1000);
  const until = w.hit.get(e.body);
  assert.ok(until >= s.time + 0.49);
  run(s, 40);
  assert.equal(w.hit.get(e.body), until);
  const x = w.center.x;
  run(s, 1, { repel: true, aim: { x: 10, z: 4 } });
  run(s, 20);
  assert.ok(w.center.x > x);
  run(s, 840);
  assert.ok(!t.active);
  assert.ok(s.environment.audit());
});

test('armor validates space, mitigates directional hits, detaches real parts, lands and reverts', () => {
  const s = game(7),
    t = build(s),
    p = s.player,
    w = t.weapon;
  assert.equal(p.armorScale, 1.5);
  const before = p.hp;
  s.combat.damage.hurt(20, new Vec3(0, 0, -6), 1);
  assert.ok(p.hp < before && p.hp > before - 20);
  const m = t.parts.at(-1),
    damage = w.strength;
  t.wear(999);
  assert.ok(!m.assembly && m.durability === 0 && w.strength < damage);
  run(s, 1, { vault: true });
  run(s, 160);
  assert.ok(s.collisions.events.some((e) => e.label === 'slamWave'));
  t.clear();
  assert.equal(p.armorScale, 1);
  p.body.position.set(0, 0.56, -3);
  assert.ok(!w.room());
});

test('shield conversion, counter, Q, overload and death preserve registry', () => {
  const s = game(),
    t = s.titan,
    h = s.shield;
  run(s, 60, { pull: true });
  run(s, 1, { shield: true });
  run(s, 80);
  assert.ok(h.formed);
  h.reward(100, true, s.field.held[0]);
  const ids = s.field.held.map((m) => m.id).sort();
  run(s, 1, { assemble: true });
  assert.ok(!h.engaged);
  assert.deepEqual(t.parts.map((m) => m.id).sort(), ids);
  run(s, 145);
  assert.ok(t.online && t.weapon.counter);
  run(s, 1, { burstStart: true, burstEnd: true });
  run(s, 60);
  assert.equal(s.burst.casts, 1);
  assert.ok(t.parts.every((m) => m.assembly));
  assert.ok(Number.isFinite(s.collisions.score));
  s.field.heat = 100;
  run(s, 30);
  assert.ok(!t.active && s.field.lock > 0);
  assert.ok(s.environment.audit());
  const g = game(5);
  build(g);
  g.player.hp = 0;
  run(g, 1);
  assert.ok(!g.titan.active && !g.titan.weapon.golem);
});
test('material gates, cancellation and reassembly cannot repair metal', () => {
  const s = game(),
    t = s.titan;
  s.field.take(s.arena.metals[12]);
  s.field.grace = 1;
  run(s, 1, { assemble: true });
  assert.equal(t.active, false);
  s.field.release(s.time);
  run(s, 90);
  build(s);
  const m = t.parts[0],
    hp = m.durability;
  t.wear(8, m);
  assert.ok(m.durability < hp);
  const worn = m.durability;
  run(s, 1, { assemble: true });
  run(s, 24);
  assert.ok(s.field.held.includes(m));
  s.player.invulnerableFor = 15;
  run(s, 610, { pull: true });
  run(s, 1, { assemble: true });
  assert.ok(t.active);
  assert.ok(m.durability <= worn);
  s.player.invulnerableFor = 0;
  s.combat.damage.hurt(10, new Vec3(1, 0, 1), 3);
  run(s, 30);
  assert.ok(!t.active);
});
test('repeated assembly and field handoff under load, no duplicate IDs or leftover proxies', (t) => {
  let peak = 0;
  for (const index of [5, 6, 7]) {
    const s = game(index, true),
      a = s.titan;
    s.player.invulnerableFor = 50;
    const all = s.arena.metals.slice(),
      mass = massOf(all);
    build(s);
    for (let step = 0; step < 3600; step++) {
      run(s, 1, {
        mx: Math.sin(step / 150),
        mz: Math.cos(step / 150),
        pull: !a.active,
        assemble:
          a.state === 'MATERIAL_READY' || (a.online && step % 860 === 400),
        repel: step % 150 === 50,
        burstStart: step === 1,
        burstEnd: step === 210,
        vault: step % 430 === 80,
      });
      peak = Math.max(peak, s.arena.physics.world.bodies.length);
      if (step % 60 === 0) {
        assert.ok(s.environment.audit());
        assert.ok(Number.isFinite(s.collisions.score));
        assert.ok(
          all.every((m) => Number.isFinite(m.speed + m.body.position.length()))
        );
        assert.equal(massOf(all), mass);
        assert.equal(
          s.arena.metals.filter((m) => m.assembly).length,
          a.starts.size
        );
      }
      s.collisions.events.length = 0;
    }
    a.clear();
    assert.ok(!a.weapon.ball && !a.weapon.golem && !a.active);
    assert.ok(!s.arena.metals.some((m) => m.assembly));
  }
  t.diagnostic('3 rounds x 3600 steps. Peak ' + peak);
});

test('torn plate stays the same object during formation, airborne attack and reuse', () => {
  const s = game();
  const env = s.environment;
  const plate = env.structures[0].parts[1];
  s.field.pullMode = 1;
  run(s, 155, { pull: true, part: plate.id });
  assert.ok(s.field.held.includes(plate.metal));
  s.field.pullMode = 0;
  run(s, 40, { pull: true });
  run(s, 1, { assemble: true });
  assert.ok(s.titan.parts.includes(plate.metal));
  const start = plate.metal.body.position.clone();
  run(s, 65);
  assert.ok(plate.metal.body.position.distanceTo(start) > 0.05);
  run(s, 80);
  run(s, 1, { vault: true });
  run(s, 15);
  run(s, 1, { repel: true });
  assert.ok(s.titan.weapon.credit?.air);
  run(s, 85);
  run(s, 1, { assemble: true });
  run(s, 25);
  assert.ok(env.audit());
  assert.equal(s.arena.metals.filter((m) => m.id === plate.id).length, 1);
  assert.equal(env.stats.recycledMass, 24);
});

test('charged sphere strikes two different scouts and cannot be recalled by R', () => {
  const s = game(1);
  const t = build(s);
  const bots = s.combat.enemies.slice(0, 2);
  const aim = { x: 0, z: 12 };
  run(s, 1, { repel: true, right: true, aim });
  run(s, 112, { right: true, aim });
  for (const [i, e] of bots.entries()) {
    e.pos.set(i ? 0.65 : -0.65, e.spec.radius, 7.3);
    e.body.aabbNeedsUpdate = true;
    e.enter('RECOVER', 2);
  }
  run(s, 1, { aim, released: true });
  run(s, 20, { aim });
  assert.ok(bots.every((e) => t.weapon.hit.has(e.body)));
  run(s, 1, { assemble: true });
  run(s, 23);
  assert.equal(s.field.held.length, 0);
  assert.ok(!t.weapon.ball);
});

test('titan attack bonus requires contact then Q and is awarded only once', () => {
  const s = game();
  const t = build(s);
  const e = s.combat.enemies[0];
  e.pos.set(0, e.spec.radius, -0.75);
  e.enter('RECOVER', 2);
  run(s, 1, { repel: true });
  run(s, 66);
  assert.ok(t.combos.heavy);
  assert.equal(t.combos.scored.size, 0);
  run(s, 1, { burstStart: true, burstEnd: true });
  assert.ok(t.combos.scored.has('TITAN CRUSH'));
  const score = s.collisions.score;
  t.combos.tick();
  assert.equal(s.collisions.score, score);
  assert.ok(Number.isFinite(score));
});

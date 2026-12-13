import test from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { attacks, catalog, config } from '../src/training/GameConfig.ts';
const neutral = { mx: 0, mz: 0, pull: false, aim: { x: 0, z: -7 } };
const tick = (s, input = {}) => s.step({ ...neutral, ...input });
function run(s, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / config.step); i++) tick(s, input);
}
function move(m, x, y, z) {
  m.body.position.set(x, y, z);
  m.body.velocity.setZero();
  m.body.angularVelocity.setZero();
  m.body.aabbNeedsUpdate = true;
  m.body.wakeUp();
}
function loaded() {
  const s = new TrainingSession();
  run(s, 0.35);
  run(s, 1.6, { pull: true });
  return s;
}
test('16 physical profiles, unique masses, compound collision, passive blocks, sleeping', () => {
  const s = new TrainingSession();
  assert.equal(catalog.length, 16);
  assert.equal(new Set(catalog.map((k) => k.mass)).size, 16);
  assert.equal(s.arena.metals.filter((m) => m.magnetic).length, 48);
  for (const m of s.arena.metals)
    assert.equal(m.body.shapes.length, m.spec.parts.length);
  run(s, 4);
  assert.ok(s.arena.metals.some((m) => m.state === 'SLEEPING'));
  assert.equal(s.arena.metals.filter((m) => !m.magnetic).length, 3);
});
test('precision selection, mass-dependent spring acceleration and obstruction', () => {
  const s = new TrainingSession(),
    gear = s.arena.metals[2],
    engine = s.arena.metals[12];
  const measure = (m) => {
    move(m, 3, 1.6, 3);
    m.slot = 0;
    m.state = 'ATTRACTING';
    s.field.held = [m];
    s.field.hover(s.player);
    const accel = m.body.force.length() / m.mass;
    m.body.force.setZero();
    s.field.release(s.time);
    m.state = 'IDLE';
    return accel;
  };
  assert.ok(measure(gear) > measure(engine) * 1.6);
  tick(s, { cycle: true, selected: gear.id, pull: true });
  assert.deepEqual(
    s.field.held.map((m) => m.id),
    [gear.id]
  );
  s.field.release(s.time);
  move(gear, 14, 1, 12);
  s.player.body.position.set(10, 0.55, 12);
  gear.state = 'IDLE';
  assert.equal(s.field.reason(gear, s.player, s.arena), '장애물');
});
test('mass pull range, maximum charge, heavy capture and individual/total limits', () => {
  const s = new TrainingSession(),
    engine = s.arena.metals[13],
    container = s.arena.metals[15];
  // Isolate these bodies. Stacking the rest against the course generates stray impacts.
  for (const m of s.arena.metals) {
    if (m !== engine && m !== container) s.arena.physics.world.removeBody(m.body);
  }
  s.arena.metals = [engine, container];
  move(engine, 14, 1, 3);
  move(container, 4, 2, 5);
  tick(s, { cycle: true });
  tick(s, { cycle: true });
  run(s, 0.7, { pull: true });
  assert.equal(s.field.held.length, 0);
  run(s, 2.6, { pull: true });
  assert.equal(s.field.chargeTime, 1.8);
  assert.equal(s.field.range, 16);
  assert.ok(s.field.held.includes(engine));
  assert.ok(!s.field.held.includes(container));
  assert.ok(s.field.mass <= s.field.capacity);
  tick(s, { pull: true, cycle: true });
  assert.ok(!s.field.held.includes(engine));
});
test('hover follows moving player, grace expires, collision filtering restores', () => {
  const s = loaded(),
    held = [...s.field.held];
  assert.ok(held.length >= 3);
  run(s, 1.7, { mx: 1, pull: true });
  assert.ok(
    held.every((m) => m.body.position.distanceTo(s.player.body.position) < 7)
  );
  assert.ok(held.some((m) => m.state === 'HELD'));
  assert.ok(held.every((m) => (m.body.collisionFilterMask & 2) === 0));
  run(s, 1.4);
  assert.ok(s.field.held.length);
  run(s, 0.25);
  assert.equal(s.field.held.length, 0);
  assert.ok(held.every((m) => m.body.collisionFilterMask === -1));
});
for (const mode of [0, 1, 2, 3, 4])
  test(
    'fire mode ' +
      attacks[mode].name +
      ' consumes one transaction and applies impulses',
    () => {
      const s = loaded(),
        held = [...s.field.held],
        n = held.length,
        energy = s.field.energy;
      assert.ok(n >= 4);
      tick(s, { attack: mode, right: true, repel: true });
      if (mode === 3) {
        assert.equal(s.field.held.length, n);
        run(s, 1.85, { right: true });
        assert.equal(s.field.charge, 1);
        tick(s, { released: true });
        assert.equal(
          held.find((m) => m.lastAttacker)?.mass,
          Math.max(...held.map((m) => m.mass))
        );
      }
      const fired = held.filter((m) => m.lastAttacker);
      const count = mode === 4 ? n : mode === 2 ? Math.min(5, n) : 1;
      assert.equal(fired.length, count);
      assert.ok(fired.every((m) => m.slot === -1 && m.speed > 10));
      assert.ok(energy - s.field.energy >= attacks[mode].cost - 0.01);
      assert.ok(Math.abs(s.field.cooldown - attacks[mode].cd) < 0.01);
      if (mode === 1) {
        run(s, 0.25, { right: true });
        assert.equal(s.field.held.length, n - 3);
        run(s, 0.3, { released: true });
        assert.equal(s.field.held.length, n - 3);
      }
      if (mode === 2) {
        const dirs = fired.map((m) =>
          Math.atan2(m.body.velocity.x, -m.body.velocity.z)
        );
        assert.ok(Math.max(...dirs) - Math.min(...dirs) > 0.25);
      }
      run(s, 0.15, { pull: true });
      assert.ok(fired.every((m) => m.slot === -1));
    }
  );
test('heat lockout, denial, charge cancellation, depletion and recovery', () => {
  const s = loaded();
  s.field.heat = 98;
  tick(s, { repel: true, attack: 0 });
  assert.ok(s.field.lock > 1.9);
  assert.equal(s.field.held.length, 0);
  const energy = s.field.energy;
  run(s, 0.35, { pull: true, repel: true });
  assert.equal(s.field.energy, energy);
  run(s, 2);
  assert.equal(s.field.lock, 0);
  run(s, 1, { pull: true });
  assert.ok(s.field.held.length > 0);
  tick(s, { attack: 3, repel: true, right: true });
  run(s, 1, { right: true });
  s.field.cancel();
  tick(s, { released: true });
  assert.equal(s.field.cooldown, 0);
  s.field.energy = 0.001;
  tick(s, { pull: true });
  assert.equal(s.field.held.length, 0);
  assert.ok(!s.field.pulling);
  run(s, 12);
  assert.equal(s.field.energy, 100);
});
test('chain attribution, damage damping, contact cooldown and distinct mass damage', () => {
  const s = new TrainingSession(0);
  const chain = new TrainingSession(2),
    [source, relay] = chain.arena.metals;
  move(source, 0, 0.31, -2.4);
  move(relay, 0, 0.25, -4);
  source.body.velocity.set(0, 0, -34);
  source.state = 'LAUNCHED';
  source.lastAttacker = 'player';
  source.creditUntil = 2;
  source.safeUntil = 1;
  run(chain, 1);
  assert.ok(chain.collisions.stats.chains >= 1);
  assert.equal(relay.depth, 1);
  assert.ok(chain.collisions.stats.hits >= 1);
  assert.ok(chain.collisions.score > 0);
  const a = new TrainingSession(),
    t = a.arena.targets[2],
    light = a.arena.metals[0],
    heavy = a.arena.metals[12];
  a.collisions.hit(light, t, 20);
  const loss = t.maxHp - t.hp;
  a.collisions.hit(light, t, 20);
  assert.equal(t.maxHp - t.hp, loss);
  a.collisions.hit(heavy, t, 20);
  assert.ok(t.maxHp - t.hp > 3 * loss);
  assert.equal(a.collisions.score, 0);
  run(s, 1);
  assert.ok(s.arena.targets[4].body.position.x > 1);
});
test('112 active metals, 180 simulated seconds, repeated fields, shots and wall impacts', (t) => {
  const s = new TrainingSession(112),
    start = performance.now(),
    walls = s.arena.metals.slice(0, 4);
  walls.forEach((m, i) => {
    move(m, 25, 1, 2 * i);
    m.body.velocity.set(35, 0, 0);
  });
  let peak = 0,
    bodies = s.arena.physics.world.bodies.length,
    maxWall = 0;
  for (let i = 0; i < 21600; i++) {
    tick(s, {
      mx: Math.sin(i / 150),
      mz: Math.cos(i / 170),
      pull: i % 360 < 160,
      repel: i % 360 === 180,
      attack: Math.floor(i / 360) % 5,
    });
    for (const m of walls) maxWall = Math.max(maxWall, m.body.position.x);
    if (i % 120 === 0) {
      assert.ok(
        s.arena.metals.every(
          (m) =>
            Number.isFinite(m.speed) &&
            Math.abs(m.body.position.x) <= 31 &&
            Math.abs(m.body.position.z) <= 31 &&
            m.body.position.y > -0.5
        )
      );
      peak = Math.max(peak, s.field.held.length);
    }
    s.collisions.events.length = 0;
  }
  assert.ok(maxWall < 30.3);
  assert.ok(peak > 0 && peak <= 8);
  assert.equal(s.arena.physics.world.bodies.length, bodies);
  t.diagnostic(
    '112 metals, 21,600 steps: ' +
      ((performance.now() - start) / 1000).toFixed(2) +
      ' s wall time; ' +
      bodies +
      ' bodies; max wall x ' +
      maxWall.toFixed(2)
  );
});

test('unloaded repel pushes forward when the cursor is between player and metal', () => {
  const s = new TrainingSession(2);
  const [front, behind] = s.arena.metals;
  move(front, 0, .5, 0);
  move(behind, 0, .5, 5.5);
  tick(s, { repel: true, aim: { x: 0, z: 2 } });
  assert.ok(front.body.velocity.z < -10);
  assert.equal(behind.lastAttacker, null);
  assert.equal(s.field.energy, config.energy - config.repelCost);
});

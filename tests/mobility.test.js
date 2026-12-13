import test from 'node:test';
import assert from 'node:assert/strict';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { config } from '../src/training/GameConfig.ts';
const tick = (s, cmd = {}) =>
  s.step({ mx: 0, mz: 0, pull: false, aim: { x: 0, z: -7 }, ...cmd });
function run(s, seconds, cmd) {
  for (let i = 0; i < Math.round(seconds / config.step); i++) tick(s, cmd);
}
function start(n = 0) {
  const s = new TrainingSession(n);
  run(s, 0.3);
  s.collisions.events = [];
  return s;
}
test('sprint acceleration, diagonal cap, independent aim and braking', () => {
  const s = start(),
    p = s.player;
  run(s, 0.1, { mx: 1, mz: 1, sprint: true });
  assert.ok(p.speed > 2.95 && p.speed <= 3.01);
  run(s, 0.33, { mx: 1, mz: 1, sprint: true });
  assert.ok(p.speed > 9.9 && p.speed <= 10);
  assert.ok(p.facing.z < -0.94);
  assert.equal(s.field.energy, 100);
  run(s, 0.35);
  assert.ok(p.speed < 0.05);
});
test('anchor route selection, blocked and destroyed fixtures, arrival and chained traversal', () => {
  const s = start(),
    p = s.player,
    c = s.arena.course;
  assert.ok(c.anchors.length >= 12);
  const aim = { x: 10, z: -3 };
  assert.equal(c.select(s.arena, p.body.position, aim).anchor.id, 5);
  c.anchors[5].active = false;
  tick(s, { grapple: true, anchor: 5, aim });
  assert.equal(s.field.energy, 100);
  c.anchors[5].active = true;
  const obstruction = s.arena.physics.block(5, 1, 0, 2, 2, 2);
  tick(s, { grapple: true, anchor: 5 });
  assert.equal(s.field.energy, 100);
  assert.equal(p.cooldown.grapple, 0);
  s.arena.physics.world.removeBody(obstruction);
  tick(s, { grapple: true, anchor: 5, aim });
  assert.equal(s.field.energy, 82);
  run(s, 1.5);
  const pos = p.body.position;
  assert.ok(Math.abs(Math.hypot(pos.x - 10, pos.z + 3) - 2) < 0.3);
  tick(s, { grapple: true, anchor: 4 });
  assert.equal(p.state, 'GRAPPLE');
  run(s, 1.5);
  assert.ok(pos.x < -7);
  tick(s, { dash: true, mz: 1 });
  assert.ok(p.dashing);
});
test('grapple cancel precedes dash, cooldown, two stocks and replenishment', () => {
  const s = start(),
    p = s.player;
  tick(s, { grapple: true, anchor: 5 });
  run(s, 0.2);
  tick(s, { dash: true });
  assert.equal(p.route, undefined);
  assert.equal(p.charges, 2);
  assert.equal(s.field.energy, 82);
  tick(s, { dash: true });
  assert.equal(p.charges, 1);
  assert.ok(p.invulnerableFor > 0);
  run(s, 0.92);
  tick(s, { dash: true, mx: -1 });
  assert.equal(p.charges, 0);
  run(s, 0.95);
  tick(s, { dash: true });
  assert.ok(!p.dashing);
  run(s, 3.3);
  assert.equal(p.charges, 2);
});
test('all dash directions, opposite fallback, high speed wall and ceiling contacts', () => {
  for (const [mx, mz] of [
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
    [1, 1],
    [0, 0],
  ]) {
    const s = start();
    tick(s, { dash: true, mx, mz });
    run(s, 0.2);
    const pos = s.player.body.position;
    assert.ok(mx || mz ? pos.x * mx + (pos.z - 3) * mz > 2 : pos.z > 5);
    assert.ok(s.player.speed <= 24);
  }
  const s = start(),
    p = s.player;
  p.body.position.set(28, 0.55, 4);
  tick(s, { dash: true, mx: 1 });
  run(s, 0.22);
  assert.ok(p.body.position.x < 29.55 && !p.fast);
  assert.ok(s.collisions.events.some((e) => e.type === 'bump'));
  s.arena.physics.block(28, 2.7, 4, 6, 0.4, 4);
  run(s, 0.3);
  tick(s, { vault: true });
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    tick(s);
    peak = Math.max(peak, p.body.position.y);
  }
  assert.ok(peak > 1 && peak < 1.31);
  assert.ok(p.grounded);
});
test('air control, one air dash and no double vault, landing', () => {
  const s = start(),
    p = s.player;
  tick(s, { vault: true, mx: 1 });
  run(s, 0.25, { mz: -1 });
  assert.ok(!p.grounded && p.body.velocity.z < -1);
  assert.equal(s.field.energy, 85);
  p.cooldown.vault = 0;
  tick(s, { vault: true });
  assert.equal(s.field.energy, 85);
  tick(s, { dash: true, mz: 1 });
  run(s, 0.4);
  p.cooldown.dash = 0;
  tick(s, { dash: true });
  assert.equal(p.charges, 1);
  run(s, 1);
  assert.ok(p.grounded && !p.airDash);
  assert.ok(s.collisions.events.some((e) => e.type === 'land'));
});
test('slope, low threshold and high deck reached by vault', () => {
  const s = start(),
    p = s.player;
  p.body.position.set(0, 0.55, 14);
  s.arena.targets[4].body.collisionFilterMask = 0;
  run(s, 1.45, { mz: 1 });
  assert.ok(p.body.position.y > 2 && p.body.position.z > 20);
  p.body.position.set(-8, 0.55, 23);
  p.body.velocity.setZero();
  run(s, 0.1);
  tick(s, { vault: true, mx: 1 });
  run(s, 0.32);
  run(s, 0.82, { mx: -1 });
  assert.ok(p.body.position.y > 2 && p.grounded);
});
test('moving combos: grapple pull, sprint volley, air shotgun and charged counter', () => {
  for (const mode of [0, 2, 3, 4]) {
    const s = start(48),
      p = s.player;
    if (mode === 3 || mode === 4)
      run(s, 1.2, { pull: true, sprint: mode === 4, mz: mode === 4 ? 0.1 : 0 });
    tick(s, {
      attack: mode,
      pull: true,
      grapple: mode === 0 || mode === 4,
      anchor: 5,
      vault: mode === 2 || mode === 3,
    });
    if (mode === 3) {
      tick(s, { repel: true, right: true });
      run(s, 0.83, { right: true });
    } else run(s, 0.26, { pull: true });
    assert.ok(p.fast || !p.grounded);
    assert.ok(s.field.held.length > 0);
    tick(s, mode === 3 ? { released: true } : { repel: true });
    const launched = s.arena.metals.filter((m) => m.movingShot);
    assert.ok(launched.length > 0);
    assert.ok(launched.every((m) => m.speed <= 36.1));
    assert.equal(s.field.attack, mode);
  }
});
test('movement shares heat and energy and rejects unavailable inputs', () => {
  const s = start();
  s.field.energy = 9;
  tick(s, { dash: true });
  assert.equal(s.player.charges, 2);
  assert.equal(s.player.cooldown.dash, 0);
  s.field.energy = 100;
  s.field.heat = 96;
  tick(s, { dash: true, repel: true });
  assert.equal(s.field.energy, 90);
  assert.ok(s.field.lock > 0);
  run(s, 1, { sprint: true, mx: 1 });
  assert.ok(s.player.speed > 9);
  tick(s, { vault: true });
  assert.equal(s.player.cooldown.vault, 0);
});

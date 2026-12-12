import test from 'node:test';
import assert from 'node:assert/strict';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { config } from '../src/training/GameConfig.ts';
const neutral = { mx: 0, mz: 0, pull: false, aim: { x: 0, z: -7 } };
const advance = (s, seconds, cmd = {}) => {
  for (let i = 0; i < Math.round(seconds / config.step); i++)
    s.step({ ...neutral, ...cmd });
};
test('training floor, normalized movement, damping and wall containment', () => {
  const s = new TrainingSession(0);
  advance(s, 1);
  assert.ok(Math.abs(s.player.body.position.y - 0.55) < 0.02);
  advance(s, 1, { mx: 1, mz: 1 });
  assert.ok(s.player.body.velocity.length() <= config.moveSpeed + 0.1);
  advance(s, 1);
  assert.ok(s.player.body.velocity.length() < 0.08);
  advance(s, 7, { mx: 1 });
  assert.ok(s.player.body.position.x > 28 && s.player.body.position.x < 30);
});
test('training pull, physical lag, capacity, grace, aimed hit and energy recovery', () => {
  const s = new TrainingSession();
  advance(s, 0.7);
  const before = s.arena.metals.map((m) => m.body.position.clone());
  advance(s, config.step, { pull: true });
  assert.ok(s.field.held.length >= 3 && s.field.held.length <= 8);
  assert.ok(s.field.mass <= 120);
  assert.ok(
    s.field.held.every((m) => m.body.position.distanceTo(before[m.id]) < 0.05)
  );
  advance(s, 2, { pull: true });
  assert.ok(s.field.held.every((m) => m.body.position.y > 0.8));
  advance(s, 0.3);
  const energy = s.field.energy,
    shots = [...s.field.held];
  assert.ok(shots.length > 2);
  advance(s, config.step, { pull: true, repel: true });
  assert.equal(s.field.held.length, 0);
  assert.ok(s.field.energy < energy - 11);
  const light = shots.reduce((a, b) => (a.mass < b.mass ? a : b)),
    heavy = shots.reduce((a, b) => (a.mass > b.mass ? a : b));
  assert.ok(light.speed > heavy.speed);
  advance(s, 1);
  assert.ok(s.collisions.score > 0);
  advance(s, 12);
  assert.equal(s.field.energy, 100);
});
test('training repeated fields, collisions and bounded rigid bodies', () => {
  const s = new TrainingSession();
  let pairs = 0;
  const metals = new Set(s.arena.metals.map((m) => m.body));
  for (const m of s.arena.metals)
    m.body.addEventListener('collide', (e) => {
      if (metals.has(e.body)) pairs++;
    });
  for (let i = 0; i < 20; i++) {
    advance(s, 1, { pull: true });
    advance(s, config.step, { repel: true });
    advance(s, 0.2);
    s.collisions.events.length = 0;
  }
  assert.ok(pairs > 0);
  assert.ok(s.field.energy >= 0 && s.field.energy <= 100);
  assert.ok(
    s.arena.metals.every(
      (m) =>
        Math.max(Math.abs(m.body.position.x), Math.abs(m.body.position.z)) <
          31 && m.body.position.y > -0.3
    )
  );
  s.arena.physics.dispose();
  assert.equal(s.arena.physics.world.bodies.length, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import {
  scenarios,
  units,
  combatRules,
} from '../src/training/combat/EnemyConfig.ts';
import { clearPoint } from '../src/training/combat/Navigation.ts';
const game = (scenario = 0, count = 48, level = 'normal', stress = false) =>
  new TrainingSession(count, { scenario, level, stress });
const tick = (s, cmd = {}) =>
  s.step({ mx: 0, mz: 0, pull: false, aim: { x: 0, z: -7 }, ...cmd });
function advance(s, seconds, cmd = {}) {
  for (let i = 0; i < Math.round(120 * seconds); i++) tick(s, cmd);
}
const credit = {
  until: 3,
  depth: 0,
  mode: 0,
  fast: true,
  air: true,
  counter: false,
};
function place(body, x, y, z) {
  body.position.set(x, y, z);
  body.velocity.setZero();
  body.angularVelocity.setZero();
  body.aabbNeedsUpdate = true;
  body.wakeUp();
}
test('all rosters, valid spawns, movement, group attack budget and real player damage', () => {
  for (let i = 0; i < scenarios.length; i++) {
    const s = game(i, 0),
      c = s.combat;
    assert.equal(
      c.living,
      [
        5, 3, 4, 3, 4, 10, 18, 6, 5, 20, 5, 9, 20, 12, 7, 18, 15, 10, 25, 8, 8,
        6, 15, 14, 25, 5, 14, 16, 8, 8, 13, 25, 28,
      ][i]
    );
    for (const e of c.enemies)
      assert.ok(clearPoint(e.pos.x, e.pos.z, e.spec.radius));
    const first = c.enemies[0].pos.clone();
    let telegraph = false;
    for (let n = 0; n < 1200 && !c.result; n++) {
      tick(s);
      const committed = c.enemies.filter((e) => e.committed);
      assert.ok(committed.length <= 3);
      assert.ok(
        committed.filter((e) => ['striker', 'titan'].includes(e.kind)).length <=
          1
      );
      if (committed.length) telegraph = true;
    }
    assert.ok(telegraph && s.player.hp < 100, 'scenario ' + i);
    assert.ok(first.distanceTo(c.enemies[0].pos) > 1);
  }
});
test('difficulty affects telegraph, damage and attack slots, immunity prevents stun lock', () => {
  const losses = [];
  for (const level of ['easy', 'normal', 'hard']) {
    const s = game(0, 0, level),
      c = s.combat;
    const source = new Vec3(0, 1, 0);
    tick(s, { dash: true });
    assert.equal(c.damage.hurt(20, source, 7), false);
    advance(s, 0.31);
    assert.equal(c.damage.hurt(20, source, 7), true);
    assert.equal(c.damage.hurt(20, source, 7), false);
    losses.push(100 - s.player.hp);
    assert.ok(s.player.remaining <= 0.15);
    advance(s, 0.32);
    assert.equal(c.damage.hurt(20, source, 7), true);
  }
  assert.deepEqual(losses, [14, 20, 20]);
  assert.ok(
    game(0, 0, 'easy').combat.level.warning >
      game(0, 0, 'hard').combat.level.warning
  );
});
test('guard faces, broken shield, titan armor and recovery weak point', () => {
  const get = (dir) => {
    const s = game(3, 0),
      c = s.combat,
      e = c.enemies[0];
    c.damage.hit(e, 40, dir, credit, 5);
    return e.spec.hp - e.hp;
  };
  assert.deepEqual(
    [get(new Vec3(0, 0, -1)), get(new Vec3(1, 0, 0)), get(new Vec3(0, 0, 1))],
    [8, 30, 60]
  );
  const s = game(3, 0),
    c = s.combat,
    e = c.enemies[0];
  c.damage.hit(e, 115, new Vec3(0, 0, -1), credit, 60);
  tick(s);
  assert.equal(e.shield, 0);
  assert.equal(e.state, 'DISABLED');
  assert.ok(
    s.arena.metals.some((m) => m.spec.name === '방패 잔해' && m.magnetic)
  );
  const t = game(4, 0),
    titan = t.combat.enemies[0];
  t.combat.damage.hit(titan, 100, new Vec3(0, 0, -1), credit, 45);
  assert.equal(titan.armor, 0);
  titan.enter('RECOVER', 1);
  const old = titan.hp;
  t.combat.damage.hit(titan, 50, new Vec3(0, 0, 1), credit, 8);
  assert.equal(old - titan.hp, 100);
});
test('gunner fires exactly three straight shots, physical cover and defender hook intercept', () => {
  const s = game(2, 0),
    c = s.combat,
    e = c.enemies[0];
  e.origin.set(0, 0.95, -5);
  e.facing.set(0, 0, 1);
  e.aimY = 0;
  e.enter('ATTACK', 0.4);
  for (let i = 0; i < 42; i++) {
    e.timer -= 1 / 120;
    c.attack(e, 1 / 120);
  }
  assert.equal(c.shots.pool.filter((b) => b.life > 0).length, 3);
  const wall = s.arena.physics.block(0, 1, 0, 2, 2, 1);
  for (let i = 0; i < 80; i++) c.shots.step(1 / 120, c.damage);
  assert.equal(s.player.hp, 100);
  s.arena.physics.world.removeBody(wall);
  c.shots.intercept = () => true;
  c.shots.fire(e);
  c.shots.step(0.01, c.damage);
  assert.ok(c.shots.pool.every((b) => b.life <= 0));
  c.shots.intercept = undefined;
  c.shots.fire(e);
  for (let i = 0; i < 80; i++) c.shots.step(1 / 120, c.damage);
  assert.equal(s.player.hp, 93);
});
test('striker direction freezes, dodge avoids charge, wall causes stagger', () => {
  const s = game(1, 0),
    c = s.combat,
    e = c.enemies[0];
  place(e.body, 0, 0.86, -4);
  e.cooldown = 0;
  c.decide(e);
  assert.equal(e.state, 'TELEGRAPH');
  const dir = e.facing.clone();
  tick(s, { dash: true, mx: 1 });
  advance(s, 0.4);
  assert.ok(dir.almostEquals(e.facing));
  s.arena.physics.block(0, 1, 1, 2, 2, 1);
  advance(s, 0.85);
  assert.equal(e.state, 'STAGGER');
  assert.equal(s.player.hp, 100);
});
test('a displaced attacker cancels the old warning without firing', () => {
  const s = game(2, 0);
  const c = s.combat;
  const e = c.enemies[0];
  place(e.body, 0, 0.7, -5);
  e.cooldown = 0;
  c.decide(e);
  assert.equal(e.state, 'TELEGRAPH');
  e.body.position.x += 2;
  tick(s);
  assert.equal(e.state, 'RECOVER');
  assert.equal(c.shots.pool.filter((b) => b.life > 0).length, 0);
});
test('titan slam uses locked center and excludes airborne or escaped player', () => {
  for (const [x, y, expected] of [
    [4, 0.55, 78],
    [7, 0.55, 100],
    [4, 2.8, 100],
  ]) {
    const s = game(4, 0),
      c = s.combat,
      e = c.enemies[0];
    e.origin.set(0, 1.36, 0);
    e.slam = true;
    e.range = 6;
    e.enter('ATTACK', 0.1);
    place(s.player.body, x, y, 0);
    c.attack(e, 0.01);
    assert.equal(s.player.hp, expected);
  }
});
test('metal impact creates reusable physical salvage, relaunch hits a second robot', () => {
  const s = game(0, 16),
    c = s.combat,
    [a, b] = c.enemies;
  place(a.body, 0, 0.6, -1);
  place(b.body, 0, 0.6, -6);
  const motor = s.arena.metals[8];
  place(motor.body, 0, 0.68, 1);
  motor.lastAttacker = 'player';
  motor.creditUntil = 3;
  motor.power = 2;
  motor.body.velocity.z = -32;
  motor.state = 'LAUNCHED';
  motor.safeUntil = 1;
  advance(s, 0.17);
  assert.equal(a.state, 'DEAD');
  assert.equal(a.body.world, null);
  const scrap = s.arena.metals.filter((m) => m.debris);
  assert.equal(scrap.length, 4);
  advance(s, 0.37);
  const item = scrap.find(
    (m) => m.body.position.distanceTo(s.player.body.position) < 10
  );
  assert.ok(item);
  tick(s, { cycle: true, selected: item.id, pull: true, attack: 0 });
  advance(s, 0.86, { pull: true, selected: item.id });
  assert.ok(s.field.held.includes(item));
  place(b.body, 0, 0.62, -5);
  b.enter('DISABLED', 1);
  const aim = { x: b.pos.x, y: b.pos.y, z: b.pos.z };
  tick(s, { repel: true, aim });
  assert.equal(item.state, 'LAUNCHED');
  advance(s, 0.4);
  assert.ok(b.hp < b.spec.hp);
  assert.ok(c.damage.peak >= 2 && s.collisions.score > 100);
});
test('drone direct 3D aim and physical shot, magnet resistance, non-credit and score expiry', () => {
  const s = game(5, 16),
    c = s.combat,
    e = c.enemies[0];
  place(e.body, 0, 2, -4);
  e.enter('DISABLED', 1);
  const m = s.arena.metals[7];
  place(m.body, 0, 1.5, 1);
  m.slot = 0;
  m.state = 'HELD';
  s.field.held = [m];
  s.field.grace = 1;
  tick(s, { attack: 0, repel: true, aim: { x: 0, y: 2, z: -4 } });
  advance(s, 0.3);
  assert.equal(e.hp, 0);
  assert.ok(c.damage.combo >= 1);
  advance(s, 3.2);
  assert.equal(c.damage.combo, 0);
  const t = game(4, 0);
  const [titan, scout] = t.combat.enemies;
  place(titan.body, -4, 1.36, 3);
  place(scout.body, 4, 0.58, 3);
  tick(t, { repel: true });
  assert.ok(
    Math.abs(scout.body.velocity.x) > Math.abs(titan.body.velocity.x) * 4
  );
  t.combat.damage.hit(scout, 6, new Vec3(0, 0, 1), undefined, 4);
  assert.equal(t.collisions.score, 0);
});
test('terminal states, complete cleanup, debris cap and chain credit', () => {
  for (let i = 0; i < 7; i++) {
    const s = game(i, 48, 'normal', i === 6),
      c = s.combat;
    for (const e of c.enemies) {
      for (let n = 0; n < 5 && e.alive; n++)
        c.damage.hit(e, 400, new Vec3(0, 0, 1), { ...credit, depth: 1 }, 60);
    }
    tick(s);
    assert.equal(c.result, 'win');
    assert.ok(c.damage.chainHits >= c.enemies.length);
    assert.ok(
      s.arena.metals.filter((m) => m.debris).length <= combatRules.metalCap
    );
    assert.ok(c.enemies.every((e) => e.state === 'DEAD' && !e.body.world));
    const time = s.time;
    tick(s, { dash: true });
    assert.equal(s.time, time);
    s.arena.physics.dispose();
    assert.equal(s.arena.physics.world.bodies.length, 0);
  }
  const s = game(6, 0);
  advance(s, 30);
  assert.equal(s.combat.result, 'loss');
  assert.equal(s.player.hp, 0);
});
test('navigation routes around cover, finite combat under repeated 36 robot / 112 metal load', (t) => {
  const started = performance.now();
  for (let round = 0; round < 3; round++) {
    const s = game(6, 112, 'normal', true),
      c = s.combat;
    assert.equal(c.living, 36);
    for (let i = 0; i < 1200; i++) {
      const e = c.enemies.find((e) => e.alive);
      if (!e || c.result) break;
      tick(s, {
        mx: Math.cos(i / 100),
        mz: Math.sin(i / 100),
        aim: e.pos,
        pull: i % 260 < 150,
        repel: i % 260 === 151,
        dash: i % 260 === 110,
        attack: 4,
        sprint: true,
      });
      s.collisions.events.length = 0;
      if (i % 60 === 0)
        assert.ok(
          c.enemies.every(
            (e) =>
              Number.isFinite(e.pos.y) &&
              Math.max(Math.abs(e.pos.x), Math.abs(e.pos.z)) < 30.5
          )
        );
    }
    assert.ok(c.damage.kills > 0);
    s.arena.physics.dispose();
    assert.equal(s.arena.physics.world.bodies.length, 0);
  }
  t.diagnostic(
    '3 rounds wall time ' +
      ((performance.now() - started) / 1000).toFixed(2) +
      's'
  );
});
test('all normal scenarios can be cleared by movement, collection and firing inputs', (t) => {
  for (let scenario = 0; scenario < 7; scenario++) {
    const s = new TrainingSession(48, { scenario, level: 'normal' }),
      c = s.combat;
    let next = 0;
    for (let i = 0; i < 120 * 150 && !c.result; i++) {
      const p = s.player.body.position;
      const enemies = c.enemies
        .filter((e) => e.alive)
        .sort((a, b) => p.distanceSquared(a.pos) - p.distanceSquared(b.pos));
      const e = enemies[0],
        d = p.distanceTo(e.pos),
        t = s.time;
      const a = t * 0.87;
      const r = 7.7;
      const dx = r * Math.cos(a) - p.x,
        dz = r * Math.sin(a) - p.z,
        k = Math.max(1, Math.hypot(dx, dz));
      const shoot = s.field.held.length && t >= next && s.field.cooldown === 0;
      if (shoot) next = t + 0.43;
      const aim = e.pos.clone();
      aim.x += (e.body.velocity.x * d) / 32;
      aim.z += (e.body.velocity.z * d) / 32;
      s.step({
        mx: dx / k,
        mz: dz / k,
        sprint: true,
        pull: s.field.held.length < 3 && s.field.energy > 10,
        attack: 0,
        repel: !!shoot,
        aim,
      });
      s.collisions.events.length = 0;
    }
    t.diagnostic(
      scenario +
        ' ' +
        c.result +
        ' at ' +
        s.time.toFixed(2) +
        ' s; HP ' +
        s.player.hp +
        '; kills ' +
        c.damage.kills +
        '; peak ' +
        c.damage.peak
    );
    assert.equal(c.result, 'win', 'scenario ' + scenario);
  }
});
test('physical knockback relay, no score from duplicate impacts, traversal while fighting', () => {
  const s = game(0, 16),
    c = s.combat,
    [first, next] = c.enemies;
  place(first.body, -1.9, 0.6, 0);
  place(next.body, 0, 0.6, 0);
  c.damage.hit(first, 10, new Vec3(1, 0, 0), credit, 60);
  advance(s, 0.14);
  assert.ok(c.damage.chainHits > 0 && next.hp < next.spec.hp);
  const m = s.arena.metals[3];
  m.lastAttacker = 'player';
  m.creditUntil = s.time + 2;
  c.damage.metal(next, m, 10, new Vec3(1, 0, 0));
  const before = s.collisions.score;
  c.damage.metal(next, m, 10, new Vec3(1, 0, 0));
  assert.equal(s.collisions.score, before);
  const fight = game(6);
  tick(fight, { grapple: true, anchor: 5, pull: true });
  advance(fight, 0.21, { pull: true });
  assert.ok(fight.player.fast);
  tick(fight, { repel: true });
  assert.ok(fight.arena.metals.some((m) => m.movingShot));
});

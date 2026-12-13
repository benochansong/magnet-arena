import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Body, Vec3 } from 'cannon-es';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { designs } from '../src/training/destruction/DestructionConfig.ts';
const game = (id = 21, n = 0) =>
  new TrainingSession(n, { scenario: id - 1, level: 'normal' });
function run(s, n, c = {}) {
  for (let i = 0; i < n; i++)
    s.step({ mx: 0, mz: 0, aim: { x: 0, z: -3 }, pull: false, ...c });
}
function smash(s, o, damage = 1000, index = 0, depth = 0) {
  const root = s.burst.chain.root();
  s.environment.strike({
    p: o.parts[index],
    damage,
    credit: { root, depth, until: root.until, mode: 0 },
    dir: new Vec3(0, 0, -1),
    cause: 'test',
  });
}
test('all layouts, five scrap classes, partial tearing, sequential breakup and unique mass', () => {
  const s = game(25),
    env = s.environment;
  assert.equal(Object.keys(designs).length, 17);
  assert.equal(new Set(env.parts().map((o) => o.site.kind)).size, 17);
  assert.equal(new Set(Array.from(env.pool.values(), (p) => p.grade)).size, 5);
  assert.ok(env.audit());
  const count = s.arena.physics.world.bodies.length;
  for (const o of env.structures) {
    smash(s, o);
    smash(s, o);
  }
  assert.ok(env.structures.some((o) => o.warning));
  run(s, 12);
  assert.ok(env.stats.generated > 0 && env.stats.generated < env.pool.size);
  run(s, 250);
  assert.equal(env.stats.generated, env.pool.size);
  assert.equal(env.stats.destroyed, 20);
  assert.equal(env.percent, 100);
  assert.equal(s.arena.fixedParts.size, 0);
  assert.ok(env.audit());
  assert.equal(s.arena.physics.world.bodies.length, count);
  for (const p of env.pool.values())
    assert.equal(p.metal.body.type, Body.DYNAMIC);
});
test('precision pull alone, charge cost, limits, capture, reuse, shield and no farming', () => {
  const s = game(21, 4),
    env = s.environment,
    o = env.structures[0],
    p = o.parts[1],
    m = p.metal,
    c = { part: p.id, pull: true, selected: -1 };
  run(s, 15, c);
  assert.equal(env.progress, 0);
  s.field.release(s.time);
  s.field.pullMode = 1;
  s.field.energy = 100;
  run(s, 60, c);
  assert.ok(Math.abs(s.field.energy - 94) < 0.01);
  assert.ok(env.progress > 0.35 && env.progress < 0.55);
  run(s, 90, c);
  assert.equal(s.field.held[0]?.id, m.id);
  assert.equal(m.mass, 24);
  assert.equal(o.remaining, 64);
  assert.equal(s.collisions.score, 0);
  assert.equal(env.stats.recycledMass, 24);
  assert.equal(m.material.owner, 'field');
  run(s, 1, { shield: true });
  assert.ok(s.shield.engaged);
  s.shield.wear(m, 1000);
  assert.equal(m.magnetic, false);
  assert.equal(m.material.eligible, false);
  assert.ok(env.audit());
  smash(s, o);
  run(s, 12);
  assert.equal(o.remaining, 0);
  assert.equal(env.stats.generated, 3);
  assert.ok(env.audit());
  s.shield.stop();
  const container = env.structures[6];
  assert.equal(env.reason(container.parts[5]), '출력 부족');
  assert.equal(env.reason(container.parts[0]), '고정 결합');
});
test('actual heavy launch, obstruction removed, path rebuilt and scrap fired', () => {
  const s = game(20, 13),
    env = s.environment,
    o = env.structures[0],
    nav = s.combat.nav;
  const m = s.arena.metals[12],
    a = new Vec3(0, 0.8, 1),
    b = new Vec3(0, 0.8, -6);
  assert.ok(!nav.visible(a, b));
  m.body.position.set(0, 1, 0);
  s.field.take(m);
  s.field.attack = 3;
  s.field.fire(
    { aim: { x: 0, y: 1, z: -3 } },
    s.player,
    s.arena,
    s.collisions,
    1
  );
  run(s, 118);
  assert.equal(o.stage, 'DESTROYED');
  assert.ok(nav.visible(a, b));
  assert.ok(nav.open[nav.index(0, -3)]);
  const piece = o.parts.find(
    (p) => s.field.reason(p.metal, s.player, s.arena) === '포획 가능'
  );
  assert.ok(piece);
  s.field.pullMode = 1;
  run(s, 20, { pull: true, selected: piece.id });
  assert.equal(piece.metal.material.owner, 'field');
  run(s, 25, { pull: true, selected: piece.id });
  run(s, 1, { attack: 0, repel: true });
  assert.equal(piece.metal.material.owner, 'projectile');
  assert.ok(env.audit());
});
test('stages, damage warning, partial support failure, dynamic anchor and safe stop', () => {
  const s = game(24),
    env = s.environment,
    o = env.structures[1],
    anchor = o.anchor;
  run(s, 1, { grapple: true, anchor: anchor.id });
  assert.equal(s.player.route?.anchor, anchor);
  smash(s, o, 125);
  assert.equal(o.stage, 'COLLAPSING');
  assert.ok(o.warning);
  assert.equal(anchor.active, false);
  assert.equal(s.player.route, undefined);
  assert.ok(s.player.speed <= 6.5);
  run(s, 160);
  assert.equal(o.stage, 'DESTROYED');
  const w = env.structures[0];
  smash(s, w, 40);
  assert.equal(w.stage, 'DAMAGED');
  smash(s, w, 40, 1);
  assert.equal(w.stage, 'CRITICAL');
  assert.equal(env.stats.destroyed, 1);
});
test('falling shelf physically hits player and enemy, no ambient area attack', () => {
  for (const player of [false, true]) {
    const s = game(22),
      env = s.environment,
      o = env.structures[0],
      e = s.combat.enemies[0];
    const target = player ? s.player : e;
    target.body.position.set(0, player ? 0.56 : e.spec.radius, -3);
    target.body.aabbNeedsUpdate = true;
    e.enter('RECOVER', 4);
    const hp = target.hp;
    smash(s, o);
    run(s, 55);
    assert.equal(target.hp, hp);
    run(s, 150);
    assert.ok(target.hp < hp);
    if (!player) {
      assert.ok(env.stats.hits > 0);
      assert.ok(s.collisions.score > 0);
    }
    assert.ok(env.audit());
  }
});
test('wave range, occlusion, root expiry, bounded queue, new battle reset', () => {
  const s = game(23),
    env = s.environment,
    [front, , , back] = env.structures;
  const root = s.burst.chain.root(false, true);
  s.burst.emit(
    s.player.body.position.clone(),
    14,
    65,
    46,
    32,
    { root, source: 'wave', mode: 10, until: root.until, depth: 0 },
    4
  );
  run(s, 28);
  assert.ok(front.durability < 120);
  assert.ok(back.durability < 400);
  assert.ok(env.stats.generated > 0);
  const far = env.structures.at(-1);
  smash(s, far, 1000, 0, 7);
  assert.equal(far.durability, far.site.design.hp);
  assert.equal(game(23).environment.percent, 0);
});

test('directional cover, low speed contact, repeated real environmental chain and reset soak', (t) => {
  let peak = 0;
  for (let i = 0; i < 3; i++) {
    const s = game(23, 60),
      env = s.environment,
      o = env.structures[0],
      behind = env.structures[8];
    s.player.invulnerableFor = 60;
    const root = s.burst.chain.root();
    const credit = {
      root,
      source: 'wave',
      mode: 9,
      until: root.until,
      depth: 0,
    };
    env.impact({
      id: 8,
      origin: s.player.body.position,
      credit,
      direction: new Vec3(0, 0, -1),
      damage: 500,
      impulse: 0,
    });
    assert.equal(env.pending.length, 0);
    assert.equal(behind.durability, behind.site.design.hp);
    s.burst.emit(s.player.body.position.clone(), 14, 35, 38, 24, credit, 1);
    run(s, 32);
    assert.ok(o.durability < 120);
    assert.equal(env.structures[3].durability, 400);
    const plate = o.parts[0];
    env.release(plate);
    const m = plate.metal,
      b = m.body;
    b.position.set(0, 1, -6);
    b.velocity.set(0, 0, -30);
    b.aabbNeedsUpdate = true;
    b.wakeUp();
    m.lastAttacker = 'player';
    m.root = root;
    m.depth = 1;
    m.creditUntil = root.until;
    const hp = behind.durability;
    run(s, 20);
    assert.ok(behind.durability < hp);
    for (let n = 0; n < 2400; n++) {
      run(s, 1, {
        mx: Math.cos(n / 100),
        mz: Math.sin(n / 100),
        pull: n % 150 < 65,
        repel: n % 150 === 66,
        burstStart: n % 900 === 0,
        burstEnd: n % 900 === 205,
      });
      s.collisions.events.length = 0;
      peak = Math.max(peak, s.arena.physics.world.bodies.length);
    }
    assert.ok(env.audit());
    assert.ok(
      s.arena.metals.every(
        (m) => Number.isFinite(m.speed) && m.body.position.y > -3
      )
    );
    env.dispose();
    s.arena.physics.dispose();
    assert.equal(s.arena.physics.world.bodies.length, 0);
  }
  t.diagnostic('3 x 2452 steps, peak bodies ' + peak);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
import { Records } from '../src/training/progression/Records.ts';
import { quotas, sitesFor } from '../src/training/world/Worlds.ts';
import { apply, calculate } from '../src/training/evolution/Registry.ts';
import { Enemy } from '../src/training/combat/Enemy.ts';
const dt = 1 / 120;
function stage(i) {
  const r = new SurvivalRun({
    mode: 'campaign',
    test: 56 + i,
    start: 1 + 5 * i,
    level: 'normal',
  });
  r.prepare();
  r.phase = 'WAVE_ACTIVE';
  return r.session;
}
test('five distinct layouts, gates, anchors, quotas and stable ownership through environment cycles', () => {
  const layouts = new Set();
  for (let i = 0; i < 5; i++) {
    const s = stage(i),
      a = s.arena,
      w = a.zone;
    assert.ok(a.course.anchors.length >= [12, 16, 14, 18, 20][i]);
    assert.ok(
      w.gates.filter(([x, z]) => s.combat.nav.free(x, z, 0.9)).length >= 8
    );
    const counts = [0, 0, 0];
    for (const m of a.metals)
      if (m.magnetic) counts[m.mass <= 5 ? 0 : m.mass <= 25 ? 1 : 2]++;
    assert.deepEqual(counts, quotas[i]);
    const layout = sitesFor(i);
    layouts.add(JSON.stringify(layout.map((o) => [o.x, o.z])));
    assert.ok(new Set(layout.map((o) => o.kind)).size >= 4);
    const total = a.metals.reduce((n, m) => n + m.mass, 0);
    for (let j = 0; j < 3600; j++) {
      s.time += dt;
      w.update(dt);
      w.forces(dt);
    }
    assert.equal(
      total,
      a.metals.reduce((n, m) => n + m.mass, 0)
    );
    assert.ok(s.environment.audit());
    assert.ok(a.metals.every((m) => Number.isFinite(m.speed) && m.speed <= 36));
  }
  assert.equal(layouts.size, 5);
});
test('conveyor velocity bound, compression preserves mass, player overrides crane', () => {
  const a = stage(0).arena,
    w = a.zone,
    m = a.metals[0];
  m.body.position.copy(w.zones[0].center);
  for (let i = 0; i < 900; i++) w.forces(dt);
  assert.ok(m.body.velocity.x > 4 && m.speed <= 5);
  const s = stage(1),
    scrap = s.arena.zone;
  const item = s.arena.metals[0],
    mass = item.mass;
  for (const z of scrap.zones.slice(0, 2)) {
    z.state = 'ACTIVE';
    item.body.position.copy(z.center);
    scrap.forces(dt);
  }
  assert.ok(item.compressed);
  assert.equal(item.mass, mass);
  assert.ok(item.body.velocity.y > 0);
  s.field.take(item);
  const v = item.body.velocity.clone();
  scrap.forces(dt);
  assert.deepEqual(item.body.velocity, v);
});
test('growth and lab effects are reversible, local gravity leaves global constant and charge consumed once', () => {
  const s = stage(2),
    w = s.arena.zone,
    p = s.player.body,
    f = s.field;
  const m = calculate({ force: 5, launch: 5 });
  apply(s, m);
  const g = s.arena.physics.world.gravity.clone();
  p.position.copy(w.zones[0].center);
  w.update(dt);
  assert.equal(f.force, m.force * 1.25);
  assert.equal(f.zoneLaunch, 1.15);
  p.position.copy(w.zones[2].center);
  w.update(dt);
  w.forces(dt);
  assert.equal(f.force, m.force);
  assert.ok(p.force.y > 0);
  assert.deepEqual(g, s.arena.physics.world.gravity);
  const a = stage(3),
    z = a.arena.zone.zones[0],
    metal = a.arena.metals[0];
  a.player.body.position.copy(z.center);
  metal.body.position.copy(z.center);
  z.timer = 0;
  a.arena.zone.update(dt);
  assert.equal(z.state, 'WARNING');
  assert.equal(a.player.hp, 100);
  z.timer = 0;
  a.arena.zone.update(dt);
  a.arena.zone.forces(dt);
  const hp = a.player.hp;
  assert.ok(hp < 100);
  assert.equal(metal.chargedUntil, a.time + 8);
  metal.lastAttacker = 'player';
  metal.creditUntil = 1;
  const e = new Enemy('scout', 12, new Vec3(3, 1, 0));
  a.combat.add(e);
  a.combat.damage.metal(e, metal, 15, new Vec3(1, 0, 0));
  assert.equal(metal.chargedUntil, 0);
  a.arena.zone.forces(dt);
  assert.equal(metal.chargedUntil, 0);
  a.player.invulnerableFor = 0;
  a.arena.zone.update(dt);
  assert.equal(a.player.hp, hp);
});
test('door refuses occupied passage and updates navigation and anchor, boss stop restores modifiers', () => {
  const s = stage(4),
    a = s.arena,
    w = a.zone;
  s.player.body.position.set(0, 1, -9);
  w.door(true);
  assert.ok(w.wall.position.y < 0);
  s.player.body.position.z = 1;
  for (const m of a.metals)
    if (Math.abs(m.body.position.z + 9) < 4) m.body.position.z = 13;
  w.door(true);
  assert.ok(w.wall.position.y > 0);
  assert.ok(!s.combat.nav.free(0, -9, 0.5));
  assert.ok(a.course.anchors.at(-1).active);
  w.phase(3);
  w.stop();
  assert.ok(!a.course.anchors.at(-1).active);
  assert.ok(w.zones.every((z) => z.state === 'DISABLED'));
  assert.equal(s.field.zoneForce, 1);
});
test('endless world choice persists independently of legacy records', () => {
  let data = JSON.stringify({
    version: 3,
    data: { 'endless/normal': { score: 900 } },
  });
  const storage = { getItem: () => data, setItem: (_, v) => (data = v) };
  for (let arena = 1; arena <= 5; arena++) {
    const r = new SurvivalRun({ mode: 'endless', level: 'normal', arena });
    assert.equal(r.plan.stage.id, arena);
    assert.equal(r.next.stage.id, arena);
    r.stats.raw = arena * 100;
    r.fail('done');
    new Records(storage).finish(r);
  }
  const b = new Records(storage);
  assert.equal(b.best('endless', 'normal').score, 900);
  for (let i = 1; i <= 5; i++)
    assert.equal(b.best('endless', 'normal', i).score, i * 100);
});

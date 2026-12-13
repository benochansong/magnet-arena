import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
import {
  bosses,
  patterns,
  phases,
  scaling,
  hp,
} from '../src/training/boss/Patterns.ts';
import { Records } from '../src/training/progression/Records.ts';

function spawn(i, phase = 1, level = 'normal') {
  const r = new SurvivalRun({
    mode: 'campaign',
    test: 65 + i,
    start: (i + 1) * 5,
    level,
    challenge: true,
    bossPhase: phase,
    build: -1,
  });
  r.prepare();
  r.phase = 'WAVE_ACTIVE';
  const s = r.session;
  s.combat.nav.update(s.player.body.position, 0);
  const d = r.director;
  d.tick();
  r.elapsed = 2;
  d.tick();
  assert.ok(r.chief, bosses[i]);
  return r.chief;
}
const dt = 1 / 120;
function tick(b, n) {
  for (let k = 0; k < n; k++) {
    b.s.time += dt;
    b.tick(dt);
  }
}
test('all 5 bosses, difficulty, warning bounds, phase thresholds, death and challenge isolation', () => {
  for (const [level, mods] of Object.entries(scaling))
    for (let i = 0; i < 5; i++) {
      const b = spawn(i, 1, level),
        e = b.e,
        r = b.s.run;
      assert.equal(e.hp, Math.round(hp[i] * mods[0]));
      assert.equal(r.growth.count, r.plan.n - 1);
      tick(b, 150);
      for (let j = 1; j < phases[i].length; j++) {
        e.hp = Math.floor(
          e.spec.hp * (i === 4 ? 1 - 0.25 * j : j === 1 ? 0.7 : 0.35)
        );
        tick(b, 1);
        assert.equal(b.phase, j + 1);
        tick(b, 192);
        assert.equal(b.phase, j + 1);
      }
      assert.equal(b.nextPhase(), phases[i].length);
      b.s.combat.damage.hit(e, 50000, e.facing, undefined, 100, 50000);
      b.die();
      assert.equal(r.reports.length, 1);
      assert.equal(r.stats.bosses, 1);
      assert.equal(r.director.pending, 0);
      assert.ok(b.world.shutdown);
      assert.equal(b.metals.mass, 0);
      assert.equal(e.hp, 0);
      for (const ally of b.s.combat.enemies)
        if (ally.alive)
          b.s.combat.damage.hit(ally, 5000, ally.facing, undefined, 90, 5000);
      r.clear();
      assert.equal(r.phase, 'WAVE_CLEAR');
      r.intermission();
      r.advance();
      assert.equal(r.phase, 'VICTORY');
      assert.match(new Records().finish(r), /저장 제외/);
    }
});
test('each move telegraphs, locks aim and ends with finite energy and no duplicate objects', () => {
  let count = 0;
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < patterns[i].length; j++) {
      const b = spawn(i, j + 1),
        s = b.s;
      b.e.pos.set(0, 1.4, 0);
      s.player.body.position.set(0, 1, 4);
      for (const move of patterns[i][j]) {
        count++;
        s.player.hp = 100;
        b.energy = 150;
        b.metals.release();
        for (const m of s.arena.metals)
          if (m.slot < 0 && m.magnetic) {
            m.state = 'IDLE';
            m.body.position.copy(m.spawn);
          }
        b.startCast(move);
        assert.equal(b.state, 'TELEGRAPH', move.name);
        assert.ok(b.timer >= 0.8);
        const dir = b.e.facing.clone();
        tick(b, 20);
        assert.deepEqual(b.e.facing, dir);
        assert.equal(s.player.hp, 100);
        tick(b, Math.ceil(b.timer / dt) + 5);
        assert.equal(b.state, 'ATTACKING', move.name);
        tick(b, Math.ceil(b.timer / dt) + 3);
        assert.notEqual(b.state, 'ATTACKING', move.name);
        assert.ok(b.energy <= 150 && b.energy >= 0);
        assert.ok(s.environment.audit());
        assert.ok(
          s.arena.metals.every((m) => Number.isFinite(m.body.position.x))
        );
      }
    }
  console.log('tested patterns', count);
});
test('front armor, rear core, device break, single salvage and stagger cooldown', () => {
  const b = spawn(0);
  b.enter('TRACKING', 1);
  const front = b.e.facing.negate();
  assert.equal(b.impact(1, front, 2), 0.35);
  assert.equal(b.impact(1, b.e.facing, 2), 1.6);
  b.impact(200, front, 40);
  assert.ok(b.broken(6));
  const pending = b.s.combat.damage.debris.pending.length;
  assert.equal(pending, 1);
  assert.equal(b.state, 'STAGGERED');
  tick(b, 55);
  assert.ok(b.weak);
  tick(b, 340);
  assert.equal(b.weak, false);
  assert.equal(b.impact(1, front, 2), 0.75);
  assert.equal(b.s.combat.damage.debris.pending.length, pending);
});
test('scrap reconstruction capped per cast and in total, heavy impact interrupts', () => {
  const b = spawn(1, 2),
    m = b.metals;
  b.e.pos.set(0, 1.4, 0);
  const heal = patterns[1][1][0];
  for (let i = 0; i < 5; i++) {
    b.startCast(heal);
    m.gather();
    assert.ok(m.mass <= 120);
    let before = b.e.hp;
    b.strike();
    assert.ok(b.e.hp - before <= hp[1] * 0.05);
    m.release();
    for (const metal of b.s.arena.metals)
      if (metal.magnetic) metal.state = 'IDLE';
  }
  assert.ok(b.healed > 0.05 && b.healed <= 0.15);
  b.startCast(heal);
  b.impact(25, b.e.facing, 40);
  assert.equal(b.state, 'STAGGERED');
});
test('marked metal can escape, shield and assemblies excluded, all 5 rival weapons disassemble', () => {
  const b = spawn(4, 2),
    m = b.metals,
    s = b.s;
  b.e.pos.set(0, 1.4, 0);
  const mass = () => s.arena.metals.reduce((a, m) => a + m.mass, 0),
    initial = mass();
  const active = s.arena.metals.slice(0, 4);
  for (const metal of active) {
    s.field.take(metal);
    metal.state = 'HELD';
    metal.body.position.set(2, 1, 0);
  }
  active[3].state = 'ORBITING';
  m.mark();
  assert.equal(m.marked.length, 3);
  active[0].state = 'LAUNCHED';
  s.field.held.shift();
  active[0].slot = -1;
  m.steal();
  assert.equal(m.held.length, 2);
  assert.equal(s.field.held.length, 1);
  assert.ok(
    m.held.every(
      (x) => x.material.owner === 'BOSS_HELD' && !s.field.held.includes(x)
    )
  );
  for (const p of patterns[4][2]) {
    for (const metal of s.arena.metals)
      if (metal.slot < 0 && metal.magnetic) metal.state = 'IDLE';
    assert.ok(m.forge(p.name));
    assert.ok(!m.forge(p.name));
    assert.ok(m.mass <= 180 && m.held.length <= 12);
    assert.ok(m.held.every((x) => x.material.owner === 'BOSS_ASSEMBLY'));
    m.release();
    assert.equal(mass(), initial);
    assert.ok(s.arena.metals.every((x) => !x.bossOwner));
  }
});
test('null zone recovers, three power feeds can be destroyed and final overdrive exposes core', () => {
  const b = spawn(2);
  b.startCast(patterns[2][0][0]);
  b.strike();
  b.field();
  assert.equal(b.s.field.zoneForce, 0.65);
  b.s.time += 5;
  b.world.update(dt);
  b.field();
  assert.equal(b.s.field.zoneForce, 1);
  const a = spawn(3, 2);
  for (const j of [0, 2, 3]) a.s.environment.structures[j].durability = 0;
  tick(a, 1);
  assert.equal(a.feeds, 0);
  assert.equal(a.state, 'STAGGERED');
  const f = spawn(4, 4);
  f.e.pos.set(0, 1.4, 0);
  const p = f.choose();
  assert.equal(p.name, 'FINAL OVERDRIVE');
  f.startCast(p);
  assert.ok(f.timer >= 2.5);
  assert.ok(f.metals.mass > 0);
  assert.ok(!f.inside(new Vec3(16, 0, 0)));
  assert.ok(f.inside(new Vec3(14, 0, 0)));
  tick(f, 600);
  assert.equal(f.repeat, 3);
  assert.equal(f.metals.mass, 0);
  assert.ok(f.weak);
});

test('boss attack pause, lethal phase transition and one complete set of plates on defeat', () => {
  const b = spawn(0),
    r = b.s.run,
    s = r.session;
  b.startCast(patterns[0][0][0]);
  const stamp = b.timer;
  const input = { mx: 0, mz: 0, pull: false, aim: { x: 0, z: 2 } };
  r.pause(true);
  for (let i = 0; i < 300; i++) r.step(input);
  assert.equal(b.timer, stamp);
  r.pause(false);
  b.e.hp = 800;
  r.step(input);
  assert.equal(b.state, 'PHASE_TRANSITION');
  s.player.hp = 0;
  r.step(input);
  assert.equal(r.phase, 'GAME_OVER');
  const a = spawn(1),
    c = a.s.combat,
    plates = a.s.arena.metals.length;
  c.damage.hit(a.e, 300, a.e.facing.negate(), undefined, 90);
  c.damage.debris.flush(a.s);
  c.damage.hit(a.e, 50000, a.e.facing, undefined, 90, 50000);
  c.damage.debris.flush(a.s);
  assert.equal(
    a.s.arena.metals.slice(plates).reduce((n, m) => n + m.mass, 0),
    252
  );
  assert.equal(a.s.run.stats.bosses, 1);
});
test('rival golem intercepts an active player golem with bounded impact, marked targets can be fired or shielded', () => {
  const b = spawn(4, 3),
    s = b.s,
    t = s.titan;
  t.index = 5;
  for (const m of s.arena.metals
    .filter((m) => m.magnetic && m.mass === 15)
    .slice(0, 5))
    s.field.take(m);
  assert.equal(t.ready, '');
  t.begin();
  const count = Math.ceil(t.build * 120) + 3;
  for (let i = 0; i < count; i++)
    s.step({ mx: 0, mz: 0, pull: false, aim: { x: 0, z: -1 } });
  assert.ok(t.online && t.weapon.golem);
  b.e.pos.copy(t.weapon.center);
  b.startCast(patterns[4][2][4]);
  b.enter('ATTACKING', 3);
  b.metals.orbit(dt);
  b.metals.orbit(dt);
  assert.equal(b.metals.duels, 1);
  assert.ok(b.metals.held.every((m) => !t.parts.includes(m)));
});

test('110 117 defeat while the Overlord owns a weapon returns every part exactly once', () => {
  const b = spawn(4, 3),
    r = b.s.run,
    m = b.metals;
  assert.ok(m.forge('OVERLORD HAMMER'));
  const held = [...m.held];
  assert.ok(held.length);
  r.finish('GAME_OVER');
  r.finish('GAME_OVER');
  assert.equal(m.held.length, 0);
  assert.ok(
    held.every(
      (x) => !x.bossOwner && x.slot === -1 && x.body.collisionFilterMask !== 0
    )
  );
  assert.ok(b.s.environment.audit());
});

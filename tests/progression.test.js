import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
import {
  wavePlan,
  levels,
  traits,
} from '../src/training/progression/Campaign.ts';
import { Vec3 } from 'cannon-es';
import { seeded } from '../src/training/evolution/Evolution.ts';
import { lookup } from '../src/training/evolution/Database.ts';
const input = { mx: 0, mz: 0, pull: false, aim: { x: 0, z: 0 } };
function step(r, n = 1) {
  for (let i = 0; i < n; i++) {
    r.step(input);
    r.session.collisions.events.length = 0;
  }
}
function game(start = 1, test = 34, level = 'normal', mission) {
  const r = new SurvivalRun({ mode: 'campaign', level, start, test, mission });
  r.prepare();
  r.timer = 0;
  step(r, 2);
  return r;
}
function kill(r, e) {
  const c = r.session.combat;
  while (e.alive) c.damage.hit(e, 5000, new Vec3(1, 0, 0), undefined, 40, 5000);
}
function accelerate(r) {
  if (r.selecting) {
    const ids = r.growth.offers;
    assert.ok(r.choose(ids.find((id) => lookup[id]?.tier === 3) ?? ids[0]));
    return;
  }
  const s = r.session;
  if (r.active) {
    for (const e of s.combat.enemies) kill(r, e);
    // Advance director clock only. Keep body ownership, contacts, death,
    // warnings, collision cleanup and all transitions on the normal path.
    r.elapsed += 0.32;
  } else r.timer = 0;
  step(r);
}
test('25 budgets, difficulty applied once, bounded endless data and 8 elite variants', () => {
  const counts = [
    4, 6, 8, 10, 5, 10, 12, 12, 15, 7, 14, 16, 18, 20, 9, 18, 22, 24, 26, 10,
    24, 28, 30, 35, 12,
  ];
  assert.deepEqual(
    counts.map((_, i) => wavePlan(i + 1, { level: 'normal' }).roster.length),
    counts
  );
  assert.deepEqual(
    new Set(game(19, 36).plan.roster.flatMap((o) => o.traits)),
    new Set(traits)
  );
  for (const [level, config] of Object.entries(levels)) {
    const r = game(1, 35, level);
    step(r, 130);
    const e = r.session.combat.enemies[0];
    assert.equal(e.hp, Math.round(45 * config.hp));
    assert.equal(e.spec.speed, 7.5 * config.speed);
    assert.equal(e.spec.interval, 1.2 * config.interval);
    r.session.combat.damage.hurt(10, new Vec3(), 0);
    assert.equal(r.session.player.hp, 100 - 10 * config.damage);
    const p = wavePlan(1000001, { mode: 'endless', level });
    assert.ok(
      p.cap <= config.cap &&
        p.hp <= 2.1 &&
        p.total <= 42 &&
        p.roster.every((e) => e.traits.length <= 2)
    );
  }
});
test('queue includes warnings, spawn validation, pause, no duplicate kills, death wins ties', () => {
  const r = game(),
    s = r.session,
    c = s.combat;
  assert.equal(c.living, 0);
  assert.equal(r.director.pending, 4);
  const first = r.director.warnings[0].pos;
  assert.ok(first.distanceTo(s.player.body.position) >= 12);
  r.pause(true);
  const time = r.stats.time;
  step(r, 240);
  assert.equal(r.stats.time, time);
  assert.equal(r.state, 'PAUSED');
  r.pause(false);
  s.player.body.position.copy(first);
  step(r, 125);
  assert.ok(c.enemies.every((e) => e.pos.distanceTo(first) > 11));
  for (const e of c.enemies) {
    kill(r, e);
    r.defeated(e);
  }
  assert.equal(r.stats.kills, c.enemies.length);
  step(r);
  assert.ok(r.active);
  s.player.hp = 0;
  r.director.queue = [];
  r.director.warnings = [];
  step(r);
  assert.equal(r.phase, 'GAME_OVER');
  assert.equal(r.stats.cleared, 0);
});
test('maintenance, shortage supply, optional missions and stage physics continuity', () => {
  const r = game(1, 38),
    s = r.session;
  s.player.hp = 50;
  r.step({ ...input, pull: true });
  const m = s.field.held[0];
  assert.ok(m);
  for (let i = 0; i < 80 && r.active; i++) accelerate(r);
  assert.equal(r.phase, 'WAVE_CLEAR');
  assert.equal(s.player.hp, 65);
  assert.equal(r.supplied, 8);
  assert.equal(r.stock.length, 8);
  const score = r.score;
  r.clear();
  assert.equal(r.score, score);
  assert.equal(s.player.hp, 65);
  step(r, 140);
  assert.equal(r.phase, 'UPGRADE_SELECTION');
  r.choose(r.growth.offers[0]);
  step(r);
  assert.equal(r.phase, 'INTERMISSION');
  assert.equal(r.timer < 12, true);
  assert.equal(s.combat.living, 0);
  r.skip();
  step(r);
  assert.equal(r.plan.n, 2);
  assert.equal(s, r.session);
  assert.ok(s.field.held.includes(m));
});
test('mission variations, harvest identity, timed cleanup, mandatory core loss', () => {
  for (let j = 0; j < 6; j++) {
    const r = game(14, 37, 'normal', j);
    if (j === 2) {
      step(r, 165);
      assert.ok(r.session.combat.enemies.some((e) => r.target(e)));
      r.damageCore(400);
      step(r);
      assert.equal(r.phase, 'GAME_OVER');
      continue;
    }
    if (j === 4) r.elapsed = r.plan.limit + 1;
    if (j === 5) {
      const m = r.session.arena.metals[0];
      r.collect(m);
      r.collect(m);
      assert.equal(r.harvest.size, 1);
    }
    for (let i = 0; i < 400 && r.active; i++) accelerate(r);
    assert.equal(r.phase, 'WAVE_CLEAR');
    if (j === 1) assert.ok(r.elapsed >= r.plan.limit);
    if (j >= 4) assert.equal(r.bonus, false);
  }
});
test('stranded enemies are recovered with HP intact, blocked spawn fails safely', () => {
  const r = game();
  step(r, 130);
  const e = r.session.combat.enemies[0];
  e.pos.set(60, 20, 60);
  r.director.inspect();
  const w = r.director.warnings.find((w) => w.recover === e);
  assert.ok(w);
  r.director.materialize(w);
  assert.ok(e.pos.length() < 45 && e.hp === 45);
  assert.equal(r.stats.kills, 0);
  const b = game();
  b.director.valid = () => false;
  for (let i = 0; i < 120 && !b.over; i++) accelerate(b);
  assert.equal(b.phase, 'GAME_OVER');
  assert.equal(b.stats.kills, 0);
  assert.equal(b.stats.cleared, 0);
});
for (const mode of ['campaign', 'endless'])
  test(
    'accelerated ' + mode + ' lifecycle, boss supports, rewards and disposal',
    () => {
      const r = new SurvivalRun({ mode, level: 'normal' }),
        events = [],
        ids = new Set();
      r.growth.rng = seeded(1);
      r.rewards.listeners.add((e) => {
        assert.ok(!ids.has(e.id));
        ids.add(e.id);
        events.push(e);
      });
      let peak = 0,
        peakBodies = 0;
      const limit = mode === 'campaign' ? 25 : 51;
      for (let i = 0; i < 16000 && !r.over && r.plan.n <= limit; i++) {
        const old = r.session,
          world = old.arena.physics.world;
        const c = old.combat;
        if (c.enemies.some((e) => e.boss && e.alive)) {
          kill(
            r,
            c.enemies.find((e) => e.boss)
          );
          assert.equal(r.director.queue.length, 0);
          assert.ok(r.director.warnings.every((w) => w.recover));
          const survivors = c.living;
          r.clear();
          assert.equal(r.active, survivors > 0 || r.director.pending > 0);
          assert.equal(r.reports.at(-1).won, true);
        }
        accelerate(r);
        peak = Math.max(peak, old.arena.metals.length);
        peakBodies = Math.max(peakBodies, world.bodies.length);
        if (old !== r.session) {
          assert.equal(world.bodies.length, 0);
          assert.equal(c.damage.bots.size, 0);
          assert.equal(old.run, undefined);
        }
        assert.ok(c.living <= r.plan.cap);
        assert.ok(r.rewards.seen.size < 200);
      }
      console.log(
        mode,
        r.phase,
        r.plan.n,
        'kills',
        r.stats.kills,
        'score',
        r.score,
        'peak metals',
        peak,
        'bodies',
        peakBodies
      );
      assert.equal(r.stats.cleared, limit, r.cause);
      assert.equal(r.stats.bosses, Math.floor(limit / 5));
      assert.equal(
        events.filter((e) => e.hook === 'onWaveClear').length,
        limit
      );
      assert.equal(
        events.filter((e) => e.hook === 'onUpgradeOpportunity').length,
        mode === 'campaign' ? 24 : limit
      );
      assert.equal(r.growth.count, mode === 'campaign' ? 24 : limit);
      assert.equal(
        events.filter((e) => e.hook === 'onStageClear').length,
        Math.floor(limit / 5)
      );
      assert.equal(r.over, mode === 'campaign');
      if (mode === 'campaign') {
        assert.equal(r.phase, 'VICTORY');
        assert.ok(
          Object.keys(r.growth.levels).some((id) => lookup[id].tier === 3)
        );
        let value;
        const store = { getItem: () => value, setItem: (_, v) => (value = v) };
        new Records(store).finish(r);
        const saved = new Records(store);
        assert.equal(saved.best(mode, 'normal').score, r.score);
        assert.ok(saved.meta.legend > 0);
      }
    }
  );

import { Records } from '../src/training/progression/Records.ts';
test('records isolated by mode and difficulty, once per result, migration, corrupt and blocked storage', () => {
  let value = '{bad';
  const storage = { getItem: () => value, setItem: (_, v) => (value = v) };
  const records = new Records(storage);
  const r = new SurvivalRun({ mode: 'campaign', level: 'normal' });
  r.stats.raw = 4521;
  r.stats.combo = 42;
  r.stats.time = 1400;
  r.finish('VICTORY');
  records.finish(r);
  records.finish(r);
  const b = new Records(storage);
  assert.equal(b.best('campaign', 'normal').plays, 1);
  assert.equal(b.best('campaign', 'normal').fastest, 1400);
  assert.equal(b.best('campaign', 'normal').score, 4521);
  assert.equal(b.best('campaign', 'hard').score, 0);
  assert.equal(b.best('endless', 'normal').score, 0);
  const dev = game();
  dev.fail('test');
  b.finish(dev);
  assert.equal(b.best('campaign', 'normal').plays, 1);
  value = JSON.stringify({
    version: 1,
    last: 'easy',
    campaign: { hard: { score: 50, wave: -1 } },
    volume: 500,
  });
  const migrated = new Records(storage);
  assert.equal(migrated.last, 'easy');
  assert.equal(migrated.best('campaign', 'hard').score, 50);
  assert.equal(migrated.best('campaign', 'hard').wave, 0);
  assert.equal(migrated.prefs.volume, 100);
  const blocked = new Records({
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  });
  assert.equal(blocked.write(), false);
});
test('a real core attacker and reinforced adversary retain distinct damage rules', () => {
  const r = game(14, 37, 'normal', 2);
  step(r, 170);
  const s = r.session,
    c = s.combat,
    e = c.enemies.find((e) => r.target(e));
  e.origin.copy(r.core);
  e.origin.z++;
  e.facing.set(0, 0, -1);
  e.range = 3;
  e.enter('ATTACK', 0.2);
  c.attack(e, 1 / 120);
  assert.ok(r.coreHp < 300);
  assert.equal(s.player.hp, 100);
  e.traits = ['REINFORCED'];
  e.armor = 80;
  e.hp = 100;
  c.damage.hit(e, 20, new Vec3(0, 0, 1), undefined, 40);
  assert.equal(e.hp, 89);
});

test('all elite traits operate on per-enemy copies without altering the next wave', () => {
  const r = game(19, 36),
    d = r.director,
    s = r.session,
    c = s.combat;
  d.warnings = [];
  d.queue = [];
  for (const trait of traits) {
    const order = { kind: 'gunner', traits: [trait], mark: false, boss: false };
    assert.equal(d.warn(order), true);
    d.materialize(d.warnings.pop());
  }
  const [boost, plate, swift, mag, core, regen, commander, jammer] = c.enemies;
  assert.equal(c.living, 8);
  assert.ok(boost.spec.interval < plate.spec.interval);
  assert.ok(
    plate.armor > 0 &&
      swift.spec.speed > mag.spec.speed &&
      mag.spec.resistance >= 0.92
  );
  regen.hp -= 5;
  regen.lastDamage = s.time - 5;
  const budget = regen.regen;
  c.update(regen, 1 / 120);
  assert.equal(regen.regen, budget - 1);
  c.update(regen, 1 / 120);
  assert.equal(regen.regen, budget - 1);
  commander.pos.copy(swift.pos);
  d.inspect();
  assert.ok(swift.commanded);
  kill(r, commander);
  assert.ok(!swift.commanded);
  jammer.pos.copy(s.player.body.position);
  const range = s.field.range;
  r.attacked(jammer);
  assert.equal(s.field.range, range * 0.8);
  r.stats.time += 2.1;
  assert.equal(s.field.range, range);
  kill(r, core);
  assert.equal(s.burst.chain.pending.length, 1);
  assert.equal(
    new SurvivalRun({ level: 'normal', mode: 'campaign' }).stats.kills,
    0
  );
});
test('stage replacement clears assembled mass and references, no replay of projectile damage', () => {
  const r = game(5, 39),
    s = r.session;
  s.combat.shots.pool[0].life = 1;
  for (let i = 0; i < 200 && r.active; i++) accelerate(r);
  assert.equal(s.combat.shots.pool[0].life, 0);
  assert.equal(r.phase, 'WAVE_CLEAR');
  r.timer = 0;
  step(r);
  r.choose(r.growth.offers[0]);
  assert.equal(r.phase, 'STAGE_CLEAR');
  const hp = s.player.hp,
    score = r.score;
  r.timer = 0;
  step(r);
  assert.equal(r.session.player.hp, hp);
  assert.equal(r.score, score);
  assert.equal(r.plan.stage.id, 2);
  assert.equal(r.session.field.held.length, 0);
  assert.equal(s.arena.physics.world.bodies.length, 0);
});

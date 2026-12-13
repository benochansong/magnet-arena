import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
import { Records } from '../src/training/progression/Records.ts';
import { Profile } from '../src/training/command/Profile.ts';
import { cards, builds, combos } from '../src/training/evolution/Database.ts';
import { base, apply, calculate } from '../src/training/evolution/Registry.ts';
import { seeded } from '../src/training/evolution/Evolution.ts';
import { levels, wavePlan } from '../src/training/progression/Campaign.ts';
import { plans } from '../src/training/titan/AssemblyConfig.ts';
import { attacks } from '../src/training/GameConfig.ts';
const neutral = { mx: 0, mz: 0, pull: false, aim: { x: 0, y: 1, z: -6 } };
function tick(s, input = neutral) {
  s.step(input);
  s.collisions.events.length = 0;
}
function integrity(s) {
  assert.ok(s.environment?.audit() ?? true);
  const owned = [
    ...s.field.held,
    ...s.titan.parts,
    ...s.titan.ammo,
    ...(s.run?.chief?.metals.held ?? []),
  ];
  assert.equal(new Set(owned).size, owned.length);
  for (const m of owned) assert.ok(s.arena.metals.includes(m));
  for (const b of s.arena.physics.world.bodies)
    for (const a of [b.position, b.velocity, b.angularVelocity, b.quaternion])
      assert.ok([a.x, a.y, a.z, a.w ?? 1].every(Number.isFinite));
}
test('109 110 111 frame grouping preserves 120Hz motion, costs, impacts and 5 launch modes', () => {
  for (const [attack] of attacks.entries()) {
    const snapshots = [30, 60, 120].map((fps) => {
      const s = new TrainingSession(48);
      let launches = 0;
      for (let frame = 0; frame < fps * 3; frame++) {
        for (let k = 0; k < 120 / fps; k++) {
          const i = (frame * 120) / fps + k;
          s.step({
            ...neutral,
            attack,
            mx: i < 60 ? 0.5 : 0,
            pull: i < 115,
            repel: i === 112,
            right: i >= 112 && i < 235,
            released: i === 235,
          });
          launches += s.collisions.events.filter(
            (e) => e.type === 'shot'
          ).length;
          s.collisions.events.length = 0;
        }
      }
      integrity(s);
      assert.ok(launches > 0, attacks[attack].name);
      return [
        launches,
        s.field.energy,
        s.field.heat,
        s.player.body.position.x,
        s.collisions.score,
        s.arena.targets.map((t) => t.hp),
      ];
    });
    assert.deepEqual(snapshots[0], snapshots[1]);
    assert.deepEqual(snapshots[1], snapshots[2]);
  }
});
test('110 112 assembly ownership, durability and run terminal cleanup across all eight plans', () => {
  for (const [i, plan] of plans.entries()) {
    const r = new SurvivalRun({
      mode: 'campaign',
      level: 'easy',
      start: 1,
      test: 56,
      practice: true,
    });
    const s = r.session,
      t = s.titan;
    t.index = i;
    const metals = s.arena.metals.filter((m) => m.mass === 15 || m.mass === 20);
    const sum = () => s.arena.metals.reduce((v, m) => v + m.mass, 0);
    const durability = () =>
      s.arena.metals.reduce((v, m) => v + m.durability, 0);
    const stock = sum(),
      health = durability();
    for (const m of metals.slice(0, 6)) s.field.take(m);
    t.begin();
    for (let j = 0; j < 320 && !t.online; j++) tick(s);
    assert.ok(t.online, plan.name + ' ' + t.ready);
    integrity(s);
    r.finish('GAME_OVER');
    assert.ok(
      !t.active && !s.shield.engaged && !s.field.held.length,
      plan.name
    );
    assert.equal(stock, sum());
    assert.ok(durability() <= health);
    integrity(s);
  }
});
test('113 every card first level changes the registry, valid max and synergy gates', () => {
  for (const c of cards) {
    const one = calculate({ [c.id]: 1 }),
      cap = calculate({ [c.id]: c.max + 5 });
    assert.notEqual(one[c.id], base[c.id], c.id);
    assert.equal(cap.l[c.id], c.max);
    assert.ok(Number.isFinite(cap[c.id]));
  }
  for (const x of combos) {
    const state = Object.fromEntries(x.needs.map((k) => [k, 1]));
    assert.ok(calculate(state).links.includes(x));
    for (const id of x.needs)
      assert.ok(!calculate({ ...state, [id]: 0 }).links.includes(x));
  }
});
test('113 114 eight growth families in the same 12s skirmish, shared input baseline', () => {
  for (const [i, name] of builds.entries()) {
    const r = new SurvivalRun({
      mode: 'campaign',
      level: 'normal',
      start: 1,
      test: 45 + i,
      practice: true,
    });
    const s = r.session;
    apply(s, r.growth.mods);
    for (const kind of [
      'scout',
      'striker',
      'guard',
      'gunner',
      'titan',
      'drone',
    ])
      s.combat.spawn(kind);
    for (let j = 0; j < 1440; j++) {
      const p = s.player.body.position;
      const near = s.combat.enemies
        .filter((e) => e.alive)
        .sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0];
      const aim = near?.pos ?? neutral.aim;
      tick(s, {
        ...neutral,
        aim,
        mx: Math.sin(j / 100) * 0.45,
        pull: j % 140 < 92,
        repel: j % 140 === 85,
        attack: 0,
        burstStart: j === 560,
        burstEnd: j === 780,
        dash: j === 400,
      });
    }
    integrity(s);
    console.log(
      'build-sample',
      name,
      JSON.stringify([
        r.stats.dealt,
        r.stats.taken,
        s.combat.damage.kills,
        s.player.hp,
        Math.round(s.field.energy),
      ])
    );
  }
});
test('114 115 116 117 118 119 balanced budgets and one 105-wave endless run, cleanup across 20 stage transitions', () => {
  for (const level of Object.keys(levels)) {
    for (const n of [1, 5, 16, 25, 31, 50, 100, 500, 10000]) {
      const plan = wavePlan(n, { mode: 'endless', level });
      assert.ok(plan.cap <= 25);
      assert.equal(plan.boss, n % 5 === 0);
      assert.ok(plan.roster.length >= 1);
    }
  }
  const r = new SurvivalRun({ mode: 'endless', level: 'normal', arena: 1 });
  r.growth.rng = seeded(15);
  let changes = 0,
    choices = 0,
    maxBodies = 0,
    maxMetals = 0,
    bosses = 0;
  for (let i = 0; i < 50000 && !r.over && r.plan.n <= 105; i++) {
    const s = r.session,
      c = s.combat;
    if (r.selecting) {
      const rev = r.growth.revision,
        id = r.growth.offers[0];
      assert.ok(r.choose(id, rev));
      assert.ok(!r.choose(id, rev));
      choices++;
      continue;
    }
    if (r.active) {
      for (const e of c.enemies) {
        if (e.boss && e.alive) bosses++;
        for (let tries = 0; e.alive && tries < 12; tries++)
          c.damage.hit(e, 50000, e.facing, undefined, 100, 50000);
        assert.ok(!e.alive);
      }
      r.elapsed += 0.4;
    } else r.timer = 0;
    r.step(neutral);
    s.collisions.events.length = 0;
    if (s !== r.session) {
      changes++;
      assert.equal(s.arena.physics.world.bodies.length, 0);
      assert.equal(s.combat.damage.bots.size, 0);
      continue;
    }
    if (i % 75 === 0) integrity(s);
    maxMetals = Math.max(maxMetals, s.arena.metals.length);
    maxBodies = Math.max(maxBodies, s.arena.physics.world.bodies.length);
    assert.ok(c.living <= r.plan.cap);
  }
  console.log('endurance', r.phase, r.plan.n, {
    changes,
    choices,
    bosses,
    maxMetals,
    maxBodies,
    upgrades: r.growth.count,
  });
  assert.equal(r.plan.n, 106);
  assert.equal(r.stats.cleared, 105);
  assert.equal(bosses, 21);
  assert.equal(changes, 21);
  assert.equal(choices, 105);
});
test('124 invalid data stays isolated and future schema cannot be overwritten', () => {
  let raw = JSON.stringify({
    version: 3,
    data: {
      'campaign/easy': { score: 31, wave: 'bad' },
      'campaign/hard': { score: 111 },
    },
    meta: { found: ['bad', 'force'] },
  });
  const store = { getItem: () => raw, setItem: (_, v) => (raw = v) };
  const rec = new Records(store);
  assert.equal(rec.best('campaign', 'easy').score, 31);
  assert.equal(rec.best('campaign', 'easy').wave, 0);
  assert.equal(rec.best('campaign', 'hard').score, 111);
  assert.deepEqual(rec.meta.found, ['force']);
  raw = '{"version":99}';
  assert.equal(new Records(store).write(), false);
  assert.equal(new Profile({ version: 99 }).commit(), false);
  assert.equal(raw, '{"version":99}');
});

test('110 recover a non-finite dynamic body in place without changing its owner or inventory', () => {
  const s = new TrainingSession(48),
    metals = s.arena.metals,
    m = metals[0],
    b = m.body;
  const before = metals.map((x) => x.mass);
  b.position.y = NaN;
  b.velocity.z = Infinity;
  b.quaternion.w = NaN;
  s.arena.constrain();
  assert.ok(b.position.almostEquals(m.spawn));
  assert.equal(b.quaternion.w, 1);
  tick(s);
  integrity(s);
  assert.deepEqual(
    metals.map((x) => x.mass),
    before
  );
  assert.equal(metals[0], m);
});

test('111 112 measured 8-second active combat samples by assembly, credited damage and hit windows', () => {
  for (const [index, plan] of plans.entries()) {
    const s = new TrainingSession(undefined, {
      scenario: 25 + index,
      level: 'normal',
      stress: false,
    });
    const t = s.titan,
      c = s.combat;
    const play = (input = {}) => tick(s, { ...neutral, ...input });
    for (let i = 0; i < 60; i++) play({ pull: true });
    play({ assemble: true });
    for (let i = 0; i < 360 && !t.online; i++) play();
    assert.ok(t.online);
    const hp = Math.round(t.data.hp);
    const hit = c.damage.hit.bind(c.damage);
    let damage = 0,
      windows = 0,
      inputCount = 0;
    const buckets = new Set();
    c.damage.hit = (e, raw, dir, credit, ...args) => {
      const before = e.hp;
      hit(e, raw, dir, credit, ...args);
      if (credit?.mode === 20 + index && before > e.hp) {
        damage += before - e.hp;
        buckets.add(windows);
      }
    };
    for (let i = 0; i < 960; i++) {
      const target = c.enemies
        .filter((e) => e.alive)
        .sort(
          (a, b) =>
            a.pos.distanceTo(s.player.body.position) -
            b.pos.distanceTo(s.player.body.position)
        )[0];
      const aim = target?.pos ?? neutral.aim;
      const cycle = i % 240;
      if (i % 120 === 0) windows++;
      const repel =
        t.online && target && (index === 4 ? cycle === 0 : i % 30 === 0);
      if (repel) inputCount++;
      play({
        aim,
        repel: !!repel,
        right: index === 4 && cycle < 114,
        released: index === 4 && cycle === 114,
        mz: i > 150 && i < 360 ? -0.5 : 0,
      });
    }
    console.log(
      'titan-sample',
      plan.name,
      JSON.stringify({
        hp,
        damage,
        windows: buckets.size,
        inputCount,
        structures: s.environment.stats.destroyed,
        kills: c.damage.kills,
      })
    );
    integrity(s);
  }
});

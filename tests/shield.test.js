import test from 'node:test';
import assert from 'node:assert/strict';
import { Vec3 } from 'cannon-es';
import { TrainingSession } from '../src/training/TrainingSession.ts';
import { config, attacks } from '../src/training/GameConfig.ts';
import { modes } from '../src/training/shield/ShieldConfig.ts';

const game = (scenario = 7, count = 48, stress = false) =>
  new TrainingSession(count, { scenario, level: 'normal', stress });
const tick = (s, cmd = {}) =>
  s.step({ mx: 0, mz: 0, pull: false, aim: { x: 0, z: -9 }, ...cmd });
function advance(s, n, cmd = {}) {
  for (let i = 0; i < n; i++) tick(s, cmd);
}
function form(mode = 0, scenario = 7) {
  const s = game(scenario);
  s.shield.mode = mode;
  tick(s, { shield: true });
  advance(s, 90);
  assert.ok(s.shield.formed);
  return s;
}
function place(m, x, y, z) {
  const b = m.body;
  b.position.set(x, y, z);
  b.previousPosition.copy(b.position);
  b.quaternion.set(0, 0, 0, 1);
  b.previousQuaternion.copy(b.quaternion);
  b.velocity.setZero();
  b.angularVelocity.setZero();
  b.wakeUp();
  b.aabbNeedsUpdate = true;
}
// Keep two real pieces at opposite sides. A clear line to the player exists
// only along the x axis. Run the normal projectile pool and world raycast.
function lane(mode = 0, scenario = 7) {
  const s = form(mode, scenario),
    f = s.field,
    h = s.shield;
  h.auto = false;
  const m = f.held.find((m) => m.id === 8);
  const other = f.held.find((m) => m.id === 5);
  for (const x of [...f.held])
    if (x !== m && x !== other) {
      h.drop(x);
      place(x, 18, 2, 18);
    }
  place(m, 0, 0.94, 0.6);
  place(other, 0, 1, 5.4);
  assert.equal(m.state, 'ORBITING');
  return { s, h, m, f, c: s.combat };
}
function shot(s, side = false, power = 7) {
  const { shots, damage } = s.combat;
  const b = shots.pool[0];
  b.life = 1;
  b.damage = power;
  b.pos.set(side ? -4 : 0, 0.94, side ? 3 : -1);
  b.v.set(side ? 18 : 0, 0, side ? 0 : 18);
  for (let i = 0; i < 32; i++) shots.step(1 / 120, damage);
  assert.equal(b.life, 0);
}

test('no fabrication, shared control ledger, activation, transition and release', () => {
  for (const n of [0, 1]) {
    const s = game(7, n);
    tick(s, { shield: true });
    assert.equal(s.shield.engaged, false);
    assert.equal(s.field.energy, 100);
  }
  const s = game(),
    h = s.shield,
    f = s.field;
  s.combat.enemies.forEach((e) => e.enter('DISABLED', 8));
  tick(s, { pull: true });
  const ids = f.held.map((m) => m.id);
  tick(s, { shield: true });
  assert.equal(h.state, 'FORMING');
  assert.equal(h.formed, false);
  assert.ok(ids.every((id) => f.held.some((m) => m.id === id)));
  assert.equal(f.held.length, 8);
  advance(s, 85);
  assert.ok(h.formed);
  const before = f.held[0].body.position.clone();
  advance(s, 18);
  assert.ok(f.held[0].body.position.distanceTo(before) > 0.55);
  for (const index of [1, 2, 3, 0]) {
    tick(s, { shieldMode: true });
    assert.equal(h.mode, index);
    assert.equal(h.state, 'RECONFIGURING');
    assert.equal(new Set(f.held).size, 8);
    assert.ok(f.mass <= config.capacity);
    advance(s, 56);
    assert.equal(h.state, 'ACTIVE');
  }
  tick(s, { shield: true });
  assert.equal(f.mass, 0);
  assert.equal(h.state, 'RELEASING');
  tick(s, { shield: true });
  assert.equal(h.engaged, false);
  assert.ok(
    s.arena.metals.every((m) => m.slot < 0 && m.body.collisionFilterGroup === 1)
  );
  advance(s, 122);
  assert.equal(h.state, 'INACTIVE');
});
test('mode preferences, formation radii, upkeep and slow focus rotation', () => {
  for (let i = 0; i < 4; i++) {
    const s = form(i),
      h = s.shield,
      f = s.field;
    if (i === 1) assert.ok(f.mass >= 90);
    if (i === 2) assert.ok(f.held[0].mass < 3);
    const first = f.held[0];
    assert.ok(
      first.body.position.distanceTo(s.player.body.position) >=
        modes[i].radius - 0.3
    );
    const energy = f.energy,
      heat = f.heat;
    advance(s, 30);
    assert.ok(Math.abs(energy - f.energy - h.cost / 4) < 1e-5);
    assert.ok(f.heat > heat);
    if (i === 3) {
      const prev = first.body.position.clone();
      for (let j = 0; j < 125; j++) {
        tick(s, { aim: { x: 0, z: 15 } });
        assert.ok(first.body.position.distanceTo(prev) < 0.32);
        prev.copy(first.body.position);
        assert.ok(prev.distanceTo(s.player.body.position) > 1);
      }
      assert.ok(f.held.every((m) => m.body.position.z > 3));
      assert.ok(h.perfectUntil > 1.4);
    }
  }
});
test('before arrival and through a gap shots pass, metal and cover each resolve once', () => {
  const early = game();
  tick(early, { shield: true });
  shot(early);
  assert.equal(early.player.hp, 93);
  assert.equal(early.shield.blocks, 0);
  const { s, m, h } = lane();
  shot(s);
  assert.equal(s.player.hp, 100);
  assert.equal(h.blocks, 1);
  assert.equal(h.perfects, 1);
  assert.ok(m.durability < 80 && m.durability > 73);
  const hp = m.durability;
  shot(s, true);
  assert.equal(s.player.hp, 93);
  assert.equal(h.blocks, 1);
  s.arena.physics.block(0, 1, -0.25, 1, 2, 0.12);
  shot(s);
  assert.equal(m.durability, hp);
  assert.equal(h.blocks, 1);
  const moving = lane();
  place(moving.m, 0.67, 0.94, 0.6);
  moving.m.body.previousPosition.x = 0.36;
  assert.equal(
    moving.h.collision.projectile(
      new Vec3(0, 0.94, 0.6),
      new Vec3(0, 0.94, 0.68),
      7,
      1
    ),
    true
  );
});
test('striker hits a real heavy piece, damaged parts eject, melee path and unblockable slam', () => {
  const { s, h, m, c } = lane(1, 8),
    e = c.enemies[0];
  place(e, 0, 0.85, -0.67);
  e.enter('ATTACK', 0.7);
  e.facing.set(0, 0, 1);
  e.origin.copy(e.pos);
  advance(s, 3);
  assert.equal(e.state, 'STAGGER');
  assert.equal(h.blocks, 1);
  assert.ok(m.durability < 80);
  const x = lane(0, 8),
    striker = x.c.enemies[0];
  x.m.durability = 2;
  place(striker, 0, 0.85, -0.67);
  striker.enter('ATTACK', 0.7);
  striker.facing.set(0, 0, 1);
  striker.origin.copy(striker.pos);
  advance(x.s, 3);
  assert.equal(x.m.slot, -1);
  assert.equal(x.m.magnetic, false);
  assert.ok(striker.chargeScale > 0);
  const y = lane(1, 4),
    t = y.c.enemies[0];
  t.origin.set(0, 1.36, 0);
  t.range = 3.5;
  t.facing.set(0, 0, 1);
  t.enter('ATTACK', 0.1);
  y.c.attack(t, 0.008);
  assert.equal(y.s.player.hp, 100);
  assert.equal(y.h.blocks, 1);
  t.slam = true;
  t.burst = 0;
  t.range = 6;
  y.c.attack(t, 0.008);
  assert.equal(y.s.player.hp, 78);
  assert.equal(y.h.blocks, 1);
});
test('counter threshold, bonus on physical impact only, one consumption and timeout', () => {
  const { s, h, m, f, c } = lane();
  h.perfectUntil = -1;
  for (let i = 0; i < 8; i++) shot(s);
  assert.equal(h.charge, 64);
  assert.equal(h.state, 'COUNTER_READY');
  const e = c.enemies[0];
  place(e, 0, 0.7, -3.2);
  e.enter('DISABLED', 2);
  const hp = e.hp;
  tick(s, { attack: 0, repel: true, aim: { x: 0, y: 0.8, z: -3.2 } });
  assert.equal(m.state, 'LAUNCHED');
  assert.equal(m.power, 1.35);
  assert.equal(e.hp, hp);
  assert.equal(h.charge, 0);
  assert.equal(h.counters, 1);
  assert.equal(h.count, 1);
  advance(s, 36);
  assert.ok(e.hp < hp);
  const last = f.held[0];
  tick(s, { repel: true });
  assert.equal(last.power, 1);
  assert.equal(h.engaged, false);
  const a = lane();
  a.h.perfectUntil = -1;
  for (let i = 0; i < 8; i++) shot(a.s);
  a.c.enemies.forEach((e) => e.enter('DISABLED', 9));
  a.f.cooldown = 0.5;
  tick(a.s, { repel: true });
  assert.ok(a.h.ready);
  advance(a.s, 602);
  assert.equal(a.h.charge, 0);
});
test('durability persists, no mass multiplication, manual and automatic rebuild', () => {
  const { s, h, m, f } = lane();
  const n = s.arena.metals.length;
  h.perfectUntil = -1;
  shot(s);
  assert.equal(m.durability, 73);
  h.drop(m);
  assert.equal(m.durability, 73);
  advance(s, 5);
  assert.equal(h.count, 1);
  h.nextFill = 0;
  tick(s, { pull: true });
  assert.equal(h.count, 2);
  h.auto = true;
  h.nextFill = 0;
  tick(s);
  assert.ok(h.count >= 3);
  const part = f.held[0];
  h.wear(part, 500);
  assert.equal(part.magnetic, false);
  assert.equal(part.durability, 0);
  assert.equal(s.arena.metals.length, n);
  assert.equal(f.reason(part, s.player, s.arena), '파손');
});
test('all five shield launches use normal costs, locks and recapture delay', () => {
  for (let attack = 0; attack < 5; attack++) {
    const s = form(),
      f = s.field,
      h = s.shield;
    h.auto = false;
    const list = [...f.held],
      energy = f.energy;
    tick(s, { attack, repel: true, right: true });
    if (attack === 3) {
      advance(s, 103, { right: true });
      tick(s, { released: true });
    }
    const fired = list.filter(
      (m) => m.state === 'LAUNCHED' || m.state === 'IMPACTED'
    );
    assert.equal(fired.length, [1, 1, 5, 1, 8][attack]);
    assert.ok(
      f.cooldown > 0 && energy - f.energy >= attacks[attack].cost - 1e-6
    );
    assert.ok(fired.every((m) => m.slot === -1 && m.safeUntil > s.time));
    if (attack === 3)
      assert.equal(fired[0].mass, Math.max(...list.map((m) => m.mass)));
    assert.equal(h.engaged, attack !== 4);
    if (attack === 1) {
      advance(s, 17, { right: true });
      assert.equal(h.count, 6);
    }
  }
});
test('blade hits only physical contacts and caps hits per robot', () => {
  const s = form(2, 9),
    c = s.combat,
    h = s.shield;
  assert.equal(c.damage.combo, 0);
  advance(s, 380);
  assert.ok(c.damage.peak > 0 && h.collision.hits.size > 0);
  const e = c.enemies.find((e) => e.alive);
  const m = s.field.held[0];
  h.collision.hits.clear();
  const start = e.hp;
  for (let n = 0; n < 80; n++) h.collision.contact(e, m, 100);
  assert.ok(start > e.hp && start - e.hp <= 26);
});
test('mobility, orbit safety, obstruction detachment and aerial scatter', () => {
  const s = form(),
    h = s.shield;
  tick(s, { grapple: true, anchor: 5 });
  advance(s, 24);
  assert.ok(s.player.fast && h.formed);
  tick(s, { dash: true });
  tick(s, { dash: true, mx: 1 });
  advance(s, 10);
  assert.ok(s.player.dashing && h.formed);
  advance(s, 40);
  tick(s, { vault: true });
  advance(s, 18);
  assert.ok(!s.player.grounded && h.formed);
  tick(s, { attack: 2, repel: true });
  assert.ok(s.arena.metals.some((m) => m.airShot && m.movingShot));
  const x = form(3);
  x.shield.auto = false;
  const part = x.field.held[0];
  x.arena.physics.block(0, 2, 2, 14, 4, 0.6);
  advance(x, 72);
  assert.equal(part.slot, -1);
  assert.ok(part.body.position.z < 2);
});
test('exhaustion, overload recovery and terminal cleanup', () => {
  for (const action of ['energy', 'heat', 'death']) {
    const s = form();
    if (action === 'energy') s.field.energy = 0.001;
    if (action === 'heat') s.field.heat = 100;
    if (action === 'death') s.player.hp = 0;
    tick(s);
    assert.equal(s.shield.state, 'COLLAPSED');
    assert.equal(s.field.held.length, 0);
    if (action === 'death') assert.equal(s.combat.result, 'loss');
    if (action === 'heat') {
      tick(s, { shield: true });
      assert.ok(!s.shield.engaged && s.field.lock > 0);
      advance(s, 250);
      assert.equal(s.field.lock, 0);
    }
    if (action === 'energy') {
      advance(s, 145);
      assert.ok(s.field.energy > 0);
    }
  }
});
test('shield stress with 36 enemies, 112 metals, repeated formation, mobility and volley', (t) => {
  const s = game(12, 112, true),
    h = s.shield,
    w = s.arena.physics.world;
  let peakBodies = w.bodies.length,
    maxShots = 0,
    maxParts = 0,
    formed = 0,
    volleys = 0;
  for (let i = 0; i < 120 * 40; i++) {
    const n = i % 600;
    if (n === 0) h.mode = (i / 600) % 4;
    // Sustain the load independently of pilot survival and the energy budget.
    s.player.hp = 100;
    if (n === 0) s.field.energy = 100;
    tick(s, {
      shield: n === 0 || (n === 490 && h.engaged),
      dash: n === 152,
      vault: n === 250,
      sprint: true,
      mx: Math.sin(i / 100),
      mz: Math.cos(i / 100),
      repel: n === 412 && i % 1200 < 600,
      attack: 4,
    });
    if (h.formed && n === 125) formed++;
    if (s.field.firedAt === s.time) volleys++;
    s.collisions.events.length = 0;
    peakBodies = Math.max(peakBodies, w.bodies.length);
    maxParts = Math.max(maxParts, h.count);
    maxShots = Math.max(
      maxShots,
      s.combat.shots.pool.filter((b) => b.life > 0).length
    );
    assert.equal(new Set(s.field.held).size, s.field.held.length);
    assert.ok(s.field.held.length <= 8 && s.field.mass <= 120);
    for (const m of s.field.held)
      assert.ok(
        m.speed <= config.topSpeed + 1e-6 &&
          Number.isFinite(m.body.position.length())
      );
    assert.ok(s.arena.metals.length <= 115 + 72);
  }
  t.diagnostic(
    JSON.stringify({
      peakBodies,
      maxShots,
      maxParts,
      formed,
      volleys,
      blocks: h.blocks,
      kills: s.combat.damage.kills,
    })
  );
  assert.equal(maxParts, 8);
  assert.ok(formed >= 2 && maxShots > 1 && volleys >= 1);
  s.arena.physics.dispose();
  assert.equal(w.bodies.length, 0);
});

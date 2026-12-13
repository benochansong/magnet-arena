import { test, expect } from '@playwright/test';
// Assisted integration tests. Inputs and game events are injected, never tutorial progress.
test('123 all twelve lesson gates with controlled physics, attacks and assisted state', async ({
  page,
}) => {
  test.setTimeout(200000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (let n = 1; n <= 12; n++) {
    await page.goto('/?mode=lesson&qa&n=' + n);
    await page.waitForFunction(() => window.trainingQA?.session.time > 0.2);
    const outcome = await page.evaluate(async (n) => {
      const q = trainingQA,
        s = q.session,
        r = s.run,
        t = q.tutor,
        c = s.combat,
        f = s.field,
        p = s.player,
        h = s.shield,
        b = s.burst,
        a = s.titan,
        env = s.environment;
      const aim = { x: 0, z: -1 };
      let seen = 0;
      const check = (title, fn) => {
        const before = t.step;
        s.collisions.events.length = 0;
        fn();
        t.draw(s, q.scene.camera.camera, aim, true);
        s.collisions.events.length = 0;
        if (t.step !== before + 1)
          throw Error(
            'Lesson ' +
              n +
              ' at ' +
              before +
              ' / ' +
              title +
              ' / ' +
              document.getElementById('goal').innerText
          );
        seen++;
      };
      const target = () => c.enemies.find((e) => e.alive);
      function spawn() {
        s.time += 2;
        t.draw(s, q.scene.camera.camera, aim, true);
      }
      const credit = (mode) => ({
        until: s.time + 1,
        depth: 0,
        mode,
        air: false,
        fast: false,
        counter: false,
      });
      function hit(mode, damage = 1, mass = 35) {
        const e = target();
        c.damage.hit(e, damage, e.facing, credit(mode), mass, 5000);
      }
      const pull = (m) => {
        m.body.position.set(1, 1, 3);
        f.take(m);
        f.grace = 5;
      };
      const refill = () => {
        f.energy = f.mods.energy;
        f.heat = 0;
        f.cooldown = 0;
        f.lock = 0;
      };
      const assemble = (index) => {
        refill();
        a.index = index;
        a.cooldown = 0;
        for (const m of s.arena.metals.filter(
          (m) => m.mass === 15 || m.mass === 20
        )) {
          if (f.held.length >= 6) break;
          if (!f.held.includes(m)) pull(m);
        }
        a.begin();
        for (let i = 0; i < 360 && !a.online; i++)
          s.step({ mx: 0, mz: 0, aim, pull: false });
        if (!a.online)
          throw Error(
            'Assembly ' + index + ' ' + a.state + ' ' + a.ready + ' ' + f.mass
          );
      };
      const dismantle = () => {
        a.end(true);
        t.draw(s, q.scene.camera.camera, aim, true);
        a.finish();
      };
      if (t.done || t.step !== 0) throw Error('early completion ' + n);
      switch (n) {
        case 1:
          for (const [x, z] of [
            [4, 3],
            [4, 7],
          ]) {
            p.body.position.set(x, 0.55, z);
            t.draw(s, q.scene.camera.camera, aim, true);
          }
          check('third gate', () => p.body.position.set(-2, 0.55, 7));
          check('aim', () => {});
          check('sprint', () => {
            p.state = 'SPRINT';
            p.body.position.set(0, 0.55, 4);
          });
          break;
        case 2:
          check('small', () =>
            s.arena.metals
              .filter((m) => m.mass <= 5)
              .slice(0, 3)
              .forEach(pull)
          );
          check('medium', () => pull(s.arena.metals.find((m) => m.mass === 8)));
          t.draw(s, q.scene.camera.camera, aim, true);
          document.getElementById('ack').click();
          break;
        case 3:
          for (let i = 0; i < 2; i++) {
            hit(0, 1000);
            t.draw(s, q.scene.camera.camera, aim, true);
            s.collisions.events.length = 0;
            spawn();
          }
          check('third normal', () => hit(1, 1000));
          spawn();
          check('heavy', () => hit(3));
          break;
        case 4:
          check('precise', () => {
            f.pullMode = 1;
            pull(s.arena.metals[0]);
          });
          for (let i = 0; i < 5; i++)
            check('mode ' + i, () => {
              if (i === 4) {
                pull(s.arena.metals[1]);
                f.attack = 4;
                f.fire({ aim }, p, s.arena, s.collisions);
              }
              hit(i, 20);
            });
          break;
        case 5:
          for (const anchor of s.arena.course.anchors.slice(0, 2)) {
            p.route = { anchor };
            p.body.velocity.x = 5;
            t.draw(s, q.scene.camera.camera, aim, true);
          }
          check(
            'three anchors',
            () => (p.route = { anchor: s.arena.course.anchors[2] })
          );
          check('crate', () => {
            p.state = 'VAULT';
            p.grounded = false;
            p.body.position.set(-7, 2, 20);
          });
          check('evade', () => {
            p.state = 'REPEL_DASH';
            c.shots.pool[0].life = 1;
            c.shots.pool[0].pos.copy(p.body.position);
          });
          check('moving shot', () => {
            pull(s.arena.metals[0]);
            f.fire({ aim }, p, s.arena, s.collisions);
          });
          break;
        case 6:
          check('formation', () => h.start());
          check('projectiles', () => {
            h.projectiles = 3;
          });
          check('perfect', () => h.reward(8, true, f.held[0]));
          check('shield launch', () => {
            f.attack = 0;
            f.fire({ aim }, p, s.arena, s.collisions);
          });
          break;
        case 7:
          check('pulse', () => b.cast());
          check('vortex', () => {
            refill();
            b.cooldown = 0;
            b.mode = 2;
            b.target.copy(s.arena.metals[0].body.position);
            b.cast();
            b.vortex.tick(b, 1 / 120);
          });
          check('full', () => {
            refill();
            b.cooldown = 0;
            b.mode = 0;
            b.level = 1;
            b.cast();
          });
          check('chain', () => {
            b.chain.best = 2;
          });
          break;
        case 8: {
          const wall = env.structures.find((o) => o.site.kind === 'wall');
          check('detach', () => env.release(wall.parts[1], true));
          check('wall', () =>
            env.strike({
              p: wall.parts[0],
              damage: 5000,
              dir: p.facing,
              cause: 'metal',
            })
          );
          check('recover', () => env.recycle(wall.parts[1].metal));
          check('reuse', () =>
            env.reward(wall.parts[1].metal, target(), credit(0))
          );
          break;
        }
        case 9:
          check('hammer', () => assemble(0));
          check('hammer kill', () => hit(20, 5000));
          check('reclaim', dismantle);
          check('rebuild', () => assemble(2));
          break;
        case 10:
          assemble(5);
          check('golem', () => hit(25, 20));
          check('stop', dismantle);
          check('armor', () => assemble(7));
          check('armor kill', () => hit(27, 5000));
          break;
        case 11:
          for (let i = 0; i < 1600 && !r.selecting; i++) {
            if (r.active) {
              r.elapsed += 0.2;
              for (const e of c.enemies)
                if (e.alive)
                  c.damage.hit(e, 5000, e.facing, undefined, 100, 5000);
            } else r.timer = 0;
            r.step({ mx: 0, mz: 0, aim, pull: false });
          }
          check('wave', () => {});
          check('launch', () => r.choose('launch'));
          check('build', () => document.getElementById('build-info').click());
          break;
        case 12:
          check('mixed team', () => {
            hit(0, 5000);
            hit(0, 5000);
          });
          check('finish', () => hit(1, 5000));
          break;
      }
      return {
        n,
        seen,
        done: t.done,
        record: localStorage.getItem('magnet-arena:command'),
      };
    }, n);
    console.log('lesson-check', n, outcome.done);
    expect(outcome.done).toBe(true);
    expect(outcome.record).toBeNull();
  }
  expect(errors).toEqual([]);
});

import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
test('120 controlled 1080p quality sweep and combat counters', async ({
  page,
}) => {
  const label = process.env.ARENA_PROFILE;
  test.skip(!label);
  test.setTimeout(260000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  mkdirSync('comparison.local/' + label, { recursive: true });
  const errors = [],
    results = {};
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [name, tier, count] of [
    ['low', 0, 10],
    ['medium', 1, 10],
    ['high', 2, 10],
    ['ultra', 3, 10],
    ['wave', 1, 20],
    ['mass', 1, 30],
    ['collapse', 1, 20],
    ['burst', 1, 20],
    ['armor', 1, 12],
    ['golem', 1, 12],
    ['overdrive', 1, 0],
  ]) {
    const boss = name === 'overdrive';
    await page.goto(
      '/?mode=campaign&qa&test=' + (boss ? '74' : '56&practice=1')
    );
    if (boss) {
      await page.selectOption('#boss-pick', '4');
      await page.selectOption('#phase-pick', '4');
    }
    await page.click('#deploy');
    await page.waitForFunction(() => window.trainingQA?.session.time > 0.25);
    if (boss) await page.waitForFunction(() => trainingQA.session.run.chief);
    await page.evaluate(
      async ({ name, tier, count }) => {
        const q = trainingQA,
          s = q.session,
          c = s.combat,
          r = s.run,
          h = document.querySelector('#quality');
        h.value = String(tier);
        h.dispatchEvent(new Event('change', { bubbles: true }));
        s.player.invulnerableFor = 90;
        for (let i = 0; i < count; i++)
          c.spawn(
            ['scout', 'striker', 'gunner', 'guard', 'drone', 'titan'][i % 6]
          );
        if (name === 'mass') {
          r.director.supply(64, true);
          for (const o of s.environment.structures.slice(0, 5))
            s.environment.strike({
              p: o.parts[0],
              damage: 5000,
              dir: s.player.facing,
              cause: 'metal',
            });
        }
        if (name === 'armor' || name === 'golem') {
          s.titan.index = name === 'armor' ? 7 : 5;
          for (const m of s.arena.metals
            .filter((m) => m.mass === 15 || m.mass === 20)
            .slice(0, 6))
            s.field.take(m);
          s.titan.begin();
        }
        if (name === 'overdrive') {
          const { patterns } = await import('/src/training/boss/Patterns.ts');
          const b = r.chief;
          b.startCast(
            patterns[4][3].find((p) => p.shape === 'ultimate') ??
              patterns[4][3][0]
          );
        }
        window.aiTime = 0;
        const before = c.before.bind(c);
        c.before = (dt) => {
          const now = performance.now();
          before(dt);
          window.aiTime += performance.now() - now;
        };
      },
      { name, tier, count }
    );
    await page.waitForTimeout(
      name === 'golem' || name === 'armor' ? 2100 : 700
    );
    const sample = await page.evaluate(async (name) => {
      const q = trainingQA,
        s = q.session,
        r = q.scene.renderer,
        c = s.combat;
      const gl = r.getContext(),
        debug = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
      if (name === 'collapse')
        for (const o of s.environment.structures.slice(0, 5))
          s.environment.strike({
            p: o.parts[0],
            damage: 5000,
            dir: s.player.facing,
            cause: 'metal',
          });
      if (name === 'burst') {
        s.burst.level = 1;
        s.burst.cast();
      }
      const start = await new Promise(requestAnimationFrame),
        frames = [];
      let last = start,
        bodies = 0,
        particles = 0,
        heap = 0,
        calls = 0,
        metals = 0,
        bots = 0,
        ability = false,
        phase = '';
      window.aiTime = 0;
      while (last - start < 3800) {
        const now = await new Promise(requestAnimationFrame);
        frames.push(now - last);
        last = now;
        bodies = Math.max(bodies, s.arena.physics.world.bodies.length);
        metals = Math.max(metals, s.arena.metals.length);
        particles = Math.max(
          particles,
          q.flux.pool.filter((p) => p.t > 0).length
        );
        bots = Math.max(bots, c.living);
        heap = Math.max(heap, performance.memory?.usedJSHeapSize ?? 0);
        calls = Math.max(calls, r.info.render.calls);
        ability ||= s.titan.online;
        if (s.run.chief?.cast?.name === 'FINAL OVERDRIVE')
          phase = 'FINAL OVERDRIVE';
      }
      frames.sort((a, b) => a - b);
      const n = frames.length,
        worst = frames.slice(-Math.ceil(n / 100)),
        ms = (last - start) / n;
      return {
        name,
        gpu,
        fps: 1000 / ms,
        onePercent: (1000 * worst.length) / worst.reduce((a, b) => a + b),
        ms,
        p95: frames[Math.floor(n * 0.95)],
        calls,
        metals,
        bodies,
        bots,
        heap,
        particles,
        ai: window.aiTime / n,
        ratio: r.getPixelRatio(),
        ability,
        phase,
        audit: s.environment.audit(),
        destroyed: s.environment.stats.destroyed,
        casts: s.burst.casts,
        chain: s.burst.chain.best,
        quality: q.scene.pipeline.tier,
      };
    }, name);
    results[name] = sample;
    console.log(
      'bench',
      name,
      Math.round(sample.fps),
      sample.metals,
      sample.bots
    );
    writeFileSync(
      'comparison.local/' + label + '/performance.json',
      JSON.stringify(results, null, 2)
    );
    await page.screenshot({
      path: 'comparison.local/' + label + '/' + name + '.png',
    });
    expect.soft(sample.audit).toBe(true);
    expect.soft(sample.quality).toBe(tier);
    if (name === 'mass') expect.soft(sample.metals).toBeGreaterThanOrEqual(140);
    if (name === 'armor' || name === 'golem')
      expect.soft(sample.ability).toBe(true);
    if (name === 'collapse') expect.soft(sample.destroyed).toBeGreaterThan(1);
    if (name === 'burst') expect.soft(sample.casts).toBeGreaterThan(0);
    if (name === 'overdrive') expect.soft(sample.phase).toBe('FINAL OVERDRIVE');
  }
  expect(errors).toEqual([]);
});

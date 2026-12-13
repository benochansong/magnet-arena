import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
test('offline challenge selection and recommended kit', async ({
  page,
}, info) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.screenshot({ path: info.outputPath('start12.png') });
  await page.locator('.boss-link').click();
  await expect(page.locator('#boss-pick option')).toHaveCount(5);
  await page.selectOption('#boss-pick', '4');
  await expect(page.locator('#advice')).toContainText('24회');
  await page.selectOption('#kit', '1');
  await page.screenshot({ path: info.outputPath('challenge.png') });
  await page.locator('#deploy').click();
  await expect(page.locator('#leader')).toContainText('MAGNET OVERLORD', {
    timeout: 20000,
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings')).toBeVisible();
});
for (let i = 0; i < 5; i++)
  test(
    'boss encounter ' + i + ' telegraph, animation and cleanup',
    async ({ page }, info) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/?mode=campaign&qa&test=' + (65 + i));
      if (i === 4) await page.selectOption('#phase-pick', '4');
      await page.locator('#deploy').click();
      await page.waitForFunction(() => window.trainingQA?.session.run?.chief);
      await page.evaluate(() => {
        const s = trainingQA.session,
          b = s.run.chief;
        b.e.pos.set(0, 1.38, -4);
        b.e.body.aabbNeedsUpdate = true;
        s.player.invulnerableFor = 20;
      });
      await page.waitForFunction(
        () => trainingQA.session.run.chief.state === 'TELEGRAPH'
      );
      await expect(page.locator('#boss-readout')).toBeVisible();
      await page.screenshot({ path: info.outputPath('boss' + i + '.png') });
      await page.keyboard.down('KeyQ');
      await page.waitForTimeout(360);
      await page.keyboard.up('KeyQ');
      const metrics = await page.evaluate(async () => {
        const s = trainingQA.session,
          b = s.run.chief,
          start = await new Promise(requestAnimationFrame),
          frames = [];
        let last = start,
          bots = 0,
          peak = 0;
        while (last - start < 3200) {
          const now = await new Promise(requestAnimationFrame);
          frames.push(now - last);
          last = now;
          bots = Math.max(bots, s.combat.living);
          peak = Math.max(peak, s.arena.metals.length);
        }
        return {
          name: b.e.spec.name,
          phase: b.phase,
          history: b.history,
          bots,
          peak,
          audit: s.environment.audit(),
          fps: Math.round((1000 * frames.length) / (last - start)),
          p95: frames.sort((a, b) => a - b)[Math.floor(frames.length * 0.95)],
        };
      });
      console.log('boss-render', JSON.stringify(metrics));
      expect(metrics.audit).toBe(true);
      await page.evaluate(() => {
        const r = trainingQA.session.run,
          c = r.session.combat;
        for (const e of c.enemies)
          if (e.alive) c.damage.hit(e, 100000, e.facing, undefined, 60, 100000);
      });
      await expect(page.locator('#outcome')).toContainText(
        'CHALLENGE COMPLETE',
        { timeout: 17500 }
      );
      await expect(page.locator('#outcome')).toContainText('저장 제외');
      expect(errors).toEqual([]);
    }
  );
test('campaign ending before victory, fresh restart and no wave 26', async ({
  page,
}, info) => {
  await page.goto('/?mode=campaign&qa&test=75');
  await page.fill('#jump', '25');
  await page.locator('#deploy').click();
  await page.waitForFunction(() => window.trainingQA?.session.run?.chief);
  await page.evaluate(() => {
    const b = trainingQA.session.run.chief;
    b.s.combat.damage.hit(b.e, 50000, b.e.facing, undefined, 200, 50000);
  });
  await expect(page.locator('#brief')).toContainText(
    'SYSTEM CONTROL RESTORED',
    { timeout: 10000 }
  );
  await page.screenshot({ path: info.outputPath('ending.png') });
  await expect(page.locator('#outcome')).toContainText('CAMPAIGN COMPLETE', {
    timeout: 12500,
  });
  await page.screenshot({ path: info.outputPath('victory.png') });
  expect(await page.evaluate(() => trainingQA.session.run.plan.n)).toBe(25);
  await page.locator('#retry').click();
  expect(await page.evaluate(() => trainingQA.session.run.reports.length)).toBe(
    0
  );
});

test('overlord clash, combined destruction and restart retention sample', async ({
  page,
}, info) => {
  test.setTimeout(110000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=campaign&qa&test=72');
  await page.locator('#deploy').click();
  await page.waitForFunction(() => window.trainingQA?.session.run);
  await page.evaluate(() => {
    const s = trainingQA.session,
      r = s.run;
    r.growth.preset(53);
    s.player.invulnerableFor = 40;
  });

  await page.waitForFunction(() => trainingQA.session.run.chief);
  const result = await page.evaluate(async () => {
    const s = trainingQA.session,
      r = s.run,
      c = s.combat,
      b = r.chief;
    const { patterns } = await import('/src/training/boss/Patterns.ts');
    const { apply } = await import('/src/training/evolution/Registry.ts');
    apply(s, r.growth.mods);
    s.titan.index = 5;
    for (const metal of s.arena.metals
      .filter((m) => m.mass === 15 || m.mass === 20)
      .slice(0, 8))
      s.field.take(metal);
    s.titan.begin();
    r.director.supply(64, true);
    for (let k = 0; k < 30; k++) c.spawn(k % 2 ? 'scout' : 'gunner');
    b.e.pos.set(0, 1.4, -4);
    b.e.body.aabbNeedsUpdate = true;
    b.startCast(patterns[4][2][4]);
    const start = await new Promise(requestAnimationFrame),
      frames = [];
    let last = start,
      metals = 0,
      bots = 0,
      both = false,
      cast = false;
    while (last - start < 6700) {
      const t = await new Promise(requestAnimationFrame);
      frames.push(t - last);
      last = t;
      metals = Math.max(metals, s.arena.metals.length);
      bots = Math.max(bots, c.living);
      both ||= !!s.titan.weapon.golem && b.metals.weapon === 'OVERLORD GOLEM';
      if (!cast && last - start > 2600) {
        cast = true;
        for (const o of s.environment.structures.slice(0, 4))
          s.environment.strike({
            p: o.parts[0],
            damage: 5000,
            dir: b.e.facing,
            cause: 'metal',
          });
        s.burst.level = 1;
        s.burst.cast();
      }
    }
    return {
      both,
      bots,
      metals,
      casts: s.burst.casts,
      destroyed: s.environment.stats.destroyed,
      chain: s.burst.chain.best,
      owners: b.metals.held.every(
        (m) => !s.field.held.includes(m) && !s.titan.parts.includes(m)
      ),
      audit: s.environment.audit(),
      fps: Math.round((1000 * frames.length) / (last - start)),
      p95: frames.sort((a, b) => a - b)[Math.floor(frames.length * 0.95)],
    };
  });
  console.log('boss-stress', JSON.stringify(result));
  expect(result.both).toBe(true);
  expect(result.audit && result.owners).toBe(true);
  expect(result.metals).toBeGreaterThanOrEqual(150);
  const cdp = await page.context().newCDPSession(page),
    sample = [];
  for (let i = 1; i <= 10; i++) {
    await page.keyboard.press('Escape');
    await page.locator('#restart').click();
    await page.waitForFunction(
      () => trainingQA.session.time > 0.05 && trainingQA.session.time < 2
    );
    if ([1, 5, 10].includes(i)) {
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage'),
        dom = await cdp.send('Memory.getDOMCounters');
      sample.push({
        i,
        heap: heap.usedSize,
        listeners: dom.jsEventListeners,
        nodes: dom.nodes,
      });
    }
  }
  console.log('restart-sample', JSON.stringify(sample));
  expect(errors).toEqual([]);
});

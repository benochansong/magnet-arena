import { test, expect } from '@playwright/test';
test('tear by cursor, launch, collapse warning, pause and restart', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=combat&qa');
  await page.locator('[data-scenario="20"]').click();
  await page.keyboard.press('KeyG');
  await page.mouse.move(640, 290);
  await expect(page.locator('#part-info')).toContainText('분리 가능');
  await page.mouse.down();
  await page.waitForFunction(
    () => trainingQA.session.environment.progress > 0.28
  );
  await page.screenshot({ path: info.outputPath('tear.png') });
  await page.waitForFunction(
    () => trainingQA.session.environment.stats.torn === 1
  );
  await page.mouse.up();
  expect(
    await page.evaluate(() => trainingQA.audio.lastPlayed.has('METAL TEARING'))
  ).toBe(true);
  await page.mouse.click(640, 290, { button: 'right' });
  await page.evaluate(() => {
    const env = trainingQA.session.environment;
    env.strike({
      p: env.structures[2].parts[0],
      damage: 999,
      dir: env.structures[2].center.clone().unit(),
      cause: 'test',
    });
  });
  await expect(page.locator('#hazard')).toContainText('붕괴');
  await page.screenshot({ path: info.outputPath('danger.png') });
  await page.keyboard.press('Escape');
  const read = () => page.evaluate(() => trainingQA.session.time);
  const t = await read();
  await page.waitForTimeout(500);
  expect(await read()).toEqual(t);
  await page.locator('#resume').click();
  await page.waitForFunction(
    () => trainingQA.session.environment.stats.destroyed > 0
  );
  await page.keyboard.press('Escape');
  await page.locator('#restart').click();
  expect(
    await page.evaluate(() => trainingQA.session.environment.percent)
  ).toBe(0);
  expect(errors).toEqual([]);
});
for (const stress of [false, true])
  test('arena collapse frame sample stress=' + stress, async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?mode=combat&qa' + (stress ? '&stress' : ''));
    await page.locator('[data-scenario="24"]').click();
    await page.keyboard.down('KeyQ');
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => trainingQA.session.burst.level >= 1);
    const [metrics] = await Promise.all([
      page.evaluate(async () => {
        const s = trainingQA.session,
          env = s.environment,
          renderer = trainingQA.scene.renderer;
        const before = s.arena.metals.filter((m) => m.magnetic).length;
        const start = await new Promise(requestAnimationFrame),
          frames = [];
        let last = start,
          active = 0,
          total = 0,
          bodies = 0;
        while (last - start < 5000) {
          const t = await new Promise(requestAnimationFrame);
          frames.push(t - last);
          last = t;
          active = Math.max(
            active,
            s.arena.metals.filter((m) => m.magnetic && m.body.sleepState !== 2)
              .length
          );
          total = Math.max(
            total,
            s.arena.metals.filter((m) => m.magnetic).length
          );
          bodies = Math.max(bodies, s.arena.physics.world.bodies.length);
        }
        frames.sort((a, b) => a - b);
        return {
          before,
          bots: s.combat.enemies.length,
          fps: +((1000 * frames.length) / (last - start)).toFixed(1),
          p95: frames[Math.floor(frames.length * 0.95)],
          active,
          peakMetals: total,
          bodies,
          ...env.stats,
          audit: env.audit(),
          mode: s.burst.lastMode,
          geometry: renderer.info.memory.geometries,
        };
      }),
      (async () => {
        await page.keyboard.up('KeyQ');
        await page.waitForTimeout(450);
        await page.evaluate(() => {
          const env = trainingQA.session.environment;
          for (const o of env.structures
            .filter((o) => o.site.design.warning)
            .slice(0, 3))
            env.strike({
              p: o.parts[0],
              damage: 999,
              dir: o.center.unit(),
              cause: 'stress',
            });
        });
        await page.keyboard.down('KeyD');
        await page.keyboard.press('Space');
        await page.waitForTimeout(850);
        await page.keyboard.up('KeyD');
      })(),
    ]);
    console.log('destruction-render ' + JSON.stringify(metrics));
    expect(metrics.audit).toBe(true);
    expect(metrics.mode).toBe(4);
    expect(metrics.generated).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) {
      if (!(await page.locator('#settings').isVisible()))
        await page.keyboard.press('Escape');
      await page.locator('#restart').click();
      await expect(page.locator('#ruin')).toContainText('0.0%');
      expect(
        await page.evaluate(
          () => trainingQA.scene.renderer.info.memory.geometries
        )
      ).toBeLessThanOrEqual(metrics.geometry + 5);
    }
    expect(errors).toEqual([]);
  });

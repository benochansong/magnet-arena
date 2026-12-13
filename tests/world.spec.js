import { test, expect } from '@playwright/test';
for (let i = 0; i < 5; i++)
  test(
    'real world ' + (i + 1) + ' training controls and render',
    async ({ page }, info) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/?mode=campaign&test=' + (56 + i) + '&practice=1&qa');
      await page.locator('#deploy').click();
      await page.waitForFunction(() => window.trainingQA?.session.arena.zone);
      await expect(page.locator('#world-alert')).not.toBeEmpty();
      const btn = page.locator('#switches button').first();
      await btn.click();
      expect(
        await page.evaluate(() => trainingQA.session.arena.zone.zones[0].state)
      ).toBe('DISABLED');
      await btn.click();
      await page.mouse.move(580, 360);
      await page.mouse.down();
      await page.waitForFunction(
        () => trainingQA.session.field.held.length > 2
      );
      await page.mouse.up();
      const stats = await page.evaluate(async () => {
        const s = trainingQA.session,
          frames = [];
        let start = await new Promise(requestAnimationFrame),
          last = start;
        while (last - start < 2500) {
          const t = await new Promise(requestAnimationFrame);
          frames.push(t - last);
          last = t;
        }
        return {
          name: s.run.plan.stage.name,
          fps: Math.round((1000 * frames.length) / (last - start)),
          p95: frames.sort((a, b) => a - b)[Math.floor(frames.length * 0.95)],
          mass: s.environment.audit(),
          bodies: s.arena.physics.world.bodies.length,
        };
      });
      console.log('world-render', JSON.stringify(stats));
      expect(stats.mass).toBe(true);
      expect(errors).toEqual([]);
      await page.screenshot({ path: info.outputPath('world' + i + '.png') });
    }
  );
test('endless arena choice and random remain on selected map', async ({
  page,
}) => {
  await page.goto('/?mode=endless&qa');
  await expect(page.locator('#world-select option')).toHaveCount(6);
  await page.selectOption('#world-select', '3');
  await page.locator('#deploy').click();
  await page.waitForFunction(() => window.trainingQA?.session.arena.zone);
  expect(await page.evaluate(() => trainingQA.session.run.plan.stage.id)).toBe(
    3
  );
});

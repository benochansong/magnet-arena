import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const start = async (page, index) => {
  await page.goto(
    '/?mode=' + (index === 55 ? 'endless' : 'campaign') + '&qa&test=' + index
  );
  await page.locator('#deploy').click();
  await page.waitForFunction(() => window.trainingQA?.session.run);
};
test('offline library, test 43-55 and practice grants', async ({
  page,
}, info) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.locator('.codex-link').click();
  await expect(page.locator('.library article')).toHaveCount(48);
  await page.screenshot({ path: info.outputPath('library.png') });
  await page.goto('/?mode=combat');
  await expect(page.locator('.trials a')).toHaveCount(31);
  await page.goto('/?mode=training');
  await page.keyboard.press('KeyI');
  await page.locator('[data-id=slots]').click();
  await page.keyboard.press('KeyI');
  await expect(page.locator('#count')).toContainText('/ 10');
});
test('upgrade modal pauses game and consumes exactly one reroll, I panel and reset', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, 43);
  await page.waitForFunction(
    () => trainingQA.session.combat.enemies.length === 4
  );
  await page.evaluate(() => {
    const c = trainingQA.session.combat;
    for (const e of c.enemies) c.damage.hit(e, 5000, e.facing, undefined, 90);
  });
  await expect(page.locator('#evolve .pick')).toHaveCount(3);
  await page.screenshot({ path: info.outputPath('offers.png') });
  const time = await page.evaluate(() => trainingQA.session.time);
  await page.keyboard.press('KeyI');
  await page.keyboard.press('KeyQ');
  await expect(page.locator('#loadout')).toBeHidden();
  await page.locator('#reroll').dblclick();
  await expect(page.locator('#reroll')).toContainText('1 / 3');
  expect(await page.evaluate(() => trainingQA.session.time)).toEqual(time);
  await page.locator('.pick').nth(1).click();
  await expect(page.locator('#skip')).toBeVisible();
  await page.keyboard.press('KeyI');
  await expect(page.locator('#loadout')).toContainText('1회');
  const at = await page.evaluate(() => trainingQA.session.run.timer);
  await page.waitForTimeout(220);
  expect(await page.evaluate(() => trainingQA.session.run.timer)).toBe(at);
  await page.keyboard.press('Escape');
  await page.locator('#skip').click();
  await page.keyboard.press('Digit2');
  await page.waitForFunction(() => trainingQA.session.field.attack === 1);
  await page.keyboard.press('Escape');
  await page.locator('#restart').click();
  expect(
    await page.evaluate(() => trainingQA.session.run.growth.count)
  ).toEqual(0);
  expect(errors).toEqual([]);
});
for (const index of [50, 55])
  test('render evolution ' + index, async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, index);
    await page.mouse.move(580, 340);
    await page.mouse.down();
    await page.waitForFunction(() => trainingQA.session.field.held.length >= 7);
    if (index === 55)
      await page.waitForFunction(
        () => trainingQA.session.field.held.length === 12
      );
    await page.mouse.up();
    const mass = await page.evaluate(() => trainingQA.session.field.mass);
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => trainingQA.session.titan.online);
    if (index === 50)
      expect(await page.evaluate(() => trainingQA.session.titan.giant)).toBe(
        true
      );
    await page.waitForFunction(() => trainingQA.session.combat.living >= 2);
    await page.screenshot({
      path: info.outputPath('evolution' + index + '.png'),
    });
    const [result] = await Promise.all([
      page.evaluate(async () => {
        const s = trainingQA.session,
          start = await new Promise(requestAnimationFrame),
          frames = [];
        let last = start,
          bots = 0,
          metals = 0,
          derived = false;
        while (last - start < 5500) {
          const now = await new Promise(requestAnimationFrame);
          frames.push(now - last);
          last = now;
          bots = Math.max(bots, s.combat.living);
          metals = Math.max(metals, s.arena.metals.length);
          derived ||= s.burst.waves.some(
            (w) => w.credit.derived === 'MAGNETIC APOCALYPSE'
          );
        }
        return {
          bots,
          metals,
          derived,
          chain: s.burst.chain.best,
          fps: (1000 * frames.length) / (last - start),
          p95: frames.sort((a, b) => a - b)[Math.floor(frames.length * 0.95)],
          audit: s.environment.audit(),
          depth: s.burst.rules.depth,
        };
      }),
      (async () => {
        if (index === 55) {
          await page.keyboard.down('KeyQ');
          await page.waitForFunction(
            () => trainingQA.session.burst.level === 1
          );
          await page.keyboard.up('KeyQ');
          await page.mouse.down({ button: 'right' });
          await page.waitForTimeout(1000);
          await page.mouse.up({ button: 'right' });
        }
      })(),
    ]);
    console.log('evolution-render', index, mass, JSON.stringify(result));
    expect(result.audit).toBe(true);
    if (index === 55) expect(result.derived).toBe(true);
    expect(errors).toEqual([]);
  });

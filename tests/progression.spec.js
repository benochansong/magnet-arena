import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
test('offline menu, difficulty, persistent settings and normal loss', async ({
  page,
}, info) => {
  test.setTimeout(115000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.screenshot({ path: info.outputPath('main.png') });
  await page.locator('#endless-link').click();
  await page.locator('[data-level=nightmare]').click();
  await page.screenshot({ path: info.outputPath('mode.png') });
  await page.locator('#deploy').click();
  await page.keyboard.press('Escape');
  await page.locator('#muted').check();
  await page.locator('#resume').click();
  await expect(page.locator('#outcome')).toContainText('SURVIVAL TERMINATED', {
    timeout: 85000,
  });
  await expect(page.locator('#outcome')).toContainText('NEW RECORD');
  await page.screenshot({ path: info.outputPath('loss.png') });
  await page.reload();
  await expect(page.locator('#local-best')).toContainText('1회');
  await expect(page.locator('[data-level=nightmare]')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.locator('#deploy').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#muted')).toBeChecked();
  expect(errors).toEqual([]);
});
test('real controls, pause, assembly, warnings, maintenance skip and retry', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=campaign&qa');
  await page.locator('#deploy').click();
  await page.mouse.move(640, 265);
  await page.mouse.down();
  await expect(page.locator('#titan-mode')).toHaveText('ASSEMBLY READY');
  await page.keyboard.press('KeyR');
  await page.mouse.up();
  await page.waitForFunction(() => trainingQA.session.titan.online);
  await page.waitForFunction(
    () => trainingQA.session.run.director.warnings.length > 0
  );
  await page.keyboard.press('Escape');
  const snap = () =>
    page.evaluate(() => [
      trainingQA.session.time,
      trainingQA.session.run.elapsed,
      trainingQA.session.run.stats.time,
    ]);
  const a = await snap();
  await page.waitForTimeout(300);
  expect(await snap()).toEqual(a);
  await page.locator('#resume').click();
  await page.waitForFunction(
    () => trainingQA.session.combat.enemies.length === 4
  );
  await page.screenshot({ path: info.outputPath('wave.png') });
  await page.evaluate(() => {
    const c = trainingQA.session.combat;
    for (const e of c.enemies) c.damage.hit(e, 500, e.facing, undefined, 90);
  });
  await expect(page.locator('#evolve')).toBeVisible();
  await page.keyboard.press('Digit1');
  await expect(page.locator('#skip')).toBeVisible();
  await page.locator('#skip').click();
  await expect(page.locator('#wave-line')).toContainText('WAVE 02');
  await page.keyboard.press('Escape');
  await page.locator('#restart').click();
  await expect(page.locator('#wave-line')).toContainText('WAVE 01');
  expect(errors).toEqual([]);
});
test('boss, supports, stage disposal and accelerated final victory', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=combat&qa');
  await page.locator('.trials a').nth(8).click();
  await page.locator('#jump').fill('20');
  await page.locator('#deploy').click();
  await expect(page.locator('#leader')).toContainText('THUNDER COLOSSUS');
  await page.screenshot({ path: info.outputPath('boss.png') });
  await page.evaluate(() => {
    const r = trainingQA.session.run;
    const tick = () => {
      if (r.over) return;
      const s = r.session,
        c = s.combat;
      for (const e of c.enemies)
        if (e.alive) c.damage.hit(e, 5000, e.facing, undefined, 200, 5000);
      if (r.selecting) r.choose(r.growth.offers[0]);
      if (r.active) r.elapsed += 0.65;
      else r.timer = 0;
      requestAnimationFrame(tick);
    };
    tick();
  });
  await expect(page.locator('#outcome')).toContainText('CAMPAIGN COMPLETE', {
    timeout: 33000,
  });
  await expect(page.locator('#outcome')).toContainText('저장 제외');
  await page.locator('#retry').click();
  await expect(page.locator('#wave-line')).toContainText('WAVE 20');
  expect(errors).toEqual([]);
});
test('rendered normal campaign pressure and elite wave', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=campaign&test=36&qa');
  await page.locator('#deploy').click();
  await page.evaluate(() => {
    const r = trainingQA.session.run;
    r.session.player.invulnerableFor = 45;
  });
  await page.waitForFunction(() => trainingQA.session.combat.living >= 10);
  await page.screenshot({ path: info.outputPath('elite.png') });
  const result = await page.evaluate(async () => {
    const frames = [],
      s = trainingQA.session,
      start = await new Promise(requestAnimationFrame);
    let last = start,
      bots = 0,
      metals = 0;
    while (last - start < 5000) {
      const now = await new Promise(requestAnimationFrame);
      frames.push(now - last);
      last = now;
      bots = Math.max(bots, s.combat.living);
      metals = Math.max(metals, s.arena.metals.length);
    }
    return {
      bots,
      metals,
      frames: frames.length,
      fps: (1000 * frames.length) / (last - start),
      p95: frames.sort((a, b) => a - b)[Math.floor(frames.length * 0.95)],
    };
  });
  console.log('progression-render', JSON.stringify(result));
  expect(result.bots).toBeGreaterThanOrEqual(10);
  expect(errors).toEqual([]);
});

import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
test('108 guided synergy and final drill in isolated Chrome storage', async ({
  page,
}, info) => {
  test.setTimeout(75000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=lesson&n=11&qa');
  await page.waitForFunction(
    () => window.trainingQA?.session.combat.enemies.length === 4
  );
  await page.evaluate(() => {
    const c = trainingQA.session.combat;
    for (const e of c.enemies) c.damage.hit(e, 5000, e.facing, undefined, 80);
  });
  await page.locator('.pick').filter({ hasText: 'HYPER LAUNCH' }).click();
  await expect(page.locator('#goal')).toContainText('시너지');
  await page.keyboard.press('i');
  await expect(page.locator('#loadout')).toContainText('MAGNETIC ARTILLERY');
  await page.keyboard.press('Escape');
  await expect(page.locator('#goal')).toContainText('교육 완료');
  expect(
    await page.evaluate(() => localStorage.getItem('magnet-arena:command'))
  ).toBeNull();
  await page.locator('#goal a').click();
  await expect(page.locator('#lesson')).toContainText('종합 실전');
  await page.locator('#repeat').click();
  await expect(page.locator('#lesson')).toContainText('종합 실전');
  await page.locator('#lesson nav a').last().click();
  await page.locator('#tutorial-link').click();
  await page.locator('.tile').nth(1).click();
  await expect(page.locator('#goal strong')).toBeVisible();
  await expect(page.locator('#loading')).toBeHidden();
  await page.mouse.move(620, 380);
  await page.mouse.down();
  await expect(page.locator('#ack')).toBeVisible();
  await page.mouse.up();
  await page.locator('#ack').click();
  await expect(page.locator('#goal')).toContainText('교육 완료');
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('magnet-arena:command')).lessons
    )
  ).toEqual([2]);
  await page.locator('#lesson nav a').last().click();
  await expect(page.locator('.intro')).toContainText('1 / 12');
  await page.locator('#campaign-link').click();
  await page.locator('[data-level=easy]').click();
  await page.locator('#deploy').click();
  await page.keyboard.press('Escape');
  await page.locator('#resume').click();
  await expect(page.locator('#wave-line')).toContainText('01 / 25');
  expect(errors).toEqual([]);
});
test('108 offline practice uses selected world, unit and blueprint. Rebinding never fires', async ({
  page,
}) => {
  await page.goto(
    pathToFileURL(resolve('dist/index.html')).href + '?mode=practice'
  );
  await page.locator('[data-world="3"]').click();
  await page.selectOption('#unit', '2');
  await page.selectOption('#blue', '5');
  await page.locator('#train').click();
  await expect(page.locator('#wave-line')).toContainText('THUNDER REACTOR');
  await expect(page.locator('#blueprint')).toContainText('IRON GOLEM');
  await expect(page.locator('.bot-hp').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .locator('#bindings')
    .evaluate((e) => (e.parentElement.open = true));
  await page.locator('[data-key=KeyE]').click();
  await page.keyboard.press('k');
  await expect(page.locator('[data-key=KeyE] kbd')).toHaveText('K');
  await page.locator('#resume').click();
  await expect(page.locator('#guard')).toContainText('K');
  expect(
    await page.evaluate(() => localStorage.getItem('magnet-arena:command'))
  ).toBeNull();
});

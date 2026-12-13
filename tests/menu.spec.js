import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const offline = pathToFileURL(resolve('dist/index.html')).href;
const shot = async (page, info, name) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath(name + '.png') });
};
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) =>
    console.log('page error', e.message, e.stack?.slice(0, 370))
  );
});
test('92–94 100–103 offline menu screens', async ({ page }, info) => {
  test.setTimeout(90000);
  await page.goto(offline);
  await expect(page.locator('.hero nav a')).toHaveCount(5);
  await shot(page, info, 'home');
  for (const mode of [
    'campaign',
    'endless',
    'boss',
    'practice',
    'tutorial',
    'codex',
    'records',
    'awards',
    'credits',
    'settings',
  ]) {
    await page.locator('#' + mode + '-link').click();
    await expect(page.locator('h1').first()).toBeVisible();
    if (mode === 'codex') {
      for (const [topic, total] of [
        [0, 48],
        [1, 8],
        [2, 6],
        [3, 8],
        [4, 5],
        [5, 5],
        [6, 16],
        [7, 15],
        [8, 12],
        [9, 8],
      ]) {
        await page.locator('[data-topic="' + topic + '"]').click();
        await expect(page.locator('.deck article')).toHaveCount(total);
        if (topic < 5) await shot(page, info, 'catalog' + topic);
      }
    }
    if (mode === 'awards')
      await expect(page.locator('.deck article')).toHaveCount(24);
    if (mode === 'campaign')
      await expect(page.locator('.worlds img')).toHaveCount(5);
    await shot(page, info, mode);
    await page.goto(offline);
  }
});
test('95–97 108 twelve lesson routes and pull persistence', async ({
  page,
}, info) => {
  test.setTimeout(120000);
  for (let n = 1; n <= 12; n++) {
    await page.goto('/?mode=lesson&qa&n=' + n);
    await expect(page.locator('#goal strong')).toBeVisible();
    if ([1, 2, 4, 6, 8, 9, 11].includes(n))
      await shot(page, info, 'lesson' + n);
    console.log(
      'lesson',
      n,
      await page.evaluate(() => {
        let s = trainingQA.session;
        return [
          s.combat.living,
          s.field.mass,
          s.titan.ready,
          s.environment.structures.map((o) => o.site.kind).join(','),
          s.arena.course.anchors.filter((a) => a.active).length,
        ];
      })
    );
    if (n === 2) {
      await page.evaluate(() => {
        let s = trainingQA.session;
        s.field.grace = 5;
        for (let m of s.arena.metals.filter((m) => m.mass <= 5).slice(0, 3)) {
          m.body.position.set(1, 1, 3);
          s.field.take(m);
        }
      });
      await expect(page.locator('#goal')).toContainText('중형');
      await page.evaluate(() => {
        let s = trainingQA.session;
        const m = s.arena.metals.find((m) => m.mass === 10);
        m.body.position.set(1, 1, 3);
        s.field.grace = 5;
        s.field.take(m);
      });
      await page.locator('#ack').click();
      await expect(page.locator('#goal')).toContainText('완료');
      expect(
        await page.evaluate(() => localStorage.getItem('magnet-arena:command'))
      ).toBeNull();
    }
    if (n === 8)
      expect(
        await page.evaluate(() =>
          trainingQA.session.environment.structures.some(
            (o) => o.site.kind === 'wall'
          )
        )
      ).toBe(true);
    if (n === 9) {
      await page.keyboard.press('r');
      await expect(page.locator('#goal')).toContainText('중량 표적');
    }
  }
});
test('98 99 104–107 key conflict, live language, radial, resolution', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  await page.goto('/?mode=settings');
  await page.locator('[data-tab=bindings]').click();
  await shot(page, info, 'keys');
  page.on('dialog', (d) => d.accept());
  await page.locator('[data-key=KeyE]').click();
  await page.keyboard.press('g');
  await expect(page.locator('[data-key=KeyE] kbd')).toHaveText('G');
  await page.locator('[data-tab=access]').click();
  await page.selectOption('#locale', 'en');
  await expect(page.locator('.back')).toContainText('Main menu');
  await page.locator('.back').click();
  await shot(page, info, 'english');
  await page.goto('/?mode=campaign&qa');
  await page.locator('#deploy').click();
  await page.waitForFunction(() => window.trainingQA?.session.time > 0);
  await page.keyboard.down('e');
  await expect(page.locator('#selector')).toBeVisible();
  await page.mouse.move(830, 515);
  await shot(page, info, 'radial');
  let t = await page.evaluate(() => trainingQA.session.time);
  await page.mouse.click(830, 515, { button: 'right' });
  await page.waitForTimeout(130);
  expect(await page.evaluate(() => trainingQA.session.time)).toBe(t);
  await page.keyboard.up('e');
  await page.waitForFunction(() => trainingQA.session.field.pullMode === 1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings')).toBeVisible();
  await shot(page, info, 'pause');
  await page.locator('#access').evaluate((e) => (e.parentElement.open = true));
  await page.selectOption('#locale', 'ko');
  await page.locator('#resume').click();
  await page.keyboard.press('i');
  await shot(page, info, 'loadout');
  await page.keyboard.press('Escape');
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [1440, 900],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await shot(page, info, 'hud' + width + 'x' + height);
  }
});

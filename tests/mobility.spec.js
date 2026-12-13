import { test, expect } from '@playwright/test';
test('real traversal input, anchored pull, dash cancel, jump, camera, sound and reset', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=training&qa');
  const icon = page.locator('[data-anchor="5"]');
  await expect(icon).toBeVisible();
  const box = await icon.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(icon).toHaveClass(/linked/);
  await page.mouse.down();
  await page.keyboard.press('Shift');
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.player.state))
    .toBe('GRAPPLE');
  await expect
    .poll(() => page.evaluate(() => trainingQA.scene.camera.camera.fov))
    .toBeGreaterThan(50);
  await page.keyboard.press('Space');
  await page.mouse.up();
  expect(await page.evaluate(() => trainingQA.session.player.charges)).toBe(2);
  await page.keyboard.down('KeyA');
  await page.keyboard.press('Space');
  await page.keyboard.up('KeyA');
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.player.charges))
    .toBe(1);
  await expect
    .poll(() => page.evaluate(() => trainingQA.audio.lastPlayed.has('boost')))
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          trainingQA.session.player.grounded && !trainingQA.session.player.fast
      )
    )
    .toBe(true);
  await page.keyboard.press('KeyC');
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.player.body.position.y))
    .toBeGreaterThan(1);
  expect(await page.evaluate(() => trainingQA.motion.trail.visible)).toBe(true);
  await page.keyboard.press('Escape');
  await page.locator('#speedfx').uncheck();
  await page.locator('#zoom').uncheck();
  await page.locator('#restart').click();
  await expect(page.locator('#dash')).toHaveText(/2회/);
  await expect(page.locator('#anchors i')).toHaveCount(16);
  expect(errors).toEqual([]);
});

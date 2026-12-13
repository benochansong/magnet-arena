import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
test('training real input, effects, audio graph, camera, pause, resize and reset', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=training&qa');
  await expect(page.locator('#count')).toHaveText('0 / 8');
  await page.keyboard.down('KeyD');
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.player.body.position.x))
    .toBeGreaterThan(0.8);
  await page.keyboard.up('KeyD');
  await expect
    .poll(() => page.evaluate(() => trainingQA.scene.camera.focus.x))
    .toBeGreaterThan(0.5);
  await page.mouse.move(580, 300);
  await page.mouse.down();
  await expect
    .poll(() =>
      page.evaluate(() => trainingQA.effects.links.geometry.drawRange.count)
    )
    .toBeGreaterThan(2);
  await expect
    .poll(() => page.evaluate(() => trainingQA.audio.ctx?.state))
    .toBe('running');
  await page.mouse.up();
  await page.mouse.click(580, 300, { button: 'right' });
  await expect
    .poll(() =>
      page.evaluate(() =>
        trainingQA.session.arena.metals.some((m) => m.lastAttacker === 'player')
      )
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings')).toBeVisible();
  const time = await page.evaluate(() => trainingQA.session.time);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => trainingQA.session.time)).toBe(time);
  await page.locator('#show-fps').check();
  await page.locator('#muted').check();
  await page.setViewportSize({ width: 900, height: 600 });
  await page.locator('#restart').click();
  await expect(page.locator('#fps')).toBeVisible();
  await expect(page.locator('#energyNum')).toHaveText('100');
  await expect(page.locator('#count')).toHaveText('0 / 8');
  expect(await page.evaluate(() => trainingQA.scene.camera.camera.aspect)).toBe(
    1.5
  );
  expect(errors).toEqual([]);
});
test('offline file menu reaches standalone training range', async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.getByRole('link', { name: /자기장 시험장/ }).click();
  await expect(page.locator('#count')).toHaveText('0 / 8');
});

test('precision pick, mode keys, trajectory, heavy charge and paused input', async ({
  page,
}) => {
  await page.goto('/?mode=training&qa');
  await expect(page.locator('#count')).toHaveText('0 / 8');
  await page.keyboard.press('KeyG');
  await expect(page.locator('#pull-mode')).toHaveText('정밀 인력');
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.arena.metals[2].state))
    .toBe('SLEEPING');
  const point = await page.evaluate(() => {
    const q = trainingQA,
      m = q.session.arena.metals[2],
      v = m.model.position.clone().project(q.scene.camera.camera);
    return {
      x: ((1 + v.x) * innerWidth) / 2,
      y: ((1 - v.y) * innerHeight) / 2,
    };
  });
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('#inspect')).toContainText('기어');
  await page.mouse.down();
  await expect(page.locator('#count')).toHaveText('1 / 8');
  await expect
    .poll(() => page.evaluate(() => trainingQA.assist.routes[0].visible))
    .toBe(true);
  await page.keyboard.press('Digit4');
  await expect(page.locator('#fire-modes .chosen')).toContainText('중량');
  await page.mouse.down({ button: 'right' });
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.field.heavyTime))
    .toBeGreaterThan(0.85);
  await page.mouse.up({ button: 'left' });
  await page.mouse.up({ button: 'right' });
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.field.cooldown))
    .toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Digit2');
  await page.keyboard.press('KeyG');
  await expect(page.locator('#fire-modes .chosen')).toContainText('중량');
  await page.locator('#aim-help').uncheck();
  await page.locator('#shake').uncheck();
  await page.locator('#resume').click();
  await expect
    .poll(() =>
      page.evaluate(() => trainingQA.assist.routes.every((l) => !l.visible))
    )
    .toBe(true);
  for (const [digit, mode] of [
    ['1', '단발'],
    ['2', '연사'],
    ['3', '산탄'],
    ['5', '일제'],
  ]) {
    await page.keyboard.press('Digit' + digit);
    await expect(page.locator('#fire-modes .chosen')).toContainText(mode);
  }
});

for (const count of [48, 112])
  test(
    'render timing and restart resource counts at ' + count + ' metals',
    async ({ page }) => {
      test.setTimeout(90000);
      await page.goto('/?mode=training&qa' + (count === 112 ? '&stress' : ''));
      await expect(page.locator('#count')).toHaveText('0 / 8');
      await page.mouse.move(500, 400);
      await page.mouse.down();
      await page.keyboard.down('KeyF');
      await page.keyboard.down('KeyD');
      await page.keyboard.press('Space');
      const metrics = await page.evaluate(async () => {
        const durations = [];
        let previous = await new Promise(requestAnimationFrame);
        for (let i = 0; i < 90; i++) {
          const now = await new Promise(requestAnimationFrame);
          durations.push(now - previous);
          previous = now;
        }
        durations.sort((a, b) => a - b);
        const r = trainingQA.scene.renderer;
        return {
          fps: +(90000 / durations.reduce((a, b) => a + b, 0)).toFixed(1),
          p95ms: Math.round(durations[85]),
          geometries: r.info.memory.geometries,
          textures: r.info.memory.textures,
          drawCalls: r.info.render.calls,
          metals: trainingQA.session.arena.metals.filter((m) => m.magnetic)
            .length,
        };
      });
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyF');
      await page.mouse.up();
      expect(metrics.metals).toBe(count);
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Escape');
        await page.locator('#restart').click();
        await expect(page.locator('#energyNum')).toHaveText('100');
      }
      const after = await page.evaluate(() => ({
        ...trainingQA.scene.renderer.info.memory,
        labels: document.querySelectorAll('#labels span').length,
      }));
      expect(after.geometries).toBeLessThanOrEqual(metrics.geometries + 1);
      expect(after.textures).toBe(metrics.textures);
      expect(after.labels).toBe(8);
      console.log(
        'training-render ' + JSON.stringify({ count, ...metrics, after })
      );
    }
  );

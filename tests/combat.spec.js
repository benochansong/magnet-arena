import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('offline combat menu, physical input, defeat, restart, scenario chooser', async ({
  page,
  context,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.locator('#battle-link').click();
  await expect(page.locator('#missions button')).toHaveCount(19);
  await page.locator('#difficulty').selectOption('hard');
  await page.locator('[data-scenario="6"]').click();
  await expect(page.locator('#battle-info')).toContainText('잔여 18');
  await page.mouse.move(630, 160);
  await page.mouse.down();
  await expect(page.locator('#count')).not.toHaveText('0 / 8');
  await page.mouse.up();
  await page.mouse.click(630, 160, { button: 'right' });
  await expect(page.locator('#action')).toContainText('재사용');
  await expect(page.locator('#health')).not.toHaveText('100', {
    timeout: 15000,
  });
  await expect(page.locator('#settings h1')).toContainText('전투 실패', {
    timeout: 35000,
  });
  await page.locator('#restart').click();
  await expect(page.locator('#health')).toHaveText('100');
  await page.keyboard.press('Escape');
  await page.getByText('시나리오 선택').click();
  await expect(page.locator('#missions')).toBeVisible();
  expect(errors).toEqual([]);
});
test('combat HUD, airborne aiming, charge, victory and salvage redraw', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=combat&qa');
  await page.locator('[data-scenario="5"]').click();
  await expect(page.locator('#battle-info')).toContainText('잔여 10');
  const coord = await page.evaluate(() => {
    const q = trainingQA,
      v = q.battle.bots[0].model.position
        .clone()
        .project(q.scene.camera.camera);
    return {
      x: ((1 + v.x) * innerWidth) / 2,
      y: ((1 - v.y) * innerHeight) / 2,
    };
  });
  await page.mouse.move(coord.x, coord.y);
  await expect
    .poll(() => page.evaluate(() => trainingQA.scene.camera.point.y))
    .toBeGreaterThan(1.3);
  await expect
    .poll(() => page.evaluate(() => trainingQA.audio.lastPlayed.has('spawn')))
    .toBe(true);
  await page.keyboard.press('KeyC');
  await page.mouse.down();
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.field.held.length))
    .toBeGreaterThan(0);
  await page.mouse.up();
  await page.mouse.click(coord.x, coord.y, { button: 'right' });
  await page.evaluate(() => {
    const s = trainingQA.session,
      c = s.combat;
    for (const e of c.enemies)
      if (e.alive)
        c.damage.hit(
          e,
          500,
          e.facing,
          {
            until: s.time + 2,
            depth: 0,
            mode: 4,
            fast: true,
            air: true,
            counter: false,
          },
          30
        );
  });
  await expect(page.locator('#settings h1')).toContainText('전투 성공');
  const sound = await page.evaluate(() => [
    ...trainingQA.audio.lastPlayed.keys(),
  ]);
  expect(sound).toEqual(expect.arrayContaining(['spawn', 'destroy', 'win']));
  expect(
    await page.evaluate(
      () =>
        trainingQA.session.arena.metals.filter((m) => m.debris && m.model)
          .length
    )
  ).toBeGreaterThanOrEqual(20);
  await page.locator('#restart').click();
  await expect(page.locator('#battle-info')).toContainText('잔여 10');
  expect(
    await page.evaluate(() => trainingQA.session.arena.metals.length)
  ).toBe(51);
  expect(errors).toEqual([]);
});
for (const count of [18, 36])
  test('combat performance and cleanup ' + count, async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?mode=combat&qa' + (count === 36 ? '&stress' : ''));
    await page.locator('[data-scenario="6"]').click();
    await expect(page.locator('#battle-info')).toContainText('잔여 ' + count);
    await page.mouse.move(630, 160);
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyF');
    await page.mouse.down();
    await page.waitForTimeout(750);
    await page.keyboard.press('Space');
    const volley = page.waitForTimeout(450).then(async () => {
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
      await page.keyboard.up('KeyD');
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(1700);
      await page.keyboard.up('KeyW');
      await page.keyboard.down('KeyA');
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(500);
      await page.keyboard.up('KeyA');
    });
    const metrics = await page.evaluate(async () => {
      const q = trainingQA,
        s = q.session,
        r = q.scene.renderer,
        gl = r.getContext(),
        ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
      const frames = [];
      const start = await new Promise(requestAnimationFrame);
      let now = start;
      const metals = s.arena.metals.filter((m) => m.magnetic).length;
      while (now - start < 5000) {
        const prev = now;
        now = await new Promise(requestAnimationFrame);
        frames.push(now - prev);
      }
      frames.sort((a, b) => a - b);
      return {
        renderer,
        metals,
        bots: s.combat.enemies.length,
        fps: +((1000 * frames.length) / (now - start)).toFixed(1),
        p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1),
        resolution: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        sim: s.time,
        hp: s.player.hp,
        draws: r.info.render.calls,
        geometry: r.info.memory.geometries,
      };
    });
    await volley;
    await page.mouse.up();
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyF');
    console.log(JSON.stringify(metrics));
    expect(metrics.bots).toBe(count);
    expect(metrics.sim).toBeGreaterThan(1);
    for (let i = 0; i < 3; i++) {
      if (!(await page.locator('#settings').isVisible()))
        await page.keyboard.press('Escape');
      await page.locator('#restart').click();
      await expect(page.locator('#health')).toHaveText('100');
    }
    expect(await page.locator('.bot-hp').count()).toBe(count);
    expect(
      await page.evaluate(
        () => trainingQA.scene.renderer.info.memory.geometries
      )
    ).toBeLessThanOrEqual(metrics.geometry + 4);
    expect(errors).toEqual([]);
  });

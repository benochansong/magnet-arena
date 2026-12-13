import { test, expect } from '@playwright/test';
async function start(page, index, stress = false) {
  await page.goto('/?mode=combat&qa' + (stress ? '&stress' : ''));
  await page.locator('[data-scenario="' + (25 + index) + '"]').click();
  await page.mouse.move(640, 290);
}
async function assemble(page) {
  await page.mouse.down();
  await expect(page.locator('#titan-mode')).toHaveText('ASSEMBLY READY');
  await page.keyboard.press('KeyR');
  await page.mouse.up();
  await page.waitForFunction(() => trainingQA.session.titan.online);
}
test('R/T and radial selection, real charged attack, disassemble and restart', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, 0);
  await page.keyboard.press('KeyT');
  await expect(page.locator('#blueprint')).toContainText('IRON SPHERE');
  await page.keyboard.down('KeyT');
  await expect(page.locator('#wheel')).toBeVisible();
  await page.mouse.click(640, 184, { button: 'right' });
  await page.keyboard.up('KeyT');
  await expect(page.locator('#blueprint')).toContainText('TITAN HAMMER');
  await assemble(page);
  await page.screenshot({ path: info.outputPath('hammer.png') });
  await page.mouse.down({ button: 'right' });
  await page.waitForFunction(() => trainingQA.session.titan.charge > 0.9);
  await page.mouse.up({ button: 'right' });
  await page.waitForFunction(
    () => trainingQA.session.environment.stats.destroyed > 0
  );
  await expect
    .poll(() =>
      page.evaluate(() => trainingQA.audio.lastPlayed.has('slamWave'))
    )
    .toBe(true);
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => !trainingQA.session.titan.active);
  await page.keyboard.press('Escape');
  await page.locator('#restart').click();
  expect(await page.evaluate(() => trainingQA.session.titan.cooldown)).toBe(0);
  expect(errors).toEqual([]);
});
for (const [i, stress] of [
  [5, false],
  [6, false],
  [6, true],
  [7, true],
])
  test('titan combat ' + i + ' stress=' + stress, async ({ page }, info) => {
    test.setTimeout(85000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, i, stress);
    await assemble(page);
    await page.screenshot({ path: info.outputPath('titan' + i + '.png') });
    const [result] = await Promise.all([
      page.evaluate(async () => {
        const q = trainingQA,
          s = q.session,
          t = s.titan,
          renderer = q.scene.renderer;
        const start = await new Promise(requestAnimationFrame),
          frames = [];
        let active = 0,
          last = start,
          parts = t.parts.length,
          peak = 0,
          seconds = 0;
        while (last - start < 5000) {
          const now = await new Promise(requestAnimationFrame);
          frames.push(now - last);
          if (t.online) seconds += (now - last) / 1000;
          last = now;
          active = Math.max(
            active,
            s.arena.metals.filter((m) => m.magnetic && m.body.sleepState !== 2)
              .length
          );
          peak = Math.max(peak, s.arena.physics.world.bodies.length);
        }
        frames.sort((a, b) => a - b);
        return {
          fps: +((1000 * frames.length) / (last - start)).toFixed(1),
          p95: frames[Math.floor(frames.length * 0.95)],
          peak,
          active,
          parts,
          seconds,
          bots: s.combat.enemies.length,
          metals: s.arena.metals.filter((m) => m.magnetic).length,
          audit: s.environment.audit(),
          geometry: renderer.info.memory.geometries,
          burst: s.burst.lastMode,
          kills: s.combat.damage.kills,
          score: s.collisions.score,
        };
      }),
      (async () => {
        await page.keyboard.down('KeyQ');
        await page.mouse.click(680, 280, { button: 'right' });
        await page.waitForTimeout(400);
        await page.keyboard.down('KeyD');
        await page.waitForTimeout(280);
        await page.keyboard.up('KeyD');
        if (i === 7)
          await page.waitForFunction(() => trainingQA.session.burst.level >= 1);
        await page.keyboard.up('KeyQ');
        await page.keyboard.press('Space');
      })(),
    ]);
    console.log('titan-render ' + i + ' ' + JSON.stringify(result));
    expect(result.audit).toBe(true);
    expect(Number.isFinite(result.score)).toBe(true);
    expect(result.parts).toBeGreaterThanOrEqual(5);
    if (i === 7) expect(result.burst).toBe(4);
    for (let j = 0; j < 3; j++) {
      if (!(await page.locator('#settings').isVisible()))
        await page.keyboard.press('Escape');
      await page.locator('#restart').click();
      expect(await page.evaluate(() => trainingQA.session.titan.active)).toBe(
        false
      );
      if (j < 2) await assemble(page);
    }
    expect(
      await page.evaluate(
        () => trainingQA.scene.renderer.info.memory.geometries
      )
    ).toBeLessThanOrEqual(result.geometry + 5);
    expect(errors).toEqual([]);
  });

for (const index of [1, 2, 3, 4]) {
  test(
    'blueprint ' + index + ' attacks and keeps drawing',
    async ({ page }, info) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await start(page, index);
      await assemble(page);
      await page.screenshot({ path: info.outputPath('form' + index + '.png') });
      await page.mouse.down({ button: 'right' });
      if (index === 4)
        await page.waitForFunction(() => trainingQA.session.titan.charge === 1);
      await page.mouse.up({ button: 'right' });
      await page.waitForFunction(
        () => trainingQA.session.titan.weapon.serial === 1
      );
      const at = await page.evaluate(() => trainingQA.session.time);
      await page.waitForFunction(
        (start) => trainingQA.session.time > start + 0.7,
        at
      );
      const valid = await page.evaluate(() => {
        const s = trainingQA.session;
        return Number.isFinite(s.collisions.score) && s.environment.audit();
      });
      expect(valid).toBe(true);
      expect(errors).toEqual([]);
    }
  );
}

test('armor landing wave renders and control continues', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, 7);
  await assemble(page);
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => !trainingQA.session.player.grounded);
  await page.waitForFunction(() => trainingQA.audio.lastPlayed.has('slamWave'));
  const at = await page.evaluate(() => trainingQA.session.time);
  await page.waitForFunction((t) => trainingQA.session.time > t + 0.4, at);
  expect(errors).toEqual([]);
});

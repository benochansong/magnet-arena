import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('offline shield mode keys, manual rebuild, pause and clean restart', async ({
  page,
  context,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.locator('#battle-link').click();
  await page.locator('[data-scenario="7"]').click();
  const key = (k) => page.keyboard.press(k);
  await expect(page.locator('#guard-name')).toHaveText('IRON SHIELD');
  await key('KeyE');
  await expect(page.locator('#guard-state')).toHaveText('방어 중');
  await key('Escape');
  await page.locator('#rebuild').uncheck();
  await page.locator('#guard-fx').uncheck();
  await key('KeyV');
  await page.locator('#resume').click();
  await expect(page.locator('#guard-name')).toHaveText('IRON SHIELD');
  for (const name of [
    'FORTRESS SHIELD',
    'BLADE ORBIT',
    'FOCUS SHIELD',
    'IRON SHIELD',
  ]) {
    await key('KeyV');
    await expect(page.locator('#guard-name')).toHaveText(name);
  }
  await key('Digit1');
  await page.mouse.click(450, 240, { button: 'right' });
  await expect(page.locator('#action')).toContainText('재사용');
  await page.mouse.down();
  await page.waitForTimeout(340);
  await page.mouse.up();
  await key('Escape');
  await page.locator('#restart').click();
  await expect(page.locator('#guard-state')).toHaveText('대기');
  await expect(page.locator('#count')).toHaveText('0 / 8');
  await expect(page.locator('#refill-mode')).toHaveText('수동 보충');
  expect(errors).toEqual([]);
});
test('real bullet blocks, HUD readiness, sound and magnetic volley', async ({
  page,
}) => {
  await page.goto('/?mode=combat&qa');
  await page.locator('[data-scenario="7"]').click();
  await page.mouse.move(550, 210);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#guard-charge')).toContainText('우클릭 반격', {
    timeout: 26000,
  });
  const data = await page.evaluate(() => ({
    blocks: trainingQA.session.shield.blocks,
    levels: [...trainingQA.audio.lastPlayed.keys()],
    links: trainingQA.guard.lines.geometry.drawRange.count,
    gain: trainingQA.audio.ringGain.gain.value,
  }));
  expect(data.blocks).toBeGreaterThan(0);
  expect(data.links).toBeGreaterThan(0);
  expect(data.levels).toEqual(
    expect.arrayContaining(['form', 'place', 'primed'])
  );
  expect(data.gain).toBeGreaterThan(0);
  await page.mouse.click(550, 210, { button: 'right' });
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.shield.counters))
    .toBe(1);
  await expect(page.locator('#count')).toHaveText('0 / 8');
});
for (const count of [20, 36])
  test('shield framerate ' + count, async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?mode=combat&qa' + (count === 36 ? '&stress' : ''));
    await page.locator('[data-scenario="12"]').click();
    await page.mouse.move(600, 170);
    await page.keyboard.press('KeyE');
    await expect
      .poll(() => page.evaluate(() => trainingQA.session.shield.formed))
      .toBe(true);
    await page.screenshot({ path: info.outputPath('shield.png') });
    await page.keyboard.down('KeyF');
    await page.keyboard.down('KeyD');
    const actions = async () => {
      await page.waitForTimeout(320);
      await page.keyboard.press('Space');
      await page.waitForTimeout(700);
      await page.keyboard.up('KeyD');
      await page.keyboard.down('KeyW');
      await page.keyboard.press('KeyV');
      await page.keyboard.press('KeyV');
      await page.waitForTimeout(1020);
      await page.keyboard.up('KeyW');
      await page.keyboard.down('KeyA');
      await page.keyboard.press('KeyC');
      await page.waitForTimeout(1050);
      await page.mouse.click(620, 180, { button: 'right' });
      await page.keyboard.up('KeyA');
      await page.keyboard.up('KeyF');
    };
    const [metrics] = await Promise.all([
      page.evaluate(async () => {
        const s = trainingQA.session,
          h = s.shield,
          r = trainingQA.scene.renderer,
          gl = r.getContext();
        const frames = [],
          start = await new Promise(requestAnimationFrame),
          metals = s.arena.metals.filter((m) => m.magnetic).length;
        let last = start,
          peak = h.count,
          maxShots = 0;
        while (last - start < 5000) {
          const now = await new Promise(requestAnimationFrame);
          frames.push(now - last);
          last = now;
          peak = Math.max(peak, h.count);
          maxShots = Math.max(
            maxShots,
            s.combat.shots.pool.filter((b) => b.life > 0).length
          );
        }
        frames.sort((a, b) => a - b);
        return {
          bots: s.combat.enemies.length,
          metals,
          peak,
          maxShots,
          fps: +((frames.length * 1000) / (last - start)).toFixed(1),
          p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1),
          width: gl.drawingBufferWidth,
          height: gl.drawingBufferHeight,
          blocks: h.blocks,
          fired: s.field.firedAt,
          geometry: r.info.memory.geometries,
        };
      }),
      actions(),
    ]);
    console.log('shield-render ' + JSON.stringify(metrics));
    expect(metrics.bots).toBe(count);
    expect(metrics.peak).toBe(8);
    expect(metrics.fired).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) {
      if (!(await page.locator('#settings').isVisible()))
        await page.keyboard.press('Escape');
      await page.locator('#restart').click();
      await expect(page.locator('#guard-state')).toHaveText('대기');
      await page.keyboard.press('KeyE');
      await expect
        .poll(() => page.evaluate(() => trainingQA.session.shield.formed))
        .toBe(true);
    }
    expect(
      await page.evaluate(
        () => trainingQA.scene.renderer.info.memory.geometries
      )
    ).toBeLessThanOrEqual(metrics.geometry + 4);
    expect(errors).toEqual([]);
  });

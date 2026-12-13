import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('offline 19 missions, Q release, mode lock, shared cooldown, pause cancellation and restart', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.locator('#battle-link').click();
  await expect(page.locator('#missions button')).toHaveCount(33);
  await page.screenshot({ path: info.outputPath('missions.png') });
  await page.locator('[data-scenario="13"]').click();
  const key = (k) => page.keyboard.press(k);
  await page.keyboard.down('KeyQ');
  await key('KeyB');
  await expect(page.locator('#burst-status')).toContainText('%');
  await expect(page.locator('#burst-name')).toHaveText('MAGNETIC BURST');
  await key('Escape');
  await page.keyboard.up('KeyQ');
  await page.locator('#impact-time').uncheck();
  await page.locator('#burst-fx').uncheck();
  await page.locator('#resume').click();
  await expect(page.locator('#burst-status')).toHaveText('준비');
  await key('KeyQ');
  await expect(page.locator('#burst-status')).toContainText('s');
  await key('KeyB');
  await expect(page.locator('#burst-name')).toHaveText('FOCUS BURST');
  await key('Escape');
  await page.locator('#restart').click();
  await expect(page.locator('#burst-status')).toHaveText('준비');
  expect(errors).toEqual([]);
});
test('vortex rendering, focus loss, slow motion clock, shield explosion and reset', async ({
  page,
}, info) => {
  await page.goto('/?mode=combat&qa');
  await page.locator('[data-scenario="15"]').click();
  const key = (k) => page.keyboard.press(k);
  await page.mouse.move(620, 390);
  await page.keyboard.down('KeyQ');
  await page.waitForTimeout(340);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('KeyQ');
  await expect(page.locator('#settings')).toBeVisible();
  expect(await page.evaluate(() => trainingQA.session.burst.charging)).toBe(
    false
  );
  await page.locator('#resume').click();
  await key('KeyB');
  await key('KeyB');
  await expect(page.locator('#burst-name')).toHaveText('MAGNETIC VORTEX');
  await key('KeyQ');
  await expect(page.locator('#burst-message')).toHaveText('VORTEX ACTIVE');
  await page.screenshot({ path: info.outputPath('vortex.png') });
  await expect
    .poll(() => page.evaluate(() => trainingQA.audio.lastPlayed.has('implode')))
    .toBe(true);
  await key('Escape');
  await page.locator('#restart').click();
  await key('KeyE');
  for (let i = 0; i < 3; i++) {
    await key('KeyB');
    await expect
      .poll(() => page.evaluate(() => trainingQA.session.burst.mode))
      .toBe(i + 1);
  }
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.shield.formed))
    .toBe(true);
  await key('KeyQ');
  await expect
    .poll(() => page.evaluate(() => trainingQA.session.burst.lastMode))
    .toBe(3);
  expect(await page.evaluate(() => trainingQA.session.shield.engaged)).toBe(
    false
  );
  const timing = await page.evaluate(() => {
    const b = trainingQA.burst;
    b.impact.reset();
    b.cue({ type: 'critical', amount: 70, mass: 45 });
    const frozen = b.delta(0.05);
    b.impact.reset();
    b.cue({ type: 'destroy', mass: 120 });
    return [frozen, b.delta(0.1), b.delta(0.1), b.delta(0.1)];
  });
  expect(timing[0]).toBe(0);
  expect(timing[1]).toBeCloseTo(0.034);
  expect(timing[3]).toBe(0.1);
});
for (const stress of [false, true])
  test(
    'overdrive and chain performance ' + (stress ? 36 : 25),
    async ({ page }, info) => {
      test.setTimeout(90000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/?mode=combat&qa' + (stress ? '&stress' : ''));
      await page.locator('[data-scenario="18"]').click();
      await page.mouse.move(640, 310);
      await page.keyboard.down('KeyQ');
      await page.keyboard.press('KeyE');
      await expect(page.locator('#burst-status')).toHaveText('MAX', {
        timeout: 30000,
      });
      const before = await page.evaluate(() => ({
        bots: trainingQA.session.combat.living,
        metals: trainingQA.session.arena.metals.filter((m) => m.magnetic)
          .length,
      }));
      await expect
        .poll(() => page.evaluate(() => trainingQA.session.shield.formed))
        .toBe(true);
      const actions = async () => {
        await page.waitForTimeout(60);
        await page.keyboard.up('KeyQ');
        await page.waitForTimeout(560);
        await page.keyboard.down('KeyD');
        await page.keyboard.down('KeyF');
        await page.keyboard.press('Space');
        await page.waitForTimeout(880);
        await page.keyboard.up('KeyD');
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(860);
        await page.keyboard.up('KeyW');
        await page.keyboard.up('KeyF');
      };
      const [metrics] = await Promise.all([
        page.evaluate(async () => {
          const q = trainingQA,
            s = q.session,
            b = s.burst,
            r = q.scene.renderer,
            gl = r.getContext();
          const frames = [],
            start = await new Promise(requestAnimationFrame);
          let last = start,
            maxWaves = 0,
            verts = 0,
            shield = 0;
          while (last - start < 5000) {
            const now = await new Promise(requestAnimationFrame);
            frames.push(now - last);
            last = now;
            maxWaves = Math.max(maxWaves, b.waves.length);
            verts = Math.max(verts, q.burst.lines.geometry.drawRange.count);
            shield = Math.max(shield, s.shield.count);
          }
          frames.sort((a, b) => a - b);
          return {
            mode: b.lastMode,
            casts: b.casts,
            moved: b.moved,
            cores: b.chain.detonations,
            best: b.chain.best,
            kills: s.combat.damage.kills,
            maxWaves,
            verts,
            shield,
            fps: +((frames.length * 1000) / (last - start)).toFixed(1),
            p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1),
            width: gl.drawingBufferWidth,
            height: gl.drawingBufferHeight,
            geometry: r.info.memory.geometries,
            overdrive: q.audio.lastPlayed.has('overdrive'),
            hp: s.player.hp,
          };
        }),
        actions(),
      ]);
      console.log('burst-render ' + JSON.stringify({ ...before, ...metrics }));
      expect(before.bots).toBe(stress ? 36 : 25);
      expect(before.metals).toBe(stress ? 160 : 80);
      expect(metrics.mode).toBe(4);
      expect(metrics.casts).toBe(1);
      expect(metrics.overdrive).toBe(true);
      expect(metrics.verts).toBeGreaterThan(0);
      expect(metrics.moved).toBeGreaterThan(0);
      for (let i = 0; i < 3; i++) {
        if (!(await page.locator('#settings').isVisible()))
          await page.keyboard.press('Escape');
        await page.locator('#restart').click();
        await expect(page.locator('#burst-status')).toHaveText('준비');
        expect(
          await page.evaluate(() => [
            trainingQA.session.burst.waves.length,
            trainingQA.session.burst.chain.pending.length,
            trainingQA.session.burst.casts,
          ])
        ).toEqual([0, 0, 0]);
      }
      expect(
        await page.evaluate(
          () => trainingQA.scene.renderer.info.memory.geometries
        )
      ).toBeLessThanOrEqual(metrics.geometry + 6);
      expect(errors).toEqual([]);
    }
  );

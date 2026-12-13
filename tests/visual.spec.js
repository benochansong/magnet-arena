import { test, expect } from '@playwright/test';
test('quality, motion, mixer and stable world after reload', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250));
  });
  await page.goto('/?mode=campaign&qa&test=89');
  for (let j = 0; j < 2; j++) {
    await page.click('#deploy');
    await page.waitForFunction(() => window.trainingQA?.session.time > 0.3);
    if (!j) {
      for (let i = 0; i < 4; i++) {
        await page.click('#trial-action');
        await page.waitForTimeout(350);
        const result = await page.evaluate(() => {
          const q = trainingQA;
          return [
            q.scene.pipeline.tier,
            q.session.environment.audit(),
            q.scene.renderer.info.memory.textures,
            q.audio.buses.size,
          ];
        });
        console.log('tier', result);
        expect(result[0]).toBe((3 + i) % 4);
        expect(result[1]).toBeTruthy();
        expect(result[3]).toBe(8);
      }
      await page.keyboard.press('Escape');
      await page.locator('.tune summary').first().click();
      await page.check('#reduced');
      await page.selectOption('#quality', '1');
      await page.locator('.tune summary').last().click();
      await page.locator('#music').fill('22');
      await page.screenshot({ path: info.outputPath('settings13.png') });
      await page.reload();
    } else {
      expect(
        await page.evaluate(() => [
          trainingQA.audio.levels.music,
          trainingQA.scene.pipeline.tier,
          trainingQA.scene.pipeline.reduced,
          trainingQA.scene.camera.zoom,
        ])
      ).toEqual([0.22, 1, true, false]);
    }
  }
  expect(errors).toEqual([]);
});
test('intro freezes gameplay, skip restores control, actual screen ray remains aligned', async ({
  page,
}, info) => {
  await page.goto('/?mode=campaign&test=87&qa');
  await page.selectOption('#boss-pick', '4');
  await page.click('#deploy');
  await page.waitForSelector('#cinema');
  const sample = () =>
    page.evaluate(() => {
      const s = trainingQA.session;
      return [s.player.hp, s.field.energy, s.time, s.run.stats.time];
    });
  const before = await sample();
  await page.mouse.down();
  await page.keyboard.down('KeyQ');
  await page.waitForTimeout(350);
  expect(await sample()).toEqual(before);
  await page.screenshot({ path: info.outputPath('intro.png') });
  await page.click('#cinema button');
  await page.waitForFunction(() => !trainingQA.session.run.chief.intro);
  await page.mouse.up();
  await page.keyboard.up('KeyQ');
  expect(
    await page.evaluate(() => {
      const c = trainingQA.scene.camera;
      c.shake = 0.17;
      c.update(0, 3, 0.01);
      const p = c.aim({ x: 720, y: 345 }, 1280, 800).clone().project(c.camera);
      return Math.hypot((1 + p.x) * 640 - 720, (1 - p.y) * 400 - 345);
    })
  ).toBeLessThan(0.001);
});

test('pooled visual debris, restart mixer and six live unit renderers', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=campaign&test=77&qa');
  await page.click('#deploy');
  await page.click('#trial-action');
  await page.waitForFunction(() => trainingQA.session.combat.living === 6);
  const sample = await page.evaluate(() => {
    const q = trainingQA,
      fx = q.flux;
    for (let i = 0; i < 600; i++) {
      const e = { type: 'destroy', x: 1, y: 0, z: 1, mass: 110 };
      fx.cue(e);
      q.audio.play(e);
    }
    return [
      fx.pool.length,
      fx.pool.filter((p) => p.t > 0).length,
      q.audio.voices,
      q.scene.actors.all.length,
    ];
  });
  expect(sample[0]).toBe(460);
  expect(sample[1]).toBe(460);
  expect(sample[2]).toBeLessThanOrEqual(24);
  expect(sample[3]).toBe(4);
  await page.keyboard.press('Escape');
  await page.click('#restart');
  await page.waitForFunction(() => trainingQA.session.combat.living === 0);
  expect(
    await page.evaluate(
      () => trainingQA.flux.pool.filter((p) => p.t > 0).length
    )
  ).toBe(0);
  await page.mouse.down();
  await page.waitForFunction(
    () =>
      trainingQA.session.field.pulling && trainingQA.audio.hum.gain.value > 0.01
  );
  await page.mouse.up();
  expect(errors).toEqual([]);
});

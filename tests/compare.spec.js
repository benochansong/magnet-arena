import { test, expect } from '@playwright/test';
test('visual reference shots and counters', async ({ page }) => {
  test.skip(!process.env.ARENA_CAPTURE);
  test.setTimeout(210000);
  const dir = 'comparison.local/' + process.env.ARENA_CAPTURE + '/';
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 900));
  });
  const shot = async (name) => {
    await page.screenshot({ path: dir + name + '.png' });
  };
  const go = async (n) => {
    await page.goto(
      '/?mode=campaign&qa&test=' + n + (n < 61 ? '&practice=1' : '')
    );
    await page.locator('#deploy').click();
    await page.waitForFunction(() => window.trainingQA?.session.time > 0.4);
    await page.evaluate(() => (trainingQA.session.player.invulnerableFor = 60));
  };
  for (let i = 0; i < 5; i++) {
    await go(56 + i);
    const data = await page.evaluate(async () => {
      const q = trainingQA,
        s = q.session,
        r = q.scene.renderer,
        start = await new Promise(requestAnimationFrame),
        times = [];
      let last = start;
      while (last - start < 2200) {
        const t = await new Promise(requestAnimationFrame);
        times.push(t - last);
        last = t;
      }
      return {
        fps: Math.round((times.length * 1000) / (last - start)),
        p95: times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)],
        calls: r.info.render.calls,
        tris: r.info.render.triangles,
        bodies: s.arena.physics.world.bodies.length,
        audit: s.environment.audit(),
        tex: r.info.memory.textures,
        ratio: r.getPixelRatio(),
      };
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    console.log(
      'capture',
      i,
      JSON.stringify(data),
      (await cdp.send('Runtime.getHeapUsage')).usedSize
    );
    expect(data.audit).toBe(true);
    await shot('world' + i);
    if (!i) {
      await page.evaluate(() => {
        trainingQA.scene.camera.zoom = false;
        trainingQA.scene.camera.camera.fov = 18;
      });
      await shot('hero');
      await page.evaluate(() => {
        const s = trainingQA.session;
        trainingQA.scene.camera.camera.fov = 35;
        for (const [i, k] of [
          'scout',
          'striker',
          'gunner',
          'guard',
          'titan',
          'drone',
        ].entries()) {
          s.combat.spawn(k);
          const e = s.combat.enemies.at(-1);
          e.pos.set((i - 2.5) * 2.45, e.pos.y, -2);
          e.body.aabbNeedsUpdate = true;
        }
      });
      await shot('units');
    }
    if (i === 1) {
      await page.mouse.move(610, 300);
      await page.mouse.down();
      await page.waitForTimeout(730);
      await shot('pull');
      await page.mouse.up();
      await page.keyboard.press('Digit4');
      await page.mouse.down({ button: 'right' });
      await page.waitForTimeout(1050);
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(80);
      await shot('heavy');
      await page.evaluate(() => {
        const s = trainingQA.session;
        for (const o of s.environment.structures.slice(0, 4))
          s.environment.strike({
            p: o.parts[0],
            damage: 5000,
            dir: s.player.facing,
            cause: 'metal',
          });
      });
      await page.waitForTimeout(290);
      await shot('collapse');
    }
    if (i === 2) {
      await page.keyboard.down('KeyQ');
      await page.waitForFunction(() => trainingQA.session.burst.level === 1);
      await shot('charge');
      await page.keyboard.up('KeyQ');
      await page.waitForTimeout(230);
      await shot('burst');
    }
  }
  for (const n of [7, 25, 30, 32]) {
    await page.goto('/?mode=combat&qa');
    await page.locator('[data-scenario="' + n + '"]').click();
    await page.mouse.move(640, 290);
    if (n === 7) {
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(950);
      await shot('shield');
      continue;
    }
    await page.mouse.down();
    await expect(page.locator('#titan-mode')).toHaveText('ASSEMBLY READY');
    await page.keyboard.press('KeyR');
    await page.mouse.up();
    await page.waitForFunction(() => trainingQA.session.titan.online);
    await page.waitForTimeout(200);
    await shot('titan' + n);
  }
  await page.goto('/?mode=campaign&qa&test=74');
  await page.selectOption('#boss-pick', '4');
  await page.selectOption('#phase-pick', '4');
  await page.click('#deploy');
  await page.waitForFunction(
    () => window.trainingQA?.session.run.chief?.phase === 4
  );
  await page.evaluate(async () => {
    const s = trainingQA.session,
      b = s.run.chief;
    s.player.invulnerableFor = 30;
    b.e.pos.set(0, 1.38, -4);
    b.e.body.aabbNeedsUpdate = true;
    const { patterns } = await import('/src/training/boss/Patterns.ts');
    b.startCast(patterns[4][3].find((p) => p.shape === 'ultimate'));
  });
  await page.waitForTimeout(420);
  await expect(page.locator('#boss-readout')).toBeVisible();
  expect(
    await page.evaluate(() => trainingQA.session.run.chief.cast.name)
  ).toBe('FINAL OVERDRIVE');
  await shot('overlord-titan');
  await page.waitForFunction(
    () => trainingQA.session.run.chief.state !== 'TELEGRAPH'
  );
  await page.waitForTimeout(140);
  await shot('final-overdrive');
  expect(errors).toEqual([]);
});

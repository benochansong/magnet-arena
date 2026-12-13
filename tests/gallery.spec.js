import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
test('capture actual models from live combat canvas', async ({ page }) => {
  test.skip(!process.env.ARENA_GALLERY);
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const dir = 'comparison.local/models';
  mkdirSync(dir, { recursive: true });
  const capture = async (name, kind, index) => {
    const data = await page.evaluate(
      async ([kind, index]) => {
        const q = trainingQA,
          s = q.session,
          r = q.scene.renderer,
          cam = q.scene.camera.camera;

        const v = cam.position.clone();
        let radius = 4;
        if (kind === 'unit') {
          const e = s.combat.enemies[index];
          v.copy(e.pos);
          radius = e.spec.radius * 2.9;
        } else if (kind === 'boss') {
          v.copy(s.run.chief.e.pos);
          v.y += 1.26;
          radius = 6.2;
        } else if (kind === 'weapon') {
          const a = s.titan.parts;
          v.set(0, 0, 0);
          for (const m of a) v.add(m.body.position);
          v.multiplyScalar(1 / a.length);
          radius =
            Math.max(3, ...a.map((m) => v.distanceTo(m.body.position) + 1.1)) *
            1.23;
        } else v.set(0, 0, 0);
        const c = cam.clone();
        c.aspect = 1.6;
        c.fov = 39;
        c.updateProjectionMatrix();
        c.position.copy(v);
        if (kind === 'world')
          c.position.add(cam.position.clone().set(10, 22, 23));
        else
          c.position.add(
            cam.position.clone().set(0.94, 1.38, 2.48).multiplyScalar(radius)
          );
        c.lookAt(v);
        c.updateMatrixWorld();
        const screen = document.createElement('canvas');
        screen.width = 560;
        screen.height = 350;
        // Use the live world and renderer. No overlaid DOM or baked illustration.
        const old = q.scene.camera.camera;
        try {
          q.scene.camera.camera = c;
          q.scene.pipeline.draw(s, 0);
          screen.getContext('2d').drawImage(r.domElement, 0, 0, 560, 350);
        } finally {
          q.scene.camera.camera = old;
          q.scene.pipeline.draw(s, 0);
        }
        return screen.toDataURL('image/webp', 0.86).split(',')[1];
      },
      [kind, index]
    );
    expect(data.length).toBeGreaterThan(1700);
    writeFileSync(dir + '/' + name + '.webp', Buffer.from(data, 'base64'));
  };
  const go = async (n) => {
    await page.goto(
      '/?mode=campaign&qa&test=' + n + (n < 61 ? '&practice=1' : '')
    );
    await page.click('#deploy');
    await page.waitForFunction(() => window.trainingQA?.session.time > 0.3);
  };
  const unitsOnly=process.env.ARENA_GALLERY==='units';
  if(!unitsOnly) for (let i = 0; i < 5; i++) {
    await go(56 + i);
    await capture('world' + i, 'world', i);
    await go(65 + i);
    await page.waitForFunction(
      () => trainingQA.session.run.chief?.state === 'TELEGRAPH'
    );
    await capture('boss' + i, 'boss', i);
  }
  await go(77);
  await page.click('#trial-action');
  await page.waitForFunction(() => trainingQA.session.combat.living === 6);
  await page.evaluate(()=>{const p=trainingQA.session.player.body;p.position.set(4,.55,11);p.aabbNeedsUpdate=true});
  for (let i = 0; i < 6; i++) {
    await page.evaluate((n) => {
      const e = trainingQA.session.combat.enemies[n];
      e.pos.set(0, e.spec.radius + 0.2, 3);
      e.facing.set(0.42, 0, 0.92);
      e.body.aabbNeedsUpdate = true;
    }, i);
    await page.waitForTimeout(60);
    await capture('unit' + i, 'unit', i);
    await page.evaluate((n) => {
      const e = trainingQA.session.combat.enemies[n];
      e.pos.set(14 + n, 2, -15);
      e.body.aabbNeedsUpdate = true;
    }, i);
  }
  if(!unitsOnly) for (let i = 0; i < 8; i++) {
    await page.goto('/?mode=combat&qa');
    await page.click('[data-scenario="' + (25 + i) + '"]');
    await page.mouse.move(640, 290);
    await page.mouse.down();
    await expect(page.locator('#titan-mode')).toHaveText('ASSEMBLY READY');
    await page.keyboard.press('KeyR');
    await page.mouse.up();
    await page.waitForFunction(() => trainingQA.session.titan.online);
    await capture('weapon' + i, 'weapon', i);
  }
  expect(errors).toEqual([]);
});

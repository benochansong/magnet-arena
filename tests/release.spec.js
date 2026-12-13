import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = pathToFileURL(resolve('dist/index.html')).href;
function monitor(page) {
  const issues = [];
  page.on('pageerror', (e) => issues.push(e.message));
  return issues;
}
test('118 121 accelerated campaign follows all 25 waves, overlays, stage loads and one ending', async ({
  page,
}, info) => {
  test.setTimeout(270000);
  const errors = monitor(page);
  await page.goto('/?mode=campaign&qa');
  await page.click('[data-level=normal]');
  await page.click('#deploy');
  await page.waitForFunction(() => window.trainingQA?.session.time > 0);
  const report = await page.evaluate(async () => {
    const q = trainingQA,
      s0 = q.session,
      r = s0.run;
    const stages = [],
      bosses = [],
      encounters = new Set(),
      upgrades = [],
      times = [];
    let old = s0,
      time = performance.now(),
      last = time;
    const neutral = { mx: 0, mz: 0, pull: false, aim: { x: 0, z: 0 } };
    let i = 0;
    while (++i < 10000 && !r.over) {
      await new Promise(requestAnimationFrame);
      const s = q.session,
        c = s.combat;
      if (!stages.includes(r.plan.stage.id)) {
        stages.push(r.plan.stage.id);
        if (s !== old) {
          times.push(Math.round(performance.now() - last));
          if (old.arena.physics.world.bodies.length > 0)
            throw Error('Leaked prior stage');
        }
        old = s;
      }
      if (r.selecting) {
        if (!document.querySelector('.pick')) continue;
        upgrades.push(r.plan.n);
        document.querySelector('.pick').click();
        continue;
      }
      // Fast-forward only the director and intermission clocks, retaining normal physics and renderer bindings.
      if (r.active) {
        encounters.add(r.plan.n);
        for (const e of c.enemies) {
          if (!e.alive) continue;
          if (e.boss && !bosses.includes(e.spec.name)) bosses.push(e.spec.name);
          c.damage.hit(e, 50000, e.facing, undefined, 120, 50000);
        }
        r.elapsed += 0.4;
      } else r.timer = 0;
      last = performance.now();
    }
    return {
      stages,
      bosses,
      upgrades,
      encounters: encounters.size,
      times,
      result: r.phase,
      clears: r.stats.cleared,
      seconds: (performance.now() - time) / 1000,
    };
  });
  console.log('campaign-browser', JSON.stringify(report));
  expect(report.result).toBe('VICTORY');
  expect(report.stages.length).toBe(5);
  expect(report.bosses.length).toBe(5);
  expect(report.encounters).toBe(25);
  expect(report.clears).toBe(25);
  expect(new Set(report.upgrades).size).toBe(24);
  await expect(page.locator('#outcome')).toContainText('CAMPAIGN COMPLETE');
  await page.waitForTimeout(900);
  await page.screenshot({ path: info.outputPath('campaign-victory.png') });
  expect(
    await page.evaluate(() => localStorage.getItem('magnet-arena:command'))
  ).toBeNull();
  await page.locator('#outcome a[href*="awards"]').click();
  await expect(page.locator('.tile')).toHaveCount(24);
  await page.click('.back');
  await page.click('#records-link');
  await expect(page.locator('#results')).toContainText('0 RUNS');
  await page.click('.back');
  await expect(page.locator('#pilot')).toBeVisible();
  expect(errors).toEqual([]);
});
test('121 twenty deployments, resets, language and graphics loops after GC', async ({
  page,
}) => {
  test.setTimeout(190000);
  const errors = monitor(page);
  await page.goto('/?mode=campaign&qa&test=56&practice=1');
  await page.click('#deploy');
  await page.waitForFunction(() => window.trainingQA?.session.time > 0.1);
  const cdp = await page.context().newCDPSession(page),
    samples = [];
  for (let i = 1; i <= 20; i++) {
    await page.evaluate((i) => {
      const q = trainingQA,
        s = q.session;
      for (const kind of ['scout', 'gunner', 'striker', 'drone'])
        s.combat.spawn(kind);
      document.getElementById('pause').click();
      for (const [name, value] of [
        ['locale', i % 2 ? 'en' : 'ko'],
        ['quality', String(i % 4)],
      ]) {
        const input = document.getElementById(name);
        input.value = value;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      document.getElementById('restart').click();
    }, i);
    await page.waitForFunction(() => trainingQA.session.time > 0.17);
    if ([1, 4, 8, 12, 16, 20].includes(i)) {
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      samples.push({
        i,
        heap: usedSize,
        ...(await cdp.send('Memory.getDOMCounters')),
        ...(await page.evaluate(() => ({
          bodies: trainingQA.session.arena.physics.world.bodies.length,
          ...trainingQA.scene.renderer.info.memory,
          voices: trainingQA.audio.voices,
          transients: trainingQA.audio.transients.size,
          fx: trainingQA.flux.pool.length,
        }))),
      });
    }
  }
  console.log('release-gc', JSON.stringify(samples));
  const a = samples[1],
    b = samples.at(-1);
  expect(b.jsEventListeners).toBeLessThanOrEqual(a.jsEventListeners + 2);
  expect(b.bodies).toBe(a.bodies);
  expect(b.fx).toBe(a.fx);
  expect(b.geometries).toBeLessThanOrEqual(a.geometries + 4);
  expect(b.textures).toBeLessThanOrEqual(a.textures + 2);
  expect(errors).toEqual([]);
});
test('122 123 124 125 production offline two-language battle, fullscreen, pause and persistence', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(85000);
  const errors = monitor(page),
    remote = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) remote.push(r.url());
  });
  await page.goto(file);
  await page.click('#language');
  await expect(page.locator('#tutorial-link')).toContainText('Tutorial');
  await page.click('#settings-link');
  await page.click('#fullscreen');
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBeTruthy();
  await page.click('#fullscreen');
  await page.click('[data-tab=sound]');
  await page.check('#muted');
  await page.reload();
  await page.click('[data-tab=sound]');
  await expect(page.locator('#muted')).toBeChecked();
  await page.uncheck('#muted');
  await page.click('.back');
  await page.click('#practice-link');
  await page.click('#train');
  await expect(page.locator('#loading')).toBeHidden();
  await page.mouse.move(640, 310);
  await page.mouse.down();
  await expect(page.locator('#count')).not.toContainText('0 /');
  await page.mouse.up();
  await page.mouse.click(640, 310, { button: 'right' });
  await expect(page.locator('#count')).toContainText('0 /');
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  await page.keyboard.up('d');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#settings')).toBeVisible();
  await page.click('#resume');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings h1')).toContainText('Paused');
  await page.screenshot({ path: info.outputPath('rc-pause.png') });
  expect(await page.evaluate(() => window.trainingQA)).toBeUndefined();
  console.log(
    'production',
    browser.version(),
    await page.evaluate(() => [
      document.documentElement.lang,
      document.querySelector('#arena').width,
    ])
  );
  expect(remote).toEqual([]);
  expect(errors).toEqual([]);
});
test('122 WebGL failure offers recovery and blocked storage still loads', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (id, ...args) {
      return id === 'webgl2' ? null : context.call(this, id, ...args);
    };
  });
  await page.goto(file + '?mode=training');
  await expect(page.locator('#loading')).toContainText('WebGL 2');
  await expect(page.locator('#low')).toBeVisible();
  await expect(page.locator('#retry-load')).toBeVisible();
  await page.click('#loading a');
  await expect(page.locator('#tutorial-link')).toBeVisible();
});
test('123 localization audit of primary surfaces', async ({ page }) => {
  test.setTimeout(110000);
  await page.addInitScript(() =>
    localStorage.setItem(
      'magnet-arena:interface',
      JSON.stringify({ lang: 'en', version: 1 })
    )
  );
  const gaps = new Set();
  for (const route of [
    'home',
    'campaign',
    'endless',
    'boss',
    'practice',
    'tutorial',
    'lesson&n=4',
    'settings',
    'codex',
    'awards',
    'records',
  ]) {
    await page.goto('/?mode=' + route);
    await page.waitForTimeout(300);
    const scan = async () => {
      for (const line of await page.evaluate(() =>
        document.body.innerText
          .split('\n')
          .filter((s) => /[가-힣]/.test(s) && !s.includes('한국어'))
      ))
        gaps.add(line.trim());
    };
    await scan();
    if (route === 'settings' || route === 'codex') {
      for (const b of await page.locator('.tabs button').all()) {
        await b.click();
        await scan();
      }
    }
  }
  console.log('translation-gaps', JSON.stringify([...gaps].slice(0, 45)));
  expect(gaps.size).toBe(0);
});

test('123 live English combat HUD, objectives and controls', async ({
  page,
}) => {
  test.setTimeout(95000);
  await page.addInitScript(() =>
    localStorage.setItem(
      'magnet-arena:interface',
      JSON.stringify({ lang: 'en', version: 1 })
    )
  );
  const gaps = new Set();
  const scan = async () => {
    const lines = await page.evaluate(() =>
      document.body.innerText
        .split('\n')
        .filter((s) => /[가-힣]/.test(s) && !s.includes('한국어'))
    );
    for (const line of lines) gaps.add(line.trim());
  };
  for (const scenario of [56, 69]) {
    await page.goto(
      '/?mode=campaign&qa&test=' +
        scenario +
        (scenario === 56 ? '&practice=1' : '')
    );
    await page.click('#deploy');
    await page.waitForFunction(() => window.trainingQA?.session.time > 0.45);
    if (scenario === 69)
      await page.waitForFunction(() => trainingQA.session.run.chief);
    await scan();
    await page.mouse.move(640, 260);
    await page.mouse.down();
    await page.waitForTimeout(550);
    await scan();
    await page.mouse.up();
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(510);
    await scan();
    await page.keyboard.press('Escape');
    await scan();
  }
  console.log('battle-gaps', JSON.stringify([...gaps].slice(0, 45)));
  expect(gaps.size).toBe(0);
});

test('121 125 twenty production menu and practice round trips', async ({
  page,
}) => {
  test.setTimeout(220000);
  const errors = monitor(page),
    samples = [];
  const cdp = await page.context().newCDPSession(page);
  await page.goto(file);
  for (let i = 1; i <= 20; i++) {
    await page.click('#practice-link');
    await page.click('#train');
    await expect(page.locator('#loading')).toBeHidden();
    await expect(page.locator('#arena')).toBeVisible();
    await page.mouse.move(640, 310);
    await page.mouse.down();
    await expect(page.locator('#count')).not.toContainText('0 /');
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await expect(page.locator('#settings')).toBeVisible();
    // Reloading the entry point closes the previous document including audio and WebGL.
    await page.goto(file);
    await expect(page.locator('#pilot')).toBeVisible();
    if (i % 5 === 0) {
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = await cdp.send('Runtime.getHeapUsage');
      samples.push({
        i,
        heap: heap.usedSize,
        ...(await cdp.send('Memory.getDOMCounters')),
      });
    }
  }
  console.log('menu-gc', JSON.stringify(samples));
  expect(samples.at(-1).documents).toBeLessThanOrEqual(
    samples[0].documents + 2
  );
  expect(errors).toEqual([]);
});

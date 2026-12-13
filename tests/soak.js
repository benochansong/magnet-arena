// Standalone rendered endurance run. No storage shared with the user's browser.
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
const repeat = process.argv.includes('--candidate');
const errors = [];
const server = await createServer({
  server: {
    host: '127.0.0.1',
    port: repeat ? 4180 : 4179,
    strictPort: true,
    watch: null,
    hmr: false,
  },
});
const path = repeat
  ? 'comparison.local/soak-rc.jsonl'
  : 'comparison.local/soak.jsonl';
mkdirSync('comparison.local', { recursive: true });
writeFileSync(path, '');
const log = (value) => {
  appendFileSync(path, JSON.stringify(value) + '\n');
  console.log(value);
};
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    log({ error: e.message });
  });
  await page.addInitScript(
    (silent) =>
      localStorage.setItem(
        'magnet-arena:visual',
        JSON.stringify({
          quality: '0',
          resolution: '78',
          shadows: '0',
          bloom: '0',
          particles: '35',
          muted: silent,
        })
      ),
    !repeat
  );
  await page.goto(server.resolvedUrls.local[0] + '?mode=endless&qa');
  await page.click('[data-level=easy]');
  await page.click('#deploy');
  await page.waitForFunction(() => window.trainingQA?.session.time > 0);
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(() => {
    const q = trainingQA,
      stats = (window.probe = {
        frames: 0,
        kills: 0,
        high: 0,
        restarts: 0,
        wave: 0,
        peak: 0,
      });
    let last = 0,
      fire = 0,
      mark = 0;
    function play(now) {
      const s = q.session,
        r = s.run,
        c = s.combat,
        f = s.field,
        p = s.player.body.position,
        a = q.input;
      stats.frames++;
      stats.high = Math.max(stats.high, c.living);
      stats.peak = Math.max(stats.peak, s.arena.metals.length);
      if (r.over) {
        stats.restarts++;
        stats.kills += r.stats.kills;
        document.getElementById('retry').click();
      } else if (r.selecting) document.querySelector('.pick')?.click();
      else if (!r.active) {
        if (!document.getElementById('skip').hidden) r.skip();
      } else if (now - last > 80) {
        last = now;
        stats.wave = Math.max(stats.wave, r.plan.n);
        let target = c.enemies
          .filter((e) => e.alive)
          .sort((x, y) => x.pos.distanceTo(p) - y.pos.distanceTo(p))[0];
        const angle = now * 0.00063,
          dx = Math.cos(angle) * 8 - p.x,
          dz = Math.sin(angle) * 8 - p.z;
        a.keys.clear();
        if (Math.abs(dx) > 1) a.keys.add(dx > 0 ? 'KeyD' : 'KeyA');
        if (Math.abs(dz) > 1) a.keys.add(dz > 0 ? 'KeyS' : 'KeyW');
        if (target) {
          const v = q.scene.camera.camera.position
            .clone()
            .copy(target.pos)
            .project(q.scene.camera.camera);
          a.pointer = { x: 640 * (1 + v.x), y: 360 * (1 - v.y) };
        }
        a.left = f.energy > 16 && f.held.length < 6;
        if (target && f.held.length && !f.cooldown && now - fire > 410) {
          fire = now;
          a.queue.attack = 0;
          a.queue.repel = true;
        }
        if (target && now - mark > 7500 && f.energy > 48) {
          mark = now;
          a.queue.burstStart = true;
        } else if (s.burst.charging) a.queue.burstEnd = true;
      }
      requestAnimationFrame(play);
    }
    requestAnimationFrame(play);
  });
  const start = Date.now(),
    duration = Number(process.argv[2] ?? 1800);
  for (;;) {
    const sec = (Date.now() - start) / 1000;
    const data = await page.evaluate(() => {
      const q = trainingQA,
        s = q.session,
        r = s.run;
      return {
        ...window.probe,
        time: s.time,
        phase: r.phase,
        alive: s.combat.living,
        w: r.plan.n,
        total: probe.kills + r.stats.kills,
        metals: s.arena.metals.length,
        bodies: s.arena.physics.world.bodies.length,
        fx: q.flux.pool.filter((p) => p.t > 0).length,
        voices: q.audio.voices,
        ...q.scene.renderer.info.memory,
        audit: s.environment.audit(),
      };
    });
    const heap = await cdp.send('Runtime.getHeapUsage'),
      dom = await cdp.send('Memory.getDOMCounters');
    log({ sec: Math.round(sec), ...data, heap: heap.usedSize, ...dom });
    if (!data.audit) errors.push('Metal audit failed at ' + sec);
    if (sec >= duration) break;
    await page.waitForTimeout(Math.min(60000, (duration - sec) * 1000));
  }
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser?.close();
  await server.close();
}

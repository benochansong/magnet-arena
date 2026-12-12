import { test,expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
test('training real input, effects, audio graph, camera, pause, resize and reset',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?mode=training&qa');await expect(page.locator('#count')).toHaveText('0 / 8');
  await page.keyboard.down('KeyD');await expect.poll(()=>page.evaluate(()=>trainingQA.session.player.body.position.x)).toBeGreaterThan(.8);await page.keyboard.up('KeyD');
  await expect.poll(()=>page.evaluate(()=>trainingQA.scene.camera.focus.x)).toBeGreaterThan(.5);
  await page.mouse.move(580,300);await page.mouse.down();
  await expect.poll(()=>page.evaluate(()=>trainingQA.effects.links.geometry.drawRange.count)).toBeGreaterThan(2);
  await expect.poll(()=>page.evaluate(()=>trainingQA.audio.ctx?.state)).toBe('running');
  await page.mouse.up();await page.mouse.click(580,300,{button:'right'});await expect.poll(()=>page.evaluate(()=>trainingQA.session.arena.metals.some(m=>m.lastAttacker==='player'))).toBe(true);
  await page.keyboard.press('Escape');await expect(page.locator('#settings')).toBeVisible();
  const time=await page.evaluate(()=>trainingQA.session.time);await page.waitForTimeout(150);expect(await page.evaluate(()=>trainingQA.session.time)).toBe(time);
  await page.locator('#show-fps').check();await page.locator('#muted').check();
  await page.setViewportSize({width:900,height:600});await page.locator('#restart').click();
  await expect(page.locator('#fps')).toBeVisible();await expect(page.locator('#energyNum')).toHaveText('100');await expect(page.locator('#count')).toHaveText('0 / 8');
  expect(await page.evaluate(()=>trainingQA.scene.camera.camera.aspect)).toBe(1.5);
  expect(errors).toEqual([]);
});
test('offline file menu reaches standalone training range',async({page,context})=>{
  await context.setOffline(true);await page.goto(pathToFileURL(resolve('dist/index.html')).href);
  await page.getByRole('link',{name:/자기장 시험장/}).click();await expect(page.locator('#count')).toHaveText('0 / 8');
});


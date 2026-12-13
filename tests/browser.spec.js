import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const qa=page=>page.evaluate(()=>window.__arenaQA.state());
const start=page=>page.getByRole('button',{name:/아레나 진입/}).click();
function watchErrors(page){
 const seen=[];page.on('pageerror',e=>seen.push(e.message));
 page.on('console',x=>{if(x.type()==='error')seen.push(x.text());});
 return seen;
}
async function aimAt(page,x,z,y){
 const p=await page.evaluate(({x,z,y})=>window.__arenaQA.screen(x,z,y),{x,z,y});
 await page.mouse.move(p.x,p.y);return p;
}
test('real browser: start, keyboard move, mouse collect and shoot, pause and restart',async ({page})=>{
 const errors=watchErrors(page);
 await page.goto('/?mode=classic&qa&seed=4');await expect(page.getByRole('heading',{name:'MAGNET ARENA'})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>!!window.__arenaQA)).toBe(true);
 await start(page);await expect(page.locator('body')).toHaveAttribute('data-state','combat');
 const z=(await qa(page)).player.z;
 await page.keyboard.down('KeyW');
 try{await expect.poll(async()=>(await qa(page)).player.z).toBeLessThan(z-.45);}finally{await page.keyboard.up('KeyW');}
 let snap=await qa(page),center=snap.enemies.find(e=>Math.abs(e.x)<.65);
 expect(center).toBeTruthy();
 await aimAt(page,center.x,center.z);await page.mouse.down();
 try{await expect.poll(async()=>(await qa(page)).player.ready).toBeGreaterThanOrEqual(3);}finally{await page.mouse.up();}
 snap=await qa(page);center=snap.enemies.find(e=>e.id===center.id);
 const pos=await aimAt(page,center.x,center.z);
 await page.mouse.click(pos.x,pos.y,{button:'right'});
 await expect.poll(async()=>(await qa(page)).kills).toBeGreaterThan(0);
 await page.keyboard.press('Escape');await expect(page.getByRole('heading',{name:'일시정지'})).toBeVisible();
 const paused=await qa(page);await page.waitForTimeout(150);expect(await qa(page)).toEqual(paused);
 await page.getByRole('button',{name:/계속하기/}).click();
 await expect(page.locator('body')).toHaveAttribute('data-state','combat');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'다시 시작'}).click();
 await expect.poll(async()=>(await qa(page)).kills).toBe(0);
 await expect.poll(async()=>(await qa(page)).wave).toBe(1);
 expect(errors).toEqual([]);
});
test('browser fixtures: upgrades, final boss HUD, defeat, victory and saved record',async ({page})=>{
 const errors=watchErrors(page);
 await page.goto('/?mode=classic&qa&seed=4');await start(page);
 // Inject only expensive edge conditions; run outcomes and menus still use the game.
 await page.evaluate(()=>{const s=__arenaQA.sim;for(const e of s.enemies)s.hurt(e,9999,0,0);});
 await expect(page.getByRole('heading',{name:'강화 선택'})).toBeVisible();
 await expect(page.locator('[data-upgrade]')).toHaveCount(3);
 await page.locator('[data-upgrade]').first().click();
 await expect.poll(async()=>(await qa(page)).wave).toBe(2);
 await page.evaluate(()=>{const s=__arenaQA.sim;s.enemies=[];s.wave=5;s.nextWave();});
 await expect(page.locator('#boss')).toBeVisible();
 await page.evaluate(()=>{const s=__arenaQA.sim;s.enemies.find(e=>e.type==='core').hp=168;});
 await expect(page.locator('#boss-phase')).toHaveText(/PHASE 02/);
 await page.evaluate(()=>{const s=__arenaQA.sim;s.player.hp=1;s.hitPlayer(10,0,0);});
 await expect(page.getByRole('heading',{name:'작전 실패'})).toBeVisible();
 await page.getByRole('button',{name:/다시 도전/}).click();
 await page.evaluate(()=>{const s=__arenaQA.sim;s.enemies=[];s.wave=5;s.nextWave();for(const e of s.enemies)s.hurt(e,9999,0,0);});
 await expect(page.getByRole('heading',{name:'작전 성공'})).toBeVisible();
 const before=(await qa(page)).best;expect(before).toBeGreaterThan(1000);
 await page.reload();await expect.poll(async()=>(await qa(page)).best).toBe(before);
 expect(errors).toEqual([]);
});
test('built HTML opens offline without the dev-only test hook or network dependencies',async ({page,context})=>{
 const errors=watchErrors(page);await context.setOffline(true);
 await page.goto(pathToFileURL(resolve('dist/index.html')).href+'?mode=classic&qa');
 await expect(page.getByRole('heading',{name:'MAGNET ARENA'})).toBeVisible();
 await start(page);await expect(page.locator('body')).toHaveAttribute('data-state','combat');
 await expect(page.locator('#remaining')).toHaveText('3');
 await expect(page.locator('#arena')).toBeVisible();
 expect(await page.evaluate(()=>typeof window.__arenaQA)).toBe('undefined');
 expect(errors).toEqual([]);
});

test('audio and reduced-effects settings persist and restore gameplay focus',async ({page})=>{
 const errors=watchErrors(page);
 await page.goto('/?mode=classic&qa&seed=4');await start(page);
 await page.getByRole('button',{name:'소리 켜짐'}).click();
 await expect(page.getByRole('button',{name:'소리 꺼짐'})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'효과 보통'}).click();
 await expect(page.locator('#arena')).toBeFocused();
 await expect(page.getByRole('button',{name:'효과 감소'})).toHaveAttribute('aria-pressed','true');
 await page.reload();
 await expect(page.getByRole('button',{name:'소리 꺼짐'})).toBeVisible();
 await expect(page.getByRole('button',{name:'효과 감소'})).toBeVisible();
 expect(errors).toEqual([]);
});

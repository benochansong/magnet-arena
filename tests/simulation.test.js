import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/simulation.js';
import { C, WAVES } from '../src/settings.js';
import { dist, unit, segmentCircle } from '../src/math.js';
const n=(s,count,input={})=>{for(let i=0;i<count;i++)s.step(typeof input==='function'?input(i):input);};
const fresh=()=>{const s=new Simulation(4);s.start();return s;};

test('swept projectile detects crossings, tangents and misses',()=>{
 assert.equal(segmentCircle(-3,0,3,0,0,0,1),1/3);
 assert.equal(segmentCircle(-4,1,4,1,0,0,1),.5);
 assert.equal(segmentCircle(-3,2,3,2,0,0,1),Infinity);
});
test('pull fills orbit; repel delivers one hit and a real kill',()=>{
 const s=fresh();n(s,55,{pull:true});assert.equal(s.player.orbit.length,C.capacity);
 s.drain();s.step({repel:true,aim:{x:0,z:-1}});n(s,65);
 assert.equal(s.enemies.length,2);assert.equal(s.score,100);assert.equal(s.player.orbit.length,C.capacity-1);
 assert.equal(s.drain().filter(e=>e.type==='hit').length,1);
});
test('orbit shield consumes a fragment before health takes damage',()=>{
 const s=fresh();n(s,42,{pull:true});const start=s.player.orbit.length;
 assert.equal(s.hitPlayer(10,0,4),true);
 assert.equal(s.player.orbit.length,start-1);assert.equal(s.player.hp,100);
 assert.equal(s.hitPlayer(10,0,4),false);
 for(const q of [...s.player.orbit])s.removeProp(q);
 n(s,23);s.hitPlayer(10,0,4);assert.equal(s.player.hp,90);
});
test('three fragments assemble one heavy shot and clear the charge on fire',()=>{
 const s=fresh();n(s,42,{pull:true});
 assert.equal(s.assemble(),true);assert.equal(s.player.orbit.length,C.capacity-3);
 assert.equal(s.assemble(),false);
 s.step({repel:true});assert.equal(s.player.assembled,false);
 assert.ok(s.props.some(q=>q.state==='fired'&&q.charged&&q.strength===108));
});
test('shockwave destroys a panel, whose fragments can be put into orbit',()=>{
 const s=fresh(),wall=s.structures[0];s.player.x=wall.x+2.2;s.player.z=wall.z;s.player.regen=80;
 s.step({pulse:true});assert.equal(wall.hp,23);
 n(s,83);const before=new Set(s.props.map(q=>q.id));s.step({pulse:true});
 assert.equal(wall.hp,0);assert.ok(!s.world.bodies.includes(wall.body));
 const fragments=s.props.filter(q=>!before.has(q.id));assert.ok(fragments.length>=4);
 for(const q of [...s.props])if(before.has(q.id))s.removeProp(q);
 s.step({pull:true});assert.ok(s.player.orbit.some(q=>fragments.includes(q)));
});
test('cost and recovery prevent pulse spam',()=>{
 const s=fresh();s.player.energy=0;s.step({pulse:true});assert.equal(s.player.pulseCd,0);
 assert.ok(s.drain().some(e=>e.type==='empty'));s.player.energy=100;
 s.step({pulse:true});const energy=s.player.energy;s.step({pulse:true});assert.ok(s.player.energy>energy);
 assert.ok(s.player.pulseCd>1);
});
test('anchor dash grabs the post, incurs cost and cannot go through it',()=>{
 const s=fresh();Object.assign(s.player,{x:1,z:10});
 s.step({dash:true,aim:{x:1,z:0}});
 assert.ok(s.drain().some(e=>e.type==='grapple'));assert.equal(s.player.energy,78);
 n(s,28);assert.ok(s.player.x>8.5&&s.player.x<9.7);
 assert.equal(s.player.dash,0);assert.equal(s.player.anchor,null);
});
test('enemy hit stops the run only after the last health is gone',()=>{
 const s=fresh();s.player.hp=3;assert.ok(s.hitPlayer(10,0,0));assert.equal(s.state,'defeat');
 const clock=s.clock;s.step({dash:true,pull:true});assert.equal(s.clock,clock);
});
test('time step caps ammo and bullet counts during heavy play',()=>{
 const s=fresh(),enemy=s.enemies[0];
 for(let i=0;i<180;i++){s.addProp(14,13);s.bullet(enemy,1,0,25,11);}
 assert.ok(s.props.length<=C.maxProps);assert.equal(s.shots.length,C.maxBullets);
});
test('boss alternates barrage and fan, with larger barrages at low health',()=>{
 const s=fresh();s.enemies=[];s.wave=5;s.nextWave();
 const boss=s.enemies.find(e=>e.type==='core');s.enemies=[boss];
 const shoot=()=>{boss.state='windup';boss.timer=0;s.shots=[];s.step();return s.shots.length;};
 assert.equal(shoot(),11);assert.equal(shoot(),5);
 boss.hp=boss.maxHp/2;assert.equal(shoot(),15);assert.equal(shoot(),7);
});
function autoPlay(seed){
 const s=new Simulation(seed);s.start();let state=s.state,steps=0,played=new Set(),used=new Set();
 const preference=['damage','capacity','armor','reactor','reach','dash'];
 while(steps<60*230){
  if(s.state==='victory'||s.state==='defeat')break;
  if(s.state==='upgrade'){
    assert.equal(s.options.length,3);assert.equal(s.choose('not-an-upgrade'),false);
    const selected=preference.find(x=>s.options.includes(x));assert.equal(s.choose(selected),true);
  }
  const p=s.player,alive=[...s.enemies].sort((a,b)=>dist(p.x,p.z,a.x,a.z)-dist(p.x,p.z,b.x,b.z));
  played.add(s.wave);
  if(!alive.length){s.step({pull:true});steps++;continue;}
  const target=alive[0],d=dist(p.x,p.z,target.x,target.z),aim=unit(target.x-p.x,target.z-p.z);
  let mx=aim.z*-1,mz=aim.x;
  if(d<6){mx-=aim.x*.82;mz-=aim.z*.82;}
  else if(d>11){mx+=aim.x*.5;mz+=aim.z*.5;}
  if(Math.abs(p.x)>13)mx-=Math.sign(p.x)*1.4;
  if(Math.abs(p.z)>13)mz-=Math.sign(p.z)*1.4;
  if(s.blocked(p.x+mx*.9,p.z+mz*.9,.66)){mx=-mx;mz=-mz;}
  const bullet=s.shots.some(b=>dist(b.x,b.z,p.x,p.z)<2.6);
  const input={mx,mz,aim,pull:true,repel:d<14&&steps%16===0,
    assemble:target.type==='core'&&p.orbit.filter(q=>q.ready).length>=3&&steps%33===0,
    pulse:(d<3.5||bullet)&&p.pulseCd===0,
  };
  s.step(input);
  s.drain().forEach(e=>used.add(e.type));
  state=s.state;steps++;
 }
 return {s,state,steps,played,used};
}
for(const seed of [4,23,2026])test('full input-only six-wave run with seed '+seed,t=>{
 const {s,state,steps,played,used}=autoPlay(seed);
 assert.equal(state,'victory','wave '+s.wave+', HP '+s.player.hp+', kills '+s.kills);
 assert.equal(played.size,C.waveCount);
 assert.equal(s.kills,WAVES.flatMap(w=>w.enemies).length);
 assert.ok(used.has('boss-down'));
 assert.ok(s.score>9000);
 t.diagnostic('Simulated '+(steps/60).toFixed(1)+'s; final HP '+Math.round(s.player.hp)+'/'+s.player.maxHp+'; score '+s.score);
});

test('shockwave turns a hostile shot into a damaging friendly projectile',()=>{
 const s=fresh();const e=s.enemies[0];s.enemies=[e];
 Object.assign(e,{x:0,z:1.9,cooldown:5,speed:0});s.player.x=0;s.player.z=8;
 const hp=e.hp;e.hp=100;
 s.shots=[{id:999,x:0,z:5,vx:0,vz:8,damage:13,life:2}];
 s.step({pulse:true});assert.equal(s.shots[0].friendly,true);
 const afterPulse=e.hp;n(s,40);
 assert.ok(e.hp<afterPulse,'reflected shot damaged the target');
 assert.ok(hp>0);
});
test('dislodged shield scrap cannot be picked back up immediately',()=>{
 const s=fresh();n(s,42,{pull:true});const q=s.player.orbit.at(-1);
 s.hitPlayer(12,0,3);
 for(const p of [...s.props])if(p!==q)s.removeProp(p);
 n(s,15,{pull:true});
 assert.equal(s.player.orbit.includes(q),false);
 assert.ok(q.reclaim>s.clock);
});

test('assembled core applies its splash once and does not double-hit splash targets',()=>{
 const s=fresh(),[a,b]=s.enemies;s.enemies=[a,b];
 Object.assign(a,{x:0,z:4.3,hp:220,cooldown:8});
 Object.assign(b,{x:2.8,z:4.3,hp:100,cooldown:8});
 n(s,40,{pull:true});s.step({assemble:true,repel:true,aim:{x:0,z:-1}});n(s,21);
 assert.ok(a.hp<200);assert.equal(b.hp,78);
 assert.equal(s.drain().filter(e=>e.type==='burst').length,1);
});

test('reinforcements prevent an early finish, then allow wave advancement',()=>{
 const s=fresh();s.enemies=[];s.nextWave();
 assert.ok(s.pending);const pending=s.pending.roster.length;
 for(const e of s.enemies)s.hurt(e,999,0,0);
 s.step();assert.equal(s.state,'combat');assert.equal(s.enemies.length,0);
 n(s,90);assert.equal(s.enemies.length,pending);assert.equal(s.pending,null);
 for(const e of s.enemies)s.hurt(e,999,0,0);
 s.step();assert.equal(s.state,'upgrade');
});
test('boss receives more damage during the exposed recovery interval',()=>{
 const s=fresh();s.enemies=[];s.wave=5;s.nextWave();
 const e=s.enemies.find(e=>e.type==='core');assert.equal(e.hp,640);
 s.hurt(e,100,0,0);assert.equal(e.hp,588);
 e.open=1;s.hurt(e,100,0,0);assert.equal(e.hp,488);
});

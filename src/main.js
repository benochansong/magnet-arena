import './style.css';
import { ArenaView } from './view.js';
import { Simulation } from './simulation.js';
import { Sounds } from './audio.js';
import { Controls } from './input.js';
import { C, UPGRADES, WAVES } from './settings.js';
export function startCampaign(){
const $=id=>document.getElementById(id);
const canvas=$('arena'),root=document.body,overlay=$('overlay'),primary=$('primary'),secondary=$('secondary');
const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('magnet-arena:'+key))??fallback;}catch{return fallback;}};
const save=(key,value)=>{try{localStorage.setItem('magnet-arena:'+key,JSON.stringify(value));}catch{/* private file mode */}};
const config={muted:load('muted',false)===true,reduced:load('reduced',matchMedia('(prefers-reduced-motion: reduce)').matches)===true};
let best=Math.max(0,parseInt(load('best',0),10)||0),view;
const seed=new URLSearchParams(location.search).get('seed');
const createSim=()=>new Simulation(seed!==null&&Number.isFinite(+seed)?+seed:Date.now());
let sim=createSim(),paused=false,lastState='',acc=0,previous=performance.now(),bannerUntil=0,damageUntil=0;
let slotCount=0,lastFloat=0,clock=0;
const floaters=[];
const sounds=new Sounds(config.muted);
const test=import.meta.env.DEV&&new URLSearchParams(location.search).has('qa');
const set=(id,text)=>{const el=$(id);if(el.textContent!==String(text))el.textContent=text;};
const bars=(id,r)=>{$(id).style.transform='scaleX('+Math.max(0,Math.min(r,1))+')';};
function settings(){
  $('mute').textContent=config.muted?'소리 꺼짐':'소리 켜짐';$('mute').setAttribute('aria-pressed',config.muted);
  $('motion').textContent=config.reduced?'효과 감소':'효과 보통';$('motion').setAttribute('aria-pressed',config.reduced);
}
settings();
$('mute').onclick=()=>{config.muted=!config.muted;settings();sounds.setMuted(config.muted);save('muted',config.muted);if(sim.state==='combat'&&!paused)canvas.focus();};
$('motion').onclick=()=>{config.reduced=!config.reduced;settings();save('reduced',config.reduced);if(sim.state==='combat'&&!paused)canvas.focus();};
function pause(){
  if(sim.state!=='combat'||!view)return;
  paused=!paused;controls.clear();acc=0;if(!paused){canvas.focus();sounds.unlock();}
  paintState();
}
const controls=new Controls(canvas,()=>sim.state==='combat'&&!paused&&!!view,pause);
canvas.tabIndex=-1;
$('pause').onclick=pause;
window.addEventListener('blur',()=>{if(sim.state==='combat'&&!paused&&view)pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&sim.state==='combat'&&!paused&&view)pause();});
function newRun(){
  if(!view)return;
  if(sim.score>best){best=sim.score;save('best',best);}
  for(const f of floaters)f.el.remove();floaters.length=0;
  sim=createSim();paused=false;acc=0;bannerUntil=0;damageUntil=0;lastFloat=-10;
  controls.clear();view.reset();sounds.unlock();sim.start();paintState();canvas.focus();
}
function title(a,b=''){
  const h=$('title'),s=document.createElement('span');s.textContent=a;h.replaceChildren(s);
  if(b){const e=document.createElement('em');e.textContent=b;h.append(e);}
}
function label(el,text){
  const arrow=document.createElement('span');arrow.textContent='↗';el.replaceChildren(document.createTextNode(text+' '),arrow);
}
function paintState(){
  const state=!view?'unavailable':paused?'pause':sim.state;
  if(state===lastState)return;
  lastState=state;root.dataset.state=state;
  $('hud').hidden=['menu','unavailable'].includes(state);$('pause').hidden=state!=='combat';
  overlay.hidden=state==='combat';$('guide').hidden=state!=='menu';$('upgrade-list').hidden=state!=='upgrade';
  primary.hidden=state==='upgrade'||state==='unavailable';secondary.hidden=state!=='pause';
  $('sheet').dataset.state=state;
  $('training-link').hidden=state!=='menu';
  $('battle-link').hidden=state!=='menu';
  set('record','최고 기록 '+best.toLocaleString('ko-KR')+'점');
  if(state==='combat')return;
  controls.clear();acc=0;
  if(state==='menu'){
    set('eyebrow','FOUNDRY PROTOCOL');title('MAGNET','ARENA');set('subtitle','자력의 지배자');
    root.dataset.progress='MAIN_MENU';
    set('description','철판을 뜯어 방패를 만들고, 로봇 잔해를 모아 거대 무기를 조립하세요.');
    label(primary,'클래식 아레나 진입');primary.onclick=newRun;
  } else if(state==='pause'){
    set('eyebrow','OPERATION HOLD');title('일시정지');set('subtitle','아레나가 멈췄습니다');
    set('description','계속하거나 처음부터 다시 도전할 수 있습니다. Esc로도 돌아갈 수 있습니다.');
    label(primary,'계속하기');primary.onclick=pause;secondary.onclick=newRun;primary.focus();
  } else if(state==='upgrade'){
    set('eyebrow','WAVE '+String(sim.wave).padStart(2,'0')+' CLEAR');title('강화','선택');
    set('subtitle','다음 웨이브 · '+WAVES[sim.wave].name);
    set('description','강화 하나를 가져갑니다. 체력 23과 에너지가 회복됩니다.');
    const list=$('upgrade-list');
    list.replaceChildren(...sim.options.map(key=>{
      const u=UPGRADES[key],b=document.createElement('button');b.className='upgrade';b.dataset.upgrade=key;
      for(const [tag,value] of [['b',u.icon],['strong',u.name],['small',u.desc]]){const node=document.createElement(tag);node.textContent=value;b.append(node);}
      b.onclick=()=>{if(sim.choose(key)){sounds.unlock();paintState();canvas.focus();}};
      return b;
    }));list.querySelector('button')?.focus();
  } else if(state==='victory'||state==='defeat'){
    const won=state==='victory';set('eyebrow',won?'MISSION COMPLETE':'MISSION FAILED');
    title('작전',won?'성공':'실패');
    set('subtitle',won?'제련 코어 정지 완료':'장갑 손실 · WAVE '+sim.wave);
    set('description','점수 '+sim.score.toLocaleString('ko-KR')+' · 처치 '+sim.kills+'기 · 웨이브 '+sim.wave+' / '+C.waveCount);
    label(primary,'다시 도전');primary.onclick=newRun;primary.focus();
  } else {
    set('eyebrow','RENDERER UNAVAILABLE');title('WebGL','필요');set('subtitle','3D 화면을 시작하지 못했습니다');
    set('description','Chrome이나 Edge에서 하드웨어 가속을 켠 뒤 다시 열어 주세요. 그래도 안 되면 그래픽 드라이버와 브라우저의 WebGL 지원 여부를 확인해 주세요.');
  }
}
function updateHud(){
  const p=sim.player;
  set('hp-value',Math.ceil(p.hp)+' / '+p.maxHp);bars('hp',p.hp/p.maxHp);
  set('energy-value',Math.floor(p.energy));bars('energy',p.energy/C.maxEnergy);
  if(slotCount!==p.capacity){
    slotCount=p.capacity;$('slots').replaceChildren(...Array.from({length:slotCount},()=>document.createElement('i')));
  }
  const ready=p.orbit.filter(q=>q.ready).length;
  $('slots').setAttribute('aria-label','발사 가능한 파편 '+ready+' / '+p.capacity);
  Array.from($('slots').children).forEach((el,i)=>{el.classList.toggle('active',i<ready);el.classList.toggle('incoming',i>=ready&&i<p.orbit.length);});
  $('armed').hidden=!p.assembled;
  set('wave',String(sim.wave).padStart(2,'0'));set('wave-name',WAVES[sim.wave-1]?.name||'');set('remaining',sim.enemies.length+(sim.pending?.roster.length||0));
  set('score',String(sim.score).padStart(6,'0'));set('best-hud',best.toLocaleString('ko-KR'));
  $('pulse-key').classList.toggle('unavailable',p.pulseCd>0||p.energy<C.pulseCost);
  $('dash-key').classList.toggle('unavailable',p.dashCd>0||p.energy<C.dashCost*p.dashFactor);
  $('assembly-key').classList.toggle('ready',ready>=3||p.assembled);
  const boss=sim.enemies.find(e=>e.type==='core');
  $('boss').hidden=!boss;if(boss){bars('boss-hp',boss.hp/boss.maxHp);set('boss-phase',(boss.hp<=boss.maxHp*.5?'PHASE 02':'PHASE 01')+(boss.open>0?' · 코어 노출':' · 차폐 중'));}
  $('wave-banner').hidden=clock>bannerUntil||sim.state!=='combat'||paused;
  $('hurt-fx').classList.toggle('on',!config.reduced&&clock<damageUntil&&!paused);
}
function popup(e,txt,info=false){
  if(floaters.length>=35)return;
  const el=document.createElement('span');el.className='floater'+(info?' info':'');el.textContent=txt;$('floaters').append(el);
  floaters.push({el,x:e.x,z:e.z,until:clock+.58});
}
function events(){
  for(const e of sim.drain()){
    view.event(e,config.reduced);sounds.play(e.type);
    if(e.type==='wave'){
      bannerUntil=clock+2.45;set('banner-num','WAVE '+String(e.wave).padStart(2,'0'));
      set('banner-title',WAVES[e.wave-1].name);set('banner-tip',WAVES[e.wave-1].tip);
    }
    if(e.type==='reinforce'){
      bannerUntil=clock+1.55;set('banner-num','REINFORCEMENTS');set('banner-title','증원 도착');set('banner-tip','경기장 가장자리에서 적이 추가됩니다.');
    }
    if(e.type==='hit')popup(e,e.amount);
    if(e.type==='block')popup(e,'방어',true);
    if(e.type==='break')popup(e,'잔해 +4',true);
    if(e.type==='empty'&&clock-lastFloat>.65){popup(e,'에너지 부족',true);lastFloat=clock;}
    if(e.type==='damage')damageUntil=clock+.14;
    if((e.type==='clear'||e.type==='victory'||e.type==='defeat')&&sim.score>best){best=sim.score;save('best',best);}
  }
}
function frame(now){
  const dt=Math.min(.05,Math.max(0,(now-previous)/1000));previous=now;clock+=dt;
  if(!paused&&sim.state==='combat'){
    acc=Math.min(acc+dt,C.step*4);
    while(acc>=C.step){
      const aim=view.screenAim(controls.pointer,sim.player);
      sim.step(controls.sample(aim));acc-=C.step;
    }
  }
  events();paintState();
  if(sim.state!=='menu')updateHud();
  view.render(sim,paused?0:dt,config.reduced?0:clock,controls.pointer,config.reduced);
  for(let i=floaters.length-1;i>=0;i--){
    const f=floaters[i],left=f.until-clock;
    if(left<=0){f.el.remove();floaters.splice(i,1);continue;}
    const p=view.project(f.x,f.z,1.65);
    f.el.style.left=p.x+'px';f.el.style.top=p.y-(config.reduced?0:28*(1-left/.58))+'px';
    f.el.style.opacity=Math.min(1,left*4);
  }
  requestAnimationFrame(frame);
}
try{
  view=new ArenaView(canvas);paintState();
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(sim.state==='combat'&&!paused)pause();});
  if(test)window.__arenaQA={get sim(){return sim;},state:()=>({...sim.snapshot(),paused,best}),screen:(x,z,y)=>view.project(x,z,y),renderStats:()=>({...view.renderer.info.render})};
  requestAnimationFrame(frame);
}catch(err){console.error('MAGNET ARENA: '+err.message);paintState();}
}

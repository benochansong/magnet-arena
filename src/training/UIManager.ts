import * as T from 'three';
import type { ArenaManager } from './ArenaManager.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { PlayerController } from './PlayerController.ts';
import type { Cue } from './CollisionSystem.ts';
import { config } from './GameConfig.ts';
export function el<T extends HTMLElement=HTMLElement>(id:string){return document.getElementById(id) as T;}
export function set(id:string,value:string){const node=el(id);if(node.textContent!==value)node.textContent=value;}
export class UIManager {
  labels:HTMLElement[]=[]; messageTime=0;
  constructor(){
    document.body.className='training';document.body.innerHTML=`
    <main id="game"><canvas id="arena" tabindex="0" aria-label="자기장 시험장"></canvas><div class="vignette"></div>
    <header class="topbar"><div class="brand"><span class="sigil">◈</span><div>MAGNET ARENA<small>제련소 · 자기장 시험장</small></div></div>
    <div class="train-score">시험 점수 <b id="pts">000000</b></div>
    <nav><button class="chip" id="pause">메뉴 <kbd>ESC</kbd></button></nav></header>
    <div id="labels"></div><div id="message" role="status"></div>
    <footer id="panel"><section><label>장갑 <b id="health"></b></label><meter id="hpGauge" max="100"></meter><label>자기장 에너지 <b id="energyNum"></b></label><meter id="energyGauge" max="100"></meter></section>
    <section><label>제어 금속 <b id="count"></b></label><label>총 질량 <b id="mass"></b></label><small id="action"></small></section>
    <section id="training-guide">WASD 이동　·　마우스 조준<br>좌클릭 유지 인력　·　우클릭 척력</section><small id="fps" hidden></small></footer>
    <section id="settings" hidden><div><h1>시험장 일시정지</h1><p>주변 금속을 끌어당긴 뒤 표적을 조준해 발사하세요.</p>
    <label><input id="muted" type="checkbox"> 음소거</label><label>음량 <input type="range" min="0" max="100" value="32" id="volume"></label>
    <label><input id="show-fps" type="checkbox"> FPS 표시</label><div class="actions"><button id="resume" class="primary">계속하기</button><button class="chip" id="restart">시험장 초기화</button><a class="chip" href="?">메인 메뉴</a></div></div></section></main>`;
  }
  bind(a:ArenaManager){
    el('labels').replaceChildren();this.labels=a.targets.map(()=>{const label=document.createElement('span');el('labels').append(label);return label;});
    set('message','');this.messageTime=0;
  }
  cue(e:Cue){if(e.type==='empty'||e.type==='hit'){set('message',e.type==='empty'?'자기장 에너지 부족':'표적 명중  −'+e.amount);this.messageTime=.9;}}
  draw(a:ArenaManager,p:PlayerController,m:MagnetSystem,cam:T.Camera,score:number,dt:number,fps:number){
    set('pts',String(score).padStart(6,'0'));set('health',String(p.hp));set('energyNum',String(Math.floor(m.energy)));
    el<HTMLMeterElement>('hpGauge').value=p.hp;el<HTMLMeterElement>('energyGauge').value=m.energy;
    set('count',m.held.length+' / '+config.slots);set('mass',m.mass+' / '+config.capacity);
    set('action',m.cooldown>0?'척력 재사용 '+m.cooldown.toFixed(2)+'s':m.pulling?'인력 활성':m.grace>0?'포획 유지':'척력 준비');
    set('fps',Math.round(fps)+' FPS');this.messageTime-=dt;if(this.messageTime<=0)set('message','');
    a.targets.forEach((t,i)=>{const {x,y,z}=t.body.position,v=new T.Vector3(x,y+1.7,z).project(cam),label=this.labels[i];
      label.hidden=t.hp<=0||Math.abs(v.x)>1||Math.abs(v.y)>.83;
      const text=t.name+'  '+t.hp+'/'+t.maxHp;if(label.textContent!==text)label.textContent=text;
      label.style.left=(v.x+1)*50+'%';label.style.top=(1-v.y)*50+'%';
    });
  }
}


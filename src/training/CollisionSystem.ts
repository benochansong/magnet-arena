import type { Body,ContactEquation } from 'cannon-es';
import type { ArenaManager,Target } from './ArenaManager.ts';
import { config } from './GameConfig.ts';
import type { MetalObject } from './MetalObject.ts';
export interface Cue {type:'pull'|'shot'|'impact'|'hit'|'empty';x:number;y:number;z:number;amount?:number;mass?:number}
export class CollisionSystem {
  score=0;time=0;events:Cue[]=[]; last=new Map<string,number>();
  constructor(arena:ArenaManager){
    const byBody=new Map(arena.metals.map(m=>[m.body,m]));
    const targets=new Map(arena.targets.map(t=>[t.body,t]));
    for(const m of arena.metals)m.body.addEventListener('collide',(e:{body:Body;contact:ContactEquation})=>{
      const speed=Math.abs(e.contact.getImpactVelocityAlongNormal());
      if(speed<config.impactThreshold)return;
      const target=targets.get(e.body);
      if(target&&m.magnetic)this.hit(m,target,speed);
      else if(!byBody.has(e.body)||m.id<byBody.get(e.body)!.id){
        const p=m.body.position;
        if(this.events.length<24)this.events.push({type:'impact',x:p.x,y:p.y,z:p.z,mass:m.mass});
      }
    });
  }
  hit(m:MetalObject,t:Target,speed:number){
    const key=m.id+'-'+t.body.id;
    if(t.hp<=0||this.time-(this.last.get(key)??-10)<.28)return;
    this.last.set(key,this.time);
    const damage=Math.min(t.hp,Math.max(1,Math.round(Math.sqrt(m.mass)*speed*config.damage*m.spec.damage/t.armor)));
    t.hp-=damage;
    if(m.lastAttacker==='player')this.score+=damage+(t.hp===0?100:0);
    const p=t.body.position;
    this.events.push({type:'hit',x:p.x,y:2,z:p.z,amount:damage,mass:m.mass});
    if(t.hp===0)t.body.collisionFilterMask=0;
  }
}


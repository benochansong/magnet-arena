import { Body } from 'cannon-es';
import { box, catalog, config, targets } from './GameConfig.ts';
import { PhysicsWorld } from './PhysicsWorld.ts';
import { MetalObject } from './MetalObject.ts';
export interface Target {name:string;body:Body;hp:number;maxHp:number;armor:number}
export class ArenaManager {
  physics=new PhysicsWorld();
  metals:MetalObject[]=[];
  targets:Target[]=[];
  constructor(count=48){
    for(let i=0;i<count;i++){
      const angle=i*2.39996, ring=i<12?4+i%4:i<36?12+i%7:20+i%6;
      let x=Math.cos(angle)*ring,z=Math.sin(angle)*ring;
      if(Math.abs(Math.abs(x)-12)<2&&Math.abs(Math.abs(z)-12)<2)x+=3;
      this.add(new MetalObject(i,catalog[i%catalog.length],x,z));
    }
    for(const [x,z] of [[-8,2],[11,6],[18,-6]]){
      this.add(new MetalObject(this.metals.length,{name:'절연 블록',mass:14,damage:0,parts:[box(1.3,.65,.9,0x8a7860)]},x,z,false));
    }
    for(const t of targets){
      const body=this.physics.block(t.x,1,t.z,1.9,2,1.15);
      this.targets.push({...t,body,maxHp:t.hp});
    }
  }
  add(m:MetalObject){this.metals.push(m);this.physics.world.addBody(m.body);}
  constrain(){
    for(const m of this.metals){
      const b=m.body,p=b.position;
      if(p.y < -3 || Math.max(Math.abs(p.x),Math.abs(p.z))>config.halfSize+1){
        p.copy(m.spawn);b.velocity.setZero();b.angularVelocity.setZero();b.wakeUp();
      }
      if(m.speed>config.topSpeed)b.velocity.scale(config.topSpeed/m.speed,b.velocity);
    }
  }
}


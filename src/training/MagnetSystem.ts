import { Vec3 } from 'cannon-es';
import type { ArenaManager } from './ArenaManager.ts';
import type { CollisionSystem } from './CollisionSystem.ts';
import { config } from './GameConfig.ts';
import type { MetalObject } from './MetalObject.ts';
import type { PlayerController,Command } from './PlayerController.ts';
export class MagnetSystem {
  held:MetalObject[]=[];energy=config.energy;cooldown=0;grace=0;delay=0;pulling=false;
  lastWarning=-2;nextScan=0;
  get mass(){return this.held.reduce((sum,m)=>sum+m.mass,0);}
  release(){
    for(const m of this.held){m.state='idle';m.slot=-1;m.body.collisionFilterMask=-1;}
    this.held=[];this.grace=0;
  }
  update(input:Command,p:PlayerController,a:ArenaManager,fx:CollisionSystem,dt:number){
    this.cooldown=Math.max(0,this.cooldown-dt);this.delay=Math.max(0,this.delay-dt);this.pulling=false;
    const origin=p.body.position,time=fx.time;
    for(const m of a.metals)if(m.state==='launched'&&time>=m.safeUntil){
      m.state='idle';m.lastAttacker=null;m.body.collisionFilterMask=-1;
    }
    if(input.repel&&this.cooldown===0){
      if(this.energy>=config.repelCost){
        const shots=this.held.length?[...this.held]:a.metals.filter(m=>{
          const delta=m.body.position.vsub(origin),dist=delta.length();
          return m.magnetic&&m.mass<=config.maxMass&&m.state==='idle'&&dist<6&&delta.x*p.facing.x+delta.z*p.facing.z>.6*dist;
        });
        this.release();
        for(const m of shots){
          const b=m.body,dx=input.aim.x-b.position.x,dz=input.aim.z-b.position.z,len=Math.hypot(dx,dz);
          const speed=config.maxShot-(config.maxShot-config.minShot)*Math.min(1,Math.sqrt(m.mass/config.maxMass));
          const velocity=new Vec3((len>.2?dx/len:p.facing.x)*speed,Math.min(4,1.4+len*.1),(len>.2?dz/len:p.facing.z)*speed);
          b.wakeUp();b.collisionFilterMask=~2;b.applyImpulse(velocity.vsub(b.velocity).scale(m.mass),new Vec3(0,.04,0));
          m.state='launched';m.safeUntil=time+1.25;m.lastAttacker='player';
        }
        this.energy-=config.repelCost;this.cooldown=config.cooldown;this.delay=config.regenDelay;
        fx.events.push({type:'shot',x:origin.x,y:1,z:origin.z,mass:shots.reduce((s,m)=>s+m.mass,0)});
      }else this.warn(p,fx);
      return;
    }
    if(input.pull&&this.energy>=config.pullCost*dt){
      this.energy-=config.pullCost*dt;this.delay=config.regenDelay;this.grace=config.grace;this.pulling=true;
      if(time>=this.nextScan){
        this.nextScan=time+.09;
        const candidates=a.metals.filter(m=>m.magnetic&&m.state==='idle'&&m.mass<=config.maxMass&&m.body.position.distanceTo(origin)<=config.range)
          .sort((l,r)=>l.body.position.distanceSquared(origin)-r.body.position.distanceSquared(origin));
        for(const m of candidates){
          if(this.held.length>=config.slots)break;
          if(this.mass+m.mass>config.capacity)continue;
          m.slot=this.held.length;m.state='held';m.body.collisionFilterMask=~2;m.body.wakeUp();this.held.push(m);
        }
      }
    }else if(input.pull){this.release();this.warn(p,fx);}
    else{
      this.grace=Math.max(0,this.grace-dt);
      if(this.grace===0)this.release();
      if(this.delay===0)this.energy=Math.min(config.energy,this.energy+config.regen*dt);
    }
    for(const m of this.held){
      const angle=m.slot*Math.PI*2/config.slots,radius=2.65;
      const goal=new Vec3(origin.x+Math.sin(angle)*radius,origin.y+1,origin.z+Math.cos(angle)*radius);
      const stiffness=config.spring/Math.sqrt(m.mass);
      const accel=goal.vsub(m.body.position).scale(stiffness);
      accel.vsub(m.body.velocity.vsub(p.body.velocity).scale(2*Math.sqrt(stiffness)),accel);
      accel.y-=config.gravity;
      const force=accel.scale(m.mass),size=force.length();
      if(size>config.maxForce)force.scale(config.maxForce/size,force);
      m.body.applyForce(force);
    }
  }
  warn(p:PlayerController,fx:CollisionSystem){
    if(fx.time-this.lastWarning<.6)return;
    this.lastWarning=fx.time;const {x,y,z}=p.body.position;fx.events.push({type:'empty',x,y,z});
  }
}


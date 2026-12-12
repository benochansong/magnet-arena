import * as P from 'cannon-es';
import { C, KINDS, WAVES, UPGRADES } from './settings.js';
import { clamp, dist, unit, segmentCircle, rng } from './math.js';
import { ANCHORS, ANCHOR_COLLIDERS, STRUCTURES, staticBox, propBody, createPhysicalWorld } from './arena.js';
import { createEnemy, updateEnemy } from './director.js';
const V=(x,y,z)=>new P.Vec3(x,y,z);

export class Simulation {
  constructor(seed=Date.now()){
    this.rand=rng(seed);this.world=createPhysicalWorld();this.clock=0;this.counter=0;
    this.events=[];this.enemies=[];this.shots=[];this.props=[];this.structures=[];
    this.score=0;this.wave=0;this.pending=null;this.state='menu';this.options=[];this.upgrades={};this.kills=0;
    this.player={x:0,z:8,hp:C.hp,maxHp:C.hp,energy:C.maxEnergy,regen:21,damage:1,reach:C.pullRange,capacity:C.capacity,orbit:[],assembled:false,pull:false,
      aim:{x:0,z:-1},dashFactor:1,dash:0,dashCd:0,pulseCd:0,invuln:0};
    for(const [x,z] of STRUCTURES)this.addStructure(x,z);
    for(const [x,z] of [[-.9,4.7],[1,4.1],[-3,6.5],[3,7],[-3,8.2],[2,10],[0,11]]) this.addProp(x,z);
    this.restock(33);
  }
  emit(type,x,z,data={}){if(this.events.length<256)this.events.push({type,x,z,...data});}
  drain(){return this.events.splice(0);}
  point(){return (this.rand()-.5)*32;}
  addStructure(x,z){
    const body=staticBox(this.world,x,.72,z,1.05,.72,.93);
    this.structures.push({id:++this.counter,x,z,body,hp:49,r:1.1});
  }
  addProp(x,z,forcedHeavy=false){
    if(this.props.length>=C.maxProps){
      const exhausted=this.props.find(q=>q.state==='loose'&&q.age>1&&dist(q.body.position.x,q.body.position.z,this.player.x,this.player.z)>5);
      if(!exhausted)return null;
      this.removeProp(exhausted);
    }
    const heavy=forcedHeavy||this.rand()<.26,r=heavy?.48:.32,mass=heavy?2.35:1.05;
    const body=propBody(this.world,x,r+.04,z,r,mass);
    const q={id:++this.counter,body,r,heavy,age:0,state:'loose',armed:0,ready:false,tag:new Set(),strength:0,charged:false,burst:false,reclaim:0};
    this.props.push(q);return q;
  }
  removeProp(q){
    this.world.removeBody(q.body);this.props=this.props.filter(i=>i!==q);
    this.player.orbit=this.player.orbit.filter(i=>i!==q);
  }
  restock(target=28){
    let count=this.props.filter(q=>q.state==='loose').length;
    for(let i=0;i<130&&count<target;i++){
      const p=this.player,near=count<10;
      const x=near?clamp(p.x+this.point()*.46,-16,16):this.point(),z=near?clamp(p.z+this.point()*.46,-16,16):this.point();
      if(dist(x,z,p.x,p.z)<2||this.blocked(x,z,.45)||this.props.some(q=>dist(x,z,q.body.position.x,q.body.position.z)<.8))continue;
      if(this.addProp(x,z))count++;
    }
  }
  start(){if(this.state!=='menu')return;this.nextWave();}
  nextWave(){
    this.wave++;this.state='combat';this.shots=[];this.restock(30);
    const roster=WAVES[this.wave-1].enemies;
    const split=this.wave>1&&this.wave<6?Math.ceil(roster.length*.60):roster.length;
    this.pending=split<roster.length?{roster:roster.slice(split),at:this.clock+4.3+this.wave*.26,accelerated:false}:null;
    this.spawn(roster.slice(0,split));
    this.emit('wave',this.player.x,this.player.z,{wave:this.wave});
  }
  spawn(roster,reinforcement=false){
    const training=this.wave===1,offset=training?0:this.rand()*Math.PI*2;
    roster.forEach((type,i)=>{
      const a=(i-(training?1:0))*Math.PI*2/(training?12:roster.length)+offset;
      let x=Math.sin(a)*(training?11:14.6),z=-Math.cos(a)*(training?11:14.6);
      if(type==='core'){x=0;z=-8.1;}
      if(dist(x,z,this.player.x,this.player.z)<6){x=-Math.sign(this.player.x||1)*14;z=-Math.sign(this.player.z||1)*(5+i*1.4);}
      const e=createEnemy(++this.counter,type,x,z,this.wave);this.confine(e,e.r);this.enemies.push(e);this.emit('spawn',x,z);
    });
    if(reinforcement)this.emit('reinforce',this.player.x,this.player.z);
  }
  choose(key){
    if(this.state!=='upgrade'||!this.options.includes(key))return false;
    const p=this.player;UPGRADES[key].apply(p);this.upgrades[key]=(this.upgrades[key]||0)+1;
    p.hp=Math.min(p.maxHp,p.hp+23);p.energy=C.maxEnergy;this.options=[];this.nextWave();return true;
  }
  blocked(x,z,r){
    return ANCHORS.some(([a,b])=>dist(a,b,x,z)<r+.79)||this.structures.some(s=>s.hp>0&&dist(s.x,s.z,x,z)<r+s.r);
  }
  *colliders(){yield* ANCHOR_COLLIDERS;for(const s of this.structures)if(s.hp>0)yield s;}
  confine(e,r){
    const limit=C.size-r-.15;
    for(const s of this.colliders()){
      const x=e.x-s.x,z=e.z-s.z,d=Math.hypot(x,z),gap=r+s.r;
      if(d<gap){const n=unit(x,z,e===this.player?1:0,e===this.player?0:1);e.x=s.x+n.x*gap;e.z=s.z+n.z*gap;}
    }
    e.x=clamp(e.x,-limit,limit);e.z=clamp(e.z,-limit,limit);
  }
  hurt(e,amount,x,z,knock=6){
    if(e.hp<=0)return;
    if(e.type==='core'&&e.open<=0)amount*=.52;
    e.hp-=amount;e.flash=.14;
    const n=unit(e.x-x,e.z-z);
    if(e.type==='core')knock*=.24;
    e.kx+=n.x*knock;e.kz+=n.z*knock;
    this.emit('hit',e.x,e.z,{amount:Math.round(amount),core:e.type==='core'});
    if(e.hp<=0){
      this.score+=KINDS[e.type].points;this.kills++;
      this.emit(e.type==='core'?'boss-down':'kill',e.x,e.z);
      this.addProp(e.x,e.z,e.type==='core'||e.type==='ram');
    }
  }
  hitPlayer(amount,x,z){
    const p=this.player;
    if(p.invuln>0||p.dash>0||this.state!=='combat')return false;
    const shield=p.orbit.findLastIndex(q=>q.ready);
    if(shield>=0){
      const [q]=p.orbit.splice(shield,1);this.loosen(q,1.6);const n=unit(q.body.position.x-p.x,q.body.position.z-p.z);q.body.velocity.set(n.x*7,4,n.z*7);
      p.invuln=.32;this.emit('block',p.x,p.z);return true;
    }
    p.hp=Math.max(0,p.hp-amount);p.invuln=.55;this.emit('damage',p.x,p.z,{amount,x,z});
    if(p.hp===0){this.state='defeat';this.emit('defeat',p.x,p.z);}
    return true;
  }
  damageStructure(s,amount){
    if(s.hp<=0)return false;
    s.hp=Math.max(0,s.hp-amount);
    if(s.hp>0){this.emit('clang',s.x,s.z);return false;}
    this.world.removeBody(s.body);this.score+=40;this.emit('break',s.x,s.z);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.6,n=this.addProp(s.x+Math.cos(a)*.58,s.z+Math.sin(a)*.58,i===0);
      if(n){n.body.position.y=.6+i*.22;n.body.velocity.set(Math.cos(a)*5,4+i*.4,Math.sin(a)*5);}
    }
    return true;
  }
  bullet(e,x,z,speed,damage){
    if(this.shots.length>=C.maxBullets)return;
    this.shots.push({id:++this.counter,x:e.x+x*(e.r+.45),z:e.z+z*(e.r+.45),vx:x*speed,vz:z*speed,damage,life:4.5});
    if(e.type==='gunner')this.emit('shot',e.x,e.z);
  }
  loosen(q,delay=0){
    q.reclaim=Math.max(q.reclaim,this.clock+delay);q.state='loose';q.armed=0;q.ready=false;q.charged=false;q.body.collisionFilterMask=-1;q.tag.clear();q.body.wakeUp();
  }
  attract(dt){
    const p=this.player;
    const candidates=this.props.filter(q=>q.state==='loose'&&q.reclaim<=this.clock&&dist(p.x,p.z,q.body.position.x,q.body.position.z)<p.reach)
      .sort((a,b)=>dist(p.x,p.z,a.body.position.x,a.body.position.z)-dist(p.x,p.z,b.body.position.x,b.body.position.z)||a.id-b.id);
    for(const q of candidates.slice(0,Math.max(0,Math.min(p.capacity-p.orbit.length,Math.floor(p.energy/C.grabCost))))){
      q.state='held';q.ready=false;q.body.collisionFilterMask=0;q.body.wakeUp();
      p.energy-=C.grabCost;p.orbit.push(q);this.emit('grab',q.body.position.x,q.body.position.z,{heavy:q.heavy});
    }
    if(p.orbit.length)p.energy=Math.max(0,p.energy-3*dt);
  }
  orbit(){
    const p=this.player;
    for(let i=0;i<p.orbit.length;i++){
      const q=p.orbit[i],b=q.body,a=this.clock*2.75+i*2*Math.PI/p.orbit.length;
      const x=p.x+Math.cos(a)*1.72,z=p.z+Math.sin(a)*1.72,y=1.25+Math.sin(a*2)*.28;
      if(!q.ready&&Math.hypot(x-b.position.x,y-b.position.y,z-b.position.z)<.66){
        q.ready=true;this.emit('lock',b.position.x,b.position.z);
      }
      b.wakeUp();b.force.set(0,16*b.mass,0);b.velocity.set(clamp((x-b.position.x)*12,-29,29),clamp((y-b.position.y)*12,-29,29),clamp((z-b.position.z)*12,-29,29));
      b.angularVelocity.set(1.8,2.4,1);
    }
  }
  spend(amount){const p=this.player;if(p.energy<amount){this.emit('empty',p.x,p.z);return false;}p.energy-=amount;return true;}
  dash(){
    const p=this.player;if(p.dashCd>0||!this.spend(C.dashCost*p.dashFactor))return;
    let n=p.aim,best=.9;
    for(const [x,z] of ANCHORS){
      const d=dist(x,z,p.x,p.z),a=unit(x-p.x,z-p.z),dot=a.x*n.x+a.z*n.z;
      if(d<=13&&d>2.3&&dot>best){best=dot;p.anchor={x,z,dx:a.x,dz:a.z};}
    }
    if(p.anchor)n={x:p.anchor.dx,z:p.anchor.dz};
    p.dashDir=n;p.dash=p.anchor?.35:C.dashTime;p.dashCd=C.dashCooldown*p.dashFactor;
    this.emit(p.anchor?'grapple':'dash',p.x,p.z,{anchor:p.anchor});
  }
  pulse(){
    const p=this.player;if(p.pulseCd>0||!this.spend(C.pulseCost))return;
    p.pulseCd=C.pulseCooldown;
    for(const e of this.enemies)if(dist(e.x,e.z,p.x,p.z)<C.pulseRadius+e.r)this.hurt(e,23*p.damage,p.x,p.z,15);
    for(const s of this.structures)if(s.hp>0&&dist(s.x,s.z,p.x,p.z)<C.pulseRadius)this.damageStructure(s,26*p.damage);
    for(const b of this.shots){
      if(b.friendly||dist(b.x,b.z,p.x,p.z)>C.pulseRadius)continue;
      const n=unit(b.x-p.x,b.z-p.z);b.vx=n.x*18;b.vz=n.z*18;b.friendly=true;b.life=1.5;b.damage=20*p.damage;
      this.emit('reflect',b.x,b.z);
    }
    for(const q of this.props){
      const b=q.body;if(q.state!=='loose'||dist(b.position.x,b.position.z,p.x,p.z)>C.pulseRadius)continue;
      const n=unit(b.position.x-p.x,b.position.z-p.z);
      b.wakeUp();b.applyImpulse(V(n.x*5,3,n.z*5));
    }
    this.emit('pulse',p.x,p.z,{radius:C.pulseRadius});
  }
  assemble(){
    const p=this.player,ready=p.orbit.filter(q=>q.ready);if(p.assembled||ready.length<3)return false;
    for(const q of ready.slice(-3))this.removeProp(q);
    p.assembled=true;this.emit('assemble',p.x,p.z);return true;
  }
  repel(){
    const p=this.player,n=p.aim;let q=null,charged=false;
    if(p.repelCd>0)return;
    p.repelCd=.17;
    if(p.assembled){q=this.addProp(p.x,p.z,true);if(q){p.assembled=false;charged=true;}}
    if(!q){const idx=p.orbit.findIndex(q=>q.ready);if(idx>=0)[q]=p.orbit.splice(idx,1);}
    if(q){
      // Launch at the player's focus point so orbit phase does not shift aim.
      const b=q.body;this.loosen(q);
      b.position.set(p.x+n.x*.87,.88,p.z+n.z*.87);
      b.previousPosition.copy(b.position);b.interpolatedPosition.copy(b.position);
      const speed=charged?42:q.heavy?32:C.launchSpeed;
      b.velocity.set(n.x*speed,2,n.z*speed);b.angularVelocity.set(9,6,5);
      q.state='fired';q.reclaim=this.clock+1.45;q.armed=1.5;q.strength=(charged?108:q.heavy?55:38)*p.damage;q.charged=charged;q.burst=charged;
      this.emit(charged?'super':'launch',p.x,p.z,{dx:n.x,dz:n.z});
    } else if(this.spend(12)){
      for(const e of this.enemies){
        const d=dist(e.x,e.z,p.x,p.z),a=unit(e.x-p.x,e.z-p.z);
        if(d<3.3+e.r&&a.x*n.x+a.z*n.z>.53)this.hurt(e,8*p.damage,p.x,p.z,10);
      }
      const q=this.props.find(q=>q.state==='loose'&&dist(q.body.position.x,q.body.position.z,p.x+n.x*2,p.z+n.z*2)<1.3);
      if(q){q.body.wakeUp();q.body.applyImpulse(V(n.x*6,2,n.z*6));}
      this.emit('shove',p.x,p.z,{dx:n.x,dz:n.z});
    }
  }
  updateShots(dt){
    const p=this.player;
    const coverObjects=[...this.colliders()];
    this.shots=this.shots.filter(b=>{
      const x=b.x+b.vx*dt,z=b.z+b.vz*dt;b.life-=dt;
      if(b.life<=0||Math.max(Math.abs(x),Math.abs(z))>C.size)return false;
      let cover=Infinity;
      for(const s of coverObjects)cover=Math.min(cover,segmentCircle(b.x,b.z,x,z,s.x,s.z,s.r));
      if(b.friendly){
        let hit=null,t=Infinity;
        for(const e of this.enemies){
          if(e.hp<=0)continue;
          const h=segmentCircle(b.x,b.z,x,z,e.x,e.z,e.r+.19);
          if(h<t){hit=e;t=h;}
        }
        if(hit&&t<=cover){this.hurt(hit,b.damage,b.x,b.z,7);return false;}
        if(cover!==Infinity){this.emit('clang',x,z);return false;}
        b.x=x;b.z=z;return true;
      }
      const hit=segmentCircle(b.x,b.z,x,z,p.x,p.z,C.playerRadius+.22+(p.orbit.some(q=>q.ready)?.37:0));
      if(hit!==Infinity&&hit<=cover){this.hitPlayer(b.damage,b.x,b.z);return false;}
      if(cover!==Infinity){this.emit('clang',x,z);return false;}
      b.x=x;b.z=z;return true;
    });
  }
  coreBurst(q,x,z,primary){
    q.burst=false;this.emit('burst',x,z);
    for(const e of this.enemies)
      if(e!==primary&&e.hp>0&&dist(e.x,e.z,x,z)<2.8+e.r){q.tag.add(e.id);this.hurt(e,22*this.player.damage,x,z,11);}
    for(const s of this.structures)
      if(s!==primary&&s.hp>0&&dist(s.x,s.z,x,z)<2.8){q.tag.add(s.id);this.damageStructure(s,21*this.player.damage);}
  }
  updateProps(dt){
    const previous=new Map(this.props.filter(q=>q.state==='fired').map(q=>[q.id,[q.body.position.x,q.body.position.z]]));
    this.world.step(dt);
    for(const q of [...this.props]){
      const b=q.body,{x,y,z}=b.position;q.age+=dt;
      if(y< -5||y>40||Math.max(Math.abs(x),Math.abs(z))>C.size+4){this.removeProp(q);continue;}
      if(q.state!=='fired'||!previous.has(q.id))continue;
      q.armed-=dt;
      const [ax,az]=previous.get(q.id),speed=Math.hypot(b.velocity.x,b.velocity.z);
      if(q.armed<=0){this.loosen(q);continue;}
      const hits=[];
      for(const e of this.enemies)if(e.hp>0&&!q.tag.has(e.id))hits.push({e,t:segmentCircle(ax,az,x,z,e.x,e.z,e.r+q.r)});
      for(const s of this.structures)if(s.hp>0&&!q.tag.has(s.id))hits.push({s,t:segmentCircle(ax,az,x,z,s.x,s.z,s.r+q.r)});
      for(const [a,c] of ANCHORS)hits.push({anchor:true,t:segmentCircle(ax,az,x,z,a,c,.79+q.r)});
      hits.sort((a,b)=>a.t-b.t);
      for(const hit of hits){
        if(hit.t===Infinity||Math.max(y,0)>3.2)break;
        if(q.tag.has(hit.e?.id??hit.s?.id))continue;
        if(q.burst)this.coreBurst(q,ax+(x-ax)*hit.t,az+(z-az)*hit.t,hit.e||hit.s);
        if(hit.e){q.tag.add(hit.e.id);this.hurt(hit.e,q.strength,ax,az,q.charged?18:9);}
        if(hit.s){q.tag.add(hit.s.id);this.damageStructure(hit.s,q.strength);}
        if(!q.charged||hit.anchor){
          this.loosen(q);b.velocity.scale(.24,b.velocity);b.velocity.y=Math.max(b.velocity.y,1.5);break;
        }
        q.strength*=.63;
        if(q.strength<15){this.loosen(q);break;}
      }
      if(speed<4&&q.state==='fired')this.loosen(q);
    }
  }
  step(input={},dt=C.step){
    if(this.state!=='combat')return;
    this.clock+=dt;
    const p=this.player;
    if(input.aim)p.aim=unit(input.aim.x,input.aim.z,p.aim.x,p.aim.z);
    for(const key of ['dashCd','pulseCd','invuln','repelCd'])p[key]=Math.max(0,(p[key]||0)-dt);
    p.energy=Math.min(C.maxEnergy,p.energy+p.regen*dt);
    if(input.dash)this.dash();
    const movement=unit(input.mx||0,input.mz||0,0,0);
    if(p.dash>0){
      const fast=p.anchor?39:C.dashSpeed;
      p.x+=p.dashDir.x*fast*dt;p.z+=p.dashDir.z*fast*dt;p.dash=Math.max(0,p.dash-dt);
      if(p.anchor&&dist(p.x,p.z,p.anchor.x,p.anchor.z)<1.9)p.dash=0;
      if(p.dash===0)p.anchor=null;
    }else{p.x+=movement.x*C.speed*dt;p.z+=movement.z*C.speed*dt;}
    this.confine(p,C.playerRadius);
    p.pull=!!input.pull&&p.energy>1;
    if(p.pull)this.attract(dt);
    if(input.assemble)this.assemble();
    if(input.repel)this.repel();
    if(input.pulse)this.pulse();
    for(const e of this.enemies)if(e.hp>0)updateEnemy(this,e,dt);
    this.separate();
    this.orbit();this.updateProps(dt);this.updateShots(dt);
    this.enemies=this.enemies.filter(e=>e.hp>0);
    if(this.state==='combat'&&this.pending){
      if(this.enemies.length===0&&!this.pending.accelerated){
        this.pending.at=Math.min(this.pending.at,this.clock+1.35);this.pending.accelerated=true;
      }
      if(this.pending.at<=this.clock){const incoming=this.pending;this.pending=null;this.spawn(incoming.roster,true);}
    }
    if(this.state==='combat'&&this.enemies.length===0&&!this.pending){
      this.score+=this.wave*150;this.shots=[];
      if(this.wave===C.waveCount){this.state='victory';this.emit('victory',p.x,p.z);}
      else{
        this.state='upgrade';const keys=Object.keys(UPGRADES);
        for(let i=keys.length-1;i>0;i--){const j=Math.floor(this.rand()*(i+1));[keys[i],keys[j]]=[keys[j],keys[i]];}
        this.options=keys.slice(0,3);this.emit('clear',p.x,p.z);
      }
    }
    if(this.state==='combat'&&Math.floor(this.clock*2)!==Math.floor((this.clock-dt)*2)&&this.props.filter(q=>q.state==='loose').length<12)this.restock(17);
  }
  separate(){
    const p=this.player;
    for(let i=0;i<this.enemies.length;i++){
      const a=this.enemies[i];if(a.hp<=0)continue;
      for(let j=i+1;j<this.enemies.length;j++){
        const b=this.enemies[j],gap=(a.r+b.r)*.92;
        if(b.hp<=0)continue;
        const d=dist(a.x,a.z,b.x,b.z);
        if(d<gap){const n=unit(a.x-b.x,a.z-b.z,1,0),shift=(gap-d)*.5;a.x+=n.x*shift;a.z+=n.z*shift;b.x-=n.x*shift;b.z-=n.z*shift;}
      }
      const d=dist(a.x,a.z,p.x,p.z),gap=a.r+C.playerRadius;
      if(d<gap){const n=unit(a.x-p.x,a.z-p.z,0,-1);a.x=p.x+n.x*gap;a.z=p.z+n.z*gap;}
      this.confine(a,a.r);
    }
  }
  snapshot(){
    const p=this.player;
    return {wave:this.wave,state:this.state,score:this.score,kills:this.kills,player:{x:p.x,z:p.z,hp:p.hp,energy:p.energy,orbit:p.orbit.length,ready:p.orbit.filter(q=>q.ready).length,assembled:p.assembled,dash:p.dash},
      enemies:this.enemies.map(e=>({id:e.id,type:e.type,x:e.x,z:e.z,hp:e.hp,state:e.state})),props:this.props.length,structures:this.structures.filter(s=>s.hp>0).length,pending:this.pending?.roster.length||0,options:[...this.options]};
  }
}

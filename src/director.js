import { C, KINDS } from './settings.js';
import { dist, unit } from './math.js';
export function createEnemy(id,type,x,z,wave){
  const kind=KINDS[type], hp=kind.hp*(type==='core'?1:1+(wave-1)*.095);
  return {id,type,x,z,hp,maxHp:hp,r:kind.radius,angle:0,cooldown:1.2+(id%4)*.25,
    state:'track',timer:0,open:0,kx:0,kz:0,flash:0,ax:0,az:-1,burst:0,hitPlayer:false};
}
export function updateEnemy(sim,e,dt) {
  const p=sim.player,k=KINDS[e.type],d=dist(e.x,e.z,p.x,p.z),dir=unit(p.x-e.x,p.z-e.z),boss=e.type==='core',phase=boss&&e.hp<=e.maxHp/2;
  e.cooldown-=dt;e.timer-=dt;e.flash=Math.max(0,e.flash-dt);e.open=Math.max(0,e.open-dt);
  e.x+=e.kx*dt;e.z+=e.kz*dt;e.kx*=Math.exp(-dt*8);e.kz*=Math.exp(-dt*8);
  if(e.state==='windup'&&e.timer<=0){
    if(e.type==='ram'){e.state='charge';e.timer=.52;e.hitPlayer=false;sim.emit('charge',e.x,e.z);}
    else {
      if(e.type==='gunner')sim.bullet(e,e.ax,e.az,10,13);
      else if(boss){
        const n=e.burst%2===0?(phase?15:11):(phase?7:5);
        const start=Math.atan2(e.az,e.ax), full=e.burst%2===0;
        for(let i=0;i<n;i++){const a=full?start+i*2*Math.PI/n:start+(i-(n-1)/2)*.19;sim.bullet(e,Math.cos(a),Math.sin(a),phase?11:8.4,15);}
        e.open=phase?.74:1.16;e.burst++;sim.emit('boss-shot',e.x,e.z);
      } else if(d<e.r+1.55)sim.hitPlayer(k.melee,e.x,e.z);
      e.state='track';e.cooldown=boss?(phase?1.18:2.22):e.type==='gunner'?1.7:1.02;
    }
  } else if(e.state==='charge'){
    e.x+=e.ax*18*dt;e.z+=e.az*18*dt;
    if(!e.hitPlayer&&dist(e.x,e.z,p.x,p.z)<e.r+C.playerRadius){e.hitPlayer=true;sim.hitPlayer(k.melee,e.x,e.z);}
    if(e.timer<=0||Math.max(Math.abs(e.x),Math.abs(e.z))>C.size-e.r){e.state='track';e.cooldown=2.1;}
  } else if(e.state==='track'){
    e.angle=Math.atan2(dir.x,dir.z);
    const ready=e.cooldown<=0&&(boss||d<(e.type==='gunner'?15:e.type==='ram'?10:1.8));
    if(ready){
      e.ax=dir.x;e.az=dir.z;e.state='windup';
      e.timer=boss?(phase?.46:.76):e.type==='scout'?.34:e.type==='ram'?.72:.63;
      sim.emit('tell',e.x,e.z);
    } else {
      const preferred=boss?6.5:e.type==='gunner'?8.2:1.1;
      const forward=d>preferred+.5?1:d<preferred-1&&preferred>4?-.75:0;
      const side=e.type==='gunner'?((e.id%2)*2-1)*.52:0;
      let mx=dir.x*forward+dir.z*side,mz=dir.z*forward-dir.x*side;
      if(Math.abs(mx)+Math.abs(mz)>.01&&sim.blocked(e.x+mx*1.2,e.z+mz*1.2,e.r)){
        const sign=(e.id%2)*2-1;
        for(const a of [sign*.73,-sign*.73,sign*1.42,-sign*1.42,sign*2.05,-sign*2.05]){
          const x=mx*Math.cos(a)-mz*Math.sin(a),z=mx*Math.sin(a)+mz*Math.cos(a);
          if(!sim.blocked(e.x+x*1.15,e.z+z*1.15,e.r)){mx=x;mz=z;break;}
        }
      }
      e.x+=mx*k.speed*dt;e.z+=mz*k.speed*dt;
    }
  }
  sim.confine(e,e.r);
}

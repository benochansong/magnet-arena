import * as T from 'three';
import type { Cue } from './CollisionSystem.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { ArenaManager } from './ArenaManager.ts';
import type { PlayerController } from './PlayerController.ts';
import { config } from './GameConfig.ts';
const cyan=0x63ffcf,amber=0xffa254;
function ring(scene:T.Scene,color:number){
  const mesh=new T.Mesh(new T.RingGeometry(.984,1,96),new T.MeshBasicMaterial({color,transparent:true,opacity:.68,depthWrite:false,side:T.DoubleSide}));
  mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh;
}
export class EffectsManager {
  range;reticle;bursts;links;points;outlines;coords=new Float32Array(6*80);dots=new Float32Array(3*240);
  sparks:{x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number}[]=[];
  constructor(scene:T.Scene){
    this.range=ring(scene,cyan);this.reticle=ring(scene,0xffffff);
    this.bursts=Array.from({length:10},()=>({mesh:ring(scene,amber),age:2,size:3}));
    this.links=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:cyan,transparent:true,opacity:.65}));
    this.links.geometry.setAttribute('position',new T.BufferAttribute(this.coords,3));this.links.frustumCulled=false;scene.add(this.links);
    this.points=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:.12,color:0xffdb94}));
    this.points.geometry.setAttribute('position',new T.BufferAttribute(this.dots,3));this.points.frustumCulled=false;scene.add(this.points);
    this.outlines=Array.from({length:config.slots},()=>{const b=new T.Box3Helper(new T.Box3(),new T.Color(cyan));scene.add(b);return b;});
  }
  cue(e:Cue){
    if(e.type==='empty')return;
    const b=this.bursts.find(b=>b.age>=.4);
    if(b){b.age=0;b.size=e.type==='shot'?4:1.5;b.mesh.position.set(e.x,.08,e.z);}
    for(let i=0;i<8&&this.sparks.length<90;i++)this.sparks.push({x:e.x,y:e.y,z:e.z,vx:(Math.random()-.5)*6,vy:Math.random()*4,vz:(Math.random()-.5)*6,life:.32});
  }
  draw(a:ArenaManager,p:PlayerController,m:MagnetSystem,aim:T.Vector3,dt:number,time:number){
    const origin=p.body.position;
    this.range.visible=m.pulling;this.range.position.set(origin.x,.045,origin.z);this.range.scale.setScalar(config.range);
    this.reticle.position.set(aim.x,.06,aim.z);this.reticle.scale.setScalar(.42);
    let n=0,d=0;
    this.outlines.forEach((b,i)=>{const item=m.held[i];b.visible=!!item;if(item)b.box.setFromObject(item.model!);});
    for(const item of a.metals){
      const v=item.body.position;
      if(item.state==='held'){
        this.coords.set([origin.x,origin.y+.7,origin.z,v.x,v.y,v.z],n);n+=6;
        const k=(time*1.6+item.id*.13)%1;
        this.dots.set([v.x+(origin.x-v.x)*k,v.y+(origin.y+.7-v.y)*k,v.z+(origin.z-v.z)*k],d);d+=3;
      }else if(item.state==='launched'&&item.speed>4&&d<this.dots.length-12){
        for(let j=1;j<=3;j++){const q=item.body.velocity;this.dots.set([v.x-q.x*.013*j,v.y-q.y*.013*j,v.z-q.z*.013*j],d);d+=3;}
      }
    }
    this.sparks=this.sparks.filter(s=>s.life>0);
    for(const s of this.sparks){s.life-=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vy-=dt*12;if(d<this.dots.length){this.dots.set([s.x,s.y,s.z],d);d+=3;}}
    this.links.geometry.setDrawRange(0,n/3);this.links.geometry.attributes.position.needsUpdate=true;
    this.points.geometry.setDrawRange(0,d/3);this.points.geometry.attributes.position.needsUpdate=true;
    for(const b of this.bursts){b.age+=dt;b.mesh.visible=b.age<.4;b.mesh.scale.setScalar(.3+b.age*b.size*2.5);b.mesh.material.opacity=Math.max(0,1-b.age/.4);}
  }
}


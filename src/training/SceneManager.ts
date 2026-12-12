import * as T from 'three';
import { config,posts,type Piece,box,cylinder,iron,steel,orange } from './GameConfig.ts';
import { CameraController } from './CameraController.ts';
import type { ArenaManager } from './ArenaManager.ts';
import type { PlayerController } from './PlayerController.ts';
const dark=0x243639, glow=0x61ffcf, white=0xdce7de;
const geometries={box:new T.BoxGeometry(),cylinder:new T.CylinderGeometry(.5,.5,1,12),sphere:new T.SphereGeometry(.5,16,12)};
const mats=new Map<number,T.Material>();
function part(parent:T.Object3D,s:Piece){
  let mat=mats.get(s.color);
  if(!mat){mat=s.color===glow||s.color===0xffa143?new T.MeshBasicMaterial({color:s.color}):new T.MeshStandardMaterial({color:s.color,roughness:.58,metalness:.32});mats.set(s.color,mat);}
  const mesh=new T.Mesh(geometries[s.shape],mat);mesh.scale.set(...s.size);mesh.position.set(...s.at);parent.add(mesh);return mesh;
}
function deck(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
  const g=canvas.getContext('2d')!,n=2048,cell=128;
  g.fillStyle='#323e41';g.fillRect(0,0,n,n);
  for(let j=0;j<16;j++)for(let i=0;i<16;i++){
    const x=i*cell,y=j*cell,k=(i*31+j*19)%11;
    g.fillStyle='rgb('+(52+k)+','+(63+k)+','+(66+k)+')';g.fillRect(x+2,y+2,cell-4,cell-4);
    g.strokeStyle='#536063';g.strokeRect(x+3,y+3,cell-6,cell-6);
    g.fillStyle='#303a3b';
    for(const dx of [9,cell-9])for(const dy of [9,cell-9])g.fillRect(x+dx,y+dy,3,3);
  }
  g.strokeStyle='#aa874e';g.lineWidth=4;g.strokeRect(55,55,n-110,n-110);
  g.strokeStyle='#688380';g.setLineDash([21,15]);g.strokeRect(563,484,922,1090);g.setLineDash([]);
  g.textAlign='center';g.fillStyle='#99a9a2';g.font='bold 47px monospace';g.fillText('F O U N D R Y   /   0 1',1024,1450);
  g.font='bold 22px monospace';g.fillText('MAGNETIC TEST RANGE',1024,1490);
  for(let j=0;j<4;j++){
    g.save();g.translate(1024,1024);g.rotate(j*Math.PI/2);
    g.fillStyle='#bc8b48';for(let i=-900;i<900;i+=60){g.beginPath();g.moveTo(i,-940);g.lineTo(i+26,-940);g.lineTo(i+46,-918);g.lineTo(i+20,-918);g.fill();}
    g.restore();
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export class SceneManager {
  scene=new T.Scene();camera=new CameraController();renderer:T.WebGLRenderer;
  objects=new T.Group();operator=new T.Group();targets:T.Group[]=[];legs:T.Mesh[]=[];
  constructor(canvas:HTMLCanvasElement){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));this.scene.background=new T.Color(0x121d21);
    this.scene.fog=new T.FogExp2(0x182b2e,.013);
    this.scene.add(new T.HemisphereLight(0xe5fff6,0x55616a,2.1));
    const light=new T.DirectionalLight(0xffe2bb,2.7);light.position.set(-12,22,-8);this.scene.add(light);
    const floor=new T.Mesh(new T.PlaneGeometry(config.halfSize*2,config.halfSize*2),new T.MeshStandardMaterial({map:deck(),roughness:.87}));
    floor.rotation.x=-Math.PI/2;this.scene.add(floor,this.objects,this.operator);
    const env=new T.Group();this.scene.add(env);
    for(let i=0;i<4;i++){
      const wall=new T.Group();wall.rotation.y=i*Math.PI/2;env.add(wall);
      part(wall,box(61,3,1,dark,0,1.5,-30.5));
      part(wall,box(61,.18,1.35,steel,0,3,-30.5));
      for(let x=-28;x<30;x+=8){
        part(wall,box(.8,4,1.2,iron,x,2,-30.3));
        part(wall,box(2,.19,.2,0xffa143,x,2.7,-29.91));
        const brace=part(wall,box(.22,8.2,.24,steel,x+3.7,1.6,-29.93));brace.rotation.z=1.25;
      }
    }
    for(const [x,z] of posts){
      part(env,box(1.6,4,1.6,iron,x,2,z));part(env,box(1.63,.42,1.63,orange,x,1,z));
      part(env,box(.48,2.2,1.62,glow,x,2.6,z));part(env,box(2.1,.36,2.1,steel,x,4,z));
    }
    const batches=new Map<string,T.Mesh[]>();
    env.updateMatrixWorld(true);env.traverse(o=>{if(o instanceof T.Mesh){const k=o.geometry.uuid+o.material.uuid;const list=batches.get(k)??[];list.push(o);batches.set(k,list);}});
    for(const list of batches.values()){const b=new T.InstancedMesh(list[0].geometry,list[0].material,list.length);list.forEach((m,i)=>b.setMatrixAt(i,m.matrixWorld));this.scene.add(b);}
    env.removeFromParent();
    const op=this.operator;
    part(op,box(.69,.69,.46,white,0,1.11));part(op,box(.48,.43,.45,dark,0,1.66));part(op,box(.41,.1,.05,glow,0,1.7,.23));
    part(op,cylinder(.45,.6,iron,0,1.18,-.32));part(op,box(.29,.38,.06,glow,0,1.21,-.55));
    for(const s of [-1,1]){
      this.legs.push(part(op,box(.26,.65,.34,dark,s*.2,.42)));
      part(op,box(.29,.48,.38,steel,s*.49,1.2));part(op,box(.33,.3,.45,iron,s*.49,.96,.18));
      part(op,box(.23,.1,.35,glow,s*.49,1.11,.2));
    }
    this.resize();this.camera.update(0,3,1);
  }
  resize(){this.renderer.setSize(innerWidth,innerHeight,false);this.camera.camera.aspect=innerWidth/innerHeight;this.camera.camera.updateProjectionMatrix();}
  bind(a:ArenaManager){
    this.objects.clear();this.targets=[];
    for(const m of a.metals){
      const group=new T.Group();for(const s of m.spec.parts)part(group,s);m.model=group;this.objects.add(group);
    }
    for(const t of a.targets){
      const g=new T.Group();this.objects.add(g);this.targets.push(g);
      part(g,box(1.46,.42,.94,dark,0,-.77));part(g,cylinder(.55,.8,steel,0,-.24));
      part(g,box(1.9,1.05,1.15,iron,0,.48));part(g,box(1.6,.72,.06,orange,0,.52,.585));
      part(g,box(.7,.32,.09,0xffa143,0,.58,.61));
    }
  }
  sync(a:ArenaManager,p:PlayerController,time:number){
    for(const m of a.metals){m.model!.position.copy(m.body.position);m.model!.quaternion.copy(m.body.quaternion);}
    a.targets.forEach((t,i)=>{this.targets[i].position.copy(t.body.position);this.targets[i].visible=t.hp>0;});
    const pos=p.body.position;this.operator.position.set(pos.x,pos.y-.55,pos.z);
    this.operator.rotation.y=Math.atan2(p.facing.x,p.facing.z);
    const stride=Math.min(.36,p.body.velocity.length()*.06)*Math.sin(time*12);
    this.legs[0].rotation.x=stride;this.legs[1].rotation.x=-stride;
  }
}


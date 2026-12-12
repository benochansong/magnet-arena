import * as T from 'three';
import { C, KINDS } from './settings.js';
import { ANCHORS } from './arena.js';

const TAU=2*Math.PI;
const geo={
  box:new T.BoxGeometry(1,1,1),
  rib:new T.BoxGeometry(1,1,1),
  sphere:new T.SphereGeometry(1,10,8),
  oct:new T.OctahedronGeometry(1),
  ico:new T.IcosahedronGeometry(1,1),
  cyl:new T.CylinderGeometry(1,1,1,12),
  ring:new T.RingGeometry(.85,1,64),
  thinRing:new T.RingGeometry(.975,1,80),
  wedge:new T.ConeGeometry(.25,.66,4),
};
const standard=(color,metalness=.55,roughness=.55,emissive=0,emissiveIntensity=0)=>
  new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity});
const basic=(color,op=1)=>new T.MeshBasicMaterial({color,toneMapped:false,transparent:op<1,opacity:op,side:T.DoubleSide,depthWrite:op===1});
const mat={
  slab:standard(0x20292d,.4,.83), dark:standard(0x232e34,.69,.58),
  rail:standard(0x48565d,.55,.52), inset:standard(0x10191e,.52,.63),
  edge:basic(0x26b7bd), alert:basic(0xba6331), bright:basic(0x45fce0),
  gold:basic(0xffc56e), scrap:standard(0x8baabe,.76,.3,0x142938,.36),
  heavy:standard(0xb58c54,.69,.36,0x4a2811,.42), held:standard(0x3bd5cb,.55,.36,0x0cae9f,1.25),
  fired:standard(0x74fee8,.52,.34,0x1dffba,1.9), charge:standard(0xffdb87,.59,.33,0xff9224,1.7),
  white:basic(0xedfff9), cyanRing:basic(0x25eac5,.66), faintRing:basic(0x487488,.46),
  bullet:basic(0xff653e), bulletCore:basic(0xffce77), reflected:basic(0x44fce6), darkCore:standard(0x3b2731,.60,.53),
  line:basic(0x88dacf,.57), aim:basic(0x7de8d5,.78),
};
const enemyMats=Object.fromEntries(Object.entries(KINDS).map(([k,v])=>[k,basic(v.color)]));
function mesh(g,m,parent,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){
  const a=new T.Mesh(g,m);a.position.set(x,y,z);a.scale.set(sx,sy,sz);parent.add(a);return a;
}
function block(parent,m,x,y,z,sx,sy,sz){return mesh(geo.box,m,parent,x,y,z,sx,sy,sz);}
function groundRing(parent,m,r,y=.04,g=geo.ring){
  const a=mesh(g,m,parent,0,y,0,r,r,r);a.rotation.x=-Math.PI/2;return a;
}
function createFloor(parent){
  block(parent,mat.slab,0,-.31,0,39,.6,39);
  block(parent,mat.inset,0,-.79,0,41,1.45,41);
  const grid=new T.GridHelper(38,38,0x57747d,0x304149);grid.position.y=.014;
  grid.material.transparent=true;grid.material.opacity=.64;parent.add(grid);
  const center=new T.Group();center.position.z=0;parent.add(center);
  groundRing(center,mat.faintRing,5.5,.027,geo.thinRing);
  groundRing(center,mat.faintRing,5.9,.026,geo.thinRing);
  groundRing(center,mat.faintRing,2.18,.028,geo.thinRing);
  for(let i=0;i<4;i++){
    const d=i*Math.PI/2;const g=new T.Group();g.rotation.y=d;center.add(g);
    block(g,mat.edge,0,.039,-5.7,.34,.019,.54);
    block(g,mat.faintRing,0,.034,-3.9,.04,.012,2.1);
    const side=new T.Group();side.rotation.y=d;parent.add(side);
    block(side,mat.dark,0,.16,-19,38,.32,.38);
    block(side,mat.rail,0,.38,-19.1,38,.17,.22);
    block(side,mat.edge,0,.044,-18.57,37.2,.018,.054);
    for(let j=-16;j<=16;j+=4){
      block(side,mat.dark,j,.59,-19,.65,1.18,.69);
      block(side,mat.alert,j,.55,-18.63,.30,.13,.027);
      const dash=block(side,mat.alert,j,.029,-18.01,.37,.019,.14);dash.rotation.y=-.55;
    }
  }
  for(const [x,z] of ANCHORS){
    const g=new T.Group();g.position.set(x,0,z);parent.add(g);
    groundRing(g,mat.faintRing,1.17,.04,geo.thinRing);
    mesh(geo.cyl,mat.dark,g,0,.12,0,1,.27,1);
    mesh(geo.cyl,mat.rail,g,0,1.07,0,.64,2.05,.64);
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2;const b=block(g,mat.edge,Math.sin(a)*.65,1.43,Math.cos(a)*.65,.11,.77,.11);b.rotation.y=a;
    }
    mesh(geo.cyl,mat.inset,g,0,2.16,0,.77,.26,.77);
    mesh(geo.oct,mat.bright,g,0,2.49,0,.19,.28,.19);
  }
  const abyss=mesh(new T.PlaneGeometry(400,400),basic(0x080f14),parent,0,-1.52,0);abyss.rotation.x=-Math.PI/2;
  const darkTech=new T.Group();parent.add(darkTech);
  for(let j=-7;j<=7;j++)for(const side of [-1,1]){
    const z=j*6.8,x=side*(24+(Math.abs(j)%3)*2);
    const h=2+(Math.abs(j*9+2)%6)/1.8;
    block(darkTech,mat.inset,x,h/2-1.5,z,3+(Math.abs(j)%3),h,3);
    block(darkTech,mat.rail,x,h-1.55,z,.7,.11,2.4);
  }
}
function batchFloor(root){
  root.updateMatrixWorld(true);
  const groups=new Map();
  root.traverse(o=>{
    if(!o.isMesh||o.material.transparent)return;
    const k=o.geometry.uuid+o.material.uuid;
    const members=groups.get(k)||[];members.push(o);groups.set(k,members);
  });
  for(const members of groups.values()){
    if(members.length<3)continue;
    const batch=new T.InstancedMesh(members[0].geometry,members[0].material,members.length);
    members.forEach((o,i)=>{batch.setMatrixAt(i,o.matrixWorld);o.removeFromParent();});
    batch.computeBoundingSphere();root.add(batch);
  }
}
function createPlayer(parent){
  const group=new T.Group();parent.add(group);
  const base=groundRing(group,mat.cyanRing,.83,.048,geo.thinRing);base.visible=true;
  const shadow=mesh(geo.ring,basic(0x0b1c1e,.72),group,0,.05,0,.56,.56,1);shadow.rotation.x=-Math.PI/2;
  const model=new T.Group();group.add(model);
  mesh(geo.cyl,mat.dark,model,0,.72,0,.59,.48,.56);
  mesh(geo.oct,mat.rail,model,0,1.03,0,.56,.48,.61);
  for(const x of [-.6,.6]){
    const shoulder=block(model,mat.dark,x,.92,-.05,.42,.32,.56);shoulder.rotation.z=Math.sign(x)*.24;
    block(model,mat.bright,x,1.09,.03,.22,.026,.30);
  }
  mesh(geo.ico,mat.bright,model,0,1.21,0,.24,.25,.24);
  block(model,mat.bright,0,.78,.57,.17,.063,.11);
  const tip=mesh(geo.wedge,mat.bright,model,0,.15,1.04);tip.rotation.x=Math.PI/2;
  const orbit=groundRing(group,mat.cyanRing,1.84,.08,geo.thinRing);
  const pull=groundRing(group,basic(0x38ddc3,.28),C.pullRange,.045,geo.thinRing);
  const inner=groundRing(group,basic(0x26d5b2,.33),2.28,.049,geo.thinRing);
  const battery=mesh(geo.oct,mat.charge,group,0,2.06,0,.36,.52,.36);battery.visible=false;
  return {group,model,orbit,pull,inner,battery,base};
}
function createEnemy(parent,type){
  const r=KINDS[type].radius,m=enemyMats[type],group=new T.Group();parent.add(group);
  const halo=groundRing(group,basic(KINDS[type].color,.53),r*1.24,.042,geo.thinRing);
  const model=new T.Group();group.add(model);
  mesh(type==='core'?geo.ico:geo.oct,type==='core'?mat.darkCore:mat.dark,model,0,1.04*r,0,.98*r,1.04*r,.96*r);
  mesh(geo.sphere,m,model,0,1.3*r,.47*r,.34*r,.29*r,.28*r);
  mesh(geo.cyl,mat.rail,model,0,.64*r,0,.79*r,.39*r,.80*r);
  if(type==='gunner'){
    for(const x of [-.75,.75]){
      block(model,mat.rail,r*x,.84*r,.47*r,.19*r,.26*r,1.00*r);
      block(model,m,r*x,.84*r,.98*r,.17*r,.13*r,.055*r);
    }
  }
  if(type==='ram'){
    block(model,mat.rail,0,.63*r,.85*r,1.52*r,.46*r,.42*r);
    block(model,m,0,.71*r,1.08*r,1.20*r,.063*r,.05*r);
  }
  const count=type==='core'?6:type==='ram'?4:2;
  for(let i=0;i<count;i++){
    const a=(i/count)*TAU;
    const side=new T.Group();side.rotation.y=a;model.add(side);
    block(side,mat.rail,0,.85*r,.82*r,.43*r,.55*r,.43*r);
    block(side,m,0,1.04*r,1.004*r,.26*r,.09*r,.062*r);
  }
  const hp=new T.Group();hp.position.y=(type==='core'?2.28:2.43)*r;group.add(hp);
  const background=block(hp,mat.inset,0,0,0,r*1.66,.095,.055);
  const health=block(hp,m,0,0,.034,r*1.62,.058,.045);
  const tell=groundRing(group,basic(0xff792d,.53),r*1.63,.058);tell.visible=false;
  const beam=block(group,basic(0xff6a31,.34),0,.063,0,1.25,.025,1);beam.visible=false;
  const flash=mesh(geo.sphere,basic(0xffa36a,.21),model,0,r,0,r,r,r);flash.visible=false;
  const shield=type==='core'?groundRing(group,basic(0x8d84ff,.64),r*1.35,.07):null;
  return {group,model,tell,beam,halo,health,hp,background,flash,shield};
}
function createStructure(parent,s){
  const a=new T.Group();a.position.set(s.x,0,s.z);parent.add(a);
  block(a,mat.inset,0,.09,0,2.38,.18,2.05);
  block(a,mat.rail,0,.77,0,2.08,1.35,1.82);
  block(a,mat.inset,0,.74,0,1.84,.64,1.87);
  block(a,mat.dark,0,1.47,0,2.15,.16,1.88);
  for(const side of [-1,1]){
    block(a,mat.dark,side*.89,.73,0,.22,1.47,1.91);
    block(a,mat.alert,0,1.56,side*.69,1.58,.025,.12);
    block(a,mat.alert,0,.75,side*.957,1.22,.11,.025);
  }
  return a;
}
const effectStyle={
  grab:[0x28ffe0,.8,.23],launch:[0x76fee7,1.35,.24],shove:[0x57ead6,3.0,.26],
  hit:[0xffdfab,1.0,.24],kill:[0xff9051,2.25,.39],'boss-down':[0xffac61,9,.84],
  dash:[0x31ffd1,2.4,.31],grapple:[0x71e0ff,2.5,.32],pulse:[0x24ffcb,C.pulseRadius,.46],
  block:[0x8bfeff,2.0,.36],break:[0xffac5e,2.2,.39],clang:[0xcc8754,.72,.18],
  burst:[0xffb148,3.0,.54], reflect:[0x53ffda,1.1,.22], damage:[0xff4d43,2.15,.38],assemble:[0xffcc84,2.18,.45],super:[0xffae45,2.24,.35],
  spawn:[0xfe834e,1.5,.63],clear:[0x33ffe1,4.8,.64],victory:[0x80ffe8,8,.84],
};
export class ArenaView{
  constructor(canvas){
    this.canvas=canvas;
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
    this.renderer.setClearColor(0x081014);
    this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.32;
    this.scene=new T.Scene();this.scene.fog=new T.FogExp2(0x0a1115,.021);
    this.camera=new T.PerspectiveCamera(46,1,.15,140);
    this.scene.add(new T.HemisphereLight(0xc5eaff,0x3e423d,2.3));
    const key=new T.DirectionalLight(0xffe5c8,2.55);key.position.set(-9,26,12);this.scene.add(key);
    const rim=new T.DirectionalLight(0x39b7df,1.4);rim.position.set(10,8,-10);this.scene.add(rim);
    const floor=new T.Group();this.scene.add(floor);createFloor(floor);batchFloor(floor);
    this.dynamic=new T.Group();this.scene.add(this.dynamic);this.props=new Map();this.enemies=new Map();this.shots=new Map();this.structures=new Map();
    this.player=createPlayer(this.scene);this.fx=new T.Group();this.scene.add(this.fx);
    this.effects=[];this.sparks=[];this.shake=0;this.focus=new T.Vector3(0,0,5);this.ndc=new T.Vector2();
    this.ray=new T.Raycaster();this.plane=new T.Plane(new T.Vector3(0,1,0),-.69);this.aimPoint=new T.Vector3();
    this.aim=new T.Group();this.scene.add(this.aim);
    groundRing(this.aim,mat.cyanRing,.48,.061,geo.thinRing);
    for(const [x,z,sx,sz] of [[.47,0,.26,.033],[-.47,0,.26,.033],[0,.47,.033,.26],[0,-.47,.033,.26]])
      block(this.aim,mat.aim,x,.064,z,sx,.028,sz);
    this.aim.visible=false;this.beam=block(this.scene,mat.line,0,.077,0,.037,.012,1);this.beam.visible=false;
    this.resize();this.moveCamera({x:0,z:8},1,0);
  }
  reset(){this.focus.set(0,0,5);this.shake=0;for(const e of this.effects){this.fx.remove(e.mesh);e.mesh.material.dispose();}
    for(const e of this.sparks)this.fx.remove(e.mesh);this.effects=[];this.sparks=[];}
  resize(){
    const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;
    if(w===this.width&&h===this.height)return;
    this.width=w;this.height=h;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));this.renderer.setSize(w,h,false);
  }
  moveCamera(p,dt,t){
    const gain=1-Math.exp(-Math.max(dt,.001)*9);
    this.focus.lerp(new T.Vector3(p.x*.72,0,p.z*.74-1.5),gain);
    this.shake=Math.max(0,this.shake-dt*2.7);
    const shift=this.shake*Math.sin(t*67);
    const gainAspect=this.camera.aspect<1.12?1.25:1;
    this.camera.position.set(this.focus.x+shift,23*gainAspect,this.focus.z+16.5*gainAspect+shift*.45);
    this.camera.lookAt(this.focus);this.camera.updateMatrixWorld();
  }
  screenAim(pointer,p){
    if(!pointer)return p.aim;
    const r=this.canvas.getBoundingClientRect();
    this.ndc.set((pointer.x-r.left)/r.width*2-1,1-(pointer.y-r.top)/r.height*2);
    this.ray.setFromCamera(this.ndc,this.camera);
    const has=this.ray.ray.intersectPlane(this.plane,this.aimPoint);
    if(!has)return p.aim;
    const dx=has.x-p.x,dz=has.z-p.z,d=Math.hypot(dx,dz);
    return d<.12?p.aim:{x:dx/d,z:dz/d};
  }
  project(x,z,y=.69){
    const v=new T.Vector3(x,y,z).project(this.camera),r=this.canvas.getBoundingClientRect();
    return {x:r.left+(v.x+1)*r.width*.5,y:r.top+(1-v.y)*r.height*.5};
  }
  event(e,reduced){
    const info=effectStyle[e.type];if(!info)return;
    const [col,r,life]=info;
    if(!reduced&&['hit','super','burst','pulse','damage','boss-down','break'].includes(e.type))
      this.shake=Math.max(this.shake,e.type==='damage'?.29:e.type==='pulse'?.24:e.type==='boss-down'?.45:.13);
    if(this.effects.length>=70)return;
    const ring=groundRing(this.fx,basic(col,.79),.15,.085,geo.thinRing);ring.position.x=e.x;ring.position.z=e.z;
    this.effects.push({mesh:ring,life,max:life,r});
    if(reduced||!['hit','kill','super','burst','break','boss-down','block','assemble','launch'].includes(e.type))return;
    const count=e.type==='boss-down'?23:e.type==='break'?17:e.type==='hit'?7:10;
    for(let i=0;i<count&&this.sparks.length<150;i++){
      const a=Math.random()*TAU,sp=Math.random()*7+2,l=.22+Math.random()*.27;
      const spark=mesh(geo.box,e.type==='block'||e.type==='launch'?mat.bright:mat.gold,this.fx,e.x,.6,e.z,.056+Math.random()*.07);
      this.sparks.push({mesh:spark,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,vy:2+Math.random()*4,life:l});
    }
  }
  sync(map,things,make,update){
    const live=new Set();
    for(const thing of things){
      live.add(thing.id);let o=map.get(thing.id);
      if(!o){o=make(thing);map.set(thing.id,o);}
      update(o,thing);
    }
    for(const [id,o] of map)if(!live.has(id)){
      const obj=o.group||o;obj.removeFromParent();
      if(map===this.enemies)for(const n of [o.halo,o.tell,o.beam,o.flash,o.shield])n?.material.dispose();
      map.delete(id);
    }
  }
  render(sim,dt,t,pointer,reduced=false){
    this.resize();if(reduced)this.shake=0;const p=sim.player;this.moveCamera(p,dt,t);
    const player=this.player;player.group.position.set(p.x,0,p.z);player.model.rotation.y=Math.atan2(p.aim.x,p.aim.z);
    player.model.position.y=.09*Math.sin(t*6);player.orbit.visible=p.orbit.length>0;
    player.pull.visible=player.inner.visible=p.pull&&sim.state==='combat';player.pull.scale.setScalar(p.reach);
    player.inner.scale.setScalar(2.3+Math.sin(t*9)*.43);player.battery.visible=p.assembled;
    player.battery.rotation.set(t*2,t*3,.4);player.model.visible=!(p.invuln>0&&!reduced&&Math.floor(t*18)%3===1);
    this.aim.visible=!!pointer&&sim.state==='combat';this.beam.visible=this.aim.visible;
    if(this.aim.visible){
      this.screenAim(pointer,p);
      this.aim.position.set(this.aimPoint.x,.65,this.aimPoint.z);
      const length=Math.min(6,Math.hypot(this.aimPoint.x-p.x,this.aimPoint.z-p.z));
      this.beam.position.set(p.x+p.aim.x*(length*.5+.64),.07,p.z+p.aim.z*(length*.5+.64));
      this.beam.rotation.y=Math.atan2(p.aim.x,p.aim.z);this.beam.scale.z=length;
    }
    this.sync(this.structures,sim.structures.filter(s=>s.hp>0),s=>createStructure(this.dynamic,s),()=>{});
    this.sync(this.props,sim.props,q=>mesh(q.heavy?geo.box:geo.oct,mat.scrap,this.dynamic), (o,q)=>{
      const b=q.body;const size=q.r*(q.charged?2:1.22);
      o.position.copy(b.position);o.quaternion.copy(b.quaternion);o.scale.set(size*(q.heavy?1.18:1),size*(q.heavy?.72:.96),size);
      o.material=q.charged?mat.charge:q.state==='held'?(q.ready?mat.held:mat.scrap):q.state==='fired'?mat.fired:q.heavy?mat.heavy:mat.scrap;
    });
    this.sync(this.enemies,sim.enemies,e=>createEnemy(this.dynamic,e.type),(o,e)=>{
      o.group.position.set(e.x,0,e.z);o.model.rotation.y=e.angle;
      o.model.position.y=.14*Math.sin(t*6+e.id);
      o.hp.quaternion.copy(this.camera.quaternion);o.health.scale.x=e.r*1.62*Math.max(0,e.hp/e.maxHp);
      o.health.position.x=(o.health.scale.x-e.r*1.62)*.5;
      o.tell.visible=e.state==='windup';o.tell.scale.setScalar(e.r*(1.55+.12*Math.sin(t*18)));
      o.beam.visible=e.state==='windup'&&(e.type==='ram'||e.type==='gunner');
      o.flash.visible=e.flash>0&&!reduced;
      if(o.shield)o.shield.visible=e.open<=0;
      if(o.beam.visible){
        const len=e.type==='ram'?10:13;
        o.beam.position.set(e.ax*len*.5,.062,e.az*len*.5);o.beam.rotation.y=Math.atan2(e.ax,e.az);o.beam.scale.x=e.type==='ram'?1.22:.22;o.beam.scale.z=len;
      }
    });
    this.sync(this.shots,sim.shots,()=>{
      const g=new T.Group();this.dynamic.add(g);mesh(geo.oct,mat.bullet,g,0,0,0,.18,.14,.41);
      mesh(geo.sphere,mat.bulletCore,g,0,0,.13,.11);return g;
    },(o,b)=>{o.position.set(b.x,.78,b.z);o.rotation.y=Math.atan2(b.vx,b.vz);o.children[0].material=b.friendly?mat.reflected:mat.bullet;});
    this.effects=this.effects.filter(e=>{
      e.life-=dt;if(e.life<=0){e.mesh.removeFromParent();e.mesh.material.dispose();return false;}
      e.mesh.material.opacity=(e.life/e.max)*.76;e.mesh.scale.setScalar(.15+e.r*(1-Math.pow(e.life/e.max,2)));return true;
    });
    this.sparks=this.sparks.filter(e=>{
      e.life-=dt;if(e.life<=0){e.mesh.removeFromParent();return false;}
      e.vy-=dt*11;e.mesh.position.x+=e.vx*dt;e.mesh.position.z+=e.vz*dt;e.mesh.position.y+=e.vy*dt;e.mesh.rotation.y+=dt*8;return true;
    });
    this.renderer.render(this.scene,this.camera);
  }
}

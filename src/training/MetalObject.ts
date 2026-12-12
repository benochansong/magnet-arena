import { Body, Box, Cylinder, Sphere, Vec3 } from 'cannon-es';
import type { MetalSpec } from './GameConfig.ts';
import type { Group } from 'three';
export class MetalObject {
  id:number; spec:MetalSpec; magnetic:boolean;
  body:Body; model?:Group; spawn:Vec3;
  state:'idle'|'held'|'launched'='idle';
  slot=-1; lastAttacker:'player'|null=null; safeUntil=0;
  get mass(){return this.body.mass;}
  get speed(){return this.body.velocity.length();}
  constructor(id:number,spec:MetalSpec,x:number,z:number,magnetic=true){
    this.id=id;this.spec=spec;this.magnetic=magnetic;
    this.spawn=new Vec3(x,1.5,z);
    this.body=new Body({mass:spec.mass,position:this.spawn.clone(),linearDamping:.09,angularDamping:.27,sleepSpeedLimit:.25,sleepTimeLimit:.55});
    for(const part of spec.parts){
      const [w,h,d]=part.size;
      const shape=part.shape==='box'?new Box(new Vec3(w/2,h/2,d/2)):part.shape==='sphere'?new Sphere(w/2):new Cylinder(w/2,w/2,h,12);
      this.body.addShape(shape,new Vec3(...part.at));
    }
    if(spec.name==='쇠파이프')this.body.quaternion.setFromEuler(0,.3,Math.PI/2);
  }
}


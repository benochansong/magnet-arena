import * as P from 'cannon-es';
import { C } from './settings.js';
const V=(x,y,z)=>new P.Vec3(x,y,z);
export const ANCHORS=[[-11,-10],[11,-10],[-11,10],[11,10]];
export const ANCHOR_COLLIDERS=ANCHORS.map(([x,z])=>({x,z,r:.83}));
export const STRUCTURES=[[-7,-5],[7,-5],[-7,5],[7,5],[0,-12],[0,12]];
export function createPhysicalWorld(){
  const world=new P.World({gravity:V(0,-16,0),allowSleep:true});
  world.broadphase=new P.SAPBroadphase(world);world.solver.iterations=6;
  world.defaultContactMaterial.friction=.24;world.defaultContactMaterial.restitution=.28;
  staticBox(world,0,-.25,0,C.size+1,.25,C.size+1);
  for(const i of [-1,1]){
    staticBox(world,i*(C.size+.25),2,0,.25,2,C.size);
    staticBox(world,0,2,i*(C.size+.25),C.size,2,.25);
  }
  for(const [x,z] of ANCHORS)staticBox(world,x,1.2,z,.65,1.2,.65);
  return world;
}
export function staticBox(world,x,y,z,hx,hy,hz){
  const b=new P.Body({mass:0,position:V(x,y,z),shape:new P.Box(V(hx,hy,hz))});world.addBody(b);return b;
}
export function propBody(world,x,y,z,r,mass){
  const b=new P.Body({mass,position:V(x,y,z),shape:new P.Sphere(r*.85),linearDamping:.17,angularDamping:.32,sleepTimeLimit:.35,sleepSpeedLimit:.4});
  world.addBody(b);return b;
}

export const config = {
  halfSize: 30, step: 1 / 120, gravity: -14, topSpeed: 36, moveSpeed: 7, acceleration: 12,
  hp: 100, energy: 100, regen: 10, regenDelay: .65, pullCost: 8, repelCost: 12,
  cooldown: .35, range: 12, slots: 8, maxMass: 60, capacity: 120, grace: 1.5,
  spring: 90, maxForce: 3000, minShot: 20, maxShot: 35, damage: .18, impactThreshold: 3.5,
};
export type Piece = { shape: 'box' | 'cylinder' | 'sphere', size: [number,number,number], at: [number,number,number], color: number };
export const box = (w:number,h:number,d:number, color:number, x=0,y=0,z=0):Piece =>
  ({shape:'box',size:[w,h,d],at:[x,y,z],color});
export const cylinder = (diam:number,h:number,color:number,x=0,y=0,z=0):Piece =>
  ({shape:'cylinder',size:[diam,h,diam],at:[x,y,z],color});
export const steel=0x7e969c, light=0xb4c1b9, iron=0x36464b, orange=0xb96b37;
export type MetalSpec = {name:string,mass:number,damage:number,parts:Piece[]};
export const catalog:MetalSpec[] = [
  {name:'기계 부품',mass:2,damage:1,parts:[cylinder(.55,.28,steel),cylinder(.25,.45,light)]},
  {name:'쇠파이프',mass:5,damage:1.15,parts:[cylinder(.28,1.65,steel)]},
  {name:'철판',mass:8,damage:.95,parts:[box(1.65,.17,1.05,steel)]},
  {name:'금속 상자',mass:15,damage:1,parts:[box(1.1,.95,1.1,iron),box(1.13,.1,1.13,light,0,.32)]},
  {name:'드럼통',mass:25,damage:.95,parts:[cylinder(.88,1.3,orange),cylinder(.92,.09,iron,0,.37),cylinder(.92,.09,iron,0,-.37)]},
  {name:'대형 기계 잔해',mass:60,damage:1.2,parts:[box(1.6,.95,1.12,iron),cylinder(.8,.72,steel,.45,.5),box(.52,.4,1.48,orange,-.58,.35)]},
];
export const posts=[[-12,-12],[12,-12],[-12,12],[12,12]];
export const targets=[
  {name:'경량',x:0,z:-7,hp:75,armor:.9},{name:'중량',x:-7,z:-9,hp:160,armor:1.25},
  {name:'강화 장갑',x:8,z:-10,hp:300,armor:1.6}];


export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const dist=(x,z,a,b)=>Math.hypot(x-a,z-b);
export function unit(x,z,fx=0,fz=-1){
  const m=Math.hypot(x,z);return m>1e-6?{x:x/m,z:z/m}:{x:fx,z:fz};
}
export function segmentCircle(ax,az,bx,bz,x,z,r){
  const vx=bx-ax,vz=bz-az,dx=ax-x,dz=az-z,c=dx*dx+dz*dz-r*r;
  if(c<=0)return 0;
  const a=vx*vx+vz*vz,b=dx*vx+dz*vz,disc=b*b-a*c;
  if(a<1e-9||disc<0)return Infinity;
  const t=(-b-Math.sqrt(disc))/a;
  return t>=0&&t<=1?t:Infinity;
}
export function rng(seed){
  let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}

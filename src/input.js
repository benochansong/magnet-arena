const controlKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','KeyQ','KeyE','KeyF','KeyR','Space','Escape']);
const action={KeyE:'repel',KeyF:'pulse',KeyR:'assemble',Space:'dash'};
export class Controls{
  constructor(canvas,active,onPause){
    this.pointer=null;this.down=new Set();this.queue={};this.pull=false;this.canvas=canvas;
    window.addEventListener('keydown',e=>{
      if(e.code==='Escape'&&!e.repeat){onPause();return;}
      if(!active()||!controlKeys.has(e.code)||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.target instanceof HTMLButtonElement&&(e.code==='Space'))return;
      e.preventDefault();this.down.add(e.code);
      if(!e.repeat&&action[e.code])this.queue[action[e.code]]=true;
    });
    window.addEventListener('keyup',e=>this.down.delete(e.code));
    canvas.addEventListener('pointermove',e=>{this.pointer={x:e.clientX,y:e.clientY};});
    canvas.addEventListener('pointerdown',e=>{
      if(!active()||e.pointerType==='touch')return;
      e.preventDefault();this.pointer={x:e.clientX,y:e.clientY};
      if(e.button===0)this.pull=true;
      if(e.button===2)this.queue.repel=true;
    });
    window.addEventListener('pointerup',e=>{if(e.button===0)this.pull=false;});
    window.addEventListener('pointercancel',()=>{this.pull=false;});
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    window.addEventListener('blur',()=>this.clear());
  }
  clear(){this.down.clear();this.pull=false;this.queue={};}
  sample(aim){
    const k=this.down,any=(a,b)=>Number(k.has(a)||k.has(b));
    const result={aim,mx:any('KeyD','ArrowRight')-any('KeyA','ArrowLeft'),mz:any('KeyS','ArrowDown')-any('KeyW','ArrowUp'),pull:this.pull||k.has('KeyQ'),...this.queue};
    this.queue={};return result;
  }
}

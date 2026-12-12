import './training.css';
import { Controls as InputManager } from '../input.js';
import { SceneManager } from './SceneManager.ts';
import { EffectsManager } from './EffectsManager.ts';
import { AudioManager } from './AudioManager.ts';
import { UIManager,el } from './UIManager.ts';
import { config } from './GameConfig.ts';
import { TrainingSession } from './TrainingSession.ts';
export function startTraining(){
  const ui=new UIManager(),canvas=el<HTMLCanvasElement>('arena');
  let scene:SceneManager;
  try{scene=new SceneManager(canvas);}catch{el('game').innerHTML='<p>시험장을 열려면 WebGL 2를 지원하는 브라우저와 그래픽 가속이 필요합니다.</p><a href="?">메인 메뉴</a>';return;}
  const effects=new EffectsManager(scene.scene),audio=new AudioManager();
  let session=new TrainingSession(),paused=false,acc=0,last=performance.now(),fps=60;
  function bind(){scene.bind(session.arena);ui.bind(session.arena);effects.sparks=[];effects.bursts.forEach(b=>b.age=2);scene.camera.shake=0;}
  bind();
  function pause(){
    paused=!paused;input.clear();acc=0;el('settings').hidden=!paused;
    if(paused){audio.update(false);el('resume').focus();}else canvas.focus();
  }
  const input=new InputManager(canvas,()=>!paused,pause);
  el('pause').onclick=pause;el('resume').onclick=pause;
  el('restart').onclick=()=>{session.arena.physics.dispose();session=new TrainingSession();bind();scene.camera.update(0,3,1);pause();};
  el('volume').oninput=()=>{audio.volume=+el<HTMLInputElement>('volume').value/100;audio.update(false);};
  el('muted').onchange=()=>{audio.muted=el<HTMLInputElement>('muted').checked;audio.update(false);};
  el('show-fps').onchange=()=>{el('fps').hidden=!el<HTMLInputElement>('show-fps').checked;};
  const unlock=()=>{void audio.unlock().catch(()=>{});};
  window.addEventListener('pointerdown',unlock,{once:true});window.addEventListener('keydown',unlock,{once:true});
  window.addEventListener('blur',()=>{if(!paused)pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused)pause();});
  window.addEventListener('resize',()=>scene.resize());
  function frame(now:number){
    const elapsed=Math.max(.0001,(now-last)/1000),dt=paused?0:Math.min(.1,elapsed);last=now;
    fps+=.08*(1/elapsed-fps);
    const p=session.player,field=session.field;
    scene.camera.update(p.body.position.x,p.body.position.z,dt);
    const aim=scene.camera.aim(input.pointer,innerWidth,innerHeight);
    acc+=dt;
    while(acc>=config.step){session.step(input.sample(aim));acc-=config.step;}
    scene.sync(session.arena,p,session.time);
    for(const e of session.collisions.events){ui.cue(e);audio.play(e);effects.cue(e);if(e.type==='shot')scene.camera.shake=.09;}
    session.collisions.events.length=0;audio.update(!paused&&field.pulling);
    effects.draw(session.arena,p,field,aim,dt,session.time);
    ui.draw(session.arena,p,field,scene.camera.camera,session.collisions.score,dt,fps);
    scene.renderer.render(scene.scene,scene.camera.camera);requestAnimationFrame(frame);
  }
  if(import.meta.env.DEV&&new URLSearchParams(location.search).has('qa'))Object.assign(window,{trainingQA:{get session(){return session;},scene,effects,audio}});
  canvas.focus();requestAnimationFrame(frame);
}


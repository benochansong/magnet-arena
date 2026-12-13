import './training.css';
import { MotionView } from './MotionView.ts';
import { InputManager } from './InputManager.ts';
import { AimAssist } from './AimAssist.ts';
import { SceneManager } from './SceneManager.ts';
import { EffectsManager } from './EffectsManager.ts';
import { AudioManager } from './AudioManager.ts';
import { UIManager, el } from './UIManager.ts';
import { config } from './GameConfig.ts';
import { TrainingSession } from './TrainingSession.ts';
export function startTraining() {
  const ui = new UIManager(),
    canvas = el<HTMLCanvasElement>('arena');
  let scene: SceneManager;
  try {
    scene = new SceneManager(canvas);
  } catch {
    el('game').innerHTML =
      '<p>시험장을 열려면 WebGL 2를 지원하는 브라우저와 그래픽 가속이 필요합니다.</p><a href="?">메인 메뉴</a>';
    return;
  }
  const effects = new EffectsManager(scene.scene),
    audio = new AudioManager(),
    assist = new AimAssist(scene.scene),
    motion = new MotionView(scene);
  const count =
    import.meta.env.DEV && new URLSearchParams(location.search).has('stress')
      ? 112
      : 48;
  let session = new TrainingSession(count),
    paused = false,
    acc = 0,
    last = performance.now(),
    fps = 60;
  function bind() {
    scene.bind(session.arena);
    scene.batchMetals(session.arena);
    assist.bind(session.arena, scene.scene);
    ui.bind(session.arena);
    effects.reset();
    motion.bind(session);
    scene.camera.shake = 0;
  }
  bind();
  function pause() {
    paused = !paused;
    input.clear();
    session.field.cancel();
    acc = 0;
    el('settings').hidden = !paused;
    if (paused) {
      audio.update(false);
      el('resume').focus();
    } else canvas.focus();
  }
  const input = new InputManager(canvas, () => !paused, pause);
  el('pause').onclick = pause;
  el('resume').onclick = pause;
  el('aim-help').onchange = () => {
    assist.enabled = el<HTMLInputElement>('aim-help').checked;
  };
  let shake = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  el<HTMLInputElement>('shake').checked = shake;
  el('shake').onchange = () => {
    shake = el<HTMLInputElement>('shake').checked;
    if (!shake) scene.camera.shake = 0;
  };
  el('restart').onclick = () => {
    session.arena.physics.dispose();
    session = new TrainingSession(count);
    bind();
    scene.camera.update(0, 3, 1);
    pause();
  };
  el('volume').oninput = () => {
    audio.volume = +el<HTMLInputElement>('volume').value / 100;
    audio.update(false);
  };
  el('muted').onchange = () => {
    audio.muted = el<HTMLInputElement>('muted').checked;
    audio.update(false);
  };
  el('show-fps').onchange = () => {
    el('fps').hidden = !el<HTMLInputElement>('show-fps').checked;
  };
  const unlock = () => {
    void audio.unlock().catch(() => {});
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  window.addEventListener('blur', () => {
    if (!paused) pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) pause();
  });
  window.addEventListener('resize', () => scene.resize());
  function frame(now: number) {
    const elapsed = Math.max(0.0001, (now - last) / 1000),
      dt = paused ? 0 : Math.min(0.1, elapsed);
    last = now;
    fps += 0.08 * (1 / elapsed - fps);
    if (!paused) scene.tuneResolution(elapsed);
    const p = session.player,
      field = session.field;
    scene.camera.update(p.body.position.x, p.body.position.z, dt, p);
    const aim = scene.camera.aim(input.pointer, innerWidth, innerHeight);
    acc += dt;
    assist.pick(scene, session.arena, input.pointer);
    while (acc >= config.step) {
      session.step(input.sample(aim, assist.selected?.id));
      acc -= config.step;
    }
    scene.sync(session.arena, p, session.time, field);
    motion.draw(session, scene, input);
    for (const e of session.collisions.events) {
      ui.cue(e);
      audio.play(e);
      if (shake && (e.type === 'land' || e.type === 'bump'))
        scene.camera.shake = e.type === 'land' ? 0.065 : 0.13;
      effects.cue(e);
      if (shake && e.type === 'shot')
        scene.camera.shake = Math.min(
          0.18,
          0.035 + 0.0015 * (e.mass ?? 1) * (e.strength ?? 1)
        );
    }
    session.collisions.events.length = 0;
    audio.update(
      !paused && (field.pulling || field.chargingHeavy),
      field.charge,
      paused ? 0 : p.speed,
      !paused && !p.grounded
    );
    effects.draw(session.arena, p, field, aim, dt, session.time);
    assist.draw(scene, session.arena, p, field);
    ui.draw(
      session.arena,
      p,
      field,
      scene.camera.camera,
      session.collisions,
      dt,
      fps,
      assist.selected
    );
    scene.renderer.render(scene.scene, scene.camera.camera);
    requestAnimationFrame(frame);
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa'))
    Object.assign(window, {
      trainingQA: {
        get session() {
          return session;
        },
        scene,
        effects,
        audio,
        assist,
        motion,
      },
    });
  canvas.focus();
  requestAnimationFrame(frame);
}

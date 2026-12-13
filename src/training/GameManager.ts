import './training.css';
import { TitanView } from './titan/TitanView.ts';
import { DestructionView } from './destruction/DestructionView.ts';
import { BurstView } from './burst/BurstView.ts';
import { burstLabels } from './burst/BurstConfig.ts';
import { ShieldView } from './shield/ShieldView.ts';
import { MotionView } from './MotionView.ts';
import { InputManager } from './InputManager.ts';
import { AimAssist } from './AimAssist.ts';
import { SceneManager } from './SceneManager.ts';
import { EffectsManager } from './EffectsManager.ts';
import { AudioManager } from './AudioManager.ts';
import { UIManager, el } from './UIManager.ts';
import { config } from './GameConfig.ts';
import { TrainingSession } from './TrainingSession.ts';
import { CombatView } from './combat/CombatView.ts';
import type { BattleOptions } from './combat/CombatManager.ts';
export function startTraining(options?: BattleOptions) {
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
    (options?.scenario ?? -1) >= 13
      ? undefined
      : import.meta.env.DEV &&
          new URLSearchParams(location.search).has('stress')
        ? 112
        : 48;
  const titan = new TitanView(scene.scene);
  const guard = new ShieldView(scene.scene);
  const burst = new BurstView(scene.scene);
  const battle = options ? new CombatView(scene) : undefined;
  let session = new TrainingSession(count, options),
    paused = false,
    acc = 0,
    last = performance.now(),
    fps = 60;
  const destruction = session.environment
    ? new DestructionView(scene.scene)
    : undefined;
  function bind() {
    if (session.environment) destruction!.bind(session.environment);
    scene.bind(session.arena);
    scene.batchMetals(session.arena);
    assist.bind();
    ui.bind(session.arena);
    effects.reset();
    motion.bind(session);
    guard.bind(session.shield);
    burst.bind(session.burst);
    if (session.combat) battle!.bind(session.combat);
    scene.camera.shake = 0;
  }
  bind();
  function pause() {
    if (session.combat?.result) return;
    paused = !paused;
    input.clear();
    session.field.cancel();
    session.titan.pause();
    session.burst.cancel();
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
    session.titan.clear();
    session.environment?.dispose();
    audio.lastPlayed.clear();
    session.arena.physics.dispose();
    session = new TrainingSession(count, options);
    el('resume').hidden = false;
    el('settings').querySelector('h1')!.textContent = '일시정지';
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
  if (options) unlock();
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
      dt = paused ? 0 : burst.delta(Math.min(0.1, elapsed));
    last = now;
    fps += 0.08 * (1 / elapsed - fps);
    if (!paused) scene.tuneResolution(elapsed);
    const p = session.player,
      field = session.field;
    scene.camera.update(p.body.position.x, p.body.position.z, dt, p);
    const aim = scene.camera.aim(input.pointer, innerWidth, innerHeight);
    acc += dt;
    assist.pick(scene, session.arena, input.pointer);
    const combat = session.combat;
    if (combat && input.pointer) battle!.pick(combat);
    const part = input.pointer ? destruction?.pick(scene) : undefined;
    if (destruction && part === undefined) destruction.focus = undefined;
    if (part !== undefined) assist.selected = undefined;
    while (acc >= config.step) {
      const command = input.sample(aim, assist.selected?.id);
      command.part = part;
      session.step(command);
      acc -= config.step;
      if (combat?.result) {
        paused = true;
        input.clear();
        acc = 0;
        el('settings').hidden = false;
        el('resume').hidden = true;
        el('settings').querySelector('h1')!.textContent =
          (combat.result === 'win' ? '전투 성공' : '전투 실패') +
          ' · ' +
          session.collisions.score +
          '점';
        el('restart').focus();
        break;
      }
    }
    if (combat && battle && battle.version !== combat.damage.debris.version) {
      scene.refreshMetals(session.arena);
      assist.bind();
      battle.version = combat.damage.debris.version;
    }
    scene.sync(session.arena, p, session.time, field);
    motion.draw(session, scene, input);
    for (const e of session.collisions.events) {
      if (e.type === 'titan') {
        audio.play(e, p.body.position);
        if (
          e.label === 'titanHit' ||
          e.label === 'slamWave' ||
          e.label === 'railImpact'
        ) {
          if (shake)
            scene.camera.shake = Math.max(
              scene.camera.shake,
              e.label === 'slamWave' ? 0.22 : 0.09
            );
          if (burst.rich) effects.cue(e);
        }
        continue;
      }
      if (e.type === 'structure') {
        if (e.label === e.label?.toUpperCase()) battle?.cue(e, session.time);
        audio.play(e, p.body.position);
        if (shake && (e.label === 'ARENA BREAKER' || e.label === 'girderDrop'))
          scene.camera.shake = Math.max(0.1, scene.camera.shake);
        if (
          burst.rich &&
          Math.hypot(e.x - p.body.position.x, e.z - p.body.position.z) < 20
        ) {
          if (e.label === 'arc' || e.label === 'grind')
            effects.arc(e.x, e.y, e.z);
          else effects.cue(e);
        }
        continue;
      }
      if (!combat || e.type !== 'hit') ui.cue(e);
      guard.cue(e);
      burst.cue(e);
      if (!(e.type in burstLabels)) battle?.cue(e, session.time);
      if (
        shake &&
        [
          'pulse',
          'cone',
          'overdrive',
          'discharge',
          'implode',
          'core',
          'cascade',
        ].includes(e.type)
      )
        scene.camera.shake = Math.max(
          scene.camera.shake,
          Math.min(0.24, 0.065 + 0.055 * (e.strength ?? 1))
        );
      if (
        shake &&
        (e.type === 'wound' || e.type === 'destroy' || e.type === 'critical')
      )
        scene.camera.shake = 0.15;
      audio.play(e, p.body.position);
      if (shake && (e.type === 'land' || e.type === 'bump'))
        scene.camera.shake = e.type === 'land' ? 0.065 : 0.13;
      if (!guard.suppress(e) && (burst.rich || !(e.type in burstLabels)))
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
      !paused && !p.grounded,
      paused ? undefined : session.shield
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
    if (combat) battle!.draw(combat, effects);
    destruction?.draw(effects, burst.rich);
    titan.draw(session.titan, input, burst.rich);
    guard.draw();
    burst.draw();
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
        battle,
        destruction,
        guard,
        burst,
      },
    });
  canvas.focus();
  requestAnimationFrame(frame);
}

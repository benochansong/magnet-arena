import { settings as interfaceOptions } from './command/Settings.ts';
import { Tutorial } from './command/Tutorial.ts';
import { tr, lab } from './command/Language.ts';
import { save, read, visualKey } from './command/Profile.ts';
import { names, hints } from './world/Worlds.ts';
import { options as visualOptions } from './visual/Options.ts';
import { trials } from './visual/Trials.ts';
import { Flux } from './visual/Flux.ts';
import { weight } from './visual/Impact.ts';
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
import { SurvivalRun } from './progression/SurvivalRun.ts';
import type { Settings } from './progression/Campaign.ts';
import { RunView } from './progression/RunView.ts';
import { EvolutionView } from './evolution/EvolutionView.ts';
import { Evolution } from './evolution/Evolution.ts';
export function startTraining(options?: BattleOptions, settings?: Settings) {
  const ui = new UIManager(),
    canvas = el<HTMLCanvasElement>('arena');
  const loading = document.createElement('div');
  loading.id = 'loading';
  el('game').append(loading);
  function failure() {
    loading.hidden = false;
    if (!loading.isConnected) el('game').append(loading);
    loading.innerHTML =
      '<h2>MAGNET ARENA</h2><p>' +
      tr(
        '경기장을 열 수 없습니다. WebGL 2 지원 및 그래픽 가속을 확인하세요.',
        'Arena unavailable. Check WebGL 2 and graphics acceleration.'
      ) +
      '</p><button id="retry-load">Retry</button><button id="low">LOW</button><a href="?">메인 메뉴</a>';
    el('retry-load').onclick = () => location.reload();
    el('low').onclick = () => {
      save(visualKey, {
        ...read(visualKey),
        quality: '0',
        resolution: '78',
        bloom: '0',
        shadows: '0',
        particles: '35',
      });
      location.reload();
    };
  }
  canvas.addEventListener('webglcontextlost', failure);
  window.addEventListener('error', () => {
    if (!loading.hidden) failure();
  });
  let scene: SceneManager;
  try {
    scene = new SceneManager(canvas);
  } catch {
    failure();
    return;
  }
  const flux = new Flux(scene.pipeline);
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
  const battle = options || settings ? new CombatView(scene) : undefined;
  let run = settings ? new SurvivalRun(settings) : undefined;
  const hud = run ? new RunView(scene.scene, () => run!) : undefined;
  let session = run?.session ?? new TrainingSession(count, options),
    paused = false,
    acc = 0,
    last = performance.now(),
    fps = 60;
  const destruction = session.environment
    ? new DestructionView(scene.scene)
    : undefined;
  const tutor = new Tutorial(audio);
  function bind() {
    const zone = session.arena.zone?.i ?? 0;
    loading.hidden = false;
    loading.innerHTML =
      '<h2>MAGNET ARENA</h2><b>LOADING　 /　 ' +
      names[zone] +
      '</b><p>' +
      hints[zone] +
      '</p><small>' +
      tr(
        '좌클릭으로 금속을 모아 우클릭으로 발사하세요.',
        'Hold LMB to pull, RMB to launch.'
      ) +
      '</small>';
    tutor.bind(session);
    if (run && hud && !run.settings.test)
      run.growth.unlocks = new Set(hud.records.meta.unlocked);
    if (session.environment) destruction!.bind(session.environment);
    scene.bind(session.arena);
    scene.batchMetals(session.arena);
    assist.bind();
    ui.bind(session.arena);
    effects.reset();
    flux.reset();
    audio.scene(session.arena.zone?.i ?? 0);
    motion.bind(session);
    guard.bind(session.shield);
    burst.bind(session.burst);
    if (session.combat) battle!.bind(session.combat);
    scene.camera.shake = 0;
    // Reset the clock after rebuilding to avoid advancing during a slow load.
    last = performance.now();
  }
  bind();
  function pause() {
    if (session.combat?.result || run?.over || run?.selecting || growth.info)
      return;
    last = performance.now();
    paused = !paused;
    run?.pause(paused);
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
  const growth = new EvolutionView(
    () => session,
    audio,
    () => !paused && !input.wheel && !run?.chief?.intro,
    () => {
      input.clear();
      acc = 0;
      last = performance.now();
      audio.update(false);
      if (!growth.info && !run?.selecting) {
        session.field.cancel();
        session.titan.pause();
        session.burst.cancel();
      }
    }
  );
  const input = new InputManager(
    canvas,
    () => !paused && !growth.info && !run?.selecting && !run?.chief?.intro,
    pause
  );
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
  const leave = () =>
    !run ||
    run.over ||
    !!run.settings.test ||
    lab ||
    !!hud?.qa ||
    confirm(tr('현재 전투 진행을 포기할까요?', 'Abandon this run?'));
  for (const a of el('settings').querySelectorAll('a'))
    a.addEventListener('click', (e) => {
      if (!leave()) e.preventDefault();
    });
  el('restart').onclick = () => {
    if (!leave()) return;
    session.titan.clear();
    session.environment?.dispose();
    audio.lastPlayed.clear();
    growth.practice = new Evolution();
    session.arena.physics.dispose();
    run = settings ? new SurvivalRun(settings) : undefined;
    session = run?.session ?? new TrainingSession(count, options);
    if (hud) {
      hud.done = false;
      hud.last = -1;
      hud.state = '';
      el('outcome').hidden = true;
      paused = true;
    }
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
  if (hud) {
    const prefs = hud.records.prefs;
    const inputOf = (id: string) => el<HTMLInputElement>(id);
    inputOf('volume').value = String(prefs.volume);
    audio.volume = prefs.volume / 100;
    inputOf('muted').checked = audio.muted = prefs.muted;
    inputOf('shake').checked = shake = shake && prefs.shake;
    inputOf('flash').checked = battle!.flash = prefs.flash;
    inputOf('aim-help').checked = assist.enabled = prefs.aim;
    inputOf('show-fps').checked = prefs.fps;
    el('fps').hidden = !prefs.fps;
    el('settings').addEventListener('change', () => {
      hud.records.prefs = {
        volume: Number(inputOf('volume').value),
        muted: inputOf('muted').checked,
        shake: inputOf('shake').checked,
        flash: inputOf('flash').checked,
        aim: inputOf('aim-help').checked,
        fps: inputOf('show-fps').checked,
      };
      hud.records.write();
    });
  }
  visualOptions(audio, scene.pipeline, flux, burst, battle);
  interfaceOptions(audio, scene);
  trials(
    () => session,
    audio,
    () => !paused && !growth.info && !run?.selecting
  );
  el('settings')
    .querySelector('.manage a')
    ?.addEventListener('click', (e) => {
      if (!leave()) e.preventDefault();
    });
  const cinema = document.createElement('div');
  cinema.id = 'cinema';
  cinema.hidden = true;
  cinema.innerHTML =
    '<small></small><b></b><button class="chip">건너뛰기 ↗</button>';
  el('game').append(cinema);
  cinema.querySelector('button')!.onclick = () => {
    if (run?.chief?.intro && !paused) {
      run.chief.enter('IDLE', 0.2);
      input.clear();
      canvas.focus();
    }
  };
  if (options || run) unlock();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  window.addEventListener('blur', () => {
    if (!paused) pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) pause();
  });
  window.addEventListener('resize', () => scene.resize());
  let wheelOpen = false;
  function frame(now: number) {
    const elapsed = Math.max(0.0001, (now - last) / 1000),
      dt =
        paused || input.wheel || growth.info || run?.selecting
          ? 0
          : burst.delta(Math.min(0.1, elapsed));
    last = now;
    fps += 0.08 * (1 / elapsed - fps);
    if (dt > 0 && elapsed < 0.24) scene.tuneResolution(elapsed);
    if (input.wheel && !wheelOpen) {
      session.field.cancel();
      session.burst.cancel();
      session.titan.pause();
      input.queue = {};
      input.left = input.right = false;
      acc = 0;
    }
    wheelOpen = input.wheel;
    input.draw();
    const p = session.player,
      field = session.field;
    const hero = p.body.position,
      chief = run?.chief;
    const intro = !!chief?.intro && chief.e.alive,
      ending = run?.phase === 'STAGE_CLEAR' && run.plan.n === 25;
    cinema.hidden = !intro || paused;
    if (intro && chief) {
      input.clear();
      cinema.children[0].textContent = 'TITAN   /   0' + (chief.i + 1);
      cinema.children[1].textContent = chief.e.spec.name;
    }
    const shot =
      intro && !scene.pipeline.reduced
        ? 0.84 * Math.min(1, chief!.timer * 2)
        : 0;
    scene.camera.emphasis = scene.pipeline.reduced
      ? 0
      : ending
        ? -16
        : intro
          ? -21 * shot
          : session.titan.state === 'ASSEMBLING'
            ? 5 * Math.sin(Math.PI * session.titan.progress)
            : chief?.state === 'PHASE_TRANSITION'
              ? 5
              : 0;
    scene.camera.update(
      hero.x + ((chief?.e.pos.x ?? hero.x) - hero.x) * shot,
      hero.z + ((chief?.e.pos.z ?? hero.z) - hero.z) * shot,
      dt,
      p
    );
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
      if (run) run.step(command);
      else session.step(command);
      acc -= config.step;
      if (run && session !== run.session) {
        session = run.session;
        input.clear();
        acc = 0;
        bind();
        scene.camera.update(0, 3, 1);
        requestAnimationFrame(frame);
        return;
      }
      if (run?.selecting) {
        input.clear();
        acc = 0;
        break;
      }
      if (run?.over) {
        paused = true;
        input.clear();
        acc = 0;
        break;
      }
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
      if (e.type === 'titan') burst.impact.hit(e, session.titan.index === 7);
      if (burst.rich && !(e.type === 'block' && guard.suppress(e))) flux.cue(e);
      const hit = weight(e);
      if (shake && hit >= 2) {
        scene.camera.strikeX = e.dx ?? 0;
        scene.camera.strikeZ = e.dz ?? 0;
        scene.camera.shake = Math.max(scene.camera.shake, hit * 0.052);
      }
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
    if (!paused && (!growth.info || tutor.n === 11) && !input.wheel)
      tutor.draw(session, scene.camera.camera, aim, !!input.pointer);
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
    if (hud && run) hud.draw(run, audio);
    growth.draw();
    flux.draw(session, dt);
    if (!run && dt > 0) audio.music(combat ? 'NORMAL_COMBAT' : 'PREPARATION');
    scene.actors.draw(session, dt, scene.pipeline.tier, scene.pipeline.reduced);
    scene.pipeline.draw(session, dt);
    if (!loading.hidden && !el('low')) loading.hidden = true;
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
        flux,
        audio,
        assist,
        motion,
        battle,
        destruction,
        guard,
        input,
        tutor,
        burst,
      },
    });
  canvas.focus();
  requestAnimationFrame(frame);
}

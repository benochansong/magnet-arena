import * as T from 'three';
import type { SceneManager } from '../SceneManager.ts';
import type { EffectsManager } from '../EffectsManager.ts';
import type { CombatManager } from './CombatManager.ts';
import {
  combatRules,
  scenarios,
  units,
  type Kind,
  type Difficulty,
} from './EnemyConfig.ts';
import type { Enemy } from './Enemy.ts';
import { el, set } from '../UIManager.ts';
import type { Cue } from '../CollisionSystem.ts';
import type { BattleOptions } from './CombatManager.ts';

export function chooseBattle(startTraining: (options: BattleOptions) => void) {
  document.body.className = 'training';
  document.body.innerHTML = `<main id="game" class="briefing"><section><a href="?">← 메인 메뉴</a>
 <h1>전투 테스트</h1><p>20번부터 G 정밀 인력으로 철판을 분리할 수 있습니다. 26–33번은 설계도가 미리 선택됩니다.<br>좌클릭 유지로 재료 수집 · T 설계도 변경 · R 조립 / 분해 · 우클릭 공격 또는 명령</p>
 <label>난이도 <select id="difficulty"><option value="easy">EASY</option><option selected value="normal">NORMAL</option><option value="hard">HARD</option></select></label>
 <div id="missions"></div><p>WASD 이동 · F 질주 · Shift 견인 · Space 회피 · C 도약<br>좌클릭 유지 수집 · 우클릭 발사 · 1–5 공격 전환 · G 인력 전환<br>E 금속 방어막 · V 방어 형태 변경 · 반격 준비 시 우클릭<br>B 폭발 모드 · Q 방출 · Q 유지 최대 충전</p></section></main>`;
  scenarios.forEach((spec, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.scenario = String(i);
    b.innerHTML =
      '<strong>' +
      String(i + 1).padStart(2, '0') +
      '　' +
      spec.name +
      '</strong><span>' +
      Object.entries(spec.counts)
        .map(([kind, n]) => units[kind as Kind].name + ' ' + n)
        .join(' · ') +
      '</span>';
    b.onclick = () => {
      const level = el<HTMLSelectElement>('difficulty').value as Difficulty;
      startTraining({
        scenario: i,
        level,
        stress:
          import.meta.env.DEV &&
          new URLSearchParams(location.search).has('stress'),
      });
    };
    el('missions').append(b);
  });
}

const cube = new T.BoxGeometry(),
  orb = new T.IcosahedronGeometry(0.5, 1),
  cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 12);
const sector = new T.CircleGeometry(
  1,
  32,
  -Math.PI / 2 - Math.acos(0.45),
  2 * Math.acos(0.45)
).rotateX(-Math.PI / 2);
const circle = new T.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
const lane = new T.PlaneGeometry(1, 1)
  .rotateX(-Math.PI / 2)
  .translate(0, 0, 0.5);
const steel = new T.MeshStandardMaterial({ color: 0x657981, metalness: 0.42 }),
  dark = new T.MeshStandardMaterial({ color: 0x262e38 });
function robot(e: Enemy) {
  const model = new T.Group(),
    lamp = new T.MeshBasicMaterial({ color: e.spec.color }),
    armor = new T.Group();
  model.add(armor);
  function piece(
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geo: T.BufferGeometry = cube,
    parent = model
  ) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  const arms: T.Mesh[] = [];
  const r = e.spec.radius;
  model.scale.setScalar(r);
  if (e.traits.length) {
    for (const side of [-1, 1]) {
      piece(steel, side * 0.77, 0.64, 0, 0.45, 0.72, 0.92).rotation.z =
        -side * 0.32;
      piece(lamp, side * 0.87, 1.04, 0, 0.18, e.boss ? 1.1 : 0.42, 0.18);
    }
    piece(lamp, 0, 0.9, 0, 0.56, 0.56, 0.56, orb);
  }
  piece(dark, 0, 0, 0, 1.6, 1.45, 1.5, orb);
  piece(lamp, 0, 0.32, 0.67, 0.85, 0.22, 0.23);
  piece(lamp, 0, 0.12, -0.75, 0.65, 0.65, 0.2, orb);
  if (e.kind === 'guard') {
    piece(steel, 0, 0, 0.95, 2.3, 2, 0.3, cube, armor);
    piece(lamp, 0, 0, 1.12, 2.15, 0.15, 0.04, cube, armor);
  }
  if (e.kind === 'titan') {
    piece(lamp, 0, 0.04, 0.75, 0.82, 0.82, 0.45, orb);
    piece(steel, 0, 0, 0.83, 1.62, 1.54, 0.27, cube, armor);
    piece(dark, 0, 0.82, 0, 1.5, 0.37, 1.22);
  }
  if (e.kind === 'scout')
    piece(steel, 0, 0.58, 0.1, 0.76, 0.32, 0.85).rotation.x = 0.32;
  for (const side of [-1, 1]) {
    if (e.kind === 'drone') {
      piece(steel, side * 0.98, 0, 0, 0.9, 0.42, 0.9, cylinder);
      piece(lamp, side * 0.98, 0.2, 0, 0.61, 0.16, 0.61, cylinder);
      piece(lamp, side * 0.98, -0.28, 0, 0.42, 0.36, 0.42, orb);
    } else {
      piece(dark, side * 0.55, -0.69, 0, 0.53, 0.6, 0.92);
      if (e.kind === 'titan')
        arms.push(piece(steel, side * 1.22, 0.02, 0, 0.92, 1.88, 1.2));
      if (e.kind === 'striker') {
        piece(steel, side * 0.56, 0, 0.64, 0.86, 1.45, 0.66).rotation.z =
          side * 0.26;
        piece(
          lamp,
          side * 0.71,
          0.28,
          -0.72,
          0.53,
          0.53,
          1.02,
          cylinder
        ).rotation.x = Math.PI / 2;
      }
      if (e.kind === 'gunner') {
        piece(steel, side * 0.83, 0.1, 0.37, 0.47, 0.48, 1.8);
        piece(lamp, side * 0.83, 0.1, 1.28, 0.38, 0.39, 0.11);
      }
      if (e.kind === 'scout')
        piece(steel, side * 0.8, 0.09, -0.2, 0.25, 0.75, 1.5).rotation.y =
          -side * 0.45;
    }
  }
  const warning = new T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>(
    sector,
    new T.MeshBasicMaterial({
      color: 0xff453a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: T.DoubleSide,
    })
  );
  const label = document.createElement('div');
  label.className = 'bot-hp';
  el('battle-world').append(label);
  const arrow = document.createElement('span');
  arrow.className = 'offscreen';
  arrow.textContent = '▲';
  el('battle-world').append(arrow);
  model.traverse((o) => o.layers.set(1));
  return { model, armor, lamp, warning, label, arrow, arms };
}
export class CombatView {
  bots: ReturnType<typeof robot>[] = [];
  view: SceneManager;
  shotMeshes: T.Mesh[] = [];
  version = 0;
  focus?: Enemy;
  flash = true;
  numbers = true;
  rankUntil = 0;
  lastArc = -1;
  popups: { node: HTMLElement; place: T.Vector3; until: number }[] = [];
  constructor(view: SceneManager) {
    this.view = view;
    document.body.classList.add('battle');
    el('game').insertAdjacentHTML(
      'beforeend',
      '<div id="battle-world"></div><div id="hurt-border"><i>▲</i></div><div id="battle-info"></div><div id="rank"></div>'
    );
    el('settings')
      .querySelector('.actions')!
      .insertAdjacentHTML(
        'beforebegin',
        '<label><input type="checkbox" id="flash" checked> 타격 섬광</label><a href="?mode=combat">시나리오 선택</a>'
      );
    el('flash').onchange = () => {
      this.flash = el<HTMLInputElement>('flash').checked;
    };
    const mat = new T.MeshBasicMaterial({ color: 0xff6243 });
    for (let i = 0; i < combatRules.projectiles; i++) {
      const b = new T.Mesh(orb, mat);
      b.scale.set(0.32, 0.32, 0.72);
      view.scene.add(b);
      this.shotMeshes.push(b);
    }
  }
  bind(c: CombatManager) {
    for (const b of this.bots) {
      b.model.removeFromParent();
      b.warning.removeFromParent();
      b.lamp.dispose();
      b.warning.material.dispose();
    }
    this.popups = [];
    el('battle-world').replaceChildren();
    this.version = 0;
    this.focus = undefined;
    this.lastArc = -1;
    this.rankUntil = 0;
    const title = document.querySelector('.train-score')!.firstChild!;
    title.textContent = '전투 점수 ';
    this.bots = c.enemies.map((e) => {
      const b = robot(e);
      this.view.scene.add(b.model, b.warning);
      return b;
    });
    document.querySelector('.brand small')!.textContent =
      scenarios[c.options.scenario].name +
      ' · ' +
      c.options.level.toUpperCase();
    el('restart').textContent = '다시 도전';
    set('rank', '');
  }
  syncBots(c: CombatManager) {
    if (this.bots.length > c.enemies.length) this.bind(c);
    while (this.bots.length < c.enemies.length) {
      const b = robot(c.enemies[this.bots.length]);
      this.view.scene.add(b.model, b.warning);
      this.bots.push(b);
    }
  }
  pickSphere = new T.Sphere();
  pick(c: CombatManager) {
    this.syncBots(c);
    this.focus = undefined;
    const ray = this.view.camera.ray;
    let nearest = Infinity;
    for (const e of c.enemies) {
      if (!e.alive) continue;
      const bot = this.bots[e.id];
      if (
        !ray.ray.intersectsSphere(
          this.pickSphere.set(
            bot.model.position,
            e.ai ? 6 : 2.6 * e.spec.radius
          )
        )
      )
        continue;
      const hit = ray.intersectObjects(
        bot.model.children.filter((part) => part.visible),
        true
      )[0];
      if (hit && hit.distance < nearest) {
        nearest = hit.distance;
        this.focus = e;
      }
    }
    if (this.focus) this.view.camera.point.copy(this.focus.pos);
  }
  cue(e: Cue, time: number) {
    if (e.type === 'combo') {
      this.rankUntil = time + 1;
      set('rank', e.label ?? '');
      return;
    }
    if (
      (!e.label && !e.amount) ||
      e.type === 'wound' ||
      this.popups.length >= 10 ||
      (e.amount && !this.numbers)
    )
      return;
    const node = document.createElement('strong');
    node.className =
      'battle-pop' +
      (e.type === 'critical' || e.type === 'break' ? ' crit' : '');
    node.textContent = [e.label, e.amount ? '-' + e.amount : ''].join(' ');
    el('battle-world').append(node);
    this.popups.push({
      node,
      place: new T.Vector3(e.x, e.y + 1.35, e.z),
      until: time + 0.75,
    });
  }
  draw(c: CombatManager, effects: EffectsManager) {
    this.syncBots(c);
    const s = c.s,
      t = s.time,
      d = c.damage,
      cam = this.view.camera.camera;
    set(
      'battle-info',
      '잔여 ' +
        c.living +
        '　처치 ' +
        d.kills +
        '　' +
        d.combo +
        ' HIT　최고 ' +
        d.peak
    );
    if (t > this.rankUntil) set('rank', '');
    const arcTick = Math.floor(t * 8);
    const emitArc = this.flash && arcTick !== this.lastArc;
    this.lastArc = arcTick;
    const border = el('hurt-border');
    border.style.opacity = String(Math.max(0, 1 - (t - d.lastHurt) * 2.4));
    border.style.boxShadow = this.flash ? 'inset 0 0 80px #ff3e33' : 'none';
    border.querySelector('i')!.style.transform =
      'rotate(' + d.direction + 'rad) translateY(-110px)';
    this.popups = this.popups.filter((item) => {
      if (item.until < t) {
        item.node.remove();
        return false;
      }
      const v = item.place.clone().project(cam);
      item.node.style.left = (1 + v.x) * 50 + '%';
      item.node.style.top =
        'calc(' +
        (1 - v.y) * 50 +
        '% - ' +
        (item.until - t < 0.7 ? (0.7 - item.until + t) * 45 : 0) +
        'px)';
      return true;
    });
    let wide = false;
    const occupied: { x: number; y: number }[] = [];
    for (const e of c.enemies) {
      const b = this.bots[e.id];
      b.model.visible = e.alive && !e.ai;
      b.warning.visible = e.state === 'TELEGRAPH' && !e.ai;
      b.label.hidden = b.arrow.hidden = true;
      if (!e.alive) continue;
      if (e.kind === 'titan' && e.pos.distanceTo(s.player.body.position) < 16)
        wide = true;
      b.model.position.copy(e.pos);
      if (e.ai) b.model.scale.setScalar(1.9);
      b.model.rotation.y = Math.atan2(e.facing.x, e.facing.z);
      b.armor.visible = e.kind === 'guard' ? e.shield > 0 : e.armor > 0;
      b.armor.position.z = b.warning.visible && e.kind === 'guard' ? -0.35 : 0;
      if (b.warning.visible) {
        const linear =
          e.kind === 'striker' || e.kind === 'gunner' || e.kind === 'drone';
        b.warning.geometry = linear ? lane : e.slam ? circle : sector;
        b.warning.position.set(e.origin.x, 0.065, e.origin.z);
        b.warning.rotation.y = b.model.rotation.y;
        b.warning.scale.set(
          linear
            ? e.kind === 'striker'
              ? 2 * (e.spec.radius + 0.55)
              : 1.1
            : e.range,
          1,
          e.range
        );
        b.warning.material.opacity = 0.19 + 0.39 * (1 - e.timer / e.duration);
      }
      const v = b.model.position.clone();
      v.y += e.ai ? 4.6 : e.spec.radius * 1.55;
      v.project(cam);
      if (Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.92 || v.z > 1) {
        const a = Math.atan2(v.x, v.y);
        b.arrow.hidden = false;
        b.arrow.style.transform = 'rotate(' + a + 'rad)';
        b.arrow.style.left = 50 + 46 * Math.sin(a) + '%';
        b.arrow.style.top =
          Math.min(
            innerHeight - 154,
            innerHeight * (0.5 - 0.37 * Math.cos(a))
          ) + 'px';
        continue;
      }
      b.lamp.color.setHex(
        this.flash && e.flash > 0
          ? 0xffffff
          : b.warning.visible
            ? !this.flash || Math.sin(t * 23) > 0
              ? 0xff2614
              : 0xffb745
            : e.state === 'DISABLED'
              ? 0x617487
              : e.spec.color
      );
      b.model.rotation.x = e.flash > 0 ? -0.2 : e.state === 'ATTACK' ? 0.18 : 0;
      if (e.kind === 'drone')
        b.model.rotation.z = Math.sin(t * 4 + e.id) * 0.11;
      if (e.kind === 'titan') {
        const lift =
          e.state === 'TELEGRAPH'
            ? (1 - e.timer / e.duration) * 1.3
            : e.state === 'ATTACK'
              ? -0.45
              : 0;
        for (const arm of b.arms) arm.rotation.x = -lift;
      }
      if (emitArc && e.hp < e.spec.hp * 0.25 && (arcTick + e.id) % 4 === 0) {
        effects.arc(e.pos.x, e.pos.y + e.spec.radius * 0.7, e.pos.z);
        if (!b.warning.visible) b.lamp.color.setHex(0x99edff);
      }
      if (e.traits.includes('OVERCHARGED') && b.warning.visible)
        b.lamp.color.multiplyScalar(2 + Math.sin(t * 18));
      if (e.ai) continue;
      const detail =
        e.traits.length > 0 ||
        this.focus === e ||
        e.flash > 0 ||
        b.warning.visible ||
        e.kind === 'titan' ||
        e.kind === 'guard';
      if (detail) {
        const text =
          (e.boss
            ? 'BOSS '
            : e.mark
              ? '◎ 표적 '
              : e.traits.length
                ? '◆ '
                : '') +
          (document.documentElement.classList.contains('ui-names')
            ? e.spec.name
            : '') +
          ' ' +
          e.hp +
          (e.shield ? ' ◈ ' + e.shield : e.armor ? ' ▦ ' + e.armor : '') +
          (b.warning.visible ? ' ⚠' : '');
        b.label.hidden = false;
        if (b.label.textContent !== text) b.label.textContent = text;
        const x = ((1 + v.x) * innerWidth) / 2;
        let y = ((1 - v.y) * innerHeight) / 2;
        for (
          let row = 0;
          row < 4 &&
          occupied.some(
            (p) => Math.abs(x - p.x) < 105 && Math.abs(y - p.y) < 22
          );
          row++
        )
          y -= 23;
        occupied.push({ x, y });
        b.label.style.left = x + 'px';
        b.label.style.top = y + 'px';
        b.label.style.setProperty('--hp', (100 * e.hp) / e.spec.hp + '%');
      }
    }
    this.view.camera.wide = wide;
    c.shots.pool.forEach((shot, i) => {
      const b = this.shotMeshes[i];
      b.visible = shot.life > 0;
      if (b.visible) {
        b.position.copy(shot.pos);
        b.rotation.y = Math.atan2(shot.v.x, shot.v.z);
      }
    });
  }
}

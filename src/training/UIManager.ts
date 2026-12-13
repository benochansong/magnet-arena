import * as T from 'three';
import type { ArenaManager } from './ArenaManager.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { PlayerController } from './PlayerController.ts';
import type { Cue, CollisionSystem } from './CollisionSystem.ts';
import type { MetalObject } from './MetalObject.ts';
import { config, attacks, pullModes } from './GameConfig.ts';
export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}
export function set(id: string, value: string) {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}
export class UIManager {
  labels: HTMLElement[] = [];
  messageTime = 0;
  constructor() {
    document.body.className = 'training';
    document.body.innerHTML = `
    <main id="game"><canvas id="arena" tabindex="0" aria-label="자기장 시험장"></canvas><div class="vignette"></div>
    <header class="topbar"><div class="brand"><span class="sigil">◈</span><div>MAGNET ARENA<small>제련소 · 자기장 시험장</small></div></div>
    <div class="train-score">시험 점수 <b id="pts">000000</b></div>
    <nav><button class="chip" id="pause">메뉴 <kbd>ESC</kbd></button></nav></header>
    <div id="labels"></div><div id="message" role="status"></div><div id="inspect" hidden></div>
    <div id="range-stats" aria-label="명중 통계"></div><div id="fire-modes" aria-label="척력 공격 모드"></div>
    <footer id="panel"><section><label>장갑 <b id="health"></b></label><meter id="hpGauge" max="100"></meter><label>자기장 에너지 <b id="energyNum"></b></label><meter id="energyGauge" max="100"></meter></section>
    <section><label>제어 금속 <b id="count"></b></label><label>총 질량 <b id="mass"></b></label><small id="action"></small></section>
    <section><label>충전 <b id="charge-num"></b></label><meter id="charge" max="100"></meter><label>과부하 <b id="heat-num"></b></label><meter id="heat" max="100"></meter></section>
    <section id="training-guide"><b id="pull-mode"></b><br>G 전환 · 1–5 발사 모드</section><small id="fps" hidden></small></footer>
    <section id="settings" hidden><div><h1>시험장 일시정지</h1><p>주변 금속을 끌어당긴 뒤 표적을 조준해 발사하세요.</p>
    <label><input id="muted" type="checkbox"> 음소거</label><label>음량 <input type="range" min="0" max="100" value="32" id="volume"></label>
    <p>WASD 이동 · 좌클릭 유지 인력 · 우클릭 발사<br>G 인력 전환 · 1–5 공격 선택 · 중량 발사는 우클릭 충전 후 놓기<br>F 질주 · Shift 견인 · Space 견인 취소 또는 회피 · C 도약<br>E 방어막 · V 형태 전환 · 좌클릭 보충 · 우클릭 방어막 발사<br>반격 60 이상에서 5초 내 발사 · 지면 충격파는 도약으로 회피<br>B 폭발 전환 · Q를 놓아 방출 · 기본 모드에서 1.6초 유지하면 최대 충전</p>
    <label><input id="aim-help" type="checkbox" checked> 예상 궤적</label><label><input id="shake" type="checkbox" checked> 카메라 흔들림</label>
    <label><input id="show-fps" type="checkbox"> FPS 표시</label><div class="actions"><button id="resume" class="primary">계속하기</button><button class="chip" id="restart">시험장 초기화</button><a class="chip" href="?">메인 메뉴</a></div></div></section></main>`;
    el('settings').querySelector('p')!.textContent =
      '좌클릭으로 수집 · T 설계도 전환 / 길게 눌러 선택 · R 조립 및 분해 · 우클릭 공격';
    el('fire-modes').innerHTML = attacks
      .map(
        (a, i) =>
          '<span><kbd>' +
          (i + 1) +
          '</kbd> <b>' +
          a.icon +
          '</b> ' +
          a.name +
          '</span>'
      )
      .join('');
  }
  bind(a: ArenaManager) {
    el('labels').replaceChildren();
    this.labels = a.targets.map(() => {
      const label = document.createElement('span');
      el('labels').append(label);
      return label;
    });
    set('message', '');
    this.messageTime = 0;
  }
  cue(e: Cue) {
    if (e.type === 'denied') {
      set('message', '이동 조건을 확인하세요');
      this.messageTime = 0.6;
    }
    if (e.type === 'empty' || e.type === 'hit' || e.type === 'overheat') {
      set(
        'message',
        e.type === 'overheat'
          ? '과부하 · 장치 냉각'
          : e.type === 'empty'
            ? '자기장 에너지 부족'
            : '표적 명중  −' + e.amount
      );
      this.messageTime = 0.9;
    }
  }
  draw(
    a: ArenaManager,
    p: PlayerController,
    m: MagnetSystem,
    cam: T.Camera,
    collisions: CollisionSystem,
    dt: number,
    fps: number,
    selected?: MetalObject
  ) {
    const { stats, score } = collisions;
    set(
      'range-stats',
      '최근 ' +
        stats.last +
        '　누적 ' +
        stats.total +
        '　최대 ' +
        stats.peak +
        '　명중 ' +
        stats.hits +
        '　연쇄 ' +
        stats.chains
    );
    const reason = selected ? m.reason(selected, p, a) : '';
    el('inspect').hidden = !selected;
    if (selected) {
      const symbol =
        reason === '출력 부족'
          ? '🔒'
          : selected.state === 'ATTRACTING'
            ? '↘'
            : selected.state === 'HELD'
              ? '◆'
              : selected.magnetic
                ? '◇'
                : '×';
      set(
        'inspect',
        symbol +
          ' ' +
          selected.spec.name +
          ' · 질량 ' +
          selected.mass +
          ' · ' +
          reason +
          (selected.magnetic ? ' · 필요 개별 출력 ' + selected.mass : '')
      );
    }
    set('pull-mode', pullModes[m.pullMode] + ' 인력');
    set('charge-num', Math.round(m.charge * 100) + '%');
    set(
      'heat-num',
      m.lock > 0
        ? '냉각 ' + m.lock.toFixed(1) + 's'
        : (m.heat >= config.heatWarning ? '경고 ' : '') + Math.round(m.heat)
    );
    el<HTMLMeterElement>('charge').value = 100 * m.charge;
    el<HTMLMeterElement>('heat').value = m.heat;
    el('heat-num').classList.toggle(
      'hot',
      m.heat >= config.heatWarning || m.lock > 0
    );
    Array.from(el('fire-modes').children).forEach((node, i) =>
      node.classList.toggle('chosen', i === m.attack)
    );
    set('pts', String(score).padStart(6, '0'));
    set('health', String(p.hp));
    set('energyNum', String(Math.floor(m.energy)));
    el<HTMLMeterElement>('hpGauge').max = m.mods.hp;
    el<HTMLMeterElement>('energyGauge').max = m.mods.energy;
    el<HTMLMeterElement>('hpGauge').value = p.hp;
    el<HTMLMeterElement>('energyGauge').value = m.energy;
    set('count', m.held.length + ' / ' + m.mods.slots);
    set('mass', m.mass + ' / ' + Math.floor(m.capacity));
    set(
      'action',
      m.cooldown > 0
        ? '척력 재사용 ' + m.cooldown.toFixed(2) + 's'
        : m.pulling
          ? '인력 활성'
          : m.grace > 0
            ? '포획 유지'
            : '척력 준비'
    );
    set('fps', Math.round(fps) + ' FPS');
    this.messageTime -= dt;
    if (this.messageTime <= 0) set('message', '');
    a.targets.forEach((t, i) => {
      const { x, y, z } = t.body.position,
        v = new T.Vector3(x, y + 1.7, z).project(cam),
        label = this.labels[i];
      label.hidden = t.hp <= 0 || Math.abs(v.x) > 1 || Math.abs(v.y) > 0.83;
      const text = t.name + '  ' + t.hp + '/' + t.maxHp;
      if (label.textContent !== text) label.textContent = text;
      label.style.left = (v.x + 1) * 50 + '%';
      label.style.top = (1 - v.y) * 50 + '%';
    });
  }
}

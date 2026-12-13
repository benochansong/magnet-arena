import { el } from '../UIManager.ts';
import { options } from '../visual/Options.ts';
import type { SceneManager } from '../SceneManager.ts';
import type { AudioManager } from '../AudioManager.ts';
import { key as scores, Records } from '../progression/Records.ts';
import { visualKey, profileKey } from './Profile.ts';
import {
  prefKey,
  prefs,
  storePrefs,
  labels,
  words,
  allowed,
  controls,
  remap,
  localize,
  tr,
  key,
  keyName,
  link,
} from './Language.ts';
const checks: Record<string, string[]> = {
  reflections: ['환경 반사', 'Environment reflections'],
  contact: ['접촉 그림자', 'Contact shadows'],
  swap: ['마우스 좌우 교환', 'Swap mouse buttons'],
  tips: ['일반 도움말', 'Basic tips'],
  names: ['적 이름', 'Enemy names'],
  weapon: ['무기 상세', 'Weapon details'],
  hazard: ['환경 도움말', 'Arena hints'],
  spoilers: ['미격파 보스 공개', 'Reveal unbeaten bosses'],
  contrast: ['고대비', 'High contrast'],
  danger: ['위험 경고 강화', 'Emphasize hazards'],
};
for (const [ko, en] of Object.values(checks)) words[ko] = en;
const enabled = (k: string) =>
  typeof prefs[k] === 'boolean'
    ? prefs[k]
    : ['reflections', 'contact', 'tips', 'names', 'weapon', 'hazard'].includes(
        k
      );
const scale = (k: string) =>
  [85, 100, 115].includes(+prefs[k]) ? +prefs[k] : 100;
export function applyUI(scene?: SceneManager) {
  const root = document.documentElement;
  for (const k of Object.keys(checks))
    root.classList.toggle('ui-' + k, enabled(k));
  for (const k of ['hud', 'text'])
    root.style.setProperty('--' + k, String(scale(k) / 100));
  if (scene) {
    scene.shadowMaterial.opacity = enabled('contact') ? 0.72 : 0;
    scene.scene.environmentIntensity = enabled('reflections')
      ? [0.33, 0.48, 0.63, 0.77][+el<HTMLInputElement>('quality').value]
      : 0;
  }
  root.classList.toggle('quiet', !!el<HTMLInputElement>('reduced')?.checked);
}
const group = (k: string) =>
  `<label><input type="checkbox" data-pref="${k}" ${enabled(k) ? 'checked' : ''}>${checks[k][0]}</label>`;
const size = (k: string, label: string) =>
  `<label>${label}<select data-size="${k}">${[85, 100, 115].map((n) => `<option ${scale(k) === n ? 'selected' : ''} value="${n}">${n}%</option>`).join('')}</select></label>`;
const ids = ['graphics', 'sound', 'bindings', 'gameplay', 'access'];
const names = ['그래픽', '음향', '조작키', '게임플레이', '접근성'];
export function settings(audio: AudioManager, scene?: SceneManager) {
  const rec = new Records();
  if (!scene) {
    el('page').innerHTML =
      `<section id="settings"><div><nav class="tabs">${ids.map((k, i) => `<button data-tab="${k}">${names[i]}</button>`).join('')}</nav>
${ids.map((id) => `<section id="${id}" class="opts"></section>`).join('')}
<div class="actions"></div></div></section>`;
    el('graphics').innerHTML =
      '<label><input id="show-fps" type="checkbox"> FPS 표시</label>';
    el('sound').innerHTML =
      '<label><input id="muted" type="checkbox">음소거</label><label>음량<input type="range" id="volume" value="32"></label>';
    const flag = (id: string, name: string) =>
      `<label><input id="${id}" type="checkbox" checked>${name}</label>`;
    el('gameplay').innerHTML =
      flag('rebuild', '방어막 자동 보충') + flag('aim-help', '예상 궤적');
    el('access').innerHTML = [
      'shake',
      'flash',
      'impact-time',
      'zoom',
      'speedfx',
      'burst-fx',
      'guard-fx',
    ]
      .map((id, i) =>
        flag(
          id,
          [
            '카메라 흔들림',
            '타격 섬광',
            '히트스톱',
            '시야 확대',
            '속도선',
            '폭발 입자와 섬광',
            '방어막 잔상과 섬광',
          ][i]
        )
      )
      .join('');
    for (const [id, v] of Object.entries(rec.prefs)) {
      const input = el<HTMLInputElement>(
        ({ aim: 'aim-help', fps: 'show-fps' } as Record<string, string>)[id] ??
          id
      );
      if (typeof v === 'boolean') input.checked = v;
      else input.value = String(v);
    }
    options(audio);
    const tunes = el('settings').querySelectorAll('.tune');
    for (const [i, t] of tunes.entries())
      for (const label of t.querySelectorAll('label'))
        el(
          i
            ? 'sound'
            : label.querySelector('#slow-motion,#reduced,#stop-strength')
              ? 'access'
              : label.querySelector('#damage-numbers')
                ? 'gameplay'
                : 'graphics'
        ).append(label);
    for (const t of tunes) t.remove();
    for (const b of el('settings').querySelectorAll<HTMLButtonElement>(
      '[data-tab]'
    ))
      b.onclick = () => {
        for (const id of ids) el(id).hidden = b.dataset.tab !== id;
        for (const a of el('settings').querySelectorAll('[data-tab]'))
          a.setAttribute('aria-pressed', String(a === b));
      };
    el('settings')
      .querySelector<HTMLButtonElement>(
        location.hash === '#bindings' ? '[data-tab=bindings]' : '[data-tab]'
      )!
      .click();
  } else
    el('settings')
      .querySelector('.actions')!
      .insertAdjacentHTML(
        'beforebegin',
        ids
          .map(
            (id, i) =>
              `<details class="extra"><summary>${names[i]}</summary><div id="${id}" class="opts"></div></details>`
          )
          .join('')
      );
  const pane = el('settings');
  el('graphics').insertAdjacentHTML(
    'beforeend',
    '<button id="fullscreen">전체 화면</button>' +
      group('reflections') +
      group('contact')
  );
  el('bindings').innerHTML =
    group('swap') +
    '<button id="defaults">기본 키 복원</button><div id="key-grid" data-native></div><p>ESC · 일시정지　 /　 G V B T · 길게 눌러 선택</p>';
  el('gameplay').insertAdjacentHTML(
    'beforeend',
    size('hud', 'HUD') +
      ['tips', 'names', 'weapon', 'hazard', 'spoilers'].map(group).join('')
  );
  el('access').insertAdjacentHTML(
    'beforeend',
    size('text', 'Aa') +
      group('contrast') +
      group('danger') +
      '<label>Language<select id="locale"><option value="ko">한국어</option><option value="en">English</option></select></label>'
  );
  pane
    .querySelector('.actions')!
    .insertAdjacentHTML(
      'beforebegin',
      `<div class="manage">${scene ? '<a href="' + link('tutorial') + '">튜토리얼</a>' : '<button id="wipe">전체 기록 삭제</button>'}<button id="reset-ui">설정 초기화</button></div>`
    );
  if (scene) el('sound').innerHTML = '<p>음량 · 음소거 ↑　 /　 음향 믹서 ↑</p>';
  const locale = el<HTMLSelectElement>('locale');
  locale.value = tr('ko', 'en');
  locale.onchange = () => {
    prefs.lang = locale.value;
    storePrefs();
    if (!scene) {
      location.reload();
      return;
    }
    localize();
    drawKeys();
  };
  el('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      alert(tr('전체 화면을 사용할 수 없습니다', 'Fullscreen unavailable'));
    }
  };
  pane.addEventListener('change', (e) => {
    const i = e.target as HTMLInputElement;
    if (i.dataset.pref) {
      prefs[i.dataset.pref] = i.checked;
      localize();
    }
    if (i.dataset.size) prefs[i.dataset.size] = Number(i.value);
    storePrefs();
    applyUI(scene);
    audio.note(700, 0.1, 0.08);
  });
  function drawKeys() {
    el('key-grid').innerHTML = controls
      .map(
        (k, i) =>
          `<button data-key="${k}">${labels[i].split('|')[tr('0', '1') === '0' ? 0 : 1]} <kbd>${keyName(k)}</kbd></button>`
      )
      .join('');
    localize();
  }
  drawKeys();
  el('defaults').onclick = () => {
    prefs.keys = {};
    storePrefs();
    drawKeys();
  };
  el('key-grid').onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button'),
      code = b?.dataset.key;
    if (!code) return;
    const d = document.createElement('dialog');
    d.innerHTML = `<p>${tr('새 키 입력 · 영문, 숫자, Shift, Space', 'Press a letter, number, Shift or Space')}</p><button>ESC　 /　 ${tr('취소', 'Cancel')}</button>`;
    document.body.append(d);
    function finish() {
      d.close();
      d.remove();
      window.removeEventListener('keydown', listen, true);
      b?.focus();
    }
    function listen(e: KeyboardEvent) {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape') return finish();
      const v = e.code === 'ShiftRight' ? 'ShiftLeft' : e.code;
      if (!allowed(v) || e.altKey || e.metaKey || e.ctrlKey) {
        audio.note(120, 0.14, 0.12);
        return;
      }
      if (
        !controls.some((k) => k !== code && key(k) === v) ||
        confirm(
          tr(
            '이미 지정된 키입니다. 서로 교체할까요?',
            'Already bound. Swap these bindings?'
          )
        )
      ) {
        remap(code!, v);
        drawKeys();
      }
      finish();
    }
    window.addEventListener('keydown', listen, true);
    d.querySelector('button')!.onclick = finish;
    d.showModal();
  };
  function reset(all: boolean) {
    audio.note(310, 0.14, 0.13);
    if (
      !confirm(
        all
          ? tr(
              '이 기기의 캠페인·생존·도전 기록, 교육, 업적, 영구 해금을 모두 삭제하시겠습니까?',
              'Permanently erase all scores, lessons, achievements and unlocks?'
            )
          : tr(
              '설정을 초기화하고 화면을 다시 시작할까요?',
              'Reset preferences and restart?'
            )
      )
    )
      return;
    try {
      if (all) {
        const data = new Records();
        localStorage.removeItem(scores);
        localStorage.removeItem(profileKey);
        const empty = new Records();
        empty.prefs = data.prefs;
        empty.write();
      } else {
        localStorage.removeItem(prefKey);
        localStorage.removeItem(visualKey);
        const data = new Records();
        data.prefs = {
          muted: false,
          volume: 32,
          shake: true,
          flash: true,
          aim: true,
          fps: false,
        };
        data.write();
      }
      location.reload();
    } catch {
      alert(tr('저장소를 사용할 수 없습니다', 'Storage unavailable'));
    }
  }
  el('reset-ui').onclick = () => reset(false);
  if (!scene) el('wipe').onclick = () => reset(true);
  applyUI(scene);
}

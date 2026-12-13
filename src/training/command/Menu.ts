import { AudioManager } from '../AudioManager.ts';
import { el } from '../UIManager.ts';
import { names, quotas, hints } from '../world/Worlds.ts';
import { bosses } from '../boss/Patterns.ts';
import { plans } from '../titan/AssemblyConfig.ts';
import { units } from '../combat/EnemyConfig.ts';
import { groups } from '../AudioManager.ts';
import { english, tr, link, img, lab, prefs, storePrefs } from './Language.ts';
import { Profile, read, visualKey } from './Profile.ts';
import { showcase } from './Showcase.ts';
import { catalogPage } from './Catalog.ts';
import { settings } from './Settings.ts';
import { lessons } from './Tutorial.ts';
import license from '../../../THIRD-PARTY-NOTICES.txt?raw';
import info from '../../../package.json?raw';
const version = JSON.parse(info).version;
import type { startTraining } from '../GameManager.ts';

const publisher = 'benochansong';
const items = [
  ['campaign', '캠페인', 'Campaign', '◈'],
  ['endless', '무한 생존', 'Endless Survival', '∞'],
  ['boss', '보스 도전', 'Boss Challenge', '♜'],
  ['practice', '훈련장', 'Training Arena', '◎'],
  ['tutorial', '튜토리얼', 'Tutorial', '◇'],
  ['codex', '전투 도감', 'Database', '▥'],
  ['awards', '업적', 'Achievements', '♛'],
  ['records', '전투 기록실', 'Battle Records', '▤'],
  ['settings', '환경 설정', 'Settings', '⚙'],
  ['credits', '제작 정보', 'Credits', '✧'],
];
export const worlds = [
  '버려진 폐공장',
  '고철 도시',
  '자기장 연구소',
  '뇌전 발전소',
  '중앙 통제 시설',
];
export function worldMap(interactive: boolean) {
  const p = new Profile();
  return (
    '<section class="worlds">' +
    names
      .map((name, i) => {
        const tag = interactive ? 'button' : 'article',
          best = p.get('stage' + i);
        return `<${tag} data-world="${i}"><img src="${img('world' + i)}" alt=""><small>0${i + 1}　 /　 W${5 * i + 1}–${5 * i + 5}</small><strong>${name}</strong>${tr(worlds[i], '')}<p>${tr(hints[i], english(hints[i]))}</p><small>S/M/L　${quotas[i].join(' / ')}</small><b>${bosses[i]}</b>${best ? '✓ ' + best.toLocaleString() : '—'}</${tag}>`;
      })
      .join('') +
    '</section>'
  );
}

export function sounds(audio: AudioManager) {
  const a = read(visualKey);
  if (isFinite(+a.volume))
    audio.volume = Math.max(0, Math.min(1, +a.volume / 100));
  audio.muted = a.muted === true;
  for (const k of groups)
    if (isFinite(+a[k]))
      audio.levels[k] = Math.min(1, Math.max(0, +a[k] / 100));
  let timer = 0;
  const start = () => {
    if (timer) return;
    timer = window.setInterval(() => {
      if (!document.hidden) audio.music('MENU');
    }, 180);
    void audio
      .unlock()
      .then(() => audio.signal('choice'))
      .catch(() => {});
  };
  const hover = (e: Event) => {
    if ((e.target as HTMLElement).matches('button,a'))
      audio.note(420, 0.05, 0.04);
  };
  const click = (e: Event) => {
    const a = (e.target as HTMLElement).closest('button,a,select,input');
    if (a)
      audio.note(
        a.classList.contains('back')
          ? 240
          : a.hasAttribute('data-world')
            ? 622
            : a.hasAttribute('data-level')
              ? 740
              : 554,
        0.12,
        0.09
      );
  };
  function stop() {
    clearInterval(timer);
    timer = 0;
    window.removeEventListener('pointerdown', start);
    window.removeEventListener('keydown', start);
    document.removeEventListener('mouseover', hover);
    document.removeEventListener('click', click, true);
    if (audio.ctx && audio.ctx.state !== 'closed')
      void audio.ctx.close().catch(() => {});
  }
  window.addEventListener('pointerdown', start);
  window.addEventListener('keydown', start);
  document.addEventListener('mouseover', hover);
  document.addEventListener('click', click, true);
  window.addEventListener('pagehide', stop, { once: true });
  return stop;
}
const q = new URLSearchParams(location.search);
const index = (id: string, max: number, fallback = 0) => {
  const n = Number(q.get(id) ?? fallback);
  return Number.isInteger(n) && n >= 0 && n < max ? n : fallback;
};
export function menu(mode: string, start: typeof startTraining) {
  const home = !items.some(([id]) => id === mode),
    profile = new Profile(),
    audio = new AudioManager();
  const stop = sounds(audio);
  const nav = items.map(
    ([id, k, en, s], i) =>
      `<a id="${id}-link" class="${id}-link" href="${link(id)}"><i>${s}</i><b>${tr(k, en)}</b>${i < 5 ? `<small>${tr(en.toUpperCase(), '0' + (i + 1))}</small><span>↗</span>` : ''}</a>`
  );
  document.body.className = 'command';
  document.body.innerHTML = `<main class="deck ${home ? 'title-deck' : ''}" data-native>
<header><a class="back" href="${link('home')}">${home ? '◈　 M / A　　 COMMAND CENTER' : '←　 ' + tr('메인 메뉴', 'Main menu')}</a><div>${lab ? 'TEST　 /　 ' : ''} <button id="language">${tr('한국어　/　EN', 'EN　/　한국어')}</button> <small>　 V${version}</small></div></header>
${
  home
    ? `<canvas id="pilot"></canvas><section class="hero"><small>${tr('자력의 지배자', 'MASTER OF MAGNETISM')}</small><h1>MAGNET <em>ARENA</em></h1><p>THE ARENA IS YOUR WEAPON</p>
<nav>${nav.slice(0, 5).join('')}</nav>
<a class="intro" href="${link('tutorial')}">▸　${tr(profile.lessons.length ? '교육 진행률' : '처음이라면 튜토리얼부터 시작하세요', profile.lessons.length ? 'Lessons completed' : 'New pilot? Start with the tutorial')}　${profile.lessons.length} / 12</a></section>
<footer><nav>${nav.slice(5).join('')}</nav><aside><a id="training-link" href="${link('training')}">${tr('자기장 시험장', 'Target range')}</a>　/　<a id="battle-link" href="${link('combat')}">${tr('전투 테스트', 'Combat tests')}</a>　/　<a href="?mode=classic">CLASSIC</a></aside></footer>`
    : `<h1>${items.find((a) => a[0] === mode)![2].toUpperCase()}</h1><section id="page"></section>`
}</main>`;
  el('language').onclick = () => {
    prefs.lang = tr('en', 'ko');
    storePrefs();
    location.reload();
  };
  if (home) {
    try {
      showcase(el<HTMLCanvasElement>('pilot'));
    } catch {
      el('pilot').hidden = true;
    }
    return;
  }
  const page = el('page');
  page.setAttribute('data-native', '');
  if (mode === 'credits') {
    page.innerHTML = `<h2>MAGNET ARENA　 /　 ${tr('자력의 지배자', 'Master of Magnetism')}</h2><p>Project　 /　 ${publisher}　 ·　 v${version}　 /　 TypeScript · Three.js · WebGL 2 · cannon-es · Vite</p>
<p>${tr('게임 코드로 제작한 3D 모델과 재질, 실제 경기장 캡처 및 Web Audio 합성음 사용', 'Procedural geometry and materials, in-game captures and synthesized Web Audio.')}</p><pre></pre>`;
    page.querySelector('pre')!.textContent = license;
  } else if (mode === 'practice') {
    page.innerHTML = `<p>${tr('기록 제외 · 체력 회복 · 환경 파괴와 금속 조립 연습 · I 강화 실험', 'Unranked · Regenerating health · Practice demolition and assembly · I for upgrades')}</p>${worldMap(true)}
<label>${tr('적군', 'Unit')} <select id="unit"><option value="-1">—</option>${Object.keys(
      units
    )
      .map((u, i) => `<option value="${i}">${u.toUpperCase()}</option>`)
      .join('')}</select></label>
<label>${tr('설계도', 'Blueprint')} <select id="blue">${plans.map((p, i) => `<option value="${i}">${p.icon} ${p.name} · ${p.mass}kg</option>`).join('')}</select></label>
<button class="enter" id="train">${tr('훈련 시작', 'Deploy')} ↗</button>`;
    let selected = index('map', 5);
    for (const b of page.querySelectorAll<HTMLButtonElement>('[data-world]')) {
      b.onclick = () => {
        page.querySelector('.current')?.classList.remove('current');
        b.classList.add('current');
        selected = Number(b.dataset.world);
      };
      if (Number(b.dataset.world) === selected) b.click();
    }
    el<HTMLSelectElement>('unit').value = String(index('unit', 6, -1));
    el<HTMLSelectElement>('blue').value = String(index('blue', 8));
    el('train').onclick = () => {
      stop();
      start(undefined, {
        mode: 'campaign',
        level: 'easy',
        test: 56 + selected,
        start: 1 + selected * 5,
        practice: true,
        unit: +el<HTMLSelectElement>('unit').value,
        blue: +el<HTMLSelectElement>('blue').value,
      });
    };
  } else if (mode === 'tutorial') {
    page.innerHTML = `<p>LEARN THE FORCE　　 /　　 ${profile.lessons.length} / 12</p><section class="tiles">${lessons.map(([ko, en], i) => `<a class="tile" href="${link('lesson&n=' + (i + 1))}"><small>${i < 4 ? 'BASIC' : i < 8 ? 'ADVANCED' : 'MASTERY'}　 /　 ${String(i + 1).padStart(2, '0')}</small><h3>${profile.lessons.includes(i + 1) ? '✓ ' : ' '}${tr(ko, en)}</h3>${en}　↗</a>`).join('')}</section>`;
  } else if (mode === 'settings') {
    settings(audio);
  } else catalogPage(mode, page, profile);
}
export function lesson(start: typeof startTraining) {
  const n = index('n', 13, 1) || 1;
  start(undefined, {
    mode: 'campaign',
    level: 'easy',
    test: n === 11 ? 43 : n === 8 ? 57 : 56,
    start: n === 8 ? 6 : 1,
    practice: n !== 11,
    lesson: n,
  });
}
export function moreTests() {
  const ids = [
    'home',
    'campaign',
    'endless',
    'lesson&n=2',
    'lesson&n=6',
    'lesson&n=9',
    'campaign',
    'lesson&n=4',
    'codex',
    'awards',
    'records',
    'settings',
    'settings#bindings',
    'home',
    'settings',
    'records',
    'tutorial',
  ];
  el('missions').parentElement!.insertAdjacentHTML(
    'beforeend',
    '<h2>COMMAND CENTER</h2><div class="command-trials">' +
      ids
        .map(
          (v, i) =>
            `<a class="chip" href="?demo=${92 + i}&mode=${v}">TEST ${92 + i} · ${['MENU', 'FLOW', 'WORLD', 'BASIC', 'ADVANCED', 'TITAN', 'HUD', 'RADIAL', 'DATABASE', 'AWARDS', 'RECORDS', 'SETTINGS', 'KEYS', 'LANGUAGE', 'ACCESS', 'SAVE', 'JOURNEY'][i]}</a>`
        )
        .join('') +
      '</div>'
  );
}

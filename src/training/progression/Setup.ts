import {
  levels,
  type Level,
  type Mode,
  missions,
  scenarios,
  starts,
} from './Campaign.ts';
import { Records } from './Records.ts';
import { el, set } from '../UIManager.ts';
import type { startTraining } from '../GameManager.ts';
import { AudioManager } from '../AudioManager.ts';

export function testLinks() {
  const qa =
    import.meta.env.DEV && new URLSearchParams(location.search).has('qa');
  el('missions').insertAdjacentHTML(
    'afterend',
    '<h2>진행 테스트</h2><div class="trials">' +
      scenarios
        .map(
          (name, i) =>
            '<a class="chip" href="?mode=' +
            (i === 7 || i === 21 ? 'endless' : 'campaign') +
            '&test=' +
            (i + 34) +
            (qa ? '&qa' : '') +
            '">TEST ' +
            (i + 34) +
            ' · ' +
            name +
            '</a>'
        )
        .join('') +
      '</div>'
  );
}
export const clock = (t: number) =>
  Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export function setup(mode: Mode, start: typeof startTraining) {
  const index = Number(new URLSearchParams(location.search).get('test')) - 34;
  const test =
    Number.isInteger(index) && scenarios[index] ? index + 34 : undefined;
  const records = new Records(),
    menu = new AudioManager();
  menu.volume = records.prefs.volume / 100;
  menu.muted = records.prefs.muted;
  let level = records.last;
  const campaign = mode === 'campaign';
  document.body.className = 'training';
  document.body.dataset.progress = 'MODE_SETUP';
  document.body.innerHTML = `<main id="game" class="briefing staging"><section class="run-card">
 <a href="${test ? '?mode=combat' : '?'}">← ${test ? '테스트 목록' : '메인 메뉴'}</a>
 <small>MAGNET ARENA　 /　 ${test ? 'TEST ' + test + '　기록 제외' : 'SURVIVAL WAR'}</small>
 <h1>${test ? scenarios[index] : campaign ? 'CAMPAIGN' : 'ENDLESS SURVIVAL'}</h1>
 <p>${campaign ? '폐공장에서 중앙 통제 시설까지 25웨이브를 돌파하세요.' : '생존하는 동안 전투가 계속됩니다. 31웨이브부터 최고 난이도로 순환합니다.'}<br>5웨이브마다 임시 보스와 지원 부대를 처치하면 폐공장 배치가 바뀝니다.</p>
 <div id="levels">${Object.keys(levels)
   .map(
     (k) =>
       '<button class="chip" data-level="' +
       k +
       '">' +
       k.toUpperCase() +
       '</button>'
   )
   .join('')}</div>
 <p id="adjust"></p><div id="local-best"></div>
 ${test ? '<p><label>시작 웨이브 <input id="jump" type="number" min="1" max="' + (campaign ? 25 : 999) + '" value="' + starts[index] + '"></label>' + (test === 37 ? '<select id="mission-pick">' + missions.map((m, i) => '<option value="' + i + '">' + m + '</option>').join('') + '</select>' : '') + '</p>' : ''}
 <p>WASD 이동　·　좌클릭 유지로 금속 수집　·　우클릭 발사　·　1–5 공격 전환<br>Space 회피　·　E 방어막　·　Q 폭발　·　T 설계도　·　R 조립 및 분해</p>
 <button class="primary" id="deploy">전투 시작 <span>↗</span></button></section></main>`;
  function refresh() {
    for (const b of document.querySelectorAll<HTMLButtonElement>(
      '[data-level]'
    ))
      b.setAttribute('aria-pressed', String(b.dataset.level === level));
    const best = records.best(mode, level),
      l = levels[level];
    set(
      'adjust',
      `적 체력 ×${l.hp}　공격 ×${l.damage}　이동 ×${l.speed}　정비 ${l.prep}초　점수 ×${l.score}`
    );
    set(
      'local-best',
      test
        ? '훈련 전용 · 정식 최고 기록에 반영되지 않습니다.'
        : `이 브라우저　 /　 ${best.plays}회 · 최고 ${best.score.toLocaleString()}점 · ${campaign ? (best.cleared ? '최단 ' + clock(best.fastest) : '미완주') : 'WAVE ' + best.wave} · 콤보 ${best.combo} · 연쇄 ${best.chain}`
    );
  }
  refresh();
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-level]'))
    b.onclick = () => {
      level = b.dataset.level as Level;
      refresh();
      void menu
        .unlock()
        .then(() => menu.music('MENU'))
        .catch(() => {});
    };
  el('deploy').onclick = () => {
    void menu.ctx?.close();
    if (!test) {
      records.last = level;
      records.write();
    }
    const jump = el<HTMLInputElement>('jump');
    const n = test
      ? Math.min(
          campaign ? 25 : 999,
          Math.max(1, Math.floor(Number(jump.value) || 1))
        )
      : 1;
    const mission =
      test === 37
        ? Number(el<HTMLSelectElement>('mission-pick').value)
        : undefined;
    start(undefined, { mode, level, test, start: n, mission });
  };
}

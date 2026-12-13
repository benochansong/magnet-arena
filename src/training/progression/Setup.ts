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

import { sounds, worldMap } from '../command/Menu.ts';
import { tr, keyLabel } from '../command/Language.ts';
import { Profile } from '../command/Profile.ts';
import { names, hints } from '../world/Worlds.ts';
export function testLinks() {
  const qa =
    import.meta.env.DEV && new URLSearchParams(location.search).has('qa');
  el('missions').insertAdjacentHTML(
    'afterend',
    '<h2>경기장 자유 훈련</h2><div class="trials-world">' +
      names
        .map(
          (n, i) =>
            '<a class="chip" href="?mode=campaign&test=' +
            (56 + i) +
            '&practice=1">' +
            n +
            '</a>'
        )
        .join(' ') +
      '</div><h2>진행 테스트</h2><div class="trials">' +
      scenarios
        .map(
          (name, i) =>
            '<a class="chip" href="?mode=' +
            (i === 7 || i === 21 || i === 29 ? 'endless' : 'campaign') +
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
import { bosses } from '../boss/Patterns.ts';
import { builds } from '../evolution/Database.ts';
export function setup(
  mode: Mode,
  start: typeof startTraining,
  challenge = false
) {
  const index = Number(new URLSearchParams(location.search).get('test')) - 34;
  const test = challenge
    ? 65
    : Number.isInteger(index) && scenarios[index]
      ? index + 34
      : undefined;
  const bossMenu =
    challenge ||
    (!!test && ((test >= 65 && test <= 76 && test !== 75) || test === 87));
  const records = new Records(),
    menu = new AudioManager();
  menu.volume = records.prefs.volume / 100;
  menu.muted = records.prefs.muted;
  const stop = sounds(menu),
    profile = new Profile();
  let level = records.last;
  const practice =
    !!test &&
    test >= 56 &&
    test <= 60 &&
    new URLSearchParams(location.search).has('practice');
  const campaign = mode === 'campaign';
  document.body.className = 'training';
  document.body.dataset.progress = 'MODE_SETUP';
  document.body.innerHTML = `<main id="game" class="briefing staging"><section class="run-card">
 <a href="${test && !challenge ? '?mode=combat' : '?'}">← ${test && !challenge ? '테스트 목록' : '메인 메뉴'}</a>
 <small>MAGNET ARENA　 /　 ${challenge ? '별도 기록 · 성장 제외' : test ? 'TEST ' + test + '　기록 제외' : 'SURVIVAL WAR'}</small>
 <h1>${challenge ? 'BOSS CHALLENGE' : test ? scenarios[index] : campaign ? 'CAMPAIGN' : 'ENDLESS SURVIVAL'}</h1>
 <p>${bossMenu ? '보스와 성장 빌드를 골라 한 전투에 도전하세요. 보스의 공격 예고를 피하고 코어가 드러나면 집중 공격하세요.' : campaign ? '폐공장에서 중앙 통제 시설까지 25웨이브를 돌파하세요. 5웨이브마다 보스와 지원 부대가 등장합니다.' : '생존하는 동안 전투가 계속됩니다. 31웨이브부터 난이도 상승이 제한됩니다.'}</p>
 ${campaign ? '' : '<label>경기장 <select id="world-select">' + names.map((name, i) => '<option value="' + (i + 1) + '">' + name + '</option>').join('') + '<option value="0">RANDOM ARENA</option></select></label><p id="world-hint"></p>'}
 ${practice ? '<p>자유 훈련 · 적 없음 · I 강화 · 환경 스위치 사용 가능</p>' : ''}
 ${!test || challenge ? worldMap(challenge || !campaign) : ''}
 ${!test && campaign ? '<p>' + tr('5개 지역 · 25웨이브 · 보스 5기 · 매 웨이브 강화 · 예상 30–50분 · 처음이라면 EASY 추천', '5 arenas · 25 waves · 5 bosses · upgrades after waves · est. 30–50 min · EASY recommended') + '</p>' : ''}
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
 ${
   bossMenu
     ? `<div id="boss-config"><label>보스 <select id="boss-pick">${bosses.map((n, i) => '<option value="' + i + '">' + n + '</option>').join('')}</select></label>
<label>성장 <select id="kit"><option value="-1">캠페인 권장치</option><option value="0">기본 능력</option>${builds.map((n, i) => '<option value="' + (i + 1) + '">' + n + '</option>').join('')}</select></label>
${challenge ? '' : '<label>페이즈 <select id="phase-pick"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>'}
<p id="advice"></p></div>`
     : test
       ? '<p><label>시작 웨이브 <input id="jump" type="number" min="1" max="' +
         (campaign ? 25 : 999) +
         '" value="' +
         (test === 79 &&
         /^[1-5]$/.test(new URLSearchParams(location.search).get('world') ?? '')
           ? 1 +
             5 * (Number(new URLSearchParams(location.search).get('world')) - 1)
           : starts[index]) +
         '"></label>' +
         (test === 37
           ? '<select id="mission-pick">' +
             missions
               .map((m, i) => '<option value="' + i + '">' + m + '</option>')
               .join('') +
             '</select>'
           : '') +
         '</p>'
       : ''
 }
 <p id="setup-keys">WASD 이동　·　좌클릭 유지로 금속 수집　·　우클릭 발사　·　1–5 공격 전환<br>Space 회피　·　E 방어막　·　Q 폭발　·　T 설계도　·　R 조립 및 분해</p>
 <button class="primary" id="deploy">전투 시작 <span>↗</span></button></section></main>`;
  el('setup-keys').innerHTML = keyLabel(el('setup-keys').innerHTML);
  function refresh() {
    const i = challenge
      ? +el<HTMLSelectElement>('boss-pick').value
      : campaign
        ? 0
        : +el<HTMLSelectElement>('world-select').value - 1;
    for (const b of document.querySelectorAll<HTMLElement>('[data-world]'))
      b.classList.toggle('current', Number(b.dataset.world) === i);
    const id = 'duel' + i + level;

    for (const b of document.querySelectorAll<HTMLButtonElement>(
      '[data-level]'
    ))
      b.setAttribute('aria-pressed', String(b.dataset.level === level));
    const arena = Number(el<HTMLSelectElement>('world-select')?.value) || 0;
    if (!campaign)
      set('world-hint', hints[arena - 1] ?? '무작위 한 곳 · 전체 최고 기록');
    const best = records.best(mode, level, arena),
      l = levels[level];
    set(
      'adjust',
      bossMenu
        ? bosses[i] +
            ' · ' +
            tr('경고 방향을 피해 도약하세요', 'Vault past the warning line') +
            ' · ' +
            profile.get(id) +
            ' WIN · ' +
            clock(profile.get(id + 'time')) +
            ' · ' +
            profile.get(id + 'points') +
            ' PT'
        : `MOVE ×${l.speed}`
    );
    set(
      'local-best',
      test
        ? challenge
          ? '도전 기록만 저장 · 캠페인과 업적 제외'
          : '훈련 전용 · 정식 최고 기록에 반영되지 않습니다.'
        : `이 브라우저　 /　 ${best.plays}회 · 최고 ${best.score.toLocaleString()}점 · ${campaign ? (best.cleared ? '최단 ' + clock(best.fastest) : '미완주') : 'WAVE ' + best.wave} · 콤보 ${best.combo} · 연쇄 ${best.chain}`
    );
    el('adjust').append(
      '　HP ×' +
        l.hp +
        ' · ATK ×' +
        l.damage +
        ' · ' +
        tr('공격 간격', 'Interval') +
        ' ×' +
        l.interval +
        ' · Elite ×' +
        l.elite +
        ' · ' +
        tr('정비', 'Prep') +
        ' ' +
        l.prep +
        's · PT ×' +
        l.score
    );
    for (const b of document.querySelectorAll<HTMLButtonElement>(
      '[data-level]'
    )) {
      const k = b.dataset.level as Level;
      const points = challenge
        ? profile.get('duel' + i + k + 'points')
        : records.best(mode, k, arena).score;
      b.title = [
        tr('입문', 'Introductory'),
        tr('균형', 'Balanced'),
        tr('강력한 엘리트', 'Stronger elites'),
        tr('고난도 전술', 'Expert tactics'),
      ][Object.keys(levels).indexOf(k)];
      b.textContent = k.toUpperCase() + ' · ' + points;
    }
  }
  document.querySelectorAll<HTMLButtonElement>('button[data-world]').forEach(
    (b) =>
      (b.onclick = () => {
        const s = el<HTMLSelectElement>(
          challenge ? 'boss-pick' : 'world-select'
        );
        s.selectedIndex = +b.dataset.world!;
        s.dispatchEvent(new Event('change'));
      })
  );
  if (bossMenu) {
    const select = el<HTMLSelectElement>('boss-pick');
    select.selectedIndex = challenge
      ? Number(
          new URLSearchParams(location.search)
            .get('pick')
            ?.match(/^[0-4]$/)?.[0] ?? 0
        )
      : Math.floor(starts[index] / 5) - 1;
    const phase = el<HTMLSelectElement>('phase-pick');
    const update = () => {
      if (phase) {
        phase.options[3].disabled = select.selectedIndex !== 4;
        if (phase.options[3].disabled && phase.value === '4') phase.value = '3';
      }
      set(
        'advice',
        '권장 강화 ' +
          (4 + 5 * select.selectedIndex) +
          '회　·　' +
          hints[select.selectedIndex]
      );
    };
    if (phase)
      phase.value = String(
        test === 74 ? 4 : test === 72 ? 3 : test === 71 ? 2 : 1
      );
    select.onchange = () => {
      update();
      refresh();
    };
    update();
  }
  if (!campaign) el('world-select').onchange = refresh;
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
    stop();
    if (!test) {
      records.last = level;
      records.write();
    }
    if (bossMenu) {
      const idx = Number(el<HTMLSelectElement>('boss-pick').value);
      const build = Number(el<HTMLSelectElement>('kit').value);
      const bossPhase = challenge
        ? 1
        : Number(el<HTMLSelectElement>('phase-pick').value);
      start(undefined, {
        mode: 'campaign',
        level,
        test: challenge ? 65 + idx : test,
        challenge: true,
        cinematic: challenge,
        officialBoss:
          challenge && !new URLSearchParams(location.search).has('demo'),
        start: 5 * (idx + 1),
        build,
        bossPhase,
      });
      return;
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
    const arena = campaign
      ? undefined
      : Number(el<HTMLSelectElement>('world-select').value) ||
        1 + Math.floor(Math.random() * 5);
    start(undefined, {
      mode,
      level,
      test,
      start: n,
      mission,
      arena,
      practice:
        practice || (!!test && [77, 78, 79, 80, 83, 85, 89].includes(test)),
      bossPhase: test === 88 ? 4 : test === 90 ? 3 : 1,
    });
  };
}

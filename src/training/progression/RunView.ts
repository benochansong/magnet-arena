import * as T from 'three';
import type { SurvivalRun } from './SurvivalRun.ts';
import { missions } from './Campaign.ts';
import { grades, rating } from './Stats.ts';
import { lookup } from '../evolution/Database.ts';
import { summary, buildInfo } from '../evolution/EvolutionView.ts';
import { Records } from './Records.ts';
import { clock } from './Setup.ts';
import { units } from '../combat/EnemyConfig.ts';
import { attacks } from '../GameConfig.ts';
import { plans } from '../titan/AssemblyConfig.ts';
import { el, set } from '../UIManager.ts';
import type { AudioManager } from '../AudioManager.ts';

function goal(r: SurvivalRun) {
  const t = Math.max(0, Math.ceil(r.plan.limit - r.elapsed));
  return [
    '모든 적 제거',
    t ? '생존 ' + t + '초 · 이후 잔여 적 정리' : '증원 종료 · 잔여 적 정리',
    '아군 코어 방어 ' + r.coreHp + ' / 300 · 전멸시키기',
    r.marked ? '표적 제거 완료 · 잔여 적 정리' : '◎ 표적 우선 제거 후 전멸',
    '전멸 · 보너스 ' + (t ? t + '초 이내' : '시간 초과'),
    '전멸 · 수집 보너스 ' + Math.min(6, r.harvest.size) + ' / 6',
  ][r.plan.mission];
}
function favorite(values: number[], items: readonly { name: string }[]) {
  const best = Math.max(...values);
  return best ? items[values.indexOf(best)].name : '없음';
}
import { WorldView } from '../world/WorldView.ts';
import { BossView } from '../boss/BossView.ts';
import { bosses } from '../boss/Patterns.ts';
import { Profile } from '../command/Profile.ts';
import { lab, link, tr } from '../command/Language.ts';
export class RunView {
  boss: BossView;
  world: WorldView;
  records = new Records();
  core = new T.Mesh(
    new T.OctahedronGeometry(0.85),
    new T.MeshBasicMaterial({ color: 0x54ffde, wireframe: true })
  );
  beacon = new T.PointLight(0xff4214, 0, 24);
  rings: T.Mesh[] = [];
  done = false;
  last = -1;
  state = '';
  qa =
    lab ||
    (import.meta.env.DEV && new URLSearchParams(location.search).has('qa'));
  constructor(scene: T.Scene, get: () => SurvivalRun) {
    document.body.classList.add('survival');
    el('game').insertAdjacentHTML(
      'beforeend',
      `
 <aside id="scores"></aside><section id="wave-hud"><div id="wave-line"></div><div id="objective"></div><div id="leader" hidden><span></span><i></i></div><div id="dispatch"></div></section>
 <div id="brief"><b></b><span></span><small></small><button class="chip" id="skip">다음 웨이브 시작 ↗</button></div>
 <div id="run-debug" hidden></div><section id="outcome" hidden><div class="run-card"></div></section>`
    );
    this.world = new WorldView(scene);
    this.boss = new BossView(scene);
    el('skip').onclick = () => {
      get().skip();
      el('arena').focus();
    };
    el('settings').querySelector('h1')!.textContent = '일시정지';
    scene.add(this.core, this.beacon);
    const ring = new T.RingGeometry(0.84, 1, 32).rotateX(-Math.PI / 2);
    for (let i = 0; i < 25; i++) {
      const item = new T.Mesh(
        ring,
        new T.MeshBasicMaterial({
          color: i % 2 ? 0xff7238 : 0xffab48,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      );
      this.rings.push(item);
      scene.add(item);
    }
  }
  result(r: SurvivalRun, audio: AudioManager) {
    const s = r.stats,
      win = r.phase === 'VICTORY',
      rank = rating(s, r.settings, win);
    const report =
      r.settings.officialBoss && !this.qa
        ? tr('보스 도전 · 별도 기록', 'Boss challenge · separate record')
        : this.records.finish(r, this.qa);
    const fresh = new Profile().finish(r, this.records, this.qa);
    if (this.records.newUnlocks.length) audio.signal('unlock');
    if (report.startsWith('NEW')) audio.signal('record');
    el('outcome').hidden = false;
    el('brief').hidden = true;
    el('outcome').firstElementChild!.innerHTML = `
 <small>${r.settings.mode.toUpperCase()}　/　${r.settings.level.toUpperCase()}　/　${report}</small>
 <h1>${win ? (r.settings.challenge ? 'CHALLENGE COMPLETE' : 'CAMPAIGN COMPLETE') : 'SURVIVAL TERMINATED'}</h1>
 <div class="run-grade"><strong>${rank.grade}</strong><div>${r.score.toLocaleString()} PTS<br>${s.style}</div></div>
 <p>STAGE ${Math.ceil(r.plan.n / 5)} · WAVE ${r.plan.n} · ${clock(s.time)}　${r.cause}</p>
 <p>처치 ${s.kills} · 엘리트 ${s.elites} · 보스 ${s.bosses} · 최고 콤보 ${s.combo} · 파괴 ${s.structures}건<br>주력 무기　${favorite(s.weapons, plans)}　 /　 주력 발사　${favorite(s.attacks, attacks)}</p>
 <p>최종 빌드　${buildInfo(r.growth, r).name}<br>신규 해금　${this.records.newUnlocks.map((id) => lookup[id].name).join(' · ') || '없음'}</p>
 <details><summary>보스 전투 기록 · ${s.bosses}승</summary>${bosses
   .map((name) => {
     const entry =
       [...r.reports].reverse().find((b) => b.name === name) ??
       (r.chief?.e.spec.name === name ? r.chief.report() : null);
     return (
       '<p>' +
       name +
       '　' +
       (!entry
         ? '미도전'
         : (entry.won ? '처치' : '미처치') +
           ' · ' +
           clock(entry.time) +
           ' · 받은 피해 ' +
           entry.taken +
           ' · 장갑 파괴 ' +
           entry.parts +
           ' · ' +
           entry.combo +
           ' HIT · ' +
           (plans[entry.weapon]?.name ?? '기본')) +
       '</p>'
     );
   })
   .join('')}</details>
 <details><summary>세부 통계 및 등급 기준</summary>
 ${summary(r.growth, r)}
 <p>완료 ${s.cleared}웨이브 · 미션 보너스 ${s.missions}회 · 가한 피해 ${s.dealt} · 받은 피해 ${s.taken}<br>최고 연쇄 ${s.chain} · 완벽 방어 ${s.perfect} · 폭발 ${s.bursts} · 수집 ${s.collections}회<br>재활용 ${s.unique}개 / ${s.uniqueMass.toFixed(1)}kg · 반복 포함 ${s.mass.toFixed(1)}kg · 조립 ${s.assemblies}회<br>${plans.map((p, i) => p.name + ' ' + s.weapons[i].toFixed(1) + 's').join(' · ')}</p>
 <p>평가 ${rank.points}점　${grades.map(([n, g]) => g + ' ≥ ' + n).join(' / ')}<br>완주 또는 무한 25파 20점 · 완료 웨이브당 1점(최대 25) · 기본 점수 4천당 1점(최대 25) · 미션당 1.5점(최대 15) · 가한 피해 ÷ (받은 피해 + 100) ÷ 4(최대 10) · 난이도 점수 배율 × 6</p></details>
 <div class="actions"><button class="primary" id="retry">재도전 ↗</button><a class="chip" href="?mode=${r.settings.challenge ? 'boss' : r.settings.mode}">난이도 변경</a><a class="chip" href="?">메인 메뉴</a><a class="chip" href="?mode=training">훈련장</a></div>`;
    if (fresh.length) audio.signal('unlock');
    const result = el('outcome').firstElementChild!;
    result
      .querySelector('.actions')!
      .insertAdjacentHTML(
        'beforebegin',
        '<p class="awarded">' +
          fresh.map((n) => '★ ' + n).join(' · ') +
          '</p><a href="' +
          link('records') +
          '">' +
          tr('전투 기록실', 'Battle Records') +
          '</a>　<a href="' +
          link('awards') +
          '">' +
          tr('업적', 'Achievements') +
          '</a>'
      );
    el('retry').onclick = () => el('restart').click();
    el('retry').focus();
  }
  draw(r: SurvivalRun, audio: AudioManager) {
    const p = r.plan,
      c = r.session.combat!,
      d = r.director,
      s = r.stats,
      state = r.state;
    this.world.draw(r, audio);
    this.boss.draw(r.chief, audio);
    this.core.visible =
      r.active && (r.defend || p.mission === 2) && r.coreHp > 0;
    this.core.position.copy(r.core);
    this.core.rotation.y = s.time * 1.7;
    this.beacon.position.set(
      r.session.player.body.position.x,
      6,
      r.session.player.body.position.z
    );
    this.beacon.intensity =
      el<HTMLInputElement>('flash').checked && state.endsWith('PREPARE')
        ? 32 * (1 + Math.sin(9 * s.time))
        : 0;
    this.rings.forEach((m, i) => {
      const w = d.warnings[i];
      m.visible = !!w;
      if (w) {
        m.position.set(w.pos.x, 0.1, w.pos.z);
        m.scale.setScalar(
          (w.order.boss ? 2.6 : 1.5) * (0.88 + 0.12 * Math.sin(14 * s.time))
        );
      }
    });
    if (!r.paused) {
      for (const sound of r.sounds.splice(0)) audio.signal(sound);
      audio.music(
        state === 'STAGE_CLEAR' && p.n === 25
          ? 'VICTORY'
          : r.over
            ? r.phase
            : state === 'INTERMISSION' ||
                state === 'STAGE_CLEAR' ||
                state === 'WAVE_CLEAR'
              ? 'INTERMISSION'
              : state === 'STAGE_INTRO'
                ? 'PREPARATION'
                : !r.active
                  ? 'WAVE_START'
                  : p.boss
                    ? r.chief?.phase === 4
                      ? 'ASCENSION'
                      : (r.chief?.phase ?? 1) >= 2
                        ? 'BOSS_RAGE'
                        : 'BOSS_COMBAT'
                    : r.final || d.intensity === 'PEAK'
                      ? 'INTENSE_COMBAT'
                      : d.snapshot.elites
                        ? 'ELITE_COMBAT'
                        : 'NORMAL_COMBAT'
      );
    }
    if (
      this.state === state &&
      s.time - this.last < 0.08 &&
      state !== 'STAGE_CLEAR'
    )
      return;
    this.last = s.time;
    this.state = state;
    document.body.dataset.progress = state;
    if (r.over) {
      if (!this.done) {
        this.done = true;
        this.result(r, audio);
      }
      return;
    }
    this.done = false;
    el('outcome').hidden = true;
    const number = String(p.n).padStart(2, '0'),
      seconds = Math.ceil(r.timer);
    const brand = document.querySelector('.brand small')!;
    const label =
      (r.settings.test
        ? 'TEST ' + r.settings.test
        : r.settings.mode.toUpperCase()) +
      ' / ' +
      r.settings.level.toUpperCase();
    if (brand.textContent !== label) brand.textContent = label;
    set(
      'scores',
      (r.settings.practice
        ? tr('훈련', 'PRACTICE')
        : 'BEST ' +
          this.records.best(r.settings.mode, r.settings.level).score) +
        ' · ' +
        c.damage.combo +
        ' HIT / ' +
        s.combo +
        ' · ×' +
        r.session.burst.chain.best
    );
    set(
      'wave-line',
      `STAGE ${p.stage.id} · ${p.stage.name}　 /　 WAVE ${number}${r.settings.mode === 'campaign' ? ' / 25' : ' / ∞'}`
    );
    set(
      'objective',
      r.settings.practice
        ? '자유 훈련 · 장치 버튼으로 환경 전환'
        : `잔여 ${c.living}　대기 ${d.pending}　·　${goal(r)}　·　${c.damage.combo} HIT`
    );
    set(
      'dispatch',
      s.time < r.until
        ? r.notice
        : r.surge > s.time
          ? 'ENERGY SURGE · 회복 강화'
          : r.jammed
            ? 'DISRUPTOR · 인력 범위 감소'
            : d.warnings.length
              ? '증원 접근 × ' + d.warnings.length
              : ''
    );
    const chief = c.enemies.find((e) => e.boss && e.alive);
    el('leader').hidden = !chief;
    if (chief) {
      el('leader').style.setProperty(
        '--stops',
        r.plan.stage.id === 5 ? '25%' : '35%'
      );
      const name = p.name + '　' + chief.hp + ' / ' + chief.spec.hp;
      const header = el('leader').firstElementChild!;
      if (header.textContent !== name) header.textContent = name;
      el('leader').lastElementChild!.setAttribute(
        'style',
        'width:' + (chief.hp / chief.spec.hp) * 100 + '%'
      );
    }
    const panel = el('brief');
    panel.hidden = r.active || r.paused || r.selecting;
    el('skip').hidden = state !== 'INTERMISSION';
    if (!panel.hidden) {
      let title = p.name,
        head = 'WAVE ' + number + '　/　' + seconds,
        sub = missions[p.mission] + ' · ' + goal(r);
      if (state === 'BOSS_PREPARE') head = 'BOSS INCOMING　/　' + seconds;
      if (state === 'STAGE_INTRO') {
        head = 'STAGE 0' + p.stage.id;
        title = p.stage.name;
        sub = p.stage.hint + ' · WAVE ' + p.n + '–' + (p.n + 4);
      }
      if (state === 'WAVE_CLEAR' || state === 'INTERMISSION') {
        const next = r.next;
        head =
          state === 'WAVE_CLEAR'
            ? 'WAVE CLEAR'
            : '정비 ' + seconds + '초　/　WAVE ' + next.n + ' · ' + next.name;
        title =
          state === 'WAVE_CLEAR'
            ? '+' + r.reward.toLocaleString() + ' PTS'
            : missions[next.mission] +
              ' · ' +
              [...new Set(next.roster.map((o) => units[o.kind].name))].join(
                ' '
              );
        sub =
          '장갑 +' +
          Math.round(r.session.field.mods.hp * 0.15) +
          ' · 에너지 +25 · 열 −35　 /　' +
          (r.supplied ? '보급 +' + r.supplied : '보급 없음') +
          (r.bonus ? ' · 미션 달성' : '');
      }
      if (state === 'STAGE_CLEAR') {
        const a = r.stageStart;
        head =
          'STAGE COMPLETE　 /　' +
          clock(s.time - a.time) +
          '　 /　+' +
          (r.score - a.score) +
          ' PTS';
        title =
          p.n === 25 && r.settings.mode === 'campaign'
            ? 'THE CORE 확보'
            : '다음 구역　' + r.next.stage.name + ' · ' + r.next.stage.hint;
        sub = `처치 ${s.kills - a.kills} · 피격량 ${s.taken - a.taken} · 콤보 ${c.damage.peak} · 파괴율 ${r.session.environment!.percent.toFixed(0)}% · 재활용 ${(s.mass - a.mass).toFixed(0)}kg`;
      }
      if (state === 'STAGE_CLEAR' && r.settings.challenge) {
        head = 'BOSS DEFEATED';
        title = p.name;
        sub = '훈련 완료';
      } else if (
        state === 'STAGE_CLEAR' &&
        p.n === 25 &&
        r.settings.mode === 'campaign'
      ) {
        head = 'MAGNET OVERLORD DEFEATED　 /　 SYSTEM CONTROL RESTORED';
        title = 'MASTER OF MAGNETISM';
        sub = 'THE ARENA IS YOUR WEAPON';
      }
      panel.children[0].textContent = head;
      panel.children[1].textContent = title;
      panel.children[2].textContent = sub;
    }
    if (this.qa || r.settings.test) {
      el('run-debug').hidden = false;
      set(
        'run-debug',
        state +
          ' · ' +
          d.intensity +
          ' · ' +
          missions[p.mission] +
          ' · LIVE ' +
          c.living +
          ' / QUEUE ' +
          d.queue.length +
          ' / WARN ' +
          d.warnings.length +
          ' / RECOVER ' +
          d.rescues
      );
    }
  }
}

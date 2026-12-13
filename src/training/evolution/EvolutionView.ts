import { el } from '../UIManager.ts';
import {
  builds,
  cards,
  combos,
  families,
  focuses,
  lookup,
  ranks,
  rarities,
  type Card,
  type Id,
  type Choice,
} from './Database.ts';
import { Evolution } from './Evolution.ts';
import { apply, calculate, type Modifiers } from './Registry.ts';
import type { SurvivalRun } from '../progression/SurvivalRun.ts';
import type { TrainingSession } from '../TrainingSession.ts';
import type { AudioManager } from '../AudioManager.ts';
import { Records } from '../progression/Records.ts';
import { plans } from '../titan/AssemblyConfig.ts';

export function value(m: Modifiers, id: Id) {
  const v = m[id];
  if (
    [
      'giant',
      'infinite',
      'dominion',
      'lightning',
      'awakening',
      'apocalypse',
      'fortress',
    ].includes(id)
  )
    return v ? '진화' : '기본';
  const unit: Partial<Record<Id, string>> = {
    capacity: 'kg',
    sovereign: 'kg',
    range: 'm',
    grapple: 'm',
    perfect: '초',
    charge: '초',
    form: '초',
    slots: '개',
    hp: ' HP',
    energy: ' EN',
    emergency: ' HP',
    dash: '회',
    depth: '단계',
    regen: '/s',
  };
  return unit[id]
    ? Number(v.toFixed(3)) + unit[id]!
    : Number((v * 100).toFixed(1)) + '%';
}
function tag(c: Card) {
  return (
    '<small>' +
    ['◇', '◆', '✦', '♛'][c.tier] +
    ' ' +
    rarities[c.tier] +
    '　/　' +
    families[c.family] +
    '</small>'
  );
}
function details(c: Card) {
  return (
    c.description +
    (c.id === 'awakening'
      ? ' · 망치 후속파, 철구 비산, 검·주먹 3연격, 가속포 첫 충돌, 골렘 3타, 회오리 종료 방출, 장갑 착지 강화'
      : '')
  );
}
export function codex() {
  const m = new Records().meta;
  document.body.className = 'training';
  document.body.innerHTML = `<main id="game" class="briefing"><section id="codex"><a href="?">← 메인 메뉴</a>
 <h1>MAGNET EVOLUTION</h1><p>획득 ${m.found.length} / 48　·　시너지 ${m.links.length} / 12　·　전설 누적 ${m.legend}　·　${m.plays}회 플레이<br>골렘 처치 ${m.golem} / 100　·　완벽 방어 ${m.perfect} / 50　·　구조물 ${m.destroyed} / 100　·　최고 연쇄 ${m.chain} / 6<br>업적　${m.achievements.join(' · ') || '아직 없음'}</p>
 ${families
   .map(
     (
       name,
       i
     ) => `<details ${i ? '' : 'open'}><summary>${name}　 /　 ${builds[i]}　 ·　 최고 투자 ${m.family[i]}</summary>
 <div class="library">${cards
   .filter((c) => c.family === i)
   .map(
     (c) =>
       `<article class="tier${c.tier}">${tag(c)}<h3>${c.icon} ${c.name}</h3>${details(c)}<p>최대 LV.${c.max}　·　${m.found.includes(c.id) ? '획득함' : c.unlock && !m.unlocked.includes(c.id) ? '잠김' : '해금됨'}<br>${[c.requires, c.unlock, ...c.links.map((l) => l.id)].filter(Boolean).join(' · ')}</p></article>`
   )
   .join('')}</div></details>`
   )
   .join('')}
 <h2>SYNERGY</h2>${combos.map((c) => `<p>${m.links.includes(c.id) ? '◆' : '◇'} ${c.id}　·　${c.needs.map((id) => lookup[id].name).join(' + ')}<br>${c.effect}</p>`).join('')}
 </section></main>`;
}
export function buildInfo(g: Evolution, r?: SurvivalRun) {
  const m = g.mods,
    t = r?.stats;
  const counts = families.map((_, i) =>
    cards.reduce((n, c) => n + (c.family === i ? m.l[c.id] : 0), 0)
  );
  const usage = t
    ? [
        t.attacks.reduce((n, v) => n + v, 0),
        t.bursts + t.chain,
        t.blocks,
        t.moves,
        t.weapons.reduce((n, v, i) => n + (i === 5 ? 0 : v), 0),
        t.weapons[5],
        t.taken / 30,
        t.structures,
      ]
    : counts.map(() => 0);
  const scores = counts.map((n, i) =>
    n ? 2 * n + Math.min(4, Math.log2(1 + usage[i])) : 0
  );
  const dominant = scores.indexOf(Math.max(...scores));
  return { name: g.count ? builds[dominant] : '미선택', counts };
}
export function summary(g: Evolution, r?: SurvivalRun) {
  const { name, counts } = buildInfo(g, r),
    m = g.mods,
    t = r?.stats;
  return `<h3>BUILD　 /　 ${name}　 ·　 ${g.count}회</h3>
 <p>최다 투자　${g.count ? families[counts.indexOf(Math.max(...counts))] : '없음'}<br>시너지　${m.links.map((l) => l.id).join(' · ') || '없음'}<br>진화　${
   cards
     .filter((c) => c.tier === 3 && m.l[c.id])
     .map((c) => c.name)
     .join(' · ') || '없음'
 }</p>
 <div class="growth-stats">HP ${m.hp}　EN ${m.energy}　회복 ${m.regen.toFixed(1)}/s　질량 ${m.capacity.toFixed(0)}kg　제어 ${m.slots}개<br>방패 유지비 ${value(m, 'upkeep')}　폭발 ${value(m, 'burst')}　거대 무기 ${value(m, 'titan')}　골렘 ${value(m, 'golem')}</div>
 ${families
   .map((f, i) =>
     counts[i]
       ? `<p><b>${f}　${ranks[m.focus[i]]} ${m.focus[i] ? focuses[i] + ' +' + 4 * m.focus[i] + '%' : ''}</b><br>${cards
           .filter((c) => c.family === i && m.l[c.id])
           .map((c) => c.name + ' LV.' + m.l[c.id])
           .join(' · ')}</p>`
       : ''
   )
   .join('')}
 ${t && r?.over ? '<p>거대 무기별 피해　' + plans.map((p, i) => p.name + ' ' + t.weaponDamage[i]).join(' · ') + '<br>골렘 처치 ' + t.golemKills + ' · 방어 ' + t.blocks + ' · 방패 피해 ' + t.shieldDamage + ' · 반격 피해 ' + t.counterDamage + ' · 환경 파괴 ' + t.structures + '</p>' : ''}`;
}
function card(id: Choice, g: Evolution, index: number) {
  if (id === 'points' || id === 'restore')
    return `<button class="pick tier0"><small>일회성 보급</small><h2>${id === 'points' ? '점수 +1,000' : '체력 +30'}</h2></button>`;
  const c = lookup[id],
    level = g.mods.l[id];
  const next = calculate({ ...g.levels, [id]: level + 1 });
  const linked = c.links.filter(
    (l) => next.links.includes(l) && !g.mods.links.includes(l)
  );
  const label = linked.length
    ? '시너지 발동 · ' + linked.map((l) => l.id).join(' / ')
    : c.tier === 3
      ? c.requires
      : c.links.length
        ? '연계 · ' + c.links.map((l) => l.id).join(' / ')
        : c.trigger;
  return `<button class="pick tier${c.tier}">${tag(c)}<span class="glyph">${c.icon}<kbd>${index + 1}</kbd></span><h2>${c.name}</h2><b>LV.${level} → LV.${level + 1}</b><p>${details(c)}</p>
 <strong>${value(g.mods, id)}　→　${value(next, id)}</strong><footer>${label}</footer></button>`;
}
import { action } from '../command/Language.ts';
export class EvolutionView {
  practice = new Evolution();
  info = false;
  revision = -1;
  lock = 0;
  audio: AudioManager;
  read: () => TrainingSession;
  active: () => boolean;
  clear: () => void;
  constructor(
    read: () => TrainingSession,
    audio: AudioManager,
    active: () => boolean,
    clear: () => void
  ) {
    this.read = read;
    this.audio = audio;
    this.active = active;
    this.clear = clear;
    el('game').insertAdjacentHTML(
      'beforeend',
      '<section id="evolve" hidden></section><section id="loadout" hidden></section>'
    );
    el('pause').insertAdjacentHTML(
      'beforebegin',
      '<button id="build-info" class="chip">성장 <kbd>I</kbd></button>'
    );
    el('build-info').onclick = () => this.toggle();
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const r = read().run;
        if (document.querySelector('dialog[open]')) return;
        if (r?.selecting || this.info) {
          if (e.code === 'Tab' || e.code === 'Enter') return;
          e.stopImmediatePropagation();
          e.preventDefault();
          if (e.repeat) return;
          if (this.info && (action(e.code) === 'KeyI' || e.code === 'Escape'))
            this.toggle();
          else if (r?.selecting && /^Digit[123]$/.test(e.code))
            el('evolve')
              .querySelectorAll<HTMLButtonElement>('.pick')
              [Number(e.code.slice(-1)) - 1]?.click();
        } else if (action(e.code) === 'KeyI' && !e.repeat) this.toggle();
      },
      true
    );
  }
  toggle() {
    const s = this.read();
    if (!this.active() || s.run?.selecting || s.run?.over || s.combat?.result)
      return;
    this.info = !this.info;
    this.clear();
    el('loadout').hidden = !this.info;
    if (!this.info) {
      s.run?.pause(false);
      el('arena').focus();
      return;
    }
    s.run?.pause(true);
    this.describe();
  }
  describe() {
    const s = this.read(),
      g = s.run?.growth ?? this.practice;
    const practice =
      !s.run ||
      (!!s.run.settings.test &&
        !s.run.settings.officialBoss &&
        !s.run.settings.lesson);
    el('loadout').innerHTML =
      `<section class="run-card"><button class="chip" id="close-build">닫기　I / Esc</button>
 ${summary(g, s.run)}
 ${practice ? `<p>훈련용 직접 적용 · 기록 제외</p><div class="manual">${cards.map((c) => `<button class="chip tier${c.tier}" data-id="${c.id}" ${g.mods.l[c.id] >= c.max ? 'disabled' : ''}>${c.name}　+${g.mods.l[c.id]}</button>`).join('')}</div>` : ''}</section>`;
    el('close-build').onclick = () => this.toggle();
    for (const b of el('loadout').querySelectorAll<HTMLButtonElement>(
      '[data-id]'
    ))
      b.onclick = () => {
        const scroll = el('loadout').scrollTop;
        if (g.grant(b.dataset.id as Id)) {
          apply(s, g.mods);
          this.audio.signal('common');
          this.describe();
          el('loadout').scrollTop = scroll;
        }
      };
  }
  draw() {
    const r = this.read().run,
      node = el('evolve');
    if (!r?.selecting) {
      if (!node.hidden) {
        node.hidden = true;
        this.revision = -1;
      }
      return;
    }
    const g = r.growth,
      rev = g.revision;
    if (this.revision === rev) return;
    this.revision = rev;
    node.hidden = false;
    this.clear();
    const high = Math.max(
      ...g.offers.map((id) =>
        id === 'restore' || id === 'points' ? 0 : lookup[id].tier
      )
    );
    this.audio.signal(['choice', 'rare', 'epic', 'legend'][high]);
    node.innerHTML = `<section><small>WAVE ${g.wave} CLEAR　 /　 +${r.reward.toLocaleString()} PTS</small><h1>MAGNET EVOLUTION</h1><p>이번 전투에 사용할 강화를 하나 선택하세요.　 ·　 시간 정지</p>
 <div class="choices">${g.offers.map((id, i) => card(id, g, i)).join('')}</div>
 <button id="reroll" class="chip" ${!g.tokens || !g.pool().some((c) => !g.offers.includes(c.id)) ? 'disabled' : ''}>⟳　다시 뽑기　${g.tokens} / 3</button><span>　${g.repeated ? '후보 부족으로 일부 카드 재등장' : '숫자키 1–3 또는 클릭'}</span></section>`;
    el('reroll').onclick = () => {
      if (performance.now() < this.lock || !g.reroll(rev)) return;
      this.lock = performance.now() + 360;
      this.audio.signal('reroll');
      this.draw();
    };
    node.querySelectorAll<HTMLButtonElement>('.pick').forEach((b, i) => {
      const id = g.offers[i];
      b.onclick = () => {
        if (r.choose(id, rev)) {
          this.clear();
          node.hidden = true;
          this.revision = -1;
          el('arena').focus();
        }
      };
    });
  }
}

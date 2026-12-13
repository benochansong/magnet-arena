import { tr, link, img, keyName, prefs, english } from './Language.ts';
import { Profile, awards } from './Profile.ts';
import { Records } from '../progression/Records.ts';
import { grades } from '../progression/Stats.ts';
import { levels, traits, type Level } from '../progression/Campaign.ts';
import { clock } from '../progression/Setup.ts';
import { plans, tuning } from '../titan/AssemblyConfig.ts';
import { units } from '../combat/EnemyConfig.ts';
import { bosses, hp, device, patterns, phases } from '../boss/Patterns.ts';
import { names, hints, quotas } from '../world/Worlds.ts';
import { catalog, attacks } from '../GameConfig.ts';
import {
  cards,
  combos,
  lookup,
  families,
  rarities,
} from '../evolution/Database.ts';
import { value } from '../evolution/EvolutionView.ts';
import { calculate } from '../evolution/Registry.ts';
import { el } from '../UIManager.ts';
const local = (s: string) => tr(s, english(s));
const tile = (
  name: string,
  info: string,
  body: string,
  picture = '',
  to = '',
  style = ''
) =>
  `<article class="tile ${style}">${picture ? `<img loading="lazy" src="${img(picture)}" alt="${name}">` : ''}<small>${info}</small><h3>${name}</h3><p>${body}</p>${to ? `<a href="${link(to)}">${to.startsWith('boss') ? tr('도전', 'Challenge') : tr('연습', 'Practice')} ↗</a>` : ''}</article>`;
const options = (items: readonly string[]) =>
  items.map((v, i) => `<option value="${i}">${v}</option>`).join('');
const tabs = (items: string[]) =>
  '<nav class="tabs">' +
  items.map((s, i) => `<button data-topic="${i}">${s}</button>`).join('') +
  '</nav>';
const nice = (v: number) =>
  v.toLocaleString(undefined, { maximumFractionDigits: 1 });
const tags = [
  'UPGRADES',
  'TITAN',
  'UNITS',
  'ELITE',
  'BOSSES',
  'WORLD',
  'METAL',
  'ABILITIES',
  'SYNERGY',
  'LEGENDARY',
];
export function catalogPage(mode: string, page: HTMLElement, p: Profile) {
  const rec = new Records(),
    m = rec.meta,
    stats = mode === 'records';
  if (mode === 'awards') {
    const totals = p.totals(rec);
    page.innerHTML = `<p>${tr('달성', 'Unlocked')}　${p.done.length} / 24</p><section class="tiles">${awards
      .map(([id, k, n, ko, en]) => {
        const ok = p.done.includes(id),
          v = ok ? n : Math.min(n, totals[k] || 0);
        return tile(
          id,
          ok
            ? '★　' + tr('달성', 'Earned')
            : '◇　' + tr('진행 중', 'In progress'),
          tr(ko, en) +
            ' · ' +
            nice(v) +
            ' / ' +
            n +
            '<progress max="' +
            n +
            '" value="' +
            v +
            '"></progress>',
          '',
          '',
          ok ? 'tier3' : ''
        );
      })
      .join('')}</section>`;
    return;
  }
  page.innerHTML =
    tabs(stats ? ['CAMPAIGN', 'ENDLESS', 'BOSS', 'BUILD', 'LIFETIME'] : tags) +
    (stats
      ? `<p>${tr('이 브라우저의 정식 플레이 기록 · 신규 통계는 14단계부터 누적', 'Local ranked runs · New counters start with phase 14')}</p>`
      : `<div class="filters"><input id="search" type="search" placeholder="${tr('이름 검색', 'Find by name')}"><select id="family"><option value="-1">ALL</option>${options(families)}</select><select id="tier"><option value="-1">RARITY</option>${options(rarities)}</select><select id="seen"><option value="-1">STATUS</option>${options(['FOUND', 'UNKNOWN', 'UNLOCKED', 'LOCKED'])}</select><select id="weight"><option value="-1">MASS</option>${options(['< 5 kg', '5–19 kg', '20+ kg'])}</select></div>`) +
    '<section class="tiles library" id="results"></section>';
  let topic = 0;
  function records() {
    const ls = Object.keys(levels) as Level[];
    if (topic < 2)
      return (
        ls
          .map((l) => {
            const b = rec.best(topic ? 'endless' : 'campaign', l);
            return tile(
              l.toUpperCase(),
              b.plays + ' RUNS · W' + b.wave,
              nice(b.score) +
                ' PT　 /　 ' +
                b.combo +
                ' COMBO　 /　 ' +
                b.chain +
                ' CHAIN<br>' +
                (topic
                  ? clock(p.get('end' + l)) +
                    '<br>' +
                    names
                      .map(
                        (s, i) =>
                          s + ' · W' + rec.best('endless', l, i + 1).wave
                      )
                      .join('<br>')
                  : (b.cleared ? '✓ ' + clock(b.fastest) : '—') +
                    ' · ' +
                    (grades[grades.length - p.get('rating' + l)]?.[1] ?? '—'))
            );
          })
          .join('') +
        (topic
          ? ''
          : tile(
              'BOSS',
              'ALL',
              bosses.map((s, i) => s + ' · ' + p.get('boss' + i)).join('<br>')
            ))
      );
    if (topic === 2)
      return bosses
        .map((s, i) =>
          tile(
            s,
            'WIN　 /　 PT　 /　 TIME　 /　 MIN DMG',
            ls
              .map((l) => {
                const k = 'duel' + i + l;
                return (
                  l.toUpperCase() +
                  '　' +
                  p.get(k) +
                  ' / ' +
                  p.get(k + 'points') +
                  ' / ' +
                  clock(p.get(k + 'time')) +
                  ' / ' +
                  nice(p.get(k + 'taken'))
                );
              })
              .join('<br>'),
            'boss' + i
          )
        )
        .join('');
    if (topic === 3) {
      const sort = (items: [string, number][]) =>
        items
          .sort((a, b) => b[1] - a[1])
          .map(([key, v]) => key + '　' + nice(v))
          .join('<br>');
      return (
        tile(
          'FAMILY',
          'PICKS',
          sort(
            families.map((s, i) => [
              s,
              cards.reduce(
                (v, c) => (c.family === i ? v + p.get('pick' + c.id) : v),
                0
              ),
            ])
          )
        ) +
        tile(
          'TITAN',
          'SECONDS',
          sort(plans.map((w, i) => [w.name, m.usage[i]]))
        ) +
        tile('SYNERGY', m.links.length + ' / 12', m.links.join('<br>') || '—') +
        tile(
          'LEGENDARY',
          String(m.legend),
          cards
            .filter((c) => c.tier === 3 && m.found.includes(c.id))
            .map((c) => c.name)
            .join('<br>') || '—'
        ) +
        tile(
          'UPGRADES',
          'TOP 10',
          sort(
            cards
              .map((c) => [c.name, p.get('pick' + c.id)] as [string, number])
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
          )
        )
      );
    }
    return Object.entries({
      RUNS: m.plays,
      TIME: clock(p.get('time')),
      KILLS: p.get('kills'),
      BOSSES: p.get('bosses'),
      PERFECT: m.perfect,
      DEMOLITION: m.destroyed,
      SALVAGE: nice(p.get('reuse')) + ' kg',
      ASSEMBLY: p.get('assemblies'),
    })
      .map(([k, v]) => tile(String(v), k, ''))
      .join('');
  }
  function draw() {
    for (const b of page.querySelectorAll<HTMLButtonElement>('[data-topic]'))
      b.setAttribute('aria-pressed', String(Number(b.dataset.topic) === topic));
    const out = el('results');
    if (stats) {
      out.innerHTML = records();
      return;
    }
    const filter = (id: string, active: boolean) => {
      const s = el<HTMLSelectElement>(id);
      s.hidden = !active;
      return active ? Number(s.value) : -1;
    };
    const upgrade = topic === 0 || topic === 9,
      f = filter('family', upgrade),
      t = filter('tier', topic === 0),
      d = filter('seen', upgrade),
      w = filter('weight', topic === 6 || topic === 1);
    const find = el<HTMLInputElement>('search').value.trim().toLowerCase();
    const match = (s: string) => s.toLowerCase().includes(find);
    const mass = (m: number) => w === -1 || (m < 5 ? 0 : m < 20 ? 1 : 2) === w;
    let html = '';
    if (upgrade)
      html = cards
        .map((c) => {
          const found = m.found.includes(c.id),
            open = !c.unlock || m.unlocked.includes(c.id);
          if (
            (topic === 9 && c.tier !== 3) ||
            (f >= 0 && f !== c.family) ||
            (t >= 0 && t !== c.tier) ||
            (d >= 0 && ![found, !found, open, !open][d]) ||
            !match(c.name + ' ' + c.description)
          )
            return '';
          return tile(
            c.name,
            rarities[c.tier] + '　 /　 ' + families[c.family],
            local(c.description) +
              '<br>' +
              Array.from(
                { length: c.max },
                (_, i) =>
                  'Lv.' +
                  (i + 1) +
                  ' ' +
                  local(value(calculate({ [c.id]: i + 1 }), c.id))
              ).join(' → ') +
              '<br>' +
              (found ? '✓ FOUND' : '◇ UNKNOWN') +
              '　' +
              (open ? 'UNLOCKED' : 'LOCKED') +
              '<br>' +
              local(c.requires + ' ' + (c.unlock ?? '')) +
              '<br>' +
              c.links.map((a) => a.id).join(' · '),
            '',
            '',
            'tier' + c.tier
          );
        })
        .join('');
    if (topic === 1)
      html = plans
        .map((a, i) => {
          const family = i === 5 ? 5 : 4;
          return !match(a.name) || !mass(a.mass)
            ? ''
            : tile(
                a.icon + ' ' + a.name,
                a.mass + ' kg · ×' + a.count + ' · ' + a.cost + ' EN',
                tr(
                  [
                    '강타로 밀집 적 제압 · 짧은 사거리',
                    '철구 돌진 · 벽 주의',
                    '연속 참격 · 근접 노출',
                    '직선 주먹 · 측면 주의',
                    '관통 사격 · 조준 필요',
                    '자율 전투 · 유지비 주의',
                    '범위 흡입 · 에너지 관리',
                    '장갑 근접전 · 공간 필요',
                  ][i],
                  [
                    'Slam clusters at close range',
                    'Roll through groups, avoid walls',
                    'Slash in melee, avoid exposure',
                    'Punch forward, guard flanks',
                    'Line up piercing shots',
                    'Direct an ally, budget energy',
                    'Draw in crowds, watch energy',
                    'Armored melee needs room',
                  ][i]
                ) +
                  `<br>${keyName('KeyR')}　${a.build}s · CD ${a.cd}s · ${a.life}s · −${a.drain} EN/s<br>${i === 5 ? tr('우클릭으로 목표 지정', 'RMB to direct') : i === 6 ? tr('소용돌이 조종', 'Direct vortex') : tr('우클릭 충전', 'Hold RMB') + ' ' + tuning.charge + 's' + (i === 4 ? ' MAX' : '')}<br>DMG ${a.damage} · ${a.range}m · ${a.attack} EN<br>${families[family]} · ${local(cards[family * 6 + 5].description)}<br>${combos
                    .filter((x) =>
                      x.needs.some((n) => lookup[n].family === family)
                    )
                    .map((x) => x.id)
                    .join(
                      ' / '
                    )}<br>${m.usage[i]} s · ${nice(m.damage[i])} DMG`,
                'weapon' + i,
                'practice&blue=' + i
              );
        })
        .join('');
    if (topic === 2)
      html = Object.entries(units)
        .map(([id, u], i) => {
          const name = [
            'SCOUT',
            'STRIKER',
            'GUNNER',
            'SHIELD GUARD',
            'HEAVY TITAN',
            'SWARM DRONE',
          ][i];
          return !match(name + u.name)
            ? ''
            : tile(
                name,
                u.hp +
                  ' HP　 /　 ' +
                  u.mass +
                  'kg　 /　 ' +
                  u.resistance * 100 +
                  '% RES',
                tr(
                  [
                    '근접 추격 · 단발 견제',
                    '돌진 경고에 측면 회피',
                    '원거리 탄환 · 방어막 사용',
                    '전면 방패 · 뒤를 노리세요',
                    '중장갑 · 중량탄으로 파괴',
                    '공중 군집 · 산탄 추천',
                  ][i],
                  [
                    'Kite melee pursuit',
                    'Dodge charges sideways',
                    'Block ranged fire',
                    'Flank the shield',
                    'Break armor with heavy shots',
                    'Scatter against flying swarms',
                  ][i]
                ) +
                  `<br>DMG ${u.damage}　 /　 ${u.range}m　 /　 ${u.speed}m/s<br>${u.parts} PARTS　 /　 ${p.get(id)} KILLS`,
                'unit' + i,
                'practice&unit=' + i
              );
        })
        .join('');
    if (topic === 3)
      html = traits
        .map((v, i) =>
          match(v)
            ? tile(
                v,
                'ELITE',
                tr(
                  [
                    '고출력 · 거리 유지',
                    '장갑 강화 · 중량탄',
                    '고속 · 범위 공격',
                    '자력 저항 · 직접 충돌',
                    '사망 폭발 · 이탈',
                    '재생 · 집중 공격',
                    '지휘 · 우선 처치',
                    '인력 범위 감소 · 접근',
                  ][i],
                  [
                    'Power surge · keep distance',
                    'Armor · heavy impacts',
                    'Speed · area attack',
                    'Resistance · impact',
                    'Death blast · evade',
                    'Healing · focus fire',
                    'Support · prioritize',
                    'Shorter pull · close in',
                  ][i]
                )
              )
            : ''
        )
        .join('');
    if (topic === 4)
      html = bosses
        .map((s, i) =>
          !match(s)
            ? ''
            : tile(
                s,
                names[i] + '　 /　 ' + hp[i] + ' HP',
                `252 kg　 /　 95% RES　 /　 ${p.get('boss' + i)} KILLS<br>${tr('부품 파괴 후 코어 공격', 'Break parts, then strike the core')} · ${local(device[i])}<br>${phases[i].map((name, j) => (j > 0 && !prefs.spoilers && !p.get('boss' + i) ? '◇　???' : name + ' · ' + patterns[i][j].map((x) => x.name).join(' / '))).join('<br>')}`,
                'boss' + i,
                'boss&pick=' + i
              )
        )
        .join('');
    if (topic === 5)
      html = names
        .map((s, i) =>
          !match(s)
            ? ''
            : tile(
                s,
                'W' + (5 * i + 1) + '–' + (5 * i + 5),
                local(hints[i]) +
                  '<br>S/M/L ' +
                  quotas[i].join(' / ') +
                  '<br>' +
                  bosses[i],
                'world' + i,
                'practice&map=' + i
              )
        )
        .join('');
    if (topic === 6)
      html = catalog
        .map((a) =>
          match(a.name) && mass(a.mass)
            ? tile(
                local(a.name),
                a.mass + ' kg',
                'DMG ×' + a.damage + '　 /　 SPIN ' + a.spin
              )
            : ''
        )
        .join('');
    if (topic === 7)
      html =
        attacks
          .map((a, i) =>
            match(local(a.name))
              ? tile(
                  a.icon + ' ' + local(a.name),
                  keyName('Digit' + (i + 1)),
                  a.cost + ' EN　 /　 ' + a.cd + 's　 /　 +' + a.heat + ' HEAT',
                  '',
                  'lesson&n=4'
                )
              : ''
          )
          .join('') +
        [
          '◎ MOVE',
          '⊕ PULL',
          '➤ REPEL',
          '⤴ MOBILITY',
          '⬡ SHIELD',
          '✳ BURST',
          '▥ SALVAGE',
          '⚒ TITAN',
          '◈ COMMAND',
          '✧ EVOLUTION',
        ]
          .map((s, i) =>
            match(s)
              ? tile(
                  s,
                  [
                    'WASD',
                    'LMB',
                    'RMB',
                    'Shift Space C',
                    'E V',
                    'Q B',
                    'G',
                    'T R',
                    'T R',
                    'I',
                  ][i]
                    .split(' ')
                    .map((v) =>
                      v.length === 1
                        ? keyName('Key' + v)
                        : v === 'Shift'
                          ? keyName('ShiftLeft')
                          : v === 'Space'
                            ? keyName('Space')
                            : v
                    )
                    .join(' · '),
                  '',
                  '',
                  'lesson&n=' + [1, 2, 3, 5, 6, 7, 8, 9, 10, 11][i]
                )
              : ''
          )
          .join('');
    if (topic === 8)
      html = combos
        .map((c) =>
          match(c.id)
            ? tile(
                c.id,
                m.links.includes(c.id) ? '✓ FOUND' : '◇ UNKNOWN',
                c.needs.map((n) => lookup[n].name).join(' + ') +
                  '<br>' +
                  local(c.effect)
              )
            : ''
        )
        .join('');
    out.innerHTML = html || tr('검색 결과 없음', 'No results');
  }
  for (const b of page.querySelectorAll<HTMLButtonElement>('[data-topic]'))
    b.onclick = () => {
      topic = Number(b.dataset.topic);
      if (!stats) el<HTMLInputElement>('search').value = '';
      draw();
    };
  page.oninput = draw;
  draw();
}

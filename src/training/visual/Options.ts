import { groups, type AudioManager } from '../AudioManager.ts';
import type { Pipeline } from './Pipeline.ts';
import type { Flux } from './Flux.ts';
import type { BurstView } from '../burst/BurstView.ts';
import type { CombatView } from '../combat/CombatView.ts';
const key = 'magnet-arena:visual';
const sliders = [
  'bloom',
  'particles',
  'resolution',
  'stop-strength',
  ...groups,
];
const labels = [
  'Bloom',
  '파티클 밀도',
  '해상도',
  '타격 정지 강도',
  '배경음악',
  '환경음',
  '플레이어',
  '적군',
  '충돌',
  '시설',
  '보스',
  '인터페이스',
];
const select = (id: string, title: string) =>
  '<label>' +
  title +
  '<select id="' +
  id +
  '">' +
  ['LOW', 'MEDIUM', 'HIGH', 'ULTRA']
    .map((v, i) => '<option value="' + i + '">' + v + '</option>')
    .join('') +
  '</select></label>';
const check = (id: string, title: string, on = true) =>
  '<label><input id="' +
  id +
  '" type="checkbox" ' +
  (on ? 'checked' : '') +
  '>' +
  title +
  '</label>';
const get = (id: string) => document.getElementById(id) as HTMLInputElement;
const presets = [
  [0, 35, 78, 0],
  [37, 65, 93, 1],
  [65, 100, 100, 2],
  [85, 130, 100, 3],
];
export function settingsPanel(audio: AudioManager) {
  return (
    '<details class="tune"><summary>그래픽 · 접근성</summary>' +
    select('quality', '그래픽 품질') +
    select('shadows', '그림자') +
    check('reduced', '동작 줄이기', false) +
    check('slow-motion', '슬로 모션') +
    check('damage-numbers', '피해량 숫자') +
    sliders
      .map(
        (v, i) =>
          (i === 4
            ? '</details><details class="tune"><summary>음향 믹서</summary>'
            : '') +
          '<label>' +
          labels[i] +
          '<input type="range" min="' +
          (i === 2 ? 55 : 0) +
          '" max="' +
          (i === 1 ? 130 : i === 2 ? 125 : 100) +
          '" value="' +
          (i < 4
            ? [65, 100, 100, 100][i]
            : Math.round(audio.levels[groups[i - 4]] * 100)) +
          '" id="' +
          v +
          '"></label>'
      )
      .join('') +
    '</details>'
  );
}
export function options(
  audio: AudioManager,
  pipe?: Pipeline,
  flux?: Flux,
  burst?: BurstView,
  battle?: CombatView
) {
  const pane = get('settings');
  pane
    .querySelector('.actions')!
    .insertAdjacentHTML('beforebegin', settingsPanel(audio));
  get('quality').value = get('shadows').value = '2';
  get('reduced').checked = matchMedia(
    '(prefers-reduced-motion:reduce)'
  ).matches;
  const inputs = [
    ...pane.querySelectorAll<HTMLInputElement>('input[id],select[id]'),
  ].filter((i) => i.type !== 'button');
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    for (const i of inputs) {
      const v = saved?.[i.id];
      if (typeof v === 'boolean' && i.type === 'checkbox') i.checked = v;
      else if (
        typeof v === 'string' &&
        Number.isFinite(+v) &&
        i.type !== 'checkbox' &&
        (i.tagName !== 'SELECT' || /^[0-3]$/.test(v))
      )
        i.value = v;
    }
  } catch {}
  function refresh(id: string) {
    if (id === 'quality') {
      const [b, p, r, h] = presets[+get(id).value];
      for (const [k, v] of Object.entries({
        bloom: b,
        particles: p,
        resolution: r,
        shadows: h,
      }))
        get(k).value = String(v);
    }
    if (id === 'reduced' || (!id && get('reduced').checked))
      for (const k of [
        'zoom',
        'speedfx',
        'shake',
        'flash',
        'impact-time',
        'slow-motion',
        'burst-fx',
        'guard-fx',
      ])
        if (get(k)) get(k).checked = !get('reduced').checked;
    if (!id || id === 'reduced')
      for (const i of inputs) if (i.onchange) i.onchange(new Event('change'));
    groups.forEach((g) => (audio.levels[g] = +get(g).value / 100));
    audio.mix();
    audio.volume = +get('volume').value / 100;
    audio.muted = get('muted').checked;
    if (pipe && flux && burst) {
      if (!id || ['quality', 'shadows', 'bloom', 'resolution'].includes(id))
        pipe.quality(
          +get('quality').value,
          +get('shadows').value,
          +get('bloom').value,
          +get('resolution').value
        );
      pipe.reduced = get('reduced').checked || get('flash')?.checked === false;
      burst.impact.motion = get('slow-motion').checked;
      burst.impact.strength = +get('stop-strength').value / 100;
      flux.density = +get('particles').value / 100;
      if (battle) battle.numbers = get('damage-numbers').checked;
    }
    if (id)
      try {
        let data: Record<string, boolean | string> = {};
        try {
          data = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {};
        } catch {}
        for (const i of inputs)
          data[i.id] = i.type === 'checkbox' ? i.checked : i.value;
        localStorage.setItem(key, JSON.stringify(data));
      } catch {}
  }
  refresh('');
  pane.addEventListener('change', (e) =>
    refresh((e.target as HTMLInputElement).id)
  );
}

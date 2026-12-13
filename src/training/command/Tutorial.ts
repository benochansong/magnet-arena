import { structures } from '../Course.ts';
import { Vector3, type Camera } from 'three';
import type { AudioManager } from '../AudioManager.ts';
import type { TrainingSession } from '../TrainingSession.ts';
import { el } from '../UIManager.ts';
import { units, type Kind } from '../combat/EnemyConfig.ts';
import { Records } from '../progression/Records.ts';
import { apply } from '../evolution/Registry.ts';
import { keyLabel, keyName, lab, link, prefs, tr } from './Language.ts';
import { Profile } from './Profile.ts';
export const lessons = [
  ['기본 이동', 'Basic movement'],
  ['자기장 인력', 'Magnet pull'],
  ['자기장 척력', 'Magnet repel'],
  ['고급 자기장 제어', 'Advanced magnetism'],
  ['고속 이동', 'Hyper mobility'],
  ['회전 방어막', 'Iron shield'],
  ['자기장 폭발', 'Magnetic burst'],
  ['환경 파괴', 'Environment destruction'],
  ['무기 조립', 'Titan assembly'],
  ['골렘과 장갑', 'Titan command'],
  ['강화와 시너지', 'Magnet evolution'],
  ['종합 실전', 'Final training'],
];
const goals = [
  [
    'WASD · 표식 3개 통과|WASD · Reach three markers',
    '마우스 · 표식 조준|Mouse · Aim at marker',
    'F · 질주로 도착|F · Sprint to marker',
  ],
  [
    '좌클릭 유지 · 소형 3개 ≤5kg|Hold LMB · 3 light pieces ≤5kg',
    '중형 1개 · 8–25kg|Capture a medium piece · 8–25kg',
    '현재 질량 확인|Review mass',
  ],
  [
    '좌클릭 수집 → 우클릭 · 표적 3기 파괴|LMB pull → RMB destroy 3 targets',
    '25kg 이상 금속으로 중장갑 명중|Hit the heavy target with 25kg+ metal',
  ],
  [
    'G · 정밀 인력으로 조준한 금속 수집|G · Capture aimed metal in Precision',
    ...[
      '단발|Single',
      '연사|Rapid',
      '산탄|Spread',
      '중량 · 우클릭 충전 후 놓기|Heavy · Hold RMB and release',
      '일제 · 2개 이상 동시 발사|Volley · Launch 2+ pieces',
    ].map((s) => s.replace('|', ' 명중|Hit · ')),
  ],
  [
    'Shift · 앵커 3곳 견인|Shift · Grapple three anchors',
    'C · 도약으로 장애물 넘기|C · Vault over an obstacle',
    'Space · 탄환 접근 시 회피|Space · Dodge incoming fire',
    '이동하며 우클릭 발사|Fire RMB while moving',
  ],
  [
    'E · 금속 방어막 전개|E · Deploy a metal shield',
    '탄환 3발 차단 · 좌클릭 보충|Block 3 shots · LMB replenish',
    'E · 피격 직전 전개로 완벽 방어|E · Deploy just before impact',
    '우클릭 · 방어 금속 발사|RMB · Launch shield metal',
  ],
  [
    'Q · 짧게 눌러 일반 폭발|Tap Q for a burst',
    'B · 소용돌이 선택 후 금속에 Q|B · Select vortex, Q near metal',
    '기본 폭발 · Q 최대 충전 후 놓기|Default burst · Hold Q to full, release',
    '밀집 금속에서 연쇄 2단|Trigger a chain of 2 in a cluster',
  ],
  [
    'G 정밀 · 철판 조준 후 좌클릭 유지|G Precision · Hold LMB on a panel',
    '철제 벽 파괴 · 집중 사격|Break a steel wall with impacts',
    '떨어진 금속 잔해 회수|Capture fallen salvage',
    '잔해로 적 명중|Hit a unit using salvage',
  ],
  [
    'R · 망치 조립|R · Assemble hammer',
    '우클릭 · 망치로 중량 표적 파괴|RMB · Destroy a heavy with the hammer',
    'R · 망치 수동 분해|R · Dismantle hammer',
    'T → R · 회수 부품으로 다른 무기 조립|T → R · Reuse parts in another design',
  ],
  [
    'R · 골렘 조립 후 우클릭으로 적 지정 및 타격|R · Build golem, target with RMB and hit',
    'R · 골렘 분해|R · Dismantle golem',
    'T → R · 타이탄 장갑 변신|T → R · Equip Titan armor',
    '장갑 공격으로 표적 파괴|Defeat a target with armor',
  ],
  [
    '첫 웨이브 클리어|Clear the first wave',
    '강화 수치 비교 후 LAUNCH 선택|Compare values, choose LAUNCH',
    'I · 시너지 확인|I · Inspect the active synergy',
  ],
  [
    '다른 종류의 적 처치|Defeat different unit types',
    '시험 부대 전멸|Clear the training squad',
  ],
];
const tips = [
  '표식 중심을 통과하세요. 카메라가 자동으로 따라옵니다.|Cross each marker. Camera follows automatically.',
  '질량과 에너지 한도를 확인하세요. 우클릭으로 자리를 비우세요.|Check capacity and energy. RMB frees slots.',
  '가까이 접근하고 적의 중심을 조준하세요.|Move close and aim at the center.',
  '각 모드로 실제 명중해야 합니다. 중량은 우클릭을 놓으면 발사합니다.|Connect in every mode. Release RMB for heavy.',
  '앵커 위에 마우스를 놓고 견인하세요. 낮은 장벽 가까이에서 도약하세요.|Point at an anchor. Vault close to a low barrier.',
  'V · 형태 변경. 경고가 끝날 때 E로 전개하세요.|V changes formation. Deploy as the warning ends.',
  'B로 기본 모드 복귀 · Q 1.6초 유지. 과열 시 쉬세요.|Cycle back with B. Hold Q for 1.6s. Rest if hot.',
  '벽의 같은 부분을 반복 타격하세요. 위험 표식에서 이탈하세요.|Hit the same section repeatedly. Leave hazard zones.',
  '분해 직후 다시 조립하세요. 부품이 부족하면 주변에서 보충하세요.|Reassemble after dismantling. Pull nearby metal to refill.',
  '유지 에너지와 공간을 확보하세요. T를 길게 눌러 설계도 선택.|Keep space and energy free. Hold T to select a design.',
  'CAPACITY + LAUNCH · 희귀도와 전설 선행 조건은 도감에서 확인하세요.|CAPACITY + LAUNCH · See Database for rarity and legendary requirements.',
  '자기장 이동과 벽 파괴를 활용하세요. 기본 공격만으로도 통과할 수 있습니다.|Try mobility and salvage. Basic attacks suffice.',
];
const phrase = (s: string) => {
  const [k, e] = s.split('|');
  return keyLabel(tr(k, e)).replace(
    'WASD',
    ['W', 'A', 'S', 'D'].map((a) => keyName('Key' + a)).join('')
  );
};
const gates = [
  [4, 3],
  [4, 7],
  [-2, 7],
  [0, -1],
  [0, 4],
];
export class Tutorial {
  n = 0;
  step = 0;
  counter = 0;
  since = 0;
  next = 0;
  done = false;
  anchors = new Set<number>();
  parts = new Set<number>();
  collected = new Set<number>();
  targets = new Set<string>();
  manual = false;
  vaultStart = 0;
  volley = false;
  previous = '';
  audio: AudioManager;
  constructor(a: AudioManager) {
    this.audio = a;
  }
  bind(s: TrainingSession) {
    const r = s.run;
    if (!r) return;
    const { lesson: n, unit, blue } = r.settings;
    if (blue !== undefined) s.titan.index = blue;
    if (unit !== undefined && unit >= 0)
      s.combat!.spawn(Object.keys(units)[unit] as Kind);
    if (!n) return;
    Object.assign(this, new Tutorial(this.audio));
    this.n = n;
    document.body.classList.add('learning');
    el('lesson')?.remove();
    el('marker')?.remove();
    el('game').insertAdjacentHTML(
      'beforeend',
      `<section id="lesson" data-native><div id="goal"></div><nav><button id="repeat">↻ ${tr('다시', 'Retry')}</button><a href="${link(n < 12 ? 'lesson&n=' + (n + 1) : 'tutorial')}">${tr('건너뛰기', 'Skip')} ↗</a><a href="${link('home')}">⌂ ${tr('메인', 'Home')}</a></nav></section><div id="marker">◎</div>`
    );
    el('repeat').onclick = () => location.reload();
    if (n === 11) {
      r.growth.grant('capacity');
      apply(s, r.growth.mods);
    }
    if (n === 2) {
      s.titan.recommend = false;
      // Bring a small selection of existing stock into reach, without granting any captures.
      const pieces = [
        ...s.arena.metals.filter((m) => m.mass <= 3).slice(0, 4),
        s.arena.metals.find((m) => m.mass === 8)!,
      ];
      pieces.forEach((m, i) => {
        const b = m.body;
        b.position.set((i - 2) * 1.22, 0.65, 1.1);
        b.previousPosition.copy(b.position);
        b.aabbNeedsUpdate = true;
        b.wakeUp();
      });
    }
    if (n === 12)
      for (const k of ['scout', 'gunner', 'striker'] as const)
        s.combat!.spawn(k);
    if (n === 9 || n === 10 || n === 6) {
      s.titan.index = n === 10 ? 5 : 0;
      for (const m of s.arena.metals
        .filter((m) => m.mass >= 8 && m.mass <= 20)
        .sort((a, b) => b.mass - a.mass)) {
        if (s.field.held.length >= 6) break;
        if (s.field.mass + m.mass <= s.field.mods.capacity) {
          const a = (s.field.held.length * Math.PI) / 3;
          m.body.position.set(2 * Math.sin(a), 1, 3 + 2 * Math.cos(a));
          m.body.aabbNeedsUpdate = true;
          s.field.take(m);
          s.field.grace = 25;
        }
      }
    }
  }
  advance(s: TrainingSession) {
    this.since = s.time;
    this.step++;
    this.previous = '';
    this.counter = 0;
    this.audio.signal('choice');
    if (this.step < goals[this.n - 1].length) return;
    this.done = true;
    const p = new Profile();
    const official = !lab && !new URLSearchParams(location.search).has('qa');
    if (!p.lessons.includes(this.n)) p.lessons.push(this.n);
    const awards = official ? p.unlock(new Records()) : [];
    el('marker').hidden = true;
    el('goal').innerHTML =
      `<strong>✓　${tr('교육 완료', 'Complete')}</strong> ${awards.join('　')} <a href="${link(this.n === 12 ? 'campaign' : 'lesson&n=' + (this.n + 1))}">${tr('다음', 'Next')} ↗</a>`;
    this.audio.signal('unlock');
  }
  draw(
    s: TrainingSession,
    camera: Camera,
    aim: { x: number; z: number },
    pointer: boolean
  ) {
    if (!this.n || this.done) return;
    const n = this.n,
      i = this.step,
      p = s.player,
      pos = p.body.position,
      c = s.combat!,
      r = s.run!,
      f = s.field,
      h = s.shield,
      b = s.burst,
      t = s.titan,
      env = s.environment!,
      ev = s.collisions.events;
    let ok = false,
      extra = '',
      point: { x: number; z: number; y?: number } | undefined;
    if (
      !c.living &&
      s.time >= this.next &&
      c.enemies.length < 80 &&
      [3, 4, 5, 6, 7, 8, 9, 10].includes(n)
    ) {
      const kind =
        n === 5 || n === 6
          ? 'gunner'
          : n === 9 || (n === 3 && i === 1)
            ? 'titan'
            : 'scout';
      c.spawn(kind);
      const e = c.enemies.at(-1)!;
      if ([3, 4, 8, 9, 10].includes(n)) {
        e.enter('DISABLED', 300);
        if (n === 4) e.hp = 500;
      }
      if (n === 6) e.spec = { ...e.spec, tell: 1.45 };
      this.next = s.time + 1.5;
    }
    const target = c.enemies.find((a) => a.alive);
    if (target) point = target.pos;
    if (n === 1) {
      const [x, z] = gates[i === 0 ? this.counter : i + 2];
      point = { x, z };
      if (i === 1) ok = pointer && Math.hypot(aim.x - x, aim.z - z) < 1.55;
      else if (Math.hypot(pos.x - x, pos.z - z) < 1.55)
        ok = i === 0 ? ++this.counter >= 3 : p.state === 'SPRINT';
      if (!i) extra = this.counter + ' / 3';
    }
    if (n === 2) {
      for (const m of f.held) if (m.mass <= 5) this.collected.add(m.id);
      extra =
        this.collected.size +
        ' / 3 · ' +
        f.mass +
        ' / ' +
        f.mods.capacity +
        'kg';
      ok =
        i === 0
          ? this.collected.size >= 3
          : i === 1
            ? f.held.some((m) => m.mass > 5 && m.mass <= 25)
            : false;
      point = s.arena.metals
        .filter(
          (m) =>
            m.slot < 0 &&
            m.magnetic &&
            (i === 0 ? m.mass <= 5 : m.mass > 5 && m.mass <= 25)
        )
        .sort(
          (a, b) =>
            a.body.position.distanceTo(pos) - b.body.position.distanceTo(pos)
        )[0]?.body.position;
    }
    if (n === 3) {
      for (const e of ev)
        if (e.sourceMode !== undefined && e.sourceMode < 5 && e.lethal)
          this.counter++;
      ok = !i
        ? this.counter >= 3
        : !!target &&
          target.kind === 'titan' &&
          ev.some(
            (e) => e.amount && (e.mass ?? 0) >= 25 && (e.sourceMode ?? 9) < 5
          );
      if (
        i &&
        ev.some(
          (e) => e.lethal && (e.mass ?? 0) >= 25 && (e.sourceMode ?? 9) < 5
        )
      )
        ok = true;
      if (!i) extra = this.counter + ' / 3';
    }
    if (n === 4) {
      if (
        ev.some(
          (e) => e.type === 'shot' && e.sourceMode === 4 && (e.salvo ?? 0) > 1
        )
      )
        this.volley = true;
      ok = !i
        ? f.pullMode === 1 && f.held.some((m) => !this.collected.has(m.id))
        : ev.some((e) => e.amount && e.sourceMode === i - 1) &&
          (i !== 5 || this.volley);
      if (!i) for (const m of f.held) this.collected.add(m.id);
      else extra = '[' + keyName('Digit' + i) + ']';
    }
    if (n === 5) {
      if (p.route && p.speed > 2) this.anchors.add(p.route.anchor.id);
      if (!i) {
        point = s.arena.course.anchors.find(
          (a) => a.active && a.magnetic && !this.anchors.has(a.id)
        )?.point;
        extra = this.anchors.size + ' / 3';
      }
      // Use the physical low training crate, not a key press in empty space.
      const obstacle = structures.find((o) => o.kind === '상자')!;
      if (i === 1) {
        point = obstacle;
        if (p.grounded) this.vaultStart = 0;
        else if (p.state === 'VAULT') this.vaultStart = -1;
        if (
          this.vaultStart === -1 &&
          pos.y > obstacle.h + 0.42 &&
          Math.abs(pos.x - obstacle.x) < obstacle.w / 2 &&
          Math.abs(pos.z - obstacle.z) < obstacle.d / 2
        )
          this.vaultStart = 1;
      }
      ok = [
        this.anchors.size >= 3,
        this.vaultStart === 1,
        p.dashing &&
          c.shots.pool.some((a) => a.life > 0 && a.pos.distanceTo(pos) < 7),
        p.speed > 2 && ev.some((e) => e.type === 'shot'),
      ][i];
    }
    if (n === 6) {
      ok = [
        h.engaged && h.count > 0,
        h.projectiles >= 3,
        h.perfects >= 1,
        ev.some((e) => e.guardShot && e.salvo),
      ][i];
      extra = h.projectiles + ' / 3 · ' + h.perfects + ' PERFECT';
    }
    if (n === 7) {
      ok = [
        ev.some((e) => e.type === 'pulse'),
        !!b.vortex?.parts.length,
        ev.some((e) => e.type === 'overdrive'),
        b.chain.best >= 2,
      ][i];
      extra = 'CHAIN ' + b.chain.best;
    }
    if (n === 8) {
      const wall = env.structures.find(
        (o) => o.site.kind === 'wall' && !o.durability
      );
      if (i < 2)
        point = env.structures.find(
          (o) => o.site.kind === 'wall' && o.durability
        )?.center;
      ok = [
        env.stats.torn > 0,
        !!wall,
        env.stats.recycledMass > 0,
        env.stats.hits > this.counter,
      ][i];
    }
    if (n === 9 || n === 10) {
      const id = n === 9 ? 0 : 5;
      if (t.online && t.index === id)
        for (const m of t.parts) this.parts.add(m.id);
      if (t.manual && t.index === id) this.manual = true;
      const removed = this.manual && !t.active;
      ok =
        n === 9
          ? [
              t.online && t.index === 0,
              ev.some((e) => e.sourceMode === 20 && e.lethal),
              removed,
              t.online &&
                t.index !== 0 &&
                t.parts.some((m) => this.parts.has(m.id)),
            ][i]
          : [
              ev.some((e) => e.sourceMode === 25 && e.amount),
              removed,
              t.online && t.index === 7,
              ev.some((e) => e.sourceMode === 27 && e.lethal),
            ][i];
      extra = f.mass + 'kg · ' + t.plan.name;
    }
    if (n === 11) {
      const g = r.growth;
      if (r.selecting && !g.offers.includes('launch') && !g.levels.launch)
        g.offers[0] = 'launch';
      ok = [
        r.selecting,
        !!g.levels.launch,
        !el('loadout').hidden &&
          g.mods.links.some((l) => l.id === 'MAGNETIC ARTILLERY'),
      ][i];
    }
    if (n === 12) {
      for (const e of c.enemies) if (!e.alive) this.targets.add(e.kind);
      ok = i ? c.living === 0 : this.targets.size >= 2;
      extra = c.damage.kills + ' / 3';
    }
    const marker = el('marker');
    marker.hidden = !point;
    if (point) {
      const v = new Vector3(point.x, point.y ?? 0.55, point.z).project(camera);
      marker.style.left = Math.max(3, Math.min(97, 50 + 50 * v.x)) + '%';
      marker.style.top = Math.max(6, Math.min(67, 50 - 50 * v.y)) + '%';
    }
    if (ok) {
      this.advance(s);
      if (n === 8 && i === 2) this.counter = env.stats.hits;
      return;
    }
    const line = goals[n - 1],
      name = lessons[n - 1],
      msg = phrase(line[i]),
      tip =
        s.time - this.since > 9 && prefs.tips !== false
          ? phrase(tips[n - 1])
          : '';
    const html = `<small>${String(n).padStart(2, '0')}　/　${tr(name[0], name[1])}　 ·　 ${i + 1} / ${line.length}</small><progress value="${i + 1}" max="${line.length}"></progress><strong>${msg}　${extra}</strong>${tip}${n === 2 && i === 2 ? '<button id="ack">✓ ' + tr('확인', 'Confirm') + '</button>' : ''}`;
    if (html !== this.previous) {
      this.previous = html;
      el('goal').innerHTML = html;
      if (el('ack')) el('ack').onclick = () => this.advance(s);
    }
  }
}

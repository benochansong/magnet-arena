import type { TrainingSession } from '../TrainingSession.ts';
import { patterns } from '../boss/Patterns.ts';
import type { AudioManager } from '../AudioManager.ts';
import { el } from '../UIManager.ts';
const commands = [
  '6종 소환',
  '재질 비교',
  '다음 경기장',
  '금속 수집',
  '방어막 전개',
  '최대 폭발',
  '다음 무기 조립',
  '중량 투사',
  '구조물 파괴',
  '공간 음향',
  '다음 페이즈',
  '최종 폭발',
  '품질 전환',
  '복합 부하',
  '웨이브 진행',
];
export function trials(
  get: () => TrainingSession,
  audio: AudioManager,
  active: () => boolean
) {
  const id = get().run?.settings.test ?? 0;
  if (id < 77 || id > 91) return;
  const b = document.createElement('button');
  b.className = 'chip';
  b.id = 'trial-action';
  b.textContent = 'TEST ' + id + '   /   ' + commands[id - 77];
  el('game').appendChild(b);
  let n = 0,
    stage = -1;
  b.onclick = () => {
    const s = get(),
      r = s.run!,
      boss = r.chief,
      c = s.combat!,
      f = s.field;
    if (!active() || r.over || boss?.intro) return;
    const collect = () => {
      if (!s.titan.active && !s.shield.engaged)
        for (const m of s.arena.metals
          .filter((m) => m.mass === 15 || m.mass === 20)
          .slice(0, 7))
          if (f.mass + m.mass <= f.capacity && f.held.length < f.mods.slots)
            f.take(m);
    };
    const assault = () => {
      for (const e of c.enemies)
        if (e.alive) c.damage.hit(e, 90000, e.facing, undefined, 140, 90000);
    };
    switch (id) {
      case 77:
        if (!c.living)
          for (const k of [
            'scout',
            'striker',
            'gunner',
            'guard',
            'titan',
            'drone',
          ] as const)
            c.spawn(k);
        break;
      case 78:
      case 89: {
        const q = el<HTMLSelectElement>('quality');
        q.selectedIndex = (q.selectedIndex + 1) % 4;
        q.dispatchEvent(new Event('change', { bubbles: true }));
        b.textContent =
          commands[id - 77] + ' · ' + q.selectedOptions[0].textContent;
        break;
      }
      case 79:
        location.href =
          '?mode=campaign&test=79&world=' + ((r.plan.stage.id % 5) + 1);
        break;
      case 80:
        collect();
        f.pullMode = (f.pullMode + 1) % 3;
        break;
      case 81:
        if (s.shield.engaged) s.shield.stop();
        else s.shield.start();
        break;
      case 82:
        s.burst.level = 1;
        s.burst.cast();
        s.burst.cancel();
        break;
      case 83:
        if (s.titan.active) s.titan.clear();
        s.titan.index = n % 8;
        s.titan.cooldown = 0;
        f.energy = f.mods.energy;
        collect();
        s.titan.begin();
        break;
      case 84:
        collect();
        f.attack = 3;
        break;
      case 85: {
        const p = s.environment?.structures
          .find((o) => o.parts.some((p) => p.attached))
          ?.parts.find((p) => p.attached);
        if (p)
          s.environment!.strike({
            p,
            damage: 5000,
            dir: p.metal.body.position.vsub(s.player.body.position).unit(),
            cause: 'metal',
          });
        break;
      }
      case 86:
        audio.play(
          {
            type: 'impact',
            mass: [3, 20, 70][n % 3],
            speed: 20,
            x: n % 2 ? -10 : 10,
            y: 1,
            z: 3,
          },
          s.player.body.position
        );
        break;
      case 87:
        if (boss?.e.alive)
          c.damage.hit(
            boss.e,
            boss.e.spec.hp * 0.36,
            boss.e.facing,
            undefined,
            80,
            90000
          );
        break;
      case 88:
        if (boss?.e.alive && n % 2 === 0)
          boss.startCast(patterns[4][3].at(-1)!);
        else assault();
        break;
      case 90:
        if (!boss?.e.alive || stage === s.arena.zone!.i) return;
        stage = s.arena.zone!.i;
        s.player.invulnerableFor = 45;
        s.titan.index = 5;
        collect();
        s.titan.begin();
        r.director.supply(64, true);
        for (let j = 0; j < 30; j++) c.spawn(j % 2 ? 'gunner' : 'scout');
        boss.startCast(patterns[4][2][4]);
        break;
      case 91:
        if (r.active) assault();
        else r.skip();
    }
    n++;
    el('arena').focus();
  };
}

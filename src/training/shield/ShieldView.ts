import * as T from 'three';
import { el, set } from '../UIManager.ts';
import type { ShieldManager } from './ShieldManager.ts';
import type { Cue } from '../CollisionSystem.ts';
import { guardMessages } from './ShieldConfig.ts';

const labels = {
  INACTIVE: '대기',
  FORMING: '형성 중',
  RECONFIGURING: '재배치',
  DAMAGED: '손상',
  ACTIVE: '방어 중',
  COUNTER_READY: '반격 준비',
  RELEASING: '해제',
  COLLAPSED: '붕괴',
  COOLDOWN: '냉각',
};
export class ShieldView {
  guard!: ShieldManager;
  vertices = new T.BufferAttribute(new Float32Array(6 * 320), 3);
  dots = new T.BufferAttribute(new Float32Array(3 * 128), 3);
  lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  );
  motes = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      color: 0x75fff5,
      transparent: true,
      size: 0.105,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  );
  next = 0;
  until = 0;
  highlight = 0;
  lastText = '';
  constructor(scene: T.Scene) {
    this.lines.geometry.setAttribute('position', this.vertices);
    this.motes.geometry.setAttribute('position', this.dots);
    this.lines.frustumCulled = this.motes.frustumCulled = false;
    scene.add(this.lines, this.motes);
    el('game').insertAdjacentHTML(
      'beforeend',
      '<aside id="guard"><div><b id="guard-name"></b><span id="guard-state"></span></div><small>E 방어막 · V 전환 <span id="refill-mode"></span></small><section id="guard-detail"><div id="guard-stats"></div><div id="guard-parts"></div><div id="guard-charge"></div><div id="guard-bar"><i></i></div></section></aside><div id="guard-call" role="status"></div>'
    );
    el('settings')
      .querySelector('.actions')!
      .insertAdjacentHTML(
        'beforebegin',
        '<label><input id="rebuild" type="checkbox" checked> 방어막 자동 보충</label><label><input id="guard-fx" type="checkbox" checked> 방어막 잔상과 섬광</label>'
      );
    el('rebuild').onchange = () => {
      this.guard.auto = el<HTMLInputElement>('rebuild').checked;
    };
    el<HTMLInputElement>('guard-fx').checked = !matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
  }
  bind(h: ShieldManager) {
    this.guard = h;
    h.auto = el<HTMLInputElement>('rebuild').checked;
    this.next = this.until = this.highlight = 0;
    set('guard-call', '');
  }
  suppress(e: Cue) {
    return (
      e.type in guardMessages &&
      (!el<HTMLInputElement>('guard-fx').checked ||
        (el('flash') && !el<HTMLInputElement>('flash').checked) ||
        e.type === 'shortage')
    );
  }
  cue(e: Cue) {
    if (!(e.type in guardMessages) || !e.label) return;
    const t = this.guard.session.time;
    if (
      t < this.highlight &&
      !['counter', 'primed', 'perfect', 'collapse'].includes(e.type)
    )
      return;
    if (['counter', 'perfect', 'primed', 'collapse'].includes(e.type))
      this.highlight = t + 0.65;
    set('guard-call', e.label);
    this.until = t + 0.85;
  }
  hud() {
    const h = this.guard,
      t = h.session.time,
      f = h.session.field;
    if (t > this.until) set('guard-call', '');
    if (t < this.next) return;
    this.next = t + 0.05;
    el('guard').style.setProperty(
      '--field',
      '#' + new T.Color(h.spec.color).getHexString()
    );
    set('guard-name', h.spec.name);
    set(
      'guard-state',
      (h.formed && t < h.perfectUntil ? '✦ PERFECT' : labels[h.state]) +
        (h.cooldown ? ' ' + h.cooldown.toFixed(1) + 's' : '')
    );
    set('refill-mode', h.auto ? '자동 보충' : '수동 보충');
    el('guard-detail').hidden = !h.engaged;
    if (!h.engaged) return;
    const list = f.held;
    const total = list.reduce((v, m) => v + m.maxDurability, 0),
      hp = list.reduce((v, m) => v + m.durability, 0);
    const limited =
      list.length < 3 ||
      (h.mode === 1 && f.mass < 40) ||
      (h.mode === 2 && f.mass > 60);
    set(
      'guard-stats',
      list.length +
        '개 · ' +
        f.mass +
        ' kg · 내구 ' +
        hp +
        '/' +
        total +
        (limited ? ' · 저효율' : '')
    );
    const parts = list
      .map(
        (m) =>
          '<i style="--left:' +
          (100 * m.durability) / m.maxDurability +
          '%;--health:' +
          (m.state === 'DEPLOYING'
            ? '#899baf'
            : m.durability < m.maxDurability * 0.4
              ? '#ff8356'
              : 'var(--field)') +
          '"></i>'
      )
      .join('');
    if (parts !== this.lastText) {
      el('guard-parts').innerHTML = parts;
      this.lastText = parts;
    }
    set(
      'guard-charge',
      h.ready
        ? '우클릭 반격 · ' + (h.counterUntil - t).toFixed(1) + 's'
        : '반격 ' +
            Math.floor(h.charge) +
            ' / 60　유지 −' +
            Number(h.cost.toFixed(2)) +
            '/s'
    );
    el('guard-bar').firstElementChild!.setAttribute(
      'style',
      'width:' + h.charge + '%'
    );
  }
  draw() {
    this.hud();
    const h = this.guard,
      s = h.session,
      t = s.time;
    const rich =
      el<HTMLInputElement>('guard-fx').checked &&
      (!el('flash') || el<HTMLInputElement>('flash').checked);
    this.lines.visible = h.engaged;
    this.motes.visible = h.engaged && rich;
    if (!h.engaged) return;
    const list = h.formation.ordered;
    let v = 0,
      j = 0;
    const origin = s.player.body.position;
    for (let i = 0; i < list.length; i++) {
      const m = list[i],
        p = m.body.position;
      if (m.slot < 0) continue;
      const next = list[(i + 1) % list.length];
      const link =
        next.slot >= 0 &&
        h.protects(m) &&
        h.protects(next) &&
        (i + 1 < list.length || h.mode !== 3) &&
        next.body.position.distanceSquared(p) < 19;
      const b = link ? next.body.position : origin;
      if (link || !h.protects(m)) {
        this.vertices.setXYZ(v++, p.x, p.y, p.z);
        this.vertices.setXYZ(v++, b.x, b.y + (link ? 0 : 0.6), b.z);
      }
      if (!rich) continue;
      const a = Math.atan2(p.x - origin.x, p.z - origin.z),
        r = Math.hypot(p.x - origin.x, p.z - origin.z);
      if (h.protects(m) && h.mode !== 3) {
        const length = h.mode === 2 ? 0.86 : 0.37;
        for (let k = 0; k < 10; k++) {
          for (const n of [k, k + 1]) {
            const angle = a - (n * length) / 10;
            this.vertices.setXYZ(
              v++,
              origin.x + r * Math.sin(angle),
              p.y,
              origin.z + r * Math.cos(angle)
            );
          }
        }
      }
      for (let k = 0; k < (h.ready ? 12 : 5); k++) {
        const q = t * 4 + k * 2.4 + i;
        this.dots.setXYZ(
          j++,
          p.x + 0.4 * Math.sin(q),
          p.y + Math.sin(q * 1.5) * 0.39,
          p.z + 0.4 * Math.cos(q)
        );
      }
    }
    this.lines.material.color.setHex(h.ready ? 0xffdb79 : h.spec.color);
    this.lines.material.opacity = rich ? (h.ready ? 0.8 : 0.54) : 0.27;
    this.motes.material.color.setHex(h.ready ? 0xffde80 : 0x75fff5);
    this.vertices.needsUpdate = this.dots.needsUpdate = true;
    this.lines.geometry.setDrawRange(0, v);
    this.motes.geometry.setDrawRange(0, j);
  }
}

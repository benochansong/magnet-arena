import * as T from 'three';
import type { TrainingSession } from './TrainingSession.ts';
import { stateLabels } from './PlayerController.ts';
import { structures } from './Course.ts';
import { el, set } from './UIManager.ts';
import type { SceneManager } from './SceneManager.ts';
import type { InputManager } from './InputManager.ts';
const cyan = 0x51ffdf,
  orange = 0xff9547;
export class MotionView {
  icons: HTMLElement[] = [];
  path = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineBasicMaterial({ color: cyan, transparent: true })
  );
  trail = new T.InstancedMesh(
    new T.CylinderGeometry(0.33, 0.44, 1.25, 6),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
    7
  );
  history: T.Vector3[] = [];
  nextSample = 0;
  effects = true;
  constructor(view: SceneManager) {
    this.path.frustumCulled = this.trail.frustumCulled = false;
    view.scene.add(this.path, this.trail);
    el('game').insertAdjacentHTML(
      'beforeend',
      `<div id="anchors"></div>
      <aside id="mobility"><strong id="movement"></strong><span id="link-name"></span>
      <div><kbd>Shift</kbd> ◇ 견인 <b id="grapple"></b></div>
      <div><kbd>Space</kbd> » 회피 <b id="dash"></b></div>
      <div><kbd>C</kbd> ↑ 도약 <b id="vault"></b></div>
      <div><kbd>F</kbd> 전력 질주</div></aside><span id="circuit"></span>`
    );
    el('shake').parentElement!.insertAdjacentHTML(
      'afterend',
      '<label><input id="zoom" type="checkbox" checked> 속도에 따른 시야 확대</label><label><input id="speedfx" type="checkbox" checked> 이동 잔상과 속도선</label>'
    );
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const zoom = el<HTMLInputElement>('zoom'),
      fx = el<HTMLInputElement>('speedfx');
    zoom.checked = view.camera.zoom = fx.checked = this.effects = !reduced;
    zoom.onchange = () => {
      view.camera.zoom = zoom.checked;
    };
    fx.onchange = () => {
      this.effects = fx.checked;
    };
  }
  bind(s: TrainingSession) {
    this.history = [];
    this.nextSample = 0;
    el('anchors').replaceChildren();
    this.icons = s.arena.course.anchors.map((a) => {
      const icon = document.createElement('i');
      icon.dataset.anchor = String(a.id);
      el('anchors').append(icon);
      return icon;
    });
  }
  draw(s: TrainingSession, view: SceneManager, input: InputManager) {
    const p = s.player,
      pos = p.body.position,
      course = s.arena.course,
      cam = view.camera.camera;
    let direct: number | undefined;
    const next = s.combat ? -1 : course.order[course.gate];
    for (const a of course.anchors) {
      const marker = this.icons[a.id],
        v = new T.Vector3().copy(a.point);
      v.y += 0.45;
      v.project(cam);
      marker.hidden =
        !a.active || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.9 || v.z > 1;
      if (marker.hidden) continue;
      const x = ((v.x + 1) * innerWidth) / 2,
        y = ((1 - v.y) * innerHeight) / 2;
      marker.style.transform =
        'translate(' +
        Math.round(x) +
        'px,' +
        Math.round(y) +
        'px) translate(-50%,-50%)';
      const can = course.route(s.arena, pos, a);
      marker.classList.toggle('unavailable', !can);
      marker.textContent =
        a.id === next ? '◇ ' + (course.gate + 1) : can ? '◇' : '×';
      if (
        input.pointer &&
        Math.hypot(x - input.pointer.x, y - input.pointer.y) < 25
      )
        direct = a.id;
    }
    input.anchor = direct;
    const route =
      p.route ??
      (input.pointer
        ? course.select(s.arena, pos, view.camera.point, direct)
        : undefined);
    const id = route?.anchor.id;
    this.icons.forEach((e, i) => e.classList.toggle('linked', i === id));
    this.path.visible = !!route;
    if (route) {
      const end = route.anchor.point;
      this.path.material.opacity = p.route ? 0.95 : 0.4;
      const attr = this.path.geometry.attributes.position;
      attr.setXYZ(0, pos.x, pos.y + 0.7, pos.z);
      attr.setXYZ(1, end.x, end.y, end.z);
      attr.needsUpdate = true;
      set(
        'link-name',
        route.anchor.kind +
          ' · ' +
          Math.hypot(pos.x - end.x, pos.z - end.z).toFixed(1) +
          ' m'
      );
    } else set('link-name', '앵커를 조준하세요');
    set('movement', stateLabels[p.state] + '  ' + p.speed.toFixed(1) + ' m/s');
    for (const key of ['grapple', 'dash', 'vault'] as const) {
      const cd = key === 'dash' && !p.charges ? p.refill : p.cooldown[key];
      const usable = p.available(key, s.field) && (key !== 'grapple' || route);
      el(key).parentElement!.classList.toggle('unavailable', !usable);
      set(
        key,
        (key === 'dash' ? p.charges + '회 ' : '') +
          (cd > 0 ? cd.toFixed(1) + 's' : usable ? '준비' : '—')
      );
    }
    set(
      'circuit',
      '기둥 코스 ' +
        (course.gate + 1) +
        '/4 · ' +
        course.elapsed.toFixed(1) +
        's' +
        (course.best ? '  최고 ' + course.best.toFixed(1) + 's' : '') +
        ' · 이동 처치 ' +
        s.collisions.movingKills
    );
    for (let i = 0; i < view.fixtures.length; i++) {
      const b = structures[i],
        group = view.fixtures[i];
      const obscured =
        Math.abs(pos.x - b.x) < b.w / 2 + 0.55 &&
        b.z + b.d / 2 > pos.z &&
        b.z - b.d / 2 < pos.z + Math.max(0, b.y + b.h / 2 - pos.y) * 0.78;
      group.visible = !obscured;
      const cap = group.children[1] as T.Mesh<
        T.BoxGeometry,
        T.MeshBasicMaterial
      >;
      if (cap) cap.material.color.setHex(id === i ? 0xffefad : cyan);
    }
    if (s.time >= this.nextSample) {
      this.nextSample = s.time + 0.026;
      this.history.unshift(new T.Vector3(pos.x, pos.y + 0.35, pos.z));
      this.history.length = Math.min(7, this.history.length);
    }
    this.trail.visible =
      this.effects && (p.fast || !p.grounded || p.state === 'SPRINT');
    if (this.trail.visible) {
      this.trail.material.color.setHex(
        p.dashing
          ? orange
          : p.mods.lightning
            ? 0xe2ff50
            : p.mods.l.speed
              ? 0x78afff
              : cyan
      );
      this.trail.count = this.history.length;
      this.history.forEach((v, i) => {
        const k = (1 - i / 8) * (p.state === 'SPRINT' ? 0.34 : 1);
        this.trail.setMatrixAt(
          i,
          new T.Matrix4().makeScale(k, k, k).setPosition(v)
        );
      });
      this.trail.instanceMatrix.needsUpdate = true;
    }
  }
}

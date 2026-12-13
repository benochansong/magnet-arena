import { bevel, alloy } from '../visual/Foundry.ts';
import * as T from 'three';
import { RaycastResult, Vec3 } from 'cannon-es';
import type { SceneManager } from '../SceneManager.ts';
import type { DestructionManager } from './DestructionManager.ts';
import type { Part } from './DestructibleObject.ts';
import { limits } from './DestructionConfig.ts';
import type { EffectsManager } from '../EffectsManager.ts';
import { el, set } from '../UIManager.ts';

const mint = 0x4cffe0,
  amber = 0xffb34d;
export class DestructionView {
  env?: DestructionManager;
  focus?: Part;
  box = new T.InstancedMesh(
    bevel,
    alloy(0xffffff, 0.64, 0.52),
    limits.pool * 15
  );
  drum = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.5, 1, 16),
    this.box.material,
    limits.pool * 8
  );
  zones = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({
      color: 0xff4d2f,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
    limits.pool
  );
  fog = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.5, 0),
    new T.MeshBasicMaterial({
      color: 0xb8c4c1,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
    limits.pool * 3
  );
  aim = new T.Box3Helper(new T.Box3(), new T.Color(mint));
  line = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineBasicMaterial({ color: mint })
  );
  dummy = new T.Object3D();
  color = new T.Color();
  last = 0;
  constructor(scene: T.Scene) {
    this.box.castShadow =
      this.drum.castShadow =
      this.box.receiveShadow =
      this.drum.receiveShadow =
        true;
    for (const m of [
      this.box,
      this.drum,
      this.zones,
      this.fog,
      this.line,
      this.aim,
    ]) {
      m.frustumCulled = false;
      scene.add(m);
    }
    el('game').insertAdjacentHTML(
      'beforeend',
      '<div id="salvage"><div id="ruin"></div><b id="part-name"></b><div id="part-info"></div><div id="joint-meter"><i></i></div></div><strong id="hazard"></strong>'
    );
  }
  bind(env: DestructionManager) {
    this.env = env;
    this.focus = undefined;
    this.last = 0;
  }
  pick(view: SceneManager) {
    this.focus = undefined;
    const r = view.camera.ray.ray,
      from = new Vec3(...r.origin.toArray()),
      to = from.vadd(new Vec3(...r.direction.toArray()).scale(75)),
      result = new RaycastResult();
    this.env!.s.arena.physics.world.raycastClosest(
      from,
      to,
      { collisionFilterMask: 1 | 4 | 8 },
      result
    );
    if (!result.body) return;
    const p = this.env!.byBody.get(result.body);
    if (p?.attached) {
      this.focus = p;
      view.camera.point.copy(result.hitPointWorld);
      return p.id;
    }
  }
  draw(fx: EffectsManager, rich: boolean) {
    const env = this.env!,
      s = env.s,
      t = s.time,
      pos = s.player.body.position,
      focus = this.focus?.attached ? this.focus : undefined;
    const o =
      focus?.owner ??
      (env.recent && t - env.recent.lastHit < 1.4 ? env.recent : undefined);
    const warnings = env.structures.filter((o) => o.warning);
    const why = focus ? env.reason(focus) : '';
    const stat = env.stats;
    set(
      'ruin',
      '파괴 ' +
        env.percent.toFixed(1) +
        '%  ·  회수 ' +
        stat.recycledMass +
        ' kg  ·  연쇄 ' +
        stat.best
    );
    set(
      'part-name',
      o
        ? o.site.design.name +
            '   ' +
            Math.ceil(o.durability) +
            ' / ' +
            o.site.design.hp +
            '  ·  ' +
            (o.warning ? '붕괴' : o.remaining ? '파괴 가능' : '파괴 완료')
        : 'G 정밀  ·  좌클릭 유지로 분리'
    );
    set(
      'part-info',
      focus
        ? focus.metal.spec.name +
            '  ' +
            focus.metal.spec.mass +
            ' kg  ·  ' +
            (why ||
              (env.progress
                ? Math.floor(env.progress * 100) + '%'
                : '분리 가능'))
        : ''
    );
    set(
      'hazard',
      warnings.length
        ? '⚠ ' +
            (env.danger(pos)?.site.design.name ??
              warnings[0].site.design.name) +
            ' 붕괴 주의' +
            (warnings.length > 1 ? '  +' + (warnings.length - 1) : '')
        : ''
    );
    el('joint-meter').hidden = !focus;
    el('joint-meter').firstElementChild!.setAttribute(
      'style',
      'width:' + 100 * (env.progress || o?.ratio || 0) + '%'
    );
    this.aim.visible = !!focus;
    if (focus) {
      const b = focus.metal.body;
      b.updateAABB();
      this.aim.box.min.copy(b.aabb.lowerBound);
      this.aim.box.max.copy(b.aabb.upperBound);
      (this.aim.material as T.LineBasicMaterial).color.setHex(
        why ? amber : mint
      );
    }
    const active = env.target;
    this.line.visible = !!active && env.progress > 0;
    if (active) {
      const p = active.metal.body.position,
        a = this.line.geometry.attributes.position;
      a.setXYZ(0, pos.x, pos.y + 0.7, pos.z);
      a.setXYZ(1, p.x, p.y, p.z);
      a.needsUpdate = true;
    }
    const all = [this.box, this.drum, this.zones, this.fog];
    for (const mesh of all) mesh.count = 0;
    const put = (
      mesh: T.InstancedMesh,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: number,
      angle = 0
    ) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      const a = this.dummy;
      a.position.set(x, y, z);
      a.scale.set(w, h, d);
      a.rotation.z = angle;
      a.updateMatrix();
      mesh.setMatrixAt(mesh.count, a.matrix);
      mesh.setColorAt(mesh.count++, this.color.setHex(color));
    };
    const spark = rich && limits.effects > 0 && t > this.last;
    if (spark) this.last = t + 0.1;
    for (const obj of env.structures) {
      const design = obj.site.design,
        near = pos.distanceSquared(obj.center) < 18 ** 2;
      const warn = obj.warning;
      if (warn)
        put(
          this.zones,
          obj.center.x,
          0.045,
          obj.center.z,
          design.width + 2.8,
          0.04,
          design.depth + 3.4,
          0xffffff
        );
      const damaged = obj.stage !== 'INTACT',
        critical = obj.ratio <= limits.critical;
      for (const p of obj.parts) {
        if (!p.attached) continue;
        const spec = design.parts[p.index],
          body = p.metal.body;
        const tearing = p === active && env.progress > 0;
        const [w, h, d] = spec.shape.size,
          y = body.position.y,
          z = body.position.z;
        const pulse = Math.sin(t * 42 + p.index);
        const x =
          body.position.x +
          pulse *
            (tearing
              ? 0.065 * env.progress
              : warn
                ? 0.035
                : critical
                  ? 0.012
                  : 0);
        const angle = damaged
          ? (p.index % 2 ? 1 : -1) * (critical ? 0.058 : 0.017)
          : 0;
        const circle = spec.shape.shape === 'cylinder',
          mesh = circle ? this.drum : this.box;
        const tint = this.color.setHex(spec.shape.color);
        if (damaged) tint.multiplyScalar(critical ? 0.47 : 0.77);
        if (tearing) tint.lerp(new T.Color(mint), env.progress);
        const base = tint.getHex();
        put(mesh, x, y, z, w, h, d, base, angle);
        const light = warn
          ? Math.sin(t * 19) > 0
            ? 0xff4020
            : 0xffbc47
          : tearing
            ? mint
            : spec.joint === 'tear'
              ? 0x6effd3
              : 0xef9e4c;
        put(
          mesh,
          x,
          y + 0.28 * h,
          z,
          w + 0.022,
          Math.min(0.11, h * 0.17),
          d + 0.022,
          light,
          angle
        );
        if (!near) continue;
        const area = s.arena.zone?.i ?? 0;
        if (circle && h > 0.5) {
          for (let j = 0; j < 4; j++)
            put(
              mesh,
              x,
              y + h * (j * 0.24 - 0.39),
              z,
              w + 0.07,
              0.055,
              d + 0.07,
              j % 2 ? 0x223140 : area === 3 ? 0xffb336 : 0x9daab3,
              angle
            );
          put(mesh, x, y + h * 0.5, z, w * 0.77, 0.07, d * 0.77, 0x1b2934);
          put(mesh, x, y + h * 0.53, z, w * 0.42, 0.1, d * 0.42, light);
        } else if (w > 1 && d > 0.65) {
          for (let j = -2; j <= 2; j++)
            put(
              mesh,
              x + w * j * 0.152,
              y + h * 0.5 + 0.04,
              z,
              0.073,
              0.082,
              d * 0.72,
              j === -2 ? light : 0x192331
            );
          if (area === 1 && w > 1.6)
            for (const q of [-1, 1])
              put(
                this.drum,
                x + q * w * 0.32,
                y - h * 0.28,
                z + d * 0.46,
                0.48,
                0.2,
                0.48,
                0x22232c,
                1.57
              );
        }
        if (!circle && w > 1 && h > 0.8) {
          for (const sign of [-1, 1])
            put(
              this.box,
              x + sign * w * 0.4,
              y,
              z,
              0.07,
              h * 0.94,
              d + 0.04,
              0x213342,
              angle
            );
          for (let j = -1; j <= 1; j++)
            put(
              this.box,
              x + w * 0.16 * j,
              y + h * 0.49,
              z,
              w * 0.1,
              0.045,
              d + 0.035,
              0x182f39
            );
        }
        if (damaged)
          for (let j = 0; j < (critical ? 3 : 1); j++)
            put(
              this.box,
              x + (j - 1) * w * 0.1,
              y + 0.12 * j,
              z + d * 0.51,
              w * 0.32,
              0.04,
              0.045,
              0x1c202b,
              0.45 + j * 0.4
            );
        if (spark && (tearing || warn || (critical && p.index === 0)))
          fx.arc(x, y + h * 0.4, z);
        if (critical && rich && design.material === 'electric')
          for (let i = 0; i < 3; i++) {
            const f = (t * 0.75 + i / 3) % 1;
            put(
              this.fog,
              x + 0.44 * f,
              y + h / 2 + f * 1.7,
              z,
              0.32 + f,
              0.32 + f,
              0.32 + f,
              0xb2bac3
            );
          }
      }
    }
    this.zones.material.opacity = 0.22 + 0.11 * Math.sin(t * 16);
    for (const m of all) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

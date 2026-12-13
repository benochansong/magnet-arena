import * as T from 'three';
import { RaycastResult, Vec3 } from 'cannon-es';
import { config } from './GameConfig.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { ArenaManager, Target } from './ArenaManager.ts';
import type { SceneManager } from './SceneManager.ts';
import type { MetalObject } from './MetalObject.ts';
import type { PlayerController } from './PlayerController.ts';
export class AimAssist {
  selected?: MetalObject;
  target?: Target;
  enabled = true;
  selection = new T.Box3Helper(new T.Box3(), new T.Color(0xffffff));
  routes: T.Line[] = [];
  ends: T.Mesh[] = [];
  hints: T.Box3Helper[] = [];
  ray = new RaycastResult();

  constructor(scene: T.Scene) {
    scene.add(this.selection);
    this.selection.visible = false;
    const endpoint = new T.RingGeometry(0.18, 0.24, 18);
    for (let i = 0; i < 3; i++) {
      const geo = new T.BufferGeometry();
      geo.setAttribute(
        'position',
        new T.BufferAttribute(new Float32Array(3 * 31), 3)
      );
      const line = new T.Line(
        geo,
        new T.LineBasicMaterial({
          color: i ? 0xf0b169 : 0xd8ffdd,
          transparent: true,
          opacity: i ? 0.42 : 0.75,
        })
      );
      line.frustumCulled = false;
      scene.add(line);
      this.routes.push(line);
      const end = new T.Mesh(
        endpoint,
        new T.MeshBasicMaterial({ color: 0xffb565, side: T.DoubleSide })
      );
      end.rotation.x = -Math.PI / 2;
      scene.add(end);
      this.ends.push(end);
    }
  }
  bind(a: ArenaManager, scene: T.Scene) {
    for (const hint of this.hints) {
      scene.remove(hint);
      hint.dispose();
    }
    this.hints = a.metals.map(() => {
      const b = new T.Box3Helper(new T.Box3(), new T.Color(0x559a93));
      scene.add(b);
      return b;
    });
    this.selected = undefined;
    this.target = undefined;
  }
  pick(
    view: SceneManager,
    a: ArenaManager,
    pointer: { x: number; y: number } | null
  ) {
    this.selected = undefined;
    this.target = undefined;
    if (!pointer) return;
    const hit = view.camera.ray.intersectObjects(
      view.objects.children.filter((group) => group.visible),
      true
    )[0];
    if (!hit) return;
    const group = hit.object.parent;
    this.selected = a.metals.find((m) => m.model === group);
    const i = view.targets.indexOf(group as T.Group);
    if (i >= 0 && a.targets[i].hp > 0) this.target = a.targets[i];
    if (this.target)
      view.camera.point.set(
        this.target.body.position.x,
        0,
        this.target.body.position.z
      );
  }
  draw(
    view: SceneManager,
    a: ArenaManager,
    p: PlayerController,
    f: MagnetSystem
  ) {
    const aim = view.camera.point,
      focus =
        this.selected?.model ??
        (this.target ? view.targets[a.targets.indexOf(this.target)] : null);
    this.selection.visible = !!focus;
    if (focus) this.selection.box.setFromObject(focus);
    a.metals.forEach((m, i) => {
      const hint = this.hints[i];
      hint.visible =
        m.magnetic &&
        m !== this.selected &&
        m.slot < 0 &&
        m.body.position.distanceSquared(p.body.position) < f.range ** 2 &&
        (m.state === 'IDLE' || m.state === 'SLEEPING');
      if (hint.visible) {
        hint.box.setFromObject(m.model!);
        (hint.material as T.LineBasicMaterial).color.setHex(
          m.mass > f.limit ? 0xd49446 : 0x518e86
        );
      }
    });
    const ammo = f.ammunition(),
      item = ammo[0],
      spread = f.attack === 2 && ammo.length > 1;
    for (let i = 0; i < 3; i++) {
      const line = this.routes[i],
        end = this.ends[i];
      line.visible = end.visible =
        this.enabled && !!item && (i === 0 || spread);
      if (!line.visible) continue;
      const shot = i === 2 ? ammo[ammo.length - 1] : item;
      const angle =
        i === 0 ? 0 : ((i === 1 ? -1 : 1) * config.spread * Math.PI) / 360;
      const velocity = f.velocity(
        shot,
        aim,
        angle,
        f.heavyTime / config.chargeMax,
        p.body.velocity
      );
      const start = shot.body.position,
        previous = start.clone(),
        next = new Vec3(),
        attr = line.geometry.attributes.position;
      attr.setXYZ(0, start.x, start.y, start.z);
      let count = 1;
      for (let j = 1; j <= 30; j++) {
        const time = j * 0.055;
        next.set(
          start.x + velocity.x * time,
          start.y + velocity.y * time + 0.5 * config.gravity * time * time,
          start.z + velocity.z * time
        );
        this.ray.reset();
        const hit = a.physics.world.raycastClosest(
          previous,
          next,
          { collisionFilterMask: 4, skipBackfaces: true },
          this.ray
        );
        if (hit) next.copy(this.ray.hitPointWorld);
        attr.setXYZ(j, next.x, Math.max(0.045, next.y), next.z);
        count++;
        previous.copy(next);
        if (hit || next.y <= 0) break;
      }
      line.geometry.setDrawRange(0, count);
      attr.needsUpdate = true;
      end.position.set(
        previous.x,
        Math.max(0.055, previous.y + 0.02),
        previous.z
      );
    }
  }
}

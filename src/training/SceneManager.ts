import { Pipeline } from './visual/Pipeline.ts';
import { Actors } from './visual/Actors.ts';
import { stock, contact, bevel } from './visual/Foundry.ts';
import * as T from 'three';
import {
  config,
  type Piece,
  box,
  cylinder,
  iron,
  steel,
  orange,
} from './GameConfig.ts';
import { CameraController } from './CameraController.ts';
import { structures } from './Course.ts';
import type { MagnetSystem } from './MagnetSystem.ts';
import type { ArenaManager } from './ArenaManager.ts';
import type { PlayerController } from './PlayerController.ts';
const dark = 0x243639,
  glow = 0x61ffcf,
  white = 0xdce7de;
const geometries = {
  box: bevel,
  cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  sphere: new T.SphereGeometry(0.5, 16, 12),
};
const mats = new Map<number, T.Material>();
function part(parent: T.Object3D, s: Piece) {
  let mat = mats.get(s.color);
  if (!mat) {
    mat =
      s.color === glow || s.color === 0xffa143
        ? new T.MeshBasicMaterial({ color: s.color })
        : stock(s.color);
    mats.set(s.color, mat);
  }
  const mesh = new T.Mesh(geometries[s.shape], mat);
  mesh.scale.set(...s.size);
  mesh.position.set(...s.at);
  mesh.castShadow = s.size[1] > 1.3;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export class SceneManager {
  pipeline: Pipeline;
  actors: Actors;
  scene = new T.Scene();
  camera = new CameraController();
  renderer: T.WebGLRenderer;
  objects = new T.Group();
  fixtures: T.Group[] = [];
  targets: T.Group[] = [];

  batches: { mesh: T.InstancedMesh; parts: T.Mesh[] }[] = [];
  shadows?: T.InstancedMesh;
  shadowGeometry = new T.CircleGeometry(1, 18);
  shadowMaterial = new T.MeshBasicMaterial({
    color: 0x111c22,
    transparent: true,
    opacity: 0.72,
    map: contact(),
    depthWrite: false,
  });
  shadowTransform = new T.Object3D();
  sampleTime = 0;
  sampleFrames = 0;
  tuneResolution(elapsed: number) {
    this.sampleTime += elapsed;
    this.sampleFrames++;
    if (this.sampleTime < 1.5) return;
    const fps = this.sampleFrames / this.sampleTime,
      ratio = this.renderer.getPixelRatio();
    const next =
      fps < 52
        ? Math.max(Math.min(this.pipeline.cap, 0.65), ratio - 0.15)
        : fps > 66
          ? Math.min(this.pipeline.cap, ratio + 0.05)
          : ratio;
    if (next !== ratio) this.renderer.setPixelRatio(next);
    this.sampleTime = 0;
    this.sampleFrames = 0;
  }
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    this.scene.background = new T.Color(0x121d21);
    this.scene.fog = new T.FogExp2(0x182b2e, 0.013);
    this.pipeline = new Pipeline(this);
    this.actors = new Actors(this.scene);
    this.scene.add(this.objects);
    const env = new T.Group();
    this.scene.add(env);
    for (let i = 0; i < 4; i++) {
      const wall = new T.Group();
      wall.rotation.y = (i * Math.PI) / 2;
      env.add(wall);
      part(wall, box(61, 3, 1, dark, 0, 1.5, -30.5));
      part(wall, box(61, 0.18, 1.35, steel, 0, 3, -30.5));
      for (let x = -28; x < 30; x += 8) {
        part(wall, box(0.8, 4, 1.2, iron, x, 2, -30.3));
        part(wall, box(2, 0.19, 0.2, 0xffa143, x, 2.7, -29.91));
        const brace = part(
          wall,
          box(0.22, 8.2, 0.24, steel, x + 3.7, 1.6, -29.93)
        );
        brace.rotation.z = 1.25;
      }
    }
    for (const s of structures) {
      const group = new T.Group();
      this.fixtures.push(group);
      this.scene.add(group);
      group.position.set(s.x, s.y, s.z);
      group.rotation.x = s.slope;
      part(group, box(s.w, s.h, s.d, s.kind === '상자' ? orange : iron));
      if (
        s.kind === '턱' ||
        s.kind === '경사로' ||
        s.kind === '통로' ||
        s.kind === '회전벽'
      )
        continue;
      const cap = part(
        group,
        box(s.w * 0.8, 0.055, s.d * 0.68, glow, 0, s.h / 2)
      );
      cap.material = cap.material.clone();
      part(group, box(s.w + 0.04, 0.18, s.d + 0.04, orange, 0, s.h * 0.25));
      if (s.h > 1.5) {
        for (const side of [-1, 1])
          part(
            group,
            box(0.13, s.h, 0.14, steel, side * s.w * 0.42, 0, s.d * 0.5)
          );
        part(group, box(s.w * 0.24, s.h * 0.48, 0.06, glow, 0, 0, s.d * 0.5));
      }
    }
    const batches = new Map<string, T.Mesh[]>();
    env.updateMatrixWorld(true);
    env.traverse((o) => {
      if (o instanceof T.Mesh) {
        const k = o.geometry.uuid + o.material.uuid;
        const list = batches.get(k) ?? [];
        list.push(o);
        batches.set(k, list);
      }
    });
    for (const list of batches.values()) {
      const b = new T.InstancedMesh(
        list[0].geometry,
        list[0].material,
        list.length
      );
      list.forEach((m, i) => b.setMatrixAt(i, m.matrixWorld));
      this.scene.add(b);
    }
    env.removeFromParent();
    this.resize();
    this.camera.update(0, 3, 1);
  }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.camera.aspect = innerWidth / innerHeight;
    this.camera.camera.updateProjectionMatrix();
  }
  bind(a: ArenaManager) {
    this.pipeline.bind(a.zone?.i ?? 0);
    this.pipeline.intensity = 0;
    for (const b of this.batches) {
      b.mesh.removeFromParent();
      b.mesh.dispose();
    }
    this.batches = [];
    if (this.shadows) {
      this.shadows.removeFromParent();
      this.shadows.dispose();
    }
    this.shadows = new T.InstancedMesh(
      this.shadowGeometry,
      this.shadowMaterial,
      a.metals.length +
        1 +
        72 +
        64 +
        a.sites.reduce((n, s) => n + s.design.parts.length, 0)
    );
    this.shadows.frustumCulled = false;
    this.scene.add(this.shadows);
    this.objects.clear();
    this.targets = [];
    for (const m of a.metals) {
      const group = new T.Group();
      for (const s of m.spec.parts) part(group, s);
      m.model = group;
      group.userData.metalIndex = this.objects.children.length;
      this.objects.add(group);
    }
    for (const t of a.targets) {
      const g = new T.Group();
      this.objects.add(g);
      this.targets.push(g);
      part(g, box(1.46, 0.42, 0.94, dark, 0, -0.77));
      part(g, cylinder(0.55, 0.8, steel, 0, -0.24));
      part(g, box(1.9, 1.05, 1.15, iron, 0, 0.48));
      part(g, box(1.6, 0.72, 0.06, orange, 0, 0.52, 0.585));
      part(g, box(0.7, 0.32, 0.09, 0xffa143, 0, 0.58, 0.61));
    }
  }
  // Reuse the scene graph and GPU buffers across simultaneous core deaths.
  refreshMetals(a: ArenaManager) {
    this.objects.clear();
    for (const m of a.metals) {
      if (!m.model) {
        m.model = new T.Group();
        for (const piece of m.spec.parts) part(m.model, piece);
      }
      m.model.userData.metalIndex = this.objects.children.length;
      this.objects.add(m.model);
    }
    this.batchMetals(a);
  }
  batchMetals(a: ArenaManager) {
    for (const b of this.batches) b.mesh.count = 0;
    const groups = new Map<string, T.Mesh[]>();
    for (const m of a.metals)
      m.model!.traverse((part) => {
        if (!(part instanceof T.Mesh)) return;
        const key = part.geometry.uuid + part.material.uuid;
        const list = groups.get(key) ?? [];
        list.push(part);
        groups.set(key, list);
        // Keep the source meshes on a pick-only layer for exact compound selection.
        part.layers.set(1);
      });
    this.camera.ray.layers.enable(1);
    for (const parts of groups.values()) {
      const reuse = this.batches.find(
        (b) =>
          b.mesh.geometry === parts[0].geometry &&
          b.mesh.material === parts[0].material
      );
      if (reuse && parts.length <= reuse.mesh.instanceMatrix.count) {
        reuse.mesh.count = parts.length;
        reuse.parts = parts;
        continue;
      }
      if (reuse) {
        reuse.mesh.removeFromParent();
        reuse.mesh.dispose();
        this.batches.splice(this.batches.indexOf(reuse), 1);
      }
      const mesh = new T.InstancedMesh(
        parts[0].geometry,
        parts[0].material,
        parts.length + 144
      );
      mesh.count = parts.length;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.scene.add(mesh);
      this.batches.push({ mesh, parts });
    }
  }
  sync(
    a: ArenaManager,
    p: PlayerController,
    time: number,
    field: MagnetSystem
  ) {
    for (const m of a.metals) {
      m.model!.scale.setScalar(m.displayScale);
      if (m.compressed && !m.assembly) m.model!.scale.y *= 0.68;
      m.model!.position.copy(m.body.position);
      m.model!.quaternion.copy(m.body.quaternion);
    }
    a.targets.forEach((t, i) => {
      this.targets[i].position.copy(t.body.position);
      this.targets[i].visible = t.hp > 0;
    });
    this.objects.updateMatrixWorld(true);
    const tint = new T.Color();
    for (const b of this.batches) {
      if (!b.mesh.count) continue;
      b.parts.forEach((part, i) => {
        b.mesh.setMatrixAt(i, part.matrixWorld);
        const m = a.metals[part.parent!.userData.metalIndex];
        if (!m.durability) tint.setRGB(0.35, 0.26, 0.23);
        else if (m.slot >= 0 && !m.assembly && !field.shield?.engaged)
          tint.setRGB(0.66, 2.1, 2.65);
        else if (m.chargedUntil > time) tint.setRGB(2.9, 1.8, 0.6);
        else if (m.bossOwner) tint.setRGB(2, 0.32, 0.48);
        else if (m.assembly) tint.setRGB(1.3, 1.64, 1.7);
        else if (m.state === 'ORBITING') {
          if (m.durability < m.maxDurability * 0.4)
            tint.setRGB(2.5, 0.68, 0.45);
          else
            tint
              .setHex(field.shield?.ready ? 0xffd463 : field.shield!.spec.color)
              .multiplyScalar(2.2)
              .addScalar(0.7);
        } else tint.setRGB(1, 1, 1);
        b.mesh.setColorAt(i, tint);
      });
      b.mesh.instanceColor!.needsUpdate = true;
      b.mesh.instanceMatrix.needsUpdate = true;
    }
    const pos = p.body.position;
    if (this.shadows) {
      this.shadows.count = a.metals.length + 1;
      const t = this.shadowTransform;
      t.rotation.x = -Math.PI / 2;
      for (let i = 0; i <= a.metals.length; i++) {
        const m = a.metals[i],
          v = m ? m.body.position : pos,
          r = m ? Math.min(2, m.body.boundingRadius * 0.7) : 0.66;
        t.position.set(v.x, 0.022, v.z);
        t.scale.set(r * 1.55, r * 1.32, 1);
        t.updateMatrix();
        this.shadows.setMatrixAt(i, t.matrix);
      }
      this.shadows.instanceMatrix.needsUpdate = true;
    }
  }
}

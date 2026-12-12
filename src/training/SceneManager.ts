import * as T from 'three';
import {
  config,
  posts,
  type Piece,
  box,
  cylinder,
  iron,
  steel,
  orange,
} from './GameConfig.ts';
import { CameraController } from './CameraController.ts';
import type { ArenaManager } from './ArenaManager.ts';
import type { PlayerController } from './PlayerController.ts';
const dark = 0x243639,
  glow = 0x61ffcf,
  white = 0xdce7de;
const geometries = {
  box: new T.BoxGeometry(),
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
        : new T.MeshStandardMaterial({
            color: s.color,
            roughness: 0.58,
            metalness: 0.32,
          });
    mats.set(s.color, mat);
  }
  const mesh = new T.Mesh(geometries[s.shape], mat);
  mesh.scale.set(...s.size);
  mesh.position.set(...s.at);
  parent.add(mesh);
  return mesh;
}
function deck() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const g = canvas.getContext('2d')!,
    n = 2048,
    cell = 128;
  g.fillStyle = '#323e41';
  g.fillRect(0, 0, n, n);
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 16; i++) {
      const x = i * cell,
        y = j * cell,
        k = (i * 31 + j * 19) % 11;
      g.fillStyle = 'rgb(' + (52 + k) + ',' + (63 + k) + ',' + (66 + k) + ')';
      g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      g.strokeStyle = '#536063';
      g.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
      g.fillStyle = '#303a3b';
      for (const dx of [9, cell - 9])
        for (const dy of [9, cell - 9]) g.fillRect(x + dx, y + dy, 3, 3);
    }
  g.strokeStyle = '#aa874e';
  g.lineWidth = 4;
  g.strokeRect(55, 55, n - 110, n - 110);
  g.strokeStyle = '#688380';
  g.setLineDash([21, 15]);
  g.strokeRect(563, 484, 922, 1090);
  g.setLineDash([]);
  g.textAlign = 'center';
  g.fillStyle = '#99a9a2';
  g.font = 'bold 47px monospace';
  g.fillText('F O U N D R Y   /   0 1', 1024, 1450);
  g.font = 'bold 22px monospace';
  g.fillText('MAGNETIC TEST RANGE', 1024, 1490);
  for (let j = 0; j < 4; j++) {
    g.save();
    g.translate(1024, 1024);
    g.rotate((j * Math.PI) / 2);
    g.fillStyle = '#bc8b48';
    for (let i = -900; i < 900; i += 60) {
      g.beginPath();
      g.moveTo(i, -940);
      g.lineTo(i + 26, -940);
      g.lineTo(i + 46, -918);
      g.lineTo(i + 20, -918);
      g.fill();
    }
    g.restore();
  }
  const zones: [string, number, number][] = [
    ['LIGHT / 01', -18, -12],
    ['MEDIUM / 02', -18, 12],
    ['HEAVY / 03', 12, 24],
    ['OVERSIZE / 04', 22, -18],
    ['CHAIN TEST', 17, 5],
  ];
  for (const [name, x, z] of zones) {
    const u = (x / 60 + 0.5) * n,
      v = (z / 60 + 0.5) * n;
    g.strokeStyle = '#79958e';
    g.lineWidth = 3;
    g.strokeRect(u - 165, v - 95, 330, 190);
    g.font = 'bold 24px monospace';
    g.fillStyle = '#b2b9a5';
    g.fillText(name, u, v + 84);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export class SceneManager {
  scene = new T.Scene();
  camera = new CameraController();
  renderer: T.WebGLRenderer;
  objects = new T.Group();
  operator = new T.Group();
  targets: T.Group[] = [];
  legs: T.Mesh[] = [];
  batches: { mesh: T.InstancedMesh; parts: T.Mesh[] }[] = [];
  shadows?: T.InstancedMesh;
  shadowGeometry = new T.CircleGeometry(1, 18);
  shadowMaterial = new T.MeshBasicMaterial({
    color: 0x111c22,
    transparent: true,
    opacity: 0.3,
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
      fps < 40
        ? Math.max(0.65, ratio - 0.15)
        : fps > 58
          ? Math.min(devicePixelRatio, 1.5, ratio + 0.05)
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
    this.scene.add(new T.HemisphereLight(0xe5fff6, 0x55616a, 2.1));
    const light = new T.DirectionalLight(0xffe2bb, 2.7);
    light.position.set(-12, 22, -8);
    this.scene.add(light);
    const floor = new T.Mesh(
      new T.PlaneGeometry(config.halfSize * 2, config.halfSize * 2),
      new T.MeshStandardMaterial({ map: deck(), roughness: 0.87 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor, this.objects, this.operator);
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
    for (const [x, z] of posts) {
      part(env, box(1.6, 4, 1.6, iron, x, 2, z));
      part(env, box(1.63, 0.42, 1.63, orange, x, 1, z));
      part(env, box(0.48, 2.2, 1.62, glow, x, 2.6, z));
      part(env, box(2.1, 0.36, 2.1, steel, x, 4, z));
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
    const op = this.operator;
    part(op, box(0.69, 0.69, 0.46, white, 0, 1.11));
    part(op, box(0.48, 0.43, 0.45, dark, 0, 1.66));
    part(op, box(0.41, 0.1, 0.05, glow, 0, 1.7, 0.23));
    part(op, cylinder(0.45, 0.6, iron, 0, 1.18, -0.32));
    part(op, box(0.29, 0.38, 0.06, glow, 0, 1.21, -0.55));
    for (const s of [-1, 1]) {
      this.legs.push(part(op, box(0.26, 0.65, 0.34, dark, s * 0.2, 0.42)));
      part(op, box(0.29, 0.48, 0.38, steel, s * 0.49, 1.2));
      part(op, box(0.33, 0.3, 0.45, iron, s * 0.49, 0.96, 0.18));
      part(op, box(0.23, 0.1, 0.35, glow, s * 0.49, 1.11, 0.2));
    }
    this.resize();
    this.camera.update(0, 3, 1);
  }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.camera.aspect = innerWidth / innerHeight;
    this.camera.camera.updateProjectionMatrix();
  }
  bind(a: ArenaManager) {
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
      a.metals.length + 1
    );
    this.shadows.frustumCulled = false;
    this.scene.add(this.shadows);
    this.objects.clear();
    this.targets = [];
    for (const m of a.metals) {
      const group = new T.Group();
      for (const s of m.spec.parts) part(group, s);
      m.model = group;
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
  batchMetals(a: ArenaManager) {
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
      const mesh = new T.InstancedMesh(
        parts[0].geometry,
        parts[0].material,
        parts.length
      );
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.scene.add(mesh);
      this.batches.push({ mesh, parts });
    }
  }
  sync(a: ArenaManager, p: PlayerController, time: number) {
    for (const m of a.metals) {
      m.model!.position.copy(m.body.position);
      m.model!.quaternion.copy(m.body.quaternion);
    }
    a.targets.forEach((t, i) => {
      this.targets[i].position.copy(t.body.position);
      this.targets[i].visible = t.hp > 0;
    });
    this.objects.updateMatrixWorld(true);
    for (const b of this.batches) {
      b.parts.forEach((part, i) => b.mesh.setMatrixAt(i, part.matrixWorld));
      b.mesh.instanceMatrix.needsUpdate = true;
    }
    const pos = p.body.position;
    this.operator.position.set(pos.x, pos.y - 0.55, pos.z);
    if (this.shadows) {
      const t = this.shadowTransform;
      t.rotation.x = -Math.PI / 2;
      for (let i = 0; i <= a.metals.length; i++) {
        const m = a.metals[i],
          v = m ? m.body.position : pos,
          r = m ? Math.min(2, m.body.boundingRadius * 0.7) : 0.66;
        t.position.set(v.x, 0.022, v.z);
        t.scale.set(r, r * 0.76, 1);
        t.updateMatrix();
        this.shadows.setMatrixAt(i, t.matrix);
      }
      this.shadows.instanceMatrix.needsUpdate = true;
    }
    this.operator.rotation.y = Math.atan2(p.facing.x, p.facing.z);
    const stride =
      Math.min(0.36, p.body.velocity.length() * 0.06) * Math.sin(time * 12);
    this.legs[0].rotation.x = stride;
    this.legs[1].rotation.x = -stride;
  }
}

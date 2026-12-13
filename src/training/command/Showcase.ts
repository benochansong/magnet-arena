import * as T from 'three';
import { Actors } from '../visual/Actors.ts';
import { alloy, bevel, studio, contact } from '../visual/Foundry.ts';
import { TrainingSession } from '../TrainingSession.ts';
import { catalog } from '../GameConfig.ts';
import { read, visualKey } from './Profile.ts';

export function showcase(canvas: HTMLCanvasElement) {
  const prefs = read(visualKey),
    low = prefs.quality === '0',
    still =
      prefs.reduced ?? matchMedia('(prefers-reduced-motion:reduce)').matches;
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !low,
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.1, 45),
    pilot = new Actors(scene),
    s = new TrainingSession(0);
  // Pose only. No world stepping or opponents on the title screen.
  s.player.body.position.set(0, 0.55, 0);
  s.player.facing.x = -0.48;
  s.player.facing.z = 0.87;
  scene.environment = studio();
  scene.environmentIntensity = 0.68;
  const rim = new T.DirectionalLight(0x47f9ff, 5),
    key = new T.DirectionalLight(0xfff2e3, 3);
  rim.position.set(1, 2, -3);
  key.position.set(-2, 4, 3);
  scene.add(rim, key, new T.HemisphereLight(0xdbf9ff, 0x213549, 1.8));
  const metal = alloy(0x516479),
    bright = alloy(0xc6d4da, 0.72, 0.28),
    teal = new T.MeshBasicMaterial({ color: 0x54fffc }),
    g = new T.Group();
  scene.add(g);
  const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 20),
    sphere = new T.SphereGeometry(0.5, 12, 10);
  function part(
    parent: T.Object3D,
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number
  ) {
    const o = new T.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    parent.add(o);
    return o;
  }
  for (let j = 0; j < 4; j++)
    part(
      scene,
      cylinder,
      j === 2 ? teal : metal,
      0,
      -0.32 + j * 0.09,
      0,
      2.8 - 0.14 * j,
      0.082,
      2.8 - 0.14 * j
    );
  const glowMap = contact();
  for (const y of [1.69, 1.16, 0.18]) {
    const lamp = new T.Sprite(
      new T.SpriteMaterial({
        map: glowMap,
        color: 0x13fcff,
        opacity: 0.29,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    lamp.position.set(-0.16, y, 0.36);
    lamp.scale.setScalar(y < 1 ? 2 : 0.66);
    scene.add(lamp);
  }
  g.position.set(0, 1, -1);
  g.rotation.x = -0.18;
  for (let j = 0; j < 4; j++) {
    const r = 1.46 + 0.12 * j;
    const ring = new T.Mesh(
      new T.TorusGeometry(
        r,
        j === 1 ? 0.025 : 0.008,
        6,
        128,
        Math.PI * (j === 1 ? 1.81 : 2)
      ),
      j === 1 || j === 3 ? teal : bright
    );
    g.add(ring);
  }
  for (let k = 0; k < 72; k++) {
    const a = (k * Math.PI) / 36;
    part(
      g,
      bevel,
      k % 6 ? metal : teal,
      Math.sin(a) * 1.7,
      Math.cos(a) * 1.7,
      0,
      0.038,
      k % 6 ? 0.092 : 0.19,
      0.055
    ).rotation.z = -a;
  }
  for (let i = 0; i < 16; i++) {
    const x = (i - 8) * 0.8;
    part(scene, bevel, metal, x, 0, -5, 0.7, 2 + Math.sin(i * 5), 0.85);
    part(scene, bevel, teal, x, 0.54, -4.51, 0.04, 0.62, 0.05);
  }
  const pieces = Array.from({ length: low ? 6 : 14 }, (_, i) => {
    const group = new T.Group();
    scene.add(group);
    for (const p of catalog[(i * 3 + 1) % catalog.length].parts)
      part(
        group,
        p.shape === 'box' ? bevel : p.shape === 'sphere' ? sphere : cylinder,
        i % 2 ? bright : metal,
        ...p.at,
        ...p.size
      );
    group.scale.setScalar(0.19);
    return group;
  });
  const dots = new Float32Array(840);
  for (let i = 0; i < dots.length; i++) dots[i] = (Math.random() - 0.5) * 6;
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute(
      'position',
      new T.BufferAttribute(dots, 3)
    ),
    new T.PointsMaterial({
      color: 0xaafffc,
      size: 0.013,
      transparent: true,
      opacity: 0.72,
    })
  );
  scene.add(dust);
  camera.position.set(0.65, 1.86, 6.55);
  camera.lookAt(0, 0.99, 0);
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 0.75 : 1.35));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    draw(0);
  }
  let last = -100;
  function draw(ms: number) {
    if (ms - last < (low ? 63 : 31) && ms) return;
    last = ms;
    const t = ms * 0.001;
    g.rotation.z = t * 0.135;
    dust.rotation.y = t * 0.06;
    s.time = t;
    pilot.draw(s, 0.033, 2, still);
    const k = low
      ? 0
      : T.MathUtils.smoothstep(Math.sin(t * 0.65 - 2), 0.71, 0.98);
    pieces.forEach((o, i) => {
      const a = t * 0.27 + i * 2.4,
        x = i < 7 ? (i - 3) * 0.191 : 0,
        y = i < 7 ? 1.7 : 1.54 - (i - 7) * 0.21;
      o.position.set(
        T.MathUtils.lerp(Math.sin(a) * (1.36 + (i % 3) * 0.24), x + 0.98, k),
        T.MathUtils.lerp(0.98 + Math.cos(a) * 1.23, y, k),
        T.MathUtils.lerp(Math.sin(a * 1.87) * 0.62, 0.38, k)
      );
      o.rotation.set((t * 0.22 + i) * (1 - k), a * (1 - k), 0.23);
    });
    renderer.render(scene, camera);
  }
  resize();
  window.addEventListener('resize', resize);
  if (!still) renderer.setAnimationLoop(draw);
  window.addEventListener(
    'pagehide',
    () => {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      s.arena.physics.dispose();
    },
    { once: true }
  );
}

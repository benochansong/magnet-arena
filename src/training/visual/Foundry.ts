import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { iron, steel, orange, light } from '../GameConfig.ts';

// Fixed seed, isolated from the simulation and card RNG.
function grain() {
  let seed = 91;
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function surface(n: number) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return c.getContext('2d')!;
}
function texture(g: CanvasRenderingContext2D, color = false) {
  const t = new T.CanvasTexture(g.canvas);
  if (color) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function mill(rust: boolean) {
  const rng = grain(),
    g = surface(256);
  g.fillStyle = rust ? '#d5bfa9' : '#eceff2';
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 5400; k++) {
    const x = rng() * 256,
      y = rng() * 256;
    g.fillStyle = k % 3 ? '#17203110' : '#ffffff38';
    g.fillRect(x, y, rng() * 31, 0.65);
    if (rust && k % 6 === 0) {
      g.fillStyle = '#88290638';
      g.fillRect(x, y, 2 + rng() * 5, 1 + rng() * 9);
    }
  }
  g.strokeStyle = '#434a5399';
  g.lineWidth = 2;
  g.strokeRect(9, 9, 238, 238);
  g.strokeStyle = '#ffffff';
  g.strokeRect(12, 12, 232, 232);
  for (const x of [23, 233])
    for (const y of [23, 233]) {
      g.fillStyle = '#505763';
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#b4bac0';
      g.fillRect(x - 2, y - 2, 4, 3);
    }
  for (let k = 0; k < 80; k++) {
    const x = rng() * 256,
      y = rng() * 256;
    g.strokeStyle = k % 2 ? '#1a293333' : '#ffffffa0';
    g.lineWidth = rng() * 1.3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rng() * 42, y - rng() * 23);
    g.stroke();
  }
  return texture(g, true);
}
let brushed: T.Texture, oxidized: T.Texture;
export function alloy(
  color: number,
  metalness = 0.69,
  roughness = 0.39,
  rust = false
) {
  const map = rust ? (oxidized ??= mill(true)) : (brushed ??= mill(false));
  return new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    map,
    bumpMap: map,
    bumpScale: 0.008,
    roughnessMap: map,
  });
}
export function stock(c: number) {
  if (c === orange) return alloy(0xcc7638, 0.5, 0.84, true);
  if (c === steel) return alloy(0x93acbf, 0.83, 0.33);
  if (c === iron) return alloy(0x455366, 0.65, 0.59);
  if (c === light) return alloy(0xc9d6de, 0.81, 0.26);
  if (c === 0x243639) return alloy(0x263744, 0.56, 0.52);
  return alloy(c, 0.45, 0.37);
}
export const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.105);
export function studio() {
  const g = surface(256);
  const sky = g.createLinearGradient(0, 0, 0, 128);
  for (const [f, c] of [
    [0, '#8bacc6'],
    [0.41, '#435873'],
    [0.48, '#202638'],
    [0.53, '#a8b3ba'],
    [0.58, '#283140'],
    [1, '#0c111e'],
  ] as const)
    sky.addColorStop(f, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 12; k++) {
    g.fillStyle = ['#e2faff', '#7bdfff', '#fff4e2', '#ff945e'][k % 4];
    g.fillRect(22 * k, 65 + (k % 4) * 6, 5 + (k % 3) * 3, 24);
  }
  const buf = g.getImageData(0, 0, 256, 128).data;
  const pixels = new Float32Array(buf.length);
  for (let j = 0; j < buf.length; j += 4) {
    for (let k = 0; k < 3; k++)
      pixels[j + k] =
        (buf[j + k] / 255) ** 2.2 *
        (j > 256 * 64 * 4 && Math.max(buf[j], buf[j + 1], buf[j + 2]) > 230
          ? 4
          : 1);
    pixels[j + 3] = 1;
  }
  const t = new T.DataTexture(pixels, 256, 128, T.RGBAFormat, T.FloatType);
  t.mapping = T.EquirectangularReflectionMapping;
  t.needsUpdate = true;
  return t;
}
export function contact() {
  const g = surface(64),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.4, '#ffffffcf');
  r.addColorStop(1, '#ffffff00');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return texture(g);
}
export function deck(i: number) {
  const g = surface(2048),
    rng = grain();
  const base = ['#34404a', '#55453d', '#39516b', '#2c3d52', '#302838'][i],
    stripe = ['#e59143', '#e7b260', '#67efff', '#ffd060', '#f04b5d'][i];
  g.fillStyle = '#0d141e';
  g.fillRect(0, 0, 2048, 2048);
  for (let y = 0; y < 2048; y += 128)
    for (let x = 0; x < 2048; x += 128) {
      g.fillStyle = base;
      g.fillRect(x + 1, y + 1, 126, 126);
      g.fillStyle = 'rgba(2,7,18,' + rng() * 0.23 + ')';
      g.fillRect(x + 2, y + 2, 124, 124);
      g.strokeStyle = '#bbd9ed38';
      g.strokeRect(x + 3, y + 3, 122, 122);
      for (const a of [8, 117])
        for (const b of [8, 117]) {
          g.fillStyle = '#132330';
          g.fillRect(x + a, y + b, 3, 3);
        }
      if ((x + y) % 512 === 0) {
        g.fillStyle = '#101b28';
        for (let k = 0; k < 9; k++) g.fillRect(x + 32 + k * 7, y + 12, 4, 9);
      }
      if (i === 1 || i === 0)
        for (let n = 0; n < 16; n++) {
          g.fillStyle = '#b3764a0e';
          g.fillRect(x + rng() * 128, y + rng() * 128, 11, rng() * 26);
        }
    }
  for (let k = 0; k < 32000; k++) {
    g.fillStyle = k % 2 ? '#c8dfff0e' : '#00000015';
    g.fillRect(rng() * 2048, rng() * 2048, 1 + rng() * 16, 1);
  }
  g.translate(1024, 1024);
  g.textAlign = 'center';
  g.fillStyle = stripe;
  g.globalAlpha = 0.66;
  g.font = '900 46px monospace';
  g.fillText(
    [
      'FORGE   /   01',
      'SALVAGE   /   02',
      'POLARIS   /   03',
      'REACTOR   /   04',
      'NEXUS   /   05',
    ][i],
    0,
    378
  );
  g.font = 'bold 17px monospace';
  g.fillText('M A G N E T    /    A R E N A', 0, 412);
  for (let j = 0; j < 4; j++) {
    g.rotate(Math.PI / 2);
    g.fillStyle = stripe;
    for (const x of [-686, 686]) {
      g.fillRect(x - 4, -975, 6, 1950);
      g.fillRect(x + 6, -975, 2, 1950);
    }
    for (let x = -960; x < 960; x += 26) {
      g.save();
      g.translate(x, -968);
      g.transform(1, 0, -0.46, 1, 0, 0);
      g.fillRect(0, 0, 14, 32);
      g.restore();
    }
    g.fillStyle = '#afcbd8';
    g.fillRect(-310, -308, 620, 2);
    for (let x = -300; x <= 300; x += 15)
      g.fillRect(x, -306, 2, x % 75 ? 6 : 14);
    for (const x of [-475, 475]) {
      g.fillStyle = '#101924';
      g.fillRect(x - 20, -930, 40, 1860);
      g.fillStyle = '#637582';
      for (let y = -930; y < 930; y += 8) g.fillRect(x - 17, y, 34, 4);
    }
  }
  g.strokeStyle = stripe;
  g.setLineDash([21, 7]);
  g.lineWidth = 3;
  for (const r of [230, 242, 572]) {
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  }
  return texture(g, true);
}

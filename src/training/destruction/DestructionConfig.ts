import { box, cylinder, type Piece } from '../GameConfig.ts';
export const limits = {
  damaged: 0.7,
  critical: 0.35,
  minSpeed: 4,
  impact: 0.82,
  fallDamage: 0.32,
  warning: 0.5,
  stepDelay: 0.085,
  releases: 3,
  hits: 24,
  pool: 112,
  active: 100,
  sleepSpeed: 0.7,
  tearRange: 10,
  tearTime: 1.2,
  heavyTime: 2.1,
  tearCost: 12,
  heat: 10,
  effects: 1,
  sound: 1,
};
const blue = 0x417493,
  steel = 0x839ba9,
  amber = 0xec902f,
  black = 0x293c50,
  red = 0xbb503c,
  mint = 0x36b4a6;
type Joint = 'fixed' | 'tear' | 'damaged';
function part(
  name: string,
  mass: number,
  x: number,
  y: number,
  shape: Piece,
  joint: Joint = 'fixed',
  parents: number[] = [],
  z = 0
) {
  return { name, mass, x, y, z, shape, joint, parents };
}
const leg = (x: number, h: number, w = 0.34, m = 20) =>
  part('철골 지주', m, x, h / 2, box(w, h, 0.55, black), 'damaged');
const pair = (x: number, h: number, w?: number, m?: number) => [
  leg(-x, h, w, m),
  leg(x, h, w, m),
];
const beam = (y: number, w: number, m: number, parents = [0, 1]) =>
  part('철골 보', m, 0, y, box(w, 0.32, 0.57, amber), 'damaged', parents);
const plate = (
  x: number,
  w: number,
  h: number,
  m: number,
  color: number,
  parents: number[] = []
) => part('벽면 철판', m, x, h / 2, box(w, h, 0.32, color), 'tear', parents);
function design(
  name: string,
  hp: number,
  kind: 'B' | 'C' | 'D',
  parts: ReturnType<typeof part>[],
  material: 'steel' | 'alloy' | 'armored' | 'electric' = 'steel',
  anchor = false
) {
  const mass = parts.reduce((n, p) => n + p.mass, 0);
  return {
    name,
    hp,
    parts,
    kind,
    material,
    mass,
    anchor,
    resistance:
      material === 'armored'
        ? 0.78
        : material === 'alloy'
          ? 1.18
          : material === 'electric'
            ? 0.92
            : 1,
    strength: Math.min(1.25, 0.85 + hp / 1200),
    warning: kind === 'D' ? Math.min(1.2, limits.warning + hp / 800) : 0,
    width: Math.max(...parts.map((p) => 2 * Math.abs(p.x) + p.shape.size[0])),
    depth: Math.max(...parts.map((p) => 2 * Math.abs(p.z) + p.shape.size[2])),
  };
}
export const designs = {
  rail: design(
    '철제 난간',
    60,
    'C',
    [
      ...pair(1.32, 1, 0.16, 4),
      part('난간', 8, 0, 1.12, box(3, 0.22, 0.25, amber), 'tear', [0, 1]),
    ],
    'alloy'
  ),
  fence: design('금속 울타리', 80, 'B', [
    ...pair(1.6, 1.7, 0.19, 7),
    part('격자판', 12, 0, 0.86, box(2.98, 1.45, 0.16, steel), 'tear', [0, 1]),
    beam(1.87, 3.4, 8),
  ]),
  chair: design(
    '철제 의자',
    45,
    'B',
    [
      part('받침', 5, 0, 0.24, cylinder(0.48, 0.48, black)),
      part('좌판', 3, 0, 0.56, box(0.84, 0.14, 0.78, amber), 'tear', [0]),
      part(
        '등받이',
        2,
        0,
        0.99,
        box(0.78, 0.7, 0.13, blue),
        'tear',
        [1],
        -0.32
      ),
    ],
    'alloy'
  ),
  rack: design('산업용 선반', 100, 'D', [
    ...pair(1.65, 2.65, 0.2, 12),
    part('선반', 22, 0, 2.8, box(3.6, 0.28, 1.1, amber), 'tear', [0, 1]),
    ...[-1, 0, 1].map((x, i) =>
      part(
        '금속 상자',
        16 + i * 4,
        x,
        3.36,
        box(0.88, 0.82, 0.88, i === 1 ? red : blue),
        'fixed',
        [2]
      )
    ),
  ]),
  wall: design(
    '철판 벽면',
    120,
    'C',
    [-1.42, 0, 1.42].map((x, i) =>
      plate(x, 1.4, 2.48, i === 1 ? 24 : 32, i === 1 ? mint : blue)
    )
  ),
  door: design('철제 문', 140, 'C', [
    ...pair(1.28, 2.6, 0.24, 12),
    part('문짝', 42, 0, 1.29, box(2.28, 2.55, 0.28, red), 'tear', [0, 1]),
    beam(2.77, 2.85, 16),
  ]),
  pipes: design(
    '금속 배관',
    90,
    'C',
    [-0.64, 0, 0.64].map((x, i) =>
      part(
        '배관',
        10 + i * 4,
        x,
        1 + i * 0.24,
        cylinder(0.54, 2 + i * 0.48, i === 1 ? amber : steel),
        'tear'
      )
    )
  ),
  barrier: design(
    '금속 바리케이드',
    180,
    'B',
    [
      ...pair(1.56, 1.32, 0.38, 22),
      part('장갑판', 38, 0, 0.66, box(2.7, 1.3, 0.52, red), 'tear', [0, 1]),
      beam(1.49, 3.54, 21),
    ],
    'armored'
  ),
  bench: design('산업용 작업대', 160, 'B', [
    ...pair(1.12, 1.08),
    part('작업 상판', 32, 0, 1.22, box(2.8, 0.26, 1.4, steel), 'tear', [0, 1]),
    part('기어', 6, 0.6, 1.46, cylinder(0.62, 0.2, amber), 'fixed', [2]),
    part('볼트', 1, -0.55, 1.5, cylinder(0.24, 0.28, black), 'fixed', [2]),
  ]),
  drum: design('대형 드럼통', 100, 'B', [
    part('저판', 6, 0, 0.1, cylinder(1.27, 0.2, black)),
    part('드럼', 16, 0, 0.95, cylinder(1.22, 1.48, red), 'fixed', [0]),
    part('덮개', 5, 0, 1.8, cylinder(1.27, 0.2, steel), 'tear', [1]),
  ]),
  generator: design(
    '발전기',
    220,
    'B',
    [
      part('발전기 베이스', 40, 0, 0.26, box(2.8, 0.52, 1.5, black)),
      ...[-0.84, 0, 0.84].map((x) =>
        part('모터', 18, x, 1.15, cylinder(0.8, 1.24, mint), 'fixed', [0])
      ),
      part('덮개', 19, 0, 1.94, box(2.75, 0.3, 1.35, steel), 'tear', [1, 2, 3]),
    ],
    'electric'
  ),
  machine: design(
    '대형 기계 설비',
    350,
    'D',
    [
      ...pair(1.35, 2.62, 0.55, 48),
      part('회전자', 76, 0, 1.31, cylinder(1.92, 2.6, blue)),
      part(
        '기계 장갑판',
        34,
        0,
        1.27,
        box(2.6, 2.46, 0.24, mint),
        'tear',
        [2],
        1.12
      ),
      beam(2.8, 3.3, 48),
      part('기어', 14, -0.72, 3.18, cylinder(1.06, 0.4, steel), 'fixed', [4]),
      part('모터', 31, 0.72, 3.42, cylinder(1.12, 0.88, red), 'fixed', [4]),
    ],
    'electric',
    true
  ),
  column: design(
    '철골 기둥',
    300,
    'D',
    [
      part('하단 지주', 56, 0, 0.7, box(1.35, 1.4, 1.35, black)),
      part('철골 연결부', 45, 0, 2.12, box(1, 1.41, 1, amber), 'damaged', [0]),
      part('상단 지주', 51, 0, 3.55, box(1.2, 1.42, 1.2, steel), 'damaged', [
        1,
      ]),
    ],
    'armored',
    true
  ),
  frame: design(
    '철골 프레임',
    400,
    'D',
    [
      ...pair(2.25, 3.55, 0.46, 52),
      beam(3.72, 5, 84),
      ...[-2, 2].map((x, i) =>
        part('접합부', 8, x, 4.04, box(0.76, 0.3, 0.65, red), 'damaged', [2, i])
      ),
      part(
        '상부 철골',
        55,
        0,
        4.35,
        box(4.7, 0.3, 0.52, steel),
        'damaged',
        [3, 4]
      ),
    ],
    'steel',
    true
  ),
  container: design(
    '철제 컨테이너',
    450,
    'B',
    [
      part('바닥판', 85, 0, 0.18, box(4.6, 0.36, 2.45, black)),
      ...[-2.17, 2.17].map((x) =>
        part('측면', 40, x, 1.55, box(0.25, 2.36, 2.35, blue), 'fixed', [0])
      ),
      ...[-1, 1].map((x) =>
        part(
          '컨테이너 패널',
          36,
          x,
          1.55,
          box(1.98, 2.34, 0.23, mint),
          'tear',
          [0],
          1
        )
      ),
      part('후면', 64, 0, 1.55, box(4, 2.35, 0.23, blue), 'tear', [0], -1),
      part('지붕', 72, 0, 2.91, box(4.6, 0.34, 2.5, steel), 'fixed', [1, 2]),
    ],
    'armored',
    true
  ),
  crane: design(
    '산업용 크레인',
    600,
    'D',
    [
      part('회전축', 108, -1.5, 0.58, cylinder(1.95, 1.16, black)),
      ...[-2, -1].map((x) =>
        part('타워', 53, x, 3.18, box(0.42, 4, 0.68, amber), 'damaged', [0])
      ),
      part(
        '크레인 암',
        110,
        0,
        5.42,
        box(6.4, 0.45, 0.8, amber),
        'fixed',
        [1, 2]
      ),
      part('균형추', 94, -2.51, 6.16, box(1.27, 1, 1.4, red), 'fixed', [3]),
      part('연결봉', 12, 2.38, 4.5, cylinder(0.22, 1.36, steel), 'fixed', [3]),
      part('인양 블록', 82, 2.38, 3.23, box(1.3, 1.14, 1.28, black), 'fixed', [
        5,
      ]),
      part('모터', 28, -0.8, 6.15, cylinder(0.96, 0.98, blue), 'fixed', [3]),
    ],
    'armored',
    true
  ),
  platform: design(
    '금속 플랫폼',
    320,
    'D',
    [
      ...pair(1.9, 2.45, 0.56, 49),
      part('플랫폼', 89, 0, 2.67, box(4.65, 0.42, 2.5, steel), 'fixed', [0, 1]),
      ...[-1.9, 1.9].map((x) =>
        part('난간', 9, x, 3.4, box(0.25, 1, 2.3, amber), 'tear', [2])
      ),
    ],
    'steel',
    true
  ),
};
export type Kind = keyof typeof designs;
const sites = [
  [0, -3],
  [-5.4, 2],
  [5.4, 2],
  [0, 9],
  [-6, -4],
  [6, -4],
  [-6, 9],
  [6, 9],
  [0, -9],
  [-6, -10],
  [6, -10],
  [-15, 2],
  [15, 2],
  [-15, 8],
  [15, 9],
  [-16, -6],
  [15, -6],
  [8, 16],
  [-8, 16],
  [0, -15],
];
const all: Kind[] = [
  'wall',
  'rack',
  'machine',
  'frame',
  'door',
  'generator',
  'rail',
  'pipes',
  'crane',
  'container',
  'platform',
  'bench',
  'barrier',
  'chair',
  'drum',
  'column',
  'fence',
  'wall',
  'rack',
  'door',
];
const layouts: Kind[][] = [
  [
    'wall',
    'barrier',
    'wall',
    'barrier',
    'wall',
    'door',
    'wall',
    'barrier',
    'wall',
    'fence',
    'wall',
  ],
  [
    'wall',
    'door',
    'machine',
    'rail',
    'pipes',
    'generator',
    'container',
    'frame',
    'bench',
  ],
  [
    'rack',
    'frame',
    'machine',
    'platform',
    'crane',
    'rack',
    'column',
    'generator',
    'frame',
  ],
  all,
  [
    'wall',
    'column',
    'barrier',
    'door',
    'wall',
    'wall',
    'machine',
    'frame',
    'container',
    'platform',
    'column',
    'wall',
    'barrier',
  ],
  all,
];
export function layout(index: number) {
  const titan: Kind[][] = [
    ['wall', 'machine', 'column', 'rack', 'crane', 'frame'],
    ['barrier', 'barrier', 'wall', 'fence', 'rack', 'door'],
    ['rail', 'drum', 'chair', 'bench'],
    ['machine', 'door', 'generator', 'wall'],
    layouts[4],
    layouts[2],
    all.slice(0, 12),
    all,
  ];
  return (index >= 25 ? titan[index - 25] : (layouts[index - 19] ?? [])).map(
    (kind, i) => ({
      kind,
      design: designs[kind],
      x: sites[i][0],
      z: sites[i][1],
    })
  );
}
export type Site = ReturnType<typeof layout>[number];
export function occupied(sites: Site[], x: number, z: number, r: number) {
  return sites.some(
    (s) =>
      Math.abs(x - s.x) < s.design.width / 2 + r &&
      Math.abs(z - s.z) < s.design.depth / 2 + r
  );
}
export function grade(m: number) {
  return m <= 2
    ? 'MICRO'
    : m <= 10
      ? 'LIGHT'
      : m <= 35
        ? 'MEDIUM'
        : m <= 80
          ? 'HEAVY'
          : 'TITAN';
}

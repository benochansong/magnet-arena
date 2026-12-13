export const bosses = [
  'IRON GUARDIAN',
  'SCRAP BEHEMOTH',
  'NULL FIELD',
  'THUNDER COLOSSUS',
  'MAGNET OVERLORD',
];
export const hp = [1200, 1800, 2200, 3000, 4500];
export const palette = [0xff9038, 0xffce6a, 0xb797ff, 0x71dcff, 0xff315e];
export const phases = [
  ['IRON DEFENSE', 'ARMOR BREAK', 'GUARDIAN RAGE'],
  ['SCRAP HUNTER', 'SCRAP RECONSTRUCTION', 'SCRAP APOCALYPSE'],
  ['NULL ZONE', 'POLARITY CONTROL', 'ZERO FIELD'],
  ['THUNDER ASSAULT', 'REACTOR ABSORPTION', 'THUNDER OVERLOAD'],
  [
    'MAGNETIC DUEL',
    'METAL DOMINATION',
    'TITAN WEAPON MASTER',
    'MAGNET GOD ASCENSION',
  ],
];
export const tests = [
  ...bosses,
  'BOSS ARMOR BREAK',
  'MAGNETIC OWNERSHIP',
  'TITAN DUEL',
  'BOSS DIFFICULTY',
  'FINAL OVERDRIVE',
  'FULL BOSS CAMPAIGN',
  'BOSS STRESS TEST',
];
export const scaling = {
  easy: [0.8, 0.7, 1.25],
  normal: [1, 1, 1],
  hard: [1.15, 1.2, 0.9],
  nightmare: [1.3, 1.4, 0.85],
};
export type Shape =
  | 'arc'
  | 'disc'
  | 'dash'
  | 'line'
  | 'target'
  | 'pull'
  | 'throw'
  | 'shield'
  | 'heal'
  | 'steal'
  | 'ultimate'
  | 'golem'
  | 'shift'
  | 'null';
function move(
  name: string,
  shape: Shape,
  r: number,
  damage: number,
  warn = 1.15,
  repeats = 1
) {
  const cost =
    shape === 'ultimate' ? 45 : name.startsWith('OVERLORD ') ? 24 : 10;
  return { name, shape, r, damage, warn, repeats, cost };
}
export type Pattern = ReturnType<typeof move>;
export const patterns = [
  [
    [
      move('GUARDIAN PUNCH', 'arc', 5, 18, 0.95),
      move('SHIELD BASH', 'arc', 6, 20),
      move('GROUND SLAM', 'disc', 6, 19, 1.4),
      move('IRON CHARGE', 'dash', 14, 22, 1.6),
    ],
    [
      move('DOUBLE PUNCH', 'arc', 6, 16, 1.2, 2),
      move('SHIELD RUSH', 'dash', 16, 23, 1.4),
      move('METAL REPEL', 'disc', 9, 14),
      move('CRANE DROP', 'target', 4, 18, 1.8),
    ],
    [
      move('RAGE SLAM', 'disc', 7, 17, 1.35, 2),
      move('ARM SWEEP', 'arc', 8, 24),
      move('IRON WAVE', 'disc', 10, 20, 1.6),
      move('LAST CHARGE', 'dash', 19, 26, 1.6),
    ],
  ],
  [
    [
      move('SCRAP THROW', 'throw', 20, 16),
      move('BEHEMOTH SLAM', 'disc', 7, 22, 1.45),
      move('IRON SWEEP', 'arc', 7, 19),
      move('SCRAP CHARGE', 'dash', 15, 20, 1.5),
    ],
    [
      move('RECONSTRUCTION', 'heal', 14, 0, 2.5),
      move('SCRAP SHIELD', 'shield', 6, 12),
      move('WRECK THROW', 'throw', 22, 22, 1.5),
      move('CRUSHER', 'target', 4, 18, 1.8),
    ],
    [
      move('ROLLING SCRAP', 'throw', 22, 22),
      move('SCRAP STORM', 'disc', 9, 18, 1.4, 2),
      move('AVALANCHE', 'target', 5, 23, 1.8),
      move('SCRAP APOCALYPSE', 'ultimate', 12, 23, 2.6, 3),
    ],
  ],
  [
    [
      move('NULL FIELD', 'null', 5, 9),
      move('ENERGY BEAM', 'line', 25, 18),
      move('PHASE SHIFT', 'shift', 3, 10),
      move('GRAVITY PUSH', 'disc', 8, 14),
    ],
    [
      move('POLARITY PULSE', 'pull', 12, 12),
      move('LOW GRAVITY', 'target', 5, 13),
      move('POLARITY SHIFT', 'disc', 10, 18),
      move('JAMMER', 'null', 6, 10),
    ],
    [
      move('PHASE BURST', 'target', 4, 17, 1.45, 2),
      move('MOVING NULL', 'null', 5, 12),
      move('ENERGY BARRAGE', 'line', 27, 16, 1.4, 3),
      move('ZERO FIELD COLLAPSE', 'ultimate', 13, 20, 2.6, 3),
    ],
  ],
  [
    [
      move('THUNDER FIST', 'arc', 6, 22),
      move('ELECTRIC SLAM', 'disc', 7, 20),
      move('ENERGY ARC', 'line', 24, 19),
      move('THUNDER CHARGE', 'dash', 16, 24, 1.5),
    ],
    [
      move('CHARGED THROW', 'throw', 24, 20),
      move('ENERGY ORBS', 'line', 23, 15, 1.4, 3),
      move('SURGE', 'target', 4, 18),
      move('REACTOR ABSORPTION', 'shield', 7, 13, 1.5),
    ],
    [
      move('SURGE STORM', 'target', 6, 19, 1.6, 2),
      move('DISCHARGE', 'disc', 11, 20, 1.55, 2),
      move('CHARGED WRECK', 'throw', 25, 24),
      move('THUNDER CATASTROPHE', 'ultimate', 14, 24, 2.7, 3),
    ],
  ],
  [
    [
      move('OVERLORD PULL', 'pull', 13, 12),
      move('MAGNETIC VOLLEY', 'throw', 24, 17),
      move('HEAVY STRIKE', 'arc', 7, 23),
      move('MAGNET DASH', 'dash', 15, 21, 1.3),
      move('COUNTER REPEL', 'disc', 8, 17),
    ],
    [
      move('METAL THEFT', 'steal', 14, 0, 2.2),
      move('OVERLORD SHIELD', 'shield', 6, 13),
      move('REPULSION STORM', 'disc', 10, 19, 1.5, 2),
      move('MAGNETIC LOCK', 'null', 5, 12),
    ],
    [
      move('OVERLORD HAMMER', 'target', 5, 24, 1.7),
      move('OVERLORD BLADE', 'arc', 9, 22, 1.2, 2),
      move('OVERLORD SPHERE', 'dash', 18, 25, 1.6),
      move('OVERLORD FIST', 'arc', 7, 19, 1.1, 2),
      move('OVERLORD GOLEM', 'golem', 4, 18, 1.6),
    ],
    [
      move('TITAN CRUSH', 'target', 6, 26, 1.7),
      move('MAGNETIC CATACLYSM', 'disc', 11, 19, 1.6, 2),
      move('CORE DOMINATION', 'null', 6, 17),
      move('GRAVITY STORM', 'pull', 14, 16, 1.7),
      move('TITAN PURSUIT', 'dash', 20, 25, 1.5),
      move('FINAL OVERDRIVE', 'ultimate', 15, 25, 2.85, 3),
    ],
  ],
];
export const device = ['방패', '흡수기', '제어 링', '충전 코일', '자기장 장치'];
export const parts = [
  '머리',
  '가슴',
  '후면',
  '왼팔',
  '오른팔',
  '다리',
  '장치',
  '코어',
];
export const zoneTargets = ['target', 'shift', 'null', 'golem'];
export const linear = ['dash', 'line', 'throw'];

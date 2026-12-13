export const families = [
  'MAGNET POWER',
  'OVERDRIVE',
  'IRON DEFENSE',
  'HYPER MOBILITY',
  'TITAN MASTER',
  'GOLEM COMMANDER',
  'ENERGY CORE',
  'METAL DOMINION',
];
export const builds = [
  'MAGNET EMPEROR',
  'CHAIN APOCALYPSE',
  'IRON FORTRESS',
  'LIGHTNING STRIKER',
  'TITAN DESTROYER',
  'GOLEM COMMANDER',
  'ENDLESS CORE',
  'ARENA DOMINATOR',
];
export const rarities = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'];
export const weights = [
  [60, 30, 9, 1],
  [45, 35, 17, 3],
  [35, 35, 24, 6],
  [25, 35, 30, 10],
  [20, 30, 35, 15],
];
export const ranks = ['', 'SPECIALIST', 'MASTER', 'GRAND MASTER'];
export const focuses = [
  '인력 출력',
  '폭발 피해',
  '방어막 내구 효율',
  '이동 속도',
  '거대 무기 피해',
  '골렘 피해',
  '에너지 회복',
  '구조물 피해',
];
export const unlocks: Record<string, string> = {
  giant: '골렘 누적 100기 처치',
  apocalypse: '연쇄 6단계 달성',
  dominion: '구조물 누적 100개 파괴',
  fortress: '완벽 방어 누적 50회',
};
const definitions = [
  ['force', 'MAGNET FORCE', '인력 출력 레벨당 15% 증가'],
  ['range', 'WIDE FIELD', '금속 탐색 범위 레벨당 10% 증가'],
  ['capacity', 'MASS CONTROL', '최대 총 제어 질량 레벨당 20% 증가'],
  ['launch', 'HYPER LAUNCH', '금속 발사 충격량 레벨당 15% 증가'],
  ['slots', 'MULTI CAPTURE', '최대 제어 금속 개수 2개 증가'],
  [
    'sovereign',
    'METAL SOVEREIGN',
    '개별 한도 150kg 이상. 일제 발사 시 중량에 따라 충격 피해 최대 35% 증가',
  ],
  ['burst', 'BURST POWER', '자기장 직접 폭발 피해 15% 증가'],
  ['radius', 'EXPANSION FIELD', '폭발 반경 10% 증가'],
  ['charge', 'QUICK CHARGE', '최대 충전 시간 20% 감소'],
  ['vortex', 'VORTEX FORCE', '소용돌이 시간과 견인력 20% 증가'],
  ['depth', 'CHAIN MASTER', '최대 연쇄 단계 2단계 증가'],
  [
    'apocalypse',
    'MAGNETIC APOCALYPSE',
    '최대 충전 Q 후 0.42초 뒤 위력 45%의 충격파 1회',
  ],
  ['armor', 'HARDENED METAL', '방어막 금속의 유효 내구도 15% 강화'],
  ['upkeep', 'EFFICIENT SHIELD', '방어막 유지 비용 10% 감소'],
  ['form', 'FAST FORMATION', '방어막 형성 및 보충 시간 20% 감소'],
  ['perfect', 'PERFECT TIMING', '완벽 방어 인정 시간 0.08초 증가'],
  ['counter', 'COUNTER MASTER', '반격 충전과 피해 20% 증가'],
  [
    'fortress',
    'ABSOLUTE FORTRESS',
    '마지막 방패 금속이 파손될 때 1 내구로 버티며 반발. 재사용 35초',
  ],
  ['speed', 'MAGNET SPEED', '기본 이동 속도 8% 증가'],
  ['accel', 'RAPID ACCELERATION', '가속과 방향 전환 15% 증가'],
  ['grapple', 'GRAPPLE EXTENSION', '자기장 견인 거리 20% 증가'],
  ['dash', 'DOUBLE REPULSION', '최대 반발 회피 횟수 1회 증가'],
  ['aerial', 'AIR STRIKER', '공중 또는 고속 공격 피해 20% 증가'],
  [
    'lightning',
    'LIGHTNING MAGNET',
    '정상 견인 도착 시 반경 5m에 충격. 재사용 4초',
  ],
  ['titan', 'TITAN STRENGTH', '직접 조종하는 거대 무기 피해 12% 증가'],
  ['durability', 'REINFORCED ASSEMBLY', '조립체의 유효 내구도 15% 증가'],
  ['build', 'INSTANT ASSEMBLY', '무기 조립 시간 25% 감소'],
  ['lifetime', 'TITAN ENDURANCE', '거대 무기 최대 유지 시간 25% 증가'],
  ['rebirth', 'WEAPON REBIRTH', '분해 후 재포획 범위와 유지 시간 20% 증가'],
  [
    'awakening',
    'TITAN AWAKENING',
    '기존 공격과 재사용 시간으로 각 무기의 고유 추가 타격 해금',
  ],
  ['golem', 'GOLEM POWER', '골렘 공격력 15% 증가'],
  ['golemHP', 'GOLEM ARMOR', '골렘의 유효 내구도 20% 증가'],
  ['agility', 'GOLEM AGILITY', '골렘 이동과 반응 15% 증가'],
  ['drain', 'GOLEM EFFICIENCY', '골렘 유지 에너지 소비 20% 감소'],
  ['guardian', 'GUARDIAN PROTOCOL', '골렘 차단 반경 15% 증가와 포격 유도'],
  [
    'giant',
    'TITAN GOLEM',
    '골렘 100kg 이상, 7개 이상 조립 시 대형화와 강타. 부족하면 기본 골렘',
  ],
  ['energy', 'EXPANDED CORE', '최대 자기장 에너지 15 증가'],
  ['hp', 'NANO ARMOR', '최대 체력 10 증가'],
  ['regen', 'FAST RECHARGE', '자연 에너지 회복 속도 20% 증가'],
  ['heat', 'HEAT RESISTANCE', '과부하 증가량 15% 감소'],
  ['emergency', 'EMERGENCY RECOVERY', 'HP 25% 이하에서 15 회복. 재사용 45초'],
  [
    'infinite',
    'INFINITE CORE',
    '처치 +2, 엘리트 +5, 완벽 방어 +3, 연쇄 +1 에너지. 초당 최대 10',
  ],
  ['structure', 'STRUCTURE BREAKER', '파괴 가능 구조물 피해 20% 증가'],
  ['tear', 'RAPID TEARING', '금속 구조물 분리 시간 15% 감소'],
  ['scrap', 'SCRAP EFFICIENCY', '잔해 포획 출력 20% 증가'],
  ['collapse', 'COLLAPSE MASTER', '붕괴 충돌 피해 20% 증가'],
  ['recycle', 'RECYCLING EXPERT', '잔해 내구 소모 20% 감소'],
  [
    'dominion',
    'ARENA DOMINATOR',
    '직접 대형 구조물 파괴 시 근처 잔해를 1.5초 견인. 재사용 6초',
  ],
] as const;
export type Id = (typeof definitions)[number][0];
export type Levels = Partial<Record<Id, number>>;
export const combos: { id: string; needs: Id[]; effect: string }[] = [
  {
    id: 'MAGNETIC ARTILLERY',
    needs: ['capacity', 'launch'],
    effect: '중량 금속 충돌 피해 강화',
  },
  {
    id: 'CHAIN DISASTER',
    needs: ['depth', 'structure'],
    effect: '환경 연쇄 공격 효율 증가',
  },
  {
    id: 'PERFECT STORM',
    needs: ['counter', 'burst'],
    effect: '반격 연계 폭발 강화',
  },
  {
    id: 'IRON CYCLONE',
    needs: ['slots', 'armor'],
    effect: '회전 방어막 근접 공격 강화',
  },
  {
    id: 'TITAN REBIRTH',
    needs: ['rebirth', 'scrap'],
    effect: '무기 분해 후 재포획 효율 증가',
  },
  {
    id: 'CORE OVERDRIVE',
    needs: ['regen', 'charge'],
    effect: '충전 공격 에너지 효율 증가',
  },
  {
    id: 'AERIAL DESTRUCTION',
    needs: ['aerial', 'radius'],
    effect: '공중 자기장 폭발 강화',
  },
  {
    id: 'GUARDIAN FORCE',
    needs: ['guardian', 'counter'],
    effect: '골렘 보호 행동 효율 증가',
  },
  {
    id: 'MOBILE FORTRESS',
    needs: ['grapple', 'upkeep'],
    effect: '고속 이동 중 방어막 안정성 증가',
  },
  {
    id: 'TITAN COMMAND',
    needs: ['golem', 'durability'],
    effect: '골렘 공격 및 방어 균형 강화',
  },
  {
    id: 'METAL RAMPAGE',
    needs: ['collapse', 'titan'],
    effect: '거대 무기의 환경 충돌 강화',
  },
  {
    id: 'MAGNETIC SUSTAIN',
    needs: ['heat', 'drain'],
    effect: '지속형 자기장 능력 효율 증가',
  },
];
export const cards = definitions.map(([id, name, description], i) => {
  const family = Math.floor(i / 6),
    tier = [0, 0, 1, 1, 2, 3][i % 6],
    max = [5, 3, 2, 1][tier];
  return {
    id,
    name,
    description,
    family,
    tier,
    max,
    icon: ['↯', '◎', '⬡', '➤', '✦', '▣', '◈', '⚙'][family],
    unlock: unlocks[id],
    requires: tier === 3 ? '같은 계열 3종 이상 · 희귀 또는 영웅 포함' : '',
    links: combos.filter((c) => c.needs.includes(id)),
    conflicts: [] as Id[],
    stack: tier === 3 ? 'unique' : 'add',
    target: families[family],
    trigger: [
      '포획·발사',
      '폭발',
      '방어',
      '이동',
      '조립·타격',
      '골렘',
      '생존',
      '파괴',
    ][family],
  };
});
export type Card = (typeof cards)[number];
export const lookup = Object.fromEntries(cards.map((c) => [c.id, c])) as Record<
  Id,
  Card
>;
export const extras = ['restore', 'points'] as const;
export type Choice = Id | (typeof extras)[number];
export const trials = [
  'UPGRADE FLOW',
  'RARITY DISTRIBUTION',
  ...builds,
  'SYNERGY MASTER',
  'FULL EVOLUTION CAMPAIGN',
  'ENDLESS EVOLUTION',
];

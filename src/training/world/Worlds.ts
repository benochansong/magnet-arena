import { catalog } from '../GameConfig.ts';
import {
  designs,
  type Kind,
  type Site,
} from '../destruction/DestructionConfig.ts';
export const names = [
  'ABANDONED FACTORY',
  'SCRAP CITY',
  'MAGNET LAB',
  'THUNDER REACTOR',
  'THE CORE',
];
export const accents = [0xff8835, 0xffbf59, 0x98a1ff, 0xffdf48, 0xff3764];
export const backgrounds = [0x172529, 0x392620, 0x161938, 0x081632, 0x230b24];
export const tones = [0x794539, 0x975028, 0x526d91, 0x26517b, 0x612247];
export const quotas = [
  [25, 20, 8],
  [20, 30, 15],
  [30, 20, 8],
  [25, 25, 12],
  [30, 30, 15],
];
export const icons = ['⚙', '⬢', '⊕', 'ϟ', '◎'];
export const hints = [
  '산업 자재 · 운송 벨트와 크레인 낙하',
  '차량 잔해 · 압축기와 자석 크레인',
  '실험 합금 · 증폭, 극성 반전과 저중력',
  '터빈 부품 · 방전, 과부하와 냉각',
  '코어 장갑 · 회전 발판과 중앙 파동',
];
export const missions = [
  'FACTORY DEFENSE',
  'SCRAP HARVEST',
  'MAGNETIC EXPERIMENT',
  'REACTOR CONTAINMENT',
  'CORE SURVIVAL',
];
export const trials = [
  'FACTORY DESTRUCTION',
  'SCRAP CITY WAR',
  'MAGNETIC EXPERIMENT',
  'THUNDER STORM',
  'CORE INSTABILITY',
  'DYNAMIC NAVIGATION',
  'ARENA TRANSITION',
  'WORLD SURVIVAL',
  'FULL WORLD CAMPAIGN',
];
const stock = [
  '기어,금속 상자,드럼통,철판,파이프,철골 빔,산업용 모터,기계 장갑판,크레인 잔해,선반 프레임',
  '합금 휠,차량 문짝,보닛,배기 파이프,컨테이너 패널,차량 프레임,자동차 엔진,압축 고철 블록,자동차 잔해,대형 철골',
  '실험 구체,실험 큐브,합금 패널,합금 연결부,제어판,금속 실린더,코어 케이스,연구 장갑판,실험 장비 잔해,자기장 외장판',
  '배관,케이블 덮개,코일,터빈 날개,에너지 케이스,장갑판,발전기 외장,기계 모터,발전기 잔해,강화 프레임',
  '링 부품,제어 패널,로봇 장갑,강화 철골,회로 케이스,에너지 장치,기계 모터,코어 장갑판,초중량 합금,플랫폼 잔해',
].map((s) => s.split(','));
export function resources(i: number) {
  const [light, medium, large] = quotas[i];
  // Distribute all three weight classes through the spiral, keeping two heavy pickups outside.
  const list = Array.from({ length: light + medium + large - 2 }, (_, k) => k);
  const order = [...list].sort((a, b) => ((a * 0.618) % 1) - ((b * 0.618) % 1));
  const specs = list.map((k) => {
    const j = order[k],
      index =
        j < light
          ? j % 5
          : j < light + medium
            ? 5 + ((j - light) % 5)
            : 10 + ((j - light - medium) % 3);
    return catalog[index];
  });
  specs.splice(44, 0, catalog[13], catalog[14]);
  return specs.map((spec, k) => ({
    ...spec,
    name: stock[i][
      spec.mass <= 5 ? k % 4 : spec.mass <= 25 ? 4 + (k % 3) : 7 + (k % 3)
    ],
    parts: spec.parts.map((p, n) => ({ ...p, color: n ? p.color : tones[i] })),
  }));
}
type SiteRow = [Kind, number, number, string];
const plans: SiteRow[][] = [
  [
    ['crane', 0, -10, '화물 크레인'],
    ['machine', -6, 1, '생산 설비'],
    ['rack', 6, 1, '산업용 선반'],
    ['frame', -6, 9, '운반 프레임'],
    ['pipes', 6, 9, '냉각관'],
    ['column', -15, 3, '기둥'],
    ['rack', 15, 3, '적재대'],
    ['machine', 0, -16, '모터 공장'],
  ],
  [
    ['rack', -6, -6, '고철 더미'],
    ['container', -6, 1, '폐차 차체'],
    ['container', 6, 1, '수송 컨테이너'],
    ['frame', -15, 7, '자석 크레인'],
    ['wall', -6, 8, '고철 더미'],
    ['container', 6, 9, '폐차 적층대'],
    ['container', 15, -6, '장갑 화물칸'],
    ['door', 15, 6, '화물 게이트'],
    ['rack', 6, -6, '차량 적재대'],
  ],
  [
    ['generator', 0, -10, '극성 장치'],
    ['column', -7, -6, '연구 챔버'],
    ['column', 7, -6, '실험 챔버'],
    ['barrier', -7, 7, '합금 패널'],
    ['barrier', 7, 7, '차폐판'],
    ['bench', 0, 11, '연구 장비'],
    ['machine', 16, 2, '에너지 공급기'],
    ['bench', -16, 2, '분석 장비'],
  ],
  [
    ['generator', -6, -5, '주 발전기'],
    ['pipes', 6, -5, '유도 코일'],
    ['machine', 14, 7, '터빈'],
    ['generator', 6, 8, '전력 공급기'],
    ['frame', -16, 8, '송전 구조물'],
    ['pipes', -16, -7, '코일'],
    ['machine', 0, -15, '보조 터빈'],
    ['column', 16, -7, '변압기'],
  ],
  [
    ['wall', -7, -7, '코어 장갑판'],
    ['frame', 7, -7, '자기장 링'],
    ['platform', -7, 10, '보조 플랫폼'],
    ['door', 7, 10, '금속 장벽'],
    ['generator', 0, -15, '중앙 제어기'],
    ['wall', -16, 2, '링 차폐판'],
    ['wall', 16, 2, '링 차폐판'],
    ['platform', -16, -9, '연결 발판'],
    ['machine', 16, 9, '제어 모터'],
  ],
];
export function sitesFor(i: number): Site[] {
  return plans[i].map(([kind, x, z, name]) => {
    const src = designs[kind];
    return {
      kind,
      x,
      z,
      design: {
        ...src,
        name,
        parts: src.parts.map((p, k) => ({
          ...p,
          shape: { ...p.shape, color: k % 3 === 0 ? accents[i] : tones[i] },
        })),
      },
    };
  });
}
export function gates(i: number) {
  return Array.from({ length: 16 }, (_, k) => {
    const angle = ((k + i * 0.31) * Math.PI) / 8;
    return [Math.cos(angle) * 21, Math.sin(angle) * 21];
  });
}

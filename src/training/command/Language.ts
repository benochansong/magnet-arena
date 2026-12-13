import { read, save } from './Profile.ts';
export const prefKey = 'magnet-arena:interface';
export const prefs = read(prefKey);
export const tr = (ko: string, en: string) => (prefs.lang === 'en' ? en : ko);
export function storePrefs() {
  save(prefKey, { ...prefs, version: 1 });
}
export const lab = new URLSearchParams(location.search).has('demo');
export const link = (mode: string) => '?mode=' + mode + (lab ? '&demo=1' : '');
export const visuals = import.meta.glob('./models/*.webp', {
  query: '?inline',
  import: 'default',
  eager: true,
}) as Record<string, string>;
export const img = (id: string) => visuals['./models/' + id + '.webp'];
export const controls = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
  'ShiftLeft',
  'Space',
  'KeyC',
  'KeyG',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'KeyE',
  'KeyV',
  'KeyQ',
  'KeyB',
  'KeyR',
  'KeyT',
  'KeyI',
];
export const labels = [
  '앞|Forward',
  '왼쪽|Left',
  '뒤|Back',
  '오른쪽|Right',
  '질주|Sprint',
  '견인|Grapple',
  '회피|Dodge',
  '도약|Vault',
  '인력 모드|Pull mode',
  '단발|Single',
  '연사|Rapid',
  '산탄|Spread',
  '중량|Heavy',
  '일제|Volley',
  '방어막|Shield',
  '방어 형태|Shield type',
  '폭발|Burst',
  '폭발 모드|Burst type',
  '조립|Assembly',
  '설계도|Blueprint',
  '현재 성장|Build',
];
export const allowed = (v: string) =>
  /^(Key[A-Z]|Digit[0-9]|ShiftLeft|Space)$/.test(v);
export function mapping(raw: unknown) {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object')
    for (const k of controls) {
      const v = (raw as Record<string, string>)[k];
      out[k] = typeof v === 'string' && allowed(v) ? v : k;
    }
  if (new Set(Object.values(out)).size !== controls.length) return {};
  return out;
}
prefs.keys = mapping(prefs.keys);
export const key = (code: string): string => prefs.keys[code] ?? code;
export const keyName = (code: string) =>
  key(code)
    .replace(/^(Digit|Key)/, '')
    .replace('ShiftLeft', 'Shift');
export function action(code: string) {
  const id = code === 'ShiftRight' ? 'ShiftLeft' : code;
  return (
    controls.find((k) => key(k) === id) ?? (controls.includes(id) ? '' : id)
  );
}
export function remap(k: string, v: string) {
  const other = controls.find((a) => key(a) === v);
  if (!allowed(v) || !controls.includes(k)) return false;
  if (other) prefs.keys[other] = key(k);
  prefs.keys[k] = v;
  storePrefs();
  return true;
}
export function keyLabel(text: string) {
  if (prefs.swap === true)
    text = text.replace(
      /좌클릭|우클릭|LMB|RMB/g,
      (k) =>
        (
          ({
            좌클릭: '우클릭',
            우클릭: '좌클릭',
            LMB: 'RMB',
            RMB: 'LMB',
          }) as Record<string, string>
        )[k]
    );
  return text
    .replace(/\b(Shift|Space|WASD|[WASDFCGVEQBRTI])\b/g, (a) =>
      a === 'WASD'
        ? [...a].map((s) => keyName('Key' + s)).join('')
        : keyName(
            a === 'Shift' ? 'ShiftLeft' : a === 'Space' ? 'Space' : 'Key' + a
          )
    )
    .replace(
      '1–5',
      controls.slice(9, 14).some((k) => key(k) !== k)
        ? controls.slice(9, 14).map(keyName).join('/')
        : '1–5'
    );
}
export const words: Record<string, string> = {
  흡수기: 'Absorber',
  '제어 링': 'Control ring',
  '충전 코일': 'Charge coil',
  '자기장 장치': 'Field generator',
  '발사 모드': 'Fire mode',
  '방어막 보충': 'Replenish shield',
  전멸시키기: 'Eliminate all enemies',
  생존: 'Survive',
  '아군 코어 방어': 'Defend allied core',
  전멸: 'Eliminate all',
  보너스: 'Bonus',
  '초 이내': 's remaining',
  '시간 초과': 'Time expired',
  '표적 우선 제거 후 전멸': 'Eliminate marked target first, then all others',
  '표적 제거 완료': 'Target eliminated',
  '이후 잔여 적 정리': 'then eliminate remaining enemies',
  '잔여 적 정리': 'Eliminate remaining enemies',
  '증원 종료': 'Reinforcements ended',
  '자유 훈련 · 장치 버튼으로 환경 전환': 'Practice · toggle arena devices',
  '다음 구역': 'Next zone',
  작전: 'Mission',
  '강화 선택': 'Select upgrade',
  '미션 보너스': 'Mission bonus',
  '가한 피해': 'Damage dealt',
  '받은 피해': 'Damage taken',
  '주력 발사': 'Top attack',
  '주력 무기': 'Top weapon',
  '신규 최고 기록': 'New record',
  전설: 'Legendary',
  수집: 'Collect',
  재활용: 'Recycle',
  '최단 기록': 'Best time',
  '보스 전투 기록': 'Boss reports',
  '처치 수': 'Kills',
  재조립: 'Rebuild',
  '연쇄 공격': 'Chain attack',
  '장갑 소진 · 전투 피해': 'Armor depleted in combat',
  '아군 에너지 코어 파괴': 'Allied energy core destroyed',
  '아직 없음': 'None yet',
  '완벽 방어': 'Perfect guard',
  계열: 'Family',
  투자: 'Invested',
  획득: 'Obtained',
  '반복 포함': 'Including repeats',
  엘리트: 'Elite',

  그래픽: 'Graphics',
  음향: 'Audio',
  조작키: 'Bindings',
  게임플레이: 'Gameplay',
  접근성: 'Accessibility',
  '전체 화면': 'Fullscreen',
  '기본 키 복원': 'Restore keys',
  '전체 기록 삭제': 'Erase records',
  '설정 초기화': 'Reset settings',
  히트스톱: 'Hit stop',
  '시야 확대': 'Dynamic zoom',
  속도선: 'Speed lines',
  '방어막 자동 보충': 'Auto refill',
  '방어막 잔상과 섬광': 'Shield trails',
  '폭발 입자와 섬광': 'Burst effects',
  '타격 정지 강도': 'Hit stop strength',
  튜토리얼: 'Tutorial',
  '길게 눌러 선택': 'Hold to select',

  '메인 메뉴': 'Main menu',
  '다음 웨이브 시작': 'Launch next wave',
  '환경 설정': 'Settings',
  일시정지: 'Paused',
  클래식: 'Classic',
  계속하기: 'Resume',
  화면: 'Screen',
  조작법: 'Controls',
  '전투 시작': 'Deploy',
  '다시 도전': 'Restart',
  '난이도 변경': 'Difficulty',
  재도전: 'Retry',
  '저장 제외': 'Unranked',
  '최고 기록 갱신': 'Personal best',
  '기록 저장 완료': 'Saved locally',
  '연습 기록': 'Practice',
  '전투 테스트': 'Combat tests',
  '경기장 자유 훈련': 'Free practice',
  '진행 테스트': 'Test scenarios',
  '기본 능력': 'Base kit',
  '캠페인 권장치': 'Recommended kit',
  '정식 최고 기록에 반영되지 않습니다.': 'No official score.',
  '훈련 전용': 'Practice only',
  제련소: 'Foundry',
  '자기장 시험장': 'Training range',
  훈련장: 'Training',
  '시험 점수': 'Score',
  '전투 점수': 'Score',
  '남은 시간': 'Time left',
  '자기장 에너지 부족': 'Not enough energy',
  '금속 개수 부족': 'Collect more metal',
  '자기장 에너지': 'Energy',
  과부하: 'Heat',
  충전: 'Charge',
  장갑: 'Armor',
  체력: 'Health',
  '제어 금속': 'Metals',
  '총 질량': 'Mass',
  '제어 질량': 'Mass',
  조립: 'Assemble',
  분해: 'Disassemble',
  설계도: 'Blueprint',
  회피: 'Dodge',
  도약: 'Vault',
  질주: 'Sprint',
  견인: 'Grapple',
  인력: 'Pull',
  '정밀 단발': 'Single',
  '고속 연사': 'Rapid',
  '중량 발사': 'Heavy',
  '일제 발사': 'Volley',
  산탄: 'Spread',
  자동: 'Auto',
  정밀: 'Precision',
  집중: 'Focus',
  전환: 'Cycle',
  선택: 'Select',
  설정: 'Settings',
  방어막: 'Shield',
  반격: 'Counter',
  준비: 'Ready',
  '방어 중': 'Guarding',
  활성: 'Active',
  성장: 'Build',
  메뉴: 'Menu',
  최고: 'Best',
  잔여: 'Left',
  처치: 'Kills',
  대기: 'Standby',
  보스: 'Boss',
  정비: 'Refit',
  적군: 'Hostiles',
  '모든 적 제거': 'Eliminate all enemies',
  파괴: 'Destroyed',
  회수: 'Salvage',
  연쇄: 'Chain',
  회복: 'Recovery',
  조작: 'Controls',
  피해: 'Damage',
  금속: 'Metal',
  시너지: 'Synergy',
  진화: 'Evolution',
  완료: 'Complete',
  기본: 'Default',
  닫기: 'Close',
  '다시 뽑기': 'Reroll',
  '시간 정지': 'Time paused',
  없음: 'None',
  최대: 'Max',
  대상: 'Target',
  에너지: 'Energy',
  약점: 'Weak point',
  무기: 'Weapon',
  단계: 'Stage',
  이동: 'Move',
  좌클릭: 'LMB',
  우클릭: 'RMB',
  유지: 'Hold',
  발사: 'Fire',
  분리: 'Detach',
  폭발: 'Burst',
  저중력: 'Low gravity',
  간섭: 'Interference',
  증폭: 'Amplify',
  '극성 전환': 'Polarity shift',
  방전: 'Discharge',
  냉각: 'Cooling',
  '이동 장벽': 'Moving wall',
  '회전 발판': 'Turntable',
  압축기: 'Crusher',
  '운송 벨트': 'Conveyor',
  '크레인 낙하': 'Crane drop',
  '설비 붕괴': 'Collapse',
  '피해량 숫자': 'Damage values',
  '슬로 모션': 'Slow motion',
  '동작 줄이기': 'Reduced motion',
  '음향 믹서': 'Audio mixer',
  그림자: 'Shadows',
  '그래픽 품질': 'Quality',
  '파티클 밀도': 'Particle density',
  해상도: 'Resolution',
  배경음악: 'Music',
  환경음: 'Ambience',
  인터페이스: 'Interface',
  플레이어: 'Player',
  시설: 'Facilities',
  충돌: 'Impacts',
  음량: 'Volume',
  음소거: 'Mute',
  '타격 섬광': 'Impact flashes',
  '카메라 흔들림': 'Screen shake',
  '예상 궤적': 'Aim guide',
  표시: 'Display',
  경기장: 'Arena',
  기록: 'Records',
  공격: 'Attack',
  방어: 'Defense',
  보충: 'Refill',
  '파괴 가능': 'Destructible',
  중장갑: 'Titan',
  정찰: 'Scout',
  돌진: 'Striker',
  포격: 'Gunner',
  방패: 'Guard',
  드론: 'Drone',
  잔해: 'Debris',
  초: 's',
  회: '×',
  개: ' units',
  시작: 'Start',
  강화: 'Upgrade',
  '버려진 폐공장': 'Factory',
  '고철 도시': 'Scrap City',
  '자기장 연구소': 'Magnet Lab',
  '뇌전 발전소': 'Thunder Reactor',
  '중앙 통제 시설': 'The Core',
  건너뛰기: 'Skip',
  '이번 전투에 사용할 강화를 하나 선택하세요.':
    'Select one upgrade for this run.',
  '숫자키 1–3 또는 클릭': 'Press 1–3 or click',
  '훈련용 직접 적용': 'Practice grants',
  '최다 투자': 'Most invested',
  '신규 해금': 'New unlocks',
  '최종 빌드': 'Final build',
  '도전 기록만 저장 · 캠페인과 업적 제외':
    'Challenge records only. No campaign progress or achievements.',
};
const missing = new Set<string>();
let matcher: RegExp;
export function english(value: string) {
  if (!/[가-힣]/.test(value)) return value;
  matcher ??= new RegExp(
    Object.keys(words)
      .sort((a, b) => b.length - a.length)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|'),
    'g'
  );
  const text = value.replace(matcher, (w) => words[w]);
  if (
    import.meta.env.DEV &&
    /[가-힣]/.test(text) &&
    !missing.has(text) &&
    missing.size < 100
  ) {
    missing.add(text);
    console.debug('Missing translation', text);
  }
  return text;
}
const raw = new WeakMap<Text, { a: string; b: string }>();
function render(n: Node) {
  if (n instanceof Text) {
    const p = n.parentElement;
    if (
      !p ||
      p.closest('script,style,textarea') ||
      (p.closest('[data-native]') && !p.closest('#settings')) ||
      p.closest('#key-grid')
    )
      return;
    const old = raw.get(n),
      a = old && old.b === n.data ? old.a : n.data;
    if (!a.trim()) return;
    let b = tr(a, englishIfNeeded(a));
    if (p.matches('kbd') && /^[1-5]$/.test(a) && p.closest('#fire-modes'))
      b = keyName('Digit' + a);
    else if (
      p.closest(
        '#mobility,#training-guide,#guard,#burst-hud,#titan-keys,#build-info,#salvage,#settings>div>p,#bindings>p,#close-build'
      )
    )
      b = keyLabel(b);
    if (n.data !== b) {
      raw.set(n, { a, b });
      n.data = b;
    }
  } else if (n instanceof HTMLElement)
    for (const child of n.childNodes) render(child);
}
function englishIfNeeded(s: string) {
  return prefs.lang === 'en' ? english(s) : s;
}
let translateUpdates = false;
export function localize() {
  translateUpdates =
    prefs.lang === 'en' ||
    controls.some((k) => key(k) !== k) ||
    prefs.swap === true;
  document.documentElement.lang = tr('ko', 'en');
  render(document.body);
}
export function observe() {
  localize();
  new MutationObserver((items) => {
    // The default locale with stock keys already matches the source markup.
    if (!translateUpdates) return;
    for (const item of items) {
      if (item.type === 'characterData') render(item.target);
      else for (const node of item.addedNodes) render(node);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
  });
}

// Match source descriptions by card id so simulation data remains authoritative.
import { cards, combos } from '../evolution/Database.ts';
import { catalog } from '../GameConfig.ts';
const effects: Record<string, string> = {
  force: 'Pull force +15% per level',
  range: 'Search radius +10% per level',
  capacity: 'Total mass capacity +20% per level',
  launch: 'Launch impulse +15% per level',
  slots: 'Control two additional pieces',
  sovereign: 'Individual cap at least 150kg. Up to +35% volley damage by mass.',
  burst: 'Direct burst damage +15%',
  radius: 'Burst radius +10%',
  charge: 'Full charge time −20%',
  vortex: 'Vortex duration and pull +20%',
  depth: 'Maximum chain depth +2',
  apocalypse: 'A 45% aftershock follows a full burst after 0.42s.',
  armor: 'Effective shield durability +15%',
  upkeep: 'Shield upkeep −10%',
  form: 'Formation and refill time −20%',
  perfect: 'Perfect guard window +0.08s',
  counter: 'Counter charge and damage +20%',
  fortress:
    'The last shield piece survives at 1 durability and repels. 35s cooldown.',
  speed: 'Movement speed +8%',
  accel: 'Acceleration and turning +15%',
  grapple: 'Grapple range +20%',
  dash: 'Dodge charges +1',
  aerial: 'Airborne or high-speed damage +20%',
  lightning: 'Successful grapple arrivals shock within 5m. 4s cooldown.',
  titan: 'Piloted weapon damage +12%',
  durability: 'Effective assembly durability +15%',
  build: 'Assembly time −25%',
  lifetime: 'Maximum weapon duration +25%',
  rebirth: 'Recovery range and time after dismantling +20%',
  awakening: 'Unlock weapon-specific follow-up hits on the original cooldown.',
  golem: 'Golem damage +15%',
  golemHP: 'Effective golem durability +20%',
  agility: 'Golem movement and response +15%',
  drain: 'Golem energy use −20%',
  guardian: 'Interception radius +15% and attract artillery',
  giant: 'With 100kg and 7 parts, create a giant golem with a slam.',
  energy: 'Maximum energy +15',
  hp: 'Maximum health +10',
  regen: 'Natural recharge +20%',
  heat: 'Heat gain −15%',
  emergency: 'Restore 15 HP at 25% health or lower. 45s cooldown.',
  infinite:
    'Energy from kills +2, elites +5, perfect guards +3 and chains +1. Cap 10/s.',
  structure: 'Structural damage +20%',
  tear: 'Tearing time −15%',
  scrap: 'Salvage pulling power +20%',
  collapse: 'Collapse damage +20%',
  recycle: 'Salvage durability loss −20%',
  dominion:
    'Destroy a large structure directly to pull nearby debris for 1.5s. 6s cooldown.',
};
for (const c of cards) words[c.description] = effects[c.id];
combos.forEach(
  (c, i) =>
    (words[c.effect] =
      [
        'Heavy impact damage',
        'Environmental chains',
        'Counter burst power',
        'Orbit melee damage',
        'Recovery after dismantling',
        'Charged attack efficiency',
        'Airborne burst power',
        'Golem protection',
        'High-speed shield stability',
        'Golem offense and defense',
        'Weapon impact against structures',
        'Sustained field efficiency',
      ][i] + ' increased')
);
catalog.forEach(
  (c, i) =>
    (words[c.name] = [
      'Bolt pack',
      'Bearing',
      'Gear',
      'Fragment',
      'Pipe',
      'Plate',
      'Chair',
      'Crate',
      'Motor',
      'Barrel',
      'Barricade',
      'Beam',
      'Machinery',
      'Engine',
      'Car wreck',
      'Container',
    ][i])
);
Object.assign(words, {
  '골렘 누적 100기 처치': '100 golem kills',
  '연쇄 6단계 달성': 'Chain 6',
  '구조물 누적 100개 파괴': 'Destroy 100 structures',
  '완벽 방어 누적 50회': '50 perfect guards',
  '같은 계열 3종 이상 · 희귀 또는 영웅 포함':
    'Three different family upgrades including Rare or Epic',
  '좌클릭으로 수집 · T 설계도 전환 / 길게 눌러 선택 · R 조립 및 분해 · 우클릭 공격':
    'LMB collect · T cycle or hold to select · R assemble or dismantle · RMB attack',
  'WASD 이동 · 좌클릭 유지 인력 · 우클릭 발사':
    'WASD move · Hold LMB to pull · RMB launch',
  'G 인력 전환 · 1–5 공격 선택 · 중량 발사는 우클릭 충전 후 놓기':
    'G pull mode · 1–5 attack · Heavy shot releases on RMB up',
  'F 질주 · Shift 견인 · Space 견인 취소 또는 회피 · C 도약':
    'F sprint · Shift grapple · Space cancel or dodge · C vault',
  'E 방어막 · V 형태 전환 · 좌클릭 보충 · 우클릭 방어막 발사':
    'E shield · V formation · LMB refill · RMB launch',
  '반격 60 이상에서 5초 내 발사 · 지면 충격파는 도약으로 회피':
    'Counter at 60+ within 5s · Vault over ground waves',
  'B 폭발 전환 · Q를 놓아 방출 · 기본 모드에서 1.6초 유지하면 최대 충전':
    'B burst mode · Release Q to fire · Hold 1.6s in default mode for full power',
  '속도에 따른 시야 확대': 'Dynamic zoom',
  '이동 잔상과 속도선': 'Motion trails',
  '시나리오 선택': 'Scenarios',
  '앵커를 조준하세요': 'Aim at an anchor',
  위력: 'Power',
  내구: 'Durability',
  일반: 'Standard',
  방출: 'Release',
  '구조물 파괴': 'Demolition',
  '좌클릭 유지로 분리': 'Hold LMB to detach',
  '척력 준비': 'Repel ready',
  '공격 전환': 'Cycle attacks',
  '장갑 상태': 'Armor state',
  '자동 보충': 'Auto refill',
  '전력 질주': 'Sprint',
  '회복 중': 'Recovering',
  중량: 'Heavy',
  '제어 중': 'Held',
  '권장 강화': 'Recommended upgrades',
  '별도 기록 · 성장 제외': 'Separate records · no unlocks',
  '산업 자재 · 운송 벨트와 크레인 낙하':
    'Industrial stock · conveyors and crane drops',
  '차량 잔해 · 압축기와 자석 크레인': 'Wrecks · crushers and magnetic cranes',
  '실험 합금 · 증폭, 극성 반전과 저중력':
    'Alloys · amplification, reversal and low gravity',
  '터빈 부품 · 방전, 과부하와 냉각': 'Turbines · arcs, heat and cooling',
  '코어 장갑 · 회전 발판과 중앙 파동':
    'Core armor · rotating platforms and pulses',
  '보스와 성장 빌드를 골라 한 전투에 도전하세요. 보스의 공격 예고를 피하고 코어가 드러나면 집중 공격하세요.':
    'Choose one boss and a build. Avoid warning zones and focus on the exposed core.',
  '폐공장에서 중앙 통제 시설까지 25웨이브를 돌파하세요. 5웨이브마다 보스와 지원 부대가 등장합니다.':
    'Survive 25 waves from the factory to the core. A boss appears every five waves.',
  '생존하는 동안 전투가 계속됩니다. 31웨이브부터 난이도 상승이 제한됩니다.':
    'Fight as long as possible. Difficulty growth is capped from wave 31.',
  '좌클릭 유지로 금속 수집': 'Hold LMB to collect',
  '조립 및 분해': 'Assemble and dismantle',
  '이 브라우저': 'Local',
  미완주: 'Incomplete',
  콤보: 'Combo',
  점: ' pt',
  최단: 'Fastest',
  '남은 적': 'Remaining',
  '기록 제외': 'Unranked',
  '자유 훈련': 'Free practice',
  실패: 'Failed',
  성공: 'Success',
  '대기 중': 'Waiting',
  단발: 'Single',
  '폭발 전환': 'Cycle burst',
  '방어 형태 변경': 'Change formation',
  '테스트 목록': 'Tests',
  장애물: 'Obstacle',
  '현재 성장': 'Current build',
  '성장 정보': 'Build',
  능력: 'Ability',
  철판: 'Steel plate',
  주변: 'Nearby',
  포획: 'Capture',
  도전: 'Challenge',
  과열: 'Overheated',
  '잔여 시간': 'Time left',
  경고: 'Warning',
  '폭발 입자와 섬광': 'Burst particles and flashes',
  '강타 순간 정지 · 슬로 모션': 'Impact freeze and slow motion',
});

Object.assign(words, {
  '방어막 전개 중': 'Deploying shield',
  '형성 중': 'Forming',
  '방어 중': 'Guarding',
  '수동 보충': 'Manual refill',
  '반격 준비': 'Counter ready',
  재배치: 'Reforming',
  안정: 'Stability',
  '화물 크레인': 'Cargo crane',
  '생산 설비': 'Production line',
  '산업용 선반': 'Industrial rack',
  '운반 프레임': 'Carrier frame',
  냉각관: 'Coolant pipe',
  기둥: 'Column',
  적재대: 'Loading rack',
  '모터 공장': 'Motor plant',
  '고철 더미': 'Scrap heap',
  '폐차 차체': 'Car shell',
  '수송 컨테이너': 'Cargo container',
  '자석 크레인': 'Magnetic crane',
  '폐차 적층대': 'Wreck stack',
  '장갑 화물칸': 'Armored cargo bay',
  '화물 게이트': 'Cargo gate',
  '차량 적재대': 'Vehicle rack',
  '극성 장치': 'Polarity switch',
  '연구 챔버': 'Research chamber',
  '실험 챔버': 'Test chamber',
  '합금 패널': 'Alloy panel',
  차폐판: 'Shield plate',
  '연구 장비': 'Lab equipment',
  '에너지 공급기': 'Energy source',
  '분석 장비': 'Analyzer',
  '주 발전기': 'Main generator',
  '유도 코일': 'Induction coil',
  터빈: 'Turbine',
  '전력 공급기': 'Power supply',
  '송전 구조물': 'Power tower',
  코일: 'Coil',
  '보조 터빈': 'Auxiliary turbine',
  변압기: 'Transformer',
  '코어 장갑판': 'Core armor',
  '자기장 링': 'Magnetic ring',
  '보조 플랫폼': 'Auxiliary platform',
  '금속 장벽': 'Metal barrier',
  '중앙 제어기': 'Central controller',
  '링 차폐판': 'Ring shield',
  '연결 발판': 'Bridge',
  '제어 모터': 'Control motor',
  '운송 벨트': 'Conveyor',
  '크레인 낙하': 'Crane drop',
  '설비 붕괴': 'Machinery collapse',
  압축기: 'Crusher',
  '고철 눈사태': 'Scrap avalanche',
  증폭: 'Amplification',
  '극성 전환': 'Polarity shift',
  저중력: 'Low gravity',
  간섭: 'Interference',
  방전: 'Discharge',
  과부하: 'Overload',
  냉각: 'Cooling',
  '회전 발판': 'Rotating platform',
  '이동 장벽': 'Moving wall',
  '코어 파동': 'Core pulse',
});

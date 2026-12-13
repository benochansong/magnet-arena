# SURVIVAL WAR · 진행 규칙

시작 화면에서 CAMPAIGN 또는 ENDLESS를 선택하고 난이도를 고른다. 전투 중 난이도는 고정된다. 훈련장, 전투 테스트 및 기존 클래식 6웨이브는 별도 진입점과 점수를 사용한다.

## 전투 목록

표의 수량은 지원군을 포함한 누적 예산이다. 5개 구역의 시작 금속은 차례로 53, 65, 58, 62, 75개다. [경기장](ARENA_DESIGN.md)마다 자원과 환경이 달라진다. 5파마다 [전용 보스](BOSS_SYSTEM.md)를 상대하며 표의 첫 titan 슬롯이 보스다. 보스가 쓰러지면 추가 소환 예약을 취소한다. 살아 있는 지원군을 정리한 뒤 [강화 선택](UPGRADE_SYSTEM.md)과 결산을 거친다. 캠페인 25파는 엔딩으로 이어진다.

| 파 | 전투 | 예산 | 구성 | 미션 | 이벤트 |
|---:|---|---:|---|---|---|
| 1 | FIRST CONTACT | 4 | scout | EXTERMINATION | — |
| 2 | IRON HUNT | 6 | scout · striker | EXTERMINATION | — |
| 3 | CROSS FIRE | 8 | scout · gunner | TIME ATTACK | ENERGY SURGE |
| 4 | FACTORY ASSAULT | 10 | scout · gunner · striker · drone · guard · titan | ELITE HUNT | ELITE ALERT |
| 5 | IRON GUARDIAN | 5 | titan · scout · drone · gunner · striker | EXTERMINATION | — |
| 6 | SCRAP INVASION | 10 | scout · striker | MAGNETIC HARVEST | METAL RAIN |
| 7 | SHIELD WALL | 12 | guard · gunner | EXTERMINATION | EMERGENCY REINFORCEMENT |
| 8 | HEAVY IMPACT | 12 | titan · striker · scout | TIME ATTACK | ENERGY SURGE |
| 9 | SCRAP STORM | 15 | scout · gunner · striker · drone · guard · titan | SURVIVE | ELITE ALERT |
| 10 | SCRAP BEHEMOTH | 7 | titan · scout · drone · gunner · striker · guard | EXTERMINATION | — |
| 11 | LAB BREACH | 14 | gunner · drone | EXTERMINATION | EMERGENCY REINFORCEMENT |
| 12 | MAGNETIC RESISTANCE | 16 | scout · gunner · striker · drone · guard · titan | ELITE HUNT | ELITE ALERT |
| 13 | CONTAINMENT FAILURE | 18 | scout · gunner · striker · drone · guard · titan | MAGNETIC HARVEST | STRUCTURE FAILURE |
| 14 | EXPERIMENT X | 20 | scout · gunner · striker · guard · titan · drone | CORE DEFENSE | ENERGY SURGE |
| 15 | NULL FIELD | 9 | titan · scout · drone · gunner · striker · guard | EXTERMINATION | — |
| 16 | REACTOR ASSAULT | 18 | titan · striker · scout | EXTERMINATION | STRUCTURE FAILURE |
| 17 | THUNDER SWARM | 22 | scout · drone | SURVIVE | METAL RAIN |
| 18 | CHAIN CATASTROPHE | 24 | scout · gunner · striker · drone · guard · titan | MAGNETIC HARVEST | STRUCTURE FAILURE |
| 19 | CRITICAL OVERLOAD | 26 | scout · gunner · striker · drone · guard · titan | ELITE HUNT | ELITE ALERT |
| 20 | THUNDER COLOSSUS | 10 | titan · scout · drone · gunner · striker · guard | EXTERMINATION | ENERGY SURGE |
| 21 | CORE INVASION | 24 | scout · gunner · striker · guard · titan · drone | CORE DEFENSE | METAL RAIN |
| 22 | METAL APOCALYPSE | 28 | titan · striker · scout | TIME ATTACK | EMERGENCY REINFORCEMENT |
| 23 | MAGNETIC WAR | 30 | scout · drone | SURVIVE | ENERGY SURGE |
| 24 | TOTAL ANNIHILATION | 35 | scout · gunner · striker · drone · guard · titan | ELITE HUNT | ELITE ALERT |
| 25 | MAGNET OVERLORD | 12 | titan · scout · drone · gunner · striker · guard | EXTERMINATION | ENERGY SURGE |

## 생성과 복구

WaveDirector는 0.5초마다 생존 수, 대기 수, 체력, 에너지, 조립체, 금속, 공격 공백, 전투 시간, 플레이어 위치, 엘리트를 확인한다. BUILDUP → ASSAULT → PEAK → RELIEF 주기와 FINAL PUSH에 맞춰 투입 속도를 조절한다. 대기 수는 경고 중인 적을 포함한다. 적 능력치는 시작 시 확정한 데이터에 따른다.

외곽과 내부 격자를 순환하며 회당 최대 600지점을 탐색한다. 거리 12m 이상(중장갑 16m), 지면, 고정물과 가동 구조물의 경계, 위험 구역, 이동 경로, 금속, 로봇, 예약 지점을 검사한다. 1초 전 경고(엘리트 1.25초, 보스 1.5초) 후 재검사한다. 막히면 재예약하며 24회 연속 실패 시 원인을 표시하고 전투를 종료한다. 처치로 합산하지 않는다. 경기장 이탈, 비정상 고도, 공격 없이 7초간 정체된 적은 동일 객체와 HP를 유지한 채 경고 후 재배치한다.

| 난이도 | HP | 공격 | 이동 | 공격 간격 | 엘리트 빈도 | 동시 상한 | 정비 | 보급 | 점수 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| EASY | 0.8 | 0.7 | 0.9 | 1.2 | 0.6 | 18 | 15초 | 10 | 0.8 |
| NORMAL | 1 | 1 | 1 | 1 | 1 | 18 | 12초 | 8 | 1 |
| HARD | 1.15 | 1.2 | 1.05 | 0.9 | 1.35 | 25 | 10초 | 7 | 1.3 |
| NIGHTMARE | 1.3 | 1.4 | 1.1 | 0.8 | 1.7 | 25 | 8초 | 6 | 1.6 |

첫 웨이브 이후 한 파당 체력 +2%, 공격 +0.8%, 간격 −0.5%를 선형으로 적용한다. 증가분 상한은 캠페인 24단계, 무한 30단계다. 무한 모드는 26파부터 후반 편성과 미션을 순환하고 최대 42기까지 나눠 투입한다. 5파마다 선택한 경기장의 보스를 상대하고 같은 경기장을 재구성한다. 보스 능력치는 별도 보정을 적용한다. 6파마다 정비가 1초씩 최대 5초 단축된다. 하한은 6초다.

## 특성과 미션

- OVERCHARGED는 공격 간격 0.72배, 기본 피해 1.22배와 충전 발광을 준다. REINFORCED는 장갑 90과 중량 저항을 더하며 후면과 회복 동작에 취약하다.
- SWIFT는 이동 1.24배와 측면 회피, MAGNET RESISTANT는 자력 저항 최소 0.92를 적용한다.
- VOLATILE CORE는 코어 경고 후 반경 1.35배, 위력 1.6배로 연쇄한다. 기존 연쇄 깊이와 횟수 제한을 지킨다. REGENERATOR는 4초 무피격 후 최대 체력 30%까지 회복한다.
- COMMANDER는 10m 안 동료의 재공격 준비를 25% 가속한다. DISRUPTOR는 14m 안에서 2초 동안 인력 범위를 20% 줄이고 7초간 중복 발동하지 않는다. 16파부터 일부 엘리트는 두 특성을 조합한다.
- 전멸이 기본이다. SURVIVE는 종료 시 미생성 예산을 취소하고 잔여 적만 정리한다. CORE DEFENSE에서 정찰과 방패 적은 아군 코어를 노린다. 300 HP 소진 시 패배한다. ELITE HUNT는 표적을 마지막 적보다 먼저 처치할 때 보너스를 준다. TIME ATTACK은 제한 시간 내 전멸, MAGNETIC HARVEST는 서로 다른 금속 6개 확보가 보너스 조건이다.
- 증원 경고와 엘리트 경고는 예산 안에서 처리한다. METAL RAIN은 별도 금속 최대 6개, ENERGY SURGE는 8초 동안 초당 에너지 8을 제공한다. STRUCTURE FAILURE는 경고 기능이 있는 구조물을 골라 붕괴시킨다. 11파 이후 마지막 일행에는 FINAL ASSAULT가 추가될 수 있다.

## 상태와 보상

고정 물리 스텝에서 플레이어 사망, 코어 파괴, 클리어 순으로 판정한다. 대기 중이거나 살아 있는 적이 있으면 일반 전투는 계속된다. 클리어 시 남은 적 탄과 지연 코어 공격을 정리하고 HP 15, 에너지 25, 과열 −35를 한 번 적용한다. 같은 구역에서 가용 경·중량 금속이 12개 미만이면 정비 보급을 한 번 시행한다. 낙하분과 정비분은 개별 ID, 질량, 웨이브로 기록하며 합계 구역당 64개 이하로 제한한다. 정비 중에도 물리가 진행되므로 인력을 놓으면 기존 포획 유예 시간이 적용된다. 일반 전투 중 인력을 놓고 0.45초 이상 발사를 쉬면 포획을 유지하는 동안에도 에너지 회복과 냉각이 가능하다.

일반 정찰 100, 돌진 200, 포격 180, 방패 250, 중장갑 600, 드론 50점이다. 엘리트는 두 배, 보스는 2,000~10,000점이다. 클리어 250 + 웨이브 × 25, 스테이지 1,500, 미션 500, 무피격 300, 남은 HP × 2, 시간, 5연타 단위 콤보, 완벽 방어, 연쇄, 환경과 거대 무기 처치 보너스를 더한다. 원점수에 난이도 배율을 한 번 곱한다. 성적은 클리어, 진행도, 원점수, 미션, 피해 효율과 난이도로 산정한다. SSS 95, SS 85, S 72, A 55, B 35, 그 아래 C다. 결과의 세부 통계에서 산식을 확인할 수 있다.

Rewards는 실행·웨이브·이벤트·사유별 ID로 중복을 방지한다. onWaveClear, onStageClear, onEliteDefeated, onBossDefeated, onRewardGranted, onUpgradeOpportunity를 발행한다. 구역 전환 시 이전 물리 세계와 조립체, 방어막을 해제하고 체력, 통계, 점수, 조작 선택을 전달한다.

Records는 브라우저 localStorage의 magnet-arena:survival 버전 3에 성장 도감과 무한 생존 경기장별 점수 외에 모드·난이도별 점수, 도달 웨이브, 완주, 최단 시간, 콤보, 연쇄, 종료된 플레이 수와 공통 옵션을 저장한다. 이전 중첩 형식을 읽고 데이터가 손상되면 기본값을 사용한다. 기록은 이 브라우저에만 남는다. 테스트와 개발용 qa 실행은 기록에서 제외한다. 진행 도중의 경기장은 저장하지 않는다.

export const C = Object.freeze({
  size:19, step:1/60, playerRadius:.63, hp:100, maxEnergy:100,
  speed:9, dashSpeed:30, dashCost:22, dashCooldown:1.1, dashTime:.21,
  pulseCost:36, pulseRadius:6.8, pulseCooldown:1.3, capacity:5,
  pullRange:11, grabCost:3.5, launchSpeed:36, maxProps:82, maxBullets:76, waveCount:6,
});
export const KINDS = {
  scout:  { name:'추격 드론', hp:25, speed:3.6, radius:.68, melee:11, color:0xff625a, points:100 },
  gunner: { name:'포격 드론', hp:36, speed:2.8, radius:.77, melee:9, color:0xb78cff, points:160 },
  ram:    { name:'돌진 프레임', hp:64, speed:2.45, radius:.94, melee:21, color:0xffa329, points:240 },
  core:   { name:'제련 코어', hp:640, speed:1.5, radius:1.91, melee:21, color:0xff454e, points:1500 },
};
export const WAVES = [
  {name:'첫 점화', tip:'인력으로 금속을 모으고, 적을 조준해 척력으로 발사하세요.', enemies:['scout','scout','scout']},
  {name:'교차 사격', tip:'포격 드론의 탄환은 궤도 파편으로 한 발씩 막을 수 있습니다.', enemies:['scout','scout','scout','gunner','gunner']},
  {name:'돌파 시험', tip:'직선 예고가 뜨면 옆으로 피하거나 Space로 이탈하세요.', enemies:['scout','gunner','ram','ram','scout','gunner']},
  {name:'폐쇄 회로', tip:'포위됐을 때 F. 충격파가 주변 적과 탄환을 밀어냅니다.', enemies:['ram','gunner','scout','scout','gunner','ram','gunner']},
  {name:'과부하', tip:'파편 3개로 R 조립. 다음 척력으로 무거운 코어를 쏩니다.', enemies:['ram','ram','gunner','gunner','scout','scout','ram','scout']},
  {name:'제련 코어', tip:'보스는 체력이 절반 아래로 떨어지면 더 자주 공격합니다.', enemies:['core','scout','gunner']},
];
export const UPGRADES = {
  capacity:{name:'다중 궤도',icon:'◎',desc:'파편 보유량 +2',apply:p=>{p.capacity+=2;}},
  reach:{name:'광역 인력',icon:'↝',desc:'인력 거리 +3m',apply:p=>{p.reach+=3;}},
  damage:{name:'압축 가속',icon:'➤',desc:'파편과 조립탄 피해 +25%',apply:p=>{p.damage*=1.25;}},
  reactor:{name:'고속 발전기',icon:'ϟ',desc:'에너지 초당 회복 +5',apply:p=>{p.regen+=5;}},
  armor:{name:'이중 장갑',icon:'⬡',desc:'최대 체력 +25, 체력 +25 회복',apply:p=>{p.maxHp+=25;p.hp+=25;}},
  dash:{name:'자기 베어링',icon:'⤴',desc:'대시 재사용 대기시간과 비용 감소',apply:p=>{p.dashFactor*=.78;}},
};

# MAGNET ARENA · 자력의 지배자

금속을 무기로 쓰는 3D 아레나 액션입니다. 인력으로 파편을 모으면 궤도 방패가 되고, 척력으로 쏘면 공격이 됩니다. 엄폐물을 부숴 파편을 보충하고, 적의 탄을 충격파로 반사하세요. 웨이브 6의 제련 코어를 쓰러뜨리면 승리합니다.

## 플레이

- **오프라인 배포 파일:** 첨부로 받은 ZIP의 압축을 풀고 `MAGNET-ARENA.html`을 Chrome 또는 Edge에서 여세요. 인터넷, 설치, 로그인 없이 실행됩니다. PC 키보드와 마우스, WebGL 2가 필요합니다.
- **GitHub 소스:** Node.js 22.12 이상에서 `npm ci` 후 `npm run dev`. 터미널에 나온 로컬 주소를 엽니다. `npm run build`는 독립 실행 파일 `dist/index.html`을 만듭니다.

| 입력 | 행동 |
| --- | --- |
| WASD / 방향키 | 이동 |
| 마우스 | 조준 |
| 좌클릭 유지 / Q | 인력으로 금속을 궤도에 수집 |
| 우클릭 / E | 조준 방향으로 보유 금속 발사 |
| F | 충격파: 적과 잔해 밀치기, 적 탄 반사 |
| Space | 조준 방향으로 대시, 앵커를 가리키면 자기 이동 |
| R | 파편 3개로 폭발 코어 조립, E로 발사 |
| Esc | 일시정지 / 재개 |

파편은 궤도에 들어온 뒤에 발사하거나 방패로 쓸 수 있습니다. 보스가 탄을 발사한 직후에는 차폐가 열리므로 조립탄을 아껴 두세요. 궤도 파편은 공격 한 번을 막을 때 하나씩 떨어집니다. 계속 인력을 켜도 떨어진 파편은 잠깐 다시 잡을 수 없습니다. 파편을 모두 발사하기 전에 적의 예고 동작을 살피세요. 화면 상단에서 소리와 진동·번쩍임 감소를 켜고 끌 수 있습니다. 최고 기록과 옵션은 같은 브라우저에서 로컬로 보관됩니다.

## 검증 및 구조

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

- `CHROMIUM_EXECUTABLE`을 지정하면 이미 설치된 Chromium으로도 테스트할 수 있습니다.
- 전투 상태와 규칙: `src/simulation.js`, `src/director.js`, `src/settings.js`
- 물리 경기장·연출: `src/arena.js`, `src/view.js`, `src/audio.js`
- 브라우저 입력·화면: `src/input.js`, `src/main.js`, `src/style.css`
- 라이브러리: Three.js, cannon-es, Vite. 외부 이미지·폰트·음원·API 호출은 없습니다.
- [게임 기획 및 단계별 Codex 작업 지시](docs/GAME-DESIGN.md)
- [테스트 보고서](docs/VERIFICATION.md) · [타사 라이선스 고지](THIRD-PARTY-NOTICES.txt)

## 자기장 시험장

메인 메뉴의 **자기장 시험장**을 누르거나 개발 서버 주소 뒤에 `?mode=training`을 붙이세요. WASD로 이동하고 좌클릭을 유지해 금속을 모은 뒤 표적을 조준해 우클릭으로 발사합니다. Esc 메뉴에서 시험장 초기화, 음량, 음소거, FPS 표시를 조절합니다. 단일 HTML에서도 두 모드를 모두 실행할 수 있습니다. 소스 테스트는 Node.js 24에서 검증했습니다.

[시험장 설계](GAME_DESIGN.md) · [개발 계획](DEVELOPMENT_ROADMAP.md) · [개발 기록](DEVELOPMENT_LOG.md)

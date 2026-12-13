# 1.0.0-rc.1 실행과 정적 배포

이번 산출물은 출시 후보이다. 공개 호스팅, 유료 서비스, DNS 변경, 정식 태그 생성은 수행하지 않았다.

## 로컬 검증

Windows PowerShell에서 저장소 루트로 이동한 뒤 아래 순서로 실행한다. 검증 장비는 Node 24.14.0, npm 11.9, Vite 8.4.2다. npm ci는 해당 폴더의 기존 node_modules를 교체하므로 새 체크아웃에서 권장한다. 이번에는 독립 폴더에서 캐시를 사용해 npm ci --offline --no-audit를 검증했다.

```powershell
npm ci
npm run dev
```

브라우저에서 [개발 서버](http://127.0.0.1:5173/)를 연다. 포트가 사용 중이면 터미널에 출력된 주소를 따른다. 종료는 Ctrl+C다.

```powershell
npm test
npm run build
npm run preview
```

[배포 미리보기](http://127.0.0.1:4173/)와 개발 서버 양쪽에서 Chrome으로 훈련 진입 및 일시정지를 확인했다. 미리보기 응답은 dist/index.html과 바이트 단위로 비교했다. 빌드는 타입 검사 후 dist를 갱신한다. 빌드 전에 다른 자료를 dist에 두지 않는다.

## 자동 검증 재현

빌드 후 미리보기를 종료하고 Chrome 실행 파일 경로를 환경에 맞춘다. 기본 검사는 4177 포트를 사용한다. 선택형 검사는 한 번에 하나씩 실행한다. 그래픽 성능은 브라우저와 GPU 가속 여부에 따라 달라진다.

```powershell
$env:CHROMIUM_EXECUTABLE='C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:ARENA_GPU='1'
npm run test:e2e
$env:ARENA_PROFILE='recheck'
npm run test:e2e -- tests/performance.spec.js
Remove-Item Env:ARENA_PROFILE
$env:ARENA_CAPTURE='recheck'
npm run test:e2e -- tests/compare.spec.js
Remove-Item Env:ARENA_CAPTURE
node tests/soak.js 1800
```

장시간 검사는 Chrome 채널과 4179 포트, --candidate 옵션은 4180 포트를 사용한다. 이름이 같은 comparison.local 측정 파일은 다시 쓰므로 비교할 로그는 먼저 별도로 보관한다. 실제 플레이 기록과 분리된 새 브라우저 컨텍스트를 쓴다.

## 승인 후 배포 절차

1. [QA](FINAL_QA_REPORT.md)와 [알려진 문제](KNOWN_ISSUES.md)의 보류 사항을 재검토한다. 현재 후보는 내부 배포용으로 보관한다.
2. 승인한 커밋으로 클린 빌드하고 dist/index.html과 THIRD-PARTY-NOTICES.txt를 보관한다. 로컬 ZIP은 전자를 MAGNET-ARENA.html로 복사한 것이다.
3. 정적 호스트에는 dist를 게시 루트로 설정한다. GitHub Pages의 정적 아티팩트에는 index.html을 최상위에 두고, Vercel 등에서는 빌드 명령 npm run build와 출력 폴더 dist를 지정한다. 파일에 고지를 포함하고 별도 고지도 함께 제공한다. 호스트별 실배포는 미검증이다.
4. Vite base는 ./ 이며 JS, CSS, 그림을 HTML에 포함한다. 모드 전환은 쿼리 문자열을 사용한다. 고정 도메인, API 키, 서버 DB, 별도 리라이트가 필요 없다. 웹서버가 인라인 스크립트나 스타일을 차단하는 경우 배포 정책에 맞는 해시를 준비한 뒤 검증한다.
5. 테스트 주소에서 첫 로딩, 새로고침, 모드 이동, 전투 시작, 언어, 소리, 기록을 확인한다. 이전 버전으로 회귀할 때는 이전 HTML과 고지 파일을 함께 복원한다. 브라우저 저장 데이터를 초기화하지 않는다. 파일 URL과 호스팅 주소 간 기록은 자동 이전되지 않는다.

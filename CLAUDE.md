# CLAUDE.md

Claude Code가 이 저장소에서 작업할 때 따르는 규칙. Gemini도 코드에 관해서는 같은 규칙을 따른다.

## 프로젝트
소인국 해체단 (Tiny Breakers): 소인 떼가 거대한 덩어리를 파먹어 들어가는 탑뷰 웹 게임.
기획은 `docs/GDD.md`, 현재 상태와 수치는 `PROJECT_CONTEXT.md`, 작업 이력은 `DEVLOG.md`.

## 기술과 명령어
Phaser 3, Vite, 순수 JavaScript(ES Modules), Vitest, Node 22.
```bash
npm install
npm run dev      # 개발 서버 http://localhost:5173
npm test         # core 단위 테스트
npm run build    # dist/ 빌드
npm run assets:build   # assets-raw/ 원본 그림 → public/assets/
npm run items:build    # 코드로 그리는 아이템 그림 (assets:build 뒤에 다시 돌린다)
npm run fonts:build    # 글꼴 서브셋 (소스에 새 글자를 쓴 뒤)
node scripts/simulate.mjs 10   # 난이도·숙련도 시뮬레이션 (조건마다 10판)
```

## 아키텍처 규칙
1. **로직과 렌더링 분리.** `src/core/`는 순수 JS이며 Phaser와 DOM을 쓰지 않는다. `src/view/`는 상태를 읽어 그리기만 하고 상태를 바꾸지 않는다.
2. **데이터 분리.** 수치와 콘텐츠는 `src/data/`(`weapons`, `monsters`, `mastery`, `relics`, `stages`, `materials`, `runes`, `forge`, `turrets`, `balance`, 심연 `abyss*`)에만 둔다. 로직에 숫자를 박지 않는다. 색과 크기 같은 표현 수치는 `src/view/theme.js`.
3. **입력은 명령으로.** 클릭과 버튼은 `core/commands.js`의 명령 객체로 바꿔 `GameState.applyCommand()`에 전달한다.
4. **연출은 이벤트로.** core는 `strike`, `blockDestroyed`, `monsterHit`, `unitDied`, `masteryUnlocked` 같은 이벤트를 쌓고, `GameScene`이 꺼내 연출로 바꾼다. 새 연출이 필요하면 core에 이벤트를 추가한다. 무기 타격 연출은 `view/VfxManager.js`에만 두고, 등급과 속성은 이벤트의 `vfxTier`, `vfxElement`를 따른다.
5. **고정 틱.** core는 50ms 틱으로 진행하고 view가 위치를 보간한다. 난수는 시드가 있는 `core/rng.js`만 쓴다 (`Math.random` 금지, 새 판의 시드 생성만 예외).
6. **좌표.** core는 칸 단위, 정수가 칸의 중심. 픽셀 변환은 `theme.js`의 `toWorld`, `toCell`만 사용.
7. **무기 특성은 데이터로.** `if (weapon === 'hammer')`를 core에 쓰지 말고 `splash` 같은 속성으로 표현한다.
8. **유닛 스탯은 `core/statCalculator.js`에서만 계산한다.** 숙련도·유물·장비 효과는 데이터의 `mods`로 정의하고, 새 효과 종류가 필요하면 여기에 해석을 추가한다. `mods` 이름이 `Mul`로 끝나면 곱하고 `Add`로 끝나면 더한다.
9. **PC와 터치 모두 조작 가능해야 한다.** 우클릭 전용 조작을 만들면 터치 방법도 함께 만든다.
10. **영구 저장은 `core/saveStorage.js`로만 한다.** `localStorage`를 직접 쓰지 않고, 항목 이름을 나눠 `get`, `set`으로 저장한다. 저장 모양을 바꾸면 `SAVE_VERSION`을 올리고 `MIGRATIONS`에 변환을 추가한다.

## 작업 규칙
- **한 번에 MVP 단계 하나씩.** 요청받지 않은 단계의 기능은 만들지 않는다.
- core 로직을 바꾸면 `tests/core/`에 테스트를 추가하고 `npm test`와 `npm run build`를 통과시킨다.
- **매 단계가 끝나면 반드시 `PROJECT_CONTEXT.md`를 갱신한다:** 현재 폴더 트리 / 구현 완료 기능 / 핵심 수치 / 남은 이슈 및 다음 할 일. Gemini 리뷰가 이 파일을 기준으로 한다.
- `DEVLOG.md` 맨 위에 날짜와 한 일을 추가한다.
- 기획에 없는 것을 정했으면 `PROJECT_CONTEXT.md`의 "임시로 정한 것"에 남긴다.
- `node_modules/`, `dist/`는 커밋하지 않는다 (`.gitignore`).
- 들여쓰기 2칸, 세미콜론 사용. 클래스 파일은 PascalCase, 함수 모듈은 camelCase. 주석과 커밋 메시지는 한국어.

## Gemini 협업과 공유
- 사용자는 웹 Gemini와 기획·코드 리뷰를 병행한다. `docs/GDD.md`와 `PROJECT_CONTEXT.md`는 공유용 Google Drive 사본이 있으므로, 바뀌면 사본도 갱신한다.
- 작업 시작 전에 `docs/handoff.md`(연락장) 최신 항목을 읽는다. Gemini가 알아야 할 변경과 질문도 여기에 남긴다.
- Gemini CLI에 바로 물어볼 때는 `/ask-gemini <질문>`.

### 시각 감사 연동 규칙
1. Gemini는 구글 드라이브의 텍스트 문서(Google Docs)는 바로 읽지만, 드라이브에 올린 PNG/JPG는 열어 보지 못한다.
2. UI 감사나 시각 점검용 스크린샷을 요청받으면:
   - 합본 이미지는 `tmp/ui-audit/audit_*.png`에 만들고, 마지막 답변에 **생성된 파일의 전체 경로**를 적는다. 사용자가 Gemini 채팅창에 끌어다 올린다. 드라이브에 PNG를 올리지 않고 커밋하지도 않는다. 클라우드 세션의 경로는 사용자 PC에 없으므로, 그때는 파일을 대화로도 보낸다.
   - **DOM 자동 측정 리포트**를 `docs/handoff.md`의 `[Gemini 확인 요청]`에 적고 구글 문서 "소인국 해체단 연락장 (handoff)"와 동기화한다 (이 섹션만 옮긴다). 항목: 뷰포트별 `scrollWidth > clientWidth` 넘침, 콘솔 오류 수, 글 2줄 초과 블록, 브라우저 기본 폼 요소(`<input type="checkbox">`, `<select>` 등), 36px 미만 버튼.
3. 매 단계가 끝나면 기획 판단이 필요한 항목과 Gemini에게 넘길 질문을 `docs/handoff.md` 맨 위 `[Gemini 확인 요청]`에 짧게 남긴다. 답을 받은 항목은 지운다.

## 배포
`main`에 push하면 테스트와 빌드를 거쳐 https://dream-lab777.github.io/Second-Lap/ 에 공개된다. 시험해 볼 수 있는 버전일 때만 올린다. 테스트·린트·빌드를 모두 통과했으면 묻지 않고 `main`까지 올린다 (2027-01-01 사용자 지시).

# CLAUDE.md

Claude Code가 이 저장소에서 작업할 때 따르는 규칙입니다.
게임 기획·현재 상태는 `PROJECT_CONTEXT.md`, 작업 이력은 `DEVLOG.md`, 원본 기획서는 `docs/GDD.md`를 봅니다.
GDD와 `PROJECT_CONTEXT.md`가 다르면 **`PROJECT_CONTEXT.md`의 "GDD 대비 변경 결정"이 우선**합니다.

## 프로젝트 한 줄 요약
Phaser.js 기반 웹 실시간 노드 점령 전략 게임 (가제: 팩션 워즈). **솔로 PvE만 개발.** 멀티플레이(1:1 PvP)는 보류.

## 기술 스택
- **엔진:** Phaser 3 (JavaScript, ES Modules)
- **번들러/개발 서버:** Vite
- **언어:** 순수 JavaScript (TypeScript 미사용, 필요 시 JSDoc 타입 주석)
- **테스트:** Vitest — `src/core/`의 순수 로직만 대상
- **런타임:** Node 22, npm

## 명령어
```bash
npm install
npm run dev      # 개발 서버
npm run build    # 프로덕션 빌드 (dist/)
npm test         # Vitest로 core 로직 테스트
```
- **배포:** `main`에 push하면 GitHub Actions가 테스트·빌드 후 GitHub Pages에 올린다 (https://dream-lab777.github.io/Second-Lap/). 테스트가 실패하면 배포되지 않는다.

## 폴더 구조
`(예정)` 표시는 아직 없는 파일입니다. 해당 MVP 단계에서 만듭니다 (단계 번호는 `PROJECT_CONTEXT.md` 로드맵).
```
Second-Lap/
├─ CLAUDE.md / GEMINI.md / PROJECT_CONTEXT.md / DEVLOG.md
├─ .claude/commands/ask-gemini.md # /ask-gemini: Claude가 Gemini CLI에 질문
├─ docs/GDD.md                 # 원본 기획서 (수정 시 DEVLOG에 기록)
├─ docs/handoff.md             # Claude ↔ Gemini 연락장
├─ .github/workflows/deploy.yml # main push 시 테스트·빌드 후 GitHub Pages 배포
├─ index.html, package.json, vite.config.js
├─ public/assets/              # 이미지·사운드 (MVP는 도형만 → 비어 있어도 됨)
├─ src/
│  ├─ main.js                  # Phaser.Game 생성, 씬 등록
│  ├─ config/gameConfig.js     # 화면 크기, 색상 팔레트, 도형 크기 (표현 전용)
│  ├─ data/                    # ★ 순수 데이터 (로직 없음)
│  │  ├─ balance.js            # 공통 규칙 수치 (등급, 생산, 출병 비율, 속도, 피로도 등)
│  │  ├─ factions.js  (예정)   # 세력 정의: 색상, 스탯 보정, 패시브
│  │  ├─ nodeTypes.js (예정)   # 거점 type별 기본 속성 (MVP는 city만)
│  │  ├─ terrainTypes.js (예정)# 지형 type별 효과 (forest, hill, river)
│  │  ├─ maps.js      (예정)   # 맵 정의 모음: 거점 + 지형 배치
│  │  └─ maps/testMap.js       # 현재 테스트 맵 (cities + edges). 세력 분리(4단계) 때 maps.js로 이전
│  ├─ core/                    # ★ 게임 규칙 (Phaser import 금지)
│  │  ├─ GameState.js          # 전체 상태 + 고정 틱 진행 + 명령 처리
│  │  ├─ City.js               # 거점 (type 필드 보유, 등급별 생산·방어 배율)
│  │  ├─ Troop.js              # 이동 중인 부대 (회군 포함)
│  │  ├─ combat.js             # 도착 시 합류/전투/점령
│  │  ├─ commands.js           # 명령 객체 (SEND, RETREAT / 추후 CHOOSE_CARD, BUILD_BYPASS …)
│  │  ├─ modifiers.js (예정)   # 세력·지형·등급·기연 보정치 합산
│  │  ├─ terrain.js   (예정)   # 지형 판정 (숲 은신/기습, 강 감속)
│  │  ├─ vision.js    (예정)   # 전장의 안개 (진영별 가시 영역 계산)
│  │  ├─ fatigue.js   (예정)   # 전쟁 피로도, 변수 발동, 3택 1 카드
│  │  ├─ victory.js            # 승패 판정
│  │  └─ ai/EnemyAI.js (예정)  # 기본 AI (확장·공격·방어) — 명령만 발행
│  ├─ scenes/
│  │  ├─ BootScene.js
│  │  ├─ FactionSelectScene.js (예정)
│  │  └─ BattleScene.js        # 전투 + 결과 오버레이·재시작
│  ├─ view/                    # core 상태를 읽어 그리기만 함
│  │  ├─ CityView.js           # 등급별 도형 (drawShape만 바꾸면 이미지로 교체)
│  │  ├─ EdgeView.js, TroopView.js, HudView.js, ResultOverlay.js
│  │  └─ TerrainView.js, FogView.js, CardView.js (예정)
│  └─ input/
│     └─ DragController.js     # 드래그·클릭·터치 → 명령 변환
└─ tests/core/                 # core 단위 테스트
```

## 아키텍처 원칙 (반드시 지킬 것)
1. **로직과 표현 분리.** `src/core/`는 Phaser를 import하지 않는다. 상태 변경은 고정 틱 진행과 명령(command) 처리로만 일어난다.
2. **입력은 명령으로.** 드래그·클릭은 `{ type: 'SEND', owner, fromId, toId, ratio }` 같은 명령 객체로 바꿔 `GameState`에 전달한다. **AI도 같은 명령만 사용한다** (AI가 상태를 직접 바꾸지 않는다).
3. **view는 읽기 전용.** `view/`는 core 상태를 읽어 그리기만 한다.
4. **수치는 `src/data/`에.** 매직 넘버를 로직에 하드코딩하지 않는다.
5. **고정 틱 업데이트.** core는 100ms 고정 틱으로 진행한다. 렌더는 Phaser 프레임마다 (필요 시 보간).
6. **MVP는 도형만.** Graphics/Text로 표현하고, 나중에 View만 교체해 일러스트로 바꾼다.
7. **PC·모바일 둘 다 조작 가능해야 한다.** 우클릭·Shift·키보드 전용 조작을 추가하면 터치로 같은 일을 할 방법(HUD 버튼 등)도 함께 만든다.

## 데이터 설계 규칙
1. **세력은 `factions.js`, 맵은 `maps.js`로 분리.** 맵은 세력을 모르고, 세력은 맵을 모른다 (GDD 4절: 맵 테마와 무관하게 조합). 전투 시작 시 `new GameState({ map, sides: { player: factionId, enemy: factionId } })`처럼 조합한다.
2. **진영(owner)과 세력(faction)은 다르다.** owner는 `'player' | 'enemy' | 'neutral'`, 세력은 진영에 붙는 속성이다. 진영 색상은 세력 색상에서 가져온다.
3. **거점은 모두 `type` 필드를 가진다.** MVP는 `type: 'city'`만 구현하지만, 로직은 `type`으로 `nodeTypes.js`의 속성(생산 배율, 방어 배율, 시야 등)을 조회해서 동작한다. 나중에 `watchtower`, `fortress`, `depot`, `barracks` 같은 특수 거점을 **데이터 추가 + 효과 핸들러 추가만으로** 넣을 수 있어야 한다.
4. **경로(edges)는 배열로 관리하고 게임 중에 늘어날 수 있다.** 출병은 연결된 도시로만 가능하다. 경로 추가는 `GameState.addEdge(a, b, kind)` 한 곳으로만 한다 (6단계 우회로 개척은 `kind: 'bypass'`).
5. **지형도 `type` 필드를 가진 별도 목록.** 맵의 `terrain: [{ id, type: 'forest', x, y, radius }]`처럼 거점과 분리해 정의하고, 효과는 `terrainTypes.js`에 둔다.
6. **보정치는 한곳에서 합산.** 세력 패시브·지형·등급·기연 카드의 수치 보정은 `modifiers.js`에서 합산한다. 세력별 `if (faction === 'joseon')` 분기를 core 곳곳에 흩뿌리지 않는다. 패시브는 `{ kind: 'preemptiveFire', ... }`처럼 효과 종류 + 수치로 정의하고, 종류별 핸들러가 처리한다.
7. **스키마 예시**
   ```js
   // factions.js
   { id: 'joseon', name: '조선', color: 0x3fa9f5,
     stats: { productionMul: 1, speedMul: 1, visionMul: 1 },
     passive: { kind: 'preemptiveFire', range: 120, ratio: 0.10 } }
   // maps.js
   { id: 'test',
     cities: [{ id: 'p1', type: 'city', x, y, owner: 'player', troops: 40 }],
     edges: [['p1', 'n1'], ['n1', 'n3']],
     terrain: [{ id: 'f1', type: 'forest', x, y, radius: 60 }] }   // terrain은 3단계부터
   ```

## 코딩 컨벤션
- 파일/클래스: PascalCase (`City.js`), 함수/유틸 모듈: camelCase (`combat.js`)
- 들여쓰기 2칸, 세미콜론 사용, ES Module (`import/export`)
- 주석·커밋 메시지는 한국어 허용
- **한 번에 MVP 단계 하나씩.** 범위를 벗어난 기능은 요청 전엔 구현하지 않는다. 특수 거점·메타 성장·멀티플레이는 데이터 구조만 고려하고 구현하지 않는다.

## Gemini와 협업
- 이 폴더는 Gemini CLI와 함께 쓴다. Gemini용 안내는 `GEMINI.md`, 서로 넘겨줄 내용은 **`docs/handoff.md`(연락장)**에 적는다.
- 작업 시작 전에 `docs/handoff.md` 최신 항목을 읽는다. 사용자가 "Gemini가 정한 거 해줘" 같이 말하면 연락장에서 찾는다.
- Gemini 의견이 필요하면 `/ask-gemini <질문>`으로 직접 물어본다 (`gemini -p` 비대화형 실행).
- Claude가 끝낸 작업 중 Gemini가 알아야 할 것(구조 변경, 기획과 다르게 구현한 점, 질문)은 연락장에 남긴다.

## 작업 루틴
- 작업 시작 전: `PROJECT_CONTEXT.md`의 "현재 상태", `DEVLOG.md` 최신 항목, `docs/handoff.md` 최신 항목 확인
- 작업 완료 후: `DEVLOG.md`에 날짜·한 일·다음 할 일 추가, 필요하면 `PROJECT_CONTEXT.md` 상태 갱신
- GDD에 없는 수치를 정했다면 `PROJECT_CONTEXT.md`의 "임시 결정 사항"에, GDD를 바꾸는 결정이면 "GDD 대비 변경 결정"에 남긴다
- 기획이 모호해 구현 방식이 갈리면 "미정 사항"에 적고 사용자에게 확인한다

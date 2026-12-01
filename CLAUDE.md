# CLAUDE.md

Claude Code가 이 저장소에서 작업할 때 따르는 규칙입니다.
게임 기획·현재 상태는 `PROJECT_CONTEXT.md`, 작업 이력은 `DEVLOG.md`, 원본 기획서는 `docs/GDD.md`를 봅니다.

## 프로젝트 한 줄 요약
Phaser.js 기반 웹 실시간 노드 점령 전략 게임 (가제: 팩션 워즈). 솔로 PvE 우선, 추후 1:1 PvP 확장 고려.

## 기술 스택
- **엔진:** Phaser 3 (JavaScript, ES Modules)
- **번들러/개발 서버:** Vite
- **언어:** 순수 JavaScript (TypeScript 미사용, 필요 시 JSDoc 타입 주석)
- **테스트:** Vitest — `src/core/`의 순수 로직만 대상
- **런타임:** Node 22, npm

## 명령어 (세팅 완료 후 기준)
```bash
npm install
npm run dev      # 개발 서버
npm run build    # 프로덕션 빌드 (dist/)
npm test         # Vitest로 core 로직 테스트
```

## 폴더 구조
```
Second-Lap/
├─ CLAUDE.md              # (이 파일) 작업 규칙
├─ PROJECT_CONTEXT.md     # 기획 요약 + 현재 상태 + 결정 사항
├─ DEVLOG.md              # 날짜별 작업 기록
├─ docs/
│  └─ GDD.md              # 원본 기획서 (수정 시 DEVLOG에 기록)
├─ index.html
├─ package.json
├─ vite.config.js
├─ public/
│  └─ assets/             # 이미지·사운드 (MVP는 도형만 사용 → 비어 있어도 됨)
├─ src/
│  ├─ main.js             # Phaser.Game 생성, 씬 등록
│  ├─ config/
│  │  └─ gameConfig.js    # 화면 크기, 스케일 모드, 색상 팔레트
│  ├─ data/               # 밸런스 수치·맵 정의 (순수 데이터, 로직 없음)
│  │  ├─ balance.js       # 도시 등급 기준, 생산 속도, 출병 비율 등
│  │  └─ maps/
│  │     └─ testMap.js    # MVP 테스트 맵 (도시 좌표·소유자·초기 병력)
│  ├─ core/               # ★ 게임 규칙 (Phaser import 금지)
│  │  ├─ GameState.js     # 전체 상태 컨테이너 + update(dt)
│  │  ├─ City.js          # 도시 상태, 등급 계산, 생산
│  │  ├─ Troop.js         # 이동 중인 부대
│  │  ├─ combat.js        # 도착 시 전투/합류 판정
│  │  └─ commands.js      # 플레이어/AI 입력 → 명령 객체 (PvP 대비)
│  ├─ scenes/             # Phaser 씬 (흐름 제어)
│  │  ├─ BootScene.js
│  │  └─ BattleScene.js
│  ├─ view/               # core 상태를 화면에 그리는 렌더러
│  │  ├─ CityView.js
│  │  └─ TroopView.js
│  └─ input/
│     └─ DragController.js # 드래그 → commands 변환
└─ tests/
   └─ core/               # core 단위 테스트
```

## 아키텍처 원칙 (반드시 지킬 것)
1. **로직과 표현 분리.** `src/core/`는 Phaser를 import하지 않는다. 상태 변경은 `GameState.update(dt)`와 명령(command) 처리로만 일어난다. → 테스트 가능 + 추후 서버/PvP로 이식 가능.
2. **입력은 명령으로.** 드래그 같은 입력은 `{ type: 'SEND', from, to, owner }` 같은 명령 객체로 변환해 `GameState`에 전달한다. AI도 같은 명령을 사용한다.
3. **view는 읽기 전용.** `view/`는 매 프레임 core 상태를 읽어 그리기만 하고, 상태를 직접 바꾸지 않는다.
4. **수치는 `src/data/`에.** 매직 넘버를 로직 코드에 하드코딩하지 않는다.
5. **고정 틱 업데이트.** core는 고정 간격(예: 100ms) 틱으로 진행해 결정적(deterministic) 동작을 유지한다. 렌더는 Phaser 프레임마다.
6. **MVP는 도형만.** 에셋 없이 Graphics/Text로 표현하고, 나중에 View만 교체해 일러스트로 바꾼다.

## 코딩 컨벤션
- 파일/클래스: PascalCase (`City.js`), 함수/유틸 모듈: camelCase (`combat.js`)
- 들여쓰기 2칸, 세미콜론 사용, ES Module (`import/export`)
- 주석·커밋 메시지는 한국어 허용
- 한 번에 MVP 단계 하나씩. 범위를 벗어난 기능(안개, 지형, 피로도 등)은 요청 전엔 구현하지 않는다.

## 작업 루틴
- 작업 시작 전: `PROJECT_CONTEXT.md`의 "현재 상태"와 `DEVLOG.md` 최신 항목 확인
- 작업 완료 후: `DEVLOG.md`에 날짜·한 일·다음 할 일 추가, 필요하면 `PROJECT_CONTEXT.md` 상태 갱신
- 기획 수치를 임의로 정했다면 `PROJECT_CONTEXT.md`의 "임시 결정 사항"에 남긴다

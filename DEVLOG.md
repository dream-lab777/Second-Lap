# DEVLOG

최신 항목을 위에 추가합니다. 형식: 날짜 / 한 일 / 결정 / 다음 할 일

## 2026-12-13 — 현황 공유 문서 작성

**한 일**
- `docs/현황공유.md` 추가: 개발 단계, 현재 규칙·수치, 재미 부족 원인(추정), 재기획에서 정할 것. 같은 내용을 공유용으로 Google Drive에도 생성
- 집 PC에서 Gemini CLI 연결 확인, 테스트 29개 통과

**다음 할 일**
- 웹 Gemini와 재기획 → 정리본을 `docs/`와 Google Drive에 저장

---

## 2026-12-11 — 게임 개발 일시 정지, Gemini 협업 환경 준비

**한 일**
- 사용자 결정: MVP 2단계까지 해 본 결과 "생각보다 느낌이 없음" → 개발 일시 정지
- Claude Code + Gemini CLI가 집 PC 같은 폴더를 함께 쓰는 구조 준비
  - `GEMINI.md`: Gemini용 안내 (역할 분담, 연락장 규칙)
  - `docs/handoff.md`: Claude ↔ Gemini 연락장
  - `.claude/commands/ask-gemini.md`: `/ask-gemini`로 Claude가 Gemini CLI에 직접 질문
  - `CLAUDE.md`에 "Gemini와 협업" 절 추가

**다음 할 일**
- 집 PC에서 Gemini CLI 설치·로그인 후 `/ask-gemini` 연결 테스트
- Gemini와 재미 요소 재검토

---

## 2026-12-07 — GitHub Pages 배포 설정

**한 일**
- `.github/workflows/deploy.yml` 추가: `main` push 시 `npm ci` → `npm test` → `npm run build` → Pages 배포
- 휴대폰만으로 접속할 수 있도록 고정 주소 사용: https://dream-lab777.github.io/Second-Lap/

**다음 할 일**
- MVP 3단계 (안개 + 숲) 착수 전 미정 사항 확인

---

## 2026-12-07 — GDD 통합본 반영 + MVP 2단계 구현

**한 일**
- `docs/GDD.md`를 통합본으로 교체 (50/150 수치 반영, 3-E 우회로 개척, 5절 MVP 6단계 재편)
- 도시 3단계 진화: `City`에 `type`·`productionMul`·`defenseMul` 추가, `CityView`에 등급별 도형 함수 분리 (작은 원 / 이중 원 / 육각형 + 빛나는 테두리), `drawShape()`만 바꾸면 이미지 교체 가능
- 연결 경로: `testMap.edges` 추가, `GameState.addEdge()`·`areConnected()`, 연결된 도시로만 출병, `EdgeView`로 경로 표시
- 출병 비율: 기본 50%, 우클릭 드래그·Shift+드래그·HUD 토글 버튼(모바일용) 100%
- 회군: `RETREAT` 명령, 이동 중인 내 부대 클릭 시 현재 위치에서 출발 도시로 복귀 후 합류
- 승패 판정: `core/victory.js`, 결과 오버레이(`ResultOverlay`) + 다시 시작
- 드래그 중 출발 도시·연결된 도시·놓을 곳 강조 표시
- 테스트 14 → 29개 (진화 보너스, 경로, 100% 출병, 회군 3종, 승패 4종). 빌드 성공
- Playwright로 PC(드래그·Shift·우클릭·회군·승리·재시작)와 iPhone 가로 에뮬레이션(터치 드래그·100% 버튼) 확인, 콘솔 에러 없음

**결정**
- 모바일용 100% 토글 버튼 추가, 패배는 도시 0개 + 이동 부대 0개일 때 (PROJECT_CONTEXT "GDD 대비 변경 결정")
- 회군 중인 부대는 다시 방향을 바꿀 수 없음

**다음 할 일**
- MVP 3단계: 전장의 안개 + 숲 매복·기습 (착수 전 미정 사항 확인)

---

## 2026-12-06 — GDD 전체본 반영 및 문서 규칙 갱신

**한 일**
- `docs/GDD.md`를 전체본으로 교체 (3-B 회군·매복, 3-C 안개·지형, 3-D 피로도·기연, 4 세력 4종, 5 MVP 범위, 6 특수 거점)
- `CLAUDE.md`: 폴더 구조에 예정 파일 추가(factions.js, maps.js, nodeTypes.js, terrainTypes.js, vision/fatigue/AI 등), "데이터 설계 규칙" 신설 (세력·맵 분리, 진영≠세력, 거점·지형 `type` 필드, 보정치 합산 한곳)
- `PROJECT_CONTEXT.md`: 세력·지형·특수 거점 표, MVP 로드맵을 GDD 5절 기준 0~7단계로 재구성, 미정 사항 목록 추가
- 등급 숫자 규모 조정 (데이터·테스트만, 기능 변화 없음): 등급 경계 20/50 → 50/150, 기본 생산 1 → 2/초, 상한 100 → 300, 테스트 맵 초기 병력 상향, 부대 원 반지름 12 → 15
- 테스트 14개 통과, 빌드 성공

**결정**
- 멀티플레이(1:1 PvP) 보류
- GDD 등급 경계값을 키움 → "GDD 대비 변경 결정"에 기록

**다음 할 일**
- MVP 2단계: factions.js / maps.js 분리, 거점 type 필드, 지형 목록, 3단계 도형 진화, 숲 2곳 표시
- 미정 사항(숲 기습 판정, 피로도 수치 등)은 4·7단계 착수 전 확인

---

## 2026-12-01 — MVP 0~1단계 구현

**한 일**
- Vite 6 + Phaser 3.90 + Vitest 3 세팅 (`npm run dev / build / test`)
- core: `City`(등급·생산), `Troop`(직선 이동), `combat`(합류/전투/점령), `commands`(SEND), `GameState`(100ms 고정 틱)
- view: `CityView`(소유자 색 원 + 병력 숫자, 등급별 크기), `TroopView`(부대 원, 틱 사이 위치 보간)
- input: `DragController` — 내 도시에서 드래그, 대상 도시 강조, 놓으면 SEND 명령
- 테스트 14개 (등급 경계, 생산 배율, 중립 미생산, 상한, 전투/방어 보정, 출병 검증, 도착·점령)
- Playwright로 브라우저 확인: 드래그 → 부대 이동 → 중립 도시 점령, 콘솔 에러 없음

**결정**
- 최대 수용량은 등급별이 아니라 단일 상한 100 (PROJECT_CONTEXT 참고)

**다음 할 일 (MVP 2단계 후보)**
- 등급별 모양(이중 원, 육각형/빛나는 테두리)
- 간단한 적 AI (같은 SEND 명령 사용)
- 승패 판정

---

## 2026-12-01 — 프로젝트 문서 세팅

**한 일**
- `docs/GDD.md` 검토
- 폴더 구조 설계 (로직 `src/core` ↔ 표현 `src/view`·`src/scenes` 분리)
- `CLAUDE.md`, `PROJECT_CONTEXT.md`, `DEVLOG.md` 작성

**결정**
- Phaser 3 + Vite + 순수 JS, 테스트는 Vitest(core만)
- 입력은 명령 객체로 변환 → PvP·AI가 같은 경로 사용
- GDD에 없는 수치(생산 속도, 출병 비율 등)는 `PROJECT_CONTEXT.md` "임시 결정 사항"에 기록

**발견한 문제**
- GDD가 3-A절 중간에서 잘려 있음 → 원문 보충 필요

**다음 할 일**
- MVP 0단계: Phaser + Vite 세팅
- MVP 1단계: 도시 원형 표시, 병력 자동 증가, 드래그 출병

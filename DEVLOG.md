# DEVLOG

최신 항목을 위에 추가합니다. 형식: 날짜 / 한 일 / 결정 / 다음 할 일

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

# DEVLOG

최신 항목을 위에 추가합니다. 형식: 날짜 / 한 일 / 결정 / 다음 할 일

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

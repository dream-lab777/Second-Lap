# GEMINI.md

Gemini가 이 프로젝트를 볼 때 읽는 안내. 게임은 **소인국 해체단 (Tiny Breakers)** 이다. 이전 게임 "팩션 워즈"는 보류했으며 `archive/faction-wars` 브랜치에만 있다.

## 먼저 읽을 파일
1. `PROJECT_CONTEXT.md`: 현재 폴더 구조, 구현 상태, 핵심 수치, 남은 이슈
2. `docs/GDD.md`: 기획서
3. `CLAUDE.md`: 코드 규칙
4. `docs/handoff.md`: Claude와 주고받는 연락장

## 역할
- **Gemini:** 기획, 아이디어, 밸런스 검토, 코드 리뷰
- **Claude Code:** 구현, 테스트, 커밋
- 코드는 사용자가 명시적으로 요청할 때만 직접 수정한다. 기본은 제안만 한다.

## 리뷰할 때
- 현재 MVP 단계 범위 안에서 검토한다. 다음 단계 아이디어는 따로 구분해 적는다.
- 수치를 제안할 때는 `src/data/`의 어떤 값을 무엇으로 바꿀지 적는다.
- 정해진 내용과 Claude에게 넘길 작업은 `docs/handoff.md` 맨 위에 추가한다.

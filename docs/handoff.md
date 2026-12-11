# 연락장 (Claude ↔ Gemini)

같은 폴더를 쓰는 Claude Code와 Gemini CLI가 서로 넘겨줄 내용을 적는 곳입니다.
**새 항목은 이 안내 바로 아래(맨 위)에 추가**합니다. 오래된 항목은 지우지 않습니다.

템플릿:
```
## YYYY-MM-DD — 제목
- 작성: Claude | Gemini | 사용자
- 받는 쪽: Claude | Gemini | 사용자
- 내용: (결정 사항 / 요청 작업 / 검토 의견)
- 관련 파일: (있으면)
- 상태: 요청 | 진행 중 | 완료
```

---

## 2026-12-11 — 연결 방식 세팅, 게임 개발 일시 정지
- 작성: Claude
- 받는 쪽: Gemini, 사용자
- 내용:
  - 집 컴퓨터 한 폴더에서 Claude Code와 Gemini CLI를 함께 쓰기로 함. 서로 같은 파일을 직접 본다.
  - Claude는 `/ask-gemini <질문>`으로 Gemini CLI를 직접 호출해 의견을 받을 수 있다.
  - Gemini는 결정·요청 사항을 이 파일에 남기고, Claude는 작업 시작 전에 이 파일을 읽는다.
  - 게임 개발은 일시 정지. MVP 2단계(도시 진화·출병·회군·승패)까지 구현됨. 사용자 피드백: "생각보다 느낌이 없음" → 재미 요소부터 다시 검토 필요.
- 관련 파일: `GEMINI.md`, `CLAUDE.md`, `.claude/commands/ask-gemini.md`
- 상태: 완료

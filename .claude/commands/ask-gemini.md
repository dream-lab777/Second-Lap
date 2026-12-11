---
description: Gemini CLI에게 질문하고 답을 받아온다 (같은 프로젝트 폴더 기준)
argument-hint: <Gemini에게 물어볼 내용>
allowed-tools: Bash(gemini:*)
---

Gemini CLI에게 아래 질문을 보내고 답을 받아와라.

질문: $ARGUMENTS

진행 방법:
1. 프로젝트 루트에서 비대화형으로 실행한다: `gemini -p "<질문>"`
   - Gemini는 이 폴더의 `GEMINI.md`를 자동으로 읽는다.
   - 특정 파일을 보여줘야 하면 질문에 `@경로`를 붙인다 (예: `@src/core/GameState.js 이 구조 검토해줘`).
   - 질문 안의 큰따옴표는 이스케이프한다.
2. `gemini` 명령이 없거나 로그인 오류가 나면, 사용자에게 Gemini CLI 설치·로그인이 필요하다고 알리고 멈춘다.
3. Gemini의 답을 요약해서 사용자에게 보여주고, 내 의견(동의/우려/보완점)을 덧붙인다.
4. 결정이 필요한 내용이면 사용자에게 묻고, 결정되면 `docs/handoff.md` 맨 위에 기록한다.

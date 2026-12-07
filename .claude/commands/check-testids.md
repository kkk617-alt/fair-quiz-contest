---
description: 화면마다 공고 2.6절 채점용 표지(data-testid)가 제 위치에 있는지 점검해 표로 돌려준다
argument-hint: [화면 경로 또는 "전부"] (예: / , /login , /contests/<id> , 전부)
allowed-tools: Read, Grep, Glob, Bash, mcp__Claude_Browser__navigate, mcp__Claude_Browser__javascript_tool, mcp__Claude_Browser__read_page, mcp__Claude_Browser__get_page_text, mcp__Claude_Browser__preview_start, mcp__Claude_Browser__tabs_context
---

# 표지 점검 (공고 2.6절·2.6.11항, 3.2절 5번)

점검 대상: $ARGUMENTS (비어 있으면 「전부」로 본다)

표지가 틀리면 채점 프로그램이 멈추고 **그 뒤에 평가하는 항목이 전부 실패로 간주**된다
(공고 3.2절 5번). 그래서 이 점검은 화면을 만들 때마다 돌린다.

## 기준 — 이 세 곳이 서로 맞아야 한다

1. **공고 2.6.2~2.6.9항의 표지 45개** — 최종 근거.
2. **`lib/testids.ts`** — 코드가 쓰는 단일 출처. 화면에 문자열을 직접 쓰면 안 된다.
3. **`docs/DESIGN.md` 7.2절 표지 배치표** — 어느 표지가 어느 화면에 있어야 하는지.

## 절차

1. `lib/testids.ts`를 읽어 정의된 표지를 모은다. `docs/DESIGN.md` 7.2절 배치표를 읽어
   **점검 대상 화면에 있어야 하는 표지 목록**을 뽑는다.
2. 소스에서 표지 문자열이 **직접** 박힌 곳을 찾는다.
   `Grep` 으로 `data-testid=["']` 를 찾아, `lib/testids.ts` 의 상수를 쓰지 않은 줄을 모은다.
3. 화면을 실제로 열어 확인한다. 로컬이면 `preview_start`, 배포 앱이면 그 주소로 `navigate`.
   `javascript_tool` 로 공고 2.6.11항의 점검 코드와 같은 일을 하는 아래 식을 돌린다.

   ```js
   [...new Set([...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')))]
   ```

4. 위치 규칙까지 본다. 화면에 있는 것만으로는 부족한 것들이다.
   - `answer-choice` 는 그 문항의 **`attempt-question` 요소 안**에 있어야 한다 (2.6.6항)
   - `my-score`·`my-answer-row` 는 **`my-answers` 안**, `my-choice`·`correct-choice` 는
     **`my-answer-row` 안** (2.6.7항)
   - `rank`·`name`·`score`·`elapsed` 는 **`leaderboard-row` 안** (2.6.8항)
   - `build-sha` 와 `submitter` 는 **로그인하지 않은 첫 화면에도** 보여야 한다 (2.6.9항)
   - `contest-link` 는 **첫 화면의 대회 목록**에 (2.6.6항)
   - `leave-count` 는 **출제자 화면의 응시 목록**에 (2.6.6항)
   - `question-approve` 는 **승인한 문항에는 두지 않는다** (2.6.5항)
   - `start-attempt` 는 **이어 푸는 단추에는 붙이지 않는다** (2.6.6항)
   - 초안 카드 안에 **본문이 글자로** 보여야 한다. 입력 칸의 값으로만 두면 채점 프로그램이
     찾지 못한다 (2.6.10항)

5. 값 규칙도 본다.
   - `rank`·`score`·`elapsed` 는 **숫자만**. `3점`·`3/5` 는 틀림 (2.6.8항)
   - `result` 의 첫 낱말은 `제출`·`지각`·`막힘`·`실패` 넷 중 하나 (2.6.6항)
   - `build-sha` 는 `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 의 **앞 7자리** (2.6.9항)
   - `submitter` 는 `1923 김민경` (2.6.9항)

## 돌려줄 것

표 하나로 보고한다.

| 화면 | 있어야 할 표지 | 실제 | 빠진 것 | 위치·값 규칙 위반 | 판정 |
|---|---|---|---|---|---|

그리고 아래를 덧붙인다.

- `lib/testids.ts` 를 쓰지 않고 문자열을 직접 박은 줄 (파일:줄)
- 공고에 없는 이름(오타 의심)
- **실제로 화면을 열어 확인했는지, 소스만 읽었는지를 분명히 적는다.** 열어 보지 않았으면
  `〔확인 전〕` 로 남긴다. 공고 3.2절 8번은 찍지 않은 화면을 꾸며 넣으면 사례마다 10점을 깎는다.
- `docs/TEST-PLAN.md` D군 19건 가운데 이번 점검으로 **실제로 확인된** 번호. 상태 표시는
  **고치지 않고** 제출자에게 알린다.

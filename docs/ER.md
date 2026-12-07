# ER 다이어그램

「공정한 온라인 퀴즈 대회 웹 앱」의 표 사이 관계. 공고 3.3절 6번·4.2절 2번.

| 항목 | 값 |
|---|---|
| 기준 | `db/schema.sql` (커밋 `1293a30`), `docs/DESIGN.md` 4절 |
| 표 | `qz_` 로 시작하는 5개 + Supabase Auth 의 `auth.users` |
| 적용 상태 | **아직 DB 에 적용하지 않았다.** 이 그림은 `db/schema.sql` 의 정의를 그린 것이다 |

---

## 1. 그림

```mermaid
erDiagram
  AUTH_USERS  ||--o| QZ_PROFILES  : "가입하면 역할을 받는다"
  QZ_PROFILES ||--o{ QZ_CONTESTS  : "출제자가 개최한다"
  QZ_CONTESTS ||--o{ QZ_QUESTIONS : "문항을 담는다"
  QZ_CONTESTS ||--o{ QZ_ATTEMPTS  : "응시를 받는다"
  QZ_PROFILES ||--o{ QZ_ATTEMPTS  : "응시자가 응시한다"
  QZ_ATTEMPTS ||--o{ QZ_RESPONSES : "답안을 담는다"
  QZ_QUESTIONS ||--o{ QZ_RESPONSES : "답안이 가리킨다"

  AUTH_USERS {
    uuid id PK "Supabase Auth 가 만든다"
  }

  QZ_PROFILES {
    uuid user_id PK "FK auth.users.id"
    text display_name "순위표에 보이는 이름"
    text role "setter 또는 player, 바꿀 수 없다"
    timestamptz created_at
  }

  QZ_CONTESTS {
    uuid id PK
    uuid setter_id FK "qz_profiles.user_id"
    text title
    timestamptz starts_at "지금 이후"
    timestamptz ends_at "길이 6분~24시간"
    text source_text "대회 자료, 근거 문장을 여기서 찾는다"
    timestamptz created_at
  }

  QZ_QUESTIONS {
    uuid id PK
    uuid contest_id FK "qz_contests.id, ON DELETE CASCADE"
    text body
    text_array choices "정확히 4개"
    smallint correct_choice "1~4, 정답 공개 전에는 브라우저로 안 보낸다"
    boolean approved "승인 4조건을 통과해야 true"
    text criterion "판단 기준"
    text evidence "근거 문장"
    text evidence_source "근거의 출처"
    text origin "manual 또는 ai"
    timestamptz created_at
  }

  QZ_ATTEMPTS {
    uuid id PK
    uuid contest_id FK "qz_contests.id"
    uuid player_id FK "qz_profiles.user_id"
    timestamptz started_at
    timestamptz submitted_at "NULL 이면 아직 안 냈다"
    smallint score "지각이면 0"
    uuid_array question_order "그 응시에 보여 준 문항 순서"
    jsonb choice_order "문항별 선택지 순서"
    integer leave_count "화면을 벗어난 횟수"
    integer elapsed_seconds "생성 열, 초 단위 버림"
    boolean is_late "생성 열, 300 초를 넘을 때만 참"
  }

  QZ_RESPONSES {
    uuid attempt_id PK "FK qz_attempts.id, ON DELETE CASCADE"
    uuid question_id PK "FK qz_questions.id"
    smallint choice "1~4"
  }
```

> `auth.users` 는 **Supabase Auth 가 관리하는 표**다. 우리가 만들거나 고치지 않고, 외래 키로만
> 가리킨다. 그림에서는 `id` 만 그렸다.

---

## 2. 관계 표

| 부모 | 자식 | 열 | 수 | 지울 때 | 왜 |
|---|---|---|---|---|---|
| `auth.users` | `qz_profiles` | `user_id` | 1 : 0..1 | 제한 없음 | 가입한 사람 가운데 **역할을 받은 사람만** 행이 생긴다. 역할이 없으면 아무것도 못 한다 (공고 2.1절) |
| `qz_profiles` | `qz_contests` | `setter_id` | 1 : 0..N | 제한 없음 | 출제자 한 사람이 대회 여럿을 개최한다 |
| `qz_contests` | `qz_questions` | `contest_id` | 1 : 0..N | **CASCADE** | 대회를 지우면 문항도 함께 지운다 |
| `qz_contests` | `qz_attempts` | `contest_id` | 1 : 0..N | 제한 없음 | 응시 기록은 대회를 지워도 남긴다 |
| `qz_profiles` | `qz_attempts` | `player_id` | 1 : 0..N | 제한 없음 | 한 사람이 대회 여럿에 응시한다. **한 대회에는 한 번만** |
| `qz_attempts` | `qz_responses` | `attempt_id` | 1 : 0..N | **CASCADE** | 응시를 지우면 답안도 함께 지운다 |
| `qz_questions` | `qz_responses` | `question_id` | 1 : 0..N | 제한 없음 | 답안은 문항을 가리킨다 |

---

## 3. 키

| 표 | 기본 키 | 그 밖의 유일 제약 |
|---|---|---|
| `qz_profiles` | `user_id` (= `auth.users.id`) | — |
| `qz_contests` | `id` | — |
| `qz_questions` | `id` | — |
| `qz_attempts` | `id` | **`UNIQUE (contest_id, player_id)`** — 한 대회에 한 번만 응시 (공고 2.2절 4번) |
| `qz_responses` | **`(attempt_id, question_id)` 복합 키** | — |

`qz_responses` 에 `id` 를 두지 않았다. 공고 2.7.3항이 이 표에 `id` 를 요구하지 않고, 복합 키로
두면 **한 응시가 한 문항에 두 번 답하는 것을 DB 가 막는다**.

## 4. 인덱스

| 이름 | 표 | 열 | 무엇에 쓰나 |
|---|---|---|---|
| `qz_questions_contest_approved_idx` | `qz_questions` | `(contest_id, approved)` | 승인 문항 수 세기(5~20 검사), 응시 문항 조회 |
| `qz_attempts_contest_idx` | `qz_attempts` | `(contest_id)` | 순위표, 출제자의 응시 목록 |
| `qz_responses_attempt_idx` | `qz_responses` | `(attempt_id)` | 채점, 내 답안 보기 |

## 5. 그림에 보이지 않는 규칙

관계만으로는 못 지키는 규칙을 **CHECK 제약·생성 열·트리거**가 지킨다. 전체 정의는
`db/schema.sql`, 까닭은 `docs/DESIGN.md` 4.5절에 있다.

### 5.1 CHECK 제약

| 표 | 무엇 | 공고 |
|---|---|---|
| `qz_profiles` | `role IN ('setter','player')` | 2.1절 |
| `qz_contests` | `ends_at - starts_at` 이 **6분 ~ 24시간** | 2.2절 3번 |
| `qz_questions` | `choices` 길이 4, 원소 NOT NULL, `correct_choice` 1~4, `origin IN ('manual','ai')` | 2.4절 |
| `qz_attempts` | `leave_count >= 0`, `submitted_at >= started_at`, `(submitted_at IS NULL) = (score IS NULL)` | 2.2절 |
| `qz_responses` | `choice` 1~4 | 2.2절 |

### 5.2 생성 열 — DB 가 계산하므로 속일 수 없다

| 열 | 식 | 공고 |
|---|---|---|
| `qz_attempts.elapsed_seconds` | `floor(extract(epoch FROM (submitted_at - started_at)))` | 2.2절 6번 (초 단위 버림) |
| `qz_attempts.is_late` | 같은 값이 **`> 300`** 일 때만 참 | 2.2절 5번 (정확히 300초는 지각이 아니다) |

### 5.3 트리거 9개 (`qz_internal` 스키마, 모두 `SECURITY INVOKER`)

| 번호 | 표 | 때 | 막는 것 |
|---|---|---|---|
| T1 | `qz_contests` | BEFORE INSERT | 시작 시각이 지금 이후인지, 길이가 범위 안인지 |
| T2 | `qz_contests` | BEFORE UPDATE | 시작한 대회의 시각·설정 변경 |
| T3 | `qz_questions` | BEFORE INSERT/UPDATE/DELETE | 대회가 시작한 뒤의 문항 손질 |
| T4 | `qz_profiles` | BEFORE UPDATE | `role` 과 `user_id` 변경 |
| T5 | `qz_questions` | BEFORE UPDATE | 승인 4조건을 못 채운 승인 |
| T6 | `qz_attempts` | BEFORE UPDATE | 시작 정보(섞은 순서 포함) 변경, 두 번 제출 |
| T7 | `qz_attempts` | BEFORE UPDATE | `leave_count` 를 1 증가 아닌 값으로 바꾸기 |
| T8 | `qz_responses` | BEFORE UPDATE/DELETE | 낸 답안 고치기·지우기 |
| T9 | `qz_responses` | BEFORE INSERT | 이미 제출한 응시에 답안 더 넣기 |

### 5.4 제출 함수

`public.qz_submit_attempt(uuid, uuid[], smallint[], smallint)` 하나가 **답안 저장과
제출 시각·점수 기록을 한 트랜잭션**으로 처리한다. PostgREST 가 여러 문장을 한 트랜잭션으로
묶지 못하기 때문이다. `EXECUTE` 는 `service_role` 에만 있다 (`docs/DESIGN.md` 10.1절).

### 5.5 접근 제한

`qz_` 표 5개는 **RLS 를 켜고 정책을 하나도 만들지 않는다.** `PUBLIC`·`anon`·`authenticated`
의 테이블 권한을 회수하고 `service_role` 에만 부여한다. 그림에 보이는 모든 읽기·쓰기는
**서버 코드가 secret 키로** 한다 (`docs/DESIGN.md` 5절).

---

## 이력

| 판 | 날짜 | 무엇 |
|---|---|---|
| 1판 | 2026-12-07 | `db/schema.sql`(커밋 `1293a30`)의 정의로 처음 작성 |

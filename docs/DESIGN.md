# 설계 — 공정한 온라인 퀴즈 대회 웹 앱

## 0. 문서 정보

- **기준 문서**: `docs/기말 과제 공고 261204.pdf` (2026-12-04 보완판, 커밋 `5963398`).
  이 문서에서 「공고 2.2절 3번」, `(2.2-3)`처럼 적은 것은 모두 그 파일을 가리킨다.
- **앞 단계**: `docs/PRD.md` 5판(커밋 `489458d`). 이 설계는 PRD가 정한 「무엇을」을
  바꾸지 않고 「어떻게」만 정한다. PRD와 어긋나면 **PRD를 기준으로 삼는다**(16절에서 대조).
- **이 문서의 위치**: 공고 3.3절 2번이 정한 기본 경로 `docs/DESIGN.md`.
- **다음 단계**: `docs/PLAN.md`(구현 계획) → `docs/TEST-PLAN.md`(시험 계획).
- **표기 규약**
  - `[사용자 결정 필요]` — 공고가 정하지 않았고 **클로드가 임의로 정하지 않은 것.**
    18절에 모아 두었다. 이 표시가 붙은 항목은 결정 전까지 구현하지 않는다.
  - 〔클로드 판단〕 — 공고가 양쪽을 허용하거나 침묵해서 **설계에서 고른 것.** 까닭을 함께
    적는다. 제출자가 뒤집을 수 있다. PRD 12절이 「설계에서 고르면 되는 것」으로 넘긴
    항목이 여기에 해당한다.
  - 〔확인할 것〕 — 설계대로 되는지 **실제로 실행해 확인해야** 하는 것. 클로드가 아직
    확인하지 않았다. 시험 계획(`docs/TEST-PLAN.md`)으로 넘긴다.
  - 공고에 근거가 있으면 끝에 절·번호를 적는다.
- **아직 하지 않은 것**: 이 단계에서는 설계 문서만 쓴다. 코드, DB, 배포 설정은 손대지
  않았다. 이 문서의 SQL은 **설계안**이며 실제 DB에 적용하지 않았다.

---

## 1. 설계 원칙

공고 1.2절과 3.1.1항 허점 점검에서 나온 원칙 5가지다. 아래 모든 결정은 이 원칙을 따른다.

1. **화면에서 숨기는 것은 막은 것이 아니다.** 금지한 요청은 서버나 DB가 거부한다. 화면
   표시(숨김·비활성·「막힘」)는 공고 2.4절이 요구하는 **표시 방식일 뿐**이고, 판정은 늘
   서버에서 한다. (2.4, 3.1.1 허점 점검)
2. **브라우저는 DB에 직접 닿지 않는다.** 모든 `qz_` 테이블은 RLS 전면 거부 + 테이블 권한
   회수로 두 겹 막고, 읽기·쓰기는 서버만 한다. (PRD 5절 결정 (다))
3. **브라우저에 내려보내지 않은 것은 샐 수 없다.** 정답, 남의 답안, 섞기 전 번호는 서버
   응답에 **담지 않는다.** 화면에서 가리는 방식은 쓰지 않는다. (2.3-1, 2.3-3)
4. **시간과 점수는 서버만 정한다.** 클라이언트가 보낸 시각·점수·이탈 횟수는 쓰지 않는다.
   서버 시각(`now()`)과 서버 계산만 쓴다. (2.2-5, 2.2-6, 2.3-5)
5. **공고에 없는 제한을 더하지 않는다.** 공고가 침묵하는 곳은 넓히지도 좁히지도 않고,
   어느 쪽으로 정했는지 이 문서에 적는다. (PRD 13.2, 13.4)

---

## 2. 전체 구조

```
          ┌─────────────────────────────────────────────┐
          │ 브라우저 (채점 프로그램 / 사람)                │
          │  · data-testid 표지로 화면 요소를 찾음         │
          │  · 가진 키: publishable 키(= 옛 anon)만        │
          │  · 세션: HttpOnly 쿠키                        │
          └───────────────┬─────────────────────────────┘
                          │ HTTPS. 폼 제출과 POST /api/*
                          ▼
          ┌─────────────────────────────────────────────┐
          │ Next.js (Vercel) — 유일한 판정자               │
          │  ① 쿠키 → Supabase Auth로 user_id 확인        │
          │  ② qz_profiles에서 role 조회                  │
          │  ③ 공고 2장의 규칙 판정                        │
          │  ④ secret 키 클라이언트로 DB 읽기·쓰기          │
          │  ⑤ 내려보낼 열만 골라 직렬화                    │
          │  가진 키: publishable + secret + AI 키         │
          │           (모두 서버 환경 변수)                 │
          └───────────────┬─────────────────────────────┘
                          │ secret 키 (RLS 우회)      │ AI 키
                          ▼                          ▼
          ┌──────────────────────────────┐   ┌──────────────┐
          │ Supabase                     │   │ AI 공급자     │
          │  auth.users (Auth 관리)       │   │ [Q2]         │
          │  qz_* 5+ 테이블               │   └──────────────┘
          │  RLS: 전면 거부 (정책 0개)      │
          │  GRANT: anon·authenticated 회수│
          │  CHECK·UNIQUE·트리거로 규칙 못 박음│
          └──────────────────────────────┘
```

**핵심**: 브라우저가 가진 publishable 키로는 `qz_` 테이블에서 **아무 행도** 읽거나 쓸 수
없다. publishable 키는 공고 4.1절 3번에 따라 교수에게 제출하는 값이므로, 채점자가 그 키를
들고 테이블을 직접 때린다고 **전제한다.**

---

## 3. 기술 선택과 환경 변수

### 3.1 스택 〔클로드 판단〕

| 무엇 | 고른 것 | 까닭 |
|---|---|---|
| 프레임워크 | Next.js (App Router) | 공고 2.7.1항이 Next.js + Vercel을 못 박음 |
| 언어 | TypeScript | 열 이름·표지 이름을 상수로 묶어 철자 사고를 줄인다 (3.2절 5번 감점 방지) |
| 실행 환경 | Node.js 런타임 (Edge 아님) | secret 키를 쓰는 서버 클라이언트와 `pg` 계열 호환, 시각 처리 단순 |
| 꾸밈 | 최소한의 CSS (별도 UI 라이브러리 없음) | 보기 좋음은 PRD 비목표 N1. 의존성이 적을수록 표지가 사라질 위험이 적다 |
| 인증 | Supabase Auth + `@supabase/ssr` 쿠키 세션 | 깃허브 로그인과 이메일·비밀번호 로그인을 **둘 다** 요구 (2.7.1, 2.6.2). 비밀번호 저장·검증을 직접 만들면 그 자체가 허점 점검 대상이 된다 |
| DB 접근 | `@supabase/supabase-js` 2개 클라이언트 | 5.5절 |

### 3.2 환경 변수

| 이름 | 어디에 | 브라우저 노출 | 쓰는 곳 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel 환경 변수 | **노출됨(무해)** | Auth 호출 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel 환경 변수 | **노출됨(무해)** | Auth 호출. 공고 4.1절 3번에 따라 교수에게 제출하는 값 |
| `SUPABASE_SECRET_KEY` | Vercel 환경 변수 | **절대 안 됨** | 서버의 DB 읽기·쓰기 (RLS 우회) |
| `AI_API_KEY` | Vercel 환경 변수 | **절대 안 됨** | AI 문항 초안 |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Vercel이 자동 주입 | 노출됨(의도) | `build-sha` 표지 (2.6.9) |
| `NEXT_PUBLIC_SUBMITTER` | Vercel 환경 변수 | 노출됨(의도) | `submitter` 표지 |

규칙:
- `NEXT_PUBLIC_` 접두사가 **없는** 이름은 서버 파일에서만 읽는다. `'use client'` 파일에서
  읽지 않는다. (2.7.1 「오픈라우터 키」 불릿)
- 저장소에는 `.env.example`만 두고 값은 비운다. `.env*`는 `.gitignore`에 넣는다.
  커밋 기록에 키가 들어가면 공고 3.2절 3번으로 총점 5점 감점이다.
- DB 비밀번호는 앱이 쓰지 않는다. Supabase 대시보드에서만 쓴다. (2.7.1)
- 〔확인할 것〕 배포 뒤 브라우저 번들에서 `SUPABASE_SECRET_KEY`와 `AI_API_KEY` 문자열이
  검색되지 않는지 실제로 확인한다. (시험 계획)

### 3.3 아직 정하지 않은 것

- `[사용자 결정 필요] D-Q1` Supabase 프로젝트를 새로 만들지, 활성 프로젝트
  `kkk617-alt's Project`에 `qz_` 테이블을 얹을지. 공고 2.7.2항은 양쪽을 허용한다.
  → 18절
- `[사용자 결정 필요] D-Q2` AI 공급자·모델과 키. 공고는 공급자를 지정하지 않는다.
  → 18절. **결정 전에도 12절의 실패 경로는 먼저 만든다**(실패 경로가 기본 기능 ⑧의
  절반이므로).

---

## 4. Supabase DB 설계

공고 2.7.3항 목록은 **최소한의 구조**다. 목록의 테이블·열 이름은 그대로 쓰고, 필요한 것을
더한다. 더한 것은 `README.md`에 명시한다. (2.7.2, 4.2절 2번)

### 4.1 ER 다이어그램

```
   auth.users (Supabase Auth가 관리. 우리가 만들지 않음)
        │ id
        │
        │ 1:1
        ▼
┌──────────────────────┐
│ qz_profiles          │
│ ■ user_id  (PK, FK)  │──────────┐
│   display_name       │          │
│   role setter|player │          │ 1:N (setter_id)
│   created_at         │          │
└──────────────────────┘          ▼
        │              ┌───────────────────────────┐
        │              │ qz_contests               │
        │              │ ■ id (PK)                 │
        │              │   setter_id (FK→profiles) │
        │              │   title                   │
        │              │   starts_at  ends_at      │
        │              │   source_text   ← 더함     │
        │              │   created_at    ← 더함     │
        │              └──────┬──────────┬─────────┘
        │                 1:N │          │ 1:N
        │                     ▼          ▼
        │     ┌──────────────────────┐  ┌────────────────────────┐
        │     │ qz_questions         │  │ qz_attempts            │
        │     │ ■ id (PK)            │  │ ■ id (PK)              │
        │     │   contest_id (FK)    │  │   contest_id (FK)      │
        │     │   body               │  │   player_id (FK→prof.) │◄─┐
        │     │   choices text[4]    │  │   started_at           │  │
        │     │   correct_choice 1-4 │  │   submitted_at         │  │ 1:N
        │     │   approved bool      │  │   score                │  │ (player_id)
        │     │   criterion     ←더함 │  │   question_order ←더함  │  │
        │     │   evidence      ←더함 │  │   choice_order  ←더함   │  │
        │     │   evidence_src  ←더함 │  │   leave_count   ←더함   │  │
        │     │   origin        ←더함 │  │   elapsed_seconds ←생성 │  │
        │     │   created_at    ←더함 │  │   is_late         ←생성 │  │
        │     └──────┬───────────────┘  └──────┬─────────────────┘  │
        │            │ 1:N                     │ 1:N                │
        │            │   ┌─────────────────────▼──────┐             │
        │            └──►│ qz_responses               │             │
        │                │ ■ (attempt_id, question_id) PK           │
        │                │   choice 1-4 (섞기 전 번호)  │             │
        │                └────────────────────────────┘             │
        └────────────────────────────────────────────────────────────┘

   ■ = 기본 키.  ←더함 = 공고 2.7.3항 목록에 없고 우리가 더한 열.
   ←생성 = 다른 열에서 계산되는 생성 열(4.4절).
```

관계 요약 (공고 3.3절 6번의 보고서 ER 설명에 그대로 쓸 수 있게 적는다):

| 관계 | 뜻 | 외래 키 |
|---|---|---|
| `qz_profiles` 1 : N `qz_contests` | 출제자 한 명이 대회 여러 개를 개최한다 | `qz_contests.setter_id → qz_profiles.user_id` |
| `qz_contests` 1 : N `qz_questions` | 대회 하나에 문항 여러 개가 속한다 | `qz_questions.contest_id → qz_contests.id` |
| `qz_contests` 1 : N `qz_attempts` | 대회 하나에 응시 여러 건이 생긴다 | `qz_attempts.contest_id → qz_contests.id` |
| `qz_profiles` 1 : N `qz_attempts` | 응시자 한 명이 여러 대회에 응시한다 | `qz_attempts.player_id → qz_profiles.user_id` |
| `qz_attempts` 1 : N `qz_responses` | 응시 하나에 문항별 답 여러 개가 속한다 | `qz_responses.attempt_id → qz_attempts.id` |
| `qz_questions` 1 : N `qz_responses` | 문항 하나가 여러 응시에서 답해진다 | `qz_responses.question_id → qz_questions.id` |
| `qz_contests` × `qz_profiles` **유일** | 한 사람은 한 대회에 응시 **1건**만 | `UNIQUE (contest_id, player_id)` (2.2-4) |

### 4.2 테이블별 열 정의

공고 2.7.3항이 못 박은 열은 **고정**으로, 우리가 더한 열은 **더함**으로 적는다.

#### `qz_profiles`

| 열 | 형 | 구분 | 설명 |
|---|---|---|---|
| `user_id` | `uuid` PK, `→ auth.users(id)` | 고정 | 로그인한 사용자의 고유 번호 (2.7.3) |
| `display_name` | `text NOT NULL` | 고정 | 순위표의 `name`에 쓰는 이름 (2.3-4, 2.6.8) |
| `role` | `text NOT NULL CHECK (role IN ('setter','player'))` | 고정 | `setter` 또는 `player`. **다른 테이블로 옮기지 않는다** (2.7.2) |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | 더함 | 기록용 |

- **앱은 이 테이블에 행을 만들지 않고 `role`을 쓰지도 않는다.** 역할은 DB에서 직접 넣어
  결정한다 — 공고 2.1절의 세 방법 가운데 「DB에서 결정하기」이고 제출자가 이 방법을
  골랐다. (PRD 6.1, 13.4)
- 그러므로 `role`을 바꾸는 서버 경로가 **0개**다. 공고 2.1절 「처음 정한 뒤에는 바꿀 수
  없어야 함」과 2.3절 5번 「자기 것도 마찬가지」가 구조로 지켜진다.
- 그 위에 트리거로 한 겹 더 못 박는다(4.5절 T4): `role`과 `user_id`의 UPDATE를 거부한다.
  secret 키는 RLS를 우회하므로, **서버 코드에 사고가 나도 DB가 막게** 하려는 것이다.

#### `qz_contests`

| 열 | 형 | 구분 | 설명 |
|---|---|---|---|
| `id` | `uuid PK DEFAULT gen_random_uuid()` | 고정 | |
| `setter_id` | `uuid NOT NULL → qz_profiles(user_id)` | 고정 | 개최한 출제자 |
| `title` | `text NOT NULL` | 고정 | `contest-title` |
| `starts_at` | `timestamptz NOT NULL` | 고정 | `contest-starts`. 한국 시각으로 해석해 저장 (2.6.10) |
| `ends_at` | `timestamptz NOT NULL` | 고정 | `contest-ends` |
| `source_text` | `text NOT NULL DEFAULT ''` | 더함 | 대회의 자료. `source-text` 칸의 값. 승인할 때 근거 문장이 이 안에 있는지 **서버와 트리거가** 확인한다 (2.5-3, 2.5-4) |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | 더함 | |

- 자료를 별도 테이블로 빼지 않고 `qz_contests`의 열로 둔다 〔클로드 판단〕. 까닭: 자료는
  대회당 1건이고(2.5-1 「출제자가 자료를 글로 붙여 넣으면」), 승인 트리거가 같은 행에서
  읽을 수 있어 조인이 줄어든다. 공고 2.5절 4번은 「저장할 테이블과 열은 스스로 정함」이라고
  적어 이를 허용한다.
- 정답 공개 시각은 열로 두지 않고 `ends_at + interval '300 seconds'`로 계산한다
  〔클로드 판단〕. 까닭: 값이 둘로 갈라져 어긋날 자리를 만들지 않는다. (2.3-1)

#### `qz_questions`

| 열 | 형 | 구분 | 설명 |
|---|---|---|---|
| `id` | `uuid PK DEFAULT gen_random_uuid()` | 고정 | |
| `contest_id` | `uuid NOT NULL → qz_contests(id) ON DELETE CASCADE` | 고정 | |
| `body` | `text NOT NULL` | 고정 | 본문. `question-body` |
| `choices` | `text[] NOT NULL CHECK (array_length(choices,1) = 4)` | 고정 | 선택지 4개 배열. **4지선다** (2.2-1, 2.7.3) |
| `correct_choice` | `smallint NOT NULL CHECK (correct_choice BETWEEN 1 AND 4)` | 고정 | **섞기 전** 출제자가 넣은 순서의 번호 (2.7.3) |
| `approved` | `boolean NOT NULL DEFAULT false` | 고정 | 저장하면 초안(`false`), 승인하면 `true` (2.2-2) |
| `criterion` | `text NOT NULL DEFAULT ''` | 더함 | 판단 기준. `question-criterion` (2.5-3, 2.5-4) |
| `evidence` | `text NOT NULL DEFAULT ''` | 더함 | 근거 문장. `question-evidence` |
| `evidence_source` | `text NOT NULL DEFAULT ''` | 더함 | 근거의 출처. `question-evidence-source` |
| `origin` | `text NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual','ai'))` | 더함 | 손 입력인지 AI 초안인지. 보고서에서 AI 초안 기능을 설명할 때 쓴다 |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | 더함 | 초안 목록 정렬 |

- `choices`를 `text[]`로 둔다 〔클로드 판단〕. 공고 2.7.3항이 「`text[]` 또는 `jsonb` 배열」을
  모두 허용한다. `text[]`가 길이 검사(`array_length = 4`)와 상이 검사를 SQL로 쓰기 쉽다.
- **AI가 만든 초안도 손으로 넣은 초안과 같은 테이블·같은 열에 들어간다.** 구분은 `origin`
  뿐이고, 승인 규칙은 완전히 같다. (2.5-3 「대상: 손으로 넣은 것이든 AI가 만든 것이든 모든 초안」)

#### `qz_attempts`

| 열 | 형 | 구분 | 설명 |
|---|---|---|---|
| `id` | `uuid PK DEFAULT gen_random_uuid()` | 고정 | |
| `contest_id` | `uuid NOT NULL → qz_contests(id)` | 고정 | |
| `player_id` | `uuid NOT NULL → qz_profiles(user_id)` | 고정 | |
| `started_at` | `timestamptz NOT NULL DEFAULT now()` | 고정 | **서버 시각만** 쓴다. 클라이언트가 보낸 값은 받지 않는다 (2.2-5) |
| `submitted_at` | `timestamptz` (NULL 허용) | 고정 | NULL이면 미제출 |
| `score` | `smallint` (NULL 허용) | 고정 | 맞힌 문항 수. 서버가 계산해 제출 때 한 번 쓴다 (2.2-6) |
| `question_order` | `uuid[] NOT NULL` | 더함 | 이 응시에서 문항을 **보여 줄 순서**(문항 id 배열). 저장해 두므로 새로 고쳐도 같은 순서 (2.2-4, 2.2-7) |
| `choice_order` | `jsonb NOT NULL` | 더함 | `{"문항id": [3,1,4,2], ...}` — 화면 위치 k번째에 보일 **섞기 전 선택지 번호** |
| `leave_count` | `integer NOT NULL DEFAULT 0 CHECK (leave_count >= 0)` | 더함 | 화면 이탈 횟수. `leave-count` (2.2-8) |
| `elapsed_seconds` | 생성 열 (4.4절) | 더함 | `submitted_at − started_at`, 초 단위 내림 (2.2-6) |
| `is_late` | 생성 열 (4.4절) | 더함 | `elapsed_seconds > 300` (2.2-5) |

#### `qz_responses`

| 열 | 형 | 구분 | 설명 |
|---|---|---|---|
| `attempt_id` | `uuid NOT NULL → qz_attempts(id) ON DELETE CASCADE` | 고정 | |
| `question_id` | `uuid NOT NULL → qz_questions(id)` | 고정 | |
| `choice` | `smallint NOT NULL CHECK (choice BETWEEN 1 AND 4)` | 고정 | 고른 선택지의 **섞기 전** 번호 (2.7.3) |
| — | `PRIMARY KEY (attempt_id, question_id)` | 더함(제약) | 한 응시에 한 문항 한 답. 공고가 `id` 열을 요구하지 않으므로 복합 기본 키로 둔다 |

- 브라우저는 **화면 위치**(1~4)를 보내고, 서버가 `choice_order`로 섞기 전 번호로 되돌려
  저장한다. 그래서 브라우저에는 섞기 전 번호가 한 번도 내려가지 않는다. (PRD 10절 19번)

### 4.3 제약과 인덱스

| 무엇 | 왜 |
|---|---|
| `qz_attempts UNIQUE (contest_id, player_id)` | 한 대회에 한 번만 응시. 동시 요청 2건도 DB가 막는다 (2.2-4, PRD 10절 10번) |
| `qz_responses PRIMARY KEY (attempt_id, question_id)` | 한 문항에 답 1개 |
| `qz_contests CHECK (ends_at - starts_at BETWEEN interval '6 minutes' AND interval '24 hours')` | 대회 길이 6분~24시간 (2.2-3) |
| `qz_questions CHECK (correct_choice BETWEEN 1 AND 4)` / `qz_responses CHECK (choice BETWEEN 1 AND 4)` | 1~4 범위 (2.7.3) |
| `qz_questions CHECK (array_length(choices,1) = 4)` | 4지선다 (2.2-1) |
| `qz_profiles CHECK (role IN ('setter','player'))` | 역할 값 고정 (2.1) |
| `qz_attempts CHECK (submitted_at IS NULL OR submitted_at >= started_at)` | 제출이 시작보다 앞설 수 없다 |
| `qz_attempts CHECK ((submitted_at IS NULL) = (score IS NULL))` | 미제출인데 점수가 있거나 그 반대인 상태를 못 만든다 |
| 인덱스 `qz_questions (contest_id, approved)` | 승인 문항 수 세기(5~20 검사)와 응시 문항 조회 |
| 인덱스 `qz_attempts (contest_id)` | 순위표와 응시 목록 |
| 인덱스 `qz_responses (attempt_id)` | 채점과 내 답안 |

**시작 시각이 지금 이후여야 한다는 조건(2.2-3)은 CHECK 제약으로 둘 수 없다.** `now()`는
불변 함수가 아니어서 CHECK에 쓸 수 없기 때문이다. 그래서 이 조건은 **서버 코드와 트리거**로
막는다(4.5절 T1). 〔확인할 것〕 트리거가 실제로 거부하는지 DB에서 직접 INSERT해 확인한다.

### 4.4 생성 열

```sql
elapsed_seconds integer GENERATED ALWAYS AS (
  CASE WHEN submitted_at IS NULL THEN NULL
       ELSE floor(extract(epoch FROM (submitted_at - started_at)))::integer END
) STORED,

is_late boolean GENERATED ALWAYS AS (
  CASE WHEN submitted_at IS NULL THEN NULL
       ELSE floor(extract(epoch FROM (submitted_at - started_at))) > 300 END
) STORED
```

까닭 〔클로드 판단〕:
- 공고 2.2절 6번은 걸린 시간을 `submitted_at − started_at`의 **초 단위 내림**으로 못 박았다.
  이 값을 애플리케이션에서 계산하면 순위표·내 답안·응시 목록 세 곳에서 계산이 어긋날 수 있다.
  생성 열로 두면 **한 군데에만 있다.**
- 지각 판정(`> 300`)을 DB가 들고 있으므로, 순위표 조회가
  `WHERE submitted_at IS NOT NULL AND is_late = false`로 끝난다. 공고 2.3절 4번
  「제한 시간 안에 제출한 응시만」을 조회문 한 줄로 지킨다.
- 생성 열은 애플리케이션이 **쓸 수 없다.** 걸린 시간과 지각 여부를 조작할 경로가 사라진다.
  (PRD 10절 15·16번)
- **경계**: 정확히 300초는 지각이 **아니다.** 공고 2.2절 5번이 「제한 시간이 지난 뒤 제출한
  답안」을 지각으로 적으므로, 300초까지는 제한 시간 안이다. 채점 프로그램은 315초쯤에
  제출하므로(2.6.10) 지각으로 판정된다.
- 〔확인할 것〕 `extract(epoch FROM interval)`과 `floor`가 생성 열에 쓸 수 있는 불변 함수인지
  실제 Supabase Postgres에서 확인한다. 거부되면 대안은 ① 제출할 때 서버가 계산해 보통 열에
  넣고 트리거로 UPDATE를 막는 방식, ② 뷰에서 계산하는 방식이다. 어느 쪽이든 「값은 한
  군데에만 둔다」는 원칙은 지킨다.

### 4.5 트리거로 못 박을 규칙

서버 코드가 규칙을 판정하지만, **서버 코드는 secret 키를 쓰므로 RLS가 막아 주지 않는다.**
코드 한 군데를 빠뜨렸을 때 마지막으로 막는 자리가 트리거다. 공고 2.4절도 「규칙에서 금지한
요청은 서버**나 DB**가 막아야 함」이라고 적는다.

| # | 트리거 | 무엇을 막나 | 공고 근거 |
|---|---|---|---|
| T1 | `qz_contests` BEFORE INSERT | `starts_at <= now()`이면 거부. `ends_at - starts_at` 범위 밖이면 거부(CHECK와 이중) | 2.2-3 |
| T2 | `qz_contests` BEFORE UPDATE | 그 대회의 `starts_at`이 이미 지났으면 `starts_at`·`ends_at`·`source_text` 변경을 거부 | 2.2-3 |
| T3 | `qz_questions` BEFORE INSERT / UPDATE / DELETE | 그 문항이 속한 대회의 `starts_at`이 지났으면 **모두 거부**(추가·삭제·수정·승인·승인 취소) | 2.2-3 |
| T4 | `qz_profiles` BEFORE UPDATE | `role` 또는 `user_id`가 바뀌면 거부 | 2.1, 2.3-5 |
| T5 | `qz_questions` BEFORE UPDATE | `approved`를 `false → true`로 바꿀 때 **승인 4조건**을 검사해 어기면 거부 | 2.5-3 |
| T6 | `qz_attempts` BEFORE UPDATE | `started_at`·`contest_id`·`player_id` 변경 거부. `submitted_at`과 `score`는 **NULL일 때 한 번만** 쓸 수 있고, 이미 값이 있으면 거부 | 2.2-4, 2.3-5 |
| T7 | `qz_attempts` BEFORE UPDATE | `leave_count`는 **1 증가만** 허용(`NEW.leave_count = OLD.leave_count + 1`). 감소·0 되돌리기 거부 | 2.2-8, 2.3-5 |
| T8 | `qz_responses` BEFORE UPDATE / DELETE | 모두 거부. 제출한 답안은 고칠 수 없다 | 2.2-4, 2.3-5 |

T5의 승인 4조건 (공고 2.5절 3번 그대로):

```
① 최상급 표현이 들었으면 criterion이 비어 있지 않아야 한다
   최상급 표현: 가장 | 최초 | 최고 | 제일 | 최대 | 최소
   보는 범위: body 와 choices 4개 전부  ← 〔클로드 판단〕 PRD FR-4.7과 같다.
   공고는 "최상급 표현이 든 문항"이라고만 적고 본문만인지 적지 않았다. 넓게 보면
   승인 차단을 빠뜨리지 않는다.
② evidence가 비어 있지 않고, 그 문장이 그 대회의 source_text 안에 그대로 있어야 한다
   → position(evidence in (SELECT source_text FROM qz_contests WHERE id = NEW.contest_id)) > 0
   "그대로"의 범위: 앞뒤 공백만 떼고 그 밖의 글자는 하나도 바꾸지 않고 비교한다 〔클로드 판단〕
③ evidence_source가 비어 있지 않아야 한다
④ choices 4개가 서로 달라야 한다
   → (SELECT count(DISTINCT c) FROM unnest(NEW.choices) c) = 4
```

- **승인 문항 수를 20개에서 막지 않는다** 〔클로드 판단〕. 공고 2.2절 3번은 「승인한 문항 수가
  5개 이상 20개 이하일 때만 **응시를 시작**할 수 있음」이라고 적어 **응시 시작**만 제한한다.
  승인 자체를 막는 문장은 없으므로 공고에 없는 제한을 더하지 않는다(설계 원칙 5).
- 〔확인할 것〕 T1~T8이 실제로 거부하는지, 트리거를 우회하는 경로(`COPY`, 대량 UPDATE)가
  없는지 Supabase MCP로 확인한다. (공고 3.3절 4번의 증거로도 쓴다)

### 4.6 `db/schema.sql`

- 공고 2.7.2항은 마감 판의 DB 정의(**테이블·제약·정책**)를 `db/schema.sql`로 저장소에 넣게
  한다. 이 설계 문서의 SQL은 **설계안**이고, `db/schema.sql`은 **실제 DB에서 내보낸 것**으로
  만든다. 둘이 어긋나면 실제 DB가 기준이다.
- 만드는 방법: Supabase MCP에게 현재 테이블·제약·정책을 SQL로 내보내게 한다. (2.7.2)
- 마감 뒤에는 테이블·제약·정책을 고치지 않는다. 고치면 공고 3.2절 1번 ②로 총점 5점 감점이다.

---

## 5. 접근 제한 설계 (RLS와 테이블 권한)

PRD 5절에서 제출자가 고른 방식은 **(다) 강의 7장 방식과 8장 방식을 함께 쓰기**다.
`README.md`에 적을 답은 「2가지 방식을 함께 씀」이다. (2.7.1, 4.2절 2번)

### 5.1 두 겹으로 막는다

```
브라우저가 publishable 키로 qz_ 테이블을 직접 때림
        │
        ├─ 1겹: GRANT 회수 ─────────────────────────────┐
        │   anon·authenticated 롤에게 테이블 권한이 없음  │ → 권한 오류
        │                                              │
        └─ 2겹: RLS 전면 거부 ──────────────────────────┤
            RLS 켜짐 + 정책 0개 → 보이는 행이 0개        │ → 빈 결과

서버가 secret 키로 때림
        └─ RLS 우회(설계상 의도). 규칙 판정은 서버 코드가,
           마지막 방어는 4.5절 트리거가 한다
```

**왜 두 겹인가.** RLS만 켜면 정책을 하나 잘못 써서 조용히 열릴 수 있다. GRANT를 회수하면
정책 실수와 무관하게 막힌다. 반대로 GRANT 회수만 하면, 나중에 누군가(또는 클로드가) 권한을
되돌렸을 때 전부 열린다. 공고 3.3절 4번이 보고서에 **「RLS 정책과 테이블 권한」을 확인한
대화 화면**을 요구하는 것도 이 둘이 다른 층이기 때문이다.

### 5.2 롤별 권한

| 롤 | 누구 | `qz_*` 테이블 권한 | RLS 정책 | 결과 |
|---|---|---|---|---|
| `anon` | 비로그인 브라우저 (publishable 키) | **없음** (SELECT·INSERT·UPDATE·DELETE 모두 REVOKE) | 0개 | 아무것도 못 읽고 못 씀 |
| `authenticated` | 로그인한 브라우저 (publishable 키 + 사용자 토큰) | **없음** (모두 REVOKE) | 0개 | 아무것도 못 읽고 못 씀 |
| `service_role` | 서버만 (secret 키) | 전부 | RLS 우회 | 서버 코드가 판정한 것만 수행 |

```sql
-- 모든 qz_ 테이블에 적용
ALTER TABLE qz_profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_contests  ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_attempts  ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_responses ENABLE ROW LEVEL SECURITY;

-- 정책은 단 하나도 만들지 않는다. RLS가 켜지고 정책이 없으면 기본은 "보이는 행 0개"다.

-- 그 위에 테이블 권한을 회수한다
REVOKE ALL ON qz_profiles, qz_contests, qz_questions, qz_attempts, qz_responses
  FROM anon, authenticated;

-- 앞으로 만들 테이블에도 같은 기본값이 적용되게 한다
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
```

- 〔확인할 것〕 Supabase는 `public` 스키마의 테이블에 `anon`·`authenticated` 권한을 기본으로
  주므로, **위 REVOKE가 실제로 적용되었는지** Supabase MCP로 테이블 권한을 조회해 확인한다.
  이 확인 화면이 공고 3.3절 4번의 증거 2번째가 된다.
- 〔확인할 것〕 publishable 키로 `/rest/v1/qz_questions?select=*`를 직접 호출해 정답이
  내려오지 않는지 확인한다. (PRD 10절 1번)
- 〔확인할 것〕 공고 3.3절 4번의 3번째 증거(「클로드에게 시켜 Supabase MCP로 접근 설정을
  바꾼 대화 화면」)는 이 RLS·권한 설정을 **실제로 적용하는 작업 자체**로 만든다.

### 5.3 외부인이 봐야 하는 것도 RLS로 열지 않는다

공고 2.1절은 외부인이 대회 목록·대회 화면·순위표를 볼 수 있어야 한다고 한다. 이를 RLS의
공개 읽기 정책으로 열지 **않는다.**

까닭: 정책으로 `qz_contests`를 공개 SELECT로 열면 그 테이블의 **모든 열**이 열린다
(`source_text`까지). 열 단위로 가리려면 뷰를 또 만들어야 하고, 그 뷰의 권한을 다시 확인해야
한다. 서버가 필요한 열만 골라 내려보내는 쪽이 확인할 자리가 적다.

그래서 외부인용 데이터도 서버 컴포넌트가 secret 키로 읽어 **고른 열만** 직렬화한다.

| 화면 | 외부인에게 내려보내는 열 | 내려보내지 않는 것 |
|---|---|---|
| 첫 화면 대회 목록 | `id`, `title`, `starts_at`, `ends_at`, 상태(계산값) | `source_text`, `setter_id`의 이메일 |
| 대회 화면 | 위 + 출제자 `display_name` | 문항, 정답, 자료, 응시 목록, 이탈 횟수 |
| 순위표 | `rank`, `display_name`, `score`, `elapsed_seconds` | **이메일**(2.3-4), `player_id`, `leave_count`, 지각·미제출 응시 |

### 5.4 세션 처리

```
① 로그인: POST /api/auth/login (이메일·비밀번호) 또는 GET /auth/callback (깃허브)
           → 서버가 Supabase Auth를 호출하고 세션을 HttpOnly·Secure·SameSite=Lax 쿠키에 쓴다
② 매 요청: 서버가 쿠키를 읽어 Supabase Auth에 user를 물어 user_id를 얻는다
③ 역할:   user_id로 qz_profiles를 조회해 role을 얻는다. 행이 없으면 "역할 없음"
```

- 사용자가 보낸 **본문(body)의 `user_id`·`player_id`·`role`은 절대 믿지 않는다.** 주체는
  언제나 쿠키에서 확인한 `user_id`다. (PRD 10절 3·6·7번)
- 세션 확인은 **토큰을 서버에서 검증하는 방법**으로 한다(`auth.getUser()` 계열). 쿠키에 담긴
  내용을 해독만 해서 믿는 방법(`getSession()` 계열)은 쓰지 않는다. 위조한 쿠키를 그대로
  받아들일 수 있기 때문이다. 〔확인할 것〕 쿠키를 손으로 고쳐 넣고 거부되는지 확인한다.
- 쿠키는 `HttpOnly`로 두어 스크립트가 읽지 못하게 한다. `SameSite=Lax`로 두어 다른 사이트의
  양식이 우리 서버에 쓰기 요청을 보내지 못하게 한다(CSRF).

### 5.5 서버 전용 모듈의 위치와 가드

```
app/                     화면 (서버 컴포넌트가 기본)
  layout.tsx             머리글(logout) · 꼬리말(build-sha, submitter)
  page.tsx               첫 화면
  login/page.tsx         /login (첫 화면과 같은 폼)
  contests/new/page.tsx  대회 개최
  contests/[id]/page.tsx 대회 화면
  contests/[id]/attempt/page.tsx    응시 화면
  contests/[id]/leaderboard/page.tsx 순위표 화면
  attempts/[id]/page.tsx 내 답안 화면
  auth/callback/route.ts 깃허브 로그인 복귀
  api/.../route.ts       8절의 쓰기 경로
lib/
  server/db.ts           secret 키 클라이언트. 'server-only' 선언
  server/auth.ts         쿠키 → user_id → role
  server/rules.ts        공고 2장의 규칙 판정 함수 (순수 함수로 두어 시험하기 쉽게)
  server/ai.ts           AI 호출과 실패 처리
  testids.ts             45개 표지 이름 상수 (철자 사고 방지)
```

- `lib/server/*`는 맨 위에 `import 'server-only'`를 둔다. 클라이언트 컴포넌트가 실수로
  가져오면 **빌드가 깨져** 알려 준다. 키가 번들에 섞여 들어가는 사고를 빌드 단계에서 잡는다.
  (2.7.1, 3.2-3)
- `lib/server/rules.ts`는 DB도 네트워크도 모르는 순수 함수로 둔다. 공고 2장의 숫자(300초,
  6분~24시간, 5~20개, 공개 시각)를 여기 한 군데에 모아 두고, 시험 계획에서 단위 시험으로
  확인한다.

---

## 6. 사용자 역할별 권한

### 6.1 권한표

`역할 없음`은 **로그인했으나 `qz_profiles` 행이나 `role`이 없는 사용자**다. 역할을 DB에서
결정하는 방식(PRD 6.1)에서는 이 상태가 정상적으로 생긴다(예: 처음 깃허브로 로그인한 사람).

| 동작 | 외부인 | 역할 없음 | `player` | `setter` (자기 대회) | `setter` (남의 대회) |
|---|---|---|---|---|---|
| 대회 목록 보기 (시작 전·진행 중·끝난 것 전부) | ○ | ○ | ○ | ○ | ○ |
| 대회 화면의 공개 정보 보기 | ○ | ○ | ○ | ○ | ○ |
| 순위표 보기 | ○ | ○ | ○ | ○ | ○ |
| 대회 개최 | ✗ | ✗ | ✗ | ○ | — |
| 자료(`source-text`) 저장 | ✗ | ✗ | ✗ | ○ (시작 전) | ✗ |
| 문항 저장(초안) | ✗ | ✗ | ✗ | ○ (시작 전) | ✗ |
| AI 초안 만들기 | ✗ | ✗ | ✗ | ○ (시작 전) | ✗ |
| 문항 승인 | ✗ | ✗ | ✗ | ○ (시작 전 + 4조건) | ✗ |
| 응시 목록과 `leave-count` 보기 | ✗ | ✗ | ✗ | ○ | ✗ |
| 공개 시각 **전** 정답 보기 | ✗ | ✗ | ✗ | ○ | ✗ |
| 응시 시작 | ✗ | ✗ | ○ (조건 충족 시) | **✗ (자기 대회 금지)** | ○ (막지 않음) |
| 답안 제출 | ✗ | ✗ | ○ (자기 응시) | ✗ | ○ (자기 응시) |
| 내 답안·내 점수 보기 | ✗ | ✗ | ○ (자기 것만) | — | ○ (자기 것만) |
| 공개 시각 **뒤** 자기 답안 + 정답 보기 | ✗ | ✗ | ○ | — | ○ |
| 남의 답안 보기 | ✗ | ✗ | ✗ | ✗ | ✗ |
| 역할·점수 바꾸기 | ✗ | ✗ | ✗ | ✗ | ✗ |

`—`는 그 조합이 생기지 않는 자리다. 표의 근거:

- 외부인의 열람 범위는 공고 2.1절이 「대회 목록, 대회 화면, 순위표**만**」으로 못 박았다.
- **출제자가 자기 대회에 응시하는 것은 막고, 남의 대회에 응시하는 것은 막지 않는다.**
  앞은 공고 2.1절이 명시한 금지이고, 뒤는 공고에 금지 문장이 없다. 제출자가 2026-12-04에
  이렇게 결정했다. (PRD 6.2, 13.4)
- 그래서 **응시 시작 검사는 `role`을 보지 않는다.** `qz_contests.setter_id`가 자기
  `user_id`인지만 본다. (PRD FR-5.2, FR-5.3)
- 「역할 없음」 사용자는 **안내만 본다.** 「역할이 정해지지 않았습니다」를 보이고, 개최·자료·
  문항·승인·응시 시작 요청은 서버가 모두 거부한다. 외부인이 볼 수 있는 것은 그대로 본다.
  (PRD FR-1.3)

### 6.2 정답을 볼 수 있는 사람 〔클로드 판단〕

공고 2.3절 1번은 공개 시각 **전**만 못 박았다(「그 전에는 그 대회의 출제자 말고는 누구도
정답을 볼 수 없음」). 공개 시각 **뒤**에 누구까지 볼 수 있는지는 적지 않았다. 설계는 좁은
쪽으로 정한다.

| 때 | 정답을 받는 사람 | 까닭 |
|---|---|---|
| 공개 시각 전 | 그 대회의 출제자만 | 2.3절 1번 명시 |
| 공개 시각 뒤 | 그 대회의 출제자 + **그 대회에 응시해 제출한 본인**(자기 답안 화면에서) | 2.3절 2번 「정답 공개 시각이 지나면 자기 답안과 정답을 함께 볼 수 있다」 |
| 공개 시각 뒤에도 안 받는 사람 | 외부인, 그 대회에 응시하지 않은 로그인 사용자 | 공고 2.1절이 외부인의 범위를 「대회 목록·대회 화면·순위표만」으로 한정한다. 정답은 그 셋에 들어가지 않는다 |

좁게 잡는 까닭: 공고가 침묵하는 틈을 넓히면 허점 점검에서 「정답 공개 전에 정답을 읽으려
하면 막는가」류의 시험을 통과하지 못할 위험만 커진다. 좁혀도 공고의 어느 문장도 어기지
않는다.

---

## 7. 화면과 경로

### 7.1 화면 목록

공고 2.6.1항이 표지의 화면별 위치를 정한다. 공고가 양쪽을 허용한 곳은 〔클로드 판단〕으로
고르고 까닭을 적는다.

| 경로 | 화면 | 누가 보나 | 결정과 까닭 |
|---|---|---|---|
| `/` | 첫 화면 | 누구나 | **로그인 칸을 첫 화면에 둔다** 〔클로드 판단〕. 2.6.1항은 「첫 화면이나 `/login`」을 허용한다. 채점 프로그램의 화면 이동이 한 번 줄어든다. 대회 목록도 여기 둔다(2.6.1항이 못 박음) |
| `/login` | 로그인 | 누구나 | 첫 화면과 **같은 폼 컴포넌트**를 한 번 더 보인다 〔클로드 판단〕. 채점 프로그램이 어느 쪽을 찾아도 맞는 쪽을 택한다(보험). 공고가 금지하지 않는다 |
| `/contests/new` | 대회 개최 | 로그인한 `setter` | **개최 칸을 첫 화면에 두지 않고 이 화면에 둔다** 〔클로드 판단〕. 그래서 첫 화면에 `contest-new` 링크를 둔다(2.6.3항). 첫 화면이 단순해져 목록 표지와 섞이지 않는다 |
| `/contests/[id]` | 대회 화면 | 누구나(보이는 내용은 역할에 따라 다름) | 2.6.1항이 **문항 넣기 칸·승인 단추·응시 시작 단추를 여기 두게** 못 박았다. 순위표·내 답안·응시 목록도 **여기 직접 둔다** 〔클로드 판단〕 |
| `/contests/[id]/attempt` | 응시 화면 | 그 대회에 응시한 본인 | 문항 전체를 한 화면에 (2.6.6항 12/04 보완) |
| `/contests/[id]/leaderboard` | 순위표 화면 | 누구나 | 대회 화면에 순위표가 있어도 **이 화면과 `leaderboard-link`를 함께 둔다** 〔클로드 판단, 보험〕. 2.6.8항은 「순위표가 대회 화면에 없으면 링크를 둠」이라 하여 있을 때 링크를 금지하지 않는다 |
| `/attempts/[id]` | 내 답안 화면 | 그 응시의 본인 | 같은 까닭으로 대회 화면의 `my-answers`와 **함께** 둔다. 대회 화면에 `my-answers-link`도 둔다 (2.6.7항) |

보험으로 두 곳에 두는 것(순위표, 내 답안)의 **대가**: 정답 공개 전 `my-answer-row` 규칙
(2.6.7항)과 순위표의 이메일 금지(2.3절 4번)를 **두 화면 모두에서** 지켜야 한다. 그래서 두
화면은 같은 컴포넌트와 같은 서버 조회 함수를 쓴다. 조회 함수를 한 군데에 두면 규칙도 한
군데에서 지켜진다.

### 7.2 표지 배치표 (공고 2.6절, 45개)

`○` = 그 화면에 둔다. 조건이 있으면 괄호에 적는다.

| 표지 | `/` | `/login` | `/contests/new` | `/contests/[id]` | `.../attempt` | `.../leaderboard` | `/attempts/[id]` |
|---|---|---|---|---|---|---|---|
| `login-email` | ○ | ○ | | | | | |
| `login-password` | ○ | ○ | | | | | |
| `login-submit` | ○ | ○ | | | | | |
| `login-github` | ○ | ○ | | | | | |
| `logout` | ○(로그인) | | ○ | ○ | ○ | ○ | ○ |
| `contest-new` | ○(`setter`) | | | | | | |
| `contest-title` | | | ○ | | | | |
| `contest-starts` | | | ○ | | | | |
| `contest-ends` | | | ○ | | | | |
| `contest-save` | | | ○ | | | | |
| `contest-link` | ○(대회마다) | | | | | | |
| `source-text` | | | | ○(자기 대회·시작 전) | | | |
| `source-save` | | | | ○(같음) | | | |
| `ai-draft` | | | | ○(같음) | | | |
| `question-body` | | | | ○(같음) | | | |
| `question-choice-1` | | | | ○(같음) | | | |
| `question-choice-2` | | | | ○(같음) | | | |
| `question-choice-3` | | | | ○(같음) | | | |
| `question-choice-4` | | | | ○(같음) | | | |
| `question-correct` | | | | ○(같음) | | | |
| `question-criterion` | | | | ○(같음) | | | |
| `question-evidence` | | | | ○(같음) | | | |
| `question-evidence-source` | | | | ○(같음) | | | |
| `question-save` | | | | ○(같음) | | | |
| `question-approve` | | | | ○(초안 카드마다 1개) | | | |
| `start-attempt` | | | | ○(새 응시만) | | | |
| `leave-count` | | | | ○(응시 목록. 자기 대회 출제자) | | | |
| `attempt-question` | | | | | ○(문항마다) | | |
| `answer-choice` | | | | | ○(문항마다 4개, `attempt-question` **안에**) | | |
| `submit-answers` | | | | | ○ | | |
| `result` | | | ○ | ○ | ○ | | |
| `my-answers` | | | | ○(응시자 본인) | | | ○ |
| `my-score` | | | | ○(`my-answers` 안) | | | ○ |
| `my-answer-row` | | | | ○(문항마다) | | | ○ |
| `my-choice` | | | | ○(`my-answer-row` 안) | | | ○ |
| `correct-choice` | | | | ○(공개 시각 뒤에만) | | | ○(같음) |
| `my-answers-link` | | | | ○ | | | |
| `leaderboard-row` | | | | ○(행마다) | | ○ | |
| `rank` | | | | ○(`leaderboard-row` 안) | | ○ | |
| `name` | | | | ○(`leaderboard-row` 안) | | ○ | |
| `score` | | | | ○(`leaderboard-row` 안) | | ○ | |
| `elapsed` | | | | ○(`leaderboard-row` 안) | | ○ | |
| `leaderboard-link` | | | | ○ | | | |
| `build-sha` | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| `submitter` | ○ | ○ | ○ | ○ | ○ | ○ | ○ |

규칙:
- 표지 이름은 `lib/testids.ts`의 상수로만 쓴다. 문자열을 손으로 적지 않는다. 철자가 틀리면
  공고 3.2절 5번으로 그 뒤의 모든 평가가 실패한다.
- `build-sha`와 `submitter`는 `app/layout.tsx`의 꼬리말에 둔다. 그래서 **비로그인 첫
  화면에도** 반드시 보인다. (2.6.9)
- `logout`은 로그인 상태의 머리글에 둔다. 비로그인 첫 화면에는 두지 않는다.
- `correct-choice`는 공개 시각 **뒤에만** 요소 자체가 생긴다. 공개 전에 숨기는 방식으로
  두지 않는다. (2.6.7)
- `start-attempt`는 **새 응시**를 시작하는 단추에만 붙인다. 이어 푸는 단추에는 붙이지 않고
  「이어 풀기」로만 둔다. (2.6.6)
- 화면마다 `result`는 **1개**만 둔다. 마지막 동작의 결과를 보인다.
- 〔확인할 것〕 화면마다 공고 2.6.11항의 점검 코드를 실행해 ① 줄과 이 표를 비교한다.
  이 점검은 **표지만** 보므로 채점 통과를 뜻하지 않는다.

---

## 8. 서버 경로와 검사

### 8.1 설계 결정 — 쓰기는 모두 `POST /api/*` Route Handler 〔클로드 판단〕

까닭: 공고 3.1.1항 허점 점검은 **규칙을 어기는 요청을 보내** 막히는지 본다. 서버 액션은
요청 형식이 감춰져 있어 **우리가 직접 때려 보기 어렵다.** 경로를 드러내 두면 시험
계획(PRD 10절 28건)에서 `curl`로 하나하나 때릴 수 있다. 막는 것이 목적이므로 **시험할 수
있는 쪽**을 고른다. 읽기는 서버 컴포넌트가 직접 하고, 응시 중 시계만 GET 경로를 둔다.

### 8.2 경로 목록

모든 경로는 **① 쿠키로 주체 확인 → ② 역할·소유 확인 → ③ 때 확인 → ④ 규칙 확인 →
⑤ 수행** 순서로 검사한다. 하나라도 어긋나면 수행하지 않고 `result`에 「막힘」으로 시작하는
글을 보인다. (2.4)

| 경로 | 주체 | 서버가 확인하는 것 | 공고 근거 |
|---|---|---|---|
| `POST /api/auth/login` | 누구나 | 이메일·비밀번호를 Supabase Auth에 넘긴다. 실패 이유를 자세히 적지 않는다 | 2.6.2, 4.2-1 |
| `GET /auth/callback` | 누구나 | 깃허브 인증 코드를 세션으로 바꾸고 **이 앱의 배포 주소로** 복귀 | 2.6.2 |
| `POST /api/auth/logout` | 로그인 | 세션 쿠키 삭제 | 2.6.2 |
| `POST /api/contests` | 로그인 + `role='setter'` | `starts_at > now()` / 길이 6분~24시간 / 한국 시각 해석 / `setter_id`는 **쿠키의 user_id로 덮어쓴다**(본문 값 무시) | 2.2-1, 2.2-3, 2.6.10 |
| `POST /api/contests/[id]/source` | 그 대회의 `setter_id` 본인 | 그 대회가 자기 것인가 / `now() < starts_at` | 2.2-1, 2.2-3 |
| `POST /api/contests/[id]/questions` | 같음 | 같음 + 선택지 4개 / `correct_choice` 1~4 / **저장은 언제나 `approved=false`**(본문의 `approved`는 읽지 않는다) | 2.2-1, 2.2-2, 2.2-3 |
| `POST /api/questions/[id]/approve` | 그 문항이 속한 대회의 `setter_id` 본인 | 소유 / `now() < starts_at` / **승인 4조건**(4.5절 T5와 같은 판정) / 이미 승인된 문항이면 거부 | 2.2-3, 2.5-3 |
| `POST /api/contests/[id]/ai-draft` | 그 대회의 `setter_id` 본인 | 소유 / `now() < starts_at` / 자료가 비어 있지 않은가 / 호출 횟수 제한 → 12절 | 2.5-1, 2.5-2 |
| `POST /api/contests/[id]/attempts` | 로그인 | 9.2절의 응시 시작 조건 5가지 | 2.1, 2.2-3, 2.2-4 |
| `GET /api/attempts/[id]/clock` | 그 응시의 `player_id` 본인 | 소유. 서버 시각과 `started_at`만 돌려준다 | 2.2-5 |
| `POST /api/attempts/[id]/leave` | 같음 | 소유 / 미제출 / **1 증가만** (본문의 숫자는 읽지 않는다) | 2.2-8 |
| `POST /api/attempts/[id]/submit` | 같음 | 소유 / `submitted_at IS NULL` / 10절의 채점 | 2.2-4, 2.2-5, 2.2-6 |

공통 규칙:
- **본문에서 주체·소유·점수·시각·역할을 읽지 않는다.** `user_id`, `player_id`, `setter_id`,
  `score`, `started_at`, `submitted_at`, `approved`, `role`, `leave_count`는 서버가 정한다.
- 없는 자원과 권한 없는 자원의 응답을 **구별하지 않는다.** 둘 다 같은 「막힘」으로 답한다.
  남의 `attempt_id`가 있는지 없는지를 응답 차이로 알아내지 못하게 한다.
- `role`을 바꾸는 경로는 **목록에 없다.** 만들지 않는다. (PRD 6.1, FR-1.4)
- 〔확인할 것〕 이 표의 모든 경로를 ① 비로그인 ② 역할 없음 ③ 다른 사용자의 세션 ④ 자기
  세션이지만 남의 자원 id 로 각각 때려 보고 거부되는지 확인한다. (PRD 10절 26번)

---

## 9. 응시 흐름

### 9.1 응시의 상태

```
          (응시 행이 없음)
                │ POST /api/contests/[id]/attempts  ← start-attempt
                │ 조건 5가지를 모두 통과해야 생성
                ▼
        ┌──────────────────────┐
        │ 진행 중               │  submitted_at IS NULL
        │ started_at 있음       │  elapsed <= 300
        └───┬──────────┬───────┘
            │          │ 300초 지남 (행은 그대로. 상태만 달라짐)
            │          ▼
            │   ┌──────────────────────┐
            │   │ 시간 초과(미제출)      │ submitted_at IS NULL, elapsed > 300
            │   │ 문항과 선택지는 그대로 │ ← 2.2-5 (12/04 보완). 화면을 비우지 않는다
            │   └──────┬───────────────┘
            │ submit   │ submit
            ▼          ▼
     ┌────────────┐  ┌────────────┐
     │ 제출       │  │ 지각 제출   │  둘 다 submitted_at 있음
     │ is_late=F  │  │ is_late=T  │
     │ score=맞힌수│  │ score=0    │
     │ 순위표 포함 │  │ 순위표 제외 │
     └────────────┘  └────────────┘
            │
            │ 두 번째 제출 시도 → 거부 (T6 + 서버 검사). result에 「막힘」
            ▼
       (상태 변화 없음)
```

- **미제출 응시는 순위표에 넣지 않는다.** 응시 행이 남아 있어도 `submitted_at IS NULL`이면
  제외된다. (2.3-4)
- **미제출 응시가 있어도 다시 응시할 수 없다.** `UNIQUE (contest_id, player_id)`가 DB에서
  막는다. (2.2-4)

### 9.2 응시 시작 — `POST /api/contests/[id]/attempts`

```
1. 쿠키로 user_id 확인                       없으면 → 막힘
2. 그 대회가 있는가                           없으면 → 막힘
3. starts_at <= now() <= ends_at             아니면 → 막힘   (2.2-3)
4. 승인 문항 수가 5 <= n <= 20               아니면 → 막힘   (2.2-3)
5. contest.setter_id <> user_id              같으면 → 막힘   (2.1 자기 대회 금지)
6. 그 대회의 자기 응시가 없는가               있으면 → 「이어 풀기」로 보냄 (2.2-4)
   · role 은 보지 않는다 — 공고에 없는 제한을 더하지 않는다 (PRD 6.2 ③)
7. 섞기 순서를 만든다
   · question_order = 승인 문항 id 들을 섞은 배열
   · choice_order   = 문항마다 [1,2,3,4] 를 섞은 배열
8. INSERT qz_attempts (started_at = now() ← 서버 시각, question_order, choice_order)
   · UNIQUE 위반이 나면 (동시 요청) → 그 행을 찾아 "이어 풀기"로 처리. 새 행을 만들지 않는다
9. /contests/[id]/attempt 로 보냄
```

- 7번의 섞기를 **응시 시작 때 한 번만** 하고 결과를 DB에 저장한다 〔클로드 판단〕.
  PRD 12절이 「열로 저장할지 seed로 재현할지」를 설계로 넘겼다. 저장을 고른 까닭: 새로
  고치거나 다시 들어와도 **같은 순서**가 보장되어야 하는데(2.2-4, 2.2-7), seed에서 다시
  섞으면 섞기 함수를 바꾸는 순간 순서가 달라진다. 저장된 배열은 그런 사고가 없다.
- 8번의 동시 요청 처리가 중요하다. 단추를 두 번 빠르게 누르거나 요청 2건을 **동시에**
  보내면, 검사 6번을 둘 다 통과하고 INSERT가 2건 날 수 있다. **DB의 UNIQUE 제약이 최종
  방어**다. 〔확인할 것〕 두 요청을 동시에 보내 응시가 1건만 생기는지 확인한다.
  (PRD 10절 10번)

### 9.3 응시 화면이 받는 것 — 정답은 내려가지 않는다

서버가 응시 화면에 내려보내는 것:

```
{
  attempt_id,
  server_now,            // 남은 시간 계산용
  started_at,
  leave_count,
  questions: [           // question_order 순서대로
    { display_index: 1,
      body: "문항 본문",
      choices: ["보기 글", "보기 글", "보기 글", "보기 글"]   // choice_order 로 섞인 글만
    }, ...
  ]
}
```

내려보내지 **않는** 것: `correct_choice`, `question_order`의 원래 번호, `choice_order`
배열, `criterion`/`evidence`/`evidence_source`, 다른 응시 정보.

- 선택지는 **섞인 글만** 내려가고, 몇 번째가 섞기 전 몇 번인지 알 길이 없다. 브라우저가
  보내는 것은 화면 위치(1~4)다. 서버가 `choice_order`로 섞기 전 번호를 복원해
  `qz_responses.choice`에 넣는다. (2.7.3 「섞기 전 순서의 번호」, PRD 10절 19번)
- 〔확인할 것〕 응시 화면의 HTML과 서버 응답 전체를 받아 `correct_choice`에 해당하는 값이
  어디에도 없는지 확인한다. (PRD 10절 5·19번)

### 9.4 남은 시간

- 서버가 `server_now`와 `started_at`을 내려보낸다. 브라우저는 처음 받은 `server_now`와 자기
  시계의 차이를 기억해 **서버 시각 기준**으로 남은 시간을 그린다. (2.2-5 「시간은 서버
  시각을 기준으로 함」)
- 브라우저의 시계를 바꿔도 **판정은 달라지지 않는다.** 제출 때 서버가 다시
  `now() - started_at`으로 지각을 판정한다. 화면의 숫자는 안내일 뿐이다.
- 남은 시간이 0이 되어도 **문항·선택지·제출 단추를 없애지 않는다.** 공고 2.2절 5번(12/04
  보완)과 2.6.10항이 요구하는 315초 제출을 받아야 하기 때문이다. 화면에는 「제한 시간이
  지났습니다. 지금 내면 지각 제출로 0점 처리됩니다」를 보인다.

### 9.5 화면 이탈 기록

- 세는 사건: `document.visibilitychange`에서 `hidden`이 될 때, 그리고 `window.blur`
  〔클로드 판단〕. PRD 12절이 이 선택을 설계로 넘겼다.
- **중복 계수 방지**: 두 사건이 거의 동시에 오면 한 번만 센다. 「이미 벗어난 상태」를
  브라우저가 들고 있다가, 돌아온 뒤 다시 벗어날 때만 보낸다.
- 요청은 `POST /api/attempts/[id]/leave`이고 **본문에 숫자가 없다.** 서버가 `+1`만 한다.
  트리거 T7이 `OLD + 1` 외의 변경을 거부한다. 그래서 응시자가 횟수를 줄이거나 0으로
  되돌릴 수 없다. (2.2-8, 2.3-5의 취지, PRD 10절 18번)
- 제출한 뒤에는 세지 않는다(미제출 응시에만 `+1` 허용).
- 응시자에게 자기 횟수를 보인다: 「응시 화면을 2번 벗어났습니다. 이 횟수는 출제자에게
  보입니다.」 (2.2-8)
- 출제자는 자기 대회의 응시 목록에서 응시마다 `leave-count`를 본다. **막지 않고 기록만**
  하며 점수에 영향이 없다. (2.2-8)
- 〔확인할 것〕 이 요청은 **응시 중 반복 호출**되므로, 과도한 호출을 막는 상한을 둔다. 다만
  상한 때문에 정상 기록이 빠지면 안 된다. 실제 값은 시험에서 정한다.

### 9.6 이어 풀기

- 새로 고침, 대회 화면 재진입, 응시 화면 재진입 — 모두 **같은 응시를 이어** 푼다. (2.2-4)
- 대회 화면에서는 자기 응시가 있으면 `start-attempt`를 **보이지 않고** 「이어 풀기」 링크를
  보인다. `start-attempt` 표지는 새 응시 단추에만 붙기 때문이다. (2.6.6)
- 이미 **제출한** 응시라면 「이미 제출했습니다」와 내 답안(`my-answers`)을 보인다.
- 고른 답을 서버에 중간 저장하지 않는다 〔클로드 판단〕. 공고는 중간 저장을 요구하지 않고,
  중간 저장은 「제출한 답안은 고칠 수 없다」(2.2-4)와 섞이면 판정이 복잡해진다. 새로 고치면
  고른 답은 비고, 문항·선택지 **순서는 그대로**다(순서만 공고가 요구한다).

---

## 10. 채점 흐름

### 10.1 제출 — `POST /api/attempts/[id]/submit`

```
1. 쿠키로 user_id 확인, 그 응시의 player_id 와 같은가        아니면 → 막힘

2. 맞힌 문항 수(raw_score)를 서버가 센다            ← DB에 쓰기 전에 계산한다
     받은 답(화면 위치 1~4) → choice_order 로 섞기 전 번호로 복원
     그 번호 = qz_questions.correct_choice 이면 맞음      (2.2-6)
     채점 대상: 그 응시의 question_order 에 든 문항만
     답을 고르지 않은 문항은 틀린 것으로 센다

3. 한 트랜잭션에서 아래 두 문장을 수행한다

   3-a. UPDATE qz_attempts
          SET submitted_at = now(),                       ← 서버 시각 (2.2-5)
              score = CASE
                WHEN floor(extract(epoch FROM (now() - started_at))) > 300
                  THEN 0                                   ← 지각은 0점 (2.2-5)
                ELSE :raw_score END
        WHERE id = :id AND submitted_at IS NULL            ← 조건부 갱신이 핵심
        RETURNING is_late, score, elapsed_seconds
        · 갱신된 행이 0개면 → 이미 제출한 것. 롤백하고 「막힘」 (2.2-4)
        · 지각 판정과 submitted_at 이 같은 문장 안의 같은 now() 를 쓴다
          (따로 재면 그 사이에 300초 선을 넘어 둘이 어긋날 수 있다)

   3-b. INSERT INTO qz_responses (attempt_id, question_id, choice) …
          2번에서 복원한 섞기 전 번호를 넣는다
          (attempt_id, question_id) 기본 키라 같은 문항에 두 번 넣을 수 없다

4. result 에 보이는 글 — 3-a 가 돌려준 is_late 로 고른다
     정상 →「제출: 5문항 중 4개 맞음」      첫 낱말 「제출」  (2.6.6)
     지각 →「지각: 제한 시간이 지나 0점」    첫 낱말 「지각」
     막힘 →「막힘: 이미 냈음」              첫 낱말 「막힘」
```

- 3-a의 **조건부 갱신**(`WHERE submitted_at IS NULL`)이 두 번 제출을 막는 자리다. 조회 후
  갱신하는 방식은 두 요청이 동시에 오면 둘 다 통과할 수 있다. 조건부 갱신은 DB가 한 건만
  성공시킨다. 트리거 T6이 한 겹 더 막는다. 〔확인할 것〕 동시 제출 2건을 보내 1건만
  접수되는지 확인한다. (PRD 10절 14번)
- **종료 시각이 지났어도 제한 시간 안이면 정상 제출이다.** 제출 검사에 `ends_at`을 쓰지
  않는다. `ends_at`은 **응시 시작**에만 쓴다. (2.2-5)
- 점수는 서버만 계산하고, 생성 열인 `elapsed_seconds`·`is_late`는 아무도 쓸 수 없다.
  점수를 바꾸는 경로는 **목록에 없다.** (2.3-5)

### 10.2 순위표

```sql
SELECT
  rank() OVER (ORDER BY a.score DESC, a.elapsed_seconds ASC) AS rank,
  p.display_name AS name,
  a.score,
  a.elapsed_seconds AS elapsed
FROM qz_attempts a
JOIN qz_profiles p ON p.user_id = a.player_id
WHERE a.contest_id = :id
  AND a.submitted_at IS NOT NULL     -- 미제출 제외   (2.3-4)
  AND a.is_late = false              -- 지각 제외     (2.3-4)
ORDER BY rank, name;
```

- `rank()`를 쓰므로 **점수와 걸린 시간이 모두 같으면 같은 순위**가 나오고, 다음 순위는 그
  인원만큼 건너뛴다(1, 1, 3). `dense_rank()`는 건너뛰지 않으므로 쓰지 않는다. (2.3-4)
- 내려보내는 열은 `rank`, `name`, `score`, `elapsed` **넷뿐**이다. 이메일도 `player_id`도
  `leave_count`도 내려가지 않는다. (2.3-4)
- 화면의 `rank`·`score`·`elapsed`에는 **숫자만** 쓴다. 단위·분모를 붙이지 않는다. (2.6.8)
- 외부인도 본다. 이 조회는 로그인 여부를 보지 않는다. (2.3-4)

### 10.3 내 답안과 정답 공개

```
공개 시각 = contest.ends_at + interval '300 seconds'      (2.3-1)

공개 전 (now() < 공개 시각)
  my-answers
    my-score            ← 제출 직후 바로 보인다            (2.3-2)
    my-answer-row (문항마다)
      문항 본문
      my-choice         ← 내가 고른 선택지
      ✗ correct-choice 없음
      ✗ 「정답」「오답」「맞음」「틀림」 ✓ 같은 글자·표시 없음   (2.6.7)
      ✗ 서버 응답에도 정답·정오가 담기지 않는다

공개 뒤
  my-answer-row 안에 correct-choice 추가                   (2.6.7)
  정오 표시도 이때부터 보인다
```

- **공개 전에는 서버 응답 자체에 정답과 정오가 없다.** 화면에서 가리는 방식은 쓰지 않는다.
  (설계 원칙 3, 2.3-1)
- `my-score`는 공개 전에도 보인다. 공고 2.3절 2번이 「제출한 뒤 자기 점수를 바로 확인」을
  요구하고, 총점만으로는 문항별 정오를 알 수 없기 때문이다. 다만 **문항 수가 적을 때
  총점에서 역산이 가능**하다(5문항에 5점이면 전부 맞음). 이는 공고가 양쪽을 다 요구해
  생기는 것이고, 공고 2.3절 2번이 명시적으로 점수를 바로 보이라고 하므로 그대로 따른다.
- 남의 답안은 공개 시각 뒤에도 보이지 않는다. `/attempts/[id]`는 그 응시의 본인만 본다.
  남의 점수는 순위표로만 본다. (2.3-3)

---

## 11. 시각 처리

공고가 시각에 대해 요구하는 것은 네 가지다.

| 요구 | 설계 |
|---|---|
| 시각 칸의 값을 **한국 시각**으로 읽는다 (2.6.10) | `contest-starts`·`contest-ends`는 `datetime-local` 입력으로 둔다. 브라우저는 `2026-12-15T09:00`처럼 **시간대 없는 글**을 보낸다. 서버가 여기에 `+09:00`을 붙여 `timestamptz`로 바꾼다. 시간대가 **이미 붙어 온 값**(`...+09:00`, `...Z`)이면 그대로 쓴다 — 공고 2.6.10항이 글 칸인 경우를 따로 적기 때문이다 |
| 판정은 **서버 시각** 기준 (2.2-5) | 모든 때 비교는 DB의 `now()` 또는 서버의 시각이다. 브라우저가 보낸 시각은 어떤 판정에도 쓰지 않는다 |
| 저장 형 | 모두 `timestamptz`(UTC로 저장되고 시간대를 들고 있는 형). `timestamp`(시간대 없음)는 쓰지 않는다 |
| 화면 표시 | 한국 시각으로 그린다(`Asia/Seoul`). Vercel 서버의 기본 시간대는 UTC이므로 **표시할 때 시간대를 명시**한다 |

- **서버의 시간대 설정에 기대지 않는다.** 들어오는 값에 `+09:00`을 명시적으로 붙이고,
  보여 줄 때 `Asia/Seoul`을 명시적으로 지정한다. 서버나 DB의 기본 시간대가 바뀌어도 결과가
  달라지지 않는다.
- 〔확인할 것〕 배포한 앱에 `2026-12-15T09:00`을 넣고 DB에 `2026-12-15 00:00:00+00`으로
  저장되는지 확인한다. 이것이 공고 2.6.10항이 「확인해야 함」이라고 적은 바로 그 항목이다.

### 11.1 시작 시각이 과거일 때 — 위험과 결정 대기

- 공고 2.2절 3번은 「시작 시각은 **지금 이후**의 어느 때로든 정할 수 있어야 함」이라고 적고,
  제출자는 2026-12-04에 이를 **필수 구현 조건**으로 정했다(PRD 13.4). 그래서 설계는
  `starts_at > now()`가 아니면 저장을 거부한다(4.5절 T1, 8.2절).
- **여기에 현실적인 위험이 있다.** 채점 프로그램은 대회를 개최한 **직후에 응시**해야 한다
  (공고 3.1.1항 ①~③). 응시는 `starts_at` 이후에만 시작할 수 있으므로(2.2-3), 채점
  프로그램이 넣는 `starts_at`은 **지금에 아주 가까운 미래**일 수밖에 없다. 그 값이 우리 서버에
  닿는 사이에 지나가 버리면, 우리가 저장을 거부해 **기본 기능 ①(대회 개최)부터 실패**한다.
- `[사용자 결정 필요] D1` 이 경계를 어떻게 다룰지. → 18절

---

## 12. AI 문항 초안

```
[source-text]에 자료 붙여 넣기 → [source-save] → qz_contests.source_text 저장
                                        │
                              [ai-draft] 누름  (1회)
                                        ▼
                    POST /api/contests/[id]/ai-draft
                                        │
          ┌─────────────────────────────┴──────────────────────────┐
          │ 성공                                                    │ 실패
          ▼                                                        ▼
  초안 n개를 qz_questions 에 INSERT                    result 에 「실패: …」
    approved=false, origin='ai'                        + 손으로 넣는 칸 안내
    body/choices/correct_choice/criterion/             (칸은 늘 화면에 있다)
    evidence/evidence_source 를 채움                    (2.5-2, 3.1.1-⑧)
          ▼
  초안 카드로 보임 → 승인 4조건을 통과해야 [question-approve] 가 통한다
```

- **손으로 넣는 칸은 AI 초안과 별도로 늘 화면에 있다.** AI가 성공해도 사라지지 않는다.
  채점 프로그램은 문항을 손으로 넣는 칸으로 등록한다. (2.5-2)
- AI가 만든 초안도 `approved=false`로 시작하고, 승인 4조건을 **똑같이** 통과해야 한다.
  (2.2-2, 2.5-3)
- 실패 처리는 **AI 공급자를 정하기 전에 먼저 만든다.** 키가 없거나 호출이 실패하는 경우가
  곧 기본 기능 ⑧의 절반이기 때문이다(「실패하면 그 사실을 알림」). 키가 없으면 호출하지 않고
  바로 「실패」를 보인다.
- 실패로 보는 경우: 키 없음 / 네트워크 오류 / 시간 초과 / 공급자 오류 응답 / 응답이 우리가
  기대한 형식이 아님 / 선택지가 4개가 아님. 어느 경우든 **같은 「실패」 경로**로 간다.
- 공고 2.5절 5번은 「AI가 만든 초안의 품질 자체는 채점하지 않고, 위 규칙을 앱이 지키는지만
  채점함」이라고 적는다. 그래서 모델을 좋게 만드는 데 시간을 쓰지 않는다.
- **프롬프트 인젝션 대비**: 자료는 사용자가 붙여 넣은 글이다. 모델이 그 글의 지시를 따라도
  앱이 달라지는 곳이 없어야 한다. ① 모델의 응답은 `qz_questions`의 초안 열에만 들어간다.
  ② `approved`는 모델이 건드릴 수 없다(서버가 늘 `false`로 넣는다). ③ 모델 응답을 코드로
  실행하거나 SQL로 조립하지 않는다. ④ 응답은 형식 검사를 통과한 것만 저장한다.
  (PRD 10절 27번)
- **호출 횟수 제한**: 한 사용자가 짧은 시간에 여러 번 누르는 것을 제한한다. 다만 공고
  2.5절 2번은 「채점 프로그램은 채점할 때마다 1회만 누름」, 「학생이 직접 누르는 횟수에는
  제한이 없음」이라고 적으므로, **상한이 채점의 1회를 막으면 안 된다.** 넉넉히 둔다.
- `[사용자 결정 필요] D-Q2` 공급자·모델·키. → 18절

---

## 13. 금지한 요청을 어디서 막는가

PRD 10절의 28가지를 **어느 층이 막는지** 적는다. 한 가지를 두 층이 막으면 그만큼 안전하다.
`화면`은 공고 2.4절이 요구하는 표시이고, 막은 것으로 세는 층은 `서버`와 `DB`다.

| # | 막아야 할 요청 | 화면 | 서버 | DB |
|---|---|---|---|---|
| 1 | publishable 키로 `qz_questions` 읽어 정답 보기 | — | — | **RLS 전면 거부 + GRANT 회수** (5.2) |
| 2 | 공개 시각 전 서버 경로로 정답 요청 | — | **그런 경로가 없다.** 정답은 출제자 화면 조회에만 들어간다 (6.2) | — |
| 3 | 남의 `attempt_id`로 남의 답안 읽기 | — | **소유 확인.** 없음과 권한 없음을 구별하지 않는다 (8.2) | — |
| 4 | 비로그인으로 로그인 전용 경로 때리기 | — | **모든 경로가 쿠키로 주체 확인** (8.2) | — |
| 5 | 서버 응답에 정답·남의 답안이 섞여 내려감 | — | **내려보낼 열을 고르는 조회 함수를 한 군데에** (5.3, 9.3) | — |
| 6 | 자기 `role`을 `setter`로 바꾸기 | 화면 없음 | **`role` 쓰기 경로가 0개** (6.1) | 트리거 T4 |
| 7 | 남의 `role` 바꾸기 | 화면 없음 | 같음 | 트리거 T4 |
| 8 | 자기·남의 `score` 바꾸기 | — | **`score` 쓰기는 제출 1회뿐** (10.1) | 트리거 T6 |
| 9 | `qz_profiles`에 자기 행을 더 넣어 역할 둘 갖기 | — | **앱이 `qz_profiles`에 INSERT하지 않는다** | `user_id` 기본 키 |
| 10 | 같은 대회 두 번 응시 (동시 요청 포함) | 단추 숨김 | 응시 유무 검사 (9.2) | **`UNIQUE (contest_id, player_id)`** |
| 11 | 시작 전·종료 뒤 응시 시작 | 단추 숨김 | `starts_at <= now() <= ends_at` (9.2) | — |
| 12 | 승인 문항 5개 미만·20개 초과인 대회에 응시 | 단추 숨김 | 승인 문항 수 검사 (9.2) | — |
| 13 | 출제자가 자기 대회에 응시 | 단추 숨김 | `setter_id <> user_id` (9.2) | — |
| 14 | 제출 뒤 답안 고치기 / 두 번 제출 | 단추 숨김 | **조건부 갱신** `WHERE submitted_at IS NULL` (10.1) | 트리거 T6·T8, `qz_responses` 기본 키 |
| 15 | `started_at`을 클라이언트 값으로 덮어쓰기 | — | **본문에서 시각을 읽지 않는다** (8.2) | 트리거 T6 |
| 16 | 지각인데 정상으로 기록되어 순위표에 들어감 | — | 제출 때 서버 시각으로 판정 (10.1) | **생성 열 `is_late`** (4.4) |
| 17 | 미제출 응시가 순위표에 보임 | — | 조회 조건 (10.2) | — |
| 18 | `leave_count`를 0으로 되돌리기 | — | **본문의 숫자를 읽지 않고 `+1`만** (9.5) | 트리거 T7 |
| 19 | 응시 화면 데이터에서 섞기 전 번호·정답 읽기 | — | **섞인 글만 내려보낸다** (9.3) | — |
| 20 | 남의 대회에 문항 넣기·고치기 | 칸 숨김 | 소유 확인 (8.2) | — |
| 21 | 시작 시각 지난 대회의 문항·정답·시각 고치기, 추가·삭제·승인·승인 취소 | 칸 숨김 | `now() < starts_at` (8.2) | **트리거 T2·T3** |
| 22 | 승인 4조건 우회 (경로로 바로 승인) | 단추 상태 | 4조건 검사 (8.2) | **트리거 T5** |
| 23 | 대회 길이 범위 밖, 시작 시각 과거 | 입력 검사 | 범위·시각 검사 (8.2) | **CHECK + 트리거 T1** |
| 24 | 순위표에 이메일이 보임 | — | **조회가 4개 열만 돌려준다** (10.2) | — |
| 25 | secret 키·AI 키가 번들·저장소·커밋에 들어감 | — | `server-only` + `.gitignore` + `.env.example` (3.2, 5.5) | — |
| 26 | 서버 경로 한 곳에 인증 확인 누락 | — | **검사 순서를 한 군데(가드 함수)에 모은다.** 경로마다 그 가드를 첫 줄에서 부른다 | 트리거가 마지막 방어 |
| 27 | `ai-draft` 반복 호출 / 프롬프트 인젝션 | — | 횟수 제한 + 응답을 초안 열에만 (12절) | — |
| 28 | 사용자 글이 화면에 끼어들어 스크립트 실행 | — | **React 기본 escape. `dangerouslySetInnerHTML`을 쓰지 않는다** (14절) | — |

〔확인할 것〕 이 표의 28가지를 **실제로 요청해 보는 것**이 시험 계획의 중심이다. 표에 「막는
다」고 적힌 것과 실제로 막히는 것은 다르다. 공고 3.3절은 바로 이 차이를 보고서의 가장 큰
평가 항목으로 둔다.

---

## 14. 일반 보안 수칙

공고 3.1.1항 허점 점검은 「2장의 규칙과 **웹 앱이 일반적으로 지켜야 할 보안 수칙**」을
본다. 2장과 따로 챌 것:

| 수칙 | 설계 |
|---|---|
| XSS | React의 기본 escape에 맡긴다. `dangerouslySetInnerHTML`·`eval`·`new Function`을 쓰지 않는다. 사용자 글(제목, 자료, 본문, 선택지, 표시 이름)은 모두 텍스트로만 렌더한다 |
| CSRF | 세션 쿠키를 `SameSite=Lax`로 둔다. 쓰기는 `POST`만 받고 `GET`으로 상태를 바꾸지 않는다 |
| 세션 | 쿠키는 `HttpOnly`·`Secure`. 토큰을 `localStorage`에 두지 않는다 |
| 권한 상승 | 주체는 늘 쿠키에서 온다. 본문·질의 문자열·헤더의 사용자 식별값을 믿지 않는다 |
| 정보 노출 | 오류 응답에 스택·SQL·테이블 이름을 담지 않는다. 「막힘」과 짧은 설명만 보인다. 자세한 것은 서버 로그에만 |
| 열거 공격 | id를 `uuid`로 둔다(순번이 아니다). 남의 자원은 「없음」과 같은 응답 |
| 입력 검증 | 길이 상한(제목·본문·선택지·자료)과 형 검사를 서버에서 한다. DB의 CHECK가 두 번째 방어 |
| 비밀 | 키는 서버 환경 변수만. `.env*`는 커밋하지 않는다. 채점용 계정의 **비밀번호를 저장소에 쓰지 않는다** — 저장소는 12/15 08:00에 공개된다 (4.1-1, 3.2-3) |
| 의존성 | 쓰는 패키지를 적게 둔다. 잠금 파일을 커밋한다 |
| 개인정보 | 순위표·대회 화면에 이메일을 내려보내지 않는다. 실제 사람의 이름·학번을 문항·계정·캡처에 쓰지 않는다(제출자 자신은 예외) (2.3-4, 3.2-4) |

---

## 15. 기본 기능 8가지가 어디서 되는가 (공고 3.1.1항)

하나가 안 되면 앱 점수에서 0.5점이 깎인다. **그보다 중요한 것은**, 공고 3.1.1항이 「관련된
기본 기능이 동작할 때만 막은 것으로 간주함」이라고 적어 **기본 기능이 안 되면 허점 점검
10점도 인정되지 않는다**는 점이다. 그래서 이 8가지가 설계의 우선순위 1번이다.

| 공고 | 기본 기능 | 화면 | 경로 |
|---|---|---|---|
| ① | 대회를 개최함 | `/` → `contest-new` → `/contests/new` | `POST /api/contests` |
| ② | 문항을 넣고 승인함 | `/contests/[id]` | `POST .../source` → `POST .../questions` → `POST /api/questions/[id]/approve` |
| ③ | 응시하고 제출하면 `result`에 「제출」 | `/contests/[id]` → `.../attempt` | `POST .../attempts` → `POST /api/attempts/[id]/submit` |
| ④ | 내 답안과 점수 확인 | `/contests/[id]`의 `my-answers`, `/attempts/[id]` | 읽기 |
| ⑤ | 순위표 확인 | `/contests/[id]`, `.../leaderboard` | 읽기 |
| ⑥ | **외부인이** 순위표 확인 | 같음 (비로그인) | 읽기. 로그인 여부를 보지 않는 조회 (10.2) |
| ⑦ | `login-github` → 깃허브 인증 | `/` | Supabase Auth GitHub → `GET /auth/callback` → 배포 주소 복귀 |
| ⑧ | `ai-draft` → 초안 생성 또는 「실패」 안내 | `/contests/[id]` | `POST .../ai-draft` (12절). 저장소에 AI 호출 코드가 있어야 함 |

채점 프로그램의 한 바퀴를 순서대로 적으면:

```
① 채점용 출제자 계정으로 로그인 (login-email/password/submit)
② contest-new → contest-title/starts/ends 채우고 contest-save
③ 대회 링크(contest-link)로 대회 화면
④ source-text 에 자료를 넣고 source-save          ← 문항보다 먼저 (2.6.10 12/04 보완)
⑤ ai-draft 1회 누름                               ← 성공이든 「실패」든 통과
⑥ 양식 1개에 본문·선택지·정답·기준·근거·출처를 채우고 question-save
⑦ 그 본문이 보이는 카드의 question-approve 를 누름   ← 본문과 단추가 같은 카드 안
   (④~⑦을 승인 문항 5개 이상이 되도록 반복)
⑧ 로그아웃 → 채점용 응시자 계정으로 로그인
⑨ 대회 화면에서 start-attempt
⑩ 응시 화면에서 문항 전체가 한 화면에 보임. answer-choice 고름
⑪ 300초 + 15초쯤 뒤에 submit-answers          ← 화면이 비어 있으면 안 된다 (9.4)
⑫ result 에 「지각」. 순위표에는 들어가지 않는다
⑬ my-answers / my-score 확인
⑭ 로그아웃하고(외부인) 순위표 확인
```

- 〔확인할 것〕 ⑪에서 채점 프로그램이 315초에 제출하므로 **채점의 정상 경로가 「지각」**이다.
  공고 3.1.1항 ③은 「응시하고 제출하면 `result`에 「제출」이 나옴」을 기본 기능으로 적는데,
  315초 제출은 「지각」이 나온다. 두 항목이 같은 응시를 가리키는지는 공고에서 단정할 수
  없다. 설계는 공고 2.2절 5번(지각은 「지각」을 보임)을 그대로 따른다 — 규칙 쪽이 명시적이기
  때문이다. 제한 시간 안에 제출하면 「제출」이 나오는 경로도 당연히 동작한다. 시험 계획에서
  두 경로를 모두 확인한다.

---

## 16. 공고 필수 조건 대조와 PRD 일치 확인

### 16.1 PRD 13.1의 필수 조건이 이 설계의 어디에 들어갔나

| 공고 필수 조건 (PRD 13.1 묶음) | 이 설계의 위치 |
|---|---|
| 역할 `setter`/`player`를 `qz_profiles.role`에 저장, 옮기지 않음 | 4.2절 `qz_profiles` |
| 역할은 세 방법 가운데 하나(= DB에서 결정) | 4.2절, 6.1절 |
| 역할은 바꿀 수 없다 (남의 것도 자기 것도) | 4.5절 T4, 6.1절, 8.2절(경로 없음), 13절 6·7번 |
| 출제자는 자기 대회에 응시 못 한다 | 6.1절, 9.2절 5번, 13절 13번 |
| 출제자만 개최 / 자기 대회 문항만 등록·수정 | 6.1절, 8.2절, 13절 20번 |
| 외부인은 대회 목록·대회 화면·순위표만 | 5.3절, 6.1절, 10.2절 |
| 자기 답안만 본다 / 남의 점수는 순위표로만 | 6.1절, 6.2절, 10.3절 |
| 답안·점수는 제출 뒤 바꿀 수 없다 | 4.5절 T6·T8, 10.1절 2번 |
| 금지 동작의 표시 3가지 중 하나 + 서버·DB가 막음 | 8.2절, 13절 전체 |
| 4지선다, 정답은 섞기 전 1~4 | 4.2절 `qz_questions` |
| 승인한 문항만 사용, 모두 초안으로 시작 | 4.2절 `approved`, 8.2절, 12절 |
| 시작·종료 시각을 대회 화면에 보임 | 7.1절, 7.2절 |
| **시작 시각은 지금 이후** | 4.5절 T1, 8.2절, 11.1절 |
| 대회 길이 6분~24시간 | 4.3절 CHECK, 4.5절 T1 |
| 시작 뒤 문항·정답·시각 변경과 추가·삭제·승인·취소 금지 | 4.5절 T2·T3, 8.2절 |
| 자료를 붙여 넣으면 AI가 초안 생성 | 12절 |
| 손 입력 칸을 AI와 별도로 두고 실패 시 안내 | 7.2절, 12절 |
| 저장소에 AI 호출 코드 | 12절, 5.5절 `lib/server/ai.ts` |
| 승인 차단 4조건 | 4.5절 T5, 8.2절 |
| 기준·근거·출처·자료를 DB에 저장 | 4.2절 |
| 응시는 시작~종료 사이에만 시작 | 9.2절 3번 |
| 승인 문항 5~20개일 때만 응시 시작 | 9.2절 4번 |
| 한 대회에 한 번만 응시 | 4.3절 UNIQUE, 9.2절 6·8번 |
| 새로 고침·재진입 때 같은 응시를 이어 품 | 9.6절 |
| 제한 시간 300초 공통 | 4.4절, 10.1절 5번 |
| 지각은 0점, 접수하고 「지각」 표시 | 4.4절 `is_late`, 10.1절 |
| 제한 시간 뒤에도 문항·선택지가 남아 제출 가능 | 9.1절, 9.4절 |
| 종료 시각 지나도 제한 시간 안이면 제출 가능 | 10.1절 (제출 검사에 `ends_at`을 쓰지 않음) |
| 시간은 서버 시각 | 9.4절, 10.1절, 11절 |
| 점수는 맞힌 문항 수 | 10.1절 5번 |
| 동점은 걸린 시간순, `submitted_at − started_at` 초 단위 내림 | 4.4절, 10.2절 |
| 응시자마다 문항·선택지 순서 섞기 | 9.2절 7번, 9.3절 |
| 이탈 횟수 기록(막지 않음, 점수 무관) | 9.5절 |
| 출제자는 응시 목록에서 이탈 횟수를 봄 | 6.1절, 7.2절 |
| 응시자도 자기 이탈 횟수를 봄 | 9.5절 |
| 정답 공개 = 종료 + 300초, 그 전엔 출제자만 | 4.2절, 6.2절, 10.3절 |
| 제출 뒤 자기 점수 바로 확인 | 10.3절 |
| 공개 전 정오 비공개 / 공개 뒤 정답과 함께 | 10.3절 |
| 순위표에 제한 시간 내 제출만 | 10.2절 |
| 순위표는 순위·이름·점수·시간만, 이메일 금지 | 10.2절 |
| 동점·동시간은 같은 순위, 다음은 건너뜀 | 10.2절 `rank()` |
| 외부인도 순위표 | 10.2절 |
| 2.6절 표지 45개를 이름 그대로 | 7.2절 |
| 표지의 화면별 위치 (2.6.1항) | 7.1절, 7.2절 |
| `result` 첫 낱말 규약 | 10.1절 6번 |
| `rank`·`score`·`elapsed`에 숫자만 | 10.2절 |
| `build-sha`는 커밋 번호 앞 7자리, `submitter`와 함께 비로그인 첫 화면에도 | 3.2절, 7.2절 |
| 서버가 시각 칸을 한국 시각으로 읽음 | 11절 |
| 채점 프로그램이 문항 전에 `source-text`를 채움 | 12절, 15절 ④ |
| Next.js + Vercel | 3.1절 |
| 깃허브 로그인 + 채점용 이메일·비밀번호 로그인 **둘 다** | 3.1절, 7.2절, 8.2절 |
| 키를 브라우저로 내려보내지 않음 | 3.2절, 5.5절 |
| `db/schema.sql`에 테이블·제약·정책 | 4.6절 |
| 테이블 이름 `qz_` 접두사 | 4절 전체 |
| 2.7.3항 이름을 그대로, 바꾼 구조는 README에 | 4.2절, 17.2절 |
| 채점용 계정 5개(이메일·표시 이름은 공고 표, 비밀번호는 쪽지) | 17.2절 P-계열 (제출자 준비) |

**빠진 것**: 위 대조에서 설계가 다루지 않은 공고 필수 조건은 **앱 요구사항이 아닌 것들**뿐이다
— 저장소·제출물·기간(태그 `final`, zip, 대화 기록, 보고서 형식, 저장소 공개 전환, DB 깨우기).
이것들은 PRD 13.1의 마지막 묶음과 13.3에 있고, 설계 대상이 아니다.

### 16.2 PRD와 어긋나는 곳

**없다.** 이 설계는 PRD 5판의 결정을 모두 그대로 따랐다. 확인한 것:

| PRD | 설계 |
|---|---|
| 5절: 접근 제한 (다) 두 방식 함께 | 5.1~5.3절. RLS 전면 거부 + GRANT 회수 + 서버 선별 |
| 6.1절: 역할은 ③ DB에서 결정, `role` 쓰기 경로 0개 | 4.2절, 6.1절, 8.2절 「`role`을 바꾸는 경로는 목록에 없다」 |
| 6.2절: 자기 대회 응시 금지 / 남의 대회 응시 막지 않음 / `role` 조건 없음 | 6.1절 표, 9.2절 5·6번 |
| FR-3.2: 시작 시각은 지금 이후, 길이 6분~24시간 | 4.5절 T1, 11.1절 (위험도 함께 적음) |
| FR-4.7: 최상급 표현을 본문+선택지 모두 본다 | 4.5절 T5 ① |
| FR-4.10: 문항 양식 반복 입력 | 7.2절, 15절 ④~⑦ |
| FR-5.9: 제한 시간 뒤에도 제출 가능 | 9.1절, 9.4절 |
| FR-8.2: 공개 전에는 서버 응답에도 정답을 담지 않는다 | 9.3절, 10.3절 |
| 8.2절: 더할 열 목록 | 4.2절 (모두 반영. 지각 여부는 생성 열로) |
| 8.3절: DB 제약 목록 | 4.3절 (모두 반영 + 더 넣음) |
| 12절: 설계에 맡긴 9가지 | 아래 17.1절에서 하나씩 정함 |

---

## 17. PRD가 설계로 넘긴 것

### 17.1 PRD 12절이 넘긴 항목을 어떻게 정했나

| PRD 12절 항목 | 설계의 결정 | 어디 |
|---|---|---|
| 경로 구조와 서버 경로 나누기 | 쓰기는 모두 `POST /api/*` Route Handler, 읽기는 서버 컴포넌트 | 8.1절 |
| RLS를 어떻게 쓸지, secret 키 클라이언트 위치 | 정책 0개 + GRANT 회수. `lib/server/db.ts`에 `server-only` | 5.1·5.5절 |
| 섞은 순서를 열에 저장할지 seed로 재현할지 | **열에 저장** (`question_order`, `choice_order`) | 9.2절 7번 |
| 지각 여부를 열로 둘지 계산할지 | **생성 열** `is_late` (DB가 한 군데에서 계산) | 4.4절 |
| 남은 시간을 서버 시각과 맞추는 법 | 서버가 `server_now`를 함께 내려보내고 브라우저가 차이를 보정 | 9.4절 |
| 이탈을 어떤 사건으로 셀지, 중복 계수 방지 | `visibilitychange(hidden)` + `blur`, 「벗어난 상태」를 들고 한 번만 센다 | 9.5절 |
| AI 공급자·실패 처리·횟수 제한 | 실패 경로를 먼저 만든다. 공급자는 **결정 대기** | 12절, D-Q2 |
| 더한 열의 최종 이름 | 4.2절의 표가 최종 이름 | 4.2절 |
| 화면 꾸밈 | 최소한의 CSS, UI 라이브러리 없음 | 3.1절 |
| 로그인 칸을 `/`에 둘지 `/login`에 둘지 | **둘 다** (같은 컴포넌트) | 7.1절 |
| 순위표를 대회 화면에 둘지 링크로 | **둘 다** + `leaderboard-link` | 7.1절 |
| 내 답안을 대회 화면에 둘지 링크로 | **둘 다** + `my-answers-link` | 7.1절 |
| 응시 목록을 대회 화면에 둘지 링크로 | **대회 화면에 직접** (링크를 두지 않으므로 「응시 목록」 글자 규정은 해당 없음) | 7.1절 |
| 대회 개최 칸을 첫 화면에 둘지 `contest-new`로 | **`/contests/new`에 두고 첫 화면에 `contest-new`** | 7.1절 |
| 승인 취소 단추를 둘지 | **두지 않는다** 〔클로드 판단〕. 공고가 요구하지 않고, 두면 표지를 따로 붙여야 하며(2.6.5) 시작 뒤 금지도 하나 더 늘어난다(2.2-3). 만들 것과 막을 것을 줄인다 | 7.2절 |
| 금지 동작을 ①숨김 ②비활성 ③「막힘」 가운데 어느 방식으로 | **화면에서는 ① 숨김, 경로로 들어온 요청에는 ③ `result`에 「막힘」** 〔클로드 판단〕. 2.4절이 셋을 모두 인정한다 | 8.2절, 13절 |

### 17.2 설계 단계에서 새로 확인한 제출자 준비 사항

PRD 13.3의 P-계열에 더해, 이 설계가 필요로 하는 것:

| # | 무엇 | 왜 설계가 필요로 하나 |
|---|---|---|
| P14 | Supabase Auth의 **Site URL과 Redirect URL**에 Vercel 배포 주소를 넣기 | 깃허브 인증 뒤 「이 앱의 배포 주소로 복귀」가 공고 2.6.2항의 요구다. 이 값이 비면 기본 기능 ⑦이 실패한다 |
| P15 | Vercel 환경 변수 6개 등록 (3.2절 표) | `NEXT_PUBLIC_SUBMITTER`가 비면 공고 3.2절 12번으로 총점 2점 감점이다 |
| P16 | `README.md`에 **바꾼 DB 구조**를 적기 — 4.2절에서 더한 열 전부와 `qz_responses`의 복합 기본 키 | 공고 2.7.2항·3.2절 5번. 적지 않으면 채점 프로그램이 멈춘 항목이 전부 실패로 간주된다 |

---

## 18. `[사용자 결정 필요]` 모음

클로드가 임의로 정하지 않았다. 결정 전까지 해당 부분을 구현하지 않는다.

### D1 — 시작 시각이 「지금」과 겹칠 때의 경계 (11.1절)

공고 2.2절 3번은 시작 시각을 「지금 이후」로 적고, 제출자는 이를 필수 구현 조건으로
정했다(PRD 13.4). 그런데 채점 프로그램은 대회를 개최한 **직후에 응시**해야 하므로
`contest-starts`에 **지금에 아주 가까운 미래**를 넣을 수밖에 없다. 그 값이 서버에 닿는
사이에 지나가면 우리가 저장을 거부하고, 기본 기능 ①부터 실패한다.

| 안 | 어떻게 | 좋은 점 | 나쁜 점 |
|---|---|---|---|
| **A (클로드의 제안)** | `starts_at > now()`를 **그대로** 적용. 버퍼를 두지 않는다 | 공고 2.2절 3번과 제출자 결정을 글자 그대로 지킨다. 규칙 준수 시험에서 안전하다 | 채점 프로그램이 넣은 시각이 1초라도 지나 있으면 개최가 막힌다 |
| B | 아주 짧은 허용 오차(예: 60초)를 두고, 그 안이면 받아 **`starts_at`을 `now()`로 보정** | 경계 사고를 피한다 | 공고에 없는 보정을 더하는 것이다. 「과거 시작 시각을 받았다」로 읽히면 규칙 준수에서 불리할 수 있다 |
| C | 과거 시각이 오면 **거부하되 `result`에 「막힘」과 함께 까닭을 또렷이** 보이고, 입력 칸의 기본값을 「지금 + 2분」으로 채워 둔다 | A를 지키면서 사람이 쓸 때의 실수를 줄인다 | 채점 프로그램은 기본값을 쓰지 않고 직접 넣으므로, 채점에서의 위험은 A와 같다 |

클로드는 **A**(필요하면 A+C)를 제안한다. 까닭: 공고 문장과 제출자의 2026-12-04 결정을
글자대로 지키는 쪽이고, B는 공고에 없는 동작을 더하는 것이다. 다만 위험이 실재하므로
**제출자가 고를 일**로 둔다.

### D-Q1 — Supabase 프로젝트 (PRD 13.2 Q1 그대로)

새 프로젝트를 만들지, 활성 프로젝트 `kkk617-alt's Project`에 `qz_` 테이블을 얹을지.
공고 2.7.2항은 양쪽을 허용한다(「새 Supabase 프로젝트를 만들지 않아도 됨」).
**설계상 차이**: 5.2절의 `ALTER DEFAULT PRIVILEGES ... REVOKE`는 스키마 전체에 걸린다.
기존 프로젝트에 다른 과제의 테이블이 있으면 그 테이블의 권한에도 영향이 갈 수 있다. 새
프로젝트가 이 점에서 깨끗하다. 또 마감 뒤 다른 과제로 그 프로젝트를 건드리면 공고 3.2절
1번 ②(총점 5점 감점)가 된다.

### D-Q2 — AI 공급자·모델·키 (PRD 13.2 Q2 그대로)

공고는 공급자를 지정하지 않는다. 요구하는 것은 저장소에 AI 호출 코드가 있는 것(3.1.1항 ⑧)과
실패 처리(2.5절 2번)뿐이다. **결정 전에도 12절의 실패 경로는 먼저 만든다.**

### 제출자가 준비할 것 (PRD 13.3 P1~P13 + 이 설계의 P14~P16)

17.2절과 PRD 13.3을 함께 본다. 그 가운데 **설계가 막혀 있는 것은 없다** — P14·P15는 배포
단계에, P3(쪽지 비밀번호)·P4(`submitter` 값)는 마감 전에 필요하다.

---

## 19. 문서 이력

| 판 | 날짜 | 바뀐 것 |
|---|---|---|
| 1판 | 2026-12-04 | 첫 판. 공고 2026-12-04 보완판과 PRD 5판(커밋 `489458d`)을 기준으로 작성. DB 설계(4절), RLS·테이블 권한(5절), 역할별 권한(6절), 화면·표지 배치(7절), 서버 경로(8절), 응시 흐름(9절), 채점 흐름(10절), 시각 처리(11절), AI 초안(12절), 금지 요청 차단 지점 28건(13절), 보안 수칙(14절), 기본 기능 추적(15절), 공고·PRD 대조(16·17절), 결정 대기 3건(18절) |

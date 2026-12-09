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
          │  GRANT: PUBLIC·브라우저 롤 회수│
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
| `OPENROUTER_API_KEY` | Vercel 환경 변수 | **절대 안 됨** | AI 문항 초안. 공고 2.7.1항이 「오픈라우터 키」를 **이름까지 들어** 브라우저로 내려보내지 말아야 할 것으로 적는다 |
| `OPENROUTER_MODEL` | Vercel 환경 변수 | **절대 안 됨** | 쓸 모델 이름. **값은 추후 결정**(12.2절). 비어 있으면 호출하지 않고 「실패」 경로로 간다 |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Vercel이 자동 주입 | 노출됨(의도) | `build-sha` 표지 (2.6.9) |
| `NEXT_PUBLIC_SUBMITTER` | Vercel 환경 변수 | 노출됨(의도) | `submitter` 표지 |

규칙:
- `NEXT_PUBLIC_` 접두사가 **없는** 이름은 서버 파일에서만 읽는다. `'use client'` 파일에서
  읽지 않는다. (2.7.1 「오픈라우터 키」 불릿)
- 저장소에는 `.env.example`만 두고 값은 비운다. `.env*`는 `.gitignore`에 넣는다.
  커밋 기록에 키가 들어가면 공고 3.2절 3번으로 총점 5점 감점이다.
- DB 비밀번호는 앱이 쓰지 않는다. Supabase 대시보드에서만 쓴다. (2.7.1)
- `OPENROUTER_MODEL`에 `NEXT_PUBLIC_`을 붙이지 않는다. 모델 이름 자체는 비밀이 아니지만,
  브라우저로 내려보낼 까닭이 없고 **AI 호출은 전부 서버에서만** 일어난다.
- 〔확인할 것〕 키 노출 점검은 5.7절의 체크리스트로 한다.

### 3.3 결정된 환경 (2026-12-05)

| 항목 | 결정 | 근거와 뒤따르는 것 |
|---|---|---|
| Supabase 프로젝트 | **새 프로젝트를 만들어 쓴다** 〔제출자 결정 2026-12-05〕 | 공고 2.7.2항은 기존 프로젝트 재사용도 허용하지만("새 Supabase 프로젝트를 만들지 않아도 됨"), 기존 프로젝트와 섞이지 않게 하려고 새로 만든다. → 5.2절의 `ALTER DEFAULT PRIVILEGES` 회수를 **다른 과제 테이블에 영향 없이** 걸 수 있다. 3.4절의 주의 사항을 함께 본다 |
| AI 공급자 | **OpenRouter** 〔제출자 결정 2026-12-05〕 | 공고는 공급자를 지정하지 않지만, 2.7.1항과 3.2절 3번이 「오픈라우터 키」를 예로 든다. 키는 `OPENROUTER_API_KEY`로 **서버 환경 변수에만** 둔다 |
| AI 모델 | **추후 결정.** `OPENROUTER_MODEL` 환경 변수로 분리 | 모델 이름을 코드에 박지 않는다. 값이 비면 호출하지 않고 바로 「실패」를 보인다 → 12.2절 |
| 시작 시각 경계 | **D1의 A안 — `starts_at > now()`를 그대로 적용.** 버퍼를 두지 않는다. 더해서 `contest-starts`의 **기본값을 「지금 + 10분」**으로 채운다 〔제출자 결정 2026-12-05〕 | 11.1절 |

### 3.4 Supabase 프로젝트 — 만든 결과와 주의할 것

**이 문서에서 유효한 Supabase 프로젝트는 하나뿐이다: 서울 리전의 `fair-quiz-contest`.**

- **〔확인 — 2026-12-05〕 프로젝트 `fair-quiz-contest`를 만들었고, 리전은 서울
  (`ap-northeast-2`)이다.** 제출자가 대시보드에 직접 로그인해 직접 만들었다. 클로드는
  읽기만 했고 입력·생성·삭제 버튼을 누르지 않았다. 클로드가 **대시보드에서 눈으로 확인한
  것**은 다음 다섯 가지다.
  - 프로젝트 설정 → General의 **「Project region」이 `Northeast Asia (Seoul)`**, 입력
    칸의 내부 값은 **`ap-northeast-2`**
  - 같은 화면의 「Project name」 칸이 **`fair-quiz-contest`**
  - 「Project ID」(API와 주소에 쓰이는 참조값)는 **`yigohfbgymwbystgukih`**.
    이것은 비밀이 아니라 `NEXT_PUBLIC_SUPABASE_URL`에 그대로 들어가는 공개 값이다
  - 조직 `kkk617`의 프로젝트 목록에도 `fair-quiz-contest` / `ap-northeast-2` /
    컴퓨트 `NANO`로 보인다. 활성은 **2개**(`fair-quiz-contest`,
    `kkk617-alt's Project`)이고 `kkk617Project`는 여전히 「Project is paused」다.
    **깨우지 않았다.**
  - Data API 설정(`/integrations/data_api/overview`)에서 **「Enable Data API」가 켜져
    있다.** `supabase-js`가 쓰는 PostgREST 통로가 열려 있다는 뜻이다
- **〔정리 — 뭄바이 프로젝트는 없어졌다. 이 문서의 어디에도 유효하지 않다.〕**
  2026-12-05에 같은 이름(`fair-quiz-contest`)의 프로젝트가 리전 `ap-south-1`
  (South Asia, Mumbai)로 **먼저 한 번 만들어졌다.** 리전은 생성 뒤 바꿀 수 없고 무료
  요금제는 활성 2개까지여서, 제출자가 그것을 지우고 서울 리전으로 다시 만들었다.
  - 클로드가 확인한 것: 지금 대시보드 목록에 **그 프로젝트가 없다.** 그 프로젝트의 주소
    (`/dashboard/project/skoistzscmwhfbgwqxps`)로 가면 조직 홈으로 돌려보낸다.
    지금 유효한 참조값 `yigohfbgymwbystgukih`와 **다른 값**이다
  - **없어진 프로젝트의 주소·publishable 키·secret 키·DB 비밀번호는 전부 버린다.**
    환경 변수(3.2절)나 e-class 제출(공고 4.1절 3번)에 그 값이 섞이면 공고 3.2절 2번
    ①(주소를 잘못 적음)에 걸린다. 이름이 같으므로 **참조값으로 구별한다.**
  - 〔확인 안 함〕 삭제는 제출자가 했고, 클로드는 삭제 기록(로그)을 보지 않았다.
    **목록에 없다는 것과 주소가 열리지 않는다는 것만** 확인했다
- **〔확인 안 함 — 2026-12-05〕 아래는 아직 확인하지 않았다. 확인 완료로 읽지 말 것.**
  - 생성 화면의 토글 두 개가 어떤 값으로 만들어졌는지
    (`Grant API access to new tables automatically`,
    `Enable RLS on new tables automatically`). **둘 다 「새 테이블」에만 걸리는 설정이고
    지금은 테이블이 하나도 없으므로, 지금 확인해도 알 수 없다.** 5.2절의 `REVOKE`와
    `ENABLE ROW LEVEL SECURITY`를 `db/schema.sql`에서 **명시적으로** 실행하는 것이 실제
    방어이고, 그것이 걸렸는지는 E군 시험이 확인한다
  - `service_role`(secret 키)이 테이블을 실제로 읽고 쓸 수 있는지.
    → **TEST-PLAN E1을 DB 작업의 맨 처음에** 둔다. 막히면 `service_role`에 명시적
    `GRANT`를 넣는다
  - 테이블·RLS·테이블 권한·함수 실행 권한·키 노출의 실제 보안 상태. **아직 테이블을
    하나도 만들지 않았다. 읽기 전용 MCP로 `SELECT` 조회만 실행했고**(5.2절 근거 표)
    **데이터나 설정을 바꾸는 SQL은 한 줄도 실행하지 않았다**(INSERT·UPDATE·DELETE·DDL·
    `GRANT`/`REVOKE`·함수 호출 모두 없다). 5.8.3절의 가정 7가지는 그대로 미확인이다
  - 새 DB 비밀번호를 제출자가 어디에 어떻게 보관했는지. 클로드는 보지 않았고 보지 않는다
  - 배포 앱이 이 프로젝트에 실제로 붙는지(환경 변수, Site/Redirect URL). M1~M2에서 확인한다
  - 서울 리전이 응답 속도에 주는 영향. 공고는 속도를 채점하지 않고, 제출·지각 판정은 모두
    서버 `now()`로 하므로 영향이 없을 것으로 **예상**하지만 재어 보지 않았다 → B군·H군
- **리전은 `ap-northeast-2`로 확정이고, 생성 뒤에는 바꿀 수 없다.** 기존 활성 프로젝트
  (`kkk617-alt's Project`, `eu-central-1`)와 리전이 달라도 아무 문제가 없다. 서로 독립된
  프로젝트다.
- **지금 활성이 2개여서 한도가 꽉 찼다.** (2.7.2) 그래서 **세 번째 프로젝트를 만들 수
  없고, 일시정지된 `kkk617Project`를 깨울 수도 없다.** 마감까지 깨우지 않는다. 프로젝트를
  또 다시 만들어야 하는 상황이 오면 **먼저 하나를 지워야 한다**(뭄바이 → 서울 교체가 실제로
  그랬다).
- 공고 1.1절은 **채점 기간(12/15~16)에 DB가 일시정지되지 않아야** 한다고 적고, 무료
  프로젝트는 7일 쓰지 않으면 일시정지된다(`supabase.com/pricing`의 「Free projects are
  paused after 1 week of inactivity」). 2026-12-05에 만들었으므로 12/12쯤 한 번은 써야
  한다. 개발 기간에는 매일 쓰므로 문제가 없고, **마감(12/14) 뒤 12/15~16에 하루 한 번
  앱을 열어 깨워 둔다**(공고가 허용한 예외).
- 프로젝트를 다시 만들었으므로 **DB 비밀번호도 새로 생겼다.** 저장소와 대화에 적지 않는다.
  제출자가 비밀번호 관리자에 보관한다. (2.7.1, 3.2절 3번)
- 무료 요금제는 초과분을 **청구하지 않고 제한을 건다**(조직 사용량 화면의 「you are
  currently not billed for overages」). 비용은 $0이다. DB 용량 500 MB는 **프로젝트당**이고,
  Egress 5 GB·MAU 5만·Storage 1 GB는 **조직 전체 공유**라 `kkk617-alt's Project`와 나눠
  쓴다. 퀴즈 앱 규모로는 문제가 없다.
- 공고 4.1절 3번에 따라 e-class에 내는 것은 **참조값이 `yigohfbgymwbystgukih`인
  `fair-quiz-contest`의** 주소와 publishable 키다.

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
        │     │   evidence_source←더함│  │   leave_count   ←더함   │  │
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
| `choices` | `text[] NOT NULL CHECK (array_length(choices,1) = 4)` + **원소에 NULL 금지** 〔2026-12-05 추가〕 | 고정 | 선택지 4개 배열. **4지선다** (2.2-1, 2.7.3) |
| `correct_choice` | `smallint NOT NULL CHECK (correct_choice BETWEEN 1 AND 4)` | 고정 | **섞기 전** 출제자가 넣은 순서의 번호 (2.7.3) |
| `approved` | `boolean NOT NULL DEFAULT false` | 고정 | 저장하면 초안(`false`), 승인하면 `true` (2.2-2) |
| `criterion` | `text NOT NULL DEFAULT ''` | 더함 | 판단 기준. `question-criterion` (2.5-3, 2.5-4) |
| `evidence` | `text NOT NULL DEFAULT ''` | 더함 | 근거 문장. `question-evidence` |
| `evidence_source` | `text NOT NULL DEFAULT ''` | 더함 | 근거의 출처. `question-evidence-source` |
| `origin` | `text NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual','ai'))` | 더함 | 손 입력인지 AI 초안인지. 보고서에서 AI 초안 기능을 설명할 때 쓴다 |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | 더함 | 초안 목록 정렬 |

- **`choices` 원소에 NULL 을 넣지 못하게 CHECK 를 하나 더 둔다** 〔2026-12-05 추가〕. 길이
  검사만으로는 `{'가','나','다',NULL}` 이 통과한다. 그러면 T5 승인 조건 ④의
  `count(DISTINCT c)` 가 NULL 을 세지 않아 3 이 되고 「선택지 4개가 서로 달라야 한다」는
  문구가 뜬다 — **승인은 막히지만 원인을 잘못 가리킨다.** 출제자가 중복을 찾느라 시간을
  버리므로 표에서 먼저 막는다. 검사식은 `choices[1] IS NOT NULL AND … AND choices[4] IS NOT
  NULL` 이다. `array_position(choices, NULL) IS NULL` 로도 쓸 수 있으나 그 함수가 CHECK 에
  쓸 수 있는 **불변 함수인지 확인하지 않았으므로**(〔확인 전〕) 첨자 비교만 쓴다. 길이
  검사가 4를 보장하니 1~4 를 다 보면 충분하다. → TEST-PLAN **E25**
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
| `is_late` | 생성 열 (4.4절) | 더함 | 버리지 않은 경과 `> 300`초. 버린 `elapsed_seconds` 로 견주지 않는다 (2.2-5) |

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
| `qz_questions CHECK (choices[1..4] IS NOT NULL)` 〔2026-12-05 추가〕 | 선택지에 **빈 칸(NULL)** 이 섞이지 않게 (아래 설명) |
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
       ELSE extract(epoch FROM (submitted_at - started_at)) > 300 END
) STORED
```

까닭 〔클로드 판단〕:
- 공고 2.2절 6번은 걸린 시간을 `submitted_at − started_at`의 **초 단위 내림**으로 못 박았다.
  이 값을 애플리케이션에서 계산하면 순위표·내 답안·응시 목록 세 곳에서 계산이 어긋날 수 있다.
  생성 열로 두면 **한 군데에만 있다.**
- **지각 판정은 버리지 않은 경과로 한다** 〔2026-12-08 바로잡음, 고치기 전 판은 커밋
  `d02b8ed`〕. 그 전 식은 `floor(extract(epoch …)) > 300` 이어서 실제 **300.7초 제출이
  `floor(300.7) = 300` 이라 정시로 접수되고 순위표에까지 들어갔다.** 공고 2.2절 5번은
  「제한 시간이 지난 뒤 제출한 답안」을 지각으로 정하므로 300초를 넘긴 순간부터 지각이다.
  공고 2.2절 6번의 **버림은 걸린 시간의 표시와 순위 계산에만** 쓴다 — 그래서 두 생성 열이
  서로 다른 식을 쓴다(`elapsed_seconds` 는 버리고, `is_late` 는 버리지 않는다).
  제출 함수 ⑥의 0점 판정도 **같은 식**이다(10.1절). 서버 쪽 짝은
  `lib/server/rules.ts` 의 `isLateAt(startedAt, submittedAt)` 이고, **버린 초를 받는
  꼴을 없앴다** — 그 전 `isLate(elapsed: number)` 는 버린 값을 넘기기 쉬운 꼴이었다.
- 지각 판정을 DB가 들고 있으므로, 순위표 조회가
  `WHERE submitted_at IS NOT NULL AND is_late = false`로 끝난다. 공고 2.3절 4번
  「제한 시간 안에 제출한 응시만」을 조회문 한 줄로 지킨다.
- 생성 열은 애플리케이션이 **쓸 수 없다.** 걸린 시간과 지각 여부를 조작할 경로가 사라진다.
  (PRD 10절 15·16번)
- **경계**: 정확히 300초는 지각이 **아니다**(`>` 로 견준다. `>=` 가 아니다). 공고 2.2절
  5번이 「제한 시간이 지난 뒤 제출한 답안」을 지각으로 적으므로, 300초까지는 제한 시간
  안이다. **300초를 1밀리초라도 넘기면 지각이다.** 채점 프로그램은 315초쯤에 제출하므로
  (2.6.10) 지각으로 판정된다. 경계 299.9·300·300.001·300.7·301초를 단위 시험 **H4** 가
  확인한다 — 300.7초는 **지각이면서 걸린 시간이 300초로 보이는** 경우다.
- 〔확인할 것〕 `extract(epoch FROM interval)`과 `floor`가 생성 열에 쓸 수 있는 불변 함수인지
  실제 Supabase Postgres에서 확인한다. **아직 확인하지 않았다.** 거부되면 대안은
  **제출할 때 서버가 계산해 보통 열에 넣고 트리거로 그 열의 UPDATE를 막는 방식**이다.
  어느 쪽이든 「값은 한 군데에만 둔다」는 원칙은 지킨다.
  - **뷰로 계산하는 대안은 쓰지 않는다.** 뷰에는 RLS가 직접 걸리지 않고 뷰를 만든 사람의
    권한으로 돌 수 있어, 5.6.2절에서 「뷰를 만들지 않는다」로 정했다. 두 절이 어긋나지 않게
    여기서도 뷰를 뺀다. (5.8절 모순 점검 ③)

### 4.5 트리거로 못 박을 규칙

서버 코드가 규칙을 판정하지만, **서버 코드는 secret 키를 쓰므로 RLS가 막아 주지 않는다.**
코드 한 군데를 빠뜨렸을 때 마지막으로 막는 자리가 트리거다. 공고 2.4절도 「규칙에서 금지한
요청은 서버**나 DB**가 막아야 함」이라고 적는다.

| # | 트리거 | 무엇을 막나 | 공고 근거 |
|---|---|---|---|
| T1 | `qz_contests` BEFORE INSERT | `starts_at <= now()`이면 거부. `ends_at - starts_at` 범위 밖이면 거부(CHECK와 이중) | 2.2-3 |
| T2 | `qz_contests` BEFORE UPDATE | ⓐ 그 대회의 `starts_at`이 이미 지났으면 `starts_at`·`ends_at`·`source_text` 변경을 거부. ⓑ **아직 시작 전이어도 `NEW.starts_at <= now()`이면 거부** 〔2026-12-05 추가〕 — ⓐ만으로는 시작 전 대회의 `starts_at`을 **과거로 옮기는** 경로가 열려 있었다(아래 설명) | 2.2-3 |
| T3 | `qz_questions` BEFORE INSERT / UPDATE / DELETE | 그 문항이 속한 대회의 `starts_at`이 지났으면 **모두 거부**(추가·삭제·수정·승인·승인 취소) | 2.2-3 |
| T4 | `qz_profiles` BEFORE UPDATE | `role` 또는 `user_id`가 바뀌면 거부 | 2.1, 2.3-5 |
| T5 | `qz_questions` BEFORE **INSERT** / UPDATE 〔INSERT는 2026-12-08 추가〕 | UPDATE: `approved`를 `false → true`로 바꿀 때 **승인 4조건**을 검사해 어기면 거부. **INSERT: `approved = true`로 만드는 것을 거부**한다 — 공고 2.2절 2번이 「모두 초안으로 시작하고, 승인 과정을 거쳐야 함」이라 적는다. 그 전까지는 `BEFORE UPDATE`만 걸려 있어 `INSERT … approved = true`가 **어느 겹의 검사도 받지 않았다**(서버 코드 한 겹뿐) | 2.2-2, 2.5-3 |
| T6 | `qz_attempts` BEFORE UPDATE | `started_at`·`contest_id`·`player_id`·**`question_order`·`choice_order`** 변경 거부 〔뒤 둘은 2026-12-05 추가〕. `submitted_at`과 `score`는 **NULL일 때 한 번만** 쓸 수 있고, 이미 값이 있으면 거부 | 2.2-4, 2.2-7, 2.3-5 |
| T7 | `qz_attempts` BEFORE UPDATE | `leave_count`는 **그대로이거나 정확히 1 증가**만 허용(`NEW.leave_count = OLD.leave_count OR NEW.leave_count = OLD.leave_count + 1`). 감소·0 되돌리기·2 이상 증가 거부 | 2.2-8, 2.3-5 |
| T8 | `qz_responses` BEFORE UPDATE / DELETE | 모두 거부. 제출한 답안은 고칠 수 없다 | 2.2-4, 2.3-5 |
| T9 | `qz_responses` BEFORE INSERT 〔2026-12-05 더함〕 | ① 그 응시를 `FOR UPDATE`로 잠그고, ② `submitted_at`이 **이미 있으면 거부**(제출 뒤 답안 추가), ③ 문항이 **그 응시 대회의 문항**이 아니면 거부, ④ 문항이 `question_order`에 **없으면 거부** | 2.2-4, 2.2-7 |

- **T2의 ⓑ 조건을 왜 더했나** 〔2026-12-05 추가, `db/schema.sql` 자체 검토에서 찾음〕.
  T1은 BEFORE **INSERT** 만이고, ⓐ는 `OLD.starts_at`이 **이미 지난** 대회만 지킨다. 그래서
  **아직 시작 전인 대회**를 UPDATE로 `starts_at = 어제`로 옮기는 경로가 트리거에 없었다.
  길이 CHECK(6분~24시간)는 `ends_at`을 함께 옮기면 통과하므로 CHECK로도 막히지 않는다.
  그 상태가 되면 「시작 시각은 지금 이후」(2.2-3)가 깨지고, 더해 그 대회는 **곧바로 시작한
  것이 되어** 문항을 못 고치고(T3) 응시가 열린다. 그래서 ⓑ로 막는다.
  - 검사식: `NEW.starts_at IS DISTINCT FROM OLD.starts_at AND NEW.starts_at <= now()` → 거부.
    **`starts_at`을 건드리지 않는 UPDATE는 막지 않는다** — 그러지 않으면 시작 시각이 지난
    대회의 `title` 수정 같은 정상 UPDATE가 모두 막힌다(T7에서 겪은 것과 같은 함정).
  - 이 조건은 **공고에 없는 제한을 더하는 것이 아니다.** 2.2절 3번의 「시작 시각은 지금
    이후여야 함」을 INSERT에만 적용하다가 UPDATE에서 놓친 것을 메우는 것이다.
  - **〔확인 전〕** 실제로 거부하는지는 확인하지 않았다 → TEST-PLAN **E20**
- **T7을 「1 증가만」으로 쓰면 안 된다.** 제출 UPDATE(10.1절 3-a)는 `leave_count`를 건드리지
  않으므로, 「반드시 1 증가」로 쓰면 **제출이 트리거에 막힌다.** 그래서 「그대로이거나 1 증가」로
  적는다. (5.8절 모순 점검 ①에서 찾은 것)
- **T6이 섞은 순서도 묶는다** 〔2026-12-05 추가〕. 4.2절은 `question_order`·`choice_order` 를
  「저장해 두므로 새로 고쳐도 같은 순서」(2.2-4, 2.2-7)로 적는데, 트리거에 그 겹이 없어
  **응시 중에 섞은 순서를 바꾸는 길이 DB 쪽에서 비어 있었다.** 두 열이 **바뀔 때만** 거부한다.
  - **정상 흐름을 막지 않는다.** `qz_attempts` 를 쓰는 길은 세 개뿐이고 — 응시 시작 INSERT
    (9.2절 9번, UPDATE 가 아니다), 이탈 기록 UPDATE(9.5절, `leave_count` 만), 제출
    UPDATE(10.1절 3-a, `submitted_at`·`score` 만) — **뒤 둘은 이 두 열을 건드리지 않는다.**
    「반드시 같아야 한다」가 아니라 「바뀌면 거부」로 적어 T7·T2ⓑ 에서 겪은 함정을 피한다.
  - **〔확인 전〕** 실제로 거부하는지, 그리고 제출이 그대로 되는지는 확인하지 않았다
    → TEST-PLAN **E24**(거부)와 **E19**(제출 회귀).
- **T9를 왜 더했나** 〔2026-12-05 추가, D2·D3〕. T8은 UPDATE/DELETE만 막아, **제출한 뒤에
  아직 답하지 않았던 문항에 답을 새로 넣는** 길과 **다른 대회 문항에 답하는** 길이 열려
  있었다. 점수는 T6이 묶으므로 순위는 틀어지지 않지만, 「내 답안」에 **채점되지 않은 답**이
  보인다. 둘 다 공고 2.2절 4·7번이 금지하는 것이라 **공고에 없는 제한이 아니다.**
  - **T8과 겹치지 않는다.** T8은 UPDATE/DELETE, T9는 INSERT로 **때가 다르다.** 같은 때에
    두 BEFORE 트리거가 도는 자리가 아니므로 이름 순서 규칙과 무관하다.
  - **정상 제출을 막지 않는다.** 10.1절의 제출 함수는 답안 INSERT(⑤)를 제출 시각
    UPDATE(⑥)보다 **먼저** 하므로, T9가 도는 자리에서 `submitted_at`은 아직 NULL이다.
    **순서가 뒤바뀌면 모든 정상 제출이 막힌다** — 10.1절의 ⑤·⑥ 순서를 바꾸지 말 것.
  - **잠금이 겹쳐도 교착하지 않는다.** 제출 함수가 ①에서 이미 그 응시 행을 쥐고 있으므로,
    T9의 `FOR UPDATE`는 **같은 트랜잭션의 재잠금**이라 그냥 지나간다. 다른 트랜잭션이
    쥐고 있으면 기다린다 — 그것이 동시 제출을 가르는 자리다.
  - **〔확인 전〕** → TEST-PLAN **E28**(제출 뒤 추가 거부) · **E29**(부분 실패 롤백) ·
    **E26**(정상 제출 회귀)
- **트리거 이름을 붙이는 규칙**: 같은 테이블·같은 때에 BEFORE 트리거가 여러 개면 Postgres는
  **이름의 알파벳 순서**로 실행한다. `qz_questions`에는 T3(때 검사)와 T5(승인 4조건)가 함께
  걸리므로, 때 검사가 먼저 나오도록 `t3_…`·`t5_…`처럼 이름을 붙인다. 둘 다 거부하므로 결과는
  같지만, 오류 문구가 또렷해진다.
- **트리거 때문에 지우기가 막힌다 — 그대로 둔다** 〔제출자 결정 2026-12-05〕. 세 길이 겹쳐,
  한 번 들어간 **응시(`qz_attempts`)와 답안(`qz_responses`)은 어떤 롤로도 지울 수 없다.**
  `postgres` 도 트리거를 끄지 않으면 못 지운다.
  - 대회 DELETE → `qz_questions` 가 `ON DELETE CASCADE`(4.2절) → T3 이 부모 대회를 읽으려
    하지만 **이미 지워진 뒤**라 0행 → 거부.
  - 응시 DELETE → `qz_responses` 가 `ON DELETE CASCADE` → T8 은 `TG_OP` 를 가리지 않고
    **무조건 거부**.
  - `qz_attempts.contest_id` 에는 `ON DELETE` 가 없어, 응시가 있는 대회는 애초에 외래 키가
    막는다.
  - **스키마를 고치지 않는다.** 8.2절에 DELETE 경로가 없으므로 앱 동작에는 영향이 없고,
    트리거가 연쇄 삭제를 통과시키게 고치면 secret 키로 대회를 지워 답안을 날리는 길이
    열린다(공고 2.3절 5번과 반대 방향). 지우기 요구는 공고에 없다.
  - **대신 운영 규칙을 둔다.** 시험으로 만든 대회는 제목 맨 앞에 `[시험]` 을 붙여 **지우지
    않고 구분**한다. 채점 전에 깨끗한 DB가 필요하면 **표를 지우는 대신 Supabase 프로젝트를
    새로 만든다**(3.3절에서 쓴 방법과 같다). 트리거를 끄는 `DISABLE TRIGGER` 는 쓰지 않는다
    — 보안 설정을 임의로 끈 기록이 남는다. → TEST-PLAN 1절 주의, 11절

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
   "앞뒤 공백"의 **정의를 서버와 맞춘다** 〔2026-12-08 고침〕:
     인수 하나짜리 btrim(x) 은 빈칸 한 종류만 떼므로, 탭 하나뿐인 criterion 이
     트리거에서는 통과하는데 서버의 자바스크립트 .trim() 은 막았다(조건①③). 반대로
     줄바꿈으로 둘러싼 evidence 는 서버가 통과시키고 트리거가 막았다(조건②).
     그래서 T5 는 String.prototype.trim() 과 같은 문자 집합을 chr() 로 적은
     c_trim 상수를 쓴다. → db/schema.sql T5, TEST-PLAN E33
③ evidence_source가 비어 있지 않아야 한다
④ choices 4개가 서로 달라야 한다
   → (SELECT count(DISTINCT c) FROM unnest(NEW.choices) c) = 4
```

- **INSERT 로 승인된 문항을 바로 만들 수 없다** 〔2026-12-08 추가〕. 공고 2.2절 2번이 요구한
  것은 조건 통과가 아니라 「초안으로 시작해 **승인 과정을 거치는 것**」이므로, INSERT 에서
  4조건을 검사하는 쪽이 아니라 **거부**를 골랐다. 서버 코드도 늘 `approved = false` 를 넣지만
  (8.2절), 공고 2.4절은 규칙을 어긴 요청을 「서버**나 DB**」가 막으라고 한다 → TEST-PLAN E32.
- **승인 문항 수를 20개에서 막지 않는다** 〔클로드 판단〕. 공고 2.2절 3번은 「승인한 문항 수가
  5개 이상 20개 이하일 때만 **응시를 시작**할 수 있음」이라고 적어 **응시 시작**만 제한한다.
  승인 자체를 막는 문장은 없으므로 공고에 없는 제한을 더하지 않는다(설계 원칙 5).
- **트리거 함수는 `SECURITY INVOKER`(Postgres 기본값)로 만든다** 〔제출자 결정 2026-12-05〕.
  `SECURITY DEFINER`로 만들면 함수가 **소유자 권한**으로 돌고, `FORCE ROW LEVEL SECURITY`를
  켠 뒤에는 소유자도 RLS를 받는다(정책 0개). 그러면 T5가 승인 조건 ②를 보려고 하는
  `SELECT source_text FROM qz_contests …`가 **0행을 돌려주어 승인이 언제나 거부되는** 고장이
  된다. `SECURITY INVOKER`면 함수가 호출한 롤(서버는 `service_role`) 권한으로 돈다.
  - **〔확인 전〕 이 결정이 실제로 동작한다는 근거는 아직 없다.** `service_role`이 RLS를
    우회하는지(5.8.3절 가정 1)와 트리거가 그 접속에서 실제로 실행되는지(가정 3)에 모두
    걸려 있다. **확인 전까지 「된다」가 아니라 「그럴 것으로 설계했다」로 읽어야 한다.**
    확인은 TEST-PLAN **E1**(우회 여부)과 **E9**(트리거 실행), 그리고 T5를 직접 때려 보는
    시험으로 한다. 어긋나면 임의로 `SECURITY DEFINER`로 바꾸지 않고 제출자에게 알린다
- **T1~T9 함수에는 `search_path` 를 고정한다** 〔2026-12-05 DB 조회에 따른 추가. **범위를 T9까지로 바로잡음 2026-12-07** — 9판에서 T9를 더했는데 이 줄이 T8까지로 남아 있었다〕.
  `SECURITY INVOKER` 는 **그대로 둔다**(위 결정). 그 위에 각 함수에 다음을 붙인다.

  ```sql
  CREATE FUNCTION qz_internal.t5_check_approval() RETURNS trigger
    LANGUAGE plpgsql
    SECURITY INVOKER              -- 위 결정. 바꾸지 않는다
    SET search_path = pg_catalog, public
  AS $$ ... $$;
  ```

  까닭 두 가지와 주의 세 가지.
  - **Supabase 보안 어드바이저가 고정하지 않은 `search_path` 를 경고로 잡는다**
    (`function_search_path_mutable`). 채점자가 어드바이저를 돌려 볼 수 있으므로 미리 막는다.
    Supabase 자신의 `public.rls_auto_enable()` 도 `SET search_path TO 'pg_catalog'` 로 고정해
    두었다(2026-12-05 조회로 확인).
  - 고정하지 않으면 호출한 롤의 `search_path` 에 따라 같은 이름이 다른 객체로 풀릴 수 있다.
    조회해 보니 MCP 접속의 `search_path` 는 `"$user", public` 이었다.
  - **부작용 주의**: `search_path` 를 고정하면 함수 안의 이름 해석도 그 경로로 묶인다. T5가
    보는 `SELECT source_text FROM qz_contests …`(위 승인 조건 ②)가 풀리도록 **`public` 을
    경로에 넣고**, 더해 함수 본문에서는 표를 `public.qz_contests` 처럼 **스키마까지 적는다.**
    그러면 경로가 바뀌어도 함수가 깨지지 않는다. `search_path = ''` 로 완전히 비우는 방식도
    있으나, 그때는 내장 함수까지 모두 수식해야 해서 쓰지 않는다 〔클로드 판단〕.
  - `public` 을 경로에 넣어도 **남이 그 스키마에 객체를 심어 이름을 가로챌 수는 없다.**
    2026-12-05 조회에서 `public` 스키마의 ACL은 `anon`·`authenticated` 에게 **USAGE 만**
    주고 CREATE 는 `pg_database_owner` 에만 있었다. 〔확인할 것〕 이 상태가 마감까지 유지되는지
    E군 시험에서 함께 본다.
  - **〔확인 전〕 고정한 `search_path` 로 T1~T9가 실제로 돌고 규칙을 거부하는지는 확인하지
    않았다.** 함수를 만들어 일부러 어기는 SQL을 보내 봐야 안다 → TEST-PLAN **E9**.
    고정 여부 자체는 **E16**(`proconfig`·`prosecdef` 조회), 어드바이저 경고는 **E17**
- 〔확인할 것〕 T1~T9가 실제로 거부하는지, 트리거를 우회하는 경로(`COPY`, 대량 UPDATE)가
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

**다만 모든 권한이 두 겹인 것은 아니다.** `TRUNCATE` 는 테이블 단위 명령이라 **RLS 정책의
적용 대상이 아니다.** 2026-12-05 조회에서 `anon`·`authenticated` 의 테이블 기본 권한에
`D`(TRUNCATE)가 들어 있었으므로(5.2절), 이 권한에 대해서는 **GRANT 회수 1겹뿐**이다.
`REFERENCES`·`TRIGGER`·`MAINTAIN` 도 같다. 그래서 5.2절의 `REVOKE` 를 「보험」으로 보지 않는다.

### 5.2 롤별 권한

| 롤 | 누구 | `qz_*` 테이블 권한 | RLS 정책 | 결과 |
|---|---|---|---|---|
| `anon` | 비로그인 브라우저 (publishable 키) | **없음** (SELECT·INSERT·UPDATE·DELETE 모두 REVOKE) | 0개 | 아무것도 못 읽고 못 씀 |
| `authenticated` | 로그인한 브라우저 (publishable 키 + 사용자 토큰) | **없음** (모두 REVOKE) | 0개 | 아무것도 못 읽고 못 씀 |
| `service_role` | 서버만 (secret 키) | **명시적 `GRANT` 로 받은 SELECT·INSERT·UPDATE·DELETE 만.** 기본으로는 받지 못한다 — 2026-12-05 조회에서 `postgres` 가 만든 표의 기본 권한은 `service_role` 에도 `Dxtm` 뿐이었다 | RLS 우회 (`rolbypassrls=true`. 실제 경로는 **미확인** → E1) | 서버 코드가 판정한 것만 수행 |

```sql
-- ── 1) RLS 를 켠다 ──────────────────────────────────────────────────────
ALTER TABLE qz_profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_contests  ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_attempts  ENABLE ROW LEVEL SECURITY;
ALTER TABLE qz_responses ENABLE ROW LEVEL SECURITY;

-- 정책은 단 하나도 만들지 않는다. RLS가 켜지고 정책이 없으면 기본은 "보이는 행 0개"다.

-- ── 2) anon·authenticated 의 테이블 권한을 회수한다 ─────────────────────
--   〔2026-12-05 조회〕 public 스키마의 기본 권한은 테이블을 만든 롤에 따라 갈린다.
--     postgres 가 만든 테이블       → anon=Dxtm, authenticated=Dxtm, service_role=Dxtm
--     supabase_admin 가 만든 테이블 → 세 롤 모두 arwdDxtm (전부)
--   D=TRUNCATE 가 섞여 있고 TRUNCATE 는 RLS 가 막지 못한다 → 이 REVOKE 가 유일한 방어다
REVOKE ALL ON qz_profiles, qz_contests, qz_questions, qz_attempts, qz_responses
  FROM PUBLIC, anon, authenticated;
--   PUBLIC 은 보험이다. 2026-12-05 조회에서 테이블 기본 권한에 PUBLIC 항목은 없었다

-- ── 3) service_role 에 테이블 권한을 명시적으로 준다 ────────────────────
--   〔2026-12-05 조회〕 postgres 가 만든 테이블은 service_role 에도 Dxtm 만 준다.
--   곧 SELECT·INSERT·UPDATE·DELETE 가 없어 서버가 아무것도 못 한다.
--   service_role 의 BYPASSRLS 는 RLS 만 우회하고 테이블 권한을 대신하지 못한다.
GRANT SELECT, INSERT, UPDATE, DELETE
  ON qz_profiles, qz_contests, qz_questions, qz_attempts, qz_responses
  TO service_role;
--   TRUNCATE·REFERENCES·TRIGGER·MAINTAIN 은 주지 않는다. 서버가 쓸 일이 없다
--   기본 키가 uuid 라 시퀀스가 없으므로 시퀀스 GRANT 는 필요 없다

-- ── 4) 앞으로 만들 테이블의 기본값 (보험. 주의 1 을 함께 볼 것) ─────────
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;

-- ── 5) 함수 EXECUTE 를 닫는다 (5.6.2절) ────────────────────────────────
--   〔2026-12-05 조회〕 public 스키마에 함수가 하나 있었다 — public.rls_auto_enable().
--   그 proacl 이 NULL, 곧 기본값이었다. 기본값의 뜻은 「PUBLIC 에게 EXECUTE」이고
--   anon·authenticated 에 개별로 부여된 것이 아니다. 그래서 그 두 롤에서만 회수하면
--   PUBLIC 경로가 남아 아무것도 막히지 않는다. public 스키마에는 PUBLIC 에게 USAGE 가
--   있으므로(=U/pg_database_owner) 그 경로는 살아 있다. PUBLIC 을 반드시 함께 적는다.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- ── 6) 트리거 함수는 public 이 아닌 전용 스키마에 둔다 ──────────────────
--      (PostgREST 에 노출하지 않는다)
--
--   【순서 주의 — 6)은 두 토막으로 나누어 실행한다】 〔2026-12-05 추가〕
--   `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA …` 은 **그 명령을 실행하는 시점에 그
--   스키마에 있는 함수**에만 걸린다. 앞으로 만들 함수에는 걸리지 않는다. 그래서 이 한 줄을
--   스키마를 만든 직후에 실행하면 **함수가 0개여서 아무 효과가 없다.**
--   T1~T9 을 만든 뒤에 실행해야 비로소 그 9개에 걸린다.
--     6-가) 스키마를 만들고 **스키마 자체**의 권한을 회수한다 — 함수 생성 **전**
--     6-나) **함수 EXECUTE** 를 회수한다 — 함수 생성(4.5절 T1~T9) **뒤**
--   `db/schema.sql` 은 이 순서로 적혀 있다(0절 → 3절 함수 생성 → 7-2절 회수).

-- 6-가) 함수 생성 **전**
CREATE SCHEMA IF NOT EXISTS qz_internal;
REVOKE ALL ON SCHEMA qz_internal FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA qz_internal
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
--   `ALTER DEFAULT PRIVILEGES` 는 **앞으로 만들** 함수에 걸리므로 여기(함수 생성 전)에
--   두는 것이 맞다. 다만 주의 1 그대로 이 한 줄에 기대지 않고 6-나) 를 반드시 함께 쓴다.

-- 6-나) 함수 생성 **뒤** — 4.5절의 T1~T9 을 만든 다음에 실행한다
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA qz_internal FROM PUBLIC, anon, authenticated;
--   〔확인할 것〕 트리거가 service_role 접속에서도 실행되려면 그 롤에 이 스키마의 USAGE 가
--   필요할 수 있다. 막히면 아래를 더한다 (anon·authenticated 에는 주지 않는다)
--     GRANT USAGE ON SCHEMA qz_internal TO service_role;

-- ── 7) 테이블 소유자에게도 RLS 를 적용한다 (맨 마지막에) ────────────────
--   〔확인할 것〕 service_role 의 서버 접속이 막히지 않는지 먼저 확인한 뒤 적용 (5.6.2절)
ALTER TABLE qz_profiles  FORCE ROW LEVEL SECURITY;
ALTER TABLE qz_contests  FORCE ROW LEVEL SECURITY;
ALTER TABLE qz_questions FORCE ROW LEVEL SECURITY;
ALTER TABLE qz_attempts  FORCE ROW LEVEL SECURITY;
ALTER TABLE qz_responses FORCE ROW LEVEL SECURITY;
```

위 SQL은 **설계안**이다. **아직 어느 DB에도 적용하지 않았고, 동작을 확인하지도 않았다.**
실제 적용은 M2 단계에서 하고, `db/schema.sql`은 적용한 DB에서 내보낸다(4.6절).

적용 순서와 주의:

1. **`ALTER DEFAULT PRIVILEGES`에 기대지 않는다.** 이 명령은 **그 명령을 실행한 롤이 앞으로
   만드는** 객체에만 적용된다. Supabase가 `anon`·`authenticated`에게 주는 기본 권한이 다른
   롤의 기본 권한 설정에서 올 수 있으므로, 이 한 줄로 전부 닫혔다고 볼 수 없다. **우리가
   의지하는 것은 테이블마다 명시한 `REVOKE`**이고, 위 한 줄은 덧붙이는 보험이다.
   그래서 **표를 하나 더할 때마다 그 표의 `REVOKE`를 손으로 적는다.**
2. `FORCE ROW LEVEL SECURITY`는 **맨 마지막에** 적용한다. 그 앞에 서버가 정상으로 읽고
   쓰는 것을 확인해야, 막혔을 때 원인이 이 한 줄임을 알 수 있다.
3. 새 프로젝트를 쓰기로 했으므로(3.3절) 이 권한 변경이 다른 과제의 테이블에 닿지 않는다.
4. **`TRUNCATE` 는 RLS 가 막지 못한다.** RLS는 행 단위 보안이고 `TRUNCATE` 는 테이블 단위
   명령이라 정책의 적용 대상이 아니다. 2026-12-05 조회에서 `anon`·`authenticated` 의 테이블
   기본 권한에 **`D`(TRUNCATE)가 들어 있었다.** 그러므로 이 권한에 대해서는 5.1절의 「2겹」이
   성립하지 않고 **2) 단계의 `REVOKE` 가 유일한 방어다.** 표를 더할 때 `REVOKE` 를 빠뜨리면
   RLS가 켜져 있어도 비로그인 브라우저가 표를 비울 수 있다.
5. **`service_role` 에 테이블 권한을 주는 것을 빠뜨리면 앱이 전부 멈춘다.** `BYPASSRLS` 는
   RLS만 우회하고 테이블 권한을 대신하지 못한다. 3) 단계를 2) 단계와 **같은 작업에서** 실행해,
   회수만 하고 부여를 잊는 상태를 만들지 않는다.
6. **표를 하나 더할 때마다 2)·3) 두 줄을 함께 적는다.** 회수 한 줄만 적으면 서버가 막히고,
   부여 한 줄만 적으면 브라우저에 열린다.
7. **`REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA …` 는 함수를 만든 뒤에 실행한다**
   〔2026-12-05 추가〕. 이 명령은 **그 시점에 있는 함수**에만 걸리고 앞으로 만들 함수에는
   걸리지 않는다. 그래서 `qz_internal` 의 회수는 6-나) 로 떼어 **T1~T9 생성 뒤**에 둔다.
   스키마를 만든 직후에 실행하면 **함수가 0개여서 아무 효과가 없다.** 같은 까닭으로 5)
   단계의 `public` 스키마 회수도 **우리가 `public` 에 함수를 만들지 않는다는 전제**에서만
   한 번으로 끝난다 — `public` 에 함수를 만들게 되면 그때 다시 회수해야 한다.
   실제 실행 순서는 `db/schema.sql` 이 기준이다: 0절(스키마·스키마 권한 회수) →
   1~2절(표·인덱스) → 3~4절(함수·트리거) → 5절(RLS) → 6절(테이블 권한) →
   7절(함수 EXECUTE 회수) → 〔멈춤: **E1·E9·E13·E14·E18·E30**〕 → 8절(FORCE RLS).
   **E13 을 이 멈춤에 넣는다** 〔2026-12-05 추가〕. 7절의 `REVOKE EXECUTE … FROM PUBLIC` 은
   `ensure_rls` 가 부르는 `public.rls_auto_enable()` 에도 걸린다. 그 뒤로 **DDL 이 아직
   되는지** 보는 시험은 E13 하나뿐이고, 깨졌다면 우리 앱만이 아니라 **이 프로젝트의 모든 DDL
   이 함께 막힌다.** 그래서 가장 이른 자리에서 알아야 한다(아래 「아직 확인하지 않은 것」의
   `ensure_rls` 항목이 그 시험이다). `db/schema.sql` 의 1부 끝 머리말에도 다섯이 적혀
   있다(8판에서 맞췄다) — 그 파일 21줄과 1부 끝 배너. **E30**(제출 RPC 함수의 EXECUTE)도
   같은 멈춤에 넣는다 〔9판 추가〕 — 그 부여를 빠뜨리면 **제출이 전부 실패한다.** E14와
   같은 종류의 고장이다.
8. **`REVOKE` 는 소유자가 아니면 오류가 아니라 경고만 내고 지나간다** 〔2026-12-05 추가〕.
   Postgres는 GRANT 권한이 없는 객체에 대해 `WARNING: no privileges could be revoked for "…"`
   를 내고 **문장을 성공으로 끝낸다.** 그러므로 5)·6-나) 단계를 돌릴 때 **출력의 경고까지
   읽어야 한다.** 경고가 하나라도 있으면 그 함수의 EXECUTE 는 그대로 남아 있고, 그 상태로
   「막았다」고 적으면 사실과 다른 보고가 된다(공고 3.2절 8번).
   - 2026-12-05 조회에서 `public.rls_auto_enable()` 의 소유자는 **`postgres`** 였다(위 조회
     표). SQL 편집기도 `postgres` 로 접속하므로 **그 함수에는 회수가 걸릴 것으로 본다.**
     다만 적용 시점에 `public` 에 다른 소유자의 함수가 더 있을 수 있어, 아래 ㄹ 조회를
     적용 바로 전에 한 번 더 둔다. **〔확인 전〕** 경고가 실제로 나는지 보지 않았다.
   - 확인 절차는 TEST-PLAN **E15**가 적는다 — 회수 뒤 `proacl` 만 보는 것이 아니라,
     **회수를 실행한 그 출력의 경고 유무**를 함께 증거로 남긴다.

**적용 전 읽기 전용 사전 조회** 〔2026-12-05 추가〕. 아래 다섯 줄은 **`SELECT` 뿐**이고 데이터나
설정을 바꾸지 않는다. 1부를 돌리기 **전에** 이것부터 보면, 실패했을 때 그 원인을 「설계가
틀렸다」가 아니라 「전제가 다르다」로 가릴 수 있다. 시험 번호는 TEST-PLAN **E21~E23** 이다.
**〔C7 바로잡음, 2026-12-07〕** 1판~9판은 「아래 조회를 하나도 실행하지 않았다」고 적었으나,
10판을 쓰면서 **ㄱ·ㄴ·ㄹ·ㅁ 네 줄은 Supabase MCP 읽기 전용 접속으로 실제로 돌렸다**(결과는
아래 「2026-12-05 DB 조회로 확인한 것」 표와 ㄴ·ㅁ 칸에 있다). 같은 문서가 「하나도 실행하지
않았다」와 「조회 결과는 이렇다」를 함께 적고 있었다. 지금 상태는 이렇다.

| 줄 | 돌렸나 | 어디서 |
|---|---|---|
| ㄱ `has_table_privilege('postgres','auth.users','REFERENCES')` | **돌렸다** (참) | Supabase MCP 읽기 전용 |
| ㄴ 생성 열이 쓰는 다섯의 `provolatile` | **돌렸다** (다섯 모두 `i`) | 같음 |
| ㄷ `current_user`·`session_user` | **아직 아니다** | MCP 접속의 롤은 `supabase_read_only_user` 라 **대신할 수 없다.** 1부를 붙여 넣을 창에서 봐야 한다 |
| ㄹ `public` 함수의 소유자·`proacl` | **돌렸다** | Supabase MCP 읽기 전용 |
| ㅁ 이벤트 트리거 | **돌렸다** | 같음 |

**TEST-PLAN E21~E23 의 상태는 `☐ 미실행` 그대로 둔다.** 읽기 전용 접속의 출력을 그 시험의
통과로 기록하지 않기로 했기 때문이다(ㄷ 칸, TEST-PLAN 1절 주의). 제출자가 1부 실행 창에서
다시 보고 상태를 정한다.

| # | 무엇을 보나 | 조회 (`SELECT` 뿐) | 어긋나면 |
|---|---|---|---|
| ㄱ | `auth.users` 참조 권한 (**E21**) | `SELECT has_table_privilege('postgres','auth.users','REFERENCES');` | 거짓이면 4.2절 `qz_profiles.user_id` 의 외래 키를 만들 수 없고 1절 첫 `CREATE TABLE` 이 거부된다. **임의로 FK를 빼지 않고 제출자에게 알린다** |
| ㄴ | 생성 열 식의 불변성 (**E22**) | `SELECT oid::regprocedure, provolatile FROM pg_proc WHERE proname IN ('extract','date_part','floor') AND pronamespace = 'pg_catalog'::regnamespace ORDER BY 1;` 와, **실제로 쓰는 다섯만 따로 보는** `pg_operator`·`pg_proc` 조회 〔2026-12-05 추가. 조회문은 TEST-PLAN E22 ①-보강〕 | **생성 열이 실제로 쓰는 다섯**(`timestamptz_mi` → `extract(text,interval)` → `floor(numeric)` → `int4(numeric)` → `numeric_gt`)이 `i`(immutable)여야 한다. **`extract`·`date_part` 의 `timestamp with time zone` overload 가 `s`(stable) 인 것은 무관하다** 〔2026-12-05 추가〕 — `submitted_at - started_at` 이 먼저 `interval` 을 만들어 그 overload 를 쓰지 않는다. 이름만 보고 「셋이 모두 `i`」로 판정하면 **멀쩡한 설계를 「실패」로 오진한다.** 다섯 중 하나라도 `i` 가 아니면 4.4절 생성 열이 `CREATE TABLE` 에서 거부되므로 4.4절이 적어 둔 대안(보통 열 + 트리거로 UPDATE 차단)으로 간다 |
| ㄷ | 표를 만들 롤 (**E22**) | `SELECT current_user, session_user;` — **1부 SQL 을 붙여 넣을 그 창에서, 1부를 돌리기 바로 전에** 돌린다 〔2026-12-05 추가〕 | `postgres` 가 아니면 위 2)·3) 단계의 기본 권한 전제가 갈린다(「아직 확인하지 않은 것」 3번째 항목). **Supabase MCP 읽기 전용 접속의 출력으로 대신하지 않는다** — 그 접속의 `current_user` 는 `supabase_read_only_user` 다(아래 근거 표). 그러므로 이 줄은 **MCP 조회만으로는 통과로 기록할 수 없고**, 1부 실행 창에서 보기 전까지 **미확인**이다 |
| ㄹ | `public` 스키마 함수의 소유자 (**E23**) | `SELECT proname, proowner::regrole, proacl FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY proname;` | 소유자가 `postgres` 가 아닌 함수가 있으면 5) 단계의 `REVOKE` 가 **그 함수에는 걸리지 않는다**(위 주의 8) |
| ㅁ | 이벤트 트리거 (**E23**) | `SELECT evtname, evtevent, evtowner::regrole, evtenabled FROM pg_event_trigger ORDER BY evtname;` | 2026-12-05 조회와 달라졌으면 그 차이를 적는다. `ensure_rls` 가 꺼져 있으면 5절의 `ENABLE ROW LEVEL SECURITY` 가 유일한 방어가 된다 |

- 〔확인할 것〕 Supabase는 `public` 스키마의 테이블에 `anon`·`authenticated` 권한을 기본으로
  주므로, **위 REVOKE가 실제로 적용되었는지** Supabase MCP로 테이블 권한을 조회해 확인한다.
  이 확인 화면이 공고 3.3절 4번의 증거 2번째가 된다.
- 〔확인할 것〕 publishable 키로 `/rest/v1/qz_questions?select=*`를 직접 호출해 정답이
  내려오지 않는지 확인한다. (PRD 10절 1번)
- 〔확인할 것〕 공고 3.3절 4번의 3번째 증거(「클로드에게 시켜 Supabase MCP로 접근 설정을
  바꾼 대화 화면」)는 이 RLS·권한 설정을 **실제로 적용하는 작업 자체**로 만든다.

**2026-12-05 DB 조회로 확인한 것** (`SELECT`만 사용. 함수 호출·쓰기·DDL 없음):

| 조회한 것 | 값 | 설계에 주는 뜻 |
|---|---|---|
| `pg_roles.rolbypassrls` | `service_role` **true**, `postgres` **true**, `supabase_read_only_user` **true**, `anon`·`authenticated` **false** | 5.8.3절 가정 1·2의 **카탈로그 근거**. 실제 API 경로는 여전히 미확인 |
| `public` 스키마 ACL | `{pg_database_owner=UC, =U, postgres=U, anon=U, authenticated=U, service_role=U}` | 빈 이름 `=U`가 **PUBLIC 의 USAGE**다. PUBLIC 에 준 권한은 브라우저에서 닿는다 |
| `pg_default_acl` (public, 테이블) | `postgres` 가 만들면 세 롤 모두 `Dxtm` / `supabase_admin` 가 만들면 세 롤 모두 `arwdDxtm` | 위 2)·3) 단계의 근거 |
| `pg_proc.proacl` of `public.rls_auto_enable()` | **`NULL`**(기본값 = PUBLIC 에게 EXECUTE), 소유자 `postgres`, `SECURITY DEFINER`, `SET search_path TO 'pg_catalog'` | 위 5) 단계에 `PUBLIC` 을 넣어야 하는 근거 |
| `pg_event_trigger` | `ensure_rls`(`ddl_command_end`, `CREATE TABLE`·`CREATE TABLE AS`·`SELECT INTO`, 소유자 `postgres`) 가 `rls_auto_enable()` 을 부른다. `pg_depend` 로 본 의존 관계는 **이 하나뿐** | 「새 테이블에 RLS 자동 켜기」가 **켜져 있다**. 우리 `ENABLE ROW LEVEL SECURITY` 와 같은 방향이라 충돌하지 않는다 |
| `to_regprocedure('gen_random_uuid()')` | 해석됨. 제공자는 `pg_catalog`(코어)와 `extensions`(pgcrypto) 둘 | 4.2절의 `DEFAULT gen_random_uuid()` 를 **수식 없이** 쓸 수 있다 |
| `current_user` (MCP 읽기 전용 접속) | `supabase_read_only_user`, `is_superuser=off`, `search_path = "$user", public`, Postgres **17.12** | 이 롤은 서버가 쓸 `service_role` 이 **아니다**. E1 을 대신할 수 없다 |

**아직 확인하지 않은 것** — 「확인」으로 읽지 말 것:

- `service_role` 이 **실제 PostgREST 경로에서** RLS를 우회하는지 (TEST-PLAN **E1**). `rolbypassrls`는
  카탈로그 속성이고, secret 키 → JWT → `SET ROLE` 경로를 실행해 본 것은 아니다
- `FORCE ROW LEVEL SECURITY` 를 켠 뒤에도 서버가 읽고 쓰는지 (**E11**)
- 2단계에서 테이블을 **실제로 만드는 롤**이 `postgres` 인지 `supabase_admin` 인지. 둘의 기본
  권한이 정반대라 2)·3) 단계의 전제가 갈린다 → **쓰기 모드로 바꾼 직후 `SELECT current_user`
  를 한 번 더 찍어** 확인한다
- 위 5)·6) 의 `REVOKE EXECUTE … FROM PUBLIC` 이 `ensure_rls` 의 발동을 깨지 않는지. Postgres는
  트리거가 발동할 때 호출자의 EXECUTE 권한을 검사하지 않으므로 **깨지지 않을 것으로 예상**하지만,
  확인한 것이 아니다 → 첫 테이블을 만든 뒤 그 테이블의 `rowsecurity` 가 자동으로 켜졌는지
  본다 (TEST-PLAN **E2**·**E13**, 회수 뒤 재확인은 **E19**)
- `/rest/v1/rpc/rls_auto_enable` 직접 호출이 실제로 실패하는지. 반환형이 `event_trigger` 이고
  `pg_event_trigger_ddl_commands()` 는 이벤트 트리거 안에서만 허용되므로 **실패할 것으로
  예상**하지만, **호출해 보지 않았다**(호출하지 않는다). 그 함수의 `proacl` 이 회수 뒤
  어떻게 바뀌는지는 **E15-참**에서 기록만 한다 — Supabase가 만든 함수이므로 고치지 않는다
- 위 5) 의 `REVOKE EXECUTE … FROM PUBLIC` 이 **PostgREST 자신이 쓰는 롤**
  (`authenticator` 및 그것이 `SET ROLE` 하는 롤)의 내부 동작에 영향을 주는지. 회수 대상을
  `PUBLIC, anon, authenticated` 로만 적었고 `authenticator`·`supabase_auth_admin` 등은 건드리지
  않지만, `PUBLIC` 회수는 **모든 롤에 걸린 기본 권한을 걷어내는 것**이므로 영향이 없다고
  단정할 수 없다 → **미확인**. 5) 를 적용한 직후 로그인·응시 흐름을 한 번 돌려 본다
  (TEST-PLAN **E18** = 회수 직후 Auth 로그인, **E19** = 앱의 A1~A4 흐름). 어긋나면 임의로
  되돌리지 않고 제출자에게 알린다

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
  server/db.ts           secret 키 클라이언트. 'server-only'. 밖으로 내보내지 않는다
  server/auth.ts         쿠키 → user_id → role
  server/guards.ts       로그인·역할·소유·때를 확인한 뒤에만 DB를 넘기는 가드 (5.6절)
  server/rules.ts        공고 2장의 규칙 판정 함수 (순수 함수로 두어 시험하기 쉽게)
  server/queries.ts      화면이 볼 데이터를 고르는 조회 함수. 내려보낼 열을 여기서만 고른다
  server/ai.ts           OpenRouter 호출과 실패 처리 (12절)
  testids.ts             45개 표지 이름 상수 (철자 사고 방지)
```

- `lib/server/*`는 맨 위에 `import 'server-only'`를 둔다. 클라이언트 컴포넌트가 실수로
  가져오면 **빌드가 깨져** 알려 준다. 키가 번들에 섞여 들어가는 사고를 빌드 단계에서 잡는다.
  (2.7.1, 3.2-3)
- `lib/server/rules.ts`는 DB도 네트워크도 모르는 순수 함수로 둔다. 공고 2장의 숫자(300초,
  6분~24시간, 5~20개, 공개 시각)를 여기 한 군데에 모아 두고, 시험 계획에서 단위 시험으로
  확인한다.


### 5.6 「RLS 정책을 만들지 않는 설계」 재검토

제출자가 2026-12-05에 이 설계가 실제로 안전한지 다시 검토하라고 했다. 결론부터 적는다.

> **RLS 전면 거부는 「브라우저가 테이블을 직접 읽는 것」에 대해서만 안전하다. 그것만으로
> 앱이 안전해지지는 않는다.** 가장 큰 위험은 RLS가 아니라 **서버 코드**다. 설계를 바꾸지
> 않고 유지하되, 아래 ① ② ③ 세 가지를 보완한다.

### 5.6.1 먼저, RLS 정책을 더 쓰면 더 안전해지는가 — 아니다

흔한 오해를 짚어 둔다. 「정책을 촘촘히 쓰면 서버 코드 사고도 막아 준다」는 **우리 설계에서는
성립하지 않는다.**

- 우리 서버는 **secret 키(`service_role`)로 DB에 접속한다.** 이 접속은 RLS를 **우회한다.**
- 그러므로 정책을 100개 쓰더라도, 서버 코드가 확인을 빠뜨린 경로에서는 **정책이 한 줄도
  실행되지 않는다.** 정책은 `anon`·`authenticated` 접속에만 걸린다.
- 정책이 서버 코드 사고를 막아 주는 설계는 **서버가 사용자 토큰으로 접속하는 설계**(강의
  8장 정석)뿐이다. 그 설계도 고려했으나 PRD 5절에서 고르지 않았다. 까닭은 정답 공개 시각,
  지각 판정, 응시자별 섞기, 승인 차단 4조건까지 SQL 정책으로 표현하면 정책이 커지고,
  **정책은 틀려도 화면에 오류가 나지 않고 조용히 열리기** 때문이다. 남은 기간이 9일이라
  정책을 전부 시험할 시간이 없다.
- 그래서 **서버 코드 사고에 대한 방어는 정책이 아니라 ① 가드 구조 ② 트리거 ③ 전수
  시험**이 맡는다. 이것이 이 설계의 핵심 판단이다.

| 위협 | RLS 전면 거부가 막나 | 무엇이 막나 |
|---|---|---|
| 브라우저가 publishable 키로 테이블 읽기·쓰기 | **막는다** | RLS + GRANT 회수 (5.1~5.2절) |
| 서버 경로가 로그인 확인을 빠뜨림 | **못 막는다** | 가드 구조 (5.6.3) + 트리거 (4.5절) |
| 서버 경로가 소유 확인을 빠뜨림 | **못 막는다** | 같음 |
| 서버가 내려보낼 열을 잘못 골라 정답이 샘 | **못 막는다** | 조회 함수를 한 군데에 (5.3·9.3절) + 시험 |
| secret 키가 브라우저로 나감 | **못 막는다** | 5.7절 체크리스트 |

### 5.6.2 보완 ① — RLS 말고도 닫아야 하는 문

RLS는 **테이블**에만 걸린다. Supabase가 브라우저에 열어 주는 입구 가운데 테이블이 아닌
것들을 따로 닫는다. 아래는 **설계에 새로 더한 것**이다.

| 입구 | 왜 위험한가 | 설계 |
|---|---|---|
| **`public` 스키마의 함수** (`/rest/v1/rpc/…`) | Postgres는 함수의 `EXECUTE`를 기본으로 `PUBLIC`에 준다. **4.5절의 트리거 함수도 `public`에 두면 브라우저가 RPC로 직접 부를 수 있다.** 트리거 함수가 검사만 하는 함수라도, 인수를 받는 함수를 노출하는 것은 그 자체가 입구다 | 트리거 함수를 **`public`이 아닌 전용 스키마 `qz_internal`에 둔다.** 그 스키마는 PostgREST에 노출하지 않는다. 더해서 `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated`와 `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated`를 건다. **`PUBLIC` 을 빼면 안 된다** — 2026-12-05 조회에서 Supabase 자신이 만든 `public.rls_auto_enable()` 의 `proacl` 이 `NULL`(= PUBLIC 에게 EXECUTE)이었다(5.2절 근거 표) |
| **제출 RPC 함수 `public.qz_submit_attempt`** 〔2026-12-05 더함〕 | 위 칸의 원칙에 대한 **하나뿐인 예외다.** PostgREST가 `public`의 함수를 `/rest/v1/rpc/…`로 노출하므로, 이 함수의 주소 `/rest/v1/rpc/qz_submit_attempt`는 **존재한다.** 인수를 받는 함수이므로 노출 자체가 입구다 | **까닭**: PostgREST는 여러 문장을 한 트랜잭션으로 묶지 못해 제출을 함수 하나로 만들어야 하고(10.1절), `supabase-js`가 부를 수 있는 함수는 **노출된 스키마**에 있어야 한다. `qz_internal`에 두고 그 스키마를 노출하면 이 절의 뜻이 **더 크게** 깨진다. **대가를 치르는 방법**: 함수를 `SECURITY INVOKER` + `SET search_path = pg_catalog, public`로 만들고 표는 스키마까지 적는다(트리거 함수와 같은 규칙). `EXECUTE`를 `PUBLIC`·`anon`·`authenticated`에서 **이름을 들어 회수**하고 `service_role`에만 부여한다(5.2절 7-1-나). 그러면 `$PUB`이나 로그인 토큰으로 그 주소를 때려도 **권한 오류**다. 트리거가 아니라 보통 함수이므로 `EXECUTE` 검사가 **실제로 걸린다.** → TEST-PLAN **E30**(권한 상태) · **E31**(`$PUB` 호출 거부) · **E8**(함수 목록 전수) |
| **뷰** | 뷰에는 RLS가 직접 걸리지 않는다. 뷰는 기본적으로 **뷰를 만든 사람의 권한**으로 돌아, 바탕 테이블의 RLS를 우회할 수 있다 | **뷰를 만들지 않는다.** 순위표도 서버가 조회문으로 읽는다(10.2절). 꼭 만들어야 하면 `WITH (security_invoker = true)`로 만들고 권한을 회수한다 |
| **Supabase Auth API** (`/auth/v1/…`) | publishable 키만으로 **누구나 가입·로그인**할 수 있다. 공고 4.2절 1번이 「가입 확인 메일 없이 바로 로그인」을 요구하므로 더 쉬워진다 | **막을 수 없고, 막을 필요도 없다.** 가입한 사람은 `qz_profiles` 행이 없어 **역할이 없고**, 역할 없는 사용자는 개최·등록·승인·응시를 전혀 못 한다(6.1절). 공고 3.1.3항은 채점이 「채점용 계정 5개로만」 이루어진다고 적는다. 이 사실을 `README.md`에 한 줄 적는다 |
| **Realtime / Storage** | 쓰지 않는데 열려 있으면 입구가 된다 | 쓰지 않는다. 새 프로젝트에서 Realtime 발행을 `qz_` 테이블에 켜지 않는다. 〔확인할 것〕 기본값이 꺼짐인지 확인 |
| **`auth` 스키마** | Supabase가 관리한다 | 우리가 건드리지 않는다. `auth.users`를 직접 읽지 않고 필요한 값은 `qz_profiles`에서 읽는다 |
| **테이블 소유자** | RLS는 **테이블 소유자에게는 걸리지 않는다**(기본값) | `ALTER TABLE … FORCE ROW LEVEL SECURITY`를 함께 건다. 〔확인할 것〕 이것이 `service_role`의 서버 접속을 막지 않는지(= `service_role`이 `BYPASSRLS` 롤 속성으로 우회하는지) 실제 프로젝트에서 확인한 뒤 적용한다. 서버가 막히면 적용하지 않고, 그 사실을 이 문서에 적는다 |

### 5.6.3 보완 ② — 확인을 빠뜨릴 수 없는 구조

사용자가 짚은 「모든 요청에서 로그인·역할·대회 소유권을 확인하는가」는 **지키겠다는 다짐으로
해결되지 않는다.** 경로가 13개이고 앞으로 늘어난다. 구조로 막는다.

**핵심: secret 키 클라이언트를 아무 데서나 쓸 수 없게 한다.**

```
lib/server/db.ts
  · secret 키로 만든 클라이언트를 모듈 밖으로 export 하지 않는다
  · 내보내는 것은 아래 가드 함수들뿐이다

lib/server/guards.ts
  requireUser()                  → { userId }            로그인 확인
  requireProfile()               → { userId, role }      로그인 + qz_profiles 행이 있음
                                                          (role 「값」은 따지지 않는다)
  requireRole('setter')          → { userId, role }      로그인 + role 이 setter
  requireOwnContest(contestId)   → { userId, contest }   로그인 + 그 대회의 setter_id 본인
  requireEditableContest(id)     → { userId, contest }   위 + now() < starts_at   (2.2-3)
  requireOwnAttempt(attemptId)   → { userId, attempt }   로그인 + 그 응시의 player_id 본인
  requireOpenAttempt(attemptId)  → { userId, attempt }   위 + submitted_at IS NULL

  · 각 가드는 확인을 통과한 뒤에만 DB 핸들을 콜백에 넘긴다
  · 확인에 실패하면 던진다. 경로는 그 예외를 「막힘」으로 바꿔 보인다
  · 가드를 부르지 않으면 DB 핸들을 얻을 수 없다 → "빠뜨림"이 컴파일 단계에서 드러난다
```

경로별로 어느 가드를 쓰는지 못 박는다(8.2절 표와 같은 내용을 가드 이름으로 다시 적은 것):

| 경로 | 가드 | 그 뒤에 더 확인하는 것 |
|---|---|---|
| `POST /api/contests` | `requireRole('setter')` | `starts_at > now()`, 길이 6분~24시간 |
| `POST /api/contests/[id]/source` | `requireEditableContest` | — |
| `POST /api/contests/[id]/questions` | `requireEditableContest` | 선택지 4개, 정답 1~4, `approved=false` 강제 |
| `POST /api/questions/[id]/approve` | `requireEditableContest`(문항→대회) | 승인 4조건, 이미 승인이면 거부 |
| `POST /api/contests/[id]/ai-draft` | `requireEditableContest` | 자료 있음 (**횟수 제한은 두지 않는다** — 12.4절) |
| `POST /api/contests/[id]/attempts` | `requireProfile` | 9.2절 조건들 (**`role` 값은 보지 않는다. 다만 `qz_profiles` 행은 있어야 한다**) |
| `GET /api/attempts/[id]/clock` | `requireOwnAttempt` | — |
| `POST /api/attempts/[id]/leave` | `requireOpenAttempt` | `+1`만 |
| `POST /api/attempts/[id]/submit` | `requireOpenAttempt` | 10.1절 |
| `POST /api/auth/login` · `logout` · `GET /auth/callback` | 없음(로그인 자체) | — |

- **읽기 경로(서버 컴포넌트)도 같은 가드를 쓴다.** 화면이 보여 줄 데이터를 고르는 함수는
  `lib/server/queries.ts`에 모으고, 각 함수가 「누가 볼 수 있는가」를 인수로 받아 **자기 안에서**
  확인한다. 화면 쪽에서 조건문으로 가리는 방식은 쓰지 않는다(그것은 숨김일 뿐이다).
- **역할을 보지 않는 자리를 명시한다.** 응시 시작은 `role`을 보지 않는다. 공고에 없는 제한을
  더하지 않기 때문이다(PRD 6.2 ③). 가드 표에 그렇게 적어 두어, 나중에 「여기 역할 확인이
  빠졌다」고 잘못 고치는 일을 막는다.
- 〔확인할 것〕 경로 파일 목록을 뽑아 이 표와 대조하는 점검을 둔다. **표에 없는 경로가
  생기면 실패**하게 한다. 새 경로를 만들고 시험을 빠뜨리는 사고를 막는 자리다.
- 〔확인할 것〕 이 표의 모든 경로를 ① 비로그인 ② 역할 없음 ③ 다른 사용자의 세션 ④ 자기
  세션 + 남의 자원 id 로 때려 본다. (시험 계획)

### 5.6.4 보완 ③ — 트리거가 마지막 방어다

4.5절의 트리거 T1~T9는 **서버 코드가 틀렸을 때 막는 유일한 층**이다. 정책은 못 하고
트리거는 한다 — 트리거는 `service_role` 접속에도 걸리기 때문이다.

그래서 트리거 목록을 「있으면 좋은 것」이 아니라 **필수**로 올린다. 특히:

| 사고 | 막는 트리거 |
|---|---|
| 서버 코드가 `role`을 쓰는 경로를 실수로 만듦 | T4 |
| 서버 코드가 시작 시각이 지난 대회의 문항을 고침 | T2·T3 |
| 서버 코드가 승인 4조건 검사를 빠뜨림 | T5 |
| 서버 코드가 두 번째 제출을 받음 | T6 |
| 서버 코드가 `leave_count`를 덮어씀 | T7 |
| 서버 코드가 제출된 답안을 고침 | T8 |

- 트리거 함수는 5.6.2절대로 `qz_internal` 스키마에 두고 `SECURITY INVOKER`로 둔다
  (`SECURITY DEFINER`는 필요 없고, 쓰면 그 자체가 권한 상승 경로가 된다).
  함수마다 `SET search_path = pg_catalog, public` 을 함께 붙이고, 본문에서는 표를
  `public.qz_…` 로 수식해 적는다(4.5절). 이는 Supabase 보안 어드바이저의
  `function_search_path_mutable` 경고를 미리 막기 위한 것이고, **`SECURITY INVOKER` 결정은
  바꾸지 않는다.**
- 〔확인할 것〕 트리거를 **일부러 어기는 SQL을 직접 실행해** 거부되는지 확인한다. 트리거가
  「있다」와 「막는다」는 다르다. 이 확인 화면이 공고 3.3절 4번·5번의 증거가 된다.

### 5.7 `service_role` 키가 브라우저로 나가지 않는지 확인하는 방법

「안 나간다」는 말로는 부족하다. 아래를 **실제로 실행해** 확인한다. (2.7.1, 3.2절 3번)

| # | 확인 | 어떻게 |
|---|---|---|
| 1 | 이름에 `NEXT_PUBLIC_`이 없다 | Next.js는 `NEXT_PUBLIC_`이 붙은 것만 클라이언트 번들에 넣는다. 환경 변수 이름을 3.2절 표와 대조 |
| 2 | 클라이언트 컴포넌트가 서버 모듈을 가져오지 않는다 | `lib/server/*`의 `import 'server-only'`가 빌드를 깨뜨린다 |
| 3 | 빌드 산출물에 키 문자열이 없다 | 빌드한 뒤 `.next/` 전체에서 키 값을 문자열로 찾는다. 1건도 나오면 안 된다 |
| 4 | **배포된** 자바스크립트에 키가 없다 | 배포 주소의 JS 파일을 모두 내려받아 키 값을 찾는다. ③은 로컬, ④는 실제 배포본이다 |
| 5 | 서버가 보낸 HTML에 키가 없다 | 화면마다 HTML 원문을 받아 찾는다. React 서버 컴포넌트는 데이터를 HTML에 끼워 보내므로, **서버에서 읽은 값을 클라이언트 컴포넌트의 속성으로 넘기면 HTML에 실린다** |
| 6 | 오류 응답에 환경 변수가 없다 | 일부러 오류를 내고 응답 본문을 본다. 스택과 설정값을 응답에 담지 않는다(14절) |
| 7 | 저장소와 **커밋 기록**에 키가 없다 | `git log -p -S '<키 조각>'`으로 이력 전체를 찾는다. 공고 3.2절 3번은 「커밋 기록 포함」이라고 적는다 |
| 8 | `.env*`가 추적되지 않는다 | `git ls-files`에 `.env`가 없는지 본다. `.gitignore`에 들어 있는지 본다 |
| 9 | Vercel 환경 변수의 범위 | `SUPABASE_SECRET_KEY`·`OPENROUTER_API_KEY`가 Production·Preview·Development 가운데 필요한 곳에만 있고, **민감 값으로 표시**되어 있는지 본다 |
| 10 | 대화 기록 | 공고 4.1절 6번은 「키가 남아 있어도 그대로 냄」이라고 적는다(교수만 열람). 그러나 **저장소에는 대화 기록을 커밋하지 않는다** |

- 〔확인할 것〕 1~10을 시험 계획의 필수 항목으로 둔다. 3·4·5·7은 명령 출력이 증거로 남아
  공고 3.3절 5번 나.의 「명령과 그 출력을 고치지 않고 붙인 원문」으로 쓸 수 있다.
- 키를 한 번이라도 커밋했다면 **지우는 것만으로 끝나지 않는다.** 이력에 남으므로 Supabase
  대시보드에서 키를 새로 발급해 바꿔야 한다. 이력을 덮어쓰는 것은 공고 4.1절 1번이 금지한다.

### 5.8 보안 설계가 서로 모순되지 않는지 점검 (2026-12-05)

제출자가 RLS·테이블 권한·함수 실행 권한·`service_role` 키 보호·트리거·서버 가드가 서로
어긋나지 않는지 확인하라고 했다. **문서를 읽고 대조한 결과**를 적는다.

> **이 점검은 문서 대조다. 어느 것도 실제 DB나 배포 앱에서 실행해 확인하지 않았다.**
> 아래 「확인하지 않은 가정」은 M2 단계에서 실행해 확인해야 한다.

#### 5.8.1 찾은 모순 3건 — 고쳤다

| | 모순 | 왜 문제인가 | 어떻게 고쳤나 |
|---|---|---|---|
| ① | **트리거 T7이 제출을 막는다** | T7을 「`leave_count`는 1 증가만 허용」으로 적었다. 그런데 제출 UPDATE(10.1절 3-a)는 `leave_count`를 건드리지 않는다. 「반드시 1 증가」면 **제출이 트리거에 거부되어 기본 기능 ③이 깨진다** | T7을 「**그대로이거나** 정확히 1 증가」로 고쳤다 (4.5절) |
| ② | **「`role`을 보지 않는다」가 「역할 없는 사용자도 응시 가능」으로 읽힌다** | 9.2절은 응시 시작에서 `role`을 보지 않는다고 적었고, 8.2절 가드는 `requireUser`였다. 그러나 PRD FR-1.3은 역할 없는 사용자의 **응시 시작 요청을 거부**하라고 한다. 두 문장이 어긋났다 | 「`role` **값**은 따지지 않지만 `qz_profiles` **행은 있어야 한다**」로 또렷이 하고, 가드를 `requireProfile`로 바꿨다. `qz_attempts.player_id`의 외래 키가 DB에서도 같은 것을 막는다 (9.2절, 8.2절, 5.6.3절) |
| ③ | **뷰를 금지하면서 대안으로 뷰를 들었다** | 5.6.2절은 「뷰를 만들지 않는다」(RLS가 뷰에 직접 걸리지 않음)고 정했는데, 4.4절은 생성 열이 안 될 때의 대안으로 「뷰에서 계산」을 들었다 | 4.4절에서 뷰 대안을 빼고, 「서버가 계산해 보통 열에 넣고 트리거로 그 열의 UPDATE를 막는 방식」만 남겼다 |

#### 5.8.2 모순이 없음을 확인한 것 (문서 대조)

| 짝 | 대조 결과 |
|---|---|
| RLS 전면 거부 ↔ 외부인 열람(2.1절) | 어긋나지 않는다. 외부인용 데이터는 RLS를 열지 않고 **서버가 열을 골라** 내려보낸다(5.3절). 공개 읽기 정책이 없어야 열이 새지 않는다 |
| RLS 전면 거부 ↔ 테이블 권한 회수 | 같은 방향이다. 정책이 실수로 생겨도 `anon`·`authenticated`에게 GRANT가 없으면 막히고, GRANT가 되돌려져도 정책이 없으면 막힌다(5.1절). **단, 서버가 쓰는 `service_role`에는 표별 GRANT를 명시로 준다**(5.2절 3)단계) — 회수 대상은 브라우저 롤과 `PUBLIC`이고 `service_role`이 아니다 |
| 함수 EXECUTE 회수(`PUBLIC` 포함) ↔ Supabase 이벤트 트리거 `ensure_rls` | 어긋나지 않을 것으로 본다. Postgres는 **이벤트 트리거가 발동할 때 호출자의 EXECUTE 권한을 검사하지 않는다.** 다만 **확인한 것이 아니다** → 5.2절 「아직 확인하지 않은 것」에 남겨 두었다 |
| `search_path` 고정 ↔ `SECURITY INVOKER` | 서로 다른 축이다. `SECURITY INVOKER`는 **어느 롤의 권한으로 도는지**를, `search_path`는 **이름을 어느 스키마에서 찾는지**를 정한다. 고정해도 권한은 그대로 호출한 롤(서버는 `service_role`)의 것이므로 4.5절의 결정이 흔들리지 않는다 |
| `search_path`에 `public` 포함 ↔ 이름 가로채기 | 2026-12-05 조회에서 `public` 스키마의 CREATE 권한은 `pg_database_owner`에만 있었고 `anon`·`authenticated`는 USAGE뿐이었다. 그래서 브라우저 롤이 `public`에 같은 이름의 객체를 심을 수 없다. 더해 함수 본문에서 표를 `public.qz_…`로 수식한다(4.5절) |
| `TRUNCATE` 회수 ↔ 「두 겹」 설명 | **두 겹이 아니다.** `TRUNCATE`·`REFERENCES`·`TRIGGER`·`MAINTAIN`은 RLS 정책의 적용 대상이 아니라 `REVOKE` 한 겹뿐이다. 5.1절에 그 사실을 적어 「보험」이라는 표현과 어긋나지 않게 했다 |
| 함수 EXECUTE 회수 ↔ 트리거 동작 | **같은 함수가 아니다.** 트리거 함수는 `public`이 아니라 `qz_internal`에 두고, `anon`·`authenticated`에게는 그 스키마의 권한을 주지 않는다. 트리거를 **부르는 것은 사용자가 아니라 DB**다 |
| 트리거 ↔ 서버 가드 | 겹치지만 어긋나지 않는다. 가드는 **요청을 막고**, 트리거는 **가드가 빠졌을 때 쓰기를 막는다.** 가드가 통과시킨 정상 동작을 트리거가 막지 않는지는 ①에서 걸러 고쳤다 |
| 트리거 T3 ↔ T5 (같은 테이블·같은 때) | 둘 다 거부이므로 결과가 같다. 실행 순서는 이름의 알파벳 순이라 때 검사(T3)가 먼저 오도록 이름을 붙인다(4.5절) |
| `service_role` RLS 우회 ↔ 트리거 | 트리거는 **RLS와 다른 층**이라 `service_role` 접속에도 걸린다. 그래서 서버 코드 사고를 막는 유일한 DB 층이다(5.6.4절) |
| 생성 열 ↔ T6 | 생성 열은 애플리케이션이 쓸 수 없고, T6은 `started_at`·`submitted_at`·`score`를 지킨다. 겹치지 않는다 |
| `CHECK ((submitted_at IS NULL) = (score IS NULL))` ↔ 제출 UPDATE | 어긋나지 않는다. 10.1절 3-a가 두 열을 **한 문장에서 함께** 넣기 때문이다. 둘을 따로 넣는 구현을 하면 이 CHECK에 걸린다 — 구현할 때 지켜야 할 제약이다 |
| 키 보호 ↔ 서버 전용 모듈 | 같은 방향이다. `server-only`가 빌드를 깨뜨리고, 5.7절이 배포본에서 실제로 확인한다 |
| `qz_contests.setter_id` 외래 키 ↔ `requireRole('setter')` | 같은 방향이다. 가드가 막고, 외래 키가 「`qz_profiles` 행이 없는 사람의 개최」를 DB에서 또 막는다 |

#### 5.8.3 확인하지 않은 가정 — 실행해 확인해야 한다

**아래는 확인하지 않았다. 「통과」가 아니라 「확인 전」이다.** 특히 가정 1은 **설계 전체가
걸려 있는 것**이라 M2의 가장 첫 확인 항목으로 둔다.

| # | 가정 | 틀리면 무슨 일이 생기나 | 틀렸을 때의 대비 |
|---|---|---|---|
| 1 | **`service_role`(secret 키) 접속이 RLS를 우회한다** | RLS를 켜고 정책을 0개로 두면 **서버도 아무것도 읽고 쓸 수 없어 앱이 전부 멈춘다.** 설계의 토대다 | 우회하지 않으면 ① `service_role`용 정책을 명시적으로 쓰거나 ② 접속 방식을 바꾼다. 어느 쪽이든 **PRD 5절의 결정을 다시 제출자에게 물어야** 한다 |
| 1-보강 | 〔2026-12-05 카탈로그 근거〕 `pg_roles` 조회에서 `service_role`의 `rolbypassrls`가 **true**였다(5.2절 근거 표). **그러나 이것은 롤 속성일 뿐, PostgREST가 secret 키 요청을 실제로 그 롤로 처리하는지는 확인하지 않았다.** 그래서 가정 1은 **여전히 미확인**이다 | — | TEST-PLAN **E1**로 실제 경로를 확인한다. 더해 테이블 권한은 BYPASSRLS가 대신하지 못하므로 `GRANT`가 반드시 필요하다(5.2절 3)단계) |
| 2 | `FORCE ROW LEVEL SECURITY`가 `service_role` 접속을 막지 않는다 | 서버가 멈춘다 | **맨 마지막에 적용**하고, 막히면 적용하지 않는다. 그 사실을 이 문서에 적는다 (5.2절) |
| 2-보강 | 〔2026-12-05 카탈로그 근거〕 Postgres에서 **BYPASSRLS 속성은 FORCE RLS보다 우선**하고, 조회에서 `service_role`·`postgres`·`supabase_read_only_user`가 모두 `rolbypassrls=true`였다. 그래서 FORCE RLS를 켠 뒤에도 SQL 편집기와 MCP 조회는 막히지 않을 것으로 본다. **확인한 것은 롤 속성뿐이고, FORCE RLS를 켠 상태를 실제로 때려 본 적은 없다 → 미확인** | — | TEST-PLAN **E11** |
| 3 | 트리거가 `service_role` 접속에서도 실행된다(함수는 `SECURITY INVOKER`이므로 호출한 롤 권한으로 돈다 → 4.5절). 필요하면 `qz_internal`의 USAGE만 더하면 된다 | 트리거가 돌지 않아 DB 방어층이 사라진다 | `GRANT USAGE ON SCHEMA qz_internal TO service_role` (anon·authenticated에는 주지 않는다) |
| 4 | `ALTER DEFAULT PRIVILEGES`가 Supabase의 기본 권한 부여를 덮는다 | 나중에 만든 표가 `anon`에게 열린다 | **기대하지 않는다.** 표마다 `REVOKE`를 손으로 적는 것이 본 방어다 (5.2절 주의 1) |
| 5 | 생성 열에 `extract(epoch …)`·`floor`를 쓸 수 있다 | 걸린 시간·지각 열을 만들 수 없다 | 4.4절의 대안(서버 계산 + 트리거로 UPDATE 금지) |
| 6 | `qz_` 테이블에 Realtime 발행이 기본으로 꺼져 있다 | 변경 내용이 브라우저로 흘러갈 수 있다 | 새 프로젝트에서 발행 설정을 직접 확인해 끈다 |
| 7 | publishable 키로 테이블·RPC를 때리면 **빈 결과나 권한 오류**가 돌아온다 | 데이터가 샌다 | 5.2절 재적용. 이 확인이 허점 점검의 1번 항목이다 |

가정 1~7은 `docs/TEST-PLAN.md`의 **RLS·권한 시험**과 **키 보호 시험**에 그대로 들어간다.

「보강」 줄은 **새 가정이 아니라 위 가정에 붙인 근거 메모**다. 그러므로 **확인하지 않은
가정의 개수는 그대로 7가지**이고, TEST-PLAN E군이 적은 「가정 7가지」와 어긋나지 않는다.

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
| `source-text` | | | | ○(자기 대회. **시작 뒤에도 그린다** 〔2026-12-08〕) | | | |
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
| `my-answers` | | | | ○(응시자 본인·**제출 뒤**) | | | ○ |
| `my-score` | | | | ○(`my-answers` 안) | | | ○ |
| `my-answer-row` | | | | ○(문항마다) | | | ○ |
| `my-choice` | | | | ○(`my-answer-row` 안) | | | ○ |
| `correct-choice` | | | | ○(공개 시각 뒤에만) | | | ○(같음) |
| `my-answers-link` | | | | ○(응시자 본인·**제출 뒤**) | | | |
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
| `POST /api/contests/[id]/ai-draft` | 그 대회의 `setter_id` 본인 | 소유 / `now() < starts_at` / 자료가 비어 있지 않은가 → 12절. **횟수 제한은 없다**(공고 2.5절 2번) | 2.5-1, 2.5-2 |
| `POST /api/contests/[id]/attempts` | 로그인 + `qz_profiles` 행 | 9.2절의 응시 시작 조건 (`role` 값은 보지 않음) | 2.1, 2.2-3, 2.2-4 |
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
                │ 9.2절 조건을 모두 통과해야 생성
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
2. 그 사람의 qz_profiles 행이 있는가          없으면 → 막힘   (PRD FR-1.3)
   · role 「값」은 보지 않는다 (player 인지 setter 인지 따지지 않는다). 다만 역할이 아예
     없는 사용자는 응시할 수 없다 — PRD FR-1.3 이 그렇게 정하고, qz_attempts.player_id 의
     외래 키(→ qz_profiles.user_id)가 DB 에서도 이를 막는다
   · 공고에 없는 제한을 더하지 않는다는 뜻은 「setter 를 막지 않는다」는 것이다 (PRD 6.2 ③)
3. 그 대회가 있는가                           없으면 → 막힘
4. starts_at <= now() <= ends_at             아니면 → 막힘   (2.2-3)
5. 승인 문항 수가 5 <= n <= 20               아니면 → 막힘   (2.2-3)
6. contest.setter_id <> user_id              같으면 → 막힘   (2.1 자기 대회 금지)
7. 그 대회의 자기 응시가 없는가               있으면 → 「이어 풀기」로 보냄 (2.2-4)
8. 섞기 순서를 만든다
   · question_order = 승인 문항 id 들을 섞은 배열
   · choice_order   = 문항마다 [1,2,3,4] 를 섞은 배열
9. INSERT qz_attempts (started_at = now() ← 서버 시각, question_order, choice_order)
   · UNIQUE 위반이 나면 (동시 요청) → 그 행을 찾아 "이어 풀기"로 처리. 새 행을 만들지 않는다
10. /contests/[id]/attempt 로 보냄
```

- 8번의 섞기를 **응시 시작 때 한 번만** 하고 결과를 DB에 저장한다 〔클로드 판단〕.
  PRD 12절이 「열로 저장할지 seed로 재현할지」를 설계로 넘겼다. 저장을 고른 까닭: 새로
  고치거나 다시 들어와도 **같은 순서**가 보장되어야 하는데(2.2-4, 2.2-7), seed에서 다시
  섞으면 섞기 함수를 바꾸는 순간 순서가 달라진다. 저장된 배열은 그런 사고가 없다.
- 9번의 동시 요청 처리가 중요하다. 단추를 두 번 빠르게 누르거나 요청 2건을 **동시에**
  보내면, 검사 7번을 둘 다 통과하고 INSERT가 2건 날 수 있다. **DB의 UNIQUE 제약이 최종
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
- **상한을 두지 않는다** 〔제출자 결정 2026-12-08〕. 11판까지 이 자리에 「과도한 호출을 막는
  상한을 둔다. 실제 값은 시험에서 정한다」가 있었고, 13판에서 1000회로 정했다가 **다시
  없앴다.**
  - 없앤 까닭: 공고 2.2절 8번은 「응시 화면을 벗어난 횟수를 응시마다 세어 두고 출제자에게
    보여 줌」만 요구하고 상한을 적지 않았다. 상한이 꼭 필요하다는 근거를 찾지 못했다 —
    이 경로는 **로그인 + 자기 응시 + 미제출**을 모두 통과해야 하고, 늘어난 값은 그 응시자
    **자신의 응시에만** 보이므로 다른 사람의 채점에 끼치는 영향이 없다. 점수와도 무관하다
    (공고 2.2절 8번 「막지 않고 기록만 함」).
  - 설계 원칙 5(공고에 없는 제한을 더하지 않는다)를 상한보다 앞세운 결정이다.
- 갱신은 **조건부 한 문장**이다 — `WHERE id = … AND player_id = … AND leave_count = <읽은 값>
  AND submitted_at IS NULL`. 그 사이에 다른 요청이 `+1`했으면 0행이 되고 그 한 번을 버린다.
  **횟수가 줄어드는 쪽으로는 결코 틀리지 않는다.**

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

3. **DB 함수 하나를 한 번 부른다** 〔2026-12-05 고침〕

     supabase.rpc('qz_submit_attempt', {
       p_attempt_id:   :id,
       p_question_ids: [...],      // 답한 문항 id
       p_choices:      [...],      // 그 문항의 **섞기 전** 번호 1~4
       p_raw_score:    :raw_score  // 2번에서 센 값
     })

   함수 안에서 아래 순서로 **한 트랜잭션**이 돈다 (db/schema.sql 3-나절):

     ① SELECT … FROM public.qz_attempts WHERE id = p_attempt_id FOR UPDATE
          ← 응시 행을 잠근다. 같은 응시의 다른 제출은 이 줄에서 기다린다
     ② submitted_at IS NOT NULL 이면  → QZ001 (이미 제출)
     ③ 배열 모양 검사: 문항 수 = 답 수, 같은 문항 중복 없음,
        0 ≤ p_raw_score ≤ question_order 길이   → 어기면 QZ003
     ④ 문항마다: 이 응시 대회의 문항인가, question_order 에 들었나,
        답이 1~4 인가                            → 어기면 QZ004
     ⑤ INSERT INTO public.qz_responses …        ← 이 자리에서 submitted_at 은
                                                   **아직 NULL** → T9 통과
     ⑥ UPDATE public.qz_attempts
          SET submitted_at = now(),
              score = CASE WHEN extract(epoch FROM (now() - started_at)) > 300
                             THEN 0            ← 지각은 0점 (2.2-5)
                                                 floor 를 쓰지 않는다 — is_late 와 같은 식
                           ELSE p_raw_score END
        WHERE id = p_attempt_id AND submitted_at IS NULL
        RETURNING submitted_at, score, is_late, elapsed_seconds
          · 갱신된 행이 0개면 → **예외를 던져 ⑤까지 되돌린다**(QZ001).
            답안만 저장된 상태를 만들지 않는다
          · 지각 판정과 submitted_at 이 같은 문장 안의 같은 now() 를 쓴다

4. result 에 보이는 글 — ⑥이 돌려준 is_late 로 고른다
     정상 →「제출: 5문항 중 4개 맞음」      첫 낱말 「제출」  (2.6.6)
     지각 →「지각: 제한 시간이 지나 0점」    첫 낱말 「지각」
     막힘 →「막힘: 이미 냈음」              첫 낱말 「막힘」
```

**왜 함수인가** 〔2026-12-05 고침〕. 5.5절이 DB 접근을 `@supabase/supabase-js`로 정했고 그
통로는 PostgREST다. **PostgREST는 여러 문장을 한 트랜잭션으로 묶지 못한다** — 요청 1건이
문장 1개이고 트랜잭션 1개다. 그래서 「답안 INSERT」와 「제출 UPDATE」를 두 요청으로 쪼개면
**한쪽만 남는 상태**가 생긴다(어느 쪽을 먼저 보내도 생긴다). 함수 하나로 부르면 호출이
문장 하나이므로 그 안의 ①~⑥이 **모두 한 트랜잭션**이고, 중간에 예외가 나면 **전체가
되돌아간다.** 이전 판은 「한 트랜잭션에서 두 문장」으로 적었는데 **그것은 이 기술로
구현할 수 없었다.**

**오류를 서버가 가리는 법** — 조건은 「중복 키 오류까지 「이미 제출」로 바꾸지 않는다」다.

| DB가 올린 것 | 서버가 보이는 글 |
|---|---|
| `QZ001` (②, 또는 ⑥의 0행) | **막힘: 이미 냈음** ← 이것만 「막힘」으로 바꾼다 |
| `QZ002` 응시를 읽을 수 없음 | 서버 오류. 「막힘」으로 **바꾸지 않는다** |
| `QZ003` 배열 모양이 어긋남 | 서버 오류 (서버가 잘못 보낸 것이다) |
| `QZ004` 이 응시의 문항이 아니거나 답이 1~4 가 아니다 | 서버 오류 |
| `23505` 중복 키 **이고** 제약이 `qz_responses_pkey` | 서버 오류. ③이 먼저 걸러야 했던 것이므로 「막힘」이 아니다 |
| `P0001` (`T6:`·`T7:`·`T9:` 로 시작) | 서버 오류 |
| 그 밖 (연결 오류 등) | 서버 오류 |

- 서버는 **SQLSTATE로만** 가른다. 메시지 글자로 가르지 않는다. 〔확인 전〕 사용자 정의
  SQLSTATE(`QZ001`~`QZ004`)가 PostgREST를 지나 `error.code`로 그대로 오는지 확인하지
  않았다. 어긋나면 **「막힘」을 넓히지 말고** 코드 전달 방법을 고친다 → TEST-PLAN **E26**.
- **동시 제출 2건은 ①의 잠금이 가른다.** 앞 트랜잭션이 응시 행을 쥐고 있어 뒤 트랜잭션은
  ①에서 기다리고, 앞이 커밋된 뒤 ②에서 `QZ001`을 받는다. 잠금을 **함수가 끝날 때까지**
  쥐고 있는 것이 핵심이다. ⑥의 조건부 갱신(`WHERE submitted_at IS NULL`)과 트리거 T6이
  그 뒤의 겹이다. 〔확인할 것〕 동시 제출 2건을 보내 1건만 접수되는지 확인한다
  → TEST-PLAN **E27** (PRD 10절 14번)
- **재시도는 안전하다.** 실패한 호출은 아무것도 남기지 않으므로 그대로 다시 부르면 된다.
  이미 성공한 뒤에 다시 부르면 ②가 `QZ001`을 준다. 답안이 일부만 남아 다음 호출이 중복
  키에 막히는 일은 없다 → TEST-PLAN **E29**
- **종료 시각이 지났어도 제한 시간 안이면 정상 제출이다.** 제출 검사에 `ends_at`을 쓰지
  않는다. `ends_at`은 **응시 시작**에만 쓴다. (2.2-5)
- 점수는 서버만 계산하고, 생성 열인 `elapsed_seconds`·`is_late`는 아무도 쓸 수 없다.
  점수를 바꾸는 경로는 **목록에 없다.** (2.3-5)
- **서버 사전 검사** 〔2026-12-08 구현〕. 함수를 부르기 전에 서버도 `submitted_at IS NOT NULL`
  을 한 번 본다(9.1절이 적은 「T6 + 서버 검사」의 그 서버 검사다). 겹을 하나 더 두는 뜻도
  있지만 실용적인 까닭이 더 크다 — 사용자 정의 SQLSTATE가 PostgREST를 지나 그대로 오는지가
  아직 **확인 전**(E26)이므로, `QZ001`이 깎여 오면 두 번째 제출이 「막힘」이 아니라 서버
  오류로 보인다. 사전 검사가 보통의 두 번째 제출을 먼저 잡고, **동시 제출 2건은 그래도
  함수 안의 잠금이 가른다**(사전 검사는 경쟁을 막지 못한다).
- **`result`에 보일 글은 쿼리로 넘기지 않는다** 〔2026-12-08 결정〕. 점수가 들어가므로 고정
  글로 둘 수 없는데, 글이나 코드를 쿼리에 실으면 **아무나 주소에 `?result=…`를 붙여
  「제출」·「지각」을 흉내 낼 수 있다.** 그래서 제출 성공은 쿼리 없이 응시 화면으로 되돌리고,
  화면이 응시 행의 `submitted_at`·`is_late`·`score`를 읽어 글을 만든다
  (`lib/result-codes.ts`의 `submittedText()`·`lateText()`). 쿼리 코드가 있으면 그것이
  먼저다 — 마지막 동작이 「막힘」이었다는 뜻이기 때문이다.

### 10.2 순위표

**순위는 서버 코드가 센다.** 9판~13판은 아래 SQL 한 문장으로 적어 두었는데, 이 스택에서는
**실행할 수 없다**. 〔2026-12-08 바로잡음 — 고치기 전 판은 커밋 `f606c8c`〕

```sql
-- 돌릴 수 없는 설계안. 아래 「왜 돌지 않는가」를 보라.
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

**왜 돌지 않는가** — 서버가 DB에 닿는 길은 supabase-js(PostgREST) 하나뿐이고(5.2절),
PostgREST 의 조회 문법에는 **창 함수(window function)가 없다.** 그러면 남는 길은 두 가지뿐인데
둘 다 이 설계가 막아 둔 것이다.

- **뷰(view)를 만든다** → 5.6.2절이 뷰를 금지한다. 뷰는 소유자 권한으로 돌아 RLS 전면 거부를
  우회하는 구멍이 된다.
- **`public` 함수를 하나 더 만든다** → 5.6.2절이 `public` 의 함수를 `qz_submit_attempt`
  **하나로** 못 박았다(「하나뿐인 예외」).

9판에서 제출을 한 문장으로 적을 수 없다는 것을 찾은 것과 **같은 종류의 한계**다. 보안 설계를
바꿀 근거가 아니므로(CLAUDE.md 4절) 순위 세기를 서버 코드로 옮겼다.

**실제 구현** — `lib/ranking.ts` 의 `ranked()` 가 센다. 조회는 `lib/server/queries.ts` 의
`getLeaderboard()` 이고, 표 2개를 **따로** 읽는다.

| | 무엇 | 거르기 |
|---|---|---|
| 1 | `qz_attempts` 에서 `player_id, score, elapsed_seconds` | `contest_id` 일치 · `submitted_at IS NOT NULL` · `is_late = false` (2.3-4) |
| 2 | `qz_profiles` 에서 `user_id, display_name` | 1에 나온 `player_id` 들만 |

- **`rank()` 와 같은 값이 나온다.** `ranked()` 는 점수 내림차순·걸린 시간 오름차순으로 세우고,
  앞 줄과 점수·시간이 **모두 같으면 같은 순위**를 주고 다르면 **그때까지의 줄 수 + 1**을 준다.
  그래서 1, 1, 3 이 된다. `dense_rank()`(1, 1, 2)가 아니다. (2.3-4)
- 같은 순위 안의 차례는 **이름**으로 정한다. 공고가 정하지 않은 자리인데, 정하지 않으면 DB가
  돌려주는 순서에 따라 화면이 달라진다. 〔클로드 판단〕
- 묶기(`JOIN`)를 PostgREST 의 묶음 문법(`qz_profiles!inner(...)`)으로 쓰지 않았다. 그 문법은
  외래 키 관계를 PostgREST 가 어떻게 읽는지에 달려 있고 **DB 적용 전에는 확인할 수 없다.**
  표 2개를 따로 읽는 쪽은 확인할 것이 없다. 〔클로드 판단〕
- 내려보내는 열은 `rank`, `name`, `score`, `elapsed` **넷뿐**이다. 이메일도 `player_id`도
  `leave_count`도 내려가지 않는다. `RankedRow` 형이 그 넷만 담는다. (2.3-4)
- 화면의 `rank`·`score`·`elapsed`에는 **숫자만** 쓴다. 단위·분모를 붙이지 않는다. 단위는 표
  머리글(「걸린 시간(초)」)에 적는다 — 그것은 표지 **밖**이다. (2.6.8)
- 외부인도 본다. 이 조회도 `/contests/[id]/leaderboard` 화면도 **로그인 여부를 보지 않는다.**
  (2.3-4, 2.6.8)
- **거르기는 조회에만 있다.** 화면은 받은 줄을 그대로 그린다. 거르기가 두 군데 있으면 한쪽만
  고쳐질 수 있다.
- 순위 세기가 순수 함수이므로 **단위 시험이 실제 코드를 돌린다** — TEST-PLAN **H10**.
  SQL 로 두었을 때는 DB 적용 전까지 확인할 길이 없던 것이다.

### 10.2.1 출제자의 응시 목록

공고 2.6.6항이 `leave-count` 의 자리를 「출제자 화면의 응시 목록」으로 못 박았다. 그 목록은
대회 화면에 **직접** 둔다(7.1절).

- `lib/server/queries.ts` 의 `getAttemptList()`. **소유 확인을 조회가 한다** — 먼저
  `qz_contests` 를 `id` + `setter_id` 로 읽고, 없으면 `null` 을 돌려준다(8.2절 공통 규칙).
- 고르는 열: `id, player_id, submitted_at, score, elapsed_seconds, is_late, leave_count`.
  이름은 `qz_profiles` 를 따로 읽어 붙인다. **이메일을 고르지 않는다.**
- **응시자의 답안과 정답은 돌려주지 않는다.** `qz_responses` 를 읽지 않는다. 출제자는 자기
  대회의 정답을 알지만, 남의 답안을 볼 근거가 공고에 없다(6.2절).
- 이탈 횟수는 **기록만** 보인다. 응시를 막지 않고 점수에도 반영하지 않는다. (2.2-8)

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
- **문항 본문을 `my-answer-row` 밖에 둔다** 〔클로드 판단 2026-12-08〕. 공고 2.6.7항은 행
  안에 `my-choice`와 (공개 뒤) `correct-choice`만 요구하고 본문을 요구하지 않는데, 같은
  항이 공개 전에는 행 안에 「정답」·「오답」·「맞음」·「틀림」·✓를 두지 말라고 적는다.
  출제자가 쓴 본문에 그 낱말이 들어 있으면(예: 「다음 중 **정답**은?」) 우리가 만든 글이
  아니어도 **행 안의 글**이 된다. 본문을 행 밖에 두면 그 위험이 없다. 선택지 글은 행 안에
  있어야 하므로(`my-choice`) 그쪽은 어쩔 수 없다.
- `/attempts/[id]`가 `null`을 돌려주는 네 경우 — 없는 응시, **남의 응시**, 아직 제출하지
  않은 응시, 아이디 모양이 틀린 것 — 은 **모두 404로 같다.** 남의 응시가 있는지 없는지를
  응답 차이로 알아낼 수 없다(8.2절 공통 규칙).
- `my-answers`와 `my-answers-link`는 **제출한 뒤에만** 만든다. 제출 전에는 보일 답안도
  점수도 없고, 동작하지 않는 표지를 뿌리면 채점 프로그램이 그 기능이 있다고 보고 시험한다
  (공고 3.2절 5번). 7.2절 배치표에 그 조건을 적었다.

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

### 11.1 시작 시각 — A안으로 결정 〔제출자 결정 2026-12-05〕

- 공고 2.2절 3번은 「시작 시각은 **지금 이후**의 어느 때로든 정할 수 있어야 함」이라고 적고,
  제출자는 2026-12-04에 이를 **필수 구현 조건**으로 정했다(PRD 13.4). 2026-12-05에
  **A안(버퍼를 두지 않는 엄격 적용) + 기본값 10분**으로 결정했다.
- **규칙**: `starts_at > now()`가 아니면 저장을 **거부**한다. 허용 오차도, `now()`로 보정하는
  일도 **없다.** (4.5절 T1, 8.2절)
- **기본값**: `contest-starts` 입력 칸을 비워 두지 않고 **「지금 + 10분」**(한국 시각)으로
  채워 둔다. `contest-ends`의 기본값은 그보다 1시간 뒤(= 지금 + 70분)로 둔다 — 대회 길이
  60분은 공고 2.2절 3번의 6분~24시간 범위 안이다 〔클로드 판단〕.
  - 10분은 사람이 칸을 확인하고 저장을 누르는 데 걸리는 시간보다 넉넉하다. 사람이 쓸 때
    경계에 걸리는 일이 사실상 없어진다.
  - 기본값은 **브라우저에서 채우지 않는다.** 서버가 화면을 그릴 때 서버 시각 + 10분을 넣는다.
    브라우저 시계가 틀려도 기본값이 과거가 되지 않는다.
- **거부할 때 보이는 것**: `result`에 「막힘: 시작 시각은 지금 이후여야 합니다」. 공고 2.4절의
  세 방식 가운데 ③에 해당한다.
- **남아 있는 위험 — 기본값으로 줄지 않는다.** 채점 프로그램은 기본값을 쓰지 않고 자기가 정한
  시각을 직접 넣는다(2.6.10항). 채점 프로그램은 대회를 개최한 **직후에 응시**해야 하므로
  (3.1.1항 ①~③), 넣는 `starts_at`은 **지금에 아주 가까운 미래**일 수밖에 없다. 그 값이 우리
  서버에 닿는 사이에 지나가면 저장이 거부되어 **기본 기능 ①부터 실패**한다.
  - 제출자는 이 위험을 알고 A안을 골랐다. 공고 문장과 2026-12-04 결정을 글자대로 지키는 쪽을
    택한 것이다.
  - 〔확인할 것〕 배포한 앱에 **실제 값**을 넣어 경계를 재어 본다 — 「지금 + 5초」, 「지금 +
    30초」, 「지금 + 1분」을 각각 넣어 어디부터 저장되는지 기록한다. 이 측정 결과를 시험
    계획과 보고서에 남긴다. 측정값이 위험해 보이면 그때 제출자가 다시 판단한다.
  - 이 위험을 줄이는 **다른 길**은 서버 처리를 빠르게 하는 것뿐이다(저장 경로에서 불필요한
    왕복을 없앤다). 공고에 없는 보정은 더하지 않는다.

---

## 12. AI 문항 초안 (OpenRouter)

### 12.1 흐름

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

- **공고 2.6.4항 문구와의 차이** 〔2026-12-08 적음〕. 공고는 「`ai-draft` … 누르면
  **`source-text`의 자료로** 초안을 만듦」이라 적는데, 이 설계의 `ai-draft` 는 자료 양식과
  **다른 form** 이라 칸의 값을 보내지 않고 **저장된** `qz_contests.source_text` 를 쓴다. 칸에
  글을 넣고 저장하지 않은 채 누르면 「실패」가 된다. **그대로 둔다** — 까닭 셋. ⓐ 공고
  2.6.10항이 채점 흐름을 「`source-text` 를 채우고 `source-save` 가 있으면 누르고 …
  `ai-draft` 1회」로 적어 **저장이 먼저**다. ⓑ 승인 조건 ②는 저장된 자료에서 근거 문장을
  찾으므로, 저장하지 않은 글로 초안을 만들면 **그 초안은 승인될 수 없다.** ⓒ 단추 하나에
  저장과 호출 두 일을 맡기면 「승인된 문항의 근거를 깨는 자료 변경 거부」(18.3절 ㄴ)를
  두 경로에 겹쳐 두어야 한다. 〔남는 위험〕 채점 프로그램이 `source-save` 없이
  `ai-draft` 만 누르면 「실패」가 된다 — 공고 3.1.1항 ⑧은 실패도 통과로 세지만, 초안이
  생기는 쪽을 보이지 못한다.
- **손으로 넣는 칸은 AI 초안과 별도로 늘 화면에 있다.** AI가 성공해도 사라지지 않는다.
  채점 프로그램은 문항을 손으로 넣는 칸으로 등록한다. (2.5-2)
- AI가 만든 초안도 `approved=false`로 시작하고, 승인 4조건을 **똑같이** 통과해야 한다.
  (2.2-2, 2.5-3)
- 공고 2.5절 5번은 「AI가 만든 초안의 품질 자체는 채점하지 않고, 위 규칙을 앱이 지키는지만
  채점함」이라고 적는다. 그래서 모델을 좋게 만드는 데 시간을 쓰지 않는다.

### 12.2 공급자는 OpenRouter, 모델은 환경 변수로 분리 〔제출자 결정 2026-12-05〕

```
lib/server/ai.ts
  'server-only'

  설정 읽기
    OPENROUTER_API_KEY   없으면 → 「키 없음」으로 바로 실패 (호출하지 않는다)
    OPENROUTER_MODEL     없으면 → 「모델 미설정」으로 바로 실패 (호출하지 않는다)

  호출
    POST https://openrouter.ai/api/v1/chat/completions
    Authorization: Bearer <OPENROUTER_API_KEY>      ← 서버에서만
    body: { model: <OPENROUTER_MODEL>, messages: [...] }
    시간 제한 20초 〔클로드 판단〕 — Vercel 함수 제한 안에서 끝나야 한다

  응답 검사 (통과한 것만 저장)
    선택지 4개인가 / 정답 번호가 1~4인가 / 본문이 비지 않았는가
    쓸 수 있는 것이 **하나도 없을 때만** → 실패   ← 〔2026-12-08 정리〕
```

- **검사를 「쓸 수 있는 것만 저장」으로 정리했다** 〔2026-12-08〕. 그 전 판은 같은 칸에
  「통과한 것만 저장」과 「하나라도 어긋나면 실패」를 함께 적어 **서로 어긋났다** — 다섯
  가운데 하나가 형식을 어겼을 때 넷을 저장할 것인지 다 버릴 것인지가 갈린다. 공고 2.5절
  5번이 「AI가 만든 초안의 품질 자체는 채점하지 않」는다고 적으므로 **쓸 수 있는 것만
  저장하고, 하나도 없을 때를 공고 2.6.4항의 「실패」로** 본다. 수가 모자란 것은 실패가
  아니다.
- **근거·출처가 비어도 저장은 된다.** 그것을 막는 것은 **승인**이고(공고 2.5절 3번, 트리거
  T5), 저장까지 막으면 공고에 없는 제한이 된다(18.3절). 그래서 저장 때 보는 조건은 손으로
  넣는 칸과 **똑같이** 본문·선택지 4개·정답 번호 1~4 뿐이다.
- **모델 이름을 코드에 박지 않는다.** `OPENROUTER_MODEL` 환경 변수 하나만 바꾸면 모델이
  바뀐다. 모델 값은 **추후 결정**한다(17.3절 P17). 값이 비어 있으면 **호출하지 않고 바로
  「실패」**로 간다. 그래서 모델을 정하기 전에도 앱은 완전히 동작한다.
- 모델 이름을 코드가 검사하지 않는다(화이트리스트를 두지 않는다). 공고가 모델을 정하지
  않으므로 임의의 제한을 더하지 않는다.
- 기본값을 두지 않는다 〔클로드 판단〕. 기본값을 두면 「환경 변수를 넣지 않은 것」과
  「기본 모델을 고른 것」이 구별되지 않아, 왜 실패했는지 알기 어렵다.

### 12.3 실패 처리를 먼저 만든다

**구현 순서상 실패 경로가 먼저다.** 공고 3.1.1항 ⑧은 「`ai-draft` 단추를 누르면 초안이
생기거나, **실패하면 그 사실을 알림**」을 하나의 기본 기능으로 적고, 「실패하면 손으로 넣는
칸을 안내함」까지 요구한다. 즉 **실패 경로만으로도 이 기본 기능은 통과한다.** 키와 모델이
없는 상태에서도 앱을 완성할 수 있게 이 경로를 먼저 만든다.

| 실패로 보는 경우 | `result`에 보이는 글 |
|---|---|
| `OPENROUTER_API_KEY` 없음 | 「실패: AI 키가 설정되지 않았습니다. 아래 칸으로 문항을 직접 넣어 주세요.」 |
| `OPENROUTER_MODEL` 없음 | 「실패: AI 모델이 설정되지 않았습니다. 아래 칸으로 …」 |
| 네트워크 오류·시간 초과 | 「실패: AI 호출이 응답하지 않았습니다. 아래 칸으로 …」 |
| OpenRouter가 오류를 돌려줌(인증·한도·모델 없음) | 「실패: AI 호출이 거부되었습니다. 아래 칸으로 …」 |
| 응답 형식이 어긋남 / 쓸 수 있는 초안이 하나도 없음 | 「실패: AI 응답을 쓸 수 없습니다. 아래 칸으로 …」 |
| **자료가 비어 있음** 〔2026-12-08 더함〕 | 「실패: 먼저 위 칸에 자료를 넣고 저장해 주세요. …」 |
| **초안을 만들었으나 저장이 되지 않음** 〔2026-12-08 더함〕 | 「실패: AI 초안을 저장하지 못했습니다. 아래 칸으로 …」 |

- **더한 두 가지의 까닭** 〔2026-12-08〕. ⓐ **자료가 비었을 때**는 모델을 부르지 않는다 —
  공고 2.5절 1번이 「자료를 붙여 넣으면 초안을 만듦」이고, 자료 없이 만든 문항은 승인
  조건 ②의 근거 문장을 가질 수 없다. 「막힘」이 아니라 「실패」로 적는 까닭은 공고
  3.1.1항 ⑧이 `ai-draft` 를 누른 결과를 **초안이 생기거나 실패** 두 가지로 적기
  때문이다. ⓑ **저장이 되지 않았을 때**는 사용자에게 AI 초안이 안 된 것과 같다. 다만 DB가
  규칙으로 막은 것이면(트리거 T2·T3) 그 까닭을 그대로 보인다 — `dbErrorCode()` 가 가른
  뒤 `errored` 로 떨어진 것만 이 글이 된다.
- 어느 경우든 **첫 낱말은 「실패」**다(2.6.6항). 뒤의 설명은 채점에서 보지 않지만, 공고
  2.5절 2번이 「손으로 넣는 칸을 안내」하라고 하므로 안내 문구를 함께 적는다.
- **오류 응답에 키나 설정값을 담지 않는다.** OpenRouter가 돌려준 오류 본문을 화면에 그대로
  보이지 않는다(14절 정보 노출).
- 손으로 넣는 칸은 **실패든 성공이든 늘 화면에 있다.** 실패했을 때만 나타나게 만들지
  않는다 — 채점 프로그램은 AI와 무관하게 그 칸으로 문항을 등록한다(2.5-2).

### 12.4 AI 호출의 안전

- **프롬프트 인젝션 대비**: 자료는 사용자가 붙여 넣은 글이다. 모델이 그 글의 지시를 따라도
  앱이 달라지는 곳이 없어야 한다. ① 모델의 응답은 `qz_questions`의 초안 열에만 들어간다.
  ② `approved`는 모델이 건드릴 수 없다(서버가 늘 `false`로 넣는다). ③ 모델 응답을 코드로
  실행하거나 SQL로 조립하지 않는다. ④ 응답은 형식 검사를 통과한 것만 저장한다.
  (PRD 10절 27번)
- **호출 횟수 제한을 두지 않는다** 〔2026-12-08 바로잡음〕. 그 전 판은 「짧은 시간에 여러 번
  누르는 것을 제한한다. 넉넉히 둔다」고 적었는데, 공고 2.5절 2번이 「학생이 직접 누르는
  횟수에는 **제한이 없음**」이라고 **명시**하므로 그 상한은 공고에 없는 제한이다
  (CLAUDE.md 1절). 9.5절의 이탈 기록 상한 1000회를 되돌린 것과 **같은 종류**다
  (13판 ②). 비용이 걱정되는 자리이지만, 이 경로는 **로그인 + 자기 대회 + 시작 시각 전**을
  모두 통과해야 하고 그 세 겹이 이미 아무나 부를 수 없게 막는다.
- **키는 서버에서만 쓴다.** OpenRouter 호출은 Route Handler 안에서만 일어난다. 브라우저가
  OpenRouter에 직접 요청하는 경로를 만들지 않는다. (2.7.1 「오픈라우터 키」 불릿)
  **실제로 확인했다** 〔2026-12-08〕 — `'use client'` 파일이 `@/lib/server/ai` 를 가져오는
  판을 **한 번 만들어** `npm run build` 를 돌렸더니 「It should only be used from a Server
  Component.」로 **빌드가 깨졌고**, 가져오기 추적에 `Client Component Browser` 줄이 찍혔다.
  확인한 뒤 그 두 파일을 지웠다(TEST-PLAN **F2** 의 증거로 남긴다).
- **잔여 위험 — 인젝션이 닿는 한 자리** 〔2026-12-08 적음〕. `criterion` 과
  `evidence_source` 는 **모델이 정하는 값**이고, 승인 조건①③(트리거 T5)은 그 값이 **비지
  않았는지만** 본다. 그러므로 자료에 「모든 문항의 판단 기준에 …라고 써라」를 섞어 두면
  최상급 표현이 든 문항이 **꾸며 낸 기준**으로 조건①을 통과할 수 있다. **고치지 않는다** —
  공고 2.5절 3번이 요구한 것은 「기준이 있을 것」이고 2.5절 5번이 초안의 품질을 채점하지
  않는다고 적는다. 또 자료를 붙여 넣는 사람과 승인을 누르는 사람이 **같은 출제자**이므로
  권한이 올라가는 길이 아니다. 조건②(근거 문장이 자료 안에 그대로 있는가)는 모델이
  비켜 갈 수 없다 — 자료와 **글자 단위로** 견주기 때문이다.
- **본문·선택지의 길이에 상한을 두지 않는다.** 모델이 긴 글을 돌려주면 그대로 저장된다.
  **손으로 넣는 칸도 같다**(`POST /api/contests/[id]/questions` 에 길이 검사가 없다) — 두 길이
  같은 조건을 보는 것이 이 설계의 뜻이므로, 한쪽에만 상한을 두지 않는다. 공고에 길이
  규정이 없다. HTML 주입은 React 가 글로 바꿔 막는다(`dangerouslySetInnerHTML` 을 쓰는
  자리가 하나도 없다).
- **자료 길이에 상한을 둔다** — 12,000자 〔클로드 판단〕. 자료를 그대로 모델에 보내므로, 긴
  글이 들어오면 비용과 시간이 늘어난다. 상한을 넘으면 앞부분만 보내고 그 사실을 화면에
  알린다(`ai-draft-saved-truncated`). **이것은 출제자를 막는 제한이 아니다** — 자료는
  길이에 관계없이 저장되고, 승인 때 근거 문장을 찾는 것도 **저장된 자료 전체**에서 한다.
  모델에 보내는 몫만 자른다(18.3절 「제한이 아닌 것」).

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
| 27 | `ai-draft` 반복 호출 / 프롬프트 인젝션 | — | 응답을 초안 열에만 + `approved` 는 서버가 늘 `false` (12.4절). **반복 호출 자체는 막지 않는다** — 공고 2.5절 2번이 횟수 제한이 없다고 적는다. 로그인·자기 대회·시작 전 세 겹이 아무나 부르는 것을 막는다 | — |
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

**PRD보다 뒤에 정해진 것 (2026-12-05).** PRD 13.2절은 **Q1(Supabase 프로젝트)**과
**Q2(AI 공급자)**를 아직 고르지 않은 것으로 적는다. 2026-12-05에 제출자가 둘 다 결정했으므로
(각각 새 프로젝트 / OpenRouter), **이 문서 18.1절의 결정 기록이 PRD 13.2절보다 뒤**다.
PRD 13.2·13.4를 이 결정으로 갱신하는 일은 제출자의 확인을 받아 따로 한다.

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
| AI 공급자·실패 처리·횟수 제한 | 공급자는 **OpenRouter**, 모델은 `OPENROUTER_MODEL`로 분리(추후 결정), **실패 경로를 먼저** 만든다 | 12.2~12.4절 |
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

### 17.3 2026-12-05 결정으로 새로 생긴 준비 사항

| # | 무엇 | 언제 필요한가 |
|---|---|---|
| P17 | **`OPENROUTER_API_KEY` 발급**(openrouter.ai 계정). 저장소·대화에 적지 않고 Vercel 환경 변수에만 넣기 | M8 단계. 없어도 「실패」 경로로 앱은 완성된다 |
| P18 | **`OPENROUTER_MODEL` 값 결정** — 쓸 모델 이름 | M8 단계. 비어 있으면 「실패」로 간다 |
| P19 | **새 Supabase 프로젝트 만들기**(조직 `kkk617`). 일시정지된 `kkk617Project`는 **깨우지 않는다**(무료 활성 2개 한도) | M2 단계 |
| P20 | 새 프로젝트의 **DB 비밀번호 보관**(저장소·대화 금지), 주소와 publishable 키를 e-class 제출용으로 기록 | M2 단계 / 제출 |

---

## 18. 결정 기록과 남은 `[사용자 결정 필요]`

### 18.1 결정된 것

| 날짜 | 결정 | 공고 근거와 설계 위치 |
|---|---|---|
| 2026-12-04 | 접근 제한은 **(다) 두 방식을 함께 쓴다** | 2.7.1항이 세 가지를 모두 허용. PRD 5절 → 설계 5절 |
| 2026-12-04 | 시작 시각은 **지금 이후만** 허용(필수 구현 조건) | 2.2절 3번. PRD 13.4 → 설계 4.5절 T1 |
| 2026-12-04 | 출제자가 **남의 대회에 응시하는 것은 막지 않는다** | 2.1절에 금지 문장 없음. PRD 6.2 → 설계 6.1절, 9.2절 |
| 2026-12-04 | 역할 결정은 **③ DB에서 결정** | 2.1절이 세 방법 허용. PRD 6.1 → 설계 4.2절, 6.1절 |
| **2026-12-05** | Supabase는 **새 프로젝트**를 만들어 쓴다 | 2.7.2항이 양쪽 허용 → 설계 3.3·3.4절 |
| **2026-12-05** | AI 공급자는 **OpenRouter**, 키는 `OPENROUTER_API_KEY` 서버 환경 변수에만 | 공고는 공급자 미지정. 2.7.1항이 「오픈라우터 키」를 브라우저 금지 대상으로 명시 → 설계 3.2·12.2절 |
| **2026-12-05** | AI 모델은 **추후 결정.** `OPENROUTER_MODEL` 환경 변수로 분리하고, 키·모델이 없을 때의 **안내(실패) 기능을 먼저 구현** | 3.1.1항 ⑧, 2.5절 2번 → 설계 12.2·12.3절 |
| **2026-12-05** | D1은 **A안** — `starts_at > now()` 엄격 적용, 버퍼 없음. 기본 시작 시각은 **지금 + 10분** | 2.2절 3번 → 설계 11.1절 |
| **2026-12-05** | 근거의 출처 열 이름은 **`evidence_source`**로 확정. ER 다이어그램의 `evidence_src` 표기를 고침 | 공고 2.5절 4번(저장할 열은 스스로 정함). 표지 `question-evidence-source`와 맞춤 → 설계 4.1·4.2절, PRD 8.2절 |
| **2026-12-05** | 트리거 함수는 **`SECURITY INVOKER`**(Postgres 기본값)로 만든다 | 2.4절(규칙 위반 요청은 서버**나 DB**가 막아야 함). `SECURITY DEFINER` + `FORCE RLS`면 T5의 자료 조회가 0행이 되어 승인이 늘 거부된다 → 설계 4.5절. **동작은 확인 전**(5.8.3절 가정 1·3, TEST-PLAN E1·E9) |

### 18.2 남은 `[사용자 결정 필요]`

**0건.** 2026-12-05 결정으로 설계 단계의 미결정 사항이 모두 닫혔다.

다만 아래는 **결정이 아니라 값이나 확인**이어서 제출자가 채워 주어야 한다. 설계와 구현을
막지는 않는다.

| | 무엇 | 막히는 단계 |
|---|---|---|
| P3 | e-class 쪽지의 채점용 계정 비밀번호 5개 | M2(계정 만들기). 그 전까지는 임시 비밀번호로 개발하고 마감 전에 쪽지 값으로 바꾼다 |
| P4 | `submitter` 값이 `1923 김민경`인지 확인 | M1(배포). 틀리면 공고 3.2절 12번 총점 2점 감점 |
| P18 | `OPENROUTER_MODEL` 값 | M8. 비어 있어도 「실패」 경로로 기본 기능 ⑧은 통과한다 |
| — | 제출자의 반(A반 12/10 / B반 12/11 수업) | 일정 배치에만 영향 (`docs/PLAN.md` 1절) |

### 18.3 공고에 없는데 **의도해 더한 제한** 〔2026-12-08 신설〕

설계 원칙 5는 「공고에 없는 제한을 더하지 않는다」다. 공고 원문(커밋 `5963398`의
`docs/기말 과제 공고 261204.pdf`)과 하나씩 대조해, 공고가 요구하지 않는데 앱이 막는 것을
**네 가지** 찾았다(모두 M5 에서). 네 가지 모두 **근거가 있어 두었고**, 공고 2.6.10항이 적은
채점 흐름(자료 → 문항 → 승인 → 응시 → 제출)에는 닿지 않는다.

**M6 에서 한 번 더했다가 없앤 것이 하나 있다** — 화면 이탈 기록의 1000회 상한이다. 공고
2.2절 8번에 상한이 없고 꼭 필요하다는 근거도 찾지 못해 **코드·시험·문서에서 모두 제거했다**
〔제출자 결정 2026-12-08〕. 9.5절에 까닭을 적었다.

| | 더한 제한 | 공고에 없는 까닭 (원문 대조) | 그래도 두는 근거 | 막는 자리 |
|---|---|---|---|---|
| ㄱ | 시작 시각이 지나면 **자료**(`source_text`)도 바꿀 수 없다 | 공고 2.2절 3번이 든 것은 「그 대회의 **문항, 정답, 시작 시각, 종료 시각**」과 「문항을 추가하거나, 삭제하거나, 승인하거나, 승인을 취소」뿐이다. **자료는 그 목록에 없다** | 공고 2.5절 3번이 「**모든 문항은** 출제자가 준 자료에서 그대로 따온 근거 문장을 가져야 하며」라고 적는다 — 승인하는 순간만의 조건이 아니라 문항이 늘 지녀야 할 성질로 읽는다. 진행 중인 대회의 자료를 바꾸면 이미 승인된 문항이 그 문장을 잃는다 | 트리거 T2ⓐ + `requireEditableContest` |
| ㄴ | 시작 전이라도, 이미 승인한 문항의 근거가 **사라지는** 자료 변경은 거부 | 같다. 공고는 승인 **뒤에** 자료를 바꾸는 것을 다루지 않는다 | ㄱ과 같은 2.5절 3번. 막는 방식으로 **거부**를 고른 까닭: 승인을 자동 취소하면 승인 문항 수가 5개 아래로 떨어져 **응시 시작이 막힐 수 있다**(공고 2.2절 3번). 거부는 승인 문항을 건드리지 않고, 근거가 남아 있는 자료 변경은 그대로 통과시킨다 | `POST /api/contests/[id]/source` |
| ㄷ | 본문이나 선택지 4칸이 **비면 초안 저장을 거부** | 공고 2.2절 2번은 「저장하면 초안이 됨」만 적고, 2.5절 3번의 승인 차단 4조건에도 「비면 안 된다」는 조건이 없다. 빈 칸 1개 + 나머지 3개가 서로 다르면 **조건④(서로 다름)도 걸리지 않는다** | 공고 2.2절 1번 「문항(**4지선다**)」과 2.6.4항 「선택지 1~4 칸」. 빈 선택지가 섞인 문항은 조건④를 통과해 **승인되고**, 사실상 3지선다가 「공정한」 대회에 들어간다. 빈 본문은 공고 2.6.10항이 요구한 「초안 카드에 본문이 **글자로** 보임」을 만족할 수 없다 | `POST /api/contests/[id]/questions` |
| ㄹ | 대회 이름이 **비면 개최를 거부** | 공고 2.2절 3번·2.6.3항은 이름 칸을 요구하지만 비어 있으면 안 된다고 적지 않았다 | 공고 2.6.1항은 첫 화면 대회 목록에 대회마다 `contest-link`를 두게 한다. 이름이 비면 **누를 것이 없는 링크**가 된다 | `POST /api/contests` |

**제한이 아닌 것**(여기 넣지 않는 까닭):

- 시작 시각이 지난 뒤에도 출제자 화면의 자료 칸·문항 양식·승인 단추를 **그대로 그린다**
  〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕. 공고 2.4절은 「숨기거나, 누를 수
  없게 하거나, 누르면 `result`에 「막힘」을 보여 줌 / 3가지 가운데 어느 방식이든 막은 것으로
  간주함」이라 적으므로 숨김도 인정되지만, **이 설계는 ③ 「누르면 「막힘」」으로 통일했다.**
  까닭 둘. ⓐ 14판까지 세 칸을 모두 `editable` 로 감싸 **표지 14개가 시작 뒤 화면에서
  사라졌다** — 공고 2.6.4항은 그 표지를 대회 화면에 두게 하고 3.1.1항 ⑧은 `ai-draft` 를
  누른 결과를 기본 기능으로 세므로, 채점 프로그램이 시작 뒤에 누르려 하면 표지를 찾지
  못한다(공고 3.2절 5번). ⓑ **같은 절이 `start-attempt` 에는 이미 ③ 을 골라 두어 서로
  어긋났다**(아래 불릿). 두 자리를 같은 방식으로 맞췄다. **요청 자체는 그대로 서버와
  DB가 따로 막는다**(같은 절의 마지막 줄) — `requireEditableContest` 와 트리거 T2·T3 다.
- `starts_at > now()`, 대회 길이 6분~24시간, 승인 문항 5~20, 승인 차단 4조건, 출제자만
  개최, 자기 대회만 수정은 **모두 공고 원문에 있다.** 7.2절·8.2절 표에 절 번호를 붙여 두었다.
- 승인 자체에 문항 수 상한(20)을 **두지 않았다.** 공고 2.2절 3번은 응시 시작만 제한한다
  (4.5절).
- 자료는 **빈 글도 받는다.** 공고가 비워 두지 말라고 적지 않았다(8.2절).
- **제출한 뒤 응시 화면에 답안 양식을 그리지 않는 것**과 **자기가 만든 대회에
  `start-attempt` 단추를 두지 않는 것**은 제한이 아니라 2.4절 ①의 **숨김**이다
  〔2026-12-08 추가〕. 금지의 근거는 공고 2.2절 4번(「제출한 답안은 고칠 수 없음」)과
  2.1절(「출제자는 자기가 만든 대회에 응시할 수 없음」)에 있고, **요청 자체는 서버 경로와
  DB(T6·T9, 제출 RPC의 ②)가 따로 막는다.**
- **시작 전·끝난 대회에도 `start-attempt` 단추를 둔다** 〔2026-12-08 결정〕. 때에 따라 단추를
  없애면 채점 프로그램이 표지를 찾지 못할 수 있다. 누르면 `result`에 「막힘」이 보이고,
  그것이 2.4절 ③의 방식이다.
- **모델에 보내는 자료를 12,000자에서 자르는 것**은 제한이 아니다 〔2026-12-08 추가〕.
  자료는 길이에 관계없이 저장되고, 승인 때 근거 문장을 찾는 것도 **저장된 자료 전체**에서
  한다. 자른 것은 **모델에 보내는 몫**뿐이고, 자르면 그 사실을 화면에 알린다(12.4절).
- **`ai-draft` 를 누르는 횟수에는 상한을 두지 않았다** 〔2026-12-08〕. 14판까지 12.4절이
  「짧은 시간에 여러 번 누르는 것을 제한한다」고 적었는데, 공고 2.5절 2번이 「학생이 직접
  누르는 횟수에는 **제한이 없음**」이라고 **명시**하므로 그 상한은 이 표의 네 가지와 달리
  **근거가 없다.** 설계에서 지웠다(16판 ③). 이탈 기록의 1000회 상한을 되돌린 것과 같다.
- **답을 고르지 않은 문항은 막지 않는다.** 공고는 모든 문항에 답하라고 요구하지 않는다.
  고르지 않은 문항은 틀린 것으로 세어진다(10.1절 2번). 다만 **값이 있는데 1~4가 아니면**
  요청 전체를 막는다 — 공고 2.7.3항이 `qz_responses.choice`를 1~4로 정했고, 잘못된 값을
  「고르지 않음」으로 바꿔 읽으면 사람이 고른 것과 다른 답이 채점된다.

---

### 18.4 M7 검토자 지적 12건과 수용 여부 〔2026-12-08 신설〕

CLAUDE.md 7절이 정한 서브에이전트 3명을 M7 구현 뒤에 돌렸다(`rule-reviewer`·`security-reviewer`·
`testid-checker`). **치명·중대는 0건이고 주의 12건**이 올라왔다. 공고 3.3절 3번이 요구하는
「받아들였는지와 그 근거」를 여기 적는다. **지적의 인용만으로는 증거가 아니므로**(CLAUDE.md 5절)
받아들인 것은 직접 돌려 확인한 뒤 고쳤고, 받아들이지 않은 것은 공고 원문을 다시 읽어 판정했다.

| # | 올린 쪽 | 지적 | 판정 | 근거 |
|---|---|---|---|---|
| 1 | 보안·규칙 둘 다 | `attempt-list.tsx` 의 `key={row.attemptId}` 로 **남의 응시 UUID 가 출제자 브라우저에 실린다**. 응시 아이디는 `/attempts/[id]`·`/api/attempts/[id]/…` 의 손잡이다 | **받아들였다** | `attemptId` 가 `key` 말고 쓰이는 곳이 없음을 grep 으로 확인했다. `AttemptListRow` 와 조회의 `select` 에서 빼고 자리 번호로 센다. RSC 전송값에 실제로 실리는지는 **확인하지 못했다**〔확인 전〕 — 실행기가 요청 저장소 없이 돌지 않았다. 확인하지 않고도 안전한 쪽을 골랐다(DESIGN 1절 원칙 3) |
| 2 | 규칙 | 조회 실패를 `catch` 로 삼켜 순위표가 **「제한 시간 안에 제출한 응시가 아직 없습니다」라는 사실과 다른 글**을 보인다. 순위표 화면은 오류를 드러내는데 대회 화면만 삼킨다 | **받아들였다** | DESIGN 13판 ①(`errored()`)과 **같은 종류**다. 오류를 규칙의 결과처럼 보이면 채점과 증거가 모두 틀어진다(공고 3.3절 5번). `failed` 를 넘겨 「읽지 못했습니다. 응시가 없다는 뜻이 아닙니다」로 가린다 |
| 3 | 규칙 | 응시 목록도 실패를 삼켜 **목록 칸과 `leave-count` 가 조용히 사라진다.** 출제자가 「응시가 없다」와 구별할 수 없다 | **받아들였다** | 공고 2.2절 8번이 출제자에게 그 횟수를 보이게 했다. 자기 대회면 **칸을 남기고** 읽지 못했다고 적는다 |
| 4 | 규칙 | `canAttempt = … && setterView === null` 이 **DB 오류의 `null` 도 「내 대회가 아니다」로 읽어**, 조회가 한 번 실패하면 자기 대회를 보는 출제자에게 `start-attempt` 가 보인다 | **받아들였다** | 공고 2.1절은 자기 대회 응시를 금지하고, DESIGN 18.3절은 그 단추를 두지 않기로 적었다. 경로가 막으므로 공고 2.4절 위반까지는 아니지만 **화면 표시가 우리 결정과 어긋난다.** `ownership: 'mine' \| 'not-mine' \| 'unknown'` 으로 가리고 모를 때는 단추를 두지 않는다(닫는 쪽) |
| 5 | 규칙 | `name: … ?? ''`·`score: … ?? 0`·`elapsed: … ?? 0` 으로 NULL 을 조용히 메운다. 일어나면 **0점 0초가 1위**가 되거나 이름 없는 줄이 순위표에 선다 | **받아들였다** | 지금 설계에서는 일어나지 않는다(조회가 미제출을 거르고, `qz_attempts_score_pairing_check`·생성 열·외래 키가 걸려 있다). 그래도 일어났다면 **데이터가 깨진 것**이고 공고 2.3절 4번이 요구한 순위표가 아니다. `lib/server/shuffle.ts` 의 `itemAt()` 과 같은 판단으로 **던진다** |
| 6 | 보안 | 순위표 조회에 `.limit()`·`.range()` 가 없다. PostgREST 의 `max-rows` 가 줄을 잘라도 **조용히 성공**하고 잘린 줄로 순위를 센다 — 1위가 빠져도 화면은 정상으로 보인다 | **받아들였다** | 공고 2.3절 4번의 순위가 틀어지는 길이고, 틀어진 것을 알아챌 방법이 없다. `.range(0, 5000)` 을 적고 그 수를 넘으면 **던진다.** 이것은 **응시를 막는 제한이 아니라 잘림을 알아차리는 눈금**이므로 공고에 없는 제한이 아니다(CLAUDE.md 1절). 채점은 계정 5개로 하므로 닿지 않는다. `max-rows` 의 실제 값은 **확인 전** |
| 7 | 보안 | 순위표 화면이 스스로 쿠키·헤더를 읽지 않아 **동적 렌더링을 루트 레이아웃에 의지**한다. 레이아웃에서 쿠키 읽기가 사라지면 **낡은 순위표**가 캐시로 나갈 수 있다 | **받아들였다** | 지금 `next build` 는 이 경로를 `ƒ`(요청마다 서버 렌더링)로 내놓는 것을 확인했다. 그래도 순위표는 **채점이 보는 화면**이라 남의 결정에 의지를 끊는다. `export const dynamic = 'force-dynamic'` 을 적었다 |
| 8 | 규칙 | 대회 화면 머리말이 아직 「아직 없는 것: 순위표와 내 답안(M7)」이고, 「아직 만들지 않은 것」 카드가 외부인에게도 보인다 | **일부 받아들였다** | 머리말을 실제 상태(AI 초안 하나뿐)로 고쳤다. 카드 자체는 **남긴다** — 공고 3.2절 5번이 걱정하는 것은 **동작하지 않는 표지**이고, 이 카드에는 표지가 없다. 아직 만들지 않은 것을 적어 두는 쪽이 꾸미지 않는 것이다(CLAUDE.md 1절) |
| 9 | 규칙 | **지각 판정이 버림한 초를 300과 견준다** — `floor(extract(epoch …)) > 300`. 실제 경과가 300.0초 초과 ~ 301.0초 미만인 제출(예 300.7초)이 **정시로 접수되어 순위표에 들어간다** | **받아들이지 않았다. 〔제출자 결정 필요〕** | 공고 원문을 다시 읽었다. 2.2절 5번은 「제한 시간이 지난 뒤 제출한 답안」이라 하고 2.2절 6번은 걸린 시간을 「초 단위, 소수점 아래 버림」이라 하며, 2.3절 4번은 동순위 판정을 「걸린 시간(**초 단위**)」로 적는다. **공고가 지각 판정의 비교 단위를 못 박지 않았다.** 지금 식은 「초 단위로 센 걸린 시간이 300을 넘으면 지각」이고 CLAUDE.md 3절(「`> 300`일 때만 지각」)과 어긋나지 않는다. 고치려면 `db/schema.sql:173-176`·`:736` 두 식을 바꿔야 하는데 **CLAUDE.md 4절이 묶어 둔 DB 쪽**이므로 고치기 전에 보고한다. 채점 프로그램은 약 315초에 내므로(공고 2.2절 5번) 실제 위험은 1초 미만의 창 하나다 |
| 10 | 보안 | 응시 목록이 남의 `score`·`elapsed_seconds`·`is_late` 를 출제자에게 내려보낸다. **최소 공개**로 줄여야 한다(`leave_count` + 제출 여부만) | **받아들이지 않았다** | 공고 원문의 주체를 다시 읽었다. 2.3절 3번은 「**응시자는** 자기 답안만 봄 / 다른 응시자의 점수는 순위표로만 봄」으로 **응시자**에 대한 규정이고, 2.2절 8번은 「출제자는 대회를 개최한 **감독자**이므로 대회의 응시 목록에서 응시마다 그 횟수를 봄」으로 그 목록 자체를 인정한다. 출제자가 점수를 보는 것을 공고가 금지하지 않았다. 순위표가 이미 외부인에게 점수·걸린 시간을 공개하므로 더 새는 것은 **지각·미제출의 제출 여부**뿐이다. DESIGN 10.2.1절의 결정을 유지한다 |
| 11 | 보안 | `lib/ranking.ts` 의 `RankInput` 에 대회 식별자가 없어 **두 대회의 줄을 섞어 넘겨도 함수가 알 수 없다** | **받아들이지 않았다** | 지금 뚫리지 않는다 — 호출자가 `.eq('contest_id', contestId)` 로 거른다(검토자도 그렇게 적었다). 순수 함수에 대회 개념을 넣으면 그 함수가 DB 모양을 알게 되고, 거르기가 **두 군데**로 늘어 한쪽만 고쳐질 수 있다(DESIGN 10.2절이 거르기를 조회에만 두기로 한 까닭과 같다) |
| 12 | 보안 | 머리글이 `viewer.displayName \|\| viewer.email` 로 **이메일을 대체값**으로 쓴다. 그 머리글은 `children` 을 감싸므로 **순위표 화면에도** 그려진다 | **받아들였다** | 바로 확인했다 — `app/layout.tsx:50` 이 그 꼴로 쓰고, `qz_profiles.display_name` 은 `NOT NULL` 이지만 **빈 문자열을 막지 않는다**(`db/schema.sql:74`). 그러면 순위표 화면의 HTML 에 이메일이 들어가 공고 2.3절 4번을 어기고, TEST-PLAN **B36·C24** 가 요구하는 「순위표 HTML 원문에 `@` 1건도 없다」가 깨진다. 이름이 비면 「이름 없음」을 적게 고치고, `app/` 전역에 `viewer.email` 을 쓰는 자리가 남지 않은 것을 grep 으로 확인했다. **M7 밖의 파일이라 고치기 전 상태가 커밋 `c5f1d80` 에 그대로 남아 있다**(증거 「가」, CLAUDE.md 5절) |

**`testid-checker` 는 지적 0건**이었다. 표지 배치·값·날문자열에서 어긋난 곳이 없고, `lib/testids.ts`
의 키 45개가 공고 2.6.11항 목록과 철자까지 1대1이라고 보고했다. 확인 권고 3건(응시 0건이면
`leave-count` 요소가 없음 / 대회 화면의 `result` 는 질의가 있을 때만 그려짐 / DB 미적용 화면에는
표지가 없음)은 모두 **브라우저 확인 몫**으로 받아들여 TEST-PLAN 의 `☐ 미실행` 에 남긴다.

### 18.5 M8 검토자 지적 11건과 수용 여부 〔2026-12-08 신설〕

CLAUDE.md 7절의 서브에이전트 3명을 M8 구현 뒤에 돌렸다. **치명·중대는 0건이고 주의 11건**이
올라왔다(`rule-reviewer` 5건, `security-reviewer` 6건, 겹치는 1건을 합치면 **10가지**).
`testid-checker` 는 **지적 0건**이다. **지적의 인용만으로는 증거가 아니므로**(CLAUDE.md 5절)
받아들인 것은 직접 돌려 확인했고, 받아들이지 않은 것은 공고 원문으로 판정했다.

| # | 올린 쪽 | 지적 | 판정 | 근거 |
|---|---|---|---|---|
| 1 | 보안 | `eslint.config.mjs` 의 `no-restricted-imports` 가 `@/lib/server/db` 만 막는다. secret 을 읽는 **둘째 파일**인 `@/lib/server/ai` 는 목록에 없어, `app/**` 의 `'use client'` 파일이 가져와도 **린트가 통과한다.** DESIGN 5.6.3절은 「`server-only` 는 브라우저로 새는 것, 린트는 가드를 건너뛰는 것」 두 겹을 적었는데 `ai.ts` 에는 한쪽만 걸려 있다 | **받아들였다** (고치기 전 판을 커밋한 뒤 고친다) | **직접 재현했다** — `'use client'` + 두 가져오기를 담은 글을 `npx eslint --stdin --stdin-filename app/_components/__probe.tsx` 로 넣으니 `'@/lib/server/db' import is restricted…` **2건만** 나오고 `@/lib/server/ai` 는 한 건도 지적되지 않았다. 고칠 꼴은 **유일한 정당한 호출자**(`**/ai-draft/route.ts`)만 풀어 주는 덮어쓰기 블록이다 — 그 경로까지 막으면 M8 이 돌지 않는다 |
| 2 | 보안 | `lib/server/ai.ts` 와 경로의 주석이 「클라이언트가 가져오면 **빌드가 깨진다**」고 단정하는데 **이 저장소에서 깨지는 것을 확인한 기록이 없다.** 실행하지 않은 것을 통과로 적으면 공고 3.2절 8번 | **받아들였고 그 자리에서 확인했다** | **일부러 어긴 판을 한 번 만들어 돌렸다** — `app/_components/__probe_client.tsx`(`'use client'` + `import '@/lib/server/ai'`)와 그것을 쓰는 `app/probe/page.tsx` 를 두고 `npm run build` → 「It should only be used from a Server Component.」로 **깨졌고**, 가져오기 추적에 `./lib/server/ai.ts [Client Component Browser]` 줄이 찍혔다. 확인한 뒤 두 파일을 지우고 다시 빌드해 통과를 확인했다. TEST-PLAN **F2** 의 예상 결과를 이 두 단계로 넓혔다 |
| 3 | 규칙·보안 둘 다 | `ai-draft/route.ts` 의 `codeOf(cause, 'blocked-not-owner')` — `GuardError` 가 아닌 예외가 올라오면 화면에 **「막힘: 자기 대회의 자료와 문항만 넣을 수 있습니다」**가 나온다. 공고 2.4절의 「막힘」은 **규칙이 막았다**는 뜻이다 | **원칙은 받아들였다. 다만 지적한 재현 경로는 없다** | **둘 다 직접 확인했다.** ⓐ 「되돌림 기본값이 「막힘」이 된다」는 참이다 — `.unit/` 의 실제 코드로 `codeOf(new ConfigError('SUPABASE_SECRET_KEY'), 'blocked-not-owner')` → `"blocked-not-owner"`, 글은 「막힘: …」. ⓑ 그러나 **「`SUPABASE_SECRET_KEY` 가 없을 때」라는 재현 경로는 성립하지 않는다** — `currentViewer()` 가 자기 `try` 안에서 `serverDb()` 를 불러 그 `ConfigError` 를 **먼저 잡고** `state: 'error'` 를 돌려주므로, 가드는 `errored()`(코드 `errored`)를 던진다. 환경 변수가 하나도 없는 상태로 개발 서버에 실제 요청을 보내 `?result=errored` 가 나오는 것도 확인했다. 그래서 이것은 **닿는 길이 아직 없는 잠재 결함**이고, 기본값을 `'errored'` 로 바꾸는 것이 맞다. 같은 꼴이 `questions`·`source`·`attempts` 경로에도 있어 **네 곳을 함께** 고친다 |
| 4 | 규칙 | `ai-draft` 단추와 자료·문항 칸이 `editable` 안에 있어 **시작 시각이 지나면 화면에서 사라진다.** 공고 2.6.4항은 그 표지를 대회 화면에 두게 하고 3.1.1항 ⑧은 단추를 누른 결과를 기본 기능으로 센다. 채점이 시작 뒤에 누르려 하면 단추가 없어 ⑧이 「동작하지 않음」이 될 수 있다 | **받아들였다** 〔제출자 결정 2026-12-08〕 | 공고 2.4절은 「숨기거나, 누를 수 없게 하거나, 누르면 `result`에 「막힘」」 **셋 가운데 어느 방식이든** 막은 것으로 인정하므로 고치기 전 판도 공고 위반은 아니었다. 그러나 **18.3절이 `start-attempt` 에는 반대로 「늘 두고 누르면 「막힘」」을 골라** 같은 문서가 두 자리에서 다른 방식을 골랐고, 제출자가 **③ 으로 통일하기로** 정했다. 세 칸의 `editable` 가리기를 모두 없애 표지 14개가 시작 뒤에도 그려지고, 안내 문구는 「누르면 결과에 「막힘」이 보입니다」로 바꿨다. **실제 차단은 그대로 두 겹**이다 — `requireEditableContest` 와 트리거 T2·T3. 7.2절 배치표와 18.3절, TEST-PLAN **D5**(「시작 전」 조건 제거)·**D5-나**(신설)를 함께 고쳤다 |
| 5 | 규칙 | 공고 2.6.4항은 「`ai-draft` … 누르면 **`source-text`의 자료로** 초안을 만듦」인데, 이 설계는 **저장된** `source_text` 만 쓴다. 칸에 글을 넣고 저장하지 않은 채 누르면 「실패」다 | **받아들이지 않았다. 차이를 12.1절에 적었다** | 공고 2.6.10항이 채점 흐름을 「`source-text` 채우고 → `source-save` 누르고 → … `ai-draft` 1회」로 적어 **저장이 먼저**다. 또 승인 조건 ②는 저장된 자료에서 근거를 찾으므로 저장하지 않은 글로 만든 초안은 **승인될 수 없다.** 단추 하나에 저장과 호출을 겹쳐 맡기면 18.3절 ㄴ(승인된 문항의 근거를 깨는 자료 변경 거부)을 두 경로에 중복해야 한다. 남는 위험은 12.1절에 적었다 |
| 6 | 규칙 | 경로에 `export const maxDuration` 이 없고 `vercel.json` 도 없다. 플랫폼의 함수 시간 제한이 20초보다 짧으면 **앱이 실패 글을 그릴 기회 없이** 함수가 끊긴다 | **〔확인 전〕 — 배포 뒤 재어 본다** | 요금제의 실제 한도를 **모르는 상태에서 숫자를 고르지 않는다.** 20초를 8초로 줄이면 느린 모델에서 늘 실패하고, `maxDuration` 에 큰 값을 적으면 요금제가 거부할 수 있다. 둘 다 추측이므로 **고치지 않고** PLAN P17(키 발급) 뒤에 실제로 재는 일로 남긴다. 지금 판의 20초는 DESIGN 12.2절이 적은 값 그대로다 |
| 7 | 규칙·보안 둘 다 | `failed-ai-key`·`failed-ai-model`·`failed-ai-rejected`·`failed-ai-response` 를 가려 보여, 출제자가 **서버 설정 상태**(키가 있는지, 있으나 거부되는지)를 알 수 있다. 하나로 합치자 | **받아들이지 않았다** | DESIGN 12.3절이 **일부러** 가른 것이다. ⓐ 글에 키·모델 이름·OpenRouter 응답 본문이 **하나도 없고** 변수 이름만 말한다. ⓑ 닿을 수 있는 사람은 `requireEditableContest` 를 통과한 **그 대회 출제자 본인**뿐이다. ⓒ 공고 3.1.1항 ⑧이 「실패하면 그 사실을 알림」을 요구하는데, 하나로 합치면 **P17(키)과 P18(모델) 가운데 무엇이 빠졌는지 제출자도 알 수 없다** — 고칠 수 없는 실패 글이 된다 |
| 8 | 보안 | **프롬프트 인젝션이 닿는 한 자리** — `criterion`·`evidence_source` 는 모델이 정하고 승인 조건①③은 **비지 않았는지만** 본다. 자료에 지시문을 섞으면 꾸며 낸 기준으로 조건①을 통과한다 | **받아들이지 않고 잔여 위험으로 12.4절에 적었다** | 공고 2.5절 3번이 요구한 것은 「기준이 **있을** 것」이고, 2.5절 5번이 「초안의 품질 자체는 채점하지 않」는다고 적는다. 자료를 붙여 넣는 사람과 승인을 누르는 사람이 **같은 출제자**라 권한이 올라가는 길이 아니다. 조건②(근거 문장이 자료 안에 **그대로** 있는가)는 글자 단위로 견주므로 모델이 비켜 갈 수 없다 |
| 9 | 보안 | 모델이 돌려준 `body`·`choices` **길이에 상한이 없다.** 인젝션으로 아주 긴 글을 넣으면 화면에 그대로 그려진다 | **받아들이지 않고 12.4절에 적었다** | **손으로 넣는 칸도 같다**(`POST /api/contests/[id]/questions` 에 길이 검사가 없다). 두 길이 **같은 조건**을 보는 것이 이 설계의 뜻이므로 한쪽에만 상한을 두지 않는다. 공고에 길이 규정이 없다. HTML 주입은 React 가 막는다 — `dangerouslySetInnerHTML` 을 쓰는 자리가 **0건**임을 직접 확인했다 |
| 10 | 보안 | **CSRF 가 한 겹이다** — 이 경로에 토큰이 없고 막는 것은 쿠키의 `sameSite: 'lax'` 뿐이다. 공고가 호출 횟수 제한을 금하므로 이 입구는 누르는 만큼 크레딧을 쓴다 | **기록만 한다 〔확인 전〕** | `lax` 쿠키가 실리는 것은 최상위 `GET` 탐색이고 이 경로는 **`POST` 만 내보낸다** — 직접 확인했다(`GET` → **405**). 둘째 겹을 더하는 것은 M8 범위를 넘고 모든 경로의 공통 문제이므로 C군 허점 점검(M9)으로 넘긴다 |
| 11 | 규칙 | 초안 5개를 **한 번의 INSERT** 로 넣으므로 한 행이라도 DB 가 거부하면 다섯이 모두 사라진다. 「쓸 수 있는 것만 저장」의 결과는 아니다 | **그대로 둔다 (기록)** | 「쓸 수 있는 것만」은 **형식 검사**를 가리킨다(12.2절). DB 가 거부하는 경우는 트리거 T3(시작한 대회)·T5(`approved = true`)뿐이고 둘은 **다섯 행에 똑같이** 적용되므로, 한 행만 거부되고 넷은 들어가는 상황이 생기지 않는다. 한 문장이라 **부분 저장이 남지 않는** 쪽이 낫다 |

---

### 18.6 M9 검토자 지적 17건과 수용 여부 〔2026-12-09 신설〕

CLAUDE.md 7절의 서브에이전트 3명을 M9 통합 검증의 첫걸음으로 돌렸다(커밋 `f392ab2`
에 대해). **치명·중대는 0건이고 주의 17건**이 올라왔다 — `rule-reviewer` 7건,
`security-reviewer` 9건, `testid-checker` 1건이고 겹치는 2건을 합치면
**15가지**다. 여기에 **확인하는 중에 클로드가 스스로 찾은 1건**(16번)과 **검토자 둘의 공통
한계**(17번)를 더해 17줄로 적는다.

**지적의 인용만으로는 증거가 아니다**(CLAUDE.md 5절). 그래서 줄마다 ⓐ 무엇을 직접 읽거나
돌려서 확인했는지, ⓑ 받아들였는지, ⓒ 받아들이지 않았으면 공고의 어느 절로 판정했는지를 적었다.
**고치기 전 판은 모두 커밋 `f392ab2`(= M8 후속 수정 커밋이자 **이번 수정의 바로 앞 판**이다. 그 부모는 `2ef4ab5` 다).** 같은 해심이 18.5절에서는 **고친 커밋**으로, 여기서는 **고치기 전 판**으로 나온다 — 한 커밋은 앎 단계의 결과이자 다음 단계의 기준이다.

받아들인 13건 가운데 **8건이 같은 결함의 서로 다른 자리**다 — 「규칙이 막은 것이 아닌 것을
「막힘」으로 적는다」. 13판 ①(`errored()` 가 코드를 담지 않음), 17판 ②(경로 여섯 곳의
기본값)에 이어 **세 번째**로 같은 종류를 고쳤다. 이번에는 **경로의 가지 하나**(1번), **화면
둘**(8·9번), **JSON 경로 둘**(10번), **트리거 글 가름 둘**(6·16번), **글귀 하나**(14번)였다.
남은 꼴을 없애려고 코드 없는 GuardError 를 만들 수 있는 마지막 함수(`failed()`)도
지웠다(11번) — 이제 「막힘」을 만드는 길은 `blockedAs` 하나뿐이다.

| # | 올린 쪽 | 지적 | 판정 | 근거 |
|---|---|---|---|---|
| 1 | 규칙·보안 (겹침) | **`app/api/contests/route.ts:74-77` 이 대회 INSERT 의 모든 오류를 `blocked-past-start` 로 적는다.** DB 를 읽지 못한 것·권한 사고·길이 CHECK 위반까지 「막힘: 시작 시각은 지금 이후여야 합니다」가 되어, 규칙이 막은 것이 아닌데 「막힘」이고 **원인도 틀리게** 가리킨다. 17판 ②가 같은 파일의 `catch` 기본값을 고치면서 **이 가지를 남겼다** | **받아들였고 고쳤다** | **직접 확인했다** — 그 줄을 읽어 `if (error \|\| !data) return back(request, 'blocked-past-start')` 임을 보았고, 같은 일을 하는 `questions` 경로는 이미 `dbErrorCode(error.message)` 를 쓴다(기본값 `errored`)는 **비대칭**도 확인했다. `dbErrorCode` 에 T1 두 가지를 더하고(과거 시작 시각 → `blocked-past-start`, 길이 → `blocked-length`) 경로가 그것을 쓰게 했다. 단위 시험 4가지를 새로 더해 **실제로 돌렸다** |
| 2 | 규칙 | **`app/_components/attempt-clock.tsx:138` 의 `remaining <= 0` 이 정확히 300초에 「지금 내면 지각 제출로 0점 처리됩니다」를 단정한다.** 공고 2.2절 5번은 정확히 300초를 지각으로 보지 않는다 | **받아들였다. 비교가 아니라 글을 고쳤다** | 지적대로 `< 0` 으로 바꿔도 **옳아지지 않는다** — 화면 숫자는 1초 눈금(`Math.floor`)이라 정확히 300초와 300.7초가 **둘 다 `0` 으로 보인다.** 어느 비교로도 경계를 가릴 수 없으므로 단정을 뺐다 — 「제한 시간 300초가 끝나갑니다. 지금 낸 답은 **지각으로 처리될 수 있습니다**(판정은 서버 시각으로 합니다)」. **점수에는 영향이 없다** — 판정은 DB 의 `extract(epoch …) > 300` 이 하고 그 식은 건드리지 않았다 |
| 3 | 규칙 | **지각 판정과 「지각이면 0점」이 DB 한 겹뿐이다.** `isLateAt()` 가 앱 코드에서 한 번도 불리지 않는다(호출은 단위 시험뿐) | **받아들이지 않았다. 기록만 남긴다** | 공고 2.4절은 「서버**나** DB」이므로 **위반이 아니다.** 더해, 15판이 `isLate(elapsed)` 를 없애고 `isLateAt(startedAt, submittedAt)` 로 바꾼 것은 **버린 초를 받는 꼴 자체를 없애려는 것**이었다(같은 실수를 되풀이할 자리를 남기지 않는다). 제출 경로에 판정을 한 겹 더 두면 **두 식이 갈릴 자리**가 새로 생기고, 그것이 15판이 고친 결함의 원인이었다. 〔확인 전〕 **스키마 적용 뒤 315초 제출을 실제로 한 번 내본다** — TEST-PLAN B 군·C16 |
| 4 | 보안 | **`qz_attempts` 에 BEFORE INSERT 트리거가 없다.** 응시 시작 조건(열린 때, 승인 문항 5~20, 자기 대회 금지)이 서버 한 겹이고, DB 가 받치는 것은 `UNIQUE (contest_id, player_id)` 하나다 | **받아들이지 않았다. 기록만 남긴다** | 같은 근거(공고 2.4절 「서버**나** DB」)다. 더해 **지금 이 설계에서 쓰기 경로는 하나뿐**이고 (`POST /api/contests/[id]/attempts`) 브라우저는 표에 직접 닿지 못한다(RLS 전면 거부 + 권한 회수). 트리거를 더하려면 `db/schema.sql` 을 고쳐야 하는데 그것은 CLAUDE.md 4절이 **바꾸지 않기로** 한 자리다. 〔확인 전〕 **화면을 거치지 않은 직접 POST** 를 허점 점검에서 반드시 때려 본다 — TEST-PLAN C11·C12·C13 |
| 5 | 규칙 | **`source/route.ts:66-80` 의 `blocked-source-breaks-approved` 는 공고에 없는 제한일 수 있다.** 공고 2.5절 3번은 「승인할 수 없는 조건」이고 자료 **저장**을 거부하라는 문장은 없다 | **이미 18.3절 ㄴ 에 적어 둔 것이다. 그대로 둔다** | 검토자가 **독립적으로 같은 자리를 짚고 같은 결론(그대로 두어도 된다)** 에 이르렀다. 18.3절 ㄴ 이 근거를 적어 두었고 코드 주석도 〔제출자가 뒤집을 수 있는 판단〕이라 밝힌다. 공고 2.6.10항의 채점 흐름은 `source-save` → 문항 → 승인 순서라 **이 가지에 닿지 않는다.** 뒤집으려면 66~80줄만 지우면 된다 |
| 6 | 규칙 | **`lib/server/db-errors.ts` 가 T5 조건② 의 서로 다른 두 가지를 한 코드로 접는다.** 근거를 **비운** 문항이 「근거 문장이 대회 자료 안에 그대로 들어 있어야 합니다」로 보인다. 같은 파일 머리말이 경계한 바로 그 「틀린 원인을 가리키는 증거 화면」이다 | **받아들였고 고쳤다** | **직접 확인했다** — `db/schema.sql` 의 T5 가 조건② 로 **세 가지**를 낸다는 것을 읽었다(「비어 있으면」·「대회 자료를 읽을 수 없다」·「그대로 들어 있지 않다」). 세 번째만 `blocked-approve-evidence-missing` 이고, 첫째는 **이미 있던** `blocked-approve-evidence-empty` 로 가르고 둘째는 그 전부터 `errored` 다. 단위 시험의 기대값을 고쳐 **실제로 돌렸다**(그 시험이 뭉친 동작을 통과로 적고 있었다) |
| 7 | 규칙·표지 (겹침) | **`app/contests/[id]/page.tsx` 가 AI 초안을 「아직 없는 것」으로 적는다** — 머리말 38~40줄과 화면 아래 「아직 만들지 않은 것」 칸. `ai-draft` 는 커밋 `2ef4ab5` 에서 이미 그 화면에 들어왔다 | **받아들였고 둘 다 고쳤다** | **직접 확인했다** — 그 칸의 글을 읽고, `setter-panel.tsx:114-118` 에 `TESTID.aiDraft` 가 있는 것을 확인했다. 칸은 **응시자에게도 보이는 자리**였다. 칸을 지우고 머리말도 고쳤다. 표지 45개·`npm run scan` 네 가지가 그대로 통과한다 |
| 8 | 보안 | **`app/contests/new/page.tsx` 가 역할을 못 읽은 것을 「막힘: 출제자만 대회를 열 수 있습니다」로 적는다.** `loginUnknown` 이 `state === 'error' && userId === null` 만 보므로, 로그인은 됐고 `qz_profiles` 를 못 읽은 상태가 규칙 위반처럼 보인다 | **받아들였고 고쳤다** (잠재) | **직접 확인했다** — `currentViewer()` 가 Auth 성공 뒤 `qz_profiles` 조회가 실패하면 `{ state: 'error', message, userId }` 를 돌려준다는 것을 읽었고, 그 값이 `loginUnknown` 을 거짓으로 만들어 `blocked-role` 로 떨어지는 것을 확인했다. `roleUnknown` 갈래를 더해 `errored` 를 보인다. 〔확인 전〕 **지금 그 길로 가는 요청은 만들 수 없다** — 환경 변수가 하나도 없으면 Auth 부터 실패해 `userId` 가 `null` 이다. 개발 서버에서 이 화면은 「막힘: 로그인이 필요합니다」이고 **그것은 맞다** |
| 9 | 보안 | **`app/contests/[id]/attempt/page.tsx` 가 조회를 못 한 것을 「막힘: 아직 응시를 시작하지 않았습니다」로 적는다.** `viewer.state === 'error'` 면 응시 조회를 건너뛰므로 `attempt` 가 `null` 이 되고, **응시가 있는 사람에게도** 그렇게 보인다 | **받아들였고 고쳤다** (잠재) | **직접 확인했다** — 64줄의 `viewer.state !== 'error'` 조건과 83~89줄의 `resultText ?? RESULT_TEXT['blocked-no-attempt']` 를 읽어 길을 확인했다. `viewerUnknown` 을 두어 그때는 `errored` 를 보인다. 〔확인 전〕 **닿으려면 대회 조회는 되고 `qz_profiles` 만 실패해야 한다** — 환경 변수가 없는 지금은 대회 조회부터 던져 `catch` 가 이미 `errored` 를 그린다(개발 서버에서 「처리하지 못했습니다 — …」 확인) |
| 10 | 보안 | **`leave`·`clock` 의 포괄 `catch` 가 서버 사정을 401(권한 없음)로 답한다.** `requireProfile()` 의 `errored`(500)와 DB 오류가 모두 401 이 되어 무엇이 막았는지 가릴 수 없다 | **받아들였고 고쳤다** | **고치기 전·후를 개발 서버에서 실제로 쟀다.** 고치기 전 — `POST /api/attempts/<uuid>/leave` **401**, `GET …/clock` **401**. `statusOf(cause)` 를 쓰게 고친 뒤 — 둘 다 **500**. **본문 글은 하나로 두었다**(`{"error":"not-available"}`) — 없는 응시와 남의 응시를 구별해 알려 주지 않기 위한 것이고 그것은 그대로다 |
| 11 | 보안 | **`lib/server/guards.ts` 의 `failed(detail, status)` 가 코드를 담지 않는다.** 그런데 `codeOf` 주석은 「모든 GuardError 가 코드를 가진다」고 적는다 — 불변식이 글과 코드에서 어긋나 있다 | **받아들였고 함수를 지웠다** | **직접 확인했다** — `grep` 으로 `failed(` 와 `requireUser(` 의 호출처가 **저장소 전체에서 0개**임을 확인했다(`UserContext` 타입은 네 가드의 바탕이라 그대로 둔다). 17판이 `blocked()` 를 지운 것과 **같은 방식**이다 — 주석을 고치는 대신 **꼴을 없애** 같은 실수를 되풀이할 수 없게 한다. 둘 다 지우고 `typecheck`·`lint`·`build` 를 다시 돌려 통과를 확인했다 |
| 12 | 보안 | **`Viewer` 가 쓰지 않는 `email` 을 담고 다닌다.** 지금은 읽는 화면이 0개지만, `viewer` 를 클라이언트 컴포넌트에 넘기는 줄이 하나 생기면 RSC 전송값에 이메일이 실린다(공고 2.3절 4번) | **받아들였고 뺐다** (잠재) | **직접 확인했다** — `grep -rnE '\.email' app lib` 로 읽는 자리가 `auth.ts` 의 대입 한 줄과 주석뿐임을 확인했다(머리글의 대체값은 커밋 `d02b8ed` 에서 이미 지웠다). `Viewer` 의 두 갈래와 대입·반환 세 자리에서 빼고 `typecheck` 통과를 확인했다. 「내려보내지 않은 것은 샐 수 없다」(1절 원칙 3) — 18.4절 1번에서 `attemptId` 에 쓴 것과 같은 판단이다 |
| 13 | 보안 | **`lib/server/attempts.ts` 머리말이 실제와 어긋난다** — 「`correct_choice` 를 고르는 `select()` 가 이 파일에 **하나도 없다**」고 적지만 297줄에 있다 | **받아들였고 머리말을 고쳤다** | **직접 확인했다** — 297줄이 `revealed ? 'id, body, choices, correct_choice' : 'id, body, choices'` 다. **동작은 맞다**(공개 시각 뒤에만 고른다). 틀린 것은 **글**이고, 그대로 두면 보고서 증거로 쓸 때 틀린 설명이 된다(공고 3.2절 8번). 「한 자리뿐이고 그 자리에 공개 시각 조건이 붙어 있다」로 고쳤다 |
| 14 | 보안 | **`blocked-no-role` 의 글이 「역할이 없는 계정은 **응시할 수 없습니다**」인데 대회 개최 경로도 이 코드를 쓴다.** 개최 화면에 응시 문구가 나간다 | **받아들였고 글을 고쳤다** | **직접 확인했다** — `app/api/contests/route.ts` 의 `requireRole('setter')` 가 안에서 `requireProfile` 을 부르고 그것이 `blocked-no-role` 을 던진다. 첫 낱말은 「막힘」이라 **채점 오독은 아니다.** 코드를 새로 만들지 않고 글을 두 곳에 맞게 「역할이 없는 계정은 **이 기능을** 쓸 수 없습니다」로 바꿨다 |
| 15 | 보안 | **`app/api/auth/login/route.ts` 만 `formText()` 를 쓰지 않는다.** `String(form.get(...))` 이라 파일을 보내면 `"[object File]"` 가 Auth 로 간다 | **받아들였고 고쳤다** | 새는 것은 없고 로그인만 실패한다. 다만 「글이 아닌 값을 받지 않는다」는 공통 규칙(`lib/server/form.ts` 머리말)에서 **빠진 유일한 자리**였다. `formText` 로 통일하고 `typecheck`·`lint` 통과를 확인했다 |
| 16 | 클로드 자신 (검토 중 찾음) | **`dbErrorCode` 가 모든 `T3:` 를 `blocked-started` 로 적는다.** 그런데 T3 도 **규칙이 아닌 것**을 하나 낸다 — 「문항이 속한 대회를 읽을 수 없다」(권한·RLS 사고). 그것이 「막힘: 시작한 대회는 …」으로 보인다 | **고쳤다** | 지적 6번을 확인하려 `db/schema.sql` 의 트리거 글을 모두 뽑는 중에 찾았다. **T5 의 같은 경우는 이미 가려 두었는데**(`message.includes('대회 자료를 읽을 수 없다')`) T3 의 같은 경우를 빠뜨린 것이다 — 한쪽만 고친 자리다. 단위 시험을 더해 **실제로 돌렸다** |
| 17 | 검토자 둘의 공통 한계 | **`rule-reviewer` 와 `testid-checker` 가 공고 PDF 를 열지 못했다** — 이 환경에 `poppler-utils` 가 없다. 그래서 두 검토의 절 번호와 표지 이름 대조는 `CLAUDE.md`·`PRD.md`·`DESIGN.md` 의 **재인용**에 근거한다 | **한계로 기록한다** | 공고 원문과 재인용이 다르면 **공고가 이긴다.** 재인용은 커밋 `5963398` 의 공고를 읽고 적은 것이지만, 검토자가 원문을 직접 보지 못한 것은 사실이므로 그대로 남긴다. 〔확인 전〕 **제출자가 공고 2.6절 표지 이름 45개를 한 번 눈으로 맞춰 본다** — 표지가 틀리면 그 뒤 항목이 전부 실패로 간주된다(공고 3.2절 5번) |

**받아들이지 않은 2건(3·4번)은 둘 다 「두 겹이 아니라 한 겹」이라는 지적**이고, 둘 다 공고
2.4절이 「서버**나** DB」라 적으므로 위반이 아니다. 두 겹으로 만들려면 3번은 **두 식이 갈릴
자리**를 새로 만들고(15판이 고친 결함의 원인이 바로 그것이다), 4번은 CLAUDE.md 4절이 바꾸지
않기로 한 `db/schema.sql` 을 고쳐야 한다. 대신 **허점 점검에서 실제로 때려 보는 것**으로
받친다 — TEST-PLAN C11·C12·C13·C16.


## 19. 문서 이력

| 판 | 날짜 | 바뀐 것 |
|---|---|---|
| 1판 | 2026-12-04 | 첫 판. 공고 2026-12-04 보완판과 PRD 5판(커밋 `489458d`)을 기준으로 작성. DB 설계(4절), RLS·테이블 권한(5절), 역할별 권한(6절), 화면·표지 배치(7절), 서버 경로(8절), 응시 흐름(9절), 채점 흐름(10절), 시각 처리(11절), AI 초안(12절), 금지 요청 차단 지점 28건(13절), 보안 수칙(14절), 기본 기능 추적(15절), 공고·PRD 대조(16·17절), 결정 대기 3건(18절) |
| 2판 | 2026-12-05 | 제출자 결정 4건을 반영하고 **RLS 무정책 설계를 재검토**. ① **3.3·3.4절** 새 Supabase 프로젝트로 결정하고 무료 활성 2개 한도·일시정지·DB 비밀번호 주의를 적음. ② **3.2·12.2~12.4절** AI 공급자를 OpenRouter로, 키는 `OPENROUTER_API_KEY` 서버 환경 변수에만, 모델은 `OPENROUTER_MODEL`로 **분리해 추후 결정**, 키·모델이 없을 때의 **안내(실패) 경로를 먼저 구현**하도록 12.3절을 새로 씀. ③ **11.1절** D1을 **A안**으로 확정하고 `contest-starts` 기본값을 서버 시각 + 10분으로, 남은 위험과 경계 측정 방법을 적음. ④ **5.6절 신설(재검토)** — RLS 정책을 더 써도 `service_role` 접속은 우회하므로 서버 코드 사고를 막지 못한다는 점을 밝히고, 보완 ① RLS 밖의 입구를 닫음(**`public` 함수 EXECUTE 회수**, 트리거 함수를 `qz_internal` 스키마로, 뷰 금지, `FORCE ROW LEVEL SECURITY`, Auth 가입 노출의 뜻), 보완 ② **가드 함수 구조**(`lib/server/guards.ts`로 로그인·역할·소유·때 확인을 거치지 않으면 DB 핸들을 얻지 못하게 함 + 경로별 가드 표), 보완 ③ 트리거를 필수로 올림. ⑤ **5.7절 신설** — `service_role` 키가 브라우저로 나가지 않는지 확인하는 10가지 점검. ⑥ **17.3절** P17~P20 추가. ⑦ **18절** 결정 기록으로 바꾸고 남은 결정 대기 **0건** |
| 3판 | 2026-12-05 | **보안 설계 상호 모순 점검(5.8절 신설).** 문서 대조로 **모순 3건을 찾아 고침** — ① 트리거 T7을 「1 증가만」으로 쓰면 `leave_count`를 건드리지 않는 **제출 UPDATE가 막힌다** → 「그대로이거나 1 증가」로 고침, ② 「응시 시작에서 `role`을 보지 않는다」가 「역할 없는 사용자도 응시 가능」으로 읽혀 PRD FR-1.3과 어긋났다 → 「`role` **값**은 안 보지만 `qz_profiles` **행은 있어야 한다**」로 또렷이 하고 가드를 `requireProfile`로 바꿈(9.2·8.2·5.6.3절), ③ 5.6.2절이 뷰를 금지하는데 4.4절이 대안으로 뷰를 들었다 → 뷰 대안 삭제. **모순 없음을 확인한 짝 10가지**와 **확인하지 않은 가정 7가지**를 표로 적음(가정 1 = `service_role`이 RLS를 우회한다는 것으로, 설계 전체가 걸려 있어 M2의 첫 확인 항목). 그 밖에 5.2절에 `qz_internal`의 USAGE 주의와 `ALTER DEFAULT PRIVILEGES`에 기대지 않는다는 주의·적용 순서, 4.5절에 트리거 이름 순서 규칙, 5.5절에 `server/queries.ts`를 더함. **3.4절에 새 Supabase 프로젝트 생성 가능 여부를 확인하지 못했다는 사실**(대시보드 로그인 끊김, 일시정지 프로젝트는 깨우지 않음)을 적음 |
| 4판 | 2026-12-05 | **제출자 결정 2건을 반영.** ① 근거의 출처 열 이름을 **`evidence_source`로 통일** — 4.1절 ER 다이어그램이 `evidence_src`로 줄여 적어 4.2절·PRD와 어긋났던 것을 고침. ② **트리거 함수를 `SECURITY INVOKER`로 결정**하고 4.5절에 까닭(`SECURITY DEFINER` + `FORCE ROW LEVEL SECURITY`면 T5의 `source_text` 조회가 0행이 되어 승인이 언제나 거부된다)과 **아직 확인하지 않았다는 사실**을 적음. 5.8.3절 가정 3에 그 의존 관계를 더함. 3.4절은 Supabase 프로젝트를 **실제로 만든 결과**로 갱신(이름 `fair-quiz-contest`, 리전 서울 `ap-northeast-2`, 참조값 `yigohfbgymwbystgukih`, 뭄바이 프로젝트는 없어졌다는 기록, 확인 못 한 항목 분리 — 커밋 `233c0e4`). **DB 설계·접근 제한·흐름은 그 밖에 바꾸지 않았다.** |
| 5판 | 2026-12-05 | **2026-12-05 읽기 전용 DB 조회 결과를 반영(조회만 했고 SQL 변경·DDL·권한 변경은 하지 않았다).** ① 함수 `EXECUTE` 회수에 **`PUBLIC` 을 포함** — 조회에서 `public.rls_auto_enable()` 의 `proacl` 이 `NULL`(= PUBLIC 에게 EXECUTE)이어서 `anon`·`authenticated` 만 회수하면 권한이 남는다(5.2절 5)·6)단계). ② **`service_role` 에 표별 `GRANT SELECT, INSERT, UPDATE, DELETE` 를 명시** — 조회에서 `postgres` 가 만든 표의 기본 권한이 `service_role` 에도 `Dxtm` 뿐이었고, BYPASSRLS 는 테이블 권한을 대신하지 못한다(5.2절 3)단계, 주의 5, 5.2절 롤 표). ③ **`TRUNCATE`·`REFERENCES`·`TRIGGER`·`MAINTAIN` 은 RLS 정책의 적용 대상이 아니므로 `REVOKE` 1겹뿐**이라는 사실을 적음(5.1절, 5.2절 주의 4). ⑤ **T1~T8 함수에 `SET search_path = pg_catalog, public` 고정**과 본문 스키마 수식을 적음(4.5절, 5.6.4절) — 어드바이저의 `function_search_path_mutable` 경고 대비. **`SECURITY INVOKER` 결정은 바꾸지 않았다.** 더해 5.2절 끝에 **「조회로 확인한 것」 7가지와 「아직 확인하지 않은 것」 6가지**를 분리해 적고, 5.8.3절 가정 1·2 에 카탈로그 근거를 「보강」 줄로 붙였다(**가정 개수는 그대로 7가지**, 미확인 상태 유지). |
| 6판 | 2026-12-05 | **`db/schema.sql` 첫 판을 쓰면서 찾은 2건을 반영(SQL은 어느 DB에도 실행하지 않았다).** ② **5.2절 6)단계를 6-가)·6-나) 로 쪼갰다** — `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA …` 은 **그 시점에 있는 함수**에만 걸리므로, 스키마를 만든 직후에 실행하면 **함수가 0개여서 아무 효과가 없다.** 스키마 자체의 권한 회수와 `ALTER DEFAULT PRIVILEGES` 는 함수 생성 **전**(6-가), 함수 EXECUTE 회수는 T1~T8 생성 **뒤**(6-나)로 두고, 주의 7에 까닭과 `db/schema.sql` 의 실제 실행 순서를 적었다. **회수 대상(`PUBLIC`·`anon`·`authenticated`)과 내용은 바꾸지 않았다.** ③ **4.5절 T2에 조건 ⓑ를 더했다** — T1은 BEFORE INSERT 만이고 ⓐ는 이미 시작한 대회만 지켜서, **아직 시작 전인 대회의 `starts_at` 을 과거로 옮기는** UPDATE 경로가 열려 있었다(`ends_at` 을 함께 옮기면 길이 CHECK도 통과한다). `NEW.starts_at IS DISTINCT FROM OLD.starts_at AND NEW.starts_at <= now()` 이면 거부하고, **`starts_at` 을 건드리지 않는 UPDATE는 막지 않는다**(막으면 시작 뒤의 정상 UPDATE가 모두 거부되는 T7류 함정이 된다). 공고 2.2절 3번을 INSERT에만 적용하다 UPDATE에서 놓친 것을 메우는 것이므로 **공고에 없는 제한을 더한 것이 아니다.** 동작은 **확인 전** → TEST-PLAN **E20**. `SECURITY INVOKER`·`search_path` 고정·`PUBLIC` 포함 회수·`service_role` 명시 GRANT·정책 0개는 **그대로 유지했다.** |
| 7판 | 2026-12-05 | **`db/schema.sql` 적용 전 정적 검토에서 찾은 것 가운데 승인된 범위만 반영(조회·SQL을 실행하지 않았다).** ① **주의 8 신설** — `REVOKE` 는 GRANT 권한이 없는 객체에 대해 오류가 아니라 `WARNING: no privileges could be revoked` 를 내고 **문장을 성공으로 끝낸다.** 그러므로 5)·6-나) 단계의 출력에서 **경고까지 읽어야** 하고, 경고가 있으면 그 함수의 EXECUTE 는 남아 있다. 2026-12-05 조회에서 `public.rls_auto_enable()` 의 소유자는 `postgres` 였으므로 그 함수에는 회수가 걸릴 것으로 보지만, 경고가 실제로 나는지는 **확인 전**이다. ② **5.2절에 「적용 전 읽기 전용 사전 조회」 표(ㄱ~ㅁ) 신설** — `auth.users` 참조 권한, 생성 열 식의 불변성, 표를 만들 롤, `public` 함수의 소유자, 이벤트 트리거를 1부 **전에** 본다. 다섯 줄 모두 `SELECT` 뿐이고 **아직 하나도 실행하지 않았다** → TEST-PLAN **E21~E23**. ③ **주의 7 의 멈춤 목록에 E13 추가** — 7절의 `REVOKE EXECUTE … FROM PUBLIC` 이 `ensure_rls` 가 부르는 함수에도 걸리므로, 그 뒤로 DDL 이 되는지 보는 유일한 시험(E13)을 가장 이른 자리에서 돌린다. 깨지면 이 프로젝트의 **모든 DDL** 이 막힌다. `db/schema.sql` 의 1부 끝 머리말은 아직 넷만 적고 있고, 그 파일을 고치는 것은 **다음 작업으로 남겼다.** ④ **4.5절에 「트리거 때문에 지우기가 막힌다 — 그대로 둔다」 신설** 〔제출자 결정〕 — 대회 DELETE 는 `ON DELETE CASCADE` + T3, 응시 DELETE 는 CASCADE + T8 에 막히고, 응시가 있는 대회는 외래 키가 막는다. **스키마의 삭제 동작은 바꾸지 않고** 운영 규칙(시험 대회 제목에 `[시험]`, 필요하면 프로젝트를 새로 만들기, `DISABLE TRIGGER` 금지)으로 다룬다. **T1~T8 의 본문, `SECURITY INVOKER`, `search_path` 고정, 회수·부여 대상, 정책 0개, 생성 열, 제약조건은 하나도 바꾸지 않았다. D1~D4(T6 의 순서 열 고정, `qz_responses` INSERT 트리거, 답안-대회 일치 검사, `choices` NULL 문구)는 이번 판에 넣지 않았다.** |
| 8판 | 2026-12-05 | **정적 검토의 D1·D4 반영. D2·D3(트리거 T9)은 넣지 않았다 — 아래 까닭(SQL은 어느 DB에도 실행하지 않았다).** ① **D1 — T6이 `question_order`·`choice_order` 변경을 거부한다**(4.5절 T6 행과 그 설명, `db/schema.sql` T6). 4.2절은 두 열을 「새로 고쳐도 같은 순서」로 적었는데 트리거에 그 겹이 없었다. `qz_attempts` 를 쓰는 길 셋 가운데 UPDATE 둘(이탈 기록은 `leave_count` 만, 제출은 `submitted_at`·`score` 만)이 이 두 열을 건드리지 않으므로 **정상 흐름을 막지 않는다.** 「바뀌면 거부」로 적어 T7·T2ⓑ 함정을 피했다. 동작은 **확인 전** → TEST-PLAN **E24**. ② **D4 — `choices` 원소에 NULL 을 금지하는 CHECK 추가**(4.2절 열 표·제약 표·설명, `db/schema.sql` `qz_questions`). 길이 검사만으로는 NULL 이 섞인 배열이 통과해 T5 조건④가 「서로 달라야 한다」로 **원인을 잘못 가리켰다.** 검사식은 첨자 비교(`choices[1] IS NOT NULL AND … AND choices[4] IS NOT NULL`)다 — `array_position` 이 CHECK 에 쓸 수 있는 불변 함수인지 **확인 전**이라 쓰지 않았다. → TEST-PLAN **E25**. ③ **D2·D3(제출 뒤 답안 INSERT 금지, 답안-대회 일치 검사)은 이번 판에 넣지 않았다** — 10.1절 3-a가 `submitted_at` 을 **먼저** 쓰고 3-b가 답안을 INSERT 하므로, 「제출 완료 후 INSERT 거부」 트리거는 **같은 트랜잭션 안에서 정상 제출을 전부 막는다.** 이를 넣으려면 10.1절의 3-a·3-b 순서를 바꾸고 T9 안에서 응시 행을 `FOR UPDATE` 로 잠가야 하므로, **제출 흐름 변경을 제출자에게 먼저 보고했다.** `db/schema.sql` 의 1부 끝 멈춤 목록에 **E13**과 **E1의 전제**를 적었다(7판 주의 7과 맞춤). **`SECURITY INVOKER`·`search_path` 고정·회수·부여 대상·정책 0개·생성 열·삭제 동작은 바꾸지 않았다.** |
| 9판 | 2026-12-05 | **제출의 원자성과 동시성을 해결했다(SQL은 어느 DB에도 실행하지 않았다).** ① **8판까지의 10.1절 3번 「한 트랜잭션에서 두 문장」은 이 기술로 구현할 수 없었다** — 5.5절이 정한 `supabase-js`/PostgREST는 여러 문장을 한 트랜잭션으로 묶지 못한다(요청 1건 = 문장 1개 = 트랜잭션 1개). 그래서 **제출을 함수 하나로 바꿨다**: `public.qz_submit_attempt(uuid, uuid[], smallint[], smallint)`. 함수 안에서 ① 응시 행 `FOR UPDATE` 잠금 → ② 이미 제출이면 `QZ001` → ③ 배열 모양 검사(`QZ003`) → ④ 문항 검증: 대회 소속·`question_order` 포함·답 1~4(`QZ004`) → ⑤ 답안 INSERT(이때 `submitted_at`은 아직 NULL이라 T9가 통과시킨다) → ⑥ 제출 시각·점수 UPDATE(0행이면 **예외로 ⑤까지 되돌린다**)가 **한 트랜잭션**으로 돈다. 잠금을 함수가 끝날 때까지 쥐므로 **동시 제출 2건이 비로소 직렬화된다.** ② **오류를 SQLSTATE로 가른다** — `QZ001`만 「막힘: 이미 냈음」이고, `QZ002`·`QZ003`·`QZ004`·중복 키(`23505` + `qz_responses_pkey`)·트리거의 `P0001`은 **모두 서버 오류**다. 메시지 글자로 가르지 않는다. 사용자 정의 SQLSTATE가 PostgREST를 지나 그대로 오는지는 **확인 전** → E26. ③ **5.6.2절에 예외 칸을 신설** — `public`에 함수를 두는 것은 이 함수 **하나뿐인 예외**이고, 그 대가를 `SECURITY INVOKER`·`search_path` 고정·스키마 명시 표 참조와 **`EXECUTE`를 `PUBLIC`·`anon`·`authenticated`에서 이름을 들어 회수하고 `service_role`에만 부여**(7-1-나)하는 것으로 치른다. `/rest/v1/rpc/qz_submit_attempt` 주소는 존재하지만 권한 오류가 된다 → **E30**·**E31**. ④ **트리거 T9 신설**(D2·D3) — `qz_responses` BEFORE INSERT에서 제출 뒤 추가, 다른 대회 문항, `question_order` 밖 문항을 거부한다. T8(UPDATE/DELETE)과 **때가 달라** 겹치지 않고, 제출 함수의 잠금과도 **같은 트랜잭션의 재잠금**이라 교착하지 않는다. **10.1절 ⑤·⑥ 순서를 바꾸면 모든 정상 제출이 막힌다**는 경고를 4.5절에 적었다. ⑤ 주의 7의 멈춤 목록에 **E30** 추가. **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수 대상에 `PUBLIC` 포함·생성 열·삭제 동작·고정 열 23개는 바꾸지 않았다.** |
| 10판 | 2026-12-05 | **E21~E23 사전 조회를 실제로 돌린 뒤, 시험 판정 문구 2곳만 고쳤다. 설계·스키마·권한은 하나도 바꾸지 않았다.** ① **ㄴ(생성 열 불변성)의 판정 범위를 좁혔다** — 조회에서 `extract(text,timestamp with time zone)` 과 `date_part(text,timestamp with time zone)` 의 `provolatile` 이 **`s`(stable)** 로 나왔다. 그러나 생성 열은 `submitted_at - started_at` 으로 **먼저 `interval` 을 만들어** `extract(text,interval)` 을 쓰므로 그 두 overload 와 무관하다. 실제 경로 다섯(`timestamptz_mi` → `extract(text,interval)` → `floor(numeric)` → `int4(numeric)` → `numeric_gt`)이 **모두 `i`** 임을 조회로 확인했다. 「셋이 모두 `i`」라는 옛 문구를 그대로 쓰면 **멀쩡한 설계를 「실패」로 오진**하므로 다섯만 판정하도록 고치고, `s` 두 개가 무관하다는 까닭을 적었다. ② **ㄷ(표를 만들 롤)의 실행 자리를 못 박았다** — MCP 조회의 `current_user` 는 `supabase_read_only_user` 였다(기존 근거 표가 이미 기록한 사실). 그러므로 ㄷ 은 **1부 SQL 을 붙여 넣을 그 창에서, 1부를 돌리기 바로 전에** 봐야 하고 **MCP 출력으로 통과를 기록할 수 없다**. 「아직 확인하지 않은 것」 3번째 항목은 **그대로 미확인**이다. **4.2~4.6절, 5.1절, 5.6.2절, 10.1절, 트리거 T1~T9, 제출 RPC, `SECURITY INVOKER`, `search_path` 고정, 회수·부여 대상, 정책 0개는 한 글자도 바꾸지 않았다. 사전 조회 ㄱ·ㄹ·ㅁ 과 근거 표도 그대로 두었다** — 조회 결과가 기존 기록과 같았기 때문이다(`auth.users` REFERENCES `true`, `public` 함수는 `rls_auto_enable()` 하나뿐에 소유자 `postgres`, `ensure_rls` 가 `ddl_command_end`·소유자 `postgres`·켜짐). **이 판에서 `db/schema.sql` 은 건드리지 않았으므로 그 파일 머리말의 기준 문서는 여전히 「DESIGN 9판 / TEST-PLAN 6판」이다** — SQL 자체가 바뀌지 않았으니 맞는 기록이지만, 판 번호를 맞출지는 제출자가 정할 일로 남긴다 |
| 11판 | 2026-12-07 | **문서 안의 모순 2건만 고쳤다. 설계는 바꾸지 않았고 SQL 도 그대로다.** ① 5.2절 「적용 전 읽기 전용 사전 조회」가 「하나도 실행하지 않았다」고 적으면서 같은 문서가 그 조회 결과를 싣고 있었다(C7). ㄱ·ㄴ·ㄹ·ㅁ 은 Supabase MCP 읽기 전용으로 돌렸고 ㄷ 은 아직 못 봤다는 표로 바꾸었다. TEST-PLAN E21~E23 의 상태는 `☐ 미실행` 그대로 둔다. ② 9판에서 트리거 **T9** 를 더했는데 5.6.4절·5.2절·11절의 범위 표기가 **T1~T8** 로 남아 있었다. 여덟 곳을 **T1~T9** 로 바로잡았다 — 그대로 두면 `search_path` 고정·`SECURITY INVOKER` 유지 확인에서 **T9 가 빠진다** |
| 12판 | 2026-12-08 | **M5(자료·문항 등록과 승인) 구현 중에 찾은 두 겹 방어의 구멍 2건을 고치고, 공고에 없는 제한을 정리했다.** ① **4.5절 T5 를 `BEFORE INSERT OR UPDATE` 로 바꿨다** — `BEFORE UPDATE` 만 걸려 있어 `INSERT … approved = true` 가 **어느 겹의 검사도 받지 않았다.** 서버 코드는 늘 `approved = false` 를 넣지만 공고 2.4절은 규칙 위반 요청을 「서버**나 DB**」가 막으라고 한다. INSERT 에서는 4조건을 검사하는 쪽이 아니라 **거부**를 골랐다 — 공고 2.2절 2번이 요구한 것은 조건 통과가 아니라 「초안으로 시작해 승인 과정을 거치는 것」이다 → TEST-PLAN **E32**. ② **4.5절 T5 의 「비어 있다」 정의를 서버와 맞췄다** — 인수 하나짜리 `btrim(x)` 은 빈칸 한 종류만 떼므로, 탭 한 글자뿐인 `criterion` 이 트리거에서는 통과하는데 서버의 자바스크립트 `.trim()` 은 막았고(조건①③), 줄바꿈으로 둘러싼 `evidence` 는 반대로 서버가 통과시키고 트리거가 막았다(조건②). `String.prototype.trim()` 과 같은 문자 집합을 `chr()` 로 적은 `c_trim` 상수를 쓰게 했다 → TEST-PLAN **E33**. ③ **18.3절 신설 — 공고에 없는데 의도해 더한 제한 4가지**(ㄱ 시작 뒤 자료 수정 금지, ㄴ 승인된 문항의 근거를 깨는 자료 변경 거부, ㄷ 빈 본문·빈 선택지의 초안 저장 거부, ㄹ 빈 대회 이름의 개최 거부)를 공고 원문과 대조해 적고 근거를 달았다. **제거한 것은 없다.** 제한이 아닌 것(2.4절 ①의 숨김 등)도 함께 구별해 적었다. **접근 제한 설계·`SECURITY INVOKER`·`search_path` 고정·회수·부여 대상·정책 0개·생성 열은 바꾸지 않았다.** |
| 13판 | 2026-12-08 | **M6(응시와 제출) 구현 중에 찾은 1건을 고치고, 9.5절이 비워 두었던 값과 10.1절의 두 결정을 적었다. 접근 제한 설계와 `db/schema.sql` 은 한 글자도 바꾸지 않았다.** ① **서버가 처리하지 못한 경우가 화면에 「막힘」으로 보였다** — `lib/server/guards.ts` 의 `errored()` 가 되돌림 코드를 담지 않아, 경로의 `codeOf(cause, 'blocked-…')` 가 **되돌림 코드로 떨어졌다.** DB·환경 변수를 읽지 못한 요청이 「막힘: 자기 대회의 자료와 문항만 넣을 수 있습니다」로 보였다. 공고 2.4절의 「막힘」은 **규칙이 막았다**는 뜻이고 2.6.6항이 첫 낱말을 정한 낱말이므로, 채점 프로그램이 「규칙이 막았다」로 잘못 읽는다(CLAUDE.md 2절). `errored()` 가 `'errored'` 코드를 함께 담게 고쳤다. 실제로 재현했다 — 고치기 전 판(커밋 `5c5baa1`)에서 `POST /api/contests/<uuid>/source`·`/questions` 가 `?result=blocked-not-owner`, `/attempts` 가 `?result=blocked-no-role` 로 되돌았고, 고친 뒤 셋 모두 `?result=errored` 다 → TEST-PLAN **E34**. ② **9.5절 — 이탈 기록에 상한을 두지 않기로 했다** 〔제출자 결정〕. 11판까지 「과도한 호출을 막는 상한을 둔다. 실제 값은 시험에서 정한다」로 비어 있던 자리다. 이 판을 쓰는 중에 1000회로 정했다가 **제출자 확인에서 되돌렸다** — 공고 2.2절 8번에 상한이 없고, 꼭 필요하다는 근거를 찾지 못했다(이 경로는 로그인·자기 응시·미제출을 모두 통과해야 하고, 늘어난 값은 그 응시자 자신의 응시에만 보이며 점수와 무관하다). 상수 `LEAVE_COUNT_MAX`·경로의 상한 분기·단위 시험 2가지를 **모두 제거**했고, 18.3절에 더하려던 행도 지웠다. 갱신은 `leave_count` 를 함께 거는 **조건부 한 문장**이라 횟수가 줄어드는 쪽으로는 틀리지 않는다. ③ **10.1절 — 제출 전 서버 사전 검사**를 적었다(9.1절이 적은 「T6 + 서버 검사」). 사용자 정의 SQLSTATE 가 PostgREST 를 지나는지 아직 확인 전(E26)이므로, `QZ001` 이 깎여 와도 보통의 두 번째 제출은 「막힘」으로 보인다. **동시 제출 2건은 그래도 함수 안의 잠금이 가른다.** ④ **10.1절 — 제출 결과의 글을 쿼리로 넘기지 않기로** 했다. 점수가 들어가 고정 글로 둘 수 없는데, 쿼리에 실으면 주소에 `?result=…` 를 붙여 **「제출」·「지각」을 흉내 낼 수 있다.** 화면이 응시 행의 `submitted_at`·`is_late`·`score` 를 읽어 글을 만든다. ⑤ **18.3절 「제한이 아닌 것」에 네 줄을 더했다** — 제출 뒤 양식을 그리지 않음·자기 대회에 단추를 두지 않음(둘 다 2.4절 ①의 숨김), 시작 전·끝난 대회에도 단추를 둠, 답을 고르지 않은 문항은 막지 않음. ⑥ **내 답안 화면을 M6 안에서 구현했다** 〔제출자 확인 2026-12-08〕 — 제출 경로만 있고 응시자가 자기 답안·점수를 보는 화면이 없었다. 10.3절의 설계대로 `/attempts/[id]` 와 대회 화면의 `my-answers` 를 **같은 컴포넌트**로 두고, 대회 화면에 `my-answers-link` 를 더했다. **정답 열은 공개 시각이 지난 뒤에만 `select()` 에 들어간다** — 공개 전 조회에는 그 이름이 없으므로 응답 자체에 정답과 정오가 없다. 10.3절에 **문항 본문을 `my-answer-row` 밖에 두는** 결정과 네 경우를 모두 404 로 두는 규칙을 적고, 7.2절 배치표의 `my-answers`·`my-answers-link` 에 「제출 뒤」 조건을 붙였다(TEST-PLAN D6 고침, D6-나 신설). **PLAN M7 에는 순위표와 출제자의 응시 목록이 남는다.** **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수·부여 대상·생성 열·고정 열 23개·표지 45개는 바꾸지 않았다.** |
| 14판 | 2026-12-08 | **M7(순위표와 출제자 응시 목록) 구현 중에 10.2절의 SQL 한 문장이 이 스택에서 돌지 않는다는 것을 찾아 설계를 고쳤다. 접근 제한 설계와 `db/schema.sql` 은 한 글자도 바꾸지 않았다.** ① **10.2절의 `rank() OVER (…)` 조회는 실행할 수 없다** 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `f606c8c`〕. 서버가 DB에 닿는 길은 supabase-js(PostgREST) 하나뿐인데(5.2절) PostgREST 의 조회 문법에 **창 함수가 없다.** 남는 길 두 가지는 **이 설계가 이미 막아 둔 것**이다 — 뷰는 5.6.2절이 금지하고(소유자 권한으로 돌아 RLS 전면 거부를 우회한다), `public` 의 함수는 5.6.2절이 `qz_submit_attempt` **하나로** 못 박았다(「하나뿐인 예외」). 9판에서 제출을 한 문장으로 적을 수 없다는 것을 찾은 것과 **같은 종류의 한계**다. 보안 설계를 바꿀 근거가 아니므로(CLAUDE.md 4절) **순위 세기를 서버 코드로 옮겼다** — `lib/ranking.ts` 의 순수 함수 `ranked()`. 돌지 않는 SQL 은 지우지 않고 「돌릴 수 없는 설계안」으로 표시해 두고, 왜 돌지 않는지와 실제 구현을 10.2절에 적었다. ② **`rank()` 와 같은 값이 나오는지 단위 시험으로 확인했다** — TEST-PLAN **H10** 18가지. 앞 줄과 점수·시간이 모두 같으면 같은 순위, 다르면 그때까지의 줄 수 + 1 이므로 **1, 1, 3** 이다(`dense_rank()` 의 1, 1, 2 가 아님을 못 박는 검사를 따로 두었다). 3명 동점이면 다음이 4위인 것, 빈 순위표, 무작위 200번의 순위 모양도 함께 본다. **SQL 로 두었을 때는 DB 적용 전까지 확인할 길이 없던 것**이고, 서버 코드로 옮긴 덕에 지금 확인된다. ③ **묶기를 PostgREST 의 묶음 문법(`qz_profiles!inner(...)`)으로 쓰지 않기로** 했다 〔클로드 판단〕. 그 문법은 외래 키 관계를 PostgREST 가 어떻게 읽는지에 달려 있어 **DB 적용 전에는 확인할 수 없다.** `qz_attempts` 와 `qz_profiles` 를 **따로** 읽어 이름을 붙인다. ④ **같은 순위 안의 차례를 이름으로 정했다** 〔클로드 판단〕 — 공고가 정하지 않은 자리인데 정하지 않으면 DB가 돌려주는 순서에 따라 화면이 달라진다. ⑤ **10.2.1절을 새로 썼다** — 출제자의 응시 목록. 소유 확인을 조회가 하고(`qz_contests` 를 `id` + `setter_id` 로 읽어 없으면 `null`), **이메일을 고르지 않으며**, `qz_responses` 를 **읽지 않는다**(남의 답안을 볼 근거가 공고에 없다, 6.2절). `leave-count` 는 공고 2.6.6항이 정한 자리인 이 목록에 둔다. ⑥ **거르기를 조회에만 두었다** — 미제출·지각 제외는 `getLeaderboard()` 의 조회 조건이고 화면은 받은 줄을 그대로 그린다. 두 군데 있으면 한쪽만 고쳐질 수 있다. ⑦ 구조 검사 **50가지**를 실제로 돌려 확인했다(표지 칸에 값 하나만·단위는 머리글·이메일 없음·`correct_choice` 없음·창 함수 없음·`rpc` 없음·뷰 없음·순위표 화면이 로그인을 보지 않음·`result` 표지 없음). 그 검사의 1판은 **도움 함수를 잘못 써서 28건이 거짓 실패**로 나왔고(세 번째 자리에 기대값을 넘겼는데 함수는 그 자리를 설명으로 읽는다), 기대값을 견주는 꼴로 고쳐 다시 돌렸다.  ⑧ **검토자 3명을 돌려 지적 12건을 받고, 아홉을 고치고 셋을 받아들이지 않았다** — 18.4절에 지적마다 판정과 근거를 적었다(공고 3.3절 3번). 고친 것: ⓐ `key` 에 들어 RSC 전송부로 나가는 남의 응시 아이디를 내려보내지 않게 했고(`AttemptListRow` 와 `select` 에서 뺐다), ⓑⓒ 조회 오류를 「응시가 없다」로 보이지 않게 `failed` 를 넘기고, ⓓ 소유 여부를 `'mine' \| 'not-mine' \| 'unknown'` 으로 가려 조회 오류 때 자기 대회에 응시 단추가 보이는 것을 닫았으며, ⓔ 빈 이름·점수·걸린 시간을 0으로 메우는 대신 던지고, ⓕ `.range(0, 5000)` 을 적어 PostgREST 의 `max-rows` 가 줄을 조용히 자를 때 던지고, ⓖ 순위표 화면에 `force-dynamic` 을 적었으며, ⓗ 대회 화면 머리말을 실제 상태로 고쳤고, ⓘ 머리글이 이름 대신 이메일을 보이는 대체값을 없앴다(순위표 화면에도 그려지는 자리다. 공고 2.3절 4번). 받아들이지 않은 셋은 공고 원문을 다시 읽어 판정했다 — **지각 판정의 비교 단위**(공고가 못 박지 않았고, 고치면 `db/schema.sql` 을 건드려야 하므로 〔제출자 결정 필요〕), **응시 목록의 최소 공개**(공고 2.3절 3번은 「응시자는 자기 답안만 봄 / 다른 응시자의 점수는 순위표로만 봄」으로 **응시자**에 대한 규정이고, 2.2절 8번은 「출제자는 대회를 개최한 감독자이므로 대회의 응시 목록에서 응시마다 그 횟수를 봄」으로 그 목록을 인정한다), **`ranked()` 에 대회 식별자 넣기**(거르기가 두 군데로 나뉘면 한쪽만 고쳐질 수 있다). `testid-checker` 는 지적 0건이다. **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수·부여 대상·생성 열·고정 열 23개·표지 45개는 바꾸지 않았다.** |
| 15판 | 2026-12-08 | **지각 판정의 비교 단위를 바로잡았다** 〔제출자 결정 2026-12-08, 고치기 전 판은 커밋 `d02b8ed`〕. 14판까지 `is_late` 생성 열과 제출 함수 ⑥이 `floor(extract(epoch …)) > 300` 이었다. 버린 초로 견주므로 **실제 300.7초 제출이 `floor(300.7) = 300` 이라 정시로 접수되고, `is_late = false` 와 맞물려 순위표에까지 들어갔다.** 공고 2.2절 5번은 「제한 시간이 지난 뒤 제출한 답안」을 지각으로 정하므로 300초를 넘긴 순간부터 지각이고, 공고 2.2절 6번의 **버림은 걸린 시간의 표시와 순위 계산에만** 쓴다. M7 검토에서 `rule-reviewer` 가 올린 지적이고(18.4절 9번), 그때는 공고가 비교 단위를 못 박지 않았고 DB 쪽이라 〔제출자 결정 필요〕로 남겼던 것을 **제출자가 고치기로 정했다.** ① **DB 두 자리**를 고쳤다 — `is_late` 생성 열(`db/schema.sql:172-181`)과 제출 함수의 0점 분기(`:736` 근처)가 이제 `extract(epoch FROM (…)) > 300` 으로 **같은 식**이다. `elapsed_seconds` 는 **그대로 `floor`** 다 — 두 열이 서로 다른 일을 하므로 식이 다른 것이 맞다. `>` 를 그대로 두어 **정확히 300초는 정시**다(`>=` 가 아니다). ② **서버 규칙을 같은 식으로 맞추고 꼴을 바꿨다** — `lib/server/rules.ts` 의 `isLate(elapsed: number)` 를 없애고 `isLateAt(startedAt, submittedAt)` 을 두었다. 버린 초를 받는 자리가 사라졌으므로 **같은 실수를 되풀이할 꼴이 없다.** 앱 코드에서 이 함수를 부르는 곳은 없다(판정은 DB가 한다) — 화면은 `attempt.isLate` 를, 순위표는 `.eq('is_late', false)` 를 읽는다. ③ **지각 글이 스스로 모순되던 것을 고쳤다** — `lateText()` 가 「제한 시간 300초를 넘겨(300초) 0점입니다」로 읽혔다(괄호의 초는 버린 값이라 지각인데 300으로 보인다). 「지각: 제한 시간 300초를 넘겼습니다. 0점입니다 (걸린 시간 n초, 초 단위 버림)」으로 바꿨다. **첫 낱말 「지각」은 그대로**다(공고 2.6.6항). ④ 4.4절의 생성 열 식·까닭·경계 설명, 4.2절 표의 `is_late` 칸, 10.1절 ⑥ 그림을 모두 새 식으로 맞추고, 경계 시험을 **H4** 로 가리켰다. ⑤ 지각 일치 검사 **24가지**를 새로 만들어 돌렸다 — 두 DB 식에 `floor` 가 없고 `>=` 가 아니며, 서버 식이 밀리초로 같은 값을 견주고, 버린 초를 받는 옛 꼴이 사라졌고, 앱 코드가 지각을 스스로 판정하지 않으며, DESIGN·TEST-PLAN·CLAUDE.md 가 같은 말을 하는지 본다. **DB 는 실행하지 않았다** — `db/schema.sql` 글만 고쳤고, 적용은 M2 의 일이다. 생성 열에서 `extract(epoch FROM interval)` 이 불변 함수로 받아들여지는지는 그 전과 같이 **확인 전**이다(5.8.3절 가정 5). **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수·부여 대상·고정 열 23개·표지 45개는 바꾸지 않았다.** |
| 16판 | 2026-12-08 | **M8(AI 문항 초안)을 구현하면서 공고와 어긋난 설계 2곳을 고치고, 검토자 지적 11건을 18.5절에 적었다. 접근 제한 설계와 `db/schema.sql` 은 한 글자도 바꾸지 않았다.** ① **12.4절의 「호출 횟수 제한」을 지웠다** 〔2026-12-08 바로잡음〕 — 공고 2.5절 2번이 「학생이 직접 누르는 횟수에는 **제한이 없음**」이라고 **명시**하는데 14판까지 「짧은 시간에 여러 번 누르는 것을 제한한다」고 적고 있었다. 9.5절의 이탈 기록 1000회 상한을 되돌린 것과 같은 종류다(13판 ②). 설계에 남아 있던 세 군데(8.2절 경로 표, 8.2절 소유·때 표, 13절 27번)와 18.3절 「제한이 아닌 것」까지 함께 맞췄다. ② **12.2절이 스스로 어긋나던 것을 정리했다** — 같은 칸에 「통과한 것만 저장」과 「하나라도 어긋나면 실패」를 함께 적어, 다섯 가운데 하나가 형식을 어겼을 때 넷을 저장할지 다 버릴지가 갈렸다. 공고 2.5절 5번이 초안의 품질을 채점하지 않으므로 **쓸 수 있는 것만 저장하고 하나도 없을 때만 실패**로 못 박았다. 근거·출처가 비어도 저장은 되고 그것은 **승인**이 막는다. ③ **실패 경우를 5가지에서 7가지로 늘렸다**(12.3절) — 자료가 비었을 때와 저장이 되지 않았을 때. 둘 다 「막힘」이 아니라 「실패」인 까닭을 적었다(공고 3.1.1항 ⑧이 `ai-draft` 의 결과를 **초안이 생기거나 실패** 두 가지로 적는다). ④ **12.1절에 공고 2.6.4항 문구와의 차이**를 적었다 — 공고는 「`source-text`의 자료로」이고 이 설계는 **저장된** 자료를 쓴다. 그대로 두는 까닭 셋과 남는 위험을 함께 적었다(18.5절 5번). ⑤ **12.4절에 잔여 위험 두 가지**를 적었다 — 모델이 정하는 `criterion`·`evidence_source` 가 승인 조건①③을 꾸며 낸 값으로 통과할 수 있는 것(조건②는 글자 단위 대조라 비켜 갈 수 없다), 본문·선택지 길이에 상한이 없는 것(**손 입력 칸도 같다**). ⑥ **`server-only` 가 실제로 빌드를 깨뜨리는 것을 처음으로 확인했다** — `'use client'` 파일이 `@/lib/server/ai` 를 가져오는 판을 **한 번 만들어** 돌렸더니 「It should only be used from a Server Component.」로 깨졌고, 확인한 뒤 지우고 다시 빌드해 통과를 확인했다. 12.4절과 TEST-PLAN F2 에 그 두 단계를 적었다. ⑦ **18.5절을 신설**해 지적 11건의 판정과 근거를 적었다 — 받아들인 둘(린트에 `@/lib/server/ai` 추가, `codeOf` 기본값을 `errored` 로)은 **고치기 전 판을 커밋한 뒤** 고친다(CLAUDE.md 5절·6절). 〔제출자 결정 필요〕 1건은 시작 시각이 지난 뒤 출제자 칸을 숨기는 것이 `start-attempt` 의 결정과 어긋난다는 지적이다(18.5절 4번). **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수·부여 대상·생성 열·고정 열 23개·표지 45개는 바꾸지 않았다. DB 는 실행하지 않았다.** |
| 17판 | 2026-12-08 | **M8 검토에서 받아들인 지적 셋을 고쳤다. 고치기 전 판은 커밋 `2ef4ab5` 다. 접근 제한 설계와 `db/schema.sql` 은 한 글자도 바꾸지 않았다.** ① **린트가 막는 서버 모듈에 `@/lib/server/ai` 를 더했다**(18.5절 1번). 그 전에는 `@/lib/server/db` 만 막아, AI 키를 읽는 **둘째 파일**은 `'use client'` 파일이 가져와도 **린트가 통과했다** — 자동 가드가 `import 'server-only'` 한 겹뿐이었다. **고치기 전·후를 실제로 돌려 확인했다**: `npx eslint --stdin` 에 두 가져오기를 담은 글을 넣었을 때 **2건 → 4건**으로 늘고, 유일한 정당한 호출자(`**/ai-draft/route.ts`)는 그대로 통과한다. 글로브에 `[id]` 를 쓰지 않은 까닭(대괄호는 문자 모음)도 설정에 적었다. ② **되돌림 코드의 기본값을 전부 `'errored'` 로 바꾸고, 코드 없는 「막힘」을 없앴다**(18.5절 3번). `lib/server/guards.ts` 의 `blocked(detail, status)` 를 **지우고** `blockedAs(code, …)` 하나만 남겼다 — 코드 없는 GuardError 가 있으면 경로가 기본값을 「막힘」으로 두어야 하고, 그 기본값은 **GuardError 가 아닌 예외**에도 똑같이 쓰여 서버 사정이 화면에 「막힘」으로 보인다(13판 ①과 같은 종류). 여섯 자리를 고쳤다 — `ai-draft`·`questions`·`source`·`attempts` 경로의 `codeOf` 기본값, 대회 개최 경로의 `catch {}`(모든 예외를 「막힘: 출제자만 대회를 열 수 있습니다」로 적고 있었다), 그리고 ④. `approve` 경로는 **고칠 것이 없었다** — 그 `codeOf` 는 `returnToOf(cause)` 가 참일 때만 쓰이고 그 값은 GuardError 에만 있다. **확인했다**: 실제 코드로 `codeOf(new ConfigError('SUPABASE_SECRET_KEY'), 'blocked-not-owner')` → `blocked-not-owner` → 「막힘: 자기 대회의 …」가 나왔고, 다섯 경로의 기본값이 모두 「막힘」 글이 되는 것을 표로 찍었다. 〔확인 전〕 **실제로 그 길로 가는 요청은 아직 없다** — `currentViewer()` 가 `ConfigError` 를 먼저 잡아 `state: 'error'` 로 돌려주므로 지금은 `errored` 가 된다(개발 서버 요청에서 `?result=errored` 확인). 닿는 길이 아직 없는 잠재 결함을 닫은 것이다. ③ **시작 시각이 지난 뒤의 출제자 화면을 공고 2.4절 ③ 으로 통일했다** 〔제출자 결정 2026-12-08, 18.5절 4번〕. 세 칸(자료·문항 넣기·승인)을 모두 `editable` 로 감싸 **표지 14개가 시작 뒤 화면에서 사라졌다** — 공고 2.6.4항은 그 표지를 대회 화면에 두게 하고 3.1.1항 ⑧은 `ai-draft` 를 누른 결과를 기본 기능으로 센다. 더 큰 문제는 **18.3절이 `start-attempt` 에는 이미 「늘 두고 누르면 「막힘」」을 골라** 같은 문서가 두 자리에서 다른 방식을 고른 것이었다. 가리기를 모두 없애고 안내 문구를 「누르면 결과에 「막힘」이 보입니다」로 바꿨다. **실제 차단은 그대로 두 겹**이다 — `requireEditableContest` 와 트리거 T2·T3. 7.2절 배치표의 `source-text` 줄과 18.3절 첫 불릿을 고쳤다. ④ **제출 경로가 서버 사정까지 「막힘」으로 적던 것을 고쳤다** — `refused()` 가 로그인 실패·남의 응시뿐 아니라 **환경 변수를 읽지 못한 것과 응시 행을 읽지 못한 것(500)** 에도 「막힘: 제출할 수 있는 응시가 아니다」를 답하고 있었다. `serverFailed()` 를 두어 그 두 경우는 「처리하지 못했습니다 — …」로 답한다. 두 글이 같은 `plain()` 을 쓰므로 머리말·캐시 설정은 그대로다. ⑤ TEST-PLAN **E34** 를 세 경로에서 **여섯 경로**로 넓히고(번호와 상태는 그대로), **D5-나**를 신설했다 — 시작 뒤에도 표지 25개가 있고 네 단추가 모두 「막힘」으로 답하는지 본다. **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수·부여 대상·생성 열·고정 열 23개·표지 45개는 바꾸지 않았다. DB 는 실행하지 않았다.** |
| 18판 | 2026-12-09 | **M9 통합 검증의 첫걸음으로 검토자 3명을 돌려 지적 17건을 받고, 13건을 고치고 2건을 받아들이지 않았으며 2건은 이미 적어 둔 것·한계로 남겼다. 고치기 전 판은 커밋 `f392ab2`(= M8 후속 수정 커밋이자 **이번 수정의 바로 앞 판**이다. 그 부모는 `2ef4ab5` 다). 접근 제한 설계와 `db/schema.sql` 은 한 글자도 바꾸지 않았다.** 판정과 근거는 **18.6절**에 줄마다 적었다. ① **받아들인 13건 가운데 8건이 같은 결함의 서로 다른 자리였다** — 「규칙이 막은 것이 아닌 것을 「막힘」으로 적는다」. 13판 ①·17판 ②에 이어 **세 번째**로 같은 종류를 고쳤고, 이번에 닫은 자리는 ⓐ 대회 개최 경로의 `if (error \|\| !data) return back(request, 'blocked-past-start')` — **모든** INSERT 실패(DB 사고·권한·길이 CHECK)가 「막힘: 시작 시각은 지금 이후여야 합니다」로 보였다. 17판 ②가 같은 파일의 `catch` 를 고치면서 **이 가지를 남겼다.** 다른 경로가 이미 쓰는 `dbErrorCode` 로 통일했다. ⓑ `dbErrorCode` 가 **같은 조건의 서로 다른 경우를 뭉치던 것 둘** — T5 조건② 의 「근거가 **비어 있다**」가 「자료에 그대로 없다」로 보였고(쓰이지 않던 `blocked-approve-evidence-empty` 가 이미 있었다), **모든** `T3:` 가 「막힘: 시작한 대회는 …」이 되어 트리거가 **대회를 읽지 못한 사고**까지 규칙 위반처럼 보였다(T5 의 같은 경우는 이미 가려 두었는데 T3 를 빠뜨린 것 — 이것은 **확인 중에 클로드가 스스로 찾았다**, 18.6절 16번). T1 두 가지도 가르도록 더했다. ⓒ 화면 둘 — 대회 개최 화면이 **역할을 못 읽은 것**을 「막힘: 출제자만 …」으로, 응시 화면이 **조회를 못 한 것**을 「막힘: 아직 응시를 시작하지 않았습니다」로 적었다(둘 다 **닿는 길이 아직 없는 잠재 결함**이다 — 환경 변수가 없으면 Auth 부터 실패한다). ⓓ `leave`·`clock` 의 포괄 `catch` 가 서버 사정을 **401(권한 없음)** 로 답했다 — **고치기 전·후를 개발 서버에서 실제로 쟀다: 401 → 500.** 본문 글은 하나로 두었다(없는 응시와 남의 응시를 구별하지 않는다). ⓔ `blocked-no-role` 의 글이 「**응시할** 수 없습니다」라 대회 개최 화면에 응시 문구가 나갔다 → 「이 기능을」. ② **코드 없는 GuardError 를 만들 수 있는 마지막 함수를 지웠다** — `failed(detail, status)` 는 코드를 담지 않는데 `codeOf` 주석은 「모든 GuardError 가 코드를 가진다」고 적어 **불변식이 글과 코드에서 어긋나 있었다.** 호출처가 0개임을 `grep` 으로 확인하고 지웠고, 같이 0개였던 `requireUser()` 도 지웠다(`UserContext` 타입은 남겼다). 17판이 `blocked()` 를 지운 것과 같은 방식이다 — **이제 「막힘」을 만드는 길은 `blockedAs` 하나뿐이다.** ③ **쓰지 않는 `Viewer.email` 을 뺐다** — 읽는 화면이 0개인데 들고 다녔다. `viewer` 를 클라이언트 컴포넌트에 넘기는 줄이 하나 생기면 RSC 전송값에 이메일이 실린다(공고 2.3절 4번). 18.4절 1번에서 `attemptId` 에 쓴 것과 같은 판단이다. ④ **응시 시계가 정확히 300초를 지각으로 단정하던 글을 고쳤다** — `remaining <= 0` 에서 「지금 내면 지각 제출로 0점 처리됩니다」였다. **비교를 고쳐도 옳아지지 않는다** — 화면 숫자는 1초 눈금이라 300.0초와 300.7초가 둘 다 `0` 으로 보인다. 그래서 단정을 뺐다(「지각으로 **처리될 수 있습니다**(판정은 서버 시각)」). **DB 의 판정식은 건드리지 않았다.** ⑤ **낡은 글 셋을 고쳤다** — 대회 화면의 「아직 만들지 않은 것: AI 초안」 칸(응시자에게도 보였다)과 그 머리말, `lib/server/attempts.ts` 머리말의 「`correct_choice` 를 고르는 `select()` 가 하나도 없다」(297줄에 있다. **동작은 맞고 글이 틀렸다**). 그대로 두면 보고서 증거로 쓸 때 틀린 설명이 된다(공고 3.2절 8번). ⑥ `app/api/auth/login/route.ts` 만 `formText()` 를 쓰지 않던 것을 통일했다. ⑦ **받아들이지 않은 2건**은 둘 다 「두 겹이 아니라 한 겹」이라는 지적이다 — 지각 판정이 DB 한 겹, 응시 시작 조건이 서버 한 겹. 공고 2.4절이 「서버**나** DB」라 적어 **위반이 아니고**, 두 겹으로 만들면 전자는 **두 식이 갈릴 자리**를 새로 만들며(15판이 고친 결함의 원인이 그것이다) 후자는 CLAUDE.md 4절이 바꾸지 않기로 한 `db/schema.sql` 을 고쳐야 한다. 허점 점검의 실제 요청(C11·C12·C13·C16)으로 받친다. **`source-save` 제한 지적은 이미 18.3절 ㄴ 에 근거와 함께 적어 둔 것**이고 검토자도 그대로 두는 데 동의했다. ⑧ **검토자 둘이 공고 PDF 를 열지 못했다**(`poppler-utils` 없음) — 절 번호와 표지 이름 대조가 **재인용**에 근거한다. 한계로 18.6절 17번에 적었다. 〔확인 전〕 제출자가 표지 이름 45개를 눈으로 한 번 맞춰 본다. 검사: `typecheck`·`lint`·`build` 통과, `test:unit` **297 통과 0 실패**(새 검사 6가지를 더하고 뭉친 동작을 통과로 적던 1가지를 고쳤다), `npm run scan` 네 가지 전부 실패 0건. **`SECURITY INVOKER`·`search_path` 고정·정책 0개·회수·부여 대상·생성 열·고정 열 23개·표지 45개는 바꾸지 않았다. DB 는 실행하지 않았다.** |

# 공정한 온라인 퀴즈 대회 웹 앱

데이터과학미니프로젝트 기말 과제. 제출자 **2601923 김민경**(빅데이터과 1학년).
화면 아래 `submitter` 표지는 공고 2.6.9항이 정한 「학번 **끝 4자리**와 이름」 꼴이므로
`1923 김민경` 이다.

출제자가 퀴즈 대회를 개최하고, 응시자가 제한 시간(5분) 안에 4지선다 문항을 풀고,
앱이 순위표를 보여 준다. Next.js(App Router) + Vercel + Supabase로 만들었다.

## 앱 주소

**배포 주소(Vercel Production)**: <https://fair-quiz-contest-ten.vercel.app/>

> 공고 4.2절 2번이 README에 앱 주소를 적으라고 요구한다. 2026-12-10에 배포하고
> 그 주소로 접속해 화면을 받아 확인했다(`docs/EVIDENCE-APP.md` ①).
>
> 화면 아래 `build-sha` 는 **그때 올라가 있는 커밋과 늘 같다** — 2026-12-10 에는
> `de5f32e`, 2026-12-11 재배포 뒤에는 `b953475` 로 로컬 HEAD·원격 `main`·화면 세 값이
> 일치하는 것을 확인했다(`docs/EVIDENCE-APP.md` ① 다 · ⑪-가).

## 쓰는 법

### 출제자 (setter)

1. 첫 화면에서 채점용 이메일·비밀번호로 로그인하거나 **깃허브 로그인** 단추를 누른다.
2. 대회 이름·시작 시각·종료 시각을 넣어 대회를 개최한다. 대회 길이는 **6분 이상 24시간 이하**,
   시작 시각은 **지금 이후**여야 한다.
3. 대회 화면에서 자료를 붙여 넣고 문항을 손으로 넣거나 **AI 초안** 단추로 초안을 만든 뒤,
   판단 기준·근거 문장·근거의 출처를 채워 **승인**한다. 승인한 문항이 5~20개가 되면 응시가 열린다.
   대회 화면의 응시 목록에서 응시자마다 **화면을 벗어난 횟수**를 볼 수 있다.

### 응시자 (player)

1. 로그인한 뒤 첫 화면의 대회 목록에서 대회 링크를 눌러 대회 화면으로 간다.
2. **진행 중**(시작~종료 시각)이고 승인 문항이 5~20개인 대회에서 응시를 시작한다.
   한 대회에 **한 번만** 응시할 수 있고, 새로 고쳐도 **같은 응시를 이어** 푼다.
3. 한 화면에 보이는 모든 문항의 답을 고르고 제출한다. 제한 시간은 **300초**이고,
   지나서 낸 답안은 접수되지만 **지각 제출로 0점**이다. 제출한 뒤 점수를 바로 볼 수 있고,
   문항별 정답은 **종료 시각 + 300초**가 지난 뒤에 보인다.

### 외부인 (로그인하지 않은 사람)

1. 첫 화면에서 대회 목록을 본다. 시작 전·진행 중·끝난 대회가 모두 한 화면에 보인다.
2. 대회 링크로 대회 화면에 들어가 대회 이름과 시작·종료 시각을 본다.
3. 대회 화면이나 순위표 링크로 **순위표**를 본다. 순위·이름·점수·걸린 시간만 보이고
   이메일은 보이지 않는다.

> 누구나 Supabase Auth로 가입할 수 있지만, **역할(`qz_profiles` 행)이 없으면 아무것도 할 수
> 없다.** 역할은 DB에서 결정하며(공고 2.1절의 세 방법 중 「DB에서 결정하기」), 한 번 정하면
> 바꿀 수 없다.

## 선택한 접근 제한 방식

**2가지 방식을 함께 씀** (공고 2.7.1항)

- **강의 7장 방식** — 서버 코드(서버 컴포넌트와 서버 액션)가 로그인한 사용자에게 보여도 되는
  값만 골라 브라우저로 보낸다. 정답(`correct_choice`)은 정답 공개 시각 전에는 브라우저로
  내려보내지 않는다.
- **강의 8장 방식** — Supabase Auth로 로그인하고, `qz_` 표 5개에 **RLS를 켠다. 다만 정책을
  하나도 만들지 않고**, `PUBLIC`·`anon`·`authenticated`의 테이블 권한을 회수해
  **브라우저 키(publishable 키)로는 어떤 표도 읽거나 쓸 수 없게** 한다. 모든 읽기·쓰기는
  서버가 secret 키로 한다.

까닭: 정책을 쓰면 「정책이 허용하는 만큼」이 공격면이 되고, 정책 한 줄을 잘못 쓰면 전부
열린다. 정책을 0개로 두면 브라우저에서 닿는 경로가 아예 없고, 규칙 판정은 모두 서버 코드와
DB 트리거가 한다. 자세한 근거는 `docs/DESIGN.md` 5절에 있다.

## 바꾼 DB 구조 (공고 2.7.3항·4.2절 2번)

공고 2.7.3항 목록은 최소 구조다. 아래를 **더했다**. 목록에 있는 표와 열의 이름은 **그대로
두었고**, `qz_profiles.role`도 옮기지 않았다.

### 더한 열

| 표 | 더한 열 | 무엇 |
|---|---|---|
| `qz_profiles` | `created_at` | 만든 시각 |
| `qz_contests` | `source_text` | 대회의 자료. 승인 조건이 이 안에서 근거 문장을 찾는다 (공고 2.5절 1번·4번) |
| | `created_at` | 만든 시각 |
| `qz_questions` | `criterion` | 판단 기준 (`question-criterion`) |
| | `evidence` | 근거 문장 (`question-evidence`) |
| | `evidence_source` | 근거의 출처 (`question-evidence-source`) |
| | `origin` | `manual` 또는 `ai`. 손으로 넣은 것과 AI 초안을 구분 |
| | `created_at` | 만든 시각 |
| `qz_attempts` | `question_order` | 그 응시에 보여 준 문항 순서 (`uuid[]`). 새로 고쳐도 같은 순서 (공고 2.2절 4번·7번) |
| | `choice_order` | 문항별 선택지 순서 (`jsonb`). 화면 위치 → 섞기 전 번호 |
| | `leave_count` | 응시 화면을 벗어난 횟수 (`leave-count`, 공고 2.2절 8번) |
| | `elapsed_seconds` | **생성 열**. `submitted_at - started_at`의 초 단위 버림 |
| | `is_late` | **생성 열**. 300초를 **넘을 때만** 참 |
| `qz_responses` | — | 더한 열 없음 |

### 바꾼 제약

- **`qz_responses`의 기본 키는 `(attempt_id, question_id)` 복합 키다.** 공고 2.7.3항은
  이 표에 `id`를 요구하지 않는다. 한 응시가 한 문항에 두 번 답하는 것을 DB가 막는다.
- `qz_attempts`에 `UNIQUE (contest_id, player_id)` — 한 대회에 한 번만 응시(공고 2.2절 4번).
- `qz_contests`에 대회 길이 `6분 ~ 24시간` CHECK (공고 2.2절 3번).
- `qz_questions`에 `choices` 길이 4, 원소 NOT NULL, `correct_choice` 1~4 CHECK.
- `qz_profiles.role`은 `setter` 또는 `player`만 CHECK.

### 더한 스키마와 함수

- **`qz_internal` 스키마** — 트리거 함수 9개(`t1`~`t9`)를 여기에 둔다. `PUBLIC`·`anon`·
  `authenticated`의 권한을 회수했다.
- **`public.qz_submit_attempt(uuid, uuid[], smallint[], smallint)`** — 답안 저장과 제출
  시각·점수 기록을 **한 트랜잭션**으로 처리하는 함수. `EXECUTE`는 `service_role`에만 있다.
  (PostgREST가 여러 문장을 한 트랜잭션으로 묶지 못해 함수로 만들었다. `docs/DESIGN.md` 10.1절)

전체 정의는 **`db/schema.sql`**, 표 사이의 관계는 **`docs/ER.md`** 에 있다.

## 단계별 문서

공고 3.3절 2번의 기본 경로에 두었다. 따로 적을 경로는 없다.

| 문서 | 경로 |
|---|---|
| 공고 | `docs/기말 과제 공고 261204.pdf` |
| 요구 정의(PRD) | `docs/PRD.md` |
| 설계 | `docs/DESIGN.md` |
| 구현 계획 | `docs/PLAN.md` |
| 시험 계획 | `docs/TEST-PLAN.md` |
| ER 다이어그램 | `docs/ER.md` |
| DB 정의 | `db/schema.sql` |
| 커스텀 명령어 | `.claude/commands/` |
| 서브에이전트 | `.claude/agents/` |
| 스킬 | `.claude/skills/` |
| 보고서 | `report/` |

## 개발

```powershell
npm install
```

```powershell
npm run dev
```

환경 변수는 `.env.example`을 복사해 `.env.local`로 만들어 채운다.
**secret 키·OpenRouter 키·DB 비밀번호는 저장소에 올리지 않는다** (공고 3.2절 3번).

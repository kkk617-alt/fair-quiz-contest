-- =====================================================================
-- 공정한 온라인 퀴즈 대회 웹 앱 — DB 정의
-- 공고 2.7.2항이 요구하는 `db/schema.sql`
--
-- 기준 문서: docs/DESIGN.md 9판 (4.2~4.6절, 5.2절, 5.6.2절, 10.1절), docs/PRD.md 7판,
--            docs/TEST-PLAN.md 6판
-- 작성 시각: 2026-12-05
--
-- 【이 파일의 성격 — 반드시 읽을 것】
--   이것은 **아직 어느 DB에도 적용하지 않은 적용용 SQL**이다.
--   2026-12-05 현재 테이블을 하나도 만들지 않았고, 데이터나 설정을 바꾸는 SQL을
--   한 줄도 실행하지 않았다(읽기 전용 `SELECT` 조회만 했다).
--
--   DESIGN 4.6절은 `db/schema.sql`을 **실제 DB에서 내보낸 것**으로 만들라고 적는다.
--   그러므로 이 파일은 **아직 그 요건을 채우지 못한 중간 산출물**이다.
--   적용(PLAN M2) 뒤에 실제 DB에서 내보낸 정의로 **다시 만들어** 이 파일을 갈아야 한다.
--   둘이 어긋나면 **실제 DB가 기준**이다(DESIGN 4.6절).
--
-- 【실행 순서 — 한 번에 다 돌리지 않는다】
--   1부 (아래 1~7절)  : 테이블·제약·인덱스·트리거·RLS·권한
--   ── 여기서 멈추고 TEST-PLAN E1·E9·E13·E14·E18·E30 을 돌린다 (DESIGN 5.2절 주의 7) ──
--   2부 (8절)        : FORCE ROW LEVEL SECURITY
--   DESIGN 5.2절 주의 2가 「FORCE RLS는 맨 마지막에, 서버가 정상으로 읽고 쓰는 것을
--   확인한 뒤에」라고 정했다. 1부와 2부를 한 번에 돌리면 막혔을 때 원인이 어느 줄인지
--   가릴 수 없다.
--
-- 【임의로 바꾸지 않은 것 — 제출자 결정·확인된 근거에 묶인 것】
--   · 트리거 함수는 `SECURITY INVOKER`          (DESIGN 4.5절, 제출자 결정 2026-12-05)
--   · 제출 RPC 함수도 `SECURITY INVOKER`        (DESIGN 10.1절, 3-나절)
--   · 제출 RPC 의 EXECUTE 는 `service_role` 하나 (DESIGN 5.6.2절, 7-1-나절)
--   · 트리거 함수의 `SET search_path` 고정       (DESIGN 4.5절·5.6.4절)
--   · 권한 회수 대상에 `PUBLIC` 포함             (DESIGN 5.2절 2)·5)·6-가)·6-나)단계)
--   · `service_role` 에 표별 명시 `GRANT`        (DESIGN 5.2절 3)단계)
--   · RLS 정책은 **단 하나도 만들지 않는다**     (DESIGN 5.1~5.3절)
--
-- 【공고가 이름을 못 박은 것 — 바꾸면 채점이 실패한다 (2.7.3항)】
--   표 5개: qz_profiles / qz_contests / qz_questions / qz_attempts / qz_responses
--   그 안의 고정 열 23개. 아래에 「고정」으로 표시했다.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. 준비 — 확장과 전용 스키마 (DESIGN 5.2절 6-가)단계)
-- ---------------------------------------------------------------------

-- `gen_random_uuid()` 는 2026-12-05 조회에서 수식 없이 해석되었다.
--   제공자: pg_catalog(Postgres 13+ 코어)와 extensions(pgcrypto) 둘.
-- 그래서 확장을 새로 설치하지 않는다. `uuid_generate_v4()` 는 해석되지 않으므로 쓰지 않는다.

-- 트리거 함수를 둘 전용 스키마. public 에 두면 PostgREST 가 `/rest/v1/rpc/…` 로 노출한다
-- (DESIGN 5.6.2절).
--
-- 【순서 주의】 아래 세 문장은 DESIGN 5.2절 6-가) 에 해당한다 — **함수 생성 전**에
--   스키마 자체의 권한을 회수하고, 앞으로 만들 함수의 기본 EXECUTE 도 미리 끊는다.
--   이미 만든 함수의 EXECUTE 회수(6-나)는 함수를 다 만든 뒤 7-2절에서 한다.
CREATE SCHEMA IF NOT EXISTS qz_internal;
REVOKE ALL ON SCHEMA qz_internal FROM PUBLIC, anon, authenticated;
--   `ALTER DEFAULT PRIVILEGES` 는 **앞으로 만들** 함수에만 걸리므로 함수 생성 전인
--   여기에 두는 것이 맞다. 다만 DESIGN 5.2절 주의 1 그대로 이 한 줄에 기대지 않고,
--   7-2절의 `REVOKE EXECUTE ON ALL FUNCTIONS` 를 반드시 함께 쓴다.
ALTER DEFAULT PRIVILEGES IN SCHEMA qz_internal
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;


-- ---------------------------------------------------------------------
-- 1. 표 5개 (DESIGN 4.2절)
-- ---------------------------------------------------------------------

-- 1-1. qz_profiles — 사용자의 역할
--   앱은 이 표에 행을 만들지 않는다. 역할은 DB에서 직접 넣어 결정한다(공고 2.1절의
--   「DB에서 결정하기」, 제출자 결정). 그래서 role 을 바꾸는 서버 경로가 0개다.
CREATE TABLE public.qz_profiles (
  user_id      uuid        PRIMARY KEY                                  -- 고정 (2.7.3)
                           REFERENCES auth.users (id),
  display_name text        NOT NULL,                                    -- 고정 (2.3-4, 2.6.8)
  role         text        NOT NULL,                                    -- 고정 (2.1, 2.7.2)
  created_at   timestamptz NOT NULL DEFAULT now(),                      -- 더함
  CONSTRAINT qz_profiles_role_check
    CHECK (role IN ('setter', 'player'))
);

COMMENT ON TABLE  public.qz_profiles      IS '사용자의 역할. 공고 2.7.3항이 이름을 못 박은 표';
COMMENT ON COLUMN public.qz_profiles.role IS 'setter 또는 player. 한 번 정하면 바꿀 수 없다(트리거 t4)';


-- 1-2. qz_contests — 대회
--   자료(source_text)를 따로 표로 빼지 않고 이 표의 열로 둔다. 공고 2.5절 4번이
--   「저장할 테이블과 열은 스스로 정함」이라 허용한다. 승인 트리거가 같은 행에서 읽는다.
--   정답 공개 시각은 열로 두지 않고 `ends_at + interval '300 seconds'` 로 계산한다
--   (DESIGN 4.2절 — 값이 둘로 갈라져 어긋날 자리를 만들지 않는다).
CREATE TABLE public.qz_contests (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),        -- 고정
  setter_id   uuid        NOT NULL                                      -- 고정
                          REFERENCES public.qz_profiles (user_id),
  title       text        NOT NULL,                                     -- 고정 (contest-title)
  starts_at   timestamptz NOT NULL,                                     -- 고정 (contest-starts)
  ends_at     timestamptz NOT NULL,                                     -- 고정 (contest-ends)
  source_text text        NOT NULL DEFAULT '',                          -- 더함 (2.5-1, 2.5-4)
  created_at  timestamptz NOT NULL DEFAULT now(),                       -- 더함
  -- 대회 길이 6분 이상 24시간 이하 (2.2-3). 트리거 t1 과 이중으로 막는다.
  CONSTRAINT qz_contests_duration_check
    CHECK (ends_at - starts_at BETWEEN interval '6 minutes' AND interval '24 hours')
);

-- 시작 시각이 「지금 이후」여야 한다는 조건(2.2-3)은 CHECK 로 둘 수 없다.
-- now() 가 불변 함수가 아니어서 CHECK 에 쓸 수 없기 때문이다. 트리거 t1 이 막는다.

COMMENT ON COLUMN public.qz_contests.source_text IS '대회의 자료. 승인 조건 ②가 이 안에서 근거 문장을 찾는다';


-- 1-3. qz_questions — 문항
--   AI 초안도 손 입력과 같은 표·같은 열에 들어간다. 구분은 origin 뿐이고 승인 규칙은
--   완전히 같다 (공고 2.5-3 「손으로 넣은 것이든 AI가 만든 것이든 모든 초안」).
CREATE TABLE public.qz_questions (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),    -- 고정
  contest_id      uuid        NOT NULL                                  -- 고정
                              REFERENCES public.qz_contests (id) ON DELETE CASCADE,
  body            text        NOT NULL,                                 -- 고정 (question-body)
  choices         text[]      NOT NULL,                                 -- 고정 (2.2-1, 2.7.3)
  correct_choice  smallint    NOT NULL,                                 -- 고정 (섞기 전 번호)
  approved        boolean     NOT NULL DEFAULT false,                    -- 고정 (2.2-2)
  criterion       text        NOT NULL DEFAULT '',                       -- 더함 (question-criterion)
  evidence        text        NOT NULL DEFAULT '',                       -- 더함 (question-evidence)
  evidence_source text        NOT NULL DEFAULT '',                       -- 더함 (question-evidence-source)
  origin          text        NOT NULL DEFAULT 'manual',                 -- 더함 (manual | ai)
  created_at      timestamptz NOT NULL DEFAULT now(),                    -- 더함
  CONSTRAINT qz_questions_choices_len_check
    CHECK (array_length(choices, 1) = 4),                                -- 4지선다 (2.2-1)
  -- 선택지 원소에 NULL 이 섞이면 안 된다 〔2026-12-05 추가, D4〕.
  --   길이 검사만으로는 {'가','나','다',NULL} 이 통과한다. 그러면 T5 조건④의
  --   count(DISTINCT c) 가 NULL 을 세지 않아 3 이 되고, 「서로 달라야 한다」는 문구가
  --   뜬다 — 승인은 막히지만 **원인을 잘못 가리킨다.** 그래서 표에서 먼저 막는다.
  --   array_position(choices, NULL) 로도 쓸 수 있지만 그 함수가 CHECK 에 쓸 수 있는
  --   불변 함수인지 확인하지 않았으므로(〔확인 전〕), 첨자 비교만 쓴다. 위 길이 검사가
  --   4 를 보장하므로 1~4 를 다 보면 충분하다.
  -- → TEST-PLAN E25
  CONSTRAINT qz_questions_choices_notnull_check
    CHECK (choices[1] IS NOT NULL AND choices[2] IS NOT NULL
           AND choices[3] IS NOT NULL AND choices[4] IS NOT NULL),
  CONSTRAINT qz_questions_correct_choice_check
    CHECK (correct_choice BETWEEN 1 AND 4),                              -- 1~4 (2.7.3)
  CONSTRAINT qz_questions_origin_check
    CHECK (origin IN ('manual', 'ai'))
);

COMMENT ON COLUMN public.qz_questions.correct_choice  IS '섞기 전 순서의 정답 번호 1~4. 브라우저로 내려보내지 않는다';
COMMENT ON COLUMN public.qz_questions.evidence_source IS '근거의 출처. 열 이름은 evidence_source 로 통일(제출자 결정 2026-12-05)';


-- 1-4. qz_attempts — 응시
--   started_at 은 **서버 시각만** 쓴다. 클라이언트가 보낸 값은 받지 않는다 (2.2-5).
--   걸린 시간과 지각 여부는 **생성 열**로 두어 애플리케이션이 쓸 수 없게 한다 (DESIGN 4.4절).
CREATE TABLE public.qz_attempts (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),      -- 고정
  contest_id    uuid        NOT NULL                                    -- 고정
                            REFERENCES public.qz_contests (id),
  player_id     uuid        NOT NULL                                    -- 고정
                            REFERENCES public.qz_profiles (user_id),
  started_at    timestamptz NOT NULL DEFAULT now(),                      -- 고정 (서버 시각만)
  submitted_at  timestamptz,                                             -- 고정 (NULL = 미제출)
  score         smallint,                                                -- 고정 (맞힌 문항 수)
  question_order uuid[]     NOT NULL,                                     -- 더함 (2.2-4, 2.2-7)
  choice_order  jsonb       NOT NULL,                                     -- 더함 (화면 위치 → 섞기 전 번호)
  leave_count   integer     NOT NULL DEFAULT 0,                           -- 더함 (2.2-8, leave-count)

  -- 걸린 시간: submitted_at − started_at 의 초 단위 **내림** (2.2-6)
  elapsed_seconds integer GENERATED ALWAYS AS (
    CASE WHEN submitted_at IS NULL THEN NULL
         ELSE floor(extract(epoch FROM (submitted_at - started_at)))::integer END
  ) STORED,

  -- 지각: **버리지 않은** 경과가 300초를 넘으면 지각. 정확히 300초는 지각이 아니다 (2.2-5)
  --
  -- `floor()` 를 쓰지 않는다 〔2026-12-08 바로잡음〕. 버린 초로 견주면 실제 300.7초 제출이
  -- `floor(300.7) = 300` 이라 **정시로 접수되어 순위표에 들어간다.** 공고 2.2절 5번은
  -- 「제한 시간이 지난 뒤 제출한 답안」을 지각으로 정하므로 300초를 넘긴 순간부터 지각이다.
  -- 공고 2.2절 6번의 **버림은 걸린 시간의 표시와 순위 계산에만** 쓴다(위 elapsed_seconds).
  is_late boolean GENERATED ALWAYS AS (
    CASE WHEN submitted_at IS NULL THEN NULL
         ELSE extract(epoch FROM (submitted_at - started_at)) > 300 END
  ) STORED,

  CONSTRAINT qz_attempts_leave_count_check
    CHECK (leave_count >= 0),
  CONSTRAINT qz_attempts_submitted_after_started_check
    CHECK (submitted_at IS NULL OR submitted_at >= started_at),
  -- 미제출인데 점수가 있거나, 제출했는데 점수가 없는 상태를 못 만든다
  CONSTRAINT qz_attempts_score_pairing_check
    CHECK ((submitted_at IS NULL) = (score IS NULL)),
  -- 한 대회에 한 번만 응시. 동시 요청 2건도 DB가 막는다 (2.2-4)
  CONSTRAINT qz_attempts_one_per_player UNIQUE (contest_id, player_id)
);

COMMENT ON COLUMN public.qz_attempts.elapsed_seconds IS '생성 열. 애플리케이션이 쓸 수 없다(DESIGN 4.4절)';
COMMENT ON COLUMN public.qz_attempts.is_late         IS '생성 열. 버리지 않은 경과가 300초를 넘을 때만 참(버린 elapsed_seconds 로 견주지 않는다)';


-- 1-5. qz_responses — 답안
--   브라우저는 **화면 위치**(1~4)를 보내고, 서버가 choice_order 로 섞기 전 번호로
--   되돌려 저장한다. 그래서 브라우저에 섞기 전 번호가 한 번도 내려가지 않는다.
CREATE TABLE public.qz_responses (
  attempt_id  uuid     NOT NULL                                          -- 고정
                       REFERENCES public.qz_attempts (id) ON DELETE CASCADE,
  question_id uuid     NOT NULL                                          -- 고정
                       REFERENCES public.qz_questions (id),
  choice      smallint NOT NULL,                                          -- 고정 (섞기 전 번호)
  CONSTRAINT qz_responses_choice_check
    CHECK (choice BETWEEN 1 AND 4),
  -- 한 응시에 한 문항 한 답. 공고가 id 열을 요구하지 않으므로 복합 기본 키로 둔다
  CONSTRAINT qz_responses_pkey PRIMARY KEY (attempt_id, question_id)
);


-- ---------------------------------------------------------------------
-- 2. 인덱스 (DESIGN 4.3절)
-- ---------------------------------------------------------------------

-- 승인 문항 수 세기(5~20 검사)와 응시 문항 조회
CREATE INDEX qz_questions_contest_approved_idx
  ON public.qz_questions (contest_id, approved);

-- 순위표와 응시 목록
CREATE INDEX qz_attempts_contest_idx
  ON public.qz_attempts (contest_id);

-- 채점과 내 답안
CREATE INDEX qz_responses_attempt_idx
  ON public.qz_responses (attempt_id);


-- ---------------------------------------------------------------------
-- 3. 트리거 함수 T1~T9 와 제출 RPC 함수 (DESIGN 4.5절·10.1절)
-- ---------------------------------------------------------------------
--
-- 서버 코드가 규칙을 판정하지만, 서버는 secret 키를 쓰므로 RLS가 막아 주지 않는다.
-- 코드 한 군데를 빠뜨렸을 때 마지막으로 막는 자리가 트리거다.
-- 공고 2.4절: 「규칙에서 금지한 요청은 서버나 DB가 막아야 함」.
--
-- 【세 가지를 임의로 바꾸지 않는다】
--  1) `SECURITY INVOKER` — Postgres 기본값. 제출자 결정 2026-12-05.
--     `SECURITY DEFINER` 로 두면 함수가 소유자 권한으로 돌고, FORCE RLS 를 켠 뒤에는
--     소유자도 RLS를 받아(정책 0개) t5 의 자료 조회가 0행이 되어 **승인이 언제나
--     거부되는 고장**이 된다.
--  2) `SET search_path = pg_catalog, public` — 어드바이저의 function_search_path_mutable
--     경고를 미리 막는다. public 을 넣는 것은 t5 가 public.qz_contests 를 읽어야 하기
--     때문이고, 본문에서는 표를 스키마까지 수식해 적어 경로에 의존하지 않게 했다.
--     2026-12-05 조회에서 public 스키마의 CREATE 권한은 pg_database_owner 에만 있고
--     anon·authenticated 는 USAGE 뿐이어서, 이름을 가로채 심을 수 없다.
--  3) 함수 이름 앞의 `t1_`~`t8_` — 같은 표·같은 때에 BEFORE 트리거가 여럿이면 Postgres는
--     **이름의 알파벳 순서**로 실행한다. qz_questions 에 t3(때 검사)와 t5(승인 조건)가
--     함께 걸리므로 t3 이 먼저 와야 오류 문구가 또렷하다.

-- T1 — qz_contests BEFORE INSERT: 시작 시각이 지금 이후인지, 길이가 범위 안인지
CREATE OR REPLACE FUNCTION qz_internal.t1_contest_insert_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER                       -- 바꾸지 않는다 (위 1)
  SET search_path = pg_catalog, public   -- 바꾸지 않는다 (위 2)
AS $$
BEGIN
  IF NEW.starts_at <= now() THEN
    RAISE EXCEPTION 'T1: 대회 시작 시각은 지금 이후여야 한다 (공고 2.2절 3번). starts_at=%, now=%',
      NEW.starts_at, now();
  END IF;

  IF (NEW.ends_at - NEW.starts_at) < interval '6 minutes'
     OR (NEW.ends_at - NEW.starts_at) > interval '24 hours' THEN
    RAISE EXCEPTION 'T1: 대회 길이는 6분 이상 24시간 이하여야 한다 (공고 2.2절 3번). 길이=%',
      NEW.ends_at - NEW.starts_at;
  END IF;

  RETURN NEW;
END;
$$;


-- T2 — qz_contests BEFORE UPDATE
--   ⓐ 이미 시작한 대회의 시각·자료 변경 거부
--   ⓑ 아직 시작 전이어도 starts_at 을 **과거로 옮기는** 변경 거부 〔2026-12-05 추가〕
CREATE OR REPLACE FUNCTION qz_internal.t2_contest_update_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
BEGIN
  -- ⓑ starts_at 을 바꾸려면 새 값이 지금 이후여야 한다 (공고 2.2절 3번).
  --   T1 은 BEFORE INSERT 만이고 ⓐ는 이미 시작한 대회만 지키므로, 이 줄이 없으면
  --   **아직 시작 전인 대회의 starts_at 을 과거로 옮기는** 경로가 열린다.
  --   ends_at 을 함께 옮기면 길이 CHECK(6분~24시간)도 통과하므로 CHECK로 막히지 않는다.
  --   starts_at 을 건드리지 않는 UPDATE(예: title 수정)는 막지 않는다 — 막으면 시작 뒤의
  --   정상 UPDATE가 모두 거부된다(T7에서 겪은 함정과 같다).
  --   → DESIGN 4.5절 T2 ⓑ, TEST-PLAN E20
  IF NEW.starts_at IS DISTINCT FROM OLD.starts_at
     AND NEW.starts_at <= now() THEN
    RAISE EXCEPTION 'T2: 대회 시작 시각을 지금 이전으로 바꿀 수 없다 (공고 2.2절 3번). % -> %, now=%',
      OLD.starts_at, NEW.starts_at, now();
  END IF;

  -- ⓐ 이미 시작한 대회는 시각과 자료를 바꿀 수 없다
  IF OLD.starts_at <= now() THEN
    IF NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
      RAISE EXCEPTION 'T2: 이미 시작한 대회의 starts_at 은 바꿀 수 없다 (공고 2.2절 3번)';
    END IF;
    IF NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
      RAISE EXCEPTION 'T2: 이미 시작한 대회의 ends_at 은 바꿀 수 없다 (공고 2.2절 3번)';
    END IF;
    IF NEW.source_text IS DISTINCT FROM OLD.source_text THEN
      RAISE EXCEPTION 'T2: 이미 시작한 대회의 자료는 바꿀 수 없다 (공고 2.2절 3번)';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


-- T3 — qz_questions BEFORE INSERT/UPDATE/DELETE: 대회가 시작한 뒤에는 모두 거부
--   추가·삭제·수정·승인·승인 취소 전부 막는다 (공고 2.2절 3번).
CREATE OR REPLACE FUNCTION qz_internal.t3_question_before_start_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
DECLARE
  v_contest_id uuid;
  v_starts_at  timestamptz;
BEGIN
  -- DELETE 에서는 NEW 가 없다. TG_OP 로 갈라 OLD 를 본다.
  IF TG_OP = 'DELETE' THEN
    v_contest_id := OLD.contest_id;
  ELSE
    v_contest_id := NEW.contest_id;
  END IF;

  SELECT c.starts_at INTO v_starts_at
  FROM public.qz_contests AS c
  WHERE c.id = v_contest_id;

  IF v_starts_at IS NULL THEN
    -- 대회를 읽을 수 없으면 통과시키지 않는다. 막는 쪽으로 기운다.
    RAISE EXCEPTION 'T3: 문항이 속한 대회를 읽을 수 없다 (contest_id=%). 통과시키지 않는다', v_contest_id;
  END IF;

  IF v_starts_at <= now() THEN
    RAISE EXCEPTION 'T3: 대회가 이미 시작했으므로 문항을 바꿀 수 없다 (공고 2.2절 3번). TG_OP=%, starts_at=%',
      TG_OP, v_starts_at;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;


-- T4 — qz_profiles BEFORE UPDATE: role 과 user_id 변경 거부
--   공고 2.1절 「처음 정한 뒤에는 바꿀 수 없어야 함」, 2.3절 5번 「자기 것도 마찬가지」.
CREATE OR REPLACE FUNCTION qz_internal.t4_profile_role_immutable()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'T4: role 은 바꿀 수 없다 (공고 2.1절, 2.3절 5번). % -> %', OLD.role, NEW.role;
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'T4: user_id 는 바꿀 수 없다 (공고 2.3절 5번)';
  END IF;

  RETURN NEW;
END;
$$;


-- T5 — qz_questions BEFORE UPDATE: approved 를 false → true 로 바꿀 때 승인 4조건 검사
--   공고 2.5절 3번 그대로. 승인 문항 수 상한(20)은 **여기서 막지 않는다** — 공고는
--   「응시 시작」만 제한하고 승인 자체를 막는 문장이 없다(설계 원칙 5: 공고에 없는 제한을
--   더하지 않는다).
CREATE OR REPLACE FUNCTION qz_internal.t5_question_approval_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
DECLARE
  -- 「비어 있다」를 판단할 때 떼어 낼 공백 문자 〔2026-12-08 추가, 서버와 일치시킴〕.
  --   인수 하나짜리 btrim(x) 은 **빈칸 한 종류만** 뗀다. 그래서 탭 하나뿐인 criterion 이
  --   트리거에서는 「비어 있지 않다」로 통과하는데, 서버 코드(lib/server/approval.ts)의
  --   자바스크립트 .trim() 은 탭·줄바꿈까지 떼어 「비어 있다」로 막았다. 두 겹의 판정이
  --   갈리면 서버가 막은 것을 DB 가 받치지 못하거나(조건①③), 서버가 통과시킨 것을
  --   DB 가 막아 **원인을 알 수 없는 거부**가 된다(조건②).
  --   그래서 자바스크립트 String.prototype.trim() 이 떼는 문자 집합을 chr() 로 그대로 적는다
  --   (WhiteSpace + LineTerminator). → DESIGN 4.5절, TEST-PLAN E33
  c_trim constant text :=
    ' '
    || chr(9) || chr(10) || chr(11) || chr(12) || chr(13)        -- TAB LF VT FF CR
    || chr(160) || chr(5760)                                     -- NBSP, OGHAM SPACE
    || chr(8192) || chr(8193) || chr(8194) || chr(8195)           -- U+2000~U+2003
    || chr(8196) || chr(8197) || chr(8198) || chr(8199)           -- U+2004~U+2007
    || chr(8200) || chr(8201) || chr(8202)                        -- U+2008~U+200A
    || chr(8232) || chr(8233)                                     -- LINE/PARAGRAPH SEP
    || chr(8239) || chr(8287) || chr(12288) || chr(65279);        -- NNBSP MMSP IDSP BOM
  v_source_text text;
  v_haystack    text;
  v_evidence    text;
  v_distinct    integer;
BEGIN
  -- INSERT 로 승인된 문항을 **바로 만드는 길을 막는다** 〔2026-12-08 추가〕.
  --   공고 2.2절 2번은 「손으로 넣은 문항이든 AI가 만든 문항이든 모두 초안으로 시작하고,
  --   승인 과정을 거쳐야 함」이라고 적는다. 이 트리거가 BEFORE UPDATE 에만 걸려 있던
  --   동안에는 INSERT … approved = true 가 어느 겹의 검사도 받지 않았다. 서버 코드는
  --   늘 approved = false 를 넣지만(app/api/contests/[id]/questions/route.ts), 그것은
  --   한 겹뿐이었다 — 공고 2.4절은 규칙을 어긴 요청을 「서버**나 DB**」가 막으라고 한다.
  --   승인 4조건을 INSERT 에서 검사하는 쪽이 아니라 **거부**를 고른 까닭: 공고가 요구한
  --   것은 조건 통과가 아니라 「초안으로 시작해 승인 과정을 거치는 것」이다.
  --   → TEST-PLAN E32
  IF TG_OP = 'INSERT' THEN
    IF NEW.approved THEN
      RAISE EXCEPTION 'T5: 문항은 초안으로만 만들 수 있다. 승인은 따로 해야 한다 (공고 2.2절 2번)';
    END IF;
    RETURN NEW;
  END IF;

  -- 여기부터는 UPDATE 다. false → true 로 바뀌는 순간에만 검사한다. 그 밖의 UPDATE 는 통과.
  IF NOT (OLD.approved = false AND NEW.approved = true) THEN
    RETURN NEW;
  END IF;

  -- ① 최상급 표현이 들었으면 criterion 이 비어 있지 않아야 한다
  --    보는 범위: body 와 choices 4개 전부 (DESIGN 4.5절, PRD FR-4.7)
  v_haystack := coalesce(NEW.body, '') || ' ' || coalesce(array_to_string(NEW.choices, ' '), '');
  IF v_haystack ~ '(가장|최초|최고|제일|최대|최소)' THEN
    IF btrim(coalesce(NEW.criterion, ''), c_trim) = '' THEN
      RAISE EXCEPTION 'T5 조건①: 최상급 표현이 든 문항은 판단 기준이 있어야 승인할 수 있다 (공고 2.5절 3번)';
    END IF;
  END IF;

  -- ② evidence 가 비어 있지 않고, 그 문장이 그 대회의 source_text 안에 그대로 있어야 한다
  --    「그대로」의 범위: 앞뒤 공백(c_trim 집합)만 떼고 그 밖의 글자는 하나도 바꾸지 않는다.
  --    서버의 .trim() 과 같은 집합이다 — 위 DECLARE 의 c_trim 설명을 볼 것.
  v_evidence := btrim(coalesce(NEW.evidence, ''), c_trim);
  IF v_evidence = '' THEN
    RAISE EXCEPTION 'T5 조건②: 근거 문장이 비어 있으면 승인할 수 없다 (공고 2.5절 3번)';
  END IF;

  SELECT c.source_text INTO v_source_text
  FROM public.qz_contests AS c
  WHERE c.id = NEW.contest_id;

  IF v_source_text IS NULL THEN
    -- 자료를 읽을 수 없으면 통과시키지 않는다.
    -- 이 함수가 SECURITY INVOKER 이므로, 호출한 롤(서버는 service_role)의 권한으로 읽는다.
    -- 여기서 0행이 돌아온다면 RLS·권한 설정을 먼저 확인할 것 (TEST-PLAN E1·E9).
    RAISE EXCEPTION 'T5 조건②: 대회 자료를 읽을 수 없다 (contest_id=%). 통과시키지 않는다', NEW.contest_id;
  END IF;

  IF position(v_evidence IN v_source_text) = 0 THEN
    RAISE EXCEPTION 'T5 조건②: 근거 문장이 대회 자료에 그대로 들어 있지 않다 (공고 2.5절 3번)';
  END IF;

  -- ③ evidence_source 가 비어 있지 않아야 한다
  IF btrim(coalesce(NEW.evidence_source, ''), c_trim) = '' THEN
    RAISE EXCEPTION 'T5 조건③: 근거의 출처가 비어 있으면 승인할 수 없다 (공고 2.5절 3번)';
  END IF;

  -- ④ choices 4개가 서로 달라야 한다
  SELECT count(DISTINCT c) INTO v_distinct FROM unnest(NEW.choices) AS c;
  IF v_distinct <> 4 THEN
    RAISE EXCEPTION 'T5 조건④: 선택지 4개가 서로 달라야 승인할 수 있다 (공고 2.5절 3번). 서로 다른 값=%',
      v_distinct;
  END IF;

  RETURN NEW;
END;
$$;


-- T6 — qz_attempts BEFORE UPDATE: 시작 정보(섞은 순서 포함) 변경 거부, 제출은 한 번만
CREATE OR REPLACE FUNCTION qz_internal.t6_attempt_update_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.started_at IS DISTINCT FROM OLD.started_at THEN
    RAISE EXCEPTION 'T6: started_at 은 바꿀 수 없다 (공고 2.2절 5번, 2.3절 5번)';
  END IF;
  IF NEW.contest_id IS DISTINCT FROM OLD.contest_id THEN
    RAISE EXCEPTION 'T6: contest_id 는 바꿀 수 없다 (공고 2.3절 5번)';
  END IF;
  IF NEW.player_id IS DISTINCT FROM OLD.player_id THEN
    RAISE EXCEPTION 'T6: player_id 는 바꿀 수 없다 (공고 2.3절 5번)';
  END IF;

  -- 섞은 순서는 응시를 시작할 때 한 번 정하고 그 뒤로 바꿀 수 없다 〔2026-12-05 추가, D1〕.
  --   공고 2.2절 4·7번과 DESIGN 4.2절(「저장해 두므로 새로 고쳐도 같은 순서」)이 고정을
  --   요구하는데, 트리거에 그 겹이 없었다.
  --   정상 흐름을 막지 않는다 — 제출 UPDATE(DESIGN 10.1절 3-a)는 submitted_at·score 만,
  --   이탈 기록 UPDATE(9.5절)는 leave_count 만 건드린다. T7·T2ⓑ 에서 겪은 함정에 걸리지
  --   않도록 **바뀔 때만** 거부한다. → TEST-PLAN E24
  IF NEW.question_order IS DISTINCT FROM OLD.question_order THEN
    RAISE EXCEPTION 'T6: question_order 는 바꿀 수 없다 (공고 2.2절 4·7번)';
  END IF;
  IF NEW.choice_order IS DISTINCT FROM OLD.choice_order THEN
    RAISE EXCEPTION 'T6: choice_order 는 바꿀 수 없다 (공고 2.2절 4·7번)';
  END IF;

  -- submitted_at·score 는 NULL 일 때 한 번만 쓸 수 있다. 이미 값이 있으면 거부.
  IF OLD.submitted_at IS NOT NULL
     AND NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
    RAISE EXCEPTION 'T6: 이미 제출한 응시의 submitted_at 은 바꿀 수 없다 (공고 2.2절 4번)';
  END IF;
  IF OLD.score IS NOT NULL
     AND NEW.score IS DISTINCT FROM OLD.score THEN
    RAISE EXCEPTION 'T6: 이미 채점한 응시의 score 는 바꿀 수 없다 (공고 2.3절 5번)';
  END IF;

  RETURN NEW;
END;
$$;


-- T7 — qz_attempts BEFORE UPDATE: leave_count 는 그대로이거나 정확히 1 증가
--   「반드시 1 증가」로 쓰면 leave_count 를 건드리지 않는 **제출 UPDATE 가 막힌다.**
--   그래서 「그대로이거나 1 증가」다 (DESIGN 5.8절 모순 점검 ①).
CREATE OR REPLACE FUNCTION qz_internal.t7_attempt_leave_count_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT (NEW.leave_count = OLD.leave_count
          OR NEW.leave_count = OLD.leave_count + 1) THEN
    RAISE EXCEPTION 'T7: leave_count 는 그대로이거나 정확히 1 증가만 할 수 있다 (공고 2.2절 8번, 2.3절 5번). % -> %',
      OLD.leave_count, NEW.leave_count;
  END IF;

  RETURN NEW;
END;
$$;


-- T8 — qz_responses BEFORE UPDATE/DELETE: 모두 거부. 제출한 답안은 고칠 수 없다
CREATE OR REPLACE FUNCTION qz_internal.t8_response_immutable()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'T8: 제출한 답안은 고치거나 지울 수 없다 (공고 2.2절 4번, 2.3절 5번). TG_OP=%', TG_OP;
  -- 위 RAISE 가 늘 먼저 터지므로 아래 줄에는 닿지 않는다. 트리거 함수가 RETURN 없이
  -- 끝나는 모양을 남기지 않기 위해 둔다.
  RETURN NULL;
END;
$$;


-- T9 — qz_responses BEFORE INSERT 〔2026-12-05 추가, D2·D3〕
--   T8 은 UPDATE/DELETE 만 막아, **제출한 뒤에 아직 답하지 않았던 문항에 답을 새로 넣는**
--   길과 **다른 대회 문항에 답하는** 길이 열려 있었다. 둘 다 공고 2.2절 4·7번이 금지하는
--   것이므로 공고에 없는 제한을 더하는 것이 아니다.
--   T8(UPDATE/DELETE)과 **같은 때에 걸리지 않으므로** 실행 순서가 겹치지 않는다.
-- → TEST-PLAN E28·E29
CREATE OR REPLACE FUNCTION qz_internal.t9_response_insert_guard()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = pg_catalog, public
AS $$
DECLARE
  v_submitted_at   timestamptz;
  v_contest_id     uuid;
  v_question_order uuid[];
  v_q_contest_id   uuid;
BEGIN
  -- ① 응시 행을 잠근다. 제출 RPC 가 이미 같은 행을 쥐고 있으면 **같은 트랜잭션이므로
  --    그냥 지나간다**(자기 자신과는 교착하지 않는다). 다른 트랜잭션이 쥐고 있으면 기다린다.
  SELECT a.submitted_at, a.contest_id, a.question_order
    INTO v_submitted_at, v_contest_id, v_question_order
  FROM public.qz_attempts AS a
  WHERE a.id = NEW.attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'T9: 답안이 속한 응시를 읽을 수 없다 (attempt_id=%). 통과시키지 않는다',
      NEW.attempt_id;
  END IF;

  -- ② 이미 제출한 응시에는 답안을 넣을 수 없다 (공고 2.2절 4번)
  --    제출 RPC 는 답안 INSERT(⑤)를 제출 시각 UPDATE(⑥)보다 **먼저** 하므로, 정상 제출이
  --    이 자리를 지날 때 submitted_at 은 아직 NULL 이다 → 통과한다.
  IF v_submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'T9: 이미 제출한 응시에는 답안을 넣을 수 없다 (공고 2.2절 4번). submitted_at=%',
      v_submitted_at;
  END IF;

  -- ③ 그 문항이 이 응시의 대회 문항인가
  SELECT q.contest_id INTO v_q_contest_id
  FROM public.qz_questions AS q
  WHERE q.id = NEW.question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'T9: 답안의 문항을 읽을 수 없다 (question_id=%). 통과시키지 않는다',
      NEW.question_id;
  END IF;

  IF v_q_contest_id IS DISTINCT FROM v_contest_id THEN
    RAISE EXCEPTION 'T9: 다른 대회의 문항에는 답할 수 없다 (공고 2.2절 4번). 응시 대회=%, 문항 대회=%',
      v_contest_id, v_q_contest_id;
  END IF;

  -- ④ 그 문항이 이 응시에 보여 준 문항인가 (공고 2.2절 7번)
  IF NOT (NEW.question_id = ANY (v_question_order)) THEN
    RAISE EXCEPTION 'T9: 이 응시에 보여 주지 않은 문항에는 답할 수 없다 (공고 2.2절 7번). question_id=%',
      NEW.question_id;
  END IF;

  RETURN NEW;
END;
$$;


-- ---------------------------------------------------------------------
-- 3-나. 제출 RPC 함수 (DESIGN 10.1절·5.6.2절) 〔2026-12-05 추가〕
-- ---------------------------------------------------------------------
-- 【왜 함수로 만드나】 PostgREST 는 여러 문장을 **한 트랜잭션으로 묶지 못한다.** 요청 1건이
--   문장 1개이고 트랜잭션 1개다. 그래서 「답안을 넣고 제출 시각을 쓴다」를 두 요청으로
--   쪼개면 **한쪽만 남는 상태**가 생긴다. 함수 하나로 만들면 호출이 문장 하나이므로
--   그 안의 모든 일이 **한 트랜잭션**이 된다.
--
-- 【public 에 두는 까닭과 그 대가】 DESIGN 5.6.2절은 「public 에 함수를 만들지 않는다」로
--   정했다 — PostgREST 가 public 의 함수를 /rest/v1/rpc/… 로 노출하기 때문이다. 그런데
--   supabase-js 가 부를 수 있는 함수는 **노출된 스키마**에 있어야 하므로 qz_internal 에
--   두면 서버가 부를 수 없고, 그 스키마를 노출하면 5.6.2절의 뜻이 더 크게 깨진다.
--   그래서 **public 에 두고 EXECUTE 를 service_role 하나에만 준다**(7-1-나).
--   이 함수는 트리거가 아니므로 EXECUTE 검사가 실제로 걸린다.
--   → TEST-PLAN E30(권한 상태) · E31($PUB 으로 RPC 호출이 거부되는지)
--
-- 【오류 코드】 서버가 「막힘」과 그 밖의 오류를 **가릴 수 있게** SQLSTATE 를 나눈다.
--     QZ001  이미 제출한 응시          ← 서버는 **이것만** 「막힘: 이미 냈음」으로 바꾼다
--     QZ002  응시를 읽을 수 없음
--     QZ003  보낸 답안 배열이 어긋남 (개수 불일치·중복 문항·점수 범위)
--     QZ004  이 응시의 문항이 아니거나 답이 1~4 가 아니다
--   그 밖의 오류는 **그대로 올린다** — 기본 키 중복(23505, qz_responses_pkey)과 트리거의
--   P0001(T6·T7·T9)을 「막힘」으로 바꾸지 않는다 (DESIGN 10.1절 4번의 표).
--   〔확인 전〕 사용자 정의 SQLSTATE 가 PostgREST 를 지나 그대로 오는지 확인하지 않았다.
CREATE OR REPLACE FUNCTION public.qz_submit_attempt(
  p_attempt_id   uuid,
  p_question_ids uuid[],
  p_choices      smallint[],
  p_raw_score    smallint
)
  RETURNS TABLE (
    out_submitted_at    timestamptz,
    out_score           smallint,
    out_is_late         boolean,
    out_elapsed_seconds integer
  )
  LANGUAGE plpgsql
  SECURITY INVOKER                       -- 바꾸지 않는다 (트리거 함수와 같은 까닭)
  SET search_path = pg_catalog, public   -- 바꾸지 않는다
AS $$
DECLARE
  v_contest_id     uuid;
  v_question_order uuid[];
  v_submitted_at   timestamptz;
  v_n              integer;
  v_bad            integer;
BEGIN
  -- ① 응시 행을 잠근다. 같은 응시에 대한 **다른 제출은 이 줄에서 기다린다.**
  --    잠금은 함수가 끝날 때까지(= 트랜잭션이 끝날 때까지) 쥐고 있다.
  SELECT a.contest_id, a.question_order, a.submitted_at
    INTO v_contest_id, v_question_order, v_submitted_at
  FROM public.qz_attempts AS a
  WHERE a.id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '제출: 응시를 읽을 수 없다 (attempt_id=%)', p_attempt_id
      USING ERRCODE = 'QZ002';
  END IF;

  -- ② 이미 제출했으면 여기서 끝낸다 (공고 2.2절 4번)
  IF v_submitted_at IS NOT NULL THEN
    RAISE EXCEPTION '제출: 이미 제출한 응시다 (submitted_at=%)', v_submitted_at
      USING ERRCODE = 'QZ001';
  END IF;

  -- ③ 보낸 배열의 모양을 본다
  v_n := coalesce(array_length(p_question_ids, 1), 0);
  IF v_n <> coalesce(array_length(p_choices, 1), 0) THEN
    RAISE EXCEPTION '제출: 문항 수와 답 수가 다르다 (문항 %, 답 %)',
      v_n, coalesce(array_length(p_choices, 1), 0) USING ERRCODE = 'QZ003';
  END IF;
  IF (SELECT count(DISTINCT q) FROM unnest(p_question_ids) AS q) <> v_n THEN
    RAISE EXCEPTION '제출: 같은 문항이 두 번 들어 있다' USING ERRCODE = 'QZ003';
  END IF;
  IF p_raw_score IS NULL
     OR p_raw_score < 0
     OR p_raw_score > coalesce(array_length(v_question_order, 1), 0) THEN
    RAISE EXCEPTION '제출: 점수가 범위를 벗어났다 (raw_score=%, 문항 수=%)',
      p_raw_score, coalesce(array_length(v_question_order, 1), 0) USING ERRCODE = 'QZ003';
  END IF;

  -- ④ 문항마다 — 이 응시의 대회 문항인가, question_order 에 든 문항인가, 답이 1~4 인가.
  --    T9 가 행마다 같은 것을 다시 보지만, 여기서 먼저 세어 **몇 건이 어긋났는지** 알린다.
  SELECT count(*) INTO v_bad
  FROM unnest(p_question_ids, p_choices) AS t(qid, ch)
  WHERE t.qid IS NULL
     OR t.ch IS NULL OR t.ch < 1 OR t.ch > 4
     OR NOT (t.qid = ANY (v_question_order))
     OR NOT EXISTS (
          SELECT 1 FROM public.qz_questions AS q
          WHERE q.id = t.qid AND q.contest_id = v_contest_id
        );
  IF v_bad > 0 THEN
    RAISE EXCEPTION '제출: 이 응시의 문항이 아니거나 답이 1~4 가 아닌 것이 %건 있다', v_bad
      USING ERRCODE = 'QZ004';
  END IF;

  -- ⑤ 답안을 넣는다. **이 자리에서 submitted_at 은 아직 NULL** 이므로 T9 가 통과시킨다.
  --    T9 도 응시 행을 FOR UPDATE 로 잠그지만 ①에서 같은 트랜잭션이 이미 쥐고 있어
  --    그냥 지나간다. 답이 하나도 없으면(배열이 비면) 0행을 넣고 T9 는 돌지 않는다.
  INSERT INTO public.qz_responses (attempt_id, question_id, choice)
  SELECT p_attempt_id, t.qid, t.ch
  FROM unnest(p_question_ids, p_choices) AS t(qid, ch);

  -- ⑥ 제출 시각과 점수를 쓴다. 지각이면 0점 (공고 2.2절 5번).
  --    지각 판정과 submitted_at 이 **같은 문장의 같은 now()** 를 쓴다.
  --    생성 열 `is_late` 와 **같은 식**이다 — `floor()` 를 쓰지 않는다 〔2026-12-08 바로잡음〕.
  --    버린 초로 견주면 300.7초 제출이 0점이 아니라 제 점수를 받아, `is_late = false` 와
  --    맞물려 순위표에까지 들어간다.
  UPDATE public.qz_attempts AS a
     SET submitted_at = now(),
         score = CASE
                   WHEN extract(epoch FROM (now() - a.started_at)) > 300 THEN 0
                   ELSE p_raw_score
                 END
   WHERE a.id = p_attempt_id
     AND a.submitted_at IS NULL
  RETURNING a.submitted_at, a.score, a.is_late, a.elapsed_seconds
       INTO out_submitted_at, out_score, out_is_late, out_elapsed_seconds;

  IF NOT FOUND THEN
    -- ①의 잠금 때문에 여기에 닿지 않아야 한다. 닿았다면 전제가 깨진 것이므로
    -- **예외로 끝내 ⑤의 INSERT 까지 되돌린다.** 답안만 저장된 상태를 만들지 않는다.
    RAISE EXCEPTION '제출: 갱신된 응시가 0건이다. 전체를 되돌린다 (attempt_id=%)', p_attempt_id
      USING ERRCODE = 'QZ001';
  END IF;

  RETURN NEXT;
END;
$$;

COMMENT ON FUNCTION public.qz_submit_attempt(uuid, uuid[], smallint[], smallint) IS
  '제출을 한 트랜잭션으로 처리한다. EXECUTE 는 service_role 에만 있다 (DESIGN 10.1절)';


-- ---------------------------------------------------------------------
-- 4. 트리거 연결
-- ---------------------------------------------------------------------
-- 같은 표·같은 때의 BEFORE 트리거는 **이름의 알파벳 순서**로 실행된다.
--   qz_questions UPDATE : t3_… → t5_…  (때 검사가 먼저)
--   qz_attempts  UPDATE : t6_… → t7_…
--   qz_responses        : t8_(UPDATE/DELETE) 과 t9_(INSERT) 는 **때가 달라** 겹치지 않는다

CREATE OR REPLACE TRIGGER t1_contest_insert_guard
  BEFORE INSERT ON public.qz_contests
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t1_contest_insert_guard();

CREATE OR REPLACE TRIGGER t2_contest_update_guard
  BEFORE UPDATE ON public.qz_contests
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t2_contest_update_guard();

CREATE OR REPLACE TRIGGER t3_question_before_start_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.qz_questions
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t3_question_before_start_guard();

CREATE OR REPLACE TRIGGER t4_profile_role_immutable
  BEFORE UPDATE ON public.qz_profiles
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t4_profile_role_immutable();

CREATE OR REPLACE TRIGGER t5_question_approval_guard
  BEFORE INSERT OR UPDATE ON public.qz_questions
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t5_question_approval_guard();

CREATE OR REPLACE TRIGGER t6_attempt_update_guard
  BEFORE UPDATE ON public.qz_attempts
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t6_attempt_update_guard();

CREATE OR REPLACE TRIGGER t7_attempt_leave_count_guard
  BEFORE UPDATE ON public.qz_attempts
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t7_attempt_leave_count_guard();

CREATE OR REPLACE TRIGGER t8_response_immutable
  BEFORE UPDATE OR DELETE ON public.qz_responses
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t8_response_immutable();

CREATE OR REPLACE TRIGGER t9_response_insert_guard
  BEFORE INSERT ON public.qz_responses
  FOR EACH ROW EXECUTE FUNCTION qz_internal.t9_response_insert_guard();


-- ---------------------------------------------------------------------
-- 5. RLS 를 켠다 (DESIGN 5.2절 1)단계)
-- ---------------------------------------------------------------------
-- 정책은 **단 하나도 만들지 않는다.** RLS 가 켜지고 정책이 없으면 기본은 「보이는 행 0개」다.
-- 외부인이 봐야 하는 대회 목록·순위표도 RLS 로 열지 않고, 서버가 열을 골라 내려보낸다
-- (DESIGN 5.3절). 공개 읽기 정책이 없어야 정답 열이 새지 않는다.
-- → TEST-PLAN E2(RLS 켜짐), E3(정책 0건)

ALTER TABLE public.qz_profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qz_contests  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qz_attempts  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qz_responses ENABLE ROW LEVEL SECURITY;


-- ---------------------------------------------------------------------
-- 6. 테이블 권한 (DESIGN 5.2절 2)·3)·4)단계)
-- ---------------------------------------------------------------------
-- 6)과 7)은 **같은 작업에서** 실행한다. 회수만 하고 부여를 잊으면 앱이 전부 멈춘다
-- (DESIGN 5.2절 주의 5).

-- 6-1. PUBLIC·anon·authenticated 의 테이블 권한 회수
--   〔2026-12-05 조회〕 public 스키마의 테이블 기본 권한은 만든 롤에 따라 갈린다.
--     postgres 가 만들면       → anon=Dxtm, authenticated=Dxtm, service_role=Dxtm
--     supabase_admin 가 만들면 → 세 롤 모두 arwdDxtm (전부)
--   D=TRUNCATE 가 섞여 있고 **TRUNCATE 는 RLS 가 막지 못한다.** 표 단위 명령이라 정책의
--   적용 대상이 아니다. 이 권한에 대해서는 이 REVOKE 가 유일한 방어다(DESIGN 5.1절).
--   PUBLIC 은 보험이다 — 조회에서 테이블 기본 권한에 PUBLIC 항목은 없었다.
-- → TEST-PLAN E4
REVOKE ALL ON public.qz_profiles, public.qz_contests, public.qz_questions,
              public.qz_attempts, public.qz_responses
  FROM PUBLIC, anon, authenticated;

-- 6-2. service_role 에 표별 권한을 **명시적으로** 준다
--   〔2026-12-05 조회〕 postgres 가 만든 표는 service_role 에도 Dxtm 만 준다. 곧
--   SELECT·INSERT·UPDATE·DELETE 가 없어 서버가 아무것도 못 한다.
--   service_role 의 BYPASSRLS(rolbypassrls=true, 조회로 확인)는 **RLS 만 우회하고
--   테이블 권한을 대신하지 못한다.**
--   TRUNCATE·REFERENCES·TRIGGER·MAINTAIN 은 주지 않는다. 서버가 쓸 일이 없다.
--   기본 키가 uuid 라 시퀀스가 없으므로 시퀀스 GRANT 는 필요 없다.
-- → TEST-PLAN E14
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.qz_profiles, public.qz_contests, public.qz_questions,
     public.qz_attempts, public.qz_responses
  TO service_role;

-- 6-3. 앞으로 만들 표의 기본값 (보험)
--   이 명령은 **그 명령을 실행한 롤이 앞으로 만드는** 객체에만 적용된다. 그래서 이 한 줄로
--   전부 닫혔다고 보지 않는다. 의지하는 것은 표마다 명시한 6-1 의 REVOKE 이고,
--   **표를 하나 더할 때마다 6-1·6-2 두 줄을 함께 적는다**(DESIGN 5.2절 주의 1·6).
-- → TEST-PLAN E13
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;


-- ---------------------------------------------------------------------
-- 7. 함수 실행 권한 (DESIGN 5.2절 5)·6-나)단계)
-- ---------------------------------------------------------------------

-- 7-1. public 스키마의 함수 EXECUTE 를 닫는다
--   〔2026-12-05 조회〕 public 스키마에 함수가 하나 있었다 — public.rls_auto_enable().
--   그 proacl 이 **NULL**, 곧 기본값이었다. 기본값의 뜻은 「PUBLIC 에게 EXECUTE」이고
--   anon·authenticated 에 개별로 부여된 것이 아니다. 그 두 롤에서만 회수하면 PUBLIC
--   경로가 남아 **아무것도 막히지 않는다.** public 스키마에는 PUBLIC 에게 USAGE 가 있다
--   (ACL 의 `=U`). 그래서 **PUBLIC 을 반드시 함께 적는다.**
--   〔미확인〕 PUBLIC 회수가 PostgREST 내부 롤(authenticator 등)에 영향을 주는지는
--   확인하지 않았다 → 이 줄을 적용한 직후 TEST-PLAN E18(Auth 로그인)을 돌린다.
-- → TEST-PLAN E8·E15·E15-참·E18
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- 7-1-나. 제출 RPC 함수의 EXECUTE 〔2026-12-05 추가〕
--   위 ALL FUNCTIONS 회수가 이 함수에도 걸린다(3-나절에서 먼저 만들었으므로). 그래도
--   **이름을 들어 한 번 더 회수**하고 service_role 에만 부여한다 — 이 한 줄이 「public 에
--   함수를 둔 대가」를 치르는 자리다(DESIGN 5.6.2절). 서명을 정확히 적어야 걸린다.
--   **부여를 빠뜨리면 제출이 전부 실패한다** (E14 와 같은 종류의 고장).
-- → TEST-PLAN E30·E31
REVOKE EXECUTE ON FUNCTION public.qz_submit_attempt(uuid, uuid[], smallint[], smallint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qz_submit_attempt(uuid, uuid[], smallint[], smallint)
  TO service_role;

-- 7-2. qz_internal 함수의 EXECUTE 를 회수한다 — DESIGN 5.2절 6-나)
--   【순서 주의】 `ALL FUNCTIONS IN SCHEMA` 는 **그 명령을 실행하는 시점에 그 스키마에
--   있는 함수**에만 걸린다. 그래서 이 한 줄은 3절(T1~T8 함수 생성)보다 **뒤에** 있어야
--   한다. 거꾸로 스키마 자체의 권한 회수와 `ALTER DEFAULT PRIVILEGES` 는 함수 생성
--   **전**에 해야 효과가 있으므로 0절에 두었다(DESIGN 5.2절 6-가).
--   회수 대상·내용은 설계 그대로다.
-- → TEST-PLAN E10·E15
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA qz_internal FROM PUBLIC, anon, authenticated;

-- 7-3. 〔확인할 것〕 트리거가 service_role 접속에서도 실행되려면 그 롤에 이 스키마의
--   USAGE 가 필요할 수 있다. 막히면 아래 한 줄을 더한다
--   (anon·authenticated 에는 주지 않는다). 지금은 **넣지 않는다** — 필요 없는 권한을
--   미리 주지 않고, 막히는지 먼저 본다 (TEST-PLAN E9).
--
--   GRANT USAGE ON SCHEMA qz_internal TO service_role;


-- =====================================================================
-- ▲▲▲ 1부 끝 ▲▲▲
--
-- 여기서 멈추고 TEST-PLAN **E1**(service_role 이 RLS 를 우회하는지)과
-- **E14**(service_role 에 4권한이 들어갔는지), **E9**(트리거가 실행되는지),
-- **E18**(PUBLIC EXECUTE 회수 뒤 Auth 로그인), **E13**(회수 뒤에도 DDL 이 되는지),
-- **E30**(제출 RPC 함수의 EXECUTE 가 service_role 에만 있는지)을 돌린다. **E13 을 뺄 수 없다** 〔2026-12-05 추가〕 — 7-1 의 REVOKE 는 ensure_rls 가 부르는
-- public.rls_auto_enable() 에도 걸린다. 그 뒤로 DDL 이 되는지 보는 시험은 E13 하나뿐이고,
-- 깨졌다면 우리 앱만이 아니라 **이 프로젝트의 모든 DDL 이 함께 막힌다**
-- (DESIGN 5.2절 주의 7).
--
-- **E1 에는 전제가 있다** — qz_contests.setter_id → qz_profiles.user_id → auth.users.id 로
-- 외래 키가 이어지므로, Auth 계정과 qz_profiles 행이 없으면 INSERT 가 외래 키에 막힌다.
-- 그 실패는 RLS 우회 실패가 아니다 (TEST-PLAN 1절 주의, E1).
--
-- 그 여섯이 지나간 뒤에 아래 2부를 **따로** 실행한다.
-- DESIGN 5.2절 주의 2: 「FORCE RLS 는 맨 마지막에. 그 앞에 서버가 정상으로 읽고 쓰는 것을
-- 확인해야, 막혔을 때 원인이 이 한 줄임을 알 수 있다.」
-- =====================================================================


-- ---------------------------------------------------------------------
-- 8. [2부 — 따로 실행] 표 소유자에게도 RLS 를 적용한다 (DESIGN 5.2절 7)단계)
-- ---------------------------------------------------------------------
-- BYPASSRLS 속성은 FORCE RLS 보다 우선하고, 2026-12-05 조회에서 service_role·postgres·
-- supabase_read_only_user 가 모두 rolbypassrls=true 였다. 그래서 이 줄을 켜도 서버와
-- SQL 편집기·MCP 조회가 막히지 않을 것으로 본다. **다만 확인한 것은 롤 속성뿐이고,
-- FORCE RLS 를 켠 상태를 실제로 때려 본 적은 없다 → 미확인**
-- (DESIGN 5.8.3절 가정 2-보강, TEST-PLAN E11).
-- 막히면 **적용하지 않고** 그 사실을 DESIGN 에 적는다. 임의로 정책을 만들지 않는다.

ALTER TABLE public.qz_profiles  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_contests  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_questions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_attempts  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_responses FORCE ROW LEVEL SECURITY;


-- =====================================================================
-- 9. 적용 뒤 확인 질의 (SELECT 뿐. 실행은 사람이 한다)
-- =====================================================================
-- 아래는 TEST-PLAN E군의 조회다. 이 파일을 돌릴 때 함께 실행되지 않게 주석으로 둔다.
--
-- E2  RLS 켜짐:
--   SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
--   WHERE relname LIKE 'qz\_%' AND relkind = 'r' ORDER BY relname;
--
-- E3  정책 0건:
--   SELECT count(*) FROM pg_policies WHERE tablename LIKE 'qz\_%';
--
-- E4  PUBLIC·anon·authenticated 권한 0건 (D=TRUNCATE 잔존 여부 포함):
--   SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants
--   WHERE table_schema = 'public' AND table_name LIKE 'qz\_%' ORDER BY grantee, table_name;
--   SELECT relname, relacl FROM pg_class WHERE relname LIKE 'qz\_%' ORDER BY relname;
--
-- E14 service_role 의 4권한 20칸이 모두 true:
--   SELECT t AS tbl, p AS priv, has_table_privilege('service_role', 'public.' || t, p) AS ok
--   FROM unnest(array['qz_profiles','qz_contests','qz_questions','qz_attempts','qz_responses']) t,
--        unnest(array['SELECT','INSERT','UPDATE','DELETE']) p ORDER BY t, p;
--
-- E15 함수 EXECUTE 에 PUBLIC 항목이 남지 않았는지 (proacl 이 NULL 이면 회수 안 된 것):
--   SELECT n.nspname, p.proname, p.proacl FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace
--   WHERE n.nspname IN ('public', 'qz_internal') ORDER BY n.nspname, p.proname;
--
-- E16 T1~T9 의 search_path 고정과 SECURITY INVOKER 유지:
--   SELECT proname, proconfig, prosecdef FROM pg_proc
--   WHERE pronamespace = 'qz_internal'::regnamespace ORDER BY proname;
--   기대: proconfig 에 search_path=pg_catalog, public / prosecdef = false (9개 모두)
--
-- E30 제출 RPC 함수의 EXECUTE 와 고정 설정:
--   SELECT p.oid::regprocedure, p.proacl, p.prosecdef, p.proconfig,
--          has_function_privilege('anon',          p.oid, 'EXECUTE') AS anon_ok,
--          has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_ok,
--          has_function_privilege('service_role',  p.oid, 'EXECUTE') AS svc_ok
--   FROM pg_proc p WHERE p.oid = 'public.qz_submit_attempt(uuid,uuid[],smallint[],smallint)'::regprocedure;
--   기대: anon_ok=false, auth_ok=false, svc_ok=true, prosecdef=false,
--         proconfig 에 search_path=pg_catalog, public
--
-- E17 보안·성능 어드바이저: Supabase MCP get_advisors 로 본다.
-- =====================================================================

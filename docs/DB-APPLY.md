# DB 적용 지침서 — `db/schema.sql` 을 Supabase 에 올리는 순서

기준 문서: `db/schema.sql`(993줄), `docs/DESIGN.md` 18판 5.2절, `docs/TEST-PLAN.md` 16판 E군 36건,
공고 2.7.1항·2.7.2항. 작성 2026-12-09.

> **이 문서는 실행 기록이 아니라 실행 계획이다.** 2026-12-09 현재 **적용 전**이고,
> 표를 하나도 만들지 않았다. 클로드는 이 문서를 쓰는 동안 **SQL 을 한 줄도 실행하지
> 않았다** — Supabase MCP 는 `read_only=true` 로 두었고 조회조차 보내지 않았다.
> 아래의 「예상」은 전부 `db/schema.sql` 과 `TEST-PLAN` 을 **읽어서** 적은 것이며,
> 실행한 결과가 아니다. 실행한 사람이 「실제」 칸을 채우고 `TEST-PLAN` 의 상태를 고친다.

---

## 0. 구간 지도 — 어디부터 어디까지 붙여 넣는가

`db/schema.sql` 을 **한 번에 다 돌리지 않는다.** 파일 머리말(20~27줄)이 정한 2부 구성이다.

| 덩이 | 붙여 넣을 줄 | 실행되는 줄 | 무엇 |
|---|---|---|---|
| **1부** | **1 ~ 913** | 487줄 (실제 실행은 56~902줄) | 스키마·표 5개·인덱스·트리거 함수 10개·트리거 연결 9개·RLS 켜기·테이블 권한·함수 EXECUTE |
| **2부** | **934 ~ 950** | 5줄 (943~947줄) | `FORCE ROW LEVEL SECURITY` 5줄뿐 |
| 9절 | 951 ~ 993 | **0줄 (전부 주석)** | 적용 뒤 확인 질의. 붙여 넣어도 아무 일도 하지 않는다 |

1부의 절별 내역:

| 절 | 줄 | 실행 줄 | 무엇 |
|---|---|---|---|
| 0 | 43~65 | 4 | `qz_internal` 스키마와 그 권한 회수. 〔2026-12-09 고침 — 「확장」으로 적었으나 **`CREATE EXTENSION` 이 한 줄도 없다.** 46~48줄이 `gen_random_uuid()` 가 `pg_catalog` 로 해석되므로 확장을 설치하지 않는다고 적는다〕 |
| 1 | 66~214 | 89 | 표 5개와 제약 |
| 2 | 215~231 | 6 | 인덱스 |
| 3 | 232~767 | 339 | 트리거 함수 T1~T9 + 제출 RPC |
| 4 | 768~812 | 27 | 트리거 연결 9개 |
| 5 | 813~827 | 5 | `ENABLE ROW LEVEL SECURITY` ×5 |
| 6 | 828~867 | 9 | 테이블 권한 회수·부여 |
| 7 | 868~902 | 8 | 함수 EXECUTE 회수·부여 |

### 0.1 1부를 `BEGIN;` … `COMMIT;` 로 **직접** 감싼다

〔2026-12-09 고침 — 그 전에는 「SQL 편집기가 암묵적 트랜잭션으로 돌린다」고 단정했는데,
**근거를 찾지 못한 추측**이었다. 아래로 바로잡는다〕

**확인된 것 (PostgreSQL 공식 문서 17판 53.2.2.1절 「Multiple Statements in a Simple Query」)**

- 한 Query 메시지에 세미콜론으로 여러 문장이 들어오면 「those statements are executed as
  a single transaction」이다. 구현은 **암묵적 트랜잭션 블록**이고, 「unless explicit
  transaction control commands are included」라는 단서가 붙는다.
- 오류가 나면 그 블록은 **암묵적 롤백**으로 닫힌다 — 문서의 예가 「the divide-by-zero
  failure in the SELECT will force rollback of the first INSERT」다. 실행은 「stops at the
  first error」로 멈추고 뒤 문장은 아예 시도되지 않는다.
- 문장 안에 `BEGIN` 이 있으면 「it starts a regular transaction block」이고, 그 블록은
  **명시적 `COMMIT`·`ROLLBACK` 으로만** 끝난다.

**확인하지 못한 것 — 이것이 추측이었던 자리다**

> **Supabase SQL 편집기가 붙여 넣은 전체를 「한 Query 메시지」로 보내는지는 확인하지
> 못했다.** 공식 Supabase 문서에서 편집기의 문장 전송 방식·트랜잭션 처리를 적은 쪽을
> 찾지 못했다. 편집기가 문장을 쪼개어 따로 보내면 위 공식 규칙이 걸리지 않고, 1부가
> 중간에서 실패했을 때 **앞선 DDL 이 남는다.** 편집기 안에서 `BEGIN`·`COMMIT`·`ROLLBACK`
> 이 듣는다는 제3자 보고는 있으나 공식 근거가 아니다.

> **편집기는 「마지막으로 줄을 돌려주는 문장」의 결과 하나만 보여 준다** 〔2026-12-10 확인 — E1 1판에서 `SELECT` 를 셋으로 쪼갰더니 앞의 둘이 화면에서 사라졌다. `EVIDENCE-DB.md` ⑪ 라〕. 그러므로 **한 묶음에서 보고 싶은 것은 마지막 한 `SELECT` 에 모아야 한다.** 2부(934~950) 뒤 확인도 그렇게 짠다.

**그래서 추측에 기대지 않는다.** 편집기가 어떻게 보내든 결과가 같아지도록 **직접
감싼다.** 1부 앞에 `BEGIN;` 한 줄, 뒤에 `COMMIT;` 한 줄을 붙인다. 그러면 53.2.2.1절의 「`BEGIN` 이 있으면 regular transaction block 이 된다」가
적용되어 **전부 되거나 전부 안 되는 것이 PostgreSQL 쪽에서 보장된다.**

> **이것은 이미 있는 것을 덧붙이는 것이 아니다.** `db/schema.sql` 에는 트랜잭션 구문이
> **하나도 없다** — `COMMIT`·`ROLLBACK`·`START TRANSACTION`·`SET TRANSACTION`·`SAVEPOINT`
> 가 **각 0회**다. 파일에 `BEGIN` 이 10번 나오지만 **전부 PL/pgSQL 함수 본문**
> (`AS $$ BEGIN … END $$`, 또는 `DECLARE` 뒤)이고 트랜잭션 제어가 아니다. 세미콜론이
> 붙은 `BEGIN;` 꼴은 **0개**이고, 함수 본문 **밖**의 `BEGIN` 도 **0개**다. `COMMIT` 이
> 하나도 없으니 트랜잭션 쌍이 있을 수 없다. `npm run scan:dbapply` 가 이 여덟 가지를
> 매번 다시 세고, 뽑아낸 `part1.sql` 의 최상위 `BEGIN`·`COMMIT` 이 **각각 하나뿐**임도
> 함께 센다 — 중복이 생기면 그 자리에서 실패로 나온다.

1부에 **트랜잭션 안에서 돌 수 없는 문장이 없음**을 확인했다 —
`CONCURRENTLY`·`VACUUM`·`CREATE DATABASE`·`CREATE TABLESPACE`·`ALTER SYSTEM`·`REINDEX`·
`CLUSTER` 가 **전부 0건**이다(`npm run scan:dbapply` 가 매번 다시 센다). 1부의 최상위
문장은 `CREATE SCHEMA` 1 · `CREATE TABLE` 5 · `CREATE INDEX` 3 · `CREATE OR REPLACE
FUNCTION` **10** · `CREATE OR REPLACE TRIGGER` 9 · `ALTER TABLE` 5 · `ALTER DEFAULT
PRIVILEGES` 3 · `GRANT` 2 · `REVOKE` 8 · `COMMENT ON` 8 뿐이다.
〔2026-12-09 고침 — `CREATE OR REPLACE FUNCTION` 을 **5** 로 적어 두었는데, 세던 프로그램이
`$$` 를 **줄 맨 앞에서만** 찾아 20개 가운데 10개만 보았고, 그래서 함수 본문 안의 줄을
최상위로 세고 함수 절반을 놓쳤다. 실제는 트리거 함수 9개 + RPC 1개 = **10개**다〕

**DDL 이 되돌려지는지**는 PostgreSQL 위키의 「Transactional DDL in PostgreSQL」이 `CREATE
TABLE` → `ROLLBACK` → 표가 사라지는 예로 보이지만, **매뉴얼 본문에서 그 문장을 찾지는
못했다**(protocol-flow 53.2.4절은 「a few DDL commands (such as `CREATE DATABASE`) that
cannot be executed inside a transaction block」이라고만 적는다 — 나머지는 된다는 뜻으로
읽히지만 되돌림을 명시하지는 않는다). 그래서 **이 지침서는 그 성질에 기대어 판정하지
않는다.** 실패했으면 추측하지 말고 아래를 돌려 **실제 상태를 눈으로 본다.**

```sql
ROLLBACK;  -- 오류가 났으면 먼저 이것부터. 이미 닫혔으면 경고만 나고 해롭지 않다
SELECT (SELECT count(*) FROM pg_class
         WHERE left(relname, 3) = 'qz_' AND relkind = 'r')         AS 표,
       (SELECT count(*) FROM pg_proc
         WHERE pronamespace = 'qz_internal'::regnamespace)         AS 함수,
       (SELECT count(*) FROM pg_namespace WHERE nspname = 'qz_internal') AS 스키마,
       (SELECT count(*) FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
         WHERE left(c.relname, 3) = 'qz_' AND NOT tg.tgisinternal) AS 트리거;
```

> **트리거는 반드시 `tgrelid` 로 표에 한정해 센다** 〔2026-12-09 고침 — 그 전에는
> `pg_trigger WHERE NOT tgisinternal` 만 썼는데, 그것은 **데이터베이스 전체**를 세어
> `auth`·`storage`·`realtime` 에 있는 Supabase 자신의 트리거까지 넣는다. 실제로 그렇게
> 세어 **21** 이 나왔고, 우리 것만 세면 **9** 다. 표 조건도 `left(relname, 3) = 'qz_'` 로
> 바꿨다 — `LIKE 'qz\_%'` 는 백슬래시 처리에 기대므로 덜 또렷하다〕

- **0 / 0 / 0 / 0** → 되돌아갔다. 적용 전 상태 그대로이니 원인을 고친 뒤 1부를 다시 돌린다.
- **그 밖의 어떤 수** → **반쯤 적용됐다.** 더 돌리지 말고 그 수를 적어 제출자에게 알린다.
  임의로 `DROP` 하지 않는다 — 무엇이 남았는지가 원인을 가리는 단서다.

### 0.2 1부의 실행 순서를 다시 대조한 결과 〔2026-12-09〕

`db/schema.sql` 과 줄 단위로 맞대어, **의존관계가 순서를 어기지 않는지** 보았다.
최상위 문장(함수 본문 밖)은 **220줄**이고, 나머지 267줄은 함수 10개의 본문이다.

| 보아야 할 순서 | 실제 | 판정 |
|---|---|---|
| 스키마가 함수보다 먼저 | `CREATE SCHEMA` 56줄 → 첫 함수 254줄 | 맞다 |
| 스키마 권한 회수가 **함수 생성 전** | `REVOKE ALL ON SCHEMA` 57줄, `ALTER DEFAULT PRIVILEGES` 61줄 → 함수 254줄 | 맞다. `ALTER DEFAULT PRIVILEGES` 는 **앞으로 만들** 함수에만 걸리므로 반드시 먼저여야 한다 |
| 표가 인덱스보다 먼저 | 표 72~210줄 → 인덱스 219~227줄 | 맞다 |
| 함수가 트리거보다 먼저 | 9개 모두 정의 줄 < 트리거 줄 (254<777, 280<781, 320<785, 361<789, 384<793, 484<797, 532<801, 551<805, 572<809) | 맞다 |
| 트리거가 가리키는 함수가 다 있다 | 트리거 9개가 쓰는 함수 9개 전부 정의됨 | 맞다 |
| 표가 RLS·권한보다 먼저 | 표 72~210줄 → RLS 820줄 → 권한 841줄 | 맞다 |
| **`REVOKE` 가 `GRANT` 보다 먼저** | 표: 841줄 REVOKE → 853줄 GRANT. 함수: 880·890줄 REVOKE → 892줄 GRANT | 맞다. 뒤바뀌면 방금 준 권한을 거둔다 |
| 1부가 데이터를 넣지 않는다 | 함수 본문 밖의 `INSERT`·`UPDATE`·`DELETE`·`TRUNCATE`·`COPY` **0건** (732·741줄의 둘은 `qz_submit_attempt` 본문 안이다) | 맞다. 스키마 정의뿐이다 |

**불일치·누락으로 찾아 고친 것** — 0절 설명(「확장」이라 적었으나 `CREATE EXTENSION` 이
없다), 0단계의 롤 존재 조회 누락(위), 그리고 이 지침서의 검사기가 `$$` 를 **줄 맨 앞만**
세어 10개로 보던 것(실제 짝은 **20개** = 함수 10개 × 2. `AS $$` 가 줄 끝에 오는 꼴이 있다.
결론은 같았으나 세는 방법이 틀렸다).

### 0.3 남은 실행 위험 둘 — 중단 기준에 걸려 있다

**가. `service_role` 에 `qz_internal` 의 USAGE·EXECUTE 가 없다** — **〔2026-12-10 닫혔다. 위험이 아니다〕**

> **E9 를 돌려 답이 나왔다.** `service_role` 은 아홉 함수의 소유자가 아니고
> (`proowner=postgres`), `proacl` 이 `{postgres=X/postgres}` 라 EXECUTE 가 하나도
> 없고, `qz_internal` 의 USAGE 조차 없다. 그런데도 그 롤로 보낸 UPDATE 에서
> **T4·T5·T6·T7·T8 다섯이 모두 발화해 거부했다.** 그러므로 PostgreSQL 은 트리거
> 발화 때 EXECUTE·USAGE 를 **다시 검사하지 않는다.** 909줄의 `GRANT` 는
> **더하지 않는다** — 접근 제한 설계를 그대로 둔다. 증거: `EVIDENCE-DB.md` ⑩.
> 아래 본문은 **적용 전에 적어 둔 그대로** 남긴다(무엇을 모르고 어떻게 판단했는지가
> 보고서의 증거다).

1부는 `qz_internal` 의 권한을 `PUBLIC`·`anon`·`authenticated` 에서 거두고(57줄),
함수 EXECUTE 도 거둔다(902줄). **`service_role` 에 주는 줄은 없다** — 909줄에 주석으로만
있다. `schema.sql` 7-3 이 「막히면 이 한 줄을 더한다」고 적어 둔 자리다.

조사한 것: PostgreSQL 공식 `CREATE TRIGGER` 문서는 **만들 때** 「The user must also have
EXECUTE privilege on the trigger function」이라고만 적고, 발화 때 다시 검사한다고는
적지 않는다. pgsql-hackers 의 논의(2023년 Tom Lane 답글 포함)는 **실행 때는 검사하지
않는다**는 쪽이고, 「run-time 검사를 넣어야 하는가」가 아직 열린 문제라고 적는다.
그러므로 **트리거는 돌 것으로 본다.** 다만 **공식 문서가 그 문장을 적지는 않았으므로
확인 전이고, E9 가 그 시험이다.** 〔2026-12-10 — E9 를 돌렸고 **그 봄이 맞았다.** 위 쪽지 참고〕

`qz_submit_attempt` 본문이 `qz_internal` 을 **한 번도 부르지 않음**을 확인했다. 명시적
함수 호출은 실행 때 권한을 검사하므로, 만약 불렀다면 이 위험이 제출 경로까지 번졌을
것이다. 부르지 않으니 위험은 **트리거 발화에만** 갇혀 있다.

막히면 **임의로 `GRANT` 하지 않고** 909줄이 그 답인지 제출자와 함께 판단한다 —
`service_role` 에 권한을 더하는 것은 접근 제한 설계를 건드리는 일이다(CLAUDE.md 4절).

**나. 880줄이 `public` 의 「모든」 함수에서 EXECUTE 를 거둔다**

> 〔2026-12-10 — **E13·E18 가운데 E13 이 닫혔다.** `CREATE TABLE` 이 성공하고 `ensure_rls` 가 실제로 돌았다(`EVIDENCE-DB.md` ⑨). 판정의 근거였던 **E15 는 `△ 부분`** 이고(⑦), **E18 은 아직 돌리지 않았다** — 비밀번호가 필요하다〕

우리 함수뿐 아니라 **Supabase 자신의 함수**(`rls_auto_enable()` 등)에도 걸린다. 그래서
1부 멈춤에 **E18**(로그인이 되는가)과 **E13**(DDL 이 되는가)이 들어 있다. 이 둘이 막히면
우리 앱만의 문제가 아니므로 되돌리지 말고 알린다. 판정은 **E15**(ACL 전후 비교)로 한다.

## 1. 실행 순서

### 0단계 〔적용 전〕 — 1부를 돌리기 **바로 전에**, 같은 SQL 편집기 창에서

적용 뒤에는 돌릴 수 없는 시험이다. **건너뛰면 영영 못 한다.**

| 시험 | 질의 | 예상 | 어긋나면 |
|---|---|---|---|
| **E21** | `SELECT has_table_privilege('postgres','auth.users','REFERENCES');` | `true` | **중단.** `qz_profiles.user_id` 의 외래 키를 만들 수 없어 1절 첫 `CREATE TABLE` 이 거부되고 1부 전체가 되돌아간다. **임의로 FK 를 빼지 말고 알린다** |
| **E22 ①·①-보강** | `schema.sql` 9절 위의 두 질의 (TEST-PLAN E22) | 생성 열이 실제로 쓰는 **다섯 경로가 모두 `i`(immutable)** — `-`(timestamptz), `extract(text,interval)`, `floor(numeric)`, `int4(numeric)`, `>`(numeric) | 다섯 중 하나라도 `i` 가 아니면 `qz_attempts` 의 생성 열이 거부된다 → DESIGN 4.4절의 대안(보통 열 + 트리거)으로 간다 |
| **E22 ②** | `SELECT current_user, session_user;` | **`postgres`** | 아니면 표·함수의 기본 권한 전제가 갈린다. 중단하고 알린다 |
| **E23 ①** | `SELECT proname, proowner::regrole, proacl FROM pg_proc WHERE pronamespace='public'::regnamespace ORDER BY proname;` | 소유자가 전부 `postgres` | 아닌 함수가 있으면 7절의 `REVOKE` 가 그 함수에 걸리지 않는다. **이 출력이 E15 의 「전」 ACL 이다 — 빠뜨리면 E15 를 판정할 수 없다** |
| **E23 ②** | `SELECT evtname, evtevent, evtowner::regrole, evtenabled FROM pg_event_trigger ORDER BY evtname;` | `ensure_rls` / `ddl_command_end` / `postgres` / 켜짐 | 꺼져 있으면 5절의 `ENABLE ROW LEVEL SECURITY` 가 유일한 방어가 된다. 적어 둔다 |

**TEST-PLAN 에 없는 사전 조회 하나를 더 권한다** 〔2026-12-09 더함 — E군 36건에 더하는 것이
아니고, 번호도 주지 않는다〕. 1부는 `REVOKE … FROM PUBLIC, anon, authenticated` 와
`GRANT … TO service_role` 로 **롤 이름 세 개를 전제**한다. 없는 롤을 가리키면 `REVOKE`·
`GRANT` 는 `ERROR: role "…" does not exist` 로 **실패하고, 명시적 트랜잭션 안이므로 1부가
통째로 되돌아간다.** Supabase 프로젝트에는 늘 있지만, 1부를 통째로 날리는 것보다 한 줄
조회가 싸다.

```sql
SELECT rolname FROM pg_roles
 WHERE rolname IN ('anon', 'authenticated', 'service_role') ORDER BY rolname;
```

기대: **세 줄 모두**. 하나라도 없으면 1부를 돌리지 않고 알린다.

> **E22 ② 를 MCP 조회로 대신할 수 없다.** MCP 접속의 `current_user` 는
> `supabase_read_only_user` 라서, 그 출력을 통과로 적으면 **1부를 돌릴 창과 다른 창을
> 확인한 것**이 된다(TEST-PLAN E22 ② 의 단서). ①·①-보강은 어느 창이든 상관없다.

### 1단계 — Auth 계정 5개를 먼저 만든다

`qz_profiles.user_id` 가 `auth.users(id)` 를 참조하므로 **계정이 먼저 있어야** 3단계에서
역할 행을 넣을 수 있다. 계정 만들기는 1부와 무관하므로 **0단계 전에 해도 된다.**

- e-class 쪽지의 비밀번호 5개 그대로 (P3)
- 가입 확인 메일 끄기 (P7)
- setter 2개 · player 3개 + **역할 없는 계정 1개**(S7 — `qz_profiles` 행을 넣지 않는다)

### 2단계 — **1부 (1~913줄)** 를 `BEGIN;` … `COMMIT;` 로 감싸 돌린다

붙여 넣는 것은 세 덩이다 — `BEGIN;` / 1부 1~913줄 / `COMMIT;`. 까닭은 0.1절에 있다.

**줄을 손으로 세지 않는다.** 아래를 돌리면 `part1.sql` 과 `part2.sql` 을 뽑고, **뽑은
것이 원본과 같은지 그 자리에서 대조**한다 〔2026-12-09 바꿈 — 그 전에는 「맨 앞에 한 줄을
손으로 적는다」고만 적었다. 손으로 세면 문장이 잘리거나 2부가 1부에 섞인다〕.

```powershell
node tests/scan-dbapply.cjs (New-Item -ItemType Directory -Force "$env:TEMP\qz-apply").FullName
```

**「실패 0건」이 아니면 그 파일을 편집기에 붙여 넣지 않는다.** 대조하는 것:

| | 무엇 |
|---|---|
| 글자 단위 | `part1.sql` 의 2~914줄이 원본 1~913줄과 **sha256 까지 같다** |
| 겹침 | 최상위 `BEGIN` **1개** · `COMMIT` **1개** · `ROLLBACK` 0개, 각각 맨 앞·맨 뒤 |
| 본문 보존 | 함수 본문 안의 `BEGIN` **10개**와 `$$` **20개**가 그대로다 |
| 섞임 | 2부에 `$$` 가 없고, 실행 5줄이 모두 `FORCE ROW LEVEL SECURITY` 다 |
| 빠뜨림 | 1부 487 + 2부 5 = 원본 실행 줄 **492** 와 같다 |

폴더를 주지 않으면 임시 폴더에 쓴다. 뽑은 파일은 **저장소에 넣지 않는다** — `db/schema.sql`
하나가 단일 출처이고, 뽑은 것은 언제든 다시 만들 수 있다.

#### 편집기로 옮기는 법 — **반드시 `-Encoding utf8`** 〔2026-12-09 더함〕

뽑은 파일은 **UTF-8(BOM 없음) · LF** 이다. 아래 한 줄이 파일을 그대로 클립보드에 넣는다.
SQL Editor 에서 `Ctrl+V` 로 붙여 넣는다.

```powershell
Get-Content "$env:TEMP\qz-apply\part1.sql" -Raw -Encoding utf8 | Set-Clipboard
```

확인한 것: 파일 36,727자 = 클립보드 36,727자, 글자 단위로 같고 끝이 `COMMIT;` 이다.

> **`-Encoding utf8` 을 빼면 SQL 이 깨진다.** Windows PowerShell 5.1 은 BOM 없는 UTF-8 을
> 시스템 ANSI 코드쪽(한국어는 cp949)으로 읽는다. cp949 는 두 바이트 글자꼴이어서 **선행
> 바이트가 뒤따르는 `0x0A`(줄바꿈)를 제 짝으로 삼켜 버린다.** 그래서 915줄이 **747줄로
> 줄고**, 맨 끝의 `COMMIT;` 이 **바로 앞 `--` 주석 줄에 들러붙어 주석이 된다.** 실제로
> 그렇게 읽혔다 — 끝 줄이 `-- ▲▲▲ 1부 끝 ▲▲▲COMMIT;` 한 줄로 나왔다. **그 상태로 붙여
> 넣으면 트랜잭션이 닫히지 않고**, 삼켜진 줄바꿈마다 그다음 실제 문장도 주석이 된다.
> 파일을 편집기(VS Code·메모장)로 열어 복사하는 것은 괜찮다 — 둘 다 UTF-8 로 읽는다.

> **줄 수를 `Measure-Object -Line` 으로 세지 않는다.** 그것은 **빈 줄을 세지 않아서**
> 915줄을 801로 말한다(빈 줄 114). `(Get-Content … -Encoding utf8).Count` 를 쓴다.

| | 예상 | 어긋나면 |
|---|---|---|
| 전체 | `COMMIT` 까지 오류 없이 끝난다 | 오류 원문을 남기고 **0.1절의 개수 조회로 실제 상태를 본다.** 되돌아갔는지 추측하지 않는다 |
| 경고 | `REVOKE` 에서 `WARNING: no privileges could be revoked for "…"` 가 **나올 수 있다** | **그 자리에서 판정하지 않는다.** 원문만 남기고 4단계의 E15 로 넘긴다 |

> **경고를 보고 멈추지 않는다.** 경고의 뜻은 「이 함수에 대해 지금 롤이 거둘 권한이
> 없었다」인데, 그것이 **거둘 것이 애초에 없어서**(이미 권한이 없던 대상)일 수도 있고
> **소유자가 아니라서 못 거둔 것**일 수도 있다. 둘은 결과가 정반대인데 경고문만으로는
> 가릴 수 없다. 그래서 판정은 **ACL 을 전후로 견주어** 한다(E15).

### 3단계 — `qz_profiles` 행을 넣는다

1부가 끝나야 표가 있다. `qz_profiles` 에는 **INSERT 트리거가 없다**(t4 는 `BEFORE UPDATE`
전용)이므로 막히지 않는다. 넣을 것은 채점용 setter 2 · player 3 과 제출자 깃허브 계정
1개(P13). **역할 없는 계정 1개는 넣지 않는다**(S7).

> 역할은 DB 에서 직접 정한다. 역할을 바꾸는 서버 경로는 0개이고, 한 번 정한 `role` 은
> 트리거 t4 가 `UPDATE` 를 막는다. 잘못 넣으면 **그 행을 지우고 다시 넣어야 한다.**

### 4단계 — **1부 멈춤**: 여섯을 돌리고 지나간다

DESIGN 5.2절 주의 2 가 정한 멈춤이다. **여섯이 지나가기 전에 2부로 가지 않는다.**

| 시험 | 무엇 | 예상 | 실패하면 |
|---|---|---|---|
| **E14** | `service_role` 의 표별 4권한 | **20칸 모두 `true`** | 하나라도 `false` 면 그 표에서 앱이 멈춘다. `BYPASSRLS` 는 테이블 권한을 대신하지 못한다. **중단** |
| **E30** | 제출 RPC 의 EXECUTE | `anon_ok=false` · `auth_ok=false` · **`svc_ok=true`** · `prosecdef=false` · `proconfig` 에 `search_path=pg_catalog, public` · `proacl` 에 `=X/` 없음 | `svc_ok=false` 면 **제출이 전부 실패한다. 중단** |
| **E18** | PUBLIC EXECUTE 회수 **직후** Auth 로그인 | 채점용 계정 1개로 `POST /auth/v1/token?grant_type=password` → 액세스 토큰이 온다 | **막히면 임의로 되돌리지 말고 알린다.** DESIGN 5.2절 「아직 확인하지 않은 것」의 마지막 항목이 이 시험이다 |
| **E13** | 시험용 표를 하나 만들어 본다 | ⑴ **`CREATE TABLE` 자체가 성공** ⑵ `$PUB` 으로 읽히지 않음 ⑶ `relacl` 에 `anon`·`authenticated`·`PUBLIC`(`=` 로 시작) 항목 없음 | ⑴ 이 실패하면 **이 프로젝트의 모든 DDL 이 막힌 것**이다. 7절이 `ensure_rls` 이벤트 트리거를 깨뜨렸는지 보는 **유일한 시험**이다. **임의로 되돌리지 말고 알린다.** ⑶ 이 남아 있으면 표마다 `REVOKE` 를 손으로 적어야 한다 |
| **E9** | 트리거가 `service_role` 접속에서도 도는가 | secret 키로 T4·T5·T6·T7·T8 을 각각 어기는 UPDATE → **전부 거부** | 하나라도 통과하면 규칙이 DB 에서 서지 않는다. **중단** |
| **E1** | `service_role` 이 RLS 를 우회하는가 | `qz_contests` 1건 INSERT + SELECT 가 **된다** | **먼저 오류 문구를 읽는다** — `violates foreign key constraint` 나 `T1:` 로 시작하는 거부는 **전제를 안 갖춘 것이지 RLS 우회 실패가 아니다.** 그 둘을 바로잡은 뒤에도 권한·RLS 오류면 그때 **E1-대**(설계 토대가 무너짐 → 제출자에게 알림) |

#### 4단계에 함께: **E15 — 경고가 아니라 ACL 로 판정한다**

〔2026-12-09 고침 — 그 전에는 「①의 경고가 0건이어야 한다」로 적었다. 경고만으로는
가릴 수 없다는 것을 놓쳤다. TEST-PLAN E15 의 기대도 같이 고쳤다〕

판정은 **적용 전과 적용 후의 ACL 을 견주어** 한다. 경고는 「어디를 더 봐야 하는지」를
가리키는 표지일 뿐, 그 자체가 합격·불합격이 아니다.

1. **「전」** — 0단계 E23 ① 의 출력(`public` 함수의 `proname`·`proowner`·`proacl`).
   `qz_internal` 은 1부에서 처음 생기므로 「전」이 없다. 새 함수의 기본값은
   `proacl = NULL`(= PUBLIC 에게 EXECUTE)이고, 1부 끝의 `REVOKE` 가 그것을 거둬야 한다.
2. **「후」** — 2부 전에 같은 조회를 두 스키마에 돌린다:
   `SELECT n.nspname, p.proname, p.proowner::regrole, p.proacl FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname IN ('public','qz_internal') ORDER BY 1, 2;`
3. **판정** — 「후」만 보고, 우리 것과 남의 것을 **갈라서** 본다.

| 대상 | 통과 조건 | 어기면 |
|---|---|---|
| **우리 함수 10개** — `public.qz_submit_attempt` + `qz_internal.t1`~`t9` | `proacl` 이 **`NULL` 이 아니고**, `=X/` 로 시작하는 PUBLIC 항목도 `anon=X/`·`authenticated=X/` 항목도 **없다** | **실패.** 공고 2.7.1항의 접근 제한이 서지 않았다. 중단하고 알린다 |
| **Supabase 자신의 함수** (예: `public.rls_auto_enable()` — E15-참) | 조건을 걸지 않는다 | PUBLIC 항목이 남아 있으면 「전」의 `proowner` 와 함께 **적어 둔다.** 소유자가 `postgres` 가 아니면 우리가 거둘 수 없는 함수이고, **우리 설계의 실패가 아니다.** E17 어드바이저 출력과 함께 기록한다 |

**경고와 결과를 맞추는 법** — 네 경우뿐이다.

| 경고 | 「후」의 ACL | 뜻 | 적을 것 |
|---|---|---|---|
| 없음 | PUBLIC 없음 | 거둬졌다 | **통과** |
| **있음** | PUBLIC 없음 | 그 `REVOKE` 는 **거둘 것이 없던 공회전**이었다 | **통과.** 경고 원문과 이 판단 근거를 함께 적는다. 경고를 실패로 적으면 멀쩡한 결과를 「막지 못했다」로 오진한다 |
| 없음 | PUBLIC 남음 | 회수가 그 함수에 걸리지 않았다 | 우리 함수면 **실패**. 남의 함수면 적어 둔다 |
| 있음 | PUBLIC 남음 | 소유자가 아니라 못 거뒀다 | 같음. 「전」의 `proowner` 로 까닭을 밝힌다 |

> **E1 의 전제 두 가지**: ① setter 계정이 Auth 에 있고 ② 그 사용자의 `qz_profiles` 행이
> 들어가 있어야 한다. 1·3단계를 건너뛰면 **빈 표에서 외래 키에 막힌다.** INSERT 값은 T1 을
> 만족시켜야 한다 — `starts_at = now() + interval '1 hour'`, `ends_at = starts_at + interval '1 hour'`.
> 이 둘을 모르고 실패를 「RLS 우회 실패」로 적으면 **멀쩡한 설계를 무너졌다고 오진한다.**

### 5단계 — **2부 (934~950줄)** 를 따로 돌린다

`FORCE ROW LEVEL SECURITY` 5줄뿐이다. **4단계의 여섯이 지나간 뒤에만** 돌린다.

| 시험 | 예상 | 실패하면 |
|---|---|---|
| **E11** | 2부를 돌린 뒤 **E1 을 다시** 돌려 서버가 여전히 읽고 쓴다 | **막히면 적용하지 않고**(2부를 되돌리고) 그 사실을 DESIGN 에 적는다. **임의로 정책을 만들지 않는다** |

**2부는 `BEGIN;` 로 감싸지 않는다.** 감싸면 커밋 전에 E11 을 볼 수 없다 — E11 은 앱·MCP
라는 **다른 접속**에서 보는 것이고, 커밋하지 않은 `FORCE RLS` 는 그 접속에 보이지 않는다.
5줄뿐이고 서로 독립이므로 그대로 돌린다. **막혔을 때 되돌리는 명령은 이것이다** 〔2026-12-09
더함 — 그 전에는 「2부를 되돌리고」라고만 적고 명령을 적지 않았다〕:

```sql
ALTER TABLE public.qz_profiles  NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_contests  NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_questions NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_attempts  NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_responses NO FORCE ROW LEVEL SECURITY;
```

되돌린 뒤 E1 을 한 번 더 돌려 **1부 상태로 돌아왔음을 확인**하고, 그 사실을 DESIGN
5.8.3절 가정 2-보강과 TEST-PLAN E11 에 적는다. 정책을 만들어 메우지 않는다.

> 왜 맨 마지막인가: DESIGN 5.2절 주의 2 — 「FORCE RLS 는 맨 마지막에. 그 앞에 서버가
> 정상으로 읽고 쓰는 것을 확인해야, 막혔을 때 원인이 이 한 줄임을 알 수 있다.」
> 2026-12-05 조회에서 `service_role` 의 `rolbypassrls` 가 `true` 였으므로 막히지 않을
> 것으로 보지만, **확인한 것은 롤 속성뿐이고 FORCE RLS 를 켠 상태를 때려 본 적은 없다.**

### 6단계 — 나머지 E군

2부까지 지나가면 아래가 남는다. 순서는 자유다. **E15 는 여기 없다** — 0·2·4단계에 걸쳐 끝난다.

| 묶음 | 시험 | 필요한 것 |
|---|---|---|
| MCP 조회만 | E2 · E3 · E4 · E12 · E16 · E17 | 읽기 전용 MCP 그대로 |
| 조회 + `$PUB` 호출 | E8 · E10 | publishable 키 |
| `$PUB`·토큰으로 REST | E5 · E6 · E7 · E31 | publishable 키 + 로그인 토큰 |
| secret 키로 SQL | E20 · E24 · E25 · E26 · E27 · E28 · E29 · E32 · E33 | 3단계의 역할 행 |
| **앱이 있어야** | E19(A1~A4 재주행) · E34(환경 변수 빈 판으로 6경로) | Vercel 배포 |
| 참고·대안 | E1-대 · E15-참 | 조건부 |

---

## 2. E군 36건 — 어느 단계에서 도는가

| 단계 | 시험 | 수 |
|---|---|---|
| 0단계 〔적용 전〕 | E21 · E22 · E23 | 3 |
| 0·2·4단계 (ACL 을 전후로 견준다) | E15 | 1 |
| 4단계 (1부 멈춤) | E1 · E9 · E13 · E14 · E18 · E30 | 6 |
| 5단계 (2부 직후) | E11 | 1 |
| 6단계 · MCP 조회 | E2 · E3 · E4 · E12 · E16 · E17 | 6 |
| 6단계 · `$PUB`·토큰 | E5 · E6 · E7 · E8 · E10 · E31 | 6 |
| 6단계 · secret SQL | E20 · E24 · E25 · E26 · E27 · E28 · E29 · E32 · E33 | 9 |
| 6단계 · 앱 필요 | E19 · E34 | 2 |
| 조건부 | E1-대 · E15-참 | 2 |
| | **합계** | **36** |

---

## 3. 중단 기준 — 멈추고 제출자에게 알릴 것

고치려 들지 말고 **멈춘다.** 아래는 전부 설계의 전제가 깨진 경우라, 임의로 손대면
무엇 때문에 깨졌는지 가릴 수 없게 된다.

| 무엇이 | 왜 멈추나 |
|---|---|
| **E21 이 `false`** | 1부가 통째로 거부된다. FK 를 빼면 공고 2.7.3항의 표 정의가 달라진다 |
| **E22 ② 가 `postgres` 가 아님** | 권한 전제가 전부 갈린다 |
| **E13 ⑴ `CREATE TABLE` 실패** | 이 프로젝트의 **모든 DDL** 이 막힌 것이다. 우리 앱만의 문제가 아니다 |
| **E18 로그인 막힘** | `PUBLIC` 회수가 Auth 내부에 걸린 것이다 |
| **E14 에 `false` / E30 `svc_ok=false`** | 앱이 그 표·그 기능에서 통째로 멈춘다 |
| **E9 에서 트리거가 안 돎** | 규칙이 DB 에서 서지 않는다 — 설계의 두 겹 가운데 한 겹이 없다 |
| **E1 이 전제를 갖춘 뒤에도 실패** | **E1-대.** 설계의 토대가 무너진 것이라 PRD 5절 결정을 다시 물어야 한다 |
| **E11 에서 FORCE 뒤 막힘** | 2부를 되돌리고 적용하지 않는다. DESIGN 에 적는다 |

**어느 경우에도 하지 않는 것**: RLS 정책 만들기, `SECURITY INVOKER` 를 `DEFINER` 로
바꾸기, `search_path` 고정 풀기, 일시정지된 다른 프로젝트 깨우기, 권한을 `anon`·
`authenticated` 에 되돌려 주기.

---

## 4. 적용 전후 상태 기록

| | 적용 전 (2026-12-09 현재) | 적용 후 (채울 칸) |
|---|---|---|
| `qz_` 표 | **0개** | **5개** 〔확인함 2026-12-09〕 |
| RLS | 해당 없음 | 5개 표 모두 `relrowsecurity=true`, 정책 **0개**, **`relforcerowsecurity=true`** 〔2026-12-10 고침 — 2026-12-09 에는 `false`(2부 전)였다. 2부를 적용했고 MCP 로 교차 확인했다: `EVIDENCE-DB.md` ⑫〕 |
| 트리거 함수 | **0개** | `qz_internal` 에 9개 + `public` 에 RPC 1개 〔확인함 2026-12-09〕 |
| 트리거 (표에 붙은 것) | **0개** | **9개** — `qz_profiles` 1 · 나머지 네 표 각 2. **표에 한정해 센다**(DB 전체로 세면 Supabase 것까지 21) 〔확인함 2026-12-09〕 |
| `public` 함수 | Supabase 자신의 것만 | + `qz_submit_attempt` 1개 |
| 실행한 쓰기 SQL | **0줄** | **1부 487줄 적용됨** 〔2026-12-09, 편집기가 `Success. No rows returned`〕 + **2부 5줄 적용됨** 〔2026-12-10, `BEGIN`/`COMMIT` 으로 감싸 돌렸다. 추출은 `schema.sql` 943~947행과 sha16 `3eb610a92f0fbe83` 로 일치〕. 그 밖에 3단계 `qz_profiles` 5줄 INSERT 〔2026-12-09〕 |
| MCP | `read_only=true` (유지) | 그대로 |
| E군 | 36건 전부 `☐ 미실행` | **E1·E2·E3·E9·E11·E13·E14·E30 `✔ 통과`(8) · E15·E21·E22·E23 `△ 부분`(4) · 나머지 24건 `☐ 미실행`** 〔2026-12-10 고침 — 2026-12-09 에는 「E14·E30 통과 · E15 부분 · 33건 미실행」이었다〕. E21~E23 은 **돌렸으나 출력 원문이 수록되지 않아** 부분이다.〔2026-12-09〕. 증거는 `docs/EVIDENCE-DB.md` |

적용이 끝나면 **`db/schema.sql` 을 실제 DB 에서 내보낸 정의로 다시 만들어 갈아야 한다**
(DESIGN 4.6절, 공고 2.7.2항). 둘이 어긋나면 **실제 DB 가 기준**이다. 이 파일의 머리말
9~17줄이 그 사실을 적고 있으므로, 갈 때 그 머리말도 함께 고친다.

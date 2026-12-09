# DB 적용 증거 — 1부 (2026-12-09)

공고 3.3절 5번이 요구하는 「직접 확인한 증거」다. **요약이 아니라 실행 결과 원문**을
그대로 둔다. 제출자가 Supabase SQL Editor 에서 1부를 돌리고, 그 뒤의 상태를
`mcp__supabase__execute_sql`(읽기 전용)로 조회한 것이다.

- 대상 프로젝트: `fair-quiz-contest` (`yigohfbgymwbystgukih`), PostgreSQL 17.12
- 적용한 것: `db/schema.sql` 1부 (1~913줄), `BEGIN;` … `COMMIT;` 로 감싸서
  — 뽑은 파일의 sha256(감싼 안쪽) = 원본 1~913줄과 같음:
  `af3331679501f4a42a0742a4ae3d8195bb54777440b5d261279624ad1ad59937`
- 아직 돌리지 않은 것: **2부 (934~950줄, `FORCE ROW LEVEL SECURITY` 5줄)**
- 제출자 승인 범위: 읽기 전용 조회 4개. 조회 ①의 표 조건은 제출자 지시로
  `left(relname, 3) = 'qz_'` 로 바꿔 돌렸다.

## 0. 편집기가 돌려준 것 (제출자 보고)

```
Success. No rows returned
```

〔이것은 제출자가 화면에서 읽어 전해 준 것이고, 캡처는 제출자가 따로 가진다.
Supabase SQL Editor 는 결과 칸에 `WARNING` 본문을 띄우지 않으므로, E15 는 경고가 아니라
아래 ④의 ACL 로 판정한다 — `docs/DB-APPLY.md` 0.1절·4단계〕

## ① 표·함수·스키마·트리거 개수

```sql
SELECT (SELECT count(*) FROM pg_class WHERE left(relname, 3) = 'qz_' AND relkind = 'r') AS "표",
       (SELECT count(*) FROM pg_proc WHERE pronamespace = 'qz_internal'::regnamespace) AS "함수",
       (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal) AS "트리거",
       (SELECT count(*) FROM pg_namespace WHERE nspname = 'qz_internal') AS "스키마";
```

```json
[{"표":5,"함수":9,"트리거":21,"스키마":1}]
```

## ② RLS·정책·표별 트리거

```sql
SELECT c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS force,
       (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid) AS "정책",
       (SELECT count(*) FROM pg_trigger tg WHERE tg.tgrelid = c.oid AND NOT tg.tgisinternal) AS "트리거"
  FROM pg_class c WHERE c.relname LIKE 'qz\_%' AND c.relkind = 'r' ORDER BY 1;
```

```json
[{"relname":"qz_attempts","rls":true,"force":false,"정책":0,"트리거":2},
 {"relname":"qz_contests","rls":true,"force":false,"정책":0,"트리거":2},
 {"relname":"qz_profiles","rls":true,"force":false,"정책":0,"트리거":1},
 {"relname":"qz_questions","rls":true,"force":false,"정책":0,"트리거":2},
 {"relname":"qz_responses","rls":true,"force":false,"정책":0,"트리거":2}]
```

## ③ E14 — `service_role` 의 표별 4권한

```sql
SELECT t.n AS "표",
       has_table_privilege('service_role','public.'||t.n,'SELECT') AS sel,
       has_table_privilege('service_role','public.'||t.n,'INSERT') AS ins,
       has_table_privilege('service_role','public.'||t.n,'UPDATE') AS upd,
       has_table_privilege('service_role','public.'||t.n,'DELETE') AS del,
       has_table_privilege('anon','public.'||t.n,'SELECT') AS anon_sel,
       has_table_privilege('authenticated','public.'||t.n,'SELECT') AS auth_sel
  FROM (VALUES ('qz_profiles'),('qz_contests'),('qz_questions'),('qz_attempts'),('qz_responses'))
       AS t(n) ORDER BY 1;
```

```json
[{"표":"qz_attempts","sel":true,"ins":true,"upd":true,"del":true,"anon_sel":false,"auth_sel":false},
 {"표":"qz_contests","sel":true,"ins":true,"upd":true,"del":true,"anon_sel":false,"auth_sel":false},
 {"표":"qz_profiles","sel":true,"ins":true,"upd":true,"del":true,"anon_sel":false,"auth_sel":false},
 {"표":"qz_questions","sel":true,"ins":true,"upd":true,"del":true,"anon_sel":false,"auth_sel":false},
 {"표":"qz_responses","sel":true,"ins":true,"upd":true,"del":true,"anon_sel":false,"auth_sel":false}]
```

## ④ E15 — 함수의 ACL 「후」

```sql
SELECT n.nspname, p.proname, p.proowner::regrole::text AS "소유자",
       COALESCE(p.proacl::text,'NULL') AS proacl, p.prosecdef,
       COALESCE(p.proconfig::text,'NULL') AS proconfig
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname IN ('public','qz_internal') ORDER BY 1, 2;
```

```json
[{"nspname":"public","proname":"qz_submit_attempt","소유자":"postgres","proacl":"{postgres=X/postgres,service_role=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"public","proname":"rls_auto_enable","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":true,"proconfig":"{search_path=pg_catalog}"},
 {"nspname":"qz_internal","proname":"t1_contest_insert_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t2_contest_update_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t3_question_before_start_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t4_profile_role_immutable","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t5_question_approval_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t6_attempt_update_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t7_attempt_leave_count_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t8_response_immutable","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"},
 {"nspname":"qz_internal","proname":"t9_response_insert_guard","소유자":"postgres","proacl":"{postgres=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}"}]
```

## ⑤ E30 — 제출 RPC 의 EXECUTE (**TEST-PLAN 에 적힌 조회 꼴 그대로**)

제출자 승인: 「E30은 TEST-PLAN에 명시된 정확한 `has_function_privilege` 조회로 확인해」.

```sql
SELECT p.oid::regprocedure::text AS oid_sig, COALESCE(p.proacl::text,'NULL') AS proacl,
       p.prosecdef, COALESCE(p.proconfig::text,'NULL') AS proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_ok,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_ok,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS svc_ok
  FROM pg_proc p
 WHERE p.oid = 'public.qz_submit_attempt(uuid,uuid[],smallint[],smallint)'::regprocedure;
```

```json
[{"oid_sig":"qz_submit_attempt(uuid,uuid[],smallint[],smallint)","proacl":"{postgres=X/postgres,service_role=X/postgres}","prosecdef":false,"proconfig":"{\"search_path=pg_catalog, public\"}","anon_ok":false,"auth_ok":false,"svc_ok":true}]
```

| E30 의 기준 | 실제 | |
|---|---|---|
| `anon_ok` = `false` | `false` | 맞다 |
| `auth_ok` = `false` | `false` | 맞다 |
| `svc_ok` = **`true`** | `true` | 맞다 — 이것이 `false` 면 제출이 전부 실패한다 |
| `prosecdef` = `false` (`SECURITY INVOKER`) | `false` | 맞다 (CLAUDE.md 4절) |
| `proconfig` 에 `search_path=pg_catalog, public` | 그렇다 | 맞다 |
| `proacl` 에 `=X/` 로 시작하는 `PUBLIC` 항목이 **없다** | `{postgres=X/postgres,service_role=X/postgres}` — `=X/` 로 시작하는 항목이 없다 | 맞다 |

덧붙여: `'public.qz_submit_attempt(uuid,uuid[],smallint[],smallint)'::regprocedure` 가 해석되었다
— **인자 네 개의 서명이 설계대로 들어가 있다**는 뜻이기도 하다.

**판정: E30 `✔ 통과`** (여섯 기준 모두 맞다)

## ⑥ E14 — **TEST-PLAN 에 적힌 `unnest` × `unnest` 꼴 그대로**

③은 내가 쓴 다른 꼴(`VALUES` + 네 열)이었다. 시험이 정한 꼴로 다시 돌렸다.

```sql
SELECT t AS tbl, p AS priv, has_table_privilege('service_role','public.'||t,p) AS ok
  FROM unnest(array['qz_profiles','qz_contests','qz_questions','qz_attempts','qz_responses']) t,
       unnest(array['SELECT','INSERT','UPDATE','DELETE']) p
 ORDER BY 1, 2;
```

```json
[{"tbl":"qz_attempts","priv":"DELETE","ok":true},{"tbl":"qz_attempts","priv":"INSERT","ok":true},{"tbl":"qz_attempts","priv":"SELECT","ok":true},{"tbl":"qz_attempts","priv":"UPDATE","ok":true},
 {"tbl":"qz_contests","priv":"DELETE","ok":true},{"tbl":"qz_contests","priv":"INSERT","ok":true},{"tbl":"qz_contests","priv":"SELECT","ok":true},{"tbl":"qz_contests","priv":"UPDATE","ok":true},
 {"tbl":"qz_profiles","priv":"DELETE","ok":true},{"tbl":"qz_profiles","priv":"INSERT","ok":true},{"tbl":"qz_profiles","priv":"SELECT","ok":true},{"tbl":"qz_profiles","priv":"UPDATE","ok":true},
 {"tbl":"qz_questions","priv":"DELETE","ok":true},{"tbl":"qz_questions","priv":"INSERT","ok":true},{"tbl":"qz_questions","priv":"SELECT","ok":true},{"tbl":"qz_questions","priv":"UPDATE","ok":true},
 {"tbl":"qz_responses","priv":"DELETE","ok":true},{"tbl":"qz_responses","priv":"INSERT","ok":true},{"tbl":"qz_responses","priv":"SELECT","ok":true},{"tbl":"qz_responses","priv":"UPDATE","ok":true}]
```

기준은 「**20칸 모두 `true`**」다. **20줄이 나왔고 모두 `ok=true`** 이며, ③의 다른 꼴과도
어긋나지 않는다.

**판정: E14 `✔ 통과`**

## ⑦ E15 — 왜 `✔ 통과` 가 아니라 `△ 부분` 인가

E15 는 **두 가지를 함께** 보라고 정한다.

| | 무엇 | 가졌나 |
|---|---|---|
| ① | 회수 명령의 출력 원문 — `WARNING: no privileges could be revoked for "…"` **경고까지** | **못 가졌다** |
| ② | 두 스키마의 `proacl` 조회 | 가졌다 — 위 ④ |

①을 못 가진 까닭: **Supabase SQL Editor 는 결과 칸에 `WARNING` 본문을 띄우지 않는다.**
1부 전체를 돌린 뒤 편집기가 돌려준 것은 `Success. No rows returned` 한 줄뿐이다.
경고가 **없었던 것**인지 **띄우지 않은 것**인지 그 화면으로는 가릴 수 없다.

**그렇더라도 판정은 갈리지 않는다.** E15 의 4경우표에서

| 경고 | 「후」의 ACL | 뜻 | 적을 것 |
|---|---|---|---|
| 없음 | PUBLIC 없음 | 거둬졌다 | 통과 |
| 있음 | PUBLIC 없음 | 거둘 것이 없던 공회전이었다 | 통과 |

— **PUBLIC 이 남지 않았으면 경고가 있든 없든 통과**다. 그리고 ④가 우리 함수 10개 모두
`proacl` 이 `NULL` 이 아니고 `=X/`·`anon`·`authenticated` 항목이 없음을 보였다. 그래서
**판정 내용은 통과 쪽**이다.

그런데 E15 의 기대는 「경고 원문은 판정과 별개로 **반드시 남긴다**」라고 적고, 증거 칸도
①과 ②를 **둘 다** 요구한다. 하나를 못 남겼으므로 **`✔ 통과` 로 적지 않고 `△ 부분` 으로
적는다** — 상태 규약의 「일부만 확인했다. 무엇을 못 했는지 적는다」가 이 경우다.
있는 그대로가 아닌 것을 통과로 적으면 공고 3.2절 8번에 걸린다.

**①을 채우는 길**: `psql` 로 붙어 7절(868~902줄)만 다시 돌리면 경고가 콘솔에 그대로
나온다. `REVOKE` 는 몇 번 돌려도 결과가 같으므로(멱등) 상태를 더 바꾸지 않는다. 다만
그것은 **쓰기 SQL** 이므로 제출자 승인이 따로 필요하다.

---

## 기대값과 실제 — 대조

| | 기대 | 실제 | 판정 |
|---|---|---|---|
| 표 | 5 | **5** | 맞다 |
| `qz_internal` 함수 | 9 | **9** | 맞다 |
| `qz_internal` 스키마 | 1 | **1** | 맞다 |
| 트리거 | 9 | **21** | **어긋남 — 내 조회의 잘못이다**(아래 「어긋난 하나」) |
| `rls` | 표 5개 모두 `true` | 모두 `true` | 맞다 |
| `force` | 2부 전이므로 모두 `false` | 모두 `false` | 맞다 |
| 정책 | 표 5개 모두 **0** | 모두 **0** | 맞다 (공고 2.7.1항·DESIGN 5.1절) |
| **E14** 20칸 | 모두 `true` | **20칸 모두 `true`** | 맞다 |
| `anon`·`authenticated` SELECT | 모두 `false` | 모두 `false` | 맞다 (덧붙여 본 것) |
| **E15** 우리 함수 10개 | `proacl` 이 `NULL` 이 아니고 PUBLIC·`anon`·`authenticated` 가 없다 | 10개 모두 그렇다 (`qz_submit_attempt` 는 `{postgres,service_role}`, t1~t9 는 `{postgres}`) | 맞다 |
| `prosecdef` | 우리 함수 10개 모두 `false` | 모두 `false` | 맞다 (CLAUDE.md 4절 — `SECURITY INVOKER`) |
| `proconfig` | 우리 함수 10개 모두 `search_path=pg_catalog, public` | 모두 그렇다 | 맞다 |

### 어긋난 하나 — 트리거 21 (기대 9)

**DB 가 틀린 것이 아니고 내가 쓴 조회가 틀렸다.** `pg_trigger WHERE NOT tgisinternal` 은
**데이터베이스 전체**를 센다 — `auth`·`storage`·`realtime` 스키마에 있는 Supabase 자신의
트리거까지 들어간다. 우리 것만 세려면 표로 한정해야 한다.

조회 ②가 표별로 세어 그것을 풀었다 — `qz_attempts` 2 · `qz_contests` 2 · `qz_profiles` 1 ·
`qz_questions` 2 · `qz_responses` 2 = **9**. `db/schema.sql` 의 `CREATE OR REPLACE TRIGGER`
9개와 같고, `qz_profiles` 만 1개인 것도 맞다(t4 는 `BEFORE UPDATE` 하나뿐이고 INSERT
트리거가 없다 — `DB-APPLY.md` 3단계).

**고쳐야 할 것**: DB 가 아니라 **내 기대값 적는 법**이다. 트리거 개수는 DB 전체로 세지
않고 `tgrelid` 로 표에 한정해 센다. 〔고칠 곳: 이 문서와 `docs/DB-APPLY.md` 0.1절의
회복용 조회〕

### 눈여겨볼 것 — `public.rls_auto_enable`

Supabase 자신의 함수인데 `proacl` 이 `{postgres=X/postgres}` 로, **PUBLIC EXECUTE 가 거둬져
있다.** 1부 880줄의 `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon,
authenticated` 가 우리 함수뿐 아니라 이 함수에도 걸린 것이다(`DB-APPLY.md` 0.3절 나).

E15 는 남의 함수에 조건을 걸지 않으므로 **E15 의 실패가 아니다**(TEST-PLAN E15 ⑶).
다만 이 함수는 표를 만들 때 도는 것으로 보이므로, **E13(`CREATE TABLE` 이 되는가)과
E18(로그인이 되는가)이 그 영향을 보는 시험이다.** 둘은 제출자가 돌려야 한다.

### 아직 판정하지 않은 것

- **E30** — 기대가 `anon_ok`·`auth_ok`·`svc_ok` 를 `has_function_privilege` 로 보라고
  적는다. ④의 ACL 은 `service_role=X` 이고 `anon`·`authenticated` 항목이 없음을 보이지만,
  **E30 이 정한 조회 꼴로는 아직 돌리지 않았다.** 승인 범위(4개)를 다 썼다.
- **E18 · E13 · E9 · E1** — HTTP 로그인, DDL, secret 키 쓰기, INSERT 가 필요하다. 제출자 몫.
- **E9 가 특히 열려 있다** — ④가 `qz_internal` 함수 10개의 `proacl` 에 `service_role` 이
  **없음**을 확인해 주었다. 스키마 USAGE 도 주지 않았다(909줄은 주석). 트리거 발화 때
  권한을 다시 검사하지 않는다는 쪽이지만 공식 문서에 그 문장이 없으므로 확인 전이다.

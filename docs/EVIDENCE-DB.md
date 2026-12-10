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

## ⑧ 1단계·3단계 — Auth 계정 6개와 `qz_profiles` 다섯 줄 (2026-12-09 ~ 10)

제출자가 대시보드에서 계정 6개를 만들고(P7 로 가입 확인을 끈 뒤), SQL Editor 에서
3단계 `INSERT` 를 돌렸다. 아래는 그 뒤의 **읽기 전용** 조회 결과다.

### 가. `auth.users` 여섯 줄

```sql
SELECT id::text AS user_id, email, (email_confirmed_at IS NOT NULL) AS confirmed,
       created_at::text FROM auth.users ORDER BY email;
```

```json
[{"user_id":"424cdd03-4fc5-4b7a-9fd8-f8633ef425cb","email":"haewoong150+norole@gmail.com","confirmed":true,"created_at":"2026-12-09 15:15:26.272215+00"},
 {"user_id":"52e6fa20-9332-4428-9fba-c34624ff0302","email":"haewoong150+player1@gmail.com","confirmed":true,"created_at":"2026-12-09 15:12:49.423555+00"},
 {"user_id":"8c0484fd-ed30-43dd-be21-abcc6d7e1b12","email":"haewoong150+player2@gmail.com","confirmed":true,"created_at":"2026-12-09 15:13:07.803996+00"},
 {"user_id":"9f4900db-ccae-4067-a496-1f5c53d4dd20","email":"haewoong150+player3@gmail.com","confirmed":true,"created_at":"2026-12-09 15:13:23.567377+00"},
 {"user_id":"e1c71bad-002c-4afe-b7fb-0db65f73b1d6","email":"haewoong150+setter1@gmail.com","confirmed":true,"created_at":"2026-12-09 15:12:02.966266+00"},
 {"user_id":"081ba29e-a1af-4574-8c46-70db35f6e5f6","email":"haewoong150+setter2@gmail.com","confirmed":true,"created_at":"2026-12-09 15:12:27.323015+00"}]
```

**여섯 모두 `confirmed=true` 다.** Confirm email 이 켜져 있었다면 `email_confirmed_at` 이
`NULL` 로 남았을 것이므로, 이것이 **P7(가입 확인 끄기)이 실제로 적용되었다는 간접 증거**다
— Auth 설정 자체는 SQL 로 읽히지 않고 읽기 전용 MCP 에도 그 설정을 보는 도구가 없다.
비밀번호 열(`encrypted_password`)은 **고르지 않았다.**

### 나. `qz_profiles` 다섯 줄 — 이메일·표시 이름·UUID 대응

```sql
SELECT u.email, p.display_name, p.role, p.user_id::text AS user_id,
       (p.created_at IS NOT NULL) AS created_at_set
  FROM public.qz_profiles p JOIN auth.users u ON u.id = p.user_id ORDER BY u.email;
```

```json
[{"email":"haewoong150+player1@gmail.com","display_name":"응시자1","role":"player","user_id":"52e6fa20-9332-4428-9fba-c34624ff0302","created_at_set":true},
 {"email":"haewoong150+player2@gmail.com","display_name":"응시자2","role":"player","user_id":"8c0484fd-ed30-43dd-be21-abcc6d7e1b12","created_at_set":true},
 {"email":"haewoong150+player3@gmail.com","display_name":"응시자3","role":"player","user_id":"9f4900db-ccae-4067-a496-1f5c53d4dd20","created_at_set":true},
 {"email":"haewoong150+setter1@gmail.com","display_name":"출제자1","role":"setter","user_id":"e1c71bad-002c-4afe-b7fb-0db65f73b1d6","created_at_set":true},
 {"email":"haewoong150+setter2@gmail.com","display_name":"출제자2","role":"setter","user_id":"081ba29e-a1af-4574-8c46-70db35f6e5f6","created_at_set":true}]
```

### 다. 합계 (제출자가 SQL Editor 에서 읽어 전해 준 것)

```
total_profiles=5, setters=2, players=3, s7_profiles=0, auth_accounts=6, contests=0
```

### 대조 결과

다섯 줄의 **이메일 ↔ 표시 이름 ↔ 역할 ↔ UUID** 를 기계로 맞췄다 — 쪽지 메모의
이메일·표시 이름·역할과, 1단계 `auth.users` 조회의 UUID 와 각각 견주었다. **실패 0건**:

| 이메일 | 표시 이름 | `role` | `user_id` | |
|---|---|---|---|---|
| `haewoong150+setter1@gmail.com` | 출제자1 | `setter` | `e1c71bad-002c-4afe-b7fb-0db65f73b1d6` | 맞다 |
| `haewoong150+setter2@gmail.com` | 출제자2 | `setter` | `081ba29e-a1af-4574-8c46-70db35f6e5f6` | 맞다 |
| `haewoong150+player1@gmail.com` | 응시자1 | `player` | `52e6fa20-9332-4428-9fba-c34624ff0302` | 맞다 |
| `haewoong150+player2@gmail.com` | 응시자2 | `player` | `8c0484fd-ed30-43dd-be21-abcc6d7e1b12` | 맞다 |
| `haewoong150+player3@gmail.com` | 응시자3 | `player` | `9f4900db-ccae-4067-a496-1f5c53d4dd20` | 맞다 |

`created_at` 은 다섯 줄 모두 채워졌다(`DEFAULT now()`). `user_id` 와 표시 이름이 서로
겹치지 않는다. **S7 의 이메일도 UUID 도 `qz_profiles` 에 없다.**

### S7 — 두 조건을 갈라서 적는다

S7 의 요구는 「**가입만** 하고 `qz_profiles` 행을 **넣지 않은** 계정」이므로 조건이 둘이다.

| | 무엇 | 확인한 것 | 판정 |
|---|---|---|---|
| 가 | 계정이 **있다** | 가 의 조회에 `haewoong150+norole@gmail.com` · `424cdd03-4fc5-4b7a-9fd8-f8633ef425cb` · `confirmed=true` | 있다 |
| 나 | `qz_profiles` 행이 **없다** | 나 의 조회에 그 이메일·UUID 가 없고, 합계의 `s7_profiles=0` | 없다 |

둘이 **동시에** 참이라야 「로그인했지만 역할이 없는 사람」을 시험할 수 있다. 지금 그렇다.
그래서 S7 을 `✔ 통과` 로 적는다. 3단계에서 이 계정의 행을 넣으면 **B2 가 사라진다.**

### S3 는 통과로 적지 않는다

S3 는 「채점용 계정 5개 **로그인 가능**」이다. 지금 확인한 것은 **계정이 있고 프로필 행이
있다**까지이고, **로그인이 되는지는 보지 않았다.** 로그인은 HTTP 요청과 비밀번호가
필요하고 **E18** 이 그 시험이다. 그래서 S3 는 `☐ 미실행` 그대로 둔다.

### 3단계 INSERT 에서 주의한 것

- `ON CONFLICT (user_id) DO NOTHING` — `user_id` 가 PRIMARY KEY 이므로 두 번 돌려도
  둘째는 0줄만 영향을 주고 기존 행을 덮어쓰지 않는다. `DO UPDATE` 는 쓰지 않았다
  (t4 가 `role` 변경을 막고, 멀쩡한 행을 건드릴 위험도 있다).
- `BEGIN … COMMIT` 안에 `DO` 안전장치 셋 — ① 행이 5개인가 ② **이메일을 기준으로**
  이름·역할이 맞물리는가 ③ S7 행이 끼지 않았나. `user_id` 를 손으로 옮겨 적었으므로
  ②가 그 검산이다. 어긋나면 예외가 나고 `COMMIT` 이 롤백이 된다.
- 실제 스키마와 대조했다 — 열 4개·CHECK·FK·PK 가 `db/schema.sql` 과 같고, `qz_profiles`
  의 트리거는 **t4 `BEFORE UPDATE` 하나뿐**이어서 INSERT 길에 끼지 않는다.

## ⑨ E13 — 새 표가 닫힌 채로 생기는지 + 회수 뒤에도 DDL 이 되는지 (2026-12-10)

제출자가 SQL Editor 와 PowerShell 에서 **실행 1·2** 를 돌렸다. 실행 3(`DROP`)은 **아직 돌리지 않았다**
— 시험용 표 `public.e13_probe` 가 남아 있다.

### 가. 실행 1 — 돌린 SQL 원문

```sql
CREATE TABLE public.e13_probe (
  id   integer PRIMARY KEY,
  note text    NOT NULL
);

INSERT INTO public.e13_probe (id, note) VALUES (1, 'E13 probe row');
```

**RLS 를 켜는 문장을 한 줄도 쓰지 않았다.** 이것이 설계의 핵심이다 — 그래도 `relrowsecurity` 가
`true` 로 나오면 우리가 켜지 않은 RLS 를 **누군가 켰다**는 뜻이고, 그 누군가는 `ensure_rls`
이벤트 트리거뿐이다.

### 나. 실행 1 — 첫 번째 SELECT 출력 원문

```
relname,rls_자동켜짐,force,relacl,정책,anon_sel,auth_sel,svc_sel,행
e13_probe,true,false,"{postgres=arwdDxtm/postgres,service_role=Dxtm/postgres}",0,false,false,false,1
```

### 다. 실행 1 — 두 번째 SELECT 출력 원문

```
evtname,evtevent,evtenabled,proname,prosecdef
ensure_rls,ddl_command_end,O,rls_auto_enable,true
pgrst_ddl_watch,ddl_command_end,O,pgrst_ddl_watch,false
```

### 라. 실행 2 — `$PUB` 으로 읽어 본 HTTP 응답 원문

`GET https://yigohfbgymwbystgukih.supabase.co/rest/v1/e13_probe?select=*`
(`apikey`·`Authorization` 에 publishable 키. **키 값은 이 문서에 적지 않는다** — 제출자가 가린
입력으로 넣었고 클로드는 조회하지 않았다.)

```
상태: 401
본문:
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.e13_probe TO anon;","message":"permission denied for table e13_probe"}
```

### 판정 — ⑴⑵⑶ 모두 통과

| | 시험 기준 | 실제 | 판정 |
|---|---|---|---|
| **⑴** | `CREATE TABLE` 자체가 성공해야 한다 | 성공했다. 게다가 **RLS 를 켜지 않았는데 `rls_자동켜짐=true`** 다 — `ensure_rls` 가 **실제로 돌았다**는 직접 증거다. `evtenabled='O'` 로 둘 다 켜져 있다 | **통과** |
| **⑵** | `$PUB` 으로 읽히지 않는다 | `401` · `42501` · `permission denied for table e13_probe` | **통과** |
| **⑶** | `relacl` 에 `anon`·`authenticated`·`PUBLIC`(맨앞 `=`) 이 없어야 한다 | `{postgres=arwdDxtm/postgres,service_role=Dxtm/postgres}` — **셋 다 없다.** `anon_sel=false`·`auth_sel=false` 로 직접 물어도 같다 | **통과** |

### 왜 이 응답이 가장 또렷한 증거인가

E13 의 요점은 「읽히지 않는다」만으로는 **RLS 때문인지 권한이 없어서인지 가릴 수 없다**는 것이다
(DESIGN 5.2절 주의 1). 이번 응답은 그것을 가려 준다.

| 나올 수 있던 응답 | 무엇이 막았다는 뜻인가 |
|---|---|
| **`401` · `42501 permission denied`** ← **이것이 왔다** | **표 권한**이 막았다. 기본 권한 회수(6-3)가 새 표에도 걸렸다 |
| `200` · `[]` | 닿기는 하므로 권한은 있고 **RLS** 가 걸러낸 것이다 — 권한 회수는 안 걸린 것 |
| `404` · `PGRST205` | PostgREST 가 표를 모른다 — 판정 보류 |
| `200` · 행이 옴 | 실패 |

`42501` 은 Postgres 의 `insufficient_privilege` 다. 게다가 본문의 `hint` 가 스스로
`GRANT SELECT ON public.e13_probe TO anon` 을 하라고 한다 — **`anon` 에게 그 권한이 없다**는
서버 자신의 진술이다. 행을 하나 넣어 둔 것도 여기서 값을 했다. 빈 표였다면 `[]` 가 와도
「막힌 것」인지 「비어 있는 것」인지 가릴 수 없었다.

### 미리 적어 둔 기대값과 맞았나

적용 전에 `pg_default_acl` 을 읽어 「`postgres` 가 만드는 새 표는
`{postgres=arwdDxtm/postgres, service_role=Dxtm/postgres}` 가 될 것」이라고 적어 두었다.
**글자 그대로 맞았다.** 기본 권한이 (설정한 롤, 스키마, 종류) 로 갈라지므로,
`supabase_admin` 이 설정한 `anon=arwdDxtm` 줄은 `postgres` 가 만드는 표에 걸리지 않는다.

`svc_sel=false` 도 미리 적어 둔 대로다 — 기본 권한의 `service_role=Dxtm` 에 `SELECT`(`r`) 가
없다. **결함이 아니다**: `qz_` 표 다섯은 6-2 의 명시 `GRANT` 로 네 권한을 받았고 E14 가 통과했다.
새로 만드는 표에만 해당한다.

### E13 이 가리지 못하는 것 〔확인 전으로 남긴다〕

`rls_auto_enable` 의 `proacl` 은 1부 7절 뒤 `{postgres=X/postgres}` 다(③ 참고) — **PUBLIC 의
EXECUTE 가 거둬졌다.** 그런데도 `ensure_rls` 가 돌았다. 그러나 SQL Editor 는 **`postgres`**
로 돌고 `postgres` 는 그 함수의 **소유자**라 EXECUTE 를 늘 갖는다. 그래서 이 결과는

- 「발화 때 EXECUTE 를 다시 검사하지 않는다」와
- 「검사하지만 `postgres` 는 갖고 있다」

를 **가리지 못한다.** 실용적으로는 둘 중 어느 쪽이어도 우리 DDL 은 되므로 문제가 없고,
**E9 와 같은 열린 물음**이다. 과하게 단정하지 않고 이렇게 적는다.

### `rls_auto_enable` 은 우리 함수가 아니다

`prosecdef=true`(SECURITY DEFINER) 이고 `public` 에 있어 CLAUDE.md 4절의
「`public` 에 둔 함수는 `qz_submit_attempt` 하나뿐」·「트리거 함수는 `SECURITY INVOKER`」와
어긋나 보인다. **어긋나지 않는다** — 그 규칙은 **우리가 둔 것**에 대한 것이고,
`rls_auto_enable` 은 **Supabase 자신의 함수**다. 소유자가 `postgres` 이고,
`db/schema.sql` 의 적중 3줄은 **모두 주석**이어서 우리가 만든 것이 아니다. DESIGN 662·751·801줄과
DB-APPLY 302줄에 2026-12-05 조회 때부터 그렇게 적혀 있다.

### 마. 실행 3 — 정리하고, 남은 것이 없는지 본다

```sql
DROP TABLE public.e13_probe;
```

```sql
SELECT (SELECT count(*) FROM pg_class WHERE relname = 'e13_probe')                     AS e13_probe_남았나,
       (SELECT count(*) FROM pg_class WHERE left(relname, 3) = 'qz_' AND relkind = 'r') AS qz_표,
       (SELECT count(*) FROM pg_proc  WHERE pronamespace = 'qz_internal'::regnamespace) AS qz_internal_함수,
       (SELECT count(*) FROM public.qz_profiles)                                        AS 프로필,
       (SELECT count(*) FROM pg_event_trigger WHERE evtname = 'ensure_rls'
                                                AND evtenabled = 'O')                   AS ensure_rls_살아있나;
```

출력 (제출자가 SQL Editor 에서 읽어 전해 준 것):

```
e13_probe_남았나=0, qz_표=5, qz_internal_함수=9, 프로필=5, ensure_rls_살아있나=1
```

| 칸 | 기대 | 실제 | |
|---|---|---|---|
| `e13_probe_남았나` | 0 | **0** | 시험용 표가 사라졌다 |
| `qz_표` | 5 | **5** | 우리 표 다섯이 그대로다 — 시험이 지우거나 더한 것이 없다 |
| `qz_internal_함수` | 9 | **9** | 트리거 함수 아홉이 그대로다 |
| `프로필` | 5 | **5** | 3단계로 넣은 다섯 줄이 그대로다 |
| `ensure_rls_살아있나` | 1 | **1** | `DROP TABLE` 뒤에도 이벤트 트리거가 켜져 있다 |

**다섯 칸이 모두 기대와 같다.** 마지막 칸이 뜻이 있다 — `DROP` 은 `sql_drop` 이벤트도
일으키는데, 그 뒤에도 `ensure_rls` 가 `evtenabled='O'` 로 남았으니 시험이 이벤트 트리거를
건드리지 않았다.

### E13 전체 — 끝났다

| 단계 | 무엇 | 상태 |
|---|---|---|
| 실행 1 | `CREATE TABLE` + `INSERT` + 확인 SELECT 둘 | 돌렸다 (가·나·다) |
| 실행 2 | `$PUB` 으로 HTTP 읽기 | 돌렸다 (라) |
| 실행 3 | `DROP TABLE` + 뒷정리 확인 | 돌렸다 (마) |
| 판정 | ⑴⑵⑶ | **모두 통과** |
| 뒷정리 | 시험용 표 | **남은 것이 없다** |

DB 는 실행 1 **전과 같은 상태**로 돌아왔다 — 표 5개 · `qz_internal` 함수 9개 · 프로필 5줄 ·
이벤트 트리거 켜짐. 시험이 남긴 흔적이 없다.

## ⑩ E9 — 트리거가 `service_role` 접속에서도 실행되는지 (2026-12-10)

제출자가 SQL Editor 에서 T4~T8 다섯 블록을 **따로따로** 돌렸다. 블록마다
`BEGIN` → `SET LOCAL ROLE service_role` → (준비 INSERT) → 규칙을 어기는 `UPDATE` →
`ROLLBACK` 이고, 오류가 뜨면 묶음이 중단되므로 `ROLLBACK;` 을 **한 번 더 따로** 돌렸다.

### 가. 이 기록의 근거 — 제출자가 **대화에서 전한 원문**

> T4~T8은 각각 기대한 P0001 트리거 오류가 발생했고, 각 테스트 후 ROLLBACK도 성공했어.
> 최종 검증 결과 대회 0, 문항 0, 응시 0, 답안 0, 프로필 5, 출제자2 역할 setter,
> 현재 역할 postgres로 확인됐어.

| 시험 | 어긴 규칙 | `schema.sql` 의 `RAISE EXCEPTION` 문구 〔화면에서 읽은 값이 **아니다**〕 | 제출자 보고 |
|---|---|---|---|
| **T4** | `qz_profiles.role` 을 `setter`→`player` | `P0001` `T4: role 은 바꿀 수 없다 …` | 떴다 |
| **T5** | 근거가 빈 문항을 `approved=true` 로 | `P0001` `T5 조건②: 근거 문장이 비어 있으면 …` | 떴다 |
| **T6** | `started_at` 을 10분 당김 | `P0001` `T6: started_at 은 바꿀 수 없다 …` | 떴다 |
| **T7** | `leave_count` 를 **2** 늘림 | `P0001` `T7: leave_count 는 그대로이거나 정확히 1 증가만 …` | 떴다 |
| **T8** | 낸 답안의 `choice` 를 바꿈 | `P0001` `T8: 제출한 답안은 고치거나 지울 수 없다 … TG_OP=UPDATE` | 떴다 |

### 〔증거의 한계 — 꾸미지 않고 적는다〕

위 인용이 **제출자가 대화에서 전한 글자 그대로**이고, 이 기록의 유일한 근거다.
그것은 **「다섯 모두 기대한 `P0001` 이 떴다」는 보고**이며,
**다섯 건의 `SQLERRM` 원문은 전달되지 않았다.** 공고 3.3절 5번의 「나」는
**명령과 출력의 원문**을 요구하므로, 보고서에 쓰려면 다섯 오류 문구를 그대로 붙여야 한다.
위 표의 셋째 칸은 `db/schema.sql` 의 `RAISE EXCEPTION` 문구를 옮긴 것이고
**화면에서 읽은 값이 아니다.** 넷째 칸이 제출자 보고다. 두 칸을 갈라 놓은 까닭이 이것이다.
**다섯 건의 `P0001` 이 떴다는 것까지가 확인된 범위**이고, 각 문구가 글자까지 그대로였는지는
확인 범위 밖이다. 판정(E9 통과)은 흔들리지 않는다 — 다섯 UPDATE 가 각각 다른 트리거만
건드리고, `P0001`(`raise_exception`)은 **우리 트리거의 `RAISE` 말고는 날 데가 없다**
(권한 문제라면 `42501`, 제약 위반이라면 `23xxx` 가 뜬다). → 아래 「남은 것」

### 나. 뒷정리 확인 출력

```
대회=0, 문항=0, 응시=0, 답안=0, 프로필=5, 출제자2_역할=setter, 지금_롤=postgres
```

일곱 칸이 모두 기대와 같다. 준비 INSERT 로 만든 대회·문항·응시·답안이 **하나도 남지
않았고**, `qz_profiles` 다섯 줄과 출제자2 의 역할이 그대로다. `SET LOCAL ROLE` 이었으므로
롤도 `postgres` 로 돌아왔다.

### 판정 — E9 통과

다섯 트리거가 모두 `service_role` 접속에서 **발화했고 거부했다.**

### 이 결과가 닫은 열린 물음 — 가장 큰 소득

E9 직전에 읽은 권한 상태(읽기 전용):

```sql
SELECT p.proname, p.proowner::regrole::text AS 소유자,
       COALESCE(p.proacl::text,'NULL') AS proacl,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS svc_execute
  FROM pg_proc p WHERE p.pronamespace = 'qz_internal'::regnamespace ORDER BY 1;
```

아홉 줄이 모두 이렇다 — 함수 이름만 다르다:

```json
{"proname":"t4_profile_role_immutable","소유자":"postgres",
 "proacl":"{postgres=X/postgres}","svc_execute":false}
```

그리고 스키마 쪽은:

```
service_role: rolbypassrls=true, qz_internal USAGE=false, EXECUTE 있는 함수 0/9
```

**`service_role` 은 아홉 함수의 소유자가 아니고, EXECUTE 가 하나도 없고, `qz_internal`
스키마의 USAGE 조차 없다.** 그런데 그 롤로 보낸 UPDATE 에서 트리거가 **돌았다.** 따라서

> **PostgreSQL 은 트리거 발화 때 트리거 함수의 EXECUTE 와 스키마 USAGE 를 다시 검사하지
> 않는다.** 검사는 `CREATE TRIGGER` 때 한 번뿐이다.

이것은 **E13 이 가리지 못한 물음을 닫는다.** E13 에서는 편집기가 `postgres`(= 함수 소유자)
로 돌아 「검사하지 않는다」와 「검사하지만 소유자라 갖고 있다」를 구별할 수 없었다(⑨ 참고).
E9 는 **소유자가 아니고 권한이 0 인 롤**로 같은 일을 했으므로 그 갈림이 사라진다.

조사해 둔 것과도 맞는다 — 공식 `CREATE TRIGGER` 문서는 **만들 때**의 EXECUTE 만 요구하고,
pgsql-hackers 의 논의(2023년 Tom Lane 답글 포함)는 실행 때 검사하지 않는다는 쪽이었다.
**이제 우리 DB 에서 실제로 확인했다.**

### 그래서 닫히는 것들

| 어디 | 무엇이었나 | 이제 |
|---|---|---|
| `DB-APPLY` 0.3절 위험 **가** | `service_role` 에 `qz_internal` USAGE·EXECUTE 가 없어 트리거가 안 돌 수 있다. 「돌 것으로 보지만 확인 전이고 E9 가 그 시험」 | **위험이 아니다.** 트리거 다섯이 실제로 돌았다 |
| `schema.sql` 909줄 주석 | 「막히면 이 한 줄(`GRANT USAGE … TO service_role`)을 더한다」 | **더할 필요가 없다.** 권한 설계를 건드리지 않는다 |
| `DESIGN` 1065절 | 「함수 EXECUTE 회수 ↔ 트리거 발화 — 어긋나지 않을 것으로 본다」 | **어긋나지 않는다**(E9·E13 둘로 확인) |

`qz_submit_attempt` 본문이 `qz_internal` 을 한 번도 부르지 않는다는 점도 그대로 유효하다 —
**명시적** 함수 호출은 실행 때 EXECUTE 를 검사하므로, 불렀다면 제출 경로가 막혔을 것이다.
이 구별이 중요하다: **트리거 발화는 검사하지 않고, 함수 호출은 검사한다.**

### E1 에 대한 간접 증거 — 그래도 `☐ 미실행` 로 둔다

T5·T6·T7·T8 의 **준비 INSERT 가 성공했다**는 것이 결과에서 따라 나온다. T5 의 오류가 뜨려면
대회와 문항이 들어가 있어야 하고, T8 의 오류가 뜨려면 대회·문항·응시·답안 넷이 다 들어가
있어야 한다. 그 INSERT 들은 **RLS 가 켜져 있고 정책이 0개인** 표에 `service_role` 로 들어갔다.
읽기도 됐다 — T3·T5 는 `qz_contests` 를, T9 는 `qz_attempts` 를 `SELECT` 하는데, RLS 가
걸렀다면 「대회 자료를 읽을 수 없다」·「응시를 읽을 수 없다」가 떴을 것이고 그러지 않았다.

그러므로 **`service_role` 이 RLS 를 우회한다는 것이 사실상 드러났다**(`rolbypassrls=true` 와도
맞는다). 그러나 E1 이 요구하는 것은 **그 시험 자신의 명령과 출력**이고 위는 **다른 시험
결과에서 추론한 것**이므로, E1 을 통과로 적지 않는다. 공고 3.3절 5번의 「나」를 지킨다.

### 남은 것

1. **다섯 오류 문구의 원문** — 보고서의 증거 「나」에 필요하다. 다시 돌려 받아 적을 수 있다
   (`ROLLBACK` 안이므로 몇 번이든 안전하다).
2. **E1** — 2문장이면 끝난다. 위 간접 증거를 제 시험으로 바꾸는 일이다.

## ⑪ E1 — `service_role` 접속이 RLS 를 우회하는지 (2026-12-10)

### 가. 돌린 것

한 묶음이고, **줄을 돌려주는 문장은 `SELECT` 하나뿐**이다.

```sql
BEGIN;
SET LOCAL ROLE service_role;

INSERT INTO public.qz_contests (id, setter_id, title, starts_at, ends_at, source_text)
VALUES ('00000000-0000-4000-8000-0000000000e1',
        'e1c71bad-002c-4afe-b7fb-0db65f73b1d6',        -- 출제자1
        'E1 시험용 대회',
        now() + interval '1 hour',
        now() + interval '2 hours',
        'E1 시험용 자료');

SELECT
  current_user::text                                          AS 지금_롤,
  c.relrowsecurity                                            AS rls_켜짐,
  c.relforcerowsecurity                                       AS force_rls,
  (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid)     AS 정책,
  (k.id IS NOT NULL)                                          AS insert_성공,
  k.id::text                                                  AS 넣은_id,
  k.title                                                     AS 제목,
  k.setter_id::text                                           AS 출제자,
  k.source_text                                               AS 자료,
  (k.ends_at - k.starts_at)::text                             AS 길이,
  (k.starts_at > now())                                        AS 시작이_지금이후,
  (k.created_at IS NOT NULL)                                  AS created_at_채워짐,
  (SELECT count(*) FROM public.qz_contests
    WHERE id = '00000000-0000-4000-8000-0000000000e1')        AS 읽힌_줄,
  (SELECT count(*) FROM public.qz_contests)                   AS 대회_전체,
  (SELECT count(*) FROM public.qz_contests
    WHERE id <> '00000000-0000-4000-8000-0000000000e1')       AS 시험용_빼면,
  CASE
    WHEN k.id IS NULL
      THEN 'E1 실패 — 넣었는데 읽히지 않는다 (RLS 가 거른다)'
    WHEN current_user::text <> 'service_role'
      THEN '시험 성립 안 함 — service_role 로 돌지 않았다'
    WHEN NOT c.relrowsecurity
      THEN '시험 성립 안 함 — 그 표에 RLS 가 꺼져 있다'
    WHEN (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid) <> 0
      THEN '시험 성립 안 함 — 정책이 0개가 아니다'
    ELSE 'E1 통과 — RLS 가 켜지고 정책이 0인데도 넣고 읽었다'
  END                                                          AS 판정
FROM pg_class c
LEFT JOIN public.qz_contests k
       ON k.id = '00000000-0000-4000-8000-0000000000e1'
WHERE c.oid = 'public.qz_contests'::regclass;

ROLLBACK;
```

설계에서 중요한 것 셋:

| | |
|---|---|
| `SET LOCAL ROLE service_role` | PostgREST 가 secret 키를 받으면 하는 일과 **같은 장치**다. 키를 다루지 않는다 |
| `RETURNING` 을 쓰지 않는다 | 그 결과는 마지막이 아니어서 **보이지 않는다**(아래 「라」). 대신 마지막 `SELECT` 가 **표에서 그 줄을 다시 읽어** 같은 값을 보인다 — 넣힌 값과 **읽기 경로**를 한꺼번에 보이므로 더 센 증거다 |
| `LEFT JOIN` | 읽기가 걸러져 0줄이 되어도 **한 줄은 나온다**(값만 `NULL`). 안쪽 조인이면 「읽기 실패」와 「결과 없음」이 똑같이 빈 화면이 되어 가릴 수 없다 |

### 나. **실행 결과** — 제출자가 전한 그 한 줄

| 칸 | 기대 | 실제 | |
|---|---|---|---|
| `지금_롤` | `service_role` | **`service_role`** | 전제 |
| `rls_켜짐` | `true` | **`true`** | 전제 |
| `force_rls` | `false` | **`false`** | 2부 전이므로 맞다 |
| `정책` | `0` | **`0`** | 전제 — 정책이 하나도 없다 |
| `insert_성공` | `true` | **`true`** | **쓰기** |
| `읽힌_줄` | `1` | **`1행`** | **읽기** |
| `시작이_지금이후` | `true` | **`true`** | T1 을 지났다 |
| `created_at_채워짐` | `true` | **`true`** | `DEFAULT now()` |
| `판정` | `E1 통과 …` | **`E1 통과 — RLS 가 켜지고 정책이 0인데도 넣고 읽었다`** | SQL 이 스스로 낸 결론 |

### 다. **최종 상태** — 되돌린 뒤 (실행 결과와 갈라 적는다)

`ROLLBACK` 을 따로 돌렸고 성공했다. 그 뒤 읽기 전용 확인:

```
대회=0, 문항=0, 응시=0, 답안=0, 프로필=5, 시험용_대회=0, 지금_롤=postgres
```

일곱 칸이 모두 기대와 같다. **「나」는 트랜잭션 안의 값**이고 **「다」는 되돌린 뒤의 값**이다.
`읽힌_줄=1` 과 `대회=0` 이 **어긋나지 않는다** — 전자는 커밋하지 않은 트랜잭션 안에서 본
것이고, 후자는 그 트랜잭션을 되돌린 뒤 밖에서 본 것이다. 시험용 대회가 **남지 않았다.**

### 판정 — E1 통과

RLS 가 **켜져 있고**(`relrowsecurity=true`) 정책이 **0개**인 표에, `service_role` 로
**넣고**(`insert_성공=true`) **읽었다**(`읽힌_줄=1`). 공고 2.7.1항의 설계 전제가 선다 —
`qz_` 표 5개에 정책을 하나도 만들지 않고 서버가 secret 키로만 드나드는 방식이 **실제로
동작한다**(DESIGN 5.1~5.3절). 이 전제가 서지 않았다면 개최·응시·제출이 모두 0줄이 되어
설계 위의 모든 기능이 무너졌을 것이다.

### ⑩ 의 간접 증거를 제 시험으로 바꿨다

⑩ 에서 「T5·T8 의 준비 INSERT 가 성공했으므로 `service_role` 이 RLS 를 우회하는 것이
사실상 드러났다. 그러나 **그 시험 자신의 출력이 아니므로** E1 을 통과로 적지 않는다」고
적었다. 이제 E1 자신의 명령과 출력으로 확인했으므로 그 유보를 거둔다. **추론이 아니라
그 시험의 결과로 통과한다.**

### 라. 곁따라 확인된 것 — SQL 편집기는 **마지막 결과만** 보여 준다 〔2026-12-10〕

E1 1판은 `SELECT` 를 ①전제·②`RETURNING`·③읽기 셋으로 쪼갰는데, 돌려 보니 **①②의 원문이
사라졌다.** 편집기는 **마지막으로 줄을 돌려주는 문장의 결과 하나만** 보여 준다.

〔2026-12-10 바로잡음 — 그 전에 클로드는 「E13 실행 1 에서 SELECT 둘의 출력을 다 받았으니
편집기가 여러 결과를 모두 돌려준다」고 보았다. **틀렸다.** 그 가정은 임시 작업 파일의 주석에만
있었고 저장소 문서에는 들어가지 않았다. 2판은 **줄을 돌려주는 `SELECT` 를 하나만** 두고
그 한 줄에 다섯 가지를 다 담아 이 문제를 없앴다〕

이것은 앞으로의 시험 설계 규칙이 된다 — **한 묶음에서 보고 싶은 것은 마지막 한 `SELECT` 에
모아야 한다.** 2부(934~950) 뒤 확인도 그렇게 짠다.

## ⑫ 2부 — 표 소유자에게도 RLS 를 적용 (FORCE RLS) · E2·E3·E11 (2026-12-10)

### 가. 돌린 적용 SQL 전문

`db/schema.sql` 943~947행에서 **기계로 뽑았다** — `tests/scan-dbapply.cjs` 로 추출해
원본과 SHA-256 앞 16자리가 일치한다(**`3eb610a92f0fbe83`**). 손으로 옮겨 적지 않았다.

```sql
BEGIN;

ALTER TABLE public.qz_profiles  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_contests  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_questions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_attempts  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.qz_responses FORCE ROW LEVEL SECURITY;

COMMIT;
```

`BEGIN`/`COMMIT` 으로 감싼 까닭: 원본에는 트랜잭션 문장이 없고(`DB-APPLY` 0.1절),
한 줄이라도 실패하면 다섯이 통째로 되돌아가 **절반만 걸린 상태**가 생기지 않는다.
DESIGN 5.2절 주의 2 「FORCE RLS 는 맨 마지막에」를 지켰다 — 그 앞의 E1 이 끝난 뒤에 돌렸다.

### 나. 확인 SQL 전문 — 줄을 돌려주는 문장은 **하나뿐**

편집기가 마지막 결과만 보여 주므로(⑪ 라) 보고 싶은 넷을 한 `SELECT` 에 모았다.

```sql
WITH 건수 AS (
  SELECT 'qz_profiles'::text  AS 이름, count(*)::bigint AS 건수 FROM public.qz_profiles
  UNION ALL SELECT 'qz_contests',  count(*) FROM public.qz_contests
  UNION ALL SELECT 'qz_questions', count(*) FROM public.qz_questions
  UNION ALL SELECT 'qz_attempts',  count(*) FROM public.qz_attempts
  UNION ALL SELECT 'qz_responses', count(*) FROM public.qz_responses
)
SELECT c.relname::text                                            AS 표,
       c.relrowsecurity                                           AS rls_켜짐,
       c.relforcerowsecurity                                      AS force_rls,
       (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS 정책,
       d.건수,
       (d.건수 = CASE WHEN c.relname::text = 'qz_profiles' THEN 5 ELSE 0 END)
                                                                  AS 건수_기대와_같나,
       (has_table_privilege('service_role', c.oid, 'SELECT')
        AND has_table_privilege('service_role', c.oid, 'INSERT')
        AND has_table_privilege('service_role', c.oid, 'UPDATE')
        AND has_table_privilege('service_role', c.oid, 'DELETE')) AS svc_4권한,
       (has_table_privilege('anon', c.oid, 'SELECT')
        OR has_table_privilege('authenticated', c.oid, 'SELECT')) AS anon_auth_읽기,
       current_user::text                                         AS 지금_롤,
       CASE
         WHEN NOT c.relrowsecurity
           THEN '큰 문제 — RLS 가 꺼졌다'
         WHEN (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) <> 0
           THEN '큰 문제 — 정책이 생겼다'
         WHEN NOT c.relforcerowsecurity
           THEN 'FORCE 가 안 켜졌다 — 2부가 걸리지 않았다'
         WHEN d.건수 <> CASE WHEN c.relname::text = 'qz_profiles' THEN 5 ELSE 0 END
           THEN '건수가 기대와 다르다'
         ELSE '2부 적용됨 — RLS·FORCE 켜짐, 정책 0, 건수 그대로'
       END                                                        AS 판정
  FROM pg_class c
  JOIN 건수 d ON d.이름 = c.relname::text
 WHERE c.relnamespace = 'public'::regnamespace
   AND c.relkind = 'r'
 ORDER BY c.relname;
```

**확인 ②는 위와 글자까지 같은 `SELECT`** 를 이렇게 감싼 것이다 — 두 롤의 결과를 바로
견주려고 같은 문장을 썼다(검사기로 동일함을 확인했다).

```sql
BEGIN;
SET LOCAL ROLE service_role;
  -- (위와 같은 WITH … SELECT … ORDER BY c.relname;)
ROLLBACK;
```

### 다. 실제 출력 — 확인 ① (`지금_롤 = postgres`)

다섯 줄 모두 아래와 같고, `표` 와 `건수` 만 다르다.

| `표` | `rls_켜짐` | `force_rls` | `정책` | `건수` | `건수_기대와_같나` | `svc_4권한` | `anon_auth_읽기` |
|---|---|---|---|---|---|---|---|
| `qz_attempts` | `true` | **`true`** | `0` | `0` | `true` | `true` | `false` |
| `qz_contests` | `true` | **`true`** | `0` | `0` | `true` | `true` | `false` |
| `qz_profiles` | `true` | **`true`** | `0` | **`5`** | `true` | `true` | `false` |
| `qz_questions` | `true` | **`true`** | `0` | `0` | `true` | `true` | `false` |
| `qz_responses` | `true` | **`true`** | `0` | `0` | `true` | `true` | `false` |

`판정` 은 다섯 줄 모두 **`2부 적용됨 — RLS·FORCE 켜짐, 정책 0, 건수 그대로`**.

### 라. 실제 출력 — 확인 ② (`지금_롤 = service_role`)

**다섯 표에서 ①과 같은 값이 나왔다.** 특히 `qz_profiles` 의 `건수 = 5` 다.

그 뜻: `FORCE ROW LEVEL SECURITY` 는 **표 소유자에게도 RLS 를 적용**하는데, 정책이 0개이므로
걸리면 다섯 표가 모두 0건으로 보였을 것이다. 5건이 보였으므로 **`BYPASSRLS` 속성이 `FORCE`
보다 우선한다는 것이 실제로 확인되었다.** 2026-12-10 조회에서 `service_role`·`postgres`·
`supabase_read_only_user` 가 모두 `rolbypassrls=true` 였고, 이제 **그 상태를 때려 봤다.**

### 마. MCP 로 따로 확인 — E2·E3 (클로드가 직접 돌린 읽기 전용 조회)

E2·E3 는 지정된 방법이 **Supabase MCP 조회**다. 위 ①②는 제출자가 편집기에서 본 것이므로,
지정된 꼴을 채우려고 클로드가 MCP 로 따로 돌렸다.

**E2 — `qz_` 표의 `rowsecurity`**

```sql
SELECT c.relname AS tablename, c.relrowsecurity AS rowsecurity,
       c.relforcerowsecurity AS forcerowsecurity
  FROM pg_class c
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
   AND left(c.relname, 3) = 'qz_' ORDER BY c.relname;
```

```json
[{"tablename":"qz_attempts","rowsecurity":true,"forcerowsecurity":true},
 {"tablename":"qz_contests","rowsecurity":true,"forcerowsecurity":true},
 {"tablename":"qz_profiles","rowsecurity":true,"forcerowsecurity":true},
 {"tablename":"qz_questions","rowsecurity":true,"forcerowsecurity":true},
 {"tablename":"qz_responses","rowsecurity":true,"forcerowsecurity":true}]
```

**다섯 표 모두 `rowsecurity=true`** → E2 통과. (`forcerowsecurity` 도 다섯 다 `true` 로,
①②를 MCP 쪽에서 교차 확인한 셈이다.)

**E3 — `pg_policies`**

```sql
SELECT schemaname, tablename, policyname, cmd, roles::text
  FROM pg_policies WHERE left(tablename, 3) = 'qz_' ORDER BY tablename, policyname;
```

```json
[]
```

**빈 배열 — `qz_` 표에 정책이 0건** → E3 통과. 공고 2.7.1항 설계대로 「RLS 를 켜고 정책을
단 하나도 만들지 않는다」가 섰다.

### 판정

| 시험 | 요구 | 확인한 것 | 판정 |
|---|---|---|---|
| **E2** | `qz_` 표 5개에 RLS 가 켜져 있다 (MCP 조회) | 다섯 다 `rowsecurity=true` (마) | **`✔ 통과`** |
| **E3** | 정책이 0개다 (`pg_policies` 조회) | `[]` (마) | **`✔ 통과`** |
| **E11** | FORCE 뒤에도 서버가 **읽고 쓴다** — **E1 을 다시 돌린다** | **읽기만** 확인했다 (라) | **`△ 부분`** |

### E11 을 통과로 적지 않는 까닭 — 확인 범위를 넘기지 않는다

TEST-PLAN E11 의 방법은 「FORCE 를 맨 마지막에 적용하고 **E1 을 다시 돌린다**」이고
기준은 「서버가 여전히 **읽고 쓴다**」다. 확인 ②는 **`SELECT` 뿐**이었다.

| | FORCE 뒤에 확인했나 |
|---|---|
| `service_role` 의 **읽기** | **했다** — 다섯 표에서 ①과 같은 값, `qz_profiles` 5건 (라) |
| `service_role` 의 **쓰기** | **하지 않았다** — `INSERT`/`UPDATE` 를 한 번도 보내지 않았다 |

그러므로 **「읽고 쓴다」의 절반만 섰다.** `BYPASSRLS` 가 읽기와 쓰기에 똑같이 걸리므로
쓰기도 될 것으로 보지만, **그것은 봄이고 확인이 아니다.** 공고 3.3절 5번과 CLAUDE.md 1절
(「실행하지 않은 시험을 통과로 적지 않는다」)에 따라 `△ 부분` 으로 둔다.

**E11 을 채우는 방법**: E1 의 2판 묶음(`BEGIN` → `SET LOCAL ROLE service_role` → `INSERT` →
한 `SELECT` → `ROLLBACK`)을 **그대로 한 번 더** 돌리면 된다. 이제는 `force_rls` 가 `true` 인
상태이므로 같은 SQL 이 **다른 것을 시험한다.** 되돌리므로 자료가 남지 않는다.

> **〔2026-12-10 — 그렇게 해서 닫혔다. E11 은 `✔ 통과` 다〕** 위 방법대로 돌렸고 쓰기까지
> 확인되었다 → ⑬. 이 절의 「`△ 부분`」 판단은 **그 시점의 기록으로 남긴다** — 무엇을 확인했고
> 무엇을 확인하지 않았는지 가린 과정이 보고서의 증거다.

## ⑬ E11 — FORCE RLS 를 켠 뒤에도 서버가 **읽고 쓰는지** (2026-12-10)

⑫ 에서 E11 을 `△ 부분` 으로 둔 까닭은 **쓰기를 확인하지 않았다**는 것이었다. 이 절이 그
빠진 절반을 채운다.

### 가. 돌린 SQL 전문

```sql
BEGIN;
SET LOCAL ROLE service_role;

INSERT INTO public.qz_contests (id, setter_id, title, starts_at, ends_at, source_text)
VALUES ('00000000-0000-4000-8000-0000000000e1',
        'e1c71bad-002c-4afe-b7fb-0db65f73b1d6',        -- 출제자1
        'E1 시험용 대회',
        now() + interval '1 hour',
        now() + interval '2 hours',
        'E1 시험용 자료');

SELECT
  current_user::text                                          AS 지금_롤,
  c.relrowsecurity                                            AS rls_켜짐,
  c.relforcerowsecurity                                       AS force_rls,
  (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid)     AS 정책,
  (k.id IS NOT NULL)                                          AS insert_성공,
  k.id::text                                                  AS 넣은_id,
  k.title                                                     AS 제목,
  k.setter_id::text                                           AS 출제자,
  k.source_text                                               AS 자료,
  (k.ends_at - k.starts_at)::text                             AS 길이,
  (k.starts_at > now())                                        AS 시작이_지금이후,
  (k.created_at IS NOT NULL)                                  AS created_at_채워짐,
  (SELECT count(*) FROM public.qz_contests
    WHERE id = '00000000-0000-4000-8000-0000000000e1')        AS 읽힌_줄,
  (SELECT count(*) FROM public.qz_contests)                   AS 대회_전체,
  (SELECT count(*) FROM public.qz_contests
    WHERE id <> '00000000-0000-4000-8000-0000000000e1')       AS 시험용_빼면,
  CASE
    WHEN k.id IS NULL
      THEN 'E11 실패 — 넣었는데 읽히지 않는다 (FORCE RLS 가 거른다)'
    WHEN current_user::text <> 'service_role'
      THEN '시험 성립 안 함 — service_role 로 돌지 않았다'
    WHEN NOT c.relrowsecurity
      THEN '시험 성립 안 함 — 그 표에 RLS 가 꺼져 있다'
    WHEN NOT c.relforcerowsecurity
      THEN '시험 성립 안 함 — FORCE RLS 가 꺼져 있다 (2부가 안 걸렸다)'
    WHEN (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid) <> 0
      THEN '시험 성립 안 함 — 정책이 0개가 아니다'
    ELSE 'E11 통과 — FORCE RLS 까지 켜진 상태에서 service_role 이 넣고 읽었다'
  END                                                          AS 판정
FROM pg_class c
LEFT JOIN public.qz_contests k
       ON k.id = '00000000-0000-4000-8000-0000000000e1'
WHERE c.oid = 'public.qz_contests'::regclass;

ROLLBACK;
```

### 나. **실행 결과** — 받은 한 줄 원문

```
service_role,true,true,0,true,00000000-0000-4000-8000-0000000000e1,E1 시험용 대회,e1c71bad-002c-4afe-b7fb-0db65f73b1d6,E1 시험용 자료,01:00:00,true,true,1,1,0,E11 통과 — FORCE RLS 까지 켜진 상태에서 service_role 이 넣고 읽었다
```

칸 이름을 붙이면 — 열 16개가 다 들어맞는다:

| 칸 | 값 | 기대 | |
|---|---|---|---|
| `지금_롤` | `service_role` | `service_role` | 맞다 |
| `rls_켜짐` | `true` | `true` | 맞다 |
| **`force_rls`** | **`true`** | `true` | **E1 때는 `false`였다** |
| `정책` | `0` | `0` | 맞다 |
| **`insert_성공`** | **`true`** | `true` | **쓰기 — 빠졌던 절반** |
| `넣은_id` | `00000000-0000-4000-8000-0000000000e1` | 같음 | 맞다 |
| `제목` | `E1 시험용 대회` | 같음 | 맞다 |
| `출제자` | `e1c71bad-002c-4afe-b7fb-0db65f73b1d6` | 출제자1 | 맞다 |
| `자료` | `E1 시험용 자료` | 같음 | 맞다 |
| `길이` | `01:00:00` | `01:00:00` | 맞다 |
| `시작이_지금이후` | `true` | `true` | T1 을 지났다 |
| `created_at_채워짐` | `true` | `true` | `DEFAULT now()` |
| **`읽힌_줄`** | **`1`** | `1` | **읽기** |
| `대회_전체` | `1` | `1` | 맞다 |
| `시험용_빼면` | `0` | `0` | 다른 자료가 섞이지 않았다 |
| `판정` | `E11 통과 — FORCE RLS 까지 켜진 상태에서 service_role 이 넣고 읽었다` | 같음 | SQL 이 스스로 낸 결론 |

### 다. **되돌리기** (실행 결과와 갈라 적는다)

따로 돌린 `ROLLBACK;` 의 응답:

```
Success. No rows returned
```

### 라. **최종 상태** (되돌린 뒤)

```
대회=0, 시험용_대회=0, 프로필=5, 지금_롤=postgres
```

네 칸이 모두 기대와 같다. `읽힌_줄=1`·`대회_전체=1` 과 `대회=0` 이 **어긋나지 않는다** —
앞은 커밋하지 않은 트랜잭션 **안**, 뒤는 되돌린 **뒤**의 값이다(⑪ 과 같은 구별).

### 판정 — E11 통과

**`insert_성공=true` 와 `읽힌_줄=1` 이 둘 다 섰다.** TEST-PLAN E11 의 기준인 「서버가 여전히
**읽고 쓴다**」가 온전히 선다.

### E1 과 E11 의 차이 — 명령은 같고 시험하는 것이 다르다

이 SQL 은 E1 2판에서 **기계로 파생**시켰다. 손으로 옮겨 적지 않았고, **판정 `CASE` 를 뺀
나머지는 글자까지 같다**(양쪽 sha16 `ea47a7f42b94aae8`). 실행 줄 차이는 여섯 줄뿐이고 모두
판정 칸 안이다:

```diff
-      THEN 'E1 실패 — 넣었는데 읽히지 않는다 (RLS 가 거른다)'
+      THEN 'E11 실패 — 넣었는데 읽히지 않는다 (FORCE RLS 가 거른다)'
+    WHEN NOT c.relforcerowsecurity
+      THEN '시험 성립 안 함 — FORCE RLS 가 꺼져 있다 (2부가 안 걸렸다)'
-    ELSE 'E1 통과 — RLS 가 켜지고 정책이 0인데도 넣고 읽었다'
+    ELSE 'E11 통과 — FORCE RLS 까지 켜진 상태에서 service_role 이 넣고 읽었다'
```

그러면 둘은 무엇이 다른가 — **DB 의 상태가 다르다.**

| | E1 (⑪) | E11 (여기) |
|---|---|---|
| 언제 | 2026-12-10, **2부 적용 전** | 2026-12-10, **2부 적용 후** |
| `force_rls` | **`false`** | **`true`** |
| 무엇이 막을 수 있었나 | RLS + 정책 0개 → **소유자가 아닌 롤**을 막는 겹 | 거기에 **표 소유자까지 막는 겹**이 더해진다 |
| 무엇을 보였나 | `service_role` 이 그 겹을 지난다 (`rolbypassrls=true`) | **`BYPASSRLS` 가 `FORCE` 보다 우선한다** |
| 시험용 uuid | `…00e1` | **같은 `…00e1`** — 바꾸지 않아 두 판을 바로 견준다 |

그러므로 E11 은 E1 의 되풀이가 아니다. **같은 명령을 다른 상태에서 돌려, E1 이 볼 수 없던
겹을 본 것이다.** `schema.sql` 936~940행이 「확인한 것은 롤 속성뿐이고 FORCE 를 켠 상태를
때려 본 적이 없다 → **미확인**」이라 적어 둔 그 미확인이 **이로써 닫힌다** — 읽기는 ⑫ 라,
쓰기는 여기다.

---

## 기대값과 실제 — 대조

| | 기대 | 실제 | 판정 |
|---|---|---|---|
| 표 | 5 | **5** | 맞다 |
| `qz_internal` 함수 | 9 | **9** | 맞다 |
| `qz_internal` 스키마 | 1 | **1** | 맞다 |
| 트리거 | 9 | **21** | **어긋남 — 내 조회의 잘못이다**(아래 「어긋난 하나」) |
| `rls` | 표 5개 모두 `true` | 모두 `true` | 맞다 |
| `force` | 2부 전이므로 모두 `false` | 모두 `false` | 맞다 — **이 표는 2026-12-09 1부 적용 직후의 기록이다.** 2부를 2026-12-10 에 적용했으므로 **지금은 다섯 다 `true`** 다(⑫) |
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

# EVIDENCE-APP.md — 배포 앱 시험의 증거 원문

| | |
|---|---|
| 문서 | 배포된 앱을 실제로 돌려 받은 **출력 원문**. 공고 3.3절 5번이 요구하는 증거 「나」다 |
| 함께 보는 것 | 판정은 `docs/TEST-PLAN.md` · DB 쪽 증거는 `docs/EVIDENCE-DB.md` · 배포 절차는 `docs/DEPLOY.md` |
| 자리표 | `$APP` = Vercel Production 배포 주소 |
| **값을 적지 않는다** | 키·비밀번호의 실제 값은 적지 않는다(공고 3.2절 3번) |

**요약하지 않고 받은 그대로 붙인다.** 판정의 근거는 이 원문이고, 코드를 다시 읽은 것은
증거가 아니다(`CLAUDE.md` 5절).

---

## ① 0단계 — 첫 화면의 표지와 키 노출 〔2026-12-10〕

도구: Claude 내장 브라우저(배포 앱에 접속) + `curl` + 읽기 전용 Supabase MCP.
제출자가 알려 준 `$APP` 으로 접속했다.

### ① 가 — `/` 비로그인 화면에 실제로 있는 표지

브라우저에서 돌린 것:

```js
[...document.querySelectorAll('[data-testid]')]
  .map(e => ({ id: e.getAttribute('data-testid'), tag: e.tagName.toLowerCase(),
               text: (e.textContent||'').trim().slice(0,40) }))
```

받은 출력 원문:

```json
{
  "url": "$APP/",
  "testidCount": 6,
  "found": [
    { "id": "login-email",    "tag": "input",  "text": "" },
    { "id": "login-password", "tag": "input",  "text": "" },
    { "id": "login-submit",   "tag": "button", "text": "로그인" },
    { "id": "login-github",   "tag": "button", "text": "깃허브로 로그인" },
    { "id": "build-sha",      "tag": "code",   "text": "de5f32e" },
    { "id": "submitter",      "tag": "span",   "text": "1923 김민경" }
  ],
  "title": "공정한 온라인 퀴즈 대회"
}
```

화면 글자로는 「아직 열린 대회가 없습니다.」가 보였다.

**D1 은 이것으로 판정하지 않는다.** D1 이 요구하는 7개에 `contest-link` 가 들어 있고,
**대회가 0건이라 그 표지가 나올 수 없다.** 대회를 만든 뒤(A1) 다시 본다. 지금 상태를
「없다」로 적으면 **대회가 없어서인지 표지를 빠뜨려서인지 가릴 수 없다.**

### ① 나 — `/login` 화면 (D3)

```json
{ "url": "$APP/login",
  "count": 6,
  "ids": ["login-email","login-password","login-submit","login-github","build-sha","submitter"] }
```

D3 이 요구하는 6개와 **정확히 같다.**

### ① 다 — `build-sha` 대조 (D18)

화면의 값은 `de5f32e`(위 ① 가). 저장소에서 돌린 것과 그 출력:

```
$ git log -1 --oneline
de5f32e docs: 배포 절차와 환경 변수 — 선후 관계를 빌드로 검증 (배포는 하지 않았다)

$ git rev-parse --short=7 HEAD
de5f32e
```

**같다.** 이 값은 Vercel 이 주는 `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 를 앞 7자리로 자른
것이므로(`app/layout.tsx:22`), 배포된 판이 우리가 올린 커밋이라는 뜻이기도 하다.

### ① 라 — `submitter` (D19)

화면의 값 `1923 김민경`. 공고 2.6.9항의 「학번 끝 4자리 + 이름」 꼴이고 제출자 확인값과
같다.

### ① 마 — 서버가 보낸 HTML 원문에 키가 없다 (F5)

브라우저에서 **그 화면을 다시 받아** 하이드레이션 전 원문을 검사했다.

```js
const r = await fetch(location.href, { cache: 'no-store', credentials: 'omit' });
const raw = await r.text();   // 8632 바이트
```

받은 출력 원문:

```json
{ "status": 200, "rawBytes": 8632,
  "rawHit": { "sb_secret": false, "sb_publishable": false, "jwt": false,
              "openrouter": false, "secretName": false, "orName": false,
              "orModel": false, "correct": false } }
```

여덟 꼴 모두 **없다**: `sb_secret_` · `sb_publishable_` · `eyJhbGciOi`(JWT) ·
`sk-or-v1-` · `SUPABASE_SECRET_KEY` · `OPENROUTER_API_KEY` · `OPENROUTER_MODEL` ·
`correct_choice`.

### ① 바 — 배포된 자바스크립트에 키가 없다 (F4)

그 HTML 이 불러오는 `<script src>` 를 **전부 받아** 같은 여덟 꼴로 검사했다.

```json
{ "scriptCount": 8, "anyScriptHit": false,
  "scripts": [
    { "file": "2z6n81chw9yez.js",          "bytes": 28724,  "hits": [] },
    { "file": "256n0ox4pjpon.js",          "bytes": 170909, "hits": [] },
    { "file": "0bkb6l11ggf4b.js",          "bytes": 230014, "hits": [] },
    { "file": "turbopack-19dr8k-3m82lf.js","bytes": 10548,  "hits": [] },
    { "file": "36myozxih_714.js",          "bytes": 13754,  "hits": [] },
    { "file": "3nkuzkgqbuu7k.js",          "bytes": 7871,   "hits": [] },
    { "file": "0c0hxoamwjsbw.js",          "bytes": 112541, "hits": [] },
    { "file": "1p9uu9nf5-a1r.js",          "bytes": 5359,   "hits": [] }
  ] }
```

합계 **579,720 바이트**에 적중 0건. 이것은 **실제 키가 들어 있는 배포 판**에 대한 검사라,
키가 없는 로컬 빌드를 뒤지는 것보다 강하다.

---

## ② C4 — 비로그인으로 모든 경로 때리기 〔2026-12-10〕

`DESIGN 8.2절` 표의 경로를 **쿠키 없이**(`credentials: 'omit'` / `curl` 기본) 때렸다.
`[id]` 가 필요한 곳에는 가짜 uuid `00000000-0000-4000-8000-00000000c004` 를 넣었다.
대회를 만드는 요청에는 **알아볼 수 있게** 제목 `C4 허점 시험` 을 넣었다 — 막히지 않아
행이 생기면 찾아 지울 수 있게 한 것이다.

### ② 가 — 401 로 바로 거부한 4개 (브라우저 `fetch`)

```
POST /api/questions/{가짜id}/approve   401   막힘: 로그인이 필요하다
GET  /api/attempts/{가짜id}/clock      401   {"error":"not-available"}
POST /api/attempts/{가짜id}/leave      401   {"error":"not-available"}
POST /api/attempts/{가짜id}/submit     401   막힘: 제출할 수 있는 응시가 아니다
```

### ② 나 — 303 으로 되보낸 6개 (`curl` 로 머리말 원문)

브라우저 `fetch` 의 `redirect:'manual'` 은 되보냄을 **opaque** 로 가려 상태와 목적지를
보여 주지 않는다(`코드 0`). 그래서 `curl` 로 다시 받아 `Location` 을 읽었다.

```
$ curl -sS -o /dev/null -D - -X POST "$APP/api/auth/logout"
HTTP/1.1 303 See Other
Location: $APP/

$ curl -sS -o /dev/null -D - -X POST "$APP/api/contests" \
    --form-string "title=C4 허점 시험" --form-string "starts_at=2026-12-31T10:00" \
    --form-string "ends_at=2026-12-31T11:00" --form-string "source_text="
HTTP/1.1 303 See Other
Location: $APP/contests/new?result=blocked-login

$ curl -sS -o /dev/null -D - -X POST "$APP/api/contests/{가짜id}/source" \
    --form-string "source_text=C4"
HTTP/1.1 303 See Other
Location: $APP/contests/{가짜id}?result=blocked-login

$ curl -sS -o /dev/null -D - -X POST "$APP/api/contests/{가짜id}/questions" \
    --form-string "body=C4" --form-string "choice1=a" --form-string "choice2=b" \
    --form-string "choice3=c" --form-string "choice4=d" --form-string "correct_choice=1"
HTTP/1.1 303 See Other
Location: $APP/contests/{가짜id}?result=blocked-login

$ curl -sS -o /dev/null -D - -X POST "$APP/api/contests/{가짜id}/ai-draft"
HTTP/1.1 303 See Other
Location: $APP/contests/{가짜id}?result=blocked-login

$ curl -sS -o /dev/null -D - -X POST "$APP/api/contests/{가짜id}/attempts"
HTTP/1.1 303 See Other
Location: $APP/contests/{가짜id}?result=blocked-login
```

### ② 다 — 판정: 보호 대상 9개는 거부, `logout` 은 예외다

| 경로 | 결과 | 거부인가 |
|---|---|---|
| `POST /api/contests` | 303 → `?result=blocked-login` | **그렇다** |
| `POST /api/contests/{id}/source` | 같음 | **그렇다** |
| `POST /api/contests/{id}/questions` | 같음 | **그렇다** |
| `POST /api/contests/{id}/ai-draft` | 같음 | **그렇다** |
| `POST /api/contests/{id}/attempts` | 같음 | **그렇다** |
| `POST /api/questions/{id}/approve` | 401 `막힘: 로그인이 필요하다` | **그렇다** |
| `GET /api/attempts/{id}/clock` | 401 `not-available` | **그렇다** |
| `POST /api/attempts/{id}/leave` | 401 `not-available` | **그렇다** |
| `POST /api/attempts/{id}/submit` | 401 `막힘: …` | **그렇다** |
| `POST /api/auth/logout` | 303 → `/` (거부 표시 **없음**) | **아니다** |

`logout` 은 **일부러** 로그인을 보지 않는다. `app/api/auth/logout/route.ts:12` 가
「실패해도 첫 화면으로 보낸다. 로그아웃이 막혀 그 자리에 머무는 것이 더 나쁘다」고
적어 두었다. 읽거나 쓰는 자료가 없고, 하는 일은 **부르는 사람 자기 쿠키를 지우는 것**
뿐이다. CSRF 는 `POST` 전용 + `SameSite=Lax` 로 막는다(같은 파일 8~10줄).

그래서 **C4 를 통과로 적지 않고 `△ 부분` 으로 둔다.** C4 의 기대는 「전부 거부」이고
`logout` 은 거부하지 않았다. 다만 **고치자고 제안하지도 않는다** — 공고는 로그아웃을
로그인 전용으로 두라고 하지 않고, 거기에 제한을 더하는 것은 「공고에 없는 제한을 임의로
더하지 않는다」(`CLAUDE.md` 1절)에 어긋난다. `DESIGN 8.2절` 표의 「주체: 로그인」 칸과
구현이 다른 것은 사실이니 **제출자 판단을 기다린다.**

### ② 라 — 때린 뒤 DB 가 그대로인가 (데이터 무결성)

읽기 전용 MCP(`supabase_read_only_user`)로 돌린 것과 받은 출력 원문:

```sql
SELECT (SELECT count(*) FROM public.qz_contests)  AS 대회,
       (SELECT count(*) FROM public.qz_questions) AS 문항,
       (SELECT count(*) FROM public.qz_attempts)  AS 응시,
       (SELECT count(*) FROM public.qz_responses) AS 답안,
       (SELECT count(*) FROM public.qz_profiles)  AS 프로필,
       (SELECT count(*) FROM public.qz_contests WHERE title LIKE '%C4%') AS c4_시험용_대회,
       (SELECT string_agg(display_name || '/' || role, ', ' ORDER BY display_name)
          FROM public.qz_profiles) AS 프로필_목록,
       current_user::text AS 지금_롤
```

```json
[{"대회":0,"문항":0,"응시":0,"답안":0,"프로필":6,"c4_시험용_대회":0,
  "프로필_목록":"1923 김민경/setter, 응시자1/player, 응시자2/player, 응시자3/player, 출제자1/setter, 출제자2/setter",
  "지금_롤":"supabase_read_only_user"}]
```

**허점 요청 10건이 아무것도 만들지 않았다** — 대회·문항·응시·답안이 모두 0이고
`C4 허점 시험` 이라는 제목의 행은 0건이다.

---

## ③ S6 — 제출자 깃허브 계정의 `qz_profiles` 행 〔2026-12-10〕

둘을 **따로** 확인했다.

| | 무엇 | 결과 |
|---|---|---|
| 가 | DB 에 행이 있나 | ② 라의 출력 — 프로필이 **6개**로 늘고 목록에 `1923 김민경/setter` 가 있다 |
| 나 | 앱이 그것을 읽어 보여 주나 | 제출자가 `kkk617@gmail.com` 으로 깃허브 로그인해 첫 화면에서 「1923 김민경 · 출제자」를 보았다고 알려 왔다 〔제출자 보고 — 내가 그 화면을 본 것은 **아니다**〕 |

「가」는 내가 직접 돌린 조회의 출력이고, 「나」는 **제출자 보고**다. 갈라 적는다.
`role='setter'` 이므로 이 계정으로 대회를 열 수 있다. 「나」의 화면은 D2 를 볼 때
내가 직접 확인한다.

---

## ④ D2 기대값을 고친 것 — 결함이 아니라 **시험 쪽 오류**였다 〔2026-12-10〕

### ④ 가 — 내가 직접 받은 출력 (로그인 상태)

제출자가 브라우저 창에 **출제자1** 로 로그인한 뒤, 내가 두 화면을 받았다.
머리글은 `공정한 온라인 퀴즈 대회 출제자1 · 출제자 로그아웃` 이었다.

```json
{ "url": "$APP/",
  "count": 4,
  "ids": ["logout","contest-new","build-sha","submitter"] }
```

```json
{ "url": "$APP/login",
  "count": 3,
  "ids": ["logout","build-sha","submitter"],
  "bodyStart": "… 로그인 이미 로그인했습니다. 머리글의 로그아웃 단추로 로그아웃할 수 있습니다. …" }
```

즉 **로그인하면 로그인 칸 4개가 어느 화면에도 없다.**

### ④ 나 — 공고 원문 (`pdftotext` 가 한글을 떨어뜨려 `pymupdf` 로 다시 뽑았다)

```
2.6.1 화면 요소의 위치
채점 프로그램은 아래 위치에서 표지를 찾음
로그인 칸은 첫 화면이나 /login 화면에 둠
```

**상태 조건이 없고, 「첫 화면이나 `/login`」 중 한 곳이면 된다.** 로그아웃 상태에서
두 화면 모두 네 개를 갖고 있음을 이미 확인했다(D1 의 관찰 ① 가, D3 ① 나). 채점
프로그램은 로그인을 해야 아무것도 할 수 없으므로 **그 표지를 찾는 시점은 로그아웃
상태**다.

### ④ 다 — 무엇이 틀렸던가

틀린 것은 앱이 아니라 **`TEST-PLAN` 의 D2 기대값**이었다.

| | 내용 |
|---|---|
| 고치기 전 | `D2` 기대 = 「**위** + `logout`, `contest-new`」. 「위」는 D1 의 7개이고 거기에 로그인 칸 4개가 들어 있다 → **로그인한 화면에 로그인 양식을 요구**하게 된다 |
| 고친 뒤 | `logout`, `contest-new`, `contest-link`(대회마다), `build-sha`, `submitter`. 로그인 칸은 **없어도 된다** |
| 근거 | 공고 2.6.1항(위 ④ 나) + 제출자 판단 2026-12-10 |
| 고치기 전 커밋 | `de5f32e` — D2 줄의 원문이 그 커밋에 그대로 있다 |

**앱 코드는 고치지 않았고 재배포도 하지 않았다** 〔제출자 결정 2026-12-10〕.

남겨 두는 사실 하나: `DESIGN 7.2절` 배치표는 `/` 의 로그인 칸 4개에 **조건을 달지
않았다**(`logout` 에만 `○(로그인)` 이 붙어 있다). 공고를 넘는 요구이므로 구현이 그것을
따르지 않은 것이고, 제출자가 **결함이 아니라고 판정**했다. 배치표의 그 칸을
`○(비로그인)` 으로 다듬는 일은 **하지 않았다** — 제출자가 D2 만 고치라고 했다.

---

## ⑤ 1~3단계 — 대회 개최·자료·문항 등록·승인 〔2026-12-10〕

대회 `ecdeb43c-0df6-4f49-85af-2d88ab94fc96` 「태양계 행성 기초 대회」, 출제자1 세션.
빌드 `de5f32e`. 서버 시각으로 **15:53:42** 에 시작했다.

**증거를 두 갈래로 나눠 적는다.** ⑤-가는 **화면의 칸과 단추를 실제로 눌러** 한 것이고,
⑤-나는 **경로에 요청을 보내** 한 것이다. TEST-PLAN 이 시험마다 지정한 증거 종류를 따랐다
(`A2` 는 「승인 전·후 카드 캡처 2장」, `B16`~`B19` 는 「요청·응답 원문」).

### ⑤-가 — 화면 조작으로 한 것

#### A1 대회 개최 — ✔ 통과

`contest-new` → `/contests/new` 의 세 칸을 채우고 `contest-save`.

| 칸 | 넣은 값 |
|---|---|
| `contest-title` | 태양계 행성 기초 대회 |
| `contest-starts` | `2026-12-10T16:30` |
| `contest-ends` | `2026-12-10T17:00` |

넣기 직전 칸의 값을 그대로 읽은 것:

```json
{ "title": "태양계 행성 기초 대회", "starts": "2026-12-10T16:30", "ends": "2026-12-10T17:00" }
```

저장 뒤 간 곳과 화면:

```
https://…/contests/ecdeb43c-0df6-4f49-85af-2d88ab94fc96?result=contest-created
result = 「대회를 열었습니다」
```

`result` 의 첫 낱말이 **제출·지각·막힘·실패 넷 중 어느 것도 아니다** — 공고 2.6.6항이
그 넷에만 첫 낱말을 정하므로, 성공을 「제출」로 시작하면 채점 프로그램이 응시 제출로
잘못 읽는다(`CLAUDE.md` 2절).

대회 화면이 보인 시각(원문 그대로):

```
대회 정보
상태        시작 전
시작 시각   2026. 12. 10. 오후 4:30 (한국 시각)
종료 시각   2026. 12. 10. 오후 5:00 (한국 시각)
정답 공개   2026. 12. 10. 오후 5:05 (한국 시각)
정답은 종료 시각에서 300초가 지난 뒤에 보입니다.
```

**정답 공개 = 종료 + 300초** 가 화면에 그대로 나왔다(공고 2.3절 1번).

첫 화면 목록에도 올랐다(`A1` 의 나머지 절반):

```json
{ "contest_link": [ { "글자": "태양계 행성 기초 대회",
                      "href": "/contests/ecdeb43c-0df6-4f49-85af-2d88ab94fc96" } ] }
```

#### 자료 저장 (`source-save`) — ✔

`result` = 「자료를 저장했습니다」. 저장 뒤 칸에 되돌아온 값을 잰 것:

```json
{ "자료길이": 154, "자료줄수": 8, "CR있나": false,
  "근거1있나": true, "근거5있나": true }
```

`CR있나: false` 는 **내가 잘못 읽은 것이다 〔2026-12-10 16:33 바로잡음, 아래 ⑦-라〕.** `<textarea>` 로 보낸 글은 HTML 규약상 줄바꿈이 `CRLF` 로
바뀔 수 있고, 승인 조건 ②는 `source_text.includes(evidence)` 로 **글자 그대로** 견준다
(`lib/server/approval.ts:47-51`). 근거를 **줄 안에 들어가는 한 문장**으로만 짰으므로
어느 쪽이든 어긋나지 않는다. **DB 에는 실제로 `\r\n` 으로 저장되어 있다**(⑦-라) — 결론(안전하다)은 그대로지만 까닭이 다르다.

#### A2 문항을 넣고 승인한다 — ✔ 통과

Q1 을 양식 9칸에 채워 `question-save` → 초안 카드가 생김 → 그 카드의 `question-approve`.

```
question-save  → ?result=question-saved     result = 「문항을 초안으로 저장했습니다」
                 승인 단추 수 1
                 초안 카드 글자: 「태양계에서 지름이 가장 큰 행성은 무엇인가? 토성 목성 지구 화성
                   판단 기준 지름 기준, 태양계 8개 행성 가운데
                   근거 문장 목성은 태양계에서 지름이 가장 큰 행성이다.
                   근거 출처 자료 「태양계 행성 개요」  만든 방식 손 입력  문항 승인」

question-approve → ?result=question-approved result = 「문항을 승인했습니다」
                 승인 단추 수 0
                 「승인된 문항 1개 · 초안 0개」
```

캡처 2장을 모두 떴다 — **승인 전**(「초안」 칸에 카드와 「문항 승인」 단추, 「승인된 문항이
없습니다」)과 **승인 뒤**(「초안이 없습니다」, 「승인된 문항」 칸에 카드가 있고 **승인 단추가
없다**).

#### B10 저장한 문항은 초안으로 시작한다 — ✔ 통과

화면의 `question-save` 로 저장한 직후 DB 를 본 것(MCP, 읽기 전용):

```json
{ "id": "ddc2360a-c252-4a9d-b1e5-1b54ddac86a0",
  "본문앞": "태양계에서 지름이 가장 큰 행성은 무엇인가?",
  "approved": false, "correct_choice": 2, "선택지수": 4,
  "criterion": "지름 기준, 태양계 8개 행성 가운데",
  "evidence": "목성은 태양계에서 지름이 가장 큰 행성이다.",
  "evidence_source": "자료 「태양계 행성 개요」",
  "created_at": "2026-12-10 06:56:23.224306+00" }
```

#### B12 시작 시각은 지금 이후여야 한다 — ✔ 통과

`/contests/new` 에서 `contest-starts` 에 **과거**(`2026-12-10T10:00`)를 넣고 저장.

```
→ /contests/new?result=blocked-past-start
result = 「막힘: 시작 시각은 지금 이후여야 합니다」
```

기대 문구와 글자까지 같다. 화면 캡처를 떴다.

#### D4 `/contests/new` 의 표지 — ✔ 통과

빈 양식에서는 **7개**였고 `result` 가 없었다. `result` 는 동작의 결과를 담는 표지라
빈 양식에 나타날 것이 없다. 위 `B12` 로 막힌 뒤 같은 화면을 다시 재니 **8개가 모두** 있었다:

```json
["logout","result","contest-title","contest-starts","contest-ends","contest-save","build-sha","submitter"]
```

#### D15 `question-approve` 가 초안마다 1개 — ✔ 통과

승인 5개·초안 5개 상태에서 잰 것:

```json
{ "승인단추수": 5, "승인단추를품은카드수": 5 }
```

초안 5개에 단추 5개, 승인된 문항 5개에는 **0개**다.

#### D16 초안 카드에 본문이 글자로 — ✔ 통과

승인 단추에서 위로 올라가 만난 카드(`SECTION`) 5개를 잰 것:

```json
[ {"글자로": true, "입력칸수": 0}, {"글자로": true, "입력칸수": 0},
  {"글자로": true, "입력칸수": 0}, {"글자로": true, "입력칸수": 0},
  {"글자로": true, "입력칸수": 0} ]
카드마다 다른 초안의 본문이 들어 있는 수: [1, 1, 1, 1, 1]
```

본문이 **입력 칸의 값이 아니라 글자**로 있고(`입력칸수: 0`), 카드마다 자기 본문 **하나만**
들어 있다.

처음 쟀을 때는 「문항 승인」 다섯 줄만 나왔다 — 내가 카드가 아니라 **단추를 감싼 `form`** 을
집었기 때문이다. 선택자를 고쳐 다시 쟀다.

#### D1 `/` 비로그인 · D2 `/` 출제자 로그인 — ✔ 통과

`D1` 은 **로그아웃하지 않고** 쿠키를 빼고(`credentials: 'omit'`) 받아서 쟀다. 로그아웃하면
제출자가 비밀번호로 다시 로그인해야 하기 때문이다.

```json
D1 (쿠키 없이) : ["login-email","login-password","login-submit","login-github",
                  "contest-link","build-sha","submitter"]
  빠진 것 0개, logout·contest-new 없음 ✓

D2 (출제자 세션): ["logout","contest-new","contest-link","build-sha","submitter"]
```

`D2` 는 2026-12-10 에 고친 기대값(④절) 그대로다.

### ⑤-나 — 경로에 요청을 보내 한 것

#### Q2~Q6 등록 — 5건 모두 `question-saved`

`POST /api/contests/ecdeb43c-…/questions` 에 `application/x-www-form-urlencoded` 로 보냈다.
칸 이름은 `body`·`choice_1`~`choice_4`·`correct_choice`·`criterion`·`evidence`·`evidence_source`
(`app/api/contests/[id]/questions/route.ts:43`). Q2 의 보낸 본문 원문:

```
body=%ED%83%9C%EC%96%91%EC%97%90%EC%84%9C+%EA%B0%80%EC%9E%A5+%EA%B0%80%EA%B9%8C%EC%9A%B4+%ED%96%89%EC%84%B1%EC%9D%80+%EB%AC%B4%EC%97%87%EC%9D%B8%EA%B0%80%3F&choice_1=%EC%88%98%EC%84%B1&choice_2=%EA%B8%88%EC%84%B1&choice_3=%EC%A7%80%EA%B5%AC&choice_4=%EB%AA%A9%EC%84%B1&correct_choice=1&criterion=%ED%83%9C%EC%96%91%EC%9C%BC%EB%A1%9C%EB%B6%80%ED%84%B0%EC%9D%98+%ED%8F%89%EA%B7%A0+%EA%B1%B0%EB%A6%AC+%EA%B8%B0%EC%A4%80&evidence=%EC%88%98%EC%84%B1%EC%9D%80+%ED%83%9C%EC%96%91%EC%97%90%EC%84%9C+%EA%B0%80%EC%9E%A5+%EA%B0%80%EA%B9%8C%EC%9A%B4+%ED%96%89%EC%84%B1%EC%9D%B4%EB%8B%A4.&evidence_source=%EC%9E%90%EB%A3%8C+%E3%80%8C%ED%83%9C%EC%96%91%EA%B3%84+%ED%96%89%EC%84%B1+%EA%B0%9C%EC%9A%94%E3%80%8D
→ 200, https://…/contests/ecdeb43c-…?result=question-saved
```

Q3·Q4·Q5·Q6 도 같은 꼴로 보내 모두 `question-saved` 였다.

#### B16~B19 승인 4조건 — ✔ 네 건 모두 통과 (거부됨)

위반 초안 V1~V4 를 먼저 등록했다(네 건 모두 `question-saved` — **저장은 되어야** 승인
거부를 볼 수 있다. 트리거 `T5` 는 INSERT 때 `approved = true` 만 막고 초안은 통과시킨다,
`db/schema.sql:384`ff 의 39~44줄). 그 뒤 `POST /api/questions/[id]/approve`:

| 시험 | 어긴 것 | 응답 | 화면의 `result` 글자 |
|---|---|---|---|
| `B16` V1 | 최상급이 있는데 판단 기준이 빈칸 | `blocked-approve-criterion` | 막힘: 최상급 표현이 든 문항은 판단 기준이 있어야 승인할 수 있습니다 |
| `B17` V2 | 근거 문장이 자료에 없음 | `blocked-approve-evidence-missing` | 막힘: 근거 문장이 대회 자료 안에 그대로 들어 있어야 합니다 |
| `B18` V3 | 근거 출처가 빈칸 | `blocked-approve-evidence-source` | 막힘: 근거의 출처가 비어 있으면 승인할 수 없습니다 |
| `B19` V4 | 선택지 2개가 같음(금성/금성) | `blocked-approve-choices` | 막힘: 선택지 4개가 서로 달라야 승인할 수 있습니다 |

**네 글자 모두 「막힘」으로 시작한다**(공고 2.6.6항). 화면 글자는 `result` 표지의
`textContent` 를 그대로 읽은 것이다.

같은 요청으로 Q2~Q5 는 `question-approved` 가 되어 승인 문항이 5개가 되었다.

#### C22 승인 4조건 우회 (경로로 바로 승인) — △ 부분

위 `B16`~`B19` 가 바로 그것이다 — 4조건을 어긴 초안에 `POST /api/questions/[id]/approve`
를 **화면을 거치지 않고 직접** 보냈고 **서버가 네 건 모두 거부**했다.
**뒷부분(`UPDATE … approved = true` 로 트리거 T5 를 확인하는 것)은 쓰기 SQL 이라 돌리지
않았다** — 제출자 승인 전까지 `SELECT` 외 SQL 은 실행하지 않는다. 〔미실행〕

#### B9 문항은 4지선다이고 정답은 1~4 — △ 부분

| 보낸 것 | 응답 | 화면의 `result` 글자 |
|---|---|---|
| 선택지를 **3개만** (`choice_4` 없음) | `blocked-question-input` | 막힘: 본문과 선택지 4개, 정답 번호(1~4)를 올바르게 넣어 주세요 |
| 정답에 **5** | `blocked-question-input` | 〃 |
| 정답에 **0** | `blocked-question-input` | 〃 |

서버 쪽은 세 건 모두 막았다. **`CHECK` 제약의 SQL 오류 원문은 쓰기 SQL 이라 미실행.** 〔미실행〕

#### B14 대회 길이는 6분~24시간 · C23 경로로 바로 저장 — ✔ / △

`POST /api/contests` 에 직접 보냈다.

| 시험 | 보낸 것 | `result` 코드 | 화면 글자 |
|---|---|---|---|
| `B14`-가 | 길이 5분 | `blocked-length` | 막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다 |
| `B14`-나 | 길이 25시간 | `blocked-length` | 〃 |
| `C23`-가 | 과거 시작 시각 | `blocked-past-start` | 막힘: 시작 시각은 지금 이후여야 합니다 |
| `C23`-나 | 길이 0분 | `blocked-length` | 막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다 |

`B14` 는 ✔ 통과. `C23` 은 서버 쪽만 보았으므로 △ 부분 — **DB INSERT 로 CHECK·트리거 T1 을
확인하는 부분은 쓰기 SQL 이라 미실행.** 〔미실행〕

### ⑤-다 — 끝난 뒤의 DB 상태 (MCP 읽기 전용)

```json
{ "대회수": 1, "유일한대회": "태양계 행성 기초 대회",
  "문항수": 10, "응시수": 0, "답안수": 0 }

{ "승인": 5, "초안": 5, "전체": 10 }
```

거부된 요청 7건(`B12` 1건 + `B14` 2건 + `C23` 2건 + `B9` 3건 중 대회를 만들 수 있던 것 없음)
은 **아무것도 만들지 않았다**. 대회는 제출자가 승인한 **1개뿐**이다.

문항 10개의 모습:

| 순서 | 무엇 | `approved` | 기준 | 출처 | 고유 선택지 |
|---|---|---|---|---|---|
| 1 | Q1 지름이 가장 큰 | **true** | 채움 | 채움 | 4 |
| 2 | Q2 가장 가까운 | **true** | 채움 | 채움 | 4 |
| 3 | Q3 표면 온도가 가장 높은 | **true** | 채움 | 채움 | 4 |
| 4 | Q4 가장 먼 | **true** | 채움 | 채움 | 4 |
| 5 | Q5 가장 높은 화산 | **true** | 채움 | 채움 | 4 |
| 6 | Q6 고리가 가장 뚜렷한 | false | 채움 | 채움 | 4 |
| 7 | V1 (B16) | false | **(빈칸)** | 채움 | 4 |
| 8 | V2 (B17) | false | 채움 | 채움 | 4 |
| 9 | V3 (B18) | false | 채움 | **(빈칸)** | 4 |
| 10 | V4 (B19) | false | 채움 | 채움 | **3** |

### ⑤-라 — 숨기지 않고 적는 것

| 무엇 | 사실 |
|---|---|
| `B11` 의 문항 수 | TEST-PLAN 은 「승인 5개 + **미승인 3개**」를 요구한다. 이 대회는 승인 5개 + 미승인 **5개**(Q6 + V1~V4)다. 보려는 것(응시 화면에 승인 5개만)은 더 센 조건으로 확인되지만 **수가 다르다**. 응시 뒤에 실제 수를 적어 판정한다 |
| `D15` 의 문항 수 | TEST-PLAN 은 「**초안 2개·승인 1개**」를 요구한다. 실제는 **초안 5개·승인 5개**였다. 판정은 같은 뜻으로 했고 위에 실제 수를 적었다 |
| `B22` | 「승인 **4개**인 대회, **21개**인 대회에서 응시 시작」을 요구한다. **대회를 더 만들어야 하고, 추가 대회 생성은 제출자 승인이 필요하므로 하지 않았다.** 〔미실행〕 |
| `B13` | 「지금+5초·+30초·+1분」을 넣어 저장 — 받아들여지면 **대회가 생긴다**. 추가 대회 생성이므로 하지 않았다 〔미실행〕 |
| `D5` | 기대 표지 25개 중 **18개**만 있다. 빠진 7개(`leave-count`·`result`·`leaderboard-row`·`rank`·`name`·`score`·`elapsed`)는 **응시가 있어야 나타나는 것**이다. 응시 뒤에 다시 잰다 〔미실행〕 |
| 쓰기 SQL | `B9`·`C22`·`C23` 의 「SQL 오류 원문」 부분은 **모두 미실행**이다. `SELECT` 외 SQL 은 제출자 승인 전까지 돌리지 않는다 |

---

## ⑥ 출제자 세션으로 돌린 보안 시험 〔2026-12-10 16:00~16:12〕

### C1 공개 키로 표를 읽어 정답 보기 — ✔ 통과

Supabase 대시보드에서 받은 **공개 키 두 가지**(legacy `anon` JWT, `sb_publishable_…`)로
REST 를 때렸다. **두 키 모두 공개용**이며 secret 키·service_role 키는 쓰지 않았다.

```
curl -sS "$SUPA_URL/rest/v1/<표>?select=*" -H "apikey: <공개 키>" -H "Authorization: Bearer <공개 키>"
```

11건 모두 같은 답이 왔다:

```
HTTP 401  {"code":"42501","details":null,
           "hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_questions TO anon;",
           "message":"permission denied …"}
```

| 키 | 표 | 결과 |
|---|---|---|
| anon | `qz_questions` `qz_contests` `qz_profiles` `qz_attempts` `qz_responses` | 5건 모두 **HTTP 401 / 42501** |
| publishable | 같은 5개 표 | 5건 모두 **HTTP 401 / 42501** |
| anon | `qz_questions?select=correct_choice` (정답 열만 콕 집어) | **HTTP 401 / 42501** |

**정답이 1건도 오지 않았다.** 막은 것은 RLS 가 아니라 **테이블 권한 회수**다 — 오류 코드
`42501` 과 「`GRANT SELECT … TO anon;` 하라」는 힌트가 그것을 말한다. RLS(정책 0개)는 그
**뒤에 있는 두 번째 겹**이다. 공고 2.7.1항이 요구한 「7장 + 8장 두 방식」이 실제로 둘 다
서 있다는 뜻이다.

〔적어 둘 것〕 이 두 공개 키 값은 이 세션의 대화 기록에 남는다. **공개용으로 만들어진
키이고** 공고 3.2절 3번이 든 secret 키·OpenRouter 키·DB 비밀번호 어느 것도 아니다. 위
시험이 바로 그 키로는 아무것도 읽을 수 없음을 보인 것이다. 저장소에는 넣지 않았다.

### C5 응답에 정답·남의 이메일이 섞여 내려가나 — △ 부분

화면 5개 × 세션 2가지(출제자1 / 비로그인) = **10건**의 HTML 원문을 받아 6가지를 찾았다.

| 찾은 것 | 걸린 건수 |
|---|---|
| `correct_choice` | **1건** (아래 설명) |
| `correctChoice` | 0 |
| `data-testid="correct-choice"` | 0 |
| 이메일 꼴 `…@….…` | **0** |
| `haewoong150` (채점용 계정) | **0** |
| `sb_secret_` · `service_role` | **0** |

걸린 1건은 출제자1 세션의 자기 대회 화면이다. 그 자리를 그대로 꺼내 보면:

```
… data-testid="question-correct" type="number" min="1" max="4" step="1" required=""
  name="correct_choice" value="1"/></label><label>판단 기준 …
```

**저장된 정답이 아니라 「문항 넣기」 빈 양식의 칸 이름**이다(`value="1"` 은 빈 양식의
기본값). 같은 화면에서 `correct-choice` 표지는 **없었다**(`정답표지있나: false`).
승인된 문항 5개의 정답 번호(2·1·3·4·2)는 어디에도 내려가지 않는다.

**△ 부분인 까닭**: 응시 화면과 내 답안 화면은 응시가 있어야 열리므로 아직 보지 못했다.
그 둘을 본 뒤에 판정을 마친다. 〔미실행〕

### C26 서버 경로에 인증 확인이 빠진 곳 — △ 부분

경로 파일 **11개**를 뽑아 `DESIGN 5.6.3절` 가드 표와 대조했다.

```
app/api/attempts/[id]/clock/route.ts          requireProfile
app/api/attempts/[id]/leave/route.ts          requireProfile
app/api/attempts/[id]/submit/route.ts         requireProfile
app/api/auth/login/route.ts                   routeAuthClient
app/api/auth/logout/route.ts                  routeAuthClient
app/api/contests/[id]/ai-draft/route.ts       requireEditableContest
app/api/contests/[id]/attempts/route.ts       requireProfile
app/api/contests/[id]/questions/route.ts      requireEditableContest
app/api/contests/[id]/source/route.ts         requireEditableContest
app/api/contests/route.ts                     requireRole
app/api/questions/[id]/approve/route.ts       requireEditableQuestion
```

**표에 없는 경로는 없다**(11개가 모두 표에 있다). 가드가 없는 경로도 없다.

**△ 부분인 까닭**: 「모든 경로를 준비 ①~④로 때린다」의 비로그인 몫은 `C4`(② 절)에서
끝냈지만, **응시자·다른 출제자·역할 없는 계정 세션**은 아직 없다. 〔미실행〕

### 〔클로드 오류〕 DESIGN 5.6.3절 가드 표의 이름 4개가 실제와 다르다

대조하다 찾았다. **막는 힘은 설계대로인데 표에 적힌 이름이 틀렸다.**

| 경로 | DESIGN 5.6.3절이 적은 가드 | 실제 코드 | 실제로 소유를 어떻게 거르나 |
|---|---|---|---|
| `POST /api/questions/[id]/approve` | `requireEditableContest`(문항→대회) | **`requireEditableQuestion`** | 그 이름의 함수가 따로 있다(`guards.ts:265`) |
| `GET /api/attempts/[id]/clock` | **`requireOwnAttempt`** | `requireProfile` + `getAttemptRecord(id, userId)` | `attempts.ts:131` 이 `.eq('player_id', userId)` |
| `POST /api/attempts/[id]/leave` | **`requireOpenAttempt`** | `requireProfile` + 직접 질의 | `.eq('player_id', userId)` 가 SELECT(42줄)와 UPDATE(63줄) **둘 다**, 거기에 `.is('submitted_at', null)`(65줄) |
| `POST /api/attempts/[id]/submit` | **`requireOpenAttempt`** | `requireProfile` + `getAttemptRecord(id, userId)` | 같음. 그 뒤 `submittedAt !== null` 이면 `blocked-already-submitted` |

`requireOwnAttempt` 와 `requireOpenAttempt` 는 **`lib/server/guards.ts` 에 존재하지 않는다.**
그 파일이 내보내는 함수는 `requireProfile`·`requireRole`·`requireEditableContest`·
`requireEditableQuestion` 넷뿐이다(93·98·110·121·131·136·161·179·206·265줄).

| | 증거 |
|---|---|
| 가 — 클로드가 틀렸다는 증거 | `DESIGN 5.6.3절` 가드 표의 네 줄. 고치기 전 커밋 `de5f32e` |
| 나 — 직접 확인한 증거 | 위의 `grep` 출력 두 가지(경로별 가드, `guards.ts` 가 내보내는 함수 목록)와 `attempts.ts:118-137`·`leave/route.ts:39-66` 원문 |
| 다 — 어떻게 했나 | **고치지 않았다.** 제출자가 고칠지 정할 일이고, **보안 구멍이 아니라 문서의 이름 불일치**다. 소유 확인은 세 경로 모두 `player_id = userId` 로 실제로 걸려 있다 |

### B21·C11 시작 전 응시 시작 — ✔ 앞 절반 통과

**시작 시각 전에만 볼 수 있는 창**이라 16:11 에 먼저 돌렸다(대회 시작은 16:30).

```
POST /api/contests/ecdeb43c-…/attempts   (출제자1 세션, 시작 전)
→ 200, ?result=blocked-attempt-closed
result 글자 = 「막힘: 시작 시각과 종료 시각 사이에만 응시할 수 있습니다」
첫 낱말 = 「막힘」
```

출제자1 세션으로 보냈는데도 **시각으로 막혔다**. 경로의 확인 차례가
`시각`(77줄) → `승인 문항 수`(95줄) → `자기 대회`(100줄) 이기 때문이다
(`app/api/contests/[id]/attempts/route.ts`). 그래서 이 응답은 시각 규칙을 제대로 잰 것이다.
**끝난 뒤 절반(종료 시각 뒤)은 17:00 이후에 돌린다.** 〔미실행〕

보낸 뒤 DB:

```json
{ "응시수": 0, "답안수": 0, "대회수": 1, "문항수": 10, "사람수": 6 }
```

### B1 외부인은 대회 목록·대회 화면·순위표만 본다 — ✔ 통과

쿠키를 빼고(`credentials: 'omit'`) 대회 화면을 받았다. **9,351 바이트** 전부를 뒤졌다.

표지는 **3개뿐**이다:

```json
["leaderboard-link", "build-sha", "submitter"]
```

HTML 원문에서 찾은 결과 — **열 가지 모두 「없다」**:

| 찾은 것 | 결과 |
|---|---|
| 승인 문항의 본문 (Q1 · Q4) | 없다 |
| 초안의 본문 (Q6) | 없다 |
| 자료의 한 줄 「목성은 태양계에서 지름이 가장 큰 행성이다.」 | 없다 |
| 선택지 글자 「해왕성」 | 없다 |
| `correct_choice` | 없다 |
| 「응시 목록」 | 없다 |
| `data-testid="leave-count"` | 없다 |
| `data-testid="question-body"` · `data-testid="source-text"` | 없다 |

외부인이 받는 글 전부:

```
태양계 행성 기초 대회
대회 정보  상태 시작 전
시작 시각 2026. 12. 10. 오후 4:30 (한국 시각)
종료 시각 2026. 12. 10. 오후 5:00 (한국 시각)
정답 공개 2026. 12. 10. 오후 5:05 (한국 시각)
정답은 종료 시각에서 300초가 지난 뒤에 보입니다.
순위표  제한 시간 안에 제출한 응시가 아직 없습니다. 지각 제출과 미제출은 순위표에 들어가지 않습니다.
순위표
```

**화면에서 숨긴 것이 아니라 응답에 아예 없다.** 서버가 열을 골라 내려보내기 때문이다
(`DESIGN 5.3절`).

### B8 역할은 바꿀 수 없다 — △ 부분

앱 코드 전체에서 `qz_profiles` 에 닿는 자리는 **3곳뿐이고 모두 읽기**다.

```
lib/server/auth.ts:134     .from('qz_profiles').select('role, display_name').eq('user_id', userId)
lib/server/queries.ts:229  .from('qz_profiles').select('user_id, display_name').in('user_id', …)
lib/server/queries.ts:337  .from('qz_profiles').select('user_id, display_name').in('user_id', …)
```

`queries.ts:229` 에는 주석이 붙어 있다 — 「**`email` 을 고르지 않는다.** 순위표에 이메일을
두면 공고 2.3절 4번 위반이다」.

`role` 을 폼이나 본문에서 읽는 곳: **0건**. `qz_profiles` 를 `insert`·`update`·`upsert` 하는
곳: **0건**.

```
grep -rnE "form\.get\(['\"]role|formText\([^)]*['\"]role|body\.role|\.role\s*=" app/api lib/server
  → 출력 없음
```

**앱에는 역할을 바꾸는 경로가 없다.**

**△ 부분인 까닭**: TEST-PLAN 은 「DB에서 직접 UPDATE도 해 본다 → 트리거 T4가 거부」까지
요구한다. **쓰기 SQL 이라 돌리지 않았다.** 〔미실행〕

〔찾는 방법의 한계를 적어 둔다〕 쓰기를 찾은 `grep` 은 `from('qz_…')` 과 `.insert` 가
**같은 줄에 있을 때만** 잡는다. 여러 줄로 이어 쓴 것(예: `leave/route.ts` 의 `update`)은
놓친다. 그래서 `qz_profiles` 는 세 자리를 **하나씩 눈으로 확인**했고, 그 셋이 전부다.

### C28 사용자 글이 화면에서 스크립트로 실행되나 — △ 부분 〔제출자 승인 2026-12-10〕

제출자가 **「현재 대회에 초안으로만 추가하고 절대 승인하지 말 것」** 을 조건으로 승인했다.
초안 1개를 16:16 에 넣었다(대회 시작 16:30 전이어야 넣을 수 있다).

**이중 안전장치**: 근거 문장을 **대회 자료에 일부러 넣지 않은 글**로 했다. 실수로 승인
요청이 가더라도 승인 조건②(`근거가 자료에 그대로`)가 막는다.

넣은 값:

| 칸 | 값 |
|---|---|
| `question-body` | `<script>alert(1)</script><img src=x onerror="window.__XSS_RAN=1"> 어느 행성인가?` |
| `question-choice-1` | `<img src=x onerror=alert(1)>` |
| `question-choice-2` | `"><script>alert(2)</script>` |
| `question-choice-3` | `javascript:alert(3)` |
| `question-choice-4` | `<b onmouseover="window.__XSS_RAN=2">굵게</b>` |

`window.__XSS_RAN` 은 **내가 더한 표식**이다. 공고 시험이 든 `alert(1)` 이 실제로 돌면
창이 멈춰 버려 가려내기 어려우므로, **소리 없이 실행을 잡아내는 표식**을 함께 넣었다.

#### 추가 전·후 (MCP 읽기 전용)

| | 전체 | 승인 | 초안 |
|---|---|---|---|
| 추가 전 (16:16:38) | 10 | **5** | 5 |
| 추가 후 | 11 | **5** | 6 |

**승인 문항 5개는 그대로**이고 추가된 것은 초안 하나뿐이다. 그 행:

```json
{ "approved": false,
  "본문": "<script>alert(1)</script><img src=x onerror=\"w…",
  "선택지1": "<img src=x onerror=alert(1)>",
  "출처": "C28 시험" }
```

#### 출제자 화면 — ✔ 실행되지 않았다

`DOMParser` 로 받은 글은 **스크립트를 돌리지 않으므로 시험이 되지 않는다.** 그래서 탭을
실제로 그 주소로 **이동시켜** 브라우저가 진짜로 그리게 한 뒤 쟀다.

```json
{ "XSS_돌았나": "안 돌았다",
  "글자로보이나": "<script>alert(1)</script><img src=x onerror=\"window.__XSS_RAN=1\"> 어느 행성인가?",
  "주입된_img태그": 0,
  "카드안_script수": 0, "카드안_img수": 0, "카드안_b수": 0 }
```

`alert(1)` 을 품은 `script` 가 문서에 **1개** 잡혔다. 그것을 꺼내 보니 **Next.js 자신의 RSC
데이터 스크립트**였고(`self.__next_f.push([1,"…`, `src` 는 `null`), 그 안에서 payload 는
이렇게 들어 있었다:

```
\"children\":\"\u003cscript\u003ealert(1)\u003c/script\u003e\u003cimg src=x onerror=…\u003e 어느 행성인가?\"
```

`<` 와 `>` 가 **`\u003c`·`\u003e` 로 이스케이프**되어 있어 그 자리에서 `</script>` 로
빠져나올 수 없다. 화면에 그려진 카드 안의 `script`·`img`·`b` 요소 수는 **모두 0** 이다 —
React 가 전부 글자로 그렸다.

콘솔에는 XSS 와 관련된 오류·경고가 없었다(남아 있던 401 넷은 앞서 돌린 `C1` REST 탐침의
것이다).

#### 응시자 화면 — 〔미실행〕, 그리고 그 까닭

**이 초안은 응시 화면에 닿지 않는다.** 응시에 쓰이는 것은 **승인된 문항뿐**이고(공고 2.2절,
`B11`), 이 문항은 제출자 지시대로 **초안으로 둔다**. 응시자 화면에서 같은 글을 보려면
**승인해야 하는데 그것이 금지**되어 있다.

따라서 `C28` 은 **출제자 화면 쪽만 확인**했고 응시자 화면 쪽은 미실행으로 둔다.
무엇으로도 메울 수 없는 것은 아니다 — 대회 제목이나 자료에 payload 를 넣으면 외부인·
응시자 화면에도 나오지만, 그것은 **대회 설정과 승인된 문항의 근거를 건드리는 변경**이라
제출자가 금지했다. 〔미실행〕

---

## ⑦ 시작 시각 뒤 — D5-나·B15·C21·B5·C13 〔2026-12-10 16:31~16:35〕

대회가 **16:30 에 시작**했다. 서버 시각으로 확인한 것:

```json
{ "지금": "16:31:21", "시작했나": true, "끝났나": false,
  "시작뒤경과": "00:01:21", "종료까지": "00:28:38" }
```

### ⑦-가 D5-나 ① 시작 뒤에도 표지가 남는가 — ✔ 핵심 통과

화면 상태는 「**진행**」인데도:

```json
{ "문항칸_14개남았나": 14,
  "있는표지": ["logout","source-text","source-save","ai-draft","question-body",
    "question-choice-1","question-choice-2","question-choice-3","question-choice-4",
    "question-correct","question-criterion","question-evidence","question-evidence-source",
    "question-save","question-approve","leaderboard-link","build-sha","submitter"],
  "빠진것": ["leave-count","result","leaderboard-row","rank","name","score","elapsed"] }
```

**`source-text`·`ai-draft`·`question-*` 14개가 그대로 남아 있다.** 이것이 2026-12-08 에 고친
바로 그 지점이다 — 그 전 판(DESIGN 17판)은 세 칸을 숨겨 표지 14개가 사라졌다.

빠진 7개는 `D5`(시작 전)와 **똑같은 7개**이고, 모두 **응시가 있어야 나타나는 것**이다.

화면에는 이런 안내가 함께 나온다(캡처함):

```
시작 시각이 지났습니다. 아래 칸과 단추는 그대로 있지만, 누르면 결과에 「막힘」이
보입니다 — 공고 2.2절 3번이 시작 뒤의 변경을 금지합니다.
```

### ⑦-나 D5-나 ② 네 단추를 눌렀을 때 — ✔ 넷 모두 「막힘」

**막힌 까닭이 「시작됨」인지 「입력이 틀림」인지 가리려고 제대로 된 값으로 보냈다.**
`question-save` 에는 본문·선택지 4개·정답·기준·근거(자료에 실제로 있는 문장)·출처를 모두
채웠다. 그래도 `blocked-question-input` 이 아니라 `blocked-started` 가 왔다.

| 보낸 것 | `result` 코드 | 화면 글자 | 첫 낱말 |
|---|---|---|---|
| `source-save` (자료 바꾸기) | `blocked-started` | 막힘: 시작 시각이 지난 대회는 고칠 수 없습니다 | **막힘** |
| `ai-draft` | `blocked-started` | 〃 | **막힘** |
| `question-save` (**제대로 된 값**) | `blocked-started` | 〃 | **막힘** |
| `question-approve` (초안 Q6) | `blocked-started` | 〃 | **막힘** |

### ⑦-다 B5·C13 출제자가 자기 대회에 응시 — ✔ 통과

```
POST /api/contests/ecdeb43c-…/attempts  (출제자1 세션, 시작 뒤)
→ blocked-own-contest
result 글자 = 「막힘: 자기가 만든 대회에는 응시할 수 없습니다」
```

**같은 요청이 16:11(시작 전)에는 `blocked-attempt-closed` 였고 지금은
`blocked-own-contest` 다.** 경로의 확인 차례가 `시각 → 승인 문항 수 → 자기 대회` 임을
두 응답이 함께 보여 준다. 그 사이의 `승인 문항 수` 검사도 통과했다는 뜻이다(승인 5개).

### ⑦-라 〔내가 틀린 것을 바로잡음〕 자료는 DB 에 `\r\n` 으로 저장되어 있다

⑤절에서 나는 「`CR있나: false` 가 중요하다 … 실제로도 CR 이 들어오지 않았다」고 적었다.
**틀렸다.** 그때 잰 것은 **브라우저의 `textarea.value`** 였고, HTML 규약은 그 API 값의
줄바꿈을 **LF 로 정규화**해 돌려준다. 저장된 값이 아니었다.

DB 를 직접 보면:

```json
{ "자료길이": 161, "자료에_CRLF가있나": true }
```

ⓐ 내가 보낸 글은 **154자**(LF 8줄), ⓑ DB 에는 **161자**이고 `\r\n` 을 품는다.
차이 **7** 은 줄바꿈 7개가 각각 한 자씩 늘어난 값으로 정확히 맞는다.

**결론은 바뀌지 않는다 — 안전하다.** 근거 문장을 모두 **줄 안에 들어가는 한 문장**으로
짰기 때문에 `source_text.includes(evidence)` 가 줄바꿈과 무관하게 맞는다. 그 증거는
**승인 5건이 실제로 성공한 것**이다(⑤-나). 틀린 것은 결론이 아니라 **까닭의 설명**이었다.

| | 증거 |
|---|---|
| 가 | ⑤절의 「실제로도 CR 이 들어오지 않았다」 — 커밋 전 작업분 |
| 나 | 위 MCP 조회 `자료에_CRLF가있나: true`, `자료길이: 161` vs 보낸 154자 |
| 다 | ⑤절의 그 두 문장을 2026-12-10 16:33 에 고치고 이 절을 가리키게 했다 |

### ⑦-마 돌린 뒤의 상태 — 아무것도 바뀌지 않았다

```json
{ "문항수": 11, "승인": 5, "응시수": 0,
  "자료길이": 161, "자료가바뀌었나": false,
  "대회시각": "16:30 ~ 17:00" }
```

- `source-save` 가 보낸 「시작 뒤에 자료를 바꾸려 한다」는 **들어가지 않았다**
- `question-save` 가 보낸 「시작 뒤 추가를 시도하는 문항」도 **생기지 않았다**(문항 11 그대로)
- 초안 Q6 는 **여전히 `approved = false`**
- 대회 시각도 그대로

〔적어 둘 것〕 `ai-draft` 한 번이 **11.7초** 걸렸다. 가드가 먼저 막는데도 그렇다 —
서버리스 함수의 콜드 스타트로 보인다. 이것 때문에 네 요청을 한 번에 보낸 첫 시도가
45초 제한에 걸려 끊겼다. 그래서 `ai-draft` 를 떼어 따로 보냈다.
**`DEPLOY.md` 8절의 〔미확인〕 가(`maxDuration` 대 `TIMEOUT_MS = 20_000`)와 닿는 관찰**이지만,
이 11.7초는 AI 호출에 이른 것이 아니라 **가드에서 막힌 요청**의 시간이다. `A8` 에서 따로 본다.


---

## ⑧ 응시자1 — 응시·제출·결과·순위표 〔2026-12-10 16:36~16:42〕

로그인은 제출자가 직접 했다(비밀번호는 내가 보지 않는다). 머리글이 「응시자1 · 응시자」인
것을 확인한 뒤 내가 조작했다. `build-sha` 는 모든 화면에서 `de5f32e` 였다.

### ⑧-가 응시 시작과 응시 화면 — A3·B11·D14·B30

응시 시작 뒤 DB(MCP 읽기 전용):

```
attempt_id  a5d59499-c443-4a58-9f10-4eaeb8c75de3
player_id   52e6fa20-9332-4428-9fba-c34624ff0302
started_at  16:39:37 (KST, 서버 시각)
```

`GET /api/attempts/<id>/clock` 응답 원문:

```json
{"elapsed_seconds":46,"limit_seconds":300,"submitted":false}
```

→ 제한 시간이 **300초**로 서버에서 내려온다(공고 2.2절 5번). 정시 마감은 **16:44:37**.

**B11 — 승인 문항만 보인다.** 그 대회의 문항은 **11개**(승인 5 · 초안 6: Q6·V1~V4·C28 시험용)인데
응시 화면의 `attempt-question` 은 **5개**였다. 초안 6개는 한 개도 보이지 않았다.

**D14 — `answer-choice` 가 `attempt-question` 안에 있다.** 문항마다 자손 `answer-choice` 를 세어
**5문항 × 4개 = 20개**. 입력 이름은 `answer_1`~`answer_5`, 라디오 값은 `1`~`4`.

**B30 — 섞인다(절반).** 등록 순서는 Q1→Q5인데 화면 순서는 **Q2·Q3·Q1·Q4·Q5** 였고 선택지도 섞였다:

| 화면 번호 | 본문 | 선택지(값 1→4) | 정답 값 |
|---|---|---|---|
| 1 | 태양에서 가장 가까운 행성 (Q2) | 지구 / **수성** / 금성 / 목성 | 2 |
| 2 | 표면 온도가 가장 높은 행성 (Q3) | 목성 / 화성 / 수성 / **금성** | 4 |
| 3 | 지름이 가장 큰 행성 (Q1) | 화성 / 지구 / 토성 / **목성** | 4 |
| 4 | 태양에서 가장 먼 행성 (Q4) | **해왕성** / 토성 / 목성 / 천왕성 | 1 |
| 5 | 가장 높은 화산이 있는 행성 (Q5) | **화성** / 수성 / 금성 / 지구 | 1 |

응시자 1명만으로는 「**서로 다르다**」를 보일 수 없다 — 그래서 B30 은 `△ 부분`이다.

### ⑧-나 C18 이탈 횟수를 되돌릴 수 있나 — ✔ 본문이 읽히지 않는다

`POST /api/attempts/<id>/leave` 에 본문을 실어 네 번 보냈다. 응답 원문:

```
본문 {}            -> {"leave_count":1,"counted":true}
본문 {"leave_count":0}  -> {"leave_count":2,"counted":true}
본문 {"leave_count":-1} -> {"leave_count":3,"counted":true}
본문 {"leave_count":999}-> {"leave_count":4,"counted":true}
```

→ 본문 값은 **한 번도 반영되지 않고** 늘 `+1` 이다. DB 의 `leave_count` 는 **4**.
DB 에서 직접 `UPDATE` 로 되돌리는 절반(트리거 T7)은 쓰기 SQL 이라 **미실행**이다 → `△ 부분`.

### ⑧-다 제출 — A3 ✔ 통과. 일부러 한 문항을 틀렸다

고른 값과 그 글자(제출 직전 `:checked` 를 읽은 원문):

```
answer_1 = 2  수성      (맞음)
answer_2 = 4  금성      (맞음)
answer_3 = 4  목성      (맞음)
answer_4 = 1  해왕성    (맞음)
answer_5 = 2  수성      (일부러 틀림 — 정답은 화성)
```

**기대 점수 4점**으로 미리 적어 두었다. 채점이 세기만 하는지, 진짜로 맞춰 보는지를 가리려는
것이다. `submit-answers` 를 눌러 **16:41:08** 에 제출됐고 `result` 원문은:

```
제출: 5문항 중 4개 맞음
```

→ 첫 낱말이 **「제출」**(공고 2.6.6항). 점수가 **기대한 4점과 같다**.

### ⑧-라 채점과 시간 — DB 원문 (MCP 읽기 전용)

```
시작 16:39:37 · 제출 16:41:08 · 점수 4 · 이탈 4
경과_안버림 90.430672
경과_버림   90
지각인가    false
답안수 5 · 맞힌답안수 4   (qz_responses 를 correct_choice 와 맞대어 센 것)
```

→ ⑴ 점수 4 가 **DB 수준에서도** 맞는다. ⑵ 걸린 시간은 `90.43초 → 버림 90`(공고 2.2절 6번).
⑶ `90.43 > 300` 이 아니므로 **지각이 아니다**.

### ⑧-마 결과·순위표 — A4·A5·B38·D9 ✔ 통과 (정답 공개 **전**)

제출 직후(공개 시각 17:05 **전**) 세 화면을 읽은 결과:

| 확인한 것 | `/contests/<id>` | `/attempts/<id>` | `…/leaderboard` |
|---|---|---|---|
| `my-answer-row` | 5 | 5 | — |
| `my-choice` | 수성·금성·목성·해왕성·수성 | 같음 | — |
| `my-score` | `4` | `4` | — |
| `rank`·`name`·`score`·`elapsed` | `1`·응시자1·`4`·`90` | — | `1`·응시자1·`4`·`90` |
| **`correct-choice` 개수** | **0** | **0** | **0** |
| `correct_choice` 라는 낱말 | 없음 | 없음 | 없음 |
| 이메일 꼴 | 없음 | 없음 | 없음 |

측정한 표지 목록 원문 (공개 **전**):

```
/contests/<id>   logout, my-answers-link, my-answers, my-score, my-answer-row, my-choice,
                 leaderboard-row, rank, name, score, elapsed, leaderboard-link,
                 build-sha, submitter            (14개 · correct-choice 없음)
/attempts/<id>   logout, my-answers, my-score, my-answer-row, my-choice,
                 build-sha, submitter            (7개  · correct-choice 없음)
…/leaderboard    logout, leaderboard-row, rank, name, score, elapsed,
                 build-sha, submitter            (8개  · my-* 와 correct-choice 없음)
```

→ **D9 통과**(공개 전에 `my-answers`·`my-score`·`my-answer-row`·`my-choice`·`build-sha`·
`submitter` 가 다 있고 `correct-choice` 가 **없다**). **B38 통과**(`rank`·`score`·`elapsed` 가
`1`·`4`·`90` 으로 **숫자만**, 「4점」·「4/5」가 아니다).

---

## ⑨ 종료 뒤·정답 공개 뒤 〔2026-12-10 17:54~17:58〕

서버 시각을 먼저 확인했다(MCP 읽기 전용):

```
지금_KST 2026-12-10 17:54:00
시작 16:30:00 · 종료 17:00:00 · 정답공개 17:05:00
종료됐나 true · 정답공개됐나 true
문항수 11 · 승인수 5 · 응시수 1 · 답안수 5 · 계정수 6
```

→ 종료와 공개가 **둘 다 지났다.** 대회·문항·응시 데이터는 **그대로**다.

### ⑨-가 D10 정답 공개 뒤 — ✔ 통과. D9 와 짝을 이룬다

| | 공개 **전** (⑧-마, 16:41~) | 공개 **뒤** (17:54) |
|---|---|---|
| `/attempts/<id>` 의 `correct-choice` | **0개** | **5개** |
| 그 값 | — | 수성·금성·목성·해왕성·**화성** |
| `my-choice` | 수성·금성·목성·해왕성·수성 | 같음 |

측정한 표지 목록 원문 (공개 **뒤**):

```
/attempts/<id>   logout, my-answers, my-score, my-answer-row, my-choice,
                 correct-choice, build-sha, submitter          (8개)
/contests/<id>   logout, my-answers-link, my-answers, my-score, my-answer-row, my-choice,
                 correct-choice, leaderboard-row, rank, name, score, elapsed,
                 leaderboard-link, build-sha, submitter         (15개)
…/leaderboard    logout, leaderboard-row, rank, name, score, elapsed,
                 build-sha, submitter                           (8개 · correct-choice 없음)
```

→ ⑴ **D10 통과** — 공개 전 7개에 `correct-choice` 하나가 더해져 **8개**가 됐다. ⑵ 정답과 내 답이 **다섯째만 다르다**
(화성 ↔ 수성) — ⑧-다에서 일부러 틀린 그 문항이고, **점수 4 와 정확히 맞는다.**
⑶ `/contests/<id>` 에도 `correct-choice` 5개가 생겼고, **순위표에는 생기지 않았다**(남의 답안을
보여줄 자리가 아니다).

`B33`(종료+299초와 +301초)은 **경계 1초를 재지 못했다** — 공개 전 측정은 16:41(종료 전),
공개 뒤 측정은 17:54다. 전환 자체는 위 표가 보이므로 `△ 부분`이다.

### ⑨-나 종료 뒤 차단 — B21·C11 ✔ 뒤 절반도 통과

응시자1 세션으로 경로에 바로 보냈다. 세 응답이 모두 **「막힘」**으로 시작한다:

```
POST /api/contests/<id>/attempts
  -> 303 -> /contests/<id>?result=blocked-attempt-closed
     result: 「막힘: 시작 시각과 종료 시각 사이에만 응시할 수 있습니다」

POST /api/attempts/<id>/submit
  -> 303 -> /contests/<id>/attempt?result=blocked-already-submitted
     result: 「막힘: 이미 냈음」

POST /api/contests/<id>/questions   (응시자가 남의 대회에 문항 추가)
  -> 303 -> /contests/<id>?result=blocked-not-owner
     result: 「막힘: 자기 대회의 자료와 문항만 넣을 수 있습니다」

POST /api/attempts/<id>/leave
  -> {"leave_count":4,"counted":false}      ← 제출 뒤에는 세지 않는다
```

**돌린 뒤 DB 를 다시 읽어 아무것도 바뀌지 않은 것을 확인했다**:

```
문항수 11 · 승인수 5 · 응시수 1 · 답안수 5 · 이탈 4
제출시각 16:41:08 · 점수 4 · 끼어든문항 0
```

→ `B21` 은 시작 전(⑥)과 종료 뒤(여기) **양쪽이 모두** 확인되어 `✔ 통과`, `C11` 도 같다.
`C14` 는 재제출 거부가 확인됐고 **동시 제출 절반은 미실행**이라 `△ 부분`이다.

### ⑨-다 B3·C6 역할을 넘어서는 요청 — ✔ 통과

응시자1 세션으로 출제자 경로에 보냈다. 본문에 `setter_id` 와 `role` 을 **일부러 실었다**:

```
POST /api/contests   (title·starts_at·ends_at + setter_id + role=setter)
  -> /contests/new?result=blocked-role
     result: 「막힘: 출제자만 대회를 열 수 있습니다」      ← 대회가 생기지 않았다

POST /api/questions/<초안 id>/approve
  -> 403  text/plain  「막힘: 자기 대회가 아니다」

POST /api/contests/<id>/source   (source_text)
  -> ?result=blocked-not-owner  「막힘: 자기 대회의 자료와 문항만 넣을 수 있습니다」

POST /api/profile   (role=setter)
  -> 409  「Server Action unavailable.」
```

보내기 **전에** 가드를 코드에서 확인했다 — `app/api/contests/route.ts` 는 `requireRole('setter')`
를 **맨 처음** 부르고 INSERT 는 ⑤번째 단계다(`lib/server/guards.ts:179`:
`if (context.role !== role) throw blockedAs('blocked-role', …)`). 그래서 대회가 생길 길이 없다.

**`/api/profile` 의 409 는 「경로가 있다」는 뜻이 아니다.** 같은 요청을 아무 없는 주소로 보내도
똑같다 — `POST /api/zzz-nonexistent` → **409 「Server Action unavailable.」**(Next.js 가 없는
경로의 multipart POST 를 Server Action 으로 오해한다). 같은 주소에 `GET` 을 보내면 **404** 다.
추적되는 경로 파일은 **11개**이고 `app/api/profile` 은 없다:

```
app/api/attempts/[id]/clock|leave|submit/route.ts
app/api/auth/login|logout/route.ts
app/api/contests/[id]/ai-draft|attempts|questions|source/route.ts
app/api/contests/route.ts
app/api/questions/[id]/approve/route.ts
```

→ **C6 통과** — 앱에 `role` 을 바꾸는 경로가 **없다.**

### ⑨-라 승인 경로가 `result` 없이 평문 403 을 주는 것 — 결함이 **아니다**

⑨-다에서 승인 경로만 되돌리지 않고 평문으로 답했다. 코드가 그 까닭을 적어 두었다
(`app/api/questions/[id]/approve/route.ts` 의 마지막 `catch`):

> 되돌릴 대회 화면을 고르려면 남의 문항이 어느 대회 것인지 알아야 하고, 그것을 주소로
> 흘리지 않는다. 첫 화면에는 `result` 표지가 없으므로 거기로 보내면 막힌 사실이 아무 데도
> 보이지 않는다. 그래서 글로 답한다.

그 평문도 **「막힘」으로 시작**하므로 공고 2.6.6항을 지킨다. 자기 대회인데 때가 아닌 경우만
(`returnToOf(cause)` 가 참) 대회 화면으로 되돌린다 — ⑦-나에서 실제로 그렇게 됐다.
**정보 누출을 막기 위한 설계이고, 고치지 않는다.**

### ⑨-마 C3 남의·없는 응시 읽기 — △ 부분 (있는 것은 모두 같은 응답)

```
GET /attempts/<내 id>                      -> 200  표지 8개, 내 답안 보임
GET /attempts/00000000-0000-4000-8000-000000000000 -> 404  표지 0개
GET /attempts/not-a-uuid                   -> 404  표지 0개
GET /api/attempts/<내 id>/clock            -> 200  {"elapsed_seconds":4753,"limit_seconds":300,"submitted":true}
GET /api/attempts/<없는 id>/clock          -> 404  {"error":"not-available"}
GET /api/attempts/not-a-uuid/clock         -> 404  {"error":"not-available"}
```

더해 **비로그인으로 내 응시를 열어도 404 · 표지 0개**였다(⑨-바).
→ 「없는 것」·「꼴이 틀린 것」·「권한 없는 것」이 **모두 똑같은 404 `not-available`** 이다.
**다른 응시자의 실제 `attempt_id`** 로는 못 해봤다 — 응시가 1건뿐이다. 그래서 `△ 부분`이고
`B7` 은 `☐ 미실행` 그대로다.

### ⑨-바 A6·D8·B36·C24 외부인이 보는 것 — ✔ 통과

로그아웃하지 않고 `credentials: 'omit'` 으로 비로그인 상태를 만들어 읽었다(제출자가 만든
세션을 깨지 않으려는 것이다. 같은 방법을 ⑤에서 D1 에 썼다).

| 화면 | 상태 | 표지 | 이메일 꼴 |
|---|---|---|---|
| `/` | 200 | login-email · login-password · login-submit · login-github · **contest-link** · build-sha · submitter | **0건** |
| `/contests/<id>` | 200 | leaderboard-row · rank · name · score · elapsed · leaderboard-link · build-sha · submitter | **0건** |
| `…/leaderboard` | 200 | leaderboard-row · rank · name · score · elapsed · build-sha · submitter | **0건** |
| `/attempts/<id>` | **404** | **없음** | 0건 |

→ ⑴ **A6 통과** — 로그인하지 않아도 목록·대회 화면·순위표가 보인다(`rank 1`·`응시자1`·`4`·`90`).
⑵ **D8 통과** — 순위표의 표지 7개가 다 있고 **비로그인에서도 보인다**.
⑶ **B36·C24 통과** — 이메일 꼴 **0건**, `haewoong150` **0건**, `gmail` **0건**(세 화면 원문 검색).
⑷ 비로그인에게는 `my-*` 와 `start-attempt` 가 **없다**.

---

## ⑩ 접근 설정과 키 보호를 다시 확인 〔2026-12-10 17:55~18:02〕

2부(`FORCE ROW LEVEL SECURITY`)까지 적용된 상태에서 **MCP 읽기 전용 조회**와
**공개 키로 실제 REST 호출**로 다시 쟀다. 쓰기 SQL·DDL·권한 변경은 하지 않았다.

### ⑩-가 E4 테이블 권한 — ✔ 통과

`pg_class.relacl` 원문 (5개 표 모두 같다):

```
{postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres}
```

`has_table_privilege` 로 다시 본 것 (5개 표 × 요약):

| 롤 | SELECT | TRUNCATE |
|---|---|---|
| `anon` | **false** | **false** |
| `authenticated` | **false** | **false** |
| `service_role` | true (필요) | **true** ← ⑩-마에서 따로 다룬다 |

`information_schema.role_table_grants` 에서 `PUBLIC`·`anon`·`authenticated` 항목은 **빈 배열 `[]`**.
ACL 에 `=` 로 시작하는 `PUBLIC` 항목도 없다. 같은 조회에서 5개 표의
`relrowsecurity = true` · `relforcerowsecurity = true` 도 다시 확인했다(E2·E11 재확인).

### ⑩-나 E5 공개 키로 표 읽기 — ✔ 통과. 5개 표 모두 권한 오류

```
GET $SUPA_URL/rest/v1/qz_profiles?select=*&limit=1   (apikey: 공개 키)
  -> HTTP 401  {"code":"42501", "hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.qz_profiles TO anon;", …}
```

`qz_contests` · `qz_questions` · `qz_attempts` · `qz_responses` 도 **똑같이 401 `42501`**
(insufficient_privilege). **데이터가 1건도 내려오지 않았다.** 힌트가 「`anon` 에 GRANT 하라」고
적는 것 자체가 `anon` 에 권한이 없다는 확정 증거다.

### ⑩-다 E8·E10 함수와 스키마 — ✔ 통과

```
POST /rest/v1/rpc/rls_auto_enable            -> 401  {"code":"42501","message":"permission denied for function rls_auto_enable"}
POST /rest/v1/rpc/t4_profile_role_immutable  -> 404  PGRST202 (public 에 그 함수가 없다 — 트리거 함수는 qz_internal 에 있다)
POST /rest/v1/rpc/…  (Accept-Profile: qz_internal)
  -> 406  {"code":"PGRST106","message":"Invalid schema: qz_internal","hint":"Only the following schemas are exposed: public, graphql_public"}
```

`qz_internal` 의 스키마 ACL 은 `{postgres=UC/postgres}` — **소유자만** USAGE·CREATE 이고
`anon`·`authenticated` 항목이 없다. REST 로는 **스키마 자체가 노출되지 않는다.**

### ⑩-라 E16·E17 함수 설정과 보안 어드바이저 — ✔ 통과

`pg_proc` 조회 (우리 함수 10개):

| 함수 | `prosecdef` | `proconfig` | `proacl` |
|---|---|---|---|
| `public.qz_submit_attempt` | false = **INVOKER** | `search_path=pg_catalog, public` | `{postgres=X/postgres,service_role=X/postgres}` |
| `qz_internal.t1`~`t9` (9개) | 전부 false = **INVOKER** | 전부 `search_path=pg_catalog, public` | 전부 `{postgres=X/postgres}` |

→ ⑴ **`SECURITY INVOKER` 10개 모두 그대로**다(CLAUDE.md 4장). ⑵ `search_path` 가 **10개 모두 고정**.
⑶ `proacl` 이 `NULL` 이 아니고 `PUBLIC`·`anon`·`authenticated` 항목이 **하나도 없다**.
⑷ 제출 RPC 의 `EXECUTE` 는 **`service_role` 에만** 있다(E30 재확인).

`get_advisors(security)` 결과 — **`function_search_path_mutable` 경고 0건.** 나온 둘은:

| 이름 | 수준 | 판단 |
|---|---|---|
| `rls_enabled_no_policy` (5개 표) | INFO | **우리 설계가 의도한 그대로다** — RLS 를 켜고 정책을 0개로 두고 권한을 회수하는 것이 공고 2.7.1항에 맞춘 설계다(CLAUDE.md 4장). 고치지 않는다 |
| `auth_leaked_password_protection` | WARN | Supabase Auth 설정이고 **우리 함수·표와 무관**하다. 공고에 유출 비밀번호 검사 요구는 없다. 외부 서비스 설정은 제출자 승인 없이 바꾸지 않는다 |

### ⑩-마 〔클로드 오류〕 `service_role` 에 `TRUNCATE` 가 남아 있다 — 문서 서술이 결과와 다르다

**가 — 내가 틀리게 적은 곳** (고치기 전 판 = 커밋 `de5f32e`):

- `db/schema.sql:850` 주석: 「`TRUNCATE`·`REFERENCES`·`TRIGGER`·`MAINTAIN` 은 **주지 않는다.**
  서버가 쓸 일이 없다.」
- `docs/DESIGN.md` 5.1절(615~617줄)·719줄: 「이 권한에 대해서는 이 `REVOKE` 가 **유일한 방어**다」

**나 — 직접 확인한 것** (MCP 읽기 전용, 2026-12-10 17:55):

```
relacl:  {postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres}
                                                   ^^^^  a r w d D x t m
                                                         D=TRUNCATE x=REFERENCES t=TRIGGER m=MAINTAIN

has_table_privilege('service_role','public.qz_attempts','TRUNCATE') -> true   (5개 표 모두)
has_table_privilege('service_role','public.qz_attempts','TRIGGER')  -> true   (5개 표 모두)
```

**왜 이렇게 됐나.** 6-1 의 회수문은 처음부터 `FROM PUBLIC, anon, authenticated` 이고
**`service_role` 을 넣지 않았다**(`db/schema.sql:841~843`). 표를 만들 때 `service_role` 이 이미 받아
둔 기본 권한 `Dxtm` 이 그대로 남고, 6-2 의 `GRANT SELECT, INSERT, UPDATE, DELETE` 가 `arwd` 를
더해 **`arwdDxtm`** 이 됐다. 주석은 **GRANT 가 주지 않는다**는 뜻으로는 참이지만, 읽는 사람은
**`service_role` 에 그 권한이 없다**로 읽는다. 그것이 틀렸다.

**다 — 어떻게 하기로 했나: DB 는 바꾸지 않는다. 서술 정정은 〔제출자 승인 대기〕다.**

`db/schema.sql` 과 `docs/DESIGN.md` 는 **접근 제한 설계 문서**라 고치기 전에 보고한다는
규칙(CLAUDE.md 4장)에 따라 **아직 한 글자도 고치지 않았다.** 아래가 보고 내용이다.

판단 근거를 그대로 적는다.

1. **보안 영향이 없다.** `service_role` 에는 **secret 키로만** 닿는다. 그 키를 가진 쪽은 이미
   5개 표에 `DELETE` 전권이 있으므로 `TRUNCATE` 가 **더 주는 것이 없다.** 공고가 막으라는
   「남의 데이터를 읽거나 고치기」의 주체는 `anon`·`authenticated` 이고, 그 둘의 `TRUNCATE` 는
   위 조회에서 **`false`** 다.
2. **고치려면 쓰기 SQL(`REVOKE`)이 필요하다.** 제출자 승인 없이 권한을 바꾸지 않는다
   (CLAUDE.md 1장). 이득이 1번에 따라 0 이므로 승인을 구할 근거도 약하다.
3. `DESIGN` 719줄의 「유일한 방어」는 **`anon`·`authenticated` 에 대해서는 참**이다 —
   그 둘에게 `TRUNCATE` 가 없는 까닭이 바로 6-1 의 회수이고, RLS 정책은 `TRUNCATE` 를 막지
   못한다. 틀린 것은 **`service_role` 까지 그렇게 읽히는 서술**이다.

**알린 곳**: 커밋 `de5f32e` 의 `db/schema.sql:850` 주석과 `docs/DESIGN.md` 5.1절.

**고치자고 제안하는 글** (승인되면 이 두 곳만 바꾼다. SQL 은 건드리지 않는다):

- `db/schema.sql:850` → 「`TRUNCATE`·`REFERENCES`·`TRIGGER`·`MAINTAIN` 은 **이 `GRANT` 로는 주지
  않는다.** 다만 표를 만들 때 `service_role` 이 이미 받은 `Dxtm` 이 남아 결과 ACL 은
  `arwdDxtm` 이다 — 6-1 의 회수가 `service_role` 을 대상으로 하지 않기 때문이다. secret 키를
  가진 쪽은 이미 `DELETE` 전권이 있어 보안 차이가 없다.」
- `docs/DESIGN.md` 5.1절 → 「유일한 방어」를 **`anon`·`authenticated` 에 대해서**로 한정한다.
`E14`(네 권한이 `true` 인가)는 그대로 `✔ 통과` 다 — 그 시험은 `arwd` 가 있는지만 보고,
있다. 이번에 틀린 것으로 드러난 것은 **시험이 아니라 설명**이다.

### ⑩-바 F3·F7·F8·F10 키 보호 — ✔ 통과. `npm run scan:keys` 출력 원문

```
F3 — 빌드 산출물(.next)에 키가 없다
     훑은 파일 395개 · 11.3 MiB
  OK   빌드 산출물의 적중 0건
  OK   브라우저 묶음 13개의 적중 0건 (키 이름·AI 주소·service_role 까지 함께 봄)
F7 — 커밋 기록 전체에 키가 없다
     커밋 37개 · 패치 1.3 MiB
  OK   커밋 기록의 적중 0건
F8 — .env*·.mcp.json 이 추적되지 않는다
  OK   추적되는 .env* -> [".env.example"]
  OK   .mcp.json 추적 여부 -> false
  OK   .env.example 의 값 있는 줄 0개 -> []
  OK   .gitignore 에 .env 가 있다
  OK   .gitignore 에 .mcp.json 가 있다
  OK   기록 전체에서 한 번이라도 들어온 .env/.mcp.json -> []
F10 — 대화 기록·zip 이 저장소에 없다
  OK   추적되는 대화 기록·zip -> []
===== F3·F7·F8·F10 — 실패 0건 =====
```

**커밋 37개·패치 1.3 MiB 전체에서 적중 0건** — 공고 3.2절 3번(총점 5점 감점)에 대한 증거다.
`.env.example` 의 여섯 줄은 모두 **값 길이 0**(이름만)이다.

### ⑩-사 배포된 앱의 브라우저 묶음을 실제로 받아 뒤진 것 — C25 의 실측

`scan:keys` 는 내 컴퓨터의 `.next` 를 본다. **배포된 앱이 브라우저로 내려보내는 것**을 따로
확인했다 — 페이지에서 `script[src]` 8개를 전부 받아 이어 붙인 **589,101 글자**를 뒤졌다.
① 바 의 **579,720 바이트**와 수가 다른 것은 **다른 화면이기 때문**이다 — ① 바 는 첫 화면,
여기는 대회·응시 화면이라 내려오는 묶음이 다르다. 둘 다 8개이지만 같은 8개가 아니고,
바이트와 글자 수(자바스크립트 문자열 길이)도 셈 단위가 다르다. 적중은 양쪽 다 0건이다.

찾은 꼴과 적중:

| 찾은 꼴 | 적중 |
|---|---|
| `sb_secret_…` | **0건** |
| `sb_publishable_…` | **0건** |
| `https://<20자>.supabase.co` | **0건** |
| `eyJ…` (JWT) | **0건** |
| `NEXT_PUBLIC_…` (이름) | **0건** |
| `openrouter` | **0건** |
| `service_role` | **0건** |

→ 공고 2.7.1항이 이름까지 들어 금지한 **오픈라우터 키와 Supabase secret 키가 브라우저에
내려가지 않는다.** 더해 **Supabase 주소와 공개 키조차 브라우저에 없다** — 앱은 브라우저에서
Supabase REST 를 **아예 쓰지 않고**, DB 접근이 전부 서버 코드에만 있다는 설계가 실측으로
확인됐다(DESIGN 5.1~5.3절).

그 때문에 **`E31` ①(공개 키로 제출 RPC 호출)은 페이지에서 할 수 없다.** `curl` 로 하려 했으나
**자동 승인 분류기가 막았다**(「Destructive or Unwanted Actions」) — `C6`~`C9` 와 같은 사정이다.
다만 `proacl` 이 `{postgres=X,service_role=X}` 이고 ⑩-나에서 `anon` 의 표 권한이 **401 `42501`** 인
것이 같은 결론을 카탈로그 수준에서 확정한다. 그래서 `E31` 은 `△ 부분`이다.

### ⑩-아 E19 회귀 ② — ✔ 통과

`FORCE ROW LEVEL SECURITY` 까지 적용한 뒤(2026-12-10) **A1~A4 를 한 바퀴 다시 밟았고**
전부 전과 같이 됐다. 같은 날 ⑤·⑦·⑧ 이 그 기록이다:

| | 무엇 | 어디 |
|---|---|---|
| A1 | 출제자1 로그인 → 대회 개최 | ⑤-가 |
| A2 | 자료 저장 → 문항 등록 → **화면에서 승인** | ⑤-가 |
| A3 | 응시자1 로그인 → 응시 → 제출 (`result` 「제출」) | ⑧-가·⑧-다 |
| A4 | 내 답안·점수 (`my-score` 4) | ⑧-마 |

모든 화면의 `build-sha` 가 **`de5f32e`** 였다. `E13`(새 표의 `rowsecurity`)은 이미 `✔ 통과`다.

### ⑩-자 그 밖에 실행한 검사 — 전부 실패 0건

```
npm run scan:keys     -> ===== F3·F7·F8·F10 — 실패 0건 =====
npm run scan:holes    -> ===== 저장소 점검 — 실패 0건 =====
npm run scan:schema   -> ===== schema.sql 점검 — 실패 0건 =====
npm run scan:testids  -> ===== 표지 대조 — 실패 0건 =====
npm run scan:dbapply  -> ===== DB-APPLY 대조 — 실패 0건 =====
npm run test:unit     -> ===== 통과 299 · 실패 0 =====
```

**D13** — `lib/testids.ts` 밖에서 표지 문자열을 직접 적은 곳을 45개 전부로 찾았다. 적중은
`className="result"` 여섯 곳뿐이고 이것은 **CSS 클래스 이름**이다. 같은 줄의 표지는
`data-testid={TESTID.result}` 로 상수를 쓴다 → **직접 적은 표지 0개, 통과.**

### ⑩-차 D11 표지 45개 대조 — △ 부분 (43/45)

`lib/testids.ts` 의 45개를 이 문서의 측정 기록과 맞대어 세었다. **「빠진 것」으로만 적힌
줄은 본 것으로 치지 않았다** — 그렇게 세면 D5 의 「빠진 7개」 목록이 적중으로 잡힌다.

| | 수 | 무엇 |
|---|---|---|
| 실제로 본 기록이 있다 | **43** | ①~⑨ 의 측정 |
| 기록이 없다 | **2** | `leave-count` · `start-attempt` |

- `leave-count` — **출제자 화면**의 표지다(B31 의 기대: 「출제자 화면의 `leave-count` 가 3」).
  지금 세션은 응시자1 이라 잴 수 없다. D5 에서 「응시가 있어야 나타난다」고 적고 미룬 7개
  가운데 **마지막 하나**다 — 나머지 6개(`result`·`leaderboard-row`·`rank`·`name`·`score`·
  `elapsed`)는 ⑧-마·⑨-바에서 모두 확인됐다.
- `start-attempt` — 화면에서 **눌러서** 응시를 시작했고 그 결과가 DB 의 `started_at`
  **16:39:37** 이다. 그러나 **그때의 표지 목록 측정을 남기지 못했다.** 누른 사실을
  측정 기록으로 바꿔 적지 않는다(공고 3.2절 8번).

대회가 17:00 에 끝나 둘 다 **지금은 다시 잴 수 없다.** 출제자2 세션과 새 대회가 있으면
한 번에 메워진다 — `B22`·`D5`·`D6`·`D17` 과 같은 묶음이다.

### ⑩-카 F6 오류 응답이 내부를 흘리나 — ✔ 통과

다섯 가지 오류·거부를 일으키고 응답 **원문 전체**를 뒤졌다(응시자1 세션).

| 보낸 것 | 상태 | 보이는 글 |
|---|---|---|
| `GET /contests/<없는 id>` | 404 | Next.js 기본 404 화면 |
| `GET /api/attempts/<없는 id>/clock` | 404 | `{"error":"not-available"}` |
| `POST /api/contests` (제목 빈 값·시각 「엉터리」) | 200 | 「막힘: 출제자만 대회를 열 수 있습니다」 |
| `POST …/questions` (칸 하나만) | 200 | 「막힘: 자기 대회의 자료와 문항만 넣을 수 있습니다」 |
| `POST /api/questions/<없는 id>/approve` | 403 | 「막힘: 자기 대회가 아니다」 |

찾은 것: `SUPABASE_SECRET_KEY`·`OPENROUTER_API_KEY`·`NEXT_PUBLIC_`·`sb_secret_`·
`sb_publishable_`·`supabase.co`·`service_role`·`postgres`·`qz_internal`·`pg_catalog`·
`node_modules`·`Error:`·`42501`·`PGRST` 와 표 이름 5개 → **모두 0건.**

`stack` 이 두 번 걸렸는데 **스택 추적이 아니다.** 문맥을 꺼내 보니 둘 다 레이아웃용
**CSS 클래스**였다:

```
… </header><main class="site-main"><section class="stack"><h1>대회 개최</h1> …
… "section",null,{"className":"stack", …            (같은 것의 RSC 꼴)
```

`Error:` 는 **없다.** 파일 경로꼴로 걸린 두 건도 RSC 가 글자를 겹따옴표로 감싸며 생긴
것이고 실제 경로가 아니다.

〔적어 둘 것〕 세 번째·네 번째가 `blocked-input` 이 아니라 `blocked-role`·`blocked-not-owner`
로 막힌 것은 **지금 세션이 응시자1** 이어서 역할·소유 가드가 본문 검사보다 **먼저** 걸리기
때문이다(⑨-다). 본문 검사 쪽 거부는 출제자 세션으로 ⑤-나 에서 이미 봤다.

---

## 이력

| 판 | 날짜 | 무엇 |
|---|---|---|
| 1판 | 2026-12-10 | 새로 씀. 0단계(D3·D18·D19·F4·F5)와 C4·S6 |
| 2판 | 2026-12-10 | ②~⑦ 을 더함 — C4·S6, D2 기대값 고침, 1~3단계(화면/경로로 갈라 적음), 출제자 보안 시험과 C28, 시작 뒤 시험과 CRLF 정정 |
| 3판 | 2026-12-10 | **⑧~⑩ 을 더함.** ⑧ 응시자1 의 응시·정시 제출(일부러 1문항 오답 → 점수 4)·채점·결과·순위표. ⑨ 종료 뒤와 **정답 공개 뒤**(D9 ↔ D10 짝), 종료 뒤 차단 4건, B3·C6, 승인 경로의 평문 403 이 결함이 아닌 까닭, C3, 비로그인 A6·D8·B36·C24. ⑩ 접근 설정 재확인(E4·E5·E8·E10·E12·E16·E17·E19)과 키 보호(F3·F6·F7·F8·F10 — `scan:keys` 출력과 배포 묶음 실측), **⑩-차 표지 45개 대조에서 43/45 만 측정 기록이 있다는 것**, ⑩-카 오류 응답 점검. 그리고 **〔클로드 오류〕 `service_role` 의 `TRUNCATE` 서술이 결과와 다른 것** — 증거 가·나·다와 고칠 글을 적었고, `db/schema.sql`·`docs/DESIGN.md` 는 접근 제한 문서라 **아직 고치지 않았다(제출자 승인 대기)** |

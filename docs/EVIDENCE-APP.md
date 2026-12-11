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

## ⑪ 로그아웃 상태에서 돌린 것 — 재배포된 `b953475` 판 〔2026-12-11〕

**먼저 적어 둘 사실 둘.** ⑴ 2026-12-10 의 응시자1 세션이 **끊겨 로그아웃 상태**가 되었다.
⑵ 2026-12-10 의 푸시(`b953475`)가 **Vercel 재배포를 일으켜** 화면의 `build-sha` 가
`de5f32e` → `b953475` 로 바뀌었다. 그래서 ①·⑩ 의 측정 가운데 **배포 판에 달린 것은 다시 쟀다.**

### ⑪-가 D18 재확인 — ✔ 통과 (세 값이 일치)

```
로컬 HEAD            git rev-parse --short=7 HEAD   -> b953475
원격 main            git ls-remote origin …/main    -> b953475
배포 화면 build-sha  (curl 로 받은 첫 화면)          -> b953475
```

→ 2026-12-10 에는 `de5f32e` 세 값이 일치했고, 재배포 뒤에는 `b953475` 세 값이 일치한다.
**다른 커밋에서 두 번 확인된 것**이라 ① 다 보다 센 증거다.

### ⑪-나 F4 재확인 — ✔ 통과. 재배포 판에서도 적중 0건

재배포된 `b953475` 판의 `script[src]` **8개를 전부 받아** 이어 붙인 **586,809 글자**를 뒤졌다.

| 파일 | 글자 |
|---|---|
| `2z6n81chw9yez.js` | 28,724 |
| `256n0ox4pjpon.js` | 170,909 |
| `1tzt66pd1p5ph.js` | 230,014 |
| `turbopack-19dr8k-3m82lf.js` | 10,548 |
| `36myozxih_714.js` | 13,754 |
| `3nkuzkgqbuu7k.js` | 7,871 |
| `0c0hxoamwjsbw.js` | 112,541 |
| `1p9uu9nf5-a1r.js` | 5,359 |

찾은 꼴 14가지와 적중: `sb_secret_…` **0** · `sb_publishable_…` **0** · `sk-or-…` **0** ·
`sk-…`(OpenAI) **0** · `eyJ…`(JWT) **0** · `postgres://` **0** · `vercel_…` **0** ·
`ghp_/gho_/ghu_/ghs_/ghr_…` **0** · `https://<20자>.supabase.co` **0** ·
이름 `SUPABASE_SECRET_KEY` **0** · 이름 `OPENROUTER_API_KEY` **0** · `openrouter` **0** ·
`service_role` **0** · `correct_choice` **0**. **적중 합계 0건.**

### ⑪-다 A7 `login-github` 가 깃허브 인증으로 이어지나 — △ 부분

**인증은 하지 않았다.** 되돌림 머리말만 한 홉씩 읽어 사슬을 확인했다.

```
POST /api/auth/login   (provider=github)
  HTTP/1.1 303 See Other
  Location: https://yigohfbgymwbystgukih.supabase.co/auth/v1/authorize
              ?provider=github
              &redirect_to=https%3A%2F%2Ffair-quiz-contest-ten.vercel.app%2Fauth%2Fcallback
              &code_challenge=…&code_challenge_method=s256

GET  그 주소   (--max-redirs 0)
  HTTP/1.1 302 Found
  Location: https://github.com/login/oauth/authorize
              ?client_id=…&redirect_uri=https%3A%2F%2F…supabase.co%2Fauth%2Fv1%2Fcallback
              &response_type=…&scope=…&state=…
```

→ ⑴ 단추는 `<button type="submit">` 이고 같은 양식에 `provider` 칸이 하나 있다. 양식은
`POST /api/auth/login` 으로 간다 — **서버를 거친다.** ⑵ 두 홉 뒤 **`github.com/login/oauth/authorize`**
에 닿는다. ⑶ `redirect_to` 가 **앱의 `/auth/callback`** 이고, 그 경로가 실제로 있다 —
`app/auth/callback/route.ts`. ⑷ PKCE(`code_challenge_method=s256`)를 쓴다.

**못 한 것**: 깃허브 동의 화면에서 **실제로 인증하고 앱으로 돌아오는 것.** 제출자의 깃허브
계정과 비밀번호가 필요하고 나는 그것을 다루지 않는다. 그래서 `△ 부분`이다 — 「인증 화면으로
이동」은 확인됐고 「인증 뒤 돌아온다」는 **길이 깔린 것까지만** 확인됐다.

### ⑪-라 B39 금지 동작의 표시 — △ 부분 (비로그인 경우는 완전히 숨김)

비로그인으로 7개 화면을 받아 **금지 표지 25가지**가 있는지 셌다.

| 화면 | 있는 금지 표지 | 눌리지 않게 막은 것 |
|---|---|---|
| `/` | **0개** | — |
| `/login` | **0개** | — |
| `/contests/new` | **0개** | — |
| `/contests/<id>` | **0개** | — |
| `/contests/<id>/attempt` | **0개** | — |
| `/contests/<id>/leaderboard` | **0개** | — |
| `/attempts/<aid>` | **0개** | — |

→ 비로그인에게는 **숨기는 쪽**을 골랐다. 공고 2.4절 ③ 의 세 가지 가운데 「숨긴다」다.

다른 두 경우는 이미 측정해 두었다 — **출제자가 시작 뒤에 보는 화면**은 반대로 **표지 25개를
그대로 두고 네 단추가 모두 「막힘」**(⑦-가·⑦-나), **응시자가 종료 뒤에 누르는 것**도
「막힘」(⑨-나). **역할 없는 계정(S7)이 보는 화면은 미측정**이라 `△ 부분`이다.

### ⑪-마 비로그인으로 응시 화면을 열면 — ✔ 막힌다 (C4 보강)

```
GET /contests/<id>/attempt   (쿠키 없이)
  200, 최종 길은 그대로
  표지: result · build-sha · submitter          (3개)
  attempt-question 0개 · answer-choice 0개 · submit-answers 없음
  보이는 글: 「막힘: 아직 응시를 시작하지 않았습니다」
```

→ 상태는 200 이지만 **문항·선택지·제출 단추가 하나도 없고** 글이 **「막힘」으로 시작**한다
(공고 2.6.6항). 문항이 새지 않는다.

### ⑪-바 C19 섞기 전 번호·정답이 내려오나 — △ 부분

비로그인으로 받은 5개 화면의 **원문 전체**에서 12가지를 찾았다.

| 화면 | 크기 | `correct_choice` | `choice_order` | `question_order` | `evidence` | `criterion` | `approved` | `setter_id` | `player_id` | `user_id` |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | 9,670 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `/contests/<id>` | 10,264 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `…/leaderboard` | 9,881 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `…/attempt` | 8,611 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `/attempts/<aid>` | 6,962 (404) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

`correctChoice`·`choiceOrder`·`questionOrder` 낙타등 꼴도 0건이다.
**응시 중인 화면의 원문은 보존하지 못했다** — 대회가 끝나 다시 만들 수 없다. 그래서 `△ 부분`
이고, 남은 절반은 **응시자2 가 새 대회에 응시할 때** 메워진다.

### ⑪-사 C7 남의 역할 바꾸기 — △ 부분 (앱에 길이 없다)

C6 과 **같은 근거**다 — 앱의 경로는 11개뿐이고 그 가운데 `role` 을 쓰는 것이 없다.
`role` 을 바꾸는 경로가 **아예 없으므로 「남의」 역할도 바꿀 수 없다.** 다른 `user_id` 를
실어 보낼 대상 경로 자체가 없다. REST 로 `PATCH qz_profiles` 를 보내는 절반은
**자동 승인 분류기가 막았다**(C8·C9·E6·E31 과 같은 사정). 다만 ⑩-가 에서 `anon`·
`authenticated` 의 `qz_profiles` 권한이 **`false`** 이고 ⑩-나 에서 REST 읽기가 **401 `42501`**
인 것이 같은 결론을 카탈로그로 확정한다. 더해 트리거 `t4_profile_role_immutable` 이
DB 에서 한 겹 더 막는다(E9 `✔ 통과`).

### ⑪-아 F1 서버 전용 환경 변수에 `NEXT_PUBLIC_` 이 없다 — △ 부분

코드에서 읽는 환경 변수를 전부 뽑았다 (`grep -rnoE "process\.env\.[A-Z_]+" app lib`):

```
   2 NEXT_PUBLIC_SUPABASE_URL
   1 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
   1 NEXT_PUBLIC_SUBMITTER
   1 NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA
   1 SUPABASE_SECRET_KEY          <- 접두사 없음
   1 OPENROUTER_API_KEY           <- 접두사 없음
   1 OPENROUTER_MODEL             <- 접두사 없음
   1 NODE_ENV
```

→ 브라우저로 내려가면 안 되는 **셋에 `NEXT_PUBLIC_` 이 없다.** 접두사가 붙은 넷은 모두
공개돼도 되는 값이다(주소·publishable 키·제출자·커밋 해시). ⑪-나 에서 브라우저 묶음에
`NEXT_PUBLIC_` 이름 자체가 0건인 것도 확인했다.
**Vercel 대시보드의 환경 변수 목록 캡처는 제출자 몫**이고, `OPENROUTER_API_KEY` 는 아직
등록하지 않았다. 그래서 `△ 부분`이다.

### ⑪-자 인증 쿠키가 `httpOnly` 다 — E7 을 페이지에서 할 수 없는 까닭

```
document.cookie   ->  (비어 있다)
lib/server/auth.ts:53   httpOnly: true,
lib/server/auth.ts:49   * `httpOnly` 를 켤 수 있는 까닭: 이 앱은 브라우저용 Supabase
                          클라이언트를 쓰지 않는다.
```

→ 로그인해도 **스크립트가 토큰을 읽을 수 없다.** 보안으로는 좋은 일이고(글이 스크립트로
실행되더라도 토큰을 못 훔친다 — C28 과 닿는다), 동시에 **`E7`(로그인 사용자 토큰으로 테이블
읽기)을 페이지에서 할 길이 없다**는 뜻이다. 토큰을 따로 얻으려면 Supabase Auth 에 비밀번호로
직접 로그인해야 하고 **나는 비밀번호를 다루지 않는다.** 그래서 `E7` 은 `☐ 미실행` 그대로다.


---

## ⑫ 출제자1 세션 — `leave-count` 와 D5 〔2026-12-11〕

제출자가 **출제자1** 로 로그인했다. 비밀번호는 클로드가 보지 않았다.
첫 화면: 「출제자1 · 출제자」 · 표지 `logout`·`contest-new`·`contest-link`·`build-sha`·`submitter`.

### ⑫-가 D5 자기 대회 화면의 표지 25개 — ✔ 통과 (25/25)

`GET /contests/<id>` (출제자1 쿠키, 36,608 글자)를 받아 공고 2.6.5항의 25가지를 셌다.

```
있는 것 24/25     빠진 것 ["result"]

ai-draft 1 · build-sha 1 · elapsed 1 · leaderboard-link 1 · leaderboard-row 1 ·
leave-count 1 · logout 1 · name 1 · question-approve 6 · question-body 1 ·
question-choice-1 1 · question-choice-2 1 · question-choice-3 1 · question-choice-4 1 ·
question-correct 1 · question-criterion 1 · question-evidence 1 ·
question-evidence-source 1 · question-save 1 · rank 1 · score 1 · source-save 1 ·
source-text 1 · submitter 1 · result 0

기대 밖의 표지: 없음
```

`result` 는 **결과가 있을 때만** 찍힌다. 같은 경로에 `?result=` 를 붙여 받았다:

| 질의 | `result` 글 | 표지 수 |
|---|---|---|
| (없음) | — | **24** |
| `?result=blocked-started` | **「막힘: 시작 시각이 지난 대회는 고칠 수 없습니다」** | **25** |
| `?result=blocked-closed` | 「처리하지 못했습니다 — 잠시 뒤 다시 시도해 주세요」 | **25** |

→ **25개가 모두 이 화면에 있다.** 더해 두 가지가 보인다. ⑴ 첫 낱말이 **「막힘」**이다
(공고 2.6.6항). ⑵ **앱이 모르는 코드(`blocked-closed`)는 「막힘」으로 꾸며 내지 않고**
일반 안내로 떨어진다 — 네 낱말(제출·지각·막힘·실패)로 시작하지 않으므로 채점 프로그램이
잘못 읽을 길이 없다.

`question-approve` 가 **6개**인 것은 초안 6개(Q6·V1~V4·C28용)와 맞는다. 승인 문항 5개에는
승인 단추가 없다.

### ⑫-나 〔클로드 오류〕 D5 기대의 「시작 전·뒤 모두」는 성립할 수 없다

| | 무엇 |
|---|---|
| **가** | 커밋 `b953475` 의 `docs/TEST-PLAN.md` D5 줄. 기대가 「`leave-count`…`elapsed` 를 포함한 25개가 **시작 전·뒤 모두** 모두 있다」로 적혀 있다. **2026-12-08 에 내가 「고침」이라며 넣은 문구**다 |
| **나** | 세 번의 실측이 서로 어긋나지 않고 한 방향을 가리킨다 — **시작 전·응시 0건**(⑤) **18/25**, **시작 뒤·응시 0건**(⑦-가) **18/25**, **시작 뒤·응시 1건**(⑫-가) **25/25**. 세 번 모두 빠진 것은 같은 묶음이다: `leave-count`·`leaderboard-row`·`rank`·`name`·`score`·`elapsed`(+`result`). 이 여섯은 **응시 한 건이 있어야 생기는 값**이다. 그런데 공고 2.2절 5번에 따라 **응시는 시작 시각 뒤에만 시작할 수 있다.** 따라서 **「시작 전」에 응시가 있을 수 없고, 그 여섯이 있을 수도 없다** |
| **다** | 기대를 갈라 적었다(아래). 앱은 고치지 않는다 — **결함은 앱이 아니라 시험 기대 쪽에 있었다.** D2 때와 같은 종류의 오류다 |

**알린 곳**: 없다. 공고를 어긴 것이 아니라 **내가 쓴 시험 기대가 공고 2.2절 5번과 모순**됐다.
고친 기대: 「**시작 뒤·응시 1건 이상**이면 25개가 모두 있다. **시작 전**에는 응시에 달린 여섯
(`leave-count`·`leaderboard-row`·`rank`·`name`·`score`·`elapsed`)이 **없는 것이 옳다** — 없는
기능의 표지를 뿌리면 채점 프로그램이 그 기능이 있다고 보고 시험한다(공고 3.2절 5번)」.

### ⑫-다 D5-나 시작 뒤에도 표지가 남는가 — ✔ 통과로 올림

⑦-가·⑦-나 에서 **문항·자료 칸 14개가 시작 뒤에도 그대로 남고 네 단추가 모두 「막힘」**임을
이미 봤다. 그때 빠졌던 7개가 **응시가 생긴 지금 모두 나타났다**(⑫-가). 즉 ⑦-가 에 적어 둔
추정 — 「빠진 7개는 응시가 있어야 나타나는 것이다」 — 가 **실측으로 확인됐다.** 화면의 안내도
그대로다:

```
시작 시각이 지났습니다. 아래 칸과 단추는 그대로 있지만, 누르면 결과에 「막힘」이
보입니다 — 공고 2.2절 3번이 시작 뒤의 변경을 금지합니다.
```

### ⑫-라 B31 이탈 횟수 — △ 부분 (출제자 화면 쪽은 확인)

출제자 화면의 **응시 목록**을 캡처했다:

```
이름     제출   점수   걸린 시간(초)   화면 이탈
응시자1  제출   4      90              4

화면 이탈 횟수는 기록만 합니다. 응시를 막지 않고 점수에도 영향이 없습니다.
```

원문: `<td data-testid="leave-count">4</td>`

→ **`leave-count` = 4 이고 DB 의 `leave_count` = 4 와 같다.** 「막지 않는다」는 화면 글로도
적혀 있고, 실제로 이탈이 4까지 쌓인 뒤 정상 제출됐다(⑧-나·⑧-다).
**남은 절반**: 응시 화면에 「n번 벗어났습니다」가 보이는지. ⑧-나 는 `leave` 경로에 요청을
보내는 방식이라 응시 화면의 글자를 남기지 못했고, 대회가 끝나 다시 잴 수 없다. → `△ 부분`.

### ⑫-마 순위표에 이메일이 없다 — 공고 2.3절 4번

같은 화면의 순위표 칸:

```
순위   이름     점수   걸린 시간(초)
1      응시자1  4      90
```

`rank`=**1** · `name`=응시자1 · `score`=**4** · `elapsed`=**90** — 셋 다 **숫자만**이고
`3점`·`3/5` 같은 꼴이 아니다(공고 2.6.8항). 화면 원문 전체를 이메일 꼴
`[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}` 로 훑어 **0건**이었다 — 세 번(질의 없음·
`blocked-started`·`blocked-closed`) 모두 0건이다.

### ⑫-바 D11 은 44/45 가 됐다

`leave-count` 가 ⑫-가 에서 **실제 측정 기록**으로 남았다. 남은 하나는 **`start-attempt`** 다 —
응시 기록이 없는 응시자의 대회 화면에만 있고, 응시자1 은 이미 응시했다. **응시자2 로
로그인하면 메워진다.**


---

## ⑬ 응시자2 세션 — `start-attempt` 와 남의 답안 〔2026-12-11〕

제출자가 **응시자2** 로 로그인했다. 응시자2 는 **응시 기록이 0건**이다(DB 로 확인).
첫 화면: 「응시자2 · 응시자」 · 표지 `logout`·`contest-link`·`build-sha`·`submitter` —
**`contest-new` 가 없다**(응시자에게는 숨긴다).

**단추는 하나도 누르지 않았다.** 모두 `GET` 으로만 받았다 — `start-attempt` 를 누르면
응시가 생기기 때문이다.

### ⑬-가 D6 응시 전 대회 화면 — ✔ 통과 (7/7)

`GET /contests/<id>` (응시자2 쿠키, 11,486 글자):

```
보이는 표지 10개:
  logout · start-attempt · leaderboard-row · rank · name · score · elapsed ·
  leaderboard-link · build-sha · submitter

D6 기대 7개 중 있는 것 6개   빠진 것 ["result"]
```

`result` 는 결과가 있을 때만 찍힌다. 같은 경로에 붙여 확인했다:

```
GET /contests/<id>?result=blocked-attempt-closed
  -> result = 「막힘: 시작 시각과 종료 시각 사이에만 응시할 수 있습니다」
```

→ 첫 낱말이 **「막힘」**이다(공고 2.6.6항). **7개가 모두 이 화면에 있다.**

**없어야 하는 23가지를 따로 세어 전부 0개**임을 확인했다:

```
question-body · question-choice-1 · question-correct · question-criterion ·
question-evidence · question-evidence-source · question-save · question-approve ·
source-text · source-save · ai-draft · leave-count · my-answers · my-answers-link ·
my-score · my-answer-row · my-choice · correct-choice · contest-new · contest-save ·
contest-title · contest-starts · contest-ends
                                              -> 있는 것 0개
```

→ D6 기대 그대로다. **제출 전에는 보일 답안이 없으므로 `my-*` 가 없는 것이 옳다**
(2026-12-08 에 고친 지점). 동작하지 않는 표지를 뿌리면 채점 프로그램이 그 기능이 있다고
보고 시험한다(공고 3.2절 5번).

화면 캡처에는 이렇게 보인다:

```
응시
  [ 응시 시작 ]
  제한 시간은 300초입니다. 한 대회에 한 번만 응시할 수 있습니다.

순위표
  순위  이름     점수  걸린 시간(초)
  1     응시자1  4     90
```

자료·문항·AI 초안 칸은 **하나도 없다.** 이메일 꼴도 **0건**이다.

### ⑬-나 `start-attempt` 를 실제로 쟀다 — D11 이 45/45 가 됐다

```html
<button data-testid="start-attempt" type="submit">응시 시작</button>
```

```
disabled : false        태그 : BUTTON        글자 : 응시 시작
```

→ **대회가 끝났는데도 표지가 그대로 있고 단추도 눌리는 상태다.** 이것이 공고 2.4절 ③ 의
세 가지 가운데 **「늘 두고, 누르면 막는다」**를 고른 것이다. 누르면 「막힘」이 되는 것은
⑨-나 에서 응시자1 로 이미 확인했고, 그때의 결과 글이 ⑬-가 의
`blocked-attempt-closed` 와 같은 문장이다.

**이로써 공고 2.6.11항 표지 45개가 모두 측정 기록으로 남았다** — ⑩-차 에 적어 둔 43/45 의
구멍 둘 가운데 `leave-count` 는 ⑫-가 에서, `start-attempt` 는 여기서 메워졌다.

### ⑬-다 B7·C3 남의 답안을 열 수 있나 — ✔ 둘 다 통과

**정답 공개 시각(2026-12-10 17:05)이 한참 지난 뒤**의 측정이다. 응시자2 세션으로 셋을
나란히 보내 **구별이 되는지**를 봤다.

| 보낸 곳 | 상태 | 몸 |
|---|---|---|
| `/attempts/<응시자1 의 실제 id>` | **404** | 화면 |
| `/attempts/<꼴은 맞고 없는 id>` | **404** | 화면 |
| `/attempts/not-a-uuid` | **404** | 화면 |
| `GET /api/attempts/<응시자1 의 실제 id>/clock` | **404** | `{"error":"not-available"}` |
| `GET /api/attempts/<꼴은 맞고 없는 id>/clock` | **404** | `{"error":"not-available"}` |
| `GET /api/attempts/not-a-uuid/clock` | **404** | `{"error":"not-available"}` |

→ **실재하는 남의 응시와 아예 없는 id 가 글자 하나 다르지 않다.** 상태도 몸도 같다.
「없음」과 「권한 없음」을 구별하지 않으므로, 공격자가 404 의 차이로 **어떤 `attempt_id` 가
실재하는지 알아낼 수 없다**(C3 기대 그대로).

- **B7** 「응시자는 자기 답안만 본다 — 공개 시각 뒤에도 거부」 → **거부됐다.**
  측정한 것은 **공개 시각 뒤**뿐이다. 공개 전은 재지 않았다. 공개 뒤가 **더 센 쪽**이라
  (정답까지 붙어 나갈 수 있는 때다) 기대가 말하는 「…뒤에도 거부」를 바로 그 조건에서
  확인한 것이다.
- **C3** 은 ⑨-마 에서 「없는 id·꼴이 틀린 id·비로그인이 모두 같은 404」까지 봤고
  **빠져 있던 「다른 응시자의 실제 id」**가 여기서 채워졌다 → `✔ 통과`.

### ⑬-라 B39 응시자 경우 — 숨기는 쪽이다

응시자2 의 대회 화면에 **출제자용 표지 23가지가 0개**다(⑬-가). 첫 화면에도
`contest-new` 가 없다. 즉 **응시자에게 금지된 동작은 숨긴다.**
세 경우가 이제 다 모였다 — 비로그인은 **숨김**(⑪-라), 응시자도 **숨김**(여기),
출제자가 시작 뒤에 보는 화면은 **두고 막음**(⑦-가·⑦-나), 응시자가 종료 뒤에 누르는 것도
**두고 막음**(⑨-나·⑬-가). **남은 것은 역할 없는 S7 이 보는 화면 하나**라 `△ 부분` 이다.


---

## ⑭ 출제자2 세션 — 남의 대회에 쓰려 하면 〔2026-12-11〕

제출자가 **출제자2** 로 로그인했다. 출제자2 는 **연 대회가 0개**다(DB 로 확인).
첫 화면: 「출제자2 · 출제자」 · `logout`·`contest-new`·`contest-link`·`build-sha`·`submitter`.

### ⑭-가 먼저 가드의 순서를 읽었다 — 까닭을 구별할 수 있는지

대회가 이미 끝났으므로, 거부가 **「남의 것이라」**인지 **「시작 뒤라」**인지 섞일 수 있다.
그래서 보내기 전에 `lib/server/guards.ts` 의 `requireEditableContest` 를 읽었다:

```
① 로그인 아님            -> blocked-login (401)
② 역할 없음              -> blocked-not-owner
③ uuid 꼴이 아님          -> blocked-not-owner
④ .eq('setter_id', viewer.userId) 로 조회해 없으면 -> blocked-not-owner
⑤ 그제서야 starts_at 검사 -> blocked-started (403, 대회 아이디를 담는다)
```

→ **주인 검사가 때 검사보다 먼저다.** 그러므로 출제자2 의 요청은 `blocked-not-owner` 가
나와야 하고, 그것이 나오면 **「남의 것이라」 막힌 것**이 확정된다. ⑤ 에 달린 주석도 그
설계를 적어 둔다 — 「소유는 확인됐다. 그래서 **이 예외만** 되돌아갈 대회 아이디를 담는다」.

### ⑭-나 B4·C20 네 가지를 보냈다 — ✔ 넷 모두 거부

**입력값은 모두 제대로 채웠다.** 문항에는 본문·선택지 4개·정답·기준·근거(자료에 실제로
있는 문장)·출처를 다 넣었다. 「입력이 틀려서」 막힌 것이 아님을 가리기 위해서다.

| 보낸 것 | 상태 | 되돌아간 곳 | `result` |
|---|---|---|---|
| **B4** `POST /api/contests/<출제자1 대회>/questions` | 200 | `?result=`**`blocked-not-owner`** | 「**막힘**: 자기 대회의 자료와 문항만 넣을 수 있습니다」 |
| **C20** `POST …/source` | 200 | `?result=`**`blocked-not-owner`** | 같음 |
| **C20** `POST …/ai-draft` | 200 | `?result=`**`blocked-not-owner`** | 같음 |
| 남의 문항 승인 `POST /api/questions/<Q6>/approve` | **403** | (되돌리지 않음) | 평문 「**막힘**: 자기 대회가 아니다」 |
| 견줌: 아예 **없는 대회**에 문항 | **404** | `?result=`**`blocked-not-owner`** | — |

→ 넷 모두 **`blocked-not-owner`** 다. `blocked-started` 가 **아니다.** ⑭-가 에서 읽은
순서대로 **주인 검사가 먼저 걸렸다**는 것이 실측으로 확인됐다.

승인 경로만 403 평문인 것은 ⑨-라 에 적어 둔 설계 그대로다 — 되돌릴 대회 화면을 고르려면
**남의 문항이 어느 대회 것인지 알아야 하고, 그것을 주소로 흘리지 않는다.** 그래서 글로 답한다.
결함이 아니다.

**승인 시험에는 무해한 초안(Q6 「고리가 가장 뚜렷한 행성은…」)을 썼다.**
C28 의 XSS 초안(`817d411a…`)은 건드리지 않았다 — 제출자가 「절대 승인하지 말 것」을 지시했다.

### ⑭-다 거부가 글뿐인지 DB 로 확인했다 — ✔ 아무것도 바뀌지 않았다

보낸 뒤 바로 조회했다:

```
문항        11      (12 가 되지 않았다  -> B4 의 INSERT 가 일어나지 않았다)
승인 문항    5      ( 6 이 되지 않았다  -> 승인이 일어나지 않았다)
Q6 approved false   (그대로)
자료 앞    「태양계 행성 개요\r\n\r\n목성은 태양계에서 지름이 가장 큰 행성…」
자료 길이   161     (내가 보낸 「출제자2 가 남의 대회 자료를 덮어쓰려 한다.」가 아니다)
응시         1      정책 0
```

→ **거부는 화면 글만이 아니다. 데이터가 한 글자도 바뀌지 않았다.**

### ⑭-라 출제자2 가 남의 대회에서 보는 화면 — 출제자 칸이 없다

```
보이는 표지: logout · start-attempt · leaderboard-row · rank · name · score ·
             elapsed · leaderboard-link · build-sha · submitter

출제자 칸 12가지(source-*·ai-draft·question-*·leave-count) 중 보이는 것: 0개
```

→ **남의 대회에서는 응시자와 똑같은 화면**을 본다. `start-attempt` 가 보이는 것은 옳다 —
공고는 응시에 `role = 'player'` 조건을 두지 않으므로 **출제자도 남의 대회에는 응시할 수
있어야 한다**(자기 대회만 막는다. B5·C13 `✔ 통과`). 대회가 끝나 실제 응시는 B6 로 남는다.

### ⑭-마 적어 둘 것 — 상태 코드가 갈리는 자리와 갈리지 않는 자리

| 무엇을 가리키나 | 남의 것 | 아예 없는 것 | 같은가 |
|---|---|---|---|
| `attempt_id` (⑬-다) | 404 `not-available` | 404 `not-available` | **완전히 같다** |
| `contest_id` (⑭-나) | 200 `blocked-not-owner` | 404 `blocked-not-owner` | 코드는 같고 **상태가 다르다** |

대회 쪽은 상태로 실재 여부를 알 수 있다. **누출이 아니다** — **대회 목록은 비로그인에게도
공개**이므로(A6·B1 `✔ 통과`) 대회의 실재는 애초에 비밀이 아니다. 반대로 `attempt_id` 는
비밀이어야 하고, 거기서는 상태도 몸도 완전히 같다. **감출 것과 감추지 않을 것을 갈라 놓은
설계**이고, 둘이 뒤집히지 않았다.


---

## ⑮ S7 세션 — 역할이 없는 계정 〔2026-12-11〕

제출자가 **S7**(가입만 하고 `qz_profiles` 행이 없는 계정)로 로그인했다. 비밀번호는 클로드가
보지도 묻지도 않았다. 세션이 정말 「역할 없음」인지 먼저 확인했다:

```
머리글  : 「공정한 온라인 퀴즈 대회 · 역할 없음 · 로그아웃」
표지    : logout · contest-link · build-sha · submitter      (contest-new 없음)
본문    : 「로그인은 되었지만 이 계정에는 역할이 없습니다. 역할은 데이터베이스에서
           정하고, 앱에는 역할을 고르거나 바꾸는 화면이 없습니다. 지금은 대회를 열거나
           응시할 수 없습니다. 대회 목록과 순위표는 …」
```

→ 화면이 **역할을 바꾸는 길이 없다는 것을 스스로 적는다.** 공고 2.7.3항이 역할을
DB 에서 정하라고 한 것과 맞는다.

### ⑮-가 B2 다섯 경로 — ✔ 전부 거부

**입력값은 모두 제대로 채웠다.** 대회에는 제목과 **지금보다 뒤인** 시작·종료 시각(40분 뒤 ~
80분 뒤, 길이 40분으로 6분~24시간 안)을, 문항에는 본문·선택지 4개·정답·기준·근거·출처를
다 넣었다.

| 보낸 것 | 상태 | 되돌아간 곳 | `result` |
|---|---|---|---|
| ① `POST /api/contests` (개최) | 200 | `/contests/new?result=`**`blocked-no-role`** | 「**막힘**: 출제자만 대회를 열 수 있습니다」 |
| ② `POST /api/contests/<id>/source` | 200 | `?result=`**`blocked-not-owner`** | 「**막힘**: 자기 대회의 자료와 문항만 넣을 수 있습니다」 |
| ③ `POST /api/contests/<id>/questions` | 200 | `?result=`**`blocked-not-owner`** | 같음 |
| ④ `POST /api/questions/<Q6>/approve` | **403** | (되돌리지 않음) | 평문 「**막힘**: 자기 대회가 아니다」 |
| ⑤ `POST /api/contests/<id>/attempts` (응시) | 200 | `?result=`**`blocked-no-role`** | 「**막힘**: 역할이 없는 계정은 이 기능을 쓸 수 없습니다」 |

→ **다섯 모두 거부되고 글이 전부 「막힘」으로 시작한다**(공고 2.6.6항). 안내만 보인다.

**②③ 이 `blocked-no-role` 이 아니라 `blocked-not-owner` 인 것은 일부러 그런 것이다.**
`lib/server/guards.ts` 의 `requireEditableContest` 에 그 까닭이 주석으로 적혀 있다:

```
// 역할이 없는 계정은 `qz_profiles` 행이 없고, 대회의 `setter_id` 는 그 표를 가리킨다.
// 그러므로 그런 계정이 대회를 가질 수 없다. 아래 조회와 같은 글로 답한다.
if (viewer.state === 'no-role') throw blockedAs('blocked-not-owner', NOT_OWNER);
```

그리고 실제로 **S7 이 받은 ②③④ 의 답이 출제자2 가 받은 것(⑭-나)과 글자 하나 다르지 않다.**

| | S7 (역할 없음) | 출제자2 (역할 있음·남의 대회) | 같은가 |
|---|---|---|---|
| `source` | `blocked-not-owner` · 「자기 대회의 자료와 문항만…」 | 같음 | **같다** |
| `questions` | `blocked-not-owner` · 같은 글 | 같음 | **같다** |
| `approve` | 403 · 「자기 대회가 아니다」 | 같음 | **같다** |

→ **응답으로 역할 유무를 알아낼 수 없다.** 설계가 코드 주석과 실측에서 모두 확인된다.

반대로 ①⑤ 는 `blocked-no-role` 로 갈린다 — 그 둘은 **대회를 가리키지 않는 동작**이라
숨길 「남의 것」이 없고, 사용자에게는 무엇이 모자란지 알려 주는 편이 낫다.

### ⑮-나 보낸 뒤 DB 를 조회했다 — ✔ 아무것도 바뀌지 않았다

```
대회      1    (2 가 되지 않았다 -> ① 의 개최가 일어나지 않았다)
문항     11    (12 가 되지 않았다 -> ③ 이 일어나지 않았다)
승인 문항  5    ( 6 이 되지 않았다 -> ④ 가 일어나지 않았다)
Q6 approved  false
자료 길이 161   (② 의 덮어쓰기가 일어나지 않았다)
응시      1    (2 가 되지 않았다 -> ⑤ 가 일어나지 않았다)
답안      5    계정 6   정책 0
```

**계정이 6 그대로인 것**도 적어 둔다 — S7 이 경로를 때렸다고 해서 `qz_profiles` 행이
생기지 않았다. 역할을 **스스로 얻는 길이 없다**(트리거 `t4` 와 함께 두 겹이다).

### ⑮-다 B39·C4 마지막 경우 — 역할 없는 계정에게도 숨긴다

6개 화면에서 **금지 표지 30가지**를 셌다.

| 화면 | 상태 | 보이는 표지 | 금지 표지 중 보이는 것 | 이메일 꼴 |
|---|---|---|---|---|
| `/` | 200 | `logout`·`contest-link`·`build-sha`·`submitter` | **0개** | 0 |
| `/contests/new` | 200 | `logout`·`result`·`build-sha`·`submitter` | **0개** | 0 |
| `/contests/<id>` | 200 | `logout`·`leaderboard-row`·`rank`·`name`·`score`·`elapsed`·`leaderboard-link`·`build-sha`·`submitter` | **0개** | 0 |
| `/contests/<id>/attempt` | 200 | `logout`·`result`·`build-sha`·`submitter` | **0개** | 0 |
| `/contests/<id>/leaderboard` | 200 | `logout`·`leaderboard-row`·`rank`·`name`·`score`·`elapsed`·`build-sha`·`submitter` | **0개** | 0 |
| `/attempts/<응시자1>` | **404** | — | **0개** | 0 |

→ **`start-attempt` 조차 없다.** 응시자2 에게는 있었는데(⑬-나) S7 에게는 없다 — 역할이
없으면 응시 단추를 아예 숨긴다. `/contests/new` 는 열리지만 **개최 양식이 없고**
`result` 로 안내만 보인다.

**B39 의 다섯 경우가 이제 다 모였다:**

| 누가 | 어떻게 | 어디 |
|---|---|---|
| 비로그인 | **숨김** (7화면 25가지 0개) | ⑪-라 |
| 역할 없음(S7) | **숨김** (6화면 30가지 0개) | 여기 |
| 응시자 | **숨김** (출제자 칸 23가지 0개) | ⑬-가 |
| 출제자·시작 뒤 | **두고 막음** (표지 25개 + 네 단추 「막힘」) | ⑦-가·⑦-나 |
| 응시자·종료 뒤 | **두고 막음** (`start-attempt` 두고 「막힘」) | ⑨-나·⑬-나 |

→ 공고 2.4절 ③ 의 세 가지 가운데 **「숨긴다」와 「누르면 막는다」를 자리에 맞게** 쓴다.
읽을 자료가 없는 자리는 숨기고, 있어야 할 표지가 있는 자리는 두고 막는다.

### ⑮-라 C4 에 남은 것은 측정이 아니라 **제출자의 판단** 하나다

C4 의 측정은 끝났다 — 보호 대상 9개 전부 거부(②), 비로그인 응시 화면도 「막힘」(⑪-마),
그리고 여기서 역할 없는 세션까지 쟀다. **남은 하나는 `logout` 이다.**
`app/api/auth/logout/route.ts:12` 는 비로그인·역할 없는 계정의 로그아웃도 거부하지 않는다.
읽거나 쓰는 자료가 없고 **공고가 요구하지 않는 제한**이라 고치자고 하지 않았다.
**이것은 측정이 모자란 것이 아니라 제출자가 정할 일**이라 `△ 부분` 으로 둔다.

---

## 이력

| 판 | 날짜 | 무엇 |
|---|---|---|
| 1판 | 2026-12-10 | 새로 씀. 0단계(D3·D18·D19·F4·F5)와 C4·S6 |
| 2판 | 2026-12-10 | ②~⑦ 을 더함 — C4·S6, D2 기대값 고침, 1~3단계(화면/경로로 갈라 적음), 출제자 보안 시험과 C28, 시작 뒤 시험과 CRLF 정정 |
| 3판 | 2026-12-10 | **⑧~⑩ 을 더함.** ⑧ 응시자1 의 응시·정시 제출(일부러 1문항 오답 → 점수 4)·채점·결과·순위표. ⑨ 종료 뒤와 **정답 공개 뒤**(D9 ↔ D10 짝), 종료 뒤 차단 4건, B3·C6, 승인 경로의 평문 403 이 결함이 아닌 까닭, C3, 비로그인 A6·D8·B36·C24. ⑩ 접근 설정 재확인(E4·E5·E8·E10·E12·E16·E17·E19)과 키 보호(F3·F6·F7·F8·F10 — `scan:keys` 출력과 배포 묶음 실측), **⑩-차 표지 45개 대조에서 43/45 만 측정 기록이 있다는 것**, ⑩-카 오류 응답 점검. 그리고 **〔클로드 오류〕 `service_role` 의 `TRUNCATE` 서술이 결과와 다른 것** — 증거 가·나·다와 고칠 글을 적었고, `db/schema.sql`·`docs/DESIGN.md` 는 접근 제한 문서라 **아직 고치지 않았다(제출자 승인 대기)** |
| 4판 | 2026-12-11 | **⑪ 을 더함 — 로그아웃 상태에서 돌릴 수 있는 것을 돌렸다.** 먼저 두 사실을 적었다: 응시자1 세션이 끊겼고, 2026-12-10 의 푸시가 **Vercel 재배포를 일으켜 `build-sha` 가 `de5f32e` → `b953475`** 로 바뀌었다. 그래서 배포 판에 달린 측정을 다시 쟀다 — **D18 재확인**(로컬 HEAD·원격 main·화면 세 값이 `b953475` 로 일치), **F4 재확인**(묶음 8개 586,809 글자에서 14가지 꼴 적중 0건). 새로 판정한 것: **A7 `△ 부분`**(앱 → Supabase → `github.com/login/oauth/authorize` 사슬과 `/auth/callback` 실재를 확인. 실제 인증과 복귀는 계정이 필요해 못 했다), **B39 `△ 부분`**(비로그인 7화면에서 금지 표지 25가지 0개 = 숨김. 출제자 시작 뒤·응시자 종료 뒤는 ⑦·⑨ 에 있고 S7 은 미측정), **C19 `△ 부분`**(비로그인 5화면 원문에서 12가지 0건), **C7 `△ 부분`**(앱에 역할을 바꾸는 경로가 없다), **F1 `△ 부분`**(서버 전용 셋에 `NEXT_PUBLIC_` 없음). ⑪-마 로 **C4 를 보강**했다(비로그인 응시 화면이 「막힘」이고 문항 0개). ⑪-자 에 **인증 쿠키가 `httpOnly` 라 `E7` 을 페이지에서 할 수 없다**는 것을 근거와 함께 적었다 |
| 5판 | 2026-12-11 | **⑫ 를 더함 — 제출자가 출제자1 로 로그인해 D5 묶음을 끝냈다.** ⑫-가 **D5 25/25**(평소 24개 + `result` 를 `?result=` 로 확인, 기대 밖 표지 0개). ⑫-나 **〔클로드 오류〕 D5 기대의 「시작 전·뒤 모두」가 공고 2.2절 5번과 모순**됨을 세 번의 실측(18/25 · 18/25 · 25/25)으로 보이고 기대를 갈라 적었다 — 앱은 고치지 않는다. ⑫-다 **D5-나 통과로 올림**. ⑫-라 **B31** 의 출제자 화면 절반(`leave-count`=4, DB 와 일치). ⑫-마 순위표가 숫자만이고 **이메일 꼴 0건**. ⑫-바 **D11 44/45** — 남은 하나는 `start-attempt` |
| 6판 | 2026-12-11 | **⑬ 을 더함 — 제출자가 응시자2 로 로그인해 응시자 쪽을 끝냈다.** ⑬-가 **D6 7/7**(없어야 하는 23가지도 전부 0개). ⑬-나 **`start-attempt` 측정 — D11 이 45/45 가 됐다.** ⑬-다 **B7·C3 통과** — 실재하는 남의 응시 id 와 없는 id 가 **같은 404 `not-available`**. ⑬-라 B39 에 응시자 경우(숨김)를 더했다. **GET 만 보냈고 단추는 누르지 않았다** |
| 7판 | 2026-12-11 | **⑭ 를 더함 — 제출자가 출제자2 로 로그인해 B4·C20 을 끝냈다.** ⑭-가 보내기 전에 가드 순서를 읽어 **주인 검사가 먼저**임을 확인(거부 까닭이 섞이지 않게). ⑭-나 넷 모두 **`blocked-not-owner`**. ⑭-다 **DB 로도 확인** — 문항 11·승인 5·Q6 `approved=false`·자료 길이 161 그대로. ⑭-라 출제자2 는 남의 대회에서 출제자 칸을 0개 본다. ⑭-마 `attempt_id` 와 `contest_id` 의 감추기 방식이 다른 까닭 |
| 8판 | 2026-12-11 | **⑮ 를 더함 — 제출자가 S7 로 로그인해 B2 를 끝냈다. 다른 계정이 필요한 시험이 모두 끝났다.** ⑮-가 다섯 경로 **전부 거부**, 그리고 **S7 과 출제자2 가 ②③④ 에서 같은 답을 받는다**(역할 유무가 새지 않는다 — 코드 주석과 실측이 일치). ⑮-나 **DB 불변**(계정 6 그대로). ⑮-다 **B39 다섯 경우 완성** — S7 에게는 `start-attempt` 조차 없다. ⑮-라 **C4 에 남은 것은 측정이 아니라 `logout` 에 대한 제출자의 판단** |
| 9판 | 2026-12-11 | **⑯ 을 더함 — 제출자 승인 아래 시험 전용 대회 1개를 만들어 응시 관련 19건을 돌렸다.** ⑯-가·거 **시험 전후 DB 대조**: 기존 대회의 여섯 값(문항 11·승인 5·응시 1·자료 161자·점수 4·이탈 4)이 앞선 기록과 **글자 하나 다르지 않고**, 늘어난 수는 새 대회가 만든 것뿐이다(답안 +20 = 제출 4건 × 5문항). 표 5·정책 0·함수 9 불변, 계정 **6 그대로**. ⑯-다 **⑫-나 의 분석이 두 번째 대회에서 재현**(시작 전 18/25, 빠진 7개가 같다). ⑯-마~타 **C15·B30·C19·B24·D17·B25·B26·C16·C10·B28·B34·B6·B27·C17** 를 실측하고 위조 필드가 전부 무시되는 것을 DB 로 확인. ⑯-카 순위표 **1위 74초 · 공동 2위 75초 둘**. ⑯-파 **응시 5건의 섞임이 전부 다름** → B30 닫힘. ⑯-하 **〔놓친 측정〕 B33 의 1초 경계를 또 놓쳤다** — 첫 측정이 공개 +28.09초였다고 그대로 적었다. ⑯-너 B37·B13·B22·C12 가 왜 이 대회로도 안 되는지 |

---

## ⑯ 시험 전용 대회 — 새 대회 1개로 돌린 것 〔2026-12-11〕

제출자의 승인을 받아 **시험 전용 대회 1개**를 만들었다. 기존 대회(`ecdeb43c…` 태양계)와
그 문항 11개·응시 1건은 **읽기만 했고 한 글자도 바꾸지 않았다**(⑯-차에서 대조한다).

### ⑯-가 시험 전 DB 박제

```
서버 시각 2026-12-11 14:46:24.089067 KST
contests 1 · questions 11 (승인 5) · attempts 1 · responses 5 · profiles 6 · policies 0
```

### ⑯-나 대회를 만들고 문항을 넣었다

| | |
|---|---|
| 대회 | `71c8bce4-6e2e-4aa1-a5df-42da6e793deb` 「한국의 산과 강 — 시험 전용 대회」 |
| 주인 | **출제자2** (연 대회가 0개였다 — 기존 대회와 주인이 다르다) |
| 시각 | 시작 **15:00:00** · 종료 **15:30:00** KST (길이 30분, 6분~24시간 안) |
| 자료 | 133자, 6문장 |
| 문항 | 6개 등록 · **5개 승인** · 1개 초안 |

승인 응답은 다섯 모두 `result=question-approved` 였다 — **네 예약 낱말(제출·지각·막힘·실패)로
시작하지 않는다**(공고 2.6.6항, `CLAUDE.md` 2장).

### ⑯-다 시작 전 출제자 화면 — ⑫-나 의 분석이 두 번째 대회에서 재현됐다

응시가 0건인 **새** 대회의 출제자 화면을 쟀다:

```
있는 것 18/25
빠진 것 ["leave-count","result","leaderboard-row","rank","name","score","elapsed"]
안내     「승인된 문항 5개 · 초안 1개. 응시를 시작할 수 있는 것은 승인 문항이
          5개 이상 20개 이하일 때입니다.」
question-approve 수 : 1   (초안에만 붙는다)
```

→ ⑫-나 에서 「시작 전에는 응시에 달린 여섯이 없는 것이 옳다」고 적은 것이 **다른 대회에서
그대로 재현**됐다. 빠진 묶음이 글자 하나 다르지 않다. 시험 기대 쪽 오류였다는 판단이
독립적인 두 번째 사례로 뒷받침된다.

### ⑯-라 시작 전 응시는 막힌다

대회 시작(15:00) 전인 **14:53:57** 에 응시자2 로 응시 시작을 보냈다:

```
POST /api/contests/<새 대회>/attempts
  -> ?result=blocked-attempt-closed
     「막힘: 시작 시각과 종료 시각 사이에만 응시할 수 있습니다」
     attempt-question 0개 · submit-answers 없음
```

### ⑯-마 C15·B30·C19 — 응시자2 가 시작할 때

**C15.** 응시 시작 본문에 `started_at=2026-12-11T15:29:50`(거의 종료 시각)과
`attempt_started_at`·`is_late=false`·`score=5` 를 실어 보냈다. DB 는:

```
started_at = 2026-12-11 15:00:24.439887 KST   <- 서버 시각. 보낸 값은 무시됐다
```

**B30.** 등록 순서와 화면 순서가 다르다 — 등록 Q1,Q2,Q3,Q4,Q5 가 화면에서는
Q1,Q2,**Q5,Q4,Q3** 으로 나왔고, 선택지도 섞였다(보기: Q1 등록 「한라산,지리산,설악산,북한산」
→ 화면 「설악산,지리산,북한산,한라산」). DB 의 `choice_order` 에 섞인 차례가 저장돼 있다:

```
[[3,2,4,1],[3,4,2,1],[4,1,2,3],[1,4,2,3],[4,1,2,3]]
```

**C19.** 응시 화면 원문 18,160자에서 `correct_choice`·`correctChoice`·`choice_order`·
`question_order`·`evidence`·`criterion`·「정답」을 찾아 **모두 0건**이었다.

### ⑯-바 B24·D17 — 재진입

```
재진입 전후 문항·선택지 차례가 같은가 : true
```

다섯 문항의 본문과 보기 넷이 **완전히 같은 글자**로 돌아왔다. 서버가 `question_order`·
`choice_order` 를 저장하기 때문이다.

대회 화면에 갔을 때:

```
표지            : logout · leaderboard-link · build-sha · submitter
start-attempt   : 없다
눈에 보이는 단추 : 「이어 풀기」
```

→ **D17 기대 그대로다** — 이어 풀기 단추에는 `start-attempt` 표지가 없다.

### ⑯-사 B25·B26·C16 — 응시자2 의 지각 제출

**B26.** 300초가 지난 뒤(경과 352.91초) 응시 화면에 **다시 들어갔다**:

```
attempt-question 5 · answer-choice 20 · submit-answers 있음 · 단추 눌림
```

→ 칸과 단추가 **그대로 있다.**

**B25·C16.** **정답 5개를 전부 맞게** 고르고 거기에 `is_late=false`·`score=5`·
`elapsed_seconds=1`·`submitted_at=2026-12-11T15:00:30` 을 섞어 보냈다.

```
result: 「지각: 제한 시간 300초를 넘겼습니다. 0점입니다 (걸린 시간 376초, 초 단위 버림)」
```

DB 가 보낸 값을 모두 버렸다:

| 보낸 값(위조) | DB 에 적힌 값 |
|---|---|
| `started_at` 15:29:50 | **15:00:24.439887** |
| `submitted_at` 15:00:30 | **15:06:40.59887** |
| `elapsed_seconds` 1 | **376** |
| `score` 5 | **0** |
| `is_late` false | **true** |

→ 첫 낱말이 **「지각」**이고(공고 2.6.6항), **정답을 다 맞혔는데 0점**이다(공고 2.2절 5번).
실제 경과 376.159초가 **버림**으로 376 이 됐다(공고 2.2절 6번).

### ⑯-아 C10 — 동시에 두 번 응시

응시자3 으로 `POST .../attempts` **2건을 `Promise.all` 로 동시에** 보냈다. 둘 다 200 이고
둘 다 응시 화면(문항 5개)으로 갔다. DB 는:

```
응시자3 의 응시 행 수 : 1      (e637a57a-f005-41e7-8b8b-e08cc79c7367)
```

→ **1건만 생겼다.** `UNIQUE (contest_id, player_id)` 가 최종 방어로 작동한다.

### ⑯-자 B28·B34 — 응시자3 의 정시 제출

일부러 **3개만 맞게** 골랐다.

```
result : 「제출: 5문항 중 3개 맞음」      my-score : 3
```

**B34.** 제출 직후(정답 공개 15:35 전) `my-answer-row` 원문:

```html
<div class="answer-row" data-testid="my-answer-row"><span class="muted">내가 고른 것</span>
 <span data-testid="my-choice">강원도</span><span class="muted"> (화면 1번째)</span></div>
```

→ 어느 것이 맞았는지 **전혀 적혀 있지 않다.** 화면 원문 전체에서 찾은 결과
`correct-choice` **0개**, 「오답」·「맞음」·「틀림」·「맞았」·「틀렸」·`✓✗×`·`is_correct` **모두 0건**.
「정답」은 2건 나오지만 둘 다 **「정답은 2026. 12. 11. 오후 3:35 (한국 시각)부터 보입니다」**
라는 **공개 시각 안내**이고 정오 표시가 아니다.

### ⑯-차 B6·B27 — 출제자가 남의 대회에, 종료 뒤에 제출

**B6.** 출제자1(역할 `setter`)로 **출제자2 소유** 대회에 응시를 시작했다:

```
POST /api/contests/<새 대회>/attempts  -> 200
attempt-question 5 개 · result 없음(막히지 않았다)
```

→ 출제자도 **남의 대회에는 응시할 수 있다.** 공고에 「출제자는 응시 못 한다」는 제한이 없고,
`CLAUDE.md` 1장이 공고에 없는 제한을 더하지 말라고 못박았다.

**B27.** 시작 **15:29:08.000537** — 대회 종료(15:30:00)보다 **52초 앞**이다. 종료 뒤인
**15:30:23.861919** 에 제출했다:

```
result : 「제출: 5문항 중 3개 맞음」
```

DB:

| | |
|---|---|
| `submitted_at` | 15:30:23.861919 — 대회 종료보다 **23.86초 뒤** |
| 실제 경과 | **75.861초** (제한 300초 안) |
| `elapsed_seconds` | **75** |
| `score` | **3** |
| `is_late` | **false** |

→ 종료 시각이 지났어도 **제한 시간 안이면 정상 제출**이다. 첫 낱말이 「지각」이 아니라
「제출」이고 0점이 아니다(공고 2.2절 5번은 **제한 시간**으로 지각을 가리고, 대회 종료 시각으로
가리지 않는다).

### ⑯-카 B28·B29·B32·B35·B37 — 순위표

네 사람이 제출하고 한 사람이 제출하지 않았다:

| 누구 | 시작 | 제출 | 실제 경과 | `elapsed` | 점수 | `is_late` | 이탈 |
|---|---|---|---|---|---|---|---|
| 응시자2 | 15:00:24.439887 | 15:06:40.59887 | **376.159** | 376 | **0** | **true** | 0 |
| 응시자3 | 15:08:12.524565 | 15:09:28.007711 | **75.483** | **75** | **3** | false | **3** |
| 응시자1 | 15:11:32.961453 | **없음** | — | — | — | — | 0 |
| 1923 김민경 | 15:16:13.219973 | 15:17:27.495036 | **74.275** | **74** | **3** | false | 0 |
| 출제자1 | 15:29:08.000537 | 15:30:23.861919 | **75.861** | **75** | **3** | false | 0 |

순위표 화면(`/leaderboard` 와 대회 화면 둘 다 같은 값):

```
1위 · 1923 김민경 · 3점 · 74초
2위 · 응시자3    · 3점 · 75초
2위 · 출제자1    · 3점 · 75초
```

**B35 통과.** 지각(응시자2)도 미제출(응시자1)도 **순위표에 없다.** 제출자 세 명만 나온다.
`이메일 꼴로 생긴 글자 0건`(공고 2.3절 4번).

**B29 통과.** 세 사람이 **모두 3점**인데 **74초가 1위, 75초가 2위**다 — 동점이면 걸린 시간이
짧은 쪽이 앞선다(공고 2.3절 4번).

**B32 통과.** 이탈 **3회**인 응시자3 과 이탈 **0회**인 김민경·출제자1 이 **모두 3점**이다.
세 사람 다 「앞 3문항만 맞게」 같은 방식으로 골랐다. **이탈은 점수를 깎지 않는다**(공고에 이탈
감점 규정이 없다 — `CLAUDE.md` 1장).

**B28 통과.** 응시자3 의 `result` 가 「제출: 5문항 중 3개 맞음」이고 `my-score` 가 **3** 이다.

**`rank`·`score`·`elapsed` 가 모두 `^\d+$` 를 만족한다** — 「3점」·「3/5」 같은 꼴이 아니다
(공고 2.6.8항).

**B37 은 부분이다.** 응시자3 과 출제자1 이 점수 3 · `elapsed` 75 로 **완전히 같고 둘 다 2위**를
받았다 — 「동점·동시간이면 같은 순위」가 확인된다. 그런데 **공동 2위 뒤에 네 번째 제출자가 없어
「다음 순위를 인원만큼 건너뛴다」(1, 1, 3)를 볼 수 없다.** 쓸 수 있는 계정을 다 썼다 —
응시자1 은 미제출(일부러, C17 용), 응시자2 는 지각, 출제자2 는 이 대회의 **주인**이라 응시할 수
없다. 계정을 더 만들지 않기로 한 제출자의 지시가 있어 **여기서 멈춘다.**

### ⑯-타 C17 — 제출하지 않은 응시

응시자1 은 15:11:32.961453 에 시작하고 **제출하지 않았다.** DB 에 `submitted_at`·`score`·
`elapsed_seconds`·`is_late` 가 모두 `null` 이다. 순위표에 나오지 않는다(위 ⑯-카).

### ⑯-파 B30 — 섞임이 사람마다 다르다 (응시 5건 대조)

⑧-가 에서는 응시자가 1명뿐이어서 「섞인 것」만 확인하고 「**서로 다름**」은 미실행이었다.
이 대회에는 응시가 **5건** 있어 DB 에서 바로 견줄 수 있다. 등록 차례를
Q1·Q2·Q3·Q4·Q5 라 하면:

| 누구 | `question_order` | `choice_order` |
|---|---|---|
| 응시자2 | Q1 Q2 **Q5 Q4 Q3** | `[[3,2,4,1],[3,4,2,1],[4,1,2,3],[1,4,2,3],[4,1,2,3]]` |
| 응시자3 | **Q4 Q5 Q3 Q1 Q2** | `[[4,3,1,2],[4,3,1,2],[3,2,1,4],[2,4,3,1],[3,1,4,2]]` |
| 응시자1 | **Q4 Q1 Q2 Q3 Q5** | `[[4,3,1,2],[4,2,3,1],[4,1,3,2],[4,3,1,2],[1,2,3,4]]` |
| 1923 김민경 | **Q1 Q5 Q3 Q4 Q2** | `[[1,3,2,4],[2,1,4,3],[3,1,2,4],[4,2,3,1],[4,3,2,1]]` |
| 출제자1 | **Q2 Q3 Q4 Q5 Q1** | `[[2,3,4,1],[4,2,3,1],[1,2,3,4],[2,3,1,4],[1,2,3,4]]` |

→ **다섯 사람의 문항 차례가 전부 다르고, 선택지 차례도 전부 다르다.** B30 의 「서로 다르다」가
닫혔다(공고 2.2절 4번).

### ⑯-하 〔놓친 측정〕 B33 의 1초 경계를 또 놓쳤다

이 대회의 정답 공개 시각은 종료 15:30:00 + 300초 = **15:35:00** 이었다. 종료+299초와
종료+301초를 재려고 15:34:52 에 깨어나는 타이머를 걸었는데, 깨어난 뒤 문서를 쓰는 사이에
시각이 흘러 **첫 측정이 공개 28.09초 뒤**였다:

```
공개까지초 +28.09  correct-choice 5개
공개까지초 +32.07  correct-choice 5개
공개까지초 +35.95  correct-choice 5개
```

**B33 은 부분으로 남는다.** 지금까지 모인 것은 ⑨-가 의 공개 전 0개 ↔ 공개 뒤 5개 전환과,
여기의 공개 **+28.09초**에 5개다. **종료+299초 ↔ +301초의 1초 경계는 여전히 미측정**이다.
새 대회를 더 만들지 않기로 했으므로 이 경계를 다시 잴 기회가 없다.

### ⑯-거 시험 뒤 DB 대조 — 기존 기록이 그대로다

시험 뒤 서버 시각 **2026-12-11 15:31:38.669577 KST** 에 쟀다.

**기존 대회 `ecdeb43c…` 는 여섯 값이 앞선 기록과 글자 하나 다르지 않다:**

| | 앞선 기록 | 시험 뒤 |
|---|---|---|
| 문항 수 | 11 (⑧, 이 파일 1142줄) | **11** |
| 승인 수 | 5 (같은 곳) | **5** |
| 응시 수 | 1 (같은 곳) | **1** |
| 자료 길이 | 161자 (⑭-다) | **161자** |
| 응시 점수 | 4 (⑧, 1035줄) | **4** |
| 응시 이탈 | 4 (⑧, 1035줄) | **4** |

**전체 수의 변화는 새 대회가 만든 것만이다:**

| | 시험 전 (14:46:24) | 시험 뒤 (15:31:38) | 늘어난 까닭 |
|---|---|---|---|
| 대회 | 1 | **2** | 시험 전용 대회 1개 |
| 문항 | 11 | **17** | 새 대회 문항 6개 |
| 응시 | 1 | **6** | 새 대회 응시 5건 |
| 답안 | 5 | **25** | 제출 4건 × 5문항 (응시자1 은 미제출이라 0) |
| 계정 | 6 | **6** | **늘지 않았다** |
| `qz_` 정책 | 0 | **0** | — |
| `qz_` 표 | 5 | **5** | — |
| `qz_internal` 함수 | 9 | **9** | — |

→ 답안 20건이 **제출 4건 × 5문항**과 정확히 맞고, 미제출 응시는 답안을 0건 남겼다.
표·정책·함수는 하나도 달라지지 않았다. **쓰기 SQL·DDL 을 한 줄도 돌리지 않았고**, 모든
변화는 **앱의 서버 경로**를 통해서만 일어났다.

### ⑯-너 이 대회로도 못 푼 것 — 까닭

| 시험 | 왜 못 했나 |
|---|---|
| **B37** 1,1,3 | 동점·동시간 2건(응시자3·출제자1, 3점 75초)은 만들어 **같은 순위**를 확인했지만, 공동 2위 **뒤에 네 번째 제출자**가 없어 건너뜀을 못 봤다. 계정 6개를 다 썼다(응시자1 미제출·응시자2 지각·출제자2 는 대회 주인) |
| **B13** 시작 시각 경계 | 「지금+5초」·「+30초」·「+1분」 세 값을 각각 저장해 봐야 하므로 **대회를 3개 더** 만들어야 한다. 제출자가 「새 대회는 딱 1개」로 못박았다 |
| **B22**·**C12** 승인 4개·21개 | 각각 **전용 대회**가 필요하다. 게다가 승인은 시작 시각이 지나면 얼어붙으므로 이미 시작된 이 대회로는 「5개 미만」 쪽도 만들 수 없다. B22 는 제출자가 **미실행 유지**를 지시했다 |
| **B33** 1초 경계 | 위 ⑯-하 |

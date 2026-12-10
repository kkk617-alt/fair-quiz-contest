# DEPLOY.md — 배포 절차와 환경 변수

| | |
|---|---|
| 문서 | 배포 준비·절차. 공고 4.2절 2번(README에 앱 주소)과 2.7.1항(키 보호)이 근거다 |
| 판 | 1판 (2026-12-10) |
| 함께 보는 것 | 환경 변수 표 `DESIGN 3.2절` · 제출자 할 일 `PLAN 10절` · 시험 `TEST-PLAN` |
| 자리표 | `$APP` 배포 주소 · `$PUB` publishable 키 · `$REF` Supabase 프로젝트 ref |
| **이 문서에 값을 적지 않는다** | 키·비밀번호·ref 의 **실제 값을 적지 않는다.** 공고 3.2절 3번이 총점 5점 감점이다. `$REF` 의 값은 `DESIGN 3.4절`에 이미 있다 |

**이 문서가 적는 것은 확인된 것뿐이다.** 확인하지 않은 것은 8절에 `〔미확인〕`으로 모았다.

---

## 1. 환경 변수 — 등록할 것 6개, Vercel 이 주는 것 1개

`.env.example`의 선언 6개, 코드가 읽는 6개, `DESIGN 3.2절` 표가 **서로 일치한다**(2026-12-10 대조).

| 이름 | 브라우저 | 쓰는 곳 | 읽는 자리 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 노출(무해) | Auth 호출 + 서버 DB 주소 | `lib/server/db.ts:32`·`46` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 노출(무해) | Auth 호출 | `lib/server/db.ts:49` |
| `NEXT_PUBLIC_SUBMITTER` | 노출(의도) | `submitter` 표지 (2.6.9항) | `app/layout.tsx:28` |
| `SUPABASE_SECRET_KEY` | **절대 안 됨** | 서버의 DB 읽기·쓰기 (RLS 우회) | `lib/server/db.ts:35` |
| `OPENROUTER_API_KEY` | **절대 안 됨** | AI 문항 초안 | `lib/server/ai.ts:52` |
| `OPENROUTER_MODEL` | **절대 안 됨** | 쓸 모델 이름 | `lib/server/ai.ts:57` |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | 노출(의도) | `build-sha` 표지 (2.6.9항) | `app/layout.tsx:22` — **등록하지 않는다** |

- `NODE_ENV` 는 **등록하지 않는다.** Next 가 정하고, 배포에서 `production` 이 되어 쿠키의
  `secure` 가 켜진다(`lib/server/auth.ts:45`·`55`).
- 값을 가져올 곳: Supabase 대시보드 → **Project Settings → API Keys** 에서 publishable 과
  secret 을 각각 복사한다(PLAN P20). `NEXT_PUBLIC_SUPABASE_URL` 은 프로젝트 주소이고
  `DESIGN 3.4절`에 이미 적혀 있다.

### 1.1 publishable 키는 접두사와 달리 브라우저로 내려가지 않는다

`NEXT_PUBLIC_` 이 붙었지만 이 값을 읽는 `lib/server/db.ts` 는 맨 위에 `import 'server-only'`
가 있다. 로그인·로그아웃·복귀가 **모두 서버 경로**여서 브라우저용 Supabase 클라이언트를
쓰지 않는다. 그래서 클라이언트 번들에 들어가지 않는다(2026-12-10 확인 — 4절).

---

## 2. 최초 배포와 환경 변수 등록의 선후 — 실제 빌드로 검증했다

### 2.1 확인한 것

**〔확인 ①〕 빌드는 환경 변수를 요구하지 않는다.** `.env.local` 이 없는 상태에서
`npm run build` 가 **성공한다.**

까닭을 정확히 적는다. 경로 20개 중 **19개가 `ƒ (Dynamic)`** 이고 `/_not-found` 하나만
**`○ (Static)` 으로 미리 그려진다.** 그 하나를 그리는 동안 머리글이 `currentViewer()` 를
부르고, 그 함수가 **`ConfigError` 를 잡아** `state: 'error'` 로 돌려준다
(`lib/server/auth.ts:127`~`130` — 「환경 변수가 없거나 Auth 를 부를 수 없었다」).
그래서 빌드가 깨지지 않는다. 변수가 없을 때 앱이 멈추는 것은 **런타임**이다.

〔2026-12-10 바로잡음 — 그 전에는 「모든 경로가 `ƒ (Dynamic)` 이라 빌드 때 그려지는
화면이 없다」로 적었다. 빌드 표를 다시 읽어 보니 `/_not-found` 는 미리 그려진다.
결론(빌드가 성공한다)은 같지만 까닭이 달랐다.〕

→ 그러므로 **변수를 등록하지 않아도 최초 배포 자체는 된다.** 다만 앱은 동작하지 않는다.

**〔확인 ②〕 그런데 `NEXT_PUBLIC_SUBMITTER` 는 빌드 때 코드에 박힌다.**
가짜 표시값 `ZZMARKERZZ` 를 주고 빌드해 산출물을 뒤졌다.

| 본 것 | 결과 |
|---|---|
| 서버 실행 코드(`.js`)에 `process.env.NEXT_PUBLIC_SUBMITTER` | **0번** |
| 같은 청크에 박힌 값 | `…{"data-testid":d.f.submitter,children:"ZZMARKERZZ"}…` |
| 이름이 남은 곳 | `.js.map`(원본 소스맵)**뿐** |
| 미리 그려진 404 화면 | `_not-found.html` · `404.html` 에도 그 값이 **정적 HTML 로 굳었다** |

**〔확인 ③〕 나머지 5개는 런타임에 읽는다.** 같은 산출물에서 실행 코드에
`process.env.<이름>` 이 그대로 남아 있다.

| 변수 | 실행 코드에 `process.env` 꼴 | 언제 읽나 |
|---|---|---|
| `NEXT_PUBLIC_SUBMITTER` | **0개** | **빌드** |
| `NEXT_PUBLIC_SUPABASE_URL` | 2개 | 런타임 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 2개 | 런타임 |
| `SUPABASE_SECRET_KEY` | 2개 | 런타임 |
| `OPENROUTER_API_KEY` | 1개 | 런타임 |
| `OPENROUTER_MODEL` | 1개 | 런타임 |

`NEXT_PUBLIC_` 이 전부 박히는 것은 **아니다** — 서버 전용 모듈(`db.ts`)에서 읽는 둘은
이름이 남고, 화면(`layout.tsx`)에서 읽는 하나만 박혔다.

**〔확인 ④〕 Vercel 은 변수를 바꿔도 기존 배포에 적용하지 않는다.** 공식 문서가
「변경은 이전 배포에 적용되지 않고 새 배포에만 적용된다. 바꾼 값을 쓰려면 재배포해야
한다」고 적는다.

### 2.2 그래서 정한 순서

> **환경 변수를 먼저 등록하고, 그 다음 배포한다.**

까닭은 둘이다. ⑴ `NEXT_PUBLIC_SUBMITTER` 가 빌드에 박히므로, 비어 있는 채로 빌드하면
`submitter` 표지가 `(미설정)` 으로 **굳는다**(시험 D19 실패, `DESIGN P15` 는 이 값이
비면 공고 3.2절 12번으로 총점 2점 감점이라고 적는다). ⑵ 런타임 변수조차 배포에 묶이므로
나중에 넣으면 **재배포가 필요하다.**

먼저 배포해 버렸다면 고칠 수 있다 — 변수를 등록하고 **재배포**하면 된다. 배포를 지우지
않아도 된다.

**기존 문서와 어긋나지 않는다.** `PLAN 1절`과 `PLAN 10절`은 `P1`(배포)과 `P15`(변수 등록)를
**같은 날 묶어** 적고 둘 사이의 순서는 정하지 않았다. 이 문서가 그 순서를 정하는 것이고,
덮어쓰는 것이 아니다.

---

## 3. 등록 시점을 나눈다 — Supabase 4개 먼저, OpenRouter 2개 나중

| 묶음 | 변수 | 언제 |
|---|---|---|
| **가** | `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` · `NEXT_PUBLIC_SUBMITTER` · `SUPABASE_SECRET_KEY` | **첫 배포 전** |
| **나** | `OPENROUTER_API_KEY` · `OPENROUTER_MODEL` | **A8 실패 경로를 확인한 뒤** |

묶음 「나」를 미루는 것은 빠뜨리는 것이 아니라 **시험 때문이다.** 공고 3.1.1항 ⑧과
2.5절은 AI 초안이 실패했을 때 「실패」를 알리고 손 입력을 안내하는 것까지 요구한다.
`lib/server/ai.ts` 는 키가 없으면 `failed-ai-key`, 모델이 없으면 `failed-ai-model` 로
**부르지 않고** 돌아온다. 그래서 **키를 넣기 전에만** 그 경로를 직접 볼 수 있다.
`PLAN M8 〔확인〕`이 「①을 키를 넣기 전에 먼저 확인한다」로 같은 것을 적었다.

순서: 묶음 「가」 등록 → 배포 → A8 실패 경로 확인·캡처 → 묶음 「나」 등록 → **재배포**
→ A8 성공 경로 확인.

---

## 4. 비밀키가 새지 않는지 — 2026-12-10 확인

| 본 것 | 결과 |
|---|---|
| 빌드 산출물의 **클라이언트 청크**(`.next/static`) | `SUPABASE_SECRET_KEY`·`OPENROUTER_API_KEY`·`OPENROUTER_MODEL` **적중 0개** |
| 서버 청크 | 각각 있다 — 있어야 정상이다 |
| `console.*` 호출 | `app`·`lib` 전체에 **0개**. 로그로 샐 자리가 없다 |
| `ConfigError` | 변수 **이름만** 말하고 값을 담지 않는다(`lib/server/errors.ts:16`) |
| `lib/server/ai.ts` | 키를 `Authorization` 머리말에만 담고, OpenRouter 의 오류 본문을 읽지도 보이지도 않는다 |
| 겹 두 개 | `import 'server-only'`(클라이언트가 가져오면 빌드가 깨진다) + `eslint.config.mjs` 가 `app/**` 의 `db.ts`·`ai.ts` 가져오기 금지 |
| 클라이언트 컴포넌트 | `app/_components/attempt-clock.tsx` **하나뿐**이고 환경 변수를 **0곳** 읽는다 |
| `.gitignore` | `.env` · `.env.*` · `!.env.example` · `.mcp.json` |

**아직 못 본 것** — `F4`(배포된 자바스크립트) · `F5`(서버가 보낸 HTML) · `F9`(Vercel 의
범위와 민감 표시)는 **배포가 있어야** 본다. 7절에 넣었다.

---

## 5. 세 가지 콜백 주소 — 서로 다른 것이다

가장 헷갈리는 자리다. **셋은 서로 다른 주소이고, 서로를 대신하지 못한다.**

| | 어디에 넣나 | 무엇을 넣나 | 근거 |
|---|---|---|---|
| **㉮** | **깃허브** OAuth 앱의 `Authorization callback URL` | **Supabase** 의 주소 — `https://$REF.supabase.co/auth/v1/callback` | Supabase 공식 문서. 그 값을 Supabase 대시보드 **Authentication → Sign In / Providers → GitHub → Callback URL** 에서 복사하라고 적는다 |
| **㉯** | **우리 앱의 코드** (이미 있다) | `app/auth/callback/route.ts` — `code` 를 받아 `exchangeCodeForSession` 으로 세션을 만든다 | 우리 코드. `app/api/auth/login/route.ts:44` 가 `redirectTo: new URL('/auth/callback', request.url)` 로 이 주소를 넘긴다 |
| **㉰** | **Supabase** 대시보드의 `Redirect URLs` 허용 목록 | **우리 앱**의 주소 — `$APP/auth/callback` | Supabase 공식 문서: 「`signInWithOAuth` 를 부를 때 콜백 경로를 가리키는 `redirectTo` 를 준다. **이 주소를 허용 목록에 넣어라.** 허용되지 않으면 Supabase Auth 는 그것을 무시하고 보통 Site URL 로 보낸다」 |

흐름은 이렇다.

```
앱(㉯를 redirectTo 로 넘김)  →  Supabase  →  깃허브 인증 화면
      →  깃허브가 ㉮(Supabase)로 돌려보냄
      →  Supabase 가 ㉰ 허용 목록을 보고  →  앱의 ㉯ 로 보냄  →  세션 생성
```

- **㉮ 에 우리 앱 주소를 넣으면 안 된다.** 깃허브는 Supabase 로 돌아가야 한다.
- **㉰ 를 빠뜨리면** 인증은 되지만 앱으로 돌아오지 못하고 Site URL 로 간다 → 시험 **A7** 실패.
- **Site URL** 에도 `$APP` 을 넣는다(`PLAN P14`).
- 우리 `㉯` 는 Supabase 예제와 달리 **`next` 쿼리를 받지 않는다.** 돌아갈 곳을
  `new URL('/', request.url)` 로 직접 만든다 — 남이 보낸 링크로 사용자를 아무 사이트로
  보내지 못하게 한 것이고(열린 리다이렉트), 예제보다 좁은 쪽이다.
- 깃허브 Client ID·Secret 은 Supabase 대시보드 **Authentication → Providers → GitHub** 에
  넣고 저장한다. **이 문서에 그 값을 적지 않는다.**

---

## 6. Vercel 프로젝트 설정

- `vercel.json` 이 **없다.** 그래서 설정은 전부 대시보드에 있고, Framework Preset 은
  Next.js 자동 감지에 맡긴다. Root Directory 는 저장소 뿌리다.
- 등록 대상 환경:

| 환경 | 넣나 | 까닭 |
|---|---|---|
| **Production** | 6개 전부 | 필수. 공고 4.2절 2번이 README 에 적게 하는 주소가 이것이다 |
| **Preview** | 6개 전부 | 권장. 없으면 preview 배포가 런타임에 `ConfigError` 로 깨진다 |
| **Development** | 넣지 않아도 된다 | 로컬은 `.env.local` 로 한다. `vercel env pull` 을 쓸 때만 필요하다 |

- `SUPABASE_SECRET_KEY` 와 `OPENROUTER_API_KEY` 는 Vercel 의 **Sensitive** 로 등록한다.
  등록 뒤 값을 다시 읽을 수 없게 된다. 시험 **F9** 가 이것을 본다.
- **`build-sha` 표지가 걸린 설정** — `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 는 Vercel 이
  **production·preview 에 자동으로** 준다(공식 문서: 「Vercel adds these prefixes
  automatically for your production and preview deployments, **but not for your local
  development environment**」, 「Available at: Both build and runtime」, 값은 40자리).
  `app/layout.tsx:22` 가 앞 7자리를 잘라 쓴다. 로컬에서는 주지 않으므로
  `npm run dev` 에서 `(미설정)` 으로 보이는 것이 **정상이다.**
  Vercel 프로젝트의 **「Enable access to System Environment Variables」** 체크가 켜져
  있어야 한다 — 8절 〔미확인〕을 함께 본다.

---

## 7. 제출자가 할 일 — 이 순서로

캡처가 필요한 자리는 **📷** 로 적었다(공고 3.3절 7번, `PRD P2`).

| # | 무엇 | 걸린 것 |
|---|---|---|
| 1 | Vercel 에 이 저장소 연결 | `PLAN P1` |
| 2 | **환경 변수 묶음 「가」 4개 등록** — Production + Preview, secret 은 Sensitive 📷 | `PLAN P15` · 3절 |
| 3 | `NEXT_PUBLIC_SUBMITTER` 값이 **정확히** `1923 김민경` 인지 확인 | `PRD P4` → 시험 D19 |
| 4 | 「Enable access to System Environment Variables」 켜짐 확인 | → 시험 D18 |
| 5 | **배포** → `$APP` 확보 📷 | `PLAN P1` → 시험 S1 |
| 6 | 깃허브 OAuth 앱 만들고 `Authorization callback URL` 에 **㉮** 넣기 📷 **설정 과정** | `PRD P2` · 5절 |
| 7 | Supabase **Authentication → Providers → GitHub** 에 Client ID·Secret 넣고 저장 | `PRD P2` |
| 8 | Supabase **Site URL** 에 `$APP`, **Redirect URLs** 에 **㉰** 넣기 📷 | `PLAN P14` · 5절 |
| 9 | 제출자 깃허브 계정의 `qz_profiles` 행 1개 — **승인 뒤 내가 SQL 을 짠다** | `PLAN P13` |
| 10 | `$APP` 을 알려주면 내가 `README.md:10` 의 「★ 배포 뒤 채울 것」을 채운다 | 공고 4.2절 2번 |
| 11 | **A8 을 확인한 뒤에** OpenRouter 키 발급·모델 결정, 묶음 「나」 등록 → **재배포** | `PLAN P17`·`P18` · 3절 |

**9번은 내가 하지 않는다** — SQL 실행은 승인 전까지 하지 않는다. 짠 SQL 을 보여주고
제출자가 돌린다(E군에서 해 온 방식과 같다).

---

## 8. 〔미확인〕 — 확인하지 않은 것

| | 무엇 | 어떻게 가릴 수 있나 |
|---|---|---|
| 가 | **함수 시간 제한.** 경로에 `export const maxDuration` 이 없고 `vercel.json` 도 없다. 플랫폼 제한이 `ai.ts` 의 `TIMEOUT_MS = 20_000` 보다 짧으면 **앱이 「실패」 글을 그릴 기회 없이** 함수가 끊긴다 | 시험 **A8** 에서 드러난다. 끊기면 `maxDuration` 을 두거나 `TIMEOUT_MS` 를 낮춘다. `DESIGN 18.5절 지적 6번`에 이미 〔확인 전〕으로 적혀 있다 |
| 나 | 「Enable access to System Environment Variables」의 **기본값**, 그리고 그것이 `NEXT_PUBLIC_` 접두사 변수까지 가리는지 | 공식 문서가 기본값을 적지 않았다. 대시보드에서 눈으로 확인한다 |
| 다 | **배포된** 산출물의 키 노출 (`F4`·`F5`) | 배포 뒤 9절의 순서로 |
| 라 | Vercel 환경 변수의 범위·민감 표시 (`F9`) | 배포 뒤, 2번 단계의 캡처로 |

---

## 9. 배포 후 시험 — 이 순서로

앞의 것이 실패하면 뒤는 믿을 수 없으므로 순서를 지킨다.

| 순서 | 시험 | 무엇 | 왜 이 자리 |
|---|---|---|---|
| 1 | **S1** | `$APP` 확보 | 뒤의 전부가 이 주소를 쓴다 |
| 2 | **D18·D19** | `build-sha` 가 커밋 앞 7자리 · `submitter` 가 `1923 김민경` | 첫 화면만 열면 된다. 틀리면 **재배포**가 필요하니 가장 먼저 본다 |
| 3 | **F4·F5** | 배포된 자바스크립트와 HTML 에 키가 없다 | 기능을 쓰기 전에 본다. 새고 있으면 그 자리에서 멈춘다 |
| 4 | **F9** | Vercel 변수의 범위와 Sensitive 표시 | 같은 까닭 |
| 5 | **S3 · E18** | 채점용 계정 로그인 → 그 **사용자 토큰**으로 `qz_` 표 5개가 막힌다 | 절차가 이미 준비돼 있다. 비밀번호가 필요해 제출자가 돌린다 |
| 6 | **A1~A6** | 대회 개최 → 문항·승인 → 응시·제출 → 내 답안 → 순위표 → 외부인 순위표 | 기본 기능. 앞 것이 뒤 것의 자료를 만든다 |
| 7 | **A7** | `login-github` 가 깃허브 인증으로 이어지고 `$APP` 으로 돌아온다 | 7절의 6·7·8번(㉮·㉯·㉰)이 끝난 뒤에만 된다 |
| 8 | **A8 ①** | 키 없는 상태에서 `ai-draft` → `result` 가 「**실패**」로 시작하고 손 입력 칸이 보인다 | **OpenRouter 를 넣기 전에만** 볼 수 있다 (3절) |
| 9 | — | 묶음 「나」 등록 → 재배포 | |
| 10 | **A8 ②** | `ai-draft` 가 초안을 만든다 | 8절 〔미확인〕 「가」도 여기서 드러난다 |

그 뒤 `B 규칙 39` · `C 허점 28` · `D 나머지 19` 를 돌린다. `/probe-holes` 커스텀 명령어가
C군을 위해 있다.

---

## 10. 이력

| 판 | 날짜 | 무엇 |
|---|---|---|
| 1판 | 2026-12-10 | 새로 씀. 선후 관계를 가짜 표시값 빌드로 검증하고, 콜백 주소 셋을 공식 문서로 가렸다 |

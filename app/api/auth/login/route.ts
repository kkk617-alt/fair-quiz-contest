import { NextResponse, type NextRequest } from 'next/server';

import { routeAuthClient } from '@/lib/server/auth';
import { ConfigError } from '@/lib/server/errors';
import { formText } from '@/lib/server/form';

/**
 * `POST /api/auth/login` (DESIGN 8.2절).
 *
 * 두 가지 로그인을 **한 경로**가 받는다. 숨은 칸 `provider=github` 가 있으면 깃허브로,
 * 없으면 이메일·비밀번호로 간다. 공고 2.6.2항이 요구하는 두 가지가 모두 여기로 모인다.
 *
 * 지키는 것
 * - **실패 이유를 자세히 적지 않는다**(DESIGN 8.2절). 가입된 이메일인지 아닌지를
 *   응답 차이로 알아내지 못하게, 모든 실패를 `error=credentials` 하나로 답한다.
 * - 비밀번호를 **로그로 남기지 않는다.** 어디에도 적지 않는다.
 * - 세션 쿠키는 `routeAuthClient` 가 **응답 객체에 직접** 쓴다 — `HttpOnly`,
 *   `SameSite=Lax`, 배포에서는 `Secure`(DESIGN 5.4절).
 * - 역할은 건드리지 않는다. 역할을 쓰거나 바꾸는 경로는 만들지 않는다(공고 2.1절).
 */

function redirect(request: NextRequest, path: string): NextResponse {
  // 303 See Other: 브라우저가 POST 를 GET 으로 바꿔 따라간다.
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return redirect(request, '/login?error=server');
  }

  const provider = String(form.get('provider') ?? '');

  if (provider === 'github') {
    const response = redirect(request, '/');
    try {
      const auth = routeAuthClient(request, response);
      const { data, error } = await auth.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: new URL('/auth/callback', request.url).toString(),
          skipBrowserRedirect: true,
        },
      });

      if (error || !data?.url) return redirect(request, '/login?error=github');

      // 깃허브 인증 화면으로 보낸다. PKCE 검증값 쿠키가 이 응답에 실려야 하므로
      // 새 응답을 만들지 않고 위에서 만든 응답의 목적지만 바꾼다.
      const next = NextResponse.redirect(data.url, 303);
      for (const cookie of response.cookies.getAll()) {
        next.cookies.set(cookie);
      }
      return next;
    } catch (cause) {
      return redirect(request, cause instanceof ConfigError ? '/login?error=config' : '/login?error=github');
    }
  }

  // 〔2026-12-09 고침〕 다른 경로와 같이 `formText()` 를 쓴다. `String(form.get(...))` 은
  // 파일을 `"[object File]"` 로 바꿔 Auth 로 보냈다 — 새는 것은 없지만 「글이 아닌 값을
  // 받지 않는다」는 공통 규칙(`lib/server/form.ts` 머리말)에서 빠진 자리였다.
  const email = (formText(form, 'email') ?? '').trim();
  const password = formText(form, 'password') ?? '';

  if (!email || !password) return redirect(request, '/login?error=missing');

  const response = redirect(request, '/');
  try {
    const auth = routeAuthClient(request, response);
    const { error } = await auth.auth.signInWithPassword({ email, password });
    if (error) return redirect(request, '/login?error=credentials');
    return response;
  } catch (cause) {
    return redirect(request, cause instanceof ConfigError ? '/login?error=config' : '/login?error=server');
  }
}

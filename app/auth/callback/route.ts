import { NextResponse, type NextRequest } from 'next/server';

import { routeAuthClient } from '@/lib/server/auth';

/**
 * `GET /auth/callback` (DESIGN 8.2절).
 *
 * 깃허브 인증을 마친 사용자가 돌아오는 자리다. 인증 코드를 세션으로 바꾸고 **이 앱의
 * 배포 주소로** 돌려보낸다. 공고 3.1.1항 ⑦이 「깃허브 인증 뒤 앱으로 돌아옴」을 기본
 * 기능으로 적는다.
 *
 * 돌아갈 곳을 **요청 주소에서 만든다**(`new URL('/', request.url)`). 쿼리로 받은 주소로
 * 보내지 않는다 — 그러면 남이 보낸 링크로 우리 사용자를 아무 사이트로 보낼 수 있다
 * (열린 리다이렉트).
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get('code');

  // 깃허브나 Supabase 가 실패를 알려 온 경우. 까닭을 그대로 화면에 뿌리지 않는다.
  if (!code) return NextResponse.redirect(new URL('/login?error=callback', request.url), 303);

  const response = NextResponse.redirect(new URL('/', request.url), 303);

  try {
    const auth = routeAuthClient(request, response);
    const { error } = await auth.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL('/login?error=callback', request.url), 303);
  } catch {
    return NextResponse.redirect(new URL('/login?error=callback', request.url), 303);
  }

  return response;
}

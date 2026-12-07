import { NextResponse, type NextRequest } from 'next/server';

import { routeAuthClient } from '@/lib/server/auth';

/**
 * `POST /api/auth/logout` (DESIGN 8.2절). 세션 쿠키를 지운다.
 *
 * `POST` 로 둔 까닭: `GET` 으로 두면 남의 사이트가 이미지 한 장으로 우리 사용자를
 * 로그아웃시킬 수 있다. 쿠키가 `SameSite=Lax` 라 다른 사이트의 양식이 보낸 `POST` 에는
 * 쿠키가 실리지 않는다(DESIGN 5.4절).
 *
 * 실패해도 첫 화면으로 보낸다. 로그아웃이 막혀 그 자리에 머무는 것이 더 나쁘다.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.redirect(new URL('/', request.url), 303);

  try {
    const auth = routeAuthClient(request, response);
    await auth.auth.signOut();
  } catch {
    // 환경 변수가 없거나 Auth 가 답하지 않는 경우. 쿠키를 지우는 쪽으로 간다.
  }

  return response;
}

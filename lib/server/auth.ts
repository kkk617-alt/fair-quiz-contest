import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';
import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

import { publicSupabaseConfig, serverDb } from './db';

/**
 * 세션 처리 (DESIGN 5.4절).
 *
 * ① 로그인: `POST /api/auth/login` 또는 `GET /auth/callback` 이 세션 쿠키를 쓴다
 * ② 매 요청: 쿠키를 읽어 **Supabase Auth 서버에 물어** `user_id` 를 얻는다
 * ③ 역할: `user_id` 로 `qz_profiles` 를 조회한다. 행이 없으면 「역할 없음」
 *
 * 지키는 것:
 * - `getUser()` 로 **서버에서 토큰을 검증**한다. `getSession()` 처럼 쿠키 내용을 해독만
 *   해서 믿지 않는다. 위조한 쿠키를 그대로 받아들이면 안 된다(DESIGN 5.4절).
 * - 본문(body)의 `user_id`·`role` 은 **절대 믿지 않는다.** 주체는 언제나 쿠키에서 나온다.
 * - 역할은 DB 가 정한다. 이 파일에 역할을 쓰거나 바꾸는 함수를 두지 않는다(공고 2.1절).
 */

export type Role = 'setter' | 'player';

/**
 * **`email` 을 담지 않는다** 〔2026-12-09 뺐다, 고치기 전 판은 커밋 `f392ab2`〕. 그 전에는
 * `no-role`·`ready` 가 이메일을 들고 다녔는데 **읽는 화면이 하나도 없었다**(머리글의
 * 대체값은 커밋 `d02b8ed` 에서 이미 지웠다). `viewer` 를 클라이언트 컴포넌트에 넘기는
 * 줄이 하나라도 생기면 RSC 전송값에 이메일이 실리므로(공고 2.3절 4번), 쓰지 않는 값을
 * 아예 내려보내지 않는다 — 「내려보내지 않은 것은 샐 수 없다」(DESIGN 1절 원칙 3).
 */
export type Viewer =
  | { state: 'anonymous' }
  | { state: 'no-role'; userId: string }
  | { state: 'ready'; userId: string; role: Role; displayName: string }
  /**
   * 물어보지 못했다. `userId` 가 있으면 **로그인은 확인됐고 역할만 못 읽은 것**이고,
   * `null` 이면 로그인 여부조차 모르는 것이다. 둘을 가려야 화면이 올바르게 결정한다 —
   * 앞쪽은 로그아웃 단추를 보여야 하고, 뒤쪽은 로그인 칸을 보여야 한다.
   */
  | { state: 'error'; message: string; userId: string | null };

const isProduction = process.env.NODE_ENV === 'production';

/**
 * 쿠키 설정값. DESIGN 5.4절이 정한 세 가지를 명시한다.
 * `httpOnly` 를 켤 수 있는 까닭: 이 앱은 브라우저용 Supabase 클라이언트를 쓰지 않는다.
 * 로그인·로그아웃·복귀가 모두 서버 경로다. 그래서 스크립트가 쿠키를 읽을 일이 없다.
 */
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: isProduction,
  path: '/',
};

/**
 * 화면(서버 컴포넌트)에서 쓰는 읽기 전용 Auth 클라이언트.
 *
 * Next 는 화면을 그리는 동안 쿠키를 쓰지 못하게 한다. 그래서 `setAll` 을 **아무 일도 하지
 * 않는 함수**로 둔다. 토큰 갱신이 필요하면 다음 쓰기 요청(경로 처리기)에서 일어난다.
 */
export async function readOnlyAuthClient(): Promise<SupabaseClient> {
  const { url, publishableKey } = publicSupabaseConfig();
  const store = await cookies();

  return createServerClient(url, publishableKey, {
    cookieOptions,
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll() {
        // 화면을 그리는 중에는 쿠키를 쓰지 않는다.
      },
    },
  });
}

/**
 * 경로 처리기(Route Handler)에서 쓰는 Auth 클라이언트.
 * 쿠키를 **응답 객체에 직접** 쓴다. 그래야 리다이렉트 응답에 함께 실린다.
 */
export function routeAuthClient(request: NextRequest, response: NextResponse): SupabaseClient {
  const { url, publishableKey } = publicSupabaseConfig();

  return createServerClient(url, publishableKey, {
    cookieOptions,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });
}

function isRole(value: unknown): value is Role {
  return value === 'setter' || value === 'player';
}

/**
 * 지금 요청을 보낸 사람이 누구인가. 화면과 가드가 모두 이 함수를 쓴다.
 *
 * 「역할 없음」과 「DB 를 읽지 못했다」를 **구별해 돌려준다.** 둘을 뭉개면 DB 가 아직
 * 준비되지 않은 것을 「역할이 없다」고 잘못 보여 주게 되고, 그 화면은 공고 3.3절 5번의
 * 증거로 쓸 수 없다.
 *
 * `cache` 로 감싸 **한 요청 안에서는 한 번만** 묻는다. 머리글(`layout.tsx`)과 본문
 * (`page.tsx`)과 가드가 같은 요청에서 각자 부르더라도 Auth 왕복은 한 번이다.
 */
export const currentViewer = cache(async function currentViewer(): Promise<Viewer> {
  let userId: string;

  try {
    const auth = await readOnlyAuthClient();
    const { data, error } = await auth.auth.getUser();
    if (error || !data.user) return { state: 'anonymous' };
    userId = data.user.id;
    // 이메일은 **읽지 않는다.** 위 `Viewer` 머리말의 까닭.
  } catch (cause) {
    // 환경 변수가 없거나 Auth 를 부를 수 없었다. 로그인 여부를 **모른다.**
    return { state: 'error', message: messageOf(cause), userId: null };
  }

  try {
    const { data, error } = await serverDb()
      .from('qz_profiles')
      .select('role, display_name')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return { state: 'error', message: error.message, userId };
    if (!data) return { state: 'no-role', userId };
    if (!isRole(data.role)) {
      return { state: 'error', message: 'qz_profiles.role 값이 setter·player 가 아니다', userId };
    }

    return {
      state: 'ready',
      userId,
      role: data.role,
      displayName: typeof data.display_name === 'string' ? data.display_name : '',
    };
  } catch (cause) {
    return { state: 'error', message: messageOf(cause), userId };
  }
});

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

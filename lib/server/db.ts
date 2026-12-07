import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { ConfigError } from './errors';

/**
 * secret 키로 만든 Supabase 클라이언트.
 *
 * 이 키는 RLS 를 우회한다(DESIGN 5.1절). 그래서 두 가지를 지킨다.
 *
 * 1. 맨 위의 `import 'server-only'` — 클라이언트 컴포넌트가 이 파일을 가져오면
 *    **빌드가 깨진다.** 키가 번들에 섞여 브라우저로 나가는 사고를 빌드 단계에서 잡는다
 *    (공고 2.7.1항, 3.2절 3번).
 * 2. `eslint.config.mjs` 가 `app/**` 에서 이 모듈을 가져오는 것을 **금지**한다.
 *    화면이나 경로가 가드를 건너뛰고 DB 를 직접 만지지 못하게 한다(DESIGN 5.6.3절).
 *    DB 를 쓰려면 `lib/server/guards.ts` 의 가드를 거쳐야 한다.
 *
 * 키 값은 **절대 로그로 남기지 않는다.** 없을 때도 이름만 말한다.
 */

let cached: SupabaseClient | null = null;

/**
 * 가드 전용. `lib/server/*` 밖에서 부르지 않는다.
 * 세션을 저장하거나 토큰을 자동으로 갱신하지 않는다 — 요청마다 새 호출이고,
 * 이 클라이언트는 **사용자를 대신하지 않는다**(언제나 `service_role`).
 */
export function serverDb(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new ConfigError('NEXT_PUBLIC_SUPABASE_URL');

  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new ConfigError('SUPABASE_SECRET_KEY');

  cached = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cached;
}

/** Auth 호출에 쓰는 공개 값 두 개. 브라우저에 내려가도 무해하다(DESIGN 3.2절). */
export function publicSupabaseConfig(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new ConfigError('NEXT_PUBLIC_SUPABASE_URL');

  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publishableKey) throw new ConfigError('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

  return { url, publishableKey };
}

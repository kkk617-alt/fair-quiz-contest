import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { currentViewer, type Role } from './auth';
import { serverDb } from './db';

/**
 * 가드 (DESIGN 5.6.3절).
 *
 * 핵심은 **확인을 빠뜨릴 수 없는 구조**다. `lib/server/db.ts` 는 `app/**` 에서 가져올 수
 * 없게 막혀 있으므로(`eslint.config.mjs`), 화면과 경로가 DB 를 만지려면 반드시 이 파일의
 * 가드를 거친다. 가드는 확인을 통과한 뒤에만 `db` 핸들을 넘긴다.
 *
 * 확인 순서는 DESIGN 8.2절과 같다 — ① 주체 ② 역할·소유 ③ 때 ④ 규칙 ⑤ 수행.
 * 여기는 ①②를 맡는다. ③④는 각 경로가 `lib/server/rules.ts` 로 한다.
 *
 * **없는 자원과 권한 없는 자원을 구별해 답하지 않는다**(DESIGN 8.2절 공통 규칙).
 * 그래서 가드가 던지는 글은 모두 같은 모양이다 — 남의 자원이 있는지 없는지를
 * 응답 차이로 알아낼 수 없게 한다.
 */

/** 공고 2.6.6항의 `result` 첫 낱말 네 가지 가운데 둘을 여기서 쓴다. */
export const BLOCKED = '막힘';
export const FAILED = '실패';

export class GuardError extends Error {
  /** 화면의 `result` 표지에 그대로 쓸 수 있는 글. 「막힘」 또는 「실패」로 시작한다. */
  readonly resultText: string;

  constructor(resultText: string, readonly status: number = 403) {
    super(resultText);
    this.name = 'GuardError';
    this.resultText = resultText;
  }
}

export function blocked(detail: string, status = 403): GuardError {
  return new GuardError(`${BLOCKED}: ${detail}`, status);
}

export function failed(detail: string, status = 500): GuardError {
  return new GuardError(`${FAILED}: ${detail}`, status);
}

/** 어떤 예외든 `result` 에 쓸 수 있는 글로 바꾼다. 내부 사정을 자세히 흘리지 않는다. */
export function toResultText(cause: unknown): string {
  if (cause instanceof GuardError) return cause.resultText;
  return `${FAILED}: 처리 중 문제가 생겼다`;
}

export function statusOf(cause: unknown): number {
  return cause instanceof GuardError ? cause.status : 500;
}

export type UserContext = {
  userId: string;
  db: SupabaseClient;
};

export type ProfileContext = UserContext & {
  role: Role;
  displayName: string;
};

/** 로그인만 확인한다. */
export async function requireUser(): Promise<UserContext> {
  const viewer = await currentViewer();

  if (viewer.state === 'error') throw failed('지금은 처리할 수 없다');
  if (viewer.state === 'anonymous') throw blocked('로그인이 필요하다', 401);

  return { userId: viewer.userId, db: serverDb() };
}

/**
 * 로그인 + `qz_profiles` 행이 있음. **`role` 의 값은 따지지 않는다.**
 *
 * 응시 시작이 이 가드를 쓴다. 공고 2.2절은 응시에 `role = 'player'` 를 요구하지 않으므로
 * 공고에 없는 제한을 더하지 않는다(DESIGN 5.6.3절, PRD 6.2 ③).
 */
export async function requireProfile(): Promise<ProfileContext> {
  const viewer = await currentViewer();

  if (viewer.state === 'error') throw failed('지금은 처리할 수 없다');
  if (viewer.state === 'anonymous') throw blocked('로그인이 필요하다', 401);
  if (viewer.state === 'no-role') throw blocked('역할이 없다');

  return {
    userId: viewer.userId,
    role: viewer.role,
    displayName: viewer.displayName,
    db: serverDb(),
  };
}

/** 로그인 + `role` 이 주어진 값과 같음. 대회 개최가 쓴다(`setter`). */
export async function requireRole(role: Role): Promise<ProfileContext> {
  const context = await requireProfile();
  if (context.role !== role) throw blocked('역할이 맞지 않다');
  return context;
}

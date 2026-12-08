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

/**
 * `result` 의 첫 낱말 (공고 2.6.6항).
 *
 * 공고는 **네 가지 결과에만** 첫 낱말을 정한다 — 제출·지각·막힘, 그리고 **AI 초안 실패**가
 * `실패`다. 그래서 `FAILED` 는 AI 초안 경로에서만 쓴다. 규칙이 막은 것이 아니라 서버가
 * 처리하지 못한 경우에는 **네 낱말 가운데 어느 것으로도 시작하지 않는 글**을 쓴다
 * (`ERRORED`). 성공이나 서버 사정을 `실패`·`막힘` 으로 적으면 채점 프로그램이 다른 결과로
 * 읽을 수 있다.
 */
export const BLOCKED = '막힘';
export const FAILED = '실패';
export const ERRORED = '처리하지 못했습니다';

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

/** AI 초안 실패에만 쓴다 (공고 2.6.6항·2.6.4항). */
export function failed(detail: string, status = 500): GuardError {
  return new GuardError(`${FAILED}: ${detail}`, status);
}

/** 규칙이 막은 것이 아니라 서버가 처리하지 못한 경우. 예약된 네 낱말을 쓰지 않는다. */
export function errored(detail: string, status = 500): GuardError {
  return new GuardError(`${ERRORED} — ${detail}`, status);
}

/** 어떤 예외든 `result` 에 쓸 수 있는 글로 바꾼다. 내부 사정을 자세히 흘리지 않는다. */
export function toResultText(cause: unknown): string {
  if (cause instanceof GuardError) return cause.resultText;
  return `${ERRORED} — 잠시 뒤 다시 시도해 주세요`;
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

  if (viewer.state === 'error') throw errored('잠시 뒤 다시 시도해 주세요');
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

  if (viewer.state === 'error') throw errored('잠시 뒤 다시 시도해 주세요');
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

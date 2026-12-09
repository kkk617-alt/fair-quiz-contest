import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { currentViewer, type Role } from './auth';
import { serverDb } from './db';
import { isUuid } from './queries';
import type { ResultCode } from '@/lib/result-codes';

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

  /**
   * 쿼리로 넘길 짧은 코드. 경로 처리기가 303 으로 되돌릴 때 `?result=<code>` 에 쓴다.
   * 글을 쿼리에 실어 보내지 않는 까닭은 `lib/result-codes.ts` 머리말에 적었다.
   */
  readonly code?: ResultCode;

  /**
   * 되돌아가도 되는 대회 아이디.
   *
   * **소유 확인을 통과한 뒤에** 막힌 경우에만 채운다(예: 자기 대회인데 시작 시각이 지났다).
   * 남의 대회·없는 대회로 막힌 예외는 이 값을 비워 둔다 — 그 아이디가 쓸 만한 것인지를
   * 되돌아가는 주소로 흘리지 않기 위해서다(DESIGN 8.2절 공통 규칙).
   */
  readonly returnTo?: string;

  constructor(
    resultText: string,
    readonly status: number = 403,
    code?: ResultCode,
    returnTo?: string,
  ) {
    super(resultText);
    this.name = 'GuardError';
    this.resultText = resultText;
    this.code = code;
    this.returnTo = returnTo;
  }
}

/**
 * 소유·존재로 막을 때 쓰는 **단 하나의 글**.
 *
 * 대회든 문항이든, 없는 것이든 남의 것이든 **모두 이 글**이다. 글귀가 갈리면 그 자원이
 * 있는지 없는지를 응답 본문으로 알아낼 수 있다(DESIGN 8.2절 공통 규칙).
 */
export const NOT_OWNER = '자기 대회가 아니다';

/**
 * 규칙이 막은 것. **모든 가드는 이 함수로만 「막힘」을 던진다**
 * 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
 *
 * 그 전에는 코드를 담지 않는 `blocked(detail, status)` 도 함께 있었다. 코드 없는
 * GuardError 가 있으면 경로가 `codeOf(cause, '어떤 blocked-…')` 처럼 **되돌림 기본값을
 * 「막힘」으로 두어야** 했고, 그 기본값은 **GuardError 가 아닌 예외**(환경 변수가 없을 때의
 * `ConfigError` 등)에도 똑같이 쓰여 **서버 사정이 화면에 「막힘」으로 보였다.** 공고 2.4절의
 * 「막힘」은 규칙이 막았다는 뜻이고 2.6.6항이 첫 낱말을 정한 낱말이다(CLAUDE.md 2절).
 *
 * 코드 없는 꼴을 **없앴으므로** 규약이 하나다 — 모든 GuardError 는 코드를 갖고, 경로의
 * `codeOf(cause, …)` 기본값은 **전부 `'errored'`** 다. 기본값으로 떨어지는 것은 GuardError
 * 가 아닌 예외뿐이고, 그것은 규칙이 막은 것이 아니다.
 */
export function blockedAs(code: ResultCode, detail: string, status = 403): GuardError {
  return new GuardError(`${BLOCKED}: ${detail}`, status, code);
}

/** 되돌아가도 되는 대회 아이디. 없으면 `null` — 그때는 주소를 만들지 않는다. */
export function returnToOf(cause: unknown): string | null {
  return cause instanceof GuardError && cause.returnTo ? cause.returnTo : null;
}

/**
 * 예외에서 되돌릴 코드를 꺼낸다. 코드가 없는 예외는 `fallback` 으로 답한다.
 *
 * **모든 GuardError 가 코드를 가지므로**(`blockedAs`·`errored` 둘뿐이다),
 * `fallback` 으로 떨어지는 것은 **GuardError 가 아닌 예외**뿐이다. 그래서 경로는 기본값에
 * `'blocked-…'` 를 쓰지 않는다 — 규칙이 막은 것이 아닌 것을 「막힘」으로 적지 않는다
 * 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
 */
export function codeOf(cause: unknown, fallback: ResultCode = 'errored'): ResultCode {
  return cause instanceof GuardError && cause.code ? cause.code : fallback;
}

// `failed(detail, status)` 를 **지웠다** 〔2026-12-09, 고치기 전 판은 커밋 `f392ab2`〕.
// 코드를 담지 않는 GuardError 를 만드는 함수였고, 그것이 하나라도 있으면 위 불변식이
// 깨진다 — `codeOf` 가 기본값으로 떨어뜨려 「실패」가 「처리하지 못했습니다」로 바뀐다.
// 호출처가 0개였고, AI 초안 실패는 경로가 `ResultCode` 를 직접 되돌리므로 쓸 자리가 없다.
// `blocked()` 를 지운 것과 같은 방식이다 — 꼴을 없애 같은 실수를 되풀이할 수 없게 한다.

/** 규칙이 막은 것이 아니라 서버가 처리하지 못한 경우. 예약된 네 낱말을 쓰지 않는다. */
export function errored(detail: string, status = 500): GuardError {
  // **코드도 함께 담는다** 〔2026-12-08 바로잡음, 그 전 판은 커밋 `5c5baa1`〕.
  // 코드가 없으면 `codeOf(cause, 'blocked-…')` 가 되돌림 코드로 떨어져, **서버가 처리하지
  // 못한 경우가 화면에 「막힘」으로 보였다.** 공고 2.4절의 「막힘」은 규칙이 막았다는 뜻이고,
  // 공고 2.6.6항이 첫 낱말을 정한 낱말이다. 서버 사정을 그 낱말로 적으면 채점 프로그램이
  // 「규칙이 막았다」로 잘못 읽는다(CLAUDE.md 2절).
  return new GuardError(`${ERRORED} — ${detail}`, status, 'errored');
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

// `requireUser()` 도 **지웠다** 〔2026-12-09〕. 호출처가 0개였다. 모든 경로는
// `requireProfile`·`requireRole`·`requireEditableContest`·`requireEditableQuestion`
// 넷 가운데 하나를 쓴다(DESIGN 5.6.3절 가드 표). `UserContext` 타입은 그 넷의 바탕이라
// 그대로 둔다.

/**
 * 로그인 + `qz_profiles` 행이 있음. **`role` 의 값은 따지지 않는다.**
 *
 * 응시 시작이 이 가드를 쓴다. 공고 2.2절은 응시에 `role = 'player'` 를 요구하지 않으므로
 * 공고에 없는 제한을 더하지 않는다(DESIGN 5.6.3절, PRD 6.2 ③).
 */
export async function requireProfile(): Promise<ProfileContext> {
  const viewer = await currentViewer();

  // 되돌릴 코드를 함께 담는다 — 응시 시작 경로가 「로그인」과 「역할 없음」을 가려
  // 적을 수 있게 한다. 코드를 보지 않는 경로(대회 개최)는 지금까지와 똑같이 동작한다.
  if (viewer.state === 'error') throw errored('잠시 뒤 다시 시도해 주세요');
  if (viewer.state === 'anonymous') throw blockedAs('blocked-login', '로그인이 필요하다', 401);
  if (viewer.state === 'no-role') throw blockedAs('blocked-no-role', '역할이 없다');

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
  if (context.role !== role) throw blockedAs('blocked-role', '역할이 맞지 않다');
  return context;
}

/* ------------------------------------------------------------------ *
 * 대회 소유와 때 (공고 2.2절 1번·3번, DESIGN 8.2절)
 * ------------------------------------------------------------------ */

/** 자료·문항을 고칠 수 있는 상태의 대회. 가드를 통과한 뒤에만 만들어진다. */
export type EditableContest = UserContext & {
  contestId: string;
  /** 승인 조건 ②가 근거 문장을 찾는 자료. */
  sourceText: string;
};

/**
 * **그 대회의 출제자 본인이고, 아직 시작 시각이 지나지 않았는가** (공고 2.2절 1번·3번).
 *
 * - 남의 대회와 **없는 대회를 구별해 답하지 않는다.** 둘 다 같은 「막힘」이다
 *   (DESIGN 8.2절 공통 규칙). 그래서 조회에 `setter_id` 를 함께 걸어, 없는 것인지
 *   남의 것인지 서버 코드 자신도 구별하지 않는다.
 * - 시작 시각이 지나면 **출제자도** 문항·정답·시각을 고칠 수 없다(공고 2.2절 3번,
 *   PRD FR-4.8). 경계는 `now < starts_at` 이다 — 시작 시각 그 순간은 이미 늦다.
 * - 판정은 **서버 시각**으로 한다(공고 2.2절 5번). 트리거 T2·T3 가 DB 에서 한 번 더 막는다.
 */
export async function requireEditableContest(contestId: string): Promise<EditableContest> {
  const viewer = await currentViewer();

  if (viewer.state === 'error') throw errored('잠시 뒤 다시 시도해 주세요');
  if (viewer.state === 'anonymous') throw blockedAs('blocked-login', '로그인이 필요하다', 401);

  // 역할이 없는 계정은 `qz_profiles` 행이 없고, 대회의 `setter_id` 는 그 표를 가리킨다.
  // 그러므로 그런 계정이 대회를 가질 수 없다. 아래 조회와 같은 글로 답한다.
  if (viewer.state === 'no-role') throw blockedAs('blocked-not-owner', NOT_OWNER);

  if (!isUuid(contestId)) throw blockedAs('blocked-not-owner', NOT_OWNER);

  const db = serverDb();
  const { data, error } = await db
    .from('qz_contests')
    .select('id, starts_at, source_text')
    .eq('id', contestId)
    .eq('setter_id', viewer.userId)
    .maybeSingle();

  if (error) throw errored('잠시 뒤 다시 시도해 주세요');
  if (!data) throw blockedAs('blocked-not-owner', NOT_OWNER);

  const row = data as { id: string; starts_at: string; source_text: string };
  if (new Date().getTime() >= new Date(row.starts_at).getTime()) {
    // 소유는 확인됐다. 그래서 이 예외만 되돌아갈 대회 아이디를 담는다.
    throw new GuardError(
      `${BLOCKED}: 시작 시각이 지난 대회는 고칠 수 없다`,
      403,
      'blocked-started',
      row.id,
    );
  }

  return {
    userId: viewer.userId,
    db,
    contestId: row.id,
    sourceText: row.source_text ?? '',
  };
}

/** 승인·수정 대상 문항. `correct_choice` 는 **고르지 않는다** — 승인 판정에 쓰지 않는다. */
export type EditableQuestion = EditableContest & {
  questionId: string;
  body: string;
  choices: string[];
  criterion: string;
  evidence: string;
  evidenceSource: string;
  approved: boolean;
};

/**
 * 문항 하나를 **그 문항이 속한 대회의 소유·때 확인을 거쳐** 가져온다.
 *
 * 문항 아이디만으로 오는 요청(`POST /api/questions/[id]/approve`)이 남의 대회 문항을
 * 건드리지 못하게, 문항 → 대회 → 소유 순서로 확인한다. 중간에 어긋나면 모두 같은 글이다.
 */
export async function requireEditableQuestion(questionId: string): Promise<EditableQuestion> {
  // **로그인을 먼저 본다.** 아래 조회는 소유를 확인하기 전의 읽기이므로, 주체가 없는
  // 요청으로 그 읽기를 일으킬 수 있게 두지 않는다. 비로그인 요청은 DB 까지 가지 않는다.
  const viewer = await currentViewer();
  if (viewer.state === 'error') throw errored('잠시 뒤 다시 시도해 주세요');
  if (viewer.state === 'anonymous') throw blockedAs('blocked-login', '로그인이 필요하다', 401);

  if (!isUuid(questionId)) throw blockedAs('blocked-not-owner', NOT_OWNER);

  // 소유 확인은 아래 `requireEditableContest` 가 한다. 이 조회가 돌려준 값은
  // **그 확인을 통과한 뒤에만** 쓰이고, 통과하지 못하면 호출한 쪽으로 나가지 않는다.
  const { data, error } = await serverDb()
    .from('qz_questions')
    .select('id, contest_id, body, choices, criterion, evidence, evidence_source, approved')
    .eq('id', questionId)
    .maybeSingle();

  if (error) throw errored('잠시 뒤 다시 시도해 주세요');
  if (!data) throw blockedAs('blocked-not-owner', NOT_OWNER);

  const row = data as {
    id: string;
    contest_id: string;
    body: string;
    choices: string[];
    criterion: string;
    evidence: string;
    evidence_source: string;
    approved: boolean;
  };

  const contest = await requireEditableContest(row.contest_id);

  return {
    ...contest,
    questionId: row.id,
    body: row.body ?? '',
    choices: row.choices ?? [],
    criterion: row.criterion ?? '',
    evidence: row.evidence ?? '',
    evidenceSource: row.evidence_source ?? '',
    approved: row.approved,
  };
}

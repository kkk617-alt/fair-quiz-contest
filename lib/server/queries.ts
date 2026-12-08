import 'server-only';

import { serverDb } from './db';
import { contestPhase, type ContestPhase } from './rules';
import { ranked, type RankedRow } from '@/lib/ranking';

/**
 * 화면이 볼 데이터를 고르는 조회 함수 (DESIGN 5.5절·5.6.3절).
 *
 * **내려보낼 열을 여기서만 고른다.** 화면 쪽에서 조건문으로 가리는 방식은 쓰지 않는다 —
 * 그것은 숨김일 뿐이고, 값은 이미 브라우저에 가 있다. 그래서 `select()` 에 적는 열 목록이
 * 곧 「브라우저로 나가도 되는 것」의 목록이다.
 *
 * 특히 `qz_questions.correct_choice` 는 **정답 공개 시각 전에는 어떤 조회도 고르지
 * 않는다**(공고 2.3절 1번). 이 파일에 그 열을 적는 자리는 공개 뒤 조회 하나뿐이다.
 */

/**
 * 순위표와 응시 목록을 한 번에 읽는 최대 줄 수 〔2026-12-08 더함, 검토자 지적〕.
 *
 * **공고에 없는 제한이 아니다.** 응시를 막는 값이 아니고, PostgREST 의 `max-rows` 가
 * 줄을 조용히 자르는 것을 **알아차리기 위한 눈금**이다. 이 수를 넘으면 조회가 던진다 —
 * 잘린 줄로 순위를 셈하면 1위가 빠져도 화면은 정상으로 보인다(공고 2.3절 4번).
 * 채점은 계정 5개로 하므로 실제로 닿지 않는다.
 */
const LEADERBOARD_MAX_ROWS = 5000;

/** 대회의 공개 정보. 누구나 볼 수 있다(공고 2.1절, DESIGN 6.1절). */
export type ContestSummary = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  phase: ContestPhase;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 아이디 모양이 아니면 DB 에 묻지 않는다. 모양이 틀린 값으로 오류 글을 끌어내지 못하게. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

type ContestRow = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
};

function toSummary(row: ContestRow, now: Date): ContestSummary {
  const startsAt = new Date(row.starts_at);
  const endsAt = new Date(row.ends_at);
  return {
    id: row.id,
    title: row.title,
    startsAt,
    endsAt,
    phase: contestPhase(startsAt, endsAt, now),
  };
}

/**
 * 첫 화면의 대회 목록.
 *
 * **시작 전·진행 중·끝난 대회를 모두** 돌려준다. 쪽 나누기도, 「더 보기」도, 개수 제한도
 * 두지 않는다(공고 2.6.1항 2026-12-04 보완). `limit` 을 걸지 않는 것이 요구사항이다.
 */
export async function listContests(now: Date): Promise<ContestSummary[]> {
  const { data, error } = await serverDb()
    .from('qz_contests')
    .select('id, title, starts_at, ends_at')
    .order('starts_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => toSummary(row as ContestRow, now));
}

/** 대회 화면의 공개 정보. 없는 대회와 모양이 틀린 아이디는 똑같이 `null` 이다. */
export async function getContestSummary(id: string, now: Date): Promise<ContestSummary | null> {
  if (!isUuid(id)) return null;

  const { data, error } = await serverDb()
    .from('qz_contests')
    .select('id, title, starts_at, ends_at')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return toSummary(data as ContestRow, now);
}

/* ------------------------------------------------------------------ *
 * 출제자가 자기 대회에서 보는 것 (공고 2.6.4항·2.6.5항)
 * ------------------------------------------------------------------ */

/**
 * 초안·승인 문항 카드에 보일 값.
 *
 * **`correct_choice` 가 없다.** 〔클로드 판단 2026-12-08 — 제출자 확인 필요〕
 * PRD 7절의 화면 그림은 카드에 「선택지 4개 · 정답 · 기준 · 근거」를 적었는데, 규칙서
 * (`CLAUDE.md` 4절)와 DESIGN 5.3절은 정답 관련 값을 정답 공개 시각 전에 브라우저로
 * 내려보내지 않기로 정했다. 둘이 어긋나므로 **내려보내지 않는 쪽**을 골랐다.
 * - 공고 2.6.4항·2.6.5항이 요구하는 것은 **본문이 글자로 보이는 카드와 그 안의
 *   `question-approve`** 이고, 정답을 보이라는 요구는 없다. 그래서 빼도 채점에서 잃는 것이 없다.
 * - 승인 판정은 서버가 DB 에서 직접 읽어서 하므로 카드에 정답이 없어도 동작한다.
 */
export type QuestionCard = {
  id: string;
  body: string;
  choices: string[];
  criterion: string;
  evidence: string;
  evidenceSource: string;
  origin: string;
  approved: boolean;
};

export type SetterView = {
  sourceText: string;
  questions: QuestionCard[];
};

type QuestionRow = {
  id: string;
  body: string;
  choices: string[] | null;
  criterion: string | null;
  evidence: string | null;
  evidence_source: string | null;
  origin: string | null;
  approved: boolean;
};

/**
 * 그 대회가 **자기 것일 때만** 자료와 문항을 돌려준다. 아니면 `null` — 남의 대회와
 * 없는 대회를 구별하지 않는다(DESIGN 8.2절 공통 규칙).
 *
 * 조회에 `setter_id` 를 함께 걸어, 소유 확인을 조회 자체가 하게 한다. 화면 쪽 조건문으로
 * 가리는 방식은 쓰지 않는다 — 그러면 값이 이미 브라우저에 가 있다(이 파일 머리말).
 */
export async function getSetterView(contestId: string, userId: string): Promise<SetterView | null> {
  if (!isUuid(contestId)) return null;

  const db = serverDb();
  const { data: contest, error: contestError } = await db
    .from('qz_contests')
    .select('id, source_text')
    .eq('id', contestId)
    .eq('setter_id', userId)
    .maybeSingle();

  if (contestError) throw new Error(contestError.message);
  if (!contest) return null;

  const { data, error } = await db
    .from('qz_questions')
    // `correct_choice` 를 일부러 고르지 않는다. 위 타입 설명을 볼 것.
    .select('id, body, choices, criterion, evidence, evidence_source, origin, approved')
    .eq('contest_id', contestId)
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);

  const questions = (data ?? []).map((raw) => {
    const row = raw as QuestionRow;
    return {
      id: row.id,
      body: row.body ?? '',
      choices: row.choices ?? [],
      criterion: row.criterion ?? '',
      evidence: row.evidence ?? '',
      evidenceSource: row.evidence_source ?? '',
      origin: row.origin ?? 'manual',
      approved: row.approved,
    };
  });

  return { sourceText: (contest as { source_text: string }).source_text ?? '', questions };
}

/* ------------------------------------------------------------------ *
 * 순위표 (공고 2.3절 4번, 2.6.8항, DESIGN 10.2절)
 * ------------------------------------------------------------------ */

/**
 * 그 대회의 순위표. **누구나 본다** — 로그인 여부를 보지 않는다(공고 2.3절 4번).
 *
 * 거르기는 **조회가** 한다.
 * - `submitted_at IS NOT NULL` — 미제출 제외
 * - `is_late = false` — 지각 제외 (지각은 점수가 0이지만 순위표에 **넣지 않는다**)
 *
 * 내려보내는 것은 `rank`·`name`·`score`·`elapsed` **넷뿐**이다. 이메일도 `player_id` 도
 * `leave_count` 도 돌려주지 않는다(공고 2.3절 4번). `player_id` 는 이름을 찾는 데만 쓰고
 * 돌려주는 값에 넣지 않는다.
 *
 * 이름을 **따로 조회한다** 〔클로드 판단 2026-12-08〕. PostgREST 의 묶음 조회
 * (`qz_profiles!inner(display_name)`)로 한 번에 받을 수도 있지만, 그 문법이 이 프로젝트
 * 에서 실제로 되는지 **확인하지 않았다**(DB 미적용). 표 두 개를 평범하게 읽는 쪽은 확인할
 * 것이 없다. 왕복이 한 번 늘지만 순위표는 자주 바뀌지 않는다.
 */
export async function getLeaderboard(contestId: string): Promise<RankedRow[]> {
  if (!isUuid(contestId)) return [];

  const db = serverDb();
  const { data, error } = await db
    .from('qz_attempts')
    .select('player_id, score, elapsed_seconds')
    .eq('contest_id', contestId)
    .not('submitted_at', 'is', null)
    .eq('is_late', false)
    // **줄 수를 명시한다** 〔2026-12-08 더함, 검토자 지적〕. 적지 않으면 PostgREST 의
    // `max-rows` 가 줄을 잘라도 **조용히 성공**하고, 잘린 줄로 순위를 센다 — 1위가 빠져도
    // 화면은 정상으로 보인다(공고 2.3절 4번이 깨진다). 한계에 닿으면 아래에서 던진다.
    .range(0, LEADERBOARD_MAX_ROWS);

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as { player_id: string; score: number | null; elapsed_seconds: number | null }[];
  if (rows.length > LEADERBOARD_MAX_ROWS) {
    throw new Error(
      `순위표의 응시가 ${LEADERBOARD_MAX_ROWS}건을 넘는다. 잘린 줄로 순위를 셈하지 않는다`,
    );
  }
  if (rows.length === 0) return [];

  const { data: profiles, error: profileError } = await db
    .from('qz_profiles')
    // **`email` 을 고르지 않는다.** 순위표에 이메일을 두면 공고 2.3절 4번 위반이다.
    .select('user_id, display_name')
    .in('user_id', rows.map((row) => row.player_id));

  if (profileError) throw new Error(profileError.message);

  const nameOf = new Map<string, string>();
  for (const raw of profiles ?? []) {
    const profile = raw as { user_id: string; display_name: string | null };
    if (profile.display_name === null) continue;
    nameOf.set(profile.user_id, profile.display_name);
  }

  /**
   * **빠진 값을 0이나 빈 이름으로 메우지 않는다** 〔2026-12-08 바로잡음, 검토자 지적〕.
   *
   * 그 전 판은 `?? 0`·`?? ''` 로 메웠다. 지금 설계에서는 일어나지 않는 일이다 —
   * 조회가 `submitted_at IS NOT NULL` 로 거르고, `qz_attempts_score_pairing_check` 가
   * 「제출했으면 점수가 있다」를 걸고, `elapsed_seconds` 는 생성 열이며, `player_id` 는
   * 외래 키다. 그래도 **일어났다면 데이터가 깨진 것**이고, 그때 0점 0초가 1위로 서거나
   * 이름 없는 줄이 순위표에 끼면 공고 2.3절 4번이 요구한 순위표가 아니다.
   * `lib/server/shuffle.ts` 의 `itemAt()` 과 같은 판단이다 — 조용한 기본값은 오채점이 된다.
   */
  return ranked(
    rows.map((row) => {
      const name = nameOf.get(row.player_id);
      if (name === undefined || name === '' || row.score === null || row.elapsed_seconds === null) {
        throw new Error('순위표에 넣을 수 없는 응시가 있다(이름·점수·걸린 시간 가운데 빈 값)');
      }
      return { name, score: row.score, elapsed: row.elapsed_seconds };
    }),
  );
}

/* ------------------------------------------------------------------ *
 * 출제자의 응시 목록 (공고 2.2절 8번, 2.6.6항 `leave-count`)
 * ------------------------------------------------------------------ */

/**
 * 응시 한 건. 출제자에게만 보인다. **이메일이 없다.**
 *
 * **응시 아이디도 없다** 〔2026-12-08 바로잡음, 검토자 지적〕. 그 전 판은 `attemptId` 를
 * 담아 화면이 React `key` 로만 썼는데, 서버 컴포넌트의 `key` 는 RSC 전송값에 실린다.
 * 응시 아이디는 `/attempts/[id]`·`/api/attempts/[id]/…` 의 손잡이이므로, 쓰지 않는 값을
 * 출제자 브라우저로 보낼 까닭이 없다(DESIGN 1절 원칙 3 — 내려보내지 않은 것은 샐 수 없다).
 * 전송값에 실제로 실리는지는 **확인하지 못했다**〔확인 전〕. 확인하지 않고도 안전한 쪽을 골랐다.
 */
export type AttemptListRow = {
  name: string;
  submitted: boolean;
  /** 미제출이면 `null`. */
  score: number | null;
  elapsedSeconds: number | null;
  isLate: boolean;
  leaveCount: number;
};

/**
 * 그 대회가 **자기 것일 때만** 응시 목록을 돌려준다. 아니면 `null`(DESIGN 8.2절 공통 규칙).
 *
 * `leave-count` 의 자리가 여기다 — 공고 2.6.6항이 「위치: 출제자 화면의 응시 목록」으로
 * 못 박았다. **막지 않고 기록만** 보이며 점수에 영향이 없다(공고 2.2절 8번).
 *
 * 응시자의 답안과 정답은 돌려주지 않는다. 출제자는 자기 대회의 정답을 알지만, 남의 답안을
 * 볼 근거가 공고에 없다(DESIGN 6.2절).
 */
export async function getAttemptList(
  contestId: string,
  userId: string,
): Promise<AttemptListRow[] | null> {
  if (!isUuid(contestId)) return null;

  const db = serverDb();
  const { data: contest, error: contestError } = await db
    .from('qz_contests')
    .select('id')
    .eq('id', contestId)
    .eq('setter_id', userId)
    .maybeSingle();

  if (contestError) throw new Error(contestError.message);
  if (!contest) return null;

  const { data, error } = await db
    .from('qz_attempts')
    // `id` 를 고르지 않는다 — 화면이 쓰지 않는 값이고, 응시 아이디는 경로의 손잡이다.
    .select('player_id, submitted_at, score, elapsed_seconds, is_late, leave_count')
    .eq('contest_id', contestId)
    .order('started_at', { ascending: true })
    .range(0, LEADERBOARD_MAX_ROWS);

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as {
    player_id: string;
    submitted_at: string | null;
    score: number | null;
    elapsed_seconds: number | null;
    is_late: boolean | null;
    leave_count: number;
  }[];
  if (rows.length > LEADERBOARD_MAX_ROWS) {
    throw new Error(`응시가 ${LEADERBOARD_MAX_ROWS}건을 넘는다. 잘린 목록을 보이지 않는다`);
  }
  if (rows.length === 0) return [];

  const { data: profiles, error: profileError } = await db
    .from('qz_profiles')
    .select('user_id, display_name')
    .in('user_id', rows.map((row) => row.player_id));

  if (profileError) throw new Error(profileError.message);

  const nameOf = new Map<string, string>();
  for (const raw of profiles ?? []) {
    const profile = raw as { user_id: string; display_name: string | null };
    nameOf.set(profile.user_id, profile.display_name ?? '');
  }

  // 여기서는 이름이 비어도 던지지 않는다 — 순위표와 달리 이 목록은 **감독용 기록**이고,
  // 한 줄의 이름이 비었다고 출제자가 나머지 응시를 못 보게 할 까닭이 없다(공고 2.2절 8번).
  return rows.map((row) => ({
    name: nameOf.get(row.player_id) ?? '',
    submitted: row.submitted_at !== null,
    score: row.score,
    elapsedSeconds: row.elapsed_seconds,
    isLate: row.is_late === true,
    leaveCount: row.leave_count,
  }));
}

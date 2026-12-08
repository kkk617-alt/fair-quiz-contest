import 'server-only';

import { serverDb } from './db';
import { contestPhase, type ContestPhase } from './rules';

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

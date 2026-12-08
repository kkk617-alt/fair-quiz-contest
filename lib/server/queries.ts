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

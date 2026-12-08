import { notFound } from 'next/navigation';

import { getContestSummary } from '@/lib/server/queries';
import { formatSeoul, PHASE_LABEL, revealAt, serverNow } from '@/lib/server/rules';
import { resultTextOf } from '@/lib/result-codes';
import { TESTID } from '@/lib/testids';

/**
 * `/contests/[id]` — 대회 화면 (공고 2.6.1항, DESIGN 7.1절).
 *
 * 지금 들어 있는 것 (PLAN M4): **누구나 볼 수 있는 공개 정보**와 `result`.
 * 공고 2.1절은 외부인이 볼 수 있는 것을 「대회 목록, 대회 화면, 순위표」로 못 박았다.
 *
 * 아직 없는 것: 자료·문항 칸과 승인 단추(M5), 응시 시작과 응시 목록(M6), 순위표와
 * 내 답안(M7). 동작하지 않는 표지를 미리 뿌리지 않는다 — 채점 프로그램은 표지를 찾으면
 * 그 기능이 있다고 보고 시험한다(공고 3.2절 5번).
 */

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ result?: string | string[] }>;

export default async function ContestPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);

  const now = serverNow();
  let contest;
  try {
    contest = await getContestSummary(id, now);
  } catch {
    // DB 를 읽지 못했다. 없는 대회처럼 보이지 않게, 읽지 못했다고 적는다.
    return (
      <section className="stack">
        <h1>대회</h1>
        <section className="card">
          <h2>아직 준비되지 않았습니다</h2>
          <p>대회를 읽을 수 없습니다. 데이터베이스 적용이 끝나야 이 화면이 보입니다.</p>
        </section>
      </section>
    );
  }

  // 없는 대회와 모양이 틀린 아이디를 똑같이 처리한다(DESIGN 8.2절 공통 규칙).
  if (!contest) notFound();

  const resultText = resultTextOf(query.result);

  return (
    <section className="stack">
      <h1>{contest.title}</h1>

      {resultText ? (
        <p className="result" data-testid={TESTID.result} role="status">
          {resultText}
        </p>
      ) : null}

      <section className="card">
        <h2>대회 정보</h2>
        <dl className="pairs">
          <dt>상태</dt>
          <dd>{PHASE_LABEL[contest.phase]}</dd>

          <dt>시작 시각</dt>
          <dd>{formatSeoul(contest.startsAt)}</dd>

          <dt>종료 시각</dt>
          <dd>{formatSeoul(contest.endsAt)}</dd>

          <dt>정답 공개</dt>
          <dd>{formatSeoul(revealAt(contest.endsAt))}</dd>
        </dl>
        <p className="muted">
          정답은 종료 시각에서 300초가 지난 뒤에 보입니다.
        </p>
      </section>

      <section className="card">
        <h2>아직 만들지 않은 것</h2>
        <p className="muted">
          자료와 문항 등록·승인, 응시, 순위표는 다음 단계에서 이 화면에 들어옵니다.
        </p>
      </section>
    </section>
  );
}

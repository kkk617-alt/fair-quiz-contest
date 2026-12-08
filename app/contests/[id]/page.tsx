import Link from 'next/link';
import { notFound } from 'next/navigation';

import { MyAnswers } from '@/app/_components/my-answers';
import { SetterPanel } from '@/app/_components/setter-panel';
import { currentViewer } from '@/lib/server/auth';
import { findMyAttempt, getMyAnswers, type MyAnswersView } from '@/lib/server/attempts';
import { getContestSummary, getSetterView, type SetterView } from '@/lib/server/queries';
import {
  ATTEMPT_LIMIT_SECONDS,
  formatSeoul,
  PHASE_LABEL,
  revealAt,
  serverNow,
} from '@/lib/server/rules';
import { resultTextOf } from '@/lib/result-codes';
import { TESTID } from '@/lib/testids';

/**
 * `/contests/[id]` — 대회 화면 (공고 2.6.1항, DESIGN 7.1절).
 *
 * 지금 들어 있는 것
 * - **누구나 볼 수 있는 공개 정보**와 `result` (공고 2.1절)
 * - **자기 대회를 보는 출제자**에게만 자료 칸·문항 넣기 칸·초안 카드 (공고 2.6.4항·2.6.5항)
 *
 * 아직 없는 것: 응시 시작과 응시 목록(M6), 순위표와 내 답안(M7), AI 초안 단추(M8).
 * 동작하지 않는 표지를 미리 뿌리지 않는다 — 채점 프로그램은 표지를 찾으면 그 기능이
 * 있다고 보고 시험한다(공고 3.2절 5번).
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
  const [{ id }, query, viewer] = await Promise.all([params, searchParams, currentViewer()]);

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

  // 출제자 칸. **소유 확인은 조회가 한다** — 자기 대회가 아니면 `null` 이 온다.
  // 로그인하지 않았으면 조회조차 하지 않는다.
  let setterView: SetterView | null = null;
  if (viewer.state === 'ready' || viewer.state === 'no-role') {
    try {
      setterView = await getSetterView(contest.id, viewer.userId);
    } catch {
      setterView = null;
    }
  }

  /**
   * 응시 칸 (공고 2.6.6항, DESIGN 9.6절).
   *
   * - 자기 응시가 **없을 때만** `start-attempt` 를 둔다. 이어 푸는 링크에는 이 표지를
   *   붙이지 않는다(공고 2.6.6항, DESIGN 7.2절 규칙).
   * - **자기가 만든 대회에는 두지 않는다.** 공고 2.1절이 금지한 것이고, 공고 2.4절은
   *   「숨기는 것」도 막은 것으로 본다. 경로도 따로 막는다(그쪽이 본래의 방어다).
   * - 시작 전·끝난 대회에도 **둔다.** 누르면 `result` 에 「막힘」이 보인다 — 공고 2.4절이
   *   허락한 세 가지 방식 가운데 하나다. 단추를 때에 따라 없애면 채점 프로그램이 표지를
   *   찾지 못할 수 있다.
   */
  const canAttempt = viewer.state === 'ready' && setterView === null;
  let myAttempt: { id: string; submitted: boolean } | null = null;
  if (canAttempt) {
    try {
      myAttempt = await findMyAttempt(contest.id, viewer.userId);
    } catch {
      myAttempt = null;
    }
  }

  /**
   * 내 답안 (공고 2.3절 2번, 2.6.7항, DESIGN 7.1절).
   *
   * DESIGN 7.1절이 「대회 화면의 `my-answers` 와 `/attempts/[id]` 를 **함께** 두고 대회
   * 화면에 `my-answers-link` 도 둔다」로 정했다. 공고 2.6.7항은 `my-answers-link` 를
   * 「내 답안이 대회 화면에 **없으면**」 둔다고 적어 **있을 때 링크를 금지하지 않는다**
   * (순위표의 `leaderboard-link` 와 같은 구조다).
   *
   * **제출한 뒤에만** 만든다 — 제출 전에는 보일 답안도 점수도 없고, 동작하지 않는 표지를
   * 뿌리면 채점 프로그램이 그 기능이 있다고 보고 시험한다(공고 3.2절 5번).
   */
  let myAnswers: MyAnswersView | null = null;
  if (myAttempt?.submitted && viewer.state === 'ready') {
    try {
      myAnswers = await getMyAnswers(myAttempt.id, viewer.userId, now);
    } catch {
      myAnswers = null;
    }
  }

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
        <p className="muted">정답은 종료 시각에서 300초가 지난 뒤에 보입니다.</p>
      </section>

      {setterView ? (
        <SetterPanel
          contestId={contest.id}
          view={setterView}
          editable={contest.phase === 'before'}
        />
      ) : null}

      {canAttempt ? (
        <section className="card">
          <h2>응시</h2>
          {myAttempt === null ? (
            <>
              <form method="post" action={`/api/contests/${contest.id}/attempts`}>
                <button data-testid={TESTID.startAttempt} type="submit">
                  응시 시작
                </button>
              </form>
              <p className="muted">
                제한 시간은 {ATTEMPT_LIMIT_SECONDS}초입니다. 한 대회에 한 번만 응시할 수
                있습니다.
              </p>
            </>
          ) : myAttempt.submitted ? (
            <p>
              {/* 이미 제출했다. 이어 풀 수 없으므로 내 답안 화면으로 보낸다. */}
              <Link href={`/attempts/${myAttempt.id}`} data-testid={TESTID.myAnswersLink}>
                내 답안
              </Link>
            </p>
          ) : (
            <p>
              {/* **이어 푸는 링크에는 `start-attempt` 표지를 붙이지 않는다** (공고 2.6.6항). */}
              <Link href={`/contests/${contest.id}/attempt`}>이어 풀기</Link>
            </p>
          )}
        </section>
      ) : null}

      {myAnswers ? <MyAnswers view={myAnswers} /> : null}

      <section className="card">
        <h2>아직 만들지 않은 것</h2>
        <p className="muted">순위표와 AI 초안은 다음 단계에서 이 화면에 들어옵니다.</p>
      </section>
    </section>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AttemptList } from '@/app/_components/attempt-list';
import { Leaderboard } from '@/app/_components/leaderboard';
import { MyAnswers } from '@/app/_components/my-answers';
import { SetterPanel } from '@/app/_components/setter-panel';
import { currentViewer } from '@/lib/server/auth';
import { findMyAttempt, getMyAnswers, type MyAnswersView } from '@/lib/server/attempts';
import {
  getAttemptList,
  getContestSummary,
  getLeaderboard,
  getSetterView,
  type AttemptListRow,
  type SetterView,
} from '@/lib/server/queries';
import type { RankedRow } from '@/lib/ranking';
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
 * - 응시 시작과 이어 풀기, 내 답안(M6)
 * - 순위표와 `leaderboard-link`, 출제자의 응시 목록과 `leave-count`(M7)
 * - AI 초안 단추(M8) — `app/_components/setter-panel.tsx` 의 `ai-draft`
 *
 * **이 화면에 아직 없는 기능은 없다** 〔2026-12-09 갱신, 고치기 전 판은 커밋 `f392ab2`〕.
 * 그 전 머리말은 M8 을 「아직 없는 것」으로 적어 두었는데 `ai-draft` 는 커밋 `2ef4ab5` 에서
 * 이미 들어왔다. 화면 아래의 「아직 만들지 않은 것」 칸도 함께 지웠다 — 응시자에게도
 * 보이는 칸이었다. 〔낡은 머리말을 그대로 두면 다음 검토가 틀린 전제로 읽는다〕
 *
 * 그래도 **동작하지 않는 표지를 미리 뿌리지 않는다**는 규칙은 그대로다 — 채점 프로그램은
 * 표지를 찾으면 그 기능이 있다고 보고 시험한다(공고 3.2절 5번).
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
  /**
   * **「내 대회가 아니다」와 「읽지 못했다」를 가린다** 〔2026-12-08 바로잡음, 검토자 지적〕.
   *
   * 그 전 판은 조회 실패를 `setterView = null` 로 삼켰고, 아래 `canAttempt` 가 그 `null` 을
   * 「내 대회가 아니다」로 읽었다. 그래서 조회가 한 번 실패하면 **자기 대회를 보는 출제자에게
   * 응시 시작 단추가 보였다**(공고 2.1절은 자기 대회 응시를 금지한다. 경로는 그래도 막지만
   * 화면 표시가 규칙과 어긋난다). 모를 때는 단추를 두지 않는 쪽으로 닫는다.
   */
  let setterView: SetterView | null = null;
  let ownership: 'mine' | 'not-mine' | 'unknown' = 'not-mine';
  if (viewer.state === 'ready' || viewer.state === 'no-role') {
    try {
      setterView = await getSetterView(contest.id, viewer.userId);
      ownership = setterView === null ? 'not-mine' : 'mine';
    } catch {
      setterView = null;
      ownership = 'unknown';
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
  const canAttempt = viewer.state === 'ready' && ownership === 'not-mine';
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

  /**
   * 순위표 (공고 2.3절 4번, 2.6.8항) — **누구나 본다.** 로그인을 보지 않는다.
   *
   * DESIGN 7.1절이 「대회 화면에 직접 두고 `/contests/[id]/leaderboard` 와
   * `leaderboard-link` 도 함께 둔다」로 정했다. 공고 2.6.8항은 「순위표가 대회 화면에
   * **없으면** 링크를 둠」이라 하여 **있을 때 링크를 금지하지 않는다**.
   */
  let leaderboard: RankedRow[] = [];
  let leaderboardFailed = false;
  try {
    leaderboard = await getLeaderboard(contest.id);
  } catch {
    leaderboard = [];
    leaderboardFailed = true;
  }

  /**
   * 출제자의 응시 목록 (공고 2.2절 8번, 2.6.6항 `leave-count`).
   *
   * **자기 대회일 때만.** 소유 확인은 조회가 한다 — 남의 대회면 `null` 이다.
   */
  let attemptList: AttemptListRow[] | null = null;
  let attemptListFailed = false;
  if (ownership === 'mine' && (viewer.state === 'ready' || viewer.state === 'no-role')) {
    try {
      attemptList = await getAttemptList(contest.id, viewer.userId);
      // 소유 확인은 조회가 또 한다. `null` 이면 내 대회가 아니라는 뜻이다.
      attemptListFailed = false;
    } catch {
      attemptList = null;
      attemptListFailed = true;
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

      {/* 자기 대회면 목록 칸을 **남긴다.** 읽지 못했으면 그렇게 적는다(표지는 줄과 함께
          생기므로, 읽지 못한 때에 `leave-count` 가 없는 것은 그대로다). */}
      {ownership === 'mine' ? (
        <AttemptList rows={attemptList ?? []} failed={attemptListFailed} />
      ) : null}

      <Leaderboard rows={leaderboard} failed={leaderboardFailed} />

      <p>
        {/* 순위표가 이 화면에 있어도 링크를 함께 둔다(DESIGN 7.1절, 공고 2.6.8항). */}
        <Link href={`/contests/${contest.id}/leaderboard`} data-testid={TESTID.leaderboardLink}>
          순위표
        </Link>
      </p>
    </section>
  );
}

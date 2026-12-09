import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AttemptClock } from '@/app/_components/attempt-clock';
import { currentViewer } from '@/lib/server/auth';
import { getAttemptView, type AttemptView } from '@/lib/server/attempts';
import { getContestSummary } from '@/lib/server/queries';
import { ATTEMPT_LIMIT_SECONDS, serverNow } from '@/lib/server/rules';
import { lateText, resultTextOf, submittedText, RESULT_TEXT } from '@/lib/result-codes';
import { TESTID } from '@/lib/testids';

/**
 * `/contests/[id]/attempt` — 응시 화면 (공고 2.6.6항, DESIGN 9.3절).
 *
 * 지키는 것
 * - **문항 전체를 한 화면에.** 1개씩 나눠 「다음」으로 넘기지 않는다(공고 2.6.6항 12/04 보완).
 * - `answer-choice` 는 그 문항의 `attempt-question` **안에** 4개씩 둔다.
 * - **제한 시간이 지나도 문항·선택지·제출 단추를 없애지 않는다**(공고 2.2절 5번 12/04 보완,
 *   2.6.10항). 채점 프로그램이 약 315초에 이 화면에서 답을 고르고 제출한다.
 * - 화면에 내려가는 것은 **섞인 선택지 글**뿐이다. 정답도, 섞기 전 번호도, `choice_order`
 *   배열도 없다(DESIGN 9.3절). 브라우저가 보내는 것은 화면 위치 1~4 다.
 * - `result` 는 이 화면에 **1개**만 둔다(DESIGN 7.2절).
 */

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ result?: string | string[] }>;

/**
 * 보일 `result` 글을 고른다.
 *
 * 쿼리로 온 코드가 있으면 그것이 먼저다(막힘 따위 **마지막 동작의 결과**). 없을 때만
 * 제출 결과를 DB 값에서 만든다 — 그래서 「제출」·「지각」을 쿼리로 흉내 낼 수 없다.
 */
function resultFor(
  query: { result?: string | string[] },
  attempt: AttemptView | null,
): string | undefined {
  const fromQuery = resultTextOf(query.result);
  if (fromQuery) return fromQuery;

  if (!attempt || attempt.submittedAt === null) return undefined;

  // 지각은 **접수된** 결과다. 첫 낱말이 「지각」이어야 한다(공고 2.2절 5번, 2.6.6항).
  if (attempt.isLate) return lateText(attempt.elapsedSeconds ?? 0);
  return submittedText(attempt.score ?? 0, attempt.questionCount);
}

export default async function AttemptPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ id }, query, viewer] = await Promise.all([params, searchParams, currentViewer()]);

  const now = serverNow();

  let contest;
  let attempt: AttemptView | null = null;
  try {
    contest = await getContestSummary(id, now);
    // 로그인하지 않았으면 응시 조회를 하지 않는다. 소유 확인은 조회가 한다.
    if (contest && viewer.state !== 'anonymous' && viewer.state !== 'error') {
      attempt = await getAttemptView(contest.id, viewer.userId);
    }
  } catch {
    return (
      <section className="stack">
        <h1>응시</h1>
        <p className="result" data-testid={TESTID.result} role="status">
          {RESULT_TEXT.errored}
        </p>
      </section>
    );
  }

  if (!contest) notFound();

  const resultText = resultFor(query, attempt);

  // **조회를 못 한 것은 「응시가 없다」가 아니다** 〔2026-12-09 더함, 고치기 전 판은 커밋
  // `f392ab2`〕. `viewer.state === 'error'` 면 위에서 응시 조회를 건너뛰므로 `attempt` 가
  // `null` 이 되고, 그 전에는 **응시가 있는 사람에게도** 「막힘: 아직 응시를 시작하지
  // 않았습니다」가 보였다 — 규칙이 막은 것이 아니다(공고 2.4절·2.6.6항).
  const viewerUnknown = viewer.state === 'error';

  // 응시가 없다. 없는 응시와 남의 응시를 구별하지 않는다 — 조회가 둘 다 `null` 로 답한다.
  if (!attempt) {
    return (
      <section className="stack">
        <h1>{contest.title}</h1>
        <p className="result" data-testid={TESTID.result} role="status">
          {resultText ?? (viewerUnknown ? RESULT_TEXT.errored : RESULT_TEXT['blocked-no-attempt'])}
        </p>
        <p>
          <Link href={`/contests/${contest.id}`}>대회 화면으로</Link>
        </p>
      </section>
    );
  }

  // 제출한 응시. 양식을 그리지 않는다 — 공고 2.4절은 **숨기는 것도** 막은 것으로 본다.
  // 서버 경로도 두 번째 제출을 거부한다(그쪽이 본래의 방어다).
  if (attempt.submittedAt !== null) {
    return (
      <section className="stack">
        <h1>{contest.title}</h1>
        <p className="result" data-testid={TESTID.result} role="status">
          {resultText}
        </p>
        <section className="card">
          <h2>이미 제출했습니다</h2>
          <p className="muted">
            제출한 답안은 고칠 수 없습니다(공고 2.2절 4번). 걸린 시간{' '}
            {attempt.elapsedSeconds ?? 0}초.
          </p>
          <p>
            <Link href={`/contests/${contest.id}`}>대회 화면으로</Link>
          </p>
        </section>
      </section>
    );
  }

  return (
    <section className="stack">
      <h1>{contest.title}</h1>

      {resultText ? (
        <p className="result" data-testid={TESTID.result} role="status">
          {resultText}
        </p>
      ) : null}

      <AttemptClock
        attemptId={attempt.attemptId}
        startedAtIso={attempt.startedAt.toISOString()}
        serverNowIso={now.toISOString()}
        limitSeconds={ATTEMPT_LIMIT_SECONDS}
        initialLeaveCount={attempt.leaveCount}
      />

      <form method="post" action={`/api/attempts/${attempt.attemptId}/submit`} className="stack">
        <ol className="questions">
          {attempt.questions.map((question) => (
            <li key={question.displayIndex} className="card" data-testid={TESTID.attemptQuestion}>
              <p className="question-body">
                {question.displayIndex}. {question.body}
              </p>
              <ul className="choices">
                {question.choices.map((choice, position) => (
                  <li key={position}>
                    {/* 표지는 **고르는 요소**에 붙인다. 글자를 눌러도 그 선택지가 골라진다. */}
                    <label data-testid={TESTID.answerChoice}>
                      <input
                        type="radio"
                        name={`answer_${question.displayIndex}`}
                        value={position + 1}
                      />{' '}
                      {choice}
                    </label>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>

        <p>
          <button data-testid={TESTID.submitAnswers} type="submit">
            제출
          </button>
        </p>
      </form>

      <p className="muted">
        답은 제출할 때만 서버로 갑니다. 새로 고치면 고른 답은 비지만 문항과 선택지 순서는
        그대로입니다(공고 2.2절 4번·7번).
      </p>
    </section>
  );
}

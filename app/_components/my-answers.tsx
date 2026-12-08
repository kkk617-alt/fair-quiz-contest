import type { MyAnswersView } from '@/lib/server/attempts';
import { formatSeoul } from '@/lib/server/rules';
import { TESTID } from '@/lib/testids';

/**
 * 내 답안과 점수 (공고 2.3절 2번, 2.6.7항, DESIGN 10.3절).
 *
 * 대회 화면과 `/attempts/[id]` 가 **같은 것**을 쓴다. DESIGN 7.1절이 「대회 화면의
 * `my-answers` 와 `/attempts/[id]` 를 함께 둔다」로 정했기 때문이다.
 *
 * 공고 2.6.7항이 **`my-answer-row` 안**에 두지 말라고 적은 것:
 *   「정답이나 맞고 틀림에 관한 글 — 예: 「정답」, 「오답」, 「맞음」, 「틀림」 같은 낱말이나
 *    ✓ 표시」(정답 공개 시각 **전**에)
 *
 * 그래서 두 가지를 지킨다.
 * - **공개 전에는 그런 글을 한 글자도 만들지 않는다.** 조회 자체가 정답과 정오를 돌려주지
 *   않으므로(`lib/server/attempts.ts`), 화면에 쓸 값이 애초에 없다.
 * - **문항 본문을 `my-answer-row` 밖에 둔다** 〔클로드 판단 2026-12-08〕. 공고는 행 안에
 *   `my-choice` 와 (공개 뒤) `correct-choice` 만 요구하고 본문을 요구하지 않는다. 출제자가
 *   쓴 본문에 「정답」이 들어 있으면(예: 「다음 중 정답은?」) 행 안에 그 낱말이 생기는데,
 *   그것은 우리가 만든 글이 아니어도 **행 안의 글**이다. 본문을 밖에 두면 그 위험이 없다.
 *   선택지 글은 행 안에 있어야 하므로(2.6.7항) 그쪽은 어쩔 수 없다.
 */

const NOT_CHOSEN = '고르지 않음';

export function MyAnswers({ view }: { view: MyAnswersView }) {
  return (
    <section className="card" data-testid={TESTID.myAnswers}>
      <h2>내 답안</h2>

      <p>
        점수{' '}
        {/* 숫자만 둔다. 「n문항 중」 같은 설명은 이 요소 **밖**에 쓴다. */}
        <strong data-testid={TESTID.myScore}>{view.score}</strong> / {view.questionCount}문항
      </p>
      <p className="muted">
        걸린 시간 {view.elapsedSeconds}초 · 제출 {formatSeoul(view.submittedAt)}
        {view.isLate ? ' · 제한 시간 300초를 넘겨 0점으로 기록되었습니다' : ''}
      </p>
      <p className="muted">
        {view.revealed
          ? '정답이 공개되었습니다.'
          : `정답은 ${formatSeoul(view.revealAt)}부터 보입니다.`}
      </p>

      <ol className="answers">
        {view.rows.map((row) => (
          <li key={row.displayIndex}>
            {/* 본문은 행 **밖**에 둔다. 위 머리말의 까닭을 볼 것. */}
            <p className="question-body">
              {row.displayIndex}. {row.body}
            </p>

            <div className="answer-row" data-testid={TESTID.myAnswerRow}>
              <span className="muted">내가 고른 것</span>{' '}
              <span data-testid={TESTID.myChoice}>{row.myChoice ?? NOT_CHOSEN}</span>
              {row.myPosition === null ? null : (
                <span className="muted"> (화면 {row.myPosition}번째)</span>
              )}

              {/* **공개 시각 뒤에만 요소 자체가 생긴다.** 공개 전에 숨기는 방식이 아니다
                  (공고 2.6.7항, DESIGN 10.3절). */}
              {row.correctChoice === null ? null : (
                <>
                  {' · '}
                  <span className="muted">정답</span>{' '}
                  <span data-testid={TESTID.correctChoice}>{row.correctChoice}</span>
                  {row.correct === null ? null : (
                    <span className="muted"> · {row.correct ? '맞음' : '틀림'}</span>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

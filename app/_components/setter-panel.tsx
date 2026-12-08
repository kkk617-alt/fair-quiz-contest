import type { QuestionCard, SetterView } from '@/lib/server/queries';
import { CHOICE_COUNT } from '@/lib/server/rules';
import { TESTID } from '@/lib/testids';

/**
 * 자기 대회를 보는 출제자에게만 보이는 칸 (공고 2.6.4항·2.6.5항, DESIGN 7.2절).
 *
 * 공고 2.6.1항이 **자료 칸·문항 넣기 칸·승인 단추를 대회 화면에 두게** 못 박았다. 그래서
 * 따로 화면을 만들지 않고 `/contests/[id]` 안에 둔다.
 *
 * 세 가지를 지킨다.
 * - **양식은 저장한 뒤에도 그대로 있다**(PRD FR-4.10). 서버가 303 으로 이 화면에 되돌리면
 *   빈 양식이 다시 그려지므로, 같은 양식으로 다음 문항을 이어서 넣을 수 있다.
 * - **초안 카드 안에 본문이 글자로 보이고**, 그 카드 안에 그 초안의 `question-approve` 가
 *   하나 있다(공고 2.6.10항 2026-12-04 보완). 입력 칸의 값으로만 두면 채점 프로그램이
 *   본문을 찾지 못한다.
 * - **이미 승인한 문항에는 `question-approve` 를 두지 않는다**(공고 2.6.5항).
 *
 * 시작 시각이 지나면 양식과 승인 단추를 **그리지 않는다**. 서버 경로도 같은 것을 따로
 * 확인한다 — 화면에서 가리는 것만으로는 막은 것이 아니다(DESIGN 5.6.3절).
 */

function QuestionBody({ question }: { question: QuestionCard }) {
  return (
    <>
      {/* 본문은 입력 칸이 아니라 글로 보인다. 공고 2.6.10항 2026-12-04 보완. */}
      <p className="question-body">{question.body}</p>
      <ol className="choices">
        {question.choices.map((choice, index) => (
          <li key={`${question.id}-${index}`}>{choice}</li>
        ))}
      </ol>
      <dl className="pairs">
        <dt>판단 기준</dt>
        <dd>{question.criterion || '(없음)'}</dd>
        <dt>근거 문장</dt>
        <dd>{question.evidence || '(없음)'}</dd>
        <dt>근거 출처</dt>
        <dd>{question.evidenceSource || '(없음)'}</dd>
        <dt>만든 방식</dt>
        <dd>{question.origin === 'ai' ? 'AI 초안' : '손 입력'}</dd>
      </dl>
      {/* 정답 번호는 카드에 보이지 않는다. 정답 관련 값은 정답 공개 시각 전에 브라우저로
          내려보내지 않기로 정했다(CLAUDE.md 4절, DESIGN 5.3절). 공고 2.6.4항·2.6.5항은
          카드에 정답을 보이라고 요구하지 않는다. → lib/server/queries.ts 의 QuestionCard */}
    </>
  );
}

export function SetterPanel({
  contestId,
  view,
  editable,
}: {
  contestId: string;
  view: SetterView;
  /** 시작 시각 전인가. 아니면 양식과 승인 단추를 그리지 않는다(공고 2.2절 3번). */
  editable: boolean;
}) {
  const drafts = view.questions.filter((question) => !question.approved);
  const approved = view.questions.filter((question) => question.approved);

  return (
    <>
      <section className="card stack">
        <h2>내 대회 — 출제자 칸</h2>
        <p className="muted">
          승인된 문항 {approved.length}개 · 초안 {drafts.length}개. 응시를 시작할 수 있는 것은
          승인 문항이 5개 이상 20개 이하일 때입니다.
        </p>
        {editable ? null : (
          <p className="muted">
            시작 시각이 지났습니다. 문항을 더하거나 승인할 수 없습니다.
          </p>
        )}
      </section>

      {editable ? (
        <section className="card stack">
          <h2>자료</h2>
          <form method="post" action={`/api/contests/${contestId}/source`} className="stack">
            <label>
              대회 자료 (문항의 근거 문장은 이 안에 그대로 있어야 승인됩니다)
              <textarea
                data-testid={TESTID.sourceText}
                name="source_text"
                rows={8}
                defaultValue={view.sourceText}
              />
            </label>
            <button data-testid={TESTID.sourceSave} type="submit">
              자료 저장
            </button>
          </form>

          {/* AI 초안 단추는 **자료 양식과 다른 form** 이다 — form 은 겹칠 수 없다.
              자료는 이 단추가 보내지 않고, 서버가 저장된 `source_text` 를 읽는다
              (DESIGN 12.1절 흐름). 그래서 저장하지 않은 글로는 초안을 만들지 않는다. */}
          <form method="post" action={`/api/contests/${contestId}/ai-draft`} className="stack">
            <button data-testid={TESTID.aiDraft} type="submit">
              AI 초안 만들기
            </button>
          </form>
          <p className="muted">
            저장한 자료로 초안을 만듭니다. 실패하면 그 까닭이 위 결과에 보입니다 — 그때도
            아래 「문항 넣기」 칸으로 직접 넣을 수 있습니다.
          </p>
        </section>
      ) : null}

      {editable ? (
        <section className="card stack">
          <h2>문항 넣기</h2>
          <form method="post" action={`/api/contests/${contestId}/questions`} className="stack">
            <label>
              본문
              <textarea data-testid={TESTID.questionBody} name="body" rows={3} required />
            </label>

            {[TESTID.questionChoice1, TESTID.questionChoice2, TESTID.questionChoice3, TESTID.questionChoice4].map(
              (testid, index) => (
                <label key={testid}>
                  {`선택지 ${index + 1}`}
                  <input data-testid={testid} type="text" name={`choice_${index + 1}`} required />
                </label>
              ),
            )}

            <label>
              정답 번호 (1~{CHOICE_COUNT})
              <input
                data-testid={TESTID.questionCorrect}
                type="number"
                name="correct_choice"
                min={1}
                max={CHOICE_COUNT}
                step={1}
                defaultValue={1}
                required
              />
            </label>

            <label>
              판단 기준 (최상급 표현이 들었으면 반드시 채웁니다)
              <input data-testid={TESTID.questionCriterion} type="text" name="criterion" />
            </label>

            <label>
              근거 문장 (위 자료 안에 그대로 있어야 합니다)
              <textarea data-testid={TESTID.questionEvidence} name="evidence" rows={2} />
            </label>

            <label>
              근거 출처
              <input
                data-testid={TESTID.questionEvidenceSource}
                type="text"
                name="evidence_source"
              />
            </label>

            <button data-testid={TESTID.questionSave} type="submit">
              문항 저장
            </button>
          </form>
          <p className="muted">
            저장하면 초안이 됩니다. 아래 초안 카드에서 승인해야 응시에 쓰입니다.
          </p>
        </section>
      ) : null}

      <section className="stack">
        <h2>초안</h2>
        {drafts.length === 0 ? (
          <p className="muted">초안이 없습니다.</p>
        ) : (
          drafts.map((question) => (
            <section className="card stack" key={question.id}>
              <QuestionBody question={question} />
              {/* 초안 카드마다 승인 단추 1개. 같은 카드 안에 다른 초안의 본문은 없다. */}
              {editable ? (
                <form method="post" action={`/api/questions/${question.id}/approve`}>
                  <button data-testid={TESTID.questionApprove} type="submit">
                    문항 승인
                  </button>
                </form>
              ) : null}
            </section>
          ))
        )}
      </section>

      <section className="stack">
        <h2>승인된 문항</h2>
        {approved.length === 0 ? (
          <p className="muted">승인된 문항이 없습니다.</p>
        ) : (
          approved.map((question) => (
            // 이미 승인한 문항에는 승인 단추를 두지 않는다(공고 2.6.5항).
            <section className="card stack" key={question.id}>
              <QuestionBody question={question} />
            </section>
          ))
        )}
      </section>
    </>
  );
}

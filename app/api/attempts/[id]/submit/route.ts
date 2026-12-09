import { NextResponse, type NextRequest } from 'next/server';

import { getAttemptRecord, type AttemptRecord } from '@/lib/server/attempts';
import { formText } from '@/lib/server/form';
import { BLOCKED, codeOf, ERRORED, requireProfile, statusOf } from '@/lib/server/guards';
import { originalChoice } from '@/lib/server/shuffle';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/attempts/[id]/submit` — 제출과 채점 (공고 2.2절 4번·5번·6번, DESIGN 10.1절).
 *
 * 흐름은 DESIGN 10.1절과 같다.
 *   1. 로그인 + **그 응시가 자기 것인가** (조회에 `player_id` 를 걸어 확인한다)
 *   2. 맞힌 문항 수를 **서버가** 센다 — 화면 위치를 `choice_order` 로 섞기 전 번호로
 *      되돌리고, `qz_questions.correct_choice` 와 맞춰 본다 (공고 2.2절 6번)
 *   3. DB 함수 `qz_submit_attempt` 를 **한 번** 부른다. 답안 INSERT 와 제출 UPDATE 가
 *      그 안에서 한 트랜잭션으로 돌아, 한쪽만 남는 상태가 생기지 않는다
 *   4. `is_late` 로 보일 글을 고른다 — 「제출」 / 「지각」 / 「막힘」 (공고 2.6.6항)
 *
 * 지키는 것
 * - **점수와 제출 시각을 브라우저가 정하지 않는다.** 보내는 것은 화면 위치뿐이고,
 *   지각 판정은 DB 안의 `now() - started_at` 이다(공고 2.2절 5번).
 * - **종료 시각은 보지 않는다.** 제한 시간 안이면 종료 시각이 지났어도 정상 제출이다
 *   (공고 2.2절 5번, DESIGN 10.1절).
 * - 제한 시간이 지난 제출도 **접수한다.** 막지 않고 0점으로 기록한다(공고 2.2절 5번).
 * - 오류는 **SQLSTATE 로만** 가른다. 메시지 글자로 가르지 않고, 「막힘」을 넓히지 않는다
 *   (DESIGN 10.1절의 표).
 */

type Params = { params: Promise<{ id: string }> };

/** 응시 화면으로 되돌린다. 제출 결과의 글은 **그 화면이 DB 값에서** 만든다. */
function back(request: NextRequest, contestId: string, code?: ResultCode): NextResponse {
  const query = code ? `?result=${code}` : '';
  const path = `/contests/${encodeURIComponent(contestId)}/attempt${query}`;
  return NextResponse.redirect(new URL(path, request.url), 303);
}

/**
 * 되돌아갈 자리를 모를 때. 남의 응시·없는 응시가 여기 온다.
 *
 * 되돌아가는 주소에 그 응시의 대회 아이디를 실으면 **남의 응시가 어느 대회의 것인지**
 * 알려 주는 셈이 된다. 그래서 주소를 만들지 않고 글로만 답한다(DESIGN 8.2절 공통 규칙).
 */
function refused(status: number): NextResponse {
  return plain(`${BLOCKED}: 제출할 수 있는 응시가 아니다\n`, status);
}

/**
 * **규칙이 막은 것이 아닌** 실패 〔2026-12-08 더함, 고치기 전 판은 커밋 `2ef4ab5`〕.
 *
 * 그 전에는 환경 변수를 읽지 못한 것과 DB 를 읽지 못한 것까지 `refused()` 가 답해
 * **「막힘」으로 보였다.** 공고 2.4절의 「막힘」은 규칙이 막았다는 뜻이고 2.6.6항이 첫
 * 낱말을 정한 낱말이다(CLAUDE.md 2절, DESIGN 13판 ①과 같은 종류). 그래서 예약된 네
 * 낱말로 시작하지 않는 글을 쓴다. 까닭은 자세히 적지 않는다(DESIGN 14절).
 */
function serverFailed(status: number): NextResponse {
  return plain(`${ERRORED} — 잠시 뒤 다시 시도해 주세요\n`, status);
}

function plain(body: string, status: number): NextResponse {
  return new NextResponse(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

type Answer = { questionId: string; choice: number };

/**
 * 받은 양식을 **섞기 전** 번호의 답으로 바꾼다.
 *
 * - 고르지 않은 문항은 **답을 넣지 않는다.** 그 문항은 틀린 것으로 세어진다(DESIGN 10.1절 2번).
 * - 값이 있는데 `1~4` 가 아니면 `null` — 잘못된 입력이므로 **고르지 않은 것으로 여기지
 *   않고** 요청 전체를 막는다.
 */
function readAnswers(form: FormData, attempt: AttemptRecord): Answer[] | null {
  const answers: Answer[] = [];

  for (const [index, questionId] of attempt.questionOrder.entries()) {
    // 양식의 이름은 **화면 순서**다. 문항 아이디를 양식에 싣지 않으므로, 브라우저가
    // 다른 대회의 문항을 끼워 넣을 길이 없다.
    const raw = formText(form, `answer_${index + 1}`);
    if (raw === null) return null; // 글이 아닌 값(파일 등)
    const value = raw.trim();
    if (value === '') continue; // 고르지 않았다 → 틀린 것으로 세어진다

    if (!/^[1-4]$/.test(value)) return null;
    const choice = originalChoice(attempt.choiceOrder[index], Number(value));
    if (choice === null) return null;

    answers.push({ questionId, choice });
  }

  return answers;
}

export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  let userId: string;
  let db: Awaited<ReturnType<typeof requireProfile>>['db'];
  try {
    ({ userId, db } = await requireProfile());
  } catch (cause) {
    // 로그인하지 않았으면 「막힘」, 환경 변수·DB 를 읽지 못했으면 **「막힘」이 아니다.**
    // `requireProfile` 은 두 경우를 코드로 가려 던진다(`blocked-login` / `errored`).
    if (codeOf(cause, 'errored') === 'errored') return serverFailed(statusOf(cause));
    return refused(401);
  }

  let attempt: AttemptRecord | null;
  try {
    attempt = await getAttemptRecord(id, userId);
  } catch {
    // 읽지 못한 것은 규칙이 막은 것이 아니다.
    return serverFailed(500);
  }
  if (!attempt) return refused(403);

  // 서버 검사 — 이미 제출한 응시는 여기서 막는다 (DESIGN 9.1절 「T6 + 서버 검사」).
  // DB 함수의 ②가 같은 것을 다시 보므로 겹이 둘이다. 동시 제출 2건은 함수 안의 잠금이 가른다.
  if (attempt.submittedAt !== null) {
    return back(request, attempt.contestId, 'blocked-already-submitted');
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back(request, attempt.contestId, 'blocked-answer-input');
  }

  const answers = readAnswers(form, attempt);
  if (!answers) return back(request, attempt.contestId, 'blocked-answer-input');

  // ② 맞힌 문항 수를 센다. **정답은 이 한 군데에서만 읽고 브라우저로 나가지 않는다.**
  let rawScore = 0;
  if (answers.length > 0) {
    const { data, error } = await db
      .from('qz_questions')
      .select('id, correct_choice')
      .in(
        'id',
        answers.map((answer) => answer.questionId),
      );

    if (error) return back(request, attempt.contestId, 'errored');

    const correctById = new Map<string, number>();
    for (const raw of data ?? []) {
      const row = raw as { id: string; correct_choice: number };
      correctById.set(row.id, row.correct_choice);
    }

    for (const answer of answers) {
      if (correctById.get(answer.questionId) === answer.choice) rawScore += 1;
    }
  }

  // ③ 한 번의 호출 = 한 트랜잭션 (DESIGN 10.1절).
  const { error: rpcError } = await db.rpc('qz_submit_attempt', {
    p_attempt_id: attempt.id,
    p_question_ids: answers.map((answer) => answer.questionId),
    p_choices: answers.map((answer) => answer.choice),
    p_raw_score: rawScore,
  });

  if (rpcError) {
    // **SQLSTATE 로만 가른다.** `QZ001` 만 「막힘」이고, 나머지는 서버 사정으로 답한다.
    // 중복 키(23505)와 트리거의 `P0001` 을 「막힘」으로 바꾸지 않는다(DESIGN 10.1절의 표).
    const code: ResultCode = rpcError.code === 'QZ001' ? 'blocked-already-submitted' : 'errored';
    return back(request, attempt.contestId, code);
  }

  // ④ 결과 글은 화면이 DB 값(`is_late`·`score`)에서 만든다. 쿼리에 싣지 않는다 —
  //    「제출」·「지각」을 쿼리로 흉내 낼 수 없게 하기 위해서다(lib/result-codes.ts).
  return back(request, attempt.contestId);
}

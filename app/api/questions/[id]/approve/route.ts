import { NextResponse, type NextRequest } from 'next/server';

import { checkApproval, type ApprovalFailure } from '@/lib/server/approval';
import { dbErrorCode } from '@/lib/server/db-errors';
import {
  codeOf,
  requireEditableQuestion,
  returnToOf,
  statusOf,
  toResultText,
} from '@/lib/server/guards';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/questions/[id]/approve` — 문항 승인 (공고 2.2절 2번·3번, 2.5절 3번, 2.6.5항).
 *
 * **화면을 거치지 않는 요청이 핵심 허점이다**(PLAN M5 완료 조건 ③). 그래서 화면에서
 * 단추를 가리는 것과 별개로, 이 경로가 혼자서 모든 것을 다시 본다.
 * ① 로그인 ② 그 문항이 속한 대회의 출제자 본인 ③ 시작 시각 전 ④ 이미 승인된 문항이 아님
 * ⑤ 승인 4조건. ①②③은 `requireEditableQuestion` 이, ⑤는 `lib/server/approval.ts` 가 한다.
 *
 * 같은 판정이 DB 트리거 T5 에도 있다. 둘 가운데 하나가 빠져도 승인되지 않는다.
 */

type Params = { params: Promise<{ id: string }> };

/** 승인 조건 4가지와 `result` 코드의 짝. 트리거 T5 의 네 가지와 하나씩 맞는다. */
const FAILURE_CODE: Record<ApprovalFailure, ResultCode> = {
  criterion: 'blocked-approve-criterion',
  'evidence-empty': 'blocked-approve-evidence-empty',
  'evidence-missing': 'blocked-approve-evidence-missing',
  'evidence-source': 'blocked-approve-evidence-source',
  choices: 'blocked-approve-choices',
};

function toContest(request: NextRequest, contestId: string, code: ResultCode): NextResponse {
  const path = `/contests/${encodeURIComponent(contestId)}?result=${code}`;
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  try {
    const question = await requireEditableQuestion(id);

    // ④ 이미 승인된 문항은 거부한다(DESIGN 8.2절). 화면에도 그 문항의 단추를 두지 않는다.
    if (question.approved) {
      return toContest(request, question.contestId, 'blocked-already-approved');
    }

    // ⑤ 승인 4조건. 자료는 가드가 그 대회에서 읽어 온 것이다.
    const failure = checkApproval({
      body: question.body,
      choices: question.choices,
      criterion: question.criterion,
      evidence: question.evidence,
      evidenceSource: question.evidenceSource,
      sourceText: question.sourceText,
    });

    if (failure) {
      return toContest(request, question.contestId, FAILURE_CODE[failure]);
    }

    // ⑥ 수행. `approved = false` 인 행만 고른다 — 같은 요청이 두 번 와도 한 번만 바뀐다.
    //    바뀐 행을 **돌려받아 센다.** 0행이면 아무 일도 일어나지 않았다는 뜻이고, 그것을
    //    성공으로 적으면 안 된다 — 같은 요청이 동시에 두 번 오는 경우가 그렇다.
    const { data: updated, error } = await question.db
      .from('qz_questions')
      .update({ approved: true })
      .eq('id', question.questionId)
      .eq('approved', false)
      .select('id');

    if (error) {
      // 트리거가 막았을 수 있다. 트리거가 글 앞에 적어 둔 번호로 원인을 가린다 —
      // 뭉쳐서 한 조건으로 적으면 증거 화면이 틀린 원인을 가리킨다(공고 3.3절 5번).
      return toContest(request, question.contestId, dbErrorCode(error.message));
    }

    if ((updated ?? []).length === 0) {
      return toContest(request, question.contestId, 'blocked-already-approved');
    }

    return toContest(request, question.contestId, 'question-approved');
  } catch (cause) {
    // 자기 대회인데 때가 아니어서 막힌 경우에만 대회 화면으로 되돌린다.
    const returnTo = returnToOf(cause);
    if (returnTo) return toContest(request, returnTo, codeOf(cause, 'blocked-started'));

    // 그 밖(문항이 없거나 남의 것, 비로그인)은 **되돌리지 않고** 그 자리에서 거절한다.
    // 되돌릴 대회 화면을 고르려면 남의 문항이 어느 대회 것인지 알아야 하고, 그것을
    // 주소로 흘리지 않는다. 첫 화면에는 `result` 표지가 없으므로(DESIGN 7.2절) 거기로
    // 보내면 막힌 사실이 아무 데도 보이지 않는다. 그래서 글로 답한다.
    return new NextResponse(toResultText(cause), {
      status: statusOf(cause),
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}

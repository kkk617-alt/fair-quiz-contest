import { NextResponse, type NextRequest } from 'next/server';

import { dbErrorCode } from '@/lib/server/db-errors';
import { codeOf, requireEditableContest } from '@/lib/server/guards';
import { requestDrafts } from '@/lib/server/ai';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/contests/[id]/ai-draft` — 자료로 문항 초안을 만든다
 * (공고 2.5절, 2.6.4항, 3.1.1항 ⑧, DESIGN 12절).
 *
 * 지키는 것
 * - **키는 서버에서만 쓴다.** OpenRouter 호출은 `lib/server/ai.ts` 안에서만 일어나고,
 *   그 파일은 `import 'server-only'` 로 브라우저 번들에 섞이는 것을 빌드에서 막는다
 *   (공고 2.7.1항). 브라우저가 OpenRouter 에 직접 요청하는 경로를 만들지 않는다.
 * - **저장은 손 입력과 똑같이 `approved = false`.** `origin` 만 `'ai'` 로 다르다.
 *   승인 4조건은 승인 경로가 똑같이 본다(공고 2.2절 2번, 2.5절 3번).
 * - **누르는 횟수를 제한하지 않는다.** 공고 2.5절 2번이 「학생이 직접 누르는 횟수에는
 *   제한이 없음」이라고 적는다. DESIGN 12.4절의 「호출 횟수 제한」은 공고와 어긋나므로
 *   두지 않는다 〔2026-12-08 정리, DESIGN 16판〕.
 * - **실패해도 손으로 넣는 칸은 그대로 있다.** 이 경로는 303 으로 대회 화면에 되돌리고,
 *   그 화면의 양식은 AI 성공·실패와 무관하게 늘 그려진다(공고 2.5절 2번, 3.1.1항 ⑧).
 * - 자료는 **저장된 `source_text`** 를 쓴다(DESIGN 12.1절 흐름). 요청 본문으로 온 글을
 *   쓰지 않는다 — 승인 조건 ②가 근거 문장을 찾는 자료와 **같은 글**이어야 한다.
 */

type Params = { params: Promise<{ id: string }> };

function back(request: NextRequest, contestId: string, code: ResultCode): NextResponse {
  const path = `/contests/${encodeURIComponent(contestId)}?result=${code}`;
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  try {
    const { db, contestId, sourceText } = await requireEditableContest(id);

    // 키·모델이 없으면 여기서 **호출하지 않고** 실패 코드가 돌아온다(DESIGN 12.3절).
    const result = await requestDrafts(sourceText);
    if (!result.ok) return back(request, contestId, result.code);

    const { error } = await db.from('qz_questions').insert(
      result.drafts.map((draft) => ({
        contest_id: contestId,
        body: draft.body,
        choices: draft.choices,
        correct_choice: draft.correctChoice,
        // 모델이 무엇을 돌려주든 **승인 여부는 서버가 정한다.** 초안으로만 들어간다.
        approved: false,
        criterion: draft.criterion,
        evidence: draft.evidence,
        evidence_source: draft.evidenceSource,
        origin: 'ai',
      })),
    );

    if (error) {
      // 사용자에게는 AI 초안이 안 된 것이므로 「실패」로 적는다. 다만 DB 가 규칙으로 막은
      // 것이면(트리거 T2·T3 등) 그 까닭을 그대로 보인다.
      const code = dbErrorCode(error.message);
      return back(request, contestId, code === 'errored' ? 'failed-ai-save' : code);
    }

    return back(
      request,
      contestId,
      result.truncated ? 'ai-draft-saved-truncated' : 'ai-draft-saved',
    );
  } catch (cause) {
    // 기본값은 `'errored'` 다 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
    // 모든 가드는 코드를 담은 GuardError 를 던지므로(`lib/server/guards.ts` 의 `blockedAs`),
    // 기본값으로 떨어지는 것은 **GuardError 가 아닌 예외**뿐이다. 그것은 규칙이 막은 것이
    // 아니므로 「막힘」으로 적지 않는다(공고 2.4절·2.6.6항, DESIGN 13판 ①과 같은 종류).
    return back(request, id, codeOf(cause, 'errored'));
  }
}

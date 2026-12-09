import { NextResponse, type NextRequest } from 'next/server';

import { evidenceInSource } from '@/lib/server/approval';
import { formText } from '@/lib/server/form';
import { dbErrorCode } from '@/lib/server/db-errors';
import { codeOf, requireEditableContest } from '@/lib/server/guards';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/contests/[id]/source` — 대회 자료 저장 (공고 2.5절 4번, 2.6.4항).
 *
 * 검사 순서는 DESIGN 8.2절 그대로다. ①②③은 `requireEditableContest` 가 한 번에 한다 —
 * 로그인, **그 대회의 출제자 본인**, **시작 시각 전**.
 *
 * 자료는 **빈 글도 받는다.** 공고가 자료를 비워 두지 말라고 적지 않았다. 자료가 비면
 * 승인 조건 ②가 어차피 모든 문항을 막는다.
 *
 * ### 승인된 문항의 근거를 깨는 자료 변경은 거부한다 〔클로드 판단 2026-12-08〕
 *
 * 공고 2.5절 3번의 조건 ②는 「근거 문장이 그 대회의 자료 안에 그대로 있어야 한다」다.
 * 트리거 T5 는 `approved` 가 `false → true` 가 되는 **그 순간만** 보고, 트리거 T2 는
 * 자료 변경을 **시작 뒤에만** 막는다. 그래서 그 둘 사이에 구멍이 하나 남는다 —
 * 문항을 승인한 뒤 시작 전에 자료를 지워 버리면 **근거가 자료에 없는 승인 문항**이
 * 남고, 그 문항으로 응시가 열린다.
 *
 * 막는 방식으로 **거부**를 골랐다. 승인을 자동으로 취소하는 쪽은 승인 문항 수를
 * 5개 아래로 떨어뜨려 응시 시작을 막을 수 있어(공고 2.2절 3번) 더 위험하다. 거부는
 * 승인 문항을 건드리지 않고, 근거가 그대로 남아 있는 자료 변경은 통과시킨다.
 *
 * 〔제출자가 뒤집을 수 있는 판단이다〕 공고 2.5절 3번을 「승인하는 순간의 조건」으로만
 * 읽으면 이 거부는 공고에 없는 제한이다. 뒤집으려면 이 블록을 지우면 된다.
 */

type Params = { params: Promise<{ id: string }> };

/**
 * 303 으로 대회 화면에 되돌린다.
 *
 * 아이디를 `encodeURIComponent` 로 감싼다. 감싸지 않으면 `..` 가 든 아이디가 주소를
 * 다른 경로로 끌고 갈 수 있다 — 같은 출처 안이라 바깥으로 새지는 않지만, 요청에 실려 온
 * 글이 주소를 정하게 두지 않는다.
 */
function back(request: NextRequest, contestId: string, code: ResultCode): NextResponse {
  const path = `/contests/${encodeURIComponent(contestId)}?result=${code}`;
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  try {
    const { db, contestId } = await requireEditableContest(id);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return back(request, contestId, 'blocked-source-input');
    }

    // 파일로 오면 받지 않는다. 다듬지 않는다 — 자료는 글자 그대로 저장한다.
    const sourceText = formText(form, 'source_text');
    if (sourceText === null) return back(request, contestId, 'blocked-source-input');

    // 이미 승인된 문항의 근거가 새 자료 안에 그대로 남아 있는지 본다(위 설명).
    const { data: approvedRows, error: approvedError } = await db
      .from('qz_questions')
      .select('id, evidence')
      .eq('contest_id', contestId)
      .eq('approved', true);

    if (approvedError) return back(request, contestId, 'errored');

    // 승인할 때와 **같은 함수**로 본다. 판정이 갈리면 두 자리가 다른 말을 하게 된다.
    const breaks = (approvedRows ?? []).some((raw) => {
      const row = raw as { evidence: string | null };
      return !evidenceInSource(row.evidence ?? '', sourceText);
    });

    if (breaks) return back(request, contestId, 'blocked-source-breaks-approved');

    const { error } = await db
      .from('qz_contests')
      .update({ source_text: sourceText })
      .eq('id', contestId);

    if (error) return back(request, contestId, dbErrorCode(error.message));

    return back(request, contestId, 'source-saved');
  } catch (cause) {
    // 소유·때가 어긋났다. 되돌아갈 곳은 요청에 실려 온 아이디 그대로다 — 그 대회가
    // 자기 것인지 아닌지를 **되돌아가는 주소로도** 흘리지 않는다.
    // 기본값은 `'errored'` 다 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
    // 모든 가드는 코드를 담은 GuardError 를 던지므로(`lib/server/guards.ts` 의 `blockedAs`),
    // 기본값으로 떨어지는 것은 **GuardError 가 아닌 예외**뿐이다. 그것은 규칙이 막은 것이
    // 아니므로 「막힘」으로 적지 않는다(공고 2.4절·2.6.6항, DESIGN 13판 ①과 같은 종류).
    return back(request, id, codeOf(cause, 'errored'));
  }
}

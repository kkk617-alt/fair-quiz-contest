import { NextResponse, type NextRequest } from 'next/server';

import { formText } from '@/lib/server/form';
import { dbErrorCode } from '@/lib/server/db-errors';
import { codeOf, requireEditableContest } from '@/lib/server/guards';
import { CHOICE_COUNT } from '@/lib/server/rules';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/contests/[id]/questions` — 문항을 **초안으로** 저장 (공고 2.2절 1번·2번, 2.6.4항).
 *
 * 지키는 것
 * - **저장은 언제나 `approved = false`.** 본문의 `approved` 는 읽지 않는다. 승인은 따로
 *   `POST /api/questions/[id]/approve` 뿐이고, 거기서 4조건을 본다(DESIGN 8.2절).
 * - **4지선다.** 선택지는 정확히 4개, 정답 번호는 1~4 (공고 2.2절 1번).
 *   `correct_choice` 는 **섞기 전** 번호다(공고 2.7.3항).
 * - `origin` 은 `'manual'`. AI 초안만 `'ai'` 이고 그것은 M8 의 경로가 넣는다.
 * - 저장한 뒤 **같은 양식으로 다음 문항을 넣을 수 있다**(PRD FR-4.10). 303 으로 대회
 *   화면에 되돌리면 빈 양식이 다시 그려지므로 따로 할 일이 없다.
 */

type Params = { params: Promise<{ id: string }> };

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
      return back(request, contestId, 'blocked-question-input');
    }

    // 글이 아닌 값(파일 등)은 받지 않는다 — `String(File)` 은 "[object File]" 이 된다.
    const raw = ['body', 'choice_1', 'choice_2', 'choice_3', 'choice_4', 'correct_choice',
      'criterion', 'evidence', 'evidence_source'].map((name) => formText(form, name));
    if (raw.some((value) => value === null)) {
      return back(request, contestId, 'blocked-question-input');
    }
    const text = (name: string): string => formText(form, name) ?? '';

    const body = text('body').trim();

    // 선택지 4칸. 하나라도 비면 받지 않는다 〔클로드 판단〕 — 빈 선택지는 선택지가 아니고,
    // 공고 2.2절 1번이 「4지선다」라고 적는다. 서로 다른지는 승인 때 본다(공고 2.5절 3번).
    const choices: string[] = [];
    for (let n = 1; n <= CHOICE_COUNT; n += 1) {
      choices.push(text(`choice_${n}`).trim());
    }

    // 정답 번호. 숫자가 아니거나 1~4 밖이면 받지 않는다(공고 2.7.3항).
    const correctRaw = text('correct_choice').trim();
    const correctChoice = /^[1-4]$/.test(correctRaw) ? Number(correctRaw) : null;

    if (!body || choices.some((choice) => choice === '') || correctChoice === null) {
      return back(request, contestId, 'blocked-question-input');
    }

    const { error } = await db.from('qz_questions').insert({
      contest_id: contestId,
      body,
      choices,
      correct_choice: correctChoice,
      // 본문에 `approved` 가 와도 읽지 않는다. 저장은 늘 초안이다(공고 2.2절 2번).
      approved: false,
      // **다듬어서 저장한다.** 트리거 T5 의 `btrim` 은 공백만 떼고 서버의 `trim()` 은
      // 탭·줄바꿈까지 뗀다. 저장할 때 서버가 미리 다듬어 두면 두 겹이 같은 값을 본다.
      criterion: text('criterion').trim(),
      evidence: text('evidence').trim(),
      evidence_source: text('evidence_source').trim(),
      origin: 'manual',
    });

    if (error) return back(request, contestId, dbErrorCode(error.message));

    return back(request, contestId, 'question-saved');
  } catch (cause) {
    // 기본값은 `'errored'` 다 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
    // 모든 가드는 코드를 담은 GuardError 를 던지므로(`lib/server/guards.ts` 의 `blockedAs`),
    // 기본값으로 떨어지는 것은 **GuardError 가 아닌 예외**뿐이다. 그것은 규칙이 막은 것이
    // 아니므로 「막힘」으로 적지 않는다(공고 2.4절·2.6.6항, DESIGN 13판 ①과 같은 종류).
    return back(request, id, codeOf(cause, 'errored'));
  }
}

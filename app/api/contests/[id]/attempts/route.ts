import { NextResponse, type NextRequest } from 'next/server';

import { findMyAttempt } from '@/lib/server/attempts';
import { codeOf, requireProfile } from '@/lib/server/guards';
import { isUuid } from '@/lib/server/queries';
import {
  isApprovedCountOk,
  MAX_APPROVED_QUESTIONS,
  serverNow,
} from '@/lib/server/rules';
import { newChoiceOrder, shuffled } from '@/lib/server/shuffle';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/contests/[id]/attempts` — 응시 시작 (공고 2.2절 3번·4번, 2.1절).
 *
 * 검사 순서는 DESIGN 9.2절과 **한 줄씩 같다**.
 *   ① 로그인 ② `qz_profiles` 행이 있음(`role` 값은 보지 않는다) ③ 대회가 있음
 *   ④ 시작 시각 ≤ 지금 ≤ 종료 시각 ⑤ 승인 문항 5~20개 ⑥ 자기가 만든 대회가 아님
 *   ⑦ 자기 응시가 아직 없음 → 있으면 **이어 풀기**로 보낸다
 *
 * 지키는 것
 * - **`role = 'player'` 를 요구하지 않는다.** 공고가 그런 제한을 두지 않는다
 *   (PRD FR-5.2·FR-5.3, CLAUDE.md 1절). 막는 것은 「자기가 만든 대회」 하나뿐이다(공고 2.1절).
 * - **`started_at` 을 보내지 않는다.** 표의 `DEFAULT now()` 가 **서버 시각**을 넣는다
 *   (공고 2.2절 5번). 브라우저가 보낸 시각은 어디에도 쓰지 않는다.
 * - 섞은 순서를 **이 자리에서 한 번만** 만들어 저장한다(공고 2.2절 7번, DESIGN 9.2절 8번).
 * - 동시 요청 2건은 `UNIQUE (contest_id, player_id)` 가 최종 방어다. 중복 키가 오면
 *   **새 행을 만들지 않고** 그 응시를 이어 풀게 한다(DESIGN 9.2절 9번).
 */

type Params = { params: Promise<{ id: string }> };

function back(request: NextRequest, contestId: string, code: ResultCode): NextResponse {
  const path = `/contests/${encodeURIComponent(contestId)}?result=${code}`;
  return NextResponse.redirect(new URL(path, request.url), 303);
}

/** 응시 화면으로. 새 응시든 이어 풀기든 같은 자리다(공고 2.2절 4번). */
function toAttempt(request: NextRequest, contestId: string): NextResponse {
  const path = `/contests/${encodeURIComponent(contestId)}/attempt`;
  return NextResponse.redirect(new URL(path, request.url), 303);
}

type ContestRow = {
  id: string;
  setter_id: string;
  starts_at: string;
  ends_at: string;
};

export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  try {
    // ①② 로그인과 역할의 **존재**. `role` 값은 보지 않는다.
    const { userId, db } = await requireProfile();

    if (!isUuid(id)) return back(request, id, 'blocked-attempt-contest');

    // ③ 대회가 있는가. 대회 정보는 누구나 볼 수 있으므로(공고 2.1절) 소유를 걸지 않는다.
    const { data, error } = await db
      .from('qz_contests')
      .select('id, setter_id, starts_at, ends_at')
      .eq('id', id)
      .maybeSingle();

    if (error) return back(request, id, 'errored');
    if (!data) return back(request, id, 'blocked-attempt-contest');

    const contest = data as ContestRow;
    const now = serverNow();

    // ④ 시작 시각과 종료 시각 사이인가 (공고 2.2절 3번). **서버 시각**으로 본다.
    const startsAt = new Date(contest.starts_at).getTime();
    const endsAt = new Date(contest.ends_at).getTime();
    if (now.getTime() < startsAt || now.getTime() > endsAt) {
      return back(request, contest.id, 'blocked-attempt-closed');
    }

    // ⑤ 승인 문항 수가 5개 이상 20개 이하인가 (공고 2.2절 3번).
    //    아이디를 함께 받아 둔다 — ⑧의 섞기에 그대로 쓴다. 상한보다 한 개 더 받아,
    //    20개를 넘는 경우를 셈으로 가려낸다.
    const { data: approved, error: approvedError } = await db
      .from('qz_questions')
      .select('id')
      .eq('contest_id', contest.id)
      .eq('approved', true)
      .order('id', { ascending: true })
      .limit(MAX_APPROVED_QUESTIONS + 1);

    if (approvedError) return back(request, contest.id, 'errored');

    const questionIds = (approved ?? []).map((row) => (row as { id: string }).id);
    if (!isApprovedCountOk(questionIds.length)) {
      return back(request, contest.id, 'blocked-attempt-questions');
    }

    // ⑥ 자기가 만든 대회에는 응시할 수 없다 (공고 2.1절).
    if (contest.setter_id === userId) {
      return back(request, contest.id, 'blocked-own-contest');
    }

    // ⑦ 자기 응시가 이미 있으면 **새로 만들지 않고** 이어 푼다 (공고 2.2절 4번).
    const mine = await findMyAttempt(contest.id, userId);
    if (mine) return toAttempt(request, contest.id);

    // ⑧ 섞기. 문항 순서와 문항별 선택지 순서를 **이 응시에만** 정한다 (공고 2.2절 7번).
    const questionOrder = shuffled(questionIds);
    const choiceOrder = newChoiceOrder(questionOrder.length);

    // ⑨ 저장. `started_at` 은 보내지 않는다 — DB 의 `now()` 가 서버 시각을 넣는다.
    const { error: insertError } = await db.from('qz_attempts').insert({
      contest_id: contest.id,
      player_id: userId,
      question_order: questionOrder,
      choice_order: choiceOrder,
    });

    if (insertError) {
      // 중복 키(23505) = 같은 사람의 응시가 이미 있다. 동시 요청 2건의 뒤쪽이 여기 온다.
      // **새 행을 만들지 않고** 그 응시를 이어 풀게 한다(DESIGN 9.2절 9번).
      if (insertError.code === '23505') return toAttempt(request, contest.id);
      return back(request, contest.id, 'errored');
    }

    return toAttempt(request, contest.id);
  } catch (cause) {
    // 기본값은 `'errored'` 다 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
    // 모든 가드는 코드를 담은 GuardError 를 던지므로(`lib/server/guards.ts` 의 `blockedAs`),
    // 기본값으로 떨어지는 것은 **GuardError 가 아닌 예외**뿐이다. 그것은 규칙이 막은 것이
    // 아니므로 「막힘」으로 적지 않는다(공고 2.4절·2.6.6항, DESIGN 13판 ①과 같은 종류).
    return back(request, id, codeOf(cause, 'errored'));
  }
}

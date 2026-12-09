import { NextResponse, type NextRequest } from 'next/server';

import { formText } from '@/lib/server/form';
import { dbErrorCode } from '@/lib/server/db-errors';
import { codeOf, requireRole } from '@/lib/server/guards';
import {
  isContestLengthOk,
  isFutureStart,
  parseKoreanDateTime,
} from '@/lib/server/rules';
import type { ResultCode } from '@/lib/result-codes';

/**
 * `POST /api/contests` — 대회 개최 (공고 2.2절 1번·3번, 3.1.1항 ①, DESIGN 8.2절).
 *
 * 검사 순서는 DESIGN 8.2절 그대로다 — ① 주체 ② 역할 ③ 때 ④ 규칙 ⑤ 수행.
 *
 * 지키는 것
 * - `setter_id` 는 **쿠키에서 확인한 `user_id` 로 정한다.** 본문에 `setter_id` 가 와도
 *   읽지 않는다(DESIGN 8.2절 공통 규칙).
 * - 시각 칸은 **한국 시각**으로 읽는다(공고 2.6.10항). `lib/server/rules.ts` 가 한다.
 * - `starts_at > now()` 가 아니면 거부한다. **버퍼도 보정도 없다**(DESIGN 11.1 A안).
 *   트리거 T1 이 DB 에서 한 번 더 막는다 — 서버 코드와 DB 두 겹이다.
 * - 거부는 `result` 에 「막힘」으로 시작하는 글을 보인다(공고 2.4절 ③).
 */

function back(request: NextRequest, code: ResultCode): NextResponse {
  return NextResponse.redirect(new URL(`/contests/new?result=${code}`, request.url), 303);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // ①② 주체와 역할. 출제자가 아니면 여기서 끝난다.
  try {
    const { userId, db } = await requireRole('setter');

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return back(request, 'blocked-input');
    }

    // 글이 아닌 값(파일 등)은 받지 않는다 — `String(File)` 은 "[object File]" 이 된다.
    const titleRaw = formText(form, 'title');
    const startsRaw = formText(form, 'starts_at');
    const endsRaw = formText(form, 'ends_at');
    if (titleRaw === null || startsRaw === null || endsRaw === null) {
      return back(request, 'blocked-input');
    }

    const title = titleRaw.trim();
    const starts = parseKoreanDateTime(startsRaw);
    const ends = parseKoreanDateTime(endsRaw);

    if (!title || !starts || !ends) return back(request, 'blocked-input');

    // ③ 때. 서버 시각으로 본다. 브라우저가 보낸 시각은 판정에 쓰지 않는다.
    if (!isFutureStart(starts, new Date())) return back(request, 'blocked-past-start');

    // ④ 규칙. 6분 이상 24시간 이하.
    if (!isContestLengthOk(starts, ends)) return back(request, 'blocked-length');

    // ⑤ 수행. setter_id 는 쿠키에서 온 값이다.
    const { data, error } = await db
      .from('qz_contests')
      .insert({
        setter_id: userId,
        title,
        starts_at: starts.toISOString(),
        ends_at: ends.toISOString(),
      })
      .select('id')
      .single();

    if (error || !data) {
      // **트리거가 막은 것과 서버 사정을 가른다** 〔2026-12-09 바로잡음, 고치기 전 판은
      // 커밋 `f392ab2`〕. 그 전에는 **모든** INSERT 실패를 `blocked-past-start` 로 적어,
      // DB 를 읽지 못한 것·권한 사고·길이 CHECK 위반까지 「막힘: 시작 시각은 지금 이후여야
      // 합니다」로 보였다 — 규칙이 막은 것이 아닌데 「막힘」이고, 더해 **원인도 틀리게**
      // 가리킨다(공고 2.4절·2.6.6항·3.3절 5번). 아래 `catch` 를 `'errored'` 로 고치면서
      // 같은 파일의 이 가지를 남겼던 것이고, 다른 경로는 이미 `dbErrorCode` 를 쓴다.
      //
      // `data` 가 없으면서 `error` 도 없는 경우는 글이 없으니 `'errored'` 다.
      return back(request, error ? dbErrorCode(error.message) : 'errored');
    }

    return NextResponse.redirect(
      new URL(`/contests/${data.id}?result=contest-created`, request.url),
      303,
    );
  } catch (cause) {
    // 로그인하지 않았거나 역할이 맞지 않다 → 가드가 담아 온 코드(`blocked-login`·
    // `blocked-role`)를 그대로 쓴다. 둘 다 「막힘」이므로 없는 것과 권한 없는 것을
    // 구별해 답하는 것이 아니다.
    //
    // **기본값은 `'errored'`** 다 〔2026-12-08 바로잡음, 고치기 전 판은 커밋 `2ef4ab5`〕.
    // 그 전에는 `catch {}` 가 **모든** 예외를 「막힘: 출제자만 대회를 열 수 있습니다」로
    // 적어, 환경 변수가 없거나 DB 를 읽지 못한 것도 **규칙이 막은 것처럼** 보였다
    // (공고 2.4절·2.6.6항, DESIGN 13판 ①과 같은 종류).
    return back(request, codeOf(cause, 'errored'));
  }
}

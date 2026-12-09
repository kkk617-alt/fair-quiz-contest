import { NextResponse, type NextRequest } from 'next/server';

import { requireProfile, statusOf } from '@/lib/server/guards';
import { isUuid } from '@/lib/server/queries';

/**
 * `POST /api/attempts/[id]/leave` — 화면 이탈을 **1 늘린다** (공고 2.2절 8번).
 *
 * 지키는 것
 * - **본문에 숫자가 없다.** 몇 번인지는 브라우저가 정하지 않는다. 서버가 `+1` 만 한다.
 *   그래서 응시자가 횟수를 줄이거나 0으로 되돌릴 수 없다(공고 2.3절 5번의 취지).
 *   트리거 T7 이 `OLD` 이거나 `OLD + 1` 외의 값을 DB 에서 거부한다.
 * - **제출한 뒤에는 세지 않는다.** 갱신 조건에 `submitted_at IS NULL` 을 건다.
 * - **막지 않고 기록만 한다**(공고 2.2절 8번). 점수에 영향이 없다.
 * - 조건부 갱신 한 문장이다 — 읽은 값이 낡아 다른 요청의 `+1` 을 덮어쓰지 않게
 *   `leave_count` 를 함께 걸어 비교한다. 어긋나면 그 한 번을 버린다(횟수는 안내값이고,
 *   **줄어드는 쪽으로는 결코 틀리지 않는다**).
 */

type Params = { params: Promise<{ id: string }> };

function json(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store, max-age=0' },
  });
}

export async function POST(_request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  try {
    const { userId, db } = await requireProfile();

    if (!isUuid(id)) return json({ error: 'not-available' }, 404);

    // 지금 값을 읽는다. 소유 확인을 조회가 한다 — 남의 응시는 `null` 이다.
    const { data, error } = await db
      .from('qz_attempts')
      .select('id, leave_count, submitted_at')
      .eq('id', id)
      .eq('player_id', userId)
      .maybeSingle();

    if (error) return json({ error: 'not-available' }, 500);
    if (!data) return json({ error: 'not-available' }, 404);

    const row = data as { id: string; leave_count: number; submitted_at: string | null };

    // 제출한 응시는 세지 않는다. 막힌 것이 아니라 셀 일이 없는 것이므로 성공으로 답한다.
    if (row.submitted_at !== null) {
      return json({ leave_count: row.leave_count, counted: false }, 200);
    }

    // **상한을 두지 않는다** 〔제출자 결정 2026-12-08〕. 공고 2.2절 8번은 세어 두라고만 하고
    // 상한을 적지 않았다. 세는 쪽으로만 틀릴 수 있고, 그 값은 그 응시자 자신의 응시에만
    // 보이므로 다른 사람의 채점에 끼치는 영향이 없다.
    const next = row.leave_count + 1;
    const { data: updated, error: updateError } = await db
      .from('qz_attempts')
      .update({ leave_count: next })
      .eq('id', row.id)
      .eq('player_id', userId)
      .eq('leave_count', row.leave_count)
      .is('submitted_at', null)
      .select('leave_count')
      .maybeSingle();

    if (updateError) return json({ error: 'not-available' }, 500);

    // 0행 = 그 사이에 다른 요청이 `+1` 했거나 제출됐다. 이 한 번을 버린다.
    if (!updated) return json({ leave_count: row.leave_count, counted: false }, 200);

    return json({ leave_count: (updated as { leave_count: number }).leave_count, counted: true }, 200);
  } catch (cause) {
    // **서버 사정을 401(권한 없음)로 답하지 않는다** 〔2026-12-09 더함, 고치기 전 판은
    // 커밋 `f392ab2`〕. 그 전에는 포괄 `catch` 가 `requireProfile()` 의 `errored`(500)와
    // DB 오류까지 401 로 적어, 무엇이 막았는지 가릴 수 없었다. 본문 글은 **하나로 둔다** —
    // 없는 응시와 남의 응시를 구별해 알려 주지 않기 위한 것이고 그것은 그대로다.
    return json({ error: 'not-available' }, statusOf(cause));
  }
}

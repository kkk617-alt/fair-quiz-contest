import { NextResponse, type NextRequest } from 'next/server';

import { getAttemptRecord } from '@/lib/server/attempts';
import { requireProfile, statusOf } from '@/lib/server/guards';
import { ATTEMPT_LIMIT_SECONDS, elapsedSeconds, serverNow } from '@/lib/server/rules';

/**
 * `GET /api/attempts/[id]/clock` — 남은 시간의 기준이 되는 **서버 시각** (공고 2.2절 5번).
 *
 * 왜 따로 두는가: 응시 화면이 처음 받은 서버 시각과 자기 시계의 차이로 남은 시간을
 * 그리는데, 화면을 오래 열어 두면 그 차이가 벌어진다. 이 경로로 **다시 맞춘다**
 * (DESIGN 9.4절).
 *
 * 내려보내는 것은 시각과 경과 초뿐이다. 문항도, 정답도, 섞은 순서도 없다.
 * 판정은 이 응답으로 하지 않는다 — **제출 때 서버가 다시** `now() - started_at` 을 재므로,
 * 브라우저가 이 값을 고쳐도 지각 판정은 달라지지 않는다.
 */

type Params = { params: Promise<{ id: string }> };

function json(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    // 응시마다 다른 값이고 시각이 들어 있다. 어떤 캐시에도 남기지 않는다.
    headers: { 'Cache-Control': 'private, no-store, max-age=0' },
  });
}

export async function GET(_request: NextRequest, { params }: Params): Promise<NextResponse> {
  const { id } = await params;

  try {
    const { userId } = await requireProfile();

    // 소유 확인은 조회가 한다. 남의 응시는 `null` 이고, 없는 응시와 같은 답이다.
    const attempt = await getAttemptRecord(id, userId);
    if (!attempt) return json({ error: 'not-available' }, 404);

    const now = serverNow();
    const elapsed = elapsedSeconds(attempt.startedAt, now);

    return json(
      {
        server_now: now.toISOString(),
        started_at: attempt.startedAt.toISOString(),
        elapsed_seconds: elapsed,
        limit_seconds: ATTEMPT_LIMIT_SECONDS,
        /** 제출했는가. 제한 시간이 지났는지는 브라우저가 위 값으로 스스로 셈한다. */
        submitted: attempt.submittedAt !== null,
      },
      200,
    );
  } catch (cause) {
    // **서버 사정을 401(권한 없음)로 답하지 않는다** 〔2026-12-09 더함, 고치기 전 판은
    // 커밋 `f392ab2`〕. 그 전에는 포괄 `catch` 가 `requireProfile()` 의 `errored`(500)와
    // DB 오류까지 401 로 적어, 무엇이 막았는지 가릴 수 없었다. 본문 글은 **하나로 둔다** —
    // 없는 응시와 남의 응시를 구별해 알려 주지 않기 위한 것이고 그것은 그대로다.
    return json({ error: 'not-available' }, statusOf(cause));
  }
}

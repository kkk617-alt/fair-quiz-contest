import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Leaderboard } from '@/app/_components/leaderboard';
import { getContestSummary, getLeaderboard } from '@/lib/server/queries';
import { formatSeoul, PHASE_LABEL, serverNow } from '@/lib/server/rules';
import type { RankedRow } from '@/lib/ranking';

/**
 * `/contests/[id]/leaderboard` — 순위표 화면 (공고 2.3절 4번, 2.6.8항, DESIGN 7.1절).
 *
 * **외부인도 본다.** 로그인을 보지 않는다(공고 2.1절·2.3절 4번). 그래서 이 화면에는
 * `logout` 표지가 머리글의 로그인 상태에 따라서만 생긴다(`app/layout.tsx`).
 *
 * 이 화면에 `result` 표지를 두지 않는다 — DESIGN 7.2절 배치표가 `result` 를
 * `/contests/new`·`/contests/[id]`·`.../attempt` 셋에만 둔다.
 */

/**
 * **요청마다 그린다** 〔2026-12-08 더함, 검토자 지적〕.
 *
 * 이 화면은 스스로 쿠키·헤더를 읽지 않으므로, 동적 렌더링이 루트 레이아웃의
 * `currentViewer()`(쿠키 읽기)에 딸려 결정된다. 지금 `next build` 는 이 경로를 `ƒ`
 * (요청마다 서버 렌더링)로 내놓지만, 레이아웃에서 쿠키 읽기가 사라지면 경로가 캐시 대상이
 * 되어 **낡은 순위표**가 그대로 나갈 수 있다. 순위표는 채점이 보는 화면이므로 의지를 끊는다.
 */
export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

export default async function LeaderboardPage({ params }: { params: Params }) {
  const { id } = await params;
  const now = serverNow();

  let contest;
  let rows: RankedRow[] = [];
  try {
    contest = await getContestSummary(id, now);
    // 조회가 던지면 아래 `catch` 가 「읽지 못했다」를 적는다. 빈 순위표로 보이지 않는다.
    if (contest) rows = await getLeaderboard(contest.id);
  } catch {
    return (
      <section className="stack">
        <h1>순위표</h1>
        <section className="card">
          <h2>아직 준비되지 않았습니다</h2>
          <p>순위표를 읽을 수 없습니다. 데이터베이스 적용이 끝나야 이 화면이 보입니다.</p>
        </section>
      </section>
    );
  }

  if (!contest) notFound();

  return (
    <section className="stack">
      <h1>{contest.title} — 순위표</h1>

      <p className="muted">
        {PHASE_LABEL[contest.phase]} · 종료 {formatSeoul(contest.endsAt)}
      </p>

      <Leaderboard rows={rows} />

      <p>
        <Link href={`/contests/${contest.id}`}>대회 화면으로</Link>
      </p>
    </section>
  );
}

import type { RankedRow } from '@/lib/ranking';
import { TESTID } from '@/lib/testids';

/**
 * 순위표 (공고 2.3절 4번, 2.6.8항, DESIGN 10.2절).
 *
 * 대회 화면과 `/contests/[id]/leaderboard` 가 **같은 것**을 쓴다(DESIGN 7.1절).
 *
 * 공고 2.6.8항이 못 박은 두 가지를 지킨다.
 * - `rank`·`score`·`elapsed` 에는 **숫자만** 쓴다. 「3점」·「3/5」·「12초」처럼 쓰지 않는다.
 *   단위는 표 머리글에 적는다 — 그것은 표지 **밖**이다.
 * - `name` 은 `display_name` 이다. **이메일을 두지 않는다**(공고 2.3절 4번).
 *
 * 조회가 미제출과 지각을 이미 걸렀다(`lib/server/queries.ts`). 화면에서 거르지 않는다 —
 * 거르기가 두 군데 있으면 한쪽만 고쳐질 수 있다.
 */
export function Leaderboard({ rows, failed }: { rows: RankedRow[]; failed?: boolean }) {
  return (
    <section className="card">
      <h2>순위표</h2>

      {failed ? (
        // **「없다」와 「읽지 못했다」를 가린다** 〔2026-12-08 바로잡음, 검토자 지적〕.
        // 그 전 판은 조회 실패를 빈 목록으로 삼켜 「제한 시간 안에 제출한 응시가 아직
        // 없습니다」라는 **사실과 다른 글**을 보였다. DESIGN 13판 ①의 `errored()` 와 같은
        // 종류다 — 오류를 규칙의 결과처럼 보이면 채점과 증거가 모두 틀어진다.
        <p className="muted">순위표를 읽지 못했습니다. 응시가 없다는 뜻이 아닙니다.</p>
      ) : rows.length === 0 ? (
        <p className="muted">
          제한 시간 안에 제출한 응시가 아직 없습니다. 지각 제출과 미제출은 순위표에 들어가지
          않습니다.
        </p>
      ) : (
        <table className="leaderboard">
          <thead>
            <tr>
              <th scope="col">순위</th>
              <th scope="col">이름</th>
              <th scope="col">점수</th>
              {/* 단위는 머리글에 적는다. `elapsed` 안에는 숫자만 둔다(공고 2.6.8항). */}
              <th scope="col">걸린 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.rank}-${row.name}-${index}`} data-testid={TESTID.leaderboardRow}>
                <td data-testid={TESTID.rank}>{row.rank}</td>
                <td data-testid={TESTID.name}>{row.name}</td>
                <td data-testid={TESTID.score}>{row.score}</td>
                <td data-testid={TESTID.elapsed}>{row.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

import type { AttemptListRow } from '@/lib/server/queries';
import { TESTID } from '@/lib/testids';

/**
 * 출제자가 보는 응시 목록 (공고 2.2절 8번, 2.6.6항).
 *
 * 공고 2.6.6항이 `leave-count` 의 자리를 「출제자 화면의 응시 목록」으로 못 박았다.
 * DESIGN 7.1절이 그 목록을 **대회 화면에 직접** 두기로 정했으므로(링크를 두지 않으니
 * 「응시 목록」 글자 규정은 해당 없음) 여기가 그 자리다.
 *
 * - 횟수는 **기록만** 보인다. 막지도, 점수에 반영하지도 않는다(공고 2.2절 8번).
 * - **이메일을 두지 않는다.** 이름은 `display_name` 이다.
 * - 응시자의 **답안과 정답은 보이지 않는다.** 출제자가 남의 답안을 볼 근거가 공고에 없다
 *   (DESIGN 6.2절). 조회도 그 열을 고르지 않는다.
 */
export function AttemptList({ rows, failed }: { rows: AttemptListRow[]; failed?: boolean }) {
  return (
    <section className="card">
      <h2>응시 목록</h2>

      {failed ? (
        // **「없다」와 「읽지 못했다」를 가린다** 〔2026-12-08 바로잡음, 검토자 지적〕.
        // 그 전 판은 조회 실패를 `null` 로 삼켜 목록 칸과 `leave-count` 가 조용히 사라졌다.
        // 출제자가 「응시가 없다」와 구별할 수 없었다(공고 2.2절 8번).
        <p className="muted">응시 목록을 읽지 못했습니다. 응시가 없다는 뜻이 아닙니다.</p>
      ) : rows.length === 0 ? (
        <p className="muted">아직 응시가 없습니다.</p>
      ) : (
        <table className="attempts">
          <thead>
            <tr>
              <th scope="col">이름</th>
              <th scope="col">제출</th>
              <th scope="col">점수</th>
              <th scope="col">걸린 시간(초)</th>
              <th scope="col">화면 이탈</th>
            </tr>
          </thead>
          <tbody>
            {/* `key` 에 응시 아이디를 쓰지 않는다 — 서버 컴포넌트의 `key` 는 RSC 전송값에
                실린다. 자리 번호로 센다(줄 차례는 조회의 `started_at` 순서로 고정이다). */}
            {rows.map((row, index) => (
              <tr key={`${index}-${row.name}`}>
                <td>{row.name}</td>
                <td>
                  {row.submitted ? (row.isLate ? '지각' : '제출') : '미제출'}
                </td>
                <td>{row.score ?? '—'}</td>
                <td>{row.elapsedSeconds ?? '—'}</td>
                {/* 공고 2.6.6항이 정한 자리. 횟수만 둔다. */}
                <td data-testid={TESTID.leaveCount}>{row.leaveCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="muted">
        화면 이탈 횟수는 기록만 합니다. 응시를 막지 않고 점수에도 영향이 없습니다.
      </p>
    </section>
  );
}

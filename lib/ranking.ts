/**
 * 순위 매기기 (공고 2.3절 4번, DESIGN 10.2절).
 *
 * **왜 SQL 이 아니라 여기인가** 〔2026-12-08 결정〕. DESIGN 10.2절은 순위표를
 * `rank() OVER (ORDER BY score DESC, elapsed_seconds ASC)` 로 적었는데, **그 조회는 이
 * 기술로 실행할 수 없다.**
 * - DESIGN 5.5절이 DB 접근을 `supabase-js` 로 정했고 그 통로는 PostgREST 다.
 *   PostgREST 의 `select` 는 **창 함수를 지원하지 않는다.**
 * - 뷰로 감싸는 길은 DESIGN 5.6.2절이 막았다(뷰에는 RLS 가 직접 걸리지 않는다).
 * - `public` 에 함수를 하나 더 두는 길도 같은 절이 막았다 — `qz_submit_attempt` 가
 *   **하나뿐인 예외**이고, 함수를 더하면 PostgREST 에 입구가 하나 더 생긴다.
 *
 * 그래서 서버가 **걸러진 줄만 받아** 순위를 셈한다. 결과는 `rank()` 와 같다 — 어떤 줄의
 * 순위는 「자기보다 **엄격히 앞선** 줄의 수 + 1」이고, 그것이 `rank()` 의 정의다. 창
 * 함수를 쓰지 못해 생기는 차이는 없고, DB 에 입구가 하나도 늘지 않는다. 덤으로 이 함수는
 * 순수 함수라 단위 시험으로 경계를 직접 확인할 수 있다(TEST-PLAN **H10**).
 *
 * 이 파일에 DB 도, 비밀값도 없다. 그래서 `server-only` 가드를 두지 않는다.
 */

/** 순위표에 들어갈 줄. **이메일도 `player_id` 도 없다**(공고 2.3절 4번). */
export type RankInput = {
  /** `qz_profiles.display_name`. 공고 2.6.8항의 `name`. */
  name: string;
  /** 맞힌 문항 수. */
  score: number;
  /** 걸린 시간(초). 초 단위 버림은 DB 의 생성 열이 한다(공고 2.2절 6번). */
  elapsed: number;
};

export type RankedRow = RankInput & { rank: number };

/**
 * 점수 내림차순, 걸린 시간 오름차순으로 세운 뒤 순위를 붙인다.
 *
 * - **점수와 걸린 시간이 둘 다 같으면 같은 순위**이고, 다음 순위는 **인원만큼 건너뛴다**
 *   (1, 1, 3). `dense_rank()` 처럼 1, 1, 2 가 되지 않는다. (공고 2.3절 4번)
 * - 같은 순위 안의 차례는 **이름**으로 정한다(DESIGN 10.2절의 `ORDER BY rank, name`).
 *   같은 값이 들어오는 순서에 따라 화면이 달라지지 않게 하려는 것이다.
 * - 거르기(미제출·지각 제외)는 **조회가** 한다. 이 함수는 받은 줄을 모두 세운다 —
 *   거르기를 두 군데에 두면 한쪽만 고쳐질 수 있다.
 */
export function ranked(rows: readonly RankInput[]): RankedRow[] {
  const sorted = rows.slice().sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score; // 점수 높은 쪽이 앞
    if (a.elapsed !== b.elapsed) return a.elapsed - b.elapsed; // 짧은 쪽이 앞
    return a.name.localeCompare(b.name, 'ko');
  });

  const out: RankedRow[] = [];
  let rank = 0;
  let previous: RankInput | null = null;

  for (const row of sorted) {
    // 앞 줄과 **점수·걸린 시간이 모두 같을 때만** 순위를 물려받는다. 이름은 보지 않는다.
    if (previous === null || previous.score !== row.score || previous.elapsed !== row.elapsed) {
      rank = out.length + 1; // 건너뛰기: 지금까지 센 줄 수 + 1
    }
    out.push({ ...row, rank });
    previous = row;
  }

  return out;
}

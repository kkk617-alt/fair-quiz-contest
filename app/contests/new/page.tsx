import { currentViewer } from '@/lib/server/auth';
import { contestFormDefaults } from '@/lib/server/rules';
import { resultTextOf, RESULT_TEXT } from '@/lib/result-codes';
import { TESTID } from '@/lib/testids';

/**
 * `/contests/new` — 대회 개최 (공고 2.6.3항, DESIGN 7.1절).
 *
 * 출제자가 아니면 **칸을 두지 않고** `result` 에 「막힘」을 보인다. 공고 2.4절은 숨기기·
 * 누를 수 없게 하기·누르면 「막힘」 세 가지를 모두 막은 것으로 보므로, 그 가운데 첫째와
 * 셋째를 함께 쓴다. 서버 경로 `POST /api/contests` 도 같은 확인을 따로 한다 — 화면에서
 * 가리는 것만으로는 막은 것이 아니다(DESIGN 5.6.3절).
 *
 * 시작·종료 시각의 **기본값은 서버가 넣는다**(DESIGN 11.1절). 브라우저 시계가 틀려도
 * 기본값이 과거가 되지 않는다. 기본값은 「지금 + 10분」과 그보다 60분 뒤다.
 */

type SearchParams = Promise<{ result?: string | string[] }>;

export default async function NewContestPage({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params] = await Promise.all([currentViewer(), searchParams]);
  const isSetter = viewer.state === 'ready' && viewer.role === 'setter';

  // 출제자가 아니면 「막힘」을 보인다. 쿼리로 온 결과보다 이 판정이 앞선다.
  // 로그인이 확인되지 않았으면(비로그인, 또는 설정이 없어 알 수 없음) 「로그인이 필요합니다」,
  // 로그인은 했으나 출제자가 아니면 「출제자만」. 둘 다 「막힘」으로 시작한다.
  const loginUnknown =
    viewer.state === 'anonymous' || (viewer.state === 'error' && viewer.userId === null);
  // **역할을 못 읽은 것은 「막힘」이 아니다** 〔2026-12-09 더함, 고치기 전 판은 커밋
  // `f392ab2`〕. 로그인은 확인됐는데 `qz_profiles` 를 읽지 못한 상태(`state === 'error'`
  // 이고 `userId` 가 있음)가 그 전에는 「막힘: 출제자만 대회를 열 수 있습니다」로 떨어졌다 —
  // 규칙이 막은 것이 아니므로 예약된 첫 낱말을 쓰지 않는다(공고 2.4절·2.6.6항).
  const roleUnknown = viewer.state === 'error' && viewer.userId !== null;
  const resultText = isSetter
    ? resultTextOf(params.result)
    : loginUnknown
      ? RESULT_TEXT['blocked-login']
      : roleUnknown
        ? RESULT_TEXT.errored
        : RESULT_TEXT['blocked-role'];

  const defaults = contestFormDefaults();

  return (
    <section className="stack">
      <h1>대회 개최</h1>

      {/* 화면마다 `result` 는 하나만 둔다(DESIGN 7.2절). */}
      {resultText ? (
        <p className="result" data-testid={TESTID.result} role="status">
          {resultText}
        </p>
      ) : null}

      {isSetter ? (
        <form method="post" action="/api/contests" className="card stack">
          <label>
            대회 이름
            <input data-testid={TESTID.contestTitle} type="text" name="title" required />
          </label>

          <label>
            시작 시각 (한국 시각)
            <input
              data-testid={TESTID.contestStarts}
              type="datetime-local"
              name="starts_at"
              defaultValue={defaults.starts}
              required
            />
          </label>

          <label>
            종료 시각 (한국 시각)
            <input
              data-testid={TESTID.contestEnds}
              type="datetime-local"
              name="ends_at"
              defaultValue={defaults.ends}
              required
            />
          </label>

          <p className="muted">
            시작 시각은 지금 이후여야 하고, 대회 길이는 6분 이상 24시간 이하여야 합니다.
          </p>

          <button data-testid={TESTID.contestSave} type="submit">
            대회 저장
          </button>
        </form>
      ) : (
        <p className="muted">
          대회를 열 수 있는 사람은 출제자뿐입니다. 역할은 데이터베이스에서 정합니다.
        </p>
      )}
    </section>
  );
}

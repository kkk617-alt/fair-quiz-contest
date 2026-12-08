import Link from 'next/link';
import { notFound } from 'next/navigation';

import { MyAnswers } from '@/app/_components/my-answers';
import { currentViewer } from '@/lib/server/auth';
import { getMyAnswers, type MyAnswersView } from '@/lib/server/attempts';
import { serverNow } from '@/lib/server/rules';

/**
 * `/attempts/[id]` — 내 답안 화면 (공고 2.6.7항, DESIGN 7.1절·10.3절).
 *
 * **그 응시의 본인만 본다.** 소유 확인은 조회가 `.eq('player_id', userId)` 로 하고,
 * 다음 넷을 **구별해 답하지 않는다** — 없는 응시 / 남의 응시 / 아직 제출하지 않은 응시 /
 * 아이디 모양이 틀린 것. 모두 404 다(DESIGN 8.2절 공통 규칙). 남의 응시가 있는지 없는지를
 * 응답 차이로 알아낼 수 없다.
 *
 * 이 화면에 `result` 표지를 두지 않는다 — DESIGN 7.2절의 배치표가 `result` 를
 * `/contests/new`·`/contests/[id]`·`.../attempt` 셋에만 둔다. 동작하지 않는 표지를
 * 뿌리지 않는다(공고 3.2절 5번).
 */

type Params = Promise<{ id: string }>;

export default async function MyAnswersPage({ params }: { params: Params }) {
  const [{ id }, viewer] = await Promise.all([params, currentViewer()]);

  // 로그인하지 않았으면 조회조차 하지 않는다.
  if (viewer.state === 'anonymous') notFound();
  if (viewer.state === 'error') {
    return (
      <section className="stack">
        <h1>내 답안</h1>
        <section className="card">
          <h2>아직 준비되지 않았습니다</h2>
          <p>답안을 읽을 수 없습니다. 데이터베이스 적용이 끝나야 이 화면이 보입니다.</p>
        </section>
      </section>
    );
  }

  let view: MyAnswersView | null;
  try {
    view = await getMyAnswers(id, viewer.userId, serverNow());
  } catch {
    return (
      <section className="stack">
        <h1>내 답안</h1>
        <section className="card">
          <h2>아직 준비되지 않았습니다</h2>
          <p>답안을 읽을 수 없습니다. 잠시 뒤 다시 시도해 주세요.</p>
        </section>
      </section>
    );
  }

  if (!view) notFound();

  return (
    <section className="stack">
      <h1>{view.contestTitle}</h1>
      <MyAnswers view={view} />
      <p>
        {/* `contest-link` 표지는 **첫 화면의 대회 목록**에만 붙인다(공고 2.6.6항,
            DESIGN 7.2절). 여기 붙이면 채점 프로그램이 목록으로 잘못 읽을 수 있다. */}
        <Link href={`/contests/${view.contestId}`}>대회 화면으로</Link>
      </p>
    </section>
  );
}

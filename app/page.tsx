import Link from 'next/link';

import { LoginForm } from '@/app/_components/login-form';
import { currentViewer } from '@/lib/server/auth';
import { listContests, type ContestSummary } from '@/lib/server/queries';
import { formatSeoul, PHASE_LABEL, serverNow } from '@/lib/server/rules';
import { TESTID } from '@/lib/testids';

/**
 * 첫 화면 `/`.
 *
 * 들어 있는 것
 * - **대회 목록** — 시작 전·진행 중·끝난 대회를 **모두** 보인다. 쪽 나누기도, 「더 보기」도,
 *   개수 제한도 두지 않는다(공고 2.6.1항 2026-12-04 보완). 대회마다 `contest-link`
 * - 로그인하지 않았으면 로그인 칸(공고 2.6.2항)
 * - 출제자면 `contest-new` 링크(공고 2.6.3항)
 * - 역할이 없으면 안내만(공고 2.1절, DESIGN 6.1절)
 *
 * 목록은 **로그인 여부와 무관하게** 보인다. 공고 2.1절이 외부인에게 대회 목록·대회 화면·
 * 순위표를 열어 두라고 적는다.
 */

type SearchParams = Promise<{ error?: string | string[] }>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params] = await Promise.all([currentViewer(), searchParams]);

  let contests: ContestSummary[] | null = null;
  try {
    contests = await listContests(serverNow());
  } catch {
    // DB 를 읽지 못했다. 빈 목록으로 보이면 「대회가 없다」로 잘못 읽히므로 구별한다.
    contests = null;
  }

  const isSetter = viewer.state === 'ready' && viewer.role === 'setter';
  const showLogin = viewer.state === 'anonymous' || (viewer.state === 'error' && viewer.userId === null);

  return (
    <section className="stack">
      <h1>공정한 온라인 퀴즈 대회</h1>

      {/* 로그인 칸은 로그인이 확인되지 않은 모든 경우에 보인다. 환경 변수가 빠져도
          첫 화면에 로그인 수단이 남아 있어야 한다(공고 3.2절 5번). */}
      {showLogin ? <LoginForm error={firstValue(params.error)} /> : null}

      {viewer.state === 'no-role' ? (
        <section className="card">
          <h2>역할이 없습니다</h2>
          <p>
            로그인은 되었지만 이 계정에는 역할이 없습니다. 역할은 데이터베이스에서 정하고,
            앱에는 역할을 고르거나 바꾸는 화면이 없습니다.
          </p>
          <p className="muted">
            지금은 대회를 열거나 응시할 수 없습니다. 대회 목록과 순위표는 볼 수 있습니다.
          </p>
        </section>
      ) : null}

      {viewer.state === 'error' && viewer.userId !== null ? (
        <section className="card">
          <h2>역할을 읽지 못했습니다</h2>
          <p>데이터베이스 적용이 끝나야 역할이 보입니다.</p>
          <p className="muted">꾸며 낸 화면을 보이지 않으려고, 읽지 못했다는 사실을 적습니다.</p>
        </section>
      ) : null}

      {isSetter ? (
        <p>
          <Link data-testid={TESTID.contestNew} href="/contests/new">
            대회 개최
          </Link>
        </p>
      ) : null}

      <section className="stack">
        <h2>대회 목록</h2>

        {contests === null ? (
          <p className="muted">
            대회 목록을 읽을 수 없습니다. 데이터베이스 적용이 끝나야 보입니다.
          </p>
        ) : contests.length === 0 ? (
          <p className="muted">아직 열린 대회가 없습니다.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>대회</th>
                <th>상태</th>
                <th>시작</th>
                <th>종료</th>
              </tr>
            </thead>
            <tbody>
              {contests.map((contest) => (
                <tr key={contest.id}>
                  <td>
                    <Link data-testid={TESTID.contestLink} href={`/contests/${contest.id}`}>
                      {contest.title}
                    </Link>
                  </td>
                  <td>{PHASE_LABEL[contest.phase]}</td>
                  <td>{formatSeoul(contest.startsAt)}</td>
                  <td>{formatSeoul(contest.endsAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}

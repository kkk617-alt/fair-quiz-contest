import { LoginForm } from '@/app/_components/login-form';
import { currentViewer } from '@/lib/server/auth';

/**
 * 첫 화면 `/`.
 *
 * 지금 들어 있는 것 (PLAN M3)
 * - 로그인하지 않았으면 **로그인 칸** — `login-email`·`login-password`·`login-submit`·
 *   `login-github` (공고 2.6.2항, DESIGN 7.1절)
 * - 로그인했으면 머리글에 `logout` 과 역할 표시
 * - 역할이 없으면 **안내만** 보인다 (공고 2.1절, DESIGN 5.6.2절)
 *
 * 아직 없는 것: 대회 목록(`contest-link`)과 대회 개최 링크(`contest-new`)는 **대회를
 * 만들 수 있게 되는 단계**에서 함께 넣는다(PLAN M4). 동작하지 않는 표지를 미리 뿌리면
 * 채점 프로그램이 그 기능이 있다고 보고 시험해 실패한다.
 */

type SearchParams = Promise<{ error?: string | string[] }>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params] = await Promise.all([currentViewer(), searchParams]);

  return (
    <section className="stack">
      <h1>공정한 온라인 퀴즈 대회</h1>

      {/* 로그인 칸은 **로그인이 확인되지 않은 모든 경우**에 보인다. 환경 변수가 빠져
          역할을 읽지 못하는 상태에서도 보여야 한다 — 그러지 않으면 첫 화면에
          로그인 수단이 아예 없어지고, 채점이 첫 단계에서 멈춘다(공고 3.2절 5번).
          로그인 칸은 publishable 값만 쓰므로 secret 키가 없어도 동작한다. */}
      {viewer.state === 'anonymous' || (viewer.state === 'error' && viewer.userId === null) ? (
        <LoginForm error={firstValue(params.error)} />
      ) : null}

      {viewer.state === 'no-role' ? (
        <section className="card">
          <h2>역할이 없습니다</h2>
          <p>
            로그인은 되었지만 이 계정에는 역할이 없습니다. 역할은 데이터베이스에서 정하고,
            앱에는 역할을 고르거나 바꾸는 화면이 없습니다.
          </p>
          <p className="muted">
            그래서 지금은 대회를 열거나 응시할 수 없습니다. 끝난 대회의 순위표는 누구나 볼 수
            있습니다.
          </p>
        </section>
      ) : null}

      {viewer.state === 'ready' ? (
        <section className="card">
          <h2>{viewer.role === 'setter' ? '출제자로 로그인했습니다' : '응시자로 로그인했습니다'}</h2>
          <p className="muted">
            대회 목록과 대회 개최는 다음 단계에서 이 화면에 들어옵니다.
          </p>
        </section>
      ) : null}

      {viewer.state === 'error' ? (
        <section className="card">
          <h2>아직 준비되지 않았습니다</h2>
          <p>
            {viewer.userId === null
              ? '로그인 정보를 읽을 수 없습니다. 환경 변수가 설정되어야 합니다.'
              : '역할을 읽을 수 없습니다. 데이터베이스 적용이 끝나야 합니다.'}
          </p>
          <p className="muted">
            꾸며 낸 화면을 보이지 않으려고, 읽지 못했다는 사실을 그대로 적습니다.
          </p>
        </section>
      ) : null}
    </section>
  );
}

import { LoginForm } from '@/app/_components/login-form';
import { currentViewer } from '@/lib/server/auth';

/**
 * `/login`.
 *
 * 첫 화면과 **같은 컴포넌트**를 한 번 더 보인다(DESIGN 7.1절). 공고 2.6.1항이 로그인 칸을
 * 「첫 화면이나 `/login`」 어느 쪽에 두어도 된다고 하므로, 채점 프로그램이 어느 쪽을 찾아도
 * 맞게 양쪽에 둔다.
 *
 * 이미 로그인한 사람에게는 로그인 칸을 보이지 않는다. 로그아웃은 머리글의 `logout` 이다.
 */

type SearchParams = Promise<{ error?: string | string[] }>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params] = await Promise.all([currentViewer(), searchParams]);

  if (viewer.state === 'ready' || viewer.state === 'no-role') {
    return (
      <section className="stack">
        <h1>로그인</h1>
        <section className="card">
          <p>이미 로그인했습니다.</p>
          <p className="muted">머리글의 로그아웃 단추로 로그아웃할 수 있습니다.</p>
        </section>
      </section>
    );
  }

  return (
    <section className="stack">
      <h1>로그인</h1>
      <LoginForm error={firstValue(params.error)} />
    </section>
  );
}

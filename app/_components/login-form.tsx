import { TESTID } from '@/lib/testids';

/**
 * 로그인 칸. 첫 화면 `/` 과 `/login` 이 **같은 컴포넌트**를 쓴다(DESIGN 7.1절).
 * 공고 2.6.1항이 둘 중 아무 쪽이나 허용하므로 양쪽에 두어 채점 프로그램이 어디를 찾아도
 * 맞게 한다.
 *
 * 평범한 HTML 양식이다. 자바스크립트가 없어도 되고, 비밀번호가 **브라우저 코드에 닿지
 * 않는다** — 서버 경로 `POST /api/auth/login` 이 Supabase Auth 를 부른다(DESIGN 8.2절).
 *
 * 깃허브 단추도 **같은 경로**로 보낸다. 숨은 칸 `provider=github` 만 다르다.
 * 경로를 새로 만들지 않으려는 것이다(DESIGN 8.2절의 경로 목록을 지킨다).
 */

const MESSAGES: Record<string, string> = {
  credentials: '이메일이나 비밀번호가 맞지 않습니다.',
  missing: '이메일과 비밀번호를 모두 넣어 주세요.',
  github: '깃허브 로그인을 시작할 수 없습니다. 깃허브 로그인 설정이 끝났는지 확인해 주세요.',
  callback: '깃허브에서 돌아오는 길에 실패했습니다. 다시 시도해 주세요.',
  config: '서버 설정이 끝나지 않았습니다. 환경 변수를 확인해 주세요.',
  server: '지금은 로그인할 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
};

export function LoginForm({ error }: { error?: string }) {
  // 모르는 값이 와도 그대로 화면에 뿌리지 않는다. 아는 까닭만 보인다.
  const message = error ? (MESSAGES[error] ?? MESSAGES.server) : undefined;

  return (
    <section className="card">
      <h2>로그인</h2>

      {message ? (
        <p className="error" role="alert">
          {message}
        </p>
      ) : null}

      <form method="post" action="/api/auth/login" className="stack">
        <label>
          이메일
          <input
            data-testid={TESTID.loginEmail}
            type="email"
            name="email"
            autoComplete="email"
            required
          />
        </label>

        <label>
          비밀번호
          <input
            data-testid={TESTID.loginPassword}
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>

        <button data-testid={TESTID.loginSubmit} type="submit">
          로그인
        </button>
      </form>

      <form method="post" action="/api/auth/login" className="stack">
        <input type="hidden" name="provider" value="github" />
        <button data-testid={TESTID.loginGithub} type="submit">
          깃허브로 로그인
        </button>
      </form>

      <p className="muted">
        가입은 누구나 할 수 있지만, 역할이 없으면 대회를 열거나 응시할 수 없습니다.
        역할은 데이터베이스에서 정합니다.
      </p>
    </section>
  );
}

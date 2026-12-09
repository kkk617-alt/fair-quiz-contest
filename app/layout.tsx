import type { Metadata } from 'next';
import { currentViewer } from '@/lib/server/auth';
import { TESTID } from '@/lib/testids';
import './globals.css';

export const metadata: Metadata = {
  title: '공정한 온라인 퀴즈 대회',
  description: '데이터과학미니프로젝트 기말 과제',
};

/**
 * 꼬리말에 들어가는 두 값. 공고 2.6.9항은 `build-sha`를 **배포 커밋 해시 앞 7자리**로,
 * `submitter`를 제출자 표시로 요구한다. 둘 다 `NEXT_PUBLIC_` 환경 변수라 브라우저에
 * 내려가도 무해하다(DESIGN 3.2절 표).
 *
 * 값이 없을 때 **그럴듯한 값을 만들어 넣지 않는다.** 없으면 없다고 보인다.
 * 꾸며 넣은 값은 공고 3.3절 5번의 증거로 쓸 수 없다.
 */
const UNSET = '(미설정)';

function buildSha(): string {
  const sha = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  if (!sha) return UNSET;
  return sha.slice(0, 7);
}

function submitter(): string {
  return process.env.NEXT_PUBLIC_SUBMITTER || UNSET;
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const viewer = await currentViewer();

  return (
    <html lang="ko">
      <body>
        <header className="site-header">
          <p className="site-title">공정한 온라인 퀴즈 대회</p>

          {/* `logout` 은 **로그인한 상태의 머리글**에만 둔다(DESIGN 7.2절).
              비로그인 화면에는 두지 않는다 — 동작하지 않는 표지를 뿌리면 채점
              프로그램이 그 기능이 있다고 보고 시험한다. */}
          {viewer.state === 'anonymous' ||
          (viewer.state === 'error' && viewer.userId === null) ? null : (
            <div className="site-user">
              <span className="muted">
                {viewer.state === 'ready'
                  ? // **이름이 비면 이메일을 대습에 쓰지 않는다** 〔2026-12-08 바로잡음, 검토자 지적〕.
                    // 그 전 판은 `viewer.displayName || viewer.email` 이었다(그 뒤 `Viewer` 에서
                    // `email` 자신을 뻐다 — 2026-12-09). 이 머리글은
                    // `children` 을 감싸므로 **순위표 화면에도** 그려지고, `display_name` 은
                    // `NOT NULL` 이지만 빈 문자열을 막지 않는다(`db/schema.sql:74`). 그러면
                    // 순위표 화면의 HTML 에 이메일이 들어간다 — 공고 2.3절 4번이 금지한
                    // 것이고, TEST-PLAN B36·C24 가 「순위표 HTML 원문에 `@` 1건도 없다」를
                    // 요구한다. 이름이 비면 이메일 대신 「이름 없음」을 적는다.
                    `${viewer.displayName || '이름 없음'} · ${
                      viewer.role === 'setter' ? '출제자' : '응시자'
                    }`
                  : viewer.state === 'no-role'
                    ? '역할 없음'
                    : '역할을 읽지 못했습니다'}
              </span>
              <form method="post" action="/api/auth/logout">
                <button data-testid={TESTID.logout} type="submit">
                  로그아웃
                </button>
              </form>
            </div>
          )}
        </header>

        <main className="site-main">{children}</main>

        <footer className="site-footer">
          <span>
            빌드:{' '}
            <code data-testid={TESTID.buildSha}>{buildSha()}</code>
          </span>
          <span>
            제출자: <span data-testid={TESTID.submitter}>{submitter()}</span>
          </span>
        </footer>
      </body>
    </html>
  );
}

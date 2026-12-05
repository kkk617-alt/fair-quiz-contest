import type { Metadata } from 'next';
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

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <header className="site-header">
          <p className="site-title">공정한 온라인 퀴즈 대회</p>
          {/* 로그아웃 단추(`logout` 표지)는 로그인을 만드는 단계에서 넣는다(PLAN M3).
              아직 로그인이 없으므로 동작하지 않는 단추를 미리 두지 않는다. */}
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
